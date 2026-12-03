# La scène du cinéma rendue avec Eevee, pour la comparer à l'image de « rendu realiste » :
#
#   blender -b -P fabriquer-cinema.py -- --rendre eevee.png
#
# Le modèle est atelier.glb (construit par exemples/jeux/atelier/fabriquer-atelier.py) ; les formes écrites à la main
# dans cinema.humalis (le néon, la vitre, le lierre, la boule de chrome), les lumières et la caméra sont posées ici aux
# mêmes places. Les réglages suivent ceux de la scène « avec » :
# - le rendu filmique AgX (celui de Humalis) et l'exposition 0 (Humalis garde l'exposition 1 dans cette scène) ;
# - le halo, par le nœud « Glare » du compositeur quand cette version de Blender le permet ;
# - la mise au point sur la plante (profondeur de champ de la caméra) ;
# - l'étalonnage « soir doré » à 60 %, appliqué à l'image rendue avec la même table .cube (interpolation trilinéaire).
#
# Repère : Humalis et glTF ont y vers le haut ; Blender a z vers le haut. Un point (x, y, z) de Humalis est
# (x, -z, y) dans Blender.
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

DOSSIER = os.path.dirname(os.path.abspath(__file__))
ARGUMENTS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def blender(x, y, z):
    return (x, -z, y)


def materiau(nom, couleur=(0.8, 0.8, 0.8, 1.0), rugosite=0.6, metal=0.0):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = couleur
    p.inputs['Roughness'].default_value = rugosite
    p.inputs['Metallic'].default_value = metal
    return m, p


