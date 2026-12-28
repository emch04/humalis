/**
 * « dicter dans champ "Message" » sur le web : le module `humalis/dictee.js`, avec la reconnaissance du navigateur
 * (SpeechRecognition). Sans « sinon en ligne », elle est exigée sur l'appareil (processLocally) ou n'a pas lieu : un navigateur
 * qui ne sait pas le garantir n'est pas employé. Les règles : dictee.ts.
 */
import type { Application } from '../../ri/types.js';
import { DICTEE_MAX, dictees, MESSAGES_DICTEE, regionDeDictee, SILENCE_DE_DICTEE } from './dictee.js';

export const NOMS_DICTEE = ['dicter', 'arreterDictee', 'uneDicteeEnCours', 'dicteePossible', 'finirLaDicteeAvecLaPage', 'finDeLaDictee'];

/** Une partie du programme qui dicte. */
export const dicte = (objet: unknown): boolean => JSON.stringify(objet)?.includes('"operation":"dicter"') ?? false;

/** Le texte d'une dictée, posé après ce qui est écrit : `poser(texte, sure)` reçoit ce qui est entendu de la phrase en cours. */
export const TEXTE_DICTE_JS = String.raw`
function texteDicte(lire, ecrire) {
  const mots = (texte) => texte.split(/\s+/).filter(Boolean);
  const joindre = (avant, suite) => {
    if (suite === '') return avant;
    if (avant === '') return suite.charAt(0).toUpperCase() + suite.slice(1);
    return avant + (/\s$/.test(avant) || /^[.,;:!?…)]/.test(suite) ? '' : ' ') + suite;
  };
  let base = '', dernier, vus = 0, sautes = 0;
  return (texte, sure) => {
    const actuel = String(lire() ?? '');
    // La personne a écrit (ou vidé le champ) : ce qui était affiché est à elle, et ces mots ne reviennent pas.
    if (actuel !== dernier) { base = actuel; sautes = vus; }
    const entendus = mots(texte);
    dernier = joindre(base, entendus.slice(sautes).join(' '));
    if (dernier !== actuel) ecrire(dernier);
    vus = entendus.length;
    if (sure) { base = dernier; vus = 0; sautes = 0; }
  };
}
`;

