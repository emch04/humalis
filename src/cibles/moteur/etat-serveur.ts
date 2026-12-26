/**
 * « pages gardees sur l'appareil », sur le web et le bureau : quand le serveur n'est plus atteint, les pages passent seules hors
 * ligne, et se relisent seules à son retour (la règle : src/cibles/commun/etat-serveur-js.ts). Écrit dans serveur.js.
 */
import type { Application } from '../../ri/types.js';
import { parleHorsLigne, type PhrasesHorsLigne } from '../../ri/hors-ligne.js';
import { REGLE_ETAT_JS } from '../commun/etat-serveur-js.js';

/** Les API avec la session du compte : ce sont elles que les pages gardées lisent. */
export const surveille = (application: Application): boolean => application.pagesGardees !== undefined && application.sources.some((s) => s.session);

const changer = (texte: string, avant: string, apres: string): string => {
  if (!texte.includes(avant)) throw new Error(`serveur.js a changé : « ${avant.trim().slice(0, 60)} » n'y est plus (état du serveur).`);
  return texte.replace(avant, () => apres);
};

/** Chaque appel vers une API suivie dit s'il a eu une réponse. */
export function appelsAvecEtat(code: string, source: string): string {
  let t = changer(code, 'return globalThis.fetch(url, { ...options, headers: entetes });', 'return noterLAppel(url, globalThis.fetch(url, { ...options, headers: entetes }), options.method);');
  // Une page réservée s'ouvre sans le serveur : elle l'attend, au lieu de croire la personne partie.
  t = changer(t, 'relireSession({ doux = false,', 'relireSession({ attendre = false, doux = false,');
  // Et elle l'attend sans fin : le message dit pourquoi.
  t = changer(t, ', false));\n', ', attendre));\n');
  return changer(t, "      const lancer = () => fetch(BASE_AUTH + '/auth/me', { credentials: CREDENTIALS_AUTH, cache: 'no-store' });", `      const demander = () => fetch(BASE_AUTH + '/auth/me', { credentials: CREDENTIALS_AUTH, cache: 'no-store' });\n      const lancer = attendre ? () => jusquAuServeur(SOURCES[${JSON.stringify(source)}], demander) : demander;`);
}

/** Le transport des sources : une lecture attend le verdict au lieu d'insister ; hors ligne, elle rend ce que l'onglet connaît. */
export function sourcesAvecEtat(code: string, envois: boolean): string {
  let t = changer(code, 'if (tentative < essais && [429, 502, 503, 504].includes(reponse.status)) {', 'if (tentative < essais && [429, 502, 503, 504].includes(reponse.status) && !(source.compte && relaisMuet(reponse.status, suivre(corps, source.erreur)))) {');
  t = changer(t, 'if (tentative < essais) { await attendre(', 'if (tentative < essais && !source.compte) { await attendre(');
  t = changer(t, 'attente = executerSource(', 'attente = executerSuivie(');
  t = changer(t, "    cle = (source.session ? 'session' : 'public') + ' ' + url;\n", "    cle = (source.session ? 'session' : 'public') + ' ' + url;\n    // La personne insiste (« Réessayer », « recharger »), ou son geste lit ce que l'onglet ne connaît pas : la question part tout de suite.\n    if (lecture && horsLigneDe(source) && (appel.contourner || (!appel.deja && !dernieresReponses.has(cle)))) await interroger(leSuivi(source));\n");
  const connue = 'extraire(connue, source, appel, actuelle)';
  t = changer(t, '    const message = await messageDeLErreur(erreur, source);', `    if (lecture && erreur instanceof ServeurCoupe) {
      // Ce que l'onglet connaît déjà vaut mieux qu'un échec, et ce n'en est pas un.
      const connue = dernieresReponses.get(cle);
      direHorsLigne(leSuivi(source), lues.get(cle) ?? null);
      if (connue === undefined) lecturesCoupees++;
      if (connue !== undefined) { appel.suivi?.(REPOS); return ${envois ? `avecRetouches(${connue}, appel, cle, Infinity)` : connue}; }
    }
    const message = await messageDeLErreur(erreur, source);`);
  t = changer(t, "if (!appel.silencieux) dire(message, 'erreur', appel.relancer, appel.temoin);", "if (!appel.silencieux && !(lecture && erreur instanceof ServeurCoupe)) dire(message, 'erreur', appel.relancer, appel.temoin);");
  t = changer(t, '  dernieresReponses.set(cle, valeur);', '  dernieresReponses.set(cle, valeur); lues.set(cle, Date.now());');
  return changer(t, 'const dernieresReponses = new Map();', "const dernieresReponses = new Map();\n/** L'heure de chacune, pour dire de quand datent les données. */\nconst lues = new Map();");
}

