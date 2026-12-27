/**
 * « … hors ligne » vers une source, sur le web et le bureau : la file, gardée par compte dans le navigateur, et ce qu'elle a
 * changé à l'écran (src/ri/envois-gardes.ts). Écrit dans serveur.js, avec le transport des sources.
 */
import type { Application } from '../../ri/types.js';
import { JOURS_ENVOIS_GARDES } from '../envois-gardes.js';
import { MORCEAU_INTERDIT, motifDAdresse } from '../commun/adresses.js';
import { RETOUCHES_JS } from '../commun/retouches-js.js';

/** Le transport des sources : ce qui attend part avant une lecture, et la réponse se montre avec ses retouches. */
export function sourcesAvecEnvois(code: string): string {
  const changer = (texte: string, avant: string, apres: string): string => {
    if (!texte.includes(avant)) throw new Error(`serveur.js a changé : « ${avant.trim().slice(0, 60)} » n'y est plus (envois gardés).`);
    return texte.replace(avant, () => apres);
  };
  let t = changer(code, "    if (lecture && source.cache > 0 && !appel.contourner) {", "    const montrer = (brut, depuis) => avecRetouches(extraire(brut, source, appel, actuelle), appel, cle, depuis);\n    if (lecture && source.cache > 0 && !appel.contourner) {");
  t = changer(t, 'return extraire(garde.valeur, source, appel, actuelle);', 'return montrer(garde.valeur, Infinity);');
  t = changer(t, 'montree = extraire(connue, source, appel, actuelle);', 'montree = montrer(connue, Infinity);');
  t = changer(t, '    const epoque = epoqueLectures, ecritures', '    if (lecture) await avantDeLire(appel.source);\n    const epoque = epoqueLectures, ecritures');
  t = changer(t, '      attente = executerSource(', '      const demandeeA = Date.now();\n      attente = executerSource(');
  t = changer(t, '      if (lecture) {\n        cacheDesSources.enCours', '      attente.demandeeA = demandeeA;\n      if (lecture) {\n        cacheDesSources.enCours');
  return changer(t, '    const lue = extraire(brut, source, appel, actuelle);\n    if (lecture', '    const lue = lecture ? montrer(brut, attente.demandeeA) : extraire(brut, source, appel, actuelle);\n    if (lecture');
}

