/**
 * Mesures de la scène et profileur des jeux (niveau 6, phrase 59) :
 * - « montrer les mesures de la scene » : bandeau discret et accessible dans une place libre de la scène ;
 * - « mesures de la scene » / « mesures de la scene "nom" » : fiche des 8 mesures, moyenne glissante sur 500 ms ;
 * - zéro coût sans la phrase ni « --mesurer » : `filtrerMesures` retire les points d'accroche avant écriture.
 *
 * Algorithme partagé entre les quatre plateformes (Web/Bureau, Apple, Android, Windows), écrit une fois ici et
 * décliné dans chaque langage (JavaScript, Swift, Kotlin, C#). Sans dépendance `node:*`.
 */
import type { PlaceEcran } from '../../parser/ast-jeux.js';
import type { NoeudVue } from '../../ri/types.js';
import { scenesDe } from '../../ri/jeux.js';
import { MARGE_PAR_DESSUS } from './vue-dessus.js';
import { filtrerAccroche } from './lumiere-indirecte.js';

/** Durée de la fenêtre de moyenne glissante, en millisecondes (une demi-seconde). */
export const FENETRE_MESURES_MS = 500;

/** Ordre de choix de la place du bandeau : en haut à droite par défaut, sinon la première place libre. */
export const PLACES_BANDEAU_ORDRE: readonly PlaceEcran[] = [
  'haut-droite',
  'haut-gauche',
  'bas-droite',
  'bas-gauche',
  'haut',
  'bas',
];

/** Choisit une place libre pour le bandeau afin de ne pas gêner l'interface « par-dessus la scene ». */
export function placeBandeauMesures(placesOccupees: readonly PlaceEcran[]): PlaceEcran {
  const prises = new Set(placesOccupees);
  return PLACES_BANDEAU_ORDRE.find((p) => !prises.has(p)) ?? 'haut-droite';
}

export interface EchantillonMesures {
  dureeMs: number;
  logiqueMs: number;
  physiqueMs: number;
  dessinMs: number;
  appels: number;
  triangles: number;
  texturesMo: number;
  corpsActifs: number;
}

export interface ResumeMesures {
  imagesParSeconde: number;
  dureeMs: number;
  logiqueMs: number;
  physiqueMs: number;
  dessinMs: number;
  appels: number;
  triangles: number;
  texturesMo: number;
  corpsActifs: number;
}

export const RESUME_VIDE: ResumeMesures = {
  imagesParSeconde: 0,
  dureeMs: 0,
  logiqueMs: 0,
  physiqueMs: 0,
  dessinMs: 0,
  appels: 0,
  triangles: 0,
  texturesMo: 0,
  corpsActifs: 0,
};

const arrondi1 = (v: number) => Math.round(Math.max(0, v) * 10) / 10;
const arrondi2 = (v: number) => Math.round(Math.max(0, v) * 100) / 100;

/** Moyenne glissante sur une demi-seconde (500 ms), mise à jour une fois par image. */
export class MesuresFenetre {
  private readonly points: (EchantillonMesures & { t: number })[] = [];

  ajouter(t: number, e: EchantillonMesures): ResumeMesures {
    this.points.push({ ...e, t });
    const seuil = t - FENETRE_MESURES_MS;
    while (this.points.length > 1 && this.points[0]!.t < seuil) this.points.shift();
    return this.resume();
  }

  resume(): ResumeMesures {
    const n = this.points.length;
    if (n === 0) return { ...RESUME_VIDE };
    let duree = 0, logique = 0, physique = 0, dessin = 0, appels = 0, triangles = 0;
    for (const p of this.points) {
      duree += p.dureeMs;
      logique += p.logiqueMs;
      physique += p.physiqueMs;
      dessin += p.dessinMs;
      appels += p.appels;
      triangles += p.triangles;
    }
    const dernier = this.points[n - 1]!;
    const moyDuree = duree / n;
    return {
      imagesParSeconde: moyDuree > 0 ? Math.round(1000 / moyDuree) : 0,
      dureeMs: arrondi1(moyDuree),
      logiqueMs: arrondi1(logique / n),
      physiqueMs: arrondi1(physique / n),
      dessinMs: arrondi1(dessin / n),
      appels: Math.round(appels / n),
      triangles: Math.round(triangles / n),
      texturesMo: arrondi2(dernier.texturesMo),
      corpsActifs: Math.max(0, Math.round(dernier.corpsActifs)),
    };
  }
}

const decimaleFr = (n: number, chiffres = 1) => n.toFixed(chiffres).replace('.', ',');
const entierFr = (n: number) => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Les durées des effets du palier R3 (ms), mesurées par la carte graphique. */
export interface DureesR3 {
  eauMs?: number;
  rayonsMs?: number;
  /** Le noyau de « qui suit le soleil » (une tranche de sondes refaite et relue). */
  indirecteMs?: number;
  /** La dernière capture d'un lieu de reflets : elle ne revient pas à chaque image, elle est notée à part. */
  captureMs?: number;
}

/**
 * La ligne « R3 » du bandeau : « R3 · eau 0,6 · rayons 0,8 · indirecte 0,4 ms · capture 3,2 ms ». Ces effets sont
 * dessinés pendant la scène (déjà comptés dans « scène » de la ligne Réaliste), d'où leur ligne à part. Vide tant que
 * rien n'est mesuré.
 */
