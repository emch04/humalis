# Le patio dans Blender (palier R3 du rendu réaliste), pour comparer avec Humalis.
#
#   blender --background --python fabriquer-patio.py -- --rendre eevee patio-eevee.png
#   blender --background --python fabriquer-patio.py -- --rendre cycles patio-cycles.png
#
# La même scène que la scène « avec » de patio.humalis : sol, mur du fond, mur rouge, galerie et ses piliers, banquette,
# boule, bassin et son eau, sol métallique sous la galerie, soleil du soir avec ses ombres, brouillard qui diffuse ses
# rayons. Avec Eevee : un volume d'éclairage cuit (la lumière qui rebondit), une sonde de reflets pour la galerie, l'eau
# en verre d'indice 1,33 sur des vagues, le brouillard en volume. Cycles sert de référence pour la lumière indirecte.
# Le ciel est une couleur uniforme, celle de l'ambiance de Humalis à 17 h 30 (le ciel physique de Humalis n'est pas
# celui de Blender) : la comparaison porte sur la lumière qui rebondit, l'eau, les reflets et les rayons.

import math
import sys

import bpy
from mathutils import Vector

ARGUMENTS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []


def blender(x, y, z):
    """Humalis (y vers le haut) vers Blender (z vers le haut)."""
    return (x, -z, y)


def lineaire(hexa):
    h = hexa.lstrip('#')
    return tuple(pow(int(h[i:i + 2], 16) / 255, 2.2) for i in (0, 2, 4)) + (1.0,)


def materiau(nom, couleur, metal=0.0, rugosite=0.5):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = lineaire(couleur)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rugosite
    return m


