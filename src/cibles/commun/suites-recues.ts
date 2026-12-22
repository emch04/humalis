/**
 * « envoyer requete vers "…" de la source "…" … et recevoir chaque evenement : » : la réponse d'une API arrive peu à peu,
 * une fiche JSON par ligne (NDJSON) ou par événement (text/event-stream). Le bloc se joue à chaque fiche, dans l'ordre.
 * « arreter la reponse », quitter la page ou changer de compte ferme la connexion, sans erreur : la suite de l'événement
 * s'exécute avec ce qui est arrivé. Une coupure est une erreur. Rien n'est jamais renvoyé tout seul.
 *
 * Une connexion fermée en douceur avant la fin passe pour une réponse finie chez certains clients (URLSession en HTTP/1.1) :
 * seule la dernière fiche de l'API dit que sa réponse est complète. Le guide le rappelle.
 */
import type { Application } from '../../ri/types.js';

/** Cette partie du programme reçoit une réponse peu à peu. */
export const recoitUneSuite = (objet: unknown): boolean => JSON.stringify(objet)?.includes('"recu":{"nom":') ?? false;

/** Ce que l'application contient de pages et de composants, pour savoir si le lecteur est à écrire. */
export const emploieLesSuites = (a: Application): boolean => recoitUneSuite([a.ecrans, a.composants, a.disposition]) || JSON.stringify([a.ecrans, a.composants, a.disposition]).includes('"operation":"arreterReponse"');

/** Sans rien recevoir pendant ce temps (ou le délai de la source, s'il est plus long), la réponse est perdue. */
export const SILENCE_DE_SUITE = 120_000;
export const SUITE_INTERROMPUE = "La réponse s'est interrompue avant la fin.";
export const SUITE_TROP_LONGUE = 'La réponse du serveur est trop volumineuse.';

export const SUITES_JS = String.raw`
/** Les réponses reçues peu à peu, encore ouvertes : dans toute l'application, et par page. */
const suites = new Set();
export const arreterLesReponses = () => { for (const suite of [...suites]) suite.arreter(); };
globalThis.addEventListener?.('humalis:cache-session-vide', () => { for (const suite of [...suites]) if (suite.session) suite.arreter(); });
export function suitesDeLaPage() {
  const ouvertes = new Set();
  nettoyer(() => { for (const suite of [...ouvertes]) suite.arreter(); });
  return ouvertes;
}
/** Une ligne reçue, et la fiche qu'elle finit ; une ligne illisible est sautée. */
function lecteurDeSuite(enEvenements) {
  const lire = (texte) => { try { const v = JSON.parse(texte); return v !== null && typeof v === 'object' && !Array.isArray(v) ? v : undefined; } catch { return undefined; } };
  let garde = '';
  return (ligne) => {
    if (!enEvenements) return lire(ligne);
    if (!ligne.startsWith('data:')) { garde = ''; return undefined; }
    const texte = ligne.slice(5).trimStart();
    // Une fiche écrite sur plusieurs lignes ; ce qui n'en commence pas une (« ping », « [DONE] ») n'attend pas de suite.
    garde = garde === '' ? texte : garde + '\n' + texte;
    const fiche = lire(garde);
    if (fiche !== undefined || !garde.startsWith('{')) garde = '';
    return fiche;
  };
}
async function recevoirDeLaSource(adresse, donnees, surFiche, options) {
  const source = SOURCES[options.source], controle = new AbortController();
  const suite = { session: source.session, arretee: false, arreter() { suite.arretee = true; controle.abort(); } };
  suites.add(suite); options.page?.add(suite);
  let minuteur, commencee = false, duBloc = false;
  const veiller = () => { clearTimeout(minuteur); minuteur = setTimeout(() => controle.abort(), Math.max(${SILENCE_DE_SUITE}, source.delai * 1000)); };
  try {
    const requete = { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson, text/event-stream, application/json' }, body: JSON.stringify(source.noms.envoyes(await preparer(donnees))) };
    const { url, entetes } = appelPret(adresse, requete, options, source), depuis = preuve?.combien() ?? 0;
    let reponse;
    for (let prouvee = false; ; prouvee = true) {
      veiller();
      reponse = await (source.session ? envoyerAvecJeton : fetch)(url, { ...requete, headers: entetes, credentials: source.session ? 'include' : 'omit', redirect: 'follow', signal: controle.signal });
      if (reponse.ok) break;
      const corps = await reponse.json().catch(() => undefined);
      if (prouvee || !source.compte || !preuveDemandee(reponse.status, corps)) {
        const message = suivre(corps, source.erreur);
        throw new ErreurSource(reponse.status, typeof message === 'string' ? message : '');
      }
      clearTimeout(minuteur);
      await preuve.assurer(depuis).catch((erreur) => { throw new ErreurSource(403, erreur.message); });
      ajouterCsrf(entetes);
    }
    commencee = true;
    cacheDesSources.vider(source.base);
    if (!reponse.body) return;
    const lire = lecteurDeSuite((reponse.headers.get('content-type') ?? '').includes('text/event-stream'));
    const lecteur = reponse.body.getReader(), decodeur = new TextDecoder();
    let reste = '', octets = 0, lues = 0, illisibles = 0;
    for (let fini = false; !fini; ) {
      veiller();
      const { value, done } = await lecteur.read();
      clearTimeout(minuteur);
      fini = done;
      octets += value?.length ?? 0;
      if (octets > 8388608) throw new ReponseIllisible(${JSON.stringify(SUITE_TROP_LONGUE)});
      reste += value ? decodeur.decode(value, { stream: true }) : decodeur.decode();
      const lignes = reste.split(/\r?\n/);
      reste = fini ? '' : lignes.pop();
      for (const ligne of lignes) {
        const fiche = lire(ligne);
        if (suite.arretee) return;
        if (fiche === undefined) { if (ligne.trim() !== '') illisibles++; continue; }
        lues++;
        duBloc = true;
        // Le bloc s'est arrêté en chemin (un envoi refusé, dont le message est déjà dit ou gardé) : l'événement aussi.
        if ((await surFiche(source.noms.recus(fiche))) !== true) {
          if (options.temoin) options.temoin.refuse = true;
          return;
        }
        duBloc = false;
        if (suite.arretee) return;
      }
    }
    if (lues === 0 && illisibles > 0) lireReponse(ILLISIBLE, undefined, true);
  } catch (erreur) {
    // « refuser … » dans le bloc : l'erreur est celle de la page.
    if (duBloc) throw erreur;
    if (suite.arretee) return;
    const message = commencee && !(erreur instanceof ReponseIllisible) ? ${JSON.stringify(SUITE_INTERROMPUE)} : await messageDeLErreur(erreur, source);
    derniereRaison = message; dernierStatut = erreur instanceof ErreurSource && erreur.code > 0 ? erreur.code : null; echecs++;
    if (options.temoin) options.temoin.refuse = true;
    dire(message, 'erreur');
  } finally {
    clearTimeout(minuteur);
    suites.delete(suite); options.page?.delete(suite);
    controle.abort();
  }
}
`;
