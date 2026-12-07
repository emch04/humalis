// L'étape 5B des jeux, les squelettes sur la carte graphique et les animations mélangées (phrase 49) :
// - `modele "voyageur.glb" a … avec animation allure en fondu de 0,25 seconde`
// - `modele "voyageur.glb" a … avec melange de "marcher" et "courir" par facteur`
// - `modele "voyageur.glb" a … avec animation "saluer" sans boucle et vitesse 1,2`
// Inclut aussi les contrôles de validité du code produit des 4 plateformes (leçon de l'étape 5A).
import { describe, it, expect } from 'vitest';
import { sinus, cosinus, tangente, arcCosinus, arcTangente2, puissance } from '../src/cibles/commun/maths-exactes.js';
import { existsSync, readFileSync } from 'node:fs';
import { programme, erreurs } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import * as nuanceurs from '../src/cibles/commun/nuanceurs.js';
import { convertirModele, chargerModeles3d } from '../src/ri/modeles.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';

const scene3d = (...lignes: string[]) =>
  programme(
    'page "vallee" :',
    '>variable allure = "marcher"',
    '>variable facteur = 0,5',
    '>variable duree_fondu = 0,25',
    '>variable cadence = 1,2',
    '>titre "Vallée"',
    '>scene 3d "vallee" de 800 par 500 avec description "Un voyageur animé dans la vallée" :',
    ...lignes.map((l) => `>>${l}`),
  );

const erreursToutes = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

