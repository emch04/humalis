// Le rendu réaliste, palier R1 : tout le .glb de Blender, et les mêmes réglages écrits à la main.
// - glTF : émission (+ KHR_materials_emissive_strength), occlusion cuite (souvent sur TEXCOORD_1), alphaMode MASK et
//   BLEND, doubleSided, KHR_texture_transform ; le .hmod passe en version 2 seulement quand il porte l'un d'eux.
// - Phrase 61 : materiau "enseigne" avec couleur "#ff3cac" et lueur 6 (et « de couleur "…" »).
// - Phrase 62 : materiau "vitre" avec … et transparence 0,85 ; materiau "feuille" avec texture "feuille.png" et decoupe.
// - Les nuanceurs « matière » (lueur, occlusion, découpe, transformation des UV) écrits une fois, traduits en GLSL,
//   MSL et HLSL, à part des programmes d'avant : une scène sans ces matériaux garde exactement son rendu et son coût.
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import * as nuanceurs from '../src/cibles/commun/nuanceurs.js';
import { convertirModele, chargerModeles3d } from '../src/ri/modeles.js';
import type { SceneRI } from '../src/ri/jeux.js';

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

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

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

/** Le .glb de l'atelier, en petit : une enseigne, une vitre, du feuillage, une pièce à occlusion, une texture déplacée. */
function glbAtelier(): Uint8Array {
  return fabriquerGlb((ajouter, image) => {
    const img = image(PNG, 'image/png');
    return {
      extensionsUsed: ['KHR_materials_emissive_strength', 'KHR_texture_transform'],
      extensionsRequired: ['KHR_texture_transform'],
      scene: 0,
      scenes: [{ nodes: [0, 1, 2, 3, 4] }],
      nodes: [0, 1, 2, 3, 4].map((i) => ({ name: `piece-${i}`, mesh: i })),
      meshes: [
        { primitives: [triangle(ajouter, 0)] },
        { primitives: [triangle(ajouter, 1)] },
        { primitives: [triangle(ajouter, 2)] },
        { primitives: [triangle(ajouter, 3, [0, 0, 0.5, 0, 0, 0.5])] },
        { primitives: [triangle(ajouter, 4, [0.1, 0.2, 0.3, 0.4, 0.5, 0.6])] },
      ],
      textures: [{ source: img }],
      materials: [
        // L'enseigne : une lueur rose, forte de 6, et son image.
        { name: 'enseigne', emissiveFactor: [1, 0.2, 0.6], emissiveTexture: { index: 0 }, extensions: { KHR_materials_emissive_strength: { emissiveStrength: 6 } } },
        // La vitre : mélangée, vue des deux côtés.
        { name: 'vitre', pbrMetallicRoughness: { baseColorFactor: [0.8, 0.9, 1, 0.3], roughnessFactor: 0.05, metallicFactor: 0 }, alphaMode: 'BLEND', doubleSided: true },
        // Le feuillage : découpé à 0,4, image doublée et décalée d'une demi-largeur.
        {
          name: 'feuille',
          pbrMetallicRoughness: { baseColorTexture: { index: 0, extensions: { KHR_texture_transform: { offset: [0.5, 0], scale: [2, 2] } } } },
          alphaMode: 'MASK',
          alphaCutoff: 0.4,
          doubleSided: true,
        },
        // La pièce à occlusion cuite, sur le second jeu d'UV.
        { name: 'piece', occlusionTexture: { index: 0, texCoord: 1, strength: 0.7 } },
        // Une texture tournée d'un quart de tour, qui passe au second jeu d'UV par l'extension.
        { name: 'tournee', pbrMetallicRoughness: { baseColorTexture: { index: 0, extensions: { KHR_texture_transform: { rotation: Math.PI / 2, texCoord: 1 } } } } },
      ],
    };
  });
}

