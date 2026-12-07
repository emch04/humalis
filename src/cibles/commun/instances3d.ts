/**
 * Algorithmes communs d'instanciation 3D, d'élagage hors caméra, de choix de niveau de détail (LOD)
 * avec hystérésis et de synchronisation incrémentale des tampons statiques/dynamiques (niveau 5D, phrase 46).
 *
 * Module pur (sans import `node:*`) : réutilisable tel quel côté tests, navigateur et compilateur, et
 * miroité à l'identique dans les quatre moteurs cibles (WebGL 2, Metal, OpenGL ES 3.0, Direct3D 11).
 */

/** Portée d'affichage par défaut de `modeles "…" selon liste` (en mètres). */
export const PORTEE_INSTANCES_DEFAUT = 300;

/**
 * Demi-marge relative d'hystérésis autour du seuil `apres N metres` (±5 %) :
 * - proche → lointain au-delà de `seuil * (1 + MARGE_LOD)` ;
 * - lointain → proche en deçà de `seuil * (1 - MARGE_LOD)`.
 * Évite tout scintillement d'une image à l'autre quand la caméra oscille autour du seuil.
 */
export const MARGE_LOD = 0.05;

/** Fiche de placement d'une instance 3D (valeurs issues d'une liste Humalis). */
export interface FicheInstance {
  x?: number;
  y?: number;
  z?: number;
  rotation?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  echelle?: number;
}

/** Plan normalisé `a*x + b*y + c*z + d >= 0` (intérieur du frustum). */
export type PlanFrustum = [number, number, number, number];

const RAD = Math.PI / 180;
const nombreFini = (v: unknown, defaut = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : defaut);

/**
 * Choisit si l'objet utilise le modèle lointain (true) ou détaillé (false),
 * avec marge d'hystérésis ±5 % autour du seuil pour empêcher tout scintillement.
 */
export function choisirLod(distance: number, seuil: number, etaitLointain: boolean | undefined): boolean {
  if (!(seuil > 0)) return false;
  if (etaitLointain === undefined) return distance > seuil;
  const marge = seuil * MARGE_LOD;
  if (etaitLointain) return distance >= seuil - marge;
  return distance > seuil + marge;
}

/**
 * Extrait les 6 plans normalisés (gauche, droite, bas, haut, proche, lointain) d'une matrice
 * vue-projection 4×4 par colonnes. `profondeurZeroUn = false` pour WebGL 2 / OpenGL ES (-1..1),
 * `true` pour Metal / Direct3D 11 (0..1).
 */
export function extrairePlansFrustum(vp: ArrayLike<number>, profondeurZeroUn = false): PlanFrustum[] {
  const r0 = [vp[0]!, vp[4]!, vp[8]!, vp[12]!];
  const r1 = [vp[1]!, vp[5]!, vp[9]!, vp[13]!];
  const r2 = [vp[2]!, vp[6]!, vp[10]!, vp[14]!];
  const r3 = [vp[3]!, vp[7]!, vp[11]!, vp[15]!];
  const normaliser = (a: number, b: number, c: number, d: number): PlanFrustum => {
    const l = Math.hypot(a, b, c) || 1;
    return [a / l, b / l, c / l, d / l];
  };
  return [
    normaliser(r3[0]! + r0[0]!, r3[1]! + r0[1]!, r3[2]! + r0[2]!, r3[3]! + r0[3]!), // gauche
    normaliser(r3[0]! - r0[0]!, r3[1]! - r0[1]!, r3[2]! - r0[2]!, r3[3]! - r0[3]!), // droite
    normaliser(r3[0]! + r1[0]!, r3[1]! + r1[1]!, r3[2]! + r1[2]!, r3[3]! + r1[3]!), // bas
    normaliser(r3[0]! - r1[0]!, r3[1]! - r1[1]!, r3[2]! - r1[2]!, r3[3]! - r1[3]!), // haut
    profondeurZeroUn
      ? normaliser(r2[0]!, r2[1]!, r2[2]!, r2[3]!) // proche Metal/D3D (z >= 0)
      : normaliser(r3[0]! + r2[0]!, r3[1]! + r2[1]!, r3[2]! + r2[2]!, r3[3]! + r2[3]!), // proche GL (z >= -w)
    normaliser(r3[0]! - r2[0]!, r3[1]! - r2[1]!, r3[2]! - r2[2]!, r3[3]! - r2[3]!), // lointain
  ];
}

