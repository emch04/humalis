// Le rendu réaliste, palier R4a : ce que Blender exporte pour les matières fines et le feuillage, lu à la compilation.
// - KHR_materials_clearcoat → vernis (et sa rugosité) ; KHR_materials_transmission + KHR_materials_ior →
//   transparence et réfraction ; KHR_materials_sheen → velours (sa couleur, sa rugosité) ;
//   KHR_materials_diffuse_transmission → translucidité ; KHR_materials_volume → épaisseur et teinte ;
// - COLOR_0 (peint dans Blender) → ce qui plie au vent (le rouge), seulement pour un modèle « avec feuillage » ;
// - le .hmod passe en version 3 seulement quand il porte l'un d'eux : sinon, le fichier d'avant octet pour octet.
import { describe, it, expect } from 'vitest';
import { convertirModele, chargerModeles3d } from '../src/ri/modeles.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

type Json = Record<string, any>;

/** Un .glb fabriqué ici : le JSON donné, et les morceaux binaires rangés dans un seul tampon. */
function fabriquerGlb(construire: (ajouter: (donnees: ArrayBufferView, type: string, composante: number, extra?: Json) => number, image: (octets: Uint8Array, type: string) => number) => Json): Uint8Array {
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  const bufferViews: Json[] = [];
  const accessors: Json[] = [];
  const images: Json[] = [];
  const bin = (octets: Uint8Array) => {
    const debut = taille;
    morceaux.push(octets);
    taille += octets.byteLength;
    while (taille % 4) {
      morceaux.push(new Uint8Array(1));
      taille++;
    }
    bufferViews.push({ buffer: 0, byteOffset: debut, byteLength: octets.byteLength });
    return bufferViews.length - 1;
  };
  const ajouter = (donnees: ArrayBufferView, type: string, composante: number, extra: Json = {}) => {
    const bv = bin(new Uint8Array(donnees.buffer, donnees.byteOffset, donnees.byteLength));
    const parElement = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type]!;
    const octetsComposante = composante === 5126 || composante === 5125 ? 4 : composante === 5123 ? 2 : 1;
    accessors.push({ bufferView: bv, componentType: composante, count: donnees.byteLength / octetsComposante / parElement, type, ...extra });
    return accessors.length - 1;
  };
  const image = (octets: Uint8Array, type: string) => {
    images.push({ bufferView: bin(octets), mimeType: type });
    return images.length - 1;
  };
  const json = { asset: { version: '2.0' }, ...construire(ajouter, image), images, buffers: [{ byteLength: taille }], bufferViews, accessors };
  let texte = JSON.stringify(json);
  while (Buffer.byteLength(texte) % 4) texte += ' ';
  const json8 = new TextEncoder().encode(texte);
  const binaire = new Uint8Array(taille);
  let p = 0;
  for (const m of morceaux) {
    binaire.set(m, p);
    p += m.byteLength;
  }
  const total = 12 + 8 + json8.byteLength + 8 + binaire.byteLength;
  const sortie = new Uint8Array(total);
  const v = new DataView(sortie.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, total, true);
  v.setUint32(12, json8.byteLength, true);
  v.setUint32(16, 0x4e4f534a, true);
  sortie.set(json8, 20);
  v.setUint32(20 + json8.byteLength, binaire.byteLength, true);
  v.setUint32(24 + json8.byteLength, 0x004e4942, true);
  sortie.set(binaire, 28 + json8.byteLength);
  return sortie;
}

/** Un triangle : positions, normales, UV (et un second jeu d'UV si demandé). */
function triangle(ajouter: Parameters<Parameters<typeof fabriquerGlb>[0]>[0], materiau: number, uv2?: number[]): Json {
  const attributs: Json = {
    POSITION: ajouter(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 'VEC3', 5126, { min: [0, 0, 0], max: [1, 1, 0] }),
    NORMAL: ajouter(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 'VEC3', 5126),
    TEXCOORD_0: ajouter(new Float32Array([0, 0, 1, 0, 0, 1]), 'VEC2', 5126),
  };
  if (uv2) attributs.TEXCOORD_1 = ajouter(new Float32Array(uv2), 'VEC2', 5126);
  return { attributes: attributs, indices: ajouter(new Uint16Array([0, 1, 2, 0]).subarray(0, 3), 'SCALAR', 5123), material: materiau };
}

/** Le JSON et les données d'un .hmod. */
function lireHmod(octets: Uint8Array): { version: number; json: Json; donnees: (o: [number, number]) => Float32Array } {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  expect(String.fromCharCode(...octets.subarray(0, 4))).toBe('HMOD');
  const longueur = vue.getUint32(8, true);
  const json = JSON.parse(new TextDecoder().decode(octets.subarray(12, 12 + longueur))) as Json;
  const debut = 12 + longueur;
  const copie = octets.slice();
  return { version: vue.getUint32(4, true), json, donnees: ([o, n]) => new Float32Array(copie.buffer, debut + o, n) };
}


/** Un .glb d'un triangle par matériau donné, avec ou sans couleurs de sommet. */
function glbDe(materials: Json[], couleurs?: number[]): Uint8Array {
  return fabriquerGlb((ajouter) => ({
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [
      {
        primitives: materials.map((_, i) => {
          const p = triangle(ajouter, i);
          if (couleurs) p.attributes.COLOR_0 = ajouter(new Float32Array(couleurs), 'VEC4', 5126);
          return p;
        }),
      },
    ],
    materials,
  }));
}

