import { XML_JS, XML_TS } from '../commun/xml-js.js';
import { MATHS_EXACTES_JS, MATHS_EXACTES_TS, NOMS_MATHS_EXACTES } from '../commun/maths-exactes-js.js';
import { PERSISTANCE_JS } from '../commun/persistance-js.js';
import { estOperationPersistance } from '../../analyse/persistance.js';
import { estOperationVision, type OperationVisionNom } from '../../analyse/vision.js';
/**
 * Le texte, le JSON et les dictionnaires (Humalis généraliste), en JavaScript : la même traduction pour le moteur,
 * le site statique et le programme en ligne de commande, et les mêmes règles pour le HTML de départ.
 *
 * Un dictionnaire est un objet JavaScript ordinaire (il s'écrit tel quel en JSON). Ses clés sont des textes ; une
 * clé est écrite avec `Object.defineProperty`, pour qu'une clé « __proto__ » reste une clé comme une autre.
 */
import { DECIMAUX_OCTETS_JS } from './decimaux-octets.js';
import { ALGEBRE_JS } from './algebre.js';
import { DATES_JS } from '../commun/dates.js';
import { jourLocal } from '../format.js';
import { STATISTIQUES_JS } from './statistiques.js';
import { FOURIER_JS } from './fourier.js';
import { EDO_JS } from './edo.js';
import { NOMS_TACHES, TACHES_JS } from './taches.js';
import type { Valeur } from '../../ri/types.js';

type Generaliste = Extract<Valeur, { type: 'generaliste' }>;
type OperationOutilCommun = Exclude<Generaliste['operation'], 'compresserOctets' | 'decompresserOctets' | OperationVisionNom>;

/** Le nom de l'outil de chaque opération (humalis.js, humalis/outils, programme.mjs). */
const OUTILS = {
  trierDecimaux: 'trierDecimauxHumalis',
  agregatDecimal: 'agregatDecimalHumalis',
  comparerOctets: 'comparerOctetsHumalis',
  comparerDates: 'comparerDatesHumalis',
  enDecimal: 'enDecimalHumalis',
  decimalDuServeur: 'decimalDuServeurHumalis',
  octetsDuServeur: 'octetsDuServeurHumalis',
  additionDecimale: 'additionDecimaleHumalis',
  soustractionDecimale: 'soustractionDecimaleHumalis',
  produitDecimal: 'produitDecimalHumalis',
  divisionDecimale: 'divisionDecimaleHumalis',
  comparerDecimaux: 'comparerDecimauxHumalis',
  formaterDecimal: 'formaterDecimalHumalis',
  octetsDe: 'octetsDeHumalis',
  texteDesOctets: 'texteDesOctetsHumalis',
  compterOctets: 'compterOctetsHumalis',
  elementOctets: 'elementOctetsHumalis',
  enregistrerPartie: 'enregistrerPartieHumalis',
  lirePartie: 'lirePartieHumalis',
  supprimerPartie: 'supprimerPartieHumalis',
  versionPartie: 'versionPartieHumalis',
  partieExiste: 'partieExisteHumalis',
  partiesSauvegardees: 'partiesSauvegardeesHumalis',
  declarerSucces: 'declarerSuccesHumalis',
  debloquerSucces: 'debloquerSuccesHumalis',
  succesEstDebloque: 'succesEstDebloqueHumalis',
  succesDebloques: 'succesDebloquesHumalis',
  decouper: 'decouperHumalis',
  joindre: 'joindreHumalis',
  caracteres: 'caracteresHumalis',
  place: 'placeHumalis',
  sansEspaces: 'sansEspacesHumalis',
  enNombre: 'enNombreHumalis',
  lireJson: 'lireJsonHumalis',
  enJson: 'enJsonHumalis',
  lireXml: 'lireXmlHumalis',
  creerXml: 'creerXmlHumalis',
  nomXml: 'nomXmlHumalis',
  enfantsXml: 'enfantsXmlHumalis',
  enfantsXmlNom: 'enfantsXmlNomHumalis',
  premierEnfantXml: 'premierEnfantXmlHumalis',
  attributXml: 'attributXmlHumalis',
  aAttributXml: 'aAttributXmlHumalis',
  texteXml: 'texteXmlHumalis',
  ajouterXml: 'ajouterXmlHumalis',
  enXml: 'enXmlHumalis',
  dictionnaireVide: 'dictionnaireHumalis',
  valeurDans: 'valeurDansHumalis',
  cles: 'clesHumalis',
  aLaCle: 'aLaCleHumalis',
  puissance: 'puissanceHumalis',
  valeurAbsolue: 'valeurAbsolueHumalis',
  arrondiInferieur: 'arrondiInferieurHumalis',
  arrondiSuperieur: 'arrondiSuperieurHumalis',
  sinus: 'sinusHumalis',
  cosinus: 'cosinusHumalis',
  pi: 'piHumalis',
  hasardGraine: 'hasardGraineHumalis',
  annee: 'anneeHumalis',
  mois: 'moisHumalis',
  jourDuMois: 'jourDuMoisHumalis',
  jourDeLaSemaine: 'jourDeLaSemaineHumalis',
  heureLocale: 'heureLocaleHumalis',
  heureDansFuseau: 'heureDansFuseauHumalis',
  dateEtHeure: 'dateEtHeureHumalis',
  fuseauHoraire: 'fuseauHoraireHumalis',
  correspond: 'correspondHumalis',
  trouverMotif: 'trouverMotifHumalis',
  remplacerMotif: 'remplacerMotifHumalis',
  ensembleVide: 'ensembleVideHumalis',
  ensembleDe: 'ensembleDeHumalis',
  union: 'unionHumalis',
  intersection: 'intersectionHumalis',
  difference: 'differenceHumalis',
  logarithme: 'logarithmeHumalis',
  exponentielle: 'exponentielleHumalis',
  tangente: 'tangenteHumalis',
  mediane: 'medianeHumalis',
  ecartType: 'ecartTypeHumalis',
  inverse: 'inverseHumalis',
  sansDoublons: 'sansDoublonsHumalis',
  tranche: 'trancheHumalis',
  empreinte: 'empreinteHumalis',
  identifiantUnique: 'identifiantUniqueHumalis',
  enBase64: 'enBase64Humalis',
  enHexadecimal: 'enHexadecimalHumalis',
  depuisBase64: 'depuisBase64Humalis',
  lireCsv: 'lireCsvHumalis',
  enCsv: 'enCsvHumalis',
  matrice: 'matriceHumalis',
  produitMatrices: 'produitMatricesHumalis',
  additionMatrices: 'additionMatricesHumalis',
  soustractionMatrices: 'soustractionMatricesHumalis',
  echelleMatrice: 'echelleMatriceHumalis',
  transposee: 'transposeeHumalis',
  determinant: 'determinantHumalis',
  inverseMatrice: 'inverseMatriceHumalis',
  identite: 'identiteHumalis',
  produitScalaire: 'produitScalaireHumalis',
  elementMatrice: 'elementMatriceHumalis',
  resoudreSysteme: 'resoudreSystemeHumalis',
  valeursPropres: 'valeursPropresHumalis',
  vecteursPropres: 'vecteursPropresHumalis',
  decompositionLu: 'decompositionLuHumalis',
  decompositionQr: 'decompositionQrHumalis',
  decompositionCholesky: 'decompositionCholeskyHumalis',
  decompositionSvd: 'decompositionSvdHumalis',
  variance: 'varianceHumalis',
  ecartTypeEchantillon: 'ecartTypeEchantillonHumalis',
  quantile: 'quantileListeHumalis',
  covariance: 'covarianceHumalis',
  correlation: 'correlationHumalis',
  regressionLineaire: 'regressionLineaireHumalis',
  testStudent: 'testStudentHumalis',
  transformeeFourier: 'transformeeFourierHumalis',
  spectre: 'spectreHumalis',
  transformeeInverseFourier: 'transformeeInverseFourierHumalis',
  resoudreEdo: 'resoudreEdoHumalis',
  etBinaire: 'etBinaireHumalis',
  ouBinaire: 'ouBinaireHumalis',
  ouExclusif: 'ouExclusifHumalis',
  nonBinaire: 'nonBinaireHumalis',
  decalageGauche: 'decalageGaucheHumalis',
  decalageDroite: 'decalageDroiteHumalis',
  bit: 'bitHumalis',
  entierDeOctets: 'entierDeOctetsHumalis',
  plusGrandeDe: 'plusGrandeDeHumalis',
} as const satisfies Record<OperationOutilCommun, string>;

/** Les outils des dictionnaires changés : une copie (dans une page) ou sur place (dans une fonction, une liste à elle). */
export const NOMS_GENERALISTE = [...NOMS_TACHES, ...Object.values(OUTILS), 'arrondirNombreHumalis', 'egauxHumalis', 'contientHumalis', 'ajouterUniqueHumalis', 'sansCleHumalis', 'avecValeurHumalis', 'changerValeurHumalis', 'attendreHumalis', 'appelerHumalis', 'transformerHumalis', 'filtrerHumalis', 'trierAvecHumalis', 'cumulerHumalis'];

/** « l contient x » : le même calcul que contientHumalis, fait à la compilation. */
export const contientEgal = (liste: unknown, valeur: unknown): boolean =>
  Array.isArray(liste) ? liste.includes(valeur) || liste.some((v) => egauxHumalis(v, valeur)) : typeof liste === 'string' && liste.includes(String(valeur));

