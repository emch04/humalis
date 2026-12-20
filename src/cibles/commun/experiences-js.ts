/**
 * Les expériences en JavaScript : le module des pages (`src/humalis/experiences.js`, qui tire avec `@astratra/flags`)
 * et le tirage du programme en ligne de commande (sans dépendance : le seau du pack, recopié).
 *
 * Ce que fait chaque cible, de la même façon :
 * - une clé anonyme, tirée au hasard au premier lancement, gardée sur l'appareil ; elle ne change pas à la connexion ;
 * - les règles écrites dans le fichier, ou la dernière copie valide reçue de la source (lue au lancement suivant :
 *   la page ne change jamais de variante sous les yeux de la personne) ;
 * - la première lecture d'une variante compte l'affichage, `compter la reussite` la réussite, une fois chacun ;
 * - les mesures partent sans retenir la page ; un échec se retente au lancement suivant.
 */
import type { Application, ExperienceRI } from '../../ri/types.js';
import { destinationDesMesures, reglesDesExperiences } from '../../ri/experiences.js';

/** Les noms que les couches importent de `experiences.js`. */
export const NOMS_EXPERIENCES = ['varianteExperience', 'reussiteExperience'];

/** Ce que chaque cible sait d'une expérience : ses variantes, la première (par défaut), sa source, ses mesures. */
export function descriptionDesExperiences(application: Application): Record<string, { variantes: string[]; defaut: string; source: string | null; mesures: 'serveur' | { source: string } | null }> {
  const sortie: ReturnType<typeof descriptionDesExperiences> = {};
  for (const e of application.experiences ?? []) {
    const destination = destinationDesMesures(application, e);
    sortie[e.nom] = {
      variantes: e.variantes.map((v) => v.nom),
      defaut: e.variantes[0]?.nom ?? '',
      // Une gagnante ne lit plus la source : le test est fini.
      source: e.gagnante === undefined ? (e.source ?? null) : null,
      mesures: destination === undefined ? null : 'serveur' in destination ? 'serveur' : { source: destination.source },
    };
  }
  return sortie;
}

/** Le contrôle des règles reçues d'une source, commun au navigateur et au programme. */
const REGLES_RECUES_JS = String.raw`
/** Les règles reçues pour une expérience : seulement des variantes connues, des poids de 0 à 100 ; sinon null. */
function reglesRecues(nom, recues) {
  const e = EXPERIENCES[nom];
  const f = recues && typeof recues === 'object' && recues.flags && typeof recues.flags === 'object' ? recues.flags[nom] : undefined;
  if (!f || typeof f !== 'object' || f.type !== 'string' || !Array.isArray(f.variants) || f.variants.length === 0) return null;
  let total = 0;
  const variants = [];
  for (const v of f.variants) {
    if (!v || typeof v !== 'object' || !e.variantes.includes(v.name) || (v.value !== undefined && v.value !== v.name)) return null;
    const poids = v.weight;
    if (typeof poids !== 'number' || !Number.isFinite(poids) || poids < 0 || poids > 100) return null;
    total += poids;
    variants.push({ name: v.name, value: v.name, weight: poids });
  }
  if (total > 100 + 1e-9) return null;
  // Seuls les variantes et l'espace de noms sont lus : le ciblage et l'ouverture progressive ne sont pas pris.
  const namespace = typeof f.namespace === 'string' && f.namespace !== '' ? f.namespace : nom;
  return { type: 'string', default: e.defaut, namespace, variants };
}`;

/** Une clé de 128 bits au hasard, sous la forme d'un identifiant (crypto.getRandomValues marche aussi hors HTTPS). */
const IDENTIFIANT_JS = String.raw`
function nouvelleCle() {
  const octets = new Uint8Array(16);
  globalThis.crypto.getRandomValues(octets);
  octets[6] = (octets[6] & 0x0f) | 0x40;
  octets[8] = (octets[8] & 0x3f) | 0x80;
  const h = Array.from(octets, (o) => o.toString(16).padStart(2, '0')).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
}
const CLE_VALIDE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;`;

/**
 * `src/humalis/experiences.js` : les variantes tirées par `@astratra/flags`, avant le premier affichage (une attente
 * sans réseau : la source mémoire répond tout de suite). `avecServeur` : le fichier `serveur.js` envoie les mesures.
 */
