/**
 * Le projet produit par le moteur : une page HTML par adresse, écrite par le
 * compilateur, un petit script par couche, et Vite pour assembler le tout.
 */
import { RELECTURE_JS, relitLaPage } from '../commun/relecture.js';
import { enCommentaire } from '../commun/commentaire.js';
import { surveille } from './etat-serveur.js';
import { separerOngletsLus } from '../commun/onglets-lus.js';
import { avecTon } from '../commun/ton.js';
import { signerHtml } from '../commun/signature.js';
import { cssInterrupteur } from '../commun/interrupteur.js';
import { cssBlocCliquable } from '../commun/bloc-cliquable.js';
import { aUneConnexion, partagesDeLaPersonne, partagesDuServeur, secretsDesPages } from '../commun/partages-serveur.js';
import { experiencesNavigateurJs } from '../commun/experiences-js.js';
import { SIMULATION_JS } from '../../robotique/simulation-js.js';
import { MONDE_JS } from '../../robotique/monde-js.js';
import { genreAdresse } from '../commun/bibliotheques-web.js';
import { CHEMIN_RELAIS, RELAIS_APERCU_HTML, vuesDocument } from '../commun/vue-document.js';
import { verificationDesEntetes, type ReglageVerification } from '../commun/verification-humaine.js';
import { entetesDuSite, noteEntetes, peutEcrireLesEntetes } from '../commun/entetes-site.js';
import { avecLangueDeRendu } from '../statique/valeurs.js';
import { travailleurDesNotifications } from '../commun/lien-de-notification.js';
import type { Application, ComposantHumalis, DispositionRI, Ecran, NoeudVue } from '../../ri/types.js';
import { avecRefusDits } from '../../ri/refus.js';
import { captureClient, codeCaptureNavigateur } from '../capture-erreurs.js';
import { copiesDesDossiers, copiesDesMedias, type InfoMedia } from '../../ri/medias.js';
import { simplifier } from '../../analyse/elements.js';
import { MENU_REPLIABLE_JS, SOUS_MENUS_JS, enTetePublication, planDuSite } from '../statique/projet.js';
import { usageElements } from '../statique/elements-js.js';
import { QRCODE_GENERATOR } from '../statique/qrcode-donnees.js';
import { avecDoubleWeb, avecLocalesSynchro, avecSecuriteWeb, COMPTE_SECURISE_JS, DONNEES_LOCALES_JS, reglagesLocale } from '../commun/donnees-comptes-web.js';
import { LEAFLET_JS, LEAFLET_CSS } from '../statique/leaflet-donnees.js';
import { GRAPHIQUE_JS } from '../statique/graphique.js';
import { connaitreFonctions, nomJs, expressionJs, reserverNoms } from '../statique/valeurs.js';
import { choixFichierEnLangues, messageEnCode, messageEnLangues, messagesDuSiteStatique, traduireMessages } from '../../i18n/messages.js';
import { echapperAttribut, echapperTexte } from '../statique/html.js';
import { cheminsDesPages, styles, nomsDesStyles, VERSIONS, verifierPourLeWeb, PAGE_RETOUR_GOOGLE } from '../web/projet.js';
import { cssEcran } from '../web/css-ecran.js';
import { prefixesEnPremier } from '../web/prefixes-css.js';
import { cssElements, cssSautsDeLigne } from '../web/css-elements.js';
import { cssInteractions } from '../web/interactions.js';
import { cssGraphique } from '../web/graphique.js';
import { cssTheme, changeLeTheme, modeParDefaut, SCRIPT_THEME } from '../web/theme.js';
import { cssMouvement, animeAuDefilement, OBSERVATEUR_DEFILEMENT, SUIVI_ENTETE, suitLEntete } from '../commun/mouvement.js';
import { avecDureeDesErreurs } from '../commun/messages.js';
import { robotsTxt, manifeste, fichiersDuSite, avecManifeste, fichiersHorsLigne } from '../publication.js';
import { camel, chaine, pascal } from '../web/noms.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { MOTEUR_JS } from './execution.js';
import { JEUX_CSS, jeuxJs, cartesJs } from '../commun/jeux-web.js';
import { jeux3dJs, dessins3dJs } from '../commun/jeux3d-web.js';
import { emploieCameraCinema } from '../commun/camera-cinema.js';
import { emploieLesSequences } from '../commun/sequence-calcul.js';
import { SEQUENCE_JS } from '../commun/sequence-web.js';
import { physiqueJsSource, VERSION_JOLT_JS } from '../commun/physique-web.js';
import { MESURES_CSS, MESURES_JS, emploieLesMesures, filtrerEffetsMesures } from '../commun/mesures-scene.js';
import { emploieLeRenduRealiste, filtrerRealiste } from '../commun/rendu-realiste.js';
import { realisteJs } from '../commun/rendu-realiste-web.js';
import { emploieLaRefraction, emploieLeVent, emploieLesMatieresFines } from '../commun/rendu-r4.js';
import { emploieLaLumiereIndirecte, emploieLEau, emploieLesRayons, emploieLesReflets, emploieLeSuiviDuSoleil, emploieLeR3 } from '../commun/lumiere-indirecte.js';
import { emploieLesLumieresStudio } from '../commun/lumieres-studio.js';
import { SESSION_ACTIVE_JS } from '../commun/session-active-web.js';
import { dicteeJs } from '../commun/dictee-web.js';
import { ENREGISTREMENT_JS } from '../commun/enregistrement-web.js';
import { montreUneOnde, ONDE_JS } from '../commun/onde-web.js';
import { DIRECT_JS, SONS_JS, suitLesFils, suitLesSons } from '../commun/voix-web.js';
import { SALONS_JS } from '../commun/salons-js.js';
import { CHEMINS_JS } from '../commun/navigation3d.js';
import { TEXTURES_WEB_JS, emploieDesTexturesKtx2 } from '../commun/textures-ktx2.js';
import { contenuBinaire } from '../binaire.js';
import { CARTE_JS, NOMS_CARTE } from '../commun/gpu-web.js';
import { LIGNES_NAVIGATEUR_JS, lignesViteJs } from '../commun/lignes-web.js';
import { GenerateurMoteur, NOMS_RESERVES, type ContexteMoteur } from './page.js';
import { outilsJs, motifDeRoute, navigationJs } from './outils.js';
import { adaptateursJs } from './adaptateurs.js';
import { dependancesDesModules, versionsDesModules, type ModuleLu } from '../web/modules.js';
import { serveurJs } from './serveur.js';
import { APPAREIL_JS, utiliseAppareil } from '../commun/appareil-web.js';
import { REUNION_CSS, REUNION_JS, VERSION_LIVEKIT_WEB, utiliseReunion } from './temps-reel.js';
import { donneesDansLaPage } from './lecture-construction.js';
import { DEPLACEMENT_JS, CHOIX_FICHIER_JS } from './interactions.js';

import { PAQUET_DUCKDB_WASM, VERSION_DUCKDB_WASM, tableauxJs } from './tableaux.js';
import { licencesTiercesDuckdb } from '../commun/licences-duckdb.js';
import { iaAppareilJs, moteursIaAppareil, utiliseIaAppareil } from './ia-appareil.js';
import { agentsAppareilJs, utiliseAgentsAppareil } from './agents-appareil.js';
import { VERSIONS_IA_APPAREIL, type TableModelesIa } from '../commun/ia-appareil.js';
import { TRAVAILLEUR_WHISPER_JS, paroleJs, transcritAvecWhisper, utiliseParole } from './parole.js';
import { modeleDeTranscription } from '../commun/parole.js';
import { partiesWebDe, utiliseVision, utiliseVisionDnn } from '../../ri/actions.js';
import { nomsFichiersVisionWeb, visionWebJs } from '../commun/vision-js.js';
import { modelesVisionDans } from '../../analyse/vision.js';
import { OPTIM_WEB_JS, TRAVAILLEUR_OPTIM_WEB_JS } from '../commun/optim-web.js';
import { licencesTiercesHighsPur as licencesTiercesHighs, licencesTiercesOrToolsWasmPur as licencesTiercesOrToolsWasm } from '../commun/optim-licences.js';
import { SYMBOLIQUE_WEB_JS, TRAVAILLEUR_SYMBOLIQUE_WEB_JS } from '../commun/symbolique-web.js';
import { licencesTiercesSymboliquePur } from '../commun/symbolique-licences.js';

export const MARQUE_MOTEUR = '.humalis-projet';