/** Égalité par contenu : listes, listes imbriquées, dictionnaires, fiches, et dedans les décimaux exacts et les octets. */
export function egauxHumalis(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!egauxHumalis(a[i], b[i])) return false;
    return true;
  }
  // Des octets : le même contenu, octet par octet.
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b)) return false;
    const oa = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
    const ob = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    if (oa.length !== ob.length) return false;
    for (let i = 0; i < oa.length; i++) if (oa[i] !== ob[i]) return false;
    return true;
  }
  // Un décimal exact (un coefficient entier et une échelle) : la même valeur, quelle que soit l'écriture (0,10 et 0,1).
  const da = a as { coefficient?: unknown; echelle?: unknown };
  const db = b as { coefficient?: unknown; echelle?: unknown };
  if (typeof da.coefficient === 'bigint' && typeof da.echelle === 'number') {
    if (typeof db.coefficient !== 'bigint' || typeof db.echelle !== 'number') return false;
    const echelle = Math.max(da.echelle, db.echelle);
    return da.coefficient * BigInt(10) ** BigInt(echelle - da.echelle) === db.coefficient * BigInt(10) ** BigInt(echelle - db.echelle);
  }
  const pa = Object.getPrototypeOf(a);
  const pb = Object.getPrototypeOf(b);
  if ((pa !== Object.prototype && pa !== null) || (pb !== Object.prototype && pb !== null)) return false;
  const ca = Object.keys(a);
  const cb = Object.keys(b);
  if (ca.length !== cb.length) return false;
  for (const k of ca) if (!Object.prototype.hasOwnProperty.call(b, k) || !egauxHumalis(Reflect.get(a, k), Reflect.get(b, k))) return false;
  return true;
}

type ListeAvecFonction = Extract<Valeur, { type: 'listeAvecFonction' }>;

/** « transformer l avec f », « filtrer … », « trier … avec f decroissant », « cumuler … depuis v » : l'appel de leur outil. */
export function listeAvecFonctionJs(valeur: ListeAvecFonction, x: (v: Valeur) => string, liste: (v: Valeur) => string = x): string {
  const l = liste(valeur.liste);
  const f = x(valeur.fonction);
  switch (valeur.operation) {
    case 'transformer':
      return `transformerHumalis(${l}, ${f})`;
    case 'filtrer':
      return `filtrerHumalis(${l}, ${f})`;
    case 'trier':
      return `trierAvecHumalis(${l}, ${f}${valeur.decroissant ? ', true' : ''})`;
    case 'cumuler':
      return `cumulerHumalis(${l}, ${f}, ${x(valeur.depart!)})`;
  }
}

/** « f(x) », f étant une valeur : son appel, avec une erreur en français si f n'est pas une fonction. */
export function appelDeValeurJs(nom: string, f: string, args: string[]): string {
  return `appelerHumalis(${JSON.stringify(nom)}, ${f}${args.map((a) => `, ${a}`).join('')})`;
}

/** « (n donne n * 2) » : une fonction fléchée. */
export function fonctionAnonymeJs(parametres: string[], corps: string): string {
  return `((${parametres.join(', ')}) => ${corps.startsWith('{') ? `(${corps})` : corps})`;
}

/** Les mêmes listes, calculées tout de suite (le serveur en mémoire de « humalis lancer ») : une erreur est levée. */
export function appliquerListeAvecFonction(operation: ListeAvecFonction['operation'], liste: unknown, f: unknown, depart: unknown, decroissant: boolean): unknown {
  const outils = OUTILS_EVALUES() as Record<string, (...a: unknown[]) => unknown>;
  if (operation === 'cumuler') return outils.cumulerHumalis!(liste, f, depart);
  if (operation === 'trier') return outils.trierAvecHumalis!(liste, f, decroissant);
  return outils[`${operation}Humalis`]!(liste, f);
}

/**
 * Les mêmes listes, calculées à la compilation (le HTML de départ). `undefined` quand le script dira une erreur ou
 * quand la fonction n'est pas connue à la compilation.
 */
export function evaluerListeAvecFonction(operation: ListeAvecFonction['operation'], liste: unknown, f: unknown, depart: unknown, decroissant: boolean): unknown {
  if (typeof f !== 'function') return undefined;
  const outils = OUTILS_EVALUES();
  try {
    if (operation === 'transformer') return (outils.transformerHumalis as (...a: unknown[]) => unknown)(liste, f);
    if (operation === 'filtrer') return (outils.filtrerHumalis as (...a: unknown[]) => unknown)(liste, f);
    if (operation === 'trier') return (outils.trierAvecHumalis as (...a: unknown[]) => unknown)(liste, f, decroissant);
    return (outils.cumulerHumalis as (...a: unknown[]) => unknown)(liste, f, depart);
  } catch {
    return undefined;
  }
}

/** Le nom de l'outil d'une opération. */
export function outilGeneraliste(operation: Generaliste['operation']): string {
  if (estOperationVision(operation)) return `${operation}Humalis`;
  if (operation === 'compresserOctets') return 'compresserHumalis';
  if (operation === 'decompresserOctets') return 'decompresserHumalis';
  return OUTILS[operation];
}

/** L'expression JavaScript d'une opération : un appel de son outil. */
export function operationGeneraliste(valeur: Generaliste, x: (v: Valeur) => string): string {
  return `${outilGeneraliste(valeur.operation)}(${valeur.arguments.map(x).join(', ')})`;
}

/** « changer valeur de cle dans d par v » : sur place pour un dictionnaire de la fonction, sinon un nouveau dictionnaire. */
export function changementDeCle(surPlace: boolean, lu: string, cle: string, valeur: string, retrait = false): string {
  // « retirer la cle k de d » : un nouveau dictionnaire sans cette clé.
  if (retrait) return `${lu} = sansCleHumalis(${lu}, ${cle});`;
  return surPlace ? `changerValeurHumalis(${lu}, ${cle}, ${valeur});` : `${lu} = avecValeurHumalis(${lu}, ${cle}, ${valeur});`;
}

/**
 * Les outils, en JavaScript (indentés comme ceux de humalis.js). Chacun dit l'erreur, en français, au lieu de
 * rendre « undefined » ou « NaN ».
 */
const FUSEAUX_JS = String.raw`
  function fuseauHoraireHumalis() {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone;
  }

  function formatFuseauHumalis(zone, options, langue) {
    try {
      if (typeof zone === 'string' && /^[a-z][a-z0-9_+/-]*$/i.test(zone)) {
        return new Intl.DateTimeFormat(langue, { ...options, timeZone: zone });
      }
    } catch (erreur) {
      if (!(erreur instanceof RangeError)) throw erreur;
    }
    throw new Error('le fuseau « ' + zone + ' » est inconnu.');
  }

  function heureLocaleHumalis(instant) {
    return heureDansFuseauHumalis(instant, fuseauHoraireHumalis());
  }

  function heureDansFuseauHumalis(instant, zone) {
    const format = formatFuseauHumalis(zone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }, 'fr-FR');
    const date = new Date(instant);
    if (!Number.isFinite(date.getTime()) || typeof instant !== 'string' || !instant.includes('T')) {
      throw new Error('« heure de » attend un instant ; « ' + instant + ' » n’en est pas un.');
    }
    return format.format(date);
  }

  function dateEtHeureHumalis(texte, zone) {
    const format = formatFuseauHumalis(zone, {
      era: 'short', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }, 'en-US');
    const iso = String(texte).replace(' ', 'T') + ':00.000Z';
    const murale = new Date(iso);
    if (typeof texte !== 'string' || !/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(texte) || texte.startsWith('0000') ||
        !Number.isFinite(murale.getTime()) || murale.toISOString() !== iso) {
      throw new Error('« date et heure » attend une date au format AAAA-MM-JJ HH:MM ; « ' + texte + ' » n’en est pas une.');
    }

    // Les décalages de part et d'autre d'une transition donnent les instants candidats.
    const commeUtc = (instant = 0) => {
      const parties = Object.fromEntries(format.formatToParts(instant).map(({ type = '', value = '' } = {}) => [type, value]));
      const projete = new Date(0);
      const annee = Number(parties.year);
      projete.setUTCFullYear(parties.era === 'BC' ? 1 - annee : annee, Number(parties.month) - 1, Number(parties.day));
      projete.setUTCHours(Number(parties.hour), Number(parties.minute), Number(parties.second));
      return projete.getTime();
    };
    const attendu = murale.getTime();
    const jour = 86400000;
    const candidats = [-jour, 0, jour].map((delta) => {
      const voisin = attendu + delta;
      return attendu - (commeUtc(voisin) - voisin);
    }).filter((instant) => commeUtc(instant) === attendu);
    if (candidats.length === 0) throw new Error('la date et heure « ' + texte + ' » n’existe pas dans le fuseau « ' + zone + ' ».');
    return new Date(Math.min(...candidats)).toISOString();
  }
`;

