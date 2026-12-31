/** Le transport du moteur : le texte produit reste du JavaScript lisible. */
import { SUIVRE_SESSION_JS } from '../commun/session-active-web.js';
import { OUVERTURE_DIRECT_JS, parleEnDirect } from '../commun/voix-web.js';
import { camel } from '../web/noms.js';
import { codeAvantEnvoi, limitesDesRoutes } from '../serveur/bornes.js';
import type { Application, SourceRI } from '../../ri/types.js';
import { variableDAdresse } from '../web/sources.js';
import { ADRESSES_JS } from '../commun/adresses.js';
import { champsLibres, nomsDeLaSource, NOMS_DE_CHAMPS_JS } from '../commun/noms-de-champs.js';
import { REPONSES_JS } from '../commun/reponses-source.js';
import { avecLocalesSynchro, avecSecuriteWeb } from '../commun/donnees-comptes-web.js';
import { emploieRendSource } from '../commun/medias-sources.js';
import { emploieLesSuites, SUITES_JS } from '../commun/suites-recues.js';
import { sourcesFraiches } from '../commun/relecture.js';
import { appelsAvecEtat, envoisAvecEtat, etatServeurJs, RELIRE_JS, REPRENDRE_JS, sourcesAvecEtat, surveille } from './etat-serveur.js';
import { parleHorsLigne, phrasesHorsLigne } from '../../ri/hors-ligne.js';
import { envoisGardesJs, sourcesAvecEnvois } from './envois-gardes.js';

export function serveurJs(o: { application: Application; session: boolean; sessionDuServeur: boolean }): string {
  const { application, session, sessionDuServeur } = o;
  const sources = application.sources.length > 0;
  const avecRend = sources && emploieRendSource(application);
  const fichiers = JSON.stringify(application).includes('"type":"envoiFichier"');
  const sourceSession = application.sources.find((source) => source.session);
  const configuration = application.sources.map((source) => {
    const nom = variableDAdresse(source, 'VITE');
    // Une source à jeton secret : la passerelle du serveur Humalis, avec sa session.
    const base = source.passerelle ? `(import.meta.env.VITE_HUMALIS_SERVEUR ?? '') + ${JSON.stringify(`/api/passerelle/${encodeURIComponent(source.nom)}`)}` : `import.meta.env.${nom} ?? ${JSON.stringify(source.adresse.replace(/\/+$/, ''))}`;
    return `  ${JSON.stringify(source.nom)}: { base: ${base}, session: ${source.session || source.passerelle === true}, compte: ${source.session === true}, enveloppe: ${JSON.stringify(source.enveloppe)}, erreur: ${JSON.stringify(source.erreurDans)}, entetes: ${JSON.stringify(Object.fromEntries(source.entetes.map((e) => [e.nom, e.valeur])))}, jeton: ${JSON.stringify(source.jetonPublic)}, essais: ${source.essais ?? 2}, delai: ${source.delai ?? 10}, cache: ${source.cache ?? 0}, noms: nomsDeSource(${JSON.stringify(nomsDeLaSource(application, source, camel))}${champsLibres(source).length ? `, ${JSON.stringify(champsLibres(source))}` : ''}) }`;
  }).join(',\n');
  // « adresse de la source "…" » : l'adresse réglée à la construction, sinon celle du fichier ; jamais son jeton.
  const adresses = `export const ADRESSES_DES_SOURCES = { ${application.sources.map((s) => `${JSON.stringify(s.nom)}: import.meta.env.${variableDAdresse(s, 'VITE')} ?? ${JSON.stringify(s.adresse.replace(/\/+$/, ''))}`).join(', ')} };`;
  const baseSession = sourceSession
    ? `import.meta.env.${variableDAdresse(sourceSession, 'VITE')} ?? ${JSON.stringify(sourceSession.adresse.replace(/\/+$/, ''))}`
    : 'import.meta.env.VITE_HUMALIS_SERVEUR ?? \'\'';
  const avecParlerAgent = JSON.stringify([application.ecrans, application.composants]).includes('"type":"parlerAgent"');
  // Les routes d'agents que les pages appellent : leurs demandes en attente reviennent à l'ouverture de la page.
  const routesAgents = new Map<string, string>();
  if (avecParlerAgent) JSON.stringify([application.ecrans, application.composants], (_cle, v: { type?: string; route?: string; agent?: string } | unknown) => { const a = v as { type?: string; route?: string; agent?: string }; if (a && typeof a === 'object' && a.type === 'parlerAgent' && a.route && a.agent) routesAgents.set(a.route, a.agent); return v; });
  const envois = application.envoisGardes !== undefined, etat = surveille(application), phrases = phrasesHorsLigne(application);
  const simple = avecRend ? SOURCES_AVEC_REND : SOURCES, avecEnvois = envois ? sourcesAvecEnvois(simple) : simple;
  const transport = etat && application.pagesGardees?.relireApres ? sourcesFraiches(sourcesAvecEtat(avecEnvois, envois), application) : etat ? sourcesAvecEtat(avecEnvois, envois) : avecEnvois;
  const code = `// Produit par Humalis : les requêtes et la session des pages.
import { signal, nettoyer } from './moteur.js';
import { afficherMessage${etat && parleHorsLigne(phrases) ? ', noterHorsLigne' : ''} } from './outils.js';
${sessionDuServeur ? "import { createSessionClient, SessionExpiredError } from '@astratra/client';\n" : ''}${session && avecSecuriteWeb(application) ? "import { creerCompteSecurise } from './compte-securise.js';\n" : ''}${session && sourceSession ? "import { suivreLaSession } from './session-active.js';\n" : ''}
/** La langue de la page, envoyée au serveur (Accept-Language) : ses messages arrivent dans la langue affichée, pas dans celle du navigateur. */
const langueDesRequetes = () => globalThis.document?.documentElement?.lang || 'fr';
/** Chaque appel de ce module porte la langue de la page, sauf si la source écrit elle-même cet en-tête. */
const fetch = (url, options = {}) => {
  const entetes = new Headers(options.headers);
  if (!entetes.has('Accept-Language')) entetes.set('Accept-Language', langueDesRequetes());
  return globalThis.fetch(url, { ...options, headers: entetes });
};
${BASE}
${ADRESSES_JS}
${LECTURES}
${sources ? `${NOMS_DE_CHAMPS_JS}
${REPONSES_JS}
const SOURCES = {\n${configuration}\n};\n${adresses}\n${transport}` : ''}
${sessionDuServeur ? RENOUVELLEMENT : ''}
${codeAvantEnvoi(limitesDesRoutes(application.serveurs, camel))}
${sources || fichiers ? REFUS_SESSION + preuveJs(session && sourceSession !== undefined) : ''}${serveurTexte(sources, sessionDuServeur, sources && emploieLesSuites(application))}
${emploieLesSuites(application) ? (sources ? SUITES_JS : 'export const arreterLesReponses = () => {};\n') : ''}${session ? sessionTexte(baseSession, sourceSession, sessionDuServeur, avecSecuriteWeb(application), avecParlerAgent, [...routesAgents], application.serveurs.some((s) => s.codeMotDePasse)) : ''}
${avecLocalesSynchro(application) ? reseauLocal(sessionDuServeur) : ''}
${fichiers ? (sources ? TELEVERSER : `const SOURCES = {};\nconst suivre = (valeur, chemin) => (chemin ? chemin.split('.').reduce((v, cle) => v?.[cle], valeur) : valeur);\n${TELEVERSER}`) : ''}${envois || etat ? RELIRE_JS : ''}${etat ? REPRENDRE_JS : ''}${etat ? etatServeurJs(envois, phrases) : ''}${envois ? (etat ? envoisAvecEtat(envoisGardesJs(application)) : envoisGardesJs(application)) : ''}${application.experiences?.length ? experiencesServeurJs(sources) : ''}${parleEnDirect([application.ecrans, application.composants]) ? OUVERTURE_DIRECT_JS : ''}`;
  return etat ? appelsAvecEtat(code, sourceSession!.nom) : code;
}

function sessionTexte(base: string, source: SourceRI | undefined, renouveler: boolean, securite: boolean, avecAgents = false, routesAgents: [string, string][] = [], codeMotDePasse = false): string {
  return ((avecAgents ? SESSION.replace('imageEnvoyee, payer,', 'imageEnvoyee, parlerAgent, payer,') : SESSION) + (avecAgents ? `const ROUTES_AGENTS = ${JSON.stringify(routesAgents)};\n` + AGENTS_SESSION : '') + (securite ? securiteSession(source) : '') + (source ? SUIVRE_SESSION_JS : ''))
    .replaceAll('ETAPE_CODE', securite ? "const etape = await reponse.clone().json().catch(() => null);\n  if (etape?.data?.etape === 'code') return securite.demanderCode(etape.data.jeton, etape.data);" : '')
    // Le serveur ne répond cette étape à Google ou Apple qu'à qui sait la montrer.
    .replaceAll('DIT_ETAPE', securite ? ', etapeCode: true' : '')
    .replace('BASE_SESSION', base)
    .replaceAll('CREDENTIALS_SESSION', source ? 'include' : 'same-origin')
    .replaceAll('LIRE_SESSION', renouveler ? 'avecSession(lancer)' : 'lancer()')
    .replace('MESSAGE_EXPIRATION', renouveler ? 'erreur instanceof SessionFinie && erreur.expiree && !erreur.dejaDite' : 'false')
    .replace('TRACER_SESSION', renouveler ? 'true' : 'false')
    .replace('CHANGER_SESSION', renouveler ? 'avecSession(lancer)' : 'lancer()')
    .replace('ERREUR_CHANGER', renouveler ? 'erreur instanceof SessionFinie ? erreur.message : REESSAYER()' : 'REESSAYER()')
    .replace('SORTIE_TRACE', renouveler ? 'tracer(false);' : '')
    .replace('SORTIE_SESSION', renouveler ? 'avecSession(lancer)' : 'lancer()')
    .replace('ERREUR_SORTIE', renouveler ? '!(erreur instanceof SessionFinie)' : 'true')
    .replace('SUPPRIMER_SESSION', renouveler ? 'avecSession(lancer)' : 'lancer()')
    .replace('ERREUR_SUPPRIMER', renouveler ? 'erreur instanceof SessionFinie ? erreur.message : REESSAYER()' : 'REESSAYER()')
    .replace('SUPPRIME_TRACE', renouveler ? 'tracer(false);' : '')
    // « code avant de changer le mot de passe » : le code vient de partir, une fenêtre le demande.
    .replace("  CODE_MOT_DE_PASSE\n", codeMotDePasse ? "    if (reponse.status === 403 && corps?.codeRequis) return (await securite.codeDuMotDePasse(corps.indice, { actuel, nouveau })) || refuser(\"Le mot de passe n'a pas été changé.\", dansUnEssai);\n" : '');
}

const BASE = String.raw`const BASE = import.meta.env.VITE_HUMALIS_SERVEUR ?? '';
const PAS_DE_REPONSE = "Le serveur n'a pas répondu.";
const REESSAYER = () => "Le serveur n'a pas répondu. Réessayez dans un instant.";
export const REPOS = { statut: 'repos', message: '' };
const raisonDe = (erreur) => erreur instanceof Error && !(erreur instanceof TypeError) && !(erreur instanceof SyntaxError) ? erreur.message : PAS_DE_REPONSE;
const csrf = () => {
  for (const [, brut] of document.cookie.matchAll(/(?:^|; )astratra_csrf=([^;]*)/g)) {
    try { const v = decodeURIComponent(brut); if (v && /^[\x20-\x7e]+$/.test(v)) return v; } catch {}
  }
  return undefined;
};
const ajouterCsrf = (entetes) => { const jeton = csrf(); if (jeton) entetes.set('x-csrf-token', jeton); return entetes; };
/** Un envoi vers ce serveur. Le premier d'une visite part sans jeton CSRF : le serveur le refuse en donnant ce jeton, et l'envoi repart une seule fois avec lui. */
async function envoyerAvecJeton(url, options) {
  const premier = !csrf();
  const reponse = await fetch(url, options);
  if (reponse.status !== 403 || !premier || !csrf()) return reponse;
  return fetch(url, { ...options, headers: ajouterCsrf(new Headers(options.headers)) });
}
const numeros = new Map();
/** Combien de sessions se sont finies ici : une réponse demandée avant n'écrit plus rien après, une autre personne est peut-être là. */
let finsDeSession = 0;
/** Vrai tant qu'une sortie attend le serveur (la session le dit) : le cookie d'avant vit encore, aucune demande ne part avec lui. */
let sortieBloque = async () => false;
export function derniereRequete(variable) {
  const numero = (numeros.get(variable) ?? 0) + 1, fins = finsDeSession;
  numeros.set(variable, numero);
  return () => fins === finsDeSession && numeros.get(variable) === numero;
}
/** Cette réponse arrive après la fin de la session qui l'a demandée : la suite s'arrête, sans message ; la variable a déjà repris son départ. */
function depassee(appel, actuelle) {
  if (appel?.temoin) appel.temoin.refuse = true;
  appel?.suivi?.(REPOS);
  return actuelle;
}
`;

