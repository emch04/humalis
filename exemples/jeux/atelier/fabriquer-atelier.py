# L'atelier, construit dans Blender : tout ce qu'un modèle .glb exporté par Blender apporte à Humalis.
#
#   blender -b -P fabriquer-atelier.py                      construit la scène et écrit atelier.glb et ses images
#   blender -b -P fabriquer-atelier.py -- --rendre rendu.png  rend aussi la même scène avec Eevee (comparaison)
#
# Le modèle porte :
# - une enseigne lumineuse (couleur d'émission tirée d'une image, force 6 : emissiveTexture et
#   KHR_materials_emissive_strength) ;
# - une vitre (transparence mélangée : alphaMode BLEND, vue des deux côtés : doubleSided) ;
# - une haie de feuillage découpé (alpha de l'image arrondi : alphaMode MASK) ;
# - une plante aux feuilles fines, vues des deux côtés (doubleSided) ;
# - un bac en bois dont l'ombre des recoins est cuite dans une image, sur un second jeu d'UV (occlusionTexture,
#   texCoord 1), par le groupe « glTF Material Output » ;
# - un sol dont la texture est déplacée, tournée et répétée par un nœud Mapping (KHR_texture_transform).
#
# Les formes écrites à la main dans atelier.humalis (le néon bleu, la vitre, le lierre) sont ajoutées à la scène de
# Blender pour la comparaison, dans une collection qui n'est pas exportée.
#
# Repère : Humalis et glTF ont y vers le haut ; Blender a z vers le haut. Un point (x, y, z) de Humalis est
# (x, -z, y) dans Blender.
import math
import os
import sys

import bpy
import numpy as np

DOSSIER = os.path.dirname(os.path.abspath(__file__))
ARGUMENTS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def blender(x, y, z):
    """Un point de Humalis dans le repère de Blender."""
    return (x, -z, y)


# ─── Les images, peintes ici (aucune ressource extérieure) ───

def ecrire_image(nom, pixels):
    """Enregistre un tableau (hauteur, largeur, 4) de 0 à 1 en PNG à côté du script ; rend l'image de Blender."""
    hauteur, largeur, _ = pixels.shape
    image = bpy.data.images.new(nom, largeur, hauteur, alpha=True)
    # Blender range les lignes du bas vers le haut.
    image.pixels.foreach_set(np.flipud(pixels).astype(np.float32).ravel())
    image.filepath_raw = os.path.join(DOSSIER, nom + '.png')
    image.file_format = 'PNG'
    image.save()
    return image


def image_damier():
    n = 256
    y, x = np.mgrid[0:n, 0:n] / n
    case = ((np.floor(x * 4) + np.floor(y * 4)) % 2).astype(float)
    veine = 0.04 * np.sin(x * 60 + np.sin(y * 9) * 2.0)
    clair = np.array([0.62, 0.47, 0.32])
    fonce = np.array([0.36, 0.24, 0.15])
    rgb = fonce[None, None, :] + (clair - fonce)[None, None, :] * case[..., None] + veine[..., None]
    return ecrire_image('damier', np.dstack([np.clip(rgb, 0, 1), np.ones((n, n))]))


def image_enseigne():
    """Un cadre et une flèche roses sur fond noir : là où l'image est claire, l'enseigne brille."""
    l, h = 256, 128
    y, x = np.mgrid[0:h, 0:l]
    cadre = (np.minimum.reduce([x - 8, l - 9 - x, y - 8, h - 9 - y]) >= 0) & (np.minimum.reduce([x - 16, l - 17 - x, y - 16, h - 17 - y]) < 0)
    tige = (np.abs(y - h / 2) < 9) & (x > 50) & (x < 170)
    pointe = (x >= 160) & (x < 215) & (np.abs(y - h / 2) < (215 - x) * 0.9)
    allume = (cadre | tige | pointe).astype(float)
    rose = np.array([1.0, 0.24, 0.67])
    rgb = allume[..., None] * rose[None, None, :]
    return ecrire_image('enseigne', np.dstack([rgb, np.ones((h, l))]))


