/** « quand une erreur arrive » : ce que les cibles partagent (qui envoie quoi, l'écriture des valeurs, le masquage). */
import type { CaptureRI, ChampErreurRI, FormesRI, JetonRI, RequeteCaptureRI, ValeurCaptureRI } from '../ri/types.js';

export type RequeteCapture = RequeteCaptureRI;

/**
 * Une requête qui porte un secret, ou dont l'adresse est dans le .env, ne part jamais d'une application : l'application
 * envoie son rapport à son serveur Humalis (« POST /humalis/erreurs »), qui ajoute la clé et refait la requête.
 */
export const estRelayee = (r: RequeteCapture): boolean => r.adresseEnvironnement !== undefined || r.jeton?.genre === 'secret';

/** Le chemin du relais des rapports d'erreur, sur le serveur Humalis. */
export const CHEMIN_RELAIS_ERREURS = '/humalis/erreurs';

/** Une requête envoyée directement par l'application : son adresse complète et ses en-têtes (un jeton public). */
export interface EnvoiDirect {
  adresse: string;
  entetes: Record<string, string>;
  champs: RequeteCapture['champs'];
}

/** Ce que l'application envoie elle-même, et si elle envoie aussi son rapport au relais de son serveur (avec quels champs de l'erreur). */
export interface CaptureClient {
  calculs: CaptureRI['calculs'];
  directs: EnvoiDirect[];
  relais: boolean;
  champsRelais: ChampErreurRI[];
}

/** Le jeton public d'une requête directe : dans l'adresse, dans un en-tête, ou en « Authorization: Bearer ». */
export function placerJeton(adresse: string, jeton: JetonRI | undefined): { adresse: string; entetes: Record<string, string> } {
  if (!jeton) return { adresse, entetes: {} };
  if (jeton.place.genre === 'parametre') {
    const url = new URL(adresse);
    url.searchParams.set(jeton.place.nom, jeton.valeur);
    return { adresse: url.toString(), entetes: {} };
  }
  if (jeton.place.genre === 'entete') return { adresse, entetes: { [jeton.place.nom]: jeton.valeur } };
  return { adresse, entetes: { Authorization: `Bearer ${jeton.valeur}` } };
}

/** Chaque valeur contenue dans une valeur, elle comprise. */
function parcourirValeur(v: ValeurCaptureRI, voir: (v: ValeurCaptureRI) => void): void {
  voir(v);
  if (v.genre === 'acces') parcourirValeur(v.objet, voir);
  else if (v.genre === 'fiche') for (const c of v.champs) parcourirValeur(c.valeur, voir);
  else if (v.genre === 'liste') for (const e of v.elements) parcourirValeur(e, voir);
  else if (v.genre === 'inverse') parcourirValeur(v.liste, voir);
  else if (v.genre === 'transformer') {
    parcourirValeur(v.liste, voir);
    parcourirValeur(v.corps, voir);
  }
}

/** La capture réduite à ces requêtes et aux calculs qu'elles lisent, de proche en proche. */
export function capturePour(capture: CaptureRI, garder: (r: RequeteCapture) => boolean): CaptureRI {
  const requetes = capture.requetes.filter(garder);
  const lus = new Set<string>();
  const noter = (v: ValeurCaptureRI) => parcourirValeur(v, (x) => { if (x.genre === 'local') lus.add(x.code); });
  for (const r of requetes) for (const c of r.champs) noter(c.valeur);
  // Un calcul ne lit que ceux d'avant : une seule passe, du dernier au premier.
  const calculs = [...capture.calculs].reverse().filter((c) => {
    if (!lus.has(c.code)) return false;
    noter(c.valeur);
    return true;
  }).reverse();
  return { calculs, requetes };
}

/** Les champs de l'erreur que cette capture lit. */
function champsLus(capture: CaptureRI): Set<ChampErreurRI> {
  const lus = new Set<ChampErreurRI>();
  const noter = (v: ValeurCaptureRI) => parcourirValeur(v, (x) => { if (x.genre === 'erreur') lus.add(x.champ); });
  for (const c of capture.calculs) noter(c.valeur);
  for (const r of capture.requetes) for (const c of r.champs) noter(c.valeur);
  return lus;
}