const LECTURES = String.raw`
const MAXIMUM = 60, FRAICHEUR = 330000;
const CLE = 'humalis:lectures', TAILLE_UNE = 200000, TAILLE_TOUTES = 1000000;
const gardees = new Map(), textes = new Map(), enCours = new Map(), envois = new Map();
let epoqueLectures = 0;
/** Vide les réponses gardées pour ce compte ou cette visite (déconnexion, expiration, changement de compte). */
function oublierSessionLectures() {
  epoqueLectures++;
  gardees.clear();
  textes.clear();
  enCours.clear();
  envois.clear();
  try { sessionStorage.removeItem(CLE); } catch { /* Le stockage peut être interdit. */ }
  globalThis.dispatchEvent?.(new CustomEvent('humalis:cache-session-vide'));
}
/** Le compte à qui est ce que cet onglet montre et garde ; comme les variables partagées, il survit à un rechargement. */
const COMPTE_VU = 'humalis:compte';
let compteVu = null;
try { compteVu = sessionStorage.getItem(COMPTE_VU); } catch { /* Le stockage peut être interdit. */ }
function noterCompte(id) {
  compteVu = id;
  try { if (id === null) sessionStorage.removeItem(COMPTE_VU); else sessionStorage.setItem(COMPTE_VU, id); } catch { /* La mémoire suffit. */ }
}
function purgerAgentsAppareil() {
  try {
    const cles = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('humalis:agents:')) cles.push(k);
    }
    for (const k of cles) localStorage.removeItem(k);
  } catch { /* Le stockage peut être interdit. */ }
}
function verifierProprietaireAgents(id) {
  try {
    const marque = 'humalis:agents:compte';
    const garde = localStorage.getItem(marque) ?? '';
    const actuel = id === null || id === undefined ? '' : String(id);
    if (garde === actuel) return;
    if (garde !== '') purgerAgentsAppareil();
    if (actuel !== '') localStorage.setItem(marque, actuel);
    else localStorage.removeItem(marque);
  } catch { /* Le stockage peut être interdit. */ }
}
/**
 * La session est finie : les variables partagées lues sur le serveur reprennent leur valeur de départ (partages.js). « partie » : quelqu'un
 * était là. Les autres variables partagées repartent alors de zéro aussi ; un visiteur qui se connecte garde ce qu'il avait choisi.
 */
function finirDonneesPrivees() {
  const partie = compteVu !== null;
  if (partie) { finsDeSession++; noterCompte(null); }
  // Un visiteur n'a rien à perdre à un refus : seule la mémoire laissée par un compte s'efface.
  if (partie) purgerAgentsAppareil(); else verifierProprietaireAgents(null);
  globalThis.dispatchEvent?.(new CustomEvent('humalis:fin-de-session', { detail: { partie } }));
}
globalThis.addEventListener?.('humalis:deconnexion', () => { oublierSessionLectures(); finirDonneesPrivees(); });
globalThis.addEventListener?.('humalis:compte-supprime', () => { oublierSessionLectures(); finirDonneesPrivees(); });
try {
  const stockees = JSON.parse(sessionStorage.getItem(CLE) ?? '{}');
  for (const [adresse, texte] of Object.entries(stockees)) { gardees.set(adresse, JSON.parse(texte)); textes.set(adresse, texte); }
} catch { /* Le stockage peut être interdit. */ }
function enregistrer() {
  try {
    const choisies = {}; let total = 0;
    for (const [adresse, texte] of [...textes].reverse()) {
      if (total + texte.length > TAILLE_TOUTES) continue;
      total += texte.length; choisies[adresse] = texte;
    }
    sessionStorage.setItem(CLE, JSON.stringify(choisies));
  } catch { /* La mémoire suffit. */ }
}
/** Le temps réel d'une couche : chaque route lue « en direct » est écoutée une fois, et fermée avec la couche. */
export function directDeCouche() {
  const ouverts = new Map();
  nettoyer(() => {
    for (const e of ouverts.values()) e.close();
  });
  return (adresse, relire) => {
    if (ouverts.has(adresse)) return;
    let attente;
    let relance;
    let flux;
    let dejaOuvert = false;
    let delai = 1000;
    let fini = false;
    let veille;
    // Une coupure peut être muette (un relais qui garde la connexion ouverte) : sans nouvelles du serveur, on rouvre.
    const vivant = () => {
      clearTimeout(veille);
      veille = setTimeout(() => {
        flux.close();
        ouvrir();
      }, 60000);
    };
    let enRetard = false;
    // Un onglet caché ne relit rien : il rattrape quand on revient. Le hasard évite que tous les visiteurs relisent au même instant.
    const rafraichir = () => {
      if (document.hidden) {
        enRetard = true;
        return;
      }
      clearTimeout(attente);
      attente = setTimeout(() => {
        oublier(adresse, 'POST');
        relire();
      }, 120 + Math.random() * 800);
    };
    const auRetour = () => {
      if (document.hidden || !enRetard) return;
      enRetard = false;
      rafraichir();
    };
    document.addEventListener('visibilitychange', auRetour);
    const ouvrir = () => {
      flux = new EventSource(BASE + adresse + '/direct', { withCredentials: BASE !== '' });
      flux.onmessage = () => {
        vivant();
        rafraichir();
      };
      flux.addEventListener('present', vivant);
      // Une reconnexion : on rattrape ce qui a changé pendant la coupure.
      flux.onopen = () => {
        vivant();
        delai = 1000;
        if (dejaOuvert) rafraichir();
        dejaOuvert = true;
      };
      // Un relais qui répond une erreur ferme le flux pour de bon : on rouvre nous-mêmes, de plus en plus lentement.
      flux.onerror = () => {
        if (fini || flux.readyState !== 2) return;
        clearTimeout(veille);
        relance = setTimeout(ouvrir, delai);
        delai = Math.min(delai * 2, 30000);
      };
    };
    ouvrir();
    ouverts.set(adresse, {
      close() {
        fini = true;
        clearTimeout(attente);
        clearTimeout(relance);
        clearTimeout(veille);
        document.removeEventListener('visibilitychange', auRetour);
        flux.close();
      },
    });
  };
}

export function lectureGardee(adresse, initiale) {
  if (!gardees.has(adresse)) return initiale;
  const valeur = gardees.get(adresse);
  return Array.isArray(initiale) && !Array.isArray(valeur) ? initiale : valeur;
}
const deLaRoute = (adresse, route) => adresse === route || adresse.startsWith(route + '/') || adresse.startsWith(route + '?');
function garder(adresse, valeur, texte) {
  gardees.delete(adresse); gardees.set(adresse, valeur);
  for (const ancienne of gardees.keys()) {
    if (gardees.size <= MAXIMUM) break;
    gardees.delete(ancienne); textes.delete(ancienne);
  }
  textes.delete(adresse);
  if (texte.length <= TAILLE_UNE) textes.set(adresse, texte);
  enregistrer();
}
function oublier(adresse, methode) {
  const chemin = adresse.split('?')[0];
  // Une action (« /api/produits/faire/reserver/7 ») change sa route (/api/produits), et peut en changer d'autres :
  // une fiche créée ailleurs, un autre service prévenu. Toutes les lectures repassent alors par le serveur.
  const action = chemin.indexOf('/faire/');
  const route = action > 0 ? chemin.slice(0, action) : methode === 'POST' ? chemin : chemin.replace(/\/[^/]*$/, '');
  for (const [connue, quand] of envois) if (Date.now() - quand >= FRAICHEUR) envois.delete(connue);
  envois.set(route, Date.now());
  if (action > 0) envois.set('', Date.now());
  for (const cle of [...gardees.keys()]) if (deLaRoute(cle, route)) gardees.delete(cle);
  for (const cle of [...textes.keys()]) if (deLaRoute(cle, route)) textes.delete(cle);
  for (const cle of [...enCours.keys()]) if (deLaRoute(cle, route)) enCours.delete(cle);
  enregistrer();
}
const seGarde = (reponse) => { const cache = reponse.headers.get('Cache-Control') ?? ''; return /\bmax-age=[1-9]/.test(cache) && !/\bno-store\b/.test(cache); };
async function lireEnCommun(adresse, url, options) {
  let attente = enCours.get(adresse);
  if (!attente) {
    const recente = [...envois].some(([route, quand]) => Date.now() - quand < FRAICHEUR && deLaRoute(adresse, route));
    const lancee = fetch(url, { ...options, method: 'GET', ...(recente ? { cache: 'no-cache' } : {}) });
    attente = lancee; enCours.set(adresse, lancee);
    const fin = () => { if (enCours.get(adresse) === lancee) enCours.delete(adresse); };
    lancee.then(fin, fin);
  }
  return (await attente).clone();
}
`;

/** Un 401 d'une source « session astratra » : la session est-elle finie, ou l'API refuse-t-elle autre chose ? */
const REFUS_SESSION = String.raw`
const relectures = new Map();
/** La session de cette API est-elle toujours ouverte ? Une seule lecture pour des refus arrivés ensemble ; null : une coupure ou une panne ne le dit pas. */
function sessionOuverte(source) {
  if (!relectures.has(source.base)) relectures.set(source.base, (async () => {
    const controle = new AbortController();
    const minuteur = setTimeout(() => controle.abort(), source.delai * 1000);
    try {
      const reponse = await fetch(source.base + '/auth/me', { credentials: 'include', cache: 'no-store', signal: controle.signal });
      if (reponse.status >= 500 || reponse.status === 429) return null;
      return reponse.ok && ((await reponse.json())?.data?.id ?? null) !== null;
    } catch { return null; }
    finally { clearTimeout(minuteur); relectures.delete(source.base); }
  })());
  return relectures.get(source.base);
}
/** Session toujours ouverte : l'API refuse autre chose (un mot de passe actuel faux), et sa phrase le dit. */
async function messageDu401(erreur, source) {
  if (source.compte && (erreur.message !== '' || sessionDuSite?.ouverte())) {
    const ouverte = await sessionOuverte(source);
    if (ouverte && erreur.message !== '') return erreur.message;
    // Fermée ailleurs (« se déconnecter partout », mot de passe changé, délai passé) : la page réservée ramène à la connexion.
    if (ouverte === false) await sessionDuSite?.finie();
  }
  return 'Connectez-vous pour continuer.';
}
/** La personne connectée à ce site, quand sa session est celle d'une source : { ouverte(), finie() }. */
let sessionDuSite = null;
`;