const JOUR_JS = `\n${`function jourLocalHumalis${jourLocal.toString().replace(/^function \w+/, '')}`.replace(/^/gm, '  ')}\n`;
/** Sur le serveur, le jour est en temps universel, comme son « aujourd'hui » : il ne dépend pas de la machine qui l'héberge. */
const JOUR_SERVEUR_JS = `\n  function jourLocalHumalis(valeur) {\n    return String(valeur).slice(0, 10);\n  }\n`;
const GENERALISTE_BASE_JS = FUSEAUX_JS + DATES_JS + JOUR_JS + `  // ─── Le texte, le JSON et les dictionnaires ──────────────────────────────

  /** Un texte pour un message d'erreur : coupé s'il est long. */
  function extraitHumalis(valeur) {
    const texte = typeof valeur === 'string' ? valeur : JSON.stringify(valeur) ?? String(valeur);
    return texte.length > 40 ? texte.slice(0, 39) + '…' : texte;
  }

  /** « decouper t par "," » : les morceaux du texte ; par "" : chaque caractère. */
  function decouperHumalis(texte, separateur) {
    const t = texte === null || texte === undefined ? '' : String(texte);
    const s = String(separateur ?? '');
    return s === '' ? Array.from(t) : t.split(s);
  }

  /** « joindre l avec ", " » : les éléments, mis bout à bout (une fiche s'écrit en JSON). */
  function joindreHumalis(liste, separateur) {
    if (!Array.isArray(liste)) throw new TypeError(\`« joindre … avec » joint une liste ; \${extraitHumalis(liste)} n'en est pas une.\`);
    return liste.map((v) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))).join(String(separateur ?? ''));
  }

  /** « caractere 3 de t », « caracteres 2 a 5 de t » : les positions vont de 1 à la longueur du texte. */
  function caracteresHumalis(texte, debut, fin) {
    const lettres = Array.from(texte === null || texte === undefined ? '' : String(texte));
    const mot = fin === undefined ? \`caractere \${debut}\` : \`caracteres \${debut} a \${fin}\`;
    for (const position of fin === undefined ? [debut] : [debut, fin]) {
      if (!Number.isInteger(position) || position < 1 || position > lettres.length) {
        const taille = lettres.length === 0 ? 'le texte est vide' : \`le texte a \${lettres.length} caractère\${lettres.length > 1 ? 's' : ''}, de la position 1 à \${lettres.length}\`;
        throw new RangeError(\`« \${mot} de … » : \${Number.isInteger(position) ? taille : 'la position est un nombre entier'}.\`);
      }
    }
    return fin === undefined ? lettres[debut - 1] : lettres.slice(debut - 1, Math.max(debut - 1, fin)).join('');
  }

  /** « place de "x" dans t » : la position du premier « x », comptée en caractères à partir de 1 ; 0 s'il n'y est pas. */
  function placeHumalis(cherche, texte) {
    const t = texte === null || texte === undefined ? '' : String(texte);
    const ici = t.indexOf(String(cherche ?? ''));
    return ici < 0 ? 0 : Array.from(t.slice(0, ici)).length + 1;
  }

  /** « sans espaces de t » : sans les espaces (et retours à la ligne) du début et de la fin. */
  function sansEspacesHumalis(texte) {
    return (texte === null || texte === undefined ? '' : String(texte)).trim();
  }

  /** « en nombre de "4,5" » : le nombre écrit ; la virgule ou le point, et les espaces des milliers, sont acceptés. */
  function enNombreHumalis(texte) {
    if (estDecimalHumalis(texte)) return Number(texte.toJSON());
    if (typeof texte === 'number') return texte;
    const ecrit = String(texte ?? '').trim().replace(/[\\s\\u00a0\\u202f]/g, '').replace(',', '.');
    const nombre = ecrit === '' ? NaN : Number(ecrit);
    if (!Number.isFinite(nombre)) throw new RangeError(\`« en nombre de » : « \${extraitHumalis(texte)} » n'est pas un nombre.\`);
    return nombre;
  }

  /** « lire json t » : la valeur écrite en JSON (liste, fiche, texte, nombre, vrai ou faux, rien). */
  function lireJsonHumalis(texte) {
    try {
      return JSON.parse(String(texte ?? ''));
    } catch (erreur) {
      throw new SyntaxError(\`« lire json » : ce texte n'est pas du JSON valide (\${erreur instanceof Error ? erreur.message : erreur}).\`);
    }
  }

  /** Une copie de la valeur dont chaque fiche a ses clés dans l'ordre alphabétique. */
  function trierClesHumalis(valeur) {
    if (estDecimalHumalis(valeur)) return valeur.toJSON();
    if (valeur instanceof Uint8Array) return Array.from(valeur);
    if (Array.isArray(valeur)) return valeur.map(trierClesHumalis);
    if (valeur === null || typeof valeur !== 'object') return valeur;
    const copie = {};
    for (const cle of Object.keys(valeur).sort()) Object.defineProperty(copie, cle, { value: trierClesHumalis(valeur[cle]), enumerable: true, writable: true, configurable: true });
    return copie;
  }

  /** « en json de v » : la valeur écrite en JSON, les clés dans l'ordre alphabétique (le même texte sur toutes les cibles). */
  function enJsonHumalis(valeur) {
    return JSON.stringify(valeur === undefined ? null : trierClesHumalis(valeur));
  }

  /** « dictionnaire vide » : des clés (des textes) qui donnent des valeurs. */
  function dictionnaireHumalis() {
    return {};
  }

  /** Un dictionnaire, sinon une erreur qui dit comment en créer un. */
  function dictionnaireLuHumalis(dictionnaire, mot) {
    if (dictionnaire === null || typeof dictionnaire !== 'object' || Array.isArray(dictionnaire)) {
      throw new TypeError(\`« \${mot} » lit un dictionnaire ; \${extraitHumalis(dictionnaire)} n'en est pas un (variable compte = dictionnaire vide).\`);
    }
    return dictionnaire;
  }

  /** « valeur de cle dans d » : la valeur de cette clé, ou rien si elle n'y est pas. */
  function valeurDansHumalis(cle, dictionnaire) {
    const d = dictionnaireLuHumalis(dictionnaire, 'valeur de … dans');
    const k = String(cle);
    return Object.hasOwn(d, k) ? d[k] : null;
  }

  /** « cles de d » : les clés, dans l'ordre alphabétique (le même sur toutes les cibles). */
  function clesHumalis(dictionnaire) {
    return Object.keys(dictionnaireLuHumalis(dictionnaire, 'cles de')).sort();
  }

  /** « d a la cle k ». */
  function aLaCleHumalis(cle, dictionnaire) {
    return Object.hasOwn(dictionnaireLuHumalis(dictionnaire, 'a la cle'), String(cle));
  }

  /** « changer valeur de cle dans d par v » dans une page : un nouveau dictionnaire, pour que la page voie le changement. */
  function avecValeurHumalis(dictionnaire, cle, valeur) {
    const copie = { ...dictionnaireLuHumalis(dictionnaire, 'changer valeur de … dans') };
    Object.defineProperty(copie, String(cle), { value: valeur, enumerable: true, writable: true, configurable: true });
    return copie;
  }

  /** « retirer la cle k de d » : une copie du dictionnaire, sans cette clé (une clé absente ne change rien). */
  function sansCleHumalis(dictionnaire, cle) {
    const copie = { ...dictionnaireLuHumalis(dictionnaire, 'retirer la cle … de') };
    delete copie[String(cle)];
    return copie;
  }

  /** « changer valeur de cle dans d par v » dans une fonction : son propre dictionnaire change sur place. */
  function changerValeurHumalis(dictionnaire, cle, valeur) {
    Object.defineProperty(dictionnaireLuHumalis(dictionnaire, 'changer valeur de … dans'), String(cle), { value: valeur, enumerable: true, writable: true, configurable: true });
  }

  // ─── Les nombres, les dates et les motifs ────────────────────────────────

  /** Un nombre reçu par un outil des nombres, sinon l'erreur en français. */
  function nombreLuHumalis(mot, valeur) {
    const n = typeof valeur === 'number' ? valeur : Number(valeur);
    if (!Number.isFinite(n)) throw new TypeError(\`« \${mot} » calcule avec un nombre ; \${extraitHumalis(valeur)} n'en est pas un.\`);
    return n;
  }

  /** « puissance de 2 par 10 ». */
  function puissanceHumalis(base, exposant) {
    return puissanceExacteHumalis(nombreLuHumalis('puissance de', base), nombreLuHumalis('puissance de … par', exposant));
  }

  function valeurAbsolueHumalis(n) { return Math.abs(nombreLuHumalis('valeur absolue de', n)); }
  function arrondiInferieurHumalis(n) { return Math.floor(nombreLuHumalis('arrondi inferieur de', n)); }
  function arrondiSuperieurHumalis(n) { return Math.ceil(nombreLuHumalis('arrondi superieur de', n)); }
  function sinusHumalis(n) { return sinusExactHumalis(nombreLuHumalis('sinus de', n)); }
  function cosinusHumalis(n) { return cosinusExactHumalis(nombreLuHumalis('cosinus de', n)); }
  function piHumalis() { return Math.PI; }

  // ─── Les nombres du matériel : des entiers de 32 bits sans signe ───

  function motBinaireHumalis(mot, valeur) {
    const n = typeof valeur === 'number' ? valeur : Number(valeur);
    if (!Number.isInteger(n) || n < 0 || n > 4294967295) throw new RangeError(\`« \${mot} » calcule sur des nombres entiers de 0 à 4294967295 ; \${extraitHumalis(valeur)} n'en est pas un.\`);
    return n;
  }
  function rangBinaireHumalis(valeur) {
    const n = typeof valeur === 'number' ? valeur : Number(valeur);
    if (!Number.isInteger(n) || n < 0 || n > 31) throw new RangeError(\`un décalage va de 0 à 31 bits ; \${extraitHumalis(valeur)} n'y est pas.\`);
    return n;
  }
  function etBinaireHumalis(a, b) { return (motBinaireHumalis('et binaire', a) & motBinaireHumalis('et binaire', b)) >>> 0; }
  function ouBinaireHumalis(a, b) { return (motBinaireHumalis('ou binaire', a) | motBinaireHumalis('ou binaire', b)) >>> 0; }
  function ouExclusifHumalis(a, b) { return (motBinaireHumalis('ou exclusif', a) ^ motBinaireHumalis('ou exclusif', b)) >>> 0; }
  function nonBinaireHumalis(a) { return (~motBinaireHumalis('non binaire', a)) >>> 0; }
  function decalageGaucheHumalis(a, n) { return (motBinaireHumalis('decale de', a) << rangBinaireHumalis(n)) >>> 0; }
  function decalageDroiteHumalis(a, n) { return motBinaireHumalis('decale de', a) >>> rangBinaireHumalis(n); }
  function bitHumalis(a, n) { return ((motBinaireHumalis('bit … de', a) >>> rangBinaireHumalis(n)) & 1) === 1; }
  /** « entier de brut 1 a 2, poids fort d'abord[, signe] » : de 1 à 6 octets assemblés en un entier. */
  function entierDeOctetsHumalis(liste, debut, fin, fort, signe) {
    // De vrais octets : lus sur place (subarray), sans recopier tout le tableau à chaque appel.
    const vue = ArrayBuffer.isView(liste) ? new Uint8Array(liste.buffer, liste.byteOffset, liste.byteLength) : undefined;
    if (!vue && !Array.isArray(liste)) throw new TypeError(\`« entier de » lit une liste d'octets ; \${extraitHumalis(liste)} n'en est pas une.\`);
    const taille = vue ? vue.length : liste.length;
    const d = Number(debut), f = Number(fin);
    if (!Number.isInteger(d) || !Number.isInteger(f) || d < 1 || f < d || f > taille || f - d > 5) {
      throw new RangeError(\`« entier de » prend de 1 à 6 octets de la liste (positions 1 à \${taille}) ; \${extraitHumalis(debut)} a \${extraitHumalis(fin)} n'y est pas.\`);
    }
    const octets = vue ? Array.from(vue.subarray(d - 1, f)) : liste.slice(d - 1, f);
    if (!fort) octets.reverse();
    let n = 0;
    for (const o of octets) {
      if (!Number.isInteger(o) || o < 0 || o > 255) throw new RangeError(\`« entier de » assemble des octets (de 0 à 255) ; \${extraitHumalis(o)} n'en est pas un.\`);
      n = n * 256 + o;
    }
    if (signe && n >= 2 ** (8 * octets.length - 1)) n -= 2 ** (8 * octets.length);
    return n;
  }

  /** L'état de chaque graine : « hasard entre 1 et 6 avec la graine 42 » donne la même suite à chaque lancement. */
  const grainesHumalis = new Map();

  /** Le tirage suivant de la graine (mulberry32, le même calcul sur chaque cible), entre bas et haut compris. */
  function hasardGraineHumalis(minimum, maximum, graine) {
    const bas = Math.round(nombreLuHumalis('hasard entre', minimum));
    const haut = Math.round(nombreLuHumalis('hasard entre … et', maximum));
    const cle = Math.trunc(nombreLuHumalis('avec la graine', graine)) >>> 0;
    let etat = grainesHumalis.has(cle) ? grainesHumalis.get(cle) : cle;
    etat = (etat + 0x6d2b79f5) >>> 0;
    grainesHumalis.set(cle, etat);
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    const tirage = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return haut < bas ? bas : bas + Math.floor(tirage * (haut - bas + 1));
  }

  /** L'année, le mois et le jour d'une date (AAAA-MM-JJ, une heure peut suivre), sinon l'erreur en français. */
  function dateLueHumalis(mot, date) {
    const m = /^(\\d{4})-(\\d{2})-(\\d{2})/.exec(jourLocalHumalis(date ?? ''));
    if (!m) throw new TypeError(\`« \${mot} » lit une date (AAAA-MM-JJ) ; \${extraitHumalis(date)} n'en est pas une.\`);
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }

  function anneeHumalis(date) { return dateLueHumalis('annee de', date)[0]; }
  function moisHumalis(date) { return dateLueHumalis('mois de', date)[1]; }
  function jourDuMoisHumalis(date) { return dateLueHumalis('jour du mois de', date)[2]; }

  /** « jour de la semaine de d » : « lundi »… « dimanche ». */
  function jourDeLaSemaineHumalis(date) {
    const [a, m, j] = dateLueHumalis('jour de la semaine de', date);
    return ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][new Date(Date.UTC(a, m - 1, j)).getUTCDay()];
  }

  /** Un motif (expression régulière de JavaScript), sinon l'erreur en français. */
  function motifLuHumalis(mot, motif, drapeaux) {
    try {
      return new RegExp(String(motif), drapeaux);
    } catch (erreur) {
      throw new SyntaxError(\`« \${mot} » : le motif « \${extraitHumalis(motif)} » n'est pas valide (\${erreur instanceof Error ? erreur.message : erreur}).\`);
    }
  }

  /** « t correspond au motif "…" ». */
  function correspondHumalis(texte, motif) {
    return motifLuHumalis('correspond au motif', motif, 'u').test(String(texte ?? ''));
  }

  /** « trouver le motif "…" dans t » : chaque morceau trouvé, dans l'ordre. */
  function trouverMotifHumalis(motif, texte) {
    return Array.from(String(texte ?? '').matchAll(motifLuHumalis('trouver le motif', motif, 'gu')), (m) => m[0]);
  }

  /** « remplacer le motif "…" par "…" dans t » : chaque morceau trouvé ; « $1 » reprend le premier groupe. */
  function remplacerMotifHumalis(motif, par, texte) {
    return String(texte ?? '').replace(motifLuHumalis('remplacer le motif', motif, 'gu'), String(par ?? ''));
  }

  /** « attendre 2 secondes » : la suite reprend après cette durée (en millisecondes). */
  function attendreHumalis(duree) {
    const ms = Number(duree);
    if (!Number.isFinite(ms) || ms < 0) throw new RangeError(\`« attendre » : la durée est un nombre positif ; \${extraitHumalis(duree)} n'en est pas un.\`);
    return new Promise((fini) => setTimeout(fini, ms));
  }

  // ─── Les fonctions passées comme valeurs ─────────────────────────────────

  /** « f(x) », f étant une valeur reçue : elle doit être une fonction. */
  function appelerHumalis(nom, fonction, ...valeurs) {
    if (typeof fonction !== 'function') throw new TypeError(\`« \${nom}(…) » : « \${nom} » n'est pas une fonction (\${extraitHumalis(fonction)}).\`);
    return fonction(...valeurs);
  }

  /** La liste et la fonction de « transformer », « filtrer », « trier … avec », « cumuler ». */
  function parcoursHumalis(mot, liste, fonction) {
    if (!Array.isArray(liste)) throw new TypeError(\`« \${mot} … avec » parcourt une liste ; \${extraitHumalis(liste)} n'en est pas une.\`);
    if (typeof fonction !== 'function') throw new TypeError(\`« \${mot} … avec » attend une fonction ; \${extraitHumalis(fonction)} n'en est pas une.\`);
  }

  /** « transformer l avec f » : la valeur que f rend pour chaque élément, dans l'ordre. */
  function transformerHumalis(liste, fonction) {
    parcoursHumalis('transformer', liste, fonction);
    const resultat = new Array(liste.length);
    for (let i = 0; i < liste.length; i++) resultat[i] = fonction(liste[i]);
    return resultat;
  }

  /** « filtrer l avec f » : les éléments pour lesquels f rend vrai, dans l'ordre. */
  function filtrerHumalis(liste, fonction) {
    parcoursHumalis('filtrer', liste, fonction);
    const resultat = [];
    for (const element of liste) {
      const garde = fonction(element);
      if (typeof garde !== 'boolean') throw new TypeError(\`« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu \${extraitHumalis(garde)}.\`);
      if (garde) resultat.push(element);
    }
    return resultat;
  }

  /**
   * « trier l avec f » : selon la valeur que f rend pour chaque élément (calculée une fois), des nombres du plus petit
   * au plus grand ou des textes dans l'ordre du français ; deux éléments égaux gardent leur ordre.
   */
  function trierAvecHumalis(liste, fonction, decroissant) {
    parcoursHumalis('trier', liste, fonction);
    const cles = new Array(liste.length);
    for (let i = 0; i < liste.length; i++) cles[i] = fonction(liste[i]);
    const nombres = cles.every((c) => typeof c === 'number');
    if (!nombres && !cles.every((c) => typeof c === 'string')) {
      const autre = cles.find((c) => typeof c !== 'number' && typeof c !== 'string');
      throw new TypeError(\`« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu \${autre === undefined ? 'des nombres et des textes mêlés' : extraitHumalis(autre)}.\`);
    }
    const signe = decroissant ? -1 : 1;
    const ordre = cles.map((_, i) => i);
    ordre.sort((a, b) => signe * (nombres ? cles[a] - cles[b] : cles[a].localeCompare(cles[b], 'fr')) || a - b);
    return ordre.map((i) => liste[i]);
  }

  /** « cumuler l avec f depuis v » : f reçoit le cumul et l'élément, et rend le nouveau cumul. */
  function cumulerHumalis(liste, fonction, depart) {
    parcoursHumalis('cumuler', liste, fonction);
    let cumul = depart;
    for (const element of liste) cumul = fonction(cumul, element);
    return cumul;
  }

  // ─── Les ensembles, les nombres, les listes, les dates, l'empreinte, base64 et CSV ───────
  // (Écrits sans fonction fléchée : le serveur les reprend en TypeScript strict, où seules les fonctions nommées sont typées.)

  /** Une liste ou un ensemble, sinon l'erreur en français. */
  function collectionLueHumalis(mot, valeur) {
    if (Array.isArray(valeur)) return valeur;
    throw new TypeError('« ' + mot + ' » lit une liste ou un ensemble ; ' + extraitHumalis(valeur) + " n'en est pas un.");
  }

  /** Deux valeurs égales pour un ensemble : comparées en JSON (les fiches et les listes aussi). */
  function cleEnsembleHumalis(valeur) {
    return typeof valeur === 'object' && valeur !== null ? 'o:' + JSON.stringify(valeur) : typeof valeur + ':' + String(valeur);
  }

  /** « ensemble de l » : chaque valeur une fois, dans l'ordre où elle apparaît. */
  function ensembleDeHumalis(liste) {
    const vus = new Set();
    const resultat = [];
    for (const v of collectionLueHumalis('ensemble de', liste)) {
      const cle = cleEnsembleHumalis(v);
      if (!vus.has(cle)) { vus.add(cle); resultat.push(v); }
    }
    return resultat;
  }
  function ensembleVideHumalis() { return []; }
  function sansDoublonsHumalis(liste) { return ensembleDeHumalis(collectionLueHumalis('sans doublons de', liste)); }
  function unionHumalis(a, b) { return ensembleDeHumalis(collectionLueHumalis('union de', a).concat(collectionLueHumalis('union de … et', b))); }
  /** Les éléments de a qui sont (garder vrai) ou ne sont pas (faux) dans b. */
  function filtrerParEnsembleHumalis(mot, a, b, garder) {
    const dans = new Set();
    for (const v of collectionLueHumalis(mot + ' … et', b)) dans.add(cleEnsembleHumalis(v));
    const resultat = [];
    for (const v of collectionLueHumalis(mot, a)) if (dans.has(cleEnsembleHumalis(v)) === garder) resultat.push(v);
    return ensembleDeHumalis(resultat);
  }
  function intersectionHumalis(a, b) { return filtrerParEnsembleHumalis('intersection de', a, b, true); }
  function differenceHumalis(a, b) { return filtrerParEnsembleHumalis('difference de', a, b, false); }
  /** « l contient x », « x est dans l » : un élément égal à x, une fiche ou une liste se comparant par son contenu ; dans un texte, ce morceau. */
  function contientHumalis(liste, valeur) {
    if (!Array.isArray(liste) || typeof valeur !== 'object' || valeur === null) return liste?.includes?.(valeur) ?? false;
    return liste.some((v) => egauxHumalis(v, valeur));
  }

  /** « ajouter x a e » pour un ensemble : x seulement s'il n'y est pas. */
  function ajouterUniqueHumalis(ensemble, valeur) {
    const cle = cleEnsembleHumalis(valeur);
    for (const v of ensemble) if (cleEnsembleHumalis(v) === cle) return ensemble;
    return ensemble.concat([valeur]);
  }

  function logarithmeHumalis(n) {
    const x = nombreLuHumalis('logarithme de', n);
    if (x <= 0) throw new RangeError('« logarithme de » se calcule sur un nombre plus grand que 0 ; ' + extraitHumalis(n) + " ne l'est pas.");
    return logarithmeExactHumalis(x);
  }
  function exponentielleHumalis(n) { return exponentielleExacteHumalis(nombreLuHumalis('exponentielle de', n)); }
  function tangenteHumalis(n) { return tangenteExactHumalis(nombreLuHumalis('tangente de', n)); }

  /** Les nombres d'une liste (pour « mediane de », « ecart type de »), sinon l'erreur en français. */
  function nombresLusHumalis(mot, liste) {
    const nombres = [];
    for (const v of collectionLueHumalis(mot, liste)) nombres.push(nombreLuHumalis(mot, v));
    if (nombres.length === 0) throw new RangeError('« ' + mot + ' » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.');
    return nombres;
  }
  function comparerNombresHumalis(a, b) { return a - b; }
  function medianeHumalis(liste) {
    const n = nombresLusHumalis('mediane de', liste).sort(comparerNombresHumalis);
    const milieu = Math.floor(n.length / 2);
    return n.length % 2 ? n[milieu] : (n[milieu - 1] + n[milieu]) / 2;
  }
  /** L'écart type de toute la population (comme en statistique scolaire). */
  function ecartTypeHumalis(liste) {
    const n = nombresLusHumalis('ecart type de', liste);
    let somme = 0;
    for (const x of n) somme += x;
    const moyenne = somme / n.length;
    let ecarts = 0;
    for (const x of n) ecarts += (x - moyenne) * (x - moyenne);
    return Math.sqrt(ecarts / n.length);
  }

  /** « inverse de l » : la liste à l'envers (ou le texte). */
  function inverseHumalis(valeur) {
    if (typeof valeur === 'string') return Array.from(valeur).reverse().join('');
    return collectionLueHumalis('inverse de', valeur).slice().reverse();
  }

  /** « elements 2 a 4 de l » : de la position 2 à la 4, comprises. */
  function trancheHumalis(liste, debut, fin) {
    const l = collectionLueHumalis('elements … a … de', liste);
    const d = nombreLuHumalis('elements … a … de', debut);
    const f = nombreLuHumalis('elements … a … de', fin);
    if (!Number.isInteger(d) || !Number.isInteger(f) || d < 1 || f < d - 1 || f > l.length) {
      throw new RangeError('« elements ' + d + ' a ' + f + ' de … » : la liste a ' + l.length + ' élément' + (l.length > 1 ? 's' : '') + ', de la position 1 à ' + l.length + '.');
    }
    return l.slice(d - 1, f);
  }

  function rotationHumalis(x, n) { return (x >>> n) | (x << (32 - n)); }
  const constantesSha256Humalis = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];

  /** « empreinte de t » : SHA-256 du texte (UTF-8), en hexadécimal ; calculée ici, sans attente. */
  function empreinteHumalis(texte) {
    const K = constantesSha256Humalis;
    const octets = texte instanceof Uint8Array ? texte : new TextEncoder().encode(String(texte ?? ''));
    const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const longueur = octets.length;
    const total = Math.ceil((longueur + 9) / 64) * 64;
    const bloc = new Uint8Array(total);
    bloc.set(octets);
    bloc[longueur] = 0x80;
    const vue = new DataView(bloc.buffer);
    vue.setUint32(total - 8, Math.floor((longueur * 8) / 4294967296));
    vue.setUint32(total - 4, (longueur * 8) >>> 0);
    const w = new Uint32Array(64);
    for (let debut = 0; debut < total; debut += 64) {
      for (let i = 0; i < 16; i++) w[i] = vue.getUint32(debut + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotationHumalis(w[i - 15], 7) ^ rotationHumalis(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotationHumalis(w[i - 2], 17) ^ rotationHumalis(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
      for (let i = 0; i < 64; i++) {
        const t1 = (k + (rotationHumalis(e, 6) ^ rotationHumalis(e, 11) ^ rotationHumalis(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((rotationHumalis(a, 2) ^ rotationHumalis(a, 13) ^ rotationHumalis(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
      h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + k) >>> 0;
    }
    let hex = '';
    for (const x of h) hex += x.toString(16).padStart(8, '0');
    return hex;
  }

  /** « identifiant unique » : un UUID v4, tiré par le générateur sûr du navigateur ou de Node. */
  function identifiantUniqueHumalis() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const o = crypto.getRandomValues(new Uint8Array(16));
    o[6] = (o[6] & 0x0f) | 0x40;
    o[8] = (o[8] & 0x3f) | 0x80;
    let x = '';
    for (const b of o) x += b.toString(16).padStart(2, '0');
    return x.slice(0, 8) + '-' + x.slice(8, 12) + '-' + x.slice(12, 16) + '-' + x.slice(16, 20) + '-' + x.slice(20);
  }

  /** « en base64 de t », « depuis base64 de t » : le texte en UTF-8. */
  function enBase64Humalis(texte) {
    let binaire = '';
    for (const octet of (texte instanceof Uint8Array ? texte : new TextEncoder().encode(String(texte ?? '')))) binaire += String.fromCharCode(octet);
    return btoa(binaire);
  }
  /** « en hexadecimal de t » : les octets UTF-8 du texte, chacun en deux chiffres minuscules (« Aé » → 41c3a9). */
  function enHexadecimalHumalis(texte) {
    let x = '';
    for (const octet of (texte instanceof Uint8Array ? texte : new TextEncoder().encode(String(texte ?? '')))) x += octet.toString(16).padStart(2, '0');
    return x;
  }
  function depuisBase64Humalis(texte) {
    let binaire = '';
    try {
      binaire = atob(String(texte ?? '').trim());
    } catch {
      throw new TypeError('« depuis base64 de » lit un texte en base64 ; ' + extraitHumalis(texte) + " n'en est pas un.");
    }
    const octets = new Uint8Array(binaire.length);
    for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
    return new TextDecoder().decode(octets);
  }

  /** « lire csv t » : la première ligne nomme les champs ; chaque ligne suivante est une fiche de textes. Le séparateur « ; » ou « , » se reconnaît. */
  function lireCsvHumalis(texte) {
    const source = String(texte ?? '').replace(/^﻿/, '');
    const premiere = source.split('\\n', 1)[0] ?? '';
    const separateur = premiere.split(';').length >= premiere.split(',').length ? ';' : ',';
    const lignes = [];
    let ligne = [];
    let cellule = '';
    let guillemets = false;
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (guillemets) {
        if (c === '"' && source[i + 1] === '"') { cellule += '"'; i++; }
        else if (c === '"') guillemets = false;
        else cellule += c;
      } else if (c === '"') guillemets = true;
      else if (c === separateur) { ligne.push(cellule); cellule = ''; }
      else if (c === '\\n' || c === '\\r') {
        if (c === '\\r' && source[i + 1] === '\\n') i++;
        ligne.push(cellule); cellule = '';
        if (ligne.length > 1 || ligne[0] !== '') lignes.push(ligne);
        ligne = [];
      } else cellule += c;
    }
    if (cellule !== '' || ligne.length) { ligne.push(cellule); lignes.push(ligne); }
    if (!lignes.length) return [];
    const resultat = [];
    const champs = Object.keys({});
    for (const c of lignes[0]) champs.push(String(c).trim());
    for (let r = 1; r < lignes.length; r++) {
      const fiche = {};
      for (let i = 0; i < champs.length; i++) Object.defineProperty(fiche, champs[i], { value: lignes[r][i] ?? '', enumerable: true, writable: true, configurable: true });
      resultat.push(fiche);
    }
    return resultat;
  }

  /** Une cellule CSV : une formule de tableur est neutralisée, un « ; », un guillemet ou une fin de ligne met des guillemets. */
  function celluleCsvHumalis(v) {
    const lu = v === null || v === undefined ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'vrai' : 'faux') : typeof v === 'object' ? JSON.stringify(v) : String(v);
    const sur = typeof v === 'string' && /^[=+\\-@\\t\\r]/.test(lu) && !/^[+-]?[0-9 \\t\\n\\r   ().,-]+$/.test(lu) ? "'" + lu : lu;
    return /[;"\\n\\r]/.test(sur) ? '"' + sur.replace(/"/g, '""') + '"' : sur;
  }

  // ─── Les matrices : une liste de lignes de nombres, toutes de même longueur ───
  /** La matrice lue, vérifiée : au moins une ligne, au moins un nombre, des lignes de même longueur. */
  function matriceLueHumalis(mot, valeur) {
    if (!Array.isArray(valeur) || valeur.length === 0) throw new TypeError('« ' + mot + ' » lit une matrice : une liste de lignes de nombres (matrice [[1, 2], [3, 4]]) ; ' + extraitHumalis(valeur) + " n'en est pas une.");
    const lignes = new Array(valeur.length);
    for (let i = 0; i < valeur.length; i++) {
      const ligne = valeur[i];
      if (!Array.isArray(ligne) || ligne.length === 0) throw new TypeError('« ' + mot + ' » lit une matrice : chaque ligne est une liste d\\'au moins un nombre ; la ligne ' + (i + 1) + ' est ' + extraitHumalis(ligne) + '.');
      const nombres = new Array(ligne.length);
      for (let j = 0; j < ligne.length; j++) nombres[j] = nombreLuHumalis(mot, ligne[j]);
      lignes[i] = nombres;
    }
    for (const ligne of lignes) {
      if (ligne.length !== lignes[0].length) {
        const longueurs = new Array(lignes.length);
        for (let i = 0; i < lignes.length; i++) longueurs[i] = lignes[i].length;
        throw new RangeError('« ' + mot + ' » : chaque ligne d\\'une matrice a autant de nombres ; ici ' + longueurs.join(', ') + '.');
      }
    }
    return lignes;
  }
  function tailleMatriceHumalis(m) {
    return m.length + ' × ' + m[0].length;
  }
  const puissancesDixHumalis = [1e0, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22];
  /** Un résultat calculé à virgule : 12 chiffres significatifs (nettoyage décimal à 14 chiffres puis moitié en s'éloignant de zéro) ; -0 devient 0. */
  function douzeChiffresHumalis(x) {
    if (!Number.isFinite(x) || x === 0) return x === 0 ? 0 : x;
    const ax = Math.abs(x);
    const exp10 = Math.floor(Math.log10(ax));
    const k = 11 - exp10;
    if (k >= -22 && k <= 22) {
      const p = puissancesDixHumalis[k >= 0 ? k : -k];
      const y = k >= 0 ? ax * p : ax / p;
      const frac = y - Math.floor(y);
      if (Math.abs(frac - 0.5) >= 6e-3 && y < 1e12 - 1) {
        const arr = Math.floor(y + 0.5);
        const rRapide = k >= 0 ? arr / p : arr * p;
        return rRapide === 0 ? 0 : (x < 0 ? -rRapide : rRapide);
      }
    }
    const t = ax.toExponential(13);
    const idxE = t.indexOf('e');
    const chiffres = (t[0] + t.slice(2, idxE)).split('');
    let exposant = Number(t.slice(idxE + 1));
    const monter = chiffres[12] >= '5';
    const garde = chiffres.slice(0, 12);
    if (monter) {
      let i = 11;
      while (i >= 0 && garde[i] === '9') { garde[i] = '0'; i--; }
      if (i >= 0) garde[i] = String(Number(garde[i]) + 1);
      else { garde.unshift('1'); garde.pop(); exposant++; }
    }
    const r = Number((x < 0 ? '-' : '') + garde[0] + '.' + garde.slice(1).join('') + 'e' + exposant);
    return r === 0 ? 0 : r;
  }
  /** Vrai si tous les nombres d'une matrice sont des entiers exacts. */
  function matriceEntiereHumalis(m) {
    for (let i = 0; i < m.length; i++) {
      const ligne = m[i];
      for (let j = 0; j < ligne.length; j++) if (!Number.isInteger(ligne[j])) return false;
    }
    return true;
  }
  /** Préserve un entier sûr exact (<= 2^53 - 1) sur entrées entières ; sinon arrondit à 12 chiffres significatifs. */
  function arrondiResultatMatriceHumalis(x, entiers) {
    if (!Number.isFinite(x) || x === 0) return x === 0 ? 0 : x;
    if (entiers && Number.isInteger(x) && Math.abs(x) <= 9007199254740991) return x;
    return douzeChiffresHumalis(x);
  }
  /** Un résultat calculé à virgule : 12 chiffres significatifs, et 0 pour ce qui n'est qu'une erreur d'arrondi (seuil local par ligne et colonne). */
  function arrondiMatriceHumalis(lignes) {
    const nbLignes = lignes.length;
    const nbColonnes = lignes[0].length;
    const maxLigne = new Array(nbLignes).fill(0);
    const maxColonne = new Array(nbColonnes).fill(0);
    for (let i = 0; i < nbLignes; i++) {
      const ligne = lignes[i];
      for (let j = 0; j < nbColonnes; j++) {
        const ax = Math.abs(ligne[j]);
        if (ax > maxLigne[i]) maxLigne[i] = ax;
        if (ax > maxColonne[j]) maxColonne[j] = ax;
      }
    }
    for (let i = 0; i < nbLignes; i++) {
      const ligne = lignes[i];
      const ml = maxLigne[i];
      for (let j = 0; j < nbColonnes; j++) {
        const ref = ml < maxColonne[j] ? ml : maxColonne[j];
        ligne[j] = Math.abs(ligne[j]) <= ref * 1e-13 ? 0 : douzeChiffresHumalis(ligne[j]);
      }
    }
    return lignes;
  }
  function matriceVideHumalis(lignes, colonnes) {
    const m = new Array(lignes);
    for (let i = 0; i < lignes; i++) m[i] = new Array(colonnes).fill(0);
    return m;
  }
  /** « matrice [[1, 2], [3, 4]] ». */
  function matriceHumalis(valeur) {
    return matriceLueHumalis('matrice', valeur);
  }
  /** Noyau WebAssembly optionnel pour les grandes matrices (chargé à la demande). */
  const matricesWasmHumalis = Object.create(null);
  function installerMatricesWasmHumalis(instance) {
    matricesWasmHumalis.instance = instance;
  }
  /** « a fois b » : le produit de deux matrices sur Float64Array plat (boucle i-k-j bloquée). */
  function produitMatricesHumalis(a, b) {
    const x = matriceLueHumalis('fois', a);
    const y = matriceLueHumalis('fois', b);
    const m = x.length;
    const k = x[0].length;
    if (k !== y.length) throw new RangeError('« a fois b » : la première matrice a ' + k + ' colonne' + (k > 1 ? 's' : '') + ', la seconde ' + y.length + ' ligne' + (y.length > 1 ? 's' : '') + ' ; il en faut autant.');
    const p = y[0].length;
    let entiers = true;
    const fa = new Float64Array(m * k);
    for (let i = 0; i < m; i++) {
      const lig = x[i];
      const off = i * k;
      for (let t = 0; t < k; t++) {
        const v = lig[t];
        if (entiers && !Number.isInteger(v)) entiers = false;
        fa[off + t] = v;
      }
    }
    const fb = new Float64Array(k * p);
    for (let t = 0; t < k; t++) {
      const lig = y[t];
      const off = t * p;
      for (let j = 0; j < p; j++) {
        const v = lig[j];
        if (entiers && !Number.isInteger(v)) entiers = false;
        fb[off + j] = v;
      }
    }
    const fc = new Float64Array(m * p);
    const inst = matricesWasmHumalis.instance;
    if (inst && inst.exports && typeof inst.exports.dgemm === 'function' && m * k * p >= 262144) {
      const mem = inst.exports.memory;
      const octets = (m * k + k * p + m * p) * 8;
      if (mem && mem.buffer.byteLength >= octets + 1024) {
        const base = 1024;
        const pA = base;
        const pB = pA + m * k * 8;
        const pC = pB + k * p * 8;
        new Float64Array(mem.buffer, pA, m * k).set(fa);
        new Float64Array(mem.buffer, pB, k * p).set(fb);
        inst.exports.dgemm(pA, pB, pC, m, k, p);
        fc.set(new Float64Array(mem.buffer, pC, m * p));
      } else {
        for (let i = 0; i < m; i++) {
          const offA = i * k;
          const offC = i * p;
          for (let t = 0; t < k; t++) {
            const aik = fa[offA + t];
            if (aik === 0) continue;
            const offB = t * p;
            for (let j = 0; j < p; j++) fc[offC + j] += aik * fb[offB + j];
          }
        }
      }
    } else if (m >= 64 && k >= 64 && p >= 64) {
      const B = 64;
      for (let ii = 0; ii < m; ii += B) {
        const iMax = ii + B < m ? ii + B : m;
        for (let kk = 0; kk < k; kk += B) {
          const kMax = kk + B < k ? kk + B : k;
          for (let jj = 0; jj < p; jj += B) {
            const jMax = jj + B < p ? jj + B : p;
            for (let i = ii; i < iMax; i++) {
              const offA = i * k;
              const offC = i * p;
              for (let t = kk; t < kMax; t++) {
                const aik = fa[offA + t];
                if (aik === 0) continue;
                const offB = t * p;
                for (let j = jj; j < jMax; j++) fc[offC + j] += aik * fb[offB + j];
              }
            }
          }
        }
      }
    } else {
      for (let i = 0; i < m; i++) {
        const offA = i * k;
        const offC = i * p;
        for (let t = 0; t < k; t++) {
          const aik = fa[offA + t];
          if (aik === 0) continue;
          const offB = t * p;
          for (let j = 0; j < p; j++) fc[offC + j] += aik * fb[offB + j];
        }
      }
    }
    const r = new Array(m);
    for (let i = 0; i < m; i++) {
      const lig = new Array(p);
      const offC = i * p;
      for (let j = 0; j < p; j++) lig[j] = arrondiResultatMatriceHumalis(fc[offC + j], entiers);
      r[i] = lig;
    }
    return r;
  }
  function ajoutMatricesHumalis(mot, a, b, signe) {
    const x = matriceLueHumalis(mot, a);
    const y = matriceLueHumalis(mot, b);
    if (x.length !== y.length || x[0].length !== y[0].length) throw new RangeError('« ' + mot + ' » réunit deux matrices de même taille ; ici ' + tailleMatriceHumalis(x) + ' et ' + tailleMatriceHumalis(y) + '.');
    const r = matriceVideHumalis(x.length, x[0].length);
    for (let i = 0; i < x.length; i++) for (let j = 0; j < x[0].length; j++) r[i][j] = x[i][j] + signe * y[i][j];
    return r;
  }
  /** « a + b ». */
  function additionMatricesHumalis(a, b) {
    return ajoutMatricesHumalis('+', a, b, 1);
  }
  /** « a - b ». */
  function soustractionMatricesHumalis(a, b) {
    return ajoutMatricesHumalis('-', a, b, -1);
  }
  /** « 2 * a ». */
  function echelleMatriceHumalis(k, a) {
    const n = nombreLuHumalis('*', k);
    const x = matriceLueHumalis('*', a);
    const r = matriceVideHumalis(x.length, x[0].length);
    for (let i = 0; i < x.length; i++) for (let j = 0; j < x[0].length; j++) r[i][j] = n * x[i][j];
    return r;
  }
  /** « transposee de a » : les lignes deviennent les colonnes. */
  function transposeeHumalis(a) {
    const x = matriceLueHumalis('transposee de', a);
    const r = matriceVideHumalis(x[0].length, x.length);
    for (let i = 0; i < x.length; i++) for (let j = 0; j < x[0].length; j++) r[j][i] = x[i][j];
    return r;
  }
  function matriceCarreeHumalis(mot, a) {
    const x = matriceLueHumalis(mot, a);
    if (x.length !== x[0].length) throw new RangeError('« ' + mot + ' » se calcule sur une matrice carrée ; celle-ci a ' + x.length + ' ligne' + (x.length > 1 ? 's' : '') + ' et ' + x[0].length + ' colonne' + (x[0].length > 1 ? 's' : '') + '.');
    return x;
  }
  /** Les deux produits peuvent dépasser la précision entière même si leur différence vaut un. */
  function mineurEntierHumalis(a, b, c, d) {
    return Number(BigInt(a) * BigInt(d) - BigInt(b) * BigInt(c));
  }
  /** « determinant de a » : Bareiss sur petits entiers (<= 12), LU avec pivotage partiel sur Float64Array plat sinon. */
  function determinantHumalis(a) {
    const m = matriceCarreeHumalis('determinant de', a);
    const entiers = matriceEntiereHumalis(m);
    const n = m.length;
    if (entiers && n === 2) {
      return arrondiResultatMatriceHumalis(mineurEntierHumalis(m[0][0], m[0][1], m[1][0], m[1][1]), true);
    }
    if (entiers && n <= 12) {
      let signe = 1;
      let precedent = 1;
      for (let k = 0; k < n - 1; k++) {
        if (m[k][k] === 0) {
          let r = k + 1;
          while (r < n && m[r][k] === 0) r++;
          if (r === n) return 0;
          const echange = m[k];
          m[k] = m[r];
          m[r] = echange;
          signe = -signe;
        }
        for (let i = k + 1; i < n; i++) {
          for (let j = k + 1; j < n; j++) m[i][j] = (m[i][j] * m[k][k] - m[i][k] * m[k][j]) / precedent;
        }
        precedent = m[k][k];
      }
      return arrondiResultatMatriceHumalis(signe * m[n - 1][n - 1], true);
    }
    const lu = new Float64Array(n * n);
    for (let i = 0; i < n; i++) {
      const lig = m[i];
      const off = i * n;
      for (let j = 0; j < n; j++) lu[off + j] = lig[j];
    }
    let signe = 1;
    for (let k = 0; k < n; k++) {
      let piv = k;
      let maxV = Math.abs(lu[k * n + k]);
      for (let i = k + 1; i < n; i++) {
        const av = Math.abs(lu[i * n + k]);
        if (av > maxV) { maxV = av; piv = i; }
      }
      if (maxV === 0) return 0;
      if (piv !== k) {
        const offK = k * n;
        const offP = piv * n;
        for (let j = k; j < n; j++) {
          const tmp = lu[offK + j]; lu[offK + j] = lu[offP + j]; lu[offP + j] = tmp;
        }
        signe = -signe;
      }
      const offK = k * n;
      const diag = lu[offK + k];
      for (let i = k + 1; i < n; i++) {
        const offI = i * n;
        const fac = lu[offI + k] / diag;
        if (fac === 0) continue;
        for (let j = k + 1; j < n; j++) lu[offI + j] -= fac * lu[offK + j];
      }
    }
    let det = signe;
    for (let i = 0; i < n; i++) det *= lu[i * n + i];
    return arrondiResultatMatriceHumalis(det, entiers);
  }
  /** « matrice inverse de a » : factorisation LU avec pivotage partiel sur Float64Array plat. */
  function inverseMatriceHumalis(a) {
    const x = matriceCarreeHumalis('matrice inverse de', a);
    const n = x.length;
    if (n === 2 && matriceEntiereHumalis(x)) {
      const det = mineurEntierHumalis(x[0][0], x[0][1], x[1][0], x[1][1]);
      if (det === 0) throw new RangeError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
      if (Number.isFinite(det)) {
        return [[douzeChiffresHumalis(x[1][1] / det), douzeChiffresHumalis(-x[0][1] / det)],
                [douzeChiffresHumalis(-x[1][0] / det), douzeChiffresHumalis(x[0][0] / det)]];
      }
    }
    const lu = new Float64Array(n * n);
    const echelleLigne = new Float64Array(n);
    let normeA = 0;
    for (let i = 0; i < n; i++) {
      const lig = x[i];
      const off = i * n;
      let maxLig = 0;
      for (let j = 0; j < n; j++) {
        const v = lig[j];
        lu[off + j] = v;
        const av = Math.abs(v);
        if (av > maxLig) maxLig = av;
      }
      echelleLigne[i] = maxLig;
      if (maxLig > normeA) normeA = maxLig;
    }
    if (normeA === 0) throw new RangeError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
    const piv = new Int32Array(n);
    for (let i = 0; i < n; i++) piv[i] = i;
    for (let k = 0; k < n; k++) {
      let maxR = k;
      let maxV = Math.abs(lu[k * n + k]);
      for (let i = k + 1; i < n; i++) {
        const av = Math.abs(lu[i * n + k]);
        if (av > maxV) { maxV = av; maxR = i; }
      }
      if (maxV === 0 || !Number.isFinite(maxV) || maxV <= echelleLigne[maxR] * 1e-15) {
        throw new RangeError("« matrice inverse de » : cette matrice n'a pas d'inverse (son déterminant est 0).");
      }
      if (maxR !== k) {
        const tp = piv[k]; piv[k] = piv[maxR]; piv[maxR] = tp;
        const te = echelleLigne[k]; echelleLigne[k] = echelleLigne[maxR]; echelleLigne[maxR] = te;
        const offK = k * n;
        const offP = maxR * n;
        for (let j = 0; j < n; j++) {
          const tmp = lu[offK + j]; lu[offK + j] = lu[offP + j]; lu[offP + j] = tmp;
        }
      }
      const offK = k * n;
      const diag = lu[offK + k];
      for (let i = k + 1; i < n; i++) {
        const offI = i * n;
        const fac = lu[offI + k] / diag;
        lu[offI + k] = fac;
        if (fac === 0) continue;
        for (let j = k + 1; j < n; j++) lu[offI + j] -= fac * lu[offK + j];
      }
    }
    const inv = new Float64Array(n * n);
    for (let i = 0; i < n; i++) inv[i * n + piv[i]] = 1;
    for (let i = 1; i < n; i++) {
      const offI = i * n;
      for (let k = 0; k < i; k++) {
        const lik = lu[offI + k];
        if (lik === 0) continue;
        const offK = k * n;
        for (let j = 0; j < n; j++) inv[offI + j] -= lik * inv[offK + j];
      }
    }
    for (let i = n - 1; i >= 0; i--) {
      const offI = i * n;
      const diag = lu[offI + i];
      for (let k = i + 1; k < n; k++) {
        const uik = lu[offI + k];
        if (uik === 0) continue;
        const offK = k * n;
        for (let j = 0; j < n; j++) inv[offI + j] -= uik * inv[offK + j];
      }
      const invDiag = 1 / diag;
      for (let j = 0; j < n; j++) inv[offI + j] *= invDiag;
    }
    const r = new Array(n);
    for (let i = 0; i < n; i++) {
      const lig = new Array(n);
      const offI = i * n;
      for (let j = 0; j < n; j++) lig[j] = inv[offI + j];
      r[i] = lig;
    }
    return arrondiMatriceHumalis(r);
  }
  /** « identite de 3 » : des 1 sur la diagonale, des 0 ailleurs. */
  function identiteHumalis(taille) {
    const n = nombreLuHumalis('identite de', taille);
    if (!Number.isInteger(n) || n < 1) throw new RangeError('« identite de » : la taille est un nombre entier, au moins 1 ; ' + n + " n'en est pas un.");
    const r = matriceVideHumalis(n, n);
    for (let i = 0; i < n; i++) r[i][i] = 1;
    return r;
  }
  /** « produit scalaire de u et v ». */
  function produitScalaireHumalis(u, v) {
    const x = collectionLueHumalis('produit scalaire de', u);
    const y = collectionLueHumalis('produit scalaire de … et', v);
    if (x.length !== y.length) throw new RangeError('« produit scalaire de … et … » : les deux listes ont autant de nombres ; ici ' + x.length + ' et ' + y.length + '.');
    let entiers = true;
    let somme = 0;
    for (let i = 0; i < x.length; i++) {
      const xi = nombreLuHumalis('produit scalaire de', x[i]);
      const yi = nombreLuHumalis('produit scalaire de', y[i]);
      if (entiers && (!Number.isInteger(xi) || !Number.isInteger(yi))) entiers = false;
      somme += xi * yi;
    }
    return arrondiResultatMatriceHumalis(somme, entiers);
  }
  /** « element 1, 2 de a » : la ligne 1, la colonne 2. */
  function elementMatriceHumalis(a, ligne, colonne) {
    const x = matriceLueHumalis('element … , … de', a);
    const i = nombreLuHumalis('element … , … de', ligne);
    const j = nombreLuHumalis('element … , … de', colonne);
    if (!Number.isInteger(i) || !Number.isInteger(j) || i < 1 || j < 1 || i > x.length || j > x[0].length) {
      throw new RangeError('« element ' + i + ', ' + j + ' de … » : la matrice a ' + x.length + ' ligne' + (x.length > 1 ? 's' : '') + ' et ' + x[0].length + ' colonne' + (x[0].length > 1 ? 's' : '') + ', à partir de 1.');
    }
    return x[i - 1][j - 1];
  }

  /** « en csv de l » : une ligne d'en-tête, puis une ligne par élément ; « ; » comme séparateur (le tableur en français l'ouvre tel quel). */
  function enCsvHumalis(liste) {
    const lignes = [];
    for (const e of collectionLueHumalis('en csv de', liste)) lignes.push(e !== null && typeof e === 'object' && !Array.isArray(e) ? e : { valeur: e });
    const champs = Object.keys({});
    for (const l of lignes) for (const c of Object.keys(l)) if (!champs.includes(c)) champs.push(c);
    const sortie = [];
    const entete = [];
    for (const c of champs) entete.push(celluleCsvHumalis(c));
    sortie.push(entete.join(';'));
    for (const l of lignes) {
      const cellules = [];
      for (const c of champs) cellules.push(celluleCsvHumalis(l[c]));
      sortie.push(cellules.join(';'));
    }
    return sortie.join('\\r\\n');
  }

  /** « la plus grande de » : le plus grand nombre, ou la fiche à la plus grande surface (taches de la vision). */
  function plusGrandeDeHumalis(liste) {
    if (!Array.isArray(liste) || liste.length === 0) throw new Error('« la plus grande de » : la liste est vide.');
    let meilleure = liste[0];
    // Une fonction nommée, et non une flèche : le serveur produit en TypeScript type ses paramètres.
    function score(x) { return typeof x === 'number' ? x : (x && typeof x === 'object' && typeof x.surface === 'number' ? x.surface : -Infinity); }
    let max = score(meilleure);
    for (let i = 1; i < liste.length; i++) {
      const s = score(liste[i]);
      if (s > max) { max = s; meilleure = liste[i]; }
    }
    return meilleure;
  }

  function egauxHumalis(a, b) {
    if (a === b) return true;
    if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a) || Array.isArray(b)) {
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (!egauxHumalis(a[i], b[i])) return false;
      return true;
    }
    if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
      if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b)) return false;
      const oa = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), ob = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
      if (oa.length !== ob.length) return false;
      for (let i = 0; i < oa.length; i++) if (oa[i] !== ob[i]) return false;
      return true;
    }
    if (typeof a.coefficient === 'bigint' && typeof a.echelle === 'number') {
      if (typeof b.coefficient !== 'bigint' || typeof b.echelle !== 'number') return false;
      const echelle = Math.max(a.echelle, b.echelle);
      return a.coefficient * 10n ** BigInt(echelle - a.echelle) === b.coefficient * 10n ** BigInt(echelle - b.echelle);
    }
    const pa = Object.getPrototypeOf(a), pb = Object.getPrototypeOf(b);
    if ((pa !== Object.prototype && pa !== null) || (pb !== Object.prototype && pb !== null)) return false;
    const ca = Object.keys(a), cb = Object.keys(b);
    if (ca.length !== cb.length) return false;
    for (const k of ca) if (!Object.prototype.hasOwnProperty.call(b, k) || !egauxHumalis(a[k], b[k])) return false;
    return true;
  }

`;