export const envoisGardesJs = (application: Application): string => `
const FORMES = ${JSON.stringify(application.envoisGardes!.formes)};
/** Les seules adresses qui partent de la file, « * » étant un morceau : une file retouchée ne peut rien envoyer d'autre. */
const PERMIS = ${JSON.stringify(application.envoisGardes!.permis.map((p) => ({ ...p, adresse: `^${motifDAdresse(p.adresse)}$` })))};
const INTERDIT = /${MORCEAU_INTERDIT.replaceAll('/', '\\/')}/;
${RETOUCHES_JS}${String.raw`
const DUREE_ENVOIS = ${JOURS_ENVOIS_GARDES} * 24 * 60 * 60 * 1000, ESSAIS_ENVOI = 8, ATTENTES = [5000, 15000, 30000, 60000, 300000];
/** La réponse qui a rempli chaque variable : une fiche sans identifiant se retrouve par elle. */
const lecturesDesVariables = new Map();
/** Les retouches des envois déjà partis : une réponse demandée avant leur départ ne les connaît pas encore. */
let parties = [];
let depart = null, relanceEnvois, echecsDeSuite = 0;
const cleEnvois = (compte) => 'humalis-envois-source:' + compte;
function lireEnvois(compte) {
  try {
    const file = JSON.parse(localStorage.getItem(cleEnvois(compte)) ?? '[]');
    const maintenant = Date.now();
    // Écrit pendant que l'heure de l'appareil avançait : l'envoi date d'aujourd'hui, et n'attend pas plus que la plus longue pause.
    return Array.isArray(file) ? file.filter((e) => e && typeof e === 'object' && typeof e.id === 'string' && Array.isArray(e.retouches)).map((e) => ({ ...e, depuis: Math.min(e.depuis, maintenant), ...(e.pasAvant > maintenant + ATTENTES.at(-1) ? { pasAvant: 0 } : {}) })) : [];
  } catch { return []; }
}
function ecrireEnvois(compte, file) {
  try {
    if (file.length === 0) localStorage.removeItem(cleEnvois(compte)); else localStorage.setItem(cleEnvois(compte), JSON.stringify(file));
    return true;
  } catch { return false; }
}
const envoiPermis = (e) => typeof e.adresse === 'string' && !INTERDIT.test(e.adresse.split('?')[0]) && PERMIS.some((p) => p.source === e.source && p.methode === e.methode && new RegExp(p.adresse).test(e.adresse));
const pageAuLieuDUneReponse = async (reponse) => /\bhtml\b/i.test(reponse.headers.get('content-type') ?? '') && /^\s*<(?:!doctype\s+html|html)\b/i.test(await reponse.clone().text().catch(() => ''));
/** Un onglet à la fois vide la file : deux enverraient la même chose. */
const seulement = (faire) => (globalThis.navigator?.locks ? navigator.locks.request('humalis-envois', faire) : faire());
const tard = () => { if (relanceEnvois === undefined) { relanceEnvois = setTimeout(() => { relanceEnvois = undefined; void viderLesEnvois(); }, ATTENTES[Math.min(echecsDeSuite, ATTENTES.length - 1)]); relanceEnvois?.unref?.(); } };
/** L'écran d'avant, pour les variables que l'événement change : « repere » les distingue d'une page à l'autre. */
export const photoEcran = (avant, neuves) => ({ ...avant, ...structuredClone(neuves) });
/** Un envoi : parti, refusé (la raison), ou à refaire quand le serveur répondra. Rien ne se demande à la personne ici. */
async function tenterLEnvoi(e) {
  const source = SOURCES[e.source];
  if (await sortieBloque()) return { attend: true };
  const { url, entetes } = appelPret(e.adresse, { method: e.methode, headers: { 'Content-Type': 'application/json', 'Idempotency-Key': e.id } }, {}, source);
  const controle = new AbortController(), minuteur = setTimeout(() => controle.abort(), source.delai * 1000);
  let reponse, corps;
  try {
    reponse = await (source.session ? envoyerAvecJeton : fetch)(url, { method: e.methode, headers: entetes, credentials: source.session ? 'include' : 'omit', redirect: 'follow', signal: controle.signal, ...(e.corps === undefined ? {} : { body: JSON.stringify(versLaSource(e.corps, { source: e.source })) }) });
    // Une page à la place d'une réponse : un portail Wi-Fi ou un relais a parlé pour le serveur, rien n'est fait.
    if (reponse.ok && await pageAuLieuDUneReponse(reponse)) return { attend: true, coupure: true };
    if (reponse.ok) { await reponse.body?.cancel?.().catch(() => {}); return { parti: true }; }
    corps = await reponse.json().catch(() => undefined);
  } catch { return { attend: true, coupure: true }; }
  finally { clearTimeout(minuteur); }
  const lu = suivre(corps, source.erreur), message = typeof lu === 'string' ? lu : '', statut = reponse.status;
  // Le relais répond à la place du serveur : il n'est pas là. Un 503 avec une phrase vient bien de lui.
  if (statut === 502 || statut === 504 || (statut >= 520 && statut <= 530) || (statut === 503 && message === '')) return { attend: true };
  const refus = { refus: await messageDeLErreur(new ErreurSource(statut, message), source), statut };
  return statut === 401 || statut === 429 || statut === 503 ? { ...refus, attend: true, ferme: true } : statut >= 500 || statut === 409 ? { ...refus, attend: true, ferme: true, compte: true } : refus;
}
/** Le compte que le serveur reconnaît maintenant ; rien si on ne sait pas. */
async function compteOuvert(source) {
  try {
    const reponse = await fetch(source.base + '/auth/me', { credentials: 'include', cache: 'no-store' });
    return reponse.ok ? String((await reponse.json())?.data?.id ?? '') : reponse.status === 401 ? '' : undefined;
  } catch { return undefined; }
}
/** Dans l'ordre, pour la personne connectée. Rend ce qui est arrivé à chaque envoi, et vrai pour « coupe » si le serveur n'a pas répondu. */
function viderLesEnvois(neuf) {
  return (depart ??= seulement(async () => {
    const issues = new Map();
    clearTimeout(relanceEnvois); relanceEnvois = undefined;
    const compte = compteVu ?? '';
    let coupe = false, verifie = false;
    for (;;) {
      if ((compteVu ?? '') !== compte) break;
      let file = lireEnvois(compte);
      const perimes = file.filter((e) => !(Date.now() - e.depuis < DUREE_ENVOIS));
      const retires = new Set([...perimes, ...file.filter((e) => !envoiPermis(e))]);
      if (retires.size > 0) {
        file = file.filter((e) => !retires.has(e));
        ecrireEnvois(compte, file);
        if (perimes.length > 0) dire('Des envois trop anciens ont été effacés.', 'avertissement');
      }
      const e = file[0];
      if (!e) break;
      // Le serveur a répondu qu'il ne pouvait pas : on lui laisse le temps, et les lectures continuent.
      if (e.pasAvant > Date.now()) { tard(); break; }
      // Gardé depuis un moment : le cookie peut être celui d'une autre personne, connectée dans un autre onglet.
      if (!verifie && e.id !== neuf && SOURCES[e.source].compte) {
        const ouvert = await compteOuvert(SOURCES[e.source]);
        if (ouvert !== compte) { coupe = ouvert === undefined; tard(); break; }
        verifie = true;
      }
      const debut = Date.now(), issue = await tenterLEnvoi(e), restants = lireEnvois(compte);
      if (issue.attend && !(e.id === neuf && issue.ferme) && !(issue.compte && (e.essais ?? 0) + 1 >= ESSAIS_ENVOI)) {
        const essais = (e.essais ?? 0) + (issue.compte ? 1 : 0);
        if (issue.ferme) ecrireEnvois(compte, restants.map((x) => (x.id === e.id ? { ...x, essais, pasAvant: Date.now() + ATTENTES[Math.min(essais, ATTENTES.length - 1)] } : x)));
        issues.set(e.id, issue);
        coupe = issue.coupure === true;
        echecsDeSuite++;
        tard();
        break;
      }
      echecsDeSuite = 0;
      ecrireEnvois(compte, restants.filter((x) => x.id !== e.id));
      issues.set(e.id, issue);
      if (issue.parti) {
        parties = [...parties.slice(-99), { compte, source: e.source, quand: Date.now(), debut, retouches: e.retouches }];
        cacheDesSources.vider(SOURCES[e.source].base); oublierReponses(SOURCES[e.source].base);
      } else {
        if (e.id !== neuf) dire('Un envoi gardé a été refusé : ' + issue.refus, 'erreur');
        relireApres();
      }
    }
    return { issues, coupe };
  }).finally(() => { depart = null; }));
}
/**
 * « … hors ligne » : l'envoi est d'abord gardé, puis tenté. Rend vrai s'il est parti ou s'il attend ; faux s'il est refusé (« lever » :
 * « si erreur » reçoit la raison).
 */