const SOURCES = String.raw`
class ErreurSource extends Error { constructor(code, message) { super(message); this.code = code; } }
const MAXIMUM_SOURCES = 100;
/**
 * La dernière réponse de chaque lecture faite à l'ouverture d'une page. Dans la mémoire de l'onglet seulement, jamais dans le
 * stockage du navigateur ; vidée avec la session, et à chaque envoi vers la source.
 */
const dernieresReponses = new Map();
let ecrituresDesSources = 0;
function oublierReponses(base) {
  ecrituresDesSources++;
  for (const cle of [...dernieresReponses.keys()]) if (cle.split(' ')[1].startsWith(base)) dernieresReponses.delete(cle);
}
function retenirReponse(cle, valeur) {
  dernieresReponses.delete(cle);
  if (valeur === undefined || valeur === ILLISIBLE) return;
  dernieresReponses.set(cle, valeur);
  if (dernieresReponses.size > MAXIMUM_SOURCES) dernieresReponses.delete(dernieresReponses.keys().next().value);
}
const cacheDesSources = {
  valeurs: new Map(), enCours: new Map(),
  /** Garde une réponse : ce qui a expiré part d'abord, puis les plus anciennes au-delà du plafond. */
  garder(cle, valeur, fin) {
    const maintenant = Date.now();
    for (const [connue, garde] of this.valeurs) if (garde.fin <= maintenant) this.valeurs.delete(connue);
    this.valeurs.delete(cle);
    this.valeurs.set(cle, { valeur, fin });
    for (const ancienne of this.valeurs.keys()) {
      if (this.valeurs.size <= MAXIMUM_SOURCES) break;
      this.valeurs.delete(ancienne);
    }
  },
  vider(base) { for (const cle of [...this.valeurs.keys()]) if (cle.split(' ')[1].startsWith(base)) this.valeurs.delete(cle); },
};
const attendre = (ms) => new Promise((resoudre) => setTimeout(resoudre, ms));
function suivre(valeur, chemin) {
  if (!chemin) return valeur;
  return chemin.split('.').reduce((courant, cle) => courant !== null && typeof courant === 'object' ? courant[cle] : undefined, valeur);
}
async function executerSource(url, options, entetes, source, lecture) {
  const essais = lecture ? source.essais : 0, depuis = preuve?.combien() ?? 0;
  let prouvee = false;
  for (let tentative = 0; ; tentative++) {
    const controle = new AbortController();
    const minuteur = setTimeout(() => controle.abort(), source.delai * 1000);
    try {
      const reponse = await (source.session && !lecture ? envoyerAvecJeton : fetch)(url, { ...options, headers: entetes, credentials: source.session ? 'include' : 'omit', redirect: 'follow', signal: controle.signal });
      const texte = await reponse.text();
      const corps = texte === '' ? undefined : (() => { try { return JSON.parse(texte); } catch { return ILLISIBLE; } })();
      if (reponse.ok) return corps;
      // Une action sensible : la personne confirme avec sa clé d'accès, puis la requête repart une seule fois.
      if (!prouvee && source.compte && preuveDemandee(reponse.status, corps)) {
        clearTimeout(minuteur);
        prouvee = true;
        await preuve.assurer(depuis).catch((erreur) => { throw new ErreurSource(403, erreur.message); });
        if (!lecture) ajouterCsrf(entetes);
        continue;
      }
      if (tentative < essais && [429, 502, 503, 504].includes(reponse.status)) {
        const pause = Number(reponse.headers.get('Retry-After'));
        await attendre(pause > 0 ? Math.min(pause, 10) * 1000 : tentative === 0 ? 500 : 1500);
        continue;
      }
      const message = suivre(corps, source.erreur);
      throw new ErreurSource(reponse.status, typeof message === 'string' ? message : '');
    } catch (erreur) {
      if (erreur instanceof ErreurSource) throw erreur;
      if (tentative < essais) { await attendre(tentative === 0 ? 500 : 1500); continue; }
      throw erreur;
    } finally { clearTimeout(minuteur); }
  }
}
function extraire(brut, source, appel, actuelle) {
  if (brut === undefined) return actuelle;
  const valeur = suivre(lireReponse(brut, source.enveloppe, actuelle !== undefined), appel.dans);
  if (valeur === undefined || valeur === null) return actuelle;
  return Array.isArray(actuelle) && !Array.isArray(valeur) ? actuelle : source.noms.recus(valeur);
}
const versLaSource = (donnees, options) => (options?.source ? SOURCES[options.source].noms.envoyes(donnees) : donnees);
/** « en json de reponse » : une valeur entière, avec les noms que l'API de la source leur donne. */
export const nomsDeLApi = (source, valeur) => SOURCES[source].noms.envoyes({ valeur }).valeur;
async function messageDeLErreur(erreur, source) {
  if (erreur instanceof AdresseRefusee || erreur instanceof ReponseIllisible) return erreur.message;
  if (erreur instanceof ErreurSource) {
    if (erreur.code === 429) return 'Trop de demandes en peu de temps. Patientez un moment, puis réessayez.';
    if (erreur.code === 401) return messageDu401(erreur, source);
    // Un 503 porte une phrase écrite pour la personne (une pause, un plafond) ; le texte des autres 5xx est un détail interne.
    if (erreur.message !== '' && ((erreur.code >= 400 && erreur.code < 500) || erreur.code === 503)) return erreur.message;
    if (erreur.code === 404) return "Ce que vous cherchez n'existe pas.";
  }
  return REESSAYER();
}
/** L'adresse et les en-têtes d'un appel : ses paramètres, le jeton et la session de la source. */
function appelPret(adresse, options, appel, source) {
  const parametres = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(appel.filtres ?? {})) if (valeur !== null && valeur !== undefined && valeur !== '') parametres.set(cle, String(valeur));
  if (source.jeton?.place.genre === 'parametre') parametres.set(source.jeton.place.nom, source.jeton.valeur);
  const chemin = adresseSure(adresse).replace(/^\/+/, '');
  const url = source.base + '/' + chemin + (parametres.size > 0 ? (chemin.includes('?') ? '&' : '?') + parametres : '');
  const entetes = new Headers(options.headers);
  for (const [nom, valeur] of Object.entries(source.entetes)) entetes.set(nom, valeur);
  if (source.jeton?.place.genre === 'autorisation') entetes.set('Authorization', 'Bearer ' + source.jeton.valeur);
  if (source.jeton?.place.genre === 'entete') entetes.set(source.jeton.place.nom, source.jeton.valeur);
  if (source.session && options.method !== 'GET') ajouterCsrf(entetes);
  return { url, entetes };
}
async function appelerSource(adresse, options, actuelle, appel) {
  const source = SOURCES[appel.source], lecture = options.method === 'GET';
  let montree = actuelle, cle = '';
  const fins = finsDeSession;
  const aMontrer = appel.deja && !appel.contourner;
  if (!aMontrer) appel.suivi?.({ statut: 'chargement', message: '' });
  try {
    const { url, entetes } = appelPret(adresse, options, appel, source);
    if (source.session && await sortieBloque()) throw new ErreurSource(401, '');
    cle = (source.session ? 'session' : 'public') + ' ' + url;
    if (lecture && source.cache > 0 && !appel.contourner) {
      const garde = cacheDesSources.valeurs.get(cle);
      if (garde && garde.fin > Date.now()) return extraire(garde.valeur, source, appel, actuelle);
    }
    // Une page déjà vue s'affiche tout de suite avec sa dernière réponse ; la nouvelle la remplace dès qu'elle arrive.
    if (aMontrer) {
      const connue = dernieresReponses.get(cle);
      if (connue === undefined) appel.suivi?.({ statut: 'chargement', message: '' });
      else { montree = extraire(connue, source, appel, actuelle); appel.deja(montree); appel.suivi?.(REPOS); }
    }
    const epoque = epoqueLectures, ecritures = ecrituresDesSources;
    let attente = lecture && !appel.contourner ? cacheDesSources.enCours.get(cle) : undefined;
    if (!attente) {
      attente = executerSource(url, options, entetes, source, lecture);
      if (lecture) {
        cacheDesSources.enCours.set(cle, attente);
        void attente.then(
          (valeur) => { cacheDesSources.enCours.delete(cle); if (source.cache > 0 && valeur !== ILLISIBLE && (!source.session || epoque === epoqueLectures)) cacheDesSources.garder(cle, valeur, Date.now() + source.cache * 1000); },
          () => cacheDesSources.enCours.delete(cle),
        );
      }
    }
    const brut = await attente;
    if (fins !== finsDeSession) return depassee(appel, actuelle);
    if (!lecture) { cacheDesSources.vider(source.base); oublierReponses(source.base); }
    const lue = extraire(brut, source, appel, actuelle);
    if (lecture && (appel.deja || dernieresReponses.has(cle)) && epoque === epoqueLectures && ecritures === ecrituresDesSources) retenirReponse(cle, brut);
    appel.suivi?.(REPOS);
    return lue;
  } catch (erreur) {
    if (fins !== finsDeSession) return depassee(appel, actuelle);
    const message = await messageDeLErreur(erreur, source);
    // Ce refus a appris que la session est finie : c'est dit une fois, pour toutes les demandes.
    if (fins !== finsDeSession) return depassee(appel, actuelle);
    noterRefus(appel.temoin, message, erreur instanceof ErreurSource && erreur.code > 0 ? erreur.code : null);
    appel.suivi?.({ statut: erreur instanceof ErreurSource && erreur.code === 404 ? 'introuvable' : 'erreur', message });
    if (!appel.silencieux) dire(message, 'erreur', appel.relancer, appel.temoin);
    // Refusée par le serveur, la réponse montrée s'en va ; sur une coupure, elle reste à l'écran avec le message.
    if (erreur instanceof ErreurSource && erreur.code < 500 && erreur.code !== 429) { dernieresReponses.delete(cle); return actuelle; }
    return montree;
  }
}
/** Un nom de fichier sûr : ni dossier, ni caractère qu'un système refuse, ni nom vide. */
function nomDeFichierSur(nom) {
  const propre = String(nom ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/:*?"<>|]+/g, '-').replace(/-{2,}/g, '-').replace(/^[\s.-]+|[\s.-]+$/g, '').slice(0, 150);
  return propre === '' ? 'telechargement' : propre;
}
/**
 * « telecharger "…" de la source "…" dans le fichier "…" » : la réponse telle quelle, enregistrée par le navigateur. Le corps
 * passe en Blob (gardé sur le disque par le navigateur), jamais en texte : un gros fichier ne bloque pas la page. Un refus ou une
 * coupure ne laisse aucun fichier ; une preuve récente demandée fait confirmer la personne, puis repartir une seule fois.
 */
async function telechargerDeLaSource(adresse, nom, options) {
  const source = SOURCES[options.source], fins = finsDeSession;
  try {
    if (source.session && await sortieBloque()) throw new ErreurSource(401, '');
    const parametres = new URLSearchParams();
    if (source.jeton?.place.genre === 'parametre') parametres.set(source.jeton.place.nom, source.jeton.valeur);
    const chemin = adresseSure(adresse).replace(/^\/+/, '');
    const url = source.base + '/' + chemin + (parametres.size > 0 ? (chemin.includes('?') ? '&' : '?') + parametres : '');
    const entetes = new Headers();
    for (const [cle, valeur] of Object.entries(source.entetes)) entetes.set(cle, valeur);
    if (source.jeton?.place.genre === 'autorisation') entetes.set('Authorization', 'Bearer ' + source.jeton.valeur);
    if (source.jeton?.place.genre === 'entete') entetes.set(source.jeton.place.nom, source.jeton.valeur);
    const depuis = preuve?.combien() ?? 0;
    for (let prouvee = false; ; prouvee = true) {
      // Le délai vaut pour la réponse, pas pour le corps : un gros fichier prend le temps qu'il lui faut.
      const controle = new AbortController();
      const minuteur = setTimeout(() => controle.abort(), source.delai * 1000);
      let reponse;
      try { reponse = await fetch(url, { method: 'GET', headers: entetes, credentials: source.session ? 'include' : 'omit', redirect: 'follow', signal: controle.signal }); }
      finally { clearTimeout(minuteur); }
      if (reponse.ok) {
        const contenu = await reponse.blob();
        if (fins !== finsDeSession) return depassee(options, false);
        const adresseFichier = URL.createObjectURL(contenu), lien = document.createElement('a');
        lien.href = adresseFichier; lien.download = nomDeFichierSur(nom); lien.rel = 'noopener';
        document.body.append(lien); lien.click(); lien.remove();
        setTimeout(() => URL.revokeObjectURL(adresseFichier), 60000);
        return true;
      }
      const texte = await reponse.text().catch(() => '');
      const corps = texte === '' ? undefined : (() => { try { return JSON.parse(texte); } catch { return undefined; } })();
      if (!prouvee && source.compte && preuveDemandee(reponse.status, corps)) {
        await preuve.assurer(depuis).catch((erreur) => { throw new ErreurSource(403, erreur.message); });
        continue;
      }
      const message = suivre(corps, source.erreur);
      throw new ErreurSource(reponse.status, typeof message === 'string' ? message : '');
    }
  } catch (erreur) {
    const message = await messageDeLErreur(erreur, source);
    if (fins !== finsDeSession) return depassee(options, false);
    noterRefus(options.temoin, message, erreur instanceof ErreurSource && erreur.code > 0 ? erreur.code : null);
    if (!options.silencieux) dire(message, 'erreur', undefined, options.temoin);
    return false;
  }
}
globalThis.addEventListener?.('humalis:cache-session-vide', () => {
  for (const cle of [...dernieresReponses.keys()]) if (cle.startsWith('session ')) dernieresReponses.delete(cle);
  for (const cle of [...cacheDesSources.valeurs.keys()]) if (cle.startsWith('session ')) cacheDesSources.valeurs.delete(cle);
  for (const cle of [...cacheDesSources.enCours.keys()]) if (cle.startsWith('session ')) cacheDesSources.enCours.delete(cle);
});
`;

const SOURCES_AVEC_REND = SOURCES
  .replace(
    'async function executerSource(url, options, entetes, source, lecture) {',
    String.raw`const TYPE_IMAGE_OCTETS = (o) => {
  if (!o || o.length < 12) return '';
  const texte = (debut, fin) => String.fromCharCode(...o.slice(debut, fin));
  if (o[0] === 0x89 && texte(1, 4) === 'PNG') return 'image/png';
  if (o[0] === 0xff && o[1] === 0xd8 && o[2] === 0xff) return 'image/jpeg';
  if (texte(0, 3) === 'GIF') return 'image/gif';
  if (texte(0, 4) === 'RIFF' && texte(8, 12) === 'WEBP') return 'image/webp';
  return '';
};
const EST_BINAIRE_CT = (ct) => /^(audio|image|video)\//.test(ct) || ct === 'application/octet-stream' || ct === 'application/pdf';
const BINAIRE_SANS_REND = Symbol('binaire');
const mediasSources = new Map();
// L'onde d'un son (onde.js) lit ses octets ici, sans les redemander.
globalThis.humalisMedias = mediasSources;
async function executerSource(url, options, entetes, source, lecture, rend) {`,
  )
  .replace(
    '      const texte = await reponse.text();',
    String.raw`      const ct = (reponse.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
      if (rend && reponse.ok) {
        const octets = new Uint8Array(await reponse.arrayBuffer());
        const image = TYPE_IMAGE_OCTETS(octets);
        if (rend === 'image' && !image) {
          throw new ErreurSource(422, "La réponse n'est pas une image (JPEG, PNG, WebP ou GIF attendu).");
        }
        const type = image || ct || (rend === 'son' ? 'audio/wav' : 'application/octet-stream');
        const urlBlob = URL.createObjectURL(new Blob([octets], { type }));
        mediasSources.set(urlBlob, { octets, type, url: urlBlob, session: Boolean(source.session) });
        return urlBlob;
      }
      if (!rend && reponse.ok && EST_BINAIRE_CT(ct)) {
        return { [BINAIRE_SANS_REND]: ct };
      }
      const texte = await reponse.text();`,
  )
  .replace(
    'function extraire(brut, source, appel, actuelle) {',
    String.raw`function extraire(brut, source, appel, actuelle) {
  if (appel.rend) {
    if (typeof actuelle === 'string' && actuelle !== brut && mediasSources.has(actuelle)) {
      URL.revokeObjectURL(actuelle);
      mediasSources.delete(actuelle);
    }
    return brut;
  }
  if (brut && typeof brut === 'object' && BINAIRE_SANS_REND in brut) {
    if (actuelle === undefined) return actuelle;
    if (!Array.isArray(actuelle) && !appel.dans) {
      throw new ReponseIllisible('La route a renvoyé un contenu binaire (' + brut[BINAIRE_SANS_REND] + ') mais n’annonce pas ce qu’elle rend. Ajoutez « et rend un son », « et rend une image » ou « et rend un fichier » sur la route.');
    }
    brut = ILLISIBLE;
  }`,
  )
  .replace(
    '      attente = executerSource(url, options, entetes, source, lecture);',
    '      attente = executerSource(url, options, entetes, source, lecture, appel.rend);',
  )
  .replace(
    'valeur !== ILLISIBLE',
    'valeur !== ILLISIBLE && !(valeur && typeof valeur === \'object\' && BINAIRE_SANS_REND in valeur)',
  )
  .replace(
    "globalThis.addEventListener?.('humalis:cache-session-vide', () => {",
    String.raw`globalThis.addEventListener?.('humalis:cache-session-vide', () => {
  for (const [urlBlob, media] of [...mediasSources.entries()]) {
    if (media?.session) {
      try { URL.revokeObjectURL(urlBlob); } catch {}
      mediasSources.delete(urlBlob);
    }
  }`,
  );