/** Les outils, puis les tâches et les canaux (ni le serveur ni le HTML de départ ne les lancent). */
export const GENERALISTE_JS = MATHS_EXACTES_JS + DECIMAUX_OCTETS_JS + GENERALISTE_BASE_JS + ALGEBRE_JS + STATISTIQUES_JS + FOURIER_JS + EDO_JS + PERSISTANCE_JS + TACHES_JS + XML_JS;
export { NOMS_MATHS_EXACTES };

/** L'arrondi du HTML initial doit être celui du programme généré. */
export function arrondirNombre(n: number, chiffres: number): number {
  return (OUTILS_EVALUES().arrondirNombreHumalis as (x: number, c: number) => number)(n, chiffres);
}

/** La même opération, calculée tout de suite (le serveur en mémoire de « humalis lancer ») : une erreur est levée. */
/** Les opérations sur le jour d'une date, dans le serveur en mémoire : en temps universel, comme le serveur produit. */
const JOURS_DU_SERVEUR = new Set<Generaliste['operation']>(['annee', 'mois', 'jourDuMois', 'jourDeLaSemaine']);
export const appliquerGeneralisteDuServeur = (operation: Generaliste['operation'], args: unknown[]): unknown =>
  appliquerGeneraliste(operation, JOURS_DU_SERVEUR.has(operation) && typeof args[0] === 'string' ? [args[0].slice(0, 10), ...args.slice(1)] : args);

