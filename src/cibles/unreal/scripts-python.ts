/**
 * Scripts Python d'éditeur Unreal Engine 5.9 (Zone 8, étape U1) :
 * - `SCRIPT_CONSTRUIRE_PROJET_PY` : lit `Scripts/donnees_scene.json` (aucune chaîne utilisateur interpolée dans le
 *   code Python), importe les `.glb`/`.gltf` via Interchange, crée les matériaux de base, place la caméra, les formes,
 *   les modèles et les lumières, puis enregistre `/Game/Cartes/Principale.umap`.
 * - `SCRIPT_CAPTURER_APERCU_PY` : ouvre `/Game/Cartes/Principale` en `-RenderOffScreen`, laisse le moteur chauffer
 *   quelques images, capture une vue hors écran depuis la caméra de la scène en PNG, puis ferme proprement l'éditeur.
 */

export const SCRIPT_CONSTRUIRE_PROJET_PY = `# -*- coding: utf-8 -*-
"""Produit par Humalis (cible unreal) : assemble le niveau /Game/Cartes/Principale depuis Scripts/donnees_scene.json."""
import json
import math
import os
import re
import unreal

CHEMIN_CARTE = "/Game/Cartes/Principale"


def _nom_actif(texte, prefixe="Actif"):
    propre = re.sub(r"[^A-Za-z0-9_]+", "_", str(texte or "")).strip("_")
    if not propre or not propre[0].isalpha():
        propre = f"{prefixe}_{propre}" if propre else prefixe
    return propre[:48]


def _vecteur(v):
    return unreal.Vector(float(v["x"]), float(v["y"]), float(v["z"]))


def _rotateur(r):
    return unreal.Rotator(pitch=float(r["pitch"]), yaw=float(r["yaw"]), roll=float(r["roll"]))


def _couleur(c):
    return unreal.LinearColor(float(c["r"]), float(c["g"]), float(c["b"]), float(c.get("a", 1.0)))


def _importer_texture(racine_projet, chemin_relatif, dest="/Game/Textures", est_normale=False, srgb=True):
    chemin_disque = os.path.normpath(os.path.join(racine_projet, chemin_relatif))
    if not os.path.isfile(chemin_disque):
        return None
    sous_nom = _nom_actif(os.path.splitext(os.path.basename(chemin_relatif))[0], "Tex")
    tache = unreal.AssetImportTask()
    tache.filename = chemin_disque
    tache.destination_path = dest
    tache.destination_name = sous_nom
    tache.automated = True
    tache.replace_existing = True
    tache.save = True
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([tache])
    tex = unreal.EditorAssetLibrary.load_asset(f"{dest}/{sous_nom}")
    if tex is not None:
        try:
            if est_normale:
                tex.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
                tex.set_editor_property("srgb", False)
            elif not srgb:
                tex.set_editor_property("srgb", False)
            unreal.EditorAssetLibrary.save_loaded_asset(tex)
        except Exception:
            pass
    return tex


def _creer_materiau(racine_projet, nom_actif, spec):
    chemin_dossier = "/Game/Materiaux"
    chemin_complet = f"{chemin_dossier}/{nom_actif}"
    if unreal.EditorAssetLibrary.does_asset_exist(chemin_complet):
        unreal.EditorAssetLibrary.delete_asset(chemin_complet)

    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    mat = asset_tools.create_asset(nom_actif, chemin_dossier, unreal.Material, unreal.MaterialFactoryNew())
    if not mat:
        return None, {}

    mel = unreal.MaterialEditingLibrary
    coul = spec.get("couleur", {"r": 0.8, "g": 0.8, "b": 0.8, "a": 1.0})

    # Répétition UV (niveau 5C)
    uv_node = None
    rep = float(spec.get("repetition", 1.0))
    if rep != 1.0 and rep > 0.0:
        uv_node = mel.create_material_expression(mat, unreal.MaterialExpressionTextureCoordinate, -700, -120)
        uv_node.set_editor_property("u_tiling", rep)
        uv_node.set_editor_property("v_tiling", rep)

    tex = _importer_texture(racine_projet, spec["texture"]) if spec.get("texture") else None
    if tex:
        noeud_tex = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -420, -180)
        noeud_tex.set_editor_property("texture", tex)
        if uv_node:
            mel.connect_material_expressions(uv_node, "", noeud_tex, "UVs")
        mel.connect_material_property(noeud_tex, "RGB", unreal.MaterialProperty.MP_BASE_COLOR)
        if spec.get("decoupe"):
            mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_MASKED)
            mat.set_editor_property("two_sided", True)
            mel.connect_material_property(noeud_tex, "A", unreal.MaterialProperty.MP_OPACITY_MASK)
    else:
        noeud_coul = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, -160)
        noeud_coul.set_editor_property("constant", _couleur(coul))
        mel.connect_material_property(noeud_coul, "", unreal.MaterialProperty.MP_BASE_COLOR)

    # Carte de relief (normales)
    if spec.get("relief"):
        tex_rel = _importer_texture(racine_projet, spec["relief"], est_normale=True, srgb=False)
        if tex_rel:
            noeud_rel = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -420, 420)
            noeud_rel.set_editor_property("texture", tex_rel)
            try:
                noeud_rel.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
            except Exception:
                pass
            if uv_node:
                mel.connect_material_expressions(uv_node, "", noeud_rel, "UVs")
            mel.connect_material_property(noeud_rel, "RGB", unreal.MaterialProperty.MP_NORMAL)

    # Carte de rugosité/métal (glTF : G = rugosité, B = métal) ou constantes
    tex_rug = _importer_texture(racine_projet, spec["carteRugosite"], srgb=False) if spec.get("carteRugosite") else None
    if tex_rug:
        noeud_rg = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -420, 80)
        noeud_rg.set_editor_property("texture", tex_rug)
        try:
            noeud_rg.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
        except Exception:
            pass
        if uv_node:
            mel.connect_material_expressions(uv_node, "", noeud_rg, "UVs")
        mel.connect_material_property(noeud_rg, "G", unreal.MaterialProperty.MP_ROUGHNESS)
        mel.connect_material_property(noeud_rg, "B", unreal.MaterialProperty.MP_METALLIC)
    else:
        noeud_metal = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 40)
        noeud_metal.set_editor_property("r", float(spec.get("metal", 0.0)))
        mel.connect_material_property(noeud_metal, "", unreal.MaterialProperty.MP_METALLIC)

        noeud_rug = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 140)
        noeud_rug.set_editor_property("r", float(spec.get("rugosite", 0.5)))
        mel.connect_material_property(noeud_rug, "", unreal.MaterialProperty.MP_ROUGHNESS)

    # Lueur émissive (R1)
    lueur = float(spec.get("lueur", 0.0))
    if lueur > 0.0:
        coul_lueur = spec.get("couleurLueur", coul)
        noeud_em = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, 260)
        noeud_em.set_editor_property(
            "constant",
            unreal.LinearColor(
                float(coul_lueur["r"]) * lueur,
                float(coul_lueur["g"]) * lueur,
                float(coul_lueur["b"]) * lueur,
                1.0,
            ),
        )
        mel.connect_material_property(noeud_em, "", unreal.MaterialProperty.MP_EMISSIVE_COLOR)

    # Matières fines R4 : vernis (ClearCoat), velours (Cloth), translucidité (TwoSidedFoliage), réfraction
    vernis = float(spec.get("vernis", 0.0))
    velours = float(spec.get("velours", 0.0))
    translucidite = float(spec.get("translucidite", 0.0))
    refraction = float(spec.get("refraction", 1.0))
    transparence = float(spec.get("transparence", 0.0))

    if vernis > 0.0:
        try:
            mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_CLEAR_COAT)
            n_cc = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 560)
            n_cc.set_editor_property("r", max(0.0, min(1.0, vernis)))
            mel.connect_material_property(n_cc, "", unreal.MaterialProperty.MP_CUSTOM_DATA0)
            n_ccr = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 640)
            n_ccr.set_editor_property("r", 0.03)
            mel.connect_material_property(n_ccr, "", unreal.MaterialProperty.MP_CUSTOM_DATA1)
        except Exception:
            pass
    elif velours > 0.0:
        try:
            mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_CLOTH)
            n_fuzz = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, 560)
            n_fuzz.set_editor_property("constant", _couleur(coul))
            mel.connect_material_property(n_fuzz, "", unreal.MaterialProperty.MP_SUBSURFACE_COLOR)
            n_cloth = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 680)
            n_cloth.set_editor_property("r", max(0.0, min(1.0, velours)))
            mel.connect_material_property(n_cloth, "", unreal.MaterialProperty.MP_CUSTOM_DATA0)
        except Exception:
            pass
    elif translucidite > 0.0:
        try:
            mat.set_editor_property("shading_model", unreal.MaterialShadingModel.MSM_TWO_SIDED_FOLIAGE)
            mat.set_editor_property("two_sided", True)
            n_sub = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, 560)
            n_sub.set_editor_property(
                "constant",
                unreal.LinearColor(
                    float(coul["r"]) * translucidite,
                    float(coul["g"]) * translucidite,
                    float(coul["b"]) * translucidite,
                    1.0,
                ),
            )
            mel.connect_material_property(n_sub, "", unreal.MaterialProperty.MP_SUBSURFACE_COLOR)
        except Exception:
            pass

    if transparence > 0.0 or refraction > 1.0:
        mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
        try:
            mat.set_editor_property(
                "translucency_lighting_mode",
                unreal.TranslucencyLightingMode.TLM_SURFACE_FORWARD_SHADING,
            )
        except Exception:
            pass
        noeud_op = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 400)
        opacite = max(0.05, min(1.0, 1.0 - transparence)) if refraction > 1.0 else max(0.0, min(1.0, 1.0 - transparence))
        noeud_op.set_editor_property("r", opacite)
        mel.connect_material_property(noeud_op, "", unreal.MaterialProperty.MP_OPACITY)
        if refraction > 1.0:
            try:
                n_ior = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 740)
                n_ior.set_editor_property("r", max(1.0, min(3.0, refraction)))
                mel.connect_material_property(n_ior, "", unreal.MaterialProperty.MP_REFRACTION)
            except Exception:
                pass

    try:
        mel.recompile_material(mat)
    except RuntimeError:
        pass
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    meta = {
        "blend_mode": str(mat.get_editor_property("blend_mode")),
        "shading_model": str(mat.get_editor_property("shading_model")),
    }
    return mat, meta


def _activer_nanite_si_opaque(mesh):
    try:
        # Ne pas activer Nanite sur un maillage portant un matériau translucide.
        est_translucide = False
        try:
            for slot in mesh.get_editor_property("static_materials"):
                m = slot.material_interface
                if m is not None:
                    bm = str(m.get_blend_mode())
                    if "TRANSLUCENT" in bm:
                        est_translucide = True
                        break
        except Exception:
            pass
        if est_translucide:
            return False
        ns = mesh.get_editor_property("nanite_settings")
        if ns is not None:
            ns.enabled = True
            mesh.set_editor_property("nanite_settings", ns)
            unreal.EditorAssetLibrary.save_loaded_asset(mesh)
            return True
    except Exception:
        pass
    return False


def _importer_modele(racine_projet, chemin_relatif):
    chemin_disque = os.path.normpath(os.path.join(racine_projet, chemin_relatif))
    if not os.path.isfile(chemin_disque):
        unreal.log_warning(f"Humalis : modèle introuvable sur le disque : {chemin_relatif}")
        return {"static": [], "skeletal": [], "nanite_actifs": 0}
    sous_nom = _nom_actif(os.path.splitext(os.path.basename(chemin_relatif))[0], "Modele")
    dest = f"/Game/Modeles/{sous_nom}"

    tache = unreal.AssetImportTask()
    tache.filename = chemin_disque
    tache.destination_path = dest
    tache.automated = True
    tache.replace_existing = True
    tache.save = True
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([tache])

    actifs = unreal.EditorAssetLibrary.list_assets(dest, recursive=True, include_folder=False)
    statiques = []
    squelettiques = []
    nanite_actifs = 0
    for chemin_actif in actifs:
        obj = unreal.EditorAssetLibrary.load_asset(chemin_actif)
        if isinstance(obj, unreal.StaticMesh):
            if _activer_nanite_si_opaque(obj):
                nanite_actifs += 1
            statiques.append(obj)
        elif isinstance(obj, unreal.SkeletalMesh):
            squelettiques.append(obj)
    return {"static": statiques, "skeletal": squelettiques, "nanite_actifs": nanite_actifs}


def _poser_primitive(racine_projet, actor_sub, forme, materiaux_crees, index):
    formes_moteur = {
        "cube": "/Engine/BasicShapes/Cube.Cube",
        "sphere": "/Engine/BasicShapes/Sphere.Sphere",
        "plan": "/Engine/BasicShapes/Plane.Plane",
        "eau": "/Engine/BasicShapes/Plane.Plane",
    }
    chemin_mesh = formes_moteur.get(forme["genre"])
    if not chemin_mesh:
        return None
    mesh = unreal.EditorAssetLibrary.load_asset(chemin_mesh)
    if not mesh:
        unreal.log_warning(f"Humalis : primitive moteur introuvable : {chemin_mesh}")
        return None

    acteur = actor_sub.spawn_actor_from_class(
        unreal.StaticMeshActor,
        _vecteur(forme["position"]),
        _rotateur(forme["rotation"]),
    )
    if not acteur:
        return None
    acteur.set_actor_label(f"{forme['genre'].capitalize()}_{index}")
    comp = acteur.static_mesh_component
    comp.set_static_mesh(mesh)
    acteur.set_actor_scale3d(_vecteur(forme["echelle"]))
    if forme.get("sansOmbre"):
        comp.set_editor_property("cast_shadow", False)

    nom_mat = forme.get("materiau")
    if nom_mat and nom_mat in materiaux_crees and materiaux_crees[nom_mat]:
        comp.set_material(0, materiaux_crees[nom_mat])
    elif forme.get("couleur"):
        cle = f"Couleur_{index}"
        mat, _ = _creer_materiau(racine_projet, cle, {"couleur": forme["couleur"], "metal": 0.0, "rugosite": 0.6})
        if mat:
            comp.set_material(0, mat)
    return acteur


def _construire():
    racine_projet = os.path.normpath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
    chemin_json = os.path.join(racine_projet, "Scripts", "donnees_scene.json")
    with open(chemin_json, "r", encoding="utf-8") as f:
        donnees = json.load(f)

    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)

    if unreal.EditorAssetLibrary.does_asset_exist(CHEMIN_CARTE):
        if not level_sub.load_level(CHEMIN_CARTE):
            raise RuntimeError(f"Impossible d'ouvrir le niveau {CHEMIN_CARTE}")
        for ancien in list(actor_sub.get_all_level_actors()):
            if isinstance(
                ancien,
                (
                    unreal.StaticMeshActor,
                    unreal.SkeletalMeshActor,
                    unreal.CineCameraActor,
                    unreal.Light,
                    unreal.SkyLight,
                    unreal.SkyAtmosphere,
                    unreal.VolumetricCloud,
                    unreal.ExponentialHeightFog,
                    unreal.PostProcessVolume,
                ),
            ):
                actor_sub.destroy_actor(ancien)
    else:
        if not level_sub.new_level(CHEMIN_CARTE):
            raise RuntimeError(f"Impossible de créer le niveau {CHEMIN_CARTE}")

    materiaux_crees = {}
    materiaux_meta = {}
    for nom, spec in donnees.get("materiaux", {}).items():
        mat, meta = _creer_materiau(racine_projet, _nom_actif(nom, "Mat"), spec)
        materiaux_crees[nom] = mat
        materiaux_meta[nom] = meta

    modeles_importes = {}
    acteurs_poses = 0

    # Caméra cinéma (capteur 24 mm vertical, largeur adaptée au ratio de la scène)
    cam_data = donnees["camera"]
    cam = actor_sub.spawn_actor_from_class(
        unreal.CineCameraActor,
        _vecteur(cam_data["position"]),
        _rotateur(cam_data["rotation"]),
    )
    if cam:
        cam.set_actor_label("CameraHumalis")
        comp_cam = cam.get_cine_camera_component()
        largeur = max(1.0, float(donnees["scene"]["largeur"]))
        hauteur = max(1.0, float(donnees["scene"]["hauteur"]))
        ratio = largeur / hauteur
        capteur_h = 24.0
        capteur_l = capteur_h * ratio
        filmback = comp_cam.filmback
        filmback.sensor_width = capteur_l
        filmback.sensor_height = capteur_h
        comp_cam.filmback = filmback
        fov_v = max(5.0, min(160.0, float(cam_data.get("champ", 60.0))))
        focale = (capteur_h * 0.5) / math.tan(math.radians(fov_v) * 0.5)
        comp_cam.current_focal_length = focale
        acteurs_poses += 1

    # Ciel HDR éventuel (importé avant les lumières pour pouvoir le brancher sur SkyLight)
    ciel = donnees.get("ciel")
    tex_ciel = None
    if ciel and ciel.get("image"):
        tex_ciel = _importer_texture(racine_projet, ciel["image"], dest="/Game/Ciels", srgb=False)

    # Lumières : soleil, ponctuelle, projecteur (ASpotLight), panneau lumineux (ARectLight), ambiante (ASkyLight)
    a_soleil = False
    a_ciel_lum = False
    a_lumiere_locale = False
    for i, lum in enumerate(donnees.get("lumieres", [])):
        genre = lum["genre"]
        if genre == "soleil":
            a_soleil = True
            act = actor_sub.spawn_actor_from_class(
                unreal.DirectionalLight,
                unreal.Vector(0.0, 0.0, 500.0),
                _rotateur(lum["rotation"]),
            )
            if act:
                act.set_actor_label(f"Soleil_{i}")
                comp = act.light_component
                comp.set_mobility(unreal.ComponentMobility.MOVABLE)
                comp.set_intensity(float(lum.get("intensite", 3.0)) * 3.0)
                if lum.get("couleur"):
                    comp.set_light_color(_couleur(lum["couleur"]))
                comp.set_cast_shadows(bool(lum.get("ombres", True)))
                try:
                    comp.set_editor_property("atmosphere_sun_light", True)
                except Exception:
                    pass
                if lum.get("porteeOmbres"):
                    try:
                        comp.set_editor_property("dynamic_shadow_distance_movable_light", float(lum["porteeOmbres"]) * 100.0)
                    except Exception:
                        pass
                acteurs_poses += 1
        elif genre == "point":
            a_lumiere_locale = True
            act = actor_sub.spawn_actor_from_class(
                unreal.PointLight,
                _vecteur(lum["position"]),
                unreal.Rotator(0.0, 0.0, 0.0),
            )
            if act:
                act.set_actor_label(f"Lumiere_{i}")
                comp = act.point_light_component
                comp.set_mobility(unreal.ComponentMobility.MOVABLE)
                comp.set_intensity(float(lum.get("intensite", 1.0)) * 5000.0)
                comp.set_attenuation_radius(float(lum.get("portee", 10.0)) * 100.0)
                if lum.get("couleur"):
                    comp.set_light_color(_couleur(lum["couleur"]))
                acteurs_poses += 1
        elif genre == "projecteur":
            a_lumiere_locale = True
            act = actor_sub.spawn_actor_from_class(
                unreal.SpotLight,
                _vecteur(lum["position"]),
                _rotateur(lum["rotation"]),
            )
            if act:
                act.set_actor_label(f"Projecteur_{i}")
                comp = act.spot_light_component
                comp.set_mobility(unreal.ComponentMobility.MOVABLE)
                demi_angle = max(2.5, min(85.0, float(lum.get("angle", 45.0)) * 0.5))
                comp.set_outer_cone_angle(demi_angle)
                comp.set_inner_cone_angle(demi_angle * 0.75)
                comp.set_attenuation_radius(float(lum.get("portee", 15.0)) * 100.0)
                comp.set_intensity(float(lum.get("intensite", 10.0)) * 5000.0)
                if lum.get("couleur"):
                    comp.set_light_color(_couleur(lum["couleur"]))
                comp.set_cast_shadows(bool(lum.get("ombres", False)))
                acteurs_poses += 1
        elif genre == "panneau":
            a_lumiere_locale = True
            act = actor_sub.spawn_actor_from_class(
                unreal.RectLight,
                _vecteur(lum["position"]),
                _rotateur(lum["rotation"]),
            )
            if act:
                act.set_actor_label(f"PanneauLumineux_{i}")
                comp = act.rect_light_component
                comp.set_mobility(unreal.ComponentMobility.MOVABLE)
                comp.set_source_width(max(5.0, float(lum.get("largeur", 2.0)) * 100.0))
                comp.set_source_height(max(5.0, float(lum.get("hauteur", 1.0)) * 100.0))
                comp.set_attenuation_radius(float(lum.get("portee", 15.0)) * 100.0)
                comp.set_intensity(float(lum.get("intensite", 8.0)) * 3500.0)
                if lum.get("couleur"):
                    comp.set_light_color(_couleur(lum["couleur"]))
                comp.set_cast_shadows(bool(lum.get("ombres", False)))
                acteurs_poses += 1
        elif genre == "ambiante":
            a_ciel_lum = True
            act = actor_sub.spawn_actor_from_class(
                unreal.SkyLight,
                unreal.Vector(0.0, 0.0, 400.0),
                unreal.Rotator(0.0, 0.0, 0.0),
            )
            if act:
                act.set_actor_label("LumiereAmbiante")
                comp = act.light_component
                comp.set_mobility(unreal.ComponentMobility.MOVABLE)
                comp.set_intensity(max(0.2, float(lum.get("intensite", 0.3)) * 2.5))
                if lum.get("couleur"):
                    comp.set_light_color(_couleur(lum["couleur"]))
                if isinstance(tex_ciel, unreal.TextureCube):
                    comp.set_editor_property("source_type", unreal.SkyLightSourceType.SLS_SPECIFIED_CUBEMAP)
                    comp.set_editor_property("cubemap", tex_ciel)
                else:
                    comp.set_editor_property("real_time_capture", True)
                acteurs_poses += 1

    if not a_soleil and ciel and ciel.get("soleilRotation"):
        act = actor_sub.spawn_actor_from_class(
            unreal.DirectionalLight,
            unreal.Vector(0.0, 0.0, 500.0),
            _rotateur(ciel["soleilRotation"]),
        )
        if act:
            act.set_actor_label("SoleilDuCiel")
            comp = act.light_component
            comp.set_mobility(unreal.ComponentMobility.MOVABLE)
            comp.set_intensity(max(0.1, float(ciel.get("soleilIntensite", 3.0)) * 3.0))
            try:
                comp.set_editor_property("atmosphere_sun_light", True)
            except Exception:
                pass
            acteurs_poses += 1
    elif not a_soleil and not a_lumiere_locale:
        act = actor_sub.spawn_actor_from_class(
            unreal.DirectionalLight,
            unreal.Vector(0.0, 0.0, 500.0),
            unreal.Rotator(pitch=-45.0, yaw=-35.0, roll=0.0),
        )
        if act:
            act.set_actor_label("SoleilParDefaut")
            act.light_component.set_mobility(unreal.ComponentMobility.MOVABLE)
            act.light_component.set_intensity(6.0)
            acteurs_poses += 1

    if not a_ciel_lum:
        act = actor_sub.spawn_actor_from_class(
            unreal.SkyLight,
            unreal.Vector(0.0, 0.0, 400.0),
            unreal.Rotator(0.0, 0.0, 0.0),
        )
        if act:
            act.set_actor_label("CielLumiere")
            comp = act.light_component
            comp.set_mobility(unreal.ComponentMobility.MOVABLE)
            if isinstance(tex_ciel, unreal.TextureCube):
                comp.set_editor_property("source_type", unreal.SkyLightSourceType.SLS_SPECIFIED_CUBEMAP)
                comp.set_editor_property("cubemap", tex_ciel)
            else:
                comp.set_editor_property("real_time_capture", True)
            acteurs_poses += 1

    if ciel:
        atm = actor_sub.spawn_actor_from_class(unreal.SkyAtmosphere, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))
        if atm:
            atm.set_actor_label("Atmosphere")
            acteurs_poses += 1
        if float(ciel.get("nuages", 0.0)) > 0.0:
            nuages = actor_sub.spawn_actor_from_class(unreal.VolumetricCloud, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))
            if nuages:
                nuages.set_actor_label("Nuages")
                acteurs_poses += 1

    brouillard = donnees.get("brouillard")
    if brouillard:
        fog = actor_sub.spawn_actor_from_class(unreal.ExponentialHeightFog, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))
        if fog:
            fog.set_actor_label("Brouillard")
            comp = fog.component
            debut = float(brouillard.get("debut", 20.0))
            fin = max(debut + 1.0, float(brouillard.get("fin", 150.0)))
            comp.set_editor_property("start_distance", debut * 100.0)
            densite = max(0.002, min(0.25, 4.0 / max(10.0, fin - debut)))
            try:
                comp.set_editor_property("fog_density", densite)
            except Exception:
                pass
            if brouillard.get("couleur"):
                coul_fog = _couleur(brouillard["couleur"])
                if hasattr(comp, "set_fog_inscattering_color"):
                    comp.set_fog_inscattering_color(coul_fog)
                else:
                    comp.set_editor_property("fog_inscattering_luminance", coul_fog)
            if brouillard.get("rayons"):
                try:
                    comp.set_editor_property("enable_volumetric_fog", True)
                    comp.set_editor_property("volumetric_fog_scattering_distribution", 0.6)
                except Exception:
                    pass
            acteurs_poses += 1

    ppv = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))
    if ppv:
        ppv.set_actor_label("PostTraitementHumalis")
        ppv.set_editor_property("unbound", True)
        acteurs_poses += 1

    # Formes et modèles glTF
    for i, forme in enumerate(donnees.get("formes", [])):
        genre = forme["genre"]
        if genre in ("cube", "sphere", "plan", "eau"):
            if _poser_primitive(racine_projet, actor_sub, forme, materiaux_crees, i):
                acteurs_poses += 1
        elif genre == "modele":
            fichier = forme.get("fichier")
            if not fichier:
                continue
            if fichier not in modeles_importes:
                modeles_importes[fichier] = _importer_modele(racine_projet, fichier)
            info = modeles_importes[fichier]
            for j, mesh in enumerate(info["static"]):
                act = actor_sub.spawn_actor_from_class(
                    unreal.StaticMeshActor,
                    _vecteur(forme["position"]),
                    _rotateur(forme["rotation"]),
                )
                if act:
                    act.set_actor_label(f"Modele_{i}_{j}")
                    act.static_mesh_component.set_static_mesh(mesh)
                    act.set_actor_scale3d(_vecteur(forme["echelle"]))
                    if forme.get("sansOmbre"):
                        act.static_mesh_component.set_editor_property("cast_shadow", False)
                    nom_mat = forme.get("materiau")
                    if nom_mat and nom_mat in materiaux_crees and materiaux_crees[nom_mat]:
                        act.static_mesh_component.set_material(0, materiaux_crees[nom_mat])
                    acteurs_poses += 1
            for j, sk in enumerate(info["skeletal"]):
                act = actor_sub.spawn_actor_from_class(
                    unreal.SkeletalMeshActor,
                    _vecteur(forme["position"]),
                    _rotateur(forme["rotation"]),
                )
                if act:
                    act.set_actor_label(f"Squelette_{i}_{j}")
                    act.skeletal_mesh_component.set_skeletal_mesh_asset(sk)
                    act.set_actor_scale3d(_vecteur(forme["echelle"]))
                    if forme.get("sansOmbre"):
                        act.skeletal_mesh_component.set_editor_property("cast_shadow", False)
                    acteurs_poses += 1

    if not level_sub.save_current_level():
        raise RuntimeError(f"Impossible d'enregistrer le niveau {CHEMIN_CARTE}")
    unreal.EditorAssetLibrary.save_directory("/Game", only_if_is_dirty=False, recursive=True)

    # Relecture directe des acteurs et réglages depuis l'éditeur Unreal pour le rapport
    projecteurs_lus = []
    panneaux_lus = []
    classes_lues = {}
    brouillard_lu = None
    for act in actor_sub.get_all_level_actors():
        cls = act.get_class().get_name()
        classes_lues[cls] = classes_lues.get(cls, 0) + 1
        if isinstance(act, unreal.SpotLight):
            c = act.spot_light_component
            pos = act.get_actor_location()
            projecteurs_lus.append({
                "label": act.get_actor_label(),
                "position": {"x": pos.x, "y": pos.y, "z": pos.z},
                "outer_cone_angle": float(c.outer_cone_angle),
                "inner_cone_angle": float(c.inner_cone_angle),
                "attenuation_radius": float(c.attenuation_radius),
                "intensity": float(c.intensity),
                "cast_shadows": bool(c.cast_shadows),
            })
        elif isinstance(act, unreal.RectLight):
            c = act.rect_light_component
            pos = act.get_actor_location()
            panneaux_lus.append({
                "label": act.get_actor_label(),
                "position": {"x": pos.x, "y": pos.y, "z": pos.z},
                "source_width": float(c.source_width),
                "source_height": float(c.source_height),
                "attenuation_radius": float(c.attenuation_radius),
                "intensity": float(c.intensity),
                "cast_shadows": bool(c.cast_shadows),
            })
        elif isinstance(act, unreal.ExponentialHeightFog):
            c = act.component
            brouillard_lu = {
                "start_distance": float(c.get_editor_property("start_distance")),
                "volumetric_fog": bool(c.get_editor_property("enable_volumetric_fog")),
            }

    rapport = {
        "niveau": CHEMIN_CARTE,
        "acteurs": acteurs_poses,
        "classes": classes_lues,
        "modeles_importes": {k: len(v["static"]) + len(v["skeletal"]) for k, v in modeles_importes.items()},
        "nanite_actifs": sum(v["nanite_actifs"] for v in modeles_importes.values()),
        "projecteurs": projecteurs_lus,
        "panneaux": panneaux_lus,
        "materiaux": materiaux_meta,
        "brouillard": brouillard_lu,
        "camera": cam_data,
        "version_ue": unreal.SystemLibrary.get_engine_version(),
    }
    dossier_saved = os.path.join(racine_projet, "Saved")
    os.makedirs(dossier_saved, exist_ok=True)
    with open(os.path.join(dossier_saved, "humalis-import.json"), "w", encoding="utf-8") as f:
        json.dump(rapport, f, indent=2, ensure_ascii=False)
    unreal.log(f"Humalis : niveau {CHEMIN_CARTE} assemblé ({acteurs_poses} acteurs).")


_construire()
`;