const RENOUVELLEMENT = String.raw`
const EXPIREE = 'Votre session a expiré. Connectez-vous de nouveau.';
const DEMANDEE = 'Connectez-vous pour continuer.';
const TRACE = 'humalis.session';
function tracer(ouverte) { try { if (ouverte) localStorage.setItem(TRACE, '1'); else localStorage.removeItem(TRACE); } catch {} }
function tracee() { try { return localStorage.getItem(TRACE) === '1'; } catch { return false; } }
class SessionFinie extends Error { constructor(message, expiree, dejaDite) { super(message); this.expiree = expiree; this.dejaDite = dejaDite; this.statut = 401; } }
const client = createSessionClient({
  request: async (_chemin, lancer) => { const reponse = await lancer(); if (reponse.status === 401) throw Object.assign(new Error('401'), { status: 401 }); return reponse; },
  refresh: async () => { const jeton = csrf(); const reponse = await fetch(BASE + '/auth/refresh', { method: 'POST', credentials: 'same-origin', ...(jeton ? { headers: { 'x-csrf-token': jeton } } : {}) }); if (!reponse.ok) throw Object.assign(new Error(PAS_DE_REPONSE), { status: reponse.status }); },
  // Une demande dont l'auteur est parti n'est jamais renvoyée sous la session de la personne suivante.
  currentSubject: () => finsDeSession,
});
let derniereFin = 0;
function finDeSession() {
  const dejaDite = Date.now() - derniereFin < 3000, expiree = tracee();
  if (expiree) { tracer(false); derniereFin = Date.now(); }
  personne.v = null; pret.v = true;
  oublierSessionLectures();
  finirDonneesPrivees();
  globalThis.dispatchEvent?.(new CustomEvent('humalis:session', { detail: null }));
  return new SessionFinie(expiree || dejaDite ? EXPIREE : DEMANDEE, expiree, dejaDite);
}
async function avecSession(lancer) {
  const fins = finsDeSession;
  try { return await client.call('', lancer); }
  catch (erreur) {
    // Refusée après le départ de son auteur : la session ouverte depuis n'y est pour rien.
    if (fins !== finsDeSession && (erreur instanceof SessionExpiredError || erreur?.status === 401)) throw new SessionFinie(EXPIREE, false, true);
    if (erreur instanceof SessionExpiredError || erreur?.status === 401) throw finDeSession(); throw erreur; }
}
`;

function serveurTexte(sources: boolean, renouveler: boolean, suites = false): string {
  return String.raw`
let derniereRaison = PAS_DE_REPONSE, dernierStatut = null, echecs = 0;
/** Une réponse refusée : sa raison, et son statut pour « erreur.statut ». */
const refusDuServeur = (message, statut) => Object.assign(new Error(message), { statut });
/**
 * Un refus se note chez celui qui attend cette réponse-là (« essayer », « optimiste », la suite d'un événement), avec sa raison et son
 * statut : deux demandes en route en même temps ne se prêtent pas leurs échecs.
 */
function noterRefus(temoin, raison, statut) {
  echecs++; derniereRaison = raison; dernierStatut = statut;
  if (temoin) Object.assign(temoin, { refuse: true, raison, statut });
}
/** Dans « essayer », le message de ses demandes se tait : c'est « si erreur » qui parle. Celui des autres se dit. */
function dire(message, genre, relancer, temoin) { if (!temoin?.tait) afficherMessage(message, genre, relancer); }
async function reduireImage(fichier) {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, 480 / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.max(1, Math.round(image.width * echelle));
  toile.height = Math.max(1, Math.round(image.height * echelle));
  const dessin = toile.getContext('2d');
  dessin.fillStyle = '#fff'; dessin.fillRect(0, 0, toile.width, toile.height);
  dessin.drawImage(image, 0, 0, toile.width, toile.height);
  let qualite = 0.85, texte = toile.toDataURL('image/jpeg', qualite);
  while (texte.length > 90000 && qualite > 0.4) { qualite -= 0.15; texte = toile.toDataURL('image/jpeg', qualite); }
  return texte;
}
async function preparer(donnees) {
  const pret = {};
  for (const [cle, valeur] of Object.entries(donnees)) {
    const brut = valeur?.brut;
    pret[cle] = brut instanceof File && brut.type.startsWith('image/') ? await reduireImage(brut).catch(() => valeur) : valeur;
  }
  return pret;
}
async function appeler(adresse, options, actuelle, temoin) {
  const fins = finsDeSession;
  try {
    adresseSure(adresse);
    if (await sortieBloque()) throw refusDuServeur('Connectez-vous pour continuer.', 401);
    // Une valeur hors de ses limites n'est pas envoyée : la raison s'affiche comme un refus du serveur.
    const fauteLocale = fauteAvantEnvoi(adresse, options);
    if (fauteLocale) throw new Error(fauteLocale);
    const entetes = new Headers(options.headers);
    if (options.method !== 'GET') ajouterCsrf(entetes);
    const lecture = options.method === 'GET';
    const epoque = epoqueLectures;
    const envoi = { ...options, headers: entetes, credentials: 'same-origin' };
    const lancer = () => lecture ? lireEnCommun(adresse, BASE + adresse, envoi) : envoyerAvecJeton(BASE + adresse, envoi);
    const reponse = await ${renouveler ? 'avecSession(lancer)' : 'lancer()'};
    if (reponse.status === 404 && lecture) return actuelle;
    ${renouveler ? '' : "if (reponse.status === 401) throw refusDuServeur('Connectez-vous pour continuer.', 401);"}
    if (!reponse.ok) {
      const corps = await reponse.json().catch(() => null);
      throw refusDuServeur(typeof corps?.erreur === 'string' && corps.erreur !== '' ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : PAS_DE_REPONSE, reponse.status);
    }
    if (!lecture) oublier(adresse, options.method ?? 'POST');
    const texte = await reponse.text();
    if (fins !== finsDeSession) return depassee({ temoin }, actuelle);
    if (texte === '') return actuelle;
    const valeur = JSON.parse(texte);
    if (Array.isArray(actuelle) && !Array.isArray(valeur)) return actuelle;
    if (lecture && seGarde(reponse) && epoque === epoqueLectures) garder(adresse, valeur, texte);
    return valeur;
  } catch (erreur) {
    if (fins !== finsDeSession && !(erreur?.statut === 401)) return depassee({ temoin }, actuelle);
    const raison = raisonDe(erreur);
    // L'envoi dont dépend la suite d'un événement : elle ne s'exécute pas s'il est refusé.
    noterRefus(temoin, raison, erreur?.statut ?? null);
    if (${renouveler ? 'erreur instanceof SessionFinie && erreur.dejaDite' : 'false'}) return actuelle;
    dire(raison === PAS_DE_REPONSE ? REESSAYER() : raison, 'erreur', undefined, temoin);
    return actuelle;
  }
}
async function telecharger(adresse, id, options) {
  const fins = finsDeSession;
  try {
    if (await sortieBloque()) throw refusDuServeur('Connectez-vous pour continuer.', 401);
    const lancer = () => fetch(BASE + adresseSure(avecId(adresse, id)) + '/bon', { method: 'GET', credentials: 'same-origin' });
    const reponse = await ${renouveler ? 'avecSession(lancer)' : 'lancer()'};
    ${renouveler ? '' : "if (reponse.status === 401) throw refusDuServeur('Connectez-vous pour continuer.', 401);"}
    if (!reponse.ok) {
      const corps = await reponse.json().catch(() => null);
      throw refusDuServeur(typeof corps?.erreur === 'string' && corps.erreur !== '' ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : PAS_DE_REPONSE, reponse.status);
    }
    const nom = /filename="([^"]+)"/.exec(reponse.headers.get('Content-Disposition') ?? '')?.[1] ?? 'document.pdf';
    const contenu = await reponse.blob();
    if (fins !== finsDeSession) return depassee(options);
    const adresseFichier = URL.createObjectURL(contenu);
    const lien = document.createElement('a'); lien.href = adresseFichier; lien.download = nom;
    document.body.append(lien); lien.click(); lien.remove();
    setTimeout(() => URL.revokeObjectURL(adresseFichier), 10000);
  } catch (erreur) {
    const raison = raisonDe(erreur);
    noterRefus(options?.temoin, raison, erreur?.statut ?? null);
    if (${renouveler ? 'erreur instanceof SessionFinie && erreur.dejaDite' : 'false'}) return;
    dire(raison === PAS_DE_REPONSE ? REESSAYER() : raison, 'erreur', undefined, options?.temoin);
  }
}
export const serveur = {
  raison: () => derniereRaison,
  statut: () => dernierStatut,
  echecs: () => echecs,
  lire: (adresse, actuelle, options) => ${sources ? "options?.source ? appelerSource(adresse, { method: 'GET' }, actuelle, options) : " : ''}appeler(adresse, { method: 'GET' }, actuelle, options?.temoin),
  // Sans identifiant (une page pas encore remplie), il n'y a rien à lire : la valeur actuelle reste.
  lireUn: (adresse, id, actuelle, options) => ${sources ? "options?.source ? appelerSource(avecId(adresse, id), { method: 'GET' }, actuelle, options) : " : ''}(id === null || id === undefined || id === '' ? Promise.resolve(actuelle) : appeler(avecId(adresse, id), { method: 'GET' }, actuelle, options?.temoin)),
  envoyer: async (adresse, donnees, actuelle, options) => {
    // « options.entetes » : le jeton du contrôle anti-robots, vers une route « avec verification humaine ».
    const requete = { method: 'POST', headers: { 'Content-Type': 'application/json', ...(options?.entetes ?? {}) }, body: JSON.stringify(${sources ? 'versLaSource(await preparer(donnees), options)' : 'await preparer(donnees)'}) };
    return ${sources ? 'options?.source ? appelerSource(adresse, requete, actuelle, options) : ' : ''}appeler(adresse, requete, actuelle, options?.temoin);
  },
  ${sources ? `// « avec confirmation = … » : ce que l'API demande dans le corps de la suppression.
  supprimer: async (adresse, id, options, donnees) => {
    const requete = { method: 'DELETE', ...(donnees === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(versLaSource(await preparer(donnees), options)) }) };
    return options?.source ? appelerSource(options.seul ? adresse : avecId(adresse, id), requete, undefined, options) : appeler(avecId(adresse, id), requete, undefined, options?.temoin);
  },` : "supprimer: (adresse, id, options) => appeler(avecId(adresse, id), { method: 'DELETE' }, undefined, options?.temoin),"}
  modifier: async (adresse, id, donnees, options) => {
    const requete = { method: ${sources ? "options?.source && options.remplacement ? 'PUT' : 'PATCH'" : "'PATCH'"}, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(${sources ? 'versLaSource(await preparer(donnees), options)' : 'await preparer(donnees)'}) };
    return ${sources ? 'options?.source ? appelerSource(options.seul ? adresse : avecId(adresse, id), requete, undefined, options) : ' : ''}appeler(avecId(adresse, id), requete, undefined, options?.temoin);
  },
  telecharger,${suites ? '\n  recevoir: recevoirDeLaSource,' : ''}${sources ? '\n  telechargerDeLaSource,' : ''}
  // « calcul proches = les 5 plus proches de … parmi article » : relu 300 ms après le dernier changement du texte ;
  // seule la réponse de la dernière demande est posée.
  prochesHumalis: (cle, adresse, texte, nombre, poser) => {
    const avant = recherchesSens.get(cle);
    clearTimeout(avant?.minuterie);
    const tour = (avant?.tour ?? 0) + 1;
    const cherche = String(texte ?? '').trim();
    if (!cherche) { recherchesSens.set(cle, { tour }); poser([]); return; }
    const minuterie = setTimeout(async () => {
      const liste = await appeler(adresse + '/proches?texte=' + encodeURIComponent(cherche) + '&nombre=' + nombre, { method: 'GET' }, []);
      if (recherchesSens.get(cle)?.tour === tour) poser(Array.isArray(liste) ? liste : []);
    }, 300);
    recherchesSens.set(cle, { tour, minuterie });
  },
};
const recherchesSens = new Map();
`;
}

