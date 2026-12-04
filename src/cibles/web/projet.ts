import { CARTE_JS } from '../commun/gpu-web.js';
import { JOURNAL_REACT_TS } from '../commun/journal.js';
import { APPAREIL_JS, APPAREIL_TYPES, utiliseAppareil, utiliseFileEnvois } from '../commun/appareil-web.js';
import { NOMS_GENERALISTE, generalisteTs } from './generaliste.js';
import { TRAVAILLEUR_NOTIFICATIONS } from '../serveur/logique.js';
import { copiesDesDossiers, copiesDesMedias } from '../../ri/medias.js';
import { dependancesDesComposantsReact, enveloppeDifferee, enveloppeModule, utiliseLa3D, versionsDesModules } from './composants-react.js';
import { robotsTxt, manifeste, avecManifeste, fichiersDuSite, balisesIcone, estExterne } from '../publication.js';
import { sousActions } from '../../ri/actions.js';
import { cssEcran } from './css-ecran.js';
import { cssElements, cssSautsDeLigne } from './css-elements.js';
import { cssMouvement, animeAuDefilement, MOUVEMENT_WEB, nettoyagePrerendu, ENTETE_WEB, suitLEntete } from '../commun/mouvement.js';
import { avecDureeDesErreurs } from '../commun/messages.js';
import type { InfoMedia } from '../../ri/medias.js';
import { fichiersDesElements, dependancesDesElements, dependancesDeDeveloppement } from './widgets.js';
import { fichiersGraphique, cssGraphique } from './graphique.js';
import { cssTheme, changeLeTheme, modeParDefaut, themeTs, SCRIPT_THEME } from './theme.js';
import { FORMAT_TS, FORMAT_TS_LANGUES, TAILLE_TS, DATES_TS, FORMES_TEXTE_TS } from '../format.js';
import { adresseDuLienJs, imageDuSiteJs } from '../commun/liens-et-champs.js';
import { balisesLangueDeDepart, langueWebTsx } from './langue.js';
import { messagesDuProjet } from '../../i18n/messages.js';
import type { Application, Ecran, Etat, Action, NoeudVue, ServeurRI, SiteRI } from '../../ri/types.js';
import { captureClient, codeCaptureNavigateur } from '../capture-erreurs.js';
import { simplifier } from '../../analyse/elements.js';
import { genererEcran, genererFonctions, type ContexteApplication } from './ecran.js';
import { camel, setter, chaine, pascal } from './noms.js';
import { typeTS, expression } from './valeurs.js';
import { sourcesTs, serveurAvecSources, sessionDeLaSource } from './sources.js';
import { fichiersDesInteractions, cssInteractions } from './interactions.js';
import { LECTURES_TS, lecturesDuChargement, routesPubliques, PRECHARGEMENT } from './lectures.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { COULEURS_CSS } from './styles.js';
import { prefixesEnPremier } from './prefixes-css.js';
import { avecDoubleWeb, avecLocalesSynchro, avecSecuriteWeb, COMPTE_SECURISE_JS, DONNEES_LOCALES_JS, reglagesLocale } from '../commun/donnees-comptes-web.js';
import { QRCODE_GENERATOR } from '../statique/qrcode-donnees.js';

export interface OptionsWeb {
  /** Le nom du projet, tiré du fichier Humalis (« boutique »). */
  nom: string;
  /** L'adresse publique du site, pour le prérendu et le plan du site. */
  adresse: string;
  /** Le fichier Humalis d'origine, cité dans le LISEZMOI. */
  source: string;
  /** Le contenu de chaque fichier de « utiliser style "…" », lu par la commande. */
  fichiersStyle?: Map<string, string>;
  /** Pour chaque « utiliser composant … depuis "chemin" » : le fichier React lu par la commande. */
  composantsReact?: Map<string, { nom: string; contenu: string; versions?: Record<string, string> }>;
  /** Pour chaque police du thème écrite avec depuis : le fichier lu par la commande, en base 64. */
  polices?: Map<string, string>;
  /** Les fichiers locaux du programme (images), lus par la commande : leur taille et leurs dimensions. */
  medias?: Map<string, InfoMedia>;
  /** Le logo et l'image de partage du bloc « site », lus par la commande, en base 64. */
  images?: Map<string, string>;
  /**
   * Le mode développement (« humalis developper ») : les fichiers du projet,
   * tels que compilerProjet les rend. Chaque élément porte alors son fichier
   * et sa ligne (data-humalis-source) ; absent, rien n'est ajouté.
   */
  sources?: readonly string[];
}

/** « ./themes/clair.css » → « clair.css ». */
/**
 * Le nom de chaque fichier de style recopié : son nom seul (« theme.css »),
 * sauf si un autre fichier (ou `reserves`) le prend déjà ; alors son dossier
 * le précède (« pages-theme.css »). Deux fichiers ne s'écrasent jamais.
 */
export function nomsDesStyles(chemins: string[], reserves: string[] = []): Map<string, string> {
  const pris = new Set(reserves);
  const noms = new Map<string, string>();
  for (const chemin of chemins) {
    const morceaux = chemin.split(/[\\/]/).filter((m) => m !== '' && m !== '.' && m !== '..');
    const seul = morceaux[morceaux.length - 1] || 'style.css';
    let nom = pris.has(seul) ? morceaux.join('-') || seul : seul;
    for (let n = 2; pris.has(nom); n++) nom = `${n}-${seul}`;
    pris.add(nom);
    noms.set(chemin, nom);
  }
  return noms;
}


/** Versions épinglées des dépendances du projet produit. */
export const VERSIONS = {
  react: '19.3.1',
  reactDom: '19.3.1',
  reactRouter: '8.4.0',
  vite: '8.3.4',
  pluginReact: '6.1.2',
  typescript: '7.0.2',
  typesReact: '19.3.0',
  typesReactDom: '19.3.0',
  prerender: '1.1.0',
  client: '1.2.0',
  playwright: '1.63.0',
};

/** Le fichier qui marque un dossier produit par Humalis (voir la commande compile). */
export const MARQUE = '.humalis-projet';

/** Les fichiers d'un projet Vite + React complet, prêt à lancer. */
export function genererProjetWeb(application: Application, options: OptionsWeb): Map<string, string> {
  const fichiers = new Map<string, string>();
  const chemins = cheminsDesPages(application);
  // Les composants vont dans src/composants : un fichier React recopié tel
  // quel, ou un composant écrit en Humalis.
  const modulesComposants = new Map<string, string>();
  for (const c of application.composantsReact) {
    if (c.chemin === undefined) continue; // sans fichier pour le web : refusé avant (verifierAppareilPourLaCible)
    const fichier = options.composantsReact?.get(c.chemin);
    if (!fichier) throw new Error(`le composant « ${c.nom} » (${c.chemin}) n'a pas été lu`);
    fichiers.set(`src/composants/${fichier.nom}`, fichier.contenu);
    const module = fichier.nom.replace(/\.(tsx|ts|jsx|js)$/, '');
    if (c.module) {
      fichiers.set(`src/composants/${module}.module.tsx`, enveloppeModule(module));
      modulesComposants.set(c.nom, `${module}.module`);
    } else if (utiliseLa3D(fichier.contenu)) {
      fichiers.set(`src/composants/${module}.differe.tsx`, enveloppeDifferee(module));
      modulesComposants.set(c.nom, `${module}.differe`);
    } else {
      modulesComposants.set(c.nom, module);
    }
  }
  for (const c of application.composants) modulesComposants.set(c.nom, pascal(c.nom));

  const contexte: ContexteApplication = {
    partages: application.partages,
    cle: `humalis:${simplifier(options.nom) || 'application'}`,
    modulesComposants,
    donnees: [...application.serveurs.flatMap(donneesDesPages), ...application.sources.flatMap((s) => s.donnees)].map((d) => d.nom),
    fonctions: application.fonctions.map((f) => f.nom),
    filtres: new Map(application.ecrans.filter((e) => e.filtres?.length).map((e) => [e.nom, e.filtres!])),
    medias: options.medias ?? new Map(),
    // Le bloc « site » ou un « apercu » : chaque page pose ses balises de partage.
    ...(application.site || application.ecrans.some((e) => e.apercu) ? { publication: { site: application.site, adresse: options.adresse } } : {}),
    ...(application.langues ? { langues: application.langues } : {}),
    ...(options.sources ? { reperes: options.sources } : {}),
  };
  let session = false;
  for (const c of application.composants) {
    const produit = genererEcran(c, chemins, contexte, c.parametres);
    session ||= produit.session;
    fichiers.set(`src/composants/${pascal(c.nom)}.tsx`, produit.code);
  }
  // L'en-tête et le pied communs sont des composants sans paramètre, montés une fois pour toutes les pages (Disposition.tsx).
  const dispositions: { entete?: string; pied?: string } = {};
  for (const [genre, nom, d] of [['entete', 'EnteteSite', application.disposition?.entete], ['pied', 'PiedSite', application.disposition?.pied]] as const) {
    if (!d) continue;
    const produit = genererEcran({ ...d.ecran, nom }, chemins, contexte, []);
    session ||= produit.session;
    // L'en-tête est visible dès l'ouverture : ses images (le logo) se chargent tout de suite, pas en différé.
    fichiers.set(`src/composants/${nom}.tsx`, genre === 'entete' ? produit.code.replaceAll(' loading="lazy"', ' loading="eager"') : produit.code);
    dispositions[genre] = nom;
  }
  if (dispositions.entete || dispositions.pied) fichiers.set('src/Disposition.tsx', dispositionTsx(dispositions, application));
  // « ouverture pendant … : » : un composant, joué une fois par session au-dessus des pages (humalis/ouverture.tsx).
  if (application.ouverture) {
    const produit = genererEcran({ ...application.ouverture.ecran, nom: 'OuvertureApp' }, chemins, contexte, []);
    session ||= produit.session;
    fichiers.set('src/composants/OuvertureApp.tsx', produit.code.replaceAll(' loading="lazy"', ' loading="eager"'));
    fichiers.set('src/humalis/ouverture.tsx', OUVERTURE_TSX);
  }
  // Avec un en-tête, le clavier peut sauter directement au contenu de la page.
  if (dispositions.entete) fichiers.set('src/humalis/aller-au-contenu.tsx', ALLER_AU_CONTENU);
  const pages = application.ecrans.map((ecran) => ({ ecran, page: genererEcran(ecran, chemins, contexte) }));
  session ||= pages.some(({ page }) => page.session);
  // Une page réservée demande la session, même si elle ne la lit pas elle-même.
  const reservees = application.ecrans.some((e) => e.reservee);
  session ||= reservees;
  // Une donnée synchronisée suit le compte connecté.
  session ||= avecLocalesSynchro(application);
  const introuvable = pages.find(({ ecran }) => ecran.nom === 'introuvable');
  const adresses = [...new Set([...application.ecrans.flatMap((e) => adressesDeRequetes(e)), ...adressesDeSources(application)])];
  // Pendant le prérendu, il n'y a personne : /auth/me est neutralisé.
  if (session) adresses.push('/auth/me');

  fichiers.set(MARQUE, `Projet produit par Humalis depuis ${options.source}.\nLe compilateur réécrit ce dossier à chaque compilation.\n`);
  fichiers.set('package.json', packageJson(options.nom, application.site?.version));
  const bascule = changeLeTheme(application);
  // Avec une adresse par langue, la page arrive déjà dans sa langue : pas de choix à faire au chargement.
  fichiers.set('index.html', indexHtml(pages[0]?.page.titre ?? options.nom, modeParDefaut(application.theme), bascule, application.site, application.langues?.[0].code, application.adresseParLangue ? [] : application.langues?.map((l) => l.code)));
  // Plusieurs langues : t(), la langue courante, le sélecteur (src/humalis/langue.tsx).
  if (application.langues) fichiers.set('src/humalis/langue.tsx', langueWebTsx(application.langues, application.adresseParLangue));
  if (application.site) {
    fichiers.set('public/robots.txt', robotsTxt(application.site, options.adresse));
    if (avecManifeste(application.site)) fichiers.set('public/manifest.webmanifest', manifeste(application.site, options.images, '/', application.theme));
    for (const [chemin, contenu] of fichiersDuSite(application.site, options.images, 'public/')) fichiers.set(chemin, contenu);
  }
  if (bascule) fichiers.set('src/humalis/theme.ts', themeTs(modeParDefaut(application.theme)));
  fichiers.set('vite.config.ts', application.serveurs.length > 0 ? (application.serveurs.some((x) => x.projet) ? VITE_CONFIG_SERVEUR.replace("le port 3000.\nconst cible = process.env.HUMALIS_SERVEUR ?? 'http://localhost:3000';", "le relais « entree » des services (port 8080).\nconst cible = process.env.HUMALIS_SERVEUR ?? 'http://localhost:8080';") : VITE_CONFIG_SERVEUR) : VITE_CONFIG);
  fichiers.set('tsconfig.json', TSCONFIG);
  fichiers.set('.gitignore', 'node_modules\ndist\n');
  // Une page à paramètre n'est pas prérendue : son adresse dépend des données.
  // Une sous-page d'index a l'adresse de son parent : une seule entrée par adresse.
  const routesPrerendues = pages
    // Une page « indexation non » n'est ni prérendue ni dans le plan du site.
    .filter(({ ecran }) => !chemins.get(ecran.nom)!.includes(':') && ecran.nom !== 'introuvable' && !ecran.reservee && ecran.apercu?.indexation !== false)
    .map(({ ecran, page }) => ({ chemin: chemins.get(ecran.nom)!, libelle: page.titre }))
    .filter((r, i, toutes) => toutes.findIndex((x) => x.chemin === r.chemin) === i);
  // « avec adresse par langue » : chaque page aussi sous /en/…, prérendue dans sa langue.
  if (application.adresseParLangue && application.langues) {
    const premieres = [...routesPrerendues];
    for (const { code } of application.langues.slice(1)) for (const r of premieres) routesPrerendues.push({ chemin: `/${code}${r.chemin === '/' ? '/' : r.chemin}`, libelle: r.libelle });
  }
  if (routesPrerendues.length > 0) {
    fichiers.set(
      'astratra.prerender.config.cjs',
      configPrerendu(options.adresse, routesPrerendues, adresses, application.site?.indexation !== false, animeAuDefilement(pages.map(({ page }) => page.code))),
    );
  } else {
    // Rien à prérendre (une application dont toutes les pages sont réservées) : le prérendu refuserait une liste vide.
    const paquet = JSON.parse(fichiers.get('package.json')!);
    paquet.scripts.build = paquet.scripts['build:sans-prerendu'];
    fichiers.set('package.json', JSON.stringify(paquet, null, 2) + '\n');
  }
  fichiers.set('LISEZMOI.md', lisezmoi(options, application.serveurs.length > 0));
  fichiers.set('src/vite-env.d.ts', '/// <reference types="vite/client" />\n');
  // La page « introuvable » écrite par la personne remplace celle de Humalis.
  if (!introuvable) fichiers.set('src/Introuvable.tsx', INTROUVABLE);
  const continuer = application.ecrans.some((e) => JSON.stringify(e.gestionnaires).includes('"continuer":true'));
  if (reservees || continuer) fichiers.set('src/humalis/reservee.tsx', RESERVEE);
  // Les aides de navigation (liens actifs, filtres, ancres, retour) ne sont écrites que si une page s'en sert.
  const utiliseDefilement = application.ecrans.some((e) => e.parent !== undefined || e.filtres?.length || /"(ancre|versAncre)"/.test(JSON.stringify(e)));
  // Les composants (dont l'en-tête et le pied communs) sont déjà écrits : leurs liens comptent aussi.
  const sertLaNavigation = (code: string) => code.includes("humalis/navigation'");
  if (utiliseDefilement || pages.some(({ page }) => sertLaNavigation(page.code)) || [...fichiers.values()].some(sertLaNavigation)) {
    fichiers.set('src/humalis/navigation.tsx', NAVIGATION);
    // Les liens chargent en avance la page qu'ils ouvrent (visible : son code ; survolé ou touché : ses données).
    fichiers.set('src/humalis/prechargement.ts', PRECHARGEMENT);
  }
  fichiers.set('src/humalis/messages.tsx', avecDureeDesErreurs(MESSAGES, application));
  fichiers.set('src/humalis/page.ts', contexte.publication ? PAGE_PUBLICATION : application.ecrans.some((e) => e.parent !== undefined) ? PAGE_SOUS_PAGES : PAGE);
  // Le compte des échecs et les styles des formulaires ne sont écrits que si une page s'en sert.
  // Les petits fichiers des éléments d'écran (étoiles, compteur…) et les bibliothèques qu'ils demandent.
  const elements = fichiersDesElements([...fichiers.values(), ...pages.map(({ page }) => page.code)], application.sources.length > 0);
  for (const [nom, contenu] of elements) fichiers.set(`src/humalis/${nom}`, contenu);
  // Les outils des interactions (minuteries, presse-papier, raccourcis, fenêtres…), seulement s'ils servent.
  for (const [nom, contenu] of fichiersDesInteractions([...fichiers.values(), ...pages.map(({ page }) => page.code)])) fichiers.set(`src/humalis/${nom}`, contenu);
  // Les graphiques : le composant et la géométrie, seulement si une page en dessine.
  for (const [nom, contenu] of fichiersGraphique([...fichiers.values(), ...pages.map(({ page }) => page.code)])) fichiers.set(`src/humalis/${nom}`, contenu);
  const dependances = dependancesDesElements([...fichiers.values(), ...pages.map(({ page }) => page.code)]);
  const dependancesDev = dependancesDeDeveloppement([...fichiers.values(), ...pages.map(({ page }) => page.code)]);
  if (Object.keys(dependances).length > 0) {
    const paquet = JSON.parse(fichiers.get('package.json')!);
    paquet.dependencies = { ...paquet.dependencies, ...dependances };
    paquet.devDependencies = { ...paquet.devDependencies, ...dependancesDev };
    fichiers.set('package.json', JSON.stringify(paquet, null, 2) + '\n');
  }
  // Les paquets que les composants React importent (three, gsap…), réécrits à chaque compilation.
  const lusReact = application.composantsReact.flatMap((c) => {
    const fichier = c.chemin === undefined ? undefined : options.composantsReact?.get(c.chemin);
    return fichier ? [fichier.contenu] : [];
  });
  const paquetsReact = dependancesDesComposantsReact(lusReact, versionsDesModules(options.composantsReact?.values() ?? []));
  if (Object.keys(paquetsReact.dependances).length > 0) {
    const paquet = JSON.parse(fichiers.get('package.json')!);
    paquet.dependencies = { ...paquet.dependencies, ...paquetsReact.dependances };
    paquet.devDependencies = { ...paquet.devDependencies, ...paquetsReact.dependancesDev };
    fichiers.set('package.json', JSON.stringify(paquet, null, 2) + '\n');
  }
  // La session d'un serveur Humalis se renouvelle ; celle d'une source reste à la charge de son API.
  const sessionDuServeur = session && application.serveurs.length > 0 && !application.sources.some((x) => x.session);
  if (sessionDuServeur) {
    const paquet = JSON.parse(fichiers.get('package.json')!);
    paquet.dependencies = { ...paquet.dependencies, '@astratra/client': VERSIONS.client };
    fichiers.set('package.json', JSON.stringify(paquet, null, 2) + '\n');
  }
  if (sessionDuServeur) fichiers.set('src/humalis/renouveler.ts', RENOUVELER);
  const modeleServeur = sessionDuServeur ? serveurRenouvele(SERVEUR) : SERVEUR;
  const codes = [...fichiers.values(), ...pages.map(({ page }) => page.code)];
  fichiers.set('src/humalis/serveur.ts', avecEchecs(avecTelechargement(application.sources.length > 0 ? serveurAvecSources(modeleServeur) : modeleServeur, codes, sessionDuServeur), codes));
  // La dernière réponse de chaque lecture publique : une page déjà vue s'affiche tout de suite, puis se met à jour.
  fichiers.set('src/humalis/lectures.ts', LECTURES_TS);
  if (application.sources.length > 0) fichiers.set('src/humalis/sources.ts', sourcesTs(application));
  if (application.fonctions.length > 0) fichiers.set('src/humalis/fonctions.ts', genererFonctions(application.fonctions, contexte));
  if (application.fonctions.some((f) => f.calculNatif?.web)) {
    fichiers.set('src/humalis/carte-graphique.js', `${CARTE_JS}\nexport { noyauNatifHumalis };\n`);
    fichiers.set('src/humalis/carte-graphique.d.ts', [
      'export function noyauNatifHumalis(source: string, valeurs: (number | number[])[], entrees: number[], rendListe: true): Promise<number[] | undefined>;',
      'export function noyauNatifHumalis(source: string, valeurs: (number | number[])[], entrees: number[], rendListe: false): Promise<number | undefined>;',
      '',
    ].join('\n'));
  }
  fichiers.set('src/humalis/outils.ts', outils([...codes, ...(application.fonctions.length > 0 ? [fichiers.get('src/humalis/fonctions.ts')!] : [])], application.langues !== undefined, contexte.cle));
  // Les composants écrits en Humalis aussi : leurs variables « memorisee » utilisent le même fichier.
  const memorisees =
    application.partages.some((p) => p.memorisee) ||
    [...application.ecrans, ...application.composants].some((e) => e.etat.some((v) => (v.memorisee && !v.secret) || v.horsLigne));
  if (memorisees) fichiers.set('src/humalis/memoire.ts', MEMOIRE);
  if (application.partages.length > 0) fichiers.set('src/humalis/partage.tsx', partageTsx(application.partages, contexte.cle, application, sessionDuServeur));
  if (application.partages.some((p) => p.locale)) {
    fichiers.set('src/humalis/donnees-locales.js', DONNEES_LOCALES_JS);
    fichiers.set('src/humalis/donnees-locales.d.ts', 'export function creerDonneeLocale(reglages: unknown, lien: unknown): { observer(liste: unknown): void; changerCompte(compte: unknown): void; demarrer(): void };\n');
  }
  if (avecSecuriteWeb(application)) {
    fichiers.set('src/humalis/compte-securise.js', COMPTE_SECURISE_JS);
    fichiers.set('src/humalis/compte-securise.d.ts', 'export function creerCompteSecurise(o: unknown): { demanderCode(jeton: string): Promise<boolean>; activer(dansUnEssai?: boolean): Promise<boolean>; ajouterCle(dansUnEssai?: boolean): Promise<boolean>; seConnecterParCle(dansUnEssai?: boolean): Promise<boolean> };\n');
    if (avecDoubleWeb(application)) fichiers.set('public/humalis/qrcode.js', QRCODE_GENERATOR);
  }
  if (application.serveurs.length > 0 || application.sources.length > 0) fichiers.set('src/humalis/donnees.ts', donneesTs(application));
  if (session) {
    const source = application.sources.find((x) => x.session);
    const modeleSession = sessionSecurisee(SESSION, avecSecuriteWeb(application));
    fichiers.set('src/humalis/session.tsx', source ? sessionDeLaSource(modeleSession, source) : sessionDuServeur ? sessionRenouvelee(modeleSession) : modeleSession);
    // « se connecter avec google » : la page où Google renvoie, qui rend le jeton au site.
    if (JSON.stringify(application.ecrans).includes('"animation":true')) fichiers.set('src/humalis/liste-animee.tsx', LISTE_ANIMEE);
    if (application.serveurs.some((s) => s.connexionGoogle)) fichiers.set('public/auth-google.html', PAGE_RETOUR_GOOGLE);
    if (application.serveurs.some((s) => s.activeNotifications)) fichiers.set('public/humalis/notifications.js', TRAVAILLEUR_NOTIFICATIONS);
  }
  if (utiliseAppareil(application)) {
    fichiers.set('src/humalis/appareil.js', APPAREIL_JS);
    fichiers.set('src/humalis/appareil.d.ts', APPAREIL_TYPES);
  }
  fichiers.set(
    'src/humalis/styles.css',
    styles(
      codes.some((c) => /humalis-(formulaire|case|choix|obligatoire)|<textarea|<select/.test(c)),
      codes.some((c) => /humalis-(section|bloc|ligne|colonne|grille|menu)\b/.test(c)),
    ) + cssEcran(codes) + cssElements(codes) + cssSautsDeLigne(application) + cssMouvement(codes) + cssGraphique(codes, application.theme?.couleurs.map((c) => c.nom)) + cssInteractions(codes) + cssTheme(application.theme, bascule, options.polices),
  );
  // L'observateur des animations « au defilement », seulement si une page en a.
  const defilementAnime = animeAuDefilement(codes);
  if (defilementAnime) fichiers.set('src/humalis/mouvement.ts', MOUVEMENT_WEB);
  // « entete avec fixe », « hauteur ecran » : la hauteur de l'en-tête, suivie par un petit script.
  const enteteSuivie = suitLEntete(codes);
  if (enteteSuivie) fichiers.set('src/humalis/entete.ts', ENTETE_WEB);

  // Le CSS de l'utilisateur, recopié tel quel (décision W8), chargé après
  // celui de Humalis pour pouvoir le redéfinir. Seule exception : une propriété
  // -webkit- écrite après la standard passe avant elle, sinon la compression
  // du CSS ne garde qu'elle (prefixes-css.ts).
  const feuilles: string[] = [];
  if (application.css.length > 0) {
    fichiers.set('src/styles/style.css', prefixesEnPremier(application.css.join('\n\n') + '\n'));
    feuilles.push('style.css');
  }
  const nomsStyles = nomsDesStyles(application.fichiersStyle.map((f) => f.chemin), application.css.length > 0 ? ['style.css'] : []);
  for (const { chemin } of application.fichiersStyle) {
    const contenu = options.fichiersStyle?.get(chemin);
    if (contenu === undefined) throw new Error(`le fichier de style « ${chemin} » n'a pas été lu`);
    const nom = nomsStyles.get(chemin)!;
    fichiers.set(`src/styles/${nom}`, prefixesEnPremier(contenu));
    feuilles.push(nom);
  }
  const publiques = routesPubliques(application);
  fichiers.set(
    'src/main.tsx',
    mainTsx(
      pages
        .filter(({ ecran }) => ecran.nom !== 'introuvable')
        .map(({ ecran, page }) => ({
          nom: ecran.nom,
          composant: page.composant,
          chemin: chemins.get(ecran.nom)!,
          ...(ecran.parent !== undefined ? { parent: ecran.parent } : {}),
          ...(ecran.reservee ? { reservee: { qui: ecran.reservee.qui, sinon: chemins.get(ecran.reservee.sinon) ?? '/' } } : {}),
          sansEntete: ecran.sansEntete,
          sansPied: ecran.sansPied,
        })),
      feuilles,
      application.partages.length > 0,
      session,
      introuvable?.page.composant,
      dispositions,
      utiliseDefilement,
      defilementAnime,
      enteteSuivie,
      // Les lectures publiques de chaque page, que le survol d'un lien prépare.
      fichiers.has('src/humalis/prechargement.ts')
        ? new Map(pages.map(({ ecran, page }) => [page.composant, lecturesDuChargement(ecran, publiques).filter((l) => l.publique).map((l) => l.modele)]))
        : undefined,
    ),
  );
  // « avec adresse par langue » : le routeur prend « /en » comme base, et tous les liens le gardent.
  if (application.adresseParLangue && application.langues) {
    const principal = fichiers.get('src/main.tsx')!;
    fichiers.set('src/main.tsx', principal.replace("import { createRoot } from 'react-dom/client';\n", "import { createRoot } from 'react-dom/client';\nimport { baseDuRouteur } from './humalis/langue';\n").replace('<BrowserRouter>', '<BrowserRouter basename={baseDuRouteur()}>'));
  }

  for (const { page } of pages) fichiers.set(`src/pages/${page.composant}.tsx`, page.code);
  // Les images locales, recopiées là où le site les cherche (/images/…) : décision M5.
  for (const [chemin, contenu] of copiesDesMedias(options.medias, 'public/images/')) fichiers.set(chemin, contenu);
  for (const [chemin, contenu] of copiesDesMedias(options.medias, 'public/audio/', 'audio')) fichiers.set(chemin, contenu);
  for (const [chemin, contenu] of copiesDesMedias(options.medias, 'public/video/', 'video')) fichiers.set(chemin, contenu);
  // « utiliser dossier "./images" » : tout le dossier, au même chemin depuis la racine du site.
  for (const [chemin, contenu] of copiesDesDossiers(options.medias, 'public/')) fichiers.set(chemin, contenu);
  // Plusieurs langues : les messages de Humalis (« Réessayer », la page introuvable…) passent par t().
  if (application.langues) messagesDuProjet(fichiers, application.langues.map((l) => l.code), 'src/humalis/', 'src/Introuvable.tsx');

  // La file d'envois doit écouter la session dès le départ, sur toutes les pages.
  // « ouverture pendant … : » : posée au-dessus des pages, dans le routeur (ses liens et ses images marchent).
  if (application.ouverture) {
    fichiers.set('src/main.tsx', fichiers.get('src/main.tsx')!
      .replace("import './humalis/styles.css';\n", "import './humalis/styles.css';\nimport { Ouverture } from './humalis/ouverture';\nimport OuvertureApp from './composants/OuvertureApp';\n")
      .replace('      <Messages>', `      <Ouverture duree={${application.ouverture.duree}}><OuvertureApp /></Ouverture>\n      <Messages>`));
  }
  if (utiliseFileEnvois(application)) fichiers.set('src/main.tsx', `import './humalis/appareil';\n${fichiers.get('src/main.tsx')}`);
  if (application.formes?.erreurArrive) {
    fichiers.set('src/humalis/capture-erreurs.ts', `// @ts-nocheck\n${codeCaptureNavigateur(captureClient(application.formes), '1.0.0', "(import.meta.env.VITE_HUMALIS_SERVEUR ?? '')")}`);
    fichiers.set('src/main.tsx', `import './humalis/capture-erreurs';\n${fichiers.get('src/main.tsx')}`);
  }
  return fichiers;
}