export function texteR3(d: DureesR3): string {
  const v = (n: number) => n.toFixed(1).replace('.', ',');
  const morceaux: string[] = [];
  for (const [nom, ms] of [['eau', d.eauMs], ['rayons', d.rayonsMs], ['indirecte', d.indirecteMs]] as const) {
    if (ms !== undefined) morceaux.push(`${nom} ${v(ms)}`);
  }
  const capture = d.captureMs !== undefined ? `capture ${v(d.captureMs)} ms` : '';
  if (!morceaux.length && !capture) return '';
  return ['R3', ...(morceaux.length ? [`${morceaux.join(' · ')} ms`] : []), ...(capture ? [capture] : [])].join(' · ');
}

/** Texte discret et accessible du bandeau (écran et lecteurs d'écran). */
export function texteBandeauMesures(m: ResumeMesures): string {
  return [
    `${entierFr(m.imagesParSeconde)} img/s · ${decimaleFr(m.dureeMs, 1)} ms`,
    `Logique ${decimaleFr(m.logiqueMs, 1)} ms · Physique ${decimaleFr(m.physiqueMs, 1)} ms · Dessin ${decimaleFr(m.dessinMs, 1)} ms`,
    `${entierFr(m.appels)} appels · ${entierFr(m.triangles)} triangles · ${decimaleFr(m.texturesMo, 1)} Mo · ${entierFr(m.corpsActifs)} corps`,
  ].join('\n');
}

/**
 * Filtre les points d'accroche des mesures dans les moteurs :
 * - `actif = false` : retire tout ce qui est entre `// @mesures:debut` et `// @mesures:fin`, ainsi que les lignes
 *   se terminant par `// @mesures` → zéro compteur compilé ;
 * - `actif = true` : garde les lignes utiles et retire seulement les marqueurs ;
 * - les lignes finies par `// @!mesures` ne sont gardées que sans les mesures.
 */
export function filtrerMesures(source: string, actif: boolean): string {
  const lignes = source.split('\n');
  const sortie: string[] = [];
  let dansBloc = false;
  for (const ligne of lignes) {
    const trim = ligne.trim();
    if (trim === '// @mesures:debut') {
      dansBloc = true;
      continue;
    }
    if (trim === '// @mesures:fin') {
      dansBloc = false;
      continue;
    }
    if (dansBloc) {
      if (actif) sortie.push(ligne);
      continue;
    }
    if (ligne.endsWith('// @mesures')) {
      if (actif) sortie.push(ligne.slice(0, -'// @mesures'.length).trimEnd());
      continue;
    }
    // Une ligne gardée seulement sans les mesures (sa version avec elles est marquée « // @mesures »).
    if (ligne.endsWith(' // @!mesures')) {
      if (!actif) sortie.push(ligne.slice(0, -' // @!mesures'.length));
      continue;
    }
    sortie.push(ligne);
  }
  return sortie.join('\n');
}

/**
 * Les points d'accroche des effets dans les modules de mesures : `// @effets` (une 4ᵉ ligne : rendu réaliste ou effet
 * du palier R3) et `// @r3mesures` (la ligne « R3 », filtrée d'abord).
 */
export function filtrerEffetsMesures(source: string, avecRealiste: boolean, avecR3: boolean): string {
  return filtrerAccroche(filtrerAccroche(source, 'r3mesures', avecR3), 'effets', avecRealiste || avecR3);
}

/** Vrai si au moins une scène de l'application demande les mesures (bandeau ou fiche « mesures de la scene »). */
export function emploieLesMesures(application: {
  ecrans: { vue: NoeudVue[] }[];
  composants?: { vue: NoeudVue[] }[];
}): boolean {
  for (const e of [...application.ecrans, ...(application.composants ?? [])]) {
    for (const s of scenesDe(e.vue)) {
      if (s.mesurer || s.bandeauMesures) return true;
    }
  }
  return false;
}

// ─── Web / Bureau (JavaScript + CSS) ──────────────────────────────────────

export const NOMS_MESURES_JS = ['jeuMesures'];

export const MESURES_CSS = [
  '.humalis-mesures { position: absolute; z-index: 4; pointer-events: none; margin: 0; padding: 6px 8px; border-radius: 6px; background: rgba(12, 16, 22, 0.82); color: #f1f5f9; font: 11px/1.35 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre; font-variant-numeric: tabular-nums; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35); max-width: calc(100% - 24px); overflow: hidden; }',
  `.humalis-mesures-haut-droite { top: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-top)); right: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-right)); text-align: right; }`,
  `.humalis-mesures-haut-gauche { top: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-top)); left: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-left)); text-align: left; }`,
  `.humalis-mesures-bas-droite { bottom: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-bottom)); right: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-right)); text-align: right; }`,
  `.humalis-mesures-bas-gauche { bottom: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-bottom)); left: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-left)); text-align: left; }`,
  `.humalis-mesures-haut { top: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); text-align: center; }`,
  `.humalis-mesures-bas { bottom: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-bottom)); left: 50%; transform: translateX(-50%); text-align: center; }`,
].join('\n') + '\n';

