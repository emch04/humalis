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


def _chemin_media(racine_projet, relatif, extensions):
    racine = os.path.realpath(racine_projet)
    medias = os.path.join(racine, "Medias")
    chemin = os.path.realpath(os.path.join(racine, relatif))
    if os.path.commonpath([medias, chemin]) != medias or not chemin.lower().endswith(extensions):
        raise ValueError(f"Média hors du dossier Medias ou de format inattendu : {relatif}")
    return chemin


def _importer_texture(racine_projet, chemin_relatif, dest="/Game/Textures", est_normale=False, srgb=True):
    chemin_disque = _chemin_media(racine_projet, chemin_relatif, (
        ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".bmp", ".ico", ".avif", ".ktx2", ".hdr"))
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


def _importer_gltf_humalis(taches):
    """Importe des modèles glTF dans le repère de Humalis.

    Interchange range le z de glTF sur l'axe Y d'Unreal, quand Humalis (ses positions, ses rotations, la caméra) le
    range sur -X : un quart de tour en lacet, appliqué à toute la scène importée, remet chaque modèle dans le repère
    de Humalis. Le réglage d'Unreal n'est changé que le temps de l'import, et jamais enregistré.
    """
    pipeline = unreal.load_asset("/Interchange/Pipelines/DefaultGLTFAssetsPipeline")
    avant = pipeline.get_editor_property("import_offset_rotation") if pipeline is not None else None
    if pipeline is not None:
        pipeline.set_editor_property("import_offset_rotation", unreal.Rotator(pitch=0.0, yaw=90.0, roll=0.0))
    try:
        unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(taches)
    finally:
        if pipeline is not None:
            pipeline.set_editor_property("import_offset_rotation", avant)


def _importer_modele(racine_projet, chemin_relatif):
    chemin_disque = _chemin_media(racine_projet, chemin_relatif, (".glb", ".gltf"))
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
    _importer_gltf_humalis([tache])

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
    if forme.get("ancre"):
        acteur.tags.append(f"HumalisAncre:{forme['ancre']}")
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


def _importer_lut(racine_projet, chemin_relatif):
    tex = _importer_texture(racine_projet, chemin_relatif, dest="/Game/Etalonnages", srgb=False)
    if tex is not None:
        try:
            tex.set_editor_property("lod_group", unreal.TextureGroup.TEXTUREGROUP_COLOR_LOOKUP_TABLE)
        except Exception:
            pass
        try:
            tex.set_editor_property("mip_gen_settings", unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
        except Exception:
            pass
        try:
            tex.set_editor_property("srgb", False)
            unreal.EditorAssetLibrary.save_loaded_asset(tex)
        except Exception:
            pass
    return tex


def _creer_materiau_eau(nom_actif, couleur_eau, vagues, vent):
    chemin_dossier = "/Game/Materiaux"
    chemin_complet = f"{chemin_dossier}/{nom_actif}"
    if unreal.EditorAssetLibrary.does_asset_exist(chemin_complet):
        unreal.EditorAssetLibrary.delete_asset(chemin_complet)
    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    mat = asset_tools.create_asset(nom_actif, chemin_dossier, unreal.Material, unreal.MaterialFactoryNew())
    if not mat:
        return None, {}
    mel = unreal.MaterialEditingLibrary
    mat.set_editor_property("blend_mode", unreal.BlendMode.BLEND_TRANSLUCENT)
    mat.set_editor_property("two_sided", True)
    try:
        mat.set_editor_property("translucency_lighting_mode", unreal.TranslucencyLightingMode.TLM_SURFACE_FORWARD_SHADING)
    except Exception:
        pass

    n_col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -360, -140)
    n_col.set_editor_property("constant", _couleur(couleur_eau))
    mel.connect_material_property(n_col, "", unreal.MaterialProperty.MP_BASE_COLOR)

    n_rug = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 20)
    n_rug.set_editor_property("r", max(0.02, min(0.35, 0.04 + float(vagues) * 0.15)))
    mel.connect_material_property(n_rug, "", unreal.MaterialProperty.MP_ROUGHNESS)

    n_spec = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 100)
    n_spec.set_editor_property("r", 0.9)
    mel.connect_material_property(n_spec, "", unreal.MaterialProperty.MP_SPECULAR)

    n_op = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 180)
    n_op.set_editor_property("r", 0.78)
    mel.connect_material_property(n_op, "", unreal.MaterialProperty.MP_OPACITY)

    try:
        n_ior = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -360, 260)
        n_ior.set_editor_property("r", 1.333)
        mel.connect_material_property(n_ior, "", unreal.MaterialProperty.MP_REFRACTION)
    except Exception:
        pass

    if float(vagues) > 0.0:
        try:
            force_vent = float(vent.get("force", 0.0)) if vent else 0.0
            amp = float(vagues) * 8.0 * (0.5 + force_vent)
            n_time = mel.create_material_expression(mat, unreal.MaterialExpressionTime, -700, 360)
            n_sin = mel.create_material_expression(mat, unreal.MaterialExpressionSine, -520, 360)
            mel.connect_material_expressions(n_time, "", n_sin, "")
            n_amp = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -520, 460)
            n_amp.set_editor_property("constant", unreal.LinearColor(0.0, 0.0, amp, 1.0))
            n_mul = mel.create_material_expression(mat, unreal.MaterialExpressionMultiply, -320, 380)
            mel.connect_material_expressions(n_sin, "", n_mul, "A")
            mel.connect_material_expressions(n_amp, "", n_mul, "B")
            mel.connect_material_property(n_mul, "", unreal.MaterialProperty.MP_WORLD_POSITION_OFFSET)
        except Exception:
            pass

    try:
        mel.recompile_material(mat)
    except RuntimeError:
        pass
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    return mat, {"blend_mode": str(mat.get_editor_property("blend_mode"))}


