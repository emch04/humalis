/**
 * « verification humaine » : le contrôle anti-robots d'un formulaire, sans service imposé.
 *
 * Le programme dit seulement qu'il en veut un. Celui qui déploie choisit le fournisseur, au moment de compiler :
 * `HUMALIS_VERIFICATION_SCRIPT` (l'adresse https:// du script du fournisseur), `HUMALIS_VERIFICATION_CLE` (sa clé
 * publique) et `HUMALIS_VERIFICATION_OBJET` (le nom de l'objet global que son script pose sur la page) ;
 * `HUMALIS_VERIFICATION_ORIGINES`, facultatif, ajoute d'autres origines de scripts que ce fournisseur charge. Humalis
 * emploie l'interface que partagent les principaux fournisseurs : sur cet objet, `render(élément, { sitekey, callback,
 * 'expired-callback', 'error-callback' })` et `reset(widget)`. Aucun nom de service n'est écrit dans le code.
 *
 * Le formulaire ne part pas tant que le contrôle n'a pas donné son jeton ; après chaque envoi (réussi ou non), le
 * contrôle est remis à zéro : un jeton ne sert qu'une fois. La politique de contenu n'accepte le script du fournisseur
 * que sur les pages qui ont le contrôle. Le conteneur dit où en est le contrôle, pour le CSS du site : `data-etat="faite"`
 * tant qu'un jeton est gardé (retiré à son expiration, à une erreur et après chaque envoi), `data-etat="indisponible"`
 * quand le script du fournisseur n'a pas pu se charger.
 */
import type { Application } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { nomMontre } from '../../outils/cibles.js';

/** Le fournisseur choisi au déploiement : son script, sa clé publique, et les autres origines de scripts qu'il charge. */
export interface ReglageVerification {
  script: string;
  cle: string;
  /** Le nom de l'objet global que le script du fournisseur pose sur la page (un simple identifiant). */
  objet: string;
  origines: string[];
}

/** Un identifiant JavaScript simple, qui n'est pas un nom de l'objet de base (lu tel quel, jamais évalué). */
const IDENTIFIANT = /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/;
const NOMS_INTERDITS = new Set(['__proto__', 'constructor', 'prototype', 'eval', 'Function', 'window', 'globalThis', 'self', 'document', 'top', 'parent']);

/** Les textes du contrôle, traduits comme les autres messages de Humalis (src/i18n/messages.ts). */
export const TEXTES_VERIFICATION = {
  nom: 'Vérification anti-robots',
  nonReglee: 'La vérification anti-robots n’est pas réglée : ce formulaire ne peut pas partir.',
  indisponible: 'Le contrôle anti-robots n’a pas pu se charger. Rechargez la page.',
  aFaire: 'Faites la vérification anti-robots avant d’envoyer le formulaire.',
} as const;

const origineDe = (adresse: string): string => new URL(adresse).origin;

/** Le réglage lu dans l'environnement de la commande ; rien s'il n'est pas écrit. Une valeur invalide est refusée. */
export function lireReglageVerification(env: Record<string, string | undefined>): ReglageVerification | undefined {
  const script = env.HUMALIS_VERIFICATION_SCRIPT?.trim() ?? '';
  const cle = env.HUMALIS_VERIFICATION_CLE?.trim() ?? '';
  const objet = env.HUMALIS_VERIFICATION_OBJET?.trim() ?? '';
  if (!script && !cle && !objet) return undefined;
  if (!script) throw new Error('le réglage de la vérification anti-robots est incomplet : il manque HUMALIS_VERIFICATION_SCRIPT (l’adresse https:// du script du fournisseur).');
  if (!cle) throw new Error('le réglage de la vérification anti-robots est incomplet : il manque HUMALIS_VERIFICATION_CLE (la clé publique du fournisseur).');
  if (!objet) throw new Error('le réglage de la vérification anti-robots est incomplet : il manque HUMALIS_VERIFICATION_OBJET (le nom de l’objet global que le script du fournisseur pose sur la page ; voir sa documentation).');
  if (!IDENTIFIANT.test(objet) || NOMS_INTERDITS.has(objet)) throw new Error(`HUMALIS_VERIFICATION_OBJET (« ${objet} ») doit être le nom d’un objet global : des lettres sans accent, des chiffres, « _ » et « $ », sans point ni parenthèse.`);
  let url: URL;
  try {
    url = new URL(script);
  } catch {
    throw new Error(`HUMALIS_VERIFICATION_SCRIPT (« ${script} ») n’est pas une adresse : écrivez l’adresse https:// du script du fournisseur.`);
  }
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error(`HUMALIS_VERIFICATION_SCRIPT (« ${script} ») doit commencer par https:// : le script se charge sur une connexion sûre.`);
  if (!/^[A-Za-z0-9._~+\/=-]{1,200}$/.test(cle)) throw new Error('HUMALIS_VERIFICATION_CLE : la clé publique s’écrit avec des lettres, des chiffres et . _ ~ + / = - (200 caractères au plus).');
  const origines = (env.HUMALIS_VERIFICATION_ORIGINES ?? '').split(/[\s,]+/).filter(Boolean).map((o) => {
    let lue: URL;
    try {
      lue = new URL(o);
    } catch {
      throw new Error(`HUMALIS_VERIFICATION_ORIGINES : « ${o} » n’est pas une origine (https://exemple.fr).`);
    }
    if (lue.protocol !== 'https:' || lue.origin !== o.replace(/\/$/, '')) throw new Error(`HUMALIS_VERIFICATION_ORIGINES : « ${o} » n’est pas une origine https:// seule (https://exemple.fr, sans chemin).`);
    return lue.origin;
  });
  return { script: url.href, cle, objet, origines };
}