export async function envoyerPlusTard({ source, methode, adresse, id, corps, ecran, lever }) {
  const refuser = (raison) => {
    if (lever) { noterRefus(undefined, raison, null); throw new Error(raison); }
    dire(raison, 'erreur');
    return false;
  };
  try { adresse = adresseSure(id === undefined ? adresse : avecId(adresse, id)).replace(/^\/+/, ''); } catch (erreur) { relireApres(); return refuser(erreur.message); }
  const compte = compteVu ?? '';
  if (SOURCES[source].compte && compte === '') { relireApres(); return refuser('Connectez-vous pour continuer.'); }
  const retouches = (ecran ?? []).flatMap(([forme, repere, avant, apres]) => differences(forme, avant, apres, lecturesDesVariables.get(repere)));
  const e = { id: crypto.randomUUID(), source, methode, adresse, ...(corps === undefined ? {} : { corps: await preparer(corps) }), retouches: JSON.parse(JSON.stringify(retouches)), depuis: Date.now() };
  const avant = lireEnvois(compte);
  if (!ecrireEnvois(compte, [...avant, e])) { relireApres(); return refuser("Cet envoi n'a pas pu être gardé sur cet appareil."); }
  // D'autres attendent, ou le navigateur est hors ligne : la suite n'attend pas le réseau.
  const attendre = avant.length === 0 && globalThis.navigator?.onLine !== false;
  const vidage = depart ? depart.then(() => viderLesEnvois(e.id)) : viderLesEnvois(e.id);
  if (!attendre) { void vidage; if (avant.length === 0) afficherMessage('Pas de réseau : ce sera envoyé dès que la connexion revient.', 'info'); return true; }
  const issue = (await vidage).issues.get(e.id);
  if (!issue || issue.parti) return true;
  if (lireEnvois(compte).some((x) => x.id === e.id)) { afficherMessage('Pas de réseau : ce sera envoyé dès que la connexion revient.', 'info'); return true; }
  return refuser(issue.refus);
}
/** Avant une lecture d'une source : ce qui attend part d'abord, sinon l'ancienne valeur reviendrait un instant à l'écran. */
async function avantDeLire(source) {
  const compte = compteVu ?? '';
  if (!lireEnvois(compte).some((e) => e.source === source)) return;
  if ((await viderLesEnvois()).coupe) throw new TypeError("Le serveur n'a pas répondu.");
}
/** La réponse telle que l'écran doit la montrer : avec ce que la personne a changé et que cette réponse ne connaît pas encore. */
function avecRetouches(valeur, appel, cle, depuis) {
  if (!appel.pose) return valeur;
  for (const [repere, chemin] of appel.pose.variables) lecturesDesVariables.set(repere, { cle, chemin });
  const compte = compteVu ?? '', partis = parties.filter((p) => p.compte === compte && p.source === appel.source && p.quand >= depuis && p.quand <= Date.now()).flatMap((p) => p.retouches);
  return poserRetouches(appel.pose.forme, valeur, cle, [...partis, ...lireEnvois(compte).filter((e) => e.source === appel.source).flatMap((e) => e.retouches)]);
}
const oublierLEcranDAvant = () => { lecturesDesVariables.clear(); parties = []; };
for (const fin of ['humalis:deconnexion', 'humalis:compte-supprime', 'humalis:fin-de-session']) globalThis.addEventListener?.(fin, oublierLEcranDAvant);
// L'annonce dit quel compte : la page, elle, l'a déjà oublié.
globalThis.addEventListener?.('humalis:compte-supprime', ({ detail }) => { if (detail !== null && detail !== undefined) try { localStorage.removeItem(cleEnvois(String(detail))); } catch { /* Rien à effacer. */ } });
globalThis.addEventListener?.('online', () => { echecsDeSuite = 0; void viderLesEnvois(); });
globalThis.addEventListener?.('humalis:session', () => { echecsDeSuite = 0; void viderLesEnvois(); });
`}`;