def image_feuille():
    """Un rameau de feuilles vertes, transparent autour (son alpha sert à la découpe)."""
    n = 256
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n
    alpha = np.zeros((n, n))
    rgb = np.zeros((n, n, 3))
    # La tige, de bas en haut, puis des feuilles de part et d'autre, plus petites vers le haut.
    tige = (np.abs(x - 0.5 - 0.04 * np.sin(y * 6)) < 0.012) & (y > 0.08)
    alpha[tige] = 1
    rgb[tige] = (0.3, 0.42, 0.16)
    for k in range(9):
        t = 0.16 + k * 0.09
        cote = -1 if k % 2 else 1
        cx, cy = 0.5 + 0.04 * np.sin(t * 6) + cote * (0.15 - 0.008 * k), t
        angle = cote * 0.9 + 0.15
        longueur, largeur = 0.17 - 0.008 * k, 0.07 - 0.003 * k
        du, dv = x - cx, y - cy
        u = du * np.cos(angle) + dv * np.sin(angle)
        v = -du * np.sin(angle) + dv * np.cos(angle)
        dedans = (u / longueur) ** 2 + (v / largeur) ** 2 < 1
        teinte = np.array([0.16, 0.48, 0.14]) * (0.85 + 0.15 * (k % 3))
        rgb[dedans] = teinte * (1 - 0.3 * np.abs(v[dedans] / largeur))[..., None]
        rgb[dedans & (np.abs(v) < 0.005)] = (0.5, 0.72, 0.32)
        alpha[dedans] = 1
    return ecrire_image('feuille', np.dstack([np.clip(rgb, 0, 1), alpha]))


# ─── Les matériaux ───

def materiau(nom, couleur=(0.8, 0.8, 0.8, 1.0), rugosite=0.6, metal=0.0, double_face=False):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = couleur
    p.inputs['Roughness'].default_value = rugosite
    p.inputs['Metallic'].default_value = metal
    m.use_backface_culling = not double_face
    return m, p


def noeud_image(m, image, uv=None):
    arbre = m.node_tree
    t = arbre.nodes.new('ShaderNodeTexImage')
    t.image = image
    if uv:
        n = arbre.nodes.new('ShaderNodeUVMap')
        n.uv_map = uv
        arbre.links.new(n.outputs['UV'], t.inputs['Vector'])
    return t


def materiau_sol():
    m, p = materiau('sol', rugosite=0.75)
    t = noeud_image(m, image_damier())
    arbre = m.node_tree
    coord = arbre.nodes.new('ShaderNodeTexCoord')
    mapping = arbre.nodes.new('ShaderNodeMapping')
    mapping.vector_type = 'POINT'
    mapping.inputs['Location'].default_value = (0.2, 0.1, 0)
    mapping.inputs['Rotation'].default_value = (0, 0, math.radians(30))
    mapping.inputs['Scale'].default_value = (4, 4, 1)
    arbre.links.new(coord.outputs['UV'], mapping.inputs['Vector'])
    arbre.links.new(mapping.outputs['Vector'], t.inputs['Vector'])
    arbre.links.new(t.outputs['Color'], p.inputs['Base Color'])
    return m


