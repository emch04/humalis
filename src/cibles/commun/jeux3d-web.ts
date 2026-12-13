/**
 * La 3D sur le web et le bureau (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : le module
 * `humalis/jeux3d.js` du moteur, notre propre moteur de rendu sur WebGL 2 (approche A). Il lit les modèles
 * convertis à la compilation (.hmod, src/ri/modeles.ts), joue leurs animations (nœuds et squelettes, ceux-ci
 * calculés sur le processeur), dessine cubes, sphères et plans, éclaire avec le soleil, 8 lumières et la lumière
 * ambiante (src/cibles/commun/nuanceurs.ts), et répond au doigt, à la souris et aux sons placés.
 *
 * Repère : des mètres, y vers le haut (celui du glTF) ; angles en degrés ; rotation en y, puis x, puis z.
 */
import type { NoeudVue, Valeur } from '../../ri/types.js';
import type { FormeRI, MateriauRI, SceneRI } from '../../ri/jeux.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import { CASCADES_OMBRES, CIEL, GLSL_CIEL_PIXELS, GLSL_CIEL_SOMMETS, GLSL_COPIE_PIXELS, GLSL_COPIE_SOMMETS, GLSL_OMBRE_PIXELS, GLSL_OMBRE_PIXELS_DECOUPE, GLSL_OMBRE_SOMMETS, GLSL_OMBRE_SOMMETS_DECOUPE, GLSL_OMBRE_SOMMETS_INSTANCES, GLSL_OMBRE_SOMMETS_INSTANCES_DECOUPE, GLSL_OMBRE_SOMMETS_PEAU, GLSL_OMBRE_SOMMETS_PEAU_DECOUPE, GLSL_PIXELS, GLSL_PIXELS_R1, GLSL_SOMMETS, GLSL_SOMMETS_INSTANCES, GLSL_SOMMETS_INSTANCES_R1, GLSL_SOMMETS_PEAU, GLSL_SOMMETS_PEAU_R1, GLSL_SOMMETS_R1, LUMIERES_MAX, OS_MAX, TAILLE_MATIERE, TAILLE_OMBRE } from './nuanceurs.js';
import { MARGE_LOD, PORTEE_INSTANCES_DEFAUT } from './instances3d.js';
import { BUDGET_ENVOI_GPU_MS, BUDGET_ENVOI_GPU_OCTETS, MARGE_DECHARGEMENT_ZONE, RAYON_DECOR, SEUIL_TRANCHE_TEXTURE } from './zones3d.js';
import type { TraduireJs } from './jeux-web.js';
import { vueDessusJs } from './vue-dessus.js';
import { filtrerMesures } from './mesures-scene.js';
import { FLOU_DEFAUT, GLSL_CIEL_PIXELS_HD, GLSL_COPIE_PIXELS_HD, GLSL_PIXELS_HD, GLSL_PIXELS_R1_HD, filtrerRealiste } from './rendu-realiste.js';
import { UNITES_SONDES, filtrerAccroche, versIndirecte } from './lumiere-indirecte.js';
import { LUMIERES_STUDIO_MAX, remplacementsStudio } from './lumieres-studio.js';
import { wgslSuitSoleil, BUDGET_SUIT, REGLAGES_SUIT, PONCTUELLES_SUIT, GROUPE_SUIT } from './suit-soleil.js';
import { versEcran } from './reflets-ecran.js';
import { RUGOSITE_VERNIS, TAILLE_MATIERE_FINE, remplacementsFines } from './matieres-fines.js';
import { remplacementsVent } from './vent.js';
import { GLSL_EAU_PIXELS_HD_VENT, GLSL_EAU_PIXELS_VENT, GLSL_EAU_SOMMETS_VENT } from './eau.js';
import { nomLumiereScene } from '../../ri/lumiere/hlum.js';
import { CASES_EAU, GLSL_EAU_PIXELS, GLSL_EAU_PIXELS_HD, GLSL_EAU_SOMMETS } from './eau.js';
import { GLSL_RAYONS_PIXELS, glslRayonsComposition } from './rayons.js';
import { UNITES_LIEUX, versReflets } from './reflets.js';

/** Les noms que le module exporte : une variable du programme ne peut pas les cacher. */
export const NOMS_JEUX3D = ['scene3dHumalis', 'jeuTournerCamera', 'jeuObjetTouche', 'jeuHauteurTerrain', 'jeuZoneChargee'];

const chaine = (t: string) => JSON.stringify(t);

