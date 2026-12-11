/**
 * Lecteur déterministe de séquences pour le moteur web / bureau (`src/humalis/sequence.js`, Zone 8, U4).
 *
 * Émis uniquement quand au moins une page emploie une `sequence` : zéro changement d'octet
 * pour les applications sans séquence.
 *
 * Les calculs (courbe douce, Catmull-Rom, orbite, conversion focale → champ) utilisent les mêmes
 * fonctions exactes (`sinusExactHumalis`, `cosinusExactHumalis`, `arcTangenteExactHumalis`) que
 * `sequence-calcul.ts` et `humalis_sequence.gd` (Godot).
 */
import type { Valeur } from '../../ri/types.js';
import type { CibleRegardRI, SequenceRI } from '../../ri/sequences.js';
import { estFichierLocal, nomDeLaCopie } from '../../ri/medias.js';
import type { TraduireJs } from './jeux-web.js';

export const NOMS_SEQUENCE: string[] = ['creerLecteurSequence', 'jouerSequenceHumalis'];

const chaine = (s: string) => JSON.stringify(s);

/** Module autonome `src/humalis/sequence.js`. */
export const SEQUENCE_JS = String.raw`// Produit par Humalis : lecteur déterministe de séquences cinématographiques (Zone 8, U4).
import { sinusExactHumalis, cosinusExactHumalis, arcTangenteExactHumalis } from './outils.js';
import { jouerMusique, arreterMusique } from './jeux.js';

const RAD = Math.PI / 180;
const nombre = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export function focaleEnChampSequence(f) {
  const fc = Math.max(10, Math.min(300, nombre(f, 50)));
  return 2 * arcTangenteExactHumalis(12 / fc) * (180 / Math.PI);
}

function courbe(u, type) {
  const c = Math.max(0, Math.min(1, u));
  return type === 'douce' ? c * c * (3 - 2 * c) : c;
}

function lerp3(a, b, k) {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function evaluerSpline(points, k) {
  const n = points.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1) return [points[0][0], points[0][1], points[0][2]];
  const c = Math.max(0, Math.min(1, k));
  const s = c * (n - 1);
  const i = Math.min(n - 2, Math.max(0, Math.floor(s)));
  const f = s - i;
  const f2 = f * f;
  const f3 = f2 * f;
  const p0 = points[Math.max(0, i - 1)];
  const p1 = points[i];
  const p2 = points[i + 1];
  const p3 = points[Math.min(n - 1, i + 2)];
  return [0, 1, 2].map((j) =>
    0.5 * (
      2 * p1[j] +
      (-p0[j] + p2[j]) * f +
      (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * f2 +
      (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * f3
    ),
  );
}

function lirePoint(v) {
  return v && typeof v === 'object' ? [nombre(v.x), nombre(v.y), nombre(v.z)] : [0, 0, 0];
}

function resoudreRegard(r, positions) {
  if (r.g === 'p') return r.v();
  if (r.n !== undefined && positions[r.n]) return positions[r.n];
  return lirePoint(r.v());
}

export function evaluerSequence(seq, t) {
  const tc = Math.max(0, Math.min(seq.duree, nombre(t, 0)));
  const positions = Object.create(null);
  const rotations = Object.create(null);
  const animations = Object.create(null);

  let planActif;
  let focale;
  let ouverture;
  let heure;
  let exposition;
  let miseAuPoint;
  let camera;
  let fonduNoir = 0;

  for (let idx = 0; idx < seq.plans.length; idx++) {
    const p = seq.plans[idx];
    if (tc < p.debut) break;
    const estDernier = idx === seq.plans.length - 1;
    const fini = tc >= p.fin && !estDernier;
    const u = p.fin > p.debut ? Math.max(0, Math.min(1, (tc - p.debut) / (p.fin - p.debut))) : 1;

    for (const d of p.deplacements) {
      positions[d.n] = lerp3(d.de(), d.vers(), courbe(u, d.c));
    }
    for (const r of p.rotations) {
      rotations[r.n] = lerp3(r.de(), r.vers(), courbe(u, r.c));
    }
    for (const a of p.animations) {
      if (tc >= a.t) {
        animations[a.n] = { nom: a.a, temps: (tc - a.t) * a.v, sansBoucle: a.sb, vitesse: a.v };
      }
    }

    if (p.focale) {
      focale = p.focale.m === 'f' ? p.focale.v : p.focale.d + (p.focale.f - p.focale.d) * u;
    }
    if (p.ouverture !== undefined) ouverture = p.ouverture;
    if (p.heure) heure = p.heure.d + (p.heure.f - p.heure.d) * u;
    if (p.exposition) exposition = p.exposition.d + (p.exposition.f - p.exposition.d) * u;
    if (p.map) {
      if (p.map.m === 'd') {
        miseAuPoint = { mode: 'distance', distance: p.map.d + (p.map.f - p.map.d) * u };
      } else {
        const pos = p.map.n !== undefined && positions[p.map.n] ? positions[p.map.n] : lirePoint(p.map.v());
        miseAuPoint = { mode: 'fiche', cibleNom: p.map.n, position: pos };
      }
    }

    if (p.cam) {
      const k = courbe(u, p.cam.c);
      if (p.cam.g === 'd') {
        camera = { oeil: lerp3(p.cam.de(), p.cam.vers(), k), cible: resoudreRegard(p.cam.reg, positions) };
      } else if (p.cam.g === 'ch') {
        const brute = p.cam.ch();
        const pts = Array.isArray(brute) ? brute.map(lirePoint) : [];
        camera = { oeil: evaluerSpline(pts, k), cible: resoudreRegard(p.cam.reg, positions) };
      } else if (p.cam.g === 'o') {
        const centre = resoudreRegard(p.cam.aut, positions);
        const h = nombre(p.cam.h());
        const a1 = nombre(p.cam.a1());
        const a2 = nombre(p.cam.a2());
        const rad = (a1 + (a2 - a1) * k) * RAD;
        camera = {
          oeil: [centre[0] + sinusExactHumalis(rad) * p.cam.r, centre[1] + h, centre[2] + cosinusExactHumalis(rad) * p.cam.r],
          cible: centre,
        };
      }
    }

    planActif = p;
    if (!fini) {
      let fondu = 0;
      if (p.fd && p.fd > 0 && tc - p.debut < p.fd) fondu = Math.max(fondu, 1 - (tc - p.debut) / p.fd);
      if (p.fv && p.fv > 0 && p.fin - tc < p.fv) fondu = Math.max(fondu, 1 - (p.fin - tc) / p.fv);
      fonduNoir = Math.max(0, Math.min(1, fondu));
      break;
    } else {
      fonduNoir = p.fv && p.fv > 0 ? 1 : 0;
    }
  }

  return {
    plan: planActif?.nom,
    temps: tc,
    camera,
    focale,
    champ: focale !== undefined ? focaleEnChampSequence(focale) : undefined,
    ouverture,
    heure,
    exposition,
    miseAuPoint,
    positions,
    rotations,
    animations,
    fonduNoir,
  };
}

let lecteurCourant = null;

export function jouerSequenceHumalis(nom) {
  if (lecteurCourant) lecteurCourant.jouer(nom);
}

export function creerLecteurSequence(sequences, options = {}) {
  const parNom = new Map(sequences.map((s) => [s.nom, s]));
  let active = options.auto && sequences.length > 0 ? sequences[0] : null;
  let pas = 0;
  let tempsManuel = null;
  let enCours = Boolean(active);
  let redessiner = null;
  let musiqueLancee = false;

  const tempsActuel = () => (tempsManuel !== null ? tempsManuel : pas / 60);

  const jouer = (nom) => {
    const s = parNom.get(nom);
    if (!s) return;
    active = s;
    pas = 0;
    tempsManuel = null;
    enCours = true;
    musiqueLancee = false;
    if (s.musique && typeof window !== 'undefined') {
      try { jouerMusique(s.musique.url, { volume: s.musique.volume, boucle: false }); musiqueLancee = true; } catch { /* audio bloqué avant geste */ }
    }
    redessiner?.();
  };

  const allerA = (t) => {
    if (!active && sequences.length > 0) active = sequences[0];
    if (!active) return null;
    tempsManuel = Math.max(0, Math.min(active.duree, nombre(t, 0)));
    enCours = false;
    const etat = evaluerSequence(active, tempsManuel);
    redessiner?.();
    return etat;
  };

  const avancer = () => {
    if (!active || !enCours) return;
    pas++;
    if (pas / 60 >= active.duree) {
      enCours = false;
      if (musiqueLancee) { try { arreterMusique(); } catch {} musiqueLancee = false; }
    }
  };

  const appliquer = (liste) => {
    if (!active) return null;
    const etat = evaluerSequence(active, tempsActuel());
    const out = [];
    let aCam = false;
    let aCiel = false;
    let aMap = false;

    for (const f of liste) {
      if ((f.g === 'vue' || f.g === 'suit') && (etat.camera || etat.focale !== undefined || etat.ouverture !== undefined)) {
        aCam = true;
        const copie = { ...f };
        if (etat.camera) {
          copie.g = 'vue';
          copie.x = etat.camera.oeil[0];
          copie.y = etat.camera.oeil[1];
          copie.z = etat.camera.oeil[2];
          copie.cx = etat.camera.cible[0];
          copie.cy = etat.camera.cible[1];
          copie.cz = etat.camera.cible[2];
        }
        if (etat.focale !== undefined) { copie.fc = etat.focale; delete copie.ch; }
        if (etat.ouverture !== undefined) copie.ou = etat.ouverture;
        out.push(copie);
        continue;
      }
      if (f.g === 'ciel' && etat.heure !== undefined) {
        aCiel = true;
        out.push({ ...f, he: etat.heure });
        continue;
      }
      if (f.g === 'map' && etat.miseAuPoint) {
        aMap = true;
        const copie = { ...f };
        if (etat.miseAuPoint.mode === 'distance') {
          delete copie.s;
          copie.d = etat.miseAuPoint.distance;
        } else {
          copie.s = { x: etat.miseAuPoint.position[0], y: etat.miseAuPoint.position[1], z: etat.miseAuPoint.position[2] };
        }
        out.push(copie);
        continue;
      }
      if (f.an !== undefined && (etat.positions[f.an] || etat.rotations[f.an] || etat.animations[f.an])) {
        const copie = { ...f };
        const pos = etat.positions[f.an];
        if (pos) { copie.x = pos[0]; copie.y = pos[1]; copie.z = pos[2]; }
        const rot = etat.rotations[f.an];
        if (rot) { copie.rx = rot[0]; copie.ry = rot[1]; copie.rz = rot[2]; }
        const anim = etat.animations[f.an];
        if (anim) { copie.a = anim.nom; copie.sb = anim.sansBoucle; copie.va = anim.vitesse; }
        out.push(copie);
        continue;
      }
      out.push(f);
    }

    if (!aCam && (etat.camera || etat.focale !== undefined || etat.ouverture !== undefined)) {
      const cam = {
        g: 'vue',
        x: etat.camera ? etat.camera.oeil[0] : 0,
        y: etat.camera ? etat.camera.oeil[1] : 2,
        z: etat.camera ? etat.camera.oeil[2] : 8,
        cx: etat.camera ? etat.camera.cible[0] : 0,
        cy: etat.camera ? etat.camera.cible[1] : 0,
        cz: etat.camera ? etat.camera.cible[2] : 0,
      };
      if (etat.focale !== undefined) cam.fc = etat.focale;
      if (etat.ouverture !== undefined) cam.ou = etat.ouverture;
      out.push(cam);
    }
    if (!aCiel && etat.heure !== undefined) out.push({ g: 'ciel', he: etat.heure, nu: 0 });
    if (!aMap && etat.miseAuPoint) {
      if (etat.miseAuPoint.mode === 'distance') out.push({ g: 'map', d: etat.miseAuPoint.distance });
      else out.push({ g: 'map', s: { x: etat.miseAuPoint.position[0], y: etat.miseAuPoint.position[1], z: etat.miseAuPoint.position[2] } });
    }

    return { liste: out, fonduNoir: etat.fonduNoir, exposition: etat.exposition, etat };
  };

  const api = {
    jouer,
    allerA,
    avancer,
    appliquer,
    etat: () => (active ? evaluerSequence(active, tempsActuel()) : null),
    attacher(fn) {
      redessiner = fn;
      lecteurCourant = api;
      if (typeof window !== 'undefined') window.__humalisSequence = api;
    },
    detacher() {
      redessiner = null;
      if (lecteurCourant === api) lecteurCourant = null;
      if (typeof window !== 'undefined' && window.__humalisSequence === api) delete window.__humalisSequence;
    },
  };
  lecteurCourant = api;
  return api;
}
`;