/**
 * Chaque page a son adresse (décision W1) : `/panier` pour la page
 * « panier » ; la page « accueil », ou à défaut la première, est à `/`.
 */
export function cheminsDesPages(application: Application): Map<string, string> {
  // La page d'entrée n'attend rien dans son adresse : une page à paramètre ne peut pas être « / ».
  const simple = (e: Ecran) => !e.parametresAdresse?.length && e.parent === undefined;
  const entree =
    application.ecrans.find((e) => e.nom === 'accueil' && simple(e)) ?? application.ecrans.find((e) => simple(e) && e.nom !== 'introuvable') ?? application.ecrans.find(simple) ?? application.ecrans[0];
  // Une page à paramètre ajoute un morceau par paramètre : « /produit/:id ».
  const parametres = (e: Ecran) => (e.parametresAdresse ?? []).map((p) => `/:${camel(p)}`).join('');
  const chemins = new Map<string, string>();
  // L'adresse tirée du nom garde ses traits d'union (« mentions-legales » → /mentions-legales).
  const enAdresse = (nom: string) => nom.split('-').map(simplifier).filter(Boolean).join('-');
  // Une sous-page sans adresse choisie a celle de son parent, suivie de son nom (/admin/commandes).
  const cheminDe = (e: Ecran, vus: string[] = []): string => {
    const deja = chemins.get(e.nom);
    if (deja !== undefined) return deja;
    const parent = e.parent !== undefined && !vus.includes(e.nom) ? application.ecrans.find((p) => p.nom === e.parent) : undefined;
    const chemin =
      e.adresse !== undefined
        ? e.adresse
        : parent
          ? `${cheminDe(parent, [...vus, e.nom]).replace(/\/+$/, '')}/${enAdresse(e.nom)}${parametres(e)}`
          : e === entree && !e.parametresAdresse?.length
            ? '/'
            : `/${enAdresse(e.nom)}${parametres(e)}`;
    chemins.set(e.nom, chemin);
    return chemin;
  };
  for (const e of application.ecrans) cheminDe(e);
  return chemins;
}

/** Les chemins appelés sur les sources, neutralisés pendant le prérendu comme les autres requêtes. */
export function adressesDeSources(application: Application): string[] {
  const chemins: string[] = [];
  const actions = (liste: Action[]) => {
    for (const a of liste) {
      if (a.type === 'requete' && a.source !== undefined) chemins.push(a.adresse);
      if (a.type === 'si') {
        actions(a.alors);
        actions(a.sinon);
      }
      if (a.type === 'repetition') actions(a.corps);
    }
  };
  for (const e of [...application.ecrans, ...application.composants]) for (const g of e.gestionnaires) actions(g.actions);
  return chemins;
}

/** Les adresses de toutes les « envoyer requete » d'un écran, boucles comprises. */
export function adressesDeRequetes(ecran: Ecran): string[] {
  const adresses: string[] = [];
  const actions = (liste: Action[]) => {
    for (const a of liste) {
      // Une requête vers une source a son propre moteur et ses propres adresses (adressesDeSources).
      if (a.type === 'requete' && a.source === undefined) adresses.push(a.adresse);
      for (const sous of sousActions(a)) actions(sous);
    }
  };
  const vue = (noeuds: NoeudVue[]) => {
    for (const n of noeuds) {
      if (n.type === 'condition') {
        vue(n.alors);
        vue(n.sinon);
      }
      if (n.type === 'repetition') {
        vue(n.corps);
        n.gestionnaires.forEach((g) => actions(g.actions));
      }
      if (n.type === 'formulaire' || n.type === 'bloc') vue(n.corps);
    }
  };
  ecran.gestionnaires.forEach((g) => actions(g.actions));
  vue(ecran.vue);
  return adresses;
}

function packageJson(nom: string, version = '1.0.0'): string {
  return JSON.stringify(
    {
      name: simplifier(nom).replace(/_/g, '-') || 'application-humalis',
      version,
      private: true,
      type: 'module',
      scripts: {
        dev: 'vite',
        build: 'tsc --noEmit && vite build && astratra-prerender',
        'build:sans-prerendu': 'tsc --noEmit && vite build',
        preview: 'vite preview',
      },
      dependencies: {
        react: VERSIONS.react,
        'react-dom': VERSIONS.reactDom,
        'react-router': VERSIONS.reactRouter,
      },
      devDependencies: {
        '@astratra/prerender': VERSIONS.prerender,
        '@types/react': VERSIONS.typesReact,
        '@types/react-dom': VERSIONS.typesReactDom,
        '@vitejs/plugin-react': VERSIONS.pluginReact,
        playwright: VERSIONS.playwright,
        typescript: VERSIONS.typescript,
        vite: VERSIONS.vite,
      },
    },
    null,
    2,
  ) + '\n';
}

function indexHtml(titre: string, mode?: 'clair' | 'sombre', bascule = false, site?: SiteRI, langue = 'fr', langues: string[] = []): string {
  // Les balises du site, communes à toutes les pages ; chaque page pose les siennes en s'affichant.
  const publication = site ? [...balisesIcone(site, '/'), ...(site.nom ? [`<meta property="og:site_name" content="${echapperHtml(site.nom)}" />`] : [])] : [];
  return `<!doctype html>
<html lang="${langue}"${mode ? ` data-theme="${mode}"` : ''}>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${echapperHtml(titre)}</title>${publication.map((b) => `\n    ${b}`).join('')}${bascule ? `\n    <script>${SCRIPT_THEME}</script>` : ''}${langues.length > 1 ? balisesLangueDeDepart(langues) : ''}
  </head>
  <body>
    <div id="racine"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`;
}

const echapperHtml = (texte: string) =>
  texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const VITE_CONFIG = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
});
`;

/**
 * Avec un serveur dans le même fichier : en développement (et pour
 * « vite preview »), /api et /auth sont relayés vers lui.
 */
const VITE_CONFIG_SERVEUR = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// L'adresse du serveur Humalis (« --cible serveur ») : HUMALIS_SERVEUR, sinon le port 3000.
const cible = process.env.HUMALIS_SERVEUR ?? 'http://localhost:3000';
const proxy = { '/api': cible, '/auth': cible };

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});
`;