const JEUX3D_JS_SOURCE = String.raw`// Produit par Humalis : la 3D (modèles glTF convertis, formes, terrains, lumières, caméra), dessinée avec WebGL 2.
import { effet, nettoyer, signal, signalerErreur } from './moteur.js';
import { sinusExactHumalis, cosinusExactHumalis, tangenteExactHumalis, arcCosinusExactHumalis, atan2ExactHumalis, puissanceExacteHumalis } from './outils.js'; // @!cinema
import { sinusExactHumalis, cosinusExactHumalis, tangenteExactHumalis, arcCosinusExactHumalis, arcTangenteExactHumalis, atan2ExactHumalis, puissanceExacteHumalis } from './outils.js'; // @cinema
import { tic, definirEcouteur, sonsScene3d, caseVueDessus, vueDeLaScene } from './jeux.js';
import { DESSINS } from './dessins3d.js';
import { enregistrerImageMesures, enregistrerActifsMesures, attacherBandeauMesures } from './mesures.js'; // @mesures
import { enregistrerR3Mesures } from './mesures.js'; // @r3mesures
import { chaineRealiste, hauteDynamiquePossible } from './realiste.js'; // @realiste
${vueDessusJs()}
let chargeurKtx2 = null;
export function definirChargeurKtx2(fn) { chargeurKtx2 = fn; }
/** Les cartes navigables (niveau 5F, chemins.js) : la scène les charge, ses morceaux ajoutent et retirent leurs tuiles. */
let navigationHumalis = null;
export function definirNavigation(n) { navigationHumalis = n; }
const terrainsRevision = typeof signal === 'function' ? signal(0) : { v: 0 };
const zonesRevision = typeof signal === 'function' ? signal(0) : { v: 0 };
const zonesChargees = new Map();

/** « si la zone "village" est chargee : » (niveau 5E, phrase 48). */
export function jeuZoneChargee(nom) {
  void zonesRevision.v;
  return zonesChargees.get(nom) === true;
}

// ─── Décodage hors fil principal via Web Worker (.hmod, .hterr, .hscene) ───
function verifierEnteteBinaire(octets, magicAttendu, nomFormat, adresse) {
  if (!(octets instanceof ArrayBuffer) || octets.byteLength < 12) {
    throw new Error('« ' + adresse + ' » ne se lit pas : fichier ' + nomFormat + ' incomplet.');
  }
  const vue = new DataView(octets);
  if (vue.getUint32(0, false) !== magicAttendu) {
    throw new Error('« ' + adresse + ' » n’est pas un fichier ' + nomFormat + ' converti par Humalis.');
  }
  const longueur = vue.getUint32(8, true);
  if (longueur <= 0 || longueur > octets.byteLength - 12) {
    throw new Error('« ' + adresse + ' » ne se lit pas : en-tête ' + nomFormat + ' tronqué.');
  }
  let json;
  try {
    json = JSON.parse(new TextDecoder().decode(new Uint8Array(octets, 12, longueur)));
  } catch {
    throw new Error('« ' + adresse + ' » ne se lit pas : métadonnées ' + nomFormat + ' invalides.');
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error('« ' + adresse + ' » ne se lit pas : structure ' + nomFormat + ' invalide.');
  }
  return { json, debut: 12 + longueur };
}

function trancheBinaire(TypeTab, tailleElt, octets, debut, paire, adresse) {
  if (!Array.isArray(paire) || paire.length < 2) {
    throw new Error('« ' + adresse + ' » ne se lit pas : table binaire invalide.');
  }
  const o = paire[0];
  const n = paire[1];
  if (!Number.isInteger(o) || !Number.isInteger(n) || o < 0 || n < 0 || o > octets.byteLength - debut || n * tailleElt > octets.byteLength - debut - o || (debut + o) % tailleElt !== 0) {
    throw new Error('« ' + adresse + ' » ne se lit pas : tranche binaire hors limites.');
  }
  return new TypeTab(octets, debut + o, n);
}

let workerDecodage = null;
let workerId = 0;
const workerPromesses = new Map();
const SOURCE_WORKER_DECODAGE =
  'self.onmessage = function(e) {' +
  '  var d = e.data;' +
  '  try {' +
  '    var buf = d.octets;' +
  '    if (!(buf instanceof ArrayBuffer) || buf.byteLength < 12) throw new Error("fichier binaire incomplet");' +
  '    var vue = new DataView(buf);' +
  '    var magic = vue.getUint32(0, false);' +
  '    var magics = { hscene: 0x4853434e, hmod: 0x484d4f44, hterr: 0x48544552 };' +
  '    var attendu = magics[d.genre];' +
  '    if (!attendu || magic !== attendu) throw new Error("en-tête binaire invalide");' +
  '    var len = vue.getUint32(8, true);' +
  '    if (len <= 0 || len > buf.byteLength - 12) throw new Error("en-tête binaire tronqué");' +
  '    var json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, len)));' +
  '    if (d.genre === "hscene") self.postMessage({ id: d.id, json: json });' +
  '    else self.postMessage({ id: d.id, json: json, octets: buf }, [buf]);' +
  '  } catch (err) {' +
  '    self.postMessage({ id: d.id, erreur: err && err.message ? err.message : "fichier binaire invalide" });' +
  '  }' +
  '};';

function obtenirWorkerDecodage() {
  if (workerDecodage !== null) return workerDecodage || undefined;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    workerDecodage = false;
    return undefined;
  }
  try {
    const url = URL.createObjectURL(new Blob([SOURCE_WORKER_DECODAGE], { type: 'application/javascript' }));
    const w = new Worker(url);
    w.onmessage = (e) => {
      const p = workerPromesses.get(e.data.id);
      if (!p) return;
      workerPromesses.delete(e.data.id);
      if (e.data.erreur) p.rejeter(new Error(e.data.erreur));
      else p.resoudre(e.data);
    };
    w.onerror = () => {
      workerDecodage = false;
    };
    workerDecodage = w;
    return w;
  } catch {
    workerDecodage = false;
    return undefined;
  }
}

function decoderEnArrierePlan(genre, octets, adresse) {
  const w = obtenirWorkerDecodage();
  if (!w) {
    return Promise.resolve().then(() => {
      if (genre === 'hscene') return { json: lireHscene(octets, adresse) };
      const magics = { hmod: [0x484d4f44, 'HMOD'], hterr: [0x48544552, 'HTER'] };
      const info = magics[genre];
      if (!info) throw new Error('« ' + adresse + ' » ne se lit pas : format inconnu.');
      const { json } = verifierEnteteBinaire(octets, info[0], info[1], adresse);
      return { json, octets };
    });
  }
  return new Promise((resoudre, rejeter) => {
    const id = ++workerId;
    workerPromesses.set(id, { resoudre, rejeter });
    w.postMessage({ id, genre, octets }, [octets]);
  });
}

/** Un morceau de scène converti (.hscene, HSCN v1, src/ri/hscene.ts). */
function lireHscene(octets, adresse) {
  return verifierEnteteBinaire(octets, 0x4853434e, 'HSCN', adresse).json;
}

function construireHmodDepuisJson(json, octets, adresse = 'modèle') {
  const vue = new DataView(octets);
  const longueur = vue.getUint32(8, true);
  if (!json || typeof json !== 'object' || Array.isArray(json) || octets.byteLength < 12 || longueur <= 0 || longueur > octets.byteLength - 12) {
    throw new Error('« ' + adresse + ' » ne se lit pas : modèle binaire invalide.');
  }
  const debut = 12 + longueur;
  const f = (paire) => trancheBinaire(Float32Array, 4, octets, debut, paire, adresse);
  const e = (paire) => trancheBinaire(Uint32Array, 4, octets, debut, paire, adresse);
  const maillages = Array.isArray(json.maillages) ? json.maillages : [];
  const peauxBrut = Array.isArray(json.peaux) ? json.peaux : [];
  const anims = Array.isArray(json.animations) ? json.animations : [];
  const imgs = Array.isArray(json.images) ? json.images : [];
  const noeuds = Array.isArray(json.noeuds) ? json.noeuds : [];
  const racines = Array.isArray(json.racines) ? json.racines : [];
  for (const r of racines) {
    if (!Number.isInteger(r) || r < 0 || r >= noeuds.length) throw new Error('« ' + adresse + ' » ne se lit pas : racine de nœud invalide.');
  }
  const etat = new Uint8Array(noeuds.length);
  const pile = [];
  for (const r of racines) {
    if (etat[r] === 0) pile.push([r, false]);
    while (pile.length > 0) {
      const [idx, sortie] = pile.pop();
      if (sortie) { etat[idx] = 2; continue; }
      if (etat[idx] === 1) throw new Error('« ' + adresse + ' » ne se lit pas : hiérarchie de nœuds cyclique.');
      if (etat[idx] !== 0) continue;
      etat[idx] = 1;
      pile.push([idx, true]);
      const enfants = Array.isArray(noeuds[idx]?.enfants) ? noeuds[idx].enfants : [];
      for (const enf of enfants) {
        if (!Number.isInteger(enf) || enf < 0 || enf >= noeuds.length || etat[enf] === 1) {
          throw new Error('« ' + adresse + ' » ne se lit pas : lien de nœud invalide.');
        }
        if (etat[enf] === 0) pile.push([enf, false]);
      }
    }
  }
  return {
    ...json,
    noeuds,
    racines,
    primitives: maillages.map((liste) => liste.map((p) => ({ ...p, P: f(p.positions), N: f(p.normales), U: f(p.uvs), U2: p.uvs2 ? f(p.uvs2) : null, I: e(p.indices), J: p.articulations ? f(p.articulations) : null, W: p.poids ? f(p.poids) : null }))), // @!vent
    primitives: maillages.map((liste) => liste.map((p) => ({ ...p, P: f(p.positions), N: f(p.normales), U: f(p.uvs), U2: p.uvs2 ? f(p.uvs2) : null, I: e(p.indices), J: p.articulations ? f(p.articulations) : null, W: p.poids ? f(p.poids) : null, PL: p.plie ? f(p.plie) : null }))), // @vent
    inverses: peauxBrut.map((s) => f(s.inverses)),
    pistes: anims.map((a) => ({ ...a, canaux: (Array.isArray(a.canaux) ? a.canaux : []).map((c) => ({ ...c, T: f(c.temps), V: f(c.valeurs) })) })),
    blobs: typeof Blob === 'undefined' ? [] : imgs.map((im) => new Blob([trancheBinaire(Uint8Array, 1, octets, debut, [im?.debut, im?.longueur], adresse)], { type: im?.type || 'application/octet-stream' })),
  };
}

function construireHterrDepuisJson(json, octets, adresse = 'terrain') {
  const vue = new DataView(octets);
  const longueur = vue.getUint32(8, true);
  if (!json || typeof json !== 'object' || Array.isArray(json) || octets.byteLength < 12 || longueur <= 0 || longueur > octets.byteLength - 12) {
    throw new Error('« ' + adresse + ' » ne se lit pas : terrain binaire invalide.');
  }
  const debut = 12 + longueur;
  const cols = json.colonnes;
  const ligs = json.lignes;
  if (!Number.isInteger(cols) || !Number.isInteger(ligs) || cols < 2 || cols > 8192 || ligs < 2 || ligs > 8192) {
    throw new Error('« ' + adresse + ' » ne se lit pas : dimensions de terrain invalides.');
  }
  const hauteurs = trancheBinaire(Float32Array, 4, octets, debut, json.hauteurs, adresse);
  const normales = trancheBinaire(Float32Array, 4, octets, debut, json.normales, adresse);
  if (hauteurs.length < cols * ligs || normales.length < cols * ligs * 3) {
    throw new Error('« ' + adresse + ' » ne se lit pas : grille de terrain incomplète.');
  }
  return {
    colonnes: cols,
    lignes: ligs,
    largeurDefaut: json.largeurDefaut,
    profondeurDefaut: json.profondeurDefaut,
    hauteurDefaut: json.hauteurDefaut,
    origineDefaut: Array.isArray(json.origineDefaut) && json.origineDefaut.length >= 3 ? json.origineDefaut : [0, 0, 0],
    tailleTuile: Math.min(512, Math.max(4, json.tailleTuile ?? 16)),
    hauteurs,
    normales,
  };
}

const morceauxCaches = new Map();
function morceauDe(adresse, redessiner, racine = '/') {
  let entry = morceauxCaches.get(adresse);
  if (!entry) {
    entry = { pret: false, attente: [], formes: [] };
    morceauxCaches.set(adresse, entry);
    fetch(adresse).then((r) => {
      if (!r.ok) throw new Error('le morceau « ' + adresse + ' » est introuvable.');
      return r.arrayBuffer();
    }).then((octets) => decoderEnArrierePlan('hscene', octets, adresse)).then(({ json }) => {
      if (morceauxCaches.get(adresse) !== entry) return;
      entry.formes = (json.formes ?? []).map((f) => {
        const res = { ...f };
        if (res.m) res.m = racine + 'modeles/' + res.m;
        if (res.ml) res.ml = racine + 'modeles/' + res.ml;
        if (res.ht) res.ht = racine + 'terrains/' + res.ht;
        if (res.g === 'mods' && Array.isArray(res.src)) {
          res.src = res.src.map((t) => ({ x: t[0], y: t[1], z: t[2], rx: t[3], ry: t[4], rz: t[5], echelle: t[6] }));
        }
        if (res.g === 'natif' && res.reg) res.r = res.reg;
        return res;
      });
      entry.pret = true;
      for (const r of entry.attente.splice(0)) r();
    }).catch((erreur) => signalerErreur(erreur));
  }
  if (!entry.pret && redessiner && !entry.attente.includes(redessiner)) entry.attente.push(redessiner);
  return entry.pret ? entry : undefined;
}

const PAS = 1000 / 60;
const RAD = Math.PI / 180;

// ─── Les matrices (4 × 4, par colonnes) ───
const identite = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiplier(a, b) {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k];
  return r;
}
function depuisTRS(t, q, s) {
  const [x, y, z, w] = q;
  return [
    (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
/** Une rotation en degrés, appliquée en y, puis x, puis z : un quaternion. */
function quaternionDe(rx, ry, rz) {
  const q = (axe, a) => { const s = sinusExactHumalis((a * RAD) / 2); return [axe[0] * s, axe[1] * s, axe[2] * s, cosinusExactHumalis((a * RAD) / 2)]; };
  const m = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  return m(m(q([0, 1, 0], ry), q([1, 0, 0], rx)), q([0, 0, 1], rz));
}
function perspective(champ, rapport, pres, loin) {
  const f = 1 / tangenteExactHumalis((champ * RAD) / 2);
  return [f / rapport, 0, 0, 0, 0, f, 0, 0, 0, 0, (loin + pres) / (pres - loin), -1, 0, 0, (2 * loin * pres) / (pres - loin), 0];
}
function ortho(gauche, droite, bas, haut, pres, loin) {
  return [
    2 / (droite - gauche), 0, 0, 0,
    0, 2 / (haut - bas), 0, 0,
    0, 0, -2 / (loin - pres), 0,
    -(droite + gauche) / (droite - gauche), -(haut + bas) / (haut - bas), -(loin + pres) / (loin - pres), 1,
  ];
}
const add = (u, v) => [u[0] + v[0], u[1] + v[1], u[2] + v[2]];
const mulS = (u, s) => [u[0] * s, u[1] * s, u[2] * s];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const mix3 = (u, v, t) => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t];
/** Direction du soleil, lumière, ambiante et horizon (post-tonemap) selon l'heure (0 à 24). */
function etatCielPhysique(heure) {
  const h = ((nombre(heure, 12) % 24) + 24) % 24;
  const angle = ((h - 6) / 12) * Math.PI;
  const versSoleil = unite([cosinusExactHumalis(angle), sinusExactHumalis(angle), -0.35]);
  const dirLumiere = [-versSoleil[0], -versSoleil[1], -versSoleil[2]];
  const sh = versSoleil[1];
  const jour = clamp((sh + 0.05) / 0.35, 0, 1);
  const soir = clamp(1 - Math.abs(sh - 0.04) / 0.26, 0, 1);
  const couleurSoleil = mix3([1.0, 0.48, 0.16], [1.0, 0.96, 0.88], jour);
  const forceSoleil = 3.2 * clamp((sh + 0.03) / 0.25, 0, 1);
  const ambiante = mix3(mix3([0.04, 0.06, 0.12], [0.22, 0.28, 0.38], jour), [0.28, 0.18, 0.18], soir * 0.65);
  const horBrut = mix3(mix3([0.02, 0.035, 0.075], [0.76, 0.92, 1.12], jour), [1.45, 0.58, 0.22], soir * 0.78);
  const horizon = horBrut.map((c) => c / (c + 1));
  return { versSoleil, dirLumiere, couleurSoleil, forceSoleil, ambiante, horizon };
}
/** 3 cascades d'ombres autour de la caméra (tranches de 0.1 m jusqu'à la portée demandée). */
function matricesCascades(camera, rapport, dirSoleil, portee) {
  const p = Math.max(5, nombre(portee, 60));
  const coupes = [0.1, p * 0.15, p * 0.45, p];
  const avant = unite(sous(camera.cible, camera.oeil));
  let droite = croix(avant, [0, 1, 0]);
  if (Math.hypot(...droite) < 1e-6) droite = [1, 0, 0];
  droite = unite(droite);
  const haut = croix(droite, avant);
  const tanDemie = tangenteExactHumalis((camera.champ * RAD) / 2);
  const matrices = [];
  for (let k = 0; k < ${CASCADES_OMBRES}; k++) {
    const n = coupes[k], f = coupes[k + 1];
    const hn = n * tanDemie, wn = hn * rapport;
    const hf = f * tanDemie, wf = hf * rapport;
    const cn = add(camera.oeil, mulS(avant, n));
    const cf = add(camera.oeil, mulS(avant, f));
    const coins = [];
    for (const [c, hh, ww] of [[cn, hn, wn], [cf, hf, wf]]) {
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) coins.push(add(add(c, mulS(droite, sx * ww)), mulS(haut, sy * hh)));
    }
    const centre = coins.reduce((s, q) => add(s, q), [0, 0, 0]).map((v) => v / 8);
    let rayon = 0;
    for (const q of coins) rayon = Math.max(rayon, Math.hypot(...sous(q, centre)));
    rayon = Math.ceil(rayon * 16) / 16;
    const dist = rayon * 2.5 + 40;
    const oeilLum = sous(centre, mulS(dirSoleil, dist));
    const vueLum = regarder(oeilLum, centre);
    const proj = ortho(-rayon, rayon, -rayon, rayon, 0.5, dist + rayon * 2 + 40);
    // Stabilisation par texel : évite le scintillement des ombres quand la caméra bouge.
    const mat = multiplier(proj, vueLum);
    const pas = (2 * rayon) / ${TAILLE_OMBRE};
    const ox = (mat[12] * rayon) / pas, oy = (mat[13] * rayon) / pas;
    const dx = ((Math.round(ox) - ox) * pas) / rayon, dy = ((Math.round(oy) - oy) * pas) / rayon;
    mat[12] += dx; mat[13] += dy;
    matrices.push(mat);
  }
  return { matrices, coupes: [coupes[1], coupes[2], coupes[3], 0] };
}
const sous = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const point = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unite = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function regarder(oeil, cible) {
  const z = unite(sous(oeil, cible));
  let x = croix([0, 1, 0], z);
  if (Math.hypot(...x) < 1e-6) x = [1, 0, 0];
  x = unite(x);
  const y = croix(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -point(x, oeil), -point(y, oeil), -point(z, oeil), 1];
}
/** La matrice des normales : l'inverse transposée de la partie 3 × 3 (par colonnes). */
function normalesDe(m) {
  const [a, b, c, d, e, f, g, h, i] = [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]];
  const A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
  const det = a * A + b * B + c * C || 1;
  return [A / det, B / det, C / det, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det];
}
function inverser(m) {
  const r = new Array(16);
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12, b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06 || 1;
  r[0] = (a11 * b11 - a12 * b10 + a13 * b09) / det; r[1] = (a02 * b10 - a01 * b11 - a03 * b09) / det; r[2] = (a31 * b05 - a32 * b04 + a33 * b03) / det; r[3] = (a22 * b04 - a21 * b05 - a23 * b03) / det;
  r[4] = (a12 * b08 - a10 * b11 - a13 * b07) / det; r[5] = (a00 * b11 - a02 * b08 + a03 * b07) / det; r[6] = (a32 * b02 - a30 * b05 - a33 * b01) / det; r[7] = (a20 * b05 - a22 * b02 + a23 * b01) / det;
  r[8] = (a10 * b10 - a11 * b08 + a13 * b06) / det; r[9] = (a01 * b08 - a00 * b10 - a03 * b06) / det; r[10] = (a30 * b04 - a31 * b02 + a33 * b00) / det; r[11] = (a21 * b02 - a20 * b04 - a23 * b00) / det;
  r[12] = (a11 * b07 - a10 * b09 - a12 * b06) / det; r[13] = (a00 * b09 - a01 * b07 + a02 * b06) / det; r[14] = (a31 * b01 - a30 * b03 - a32 * b00) / det; r[15] = (a20 * b03 - a21 * b01 + a22 * b00) / det;
  return r;
}
const nombre = (v, defaut = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : defaut);

// ─── Les couleurs ───
const COULEUR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const signalees = new Set();
/** "#rrggbb" en couleur linéaire (les calculs de lumière se font sans la courbe de l'écran). */
function lineaire(c, defaut) {
  if (c === undefined || c === null) return defaut;
  if (!COULEUR.test(String(c))) {
    if (!signalees.has(c)) { signalees.add(c); signalerErreur(new Error('« ' + c + ' » n’est pas une couleur : écrivez "#e63946" (ou "#e34").')); }
    return defaut;
  }
  let h = String(c).slice(1);
  if (h.length === 3) h = h.replace(/./g, (x) => x + x);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => puissanceExacteHumalis(v / 255, 2.2));
}

// ─── Les géométries : cube, sphère et plan, de taille 1, centrés ───
function geometrieCube() {
  const faces = [[[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]]];
  const p = [], n = [], u = [], i = [];
  faces.forEach(([nn, x, y], f) => {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      p.push(...[0, 1, 2].map((k) => (nn[k] + a * x[k] + b * y[k]) / 2));
      n.push(...nn);
      u.push((a + 1) / 2, (1 - b) / 2);
    }
    i.push(f * 4, f * 4 + 1, f * 4 + 2, f * 4, f * 4 + 2, f * 4 + 3);
  });
  return { p, n, u, i };
}
function geometrieSphere() {
  const p = [], n = [], u = [], i = [];
  const L = 32, H = 16;
  for (let y = 0; y <= H; y++) for (let x = 0; x <= L; x++) {
    const t = (y / H) * Math.PI, f = (x / L) * Math.PI * 2;
    const v = [sinusExactHumalis(t) * cosinusExactHumalis(f), cosinusExactHumalis(t), -sinusExactHumalis(t) * sinusExactHumalis(f)];
    p.push(...v); n.push(...v); u.push(x / L, y / H);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) { const a = y * (L + 1) + x, b = a + L + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
  return { p, n, u, i };
}
const geometriePlan = () => ({ p: [-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], n: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], u: [0, 1, 1, 1, 1, 0, 0, 0], i: [0, 1, 2, 0, 2, 3] });

// ─── Les modèles (.hmod, src/ri/modeles.ts) ───
/** Un modèle converti : ses listes de nombres lues en place, ses animations, ses images en Blob. */
function lireHmod(octets, adresse) {
  const { json } = verifierEnteteBinaire(octets, 0x484d4f44, 'HMOD', adresse);
  return construireHmodDepuisJson(json, octets, adresse);
}
const modeles = new Map();
/** Un ciel panoramique converti (.hciel, src/ri/ciels.ts) : fond cube + reflets préfiltrés + horizon + ambiante. */
function lireHciel(octets, adresse) {
  const { json, debut } = verifierEnteteBinaire(octets, 0x48434945, 'HCIE', adresse);
  if (!Number.isInteger(json.tailleFond) || json.tailleFond < 1 || json.tailleFond > 4096 ||
      !Number.isInteger(json.tailleReflets) || json.tailleReflets < 1 || json.tailleReflets > 4096 ||
      !Array.isArray(json.reflets) || json.reflets.length === 0 || json.reflets.length > 16 ||
      !Array.isArray(json.horizon) || json.horizon.length < 3 ||
      !Array.isArray(json.ambiante) || json.ambiante.length < 3) {
    throw new Error('« ' + adresse + ' » ne se lit pas : ciel invalide.');
  }
  const tranche = (paire) => trancheBinaire(Uint8Array, 1, octets, debut, paire, adresse);
  const fond = tranche(json.fond);
  const pasFond = json.tailleFond * json.tailleFond * 4;
  if (fond.byteLength < 6 * pasFond) throw new Error('« ' + adresse + ' » ne se lit pas : carte de ciel tronquée.');
  const reflets = json.reflets.map((paire, mip) => {
    const tab = tranche(paire);
    const t = Math.max(1, json.tailleReflets >> mip);
    if (tab.byteLength < 6 * t * t * 4) throw new Error('« ' + adresse + ' » ne se lit pas : reflets de ciel tronqués.');
    return tab;
  });
  return {
    tailleFond: json.tailleFond,
    fond,
    tailleReflets: json.tailleReflets,
    reflets,
    horizon: json.horizon,
    ambiante: json.ambiante,
  };
}
const cielsCaches = new Map();
function cielDe(adresse, redessiner) {
  let c = cielsCaches.get(adresse);
  if (!c) {
    c = { pret: false, attente: [] };
    cielsCaches.set(adresse, c);
    fetch(adresse).then((r) => {
      if (!r.ok) throw new Error('le ciel « ' + adresse + ' » est introuvable.');
      return r.arrayBuffer();
    }).then((octets) => {
      Object.assign(c, lireHciel(octets, adresse), { pret: true });
      for (const r of c.attente.splice(0)) r();
    }).catch((erreur) => signalerErreur(erreur));
  }
  if (!c.pret && redessiner && !c.attente.includes(redessiner)) c.attente.push(redessiner);
  return c.pret ? c : undefined;
}
/** Un terrain converti à la compilation (.hterr, src/ri/terrain.ts) : grille de hauteurs + normales précalculées. */
function lireHterr(octets, adresse) {
  const { json } = verifierEnteteBinaire(octets, 0x48544552, 'HTER', adresse);
  return construireHterrDepuisJson(json, octets, adresse);
}
const terrainsCaches = new Map();
const placementsTerrains = new Map();
function terrainDe(adresse, redessiner) {
  let t = terrainsCaches.get(adresse);
  if (!t) {
    t = { pret: false, attente: [] };
    terrainsCaches.set(adresse, t);
    fetch(adresse).then((r) => {
      if (!r.ok) throw new Error('le terrain « ' + adresse + ' » est introuvable.');
      return r.arrayBuffer();
    }).then((octets) => decoderEnArrierePlan('hterr', octets, adresse)).then(({ json, octets }) => {
      if (terrainsCaches.get(adresse) !== t) return;
      Object.assign(t, construireHterrDepuisJson(json, octets), { pret: true });
      terrainsRevision.v++;
      for (const r of t.attente.splice(0)) r();
    }).catch((erreur) => signalerErreur(erreur));
  }
  if (!t.pret && redessiner && !t.attente.includes(redessiner)) t.attente.push(redessiner);
  return t.pret ? t : undefined;
}
/** Lecture bilinéaire identique sur toutes les plateformes : 0 hors du terrain. */
function hauteurBilineaire(t, p, x, z) {
  const cols = t.colonnes, rows = t.lignes, h = t.hauteurs;
  if (cols < 2 || rows < 2 || p.largeur <= 0 || p.profondeur <= 0) return 0;
  const u = (x - (p.ox - p.largeur / 2)) / p.largeur;
  const v = (z - (p.oz - p.profondeur / 2)) / p.profondeur;
  if (u < 0 || u > 1 || v < 0 || v > 1) return 0;
  const fx = u * (cols - 1), fz = v * (rows - 1);
  const x0 = Math.min(cols - 1, Math.max(0, Math.floor(fx)));
  const z0 = Math.min(rows - 1, Math.max(0, Math.floor(fz)));
  const x1 = Math.min(cols - 1, x0 + 1), z1 = Math.min(rows - 1, z0 + 1);
  const tx = fx - x0, tz = fz - z0;
  const h0 = h[z0 * cols + x0] + (h[z0 * cols + x1] - h[z0 * cols + x0]) * tx;
  const h1 = h[z1 * cols + x0] + (h[z1 * cols + x1] - h[z1 * cols + x0]) * tx;
  return p.oy + (h0 + (h1 - h0) * tz) * p.hauteur;
}
/** « hauteur du terrain "vallee.png" a x, z » : altitude exacte en mètres, 0 hors du terrain. */
export function jeuHauteurTerrain(fichier, x, z) {
  void terrainsRevision.v;
  const info = placementsTerrains.get(fichier);
  const url = info?.url ?? ('/terrains/' + String(fichier).replace(/^(\.\/)+/, '').replace(/^images\//, '') + '.hterr');
  const t = terrainDe(url);
  if (!t) return 0;
  const p = info ?? { ox: t.origineDefaut[0], oy: t.origineDefaut[1], oz: t.origineDefaut[2], largeur: t.largeurDefaut, profondeur: t.profondeurDefaut, hauteur: t.hauteurDefaut };
  return hauteurBilineaire(t, p, nombre(x), nombre(z));
}
/** Construit les tuiles LOD + jupes (sans fissures entre niveaux de détail) d'un terrain. */
function construireTuilesWeb(gl, t, p) {
  const cols = t.colonnes, rows = t.lignes, hauteurs = t.hauteurs, normales = t.normales;
  const taille = Math.max(4, t.tailleTuile ?? 16);
  const nbX = Math.max(1, Math.ceil((cols - 1) / taille));
  const nbZ = Math.max(1, Math.ceil((rows - 1) / taille));
  const sx = t.largeurDefaut / Math.max(1e-6, p.largeur);
  const sy = p.hauteur / Math.max(1e-6, t.hauteurDefaut);
  const sz = t.profondeurDefaut / Math.max(1e-6, p.profondeur);
  const normaleA = (ix, iz) => {
    const o = (iz * cols + ix) * 3;
    const nx = normales[o] * sx * sy, ny = normales[o + 1], nz = normales[o + 2] * sz * sy;
    const len = Math.hypot(nx, ny, nz) || 1;
    return [nx / len, ny / len, nz / len];
  };
  const tuiles = [];
  for (let tz = 0; tz < nbZ; tz++) {
    const z0 = tz * taille, z1 = Math.min(rows - 1, z0 + taille);
    for (let tx = 0; tx < nbX; tx++) {
      const x0 = tx * taille, x1 = Math.min(cols - 1, x0 + taille);
      const pasListe = [1];
      if (x1 - x0 >= 2 && z1 - z0 >= 2) pasListe.push(2);
      if (x1 - x0 >= 4 && z1 - z0 >= 4) pasListe.push(4);
      let hMin = Infinity, hMax = -Infinity;
      for (let iz = z0; iz <= z1; iz++) for (let ix = x0; ix <= x1; ix++) {
        const hy = p.oy + hauteurs[iz * cols + ix] * p.hauteur;
        if (hy < hMin) hMin = hy;
        if (hy > hMax) hMax = hy;
      }
      const jupe = Math.max(1.0, p.hauteur * 0.05, (hMax - hMin) * 0.5);
      const lods = pasListe.map((pas) => {
        const xs = [], zs = [];
        for (let ix = x0; ix < x1; ix += pas) xs.push(ix); xs.push(x1);
        for (let iz = z0; iz < z1; iz += pas) zs.push(iz); zs.push(z1);
        const nxC = xs.length, nzC = zs.length;
        const pos = [], norm = [], uv = [], idx = [];
        const pousser = (ix, iz, dy) => {
          const u = ix / (cols - 1), v = iz / (rows - 1);
          const nn = normaleA(ix, iz);
          pos.push(p.ox - p.largeur / 2 + u * p.largeur, p.oy + hauteurs[iz * cols + ix] * p.hauteur - dy, p.oz - p.profondeur / 2 + v * p.profondeur);
          norm.push(nn[0], nn[1], nn[2]);
          uv.push(u, v);
        };
        for (let j = 0; j < nzC; j++) for (let i = 0; i < nxC; i++) pousser(xs[i], zs[j], 0);
        for (let j = 0; j < nzC - 1; j++) for (let i = 0; i < nxC - 1; i++) {
          const a = j * nxC + i, b = a + 1, c = a + nxC, d = c + 1;
          idx.push(a, c, b, b, c, d);
        }
        const nbSurface = idx.length;
        const bord = (pts) => {
          const base = pos.length / 3;
          for (const [i, j] of pts) pousser(xs[i], zs[j], jupe);
          for (let k = 0; k < pts.length - 1; k++) {
            const s0 = pts[k][1] * nxC + pts[k][0], s1 = pts[k + 1][1] * nxC + pts[k + 1][0];
            idx.push(s0, s1, base + k, s1, base + k + 1, base + k);
          }
        };
        bord(xs.map((_, i) => [i, 0]));
        bord(xs.map((_, i) => [nxC - 1 - i, nzC - 1]));
        bord(zs.map((_, j) => [0, nzC - 1 - j]));
        bord(zs.map((_, j) => [nxC - 1, j]));
        return { ...tamponDe(gl, { p: pos, n: norm, u: uv, i: idx }), nSurface: nbSurface };
      });
      const cx = p.ox - p.largeur / 2 + (((x0 + x1) * 0.5) / (cols - 1)) * p.largeur;
      const cz = p.oz - p.profondeur / 2 + (((z0 + z1) * 0.5) / (rows - 1)) * p.profondeur;
      tuiles.push({ centre: [cx, (hMin + hMax) * 0.5, cz], lods });
    }
  }
  return tuiles;
}
/** Le modèle à cette adresse : lu une fois ; undefined tant qu'il arrive. */
function modeleDe(adresse, redessiner) {
  let m = modeles.get(adresse);
  if (!m) {
    m = { pret: false, attente: [] };
    modeles.set(adresse, m);
    fetch(adresse).then((r) => {
      if (!r.ok) throw new Error('le modèle « ' + adresse + ' » est introuvable.');
      return r.arrayBuffer();
    }).then((octets) => decoderEnArrierePlan('hmod', octets, adresse)).then(({ json, octets }) => {
      if (modeles.get(adresse) !== m) return;
      Object.assign(m, construireHmodDepuisJson(json, octets), { pret: true });
      for (const r of m.attente.splice(0)) r();
    }).catch((erreur) => signalerErreur(erreur));
  }
  if (!m.pret && redessiner && !m.attente.includes(redessiner)) m.attente.push(redessiner);
  return m.pret ? m : undefined;
}

/** Plus court chemin sphérique (slerp) entre deux quaternions normalisés. */
function slerpQuat(q1, q2, frac) {
  let d = q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3];
  let b0 = q2[0], b1 = q2[1], b2 = q2[2], b3 = q2[3];
  if (d < 0) { b0 = -b0; b1 = -b1; b2 = -b2; b3 = -b3; d = -d; }
  d = Math.min(1, d);
  let w1 = 1 - frac, w2 = frac;
  if (d < 0.9995) {
    const o = arcCosinusExactHumalis(d), so = sinusExactHumalis(o);
    w1 = sinusExactHumalis((1 - frac) * o) / so;
    w2 = sinusExactHumalis(frac * o) / so;
  }
  const qx = q1[0] * w1 + b0 * w2, qy = q1[1] * w1 + b1 * w2, qz = q1[2] * w1 + b2 * w2, qw = q1[3] * w1 + b3 * w2;
  const len = Math.hypot(qx, qy, qz, qw) || 1;
  return [qx / len, qy / len, qz / len, qw / len];
}

/** Pose locale (t, r, s ou matrice fixe m) de chaque nœud à ce temps local d'une animation. */
function echantillonnerPose(m, nomAnimation, tempsLocal, boucle = true) {
  const locaux = m.noeuds.map((n) => (n.m ? { m: n.m } : { t: [...n.t], r: [...n.r], s: [...n.s] }));
  const piste = nomAnimation === undefined ? undefined : m.pistes.find((p) => p.nom === nomAnimation);
  if (nomAnimation !== undefined && !piste && !signalees.has('anim:' + nomAnimation)) {
    signalees.add('anim:' + nomAnimation);
    signalerErreur(new Error('le modèle n’a pas d’animation « ' + nomAnimation + ' ». Animations : ' + (m.pistes.map((p) => p.nom).join(', ') || 'aucune') + '.'));
  }
  if (piste && piste.duree > 0) {
    const t = boucle ? (((tempsLocal % piste.duree) + piste.duree) % piste.duree) : clamp(tempsLocal, 0, piste.duree);
    for (const c of piste.canaux) {
      const local = locaux[c.noeud];
      if (!local || local.m || c.T.length === 0) continue;
      const T = c.T, V = c.V, k = c.chemin === 'r' ? 4 : 3;
      let i = 0, j = 0, frac = 0;
      if (t <= T[0]) {
        i = 0; j = 0; frac = 0;
      } else if (t >= T[T.length - 1]) {
        i = T.length - 1; j = i; frac = 0;
      } else {
        while (i < T.length - 1 && T[i + 1] <= t) i++;
        j = Math.min(i + 1, T.length - 1);
        frac = T[j] > T[i] && !c.marche ? clamp((t - T[i]) / (T[j] - T[i]), 0, 1) : 0;
      }
      const vA = Array.from(V.subarray(i * k, i * k + k));
      const vB = Array.from(V.subarray(j * k, j * k + k));
      if (k === 4) local.r = slerpQuat(vA, vB, frac);
      else local[c.chemin] = [vA[0] + (vB[0] - vA[0]) * frac, vA[1] + (vB[1] - vA[1]) * frac, vA[2] + (vB[2] - vA[2]) * frac];
    }
  }
  return locaux;
}

/** Mélange deux poses locales (quaternions par slerp, translations et échelles linéaires) par facteur dans 0..1. */
function melangerPoses(pose1, pose2, facteur) {
  const f = clamp(nombre(facteur, 0), 0, 1);
  return pose1.map((p1, idx) => {
    const p2 = pose2[idx];
    if (!p2 || p1.m || p2.m) return p1.m ? { m: p1.m } : { t: [...p1.t], r: [...p1.r], s: [...p1.s] };
    return {
      t: mix3(p1.t, p2.t, f),
      r: slerpQuat(p1.r, p2.r, f),
      s: mix3(p1.s, p2.s, f),
    };
  });
}

/** Matrices mondes de tous les nœuds à partir des poses locales. */
function matricesMondes(m, locaux) {
  const mondes = new Array(m.noeuds.length).fill(identite());
  const visites = new Uint8Array(m.noeuds.length);
  const pile = [];
  for (const r of m.racines) {
    if (Number.isInteger(r) && r >= 0 && r < m.noeuds.length) pile.push([r, identite()]);
  }
  while (pile.length > 0) {
    const [i, parent] = pile.pop();
    if (visites[i]) continue;
    visites[i] = 1;
    const l = locaux[i];
    const mat = multiplier(parent, l.m ?? depuisTRS(l.t, l.r, l.s));
    mondes[i] = mat;
    const enfants = m.noeuds[i]?.enfants ?? [];
    for (const e of enfants) {
      if (Number.isInteger(e) && e >= 0 && e < m.noeuds.length && !visites[e]) pile.push([e, mat]);
    }
  }
  return mondes;
}

/** Les matrices des nœuds d'un modèle, à ce moment de cette animation (en boucle). */
function posesDe(m, nomAnimation, temps) {
  return matricesMondes(m, echantillonnerPose(m, nomAnimation, temps, true));
}

/** Évalue l'état d'animation d'une instance de modèle (fondu, mélange, sans boucle, vitesse) sur un pas dt. */
function evaluerModele(m, f, dt, etatAnim) {
  const boucle = !f.sb;
  const vitesse = f.va !== undefined && nombre(f.va, 1) > 0 ? nombre(f.va, 1) : 1;
  const dureeFondu = f.fd !== undefined ? Math.max(0, nombre(f.fd, 0)) : 0;
  const estMelange = f.m1 !== undefined && f.m2 !== undefined;
  const cleCible = estMelange ? 'mel:' + String(f.m1) + '\0' + String(f.m2) : 'anim:' + (f.a === undefined ? '' : String(f.a));
  const pasSec = Math.max(0, nombre(dt, 0));
  if (etatAnim.cle === undefined) {
    etatAnim.cle = cleCible;
    etatAnim.temps = 0;
    etatAnim.fonduPose = null;
    etatAnim.fonduDuree = 0;
    etatAnim.fonduEcoule = 0;
  } else if (cleCible !== etatAnim.cle) {
    if (dureeFondu > 0 && etatAnim.dernierePose) {
      etatAnim.fonduPose = etatAnim.dernierePose;
      etatAnim.fonduDuree = dureeFondu;
      etatAnim.fonduEcoule = 0;
    } else {
      etatAnim.fonduPose = null;
      etatAnim.fonduDuree = 0;
      etatAnim.fonduEcoule = 0;
    }
    etatAnim.cle = cleCible;
    etatAnim.temps = 0;
  } else {
    etatAnim.temps += pasSec * vitesse;
    if (etatAnim.fonduPose) {
      etatAnim.fonduEcoule += pasSec;
      if (etatAnim.fonduEcoule >= etatAnim.fonduDuree) etatAnim.fonduPose = null;
    }
  }
  let pose;
  if (estMelange) {
    const p1 = echantillonnerPose(m, String(f.m1), etatAnim.temps, boucle);
    const p2 = echantillonnerPose(m, String(f.m2), etatAnim.temps, boucle);
    pose = melangerPoses(p1, p2, clamp(nombre(f.mf, 0), 0, 1));
  } else {
    pose = echantillonnerPose(m, f.a === undefined ? undefined : String(f.a), etatAnim.temps, boucle);
  }
  if (etatAnim.fonduPose) {
    const alpha = etatAnim.fonduDuree > 0 ? clamp(etatAnim.fonduEcoule / etatAnim.fonduDuree, 0, 1) : 1;
    pose = melangerPoses(etatAnim.fonduPose, pose, alpha);
  }
  etatAnim.dernierePose = pose;
  return matricesMondes(m, pose);
}

/** Les sommets et les triangles d'un modèle au repos, ou la grille d'un terrain (niveau 4/5C) ; undefined tant qu'il arrive. */
function geometrieDe(f, redessiner) {
  if (f.g === 'terrain' && f.ht) return terrainDe(f.ht, redessiner);
  const m = f.m ? modeleDe(f.m, redessiner) : undefined;
  if (!m) return undefined;
  if (m.geometrie) return m.geometrie;
  const mondes = posesDe(m, undefined, 0);
  const points = [], indices = [];
  m.noeuds.forEach((noeud, i) => {
    if (noeud.maillage === undefined) return;
    const mat = noeud.peau !== undefined ? identite() : mondes[i];
    for (const p of m.primitives[noeud.maillage]) {
      const base = points.length / 3;
      for (let v = 0; v < p.P.length; v += 3) {
        const [x, y, z] = [p.P[v], p.P[v + 1], p.P[v + 2]];
        for (let l = 0; l < 3; l++) points.push(mat[l] * x + mat[4 + l] * y + mat[8 + l] * z + mat[12 + l]);
      }
      for (const k of p.I) indices.push(base + k);
    }
  });
  m.geometrie = { points: new Float32Array(points), indices: new Uint32Array(indices) };
  return m.geometrie;
}

/** Matrices d'os à plat (OS_MAX × 16 flottants = 8 Ko en std140) pour l'envoi vers la carte graphique. */
function matricesOs(m, indicePeau, mondes, cible) {
  const sortie = cible ?? new Float32Array(${OS_MAX} * 16);
  const s = m.peaux[indicePeau];
  const inv = m.inverses[indicePeau];
  const compte = Math.min(${OS_MAX}, s.articulations.length);
  for (let k = 0; k < compte; k++) {
    const os = multiplier(mondes[s.articulations[k]], Array.from(inv.subarray(k * 16, k * 16 + 16)));
    sortie.set(os, k * 16);
  }
  for (let k = compte; k < ${OS_MAX}; k++) {
    const o = k * 16;
    sortie.fill(0, o, o + 16);
    sortie[o] = 1; sortie[o + 5] = 1; sortie[o + 10] = 1; sortie[o + 15] = 1;
  }
  return sortie;
}

/** Déformation CPU équivalente au nuanceur de peau (référence géométrique et compatibilité d'essai). */
function peau(m, p, indicePeau, mondes) {
  const osPlat = matricesOs(m, indicePeau, mondes);
  const n = p.P.length / 3;
  const P = new Float32Array(p.P.length), N = new Float32Array(p.N.length);
  for (let v = 0; v < n; v++) {
    const mat = new Array(16).fill(0);
    let somme = 0;
    for (let k = 0; k < 4; k++) somme += p.W[v * 4 + k];
    const inv = somme > 0.0001 ? 1 / somme : 0;
    for (let k = 0; k < 4; k++) {
      const w = p.W[v * 4 + k] * inv;
      if (!w) continue;
      const idx = Math.min(${OS_MAX - 1}, Math.max(0, Math.floor(p.J[v * 4 + k] + 0.5)));
      const base = idx * 16;
      for (let c = 0; c < 16; c++) mat[c] += osPlat[base + c] * w;
    }
    const [x, y, z] = [p.P[v * 3], p.P[v * 3 + 1], p.P[v * 3 + 2]];
    const [nx, ny, nz] = [p.N[v * 3], p.N[v * 3 + 1], p.N[v * 3 + 2]];
    for (let l = 0; l < 3; l++) {
      P[v * 3 + l] = mat[l] * x + mat[4 + l] * y + mat[8 + l] * z + mat[12 + l];
      N[v * 3 + l] = mat[l] * nx + mat[4 + l] * ny + mat[8 + l] * nz;
    }
  }
  return { P, N };
}

// ─── Le rendu WebGL 2 ───
function programme(gl, sommets, pixels) {
  if (pixels.includes('uCouleursLumieres')) pixels = studioGlsl(pixels); // @studio
  const compiler = (genre, source) => {
    const s = gl.createShader(genre);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('le programme de dessin ne se compile pas : ' + gl.getShaderInfoLog(s));
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, compiler(gl.VERTEX_SHADER, sommets));
  gl.attachShader(p, compiler(gl.FRAGMENT_SHADER, pixels));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('le programme de dessin ne se lie pas : ' + gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nom = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, ''); u[nom] = gl.getUniformLocation(p, nom); }
  return { p, u }; // @!sources
  return { p, u, sommets, pixels }; // @sources
}
function tamponDe(gl, g) {
  const vao = gl.createVertexArray();
  const buffers = [];
  gl.bindVertexArray(vao);
  const attribut = (lieu, donnees, taille) => {
    const b = gl.createBuffer();
    buffers.push(b);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, donnees instanceof Float32Array ? donnees : new Float32Array(donnees), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(lieu);
    gl.vertexAttribPointer(lieu, taille, gl.FLOAT, false, 0, 0);
    return b;
  };
  attribut(0, g.p, 3);
  attribut(1, g.n, 3);
  // Les programmes « matière » (R1) lisent les deux jeux d'UV dans la même attache : un vec4.
  attribut(2, g.u4 ?? g.u, g.u4 ? 4 : 2);
  if (g.j && g.w) {
    attribut(3, g.j, 4);
    attribut(4, g.w, 4);
  }
  const bi = gl.createBuffer();
  buffers.push(bi);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bi);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, g.i instanceof Uint32Array ? g.i : new Uint32Array(g.i), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, buffers, n: g.i.length };
}
// ─── La matière (palier R1 du rendu réaliste) : lueur, occlusion cuite, découpe, mélange, UV déplacées ───
const TEXTURES_MATIERE = ['texture', 'relief', 'carteRugosite', 'textureLueur', 'occlusion'];
const CHAMPS_MATIERE = ['lueur', 'textureLueur', 'occlusion', 'alpha', 'doubleFace', 'transformations', 'uv2'];
/** Vrai si un matériau d'un modèle (.hmod version 2 : forceLueur, forceOcclusion, uvs2…) demande le programme « matière ». */
function estMatiereModele(mat) {
  return !!mat && CHAMPS_MATIERE.some((k) => mat[k] !== undefined);
}
/** Vrai si un matériau écrit à la main brille, se voit au travers ou se découpe (phrases 61 et 62). */
function estMatiereMain(mat) {
  return !!mat && (mat.lu !== undefined || mat.tr !== undefined || mat.dc === true);
}
/** Les ${TAILLE_MATIERE} vec4 de la matière (même ordre que nuanceurs.ts) : UV de chaque texture, lueur, occlusion, alpha. */
function remplirMatiere(o) {
  const v = new Float32Array(${TAILLE_MATIERE * 4}); // @!fines
  const v = new Float32Array(o.fines ? ${TAILLE_MATIERE_FINE * 4} : ${TAILLE_MATIERE * 4}); // @fines
  TEXTURES_MATIERE.forEach((nom, k) => {
    const t = o.transformations?.[nom] ?? [o.rep, 0, 0, 0, o.rep, 0];
    v.set([t[0], t[1], t[2], o.uv2?.includes(nom) ? 1 : 0, t[3], t[4], t[5], 0], k * 8);
  });
  v.set([o.lueur[0], o.lueur[1], o.lueur[2], o.aTexLueur ? 1 : 0], 40);
  v.set([o.forceOcclusion, o.mode, o.seuil, o.alpha], 44);
  if (o.fines) v.set(o.fines, ${TAILLE_MATIERE * 4}); // @fines
  return v;
}
// @fines:debut
// Les matières fines (palier R4) : vernis, velours, translucidité. Leurs programmes sont ceux de la matière (R1) que la
// scène a choisis (haute dynamique, lumière indirecte, lieux de reflets, reflets à l'écran), passés par les
// remplacements de la variante « fines », au premier matériau qui en a besoin.
const FINES_GLSL = ${chaine('§FINES_GLSL§')};
function finesGlsl(source) {
  return FINES_GLSL.reduce((s, [avant, apres]) => s.split(avant).join(apres), source);
}
/** Vrai si un matériau écrit à la main porte un vernis, un velours ou une translucidité (phrase 71). */
function estFineMain(mat) {
  return !!mat && (mat.vn !== undefined || mat.ve !== undefined || mat.tl !== undefined || mat.rf !== undefined);
}
/** Vrai si un matériau d'un modèle (.hmod version 3) porte un vernis, un velours ou une translucidité. */
function estFineModele(mat) {
  return !!mat && (mat.vernis !== undefined || mat.velours !== undefined || mat.translucidite !== undefined || mat.refraction !== undefined);
}
/** Les quatre vec4 de plus (12 à 15) : vernis (force, rugosité), velours (teinte, rugosité), translucidité (force, épaisseur), réfraction (indice, épaisseur). */
function finesDe(vernis, rugositeVernis, teinte, rugositeVelours, translucidite, epaisseur, refraction) {
  return [vernis, rugositeVernis, 0, 0, teinte[0], teinte[1], teinte[2], rugositeVelours, translucidite, epaisseur, 0, 0, refraction, epaisseur, 0, 0];
}
/** Vrai pour un transparent qui tord ce qu'on voit au travers (palier R4c) : son indice est dans le vec4 15. */
function refringent(mt) {
  return mt.mode === 2 && mt.v.length > ${TAILLE_MATIERE_FINE * 4 - 12} && mt.v[60] > 1;
}
/** Les programmes « fins » d'une matière, refaits si la scène a changé ceux de la matière (lieux, sondes). */
function matiereFine(gl, mx) {
  if (mx.fine?.de !== mx.formes) {
    const fin = (q) => programme(gl, q.sommets, finesGlsl(q.pixels));
    mx.fine = { de: mx.formes, formes: fin(mx.formes), formesPeau: fin(mx.formesPeau), formesInst: fin(mx.formesInst), ombre: mx.ombre, ombrePeau: mx.ombrePeau, ombreInst: mx.ombreInst };
    const i = gl.getUniformBlockIndex(mx.fine.formesPeau.p, 'OsHumalis');
    if (i !== gl.INVALID_INDEX) gl.uniformBlockBinding(mx.fine.formesPeau.p, i, 0);
  }
  return mx.fine;
}
// @fines:fin
// @vent:debut
// Le vent (palier R4d, phrase 72) : les modèles « avec feuillage » plient, leurs ombres aussi (choix C18). Les programmes
// « vent » sont ceux de la scène, passés par les remplacements de la variante « vent », au premier modèle qui en a besoin.
const VENT_GLSL = ${chaine('§VENT_GLSL§')};
function ventGlsl(source) {
  return VENT_GLSL.reduce((s, [avant, apres]) => s.split(avant).join(apres), source);
}
function programmeVent(gl, prog) {
  if (!prog.vent) prog.vent = programme(gl, ventGlsl(prog.sommets), prog.pixels);
  return prog.vent;
}
/** La peinture de ce qui plie (le rouge des sommets, peint dans Blender), attachée au tampon au premier besoin. */
function lierPlie(gl, t, p) {
  if (t.plie !== undefined) return;
  t.plie = null;
  if (!p.PL) return;
  gl.bindVertexArray(t.vao);
  const b = gl.createBuffer();
  t.buffers.push(b);
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, p.PL, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(9);
  gl.vertexAttribPointer(9, 1, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  t.plie = b;
}
/** Les uniformes du vent d'un modèle : direction et force ; temps, boîte et peinture ; place et échelle. */
function lierVent(gl, u, vent, temps, modele, p, place, echelle) {
  const b = modele.boite ?? { min: [0, 0, 0], max: [0, 1, 0] };
  gl.uniform4f(u.uVent, vent.x, vent.z, vent.f, 0);
  gl.uniform4f(u.uVent2, temps, b.min[1], b.max[1], p.PL ? 1 : 0);
  gl.uniform4f(u.uVent3, place[0], place[1], place[2], echelle);
}
// @vent:fin
// @studio:debut
const STUDIO_GLSL = ${chaine('§STUDIO_GLSL§')};
function studioGlsl(source) {
  if (source.includes('eclairementStudioHumalis')) return source;
  return STUDIO_GLSL.reduce((s, [avant, apres]) => s.split(avant).join(apres), source);
}
function preparerLumieresStudio(studio) {
  if (!studio.length) return null;
  const pos = [], dir = [], col = [], axeU = [], axeV = [];
  for (const s of studio) {
    const px = nombre(s.x), py = nombre(s.y), pz = nombre(s.z);
    const cx = nombre(s.cx), cy = nombre(s.cy), cz = nombre(s.cz);
    const d = unite([cx - px, cy - py, cz - pz]);
    const portee = Math.max(0.01, nombre(s.p, 15));
    const estPanneau = s.g === 'panneau';
    const intensite = Math.max(0, nombre(s.i, estPanneau ? 8 : 10));
    const c = lineaire(s.c, [1, 1, 1]).map((v) => v * intensite);
    pos.push(px, py, pz, portee);
    if (estPanneau) {
      const ref = Math.abs(d[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
      const u = unite(croix(ref, d));
      const v = unite(croix(d, u));
      dir.push(d[0], d[1], d[2], -2);
      col.push(c[0], c[1], c[2], 0);
      axeU.push(u[0], u[1], u[2], Math.max(0.01, nombre(s.l, 2)) * 0.5);
      axeV.push(v[0], v[1], v[2], Math.max(0.01, nombre(s.h, 1)) * 0.5);
    } else {
      const demi = clamp(nombre(s.ch, 45), 5, 170) * 0.5 * Math.PI / 180;
      dir.push(d[0], d[1], d[2], Math.cos(demi));
      col.push(c[0], c[1], c[2], Math.cos(demi * 0.8));
      axeU.push(0, 0, 0, 0);
      axeV.push(0, 0, 0, 0);
    }
  }
  return { n: studio.length, pos, dir, col, axeU, axeV };
}
// @studio:fin
/** Les UV des programmes « matière » : les deux jeux à la suite (u, v, u2, v2) ; le second reprend le premier s'il manque. */
function uv4De(U, U2) {
  const n = Math.floor(U.length / 2);
  const second = U2 && U2.length === U.length ? U2 : U;
  const r = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    r[i * 4] = U[i * 2]; r[i * 4 + 1] = U[i * 2 + 1];
    r[i * 4 + 2] = second[i * 2]; r[i * 4 + 3] = second[i * 2 + 1];
  }
  return r;
}
/** Le centre d'une primitive dans son repère (pour trier les transparents), calculé une fois. */
function centrePrimitive(p) {
  if (!p.centre) {
    const mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 2 < p.P.length; i += 3) for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], p.P[i + k]); mx[k] = Math.max(mx[k], p.P[i + k]); }
    p.centre = Number.isFinite(mn[0]) ? [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2] : [0, 0, 0];
  }
  return p.centre;
}
/** Un point placé par une matrice (par colonnes). */
function placerPoint(m, p) {
  return [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
}
/** Les transparents, du plus loin au plus proche de la caméra (dessinés après les opaques). */
function trierTransparents(liste) {
  return liste.sort((a, b) => b.d - a.d);
}
function detruireTampon(gl, t) {
  if (!t) return;
  if (Array.isArray(t.buffers)) for (const b of t.buffers) gl.deleteBuffer(b);
  if (t.vao) gl.deleteVertexArray(t.vao);
}
function detruireLotInstances(gl, lot) {
  if (!lot) return;
  for (const gpu of [lot.gpuP, lot.gpuL, lot.gpuOP, lot.gpuOL]) {
    if (gpu?.vbo) { gl.deleteBuffer(gpu.vbo); gpu.vbo = null; gpu.cap = 0; gpu.nb = 0; }
  }
}
function detruireTuilesTerrain(gl, tuiles) {
  if (!Array.isArray(tuiles)) return;
  for (const tuile of tuiles) for (const lod of tuile.lods) detruireTampon(gl, lod);
}

/** Le moteur d'une scène : son contexte WebGL 2, ses programmes, ses tampons et ses textures. */
function moteur3d(toile, redessiner) { // @!realiste
function moteur3d(toile, redessiner, realiste) { // @realiste
  const gl = toile.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: false });
  if (!gl) throw new Error('ce navigateur ne sait pas dessiner en 3d (WebGL 2) : la scène reste vide.');
  // @realiste:debut
  // Le rendu réaliste (palier R2) : la scène en haute dynamique, si la carte sait dessiner en RGBA16F.
  const hd = realiste && hauteDynamiquePossible(gl) ? realiste : null;
  const pixels = hd ? ${chaine('§PIXELS_HD§')} : ${chaine('§PIXELS§')};
  // @realiste:fin
  const formes = programme(gl, ${chaine('§SOMMETS§')}, ${chaine('§PIXELS§')}); // @!realiste
  const formesPeau = programme(gl, ${chaine('§SOMMETS_PEAU§')}, ${chaine('§PIXELS§')}); // @!realiste
  const formesInst = programme(gl, ${chaine('§SOMMETS_INSTANCES§')}, ${chaine('§PIXELS§')}); // @!realiste
  const ciel = programme(gl, ${chaine('§CIEL_SOMMETS§')}, ${chaine('§CIEL_PIXELS§')}); // @!realiste
  const formes = programme(gl, ${chaine('§SOMMETS§')}, pixels); // @realiste
  const formesPeau = programme(gl, ${chaine('§SOMMETS_PEAU§')}, pixels); // @realiste
  const formesInst = programme(gl, ${chaine('§SOMMETS_INSTANCES§')}, pixels); // @realiste
  const ciel = programme(gl, ${chaine('§CIEL_SOMMETS§')}, hd ? ${chaine('§CIEL_PIXELS_HD§')} : ${chaine('§CIEL_PIXELS§')}); // @realiste
  const ombre = programme(gl, ${chaine('§OMBRE_SOMMETS§')}, ${chaine('§OMBRE_PIXELS§')});
  const ombrePeau = programme(gl, ${chaine('§OMBRE_SOMMETS_PEAU§')}, ${chaine('§OMBRE_PIXELS§')});
  const ombreInst = programme(gl, ${chaine('§OMBRE_SOMMETS_INSTANCES§')}, ${chaine('§OMBRE_PIXELS§')});
  // UBO d'os : 128 × mat4 (8 192 octets = 8 Ko ≤ 16 Ko garantis en OpenGL ES 3.0 / WebGL 2).
  const uboOs = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, uboOs);
  gl.bufferData(gl.UNIFORM_BUFFER, ${OS_MAX} * 64, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, uboOs);
  for (const progPeau of [formesPeau.p, ombrePeau.p]) {
    const idxBloc = gl.getUniformBlockIndex(progPeau, 'OsHumalis');
    if (idxBloc !== gl.INVALID_INDEX) gl.uniformBlockBinding(progPeau, idxBloc, 0);
  }
  const tamponOs = new Float32Array(${OS_MAX} * 16);
  const geometries = { cube: tamponDe(gl, geometrieCube()), sphere: tamponDe(gl, geometrieSphere()), plan: tamponDe(gl, geometriePlan()) };
  // La matière (palier R1) : ses programmes et ses géométries ne sont créés qu'au premier matériau qui en a besoin ;
  // une scène sans lueur, occlusion, découpe, transparence ni texture déplacée ne paie rien.
  let matiere = null;
  const preparerMatiere = () => {
    if (matiere) return matiere;
    matiere = {
      formes: programme(gl, ${chaine('§SOMMETS_R1§')}, ${chaine('§PIXELS_R1§')}), // @!realiste
      formesPeau: programme(gl, ${chaine('§SOMMETS_PEAU_R1§')}, ${chaine('§PIXELS_R1§')}), // @!realiste
      formesInst: programme(gl, ${chaine('§SOMMETS_INSTANCES_R1§')}, ${chaine('§PIXELS_R1§')}), // @!realiste
      formes: programme(gl, ${chaine('§SOMMETS_R1§')}, hd ? ${chaine('§PIXELS_R1_HD§')} : ${chaine('§PIXELS_R1§')}), // @realiste
      formesPeau: programme(gl, ${chaine('§SOMMETS_PEAU_R1§')}, hd ? ${chaine('§PIXELS_R1_HD§')} : ${chaine('§PIXELS_R1§')}), // @realiste
      formesInst: programme(gl, ${chaine('§SOMMETS_INSTANCES_R1§')}, hd ? ${chaine('§PIXELS_R1_HD§')} : ${chaine('§PIXELS_R1§')}), // @realiste
      ombre: programme(gl, ${chaine('§OMBRE_SOMMETS_DECOUPE§')}, ${chaine('§OMBRE_PIXELS_DECOUPE§')}),
      ombrePeau: programme(gl, ${chaine('§OMBRE_SOMMETS_PEAU_DECOUPE§')}, ${chaine('§OMBRE_PIXELS_DECOUPE§')}),
      ombreInst: programme(gl, ${chaine('§OMBRE_SOMMETS_INSTANCES_DECOUPE§')}, ${chaine('§OMBRE_PIXELS_DECOUPE§')}),
    };
    for (const progPeau of [matiere.formesPeau.p, matiere.ombrePeau.p]) {
      const idxBloc = gl.getUniformBlockIndex(progPeau, 'OsHumalis');
      if (idxBloc !== gl.INVALID_INDEX) gl.uniformBlockBinding(progPeau, idxBloc, 0);
    }
    return matiere;
  };
  const geometriesR1 = {};
  const geometrieR1 = (genre) => {
    if (!geometriesR1[genre]) {
      const g = genre === 'cube' ? geometrieCube() : genre === 'sphere' ? geometrieSphere() : geometriePlan();
      geometriesR1[genre] = tamponDe(gl, { ...g, u4: uv4De(g.u) });
    }
    return geometriesR1[genre];
  };
  const blanc = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, blanc);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  const normaleNeutre = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, normaleNeutre);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 255, 255]));
  // Textures par défaut pour les unités 1 (ombres) et 2 (reflets cube) : coût nul sans ombres ni ciel panoramique.
  const ombreVide = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, ombreVide);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, 1, 1, ${CASCADES_OMBRES});
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const cubeVide = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeVide);
  for (let f = 0; f < 6; f++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  let ombres = null;
  const preparerOmbres = () => {
    if (ombres) return ombres;
    const fbo = gl.createFramebuffer();
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, ${TAILLE_OMBRE}, ${TAILLE_OMBRE}, ${CASCADES_OMBRES});
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    ombres = { fbo, tex };
    return ombres;
  };
  const cubesCiel = new Map();
  const chargerCubeCiel = (adresse, donnees) => {
    let entry = cubesCiel.get(adresse);
    if (entry) return entry;
    const creerCube = (niveaux, tailleBase) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
      niveaux.forEach((buf, mip) => {
        const t = Math.max(1, tailleBase >> mip);
        const pas = t * t * 4;
        for (let f = 0; f < 6; f++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, mip, gl.RGBA, t, t, 0, gl.RGBA, gl.UNSIGNED_BYTE, buf.subarray(f * pas, (f + 1) * pas));
      });
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_BASE_LEVEL, 0);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAX_LEVEL, niveaux.length - 1);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, niveaux.length > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return tex;
    };
    entry = { fond: creerCube([donnees.fond], donnees.tailleFond), reflets: creerCube(donnees.reflets, donnees.tailleReflets), horizon: donnees.horizon, ambiante: donnees.ambiante };
    cubesCiel.set(adresse, entry);
    noterTexture(adresse, (donnees.tailleFond ** 2 + donnees.tailleReflets ** 2) * 24, donnees.tailleFond, donnees.tailleFond); // @mesures
    return entry;
  };
  const textures = new Map();
  // @mesures:debut
  const taillesTextures = new Map();
  let texturesOctets = 0;
  const noterTexture = (cle, octets, largeur, hauteur) => {
    const ancien = taillesTextures.get(cle)?.octets ?? 0;
    texturesOctets = Math.max(0, texturesOctets - ancien + octets);
    taillesTextures.set(cle, { nom: cle, octets, largeur, hauteur });
  };
  const oublierTexture = (cle) => {
    const ancien = taillesTextures.get(cle)?.octets ?? 0;
    if (ancien) { texturesOctets = Math.max(0, texturesOctets - ancien); taillesTextures.delete(cle); }
  };
  // @mesures:fin
  // File d'envois GPU étalée sur plusieurs images (budget ${BUDGET_ENVOI_GPU_OCTETS} o / ${BUDGET_ENVOI_GPU_MS} ms par image).
  const fileEnvoisGpu = [];
  const drainerEnvoisGpu = () => {
    const debut = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let traites = 0, octets = 0;
    while (fileEnvoisGpu.length > 0) {
      const tache = fileEnvoisGpu[0];
      if (traites > 0) {
        if (octets + tache.octets > ${BUDGET_ENVOI_GPU_OCTETS}) break;
        const maintenant = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (maintenant - debut >= ${BUDGET_ENVOI_GPU_MS}) break;
      }
      fileEnvoisGpu.shift();
      tache.executer();
      traites++;
      octets += tache.octets;
    }
    if (fileEnvoisGpu.length > 0) redessiner();
  };
  const annulerEnvoisZone = (nomZone) => {
    for (let i = fileEnvoisGpu.length - 1; i >= 0; i--) {
      if (fileEnvoisGpu[i].zone === nomZone) fileEnvoisGpu.splice(i, 1);
    }
  };
  const parametrerTexture = (tex) => {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    const extAniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic') || gl.getExtension('MOZ_EXT_texture_filter_anisotropic');
    if (extAniso) {
      const maxAniso = gl.getParameter(extAniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
      gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, maxAniso));
    }
  };
  /** Une texture lue d'une adresse ou d'un Blob (PNG, JPEG, WebP ou KTX2) : étale l'envoi si > ${SEUIL_TRANCHE_TEXTURE} octets. */
  const texture = (cle, source, defaut = blanc, zoneProprietaire = undefined) => {
    let t = textures.get(cle);
    if (!t) {
      t = { tex: null, enCours: true, annulee: false };
      textures.set(cle, t);
      const estKtx2 = (typeof source === 'string' && /\.ktx2(\?|$)/i.test(source)) || (typeof Blob !== 'undefined' && source instanceof Blob && source.type === 'image/ktx2');
      if (estKtx2) {
        const lireOctets = typeof source === 'string'
          ? fetch(source).then((r) => { if (!r.ok) throw new Error('introuvable'); return r.arrayBuffer(); })
          : source.arrayBuffer();
        lireOctets.then((buf) => {
          if (t.annulee || textures.get(cle) !== t) return;
          if (!chargeurKtx2) throw new Error('le décodeur KTX2 n’est pas chargé.');
          fileEnvoisGpu.push({
            zone: zoneProprietaire,
            octets: buf.byteLength,
            executer: () => {
              if (t.annulee || textures.get(cle) !== t) return;
              Promise.resolve(chargeurKtx2(gl, buf, cle)).then((tex) => {
                if (t.annulee || textures.get(cle) !== t) { if (tex) gl.deleteTexture(tex); return; }
                t.tex = tex;
                t.enCours = false;
                noterTexture(cle, buf.byteLength, 0, 0); // @mesures
                redessiner();
              }).catch((erreur) => signalerErreur(new Error('la texture KTX2 « ' + cle + ' » ne se lit pas : ' + erreur.message)));
            },
          });
          redessiner();
        }).catch((erreur) => signalerErreur(new Error('la texture KTX2 « ' + cle + ' » ne se lit pas : ' + erreur.message)));
      } else {
        const charger = typeof source === 'string' ? fetch(source).then((r) => r.blob()) : Promise.resolve(source);
        charger.then((b) => createImageBitmap(b, { imageOrientation: 'none' })).then((image) => {
          if (t.annulee || textures.get(cle) !== t) { image.close?.(); return; }
          const w = image.width, h = image.height;
          const totalOctets = w * h * 4;
          if (totalOctets > ${SEUIL_TRANCHE_TEXTURE} && typeof OffscreenCanvas !== 'undefined') {
            // Grosse texture (> 256 Ko) : envoi étalé en tranches horizontales via gl.texSubImage2D.
            const cnv = new OffscreenCanvas(w, h);
            const ctx2d = cnv.getContext('2d');
            ctx2d.drawImage(image, 0, 0);
            const pixels = ctx2d.getImageData(0, 0, w, h).data;
            image.close?.();
            const tex = gl.createTexture();
            t.texEnConstruction = tex;
            gl.bindTexture(gl.TEXTURE_2D, tex);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            const lignesParTranche = Math.max(1, Math.floor(${SEUIL_TRANCHE_TEXTURE} / (w * 4)));
            for (let y = 0; y < h; y += lignesParTranche) {
              const ht = Math.min(lignesParTranche, h - y);
              const tranche = pixels.subarray(y * w * 4, (y + ht) * w * 4);
              const estDerniere = y + ht >= h;
              fileEnvoisGpu.push({
                zone: zoneProprietaire,
                octets: tranche.byteLength,
                executer: () => {
                  if (t.annulee || textures.get(cle) !== t) {
                    if (t.texEnConstruction) { gl.deleteTexture(t.texEnConstruction); t.texEnConstruction = null; }
                    return;
                  }
                  gl.bindTexture(gl.TEXTURE_2D, tex);
                  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, ht, gl.RGBA, gl.UNSIGNED_BYTE, tranche);
                  if (estDerniere) {
                    parametrerTexture(tex);
                    t.tex = tex;
                    t.texEnConstruction = null;
                    t.enCours = false;
                    noterTexture(cle, Math.round(totalOctets * 1.333), w, h); // @mesures
                    redessiner();
                  }
                },
              });
            }
            redessiner();
          } else {
            fileEnvoisGpu.push({
              zone: zoneProprietaire,
              octets: totalOctets,
              executer: () => {
                if (t.annulee || textures.get(cle) !== t) { image.close?.(); return; }
                const tex = gl.createTexture();
                gl.bindTexture(gl.TEXTURE_2D, tex);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
                image.close?.();
                parametrerTexture(tex);
                t.tex = tex;
                t.enCours = false;
                noterTexture(cle, Math.round(totalOctets * 1.333), w, h); // @mesures
                redessiner();
              },
            });
            redessiner();
          }
        }).catch((erreur) => signalerErreur(new Error('la texture « ' + cle + ' » ne se lit pas : ' + erreur.message)));
      }
    }
    return t.tex ?? defaut;
  };
  const tampons = new Map();
  const tuilesTerrains = new Map();
  const lotsInstances = new Map();
  // Suivi par comptage de références pour libérer sans fuite au déchargement des zones (niveau 5E).
  const ressourcesParZone = new Map();
  const refs = { tampons: new Map(), textures: new Map(), lots: new Map(), modeles: new Map(), terrains: new Map(), tuiles: new Map(), morceaux: new Map() };
  const acquerirRessource = (nomZone, genre, cle) => {
    if (!nomZone || !cle) return;
    let ens = ressourcesParZone.get(nomZone);
    if (!ens) { ens = new Set(); ressourcesParZone.set(nomZone, ens); }
    const id = genre + '::' + cle;
    if (ens.has(id)) return;
    ens.add(id);
    const carte = refs[genre];
    carte.set(cle, (carte.get(cle) ?? 0) + 1);
  };
  const libererZone = (nomZone) => {
    annulerEnvoisZone(nomZone);
    const ens = ressourcesParZone.get(nomZone);
    if (!ens) return;
    for (const id of ens) {
      const sep = id.indexOf('::');
      const genre = id.slice(0, sep);
      const cle = id.slice(sep + 2);
      const carte = refs[genre];
      const reste = (carte.get(cle) ?? 1) - 1;
      if (reste <= 0) {
        carte.delete(cle);
        if (genre === 'tampons') { detruireTampon(gl, tampons.get(cle)); tampons.delete(cle); }
        else if (genre === 'textures') {
          const entry = textures.get(cle);
          if (entry) {
            entry.annulee = true;
            if (entry.tex) gl.deleteTexture(entry.tex);
            if (entry.texEnConstruction) gl.deleteTexture(entry.texEnConstruction);
            oublierTexture(cle); // @mesures
            textures.delete(cle);
          }
        } else if (genre === 'lots') { detruireLotInstances(gl, lotsInstances.get(cle)); lotsInstances.delete(cle); }
        else if (genre === 'tuiles') { detruireTuilesTerrain(gl, tuilesTerrains.get(cle)); tuilesTerrains.delete(cle); }
        else if (genre === 'modeles') { modeles.delete(cle); }
        else if (genre === 'terrains') { terrainsCaches.delete(cle); }
        else if (genre === 'morceaux') { morceauxCaches.delete(cle); }
      } else {
        carte.set(cle, reste);
      }
    }
    ressourcesParZone.delete(nomZone);
  };
  const detruireTout = () => {
    fileEnvoisGpu.length = 0;
    for (const nomZone of [...ressourcesParZone.keys()]) libererZone(nomZone);
    for (const t of tampons.values()) detruireTampon(gl, t);
    tampons.clear();
    for (const genre of Object.keys(geometriesR1)) { detruireTampon(gl, geometriesR1[genre]); delete geometriesR1[genre]; }
    for (const lot of lotsInstances.values()) detruireLotInstances(gl, lot);
    lotsInstances.clear();
    for (const tuiles of tuilesTerrains.values()) detruireTuilesTerrain(gl, tuiles);
    tuilesTerrains.clear();
    for (const entry of textures.values()) {
      entry.annulee = true;
      if (entry.tex) gl.deleteTexture(entry.tex);
      if (entry.texEnConstruction) gl.deleteTexture(entry.texEnConstruction);
    }
    textures.clear();
    // @mesures:debut
    taillesTextures.clear();
    texturesOctets = 0;
    // @mesures:fin
    // Les vues de dessus (texture, profondeur, framebuffer) et leur programme de recopie.
    for (const v of (moteur.vuesDessus ?? new Map()).values()) libererVueDessus(gl, v);
    moteur.vuesDessus?.clear();
    if (moteur.copieDessus) { gl.deleteProgram(moteur.copieDessus.p); moteur.copieDessus = undefined; }
    moteur.chaine?.detruire(); // @realiste
  };
  const moteur = { gl, formes, formesPeau, formesInst, ciel, ombre, ombrePeau, ombreInst, uboOs, tamponOs, geometries, geometrieR1, preparerMatiere, blanc, normaleNeutre, ombreVide, cubeVide, preparerOmbres, chargerCubeCiel, texture, tampons, tuilesTerrains, lotsInstances, drainerEnvoisGpu, acquerirRessource, libererZone, detruireTout };
  if (hd) moteur.chaine = chaineRealiste(gl, hd, programme, redessiner); // @realiste
  // @mesures:debut
  moteur.texturesOctets = () => texturesOctets;
  moteur.taillesTextures = taillesTextures;
  // @mesures:fin
  return moteur;
}

// ─── Instanciation 3D, élagage frustum/portée et niveaux de détail (niveau 5D, phrase 46) ───
function choisirLod(distance, seuil, etaitLointain) {
  if (!(seuil > 0)) return false;
  if (etaitLointain === undefined) return distance > seuil;
  const marge = seuil * ${MARGE_LOD};
  return etaitLointain ? distance >= seuil - marge : distance > seuil + marge;
}
function extrairePlansFrustum(vp) {
  const r0 = [vp[0], vp[4], vp[8], vp[12]], r1 = [vp[1], vp[5], vp[9], vp[13]], r2 = [vp[2], vp[6], vp[10], vp[14]], r3 = [vp[3], vp[7], vp[11], vp[15]];
  const norm = (a, b, c, d) => { const l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, d / l]; };
  return [
    norm(r3[0] + r0[0], r3[1] + r0[1], r3[2] + r0[2], r3[3] + r0[3]),
    norm(r3[0] - r0[0], r3[1] - r0[1], r3[2] - r0[2], r3[3] - r0[3]),
    norm(r3[0] + r1[0], r3[1] + r1[1], r3[2] + r1[2], r3[3] + r1[3]),
    norm(r3[0] - r1[0], r3[1] - r1[1], r3[2] - r1[2], r3[3] - r1[3]),
    norm(r3[0] + r2[0], r3[1] + r2[1], r3[2] + r2[2], r3[3] + r2[3]),
    norm(r3[0] - r2[0], r3[1] - r2[1], r3[2] - r2[2], r3[3] - r2[3]),
  ];
}
function sphereDansFrustum(plans, cx, cy, cz, r) {
  for (let i = 0; i < 6; i++) {
    const p = plans[i];
    if (p[0] * cx + p[1] * cy + p[2] * cz + p[3] < -r) return false;
  }
  return true;
}
function ecrireMatriceInstance(cible, off, x, y, z, rx, ry, rz, e) {
  const sx = sinusExactHumalis((rx * RAD) * 0.5), cx = cosinusExactHumalis((rx * RAD) * 0.5);
  const sy = sinusExactHumalis((ry * RAD) * 0.5), cy = cosinusExactHumalis((ry * RAD) * 0.5);
  const sz = sinusExactHumalis((rz * RAD) * 0.5), cz = cosinusExactHumalis((rz * RAD) * 0.5);
  const yx = cy * sx, yy = sy * cx, yz = -sy * sx, yw = cy * cx;
  const qx = yx * cz + yy * sz, qy = -yx * sz + yy * cz, qz = yw * sz + yz * cz, qw = yw * cz - yz * sz;
  cible[off] = (1 - 2 * (qy * qy + qz * qz)) * e;
  cible[off + 1] = 2 * (qx * qy + qz * qw) * e;
  cible[off + 2] = 2 * (qx * qz - qy * qw) * e;
  cible[off + 3] = 0;
  cible[off + 4] = 2 * (qx * qy - qz * qw) * e;
  cible[off + 5] = (1 - 2 * (qx * qx + qz * qz)) * e;
  cible[off + 6] = 2 * (qy * qz + qx * qw) * e;
  cible[off + 7] = 0;
  cible[off + 8] = 2 * (qx * qz + qy * qw) * e;
  cible[off + 9] = 2 * (qy * qz - qx * qw) * e;
  cible[off + 10] = (1 - 2 * (qx * qx + qy * qy)) * e;
  cible[off + 11] = 0;
  cible[off + 12] = x; cible[off + 13] = y; cible[off + 14] = z; cible[off + 15] = 1;
}
function sphereBoiteModele(modele) {
  if (modele.sphereEnglobante) return modele.sphereEnglobante;
  const mn = modele.boite?.min ?? [-0.5, 0, -0.5], mx = modele.boite?.max ?? [0.5, 1, 0.5];
  const c = [(mn[0] + mx[0]) * 0.5, (mn[1] + mx[1]) * 0.5, (mn[2] + mx[2]) * 0.5];
  const r = Math.max(0.25, Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) * 0.5);
  return (modele.sphereEnglobante = { c, r });
}
function lierVboInstances(gl, t, vbo) {
  gl.bindVertexArray(t.vao);
  if (t.vboInst === vbo) return;
  t.vboInst = vbo;
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  for (let c = 0; c < 4; c++) {
    const loc = 5 + c;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 64, c * 16);
    gl.vertexAttribDivisor(loc, 1);
  }
}
function majGpuInstances(gl, gpu, nouveau, nb, estStatique) {
  if (nb === 0) { gpu.nb = 0; return; }
  const usage = estStatique ? gl.STATIC_DRAW : gl.DYNAMIC_DRAW;
  const aRedim = !gpu.vbo || nb > gpu.cap || (!estStatique && gpu.usage === gl.STATIC_DRAW);
  if (aRedim) {
    let cap = Math.max(16, gpu.cap || 0);
    while (cap < nb) cap *= 2;
    if (!gpu.vbo) gpu.vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, cap * 64, usage);
    gpu.cap = cap;
    gpu.usage = usage;
    gpu.copie = new Float32Array(cap * 16);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, nouveau.subarray(0, nb * 16));
    gpu.copie.set(nouveau.subarray(0, nb * 16));
    gpu.nb = nb;
    return;
  }
  if (nb !== gpu.nb) {
    gl.bindBuffer(gl.ARRAY_BUFFER, gpu.vbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, nouveau.subarray(0, nb * 16));
    gpu.copie.set(nouveau.subarray(0, nb * 16));
    gpu.nb = nb;
    return;
  }
  let debut = -1, fin = -1;
  for (let i = 0; i < nb; i++) {
    const base = i * 16;
    for (let k = 0; k < 16; k++) {
      if (nouveau[base + k] !== gpu.copie[base + k]) {
        if (debut === -1) debut = i;
        fin = i;
        break;
      }
    }
  }
  if (debut === -1) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, gpu.vbo);
  const tranche = nouveau.subarray(debut * 16, (fin + 1) * 16);
  gl.bufferSubData(gl.ARRAY_BUFFER, debut * 64, tranche);
  gpu.copie.set(tranche, debut * 16);
}
function preparerLotInstances(gl, lot, fiches, modeleProche, modeleLointain, f, camera, vp, porteeOmbres) {
  const n = Array.isArray(fiches) ? fiches.length : 0;
  if (n > lot.cap) {
    let cap = Math.max(16, lot.cap);
    while (cap < n) cap *= 2;
    const nc = new Float32Array(cap * 7), nm = new Float32Array(cap * 16), nl = new Uint8Array(cap);
    nc.set(lot.champs.subarray(0, lot.nbSource * 7));
    nm.set(lot.matrices.subarray(0, lot.nbSource * 16));
    nl.set(lot.etatLod.subarray(0, lot.nbSource));
    lot.champs = nc; lot.matrices = nm; lot.etatLod = nl;
    lot.bufP = new Float32Array(cap * 16); lot.bufL = new Float32Array(cap * 16);
    lot.bufOP = new Float32Array(cap * 16); lot.bufOL = new Float32Array(cap * 16);
    lot.cap = cap;
  }
  let recalc = 0;
  const tailleChangee = n !== lot.nbSource;
  for (let i = 0; i < n; i++) {
    const it = fiches[i];
    const x = it ? nombre(it.x, 0) : 0, y = it ? nombre(it.y, 0) : 0, z = it ? nombre(it.z, 0) : 0;
    const rx = it ? nombre(it.rx, 0) : 0;
    const ry = it ? (it.ry !== undefined ? nombre(it.ry, 0) : nombre(it.rotation, 0)) : 0;
    const rz = it ? nombre(it.rz, 0) : 0;
    const e = it ? nombre(it.echelle, 1) : 1;
    const b = i * 7;
    if (i >= lot.nbSource || lot.champs[b] !== x || lot.champs[b + 1] !== y || lot.champs[b + 2] !== z || lot.champs[b + 3] !== rx || lot.champs[b + 4] !== ry || lot.champs[b + 5] !== rz || lot.champs[b + 6] !== e) {
      lot.champs[b] = x; lot.champs[b + 1] = y; lot.champs[b + 2] = z;
      lot.champs[b + 3] = rx; lot.champs[b + 4] = ry; lot.champs[b + 5] = rz; lot.champs[b + 6] = e;
      ecrireMatriceInstance(lot.matrices, i * 16, x, y, z, rx, ry, rz, e);
      if (i >= lot.nbSource) lot.etatLod[i] = 0;
      recalc++;
    }
  }
  lot.nbSource = n;
  if (lot.init && (tailleChangee || recalc > 0)) lot.statique = false;
  const portee = Math.max(0.1, nombre(f.pt, ${PORTEE_INSTANCES_DEFAUT}));
  const seuil = modeleLointain && f.dl !== undefined ? Math.max(0, nombre(f.dl, 0)) : 0;
  const pOmb = f.so ? 0 : Math.min(portee, porteeOmbres);
  let camChangee = !lot.init || portee !== lot.portee || seuil !== lot.seuil || pOmb !== lot.pOmb;
  if (!camChangee) {
    for (let k = 0; k < 3; k++) if (Math.abs(lot.oeil[k] - camera.oeil[k]) > 1e-6) { camChangee = true; break; }
  }
  if (!camChangee) {
    for (let k = 0; k < 16; k++) if (Math.abs(lot.vp[k] - vp[k]) > 1e-6) { camChangee = true; break; }
  }
  if (lot.init && !tailleChangee && recalc === 0 && !camChangee) return;
  if (lot.init && camChangee) lot.statique = false;
  lot.init = true;
  lot.oeil.set(camera.oeil);
  lot.vp.set(vp);
  lot.portee = portee; lot.seuil = seuil; lot.pOmb = pOmb;
  const sp = sphereBoiteModele(modeleProche);
  const plans = extrairePlansFrustum(vp);
  let nbP = 0, nbL = 0, nbOP = 0, nbOL = 0;
  for (let i = 0; i < n; i++) {
    const base = i * 16;
    const e = lot.champs[i * 7 + 6];
    const cx = lot.matrices[base] * sp.c[0] + lot.matrices[base + 4] * sp.c[1] + lot.matrices[base + 8] * sp.c[2] + lot.matrices[base + 12];
    const cy = lot.matrices[base + 1] * sp.c[0] + lot.matrices[base + 5] * sp.c[1] + lot.matrices[base + 9] * sp.c[2] + lot.matrices[base + 13];
    const cz = lot.matrices[base + 2] * sp.c[0] + lot.matrices[base + 6] * sp.c[1] + lot.matrices[base + 10] * sp.c[2] + lot.matrices[base + 14];
    const r = sp.r * Math.abs(e);
    const dist = Math.hypot(cx - camera.oeil[0], cy - camera.oeil[1], cz - camera.oeil[2]);
    if (dist - r > portee) continue;
    let loin = false;
    if (seuil > 0) {
      const prev = lot.etatLod[i] === 0 ? undefined : lot.etatLod[i] === 2;
      loin = choisirLod(dist, seuil, prev);
      lot.etatLod[i] = loin ? 2 : 1;
    }
    if (pOmb > 0 && dist - r <= pOmb) {
      if (loin) { lot.bufOL.set(lot.matrices.subarray(base, base + 16), nbOL * 16); nbOL++; }
      else { lot.bufOP.set(lot.matrices.subarray(base, base + 16), nbOP * 16); nbOP++; }
    }
    if (!sphereDansFrustum(plans, cx, cy, cz, r)) continue;
    if (loin) { lot.bufL.set(lot.matrices.subarray(base, base + 16), nbL * 16); nbL++; }
    else { lot.bufP.set(lot.matrices.subarray(base, base + 16), nbP * 16); nbP++; }
  }
  majGpuInstances(gl, lot.gpuP, lot.bufP, nbP, lot.statique);
  majGpuInstances(gl, lot.gpuL, lot.bufL, nbL, lot.statique);
  majGpuInstances(gl, lot.gpuOP, lot.bufOP, nbOP, lot.statique);
  majGpuInstances(gl, lot.gpuOL, lot.bufOL, nbOL, lot.statique);
}

// ─── La caméra, les lumières, et ce que la scène dessine ───
let angleCamera = 0;
/** « tourner la camera de 15 » : l'angle horizontal de la caméra de chaque scène 3d, en degrés. */
export function jeuTournerCamera(degres) {
  angleCamera += nombre(Number(degres));
}
const scenes = new Set();

/** La boîte d'une fiche 3d : son centre et ses demi-tailles, ou une sphère. */
function boite3d(f) {
  if (f == null || typeof f !== 'object') return undefined;
  const c = [nombre(f.x), nombre(f.y), nombre(f.z)];
  if (typeof f.rayon === 'number') return { c, r: f.rayon };
  return { c, d: [nombre(f.largeur) / 2, nombre(f.hauteur) / 2, nombre(f.profondeur) / 2] };
}

/** La caméra d'une scène à ce pas : l'œil, ce qu'il regarde, le champ de vision. */
function cameraDe(etat, liste) {
  let cam;
  for (const f of liste) if (f.g === 'vue' || f.g === 'suit') cam = f;
  const champ = cam && cam.ch !== undefined ? Math.max(10, Math.min(170, nombre(cam.ch, 60))) : 60; // @!cinema
  const champ = cam && cam.fc !== undefined ? 2 * arcTangenteExactHumalis(12 / Math.max(10, Math.min(300, nombre(cam.fc, 50)))) * (180 / Math.PI) : cam && cam.ch !== undefined ? Math.max(10, Math.min(170, nombre(cam.ch, 60))) : 60; // @cinema
  const ouverture = cam && cam.ou !== undefined ? Math.max(1, Math.min(22, nombre(cam.ou, 2.8))) : undefined; // @cinema
  if (cam?.g === 'suit') {
    const b = boite3d(cam.s);
    const cible = b ? b.c : [0, 0, 0];
    const d = Math.max(0.1, nombre(cam.d, 6));
    const a = (nombre(cam.s?.rotation, 0) + angleCamera) * RAD;
    let voulu = [cible[0] - sinusExactHumalis(a) * d, cible[1] + d / 3, cible[2] - cosinusExactHumalis(a) * d];
    // « sans traverser les murs » (niveau 4) : l'œil s'arrête devant le premier mur entre la cible et lui.
    const vise = [cible[0], cible[1] + 1, cible[2]];
    if (cam.st && etat.monde) voulu = etat.monde.camera(vise, voulu);
    // Un lissage à pas fixe : la caméra rejoint sa place sans à-coups, la même chose sur chaque appareil.
    if (!etat.oeil || etat.sauter) { etat.oeil = voulu; etat.sauter = false; }
    const oeil = cam.st && etat.monde ? etat.monde.camera(vise, etat.oeil) : etat.oeil;
    return { oeil, cible, voulu, champ }; // @!cinema
    return { oeil, cible, voulu, champ, ouverture }; // @cinema
  }
  const oeil = cam ? [nombre(cam.x), nombre(cam.y, 2), nombre(cam.z, 8)] : [0, 2, 8];
  let cible = cam ? [nombre(cam.cx), nombre(cam.cy), nombre(cam.cz)] : [0, 0, 0];
  if (angleCamera) {
    const v = sous(cible, oeil), a = -angleCamera * RAD;
    cible = [oeil[0] + v[0] * cosinusExactHumalis(a) - v[2] * sinusExactHumalis(a), cible[1], oeil[2] + v[0] * sinusExactHumalis(a) + v[2] * cosinusExactHumalis(a)];
  }
  return { oeil, cible, champ }; // @!cinema
  return { oeil, cible, champ, ouverture }; // @cinema
}

/** Le pas d'une scène (60 par seconde) : le temps des animations, le lissage de la caméra qui suit. */
function avancer(etat) {
  etat.pas++;
  const c = etat.camera;
  if (c?.voulu && etat.oeil) etat.oeil = etat.oeil.map((v, i) => v + (c.voulu[i] - v) * 0.15);
}

/** Point d'ancrage qui décide du chargement des zones : la fiche suivie par la caméra, sinon l'œil de la caméra. */
function ancreZones(etat, listeBrute) {
  let cam;
  for (const f of listeBrute) if (f.g === 'vue' || f.g === 'suit') cam = f;
  if (cam?.g === 'suit' && cam.s && typeof cam.s === 'object') {
    return [nombre(cam.s.x), nombre(cam.s.y), nombre(cam.s.z)];
  }
  if (etat.camera?.oeil) return etat.camera.oeil;
  if (cam?.g === 'vue') return [nombre(cam.x), nombre(cam.y, 2), nombre(cam.z, 8)];
  return [0, 2, 8];
}

/**
 * Évalue les zones et morceaux autour de l'ancre (marge exacte +15 % au déchargement),
 * précharge en arrière-plan (.hscene, .hmod, .hterr), libère sans fuite hors portée,
 * et renvoie la liste aplatie des formes actives (globales + zones chargées) ainsi que les zones non chargées.
 */
function evaluerZonesWeb(m, etat, options, listeBrute) {
  etat.zonesEtat ??= new Map();
  // La carte navigable de la scène (niveau 5F) : chargée une fois, quand la page cherche des chemins.
  if (navigationHumalis) for (const f of listeBrute) if (f.g === 'nav' && f.nv) navigationHumalis.charger('', f.nv);
  const aDesZones = listeBrute.some((f) => f.g === 'zone' || f.g === 'morceau');
  if (!aDesZones) {
    etat.monde?.definirZonesNonChargees([]);
    return listeBrute;
  }
  const ancre = ancreZones(etat, listeBrute);
  const racine = options.racine ?? '/';
  const actives = [];
  const nonChargees = [];
  let changement = false;

  for (const f of listeBrute) {
    if (f.g !== 'zone' && f.g !== 'morceau') {
      f.$z = '__global__';
      actives.push(f);
      continue;
    }
    const nom = f.zn;
    const zx = nombre(f.x), zy = nombre(f.y), zz = nombre(f.z);
    // Un décor (6C) : toujours chargé, quelle que soit la distance ; tant qu'il se charge, il retient toute la scène.
    const rayon = f.tj ? ${RAYON_DECOR} : Math.max(0.001, nombre(f.r, 100));
    const dist = f.tj ? 0 : Math.hypot(ancre[0] - zx, ancre[1] - zy, ancre[2] - zz);
    const seuilDech = rayon + rayon * ${MARGE_DECHARGEMENT_ZONE};
    let info = etat.zonesEtat.get(nom);
    if (!info) {
      info = { etat: 'dechargee' };
      etat.zonesEtat.set(nom, info);
    }

    if (info.etat === 'dechargee') {
      if (dist <= rayon) info.etat = 'chargement';
    } else if (dist > seuilDech) {
      info.etat = 'dechargee';
      m?.libererZone(nom);
      if (f.nv) navigationHumalis?.retirer(nom);
      if (zonesChargees.get(nom) === true) {
        zonesChargees.set(nom, false);
        changement = true;
      }
    }

    if (info.etat === 'dechargee') {
      nonChargees.push({ nom, x: zx, y: zy, z: zz, r: rayon });
      continue;
    }

    // Collecte les formes de la zone ou du morceau .hscene (chargé en arrière-plan via fetch + Worker).
    let formesZone;
    if (f.g === 'morceau') {
      m?.acquerirRessource(nom, 'morceaux', f.hs);
      const morceau = morceauDe(f.hs, options.redessiner, racine);
      if (!morceau) {
        nonChargees.push({ nom, x: zx, y: zy, z: zz, r: rayon });
        continue;
      }
      formesZone = morceau.formes;
    } else {
      formesZone = typeof f.zc === 'function' ? f.zc() : [];
    }

    // Vérifie que tous les modèles et terrains de la zone sont décodés avant de la déclarer chargée.
    let toutPret = true;
    for (const sub of formesZone) {
      if ((sub.g === 'mod' || sub.g === 'veh' || sub.g === 'mods') && sub.m) {
        m?.acquerirRessource(nom, 'modeles', sub.m);
        if (!modeleDe(sub.m, options.redessiner)) toutPret = false;
        if (sub.ml) {
          m?.acquerirRessource(nom, 'modeles', sub.ml);
          if (!modeleDe(sub.ml, options.redessiner)) toutPret = false;
        }
      } else if (sub.g === 'terrain' && sub.ht) {
        m?.acquerirRessource(nom, 'terrains', sub.ht);
        if (!terrainDe(sub.ht, options.redessiner)) toutPret = false;
      }
    }

    if (!toutPret) {
      info.etat = 'chargement';
      if (zonesChargees.get(nom) === true) {
        zonesChargees.set(nom, false);
        changement = true;
      }
      nonChargees.push({ nom, x: zx, y: zy, z: zz, r: rayon });
      continue;
    }

    if (info.etat !== 'chargee') {
      info.etat = 'chargee';
      zonesChargees.set(nom, true);
      changement = true;
      // Les tuiles de la carte navigable du morceau remplacent celles de la scène (niveau 5F).
      if (f.nv) navigationHumalis?.charger(nom, f.nv);
    }
    for (const sub of formesZone) {
      sub.$z = nom;
      actives.push(sub);
    }
  }

  etat.monde?.definirZonesNonChargees(nonChargees);
  if (changement) {
    zonesRevision.v++;
    if (etat.monde) etat.monde.synchroniser(actives, (f) => geometrieDe(f, options.redessiner));
  }
  return actives;
}

// @r3mesures:debut
/** Palier R3 : le coût d'un effet, mesuré en attendant la carte graphique (une image sur 30, et chaque capture). */
const attendreCarteR3 = (gl) => { gl.finish(); return performance.now(); };
function noterR3(m, cle, debut, lisser = true) {
  const ms = attendreCarteR3(m.gl) - debut;
  const d = (m.dureesR3 ??= {});
  d[cle] = lisser && d[cle] !== undefined ? d[cle] * 0.7 + ms * 0.3 : ms;
}
/** « R3 · eau 0,6 · rayons 0,8 · indirecte 0,4 ms · capture 3,2 ms » (dessinés pendant la scène, d'où leur ligne). */
function texteR3(d) {
  const v = (n) => n.toFixed(1).replace('.', ',');
  const morceaux = [];
  for (const [nom, cle] of [['eau', 'eauMs'], ['rayons', 'rayonsMs'], ['indirecte', 'indirecteMs']]) {
    if (d[cle] !== undefined) morceaux.push(nom + ' ' + v(d[cle]));
  }
  const capture = d.captureMs !== undefined ? 'capture ' + v(d.captureMs) + ' ms' : '';
  if (!morceaux.length && !capture) return '';
  return ['R3', ...(morceaux.length ? [morceaux.join(' · ') + ' ms'] : []), ...(capture ? [capture] : [])].join(' · ');
}
// @r3mesures:fin
function dessiner(m, etat, options, listeBrute, toile) {
  const gl = m.gl;
  const mesurerR3 = Boolean(options.mesurer) && (m.imagesR3 = (m.imagesR3 ?? 0) + 1) % 30 === 29; // @r3mesures
  // @mesures:debut
  const tDessin = options.mesurer ? (typeof performance !== 'undefined' ? performance.now() : Date.now()) : 0;
  let appels = 0, triangles = 0;
  const profilerActif = options.mesurer && typeof window !== 'undefined' && Boolean(window.__humalisProfiler);
  const modelesImage = profilerActif ? new Map() : null;
  const compterModele = (nom, triParInst, nbInst) => {
    if (!modelesImage || !nom) return;
    const e = modelesImage.get(nom) ?? { nom, trianglesParInstance: 0, instances: 0, trianglesTotaux: 0 };
    e.trianglesParInstance += triParInst;
    e.instances = Math.max(e.instances, nbInst);
    e.trianglesTotaux += triParInst * nbInst;
    modelesImage.set(nom, e);
  };
  // @mesures:fin
  m.drainerEnvoisGpu();
  const liste = evaluerZonesWeb(m, etat, options, listeBrute); // @!sequence
  const listeBruteActive = evaluerZonesWeb(m, etat, options, listeBrute); // @sequence
  const seqRes = options.sequence ? options.sequence.appliquer(listeBruteActive) : null; // @sequence
  if (seqRes && seqRes.exposition !== undefined && options.realiste) options.realiste.exposition = seqRes.exposition; // @sequence
  const liste = seqRes ? seqRes.liste : listeBruteActive; // @sequence
  const ratio = window.devicePixelRatio || 1;
  const largeur = Math.max(1, Math.round(toile.clientWidth * ratio)), hauteur = Math.max(1, Math.round((largeur * options.hauteur) / options.largeur));
  if (toile.width !== largeur || toile.height !== hauteur) { toile.width = largeur; toile.height = hauteur; }
  const camera = (etat.camera = cameraDe(etat, liste));
  const vue = regarder(camera.oeil, camera.cible);
  const projection = perspective(camera.champ, options.largeur / options.hauteur, 0.1, 1000);
  etat.vueProjection = multiplier(projection, vue);
  const invVueProj = inverser(etat.vueProjection);

  // L'atmosphère (niveau 5A) : ciel physique ou panoramique, lumières, ombres en cascades, brouillard.
  const cielForme = liste.find((f) => f.g === 'ciel');
  const brouillard = liste.find((f) => f.g === 'brouillard');
  const soleil = liste.find((f) => f.g === 'soleil');
  const lumieres = liste.filter((f) => f.g === 'lum').slice(0, ${LUMIERES_MAX});
  const studio = liste.filter((f) => f.g === 'projecteur' || f.g === 'panneau').slice(0, ${LUMIERES_STUDIO_MAX}); // @studio
  const ambiante = liste.find((f) => f.g === 'amb');
  const eaux = liste.filter((f) => f.g === 'eau'); // @eau

  const cielPhysique = cielForme && cielForme.he !== undefined ? etatCielPhysique(cielForme.he) : null;
  const donneesPano = cielForme && cielForme.ci ? cielDe(cielForme.ci, options.redessiner) : undefined;
  const pano = donneesPano ? m.chargerCubeCiel(cielForme.ci, donneesPano) : null;

  const dirSoleil = soleil
    ? unite([nombre(soleil.dx), nombre(soleil.dy, -1), nombre(soleil.dz)])
    : cielPhysique
      ? cielPhysique.dirLumiere
      : unite([1, -1, -0.5]);
  const forceSoleil = soleil
    ? Math.max(0, nombre(soleil.i, 3))
    : cielPhysique
      ? cielPhysique.forceSoleil
      : lumieres.length // @!studio
      : (lumieres.length || studio.length) // @studio
        ? 0
        : 3;
  const couleurSoleil = soleil ? lineaire(soleil.c, [1, 1, 1]) : cielPhysique ? cielPhysique.couleurSoleil : [1, 1, 1];
  const couleurAmbiante = ambiante
    ? lineaire(ambiante.c, [1, 1, 1]).map((v) => v * Math.max(0, Math.min(1, nombre(ambiante.i, 0.2))))
    : cielPhysique
      ? cielPhysique.ambiante
      : pano
        ? pano.ambiante
        : [0.15, 0.15, 0.15];
  if (m.sondes) m.sondes.heure(cielForme && cielForme.he !== undefined ? nombre(cielForme.he, 12) : 12); // @indirecte
  if (m.sondes && m.sondes.suivre && cielForme && cielForme.he !== undefined) m.sondes.suivre(nombre(cielForme.he, 12), dirSoleil, couleurSoleil.map((v) => v * forceSoleil), clamp(nombre(cielForme.nu, 0), 0, 1)); // @suitsoleil

  const temps = etat.pas / 60;
  m.vent = options.vent; // @vent
  // Évaluation des poses d'animation une seule fois par image (partagée entre ombres et couleur).
  const dtAnim = etat.dernierPasAnim === undefined ? 0 : Math.max(0, (etat.pas - etat.dernierPasAnim) / 60);
  etat.dernierPasAnim = etat.pas;
  etat.anims ??= new Map();
  etat.lods ??= new Map();
  const posesParForme = new Map();
  const lotsParForme = new Map();
  const rangsModeles = new Map();
  const rangsLots = new Map();
  const porteeOmbres = soleil?.om ? Math.max(5, nombre(soleil.po, 60)) : 0;
  for (const f of liste) {
    if ((f.g === 'mod' || f.g === 'veh') && f.m) {
      const rang = rangsModeles.get(f.m) ?? 0;
      rangsModeles.set(f.m, rang + 1);
      let adresseChoisie = f.m;
      if (f.g === 'mod' && f.ml && f.dl !== undefined && nombre(f.dl, 0) > 0) {
        const cleLod = f.m + '|' + f.ml + '#' + rang;
        const dist = Math.hypot(nombre(f.x) - camera.oeil[0], nombre(f.y) - camera.oeil[1], nombre(f.z) - camera.oeil[2]);
        const loin = choisirLod(dist, nombre(f.dl, 0), etat.lods.get(cleLod));
        etat.lods.set(cleLod, loin);
        if (loin) {
          const modLoin = modeleDe(f.ml, options.redessiner);
          if (modLoin) adresseChoisie = f.ml;
        }
      }
      const modele = modeleDe(adresseChoisie, options.redessiner);
      if (!modele) continue;
      const cleAnim = adresseChoisie + '#' + rang;
      let etatAnim = etat.anims.get(cleAnim);
      if (!etatAnim) { etatAnim = {}; etat.anims.set(cleAnim, etatAnim); }
      posesParForme.set(f, { modele, adresse: adresseChoisie, mondes: evaluerModele(modele, f, dtAnim, etatAnim) });
    } else if (f.g === 'mods' && f.m) {
      const modP = modeleDe(f.m, options.redessiner);
      if (!modP) continue;
      const modL = f.ml ? modeleDe(f.ml, options.redessiner) : undefined;
      const rang = rangsLots.get(f.m) ?? 0;
      rangsLots.set(f.m, rang + 1);
      const cleLot = (f.$z ?? '__global__') + '|' + f.m + '|' + (f.ml ?? '') + '#' + rang;
      let lot = m.lotsInstances.get(cleLot);
      if (!lot) {
        lot = {
          cap: 0, nbSource: 0, init: false, statique: true,
          champs: new Float32Array(0), matrices: new Float32Array(0), etatLod: new Uint8Array(0),
          bufP: new Float32Array(0), bufL: new Float32Array(0), bufOP: new Float32Array(0), bufOL: new Float32Array(0),
          oeil: new Float32Array(3), vp: new Float32Array(16), portee: -1, seuil: -1, pOmb: -1,
          gpuP: { vbo: null, cap: 0, nb: 0, usage: 0, copie: new Float32Array(0) },
          gpuL: { vbo: null, cap: 0, nb: 0, usage: 0, copie: new Float32Array(0) },
          gpuOP: { vbo: null, cap: 0, nb: 0, usage: 0, copie: new Float32Array(0) },
          gpuOL: { vbo: null, cap: 0, nb: 0, usage: 0, copie: new Float32Array(0) },
        };
        m.lotsInstances.set(cleLot, lot);
      }
      m.acquerirRessource(f.$z ?? '__global__', 'lots', cleLot);
      preparerLotInstances(gl, lot, f.src, modP, modL, f, camera, etat.vueProjection, porteeOmbres);
      lotsParForme.set(f, {
        lot,
        modP, adrP: f.m, mondesP: posesDe(modP, undefined, 0),
        modL, adrL: f.ml, mondesL: modL ? posesDe(modL, undefined, 0) : null,
      });
    }
  }
  const envoyerOs = (modele, indicePeau, mondes) => {
    matricesOs(modele, indicePeau, mondes, m.tamponOs);
    gl.bindBuffer(gl.UNIFORM_BUFFER, m.uboOs);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, m.tamponOs);
  };

  // Enregistrement des placements de terrains pour « hauteur du terrain » et préchargement des tuiles LOD.
  const tuilesParTerrain = new Map();
  for (const f of liste) {
    if (f.g === 'terrain' && f.ht) {
      const p = {
        url: f.ht,
        ox: nombre(f.x),
        oy: nombre(f.y),
        oz: nombre(f.z),
        largeur: Math.max(0.1, nombre(f.l, 100)),
        profondeur: Math.max(0.1, nombre(f.p, 100)),
        hauteur: Math.max(0.01, nombre(f.h, 20)),
      };
      if (f.hf) placementsTerrains.set(f.hf, p);
      const t = terrainDe(f.ht, options.redessiner);
      if (t) {
        const cleT = f.ht + '|' + p.ox + '|' + p.oy + '|' + p.oz + '|' + p.largeur + '|' + p.profondeur + '|' + p.hauteur;
        let tuiles = m.tuilesTerrains.get(cleT);
        if (!tuiles) {
          tuiles = construireTuilesWeb(gl, t, p);
          m.tuilesTerrains.set(cleT, tuiles);
        }
        m.acquerirRessource(f.$z ?? '__global__', 'tuiles', cleT);
        tuilesParTerrain.set(f, { tuiles, placement: p });
      }
    }
  }

  // La matière (palier R1) : null pour un matériau sans lueur, occlusion, alpha, double face ni UV déplacées, qui garde
  // les programmes d'avant. Sinon les ${TAILLE_MATIERE} vec4 du programme « matière », son mode d'alpha et ses textures.
  const matiereMain = (mat, couleurLin, zone) => {
    if (!estMatiereMain(mat)) return null; // @!fines
    const fine = estFineMain(mat); // @fines
    if (!estMatiereMain(mat) && !fine) return null; // @fines
    const mx = m.preparerMatiere(); // @!fines
    const mx = fine ? matiereFine(gl, m.preparerMatiere()) : m.preparerMatiere(); // @fines
    const force = Math.max(0, nombre(mat.lu, 0));
    const lumiere = mat.lc !== undefined ? lineaire(mat.lc, couleurLin) : couleurLin;
    const transparence = mat.tr !== undefined ? clamp(nombre(mat.tr, 0), 0, 1) : 0;
    const rep = mat.rp !== undefined ? Math.max(0.0001, nombre(mat.rp, 1)) : 1;
    const mode = mat.tr !== undefined ? 2 : mat.dc ? 1 : 0;
    if (mat.t) m.acquerirRessource(zone, 'textures', mat.t);
    const tex = mat.t ? m.texture(mat.t, mat.t, m.blanc, zone) : null;
    return { mx, mode, doubleFace: true, tex, texLueur: null, occlusion: null, v: remplirMatiere({ rep, lueur: lumiere.map((c) => c * force), aTexLueur: false, forceOcclusion: 0, mode, seuil: mat.dc ? 0.5 : 0, alpha: 1 - transparence }) }; // @!fines
    return { mx, mode, doubleFace: true, tex, texLueur: null, occlusion: null, v: remplirMatiere({ rep, lueur: lumiere.map((c) => c * force), aTexLueur: false, forceOcclusion: 0, mode, seuil: mat.dc ? 0.5 : 0, alpha: 1 - transparence, fines: fine ? finesDe(clamp(nombre(mat.vn, 0), 0, 1), ${RUGOSITE_VERNIS}, couleurLin.map((c) => c * clamp(nombre(mat.ve, 0), 0, 1)), mat.r !== undefined ? nombre(mat.r, 0.5) : 0.5, clamp(nombre(mat.tl, 0), 0, 1), 0.1, nombre(mat.rf, 1.5)) : null }) }; // @fines
  };
  const matiereModele = (mat, adresse, modele, zone) => {
    if (!estMatiereModele(mat)) return null; // @!fines
    const fine = estFineModele(mat); // @fines
    if (!estMatiereModele(mat) && !fine) return null; // @fines
    const mx = m.preparerMatiere(); // @!fines
    const mx = fine ? matiereFine(gl, m.preparerMatiere()) : m.preparerMatiere(); // @fines
    const image = (idx) => {
      if (idx === undefined) return null;
      const cle = adresse + '#image' + idx;
      m.acquerirRessource(zone, 'textures', cle);
      return m.texture(cle, modele.blobs[idx], m.blanc, zone);
    };
    const force = mat.forceLueur ?? 1;
    const lueur = (mat.lueur ?? [0, 0, 0]).map((c) => c * force);
    const mode = mat.alpha === 'melange' ? 2 : mat.alpha === 'decoupe' ? 1 : 0; // @!fines
    const mode = mat.alpha === 'melange' || (fine && mat.transparence !== undefined) ? 2 : mat.alpha === 'decoupe' ? 1 : 0; // @fines
    const aTexLueur = mat.lueur !== undefined && mat.textureLueur !== undefined;
    return {
      mx, mode, doubleFace: mat.doubleFace === true,
      tex: image(mat.texture), texLueur: aTexLueur ? image(mat.textureLueur) : null, occlusion: image(mat.occlusion),
      v: remplirMatiere({ rep: 1, transformations: mat.transformations, uv2: mat.uv2, lueur, aTexLueur, forceOcclusion: mat.occlusion !== undefined ? (mat.forceOcclusion ?? 1) : 0, mode, seuil: mode === 1 ? (mat.seuil ?? 0.5) : 0, alpha: mat.couleur?.[3] ?? 1 }), // @!fines
      v: remplirMatiere({ rep: 1, transformations: mat.transformations, uv2: mat.uv2, lueur, aTexLueur, forceOcclusion: mat.occlusion !== undefined ? (mat.forceOcclusion ?? 1) : 0, mode, seuil: mode === 1 ? (mat.seuil ?? 0.5) : 0, alpha: (mat.couleur?.[3] ?? 1) * (1 - (mat.transparence ?? 0)), fines: fine ? finesDe(mat.vernis ?? 0, mat.rugositeVernis ?? ${RUGOSITE_VERNIS}, mat.couleurVelours ?? [0, 0, 0], mat.rugositeVelours ?? mat.rugosite ?? 0.5, mat.translucidite ?? 0, mat.epaisseur ?? 0.1, mat.refraction ?? 1.5) : null }), // @fines
    };
  };
  /** La passe d'ombre d'un matériau découpé : l'alpha de son image et le seuil. */
  const lierOmbreDecoupe = (uo, mt) => {
    gl.uniform4fv(uo.uMatiere, mt.v);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mt.tex ?? m.blanc);
    gl.uniform1i(uo.uTexture, 0);
  };

  // Passe profondeur des ombres (3 cascades) : exécutée uniquement si le soleil demande « ombres ».
  let cascades = null;
  if (soleil?.om) {
    const omb = m.preparerOmbres();
    cascades = matricesCascades(camera, options.largeur / options.hauteur, dirSoleil, soleil.po);
    gl.bindFramebuffer(gl.FRAMEBUFFER, omb.fbo);
    gl.viewport(0, 0, ${TAILLE_OMBRE}, ${TAILLE_OMBRE});
    gl.colorMask(false, false, false, false);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2.0, 4.0);
    for (let k = 0; k < ${CASCADES_OMBRES}; k++) {
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, omb.tex, 0, k);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      let progOmbre = null;
      const utiliserOmbre = (prog) => {
        if (progOmbre === prog) return prog.u;
        progOmbre = prog;
        gl.useProgram(prog.p);
        gl.uniformMatrix4fv(prog.u.uLumiereVP, false, cascades.matrices[k]);
        return prog.u;
      };
      for (const f of liste) {
        if (f.so) continue;
        const position = [nombre(f.x), nombre(f.y), nombre(f.z)];
        const rotation = (f.ph === 'mobile' && etat.monde?.orientation(f)) || quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz));
        const e = nombre(f.e, 1);
        if (f.g === 'cube' || f.g === 'sphere' || f.g === 'plan') {
          // Un transparent ne projette pas d'ombre ; un matériau découpé la découpe comme son image.
          const mt = matiereMain(f.mat ? etat.materiaux?.[f.mat] : undefined, [1, 1, 1], f.$z ?? '__global__');
          if (mt && mt.mode === 2) continue;
          const decoupe = mt && mt.v[46] > 0;
          const uo = utiliserOmbre(decoupe ? mt.mx.ombre : m.ombre);
          if (decoupe) lierOmbreDecoupe(uo, mt);
          const taille = f.g === 'sphere' ? [nombre(f.r, 1), nombre(f.r, 1), nombre(f.r, 1)] : [nombre(f.l, 1), f.g === 'plan' ? 1 : nombre(f.h, 1), nombre(f.p, 1)];
          gl.uniformMatrix4fv(uo.uModele, false, depuisTRS(position, rotation, taille.map((t) => t * e)));
          const g = mt ? m.geometrieR1(f.g) : m.geometries[f.g];
          gl.bindVertexArray(g.vao);
          gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
          appels++; triangles += g.n / 3; // @mesures
        } else if (f.g === 'terrain') {
          const infoT = tuilesParTerrain.get(f);
          if (!infoT) continue;
          const uo = utiliserOmbre(m.ombre);
          gl.uniformMatrix4fv(uo.uModele, false, identite());
          gl.enable(gl.CULL_FACE);
          gl.cullFace(gl.BACK);
          const distMax = Math.max(infoT.placement.largeur, infoT.placement.profondeur);
          for (const tuile of infoT.tuiles) {
            const dCam = Math.hypot(tuile.centre[0] - camera.oeil[0], tuile.centre[1] - camera.oeil[1], tuile.centre[2] - camera.oeil[2]);
            const lodIdx = dCam > distMax * 0.7 ? tuile.lods.length - 1 : dCam > distMax * 0.35 ? Math.min(1, tuile.lods.length - 1) : 0;
            const g = tuile.lods[lodIdx];
            gl.bindVertexArray(g.vao);
            gl.drawElements(gl.TRIANGLES, g.nSurface, gl.UNSIGNED_INT, 0);
            appels++; triangles += g.nSurface / 3; // @mesures
          }
          gl.disable(gl.CULL_FACE);
        } else if ((f.g === 'mod' || f.g === 'veh') && f.m) {
          const info = posesParForme.get(f);
          if (!info) continue;
          const { modele, adresse, mondes } = info;
          const racine = depuisTRS(position, rotation, [e, e, e]);
          modele.noeuds.forEach((noeud, i) => {
            if (noeud.maillage === undefined) return;
            modele.primitives[noeud.maillage].forEach((p, kk) => {
              const estPeau = noeud.peau !== undefined && p.J && p.W;
              const mt = matiereModele(modele.materiaux[p.materiau], adresse, modele, f.$z ?? '__global__');
              if (mt && mt.mode === 2) return;
              const decoupe = mt && mt.v[46] > 0;
              const cle = adresse + '#' + noeud.maillage + '#' + kk + (estPeau ? '#peau' : '') + (mt ? '#r1' : '');
              let t = m.tampons.get(cle);
              if (!t) { t = tamponDe(gl, estPeau ? { p: p.P, n: p.N, u: p.U, i: p.I, j: p.J, w: p.W, u4: mt ? uv4De(p.U, p.U2) : undefined } : { p: p.P, n: p.N, u: p.U, i: p.I, u4: mt ? uv4De(p.U, p.U2) : undefined }); m.tampons.set(cle, t); }
              if (estPeau) {
                const uo = utiliserOmbre(decoupe ? mt.mx.ombrePeau : m.ombrePeau);
                if (decoupe) lierOmbreDecoupe(uo, mt);
                envoyerOs(modele, noeud.peau, mondes);
                gl.uniformMatrix4fv(uo.uModele, false, racine);
              } else {
                const uo = utiliserOmbre(decoupe ? mt.mx.ombre : m.ombre); // @!vent
                const uo = utiliserOmbre(f.fe && options.vent ? programmeVent(gl, decoupe ? mt.mx.ombre : m.ombre) : decoupe ? mt.mx.ombre : m.ombre); // @vent
                if (f.fe && options.vent) { lierVent(gl, uo, options.vent, temps, modele, p, position, e); lierPlie(gl, t, p); } // @vent
                if (decoupe) lierOmbreDecoupe(uo, mt);
                gl.uniformMatrix4fv(uo.uModele, false, multiplier(racine, mondes[i]));
              }
              gl.bindVertexArray(t.vao);
              gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0);
              appels++; triangles += t.n / 3; // @mesures
            });
          });
        } else if (f.g === 'mods') {
          const info = lotsParForme.get(f);
          if (!info) continue;
          const tracerOmbreLot = (mod, adr, mondes, gpu) => {
            if (!mod || !gpu.vbo || gpu.nb <= 0) return;
            mod.noeuds.forEach((noeud, i) => {
              if (noeud.maillage === undefined) return;
              mod.primitives[noeud.maillage].forEach((p, kk) => {
                const mt = matiereModele(mod.materiaux[p.materiau], adr, mod, f.$z ?? '__global__');
                if (mt && mt.mode === 2) return;
                const decoupe = mt && mt.v[46] > 0;
                const uo = utiliserOmbre(decoupe ? mt.mx.ombreInst : m.ombreInst); // @!vent
                const uo = utiliserOmbre(f.fe && options.vent ? programmeVent(gl, decoupe ? mt.mx.ombreInst : m.ombreInst) : decoupe ? mt.mx.ombreInst : m.ombreInst); // @vent
                if (decoupe) lierOmbreDecoupe(uo, mt);
                gl.uniformMatrix4fv(uo.uModele, false, mondes[i]);
                const cle = adr + '#' + noeud.maillage + '#' + kk + '#inst' + (mt ? '#r1' : '');
                let t = m.tampons.get(cle);
                if (!t) { t = tamponDe(gl, { p: p.P, n: p.N, u: p.U, i: p.I, u4: mt ? uv4De(p.U, p.U2) : undefined }); m.tampons.set(cle, t); }
                // La peinture du feuillage d'abord : en l'attachant, « lierPlie » détache le tampon des instances. // @vent
                if (f.fe && options.vent) { lierVent(gl, uo, options.vent, temps, mod, p, [0, 0, 0], 1); lierPlie(gl, t, p); } // @vent
                lierVboInstances(gl, t, gpu.vbo);
                gl.drawElementsInstanced(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0, gpu.nb);
                appels++; triangles += (t.n / 3) * gpu.nb; // @mesures
              });
            });
          };
          tracerOmbreLot(info.modP, info.adrP, info.mondesP, info.lot.gpuOP);
          tracerOmbreLot(info.modL, info.adrL, info.mondesL, info.lot.gpuOL);
        }
      }
    }
    gl.bindVertexArray(null);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  const rayonsBrouillard = Boolean(brouillard && brouillard.ra && cascades); // @eau
  const cibleEau = (eaux.length || rayonsBrouillard) && !m.chaine ? cibleScenePourEau(m, largeur, hauteur) : null; // @!fines // @eau
  const cibleEau = (eaux.length || rayonsBrouillard || m.refractionVue) && !m.chaine ? cibleScenePourEau(m, largeur, hauteur) : null; // @fines // @eau
  if (cibleEau) gl.bindFramebuffer(gl.FRAMEBUFFER, cibleEau.fbo); // @eau
  gl.viewport(0, 0, largeur, hauteur);
  const fond = options.fond ? lineaire(options.fond(), [0, 0, 0]).map((v) => puissanceExacteHumalis(v, 1 / 2.2)) : null;
  gl.clearColor(fond ? fond[0] : 0, fond ? fond[1] : 0, fond ? fond[2] : 0, fond || options.ciel || cielForme ? 1 : 0);
  // @realiste:debut
  // Le rendu réaliste : la scène est dessinée dans sa texture en haute dynamique (le fond en lumière linéaire).
  const chaineImage = m.chaine;
  if (chaineImage) {
    chaineImage.mesurer = Boolean(options.mesurer);
    chaineImage.idMesures = options.id;
    chaineImage.commencer(largeur, hauteur);
    const fondLin = options.fond ? lineaire(options.fond(), [0, 0, 0]) : [0, 0, 0];
    gl.clearColor(fondLin[0], fondLin[1], fondLin[2], fond || options.ciel || cielForme ? 1 : 0);
  }
  // @realiste:fin
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  if (pano || cielPhysique || options.ciel) {
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(m.ciel.p);
    const uc = m.ciel.u;
    const modeCiel = pano ? 2 : cielPhysique ? 1 : 0;
    gl.uniform1i(uc.uModeCiel, modeCiel);
    gl.uniform3fv(uc.uHaut, ${JSON.stringify(CIEL.haut)});
    gl.uniform3fv(uc.uBas, ${JSON.stringify(CIEL.bas)});
    gl.uniformMatrix4fv(uc.uInvVueProj, false, invVueProj);
    gl.uniform3fv(uc.uCameraCiel, camera.oeil);
    gl.uniform3fv(uc.uSoleilCiel, cielPhysique ? cielPhysique.versSoleil : [-dirSoleil[0], -dirSoleil[1], -dirSoleil[2]]);
    gl.uniform1f(uc.uNuages, cielForme ? clamp(nombre(cielForme.nu, 0), 0, 1) : 0);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, pano ? pano.fond : m.cubeVide);
    gl.uniform1i(uc.uCielCube, 2);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    appels++; triangles += 1; // @mesures
  }
  // Les deux faces sont dessinées (la normale se retourne derrière) : un modèle mal orienté reste entier.
  gl.enable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  // Textures globales (ombres unité 1, reflets unité 2).
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, cascades ? m.preparerOmbres().tex : m.ombreVide);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, pano ? pano.reflets : m.cubeVide);
  gl.activeTexture(gl.TEXTURE0);
  const horizonDefaut = pano ? pano.horizon : cielPhysique ? cielPhysique.horizon : options.ciel ? ${JSON.stringify(CIEL.bas)}.map((v) => puissanceExacteHumalis(v, 2.2)) : [0.7, 0.78, 0.85];
  const lumPosPlat = lumieres.length ? lumieres.flatMap((l) => [nombre(l.x), nombre(l.y), nombre(l.z), Math.max(0.01, nombre(l.p, 10))]) : null;
  const lumColPlat = lumieres.length ? lumieres.flatMap((l) => lineaire(l.c, [1, 1, 1]).map((v) => v * Math.max(0, nombre(l.i, 10)))) : null;
  const studioPlat = preparerLumieresStudio(studio); // @studio
  const matricesOmbresPlat = cascades ? new Float32Array(cascades.matrices.flat()) : null;
  const soleilCielVec = cielPhysique ? cielPhysique.versSoleil : [-dirSoleil[0], -dirSoleil[1], -dirSoleil[2]];
  const nuagesVal = cielForme ? clamp(nombre(cielForme.nu, 0), 0, 1) : 0;
  const brouillardCouleur = brouillard && brouillard.c ? lineaire(brouillard.c, horizonDefaut) : horizonDefaut;
  const brouillardBornes = brouillard ? [Math.max(0, nombre(brouillard.db, 40)), Math.max(0, nombre(brouillard.fn, 220))] : [0, 0];
  // La passe de couleur : la vue principale (avec ombres et brouillard), puis chaque vue de dessus dans sa case (I3).
  const passeCouleur = (vp, oeil, principale) => {
    const prets = new Set();
    let progActif = null;
    if (principale && m.lieux && m.lieux.ecran) m.chaine.sortiesEcran(true); // @reflets // @realiste
    const utiliserFormes = (prog) => {
      if (progActif === prog) return prog.u;
      progActif = prog;
      gl.useProgram(prog.p);
      const u = prog.u;
      if (!prets.has(prog)) {
        prets.add(prog);
        gl.uniformMatrix4fv(u.uVueProjection, false, vp);
        gl.uniform3fv(u.uCamera, oeil);
        gl.uniform3fv(u.uSoleilDirection, dirSoleil);
        gl.uniform3fv(u.uSoleil, couleurSoleil.map((v) => v * forceSoleil));
        gl.uniform3fv(u.uAmbiante, couleurAmbiante);
        if (m.sondes) m.sondes.lier(u, ambiante ? couleurAmbiante : [0, 0, 0]); // @indirecte
        if (m.lieux) m.lieux.lier(u, oeil); // @reflets
        gl.uniform1i(u.uNombreLumieres, lumieres.length);
        if (lumPosPlat && lumColPlat) {
          gl.uniform4fv(u.uLumieres, lumPosPlat);
          gl.uniform3fv(u.uCouleursLumieres, lumColPlat);
        }
        // @studio:debut
        if (u.uNombreStudio !== undefined) {
          gl.uniform1i(u.uNombreStudio, studioPlat ? studioPlat.n : 0);
          if (studioPlat) {
            gl.uniform4fv(u.uStudioPos, studioPlat.pos);
            gl.uniform4fv(u.uStudioDir, studioPlat.dir);
            gl.uniform4fv(u.uStudioCol, studioPlat.col);
            gl.uniform4fv(u.uStudioU, studioPlat.axeU);
            gl.uniform4fv(u.uStudioV, studioPlat.axeV);
          }
        }
        // @studio:fin
        gl.uniform1i(u.uOmbres, 1);
        gl.uniform1i(u.uOmbresActives, cascades && principale ? 1 : 0);
        if (matricesOmbresPlat) {
          gl.uniformMatrix4fv(u.uMatricesOmbres, false, matricesOmbresPlat);
          gl.uniform4fv(u.uCoupesOmbres, cascades.coupes);
        } else {
          gl.uniform4fv(u.uCoupesOmbres, [0, 0, 0, 0]);
        }
        gl.uniform1i(u.uReflets, 2);
        gl.uniform1i(u.uModeEnv, pano ? 2 : cielPhysique ? 1 : 0);
        gl.uniform3fv(u.uSoleilCiel, soleilCielVec);
        gl.uniform1f(u.uNuagesCiel, nuagesVal);
        gl.uniform2f(u.uBrouillard, principale ? brouillardBornes[0] : 0, principale ? brouillardBornes[1] : 0);
        gl.uniform3fv(u.uBrouillardCouleur, brouillardCouleur);
        gl.uniform1i(u.uTexture, 0);
        gl.uniform1i(u.uRelief, 3);
        gl.uniform1i(u.uCarteRugosite, 4);
        gl.uniform1i(u.uTexturePente, 5);
        gl.uniform1i(u.uReliefPente, 6);
        gl.uniform1i(u.uCarteRugositePente, 7);
        // Les programmes « matière » (R1) : l'image de la lueur (unité 8) et l'occlusion cuite (unité 9).
        if (u.uMatiere) {
          gl.uniform1i(u.uTextureLueur, 8);
          gl.uniform1i(u.uOcclusion, 9);
        }
      }
      return u;
    };
    const lierMatiere = (u, mt) => {
      // @fines:debut
      // La réfraction (palier R4c) : la taille de la copie de la scène, son espace, et les axes de la caméra.
      if (fondRefraction && refringent(mt)) {
        mt.v.set([fondRefraction.l, fondRefraction.h, fondRefraction.lineaire ? 1 : 0, 1, vue[0], vue[4], vue[8], 0, vue[1], vue[5], vue[9], 0], ${TAILLE_MATIERE * 4 + 16});
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D, fondRefraction.couleur);
        gl.uniform1i(u.uFondRefraction, 7);
        gl.activeTexture(gl.TEXTURE0);
      }
      // @fines:fin
      gl.uniform4fv(u.uMatiere, mt.v);
      gl.activeTexture(gl.TEXTURE8);
      gl.bindTexture(gl.TEXTURE_2D, mt.texLueur ?? m.blanc);
      gl.activeTexture(gl.TEXTURE9);
      gl.bindTexture(gl.TEXTURE_2D, mt.occlusion ?? m.blanc);
      gl.activeTexture(gl.TEXTURE0);
    };
    // Les transparents de cette passe : dessinés après les opaques, triés (vide pour une scène sans transparence).
    const transparents = [];
    let fondRefraction = null; // @fines
    const distanceA = (p) => Math.hypot(p[0] - oeil[0], p[1] - oeil[1], p[2] - oeil[2]);
    const materiau = (u, couleur, metal, rugosite, tex, opts = null) => {
      gl.uniform4fv(u.uCouleur, [...couleur, 1]);
      gl.uniform1f(u.uMetal, Math.max(0, Math.min(1, metal)));
      gl.uniform1f(u.uRugosite, Math.max(0, Math.min(1, rugosite)));
      gl.uniform1f(u.uRepetition, Math.max(0.0001, nombre(opts?.rep, 1)));
      gl.uniform1f(u.uReliefActif, opts?.relief ? 1 : 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex ?? m.blanc);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, opts?.relief ?? m.normaleNeutre);
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, opts?.carteRug ?? m.blanc);
      if (opts?.pente) {
        const sp = opts.pente;
        gl.uniform1i(u.uPenteActive, 1);
        gl.uniform4fv(u.uCouleurPente, [...sp.couleur, 1]);
        gl.uniform1f(u.uMetalPente, Math.max(0, Math.min(1, sp.metal)));
        gl.uniform1f(u.uRugositePente, Math.max(0, Math.min(1, sp.rugosite)));
        gl.uniform1f(u.uRepetitionPente, Math.max(0.0001, nombre(sp.rep, 1)));
        gl.uniform1f(u.uReliefPenteActif, sp.relief ? 1 : 0);
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, sp.tex ?? m.blanc);
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D, sp.relief ?? m.normaleNeutre);
        gl.activeTexture(gl.TEXTURE7);
        gl.bindTexture(gl.TEXTURE_2D, sp.carteRug ?? m.blanc);
      } else {
        gl.uniform1i(u.uPenteActive, 0);
      }
      gl.activeTexture(gl.TEXTURE0);
    };
    const resoudreMat = (mat, couleurDefaut, zoneProprietaire = '__global__') => {
      const couleur = lineaire(mat ? mat.c : couleurDefaut, [0.8, 0.8, 0.8]);
      const metal = nombre(mat?.m, 0);
      const rugosite = mat?.r !== undefined ? nombre(mat.r, 0.5) : mat?.rg ? 1.0 : 0.5;
      if (mat?.t) m.acquerirRessource(zoneProprietaire, 'textures', mat.t);
      if (mat?.rl) m.acquerirRessource(zoneProprietaire, 'textures', mat.rl);
      if (mat?.rg) m.acquerirRessource(zoneProprietaire, 'textures', mat.rg);
      const tex = mat?.t ? m.texture(mat.t, mat.t, m.blanc, zoneProprietaire) : undefined;
      const relief = mat?.rl ? m.texture(mat.rl, mat.rl, m.normaleNeutre, zoneProprietaire) : undefined;
      const carteRug = mat?.rg ? m.texture(mat.rg, mat.rg, m.blanc, zoneProprietaire) : undefined;
      const rep = mat?.rp !== undefined ? nombre(mat.rp, 1) : 1;
      return { couleur, metal, rugosite, tex, relief, carteRug, rep };
    };
    const placer = (u, modele) => {
      gl.uniformMatrix4fv(u.uModele, false, modele);
      gl.uniformMatrix3fv(u.uNormales, false, normalesDe(modele));
    };
    for (const f of liste) {
      const position = [nombre(f.x), nombre(f.y), nombre(f.z)];
      // Un corps qui bouge (niveau 4) se dessine tourné comme lui.
      const rotation = (f.ph === 'mobile' && etat.monde?.orientation(f)) || quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz));
      const e = nombre(f.e, 1);
      const recoitOmbre = f.so ? 0 : 1;
      if (f.g === 'cube' || f.g === 'sphere' || f.g === 'plan') {
        const taille = f.g === 'sphere' ? [nombre(f.r, 1), nombre(f.r, 1), nombre(f.r, 1)] : [nombre(f.l, 1), f.g === 'plan' ? 1 : nombre(f.h, 1), nombre(f.p, 1)];
        const placement = depuisTRS(position, rotation, taille.map((t) => t * e));
        const mat = f.mat ? etat.materiaux?.[f.mat] : undefined;
        const rm = resoudreMat(mat, f.c, f.$z ?? '__global__');
        const mt = matiereMain(mat, rm.couleur, f.$z ?? '__global__');
        const tracerForme = () => {
          const u = utiliserFormes(mt ? mt.mx.formes : m.formes);
          gl.uniform1f(u.uRecoitOmbre, recoitOmbre);
          placer(u, placement);
          materiau(u, rm.couleur, rm.metal, rm.rugosite, rm.tex, rm);
          if (mt) lierMatiere(u, mt);
          const g = mt ? m.geometrieR1(f.g) : m.geometries[f.g];
          gl.bindVertexArray(g.vao);
          gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
          appels++; triangles += g.n / 3; // @mesures
        };
        if (mt && mt.mode === 2) transparents.push({ d: distanceA(position), doubleFace: mt.doubleFace, dessiner: tracerForme }); // @!fines
        if (mt && mt.mode === 2) transparents.push({ d: distanceA(position), doubleFace: mt.doubleFace, rf: refringent(mt), dessiner: tracerForme }); // @fines
        else tracerForme();
      } else if (f.g === 'terrain') {
        const infoT = tuilesParTerrain.get(f);
        if (!infoT) continue;
        const u = utiliserFormes(m.formes);
        gl.uniform1f(u.uRecoitOmbre, recoitOmbre);
        placer(u, identite());
        const mat = f.mat ? etat.materiaux?.[f.mat] : undefined;
        const rm = resoudreMat(mat, f.c, f.$z ?? '__global__');
        const matPente = f.mp ? etat.materiaux?.[f.mp] : undefined;
        const pente = matPente ? resoudreMat(matPente, undefined, f.$z ?? '__global__') : null;
        materiau(u, rm.couleur, rm.metal, rm.rugosite, rm.tex, { ...rm, pente });
        const distMax = Math.max(infoT.placement.largeur, infoT.placement.profondeur);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);
        for (const tuile of infoT.tuiles) {
          const dCam = Math.hypot(tuile.centre[0] - oeil[0], tuile.centre[1] - oeil[1], tuile.centre[2] - oeil[2]);
          // La vue de dessus prend le niveau de détail le plus grossier.
          const lodIdx = !principale || dCam > distMax * 0.7 ? tuile.lods.length - 1 : dCam > distMax * 0.35 ? Math.min(1, tuile.lods.length - 1) : 0;
          const g = tuile.lods[lodIdx];
          gl.bindVertexArray(g.vao);
          gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0);
          appels++; triangles += g.n / 3; // @mesures
        }
        gl.disable(gl.CULL_FACE);
      } else if ((f.g === 'mod' || f.g === 'veh') && f.m) {
        const info = posesParForme.get(f);
        if (!info) continue;
        const { modele, adresse, mondes } = info;
        const racine = depuisTRS(position, rotation, [e, e, e]);
        modele.noeuds.forEach((noeud, i) => {
          if (noeud.maillage === undefined) return;
          modele.primitives[noeud.maillage].forEach((p, k) => {
            const estPeau = noeud.peau !== undefined && p.J && p.W;
            const zProp = f.$z ?? '__global__';
            const mat = modele.materiaux[p.materiau];
            const mt = matiereModele(mat, adresse, modele, zProp);
            const cle = adresse + '#' + noeud.maillage + '#' + k + (estPeau ? '#peau' : '') + (mt ? '#r1' : '');
            let t = m.tampons.get(cle);
            if (!t) { t = tamponDe(gl, estPeau ? { p: p.P, n: p.N, u: p.U, i: p.I, j: p.J, w: p.W, u4: mt ? uv4De(p.U, p.U2) : undefined } : { p: p.P, n: p.N, u: p.U, i: p.I, u4: mt ? uv4De(p.U, p.U2) : undefined }); m.tampons.set(cle, t); }
            m.acquerirRessource(zProp, 'tampons', cle);
            const placement = estPeau ? racine : multiplier(racine, mondes[i]);
            const tracerPrimitive = () => {
            const u = utiliserFormes(estPeau ? (mt ? mt.mx.formesPeau : m.formesPeau) : (mt ? mt.mx.formes : m.formes)); // @!vent
            const venteux = Boolean(f.fe && options.vent && !estPeau); // @vent
            const u = utiliserFormes(estPeau ? (mt ? mt.mx.formesPeau : m.formesPeau) : venteux ? programmeVent(gl, mt ? mt.mx.formes : m.formes) : (mt ? mt.mx.formes : m.formes)); // @vent
            if (venteux) { lierVent(gl, u, options.vent, temps, modele, p, position, e); lierPlie(gl, t, p); } // @vent
            gl.uniform1f(u.uRecoitOmbre, recoitOmbre);
            if (estPeau) {
              // Peau GPU : les sommets statiques sont déformés sur la carte graphique par l'UBO d'os.
              envoyerOs(modele, noeud.peau, mondes);
            }
            placer(u, placement);
            const c = mat ? mat.couleur : [0.8, 0.8, 0.8, 1];
            const cleTex = mat && mat.texture !== undefined ? adresse + '#image' + mat.texture : null;
            const cleRel = mat && mat.relief !== undefined ? adresse + '#image' + mat.relief : null;
            const cleRug = mat && mat.carteRugosite !== undefined ? adresse + '#image' + mat.carteRugosite : null;
            if (cleTex) m.acquerirRessource(zProp, 'textures', cleTex);
            if (cleRel) m.acquerirRessource(zProp, 'textures', cleRel);
            if (cleRug) m.acquerirRessource(zProp, 'textures', cleRug);
            const texMod = cleTex ? m.texture(cleTex, modele.blobs[mat.texture], m.blanc, zProp) : undefined;
            const relMod = cleRel ? m.texture(cleRel, modele.blobs[mat.relief], m.normaleNeutre, zProp) : undefined;
            const rugMod = cleRug ? m.texture(cleRug, modele.blobs[mat.carteRugosite], m.blanc, zProp) : undefined;
            materiau(u, [c[0], c[1], c[2]], mat ? mat.metal : 0, mat ? mat.rugosite : 0.5, texMod, { relief: relMod, carteRug: rugMod, rep: 1 });
            if (mt) lierMatiere(u, mt);
            gl.bindVertexArray(t.vao);
            gl.drawElements(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0);
            appels++; triangles += t.n / 3; compterModele(adresse, t.n / 3, 1); // @mesures
            };
            if (mt && mt.mode === 2) transparents.push({ d: distanceA(placerPoint(placement, centrePrimitive(p))), doubleFace: mt.doubleFace, dessiner: tracerPrimitive }); // @!fines
            if (mt && mt.mode === 2) transparents.push({ d: distanceA(placerPoint(placement, centrePrimitive(p))), doubleFace: mt.doubleFace, rf: refringent(mt), dessiner: tracerPrimitive }); // @fines
            else tracerPrimitive();
          });
        });
      } else if (f.g === 'mods') {
        const info = lotsParForme.get(f);
        if (!info) continue;
        const tracerLot = (mod, adr, mondes, gpu) => {
          if (!mod || !gpu.vbo || gpu.nb <= 0) return;
          mod.noeuds.forEach((noeud, i) => {
            if (noeud.maillage === undefined) return;
            mod.primitives[noeud.maillage].forEach((p, k) => {
              const zProp = f.$z ?? '__global__';
              const mat = mod.materiaux[p.materiau];
              const mt = matiereModele(mat, adr, mod, zProp);
              const cle = adr + '#' + noeud.maillage + '#' + k + '#inst' + (mt ? '#r1' : '');
              let t = m.tampons.get(cle);
              if (!t) { t = tamponDe(gl, { p: p.P, n: p.N, u: p.U, i: p.I, u4: mt ? uv4De(p.U, p.U2) : undefined }); m.tampons.set(cle, t); }
              m.acquerirRessource(zProp, 'tampons', cle);
              const tracerInstances = () => {
              const u = utiliserFormes(mt ? mt.mx.formesInst : m.formesInst); // @!vent
              const u = utiliserFormes(f.fe && options.vent ? programmeVent(gl, mt ? mt.mx.formesInst : m.formesInst) : (mt ? mt.mx.formesInst : m.formesInst)); // @vent
              if (f.fe && options.vent) { lierVent(gl, u, options.vent, temps, mod, p, [0, 0, 0], 1); lierPlie(gl, t, p); } // @vent
              gl.uniform1f(u.uRecoitOmbre, recoitOmbre);
              placer(u, mondes[i]);
              const c = mat ? mat.couleur : [0.8, 0.8, 0.8, 1];
              const cleTex = mat && mat.texture !== undefined ? adr + '#image' + mat.texture : null;
              const cleRel = mat && mat.relief !== undefined ? adr + '#image' + mat.relief : null;
              const cleRug = mat && mat.carteRugosite !== undefined ? adr + '#image' + mat.carteRugosite : null;
              if (cleTex) m.acquerirRessource(zProp, 'textures', cleTex);
              if (cleRel) m.acquerirRessource(zProp, 'textures', cleRel);
              if (cleRug) m.acquerirRessource(zProp, 'textures', cleRug);
              const texMod = cleTex ? m.texture(cleTex, mod.blobs[mat.texture], m.blanc, zProp) : undefined;
              const relMod = cleRel ? m.texture(cleRel, mod.blobs[mat.relief], m.normaleNeutre, zProp) : undefined;
              const rugMod = cleRug ? m.texture(cleRug, mod.blobs[mat.carteRugosite], m.blanc, zProp) : undefined;
              materiau(u, [c[0], c[1], c[2]], mat ? mat.metal : 0, mat ? mat.rugosite : 0.5, texMod, { relief: relMod, carteRug: rugMod, rep: 1 });
              if (mt) lierMatiere(u, mt);
              lierVboInstances(gl, t, gpu.vbo);
              gl.drawElementsInstanced(gl.TRIANGLES, t.n, gl.UNSIGNED_INT, 0, gpu.nb);
              appels++; triangles += (t.n / 3) * gpu.nb; compterModele(adr, t.n / 3, gpu.nb); // @mesures
              };
              // Un lot transparent est trié d'un bloc, à la place de sa forme (ses instances ne sont pas triées entre elles).
              if (mt && mt.mode === 2) transparents.push({ d: distanceA(position), doubleFace: mt.doubleFace, dessiner: tracerInstances }); // @!fines
              if (mt && mt.mode === 2) transparents.push({ d: distanceA(position), doubleFace: mt.doubleFace, rf: refringent(mt), dessiner: tracerInstances }); // @fines
              else tracerInstances();
            });
          });
        };
        tracerLot(info.modP, info.adrP, info.mondesP, info.lot.gpuP);
        tracerLot(info.modL, info.adrL, info.mondesL, info.lot.gpuL);
      }
    }
    gl.bindVertexArray(null);
    if (principale && m.lieux && m.lieux.ecran) m.chaine.sortiesEcran(false); // @reflets // @realiste
    // Les dessins écrits à la main (« utiliser dessin 3d … ») : après les formes, dans la même passe.
    for (const f of liste) {
      if (f.g !== 'natif') continue;
      const dessin = DESSINS[f.n];
      if (typeof dessin !== 'function') {
        if (!signalees.has('natif:' + f.n)) { signalees.add('natif:' + f.n); signalerErreur(new Error('le dessin « ' + f.n + ' » n’a pas de fichier pour le web : ajoutez « sur web "./natif/….js" » à sa déclaration.')); }
        continue;
      }
      const e = nombre(f.e, 1);
      try {
        dessin({ gl, vueProjection: vp, camera: oeil, modele: depuisTRS([nombre(f.x), nombre(f.y), nombre(f.z)], quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz)), [e, e, e]), temps, reglages: f.r ?? {} }); // @!realiste
        dessin({ gl, vueProjection: vp, camera: oeil, modele: depuisTRS([nombre(f.x), nombre(f.y), nombre(f.z)], quaternionDe(nombre(f.rx), nombre(f.ry), nombre(f.rz)), [e, e, e]), temps, reglages: f.r ?? {}, lineaire: Boolean(m.chaine) }); // @realiste
      } catch (erreur) {
        if (!signalees.has('natif!' + f.n)) { signalees.add('natif!' + f.n); signalerErreur(erreur); }
      }
    }
    const tEau = mesurerR3 && principale && eaux.length ? attendreCarteR3(gl) : 0; // @r3mesures // @eau
    if (principale && eaux.length) { dessinerEaux(m, eaux, vp, oeil, temps, { dirSoleil, soleil: couleurSoleil.map((v) => v * forceSoleil), ambiante: couleurAmbiante, modeEnv: pano ? 2 : cielPhysique ? 1 : 0, soleilCiel: soleilCielVec, nuages: nuagesVal, brouillard: brouillardBornes, brouillardCouleur }); progActif = null; } // @eau
    if (tEau) noterR3(m, 'eauMs', tEau); // @r3mesures // @eau
    // Les transparents (palier R1) : après les opaques et les dessins écrits à la main, du plus loin au plus proche,
    // mélangés, sans écrire la profondeur. Une face double dessine son dos avant sa face. Rien à faire sans eux.
    if (transparents.length) {
      trierTransparents(transparents);
      // La réfraction (palier R4c) : la scène opaque est recopiée une fois, avant les verres qui la lisent. // @fines // @eau
      if (transparents.some((t) => t.rf)) m.refractionVue = true; // @fines // @eau
      if (principale && transparents.some((t) => t.rf)) fondRefraction = copierFondRefraction(m); // @fines // @eau
      progActif = null;
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.enable(gl.CULL_FACE);
      for (const t of transparents) {
        if (t.doubleFace) {
          gl.cullFace(gl.FRONT);
          t.dessiner();
        }
        gl.cullFace(gl.BACK);
        t.dessiner();
      }
      gl.disable(gl.CULL_FACE);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    }
  };
  // @reflets:debut
  // Les lieux de reflets (palier R3) : capturés au début, quand les modèles arrivent, et quand l'heure du ciel change.
  if (m.lieux) {
    const lieux = liste.filter((f) => f.g === 'refl');
    const heureCiel = cielForme && cielForme.he !== undefined ? nombre(cielForme.he, 12) : 12;
    const cielLieu = (invVp, oeil) => {
      if (!(pano || cielPhysique || options.ciel)) return;
      gl.disable(gl.DEPTH_TEST);
      gl.useProgram(m.ciel.p);
      const uc = m.ciel.u;
      gl.uniform1i(uc.uModeCiel, pano ? 2 : cielPhysique ? 1 : 0);
      gl.uniform3fv(uc.uHaut, ${JSON.stringify(CIEL.haut)});
      gl.uniform3fv(uc.uBas, ${JSON.stringify(CIEL.bas)});
      gl.uniformMatrix4fv(uc.uInvVueProj, false, invVp);
      gl.uniform3fv(uc.uCameraCiel, oeil);
      gl.uniform3fv(uc.uSoleilCiel, cielPhysique ? cielPhysique.versSoleil : [-dirSoleil[0], -dirSoleil[1], -dirSoleil[2]]);
      gl.uniform1f(uc.uNuages, cielForme ? clamp(nombre(cielForme.nu, 0), 0, 1) : 0);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, pano ? pano.fond : m.cubeVide);
      gl.uniform1i(uc.uCielCube, 2);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.DEPTH_TEST);
    };
    m.lieux.mesurer = Boolean(options.mesurer); // @r3mesures
    if (m.lieux.capturer(lieux, heureCiel, etat.pas, cielLieu, passeCouleur)) {
      if (options.mesurer) noterR3(m, 'captureMs', m.lieux.debutCapture, false); // @r3mesures
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, pano ? pano.reflets : m.cubeVide);
      gl.activeTexture(gl.TEXTURE0);
    }
  }
  // @reflets:fin
  passeCouleur(etat.vueProjection, camera.oeil, true); // @!realiste
  passeCouleur(chaineImage ? chaineImage.decaler(etat.vueProjection) : etat.vueProjection, camera.oeil, true); // @realiste
  const tRayons = mesurerR3 && rayonsBrouillard ? attendreCarteR3(gl) : 0; // @r3mesures // @rayons
  if (rayonsBrouillard) dessinerRayons(m, { invVueProj, oeil: camera.oeil, dirSoleil, soleil: couleurSoleil.map((v) => v * forceSoleil), brouillard: brouillardBornes, cascades, image: etat.pas }); // @rayons
  if (tRayons) noterR3(m, 'rayonsMs', tRayons); // @r3mesures // @rayons
  if (cibleEau) presenterCibleEau(m, cibleEau, largeur, hauteur); // @eau
  // @realiste:debut
  // Les passes d'image, jusqu'à l'écran : la mise au point suit sa fiche (ou sa distance) à chaque image.
  if (chaineImage) {
    const map = liste.find((f) => f.g === 'map');
    let miseAuPoint = null;
    if (map) {
      const b = map.s ? boite3d(map.s) : undefined;
      const nette = b ? Math.hypot(b.c[0] - camera.oeil[0], b.c[1] - camera.oeil[1], b.c[2] - camera.oeil[2]) : Math.max(0.05, nombre(map.d, 10));
      miseAuPoint = { nette, flou: clamp(nombre(map.fl, ${FLOU_DEFAUT}), 0, 1) }; // @!cinema
      miseAuPoint = { nette, flou: clamp(map.fl !== undefined ? nombre(map.fl, ${FLOU_DEFAUT}) : camera.ouverture !== undefined ? 1.4 / camera.ouverture : ${FLOU_DEFAUT}, 0, 1) }; // @cinema
    }
    chaineImage.terminer({ vueProjection: etat.vueProjection, invVueProjection: invVueProj, projection, invProjection: inverser(projection), miseAuPoint, largeurEcran: largeur, hauteurEcran: hauteur });
  }
  // @realiste:fin
  dessinerVuesDessus(m, liste, listeBrute, toile, largeur, hauteur, fond, passeCouleur);
  if (seqRes && seqRes.fonduNoir > 0) dessinerFonduNoir(m, seqRes.fonduNoir); // @sequence
  // @mesures:debut
  if (options.mesurer) {
    const dessinMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tDessin;
    enregistrerImageMesures(options.id, { dessinMs, appels, triangles, texturesOctets: m.texturesOctets() });
    if (profilerActif) enregistrerActifsMesures(options.id, [...modelesImage.values()], [...m.taillesTextures.values()]);
  }
  // @mesures:fin
  // @r3mesures:debut
  if (mesurerR3) {
    const noyau = m.sondes?.suivi?.dureeMs;
    if (noyau !== undefined) {
      const d = (m.dureesR3 ??= {});
      d.indirecteMs = d.indirecteMs === undefined ? noyau : d.indirecteMs * 0.7 + noyau * 0.3;
    }
    if (m.dureesR3) enregistrerR3Mesures(options.id, texteR3(m.dureesR3));
  }
  // @r3mesures:fin
}

/** Les boîtes posées qui font l'étendue d'une scène (la vue de dessus sans « qui suit » ni hauteur). */
function boitesEtendue(liste, listeBrute) {
  const boites = [];
  for (const f of liste) {
    const e = nombre(f.e, 1);
    if (f.g === 'cube' || f.g === 'plan') boites.push([nombre(f.x), nombre(f.z), (nombre(f.l, 1) * e) / 2, (nombre(f.p, 1) * e) / 2]);
    else if (f.g === 'sphere') boites.push([nombre(f.x), nombre(f.z), nombre(f.r, 1) * e, nombre(f.r, 1) * e]);
    else if (f.g === 'mod' || f.g === 'veh' || f.g === 'perso') boites.push([nombre(f.x), nombre(f.z), e, e]);
    else if (f.g === 'terrain') boites.push([nombre(f.x), nombre(f.z), nombre(f.l, 100) / 2, nombre(f.p, 100) / 2]);
  }
  // Un décor (6C) n'a pas d'étendue à lui : ses formes y entrent une fois chargées.
  for (const f of listeBrute) if ((f.g === 'zone' || f.g === 'morceau') && !f.tj) boites.push([nombre(f.x), nombre(f.z), nombre(f.r), nombre(f.r)]);
  return boites;
}

/**
 * Les vues de dessus (« vue de dessus de L par H … », I3) : une seconde passe WebGL 2 dans la case, découpée par
 * viewport et scissor, sans ombres ni ciel ni brouillard. La case est posée par la page (caseVueDessus, jeux.js).
 */
function dessinerVuesDessus(m, liste, listeBrute, toile, largeur, hauteur, fond, passeCouleur) {
  const gl = m.gl;
  // Le rythme : une décision par image pour toutes les vues (une image sur deux si la scène est lourde).
  const maintenant = performance.now();
  const duree = m.derniereImageDessus === undefined ? 1000 / 60 : maintenant - m.derniereImageDessus;
  m.derniereImageDessus = maintenant;
  m.rythmeDessus ??= new RythmeVueDessus();
  const redessiner = m.rythmeDessus.avancer(duree);
  m.vuesDessus ??= new Map();
  let etendue = null;
  for (const f of liste) {
    if (f.g !== 'dessus') continue;
    const r = caseVueDessus(toile, f.k);
    if (!r) continue;
    const [tl, th] = tailleTextureVueDessus(r.l, r.h);
    let v = m.vuesDessus.get(f.k);
    if (!v || v.tl !== tl || v.th !== th) {
      if (v) libererVueDessus(gl, v);
      v = creerVueDessus(gl, tl, th); // @!realiste
      v = creerVueDessus(gl, tl, th, Boolean(m.chaine)); // @realiste
      m.vuesDessus.set(f.k, v);
    }
    if (redessiner || !v.pret) {
      const suivie = boite3d(f.s);
      const hauteurEcrite = f.d !== undefined ? Math.max(0.5, nombre(f.d, 0)) : undefined;
      if (!suivie || hauteurEcrite === undefined) etendue ??= etendueVueDessus(boitesEtendue(liste, listeBrute));
      const centre = suivie ? suivie.c : [etendue.cx, 0, etendue.cz];
      const h = hauteurEcrite ?? hauteurVueDessus(etendue.demi);
      const oeil = [centre[0], centre[1] + h, centre[2]];
      const vp = multiplier(perspective(CHAMP_VUE_DESSUS, tl / th, PROCHE_VUE_DESSUS, h + LOIN_VUE_DESSUS), matriceVueDessus(oeil[0], oeil[1], oeil[2]));
      gl.bindFramebuffer(gl.FRAMEBUFFER, v.fbo);
      gl.viewport(0, 0, tl, th);
      const c = fond ?? FOND_VUE_DESSUS; // @!realiste
      const c = m.chaine ? fondVueDessusHd(fond ?? FOND_VUE_DESSUS) : fond ?? FOND_VUE_DESSUS; // @realiste
      gl.clearColor(c[0], c[1], c[2], 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      passeCouleur(vp, oeil, false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      v.pret = true;
    }
    // La recopie, à chaque image : la texture étirée dans la case (viewport et scissor).
    const y = hauteur - r.y - r.h;
    gl.viewport(r.x, y, r.l, r.h);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(r.x, y, r.l, r.h);
    copierVueDessus(gl, m, v.tex);
    gl.disable(gl.SCISSOR_TEST);
  }
  gl.viewport(0, 0, largeur, hauteur);
}

/** La texture d'une vue de dessus (couleur, profondeur) et son framebuffer. */
function creerVueDessus(gl, tl, th) { // @!realiste
function creerVueDessus(gl, tl, th, hd = false) { // @realiste
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tl, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); // @!realiste
  gl.texImage2D(gl.TEXTURE_2D, 0, hd ? gl.RGBA16F : gl.RGBA8, tl, th, 0, gl.RGBA, hd ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); // @realiste
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const prof = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, prof);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, tl, th);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, prof);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  return { fbo, tex, prof, tl, th, pret: false };
}
function libererVueDessus(gl, v) {
  gl.deleteFramebuffer(v.fbo);
  gl.deleteTexture(v.tex);
  gl.deleteRenderbuffer(v.prof);
}

/** La recopie d'une texture dans le viewport courant : un triangle qui le couvre, sans profondeur. */
const COPIE_SOMMETS = ${JSON.stringify(GLSL_COPIE_SOMMETS)};
const COPIE_PIXELS = ${JSON.stringify(GLSL_COPIE_PIXELS)};
// @realiste:debut
/** Une vue de dessus d'une scène réaliste : dessinée en haute dynamique, finie à la recopie comme avant (Reinhard, gamma). */
const COPIE_PIXELS_HD = ${JSON.stringify(GLSL_COPIE_PIXELS_HD)};
/** Le fond d'une vue de dessus en haute dynamique : la valeur que Reinhard puis le gamma ramènent à la couleur écrite. */
function fondVueDessusHd(c) {
  return c.map((v) => { const l = Math.min(0.95, puissanceExacteHumalis(v, 2.2)); return l / (1 - l); });
}
// @realiste:fin
function copierVueDessus(gl, m, tex) {
  m.copieDessus ??= programme(gl, COPIE_SOMMETS, COPIE_PIXELS); // @!realiste
  m.copieDessus ??= programme(gl, COPIE_SOMMETS, m.chaine ? COPIE_PIXELS_HD : COPIE_PIXELS); // @realiste
  gl.disable(gl.DEPTH_TEST);
  gl.useProgram(m.copieDessus.p);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(m.copieDessus.u.uImage, 0);
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
}
// @sequence:debut
const FONDU_NOIR_PIXELS = ${JSON.stringify('#version 300 es\nprecision mediump float;\nuniform float uAlpha;\nout vec4 sortie;\nvoid main() { sortie = vec4(0.0, 0.0, 0.0, uAlpha); }\n')};
function dessinerFonduNoir(m, alpha) {
  const gl = m.gl;
  m.fonduNoir ??= programme(gl, COPIE_SOMMETS, FONDU_NOIR_PIXELS);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(m.fonduNoir.p);
  gl.uniform1f(m.fonduNoir.u.uAlpha, Math.max(0, Math.min(1, alpha)));
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
}
// @sequence:fin

/** Le rayon de l'œil vers le point touché (coordonnées de la scène à l'écran) : son départ et sa direction. */
function rayon(etat, options, x, y) {
  if (!etat.vueProjection) return undefined;
  const inv = inverser(etat.vueProjection);
  const ndc = [(x / options.largeur) * 2 - 1, 1 - (y / options.hauteur) * 2];
  const ouvrir = (z) => { const v = [0, 1, 2, 3].map((l) => inv[l] * ndc[0] + inv[4 + l] * ndc[1] + inv[8 + l] * z + inv[12 + l]); return [v[0] / v[3], v[1] / v[3], v[2] / v[3]]; };
  const a = ouvrir(-1), b = ouvrir(1);
  return { o: a, d: unite(sous(b, a)) };
}
function touche(r, b) {
  if (!r || !b) return false;
  if (b.r !== undefined) {
    const oc = sous(r.o, b.c), p = point(oc, r.d), q = point(oc, oc) - b.r * b.r;
    return p * p - q >= 0 && (-p + Math.sqrt(Math.max(0, p * p - q))) >= 0;
  }
  let tmin = -Infinity, tmax = Infinity;
  for (let k = 0; k < 3; k++) {
    const lo = b.c[k] - b.d[k], hi = b.c[k] + b.d[k];
    if (Math.abs(r.d[k]) < 1e-9) { if (r.o[k] < lo || r.o[k] > hi) return false; continue; }
    let t1 = (lo - r.o[k]) / r.d[k], t2 = (hi - r.o[k]) / r.d[k];
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
  }
  return tmax >= Math.max(tmin, 0);
}
/** « si l'utilisateur touche voiture » : un doigt posé sur une scène 3d, dont le rayon rencontre la fiche. */
export function jeuObjetTouche(fiche) {
  const b = boite3d(fiche);
  for (const s of scenes) for (const p of s.poses.values()) if (touche(rayon(s.etat, s.options, p.x, p.y), b)) return true;
  return false;
}

// L'écouteur des sons placés : la caméra de la première scène 3d ouverte.
definirEcouteur((depuis) => {
  const s = scenes.values().next().value;
  const b = boite3d(depuis);
  if (!s?.etat.camera || !b) return undefined;
  return b.c;
});
let numeroScene3d = 0;
/** Les sources sonores d'une lecture (niveau 5G) : leur clé (ligne et rang), leur fichier, leur place, portée, volume. */
function sourcesDe(liste) {
  const rangs = new Map();
  const sources = [];
  for (const f of liste) {
    if (f.g !== 'son' || !f.au) continue;
    const rang = (rangs.get(f.k) ?? 0) + 1;
    rangs.set(f.k, rang);
    const place = f.s && typeof f.s === 'object' ? [nombre(f.s.x), nombre(f.s.y), nombre(f.s.z)] : [nombre(f.x), nombre(f.y), nombre(f.z)];
    sources.push({ cle: f.k + '#' + rang, adresse: f.au, x: place[0], y: place[1], z: place[2], portee: f.pt, volume: f.vo });
  }
  return sources;
}

// @reflets:debut
/** Une vue vers une face d'une carte cube (le haut de chaque face, comme OpenGL l'attend). */
function regarderFace(oeil, face) {
  const dirs = [[1, 0, 0, 0, -1, 0], [-1, 0, 0, 0, -1, 0], [0, 1, 0, 0, 0, 1], [0, -1, 0, 0, 0, -1], [0, 0, 1, 0, -1, 0], [0, 0, -1, 0, -1, 0]][face];
  const z = [-dirs[0], -dirs[1], -dirs[2]];
  const x = unite(croix([dirs[3], dirs[4], dirs[5]], z));
  const y = croix(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -point(x, oeil), -point(y, oeil), -point(z, oeil), 1];
}
/**
 * Les lieux de reflets d'une scène (palier R3, phrase 68) : leurs programmes « reflets » remplacent ceux d'avant
 * (avec la lumière indirecte s'il y en a), et chaque lieu a sa carte cube, capturée depuis son centre (formes et ciel)
 * puis floutée par niveaux (mipmaps) pour les matériaux rugueux.
 */
function activerLieux(m) {
  const gl = m.gl;
  const hd = Boolean(m.chaine); // @realiste
  const hd = false; // @!realiste
  const ind = Boolean(m.sondes);
  const lierOs = (p) => { const i = gl.getUniformBlockIndex(p, 'OsHumalis'); if (i !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, i, 0); };
  const pixels = ind ? (hd ? ${chaine('§PIXELS_HD_IND_REFL§')} : ${chaine('§PIXELS_IND_REFL§')}) : (hd ? ${chaine('§PIXELS_HD_REFL§')} : ${chaine('§PIXELS_REFL§')}); // @!realiste
  const pixelsR1 = ind ? (hd ? ${chaine('§PIXELS_R1_HD_IND_REFL§')} : ${chaine('§PIXELS_R1_IND_REFL§')}) : (hd ? ${chaine('§PIXELS_R1_HD_REFL§')} : ${chaine('§PIXELS_R1_REFL§')}); // @!realiste
  // @realiste:debut
  // Avec le rendu réaliste, sur ordinateur : les reflets à l'écran (choix C4) ; les programmes écrivent aussi le terme
  // et le poids du reflet.
  const ecran = hd && !globalThis.matchMedia?.('(pointer: coarse)').matches;
  const pixels = ecran ? (ind ? ${chaine('§PIXELS_HD_IND_REFL_ECRAN§')} : ${chaine('§PIXELS_HD_REFL_ECRAN§')}) : ind ? (hd ? ${chaine('§PIXELS_HD_IND_REFL§')} : ${chaine('§PIXELS_IND_REFL§')}) : (hd ? ${chaine('§PIXELS_HD_REFL§')} : ${chaine('§PIXELS_REFL§')});
  const pixelsR1 = ecran ? (ind ? ${chaine('§PIXELS_R1_HD_IND_REFL_ECRAN§')} : ${chaine('§PIXELS_R1_HD_REFL_ECRAN§')}) : ind ? (hd ? ${chaine('§PIXELS_R1_HD_IND_REFL§')} : ${chaine('§PIXELS_R1_IND_REFL§')}) : (hd ? ${chaine('§PIXELS_R1_HD_REFL§')} : ${chaine('§PIXELS_R1_REFL§')});
  if (ecran) m.chaine.activerEcran();
  // @realiste:fin
  m.formes = programme(gl, ${chaine('§SOMMETS§')}, pixels);
  m.formesPeau = programme(gl, ${chaine('§SOMMETS_PEAU§')}, pixels);
  m.formesInst = programme(gl, ${chaine('§SOMMETS_INSTANCES§')}, pixels);
  lierOs(m.formesPeau.p);
  const preparer = m.preparerMatiere;
  let deja = null;
  m.preparerMatiere = () => {
    const mx = preparer();
    if (mx !== deja) {
      deja = mx;
      mx.formes = programme(gl, ${chaine('§SOMMETS_R1§')}, pixelsR1);
      mx.formesPeau = programme(gl, ${chaine('§SOMMETS_PEAU_R1§')}, pixelsR1);
      mx.formesInst = programme(gl, ${chaine('§SOMMETS_INSTANCES_R1§')}, pixelsR1);
      lierOs(mx.formesPeau.p);
    }
    return mx;
  };
  const taille = globalThis.matchMedia?.('(pointer: coarse)').matches ? 128 : 256;
  const niveaux = Math.log2(taille);
  const cartes = new Map();
  const profondeur = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, profondeur);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, taille, taille);
  const fbo = gl.createFramebuffer();
  let actifs = [];
  const s = {};
  s.ecran = ecran; // @realiste
  /** Capture les lieux qui le demandent ; vrai si une carte a été refaite (l'appelant rétablit ses textures). */
  s.capturer = (lieux, heure, pas, ciel, passe) => {
    actifs = lieux.map((f) => ({ c: [nombre(f.x), nombre(f.y), nombre(f.z)], d: [Math.max(0.05, nombre(f.l, 1) / 2), Math.max(0.05, nombre(f.h, 1) / 2), Math.max(0.05, nombre(f.p, 1) / 2)] }));
    const cibleAvant = gl.getParameter(gl.FRAMEBUFFER_BINDING);
    const vueAvant = gl.getParameter(gl.VIEWPORT);
    let refait = false;
    for (const a of actifs) {
      const cle = a.c.join(',') + '|' + a.d.join(',');
      let carte = cartes.get(cle);
      if (!carte) {
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex);
        for (let f = 0; f < 6; f++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, hd ? gl.RGBA16F : gl.RGBA8, taille, taille, 0, gl.RGBA, hd ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        for (const axe of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, axe, gl.CLAMP_TO_EDGE);
        carte = { tex, heure: null, pas: -1 };
        cartes.set(cle, carte);
      }
      a.carte = carte;
      // Au début, après les arrivées de modèles (images 30 et 120), et quand l'heure a changé d'un quart d'heure.
      const doit = carte.pas < 0 || (carte.pas < 30 && pas >= 30) || (carte.pas < 120 && pas >= 120) || (carte.heure !== null && Math.abs(carte.heure - heure) > 0.25);
      if (!doit || refait) continue;
      if (s.mesurer) s.debutCapture = attendreCarteR3(gl); // @r3mesures
      // La carte qu'on dessine ne doit pas être lue en même temps (boucle entre la cible et la texture) : pendant la
      // capture, les lieux ne reflètent rien.
      s.enCapture = true;
      for (const unite of [${UNITES_LIEUX[0]}, ${UNITES_LIEUX[1]}]) {
        gl.activeTexture(gl.TEXTURE0 + unite);
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, m.cubeVide);
      }
      gl.activeTexture(gl.TEXTURE0);
      const proj = perspective(90, 1, 0.1, 1000);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, profondeur);
      gl.viewport(0, 0, taille, taille);
      for (let f = 0; f < 6; f++) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, carte.tex, 0);
        gl.clearColor(0, 0, 0, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const vp = multiplier(proj, regarderFace(a.c, f));
        ciel(inverser(vp), a.c);
        passe(vp, a.c, false);
      }
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, carte.tex);
      gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
      carte.pas = pas;
      carte.heure = heure;
      refait = true;
      s.enCapture = false;
    }
    if (refait) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, cibleAvant);
      gl.viewport(vueAvant[0], vueAvant[1], vueAvant[2], vueAvant[3]);
    }
    return refait;
  };
  /** Les deux lieux les plus proches de la caméra, le plus petit d'abord. */
  s.lier = (u, oeil) => {
    if (u.uLieu0 === undefined) return;
    const proches = s.enCapture ? [] : [...actifs].filter((a) => a.carte && a.carte.pas >= 0).sort((a, b) => Math.hypot(...sous(a.c, oeil)) - Math.hypot(...sous(b.c, oeil))).slice(0, 2).sort((a, b) => a.d[0] * a.d[1] * a.d[2] - b.d[0] * b.d[1] * b.d[2]);
    const centres = new Float32Array(8), demis = new Float32Array(8);
    proches.forEach((a, k) => {
      centres.set([a.c[0], a.c[1], a.c[2], niveaux], k * 4);
      demis.set([a.d[0], a.d[1], a.d[2], hd ? 0 : 1], k * 4);
      gl.activeTexture(gl.TEXTURE0 + (k === 0 ? ${UNITES_LIEUX[0]} : ${UNITES_LIEUX[1]}));
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, a.carte.tex);
    });
    for (let k = proches.length; k < 2; k++) {
      gl.activeTexture(gl.TEXTURE0 + (k === 0 ? ${UNITES_LIEUX[0]} : ${UNITES_LIEUX[1]}));
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, m.cubeVide);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(u.uLieu0, ${UNITES_LIEUX[0]});
    gl.uniform1i(u.uLieu1, ${UNITES_LIEUX[1]});
    gl.uniform4fv(u.uLieuCentre, centres);
    gl.uniform4fv(u.uLieuDemi, demis);
  };
  return s;
}
// @reflets:fin
// @rayons:debut
/**
 * Les rayons du soleil dans le brouillard (palier R3, phrase 70) : une marche au quart de la résolution, qui lit la
 * profondeur de la scène et les ombres du soleil, puis un ajout à la scène (mélange additif).
 */
function dessinerRayons(m, r) {
  const gl = m.gl;
  const hd = Boolean(m.chaine);
  const scene = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const profondeur = gl.getFramebufferAttachmentParameter(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
  if (!profondeur) return;
  const [vx, vy, l, h] = gl.getParameter(gl.VIEWPORT);
  const ql = Math.max(1, Math.ceil(l / 4)), qh = Math.max(1, Math.ceil(h / 4));
  if (!m.cibleRayons || m.cibleRayons.l !== ql || m.cibleRayons.h !== qh) {
    if (m.cibleRayons) { gl.deleteFramebuffer(m.cibleRayons.fbo); gl.deleteTexture(m.cibleRayons.tex); }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, ql, qh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    m.cibleRayons = { fbo, tex, l: ql, h: qh };
  }
  m.programmeRayons ??= programme(gl, COPIE_SOMMETS, RAYONS_PIXELS);
  m.compositionRayons ??= {};
  const compo = (m.compositionRayons[hd ? 'hd' : 'ldr'] ??= programme(gl, COPIE_SOMMETS, hd ? RAYONS_COMPOSITION_HD : RAYONS_COMPOSITION));
  gl.bindFramebuffer(gl.FRAMEBUFFER, m.cibleRayons.fbo);
  gl.viewport(0, 0, ql, qh);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  const p = m.programmeRayons;
  gl.useProgram(p.p);
  gl.activeTexture(gl.TEXTURE9);
  gl.bindTexture(gl.TEXTURE_2D, profondeur);
  gl.uniform1i(p.u.uProfondeur, 9);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, m.preparerOmbres().tex);
  gl.uniform1i(p.u.uOmbres, 1);
  gl.activeTexture(gl.TEXTURE0);
  gl.uniformMatrix4fv(p.u.uMatricesOmbres, false, new Float32Array(r.cascades.matrices.flat()));
  gl.uniform4fv(p.u.uCoupesOmbres, r.cascades.coupes);
  gl.uniformMatrix4fv(p.u.uInvVueProj, false, r.invVueProj);
  gl.uniform3fv(p.u.uCamera, r.oeil);
  gl.uniform3fv(p.u.uSoleilDirection, r.dirSoleil);
  gl.uniform3fv(p.u.uSoleil, r.soleil);
  gl.uniform2fv(p.u.uBrouillard, r.brouillard);
  gl.uniform1f(p.u.uImage, r.image % 64);
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, scene);
  gl.viewport(vx, vy, l, h);
  gl.useProgram(compo.p);
  gl.activeTexture(gl.TEXTURE9);
  gl.bindTexture(gl.TEXTURE_2D, m.cibleRayons.tex);
  gl.uniform1i(compo.u.uRayons, 9);
  gl.activeTexture(gl.TEXTURE0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.BLEND);
  gl.enable(gl.DEPTH_TEST);
}
const RAYONS_PIXELS = ${JSON.stringify(GLSL_RAYONS_PIXELS)};
const RAYONS_COMPOSITION = ${JSON.stringify(glslRayonsComposition(false))};
const RAYONS_COMPOSITION_HD = ${JSON.stringify(glslRayonsComposition(true))};
// @rayons:fin
// @eau:debut
/**
 * L'eau (palier R3, phrase 69). Elle voit le fond : la scène déjà dessinée est recopiée (couleur et profondeur) avant
 * elle. Sans rendu réaliste, une scène qui a de l'eau est dessinée hors écran, puis recopiée à l'écran (choix C5).
 */
function texture2dEau(gl, l, h, interne, format, type) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, interne, l, h, 0, format, type, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, interne === gl.DEPTH_COMPONENT24 && v === gl.LINEAR ? gl.NEAREST : v);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function cibleEauDe(gl, ancienne, l, h, hd) {
  if (ancienne && ancienne.l === l && ancienne.h === h && ancienne.hd === hd) return ancienne;
  if (ancienne) { gl.deleteFramebuffer(ancienne.fbo); gl.deleteTexture(ancienne.couleur); gl.deleteTexture(ancienne.profondeur); }
  const couleur = texture2dEau(gl, l, h, hd ? gl.RGBA16F : gl.RGBA8, gl.RGBA, hd ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE);
  const profondeur = texture2dEau(gl, l, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, couleur, 0);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, profondeur, 0);
  return { fbo, couleur, profondeur, l, h, hd };
}
/** La cible hors écran d'une scène qui a de l'eau, sans rendu réaliste. */
function cibleScenePourEau(m, l, h) {
  m.cibleEau = cibleEauDe(m.gl, m.cibleEau, l, h, false);
  return m.cibleEau;
}
// @fines:debut
/**
 * La réfraction (palier R4c, choix C12) : la scène opaque, déjà dessinée hors écran (ou dans la chaîne du rendu
 * réaliste), recopiée pour les verres. Au premier tour, la scène est encore à l'écran : les verres gardent le mélange.
 */
function copierFondRefraction(m) {
  const gl = m.gl;
  const source = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  if (!source) return null;
  const hd = Boolean(m.chaine);
  const [vx, vy, l, h] = gl.getParameter(gl.VIEWPORT);
  m.copieRefraction = cibleEauDe(gl, m.copieRefraction, l, h, hd);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, m.copieRefraction.fbo);
  gl.blitFramebuffer(vx, vy, vx + l, vy + h, 0, 0, l, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, source);
  gl.viewport(vx, vy, l, h);
  return { couleur: m.copieRefraction.couleur, l, h, lineaire: hd };
}
// @fines:fin
/** La grille de l'eau : (N + 1)² sommets entre 0 et 1. */
function grilleEau(gl) {
  const n = ${CASES_EAU};
  const sommets = new Float32Array((n + 1) * (n + 1) * 2);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { sommets[(j * (n + 1) + i) * 2] = i / n; sommets[(j * (n + 1) + i) * 2 + 1] = j / n; }
  const indices = new Uint32Array(n * n * 6);
  let k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1;
    indices.set([a, c, b, b, c, d], k);
    k += 6;
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, sommets, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ib = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, n: indices.length };
}
/** Les eaux de la scène, après les opaques : la scène est recopiée, puis chaque eau la lit (fond, épaisseur). */
function dessinerEaux(m, eaux, vp, oeil, temps, r) {
  const gl = m.gl;
  const hd = Boolean(m.chaine);
  const source = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  const [vx, vy, l, h] = gl.getParameter(gl.VIEWPORT);
  m.copieEau = cibleEauDe(gl, m.copieEau, l, h, hd);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, source);
  gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, m.copieEau.fbo);
  gl.blitFramebuffer(vx, vy, vx + l, vy + h, 0, 0, l, h, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, source);
  gl.viewport(vx, vy, l, h);
  m.programmesEau ??= {};
  const prog = (m.programmesEau[hd ? 'hd' : 'ldr'] ??= programme(gl, EAU_SOMMETS, hd ? EAU_PIXELS_HD : EAU_PIXELS)); // @!vent
  // Le vent (palier R4d, choix C16) : les vagues suivent sa direction, leur hauteur × (0,5 + force). // @vent
  const vent = m.vent; // @vent
  const prog = vent ? (m.programmesEau[hd ? 'hd-vent' : 'ldr-vent'] ??= programme(gl, EAU_SOMMETS_VENT, hd ? EAU_PIXELS_HD_VENT : EAU_PIXELS_VENT)) : (m.programmesEau[hd ? 'hd' : 'ldr'] ??= programme(gl, EAU_SOMMETS, hd ? EAU_PIXELS_HD : EAU_PIXELS)); // @vent
  m.grilleEau ??= grilleEau(gl);
  const u = prog.u;
  gl.useProgram(prog.p);
  gl.uniformMatrix4fv(u.uVueProjection, false, vp);
  gl.uniform3fv(u.uCamera, oeil);
  gl.uniform3fv(u.uSoleilDirection, r.dirSoleil);
  gl.uniform3fv(u.uSoleil, r.soleil);
  gl.uniform3fv(u.uAmbiante, r.ambiante);
  gl.uniform1i(u.uModeEnv, r.modeEnv);
  gl.uniform1i(u.uReflets, 2);
  gl.uniform3fv(u.uSoleilCiel, r.soleilCiel);
  gl.uniform1f(u.uNuagesCiel, r.nuages);
  gl.uniform2fv(u.uBrouillard, r.brouillard);
  gl.uniform3fv(u.uBrouillardCouleur, r.brouillardCouleur);
  gl.uniform2f(u.uTailleEcran, l, h);
  gl.uniform1f(u.uTemps, temps);
  gl.activeTexture(gl.TEXTURE9);
  gl.bindTexture(gl.TEXTURE_2D, m.copieEau.couleur);
  gl.uniform1i(u.uCouleurScene, 9);
  gl.activeTexture(gl.TEXTURE10);
  gl.bindTexture(gl.TEXTURE_2D, m.copieEau.profondeur);
  gl.uniform1i(u.uProfondeurScene, 10);
  gl.activeTexture(gl.TEXTURE0);
  gl.enable(gl.DEPTH_TEST);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.disable(gl.CULL_FACE);
  gl.bindVertexArray(m.grilleEau.vao);
  for (const e of eaux) {
    gl.uniform3f(u.uPlace, nombre(e.x), nombre(e.y), nombre(e.z));
    gl.uniform2f(u.uTaille, Math.max(0.01, nombre(e.l, 10)), Math.max(0.01, nombre(e.p, 10)));
    gl.uniform1f(u.uForce, clamp(nombre(e.vg, 0.2), 0, 1)); // @!vent
    gl.uniform1f(u.uForce, clamp(nombre(e.vg, 0.2), 0, 1) * (vent ? 0.5 + vent.f : 1)); // @vent
    if (vent) { const a = atan2ExactHumalis(vent.z, vent.x) - atan2ExactHumalis(0.6, 0.8); gl.uniform2f(u.uVentEau, cosinusExactHumalis(a), sinusExactHumalis(a)); } // @vent
    gl.uniform3fv(u.uCouleurEau, lineaire(e.c, [0.03, 0.16, 0.17]));
    gl.drawElements(gl.TRIANGLES, m.grilleEau.n, gl.UNSIGNED_INT, 0);
  }
  gl.bindVertexArray(null);
}
/** La scène hors écran (avec de l'eau, sans rendu réaliste), recopiée à l'écran. */
function presenterCibleEau(m, cible, largeur, hauteur) {
  const gl = m.gl;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, largeur, hauteur);
  m.copieEcranEau ??= programme(gl, COPIE_SOMMETS, COPIE_PIXELS);
  gl.useProgram(m.copieEcranEau.p);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, cible.couleur);
  gl.uniform1i(m.copieEcranEau.u.uImage, 0);
  gl.bindVertexArray(null);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
}
const EAU_SOMMETS = ${JSON.stringify(GLSL_EAU_SOMMETS)};
const EAU_PIXELS = ${JSON.stringify(GLSL_EAU_PIXELS)};
const EAU_PIXELS_HD = ${JSON.stringify(GLSL_EAU_PIXELS_HD)};
const EAU_SOMMETS_VENT = ${JSON.stringify(GLSL_EAU_SOMMETS_VENT)}; // @vent
const EAU_PIXELS_VENT = ${JSON.stringify(GLSL_EAU_PIXELS_VENT)}; // @vent
const EAU_PIXELS_HD_VENT = ${JSON.stringify(GLSL_EAU_PIXELS_HD_VENT)}; // @vent
// @eau:fin
// @indirecte:debut
/** Un demi-flottant en nombre, et l'inverse (la lumière indirecte se range en demi-flottants). */
function depuisDemi(h) {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * f * 5.960464477539063e-8;
  if (e === 0x1f) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * puissanceExacteHumalis(2, e - 15);
}
const tamponDemi = new DataView(new ArrayBuffer(4));
function versDemi(v) {
  tamponDemi.setFloat32(0, v);
  const x = tamponDemi.getUint32(0);
  const signe = (x >>> 16) & 0x8000;
  const e = ((x >>> 23) & 0xff) - 112;
  const m = x & 0x7fffff;
  if (((x >>> 23) & 0xff) === 0xff) return signe | 0x7c00;
  if (e >= 0x1f) return signe | 0x7c00;
  if (e <= 0) return e < -10 ? signe : signe | (((m | 0x800000) >> (1 - e)) + 0x1000 >> 13);
  const d = signe | (e << 10) | (m >> 13);
  return m & 0x1000 ? d + 1 : d;
}
/** La lumière indirecte cuite (.hlum, palier R3) : la grille, les heures (demi-flottants), la part de ciel et la vie. */
function lireHlum(octets, adresse) {
  const vue = new DataView(octets);
  if (vue.getUint32(0, false) !== 0x484c554d) throw new Error('« ' + adresse + ' » n’est pas une lumière indirecte cuite par Humalis.');
  const longueur = vue.getUint32(8, true);
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(octets, 12, longueur)));
  let o = 12 + longueur;
  const heures = j.heures.map((h) => { const d = new Uint16Array(octets.slice(o, o + j.sondes * 24)); o += j.sondes * 24; return { heure: h, d }; });
  const lu = { origine: j.origine, pas: j.pas, n: j.n, sondes: j.sondes, heures, cielVie: new Uint8Array(octets.slice(o, o + j.sondes * 4)) };
  // @suitsoleil:debut
  o += j.sondes * 4;
  if (j.suit) {
    const noeuds = octets.slice(o, o + j.suit.noeuds * 32);
    o += j.suit.noeuds * 32;
    const triangles = new Float32Array(octets.slice(o, o + j.suit.triangles * 36));
    o += j.suit.triangles * 36;
    const matieres = new Float32Array(octets.slice(o, o + j.suit.triangles * 24));
    lu.suit = { noeuds, triangles, matieres, echelles: j.suit.echelles, ponctuelles: j.suit.ponctuelles };
  }
  // @suitsoleil:fin
  return lu;
}
/**
 * Les sondes d'une scène : ses programmes « indirecte » remplacent ceux d'avant (la matière R1 aussi, au premier
 * besoin), et ses quatre textures 3D sont chargées dès que le fichier arrive ; d'ici là, l'ambiance d'avant reste.
 */
function sondesIndirectes(m, adresse, redessiner) {
  const gl = m.gl;
  const hd = Boolean(m.chaine); // @realiste
  const lierOs = (p) => { const i = gl.getUniformBlockIndex(p, 'OsHumalis'); if (i !== gl.INVALID_INDEX) gl.uniformBlockBinding(p, i, 0); };
  const pixels = ${chaine('§PIXELS_IND§')}; // @!realiste
  const pixelsR1 = ${chaine('§PIXELS_R1_IND§')}; // @!realiste
  const pixels = hd ? ${chaine('§PIXELS_HD_IND§')} : ${chaine('§PIXELS_IND§')}; // @realiste
  const pixelsR1 = hd ? ${chaine('§PIXELS_R1_HD_IND§')} : ${chaine('§PIXELS_R1_IND§')}; // @realiste
  m.formes = programme(gl, ${chaine('§SOMMETS§')}, pixels);
  m.formesPeau = programme(gl, ${chaine('§SOMMETS_PEAU§')}, pixels);
  m.formesInst = programme(gl, ${chaine('§SOMMETS_INSTANCES§')}, pixels);
  lierOs(m.formesPeau.p);
  const preparer = m.preparerMatiere;
  let deja = null;
  m.preparerMatiere = () => {
    const mx = preparer();
    if (mx !== deja) {
      deja = mx;
      mx.formes = programme(gl, ${chaine('§SOMMETS_R1§')}, pixelsR1);
      mx.formesPeau = programme(gl, ${chaine('§SOMMETS_PEAU_R1§')}, pixelsR1);
      mx.formesInst = programme(gl, ${chaine('§SOMMETS_INSTANCES_R1§')}, pixelsR1);
      lierOs(mx.formesPeau.p);
    }
    return mx;
  };
  const textures = [0, 1, 2, 3].map(() => gl.createTexture());
  const s = { pret: false, donnees: null, heureChargee: null };
  const charger = (canaux) => {
    const { n } = s.donnees;
    for (let c = 0; c < 3; c++) {
      gl.bindTexture(gl.TEXTURE_3D, textures[c]);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, n[0], n[1], n[2], 0, gl.RGBA, gl.HALF_FLOAT, canaux[c]);
    }
  };
  const canauxDe = (d) => {
    const nb = s.donnees.sondes;
    const canaux = [new Uint16Array(nb * 4), new Uint16Array(nb * 4), new Uint16Array(nb * 4)];
    for (let k = 0; k < nb; k++) for (let c = 0; c < 3; c++) for (let q = 0; q < 4; q++) canaux[c][k * 4 + q] = d[k * 12 + c * 4 + q];
    return canaux;
  };
  /** Les sondes d'une heure : la plus proche des heures cuites, ou le mélange des deux qui l'encadrent. */
  const melanger = (heure) => {
    const hs = s.donnees.heures;
    if (hs.length === 1) return hs[0].d;
    const h = ((heure % 24) + 24) % 24;
    const pas = 24 / hs.length;
    const i = Math.floor(h / pas) % hs.length;
    const t = (h - i * pas) / pas;
    const a = hs[i].d, b = hs[(i + 1) % hs.length].d;
    if (t === 0) return a;
    const r = new Uint16Array(a.length);
    for (let k = 0; k < a.length; k++) { const x = depuisDemi(a[k]); r[k] = versDemi(x + (depuisDemi(b[k]) - x) * t); }
    return r;
  };
  s.heure = (heure) => {
    if (!s.pret || s.donnees.heures.length === 1) return;
    if (s.suivi) return; // @suitsoleil
    if (s.heureChargee !== null && Math.abs(heure - s.heureChargee) < 1 / 60) return;
    s.heureChargee = heure;
    charger(canauxDe(melanger(heure)));
  };
  s.lier = (u, ambiante) => {
    if (u.uSondes0 === undefined) return;
    for (let k = 0; k < 4; k++) {
      gl.activeTexture(gl.TEXTURE0 + ${UNITES_SONDES[0]} + k);
      gl.bindTexture(gl.TEXTURE_3D, textures[k]);
    }
    gl.activeTexture(gl.TEXTURE0);
    // Les échantillonneurs 3D ont toujours leurs unités (laissés à 0, ils croiseraient une texture 2D et le dessin
    // échouerait) ; tant que le fichier n'est pas là, les sondes valent 0 et l'ambiance d'avant éclaire.
    gl.uniform1i(u.uSondes0, ${UNITES_SONDES[0]});
    gl.uniform1i(u.uSondes1, ${UNITES_SONDES[1]});
    gl.uniform1i(u.uSondes2, ${UNITES_SONDES[2]});
    gl.uniform1i(u.uSondesCiel, ${UNITES_SONDES[3]});
    if (!s.pret) {
      gl.uniform3fv(u.uSondesOrigine, [0, 0, 0]);
      gl.uniform1f(u.uSondesPas, 1);
      gl.uniform3fv(u.uSondesTaille, [1, 1, 1]);
      return;
    }
    gl.uniform3fv(u.uSondesOrigine, s.donnees.origine);
    gl.uniform1f(u.uSondesPas, s.donnees.pas);
    gl.uniform3fv(u.uSondesTaille, s.donnees.n);
    // Choix C6 : l'ambiance automatique laisse la place aux sondes ; une « lumiere ambiante » écrite reste ajoutée.
    gl.uniform3fv(u.uAmbiante, ambiante);
  };
  // Tant que le fichier n'est pas là, les sondes sont vides (0) et voient tout le ciel (1) : l'ambiance d'avant éclaire.
  for (let k = 0; k < 4; k++) {
    gl.bindTexture(gl.TEXTURE_3D, textures[k]);
    if (k < 3) gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, 1, 1, 1, 0, gl.RGBA, gl.HALF_FLOAT, new Uint16Array(4));
    else gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 0, 0]));
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    for (const axe of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, axe, gl.CLAMP_TO_EDGE);
  }
  fetch(adresse).then((r) => {
    if (!r.ok) throw new Error('la lumière indirecte « ' + adresse + ' » est introuvable.');
    return r.arrayBuffer();
  }).then((octets) => {
    s.donnees = lireHlum(octets, adresse);
    const { n, heures } = s.donnees;
    charger(canauxDe(heures[0].d));
    gl.bindTexture(gl.TEXTURE_3D, textures[3]);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, n[0], n[1], n[2], 0, gl.RGBA, gl.UNSIGNED_BYTE, s.donnees.cielVie);
    gl.bindTexture(gl.TEXTURE_3D, null);
    s.pret = true;
    redessiner();
    // @suitsoleil:debut
    if (s.donnees.suit && globalThis.navigator?.gpu) {
      suiviSoleilWeb(gl, s, textures, canauxDe, melanger, redessiner).then((suivi) => { s.suiviPret = suivi; }).catch((erreur) => { console.warn('La lumière indirecte suit le soleil par les heures cuites : ' + (erreur?.message ?? erreur)); });
    }
    // @suitsoleil:fin
  }).catch((erreur) => signalerErreur(erreur));
  // @suitsoleil:debut
  /** Chaque image : la carte refait une tranche de sondes (rien tant qu'elle n'est pas prête ; heures cuites sinon). */
  s.suivre = (heure, dirSoleil, couleurSoleil, nuages) => {
    if (s.suiviPret && !s.suivi) s.suivi = s.suiviPret;
    if (s.suivi) s.suivi.pas(heure, dirSoleil, couleurSoleil, nuages);
  };
  // @suitsoleil:fin
  return s;
}
// @suitsoleil:debut
const NOYAU_SUIT_WGSL = ${JSON.stringify(wgslSuitSoleil())};
const BUDGET_SUIT = ${JSON.stringify(BUDGET_SUIT)};
/**
 * « lumiere indirecte qui suit le soleil » (palier R3, R3d) : la grille se refait sur un appareil WebGPU à part ; le
 * dessin reste en WebGL 2. Les deux ne partagent pas de texture : chaque tranche refaite est relue (mapAsync, une à la
 * fois) puis envoyée dans les textures 3D des sondes, avec une ou deux images de retard. Le départ, et chaque saut
 * de plus d'une heure, reprennent les heures cuites (choix C2) ; sans WebGPU, elles seules servent.
 */
async function suiviSoleilWeb(gl, s, textures, canauxDe, melanger, redessiner) {
  const d = s.donnees;
  const suit = d.suit;
  const adaptateur = await globalThis.navigator.gpu.requestAdapter();
  if (!adaptateur) throw new Error('aucune carte WebGPU');
  const app = await adaptateur.requestDevice(); // @!r3mesures
  // Les mesures : le temps du noyau lu par la carte (horodatages), si elle sait le donner.
  const horodatage = adaptateur.features.has('timestamp-query'); // @r3mesures
  const app = await adaptateur.requestDevice(horodatage ? { requiredFeatures: ['timestamp-query'] } : undefined); // @r3mesures
  app.pushErrorScope('validation');
  const module = app.createShaderModule({ code: NOYAU_SUIT_WGSL });
  // Deux points d'entrée, une seule disposition : le noyau des sondes ne lit pas l'arbre (« auto » le retirerait).
  const S = globalThis.GPUShaderStage.COMPUTE;
  const disposition = app.createBindGroupLayout({ entries: ['uniform', 'read-only-storage', 'read-only-storage', 'storage'].map((type, binding) => ({ binding, visibility: S, buffer: { type } })) });
  const layout = app.createPipelineLayout({ bindGroupLayouts: [disposition] });
  const pipelineRayons = await app.createComputePipelineAsync({ layout, compute: { module, entryPoint: 'rayons' } });
  const pipeline = await app.createComputePipelineAsync({ layout, compute: { module, entryPoint: 'principal' } });
  const erreur = await app.popErrorScope();
  if (erreur) throw new Error(erreur.message);
  const U = globalThis.GPUBufferUsage;
  const total = d.sondes;
  const nt = suit.triangles.length / 9;
  const geometrie = new Float32Array(nt * 15 + total);
  geometrie.set(suit.triangles, 0);
  geometrie.set(suit.matieres, nt * 9);
  for (let k = 0; k < total; k++) geometrie[nt * 15 + k] = d.cielVie[k * 4 + 1] > 127 ? 1 : 0;
  const tampon = (vue, usage) => {
    const t = app.createBuffer({ size: Math.max(32, Math.ceil(vue.byteLength / 16) * 16), usage: usage | U.COPY_DST });
    if (vue.byteLength) app.queue.writeBuffer(t, 0, vue);
    return t;
  };
  const reglages = app.createBuffer({ size: ${REGLAGES_SUIT} * 16, usage: U.UNIFORM | U.COPY_DST });
  const noeuds = tampon(new Uint8Array(suit.noeuds), U.STORAGE);
  const geo = tampon(geometrie, U.STORAGE);
  const budget = globalThis.matchMedia?.('(pointer: coarse)').matches ? BUDGET_SUIT.telephone : BUDGET_SUIT.ordinateur;
  // La grille (12 nombres par sonde), puis la zone de travail du noyau des rayons (3 par rayon : tailleEtatSuit).
  const etat = app.createBuffer({ size: (total * 12 + budget.sondes * budget.rayons * 3) * 4, usage: U.STORAGE | U.COPY_DST | U.COPY_SRC });
  const lecture = app.createBuffer({ size: total * 48, usage: U.MAP_READ | U.COPY_DST });
  const temps = horodatage ? { requetes: app.createQuerySet({ type: 'timestamp', count: 2 }), resolu: app.createBuffer({ size: 16, usage: U.QUERY_RESOLVE | U.COPY_SRC }), lecture: app.createBuffer({ size: 16, usage: U.MAP_READ | U.COPY_DST }) } : null; // @r3mesures
  const groupe = app.createBindGroup({ layout: disposition, entries: [reglages, noeuds, geo, etat].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  const [nx, ny, nz] = d.n;
  const grille = new Float32Array(total * 12);
  const v = new Float32Array(${REGLAGES_SUIT} * 4);
  const g = { heure: null, debut: 0, restant: 0, image: 0, occupe: false };
  /** Les sondes des heures cuites à cette heure : dans la grille de la carte et dans les textures. */
  const repartir = (heure) => {
    const demis = melanger(heure);
    for (let k = 0; k < demis.length; k++) grille[k] = depuisDemi(demis[k]);
    app.queue.writeBuffer(etat, 0, grille);
    const canaux = canauxDe(demis);
    for (let c = 0; c < 3; c++) {
      gl.bindTexture(gl.TEXTURE_3D, textures[c]);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, nx, ny, nz, 0, gl.RGBA, gl.HALF_FLOAT, canaux[c]);
    }
    gl.bindTexture(gl.TEXTURE_3D, null);
  };
  /** Les couches z de k0 à k1 de la grille, envoyées dans les trois textures. */
  const envoyer = (k0, k1) => {
    const couche = nx * ny;
    for (let c = 0; c < 3; c++) {
      const demis = new Uint16Array(couche * (k1 - k0 + 1) * 4);
      for (let q = 0; q < demis.length / 4; q++) for (let w = 0; w < 4; w++) demis[q * 4 + w] = versDemi(grille[(k0 * couche + q) * 12 + c * 4 + w]);
      gl.bindTexture(gl.TEXTURE_3D, textures[c]);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, k0, nx, ny, k1 - k0 + 1, gl.RGBA, gl.HALF_FLOAT, demis);
    }
    gl.bindTexture(gl.TEXTURE_3D, null);
  };
  const echelle = (heure) => {
    const h = ((heure % 24) + 24) % 24;
    const i = Math.floor(h) % 24;
    const t = h - Math.floor(h);
    return suit.echelles[i] + (suit.echelles[(i + 1) % 24] - suit.echelles[i]) * t;
  };
  g.pas = (heure, dirSoleil, couleurSoleil, nuages) => {
    if (g.occupe) return;
    if (g.heure === null || Math.abs(heure - g.heure) > 1) repartir(heure);
    if (g.heure === null || Math.abs(heure - g.heure) >= 1 / 60) {
      g.heure = heure;
      g.restant = BUDGET_SUIT.tours * total;
    }
    if (g.restant <= 0) return; // @!r3mesures
    if (g.restant <= 0) { g.dureeMs = 0; return; } // @r3mesures
    const nombre = Math.min(budget.sondes, total - g.debut);
    // Les réglages : le même rangement que reglagesSuitSoleil (src/cibles/commun/suit-soleil.ts).
    v.fill(0);
    v.set([d.origine[0], d.origine[1], d.origine[2], d.pas, nx, ny, nz, total], 0);
    v.set([-dirSoleil[0], -dirSoleil[1], -dirSoleil[2], nuages, couleurSoleil[0], couleurSoleil[1], couleurSoleil[2], echelle(heure)], 8);
    v.set([g.debut, nombre, budget.rayons, g.image % 4096, BUDGET_SUIT.garde, Math.min(${PONCTUELLES_SUIT}, suit.ponctuelles.length), nt, 0], 16);
    suit.ponctuelles.slice(0, ${PONCTUELLES_SUIT}).forEach((l, i) => v.set([l.x, l.y, l.z, l.portee, l.couleur[0], l.couleur[1], l.couleur[2], 0], 24 + i * 8));
    app.queue.writeBuffer(reglages, 0, v);
    const encodeur = app.createCommandEncoder();
    const passe = encodeur.beginComputePass(); // @!r3mesures
    const passe = encodeur.beginComputePass(temps ? { timestampWrites: { querySet: temps.requetes, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : undefined); // @r3mesures
    // Un fil par rayon de la tranche, puis un fil par sonde qui en fait la somme (WebGPU ordonne les deux).
    passe.setBindGroup(0, groupe);
    passe.setPipeline(pipelineRayons);
    passe.dispatchWorkgroups(Math.ceil((nombre * budget.rayons) / ${GROUPE_SUIT}));
    passe.setPipeline(pipeline);
    passe.dispatchWorkgroups(Math.ceil(nombre / ${GROUPE_SUIT}));
    passe.end();
    const debut = g.debut;
    encodeur.copyBufferToBuffer(etat, debut * 48, lecture, debut * 48, nombre * 48);
    // @r3mesures:debut
    const lireTemps = temps && temps.lecture.mapState === 'unmapped';
    if (lireTemps) {
      encodeur.resolveQuerySet(temps.requetes, 0, 2, temps.resolu, 0);
      encodeur.copyBufferToBuffer(temps.resolu, 0, temps.lecture, 0, 16);
    }
    const tNoyau = performance.now();
    // @r3mesures:fin
    app.queue.submit([encodeur.finish()]);
    g.debut = (g.debut + nombre) % total;
    g.restant -= nombre;
    g.image++;
    g.occupe = true;
    // @r3mesures:debut
    if (lireTemps) {
      temps.lecture.mapAsync(globalThis.GPUMapMode.READ).then(() => {
        const t = new BigUint64Array(temps.lecture.getMappedRange());
        if (t[1] > t[0]) g.dureeMs = Number(t[1] - t[0]) / 1e6;
        temps.lecture.unmap();
      }).catch(() => {});
    }
    // @r3mesures:fin
    lecture.mapAsync(globalThis.GPUMapMode.READ, debut * 48, nombre * 48).then(() => {
      if (!temps) g.dureeMs = performance.now() - tNoyau; // @r3mesures
      grille.set(new Float32Array(lecture.getMappedRange(debut * 48, nombre * 48)), debut * 12);
      lecture.unmap();
      envoyer(Math.floor(debut / (nx * ny)), Math.floor((debut + nombre - 1) / (nx * ny)));
      g.occupe = false;
      redessiner();
    }).catch(() => { g.occupe = false; });
  };
  return g;
}
// @suitsoleil:fin
// @indirecte:fin
/**
 * Une scène 3d : le canvas garde les proportions écrites et suit la largeur de son bloc ; ce qu'elle dessine est
 * relu quand ce qu'elle lit change, et à chaque image d'une partie ; elle compte ses pas elle-même (animations).
 */
export function scene3dHumalis(toile, options) {
  toile.style.aspectRatio = options.largeur + ' / ' + options.hauteur;
  const etat = { pas: 0, sauter: true, monde: options.monde };
  const idSon = 'scene' + ++numeroScene3d;
  const poses = new Map();
  const entree = { etat, options, poses };
  scenes.add(entree);
  const retirerBandeau = options.bandeauMesures ? attacherBandeauMesures(toile, options.id, options.placeMesures) : undefined; // @mesures
  let liste = [];
  let sonsLus = [];
  let aDuSon = false;
  let dessin = 0;
  let m;
  const redessiner = () => {
    if (dessin) return;
    dessin = requestAnimationFrame(() => {
      dessin = 0;
      try {
        // Hors de l'écran : rien n'est dessiné, mais la caméra avance (le son placé et les zones la suivent).
        if (!vue.visible) { etat.camera = cameraDe(etat, liste); return; }
        m ??= moteur3d(toile, redessiner); // @!realiste
        m ??= moteur3d(toile, redessiner, options.realiste); // @realiste
        if (options.indirecte && m && !m.sondes) m.sondes = sondesIndirectes(m, options.indirecte, redessiner); // @indirecte
        if (m && !m.lieux && options.lieux) m.lieux = activerLieux(m); // @reflets
        dessiner(m, etat, options, liste, toile);
      } catch (erreur) {
        signalerErreur(erreur);
      }
    });
  };
  options.redessiner = redessiner;
  const vue = vueDeLaScene(toile, redessiner);
  if (options.sequence) options.sequence.attacher(redessiner); // @sequence
  effet(() => {
    if (options.boucle) void tic.v;
    void terrainsRevision.v;
    void zonesRevision.v;
    try {
      liste = options.dessiner();
      const actives = evaluerZonesWeb(m, etat, options, liste);
      for (const f of actives) {
        if (f.g === 'terrain' && f.ht && f.hf) {
          placementsTerrains.set(f.hf, { url: f.ht, ox: nombre(f.x), oy: nombre(f.y), oz: nombre(f.z), largeur: Math.max(0.1, nombre(f.l, 100)), profondeur: Math.max(0.1, nombre(f.p, 100)), hauteur: Math.max(0.01, nombre(f.h, 20)) });
          terrainDe(f.ht, redessiner);
        }
      }
      etat.materiaux = options.materiaux;
      // Le son 3d (niveau 5G) : les sources des formes actives (une zone déchargée se tait) et l'acoustique de la scène.
      sonsLus = sourcesDe(actives);
      aDuSon = aDuSon || sonsLus.length > 0;
      const acoustique = liste.find((f) => f.g === 'acoustique');
      etat.acoustique = acoustique ? { ambiance: acoustique.am, reverberation: acoustique.rv === undefined ? undefined : nombre(acoustique.rv), murs: Boolean(acoustique.me) } : undefined;
      // La physique (niveau 4/5E) : seules les formes actives (globales + zones chargées) ont un corps Jolt.
      etat.monde?.synchroniser(actives, (f) => geometrieDe(f, redessiner));
    } catch (erreur) {
      signalerErreur(erreur);
      liste = [];
    }
    redessiner();
  });
  effet(() => {
    const description = options.description();
    toile.setAttribute('aria-label', description);
    toile.textContent = description;
  });
  // L'horloge : 60 pas par seconde (les animations des modèles, le lissage de la caméra), 5 au plus par image.
  let horloge, dernier, reste = 0;
  const tour = (t) => {
    horloge = requestAnimationFrame(tour);
    if (dernier === undefined) { dernier = t; return; }
    reste += Math.min(t - dernier, PAS * 5);
    dernier = t;
    let n = 0;
    while (reste >= PAS - 0.001 && n < 5) {
      reste -= PAS;
      n++;
      avancer(etat);
      if (options.sequence) options.sequence.avancer(); // @sequence
      // Le son 3d (niveau 5G) : l'auditeur suit la caméra, chaque source suit sa place, à chaque pas.
      if (etat.camera && (aDuSon || etat.acoustique)) sonsScene3d(idSon, { oeil: etat.camera.oeil, cible: etat.camera.cible, sources: sonsLus, acoustique: etat.acoustique, occulte: etat.monde ? (a, b) => etat.monde.occulte(a, b) : undefined });
    }
    if (n === 5) reste = 0;
    if (n > 0) redessiner();
  };
  horloge = requestAnimationFrame(tour);
  const suivi = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(redessiner) : undefined;
  suivi?.observe(toile);
  // Le doigt et la souris : le toucher d'une fiche ; un clic de souris capture la souris (Échap la libère).
  const ecran = (e) => {
    const r = toile.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * options.largeur) / (r.width || 1), y: ((e.clientY - r.top) * options.hauteur) / (r.height || 1) };
  };
  toile.addEventListener('pointerdown', (e) => {
    poses.set(e.pointerId, ecran(e));
    if (e.pointerType === 'mouse' && options.capturer && !document.pointerLockElement) toile.requestPointerLock?.()?.catch?.(() => {});
  });
  toile.addEventListener('pointermove', (e) => { if (poses.has(e.pointerId)) poses.set(e.pointerId, ecran(e)); });
  const lever = (e) => poses.delete(e.pointerId);
  toile.addEventListener('pointerup', lever);
  toile.addEventListener('pointercancel', lever);
  toile.addEventListener('webglcontextlost', (e) => { e.preventDefault(); m = undefined; });
  toile.addEventListener('webglcontextrestored', () => redessiner());
  nettoyer(() => {
    retirerBandeau?.(); // @mesures
    scenes.delete(entree);
    sonsScene3d(idSon, undefined);
    if (options.sequence) options.sequence.detacher(); // @sequence
    m?.detruireTout();
    vue.fermer();
    etat.monde?.fermer();
    suivi?.disconnect();
    if (dessin) cancelAnimationFrame(dessin);
    if (horloge) cancelAnimationFrame(horloge);
  });
}
`
  .replaceAll(JSON.stringify('§SOMMETS§'), JSON.stringify(GLSL_SOMMETS))
  .replaceAll(JSON.stringify('§SOMMETS_PEAU§'), JSON.stringify(GLSL_SOMMETS_PEAU))
  .replaceAll(JSON.stringify('§SOMMETS_INSTANCES§'), JSON.stringify(GLSL_SOMMETS_INSTANCES))
  .replaceAll(JSON.stringify('§PIXELS§'), JSON.stringify(GLSL_PIXELS))
  .replaceAll(JSON.stringify('§CIEL_SOMMETS§'), JSON.stringify(GLSL_CIEL_SOMMETS))
  .replaceAll(JSON.stringify('§CIEL_PIXELS§'), JSON.stringify(GLSL_CIEL_PIXELS))
  .replaceAll(JSON.stringify('§OMBRE_SOMMETS§'), JSON.stringify(GLSL_OMBRE_SOMMETS))
  .replaceAll(JSON.stringify('§OMBRE_SOMMETS_PEAU§'), JSON.stringify(GLSL_OMBRE_SOMMETS_PEAU))
  .replaceAll(JSON.stringify('§OMBRE_SOMMETS_INSTANCES§'), JSON.stringify(GLSL_OMBRE_SOMMETS_INSTANCES))
  .replaceAll(JSON.stringify('§OMBRE_PIXELS§'), JSON.stringify(GLSL_OMBRE_PIXELS))
  .replaceAll(JSON.stringify('§SOMMETS_R1§'), JSON.stringify(GLSL_SOMMETS_R1))
  .replaceAll(JSON.stringify('§SOMMETS_PEAU_R1§'), JSON.stringify(GLSL_SOMMETS_PEAU_R1))
  .replaceAll(JSON.stringify('§SOMMETS_INSTANCES_R1§'), JSON.stringify(GLSL_SOMMETS_INSTANCES_R1))
  .replaceAll(JSON.stringify('§PIXELS_R1§'), JSON.stringify(GLSL_PIXELS_R1))
  .replaceAll(JSON.stringify('§FINES_GLSL§'), JSON.stringify(remplacementsFines('glsl').map((r) => [r.avant, r.apres])))
  .replaceAll(JSON.stringify('§VENT_GLSL§'), JSON.stringify(remplacementsVent('glsl').map((r) => [r.avant, r.apres])))
  .replaceAll(JSON.stringify('§STUDIO_GLSL§'), JSON.stringify(remplacementsStudio('glsl').map((r) => [r.avant, r.apres])))
  .replaceAll(JSON.stringify('§OMBRE_SOMMETS_DECOUPE§'), JSON.stringify(GLSL_OMBRE_SOMMETS_DECOUPE))
  .replaceAll(JSON.stringify('§OMBRE_SOMMETS_PEAU_DECOUPE§'), JSON.stringify(GLSL_OMBRE_SOMMETS_PEAU_DECOUPE))
  .replaceAll(JSON.stringify('§OMBRE_SOMMETS_INSTANCES_DECOUPE§'), JSON.stringify(GLSL_OMBRE_SOMMETS_INSTANCES_DECOUPE))
  .replaceAll(JSON.stringify('§OMBRE_PIXELS_DECOUPE§'), JSON.stringify(GLSL_OMBRE_PIXELS_DECOUPE))
  .replaceAll(JSON.stringify('§PIXELS_HD§'), JSON.stringify(GLSL_PIXELS_HD))
  .replaceAll(JSON.stringify('§PIXELS_R1_HD§'), JSON.stringify(GLSL_PIXELS_R1_HD))
  .replaceAll(JSON.stringify('§CIEL_PIXELS_HD§'), JSON.stringify(GLSL_CIEL_PIXELS_HD))
  .replaceAll(JSON.stringify('§PIXELS_IND§'), JSON.stringify(versIndirecte(GLSL_PIXELS, 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_R1_IND§'), JSON.stringify(versIndirecte(GLSL_PIXELS_R1, 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_HD_IND§'), JSON.stringify(versIndirecte(GLSL_PIXELS_HD, 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_R1_HD_IND§'), JSON.stringify(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_REFL§'), JSON.stringify(versReflets(GLSL_PIXELS, 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_R1_REFL§'), JSON.stringify(versReflets(GLSL_PIXELS_R1, 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_HD_REFL§'), JSON.stringify(versReflets(GLSL_PIXELS_HD, 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_R1_HD_REFL§'), JSON.stringify(versReflets(GLSL_PIXELS_R1_HD, 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_IND_REFL§'), JSON.stringify(versReflets(versIndirecte(GLSL_PIXELS, 'glsl'), 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_R1_IND_REFL§'), JSON.stringify(versReflets(versIndirecte(GLSL_PIXELS_R1, 'glsl'), 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_HD_IND_REFL§'), JSON.stringify(versReflets(versIndirecte(GLSL_PIXELS_HD, 'glsl'), 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_R1_HD_IND_REFL§'), JSON.stringify(versReflets(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_HD_REFL_ECRAN§'), JSON.stringify(versEcran(versReflets(GLSL_PIXELS_HD, 'glsl'), 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_R1_HD_REFL_ECRAN§'), JSON.stringify(versEcran(versReflets(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_HD_IND_REFL_ECRAN§'), JSON.stringify(versEcran(versReflets(versIndirecte(GLSL_PIXELS_HD, 'glsl'), 'glsl'), 'glsl')))
  .replaceAll(JSON.stringify('§PIXELS_R1_HD_IND_REFL_ECRAN§'), JSON.stringify(versEcran(versReflets(versIndirecte(GLSL_PIXELS_R1_HD, 'glsl'), 'glsl'), 'glsl')));

export const JEUX3D_JS = filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerRealiste(filtrerMesures(JEUX3D_JS_SOURCE, false), false), 'indirecte', false), 'suitsoleil', false), 'eau', false), 'rayons', false), 'reflets', false), 'r3mesures', false), 'fines', false), 'vent', false), 'sources', false), 'cinema', false), 'sequence', false), 'studio', false);
/** Le module, avec ou sans les mesures (`// @mesures`), le rendu réaliste (`// @realiste`, R2) et la lumière indirecte (`// @indirecte`, R3). */
export const jeux3dJs = (avecMesures = false, avecRealiste = false, avecIndirecte = false, avecEau = false, avecRayons = false, avecReflets = false, avecSuitSoleil = false, avecFines = false, avecRefraction = false, avecVent = false, avecCinema = false, avecSequence = false, avecStudio = false): string => filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerRealiste(filtrerMesures(JEUX3D_JS_SOURCE, avecMesures), avecRealiste), 'indirecte', avecIndirecte), 'suitsoleil', avecIndirecte && avecSuitSoleil), 'eau', avecEau || avecRayons || avecRefraction), 'rayons', avecRayons), 'reflets', avecReflets), 'r3mesures', avecMesures && (avecIndirecte || avecEau || avecRayons || avecReflets)), 'fines', avecFines || avecRefraction), 'vent', avecVent), 'sources', avecFines || avecRefraction || avecVent), 'cinema', avecCinema), 'sequence', avecSequence), 'studio', avecStudio);