/** Ce que le relais reçoit toujours ; le reste ne part que si une requête relayée le lit. */
const CHAMPS_RELAIS: ChampErreurRI[] = ['message', 'pile', 'ligne', 'page', 'version'];
const CHAMPS_RELAIS_EN_PLUS: ChampErreurRI[] = ['type', 'date', 'plateforme', 'appels'];

export function captureClient(formes: FormesRI | undefined): CaptureClient {
  const capture = formes?.erreurArrive?.capture ?? { calculs: [], requetes: [] };
  const directe = capturePour(capture, (r) => !estRelayee(r));
  const relayee = capturePour(capture, estRelayee);
  const lus = champsLus(relayee);
  return {
    calculs: directe.calculs,
    directs: directe.requetes.map((r) => ({ ...placerJeton(r.adresse, r.jeton), champs: r.champs })),
    relais: relayee.requetes.length > 0,
    champsRelais: relayee.requetes.length > 0 ? [...CHAMPS_RELAIS, ...CHAMPS_RELAIS_EN_PLUS.filter((c) => lus.has(c))] : [],
  };
}

/** Un envoi tel qu'une cible l'écrit : `adresse` est déjà une expression du langage de la cible, `corps` est une fiche. */
export interface EnvoiCible {
  adresse: string;
  entetes: [string, string][];
  corps: ValeurCaptureRI;
  /** Vers le serveur Humalis : le rapport tient dans ses 16 ko. */
  auRelais: boolean;
}

/**
 * Les envois d'une application : les requêtes directes (adresse écrite avec `litteral`), puis, s'il le faut, le rapport
 * au relais de son serveur (`relais` : l'expression de l'adresse du serveur, dans le langage de la cible). Le relais ne
 * reçoit que les champs de l'erreur, jamais une adresse, un en-tête ni la forme du corps.
 */
export function envoisCible(capture: CaptureClient, litteral: (texte: string) => string, relais: string): EnvoiCible[] {
  return [
    ...capture.directs.map((d) => ({ adresse: litteral(d.adresse), entetes: Object.entries(d.entetes), corps: { genre: 'fiche' as const, champs: d.champs }, auRelais: false })),
    ...(capture.relais ? [{ adresse: relais, entetes: [], corps: { genre: 'fiche' as const, champs: capture.champsRelais.map((champ) => ({ nom: champ, valeur: { genre: 'erreur' as const, champ } })) }, auRelais: true }] : []),
  ];
}

/** Comment une cible écrit chaque sorte de valeur ; les valeurs contenues lui arrivent déjà écrites. */
export interface EcritureCapture {
  erreur(champ: ChampErreurRI): string;
  fixe(valeur: string | number | boolean): string;
  identifiant: string;
  maintenant: string;
  acces(objet: string, champ: string): string;
  fiche(champs: [nom: string, valeur: string][]): string;
  liste(elements: string[]): string;
  transformer(liste: string, element: string, corps: string): string;
  inverse(liste: string): string;
}

export function ecrireValeur(v: ValeurCaptureRI, e: EcritureCapture): string {
  switch (v.genre) {
    case 'erreur': return e.erreur(v.champ);
    case 'fixe': return e.fixe(v.valeur);
    // Seul un serveur en a : ses champs y sont des textes.
    case 'texte': return `(${v.parties.map((p) => ('texte' in p ? e.fixe(p.texte) : e.erreur(p.champ))).join(' + ')})`;
    case 'identifiant': return e.identifiant;
    case 'maintenant': return e.maintenant;
    case 'local': return v.code;
    case 'acces': return e.acces(ecrireValeur(v.objet, e), v.champ);
    case 'fiche': return e.fiche(v.champs.map((c) => [c.nom, ecrireValeur(c.valeur, e)]));
    case 'liste': return e.liste(v.elements.map((x) => ecrireValeur(x, e)));
    case 'transformer': return e.transformer(ecrireValeur(v.liste, e), v.element, ecrireValeur(v.corps, e));
    case 'inverse': return e.inverse(ecrireValeur(v.liste, e));
  }
}

