/** Capture des erreurs du serveur produit : aucune donnée de requête ou de formulaire ne sort. */
import type { CaptureRI, ChampErreurRI, JetonRI, RequeteCaptureRI, ServeurRI } from '../../ri/types.js';
import { LIMITES_RAPPORT, calculsJs, codeAppelsJs, codeFichierNodeJs, codeNettoyerJs, ecrireValeur, ecritureJs } from '../capture-erreurs.js';

const q = (valeur: string) => JSON.stringify(valeur);

/** Une requête de rapport : son adresse (écrite, ou lue dans le .env) et sa clé (publique, ou lue dans le .env). */
interface EnvoiRapport {
  adresse: string;
  adresseEnvironnement?: string;
  jeton?: JetonRI;
}

/** Les variables du .env qu'une capture lit : les adresses, puis les clés secrètes. */
export function variablesCapture(envois: EnvoiRapport[]): string[] {
  return [...new Set(envois.flatMap((e) => [...(e.adresseEnvironnement ? [e.adresseEnvironnement] : []), ...(e.jeton?.genre === 'secret' ? [e.jeton.valeur] : [])]))];
}

const configuration = (e: EnvoiRapport): string =>
  `{ adresse: ${q(e.adresse)}${e.adresseEnvironnement ? `, adresseEnvironnement: ${q(e.adresseEnvironnement)}` : ''}${e.jeton ? `, jeton: ${JSON.stringify(e.jeton)}` : ''} }`;

/** L'envoi d'un rapport, partagé par la capture du serveur et le relais des applications. `dejaDites` : les variables que l'autre annonce déjà au démarrage. */
function codeEnvoi(envois: EnvoiRapport[], dejaDites: string[] = []): string {
  const variables = variablesCapture(envois).filter((nom) => !dejaDites.includes(nom));
  const adresses = [...new Set(envois.flatMap((e) => (e.adresseEnvironnement ? [e.adresseEnvironnement] : [])))].filter((nom) => !dejaDites.includes(nom));
  return `type Jeton = { genre: 'public' | 'secret'; valeur: string; place: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string } };
type Envoi = { adresse: string; adresseEnvironnement?: string; jeton?: Jeton };

${codeNettoyerJs(true)}
/** Une valeur du .env ; vide ou absente, rien n'est inventé à sa place. */
const reglage = (nom: string): string | undefined => process.env[nom]?.trim() || undefined;

/** L'adresse d'un rapport, en HTTPS seulement et sans identifiants intégrés. */
function adresseSure(texte: string | undefined): URL | undefined {
  if (!texte || !/^https:\\/\\/[^\\s/?#]+/i.test(texte)) return undefined;
  try {
    const url = new URL(texte);
    if (url.username || url.password) return undefined;
    return url;
  } catch { return undefined; }
}

${variables.length > 0 ? `// Au démarrage : sans son adresse (en HTTPS) ou sa clé, un rapport ne part pas. On le dit une fois, sans arrêter le serveur.
for (const nom of ${JSON.stringify(variables)}) {
  if (!reglage(nom)) console.warn('« quand une erreur arrive » : ' + nom + " n'est pas réglé dans le .env ; les rapports qui en ont besoin ne partent pas.");
}
` : ''}${adresses.length > 0 ? `for (const nom of ${JSON.stringify(adresses)}) {
  if (reglage(nom) && !adresseSure(reglage(nom))) console.warn('« quand une erreur arrive » : ' + nom + " n'est pas une adresse HTTPS complète (https://…) ; les rapports qui en ont besoin ne partent pas.");
}
` : ''}
/** Envoie un rapport ; un échec (adresse absente, réseau, délai) ne déclenche jamais une nouvelle capture. */
async function envoyer(envoi: Envoi, corps: Record<string, unknown>): Promise<void> {
  const url = adresseSure(envoi.adresseEnvironnement ? reglage(envoi.adresseEnvironnement) : envoi.adresse);
  if (!url) return;
  const entetes: Record<string, string> = { 'content-type': 'application/json' };
  if (envoi.jeton) {
    const cle = envoi.jeton.genre === 'secret' ? reglage(envoi.jeton.valeur) : envoi.jeton.valeur;
    if (!cle) return;
    if (envoi.jeton.place.genre === 'parametre') url.searchParams.set(envoi.jeton.place.nom, cle);
    else if (envoi.jeton.place.genre === 'entete') entetes[envoi.jeton.place.nom] = cle;
    else entetes.authorization = 'Bearer ' + cle;
  }
  let texte: string;
  try {
    texte = JSON.stringify(corps);
  } catch { return; }
  if (Buffer.byteLength(texte) > 262_144) return;
  try {
    await fetch(url, { method: 'POST', headers: entetes, body: texte, redirect: 'error', signal: AbortSignal.timeout(3000) });
  } catch { /* Un échec d'envoi ne déclenche jamais une nouvelle capture. */ }
}
`;
}

