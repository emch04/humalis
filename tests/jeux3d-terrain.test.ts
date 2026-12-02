// L'étape 5C des jeux : terrain et matériaux riches (phrases 45 et 47) :
// - 45 : terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" [et materiau de pente "roche"]
//        variable altitude_sol = hauteur du terrain "vallee.png" a voyageur.x, voyageur.z
// - 47 : materiau "roche" avec texture "roche.ktx2" et relief "roche-relief.ktx2" et rugosite "roche-rugosite.ktx2" et repetition 12
//        KHR_texture_basisu dans les .glb, option --compresser-textures, transcodage GPU + repli RGBA8 sur les 4 cibles.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import { PHYSIQUE_JS } from '../src/cibles/commun/physique-web.js';
import { PHYSIQUE_CPP } from '../src/cibles/commun/physique-natif.js';
import { PHYSIQUE_CS } from '../src/cibles/windows/physique.js';
import * as nuanceurs from '../src/cibles/commun/nuanceurs.js';
import { convertirModele } from '../src/ri/modeles.js';
import { dimensionsImage } from '../src/medias/entetes-image.js';
import {
  decoderPngGris,
  encoderPngGris,
  convertirTerrain,
  lireHterr,
  hauteurTerrain,
  construireTuilesTerrain,
  chargerTerrains3d,
} from '../src/ri/terrain.js';
import { lireEnteteKtx2, creerKtx2Rgba8, creerKtx2FacticeBasisu } from '../src/medias/ktx2.js';
import { compresserTexturesApplication } from '../src/ri/compression-textures.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';

const erreursToutes = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

const sceneTerrain = (lignesMateriaux: string[], lignesScene: string[], suite = '') =>
  programme(
    'page "vallee" :',
    ...lignesMateriaux.map((l) => `>${l}`),
    '>variable voyageur = fiche avec x 0 et y 10 et z 0',
    '>variable altitude_sol = 0',
    '>titre "Vallée"',
    '>scene 3d "vallee" de 800 par 500 avec description "Une vallée montagneuse" :',
    ...lignesScene.map((l) => `>>${l}`),
    ...(suite ? [suite] : []),
  );

/** Retire chaînes et commentaires d'un code source (Swift, Kotlin, C#) pour inspecter les littéraux. */
function sansChainesEtCommentaires(code: string): string {
  let resultat = '';
  let i = 0;
  while (i < code.length) {
    const c = code[i]!;
    const suivant = code[i + 1] ?? '';
    if (c === '/' && suivant === '/') {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && suivant === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (c === '"' && suivant === '"' && code[i + 2] === '"') {
      i += 3;
      resultat += '""';
      while (i < code.length && !(code[i] === '"' && code[i + 1] === '"' && code[i + 2] === '"')) i++;
      i += 3;
      continue;
    }
    if (c === '@' && suivant === '"') {
      i += 2;
      resultat += '""';
      while (i < code.length) {
        if (code[i] === '"') {
          if (code[i + 1] === '"') { i += 2; continue; }
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    if (c === '"') {
      i++;
      resultat += '""';
      while (i < code.length && code[i] !== '"') {
        if (code[i] === '\\') i++;
        i++;
      }
      i++;
      continue;
    }
    if (c === "'") {
      i++;
      resultat += "''";
      while (i < code.length && code[i] !== "'") {
        if (code[i] === '\\') i++;
        i++;
      }
      i++;
      continue;
    }
    resultat += c;
    i++;
  }
  return resultat;
}

function delimiteursEquilibres(code: string): boolean {
  const propre = sansChainesEtCommentaires(code);
  const pile: string[] = [];
  const paires: Record<string, string> = { '}': '{', ')': '(', ']': '[' };
  for (const ch of propre) {
    if (ch === '{' || ch === '(' || ch === '[') pile.push(ch);
    else if (ch in paires) {
      if (pile.pop() !== paires[ch]) return false;
    }
  }
  return pile.length === 0;
}

/** Fabrique un PNG arbitraire (typeCouleur 0=gris, 2=RGB, 3=palette, 6=RGBA ; filtre choisi ; entrelacé optionnel). */
function fabriquerPngBrut(opts: {
  largeur: number;
  hauteur: number;
  profondeur: number;
  typeCouleur: number;
  donnees: Uint8Array;
  filtre?: number;
  entrelace?: number;
}): Uint8Array {
  const crc32 = (buf: Uint8Array): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) {
      c ^= buf[i]!;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const bloc = (nom: string, contenu: Uint8Array): Uint8Array => {
    const out = new Uint8Array(12 + contenu.length);
    const v = new DataView(out.buffer);
    v.setUint32(0, contenu.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = nom.charCodeAt(i);
    out.set(contenu, 8);
    v.setUint32(8 + contenu.length, crc32(out.subarray(4, 8 + contenu.length)), false);
    return out;
  };
  const ihdr = new Uint8Array(13);
  const vi = new DataView(ihdr.buffer);
  vi.setUint32(0, opts.largeur, false);
  vi.setUint32(4, opts.hauteur, false);
  ihdr[8] = opts.profondeur;
  ihdr[9] = opts.typeCouleur;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = opts.entrelace ?? 0;

  const canaux = opts.typeCouleur === 0 ? 1 : opts.typeCouleur === 2 ? 3 : opts.typeCouleur === 3 ? 1 : opts.typeCouleur === 4 ? 2 : 4;
  const bpp = canaux * (opts.profondeur / 8);
  const stride = opts.largeur * bpp;
  const filtre = opts.filtre ?? 0;
  const brut = new Uint8Array(opts.hauteur * (1 + stride));
  const paeth = (g: number, h: number, d: number) => {
    const p = g + h - d;
    const dg = Math.abs(p - g), dh = Math.abs(p - h), dd = Math.abs(p - d);
    return dg <= dh && dg <= dd ? g : dh <= dd ? h : d;
  };
  for (let y = 0; y < opts.hauteur; y++) {
    brut[y * (1 + stride)] = filtre;
    for (let i = 0; i < stride; i++) {
      const cur = opts.donnees[y * stride + i] ?? 0;
      const g = i >= bpp ? (opts.donnees[y * stride + i - bpp] ?? 0) : 0;
      const h = y > 0 ? (opts.donnees[(y - 1) * stride + i] ?? 0) : 0;
      const d = y > 0 && i >= bpp ? (opts.donnees[(y - 1) * stride + i - bpp] ?? 0) : 0;
      let enc = cur;
      if (filtre === 1) enc = (cur - g) & 255;
      else if (filtre === 2) enc = (cur - h) & 255;
      else if (filtre === 3) enc = (cur - ((g + h) >> 1)) & 255;
      else if (filtre === 4) enc = (cur - paeth(g, h, d)) & 255;
      brut[y * (1 + stride) + 1 + i] = enc;
    }
  }
  const morceaux: Uint8Array[] = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    bloc('IHDR', ihdr),
  ];
  if (opts.typeCouleur === 3) morceaux.push(bloc('PLTE', new Uint8Array([255, 0, 0, 0, 255, 0])));
  morceaux.push(bloc('IDAT', deflateSync(brut)));
  morceaux.push(bloc('IEND', new Uint8Array(0)));
  const total = morceaux.reduce((s, m) => s + m.length, 0);
  const res = new Uint8Array(total);
  let off = 0;
  for (const m of morceaux) { res.set(m, off); off += m.length; }
  return res;
}

/** Fabrique un .glb minimal utilisant KHR_texture_basisu avec une image KTX2 embarquée. */
function fabriquerGlbAvecBasisu(imageKtx2: Uint8Array, extensionSuppl?: string): Uint8Array {
  const morceaux: Uint8Array[] = [];
  let tailleBin = 0;
  const bufferViews: Record<string, unknown>[] = [];
  const accessors: Record<string, unknown>[] = [];
  const ajouterBin = (octets: Uint8Array) => {
    const debut = tailleBin;
    morceaux.push(octets);
    tailleBin += octets.byteLength;
    const bourrage = (4 - (tailleBin % 4)) % 4;
    if (bourrage) { morceaux.push(new Uint8Array(bourrage)); tailleBin += bourrage; }
    const idx = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: debut, byteLength: octets.byteLength });
    return idx;
  };
  const ajouterAcc = (donnees: Float32Array | Uint16Array, type: string, componentType: number) => {
    const bv = ajouterBin(new Uint8Array(donnees.buffer, donnees.byteOffset, donnees.byteLength));
    const nComp = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type]!;
    const idx = accessors.length;
    accessors.push({ bufferView: bv, componentType, count: donnees.length / nComp, type });
    return idx;
  };
  const accPos = ajouterAcc(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), 'VEC3', 5126);
  const accNorm = ajouterAcc(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 'VEC3', 5126);
  const accUv = ajouterAcc(new Float32Array([0, 0, 1, 0, 0, 1]), 'VEC2', 5126);
  const accIdx = ajouterAcc(new Uint16Array([0, 1, 2]), 'SCALAR', 5123);
  const bvImg = ajouterBin(imageKtx2);

  const json = {
    asset: { version: '2.0' },
    extensionsUsed: ['KHR_texture_basisu', ...(extensionSuppl ? [extensionSuppl] : [])],
    extensionsRequired: ['KHR_texture_basisu', ...(extensionSuppl ? [extensionSuppl] : [])],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'rocher', mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: accPos, NORMAL: accNorm, TEXCOORD_0: accUv }, indices: accIdx, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.8 } }],
    textures: [{ extensions: { KHR_texture_basisu: { source: 0 } } }],
    images: [{ bufferView: bvImg, mimeType: 'image/ktx2' }],
    buffers: [{ byteLength: tailleBin }],
    bufferViews,
    accessors,
  };
  let texte = JSON.stringify(json);
  while (Buffer.byteLength(texte) % 4) texte += ' ';
  const json8 = new TextEncoder().encode(texte);
  const binComplet = new Uint8Array(tailleBin);
  let pos = 0;
  for (const m of morceaux) { binComplet.set(m, pos); pos += m.byteLength; }
  const total = 12 + 8 + json8.byteLength + 8 + binComplet.byteLength;
  const out = new Uint8Array(total);
  const v = new DataView(out.buffer);
  v.setUint32(0, 0x46546c67, true);
  v.setUint32(4, 2, true);
  v.setUint32(8, total, true);
  v.setUint32(12, json8.byteLength, true);
  v.setUint32(16, 0x4e4f534a, true);
  out.set(json8, 20);
  const binOff = 20 + json8.byteLength;
  v.setUint32(binOff, binComplet.byteLength, true);
  v.setUint32(binOff + 4, 0x004e4942, true);
  out.set(binComplet, binOff + 8);
  return out;
}