/** Retire les chaînes de caractères et commentaires d'un code source (Swift, Kotlin, C#) pour inspecter les littéraux de code. */
function sansChainesEtCommentaires(code: string): string {
  let resultat = '';
  let i = 0;
  while (i < code.length) {
    const c = code[i]!;
    const suivant = code[i + 1] ?? '';
    // Commentaire ligne
    if (c === '/' && suivant === '/') {
      while (i < code.length && code[i] !== '\n') i++;
      continue;
    }
    // Commentaire bloc
    if (c === '/' && suivant === '*') {
      i += 2;
      while (i < code.length && !(code[i] === '*' && code[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    // Chaîne multiligne """..."""
    if (c === '"' && suivant === '"' && code[i + 2] === '"') {
      i += 3;
      resultat += '""';
      while (i < code.length && !(code[i] === '"' && code[i + 1] === '"' && code[i + 2] === '"')) i++;
      i += 3;
      continue;
    }
    // Chaîne verbatim C# @"..." ("" échappe ")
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
    // Chaîne simple "..."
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
    // Littéral caractère '...' (Kotlin / C#)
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

/** Vérifie l'équilibre des accolades, parenthèses et crochets hors chaînes/commentaires. */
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

/**
 * Fabrique un petit fichier glTF 2.0 binaire (.glb) en mémoire avec un squelette à `nbOs` os
 * (2 os par défaut : os 0 racine à (0,0,0), os 1 enfant à (0,1,0) avec inverseBindMatrix (-0,-1,0))
 * et 4 animations : "repos" (0°), "marcher" (+90° autour de Z), "courir" (+90° autour de Z + translation X=2),
 * et "saluer" (rampe linéaire 0° -> 90° autour de Z sur 1 seconde).
 */
export function fabriquerGlbSquelette(nbOs = 2): Uint8Array {
  const morceaux: Uint8Array[] = [];
  let tailleBin = 0;
  const bufferViews: Record<string, unknown>[] = [];
  const accessors: Record<string, unknown>[] = [];

  const ajouterAcc = (donnees: Float32Array | Uint16Array | Uint8Array, type: string, componentType: number, min?: number[], max?: number[]) => {
    const octets = new Uint8Array(donnees.buffer, donnees.byteOffset, donnees.byteLength);
    const debut = tailleBin;
    morceaux.push(octets);
    tailleBin += octets.byteLength;
    const bourrage = (4 - (tailleBin % 4)) % 4;
    if (bourrage) {
      morceaux.push(new Uint8Array(bourrage));
      tailleBin += bourrage;
    }
    const bvIndex = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: debut, byteLength: octets.byteLength });
    const nbComposantes = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[type]!;
    const accIndex = accessors.length;
    accessors.push({
      bufferView: bvIndex,
      componentType,
      count: donnees.length / nbComposantes,
      type,
      ...(min ? { min } : {}),
      ...(max ? { max } : {}),
    });
    return accIndex;
  };

  // Un triangle attaché entièrement à l'os 1 (ou os 0 si 1 seul os), sommet principal à (0, 2, 0).
  const osCible = Math.min(1, nbOs - 1);
  const accPos = ajouterAcc(new Float32Array([0, 2, 0, -0.2, 1, 0, 0.2, 1, 0]), 'VEC3', 5126, [-0.2, 1, 0], [0.2, 2, 0]);
  const accNorm = ajouterAcc(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 'VEC3', 5126);
  const accUv = ajouterAcc(new Float32Array([0.5, 1, 0, 0, 1, 0]), 'VEC2', 5126);
  const accIdx = ajouterAcc(new Uint16Array([0, 1, 2]), 'SCALAR', 5123);
  const accJoints = ajouterAcc(new Uint8Array([osCible, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'VEC4', 5121);
  const accWeights = ajouterAcc(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 'VEC4', 5126);

  // Inverse bind matrices (par colonnes) : os 0 identité, os 1 translate (0, -1, 0), autres identité.
  const ibm = new Float32Array(nbOs * 16);
  for (let k = 0; k < nbOs; k++) {
    ibm[k * 16 + 0] = 1;
    ibm[k * 16 + 5] = 1;
    ibm[k * 16 + 10] = 1;
    ibm[k * 16 + 15] = 1;
    if (k === 1) ibm[k * 16 + 13] = -1;
  }
  const accIbm = ajouterAcc(ibm, 'MAT4', 5126);

  // Temps des animations : 0s -> 1s
  const accT = ajouterAcc(new Float32Array([0, 1]), 'SCALAR', 5126, [0], [1]);
  const s45 = Math.sin(Math.PI / 4);
  const c45 = Math.cos(Math.PI / 4);
  const accQRepos = ajouterAcc(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1]), 'VEC4', 5126);
  const accQ90 = ajouterAcc(new Float32Array([0, 0, s45, c45, 0, 0, s45, c45]), 'VEC4', 5126);
  const accQSaluer = ajouterAcc(new Float32Array([0, 0, 0, 1, 0, 0, s45, c45]), 'VEC4', 5126);
  const accTMarcher = ajouterAcc(new Float32Array([0, 1, 0, 0, 1, 0]), 'VEC3', 5126);
  const accTCourir = ajouterAcc(new Float32Array([2, 1, 0, 2, 1, 0]), 'VEC3', 5126);

  // Nœuds : 0..nbOs-1 = os (os 0 -> os 1 -> ...), dernier nœud = maillage avec peau 0.
  const nodes: Record<string, unknown>[] = [];
  for (let k = 0; k < nbOs; k++) {
    nodes.push({
      name: `os_${k}`,
      translation: k === 1 ? [0, 1, 0] : [0, 0, 0],
      rotation: [0, 0, 0, 1],
      scale: [1, 1, 1],
      ...(k + 1 < nbOs ? { children: [k + 1] } : {}),
    });
  }
  const noeudMaillage = nodes.length;
  nodes.push({ name: 'corps', mesh: 0, skin: 0 });

  const json = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0, noeudMaillage] }],
    nodes,
    meshes: [
      {
        primitives: [
          {
            attributes: { POSITION: accPos, NORMAL: accNorm, TEXCOORD_0: accUv, JOINTS_0: accJoints, WEIGHTS_0: accWeights },
            indices: accIdx,
          },
        ],
      },
    ],
    skins: [{ joints: Array.from({ length: nbOs }, (_, k) => k), inverseBindMatrices: accIbm }],
    animations: [
      {
        name: 'repos',
        samplers: [{ input: accT, output: accQRepos, interpolation: 'LINEAR' }],
        channels: [{ sampler: 0, target: { node: osCible, path: 'rotation' } }],
      },
      {
        name: 'marcher',
        samplers: [
          { input: accT, output: accQ90, interpolation: 'LINEAR' },
          { input: accT, output: accTMarcher, interpolation: 'LINEAR' },
        ],
        channels: [
          { sampler: 0, target: { node: osCible, path: 'rotation' } },
          { sampler: 1, target: { node: osCible, path: 'translation' } },
        ],
      },
      {
        name: 'courir',
        samplers: [
          { input: accT, output: accQ90, interpolation: 'LINEAR' },
          { input: accT, output: accTCourir, interpolation: 'LINEAR' },
        ],
        channels: [
          { sampler: 0, target: { node: osCible, path: 'rotation' } },
          { sampler: 1, target: { node: osCible, path: 'translation' } },
        ],
      },
      {
        name: 'saluer',
        samplers: [{ input: accT, output: accQSaluer, interpolation: 'LINEAR' }],
        channels: [{ sampler: 0, target: { node: osCible, path: 'rotation' } }],
      },
    ],
    buffers: [{ byteLength: tailleBin }],
    bufferViews,
    accessors,
  };

  let jsonTxt = JSON.stringify(json);
  while (Buffer.byteLength(jsonTxt) % 4) jsonTxt += ' ';
  const jsonBytes = new TextEncoder().encode(jsonTxt);
  const binBytes = new Uint8Array(tailleBin);
  let offset = 0;
  for (const m of morceaux) {
    binBytes.set(m, offset);
    offset += m.byteLength;
  }

  const total = 12 + 8 + jsonBytes.byteLength + 8 + binBytes.byteLength;
  const glb = new Uint8Array(total);
  const v = new DataView(glb.buffer);
  v.setUint32(0, 0x46546c67, true); // glTF
  v.setUint32(4, 2, true);
  v.setUint32(8, total, true);
  v.setUint32(12, jsonBytes.byteLength, true);
  v.setUint32(16, 0x4e4f534a, true); // JSON
  glb.set(jsonBytes, 20);
  const binHeader = 20 + jsonBytes.byteLength;
  v.setUint32(binHeader, binBytes.byteLength, true);
  v.setUint32(binHeader + 4, 0x004e4942, true); // BIN
  glb.set(binBytes, binHeader + 8);
  return glb;
}