/** Les envois gardés attendent le même verdict, et partent les premiers au retour. */
export function envoisAvecEtat(code: string): string {
  let t = changer(code, '      const debut = Date.now(), issue = await tenterLEnvoi(e)', '      if (horsLigneDe(SOURCES[e.source])) { coupe = true; break; }\n      const debut = Date.now(), issue = await tenterLEnvoi(e)');
  t = changer(t, 'const attendre = avant.length === 0 && globalThis.navigator?.onLine !== false;', 'const attendre = avant.length === 0 && globalThis.navigator?.onLine !== false && !horsLigneDe(SOURCES[source]);');
  return changer(t, `if ((await viderLesEnvois()).coupe) throw new TypeError("Le serveur n'a pas répondu.");`, 'if ((await viderLesEnvois()).coupe) {\n    if (!SOURCES[source].compte) throw new TypeError("Le serveur n\'a pas répondu.");\n    await verdict(leSuivi(SOURCES[source]));\n  }');
}

/** Un refus, ou le retour du serveur : les lectures de la page ouverte se refont, une fois. */
export const RELIRE_JS = String.raw`
const aRelire = new Set();
let relectureDemandee = false;
function relireApres() {
  if (relectureDemandee) return;
  relectureDemandee = true;
  setTimeout(() => { relectureDemandee = false; for (const relire of [...aRelire]) void relire(); }, 0);
}
export function relireApresRefus(relire) { aRelire.add(relire); nettoyer(() => aRelire.delete(relire)); }
`;

/** Un chargement qui envoie quelque chose ne se rejoue pas tel quel ; coupé avant son premier envoi, il n'a encore rien fait. */
export const REPRENDRE_JS = String.raw`
const aReprendre = new Set();
let lecturesCoupees = 0, envoisTentes = 0;
export function chargementRepris(charger) {
  const refaire = async () => {
    aReprendre.delete(refaire);
    const coupees = lecturesCoupees, envois = envoisTentes, rendu = await charger();
    if (lecturesCoupees !== coupees && envoisTentes === envois) aReprendre.add(refaire);
    return rendu;
  };
  nettoyer(() => aReprendre.delete(refaire));
  return refaire;
}
`;