/** Les limites d'un rapport, les mêmes dans l'application qui l'écrit et dans le relais qui le vérifie. */
export const LIMITES_RAPPORT = { texte: 4000, type: 100, fichier: 300, fonction: 200, appels: 100, relais: 15_000 } as const;

/**
 * Ce qui est masqué dans chaque texte d'un rapport : [motif, remplacement, sans tenir compte de la casse]. Des motifs que
 * JavaScript, Swift, Kotlin et C# lisent de la même façon. Le dernier : le nom du dossier personnel (« /Users/… »,
 * « /home/… », « C:\Users\… »), pas une page « /home/… » d'un site.
 */
export const MASQUES: readonly (readonly [motif: string, remplacement: string, casse?: 'ignorer'])[] = [
  // Adresses avec identifiants (https://user:pass@hote, postgres://u:p@db:5432, https://jeton@github.com)
  [String.raw`(\b[a-z][a-z0-9+.-]{1,15}://)[^/?#\s@\x22\x27]+@`, '$1[masqué]@', 'ignorer'],
  // Jetons JWT (trois segments base64url)
  [String.raw`\beyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*`, '[masqué]'],
  // En-têtes ou champs Cookie / Set-Cookie
  [String.raw`\b((?:set-)?cookie[\x22\x27]?\s*[:=]\s*[\x22\x27]?)[^\r\n\x22\x27}]+`, '$1[masqué]', 'ignorer'],
  // Authorization (avec ou sans schéma Bearer/Basic/Digest/Token, texte ou JSON) et Bearer isolé
  [String.raw`\b(authorization[\x22\x27]?\s*[:=]\s*[\x22\x27]?(?:(?:bearer|basic|digest|token)\s+)?)[^\s,;\x22\x27}&]+`, '$1[masqué]', 'ignorer'],
  [String.raw`\b(bearer\s+)[A-Za-z0-9._~+/=-]{6,}`, '$1[masqué]', 'ignorer'],
  // Clés secrètes (texte, JSON 'password':'x' / "password":"x", et URL-encodées password%3Dx%26...)
  [String.raw`((?:password|passwd|mot[-_ ]?de[-_ ]?passe|secret|token|jeton|api[-_]?key|cle[-_]?api)(?:[\x22\x27]{0,2}\s*[:=]\s*[\x22\x27]?|%3[ad]))(?:%(?!26)[0-9a-f]{2}|[^&\s,;\x22\x27}%)])+`, '$1[masqué]', 'ignorer'],
  // Paramètres d'adresse non encodés (?a=b&c=d) et encodés (%3Fa%3Db%26...) — classes disjointes de ? et &
  [String.raw`([?&][^=?&#\s\x22\x27)]+)=([^&#\s\x22\x27)]+)`, '$1=[masqué]'],
  [String.raw`((?:%3f|%26)[a-z0-9_.-]+%3d)(?:%(?!26)[0-9a-f]{2}|[^&#\s\x22\x27)%])+`, '$1[masqué]', 'ignorer'],
  // Dossiers personnels macOS (/Users/…), Windows (C:\Users\…, c:\users\…), Linux (/home/…, file://localhost/home/…)
  [String.raw`((?:^|file://(?:localhost)?|[^\w.-])/(?:(?:var|usr|export)/)?home/|[\\/][Uu][Ss][Ee][Rr][Ss][\\/]{1,2})(?:[^\\/\r\n:\x22\x27)]{1,64}(?=[\\/\x22\x27])|[^\\/\s:\x22\x27),;]+)`, '$1[masqué]'],
];

const q = (valeur: string) => JSON.stringify(valeur);