def _creer_materiau_terrain(racine_projet, nom_actif, spec_plat, spec_pente):
    chemin_dossier = "/Game/Materiaux"
    chemin_complet = f"{chemin_dossier}/{nom_actif}"
    if unreal.EditorAssetLibrary.does_asset_exist(chemin_complet):
        unreal.EditorAssetLibrary.delete_asset(chemin_complet)
    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    mat = asset_tools.create_asset(nom_actif, chemin_dossier, unreal.Material, unreal.MaterialFactoryNew())
    if not mat:
        return None
    mel = unreal.MaterialEditingLibrary

    def _source_couleur(spec, y_off):
        if spec and spec.get("texture"):
            tex = _importer_texture(racine_projet, spec["texture"])
            if tex:
                n_tex = mel.create_material_expression(mat, unreal.MaterialExpressionTextureSample, -620, y_off)
                n_tex.set_editor_property("texture", tex)
                rep = float(spec.get("repetition", 1.0))
                if rep != 1.0 and rep > 0.0:
                    uv = mel.create_material_expression(mat, unreal.MaterialExpressionTextureCoordinate, -860, y_off)
                    uv.set_editor_property("u_tiling", rep)
                    uv.set_editor_property("v_tiling", rep)
                    mel.connect_material_expressions(uv, "", n_tex, "UVs")
                return n_tex, "RGB"
        coul = (spec or {}).get("couleur", {"r": 0.4, "g": 0.55, "b": 0.3, "a": 1.0})
        n_col = mel.create_material_expression(mat, unreal.MaterialExpressionConstant3Vector, -620, y_off)
        n_col.set_editor_property("constant", _couleur(coul))
        return n_col, ""

    n_plat, pin_plat = _source_couleur(spec_plat, -240)
    n_pente, pin_pente = _source_couleur(spec_pente, 40)

    # Mélange selon la pente (35° à 45° : cos(45°)=0.707, cos(35°)=0.819 sur VertexNormalWS.B = Z_UE)
    n_vn = mel.create_material_expression(mat, unreal.MaterialExpressionVertexNormalWS, -860, 260)
    n_mask = mel.create_material_expression(mat, unreal.MaterialExpressionComponentMask, -640, 260)
    n_mask.set_editor_property("r", False)
    n_mask.set_editor_property("g", False)
    n_mask.set_editor_property("b", True)
    n_mask.set_editor_property("a", False)
    mel.connect_material_expressions(n_vn, "", n_mask, "")

    n_sub = mel.create_material_expression(mat, unreal.MaterialExpressionSubtract, -460, 260)
    n_c45 = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -640, 360)
    n_c45.set_editor_property("r", 0.7071)
    mel.connect_material_expressions(n_mask, "", n_sub, "A")
    mel.connect_material_expressions(n_c45, "", n_sub, "B")

    n_div = mel.create_material_expression(mat, unreal.MaterialExpressionDivide, -320, 260)
    n_span = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -460, 360)
    n_span.set_editor_property("r", 0.112)
    mel.connect_material_expressions(n_sub, "", n_div, "A")
    mel.connect_material_expressions(n_span, "", n_div, "B")

    n_clamp = mel.create_material_expression(mat, unreal.MaterialExpressionClamp, -180, 260)
    mel.connect_material_expressions(n_div, "", n_clamp, "")

    n_lerp = mel.create_material_expression(mat, unreal.MaterialExpressionLinearInterpolate, -40, -80)
    mel.connect_material_expressions(n_pente, pin_pente, n_lerp, "A")
    mel.connect_material_expressions(n_plat, pin_plat, n_lerp, "B")
    mel.connect_material_expressions(n_clamp, "", n_lerp, "Alpha")
    mel.connect_material_property(n_lerp, "", unreal.MaterialProperty.MP_BASE_COLOR)

    n_rug = mel.create_material_expression(mat, unreal.MaterialExpressionConstant, -220, 120)
    n_rug.set_editor_property("r", float((spec_plat or {}).get("rugosite", 0.85)))
    mel.connect_material_property(n_rug, "", unreal.MaterialProperty.MP_ROUGHNESS)

    try:
        mel.recompile_material(mat)
    except RuntimeError:
        pass
    unreal.EditorAssetLibrary.save_loaded_asset(mat)
    return mat