export function appliquerGeneraliste(operation: Generaliste['operation'], args: unknown[]): unknown {
  return (OUTILS_EVALUES()[outilGeneraliste(operation)] as (...a: unknown[]) => unknown)(...args);
}

/**
 * La même opération, calculée à la compilation (le HTML de départ). `undefined` quand le script dira une erreur :
 * le HTML de départ n'en montre rien.
 */
export function evaluerGeneraliste(operation: Generaliste['operation'], args: unknown[]): unknown {
  // Un identifiant tiré au hasard ne s'écrit pas dans le HTML de départ : il change à chaque ouverture.
  if (operation === 'identifiantUnique' || estOperationVision(operation)) return undefined;
  if (estOperationPersistance(operation)) {
    if (operation === 'partiesSauvegardees' || operation === 'succesDebloques') return [];
    if (operation === 'partieExiste' || operation === 'succesEstDebloque') return false;
    return undefined;
  }
  const outils = OUTILS_EVALUES();
  try {
    return (outils[outilGeneraliste(operation)] as (...a: unknown[]) => unknown)(...args);
  } catch {
    return undefined;
  }
}

let outilsEvalues: Record<string, unknown> | undefined;

/** Les outils de GENERALISTE_JS, évalués une fois : le HTML de départ suit exactement les règles du script. */
function OUTILS_EVALUES(): Record<string, unknown> {
  outilsEvalues ??= new Function(`${GENERALISTE_JS}\nreturn { ${NOMS_GENERALISTE.join(', ')} };`)() as Record<string, unknown>;
  return outilsEvalues;
}