/** L'écriture en JavaScript (pages, Electron) et en TypeScript (serveur : `types`). */
export const ecritureJs = (types: boolean): EcritureCapture => ({
  erreur: (champ) => `erreur.${champ}`,
  fixe: (valeur) => JSON.stringify(valeur),
  identifiant: types ? 'crypto.randomUUID()' : 'identifiantUnique()',
  maintenant: 'new Date().toISOString()',
  acces: (objet, champ) => `${objet}[${q(champ)}]`,
  // Entre crochets, « __proto__ » est un champ comme un autre.
  fiche: (champs) => (champs.length ? `{ ${champs.map(([nom, valeur]) => `${nom === '__proto__' ? '["__proto__"]' : q(nom)}: ${valeur}`).join(', ')} }` : '{}'),
  liste: (elements) => (elements.length ? `[${elements.join(', ')}]` : types ? '([] as unknown[])' : '[]'),
  transformer: (liste, element, corps) => `${liste}.map((${element}) => (${corps}))`,
  inverse: (liste) => `[...${liste}].reverse()`,
});

/** Les lignes « const calculPile = … », dans l'ordre du bloc. */
export const calculsJs = (calculs: CaptureRI['calculs'], retrait: string, types = false): string =>
  calculs.map((c) => `${retrait}const ${c.code} = ${ecrireValeur(c.valeur, ecritureJs(types))};\n`).join('');

