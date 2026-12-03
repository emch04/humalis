# La vitrine dans Blender (palier R4 du rendu réaliste), pour comparer avec Humalis.
#
#   blender --background --python fabriquer-vitrine.py -- --rendre eevee vitrine-eevee.png
#   blender --background --python fabriquer-vitrine.py -- --rendre cycles vitrine-cycles.png
#
# La même scène que vitrine.humalis : le sol, la voiture vernie (Principled BSDF, « Coat »), la boule de verre et le
# poteau bleu derrière elle (« Transmission », indice 1,5), le fauteuil de velours (« Sheen »), la haie que le soleil
# traverse (un Principled mêlé à un « Translucent BSDF »), les sapins pliés par le vent, et le
# bassin dont les vagues suivent le vent. Les sapins sont pliés sommet par sommet par la même formule que Humalis
# (src/cibles/commun/vent.ts), à l'instant moyen d'une rafale (balancement 0,65, sans frémissement) : une image fixe
# ne montre que la pente. Le ciel est une couleur uniforme proche de celui de Humalis à 16 h (le ciel physique de
# Humalis n'est pas celui de Blender) : la comparaison porte sur les matières, le vent et les vagues.

import math
import os
import sys

import bpy
from mathutils import Vector

ARGUMENTS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ICI = os.path.dirname(os.path.abspath(__file__))

# « vent venant de 1, 0, 0,3 avec force 0,5 » : la direction horizontale normée, la force.
VENT = Vector((1.0, 0.3)).normalized()
FORCE = 0.5


def blender(x, y, z):
    """Humalis (y vers le haut) vers Blender (z vers le haut)."""
    return (x, -z, y)


def lineaire(hexa):
    h = hexa.lstrip('#')
    return tuple(pow(int(h[i:i + 2], 16) / 255, 2.2) for i in (0, 2, 4)) + (1.0,)


def entree(p, *noms):
    """L'entrée d'un nœud, sous l'un de ses noms (ils changent d'une version de Blender à l'autre)."""
    for nom in noms:
        if nom in p.inputs:
            return p.inputs[nom]
    raise KeyError(noms[0])


def materiau(nom, couleur, metal=0.0, rugosite=0.5):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = lineaire(couleur)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rugosite
    return m, p