/** Les mêmes outils, en TypeScript, pour le serveur produit : écrits seulement s'ils servent. */
export function generalisteTs(cle = "humalis:application"): string {
  return `${(DECIMAUX_OCTETS_JS + GENERALISTE_BASE_JS.replace(JOUR_JS, () => JOUR_SERVEUR_JS) + ALGEBRE_JS + STATISTIQUES_JS + FOURIER_JS + EDO_JS + PERSISTANCE_JS
    .replace("'humalis:jeu:'", JSON.stringify(cle + ':jeu:'))
    .replaceAll(/^    (lire|ecrire|supprimer)\(cle(, texte)?\)/gm, (_, nom: string, texte: string | undefined) => `    ${nom}(cle: string${texte ? ', texte: string' : ''})`)
    .replace('filter(cle => cle && cle.startsWith(prefixePartiesHumalis))', 'filter((cle): cle is string => cle !== null && cle.startsWith(prefixePartiesHumalis))')
  ).replace(/^ {2}/gm, '')
    .replace(/^function /gm, 'export function ')
    .replace(/^export function (extraitHumalis|dictionnaireLuHumalis|trierClesHumalis|nombreLuHumalis|dateLueHumalis|jourLocalHumalis|motifLuHumalis|formatFuseauHumalis)\(/gm, 'function $1(')
    .replace(/^export function (estDecimalHumalis|ecritDecimalHumalis|decimalHumalis|alignerDecimauxHumalis|arrondirQuotientDecimalHumalis|afficherDecimalHumalis|octetsHumalis|parcoursHumalis)\(/m, 'function $1(')
    .replace(/function (\w+)\(([^)]*)\)/g, (_, nom: string, params: string) => `function ${nom}(${params.split(',').map((p) => p.trim()).filter(Boolean).map((p) => (p.startsWith('...') ? `${p}: any[]` : `${p}?: any`)).join(', ')}): any`)}${MATHS_EXACTES_TS}${XML_TS}`;
}