// ─── Les formes 3d en JavaScript ───

const GENRES_3D_JS: Partial<Record<FormeRI['genre'], string>> = { vue: 'vue', poursuite: 'suit', modele: 'mod', modeles: 'mods', cube: 'cube', sphere: 'sphere', plan: 'plan', terrain: 'terrain', zone: 'zone', morceau: 'morceau', soleil: 'soleil', lumiere: 'lum', ambiante: 'amb', projecteur: 'projecteur', panneau: 'panneau', natif: 'natif', vehicule: 'veh', personnage: 'perso', ciel: 'ciel', brouillard: 'brouillard', navigation: 'nav', son: 'son', acoustique: 'acoustique', miseAuPoint: 'map', eau: 'eau', reflets: 'refl' };

/** Une forme 3d en objet court : { g, x, y, z, … } (voir `dessiner` dans JEUX3D_JS). */
export function forme3dJs(f: FormeRI, t: TraduireJs, racine: '/' | '' = '/'): string {
  const x = (v: Valeur | undefined) => (v ? t.x(v) : undefined);
  if (f.genre === 'navigation') return `{ g: 'nav'${f.carteNavigation !== undefined ? `, nv: ${chaine(`${racine}navigation/${f.carteNavigation}`)}` : ''} }`;
  const sansPlace = f.genre === 'soleil' || f.genre === 'ambiante' || f.genre === 'poursuite' || f.genre === 'ciel' || f.genre === 'brouillard' || f.genre === 'modeles' || f.genre === 'acoustique' || f.genre === 'miseAuPoint' || (f.genre === 'son' && f.suivi !== undefined);
  const champs: [string, string | undefined][] = [
    ['g', chaine(GENRES_3D_JS[f.genre] ?? f.genre)],
    ['x', sansPlace ? undefined : x(f.x)],
    ['y', sansPlace ? undefined : x(f.y)],
    ['z', x(f.z)],
    ['l', x(f.largeur)],
    ['h', x(f.hauteur)],
    ['p', f.genre === 'lumiere' || f.genre === 'projecteur' || f.genre === 'panneau' ? x(f.portee) : x(f.profondeur)],
    ['e', x(f.echelle)],
    ['rx', x(f.rotation3?.[0])],
    ['ry', x(f.rotation3?.[1])],
    ['rz', x(f.rotation3?.[2])],
    ['c', x(f.couleur)],
    ['mat', f.materiau !== undefined ? chaine(f.materiau) : undefined],
    ['m', (f.genre === 'modele' || f.genre === 'vehicule' || f.genre === 'modeles') && f.fichier !== undefined ? chaine(`${racine}modeles/${nomDeLaCopie(f.fichier)}.hmod`) : undefined],
    ['a', x(f.animationModele)],
    ['s', x(f.suivi)],
    ['d', x(f.distance)],
    ['ch', f.genre === 'projecteur' ? x(f.angle) : x(f.champ)],
    ['fc', x(f.focale)],
    ['ou', x(f.ouverture)],
    ['cx', x(f.cible?.[0])],
    ['cy', x(f.cible?.[1])],
    ['cz', x(f.cible?.[2])],
    ['dx', x(f.direction?.[0])],
    ['dy', x(f.direction?.[1])],
    ['dz', x(f.direction?.[2])],
    ['i', x(f.intensite)],
    ['n', f.natif ? chaine(f.natif.nom) : undefined],
    ['r', f.natif ? `{ ${f.natif.reglages.map((r) => `${chaine(r.nom)}: ${t.x(r.valeur)}`).join(', ')} }` : x(f.rayon)],
    // Niveau 4 : le rôle dans la physique, la ligne qui reconnaît le corps, sa masse, sa matière, ses roues.
    ['ph', f.physique ? chaine(f.physique) : undefined],
    ['k', f.physique ? String(f.cle ?? f.ligne) : f.genre === 'dessus' ? String(f.cle ?? 0) : undefined],
    ['ma', x(f.masse)],
    ['rb', x(f.rebond)],
    ['fr', x(f.frottement)],
    ['nr', f.roues ? String(f.roues.nombre) : undefined],
    ['rr', f.roues ? t.x(f.roues.rayon) : undefined],
    ['st', f.sansTraverser ? 'true' : undefined],
    // Niveau 5A : l'atmosphère (ombres du soleil, sans ombre, ciel, brouillard).
    ['om', f.ombres ? 'true' : undefined],
    ['po', x(f.porteeOmbres)],
    ['so', f.sansOmbre ? 'true' : undefined],
    ['fe', f.feuillage ? 'true' : undefined],
    ['an', f.ancre !== undefined ? chaine(f.ancre) : undefined],
    ['he', x(f.heure)],
    ['vg', x(f.vagues)],
    ['ra', f.rayons ? 'true' : undefined],
    ['nu', x(f.nuages)],
    ['ci', f.genre === 'ciel' && f.fichier !== undefined ? chaine(`${racine}ciels/${nomDeLaCopie(f.fichier)}.hciel`) : undefined],
    ['db', x(f.debut)],
    ['fn', x(f.fin)],
    // Niveau 5B : squelettes GPU et animations mélangées (phrase 49).
    ['fd', x(f.fonduAnimation)],
    ['m1', x(f.melangeAnimation?.premiere)],
    ['m2', x(f.melangeAnimation?.seconde)],
    ['mf', x(f.melangeAnimation?.facteur)],
    ['sb', f.sansBoucle ? 'true' : undefined],
    ['va', x(f.vitesseAnimation)],
    // Niveau 5C : terrain (.hterr) et matériau de pente > 35° (phrase 45).
    ['ht', f.genre === 'terrain' && f.fichier !== undefined ? chaine(`${racine}terrains/${nomDeLaCopie(f.fichier)}.hterr`) : undefined],
    ['hf', f.genre === 'terrain' && f.fichier !== undefined ? chaine(f.fichier) : undefined],
    ['mp', f.materiauPente !== undefined ? chaine(f.materiauPente) : undefined],
    // Niveau 5D : milliers d'objets instanciés et niveaux de détail (phrase 46).
    ['src', f.genre === 'modeles' ? x(f.sourceInstances) : undefined],
    ['pt', f.genre === 'modeles' ? x(f.portee) : undefined],
    ['ml', (f.genre === 'modele' || f.genre === 'modeles') && f.modeleLointain !== undefined ? chaine(`${racine}modeles/${nomDeLaCopie(f.modeleLointain)}.hmod`) : undefined],
    ['dl', x(f.distanceLointain)],
    // Niveau 5G : le son 3D (phrases 51 et 52).
    ['au', f.genre === 'son' && f.fichier !== undefined ? chaine(/^([a-z][a-z0-9+.-]*:|\/)/i.test(f.fichier) ? f.fichier : `${racine}audio/${nomDeLaCopie(f.fichier)}`) : undefined],
    ['k', f.genre === 'son' ? String(f.ligne) : undefined],
    ['pt', f.genre === 'son' ? x(f.portee) : undefined],
    ['vo', x(f.volume)],
    ['am', f.ambiance !== undefined ? chaine(f.ambiance) : undefined],
    ['rv', x(f.reverberation)],
    ['me', f.mursEtouffent ? 'true' : undefined],
    // Niveau 5E : monde par morceaux (zone et morceau .hscene, phrase 48).
    ['zn', (f.genre === 'zone' || f.genre === 'morceau') && f.nomZone !== undefined ? chaine(f.nomZone) : undefined],
    ['hs', f.genre === 'morceau' && f.fichier !== undefined ? chaine(`${racine}morceaux/${nomDeLaCopie(f.fichier)}`) : undefined],
    ['zc', f.genre === 'zone' && f.corps ? `() => ${formes3dJs(f.corps, t, racine)}` : undefined],
    // Niveau 6C : un décor (« decor "village.hscene" ») est un morceau toujours chargé.
    ['tj', f.genre === 'morceau' && f.toujours ? 'true' : undefined],
    // Niveau 5F : la carte navigable de la scène (sur la ligne « navigation ») ou d'un morceau.
    ['nv', f.carteNavigation !== undefined ? chaine(`${racine}navigation/${f.carteNavigation}`) : undefined],
    // Palier R2 : le flou de la mise au point (la fiche nette dans « s », la distance dans « d »).
    ['fl', x(f.flou)],
  ];
  return `{ ${champs.filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join(', ')} }`;
}