export interface OptionsMoteur {
  nom: string;
  source: string;
  fichiersStyle?: Map<string, string>;
  polices?: Map<string, string>;
  medias?: Map<string, InfoMedia>;
  images?: Map<string, string>;
  /** Transcodeur WebAssembly Basis Universal (public/humalis/basis_transcoder.js/.wasm), fourni par la CLI si disponible. */
  basisWeb?: ReadonlyMap<string, Buffer>;
  /** Les fichiers de données que les pages lisent (« lire tableau "ventes.csv" »), par leur chemin écrit. */
  donneesTableaux?: ReadonlyMap<string, Buffer>;
  /** Les extensions de DuckDB-WASM (icu, parquet, json), par leur nom de fichier : le site embarque alors DuckDB-WASM. */
  extensionsDuckdb?: ReadonlyMap<string, Buffer>;
  adresse?: string;
  /** Les modules JavaScript (« utiliser module ») : leur nom de fichier et leur contenu. */
  externes?: Map<string, ModuleLu>;
  /** « verification humaine » : le fournisseur choisi au déploiement, lu par la commande (HUMALIS_VERIFICATION_…). */
  verification?: ReglageVerification;
  /** Le mode développement : les fichiers du projet ; chaque élément porte alors son fichier et sa ligne. */
  sources?: readonly string[];
  /** Ce que le compilateur a lu sur le serveur (voir lecture-construction.ts). */
  donnees?: Map<string, unknown>;
  /** Option « --mesurer » : active le bandeau et les compteurs partout sans toucher au fichier. */
  mesurer?: boolean;
  /** Réglages des modèles IA sur l'appareil (lus depuis humalis.modeles.json : adresse https et empreinte sha256). */
  modelesIa?: TableModelesIa;
  /** whisper.cpp en WebAssembly (« transcrire ») : les fichiers lus et vérifiés par la commande. */
  whisperWeb?: Map<string, Buffer>;
  /** La simulation dans une page : les fichiers du monde et de MuJoCo, sous public/humalis/, préparés par la commande. */
  simulations?: Map<string, Buffer | string>;
  /** OpenCV 5.1.0 en WebAssembly (vision S7) : les fichiers lus et vérifiés par la commande. */
  visionWeb?: Map<string, Buffer>;
  /** HiGHS 1.16.0 WebAssembly (optimisation O5) : highs.mjs et highs.wasm vérifiés par SHA-256. */
  highsWeb?: ReadonlyMap<string, Buffer>;
  /** or-tools-wasm 2.2.1 (option locale HUMALIS_ORTOOLS_WASM, optimisation O5). */
  ortoolsWasm?: ReadonlyMap<string, Buffer>;
  /** Fichiers modèles .lp / .mps littéraux employés par « resoudre fichier modele "…" ». */
  fichiersModelesOptim?: ReadonlyMap<string, Buffer>;
  /** SymEngine 0.15.0 WebAssembly (calcul symbolique Y6) : humalis-symbolique.mjs et humalis-symbolique.wasm vérifiés. */
  symboliqueWeb?: ReadonlyMap<string, Buffer>;
}

const ecranVide = (nom: string): Ecran => ({ nom, etat: [], calculs: [], vue: [], gestionnaires: [], ligne: 0 });

/** « /produit/:id » → « produit/_ » ; « / » → « ». */
const dossierDe = (chemin: string) => chemin.replace(/^\/+|\/+$/g, '').replace(/:[A-Za-z0-9_]+/g, '_');
const htmlDe = (chemin: string) => (dossierDe(chemin) ? `${dossierDe(chemin)}/index.html` : 'index.html');

export function genererProjetMoteur(application: Application, options: OptionsMoteur): Map<string, string> {
  return avecTon(application.site?.ton, application, options, produireProjetMoteur);
}

function produireProjetMoteur(application: Application, options: OptionsMoteur): Map<string, string> {
  reserverNoms(NOMS_RESERVES());
  try {
    return produire(application, options);
  } finally {
    reserverNoms(new Set());
  }
}