export function experiencesNavigateurJs(application: Application): string {
  const description = descriptionDesExperiences(application);
  const regles = reglesDesExperiences(application.experiences ?? []);
  const envoie = Object.values(description).some((e) => e.mesures !== null || e.source !== null);
  return `// Produit par Humalis : les expériences. Chaque personne tombe, de façon stable, sur une variante.
// Le tirage se fait ici, sur l'appareil, avec @astratra/flags : la page s'affiche tout de suite, même hors ligne.
import { createFlagProvider, createMemorySource } from '@astratra/flags';
${envoie ? "import { envoyerMesureExperience, lireReglesExperiences } from './serveur.js';\n" : ''}
const EXPERIENCES = ${JSON.stringify(description)};
const REGLES = ${JSON.stringify(regles)};
const STOCKAGE = 'humalis:experiences';
${IDENTIFIANT_JS}
${REGLES_RECUES_JS}

function lireEtat() {
  try {
    const etat = JSON.parse(globalThis.localStorage?.getItem(STOCKAGE) ?? 'null');
    if (etat && typeof etat === 'object' && !Array.isArray(etat)) return etat;
  } catch { /* Un stockage illisible repart de zéro. */ }
  return {};
}
const etat = lireEtat();
function garderEtat() {
  try { globalThis.localStorage?.setItem(STOCKAGE, JSON.stringify(etat)); } catch { /* Stockage plein ou interdit : la clé vit le temps de la visite. */ }
}
if (typeof etat.cle !== 'string' || !CLE_VALIDE.test(etat.cle)) { etat.cle = nouvelleCle(); etat.envoyes = {}; garderEtat(); }
if (!etat.envoyes || typeof etat.envoyes !== 'object') etat.envoyes = {};
if (!etat.regles || typeof etat.regles !== 'object') etat.regles = {};

// Les règles de ce lancement : la dernière copie valide de la source, sinon celles du fichier.
const regles = { flags: {} };
for (const [nom, e] of Object.entries(EXPERIENCES)) regles.flags[nom] = (e.source !== null && reglesRecues(nom, etat.regles[e.source])) || REGLES.flags[nom];
const fournisseur = createFlagProvider({ source: createMemorySource(regles) });
const tirees = {};
for (const [nom, e] of Object.entries(EXPERIENCES)) {
  const resultat = await fournisseur.resolveString(nom, e.defaut, { targetingKey: etat.cle });
  tirees[nom] = e.variantes.includes(resultat.value) ? resultat.value : e.defaut;
}
${envoie ? `
// Les nouvelles règles des sources servent au lancement suivant : jamais de changement sous les yeux de la personne.
for (const source of new Set(Object.values(EXPERIENCES).map((e) => e.source).filter((s) => s !== null))) {
  lireReglesExperiences(source).then((recues) => {
    if (recues && typeof recues === 'object' && recues.flags && typeof recues.flags === 'object') { etat.regles[source] = recues; garderEtat(); }
  }, () => {});
}

// Une mesure par personne et par événement. Un échec se retente au lancement suivant, pas à chaque dessin.
const tentees = new Set();
function mesurer(nom, evenement) {
  const e = EXPERIENCES[nom];
  const cle = nom + ':' + evenement;
  if (!e || e.mesures === null || etat.envoyes[cle] || tentees.has(cle)) return;
  tentees.add(cle);
  envoyerMesureExperience(e.mesures, { experience: nom, variante: tirees[nom], cle: etat.cle, evenement }).then((reussi) => {
    if (reussi) { etat.envoyes[cle] = true; garderEtat(); }
  }, () => {});
}
` : `
function mesurer() { /* Ni serveur ni source : rien n'est envoyé. */ }
`}
/** « l'experience "…" » : la variante de cette personne ; la première lecture compte l'affichage. */
export function varianteExperience(nom) {
  mesurer(nom, 'affichage');
  return tirees[nom] ?? EXPERIENCES[nom]?.defaut ?? '';
}

/** « compter la reussite de l'experience "…" ». */
export function reussiteExperience(nom) {
  mesurer(nom, 'reussite');
}
`;
}

