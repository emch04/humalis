import { avecTon } from '../commun/ton.js';
import { enCommentaire } from '../commun/commentaire.js';
import { signerHtml } from '../commun/signature.js';
import { cssInterrupteur } from '../commun/interrupteur.js';
import { cssBlocCliquable } from '../commun/bloc-cliquable.js';
import { sansCalculsFragiles } from '../../ri/calculs-de-bloc.js';
import { aUneConnexion, partagesDeLaPersonne, partagesDuServeur } from '../commun/partages-serveur.js';
import { experiencesStatiqueJs } from '../commun/experiences-js.js';
import { destinationDesMesures } from '../../ri/experiences.js';
import { avecRefusDits } from '../../ri/refus.js';
import { CARTE_JS } from '../commun/gpu-web.js';
import { emploiDeLaParole } from '../commun/parole.js';
import { utiliseVision } from '../../ri/actions.js';
/**
 * Le site statique (« --cible web --statique ») :
 * un site en HTML, CSS et JavaScript écrit en clair, sans framework ni
 * construction, qu'on dépose tel quel chez un hébergeur.
 */
import { verificationDesEntetes, type ReglageVerification } from '../commun/verification-humaine.js';
import { CHEMIN_RELAIS, RELAIS_APERCU_HTML, vuesDocument } from '../commun/vue-document.js';
import { GENERALISTE_JS, NOMS_GENERALISTE } from '../web/generaliste.js';
import { camel } from '../web/noms.js';
import { gestesJs } from '../commun/gestes-web.js';
import { largeurJs } from '../commun/largeur-web.js';
import { codeAvantEnvoi, limitesDesRoutes } from '../serveur/bornes.js';
import { entetesDuSite, noteEntetes, peutEcrireLesEntetes } from '../commun/entetes-site.js';
import { adresseDuLienJs, imageDuSiteJs } from '../commun/liens-et-champs.js';
import { copiesDesDossiers, copiesDesMedias } from '../../ri/medias.js';
import { titreComplet, adresseImage, sansBarreFinale, robotsTxt, manifeste, fichiersDuSite, balisesIcone, estExterne, echapper, avecManifeste, fichiersHorsLigne } from '../publication.js';
import { avecDisposition } from './disposition.js';
import { usageElements, exportsElements, elementsJs, type UsageElements } from './elements-js.js';
import { QRCODE_GENERATOR } from './qrcode-donnees.js';
import { LEAFLET_JS, LEAFLET_CSS } from './leaflet-donnees.js';
import { GRAPHIQUE_JS } from './graphique.js';
import { cssGraphique } from '../web/graphique.js';
import { cssEcran } from '../web/css-ecran.js';
import { cssElements, cssSautsDeLigne } from '../web/css-elements.js';
import { cssInteractions } from '../web/interactions.js';
import { cssMouvement, animeAuDefilement, OBSERVATEUR_DEFILEMENT, SUIVI_ENTETE, suitLEntete } from '../commun/mouvement.js';
import { avecDureeDesErreurs } from '../commun/messages.js';
import type { InfoMedia } from '../../ri/medias.js';
import { cssTheme, changeLeTheme, modeParDefaut, SCRIPT_THEME, CLE_THEME } from '../web/theme.js';
import { FORMAT_JS, FORMAT_JS_LANGUES, TAILLE_JS, DATES_JS, FORMES_TEXTE_JS } from '../format.js';
import { CLE_LANGUE } from '../web/langue.js';
import { messagesDuSiteStatique } from '../../i18n/messages.js';
import type { Application, Gestionnaire, NoeudVue, LangueRI } from '../../ri/types.js';
import { captureClient, codeCaptureNavigateur } from '../capture-erreurs.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { nomsDesStyles } from '../web/projet.js';
import { simplifier } from '../../analyse/elements.js';
import { cheminsDesPages, styles, verifierPourLeWeb } from '../web/projet.js';
import { emploieLesJeux } from '../../ri/jeux.js';
import { chaine } from '../web/noms.js';
import { echapperAttribut, echapperTexte } from './html.js';
import { genererPageStatique, genererComposantStatique, genererFonctionsStatique, type ContexteSite } from './page.js';
import { connaitreFonctions } from './valeurs.js';
import { ADRESSES_JS } from '../commun/adresses.js';
import { refusAgentsAppareil } from '../commun/agents-appareil.js';

/** « lien … vers site » dans humalis.js : le fichier d'une page connue, sinon l'adresse telle quelle (ou nom.html). */
const ADRESSE_DU_LIEN_STATIQUE = adresseDuLienJs('adresseDuLien', (chemin) => `((chemin) => PAGES[chemin] ?? (chemin === '' ? 'index.html' : /[.?#/]/.test(chemin) ? chemin : chemin + '.html'))(${chemin})`)
  .split('\n')
  .map((ligne) => (ligne ? `  ${ligne}` : ligne))
  .join('\n');

/** « image s.affiche » dans humalis.js : toutes les pages sont à la racine, le chemin s'écrit depuis elle. */
const IMAGE_DU_SITE_STATIQUE = imageDuSiteJs('imageDuSite', '')
  .split('\n')
  .map((ligne) => (ligne ? `  ${ligne}` : ligne))
  .join('\n');

export interface OptionsStatique {
  /** Le nom du site, tiré du fichier Humalis (« boutique »). */
  nom: string;
  /** Le fichier Humalis d'origine, cité dans les fichiers produits. */
  source: string;
  /** « verification humaine » : le fournisseur choisi au déploiement, lu par la commande (HUMALIS_VERIFICATION_…). */
  verification?: ReglageVerification;
  /** Le contenu de chaque fichier de « utiliser style "…" », lu par la commande. */
  fichiersStyle?: Map<string, string>;
  /** Les fichiers de police du thème, lus par la commande, en base 64. */
  polices?: Map<string, string>;
  /** Les fichiers locaux du programme (images), lus par la commande : leur taille et leurs dimensions. */
  medias?: Map<string, InfoMedia>;
  /** Le logo et l'image de partage du bloc « site », lus par la commande, en base 64. */
  images?: Map<string, string>;
  /** L'adresse publique du site (--adresse), à la place de celle du bloc « site ». */
  adresse?: string;
  /**
   * Le mode développement : les fichiers du projet, tels que compilerProjet
   * les rend. Chaque élément porte alors son fichier et sa ligne
   * (data-humalis-source) ; absent, rien n'est ajouté.
   */
  sources?: readonly string[];
}

/** Le fichier qui marque un dossier produit par Humalis (voir la commande compile). */
export const MARQUE_STATIQUE = '.humalis-projet';

/** « ./themes/clair.css » → « clair.css ». */

/**
 * Chaque page a son fichier : la page « accueil », ou à
 * défaut la première, est index.html ; les autres prennent leur nom.
 */
export function fichiersDesPages(application: Application): Map<string, string> {
  const chemins = cheminsDesPages(application);
  return new Map(application.ecrans.map((e) => [e.nom, chemins.get(e.nom) === '/' ? 'index.html' : `${simplifier(e.nom) || 'page'}.html`]));
}

/** Les fichiers du site statique, prêts à déposer chez un hébergeur. */
export function genererProjetStatique(complete: Application, options: OptionsStatique): Map<string, string> {
  return avecTon(complete.site?.ton, complete, options, produireProjetStatique);
}