describe('R1 — 1. La conversion des .glb de Blender (.hmod version 2)', () => {
  const converti = convertirModele('atelier.glb', () => glbAtelier());
  const { version, json, donnees } = lireHmod(converti.octets);
  const mats = json.materiaux as Json[];

  it('passe en version 2 quand un matériau porte une lueur, une occlusion, un alpha ou une texture déplacée', () => {
    expect(version).toBe(2);
  });

  it('lit la lueur : emissiveFactor, KHR_materials_emissive_strength et emissiveTexture', () => {
    expect(mats[0]!.lueur).toEqual([1, 0.2, 0.6]);
    expect(mats[0]!.forceLueur).toBe(6);
    expect(mats[0]!.textureLueur).toBe(0);
    expect(mats[0]!.alpha).toBeUndefined();
  });

  it('lit la vitre : alphaMode BLEND (« melange »), l’alpha de la couleur et doubleSided', () => {
    expect(mats[1]!.alpha).toBe('melange');
    expect(mats[1]!.couleur[3]).toBeCloseTo(0.3, 6);
    expect(mats[1]!.doubleFace).toBe(true);
    expect(mats[1]!.lueur).toBeUndefined();
  });

  it('lit le feuillage : alphaMode MASK (« decoupe ») et son seuil, KHR_texture_transform en matrice 3 × 2', () => {
    expect(mats[2]!.alpha).toBe('decoupe');
    expect(mats[2]!.seuil).toBeCloseTo(0.4, 6);
    const t = mats[2]!.transformations.texture as number[];
    [2, 0, 0.5, 0, 2, 0].forEach((v, i) => expect(t[i]).toBeCloseTo(v, 6));
  });

  it('lit l’occlusion cuite, sa force et son second jeu d’UV (gardé seulement là où il sert)', () => {
    expect(mats[3]!.occlusion).toBe(0);
    expect(mats[3]!.forceOcclusion).toBeCloseTo(0.7, 6);
    expect(mats[3]!.uv2).toEqual(['occlusion']);
    const prims = (json.maillages as Json[][]).map((l) => l[0]!);
    expect(prims[3]!.uvs2).toBeDefined();
    expect(Array.from(donnees(prims[3]!.uvs2))).toEqual([0, 0, 0.5, 0, 0, 0.5]);
    for (const k of [0, 1, 2]) expect(prims[k]!.uvs2).toBeUndefined();
  });

  it('la rotation de KHR_texture_transform suit la spécification, et son texCoord choisit le second jeu', () => {
    const t = mats[4]!.transformations.texture as number[];
    // u' = cos·sx·u + sin·sy·v + ox ; v' = −sin·sx·u + cos·sy·v + oy (rotation d'un quart de tour).
    [0, 1, 0, -1, 0, 0].forEach((v, i) => expect(t[i]).toBeCloseTo(v, 6));
    expect(mats[4]!.uv2).toEqual(['texture']);
    const prims = (json.maillages as Json[][]).map((l) => l[0]!);
    expect(prims[4]!.uvs2).toBeDefined();
  });

  it('un MASK sans alphaCutoff découpe à 0,5 ; un OPAQUE dit en toutes lettres ne change rien', () => {
    const glb = fabriquerGlb((ajouter) => ({
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [triangle(ajouter, 0), triangle(ajouter, 1)] }],
      materials: [{ alphaMode: 'MASK' }, { alphaMode: 'OPAQUE', doubleSided: false }],
    }));
    const lu = lireHmod(convertirModele('m.glb', () => glb).octets);
    expect(lu.json.materiaux[0].alpha).toBe('decoupe');
    expect(lu.json.materiaux[0].seuil).toBe(0.5);
    expect(lu.json.materiaux[1]).toEqual({ couleur: [1, 1, 1, 1], metal: 1, rugosite: 1 });
  });

  it('une lueur noire (emissiveFactor absent ou nul) n’est pas une lueur, même avec une image', () => {
    const glb = fabriquerGlb((ajouter, image) => ({
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0 }],
      meshes: [{ primitives: [triangle(ajouter, 0, [0, 0, 1, 0, 0, 1])] }],
      textures: [{ source: image(PNG, 'image/png') }],
      materials: [{ emissiveTexture: { index: 0 }, emissiveFactor: [0, 0, 0] }],
    }));
    const lu = lireHmod(convertirModele('m.glb', () => glb).octets);
    expect(lu.version).toBe(1);
    expect(lu.json.materiaux[0].lueur).toBeUndefined();
    // Le second jeu d'UV ne sert à aucune texture : il n'est pas gardé.
    expect(lu.json.maillages[0][0].uvs2).toBeUndefined();
  });

  it('accepte KHR_texture_transform et KHR_materials_emissive_strength dans extensionsRequired', () => {
    expect(() => convertirModele('atelier.glb', () => glbAtelier())).not.toThrow();
  });

  it('un .glb sans ces matériaux donne exactement le même .hmod qu’avant R1 (version 1, octet pour octet)', () => {
    const empreintes: Record<string, string> = {
      'exemples/jeux/garage/voiture.glb': '8d46247f51af59b09526aaa6ed228765abce93413a3754f14e4d4d2da1efcba3',
      'exemples/jeux/garage/bras.glb': '29a5b9aac718a40d0c7cf60f3833ff84d802c725667bb136b45b14e82728eabc',
      'exemples/jeux/foret/sapin.glb': '979dca7ad2832851a9c727f1eaab6c9e5286df9e2027d2b9e8250178b49d13db',
      'exemples/jeux/squelette/voyageur.glb': '6906d27e789a4fcbfbe18e847bcc7eec574099b1e487a057be8b56e4a2dcce19',
    };
    for (const [fichier, empreinte] of Object.entries(empreintes)) {
      const m = convertirModele(fichier, (c) => (existsSync(c) ? readFileSync(c) : undefined));
      expect(lireHmod(m.octets).version, fichier).toBe(1);
      expect(createHash('sha256').update(m.octets).digest('hex'), fichier).toBe(empreinte);
    }
  });
});