/** Vrai si la sphère `(cx, cy, cz, rayon)` intersecte le frustum défini par ses 6 plans normalisés. */
export function sphereDansFrustum(plans: readonly PlanFrustum[], cx: number, cy: number, cz: number, rayon: number): boolean {
  const r = Math.max(0, rayon);
  for (let i = 0; i < 6; i++) {
    const p = plans[i]!;
    if (p[0] * cx + p[1] * cy + p[2] * cz + p[3] < -r) return false;
  }
  return true;
}

import { sinus, cosinus } from './maths-exactes.js';

/** Écrit la matrice monde 4×4 par colonnes d'une instance dans `cible` à partir de `offset`. */
export function ecrireMatriceInstance(
  cible: Float32Array,
  offset: number,
  x: number,
  y: number,
  z: number,
  rxDeg: number,
  ryDeg: number,
  rzDeg: number,
  echelle: number,
): void {
  const sx = sinus((rxDeg * RAD) * 0.5), cx = cosinus((rxDeg * RAD) * 0.5);
  const sy = sinus((ryDeg * RAD) * 0.5), cy = cosinus((ryDeg * RAD) * 0.5);
  const sz = sinus((rzDeg * RAD) * 0.5), cz = cosinus((rzDeg * RAD) * 0.5);
  // Quaternion ordre Y puis X puis Z (identique à quaternionDe dans jeux3d-web.ts).
  const yx_x = cy * sx, yx_y = sy * cx, yx_z = -sy * sx, yx_w = cy * cx;
  const qx = yx_w * 0 + yx_x * cz + yx_y * sz - yx_z * 0;
  const qy = yx_w * 0 - yx_x * sz + yx_y * cz + yx_z * 0;
  const qz = yx_w * sz + yx_x * 0 - yx_y * 0 + yx_z * cz;
  const qw = yx_w * cz - yx_x * 0 - yx_y * 0 - yx_z * sz;
  const e = echelle;
  cible[offset] = (1 - 2 * (qy * qy + qz * qz)) * e;
  cible[offset + 1] = 2 * (qx * qy + qz * qw) * e;
  cible[offset + 2] = 2 * (qx * qz - qy * qw) * e;
  cible[offset + 3] = 0;
  cible[offset + 4] = 2 * (qx * qy - qz * qw) * e;
  cible[offset + 5] = (1 - 2 * (qx * qx + qz * qz)) * e;
  cible[offset + 6] = 2 * (qy * qz + qx * qw) * e;
  cible[offset + 7] = 0;
  cible[offset + 8] = 2 * (qx * qz + qy * qw) * e;
  cible[offset + 9] = 2 * (qy * qz - qx * qw) * e;
  cible[offset + 10] = (1 - 2 * (qx * qx + qy * qy)) * e;
  cible[offset + 11] = 0;
  cible[offset + 12] = x;
  cible[offset + 13] = y;
  cible[offset + 14] = z;
  cible[offset + 15] = 1;
}

/** Calcule la matrice monde 4×4 par colonnes d'une fiche d'instance. */
export function matriceInstanceDe(fiche: FicheInstance): Float32Array {
  const m = new Float32Array(16);
  const x = nombreFini(fiche.x, 0);
  const y = nombreFini(fiche.y, 0);
  const z = nombreFini(fiche.z, 0);
  const rx = nombreFini(fiche.rx, 0);
  const ry = fiche.ry !== undefined ? nombreFini(fiche.ry, 0) : nombreFini(fiche.rotation, 0);
  const rz = nombreFini(fiche.rz, 0);
  const e = nombreFini(fiche.echelle, 1);
  ecrireMatriceInstance(m, 0, x, y, z, rx, ry, rz, e);
  return m;
}

export interface OptionsElagage {
  portee?: number;
  seuilLointain?: number;
  centreLocal?: [number, number, number];
  rayonLocal?: number;
  profondeurZeroUn?: boolean;
  etatLod?: Uint8Array;
}

/**
 * Élague une liste de fiches par portée et frustum caméra, et sépare en indices proches (LOD 0)
 * et lointains (LOD 1) selon le seuil et la marge d'hystérésis.
 */
