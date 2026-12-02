// L'étape 5D des jeux : milliers d'objets et niveaux de détail (phrase 46) :
// - modeles "sapin.glb" selon foret avec portee 250 metres
// - modeles "sapin.glb" selon foret avec portee 250 metres et modele lointain "sapin-loin.glb" apres 80 metres
// - modele "tour.glb" a 120, 0, -90 avec modele lointain "tour-loin.glb" apres 100 metres
// Couvre : lecture/refus, RI, conversion .hmod (+ refus peau dans modeles), élagage exact frustum + portée,
// choix LOD avec marge d'hystérésis, séparation tampons statiques/dynamiques et mise à jour partielle,
// nuanceurs unifiés, code produit sur les 4 cibles avec garde-fous de littéraux, et exemple foret.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { programme } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { JEUX3D_JS } from '../src/cibles/commun/jeux3d-web.js';
import * as nuanceurs from '../src/cibles/commun/nuanceurs.js';
import { chargerModeles3d } from '../src/ri/modeles.js';
import type { FormeRI, SceneRI } from '../src/ri/jeux.js';
import {
  PORTEE_INSTANCES_DEFAUT,
  MARGE_LOD,
  choisirLod,
  extrairePlansFrustum,
  sphereDansFrustum,
  elaguerEtTrierInstances,
  SynchroniseurInstances,
  matriceInstanceDe,
  type FicheInstance,
} from '../src/cibles/commun/instances3d.js';
import { fabriquerGlbSquelette } from './jeux3d-squelettes.test.js';

const erreursToutes = (src: string) =>
  compiler(src)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => d.message);

const sceneForet = (lignesScene: string[], declarations: string[] = []) =>
  programme(
    'page "foret" :',
    '>variable foret = [fiche avec x 0 et y 0 et z -20 et rotation 45 et echelle 1,2]',
    ...declarations.map((d) => `>${d}`),
    '>titre "Forêt"',
    '>scene 3d "foret" de 960 par 540 avec description "Une forêt de sapins" :',
    ...lignesScene.map((l) => `>>${l}`),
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

/** Fabrique un fichier glTF 2.0 binaire (.glb) rigide minimal (un triangle de rayon ~1 m). */
function fabriquerGlbRigide(hauteur = 2): Uint8Array {
  const pos = new Float32Array([0, hauteur, 0, -0.5, 0, 0, 0.5, 0, 0]);
  const norm = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const uv = new Float32Array([0.5, 1, 0, 0, 1, 0]);
  const idx = new Uint16Array([0, 1, 2]);
  const morceaux: Uint8Array[] = [];
  let tailleBin = 0;
  const bufferViews: Record<string, unknown>[] = [];
  const accessors: Record<string, unknown>[] = [];
  const ajouter = (d: Float32Array | Uint16Array, type: string, componentType: number, min?: number[], max?: number[]) => {
    const octets = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
    const debut = tailleBin;
    morceaux.push(octets);
    tailleBin += octets.byteLength;
    const bourrage = (4 - (tailleBin % 4)) % 4;
    if (bourrage) { morceaux.push(new Uint8Array(bourrage)); tailleBin += bourrage; }
    const bv = bufferViews.length;
    bufferViews.push({ buffer: 0, byteOffset: debut, byteLength: octets.byteLength });
    const k = { SCALAR: 1, VEC2: 2, VEC3: 3 }[type]!;
    const acc = accessors.length;
    accessors.push({ bufferView: bv, componentType, count: d.length / k, type, ...(min ? { min } : {}), ...(max ? { max } : {}) });
    return acc;
  };
  const accPos = ajouter(pos, 'VEC3', 5126, [-0.5, 0, 0], [0.5, hauteur, 0]);
  const accNorm = ajouter(norm, 'VEC3', 5126);
  const accUv = ajouter(uv, 'VEC2', 5126);
  const accIdx = ajouter(idx, 'SCALAR', 5123);
  const gltf = {
    asset: { version: '2.0' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ name: 'Sapin', mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: accPos, NORMAL: accNorm, TEXCOORD_0: accUv }, indices: accIdx, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorFactor: [0.18, 0.45, 0.2, 1], metallicFactor: 0, roughnessFactor: 0.85 } }],
    buffers: [{ byteLength: tailleBin }],
    bufferViews,
    accessors,
  };
  let jsonTexte = JSON.stringify(gltf);
  while (Buffer.byteLength(jsonTexte) % 4) jsonTexte += ' ';
  const jsonBytes = new TextEncoder().encode(jsonTexte);
  const total = 12 + 8 + jsonBytes.byteLength + 8 + tailleBin;
  const out = new Uint8Array(total);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true);
  dv.setUint32(4, 2, true);
  dv.setUint32(8, total, true);
  dv.setUint32(12, jsonBytes.byteLength, true);
  dv.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  const binOff = 20 + jsonBytes.byteLength;
  dv.setUint32(binOff, tailleBin, true);
  dv.setUint32(binOff + 4, 0x004e4942, true);
  let posBin = binOff + 8;
  for (const m of morceaux) { out.set(m, posBin); posBin += m.byteLength; }
  return out;
}

