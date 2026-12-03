"""Peint les couleurs de sommet du sapin de la vitrine (palier R4, phrase 72) : ce que Blender ferait en mode
« Vertex Paint ». Le rouge dit ce qui plie au vent : 0 au pied, 1 à la cime (la hauteur relative au carré) ; le vert et
le bleu restent à 1. Lit ../foret/sapin.glb et écrit sapin.glb à côté de ce script.

    python3 peindre-sapin.py
"""
import json
import os
import struct

ICI = os.path.dirname(os.path.abspath(__file__))


def lire_glb(chemin):
    octets = open(chemin, 'rb').read()
    longueur_json = struct.unpack_from('<I', octets, 12)[0]
    gltf = json.loads(octets[20:20 + longueur_json])
    debut_bin = 20 + longueur_json
    longueur_bin = struct.unpack_from('<I', octets, debut_bin)[0]
    return gltf, bytearray(octets[debut_bin + 8:debut_bin + 8 + longueur_bin])


def ecrire_glb(chemin, gltf, binaire):
    while len(binaire) % 4:
        binaire.append(0)
    gltf['buffers'][0]['byteLength'] = len(binaire)
    texte = json.dumps(gltf, separators=(',', ':')).encode()
    while len(texte) % 4:
        texte += b' '
    total = 12 + 8 + len(texte) + 8 + len(binaire)
    with open(chemin, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(texte), 0x4E4F534A) + texte)
        f.write(struct.pack('<II', len(binaire), 0x004E4942) + bytes(binaire))


def positions(gltf, binaire, indice):
    acc = gltf['accessors'][indice]
    vue = gltf['bufferViews'][acc['bufferView']]
    debut = vue.get('byteOffset', 0) + acc.get('byteOffset', 0)
    pas = vue.get('byteStride', 12)
    return [struct.unpack_from('<3f', binaire, debut + i * pas) for i in range(acc['count'])]


def main():
    gltf, binaire = lire_glb(os.path.join(ICI, '..', 'foret', 'sapin.glb'))
    primitives = [p for m in gltf['meshes'] for p in m['primitives']]
    toutes = [positions(gltf, binaire, p['attributes']['POSITION']) for p in primitives]
    ys = [y for liste in toutes for (_, y, _) in liste]
    bas, haut = min(ys), max(ys)
    for p, liste in zip(primitives, toutes):
        while len(binaire) % 4:
            binaire.append(0)
        debut = len(binaire)
        for (_, y, _) in liste:
            r = ((y - bas) / max(haut - bas, 1e-6)) ** 2
            binaire += struct.pack('<4f', r, 1.0, 1.0, 1.0)
        gltf['bufferViews'].append({'buffer': 0, 'byteOffset': debut, 'byteLength': len(liste) * 16})
        gltf['accessors'].append({'bufferView': len(gltf['bufferViews']) - 1, 'componentType': 5126, 'count': len(liste), 'type': 'VEC4'})
        p['attributes']['COLOR_0'] = len(gltf['accessors']) - 1
    ecrire_glb(os.path.join(ICI, 'sapin.glb'), gltf, binaire)
    print(f'sapin.glb : {len(primitives)} morceaux peints, hauteur de {bas:.2f} à {haut:.2f} m.')


if __name__ == '__main__':
    main()