export function elaguerEtTrierInstances(
  fiches: readonly FicheInstance[],
  oeil: readonly [number, number, number],
  vp: ArrayLike<number>,
  options: OptionsElagage = {},
): { indicesProches: number[]; indicesLointains: number[] } {
  const portee = Math.max(0.1, options.portee ?? PORTEE_INSTANCES_DEFAUT);
  const seuil = options.seuilLointain ?? 0;
  const cl = options.centreLocal ?? [0, 0, 0];
  const rLocal = Math.max(0, options.rayonLocal ?? 1);
  const plans = extrairePlansFrustum(vp, options.profondeurZeroUn === true);
  const indicesProches: number[] = [];
  const indicesLointains: number[] = [];
  const mTemp = new Float32Array(16);

  for (let i = 0; i < fiches.length; i++) {
    const f = fiches[i];
    if (!f) continue;
    const x = nombreFini(f.x, 0);
    const y = nombreFini(f.y, 0);
    const z = nombreFini(f.z, 0);
    const rx = nombreFini(f.rx, 0);
    const ry = f.ry !== undefined ? nombreFini(f.ry, 0) : nombreFini(f.rotation, 0);
    const rz = nombreFini(f.rz, 0);
    const e = nombreFini(f.echelle, 1);
    ecrireMatriceInstance(mTemp, 0, x, y, z, rx, ry, rz, e);
    const cx = mTemp[0]! * cl[0] + mTemp[4]! * cl[1] + mTemp[8]! * cl[2] + mTemp[12]!;
    const cy = mTemp[1]! * cl[0] + mTemp[5]! * cl[1] + mTemp[9]! * cl[2] + mTemp[13]!;
    const cz = mTemp[2]! * cl[0] + mTemp[6]! * cl[1] + mTemp[10]! * cl[2] + mTemp[14]!;
    const rayon = rLocal * Math.abs(e);
    const dist = Math.hypot(cx - oeil[0], cy - oeil[1], cz - oeil[2]);
    if (dist - rayon > portee) continue;
    if (!sphereDansFrustum(plans, cx, cy, cz, rayon)) continue;
    if (seuil > 0) {
      const precedent = options.etatLod && i < options.etatLod.length ? (options.etatLod[i] === 0 ? undefined : options.etatLod[i] === 2) : undefined;
      const loin = choisirLod(dist, seuil, precedent);
      if (options.etatLod && i < options.etatLod.length) options.etatLod[i] = loin ? 2 : 1;
      if (loin) indicesLointains.push(i);
      else indicesProches.push(i);
    } else {
      indicesProches.push(i);
    }
  }
  return { indicesProches, indicesLointains };
}

export interface ResultatTamponLod {
  envoi: 'aucun' | 'partiel' | 'complet';
  nombre: number;
  octetsEnvoyes: number;
  plage?: { debut: number; compte: number };
  donnees: Float32Array;
}

export interface ResultatSynchronisation {
  proche: ResultatTamponLod;
  lointain: ResultatTamponLod;
  estStatique: boolean;
  matricesRecalculees: number;
}

function planifierEnvoi(
  nouveau: Float32Array,
  nbNouveau: number,
  precedent: Float32Array,
  nbPrecedent: number,
): ResultatTamponLod {
  if (nbNouveau === 0) {
    return { envoi: nbPrecedent === 0 ? 'aucun' : 'complet', nombre: 0, octetsEnvoyes: 0, donnees: nouveau };
  }
  if (nbNouveau !== nbPrecedent) {
    return { envoi: 'complet', nombre: nbNouveau, octetsEnvoyes: nbNouveau * 64, donnees: nouveau };
  }
  let debut = -1;
  let fin = -1;
  for (let i = 0; i < nbNouveau; i++) {
    const base = i * 16;
    let diff = false;
    for (let k = 0; k < 16; k++) {
      if (nouveau[base + k] !== precedent[base + k]) { diff = true; break; }
    }
    if (diff) {
      if (debut === -1) debut = i;
      fin = i;
    }
  }
  if (debut === -1) return { envoi: 'aucun', nombre: nbNouveau, octetsEnvoyes: 0, donnees: nouveau };
  const compte = fin - debut + 1;
  if (compte === nbNouveau) {
    return { envoi: 'complet', nombre: nbNouveau, octetsEnvoyes: nbNouveau * 64, donnees: nouveau };
  }
  return {
    envoi: 'partiel',
    nombre: nbNouveau,
    octetsEnvoyes: compte * 64,
    plage: { debut, compte },
    donnees: nouveau,
  };
}