const TYPE_RAPPORT = 'type Rapport = { message: string; type: string; pile: string; appels: Appel[]; ligne: string; page: string; version: string; date: string; plateforme: string };\n';

const corpsTs = (r: RequeteCaptureRI): string => ecrireValeur({ genre: 'fiche', champs: r.champs }, ecritureJs(true));

/** Seules les requêtes HTTP sont autorisées dans une capture : elles ne dépendent d'aucune transaction. */
export function codeCaptureErreurs(serveur: ServeurRI): string {
  const capture = serveur.captureErreurs ?? { calculs: [], requetes: [] };
  return `// Produit par Humalis : capture sûre des erreurs du processus et d'Express.
import { erreurDuJournal, ligneHumalis, pileHumalis } from './lignes.js';

const enCours = new Set<string>();
const limites = new Map<string, number[]>();
let dansLaCapture = false;

${codeEnvoi(capture.requetes)}
${codeFichierNodeJs(true)}
${codeAppelsJs(true)}
${TYPE_RAPPORT}
export async function rapporterErreur(inconnue: unknown, page = ''): Promise<void> {
  if (dansLaCapture) return;
  const date = new Date().toISOString();
  const reduite = erreurDuJournal(inconnue);
  const brute = reduite instanceof Error ? reduite : new Error('Erreur inconnue');
  const erreur: Rapport = { message: nettoyer(brute.message), type: typeDe(brute), pile: nettoyer(pileHumalis(String(brute.stack ?? '').slice(0, 200_000))), appels: appelsDe(pileHumalis(sansMessage(brute.message, brute.stack))), ligne: nettoyer(ligneHumalis(brute)), page: nettoyer(page), version: nettoyer(process.env.HUMALIS_VERSION?.trim() || ${q(serveur.version ?? '1.0.0')}), date, plateforme: 'serveur' };
  const cle = erreur.message + '|' + erreur.pile.split('\\n')[1];
  const maintenant = Date.now();
  const passages = (limites.get(cle) ?? []).filter((instant) => maintenant - instant < 60_000);
  if (passages.length >= 3 || enCours.has(cle)) return;
  passages.push(maintenant);
  limites.set(cle, passages);
  if (limites.size > 500) for (const [nom, dates] of limites) if (dates.every((instant) => maintenant - instant >= 60_000)) limites.delete(nom);
  enCours.add(cle);
  dansLaCapture = true;
  try {
${calculsJs(capture.calculs, '    ', true)}${capture.requetes.map((r) => `    await envoyer(${configuration(r)}, ${corpsTs(r)});`).join('\n')}
  } finally { dansLaCapture = false; enCours.delete(cle); }
}

let branche = false;
export function brancherErreursProcessus(): void {
  if (branche) return;
  branche = true;
  process.on('uncaughtException', (erreur) => { void rapporterErreur(erreur).finally(() => { process.exitCode = 1; }); });
  process.on('unhandledRejection', (erreur) => { void rapporterErreur(erreur); });
}
`;
}

/** Le plus vieux rapport accepté tel quel : une application native envoie un arrêt fatal à son lancement suivant. */
const JOURS_RAPPORT = 30;