const SESSION = String.raw`
const BASE_AUTH = BASE_SESSION;
const CREDENTIALS_AUTH = 'CREDENTIALS_SESSION';
const personne = signal(null), pret = signal(false);
export const utilisateur = {
  get personne() { return personne.v; },
  get pret() { return pret.v; },
  get connecte() { return personne.v !== null; },
  get admin() { return personne.v?.role === 'admin'; },
  seConnecter: connecter(seConnecter), ouvrirSession: connecter(ouvrirSession), seConnecterAvecGoogle: connecter(seConnecterAvecGoogle), seConnecterAvecApple: connecter(seConnecterAvecApple), changerMotDePasse, inviter, changerRole, changerCompte, activerNotifications, demanderIa, demanderIaAvec, imageEnvoyee, payer,
  demanderLienMotDePasse, choisirMotDePasse, seDeconnecter, supprimerMonCompte, creerMonCompte, confirmerMonAdresse,
};
function entetesSession() { return ajouterCsrf(new Headers({ 'Content-Type': 'application/json', 'Accept-Language': langueDesRequetes() })); }
function refuser(texte, dansUnEssai, statut) {
  if (dansUnEssai) throw refusDuServeur(texte, statut ?? null);
  dire(texte, 'erreur'); return false;
}
/**
 * Une déconnexion que le serveur n'a pas entendue (sans réseau, en panne) : son cookie vit encore, et lui seul peut l'effacer. Ce repère,
 * commun aux onglets, la fait rejouer dès qu'il répond ; en attendant, personne n'est connecté ici.
 */
const SORTIE = 'humalis:sortie-en-attente';
let sortieNotee = false, sortieEnCours = null, essaisDeSortie = 0, minuterieDeSortie, connexions = 0;
function sortieEnAttente() { try { return localStorage.getItem(SORTIE) === '1'; } catch { return sortieNotee; } }
function noterSortie(oui) {
  sortieNotee = oui;
  if (!oui) { clearTimeout(minuterieDeSortie); essaisDeSortie = 0; }
  try { if (oui) localStorage.setItem(SORTIE, '1'); else localStorage.removeItem(SORTIE); } catch { /* La mémoire suffit. */ }
}
/** Vrai quand le serveur a fermé la session, ou dit qu'il n'y en a plus. Sinon il est redemandé, de moins en moins souvent. */
function finirLaSortie() {
  sortieEnCours ??= (async () => {
    clearTimeout(minuterieDeSortie);
    let finie = false;
    try {
      const lancer = () => envoyerAvecJeton(BASE_AUTH + '/auth/logout', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH });
      const reponse = await SORTIE_SESSION;
      finie = reponse.status < 500 && reponse.status !== 408 && reponse.status !== 429;
    } catch (erreur) { finie = !(ERREUR_SORTIE); }
    if (finie) noterSortie(false);
    else {
      minuterieDeSortie = setTimeout(() => { if (sortieEnAttente() && connexions === 0) void relireSession(); }, Math.min(3000 * 2 ** essaisDeSortie++, 60000));
      minuterieDeSortie?.unref?.();
    }
    return finie;
  })().finally(() => { sortieEnCours = null; });
  return sortieEnCours;
}
sortieBloque = async () => sortieEnAttente() && !(await finirLaSortie());
/** Une connexion passe après la sortie d'avant : rejouée ensuite, celle-ci fermerait la session neuve. */
function connecter(faire) {
  return async (...valeurs) => {
    if (sortieEnAttente()) await finirLaSortie();
    connexions++;
    try { return await faire(...valeurs); } finally { connexions--; }
  };
}
/** Le serveur vient d'ouvrir une session : une sortie encore en attente parlait de celle d'avant. */
async function sessionNeuve() { noterSortie(false); await relireSession(); void reprendreNotifications(); }

/** Les autres onglets de ce site : ils partagent le cookie, ils suivent la sortie et le changement de compte. */
const canalDeSession = globalThis.document && typeof BroadcastChannel === 'function' ? new BroadcastChannel('humalis:session') : null;
canalDeSession?.unref?.();
if (canalDeSession) canalDeSession.onmessage = ({ data }) => {
  if (data !== 'sortie') { void relireSession({ doux: true, recue: true }); return; }
  globalThis.dispatchEvent?.(new CustomEvent('humalis:deconnexion'));
  personne.v = null;
  globalThis.dispatchEvent?.(new CustomEvent('humalis:session', { detail: null }));
  void relireSession({ recue: true });
};
/**
 * Quelqu'un est connecté et la page passe derrière : elle devient transparente, l'aperçu des onglets et des applications ouvertes ne montre
 * rien d'elle. La saisie en cours et la place dans la page ne bougent pas.
 */
const voilees = new Map();
globalThis.document?.addEventListener?.('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && personne.v !== null) {
    // Une fenêtre ouverte se dessine au-dessus de tout : elle se couvre à part.
    for (const e of [document.documentElement, ...document.querySelectorAll('dialog[open], [popover]')]) if (!voilees.has(e)) { voilees.set(e, e.style.opacity); e.style.opacity = '0'; }
  } else { for (const [e, avant] of voilees) e.style.opacity = avant; voilees.clear(); }
});
let derniereLecture = 0;
// Un onglet resté derrière a pu manquer une annonce (gelé par le navigateur) : au retour, il demande qui est là.
globalThis.document?.addEventListener?.('visibilitychange', () => {
  if (document.visibilityState === 'visible' && pret.v && connexions === 0 && (personne.v || sortieEnAttente()) && Date.now() - derniereLecture > 5000) void relireSession({ doux: true });
});
globalThis.addEventListener?.('online', () => { if (sortieEnAttente() && connexions === 0) void relireSession(); });

/** Une erreur du serveur, ou la page d'un portail Wi-Fi à sa place, ne dit pas qui est là : la question se repose, au lieu de prendre la personne pour sortie. */
async function avecPatience(demander, sansFin) {
  for (let essai = 0; ; essai++) {
    const reponse = await demander();
    const muet = reponse.status >= 500 || (reponse.ok && /\bhtml\b/i.test(reponse.headers?.get?.('content-type') ?? ''));
    if (!muet || (essai >= 3 && !sansFin)) return reponse;
    if (essai === 1) dire(REESSAYER(), 'erreur');
    await new Promise((fin) => setTimeout(fin, [300, 1000, 3000, 8000][Math.min(essai, 3)]));
  }
}

/** « doux » : la page est déjà montrée, une coupure n'en chasse personne. « recue » : un autre onglet l'a dit, il n'est pas prévenu à son tour. */
export async function relireSession({ doux = false, recue = false, sortie = false } = {}) {
  const ici = personne.v?.id ?? null, avant = ici ?? compteVu, connue = pret.v;
  derniereLecture = Date.now();
  let lue = null, sansReponse = false;
  if (!sortieEnAttente() || (!sortie && connexions === 0 && await finirLaSortie())) {
    try {
      const lancer = () => fetch(BASE_AUTH + '/auth/me', { credentials: CREDENTIALS_AUTH, cache: 'no-store' });
      const reponse = await (doux ? LIRE_SESSION : avecPatience(() => LIRE_SESSION, false));
      if (doux && reponse.status >= 500) return;
      sansReponse = reponse.status >= 500;
      const corps = reponse.ok ? await reponse.json() : null;
      lue = corps?.data?.id !== undefined ? corps.data : null;
    } catch (erreur) {
      if (doux && erreur?.statut !== 401) return;
      sansReponse = erreur?.statut !== 401;
      if (MESSAGE_EXPIRATION) dire(erreur.message, 'avertissement');
    }
    // La personne est sortie pendant la lecture : cette réponse parle de la session d'avant.
    if (sortieEnAttente()) { lue = null; sansReponse = false; }
  }
  // La même personne : rien ne se redessine.
  if (!doux || JSON.stringify(lue) !== JSON.stringify(personne.v)) personne.v = lue;
  const apres = personne.v?.id ?? null;
  if (apres !== ici) oublierSessionLectures();
  // Un autre compte que celui d'avant, même avant un rechargement de la page : ce qui était à l'ancien s'efface.
  if (avant !== null && String(apres) !== String(avant)) finirDonneesPrivees();
  // Le serveur n'a pas répondu (page ouverte hors ligne) : personne n'est sorti, la mémoire des agents sur l'appareil reste.
  if (!sansReponse) verifierProprietaireAgents(apres);
  if (apres !== null) noterCompte(String(apres));
  globalThis.dispatchEvent?.(Object.assign(new CustomEvent('humalis:session', { detail: apres }), { sansReponse }));
  if (TRACER_SESSION && personne.v) tracer(true);
  pret.v = true;
  if (connue && !recue && !sortie && apres !== ici) canalDeSession?.postMessage('compte');
}
/**
 * « ouvrir la session avec reponse » : les cookies de la réponse font la session, elle est relue. Quand le compte est encore
 * celui d'avant (ou qu'on ne sait pas qui c'était), le jeton de la réponse dit à qui elle est : un cookie bloqué par le
 * navigateur laisserait la session d'avant, et ce n'est pas un succès.
 */
async function ouvrirSession(jeton, dansUnEssai = false) {
  const avant = pret.v ? personne.v?.id ?? null : undefined, attendait = sortieEnAttente();
  await sessionNeuve();
  const id = personne.v?.id ?? null;
  let ouverte = id !== null && avant !== undefined && String(id) !== String(avant);
  if (id !== null && !ouverte) {
    const compte = await compteDuJeton(jeton);
    // Sans jeton lisible, seule une session d'avant connue fait douter.
    ouverte = compte === null ? avant === undefined : compte === String(id);
  }
  // Le cookie d'avant est resté : la sortie attendue l'attend toujours, et cette personne n'est pas là.
  if (!ouverte && attendait) { noterSortie(true); await relireSession({ sortie: true }); }
  return ouverte || refuser("La session n'a pas pu s'ouvrir.", dansUnEssai);
}
async function compteDuJeton(jeton) {
  if (typeof jeton !== 'string' || !jeton) return null;
  try {
    const reponse = await fetch(BASE_AUTH + '/auth/me', { credentials: 'omit', cache: 'no-store', headers: { Authorization: 'Bearer ' + jeton } });
    const id = reponse.ok ? (await reponse.json())?.data?.id : undefined;
    return id === undefined || id === null ? null : String(id);
  } catch { return null; }
}
async function seConnecter(email, motDePasse, dansUnEssai = false) {
  let reponse;
  try {
    reponse = await envoyerAvecJeton(BASE_AUTH + '/auth/login', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify({ email, password: motDePasse }) });
  } catch { return refuser(REESSAYER(), dansUnEssai); }
  if (reponse.status === 429) return refuser('Trop de tentatives de connexion. Réessayez dans quelques minutes.', dansUnEssai, reponse.status);
  if (!reponse.ok) return refuser('Email ou mot de passe incorrect.', dansUnEssai, reponse.status);
  ETAPE_CODE
  await sessionNeuve(); return true;
}
/**
 * « se connecter avec google par "auth/externe" de la source "…" » : les routes d'une API existante, sous ce préfixe. Les identifiants
 * de client (GET fournisseurs), le nonce émis par le serveur (POST nonce, à usage unique) ; le jeton repart avec le code d'invitation.
 */
const prefixeExterne = (externe) => BASE_AUTH + '/' + String(externe.prefixe).replace(/^\/+|\/+$/g, '');
async function clientExterne(externe, fournisseur) {
  const reponse = await fetch(prefixeExterne(externe) + '/fournisseurs', { credentials: CREDENTIALS_AUTH });
  const lu = reponse.ok ? await reponse.json().catch(() => null) : null;
  return lu?.disponible ? lu[fournisseur]?.web ?? null : null;
}
async function nonceExterne(externe, nonRegle, dansUnEssai) {
  let reponse;
  try { reponse = await fetch(prefixeExterne(externe) + '/nonce', { method: 'POST', credentials: CREDENTIALS_AUTH }); }
  catch { return refuser(REESSAYER(), dansUnEssai); }
  const corps = await reponse.json().catch(() => null);
  if (reponse.status === 429) return refuser('Trop de tentatives de connexion. Réessayez dans quelques minutes.', dansUnEssai, reponse.status);
  if (!reponse.ok || typeof corps?.nonce !== 'string') return refuser(typeof corps?.message === 'string' && corps.message !== '' ? corps.message : nonRegle, dansUnEssai, reponse.status);
  return corps.nonce;
}
/** La raison d'un refus, telle que le serveur l'écrit (« erreur », ou « message » d'une API), en phrase. */
function raisonDuRefus(corps, sinon) {
  const lue = typeof corps?.erreur === 'string' && corps.erreur !== '' ? corps.erreur : typeof corps?.message === 'string' && corps.message !== '' ? corps.message : sinon;
  return lue.charAt(0).toUpperCase() + lue.slice(1).replace(/\.$/, '') + '.';
}
async function seConnecterAvecGoogle(dansUnEssai = false, externe) {
  let clientId = null;
  try {
    if (externe) clientId = await clientExterne(externe, 'google');
    else {
      const reponse = await fetch(BASE_AUTH + '/auth/google', { credentials: CREDENTIALS_AUTH });
      clientId = reponse.ok ? (await reponse.json()).clientId ?? null : null;
    }
  } catch { return refuser(REESSAYER(), dansUnEssai); }
  if (!clientId) return refuser("La connexion avec Google n'est pas encore réglée sur le serveur.", dansUnEssai);
  const nonce = externe ? await nonceExterne(externe, "La connexion avec Google n'est pas encore réglée sur le serveur.", dansUnEssai) : crypto.randomUUID(), etat = crypto.randomUUID();
  if (nonce === false) return false;
  const parametres = new URLSearchParams({ client_id: clientId, redirect_uri: window.location.origin + '/auth-google.html', response_type: 'id_token', scope: 'openid email', nonce, state: etat, prompt: 'select_account' });
  const canal = new BroadcastChannel('humalis-google');
  const fenetre = window.open('https://accounts.google.com/o/oauth2/v2/auth?' + parametres, 'humalis-google', 'width=480,height=640');
  if (!fenetre) { canal.close(); return refuser('La fenêtre de Google a été bloquée : autorisez les fenêtres pour ce site, puis réessayez.', dansUnEssai); }
  const jeton = await new Promise((resoudre) => {
    // Fermée par la personne : la connexion s'arrête, les boutons reviennent. Le navigateur peut dire « fermée » d'une fenêtre qu'il isole :
    // seule compte celle d'où la personne est revenue, depuis une seconde et demie.
    let revenue = 0;
    const guet = setInterval(() => { revenue = fenetre.closed && document.hasFocus() ? revenue + 1 : 0; if (revenue >= 3) finir(null); }, 500);
    const fin = setTimeout(() => finir(null), 180000);
    function finir(recu) { clearTimeout(fin); clearInterval(guet); resoudre(recu); }
    canal.onmessage = (evenement) => {
      if (evenement.data?.etat === etat) finir(evenement.data.idToken ?? null);
    };
  });
  canal.close();
  if (!jeton) return refuser('La connexion avec Google a été annulée.', dansUnEssai);
  let reponse;
  try {
    reponse = await envoyerAvecJeton(externe ? prefixeExterne(externe) + '/google' : BASE_AUTH + '/auth/google', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify({ idToken: jeton, nonce, ...(externe?.code ? { code: String(externe.code) } : {})DIT_ETAPE }) });
  } catch { return refuser(REESSAYER(), dansUnEssai); }
  if (reponse.status === 429) return refuser('Trop de tentatives de connexion. Réessayez dans quelques minutes.', dansUnEssai, reponse.status);
  if (!reponse.ok) return refuser(raisonDuRefus(await reponse.json().catch(() => null), 'la connexion avec Google a été refusée'), dansUnEssai, reponse.status);
  ETAPE_CODE
  await sessionNeuve(); return true;
}
function chargerApple() {
  if (window.AppleID) return Promise.resolve(true);
  return new Promise((resoudre) => {
    const script = document.createElement('script');
    script.src = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/fr_FR/appleid.auth.js';
    script.onload = () => resoudre(true);
    script.onerror = () => resoudre(false);
    document.head.appendChild(script);
  });
}
async function seConnecterAvecApple(dansUnEssai = false, externe) {
  let clientId = null;
  try {
    if (externe) clientId = await clientExterne(externe, 'apple');
    else {
      const reponse = await fetch(BASE_AUTH + '/auth/apple', { credentials: CREDENTIALS_AUTH });
      clientId = reponse.ok ? (await reponse.json()).clientId ?? null : null;
    }
  } catch { return refuser(REESSAYER(), dansUnEssai); }
  if (!clientId) return refuser("La connexion avec Apple n'est pas encore réglée sur le serveur.", dansUnEssai);
  if (!(await chargerApple())) return refuser("La fenêtre d'Apple n'a pas pu s'ouvrir. Réessayez dans un instant.", dansUnEssai);
  const nonce = externe ? await nonceExterne(externe, "La connexion avec Apple n'est pas encore réglée sur le serveur.", dansUnEssai) : crypto.randomUUID(), etat = crypto.randomUUID();
  if (nonce === false) return false;
  let jeton = null;
  try {
    window.AppleID.auth.init({ clientId, scope: 'email', redirectURI: window.location.origin + '/', state: etat, nonce, usePopup: true });
    const resultat = await window.AppleID.auth.signIn();
    if (resultat?.authorization?.state === etat) jeton = resultat.authorization.id_token ?? null;
  } catch { jeton = null; }
  if (!jeton) return refuser('La connexion avec Apple a été annulée.', dansUnEssai);
  let reponse;
  try {
    reponse = await envoyerAvecJeton(externe ? prefixeExterne(externe) + '/apple' : BASE_AUTH + '/auth/apple', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify({ idToken: jeton, nonce, ...(externe?.code ? { code: String(externe.code) } : {})DIT_ETAPE }) });
  } catch { return refuser(REESSAYER(), dansUnEssai); }
  if (reponse.status === 429) return refuser('Trop de tentatives de connexion. Réessayez dans quelques minutes.', dansUnEssai, reponse.status);
  if (!reponse.ok) return refuser(raisonDuRefus(await reponse.json().catch(() => null), 'la connexion avec Apple a été refusée'), dansUnEssai, reponse.status);
  ETAPE_CODE
  await sessionNeuve(); return true;
}
async function envoyerAuCompte(chemin, donnees, dansUnEssai, sansRaison) {
  let reponse;
  try { reponse = await envoyerAvecJeton(BASE_AUTH + chemin, { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify(donnees) }); }
  catch { return refuser(REESSAYER(), dansUnEssai); }
  if (reponse.status === 429) return refuser('Trop de tentatives. Réessayez dans quelques minutes.', dansUnEssai, reponse.status);
  if (reponse.status === 401) return refuser('Connectez-vous pour continuer.', dansUnEssai, reponse.status);
  if (!reponse.ok) {
    const corps = await reponse.json().catch(() => null), raison = corps?.erreur;
    return refuser(raison ? raison.charAt(0).toUpperCase() + raison.slice(1) + '.' : sansRaison, dansUnEssai, reponse.status);
  }
  return true;
}
function inviter(email, role, dansUnEssai = false, groupes, champs) { return envoyerAuCompte('/auth/invitations', { email, role, groupes, champs }, dansUnEssai, "L'invitation n'est pas partie."); }
function changerCompte(id, champs, dansUnEssai = false) { return envoyerAuCompte('/auth/comptes/' + encodeURIComponent(id) + '/champs', champs, dansUnEssai, "Ce compte n'a pas changé."); }
async function payer(adresse, id, dansUnEssai = false) {
  let reponse;
  try { reponse = await envoyerAvecJeton(BASE_AUTH + adresseSure(avecId(adresse, id)), { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify({ retour: location.pathname }) }); }
  catch { return refuser(REESSAYER(), dansUnEssai); }
  const corps = await reponse.json().catch(() => null);
  if (!reponse.ok || typeof corps?.url !== 'string' || !corps.url) return refuser(corps?.erreur ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : "Le paiement n'a pas pu commencer.", dansUnEssai, reponse.status);
  const urlPaiement = corps.url.trim();
  if (!/^https:\/\/[^/\s]|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(urlPaiement)) return refuser("Le paiement n'a pas pu s'ouvrir.", dansUnEssai, 502);
  location.assign(urlPaiement);
  return true;
}
// « ia » : une IA nommée du serveur (« demander a ia "rapide" … ») ; sans nom, l'IA sans nom.
function demanderIa(question, surTexte, dansUnEssai = false, ia) {
  return demanderIaAvec({ question, ...(ia ? { ia } : {}) }, surTexte, dansUnEssai);
}
// Une image jointe (« avec l'image photo ») : une photo prise ou un fichier choisi, une adresse data:, ou une image du
// site (la même origine) ; 5 Mo au plus, JPEG, PNG, WebP ou GIF. Le serveur revérifie ses octets.
const TYPES_IMAGE_IA = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
async function imageEnvoyee(valeur, dansUnEssai = false) {
  let fichier = valeur?.brut instanceof Blob ? valeur.brut : valeur;
  if (typeof fichier === 'string' && !fichier.startsWith('data:')) {
    let adresse;
    try { adresse = new URL(fichier, location.href); } catch { adresse = null; }
    if (!adresse || adresse.origin !== location.origin) { refuser("Cette image ne peut pas être jointe : elle n'est pas sur ce site.", dansUnEssai); return null; }
    try { fichier = await (await fetch(adresse.href)).blob(); } catch { refuser("Cette image n'a pas pu être lue.", dansUnEssai); return null; }
  }
  if (typeof fichier === 'string') {
    const m = /^data:([^;,]+);base64,(.*)$/s.exec(fichier);
    if (!m) { refuser("Cette image n'est pas lisible.", dansUnEssai); return null; }
    return { type: m[1], donnees: m[2] };
  }
  if (!(fichier instanceof Blob)) { refuser('Aucune image à joindre.', dansUnEssai); return null; }
  if (!TYPES_IMAGE_IA.includes(fichier.type)) { refuser("L'image doit être une image JPEG, PNG, WebP ou GIF.", dansUnEssai); return null; }
  if (fichier.size > 5 * 1024 * 1024) { refuser("L'image dépasse 5 Mo.", dansUnEssai); return null; }
  const octets = new Uint8Array(await fichier.arrayBuffer());
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return { type: fichier.type, donnees: btoa(binaire) };
}
// La question à l'IA, et ce que la page joint : la forme d'une fiche (« comme »), une image, ou un « classer ».
// Un texte arrive au fil de l'eau ({ t }) ; une fiche ou une étiquette, vérifiée par le serveur, d'un coup ({ v }).
async function demanderIaAvec(corps, surTexte, dansUnEssai = false) {
  let reponse;
  try { reponse = await envoyerAvecJeton(BASE_AUTH + '/auth/ia', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify(corps) }); }
  catch { return refuser(REESSAYER(), dansUnEssai); }
  if (!reponse.ok || !reponse.body) {
    const corps = await reponse.json().catch(() => null);
    return refuser(corps?.erreur ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : "L'IA n'a pas répondu.", dansUnEssai, reponse.status);
  }
  let texte = '', reste = '';
  const decodeur = new TextDecoder();
  const lecteur = reponse.body.getReader();
  for (;;) {
    const { value, done } = await lecteur.read();
    if (done) return true;
    reste += decodeur.decode(value, { stream: true });
    const blocs = reste.split('\n\n');
    reste = blocs.pop() ?? '';
    for (const bloc of blocs) {
      const message = JSON.parse(bloc.replace(/^data: /, ''));
      if (message.erreur) return refuser(message.erreur, dansUnEssai);
      if ('v' in message) { surTexte(message.v); continue; }
      texte += message.t ?? '';
      surTexte(texte);
    }
  }
}
// Le service worker actif : register() rend la main dès que l'installation commence, et s'abonner avant est refusé
// (« no active Service Worker » dans Chromium au premier clic).
async function travailleurActif(enregistrement) {
  const enCours = enregistrement.active ? null : enregistrement.installing ?? enregistrement.waiting;
  if (enCours) await new Promise((fini) => {
    const voir = () => { if (enCours.state === 'activated' || enCours.state === 'redundant') { enCours.removeEventListener('statechange', voir); fini(); } };
    enCours.addEventListener('statechange', voir);
    voir();
  });
  return enregistrement;
}
async function activerNotifications(dansUnEssai = false) {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return refuser('Cet appareil ne reçoit pas les notifications.', dansUnEssai);
  if ((await Notification.requestPermission()) !== 'granted') return refuser('Les notifications sont refusées sur cet appareil.', dansUnEssai);
  const { cle } = await (await fetch(BASE_AUTH + '/auth/appareils/cle')).json();
  if (!cle) return refuser('Les notifications ne sont pas réglées sur ce serveur.', dansUnEssai);
  const brut = atob(cle.replace(/-/g, '+').replace(/_/g, '/'));
  let abonnement;
  try {
    const travailleur = await travailleurActif(await navigator.serviceWorker.register('/humalis/notifications.js'));
    abonnement = await travailleur.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(brut, (c) => c.charCodeAt(0)) });
  } catch {
    return refuser("Cet appareil n'a pas pu s'abonner aux notifications.", dansUnEssai);
  }
  const inscrit = await envoyerAuCompte('/auth/appareils', { web: abonnement.toJSON() }, dansUnEssai, "Cet appareil n'a pas été inscrit.");
  if (inscrit === true) try { localStorage.setItem(NOTIFIE, String(personne.v?.id ?? '')); } catch { /* Le stockage peut être interdit. */ }
  return inscrit;
}
const NOTIFIE = 'humalis:notifications';
/** Le serveur oublie cet appareil avec la session. La même personne revient : il est réinscrit en silence ; une autre choisit pour elle. */
async function reprendreNotifications() {
  try {
    if (!personne.v?.id || localStorage.getItem(NOTIFIE) !== String(personne.v.id) || globalThis.Notification?.permission !== 'granted') return;
    const abonnement = await (await navigator.serviceWorker.getRegistration('/humalis/notifications.js'))?.pushManager.getSubscription();
    if (abonnement) await envoyerAvecJeton(BASE_AUTH + '/auth/appareils', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify({ web: abonnement.toJSON() }) });
  } catch { /* La personne peut toujours les activer elle-même. */ }
}
function changerRole(id, role, dansUnEssai = false) { return envoyerAuCompte('/auth/comptes/' + encodeURIComponent(id) + '/role', { role }, dansUnEssai, "Le rôle n'a pas changé."); }
function demanderLienMotDePasse(email, dansUnEssai = false) { return envoyerAuCompte('/auth/forgot-password', { email }, dansUnEssai, "Cette adresse e-mail n'est pas valable."); }
async function choisirMotDePasse(nouveau, dansUnEssai = false) {
  const jeton = new URLSearchParams(window.location.hash.slice(1)).get('jeton') ?? '';
  const fait = await envoyerAuCompte('/auth/reset-password', { token: jeton, password: nouveau }, dansUnEssai, "Ce lien n'est plus valable. Demandez-en un nouveau.");
  if (fait) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return fait;
}
// « creer mon compte » : un lien de confirmation part par e-mail ; la réponse est la même que l'adresse ait un compte ou non.
function creerMonCompte(email, motDePasse, champs, dansUnEssai = false) { return envoyerAuCompte('/auth/inscription', { email, motDePasse, champs }, dansUnEssai, "Le compte n'a pas été créé."); }
// « confirmer mon adresse » : le jeton vient de l'adresse du lien reçu (#jeton=…), puis il en disparaît.
async function confirmerMonAdresse(dansUnEssai = false) {
  const jeton = new URLSearchParams(window.location.hash.slice(1)).get('jeton') ?? '';
  const fait = await envoyerAuCompte('/auth/confirmation', { jeton }, dansUnEssai, "Ce lien de confirmation n'est plus valable : inscrivez-vous de nouveau.");
  if (fait) window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return fait;
}
async function changerMotDePasse(actuel, nouveau, dansUnEssai = false) {
  let reponse;
  try { const lancer = () => envoyerAvecJeton(BASE_AUTH + '/auth/mot-de-passe', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify({ actuel, nouveau }) }); reponse = await CHANGER_SESSION; }
  catch (erreur) { return refuser(ERREUR_CHANGER, dansUnEssai); }
  if (reponse.status === 429) return refuser('Trop de tentatives. Réessayez dans quelques minutes.', dansUnEssai, reponse.status);
  if (!reponse.ok) {
    const corps = await reponse.json().catch(() => null), raison = corps?.erreur ?? "le mot de passe n'a pas été changé";
  CODE_MOT_DE_PASSE
    return refuser(raison.charAt(0).toUpperCase() + raison.slice(1) + '.', dansUnEssai, reponse.status);
  }
  return true;
}
// « supprimer mon compte » : réussie, la session se ferme comme avec « se deconnecter ».
async function supprimerMonCompte(motDePasse, dansUnEssai = false) {
  let reponse;
  try { const lancer = () => envoyerAvecJeton(BASE_AUTH + '/auth/suppression-compte', { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify(motDePasse === undefined ? {} : { motDePasse }) }); reponse = await SUPPRIMER_SESSION; }
  catch (erreur) { return refuser(ERREUR_SUPPRIMER, dansUnEssai); }
  if (reponse.status === 429) return refuser('Trop de tentatives. Réessayez dans quelques minutes.', dansUnEssai, reponse.status);
  if (!reponse.ok) {
    const corps = await reponse.json().catch(() => null), raison = corps?.erreur ?? "le compte n'a pas été supprimé";
    return refuser(raison.charAt(0).toUpperCase() + raison.slice(1) + '.', dansUnEssai, reponse.status);
  }
  SUPPRIME_TRACE
  // Les données locales de ce compte quittent l'appareil, puis la session se ferme.
  globalThis.dispatchEvent?.(new CustomEvent('humalis:compte-supprime', { detail: personne.v?.id ?? null }));
  globalThis.dispatchEvent?.(new CustomEvent('humalis:deconnexion'));
  canalDeSession?.postMessage('sortie');
  await relireSession();
  return true;
}
async function seDeconnecter() {
  SORTIE_TRACE
  noterSortie(true);
  globalThis.dispatchEvent?.(new CustomEvent('humalis:deconnexion'));
  canalDeSession?.postMessage('sortie');
  if (!(await finirLaSortie())) dire("La déconnexion n'est pas finie : le serveur ne répond pas. Elle se terminera toute seule dès qu'il répondra.", 'avertissement');
  await relireSession({ sortie: true });
}
`;