/** `humalis/mesures.js` : moyenne glissante 500 ms, bandeau accessible, et journal pour « humalis profiler ». */
export const MESURES_JS = String.raw`// Produit par Humalis : mesures de la scène (moyenne glissante 500 ms) et bandeau discret.
const FENETRE_MS = ${FENETRE_MESURES_MS};
const VIDE = () => ({ imagesParSeconde: 0, dureeMs: 0, logiqueMs: 0, physiqueMs: 0, dessinMs: 0, appels: 0, triangles: 0, texturesMo: 0 });
const etats = new Map();
let cumulLogique = 0;
let cumulPhysique = 0;
let physiqueEnCours = 0;
let corpsActifsGlobal = 0;
let numeroImage = 0;

function etatDe(id) {
  let e = etats.get(id);
  if (!e) etats.set(id, (e = { points: [], resume: { ...VIDE(), corpsActifs: 0 }, dernierT: undefined, bandeau: undefined, dernierAffichage: 0 }));
  return e;
}

export function noterTempsLogique(ms) {
  const propre = Math.max(0, ms - physiqueEnCours);
  cumulLogique += propre;
  physiqueEnCours = 0;
}

export function noterTempsPhysique(ms) {
  const v = Math.max(0, ms);
  cumulPhysique += v;
  physiqueEnCours += v;
}

export function definirCorpsActifsMesures(n) {
  corpsActifsGlobal = Math.max(0, Math.round(Number(n) || 0));
}

export function consommerTempsImage() {
  const r = { logiqueMs: cumulLogique, physiqueMs: cumulPhysique, corpsActifs: corpsActifsGlobal };
  cumulLogique = 0;
  cumulPhysique = 0;
  return r;
}

const arr1 = (v) => Math.round(Math.max(0, v) * 10) / 10;
const arr2 = (v) => Math.round(Math.max(0, v) * 100) / 100;
const decFr = (n, d = 1) => Number(n || 0).toFixed(d).replace('.', ',');
const entFr = (n) => Math.round(Number(n || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function texteBandeau(m) { // @!effets
function texteBandeau(m, effets) { // @effets
  return (
    entFr(m.imagesParSeconde) + ' img/s · ' + decFr(m.dureeMs, 1) + ' ms\n' +
    'Logique ' + decFr(m.logiqueMs, 1) + ' ms · Physique ' + decFr(m.physiqueMs, 1) + ' ms · Dessin ' + decFr(m.dessinMs, 1) + ' ms\n' +
    entFr(m.appels) + ' appels · ' + entFr(m.triangles) + ' triangles · ' + decFr(m.texturesMo, 1) + ' Mo · ' + entFr(m.corpsActifs) + ' corps' // @!effets
    entFr(m.appels) + ' appels · ' + entFr(m.triangles) + ' triangles · ' + decFr(m.texturesMo, 1) + ' Mo · ' + entFr(m.corpsActifs) + ' corps' + (effets ? '\n' + effets : '') // @effets
  );
}
// @effets:debut

/** Rendu réaliste (palier R2) : le coût de chaque effet, mesuré par la carte graphique (une image sur 30). */
export function enregistrerEffetsMesures(id, texte) {
  const e = etatDe(id);
  e.effets = texte;
  if (typeof window !== 'undefined' && window.__humalisProfiler) (window.__humalisEffetsMesures ??= {})[id] = texte;
}
// @effets:fin
// @r3mesures:debut
/** Palier R3 : la ligne de l'eau, des rayons, de la lumière qui suit le soleil et de la capture d'un lieu de reflets. */
export function enregistrerR3Mesures(id, texte) {
  etatDe(id).r3 = texte;
  if (typeof window !== 'undefined' && window.__humalisProfiler) (window.__humalisR3Mesures ??= {})[id] = texte;
}
// @r3mesures:fin

/** Met à jour la moyenne glissante sur 500 ms (une fois par image) et rafraîchit le bandeau si présent. */
export function enregistrerImageMesures(id, echantillon) {
  const e = etatDe(id);
  const t = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const dureeMs = e.dernierT === undefined ? 1000 / 60 : Math.max(0.1, Math.min(1000, t - e.dernierT));
  e.dernierT = t;
  const temps = consommerTempsImage();
  const point = {
    t,
    dureeMs,
    logiqueMs: echantillon.logiqueMs ?? temps.logiqueMs,
    physiqueMs: echantillon.physiqueMs ?? temps.physiqueMs,
    dessinMs: Math.max(0, echantillon.dessinMs || 0),
    appels: Math.max(0, Math.round(echantillon.appels || 0)),
    triangles: Math.max(0, Math.round(echantillon.triangles || 0)),
    texturesMo: Math.max(0, (echantillon.texturesOctets || 0) / (1024 * 1024)),
    corpsActifs: echantillon.corpsActifs ?? temps.corpsActifs,
  };
  e.points.push(point);
  const seuil = t - FENETRE_MS;
  while (e.points.length > 1 && e.points[0].t < seuil) e.points.shift();
  const n = e.points.length;
  let sD = 0, sL = 0, sP = 0, sR = 0, sA = 0, sT = 0;
  for (const p of e.points) {
    sD += p.dureeMs; sL += p.logiqueMs; sP += p.physiqueMs; sR += p.dessinMs; sA += p.appels; sT += p.triangles;
  }
  const moyD = sD / n;
  e.resume = {
    imagesParSeconde: moyD > 0 ? Math.round(1000 / moyD) : 0,
    dureeMs: arr1(moyD),
    logiqueMs: arr1(sL / n),
    physiqueMs: arr1(sP / n),
    dessinMs: arr1(sR / n),
    appels: Math.round(sA / n),
    triangles: Math.round(sT / n),
    texturesMo: arr2(point.texturesMo),
    corpsActifs: Math.max(0, Math.round(point.corpsActifs)),
  };
  if (e.bandeau && t - e.dernierAffichage >= 100) {
    e.dernierAffichage = t;
    e.bandeau.textContent = texteBandeau(e.resume); // @!effets
    e.bandeau.textContent = texteBandeau(e.resume, e.effets); // @effets // @!r3mesures
    e.bandeau.textContent = texteBandeau(e.resume, [e.effets, e.r3].filter(Boolean).join('\n')); // @r3mesures
  }
  // Mode « humalis profiler » : enregistre chaque image sans surcoût hors profileur.
  if (typeof window !== 'undefined' && window.__humalisProfiler) {
    (window.__humalisJournalImages ??= []).push({
      scene: id,
      numero: ++numeroImage,
      t,
      dureeMs: arr1(point.dureeMs),
      logiqueMs: arr1(point.logiqueMs),
      physiqueMs: arr1(point.physiqueMs),
      dessinMs: arr1(point.dessinMs),
      appels: point.appels,
      triangles: point.triangles,
      texturesMo: arr2(point.texturesMo),
      corpsActifs: point.corpsActifs,
    });
  }
}

/** Mode « humalis profiler » : publie les modèles et textures actifs de la scène. */
export function enregistrerActifsMesures(id, modeles, textures) {
  if (typeof window === 'undefined' || !window.__humalisProfiler) return;
  window.__humalisActifsMesures ??= {};
  window.__humalisActifsMesures[id] = { modeles, textures };
}

/** Pose le bandeau discret et accessible dans le cadre de la scène, à une place libre. */
export function attacherBandeauMesures(toile, id, place = 'haut-droite') {
  if (typeof document === 'undefined') return () => {};
  const e = etatDe(id);
  const el = document.createElement('aside');
  el.className = 'humalis-mesures humalis-mesures-' + place;
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', 'Mesures de la scène');
  el.textContent = texteBandeau(e.resume);
  const poser = () => {
    const parent = toile.parentElement;
    if (parent && !el.parentElement) parent.appendChild(el);
  };
  poser();
  if (!el.parentElement) requestAnimationFrame(poser);
  e.bandeau = el;
  return () => {
    el.remove();
    if (e.bandeau === el) e.bandeau = undefined;
  };
}

/** « mesures de la scene ["nom"] » : la fiche des 8 mesures moyennées sur 500 ms. */
export function jeuMesures(id) {
  const r = etatDe(id).resume;
  return {
    imagesParSeconde: r.imagesParSeconde,
    dureeMs: r.dureeMs,
    logiqueMs: r.logiqueMs,
    physiqueMs: r.physiqueMs,
    dessinMs: r.dessinMs,
    appels: r.appels,
    triangles: r.triangles,
    texturesMo: r.texturesMo,
  };
}
`;