/** Les origines de scripts que la politique des pages du contrôle accepte en plus. */
export const originesDuReglage = (reglage: ReglageVerification): string[] => [...new Set([origineDe(reglage.script), ...reglage.origines])];

/** Les lignes des contrôles des pages et des composants. */
function lignesDesControles(application: Application): number[] {
  const lignes: number[] = [];
  const parcourir = (valeur: unknown): void => {
    if (Array.isArray(valeur)) valeur.forEach(parcourir);
    else if (valeur !== null && typeof valeur === 'object') {
      const objet = valeur as Record<string, unknown>;
      if (objet.type === 'widget' && objet.genre === 'verificationHumaine' && typeof objet.ligne === 'number') lignes.push(objet.ligne);
      Object.values(objet).forEach(parcourir);
    }
  };
  parcourir([application.ecrans, application.composants, application.disposition]);
  return [...new Set(lignes)].sort((a, b) => a - b);
}

/**
 * « verification humaine » sur une cible : refusée avec la ligne là où le contrôle d'un site ne peut pas marcher ;
 * sur le web et le site statique, un avertissement s'il n'est pas réglé.
 */
export function verifierVerificationHumaine(application: Application, cible: string, reglage: ReglageVerification | undefined): Diagnostic[] {
  const lignes = lignesDesControles(application);
  if (lignes.length === 0) return [];
  if (cible === 'web' || cible === 'statique') {
    if (reglage) return [];
    return [{ gravite: 'avertissement', ligne: lignes[0], message: 'la vérification anti-robots n’est pas réglée : le formulaire ne pourra pas partir. Choisissez un fournisseur et écrivez, avant de compiler, HUMALIS_VERIFICATION_SCRIPT (l’adresse https:// de son script), HUMALIS_VERIFICATION_CLE (sa clé publique) et HUMALIS_VERIFICATION_OBJET (le nom de l’objet que son script pose sur la page).' }];
  }
  // Le serveur, le programme et les cibles C ne produisent pas les pages : rien à dire.
  if (!['apple', 'android', 'windows', 'desktop'].includes(cible)) return [];
  const raison = cible === 'desktop'
    ? 'le fournisseur vérifie le nom du site, et une application de bureau n’en a pas'
    : 'une application ne passe pas par le contrôle anti-robots d’un site ; l’attestation de l’appareil n’est pas encore disponible';
  return lignes.map((ligne) => ({ gravite: 'erreur' as const, ligne, message: `« verification humaine » n’existe pas sur la cible ${nomMontre(cible)} : ${raison}.` }));
}

/**
 * Les adresses des pages qui ont le contrôle, pour leur politique de contenu dans `_headers` : « contact.html » (site
 * statique) donne /contact.html et /contact ; « contact/index.html » (moteur) /contact et /contact/ ; un paramètre
 * de chemin (« produit/_/index.html ») devient « * ».
 */