function produire(application: Application, options: OptionsMoteur): Map<string, string> {
  application = avecRefusDits(separerOngletsLus(application).application);
  const fichiers = new Map<string, string>();
  const chemins = cheminsDesPages(application);
  const externes: ContexteMoteur['externes'] = new Map();
  for (const c of application.composantsExternes) {
    if (c.chemin === undefined) continue; // sans fichier pour le web : refusé avant (verifierAppareilPourLaCible)
    const lu = options.externes?.get(c.chemin);
    if (!lu) throw new Error(`le module « ${c.nom} » (${c.chemin}) n'a pas été lu`);
    const ecrire = (chemin: string, contenu: string) => {
      const deja = fichiers.get(chemin);
      if (deja !== undefined && deja !== contenu) throw new Error(`deux modules veulent écrire « src/externes/${chemin.slice('src/externes/'.length)} » avec des contenus différents : renommez l'un des deux fichiers`);
      fichiers.set(chemin, contenu);
    };
    ecrire(`src/externes/${lu.nom}`, lu.contenu);
    for (const [voisin, contenu] of lu.voisins ?? []) ecrire(`src/externes/${voisin}`, contenu);
    externes.set(c.nom, { chemin: `../externes/${lu.nom}` });
  }
  // « utiliser bibliotheque … depuis web "./outils/x.js" » : le fichier, recopié à côté des modules, regroupé par Vite.
  const bibliothequesVoisines = new Map<string, string>();
  for (const f of application.fonctions) {
    const adresse = f.externe?.web;
    if (adresse === undefined || genreAdresse(adresse) !== 'voisin' || bibliothequesVoisines.has(adresse)) continue;
    const lu = options.externes?.get(adresse);
    if (!lu) throw new Error(`la bibliothèque « ${f.externe!.bibliotheque} » (${adresse}) n'a pas été lue`);
    const chemin = `src/externes/${lu.nom}`;
    const deja = fichiers.get(chemin);
    if (deja !== undefined && deja !== lu.contenu) throw new Error(`deux fichiers veulent écrire « ${chemin} » avec des contenus différents : renommez l'un des deux`);
    fichiers.set(chemin, lu.contenu);
    for (const [voisin, contenu] of lu.voisins ?? []) fichiers.set(`src/externes/${voisin}`, contenu);
    bibliothequesVoisines.set(adresse, `../externes/${lu.nom}`);
  }
  const contexte: ContexteMoteur = {
    ...(relitLaPage(application) ? { seRelit: true, ...(surveille(application) && application.pagesGardees?.relireApres ? { demandeDuNeuf: true } : {}) } : {}),
    partages: application.partages,
    ...(bibliothequesVoisines.size ? { bibliothequesVoisines } : {}),
    ...(options.verification ? { verification: options.verification } : {}),
    cle: `humalis:${simplifier(options.nom) || 'application'}`,
    fichiers: chemins,
    chemins,
    ...(application.site?.descriptionLangues ? { descriptionSite: messageEnCode(application.site.descriptionLangues, chaine) } : {}),
    ...(application.site?.nom ? { nomSite: application.site.nom } : {}),
    filtresDesPages: new Map(application.ecrans.filter((e) => e.filtres?.length).map((e) => [e.nom, e.filtres!.map((f) => f.nom)])),
    ...(application.adresseParLangue ? { adresseParLangue: true as const } : {}),
    composants: new Map(application.composants.map((c) => [c.nom, c])),
    externes,
    // Un son montré « avec onde » se joue par son lecteur : c'est sons.js qui le sait.
    sonsSuivis: suitLesSons([application.ecrans, application.composants, application.disposition]) || montreUneOnde([application.ecrans, application.composants, application.disposition]),
    filsSuivis: suitLesFils([application.ecrans, application.composants, application.disposition]),
    medias: options.medias,
    fonctionsGlobales: application.fonctions.map((f) => nomJs(f.nom)),
    ...(application.langues ? { langues: application.langues } : {}),
    ...(options.sources ? { reperes: options.sources } : {}),
    ...(options.donnees ? { donnees: options.donnees } : {}),
    ...(options.mesurer ? { mesurer: true } : {}),
  };
  connaitreFonctions(application.fonctions);
  const dispositions: ComposantHumalis[] = [
    ...(application.disposition?.entete ? [{ ...application.disposition.entete.ecran, nom: 'humalisEntete', parametres: [] }] : []),
    ...(application.disposition?.pied ? [{ ...application.disposition.pied.ecran, nom: 'humalisPied', parametres: [] }] : []),
  ];
  for (const d of dispositions) contexte.composants.set(d.nom, d);
  const composants = [...application.composants, ...dispositions];

  // Les fichiers partagés par les pages.
  if (application.fonctions.length > 0) {
    const g = new GenerateurMoteur(ecranVide('fonctions'), contexte, '', []);
    const code = application.fonctions.map((f) => g.fonctionGlobale(f)).join('\n');
    // Une fonction peut en appeler une autre : le fichier ne s'importe pas lui-même.
    fichiers.set('src/humalis/fonctions.js', `${g.importsDuFichier(code).split('\n').filter((l) => !l.endsWith("'./fonctions.js';")).join('\n')}\n\n${code}`);
  }
  if (composants.length > 0) {
    const parties = composants.map((c) => new GenerateurMoteur(c, contexte, '', c.parametres).composantMoteur().code);
    const code = parties.join('\n');
    const g = new GenerateurMoteur(ecranVide('composants'), contexte, '', []);
    // Un composant peut en placer un autre : le fichier ne s'importe pas lui-même.
    const imports = g.importsDuFichier(code).split('\n').filter((l) => !l.endsWith("'./composants.js';"));
    fichiers.set('src/humalis/composants.js', `${imports.join('\n')}\n\n${code}`);
  }
  if (application.partages.length > 0) fichiers.set('src/humalis/partages.js', partagesJs(application, contexte));

  // Les couches : la disposition, les pages parentes, la page.
  const generateurs = new Map<string, GenerateurMoteur>();
  const avecEntete = application.disposition !== undefined;
  const clefDisposition = (e: Ecran) => {
    const entete = application.disposition?.entete && !e.sansEntete;
    const pied = application.disposition?.pied && !e.sansPied;
    return entete || pied ? `disposition${entete ? '' : '-sans-entete'}${pied ? '' : '-sans-pied'}` : undefined;
  };
  const generateurDisposition = (e: Ecran, cle: string): GenerateurMoteur => {
    let g = generateurs.get(cle);
    if (!g) {
      // L'en-tête et le pied sont des composants à part, comme sur le web : chacun a ses variables.
      const bloc = (genre: 'entete' | 'pied', nom: string, d: DispositionRI): NoeudVue => ({ type: 'bloc', genre, options: d.options, classes: d.classes, corps: [{ type: 'composant', nom, proprietes: [], ligne: d.ecran.ligne }], ligne: d.ecran.ligne });
      const entete = application.disposition?.entete && !e.sansEntete ? application.disposition.entete : undefined;
      const pied = application.disposition?.pied && !e.sansPied ? application.disposition.pied : undefined;
      const ecran: Ecran = { ...ecranVide(cle), vue: [
        ...(entete ? [bloc('entete', 'humalisEntete', entete)] : []),
        { type: 'bloc', genre: 'contenu', options: [], classes: ['humalis-page'], corps: [], ligne: 0 },
        ...(pied ? [bloc('pied', 'humalisPied', pied)] : []),
      ] };
      g = new GenerateurMoteur(ecran, contexte, options.source);
      g.niveau = 0;
      g.coucheContenu = 1;
      generateurs.set(cle, g);
    }
    return g;
  };
  const chaineDe = (e: Ecran): Ecran[] => {
    const parent = e.parent !== undefined ? application.ecrans.find((p) => p.nom === e.parent) : undefined;
    return parent ? [...chaineDe(parent), e] : [e];
  };
  const generateurPage = (e: Ecran, niveau: number): GenerateurMoteur => {
    let g = generateurs.get(e.nom);
    if (!g) {
      g = new GenerateurMoteur(e, contexte, options.source);
      g.niveau = niveau;
      generateurs.set(e.nom, g);
    }
    return g;
  };

  // Une sous-page d'index a l'adresse de son parent : c'est elle qui l'ouvre.
  const parAdresse = new Map<string, Ecran>();
  for (const e of application.ecrans) {
    const chemin = chemins.get(e.nom)!;
    const deja = parAdresse.get(chemin);
    if (!deja || chaineDe(e).length > chaineDe(deja).length) parAdresse.set(chemin, e);
  }

  const bascule = changeLeTheme(application);
  const modeTheme = modeParDefaut(application.theme);
  const adresse = options.adresse ?? application.site?.adresse;
  const langue = application.langues?.[0].code;
  const feuilles = ['/src/humalis/styles.css'];
  if (application.css.length > 0) {
    fichiers.set('src/styles/style.css', prefixesEnPremier(application.css.join('\n\n') + '\n'));
    feuilles.push('/src/styles/style.css');
  }
  const nomsStyles = nomsDesStyles(application.fichiersStyle.map((f) => f.chemin), application.css.length > 0 ? ['style.css'] : []);
  for (const { chemin } of application.fichiersStyle) {
    const contenu = options.fichiersStyle?.get(chemin);
    if (contenu === undefined) throw new Error(`le fichier de style « ${chemin} » n'a pas été lu`);
    fichiers.set(`src/styles/${nomsStyles.get(chemin)}`, prefixesEnPremier(contenu));
    feuilles.push(`/src/styles/${nomsStyles.get(chemin)}`);
  }

  const routes: { chemin: string; fichier: string }[] = [];
  const entrees: [string, string][] = [];
  // Un envoi « hors ligne » et les pages gardées d'une API à session appartiennent à un compte : la page doit savoir lequel, même si
  // aucune page de ce programme ne connecte personne (le même site peut avoir ouvert la session ailleurs).
  let session = (application.envoisGardes !== undefined || application.pagesGardees !== undefined) && application.sources.some((s) => s.session);
  let serveur = false;
  const scriptsEcrits = new Set<string>();
  const ecrireCouche = (id: string, g: GenerateurMoteur): string => {
    const fichier = `src/couches/${simplifier(id) || 'page'}.js`;
    if (!scriptsEcrits.has(id)) {
      scriptsEcrits.add(id);
      const { script, session: s, serveur: v } = g.scriptCouche();
      session ||= s;
      serveur ||= v;
      fichiers.set(fichier, script);
    }
    return fichier;
  };

  for (const [chemin, ecran] of parAdresse) {
    const pages = chaineDe(ecran);
    // Une sous-page d'une page réservée l'est aussi : la garde la plus proche de la page compte.
    const garde = [...pages].reverse().find((p) => p.reservee)?.reservee;
    const dispo = clefDisposition(ecran);
    const couches: { id: string; g: GenerateurMoteur; fichier: string; parametres: string[] }[] = [];
    if (dispo) {
      const g = generateurDisposition(ecran, dispo);
      couches.push({ id: dispo, g, fichier: ecrireCouche(dispo, g), parametres: [] });
    }
    pages.forEach((p, i) => {
      const g = generateurPage(p, couches.length);
      couches.push({ id: p.nom, g, fichier: ecrireCouche(p.nom, g), parametres: (p.parametresAdresse ?? []).map(camel) });
      void i;
    });
    let contenu: string | undefined;
    for (let i = couches.length - 1; i >= 0; i--) {
      couches[i].g.niveau = i;
      couches[i].g.pageCachee = garde !== undefined;
      contenu = couches[i].g.htmlDepart(contenu);
    }
    const dernier = generateurPage(ecran, couches.length - 1);
    const { titre, description } = dernier.titres();
    const apercu = enTetePublication(application, ecran, { titre, description, html: [] }, chemin.replace(/^\//, ''), adresse, { racine: '/' });
    const cleEntree = simplifier(ecran.nom) || 'page';
    const entree = `src/routes/${cleEntree}.js`;
    const reservee = garde ? `{ reservee: { qui: ${chaine(garde.qui)}, sinon: ${chaine(chemins.get(garde.sinon) ?? `/${simplifier(garde.sinon)}`)} } }` : '{}';
    const partieWeb = partiesWebDe(application);
    const avecVision = utiliseVision(partieWeb);
    const modelesVision = avecVision ? modelesVisionDans(partieWeb) : [];
    const argInitVision = modelesVision.length > 0 ? JSON.stringify(modelesVision) : '';
    const appelEnregistrer = `enregistrer(import.meta.url, [${couches.map((c, i) => `[${chaine(c.id)}, c${i}${c.parametres.length ? `, ${JSON.stringify(c.parametres)}` : ''}]`).join(', ')}], ${reservee});`;
    fichiers.set(entree, `// Produit par Humalis : la page « ${enCommentaire(ecran.nom)} » et ses couches.
import { enregistrer } from '../humalis/navigation.js';
${avecVision ? "import { initialiserVisionHumalis } from '../humalis/vision.js';\n" : ''}${couches.map((c, i) => `import c${i} from '../couches/${c.fichier.split('/').pop()}';`).join('\n')}

${avecVision ? `initialiserVisionHumalis(${argInitVision}).then(() => { ${appelEnregistrer} });` : appelEnregistrer}
`);
    const html = pageHtml(apercu.titre, apercu.description, feuilles, `/${entree}`, contenu ?? '', { mode: modeTheme, bascule, site: avecEntete, langue, cache: garde !== undefined, donnees: donneesDeLaRoute(pages, options.donnees) }, apercu.balises);
    const fichierHtml = ecran.nom === 'introuvable' ? '404.html' : htmlDe(chemin);
    fichiers.set(fichierHtml, html);
    entrees.push([cleEntree, fichierHtml]);
    if (ecran.nom !== 'introuvable') routes.push({ chemin, fichier: chemin.includes(':') ? `/${dossierDe(chemin)}/` : chemin === '/' ? '/' : `${chemin.replace(/\/+$/, '')}/` });
  }
  // « avec adresse par langue » : chaque page écrite une fois de plus par langue, sous /en/…, dans sa langue.
  const languesAdresse = application.adresseParLangue && application.langues ? application.langues.slice(1).map((l) => l.code) : [];
  const routesDeBase = [...routes], motifsDesPages = routesDeBase.map((r) => new RegExp(motifDeRoute(r.chemin)));
  for (const code of languesAdresse) {
    avecLangueDeRendu(code, () => {
      for (const [chemin, ecran] of parAdresse) {
        if (ecran.nom === 'introuvable') continue;
        const pages = chaineDe(ecran);
        const garde = [...pages].reverse().find((p) => p.reservee)?.reservee;
        const dispo = clefDisposition(ecran);
        const gens: GenerateurMoteur[] = [];
        if (dispo) gens.push(generateurDisposition(ecran, dispo));
        pages.forEach((p) => gens.push(generateurPage(p, gens.length)));
        let contenu: string | undefined;
        for (let i = gens.length - 1; i >= 0; i--) {
          gens[i].niveau = i;
          gens[i].pageCachee = garde !== undefined;
          contenu = gens[i].htmlDepart(contenu);
        }
        const { titre, description } = generateurPage(ecran, gens.length - 1).titres(code);
        const apercu = enTetePublication(application, ecran, { titre, description, html: [] }, `${code}${chemin}`.replace(/^\//, ''), adresse, { racine: '/', langue: code });
        const cleEntree = simplifier(ecran.nom) || 'page';
        const html = pageHtml(apercu.titre, apercu.description, feuilles, `/src/routes/${cleEntree}.js`, contenu ?? '', { mode: modeTheme, bascule, site: avecEntete, langue: code, cache: garde !== undefined, donnees: donneesDeLaRoute(pages, options.donnees) }, apercu.balises)
          // Les liens vers les pages du site gardent la langue : « /menu » devient « /en/menu ». Un fichier (« /presse.pdf ») garde son adresse.
          .replace(/(<a\b[^>]*\bhref=")(\/(?!\/)[^"]*)"/g, (tout, debut: string, vers: string) => (motifsDesPages.some((m) => m.test(vers.split(/[?#]/)[0]!)) ? `${debut}/${code}${vers}"` : tout));
        const fichierHtml = `${code}/${htmlDe(chemin)}`;
        fichiers.set(fichierHtml, html);
        entrees.push([`${cleEntree}_${code}`, fichierHtml]);
      }
    });
    for (const r of routesDeBase) routes.push({ chemin: `/${code}${r.chemin === '/' ? '' : r.chemin}`, fichier: `/${code}${r.fichier}` });
  }
  // Chaque page annonce ses autres langues aux moteurs de recherche (hreflang), en adresses complètes : les moteurs
  // de recherche ignorent un lien hreflang relatif, et Vite lirait « /carte » comme un fichier à copier (EISDIR sur le
  // dossier carte/). Sans l'adresse publique, comme le plan du site, ils ne s'écrivent pas : la commande le dit.
  if (languesAdresse.length && application.langues && adresse) {
    const racine = adresse.replace(/\/+$/, '');
    for (const [chemin, ecran] of parAdresse) {
      if (ecran.nom === 'introuvable' || chemin.includes(':')) continue;
      const versions = application.langues.map((l, i) => ({ code: l.code, chemin: i === 0 ? chemin : `/${l.code}${chemin === '/' ? '/' : chemin}` }));
      const liens = [...versions, { code: 'x-default', chemin }].map((v) => `<link rel="alternate" hreflang="${v.code}" href="${racine}${v.chemin}" />`).join('\n    ');
      for (const v of versions) {
        const fichier = v.code === application.langues[0]!.code ? htmlDe(chemin) : `${v.code}/${htmlDe(chemin)}`;
        const html = fichiers.get(fichier);
        if (html) fichiers.set(fichier, html.replace('</head>', `    ${liens}\n  </head>`));
      }
    }
  }

  if (!fichiers.has('404.html')) {
    // Plusieurs langues : la page introuvable passe dans la langue de la personne.
    const codes = application.langues?.map((l) => l.code);
    const traduit = (texte: string) => {
      const versions = codes ? messageEnLangues(texte, codes) : undefined;
      return versions ? messageEnCode(versions, chaine) : chaine(texte);
    };
    if (codes) {
      fichiers.set('src/routes/introuvable.js', `// Produit par Humalis : la page introuvable, dans la langue de la personne.
import { t, relireLangue } from '../humalis/outils.js';

relireLangue();
document.querySelector('h1').textContent = ${traduit('Page introuvable')};
document.querySelector('p').textContent = ${traduit("Cette page n'existe pas.")};
document.querySelector('main a').textContent = ${traduit("Revenir à l'accueil")};
document.title = ${traduit('Page introuvable')};
`);
    }
    fichiers.set('404.html', pageHtml('Page introuvable', "Cette page n'existe pas.", feuilles, codes ? '/src/routes/introuvable.js' : undefined, '<div class="humalis-introuvable">\n<h1>Page introuvable</h1>\n<p>Cette page n\'existe pas.</p>\n<a href="/">Revenir à l\'accueil</a>\n</div>', { bascule: false, langue }, []));
    entrees.push(['introuvable', '404.html']);
  }

  fichiers.set(MARQUE_MOTEUR, `Projet produit par Humalis depuis ${options.source}.\nLe compilateur réécrit ce dossier à chaque compilation.\n`);
  fichiers.set('.gitignore', 'node_modules\ndist\n');

  // IA sur l'appareil : module autonome, plus gabarit modeles.json si des modèles externes sont déclarés.
  const avecIaAppareil = utiliseIaAppareil(application);
  const moteursIa = moteursIaAppareil(application);
  if (avecIaAppareil) {
    fichiers.set('src/humalis/ia-appareil.js', iaAppareilJs(application, options.modelesIa));
    // Les agents de l'appareil : la boucle, ses garde-fous, son journal et sa mémoire sur l'appareil.
    if (utiliseAgentsAppareil(application)) fichiers.set('src/humalis/agents-appareil.js', agentsAppareilJs(application));
    if (moteursIa.gguf || moteursIa.onnx) {
      fichiers.set('public/humalis/modeles.json', JSON.stringify(options.modelesIa ?? {}, null, 2) + '\n');
    }
  }
  // La parole : module autonome ; whisper.cpp et son modèle seulement si la page transcrit.
  const avecWhisper = transcritAvecWhisper(application, options.modelesIa);
  if (utiliseParole(application)) {
    fichiers.set('src/humalis/parole.js', paroleJs(application, options.modelesIa));
    if (avecWhisper && !fichiers.has('public/humalis/modeles.json')) {
      const modele = modeleDeTranscription(options.modelesIa)!;
      fichiers.set('public/humalis/modeles.json', JSON.stringify({ [modele.chemin]: modele.reglage }, null, 2) + '\n');
    }
    // whisper.cpp en WebAssembly (construit depuis ses sources, épinglé par empreinte par la commande) et son Web Worker.
    if (avecWhisper) {
      fichiers.set('public/humalis/whisper/travailleur.js', TRAVAILLEUR_WHISPER_JS);
      for (const [nom, contenu] of options.whisperWeb ?? []) fichiers.set(`public/humalis/whisper/${nom}`, nom.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
    }
  }
  // La vision : OpenCV 5.1.0 WebAssembly (noyau ou noyau+dnn selon l'emploi de « objets dans »).
  const partieWebVision = partiesWebDe(application);
  if (utiliseVision(partieWebVision)) {
    const avecVisionDnn = utiliseVisionDnn(partieWebVision);
    const attendus = nomsFichiersVisionWeb(avecVisionDnn ? 'dnn' : 'noyau');
    fichiers.set('src/humalis/vision.js', visionWebJs(avecVisionDnn));
    for (const [nom, contenu] of options.visionWeb ?? []) {
      if (!attendus.has(nom)) continue;
      fichiers.set(`public/humalis/vision/${nom}`, nom.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
    }
    if (modelesVisionDans(partieWebVision).length > 0 && !fichiers.has('public/humalis/modeles.json')) {
      fichiers.set('public/humalis/modeles.json', JSON.stringify(options.modelesIa ?? {}, null, 2) + '\n');
    }
  }
  // Une page réservée demande la session, même si elle ne la lit pas elle-même.
  session ||= application.ecrans.some((e) => e.reservee) || moteursIa.repliServeur;
  // Une donnée synchronisée suit le compte connecté ; un serveur à double authentification change la connexion.
  session ||= avecLocalesSynchro(application);
  if (session && avecSecuriteWeb(application)) fichiers.set('src/humalis/compte-securise.js', COMPTE_SECURISE_JS);
  if (session && application.sources.some((s) => s.session)) fichiers.set('src/humalis/session-active.js', SESSION_ACTIVE_JS);
  if (session && avecDoubleWeb(application)) fichiers.set('public/humalis/qrcode.js', QRCODE_GENERATOR);
  if (application.partages.some((p) => p.locale)) fichiers.set('src/humalis/donnees-locales.js', DONNEES_LOCALES_JS);
  // Les expériences : le tirage avec @astratra/flags, la clé de la personne, les mesures (src/cibles/commun/experiences-js.ts).
  if (application.experiences?.length) fichiers.set('src/humalis/experiences.js', experiencesNavigateurJs(application));
  // Parler en direct avec une IA : la conversation (commun/voix-web.ts), qui demande son adresse à serveur.js.
  if ([...fichiers.values()].some((c) => typeof c === 'string' && /from '\.\.?\/(?:humalis\/)?direct\.js'/.test(c))) fichiers.set('src/humalis/direct.js', DIRECT_JS);
  if ([...fichiers.values()].some((c) => typeof c === 'string' && /from '\.\.?\/(?:humalis\/)?enregistrement\.js'/.test(c))) fichiers.set('src/humalis/enregistrement.js', ENREGISTREMENT_JS);
  if ([...fichiers.values()].some((c) => typeof c === 'string' && /from '\.\.?\/(?:humalis\/)?dictee\.js'/.test(c))) fichiers.set('src/humalis/dictee.js', dicteeJs(application));
  if ([...fichiers.values()].some((c) => typeof c === 'string' && /from '\.\.?\/(?:humalis\/)?onde\.js'/.test(c))) fichiers.set('src/humalis/onde.js', ONDE_JS);
  const parleAuServeur = [...fichiers.entries()].some(([n, c]) => n.endsWith('.js') && /from '[^']*serveur\.js'/.test(c));
  const sessionDuServeur = session && application.serveurs.length > 0 && !application.sources.some((x) => x.session);
  if (parleAuServeur || session) fichiers.set('src/humalis/serveur.js', serveurJs({ application, session, sessionDuServeur }));
  // Sans variable partagée, les secrets des pages partent du coffre avec la personne d'ici.
  const oubli = application.partages.length ? '' : oublierLesSecretsJs(application, contexte.cle);
  if (oubli && fichiers.has('src/humalis/serveur.js')) fichiers.set('src/humalis/serveur.js', fichiers.get('src/humalis/serveur.js') + '\n' + oubli);
  if ([...fichiers.values()].some((c) => /\blisteDeplacable\(/.test(c))) fichiers.set('src/humalis/deplacement.js', DEPLACEMENT_JS);
  if ([...fichiers.values()].some((c) => /\bchoixFichier\(/.test(c))) fichiers.set('src/humalis/fichier.js', CHOIX_FICHIER_JS);
  // Les tableaux de données : le moteur (tableaux.js), les fichiers lus, et DuckDB-WASM quand ses extensions sont fournies.
  const avecTableaux = [...fichiers.values()].some((c) => /\b(tableauHumalis|calculAttenduHumalis|tableauDonneesHumalis)\(/.test(c));
  const avecDuckdbWasm = avecTableaux && (options.extensionsDuckdb?.size ?? 0) > 0;
  if (avecTableaux) {
    fichiers.set('src/humalis/tableaux.js', tableauxJs({ duckdb: avecDuckdbWasm }));
    for (const [chemin, contenu] of options.donneesTableaux ?? []) fichiers.set(`public/humalis/donnees/${chemin.replace(/^\.\//, '')}`, contenuBinaire(contenu.toString('base64')));
    if (avecDuckdbWasm) for (const [nom, contenu] of options.extensionsDuckdb!) fichiers.set(`public/humalis/duckdb/${VERSION_DUCKDB_WASM}/wasm_eh/${nom}`, contenuBinaire(contenu.toString('base64')));
    // DuckDB-WASM embarqué : ses licences et celles de ce qu'il embarque (le bureau reprend ce fichier).
    if (avecDuckdbWasm) fichiers.set('LICENCES-TIERCES.md', licencesTiercesDuckdb('wasm'));
  }
  // L'optimisation mathématique : HiGHS WASM en Web Worker (local, zéro CDN) et or-tools-wasm optionnel local.
  const avecOptim = [...fichiers.values()].some((c) => typeof c === 'string' && /from '[^']*optim\.js'/.test(c));
  if (avecOptim) {
    fichiers.set('src/humalis/optim.js', OPTIM_WEB_JS);
    fichiers.set('public/humalis/optim/travailleur.js', TRAVAILLEUR_OPTIM_WEB_JS);
    for (const [nom, contenu] of options.highsWeb ?? []) {
      fichiers.set(`public/humalis/optim/highs/${nom}`, nom.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
    }
    for (const [chemin, contenu] of options.ortoolsWasm ?? []) {
      fichiers.set(`public/humalis/optim/ortools/${chemin}`, chemin.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
    }
    for (const [chemin, contenu] of options.fichiersModelesOptim ?? []) {
      fichiers.set(`public/humalis/optim/modeles/${chemin.replace(/^\.\//, '')}`, contenuBinaire(contenu.toString('base64')));
    }
    const notices = [
      ...(fichiers.has('LICENCES-TIERCES.md') ? [fichiers.get('LICENCES-TIERCES.md')!] : []),
      ...(options.highsWeb?.size ? [licencesTiercesHighs('web')] : []),
      ...(options.ortoolsWasm?.size ? [licencesTiercesOrToolsWasm()] : []),
    ];
    if (notices.length > 0) fichiers.set('LICENCES-TIERCES.md', notices.join('\n\n'));
  }
  // Le calcul symbolique exact : SymEngine 0.15.0 (boostmp, MIT) WASM en Web Worker (local, zéro CDN).
  const avecSymbolique = [...fichiers.values()].some((c) => typeof c === 'string' && /from '[^']*symbolique\.js'/.test(c));
  if (avecSymbolique) {
    fichiers.set('src/humalis/symbolique.js', SYMBOLIQUE_WEB_JS);
    fichiers.set('public/humalis/symbolique/travailleur.js', TRAVAILLEUR_SYMBOLIQUE_WEB_JS);
    for (const [nom, contenu] of options.symboliqueWeb ?? []) {
      fichiers.set(`public/humalis/symbolique/${nom}`, nom.endsWith('.wasm') ? contenuBinaire(contenu.toString('base64')) : contenu.toString('utf8'));
    }
    const notices = [
      ...(fichiers.has('LICENCES-TIERCES.md') ? [fichiers.get('LICENCES-TIERCES.md')!] : []),
      licencesTiercesSymboliquePur('web'),
    ];
    fichiers.set('LICENCES-TIERCES.md', notices.join('\n\n'));
  }

  // Les outils, écrits quand on sait ce que les pages emploient.
  // La simulation dans une page : son module et le cœur du monde, avant la recherche des modules qu'ils
  // importent (jeux3d.js) ; les fichiers du monde (MJCF, programmes en WebAssembly, MuJoCo) viennent de la commande.
  if ([...fichiers.values()].some((c) => typeof c === 'string' && /from '\.\.\/humalis\/simulation\.js'/.test(c))) {
    fichiers.set('src/humalis/simulation.js', SIMULATION_JS);
    fichiers.set('src/humalis/monde.js', MONDE_JS);
    for (const [chemin, contenu] of options.simulations ?? []) fichiers.set(`public/humalis/${chemin}`, typeof contenu === 'string' ? contenu : contenuBinaire(contenu.toString('base64')));
  }
  const textes = [...fichiers.entries()].filter(([n]) => /\.(js|html)$/.test(n)).map(([, c]) => c);
  const usage = usageElements(textes);
  const site: string[] = [];
  const pagesTable = new Map(application.ecrans.map((e) => [e.nom, chemins.get(e.nom)!]));
  if (textes.some((c) => c.includes('humalis-menu-bouton'))) site.push(MENU_REPLIABLE_JS);
  if (textes.some((c) => c.includes('humalis-sous-menu-bouton'))) site.push(SOUS_MENUS_JS);
  if (suitLEntete(textes)) site.push(`${SUIVI_ENTETE}\nsuivreLaHauteurDeLEntete();`);
  if (animeAuDefilement(textes)) site.push(`${OBSERVATEUR_DEFILEMENT}\nobserverLeDefilement();`);
  const codes = [...fichiers.entries()].filter(([n]) => n.endsWith('.js')).map(([, c]) => c);
  const emploie = (motif: RegExp) => codes.some((c) => motif.test(c));
  const besoinsNavigation = {
    minuteries: emploie(/return \{[^}]*\bminuteries\b/),
    raccourcis: emploie(/return \{[^}]*\braccourcis\b/),
    // Une minuterie des fonctions écrites en haut du fichier : sans couche, elle s'arrête au changement de page.
    planifie: /\bplanifier\(/.test(fichiers.get('src/humalis/fonctions.js') ?? ''),
    adressesRecues: emploie(/naviguer\(String\(/),
  };
  fichiers.set('public/humalis/reprise.js', `${REPRISE_DES_CLICS}\n`);
  if (application.serveurs.some((s) => s.activeNotifications)) fichiers.set('public/humalis/notifications.js', travailleurDesNotifications(application));
  // « quand une erreur arrive » avec un secret : le script de capture envoie ses rapports au serveur, à cette adresse.
  fichiers.set('src/humalis/moteur.js', captureClient(application.formes).relais ? `${MOTEUR_JS}\n// L'adresse du serveur Humalis, pour les rapports d'erreur qu'il complète avec sa clé.\nwindow.humalisServeur ??= import.meta.env.VITE_HUMALIS_SERVEUR ?? '';\n` : MOTEUR_JS);
  if (utiliseReunion(application)) {
    fichiers.set('src/humalis/reunion.js', REUNION_JS);
    fichiers.set('src/humalis/reunion.css', REUNION_CSS);
  }
  if (utiliseAppareil(application)) {
    fichiers.set('src/humalis/appareil.js', APPAREIL_JS);
    site.push("import './appareil.js';\nimport { afficherMessage } from './outils.js';\nwindow.addEventListener('humalis:message', (e) => afficherMessage(e.detail.texte, e.detail.genre));");
  }
  let outilsFinal = avecDureeDesErreurs(outilsJs({ usage, langues: application.langues, ...(languesAdresse.length ? { parAdresse: true } : {}), ...(bascule ? { theme: modeTheme ?? '' } : {}) }).replace("'humalis:jeu:'", JSON.stringify(contexte.cle + ':jeu:')), application);
  if (avecSymbolique) {
    outilsFinal = outilsFinal.replace(
      "typeof v === 'object' ? JSON.stringify(v) : String(v)",
      "typeof v === 'object' ? (v[Symbol.for('humalis.formule')] ? String(v) : JSON.stringify(v)) : String(v)",
    );
  }
  fichiers.set('src/humalis/outils.js', relitLaPage(application) ? outilsFinal + RELECTURE_JS : outilsFinal);
  fichiers.set(
    'src/humalis/navigation.js',
    `${site.length ? "import './site.js';\n" : ''}${navigationJs(routesDeBase, { partages: application.partages.length > 0, session, langues: application.langues !== undefined, pages: pagesTable, ...besoinsNavigation, ...(languesAdresse.length ? { languesAdresse } : {}) })}`,
  );
  if (site.length) fichiers.set('src/humalis/site.js', `// Produit par Humalis : ce qui vaut pour tout le site.\n${site.join('\n')}\n`);
  if (application.composantsExternes.length > 0) fichiers.set('src/humalis/adaptateurs.js', adaptateursJs());
  if (usage.qr) fichiers.set('public/humalis/qrcode.js', QRCODE_GENERATOR);
  if (usage.carte) {
    fichiers.set('public/humalis/leaflet.js', LEAFLET_JS);
    fichiers.set('public/humalis/leaflet.css', LEAFLET_CSS);
  }
  // Les jeux : scènes, « a chaque image », clavier, manettes, doigt et sons (commun/jeux-web.ts).
  const avecMesures = Boolean(options.mesurer) || emploieLesMesures(application);
  const aDesJeux = textes.some((c) => /from '\.\.\/humalis\/(jeux|jeux3d|physique|mesures)\.js'|from '\.\/(jeux|jeux3d|physique|mesures)\.js'/.test(c));
  // Le rendu réaliste : humalis/realiste.js, seulement si une scène a « rendu realiste ».
  const avecRealiste = emploieLeRenduRealiste(application);
  if (avecMesures && aDesJeux) fichiers.set('src/humalis/mesures.js', filtrerEffetsMesures(MESURES_JS, avecRealiste, emploieLeR3(application)));
  if (textes.some((c) => /from '\.\.\/humalis\/jeux\.js'|from '\.\/jeux\.js'/.test(c))) {
    fichiers.set('src/humalis/jeux.js', jeuxJs(avecMesures, contexte.sonsSuivis));
    fichiers.set('src/humalis/cartes.js', cartesJs(application.cartesTuiles));
  }
  // Les sons suivis et les fils remontés (commun/voix-web.ts).
  if (textes.some((c) => /from '\.\.?\/(?:humalis\/)?sons\.js'/.test(c)) || (contexte.sonsSuivis && fichiers.has('src/humalis/jeux.js'))) fichiers.set('src/humalis/sons.js', SONS_JS);
  // Le multijoueur : les salons du serveur Humalis (commun/salons-js.ts).
  if (textes.some((c) => /from '\.\.\/humalis\/salons\.js'|from '\.\/salons\.js'/.test(c))) fichiers.set('src/humalis/salons.js', SALONS_JS);
  // La 3D : notre moteur de rendu sur WebGL 2 (commun/jeux3d-web.ts) ; il importe jeux.js.
  // Les chemins : la recherche sur les cartes navigables, que la scène 3d charge (commun/navigation3d.ts).
  const avecChemins = textes.some((c) => /from '\.\.\/humalis\/chemins\.js'|from '\.\/chemins\.js'/.test(c));
  if (avecChemins) fichiers.set('src/humalis/chemins.js', CHEMINS_JS);
  if (textes.some((c) => /from '\.\.\/humalis\/jeux3d\.js'|from '\.\/jeux3d\.js'/.test(c)) || avecChemins) {
    const avecKtx2 = emploieDesTexturesKtx2(application, options.medias);
    const enteteKtx2 = avecKtx2 ? `import { chargerTextureKtx2Web } from './textures-ktx2.js';\n` : '';
    const piedKtx2 = avecKtx2 ? `\ndefinirChargeurKtx2(chargerTextureKtx2Web);\n` : '';
    const enteteChemins = avecChemins ? `import { chargerNavigation, retirerNavigation } from './chemins.js';\n` : '';
    const piedChemins = avecChemins ? `\ndefinirNavigation({ charger: chargerNavigation, retirer: retirerNavigation });\n` : '';
    fichiers.set('src/humalis/jeux3d.js', enteteKtx2 + enteteChemins + jeux3dJs(avecMesures, avecRealiste, emploieLaLumiereIndirecte(application), emploieLEau(application), emploieLesRayons(application), emploieLesReflets(application), emploieLeSuiviDuSoleil(application), emploieLesMatieresFines(application, options.medias), emploieLaRefraction(application, options.medias), emploieLeVent(application), emploieCameraCinema(application), emploieLesSequences(application), emploieLesLumieresStudio(application)) + piedKtx2 + piedChemins);
    if (textes.some((c) => /from '\.\.\/humalis\/sequence\.js'|from '\.\/sequence\.js'/.test(c))) fichiers.set('src/humalis/sequence.js', SEQUENCE_JS);
    if (avecRealiste) fichiers.set('src/humalis/realiste.js', realisteJs(avecMesures, emploieLesReflets(application)));
    if (avecKtx2) {
      fichiers.set('src/humalis/textures-ktx2.js', TEXTURES_WEB_JS);
      for (const [c, octets] of options.basisWeb ?? []) fichiers.set(c, contenuBinaire(octets.toString('base64')));
    }
    const dessins = dessins3dJs(application.dessins3d);
    fichiers.set('src/humalis/dessins3d.js', dessins.registre);
    for (const [c, contenu] of dessins.fichiers) fichiers.set(c, contenu);
    if (!fichiers.has('src/humalis/jeux.js')) {
      fichiers.set('src/humalis/jeux.js', jeuxJs(avecMesures, contexte.sonsSuivis));
      fichiers.set('src/humalis/cartes.js', cartesJs(application.cartesTuiles));
    }
  }
  // La physique : Jolt, par JoltPhysics.js (commun/physique-web.ts) ; il importe jeux.js.
  const physique = textes.some((c) => /from '\.\.\/humalis\/physique\.js'|from '\.\/physique\.js'/.test(c));
  if (physique) fichiers.set('src/humalis/physique.js', physiqueJsSource(avecMesures));
  // La carte graphique : WebGPU, sinon le processeur en précision simple (commun/gpu-web.ts).
  if (textes.some((c) => /from '\.\.\/humalis\/carte\.js'|from '\.\/carte\.js'/.test(c))) fichiers.set('src/humalis/carte.js', `${CARTE_JS}\nexport { ${NOMS_CARTE.join(', ')} };\n`);
  if (textes.some((c) => /\bhumalisGraphique\./.test(c))) {
    fichiers.set('src/humalis/graphique.js', `import * as humalis from './outils.js';\n${GRAPHIQUE_JS.replace("'use strict';", '')}\nexport { humalisGraphique };\n`);
  }
  if (usage.qr || usage.carte) {
    for (const [n, c] of fichiers) {
      if (!n.endsWith('.html')) continue;
      const scripts = [...(usage.qr ? ['<script src="/humalis/qrcode.js" defer></script>'] : []), ...(usage.carte ? ['<link rel="stylesheet" href="/humalis/leaflet.css">', '<script src="/humalis/leaflet.js" defer></script>'] : [])];
      fichiers.set(n, c.replace('</head>', `  ${scripts.join('\n    ')}\n  </head>`));
    }
  }

  // « ouverture pendant … : » : jouée une fois par session, par-dessus la première page ouverte. Elle est écrite dans
  // chaque page, cachée, hors de la zone que le moteur reprend ; ouverture.js la montre ou la retire avant l'affichage.
  if (application.ouverture) {
    const g = new GenerateurMoteur({ ...application.ouverture.ecran, nom: 'ouverture' }, contexte, options.source);
    g.niveau = 0;
    const elements = g.htmlDepart(undefined).replaceAll(' loading="lazy"', ' loading="eager"');
    const ouverture = `<div class="humalis-ouverture" data-duree="${application.ouverture.duree}" aria-hidden="true" hidden><div class="humalis-ouverture-cadre">${elements}</div></div>\n    <script src="/humalis/ouverture.js"></script>`;
    for (const [n, c] of fichiers) if (n.endsWith('.html')) fichiers.set(n, c.replace('<ul class="humalis-messages" aria-live="polite"></ul>', `<ul class="humalis-messages" aria-live="polite"></ul>\n    ${ouverture}`));
    fichiers.set('public/humalis/ouverture.js', OUVERTURE_JS);
  }

  const tout = [...fichiers.values()];
  const formulaires = JSON.stringify([...application.ecrans, ...application.composants].map((e) => e.vue)).match(/"type":"formulaire"|"saisie":/) !== null;
  // L'en-tête, le pied et la barre comptent aussi : un menu posé seulement dans l'en-tête reste en ligne.
  const blocs = JSON.stringify([...application.ecrans, ...application.composants, ...[application.disposition?.entete, application.disposition?.pied, application.disposition?.barre].filter((x) => x).map((x) => x!.ecran)].map((e: { vue: NoeudVue[] }) => e.vue)).includes('"type":"bloc"');
  fichiers.set('src/humalis/styles.css', styles(formulaires, blocs) + cssInterrupteur(application) + cssBlocCliquable(application) + cssEcran(tout) + cssElements(tout) + cssSautsDeLigne(application) + cssMouvement(tout) + cssInteractions(tout) + cssGraphique(tout, application.theme?.couleurs.map((c) => c.nom)) + (tout.some((c) => c.includes('humalis-scene')) ? JEUX_CSS + (avecMesures ? MESURES_CSS : '') : '') + cssTheme(application.theme, bascule, options.polices) + (application.ouverture ? OUVERTURE_CSS : '') + '\n@media (prefers-reduced-motion: no-preference) { ::view-transition-old(root), ::view-transition-new(root) { animation-duration: 0.15s; } }\n');

  if (application.site) {
    fichiers.set('public/robots.txt', robotsTxt(application.site, application.site.indexation ? adresse : undefined));
    if (adresse && application.site.indexation) {
      const adresses = new Map(routes.map((r) => [r.chemin, r.chemin]));
      void adresses;
      const parLangue = languesAdresse.length && application.langues ? { premiere: application.langues[0]!.code, autres: languesAdresse } : undefined;
      fichiers.set('public/sitemap.xml', planDuSite(application, new Map([...chemins].map(([n, c]) => [n, c.replace(/^\//, '')])), adresse, parLangue));
    }
    if (avecManifeste(application.site)) fichiers.set('public/manifest.webmanifest', manifeste(application.site, options.images, '/', application.theme));
    for (const [c, contenu] of fichiersDuSite(application.site, options.images, 'public/')) fichiers.set(c, contenu);
  }
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/images/')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/audio/', 'audio')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/video/', 'video')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/modeles/', 'modele')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/ciels/', 'ciel')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/etalonnages/', 'etalonnage')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/terrains/', 'terrain')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/morceaux/', 'morceau')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/navigation/', 'navigation')) fichiers.set(c, contenu);
  for (const [c, contenu] of copiesDesMedias(options.medias, 'public/lumiere/', 'lumiere')) fichiers.set(c, contenu);
  // « utiliser dossier "./images" » : tout le dossier, au même chemin depuis la racine du site.
  for (const [c, contenu] of copiesDesDossiers(options.medias, 'public/')) fichiers.set(c, contenu);

  if (application.serveurs.some((x) => x.connexionGoogle) || /"type":"connexionGoogle","externe"/.test(JSON.stringify([application.ecrans, application.composants]))) fichiers.set('public/auth-google.html', PAGE_RETOUR_GOOGLE);
  const dynamiques = routes.filter((r) => r.chemin.includes(':'));
  if (dynamiques.length > 0) fichiers.set('public/_redirects', dynamiques.map((r) => `${r.chemin.replace(/:[A-Za-z0-9_]+/g, '*')} ${r.fichier} 200`).join('\n') + '\n');

  // Plusieurs langues : les messages de Humalis passent par t().
  if (application.langues) {
    const noms: [string, string][] = [['src/humalis/outils.js', 'humalis/humalis.js'], ['src/humalis/graphique.js', 'humalis/graphique.js']];
    const seuls = ['src/humalis/fichier.js', 'src/humalis/deplacement.js', 'src/humalis/serveur.js', 'src/humalis/compte-securise.js', 'src/humalis/ia-appareil.js'];
    for (const n of seuls) {
      const c = fichiers.get(n);
      if (c === undefined) continue;
      const traduit = traduireMessages(c, application.langues.map((l) => l.code), { partout: true, importer: './outils.js' });
      fichiers.set(n, n.endsWith('fichier.js') ? choixFichierEnLangues(traduit) : traduit);
    }
    const temporaire = new Map([...fichiers].filter(([n]) => n.endsWith('.js') && !seuls.includes(n) && n !== 'src/humalis/moteur.js' && n !== 'src/humalis/navigation.js' && !n.startsWith('public/')).map(([n, c]): [string, string] => [noms.find(([a]) => a === n)?.[1] ?? n, c]));
    messagesDuSiteStatique(temporaire, application.langues.map((l) => l.code));
    for (const [n, c] of temporaire) {
      const vrai = noms.find(([, b]) => b === n)?.[0] ?? n;
      const dossier = vrai.startsWith('src/humalis/') ? '.' : '../humalis';
      const aImporter = vrai !== 'src/humalis/outils.js' && /(?<![.\w$])t\(/.test(c) && !/import \{[^}]*\bt\b[^}]*\} from '[^']*outils\.js'/.test(c);
      fichiers.set(vrai, aImporter ? `import { t } from '${dossier}/outils.js';\n${c}` : c);
    }
  }

  const lus = [...(options.externes?.values() ?? [])].flatMap((e) => [e.contenu, ...(e.voisins?.values() ?? [])]);
  // « utiliser bibliotheque … depuis web "marked" » : le paquet est ajouté au projet, comme ceux des modules.
  for (const f of application.fonctions) if (f.externe?.web !== undefined && genreAdresse(f.externe.web) === 'paquet') lus.push(`import '${f.externe.web}';`);
  const paquets = dependancesDesModules(lus, versionsDesModules(options.externes?.values() ?? []));
  const dependances = {
    ...paquets.dependances,
    ...(utiliseReunion(application) ? { 'livekit-client': VERSION_LIVEKIT_WEB } : {}),
    ...(sessionDuServeur ? { '@astratra/client': VERSIONS.client } : {}),
    ...(application.experiences?.length ? { '@astratra/flags': VERSIONS.flags } : {}),
    ...(physique ? { 'jolt-physics': VERSION_JOLT_JS } : {}),
    ...(avecDuckdbWasm ? PAQUET_DUCKDB_WASM : {}),
    ...(moteursIa.gguf ? { '@wllama/wllama': VERSIONS_IA_APPAREIL.wllama } : {}),
    ...(moteursIa.onnx ? { 'onnxruntime-web': VERSIONS_IA_APPAREIL.onnxRuntimeWeb } : {}),
  };
  fichiers.set('package.json', JSON.stringify({
    name: simplifier(options.nom) || 'site',
    private: true,
    version: application.site?.version ?? '0.1.0',
    type: 'module',
    scripts: { dev: 'vite', build: 'vite build', 'build:sans-prerendu': 'vite build', preview: 'vite preview' },
    ...(Object.keys(dependances).length ? { dependencies: dependances } : {}),
    devDependencies: { vite: VERSIONS.vite, ...paquets.dependancesDev },
  }, null, 2) + '\n');
  fichiers.set('vite.config.js', viteConfig(entrees, routes.filter((r) => r.chemin !== '/'), application.serveurs.length > 0, application.serveurs.some((x) => x.projet), application.salons !== undefined, moteursIa.gguf, avecWhisper));
  // Les lignes Humalis : les cartes de sources pour Vite, la table du site construit, et le script qui rend les piles d'erreurs.
  fichiers.set('humalis-vite.js', lignesViteJs());
  fichiers.set('public/humalis/lignes.js', LIGNES_NAVIGATEUR_JS);
  for (const [nom, contenu] of fichiers) if (nom.endsWith('.html')) fichiers.set(nom, contenu.replace('</head>', '<script src="/humalis/lignes.js"></script></head>'));
  fichiers.set('LISEZMOI.md', `# ${options.nom}\n\nSite produit par Humalis depuis \`${options.source}\`, avec son moteur de rendu.\n\n\`\`\`sh\nnpm install\nnpm run dev\nnpm run build\nnpm run preview\n\`\`\`\n\nChaque page est un fichier HTML déjà écrit ; un petit script la reprend.\n`);
  if (application.formes?.erreurArrive) {
    const version = application.site?.version ?? '1.0.0';
    fichiers.set('public/humalis/capture-erreurs.js', codeCaptureNavigateur(captureClient(application.formes), version, "(window.humalisServeur ?? '')"));
    for (const [nom, contenu] of fichiers) if (nom.endsWith('.html')) fichiers.set(nom, contenu.replace('</head>', '<script src="/humalis/capture-erreurs.js"></script></head>'));
  }
  // Les en-têtes de sécurité, pour Cloudflare Pages et Netlify ; ailleurs, le LISEZMOI dit de les recopier.
  fichiers.set('LISEZMOI.md', `${fichiers.get('LISEZMOI.md') ?? ''}${noteEntetes('public/_headers')}`);
  // « vue document … avec scripts » : la page relais, avec sa propre politique (ajoutée à _headers).
  if (vuesDocument(application).scripts) fichiers.set(`public/${CHEMIN_RELAIS}`, RELAIS_APERCU_HTML);
  for (const [nom, contenu] of fichiers) if (nom.endsWith('.html')) fichiers.set(nom, signerHtml(contenu));
  // « hors ligne » : le service worker, dont la version suit tout le reste du site.
  if (application.site?.horsLigne) {
    const pages = routes.filter((r) => !r.chemin.includes(':')).map((r) => r.fichier.replace(/^\//, ''));
    for (const [nom, contenu] of fichiersHorsLigne(application.site, fichiers, [...new Set(pages)], 'public/', application.langues?.[0]?.code)) fichiers.set(nom, contenu);
  }
  if (peutEcrireLesEntetes()) fichiers.set('public/_headers', entetesDuSite(fichiers, { apple: application.serveurs.some((x) => x.connexionApple), ...verificationDesEntetes(fichiers, options.verification), ...(avecWhisper ? { isolation: true } : {}) }));
  return fichiers;
}

/** Les secrets des pages (bureau) partent du coffre avec la personne, même quand leur page n'est pas ouverte. */
function oublierLesSecretsJs(application: Application, racine: string): string {
  const cles = secretsDesPages(application).map((s) => chaine(`${racine}:${simplifier(s.ecran)}:${simplifier(s.nom)}`));
  return cles.length ? `globalThis.addEventListener?.('humalis:fin-de-session', ({ detail }) => { if (detail?.partie) for (const cle of [${cles.join(', ')}]) void globalThis.window?.humalisCoffre?.ecrire(cle, 'null').catch(() => undefined); });\n` : '';
}

function partagesJs(application: Application, contexte: ContexteMoteur): string {
  const g = new GenerateurMoteur(ecranVide('partages'), contexte, '', []);
  // « memorisee en secret » : dans le coffre de l'ordinateur (bureau), jamais dans le stockage du navigateur.
  const secretes = application.partages.filter((p) => p.memorisee && p.secret && !p.locale);
  const gardees = application.partages.filter((p) => !p.lectureSeule && !p.locale && !secretes.includes(p));
  const locales = application.partages.filter((p) => p.locale);
  const synchro = avecLocalesSynchro(application);
  const lignes = application.partages.map((p) => `export const ${nomJs(p.nom)} = signal(${g.expression(p.initiale)});`);
  // L'état des requêtes d'une variable partagée, et sa relecture : les mêmes pour tous les composants.
  const suivies = application.partages.filter((p) => [...application.ecrans, ...application.composants].some((e) => e.etatsRequetes?.includes(p.nom)));
  lignes.push(...suivies.map((p) => `export const ${nomJs(p.nom)}Req = signal(REPOS);`), 'export const relancesPartagees = {};');
  const cle = (p: { nom: string; horsLigne?: boolean; memorisee?: boolean }) => chaine(`${p.horsLigne && !p.memorisee ? 'humalis-hors-ligne:' : ''}${contexte.cle}:partage:${p.nom}`);
  const privees = application.partages.filter((p) => partagesDuServeur(application).has(p.nom));
  const personnelles = aUneConnexion(application) ? application.partages.filter((p) => partagesDeLaPersonne(application).has(p.nom)) : [];
  void expressionJs;
  return `// Produit par Humalis : les variables partagées entre les pages. Elles restent vivantes d'une page à l'autre.
import { signal, effet, sansSuivi } from './moteur.js';
${suivies.length ? "import { REPOS } from './serveur.js';\n" : ''}
import { lirePartage, garderPartage, lireMemoire, garderMemoire${secretes.length ? ', memoriserSecret' : ''}${locales.length ? ', afficherMessage' : ''} } from './outils.js';
${locales.length ? "import { creerDonneeLocale } from './donnees-locales.js';\n" : ''}${synchro ? "import { reseauLocal, utilisateur } from './serveur.js';\n" : ''}
${lignes.join('\n')}
${oublierLesSecretsJs(application, contexte.cle)}${privees.length || personnelles.length ? `// La session est finie : ce qui a été lu sur le serveur reprend sa valeur de départ, ici et dans le stockage du navigateur.
globalThis.addEventListener?.('humalis:fin-de-session', (${personnelles.length ? 'evenement' : ''}) => {
${privees.map((p) => `  ${nomJs(p.nom)}.v = ${g.expression(p.initiale)};\n`).join('')}${personnelles.length ? `  // Quelqu'un est parti (ce n'est pas un visiteur qui arrive) : ce qu'il avait rempli aussi.
  if (evenement.detail?.partie) {
${personnelles.map((p) => `    ${nomJs(p.nom)}.v = ${g.expression(p.initiale)};`).join('\n')}
  }
` : ''}});
` : ''}${locales.map((p) => `const locale${pascal(p.nom)} = creerDonneeLocale(${reglagesLocale(application, camel(p.nom), p.locale!, contexte.cle)}, { lire: () => ${nomJs(p.nom)}.x, ecrire: (liste) => { ${nomJs(p.nom)}.v = liste; }, dire: afficherMessage${synchro ? ', transport: reseauLocal' : ''} });`).join('\n')}

let surveille = false;

/** Après la reprise de la page : relit ce qui est gardé, puis garde chaque changement. */
export function relirePartages() {
  sansSuivi(() => {
${gardees.map((p) => `    ${nomJs(p.nom)}.v = ${p.memorisee || p.horsLigne ? 'lireMemoire' : 'lirePartage'}(${cle(p)}, ${nomJs(p.nom)}.x);`).join('\n')}
  });
  if (surveille) return;
  surveille = true;
${gardees.map((p) => `  effet(() => ${p.memorisee || p.horsLigne ? 'garderMemoire' : 'garderPartage'}(${cle(p)}, ${nomJs(p.nom)}.v));`).join('\n')}
${secretes.map((p) => `  memoriserSecret(${cle(p)}, ${nomJs(p.nom)});`).join('\n')}
${locales.map((p) => `  effet(() => { const liste = ${nomJs(p.nom)}.v; sansSuivi(() => locale${pascal(p.nom)}.observer(liste)); });
  locale${pascal(p.nom)}.demarrer();
  ${p.locale!.synchronisee !== undefined ? `effet(() => { if (utilisateur.pret) { const id = utilisateur.personne?.id ?? null; sansSuivi(() => locale${pascal(p.nom)}.changerCompte(id)); } });` : `locale${pascal(p.nom)}.changerCompte(null);`}`).join('\n')}
}
`;
}

/** Le bloc de données d'une page : seulement ce que ses couches ont lu. */
function donneesDeLaRoute(pages: Ecran[], donnees: Map<string, unknown> | undefined): string | undefined {
  if (!donnees) return undefined;
  const miennes = Object.fromEntries([...donnees].filter(([cle]) => pages.some((p) => cle.startsWith(`${p.nom}:`))));
  return Object.keys(miennes).length > 0 ? donneesDansLaPage(miennes) : undefined;
}

/** Avant la reprise : un clic sur un bouton ou l'envoi d'un formulaire est gardé, puis rejoué. Un fichier à part : une politique de contenu stricte interdit le script en ligne. */
const REPRISE_DES_CLICS = `(function(){var f=[];function c(e){var b=e.target.closest&&e.target.closest('button');if(b&&b.type!=='submit')f.push(['click',b])}function s(e){e.preventDefault();f.push(['submit',e.target])}addEventListener('click',c,true);addEventListener('submit',s,true);window.__humalis={file:f,fin:function(){removeEventListener('click',c,true);removeEventListener('submit',s,true)}}})()`;

function pageHtml(titre: string, description: string, feuilles: string[], script: string | undefined, contenu: string, theme: { mode?: string; bascule: boolean; site?: boolean; langue?: string; cache?: boolean; donnees?: string }, balises: string[]): string {
  return signerHtml(`<!doctype html>
<html lang="${theme.langue ?? 'fr'}"${theme.mode ? ` data-theme="${theme.mode}"` : ''}>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${echapperTexte(titre)}</title>${script ? '\n    <script src="/humalis/reprise.js" async></script>' : ''}${theme.bascule ? `\n    <script>${SCRIPT_THEME}</script>` : ''}
    <meta name="description" content="${echapperAttribut(description)}">
${balises.map((b) => `    ${b}\n`).join('')}${feuilles.map((f) => `    <link rel="stylesheet" href="${echapperAttribut(f)}">\n`).join('')}${script ? `    <script type="module" src="${echapperAttribut(script)}"></script>\n` : ''}  </head>
  <body>
    <ul class="humalis-messages" aria-live="polite"></ul>
    ${theme.site ? `<div id="racine" data-c="0">${contenu}</div>` : `<div id="racine"><main class="humalis-page" data-c="0"${theme.cache ? ' hidden' : ''}>${contenu}</main></div>`}${theme.donnees ? `\n    ${theme.donnees}` : ''}
  </body>
</html>
`);
}

function viteConfig(entrees: [string, string][], adresses: { chemin: string; fichier: string }[], serveur: boolean, enServices = false, salons = false, avecWllama = false, isolation = false): string {
  // L'écriture d'une expression par le moteur JavaScript lui-même : une adresse avec « \ » fermait l'expression, et sa
  // suite devenait du code, exécuté à la construction du site.
  const reecritures = adresses.map((r) => `  [${new RegExp(motifDeRoute(r.chemin))}, ${chaine(`${r.fichier}index.html`)}],`);
  const pluginWllama = avecWllama ? `
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

/** Sert /humalis/wllama.wasm en développement et l'embarque dans dist/humalis/wllama.wasm à la construction. */
function humalisWllamaWasm() {
  const req = createRequire(resolve(import.meta.dirname, 'package.json'));
  const cheminWasm = () => {
    try { return req.resolve('@wllama/wllama/esm/wasm/wllama.wasm'); }
    catch { return null; }
  };
  const servir = (requete, reponse, suite) => {
    if (requete.url?.split('?')[0] === '/humalis/wllama.wasm') {
      const f = cheminWasm();
      if (f) {
        reponse.setHeader('Content-Type', 'application/wasm');
        reponse.end(readFileSync(f));
        return;
      }
    }
    suite();
  };
  return {
    name: 'humalis-wllama-wasm',
    resolveId(id) {
      if (id === '@wllama/wllama' && !cheminWasm()) return { id, external: true };
    },
    configureServer: (s) => void s.middlewares.use(servir),
    configurePreviewServer: (s) => void s.middlewares.use(servir),
    generateBundle() {
      const f = cheminWasm();
      if (f) this.emitFile({ type: 'asset', fileName: 'humalis/wllama.wasm', source: readFileSync(f) });
    },
  };
}
` : '';
  return `import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { humalisLignes } from './humalis-vite.js';${pluginWllama}

const entrees = {
${entrees.map(([cle, f]) => `  ${chaine(cle)}: resolve(import.meta.dirname, ${chaine(f)}),`).join('\n')}
};

/** Chaque adresse (/panier, /produit/12) est servie par sa page, avec ou sans barre finale. */
const adresses = [
${reecritures.join('\n')}
];
const reecrire = (requete, _reponse, suite) => {
  const chemin = requete.url.split('?')[0];
  for (const [motif, fichier] of adresses) {
    if (motif.test(chemin)) {
      requete.url = fichier + requete.url.slice(chemin.length);
      return suite();
    }
  }
  // Une adresse inconnue : la page « introuvable », comme chez l'hébergeur.
  if (!/\\.[a-z0-9]+$/i.test(chemin) && !/^\\/(@|src\\/|assets\\/|node_modules\\/|api(\\/|$)|auth(\\/|$))/.test(chemin) && chemin !== '/') requete.url = '/404.html';
  suite();
};
${serveur ? `\n// L'adresse du serveur Humalis : HUMALIS_SERVEUR, sinon ${enServices ? 'le relais « entree » des services (port 8080)' : 'le port 3000'}.\nconst cible = process.env.HUMALIS_SERVEUR ?? '${enServices ? 'http://localhost:8080' : 'http://localhost:3000'}';\nconst proxy = { '/api': cible, '/auth': cible${salons ? ", '/humalis/salons': { target: cible, ws: true }" : ''} };\n` : ''}
${isolation ? "// whisper.cpp (WebAssembly à plusieurs fils) demande une page isolée, comme le fichier _headers en ligne.\nconst ISOLATION = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' };\n\n" : ''}export default defineConfig({
  appType: 'mpa',
  plugins: [humalisLignes(),${avecWllama ? ' humalisWllamaWasm(),' : ''} { name: 'humalis-adresses', configureServer: (s) => void s.middlewares.use(reecrire), configurePreviewServer: (s) => void s.middlewares.use(reecrire) }],
  build: { rollupOptions: { input: entrees } },${serveur || isolation ? `\n  server: { ${[serveur ? 'proxy' : '', isolation ? 'headers: ISOLATION' : ''].filter(Boolean).join(', ')} },\n  preview: { ${[serveur ? 'proxy' : '', isolation ? 'headers: ISOLATION' : ''].filter(Boolean).join(', ')} },` : ''}
});
`;
}

/** Ce que le moteur refuse : la même chose que la cible web (un secret dans le navigateur). */
export function verifierPourLeMoteur(application: Application): Diagnostic[] {
  return verifierPourLeWeb(application);
}

void pascal;

/**
 * L'ouverture : un cadre de 62 % du côté le plus court (360 px au plus) où ses éléments se superposent, sur le fond des
 * pages. Le fondu de sortie ne vit que sous « prefers-reduced-motion: no-preference ».
 */
const OUVERTURE_CSS = `
.humalis-ouverture { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; background: var(--humalis-page, Canvas); }
.humalis-ouverture[hidden] { display: none; }
.humalis-ouverture-cadre { display: grid; width: min(62vmin, 360px); }
.humalis-ouverture-cadre > * { grid-area: 1 / 1; width: 100%; margin: 0; }
.humalis-ouverture-cadre img { display: block; width: 100%; height: auto; }
.humalis-ouverture-sortie { opacity: 0; pointer-events: none; }
@media (prefers-reduced-motion: no-preference) {
  .humalis-ouverture { transition: opacity 300ms ease-in; }
  .humalis-ouverture-sortie .humalis-ouverture-cadre { transform: translateY(-24px); transition: transform 300ms ease-in; }
}
`;

/**
 * public/humalis/ouverture.js : lu juste après l'ouverture, avant l'affichage de la page. Jouée une fois par session
 * (sessionStorage) ; « réduire les animations » l'écourte à 0,6 s. Sans JavaScript, elle reste cachée.
 */
const OUVERTURE_JS = `// Produit par Humalis : l'ouverture, jouée une fois par session, par-dessus la première page.
(function () {
  var ouverture = document.currentScript && document.currentScript.previousElementSibling;
  if (!ouverture || !ouverture.classList.contains('humalis-ouverture')) return;
  var deja = false;
  try {
    deja = sessionStorage.getItem('humalis-ouverture') !== null;
    sessionStorage.setItem('humalis-ouverture', '1');
  } catch (e) {
    // Navigation privée sans stockage : jouée à chaque chargement.
  }
  if (deja) {
    ouverture.remove();
    return;
  }
  ouverture.hidden = false;
  var duree = Number(ouverture.dataset.duree) || 1800;
  var total = matchMedia('(prefers-reduced-motion: reduce)').matches ? Math.min(duree, 600) : duree;
  setTimeout(function () { ouverture.classList.add('humalis-ouverture-sortie'); }, Math.max(0, total - 300));
  setTimeout(function () { ouverture.remove(); }, total);
})();
`;