// ─── Apple (SwiftUI + Metal) ──────────────────────────────────────────────

export const MESURES_SWIFT = String.raw`// Produit par Humalis : mesures de la scène (moyenne glissante 500 ms) et bandeau discret.
import Foundation
import SwiftUI

struct MesuresSceneValeurs: Sendable {
    var imagesParSeconde: Double = 0
    var dureeMs: Double = 0
    var logiqueMs: Double = 0
    var physiqueMs: Double = 0
    var dessinMs: Double = 0
    var appels: Double = 0
    var triangles: Double = 0
    var texturesMo: Double = 0
    var corpsActifs: Int = 0
    var effets = "" // @effets
}

final class MesuresHumalis: @unchecked Sendable {
    static let commun = MesuresHumalis()
    private let verrou = NSLock()
    private struct Point {
        var t: Double; var duree: Double; var logique: Double; var physique: Double; var dessin: Double
        var appels: Int; var triangles: Int; var texturesMo: Double; var corps: Int
    }
    private var points: [String: [Point]] = [:]
    private var dernierT: [String: Double] = [:]
    private var resumes: [String: MesuresSceneValeurs] = [:]
    private var cumulLogique: Double = 0
    private var cumulPhysique: Double = 0
    private var physiqueEnCours: Double = 0
    private var corpsActifs: Int = 0
    // @effets:debut
    private var effets: [String: String] = [:]
    /// Rendu réaliste (palier R2) : le coût de chaque effet, mesuré par la carte graphique (une image sur 30).
    func noterEffets(_ id: String, _ texte: String) {
        verrou.lock()
        effets[id] = texte
        verrou.unlock()
    }
    // @effets:fin
    // @r3mesures:debut
    private var r3: [String: String] = [:]
    /// Palier R3 : la ligne de l'eau, des rayons, de la lumière qui suit le soleil et de la capture d'un lieu de reflets.
    func noterR3(_ id: String, _ texte: String) {
        verrou.lock()
        r3[id] = texte
        verrou.unlock()
    }
    // @r3mesures:fin

    func noterLogique(_ ms: Double) {
        verrou.lock()
        cumulLogique += max(0, ms - physiqueEnCours)
        physiqueEnCours = 0
        verrou.unlock()
    }

    func noterPhysique(_ ms: Double) {
        verrou.lock()
        let v = max(0, ms)
        cumulPhysique += v
        physiqueEnCours += v
        verrou.unlock()
    }

    func definirCorpsActifs(_ n: Int) {
        verrou.lock()
        corpsActifs = max(0, n)
        verrou.unlock()
    }

    func enregistrerImage(id: String, dessinMs: Double, appels: Int, triangles: Int, texturesOctets: Int64) {
        let t = ProcessInfo.processInfo.systemUptime * 1000.0
        verrou.lock()
        let duree = dernierT[id].map { max(0.1, min(1000.0, t - $0)) } ?? (1000.0 / 60.0)
        dernierT[id] = t
        let log = cumulLogique; let phy = cumulPhysique; let corps = corpsActifs
        cumulLogique = 0; cumulPhysique = 0
        let texMo = max(0.0, Double(texturesOctets) / (1024.0 * 1024.0))
        var liste = points[id] ?? []
        liste.append(Point(t: t, duree: duree, logique: log, physique: phy, dessin: max(0, dessinMs), appels: max(0, appels), triangles: max(0, triangles), texturesMo: texMo, corps: corps))
        let seuil = t - ${FENETRE_MESURES_MS}.0
        while liste.count > 1 && liste[0].t < seuil { liste.removeFirst() }
        points[id] = liste
        let n = Double(liste.count)
        let sD = liste.reduce(0.0) { $0 + $1.duree }
        let sL = liste.reduce(0.0) { $0 + $1.logique }
        let sP = liste.reduce(0.0) { $0 + $1.physique }
        let sR = liste.reduce(0.0) { $0 + $1.dessin }
        let sA = liste.reduce(0) { $0 + $1.appels }
        let sT = liste.reduce(0) { $0 + $1.triangles }
        let moyD = sD / n
        resumes[id] = MesuresSceneValeurs(
            imagesParSeconde: moyD > 0 ? (1000.0 / moyD).rounded() : 0,
            dureeMs: (moyD * 10.0).rounded() / 10.0,
            logiqueMs: ((sL / n) * 10.0).rounded() / 10.0,
            physiqueMs: ((sP / n) * 10.0).rounded() / 10.0,
            dessinMs: ((sR / n) * 10.0).rounded() / 10.0,
            appels: (Double(sA) / n).rounded(),
            triangles: (Double(sT) / n).rounded(),
            texturesMo: (texMo * 100.0).rounded() / 100.0,
            corpsActifs: corps
        )
        verrou.unlock()
    }

    func lire(_ id: String) -> MesuresSceneValeurs {
        verrou.lock()
        defer { verrou.unlock() }
        return resumes[id] ?? MesuresSceneValeurs() // @!effets
        var r = resumes[id] ?? MesuresSceneValeurs() // @effets
        r.effets = effets[id] ?? "" // @effets // @!r3mesures
        r.effets = [effets[id] ?? "", r3[id] ?? ""].filter { !$0.isEmpty }.joined(separator: "\n") // @r3mesures
        return r // @effets
    }

    static func texte(_ m: MesuresSceneValeurs) -> String {
        func d1(_ v: Double) -> String { String(format: "%.1f", v).replacingOccurrences(of: ".", with: ",") }
        return "\(Int(m.imagesParSeconde)) img/s · \(d1(m.dureeMs)) ms\nLogique \(d1(m.logiqueMs)) ms · Physique \(d1(m.physiqueMs)) ms · Dessin \(d1(m.dessinMs)) ms\n\(Int(m.appels)) appels · \(Int(m.triangles)) triangles · \(d1(m.texturesMo)) Mo · \(m.corpsActifs) corps" // @!effets
        return "\(Int(m.imagesParSeconde)) img/s · \(d1(m.dureeMs)) ms\nLogique \(d1(m.logiqueMs)) ms · Physique \(d1(m.physiqueMs)) ms · Dessin \(d1(m.dessinMs)) ms\n\(Int(m.appels)) appels · \(Int(m.triangles)) triangles · \(d1(m.texturesMo)) Mo · \(m.corpsActifs) corps" + (m.effets.isEmpty ? "" : "\n" + m.effets) // @effets
    }
}

struct BandeauMesuresHumalis: View {
    let scene: String
    let place: String
    @State private var texte = MesuresHumalis.texte(MesuresSceneValeurs())

    private var alignement: Alignment {
        switch place {
        case "haut-gauche": return .topLeading
        case "bas-droite": return .bottomTrailing
        case "bas-gauche": return .bottomLeading
        case "haut": return .top
        case "bas": return .bottom
        default: return .topTrailing
        }
    }

    var body: some View {
        ZStack(alignment: alignement) {
            Color.clear
            Text(texte)
                .font(.system(size: 11, design: .monospaced))
                .foregroundStyle(Color.white)
                .multilineTextAlignment(place.hasSuffix("gauche") ? .leading : place == "haut" || place == "bas" ? .center : .trailing)
                .padding(.horizontal, 8)
                .padding(.vertical, 6)
                .background(Color.black.opacity(0.78), in: RoundedRectangle(cornerRadius: 6))
                .padding(${MARGE_PAR_DESSUS})
                .accessibilityElement(children: .combine)
                .accessibilityLabel("Mesures de la scène")
                .accessibilityValue(texte)
        }
        .allowsHitTesting(false)
        .task(id: scene) {
            while !Task.isCancelled {
                texte = MesuresHumalis.texte(MesuresHumalis.commun.lire(scene))
                try? await Task.sleep(nanoseconds: 150_000_000)
            }
        }
    }
}
`;