/**
 * Le seau de `@astratra/flags`, recopié pour un programme sans dépendance : FNV-1a 32 bits sur les octets UTF-8 de
 * « graine \0 clé », divisé par 2³², puis les poids cumulés (même ordre d'opérations, mêmes nombres à virgule).
 */
export const SEAU_JS = String.raw`
function seauExperience(graine, cle) {
  if (cle === undefined || cle === null || String(cle) === '') return null;
  let empreinte = 0x811c9dc5;
  for (const octet of new TextEncoder().encode(graine + '\u0000' + cle)) {
    empreinte ^= octet;
    empreinte = Math.imul(empreinte, 0x01000193) >>> 0;
  }
  return (empreinte >>> 0) / 0x100000000;
}
function tirerExperience(regle, cle) {
  const fraction = seauExperience(regle.namespace, cle);
  if (fraction === null) return regle.default;
  let curseur = 0;
  for (const variante of regle.variants) {
    curseur += variante.weight / 100;
    if (fraction < curseur) return variante.value;
  }
  return regle.default;
}`;

/**
 * Le programme en ligne de commande : la clé gardée dans son dossier « sauvegardes » (comme les parties), les règles du
 * fichier, aucune mesure (un programme n'a ni serveur ni source).
 */
export function experiencesProgrammeJs(experiences: ExperienceRI[]): string {
  const regles = reglesDesExperiences(experiences);
  const defauts = Object.fromEntries(experiences.map((e) => [e.nom, e.variantes[0]?.nom ?? '']));
  return `${SEAU_JS}
${IDENTIFIANT_JS}
const REGLES_EXPERIENCES = ${JSON.stringify(regles)};
let tireesExperiences;
function cleExperiences() {
  // À côté des parties sauvegardées : le dossier « sauvegardes » du programme.
  const dossier = new URL('./sauvegardes/', import.meta.url);
  const fichier = new URL('experiences.json', dossier);
  try {
    const lu = JSON.parse(readFileSync(fichier, 'utf8'));
    if (typeof lu.cle === 'string' && CLE_VALIDE.test(lu.cle)) return lu.cle;
  } catch { /* Pas encore de clé. */ }
  const cle = nouvelleCle();
  try {
    mkdirSync(dossier, { recursive: true, mode: 0o700 });
    writeFileSync(fichier, JSON.stringify({ cle }) + '\\n', { mode: 0o600 });
  } catch { /* Dossier interdit : la clé vit le temps du lancement. */ }
  return cle;
}
/** « l'experience "…" » : la variante de ce poste, stable d'un lancement à l'autre. */
function varianteExperience(nom) {
  if (!tireesExperiences) {
    const cle = cleExperiences();
    tireesExperiences = {};
    for (const [n, regle] of Object.entries(REGLES_EXPERIENCES.flags)) tireesExperiences[n] = tirerExperience(regle, cle);
  }
  return tireesExperiences[nom] ?? ${JSON.stringify(defauts)}[nom] ?? '';
}
/** Un programme n'envoie aucune mesure. */
function reussiteExperience() {}
`;
}

/** Le site statique : la clé dans le navigateur, les règles du fichier, aucune mesure (il n'a pas de module de requêtes). */
export function experiencesStatiqueJs(experiences: ExperienceRI[]): string {
  const regles = reglesDesExperiences(experiences);
  return `
// Les expériences : chaque personne tombe, de façon stable, sur une variante (le seau de @astratra/flags, recopié).
(() => {
${SEAU_JS}
${IDENTIFIANT_JS}
  const REGLES = ${JSON.stringify(regles)};
  let cle;
  try { cle = localStorage.getItem('humalis:experiences:cle'); } catch { cle = null; }
  if (typeof cle !== 'string' || !CLE_VALIDE.test(cle)) {
    cle = nouvelleCle();
    try { localStorage.setItem('humalis:experiences:cle', cle); } catch { /* La clé vit le temps de la visite. */ }
  }
  const tirees = {};
  for (const [nom, regle] of Object.entries(REGLES.flags)) tirees[nom] = tirerExperience(regle, cle);
  globalThis.varianteExperience = (nom) => tirees[nom] ?? REGLES.flags[nom]?.default ?? '';
  globalThis.reussiteExperience = () => {};
})();
`;
}
