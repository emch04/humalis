# La Villa et le Coupé, construits dans Blender : les modèles de l'exemple de la Zone 8 (villa.humalis).
#
#   blender -b --factory-startup -P fabriquer-villa.py     écrit villa.glb, coupe.glb, olivier.glb et logo.png
#
# - villa.glb : une maison d'architecte contemporaine. Un rez-de-chaussée vitré (verre qui réfracte : Transmission et
#   IOR 1,5), un étage en béton texturé en porte-à-faux, un auvent dont les spots encastrés éclairent l'entrée, une
#   terrasse en bois chaud, la margelle de la piscine (l'eau est posée par la page : « eau a … »), l'allée et le jardin.
# - coupe.glb : un coupé à la peinture vernie (la couche « Coat » de Blender : KHR_materials_clearcoat), garé dans
#   l'allée, avec deux animations : « phares » (les faisceaux s'allument en une demi-seconde) et « roues » (un tour de
#   roue par seconde).
# - olivier.glb : un olivier (un tronc et un feuillage), placé trois fois par « modeles … selon oliviers ».
# - logo.png : l'icône du site et du jeu empaqueté (512 × 512), peinte ici.
#
# Tout est fabriqué ici, sans ressource extérieure : les images (béton, bois) sont peintes par le script.
# Repère : Humalis et glTF ont y vers le haut ; Blender a z vers le haut. Un point (x, y, z) de Humalis est
# (x, -z, y) dans Blender.
import math
import os

import bpy
import numpy as np

DOSSIER = os.path.dirname(os.path.abspath(__file__))
IMAGES_PAR_SECONDE = 24


def blender(x, y, z):
    """Un point de Humalis dans le repère de Blender."""
    return (x, -z, y)


def lineaire(hexa):
    """Une couleur « #rrggbb » (sRGB) en couleur linéaire de Blender."""
    def canal(c):
        c = int(c, 16) / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (canal(hexa[1:3]), canal(hexa[3:5]), canal(hexa[5:7]), 1.0)


def entree(p, *noms):
    """L'entrée d'un nœud, sous l'un de ses noms (ils changent d'une version de Blender à l'autre)."""
    for nom in noms:
        if nom in p.inputs:
            return p.inputs[nom]
    raise KeyError(noms[0])


# ─── Les images, peintes ici ───

def ecrire_image(nom, pixels):
    """Enregistre un tableau (hauteur, largeur, 4) de 0 à 1 en PNG ; rend l'image de Blender (emballée dans le .glb)."""
    hauteur, largeur, _ = pixels.shape
    image = bpy.data.images.new(nom, largeur, hauteur, alpha=True)
    image.pixels.foreach_set(np.flipud(pixels).astype(np.float32).ravel())
    image.filepath_raw = os.path.join(bpy.app.tempdir or DOSSIER, nom + '.png')
    image.file_format = 'PNG'
    image.save()
    image.pack()
    return image


def bruit(taille, graine, echelles=(4, 8, 16, 32)):
    """Un bruit de valeur lissé, répétable sur ses bords, de 0 à 1."""
    rng = np.random.default_rng(graine)
    total = np.zeros((taille, taille))
    for i, e in enumerate(echelles):
        grille = rng.random((e, e))
        x = np.linspace(0, e, taille, endpoint=False)
        x0 = np.floor(x).astype(int)
        t = x - x0
        t = t * t * (3 - 2 * t)
        x1 = (x0 + 1) % e
        haut = grille[x0][:, x0] * (1 - t)[None, :] + grille[x0][:, x1] * t[None, :]
        bas = grille[x1][:, x0] * (1 - t)[None, :] + grille[x1][:, x1] * t[None, :]
        total += (haut * (1 - t)[:, None] + bas * t[:, None]) / (2 ** i)
    total -= total.min()
    return total / total.max()


def image_beton():
    n = bruit(128, 7)
    v = 0.62 + 0.16 * (n - 0.5)
    pixels = np.dstack([v * 0.98, v * 0.96, v * 0.92, np.ones_like(v)])
    return ecrire_image('beton', np.clip(pixels, 0, 1))


def image_bois():
    taille = 128
    y = np.linspace(0, 1, taille)[:, None]
    n = bruit(taille, 11, (4, 8))
    veines = 0.5 + 0.5 * np.sin((y * 9 + n * 1.5) * math.pi * 2)
    lames = (np.floor(np.linspace(0, 8, taille, endpoint=False))[None, :] % 2) * 0.06
    v = 0.55 + 0.25 * veines - lames
    pixels = np.dstack([0.55 * v + 0.12, 0.32 * v + 0.05, 0.18 * v + 0.02, np.ones((taille, taille))])
    return ecrire_image('bois', np.clip(pixels, 0, 1))