function produireProjetStatique(complete: Application, options: OptionsStatique): Map<string, string> {
  const application = avecRefusDits(sansCalculsFragiles(complete));
  const fichiers = new Map<string, string>();
  const captureErreurs = application.formes?.erreurArrive ? codeCaptureNavigateur(captureClient(application.formes), application.site?.version ?? '1.0.0') : undefined;
  if (captureErreurs) fichiers.set('humalis/capture-erreurs.js', captureErreurs);
  const pagesFichiers = fichiersDesPages(application);
  const site: ContexteSite = {
    partages: application.partages,
    privees: partagesDuServeur(application),
    personnelles: aUneConnexion(application) ? partagesDeLaPersonne(application) : new Set(),
    ...(options.verification ? { verification: options.verification } : {}),
    cle: `humalis:${simplifier(options.nom) || 'application'}`,
    fichiers: pagesFichiers,
    composants: new Map(application.composants.map((c) => [c.nom, c])),
    medias: options.medias,
    ...(application.langues ? { langues: application.langues } : {}),
    ...(options.sources ? { reperes: options.sources } : {}),
  };
  const langue = application.langues?.[0].code;

  // Le CSS de l'utilisateur, recopié tel quel, chargé après
  // celui de Humalis pour pouvoir le redéfinir.
  const feuilles = ['humalis/styles.css'];
  if (application.css.length > 0) {
    fichiers.set('styles/style.css', application.css.join('\n\n') + '\n');
    feuilles.push('styles/style.css');
  }
  // Le fichier des blocs « style : » s'appelle style.css : un fichier de l'utilisateur du même nom ne l'écrase pas.
  const nomsStyles = nomsDesStyles(application.fichiersStyle.map((f) => f.chemin), application.css.length > 0 ? ['style.css'] : []);
  for (const { chemin } of application.fichiersStyle) {
    const contenu = options.fichiersStyle?.get(chemin);
    if (contenu === undefined) throw new Error(`le fichier de style « ${chemin} » n'a pas été lu`);
    fichiers.set(`styles/${nomsStyles.get(chemin)}`, contenu);
    feuilles.push(`styles/${nomsStyles.get(chemin)}`);
  }

  // Les fonctions d'abord : le HTML de départ calcule leurs appels.
  connaitreFonctions(application.fonctions);
  const bascule = changeLeTheme(application);
  const modeTheme = modeParDefaut(application.theme);
  const avecEntete = application.disposition !== undefined;
  const adresse = options.adresse ?? application.site?.adresse;
  // fonctions.js d'abord : chaque page prend dans humalis.js les outils que ces fonctions appellent.
  const codeDesFonctions = application.fonctions.length > 0 ? genererFonctionsStatique(application.fonctions, site, options.source) : undefined;
  site.codeDesFonctions = codeDesFonctions;
  const pages = application.ecrans.map((ecran) => ({ ecran, page: genererPageStatique(avecDisposition(ecran, application.disposition), site, options.source) }));
  const serveur = pages.some(({ page }) => page.serveur);
  const session = pages.some(({ page }) => page.session);

  fichiers.set(MARQUE_STATIQUE, `Site produit par Humalis depuis ${options.source}.\nLe compilateur réécrit ce dossier à chaque compilation.\n`);
  // Les styles des formulaires, seulement si une page en a (comme sur le web).
  const formulaires = JSON.stringify([...application.ecrans, ...application.composants].map((e) => e.vue)).match(/"type":"formulaire"|"saisie":/) !== null;
  // L'en-tête, le pied et la barre comptent aussi : un menu posé seulement dans l'en-tête reste en ligne.
  const blocs = JSON.stringify([...application.ecrans, ...application.composants, ...[application.disposition?.entete, application.disposition?.pied, application.disposition?.barre].filter((x) => x).map((x) => x!.ecran)].map((e) => e.vue)).includes('"type":"bloc"');
  fichiers.set('humalis/styles.css', styles(formulaires, blocs) + cssInterrupteur(application) + cssBlocCliquable(application));
  if (codeDesFonctions !== undefined) fichiers.set('fonctions.js', application.fonctions.some((f) => f.calculNatif?.web) ? CARTE_JS + codeDesFonctions : codeDesFonctions);
  if (application.composants.length > 0) {
    const fonctions = application.composants.map((c) => genererComposantStatique(c, site));
    fichiers.set(
      'composants.js',
      `// Produit par Humalis depuis ${enCommentaire(options.source)} : les composants écrits en Humalis.
// Chacun reçoit ses paramètres et rend ses éléments, placés dans la page.
'use strict';

${fonctions.join('\n')}`,
    );
  }
  for (const { ecran, page } of pages) {
    const script = `pages/${simplifier(ecran.nom) || 'page'}.js`;
    const qr = /\bcodeQr\(/.test(page.script) || (page.composants && /\bcodeQr\(/.test(fichiers.get('composants.js') ?? ''));
    // Une carte : Leaflet (copié dans humalis/, sans CDN) et sa feuille de style.
    const carte = /\bcarteLieux\(/.test(page.script) || (page.composants && /\bcarteLieux\(/.test(fichiers.get('composants.js') ?? ''));
    const graphique = /\bhumalisGraphique\./.test(page.script) || (page.composants && /\bhumalisGraphique\./.test(fichiers.get('composants.js') ?? ''));
    const scripts = [...(captureErreurs ? ['humalis/capture-erreurs.js'] : []), 'humalis/humalis.js', ...(qr ? ['humalis/qrcode.js'] : []), ...(graphique ? ['humalis/graphique.js'] : []), ...(carte ? ['humalis/leaflet.js'] : []), ...(application.fonctions.length > 0 ? ['fonctions.js'] : []), ...(page.composants ? ['composants.js'] : []), script];
    const fichier = pagesFichiers.get(ecran.nom)!;
    const apercu = enTetePublication(application, ecran, page, fichier, adresse);
    fichiers.set(fichier, pageHtml(apercu.titre, apercu.description, carte ? ['humalis/leaflet.css', ...feuilles] : feuilles, scripts, page.html, { mode: modeTheme, bascule, site: avecEntete, langue }, apercu.balises));
    fichiers.set(script, page.script);
  }
  fichiers.set('404.html', pageHtml('Page introuvable', "Cette page n'existe pas.", feuilles, [...(captureErreurs ? ['humalis/capture-erreurs.js'] : []), ...(application.langues ? ['humalis/humalis.js', 'pages/introuvable-humalis.js'] : [])], [
    '<div class="humalis-introuvable">',
    '<h1>Page introuvable</h1>',
    "<p>Cette page n'existe pas.</p>",
    `<a href="index.html">Revenir à l'accueil</a>`,
    '</div>',
  ], { bascule: false, langue }));
  // Plusieurs langues : la page introuvable est redessinée dans la langue de la personne.
  if (application.langues) fichiers.set('pages/introuvable-humalis.js', INTROUVABLE_JS);
  fichiers.set('LISEZMOI.md', lisezmoi(options, session || serveur));
  if (application.site) {
    fichiers.set('robots.txt', robotsTxt(application.site, application.site.indexation ? adresse : undefined));
    // Sans adresse complète, pas de plan du site : un plan avec des adresses relatives serait faux.
    if (adresse && application.site.indexation) fichiers.set('sitemap.xml', planDuSite(application, pagesFichiers, adresse));
    if (avecManifeste(application.site)) fichiers.set('manifest.webmanifest', manifeste(application.site, options.images, '', application.theme));
    for (const [chemin, contenu] of fichiersDuSite(application.site, options.images, '')) fichiers.set(chemin, contenu);
  }
  // Les outils communs, écrits en dernier : ils dépendent de ce que les pages et les composants emploient.
  const usage = usageElements([...fichiers.entries()].filter(([nom]) => nom.endsWith('.js') || nom.endsWith('.html')).map(([, contenu]) => contenu));
  if (usage.qr) fichiers.set('humalis/qrcode.js', QRCODE_GENERATOR);
  // Les graphiques : la géométrie et l'écriture du HTML, seulement si une page en dessine.
  if ([...fichiers.entries()].some(([nom, contenu]) => nom.endsWith('.js') && /\bhumalisGraphique\./.test(contenu))) fichiers.set('humalis/graphique.js', GRAPHIQUE_JS);
  // Copier et partager, les fenêtres et les questions, seulement si une page s'en sert.
  const scriptsDesPages = [...fichiers.entries()].filter(([nom]) => nom.endsWith('.js')).map(([, contenu]) => contenu);
  const emploie = (motif: RegExp) => scriptsDesPages.some((contenu) => motif.test(contenu));
  const interactions = { pressePapier: emploie(/\b(copier|partager|telechargerCsv)\(/), fenetres: emploie(/\bfenetre\(/), questions: emploie(/\bconfirmer\(/), bas: emploie(/\bonbas:/), gestes: emploie(/\b(glisserHumalis|zoomHumalis)\(/), largeurs: emploie(/\blargeurReglable\(/) };
  const clesSession = {
    privees: [...(site.privees ?? [])].map((nom) => `${site.cle}:partage:${nom}`),
    personnelles: [...(site.personnelles ?? [])].map((nom) => `${site.cle}:partage:${nom}`),
  };
  fichiers.set('humalis/humalis.js', (application.experiences?.length ? (t: string) => t + experiencesStatiqueJs(application.experiences!) : (t: string) => t)(avecDureeDesErreurs(humalisJs(options.source, pagesFichiers, serveur, session, bascule ? modeTheme ?? '' : undefined, usage, application.langues, interactions, serveur ? codeAvantEnvoi(limitesDesRoutes(application.serveurs, camel)) : '', clesSession).replace("'humalis:jeu:'", JSON.stringify(site.cle + ':jeu:')), application)));
  // « menu repliable » : un seul écouteur pour tous les menus, ceux du HTML de départ comme ceux redessinés.
  if ([...fichiers.values()].some((contenu) => contenu.includes('humalis-menu-bouton'))) {
    fichiers.set('humalis/humalis.js', `${fichiers.get('humalis/humalis.js')!}\n${MENU_REPLIABLE_JS}`);
  }
  // Les sous-menus : un seul script pour tous, ceux du HTML de départ comme ceux redessinés.
  if ([...fichiers.values()].some((contenu) => contenu.includes('humalis-sous-menu-bouton'))) {
    fichiers.set('humalis/humalis.js', `${fichiers.get('humalis/humalis.js')!}\n${SOUS_MENUS_JS}`);
  }
  // « entete avec fixe », « hauteur ecran » : la hauteur de l'en-tête, suivie par un petit script.
  if (suitLEntete([...fichiers.values()])) {
    fichiers.set('humalis/humalis.js', `${fichiers.get('humalis/humalis.js')!}\n// La hauteur de l'en-tête, pour « entete avec fixe » et « hauteur ecran ».\n${SUIVI_ENTETE}\nsuivreLaHauteurDeLEntete();\n`);
  }
  // L'observateur des animations « au defilement », seulement si une page en a : il pose humalis-js au chargement.
  if (animeAuDefilement([...fichiers.values()])) {
    fichiers.set('humalis/humalis.js', `${fichiers.get('humalis/humalis.js')!}\n// Les animations « au defilement » attendent que l'élément entre à l'écran.\n${OBSERVATEUR_DEFILEMENT}\nobserverLeDefilement();\n`);
  }
  // Les réglages de mise en page utilisés (colonnes, ombre, sur telephone…), d'après le code produit.
  fichiers.set('humalis/styles.css', fichiers.get('humalis/styles.css')! + cssEcran([...fichiers.values()]) + cssElements([...fichiers.values()]) + cssSautsDeLigne(application) + cssMouvement([...fichiers.values()]) + cssInteractions([...fichiers.values()]) + cssGraphique([...fichiers.values()], application.theme?.couleurs.map((c) => c.nom)) + cssTheme(application.theme, bascule, options.polices));
  // Les images locales, à côté des pages (images/…).
  for (const [chemin, contenu] of copiesDesMedias(options.medias, 'images/')) fichiers.set(chemin, contenu);
  for (const [chemin, contenu] of copiesDesMedias(options.medias, 'audio/', 'audio')) fichiers.set(chemin, contenu);
  for (const [chemin, contenu] of copiesDesMedias(options.medias, 'video/', 'video')) fichiers.set(chemin, contenu);
  // « utiliser dossier "./images" » : tout le dossier, au même chemin depuis la racine du site.
  for (const [chemin, contenu] of copiesDesDossiers(options.medias, '')) fichiers.set(chemin, contenu);
  // Leaflet, recopié en dernier : le CSS et les outils ci-dessus ne le lisent pas.
  if (usage.carte) {
    fichiers.set('humalis/leaflet.js', LEAFLET_JS);
    fichiers.set('humalis/leaflet.css', LEAFLET_CSS);
  }
  // Plusieurs langues : les messages de Humalis (carrousel, compteur, erreurs du serveur…) passent par t().
  if (application.langues) messagesDuSiteStatique(fichiers, application.langues.map((l) => l.code));
  // Les en-têtes de sécurité, pour Cloudflare Pages et Netlify ; ailleurs, le LISEZMOI dit de les recopier.
  fichiers.set('LISEZMOI.md', `${fichiers.get('LISEZMOI.md') ?? ''}${noteEntetes('_headers')}`);
  // Dans le compilateur pour navigateur (le bac à sable), pas de « _headers » : l'aperçu n'en a pas besoin.
  // « vue document … avec scripts » : la page relais, avec sa propre politique (ajoutée à _headers).
  if (vuesDocument(application).scripts) fichiers.set(CHEMIN_RELAIS, RELAIS_APERCU_HTML);
  for (const [nom, contenu] of fichiers) if (nom.endsWith('.html')) fichiers.set(nom, signerHtml(contenu));
  // « hors ligne » : le service worker, dont la version suit tout le reste du site.
  if (application.site?.horsLigne) {
    const pages = application.ecrans.filter((e) => e.nom !== 'introuvable').map((e) => (pagesFichiers.get(e.nom) ?? '').replace(/index\.html$/, '')).filter((p) => !p.includes(':'));
    for (const [nom, contenu] of fichiersHorsLigne(application.site, fichiers, [...new Set(pages)], '', application.langues?.[0]?.code)) fichiers.set(nom, contenu);
  }
  if (peutEcrireLesEntetes()) fichiers.set('_headers', entetesDuSite(fichiers, verificationDesEntetes(fichiers, options.verification)));
  return fichiers;
}

/** L'adresse publique d'une page : « index.html » est la racine du site. */
function adresseDePage(adresse: string, fichier: string): string {
  return `${sansBarreFinale(adresse)}/${fichier === 'index.html' ? '' : fichier}`;
}

/**
 * Le titre, la description et les balises de partage d'une page (plan qualité et
 * publication, partie 3) : l'aperçu écrit en clair gagne, sinon le premier titre et
 * le premier texte, sinon le site. Sans bloc « site » ni « apercu », rien ne change.
 */
export function enTetePublication(
  application: Application,
  ecran: Application['ecrans'][number],
  page: { titre: string; description: string; html: string[] },
  fichier: string,
  adresse: string | undefined,
  options: { racine?: string; langue?: string } = {},
): { titre: string; description: string; balises: string[] } {
  const site = application.site;
  const apercu = ecran.apercu;
  if (!site && !apercu) return { titre: page.titre, description: page.description, balises: [] };
  // Une page écrite dans une autre langue (« /en/… ») prend la version de l'aperçu dans cette langue.
  const lu = (valeur: Parameters<typeof texteDe>[0]) => texteDe(valeur, options.langue);
  const titre = titreComplet((apercu?.titre && lu(apercu.titre)) ?? page.titre, site);
  const aUnTexte = page.description !== page.titre;
  const description = (apercu?.description && lu(apercu.description)) ?? (aUnTexte ? page.description : site?.description ?? page.description);
  const imageLue = (apercu?.image && lu(apercu.image)) ?? site?.image;
  const image = imageLue ? adresseImage(imageLue, adresse) : undefined;
  const url = adresse && site ? adresseDePage(adresse, fichier) : undefined;
  const noindex = apercu?.indexation === false || site?.indexation === false;
  const balises = [
    ...(url ? [`<link rel="canonical" href="${echapper(url)}" />`] : []),
    `<meta property="og:title" content="${echapper(titre)}" />`,
    `<meta property="og:description" content="${echapper(description)}" />`,
    '<meta property="og:type" content="website" />',
    ...(url ? [`<meta property="og:url" content="${echapper(url)}" />`] : []),
    ...(site?.nom ? [`<meta property="og:site_name" content="${echapper(site.nom)}" />`] : []),
    ...(image ? [`<meta property="og:image" content="${echapper(image)}" />`] : []),
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}" />`,
    ...(noindex ? ['<meta name="robots" content="noindex" />'] : []),
    // L'icône et le manifeste depuis la racine du site : une page sous « /en/ » ou « /produits » les trouve aussi.
    // Sans racine donnée (le site statique, ouvert aussi depuis le disque), un chemin relatif à la page.
    ...(site ? balisesIcone(site, options.racine ?? '../'.repeat(fichier.split('/').length - 1)) : []),
  ];
  return { titre, description, balises };
}

/**
 * Le texte d'une valeur écrite en clair (« apercu : titre "…" ») ; une valeur calculée garde la règle de la page.
 * `langue` : la version écrite « en anglais "…" » (ou dans « traductions »), si la page est dans cette langue.
 */
function texteDe(valeur: NonNullable<NonNullable<Application['ecrans'][number]['apercu']>['titre']>, langue?: string): string | undefined {
  if (valeur.type !== 'texte') return undefined;
  const parties = (langue !== undefined ? valeur.versions?.find((v) => v.code === langue)?.parties : undefined) ?? valeur.parties;
  if (!parties.every((p) => 'texte' in p)) return undefined;
  return parties.map((p) => ('texte' in p ? p.texte : '')).join('');
}

/**
 * sitemap.xml : une adresse complète par page indexable. Avec une adresse par langue
 * (`langues`, la première langue sans préfixe puis les autres avec le leur), chaque version
 * de la page a son adresse, et chacune nomme les autres (xhtml:link) pour les moteurs de recherche.
 */
export function planDuSite(application: Application, pagesFichiers: Map<string, string>, adresse: string, langues?: { premiere: string; autres: string[] }): string {
  // Une page à paramètre (« /plat/:id ») n'a pas d'adresse à elle seule : le plan du site ne la nomme pas.
  // Une page cadre et sa première page imbriquée ont la même adresse : elle n'est nommée qu'une fois.
  const nommees = new Set<string>();
  const pages = application.ecrans.filter((e) => {
    const fichier = pagesFichiers.get(e.nom)!;
    if (e.apercu?.indexation === false || e.nom === 'introuvable' || fichier.includes(':') || nommees.has(fichier)) return false;
    nommees.add(fichier);
    return true;
  });
  if (!langues || langues.autres.length === 0) {
    const adresses = pages.map((e) => `  <url><loc>${echapper(adresseDePage(adresse, pagesFichiers.get(e.nom)!))}</loc></url>\n`);
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${adresses.join('')}</urlset>\n`;
  }
  const adresses = pages.flatMap((e) => {
    const fichier = pagesFichiers.get(e.nom)!;
    const versions = [
      { code: langues.premiere, loc: adresseDePage(adresse, fichier) },
      ...langues.autres.map((code) => ({ code, loc: adresseDePage(adresse, `${code}/${fichier === 'index.html' ? '' : fichier}`) })),
    ];
    const liens = versions.map((v) => `<xhtml:link rel="alternate" hreflang="${v.code}" href="${echapper(v.loc)}"/>`).join('') + `<xhtml:link rel="alternate" hreflang="x-default" href="${echapper(versions[0]!.loc)}"/>`;
    return versions.map((v) => `  <url><loc>${echapper(v.loc)}</loc>${liens}</url>\n`);
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${adresses.join('')}</urlset>\n`;
}

function pageHtml(titre: string, description: string, feuilles: string[], scripts: string[], contenu: string[], theme: { mode?: string; bascule: boolean; site?: boolean; langue?: string } = { bascule: false }, balises: string[] = []): string {
  return signerHtml(`<!doctype html>
<html lang="${theme.langue ?? 'fr'}"${theme.mode ? ` data-theme="${theme.mode}"` : ''}>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${echapperTexte(titre)}</title>${theme.bascule ? `\n    <script>${SCRIPT_THEME}</script>` : ''}
    <meta name="description" content="${echapperAttribut(description)}">
${balises.map((b) => `    ${b}\n`).join('')}${feuilles.map((f) => `    <link rel="stylesheet" href="${echapperAttribut(f)}">\n`).join('')}${scripts.map((s) => `    <script src="${echapperAttribut(s)}" defer></script>\n`).join('')}  </head>
  <body>
    <ul class="humalis-messages" aria-live="polite"></ul>
    <main class="${theme.site ? 'humalis-site' : 'humalis-page'}">
${contenu.map((l) => `      ${l}\n`).join('')}    </main>
  </body>
</html>
`);
}

/**
 * Ce que la cible statique ne sait pas faire : un secret
 * (comme sur le web), un module JavaScript (un site statique n'est pas
 * construit), un composant qui garde son propre état.
 */
export function verifierPourLeStatique(application: Application): Diagnostic[] {
  const diagnostics: Diagnostic[] = [...verifierPourLeWeb(application)];
  // Les expériences : le site statique tire la variante, sans envoyer de mesures (il n'a pas le module des requêtes).
  for (const e of application.experiences ?? []) {
    if (destinationDesMesures(application, e) !== undefined) diagnostics.push({ gravite: 'avertissement', ligne: e.ligne, message: `le site statique tire les variantes de l'expérience « ${e.nom} » sans envoyer ses mesures : pour les compter, compile le site avec le moteur (--cible web, sans --statique).` });
  }
  // Les jeux (scène, « a chaque image », sons) : produits par le moteur Humalis et les applications.
  for (const ecran of application.ecrans) {
    if (emploieLesJeux(ecran)) {
      diagnostics.push({ gravite: 'erreur', message: `la page « ${ecran.nom} » est un jeu (scène, « a chaque image » ou sons), qui n'est pas produit pour le site statique : compile-la pour le web, le bureau, Apple, Android ou Windows.`, ligne: ecran.ligne });
    }
    if (/"type":"(parallele|gpu)"/.test(JSON.stringify([ecran.vue, ecran.gestionnaires]))) {
      diagnostics.push({ gravite: 'erreur', message: `la page « ${ecran.nom} » calcule sur la carte graphique, ce que le site statique ne produit pas : compile-la pour le web, le bureau, Apple, Android ou Windows.`, ligne: ecran.ligne });
    }
    if (utiliseVision(ecran)) {
      diagnostics.push({ gravite: 'erreur', message: `la page « ${ecran.nom} » emploie la vision par ordinateur, qui n'est pas produite pour le site statique : compile-la pour le web (--cible web), le bureau, Apple, Android ou Windows.`, ligne: ecran.ligne });
    }
  }
  // « se connecter avec google » : pas encore écrit en JavaScript clair.
  for (const ecran of application.ecrans) {
    if (JSON.stringify(ecran.gestionnaires).includes('"type":"connexionGoogle"')) {
      diagnostics.push({
        gravite: 'erreur',
        message: `la page « ${ecran.nom} » utilise « se connecter avec google », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`,
        ligne: ecran.ligne,
      });
    }
    // Un bouton dans une boucle garde son action dans la vue : on regarde tout l'écran.
    if (JSON.stringify(ecran).includes('"type":"telechargementBon"')) {
      diagnostics.push({
        gravite: 'erreur',
        message: `la page « ${ecran.nom} » utilise « telecharger bon », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`,
        ligne: ecran.ligne,
      });
    }
    if (JSON.stringify(ecran).includes('"type":"adresseSource"')) {
      diagnostics.push({
        gravite: 'erreur',
        message: `la page « ${ecran.nom} » utilise « adresse de la source », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`,
        ligne: ecran.ligne,
      });
    }
    if (ecran.gestionnaires.some((g) => g.declencheur === 'fermetureFenetre')) {
      diagnostics.push({
        gravite: 'erreur',
        message: `la page « ${ecran.nom} » utilise « quand la fenetre … se ferme », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`,
        ligne: ecran.ligne,
      });
    }
    if (JSON.stringify(ecran).includes('"type":"signatureDefi"')) {
      diagnostics.push({
        gravite: 'erreur',
        message: `la page « ${ecran.nom} » utilise « signer … avec cle d'acces », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`,
        ligne: ecran.ligne,
      });
    }
    if (JSON.stringify(ecran).includes('"type":"telechargementSource"')) {
      diagnostics.push({
        gravite: 'erreur',
        message: `la page « ${ecran.nom} » utilise « telecharger … de la source », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`,
        ligne: ecran.ligne,
      });
    }
    if (JSON.stringify(ecran.gestionnaires).includes('"type":"changementMotDePasse"')) {
      diagnostics.push({
        gravite: 'erreur',
        message: `la page « ${ecran.nom} » utilise « changer le mot de passe », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`,
        ligne: ecran.ligne,
      });
    }
  }
  for (const ia of application.iasAppareil ?? []) {
    diagnostics.push({
      gravite: 'erreur',
      ligne: ia.ligne,
      message: `« ia "${ia.nom}" sur l'appareil » n'est pas disponible sur le site statique. Compile-le pour le web (--cible web).`,
    });
  }
  diagnostics.push(...refusAgentsAppareil(application, 'sur le site statique'));
  // « les N plus proches » : une lecture du serveur qui se refait, pas encore en JavaScript clair.
  for (const ecran of application.ecrans) for (const r of ecran.recherchesSens ?? []) diagnostics.push({ gravite: 'erreur', message: `la page « ${ecran.nom} » utilise « les ${r.nombre} plus proches … parmi ${r.donnee} », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`, ligne: r.ligne });
  // La parole : whisper.cpp et les voix locales vivent dans le module du moteur (cible web).
  const parole = emploiDeLaParole(application);
  if (parole.transcrire !== undefined) diagnostics.push({ gravite: 'erreur', ligne: parole.transcrire, message: "« transcrire » n'est pas disponible sur le site statique. Compile-le pour le web (--cible web)." });
  if (parole.lire !== undefined) diagnostics.push({ gravite: 'erreur', ligne: parole.lire, message: "« lire a voix haute » n'est pas disponible sur le site statique. Compile-le pour le web (--cible web)." });
  // Les invitations et les liens de mot de passe : pas encore écrits en JavaScript clair.
  for (const ecran of application.ecrans) {
    const actions = JSON.stringify(ecran.gestionnaires);
    for (const [type, phrase] of [['invitation', 'inviter'], ['changementCompte', 'changer compte'], ['paiement', 'payer'], ['demandeIa', 'demander a ia'], ['parlerAgent', 'parler a agent'], ['classerIa', 'classer'], ['activationNotifications', 'activer notifications'], ['changementRole', 'changer role'], ['demandeLienMotDePasse', 'demander un lien de mot de passe'], ['choixMotDePasse', 'choisir le mot de passe']]) {
      if (actions.includes(`"type":"${type}"`)) {
        diagnostics.push({ gravite: 'erreur', message: `la page « ${ecran.nom} » utilise « ${phrase} », qui n'est pas encore produit pour le site statique. Compile-la pour le web.`, ligne: ecran.ligne });
      }
    }
  }
  // Un lien vers une adresse externe à trous (« …?text={message} ») : pas encore écrit en JavaScript clair.
  for (const ecran of application.ecrans) {
    if (JSON.stringify(ecran.vue).includes('"externeValeur"')) {
      diagnostics.push({
        gravite: 'erreur',
        message: `la page « ${ecran.nom} » a un lien vers une adresse externe avec des {…}, qui n'est pas encore produit pour le site statique. Compile-la pour le web, ou utilise un bouton avec « rediriger vers ».`,
        ligne: ecran.ligne,
      });
    }
  }
  // Une vue native seule est déjà refusée (verifierComposantsSansWeb) ; un module demande une construction.
  for (const c of application.composantsExternes.filter((c) => c.module)) {
    diagnostics.push({
      gravite: 'erreur',
      ligne: c.ligne,
      message: `le module « ${c.nom} » ne peut pas être utilisé sur un site statique (--cible web --statique) : un tel site n'est pas construit (ni Vite ni npm), donc le module et ses paquets ne seraient pas emballés, et la page redessine ses éléments sans le garder. Compile pour le web (« --cible web »), ou écris ce bloc en Humalis.`,
    });
  }
  // « avec deplacement » : pas encore écrit en JavaScript clair pour le site statique.
  const deplacee = [...application.ecrans, ...application.composants].flatMap((e) => boucles(e.vue)).find((b) => b.deplacement);
  if (deplacee) {
    diagnostics.push({
      gravite: 'erreur',
      ligne: deplacee.ligne,
      message: '« avec deplacement » ne peut pas encore être produit pour le site statique : compile pour le web, le bureau, Apple ou Android, ou retire « avec deplacement ».',
    });
  }
  for (const c of application.composants) {
    if (c.etat.length > 0 || c.gestionnaires.length > 0 || gestionnairesDe(c.vue).length > 0 || JSON.stringify(c.vue).includes('"genre":"champ"')) {
      diagnostics.push({
        gravite: 'erreur',
        ligne: c.ligne,
        message: `sur un site statique (--cible web --statique), le composant « ${c.nom} » ne peut pas encore avoir ses propres variables, champs ou événements : garde-les dans la page qui l'utilise, ou compile pour le web.`,
      });
    }
  }
  return diagnostics.sort((a, b) => a.ligne - b.ligne);
}

/** Les boucles de la vue, imbriquées comprises. */
function boucles(noeuds: NoeudVue[]): Extract<NoeudVue, { type: 'repetition' }>[] {
  return noeuds.flatMap((n) =>
    n.type === 'repetition'
      ? [n, ...boucles(n.corps)]
      : n.type === 'condition'
        ? [...boucles(n.alors), ...boucles(n.sinon)]
        : 'corps' in n && Array.isArray(n.corps)
          ? boucles(n.corps as NoeudVue[])
          : [],
  );
}

function gestionnairesDe(noeuds: NoeudVue[]): Gestionnaire[] {
  return noeuds.flatMap((n) =>
    n.type === 'condition'
      ? [...gestionnairesDe(n.alors), ...gestionnairesDe(n.sinon)]
      : n.type === 'repetition'
        ? [...n.gestionnaires, ...gestionnairesDe(n.corps)]
        : n.type === 'formulaire' || n.type === 'bloc' || n.type === 'fenetre'
          ? gestionnairesDe(n.corps)
          : [],
  );
}

export const MESSAGES_JS = `  // ─── Les messages (« afficher ») ────────────────────────────────────────

  /** Combien de temps reste un message, selon son genre. */
  const DUREES = { info: 4000, reussite: 4000, avertissement: 8000, erreur: 8000 };

  /** La fenêtre (« fenetre ») ouverte en modal, la plus récente : elle passe au-dessus de toute la page et rend le reste inerte. */
  function fenetreModale() {
    return [...document.querySelectorAll('dialog[open]')].filter((d) => d.matches(':modal')).pop() ?? null;
  }

  /** La zone des messages, gardée ici : un nouveau dessin de la page ne la perd pas, même posée dans une fenêtre. */
  let zoneDesMessages = null;

  /**
   * Une fenêtre ouverte cacherait la zone des messages, restée dans la page : la zone va dans la fenêtre le temps
   * qu'elle reste ouverte, puis revient en tête de la page. Appelée à chaque message et après chaque dessin.
   */
  function placerLesMessages() {
    zoneDesMessages ??= document.querySelector('.humalis-messages');
    const zone = zoneDesMessages;
    if (!zone) return null;
    const fenetre = fenetreModale();
    if (zone.parentElement !== (fenetre ?? document.body)) {
      if (fenetre) {
        fenetre.append(zone);
        fenetre.addEventListener('close', placerLesMessages, { once: true });
      } else document.body.prepend(zone);
    }
    return zone;
  }

  /**
   * Un message en haut de la page, lu par les lecteurs d'écran (« status »,
   * « alert » pour une erreur). Au plus trois à la fois ; chacun a un bouton
   * « Fermer » et ne disparaît pas tant que la souris ou le focus sont dessus.
   * options : { duree, persistant, action: { libelle, faire } } ; une fonction
   * seule est le bouton « Réessayer » d'une requête.
   * Le même message déjà à l'écran (même texte, même genre, même bouton) ne
   * s'empile pas : son délai repart de zéro, il porte un instant la classe
   * « humalis-message-repete » (que le CSS peut animer), et son texte est posé
   * à neuf pour que les lecteurs d'écran l'annoncent de nouveau.
   */
  function afficherMessage(texte, genre = 'info', options = {}) {
    const reglages = typeof options === 'function' ? { action: { libelle: 'Réessayer', faire: options }, duree: 12000 } : options;
    // Un message qui propose un bouton reste le temps de le lire et de cliquer (6 s) ; « pendant … » choisit la durée.
    const duree = reglages.persistant ? null : reglages.duree ?? (reglages.action ? 6000 : DUREES[genre]);
    const zone = placerLesMessages();
    const contenu = Array.isArray(texte) || texte instanceof Uint8Array ? texte.join(', ') : String(texte);
    const cle = \`\${genre}\n\${reglages.action ? reglages.action.libelle : ''}\n\${contenu}\`;
    const deja = zone && [...zone.children].find((m) => m.repeterHumalis && m.cleHumalis === cle);
    if (deja) return deja.repeterHumalis(duree, reglages.action);
    const message = document.createElement('li');
    message.className = \`humalis-message humalis-message-\${genre}\`;
    const ecrire = () => {
      const lu = document.createElement('span');
      lu.className = 'humalis-message-texte';
      lu.setAttribute('role', genre === 'erreur' ? 'alert' : 'status');
      lu.textContent = contenu;
      return lu;
    };
    let lu = ecrire();
    message.append(lu);
    let minuterie;
    let delai = duree;
    let action = reglages.action;
    let garde = false;
    let finRepete;
    const fermer = () => {
      clearTimeout(minuterie);
      clearTimeout(finRepete);
      message.remove();
    };
    const attendre = () => {
      clearTimeout(minuterie);
      if (delai !== null && !garde) minuterie = setTimeout(fermer, delai);
    };
    const bouton = (libelle, classe, faire) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.className = classe;
      element.textContent = libelle;
      element.addEventListener('click', faire);
      message.append(element);
      return element;
    };
    if (action) {
      bouton(action.libelle, 'humalis-message-action', () => {
        fermer();
        executer(action.faire);
      });
    }
    bouton('×', 'humalis-message-fermer', fermer).setAttribute('aria-label', 'Fermer le message');
    const finirRepete = () => {
      clearTimeout(finRepete);
      message.classList.remove('humalis-message-repete');
    };
    message.cleHumalis = cle;
    message.repeterHumalis = (nouveauDelai, nouvelleAction) => {
      delai = nouveauDelai;
      if (nouvelleAction) action = nouvelleAction;
      // Un nouveau nœud lu : « alert » et la zone « polite » l'annoncent, là où le même texte remis ne dirait rien.
      const neuf = ecrire();
      lu.replaceWith(neuf);
      lu = neuf;
      // La classe est retirée puis reposée : l'animation du CSS repart à chaque répétition. Elle reste une seconde
      // (une fin d'animation ne suffirait pas : celle de l'entrée du message, propre au site, la retirerait trop tôt).
      message.classList.remove('humalis-message-repete');
      void message.offsetWidth;
      message.classList.add('humalis-message-repete');
      clearTimeout(finRepete);
      finRepete = setTimeout(finirRepete, 1000);
      attendre();
    };
    // La souris ou le focus sur le message le gardent ; Échap le ferme. Un doigt ne « sort » jamais :
    // le toucher ne met pas en pause, sinon le message resterait affiché pour toujours.
    const garder = () => { garde = true; clearTimeout(minuterie); };
    const relacher = () => { garde = false; attendre(); };
    message.addEventListener('pointerenter', (evenement) => evenement.pointerType !== 'touch' && garder());
    message.addEventListener('pointerleave', (evenement) => evenement.pointerType !== 'touch' && relacher());
    message.addEventListener('focusin', garder);
    message.addEventListener('focusout', relacher);
    message.addEventListener('keydown', (evenement) => evenement.key === 'Escape' && fermer());
    zone.append(message);
    while (zone.children.length > 3) zone.firstElementChild.remove();
    attendre();
  }

`;

export const LISTES_JS = `  // ─── Les listes ─────────────────────────────────────────────────────────

  /** Retire la première valeur égale (« retirer … de … »), comme « est égal à » la compare ; la liste reste telle quelle sinon. */
  function retirerPremier(liste, valeur) {
    if (!Array.isArray(liste)) throw new TypeError('« retirer … de … » enlève une valeur d’une liste ; ce n’en est pas une.');
    const position = typeof valeur === 'object' && valeur !== null ? liste.findIndex((v) => egauxHumalis(v, valeur)) : liste.indexOf(valeur);
    return position === -1 ? liste : [...liste.slice(0, position), ...liste.slice(position + 1)];
  }

  /** « (nombre entier) », « rend nombre entier » : vérifié à l'exécution quand la compilation ne pouvait pas le voir. */
  function entierHumalis(valeur, ou) {
    if (typeof valeur === 'number' && Number.isInteger(valeur)) return valeur;
    throw new RangeError(\`\${ou} attend un nombre entier ; \${String(valeur).replace('.', ',')} n'en est pas un.\`);
  }

  /** « (nombre entre -90 et 90) », « rend nombre entre 0 et 100 » : vérifié à l'exécution. */
  function bornesHumalis(valeur, min, max, ou) {
    if (typeof valeur === 'number' && valeur >= min && valeur <= max) return valeur;
    const ecrit = (n) => String(n).replace('.', ',');
    throw new RangeError(\`\${ou} un nombre entre \${ecrit(min)} et \${ecrit(max)} ; \${ecrit(valeur)} n'y est pas.\`);
  }

  /** Le message d'une erreur, en français : un champ lu sur rien devient une phrase plutôt qu'une erreur JavaScript. */
  function raisonHumalis(erreur) {
    if (!(erreur instanceof Error)) return String(erreur);
    const rien = erreur instanceof TypeError ? /of (?:null|undefined) \\(reading '([^']*)'\\)/.exec(erreur.message) : null;
    if (rien) return \`« \${rien[1]} » ne se lit pas sur rien : la valeur est vide. Vérifiez-la avant avec « si … est different de rien : ».\`;
    return erreur.message;
  }

  /** Pourquoi une position ne convient pas à une liste : elle est vide, ou va de 1 à sa taille. */
  function positionRefusee(position, liste) {
    const taille = Array.isArray(liste) ? liste.length : 0;
    if (!Number.isInteger(position)) return \`« element \${position} de … » : la position est un nombre entier.\`;
    return \`« element \${position} de … » : \${taille === 0 ? 'la liste est vide' : \`la liste a \${taille} élément\${taille > 1 ? 's' : ''}, de la position 1 à \${taille}\`}.\`;
  }

  /** « element 3 de nombres » : l'élément à cette position (la première est 1) ; hors de la liste, une erreur qui le dit. */
  function elementHumalis(position, liste) {
    // Une seule soustraction et des comparaisons entières : la boucle la plus chargée reste rapide.
    const i = position - 1;
    if (typeof position === 'number' && (i | 0) === i && i >= 0 && liste != null && i < liste.length) return liste[i];
    throw new RangeError(positionRefusee(position, liste));
  }

  /** « changer element 3 de nombres par v » dans une page : une nouvelle liste, pour que la page voie le changement. */
  function avecElementHumalis(liste, position, valeur) {
    if (!(Number.isInteger(position) && position >= 1 && position <= liste?.length)) throw new RangeError(positionRefusee(position, liste));
    const copie = liste.slice();
    copie[position - 1] = valeur;
    return copie;
  }

  /** « changer element 3 de nombres par v » dans une fonction : la liste de la fonction change sur place. */
  function changerElementHumalis(liste, position, valeur) {
    const i = position - 1;
    if (typeof position === 'number' && (i | 0) === i && i >= 0 && liste != null && i < liste.length) liste[i] = valeur;
    else throw new RangeError(positionRefusee(position, liste));
  }

  /** Une liste reçue, recopiée avant d'être changée sur place : celle de l'appelant ne bouge pas. */
  function copieHumalis(liste) {
    if (Array.isArray(liste)) return liste.slice();
    // Un dictionnaire que la fonction change sur place : recopié lui aussi.
    return liste !== null && typeof liste === 'object' ? { ...liste } : liste;
  }

  /**
   * « trier » une liste de nombres : triée en natif par un tableau typé (Int32Array si ce sont des entiers, sinon
   * Float64Array), dix fois plus vite qu'avec un comparateur. Un élément qui n'est pas un nombre, NaN ou -0 : le tri
   * d'avant, (x, y) => x - y, pour garder exactement le même résultat.
   */
  function trierNombresHumalis(liste, decroissant) {
    const copie = [...liste];
    const n = copie.length;
    let entiers = true;
    for (let i = 0; i < n; i++) {
      const x = copie[i];
      if (typeof x !== 'number' || x !== x || (x === 0 && 1 / x < 0)) return copie.sort(decroissant ? (x, y) => y - x : (x, y) => x - y);
      if (entiers && (x | 0) !== x) entiers = false;
    }
    const triee = entiers ? new Int32Array(copie).sort() : new Float64Array(copie).sort();
    if (decroissant) triee.reverse();
    for (let i = 0; i < n; i++) copie[i] = triee[i];
    return copie;
  }

  /** « liste de 10 fois 0 » : n fois la même valeur. */
  function listeHumalis(nombre, valeur) {
    if (!Number.isInteger(nombre) || nombre < 0) throw new RangeError(\`« liste de \${nombre} fois … » : le nombre d'éléments est un entier, zéro ou plus.\`);
    const liste = [];
    for (let i = 0; i < nombre; i++) liste.push(valeur);
    return liste;
  }

  /** « racine de x » : un nombre négatif n'a pas de racine. */
  function racineHumalis(nombre) {
    if (nombre < 0) throw new RangeError(\`« racine de \${nombre} » : un nombre négatif n'a pas de racine.\`);
    return Math.sqrt(nombre);
  }

  /** « reste de a par b » : le signe suit celui de a. */
  function resteHumalis(nombre, diviseur) {
    if (diviseur === 0) throw new RangeError(\`« reste de \${nombre} par 0 » : on ne divise pas par zéro.\`);
    return nombre % diviseur;
  }

  /** « quotient de a par b » : la division entière, arrondie vers zéro. */
  function quotientHumalis(nombre, diviseur) {
    if (diviseur === 0) throw new RangeError(\`« quotient de \${nombre} par 0 » : on ne divise pas par zéro.\`);
    return Math.trunc(nombre / diviseur);
  }

  /** « grouper produits par categorie » : un groupe par valeur de la clé, dans l'ordre d'apparition. */
  function grouper(liste, cle) {
    const groupes = [];
    for (const element of liste) {
      const nom = cle(element);
      const groupe = groupes.find((g) => g.nom === nom);
      if (groupe) groupe.elements.push(element);
      else groupes.push({ nom, elements: [element] });
    }
    return groupes;
  }

`;

export const STOCKAGE_JS = `  // ─── Ce qui est gardé dans le navigateur ────────────────────────────────
  // Partagé entre les pages : sessionStorage, le temps de la visite.
  // Mémorisé : localStorage, gardé au retour du visiteur.
  // Si le stockage est absent ou interdit, la valeur actuelle sert.

  function lireDans(stockage, cle, actuelle) {
    try {
      const gardee = stockage().getItem(cle);
      return gardee === null ? actuelle : JSON.parse(gardee);
    } catch {
      return actuelle;
    }
  }

  function garderDans(stockage, cle, valeur) {
    try {
      stockage().setItem(cle, JSON.stringify(valeur));
    } catch {
      // Stockage plein ou interdit : la valeur reste dans la page.
    }
  }

  const lirePartage = (cle, actuelle) => lireDans(() => sessionStorage, cle, actuelle);
  const garderPartage = (cle, valeur) => garderDans(() => sessionStorage, cle, valeur);
  const lireMemoire = (cle, actuelle) => lireDans(() => localStorage, cle, actuelle);
  const garderMemoire = (cle, valeur) => garderDans(() => localStorage, cle, valeur);
`;

/** humalis/humalis.js : les outils communs des pages, en JavaScript écrit en clair. */
function humalisJs(
  source: string,
  pages: Map<string, string>,
  serveur: boolean,
  session: boolean,
  theme?: string,
  elements?: UsageElements,
  langues?: LangueRI[],
  interactions = { pressePapier: false, fenetres: false, questions: false, bas: false, gestes: false, largeurs: false },
  /** La vérification des limites avant l'envoi (codeAvantEnvoi), quand la page parle à un serveur. */
  avantEnvoi = '',
  clesSession: { privees: string[]; personnelles: string[] } = { privees: [], personnelles: [] },
): string {
  const tablePages = [...pages].map(([nom, fichier]) => `    ${chaine(nom)}: ${chaine(fichier)},`).join('\n');
  const exportes = [
    'creer',
    'demarrer',
    'afficherMessage',
    'planifier',
    'mouvementReduit',
    'themeSombre',
    'themeAutomatique',
    'horsLigne',
    'derniereLecture',
    'cliquer',
    'focaliser',
    'retirerPremier',
    ...NOMS_GENERALISTE,
    'elementHumalis',
    'fichierColle',
    'raisonHumalis',
    'entierHumalis',
    'bornesHumalis',
    'avecElementHumalis',
    'changerElementHumalis',
    'copieHumalis',
    'listeHumalis',
    'trierNombresHumalis',
    'racineHumalis',
    'resteHumalis',
    'quotientHumalis',
    'grouper',
    'formaterNombre',
    'formaterDate',
    'formaterArgent',
    'accorder',
    'formaterTaille',
    'dateDuJour',
    'maintenant',
    'decalerDate',
    'joursEntre',
    'jourLocal',
    'formaterDepuis',
    'formaterDateLongue',
    'formaterEnLettres',
    'avecMajuscule',
    'initialesDe',
    'adresseDe',
    'adresseDuLien',
    'imageDuSite',
    'suivreLignes',
    'lirePartage',
    'garderPartage',
    'lireMemoire',
    'garderMemoire',
    ...(theme !== undefined ? ['definirTheme'] : []),
    ...(langues ? ['t', 'langue', 'changerLangue', 'langueAutomatique'] : []),
    ...(elements ? exportsElements(elements) : []),
    ...(interactions.pressePapier ? ['copier', 'partager', 'telechargerCsv'] : []),
    ...(interactions.gestes ? ['glisserHumalis', 'zoomHumalis'] : []),
    ...(interactions.largeurs ? ['largeurReglable'] : []),
    ...(interactions.fenetres ? ['fenetre'] : []),
    ...(interactions.questions ? ['confirmer'] : []),
    ...(serveur ? ['serveur', 'derniereRequete'] : []),
    ...(session ? ['utilisateur'] : []),
  ];
  return `// Produit par Humalis depuis ${enCommentaire(source)} : les outils communs des pages.
// Du JavaScript écrit en clair, sans bibliothèque : on peut le reprendre à
// la main. Un seul nom global, « humalis » ; chaque page prend ce qu'il lui
// faut (const { creer } = humalis;).
'use strict';

const humalis = (() => {
${serveur || session ? `  /** Chaque appel porte la langue de la page (Accept-Language) : les messages du serveur arrivent dans la langue affichée. */
  const fetch = (url, options = {}) => {
    const entetes = new Headers(options.headers);
    if (!entetes.has('Accept-Language')) entetes.set('Accept-Language', document.documentElement.lang || 'fr');
    return globalThis.fetch(url, { ...options, headers: entetes });
  };
  /**
   * L'adresse du serveur Humalis (« --cible serveur ») : la même origine par
   * défaut. Si le serveur est ailleurs, écrivez-la ici ('https://api.exemple.cd').
   */
  const ADRESSE_SERVEUR = '';

${avantEnvoi}
` : ''}  /** Le fichier de chaque page (« rediriger vers » une page connue par son nom). */
  const PAGES = {
${tablePages}
  };

  // ─── Les éléments ───────────────────────────────────────────────────────

  /**
   * Crée un élément : creer('p', { class: 'note' }, 'Bonjour').
   * Le texte passe par des nœuds texte et les attributs par setAttribute,
   * jamais comme du HTML : une valeur ne peut pas devenir une balise.
   * onclick, onmouseenter : la page est redessinée après le gestionnaire.
   * oninput : le gestionnaire ; la page n'est redessinée que si elle lit un champ ailleurs que dans sa saisie.
   */
  function creer(balise, attributs, ...enfants) {
    const element = document.createElement(balise);
    for (const [nom, valeur] of Object.entries(attributs)) {
      // « ecrit dans », « arrete d'ecrire dans » : posés après la saisie de la valeur, plus bas.
      if (nom === 'onfrappe' || nom === 'onpause' || nom === 'oncollage') continue;
      // « arrive en bas de » : la sentinelle garde sa fonction, observée après chaque dessin.
      if (nom === 'onbas') {
        element.humalisBas = valeur;
        continue;
      }
      if (valeur === undefined || valeur === null || valeur === false) continue;
      // La valeur d'une option ou d'un bouton radio est un attribut ; celle d'une saisie, ce qui y est écrit.
      if (nom === 'value' && (balise === 'option' || attributs.type === 'radio')) element.setAttribute('value', String(valeur));
      else if (nom === 'value') element.value = String(valeur);
      else if (nom === 'oninput') {
        element.addEventListener('input', (evenement) => {
          valeur(evenement);
          if (page?.suivreSaisie) actualiserLaSaisie(evenement);
        });
        // Une lettre composée (accents, chinois…) : la page suit une fois la lettre finie.
        element.addEventListener('compositionend', (evenement) => { if (page?.suivreSaisie) actualiserLaSaisie(evenement); });
      }
      // Un formulaire s'envoie sans recharger la page.
      else if (nom === 'onsubmit') {
        element.addEventListener('submit', (evenement) => {
          evenement.preventDefault();
          // Envoyé, un mot de passe montré se cache de nouveau.
          for (const oeil of element.querySelectorAll('.humalis-mot-de-passe-oeil[aria-pressed="true"]')) oeil.click();
          executer(valeur);
        });
      }
      else if (nom.startsWith('on')) element.addEventListener(nom.slice(2), () => executer(valeur));
      // Une adresse venue d'une variable ne lance jamais de code : « javascript: », « vbscript: » et « data: » (hors média sur src/poster) n'ont pas d'adresse.
      else if (['src', 'href', 'poster', 'action', 'formaction'].includes(nom)) {
        const serree = String(valeur).split('').filter((c) => c > ' ').join('').toLowerCase();
        if (serree.startsWith('javascript:') || serree.startsWith('vbscript:') || (serree.startsWith('data:') && ((nom !== 'src' && nom !== 'poster') || !/^data:(?:image|audio|video)\\//.test(serree)))) continue;
        element.setAttribute(nom, String(valeur));
      }
      else element.setAttribute(nom, String(valeur));
    }
    for (const enfant of enfants) element.append(enfant instanceof Node ? enfant : String(enfant));
    if (attributs.onfrappe) element.addEventListener('input', () => executer(attributs.onfrappe));
    if (attributs.onpause) ecouterLaPause(element, attributs.onpause);
    if (attributs.oncollage) ecouterLeCollage(element, attributs.oncollage);
    return element;
  }

  /**
   * « quand l'utilisateur arrete d'ecrire dans … » : quand rien n'a été tapé
   * pendant la pause ; la touche Entrée n'attend pas.
   */
  function ecouterLaPause(element, { faire, millisecondes }) {
    let attente;
    element.addEventListener('input', () => {
      clearTimeout(attente);
      attente = setTimeout(() => executer(faire), millisecondes);
    });
    element.addEventListener('keydown', (evenement) => {
      if (evenement.key !== 'Enter') return;
      clearTimeout(attente);
      executer(faire);
    });
  }

  /** Le fichier que la personne vient de coller : lu tout de suite par l'événement, avant toute attente. */
  let colle = null;
  function fichierColle() {
    return colle;
  }

  /**
   * « quand l'utilisateur colle un fichier dans … » : un tour par fichier. Un texte collé reste un collage ordinaire, même
   * quand une image l'accompagne (un tableur copie les deux) : c'est le texte que la personne attend dans le champ.
   */
  function ecouterLeCollage(el, faire) {
    el.addEventListener('paste', async (evenement) => {
      const fichiers = [...(evenement.clipboardData?.files ?? [])];
      const ecrit = evenement.clipboardData?.getData('text/plain').trim() ?? '';
      // Un fichier copié dans le gestionnaire de fichiers porte aussi son nom en texte.
      if (fichiers.length === 0 || (ecrit !== '' && ecrit.split(/\\r?\\n/).join() !== fichiers.map((f) => f.name).join())) return;
      evenement.preventDefault();
      for (const f of fichiers) {
        const mime = f.type || 'application/octet-stream';
        const image = mime.startsWith('image/');
        const apercu = ['image', 'audio', 'video'].includes(mime.split('/')[0]) ? URL.createObjectURL(f) : null;
        const choisi = { nom: f.name || 'fichier', taille: f.size, type: image ? 'image' : 'fichier', mime, apercu, brut: f, ...(image ? { octets: new Uint8Array(await f.arrayBuffer()) } : {}) };
        await executer(() => {
          colle = choisi;
          return faire();
        });
      }
    });
  }

  // ─── La page ────────────────────────────────────────────────────────────

  /** Ce que la page a donné à demarrer() : dessiner, relire, garder. */
  let page = null;

  /** Démarre la page : relit ce qui est gardé, la dessine, puis lance « quand la page se charge ». */
  function demarrer(options) {
    page = options;
    page.relire?.();
    actualiser();
    // Un retour arrière peut remettre la page depuis le cache du navigateur :
    // on relit ce qui a pu changer sur une autre page (le panier).
    addEventListener('pageshow', (evenement) => {
      if (!evenement.persisted) return;
      page.relire?.();
      actualiser();
${session ? "      if (page.session) {\n        document.querySelector('main')?.setAttribute('hidden', '');\n        relireSession().finally(() => {\n          document.querySelector('main')?.removeAttribute('hidden');\n          actualiser();\n        });\n      }\n" : ''}    });
    if (page.raccourcis) document.addEventListener('keydown', ecouterLesRaccourcis);
    addEventListener('pagehide', () => {
      page.garder?.();
      // Plus rien ne tourne quand on quitte la page.
      for (const annuler of [...minuteriesEnCours]) annuler();
      for (const m of page.minuteries ?? []) m.annuler = undefined;
    });
${
  session
    ? '    // Le chargement attend de savoir qui est connecté (/auth/me).\n' +
      '    const sessionLue = page.session ? relireSession().then(actualiser) : Promise.resolve();\n' +
      '    if (page.auChargement) sessionLue.then(() => executer(page.auChargement));'
    : '    if (page.auChargement) executer(page.auChargement);'
}
  }

  /** Un événement : le gestionnaire, puis la page redessinée (même s'il a échoué). */
  async function executer(gestionnaire) {
    try {
      await gestionnaire();
    } catch (erreur) {
      // Signalée comme une erreur non rattrapée : la console et « quand une erreur arrive » la voient.
      if (typeof reportError === 'function') reportError(erreur);
      else console.error(erreur);
    } finally {
      actualiser();
    }
  }

  /**
   * Pendant la saisie, ce que la page montre du champ se redessine autour de lui : le champ lui-même reste en place, avec son
   * curseur et ce qui y est tapé.
   */
  function actualiserLaSaisie(evenement) {
    if (evenement.isComposing) return;
    const champ = evenement.target;
    const saisies = () => [...document.querySelectorAll('main input, main select, main textarea')];
    const rang = saisies().indexOf(champ);
    if (rang < 0) return;
    const repere = champ.getAttribute('data-humalis');
    const place = repere ? saisies().filter((s) => s.getAttribute('data-humalis') === repere).indexOf(champ) : -1;
    let debut = null, fin = null;
    // Certaines saisies (nombre, email) n'ont pas de curseur à lire.
    try { debut = champ.selectionStart; fin = champ.selectionEnd; } catch {}
    actualiser();
    const nouveau = repere ? saisies().filter((s) => s.getAttribute('data-humalis') === repere)[place] : saisies()[rang];
    if (!nouveau) return;
    nouveau.replaceWith(champ);
    champ.focus();
    if (debut !== null) try { champ.setSelectionRange(debut, fin); } catch {}
  }

  /**
   * Les lignes d'un « pour chaque » qui contient des champs, avec leur identité : une ligne garde la sienne quand la liste change
   * autour d'elle, et quand un événement change son contenu. champs : [[valeurs par ligne, valeur de départ], …].
   */
  function suivreLignes(champs) {
    const gardees = new Map();
    let dernier = 0;
    const contenuDe = (v) => (v !== null && typeof v === 'object' ? (v.id !== undefined && v.id !== null ? 'i' + v.id : 'o' + JSON.stringify(v)) : 'p' + typeof v + v);
    return (liste, dans = '') => {
      const contenus = liste.map(contenuDe), avant = gardees.get(dans) ?? [];
      const cles = [], libres = new Set(avant.keys());
      contenus.forEach((contenu, i) => {
        const place = [...libres].find((j) => avant[j].contenu === contenu);
        if (place === undefined) return;
        cles[i] = avant[place].cle;
        libres.delete(place);
      });
      contenus.forEach((contenu, i) => {
        // Une fiche modifiée sur place. Un autre identifiant, un autre texte ou un autre nombre est une autre ligne.
        if (cles[i] === undefined && avant.length === contenus.length && libres.has(i) && contenu[0] === 'o' && avant[i].contenu[0] === 'o') cles[i] = avant[i].cle;
        if (cles[i] !== undefined) return;
        cles[i] = dans + ++dernier + '/';
        for (const [valeurs, depart] of champs) valeurs[cles[i]] = depart;
      });
      gardees.set(dans, contenus.map((contenu, i) => ({ contenu, cle: cles[i] })));
      return liste.map((v, i) => [v, cles[i]]);
    };
  }

  /** Garde l'état, puis redessine la page ; l'élément qui avait le focus le retrouve. */
  function actualiser() {
    if (!page) return;
    page.garder?.();
    const actif = document.activeElement;
    const repere = actif?.getAttribute('data-humalis');
    const selecteur = repere ? \`[data-humalis="\${CSS.escape(repere)}"]\` : '';
    const rang = repere ? [...document.querySelectorAll(selecteur)].indexOf(actif) : -1;
    document.querySelector('main').replaceChildren(...page.dessiner());
    reglerMinuteries();
${interactions.bas ? '    observerLeBas();\n' : ''}
${interactions.fenetres ? '    const retour = ouvrirLesFenetres(repere);\n' : ''}
${elements?.fil ? '    suivreLesFils();\n' : ''}${elements?.carrousel ? '    activerCarrousels();\n' : ''}${elements?.motDePasse ? '    activerMotsDePasse();\n' : ''}${elements?.zoneCode ? '    activerZonesDeCode();\n' : ''}${elements?.vueDocument ? '    activerVuesDocument();\n' : ''}${elements?.verification ? '    activerVerificationsHumaines();\n' : ''}    if (repere) document.querySelectorAll(selecteur)[rang]?.focus();
${interactions.fenetres ? '    // Une fenêtre fermée rend le focus à ce qui l’avait ouverte.\n    if (retour && (!document.activeElement || document.activeElement === document.body)) retour.focus();\n' : ''}
    // L'onglet suit le premier titre affiché, même calculé (« titre plat.nom »).
    const titre = document.querySelector('main h1')?.textContent?.trim();
    if (titre) document.title = titre;
  }

  // ─── Les raccourcis clavier (« appuie sur », « avec raccourci ») ──────────

  /** Le nom de la touche dans Humalis (« entree ») → event.key du navigateur, en minuscules. */
  const TOUCHES = {
    entree: 'enter', echap: 'escape', espace: ' ', tab: 'tab', suppr: 'delete', retour: 'backspace',
    haut: 'arrowup', bas: 'arrowdown', gauche: 'arrowleft', droite: 'arrowright', debut: 'home', fin: 'end', plus: '+', moins: '-',
  };

  /** Vrai si la touche pressée correspond (« controle+k ») ; « controle » vaut Ctrl, ou ⌘ sur Mac. */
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

  /**
   * Un seul écouteur pour les raccourcis de la page. Une touche imprimable
   * seule ne compte pas dans un champ ; une fenêtre ouverte ne laisse passer
   * qu'Échap et ses propres raccourcis ; jamais une touche répétée.
   */
  function ecouterLesRaccourcis(evenement) {
    // Un champ rempli par le navigateur envoie une frappe sans nom de touche.
      if (evenement.repeat || evenement.isComposing || !evenement.key) return;
    const actif = document.activeElement;
    for (const [touches, faire, dans] of page.raccourcis) {
      if (!correspond(evenement, touches)) continue;
      if (dans !== undefined && !actif?.closest(\`[data-humalis="\${CSS.escape(dans)}"]\`)) continue;
      const saisie = actif?.matches?.('input, textarea, select, [contenteditable]');
      if (dans === undefined && !touches.includes('+') && evenement.key.length === 1 && saisie) continue;
      const fenetre = document.querySelector('dialog[open]');
      if (fenetre && touches !== 'echap' && !fenetre.contains(actif)) continue;
      evenement.preventDefault();
      executer(faire);
      return;
    }
  }

  /** « avec raccourci » sur un bouton ou un lien : la touche le clique. */
  function cliquer(id) {
    document.querySelector(\`[data-humalis="\${CSS.escape(id)}"]\`)?.click();
  }

  /** « avec raccourci » sur un champ : la touche met le focus dedans. */
  function focaliser(id) {
    document.querySelector(\`[data-humalis="\${CSS.escape(id)}"]\`)?.focus();
  }

  // ─── Les minuteries (« apres », « toutes les ») ─────────────────────────

  /** Les minuteries en cours : toutes annulées quand on quitte la page. */
  const minuteriesEnCours = new Set();

  /**
   * Lance une minuterie : une fois après le délai, ou à chaque délai avec
   * « repete ». Chaque tour redessine la page. Un tour qui attend encore (une
   * requête) n'est pas relancé ; un onglet caché ne compte pas ses tours, et
   * les tours manqués ne sont pas rattrapés. « tantQue » est relu à chaque
   * tour. Rend la fonction qui l'annule.
   */
  function planifier(faire, millisecondes, options = {}) {
    let occupe = false;
    let id;
    const annuler = () => {
      clearInterval(id);
      clearTimeout(id);
      minuteriesEnCours.delete(annuler);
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
    minuteriesEnCours.add(annuler);
    return annuler;
  }

  /** « mouvement est reduit » : la personne a demandé à son système de réduire les animations. */
  const animationsReduites = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const mouvementReduit = () => animationsReduites?.matches ?? false;
  // Le réglage change pendant la visite : la page est redessinée.
  animationsReduites?.addEventListener('change', () => actualiser());

  /** « theme est sombre » : le thème affiché (choix du visiteur ou du projet, sinon le système). */
  const schemaSombre = globalThis.matchMedia?.('(prefers-color-scheme: dark)');
  const themeSombre = () => {
    const choisi = document.documentElement.dataset.theme;
    return choisi ? choisi === 'sombre' : (schemaSombre?.matches ?? false);
  };
  schemaSombre?.addEventListener('change', () => actualiser());
  /** « theme est automatique » : ni le visiteur ni le projet n'a fixé le thème, il suit celui du système. */
  const themeAutomatique = () => !document.documentElement.dataset.theme;
  /** « hors ligne » : ce que dit le navigateur. Rien n'est lu avec un compte ici : « derniere lecture » reste sans valeur. */
  const horsLigne = () => globalThis.navigator?.onLine === false;
  const derniereLecture = () => null;
  for (const nom of ['online', 'offline']) globalThis.addEventListener?.(nom, () => actualiser());

  /** Les minuteries de la page existent tant que leur condition est vraie ; « arreter » les arrête pour de bon. */
  function reglerMinuteries() {
    for (const m of page.minuteries ?? []) {
      const voulue = !m.arretee && (m.actif ? m.actif() : true);
      if (voulue && !m.annuler) {
        m.annuler = planifier((arreter) => {
          // « apres … » ne passe qu'une fois, même après un retour sur la page.
          if (!m.repete) m.arretee = true;
          return m.faire(() => {
            m.arretee = true;
            arreter();
          });
        }, m.millisecondes(), { repete: m.repete });
      } else if (!voulue && m.annuler) {
        m.annuler();
        m.annuler = undefined;
      }
    }
  }

  /**
   * « rediriger vers variable » : une adresse https, http, mailto ou tel telle quelle ; un autre schéma
   * (javascript:…) est refusé ; le reste est une page du site, comme sur le web.
   */
  function adresseDe(nom) {
    const texte = String(nom ?? '').replace(/^[\\u0000- ]+|[\\u0000- ]+$|[\\t\\n\\r]/g, '');
    const schema = /^([a-z][a-z0-9+.-]*):/i.exec(texte)?.[1]?.toLowerCase();
    if (schema !== undefined) {
      if (['http', 'https', 'mailto', 'tel'].includes(schema)) return texte;
      console.error('Adresse refusée : ' + schema);
      return undefined;
    }
    return PAGES[texte] ?? \`\${texte.replace(/^\\/+/, '')}.html\`;
  }

  /**
   * « lien … vers site » : https, http, mailto et tel tels quels ; un autre schéma (javascript:…) n'a pas
   * d'adresse ; le reste est une page du site (son fichier, ou l'adresse écrite si elle en a déjà la forme).
   */
${ADRESSE_DU_LIEN_STATIQUE}
  /** Le chemin d'une image lu dans une variable ou les données : une adresse reste telle quelle, un chemin local part de la racine du site. */
${IMAGE_DU_SITE_STATIQUE}
${MESSAGES_JS}${LISTES_JS}${GENERALISTE_JS}  // ─── Le format français ───────────────────────────────────

${langues ? FORMAT_JS_LANGUES : FORMAT_JS}
${TAILLE_JS}
${DATES_JS}
${FORMES_TEXTE_JS}
${STOCKAGE_JS}${theme !== undefined ? themeJs(theme) : ''}${langues ? langueJs(langues) : ''}${elements ? elementsJs(elements) : ''}${interactions.pressePapier ? PRESSE_PAPIER_JS : ''}${interactions.bas ? BAS_JS : ''}${interactions.gestes ? gestesJs((faire) => `executer(${faire})`) : ''}${interactions.largeurs ? largeurJs('(n) => executer(() => ecrire(n))') : ''}${interactions.fenetres ? FENETRES_JS : ''}${interactions.questions ? QUESTIONS_JS : ''}${serveur || session ? SERVEUR_JS : ''}${session ? SESSION_JS.replace('CLES_PRIVEES_STATIQUE', JSON.stringify(clesSession.privees)).replace('CLES_PERSONNELLES_STATIQUE', JSON.stringify(clesSession.personnelles)) : ''}
  return { ${exportes.join(', ')} };
})();
`;
}

export const PRESSE_PAPIER_JS = `
  // ─── Copier et partager ─────────────────────────────────────────────────

  /**
   * Met un texte dans le presse-papier. Vrai si c'est fait. Sans l'API du
   * navigateur (page ouverte depuis le disque, vieux Safari), une zone de
   * texte cachée et la commande « copier » prennent le relais.
   */
  async function copierTexte(texte) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texte);
        return true;
      }
    } catch {
      // Refusé : on essaie l'autre moyen.
    }
    const zone = document.createElement('textarea');
    zone.value = texte;
    zone.setAttribute('readonly', '');
    zone.style.position = 'fixed';
    zone.style.opacity = '0';
    document.body.append(zone);
    zone.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      zone.remove();
    }
  }

  /** « copier » : le texte, puis un message qui dit si c'est fait (message null : « sans message »). */
  async function copier(texte, message = 'Copié') {
    const fait = await copierTexte(texte);
    if (message !== null) afficherMessage(fait ? message : 'Copie impossible.', fait ? 'info' : 'erreur');
    return fait;
  }

  /**
   * « partager » : la feuille de partage du système. Sans elle (Firefox sur
   * ordinateur), le lien (ou le texte) est copié, et la personne le sait.
   * Fermer la feuille n'est pas une erreur.
   */
  async function partager({ texte, titre, adresse }) {
    const partage = { text: texte, ...(titre ? { title: titre } : {}), ...(adresse ? { url: adresse } : {}) };
    if (navigator.share && (navigator.canShare?.(partage) ?? true)) {
      try {
        await navigator.share(partage);
        return;
      } catch (erreur) {
        if (erreur?.name === 'AbortError') return;
      }
    }
    await copier(adresse ?? texte, adresse ? 'Lien copié : il ne reste qu’à le coller.' : 'Texte copié : il ne reste qu’à le coller.');
  }

  /**
   * « telecharger … en csv » : une ligne de titres (les champs), puis une ligne par élément. Le point-virgule et
   * le BOM font ouvrir le fichier correctement par Excel en français. Une valeur qui commence par = + - ou @
   * reçoit une apostrophe : le tableur ne la lira pas comme une formule. Un nombre ou un téléphone (« +33 6… ») reste
   * tel quel. La même règle partout : « en csv de », « telecharger … en csv », « ecrire t dans le fichier "….csv" ».
   */
  function texteCsv(liste) {
    const lignes = liste.map((e) => (e !== null && typeof e === 'object' && !Array.isArray(e) ? e : { valeur: e }));
    const champs = [...new Set(lignes.flatMap((l) => Object.keys(l)))];
    const cellule = (v) => {
      const lu = v === null || v === undefined ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'vrai' : 'faux') : typeof v === 'object' ? JSON.stringify(v) : String(v);
      const sur = typeof v === 'string' && /^[=+\\-@\\t\\r]/.test(lu) && !/^[+-]?[0-9 \\t\\n\\r   ().,-]+$/.test(lu) ? \`'\${lu}\` : lu;
      return /[;"\\n\\r]/.test(sur) ? \`"\${sur.replace(/"/g, '""')}"\` : sur;
    };
    return [champs.map(cellule), ...lignes.map((l) => champs.map((c) => cellule(l[c])))].map((l) => l.join(';')).join('\\r\\n');
  }

  async function telechargerCsv(liste, fichier) {
    const adresse = URL.createObjectURL(new Blob(['\\uFEFF' + texteCsv(liste)], { type: 'text/csv;charset=utf-8' }));
    const lien = document.createElement('a');
    lien.href = adresse;
    lien.download = fichier;
    document.body.append(lien);
    lien.click();
    lien.remove();
    setTimeout(() => URL.revokeObjectURL(adresse), 1000);
  }
`;

const BAS_JS = `
  // ─── Le défilement infini (« arrive en bas de ») ─────────────────────────

  let observateurDuBas;
  /** Un chargement à la fois ; trois chargements de suite qui n'ont rien ajouté arrêtent l'observation (le bouton reste). */
  let chargementDuBas = false;
  let sansEffet = 0;
  let hauteurAvant = 0;

  /** Après chaque dessin : la suite se charge quand le bas du bloc approche (400 pixels avant). */
  function observerLeBas() {
    observateurDuBas?.disconnect();
    const sentinelles = [...document.querySelectorAll('main .humalis-sentinelle')].filter((s) => s.humalisBas);
    if (sentinelles.length === 0 || typeof IntersectionObserver === 'undefined' || sansEffet >= 3) return;
    observateurDuBas = new IntersectionObserver((entrees) => {
      for (const entree of entrees) {
        if (!entree.isIntersecting || chargementDuBas) continue;
        chargementDuBas = true;
        const hauteur = document.querySelector('main').scrollHeight;
        sansEffet = hauteur > hauteurAvant ? 0 : sansEffet + 1;
        hauteurAvant = hauteur;
        executer(entree.target.humalisBas).finally(() => {
          chargementDuBas = false;
        });
      }
    }, { rootMargin: '400px' });
    for (const sentinelle of sentinelles) observateurDuBas.observe(sentinelle);
  }

`;

const FENETRES_JS = `
  // ─── Les fenêtres (« fenetre "…" : ») ───────────────────────────────────

  /**
   * Une fenêtre par-dessus la page : la balise <dialog> du navigateur garde
   * le focus dedans et rend le reste de la page inerte. Échap, la croix ou un
   * clic à côté la ferment, sauf si elle est obligatoire (la croix reste).
   */
  /** Chaque fenêtre dessinée pendant ce dessin : un composant répété a des identifiants uniques (« -2 », « -3 »…). */
  const exemplairesDeFenetre = new Map();
  function fenetre(id, { titre, description, obligatoire, classes, ouverte, fermer }, ...enfants) {
    const croix = creer('button', { type: 'button', class: 'humalis-fenetre-fermer', 'aria-label': 'Fermer', onclick: fermer }, '×');
    if (exemplairesDeFenetre.size === 0) queueMicrotask(() => exemplairesDeFenetre.clear());
    const rang = (exemplairesDeFenetre.get(id) ?? 0) + 1;
    exemplairesDeFenetre.set(id, rang);
    const unique = rang > 1 ? \`\${id}-\${rang}\` : id;
    const entete = [creer('h2', { id: \`\${unique}-titre\` }, titre), ...(description ? [creer('p', { id: \`\${unique}-description\` }, description)] : [])];
    const dialogue = creer(
      'dialog',
      { 'data-humalis': id, class: classes ? \`humalis-fenetre \${classes}\` : 'humalis-fenetre', 'aria-labelledby': \`\${unique}-titre\`, 'aria-describedby': description ? \`\${unique}-description\` : undefined },
      creer('div', { class: 'humalis-fenetre-contenu' }, ...entete, ...enfants, croix),
    );
    dialogue.humalisOuverte = ouverte;
    dialogue.addEventListener('cancel', (evenement) => {
      evenement.preventDefault();
      if (!obligatoire) executer(fermer);
    });
    dialogue.addEventListener('click', (evenement) => {
      if (evenement.target === dialogue && !obligatoire) executer(fermer);
    });
    return dialogue;
  }

  /** Pour chaque fenêtre ouverte : l'élément qui avait le focus quand elle s'est ouverte. */
  const retours = new Map();

  /**
   * Après chaque dessin : les fenêtres ouvertes le sont pour de bon
   * (showModal). Rend l'élément qui doit retrouver le focus si une fenêtre
   * vient de se fermer.
   */
  function ouvrirLesFenetres(repere) {
    const ouvertes = new Set();
    for (const dialogue of document.querySelectorAll('main dialog')) {
      if (!dialogue.humalisOuverte) continue;
      const id = dialogue.getAttribute('data-humalis');
      ouvertes.add(id);
      if (!retours.has(id)) retours.set(id, repere);
      // Un très vieux navigateur sans showModal : la fenêtre s'ouvre, sans garder le focus.
      if (typeof dialogue.showModal === 'function') dialogue.showModal();
      else dialogue.setAttribute('open', '');
    }
    document.documentElement.classList.toggle('humalis-fenetre-ouverte', ouvertes.size > 0);
    // Le dessin a remplacé les fenêtres : la zone des messages retrouve la fenêtre ouverte, ou la page.
    placerLesMessages();
    for (const [id, ouvreur] of retours) {
      if (ouvertes.has(id)) continue;
      retours.delete(id);
      if (ouvreur) return document.querySelector(\`[data-humalis="\${CSS.escape(ouvreur)}"]\`);
    }
    return null;
  }
`;

export const QUESTIONS_JS = `
  // ─── Les questions (« confirmer ») ──────────────────────────────────────

  /**
   * « confirmer » : une question, deux boutons. Rend vrai si la personne
   * répond oui ; non, Échap ou un clic à côté rendent faux. Le focus part sur
   * le bouton qui annule (le choix sûr) et revient ensuite là où il était.
   * La question aide la personne : elle ne protège rien, le serveur vérifie
   * toujours ce qu'on lui demande.
   */
  function confirmer(question, boutons = {}) {
    return new Promise((repondre) => {
      const avant = document.activeElement;
      const dialogue = document.createElement('dialog');
      dialogue.className = 'humalis-fenetre humalis-confirmation';
      dialogue.setAttribute('role', 'alertdialog');
      const texte = document.createElement('p');
      texte.id = 'humalis-question';
      texte.className = 'humalis-confirmation-question';
      texte.textContent = question;
      dialogue.setAttribute('aria-labelledby', texte.id);
      const choix = document.createElement('div');
      choix.className = 'humalis-confirmation-boutons';
      let fini = false;
      const fermer = (reponse) => {
        if (fini) return;
        fini = true;
        dialogue.close();
        dialogue.remove();
        avant?.focus?.();
        repondre(reponse);
      };
      const bouton = (libelle, classe, reponse) => {
        const element = document.createElement('button');
        element.type = 'button';
        element.className = classe;
        element.textContent = libelle;
        element.addEventListener('click', () => fermer(reponse));
        choix.append(element);
        return element;
      };
      const non = bouton(boutons.non ?? 'Non', 'humalis-confirmation-non', false);
      bouton(boutons.oui ?? 'Oui', 'humalis-confirmation-oui', true);
      dialogue.append(texte, choix);
      dialogue.addEventListener('cancel', (evenement) => {
        evenement.preventDefault();
        fermer(false);
      });
      dialogue.addEventListener('click', (evenement) => {
        if (evenement.target === dialogue) fermer(false);
      });
      document.body.append(dialogue);
      if (typeof dialogue.showModal === 'function') dialogue.showModal();
      else dialogue.setAttribute('open', '');
      non.focus();
    });
  }
`;

export const SERVEUR_JS = `
  // ─── Le serveur (« envoyer requete ») ───────────────────────────────────

  /** Les en-têtes d'un envoi : le jeton CSRF que pose @astratra/security (cookie astratra_csrf). */
  function entetes(enPlus = {}) {
    const entetes = new Headers({ 'Content-Type': 'application/json', ...enPlus });
    const jeton = jetonCsrf();
    if (jeton) entetes.set('x-csrf-token', jeton);
    return entetes;
  }
  function jetonCsrf() {
    for (const [, brut] of document.cookie.matchAll(/(?:^|; )astratra_csrf=([^;]*)/g)) {
      try { const v = decodeURIComponent(brut); if (v && /^[\\x20-\\x7e]+$/.test(v)) return v; } catch {}
    }
    return undefined;
  }

  /**
   * Un envoi vers ce serveur. Le premier d'une visite part sans jeton CSRF : le serveur le refuse en donnant ce jeton,
   * et l'envoi repart une seule fois avec lui.
   */
  async function envoyerAvecJeton(url, options) {
    const premier = !jetonCsrf();
    const reponse = await fetch(url, options);
    if (reponse.status !== 403 || !premier || !jetonCsrf()) return reponse;
    const avecJeton = new Headers(options.headers);
    avecJeton.set('x-csrf-token', jetonCsrf());
    return fetch(url, { ...options, headers: avecJeton });
  }

  /** Une requête ; en cas d'échec, un message en français, et la valeur actuelle est gardée. */
  /** Le serveur n'a pas répondu (réseau coupé, serveur arrêté) : pas de raison plus précise. */
  const PAS_DE_REPONSE = "Le serveur n'a pas répondu.";

${ADRESSES_JS.replace(/^export /gm, '').replace(/^(?=.)/gm, '  ')}
  async function appeler(adresse, options, actuelle, temoin) {
    try {
      if (await sortieBloque()) throw Object.assign(new Error('Connectez-vous pour continuer.'), { statut: 401 });
      adresseSure(adresse);
      // Une valeur hors de ses limites n'est pas envoyée : la raison s'affiche comme un refus du serveur.
      const fauteLocale = typeof fauteAvantEnvoi === 'function' ? fauteAvantEnvoi(adresse, options) : undefined;
      if (fauteLocale) throw new Error(fauteLocale);
      const reponse = await (options.method === 'GET' ? fetch : envoyerAvecJeton)(ADRESSE_SERVEUR + adresse, { ...options, credentials: 'same-origin' });
      if (!reponse.ok) {
        // Un refus du serveur (« le champ « prix » doit être un nombre ») : sa raison, pour « si erreur ».
        const corps = await reponse.json().catch(() => null);
        throw Object.assign(new Error(typeof corps?.erreur === 'string' && corps.erreur !== '' ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : PAS_DE_REPONSE), { statut: reponse.status });
      }
      const texte = await reponse.text();
      if (texte === '') return actuelle;
      const valeur = JSON.parse(texte);
      // On attendait une liste et on reçoit autre chose : la valeur actuelle est gardée.
      return Array.isArray(actuelle) && !Array.isArray(valeur) ? actuelle : valeur;
    } catch (erreur) {
      // Jamais le texte anglais du navigateur (« Failed to fetch ») ni celui d'une réponse illisible.
      const raison = erreur instanceof Error && !(erreur instanceof TypeError) && !(erreur instanceof SyntaxError) ? erreur.message : PAS_DE_REPONSE;
      // Un refus se note chez celui qui attend cette réponse-là (« essayer », la suite d'un événement), avec sa raison et son statut :
      // deux demandes en route en même temps ne se prêtent pas leurs échecs.
      if (temoin) Object.assign(temoin, { refuse: true, raison, statut: erreur?.statut ?? null });
      // Une raison précise (une limite dépassée, un refus du serveur) se lit telle quelle, comme sur le site web. Dans « essayer », c'est
      // « si erreur » qui parle.
      if (!temoin?.tait) afficherMessage(raison === PAS_DE_REPONSE ? "Le serveur n'a pas répondu. Réessayez dans un instant." : raison, 'erreur');
      return actuelle;
    }
  }

  /** Le numéro du dernier appel de chaque variable : une réponse lente ne remplace pas une plus récente. */
  const numeros = new Map();
  /** Combien de personnes sont parties d'ici. */
  let finsDeSession = 0;
  /** Vrai tant qu'une sortie attend le serveur (la session le dit) : le cookie d'avant vit encore, aucune demande ne part avec lui. */
  let sortieBloque = async () => false;

  /** « La dernière requête gagne » : rend de quoi savoir, à la réponse, si cet appel est toujours le dernier. */
  function derniereRequete(variable) {
    const numero = (numeros.get(variable) ?? 0) + 1;
    numeros.set(variable, numero);
    // Une réponse demandée avant la sortie de la personne n'écrit plus rien après.
    const fins = finsDeSession;
    return () => fins === finsDeSession && numeros.get(variable) === numero;
  }

  const serveur = {
    lire: (adresse, actuelle, options) => appeler(adresse, { method: 'GET' }, actuelle, options?.temoin),
    // « avec id dans produit » : un seul élément, par son identifiant.
    lireUn: async (adresse, id, actuelle, options) => (id === null || id === undefined || id === '' ? actuelle : appeler(avecId(adresse, id), { method: 'GET' }, actuelle, options?.temoin)),
    // « options.entetes » : le jeton du contrôle anti-robots, vers une route « avec verification humaine ».
    envoyer: (adresse, donnees, actuelle, options) =>
      appeler(adresse, { method: 'POST', headers: entetes(options?.entetes), body: JSON.stringify(donnees) }, actuelle, options?.temoin),
    // « supprimer p de … » et « modifier p dans … » : la donnée est désignée par son identifiant.
    supprimer: (adresse, id, options) => appeler(avecId(adresse, id), { method: 'DELETE', headers: entetes() }, undefined, options?.temoin),
    modifier: (adresse, id, donnees, options) =>
      appeler(avecId(adresse, id), { method: 'PATCH', headers: entetes(), body: JSON.stringify(donnees) }, undefined, options?.temoin),
  };
`;

export const SESSION_JS = `
  // ─── La session (« se connecter », « si utilisateur est connecte ») ─────
  // La session est le cookie HttpOnly posé par le pack, que le JavaScript ne
  // peut pas lire : la page ne garde ni jeton ni mot de passe. L'état
  // « connecté » vient toujours du serveur (/auth/me).

  const utilisateur = {
    /** Ce que /auth/me dit de la personne connectée, ou null. */
    personne: null,
    get connecte() {
      return this.personne !== null;
    },
    /** Le rôle que vérifie le serveur (authorizeAdmin). */
    get admin() {
      return this.personne?.role === 'admin';
    },
    seConnecter,
    seDeconnecter,
    supprimerMonCompte,
    creerMonCompte,
    confirmerMonAdresse,
  };

  /** Une sortie que le serveur n'a pas entendue (sans réseau) : lui seul peut effacer son cookie. Elle se rejoue dès qu'il répond ; en attendant, personne n'est connecté ici. */
  const SORTIE = 'humalis:sortie-en-attente';
  let sortieNotee = false;
  const sortieEnAttente = () => { try { return localStorage.getItem(SORTIE) === '1'; } catch { return sortieNotee; } };
  function noterSortie(oui) {
    sortieNotee = oui;
    try { if (oui) localStorage.setItem(SORTIE, '1'); else localStorage.removeItem(SORTIE); } catch { /* La mémoire suffit. */ }
  }
  async function finirLaSortie() {
    try {
      const sortir = () => envoyerAvecJeton(ADRESSE_SERVEUR + '/auth/logout', { method: 'POST', headers: entetes(), credentials: 'same-origin' });
      let reponse = await sortir();
      if (reponse.status === 401) {
        const rafraichi = await fetch(ADRESSE_SERVEUR + '/auth/refresh', { method: 'POST', headers: entetes(), credentials: 'same-origin' });
        if (rafraichi.ok) reponse = await sortir();
      }
      if (reponse.status < 500 && reponse.status !== 408 && reponse.status !== 429) noterSortie(false);
    } catch { /* Le serveur ne répond pas : la sortie attend. */ }
    return !sortieEnAttente();
  }
  sortieBloque = async () => sortieEnAttente() && !(await finirLaSortie());
  /** Les autres onglets de ce site partagent le cookie : ils suivent la sortie et le changement de compte. */
  const canalDeSession = typeof BroadcastChannel === 'function' ? new BroadcastChannel('humalis:session') : null;
  const CLES_PRIVEES = CLES_PRIVEES_STATIQUE;
  const CLES_PERSONNELLES = CLES_PERSONNELLES_STATIQUE;
  function purgerStockageSession(partie) {
    const aRetirer = partie ? [...CLES_PRIVEES, ...CLES_PERSONNELLES] : CLES_PRIVEES;
    for (const cle of aRetirer) {
      try { sessionStorage.removeItem(cle); } catch {}
      try { localStorage.removeItem(cle); } catch {}
    }
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const cle = localStorage.key(i);
        if (cle && cle.startsWith('humalis-hors-ligne:')) localStorage.removeItem(cle);
      }
    } catch {}
  }
  function finDeLaPersonne() {
    const partie = utilisateur.personne !== null;
    utilisateur.personne = null;
    finsDeSession++;
    purgerStockageSession(partie);
    globalThis.dispatchEvent?.(new CustomEvent('humalis:deconnexion', { detail: { partie } }));
  }
  if (canalDeSession) canalDeSession.onmessage = async ({ data }) => {
    const avant = utilisateur.personne?.id;
    // Un visiteur qui remplit une page n'est pas dérangé.
    if (avant === undefined) return;
    if (data !== 'sortie') {
      await relireSession();
      if (utilisateur.personne?.id === avant) return;
    }
    finDeLaPersonne();
    document.querySelector('main')?.setAttribute('hidden', '');
    // La page se refait pour qui est là maintenant ; sans réseau, elle reste vide jusqu'à son retour.
    const refaire = () => fetch(location.href, { method: 'HEAD', cache: 'no-store' }).then(() => location.reload(), () => addEventListener('online', refaire, { once: true }));
    void refaire();
  };
  addEventListener('online', () => { if (sortieEnAttente()) void finirLaSortie(); });

  async function relireSession() {
    if (sortieEnAttente() && !(await finirLaSortie())) {
      utilisateur.personne = null;
      return;
    }
    try {
      const reponse = await fetch(ADRESSE_SERVEUR + '/auth/me', { credentials: 'same-origin', cache: 'no-store' });
      const corps = reponse.ok ? await reponse.json() : null;
      utilisateur.personne = corps?.data?.id !== undefined ? corps.data : null;
    } catch {
      utilisateur.personne = null;
    }
  }

  /** Vrai si la connexion a réussi ; sinon un message d'erreur s'affiche (dans « essayer », l'erreur est levée : « si erreur » la reçoit). */
  async function seConnecter(email, motDePasse, lever = false) {
    const refuser = (message, statut = null) => {
      if (lever) throw Object.assign(new Error(message), { statut });
      afficherMessage(message, 'erreur');
      return false;
    };
    let reponse;
    if (sortieEnAttente()) await finirLaSortie();
    try {
      reponse = await envoyerAvecJeton(ADRESSE_SERVEUR + '/auth/login', {
        method: 'POST',
        headers: entetes(),
        credentials: 'same-origin',
        body: JSON.stringify({ email, password: motDePasse }),
      });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (reponse.status === 429) return refuser('Trop de tentatives de connexion. Réessayez dans quelques minutes.', reponse.status);
    // Jamais lequel des deux est faux : on ne dit pas si un compte existe.
    if (!reponse.ok) return refuser('Email ou mot de passe incorrect.', reponse.status);
    // La réponse contient aussi un jeton : il n'est pas gardé, le cookie du pack suffit. Une sortie en attente parlait de la session d'avant.
    noterSortie(false);
    await relireSession();
    canalDeSession?.postMessage('compte');
    return true;
  }

  /** « supprimer mon compte » : réussie, la session se ferme comme avec « se deconnecter ». */
  async function supprimerMonCompte(motDePasse, lever = false) {
    const refuser = (message, statut = null) => {
      if (lever) throw Object.assign(new Error(message), { statut });
      afficherMessage(message, 'erreur');
      return false;
    };
    let reponse;
    try {
      reponse = await envoyerAvecJeton(ADRESSE_SERVEUR + '/auth/suppression-compte', {
        method: 'POST',
        headers: entetes(),
        credentials: 'same-origin',
        body: JSON.stringify(motDePasse === undefined ? {} : { motDePasse }),
      });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (reponse.status === 429) return refuser('Trop de tentatives. Réessayez dans quelques minutes.', reponse.status);
    if (!reponse.ok) {
      const corps = await reponse.json().catch(() => null);
      const raison = corps?.erreur ?? "le compte n'a pas été supprimé";
      return refuser(raison.charAt(0).toUpperCase() + raison.slice(1) + '.', reponse.status);
    }
    globalThis.dispatchEvent?.(new CustomEvent('humalis:compte-supprime'));
    finDeLaPersonne();
    canalDeSession?.postMessage('sortie');
    await relireSession();
    return true;
  }

  /** Un appel aux routes des comptes : vrai si le serveur l'a pris, sinon son message (ou celui donné). */
  async function envoyerAuCompte(chemin, donnees, lever, sansRaison) {
    const refuser = (message, statut = null) => {
      if (lever) throw Object.assign(new Error(message), { statut });
      afficherMessage(message, 'erreur');
      return false;
    };
    let reponse;
    try {
      reponse = await envoyerAvecJeton(ADRESSE_SERVEUR + chemin, { method: 'POST', headers: entetes(), credentials: 'same-origin', body: JSON.stringify(donnees) });
    } catch {
      return refuser("Le serveur n'a pas répondu. Réessayez dans un instant.");
    }
    if (reponse.status === 429) return refuser('Trop de tentatives. Réessayez dans quelques minutes.', reponse.status);
    if (!reponse.ok) {
      const corps = await reponse.json().catch(() => null);
      return refuser(corps?.erreur ? corps.erreur.charAt(0).toUpperCase() + corps.erreur.slice(1) + '.' : sansRaison, reponse.status);
    }
    return true;
  }

  /** « creer mon compte » : un lien de confirmation part par e-mail ; la réponse est la même que l'adresse ait un compte ou non. */
  async function creerMonCompte(email, motDePasse, champs, lever = false) {
    return envoyerAuCompte('/auth/inscription', { email, motDePasse, champs }, lever, "Le compte n'a pas été créé.");
  }

  /** « confirmer mon adresse » : le jeton vient du lien reçu (#jeton=…) ; le navigateur ne l'envoie à aucun serveur. */
  async function confirmerMonAdresse(lever = false) {
    const jeton = new URLSearchParams(window.location.hash.slice(1)).get('jeton') ?? '';
    const fait = await envoyerAuCompte('/auth/confirmation', { jeton }, lever, "Ce lien de confirmation n'est plus valable : inscrivez-vous de nouveau.");
    if (fait) window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return fait;
  }

  async function seDeconnecter() {
    noterSortie(true);
    finDeLaPersonne();
    canalDeSession?.postMessage('sortie');
    if (!(await finirLaSortie())) afficherMessage("La déconnexion n'est pas finie : le serveur ne répond pas. Elle se terminera toute seule dès qu'il répondra.", 'avertissement');
    else await relireSession();
  }
`;

function lisezmoi(options: OptionsStatique, serveur: boolean): string {
  return `# ${options.nom}

Site statique produit par Humalis depuis \`${options.source}\` : du HTML,
du CSS et du JavaScript écrit en clair, sans framework et sans
construction. Il n'y a rien à installer.

- Pour le voir : ouvrez \`index.html\` dans un navigateur, ou servez le
  dossier (\`npx serve .\`, \`python3 -m http.server\`).
- Pour le publier : déposez tout le dossier chez un hébergeur de sites
  statiques. \`404.html\` est la page « introuvable ».

Chaque page est un fichier HTML qui contient déjà son contenu de départ
(lisible sans JavaScript). Son script, dans \`pages/\`, la redessine
d'après l'état ; les outils communs sont dans \`humalis/humalis.js\`.
Les variables partagées entre les pages sont gardées le temps de la
visite (\`sessionStorage\`), les variables mémorisées au retour du
visiteur (\`localStorage\`).
${serveur ? `
Les requêtes et la connexion vont vers le serveur Humalis (\`--cible
serveur\`), à la même origine : servez ce dossier et le serveur derrière la
même adresse (les chemins \`/api\` et \`/auth\` vers le serveur), ou réglez
\`ADRESSE_SERVEUR\` en tête de \`humalis/humalis.js\`. La session est le
cookie du pack \`@astratra/security\` ; ouvert depuis le disque, le site
ne peut pas parler au serveur.
` : ''}
Ce dossier est réécrit à chaque compilation Humalis. Pour le reprendre à
la main, supprimez le fichier \`${MARQUE_STATIQUE}\` : Humalis refusera alors
de l'écraser.
`;
}

/** La page introuvable d'un site de plusieurs langues : ses trois textes, redessinés par humalis.js (traduits par t). */
const INTROUVABLE_JS = `// Produit par Humalis : la page « introuvable », dans la langue de la personne.
'use strict';

const { creer } = humalis;

humalis.demarrer({
  dessiner: () => [
    creer('div', { class: 'humalis-introuvable' },
      creer('h1', {}, 'Page introuvable'),
      creer('p', {}, "Cette page n'existe pas."),
      creer('a', { href: 'index.html' }, "Revenir à l'accueil"),
    ),
  ],
});
`;

/**
 * Les langues du site : le
 * HTML de départ est dans la première ; le script redessine la page dans la
 * langue choisie, gardée seulement après un choix de la personne.
 */
const langueJs = (langues: LangueRI[]) => `
  // ─── Les langues (bloc « langues ») ─────────────────────────────────────

  /** Les langues du site : la première est celle des textes écrits et du HTML de départ. */
  const LANGUES = [${langues.map((l) => `'${l.code}'`).join(', ')}];

  /** La personne n'a pas choisi : la langue suit le navigateur (« si langue est automatique »). */
  let suitLeNavigateur = true;
  const langueAutomatique = () => suitLeNavigateur;

  /** La première langue du site que demande le navigateur, sinon la première. */
  function langueDuNavigateur() {
    for (const demandee of navigator.languages ?? [navigator.language]) {
      const code = String(demandee).slice(0, 2).toLowerCase();
      if (LANGUES.includes(code)) return code;
    }
    return LANGUES[0];
  }

  /** Le choix gardé, sinon la langue du navigateur. */
  function langueDeDepart() {
    try {
      const gardee = localStorage.getItem('${CLE_LANGUE}');
      if (LANGUES.includes(gardee)) { suitLeNavigateur = false; return gardee; }
    } catch {
      // Stockage refusé : on suit le navigateur.
    }
    return langueDuNavigateur();
  }

  let langueCourante = langueDeDepart();
  // Les lecteurs d'écran prononcent la page dans la bonne langue.
  document.documentElement.lang = langueCourante;

  /** Le texte dans la langue de la personne ; à défaut, celui de la langue de base. */
  function t(versions) {
    return versions[langueCourante] ?? versions[LANGUES[0]] ?? '';
  }

  /** La langue courante (« si langue est anglais »). */
  function langue() {
    return langueCourante;
  }

  /** Change la langue, la garde dans ce navigateur (« automatique » efface ce choix), puis redessine la page. */
  function changerLangue(code) {
    suitLeNavigateur = code === 'automatique';
    langueCourante = suitLeNavigateur ? langueDuNavigateur() : code;
    document.documentElement.lang = langueCourante;
    try {
      if (suitLeNavigateur) localStorage.removeItem('${CLE_LANGUE}');
      else localStorage.setItem('${CLE_LANGUE}', code);
    } catch {
      // Sans stockage, le choix vaut jusqu'au rechargement.
    }
    actualiser();
  }
`;

/** Le choix du visiteur (changer theme par sombre), gardé dans le navigateur comme sur le web. */
const themeJs = (defaut: string) => `
  // ─── Le thème (changer theme par sombre) ────────────────────────────────

  /** Le mode du projet quand le visiteur n'a rien choisi (bloc theme). */
  const THEME_PAR_DEFAUT = ${defaut ? `'${defaut}'` : "''"};

  function definirTheme(theme) {
    // « basculer theme » : l'inverse du thème affiché (choix du visiteur ou du projet, sinon le système).
    if (theme === 'bascule') {
      const affiche = document.documentElement.dataset.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair');
      theme = affiche === 'sombre' ? 'clair' : 'sombre';
    }
    try {
      if (theme === 'automatique') localStorage.removeItem('${CLE_THEME}');
      else localStorage.setItem('${CLE_THEME}', theme);
    } catch {
      // Stockage refusé : le choix vaut pour cette visite seulement.
    }
    const choisi = theme === 'automatique' ? THEME_PAR_DEFAUT : theme;
    if (choisi) document.documentElement.dataset.theme = choisi;
    else delete document.documentElement.dataset.theme;
    // « theme est sombre » est relu : la page est redessinée.
    actualiser();
  }
`;

/**
 * Les sous-menus (« deroulant » dans un « menu ») : le bouton ouvre et ferme sa liste, par l'état du déroulant ; ce
 * script ajoute le clavier (flèches, Début, Fin, Échap qui rend le focus à l'entrée), le clic à côté et le focus qui
 * sort, un seul sous-menu ouvert à la fois, et la page active jusque dans le sous-menu. Le motif est celui de la
 * navigation à déroulants (un bouton aria-expanded et ses liens), pas le rôle « menu » des menus d'application.
 */
export const SOUS_MENUS_JS = `// Les sous-menus : « deroulant » dans un « menu ».
(() => {
  const ouverts = () => [...document.querySelectorAll('.humalis-sous-menu-bouton[aria-expanded="true"]')];
  const zoneDe = (bouton) => document.getElementById(bouton.getAttribute('aria-controls'));
  const liensDe = (bouton) => [...(zoneDe(bouton)?.querySelectorAll('a[href]') ?? [])];
  // Le bouton bascule l'état du déroulant : la page le redessine ; on le relit par son identifiant.
  const relire = (bouton) => document.getElementById(bouton.id) ?? bouton;
  // Le focus se pose aussitôt ; si la page se redessine plus tard, une seconde fois au tour suivant.
  const poser = (faire, arrive) => {
    faire();
    if (!arrive()) setTimeout(faire, 0);
  };
  const fermer = (bouton, rendreLeFocus) => {
    if (bouton.getAttribute('aria-expanded') === 'true') bouton.click();
    if (rendreLeFocus) poser(() => relire(bouton).focus(), () => document.activeElement === relire(bouton));
  };
  const ouvrir = (bouton, puis) => {
    for (const autre of ouverts()) if (autre !== bouton) fermer(autre, false);
    if (bouton.getAttribute('aria-expanded') !== 'true') bouton.click();
    poser(() => puis(liensDe(relire(bouton))), () => zoneDe(relire(bouton))?.contains(document.activeElement) ?? false);
  };
  // Un clic à côté referme ; un clic sur un lien du sous-menu le referme aussi (la page change).
  document.addEventListener('click', (evenement) => {
    const cible = evenement.target instanceof Element ? evenement.target : null;
    for (const bouton of ouverts()) {
      const sous = bouton.closest('.humalis-sous-menu');
      if (!sous?.contains(cible) || (cible?.closest('a') && zoneDe(bouton)?.contains(cible))) fermer(bouton, false);
    }
    // Safari ne donne pas le focus à un bouton cliqué à la souris : sans lui, ni Échap ni les flèches ne répondraient.
    const entree = cible?.closest('.humalis-sous-menu-bouton');
    if (entree && evenement.isTrusted) poser(() => relire(entree).focus({ preventScroll: true }), () => document.activeElement === relire(entree));
  }, true);
  // Le focus qui sort d'un sous-menu au clavier (Tab) le referme. Pendant un appui de la souris, c'est le clic qui
  // décide : refermer dès l'appui redessinerait la page avant le relâchement, et le clic se perdrait.
  let appui = false;
  document.addEventListener('pointerdown', () => { appui = true; }, true);
  document.addEventListener('pointerup', () => setTimeout(() => { appui = false; }, 0), true);
  document.addEventListener('focusin', (evenement) => {
    if (appui) return;
    for (const bouton of ouverts()) if (!bouton.closest('.humalis-sous-menu')?.contains(evenement.target)) fermer(bouton, false);
  });
  document.addEventListener('keydown', (evenement) => {
    const cible = evenement.target instanceof Element ? evenement.target : null;
    const sous = cible?.closest('.humalis-sous-menu');
    const bouton = sous?.querySelector('.humalis-sous-menu-bouton');
    if (!bouton) return;
    const touche = evenement.key;
    if (cible === bouton) {
      if (touche === 'ArrowDown' || touche === 'ArrowUp') {
        evenement.preventDefault();
        ouvrir(bouton, (liens) => (touche === 'ArrowDown' ? liens[0] : liens[liens.length - 1])?.focus());
      } else if (touche === 'Escape' && bouton.getAttribute('aria-expanded') === 'true') {
        evenement.preventDefault();
        evenement.stopPropagation();
        fermer(bouton, true);
      }
      return;
    }
    const liens = liensDe(bouton);
    const rang = liens.indexOf(cible.closest('a'));
    if (rang < 0) return;
    const aller = { ArrowDown: (rang + 1) % liens.length, ArrowUp: (rang - 1 + liens.length) % liens.length, Home: 0, End: liens.length - 1 }[touche];
    if (aller !== undefined) {
      evenement.preventDefault();
      liens[aller].focus();
    } else if (touche === 'Escape') {
      evenement.preventDefault();
      evenement.stopPropagation();
      fermer(bouton, true);
    }
  }, true);
  // La page active : son lien porte aria-current (le site le pose ; le site statique, ici), et l'entrée du sous-menu
  // qui le contient porte la classe humalis-actif.
  const ici = (a) => {
    const vers = new URL(a.href, location.href);
    const sans = (chemin) => chemin.replace(/(?:\\/index)?(?:\\.html)?\\/*$/, '');
    return !vers.hash && vers.origin === location.origin && sans(vers.pathname) === sans(location.pathname);
  };
  const marquer = () => {
    for (const menu of document.querySelectorAll('.humalis-menu')) {
      const liens = [...menu.querySelectorAll('a[href]')];
      if (!liens.some((a) => a.hasAttribute('aria-current'))) for (const a of liens) if (ici(a)) a.setAttribute('aria-current', 'page');
    }
    for (const sous of document.querySelectorAll('.humalis-sous-menu')) sous.classList.toggle('humalis-actif', sous.querySelector('a[aria-current="page"]') !== null);
  };
  let prevu = false;
  new MutationObserver(() => {
    if (prevu) return;
    prevu = true;
    requestAnimationFrame(() => { prevu = false; marquer(); });
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current'] });
  marquer();
})();
`;

/** « menu repliable » : le bouton « Menu » ouvre et ferme les liens ; un lien choisi referme le menu. */
export const MENU_REPLIABLE_JS = `// Les menus repliables : le bouton « Menu » d'un petit écran.
document.addEventListener('click', (evenement) => {
  const cible = evenement.target instanceof Element ? evenement.target : null;
  const menu = cible?.closest('.humalis-menu-repliable');
  if (!menu || !cible.closest('.humalis-menu-bouton, a')) return;
  const ouvrir = cible.closest('.humalis-menu-bouton') !== null && !menu.hasAttribute('data-ouvert');
  menu.toggleAttribute('data-ouvert', ouvrir);
  menu.querySelector(':scope > .humalis-menu-bouton')?.setAttribute('aria-expanded', String(ouvrir));
});
// Un clic à côté d'un menu ouvert, ou la touche Échap, le referme.
const fermerLesMenus = (garder) => {
  for (const menu of document.querySelectorAll('.humalis-menu-repliable[data-ouvert]')) {
    if (garder && menu.contains(garder)) continue;
    menu.removeAttribute('data-ouvert');
    menu.querySelector(':scope > .humalis-menu-bouton')?.setAttribute('aria-expanded', 'false');
  }
};
document.addEventListener('click', (evenement) => fermerLesMenus(evenement.target instanceof Node ? evenement.target : null), true);
document.addEventListener('keydown', (evenement) => {
  if (evenement.key !== 'Escape') return;
  const ouvert = document.querySelector('.humalis-menu-repliable[data-ouvert] > .humalis-menu-bouton');
  fermerLesMenus(null);
  ouvert?.focus();
});
`;