/** Ce que l'API répond avant une action sensible : 403 et ce code (voir « preuve » dans compte-securise.js). */
const preuveJs = (attendue: boolean): string => attendue
  ? "const preuveDemandee = (statut, corps) => statut === 403 && corps?.code === 'preuve_recente_requise';\nlet preuve = null;\n"
  : 'const preuveDemandee = () => false, preuve = null;\n';

/** Les clés d'accès et le code à six chiffres : le module partagé, branché sur la session. */
const securiteSession = (source: SourceRI | undefined): string => `
const securite = creerCompteSecurise({ base: BASE_AUTH, credentials: CREDENTIALS_AUTH, entetes: entetesSession, relire: sessionNeuve, dire${source ? `, existante: true, raison: (corps) => suivre(corps, ${JSON.stringify(source.erreurDans)})` : ''} });
${source ? 'preuve = securite.preuve;\n' : ''}Object.assign(utilisateur, { seConnecterParCle: connecter(securite.seConnecterParCle), ajouterCle: securite.ajouterCle, activerDoubleAuthentification: securite.activer, signerDefi: securite.signerDefi });
`;

/** Ce que la synchronisation d'une donnée locale envoie : la même session que le reste, jamais un second renouvellement. */
function reseauLocal(renouveler: boolean): string {
  return String.raw`
async function appelLocal(chemin, options) {
  const lancer = () => (options.method === 'GET' ? fetch : envoyerAvecJeton)(BASE + chemin, { ...options, cache: 'no-store', credentials: 'same-origin' });
  let reponse;
  try { reponse = await ${renouveler ? 'avecSession(lancer)' : 'lancer()'}; }
  catch (erreur) { if (${renouveler ? 'erreur instanceof SessionFinie' : 'false'}) return { ok: false, statut: 401, corps: null }; throw erreur; }
  return { ok: reponse.ok, statut: reponse.status, corps: reponse.ok ? await reponse.json() : null };
}
export const reseauLocal = {
  lire: (chemin) => appelLocal(chemin, { method: 'GET' }),
  envoyer: (chemin, corps) => appelLocal(chemin, { method: 'POST', headers: ajouterCsrf(new Headers({ 'Content-Type': 'application/json' })), body: JSON.stringify(corps) }),
};
`;
}