def peindre_logo():
    """L'icône : un soleil couchant, la villa en ombre et le coupé rouge."""
    taille = 512
    yy, xx = np.mgrid[0:taille, 0:taille] / taille
    ciel = np.dstack([0.98 - 0.25 * yy, 0.62 - 0.35 * yy, 0.30 - 0.10 * yy])
    rayon = np.hypot(xx - 0.5, yy - 0.55)
    soleil = rayon < 0.2
    ciel[soleil] = [1.0, 0.86, 0.55]
    villa = ((yy > 0.52) & (yy < 0.78) & (xx > 0.16) & (xx < 0.62)) | ((yy > 0.40) & (yy < 0.54) & (xx > 0.28) & (xx < 0.86))
    ciel[villa] = [0.16, 0.14, 0.16]
    vitres = (yy > 0.44) & (yy < 0.50) & (xx > 0.34) & (xx < 0.80)
    ciel[vitres] = [1.0, 0.78, 0.45]
    voiture = (((yy > 0.80) & (yy < 0.88) & (xx > 0.30) & (xx < 0.74)) | ((yy > 0.75) & (yy < 0.81) & (xx > 0.40) & (xx < 0.62)))
    ciel[voiture] = [0.62, 0.07, 0.08]
    sol = yy >= 0.88
    ciel[sol] = [0.20, 0.22, 0.18]
    roues = (np.hypot(xx - 0.38, yy - 0.885) < 0.035) | (np.hypot(xx - 0.66, yy - 0.885) < 0.035)
    ciel[roues] = [0.05, 0.05, 0.05]
    pixels = np.dstack([ciel, np.ones((taille, taille))])
    image = bpy.data.images.new('logo', taille, taille, alpha=True)
    image.pixels.foreach_set(np.flipud(pixels).astype(np.float32).ravel())
    image.filepath_raw = os.path.join(DOSSIER, 'logo.png')
    image.file_format = 'PNG'
    image.save()


# ─── Les matériaux ───

def materiau(nom, couleur, metal=0.0, rugosite=0.5, image=None):
    m = bpy.data.materials.new(nom)
    m.use_nodes = True
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = lineaire(couleur)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rugosite
    if image is not None:
        t = m.node_tree.nodes.new('ShaderNodeTexImage')
        t.image = image
        m.node_tree.links.new(t.outputs['Color'], p.inputs['Base Color'])
    return m, p


def materiau_verre(nom, teinte='#eef4f6'):
    m, p = materiau(nom, teinte, rugosite=0.02)
    entree(p, 'Transmission Weight', 'Transmission').default_value = 1.0
    p.inputs['IOR'].default_value = 1.5
    return m


def materiau_lumineux(nom, couleur, force):
    m, p = materiau(nom, couleur, rugosite=0.4)
    entree(p, 'Emission Color', 'Emission').default_value = lineaire(couleur)
    entree(p, 'Emission Strength').default_value = force
    return m


# ─── Les formes ───