def cube(nom, place, taille, m):
    """« cube a x, y, z de l par h par p » de Humalis."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=blender(*place))
    o = bpy.context.object
    o.name = nom
    o.scale = (taille[0], taille[2], taille[1])
    o.data.materials.append(m)
    return o


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Le sol : « plan a 0, 0, 0 de 40 par 40 avec couleur "#d9cbb3" ».
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0))
sol = bpy.context.object
sol.scale = (40, 40, 1)
sol.data.materials.append(materiau('sol', '#d9cbb3')[0])

# La voiture : « carrosserie » avec metal 0,6 et rugosite 0,4 et vernis 1 (une couche brillante, rugosité 0,03).
carrosserie, p = materiau('carrosserie', '#b0141c', metal=0.6, rugosite=0.4)
entree(p, 'Coat Weight', 'Coat').default_value = 1.0
entree(p, 'Coat Roughness').default_value = 0.03
entree(p, 'Coat IOR').default_value = 1.5
cube('caisse', (-2.5, 0.6, 0), (3.4, 1.2, 1.6), carrosserie)
cube('habitacle', (-2.5, 1.4, 0), (2, 0.6, 1.4), carrosserie)

# La boule de verre : transparence 1 et refraction 1,5 ; le poteau bleu derrière elle.
verre, p = materiau('verre', '#ffffff', rugosite=0.0)
entree(p, 'Transmission Weight', 'Transmission').default_value = 1.0
p.inputs['IOR'].default_value = 1.5
if hasattr(verre, 'use_raytrace_refraction'):
    verre.use_raytrace_refraction = True
if hasattr(verre, 'surface_render_method'):
    verre.surface_render_method = 'DITHERED'
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.9, location=blender(1.2, 0.9, 1.5), segments=64, ring_count=32)
boule = bpy.context.object
boule.data.materials.append(verre)
bpy.ops.object.shade_smooth()
cube('poteau', (1.2, 0.9, -1.5), (0.3, 1.8, 0.3), materiau('poteau', '#2e86de')[0])

# Le fauteuil : velours 0,8 (teinte de la couleur, rugosité de la matière).
fauteuil, p = materiau('fauteuil', '#3b1f5c')
entree(p, 'Sheen Weight', 'Sheen').default_value = 0.8
entree(p, 'Sheen Tint').default_value = lineaire('#3b1f5c')
entree(p, 'Sheen Roughness').default_value = 0.5
cube('assise', (4, 0.45, 0.5), (1.4, 0.9, 1.2), fauteuil)
cube('dossier', (4, 1.2, -0.05), (1.4, 0.9, 0.2), fauteuil)

# La haie : translucidite 0,6 (la lumière qui traverse une feuille), mêlée au Principled.
feuille = bpy.data.materials.new('feuille')
feuille.use_nodes = True
noeuds = feuille.node_tree.nodes
principled = noeuds['Principled BSDF']
principled.inputs['Base Color'].default_value = lineaire('#5f8f3a')
translucide = noeuds.new('ShaderNodeBsdfTranslucent')
translucide.inputs['Color'].default_value = lineaire('#5f8f3a')
melange = noeuds.new('ShaderNodeMixShader')
melange.inputs['Fac'].default_value = 0.6
feuille.node_tree.links.new(principled.outputs['BSDF'], melange.inputs[1])
feuille.node_tree.links.new(translucide.outputs['BSDF'], melange.inputs[2])
feuille.node_tree.links.new(melange.outputs['Shader'], noeuds['Material Output'].inputs['Surface'])
cube('haie', (0, 1, -4), (8, 2, 0.15), feuille)

# Les sapins : « modeles "sapin.glb" selon arbres avec feuillage », pliés par le vent (la même formule que Humalis).
# Leur peinture (peindre-sapin.py) vaut la hauteur relative au carré : c'est elle qui règle ce qui plie.
bpy.ops.import_scene.gltf(filepath=os.path.join(ICI, 'sapin.glb'))
importes = list(bpy.context.selected_objects)
morceaux = [o for o in importes if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in morceaux:
    o.select_set(True)
bpy.context.view_layer.objects.active = morceaux[0]
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
if len(morceaux) > 1:
    bpy.ops.object.join()
sapin = bpy.context.view_layer.objects.active
for o in importes:
    if o.type != 'MESH' and o.name in bpy.data.objects:
        bpy.data.objects.remove(bpy.data.objects[o.name])
bas = min(v.co.z for v in sapin.data.vertices)
haut = max(v.co.z for v in sapin.data.vertices)
taille = max(haut - bas, 0.01)
for v in sapin.data.vertices:
    # vent.ts à l'instant moyen : écart = hauteur × 0,1 × force × souplesse × 0,65 ; la cime descend un peu.
    souple = ((v.co.z - bas) / taille) ** 2
    ecart = taille * 0.1 * FORCE * souple * 0.65
    tombe = ecart * ecart / taille
    v.co += Vector(blender(VENT.x * ecart, -0.5 * tombe, VENT.y * ecart))
for k, (x, z) in enumerate(((-7, -5), (-4, -7), (6, -6), (8, -3))):
    arbre = sapin if k == 0 else sapin.copy()
    if k:
        scene.collection.objects.link(arbre)
    arbre.location = blender(x, 0, z)

# Le bassin : « eau a 0, 0,05, 5,5 de 10 par 3 avec couleur "#2f6f73" et vagues 0,15 », ses vagues dans le sens du vent,
# leur hauteur × (0,5 + force) (choix C16).
bpy.ops.mesh.primitive_plane_add(size=1, location=blender(0, 0.05, 5.5))
eau = bpy.context.object
eau.name = 'eau'
eau.scale = (10, 3, 1)
bpy.ops.object.modifier_add(type='SUBSURF')
eau.modifiers[-1].subdivision_type = 'SIMPLE'
eau.modifiers[-1].levels = 7
eau.modifiers[-1].render_levels = 7
bpy.ops.object.empty_add(location=eau.location)
axe = bpy.context.object
# La texture « bandes » varie selon x + y de son repère (période 2π / 10) : tournée de 45° de moins que le vent, et
# agrandie pour des vagues d'environ 4 m (celles de Humalis vont de 1,3 à 9 m).
axe.rotation_euler = (0, 0, math.atan2(-VENT.y, VENT.x) - math.pi / 4)
axe.scale = (9, 9, 9)
texture = bpy.data.textures.new('vagues', type='WOOD')
texture.wood_type = 'BANDS'
texture.noise_basis_2 = 'SIN'
deplacer = eau.modifiers.new('vagues', 'DISPLACE')
deplacer.texture = texture
deplacer.texture_coords = 'OBJECT'
deplacer.texture_coords_object = axe
deplacer.strength = 0.6 * 0.15 * 0.3 * (0.5 + FORCE)
m_eau, p = materiau('eau', '#2f6f73', rugosite=0.03)
p.inputs['IOR'].default_value = 1.33
entree(p, 'Transmission Weight', 'Transmission').default_value = 1.0
eau.data.materials.append(m_eau)

# Le soleil : « lumiere du soleil venant de 0,5, -0,8, -0,6 avec intensite 3 et ombres sur 40 metres ».
direction = blender(0.5, -0.8, -0.6)
bpy.ops.object.light_add(type='SUN')
soleil = bpy.context.object
soleil.data.energy = 3.0
soleil.data.angle = math.radians(0.5)
soleil.rotation_mode = 'QUATERNION'
soleil.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(Vector(direction).normalized())

monde = bpy.data.worlds.new('ciel')
scene.world = monde
monde.use_nodes = True
fond = monde.node_tree.nodes['Background']
fond.inputs['Color'].default_value = (0.36, 0.45, 0.58, 1)
fond.inputs['Strength'].default_value = 1.0

# La caméra : « camera a 0, 2,6, 10 regardant 0, 1, 0 avec champ de vision 55 degres ».
bpy.ops.object.camera_add(location=blender(0, 2.6, 10))
camera = bpy.context.object
camera.rotation_euler = (Vector(blender(0, 1, 0)) - Vector(blender(0, 2.6, 10))).to_track_quat('-Z', 'Y').to_euler()
camera.data.sensor_fit = 'VERTICAL'
camera.data.angle_y = math.radians(55)
scene.camera = camera

scene.render.resolution_x = 960
scene.render.resolution_y = 540
scene.view_settings.view_transform = 'Standard'

moteur = ARGUMENTS[ARGUMENTS.index('--rendre') + 1] if '--rendre' in ARGUMENTS else 'eevee'
sortie = ARGUMENTS[ARGUMENTS.index('--rendre') + 2] if '--rendre' in ARGUMENTS else 'vitrine.png'

if moteur == 'cycles':
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 128
    scene.cycles.use_denoising = True
    scene.cycles.device = 'CPU'
else:
    moteurs = {e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items}
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in moteurs else 'BLENDER_EEVEE_NEXT'
    scene.eevee.taa_render_samples = 64
    for reglage, valeur in (('use_shadows', True), ('use_raytracing', True)):
        if hasattr(scene.eevee, reglage):
            setattr(scene.eevee, reglage, valeur)

scene.render.filepath = os.path.abspath(sortie)
bpy.ops.render.render(write_still=True)
print('Humalis : rendu écrit dans', scene.render.filepath)