/**
 * Synchroniseur incrémental d'un lot d'instances :
 * - sépare le cache statique des matrices sources des tampons visibles envoyés au GPU ;
 * - ne recalcule aucune matrice ni n'envoie aucun octet quand ni la liste ni la caméra n'ont changé ;
 * - détecte la plage minimale modifiée (mise à jour partielle `bufferSubData` / `UpdateSubresource` / offset Metal).
 */
export class SynchroniseurInstances {
  private capacite = 0;
  private nbSource = 0;
  private champs = new Float32Array(0);
  private matrices = new Float32Array(0);
  private etatLod = new Uint8Array(0);
  private estStatique = true;
  private initialise = false;

  private dernierVp = new Float32Array(16);
  private dernierOeil = new Float32Array(3);
  private dernierePortee = -1;
  private dernierSeuil = -1;

  private procheActuel = new Float32Array(0);
  private procheGpu = new Float32Array(0);
  private nbProcheGpu = 0;

  private lointainActuel = new Float32Array(0);
  private lointainGpu = new Float32Array(0);
  private nbLointainGpu = 0;

  private assurerCapacite(n: number): void {
    if (n <= this.capacite) return;
    let cap = Math.max(16, this.capacite);
    while (cap < n) cap *= 2;
    const nChamps = new Float32Array(cap * 7);
    const nMatrices = new Float32Array(cap * 16);
    const nLod = new Uint8Array(cap);
    nChamps.set(this.champs.subarray(0, this.nbSource * 7));
    nMatrices.set(this.matrices.subarray(0, this.nbSource * 16));
    nLod.set(this.etatLod.subarray(0, this.nbSource));
    this.champs = nChamps;
    this.matrices = nMatrices;
    this.etatLod = nLod;
    this.procheActuel = new Float32Array(cap * 16);
    this.procheGpu = new Float32Array(cap * 16);
    this.lointainActuel = new Float32Array(cap * 16);
    this.lointainGpu = new Float32Array(cap * 16);
    this.capacite = cap;
  }