def srgb_vers_lineaire(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def couleur(hexa, alpha=1.0):
    h = hexa.lstrip('#')
    return tuple(srgb_vers_lineaire(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (alpha,)


def poser(o, centre, taille=None, rotation=None):
    o.location = blender(*centre)
    if taille:
        o.scale = (taille[0], taille[2], taille[1])
    if rotation:
        o.rotation_euler = rotation


def construire():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.ops.import_scene.gltf(filepath=os.path.join(DOSSIER, 'atelier.glb'))
    # Le néon : cube a -2,7, 2,2, -2,9 de 0,08 par 1,4 par 0,08, lueur 5 de couleur "#3cc8ff".
    neon, pn = materiau('neon', couleur=couleur('#0c0c0c'))
    pn.inputs['Emission Color'].default_value = couleur('#3cc8ff')
    pn.inputs['Emission Strength'].default_value = 5.0
    bpy.ops.mesh.primitive_cube_add(size=1)
    o = bpy.context.active_object
    poser(o, (-2.7, 2.2, -2.9), (0.08, 1.4, 0.08))
    o.data.materials.append(neon)
    # La vitre : plan a 0,9, 0,6, 1,3 de 0,8 par 1,2, transparence 0,8, rotation 90° autour de x.
    verre, pv = materiau('verre', couleur=couleur('#e8f4ff'), rugosite=0.05)
    pv.inputs['Alpha'].default_value = 0.2
    verre.surface_render_method = 'BLENDED'
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.active_object
    poser(o, (0.9, 0.6, 1.3), (0.8, 1, 1.2), (0, 0, 0))
    o.rotation_euler = (math.radians(90), 0, 0)
    o.data.materials.append(verre)
    # Le lierre : plan a 2,5, 1,7, -2,9 de 1,4 par 1,4 (découpé selon feuille.png).
    lierre = bpy.data.materials.new('lierre')
    lierre.use_nodes = True
    nt = lierre.node_tree
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(os.path.join(DOSSIER, 'feuille.png'))
    pl = nt.nodes['Principled BSDF']
    nt.links.new(tex.outputs['Color'], pl.inputs['Base Color'])
    arrondi = nt.nodes.new('ShaderNodeMath')
    arrondi.operation = 'ROUND'
    nt.links.new(tex.outputs['Alpha'], arrondi.inputs[0])
    nt.links.new(arrondi.outputs[0], pl.inputs['Alpha'])
    lierre.surface_render_method = 'DITHERED'
    bpy.ops.mesh.primitive_plane_add(size=1)
    o = bpy.context.active_object
    poser(o, (2.5, 1.7, -2.9), (1.4, 1, 1.4))
    o.rotation_euler = (math.radians(90), 0, 0)
    o.data.materials.append(lierre)
    # La boule de chrome : sphere a -1,9, 0,35, -0,3 de rayon 0,35, metal 1, rugosite 0,15.
    chrome, _ = materiau('chrome', couleur=couleur('#d6d6d6'), rugosite=0.15, metal=1.0)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.35, segments=48, ring_count=24, location=blender(-1.9, 0.35, -0.3))
    bpy.ops.object.shade_smooth()
    bpy.context.active_object.data.materials.append(chrome)
    return scene


def lire_cube(chemin):
    taille, valeurs = 0, []
    with open(chemin, encoding='utf-8') as f:
        for ligne in f:
            ligne = ligne.split('#')[0].strip()
            if not ligne:
                continue
            mots = ligne.split()
            if mots[0] == 'LUT_3D_SIZE':
                taille = int(mots[1])
            elif mots[0][0].isdigit() or mots[0][0] in '-.':
                valeurs.append([float(v) for v in mots[:3]])
    # Rouge le plus rapide : table[b, g, r].
    return np.array(valeurs, dtype=np.float32).reshape(taille, taille, taille, 3)


def etalonner(chemin_image, table, force):
    """Applique la table (trilinéaire) à une image PNG déjà encodée pour l'écran, comme la finition de Humalis."""
    image = bpy.data.images.load(chemin_image)
    l, h = image.size
    px = np.array(image.pixels[:], dtype=np.float32).reshape(h, l, 4)
    n = table.shape[0]
    c = np.clip(px[..., :3], 0, 1) * (n - 1)
    i0 = np.floor(c).astype(int)
    i1 = np.minimum(i0 + 1, n - 1)
    f = c - i0
    sortie = np.zeros_like(c)
    for db in (0, 1):
        for dg in (0, 1):
            for dr in (0, 1):
                ib = i1[..., 2] if db else i0[..., 2]
                ig = i1[..., 1] if dg else i0[..., 1]
                ir = i1[..., 0] if dr else i0[..., 0]
                w = (f[..., 2] if db else 1 - f[..., 2]) * (f[..., 1] if dg else 1 - f[..., 1]) * (f[..., 0] if dr else 1 - f[..., 0])
                sortie += table[ib, ig, ir] * w[..., None]
    px[..., :3] = px[..., :3] + (sortie - px[..., :3]) * force
    image.pixels.foreach_set(px.ravel())
    image.filepath_raw = chemin_image
    image.file_format = 'PNG'
    image.save()


def halo(scene):
    """Le halo par le nœud « Glare » (Bloom) ; rend Faux si cette version de Blender ne le permet pas."""
    try:
        if hasattr(scene, 'compositing_node_group'):
            arbre = bpy.data.node_groups.new('cinema', 'CompositorNodeTree')
            scene.compositing_node_group = arbre
            entree = arbre.nodes.new('CompositorNodeRLayers')
            sortie = arbre.nodes.new('NodeGroupOutput')
            arbre.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        else:
            scene.use_nodes = True
            arbre = scene.node_tree
            arbre.nodes.clear()
            entree = arbre.nodes.new('CompositorNodeRLayers')
            sortie = arbre.nodes.new('CompositorNodeComposite')
        glare = arbre.nodes.new('CompositorNodeGlare')
        # Blender 5 : le genre et la qualité sont des entrées (menus) ; avant, des propriétés du nœud.
        if 'Type' in glare.inputs:
            glare.inputs['Type'].default_value = 'Bloom'
            glare.inputs['Quality'].default_value = 'High'
        else:
            glare.glare_type = 'BLOOM'
        for nom, valeur in (('quality', 'HIGH'), ('mix', -0.6), ('threshold', 1.0), ('size', 7)):
            if hasattr(glare, nom):
                setattr(glare, nom, valeur)
        for nom, valeur in (('Threshold', 1.0), ('Strength', 0.35), ('Size', 0.6)):
            if nom in glare.inputs:
                glare.inputs[nom].default_value = valeur
        arbre.links.new(entree.outputs['Image'], glare.inputs['Image'])
        arbre.links.new(glare.outputs['Image'], sortie.inputs[0])
        return True
    except Exception as erreur:  # le compositeur change d'une version à l'autre
        print('Halo non posé (compositeur) :', erreur)
        return False


def eclairer_et_rendre(scene, sortie):
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 960, 540
    scene.eevee.taa_render_samples = 64
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = 0
    monde = bpy.data.worlds.new('monde')
    monde.use_nodes = True
    fond = monde.node_tree.nodes['Background']
    fond.inputs['Color'].default_value = couleur('#20242e')
    fond.inputs['Strength'].default_value = 1.0
    scene.world = monde
    soleil = bpy.data.lights.new('soleil', 'SUN')
    soleil.energy = 2.0
    soleil.angle = math.radians(2)
    s = bpy.data.objects.new('soleil', soleil)
    scene.collection.objects.link(s)
    d = Vector(blender(-0.4, -1.0, -0.5)).normalized()
    s.rotation_mode = 'QUATERNION'
    s.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(d)
    lampe = bpy.data.lights.new('lampe', 'POINT')
    lampe.energy = 160
    lampe.color = (1.0, 0.82, 0.63)
    lampe.shadow_soft_size = 0.1
    lampe.use_shadow = False
    lo = bpy.data.objects.new('lampe', lampe)
    lo.location = blender(1.5, 2.2, 1.2)
    scene.collection.objects.link(lo)
    cam = bpy.data.cameras.new('camera')
    cam.sensor_fit = 'VERTICAL'
    cam.angle = math.radians(50)
    # La mise au point sur la plante (fiche plante : x -1, y 0,5, z 0,7).
    cam.dof.use_dof = True
    oeil = Vector(blender(0, 2.2, 6.5))
    cam.dof.focus_distance = (Vector(blender(-1, 0.5, 0.7)) - oeil).length
    cam.dof.aperture_fstop = 2.8
    c = bpy.data.objects.new('camera', cam)
    c.location = oeil
    c.rotation_euler = (Vector(blender(0, 1.1, 0)) - oeil).to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(c)
    scene.camera = c
    avec_halo = halo(scene)
    scene.render.filepath = sortie
    bpy.ops.render.render(write_still=True)
    etalonner(sortie, lire_cube(os.path.join(DOSSIER, 'soir-dore.cube')), 0.6)
    print('Rendu Eevee écrit :', sortie, '(halo par le compositeur)' if avec_halo else '(sans halo)')


scene = construire()
if '--rendre' in ARGUMENTS:
    eclairer_et_rendre(scene, os.path.abspath(ARGUMENTS[ARGUMENTS.index('--rendre') + 1]))