export const SCRIPT_CAPTURER_APERCU_PY = `# -*- coding: utf-8 -*-
"""Produit par Humalis (cible unreal) : capture hors écran (sans fenêtre) de /Game/Cartes/Principale en PNG."""
import json
import math
import os
import unreal

CHEMIN_CARTE = "/Game/Cartes/Principale"
_ETAT = {"ticks": 0, "fini": False, "handle": None, "capture_actor": None, "rt": None, "sortie": ""}


def _finir(succes, message=""):
    if _ETAT["fini"]:
        return
    _ETAT["fini"] = True
    if _ETAT["handle"] is not None:
        unreal.unregister_slate_post_tick_callback(_ETAT["handle"])
        _ETAT["handle"] = None
    if _ETAT["capture_actor"] is not None:
        try:
            actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
            actor_sub.destroy_actor(_ETAT["capture_actor"])
        except Exception:
            pass
    if succes:
        unreal.log(f"Humalis : aperçu capturé dans {_ETAT['sortie']}")
    else:
        unreal.log_error(f"Humalis : échec de la capture hors écran : {message}")
    unreal.SystemLibrary.quit_editor()


def _sur_tick(_delta):
    if _ETAT["fini"]:
        return
    _ETAT["ticks"] += 1
    # Attendre quelques ticks pour laisser les shaders, textures et l'éclairage converger hors écran.
    if _ETAT["ticks"] < 24:
        return
    try:
        comp = _ETAT["capture_actor"].capture_component2d
        comp.capture_scene()
        options = unreal.ImageWriteOptions()
        options.format = unreal.DesiredImageFormat.PNG
        options.overwrite_file = True
        options.async_ = False
        options.compression_quality = 90
        unreal.ImageWriteBlueprintLibrary.export_to_disk(_ETAT["rt"], _ETAT["sortie"], options)
        if os.path.isfile(_ETAT["sortie"]) and os.path.getsize(_ETAT["sortie"]) > 0:
            _finir(True)
        else:
            _finir(False, "le fichier PNG n'a pas été écrit sur le disque")
    except Exception as exc:
        _finir(False, str(exc))


def _demarrer():
    racine_projet = os.path.normpath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
    chemin_json = os.path.join(racine_projet, "Scripts", "donnees_scene.json")
    with open(chemin_json, "r", encoding="utf-8") as f:
        donnees = json.load(f)

    sortie = os.environ.get("HUMALIS_CAPTURE_SORTIE") or os.path.join(racine_projet, "Rendus", "apercu.png")
    sortie = os.path.abspath(sortie)
    os.makedirs(os.path.dirname(sortie), exist_ok=True)
    _ETAT["sortie"] = sortie

    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    if not level_sub.load_level(CHEMIN_CARTE):
        _finir(False, f"impossible d'ouvrir {CHEMIN_CARTE}")
        return

    largeur = max(64, min(3840, int(donnees["scene"]["largeur"])))
    hauteur = max(64, min(2160, int(donnees["scene"]["hauteur"])))
    cam_data = donnees["camera"]

    pos = unreal.Vector(float(cam_data["position"]["x"]), float(cam_data["position"]["y"]), float(cam_data["position"]["z"]))
    rot = unreal.Rotator(pitch=float(cam_data["rotation"]["pitch"]), yaw=float(cam_data["rotation"]["yaw"]), roll=float(cam_data["rotation"]["roll"]))
    fov_v = max(5.0, min(160.0, float(cam_data.get("champ", 60.0))))
    ratio = float(largeur) / float(hauteur)
    fov_h = math.degrees(2.0 * math.atan(math.tan(math.radians(fov_v) * 0.5) * ratio))

    monde = unreal.get_editor_subsystem(unreal.UnrealEditorSubsystem).get_editor_world()
    rt = unreal.RenderingLibrary.create_render_target2d(monde, largeur, hauteur, unreal.TextureRenderTargetFormat.RTF_RGBA8_SRGB)
    if not rt:
        _finir(False, "impossible de créer TextureRenderTarget2D")
        return

    cap = actor_sub.spawn_actor_from_class(unreal.SceneCapture2D, pos, rot)
    if not cap:
        _finir(False, "impossible de créer SceneCapture2D")
        return

    comp = cap.capture_component2d
    comp.texture_target = rt
    comp.fov_angle = fov_h
    comp.capture_source = unreal.SceneCaptureSource.SCS_FINAL_TONE_CURVE_HDR
    comp.b_capture_every_frame = True
    comp.b_capture_on_movement = False
    comp.b_always_persist_rendering_state = True

    _ETAT["capture_actor"] = cap
    _ETAT["rt"] = rt
    _ETAT["handle"] = unreal.register_slate_post_tick_callback(_sur_tick)


_demarrer()
`;