export const etatServeurJs = (envois: boolean, phrases: PhrasesHorsLigne): string => `${REGLE_ETAT_JS}${String.raw`
/** Une question sans réponse au bout de 3 secondes est un échec ; une lecture muette depuis 2,5 secondes la fait poser. */
const DELAI_QUESTION = 3000, SILENCE = 2500;
class ServeurCoupe extends TypeError {}
const suivis = new Map();
const horsLigneDe = (source) => source.compte === true && leSuivi(source).etat.horsLigne;
function leSuivi(source) {
  let suivi = suivis.get(source.base);
  if (!suivi) {
    suivis.set(source.base, suivi = { base: source.base, etat: new EtatServeur(), minuteur: undefined, question: null, coupes: new Set(), revenus: new Set(), retours: new Set(), avis: null, date: undefined, ditA: 0 });
    if (globalThis.navigator?.onLine === false) { suivi.etat.reseau(false, Date.now()); planifier(suivi); }
  }
  return suivi;
}
/** Un relais répond à la place du serveur : il n'est pas là. Un 503 avec une phrase vient bien de lui. */
const relaisMuet = (statut, phrase) => statut === 502 || statut === 504 || (statut >= 520 && statut <= 530) || (statut === 503 && !(typeof phrase === 'string' && phrase !== ''));
async function sansServeur(reponse, source) {
  if (reponse.status !== 503) return relaisMuet(reponse.status, '');
  return relaisMuet(503, suivre(await reponse.clone().json().catch(() => undefined), source.erreur));
}
/** Un appel de cette page vers une API suivie : a-t-elle répondu ? Un refus est une réponse. */
async function noterLAppel(url, attente, methode = 'GET') {
  if (methode !== 'GET') envoisTentes++;
  const source = Object.values(SOURCES).find((s) => s.compte && String(url).startsWith(s.base + '/'));
  if (!source) return attente;
  const suivi = leSuivi(source);PARTIE
  try {
    const reponse = await attente;
    if (await sansServeur(reponse, source)) noterEchec(suivi); else { LUEnoterReussite(suivi); }
    return reponse;
  } catch (erreur) { noterEchec(suivi); throw erreur; }
}
function noterEchec(suivi, question = false) {
  const etait = suivi.etat.horsLigne;
  suivi.etat.echec(Date.now(), question);
  if (!etait && suivi.etat.horsLigne) couper(suivi);
  planifier(suivi);
}
/** Hors ligne : les lectures qui attendaient rendent ce qui est gardé. */
function couper(suivi) {
  suivi.revenus.clear();
  for (const abandonner of [...suivi.coupes]) abandonner();
  suivi.coupes.clear();
}
function noterReussite(suivi) {
  const etait = suivi.etat.horsLigne;
  if (suivi.etat.reussite(Date.now())) void retour(suivi, etait);
  planifier(suivi);
}
/** Le serveur est revenu : ce qui attend part, puis la page ouverte se relit, une fois. */
async function retour(suivi, etait) {
VIDER  if (suivi.etat.horsLigne) return;
  const attendent = [...suivi.revenus];
  suivi.revenus.clear();
  for (const reprendre of attendent) reprendre();
  if (etait) { relireApres(); setTimeout(() => { for (const refaire of [...aReprendre]) void refaire(); }, 0); }
  const ouvertures = [...suivi.retours];
  suivi.retours.clear();
  for (const reprendre of ouvertures) reprendre();
}
/** Sans le serveur, on ne sait pas qui est là : la question attend sa réponse, et le message dit pourquoi. */
async function jusquAuServeur(source, demander) {
  const suivi = leSuivi(source);
  for (;;) {
    let reprendre;
    const revenu = new Promise((oui) => { reprendre = () => oui(null); suivi.retours.add(reprendre); });
    const silence = setTimeout(() => void interroger(suivi), SILENCE);
    const lue = demander().then(async (reponse) => ((await sansServeur(reponse, source)) ? undefined : reponse), () => undefined);
    const reponse = await Promise.race([lue, revenu]);
    clearTimeout(silence);
    if (reponse) { suivi.retours.delete(reprendre); return reponse; }
    if (reponse === undefined) { suivi.sansPage = true; direHorsLigne(suivi, null); await revenu; suivi.sansPage = false; }
  }
}
/** Attend de savoir : rend la main si le serveur répond, lève ServeurCoupe s'il est hors ligne. */
function verdict(suivi) {
  if (suivi.etat.horsLigne) return Promise.reject(new ServeurCoupe());
  if (suivi.etat.echecs.length === 0) return Promise.resolve();
  return new Promise((oui, non) => {
    const abandonner = () => non(new ServeurCoupe());
    suivi.coupes.add(abandonner);
    suivi.revenus.add(() => { suivi.coupes.delete(abandonner); oui(); });
  });
}
/** Une petite question au serveur. N'importe quelle réponse de sa part suffit, même « connecte-toi ». */
function interroger(suivi) {
  if (suivi.etat.enQuestion) return suivi.question;
  suivi.etat.poser();
  return (suivi.question = (async () => {
    const source = Object.values(SOURCES).find((s) => s.base === suivi.base), controle = new AbortController(), minuteur = setTimeout(() => controle.abort(), DELAI_QUESTION);
    let repond = false;
    // Un portail Wi-Fi ou un relais rend une page : le serveur, lui, ne répond jamais ainsi à cette question.
    try { const lue = await globalThis.fetch(suivi.base + '/auth/me', { credentials: 'include', cache: 'no-store', signal: controle.signal }); repond = !(await sansServeur(lue, source)) && !(lue.ok && /\bhtml\b/i.test(lue.headers.get('content-type') ?? '')); } catch { /* Pas de réponse. */ }
    finally { clearTimeout(minuteur); }
    if (repond) noterReussite(suivi); else if (suivi.etat.enQuestion) noterEchec(suivi, true);
    return repond;
  })());
}
/** La prochaine question, et l'affichage qui suit quand il a assez duré. Rien derrière un autre onglet. */
function planifier(suivi) {
  clearTimeout(suivi.minuteur);
  montrerAvis(suivi);
  const t = Date.now(), cachee = globalThis.document?.hidden === true, retard = suivi.etat.retard(t);
  const quand = [...(suivi.etat.prochaine === null || cachee ? [] : [Math.max(0, suivi.etat.prochaine - t)]), ...(retard === null ? [] : [retard])];
  if (quand.length === 0) return;
  suivi.minuteur = setTimeout(() => {
    suivi.etat.montrer(Date.now());
    if (suivi.etat.prochaine !== null && suivi.etat.prochaine <= Date.now() && globalThis.document?.hidden !== true) void interroger(suivi);
    planifier(suivi);
  }, Math.min(...quand));
  suivi.minuteur?.unref?.();
}
/** Un seul message, qui dit de quand datent les données et reste jusqu'au retour. Fermé par la personne, il ne revient pas avant une minute. */
function direHorsLigne(suivi, lueA) {
  if (lueA !== null || suivi.date === undefined) suivi.date = lueA;
  montrerAvis(suivi);
}
function montrerAvis(suivi) {
PHRASE  const montre = suivi.avis === null ? undefined : [...(globalThis.document?.querySelectorAll?.('.humalis-message') ?? [])].find((m) => m.cleHumalis?.endsWith('\n' + suivi.avis));
  if (!suivi.etat.horsLigne && suivi.etat.echecs.length === 0) suivi.date = undefined;
  if (!suivi.etat.affiche) { montre?.remove(); suivi.avis = null; return; }
  if (suivi.date === undefined) return;
  const texte = 'Le serveur ne répond pas.' + (suivi.date === null ? '' : ' Données du ' + new Date(suivi.date).toLocaleString(langueDesRequetes(), { dateStyle: 'short', timeStyle: 'short' }) + '.');
  if (suivi.avis !== null && (suivi.avis === texte || !montre) && (montre || Date.now() - suivi.ditA < 60000)) return;
  montre?.remove();
  suivi.avis = texte; suivi.ditA = Date.now();
  afficherMessage(texte, 'info', { persistant: true });
}
/** Une lecture d'une API suivie. Un petit trou ne se voit pas : elle attend le verdict, puis se refait une fois. */
async function executerSuivie(url, options, entetes, source, lecture, rend) {
  if (!lecture || !source.compte) return executerSource(url, options, entetes, source, lecture, rend);
  const suivi = leSuivi(source);
  for (let refaite = false; ; refaite = true) {
    if (suivi.etat.horsLigne) throw new ServeurCoupe();
    const silence = setTimeout(() => void interroger(suivi), SILENCE);
    let abandonner;
    const coupe = new Promise((_, non) => { abandonner = () => non(new ServeurCoupe()); suivi.coupes.add(abandonner); });
    try { return await Promise.race([executerSource(url, options, entetes, source, lecture, rend), coupe]); }
    catch (erreur) {
      if (erreur instanceof ServeurCoupe || (erreur instanceof ErreurSource && !relaisMuet(erreur.code, erreur.message))) throw erreur;
      clearTimeout(silence);
      noterEchec(suivi);
      await verdict(suivi);
      if (refaite) throw erreur;
    } finally { clearTimeout(silence); suivi.coupes.delete(abandonner); }
  }
}
/** Le système dit que le réseau part ou revient, ou la personne revient sur la page. */
const pourChacun = (faire) => { for (const source of Object.values(SOURCES)) if (source.compte) { const suivi = leSuivi(source); faire(suivi); planifier(suivi); } };
globalThis.addEventListener?.('offline', () => pourChacun((suivi) => { const etait = suivi.etat.horsLigne; suivi.etat.reseau(false, Date.now()); if (!etait) couper(suivi); }));
globalThis.addEventListener?.('online', () => pourChacun((suivi) => suivi.etat.reseau(true, Date.now())));
globalThis.document?.addEventListener?.('visibilitychange', () => { if (!document.hidden) pourChacun((suivi) => suivi.etat.demander(Date.now())); });
`.replace('VIDER', () => (envois ? '  await viderLesEnvois();\n' : ''))
  .replace('LUE', () => (parleHorsLigne(phrases) ? "if (methode === 'GET' && reponse.ok && !String(url).startsWith(source.base + '/auth/')) noterLecture(partie); " : ''))
  .replace('PARTIE', () => (parleHorsLigne(phrases) ? ' const partie = sessionLue;' : ''))
  .replace('PHRASE', () => (parleHorsLigne(phrases) ? `  noterHorsLigne([...suivis.values()].some((s) => s.etat.affiche), derniereLue);\n${phrases.condition ? "  // Dit par le programme : « si hors ligne ». Une page qui attend le serveur pour s'ouvrir, elle, ne peut encore rien montrer.\n  if (!suivi.sansPage && suivi.avis === null) return;\n" : ''}` : ''))}${parleHorsLigne(phrases) ? DERNIERE_LECTURE_JS : ''}`;