/**
 * Le relais des pages et des applications (« POST /humalis/erreurs ») : il reçoit les seuls champs d'une erreur et refait
 * lui-même les requêtes écrites dans « quand une erreur arrive », avec la clé et l'adresse du .env. Il ne reçoit jamais une
 * adresse, un en-tête ni la forme du corps : il ne relaie rien d'autre. Chaque champ est vérifié (type, longueur, valeurs
 * permises) et masqué de nouveau. Corps limité à 16 ko, 30 rapports par minute et par adresse.
 */
export function codeRelaisErreurs(relais: CaptureRI, dejaDites: string[] = []): string {
  const textes: ChampErreurRI[] = ['message', 'pile', 'ligne', 'page', 'version'];
  return `// Produit par Humalis : le relais des rapports d'erreur des pages et des applications.
import express, { type RequestHandler } from 'express';

${codeEnvoi(relais.requetes, dejaDites)}
type Appel = { fichier: string; fonction: string; ligne: number; du_projet: boolean };
${TYPE_RAPPORT}
const PLATEFORMES = ['web', 'ios', 'android', 'bureau'];
const JOURS_30 = ${JOURS_RAPPORT} * 24 * 3600 * 1000;

/** Un texte du rapport, masqué et coupé ; toute autre valeur est vide. */
const texteDe = (valeur: unknown, longueur = ${LIMITES_RAPPORT.texte}): string => (typeof valeur === 'string' ? nettoyer(valeur).slice(0, longueur).replace(/\\p{Surrogate}/gu, '\\uFFFD') : '');

/** L'instant de l'erreur, écrit par l'application : ni dans le futur, ni plus vieux que ${JOURS_RAPPORT} jours. Illisible, c'est celui de la réception. */
function dateDe(valeur: unknown): string {
  const maintenant = Date.now();
  const lue = typeof valeur === 'string' && /^\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d(?:\\.\\d{1,9})?Z$/.test(valeur) ? Date.parse(valeur) : NaN;
  return new Date(Number.isNaN(lue) ? maintenant : Math.min(maintenant, Math.max(maintenant - JOURS_30, lue))).toISOString();
}

/** La pile en liste : ${LIMITES_RAPPORT.appels} appels au plus, chacun reconstruit champ par champ. */
function appelsRecus(valeur: unknown): Appel[] {
  if (!Array.isArray(valeur)) return [];
  return valeur.slice(0, ${LIMITES_RAPPORT.appels}).filter((a): a is Record<string, unknown> => a !== null && typeof a === 'object' && !Array.isArray(a)).map((a) => ({
    fichier: texteDe(a.fichier, ${LIMITES_RAPPORT.fichier}),
    fonction: texteDe(a.fonction, ${LIMITES_RAPPORT.fonction}),
    ligne: Number.isInteger(a.ligne) && (a.ligne as number) >= 0 && (a.ligne as number) <= 10_000_000 ? (a.ligne as number) : 0,
    du_projet: a.du_projet === true,
  }));
}

/** Le rapport reçu, vérifié : rien de ce que l'application écrit n'est recopié sans l'être. */
const rapportDe = (lu: Record<string, unknown>): Rapport => ({
${textes.map((c) => `  ${c}: texteDe(lu.${c}),`).join('\n')}
  type: texteDe(lu.type, ${LIMITES_RAPPORT.type}) || 'Erreur',
  appels: appelsRecus(lu.appels),
  date: dateDe(lu.date),
  // Une application construite avant cette valeur ne la dit pas.
  plateforme: typeof lu.plateforme === 'string' && PLATEFORMES.includes(lu.plateforme) ? lu.plateforme : 'web',
});

const parAdresse = new Map<string, number[]>();
const parSignature = new Map<string, number[]>();
let envoisGlobaux: number[] = [];
let dernierMenage = 0;

/** Regroupe IPv6 par préfixe /64 et retire le préfixe IPv4 mappé (::ffff:). */
function normaliserIp(brut: string): string {
  const ip = brut.trim().toLowerCase().replace(/^::ffff:/, '');
  if (!ip.includes(':')) return ip;
  const [gauche = '', droite] = ip.split('::');
  const g = gauche ? gauche.split(':') : [];
  const d = droite ? droite.split(':') : [];
  const milieu = droite !== undefined ? Array(Math.max(0, 8 - g.length - d.length)).fill('0') : [];
  return [...g, ...milieu, ...d].slice(0, 4).map((p) => p.replace(/^0+/, '') || '0').join(':');
}

/** Refuse les requêtes cross-site (CSRF text/plain) et toute origine non autorisée lorsque CORS_ORIGINS est réglé. */
function originePermise(headers: Record<string, string | string[] | undefined>): boolean {
  const secFetch = headers['sec-fetch-site'];
  if (typeof secFetch === 'string' && secFetch === 'cross-site') return false;
  const origine = headers.origin;
  const configurees = reglage('CORS_ORIGINS');
  if (typeof origine === 'string' && origine && configurees) {
    const permises = configurees.split(',').map((o) => o.trim()).filter(Boolean);
    if (permises.length > 0 && !permises.includes(origine)) return false;
  }
  return true;
}

/** Texte brut ou JSON : une page l'envoie en texte, sans requête préalable du navigateur. */
export const relaisErreurs: RequestHandler[] = [
  (req, res, next) => {
    if (!originePermise(req.headers as Record<string, string | string[] | undefined>)) {
      res.status(403).end();
      return;
    }
    const adresseIp = normaliserIp(req.ip ?? '');
    const maintenant = Date.now();
    if (maintenant - dernierMenage > 30_000) {
      dernierMenage = maintenant;
      for (const [nom, anciennes] of parAdresse) if (anciennes.every((instant) => maintenant - instant >= 60_000)) parAdresse.delete(nom);
      for (const [nom, anciennes] of parSignature) if (anciennes.every((instant) => maintenant - instant >= 60_000)) parSignature.delete(nom);
    }
    const dates = (parAdresse.get(adresseIp) ?? []).filter((instant) => maintenant - instant < 60_000);
    if (dates.length >= 30) {
      res.status(429).end();
      return;
    }
    if (!parAdresse.has(adresseIp) && parAdresse.size >= 10_000) {
      const plusAncienne = parAdresse.keys().next().value;
      if (plusAncienne !== undefined) parAdresse.delete(plusAncienne);
    }
    dates.push(maintenant);
    parAdresse.set(adresseIp, dates);
    next();
  },
  express.text({ type: () => true, limit: '16kb' }),
  (req, res) => {
    let recu: unknown;
    try { recu = typeof req.body === 'string' ? JSON.parse(req.body) : undefined; } catch { recu = undefined; }
    if (!recu || typeof recu !== 'object' || Array.isArray(recu)) {
      res.status(400).end();
      return;
    }
    const erreur = rapportDe(recu as Record<string, unknown>);
    if (!erreur.message) {
      res.status(400).end();
      return;
    }
    res.status(204).end();
    const maintenant = Date.now();
    const signature = erreur.message + '|' + erreur.ligne + '|' + (erreur.pile.split('\\n')[1] ?? '');
    const vues = (parSignature.get(signature) ?? []).filter((instant) => maintenant - instant < 60_000);
    if (vues.length >= 3) return;
    envoisGlobaux = envoisGlobaux.filter((instant) => maintenant - instant < 60_000);
    if (envoisGlobaux.length >= 120) return;
    if (!parSignature.has(signature) && parSignature.size >= 5_000) {
      const plusAncienne = parSignature.keys().next().value;
      if (plusAncienne !== undefined) parSignature.delete(plusAncienne);
    }
    vues.push(maintenant);
    parSignature.set(signature, vues);
    envoisGlobaux.push(maintenant);
${calculsJs(relais.calculs, '    ', true)}${relais.requetes.map((r) => `    void envoyer(${configuration(r)}, ${corpsTs(r)});`).join('\n')}
  },
];
`;
}