// ─── Android (Kotlin + Jetpack Compose + OpenGL ES 3.0) ───────────────────

export const MESURES_KT = String.raw`// Produit par Humalis : mesures de la scène (moyenne glissante 500 ms) et bandeau discret.
package PAQUET

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import kotlin.math.round

data class MesuresSceneValeurs(
    val imagesParSeconde: Double = 0.0,
    val dureeMs: Double = 0.0,
    val logiqueMs: Double = 0.0,
    val physiqueMs: Double = 0.0,
    val dessinMs: Double = 0.0,
    val appels: Double = 0.0,
    val triangles: Double = 0.0,
    val texturesMo: Double = 0.0,
    val corpsActifs: Int = 0,
    val effets: String = "", // @effets
)

object MesuresHumalis {
    private data class Point(
        val t: Double, val duree: Double, val logique: Double, val physique: Double, val dessin: Double,
        val appels: Int, val triangles: Int, val texturesMo: Double, val corps: Int,
    )
    private val verrou = Any()
    private val points = HashMap<String, ArrayDeque<Point>>()
    private val dernierT = HashMap<String, Double>()
    private val resumes = HashMap<String, MesuresSceneValeurs>()
    private var cumulLogique = 0.0
    private var cumulPhysique = 0.0
    private var physiqueEnCours = 0.0
    private var corpsActifs = 0

    fun noterLogique(ms: Double) = synchronized(verrou) {
        cumulLogique += max(0.0, ms - physiqueEnCours)
        physiqueEnCours = 0.0
    }

    fun noterPhysique(ms: Double) = synchronized(verrou) {
        val v = max(0.0, ms)
        cumulPhysique += v
        physiqueEnCours += v
    }

    fun definirCorpsActifs(n: Int) = synchronized(verrou) { corpsActifs = max(0, n) }
    // @effets:debut

    private val effets = HashMap<String, String>()
    /** Rendu réaliste (palier R2) : le coût de chaque effet, mesuré par la carte graphique (une image sur 30). */
    fun noterEffets(id: String, texte: String) = synchronized(verrou) { effets[id] = texte }
    // @effets:fin
    // @r3mesures:debut
    private val r3 = HashMap<String, String>()
    /** Palier R3 : la ligne de l'eau, des rayons, de la lumière qui suit le soleil et de la capture d'un lieu de reflets. */
    fun noterR3(id: String, texte: String) = synchronized(verrou) { r3[id] = texte }
    // @r3mesures:fin

    fun enregistrerImage(id: String, dessinMs: Double, appels: Int, triangles: Int, texturesOctets: Long) {
        val t = System.nanoTime() / 1_000_000.0
        synchronized(verrou) {
            val duree = dernierT[id]?.let { max(0.1, min(1000.0, t - it)) } ?: (1000.0 / 60.0)
            dernierT[id] = t
            val log = cumulLogique; val phy = cumulPhysique; val corps = corpsActifs
            cumulLogique = 0.0; cumulPhysique = 0.0
            val texMo = max(0.0, texturesOctets.toDouble() / (1024.0 * 1024.0))
            val liste = points.getOrPut(id) { ArrayDeque() }
            liste.addLast(Point(t, duree, log, phy, max(0.0, dessinMs), max(0, appels), max(0, triangles), texMo, corps))
            val seuil = t - ${FENETRE_MESURES_MS}.0
            while (liste.size > 1 && liste.first().t < seuil) liste.removeFirst()
            val n = liste.size.toDouble()
            var sD = 0.0; var sL = 0.0; var sP = 0.0; var sR = 0.0; var sA = 0; var sT = 0
            for (p in liste) { sD += p.duree; sL += p.logique; sP += p.physique; sR += p.dessin; sA += p.appels; sT += p.triangles }
            val moyD = sD / n
            resumes[id] = MesuresSceneValeurs(
                imagesParSeconde = if (moyD > 0.0) round(1000.0 / moyD) else 0.0,
                dureeMs = round(moyD * 10.0) / 10.0,
                logiqueMs = round((sL / n) * 10.0) / 10.0,
                physiqueMs = round((sP / n) * 10.0) / 10.0,
                dessinMs = round((sR / n) * 10.0) / 10.0,
                appels = round(sA.toDouble() / n),
                triangles = round(sT.toDouble() / n),
                texturesMo = round(texMo * 100.0) / 100.0,
                corpsActifs = corps,
            )
        }
    }

    fun lire(id: String): MesuresSceneValeurs = synchronized(verrou) { resumes[id] ?: MesuresSceneValeurs() } // @!effets
    fun lire(id: String): MesuresSceneValeurs = synchronized(verrou) { (resumes[id] ?: MesuresSceneValeurs()).copy(effets = effets[id] ?: "") } // @effets // @!r3mesures
    fun lire(id: String): MesuresSceneValeurs = synchronized(verrou) { (resumes[id] ?: MesuresSceneValeurs()).copy(effets = listOf(effets[id] ?: "", r3[id] ?: "").filter { it.isNotEmpty() }.joinToString("\n")) } // @r3mesures

    /** « mesures de la scene » : la fiche des 8 mesures en Map (clés camelCase, comme toute fiche). */
    fun fiche(id: String): Map<String, Any?> {
        val m = lire(id)
        return mapOf(
            "imagesParSeconde" to m.imagesParSeconde,
            "dureeMs" to m.dureeMs,
            "logiqueMs" to m.logiqueMs,
            "physiqueMs" to m.physiqueMs,
            "dessinMs" to m.dessinMs,
            "appels" to m.appels,
            "triangles" to m.triangles,
            "texturesMo" to m.texturesMo,
        )
    }

    fun texte(m: MesuresSceneValeurs): String {
        fun d1(v: Double) = String.format(Locale.FRANCE, "%.1f", v)
        return "${'${'}m.imagesParSeconde.toInt()} img/s · ${'${'}d1(m.dureeMs)} ms\nLogique ${'${'}d1(m.logiqueMs)} ms · Physique ${'${'}d1(m.physiqueMs)} ms · Dessin ${'${'}d1(m.dessinMs)} ms\n${'${'}m.appels.toInt()} appels · ${'${'}m.triangles.toInt()} triangles · ${'${'}d1(m.texturesMo)} Mo · ${'${'}m.corpsActifs} corps" // @!effets
        return "${'${'}m.imagesParSeconde.toInt()} img/s · ${'${'}d1(m.dureeMs)} ms\nLogique ${'${'}d1(m.logiqueMs)} ms · Physique ${'${'}d1(m.physiqueMs)} ms · Dessin ${'${'}d1(m.dessinMs)} ms\n${'${'}m.appels.toInt()} appels · ${'${'}m.triangles.toInt()} triangles · ${'${'}d1(m.texturesMo)} Mo · ${'${'}m.corpsActifs} corps" + (if (m.effets.isEmpty()) "" else "\n" + m.effets) // @effets
    }
}

@Composable
fun BandeauMesuresHumalis(scene: String, place: String = "haut-droite", modifier: Modifier = Modifier) {
    var texte by remember(scene) { mutableStateOf(MesuresHumalis.texte(MesuresSceneValeurs())) }
    LaunchedEffect(scene) {
        while (true) {
            texte = MesuresHumalis.texte(MesuresHumalis.lire(scene))
            delay(150)
        }
    }
    val align = when (place) {
        "haut-gauche" -> Alignment.TopStart
        "bas-droite" -> Alignment.BottomEnd
        "bas-gauche" -> Alignment.BottomStart
        "haut" -> Alignment.TopCenter
        "bas" -> Alignment.BottomCenter
        else -> Alignment.TopEnd
    }
    val textAlign = when {
        place.endsWith("gauche") -> TextAlign.Start
        place == "haut" || place == "bas" -> TextAlign.Center
        else -> TextAlign.End
    }
    Box(modifier = modifier.fillMaxSize().padding(${MARGE_PAR_DESSUS}.dp), contentAlignment = align) {
        Text(
            text = texte,
            color = Color(0xFFF1F5F9),
            fontSize = 11.sp,
            lineHeight = 15.sp,
            fontFamily = FontFamily.Monospace,
            textAlign = textAlign,
            modifier = Modifier
                .background(Color(0xD10C1016), RoundedCornerShape(6.dp))
                .padding(horizontal = 8.dp, vertical = 6.dp)
                .semantics { contentDescription = "Mesures de la scène : $texte" },
        )
    }
}
`;