export function dicteeJs(application: Application): string {
  const premiere = dictees(application)[0];
  const m = (texte: string) => JSON.stringify(texte);
  return `// Produit par Humalis : le texte dicté, écrit pendant que la personne parle.
import { signal, nettoyer } from './moteur.js';

const SILENCE = ${SILENCE_DE_DICTEE}, DUREE_MAX = ${DICTEE_MAX};
const REGIONS = ${JSON.stringify(Object.fromEntries((['fr', 'en', 'es', 'pt', 'sw', 'ln']).map((c) => [c, regionDeDictee(c)])))};
const Reconnaissance = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;
const enCours = signal(false), possible = signal(false);
let finir = null, demandee = false, termine = null;

export const uneDicteeEnCours = () => enCours.v;
/** L'onde du micro (onde.js), s'il y en a une dans la page : au repos tant que la langue s'installe, vivante pendant l'écoute. */
const montrerLeMicro = (etat) => { globalThis.humalisMicro?.(etat); };
/** « arreter la dictee » : ce qui est écrit reste. */
export const arreterDictee = () => { finir?.(); };
/** Avant un enregistrement ou une conversation : la dictée finit, et le micro est rendu. */
export const finDeLaDictee = () => { arreterDictee(); return termine ?? Promise.resolve(); };
export const finirLaDicteeAvecLaPage = () => nettoyer(arreterDictee);
globalThis.addEventListener?.('pagehide', arreterDictee);
globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') arreterDictee(); });
${TEXTE_DICTE_JS}
const regionDe = (langue) => REGIONS[langue] ?? langue;
/** Ce que l'appareil sait faire seul : 'available', 'downloadable', 'downloading' ou 'unavailable'. */
async function surLAppareil(langue) {
  if (!Reconnaissance?.available) return 'unavailable';
  try { return await Reconnaissance.available({ langs: [regionDe(langue)], processLocally: true }); } catch { return 'unavailable'; }
}
/** « si la dictee est possible : » : demandé une fois, à la première lecture. */
export function dicteePossible(langue = ${m(premiere?.langue ?? 'fr')}, enLigne = ${premiere?.enLigne === true}) {
  if (!demandee) {
    demandee = true;
    if (Reconnaissance && enLigne) queueMicrotask(() => { possible.v = true; });
    else surLAppareil(langue).then((etat) => { possible.v = etat !== 'unavailable'; });
  }
  return possible.v;
}
const attendre = (promesse, delai) => Promise.race([promesse, new Promise((_, rate) => setTimeout(() => rate(new Error()), delai))]);
const RAISONS = { 'not-allowed': ${m(MESSAGES_DICTEE.micro)}, 'service-not-allowed': ${m(MESSAGES_DICTEE.refusee)}, 'audio-capture': ${m(MESSAGES_DICTEE.sansMicro)}, network: ${m(MESSAGES_DICTEE.reseau)}, 'language-not-supported': ${m(MESSAGES_DICTEE.langue)} };

/** Écoute jusqu'à « arreter la dictee », la page quittée, 30 secondes de silence ou dix minutes. Vrai si tout s'est bien passé. */
export async function dicter(lire, ecrire, { langue, enLigne = false, occupe }, dansUnEssai = false) {
  const refuser = (texte) => {
    if (dansUnEssai) throw new Error(texte);
    window.dispatchEvent(new CustomEvent('humalis:message', { detail: { texte, genre: 'erreur' } }));
    return false;
  };
  if (enCours.v) return true;
  if (occupe?.()) return refuser(${m(MESSAGES_DICTEE.occupe)});
  if (!Reconnaissance) return refuser(${m(MESSAGES_DICTEE.indisponible)});
  enCours.v = true;
  let rendu;
  termine = new Promise((ok) => { rendu = ok; });
  let voulu = true, ecoute = null, minuteur, limite, raison = null;
  let renoncer;
  const arretee = new Promise((ok) => { renoncer = ok; });
  finir = () => { voulu = false; renoncer(); ecoute?.stop(); };
  try {
    montrerLeMicro({ attente: true });
    const etat = await surLAppareil(langue);
    let locale = etat === 'available';
    if (!locale && etat !== 'unavailable' && !enLigne) {
      // La langue s'installe une fois. Certains navigateurs ne répondent jamais : on n'attend pas sans fin.
      locale = await Promise.race([arretee, attendre(Reconnaissance.install({ langs: [regionDe(langue)], processLocally: true }), 60_000).catch(() => false)]);
      if (!locale && voulu) return refuser(${m(MESSAGES_DICTEE.installation)});
    }
    if (!voulu) return true;
    if (!locale && !enLigne) return refuser(Reconnaissance.available ? ${m(MESSAGES_DICTEE.langue)} : ${m(MESSAGES_DICTEE.indisponible)});
    const poser = texteDicte(lire, ecrire);
    const veiller = () => { clearTimeout(minuteur); minuteur = setTimeout(() => finir?.(), SILENCE); };
    limite = setTimeout(() => finir?.(), DUREE_MAX);
    veiller();
    montrerLeMicro({});
    // Le navigateur arrête souvent l'écoute après une phrase : elle reprend tant que la personne ne l'a pas finie.
    for (let breves = 0; voulu && raison === null && breves < 5; ) {
      const debut = Date.now();
      let entendu = '';
      await new Promise((fini) => {
        ecoute = new Reconnaissance();
        ecoute.lang = regionDe(langue);
        ecoute.continuous = true;
        ecoute.interimResults = true;
        if ('processLocally' in ecoute) ecoute.processLocally = locale;
        ecoute.onresult = (evenement) => {
          let provisoire = '';
          for (let i = evenement.resultIndex; i < evenement.results.length; i++) {
            const resultat = evenement.results[i], texte = resultat[0]?.transcript ?? '';
            if (resultat.isFinal) { if (texte.trim()) { veiller(); poser(texte, true); } entendu = ''; provisoire = ''; } else provisoire += texte;
          }
          if (provisoire.trim() && provisoire !== entendu) { entendu = provisoire; veiller(); poser(provisoire, false); }
        };
        ecoute.onerror = (evenement) => { if (evenement.error !== 'no-speech' && evenement.error !== 'aborted') raison = RAISONS[evenement.error] ?? ${m(MESSAGES_DICTEE.echec)}; };
        ecoute.onend = fini;
        try { ecoute.start(); } catch { raison = ${m(MESSAGES_DICTEE.echec)}; fini(); }
      });
      // Les derniers mots, jamais dits sûrs par le navigateur, restent.
      if (entendu) poser(entendu, true);
      breves = Date.now() - debut < 300 ? breves + 1 : 0;
      if (breves === 5) raison = ${m(MESSAGES_DICTEE.echec)};
    }
    return raison === null || !voulu || refuser(raison);
  } finally {
    clearTimeout(minuteur);
    clearTimeout(limite);
    finir = null;
    montrerLeMicro(null);
    enCours.v = false;
    termine = null;
    rendu();
  }
}
`;
}