/** Les formes d'une scène 3d, en tableau : les boucles et les conditions s'y déplient. */
export function formes3dJs(corps: NoeudVue[], t: TraduireJs, racine: '/' | '' = '/'): string {
  const morceaux: string[] = [];
  for (let i = 0; i < corps.length; i++) {
    const n = corps[i]!;
    if (n.type === 'forme') morceaux.push(forme3dJs(n, t, racine));
    else if (n.type === 'condition') morceaux.push(`...(${t.condition(n.test)} ? ${formes3dJs(n.alors, t, racine)} : ${formes3dJs(n.sinon, t, racine)})`);
    else if (n.type === 'repetition') morceaux.push(`...(${t.x(n.liste)} ?? []).flatMap((${t.nom(n.variable)}) => ${formes3dJs(n.corps, t, racine)})`);
    else if (n.type === 'locale') {
      morceaux.push(`...(() => { const ${t.nom(n.nom)} = ${t.x(n.valeur)}; return ${formes3dJs(corps.slice(i + 1), t, racine)}; })()`);
      break;
    }
  }
  return `[${morceaux.join(', ')}]`;
}

/** Les matériaux d'une scène 3d : { nom: { c, m, r, t, rl, rg, rp, lu, lc, tr, dc } }, relus avec ses formes. */
function cheminTextureJs(chemin: string, racine: '/' | ''): string {
  return chaine(/^([a-z][a-z0-9+.-]*:|\/)/i.test(chemin) ? chemin : `${racine}images/${nomDeLaCopie(chemin)}`);
}
export function materiauxJs(materiaux: MateriauRI[] | undefined, t: TraduireJs, racine: '/' | ''): string {
  return `{ ${(materiaux ?? []).map((m) => `${chaine(m.nom)}: { ${[
    m.couleur ? `c: ${t.x(m.couleur)}` : '',
    m.metal ? `m: ${t.x(m.metal)}` : '',
    m.rugosite ? `r: ${t.x(m.rugosite)}` : '',
    m.texture !== undefined ? `t: ${cheminTextureJs(m.texture, racine)}` : '',
    m.relief !== undefined ? `rl: ${cheminTextureJs(m.relief, racine)}` : '',
    m.carteRugosite !== undefined ? `rg: ${cheminTextureJs(m.carteRugosite, racine)}` : '',
    m.repetition ? `rp: ${t.x(m.repetition)}` : '',
    m.lueur ? `lu: ${t.x(m.lueur)}` : '',
    m.couleurLueur ? `lc: ${t.x(m.couleurLueur)}` : '',
    m.transparence ? `tr: ${t.x(m.transparence)}` : '',
    m.decoupe ? 'dc: true' : '',
    m.vernis ? `vn: ${t.x(m.vernis)}` : '',
    m.velours ? `ve: ${t.x(m.velours)}` : '',
    m.translucidite ? `tl: ${t.x(m.translucidite)}` : '',
    m.refraction ? `rf: ${t.x(m.refraction)}` : '',
  ].filter(Boolean).join(', ')} }`).join(', ')} }`;
}