/** Les données que reçoivent les pages d'un serveur : « comptes » n'a pas de table sur le serveur, mais sa route donne ces champs. */
/** « avec animation » : chaque ligne repart d'où elle était et glisse vers sa place ; une nouvelle apparaît en fondu. */
const LISTE_ANIMEE = `// Produit par Humalis : « avec animation ». Rien si la personne a demandé moins d'animations.
import { useLayoutEffect, useRef, type ReactNode } from 'react';

export function ListeAnimee({ children }: { children: ReactNode }) {
  const cadre = useRef<HTMLDivElement>(null);
  const positions = useRef<Map<Element, DOMRect> | null>(null);
  useLayoutEffect(() => {
    const lignes = cadre.current ? [...cadre.current.children] : [];
    const avant = positions.current;
    positions.current = new Map(lignes.map((ligne) => [ligne, ligne.getBoundingClientRect()]));
    if (!avant || lignes.length > 300 || !document.body.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    for (const ligne of lignes) {
      const ancienne = avant.get(ligne);
      if (!ancienne) {
        ligne.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        continue;
      }
      const nouvelle = positions.current.get(ligne)!;
      const dx = ancienne.left - nouvelle.left;
      const dy = ancienne.top - nouvelle.top;
      if (dx !== 0 || dy !== 0) ligne.animate([{ transform: \`translate(\${dx}px, \${dy}px)\` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' });
    }
  });
  return <div ref={cadre} role="none" style={{ display: 'contents' }}>{children}</div>;
}
`;

export function donneesDesPages(serveur: ServeurRI): ServeurRI['donnees'] {
  if (!serveur.routeComptes && !serveur.routeMonCompte) return serveur.donnees;
  const champ = (nom: string) => ({ nom, type: { genre: 'texte' as const } });
  return [...serveur.donnees, { nom: 'comptes', champs: [...['email', 'role', 'statut'].map(champ), ...(serveur.champsCompte ?? [])] }];
}

/** Les interfaces des données du serveur, lues par les pages. */
export function donneesTs(application: Application): string {
  const typeChamp = (t: import('../../ri/types.js').TypeChamp): string =>
    t.genre === 'fiche' ? `{ ${t.champs.map((champ) => `${camel(champ.nom)}: ${typeChamp(champ.type)}`).join('; ')} }` : t.genre === 'liste' ? `${typeChamp(t.de)}[]` : t.genre === 'donnee' ? pascal(t.nom) : t.genre === 'nombre' ? 'number' : t.genre === 'octets' ? 'number[]' : t.genre === 'booleen' ? 'boolean' : t.genre === 'fichier' ? '{ nom: string; type: string; taille: number; pages: number; adresse: string }' : 'string';
  const interfaces = [...application.serveurs.map((s) => ({ nom: s.nom, donnees: donneesDesPages(s) })), ...application.sources].flatMap((s) =>
    s.donnees.map(
      (d) => `/** La donnée « ${d.nom} » du serveur « ${s.nom} ». */
export interface ${pascal(d.nom)} {
${d.champs.some((c) => camel(c.nom) === 'id') ? '' : '  id: string;\n'}${d.champs.map((c) => `  ${camel(c.nom)}: ${typeChamp(c.type)};`).join('\n')}
}`,
    ),
  );
  return `// Produit par Humalis : les données du serveur, telles que les pages les reçoivent.

${interfaces.join('\n\n')}
`;
}

const TSCONFIG = JSON.stringify(
  {
    compilerOptions: {
      target: 'ES2022',
      lib: ['ES2023', 'DOM', 'DOM.Iterable'],
      module: 'ESNext',
      moduleResolution: 'bundler',
      jsx: 'react-jsx',
      strict: true,
      // Un composant React peut rester en .jsx : il est accepté tel quel, sans être vérifié.
      allowJs: true,
      noEmit: true,
      skipLibCheck: true,
      types: ['vite/client'],
    },
    include: ['src'],
  },
  null,
  2,
) + '\n';

function configPrerendu(adresse: string, routes: { chemin: string; libelle: string }[], api: string[], planDuSite = true, mouvement = false): string {
  const lignesRoutes = routes
    .map((r) => `    { path: ${JSON.stringify(r.chemin)}, label: ${JSON.stringify(r.libelle)} },`)
    .join('\n');
  const motifs = api.map((a) => JSON.stringify(`**${a.startsWith('/') ? a : `/${a}`}`)).join(', ');
  return `// Produit par Humalis : une route par page, et le plan du site tiré de la même liste.
module.exports = {
  distDir: 'dist',
  siteUrl: ${JSON.stringify(adresse)},
  routes: [
${lignesRoutes}
  ],
  sitemap: ${planDuSite},
  // Posée par chaque page en s'affichant (src/humalis/page.ts).
  waitFor: 'meta[name="description"]',
  // Les adresses des « envoyer requete » du programme, neutralisées pendant le prérendu.
  apiPatterns: [${motifs}],
${nettoyagePrerendu(mouvement)}};
`;
}

/** Disposition.tsx : l'en-tête et le pied communs autour des pages, qui restent montés quand on change de page. */
/** `src/humalis/aller-au-contenu.tsx` : le premier arrêt du clavier, qui saute l'en-tête. */
const ALLER_AU_CONTENU = `/** Le lien « Aller au contenu » : caché tant qu'il n'a pas le focus du clavier, il saute l'en-tête. */
export default function AllerAuContenu() {
  return (
    <a
      className="humalis-aller-au-contenu"
      href="#contenu"
      onClick={(evenement) => {
        const contenu = document.querySelector('main');
        if (!contenu) return;
        evenement.preventDefault();
        contenu.setAttribute('tabindex', '-1');
        contenu.focus();
      }}
    >Aller au contenu</a>
  );
}
`;

function dispositionTsx(d: { entete?: string; pied?: string }, application: Application): string {
  const balise = (genre: 'entete' | 'pied', composant: string) => {
    const dispo = application.disposition![genre]!;
    const classes = [`humalis-${genre}`, ...dispo.options.map((o) => `humalis-${o.nom}-${o.valeur}`), ...dispo.classes].join(' ');
    const [ouvre, ferme] = genre === 'entete' ? ['header', 'header'] : ['footer', 'footer'];
    return `{${genre} && (\n        <${ouvre} className="${classes}">\n          <${composant} />\n        </${ferme}>\n      )}`;
  };
  return `import { Outlet } from 'react-router';
${d.entete ? `import AllerAuContenu from './humalis/aller-au-contenu';\nimport ${d.entete} from './composants/${d.entete}';\n` : ''}${d.pied ? `import ${d.pied} from './composants/${d.pied}';\n` : ''}
/** L'en-tête et le pied communs à toutes les pages : montés une fois, ils restent là quand on change de page. */
export default function Disposition({ entete = true, pied = true }: { entete?: boolean; pied?: boolean }) {
  return (
    <>
      ${d.entete ? `{entete && <AllerAuContenu />}\n      ${balise('entete', d.entete)}` : '{entete && null}'}
      <Outlet />
      ${d.pied ? balise('pied', d.pied) : '{pied && null}'}
    </>
  );
}
`;
}

interface RouteProduite {
  nom: string;
  composant: string;
  chemin: string;
  reservee?: { qui: string; sinon: string };
  sansEntete?: boolean;
  sansPied?: boolean;
  /** Le nom de la page parente, pour une sous-page. */
  parent?: string;
}

/** Les lignes JSX d'une route, avec ses sous-pages (routes imbriquées) et sa garde. */
function lignesDeRoute(r: RouteProduite, toutes: RouteProduite[], niveau: number, cheminParent?: string): string[] {
  const espaces = (n: number) => ' '.repeat(10 + 2 * (niveau + n));
  const fils = toutes.filter((f) => f.parent === r.nom);
  const garde = r.reservee !== undefined;
  const decale = garde ? 1 : 0;
  // Une sous-page a une adresse relative à son parent ; la même que son parent : c'est l'index.
  let chemin: string;
  if (cheminParent !== undefined) {
    const relatif = r.chemin.slice(cheminParent.replace(/\/+$/, '').length).replace(/^\//, '');
    chemin = relatif === '' ? 'index' : `path=${JSON.stringify(relatif)}`;
  } else {
    chemin = `path=${JSON.stringify(r.chemin)}`;
  }
  const lignes: string[] = [];
  if (garde) lignes.push(`${espaces(0)}<Route element={<Reservee qui=${JSON.stringify(r.reservee!.qui)} sinon=${JSON.stringify(r.reservee!.sinon)} />}>`);
  if (fils.length === 0) {
    lignes.push(`${espaces(decale)}<Route ${chemin} element={<${r.composant} />} />`);
  } else {
    lignes.push(`${espaces(decale)}<Route ${chemin} element={<${r.composant} />}>`);
    for (const f of fils) lignes.push(...lignesDeRoute(f, toutes, niveau + decale + 1, r.chemin));
    lignes.push(`${espaces(decale)}</Route>`);
  }
  if (garde) lignes.push(`${espaces(0)}</Route>`);
  return lignes;
}

function mainTsx(
  routes: RouteProduite[],
  feuilles: string[],
  partage: boolean,
  session: boolean,
  introuvable?: string,
  dispositions: { entete?: string; pied?: string } = {},
  defilement = false,
  mouvement = false,
  entete = false,
  lectures?: Map<string, string[]>,
): string {
  // Chaque page dans son propre fichier, chargé à sa première visite ; celle de l'adresse ouverte
  // (et son parent, pour une sous-page) est chargée avant l'affichage, pour ne jamais montrer d'écran vide.
  const aDesFils = (r: RouteProduite) => routes.some((f) => f.parent === r.nom);
  const imports = routes.length === 0 ? '' : `const chargeurs = {
${routes.map((r) => `  ${r.composant}: () => import('./pages/${r.composant}'),`).join('\n')}
};
const adresses: [keyof typeof chargeurs, string, boolean][] = [
${routes.map((r) => `  [${JSON.stringify(r.composant)}, ${JSON.stringify(r.chemin)}, ${aDesFils(r)}],`).join('\n')}
];
const ouvertes = new Map<string, ComponentType>();
for (const [nom, chemin, parent] of adresses) {
  if (matchPath({ path: chemin, end: !parent }, location.pathname)) ouvertes.set(nom, (await chargeurs[nom]()).default);
}
const page = (nom: keyof typeof chargeurs): ComponentType => ouvertes.get(nom) ?? lazy(chargeurs[nom]);
${routes.map((r) => `const ${r.composant} = page(${JSON.stringify(r.composant)});`).join('\n')}${
    lectures
      ? `
// Un lien vers une page charge son code en avance, et ses lectures publiques quand on s'apprête à l'ouvrir.
const lectures: Partial<Record<keyof typeof chargeurs, string[]>> = {${routes
          .filter((r) => (lectures.get(r.composant) ?? []).length > 0)
          .map((r) => `\n  ${r.composant}: ${JSON.stringify(lectures.get(r.composant))},`)
          .join('')}${routes.some((r) => (lectures.get(r.composant) ?? []).length > 0) ? '\n' : ''}};
connaitreLesPages(adresses.map(([nom, chemin, parent]) => ({ chemin, parent, charger: chargeurs[nom], lectures: lectures[nom] ?? [] })));`
      : ''
  }`;
  // Les pages qui ont le même en-tête et le même pied partagent une disposition ; une sous-page suit son parent.
  const groupes = new Map<string, RouteProduite[]>();
  for (const r of routes.filter((r) => r.parent === undefined)) {
    const cle = `${dispositions.entete && !r.sansEntete ? 'e' : '-'}${dispositions.pied && !r.sansPied ? 'p' : '-'}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), r]);
  }
  const lignes = [...groupes]
    .map(([cle, groupe]) =>
      cle === '--'
        ? groupe.flatMap((r) => lignesDeRoute(r, routes, 0)).join('\n')
        : `          <Route element={<Disposition${cle[0] === 'e' ? '' : ' entete={false}'}${cle[1] === 'p' ? '' : ' pied={false}'} />}>\n${groupe.flatMap((r) => lignesDeRoute(r, routes, 1)).join('\n')}\n          </Route>`,
    )
    .join('\n');
  // Les enveloppes autour des routes : la session (connexion), puis les variables partagées.
  const enveloppes = [...(session ? ['Session'] : []), ...(partage ? ['Partage'] : [])];
  let routesTsx = `<Routes>\n${lignes.replace(/^ {10}/gm, '  ')}\n  <Route path="*" element={<${introuvable ?? 'Introuvable'} />} />\n</Routes>`;
  for (const nom of [...enveloppes].reverse()) routesTsx = `<${nom}>\n${routesTsx.replace(/^/gm, '  ')}\n</${nom}>`;
  routesTsx = routesTsx.replace(/^/gm, '        ');
  return `import { ${routes.length === 0 ? '' : 'lazy, '}StrictMode, Suspense${routes.length === 0 ? '' : ', type ComponentType'} } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes${routes.length === 0 ? '' : ', matchPath'} } from 'react-router';
import { Messages } from './humalis/messages';${defilement ? "\nimport { Defilement } from './humalis/navigation';" : ''}${lectures && routes.length > 0 ? "\nimport { connaitreLesPages } from './humalis/prechargement';" : ''}
${session ? "import { Session } from './humalis/session';\n" : ''}${partage ? "import { Partage } from './humalis/partage';\n" : ''}${routes.some((r) => r.reservee) ? "import { Reservee } from './humalis/reservee';\n" : ''}${introuvable ? `import ${introuvable} from './pages/${introuvable}';` : "import Introuvable from './Introuvable';"}
${dispositions.entete || dispositions.pied ? "import Disposition from './Disposition';\n" : ''}import './humalis/styles.css';
${mouvement ? "import { observerLeDefilement } from './humalis/mouvement';\n" : ''}${entete ? "import { suivreLaHauteurDeLEntete } from './humalis/entete';\n" : ''}${feuilles.map((f) => `import './styles/${f}';\n`).join('')}
// Un hébergeur statique sert /documentation/index.html pour /documentation/ :
// le routeur lit l'adresse sans « index.html », comme le dossier.
if (/\\/index\\.html$/.test(location.pathname)) {
  history.replaceState(history.state, '', location.pathname.replace(/index\\.html$/, '') + location.search + location.hash);
}
${imports ? `\n${imports}\n` : ''}
createRoot(document.getElementById('racine')!).render(
  <StrictMode>
    <BrowserRouter>
${defilement ? '      <Defilement />\n' : ''}      <Messages>
        <Suspense fallback={null}>
${routesTsx.replace(/^/gm, '  ')}
        </Suspense>
      </Messages>
    </BrowserRouter>
  </StrictMode>,
);
${mouvement ? '\n// Les animations « au defilement » attendent que l\'élément entre à l\'écran.\nobserverLeDefilement();\n' : ''}${entete ? '\n// « entete avec fixe », « hauteur ecran » : la hauteur de l\'en-tête.\nsuivreLaHauteurDeLEntete();\n' : ''}`;
}

/**
 * Les aides de navigation du code produit : le lien « actif », le défilement
 * vers une ancre, les filtres de l'adresse, le retour et les adresses
 * externes (jamais javascript: ni data:).
 */
const NAVIGATION = `import { useEffect, useRef, type AnchorHTMLAttributes } from 'react';
import { Link, useLocation, useResolvedPath, type LinkProps, type NavigateFunction, type SetURLSearchParams } from 'react-router';
import { observerLien, precharger } from './prechargement';

/** Les seuls schémas qu'une adresse externe peut avoir. */
const SCHEMAS = ['http', 'https', 'mailto', 'tel'];

function schemaDe(adresse: string): string | undefined {
  return /^([a-z][a-z0-9+.-]*):/i.exec(adresse.trim())?.[1]?.toLowerCase();
}

/**
 * Un lien vers une page : la page courante est marquée (aria-current et la classe humalis-actif), pour le CSS.
 * La page visée se prépare en avance : son code quand le lien devient visible, ses données quand on le
 * survole, le touche ou l'atteint au clavier ; elle s'ouvre alors sans attente.
 */
export function Lien({ filtres = [], className, onPointerEnter, onPointerDown, onFocus, ...reste }: LinkProps & { filtres?: string[] }) {
  const ici = useLocation();
  const cible = useResolvedPath(reste.to);
  const lien = useRef<HTMLAnchorElement>(null);
  const vers = cible.pathname;
  useEffect(() => (lien.current ? observerLien(lien.current, vers) : undefined), [vers]);
  const voulus = new URLSearchParams(cible.search);
  const actuels = new URLSearchParams(ici.search);
  const actif =
    !cible.hash &&
    cible.pathname.replace(/\\/+$/, '') === ici.pathname.replace(/\\/+$/, '') &&
    filtres.every((f) => (voulus.get(f) || null) === (actuels.get(f) || null));
  const classes = [className, actif ? 'humalis-actif' : undefined].filter(Boolean).join(' ');
  return (
    <Link
      {...reste}
      ref={lien}
      className={classes || undefined}
      aria-current={actif ? 'page' : undefined}
      onPointerEnter={(evenement) => {
        precharger(vers, true);
        onPointerEnter?.(evenement);
      }}
      onPointerDown={(evenement) => {
        precharger(vers, true);
        onPointerDown?.(evenement);
      }}
      onFocus={(evenement) => {
        precharger(vers, true);
        onFocus?.(evenement);
      }}
    />
  );
}

/**
 * « lien … vers site » : l'adresse est lue dans une variable. https, http, mailto et tel sortent du site ;
 * un autre schéma (javascript:…) ne donne pas d'adresse ; le reste est une page du site, ouverte sans recharger.
 */
export function LienAdresse({ adresse, ...reste }: AnchorHTMLAttributes<HTMLAnchorElement> & { adresse: unknown }) {
  const lue = adresseDuLien(adresse);
  if (lue === undefined || schemaDe(lue) !== undefined) return <a {...reste} href={lue} />;
  return <Lien {...reste} to={lue} />;
}

${adresseDuLienJs('adresseDuLien', (chemin) => `'/' + ${chemin}`, true)}
/** En haut de la page à chaque changement de page (pas de filtre) ; vers l'ancre quand l'adresse en a une. */
export function Defilement() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      // La fenêtre, et la racine si le CSS du site en fait la zone qui défile (en-tête fixe au-dessus).
      window.scrollTo(0, 0);
      document.getElementById('racine')?.scrollTo(0, 0);
      return;
    }
    const id = decodeURIComponent(hash.slice(1));
    const aller = () => document.getElementById(id)?.scrollIntoView();
    // La page peut afficher l'ancre un instant après (données reçues) : un deuxième essai.
    requestAnimationFrame(aller);
    const minuteur = setTimeout(aller, 250);
    return () => clearTimeout(minuteur);
  }, [pathname, hash]);
  return null;
}