/** « parler a agent » : flux SSE de l'agent, continuité de conversation et demandes d'accord. */
const AGENTS_SESSION = String.raw`
const AGENT_REPONSE_MAX = 250_000;
const AGENT_FLUX_MAX = 8_388_608;
const conversationsAgent = new Map();
// La variable de chaque agent (« dans reponse ») : la conclusion après un accord y arrive aussi.
const rappelsAgent = new Map();
const accordsMontres = new Set();
// Les flux en cours (questions, suites après un accord) et l'époque de la session : la déconnexion les coupe, et un
// flux d'une époque passée n'écrit plus rien (ni texte, ni identifiant de conversation, ni demande d'accord).
const fluxAgent = new Set();
let epoqueAgents = 0;
const ARRET_AGENT = Symbol('arrêt');
function majusculePhrase(texte) {
  const s = String(texte ?? '').trim();
  if (!s) return '';
  const cap = s.charAt(0).toUpperCase() + s.slice(1);
  return /[.!?…]$/.test(cap) ? cap : cap + '.';
}
// Déconnexion, session expirée ou autre compte : les conversations et les demandes d'accord de ce compte s'en vont.
function viderAgents() {
  epoqueAgents++;
  for (const arret of fluxAgent) arret.abort();
  fluxAgent.clear();
  conversationsAgent.clear();
  rappelsAgent.clear();
  accordsMontres.clear();
  if (typeof document !== 'undefined') document.querySelectorAll('.humalis-accords-agent').forEach((n) => n.remove());
}
globalThis.addEventListener?.('humalis:cache-session-vide', viderAgents);
// La page ouverte (ou rechargée), la personne connue : les demandes encore en attente de SON compte reviennent.
// Le serveur ne rend que celles qu'elle peut trancher (« ?pour=moi »), jamais celles d'un autre compte.
async function relireAccordsAgent() {
  for (const [route, agent] of ROUTES_AGENTS) {
    try {
      const reponse = await fetch(BASE_AUTH + route + '/accords?pour=moi', { credentials: CREDENTIALS_AUTH, cache: 'no-store' });
      if (!reponse.ok) continue;
      const liste = await reponse.json();
      if (Array.isArray(liste)) for (const accord of liste) if (accord && accord.agent === agent) afficherAccordAgent(route, accord);
    } catch { /* Sans réseau : les demandes reviendront à la prochaine ouverture. */ }
  }
}
globalThis.addEventListener?.('humalis:session', (e) => { if (e?.detail !== null && e?.detail !== undefined) void relireAccordsAgent(); });
// Le message d'une réponse refusée : celui du serveur s'il en donne un, sinon une phrase claire selon le statut.
function refusAgent(statut, corps) {
  if (typeof corps?.erreur === 'string' && corps.erreur) return majusculePhrase(corps.erreur);
  if (statut === 401) return 'Connectez-vous pour parler à cet agent.';
  if (statut === 403) return "Vous n'avez pas le droit de parler à cet agent.";
  if (statut === 429) return 'Trop de questions pour le moment. Réessayez dans un instant.';
  return "L'agent n'a pas répondu.";
}
// Lit le flux d'un agent (une question, ou la suite après un accord) : le texte au fil de l'eau, les demandes d'accord,
// l'identifiant de la conversation. Rend une erreur à dire, ou null quand le flux est allé jusqu'à sa fin.
async function lireFluxAgent(reponse, route, agent, surTexte, surDecision, epoque = epoqueAgents) {
  const cle = route + '|' + agent;
  let texte = '', reste = '', recuFin = false, octetsLus = 0;
  const decodeur = new TextDecoder();
  const lecteur = reponse.body.getReader();
  const traiterBloc = (bloc) => {
    const lignes = bloc.split(/\r?\n/).filter((l) => l.startsWith('data:'));
    if (lignes.length === 0) return null;
    const brut = lignes.map((l) => l.slice(5).trimStart()).join('\n');
    if (!brut || brut === '[DONE]') return null;
    let ev;
    try { ev = JSON.parse(brut); } catch { return null; }
    if (!ev || typeof ev !== 'object') return null;
    if (epoque !== epoqueAgents) return { arret: true };
    if (ev.erreur) return { erreur: majusculePhrase(ev.erreur) };
    if (ev.decision && typeof ev.decision === 'object') surDecision?.(ev.decision);
    if (typeof ev.conversation === 'string' && ev.conversation) conversationsAgent.set(cle, ev.conversation);
    if (ev.accord && typeof ev.accord === 'object') afficherAccordAgent(route, ev.accord);
    if (typeof ev.t === 'string' && ev.t) {
      if (texte.length + ev.t.length > AGENT_REPONSE_MAX) {
        texte += ev.t.slice(0, Math.max(0, AGENT_REPONSE_MAX - texte.length));
        surTexte(texte);
        return { coupe: true };
      }
      texte += ev.t;
      surTexte(texte);
    }
    if (ev.fin && typeof ev.fin === 'object') {
      recuFin = true;
      if (typeof ev.fin.conversation === 'string' && ev.fin.conversation) conversationsAgent.set(cle, ev.fin.conversation);
      if (ev.fin.raisonArret === 'trop-long') dire("La réponse de l'agent était trop longue : elle a été coupée.", 'avertissement');
    }
    return null;
  };
  for (;;) {
    let lu;
    try { lu = await lecteur.read(); } catch { return epoque !== epoqueAgents ? ARRET_AGENT : "La connexion avec l'agent a été interrompue."; }
    if (epoque !== epoqueAgents) { void lecteur.cancel().catch(() => {}); return ARRET_AGENT; }
    const { value, done } = lu;
    // Un flux sans fin, ou une ligne qui ne finit pas : la lecture s'arrête avant de remplir la mémoire.
    octetsLus += value?.length ?? 0;
    if (octetsLus > AGENT_FLUX_MAX) { void lecteur.cancel().catch(() => {}); return "La réponse de l'agent était trop longue : elle a été coupée."; }
    if (value) reste += decodeur.decode(value, { stream: !done });
    else if (done) reste += decodeur.decode();
    const blocs = reste.split(/\r?\n\r?\n/);
    reste = done ? '' : (blocs.pop() ?? '');
    for (const bloc of blocs) {
      const sortie = traiterBloc(bloc);
      if (sortie?.arret) { void lecteur.cancel().catch(() => {}); return ARRET_AGENT; }
      if (sortie?.erreur) { void lecteur.cancel().catch(() => {}); return sortie.erreur; }
      if (sortie?.coupe) { void lecteur.cancel().catch(() => {}); return "La réponse de l'agent était trop longue : elle a été coupée."; }
    }
    if (done) return recuFin ? null : "La réponse de l'agent a été interrompue avant la fin.";
  }
}
// Un texte de la carte d'accord : sans saut de ligne, sans caractère de contrôle, invisible ou qui inverse le sens d'écriture
// (un montant ou un nom maquillé). Les deux jointures d'Unicode restent entre deux signes qui s'en servent (émoji, persan).
const CACHES_ACCORD = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e007f}]/u;
function texteAccord(valeur) {
  const signes = [...String(valeur ?? '')];
  const porteur = (s) => s !== undefined && s.codePointAt(0) > 0x7f && !CACHES_ACCORD.test(s) && !/\s/u.test(s);
  return signes.map((s, i) => {
    if (/[\t\n\r\u2028\u2029]/u.test(s)) return ' ';
    if ((s === '\u200c' || s === '\u200d') && porteur(signes[i - 1]) && porteur(signes[i + 1])) return s;
    return CACHES_ACCORD.test(s) ? '' : s;
  }).join('').trim();
}
/**
 * Les arguments d'une demande d'accord : un par ligne, et un texte entre guillemets (ceux qu'il contient deviennent ‹ ›).
 * Une valeur ne peut imiter un argument de plus ni par une virgule, ni par un saut de ligne, ni en refermant ses guillemets.
 */
function lignesParametresAccord(parametres) {
  const sansGuillemets = (t) => texteAccord(t).replace(/«/g, '‹').replace(/»/g, '›');
  return Object.entries(parametres).map(([k, v]) => sansGuillemets(k) + ' : ' + (typeof v === 'string' ? '« ' + sansGuillemets(v) + ' »' : texteAccord(JSON.stringify(v))));
}
function afficherAccordAgent(route, accord) {
  if (typeof document === 'undefined' || !accord || typeof accord.id !== 'string' || !accord.id || /^\.\.?$/.test(accord.id) || accordsMontres.has(accord.id)) return;
  accordsMontres.add(accord.id);
  let zone = document.querySelector('.humalis-accords-agent');
  if (!zone) {
    zone = document.createElement('div');
    zone.className = 'humalis-accords-agent';
    zone.setAttribute('role', 'region');
    zone.setAttribute('aria-label', 'Demandes d’accord');
    document.body.append(zone);
  }
  const carte = document.createElement('section');
  carte.className = 'humalis-accord-agent';
  carte.setAttribute('role', 'alertdialog');
  carte.setAttribute('aria-modal', 'false');
  const titre = document.createElement('p');
  titre.className = 'humalis-accord-titre';
  const nomAgent = (typeof accord.agent === 'string' && texteAccord(accord.agent)) || 'agent';
  titre.textContent = 'Accord demandé par l’agent « ' + nomAgent + ' »' + (accord.roleRequis ? ' (rôle ' + texteAccord(accord.roleRequis) + ')' : '');
  const detail = document.createElement('p');
  detail.className = 'humalis-accord-detail';
  const action = (typeof accord.action === 'string' && texteAccord(accord.action)) || 'action';
  const donnee = typeof accord.donnee === 'string' ? texteAccord(accord.donnee) : '';
  // La fiche visée : son champ lisible, lu par le serveur avec les droits de la personne ; l'identifiant s'il n'y en a pas.
  const fiche = typeof accord.libelle === 'string' && accord.libelle ? ' « ' + texteAccord(accord.libelle) + ' »'
    : accord.cible !== undefined && accord.cible !== null && String(accord.cible) !== '' ? ' (' + texteAccord(accord.cible) + ')' : '';
  detail.textContent = 'Action « ' + action + ' »' + (donnee ? ' sur ' + donnee : '') + fiche;
  carte.append(titre, detail);
  if (accord.parametres && typeof accord.parametres === 'object' && Object.keys(accord.parametres).length > 0) {
    const params = document.createElement('p');
    params.className = 'humalis-accord-parametres';
    params.textContent = lignesParametresAccord(accord.parametres).join('\n');
    carte.append(params);
  }
  const boutons = document.createElement('div');
  boutons.className = 'humalis-accord-boutons';
  const btnRefuser = document.createElement('button');
  btnRefuser.type = 'button';
  btnRefuser.className = 'humalis-accord-refuser';
  btnRefuser.textContent = 'Refuser';
  const btnAccepter = document.createElement('button');
  btnAccepter.type = 'button';
  btnAccepter.className = 'humalis-accord-accepter';
  btnAccepter.textContent = 'Accepter';
  const fermer = () => {
    accordsMontres.delete(accord.id);
    carte.remove();
    if (zone.childElementCount === 0) zone.remove();
  };
  const dit = (decision) => dire(decision === 'approuver' ? 'Accord donné : action « ' + action + ' » effectuée.' : 'Action « ' + action + ' » refusée.', decision === 'approuver' ? 'reussite' : 'info');
  let envoye = false;
  const rouvrir = () => { envoye = false; btnAccepter.disabled = false; btnRefuser.disabled = false; };
  const trancher = async (decision) => {
    if (envoye) return;
    envoye = true;
    btnAccepter.disabled = true;
    btnRefuser.disabled = true;
    let reponse;
    const epoque = epoqueAgents;
    const arret = new AbortController();
    fluxAgent.add(arret);
    try {
      // En flux : la décision d'abord, puis l'agent conclut dans la même conversation.
      const entetes = entetesSession();
      entetes.set('Accept', 'text/event-stream');
      reponse = await envoyerAvecJeton(BASE_AUTH + route + '/accords/' + encodeURIComponent(accord.id), {
        method: 'POST',
        headers: entetes,
        credentials: CREDENTIALS_AUTH,
        body: JSON.stringify({ decision }),
        signal: arret.signal,
      });
    } catch {
      fluxAgent.delete(arret);
      if (epoque !== epoqueAgents) return;
      rouvrir();
      dire(REESSAYER(), 'erreur');
      return;
    }
    if (reponse.ok && reponse.body && String(reponse.headers.get('content-type') ?? '').includes('text/event-stream')) {
      const agent = typeof accord.agent === 'string' ? accord.agent : '';
      const rappel = rappelsAgent.get(route + '|' + agent);
      let conclusion = '';
      const erreur = await lireFluxAgent(reponse, route, agent, (texte) => { conclusion = texte; rappel?.(texte); }, () => { fermer(); dit(decision); }, epoque);
      fluxAgent.delete(arret);
      if (erreur === ARRET_AGENT) return;
      if (carte.isConnected) { fermer(); dit(decision); }
      if (erreur) dire(erreur, 'erreur');
      else if (!rappel && conclusion) dire(conclusion, 'info');
      return;
    }
    fluxAgent.delete(arret);
    if (epoque !== epoqueAgents) return;
    const corps = await reponse.json().catch(() => null);
    if (reponse.ok) {
      fermer();
      dit(decision);
      return;
    }
    const repli = reponse.status === 410 ? 'Cet accord a expiré.'
      : reponse.status === 409 ? 'Cet accord a déjà été traité.'
      : reponse.status === 403 ? "Vous n'avez pas le droit de décider cet accord."
      : reponse.status === 401 ? 'Connectez-vous pour décider cet accord.'
      : "Impossible d'enregistrer votre décision.";
    dire(corps?.erreur ? majusculePhrase(corps.erreur) : repli, 'erreur');
    if (reponse.status === 404 || reponse.status === 409 || reponse.status === 410) fermer();
    else rouvrir();
  };
  btnRefuser.addEventListener('click', () => { void trancher('refuser'); });
  btnAccepter.addEventListener('click', () => { void trancher('approuver'); });
  boutons.append(btnRefuser, btnAccepter);
  carte.append(boutons);
  zone.append(carte);
}
async function parlerAgent(route, agent, message, surTexte, dansUnEssai = false) {
  const cle = route + '|' + agent;
  rappelsAgent.set(cle, surTexte);
  const conversationId = conversationsAgent.get(cle);
  const envoi = { message: String(message ?? ''), ...(conversationId ? { conversationId } : {}) };
  // La déconnexion coupe ce flux : il n'écrit plus rien, et la suite de l'événement ne s'exécute pas, sans message.
  const epoque = epoqueAgents;
  const arret = new AbortController();
  fluxAgent.add(arret);
  try {
    let reponse;
    try {
      reponse = await envoyerAvecJeton(BASE_AUTH + route, { method: 'POST', headers: entetesSession(), credentials: CREDENTIALS_AUTH, body: JSON.stringify(envoi), signal: arret.signal });
    } catch {
      return epoque !== epoqueAgents ? false : refuser(REESSAYER(), dansUnEssai);
    }
    if (epoque !== epoqueAgents) return false;
    if (!reponse.ok || !reponse.body) {
      const corps = await reponse.json().catch(() => null);
      return refuser(refusAgent(reponse.status, corps), dansUnEssai, reponse.status);
    }
    surTexte('');
    const erreur = await lireFluxAgent(reponse, route, agent, surTexte, undefined, epoque);
    if (erreur === ARRET_AGENT) return false;
    return erreur ? refuser(erreur, dansUnEssai) : true;
  } finally {
    fluxAgent.delete(arret);
  }
}
`;