export function adressesDesPagesVerifiees(fichiers: Map<string, unknown>): string[] {
  const adresses: string[] = [];
  for (const [nom, contenu] of fichiers) {
    if (!nom.endsWith('.html') || typeof contenu !== 'string' || !contenu.includes('data-humalis-verification')) continue;
    const chemin = nom.replace(/^public\//, '').split('/').map((p) => (p === '_' ? '*' : p)).join('/');
    if (chemin === 'index.html') adresses.push('/');
    else if (chemin.endsWith('/index.html')) adresses.push(`/${chemin.slice(0, -'/index.html'.length)}`, `/${chemin.slice(0, -'index.html'.length)}`);
    else adresses.push(`/${chemin}`, `/${chemin.replace(/\.html$/, '')}`);
  }
  return [...new Set(adresses)];
}

/** Ce que `entetesDuSite` reçoit : les pages du contrôle et les origines de scripts qu'elles acceptent en plus. */
export function verificationDesEntetes(fichiers: Map<string, unknown>, reglage: ReglageVerification | undefined): { verification?: { chemins: string[]; origines: string[] } } {
  if (!reglage) return {};
  const chemins = adressesDesPagesVerifiees(fichiers);
  return chemins.length ? { verification: { chemins, origines: originesDuReglage(reglage) } } : {};
}

/** L'outil des pages : charge le script du fournisseur une fois, rend le contrôle, garde le jeton, le remet à zéro. */
export const VERIFICATION_HUMAINE_JS = `const verificationHumaine = { jeton: '', widget: undefined, objet: '', conteneur: undefined };
const scriptsVerification = new Map();

function chargerScriptVerification(adresse) {
  let chargement = scriptsVerification.get(adresse);
  if (!chargement) {
    chargement = new Promise((fait, rate) => {
      const script = document.createElement('script');
      script.src = adresse;
      script.async = true;
      script.addEventListener('load', () => fait());
      script.addEventListener('error', () => { scriptsVerification.delete(adresse); rate(new Error('script')); });
      document.head.append(script);
    });
    scriptsVerification.set(adresse, chargement);
  }
  return chargement;
}

/** L'objet du fournisseur (son nom vient du réglage), quand il est prêt (quelques secondes au plus après son script). */
function objetVerification(nom) {
  const api = nom && Object.hasOwn(window, nom) ? window[nom] : undefined;
  return api && typeof api.render === 'function' ? api : undefined;
}

function attendreVerification(nom, faire, essais = 50) {
  const api = objetVerification(nom);
  if (api) return faire(api);
  if (essais <= 0) return faire(undefined);
  setTimeout(() => attendreVerification(nom, faire, essais - 1), 100);
}

/** Le jeton gardé (ou vide), et l'état que le conteneur montre au CSS du site : « faite » tant qu'un jeton est gardé. */
function garderJetonVerification(jeton) {
  verificationHumaine.jeton = typeof jeton === 'string' ? jeton : '';
  const conteneur = verificationHumaine.conteneur;
  if (!conteneur) return;
  if (verificationHumaine.jeton) conteneur.setAttribute('data-etat', 'faite');
  else if (conteneur.getAttribute('data-etat') === 'faite') conteneur.removeAttribute('data-etat');
}

function activerVerificationHumaine(conteneur) {
  if (conteneur.hasAttribute('data-humalis-verification-actif')) return;
  conteneur.setAttribute('data-humalis-verification-actif', '');
  verificationHumaine.conteneur = conteneur;
  garderJetonVerification('');
  verificationHumaine.widget = undefined;
  const script = conteneur.getAttribute('data-script');
  const cle = conteneur.getAttribute('data-cle');
  const objet = conteneur.getAttribute('data-objet') || '';
  verificationHumaine.objet = objet;
  // Sans réglage, le contrôle dit déjà qu'il n'est pas réglé : rien ne se charge, le formulaire ne part pas.
  if (!script || !cle || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(objet)) return;
  const dire = () => {
    const message = document.createElement('p');
    message.setAttribute('class', 'humalis-verification-message');
    message.setAttribute('role', 'alert');
    message.textContent = conteneur.getAttribute('data-indisponible') || '';
    conteneur.replaceChildren(message);
    conteneur.setAttribute('data-etat', 'indisponible');
  };
  const zone = document.createElement('div');
  conteneur.replaceChildren(zone);
  chargerScriptVerification(script).then(() => attendreVerification(objet, (api) => {
    if (!api) return dire();
    const langue = conteneur.getAttribute('data-langue') || document.documentElement?.lang || undefined;
    try {
      verificationHumaine.widget = api.render(zone, {
        sitekey: cle,
        callback: (jeton) => garderJetonVerification(jeton),
        'expired-callback': () => garderJetonVerification(''),
        'error-callback': () => garderJetonVerification(''),
        ...(langue ? { hl: langue } : {}),
      });
    } catch {
      dire();
    }
  }), dire);
}

/** Le jeton donné par le contrôle (vide tant qu'il n'est pas fait, ou après son expiration). */
function jetonVerificationHumaine() {
  return verificationHumaine.jeton;
}

function verificationHumaineFaite() {
  return verificationHumaine.jeton !== '';
}

/** Après un envoi : un jeton ne sert qu'une fois ; le contrôle est à refaire. */
function reinitialiserVerificationHumaine() {
  garderJetonVerification('');
  const api = objetVerification(verificationHumaine.objet);
  if (verificationHumaine.widget !== undefined && api && typeof api.reset === 'function') {
    try { api.reset(verificationHumaine.widget); } catch {}
  }
}`;

/** Le site statique redessine la page : chaque contrôle est rendu de nouveau après le dessin. */
export const VERIFICATIONS_STATIQUE_JS = `function activerVerificationsHumaines() {
  for (const conteneur of document.querySelectorAll('[data-humalis-verification]')) activerVerificationHumaine(conteneur);
}`;

/** Les noms que l'outil donne aux pages. */
export const NOMS_VERIFICATION = ['activerVerificationHumaine', 'jetonVerificationHumaine', 'verificationHumaineFaite', 'reinitialiserVerificationHumaine'];

/** Le CSS du contrôle. */
export const CSS_VERIFICATION = `.humalis-verification { margin: 0.75rem 0; min-height: 4.5rem; }
.humalis-verification-message { margin: 0; color: var(--humalis-rouge, #b42318); }`;