/** Ouvre une adresse externe ; tout autre schéma est refusé. */
export function ouvrirExterne(adresse: string, nouvelOnglet = false): boolean {
  const schema = schemaDe(adresse);
  if (schema === undefined || !SCHEMAS.includes(schema)) return false;
  if (nouvelOnglet) window.open(adresse, '_blank', 'noopener,noreferrer');
  else window.location.assign(adresse);
  return true;
}

/** « rediriger vers valeur » avec une valeur reçue : une page de l'application, ou une adresse permise. */
export function allerVers(naviguer: NavigateFunction, valeur: string, refuser: (texte: string, genre: 'erreur') => void): void {
  const schema = schemaDe(valeur);
  if (schema === undefined) {
    naviguer(valeur.startsWith('/') && !valeur.startsWith('//') ? valeur : \`/\${valeur.replace(/^\\/+/, '')}\`);
  } else if (!ouvrirExterne(valeur)) {
    refuser(\`Adresse refusée : « \${schema}: » n'est pas permis (https, http, mailto et tel seulement).\`, 'erreur');
  }
}

/** « revenir » : le retour du navigateur ; avec une page de secours quand on est arrivé directement sur celle-ci. */
export function revenirEnArriere(naviguer: NavigateFunction, cle: string, secours?: string): void {
  if (cle !== 'default' || secours === undefined) naviguer(-1);
  else naviguer(secours);
}

/** \`?categorie=costumes\` : les filtres donnés à un lien ; un filtre vide (rien) est omis. */
export function adresseAvecFiltres(valeurs: Record<string, string | number | null | undefined>): string {
  const requete = new URLSearchParams();
  for (const [cle, valeur] of Object.entries(valeurs)) {
    if (valeur !== null && valeur !== undefined && valeur !== '') requete.set(cle, String(valeur));
  }
  const texte = requete.toString();
  return texte ? \`?\${texte}\` : '';
}

export function lireFiltre(filtres: URLSearchParams, cle: string): string | null {
  return filtres.get(cle) || null;
}

export function lireFiltreNombre(filtres: URLSearchParams, cle: string): number | null {
  const texte = filtres.get(cle);
  if (texte === null || texte === '') return null;
  const nombre = Number(texte);
  return Number.isNaN(nombre) ? null : nombre;
}

/** « changer categorie par … » : change le filtre dans l'adresse (une entrée de plus dans l'historique) ; rien l'enlève. */
export function changerFiltre(changer: SetURLSearchParams, cle: string, valeur: string | number | null | undefined): void {
  changer((courants) => {
    const suivants = new URLSearchParams(courants);
    if (valeur === null || valeur === undefined || valeur === '') suivants.delete(cle);
    else suivants.set(cle, String(valeur));
    return suivants;
  });
}
`;

/**
 * La garde d'une page réservée : elle attend de savoir qui est là (la session
 * vient du serveur, jamais d'un stockage de la page), puis laisse passer ou
 * renvoie. Ce n'est pas une protection des données : tout le code du site est
 * envoyé au navigateur ; ce sont les routes du serveur qui protègent.
 */
const RESERVEE = `import { Navigate, Outlet, useLocation } from 'react-router';
import { useUtilisateur } from './session';

export function Reservee({ qui, sinon }: { qui: string; sinon: string }) {
  const utilisateur = useUtilisateur();
  const location = useLocation();
  if (!utilisateur.pret) return <p className="humalis-attente" role="status">Vérification…</p>;
  // On note la page voulue : « continuer vers … » y revient après la connexion.
  // Un rôle (« role:directeur,parent ») : un admin passe toujours.
  const permis = qui.startsWith('role:') ? utilisateur.admin || qui.slice(5).split(',').includes(String(utilisateur.personne?.role)) : utilisateur[qui as 'connecte' | 'admin'];
  if (!permis) return <Navigate to={sinon} replace state={{ apres: location.pathname + location.search }} />;
  return <Outlet />;
}

/** La page voulue avant la connexion, si c'est bien une adresse de ce site (jamais « https://… » ni « //… »). */
export function apresLaGarde(etat: unknown): string | undefined {
  const apres = (etat as { apres?: unknown } | null)?.apres;
  return typeof apres === 'string' && apres.startsWith('/') && !apres.startsWith('//') ? apres : undefined;
}
`;

const INTROUVABLE = `import { Link } from 'react-router';
import { usePage } from './humalis/page';

export default function Introuvable() {
  usePage('Page introuvable', "Cette page n'existe pas.");

  return (
    <main className="humalis-page">
      <h1>Page introuvable</h1>
      <p>Cette page n'existe pas.</p>
      <Link to="/">Revenir à l'accueil</Link>
    </main>
  );
}
`;

const MESSAGES = `import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

type Genre = 'info' | 'reussite' | 'avertissement' | 'erreur';

/** Ce qu'on peut ajouter à un message : sa durée, ou un bouton. */
export interface OptionsMessage {
  /** En millisecondes ; par défaut 4 secondes, 8 pour un avertissement ou une erreur (elle aussi disparaît seule). */
  duree?: number;
  /** « sans disparaitre » : le message reste jusqu'à ce qu'on le ferme. */
  persistant?: boolean;
  /** Un bouton dans le message (« Annuler », « Réessayer ») et ce qu'il fait. */
  action?: { libelle: string; faire: () => void | Promise<void> };
}

interface Message {
  id: number;
  texte: string;
  genre: Genre;
  /** null : le message reste. */
  duree: number | null;
  action?: OptionsMessage['action'];
}

/** Combien de temps reste un message, selon son genre. */
const DUREES: Record<Genre, number> = { info: 4000, reussite: 4000, avertissement: 8000, erreur: 8000 };
/** Au plus trois messages à la fois : un lecteur d'écran n'est pas noyé. */
const PILE = 3;

/** Afficher un message ; une fonction seule en troisième place est le bouton « Réessayer » d'une requête. */
type Afficher = (texte: string | readonly unknown[] | Uint8Array, genre?: Genre, options?: OptionsMessage | (() => void)) => void;

const Contexte = createContext<Afficher>(() => {});

/**
 * Les messages (« afficher » dans un événement) : une pile en haut de la page,
 * toujours présente, pour qu'un lecteur d'écran annonce ce qui y arrive.
 */
export function Messages({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<Message[]>([]);
  // Une fenêtre (« fenetre ») ouverte en modal passe au-dessus de toute la page et rend le reste inerte :
  // la pile y va le temps qu'elle reste ouverte, sinon le message serait caché derrière elle.
  const [fenetre, setFenetre] = useState<HTMLDialogElement | null>(null);
  const suivant = useRef(0);
  const fermer = useCallback((id: number) => setMessages((liste) => liste.filter((m) => m.id !== id)), []);

  const afficher = useCallback<Afficher>((texte, genre = 'info', options = {}) => {
    const reglages: OptionsMessage = typeof options === 'function' ? { action: { libelle: 'Réessayer', faire: options }, duree: 12000 } : options;
    // Un message qui propose un bouton reste le temps de le lire et de cliquer (6 s) ; « pendant … » choisit la durée.
    const duree = reglages.persistant ? null : reglages.duree ?? (reglages.action ? 6000 : DUREES[genre]);
    const contenu = Array.isArray(texte) || texte instanceof Uint8Array ? texte.join(', ') : String(texte ?? '');
    const message: Message = { id: ++suivant.current, texte: contenu, genre, duree, ...(reglages.action ? { action: reglages.action } : {}) };
    setMessages((liste) => [...liste, message].slice(-PILE));
    const ouverte = [...document.querySelectorAll('dialog[open]')].filter((d) => d.matches(':modal')).pop() as HTMLDialogElement | undefined;
    setFenetre(ouverte ?? null);
    ouverte?.addEventListener('close', () => setFenetre((f) => (f === ouverte ? null : f)), { once: true });
  }, []);

  // Les messages venus d'en dehors d'une page : un envoi gardé qui part plus tard, par exemple.
  useEffect(() => {
    const ecouter = (evenement: Event) => {
      const { texte, genre } = (evenement as CustomEvent<{ texte: string; genre: Genre }>).detail;
      afficher(texte, genre);
    };
    window.addEventListener('humalis:message', ecouter);
    return () => window.removeEventListener('humalis:message', ecouter);
  }, [afficher]);

  const pile = (
    <ul className="humalis-messages" aria-live="polite">
      {messages.map((message) => (
        <UnMessage key={message.id} message={message} fermer={fermer} />
      ))}
    </ul>
  );
  return (
    <Contexte.Provider value={afficher}>
      {fenetre ? createPortal(pile, fenetre) : pile}
      {children}
    </Contexte.Provider>
  );
}

/**
 * Un message : il disparaît après sa durée (une erreur aussi), mais pas tant que la souris
 * ou le focus sont dessus. Un doigt ne compte pas : sur un écran tactile, toucher le message ne le garde
 * pas à l'écran pour toujours (il n'y a jamais de « sortie » du doigt). « sans disparaitre » le garde.
 */
function UnMessage({ message, fermer }: { message: Message; fermer: (id: number) => void }) {
  const [enPause, setEnPause] = useState(false);
  useEffect(() => {
    if (message.duree === null || enPause) return;
    const minuterie = setTimeout(() => fermer(message.id), message.duree);
    return () => clearTimeout(minuterie);
  }, [message, enPause, fermer]);

  return (
    <li
      className={\`humalis-message humalis-message-\${message.genre}\`}
      onPointerEnter={(evenement) => evenement.pointerType !== 'touch' && setEnPause(true)}
      onPointerLeave={() => setEnPause(false)}
      onFocus={() => setEnPause(true)}
      onBlur={() => setEnPause(false)}
      onKeyDown={(evenement) => evenement.key === 'Escape' && fermer(message.id)}
    >
      {/* Le texte seul est lu : « status » est poli, « alert » (une erreur) passe devant. */}
      <span className="humalis-message-texte" role={message.genre === 'erreur' ? 'alert' : 'status'}>
        {message.texte}
      </span>
      {message.action && (
        <button
          type="button"
          className="humalis-message-action"
          onClick={() => {
            const faire = message.action?.faire;
            fermer(message.id);
            void faire?.();
          }}
        >
          {message.action.libelle}
        </button>
      )}
      <button type="button" className="humalis-message-fermer" aria-label="Fermer le message" onClick={() => fermer(message.id)}>
        ×
      </button>
    </li>
  );
}

export function useMessages() {
  return { afficherMessage: useContext(Contexte) };
}
`;

const PAGE = `import { useEffect } from 'react';

/**
 * Le titre et la description de la page, lus par les moteurs de recherche.
 * La balise de description est aussi le signal attendu par le prérendu.
 */
export function usePage(titre: string, description: string) {
  // L'onglet suit le premier titre affiché, même calculé (« titre plat.nom ») :
  // relu après chaque affichage, quand les données sont arrivées.
  useEffect(() => {
    document.title = document.querySelector('main h1')?.textContent?.trim() || titre;
  });
  useEffect(() => {
    let balise = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (!balise) {
      balise = document.createElement('meta');
      balise.name = 'description';
      document.head.appendChild(balise);
    }
    balise.content = description;
  }, [description]);
}
`;

/**
 * Le titre, la description et l'aperçu de partage (bloc « site : » ou « apercu : »).
 * Le titre est donné complet (« Bienvenue | Boutique Démo ») ; le prérendu enregistre
 * ces balises dans le HTML de chaque page, que lisent les moteurs et les réseaux sociaux.
 */
const PAGE_PUBLICATION = `import { useEffect } from 'react';

interface Apercu {
  /** L'adresse complète de la page (lien canonique, og:url). */
  adresse?: string;
  /** L'adresse complète de l'image de partage. */
  image?: string;
  /** La page est cachée aux moteurs de recherche. */
  noindex?: boolean;
  sousPage?: boolean;
  cede?: boolean;
}

/** Crée la balise si elle manque, puis lui donne sa valeur. */
function meta(attribut: 'name' | 'property', nom: string, valeur: string | undefined) {
  let balise = document.head.querySelector<HTMLMetaElement>(\`meta[\${attribut}="\${nom}"]\`);
  if (valeur === undefined) {
    balise?.remove();
    return;
  }
  if (!balise) {
    balise = document.createElement('meta');
    balise.setAttribute(attribut, nom);
    document.head.appendChild(balise);
  }
  balise.content = valeur;
}

export function usePage(titre: string, description: string, apercu: Apercu = {}) {
  useEffect(() => {
    if (apercu.cede) return;
    document.title = titre;
    meta('name', 'description', description);
    meta('property', 'og:title', titre);
    meta('property', 'og:description', description);
    meta('property', 'og:type', 'website');
    meta('property', 'og:url', apercu.adresse);
    meta('property', 'og:image', apercu.image);
    meta('name', 'twitter:card', apercu.image ? 'summary_large_image' : 'summary');
    meta('name', 'robots', apercu.noindex ? 'noindex' : undefined);
    let canonique = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (apercu.adresse) {
      if (!canonique) {
        canonique = document.createElement('link');
        canonique.rel = 'canonical';
        document.head.appendChild(canonique);
      }
      canonique.href = apercu.adresse;
    } else canonique?.remove();
  }, [titre, description, apercu.adresse, apercu.image, apercu.noindex, apercu.cede]);
}
`;

/** Le titre avec des sous-pages : la page parente cède le titre à sa sous-page, qui lit son propre premier titre. */
const PAGE_SOUS_PAGES = PAGE.replace(
  'export function usePage(titre: string, description: string) {',
  'export function usePage(titre: string, description: string, options: { sousPage?: boolean; cede?: boolean } = {}) {',
)
  .replace(
    "    document.title = document.querySelector('main h1')?.textContent?.trim() || titre;",
    "    if (options.cede) return;\n    document.title = document.querySelector(options.sousPage ? '.humalis-sous-page h1' : 'main h1')?.textContent?.trim() || titre;",
  )
  .replace(
    "  useEffect(() => {\n    let balise",
    "  useEffect(() => {\n    if (options.cede) return;\n    let balise",
  )
  .replace('}, [description]);', '}, [description, options.cede]);');

const SERVEUR = `import { useMessages } from './messages';
import { seGarde, garder, lireEnCommun, oublier } from './lectures';

/** L'adresse du serveur : la même origine par défaut, ou VITE_HUMALIS_SERVEUR. */
const BASE = import.meta.env.VITE_HUMALIS_SERVEUR ?? '';

/** Le serveur n'a pas répondu (réseau coupé, serveur arrêté) : pas de raison plus précise. */
const PAS_DE_REPONSE = "Le serveur n'a pas répondu.";

/** La raison d'un échec : une phrase écrite pour la personne, jamais le texte anglais du navigateur (« Failed to fetch ») ni celui d'une réponse illisible. */
const raisonDe = (erreur: unknown) => (erreur instanceof Error && !(erreur instanceof TypeError) && !(erreur instanceof SyntaxError) ? erreur.message : PAS_DE_REPONSE);

/**
 * Une image choisie dans la page (« fichier … accepte images ») envoyée dans une donnée
 * (« photo : image ») : réduite à 480 px de côté, en JPEG, pour tenir dans l'envoi.
 */
async function reduireImage(fichier: File): Promise<string> {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, 480 / Math.max(image.width, image.height));
  const toile = document.createElement('canvas');
  toile.width = Math.max(1, Math.round(image.width * echelle));
  toile.height = Math.max(1, Math.round(image.height * echelle));
  const dessin = toile.getContext('2d')!;
  // Le JPEG n'a pas de transparence : le fond devient blanc plutôt que noir.
  dessin.fillStyle = '#fff';
  dessin.fillRect(0, 0, toile.width, toile.height);
  dessin.drawImage(image, 0, 0, toile.width, toile.height);
  let qualite = 0.85;
  let texte = toile.toDataURL('image/jpeg', qualite);
  while (texte.length > 90_000 && qualite > 0.4) {
    qualite -= 0.15;
    texte = toile.toDataURL('image/jpeg', qualite);
  }
  return texte;
}

/** Les fichiers choisis d'un envoi deviennent du texte : une image réduite ; un autre fichier ne s'envoie pas ainsi. */
async function preparer(donnees: Record<string, unknown>): Promise<Record<string, unknown>> {
  const pret: Record<string, unknown> = {};
  for (const [cle, valeur] of Object.entries(donnees)) {
    const brut = (valeur as { brut?: unknown } | null)?.brut;
    // Une image que le navigateur ne sait pas lire (HEIC…) part telle quelle : le serveur la refuse.
    pret[cle] = brut instanceof File && brut.type.startsWith('image/') ? await reduireImage(brut).catch(() => valeur) : valeur;
  }
  return pret;
}

/**
 * Un envoi. Le jeton CSRF (cookie astratra_csrf) est posé par le serveur à sa première réponse :
 * un visiteur qui n'a encore rien lu n'en a pas, et son premier envoi est refusé (403) par la
 * réponse même qui lui pose le cookie. L'envoi repart alors une fois, avec le jeton.
 */
async function envoyer(adresse: string, envoi: RequestInit & { headers: Headers }): Promise<Response> {
  const avecJeton = envoi.headers.has('x-csrf-token');
  const reponse = await fetch(adresse, envoi);
  const jeton = document.cookie.match(/(?:^|; )astratra_csrf=([^;]*)/)?.[1];
  if (reponse.status !== 403 || avecJeton || !jeton) return reponse;
  envoi.headers.set('x-csrf-token', decodeURIComponent(jeton));
  return fetch(adresse, envoi);
}

/**
 * Les requêtes (« envoyer requete »). En cas d'échec, un message en
 * français s'affiche et la valeur actuelle est gardée.
 */
export function useServeur() {
  const { afficherMessage } = useMessages();

  // La raison du dernier échec : la phrase du serveur quand il refuse, sinon « pas répondu ».
  let derniereRaison = PAS_DE_REPONSE;

  async function appeler<T>(adresse: string, options: RequestInit, actuelle: T): Promise<T> {
    try {
      // Les envois portent le jeton CSRF que pose @astratra/security (cookie astratra_csrf).
      const jeton = document.cookie.match(/(?:^|; )astratra_csrf=([^;]*)/)?.[1];
      const entetes = new Headers(options.headers);
      if (options.method !== 'GET' && jeton) entetes.set('x-csrf-token', decodeURIComponent(jeton));
      const lecture = options.method === 'GET';
      const envoi = { ...options, headers: entetes, credentials: 'same-origin' } as const;
      // Une lecture déjà en cours (lien survolé) est partagée : un seul appel.
      const reponse = lecture ? await lireEnCommun(adresse, BASE + adresse, envoi) : await envoyer(BASE + adresse, envoi);
      // Une lecture d'un élément qui n'existe plus (404) : la valeur actuelle est gardée, sans faux « pas répondu ».
      if (reponse.status === 404 && options.method === 'GET') return actuelle;
      // Personne n'est connecté : ce n'est pas une panne du serveur.
      if (reponse.status === 401) throw new Error('Connectez-vous pour continuer.');
      if (!reponse.ok) {
        // Un refus du serveur (« le champ « prix » doit être un nombre ») : sa raison, pour « si erreur » et le message.
        const corps = (await reponse.json().catch(() => null)) as { erreur?: unknown } | null;
        throw new Error(typeof corps?.erreur === 'string' && corps.erreur !== '' ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : PAS_DE_REPONSE);
      }
      // Un envoi réussi : les lectures gardées de cette route ont peut-être changé.
      if (!lecture) oublier(adresse, options.method ?? 'POST');
      const texte = await reponse.text();
      if (texte === '') return actuelle;
      const valeur = JSON.parse(texte) as T;
      // On attendait une liste et on reçoit autre chose (le prérendu répond {}) :
      // la valeur actuelle est gardée, pour que la page ne casse pas.
      if (Array.isArray(actuelle) && !Array.isArray(valeur)) return actuelle;
      // Ce que tout le monde peut lire est gardé : la page s'affichera tout de suite la prochaine fois.
      if (lecture && seGarde(reponse)) garder(adresse, valeur, texte);
      return valeur;
    } catch (erreur) {
      derniereRaison = raisonDe(erreur);
      afficherMessage(derniereRaison === PAS_DE_REPONSE ? "Le serveur n'a pas répondu. Réessayez dans un instant." : derniereRaison, 'erreur');
      return actuelle;
    }
  }

  // Avec une valeur actuelle, la réponse a son type ; sans, elle est inconnue.
  return {
    // La raison du dernier échec, que reçoit « si erreur » (« raison »).
    raison: () => derniereRaison,
    lire: (adresse: string, actuelle?: unknown) => appeler(adresse, { method: 'GET' }, actuelle),
    // « en direct » : relire pour de vrai, sans la copie gardée par le navigateur ou la page.
    relire: (adresse: string, actuelle?: unknown) => {
      oublier(adresse, 'POST');
      return appeler(adresse, { method: 'GET', cache: 'no-cache' }, actuelle);
    },
    ecouterDirect: (adresse: string, relire: () => void) => ecouterDirect(adresse, relire),
    // « avec id dans produit » : un seul élément, par son identifiant.
    lireUn: (adresse: string, id: string, actuelle?: unknown) =>
      appeler(\`\${adresse}/\${encodeURIComponent(id)}\`, { method: 'GET' }, actuelle),
    envoyer: async (adresse: string, donnees: Record<string, unknown>, actuelle?: unknown) =>
      appeler(
        adresse,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(await preparer(donnees)) },
        actuelle,
      ),
    // « supprimer p de … » et « modifier p dans … » : la donnée est désignée par son identifiant.
    supprimer: (adresse: string, id: string) =>
      appeler(\`\${adresse}/\${encodeURIComponent(id)}\`, { method: 'DELETE' }, undefined),
    modifier: async (adresse: string, id: string, donnees: Record<string, unknown>) =>
      appeler(
        \`\${adresse}/\${encodeURIComponent(id)}\`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(await preparer(donnees)) },
        undefined,
      ),
  } as Serveur;
}

/** Le canal du serveur : il annonce seulement « ça a changé ». Coupure muette, onglet caché et relectures étalées, comme sur le moteur. */
function ecouterDirect(adresse: string, relire: () => void): () => void {
  let flux: EventSource | undefined;
  let attente: ReturnType<typeof setTimeout> | undefined;
  let relance: ReturnType<typeof setTimeout> | undefined;
  let veille: ReturnType<typeof setTimeout> | undefined;
  let delai = 1000;
  let dejaOuvert = false;
  let enRetard = false;
  let fini = false;
  const rafraichir = () => {
    if (document.hidden) {
      enRetard = true;
      return;
    }
    clearTimeout(attente);
    attente = setTimeout(relire, 120 + Math.random() * 800);
  };
  const auRetour = () => {
    if (document.hidden || !enRetard) return;
    enRetard = false;
    rafraichir();
  };
  const vivant = () => {
    clearTimeout(veille);
    veille = setTimeout(() => {
      flux?.close();
      ouvrir();
    }, 60000);
  };
  function ouvrir() {
    if (fini) return;
    flux = new EventSource(BASE + adresse + '/direct', { withCredentials: BASE !== '' });
    flux.onopen = () => {
      vivant();
      delai = 1000;
      // Après une coupure, on rattrape ce qui a changé entre-temps.
      if (dejaOuvert) rafraichir();
      dejaOuvert = true;
    };
    flux.onmessage = () => {
      vivant();
      rafraichir();
    };
    flux.addEventListener('present', vivant);
    flux.onerror = () => {
      flux?.close();
      clearTimeout(relance);
      relance = setTimeout(ouvrir, delai + Math.random() * 500);
      delai = Math.min(delai * 2, 30000);
    };
  }
  document.addEventListener('visibilitychange', auRetour);
  ouvrir();
  return () => {
    fini = true;
    flux?.close();
    clearTimeout(attente);
    clearTimeout(relance);
    clearTimeout(veille);
    document.removeEventListener('visibilitychange', auRetour);
  };
}

interface Serveur {
  raison(): string;
  relire<T>(adresse: string, actuelle: T): Promise<T>;
  /** « en direct » : prévient quand le serveur annonce un changement ; rend de quoi arrêter. */
  ecouterDirect(adresse: string, relire: () => void): () => void;
  lire<T>(adresse: string, actuelle: T): Promise<T>;
  lire(adresse: string): Promise<unknown>;
  lireUn<T>(adresse: string, id: string, actuelle: T): Promise<T>;
  envoyer<T>(adresse: string, donnees: Record<string, unknown>, actuelle: T): Promise<T>;
  envoyer(adresse: string, donnees: Record<string, unknown>): Promise<unknown>;
  supprimer(adresse: string, id: string): Promise<unknown>;
  modifier(adresse: string, id: string, donnees: Record<string, unknown>): Promise<unknown>;
}
`;

/**
 * « telecharger bon de … » : seulement pour une page qui s'en sert. Le fichier arrive par fetch, avec
 * les cookies de la session (et son renouvellement), puis un lien temporaire le donne au navigateur :
 * aucune page ne s'ouvre, et rien ne reste dans l'adresse.
 */
function avecTelechargement(modele: string, codes: string[], renouvelee: boolean): string {
  if (!codes.some((c) => c.includes('serveur.telecharger('))) return modele;
  const remplacer = (texte: string, avant: string, apres: string) => {
    if (!texte.includes(avant)) throw new Error(`modèle du serveur inattendu : ${avant}`);
    return texte.replace(avant, apres);
  };
  const lire = "fetch(`${BASE}${adresse}/${encodeURIComponent(id)}/bon`, { method: 'GET', credentials: 'same-origin' })";
  const telecharger = `  async function telecharger(adresse: string, id: string): Promise<void> {
    try {
      const reponse = await ${renouvelee ? `avecSession(() => ${lire})` : lire};
      ${renouvelee ? '' : "if (reponse.status === 401) throw new Error('Connectez-vous pour continuer.');\n      "}if (!reponse.ok) {
        const corps = (await reponse.json().catch(() => null)) as { erreur?: unknown } | null;
        throw new Error(typeof corps?.erreur === 'string' && corps.erreur !== '' ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : PAS_DE_REPONSE);
      }
      const nom = /filename="([^"]+)"/.exec(reponse.headers.get('Content-Disposition') ?? '')?.[1] ?? 'document.pdf';
      const adresseFichier = URL.createObjectURL(await reponse.blob());
      const lien = document.createElement('a');
      lien.href = adresseFichier;
      lien.download = nom;
      document.body.append(lien);
      lien.click();
      lien.remove();
      // Le navigateur a pris le fichier : le lien temporaire ne sert plus.
      setTimeout(() => URL.revokeObjectURL(adresseFichier), 10000);
    } catch (erreur) {
      derniereRaison = raisonDe(erreur);
      ${renouvelee ? 'if (erreur instanceof SessionFinie && erreur.dejaDite) return;\n      ' : ''}afficherMessage(derniereRaison === PAS_DE_REPONSE ? "Le serveur n'a pas répondu. Réessayez dans un instant." : derniereRaison, 'erreur');
    }
  }

`;
  let texte = remplacer(modele, '  // Avec une valeur actuelle, la réponse a son type', `${telecharger}  // Avec une valeur actuelle, la réponse a son type`);
  texte = remplacer(texte, '    lireUn: (adresse: string', "    // « telecharger bon de … » : le fichier d'une fiche, sans quitter la page.\n    telecharger,\n    lireUn: (adresse: string");
  return remplacer(texte, 'interface Serveur {\n', 'interface Serveur {\n  telecharger(adresse: string, id: string): Promise<void>;\n');
}

/**
 * `useServeur()` compte ses échecs quand une page en a besoin : la
 * soumission d'un formulaire s'arrête après une requête refusée, et ne vide
 * ses champs qu'après un envoi réussi. Sans formulaire, le fichier reste
 * celui d'avant.
 */
export function avecEchecs(modele: string, codes: string[]): string {
  if (!codes.some((c) => c.includes('serveur.echecs()'))) return modele;
  const remplacer = (texte: string, avant: string, apres: string) => {
    if (!texte.includes(avant)) throw new Error(`modèle du serveur inattendu : ${avant}`);
    return texte.replace(avant, apres);
  };
  let texte = `import { useRef } from 'react';\n${modele}`;
  texte = remplacer(
    texte,
    '  const { afficherMessage } = useMessages();\n',
    '  const messages = useMessages();\n  // Le nombre de requêtes qui ont échoué depuis l\'ouverture de la page.\n  const echecs = useRef(0);\n' +
      '  // Pendant « essayer », le message automatique se tait : c\'est « si erreur » qui parle.\n  const silence = useRef(0);\n' +
      '  const afficherMessage = (...valeurs: Parameters<typeof messages.afficherMessage>) => {\n    if (silence.current === 0) messages.afficherMessage(...valeurs);\n  };\n',
  );
  // Chaque appel compte ses échecs : celui du serveur du fichier, et celui d'une source.
  const dansLeHook = texte.indexOf('export function useServeur()');
  texte =
    texte.slice(0, dansLeHook) +
    texte.slice(dansLeHook).replace(/^ {4}\} catch(?: \(\w+\))? \{\n/gm, (catche) => `${catche}      echecs.current += 1;\n`);
  if (!texte.includes('echecs.current += 1')) throw new Error('modèle du serveur inattendu : catch');
  texte = remplacer(texte, '    lire: (adresse: string', '    echecs: () => echecs.current,\n    taire: (oui: boolean) => {\n      silence.current += oui ? 1 : -1;\n    },\n    lire: (adresse: string');
  texte = remplacer(texte, 'interface Serveur {\n', 'interface Serveur {\n  echecs(): number;\n  taire(oui: boolean): void;\n');
  return texte;
}

/**
 * Les vérifications propres à la cible web : ce que le web ne sait pas
 * faire sans inventer de sécurité (« memorisee en secret »).
 */
export function verifierPourLeWeb(application: Application): Diagnostic[] {
  const etats: Etat[] = [...application.partages, ...application.ecrans.flatMap((e) => e.etat)];
  const diagnostics: Diagnostic[] = etats
    .filter((e) => e.secret)
    .map((e) => ({
      gravite: 'erreur' as const,
      message:
        "« memorisee en secret » n'existe pas sur le web : le navigateur n'a pas de coffre sûr pour garder un secret. Laissez-le au serveur (la connexion des comptes garde déjà sa session), ou compilez pour une application (Apple, Android, Windows, bureau), qui a un coffre.",
      ligne: e.ligne,
    }));
  // « en parallele » dans le navigateur : le code s'exécute en séquentiel, avec un avertissement.
  const lignesParallele = new Set<number>();
  const chercherParallele = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object') return;
    if (Array.isArray(noeud)) {
      for (const item of noeud) chercherParallele(item);
      return;
    }
    const obj = noeud as Record<string, unknown>;
    if (obj.type === 'listeAvecFonction' && obj.parallele === true) {
      lignesParallele.add(typeof obj.ligne === 'number' ? obj.ligne : 1);
    }
    for (const v of Object.values(obj)) {
      if (v && typeof v === 'object') chercherParallele(v);
    }
  };
  chercherParallele([application.partages, application.fonctions, application.ecrans, application.programme]);
  for (const ligne of [...lignesParallele].sort((x, y) => x - y)) {
    diagnostics.push({
      gravite: 'avertissement',
      ligne,
      message: "« en parallele » : dans le navigateur, le calcul s'exécute en séquentiel (le calcul sur plusieurs cœurs est utilisé dans un programme, en C, sur iPhone/Mac, Android et Windows).",
    });
  }
  return diagnostics;
}

export function partageTsx(partages: Etat[], cle: string, application?: Application, renouveler = false): string {
  const contexte = { types: new Map(partages.map((p) => [p.nom, p.type])), champs: new Map<string, string>() };
  const champsType = partages
    .map((p) => `  ${camel(p.nom)}: ${typeTS(p.type)};\n  ${setter(p.nom)}: (valeur: ${typeTS(p.type)}) => void;`)
    .join('\n');
  const etats = partages
    .map((p) => {
      const annotation = `<${typeTS(p.type)}>`;
      const initiale = expression(p.initiale, contexte);
      const crochet = p.secret ? 'useMemoriseSecret' : 'useMemorise';
      if (p.locale && application) return `  const [${camel(p.nom)}, ${setter(p.nom)}] = useDonneeLocale<${typeTS(p.type)}>(${reglagesLocale(application, camel(p.nom), p.locale, cle)}, ${initiale}${p.locale.synchronisee !== undefined ? ', compteDe(utilisateur)' : ''});`;
      return p.memorisee
        ? `  const [${camel(p.nom)}, ${setter(p.nom)}] = ${crochet}${annotation}(${chaine(`${cle}:partage:${p.nom}`)}, ${initiale});`
        : `  const [${camel(p.nom)}, ${setter(p.nom)}] = useState${annotation}(${initiale});`;
    })
    .join('\n');
  const valeurs = partages.flatMap((p) => [camel(p.nom), setter(p.nom)]).join(', ');
  const crochets = [
    ...(partages.some((p) => p.memorisee && !p.secret) ? ['useMemorise'] : []),
    ...(partages.some((p) => p.memorisee && p.secret) ? ['useMemoriseSecret'] : []),
  ];
  const etat = partages.some((p) => !p.memorisee);
  const locales = partages.some((p) => p.locale);
  const synchro = partages.some((p) => p.locale?.synchronisee !== undefined);
  return `import { createContext, useContext${locales ? ', useEffect, useRef' : ''}${etat ? ', useState' : ''}, type ReactNode } from 'react';
${locales ? `import { creerDonneeLocale } from './donnees-locales.js';\nimport { useMessages } from './messages';\n` : ''}${synchro ? `import { useUtilisateur } from './session';\n${renouveler ? "import { avecSession, SessionFinie } from './renouveler';\n" : ''}` : ''}${crochets.length ? `import { ${crochets.join(', ')} } from './memoire';\n` : ''}
/** Les variables partagées entre les pages (« variable … avec partagee »). */
interface Partages {
${champsType}
}

const Contexte = createContext<Partages | null>(null);
${locales ? localeTsx(synchro, renouveler) : ''}
export function Partage({ children }: { children: ReactNode }) {
${synchro ? '  const utilisateur = useUtilisateur();\n' : ''}${etats}

  return <Contexte.Provider value={{ ${valeurs} }}>{children}</Contexte.Provider>;
}

export function usePartage(): Partages {
  const partages = useContext(Contexte);
  if (!partages) throw new Error("usePartage doit être utilisé à l'intérieur de <Partage>.");
  return partages;
}
`;
}

/** Une donnée locale dans React : la liste vit dans un état, la base la suit. */
function localeTsx(synchro: boolean, renouveler: boolean): string {
  return `
const BASE_LOCALE = import.meta.env.VITE_HUMALIS_SERVEUR ?? '';
${synchro ? `const compteDe = (u: { pret: boolean; personne: unknown }) => (u.pret ? (((u.personne as { id?: unknown } | null)?.id ?? null) as unknown) : undefined);
const jetonCsrf = () => document.cookie.match(/(?:^|; )astratra_csrf=([^;]*)/)?.[1];
async function appelLocal(chemin: string, options: RequestInit) {
  const lancer = () => fetch(BASE_LOCALE + chemin, { ...options, cache: 'no-store', credentials: 'same-origin' });
  try {
    const reponse = await ${renouveler ? 'avecSession(lancer)' : 'lancer()'};
    return { ok: reponse.ok, statut: reponse.status, corps: reponse.ok ? await reponse.json() : null };
  } catch (erreur) {
    if (${renouveler ? 'erreur instanceof SessionFinie' : 'false'}) return { ok: false, statut: 401, corps: null };
    throw erreur;
  }
}
const reseauLocal = {
  lire: (chemin: string) => appelLocal(chemin, { method: 'GET' }),
  envoyer: (chemin: string, corps: unknown) => {
    const entetes = new Headers({ 'Content-Type': 'application/json' });
    const jeton = jetonCsrf();
    if (jeton) entetes.set('x-csrf-token', decodeURIComponent(jeton));
    return appelLocal(chemin, { method: 'POST', headers: entetes, body: JSON.stringify(corps) });
  },
};
` : ''}
function useDonneeLocale<T>(reglages: unknown, initiale: T, compte?: unknown): [T, (valeur: T) => void] {
  const { afficherMessage } = useMessages();
  const [valeur, setValeur] = useState<T>(initiale);
  const actuelle = useRef(valeur);
  actuelle.current = valeur;
  const locale = useRef<ReturnType<typeof creerDonneeLocale> | null>(null);
  locale.current ??= creerDonneeLocale(reglages, {
    lire: () => actuelle.current,
    ecrire: (liste: T) => { actuelle.current = liste; setValeur(liste); },
    dire: afficherMessage,
    ${synchro ? 'transport: reseauLocal,' : ''}
  });
  useEffect(() => { locale.current!.demarrer(); }, []);
  useEffect(() => { locale.current!.observer(valeur); }, [valeur]);
  useEffect(() => { if (${synchro ? "compte !== undefined || (reglages as { route: unknown }).route === null" : 'true'}) locale.current!.changerCompte(compte ?? null); }, [compte]);
  return [valeur, setValeur];
}
`;
}

export const MEMOIRE = `import { useCallback, useState } from 'react';

/**
 * Comme useState, mais la valeur est gardée dans le navigateur
 * (« avec memorisee ») et retrouvée au retour du visiteur. Si le stockage
 * est absent (navigation privée, prérendu), la valeur de départ sert.
 */
export function useMemorise<T>(cle: string, initiale: T): [T, (valeur: T) => void] {
  const [valeur, setValeur] = useState<T>(() => {
    try {
      const gardee = localStorage.getItem(cle);
      return gardee === null ? initiale : (JSON.parse(gardee) as T);
    } catch {
      return initiale;
    }
  });

  // Écrite tout de suite, pas après l'affichage : un « rediriger » juste après quitte la page avant React.
  const changer = useCallback(
    (nouvelle: T) => {
      try {
        localStorage.setItem(cle, JSON.stringify(nouvelle));
      } catch {
        // Stockage plein ou interdit : la valeur reste en mémoire.
      }
      setValeur(nouvelle);
    },
    [cle],
  );

  return [valeur, changer];
}
`;

/**
 * Le renouvellement de session côté site : le jeton d'accès dure 15 minutes ; à son expiration, le
 * cookie HttpOnly de /auth/refresh en donne un autre, et la requête repart. Seul le serveur
 * décide : la page ne connaît ni le jeton ni les durées (3 jours sans venir, 30 jours au plus).
 */
const RENOUVELER = `import { createSessionClient, SessionExpiredError } from '@astratra/client';

const BASE = import.meta.env.VITE_HUMALIS_SERVEUR ?? '';
const EXPIREE = 'Votre session a expiré. Connectez-vous de nouveau.';
const DEMANDEE = 'Connectez-vous pour continuer.';
/** Note seulement qu'une session a été ouverte ici, pour dire « expirée » : jamais un droit. */
const TRACE = 'humalis.session';

export function tracer(ouverte: boolean): void {
  try {
    if (ouverte) localStorage.setItem(TRACE, '1');
    else localStorage.removeItem(TRACE);
  } catch {
    // Navigation privée : seul le message sera moins précis.
  }
}

function tracee(): boolean {
  try {
    return localStorage.getItem(TRACE) === '1';
  } catch {
    return false;
  }
}

/** La session est finie : le serveur a refusé de la renouveler. */
export class SessionFinie extends Error {
  constructor(
    message: string,
    /** Quelqu'un était connecté ici. */
    readonly expiree: boolean,
    /** Une autre requête du même instant l'a déjà dit. */
    readonly dejaDite: boolean,
  ) {
    super(message);
  }
}

type Lancer = () => Promise<Response>;

const client = createSessionClient({
  // Le transport du pack doit lever une erreur avec son statut.
  request: async (_chemin: string, lancer?: unknown) => {
    const reponse = await (lancer as Lancer)();
    if (reponse.status === 401) throw Object.assign(new Error('401'), { status: 401 });
    return reponse;
  },
  // Vol unique, assuré par le pack : plusieurs requêtes refusées, un seul renouvellement.
  refresh: async () => {
    const reponse = await fetch(BASE + '/auth/refresh', { method: 'POST', credentials: 'same-origin' });
    if (!reponse.ok) throw Object.assign(new Error("Le serveur n'a pas répondu."), { status: reponse.status });
  },
});

const ecoutes = new Set<() => void>();
let derniereFin = 0;

/** La session de la page écoute ici, pour renvoyer vers la connexion. */
export function surFinDeSession(rappel: () => void): () => void {
  ecoutes.add(rappel);
  return () => {
    ecoutes.delete(rappel);
  };
}

function finDeSession(): SessionFinie {
  const dejaDite = Date.now() - derniereFin < 3000;
  const expiree = tracee();
  if (expiree) {
    tracer(false);
    derniereFin = Date.now();
  }
  for (const rappel of ecoutes) rappel();
  return new SessionFinie(expiree || dejaDite ? EXPIREE : DEMANDEE, expiree, dejaDite);
}

/**
 * Lance un appel ; sur un 401, renouvelle la session et le relance une fois. Une coupure du
 * réseau ne ferme pas la session : l'erreur remonte, et le prochain appel réessaiera.
 */
export async function avecSession(lancer: Lancer): Promise<Response> {
  try {
    return (await client.call('', lancer)) as Response;
  } catch (erreur) {
    if (erreur instanceof SessionExpiredError || (erreur as { status?: unknown }).status === 401) throw finDeSession();
    throw erreur;
  }
}
`;

/** `serveur.ts` avec le renouvellement : le 401 ne remonte que si le serveur refuse de renouveler. */
function serveurRenouvele(modele: string): string {
  const remplacer = (texte: string, avant: string, apres: string) => {
    if (!texte.includes(avant)) throw new Error(`modèle du serveur inattendu : ${avant}`);
    return texte.replace(avant, apres);
  };
  let texte = remplacer(modele, "import { useMessages } from './messages';\n", "import { useMessages } from './messages';\nimport { avecSession, SessionFinie } from './renouveler';\n");
  texte = remplacer(
    texte,
    'const reponse = lecture ? await lireEnCommun(adresse, BASE + adresse, envoi) : await envoyer(BASE + adresse, envoi);',
    'const reponse = await avecSession(() => (lecture ? lireEnCommun(adresse, BASE + adresse, envoi) : envoyer(BASE + adresse, envoi)));',
  );
  texte = remplacer(texte, "      // Personne n'est connecté : ce n'est pas une panne du serveur.\n      if (reponse.status === 401) throw new Error('Connectez-vous pour continuer.');\n", '');
  return remplacer(
    texte,
    '      afficherMessage(derniereRaison === PAS_DE_REPONSE ?',
    '      if (erreur instanceof SessionFinie && erreur.dejaDite) return actuelle;\n      afficherMessage(derniereRaison === PAS_DE_REPONSE ?',
  );
}

/** `session.tsx` avec le renouvellement : /auth/me, le mot de passe et la déconnexion passent par lui. */
/** Les clés d'accès et le code à six chiffres, dans la session : seulement si le serveur les ouvre. */
function sessionSecurisee(modele: string, securite: boolean): string {
  return modele
    .replace('ETAPE_CODE_REACT', securite ? "const etape = await reponse.clone().json().catch(() => null) as { data?: { etape?: string; jeton?: string } } | null;\n    if (etape?.data?.etape === 'code') return securite.demanderCode(etape.data.jeton!);\n    " : '')
    .replace('    SECURITE_REACT_METHODES\n', securite ? '    seConnecterParCle: securite.seConnecterParCle,\n    ajouterCle: securite.ajouterCle,\n    activerDoubleAuthentification: securite.activer,\n' : '')
    .replace('  SECURITE_REACT_CREATION\n', securite ? "  const securite = useRef(creerCompteSecurise({ base: BASE, credentials: 'same-origin', entetes, relire: () => relire(), dire: afficherMessage })).current;\n" : '')
    .replace('SECURITE_REACT_IMPORT', securite ? "import { creerCompteSecurise } from './compte-securise.js';\n" : '')
    .replace(/  \/\*\* « se connecter par cle d'acces »[^\n]*\n  seConnecterParCle[^\n]*\n  ajouterCle[^\n]*\n  activerDoubleAuthentification[^\n]*\n/, securite ? '$&' : '');
}

function sessionRenouvelee(modele: string): string {
  const remplacer = (texte: string, avant: string, apres: string) => {
    if (!texte.includes(avant)) throw new Error(`modèle de la session inattendu : ${avant}`);
    return texte.replace(avant, apres);
  };
  let texte = remplacer(modele, "import { useMessages } from './messages';\n", "import { useMessages } from './messages';\nimport { avecSession, SessionFinie, surFinDeSession, tracer } from './renouveler';\n");
  texte = remplacer(
    texte,
    `      const reponse = await fetch(BASE + '/auth/me', { credentials: 'same-origin' });
      const corps = reponse.ok ? ((await reponse.json()) as { data?: Personne | null }) : null;
      derniere.current = corps?.data?.id !== undefined ? corps.data : null;
    } catch {
      derniere.current = null;
    }
    setPersonne(derniere.current);
    setPret(true);
  }, []);`,
    `      const reponse = await avecSession(() => fetch(BASE + '/auth/me', { credentials: 'same-origin' }));
      const corps = reponse.ok ? ((await reponse.json()) as { data?: Personne | null }) : null;
      derniere.current = corps?.data?.id !== undefined ? corps.data : null;
    } catch (erreur) {
      derniere.current = null;
      // Revenir sur le site après l'expiration : le message clair, puis la garde renvoie vers la connexion.
      if (erreur instanceof SessionFinie && erreur.expiree && !erreur.dejaDite) afficherMessage(erreur.message, 'avertissement');
    }
    if (derniere.current) tracer(true);
    setPersonne(derniere.current);
    setPret(true);
  }, [afficherMessage]);

  // Une requête refusée en plein travail : la page voit aussitôt que plus personne n'est connecté.
  useEffect(
    () =>
      surFinDeSession(() => {
        derniere.current = null;
        setPersonne(null);
        setPret(true);
      }),
    [],
  );`,
  );
  texte = remplacer(
    texte,
    `      reponse = await fetch(BASE + '/auth/mot-de-passe', {
        method: 'POST',
        headers: entetes(),
        credentials: 'same-origin',
        body: JSON.stringify({ actuel, nouveau }),
      });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }`,
    `      reponse = await avecSession(() =>
        fetch(BASE + '/auth/mot-de-passe', {
          method: 'POST',
          headers: entetes(),
          credentials: 'same-origin',
          body: JSON.stringify({ actuel, nouveau }),
        }),
      );
    } catch (erreur) {
      return refuser(erreur instanceof SessionFinie ? erreur.message : "Le serveur n'a pas répondu. Réessayez dans un instant.");
    }`,
  );
  return remplacer(
    texte,
    `    try {
      await fetch(BASE + '/auth/logout', { method: 'POST', headers: entetes(), credentials: 'same-origin' });
    } catch {
      afficherMessage("Le serveur n'a pas répondu. Réessayez dans un instant.", 'erreur');
    }`,
    `    // Une sortie voulue n'est pas une session expirée.
    tracer(false);
    try {
      // Après 15 minutes, le jeton d'accès est mort : on le renouvelle pour fermer aussi le renouvellement.
      await avecSession(() => fetch(BASE + '/auth/logout', { method: 'POST', headers: entetes(), credentials: 'same-origin' }));
    } catch (erreur) {
      if (!(erreur instanceof SessionFinie)) afficherMessage("Le serveur n'a pas répondu. Réessayez dans un instant.", 'erreur');
    }`,
  );
}

/** La session (décision L5) : src/humalis/session.tsx, placé autour des pages. */
const SESSION = `SECURITE_REACT_IMPORTimport { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useMessages } from './messages';

/** L'adresse du serveur : la même origine par défaut, ou VITE_HUMALIS_SERVEUR. */
const BASE = import.meta.env.VITE_HUMALIS_SERVEUR ?? '';

/** Ce que /auth/me dit de la personne connectée. */
interface Personne {
  id: string;
  email: string;
  role?: string;
}

interface Utilisateur {
  personne: Personne | null;
  /** Vrai dès que /auth/me a répondu : avant, la page ne sait pas encore qui est là. */
  pret: boolean;
  /** « si utilisateur est connecte ». */
  connecte: boolean;
  /** « si utilisateur est admin » : le rôle que vérifie le serveur (authorizeAdmin). */
  admin: boolean;
  /** Vrai si la connexion a réussi ; sinon un message d'erreur s'affiche (dans « essayer », l'erreur est levée : « si erreur » la reçoit). */
  seConnecter(email: string, motDePasse: string, dansUnEssai?: boolean): Promise<boolean>;
  /** « se connecter par cle d'acces », « ajouter cle d'acces », « activer double authentification ». */
  seConnecterParCle(dansUnEssai?: boolean): Promise<boolean>;
  ajouterCle(dansUnEssai?: boolean): Promise<boolean>;
  activerDoubleAuthentification(dansUnEssai?: boolean): Promise<boolean>;
  /** « se connecter avec google » : la fenêtre de Google, puis la session d'un compte déjà connu du serveur. */
  seConnecterAvecGoogle(dansUnEssai?: boolean): Promise<boolean>;
  /** « se connecter avec apple » : la fenêtre d'Apple, puis la session d'un compte déjà connu du serveur. */
  seConnecterAvecApple(dansUnEssai?: boolean): Promise<boolean>;
  /** « changer le mot de passe avec … et … » : celui du compte connecté ; vrai si le serveur l'a accepté. */
  changerMotDePasse(actuel: string, nouveau: string, dansUnEssai?: boolean): Promise<boolean>;
  /** « inviter … » : un lien par e-mail ; vrai si le serveur l'a pris en charge. */
  inviter(email: string, role: string, dansUnEssai?: boolean, groupes?: Record<string, string>, champs?: Record<string, unknown>): Promise<boolean>;
  /** « changer compte de c avec … ». */
  changerCompte(id: string, champs: Record<string, unknown>, dansUnEssai?: boolean): Promise<boolean>;
  /** « payer … pour c » : part vers la page de paiement. */
  payer(adresse: string, id: string, dansUnEssai?: boolean): Promise<boolean>;
  /** « demander a ia … » : la réponse arrive au fil de l'eau. */
  demanderIa(question: string, surTexte: (texte: string) => void, dansUnEssai?: boolean): Promise<boolean>;
  /** « activer notifications » : cet appareil reçoit celles du compte. */
  activerNotifications(dansUnEssai?: boolean): Promise<boolean>;
  /** « changer role de c en … » : compte tout de suite. */
  changerRole(id: string, role: string, dansUnEssai?: boolean): Promise<boolean>;
  /** « demander un lien de mot de passe pour … » : la réponse ne dit jamais si le compte existe. */
  demanderLienMotDePasse(email: string, dansUnEssai?: boolean): Promise<boolean>;
  /** « choisir le mot de passe avec … » : le jeton vient de l'adresse du lien reçu. */
  choisirMotDePasse(nouveau: string, dansUnEssai?: boolean): Promise<boolean>;
  seDeconnecter(): Promise<void>;
  /** « supprimer mon compte [avec …] » : réussie, la session se ferme comme avec « se deconnecter ». */
  supprimerMonCompte(motDePasse?: string, dansUnEssai?: boolean): Promise<boolean>;
  /** « creer mon compte avec … et … » : un lien de confirmation part par e-mail. */
  creerMonCompte(email: string, motDePasse: string, champs?: Record<string, unknown>, dansUnEssai?: boolean): Promise<boolean>;
  /** « confirmer mon adresse » : le jeton vient de l'adresse du lien reçu. */
  confirmerMonAdresse(dansUnEssai?: boolean): Promise<boolean>;
  /** Demande /auth/me une seule fois, à la première page qui lit la session. */
  demander(): void;
}

const Contexte = createContext<Utilisateur | null>(null);

/** Le jeton CSRF que pose @astratra/security (cookie astratra_csrf), pour les envois. */
function entetes(): Headers {
  const entetes = new Headers({ 'Content-Type': 'application/json' });
  const jeton = document.cookie.match(/(?:^|; )astratra_csrf=([^;]*)/)?.[1];
  if (jeton) entetes.set('x-csrf-token', decodeURIComponent(jeton));
  return entetes;
}

/**
 * La session : qui est connecté, lu sur /auth/me du serveur. La session
 * elle-même est le cookie HttpOnly posé par le pack, que le JavaScript ne
 * peut pas lire : la page ne garde ni jeton ni mot de passe.
 */
export function Session({ children }: { children: ReactNode }) {
  const { afficherMessage } = useMessages();
  const [personne, setPersonne] = useState<Personne | null>(null);
  const identifiant = (personne as { id?: unknown } | null)?.id;
  const [pret, setPret] = useState(false);
  // La dernière réponse de /auth/me : un événement en cours (juste après
  // « se connecter ») la lit, sans attendre le prochain affichage.
  const derniere = useRef<Personne | null>(null);
  const demandee = useRef(false);

  // L'état « connecté » vient toujours du serveur, jamais d'un stockage de la page.
  const relire = useCallback(async () => {
    try {
      const reponse = await fetch(BASE + '/auth/me', { credentials: 'same-origin' });
      const corps = reponse.ok ? ((await reponse.json()) as { data?: Personne | null }) : null;
      derniere.current = corps?.data?.id !== undefined ? corps.data : null;
    } catch {
      derniere.current = null;
    }
    setPersonne(derniere.current);
    setPret(true);
  }, []);

  const demander = useCallback(() => {
    if (demandee.current) return;
    demandee.current = true;
    void relire();
  }, [relire]);

  SECURITE_REACT_CREATION
  async function seConnecter(email: string, motDePasse: string, dansUnEssai = false): Promise<boolean> {
    const refuser = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    let reponse: Response;
    try {
      reponse = await fetch(BASE + '/auth/login', {
        method: 'POST',
        headers: entetes(),
        credentials: 'same-origin',
        body: JSON.stringify({ email, password: motDePasse }),
      });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (reponse.status === 429) {
      return refuser('Trop de tentatives de connexion. Réessayez dans quelques minutes.');
    }
    if (!reponse.ok) {
      // Jamais lequel des deux est faux : on ne dit pas si un compte existe.
      return refuser('Email ou mot de passe incorrect.');
    }
    ETAPE_CODE_REACT// La réponse contient aussi un jeton : il n'est pas gardé, le cookie du pack suffit.
    await relire();
    return true;
  }

  /**
   * « se connecter avec google » : une fenêtre s'ouvre chez Google ; la page /auth-google.html du site
   * rend le jeton d'identité (par un canal du même site), et le serveur ouvre la session si le compte
   * est déjà connu. Le jeton ne passe jamais dans l'adresse du site, ni dans un stockage.
   */
  async function seConnecterAvecGoogle(dansUnEssai = false): Promise<boolean> {
    const refuser = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    let clientId: string | null = null;
    try {
      const reponse = await fetch(BASE + '/auth/google', { credentials: 'same-origin' });
      clientId = reponse.ok ? ((await reponse.json()) as { clientId?: string | null }).clientId ?? null : null;
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (!clientId) return refuser("La connexion avec Google n'est pas encore réglée sur le serveur.");
    const nonce = crypto.randomUUID();
    const etat = crypto.randomUUID();
    const parametres = new URLSearchParams({
      client_id: clientId,
      redirect_uri: window.location.origin + '/auth-google.html',
      response_type: 'id_token',
      scope: 'openid email',
      nonce,
      state: etat,
      prompt: 'select_account',
    });
    const canal = new BroadcastChannel('humalis-google');
    const fenetre = window.open('https://accounts.google.com/o/oauth2/v2/auth?' + parametres, 'humalis-google', 'width=480,height=640');
    if (!fenetre) {
      canal.close();
      return refuser('La fenêtre de Google a été bloquée : autorisez les fenêtres pour ce site, puis réessayez.');
    }
    // La page de retour répond sur le canal ; sans réponse en trois minutes, c'est annulé.
    const jeton = await new Promise<string | null>((resoudre) => {
      const fin = setTimeout(() => resoudre(null), 180000);
      canal.onmessage = (evenement: MessageEvent<{ idToken?: string | null; etat?: string | null }>) => {
        if (evenement.data?.etat !== etat) return;
        clearTimeout(fin);
        resoudre(evenement.data.idToken ?? null);
      };
    });
    canal.close();
    if (!jeton) return refuser('La connexion avec Google a été annulée.');
    let reponse: Response;
    try {
      reponse = await fetch(BASE + '/auth/google', {
        method: 'POST',
        headers: entetes(),
        credentials: 'same-origin',
        body: JSON.stringify({ idToken: jeton, nonce }),
      });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (!reponse.ok) {
      const corps = (await reponse.json().catch(() => null)) as { erreur?: string } | null;
      const raison = corps?.erreur ?? 'la connexion avec Google a été refusée';
      return refuser(raison.charAt(0).toUpperCase() + raison.slice(1) + '.');
    }
    await relire();
    return true;
  }

  /** « se connecter avec apple » : la fenêtre d'Apple s'ouvre, et le serveur ouvre la session si le compte est déjà connu. */
  async function seConnecterAvecApple(dansUnEssai = false): Promise<boolean> {
    const refuser = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    let clientId: string | null = null;
    try {
      const lu = await fetch(BASE + '/auth/apple', { credentials: 'same-origin' });
      clientId = lu.ok ? ((await lu.json()) as { clientId?: string | null }).clientId ?? null : null;
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (!clientId) return refuser("La connexion avec Apple n'est pas encore réglée sur le serveur.");
    type AppleJs = { auth: { init(o: object): void; signIn(): Promise<{ authorization?: { id_token?: string; state?: string } }> } };
    const fenetre = window as unknown as { AppleID?: AppleJs };
    if (!fenetre.AppleID) {
      const charge = await new Promise<boolean>((resoudre) => {
        const script = document.createElement('script');
        script.src = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/fr_FR/appleid.auth.js';
        script.onload = () => resoudre(true);
        script.onerror = () => resoudre(false);
        document.head.appendChild(script);
      });
      if (!charge || !fenetre.AppleID) return refuser("La fenêtre d'Apple n'a pas pu s'ouvrir. Réessayez dans un instant.");
    }
    const nonce = crypto.randomUUID();
    const etat = crypto.randomUUID();
    let jeton: string | null = null;
    try {
      fenetre.AppleID!.auth.init({ clientId, scope: 'email', redirectURI: window.location.origin + '/', state: etat, nonce, usePopup: true });
      const resultat = await fenetre.AppleID!.auth.signIn();
      if (resultat.authorization?.state === etat) jeton = resultat.authorization.id_token ?? null;
    } catch {
      jeton = null;
    }
    if (!jeton) return refuser('La connexion avec Apple a été annulée.');
    let reponse: Response;
    try {
      reponse = await fetch(BASE + '/auth/apple', { method: 'POST', headers: entetes(), credentials: 'same-origin', body: JSON.stringify({ idToken: jeton, nonce }) });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (!reponse.ok) {
      const corps = (await reponse.json().catch(() => null)) as { erreur?: string } | null;
      const raison = corps?.erreur ?? 'la connexion avec Apple a été refusée';
      return refuser(raison.charAt(0).toUpperCase() + raison.slice(1) + '.');
    }
    await relire();
    return true;
  }

  /**
   * « changer le mot de passe » : le serveur vérifie le mot de passe actuel, refuse un nouveau trop faible,
   * puis garde son empreinte. La session reste ouverte.
   */
  /** Un envoi aux routes des comptes ; un refus devient une phrase en français (ou « si erreur » la reçoit). */
  async function envoyerAuCompte(chemin: string, donnees: object, dansUnEssai: boolean, sansRaison: string): Promise<boolean> {
    const refuser = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    let reponse: Response;
    try {
      reponse = await fetch(BASE + chemin, { method: 'POST', headers: entetes(), credentials: 'same-origin', body: JSON.stringify(donnees) });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (reponse.status === 429) return refuser('Trop de tentatives. Réessayez dans quelques minutes.');
    if (reponse.status === 401) return refuser('Connectez-vous pour continuer.');
    if (!reponse.ok) {
      // Les messages du pack sont en anglais : seule une raison de Humalis (« erreur ») est montrée telle quelle.
      const corps = (await reponse.json().catch(() => null)) as { erreur?: string } | null;
      const raison = corps?.erreur;
      return refuser(raison ? raison.charAt(0).toUpperCase() + raison.slice(1) + '.' : sansRaison);
    }
    return true;
  }

  async function inviter(email: string, role: string, dansUnEssai = false, groupes?: Record<string, string>, champs?: Record<string, unknown>): Promise<boolean> {
    return envoyerAuCompte('/auth/invitations', { email, role, groupes, champs }, dansUnEssai, "L'invitation n'est pas partie.");
  }

  async function changerCompte(id: string, champs: Record<string, unknown>, dansUnEssai = false): Promise<boolean> {
    return envoyerAuCompte(\`/auth/comptes/\${encodeURIComponent(id)}/champs\`, champs, dansUnEssai, "Ce compte n'a pas changé.");
  }

  async function payer(adresse: string, id: string, dansUnEssai = false): Promise<boolean> {
    const dire = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    let reponse: Response;
    try {
      reponse = await fetch(BASE + adresse + '/' + encodeURIComponent(id), { method: 'POST', headers: entetes(), credentials: 'same-origin', body: JSON.stringify({ retour: window.location.pathname }) });
    } catch {
      return dire("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    const corps = (await reponse.json().catch(() => null)) as { url?: string; erreur?: string } | null;
    if (!reponse.ok || !corps?.url) return dire(corps?.erreur ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : "Le paiement n'a pas pu commencer.");
    window.location.assign(corps.url);
    return true;
  }

  async function demanderIa(question: string, surTexte: (texte: string) => void, dansUnEssai = false): Promise<boolean> {
    const dire = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    let reponse: Response;
    try {
      reponse = await fetch(BASE + '/auth/ia', { method: 'POST', headers: entetes(), credentials: 'same-origin', body: JSON.stringify({ question }) });
    } catch {
      return dire("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (!reponse.ok || !reponse.body) {
      const corps = (await reponse.json().catch(() => null)) as { erreur?: string } | null;
      return dire(corps?.erreur ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : "L'IA n'a pas répondu.");
    }
    let texte = '';
    let reste = '';
    const decodeur = new TextDecoder();
    const lecteur = reponse.body.getReader();
    for (;;) {
      const { value, done } = await lecteur.read();
      if (done) return true;
      reste += decodeur.decode(value, { stream: true });
      const blocs = reste.split('\\n\\n');
      reste = blocs.pop() ?? '';
      for (const bloc of blocs) {
        const message = JSON.parse(bloc.replace(/^data: /, '')) as { t?: string; erreur?: string };
        if (message.erreur) return dire(message.erreur);
        texte += message.t ?? '';
        surTexte(texte);
      }
    }
  }

  // Le service worker actif : register() rend la main dès que l'installation commence, et s'abonner avant est refusé
  // (« no active Service Worker » dans Chromium au premier clic).
  async function travailleurActif(enregistrement: ServiceWorkerRegistration): Promise<ServiceWorkerRegistration> {
    const enCours = enregistrement.active ? null : enregistrement.installing ?? enregistrement.waiting;
    if (enCours) await new Promise<void>((fini) => {
      const voir = () => {
        if (enCours.state === 'activated' || enCours.state === 'redundant') {
          enCours.removeEventListener('statechange', voir);
          fini();
        }
      };
      enCours.addEventListener('statechange', voir);
      voir();
    });
    return enregistrement;
  }

  async function activerNotifications(dansUnEssai = false): Promise<boolean> {
    const dire = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return dire('Cet appareil ne reçoit pas les notifications.');
    if ((await Notification.requestPermission()) !== 'granted') return dire('Les notifications sont refusées sur cet appareil.');
    const { cle } = (await (await fetch(BASE + '/auth/appareils/cle')).json()) as { cle: string | null };
    if (!cle) return dire("Les notifications ne sont pas réglées sur ce serveur.");
    const brut = atob(cle.replace(/-/g, '+').replace(/_/g, '/'));
    const applicationServerKey = Uint8Array.from(brut, (c) => c.charCodeAt(0));
    let abonnement: PushSubscription;
    try {
      const travailleur = await travailleurActif(await navigator.serviceWorker.register('/humalis/notifications.js'));
      abonnement = await travailleur.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
    } catch {
      return dire("Cet appareil n'a pas pu s'abonner aux notifications.");
    }
    return envoyerAuCompte('/auth/appareils', { web: abonnement.toJSON() }, dansUnEssai, "Cet appareil n'a pas été inscrit.");
  }

  async function changerRole(id: string, role: string, dansUnEssai = false): Promise<boolean> {
    return envoyerAuCompte(\`/auth/comptes/\${encodeURIComponent(id)}/role\`, { role }, dansUnEssai, "Le rôle n'a pas changé.");
  }

  async function demanderLienMotDePasse(email: string, dansUnEssai = false): Promise<boolean> {
    return envoyerAuCompte('/auth/forgot-password', { email }, dansUnEssai, "Cette adresse e-mail n'est pas valable.");
  }

  async function choisirMotDePasse(nouveau: string, dansUnEssai = false): Promise<boolean> {
    // Le jeton est dans le fragment de l'adresse : le navigateur ne l'envoie à aucun serveur.
    const jeton = new URLSearchParams(window.location.hash.slice(1)).get('jeton') ?? '';
    const fait = await envoyerAuCompte('/auth/reset-password', { token: jeton, password: nouveau }, dansUnEssai, "Ce lien n'est plus valable. Demandez-en un nouveau.");
    // Le lien a servi : il ne reste pas dans l'adresse ni dans l'historique.
    if (fait) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return fait;
  }

  async function creerMonCompte(email: string, motDePasse: string, champs?: Record<string, unknown>, dansUnEssai = false): Promise<boolean> {
    // La réponse est la même que l'adresse ait déjà un compte ou non : le lien part par e-mail.
    return envoyerAuCompte('/auth/inscription', { email, motDePasse, champs }, dansUnEssai, "Le compte n'a pas été créé.");
  }

  async function confirmerMonAdresse(dansUnEssai = false): Promise<boolean> {
    // Le jeton est dans le fragment de l'adresse : le navigateur ne l'envoie à aucun serveur.
    const jeton = new URLSearchParams(window.location.hash.slice(1)).get('jeton') ?? '';
    const fait = await envoyerAuCompte('/auth/confirmation', { jeton }, dansUnEssai, "Ce lien de confirmation n'est plus valable : inscrivez-vous de nouveau.");
    // Le lien a servi : il ne reste pas dans l'adresse ni dans l'historique.
    if (fait) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return fait;
  }

  async function changerMotDePasse(actuel: string, nouveau: string, dansUnEssai = false): Promise<boolean> {
    const refuser = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    let reponse: Response;
    try {
      reponse = await fetch(BASE + '/auth/mot-de-passe', {
        method: 'POST',
        headers: entetes(),
        credentials: 'same-origin',
        body: JSON.stringify({ actuel, nouveau }),
      });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (reponse.status === 429) return refuser('Trop de tentatives. Réessayez dans quelques minutes.');
    if (!reponse.ok) {
      const corps = (await reponse.json().catch(() => null)) as { erreur?: string } | null;
      const raison = corps?.erreur ?? "le mot de passe n'a pas été changé";
      return refuser(raison.charAt(0).toUpperCase() + raison.slice(1) + '.');
    }
    return true;
  }

  async function supprimerMonCompte(motDePasse?: string, dansUnEssai = false): Promise<boolean> {
    const refuser = (texte: string): boolean => {
      if (dansUnEssai) throw new Error(texte);
      afficherMessage(texte, 'erreur');
      return false;
    };
    let reponse: Response;
    try {
      reponse = await fetch(BASE + '/auth/suppression-compte', {
        method: 'POST',
        headers: entetes(),
        credentials: 'same-origin',
        body: JSON.stringify(motDePasse === undefined ? {} : { motDePasse }),
      });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (reponse.status === 429) return refuser('Trop de tentatives. Réessayez dans quelques minutes.');
    if (!reponse.ok) {
      const corps = (await reponse.json().catch(() => null)) as { erreur?: string } | null;
      const raison = corps?.erreur ?? "le compte n'a pas été supprimé";
      return refuser(raison.charAt(0).toUpperCase() + raison.slice(1) + '.');
    }
    // Le compte n'existe plus : ses données locales quittent l'appareil, puis la session se ferme comme avec « se deconnecter ».
    window.dispatchEvent(new CustomEvent('humalis:compte-supprime', { detail: derniere.current?.id ?? null }));
    window.dispatchEvent(new CustomEvent('humalis:deconnexion'));
    await relire();
    return true;
  }

  async function seDeconnecter(): Promise<void> {
    window.dispatchEvent(new CustomEvent('humalis:deconnexion'));
    try {
      await fetch(BASE + '/auth/logout', { method: 'POST', headers: entetes(), credentials: 'same-origin' });
    } catch {
      afficherMessage("Le serveur n'a pas répondu. Réessayez dans un instant.", 'erreur');
    }
    await relire();
  }

  const valeur: Utilisateur = {
    personne,
    pret,
    get connecte() {
      return derniere.current !== null;
    },
    get admin() {
      return derniere.current?.role === 'admin';
    },
    seConnecter,
    SECURITE_REACT_METHODES
    seConnecterAvecGoogle,
    seConnecterAvecApple,
    changerMotDePasse,
    inviter,
    changerRole,
    changerCompte,
    activerNotifications,
    demanderIa,
    payer,
    demanderLienMotDePasse,
    choisirMotDePasse,
    seDeconnecter,
    supprimerMonCompte,
    creerMonCompte,
    confirmerMonAdresse,
    demander,
  };
  useEffect(() => {
    if (pret) window.dispatchEvent(new CustomEvent('humalis:session', { detail: identifiant ?? null }));
  }, [pret, identifiant]);
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useUtilisateur(): Utilisateur {
  const utilisateur = useContext(Contexte);
  if (!utilisateur) throw new Error("useUtilisateur doit être utilisé à l'intérieur de <Session>.");
  useEffect(() => {
    utilisateur.demander();
  }, [utilisateur.demander]);
  return utilisateur;
}
`;

/** humalis/outils.ts : le format français (décision F1) n'est écrit que si une page s'en sert. */
export function outils(codes: string[], langues = false, cle?: string): string {
  // Plusieurs langues : les mêmes fonctions, avec la langue en dernier paramètre.
  const format = codes.some((c) => /\b(formater(Nombre|Date|Argent)|accorder)\(/.test(c)) ? `\n${langues ? FORMAT_TS_LANGUES : FORMAT_TS}` : '';
  const groupes = codes.some((c) => /\bgrouper\(/.test(c)) ? `\n${GROUPER_TS}` : '';
  const taille = codes.some((c) => /\bformaterTaille\(/.test(c)) ? `\n${TAILLE_TS}` : '';
  const dates = codes.some((c) => /\b(dateDuJour|maintenant|decalerDate|joursEntre|formaterDepuis)\(/.test(c)) ? `\n${DATES_TS}` : '';
  const formes = codes.some((c) => /\b(formaterDateLongue|formaterEnLettres|avecMajuscule|initialesDe)\(/.test(c)) ? `\n${FORMES_TEXTE_TS}` : '';
  // « lien … vers site » sur le téléphone : la page du site ou l'adresse externe, décidée à l'affichage.
  const adresse = codes.some((c) => /\badresseDuLien\(/.test(c)) ? `\n/** « lien … vers site » : https, http, mailto et tel sortent de l'application ; un autre schéma n'a pas d'adresse ; le reste est une page. */\nexport ${adresseDuLienJs('adresseDuLien', (chemin) => `'/' + ${chemin}`, true)}` : '';
  // « image s.affiche » : un chemin local part de la racine du site, même sous « /fiche/frieren ».
  const image = codes.some((c) => /\bimageDuSite\(/.test(c)) ? `\n/** Le chemin d'une image lu dans une variable ou les données : une adresse reste telle quelle, un chemin local part de la racine du site. */\nexport ${imageDuSiteJs('imageDuSite', '/', true)}` : '';
  // « element 2 de notes », « liste de 3 fois 0 », « racine de x », « reste de a par b »…, écrits seulement s'ils servent.
  const nombres = codes.some((c) => /\b(elementHumalis|avecElementHumalis|listeHumalis|trierNombresHumalis|racineHumalis|resteHumalis|quotientHumalis)\(/.test(c)) ? `\n${NOMBRES_TS}` : '';
  // Le texte, le JSON et les dictionnaires (src/cibles/web/generaliste.ts).
  const generaliste = codes.some((c) => new RegExp(`\\b(${NOMS_GENERALISTE.join('|')})\\(`).test(c)) ? `\n${generalisteTs(cle)}` : '';
  const journal = codes.some((c) => /\bvaleurJournalHumalis\(/.test(c)) ? `\n${JOURNAL_REACT_TS}` : '';
  return `${OUTILS}${format}${groupes}${taille}${dates}${formes}${adresse}${image}${nombres}${generaliste}${journal}`;
}

/** Les listes lues par position et les calculs sur les nombres : ils disent l'erreur au lieu de rendre « undefined » ou « NaN ». */
// « T = any » : une liste de type inconnu (un paramètre de fonction jamais appelée, typé « any ») donne des éléments
// « any », comme elle, et non « unknown », que TypeScript strict refuse de comparer (« element i de l <= … »).
const NOMBRES_TS = `/** Pourquoi une position ne convient pas à une liste : elle est vide, ou va de 1 à sa taille. */
function positionRefusee(position: number, liste: unknown): string {
  const taille = Array.isArray(liste) ? liste.length : 0;
  if (!Number.isInteger(position)) return \`« element \${position} de … » : la position est un nombre entier.\`;
  return \`« element \${position} de … » : \${taille === 0 ? 'la liste est vide' : \`la liste a \${taille} élément\${taille > 1 ? 's' : ''}, de la position 1 à \${taille}\`}.\`;
}

/** « element 3 de nombres » : l'élément à cette position (la première est 1) ; hors de la liste, une erreur qui le dit. */
export function elementHumalis<T = any>(position: number, liste: T[]): T {
  const i = position - 1;
  if (typeof position === 'number' && (i | 0) === i && i >= 0 && liste != null && i < liste.length) return liste[i];
  throw new RangeError(positionRefusee(position, liste));
}

/** « changer element 3 de nombres par v » : une nouvelle liste, pour que la page voie le changement. */
export function avecElementHumalis<T = any>(liste: T[], position: number, valeur: T): T[] {
  if (!(Number.isInteger(position) && position >= 1 && position <= liste?.length)) throw new RangeError(positionRefusee(position, liste));
  const copie = liste.slice();
  copie[position - 1] = valeur;
  return copie;
}

/**
 * « trier » une liste de nombres : triée en natif par un tableau typé (Int32Array si ce sont des entiers, sinon
 * Float64Array), dix fois plus vite qu'avec un comparateur. Un élément qui n'est pas un nombre, NaN ou -0 : le tri
 * d'avant, (x, y) => x - y, pour garder exactement le même résultat.
 */
export function trierNombresHumalis<T = any>(liste: T[], decroissant = false): T[] {
  const copie = [...liste];
  const n = copie.length;
  let entiers = true;
  for (let i = 0; i < n; i++) {
    const x = copie[i] as unknown;
    if (typeof x !== 'number' || x !== x || (x === 0 && 1 / x < 0)) return copie.sort(decroissant ? (x, y) => (y as number) - (x as number) : (x, y) => (x as number) - (y as number));
    if (entiers && (x | 0) !== x) entiers = false;
  }
  const triee = entiers ? new Int32Array(copie as number[]).sort() : new Float64Array(copie as number[]).sort();
  if (decroissant) triee.reverse();
  for (let i = 0; i < n; i++) copie[i] = triee[i] as T;
  return copie;
}

/** « liste de 10 fois 0 » : n fois la même valeur. */
export function listeHumalis<T>(nombre: number, valeur: T): T[] {
  if (!Number.isInteger(nombre) || nombre < 0) throw new RangeError(\`« liste de \${nombre} fois … » : le nombre d'éléments est un entier, zéro ou plus.\`);
  const liste: T[] = [];
  for (let i = 0; i < nombre; i++) liste.push(valeur);
  return liste;
}

/** « racine de x » : un nombre négatif n'a pas de racine. */
export function racineHumalis(nombre: number): number {
  if (nombre < 0) throw new RangeError(\`« racine de \${nombre} » : un nombre négatif n'a pas de racine.\`);
  return Math.sqrt(nombre);
}

/** « reste de a par b » : le signe suit celui de a. */
export function resteHumalis(nombre: number, diviseur: number): number {
  if (diviseur === 0) throw new RangeError(\`« reste de \${nombre} par 0 » : on ne divise pas par zéro.\`);
  return nombre % diviseur;
}

/** « quotient de a par b » : la division entière, arrondie vers zéro. */
export function quotientHumalis(nombre: number, diviseur: number): number {
  if (diviseur === 0) throw new RangeError(\`« quotient de \${nombre} par 0 » : on ne divise pas par zéro.\`);
  return Math.trunc(nombre / diviseur);
}
`;

/** « grouper produits par categorie », écrit seulement si une page s'en sert. */
const GROUPER_TS = `/** Un groupe par valeur de la clé, dans l'ordre d'apparition : { nom, elements }. */
export function grouper<T, C>(liste: T[], cle: (element: T) => C): { nom: C; elements: T[] }[] {
  const groupes: { nom: C; elements: T[] }[] = [];
  for (const element of liste) {
    const nom = cle(element);
    const groupe = groupes.find((g) => g.nom === nom);
    if (groupe) groupe.elements.push(element);
    else groupes.push({ nom, elements: [element] });
  }
  return groupes;
}
`;

export const OUTILS = `/** Retire la première valeur égale (« retirer … de … ») ; la liste reste telle quelle si elle ne la contient pas. */
export function retirerPremier<T = any>(liste: T[], valeur: T | null | undefined): T[] {
  if (!Array.isArray(liste)) throw new TypeError('« retirer … de … » enlève une valeur d’une liste ; ce n’en est pas une.');
  const position = liste.indexOf(valeur as T);
  return position === -1 ? liste : [...liste.slice(0, position), ...liste.slice(position + 1)];
}
`;

/** Les styles des formulaires et de leurs champs (cases, choix, listes, textes longs). */
const STYLES_FORMULAIRES = `
.humalis-formulaire { margin: 1rem 0; }
.humalis-champ textarea, .humalis-champ select { font: inherit; padding: 0.5rem; border: 1px solid #8a8a90; border-radius: 0.375rem; }
.humalis-case { display: flex; align-items: center; gap: 0.5rem; margin: 0.75rem 0; }
.humalis-choix { border: none; padding: 0; margin: 0.75rem 0; }
.humalis-choix legend { padding: 0; margin-bottom: 0.25rem; }
.humalis-choix label { display: flex; align-items: center; gap: 0.5rem; }
.humalis-obligatoire { color: var(--humalis-rouge); }
`;

/** La base de mise en page des blocs : le CSS de l'utilisateur, chargé après, la redéfinit. */
const STYLES_BLOCS = `
.humalis-section { margin: 2rem 0; }
.humalis-ligne { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
.humalis-colonne { display: flex; flex-direction: column; gap: 0.75rem; }
.humalis-grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr)); gap: 1rem; }
.humalis-menu { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
.humalis-menu > *, .humalis-ligne > *, .humalis-colonne > *, .humalis-grille > * { margin-top: 0; margin-bottom: 0; }
`;

export function styles(formulaires = false, blocs = false): string {
  const couleurs = Object.entries(COULEURS_CSS);
  const variables = (mode: 'clair' | 'sombre') =>
    couleurs
      .map(([nom, v]) => {
        const encre = mode === 'clair' ? v.encreClair : v.encreSombre;
        return `  --humalis-${nom}: ${v[mode]};\n  --humalis-${nom}-encre: ${encre};`;
      })
      .join('\n');
  const classes = couleurs
    .map(
      ([nom]) =>
        `.humalis-couleur-${nom}, .humalis-texte-${nom} { color: var(--humalis-${nom}); }\n` +
        `.humalis-fond-${nom} { background: var(--humalis-${nom}); color: var(--humalis-${nom}-encre); border-color: transparent; }`,
    )
    .join('\n');
  const translucide = '\n.humalis-fond-translucide { background: rgba(255, 255, 255, 0.6); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }';
  return `/* Produit par Humalis : le jeu de styles nommés (couleur, fond, texte, taille, position, bordure). */${translucide}
:root {
  color-scheme: light dark;
  --humalis-page: #ffffff;
  --humalis-encre: #1d1d1f;
${variables('clair')}
}

@media (prefers-color-scheme: dark) {
  :root {
    --humalis-page: #141416;
    --humalis-encre: #f2f2f4;
${variables('sombre').replace(/^/gm, '  ')}
  }
}

body {
  margin: 0;
  background: var(--humalis-page);
  color: var(--humalis-encre);
  font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  line-height: 1.5;
}

.humalis-page {
  /* Aucune limite de largeur par défaut : « largeur etroite » ou « largeur large » (thème) en donnent une. */
  /* « width: 100% » : dans une racine en colonne (en-tête fixe), la marge automatique empêcherait la page de s'étirer.
     « border-box » : le remplissage reste dans cette largeur, sans débordement. */
  width: 100%;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 1.5rem 1rem 4rem;
}

button {
  font: inherit;
  padding: 0.5rem 1rem;
  margin: 0.25rem 0.5rem 0.25rem 0;
  border: 1px solid currentColor;
  border-radius: 0.375rem;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.humalis-champ { display: flex; flex-direction: column; gap: 0.25rem; margin: 0.75rem 0; }
.humalis-champ input { font: inherit; padding: 0.5rem; border: 1px solid #8a8a90; border-radius: 0.375rem; }
img { max-width: 100%; height: auto; }
/* Un lien Humalis est un élément à part entière : il va à la ligne, à sa largeur. « display: table » (et non une largeur
   fixée) : dans une colonne ou une grille, « align-self: stretch » d'une classe de l'application l'étire. « :where » : une
   classe de l'application l'emporte. Seuls les liens produits par Humalis (ils portent « data-humalis ») sont visés :
   les liens qu'un module JavaScript crée dans son élément gardent leur style. */
:where(.humalis-page) a:where([data-humalis]) { display: table; align-self: flex-start; justify-self: start; margin: 0.75rem 0; color: var(--humalis-bleu); }

${classes}

.humalis-taille-petite { font-size: 0.875rem; }
.humalis-taille-normale { font-size: 1rem; }
.humalis-taille-grande { font-size: 2rem; }
.humalis-taille-tres_grande { font-size: 3rem; }
.humalis-position-gauche { text-align: left; }
.humalis-position-centree { text-align: center; }
.humalis-position-droite { text-align: right; }
.humalis-bordure-arrondie { border-radius: 999px; }
.humalis-bordure-carree { border-radius: 0; }

.humalis-messages { position: fixed; top: 1rem; left: 50%; transform: translateX(-50%); z-index: 1000; width: min(32rem, calc(100% - 2rem)); margin: 0; padding: 0; list-style: none; display: grid; gap: 0.5rem; }
.humalis-message { display: flex; align-items: center; gap: 0.5rem; margin: 0; padding: 0.5rem 0.5rem 0.5rem 1rem; border-radius: 0.5rem; background: var(--humalis-encre); color: var(--humalis-page); box-shadow: 0 4px 16px rgb(0 0 0 / 0.2); }
.humalis-message-texte { flex: 1; }
.humalis-message button { margin: 0; border-color: currentColor; color: inherit; }
.humalis-message-fermer { padding: 0.25rem 0.6rem; line-height: 1; }
.humalis-message-reussite { background: var(--humalis-vert); color: var(--humalis-vert-encre); }
.humalis-message-avertissement { background: var(--humalis-orange); color: var(--humalis-orange-encre); }
.humalis-message-erreur { background: var(--humalis-rouge); color: var(--humalis-rouge-encre); }
${formulaires ? STYLES_FORMULAIRES : ''}${blocs ? STYLES_BLOCS : ''}`;
}

function lisezmoi(options: OptionsWeb, serveur: boolean): string {
  return `# ${options.nom}

Application web produite par Humalis depuis \`${options.source}\`.

\`\`\`sh
npm install
npm run dev       # développement, http://localhost:5173
npm run build     # vérification des types, construction, puis prérendu (une page HTML par adresse)
npm run preview   # sert le résultat construit
\`\`\`

Le prérendu (\`@astratra/prerender\`) ouvre le site dans un navigateur sans
écran (Playwright) : la première fois, installez-le avec
\`npx playwright install chromium\`. Pour construire sans prérendu :
\`npm run build:sans-prerendu\`.

L'adresse du serveur des requêtes se règle avec \`VITE_HUMALIS_SERVEUR\`.

Ce dossier est réécrit à chaque compilation Humalis. Pour le reprendre à
la main, supprimez le fichier \`${MARQUE}\` : Humalis refusera alors de
l'écraser.
`;
}

/**
 * Le mode « composants » (étape 2, décision I3) : seulement les pages et
 * leurs outils, à déposer dans un projet React existant. Les pages sont
 * les mêmes que dans le projet complet ; `HumalisRacine` regroupe ce
 * qu'elles attendent autour d'elles (messages, variables partagées, CSS).
 */
export function genererComposantsWeb(application: Application, options: OptionsWeb): Map<string, string> {
  const complet = genererProjetWeb(application, options);
  const fichiers = new Map<string, string>();
  const gardes = (chemin: string) =>
    chemin.startsWith('src/pages/') ||
    chemin.startsWith('src/humalis/') ||
    chemin.startsWith('src/styles/') ||
    chemin.startsWith('src/composants/');

  fichiers.set(MARQUE, complet.get(MARQUE)!);
  for (const [chemin, contenu] of complet) {
    if (gardes(chemin)) fichiers.set(chemin.slice('src/'.length), contenu);
  }

  const partage = application.partages.length > 0;
  const session = complet.has('src/humalis/session.tsx');
  let enfants = partage ? '<Partage>{children}</Partage>' : '{children}';
  if (session) enfants = `<Session>${enfants}</Session>`;
  const feuilles = [...fichiers.keys()].filter((c) => c.startsWith('styles/'));
  fichiers.set(
    'humalis/racine.tsx',
    `import type { ReactNode } from 'react';
import { Messages } from './messages';
${session ? "import { Session } from './session';\n" : ''}${partage ? "import { Partage } from './partage';\n" : ''}import './styles.css';
${feuilles.map((f) => `import '../${f}';\n`).join('')}
/**
 * À placer une fois autour des pages Humalis, à l'intérieur du routeur
 * de ton projet (BrowserRouter de react-router).
 */
export function HumalisRacine({ children }: { children: ReactNode }) {
  return (
    <Messages>
      ${enfants}
    </Messages>
  );
}
`,
  );

  const chemins = cheminsDesPages(application);
  const pages = application.ecrans
    .map((e) => `| \`pages/${genererNomComposant(e.nom)}.tsx\` | \`${chemins.get(e.nom)}\` |`)
    .join('\n');
  fichiers.set(
    'LISEZMOI.md',
    `# ${options.nom} : les pages Humalis, pour un projet React

Produit par Humalis depuis \`${options.source}\`, en mode \`--composants\`.
Chaque page est un composant React exporté par défaut.

## Dans ton projet

Ton projet doit avoir \`react\` et \`react-dom\` (${VERSIONS.react} ou plus
récent) et \`react-router\` (${VERSIONS.reactRouter} ou plus récent).

\`\`\`tsx
import { BrowserRouter, Route, Routes } from 'react-router';
import { HumalisRacine } from './${'<ce dossier>'}/humalis/racine';
import Boutique from './${'<ce dossier>'}/pages/Boutique';

<BrowserRouter>
  <HumalisRacine>
    <Routes>
      <Route path="/" element={<Boutique />} />
    </Routes>
  </HumalisRacine>
</BrowserRouter>
\`\`\`

## Les adresses attendues

Les pages naviguent entre elles avec ces adresses : déclare les mêmes
routes dans ton projet.

| Page | Adresse |
|---|---|
${pages}

Ce dossier est réécrit à chaque compilation Humalis (fichier \`${MARQUE}\`).
`,
  );
  return fichiers;
}

/** Le nom du composant d'une page, comme dans src/pages/. */
const genererNomComposant = (nom: string) => pascal(nom);

/** La page de retour de Google : elle rend le jeton d'identité au site par un canal du même site, puis se ferme. */
export const PAGE_RETOUR_GOOGLE = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<title>Connexion avec Google</title>
</head>
<body>
<p>Connexion en cours… Cette fenêtre va se fermer.</p>
<script>
  var reponse = new URLSearchParams(location.hash.slice(1));
  var canal = new BroadcastChannel('humalis-google');
  canal.postMessage({ idToken: reponse.get('id_token'), etat: reponse.get('state') });
  canal.close();
  history.replaceState(null, '', location.pathname);
  window.close();
</script>
</body>
</html>
`;

/**
 * « ouverture pendant … : » sur le web : jouée au premier affichage de la session (pas à chaque page), par-dessus
 * tout, sur le fond des pages. Ses éléments se superposent dans un cadre de 62 % du côté le plus court (360 px au
 * plus). Le fondu de sortie ne vit que sous « prefers-reduced-motion: no-preference » ; sinon, 0,6 s au plus.
 */
const OUVERTURE_TSX = `// Produit par Humalis : l'ouverture, jouée une fois par session.
import { useEffect, useState, type ReactNode } from 'react';

const CSS = \`
.humalis-ouverture { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; background: var(--humalis-page, Canvas); }
.humalis-ouverture-cadre { display: grid; width: min(62vmin, 360px); }
.humalis-ouverture-cadre > * { grid-area: 1 / 1; width: 100%; }
.humalis-ouverture-cadre img { display: block; width: 100%; height: auto; }
.humalis-ouverture-sortie { opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .humalis-ouverture { transition: opacity 300ms ease-in; }
  .humalis-ouverture-sortie .humalis-ouverture-cadre { transform: translateY(-24px); transition: transform 300ms ease-in; }
}
\`;

const CLE = 'humalis-ouverture';

export function Ouverture({ duree, children }: { duree: number; children: ReactNode }) {
  const [etat, setEtat] = useState<'visible' | 'sortie' | 'fini'>(() => {
    try { return sessionStorage.getItem(CLE) ? 'fini' : 'visible'; } catch { return 'visible'; }
  });
  useEffect(() => {
    if (etat !== 'visible') return;
    try { sessionStorage.setItem(CLE, '1'); } catch { /* navigation privée : jouée à chaque chargement */ }
    const reduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const total = reduit ? Math.min(duree, 600) : duree;
    const sortie = setTimeout(() => setEtat('sortie'), Math.max(0, total - 300));
    const fin = setTimeout(() => setEtat('fini'), total);
    return () => { clearTimeout(sortie); clearTimeout(fin); };
  }, []);
  if (etat === 'fini') return null;
  return (
    <div className={etat === 'sortie' ? 'humalis-ouverture humalis-ouverture-sortie' : 'humalis-ouverture'} aria-hidden="true">
      <style>{CSS}</style>
      <div className="humalis-ouverture-cadre">{children}</div>
    </div>
  );
}
`;