def materiau_enseigne():
    m, p = materiau('enseigne', couleur=(0.02, 0.02, 0.02, 1), rugosite=0.4)
    t = noeud_image(m, image_enseigne())
    m.node_tree.links.new(t.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 6.0
    return m


def materiau_vitre():
    m, p = materiau('vitre', couleur=(0.78, 0.9, 1.0, 1), rugosite=0.05, double_face=True)
    p.inputs['Alpha'].default_value = 0.25
    m.surface_render_method = 'BLENDED'
    return m


def materiau_feuillage(image):
    m, p = materiau('feuillage', rugosite=0.55, double_face=True)
    t = noeud_image(m, image)
    arbre = m.node_tree
    arrondi = arbre.nodes.new('ShaderNodeMath')
    arrondi.operation = 'ROUND'
    arbre.links.new(t.outputs['Color'], p.inputs['Base Color'])
    arbre.links.new(t.outputs['Alpha'], arrondi.inputs[0])
    arbre.links.new(arrondi.outputs['Value'], p.inputs['Alpha'])
    m.surface_render_method = 'DITHERED'
    return m


def materiau_bac(image_occlusion):
    """Le bois du bac, et l'occlusion cuite branchée sur le groupe « glTF Material Output » (second jeu d'UV)."""
    m, p = materiau('bac', couleur=(0.55, 0.36, 0.2, 1), rugosite=0.7)
    from io_scene_gltf2.blender.com.material_helpers import create_settings_group, get_gltf_node_name
    groupe = bpy.data.node_groups.get(get_gltf_node_name()) or create_settings_group(get_gltf_node_name())
    arbre = m.node_tree
    sortie = arbre.nodes.new('ShaderNodeGroup')
    sortie.node_tree = groupe
    t = noeud_image(m, image_occlusion, uv='UVMap.001')
    separe = arbre.nodes.new('ShaderNodeSeparateColor')
    arbre.links.new(t.outputs['Color'], separe.inputs['Color'])
    arbre.links.new(separe.outputs['Red'], sortie.inputs['Occlusion'])
    arbre.nodes.active = t
    return m


# ─── Les objets ───

def boite(nom, centre, taille, mat, collection):
    """Une boîte (taille en x, y, z de Humalis) posée par son centre."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=blender(*centre))
    o = bpy.context.active_object
    o.name = nom
    o.scale = (taille[0], taille[2], taille[1])
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    deplacer(o, collection)
    return o


def plan(nom, centre, largeur, hauteur, mat, collection, rotation=(0, 0, 0), vertical=True):
    """Un plan de largeur × hauteur ; vertical, il fait face à la caméra (+z de Humalis)."""
    bpy.ops.mesh.primitive_plane_add(size=1, location=blender(*centre))
    o = bpy.context.active_object
    o.name = nom
    o.scale = (largeur, hauteur, 1)
    if vertical:
        o.rotation_euler = (math.radians(90) + rotation[0], rotation[1], rotation[2])
    else:
        o.rotation_euler = rotation
    bpy.ops.object.transform_apply(scale=True, rotation=True)
    o.data.materials.append(mat)
    deplacer(o, collection)
    return o


def deplacer(o, collection):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    collection.objects.link(o)


def bac(mat_bois, collection):
    """Un bac ouvert : une boîte creusée par le haut (ses coins intérieurs gardent l'ombre cuite)."""
    import bmesh
    bpy.ops.mesh.primitive_cube_add(size=1, location=blender(0.7, 0.25, -0.7))
    o = bpy.context.active_object
    o.name = 'bac'
    o.scale = (1.3, 0.9, 0.5)
    bpy.ops.object.transform_apply(scale=True)
    b = bmesh.new()
    b.from_mesh(o.data)
    haut = [f for f in b.faces if f.normal.z > 0.9][0]
    res = bmesh.ops.inset_region(b, faces=[haut], thickness=0.08)
    bmesh.ops.translate(b, verts=[v for f in [haut] for v in f.verts], vec=(0, 0, -0.4))
    del res
    b.to_mesh(o.data)
    b.free()
    # Deux jeux d'UV : le premier (celui du cube) pour le bois, le second sans recouvrement pour l'ombre cuite.
    o.data.uv_layers.new(name='UVMap.001')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    o.data.uv_layers.active = o.data.uv_layers['UVMap']
    bpy.ops.uv.cube_project(cube_size=1.0)
    o.data.uv_layers.active = o.data.uv_layers['UVMap.001']
    bpy.ops.uv.smart_project(island_margin=0.03)
    bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.append(mat_bois)
    deplacer(o, collection)
    return o


def plante(mat_feuille, mat_pot, collection):
    """Un pot et ses feuilles fines, de simples plans courbés : sans double face, on ne verrait pas leur dos."""
    bpy.ops.mesh.primitive_cylinder_add(radius=0.22, depth=0.4, location=blender(-1.0, 0.2, 0.7))
    pot = bpy.context.active_object
    pot.name = 'pot'
    pot.data.materials.append(mat_pot)
    deplacer(pot, collection)
    for i in range(6):
        angle = i * math.tau / 6 + 0.3
        bpy.ops.mesh.primitive_plane_add(size=1)
        f = bpy.context.active_object
        f.name = f'feuille-{i}'
        f.scale = (0.16, 0.7, 1)
        bpy.ops.object.transform_apply(scale=True)
        # La feuille se lève puis se penche vers l'extérieur.
        f.rotation_euler = (math.radians(-55), 0, angle)
        x, z = -1.0 + math.cos(angle) * 0.22, 0.7 + math.sin(angle) * 0.22
        f.location = blender(x, 0.62, z)
        f.data.materials.append(mat_feuille)
        deplacer(f, collection)


def construire():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    modele = bpy.data.collections.new('modele')
    a_la_main = bpy.data.collections.new('a-la-main')
    scene.collection.children.link(modele)
    scene.collection.children.link(a_la_main)

    feuille = image_feuille()
    mur, _ = materiau('mur', couleur=(0.52, 0.5, 0.47, 1), rugosite=0.9)
    pot, _ = materiau('pot', couleur=(0.42, 0.2, 0.12, 1), rugosite=0.8)
    vert, _ = materiau('feuille-fine', couleur=(0.12, 0.42, 0.12, 1), rugosite=0.5, double_face=True)

    plan('sol', (0, 0, -0.5), 8, 6, materiau_sol(), modele, vertical=False)
    plan('mur', (0, 2, -3), 8, 4, mur, modele)
    # L'enseigne : un caisson sombre, et sa face lumineuse (un plan, pour que l'image la couvre entière).
    boite('caisson', (0, 2.6, -2.95), (1.72, 0.9, 0.06), pot, modele)
    plan('enseigne', (0, 2.6, -2.915), 1.6, 0.8, materiau_enseigne(), modele)
    boite('vitre', (1.9, 0.85, 0.7), (1.2, 1.6, 0.03), materiau_vitre(), modele)
    haie = materiau_feuillage(feuille)
    for k, angle in enumerate((0, 60, 120)):
        plan(f'haie-{k}', (-2.4, 0.65, -1.4), 1.3, 1.3, haie, modele, rotation=(0, 0, math.radians(angle)))
    plante(vert, pot, modele)
    o = bac(None, modele)

    # Les formes de atelier.humalis, pour la comparaison seulement (non exportées).
    neon, pn = materiau('neon', couleur=(0.01, 0.01, 0.01, 1))
    pn.inputs['Emission Color'].default_value = (0.047, 0.58, 1.0, 1)
    pn.inputs['Emission Strength'].default_value = 5.0
    boite('neon', (-2.7, 2.2, -2.9), (0.08, 1.4, 0.08), neon, a_la_main)
    verre, pv = materiau('verre', couleur=(0.81, 0.91, 1.0, 1), rugosite=0.05, double_face=True)
    pv.inputs['Alpha'].default_value = 0.2
    verre.surface_render_method = 'BLENDED'
    plan('verre', (0.9, 0.6, 1.3), 0.8, 1.2, verre, a_la_main)
    lierre = materiau_feuillage(feuille)
    plan('lierre', (2.5, 1.7, -2.9), 1.4, 1.4, lierre, a_la_main)

    # L'ombre des recoins du bac, cuite avec Cycles dans le second jeu d'UV.
    image_occ = bpy.data.images.new('bac-occlusion', 256, 256, alpha=False)
    mat_bac = materiau_bac(image_occ)
    o.data.materials.clear()
    o.data.materials.append(mat_bac)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 64
    scene.cycles.device = 'CPU'
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    o.data.uv_layers.active = o.data.uv_layers['UVMap.001']
    bpy.ops.object.bake(type='AO', margin=4)
    o.data.uv_layers.active = o.data.uv_layers['UVMap']
    image_occ.filepath_raw = os.path.join(DOSSIER, 'bac-occlusion.png')
    image_occ.file_format = 'PNG'
    image_occ.save()

    # L'export : la collection « modele » seulement, sans lumières ni caméra (la page Humalis les pose).
    bpy.ops.object.select_all(action='DESELECT')
    for ob in modele.objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(DOSSIER, 'atelier.glb'),
        export_format='GLB',
        use_selection=True,
        export_cameras=False,
        export_lights=False,
        export_apply=True,
        export_yup=True,
    )
    return scene


def eclairer_et_rendre(scene, sortie):
    """La même lumière et la même caméra que atelier.humalis, rendues avec Eevee."""
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 960, 540
    scene.eevee.taa_render_samples = 64
    scene.view_settings.view_transform = 'Standard'
    monde = bpy.data.worlds.new('monde')
    monde.use_nodes = True
    fond = monde.node_tree.nodes['Background']
    fond.inputs['Color'].default_value = (0.015, 0.018, 0.028, 1)
    fond.inputs['Strength'].default_value = 1.0
    scene.world = monde
    # Le soleil : il va vers (-0,4, -1, -0,5) dans Humalis.
    soleil = bpy.data.lights.new('soleil', 'SUN')
    soleil.energy = 2.0
    soleil.angle = math.radians(2)
    s = bpy.data.objects.new('soleil', soleil)
    scene.collection.objects.link(s)
    d = np.array(blender(-0.4, -1.0, -0.5), dtype=float)
    d /= np.linalg.norm(d)
    s.rotation_mode = 'QUATERNION'
    from mathutils import Vector
    s.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(Vector(d))
    # La lampe chaude de l'atelier.
    lampe = bpy.data.lights.new('lampe', 'POINT')
    lampe.energy = 160
    lampe.color = (1.0, 0.82, 0.63)
    lampe.shadow_soft_size = 0.1
    # Dans Humalis, seules les ombres du soleil sont projetées : la lampe n'en fait pas ici non plus.
    lampe.use_shadow = False
    l = bpy.data.objects.new('lampe', lampe)
    l.location = blender(1.5, 2.2, 1.2)
    scene.collection.objects.link(l)
    # La caméra : a 0, 2,2, 6,5 regardant 0, 1,1, 0, champ de vision vertical de 50 degrés.
    cam = bpy.data.cameras.new('camera')
    cam.sensor_fit = 'VERTICAL'
    cam.angle = math.radians(50)
    c = bpy.data.objects.new('camera', cam)
    c.location = blender(0, 2.2, 6.5)
    cible = Vector(blender(0, 1.1, 0))
    c.rotation_euler = (cible - Vector(c.location)).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(c)
    scene.camera = c
    scene.render.filepath = sortie
    bpy.ops.render.render(write_still=True)


scene = construire()
if '--rendre' in ARGUMENTS:
    eclairer_et_rendre(scene, os.path.abspath(ARGUMENTS[ARGUMENTS.index('--rendre') + 1]))