const TELEVERSER = String.raw`
const SERVEUR_PROPRE = { base: import.meta.env.VITE_HUMALIS_SERVEUR ?? '', session: true, entetes: {}, delai: 30, enveloppe: undefined, erreur: 'erreur' };
function envoyerUnFichier(fichier, adresse, options, avancer) {
  const source = options.source === undefined ? SERVEUR_PROPRE : SOURCES[options.source];
  return new Promise((resoudre, rejeter) => {
    const parametres = new URLSearchParams();
    if (source.jeton?.place.genre === 'parametre') parametres.set(source.jeton.place.nom, source.jeton.valeur);
    const url = source.base + '/' + adresse.replace(/^\/+/, '') + (parametres.size > 0 ? (adresse.includes('?') ? '&' : '?') + parametres : '');
    const premier = source.session && !csrf();
    const xhr = new XMLHttpRequest();
    xhr.open(options.methode ?? 'POST', url); xhr.withCredentials = source.session; xhr.timeout = source.delai * 1000 * 6;
    xhr.setRequestHeader('Accept', 'application/json');
    for (const [nom, valeur] of Object.entries(source.entetes)) xhr.setRequestHeader(nom, valeur);
    if (source.jeton?.place.genre === 'autorisation') xhr.setRequestHeader('Authorization', 'Bearer ' + source.jeton.valeur);
    if (source.jeton?.place.genre === 'entete') xhr.setRequestHeader(source.jeton.place.nom, source.jeton.valeur);
    if (source.session) { const jeton = csrf(); if (jeton) xhr.setRequestHeader('x-csrf-token', jeton); }
    let corps;
    if (options.corpsBrut) { xhr.setRequestHeader('Content-Type', fichier.brut.type || 'application/octet-stream'); corps = fichier.brut; }
    else {
      corps = new FormData();
      // Les autres champs de la fiche d'abord (serveur du projet) : un texte tel quel, le reste en JSON.
      for (const [nom, valeur] of Object.entries(options.champs ?? {})) if (valeur !== null && valeur !== undefined) corps.append(nom, typeof valeur === 'string' ? valeur : JSON.stringify(valeur));
      corps.append(options.champ ?? 'fichier', fichier.brut, fichier.nom);
    }
    xhr.upload.onprogress = (evenement) => { if (evenement.lengthComputable) avancer(evenement.loaded / evenement.total); };
    xhr.onload = () => {
      // Le premier envoi d'une visite : le serveur vient de donner le jeton CSRF, le fichier repart une fois avec lui.
      if (xhr.status === 403 && premier && csrf()) return resoudre(envoyerUnFichier(fichier, adresse, options, avancer));
      let json;
      try { json = xhr.responseText === '' ? undefined : JSON.parse(xhr.responseText); } catch { json = options.source === undefined ? undefined : ILLISIBLE; }
      if (xhr.status >= 200 && xhr.status < 300) return resoudre(json);
      const message = suivre(json, source.erreur);
      rejeter({ code: xhr.status, message: typeof message === 'string' ? message : '', corps: json });
    };
    xhr.onerror = () => rejeter({ code: 0, message: '' });
    xhr.ontimeout = () => rejeter({ code: 0, message: '' });
    xhr.send(corps);
  });
}
async function messageDuFichier(erreur, source) {
  if (erreur instanceof AdresseRefusee || (typeof ReponseIllisible === 'function' && erreur instanceof ReponseIllisible)) return erreur.message;
  if (erreur.code === 429) return 'Trop de demandes en peu de temps. Patientez un moment, puis réessayez.';
  if (erreur.code === 401) return messageDu401(erreur, source);
  if (erreur.code === 413) return erreur.message || 'Ce fichier est trop gros pour le serveur.';
  if (erreur.message !== '' && ((erreur.code >= 400 && erreur.code < 500) || erreur.code === 503)) return erreur.message;
  return REESSAYER();
}
export async function televerser(choisi, adresse, options, actuelle) {
  const fichiers = Array.isArray(choisi) ? choisi : choisi ? [choisi] : [];
  // Rien n'est parti : la suite de l'événement s'arrête, et « essayer » passe à « si erreur ».
  const refuser = (message, statut = null) => noterRefus(options.temoin, message, statut);
  const source = options.source === undefined ? SERVEUR_PROPRE : SOURCES[options.source];
  if (fichiers.length === 0) {
    const message = "Choisissez d'abord un fichier.";
    refuser(message);
    if (!options.silencieux) (options.message ?? dire)(message, 'erreur', undefined, options.temoin);
    options.suivi?.({ statut: 'erreur', message });
    return actuelle;
  }
  options.suivi?.({ statut: 'chargement', message: '' }); options.progression?.(0);
  const reponses = [], fins = finsDeSession;
  try {
    adresseSure(adresse);
    if ((options.source === undefined || source.session) && await sortieBloque()) throw { code: 401, message: '' };
    for (const [i, fichier] of fichiers.entries()) {
      const avancer = (fraction) => fins === finsDeSession && options.progression?.(Math.round(((i + fraction) / fichiers.length) * 100));
      const depuis = preuve?.combien() ?? 0;
      const brut = await envoyerUnFichier(fichier, adresse, options, avancer).catch(async (refus) => {
        // Une action sensible : la personne confirme avec sa clé d'accès, puis le fichier repart une seule fois.
        if (!source.compte || !preuveDemandee(refus.code, refus.corps)) throw refus;
        await preuve.assurer(depuis).catch((erreur) => { throw { code: 403, message: erreur.message }; });
        return envoyerUnFichier(fichier, adresse, options, avancer);
      });
      if (fins !== finsDeSession) return depassee(options, actuelle);
      const recue = options.source === undefined ? brut : lireReponse(brut, source.enveloppe, options.attendue === true), valeur = source.noms ? source.noms.recus(recue) : recue;
      // Le serveur du projet répond la fiche créée, telle quelle (son champ peut s'appeler « fichier »).
      reponses.push(options.source !== undefined && valeur !== null && typeof valeur === 'object' && 'fichier' in valeur ? valeur.fichier : valeur);
    }
    options.progression?.(100); options.suivi?.(REPOS);
    return Array.isArray(choisi) ? reponses : reponses[0];
  } catch (erreur) {
    if (fins !== finsDeSession) return depassee(options, actuelle);
    const message = await messageDuFichier(erreur, source);
    refuser(message, erreur.code > 0 ? erreur.code : null);
    options.suivi?.({ statut: erreur.code === 404 ? 'introuvable' : 'erreur', message });
    if (!options.silencieux) (options.message ?? dire)(message, 'erreur', undefined, options.temoin);
    return actuelle;
  }
}
`;

/**
 * Les mesures et les règles des expériences (experiences.js) : vers le serveur Humalis (POST /api/experiences/mesures,
 * avec le jeton CSRF des envois), ou vers la source (« experience … depuis la source … » : GET experiences/regles et
 * POST experiences/mesures, avec ses en-têtes et sa session). Une mesure ne montre jamais de message : elle se retente
 * au lancement suivant.
 */
function experiencesServeurJs(sources: boolean): string {
  return `
// Les expériences : une mesure part sans retenir la page (keepalive : même si la personne change de page tout de suite).
export async function envoyerMesureExperience(destination, corps) {
  try {
    const entetes = new Headers({ 'Content-Type': 'application/json' });
    if (destination === 'serveur') {
      ajouterCsrf(entetes);
      const reponse = await envoyerAvecJeton(BASE + '/api/experiences/mesures', { method: 'POST', headers: entetes, credentials: 'same-origin', body: JSON.stringify(corps), keepalive: true });
      return reponse.ok;
    }${sources ? `
    const source = SOURCES[destination.source];
    if (!source) return false;
    for (const [nom, valeur] of Object.entries(source.entetes)) entetes.set(nom, valeur);
    if (source.session) ajouterCsrf(entetes);
    const envoi = { method: 'POST', headers: entetes, credentials: source.session ? 'include' : 'omit', body: JSON.stringify(corps), keepalive: true };
    const reponse = await (source.session ? envoyerAvecJeton : fetch)(source.base + '/experiences/mesures', envoi);
    return reponse.ok;` : `
    return false;`}
  } catch {
    return false;
  }
}
/** Les règles d'une source (le format de @astratra/flags), ou null ; elles servent au lancement suivant. */
export async function lireReglesExperiences(nom) {${sources ? `
  const source = SOURCES[nom];
  if (!source) return null;
  const controle = new AbortController();
  const minuteur = setTimeout(() => controle.abort(), 5000);
  try {
    const entetes = new Headers({ Accept: 'application/json' });
    for (const [cle, valeur] of Object.entries(source.entetes)) entetes.set(cle, valeur);
    const reponse = await fetch(source.base + '/experiences/regles', { headers: entetes, credentials: source.session ? 'include' : 'omit', signal: controle.signal });
    if (!reponse.ok) return null;
    const corps = await reponse.json();
    // Une source qui range ses réponses (« enveloppe "data" ») range aussi ses règles.
    return corps && typeof corps === 'object' && !corps.flags && source.enveloppe ? suivre(corps, source.enveloppe) : corps;
  } catch {
    return null;
  } finally {
    clearTimeout(minuteur);
  }` : `
  return null;`}
}
`;
}