describe('R4a — 1. Les matières fines du .glb (.hmod version 3)', () => {
  const glb = glbDe([
    { name: 'carrosserie', extensions: { KHR_materials_clearcoat: { clearcoatFactor: 1, clearcoatRoughnessFactor: 0.1 } } },
    { name: 'verre', extensions: { KHR_materials_transmission: { transmissionFactor: 0.9 }, KHR_materials_ior: { ior: 1.45 }, KHR_materials_volume: { thicknessFactor: 0.02, attenuationColor: [0.9, 0.5, 0.4] } } },
    { name: 'velours', extensions: { KHR_materials_sheen: { sheenColorFactor: [0.8, 0.4, 0.2], sheenRoughnessFactor: 0.6 } } },
    { name: 'feuille', extensions: { KHR_materials_diffuse_transmission: { diffuseTransmissionFactor: 0.5 } } },
  ]);
  const lu = lireHmod(convertirModele('vitrine.glb', () => glb).octets);

  it('version 3, et chaque réglage à sa place', () => {
    expect(lu.version).toBe(3);
    const [c, v, s, f] = lu.json.materiaux as Json[];
    expect(c).toMatchObject({ vernis: 1, rugositeVernis: 0.1 });
    expect(v).toMatchObject({ transparence: 0.9, refraction: 1.45, epaisseur: 0.02, teinteVolume: [0.9, 0.5, 0.4] });
    expect(s).toMatchObject({ velours: 0.8, couleurVelours: [0.8, 0.4, 0.2], rugositeVelours: 0.6 });
    expect(f).toMatchObject({ translucidite: 0.5 });
    expect(c!.velours).toBeUndefined();
  });

  it('ce qui ne change rien n’est pas écrit : vernis nul, indice sans transmission, volume seul', () => {
    const vide = lireHmod(
      convertirModele('m.glb', () =>
        glbDe([{ extensions: { KHR_materials_clearcoat: { clearcoatFactor: 0 }, KHR_materials_ior: { ior: 1.5 }, KHR_materials_volume: { thicknessFactor: 0.1 }, KHR_materials_sheen: { sheenColorFactor: [0, 0, 0] } } }]),
      ).octets,
    );
    expect(vide.version).toBe(1);
    expect(vide.json.materiaux[0]).toEqual({ couleur: [1, 1, 1, 1], metal: 1, rugosite: 1 });
  });

  it('une transmission sans indice prend celui du verre (1,5, la valeur du glTF)', () => {
    const m = lireHmod(convertirModele('m.glb', () => glbDe([{ extensions: { KHR_materials_transmission: { transmissionFactor: 1 } } }])).octets);
    expect(m.json.materiaux[0]).toMatchObject({ transparence: 1, refraction: 1.5 });
  });
});

describe('R4a — 2. Les couleurs de sommet : ce qui plie au vent', () => {
  const couleurs = [0, 0, 0, 1, 0.5, 0, 0, 1, 1, 0.2, 0.2, 1];
  it('avec feuillage : le rouge de COLOR_0, sommet par sommet, et la version 3', () => {
    const lu = lireHmod(convertirModele('sapin.glb', () => glbDe([{}], couleurs), { feuillage: true }).octets);
    expect(lu.version).toBe(3);
    expect(Array.from(lu.donnees(lu.json.maillages[0][0].plie))).toEqual([0, 0.5, 1]);
  });
  it('sans feuillage : les couleurs ne sont pas gardées, le .hmod d’avant octet pour octet', () => {
    const sans = convertirModele('sapin.glb', () => glbDe([{}], couleurs)).octets;
    const lu = lireHmod(sans);
    expect(lu.version).toBe(1);
    expect(lu.json.maillages[0][0].plie).toBeUndefined();
    expect(Buffer.from(convertirModele('sapin.glb', () => glbDe([{}], couleurs), { feuillage: false }).octets).equals(Buffer.from(sans))).toBe(true);
  });
  it('avec feuillage mais sans couleurs : rien de plus (la hauteur dans le modèle fera plier)', () => {
    expect(lireHmod(convertirModele('sapin.glb', () => glbDe([{}]), { feuillage: true }).octets).version).toBe(1);
  });
  it('la compilation passe « avec feuillage » à la conversion du modèle', () => {
    const src = programme(
      'page "vitrine" :',
      '>variable arbres = [fiche avec x 0 et y 0 et z 0]',
      '>titre "Vitrine"',
      '>scene 3d "vitrine" de 960 par 540 avec description "Des sapins au vent" :',
      '>>camera a 0, 2, 8 regardant 0, 1, 0',
      '>>vent venant de 1, 0, 0 avec force 0,4',
      '>>modeles "sapin.glb" selon arbres avec feuillage',
      '>>modele "banc.glb" a 2, 0, 0',
    );
    const app = compiler(src).application!;
    const fichiers: Record<string, Uint8Array> = { 'sapin.glb': glbDe([{}], couleurs), 'banc.glb': glbDe([{}], couleurs) };
    const { erreurs, medias } = chargerModeles3d(app, (c) => fichiers[c]);
    expect(erreurs).toEqual([]);
    const version = (f: string) => {
      const b = Buffer.from(medias.get(f)!.contenu!, 'base64');
      return new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(4, true);
    };
    expect(version('sapin.glb')).toBe(3);
    expect(version('banc.glb')).toBe(1);
  });
});