def _assembler_carte(racine_projet, donnees, level_sub, actor_sub, modeles_importes, materiaux_crees, materiaux_meta):
    chemin_carte = donnees.get("carte", CHEMIN_CARTE)
    if unreal.EditorAssetLibrary.does_asset_exist(chemin_carte):
        if not level_sub.load_level(chemin_carte):
            raise RuntimeError(f"Impossible d'ouvrir le niveau {chemin_carte}")
        classes_nettoyage = tuple(
            c
            for c in (
                unreal.StaticMeshActor,
                unreal.SkeletalMeshActor,
                unreal.CineCameraActor,
                unreal.Light,
                unreal.SkyLight,
                unreal.SkyAtmosphere,
                unreal.VolumetricCloud,
                unreal.ExponentialHeightFog,
                unreal.PostProcessVolume,
                getattr(unreal, "BoxReflectionCapture", None),
                getattr(unreal, "WindDirectionalSource", None),
            )
            if c is not None
        )
        for ancien in list(actor_sub.get_all_level_actors()):
            if isinstance(ancien, classes_nettoyage) or "HumalisInstances" in list(ancien.tags):
                actor_sub.destroy_actor(ancien)
    else:
        if not level_sub.new_level(chemin_carte):
            raise RuntimeError(f"Impossible de créer le niveau {chemin_carte}")

    specs_materiaux = donnees.get("materiaux", {})
    for nom, spec in specs_materiaux.items():
        if nom not in materiaux_crees:
            mat, meta = _creer_materiau(racine_projet, _nom_actif(nom, "Mat"), spec)
            materiaux_crees[nom] = mat
            materiaux_meta[nom] = meta

    acteurs_poses = 0
    scene_info = donnees["scene"]

    # Caméra cinéma (capteur 24 mm vertical, largeur adaptée au ratio de la scène + mise au point U3)
    cam_data = donnees["camera"]
    cam = actor_sub.spawn_actor_from_class(
        unreal.CineCameraActor,
        _vecteur(cam_data["position"]),
        _rotateur(cam_data["rotation"]),
    )
    if cam:
        cam.set_actor_label("CameraHumalis")
        comp_cam = cam.get_cine_camera_component()
        largeur = max(1.0, float(scene_info["largeur"]))
        hauteur = max(1.0, float(scene_info["hauteur"]))
        ratio = largeur / hauteur
        capteur_h = 24.0
        capteur_l = capteur_h * ratio
        filmback = comp_cam.filmback
        filmback.sensor_width = capteur_l
        filmback.sensor_height = capteur_h
        comp_cam.filmback = filmback
        if cam_data.get("focale") is not None:
            comp_cam.current_focal_length = float(cam_data["focale"])
        else:
            fov_v = max(5.0, min(160.0, float(cam_data.get("champ", 60.0))))
            focale = (capteur_h * 0.5) / math.tan(math.radians(fov_v) * 0.5)
            comp_cam.current_focal_length = focale
        map_data = cam_data.get("miseAuPoint")
        if map_data:
            fs = comp_cam.focus_settings
            fs.focus_method = unreal.CameraFocusMethod.MANUAL
            fs.manual_focus_distance = max(10.0, float(map_data.get("distanceCm", 1000.0)))
            comp_cam.focus_settings = fs
            flou = max(0.0, min(1.0, float(map_data.get("flou", 0.5))))
            comp_cam.current_aperture = max(1.4, min(16.0, 1.4 + (1.0 - flou) * 8.0))
        if cam_data.get("ouverture") is not None:
            comp_cam.current_aperture = float(cam_data["ouverture"])
        acteurs_poses += 1

    # Ciel HDR éventuel
    ciel = donnees.get("ciel")
    tex_ciel = None
    if ciel and ciel.get("image"):
        tex_ciel = _importer_texture(racine_projet, ciel["image"], dest="/Game/Ciels", srgb=False)

    # Lumières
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

    # Vent directionnel (U3)
    vent = scene_info.get("vent")
    vent_lu = None
    if vent and hasattr(unreal, "WindDirectionalSource"):
        w_act = actor_sub.spawn_actor_from_class(
            unreal.WindDirectionalSource,
            unreal.Vector(0.0, 0.0, 200.0),
            _rotateur(vent["rotation"]),
        )
        if w_act:
            w_act.set_actor_label("VentHumalis")
            w_comp = w_act.component
            force = max(0.0, float(vent.get("force", 0.4)))
            try:
                w_comp.set_strength(force)
                w_comp.set_speed(0.5 + force * 1.5)
            except Exception:
                pass
            vent_lu = {"strength": force, "speed": 0.5 + force * 1.5}
            acteurs_poses += 1

    # PostProcessVolume : rendu realiste (Lumen, exposition, halo, AO, LUT .cube) et lumiere indirecte
    ppv = actor_sub.spawn_actor_from_class(unreal.PostProcessVolume, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))
    if ppv:
        ppv.set_actor_label("PostTraitementHumalis")
        ppv.set_editor_property("unbound", True)
        settings = ppv.get_editor_property("settings")
        if scene_info.get("realiste") or scene_info.get("lumiereIndirecte"):
            try:
                settings.set_editor_property("override_dynamic_global_illumination_method", True)
                settings.set_editor_property("dynamic_global_illumination_method", unreal.DynamicGlobalIlluminationMethod.LUMEN)
                settings.set_editor_property("override_reflection_method", True)
                settings.set_editor_property("reflection_method", unreal.ReflectionMethod.LUMEN)
            except Exception:
                pass
        if scene_info.get("lumiereIndirecteSuitSoleil"):
            try:
                settings.set_editor_property("override_lumen_scene_lighting_update_speed", True)
                settings.set_editor_property("lumen_scene_lighting_update_speed", 4.0)
                settings.set_editor_property("override_lumen_final_gather_lighting_update_speed", True)
                settings.set_editor_property("lumen_final_gather_lighting_update_speed", 4.0)
            except Exception:
                pass
        reg = scene_info.get("reglagesRealiste")
        if reg:
            try:
                if "exposition" in reg:
                    settings.set_editor_property("override_auto_exposure_method", True)
                    settings.set_editor_property("auto_exposure_method", unreal.AutoExposureMethod.AEM_MANUAL)
                    settings.set_editor_property("override_auto_exposure_bias", True)
                    settings.set_editor_property("auto_exposure_bias", math.log2(max(0.05, float(reg["exposition"]))))
                else:
                    settings.set_editor_property("override_auto_exposure_method", True)
                    settings.set_editor_property("auto_exposure_method", unreal.AutoExposureMethod.AEM_HISTOGRAM)
            except Exception:
                pass
            try:
                settings.set_editor_property("override_bloom_intensity", True)
                settings.set_editor_property("bloom_intensity", 0.0 if reg.get("sansHalo") else float(reg.get("halo", 0.4)) * 1.2)
            except Exception:
                pass
            try:
                settings.set_editor_property("override_ambient_occlusion_intensity", True)
                settings.set_editor_property("ambient_occlusion_intensity", 0.0 if reg.get("sansContact") else 0.6)
            except Exception:
                pass
            et = reg.get("etalonnage")
            if et and et.get("image"):
                tex_lut = _importer_lut(racine_projet, et["image"])
                if tex_lut is not None:
                    try:
                        settings.set_editor_property("override_color_grading_lut", True)
                        settings.set_editor_property("color_grading_lut", tex_lut)
                        settings.set_editor_property("override_color_grading_intensity", True)
                        settings.set_editor_property("color_grading_intensity", max(0.0, min(1.0, float(et.get("force", 1.0)))))
                    except Exception:
                        pass
        ppv.set_editor_property("settings", settings)
        acteurs_poses += 1

    # Lieux de reflets (BoxReflectionCapture, U3)
    reflets_lus = []
    for i, ref in enumerate(donnees.get("reflets", [])):
        if hasattr(unreal, "BoxReflectionCapture"):
            cap = actor_sub.spawn_actor_from_class(
                unreal.BoxReflectionCapture,
                _vecteur(ref["position"]),
                unreal.Rotator(0.0, 0.0, 0.0),
            )
            if cap:
                cap.set_actor_label(f"Reflets_{i}")
                cap.set_actor_scale3d(_vecteur(ref["echelle"]))
                pos = cap.get_actor_location()
                reflets_lus.append({
                    "label": cap.get_actor_label(),
                    "position": {"x": pos.x, "y": pos.y, "z": pos.z},
                })
                acteurs_poses += 1

    # Surfaces d'eau (U3)
    eaux_lues = []
    mesh_plan = unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Plane.Plane")
    for i, eau in enumerate(donnees.get("eaux", [])):
        if not mesh_plan:
            continue
        act = actor_sub.spawn_actor_from_class(
            unreal.StaticMeshActor,
            _vecteur(eau["position"]),
            _rotateur(eau["rotation"]),
        )
        if act:
            act.set_actor_label(f"Eau_{i}")
            act.static_mesh_component.set_static_mesh(mesh_plan)
            act.set_actor_scale3d(_vecteur(eau["echelle"]))
            act.static_mesh_component.set_editor_property("cast_shadow", False)
            mat_eau, meta_eau = _creer_materiau_eau(f"Eau_{_nom_actif(scene_info['nom'], 'S')}_{i}", eau["couleur"], eau.get("vagues", 0.15), vent)
            if mat_eau:
                act.static_mesh_component.set_material(0, mat_eau)
            eaux_lues.append({
                "label": act.get_actor_label(),
                "vagues": float(eau.get("vagues", 0.15)),
                "blend_mode": meta_eau.get("blend_mode", ""),
            })
            acteurs_poses += 1

    # Terrains (.glb généré depuis .hterr + matériau de pente 35°–45°, U3)
    terrains_lus = []
    for i, ter in enumerate(donnees.get("terrains", [])):
        fichier = ter.get("fichier")
        if not fichier:
            continue
        if fichier not in modeles_importes:
            modeles_importes[fichier] = _importer_modele(racine_projet, fichier)
        info = modeles_importes[fichier]
        mat_ter = None
        nom_plat = ter.get("materiau")
        nom_pente = ter.get("materiauPente")
        if nom_pente:
            mat_ter = _creer_materiau_terrain(
                racine_projet,
                f"Terrain_{_nom_actif(scene_info['nom'], 'S')}_{i}",
                specs_materiaux.get(nom_plat) if nom_plat else None,
                specs_materiaux.get(nom_pente),
            )
        elif nom_plat and nom_plat in materiaux_crees:
            mat_ter = materiaux_crees[nom_plat]
        for j, mesh in enumerate(info["static"]):
            act = actor_sub.spawn_actor_from_class(
                unreal.StaticMeshActor,
                _vecteur(ter["position"]),
                unreal.Rotator(0.0, 0.0, 0.0),
            )
            if act:
                act.set_actor_label(f"Terrain_{i}_{j}")
                act.static_mesh_component.set_static_mesh(mesh)
                if mat_ter:
                    act.static_mesh_component.set_material(0, mat_ter)
                terrains_lus.append({
                    "label": act.get_actor_label(),
                    "materiau": nom_plat,
                    "materiau_pente": nom_pente,
                })
                acteurs_poses += 1

    # Formes et modèles glTF
    for i, forme in enumerate(donnees.get("formes", [])):
        genre = forme["genre"]
        if genre in ("cube", "sphere", "plan"):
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
                    if forme.get("ancre"):
                        act.tags = list(act.tags) + [f"HumalisAncre:{forme['ancre']}"]
                    act.static_mesh_component.set_static_mesh(mesh)
                    act.set_actor_scale3d(_vecteur(forme["echelle"]))
                    if forme.get("sansOmbre"):
                        act.static_mesh_component.set_editor_property("cast_shadow", False)
                    if forme.get("feuillage"):
                        act.tags = list(act.tags) + ["HumalisFeuillage"]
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
                    if forme.get("ancre"):
                        act.tags = list(act.tags) + [f"HumalisAncre:{forme['ancre']}"]
                    act.skeletal_mesh_component.set_skeletal_mesh_asset(sk)
                    act.set_actor_scale3d(_vecteur(forme["echelle"]))
                    if forme.get("sansOmbre"):
                        act.skeletal_mesh_component.set_editor_property("cast_shadow", False)
                    acteurs_poses += 1

    # Instances HISM (modeles ... selon, U3)
    instances_lues = []
    for i, grp in enumerate(donnees.get("instances", [])):
        fichier = grp.get("fichier")
        transfos = grp.get("transformations", [])
        if not fichier:
            continue
        if fichier not in modeles_importes:
            modeles_importes[fichier] = _importer_modele(racine_projet, fichier)
        if grp.get("modeleLointain") and grp["modeleLointain"] not in modeles_importes:
            modeles_importes[grp["modeleLointain"]] = _importer_modele(racine_projet, grp["modeleLointain"])
        info = modeles_importes[fichier]
        portee_cm = int(max(100.0, float(grp.get("portee", 200.0)) * 100.0))
        for j, mesh in enumerate(info["static"]):
            act = actor_sub.spawn_actor_from_class(unreal.Actor, unreal.Vector(0.0, 0.0, 0.0), unreal.Rotator(0.0, 0.0, 0.0))
            if not act:
                continue
            act.set_actor_label(f"Instances_{i}_{j}")
            tags = ["HumalisInstances"]
            if grp.get("feuillage"):
                tags.append("HumalisFeuillage")
            act.tags = tags
            comp_cls = getattr(unreal, "HierarchicalInstancedStaticMeshComponent", unreal.InstancedStaticMeshComponent)
            comp = None
            if hasattr(unreal, "SubobjectDataSubsystem"):
                sub = unreal.get_engine_subsystem(unreal.SubobjectDataSubsystem)
                lib = unreal.SubobjectDataBlueprintFunctionLibrary
                handles = sub.k2_gather_subobject_data_for_instance(act)
                if handles:
                    params = unreal.AddNewSubobjectParams(parent_handle=handles[0], new_class=comp_cls)
                    new_handle, _fail = sub.add_new_subobject(params)
                    comp = lib.get_object(lib.get_data(new_handle))
            if comp:
                comp.set_static_mesh(mesh)
                try:
                    comp.set_cull_distances(0, portee_cm)
                except Exception:
                    pass
                if grp.get("sansOmbre"):
                    comp.set_editor_property("cast_shadow", False)
                for tr in transfos:
                    t = unreal.Transform(
                        location=_vecteur(tr["position"]),
                        rotation=_rotateur(tr["rotation"]),
                        scale=_vecteur(tr["echelle"]),
                    )
                    comp.add_instance(t, True)
                instances_lues.append({
                    "label": act.get_actor_label(),
                    "count": int(comp.get_instance_count()),
                    "cull_distance_max": portee_cm,
                    "feuillage": bool(grp.get("feuillage", False)),
                    "modele_lointain": grp.get("modeleLointain"),
                })
                acteurs_poses += 1

    if not level_sub.save_current_level():
        raise RuntimeError(f"Impossible d'enregistrer le niveau {chemin_carte}")

    # Relecture directe des acteurs et réglages depuis l'éditeur Unreal
    projecteurs_lus = []
    panneaux_lus = []
    classes_lues = {}
    brouillard_lu = None
    ppv_lu = None
    cam_lue = None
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
        elif isinstance(act, unreal.PostProcessVolume):
            st = act.get_editor_property("settings")
            lumen_gi = "LUMEN" in str(st.get_editor_property("dynamic_global_illumination_method"))
            lut_obj = None
            try:
                lut_obj = st.get_editor_property("color_grading_lut")
            except Exception:
                pass
            lumen_speed = 1.0
            try:
                lumen_speed = float(st.get_editor_property("lumen_scene_lighting_update_speed"))
            except Exception:
                pass
            ppv_lu = {
                "lumen_gi": lumen_gi,
                "lumen_update_speed": lumen_speed,
                "bloom_intensity": float(st.get_editor_property("bloom_intensity")),
                "color_grading_intensity": float(st.get_editor_property("color_grading_intensity")),
                "color_grading_lut": lut_obj is not None,
            }
        elif isinstance(act, unreal.CineCameraActor):
            cc = act.get_cine_camera_component()
            fs = cc.focus_settings
            cam_lue = {
                "position": cam_data["position"],
                "rotation": cam_data["rotation"],
                "champ": cam_data.get("champ", 60.0),
                "focal_length": float(cc.current_focal_length),
                "current_aperture": float(cc.current_aperture),
                "focus_method": str(fs.focus_method),
                "manual_focus_distance": float(fs.manual_focus_distance),
            }

    return {
        "niveau": chemin_carte,
        "nom": scene_info["nom"],
        "acteurs": acteurs_poses,
        "classes": classes_lues,
        "projecteurs": projecteurs_lus,
        "panneaux": panneaux_lus,
        "reflets": reflets_lus,
        "eaux": eaux_lues,
        "terrains": terrains_lus,
        "instances": instances_lues,
        "brouillard": brouillard_lu,
        "vent": vent_lu,
        "post_process": ppv_lu,
        "camera": cam_lue or cam_data,
    }