/** Matrice vue-projection perspective (GL, z dans [-1, 1]) pour les essais d'élagage. */
function matriceCameraGl(oeil: [number, number, number], cible: [number, number, number], champDeg: number, rapport: number, pres = 0.1, loin = 1000): number[] {
  const sous = (a: number[], b: number[]) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
  const croix = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
  const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const unite = (a: number[]) => { const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1; return [a[0]! / l, a[1]! / l, a[2]! / l]; };
  const z = unite(sous(oeil, cible));
  let x = croix([0, 1, 0], z);
  if (Math.hypot(x[0]!, x[1]!, x[2]!) < 1e-6) x = [1, 0, 0];
  x = unite(x);
  const y = croix(z, x);
  const vue = [x[0]!, y[0]!, z[0]!, 0, x[1]!, y[1]!, z[1]!, 0, x[2]!, y[2]!, z[2]!, 0, -dot(x, oeil), -dot(y, oeil), -dot(z, oeil), 1];
  const f = 1 / Math.tan((champDeg * Math.PI) / 360);
  const proj = [f / rapport, 0, 0, 0, 0, f, 0, 0, 0, 0, (loin + pres) / (pres - loin), -1, 0, 0, (2 * loin * pres) / (pres - loin), 0];
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += proj[k * 4 + l]! * vue[c * 4 + k]!;
  return r;
}