/** Vrai si un gestionnaire de la page lit la souris : un clic dans la scène la capture. */
export function litLaSouris(texte: string): boolean {
  return /"operation":"souris"/.test(texte);
}

/** La scène 3d en appel de `scene3dHumalis`. */
export function reglagesScene3dJs(scene: SceneRI, t: TraduireJs, extra: { boucle: boolean; description: string; souris: boolean; mesurer?: boolean; bandeauMesures?: boolean; placeMesures?: string; sequence?: string }, racine: '/' | '' = '/'): string {
  return [
    `id: ${chaine(scene.id)}`,
    `racine: ${chaine(racine)}`,
    `largeur: ${scene.largeur}`,
    `hauteur: ${scene.hauteur}`,
    `description: () => ${extra.description}`,
    ...(scene.fond ? [`fond: () => ${t.x(scene.fond)}`] : []),
    ...(scene.ciel ? ['ciel: true'] : []),
    ...(scene.vent ? [`vent: { x: ${scene.vent.x}, z: ${scene.vent.z}, f: ${scene.vent.force} }`] : []),
    ...(extra.boucle ? ['boucle: true'] : []),
    ...(extra.souris ? ['capturer: true'] : []),
    ...(extra.mesurer ? ['mesurer: true'] : []),
    ...(extra.bandeauMesures ? ['bandeauMesures: true', `placeMesures: ${chaine(extra.placeMesures ?? 'haut-droite')}`] : []),
    // Palier R2 : la chaîne d'image et ses réglages (absents sans « rendu realiste »).
    ...(scene.realiste ? [`realiste: ${realisteJs(scene.realiste, racine)}`] : []),
    // Palier R3 : les lieux de reflets (leurs places sont dans les formes « refl »).
    ...(scene.corps.some((n) => (n as FormeRI).type === 'forme' && (n as FormeRI).genre === 'reflets') ? ['lieux: true'] : []),
    // Palier R3 : la lumière indirecte cuite à la compilation (absente sans « lumiere indirecte »).
    ...(scene.indirecte ? [`indirecte: ${chaine(`${racine}lumiere/${nomLumiereScene(scene.id)}`)}`] : []),
    // Niveau 4 : le monde de la physique (Jolt), sa gravité relue à chaque pas.
    ...(scene.physique ? [`monde: mondePhysique(() => ${scene.gravite ? t.x(scene.gravite) : '9.81'})`] : []),
    ...(extra.sequence ? [`sequence: ${extra.sequence}`] : []),
    `get materiaux() { return ${materiauxJs(scene.materiaux, t, racine)}; }`,
    `dessiner: () => ${formes3dJs(scene.corps, t, racine)}`,
  ].join(', ');
}