def boite(nom, centre, taille, m, collection, biseau=0.0):
    """Une boîte de Humalis : centre (x, y, z), taille (largeur x, hauteur y, profondeur z)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=blender(*centre))
    o = bpy.context.object
    o.name = nom
    o.scale = (taille[0], taille[2], taille[1])
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if biseau > 0:
        mod = o.modifiers.new('biseau', 'BEVEL')
        mod.width = biseau
        mod.segments = 3
        mod.limit_method = 'ANGLE'
    o.data.materials.append(m)
    deplacer(o, collection)
    return o


def cylindre(nom, centre, rayon, longueur, m, collection, axe='y', sommets=24):
    bpy.ops.mesh.primitive_cylinder_add(vertices=sommets, radius=rayon, depth=longueur, location=blender(*centre))
    o = bpy.context.object
    o.name = nom
    if axe == 'x':
        o.rotation_euler = (0, math.pi / 2, 0)
    elif axe == 'y':
        o.rotation_euler = (0, 0, 0)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.data.materials.append(m)
    deplacer(o, collection)
    return o


def boule(nom, centre, rayon, m, collection, aplati=1.0):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=rayon, location=blender(*centre))
    o = bpy.context.object
    o.name = nom
    o.scale = (1, 1, aplati)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.shade_smooth()
    o.data.materials.append(m)
    deplacer(o, collection)
    return o


def deplacer(o, collection):
    for c in list(o.users_collection):
        c.objects.unlink(o)
    collection.objects.link(o)


def nouvelle_collection(nom):
    c = bpy.data.collections.new(nom)
    bpy.context.scene.collection.children.link(c)
    return c


def exporter(collection, fichier, animations=False):
    bpy.ops.object.select_all(action='DESELECT')
    for o in collection.all_objects:
        o.select_set(True)
    options = dict(
        filepath=os.path.join(DOSSIER, fichier),
        export_format='GLB',
        use_selection=True,
        export_cameras=False,
        export_lights=False,
        export_apply=True,
        export_yup=True,
        export_animations=animations,
    )
    if animations:
        options['export_animation_mode'] = 'NLA_TRACKS'
    bpy.ops.export_scene.gltf(**options)


def piste(o, nom_piste, action):
    """Range l'action d'un objet dans une piste NLA nommée : les pistes de même nom forment une animation glTF."""
    o.animation_data_create()
    pistes = o.animation_data.nla_tracks.new()
    pistes.name = nom_piste
    pistes.strips.new(nom_piste, int(action.frame_range[0]), action)
    o.animation_data.action = None


# ─── La villa ───

def construire_villa():
    c = nouvelle_collection('villa')
    beton, _ = materiau('beton', '#c9c4ba', rugosite=0.85, image=image_beton())
    bois, _ = materiau('bois', '#8a5a36', rugosite=0.6, image=image_bois())
    pierre, _ = materiau('pierre', '#d8d0c2', rugosite=0.75)
    allee, _ = materiau('allee', '#a9a59c', rugosite=0.9)
    jardin, _ = materiau('jardin', '#5d7340', rugosite=0.95)
    sombre, _ = materiau('menuiseries', '#2b2b2d', metal=0.8, rugosite=0.35)
    verre = materiau_verre('verre')
    spot = materiau_lumineux('spot', '#ffe2b0', 25)

    boite('jardin', (0, -0.05, 0), (60, 0.1, 60), jardin, c)
    boite('allee', (0, 0.01, 9), (4.4, 0.02, 12), allee, c)
    boite('parvis', (-3, 0.02, 1.5), (10, 0.04, 3.2), pierre, c)

    # Le rez-de-chaussée : un socle de béton, trois murs, et la façade sud toute en verre (montants sombres).
    boite('dalle', (-3, 0.1, -3), (10.4, 0.2, 6.4), beton, c)
    boite('mur_ouest', (-7.9, 1.7, -3), (0.2, 3.0, 6), beton, c)
    boite('mur_nord', (-3, 1.7, -5.9), (10, 3.0, 0.2), beton, c)
    boite('mur_est', (1.9, 1.7, -4.2), (0.2, 3.0, 3.6), beton, c)
    boite('baie', (-3, 1.7, -0.05), (9.6, 2.9, 0.04), verre, c)
    for i, x in enumerate([-7.7, -5.3, -2.9, -0.5, 1.8]):
        boite(f'montant_{i}', (x, 1.7, -0.05), (0.08, 2.9, 0.12), sombre, c)

    # L'étage en porte-à-faux, en béton, avec son bandeau de fenêtres au sud.
    boite('etage', (0.5, 4.7, -4), (11, 3.0, 6), beton, c, biseau=0.03)
    boite('bandeau', (0.5, 4.8, -0.98), (9.6, 1.4, 0.04), verre, c)
    boite('toit', (0.5, 6.3, -4), (11.6, 0.2, 6.6), beton, c)

    # L'auvent de l'entrée et ses spots encastrés (le projecteur de la page éclaire depuis l'un d'eux).
    boite('auvent', (-3, 3.55, 1.5), (7, 0.2, 3.2), beton, c)
    for i, x in enumerate([-5.5, -2, 0.5]):
        cylindre(f'spot_{i}', (x, 3.44, 2), 0.09, 0.02, spot, c, axe='y', sommets=16)
    cylindre('poteau', (0.3, 1.7, 2.9), 0.06, 3.5, sombre, c, axe='y', sommets=12)

    # La terrasse en bois et la margelle de la piscine (eau a 7, 0,05, 2,5 de 8 par 3,4 dans la page).
    boite('terrasse', (7, 0.06, -1.1), (10, 0.12, 2.2), bois, c)
    boite('margelle_n', (7, 0.08, 0.6), (8.6, 0.16, 0.3), pierre, c)
    boite('margelle_s', (7, 0.08, 4.4), (8.6, 0.16, 0.3), pierre, c)
    boite('margelle_o', (2.85, 0.08, 2.5), (0.3, 0.16, 4.1), pierre, c)
    boite('margelle_e', (11.15, 0.08, 2.5), (0.3, 0.16, 4.1), pierre, c)
    boite('bassin', (7, -0.4, 2.5), (8, 0.02, 3.4), materiau('bassin', '#2d6f7a', rugosite=0.3)[0], c)
    exporter(c, 'villa.glb')


# ─── Le coupé ───

def construire_coupe():
    c = nouvelle_collection('coupe')
    carrosserie, p = materiau('carrosserie', '#8e1b1b', metal=0.6, rugosite=0.35)
    entree(p, 'Coat Weight', 'Coat').default_value = 1.0
    entree(p, 'Coat Roughness').default_value = 0.03
    entree(p, 'Coat IOR').default_value = 1.5
    vitre = materiau_verre('vitre', '#1c2228')
    pneu, _ = materiau('pneu', '#141414', rugosite=0.9)
    jante, _ = materiau('jante', '#c8c8c8', metal=1.0, rugosite=0.25)
    optique = materiau_verre('optique', '#f4f4f4')
    faisceau = materiau_lumineux('faisceau', '#fff4dc', 30)
    feu = materiau_lumineux('feu', '#ff2a1a', 8)

    # La caisse (l'avant vers +z), l'habitacle vitré, le toit.
    boite('caisse', (0, 0.62, 0), (1.9, 0.62, 4.4), carrosserie, c, biseau=0.14)
    boite('capot', (0, 0.95, 1.3), (1.8, 0.1, 1.6), carrosserie, c, biseau=0.04)
    boite('habitacle', (0, 1.12, -0.35), (1.62, 0.46, 2.1), vitre, c, biseau=0.12)
    boite('toit', (0, 1.38, -0.45), (1.5, 0.06, 1.5), carrosserie, c, biseau=0.03)
    for i, (x, z) in enumerate([(0.6, 2.2), (-0.6, 2.2)]):
        boite(f'optique_{i}', (x, 0.72, z), (0.4, 0.12, 0.04), optique, c)
    for i, x in enumerate([0.65, -0.65]):
        boite(f'feu_{i}', (x, 0.78, -2.2), (0.4, 0.08, 0.03), feu, c)

    # Les roues : une animation « roues » (un tour par seconde, autour de l'essieu).
    tour = bpy.data.actions.new('roues')
    for i, (x, z) in enumerate([(0.86, 1.35), (-0.86, 1.35), (0.86, -1.35), (-0.86, -1.35)]):
        roue = cylindre(f'roue_{i}', (0, 0, 0), 0.34, 0.26, pneu, c, axe='x')
        moyeu = cylindre(f'jante_{i}', (0, 0, 0), 0.22, 0.27, jante, c, axe='x', sommets=12)
        moyeu.parent = roue
        roue.location = blender(x, 0.34, z)
        roue.rotation_mode = 'XYZ'
        roue.animation_data_create()
        roue.animation_data.action = tour
        roue.rotation_euler = (0, 0, 0)
        roue.keyframe_insert('rotation_euler', index=0, frame=1)
        roue.rotation_euler = (-2 * math.pi, 0, 0)
        roue.keyframe_insert('rotation_euler', index=0, frame=1 + IMAGES_PAR_SECONDE)
        piste(roue, 'roues', tour)
    for courbe in tour.fcurves if hasattr(tour, 'fcurves') else []:
        for k in courbe.keyframe_points:
            k.interpolation = 'LINEAR'

    # Les phares : deux faisceaux sous un même repère, qui grandit de rien à sa taille en une demi-seconde.
    bpy.ops.object.empty_add(location=blender(0, 0.72, 2.24))
    phares = bpy.context.object
    phares.name = 'phares'
    deplacer(phares, c)
    for i, x in enumerate([0.6, -0.6]):
        f = boite(f'faisceau_{i}', (x, 0.72, 2.25), (0.36, 0.1, 0.03), faisceau, c)
        f.parent = phares
        f.location = blender(x, 0, 0.01)
    allumage = bpy.data.actions.new('phares')
    phares.animation_data_create()
    phares.animation_data.action = allumage
    phares.scale = (0.001, 0.001, 0.001)
    phares.keyframe_insert('scale', frame=1)
    phares.scale = (1, 1, 1)
    phares.keyframe_insert('scale', frame=1 + IMAGES_PAR_SECONDE // 2)
    piste(phares, 'phares', allumage)
    exporter(c, 'coupe.glb', animations=True)


# ─── L'olivier ───

def construire_olivier():
    c = nouvelle_collection('olivier')
    ecorce, _ = materiau('ecorce', '#6b5a48', rugosite=0.95)
    feuillage, _ = materiau('feuillage', '#6f7f4a', rugosite=0.8)
    cylindre('tronc', (0, 0.9, 0), 0.16, 1.8, ecorce, c, sommets=10)
    for i, (x, y, z, r) in enumerate([(0, 2.4, 0, 1.2), (0.7, 2.1, 0.3, 0.8), (-0.6, 2.2, -0.4, 0.85), (0.1, 2.9, -0.2, 0.7)]):
        boule(f'feuillage_{i}', (x, y, z), r, feuillage, c, aplati=0.75)
    exporter(c, 'olivier.glb')


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = IMAGES_PAR_SECONDE
construire_villa()
construire_coupe()
construire_olivier()
peindre_logo()
print('Écrits : villa.glb, coupe.glb, olivier.glb et logo.png')