/** « nettoyer » : le masquage de chaque texte d'un rapport, en JavaScript ou en TypeScript. */
export const codeNettoyerJs = (types: boolean): string => `/** Masque les secrets, les paramètres d'adresse et le nom du dossier personnel. */
function nettoyer(valeur${types ? ': unknown' : ''})${types ? ': string' : ''} {
  const brut = String(valeur ?? '').replace(/[\\u0000-\\u0008\\u000b\\u000c\\u000e-\\u001f\\u007f\\u202a-\\u202e\\u2066-\\u2069]/g, '');
  const coupe = brut.slice(0, ${LIMITES_RAPPORT.texte}).replace(/\\p{Surrogate}/gu, '\\uFFFD');
  return coupe
${MASQUES.map(([motif, remplacement, casse]) => `    .replace(/${motif.replace(/\//g, '\\/')}/g${casse ? 'i' : ''}, '${remplacement}')`).join('\n')};
}
`;

/**
 * « appelsDe » : la pile en liste, le plus récent d'abord. Lit les piles de V8 (Chrome, Node, Electron), de Firefox et de
 * Safari, déjà rendues à leurs lignes Humalis. `fichierDe` et `duProjet` sont propres à chaque cible.
 */
export const codeAppelsJs = (types: boolean): string => {
  const t = (type: string) => (types ? type : '');
  return `${t(`type Appel = { fichier: string; fonction: string; ligne: number; du_projet: boolean };
`)}/** Le nom de l'erreur (« TypeError »), ou « Erreur » s'il n'est pas connu. */
function typeDe(inconnue${t(': unknown')})${t(': string')} {
  const nom = ${types ? '(inconnue as { name?: unknown } | null | undefined)?.name' : 'inconnue?.name'};
  return (typeof nom === 'string' && nettoyer(nom).slice(0, ${LIMITES_RAPPORT.type})) || 'Erreur';
}

/** La pile sans le message que V8 écrit en tête : un message qui imite une pile n'ajoute aucun appel. */
function sansMessage(message${t(': unknown')}, pile${t(': unknown')})${t(': string')} {
  if (typeof pile !== 'string') return '';
  const texte = pile.slice(0, 200_000);
  const debut = typeof message === 'string' && message && /^\\s+at /m.test(texte) ? texte.indexOf(message) : -1;
  return texte.slice(debut < 0 ? 0 : debut + String(message).length).slice(0, 100_000);
}

/** La pile en liste, le plus récent d'abord ; vide si elle n'est pas lisible. */
function appelsDe(pile${t(': string')})${t(': Appel[]')} {
  const appels${t(': Appel[]')} = [];
  const v8 = /^\\s*at /m.test(pile);
  for (const brute of pile.split('\\n')) {
    if (appels.length >= ${LIMITES_RAPPORT.appels}) break;
    const ligne = brute.trim().slice(0, 2000);
    // V8 : « at fonction (lieu) », ou « at lieu » seul, dont le dossier peut avoir ses propres parenthèses.
    const coupe = !v8 ? ligne.indexOf('@') : ligne.endsWith(')') ? ligne.indexOf(' (') : -1;
    if (v8 ? !ligne.startsWith('at ') : coupe < 0) continue;
    const fonction = coupe < 0 ? '' : ligne.slice(v8 ? 3 : 0, coupe).replace(/^async /, '');
    const lieu = ligne.slice(coupe < 0 ? 3 : coupe + (v8 ? 2 : 1)).replace(/\\)$/, '').replace(/^async |^eval at .*, /, '');
    const humalis = /^ligne (\\d+) de (.+\\.humalis)$/.exec(lieu);
    const place = humalis ? null : /^(.+?):(\\d+)(?::\\d+)?$/.exec(lieu);
    if (!humalis && !place) continue;
    const numeroLigne = Number(humalis ? humalis[1] : place${types ? '!' : ''}[2]);
    appels.push({
      fichier: nettoyer(humalis ? humalis[2] : fichierDe(place${types ? '!' : ''}[1]${types ? '!' : ''})).slice(0, ${LIMITES_RAPPORT.fichier}),
      fonction: nettoyer(fonction).slice(0, ${LIMITES_RAPPORT.fonction}),
      ligne: Number.isInteger(numeroLigne) && numeroLigne >= 0 && numeroLigne <= 10_000_000 ? numeroLigne : 0,
      du_projet: humalis !== null${types ? '' : ' || duProjet(place[1])'},
    });
  }
  return appels;
}
`;
};

/** Node et Electron : le chemin depuis « node_modules » ou depuis le dossier du programme, sans « file:// » ni paramètres. */
export const codeFichierNodeJs = (types: boolean): string => `/** Un fichier de la pile, sans « file:// » : depuis node_modules, ou depuis le dossier du programme. */
function fichierDe(adresse${types ? ': string' : ''})${types ? ': string' : ''} {
  const chemin = adresse.replace(/^file:\\/\\//, '').split(/[?#]/, 1)[0]${types ? '!' : ''};
  const paquet = chemin.lastIndexOf('node_modules/');
  if (paquet >= 0) return chemin.slice(paquet);
  const dossier = process.cwd().replace(/\\/?$/, '/');
  return dossier !== '/' && chemin.startsWith(dossier) ? chemin.slice(dossier.length) : chemin;
}
`;

/** Les fonctions dont une application a besoin, écrites seulement si elles servent. */
function outilsJs(envois: string, capture: CaptureClient): string {
  return `${envois.includes('identifiantUnique()') ? `/** Un UUID v4 ; « crypto.randomUUID » n'existe pas sur une page sans HTTPS. */
function identifiantUnique() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const o = crypto.getRandomValues(new Uint8Array(16));
  o[6] = (o[6] & 0x0f) | 0x40;
  o[8] = (o[8] & 0x3f) | 0x80;
  const h = Array.from(o, (x) => x.toString(16).padStart(2, '0')).join('');
  return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-');
}

` : ''}${capture.relais ? `/** Le rapport au serveur tient dans ses 16 ko : les appels les plus anciens partent d'abord, puis la fin des textes. */
function borner(rapport) {
  const r = { ...rapport, ...(rapport.appels ? { appels: [...rapport.appels] } : {}) };
  let texte = JSON.stringify(r);
  while (new TextEncoder().encode(texte).length > ${LIMITES_RAPPORT.relais}) {
    if (r.appels?.length) r.appels.pop();
    else {
      const long = r.pile.length >= r.message.length ? 'pile' : 'message';
      if (r[long].length < 100) break;
      r[long] = r[long].slice(0, r[long].length >> 1).replace(/\\p{Surrogate}/gu, '\\uFFFD');
    }
    texte = JSON.stringify(r);
  }
  return texte;
}

` : ''}`;
}

/** Les envois d'une application, en JavaScript : les calculs, puis un « fetch » borné par requête. */
function envoisJs(capture: CaptureClient, serveur: string, navigateur: boolean): string {
  return calculsJs(capture.calculs, '    ') + envoisCible(capture, q, `${serveur} + ${q(CHEMIN_RELAIS_ERREURS)}`).map((r) => {
    const corps = ecrireValeur(r.corps, ecritureJs(false));
    // Au relais, une page écrit en texte brut : le navigateur l'envoie sans requête préalable, même vers une autre origine.
    const type = navigateur && r.auRelais ? "'text/plain'" : "'application/json'";
    return `    try {
      await fetch(${r.adresse}, { method: 'POST', ${navigateur ? "credentials: 'omit', " : ''}headers: { 'content-type': ${type}${r.entetes.map(([n, v]) => `, ${q(n)}: ${q(v)}`).join('')} }, body: ${r.auRelais ? `borner(${corps})` : `JSON.stringify(${corps})`}, signal: AbortSignal.timeout(3000) });
    } catch { /* L'échec d'envoi ne devient pas une nouvelle erreur. */ }`;
  }).join('\n');
}

/**
 * La file des envois : une panne en entraîne souvent une autre, et celle qui arrive pendant un envoi attend son tour au lieu de se
 * perdre. Un seul envoi à la fois, vingt en attente au plus ; ce qui échoue ici ne devient jamais une nouvelle erreur.
 */
export const FILE_ENVOIS_MAX = 20;
export const codeFileJs = (typescript: boolean): string => `/** Un seul envoi à la fois ; une erreur qui arrive pendant ce temps attend son tour (${FILE_ENVOIS_MAX} au plus). */
let derniere${typescript ? ': Promise<void>' : ''} = Promise.resolve();
let enAttente = 0;
function aSonTour(envoi${typescript ? ': () => Promise<void>' : ''})${typescript ? ': Promise<void>' : ''} {
  enAttente += 1;
  derniere = derniere.then(envoi).catch(() => { /* Un échec d'envoi ne devient pas une nouvelle erreur. */ }).finally(() => { enAttente -= 1; });
  return derniere;
}
`;

/**
 * Petit module autonome, chargé avant les pages du web (moteur Humalis) ou du site statique. `serveur` : l'expression
 * JavaScript de l'adresse du serveur Humalis (le relais des rapports qui portent un secret). `plateforme` : « bureau »
 * dans une fenêtre d'Electron.
 */
export function codeCaptureNavigateur(capture: CaptureClient, version = '1.0.0', serveur = "''", plateforme: 'web' | 'bureau' = 'web'): string {
  const envois = envoisJs(capture, serveur, true);
  return `// Produit par Humalis : capture des erreurs du navigateur.
const passages = new Map();
${codeFileJs(false)}${codeNettoyerJs(false)}
/** Un script de la pile : son chemin sur ce site, ou son adresse ailleurs ; jamais ses paramètres. */
function fichierDe(adresse) {
  try {
    const url = new URL(adresse);
    if (url.protocol === 'data:' || url.protocol === 'blob:') return url.protocol;
    return (url.host === location.host ? '' : url.protocol + '//' + url.host) + url.pathname;
  } catch { return adresse.split(/[?#]/, 1)[0]; }
}

/** Sans table des lignes Humalis, le code des pages est celui du projet ; celui du dossier « humalis » ne l'est pas. */
function duProjet(adresse) {
  if (window.humalisLignes) return false;
  try { return new URL(adresse).host === location.host && !new URL(adresse).pathname.includes('/humalis/'); } catch { return false; }
}

${codeAppelsJs(false)}
${outilsJs(envois, capture)}async function rapporter(inconnue) {
  const date = new Date().toISOString();
  // La pile rendue à ses lignes Humalis (« ligne 9 de boutique.humalis ») quand le site en a la table (un seul appel, borné).
  let pile = typeof inconnue?.stack === 'string' ? inconnue.stack.split('\\n', 150).map((l) => l.slice(0, 2000)).join('\\n') : '';
  let ligne = '';
  if (window.humalisLignes && pile) {
    try {
      ({ pile, ligne } = await window.humalisLignes.traduire(pile));
    } catch { /* La pile reste celle du navigateur. */ }
  }
  const suite = sansMessage(inconnue?.message, pile);
  const erreur = { message: nettoyer(inconnue?.message ?? 'Erreur inconnue'), type: typeDe(inconnue), pile: nettoyer(pile), appels: appelsDe(suite), ligne: nettoyer(ligne), page: nettoyer(location.pathname), version: ${q(version)}, date, plateforme: ${q(plateforme)} };
  const cle = erreur.message + '|' + erreur.pile.split('\\n')[1];
  const maintenant = Date.now();
  const dates = (passages.get(cle) ?? []).filter((date) => maintenant - date < 60000);
  if (dates.length >= 3 || enAttente >= ${FILE_ENVOIS_MAX}) return;
  dates.push(maintenant);
  passages.set(cle, dates);
  if (passages.size > 500) for (const [nom, anciennes] of passages) if (anciennes.every((date) => maintenant - date >= 60000)) passages.delete(nom);
  await aSonTour(async () => {
${envois}
  });
}
/** Une erreur dont le navigateur ne donne que la position : elle garde la sienne, pas celle de ce script. */
function sansObjet(message, source, ligne, colonne) {
  const erreur = new Error(String(message));
  erreur.stack = source ? String(message) + '\\n    at ' + source + ':' + ligne + ':' + colonne : '';
  return erreur;
}
const ancienOnError = window.onerror;
window.onerror = function (message, source, ligne, colonne, erreur) {
  // « ResizeObserver loop … » : le navigateur dit qu'il finira une mise en place à l'image suivante. Rien n'est cassé.
  if (erreur instanceof Error || !/^ResizeObserver loop /.test(String(message))) void rapporter(erreur instanceof Error ? erreur : sansObjet(message, source, ligne, colonne));
  return typeof ancienOnError === 'function' ? ancienOnError.call(this, message, source, ligne, colonne, erreur) : false;
};
window.addEventListener('unhandledrejection', (evenement) => { void rapporter(evenement.reason); });
`;
}

/** Le processus principal Electron garde sa propre capture, distincte des fenêtres. */
export function codeCaptureNode(capture: CaptureClient, version = '1.0.0', serveur = "''"): string {
  const envois = envoisJs(capture, serveur, false);
  return `// @ts-nocheck
// Produit par Humalis : capture du processus principal Electron.
const passages = new Map();
${codeFileJs(false)}${codeNettoyerJs(false)}
${codeFichierNodeJs(false)}
/** Le code du projet se reconnaît à son fichier Humalis ; celui de la fenêtre principale est écrit par Humalis. */
const duProjet = () => false;

${codeAppelsJs(false)}
${outilsJs(envois, capture)}export async function rapporterErreur(inconnue, page = '') {
  const erreur = { message: nettoyer(inconnue?.message ?? 'Erreur inconnue'), type: typeDe(inconnue), pile: nettoyer(inconnue?.stack), appels: appelsDe(sansMessage(inconnue?.message, inconnue?.stack)), ligne: '', page: nettoyer(page), version: ${q(version)}, date: new Date().toISOString(), plateforme: 'bureau' };
  const cle = erreur.message + '|' + erreur.pile.split('\\n')[1];
  const maintenant = Date.now();
  const dates = (passages.get(cle) ?? []).filter((date) => maintenant - date < 60000);
  if (dates.length >= 3 || enAttente >= ${FILE_ENVOIS_MAX}) return;
  dates.push(maintenant); passages.set(cle, dates);
  if (passages.size > 500) {
    for (const [nom, anciennes] of passages) if (anciennes.every((d) => maintenant - d >= 60000)) passages.delete(nom);
    if (passages.size > 500) { const plusAncienne = passages.keys().next().value; if (plusAncienne !== undefined) passages.delete(plusAncienne); }
  }
  await aSonTour(async () => {
${envois}
  });
}
process.on('uncaughtException', (erreur) => { void rapporterErreur(erreur).finally(() => { process.exitCode = 1; }); });
process.on('unhandledRejection', (erreur) => { void rapporterErreur(erreur); });
`;
}
