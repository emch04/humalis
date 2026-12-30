/**
 * `humalis/outils.js` et `humalis/navigation.js` : les outils des pages, en
 * modules : l'assembleur ne garde que ce qu'une page emploie. Les textes
 * (messages, formats, presse-papier…) sont ceux de la cible statique.
 */
import { NOTER_NAVIGATEUR_JS } from '../commun/noter.js';
import { JOURNAL_NAVIGATEUR_JS } from '../commun/journal.js';
import { gestesJs } from '../commun/gestes-web.js';
import { largeurJs } from '../commun/largeur-web.js';
import { MESSAGES_JS, LISTES_JS, STOCKAGE_JS, PRESSE_PAPIER_JS, QUESTIONS_JS } from '../statique/projet.js';
import { GENERALISTE_JS, NOMS_GENERALISTE, NOMS_MATHS_EXACTES } from '../web/generaliste.js';
import { elementsJs, exportsElements, type UsageElements } from '../statique/elements-js.js';
import { SUIVRE_LA_FIN_JS } from '../commun/fil.js';
import { FORMAT_JS, FORMAT_JS_LANGUES, TAILLE_JS, DATES_JS, FORMES_TEXTE_JS, NOMS_FORMES_TEXTE } from '../format.js';
import { CLE_LANGUE } from '../web/langue.js';
import { CLE_THEME } from '../web/theme.js';
import { chaine } from '../web/noms.js';
import { adresseDuLienJs, imageDuSiteJs } from '../commun/liens-et-champs.js';
import type { LangueRI } from '../../ri/types.js';
import { NOMS_VERIFICATION } from '../commun/verification-humaine.js';

export interface BesoinsOutils {
  usage: UsageElements;
  langues?: LangueRI[];
  /** « avec adresse par langue » : la langue se lit dans l'adresse (/en/…), et en changer change d'adresse. */
  parAdresse?: boolean;
  theme?: string;
}