def _construire():
    racine_projet = os.path.normpath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
    chemin_json = os.path.join(racine_projet, "Scripts", "donnees_scene.json")
    with open(chemin_json, "r", encoding="utf-8") as f:
        donnees = json.load(f)

    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)

    modeles_importes = {}
    materiaux_crees = {}
    materiaux_meta = {}
    liste_scenes = donnees.get("scenes") or [donnees]
    cartes = {}
    premier = None
    for sc in liste_scenes:
        res = _assembler_carte(racine_projet, sc, level_sub, actor_sub, modeles_importes, materiaux_crees, materiaux_meta)
        cartes[sc["scene"]["nom"]] = res
        if premier is None:
            premier = res

    if len(liste_scenes) > 1 and unreal.EditorAssetLibrary.does_asset_exist(CHEMIN_CARTE):
        level_sub.load_level(CHEMIN_CARTE)
    # Si le projet contient des séquences cinématographiques (U5), assemble les ULevelSequence dans /Game/Sequences/,
    # une seule fois, sur la carte principale (rechargée ci-dessus quand il y a plusieurs scènes).
    script_seq = os.path.join(racine_projet, "Scripts", "construire_sequences.py")
    if os.path.isfile(script_seq):
        import sys
        dossier_scripts = os.path.join(racine_projet, "Scripts")
        if dossier_scripts not in sys.path:
            sys.path.insert(0, dossier_scripts)
        import construire_sequences
        construire_sequences.construire_toutes_sequences(recharger_niveau=False)

    unreal.EditorAssetLibrary.save_directory("/Game", only_if_is_dirty=False, recursive=True)

    rapport = {
        **premier,
        "cartes": cartes,
        "modeles_importes": {k: len(v["static"]) + len(v["skeletal"]) for k, v in modeles_importes.items()},
        "nanite_actifs": sum(v["nanite_actifs"] for v in modeles_importes.values()),
        "materiaux": materiaux_meta,
        "version_ue": unreal.SystemLibrary.get_engine_version(),
    }
    dossier_saved = os.path.join(racine_projet, "Saved")
    os.makedirs(dossier_saved, exist_ok=True)
    with open(os.path.join(dossier_saved, "humalis-import.json"), "w", encoding="utf-8") as f:
        json.dump(rapport, f, indent=2, ensure_ascii=False)
    unreal.log(f"Humalis : {len(cartes)} niveau(x) assemblé(s) ({premier['acteurs']} acteurs sur {CHEMIN_CARTE}).")