def cube(nom, place, taille, couleur, **reglages):
    """« cube a x, y, z de l par h par p » de Humalis."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=blender(*place))
    o = bpy.context.object
    o.name = nom
    o.scale = (taille[0], taille[2], taille[1])
    o.data.materials.append(materiau(nom, couleur, **reglages))
    return o


def plan(nom, place, taille, couleur, **reglages):
    bpy.ops.mesh.primitive_plane_add(size=1, location=blender(*place))
    o = bpy.context.object
    o.name = nom
    o.scale = (taille[0], taille[1], 1)
    o.data.materials.append(materiau(nom, couleur, **reglages))
    return o


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

plan('sol', (0, 0, 0), (24, 24), '#d9cbb3')
cube('fond', (0, 2, -4), (12, 4, 0.4), '#eee6d6')
cube('mur rouge', (-6, 2, 0), (0.4, 4, 8), '#c0392b')
cube('toit', (0, 4.1, -2), (12, 0.2, 4), '#f2efe8')
for x in (-5.5, -2, 2, 5.5):
    cube(f'pilier {x}', (x, 2, -0.2), (0.35, 4, 0.35), '#f2efe8')
cube('banquette', (2, 0.45, -2.6), (2.4, 0.9, 0.9), '#3d6b8c')
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.6, location=blender(-3, 0.6, -2), segments=48, ring_count=24)
boule = bpy.context.object
boule.data.materials.append(materiau('boule', '#e8e2d4'))
bpy.ops.object.shade_smooth()
plan('carrelage', (0, 0.01, -2), (12, 4), '#c8ccd2', metal=1.0, rugosite=0.05)
for nom, place, taille in (('bord 1', (3.5, 0.2, 3), (5.4, 0.4, 0.2)), ('bord 2', (3.5, 0.2, 6), (5.4, 0.4, 0.2)),
                           ('bord 3', (0.9, 0.2, 4.5), (0.2, 0.4, 3.2)), ('bord 4', (6.1, 0.2, 4.5), (0.2, 0.4, 3.2))):
    cube(nom, place, taille, '#e6dccb')

# L'eau : « eau a 3,5, 0,32, 4,5 de 5 par 2,8 avec couleur "#2f6f73" et vagues 0,08 ».
bpy.ops.mesh.primitive_plane_add(size=1, location=blender(3.5, 0.32, 4.5))
eau = bpy.context.object
eau.name = 'eau'
eau.scale = (5, 2.8, 1)
bpy.ops.object.modifier_add(type='SUBSURF')
eau.modifiers[-1].subdivision_type = 'SIMPLE'
eau.modifiers[-1].levels = 6
eau.modifiers[-1].render_levels = 6
bpy.ops.object.modifier_add(type='WAVE')
vague = eau.modifiers[-1]
vague.height = 0.6 * 0.08 * 0.3
vague.width = 1.5
vague.narrowness = 1.0
m_eau = bpy.data.materials.new('eau')
m_eau.use_nodes = True
p = m_eau.node_tree.nodes['Principled BSDF']
p.inputs['Base Color'].default_value = lineaire('#2f6f73')
p.inputs['Roughness'].default_value = 0.03
p.inputs['IOR'].default_value = 1.33
p.inputs['Transmission Weight'].default_value = 1.0
eau.data.materials.append(m_eau)

# Le soleil : « lumiere du soleil venant de 0,7, -0,55, 0,45 avec intensite 3 et ombres ».
direction = blender(0.7, -0.55, 0.45)
bpy.ops.object.light_add(type='SUN')
soleil = bpy.context.object
soleil.data.energy = 3.0
soleil.data.angle = math.radians(0.5)
soleil.rotation_mode = 'QUATERNION'
soleil.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(Vector(direction).normalized())

# Le ciel : l'ambiance de Humalis à 17 h 30 ; le brouillard : « entre 12 et 120 metres avec rayons du soleil ».
monde = bpy.data.worlds.new('ciel')
scene.world = monde
monde.use_nodes = True
fond = monde.node_tree.nodes['Background']
fond.inputs['Color'].default_value = (0.196, 0.174, 0.218, 1)
fond.inputs['Strength'].default_value = 1.0
# Le brouillard dans une boîte autour du patio (un volume du monde, infini, noircit le ciel dans Eevee).
bpy.ops.mesh.primitive_cube_add(size=1, location=blender(0, 6, 0))
brume = bpy.context.object
brume.name = 'brouillard'
brume.scale = (60, 60, 12)
m_brume = bpy.data.materials.new('brouillard')
m_brume.use_nodes = True
noeuds = m_brume.node_tree.nodes
noeuds.remove(noeuds['Principled BSDF'])
volume = noeuds.new('ShaderNodeVolumePrincipled')
# Humalis : brouillard nul avant 12 m, plein à 120 m ; ici une densité moyenne, à partir de 12 m avec Eevee.
volume.inputs['Density'].default_value = 0.01
volume.inputs['Anisotropy'].default_value = 0.6
volume.inputs['Color'].default_value = lineaire('#c9b9a8')
m_brume.node_tree.links.new(volume.outputs['Volume'], noeuds['Material Output'].inputs['Volume'])
brume.data.materials.append(m_brume)
# Les sondes ne voient pas la boîte (sinon ses faces assombrissent la lumière cuite).
for reglage in ('hide_probe_volume', 'hide_probe_sphere', 'hide_probe_plane'):
    if hasattr(brume, reglage):
        setattr(brume, reglage, True)

# La caméra : « camera a 7, 3,2, 9 regardant 0, 1,2, -1 avec champ de vision 55 degres ».
bpy.ops.object.camera_add(location=blender(7, 3.2, 9))
camera = bpy.context.object
camera.rotation_euler = (Vector(blender(0, 1.2, -1)) - Vector(blender(7, 3.2, 9))).to_track_quat('-Z', 'Y').to_euler()
camera.data.sensor_fit = 'VERTICAL'
camera.data.angle_y = math.radians(55)
scene.camera = camera

scene.render.resolution_x = 960
scene.render.resolution_y = 540
scene.view_settings.view_transform = 'Standard'

moteur = ARGUMENTS[ARGUMENTS.index('--rendre') + 1] if '--rendre' in ARGUMENTS else 'eevee'
sortie = ARGUMENTS[ARGUMENTS.index('--rendre') + 2] if '--rendre' in ARGUMENTS else 'patio.png'

if moteur == 'cycles':
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 96
    scene.cycles.use_denoising = True
    scene.cycles.device = 'CPU'
else:
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items} else 'BLENDER_EEVEE_NEXT'
    scene.eevee.taa_render_samples = 64
    scene.eevee.use_shadows = True
    # Le verre de l'eau et le sol métallique : les rayons d'Eevee ; les rayons du soleil : les ombres dans le volume.
    for reglage, valeur in (('use_raytracing', True), ('use_volumetric_shadows', True), ('volumetric_start', 12.0),
                            ('volumetric_end', 120.0),
                            ('volumetric_tile_size', '4')):
        if hasattr(scene.eevee, reglage):
            setattr(scene.eevee, reglage, valeur)
    # Le volume d'éclairage (la lumière qui rebondit), cuit, et la sonde de reflets de la galerie.
    bpy.ops.object.lightprobe_add(type='VOLUME', location=blender(0, 2, 0))
    grille = bpy.context.object
    grille.scale = (13, 13, 3)
    bpy.ops.object.lightprobe_add(type='SPHERE', location=blender(0, 2, -2))
    sonde = bpy.context.object
    sonde.data.influence_distance = 6.5
    try:
        bpy.ops.object.lightprobe_cache_bake(subset='ALL')
    except Exception as erreur:  # une version sans cuisson en arrière-plan : le rendu se fait sans le volume
        print('Humalis : la cuisson du volume d’éclairage a échoué :', erreur)

scene.render.filepath = sortie
bpy.ops.render.render(write_still=True)
print('Humalis : rendu écrit dans', sortie)