/** Les éléments de la cible statique, adaptés : un carrousel ou un œil s'active élément par élément. */
function elementsMoteur(usage: UsageElements): string {
  // Le fil est déjà parmi les outils (suivreLeBas), élément par élément.
  return elementsJs({ ...usage, fil: false })
    .replace(
      /function activerCarrousels\(\) \{\n\s*for \(const minuterie of minuteries\.values\(\)\) clearInterval\(minuterie\);\n\s*minuteries\.clear\(\);\n\s*for \(const section of document\.querySelectorAll\('\[data-humalis-carrousel\]'\)\) \{/,
      "function activerCarrousel(element) {\n    nettoyer(() => clearInterval(minuteries.get(element.getAttribute('data-humalis-carrousel'))));\n    for (const section of [element]) {",
    )
    .replace(
      /function activerMotsDePasse\(\) \{\n\s*for \(const champ of document\.querySelectorAll\('input\[type="password"\]:not\(\[data-humalis-oeil\]\)'\)\) \{/,
      'function activerMotDePasse(element) {\n    for (const champ of [element]) {',
    );
}

export function outilsJs(b: BesoinsOutils): string {
  const { usage, langues, theme, parAdresse } = b;
  const exportes = [
    'creer', 'afficherMessage', 'planifier', 'planificateur', 'arreterMinuteries', 'minuteriesDeCouche', 'ecouterRaccourcis', 'mouvementReduit', 'themeSombre', 'themeAutomatique', 'horsLigne', 'derniereLecture', 'noterHorsLigne', 'cliquer', 'focaliser', 'fenetre', 'observerLeBas', 'blocReglable', 'suivreLeBas', 'glisserHumalis', 'zoomHumalis', 'titreDeLaPage', 'descriptionDeLaPage',
    'retirerPremier', ...NOMS_GENERALISTE, ...NOMS_MATHS_EXACTES, 'estDecimalHumalis', 'decimalHumalis', 'bornerQuotientDecimalHumalis', 'elementHumalis', 'raisonHumalis', 'entierHumalis', 'bornesHumalis', 'avecElementHumalis', 'changerElementHumalis', 'copieHumalis', 'listeHumalis', 'trierNombresHumalis', 'racineHumalis', 'resteHumalis', 'quotientHumalis', 'grouper', 'formaterNombre', 'formaterDate', 'formaterArgent', 'accorder', 'formaterTaille', 'dateDuJour', 'maintenant', 'decalerDate', 'joursEntre', 'jourLocal', 'formaterDepuis', ...NOMS_FORMES_TEXTE,
    'lireMemoire', 'garderMemoire', 'memoriserSecret', 'lirePartage', 'garderPartage', 'copier', 'partager', 'telechargerCsv', 'octetsDuFichierHumalis', 'confirmer', 'noter', 'journalHumalis', 'imageDuSite',
    ...exportsElements(usage),
    ...(usage.carrousel ? ['activerCarrousel'] : []),
    ...(usage.motDePasse ? ['activerMotDePasse'] : []),
    ...(usage.zoneCode ? ['activerZoneDeCode'] : []),
    ...(usage.vueDocument ? ['activerVueDocument'] : []),
    ...(usage.verification ? NOMS_VERIFICATION : []),
    ...(langues ? ['t', 'langue', 'changerLangue', 'langueAutomatique', 'relireLangue'] : []),
    ...(theme !== undefined ? ['definirTheme'] : []),
  ];
  return `// Produit par Humalis : les outils des pages. L'assembleur ne garde que ce qui sert.
import { signal, effet, nettoyer, executer } from './moteur.js';

/** « en base64 de piece », « octets de piece » : le contenu d'un fichier choisi. Raté, l'erreur est levée, ou dite avec « dire ». */
async function octetsDuFichierHumalis(fichier, dire) {
  const lire = async () => {
    const brut = fichier?.brut;
    if (!(brut instanceof Blob)) throw new Error("Choisissez d'abord un fichier.");
    if (brut.size > 25 * 1024 * 1024) throw new Error('Ce fichier est trop gros : 25 Mo au plus.');
    try { return new Uint8Array(await brut.arrayBuffer()); } catch { throw new Error("Le fichier n'a pas pu être lu."); }
  };
  if (!dire) return lire();
  try { return await lire(); } catch (erreur) { dire(erreur.message, 'erreur'); return null; }
}

/** Crée un élément, pour les zones dessinées d'un bloc (cartes, étoiles…). */
function creer(balise, attributs, ...enfants) {
  const element = document.createElement(balise);
  for (const [nom, valeur] of Object.entries(attributs)) {
    if (valeur === undefined || valeur === null || valeur === false) continue;
    if (nom === 'value' && (balise === 'option' || attributs.type === 'radio')) element.setAttribute('value', String(valeur));
    else if (nom === 'value') element.value = String(valeur);
    else if (nom === 'oninput') element.addEventListener('input', valeur);
    else if (nom.startsWith('on')) element.addEventListener(nom.slice(2), () => executer(valeur));
    else if (['src', 'href', 'poster', 'action', 'formaction'].includes(nom)) {
      const serree = String(valeur).split('').filter((c) => c > ' ').join('').toLowerCase();
      if (serree.startsWith('javascript:') || serree.startsWith('vbscript:') || (serree.startsWith('data:') && ((nom !== 'src' && nom !== 'poster') || !/^data:(?:image|audio|video)\\//.test(serree)))) continue;
      element.setAttribute(nom, String(valeur));
    }
    else element.setAttribute(nom, String(valeur));
  }
  for (const enfant of enfants) element.append(enfant instanceof Node ? enfant : String(enfant));
  return element;
}

/** Le chemin d'une image lu dans une variable ou les données : une adresse reste telle quelle, un chemin local part de la racine du site (même sous « /fiche/frieren »). */
${imageDuSiteJs('imageDuSite', '/')}
const TOUCHES = {
  entree: 'enter', echap: 'escape', espace: ' ', tab: 'tab', suppr: 'delete', retour: 'backspace',
  haut: 'arrowup', bas: 'arrowdown', gauche: 'arrowleft', droite: 'arrowright', debut: 'home', fin: 'end', plus: '+', moins: '-',
};

function correspond(evenement, touches) {
  const morceaux = touches.split('+');
  const touche = morceaux.pop();
  const voulue = TOUCHES[touche] ?? touche;
  // « \\\\ » n'a pas sa touche sur tous les claviers : celle qui l'écrit, ou celle qui est à sa place.
  if (evenement.key?.toLowerCase() !== voulue && !(voulue === '\\\\' && morceaux.length && evenement.code === 'Backslash')) return false;
  if (morceaux.includes('controle') !== (evenement.ctrlKey || evenement.metaKey)) return false;
  if (morceaux.includes('alt') !== evenement.altKey) return false;
  return ['/', '?', '+', '-', '\\\\'].includes(voulue) || morceaux.includes('maj') === evenement.shiftKey;
}

/** Les raccourcis d'une couche : une touche imprimable seule ne compte pas dans un champ. */
function ecouterRaccourcis(raccourcis) {
  const ecouteur = (evenement) => {
    // Un champ rempli par le navigateur envoie une frappe sans nom de touche.
    if (evenement.repeat || evenement.isComposing || !evenement.key) return;
    const actif = document.activeElement;
    for (const [touches, faire, dans] of raccourcis) {
      if (!correspond(evenement, touches)) continue;
      if (dans !== undefined && !actif?.closest('[data-humalis="' + CSS.escape(dans) + '"]')) continue;
      const saisie = actif?.matches?.('input, textarea, select, [contenteditable]');
      if (dans === undefined && !touches.includes('+') && evenement.key.length === 1 && saisie) continue;
      const fenetreOuverte = document.querySelector('dialog[open]');
      if (fenetreOuverte && touches !== 'echap' && !fenetreOuverte.contains(actif)) continue;
      evenement.preventDefault();
      executer(faire);
      return;
    }
  };
  document.addEventListener('keydown', ecouteur);
  nettoyer(() => document.removeEventListener('keydown', ecouteur));
}

function cliquer(id) {
  document.querySelector('[data-humalis="' + CSS.escape(id) + '"]')?.click();
}

function focaliser(id) {
  document.querySelector('[data-humalis="' + CSS.escape(id) + '"]')?.focus();
}

const minuteriesEnCours = new Set();

/** Une minuterie : annulée quand on change de page. */
function planifier(faire, millisecondes, options = {}) {
  let occupe = false;
  let id;
  const annuler = () => {
    clearInterval(id);
    clearTimeout(id);
    minuteriesEnCours.delete(annuler);
    options.fin?.(annuler);
  };
  const tour = async () => {
    if (options.tantQue && !options.tantQue()) return annuler();
    if (occupe || (options.repete && document.hidden)) return;
    occupe = true;
    await executer(() => faire(annuler));
    occupe = false;
    if (!options.repete) annuler();
  };
  id = options.repete ? setInterval(tour, millisecondes) : setTimeout(tour, millisecondes);
  if (!options.couche) minuteriesEnCours.add(annuler);
  return annuler;
}

/** Les minuteries lancées par un événement d'une couche : elles vivent et meurent avec elle. */
function planificateur() {
  const miennes = new Set();
  nettoyer(() => {
    for (const annuler of [...miennes]) annuler();
  });
  return (faire, millisecondes, options = {}) => {
    const annuler = planifier(faire, millisecondes, { ...options, couche: true, fin: (a) => miennes.delete(a) });
    miennes.add(annuler);
    return annuler;
  };
}

function arreterMinuteries() {
  for (const annuler of [...minuteriesEnCours]) annuler();
}

/** Les minuteries écrites dans une couche : elles existent tant que leur condition est vraie. */
function minuteriesDeCouche(liste) {
  for (const m of liste) {
    let annuler;
    effet(() => {
      const voulue = !m.arretee && (m.actif ? m.actif() : true);
      if (voulue && !annuler) {
        annuler = planifier((arreter) => {
          if (!m.repete) m.arretee = true;
          return m.faire(() => {
            m.arretee = true;
            arreter();
          });
        }, m.millisecondes(), { repete: m.repete, couche: true });
      } else if (!voulue && annuler) {
        annuler();
        annuler = undefined;
      }
    });
    nettoyer(() => annuler?.());
  }
}

const media = (requete, repli) => {
  const liste = globalThis.matchMedia?.(requete);
  const boite = signal(liste?.matches ?? repli);
  liste?.addEventListener('change', () => {
    boite.v = liste.matches;
  });
  return boite;
};
const animationsReduites = media('(prefers-reduced-motion: reduce)', false);
const schemaSombre = media('(prefers-color-scheme: dark)', false);
// Hors d'un navigateur (Node, un test, un worker), le thème n'est pas choisi : les fonctions du projet se chargent quand même.
const themeChoisi = signal(globalThis.document?.documentElement.dataset.theme ?? '');
const mouvementReduit = () => animationsReduites.v;
const themeSombre = () => (themeChoisi.v ? themeChoisi.v === 'sombre' : schemaSombre.v);
/** « theme est automatique » : ni le visiteur ni le projet n'a fixé le thème, il suit celui du système. */
const themeAutomatique = () => !themeChoisi.v;
/** « hors ligne » et « derniere lecture » : ce que l'état du serveur affiche (serveur.js) ; sans API à compte, ce que dit le navigateur. */
const horsLigneVu = signal(false), lectureVue = signal(null);
let suiviParLeServeur = false;
const horsLigne = () => horsLigneVu.v;
const derniereLecture = () => lectureVue.v;
function noterHorsLigne(oui, lecture) { suiviParLeServeur = true; horsLigneVu.v = oui; lectureVue.v = lecture; }
for (const nom of ['online', 'offline']) globalThis.addEventListener?.(nom, () => { if (!suiviParLeServeur) horsLigneVu.v = nom === 'offline'; });
if (globalThis.navigator?.onLine === false) horsLigneVu.v = true;

/** L'onglet suit le premier titre, quand il change. */
function titreDeLaPage(f) {
  let premier = true;
  effet(() => {
    const titre = String(f() ?? '').trim();
    if (!premier && titre) document.title = titre;
    premier = false;
  });
}

/** La description de la page suit la langue choisie. */
function descriptionDeLaPage(f) {
  let premier = true;
  effet(() => {
    const description = String(f() ?? '');
    if (!premier) document.querySelector('meta[name="description"]')?.setAttribute('content', description);
    premier = false;
  });
}

/** Une fenêtre : le navigateur garde le focus dedans ; à la fermeture, il revient là où il était. */
let exemplairesDeFenetre = 0;
function fenetre(dialogue, ouverte, fermer, obligatoire) {
  let retour = null;
  // Une fenêtre dans un composant répété : chaque exemplaire a ses propres identifiants, que aria-labelledby suit.
  if (++exemplairesDeFenetre > 1) {
    for (const attribut of ['aria-labelledby', 'aria-describedby']) {
      const id = dialogue.getAttribute(attribut);
      const cible = id && dialogue.querySelector('[id="' + id + '"]');
      if (!cible) continue;
      cible.id = id + '-' + exemplairesDeFenetre;
      dialogue.setAttribute(attribut, cible.id);
    }
  }
  const compter = () => document.documentElement.classList.toggle('humalis-fenetre-ouverte', document.querySelector('dialog[open]') !== null);
  dialogue.addEventListener('cancel', (evenement) => {
    evenement.preventDefault();
    if (!obligatoire) executer(fermer);
  });
  dialogue.addEventListener('click', (evenement) => {
    if (evenement.target === dialogue && !obligatoire) executer(fermer);
  });
  effet(() => {
    const voulue = Boolean(ouverte());
    if (voulue && !dialogue.open) {
      retour = document.activeElement;
      if (typeof dialogue.showModal === 'function') dialogue.showModal();
      else dialogue.setAttribute('open', '');
    } else if (!voulue && dialogue.open) {
      dialogue.close();
      retour?.focus?.();
      retour = null;
    }
    compter();
    // Les messages s'affichent dans la fenêtre ouverte, sinon ils seraient cachés derrière elle.
    placerLesMessages();
  });
  nettoyer(() => {
    if (dialogue.open) dialogue.close();
    compter();
  });
}

${SUIVRE_LA_FIN_JS.replace(/^ {2}/gm, '')}/** Le fil s'arrête avec ce qui l'a dessiné (la page, un « si », une fenêtre). */
function suivreLeBas(zone, garder) {
  nettoyer(suivreLaFin(zone, undefined, garder));
}

/** « arrive en bas de » : la suite se charge quand le bas du bloc approche ; trois chargements sans effet arrêtent l'observation. */
function observerLeBas(sentinelle, faire) {
  if (typeof IntersectionObserver === 'undefined') return;
  let enCours = false;
  let sansEffet = 0;
  let hauteurAvant = 0;
  const observateur = new IntersectionObserver((entrees) => {
    for (const entree of entrees) {
      if (!entree.isIntersecting || enCours) continue;
      enCours = true;
      const hauteur = document.querySelector('main').scrollHeight;
      sansEffet = hauteur > hauteurAvant ? 0 : sansEffet + 1;
      hauteurAvant = hauteur;
      if (sansEffet >= 3) {
        observateur.disconnect();
        return;
      }
      executer(faire).finally(() => {
        enCours = false;
        observateur.unobserve(sentinelle);
        requestAnimationFrame(() => observateur.observe(sentinelle));
      });
    }
  }, { rootMargin: '400px' });
  observateur.observe(sentinelle);
  nettoyer(() => observateur.disconnect());
}
${gestesJs((faire) => `executer(${faire})`)}${largeurJs('ecrire')}
/** La largeur suit sa variable, et la poignée s'en va avec ce qui l'a dessinée. */
function blocReglable(bloc, reglage) {
  largeurReglable(bloc, reglage);
  effet(() => {
    reglage.lire();
    bloc.largeurHumalis.placer();
  });
  nettoyer(bloc.largeurHumalis.arreter);
}

${MESSAGES_JS}${LISTES_JS}${GENERALISTE_JS}
${langues ? FORMAT_JS_LANGUES : FORMAT_JS}
${TAILLE_JS}
${DATES_JS}
${FORMES_TEXTE_JS}
${STOCKAGE_JS}
/**
 * « memorisee en secret » (application de bureau) : la variable est gardée chiffrée dans le coffre de
 * l'ordinateur (le trousseau sur Mac), par le processus principal, jamais dans le stockage du navigateur.
 * Elle commence à sa valeur de départ, prend celle du coffre dès qu'il répond, puis chaque changement y
 * est gardé. Une valeur changée avant la réponse du coffre l'emporte. Sans coffre, elle reste en mémoire.
 */
function memoriserSecret(cle, variable) {
  const coffre = typeof window === 'undefined' ? undefined : window.humalisCoffre;
  let connue = JSON.stringify(variable.x);
  let lue = !coffre;
  let changee = false;
  const ecrire = (texte) => {
    coffre?.ecrire(cle, texte).catch(() => {
      // Le coffre refuse : la valeur reste en mémoire.
    });
  };
  effet(() => {
    const texte = JSON.stringify(variable.v);
    // La valeur de départ, ou celle que le coffre vient de rendre : rien à garder.
    if (texte === connue) return;
    connue = texte;
    changee = true;
    if (lue) ecrire(texte);
  });
  if (!coffre) return;
  coffre
    .lire(cle)
    .then((gardee) => {
      // « null » : effacé quand la personne est partie, ou rien de gardé.
      if (gardee === null || gardee === 'null' || changee) return;
      connue = gardee;
      variable.v = JSON.parse(gardee);
    })
    .catch(() => {
      // Rien de gardé, ou illisible : la valeur de départ reste.
    })
    .finally(() => {
      lue = true;
      if (changee) ecrire(connue);
    });
}
${elementsMoteur(usage)}${PRESSE_PAPIER_JS}${NOTER_NAVIGATEUR_JS}${JOURNAL_NAVIGATEUR_JS}${QUESTIONS_JS}${langues ? langueMoteur(langues, parAdresse) : ''}${theme !== undefined ? themeMoteur(theme) : ''}
export { ${[...new Set(exportes)].join(', ')} };
`;
}

function langueMoteur(langues: LangueRI[], parAdresse = false): string {
  return `
const LANGUES = [${langues.map((l) => chaine(l.code)).join(', ')}];
const langueCourante = signal(LANGUES[0]);

/** La première langue du site que demande le navigateur, sinon la première du site. */
function langueDuNavigateur() {
  for (const demandee of navigator.languages ?? [navigator.language]) {
    const code = String(demandee).slice(0, 2).toLowerCase();
    if (LANGUES.includes(code)) return code;
  }
  return LANGUES[0];
}
${parAdresse ? `
/** « avec adresse par langue » : la langue écrite au début de l'adresse (/en/…), sinon la première. */
function langueDeDepart() {
  const premier = location.pathname.split('/')[1];
  return LANGUES.includes(premier) && premier !== LANGUES[0] ? premier : LANGUES[0];
}

/** Le même chemin dans une autre langue : « /en/menu » devient « /menu » ou « /es/menu ». */
function cheminEnLangue(chemin, code) {
  const actuelle = langueDeDepart();
  const sans = actuelle === LANGUES[0] ? chemin : chemin.slice(1 + actuelle.length) || '/';
  return code === LANGUES[0] ? sans : '/' + code + (sans === '/' ? '/' : sans);
}

/** Change de langue : la même page, à l'adresse de cette langue. */
function changerLangue(code) {
  if (code === 'automatique') code = langueDuNavigateur();
  if (code === langueCourante.v) return;
  location.assign(cheminEnLangue(location.pathname, code) + location.search + location.hash);
}

/** L'adresse dit la langue : elle est automatique quand c'est celle du navigateur. */
const langueAutomatique = () => langueCourante.v === langueDuNavigateur();
` : `
/** La personne n'a pas choisi : la langue suit le navigateur. */
const suitLeNavigateur = signal(true);
const langueAutomatique = () => suitLeNavigateur.v;

function langueDeDepart() {
  try {
    const gardee = localStorage.getItem(${chaine(CLE_LANGUE)});
    if (LANGUES.includes(gardee)) { suitLeNavigateur.v = false; return gardee; }
  } catch {
    // Stockage refusé : on suit le navigateur.
  }
  return langueDuNavigateur();
}
`}
/** Après la reprise : la page est écrite dans la langue de base, on passe à celle de la personne. */
function relireLangue() {
  langueCourante.v = langueDeDepart();
  document.documentElement.lang = langueCourante.x;
}

function t(versions) {
  const code = langueCourante.v;
  return versions[code] ?? versions[LANGUES[0]] ?? '';
}

function langue() {
  return langueCourante.v;
}

${parAdresse ? '' : `/** Change la langue et garde le choix ; « automatique » l'efface, et la langue du navigateur revient. */
function changerLangue(code) {
  suitLeNavigateur.v = code === 'automatique';
  langueCourante.v = suitLeNavigateur.x ? langueDuNavigateur() : code;
  document.documentElement.lang = langueCourante.x;
  try {
    if (suitLeNavigateur.x) localStorage.removeItem(${chaine(CLE_LANGUE)});
    else localStorage.setItem(${chaine(CLE_LANGUE)}, code);
  } catch {
    // Sans stockage, le choix vaut jusqu'au rechargement.
  }
}
`}`;
}

function themeMoteur(defaut: string): string {
  return `
const THEME_PAR_DEFAUT = ${chaine(defaut)};

function definirTheme(theme) {
  if (theme === 'bascule') {
    const affiche = document.documentElement.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair');
    theme = affiche === 'sombre' ? 'clair' : 'sombre';
  }
  try {
    if (theme === 'automatique') localStorage.removeItem(${chaine(CLE_THEME)});
    else localStorage.setItem(${chaine(CLE_THEME)}, theme);
  } catch {
    // Stockage refusé : le choix vaut pour cette visite seulement.
  }
  const choisi = theme === 'automatique' ? THEME_PAR_DEFAUT : theme;
  if (choisi) document.documentElement.dataset.theme = choisi;
  else delete document.documentElement.dataset.theme;
  themeChoisi.v = choisi;
}
`;
}

export interface RouteMoteur {
  chemin: string;
  fichier: string;
}

/** navigation.js : démarrer les couches, changer de page sans recharger. */
/** L'adresse d'une page, avec ou sans « / » à la fin ; un paramètre prend tout un morceau. */
export const motifDeRoute = (chemin: string): string => `^${chemin.replace(/\/+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/:([A-Za-z0-9_]+)/g, '([^/]+)')}/?$`;

export function navigationJs(routes: RouteMoteur[], options: { partages: boolean; session: boolean; langues: boolean; pages: Map<string, string>; minuteries: boolean; raccourcis: boolean; planifie: boolean; adressesRecues: boolean; languesAdresse?: string[] }): string {
  const table = routes.map((r) => {
    const noms = [...r.chemin.matchAll(/:([A-Za-z0-9_]+)/g)].map((m) => m[1]);
    return `  { m: /${motifDeRoute(r.chemin).replace(/\//g, '\\/')}/, n: ${JSON.stringify(noms)}, f: ${chaine(r.fichier)} },`;
  });
  // Seulement ce que le site emploie : le reste ne part pas dans le navigateur.
  const outilsNav = [
    ...(options.minuteries ? ['minuteriesDeCouche'] : []),
    ...(options.raccourcis ? ['ecouterRaccourcis'] : []),
    ...(options.planifie ? ['arreterMinuteries'] : []),
    'afficherMessage',
    ...(options.langues ? ['relireLangue'] : []),
  ];
  return `// Produit par Humalis : ouvrir une page, changer de page sans recharger.
import { racine, parcourir, nettoyer, appliquer, executer, signal } from './moteur.js';
${outilsNav.length ? `import { ${outilsNav.join(', ')} } from './outils.js';\n` : ''}
${options.partages ? "import { relirePartages } from './partages.js';\n" : ''}${options.session ? "import { relireSession, utilisateur } from './serveur.js';\n" : ''}
const ROUTES = [
${table.join('\n')}
];
${options.languesAdresse?.length ? `
// « avec adresse par langue » : « /en » devant chaque page anglaise ; le reste du routeur ne le voit pas.
const LANGUES_ADRESSE = ${JSON.stringify(options.languesAdresse)};
const BASE = (() => { const p = location.pathname.split('/')[1]; return LANGUES_ADRESSE.includes(p) ? '/' + p : ''; })();
const sansBase = (chemin) => (BASE && (chemin === BASE || chemin.startsWith(BASE + '/')) ? chemin.slice(BASE.length) || '/' : chemin);
/** Seules les pages du site ont une adresse par langue : un fichier (« /presse.pdf ») garde la sienne. */
const estUnePage = (chemin) => ROUTES.some((route) => route.m.test(chemin.split(/[?#]/)[0] || '/'));
const avecBase = (chemin) => (BASE && chemin.startsWith('/') && !chemin.startsWith('//') && sansBase(chemin) === chemin && estUnePage(chemin) ? BASE + chemin : chemin);
export const adresseDansLaLangue = avecBase;
` : `
const BASE = '';
const sansBase = (chemin) => chemin;
const avecBase = (chemin) => chemin;
`}
const PAGES = ${JSON.stringify(Object.fromEntries(options.pages))};

const registre = new Map();
let actives = [];
let optionsOuvertes = null;
let demarre = false;
let numero = 0;
/** Les changements de page demandés : une page réservée encore en attente de la session ne s'ouvre plus après l'un d'eux. */
let departs = 0;
let positions = new Map();
const MAX_POSITIONS = 200;
/**
 * La zone qui défile : la fenêtre, ou la racine quand le CSS du site en fait la zone qui défile
 * (en-tête fixe au-dessus). Changer de page doit remettre en haut celle qui défile vraiment.
 */
function racineDefilante() {
  const racine = document.getElementById('racine');
  return racine && /(auto|scroll)/.test(getComputedStyle(racine).overflowY) ? racine : null;
}
function positionDefilement() {
  return racineDefilante()?.scrollTop ?? scrollY;
}
function defilerA(position) {
  scrollTo(0, position);
  racineDefilante()?.scrollTo(0, position);
}
/** La position d'une page de l'historique ; les plus anciennes finissent par être oubliées. */
function retenirPosition(cle, valeur) {
  positions.delete(cle);
  positions.set(cle, valeur);
  for (const ancienne of positions.keys()) {
    if (positions.size <= MAX_POSITIONS) break;
    positions.delete(ancienne);
  }
}
let cleEntree = 0;
/** Le nombre d'entrées de l'historique créées depuis l'ouverture : « revenir » sait s'il y a où revenir. */
let profondeur = 0;
let cheminOuvert = location.pathname.replace(/\\/+$/, '') || '/';

function decoderSegment(texte) {
  try { return decodeURIComponent(texte); } catch { return texte; }
}

function trouverRoute(cheminLu) {
  const chemin = sansBase(cheminLu);
  for (const route of ROUTES) {
    const m = route.m.exec(chemin === '' ? '/' : chemin);
    if (m) return { route, parametres: Object.fromEntries(route.n.map((nom, i) => [nom, decoderSegment(m[i + 1])])) };
  }
  return null;
}

/** Ce qui identifie une couche : son nom, et les paramètres de l'adresse qu'elle lit. */
const empreinte = ([id, , noms], parametres) => id + JSON.stringify((noms ?? []).map((n) => parametres[n]));

function pousser(url, remplacer, extra) {
  if (!remplacer) profondeur++;
  history[remplacer ? 'replaceState' : 'pushState']({ cle: cleEntree, profondeur, ...extra }, '', url);
}

/** Ce que le compilateur a lu sur le serveur, écrit dans la page. */
function donneesDe(doc) {
  try {
    return JSON.parse(doc.getElementById('humalis-donnees')?.textContent ?? '{}');
  } catch {
    return {};
  }
}

function lancerCouche(i, entree, parametres, donnees) {
  const [, fonction] = entree;
  const id = empreinte(entree, parametres);
  const emplacement = document.querySelector('[data-c="' + i + '"]');
  const couche = { id, api: null, arreter: null };
  couche.arreter = racine(() => {
    const api = fonction(parcourir(emplacement.firstChild, null, []), { parametres, donnees }) ?? {};
    couche.api = api;
${options.minuteries ? '    if (api.minuteries) minuteriesDeCouche(api.minuteries);\n' : ''}${options.raccourcis ? '    if (api.raccourcis) ecouterRaccourcis(api.raccourcis);\n' : ''}    api.relire?.();
  });
  return couche;
}

function chargerLesDonnees(couches) {
  for (const c of couches) if (c.api?.auChargement) executer(c.api.auChargement);
}

/** Une page réservée : la session dit si on reste, sinon on part vers la page prévue. */
function refuse(options) {
  ${options.session ? `const r = options?.reservee;
  if (!r) return null;
  const permis = r.qui.startsWith('role:') ? utilisateur.admin || r.qui.slice(5).split(',').includes(utilisateur.personne?.role) : r.qui === 'admin' ? utilisateur.admin : utilisateur.connecte;
  return permis ? null : r.sinon;` : 'return null;'}
}

${options.session ? `function verifierGarde(optionsCourantes) {
  const vers = refuse(optionsCourantes);
  if (!vers) return false;
  document.querySelector('main')?.setAttribute('hidden', '');
  void aller(vers, { remplacer: true, garde: location.pathname + location.search });
  return true;
}
` : ''}
function devoiler() {
  document.querySelector('main')?.removeAttribute('hidden');
}

function marquerLiens() {
  for (const a of document.querySelectorAll('a[href^="/"], a[href^="?"]')) {
    const cible = new URL(a.href, location.href);
    const voulus = (a.getAttribute('data-filtres') ?? '').split(' ').filter(Boolean);
    const ici = new URLSearchParams(location.search);
    const actif = !cible.hash && cible.pathname.replace(/\\/+$/, '') === location.pathname.replace(/\\/+$/, '') && voulus.every((f) => (cible.searchParams.get(f) || null) === (ici.get(f) || null));
    a.classList.toggle('humalis-actif', actif);
    if (actif) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
}

function aLAncre() {
  if (!location.hash) return;
  const id = decoderSegment(location.hash.slice(1));
  const aller = () => document.getElementById(id)?.scrollIntoView();
  requestAnimationFrame(aller);
  setTimeout(aller, 250);
}

/** Ce que la personne a cliqué avant que la page soit prête : rejoué, jamais perdu. */
function rejouer() {
  const attente = window.__humalis;
  if (!attente) return;
  delete window.__humalis;
  attente.fin();
  for (const [genre, cible] of attente.file) {
    if (!cible.isConnected) continue;
    if (genre === 'submit') cible.requestSubmit();
    else cible.click();
  }
}

/** Enregistre une route ; la première à arriver ouvre la page. */
export function enregistrer(adresse, couches, options) {
  registre.set(adresse, { couches, options });
  if (demarre) return;
  demarre = true;
  const trouve = trouverRoute(location.pathname.replace(/\\/+$/, '') || '/');
  const parametres = trouve?.parametres ?? {};
  const donnees = donneesDe(document);
  ${options.session ? `// Une page réservée ne s'ouvre qu'une fois la session connue : ses composants lisent le serveur dès leur ouverture.
  const attend = options?.reservee ? couches.length - 1 : couches.length;
  actives = couches.slice(0, attend).map((c, i) => lancerCouche(i, c, parametres, donnees));` : 'actives = couches.map((c, i) => lancerCouche(i, c, parametres, donnees));'}
  ${options.partages ? 'relirePartages();' : ''}
  ${options.langues ? 'relireLangue();' : ''}
  ${options.session ? `const ouverture = departs;
  relireSession({ attendre: options?.reservee !== undefined }).then(() => {
    // La personne est déjà partie vers une autre page : celle-ci ne s'ouvre plus.
    if (options?.reservee && departs !== ouverture) return chargerLesDonnees(actives);
    optionsOuvertes = options;
    const vers = refuse(options);
    if (vers) return aller(vers, { remplacer: true, garde: location.pathname + location.search });
    if (attend < couches.length) {
      actives = [...actives, lancerCouche(attend, couches[attend], parametres, donnees)];
      appliquer();
      marquerLiens();
      aLAncre();
    }
    devoiler();
    chargerLesDonnees(actives);
  });` : 'optionsOuvertes = options;\n  devoiler();\n  chargerLesDonnees(actives);'}
  history.scrollRestoration = 'manual';
  history.replaceState({ cle: cleEntree }, '');
  appliquer();
  rejouer();
  marquerLiens();
  aLAncre();
  new MutationObserver(marquerLiens).observe(document.body, { childList: true, subtree: true });
  installer();
}

const pagesChargees = new Map();
const prepares = new Set();

function chargerDocument(fichier) {
  if (!pagesChargees.has(fichier)) {
    pagesChargees.set(fichier, fetch(fichier).then((r) => {
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('html')) throw new Error(String(r.status));
      return r.text();
    }).catch((erreur) => {
      pagesChargees.delete(fichier);
      throw erreur;
    }));
  }
  return pagesChargees.get(fichier);
}

function remplacerEntete(doc) {
  document.title = doc.title;
  const selecteur = 'meta[name="description"], link[rel="canonical"], meta[property^="og:"], meta[name="twitter:card"], meta[name="robots"]';
  for (const ancien of document.head.querySelectorAll(selecteur)) ancien.remove();
  for (const nouveau of doc.head.querySelectorAll(selecteur)) document.head.append(document.importNode(nouveau, true));
}

/** Change de page : seule la couche qui diffère est remplacée. */
async function aller(url, { historique = true, remplacer = false, garde } = {}) {
  const cible = new URL(url, location.href);
  if (cible.origin === location.origin) cible.pathname = avecBase(cible.pathname);
  const trouve = trouverRoute(cible.pathname.replace(/\\/+$/, '') || '/');
  if (!trouve || cible.origin !== location.origin) {
    location.assign(cible.href);
    return;
  }
  const jeton = ++numero;
  departs++;
  try {
    const texte = await chargerDocument(BASE + trouve.route.f);
    const doc = new DOMParser().parseFromString(texte, 'text/html');
    const scripts = doc.querySelectorAll('script[type="module"][src]');
    const adresse = new URL(scripts[scripts.length - 1].getAttribute('src'), location.origin).href;
    await import(/* @vite-ignore */ adresse);
    if (jeton !== numero) return;
    const { couches, options } = registre.get(adresse);
    if (refuse(options)) return aller(refuse(options), { remplacer, garde: cible.pathname + cible.search });
    const echanger = () => {
      // La transition attend un instant avant d'appeler : la personne a pu repartir. L'adresse change ici, avec la page, jamais
      // avant : sinon la page qui s'ouvre lirait les filtres d'une autre.
      if (jeton !== numero) return;
      if (historique) {
        retenirPosition(cleEntree, positionDefilement());
        cleEntree = Date.now();
        pousser(cible.href, remplacer, garde ? { apres: garde } : {});
      }
      cheminOuvert = cible.pathname.replace(/\\/+$/, '') || '/';
      let commun = 0;
      while (commun < actives.length && commun < couches.length - 1 && actives[commun].id === empreinte(couches[commun], trouve.parametres)) commun++;
      for (let i = actives.length - 1; i >= commun; i--) actives[i].arreter();
      ${options.planifie ? 'arreterMinuteries();' : ''}
      const ici = document.querySelector('[data-c="' + commun + '"]');
      const la = doc.querySelector('[data-c="' + commun + '"]');
      ici.replaceChildren(...la.childNodes);
      remplacerEntete(doc);
      const gardees = actives.slice(0, commun);
      const nouvelles = couches.slice(commun).map((c, i) => lancerCouche(commun + i, c, trouve.parametres, donneesDe(doc)));
      actives = [...gardees, ...nouvelles];
      optionsOuvertes = options;
      appliquer();
      chargerLesDonnees(nouvelles);
      devoiler();
      marquerLiens();
      const position = historique ? 0 : (positions.get(history.state?.cle) ?? 0);
      defilerA(position);
      if (cible.hash) aLAncre();
      const titre = document.querySelector('main h1');
      if (titre && historique) {
        titre.setAttribute('tabindex', '-1');
        titre.focus({ preventScroll: true });
      }
      avertirFiltres();
    };
    // Une transition douce quand le navigateur sait la faire, jamais si la personne a demandé moins d'animations.
    if (document.startViewTransition && document.visibilityState === 'visible' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const transition = document.startViewTransition(echanger);
      // Coupée par la suivante, elle rejette ses promesses : ce n'est pas une panne. L'échange, lui, reste attendu.
      transition.ready.catch(() => {});
      transition.finished.catch(() => {});
      await transition.updateCallbackDone;
    } else echanger();
    if (jeton !== numero) return;
    preparerVisibles(800);
  } catch (erreur) {
    if (jeton !== numero) return;
    // Le site ne répond pas : la page ouverte reste, au lieu de l'erreur du navigateur. S'il répond, c'est qu'il a changé : on la charge.
    if (await siteMuet(cible.href)) {
      if (jeton === numero) afficherMessage("Le serveur n'a pas répondu. Réessayez dans un instant.", 'erreur', () => aller(cible.href, { historique, remplacer, garde }));
      return;
    }
    console.error(erreur);
    location.assign(cible.href);
  }
}
const siteMuet = async (adresse) => navigator.onLine === false || fetch(adresse, { method: 'HEAD', cache: 'no-store' }).then(() => false, () => true);

function preparerLien(lien) {
  if (!lien) return undefined;
  const cible = new URL(lien.href, location.href);
  if (cible.origin !== location.origin) return undefined;
  const trouve = trouverRoute(cible.pathname.replace(/\\/+$/, '') || '/');
  if (!trouve || prepares.has(trouve.route.f)) return undefined;
  prepares.add(trouve.route.f);
  // Le HTML et le code de la page visée : quand on clique, tout est déjà là.
  return chargerDocument(BASE + trouve.route.f).then((texte) => {
    const source = /<script type="module"[^>]*src="([^"]+)"/.exec(texte)?.[1];
    if (!source) return;
    const lien = document.createElement('link');
    lien.rel = 'modulepreload';
    lien.href = source;
    document.head.append(lien);
  }).catch(() => prepares.delete(trouve.route.f));
}

/**
 * Les pages dont le lien est à l'écran se préparent une par une, quand la page ne fait plus rien : le premier clic n'attend que ses
 * données. Vingt pages au plus par visite, jamais sur une connexion lente ou économe.
 */
let aPreparer = 20, preparation;
function preparerVisibles(delai) {
  const reseau = navigator.connection;
  if (reseau?.saveData || /2g/.test(reseau?.effectiveType ?? '')) return;
  const auCalme = (suite) => (globalThis.requestIdleCallback ? requestIdleCallback(suite, { timeout: 5000 }) : setTimeout(suite, 200));
  const suivante = async () => {
    if (aPreparer <= 0 || document.hidden) return;
    for (const lien of document.querySelectorAll('a[href]')) {
      const place = lien.getBoundingClientRect();
      if (place.width === 0 || place.bottom < 0 || place.top > innerHeight) continue;
      const suite = preparerLien(lien);
      if (suite === undefined) continue;
      aPreparer--;
      await suite;
      auCalme(suivante);
      return;
    }
  };
  clearTimeout(preparation);
  preparation = setTimeout(() => auCalme(suivante), delai);
}

/** « rediriger vers » : une page du site, ou une adresse https, http, mailto ou tel. */
export function naviguer(url, remplacer = false) {
  const propre = String(url ?? '').replace(/^[\\u0000- ]+|[\\u0000- ]+$|[\\t\\n\\r]/g, '');
  const schema = /^([a-z][a-z0-9+.-]*):/i.exec(propre)?.[1]?.toLowerCase();
  if (schema !== undefined) {
    if (['http', 'https', 'mailto', 'tel'].includes(schema)) location.assign(propre);
    ${options.adressesRecues ? `else afficherMessage('Adresse refusée : « ' + schema + ": » n'est pas permis (https, http, mailto et tel seulement).", 'erreur');` : "else console.error('Adresse refusée : ' + schema);"}
    return;
  }
  const adresse = String(url);
  return aller(adresse.startsWith('/') && !adresse.startsWith('//') ? adresse : '/' + adresse.replace(/^\\/+/, ''), { remplacer });
}

/** « continuer vers » : la page voulue avant la connexion, si c'est bien une adresse de ce site. */
export function apresLaGarde() {
  const apres = history.state?.apres;
  return typeof apres === 'string' && apres.startsWith('/') && !apres.startsWith('//') ? apres : undefined;
}

export function adresseDe(nom) {
  return avecBase(PAGES[nom] ?? ('/' + String(nom).replace(/^\\/+/, '')));
}

/** « lien … vers site » : https, http, mailto et tel tels quels ; un autre schéma (javascript:…) n'a pas d'adresse ; le reste est une page du site. */
export ${adresseDuLienJs('adresseDuLien', (chemin) => `avecBase(PAGES[${chemin}] ?? '/' + ${chemin})`)}
/** « revenir » : le retour du navigateur ; sinon la page de secours. */
export function revenir(secours) {
  if (profondeur > 0 || secours === undefined) history.back();
  else naviguer(secours);
}

const filtres = new Set();

function avertirFiltres() {
  const ici = new URLSearchParams(location.search);
  for (const { nom, boite, nombre } of filtres) boite.v = lireFiltre(ici, nom, nombre);
  marquerLiens();
}

function lireFiltre(ici, nom, nombre) {
  const texte = ici.get(nom);
  if (texte === null || texte === '') return null;
  if (!nombre) return texte;
  const valeur = Number(texte);
  return Number.isNaN(valeur) ? null : valeur;
}

/** « avec filtre categorie » : une variable lue dans l'adresse. */
export function filtre(nom, nombre) {
  const boite = signal(lireFiltre(new URLSearchParams(location.search), nom, nombre));
  const entree = { nom, boite, nombre };
  filtres.add(entree);
  nettoyer(() => filtres.delete(entree));
  return boite;
}

/** « changer categorie par … » : une entrée de plus dans l'historique ; rien enlève le filtre. */
export function changerFiltre(nom, valeur) {
  const suivants = new URLSearchParams(location.search);
  if (valeur === null || valeur === undefined || valeur === '') suivants.delete(nom);
  else suivants.set(nom, String(valeur));
  const texte = suivants.toString();
  numero++;
  pousser(location.pathname + (texte ? '?' + texte : '') + location.hash, false);
  avertirFiltres();
}

function installer() {
  document.addEventListener('click', (evenement) => {
    if (evenement.defaultPrevented || evenement.button !== 0 || evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.altKey) return;
    const lien = evenement.target instanceof Element ? evenement.target.closest('a[href]') : null;
    if (!lien || lien.target || lien.hasAttribute('download')) return;
    const cible = new URL(lien.href, location.href);
    if (cible.origin !== location.origin || !trouverRoute(cible.pathname.replace(/\\/+$/, '') || '/')) return;
    if (cible.pathname === location.pathname && cible.search === location.search) {
      // Une ancre de la page : le navigateur défile lui-même.
      if (cible.hash) return;
      evenement.preventDefault();
      return;
    }
    // La même page avec d'autres filtres est une navigation : « quand la page se charge » repart, comme après un rechargement.
    evenement.preventDefault();
    aller(cible.href);
  });
  addEventListener('popstate', () => {
    numero++;
    profondeur = history.state?.profondeur ?? 0;
    const adresseActuelle = location.pathname.replace(/\\/+$/, '') || '/';
    const route = trouverRoute(adresseActuelle);
    // La même entrée de chargement (« changer fiche par … », une ancre) : seuls les filtres changent. Une autre : la page repart.
    const cle = history.state?.cle;
    if (route && actives.length && cheminOuvert === adresseActuelle && (cle === undefined || cle === cleEntree)) {
      avertirFiltres();
      return;
    }
    cleEntree = history.state?.cle ?? 0;
    aller(location.href, { historique: false });
  });
  const preparer = (evenement) => preparerLien(evenement.target instanceof Element ? evenement.target.closest('a[href]') : null);
  document.addEventListener('pointerover', preparer, { passive: true });
  document.addEventListener('focusin', preparer);
  preparerVisibles(1500);
  // Dans l'application de bureau (humalis://), naviguer dans le cadre principal déclenche will-navigate (sans noreferrer ni fenêtre externe depuis un sous-cadre).
  if (location.protocol === 'humalis:') {
    document.addEventListener('click', (evenement) => {
      const lien = evenement.target instanceof Element ? evenement.target.closest('a[target="_blank"]') : null;
      if (!lien || !/^(https?|mailto|tel):/i.test(lien.href ?? '')) return;
      evenement.preventDefault();
      // Horschrono du clic pour ne pas bloquer l'attente de navigation tout en passant par will-navigate du cadre principal.
      const cible = lien.href;
      setTimeout(() => location.assign(cible), 0);
    });
  }
  ${options.session ? `addEventListener('humalis:deconnexion', () => {
    if (optionsOuvertes?.reservee) document.querySelector('main')?.setAttribute('hidden', '');
  });
  addEventListener('humalis:session', () => {
    verifierGarde(optionsOuvertes);
  });
  ` : ''}${options.partages || options.session ? `addEventListener('pageshow', (evenement) => {
    if (!evenement.persisted) return;
    ${options.partages ? 'relirePartages();' : ''}
    ${options.session ? `if (optionsOuvertes?.reservee) document.querySelector('main')?.setAttribute('hidden', '');
    relireSession().then(() => {
      if (!refuse(optionsOuvertes)) devoiler();
    });` : ''}
  });` : ''}
}
`;
}