_construire()
`;

export const SCRIPT_CAPTURER_APERCU_PY = `# -*- coding: utf-8 -*-
"""Produit par Humalis (cible unreal) : capture hors écran (sans fenêtre) de /Game/Cartes/Principale en PNG."""
import json
import math
import os
import unreal

CHEMIN_CARTE = "/Game/Cartes/Principale"


def _capturer():
    racine_projet = os.path.normpath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
    chemin_json = os.path.join(racine_projet, "Scripts", "donnees_scene.json")
    with open(chemin_json, "r", encoding="utf-8") as f:
        donnees = json.load(f)

    sortie = os.environ.get("HUMALIS_CAPTURE_SORTIE") or os.path.join(racine_projet, "Rendus", "apercu.png")
    sortie = os.path.abspath(sortie)
    os.makedirs(os.path.dirname(sortie), exist_ok=True)

    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    if not level_sub.load_level(CHEMIN_CARTE):
        raise RuntimeError(f"impossible d'ouvrir {CHEMIN_CARTE}")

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
        raise RuntimeError("impossible de créer TextureRenderTarget2D")

    cap = actor_sub.spawn_actor_from_class(unreal.SceneCapture2D, pos, rot)
    if not cap:
        raise RuntimeError("impossible de créer SceneCapture2D")

    try:
        comp = cap.capture_component2d
        comp.texture_target = rt
        comp.fov_angle = fov_h
        comp.capture_source = unreal.SceneCaptureSource.SCS_FINAL_TONE_CURVE_HDR
        comp.capture_every_frame = False
        comp.capture_on_movement = False
        comp.always_persist_rendering_state = True

        # Plusieurs captures successives pour amorcer l'état persistant (Lumen, exposition, textures).
        for _ in range(4):
            comp.capture_scene()

        options = unreal.ImageWriteOptions()
        options.format = unreal.DesiredImageFormat.PNG
        options.overwrite_file = True
        options.async_ = False
        options.compression_quality = 90
        unreal.ImageWriteBlueprintLibrary.export_to_disk(rt, sortie, options)

        if not (os.path.isfile(sortie) and os.path.getsize(sortie) > 0):
            raise RuntimeError("le fichier PNG n'a pas été écrit sur le disque")
        unreal.log(f"Humalis : aperçu capturé dans {sortie}")
    finally:
        try:
            actor_sub.destroy_actor(cap)
        except Exception:
            pass


_capturer()
`;