const sceneAtelier = (materiaux: string[], formes: string[]) =>
  programme(
    'page "atelier" :',
    ...materiaux.map((m) => `>${m}`),
    '>titre "Atelier"',
    '>scene 3d "atelier" de 800 par 600 avec description "Un atelier éclairé par une enseigne" :',
    '>>lumiere du soleil venant de -0,4, -1, -0,3 avec intensite 3',
    ...formes.map((f) => `>>${f}`),
  );

const erreursDe = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

describe('R1 — 2. Les phrases 61 (lueur) et 62 (transparence, decoupe)', () => {
  const MATERIAUX = [
    'materiau "enseigne" avec couleur "#ff3cac" et lueur 6',
    'materiau "neon" avec couleur "#202020" et lueur 4 de couleur "#3cc8ff"',
    'materiau "vitre" avec couleur "#d8ecff" et rugosite 0,05 et transparence 0,85',
    'materiau "feuille" avec texture "feuille.png" et decoupe',
  ];
  const FORMES = [
    'cube a 0, 2, 0 de 2 par 0,5 par 0,1 avec materiau "enseigne"',
    'cube a 0, 3, 0 de 2 par 0,1 par 0,1 avec materiau "neon"',
    'plan a 0, 1, 2 de 2 par 2 avec materiau "vitre" et rotation 90, 0, 0',
    'plan a 2, 1, 0 de 1 par 1 avec materiau "feuille"',
  ];

  it('accepte les tournures validées et les porte dans la RI', () => {
    const src = sceneAtelier(MATERIAUX, FORMES);
    expect(erreursDe(src)).toEqual([]);
    const ri = compiler(src).application!;
    const scene = ri.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
    const parNom = new Map(scene.materiaux!.map((m) => [m.nom, m]));
    expect(parNom.get('enseigne')!.lueur).toBeDefined();
    expect(parNom.get('enseigne')!.couleurLueur).toBeUndefined();
    expect(parNom.get('neon')!.couleurLueur).toBeDefined();
    expect(parNom.get('vitre')!.transparence).toBeDefined();
    expect(parNom.get('feuille')!.decoupe).toBe(true);
    expect(parNom.get('enseigne')!.transparence).toBeUndefined();
    expect(parNom.get('enseigne')!.decoupe).toBeUndefined();
  });

  it('les accents sont acceptés (« découpe »)', () => {
    expect(erreursDe(sceneAtelier(['materiau "feuille" avec texture "feuille.png" et découpe'], ['plan a 0, 0, 0 de 1 par 1 avec materiau "feuille"']))).toEqual([]);
  });

  it('refuse une transparence hors de 0 à 1, une lueur négative, une découpe sans image', () => {
    expect(erreursDe(sceneAtelier(['materiau "v" avec couleur "#fff" et transparence 1,5'], ['cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "v"'])).join('\n')).toMatch(/transparence d’un matériau va de 0 à 1/);
    expect(erreursDe(sceneAtelier(['materiau "v" avec couleur "#fff" et lueur -2'], ['cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "v"'])).join('\n')).toMatch(/lueur d’un matériau est positive/);
    expect(erreursDe(sceneAtelier(['materiau "f" avec couleur "#3a7" et decoupe'], ['plan a 0, 0, 0 de 1 par 1 avec materiau "f"'])).join('\n')).toMatch(/découpe suit la transparence de son image/);
  });

  it('refuse un texte là où il faut un nombre, et une couleur de lueur mal écrite', () => {
    expect(erreursDe(sceneAtelier(['materiau "v" avec couleur "#fff" et transparence "forte"'], ['cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "v"'])).join('\n')).toMatch(/transparence d’un matériau est un nombre/);
    expect(erreursDe(sceneAtelier(['materiau "v" avec couleur "#fff" et lueur "forte"'], ['cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "v"'])).join('\n')).toMatch(/lueur d’un matériau est un nombre/);
  });

  it('un terrain ne prend pas un matériau qui brille, se voit au travers ou se découpe', () => {
    const src = sceneAtelier(['materiau "lave" avec couleur "#f40" et lueur 3'], ['terrain "vallee.png" a 0, 0, 0 de 50 par 50 metres et hauteur 8 metres avec materiau "lave"']);
    expect(erreursDe(src).join('\n')).toMatch(/un terrain ne prend pas le matériau « lave »/);
  });

  it('porte les réglages jusqu’au moteur web et aux trois natifs', () => {
    const src = sceneAtelier(MATERIAUX, FORMES);
    const app = compiler(src).application!;
    const web = genererProjetMoteur(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() });
    const pageWeb = [...web.entries()].filter(([c]) => c.startsWith('src/') && !c.startsWith('src/humalis/')).map(([, t]) => t).join('\n');
    expect(pageWeb).toMatch(/"enseigne": \{[^}]*lu: 6/);
    expect(pageWeb).toMatch(/"neon": \{[^}]*lc: '#3cc8ff'/);
    expect(pageWeb).toMatch(/"vitre": \{[^}]*tr: 0\.85/);
    expect(pageWeb).toMatch(/"feuille": \{[^}]*dc: true/);
    const tout = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((t): t is string => typeof t === 'string').join('\n');
    const swift = tout(genererProjetApple(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).fichiers);
    expect(swift).toMatch(/Materiau3dJeu\([^\n]{0,400}?lueur: /);
    expect(swift).toMatch(/Materiau3dJeu\([^\n]{0,400}?couleurLueur: /);
    expect(swift).toMatch(/Materiau3dJeu\([^\n]{0,400}?transparence: /);
    expect(swift).toMatch(/Materiau3dJeu\([^\n]{0,400}?decoupe: true/);
    const kotlin = tout(genererProjetAndroid(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).fichiers);
    expect(kotlin).toMatch(/Materiau3dJeu\([^\n]{0,400}?lueur = /);
    expect(kotlin).toMatch(/Materiau3dJeu\([^\n]{0,400}?transparence = /);
    expect(kotlin).toMatch(/Materiau3dJeu\([^\n]{0,400}?decoupe = true/);
    const cs = tout(genererProjetWindows(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).fichiers);
    expect(cs).toMatch(/new Materiau3dJeu\([^\n]{0,400}?Lueur: /);
    expect(cs).toMatch(/new Materiau3dJeu\([^\n]{0,400}?Transparence: /);
    expect(cs).toMatch(/new Materiau3dJeu\([^\n]{0,400}?Decoupe: true/);
  });
});

/** Les fonctions « …Humalis » d'un nuanceur : chaque appel a autant d'arguments que la définition a de paramètres. */
function appelsMalFormes(code: string): string[] {
  code = code.replace(/\\n/g, '\n');
  const nombreDArguments = (texte: string): number => {
    let profondeur = 0;
    let n = texte.trim() === '' ? 0 : 1;
    for (const c of texte) {
      if (c === '(' || c === '[' || c === '{') profondeur++;
      else if (c === ')' || c === ']' || c === '}') profondeur--;
      else if (c === ',' && profondeur === 0) n++;
    }
    return n;
  };
  const contenu = (texte: string, debut: number): string => {
    let profondeur = 0;
    for (let i = debut; i < texte.length; i++) {
      if (texte[i] === '(') profondeur++;
      else if (texte[i] === ')' && --profondeur === 0) return texte.slice(debut + 1, i);
    }
    return '';
  };
  const definitions = new Map<string, number>();
  for (const m of code.matchAll(/\b(?:float[234]?(?:x[234])?|half[234]?|vec[234]|vec[234]f|f32|void|bool)\s+(\w+Humalis)\s*\(/g)) {
    definitions.set(m[1]!, nombreDArguments(contenu(code, m.index! + m[0].length - 1)));
  }
  const fautes: string[] = [];
  for (const m of code.matchAll(/(?<![\w.])(\w+Humalis)\s*\(/g)) {
    const attendu = definitions.get(m[1]!);
    if (attendu === undefined) continue;
    const avant = code.slice(Math.max(0, m.index! - 12), m.index!);
    if (/(?:float[234]?(?:x[234])?|half[234]?|vec[234]f?|f32|void|bool)\s+$/.test(avant)) continue;
    const recu = nombreDArguments(contenu(code, m.index! + m[0].length - 1));
    if (recu !== attendu) fautes.push(`${m[1]} : ${recu} arguments au lieu de ${attendu}`);
  }
  return fautes;
}

describe('R1 — 3. Les nuanceurs de matière, écrits une fois', () => {
  let memo: Record<string, string> | undefined;
  /** Les codes produits pour une scène à lueur (calculés une fois, au premier essai). */
  const produits = (): Record<string, string> => {
    if (memo) return memo;
    const src = sceneAtelier(['materiau "enseigne" avec couleur "#ff3cac" et lueur 6'], ['cube a 0, 2, 0 de 2 par 0,5 par 0,1 avec materiau "enseigne"']);
    const app = compiler(src).application!;
    const tout = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((t): t is string => typeof t === 'string').join('\n');
    memo = {
      web: [...genererProjetMoteur(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).values()].filter((t): t is string => typeof t === 'string').join('\n'),
      apple: tout(genererProjetApple(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).fichiers),
      android: tout(genererProjetAndroid(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).fichiers),
      windows: tout(genererProjetWindows(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).fichiers),
    };
    return memo;
  };

  it.each(['web', 'apple', 'android', 'windows'])('%s : chaque fonction de matière est appelée avec le bon nombre d’arguments', (cible) => {
    const code = produits()[cible]!;
    for (const f of ['uvMatiereHumalis', 'occlusionHumalis', 'lueurHumalis', 'alphaSortieHumalis']) expect(code, `${cible} : ${f}`).toContain(f);
    expect(appelsMalFormes(code), cible).toEqual([]);
  });

  it('les programmes d’avant R1 restent inchangés : ni matière, ni découpe, ni second jeu d’UV', () => {
    for (const nom of ['GLSL_SOMMETS', 'GLSL_SOMMETS_PEAU', 'GLSL_SOMMETS_INSTANCES', 'GLSL_PIXELS', 'GLSL_OMBRE_SOMMETS', 'GLSL_OMBRE_SOMMETS_PEAU', 'GLSL_OMBRE_SOMMETS_INSTANCES', 'GLSL_OMBRE_PIXELS'] as const) {
      const s = nuanceurs[nom];
      expect(s, nom).not.toMatch(/uMatiere|discard|vUv2|Humalis\(.*lueur/);
    }
    // Les programmes de matière existent à côté, avec le second jeu d'UV dans la même attache (vec4).
    expect(nuanceurs.GLSL_SOMMETS_R1).toMatch(/layout\(location = 2\) in vec4 aUv;/);
    expect(nuanceurs.GLSL_SOMMETS_PEAU_R1).toMatch(/vUv2 = aUv\.zw;/);
    expect(nuanceurs.GLSL_SOMMETS_INSTANCES_R1).toMatch(/vUv2 = aUv\.zw;/);
    expect(nuanceurs.GLSL_PIXELS_R1).toMatch(/uniform vec4 uMatiere\[12\];/);
    expect(nuanceurs.GLSL_PIXELS_R1).toMatch(/discard;/);
    expect(nuanceurs.GLSL_OMBRE_PIXELS_DECOUPE).toMatch(/discard;/);
    for (const nom of ['GLSL_OMBRE_SOMMETS_DECOUPE', 'GLSL_OMBRE_SOMMETS_PEAU_DECOUPE', 'GLSL_OMBRE_SOMMETS_INSTANCES_DECOUPE'] as const) expect(nuanceurs[nom], nom).toMatch(/vUv = aUv\.xy;/);
  });

  it('les programmes de matière ne sont compilés qu’au premier matériau qui en a besoin (aucun coût sinon)', () => {
    // Web : le programme est créé paresseusement ; Apple : bibliothèque Metal à part ; Android : programmes à la demande ; Windows : compilés au premier besoin.
    const codes = produits();
    expect(JEUX3D_JS).toMatch(/preparerMatiere\(\)/);
    expect(codes.apple).toMatch(/bibliothequeMatiere/);
    expect(codes.android).toMatch(/fun preparerMatiere\(\)/);
    expect(codes.windows).toMatch(/void PreparerMatiere\(\)/);
  });

  it('Android règle la matière en vec4 (glUniform4fv) et la texture de lueur et l’occlusion en entiers (glUniform1i)', () => {
    const codes = produits();
    expect(codes.android).toMatch(/glUniform4fv\([^;\n]*"uMatiere"/);
    expect(codes.android).toMatch(/glUniform1i\([^;\n]*"uTextureLueur"/);
    expect(codes.android).toMatch(/glUniform1i\([^;\n]*"uOcclusion"/);
  });
});

describe('R1 — 4. Les transparents : après les opaques, de l’arrière vers l’avant', () => {
  it('web : le tri va du plus loin au plus proche', () => {
    const corps = /function trierTransparents\(liste\) \{([\s\S]*?)\n\}/.exec(JEUX3D_JS);
    expect(corps).not.toBeNull();
    const trier = new Function('liste', corps![1]!) as (l: { d: number; n: string }[]) => { d: number; n: string }[];
    expect(trier([{ d: 2, n: 'b' }, { d: 9, n: 'a' }, { d: 5, n: 'c' }]).map((t) => t.n)).toEqual(['a', 'c', 'b']);
  });

  it('web : le mélange et la profondeur en lecture seule ne sont réglés que s’il y a des transparents', () => {
    expect(JEUX3D_JS).toMatch(/if \(transparents\.length\) \{[\s\S]*?blendFuncSeparate\(gl\.SRC_ALPHA, gl\.ONE_MINUS_SRC_ALPHA, gl\.ONE, gl\.ONE_MINUS_SRC_ALPHA\)[\s\S]*?depthMask\(false\)[\s\S]*?depthMask\(true\)[\s\S]*?disable\(gl\.BLEND\)/);
  });

  it('Apple, Android et Windows trient de même, et ne changent rien sans transparents', () => {
    const app = compiler(sceneAtelier(['materiau "vitre" avec couleur "#d8ecff" et transparence 0,8'], ['plan a 0, 1, 2 de 2 par 2 avec materiau "vitre"'])).application!;
    const tout = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((t): t is string => typeof t === 'string').join('\n');
    const swift = tout(genererProjetApple(app, { nom: 'a', source: 'a.humalis', medias: new Map() }).fichiers);
    const kotlin = tout(genererProjetAndroid(app, { nom: 'a', source: 'a.humalis', medias: new Map() }).fichiers);
    const cs = tout(genererProjetWindows(app, { nom: 'a', source: 'a.humalis', medias: new Map() }).fichiers);
    expect(swift).toMatch(/if !transparents\.isEmpty \{[\s\S]*?transparents\.sort \{ \$0\.distance > \$1\.distance \}/);
    expect(swift).toMatch(/isDepthWriteEnabled = false/);
    expect(swift).toMatch(/sourceRGBBlendFactor = \.sourceAlpha/);
    expect(kotlin).toMatch(/if \(transparents\.isNotEmpty\(\)\) \{[\s\S]*?sortByDescending \{ it\.distance \}[\s\S]*?glDepthMask\(false\)[\s\S]*?glDepthMask\(true\)/);
    expect(cs).toMatch(/if \(transparents\.Count > 0\)[\s\S]*?transparents\.Sort\(\(a, b\) => b\.Distance\.CompareTo\(a\.Distance\)\)/);
    expect(cs).toMatch(/BlendStateDescription|BlendDescription/);
  });
});

describe('R1 — 5. Les modèles convertis passent jusqu’aux projets', () => {
  it('un modèle de version 2 se recopie avec ses réglages, et chaque cible lit les nouveaux champs', () => {
    const src = sceneAtelier([], ['modele "atelier.glb" a 0, 0, 0']);
    const res = compiler(src);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { erreurs, medias } = chargerModeles3d(res.application!, () => glbAtelier());
    expect(erreurs).toEqual([]);
    const web = genererProjetMoteur(res.application!, { nom: 'atelier', source: 'atelier.humalis', medias });
    const hmod = web.get('public/modeles/atelier.glb.hmod') as Uint8Array | string;
    expect(hmod).toBeDefined();
    const js3d = web.get('src/humalis/jeux3d.js') as string;
    for (const champ of ['forceLueur', 'textureLueur', 'forceOcclusion', 'doubleFace', 'transformations', 'uvs2']) expect(js3d, champ).toContain(champ);
    const tout = (f: Map<string, string | Uint8Array>) => [...f.values()].filter((t): t is string => typeof t === 'string').join('\n');
    for (const [cible, code] of [
      ['apple', tout(genererProjetApple(res.application!, { nom: 'a', source: 'a.humalis', medias }).fichiers)],
      ['android', tout(genererProjetAndroid(res.application!, { nom: 'a', source: 'a.humalis', medias }).fichiers)],
      ['windows', tout(genererProjetWindows(res.application!, { nom: 'a', source: 'a.humalis', medias }).fichiers)],
    ] as const) {
      for (const champ of ['forceLueur', 'textureLueur', 'forceOcclusion', 'doubleFace', 'transformations', 'uvs2']) expect(code, `${cible} : ${champ}`).toContain(champ);
    }
  });
});

describe('R1 — 6. Une scène 3d sans logique de jeu (sans « a chaque image ») compile sur chaque cible', () => {
  it('Android et Windows emportent le fichier commun des jeux, dont la 3d se sert (JeuHumalis, vue de dessus)', () => {
    const app = compiler(sceneAtelier(['materiau "enseigne" avec couleur "#ff3cac" et lueur 6'], ['cube a 0, 2, 0 de 1 par 1 par 1 avec materiau "enseigne"'])).application!;
    const android = genererProjetAndroid(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).fichiers;
    expect([...android.keys()].some((c) => c.endsWith('/Jeux3D.kt'))).toBe(true);
    expect([...android.keys()].some((c) => c.endsWith('/Jeux.kt'))).toBe(true);
    const windows = genererProjetWindows(app, { nom: 'atelier', source: 'atelier.humalis', medias: new Map() }).fichiers;
    expect(windows.has('Humalis/Jeux3D.cs')).toBe(true);
    expect(windows.has('Humalis/Jeux.cs')).toBe(true);
  });
});