function vec3Js(v: [Valeur, Valeur, Valeur], t: TraduireJs): string {
  return `() => [${t.x(v[0])}, ${t.x(v[1])}, ${t.x(v[2])}]`;
}

function regardJs(r: CibleRegardRI, t: TraduireJs): string {
  if (r.genre === 'point') return `{ g: 'p', v: ${vec3Js(r.point, t)} }`;
  return `{ g: 'f', ${r.cibleNom !== undefined ? `n: ${chaine(r.cibleNom)}, ` : ''}v: () => ${t.x(r.fiche)} }`;
}

/** Sérialise les séquences d'une page en appel `creerLecteurSequence([...], { auto })`. */
export function sequencesJs(sequences: SequenceRI[], t: TraduireJs, autoDemarrer: boolean, racine: '/' | '' = '/'): string {
  const items = sequences.map((seq) => {
    const plans = seq.plans.map((p) => {
      const champs: string[] = [
        `nom: ${chaine(p.nom)}`,
        `debut: ${p.debut}`,
        `fin: ${p.fin}`,
      ];
      if (p.camera) {
        if (p.camera.genre === 'deplacement') {
          champs.push(`cam: { g: 'd', de: ${vec3Js(p.camera.de, t)}, vers: ${vec3Js(p.camera.vers, t)}, reg: ${regardJs(p.camera.regardant, t)}, c: ${chaine(p.camera.courbe)} }`);
        } else if (p.camera.genre === 'chemin') {
          champs.push(`cam: { g: 'ch', ch: () => ${t.x(p.camera.chemin)}, reg: ${regardJs(p.camera.regardant, t)}, c: ${chaine(p.camera.courbe)} }`);
        } else {
          champs.push(`cam: { g: 'o', aut: ${regardJs(p.camera.autour, t)}, r: ${p.camera.rayon}, h: () => ${t.x(p.camera.hauteur)}, a1: () => ${t.x(p.camera.angleDebut)}, a2: () => ${t.x(p.camera.angleFin)}, c: ${chaine(p.camera.courbe)} }`);
        }
      }
      if (p.focale) {
        champs.push(p.focale.mode === 'fixe' ? `focale: { m: 'f', v: ${p.focale.valeur} }` : `focale: { m: 'a', d: ${p.focale.debut}, f: ${p.focale.fin} }`);
      }
      if (p.ouverture !== undefined) champs.push(`ouverture: ${p.ouverture}`);
      if (p.heure) champs.push(`heure: { d: ${p.heure.debut}, f: ${p.heure.fin} }`);
      if (p.exposition) champs.push(`exposition: { d: ${p.exposition.debut}, f: ${p.exposition.fin} }`);
      if (p.miseAuPoint) {
        champs.push(
          p.miseAuPoint.mode === 'distance'
            ? `map: { m: 'd', d: ${p.miseAuPoint.debut}, f: ${p.miseAuPoint.fin} }`
            : `map: { m: 'f', ${p.miseAuPoint.cibleNom !== undefined ? `n: ${chaine(p.miseAuPoint.cibleNom)}, ` : ''}v: () => ${t.x(p.miseAuPoint.cible)} }`,
        );
      }
      champs.push(
        `deplacements: [${p.deplacements.map((d) => `{ n: ${chaine(d.cibleNom)}, de: ${vec3Js(d.de, t)}, vers: ${vec3Js(d.vers, t)}, c: ${chaine(d.courbe)} }`).join(', ')}]`,
      );
      champs.push(
        `rotations: [${p.rotations.map((r) => `{ n: ${chaine(r.cibleNom)}, de: ${vec3Js(r.de, t)}, vers: ${vec3Js(r.vers, t)}, c: ${chaine(r.courbe)} }`).join(', ')}]`,
      );
      champs.push(
        `animations: [${p.animations.map((a) => `{ n: ${chaine(a.cibleNom)}, a: ${chaine(a.nom)}, t: ${a.instant}, sb: ${a.sansBoucle}, v: ${a.vitesse} }`).join(', ')}]`,
      );
      if (p.fonduDepuisNoir !== undefined) champs.push(`fd: ${p.fonduDepuisNoir}`);
      if (p.fonduVersNoir !== undefined) champs.push(`fv: ${p.fonduVersNoir}`);
      return `{ ${champs.join(', ')} }`;
    });
    const musique = seq.musique
      ? `, musique: { url: ${chaine(estFichierLocal(seq.musique.fichier) ? `${racine}audio/${nomDeLaCopie(seq.musique.fichier)}` : seq.musique.fichier)}, volume: ${seq.musique.volume}, fondu: ${seq.musique.fondu} }`
      : '';
    return `{ nom: ${chaine(seq.nom)}, largeur: ${seq.largeur}, hauteur: ${seq.hauteur}, cadence: ${seq.cadence}, duree: ${seq.duree}, qualite: ${chaine(seq.qualite)}${musique}, plans: [${plans.join(', ')}] }`;
  });
  return `creerLecteurSequence([${items.join(', ')}], { auto: ${autoDemarrer} })`;
}