/** Les réglages du rendu réaliste en objet : { exposition, halo, sansHalo, sansContact, etalonnage (le .hlut), force }. */
function realisteJs(r: NonNullable<SceneRI['realiste']>, racine: '/' | ''): string {
  const champs = [
    r.exposition !== undefined ? `exposition: ${r.exposition}` : '',
    r.halo !== undefined ? `halo: ${r.halo}` : '',
    r.sansHalo ? 'sansHalo: true' : '',
    r.sansContact ? 'sansContact: true' : '',
    r.etalonnage ? `etalonnage: ${chaine(`${racine}etalonnages/${nomDeLaCopie(r.etalonnage.fichier)}.hlut`)}, force: ${r.etalonnage.force}` : '',
  ].filter(Boolean);
  return `{ ${champs.join(', ')} }`;
}

/**
 * `humalis/dessins3d.js` : les dessins 3d écrits à la main pour le web (« utiliser dessin 3d "Ocean" sur web "…" »),
 * recopiés dans `src/natif/`. Chaque fichier exporte une fonction du nom du dessin (ou par défaut), appelée à chaque
 * image avec { gl, vueProjection, camera, modele, temps, reglages }.
 */
export function dessins3dJs(dessins: { nom: string; web?: string; contenus?: { web?: string } }[] | undefined): { registre: string; fichiers: Map<string, string> } {
  const fichiers = new Map<string, string>();
  const lignes: string[] = [];
  const entrees: string[] = [];
  (dessins ?? []).forEach((d, i) => {
    if (d.web === undefined || d.contenus?.web === undefined) return;
    const nom = d.web.split(/[\\/]/).pop()!;
    fichiers.set(`src/natif/${nom}`, d.contenus.web);
    lignes.push(`import * as d${i} from '../natif/${nom}';`);
    entrees.push(`${chaine(d.nom)}: d${i}[${chaine(d.nom)}] ?? d${i}.default`);
  });
  return { registre: `// Produit par Humalis : les dessins 3d écrits à la main pour le web.\n${lignes.join('\n')}${lignes.length ? '\n' : ''}export const DESSINS = { ${entrees.join(', ')} };\n`, fichiers };
}