  synchroniser(
    fiches: readonly FicheInstance[],
    oeil: readonly [number, number, number],
    vp: ArrayLike<number>,
    options: OptionsElagage = {},
  ): ResultatSynchronisation {
    const n = fiches.length;
    this.assurerCapacite(n);
    let recalculees = 0;
    const tailleChangee = n !== this.nbSource;

    for (let i = 0; i < n; i++) {
      const f = fiches[i];
      const x = f ? nombreFini(f.x, 0) : 0;
      const y = f ? nombreFini(f.y, 0) : 0;
      const z = f ? nombreFini(f.z, 0) : 0;
      const rx = f ? nombreFini(f.rx, 0) : 0;
      const ry = f ? (f.ry !== undefined ? nombreFini(f.ry, 0) : nombreFini(f.rotation, 0)) : 0;
      const rz = f ? nombreFini(f.rz, 0) : 0;
      const e = f ? nombreFini(f.echelle, 1) : 1;
      const b = i * 7;
      if (
        i >= this.nbSource ||
        this.champs[b] !== x ||
        this.champs[b + 1] !== y ||
        this.champs[b + 2] !== z ||
        this.champs[b + 3] !== rx ||
        this.champs[b + 4] !== ry ||
        this.champs[b + 5] !== rz ||
        this.champs[b + 6] !== e
      ) {
        this.champs[b] = x;
        this.champs[b + 1] = y;
        this.champs[b + 2] = z;
        this.champs[b + 3] = rx;
        this.champs[b + 4] = ry;
        this.champs[b + 5] = rz;
        this.champs[b + 6] = e;
        ecrireMatriceInstance(this.matrices, i * 16, x, y, z, rx, ry, rz, e);
        if (i >= this.nbSource) this.etatLod[i] = 0;
        recalculees++;
      }
    }
    this.nbSource = n;
    if (this.initialise && (tailleChangee || recalculees > 0)) this.estStatique = false;

    const portee = Math.max(0.1, options.portee ?? PORTEE_INSTANCES_DEFAUT);
    const seuil = options.seuilLointain ?? 0;
    let cameraChangee = !this.initialise || portee !== this.dernierePortee || seuil !== this.dernierSeuil;
    if (!cameraChangee) {
      for (let k = 0; k < 3; k++) if (Math.abs(this.dernierOeil[k]! - oeil[k]!) > 1e-6) { cameraChangee = true; break; }
    }
    if (!cameraChangee) {
      for (let k = 0; k < 16; k++) if (Math.abs(this.dernierVp[k]! - vp[k]!) > 1e-6) { cameraChangee = true; break; }
    }

    // Rien n'a changé : ni la liste, ni la caméra → 0 calcul, 0 transfert GPU.
    if (this.initialise && !tailleChangee && recalculees === 0 && !cameraChangee) {
      return {
        proche: { envoi: 'aucun', nombre: this.nbProcheGpu, octetsEnvoyes: 0, donnees: this.procheGpu },
        lointain: { envoi: 'aucun', nombre: this.nbLointainGpu, octetsEnvoyes: 0, donnees: this.lointainGpu },
        estStatique: this.estStatique,
        matricesRecalculees: 0,
      };
    }

    this.initialise = true;
    this.dernierOeil[0] = oeil[0];
    this.dernierOeil[1] = oeil[1];
    this.dernierOeil[2] = oeil[2];
    for (let k = 0; k < 16; k++) this.dernierVp[k] = vp[k]!;
    this.dernierePortee = portee;
    this.dernierSeuil = seuil;

    const cl = options.centreLocal ?? [0, 0, 0];
    const rLocal = Math.max(0, options.rayonLocal ?? 1);
    const plans = extrairePlansFrustum(vp, options.profondeurZeroUn === true);
    let nbProche = 0;
    let nbLointain = 0;

    for (let i = 0; i < n; i++) {
      const base = i * 16;
      const e = this.champs[i * 7 + 6]!;
      const cx = this.matrices[base]! * cl[0] + this.matrices[base + 4]! * cl[1] + this.matrices[base + 8]! * cl[2] + this.matrices[base + 12]!;
      const cy = this.matrices[base + 1]! * cl[0] + this.matrices[base + 5]! * cl[1] + this.matrices[base + 9]! * cl[2] + this.matrices[base + 13]!;
      const cz = this.matrices[base + 2]! * cl[0] + this.matrices[base + 6]! * cl[1] + this.matrices[base + 10]! * cl[2] + this.matrices[base + 14]!;
      const rayon = rLocal * Math.abs(e);
      const dist = Math.hypot(cx - oeil[0], cy - oeil[1], cz - oeil[2]);
      if (dist - rayon > portee) continue;
      if (!sphereDansFrustum(plans, cx, cy, cz, rayon)) continue;
      let loin = false;
      if (seuil > 0) {
        const prev = this.etatLod[i] === 0 ? undefined : this.etatLod[i] === 2;
        loin = choisirLod(dist, seuil, prev);
        this.etatLod[i] = loin ? 2 : 1;
      }
      if (loin) {
        this.lointainActuel.set(this.matrices.subarray(base, base + 16), nbLointain * 16);
        nbLointain++;
      } else {
        this.procheActuel.set(this.matrices.subarray(base, base + 16), nbProche * 16);
        nbProche++;
      }
    }

    const resProche = planifierEnvoi(this.procheActuel, nbProche, this.procheGpu, this.nbProcheGpu);
    const resLointain = planifierEnvoi(this.lointainActuel, nbLointain, this.lointainGpu, this.nbLointainGpu);

    if (resProche.envoi !== 'aucun') {
      if (nbProche > 0) this.procheGpu.set(this.procheActuel.subarray(0, nbProche * 16));
      this.nbProcheGpu = nbProche;
    }
    if (resLointain.envoi !== 'aucun') {
      if (nbLointain > 0) this.lointainGpu.set(this.lointainActuel.subarray(0, nbLointain * 16));
      this.nbLointainGpu = nbLointain;
    }

    return {
      proche: resProche,
      lointain: resLointain,
      estStatique: this.estStatique,
      matricesRecalculees: recalculees,
    };
  }
}