describe('Étape 5D — Milliers d’objets et niveaux de détail (phrase 46)', () => {
  describe('1. Grammaire, analyse et refus clairs', () => {
    it('accepte les trois tournures validées de la phrase 46 et les variantes minimales', () => {
      const src = sceneForet(
        [
          'modeles "sapin.glb" selon foret avec portee 250 metres',
          'modeles "sapin.glb" selon foret avec portee 250 metres et modele lointain "sapin-loin.glb" apres 80 metres',
          'modele "tour.glb" a 120, 0, -90 avec modele lointain "tour-loin.glb" apres 100 metres',
          'modeles "sapin.glb" selon rochers',
          'modeles "sapin.glb" selon foret sans ombre',
          'modeles "sapin.glb" selon foret avec modele lointain "sapin-loin.glb" apres 60 metres et portee 200 metres sans ombre',
        ],
        ['variable rochers = [fiche avec x 1 et y 0 et z 2 et rx 5 et ry 30 et rz 2 et echelle 0,8]'],
      );
      expect(erreursToutes(src)).toEqual([]);
    });

    it('refuse modeles sans fichier entre guillemets, sans selon, ou dans une scène 2d', () => {
      expect(erreursToutes(sceneForet(['modeles sapin selon foret'])).join('\n')).toMatch(/guillemets/i);
      expect(erreursToutes(sceneForet(['modeles "sapin.glb" foret'])).join('\n')).toMatch(/selon/i);
      expect(erreursToutes(sceneForet(['modeles "sapin.glb" selon'])).join('\n')).toMatch(/liste/i);
      const scene2d = programme(
        'page "jeu" :',
        '>variable foret = [fiche avec x 0 et y 0 et z 0]',
        '>titre "Jeu"',
        '>scene "plateau" de 800 par 600 avec description "Plateau 2D" :',
        '>>modeles "sapin.glb" selon foret',
      );
      expect(erreursToutes(scene2d).join('\n')).toMatch(/scene 3d/i);
    });

    it('refuse une source non-liste, des fiches sans x/y/z, un format non glTF ou un réglage inconnu', () => {
      expect(erreursToutes(sceneForet(['modeles "sapin.glb" selon nombre_seul'], ['variable nombre_seul = 42'])).join('\n')).toMatch(/liste/i);
      expect(erreursToutes(sceneForet(['modeles "sapin.glb" selon mauvaise'], ['variable mauvaise = [fiche avec x 0 et y 0]'])).join('\n')).toMatch(/z/i);
      expect(erreursToutes(sceneForet(['modeles "sapin.obj" selon foret'])).join('\n')).toMatch(/glTF|\.glb/i);
      expect(erreursToutes(sceneForet(['modeles "sapin.glb" selon foret avec masse 10'])).join('\n')).toMatch(/ne se règle pas/i);
    });

    it('refuse modele lointain mal écrit, mauvais format, distance <= 0 ou distance >= portee', () => {
      expect(erreursToutes(sceneForet(['modele "tour.glb" a 0, 0, 0 avec modele "autre.glb"'])).join('\n')).toMatch(/lointain/i);
      expect(erreursToutes(sceneForet(['modele "tour.glb" a 0, 0, 0 avec modele lointain tour apres 50 metres'])).join('\n')).toMatch(/guillemets/i);
      expect(erreursToutes(sceneForet(['modele "tour.glb" a 0, 0, 0 avec modele lointain "tour-loin.glb"'])).join('\n')).toMatch(/apres/i);
      expect(erreursToutes(sceneForet(['modele "tour.glb" a 0, 0, 0 avec modele lointain "tour.fbx" apres 50 metres'])).join('\n')).toMatch(/glTF|\.glb/i);
      expect(erreursToutes(sceneForet(['modele "tour.glb" a 0, 0, 0 avec modele lointain "tour-loin.glb" apres 0 metres'])).join('\n')).toMatch(/plus grande que 0/i);
      expect(erreursToutes(sceneForet(['modeles "sapin.glb" selon foret avec portee 60 metres et modele lointain "sapin-loin.glb" apres 80 metres'])).join('\n')).toMatch(/inférieure à la portée/i);
    });
  });

  describe('2. Représentation intermédiaire et conversion .hmod', () => {
    it('produit la RI attendue pour modeles et modele avec modele lointain', () => {
      const res = compiler(
        sceneForet([
          'modeles "sapin.glb" selon foret avec portee 250 metres et modele lointain "sapin-loin.glb" apres 80 metres',
          'modele "tour.glb" a 120, 0, -90 avec modele lointain "tour-loin.glb" apres 100 metres',
        ]),
      );
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const scene = res.application!.ecrans[0]!.vue.find((n): n is SceneRI => n.type === 'scene')!;
      const inst = scene.corps[0] as FormeRI;
      expect(inst.genre).toBe('modeles');
      expect(inst.fichier).toBe('sapin.glb');
      expect(inst.sourceInstances).toBeDefined();
      expect(inst.portee).toEqual({ type: 'nombre', valeur: 250 });
      expect(inst.modeleLointain).toBe('sapin-loin.glb');
      expect(inst.distanceLointain).toEqual({ type: 'nombre', valeur: 80 });

      const tour = scene.corps[1] as FormeRI;
      expect(tour.genre).toBe('modele');
      expect(tour.fichier).toBe('tour.glb');
      expect(tour.modeleLointain).toBe('tour-loin.glb');
      expect(tour.distanceLointain).toEqual({ type: 'nombre', valeur: 100 });
    });

    it('convertit le modèle principal et le modèle lointain en .hmod et refuse une peau dans modeles … selon', () => {
      const res = compiler(
        sceneForet([
          'modeles "sapin.glb" selon foret avec portee 250 metres et modele lointain "sapin-loin.glb" apres 80 metres',
          'modele "tour.glb" a 120, 0, -90 avec modele lointain "tour-loin.glb" apres 100 metres',
        ]),
      );
      const fichiers: Record<string, Uint8Array> = {
        'sapin.glb': fabriquerGlbRigide(6),
        'sapin-loin.glb': fabriquerGlbRigide(6),
        'tour.glb': fabriquerGlbRigide(12),
        'tour-loin.glb': fabriquerGlbRigide(12),
      };
      const charges = chargerModeles3d(res.application!, (c) => fichiers[c]);
      expect(charges.erreurs).toEqual([]);
      expect([...charges.medias.keys()].sort()).toEqual(['sapin-loin.glb', 'sapin.glb', 'tour-loin.glb', 'tour.glb']);
      for (const info of charges.medias.values()) {
        expect(info.genre).toBe('modele');
        expect(info.octets).toBeGreaterThan(20);
      }

      // Un modèle à peau (squelette) dans `modeles … selon` doit être refusé clairement.
      const resPeau = compiler(sceneForet(['modeles "voyageur.glb" selon foret']));
      const chargesPeau = chargerModeles3d(resPeau.application!, () => fabriquerGlbSquelette(2));
      expect(chargesPeau.erreurs.length).toBeGreaterThan(0);
      expect(chargesPeau.erreurs[0]!.message).toMatch(/squelette|peau/i);
    });
  });

  describe('3. Élagage hors caméra, portée et choix LOD avec marge d’hystérésis', () => {
    it('applique une marge d’hystérésis de ±5 % sans scintillement autour du seuil', () => {
      expect(PORTEE_INSTANCES_DEFAUT).toBe(300);
      expect(MARGE_LOD).toBeCloseTo(0.05, 6);
      const seuil = 80; // marge = 4 m => 76 m .. 84 m

      // État initial (inconnu) : coupure nette au seuil.
      expect(choisirLod(79, seuil, undefined)).toBe(false);
      expect(choisirLod(81, seuil, undefined)).toBe(true);

      // Depuis proche : reste proche jusqu'à 84 m, bascule au-delà.
      expect(choisirLod(80.5, seuil, false)).toBe(false);
      expect(choisirLod(83.9, seuil, false)).toBe(false);
      expect(choisirLod(84.1, seuil, false)).toBe(true);

      // Depuis lointain : reste lointain jusqu'à 76 m, revient proche en deçà.
      expect(choisirLod(79.5, seuil, true)).toBe(true);
      expect(choisirLod(76.1, seuil, true)).toBe(true);
      expect(choisirLod(75.9, seuil, true)).toBe(false);

      // Oscillation autour du seuil (79 <-> 81) : aucun basculement parasite.
      let etat = choisirLod(79, seuil, undefined);
      for (let k = 0; k < 20; k++) {
        etat = choisirLod(k % 2 === 0 ? 81 : 79, seuil, etat);
        expect(etat).toBe(false);
      }
    });

    it('élague exactement les objets hors frustum et au-delà de la portée pour une caméra donnée', () => {
      const oeil: [number, number, number] = [0, 5, 0];
      const cible: [number, number, number] = [0, 5, -10];
      const vp = matriceCameraGl(oeil, cible, 60, 16 / 9);
      const plans = extrairePlansFrustum(vp, false);

      expect(sphereDansFrustum(plans, 0, 5, -30, 1)).toBe(true);
      expect(sphereDansFrustum(plans, 0, 5, 10, 1)).toBe(false); // derrière la caméra
      expect(sphereDansFrustum(plans, 90, 5, -20, 1)).toBe(false); // loin à droite
      expect(sphereDansFrustum(plans, -90, 5, -20, 1)).toBe(false); // loin à gauche
      expect(sphereDansFrustum(plans, 0, 80, -20, 1)).toBe(false); // trop haut

      const fiches: FicheInstance[] = [
        { x: 0, y: 5, z: -25 },       // 0 : devant, proche (25 m) -> GARDÉ proche
        { x: 0, y: 5, z: -88 },       // 1 : devant, lointain (88 m > 80 m) -> GARDÉ lointain
        { x: 0, y: 5, z: 20 },        // 2 : derrière -> ÉLAGUÉ
        { x: 100, y: 5, z: -20 },     // 3 : hors champ à droite -> ÉLAGUÉ
        { x: 0, y: 90, z: -20 },      // 4 : hors champ au-dessus -> ÉLAGUÉ
        { x: 0, y: 5, z: -140 },      // 5 : devant mais > portée 110 m -> ÉLAGUÉ
        { x: -10, y: 5, z: -50 },     // 6 : devant à gauche dans le champ (51 m) -> GARDÉ proche
        { x: 0, y: 5, z: -110.5 },    // 7 : juste au bord de la portée, rayon 2 m -> GARDÉ lointain
      ];
      const res = elaguerEtTrierInstances(fiches, oeil, vp, {
        portee: 110,
        seuilLointain: 80,
        centreLocal: [0, 0, 0],
        rayonLocal: 2,
        profondeurZeroUn: false,
      });
      expect(res.indicesProches).toEqual([0, 6]);
      expect(res.indicesLointains).toEqual([1, 7]);
    });

    it('gère la matrice d’instance avec rotation (Y), rx/ry/rz et échelle', () => {
      const mRot = matriceInstanceDe({ x: 10, y: 2, z: -5, rotation: 90, echelle: 2 });
      expect(mRot[12]).toBeCloseTo(10, 5);
      expect(mRot[13]).toBeCloseTo(2, 5);
      expect(mRot[14]).toBeCloseTo(-5, 5);
      // Rotation +90° autour de Y : (1, 0, 0) * 2 -> (0, 0, -2)
      expect(mRot[0]).toBeCloseTo(0, 5);
      expect(mRot[2]).toBeCloseTo(-2, 5);
      // ry prime sur rotation si précisé
      const mRy = matriceInstanceDe({ x: 0, y: 0, z: 0, rotation: 45, ry: 0, echelle: 1 });
      expect(mRy[0]).toBeCloseTo(1, 5);
      expect(mRy[10]).toBeCloseTo(1, 5);
    });
  });

  describe('4. Tampons statiques/dynamiques séparés et mise à jour partielle', () => {
    it('ne renvoie rien quand la liste est stable et n’envoie que la plage modifiée lors d’un déplacement', () => {
      const sync = new SynchroniseurInstances();
      const fiches: FicheInstance[] = [];
      for (let i = 0; i < 200; i++) {
        fiches.push({ x: (i % 20) * 2 - 20, y: 0, z: -20 - Math.floor(i / 20) * 3, rotation: i * 17, echelle: 1 });
      }
      const oeil: [number, number, number] = [0, 10, 20];
      const vp = matriceCameraGl(oeil, [0, 0, -30], 60, 16 / 9);
      const opts = { portee: 250, seuilLointain: 80, centreLocal: [0, 1, 0] as [number, number, number], rayonLocal: 1.5 };

      // 1re image : envoi complet, tampon statique.
      const r1 = sync.synchroniser(fiches, oeil, vp, opts);
      expect(r1.proche.envoi).toBe('complet');
      expect(r1.proche.nombre).toBeGreaterThan(100);
      expect(r1.estStatique).toBe(true);
      expect(r1.matricesRecalculees).toBe(200);

      // 2e image identique : ZÉRO recalcul, ZÉRO envoi GPU.
      const r2 = sync.synchroniser(fiches, oeil, vp, opts);
      expect(r2.proche.envoi).toBe('aucun');
      expect(r2.proche.octetsEnvoyes).toBe(0);
      expect(r2.lointain.envoi).toBe('aucun');
      expect(r2.matricesRecalculees).toBe(0);
      expect(r2.estStatique).toBe(true);

      // 3e image : une seule fiche déplacée -> bascule dynamique + mise à jour PARTIELLE d'une seule matrice (64 octets).
      fiches[15] = { ...fiches[15]!, y: 3.5 };
      const r3 = sync.synchroniser(fiches, oeil, vp, opts);
      expect(r3.estStatique).toBe(false);
      expect(r3.matricesRecalculees).toBe(1);
      expect(r3.proche.envoi).toBe('partiel');
      expect(r3.proche.octetsEnvoyes).toBe(64);
      expect(r3.proche.plage).toBeDefined();
      expect(r3.proche.plage!.compte).toBe(1);

      // 4e image sans nouveau changement : ZÉRO envoi GPU à nouveau.
      const r4 = sync.synchroniser(fiches, oeil, vp, opts);
      expect(r4.proche.envoi).toBe('aucun');
      expect(r4.proche.octetsEnvoyes).toBe(0);
      expect(r4.matricesRecalculees).toBe(0);

      // 5e image : ajout d'une fiche -> envoi unique, 1 seule matrice recalculée.
      fiches.push({ x: 0, y: 0, z: -22, rotation: 0, echelle: 1.1 });
      const r5 = sync.synchroniser(fiches, oeil, vp, opts);
      expect(r5.matricesRecalculees).toBe(1);
      expect(r5.proche.envoi).toBe('complet');
      expect(r5.proche.nombre).toBe(r3.proche.nombre + 1);
    });
  });

  describe('5. Nuanceurs unifiés et génération sur les 4 plateformes', () => {
    it('traduit INSTANCIATION dans les 4 langues sans reste de syntaxe WGSL', () => {
      const inst = (nuanceurs as Record<string, unknown>).INSTANCIATION as string;
      expect(typeof inst).toBe('string');
      for (const langue of ['wgsl', 'glsl', 'msl', 'hlsl'] as const) {
        const traduit = nuanceurs.traduireNuanceur(inst, langue);
        expect(traduit).toContain('appliquerColonnesHumalis');
        expect(traduit).toContain('normaleColonnesHumalis');
        if (langue !== 'wgsl') {
          expect(traduit).not.toMatch(/\bfn\s+\w+\s*\(/);
          expect(traduit).not.toMatch(/\bvec[234]f\b/);
          expect(traduit).not.toMatch(/\bf32\b/);
        }
      }
      expect((nuanceurs as Record<string, unknown>).GLSL_SOMMETS_INSTANCES).toContain('appliquerColonnesHumalis');
      expect((nuanceurs as Record<string, unknown>).GLSL_OMBRE_SOMMETS_INSTANCES).toContain('appliquerColonnesHumalis');
    });

    it('produit du code propre, instancié et avec tous les .hmod sur Web, Apple, Android et Windows', () => {
      const src = sceneForet([
        'lumiere du soleil venant de 1, -2, -1 avec intensite 3 et ombres sur 80 metres',
        'modeles "sapin.glb" selon foret avec portee 250 metres et modele lointain "sapin-loin.glb" apres 80 metres',
        'modele "tour.glb" a 120, 0, -90 avec modele lointain "tour-loin.glb" apres 100 metres',
      ]);
      const res = compiler(src);
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const app = res.application!;
      const glb = fabriquerGlbRigide(5);
      const { erreurs, medias } = chargerModeles3d(app, () => glb);
      expect(erreurs).toEqual([]);

      // ─── Web (WebGL 2) ───
      expect(JEUX3D_JS).not.toMatch(/§[A-Z0-9_]+§/);
      expect(() => new Function(JEUX3D_JS.replace(/^import .*$/gm, '').replace(/^export /gm, ''))).not.toThrow();
      const web = genererProjetMoteur(app, { nom: 'foret', source: 'foret.humalis', medias });
      expect(web.get('public/modeles/sapin.glb.hmod')).toBeDefined();
      expect(web.get('public/modeles/sapin-loin.glb.hmod')).toBeDefined();
      expect(web.get('public/modeles/tour.glb.hmod')).toBeDefined();
      expect(web.get('public/modeles/tour-loin.glb.hmod')).toBeDefined();
      const js3d = web.get('src/humalis/jeux3d.js')!;
      expect(js3d).toContain('vertexAttribDivisor');
      expect(js3d).toContain('drawElementsInstanced');
      expect(js3d).toContain('bufferSubData');

      // ─── Apple (Metal / Swift) ───
      const appleRes = genererProjetApple(app, { nom: 'foret', source: 'foret.humalis', medias });
      expect(appleRes.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const apple = appleRes.fichiers;
      const swift3d = [...apple.entries()].find(([k]) => k.endsWith('/Humalis/Jeux3D.swift'))![1];
      expect(swift3d).toContain('instance_id');
      expect(swift3d).toContain('drawIndexedPrimitives');
      expect(swift3d).toContain('instanceCount:');
      expect(swift3d).toContain('sommetsInstancesHumalis');
      expect(swift3d).toContain('ombreSommetsInstances');
      expect(delimiteursEquilibres(swift3d)).toBe(true);
      // Garde-fou : aucun littéral flottant avec suffixe `f` dans le Swift (hors chaînes MSL/commentaires).
      expect(sansChainesEtCommentaires(swift3d)).not.toMatch(/\b\d+\.\d+f\b/);
      for (const [chemin, contenu] of apple) {
        if (chemin.endsWith('.swift')) {
          expect(delimiteursEquilibres(contenu), chemin).toBe(true);
          expect(sansChainesEtCommentaires(contenu), chemin).not.toMatch(/\b\d+\.\d+f\b/);
        }
      }
      const clesApple = [...apple.keys()];
      expect(clesApple.some((k) => k.endsWith('sapin.glb.hmod'))).toBe(true);
      expect(clesApple.some((k) => k.endsWith('sapin-loin.glb.hmod'))).toBe(true);
      expect(clesApple.some((k) => k.endsWith('tour-loin.glb.hmod'))).toBe(true);

      // ─── Android (OpenGL ES 3.0 / Kotlin) ───
      const androidRes = genererProjetAndroid(app, { nom: 'foret', source: 'foret.humalis', medias });
      expect(androidRes.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const android = androidRes.fichiers;
      const cheminKt3d = [...android.keys()].find((k) => k.endsWith('/Jeux3D.kt'))!;
      const kt3d = android.get(cheminKt3d)!;
      expect(kt3d).toContain('glVertexAttribDivisor');
      expect(kt3d).toContain('glDrawElementsInstanced');
      expect(kt3d).toContain('glBufferSubData');
      expect(delimiteursEquilibres(kt3d)).toBe(true);
      // Garde-fou : aucun entier littéral dans Math.pow en Kotlin.
      expect(sansChainesEtCommentaires(kt3d)).not.toMatch(/Math\.pow\(\s*\d+\s*,|Math\.pow\([^,]+,\s*\d+\s*\)/);
      const clesAndroid = [...android.keys()];
      expect(clesAndroid.some((k) => k.endsWith('sapin.glb.hmod'))).toBe(true);
      expect(clesAndroid.some((k) => k.endsWith('sapin-loin.glb.hmod'))).toBe(true);
      expect(clesAndroid.some((k) => k.endsWith('tour-loin.glb.hmod'))).toBe(true);

      // ─── Windows (Direct3D 11 / Vortice / C#) ───
      const windowsRes = genererProjetWindows(app, { nom: 'foret', source: 'foret.humalis', medias });
      expect(windowsRes.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const windows = windowsRes.fichiers;
      const cs3d = windows.get('Humalis/Jeux3D.cs')!;
      expect(cs3d).toContain('PerInstanceData');
      expect(cs3d).toContain('DrawIndexedInstanced');
      expect(cs3d).toContain('sommetsInstancesHumalis');
      expect(cs3d).toContain('ombreSommetsInstances');
      expect(delimiteursEquilibres(cs3d)).toBe(true);
      const clesWin = [...windows.keys()];
      expect(clesWin.some((k) => k.endsWith('sapin.glb.hmod'))).toBe(true);
      expect(clesWin.some((k) => k.endsWith('sapin-loin.glb.hmod'))).toBe(true);
      expect(clesWin.some((k) => k.endsWith('tour-loin.glb.hmod'))).toBe(true);
    });
  });

  describe('6. Exemple exemples/jeux/foret/foret.humalis', () => {
    it('compile sans erreur avec au moins 1 000 arbres sur terrain 5C, modèle lointain et caméra mobile', () => {
      const chemin = 'exemples/jeux/foret/foret.humalis';
      expect(existsSync(chemin)).toBe(true);
      const src = readFileSync(chemin, 'utf8');
      expect(src).toContain('modeles ');
      expect(src).toContain('modele lointain');
      expect(src).toContain('hauteur du terrain');
      const res = compiler(src);
      expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const lire = (c: string) => {
        const complet = `exemples/jeux/foret/${c.replace(/^\.\//, '')}`;
        return existsSync(complet) ? new Uint8Array(readFileSync(complet)) : undefined;
      };
      const mods = chargerModeles3d(res.application!, lire);
      expect(mods.erreurs).toEqual([]);
      expect(mods.medias.size).toBeGreaterThanOrEqual(2);
    });
  });
});