const DERNIERE_LECTURE_JS = String.raw`
/** « derniere lecture » : à la minute, la même sur toutes les pages. Elle est à la personne connectée. */
const CLE_LECTURE = 'humalis:derniere-lecture';
let derniereLue = null;
try { derniereLue = sessionStorage.getItem(CLE_LECTURE); } catch { /* La mémoire suffit. */ }
/** Une lecture partie avant la sortie peut répondre après elle : elle est à la personne d'avant, et ne se note plus. */
let sessionLue = 0;
function noterLecture(partie) {
  if (partie !== sessionLue) return;
  const lue = new Date().toISOString();
  if (derniereLue?.slice(0, 16) === lue.slice(0, 16)) return;
  derniereLue = lue;
  try { sessionStorage.setItem(CLE_LECTURE, lue); } catch { /* La mémoire suffit. */ }
  noterHorsLigne([...suivis.values()].some((s) => s.etat.affiche), derniereLue);
}
noterHorsLigne(false, derniereLue);
globalThis.addEventListener?.('humalis:fin-de-session', () => {
  sessionLue++;
  derniereLue = null;
  try { sessionStorage.removeItem(CLE_LECTURE); } catch { /* Rien à effacer. */ }
  noterHorsLigne([...suivis.values()].some((s) => s.etat.affiche), null);
});
`;