// ─── Windows (C# + WPF + Direct3D 11) ────────────────────────────────────

export const MESURES_CS = String.raw`// Produit par Humalis : mesures de la scène (moyenne glissante 500 ms) et bandeau discret.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;

namespace Humalis;

public readonly record struct MesuresSceneValeurs(
    double ImagesParSeconde,
    double DureeMs,
    double LogiqueMs,
    double PhysiqueMs,
    double DessinMs,
    double Appels,
    double Triangles,
    double TexturesMo,
    int CorpsActifs
);

public static class MesuresHumalis
{
    private readonly record struct Point(double T, double Duree, double Logique, double Physique, double Dessin, int Appels, int Triangles, double TexturesMo, int Corps);
    private static readonly object Verrou = new();
    private static readonly Dictionary<string, Queue<Point>> Points = new();
    private static readonly Dictionary<string, double> DernierT = new();
    private static readonly Dictionary<string, MesuresSceneValeurs> Resumes = new();
    private static double cumulLogique, cumulPhysique, physiqueEnCours;
    private static int corpsActifs;

    public static double MaintenantMs() => Stopwatch.GetTimestamp() * 1000.0 / Stopwatch.Frequency;

    public static void NoterLogique(double ms)
    {
        lock (Verrou) { cumulLogique += Math.Max(0, ms - physiqueEnCours); physiqueEnCours = 0; }
    }

    public static void NoterPhysique(double ms)
    {
        lock (Verrou) { var v = Math.Max(0, ms); cumulPhysique += v; physiqueEnCours += v; }
    }

    public static void DefinirCorpsActifs(int n)
    {
        lock (Verrou) corpsActifs = Math.Max(0, n);
    }
    // @effets:debut

    private static readonly Dictionary<string, string> Effets = new();
    /// <summary>Rendu réaliste (palier R2) : le coût de chaque effet, mesuré par la carte graphique (une image sur 30).</summary>
    public static void NoterEffets(string id, string texte)
    {
        lock (Verrou) Effets[id] = texte;
    }
    public static string EffetsDe(string id)
    {
        lock (Verrou) return Effets.TryGetValue(id, out var t) ? t : "";
    }
    // @effets:fin
    // @r3mesures:debut
    private static readonly Dictionary<string, string> LignesR3 = new();
    /// <summary>Palier R3 : la ligne de l'eau, des rayons, de la lumière qui suit le soleil et de la capture d'un lieu de reflets.</summary>
    public static void NoterR3(string id, string texte)
    {
        lock (Verrou) LignesR3[id] = texte;
    }
    public static string LignesEffets(string id)
    {
        var a = EffetsDe(id);
        string b;
        lock (Verrou) b = LignesR3.TryGetValue(id, out var t) ? t : "";
        return a.Length > 0 && b.Length > 0 ? a + "\n" + b : a + b;
    }
    // @r3mesures:fin

    public static void EnregistrerImage(string id, double dessinMs, int appels, int triangles, long texturesOctets)
    {
        var t = MaintenantMs();
        lock (Verrou)
        {
            var duree = DernierT.TryGetValue(id, out var avant) ? Math.Clamp(t - avant, 0.1, 1000.0) : 1000.0 / 60.0;
            DernierT[id] = t;
            var log = cumulLogique; var phy = cumulPhysique; var corps = corpsActifs;
            cumulLogique = 0; cumulPhysique = 0;
            var texMo = Math.Max(0.0, texturesOctets / (1024.0 * 1024.0));
            if (!Points.TryGetValue(id, out var q)) Points[id] = q = new Queue<Point>();
            q.Enqueue(new Point(t, duree, log, phy, Math.Max(0, dessinMs), Math.Max(0, appels), Math.Max(0, triangles), texMo, corps));
            var seuil = t - ${FENETRE_MESURES_MS}.0;
            while (q.Count > 1 && q.Peek().T < seuil) q.Dequeue();
            double sD = 0, sL = 0, sP = 0, sR = 0;
            long sA = 0, sT = 0;
            foreach (var p in q) { sD += p.Duree; sL += p.Logique; sP += p.Physique; sR += p.Dessin; sA += p.Appels; sT += p.Triangles; }
            var n = (double)q.Count;
            var moyD = sD / n;
            Resumes[id] = new MesuresSceneValeurs(
                moyD > 0 ? Math.Round(1000.0 / moyD) : 0,
                Math.Round(moyD, 1),
                Math.Round(sL / n, 1),
                Math.Round(sP / n, 1),
                Math.Round(sR / n, 1),
                Math.Round(sA / n),
                Math.Round(sT / n),
                Math.Round(texMo, 2),
                corps
            );
        }
    }

    public static MesuresSceneValeurs Lire(string id)
    {
        lock (Verrou) return Resumes.TryGetValue(id, out var r) ? r : default;
    }

    public static Fiche FicheDe(string id)
    {
        var m = Lire(id);
        return V.FicheDe(
            ("imagesParSeconde", m.ImagesParSeconde),
            ("dureeMs", m.DureeMs),
            ("logiqueMs", m.LogiqueMs),
            ("physiqueMs", m.PhysiqueMs),
            ("dessinMs", m.DessinMs),
            ("appels", m.Appels),
            ("triangles", m.Triangles),
            ("texturesMo", m.TexturesMo)
        );
    }

    public static string Texte(MesuresSceneValeurs m)
    {
        var fr = CultureInfo.GetCultureInfo("fr-FR");
        string D1(double v) => v.ToString("0.0", fr);
        return $"{(int)m.ImagesParSeconde} img/s · {D1(m.DureeMs)} ms\nLogique {D1(m.LogiqueMs)} ms · Physique {D1(m.PhysiqueMs)} ms · Dessin {D1(m.DessinMs)} ms\n{(int)m.Appels} appels · {(int)m.Triangles} triangles · {D1(m.TexturesMo)} Mo · {m.CorpsActifs} corps";
    }

    /// <summary>Enveloppe une scène avec son bandeau discret et accessible dans une place libre.</summary>
    public static FrameworkElement AvecBandeau(FrameworkElement scene, string id, string place = "haut-droite")
    {
        var grille = new Grid();
        grille.Children.Add(scene);
        var tb = new TextBlock
        {
            Text = Texte(default),
            Foreground = new SolidColorBrush(Color.FromRgb(241, 245, 249)),
            FontFamily = new FontFamily("Consolas, Courier New"),
            FontSize = 11,
            TextAlignment = place.EndsWith("gauche") ? TextAlignment.Left : place is "haut" or "bas" ? TextAlignment.Center : TextAlignment.Right,
        };
        var bloc = new Border
        {
            Background = new SolidColorBrush(Color.FromArgb(209, 12, 16, 22)),
            CornerRadius = new CornerRadius(6),
            Padding = new Thickness(8, 6, 8, 6),
            Margin = new Thickness(${MARGE_PAR_DESSUS}),
            IsHitTestVisible = false,
            HorizontalAlignment = place.EndsWith("gauche") ? HorizontalAlignment.Left : place is "haut" or "bas" ? HorizontalAlignment.Center : HorizontalAlignment.Right,
            VerticalAlignment = place.StartsWith("bas") ? VerticalAlignment.Bottom : VerticalAlignment.Top,
            Child = tb,
        };
        AutomationProperties.SetName(bloc, "Mesures de la scène");
        grille.Children.Add(bloc);
        var minuterie = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(150) };
        minuterie.Tick += (_, _) =>
        {
            var texte = Texte(Lire(id)); // @!effets
            var effets = EffetsDe(id); // @effets // @!r3mesures
            var effets = LignesEffets(id); // @r3mesures
            var texte = Texte(Lire(id)) + (effets.Length > 0 ? "\n" + effets : ""); // @effets
            tb.Text = texte;
            AutomationProperties.SetHelpText(bloc, texte);
        };
        grille.Loaded += (_, _) => minuterie.Start();
        grille.Unloaded += (_, _) => minuterie.Stop();
        return grille;
    }
}
`;