describe('jeux, étape 5B — lecture et analyse de la phrase 49', () => {
  it('accepte les trois formes exactes de la phrase 49 et leurs variantes valides', () => {
    expect(
      erreurs(
        scene3d(
          'modele "voyageur.glb" a 0, 0, 0 avec animation allure en fondu de 0,25 seconde',
          'modele "voyageur.glb" a 2, 0, 0 avec melange de "marcher" et "courir" par facteur',
          'modele "voyageur.glb" a -2, 0, 0 avec animation "saluer" sans boucle et vitesse 1,2',
        ),
      ),
    ).toEqual([]);

    expect(
      erreurs(
        scene3d(
          'modele "voyageur.glb" a 0, 0, 0 avec rotation 0, 90, 0 degres et animation allure en fondu de 250 millisecondes sans boucle et vitesse cadence sans ombre',
          'modele "voyageur.glb" a 3, 0, 0 avec melange de "marcher" et "courir" par 0,5 et vitesse 1,5',
          'modele "voyageur.glb" a -3, 0, 0 avec animation "marcher" en fondu de duree_fondu secondes',
        ),
      ),
    ).toEqual([]);
  });

  it('refuse un facteur hors de 0 à 1, une durée de fondu négative, et une vitesse nulle ou négative', () => {
    expect(erreurs(scene3d('modele "voyageur.glb" a 0, 0, 0 avec melange de "marcher" et "courir" par 1,5'))[0]).toContain('va de 0 à 1');
    expect(erreurs(scene3d('modele "voyageur.glb" a 0, 0, 0 avec melange de "marcher" et "courir" par -0,2'))[0]).toContain('va de 0 à 1');
    expect(erreurs(scene3d('modele "voyageur.glb" a 0, 0, 0 avec melange de "marcher" et "courir" par "vite"'))[0]).toContain('est un nombre');

    expect(erreurs(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation allure en fondu de -0,25 seconde'))[0]).toContain('positive ou nulle');
    expect(erreurs(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation allure en fondu de "long" secondes'))[0]).toContain('est un nombre');

    expect(erreurs(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation "saluer" sans boucle et vitesse 0'))[0]).toContain('plus grande que 0');
    expect(erreurs(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation "saluer" sans boucle et vitesse -1,2'))[0]).toContain('plus grande que 0');
    expect(erreurs(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation "saluer" et vitesse "rapide"'))[0]).toContain('est un nombre');
  });

  it('refuse les formes mal écrites de fondu, mélange et combinaisons contradictoires', () => {
    expect(erreursToutes(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation allure en fondu 0,25 seconde'))[0]).toContain('de');
    expect(erreursToutes(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation allure en fondu de 0,25'))[0]).toContain('seconde');
    expect(erreursToutes(scene3d('modele "voyageur.glb" a 0, 0, 0 avec melange "marcher" et "courir" par 0,5'))[0]).toContain('de');
    expect(erreursToutes(scene3d('modele "voyageur.glb" a 0, 0, 0 avec melange de "marcher" par 0,5'))[0]).toContain('et');
    expect(erreursToutes(scene3d('modele "voyageur.glb" a 0, 0, 0 avec melange de "marcher" et "courir"'))[0]).toContain('par');
    expect(erreursToutes(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation "marcher" et melange de "marcher" et "courir" par 0,5'))[0]).toContain('pas les deux');
  });

  it('vérifie les noms d’animation écrits en toutes lettres (animation et mélange) et la limite de 128 os à la compilation', () => {
    const glb = fabriquerGlbSquelette(2);
    const appOk = compiler(
      scene3d(
        'modele "voyageur.glb" a 0, 0, 0 avec melange de "marcher" et "courir" par 0,5',
        'modele "voyageur.glb" a 2, 0, 0 avec animation "saluer" sans boucle et vitesse 1,2',
      ),
    ).application!;
    expect(chargerModeles3d(appOk, () => glb).erreurs).toEqual([]);

    const appKo1 = compiler(scene3d('modele "voyageur.glb" a 0, 0, 0 avec melange de "voler" et "courir" par 0,5')).application!;
    expect(chargerModeles3d(appKo1, () => glb).erreurs[0]?.message).toContain('voler');

    const appKo2 = compiler(scene3d('modele "voyageur.glb" a 0, 0, 0 avec melange de "marcher" et "nager" par 0,5')).application!;
    expect(chargerModeles3d(appKo2, () => glb).erreurs[0]?.message).toContain('nager');

    // Peau à 128 os acceptée, 129 os refusée
    expect(() => convertirModele('ok128.glb', () => fabriquerGlbSquelette(128))).not.toThrow();
    expect(() => convertirModele('trop129.glb', () => fabriquerGlbSquelette(129))).toThrow('128');
  });
});

describe('jeux, étape 5B — la représentation intermédiaire', () => {
  it('porte fonduAnimation, melangeAnimation, sansBoucle et vitesseAnimation dans la RI', () => {
    const app = compiler(
      scene3d(
        'modele "voyageur.glb" a 0, 0, 0 avec animation allure en fondu de 0,25 seconde',
        'modele "voyageur.glb" a 2, 0, 0 avec melange de "marcher" et "courir" par facteur',
        'modele "voyageur.glb" a -2, 0, 0 avec animation "saluer" sans boucle et vitesse 1,2',
      ),
    ).application!;
    const scene = app.ecrans[0]!.vue.find((n) => n.type === 'scene') as SceneRI;
    const modeles = scene.corps.filter((n): n is FormeRI => n.type === 'forme' && n.genre === 'modele');
    expect(modeles).toHaveLength(3);
    expect(modeles[0]!.fonduAnimation).toEqual({ type: 'nombre', valeur: 0.25 });
    expect(modeles[0]!.sansBoucle).toBeUndefined();
    expect(modeles[1]!.melangeAnimation).toBeDefined();
    expect(modeles[1]!.melangeAnimation!.premiere).toEqual({ type: 'texte', parties: [{ texte: 'marcher' }] });
    expect(modeles[1]!.melangeAnimation!.seconde).toEqual({ type: 'texte', parties: [{ texte: 'courir' }] });
    expect(modeles[2]!.sansBoucle).toBe(true);
    expect(modeles[2]!.vitesseAnimation).toEqual({ type: 'nombre', valeur: 1.2 });
  });
});

describe('jeux, étape 5B — les nuanceurs de peau unifiés', () => {
  it('écrit le calcul de peau UNE fois dans nuanceurs.ts (≤ 128 os, UBO 8 Ko ≤ 16 Ko) et le traduit en GLSL, MSL, HLSL', () => {
    expect((nuanceurs as Record<string, unknown>).OS_MAX).toBe(128);
    expect(128 * 64).toBeLessThanOrEqual(16384);
    const sourcePeau = (nuanceurs as Record<string, unknown>).PEAU as string;
    expect(typeof sourcePeau).toBe('string');

    const glsl = nuanceurs.traduireNuanceur(sourcePeau, 'glsl');
    expect(glsl).toContain('mat4 matricePeauHumalis(');
    expect(glsl).toContain('vec3 deformerPositionHumalis(');
    expect(glsl).toContain('vec3 deformerNormaleHumalis(');
    expect(glsl).not.toMatch(/\b(fn|let|vec4f|mat4x4f|f32)\b/);
    expect(glsl).not.toMatch(/\b\d+\.\d+f\b/);

    const msl = nuanceurs.traduireNuanceur(sourcePeau, 'msl');
    expect(msl).toContain('float4x4 matricePeauHumalis(');
    expect(msl).toContain('float3 deformerPositionHumalis(');
    expect(msl).not.toMatch(/\b\d+\.\d+(?!f)\b/);

    const hlsl = nuanceurs.traduireNuanceur(sourcePeau, 'hlsl');
    expect(hlsl).toContain('float4x4 matricePeauHumalis(');
    expect(hlsl).toContain('mul(');
    expect(hlsl).not.toContain('mix(');

    const glslSommetsPeau = (nuanceurs as Record<string, unknown>).GLSL_SOMMETS_PEAU as string;
    const glslOmbrePeau = (nuanceurs as Record<string, unknown>).GLSL_OMBRE_SOMMETS_PEAU as string;
    expect(glslSommetsPeau).toContain('layout(std140) uniform OsHumalis');
    expect(glslSommetsPeau).toContain('mat4 uOs[128]');
    expect(glslSommetsPeau).toContain('aArticulations');
    expect(glslSommetsPeau).toContain('aPoids');
    expect(glslSommetsPeau).toContain('matricePeauHumalis');
    expect(glslOmbrePeau).toContain('layout(std140) uniform OsHumalis');
    expect(glslOmbrePeau).toContain('deformerPositionHumalis');
  });
});

describe('jeux, étape 5B — calculs numériques : mélange de poses, fondu, sans boucle, vitesse et matrices d’os', () => {
  it('calcule exactement le mélange (quaternions + translations), le fondu, sans boucle, vitesse et matrices d’os', () => {
    const sourceMoteur = JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, '');
    const interne = new Function(
      'effet', 'nettoyer', 'signalerErreur', 'tic', 'definirEcouteur',
      'sinusExactHumalis', 'cosinusExactHumalis', 'tangenteExactHumalis', 'arcCosinusExactHumalis', 'atan2ExactHumalis', 'puissanceExacteHumalis',
      `${sourceMoteur}; return { lireHmod, echantillonnerPose, melangerPoses, matricesMondes, matricesOs, evaluerModele };`,
    )(() => {}, () => {}, (err: Error) => { throw err; }, { v: 0 }, () => {}, sinus, cosinus, tangente, arcCosinus, arcTangente2, puissance);

    const hmod = convertirModele('voyageur.glb', () => fabriquerGlbSquelette(2)).octets;
    const modele = interne.lireHmod(hmod.buffer.slice(hmod.byteOffset, hmod.byteOffset + hmod.byteLength), 'voyageur.hmod');

    // 1. Mélange de "repos" (0°) et "marcher" (90° autour de Z) par 0, 0.5, 1 :
    const pRepos = interne.echantillonnerPose(modele, 'repos', 0, true);
    const pMarcher = interne.echantillonnerPose(modele, 'marcher', 0, true);
    const pCourir = interne.echantillonnerPose(modele, 'courir', 0, true);

    const mix0 = interne.melangerPoses(pRepos, pMarcher, 0);
    expect(mix0[1].r[2]).toBeCloseTo(0, 4);
    expect(mix0[1].r[3]).toBeCloseTo(1, 4);

    const mix50 = interne.melangerPoses(pRepos, pMarcher, 0.5);
    // Demi-rotation de 90° = 45° -> qz = sin(22.5°), qw = cos(22.5°)
    expect(mix50[1].r[2]).toBeCloseTo(Math.sin(Math.PI / 8), 4);
    expect(mix50[1].r[3]).toBeCloseTo(Math.cos(Math.PI / 8), 4);

    const mix100 = interne.melangerPoses(pRepos, pMarcher, 1);
    expect(mix100[1].r[2]).toBeCloseTo(Math.sin(Math.PI / 4), 4);
    expect(mix100[1].r[3]).toBeCloseTo(Math.cos(Math.PI / 4), 4);

    // Mélange de "marcher" (tx=0) et "courir" (tx=2) par 0.25 -> tx = 0.5
    const mixAllure = interne.melangerPoses(pMarcher, pCourir, 0.25);
    expect(mixAllure[1].t[0]).toBeCloseTo(0.5, 4);

    // 2. Matrices d'os (128 * 16 = 2048 floats) : rotation 90° autour de Z au pivot (0,1,0) envoie (0,2,0) sur (-1,1,0)
    const mondesMarcher = interne.matricesMondes(modele, pMarcher);
    const os = interne.matricesOs(modele, 0, mondesMarcher);
    expect(os.length).toBe(128 * 16);
    const m1 = os.subarray(16, 32);
    const px = m1[0] * 0 + m1[4] * 2 + m1[8] * 0 + m1[12];
    const py = m1[1] * 0 + m1[5] * 2 + m1[9] * 0 + m1[13];
    const pz = m1[2] * 0 + m1[6] * 2 + m1[10] * 0 + m1[14];
    expect(px).toBeCloseTo(-1, 4);
    expect(py).toBeCloseTo(1, 4);
    expect(pz).toBeCloseTo(0, 4);

    // 3. Fondu de 0,5 s entre "repos" et "marcher"
    const etatF = {};
    interne.evaluerModele(modele, { a: 'repos', fd: 0.5 }, 0, etatF);
    const fondu0 = interne.evaluerModele(modele, { a: 'marcher', fd: 0.5 }, 0, etatF);
    // Juste au changement (dt=0), la pose reste sur "repos" -> os 1 à (0,2,0)
    const osF0 = interne.matricesOs(modele, 0, fondu0);
    expect(osF0[4] * 2 + osF0[12]).toBeCloseTo(0, 4); // os 0 identité, regardons os 1 :
    expect(osF0[16 + 4] * 2 + osF0[16 + 12]).toBeCloseTo(0, 4);

    const fonduMi = interne.evaluerModele(modele, { a: 'marcher', fd: 0.5 }, 0.25, etatF);
    const osFMi = interne.matricesOs(modele, 0, fonduMi);
    // À mi-fondu (45° autour de Z au pivot (0,1,0)) : (0,2,0) -> (-sin(45°), 1 + cos(45°), 0)
    expect(osFMi[16 + 4] * 2 + osFMi[16 + 12]).toBeCloseTo(-Math.SQRT1_2, 3);
    expect(osFMi[16 + 5] * 2 + osFMi[16 + 13]).toBeCloseTo(1 + Math.SQRT1_2, 3);

    const fonduFin = interne.evaluerModele(modele, { a: 'marcher', fd: 0.5 }, 0.25, etatF);
    const osFFin = interne.matricesOs(modele, 0, fonduFin);
    expect(osFFin[16 + 4] * 2 + osFFin[16 + 12]).toBeCloseTo(-1, 4);

    // 4. sans boucle + vitesse 2 sur "saluer" (0° -> 90° en 1 s -> 0,5 s à vitesse 2)
    const etatS = {};
    interne.evaluerModele(modele, { a: 'saluer', sb: true, va: 2 }, 0, etatS);
    const mi = interne.evaluerModele(modele, { a: 'saluer', sb: true, va: 2 }, 0.25, etatS);
    const osMi = interne.matricesOs(modele, 0, mi);
    expect(osMi[16 + 4] * 2 + osMi[16 + 12]).toBeCloseTo(-Math.SQRT1_2, 3);
    const fin = interne.evaluerModele(modele, { a: 'saluer', sb: true, va: 2 }, 0.25, etatS);
    const osFin = interne.matricesOs(modele, 0, fin);
    expect(osFin[16 + 4] * 2 + osFin[16 + 12]).toBeCloseTo(-1, 4);
    // Encore 1 seconde plus tard : doit rester figé sur la dernière pose (-1, 1, 0), sans boucler
    const apres = interne.evaluerModele(modele, { a: 'saluer', sb: true, va: 2 }, 1.0, etatS);
    const osApres = interne.matricesOs(modele, 0, apres);
    expect(osApres[16 + 4] * 2 + osApres[16 + 12]).toBeCloseTo(-1, 4);
  });
});

describe('jeux, étape 5B — code produit sur les 4 plateformes et contrôles de validité (leçon 5A)', () => {
  const source = scene3d(
    'lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres',
    'modele "voyageur.glb" a 0, 0, 0 avec animation allure en fondu de 0,25 seconde',
    'modele "voyageur.glb" a 2, 0, 0 avec melange de "marcher" et "courir" par facteur',
    'modele "voyageur.glb" a -2, 0, 0 avec animation "saluer" sans boucle et vitesse 1,2',
  );
  const app = compiler(source).application!;
  const tout = (f: Map<string, string>) => [...f.values()].join('\n');

  it('Web / bureau (WebGL 2) : UBO d’os, champs 5B, JS valide et zéro coût ajouté sans option', () => {
    const f = genererProjetMoteur(app, { nom: 'vallee', source: 'vallee.humalis' });
    const couche = [...f].find(([n]) => n.startsWith('src/couches/') && n.endsWith('.js'))![1];
    expect(couche).toContain('fd: 0.25');
    expect(couche).toContain("m1: 'marcher'");
    expect(couche).toContain("m2: 'courir'");
    expect(couche).toContain('mf:');
    expect(couche).toContain('sb: true');
    expect(couche).toContain('va: 1.2');
    expect(JEUX3D_JS).toContain('UNIFORM_BUFFER');
    expect(JEUX3D_JS).toContain('OsHumalis');
    expect(JEUX3D_JS).not.toContain('§');
    // Le module produit se parse sans erreur JS
    expect(() => new Function(JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, ''))).not.toThrow();

    // Un modèle sans option 5B ne porte aucun champ superflu
    const appSimple = compiler(scene3d('modele "voyageur.glb" a 0, 0, 0 avec animation "marcher"')).application!;
    const fSimple = genererProjetMoteur(appSimple, { nom: 'simple', source: 'simple.humalis' });
    const coucheSimple = [...fSimple].find(([n]) => n.startsWith('src/couches/') && n.endsWith('.js'))![1];
    expect(coucheSimple).not.toContain('fd:');
    expect(coucheSimple).not.toContain('m1:');
    expect(coucheSimple).not.toContain('sb:');
    expect(coucheSimple).not.toContain('va:');
  });

  it('Apple (Metal / Swift) : skinning GPU, champs 5B, et aucun littéral flottant avec suffixe f hors chaînes MSL', async () => {
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    const { fichiers, diagnostics } = genererProjetApple(app, { nom: 'vallee', source: 'vallee.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect(code).toContain('matricePeauHumalis');
    expect(code).toContain('sommetsPeauHumalis');
    expect(code).toContain('ombreSommetsPeau');
    expect(code).toContain('fondu: 0.25');
    expect(code).toContain('melange1: "marcher"');
    expect(code).toContain('melange2: "courir"');
    expect(code).toContain('sansBoucle: true');
    expect(code).toContain('vitesseAnim: 1.2');

    // Garde-fou leçon 5A : aucun littéral `0.81f` ou `1f` dans le code Swift hors chaînes/commentaires
    for (const [chemin, contenu] of fichiers) {
      if (!chemin.endsWith('.swift')) continue;
      const propre = sansChainesEtCommentaires(contenu);
      expect(propre, `suffixe « f » interdit dans le Swift produit (${chemin})`).not.toMatch(/\b\d+(?:\.\d+)?f\b/);
      expect(delimiteursEquilibres(contenu), `délimiteurs déséquilibrés dans ${chemin}`).toBe(true);
    }
  });

  it('Android (OpenGL ES 3.0 / Kotlin) : UBO d’os, champs 5B, et aucun entier passé à Math.pow', async () => {
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    const { fichiers, diagnostics } = genererProjetAndroid(app, { nom: 'vallee', source: 'vallee.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect(code).toContain('GL_UNIFORM_BUFFER');
    expect(code).toContain('glUniformBlockBinding');
    expect(code).toContain('glBindBufferBase');
    expect(code).toContain('matricePeauHumalis');
    expect(code).toContain('fondu = nombre(0.25)');
    expect(code).toContain('melange1 = "marcher"');
    expect(code).toContain('melange2 = "courir"');
    expect(code).toContain('sansBoucle = true');
    expect(code).toContain('vitesseAnim = nombre(1.2)');

    // Garde-fou leçon 5A : aucun entier littéral dans Math.pow(...) en Kotlin
    for (const [chemin, contenu] of fichiers) {
      if (!chemin.endsWith('.kt')) continue;
      const propre = sansChainesEtCommentaires(contenu);
      expect(propre, `entier passé en 1er argument à Math.pow dans ${chemin}`).not.toMatch(/Math\.pow\(\s*-?\d+\s*,/);
      expect(propre, `entier passé en 2e argument à Math.pow dans ${chemin}`).not.toMatch(/Math\.pow\([^,]+,\s*-?\d+\s*\)/);
      expect(delimiteursEquilibres(contenu), `délimiteurs déséquilibrés dans ${chemin}`).toBe(true);
    }
  });

  it('Windows (Direct3D 11 / C# / HLSL) : cbuffer OsHumalis, champs 5B et code C# équilibré', async () => {
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    const { fichiers, diagnostics } = genererProjetWindows(app, { nom: 'vallee', source: 'vallee.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = tout(fichiers);
    expect(code).toContain('cbuffer OsHumalis');
    expect(code).toContain('sommetsPeauHumalis');
    expect(code).toContain('ombreSommetsPeau');
    expect(code).toContain('matricePeauHumalis');
    expect(code).toContain('BLENDINDICES');
    expect(code).toContain('BLENDWEIGHT');
    expect(code).toContain('Fondu = 0.25d');
    expect(code).toContain('Melange1 = "marcher"');
    expect(code).toContain('Melange2 = "courir"');
    expect(code).toContain('SansBoucle = true');
    expect(code).toContain('VitesseAnim = 1.2d');

    for (const [chemin, contenu] of fichiers) {
      if (!chemin.endsWith('.cs')) continue;
      expect(delimiteursEquilibres(contenu), `délimiteurs déséquilibrés dans ${chemin}`).toBe(true);
    }
  });

  it('l’exemple exemples/jeux/squelette/squelette.humalis existe, charge son modèle et compile sur les 4 cibles', async () => {
    const cheminHumalis = new URL('../exemples/jeux/squelette/squelette.humalis', import.meta.url);
    const cheminGlb = new URL('../exemples/jeux/squelette/voyageur.glb', import.meta.url);
    expect(existsSync(cheminHumalis)).toBe(true);
    expect(existsSync(cheminGlb)).toBe(true);
    const src = readFileSync(cheminHumalis, 'utf8');
    const res = compiler(src);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const appEx = res.application!;
    const glb = readFileSync(cheminGlb);
    const rMod = chargerModeles3d(appEx, (c) => (c === 'voyageur.glb' ? glb : undefined));
    expect(rMod.erreurs).toEqual([]);
    expect(genererProjetMoteur(appEx, { nom: 'squelette', source: 'squelette.humalis', medias: rMod.medias }).has('src/humalis/jeux3d.js')).toBe(true);
    const { genererProjetApple } = await import('../src/cibles/apple/projet.js');
    expect(genererProjetApple(appEx, { nom: 'squelette', source: 'squelette.humalis', medias: rMod.medias }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { genererProjetAndroid } = await import('../src/cibles/android/projet.js');
    expect(genererProjetAndroid(appEx, { nom: 'squelette', source: 'squelette.humalis', medias: rMod.medias }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { genererProjetWindows } = await import('../src/cibles/windows/projet.js');
    expect(genererProjetWindows(appEx, { nom: 'squelette', source: 'squelette.humalis', medias: rMod.medias }).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
});