describe('Étape 5C — Phrase 45 (terrain) et Phrase 47 (matériaux riches & KTX2)', () => {
  describe('1. Syntaxe, analyse sémantique et refus clairs', () => {
    it('accepte les tournures validées des phrases 45 et 47', () => {
      const src = sceneTerrain(
        [
          'materiau "herbe" avec couleur "#4d8a3b" et rugosite 0,8 et repetition 24',
          'materiau "roche" avec texture "roche.ktx2" et relief "roche-relief.ktx2" et rugosite "roche-rugosite.ktx2" et repetition 12',
        ],
        [
          'terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" et materiau de pente "roche"',
          'cube a 0, hauteur du terrain "vallee.png" a voyageur.x, voyageur.z, 0 de 1 par 1 par 1 avec couleur rouge',
        ],
        '    a chaque image :\n        changer altitude_sol par hauteur du terrain "vallee.png" a voyageur.x, voyageur.z',
      );
      expect(erreursToutes(src)).toEqual([]);
      const ri = compiler(src).application!;
      const scene = ri.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
      const terrain = scene.corps.find((n): n is FormeRI => n.type === 'forme' && n.genre === 'terrain')!;
      expect(terrain.fichier).toBe('vallee.png');
      expect(terrain.materiau).toBe('herbe');
      expect(terrain.materiauPente).toBe('roche');
      const matRoche = scene.materiaux!.find((m) => m.nom === 'roche')!;
      expect(matRoche.texture).toBe('roche.ktx2');
      expect(matRoche.relief).toBe('roche-relief.ktx2');
      expect(matRoche.carteRugosite).toBe('roche-rugosite.ktx2');
      expect(matRoche.repetition).toEqual({ type: 'nombre', valeur: 12 });
    });

    it('accepte un terrain avec un seul matériau (sans materiau de pente)', () => {
      const src = sceneTerrain(
        ['materiau "herbe" avec couleur "#4d8a3b"'],
        ['terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe"'],
      );
      expect(erreursToutes(src)).toEqual([]);
    });

    it('refuse un fichier terrain qui n’est pas un .png', () => {
      const src = sceneTerrain(
        ['materiau "herbe" avec couleur "#4d8a3b"'],
        ['terrain "vallee.jpg" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe"'],
      );
      const errs = erreursToutes(src);
      expect(errs.some((m) => /png/i.test(m))).toBe(true);
    });

    it('refuse des tailles négatives ou nulles sur un terrain', () => {
      const src = sceneTerrain(
        ['materiau "herbe" avec couleur "#4d8a3b"'],
        ['terrain "vallee.png" a 0, 0, 0 de 0 par 500 metres et hauteur -10 metres avec materiau "herbe"'],
      );
      const errs = erreursToutes(src);
      expect(errs.length).toBeGreaterThanOrEqual(2);
    });

    it('refuse un matériau ou un matériau de pente inconnu', () => {
      const src = sceneTerrain(
        ['materiau "herbe" avec couleur "#4d8a3b"'],
        ['terrain "vallee.png" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe" et materiau de pente "lave"'],
      );
      const errs = erreursToutes(src);
      expect(errs.some((m) => m.includes('lave'))).toBe(true);
    });

    it('refuse terrain dans une scène 2D', () => {
      const src = programme(
        'page "jeu" :',
        '>titre "Jeu"',
        '>scene "plateau" de 800 par 600 avec description "Plateau 2D" :',
        '>>terrain "vallee.png" a 0, 0, 0 de 100 par 100 metres et hauteur 20 metres',
      );
      const errs = erreursToutes(src);
      expect(errs.some((m) => /scene 3d/i.test(m))).toBe(true);
    });

    it('refuse hauteur du terrain visant un terrain non déclaré dans la page', () => {
      const src = sceneTerrain(
        ['materiau "herbe" avec couleur "#4d8a3b"'],
        ['cube a 0, 0, 0 de 1 par 1 par 1'],
        '    a chaque image :\n        changer altitude_sol par hauteur du terrain "inexistant.png" a 0, 0',
      );
      const errs = erreursToutes(src);
      expect(errs.some((m) => m.includes('inexistant.png'))).toBe(true);
    });

    it('refuse relief/rugosite de mauvais format et repetition <= 0', () => {
      const src = sceneTerrain(
        [
          'materiau "bad1" avec relief "relief.txt" et repetition 0',
          'materiau "bad2" avec rugosite "rug.bmp"',
        ],
        ['cube a 0, 0, 0 de 1 par 1 par 1'],
      );
      const errs = erreursToutes(src);
      expect(errs.some((m) => m.includes('relief.txt'))).toBe(true);
      expect(errs.some((m) => m.includes('rug.bmp'))).toBe(true);
      expect(errs.some((m) => /répétition/i.test(m))).toBe(true);
    });
  });

  describe('2. Lecteur PNG 8 et 16 bits en niveaux de gris (sans dépendance externe)', () => {
    it('décode un PNG 8 bits niveaux de gris sur les 5 filtres PNG (0 à 4)', () => {
      const valeurs = new Uint8Array([0, 64, 128, 255, 32, 96, 192, 224, 16, 48, 80, 112]);
      for (const filtre of [0, 1, 2, 3, 4]) {
        const png = fabriquerPngBrut({ largeur: 4, hauteur: 3, profondeur: 8, typeCouleur: 0, donnees: valeurs, filtre });
        const img = decoderPngGris(png, `test-f${filtre}.png`);
        expect(img.largeur).toBe(4);
        expect(img.hauteur).toBe(3);
        expect(img.profondeur).toBe(8);
        for (let i = 0; i < valeurs.length; i++) {
          expect(img.hauteurs[i]).toBeCloseTo(valeurs[i]! / 255, 6);
        }
      }
    });

    it('décode un PNG 16 bits niveaux de gris (big-endian) sur les 5 filtres PNG', () => {
      const v16 = [0, 1000, 32768, 65535, 12345, 23456, 45678, 54321, 512, 1024, 4096, 65000];
      const octets = new Uint8Array(v16.length * 2);
      for (let i = 0; i < v16.length; i++) {
        octets[i * 2] = (v16[i]! >> 8) & 255;
        octets[i * 2 + 1] = v16[i]! & 255;
      }
      for (const filtre of [0, 1, 2, 3, 4]) {
        const png = fabriquerPngBrut({ largeur: 4, hauteur: 3, profondeur: 16, typeCouleur: 0, donnees: octets, filtre });
        const img = decoderPngGris(png, `test16-f${filtre}.png`);
        expect(img.largeur).toBe(4);
        expect(img.hauteur).toBe(3);
        expect(img.profondeur).toBe(16);
        for (let i = 0; i < v16.length; i++) {
          expect(img.hauteurs[i]).toBeCloseTo(v16[i]! / 65535, 6);
        }
      }
    });

    it('refuse clairement les images non grises (RGB, RGBA, palette), trop petites ou corrompues', () => {
      const rgb = fabriquerPngBrut({ largeur: 2, hauteur: 2, profondeur: 8, typeCouleur: 2, donnees: new Uint8Array(12) });
      expect(() => decoderPngGris(rgb, 'rgb.png')).toThrow(/niveaux de gris/i);
      const rgba = fabriquerPngBrut({ largeur: 2, hauteur: 2, profondeur: 8, typeCouleur: 6, donnees: new Uint8Array(16) });
      expect(() => decoderPngGris(rgba, 'rgba.png')).toThrow(/niveaux de gris/i);
      const palette = fabriquerPngBrut({ largeur: 2, hauteur: 2, profondeur: 8, typeCouleur: 3, donnees: new Uint8Array(4) });
      expect(() => decoderPngGris(palette, 'pal.png')).toThrow(/niveaux de gris/i);
      const petit = fabriquerPngBrut({ largeur: 1, hauteur: 2, profondeur: 8, typeCouleur: 0, donnees: new Uint8Array(2) });
      expect(() => decoderPngGris(petit, 'petit.png')).toThrow(/2×2|au moins/i);
      const entrelace = fabriquerPngBrut({ largeur: 2, hauteur: 2, profondeur: 8, typeCouleur: 0, donnees: new Uint8Array(4), entrelace: 1 });
      expect(() => decoderPngGris(entrelace, 'adam7.png')).toThrow(/entrelac/i);
      expect(() => decoderPngGris(new Uint8Array([1, 2, 3, 4]), 'faux.png')).toThrow(/PNG valide/i);
    });

    it('signale un fichier terrain absent dans chargerTerrains3d', () => {
      const src = sceneTerrain(
        ['materiau "herbe" avec couleur "#4d8a3b"'],
        ['terrain "manquant.png" a 0, 0, 0 de 100 par 100 metres et hauteur 20 metres avec materiau "herbe"'],
      );
      const ri = compiler(src).application!;
      const res = chargerTerrains3d(ri, () => undefined);
      expect(res.erreurs).toHaveLength(1);
      expect(res.erreurs[0]!.message).toContain('manquant.png');
      expect(res.erreurs[0]!.ligne).toBeGreaterThan(0);
    });
  });

  describe('3. Format .hterr (contenu exact), normales et hauteur bilinéaire', () => {
    it('produit un .hterr exact (magique HTER, hauteurs, normales précalculées)', () => {
      // Rampe linéaire en X : 0 -> 0.5 -> 1 sur 20 m de large, hauteur 10 m => pente dh/dx = 0.5 => normale (-0.5, 1, 0) normalisée.
      const png = encoderPngGris(3, 3, [0, 0.5, 1, 0, 0.5, 1, 0, 0.5, 1], 16);
      const conv = convertirTerrain('rampe.png', () => png, { largeur: 20, profondeur: 20, hauteur: 10, origine: [0, 0, 0] });
      expect(String.fromCharCode(...conv.octets.subarray(0, 4))).toBe('HTER');
      const lu = lireHterr(conv.octets, 'rampe.png.hterr');
      expect(lu.colonnes).toBe(3);
      expect(lu.lignes).toBe(3);
      expect(lu.hauteurs.length).toBe(9);
      expect(lu.normales.length).toBe(27);
      expect(lu.hauteurs[0]).toBeCloseTo(0, 4);
      expect(lu.hauteurs[1]).toBeCloseTo(0.5, 4);
      expect(lu.hauteurs[2]).toBeCloseTo(1, 4);
      // Normale au centre (ix=1, iz=1) : (-0.5, 1, 0) / sqrt(1.25)
      const inv = 1 / Math.hypot(-0.5, 1, 0);
      const cIdx = (1 * 3 + 1) * 3;
      expect(lu.normales[cIdx]).toBeCloseTo(-0.5 * inv, 4);
      expect(lu.normales[cIdx + 1]).toBeCloseTo(1 * inv, 4);
      expect(lu.normales[cIdx + 2]).toBeCloseTo(0, 4);
    });

    it('calcule la hauteur bilinéaire exacte aux coins, centres, bords, avec origine décalée et 0 hors du terrain', () => {
      // Grille 2×2 : (0,0)=0, (1,0)=0.2, (0,1)=0.6, (1,1)=1.0
      const png = encoderPngGris(2, 2, [0, 0.2, 0.6, 1.0], 16);
      const lu = lireHterr(convertirTerrain('p.png', () => png, { largeur: 100, profondeur: 200, hauteur: 50, origine: [10, 5, -20] }).octets, 'p.hterr');
      const placement = { ox: 10, oy: 5, oz: -20, largeur: 100, profondeur: 200, hauteur: 50 };
      // Coins : x ∈ [-40, 60], z ∈ [-120, 80]
      expect(hauteurTerrain(lu, placement, -40, -120)).toBeCloseTo(5 + 0 * 50, 3);
      expect(hauteurTerrain(lu, placement, 60, -120)).toBeCloseTo(5 + 0.2 * 50, 3);
      expect(hauteurTerrain(lu, placement, -40, 80)).toBeCloseTo(5 + 0.6 * 50, 3);
      expect(hauteurTerrain(lu, placement, 60, 80)).toBeCloseTo(5 + 1.0 * 50, 3);
      // Centre exact (10, -20) => moyenne des 4 coins = 0.45 * 50 + 5 = 27.5
      expect(hauteurTerrain(lu, placement, 10, -20)).toBeCloseTo(27.5, 3);
      // Point arbitraire (u = 0.25, v = 0.5) => x = -40 + 25 = -15, z = -120 + 100 = -20
      // h0 = 0 + 0.2*0.25 = 0.05 ; h1 = 0.6 + 0.4*0.25 = 0.70 ; h = (0.05 + 0.70) / 2 = 0.375 => 5 + 18.75 = 23.75
      expect(hauteurTerrain(lu, placement, -15, -20)).toBeCloseTo(23.75, 3);
      // Hors du terrain => exactement 0
      expect(hauteurTerrain(lu, placement, -40.01, -20)).toBe(0);
      expect(hauteurTerrain(lu, placement, 60.01, -20)).toBe(0);
      expect(hauteurTerrain(lu, placement, 10, -120.01)).toBe(0);
      expect(hauteurTerrain(lu, placement, 10, 80.01)).toBe(0);
    });
  });

  describe('4. Tuiles LOD et raccords sans fissures (jupes)', () => {
    it('découpe un terrain en tuiles multi-LOD avec jupes couvrant tout écart de bordure', () => {
      const N = 33;
      const vals: number[] = [];
      for (let z = 0; z < N; z++) {
        for (let x = 0; x < N; x++) {
          // Crête aiguë le long de la frontière de tuile x = 16 pour tester un fort écart entre LOD 0 et LOD 2
          const crete = x === 16 ? ((z % 2 === 0) ? 1.0 : 0.2) : 0.3;
          vals.push(crete);
        }
      }
      const png = encoderPngGris(N, N, vals, 16);
      const hterr = lireHterr(convertirTerrain('crete.png', () => png, { largeur: 100, profondeur: 100, hauteur: 40, origine: [0, 0, 0] }).octets, 'crete.hterr');
      const tuiles = construireTuilesTerrain(hterr, { ox: 0, oy: 0, oz: 0, largeur: 100, profondeur: 100, hauteur: 40 });
      // 33×33 avec taille de tuile 16 => 2×2 = 4 tuiles
      expect(tuiles.length).toBe(4);
      for (const tuile of tuiles) {
        expect(tuile.lods.length).toBeGreaterThanOrEqual(2);
        // Chaque niveau LOD possède des sommets de jupe descendant sous la surface (aucune fissure entre LODs voisins)
        const lod0 = tuile.lods[0]!;
        const lodLoin = tuile.lods[tuile.lods.length - 1]!;
        expect(lodLoin.indices.length).toBeLessThan(lod0.indices.length);
        expect(lod0.profondeurJupe).toBeGreaterThan(0);
        // Les sommets de jupe descendent strictement sous la hauteur minimale de la surface de la tuile
        let minSurf = Infinity;
        let minTout = Infinity;
        for (let i = 0; i < lod0.nbSommetsSurface; i++) minSurf = Math.min(minSurf, lod0.positions[i * 3 + 1]!);
        for (let i = 0; i < lod0.positions.length / 3; i++) minTout = Math.min(minTout, lod0.positions[i * 3 + 1]!);
        expect(minTout).toBeLessThan(minSurf);

        // Chaque triangle de jupe doit être orienté vers l'EXTÉRIEUR de la tuile (CCW vu de l'extérieur),
        // afin que le nuanceur de pixels ne retourne jamais la normale sur une face arrière (!devant -> n = -n).
        const nbIdxSurf = (lod0.indices.length - (lod0.positions.length / 3 - lod0.nbSommetsSurface) * 0) > 0 ? lod0.nbIndicesSurface : 0;
        expect(nbIdxSurf).toBeGreaterThan(0);
        expect(nbIdxSurf).toBeLessThan(lod0.indices.length);
        const centreX = tuile.centre[0];
        const centreZ = tuile.centre[2];
        for (let t = nbIdxSurf; t < lod0.indices.length; t += 3) {
          const i0 = lod0.indices[t]! * 3;
          const i1 = lod0.indices[t + 1]! * 3;
          const i2 = lod0.indices[t + 2]! * 3;
          const ax = lod0.positions[i0]!, ay = lod0.positions[i0 + 1]!, az = lod0.positions[i0 + 2]!;
          const bx = lod0.positions[i1]!, by = lod0.positions[i1 + 1]!, bz = lod0.positions[i1 + 2]!;
          const cx = lod0.positions[i2]!, cy = lod0.positions[i2 + 1]!, cz = lod0.positions[i2 + 2]!;
          const e1x = bx - ax, e1y = by - ay, e1z = bz - az;
          const e2x = cx - ax, e2y = cy - ay, e2z = cz - az;
          // Produit vectoriel e1 × e2 = normale géométrique CCW du triangle de jupe
          const nx = e1y * e2z - e1z * e2y;
          const nz = e1x * e2y - e1y * e2x;
          const mx = (ax + bx + cx) / 3 - centreX;
          const mz = (az + bz + cz) / 3 - centreZ;
          // La normale de la jupe doit pointer vers l'extérieur (produit scalaire positif avec le vecteur depuis le centre)
          expect(nx * mx + nz * mz).toBeGreaterThan(0);
        }
      }
    });
  });

  describe('5. Champ de hauteurs dans la physique (niveau 4)', () => {
    it('marque automatiquement le terrain comme corps fixe dans une scène avec physique', () => {
      const src = programme(
        'page "vallee" :',
        '>materiau "herbe" avec couleur "#4d8a3b"',
        '>variable caisse = fiche avec x 0 et y 25 et z 0',
        '>titre "Chute sur terrain"',
        '>scene 3d "vallee" de 800 par 500 avec description "Une caisse tombe sur un terrain" :',
        '>>terrain "vallee.png" a 0, 0, 0 de 100 par 100 metres et hauteur 20 metres avec materiau "herbe"',
        '>>cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10',
      );
      expect(erreursToutes(src)).toEqual([]);
      const ri = compiler(src).application!;
      const scene = ri.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
      expect(scene.physique).toBe(true);
      const terrain = scene.corps.find((n): n is FormeRI => n.type === 'forme' && n.genre === 'terrain')!;
      expect(terrain.physique).toBe('fixe');
    });

    it('n’active pas la physique dans une scène qui n’a qu’un terrain sans corps mobile', () => {
      const src = sceneTerrain(
        ['materiau "herbe" avec couleur "#4d8a3b"'],
        ['terrain "vallee.png" a 0, 0, 0 de 100 par 100 metres et hauteur 20 metres avec materiau "herbe"'],
      );
      const ri = compiler(src).application!;
      const scene = ri.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
      expect(scene.physique).toBeUndefined();
    });

    it('crée un HeightFieldShape Jolt sur web (Wasm), natif (C++) et Windows (C#)', () => {
      expect(PHYSIQUE_JS).toContain('HeightFieldShapeSettings');
      expect(PHYSIQUE_CPP).toContain('HeightFieldShape.h');
      expect(PHYSIQUE_CPP).toContain('HeightFieldShapeSettings');
      expect(PHYSIQUE_CS).toContain('HeightFieldShapeSettings');
    });
  });

  describe('6. KTX2, KHR_texture_basisu et --compresser-textures', () => {
    it('lit et vérifie un en-tête KTX2 (RGBA8, ETC1S, UASTC) et refuse les fichiers invalides', () => {
      const rgbaKtx2 = creerKtx2Rgba8(4, 4, new Uint8Array(4 * 4 * 4).fill(200));
      const eRgba = lireEnteteKtx2(rgbaKtx2);
      expect(eRgba.largeur).toBe(4);
      expect(eRgba.hauteur).toBe(4);
      expect(eRgba.schema).toBe('rgba8');
      expect(dimensionsImage(rgbaKtx2)).toEqual({ largeur: 4, hauteur: 4, format: 'ktx2' });

      const etc1s = creerKtx2FacticeBasisu(16, 8, 'etc1s');
      const eEtc = lireEnteteKtx2(etc1s);
      expect(eEtc.largeur).toBe(16);
      expect(eEtc.hauteur).toBe(8);
      expect(eEtc.schema).toBe('etc1s');

      const uastc = creerKtx2FacticeBasisu(32, 32, 'uastc');
      const eUastc = lireEnteteKtx2(uastc);
      expect(eUastc.largeur).toBe(32);
      expect(eUastc.hauteur).toBe(32);
      expect(eUastc.schema).toBe('uastc');

      expect(() => lireEnteteKtx2(new Uint8Array(16))).toThrow(/KTX2/i);
      const mauvais = new Uint8Array(rgbaKtx2);
      mauvais[0] = 0x00;
      expect(() => lireEnteteKtx2(mauvais)).toThrow(/KTX2/i);
    });

    it('accepte KHR_texture_basisu dans convertirModele tout en refusant KHR_draco_mesh_compression', () => {
      const ktx2 = creerKtx2FacticeBasisu(4, 4, 'etc1s');
      const glbOk = fabriquerGlbAvecBasisu(ktx2);
      const conv = convertirModele('rocher.glb', () => glbOk);
      expect(conv.sommets).toBe(3);
      const longueurJson = new DataView(conv.octets.buffer, conv.octets.byteOffset, conv.octets.byteLength).getUint32(8, true);
      const desc = JSON.parse(new TextDecoder().decode(conv.octets.subarray(12, 12 + longueurJson)));
      expect(desc.images[0].type).toBe('image/ktx2');
      expect(desc.materiaux[0].texture).toBe(0);

      const glbDraco = fabriquerGlbAvecBasisu(ktx2, 'KHR_draco_mesh_compression');
      expect(() => convertirModele('draco.glb', () => glbDraco)).toThrow(/KHR_draco_mesh_compression/);
    });

    it('compresse les textures PNG des matériaux en .ktx2 avec compresserTexturesApplication (--compresser-textures)', () => {
      const src = sceneTerrain(
        ['materiau "roche" avec texture "roche.png" et relief "roche-relief.png" et repetition 4'],
        ['cube a 0, 0, 0 de 2 par 2 par 2 avec materiau "roche"'],
      );
      const ri = compiler(src).application!;
      const pngTest = fabriquerPngBrut({ largeur: 4, hauteur: 4, profondeur: 8, typeCouleur: 2, donnees: new Uint8Array(4 * 4 * 3).fill(140) });
      const medias = new Map([
        ['roche.png', { octets: pngTest.byteLength, genre: 'image' as const, contenu: Buffer.from(pngTest).toString('base64') }],
        ['roche-relief.png', { octets: pngTest.byteLength, genre: 'image' as const, contenu: Buffer.from(pngTest).toString('base64') }],
      ]);
      const notes: string[] = [];
      compresserTexturesApplication(ri, medias, (m) => notes.push(m));
      const scene = ri.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
      const mat = scene.materiaux!.find((m) => m.nom === 'roche')!;
      expect(mat.texture).toBe('roche.png.ktx2');
      expect(mat.relief).toBe('roche-relief.png.ktx2');
      const octetsKtx2 = Buffer.from(medias.get('roche.png.ktx2')!.contenu!, 'base64');
      const entete = lireEnteteKtx2(octetsKtx2);
      expect(entete.largeur).toBe(4);
      expect(entete.hauteur).toBe(4);
    });
  });

  describe('7. Nuanceurs unifiés et code produit sur les 4 cibles + garde-fous', () => {
    it('traduit MATERIAU_RICHE (relief tangent + pente > 35°) en WGSL, GLSL, MSL et HLSL', () => {
      const m = (nuanceurs as Record<string, unknown>).MATERIAU_RICHE as string;
      expect(typeof m).toBe('string');
      for (const langue of ['wgsl', 'glsl', 'msl', 'hlsl'] as const) {
        const traduit = nuanceurs.traduireNuanceur(m, langue);
        expect(traduit).toContain('appliquerReliefHumalis');
        expect(traduit).toContain('facteurPenteHumalis');
        expect(traduit).toContain('0.819152'); // cos(35°)
      }
      expect(nuanceurs.GLSL_PIXELS).toContain('appliquerReliefHumalis');
      expect(nuanceurs.GLSL_PIXELS).toContain('facteurPenteHumalis');
    });

    it('produit du code valide sur les 4 plateformes avec garde-fous stricts', () => {
      const src = programme(
        'page "vallee" :',
        '>materiau "herbe" avec texture "herbe.ktx2" et repetition 16',
        '>materiau "roche" avec texture "roche.ktx2" et relief "roche-relief.ktx2" et rugosite "roche-rugosite.ktx2" et repetition 12',
        '>variable caisse = fiche avec x 0 et y 25 et z 0',
        '>variable alt = 0',
        '>titre "Vallée"',
        '>scene 3d "vallee" de 800 par 500 avec description "Vallée montagneuse" :',
        '>>lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres',
        '>>terrain "vallee.png" a 0, 0, 0 de 200 par 200 metres et hauteur 40 metres avec materiau "herbe" et materiau de pente "roche"',
        '>>cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10',
        '>a chaque image :',
        '>>changer alt par hauteur du terrain "vallee.png" a caisse.x, caisse.z',
      );
      expect(erreursToutes(src)).toEqual([]);
      const ri = compiler(src).application!;
      const png = encoderPngGris(8, 8, Array.from({ length: 64 }, (_, i) => (i % 8) / 7), 8);
      const ktx2 = creerKtx2Rgba8(4, 4, new Uint8Array(4 * 4 * 4).fill(180));
      const terrains = chargerTerrains3d(ri, () => png);
      expect(terrains.erreurs).toEqual([]);
      const medias = new Map(terrains.medias);
      for (const nom of ['herbe.ktx2', 'roche.ktx2', 'roche-relief.ktx2', 'roche-rugosite.ktx2']) {
        medias.set(nom, { octets: ktx2.byteLength, genre: 'image', largeur: 4, hauteur: 4, contenu: Buffer.from(ktx2).toString('base64') });
      }

      // 1. Web (moteur)
      expect(JEUX3D_JS).not.toMatch(/§[A-Z0-9_]+§/);
      const web = genererProjetMoteur(ri, { nom: 'vallee', source: 'vallee.humalis', medias });
      const jeux3dWeb = web.get('src/humalis/jeux3d.js')!;
      expect(jeux3dWeb).toContain('lireHterr');
      expect(jeux3dWeb).toContain('jeuHauteurTerrain');
      expect(web.has('public/terrains/vallee.png.hterr')).toBe(true);
      expect(web.has('src/humalis/textures-ktx2.js')).toBe(true);
      const texWeb = web.get('src/humalis/textures-ktx2.js')!;
      expect(texWeb).toContain('WEBGL_compressed_texture_astc');
      expect(texWeb).toContain('EXT_texture_compression_bptc');
      expect(texWeb).toContain('WEBGL_compressed_texture_etc');
      expect(texWeb).toContain('WEBGL_compressed_texture_s3tc');
      expect(() => new Function(jeux3dWeb.replace(/^import .*$/gm, '').replace(/^export /gm, ''))).not.toThrow();

      // 2. Apple (Swift + Metal)
      const apple = genererProjetApple(ri, { nom: 'vallee', source: 'vallee.humalis', medias });
      expect(apple.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const jeux3dSwift = [...apple.fichiers.entries()].find(([k]) => k.endsWith('/Humalis/Jeux3D.swift'))![1];
      expect(jeux3dSwift).toContain('Terrain3dHumalis');
      expect(jeux3dSwift).toContain('hauteurTerrain');
      expect(jeux3dSwift).toContain('astc_4x4');
      expect(jeux3dSwift).toContain('bc7_rgbaUnorm');
      expect(delimiteursEquilibres(jeux3dSwift)).toBe(true);
      // Garde-fou Swift : aucun littéral flottant avec suffixe « f » hors chaînes/commentaires (leçon 5A/5B).
      const swiftSansChaines = sansChainesEtCommentaires(jeux3dSwift);
      expect(swiftSansChaines).not.toMatch(/\b\d+\.\d+f\b/);

      // 3. Android (Kotlin + OpenGL ES 3.0)
      const android = genererProjetAndroid(ri, { nom: 'vallee', source: 'vallee.humalis', medias });
      expect(android.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const jeux3dKt = [...android.fichiers.entries()].find(([k]) => k.endsWith('/Jeux3D.kt'))![1];
      expect(jeux3dKt).toContain('Terrain3dHumalis');
      expect(jeux3dKt).toContain('hauteurTerrain');
      expect(jeux3dKt).toContain('glCompressedTexImage2D');
      expect(delimiteursEquilibres(jeux3dKt)).toBe(true);
      // Garde-fou Kotlin : aucun entier littéral dans Math.pow(...)
      const ktSansChaines = sansChainesEtCommentaires(jeux3dKt);
      expect(ktSansChaines).not.toMatch(/Math\.pow\(\s*\d+\s*,|Math\.pow\([^,]+,\s*\d+\s*\)/);

      // 4. Windows (C# + Direct3D 11)
      const win = genererProjetWindows(ri, { nom: 'vallee', source: 'vallee.humalis', medias });
      expect(win.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const jeux3dCs = win.fichiers.get('Humalis/Jeux3D.cs')!;
      expect(jeux3dCs).toContain('Terrain3dHumalis');
      expect(jeux3dCs).toContain('HauteurTerrain');
      expect(jeux3dCs).toContain('BC7_UNorm');
      expect(delimiteursEquilibres(jeux3dCs)).toBe(true);
    });

    it('n’embarque pas le transcodeur KTX2 sur une scène sans textures .ktx2', () => {
      const src = sceneTerrain(
        ['materiau "herbe" avec couleur "#4d8a3b"'],
        ['cube a 0, 0, 0 de 1 par 1 par 1 avec materiau "herbe"'],
      );
      const ri = compiler(src).application!;
      const web = genererProjetMoteur(ri, { nom: 'simple', source: 'simple.humalis' });
      expect(web.has('src/humalis/textures-ktx2.js')).toBe(false);
    });

    it('active mipmaps, filtrage trilinéaire/anisotrope, niveaux .ktx2 et backface culling terrain sur les 4 cibles', () => {
      const src = programme(
        'page "vallee" :',
        '>materiau "herbe" avec texture "herbe.ktx2" et repetition 14',
        '>titre "Vallée"',
        '>scene 3d "vallee" de 800 par 500 avec description "Vallée" :',
        '>>terrain "vallee.png" a 0, 0, 0 de 160 par 160 metres et hauteur 36 metres avec materiau "herbe"',
      );
      const ri = compiler(src).application!;
      const png = encoderPngGris(8, 8, Array.from({ length: 64 }, (_, i) => (i % 8) / 7), 8);
      const ktx2 = creerKtx2Rgba8(4, 4, new Uint8Array(64).fill(180));
      const terrains = chargerTerrains3d(ri, () => png);
      const medias = new Map(terrains.medias);
      medias.set('herbe.ktx2', { octets: ktx2.byteLength, genre: 'image', largeur: 4, hauteur: 4, contenu: Buffer.from(ktx2).toString('base64') });

      // Compression CLI : basisu -mipmap et toktx --genmipmap
      const srcComp = readFileSync('src/ri/compression-textures.ts', 'utf8');
      expect(srcComp).toContain("'-mipmap'");
      expect(srcComp).toContain("'--genmipmap'");

      // Transcodeur C++ : gère plusieurs niveaux mip
      const srcNatif = readFileSync('src/cibles/commun/textures-natif.ts', 'utf8');
      expect(srcNatif).toContain('get_levels()');
      expect(srcNatif).toContain('taillesNiveaux');

      // 1. Web (WebGL 2) : anisotropie, niveaux mip KTX2, culling terrain
      const web = genererProjetMoteur(ri, { nom: 'vallee', source: 'vallee.humalis', medias });
      const jeux3dWeb = web.get('src/humalis/jeux3d.js')!;
      const texWeb = web.get('src/humalis/textures-ktx2.js')!;
      expect(jeux3dWeb).toContain('EXT_texture_filter_anisotropic');
      expect(jeux3dWeb).toContain('gl.CULL_FACE');
      expect(texWeb).toContain('getLevels()');
      expect(texWeb).toContain('LINEAR_MIPMAP_LINEAR');
      expect(texWeb).toContain('EXT_texture_filter_anisotropic');

      // 2. Apple (Metal) : maxAnisotropy, mipmaps RGBA8 via blit, niveaux mip KTX2, culling terrain
      const apple = genererProjetApple(ri, { nom: 'vallee', source: 'vallee.humalis', medias });
      const jeux3dSwift = [...apple.fichiers.entries()].find(([k]) => k.endsWith('/Humalis/Jeux3D.swift'))![1];
      expect(jeux3dSwift).toContain('maxAnisotropy');
      expect(jeux3dSwift).toContain('generateMipmaps(for:');
      expect(jeux3dSwift).toContain('mipmapLevelCount');
      expect(jeux3dSwift).toContain('setCullMode(.back)');
      expect(sansChainesEtCommentaires(jeux3dSwift)).not.toMatch(/\b\d+\.\d+f\b/);

      // 3. Android (OpenGL ES 3.0) : anisotropie, niveaux mip KTX2, culling terrain, lecteur .hterr JSON
      const android = genererProjetAndroid(ri, { nom: 'vallee', source: 'vallee.humalis', medias });
      const jeux3dKt = [...android.fichiers.entries()].find(([k]) => k.endsWith('/Jeux3D.kt'))![1];
      expect(jeux3dKt).toContain('GL_EXT_texture_filter_anisotropic');
      expect(jeux3dKt).toContain('GL_TEXTURE_MAX_LEVEL');
      expect(jeux3dKt).toContain('GL_CULL_FACE');
      expect(jeux3dKt).toContain('JSONObject');
      expect(sansChainesEtCommentaires(jeux3dKt)).not.toMatch(/Math\.pow\(\s*\d+\s*,|Math\.pow\([^,]+,\s*\d+\s*\)/);

      // 4. Windows (Direct3D 11) : Filter.Anisotropic, GenerateMips, niveaux mip KTX2, CullMode.Back, lecteur .hterr JSON
      const win = genererProjetWindows(ri, { nom: 'vallee', source: 'vallee.humalis', medias });
      const jeux3dCs = win.fichiers.get('Humalis/Jeux3D.cs')!;
      expect(jeux3dCs).toContain('Filter.Anisotropic');
      expect(jeux3dCs).toContain('GenerateMips');
      expect(jeux3dCs).toContain('CullMode.Back');
      expect(jeux3dCs).toContain('JsonDocument.Parse');
    });
  });

  describe('8. Exemple exemples/jeux/terrain/', () => {
    it('existe et compile sur les 4 cibles sans erreur', () => {
      const chemin = 'exemples/jeux/terrain/terrain.humalis';
      expect(existsSync(chemin)).toBe(true);
      expect(existsSync('exemples/jeux/terrain/vallee.png')).toBe(true);
      const source = readFileSync(chemin, 'utf8');
      const res = compiler(source);
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const ri = res.application!;
      const terrains = chargerTerrains3d(ri, (c) => {
        const p = `exemples/jeux/terrain/${c}`;
        return existsSync(p) ? readFileSync(p) : undefined;
      });
      expect(terrains.erreurs).toEqual([]);
      const medias = new Map(terrains.medias);
      for (const f of ['herbe.png', 'roche.png', 'roche-relief.png', 'roche-rugosite.png']) {
        const p = `exemples/jeux/terrain/${f}`;
        if (existsSync(p)) {
          const octets = readFileSync(p);
          medias.set(f, { octets: octets.byteLength, genre: 'image', contenu: octets.toString('base64') });
        }
      }
      expect(genererProjetMoteur(ri, { nom: 'terrain', source: 'terrain.humalis', medias }).size).toBeGreaterThan(0);
      expect(genererProjetApple(ri, { nom: 'terrain', source: 'terrain.humalis', medias }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(genererProjetAndroid(ri, { nom: 'terrain', source: 'terrain.humalis', medias }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(genererProjetWindows(ri, { nom: 'terrain', source: 'terrain.humalis', medias }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    });
  });
});

/** Les fonctions « …Humalis » d'un nuanceur : chaque appel a autant d'arguments que la définition a de paramètres. */
function appelsMalFormes(code: string): string[] {
  // Dans le C#, le Swift ou le Kotlin produits, le nuanceur est une chaîne : ses retours à la ligne s'écrivent « \\n ».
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
  const contenuDesParentheses = (texte: string, debut: number): string => {
    let profondeur = 0;
    for (let i = debut; i < texte.length; i++) {
      if (texte[i] === '(') profondeur++;
      else if (texte[i] === ')' && --profondeur === 0) return texte.slice(debut + 1, i);
    }
    return '';
  };
  const definitions = new Map<string, number>();
  for (const m of code.matchAll(/\b(?:float[234]?(?:x[234])?|half[234]?|vec[234]|vec[234]f|f32|void|bool)\s+(\w+Humalis)\s*\(/g)) {
    definitions.set(m[1]!, nombreDArguments(contenuDesParentheses(code, m.index! + m[0].length - 1)));
  }
  const fautes: string[] = [];
  for (const m of code.matchAll(/(?<![\w.])(\w+Humalis)\s*\(/g)) {
    const attendu = definitions.get(m[1]!);
    if (attendu === undefined) continue;
    const avant = code.slice(Math.max(0, m.index! - 12), m.index!);
    if (/(?:float[234]?(?:x[234])?|half[234]?|vec[234]f?|f32|void|bool)\s+$/.test(avant)) continue;
    const recu = nombreDArguments(contenuDesParentheses(code, m.index! + m[0].length - 1));
    if (recu !== attendu) fautes.push(`${m[1]} : ${recu} arguments au lieu de ${attendu}`);
  }
  return fautes;
}

describe('9. Les nuanceurs produits appellent leurs fonctions communes avec le bon nombre d’arguments', () => {
  it('sur Windows (HLSL), Apple (MSL), Android et le web (GLSL), pour le terrain et ses matériaux riches', () => {
    const source = readFileSync('exemples/jeux/terrain/terrain.humalis', 'utf8');
    const ri = compiler(source).application!;
    const terrains = chargerTerrains3d(ri, (c) => (existsSync(`exemples/jeux/terrain/${c}`) ? readFileSync(`exemples/jeux/terrain/${c}`) : undefined));
    const medias = new Map(terrains.medias);
    const tout = (fichiers: Map<string, string>) => [...fichiers.values()].filter((t) => typeof t === 'string').join('\n');
    const codes: Record<string, string> = {
      windows: tout(genererProjetWindows(ri, { nom: 'terrain', source: 'terrain.humalis', medias }).fichiers),
      apple: tout(genererProjetApple(ri, { nom: 'terrain', source: 'terrain.humalis', medias }).fichiers),
      android: tout(genererProjetAndroid(ri, { nom: 'terrain', source: 'terrain.humalis', medias }).fichiers),
      web: JEUX3D_JS,
    };
    // Les ombres en cascades (un tableau de textures comparé) ne se compilent pas en ps_4_0 : le profil suit la carte.
    expect(codes.windows).toContain('var profil = appareil!.FeatureLevel >= FeatureLevel.Level_11_0 ? "5_0"');
    expect(codes.windows).not.toMatch(/"[vp]s_4_0"/);
    for (const [cible, code] of Object.entries(codes)) {
      expect(code, cible).toMatch(/appliquerReliefHumalis/);
      expect(appelsMalFormes(code), cible).toEqual([]);
    }
  });

  it('et pour la forêt instanciée de 5D', () => {
    const source = readFileSync('exemples/jeux/foret/foret.humalis', 'utf8');
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const ri = res.application!;
    const lire = (c: string) => (existsSync(`exemples/jeux/foret/${c}`) ? readFileSync(`exemples/jeux/foret/${c}`) : undefined);
    const medias = new Map(chargerTerrains3d(ri, lire).medias);
    const tout = (fichiers: Map<string, string>) => [...fichiers.values()].filter((t) => typeof t === 'string').join('\n');
    const codes: Record<string, string> = {
      windows: tout(genererProjetWindows(ri, { nom: 'foret', source: 'foret.humalis', medias }).fichiers),
      apple: tout(genererProjetApple(ri, { nom: 'foret', source: 'foret.humalis', medias }).fichiers),
      android: tout(genererProjetAndroid(ri, { nom: 'foret', source: 'foret.humalis', medias }).fichiers),
    };
    for (const [cible, code] of Object.entries(codes)) expect(appelsMalFormes(code), cible).toEqual([]);
  });
});
