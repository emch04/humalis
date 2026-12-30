import { deplierIconesRecues } from './icones-recues.js';
import { nomsLus as nomsDansUneValeur, remonterVariablesDesBlocs } from './variables-des-blocs.js';
import { analyserExperiences } from './experiences.js';
import { analyserRobots } from './robots.js';
import { schemaConnu, analyserAgregatDeColonne, analyserColonneDeTableau, analyserLectureDeTableau, analyserListeDeTableau, analyserOperationTableau, infoTableauxVide, typeDeColonne, type ColonneTableau, type HoteTableaux, type InfoTableaux, analyserTableauMontre } from './tableaux.js';
import { analyserOperationOptim, infoOptimVide, type HoteOptim, type InfoOptim } from './optim.js';
import { analyserDeclarationSymbole, analyserEquivalenceSymbolique, analyserOperationSymbolique, infoSymboliqueVide, type HoteSymbolique, type InfoSymbolique } from './symbolique.js';
import { ELEMENT_XML, ENTREES_ARCHIVE, SIGNATURES_XML_ARCHIVES, estGzip } from './xml-archives.js';
import { ETALONNAGE_VISION, IMAGE, analyserEnregistrerImage, analyserEtalonnerCamera, analyserOperationVision, estOperationVision } from './vision.js';
import { MELANGE_DECIMAL, OPERATIONS_DECIMALES, comparaisonsDecimales, estCalculEcrit, nombreEcritEnDecimal } from './decimaux-octets.js';
import { analyserPersistance, DESTINATIONS_PARTIES, estOperationPersistance } from './persistance.js';
import { actionsSalon, nomPartage, salonDeLaPage, TYPES_JOUEURS, typeDesJoueurs, verifierEvenementsSalons, verifierNomEvenement } from './salons.js';
import { parleEnDirect, TYPE_APPEL_DIRECT, verifierParler } from './voix.js';
import type { ActionVoix, ValeurVoix } from '../parser/voix.js';
import type { ActionSalon, ValeurSalon } from '../parser/salons.js';
import { estChargement, estEssaiPersistance } from '../parser/persistance.js';
import { verifierFuseaux } from './fuseaux.js';
import { verifierFonctionParallele } from './parallele.js';
import { analyserPublication } from './site.js';
import { nomsLances, renommer } from '../parser/fonctionsActions.js';
import { analyserFormes } from './formes.js';
import { analyserTempsReel, estRouteTempsReel } from './temps-reel.js';
import { estStyleDefini } from '../cibles/commun/styles-natifs.js';
import { analyserLangues, type LanguesDuProgramme } from './langues.js';
import { langueDuMot } from '../i18n/langues.js';
import { texteSource } from '../parser/langues.js';
import { lireExpressionDuTexte } from '../parser/parser.js';
import { ErreurSyntaxique } from '../parser/erreurs.js';
import type { AgentAppareil, DeclarationIaAppareil, FaireAction, FichierColle, Localisation, Paiement, ParlerAgent, PrisePhoto, EnregistrementMedia, ScanDocument, RecadragePhoto, ScanCode, TelechargementDocument, VerificationIdentite, Vibration } from '../parser/ast.js';
import { nomIaValide } from './noms-ia.js';
import type { InfoMethode, AppelMethode, Affectation as AffectationAst } from '../parser/ast.js';
import type { PlusProches, Serveur } from '../parser/ast.js';
import { formeIa, outilsIaDuProgramme, refusDonneeProches, refusEtiquettes, refusNombreProches, routeQuiLit } from './ia-outils.js';
import type {
  Programme,
  RegleSource,
  Page,
  Instruction,
  Expression,
  Comparaison,
  Test,
  DeclarationVariable,
  Boucle,
  Evenement,
  Action,
  Element,
  LitteralChaine,
  ModificationListe,
  DefinitionComposant,
  Parametre,
  UsageComposant,
  AccesChamp,
  Requete,
  Donnee,
  TypeChamp,
  Connexion,
  Formulaire,
  Bloc,
  DefinitionFonction,
  CasTest,
  DeclarationType,
  FonctionAnonyme,
  ListeAvecFonction,
  TypeAnnote,
  Disposition,
  Suppression,
  EnvoiFichier,
  Modification,
  TelechargementBon,
  TelechargementSource,
  SignatureDefi,
  Fidelite,
  Minuterie,
  Fenetre,
  GenreEvenement,
  Graphique,
} from '../parser/ast.js';
import {
  verifierMessage,
  verifierMinuterie,
  verifierCopier,
  verifierNoter,
  verifierImprimer,
  verifierPartager,
  verifierConfirmer,
  verifierFenetre,
  avertirFenetre,
  verifierTouches,
  verifierChangement,
  verifierSaisie,
  avertirBas,
  fenetreEnDouble,
  blocEnDouble,
  champIntrouvable,
  blocDuBas, blocDuGeste,
  verifierDeplacement,
  raccourciEnDouble,
  verifierOrdre,
  verifierRaccourciElement,
  type Hote,
  type PlaceGeste,
} from './interactions.js';
import type { Diagnostic } from './erreurs.js';
import { sansPlateforme } from '../ri/plateforme.js';
import type { PartieChaine } from '../lexer/types.js';
import { verifierBoucleQuiChange } from './boucles.js';
import { ElementsPage, type ElementRecense, type FormulaireRecense } from './elements.js';
import { optionCanonique, erreurSurElement, OPTIONS } from './styles.js';
import { contraste, FOND_PAGE } from './couleurs.js';
import { verifierAccessibilite, verifierContrasteDuTheme } from './accessibilite.js';
import { niveauxDesSousTitres } from './niveaux.js';
import { verifierElementEcran, verifierBlocEcran, texteSimple, type Signaler } from './ecran.js';
import { connaitreIconesDessinees } from '../vocabulaire/icones.js';
import { ligneLocale } from '../fichiers.js';
import { verifierChoixFichier, verifierEnvoiFichier, typeFichierChoisi, estFichierChoisi, aUnApercu, recenserFichiers, recenserCaptures, TYPE_FICHIER_DU_SERVEUR, type FichiersDeLaPage } from './fichiers.js';
import { verifierCarte, verifierMarqueur } from './carte.js';
import { JeuxDeLaPage, MOUVEMENTS, sceneDuTest, TYPE_POINT } from './jeux.js';
import { normaliserCarteGraphique, verifierBoucleCarteGraphique, verifierCarteGraphique, type HoteNoyau } from './gpu.js';
import { verifierMouvement, verifierDefilementsDeLaPage, verifierImage, verifierAudio, verifierVideo, verifierVueWeb, verifierVueDocument, verifierPrioritairesDeLaPage, verifierGraphique, verifierDossiersMedias } from './medias.js';
import { DEVISES } from '../cibles/format.js';
import { COULEURS_CSS } from '../cibles/web/styles.js';
import { analyserServeur, droitsDeRoute, adresseNormalisee, adresseRouteAgent, type Droits } from './serveur.js';
import { analyserServices, serviceDesComptes } from './services.js';
import { avecServices } from './logique.js';
import { deplierRoles } from './roles-langage.js';
import { simplifier } from './elements.js';
import { analyserNavigation, lireCible } from './navigation.js';
import { verifierPagesGardees } from './pages-gardees.js';
import { verifierRoles } from './roles.js';
import { nomDansLaPage, nomsDansLApi, fusionnerSources, lireAdressesConstantes, analyserSources, indexerSources, verifierRequeteSource, verifierOperationSource, trancherLesOperations, routeDeSource, verifierNomsDansLAdresse, type OperationDeSource, type InfoSource } from './sources.js';
import { avertirNomsDuLangage, refuserNomsSurPlusieursLignes } from './noms.js';
import { avertirBarresEcrites } from './barres-ecrites.js';
import { Portees, type Symbole } from './portees.js';
import { proposerNom } from './suggestions.js';
import { analyserAgentsAppareil } from './agents-appareil.js';
import {
  type TypeValeur,
  typeTuple,
  estTuple,
  positionTuple,
  TEXTE,
  NOMBRE,
  BOOLEEN,
  INCONNU,
  DECIMAL,
  FORMULE,
  OCTETS,
  listeDe,
  decrireType,
  decrireListe,
  estConnu,
  leProbable,
  probablement,
  compatibles,
  NOMBRE_ENTIER,
  ensembleDe,
  lierSortes,
  avecSortes,
  MATRICE,
  estMatrice,
  estMatriceConnue,
} from './types.js';
import { restaurerBranchements } from '../parser/embarque.js';
import { nomsLisibles, typeValeurRos, verifierActionRos } from './ros.js';
import { analyserMicrologiciel, analyserPilotes, typeAppelPilote, typeValeurBroche, verifierActionBroche, verifierActionBus, verifierActionCarte, type InfoCarte, type PiloteConnu } from './embarque.js';
import { lireStatutDeLErreur, STATUT_DE_L_ERREUR } from './statut-erreur.js';
import { type Dimension, DIMENSION_ANGLE, SANS_UNITE, mesureEcrite, uniteComposee, multiplierDimensions, diviserDimensions, memesDimensions, sansDimension, decrireDimension, symboleDe, motDeLUnite } from './unites.js';

/** Un nombre de cette dimension ; un nombre sans unité quand la dimension s'annule (« distance / distance »). */
/** Le calcul d'un texte, dans une fonction d'actions recopiée : il lit ses valeurs sous leur nouveau nom. */
const avecNoms = (expression: Expression, partie: PartieChaine): Expression =>
  (partie.renommes ?? []).reduce((lue, noms) => renommer(lue, new Map(Object.entries(noms))), expression);

function nombreEn(dimension: Dimension | undefined): TypeValeur {
  return dimension && !sansDimension(dimension) ? { genre: 'nombre', unite: dimension } : NOMBRE;
}

/** La dimension d'un type nombre, s'il en a une. */
const dimensionDe = (type: TypeValeur): Dimension | undefined => (type.genre === 'nombre' ? type.unite : undefined);

/** Les noms des fonctions appelées quelque part dans ces lignes (« f(x) »), sauf celles lancées en tâche. */
function nomsAppeles(corps: unknown): Set<string> {
  const noms = new Set<string>();
  const parcourir = (noeud: unknown): void => {
    if (Array.isArray(noeud)) {
      for (const n of noeud) parcourir(n);
      return;
    }
    if (!noeud || typeof noeud !== 'object') return;
    const objet = noeud as { type?: string; nom?: unknown; appel?: { arguments?: unknown } };
    // « lancer tache f(x) » : f travaille à côté ; seules ses valeurs sont calculées ici.
    if (objet.type === 'LancementTache') return parcourir(objet.appel?.arguments);
    if (objet.type === 'Appel' && typeof objet.nom === 'string') noms.add(objet.nom);
    for (const valeur of Object.values(objet)) if (valeur && typeof valeur === 'object') parcourir(valeur);
  };
  parcourir(corps);
  return noms;
}

/** « 5 » : un nombre écrit, tel qu'on l'a écrit (pour les messages des unités). */
const nombreEcritTel = (e: Expression): string => (e.type === 'Nombre' ? `« ${String(e.valeur).replace('.', ',')} »` : decrire(e));

/** Un nombre écrit tel quel, sans unité : « 5 », « -2 » (0 vaut 0 dans toutes les unités). */
const nombreSansUnite = (e: Expression): boolean => e.type === 'Nombre' && e.valeur !== 0;

/** Les classes « humalis-… » sont celles que Humalis pose lui-même (intertitre d'un groupe d'onglets…) : leur CSS est fourni par le projet produit. */
function estClasseInterne(classe: string): boolean {
  return classe.startsWith('humalis-');
}

/** Les options d'un élément, que « lien … vers "…" avec … » lit avant un paramètre de page. */
const NOMS_OPTIONS_ELEMENT = new Set([...Object.keys(OPTIONS), 'nom', 'style', 'ancre', 'nouvel', 'obligatoire', 'indice', 'minimum', 'maximum']);

/** Les paramètres de chaque page (« page "produit" avec parametre id »), pour vérifier les liens. */
const parametresDesPages = new Map<string, string[]>();
/** Les filtres d'adresse de chaque page (« page "catalogue" avec filtre categorie »), pour vérifier les liens. */
const filtresDesPages = new Map<string, { nom: string; nombre?: boolean }[]>();
/** Les langues déclarées (mot → code) : « langue » et leurs noms deviennent des valeurs intégrées. Vide sans bloc. */
const languesActives = new Map<string, string>();
/** Le programme garde ses pages : « hors ligne » et « derniere lecture » ont un sens. */
let pagesGardeesActives = false;

export interface ResultatAnalyse {
  /** Erreurs et avertissements, triés par ligne. */
  diagnostics: Diagnostic[];
  /** Un micrologiciel : la carte, et la mémoire réservée par chaque partie (src/analyse/embarque.ts). */
  carte?: InfoCarte;
  /** Les pilotes analysés (« pilote bme280 sur i2c … ») : leurs fonctions et leurs champs. */
  pilotes?: Map<string, PiloteConnu>;
  /** Les éléments de chaque page, avec leurs identifiants. */
  elements: Map<Page, ElementsPage>;
  /** Pour un événement, montrer, cacher ou changer texte : les éléments visés. */
  cibles: Map<Instruction, string[]>;
  /** Pour chaque `champ "…"` : l'identifiant du champ. */
  champs: Map<Expression, string>;
  /** L'adresse réelle d'une requête vers une route du serveur (« /api/produits »). */
  /** L'adresse réelle (« /api/produits ») d'une requête, d'une modification ou d'une suppression. */
  adressesRequetes: Map<Requete | Suppression | Modification | TelechargementBon | FaireAction | TelechargementDocument | Paiement | ParlerAgent | EnvoiFichier | TelechargementSource, string>;
  /** « envoyer fichier … vers "tomes" » vers le serveur du projet : le nom du champ fichier de la donnée de la route. */
  champsDesEnvois: Map<EnvoiFichier, string>;
  /** L'envoi d'un fichier vers une route qui modifie : PATCH, ou PUT « par remplacement » (POST sinon). */
  methodesDesEnvois: Map<EnvoiFichier, 'PATCH' | 'PUT'>;
  /** Les « {…} » qui sont des calculs : « {nombre de panier} ». */
  expressions: Map<PartieChaine, Expression>;
  /** Les routes (adresse normalisée) dont une page télécharge le bon : le serveur produit ne sert que celles-là. */
  bons: Set<string>;
  /** Les routes (adresse normalisée) qu'une page lit « en direct » : le serveur annonce leurs changements. */
  directs: Set<string>;
  /** Une page écrit « changer compte de … ». */
  changeDeCompte?: boolean;
  /** Une page écrit « activer notifications ». */
  activeNotifications?: boolean;
  /** Une page écrit « changer role de … » : le serveur ouvre cette route et relit le compte à chaque requête. */
  changeDeRole?: boolean;
  /** Le type d'une variable déclarée, ou de la variable d'une boucle. */
  types: Map<DeclarationVariable | Boucle, TypeValeur>;
  /** Chaque composant écrit en Humalis, vu comme une page (pour ses éléments). */
  pagesComposants: Map<DefinitionComposant, Page>;
  /** Les types donnés à chaque paramètre (« Fiche.prix »), usage par usage. */
  typesParametres: Map<string, TypeValeur[]>;
  /** Les variables déclarées « = rien » : elles n'ont pas encore de valeur (« produit est rien »). */
  facultatives: Set<DeclarationVariable>;
  /** La règle de la route de source qui permet chaque requête vers une source (pour `dans`). */
  reglesSources: Map<Requete, RegleSource>;
  /** Pour chaque page : les variables dont elle lit l'état de requête (en chargement, erreur…) ou qu'elle recharge. */
  etatsLus: Map<Page, Set<string>>;
  /** Les variables partagées qu'une requête vers une source remplit quelque part : leur état se lit dans tous les composants. */
  ciblesSourcesPartagees: Set<string>;
  /** La règle de la route de source qui permet un « supprimer » ou un « modifier ». */
  reglesOperations: Map<Suppression | Modification, OperationDeSource>;
  /** Les requêtes qui lisent un seul élément par son identifiant (« avec id » d'une page à paramètre). */
  lecturesUn: Set<Requete>;
  /** « … et recevoir chaque evenement : » : le type de ce qui arrive. */
  typesRecus: Map<Requete, TypeValeur>;
  /** Les envois vers une route « avec verification humaine » : la page y joint le jeton du contrôle. */
  requetesVerifiees: Set<Requete>;
  /** Le format français d'un « {…} » de texte : un nombre, la date d'un champ du serveur (F1), ou une devise. */
  formats: Map<PartieChaine, 'nombre' | 'date' | 'depuis' | 'dateLongue' | 'lettres' | 'FC' | 'EUR' | 'USD' | 'Ko' | 'Mo'>;
  /** « {x en lettres avec majuscule} » : la première lettre du résultat. */
  majuscules: Set<PartieChaine>;
  /** Un « {…} » vrai ou faux (même le champ d'une fiche lue sur le serveur) : il s'écrit « vrai » ou « faux ». */
  booleensAffiches: Set<PartieChaine>;
  /** « {n article} » : le mot à accorder. */
  pluriels: Map<PartieChaine, string>;
  /** « {prix en FC} » : le chemin de la valeur (« prix »), quand il diffère du texte entre accolades. */
  chemins: Map<PartieChaine, string>;
  /** Les fonctions écrites en haut du fichier, par nom. */
  fonctions: Map<string, InfoFonction>;
  /** « type point : » : chaque type déclaré, en fiche, par nom. */
  typesDeclares: Map<string, TypeValeur>;
  /** Les données des sources, par leur nom : « avec travail (mission) » les accepte comme un type. */
  donneesDesSources: Map<string, TypeValeur>;
  /** « rendre "Le {d}" » dans une fonction sans type écrit : une date, si tous ses appels lui en donnent une. */
  datesDesFonctions: { partie: PartieChaine; info: InfoFonction; rang: number }[];
  /** Les champs « depuis "…" » de chaque source : leur nom dans les pages (simplifié) → leur nom dans l'API. */
  nomsDansLesApis: Map<string, Map<string, string>>;
  /** « en json de reponse », reponse étant la donnée d'une source dont des noms s'écrivent autrement dans l'API : la source. */
  jsonDesSources: Map<Expression, string>;
  /** « calcul proches = les 5 plus proches de … parmi article » d'une page : l'adresse de la route qui lit la donnée. */
  recherchesSens: Map<Expression, string>;
  /** Les outils IA du programme : les formes demandées et les listes d'étiquettes, dans l'ordre de lecture. */
  outilsIa?: { formes: string[]; etiquettes: string[][]; imagesPages: boolean };
  /** Les IA déclarées sur l'appareil, par nom. */
  iasAppareil?: Map<string, DeclarationIaAppareil>;
  /** Les agents de l'appareil, par nom. */
  agentsAppareil?: Map<string, AgentAppareil>;
  /** « pour chaque n dans pairs(10) » : les boucles sur une suite (parcourue à la demande). */
  bouclesDeSuite: Set<Instruction>;
  /** Les méthodes des types, dépliées en fonctions (src/parser/methodes.ts) : type, puis méthode. */
  methodes: Map<string, Map<string, InfoMethode>>;
  /** Chaque forme d'un type à plusieurs formes (« cercle ») : le nom de son type (« forme »). */
  formes: Map<string, string>;
  /** « cercle avec rayon 3 », « vide » : la valeur d'une forme, qui porte son nom dans le champ « forme ». */
  valeursDeFormes: Map<Expression, string>;
  /** « selon f : cas cercle : … » sur un type à plusieurs formes : le cas compare le nom de la forme. */
  selonsDeFormes: Set<Instruction>;
  /** « ajouter x a vus » quand vus est un ensemble : x seulement s'il n'y est pas déjà. */
  ajoutsUniques: Set<Instruction>;
  /** « a + b », « a - b », « 2 * a » sur des matrices : l'opération de matrices qui remplace le calcul de nombres. */
  calculsDecimaux: Map<Expression, (typeof OPERATIONS_DECIMALES)[keyof typeof OPERATIONS_DECIMALES]>;
  comparaisonsExactes: Map<Test, 'comparerDecimaux' | 'comparerOctets' | 'comparerDates'>;
  listesDecimales: Set<Expression>;
  lecturesOctets: Set<Expression>;
  nomsXml: Set<Expression>;
  dimensionsImage: Set<Expression>;
  ajoutsXml: Set<ModificationListe>;
  champsDecimauxOctets: Map<Expression, 'decimalDuServeur' | 'octetsDuServeur'>;
  formatsDecimaux: Map<PartieChaine, { expression: Expression; devise?: FormatDevise }>;
  calculsMatrices: Map<Expression, { operation: 'additionMatrices' | 'soustractionMatrices' | 'echelleMatrice'; nombreADroite?: true }>;
  /** « {d} », « {d en kilometres} » : l'unité écrite après le nombre (« 100 m », « 1,5 km »). */
  unitesAffichees: Map<PartieChaine, string>;
  /** « afficher vitesse » quand vitesse est une mesure : le nombre, puis son unité (« 5 m/s »). */
  mesuresAffichees: Map<Expression, string>;
  /**
   * Les fonctions qui attendent : un canal, une tâche, une durée, ou une autre fonction qui attend. Dans le
   * programme, elles sont « async » et leurs appels attendus.
   */
  fonctionsQuiAttendent: Set<string>;
  /** « pour chaque v dans m » quand m est un canal : la boucle attend chaque valeur. */
  bouclesDeCanal: Set<Instruction>;
  /** Les fonctions lancées en tâche (« lancer tache f(x) ») : dans un programme, elles écrivent dans le terminal. */
  fonctionsLancees: Set<string>;
  /** « lancer tache … dans t », « recevoir v depuis m » qui déclarent leur variable (sinon, ils la changent). */
  declarationsDeTaches: Set<Instruction>;
  /** « recevoir v depuis m » : la sorte des valeurs reçues. */
  typesDeReception: Map<Instruction, TypeValeur>;
  /** « fermer m » lu comme une fermeture de connexion, quand m est un canal. */
  fermeturesDeCanal: Set<Instruction>;
  /** Le fichier a des pages : les tâches et les canaux, qui vivent dans un programme, y sont refusés. */
  avecPages?: boolean;
  /** « f(x) » où f est une valeur (un paramètre, une variable) et non une fonction écrite en haut du fichier. */
  appelsDeValeurs: Set<Expression>;
  /** « double » écrit sans parenthèses : la fonction elle-même, passée comme valeur. */
  referencesFonctions: Set<Expression>;
  /** Le type de chaque valeur reçue par une fonction sans nom, et de ce qu'elle rend. */
  fonctionsAnonymes: Map<FonctionAnonyme, { parametres: TypeValeur[]; retour: TypeValeur }>;
  /** Les fonctions d'actions (sans « rendre ») : leurs appels sont dépliés par le parser. */
  fonctionsActions: Set<string>;
  /** « panier.prix » lu sur une liste : la liste des valeurs de ce champ. */
  projections: Set<AccesChamp>;
  /** Les tableaux de données : le schéma de chaque valeur qui rend un tableau, et ce que lit chaque lecture (tableaux.ts). */
  tableaux: InfoTableaux;
  optim: InfoOptim;
  symbolique: InfoSymbolique;
  champsDeTuple: Map<Extract<Expression, { type: 'ElementDe' }>, string>;
  /** « … dont … » : les champs de chaque élément, lus par leur nom dans la condition. */
  filtres: Map<Expression, string[]>;
  /** « trier … » : trier des nombres ou des textes. */
  tris: Map<Expression, 'nombre' | 'texte'>;
  /** Les noms des couleurs du bloc « theme : » : permises comme les couleurs de base. */
  couleursTheme: Set<string>;
  /** L'en-tête et le pied communs, analysés comme des pages. */
  pagesDispositions: Map<Disposition, Page>;
  /** Les formes d'application spéciales (widget, tuile, commande vocale…), analysées comme des pages. */
  pagesFormes: Map<object, Page>;
  /** Leurs couleurs claire et sombre, pour avertir d'un texte qui se verrait mal. */
  valeursTheme: Map<string, { clair: string; sombre: string }>;
  /** Les modes que l'application peut montrer : un seul avec « mode clair » ou « mode sombre » sans bouton qui change le thème. */
  modesVus: readonly ('clair' | 'sombre')[];
  /** Le fond des pages : « couleur fond … » du thème, sinon celui de Humalis (pour les contrastes). */
  fondPage: { clair: string; sombre: string };
  /** L'identifiant de chaque fenêtre (« fenetre_details »). */
  fenetres: Map<Fenetre, string>;
  /** L'identifiant de chaque bloc nommé (« bloc_catalogue »), par nom. */
  blocsNommes: Map<string, string>;
  /** Les langues du programme (bloc « langues ») et les versions du bloc « traductions ». */
  langues: LanguesDuProgramme;
  /** « langue » (la langue choisie) ou un nom de langue lu comme valeur : « langue », ou le code (« en »). */
  referencesLangue: Map<Expression, string>;
  /** « changer langue par anglais » : le code de la langue choisie. */
  changementsLangue: Map<Instruction, string>;
  /** « en base64 de piece » : le fichier que cette opération lit, et le nom de la variable qui reçoit ses octets avant l'action. */
  fichiersLus: Map<Expression, { nom: string; fichier: Expression }>;
  /** « ouvrir la session avec reponse » : les champs de cette variable qui portent un jeton. */
  jetonsDeSession: Map<Expression, { champs?: string[]; type: TypeValeur }>;
  /** « largeur reglable dans l » : la largeur que la variable déclare (« variable l = 600 »), où un double-clic revient. */
  largeursDeDepart: Map<Bloc, number>;
}

/** Ce que l'analyse sait d'une fonction : ce qu'elle rend, et les types reçus à chaque appel. */
export interface InfoFonction {
  definition: DefinitionFonction;
  retour: TypeValeur;
  /** Pour chaque appel, le type de chaque valeur donnée. */
  appels: TypeValeur[][];
  /** « avec a (point) » : le type écrit de chaque valeur reçue (undefined si aucun). */
  types?: (TypeValeur | undefined)[];
  /** « rend nombre » : le type écrit de la valeur rendue. */
  retourDeclare?: TypeValeur;
}

/** Ce que les pages savent du serveur du même fichier. */
interface Liens {
  /** Les salons des serveurs du fichier (nom → serveur), pour le multijoueur. */
  salons?: Map<string, string>;
  /** Les sources (API existantes) du programme. */
  sources: Map<string, InfoSource>;
  /** Une page du programme ouvre une conversation (« parler en direct »). */
  parleEnDirect?: boolean;
  serveur?: string;
  /** « connexion google » dans le serveur du fichier. */
  connexionGoogle?: boolean;
  /** « connexion apple » dans le serveur du fichier. */
  connexionApple?: boolean;
  connexionCleAcces?: boolean;
  doubleAuthentification?: boolean;
  /** « connecte peut supprimer son compte » dans une route du serveur du fichier. */
  suppressionCompte?: boolean;
  /** « invitations vers … » et « mot de passe oublie vers … » dans le serveur du fichier. */
  comptes: { invitations: boolean; oublie: boolean; inscription?: boolean };
  /** « fidelite par … de … : » dans le serveur du fichier. */
  fidelite?: Fidelite;
  routes: Map<string, { adresse: string; chemin?: string; donnee: Donnee; droits: Droits; verificationHumaine?: boolean }>;
  /** Plusieurs services : le service de chaque route, et leurs noms. */
  servicesDesRoutes?: Map<string, string>;
  services?: string[];
  donnees: Map<string, Donnee>;
  /** Le nom de chaque « … peut faire "x" », et l'adresse de sa route. */
  actions?: Map<string, string>;
  /** Chaque donnée payable, et l'adresse de sa route. */
  payees?: Map<string, string>;
  /** Les IA du serveur qui en a (« » pour l'IA sans nom), et le nom de ce serveur ; absent sans IA. */
  ia?: { noms: string[]; serveur: string; droit?: boolean; donnees?: Donnee[] };
  /** Les IA déclarées sur l'appareil, par nom. */
  iasAppareil?: Map<string, DeclarationIaAppareil>;
  /** Les variables partagées du programme : une fonction qui rend une valeur ne les lit pas. */
  partagees?: Set<string>;
  /** Les agents déclarés en haut du fichier, qui tournent sur l'appareil, par nom. */
  agentsAppareil?: Map<string, AgentAppareil>;
  /** Les agents déclarés sur les serveurs et leurs routes ouvertes (« connecte peut parler a agent "…" »). */
  agents?: { noms: string[]; routes: Map<string, string>; serveur: string };
  /** Les types déclarés en haut du fichier : « comme commande_lue ». */
  typesIa?: DeclarationType[];
  /** Les serveurs du programme : « les 5 plus proches … parmi article » lit la route de sa donnée. */
  serveursSens?: Serveur[];
  actionsDonnees?: Map<string, string>;
  actionsParametres?: Map<string, string[]>;
  resumes?: Map<string, string>;
  champsCompte?: string[];
  documentsDonnees?: Map<string, string>;
  /** Le nom de chaque « document "x" », et l'adresse de la route qui lit sa donnée. */
  documents?: Map<string, string>;
}

/** Ce que l'analyse sait des composants déclarés dans le fichier. */
interface Composants {
  externes: Set<string>;
  /** Nom du composant Humalis → ses paramètres. */
  humalis: Map<string, string[]>;
  /** Nom du composant Humalis → types déclarés de ses paramètres (s'il y en a). */
  typesParametres?: Map<string, Map<string, { annote: TypeAnnote; type: TypeValeur }>>;
  /** Les dessins 3d écrits à la main (« utiliser dessin 3d "Ocean" … »). */
  dessins3d?: Set<string>;
}

/** Ce que la page sait déjà de la personne : connectée, ou admin (« si utilisateur est … »). */
type Garde = 'connecte' | 'admin' | `role:${string}` | undefined;

/** La garde la plus forte des deux : admin passe avant connecté. */
const plusForte = (a: Garde, b: Garde): Garde => (a === 'admin' || b === 'admin' ? 'admin' : a?.startsWith('role:') ? a : b?.startsWith('role:') ? b : (a ?? b));

/** Les composants que chaque bloc place, à n'importe quelle profondeur : lus une seule fois par bloc. */
const composantsPlaces = new WeakMap<object, Set<string>>();
function placeLeComposant(corps: object | undefined, nom: string): boolean {
  if (!corps) return false;
  let places = composantsPlaces.get(corps);
  if (!places) {
    const vus = new Set<string>();
    const lire = (valeur: unknown): void => {
      if (valeur === null || typeof valeur !== 'object') return;
      const noeud = valeur as { type?: unknown; nom?: unknown };
      if (noeud.type === 'Composant') vus.add(noeud.nom as string);
      for (const v of Array.isArray(valeur) ? valeur : Object.values(valeur)) lire(v);
    };
    lire(corps);
    composantsPlaces.set(corps, (places = vus));
  }
  return places.has(nom);
}

/**
 * La garde d'un composant : celle de toutes les pages où il est placé, s'il n'est placé
 * que dans des pages réservées ; rien s'il est dans une page ouverte, l'en-tête, le pied ou un autre composant.
 */
function gardeDuComposant(nom: string, programme: Programme): Garde {
  const ailleurs = [programme.entete?.corps, programme.pied?.corps, programme.barreDessinee?.corps, programme.ouverture?.corps, ...programme.composants.map((c) => c.corps)];
  if (ailleurs.some((corps) => placeLeComposant(corps, nom))) return undefined;
  const pages = programme.pages.filter((p) => placeLeComposant(p.corps, nom));
  if (pages.length === 0 || pages.some((p) => !p.reservee)) return undefined;
  if (pages.some((p) => p.reservee?.qui === 'connecte')) return 'connecte';
  const qui = pages[0].reservee?.qui;
  return pages.every((p) => p.reservee?.qui === qui) ? qui : 'connecte';
}

/** Les composants, chacun après ceux qui le placent (« Panneau » place « Etiquette » : Panneau d’abord) ; un cycle garde l'ordre écrit. */
function apresCeuxQuiLesPlacent(composants: Programme['composants']): Programme['composants'] {
  const restent = [...composants];
  const ranges: Programme['composants'] = [];
  while (restent.length > 0) {
    const i = restent.findIndex((c) => !restent.some((autre) => autre !== c && placeLeComposant(autre.corps, c.nom)));
    ranges.push(...restent.splice(Math.max(i, 0), 1));
  }
  return ranges;
}

/**
 * Le type probable d'un paramètre de composant : celui de tous ses emplois, s'ils sont d'accord. Un seul emploi dont on ne sait rien
 * suffit à ne rien dire : un nombre mis en forme ne doit pas effacer un texte.
 */
function typeRecu(recus: TypeValeur[]): TypeValeur {
  const types = recus.map(leProbable);
  if (types.length === 0 || types.some((t) => !estConnu(t))) return INCONNU;
  // « [] » ne dit pas ce qu'elle contient : l'autre liste le dit.
  const precis = types.filter((t) => t.genre !== 'liste' || estConnu(t.de));
  const premier = precis[0] ?? types[0]!;
  if (precis.every((t) => JSON.stringify(t) === JSON.stringify(premier))) return probablement(premier);
  return precis.every((t) => t.genre === 'nombre' && !t.unite) ? probablement(NOMBRE) : INCONNU;
}

/** La garde que pose une condition « si utilisateur est connecte|admin ». */
const gardeDe = (test: Test): Garde => {
  // « … et utilisateur est admin » garde la page ; avec « ou », rien n'est sûr.
  if (test.type === 'Combinaison') return test.operateur === 'et' ? plusForte(gardeDe(test.gauche), gardeDe(test.droite)) : undefined;
  return test.gauche.type === 'EtatUtilisateur' && test.operateur === 'vrai' ? test.gauche.etat : undefined;
};

/** Une instruction est soit affichée (vue), soit exécutée (dans un événement). */
type Contexte = 'vue' | 'evenement';

/**
 * Où se trouve un bloc de la vue : dans la page, ou dans une boucle (avec
 * les éléments de son corps). Un « si » ou un bloc de mise en page garde la
 * place de son parent : un événement y vise les mêmes éléments.
 */
type Place =
  | { genre: 'page' }
  | { genre: 'boucle'; elements: ElementRecense[]; formulaires: FormulaireRecense[] };

/**
 * Vérifie le sens d'un programme déjà analysé par le parser : variables
 * déclarées, éléments visés, types simples, place des instructions. Ne
 * modifie pas l'arbre et collecte toutes les erreurs au lieu de
 * s'arrêter à la première.
 */
/**
 * Les modes que l'application peut montrer. « mode clair » ou « mode sombre » n'en laisse qu'un,
 * sauf si un bouton change le thème (« changer theme par … », « basculer theme »).
 */
function modesVus(programme: Programme): readonly ('clair' | 'sombre')[] {
  const mode = programme.theme?.mode?.valeur;
  if (mode !== 'clair' && mode !== 'sombre') return ['clair', 'sombre'];
  return JSON.stringify(programme).includes('"action":"changerTheme"') ? ['clair', 'sombre'] : [mode];
}

/** Les blocs qui peuvent porter « avec style "…" si … » : une simple boîte. */
const BLOCS_STYLE_SI = new Set(['bloc', 'ligne', 'colonne', 'grille', 'section']);
/** Le nom d'un bloc dans une phrase (« pas sur des onglets »). */
const NOMS_DES_BLOCS: Record<string, string> = { onglets: 'des onglets', onglet: 'un onglet', deroulant: 'un déroulant', accordeon: 'un accordéon', carrousel: 'un carrousel', menu: 'un menu', filAriane: "un fil d'Ariane" };

export function analyserSens(programme: Programme, classesCss?: Set<string>): ResultatAnalyse {
  connaitreIconesDessinees(programme.iconesDessinees ?? []);
  // Les rôles : vérifiés, puis dépliés en un type caché et des fonctions d'aiguillage (src/analyse/roles-langage.ts).
  const diagnosticsDesRoles = deplierRoles(programme);
  // Une variable de bloc changée par un événement devient une variable de la page (variables-des-blocs.ts).
  const diagnosticsDesBlocs = remonterVariablesDesBlocs(programme);
  // « icone dessin », où « dessin » est un paramètre : un choix entre les icônes que ses appels donnent.
  const iconesRecues = deplierIconesRecues(programme);
  diagnosticsDesBlocs.push(...iconesRecues.diagnostics);
  // « … sur la carte graphique » enveloppe son opération entière (gpu.ts).
  normaliserCarteGraphique(programme);
  // Une source peut être répartie sur plusieurs blocs (ou fichiers) : on les fusionne avant l'analyse.
  const diagnosticsFusionSources: Diagnostic[] = [];
  lireAdressesConstantes(programme.sources, programme.calculsPartages ?? [], diagnosticsFusionSources);
  if (programme.sources.length > 1) {
    programme.sources = fusionnerSources(programme.sources, diagnosticsFusionSources);
  }
  const resultat: ResultatAnalyse = {
    diagnostics: [],
    elements: new Map(),
    cibles: new Map(),
    champs: new Map(),
    types: new Map(),
    pagesComposants: new Map(),
    pagesDispositions: new Map(),
    pagesFormes: new Map(),
    typesParametres: new Map(),
    facultatives: new Set(),
    lecturesUn: new Set(),
    typesRecus: new Map(),
    bons: new Set(),
    directs: new Set(),
    reglesSources: new Map(),
    etatsLus: new Map(),
    ciblesSourcesPartagees: new Set(),
    reglesOperations: new Map(),
    adressesRequetes: new Map(),
    champsDesEnvois: new Map(),
    methodesDesEnvois: new Map(),
    formats: new Map(),
    majuscules: new Set(),
    booleensAffiches: new Set(),
    pluriels: new Map(),
    chemins: new Map(),
    expressions: new Map(),
    fonctions: new Map(),
    typesDeclares: new Map(),
    donneesDesSources: new Map(),
    datesDesFonctions: [],
    jsonDesSources: new Map(),
    nomsDansLesApis: new Map(programme.sources.flatMap((s) => { const noms = nomsDansLApi(s); return noms.size ? [[s.nom, noms] as const] : []; })),
    recherchesSens: new Map(),
    methodes: programme.methodes ?? new Map(),
    bouclesDeSuite: new Set(),
    formes: new Map(),
    valeursDeFormes: new Map(),
    selonsDeFormes: new Set(),
    ajoutsUniques: new Set(),
    calculsDecimaux: new Map(),
    comparaisonsExactes: new Map(),
    listesDecimales: new Set(),
    lecturesOctets: new Set(),
    nomsXml: new Set(),
    dimensionsImage: new Set(),
    ajoutsXml: new Set(),
    champsDecimauxOctets: new Map(),
    formatsDecimaux: new Map(),
    calculsMatrices: new Map(),
    unitesAffichees: new Map(),
    mesuresAffichees: new Map(),
    fonctionsQuiAttendent: new Set(),
    requetesVerifiees: new Set(),
    bouclesDeCanal: new Set(),
    fonctionsLancees: new Set(),
    fermeturesDeCanal: new Set(),
    declarationsDeTaches: new Set(),
    typesDeReception: new Map(),
    appelsDeValeurs: new Set(),
    referencesFonctions: new Set(),
    fonctionsAnonymes: new Map(),
    fonctionsActions: new Set(programme.fonctionsActions ?? []),
    projections: new Set(),
    tableaux: infoTableauxVide(),
    optim: infoOptimVide(),
    symbolique: infoSymboliqueVide(),
    champsDeTuple: new Map(),
    filtres: new Map(),
    tris: new Map(),
    couleursTheme: new Set((programme.theme?.couleurs ?? []).map((c) => c.nom)),
    fenetres: new Map(),
    blocsNommes: new Map(),
    valeursTheme: new Map((programme.theme?.couleurs ?? []).map((c) => [c.nom, { clair: c.clair, sombre: c.sombre ?? c.clair }])),
    modesVus: modesVus(programme),
    fondPage: programme.theme?.fond ? { clair: programme.theme.fond.clair, sombre: programme.theme.fond.sombre } : FOND_PAGE,
    langues: { langues: [], traductions: new Map(), suiventLaLangue: new Set() },
    referencesLangue: new Map(),
    changementsLangue: new Map(),
    fichiersLus: new Map(),
    jetonsDeSession: new Map(),
    largeursDeDepart: new Map(),
  };
  verifierDossiersMedias(programme.dossiersMedias ?? [], (message, ligne) => resultat.diagnostics.push({ gravite: 'erreur', message, ligne }));
  // « couleur fond » et « couleur texte » du thème : le texte des pages doit se lire sur leur fond.
  if (programme.theme) resultat.diagnostics.push(...verifierContrasteDuTheme(programme.theme, resultat.modesVus));
  // Les langues d'abord : avec elles, « langue » et « anglais » sont des valeurs intégrées.
  // Le niveau automatique des sous-titres, avant tout ce qui lit ces niveaux.
  for (const corps of [...programme.pages.map((p) => p.corps), programme.entete?.corps, programme.pied?.corps, programme.barreDessinee?.corps, programme.ouverture?.corps, ...programme.composants.map((c) => c.corps)]) {
    if (corps) niveauxDesSousTitres(corps);
  }
  resultat.langues = analyserLangues(programme, resultat.diagnostics);
  pagesGardeesActives = programme.pagesGardees !== undefined;
  languesActives.clear();
  for (const langue of resultat.langues.langues) languesActives.set(langue.mot, langue.code);
  const nomsPages = new Set(programme.pages.map((p) => p.nom));
  if (programme.pagesGardees) verifierPagesGardees(programme.pagesGardees, programme.pages, (message, ligne) => resultat.diagnostics.push({ gravite: 'erreur', message, ligne }));
  parametresDesPages.clear();
  for (const p of programme.pages) parametresDesPages.set(p.nom, p.parametres);
  filtresDesPages.clear();
  for (const p of programme.pages) filtresDesPages.set(p.nom, p.filtres ?? []);

  // Un fichier CSS déclaré mais illisible rend la vérification des noms incertaine.
  const classes = classesCss ?? (programme.fichiersStyle.length > 0
    ? undefined
    : new Set(programme.styles.flatMap((b) => [...b.css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]))));

  // Les variables du haut du fichier sont partagées entre les pages : on
  // les analyse une fois, puis chaque page les voit (portée « application »).
  const globale = new AnalysePage(
    { type: 'Page', nom: '', parametres: [], corps: [], ligne: 0 },
    nomsPages,
    resultat,
    classes,
  );
  // « si projets est en chargement » dans un composant, « envoyer requete … dans projets » dans un autre : la variable est partagée.
  {
    const noms = new Set(programme.partages.map((p) => p.nom));
    const vus = new Set<unknown>();
    const chercher = (x: unknown): void => {
      if (!x || typeof x !== 'object' || vus.has(x)) return;
      vus.add(x);
      if (Array.isArray(x)) return x.forEach(chercher);
      const o = x as { type?: unknown; source?: unknown; resultat?: unknown };
      if ((o.type === 'Requete' || o.type === 'EnvoiFichier') && o.source !== undefined && typeof o.resultat === 'string' && noms.has(o.resultat)) resultat.ciblesSourcesPartagees.add(o.resultat);
      Object.values(x).forEach(chercher);
    };
    chercher([programme.pages, programme.composants, programme.entete, programme.pied, programme.barreDessinee]);
  }

  // Les comptes : ceux du service qui les garde (le seul serveur, ou celui sans « comptes du serveur »).
  const comptesDuProjet = serviceDesComptes(programme.serveurs) ?? programme.serveurs[0];
  const cheminRoute = (r: { adresse: string; chemin?: string }) => r.chemin ?? `/api/${adresseNormalisee(r.adresse)}`;
  const liens: Liens = { actionsParametres: new Map(programme.serveurs.flatMap((s) => s.routes.flatMap((r) => (r.actions ?? []).map((a) => [a.nom, (a.parametres ?? []).map((p) => p.nom)] as [string, string[]])))), resumes: new Map(programme.serveurs.flatMap((s) => s.routes.flatMap((r) => (r.resumes ?? []).map((x) => [`${adresseNormalisee(r.adresse)}/${simplifier(x.nom).replace(/_/g, '-')}`, `${cheminRoute(r)}/${simplifier(x.nom).replace(/_/g, '-')}`] as [string, string])))), champsCompte: programme.serveurs.flatMap((s) => (s.champsCompte ?? []).map((c) => c.nom)), payees: new Map(programme.serveurs.flatMap((s) => s.routes.flatMap((r) => (r.apresPaiement ? [[r.apresPaiement.donnee, cheminRoute(r)] as [string, string]] : [])))), ia: ((s) => (s ? { noms: [...(s.ia ? [''] : []), ...(s.iasNommees ?? []).map((n) => n.nom)], serveur: s.nom, droit: s.droitIa !== undefined, donnees: s.donnees } : undefined))(programme.serveurs.find((s) => s.ia || s.iasNommees?.length)), agents: (() => { const noms: string[] = []; const routes = new Map<string, string>(); let serveur = ''; for (const s of programme.serveurs) { if (s.agents?.length) { if (!serveur) serveur = s.nom; for (const a of s.agents) noms.push(a.nom); } for (const r of s.routes) if (r.droitAgent) routes.set(r.droitAgent.agent, r.chemin ?? adresseRouteAgent(r.adresse)); } return noms.length ? { noms, routes, serveur } : undefined; })(), typesIa: programme.typesDeclares ?? [], serveursSens: programme.serveurs, actionsDonnees: new Map(programme.serveurs.flatMap((s) => s.routes.flatMap((r) => (r.actions ?? []).map((a) => [a.nom, a.donnee] as [string, string])))), documentsDonnees: new Map(programme.serveurs.flatMap((s) => (s.documents ?? []).map((d) => [d.nom, d.donnee] as [string, string]))), documents: new Map(programme.serveurs.flatMap((s) => (s.documents ?? []).flatMap((d) => { const route = s.routes.find((r) => r.regles.some((x) => x.donnee === d.donnee && x.actions.includes('lire'))); return route ? [[d.nom, cheminRoute(route)] as [string, string]] : []; }))), actions: new Map(programme.serveurs.flatMap((s) => s.routes.flatMap((r) => (r.actions ?? []).map((a) => [a.nom, cheminRoute(r)] as [string, string])))), sources: new Map(), parleEnDirect: parleEnDirect(programme), serveur: programme.serveurs[0]?.nom, connexionGoogle: comptesDuProjet?.connexionGoogle !== undefined, connexionApple: comptesDuProjet?.connexionApple !== undefined, connexionCleAcces: comptesDuProjet?.connexionCleAcces !== undefined, doubleAuthentification: comptesDuProjet?.doubleAuthentification !== undefined, suppressionCompte: (comptesDuProjet?.routes ?? []).some((r) => r.regles.some((x) => x.soi && x.actions.includes('supprimer'))), comptes: { invitations: comptesDuProjet?.invitations !== undefined, oublie: comptesDuProjet?.motDePasseOublie !== undefined, inscription: comptesDuProjet?.inscriptionLibre !== undefined }, fidelite: programme.serveurs[0]?.fidelite, routes: new Map(), donnees: new Map() };
  liens.services = programme.serveurs.map((s) => s.nom);
  liens.partagees = new Set(programme.partages.map((p) => p.nom));
  liens.salons = new Map(programme.serveurs.flatMap((s) => (s.salons ?? []).map((x) => [x.nom, s.nom] as [string, string])));
  liens.servicesDesRoutes = new Map(programme.serveurs.flatMap((s) => s.routes.map((r) => [adresseNormalisee(r.adresse), s.nom] as [string, string])));
  for (const serveur of programme.serveurs) {
    for (const donnee of serveur.donnees) liens.donnees.set(donnee.nom, donnee);
    for (const route of serveur.routes) {
      const donnee = liens.donnees.get(route.regles[0]?.donnee ?? '');
      if (donnee) liens.routes.set(adresseNormalisee(route.adresse), { adresse: route.adresse, ...(route.chemin !== undefined ? { chemin: route.chemin } : {}), donnee, droits: droitsDeRoute(route), ...(route.regles.some((r) => r.verificationHumaine) ? { verificationHumaine: true } : {}) });
    }
  }

  // « ia "locale" sur l'appareil … » : validation des noms, doublons et repli sur le serveur.
  if (programme.iasAppareil?.length) {
    const mapAppareil = new Map<string, DeclarationIaAppareil>();
    for (const ia of programme.iasAppareil) {
      if (!nomIaValide(ia.nom)) {
        resultat.diagnostics.push({
          gravite: 'erreur',
          ligne: ia.ligne,
          message: `« ia "${ia.nom}" sur l'appareil » : un nom d’IA commence par une lettre, puis des lettres, des chiffres, des espaces, - ou _ (30 caractères au plus).`,
        });
        continue;
      }
      const deja = mapAppareil.get(ia.nom);
      if (deja) {
        resultat.diagnostics.push({
          gravite: 'erreur',
          ligne: ia.ligne,
          message: `l’IA sur l’appareil « ${ia.nom} » est déjà déclarée (ligne ${deja.ligne}).`,
        });
        continue;
      }
      mapAppareil.set(ia.nom, ia);
      if (ia.repliServeur) {
        if (!liens.ia) {
          resultat.diagnostics.push({
            gravite: 'erreur',
            ligne: ia.ligne,
            message: `« ia "${ia.nom}" sur l'appareil sinon sur le serveur » demande un serveur déclarant « ia "${ia.nom}" » et un droit « connecte peut demander a ia ».`,
          });
        } else if (!liens.ia.noms.includes(ia.nom)) {
          resultat.diagnostics.push({
            gravite: 'erreur',
            ligne: ia.ligne,
            message: `« ia "${ia.nom}" sur l'appareil sinon sur le serveur » : l’IA « ${ia.nom} » manque dans le serveur "${liens.ia.serveur}". Ajoutez la ligne « ia "${ia.nom}" » dans ce serveur.`,
          });
        } else if (!liens.ia.droit) {
          resultat.diagnostics.push({
            gravite: 'erreur',
            ligne: ia.ligne,
            message: `« ia "${ia.nom}" sur l'appareil sinon sur le serveur » demande un droit dans le serveur "${liens.ia.serveur}" : connecte peut demander a ia.`,
          });
        }
      } else if (liens.ia && liens.ia.noms.includes(ia.nom)) {
        resultat.diagnostics.push({
          gravite: 'erreur',
          ligne: ia.ligne,
          message: `l’IA sur l’appareil « ${ia.nom} » porte le même nom qu’une IA du serveur "${liens.ia.serveur}" : ajoutez « sinon sur le serveur » pour le repli, ou choisissez un autre nom.`,
        });
      }
    }
    liens.iasAppareil = mapAppareil;
    resultat.iasAppareil = mapAppareil;
  }

  // « agent "coach" avec ia "locale" : » en haut du fichier : son IA, ses fonctions-outils, ses bornes.
  if (programme.agentsAppareil?.length) {
    const agentsServeur = new Map(programme.serveurs.flatMap((s) => (s.agents ?? []).map((a): [string, number] => [a.nom, a.ligne])));
    const agents = analyserAgentsAppareil(programme, { erreur: (message, ligne) => resultat.diagnostics.push({ gravite: 'erreur', ligne, message }) }, liens.iasAppareil, liens.ia, agentsServeur);
    liens.agentsAppareil = agents;
    resultat.agentsAppareil = agents;
  }

  liens.sources = indexerSources(programme.sources, liens.donnees);
  // Un nom que deux sources (ou un serveur) se partagent ne désigne personne : il reste refusé comme type.
  for (const { source } of liens.sources.values()) for (const d of source.donnees) if (d.cle === d.nom && programme.sources.filter((s) => s.donnees.some((x) => x.nom === d.nom)).length === 1) resultat.donneesDesSources.set(d.nom, { genre: 'donnee', nom: d.nom });
  // « type point : » : avant les variables partagées, qui peuvent l'écrire (« variable fil (liste de points) = [] avec partagee »).
  enregistrerTypes(programme.typesDeclares ?? [], resultat);
  const partages = globale.declarerPartages(programme.partages, Boolean(programme.micrologiciel));

  const composants: Composants = {
    externes: new Set(programme.composantsExternes.map((c) => c.nom)),
    humalis: new Map(programme.composants.map((c) => [c.nom, c.parametres.map((p) => p.nom)])),
    dessins3d: new Set((programme.dessins3d ?? []).map((d) => d.nom)),
  };

  resultat.diagnostics.push(...diagnosticsFusionSources, ...diagnosticsDesRoles, ...diagnosticsDesBlocs);
  resultat.diagnostics.push(...refuserNomsSurPlusieursLignes(programme));
  resultat.avecPages = programme.pages.length > 0;
  resultat.fonctionsLancees = nomsLances(programme);
  // Les fonctions d'abord : les pages connaissent ce qu'elles rendent.
  const fonctions = resultat.fonctions;
  for (const definition of programme.fonctions) {
    const deja = fonctions.get(definition.nom);
    if (deja) {
      resultat.diagnostics.push({
        gravite: 'erreur',
        message: `la fonction « ${definition.nom} » est déjà définie (ligne ${deja.definition.ligne}).`,
        ligne: definition.ligne,
      });
      continue;
    }
    fonctions.set(definition.nom, { definition, retour: INCONNU, appels: [] });
  }
  // Les types écrits des fonctions (« avec a (point) rend nombre »).
  resultat.outilsIa = outilsIaDuProgramme(programme);
  for (const info of fonctions.values()) {
    const resoudre = (annote: TypeAnnote) => dateRecue(typeDeAnnote(annote, typesEcrits(resultat), resultat.diagnostics), resultat.avecPages === true);
    if (info.definition.parametres.some((p) => p.type)) info.types = info.definition.parametres.map((p) => (p.type ? resoudre(p.type) : undefined));
    if (info.definition.retour) info.retourDeclare = resoudre(info.definition.retour);
  }
  const typesComposants = new Map<string, Map<string, { annote: TypeAnnote; type: TypeValeur }>>();
  for (const definition of programme.composants) {
    if (!definition.parametres.some((p) => p.typeAnnote)) continue;
    const carte = new Map<string, { annote: TypeAnnote; type: TypeValeur }>();
    for (const p of definition.parametres) {
      if (p.typeAnnote) carte.set(p.nom, { annote: p.typeAnnote, type: dateRecue(typeDeAnnote(p.typeAnnote, typesEcrits(resultat), resultat.diagnostics), resultat.avecPages === true) });
    }
    typesComposants.set(definition.nom, carte);
  }
  if (typesComposants.size > 0) composants.typesParametres = typesComposants;
  // Les pilotes (« pilote bme280 sur i2c … », src/analyse/embarque.ts) : avant les fonctions et le micrologiciel qui s'en servent.
  restaurerBranchements(programme.micrologiciel);
  if (programme.pilotes?.length || programme.micrologiciel?.appareils.length) {
    resultat.pilotes = analyserPilotes(programme, {
      erreur: (message, ligne) => resultat.diagnostics.push({ gravite: 'erreur', message, ligne }),
      resoudre: (annote) => typeDeAnnote(annote, typesEcrits(resultat), resultat.diagnostics),
      fonction: (info, champs) => {
        const page: Page = { type: 'Page', nom: `fonction ${info.definition.nom}`, parametres: [], corps: [], ligne: info.definition.ligne };
        new AnalysePage(page, nomsPages, resultat, classes, [], composants, [], liens, fonctions).analyserFonctionPilote(info, champs);
      },
    });
  }
  for (const info of fonctions.values()) {
    const page: Page = { type: 'Page', nom: `fonction ${info.definition.nom}`, parametres: [], corps: [], ligne: info.definition.ligne };
    new AnalysePage(page, nomsPages, resultat, classes, [], composants, [], liens, fonctions).analyserFonction(info);
  }
  // Une fonction qui en appelle une qui attend attend à son tour (son appel est attendu) : connu avant les pages, qui ne l'appellent que dans un événement.
  for (const info of fonctions.values()) {
    // Le calcul sur la carte graphique, et une bibliothèque web (chargée au premier appel) : l'appel attend.
    if (info.definition.calculNatif || info.definition.externe?.web !== undefined) resultat.fonctionsQuiAttendent.add(info.definition.nom);
  }
  const appelees = new Map([...fonctions.values()].map((info) => [info.definition.nom, nomsAppeles(info.definition.corps)]));
  for (let change = true; change; ) {
    change = false;
    for (const [nom, noms] of appelees) {
      if (!resultat.fonctionsQuiAttendent.has(nom) && [...noms].some((n) => resultat.fonctionsQuiAttendent.has(n))) {
        resultat.fonctionsQuiAttendent.add(nom);
        change = true;
      }
    }
  }
  // « programme : » : analysé comme le corps d'une fonction, avec « arguments », les fichiers et « quitter ».
  if (programme.programme) {
    const page: Page = { type: 'Page', nom: 'programme', parametres: [], corps: [], ligne: programme.programme.ligne };
    new AnalysePage(page, nomsPages, resultat, classes, [], composants, [], liens, fonctions).analyserProgramme(programme.programme.corps, programme.programme.ligne);
  }
  // « micrologiciel pour "…" : », ses tâches et ses interruptions : chaque corps comme un programme (src/analyse/embarque.ts).
  if (programme.micrologiciel) {
    const carte = analyserMicrologiciel(programme, {
      erreur: (message, ligne) => resultat.diagnostics.push({ gravite: 'erreur', message, ligne }),
      corps: (corps, ligne, variables) => {
        const page: Page = { type: 'Page', nom: 'micrologiciel', parametres: [], corps: [], ligne };
        new AnalysePage(page, nomsPages, resultat, classes, [], composants, [], liens, fonctions).analyserCorpsCarte(corps, ligne, variables);
      },
    });
    if (carte) resultat.carte = carte;
    // Un champ de message s'écrit « commande.lineaire.x » dans les messages, comme dans le fichier.
    if (programme.micrologiciel.ros) for (const d of resultat.diagnostics) d.message = nomsLisibles(d.message);
  }
  // « robot "…" : » et « monde "…" : » : masses, pièces, liens vers les broches et les sujets (src/analyse/robots.ts).
  if (programme.robots?.length || programme.mondes?.length) analyserRobots(programme, (message, ligne) => resultat.diagnostics.push({ gravite: 'erreur', message, ligne }));


  // L'en-tête et le pied communs s'analysent comme une page : ils voient les variables partagées et la session.
  for (const disposition of [programme.entete, programme.pied, programme.barreDessinee, programme.ouverture]) {
    if (!disposition) continue;
    const page: Page = { type: 'Page', nom: disposition.genre, parametres: [], corps: disposition.corps, ligne: disposition.ligne };
    resultat.pagesDispositions.set(disposition, page);
    for (const style of disposition.styles) {
      const option = optionCanonique(style.propriete, style.valeur, resultat.couleursTheme);
      if ('erreur' in option) resultat.diagnostics.push({ gravite: 'erreur', message: option.erreur, ligne: disposition.ligne });
    }
    new AnalysePage(page, nomsPages, resultat, classes, partages, composants, [], liens, fonctions).analyser();
  }

  // Les formes d'application spéciales : leurs corps s'analysent comme des pages.
  analyserTempsReel(programme, resultat.diagnostics);
  resultat.pagesFormes = analyserFormes(programme, (page) => new AnalysePage(page, nomsPages, resultat, classes, partages, composants, [], liens, fonctions).analyser(), resultat.diagnostics);

  for (const morceau of [programme.entete, programme.pied, programme.barreDessinee, programme.ouverture, ...programme.composants]) {
    if (!morceau) continue;
    const { corps, ligne } = morceau;
    resultat.diagnostics.push(...verifierAccessibilite({ type: 'Page', nom: '', parametres: [], corps, ligne }, resultat.valeursTheme, resultat.modesVus, resultat.fondPage, true));
  }
  for (const page of programme.pages) {
    new AnalysePage(page, nomsPages, resultat, classes, partages, composants, [], liens, fonctions).analyser();
    resultat.diagnostics.push(...verifierAccessibilite(page, resultat.valeursTheme, resultat.modesVus, resultat.fondPage));
    for (const [sans, genre] of [[page.sansEntete, 'entete'], [page.sansPied, 'pied']] as const) {
      if (sans && !programme[genre]) {
        resultat.diagnostics.push({
          gravite: 'avertissement',
          message: `la page « ${page.nom} » se passe d'un ${genre === 'entete' ? 'en-tête' : 'pied de page'}, mais l'application n'en a pas : écrivez « ${genre} : » en haut du fichier, ou retirez « sans ${genre} ».`,
          ligne: page.ligne,
        });
      }
    }
  }

  // Un composant écrit en Humalis s'analyse comme une page dont les paramètres sont des variables déjà déclarées. Il vient
  // après ce qui le place : ses paramètres ont alors le type de ce qu'on leur donne.
  for (const definition of apresCeuxQuiLesPlacent(programme.composants)) {
    if (!/^\p{Lu}/u.test(definition.nom)) {
      const suggestion = definition.nom.charAt(0).toUpperCase() + definition.nom.slice(1);
      resultat.diagnostics.push({
        gravite: 'erreur',
        message: `le nom d'un composant commence par une majuscule : « ${suggestion} ».`,
        ligne: definition.ligne,
      });
    }
    const page: Page = { type: 'Page', nom: definition.nom, parametres: [], corps: definition.corps, ligne: definition.ligne };
    resultat.pagesComposants.set(definition, page);
    new AnalysePage(page, nomsPages, resultat, classes, partages, composants, definition.parametres, liens, fonctions).analyser(gardeDuComposant(definition.nom, programme));
  }

  // Un fichier vide, ou qui ne déclare ni page, ni serveur, ni composant, ni programme : rien ne serait produit.
  if (programme.pages.length === 0 && programme.serveurs.length === 0 && programme.composants.length === 0 && (programme.sources ?? []).length === 0 && !programme.programme && !programme.micrologiciel && !programme.robots?.length && !programme.mondes?.length) {
    resultat.diagnostics.push({ gravite: 'avertissement', ligne: 1, message: 'ce programme n’a aucune page : rien ne s’afficherait. Commencez par : page "accueil" :, puis, en dessous et décalé, titre "Bonjour".' });
  }
  // Plusieurs blocs « serveur » : autant de services, qui se connaissent les uns les autres.
  avecServices(programme.serveurs, () => {
    for (const serveur of programme.serveurs) analyserServeur(serveur, resultat.diagnostics, programme.pages);
  }, programme.sources, programme.fonctions, { programme, analyser: analyserSens });
  analyserServices(programme.serveurs, resultat.diagnostics);
  verifierEvenementsSalons(programme.pages, programme.serveurs, (message, ligne) => resultat.diagnostics.push({ gravite: 'erreur', message, ligne }));
  verifierRoles(programme, resultat.diagnostics);
  analyserSources(programme.sources, programme.serveurs, resultat.diagnostics);
  analyserExperiences(programme, resultat.diagnostics);
  analyserNavigation(programme, resultat.diagnostics);
  analyserPublication(programme, resultat.diagnostics);

  // Un test vise une page de l'application.
  for (const test of programme.tests) {
    // « test "…" dans le monde "…" : » : vérifié par « humalis tester », qui réunit le monde et les nœuds.
    if (test.monde) continue;
    // « test "double" : » : un essai de fonctions ; ses valeurs s'analysent comme celles d'un programme.
    if (test.page === undefined) {
      const page: Page = { type: 'Page', nom: `test ${test.nom}`, parametres: [], corps: [], ligne: test.ligne };
      new AnalysePage(page, nomsPages, resultat, classes, [], composants, [], liens, fonctions).analyserEssai(test);
      continue;
    }
    if (!nomsPages.has(test.page)) {
      resultat.diagnostics.push({
        gravite: 'erreur',
        message: `le test « ${test.nom} » vise la page « ${test.page} », qui n'existe pas. Pages : ${[...nomsPages].join(', ') || 'aucune'}.${proposerNom(test.page, nomsPages)}`,
        ligne: test.ligne,
      });
    }
  }

  trancherLesOperations(
    resultat.reglesOperations,
    [...resultat.reglesSources].map(([requete, regle]) => ({ regle, parUnId: resultat.lecturesUn.has(requete) })),
    (message, ligne) => void resultat.diagnostics.push({ gravite: 'erreur', message, ligne }),
  );

  // Une valeur reçue sans type écrit est une date quand chaque appel de sa fonction lui en donne une.
  for (const { partie, info, rang } of resultat.datesDesFonctions) {
    const recus = info.appels.map((types) => types[rang]);
    if (recus.length > 0 && recus.every((t) => t?.genre === 'texte' && t.date !== undefined)) resultat.formats.set(partie, 'date');
  }

  // Un nom déjà refusé pour sa ligne (« utilisateur » pris par la session) n'a pas besoin d'un avertissement en plus.
  const refuses = new Set(resultat.diagnostics.filter((d) => d.message.startsWith('le nom « ')).map((d) => d.ligne));
  resultat.diagnostics.push(...avertirNomsDuLangage(programme).filter((d) => !refuses.has(d.ligne)), ...avertirBarresEcrites(programme));
  // Une police en plus que rien ne nomme alourdit l'application pour rien. Une feuille à part peut la nommer : on ne la lit pas ici.
  if (programme.theme && programme.fichiersStyle.length === 0) {
    const css = programme.styles.map((s) => s.css).join('\n').toLowerCase();
    for (const police of programme.theme.polices) {
      const nom = police.nom.toLowerCase();
      if (police.role === undefined && !css.includes(nom) && !programme.theme.polices.some((p) => p.role !== undefined && p.nom.toLowerCase() === nom)) resultat.diagnostics.push({ gravite: 'avertissement', message: `la police « ${police.nom} » est livrée, mais aucun style ne la nomme : ajoutez font-family: "${police.nom}" à un style, ou retirez-la.`, ligne: police.ligne });
    }
  }
  // Un composant récrit pour chaque icône qu'il peut recevoir : le même avis ne se dit qu'une fois.
  if (iconesRecues.recrits) resultat.diagnostics = resultat.diagnostics.filter((d, i, tous) => tous.findIndex((x) => x.ligne === d.ligne && x.message === d.message) === i);
  resultat.diagnostics.sort((a, b) => a.ligne - b.ligne);
  return resultat;
}

const NOMS_ACTIONS: Record<string, string> = {
  ajouter: 'ajouter',
  retirer: 'retirer',
  afficherErreur: 'afficher erreur',
  montrer: 'montrer',
  cacher: 'cacher',
  rediriger: 'rediriger',
  revenir: 'revenir',
  changerTexte: 'changer texte',
  changerTheme: 'changer theme',
  viderChamp: 'vider champ',
  remplirChamp: 'remplir champ',
};

const NOMS_OPERATEURS: Record<string, string> = {
  inferieur: 'est inférieur à',
  superieur: 'est supérieur à',
  inferieurOuEgal: 'est inférieur ou égal à',
  superieurOuEgal: 'est supérieur ou égal à',
};

/** Les valeurs qui se calculent toujours, une fois : un fichier peut s'y lire (« lecturePermise »). */
const VALEURS_QUI_LISENT = new Set<Expression['type']>(['Chaine', 'Calcul', 'OperationGeneraliste', 'OperationTexte', 'Remplacement', 'Fiche', 'Liste', 'Appel']);

class AnalysePage {
  private readonly portees = new Portees();
  private readonly elements: ElementsPage;
  /** Variables déclarées au premier niveau de la page, avec leur ligne. */
  private readonly declareesPlusLoin = new Map<string, number>();
  /** Variables de boucles déjà fermées, avec la ligne de leur boucle. */
  private readonly boucleFermee = new Map<string, number>();
  /** Les éléments affichés seulement dans un « si utilisateur est … » de la vue. */
  private readonly elementsGardes = new Map<string, Garde>();
  /** La garde du bloc analysé : une requête gardée ne sera pas refusée à un visiteur. */
  private garde: Garde;
  /** La page lit ou change la session ; la ligne d'un nom « utilisateur » déclaré. */
  private litLaSession = false;
  private elementEnCours?: string;
  private ligneNomUtilisateur?: number;
  /** Le formulaire dont on analyse le bloc, s'il y en a un. */
  private formulaireOuvert?: Formulaire;
  /** « verification humaine » : la ligne du contrôle de la page (un seul), et les lignes où son jeton est lu. */
  private verificationHumaine?: number;
  private readonly jetonsVerification: number[] = [];
  /** Les envois vers une route qui exige le contrôle : la page doit l'avoir. */
  private readonly envoisVerifies: number[] = [];
  /** Les formulaires déjà vus (nom → ligne), et l'événement « est soumis » de chacun (identifiant → ligne). */
  private readonly formulairesVus = new Map<string, number>();
  private readonly soumissions = new Map<string, number>();
  /** Un événement « est soumis » vise un formulaire introuvable (déjà signalé). */
  private soumissionPerdue = false;
  /** Les lignes des éléments animés « au defilement » de la page. */
  private readonly defilements: number[] = [];
  /** Les lignes des images « prioritaire » de la page. */
  private readonly prioritaires: number[] = [];
  /** Les choix de fichier de la page, par variable (pour vérifier « envoyer fichier »). */
  private fichiers: FichiersDeLaPage = new Map();
  /** Les variables remplies par une capture de la page : elles s'envoient comme un fichier choisi. */
  private captures = new Set<string>();

  // ─── Les interactions ───────────────────
  /** L'événement ouvert, et les blocs où l'on se trouve (minuterie, question, bouton d'un message, fenêtre). */
  private readonly cadre = {
    evenement: undefined as GenreEvenement | undefined,
    minuteries: 0,
    questions: 0,
    actionsMessage: 0,
    fenetres: 0,
    /** Une attente (requête, question) est déjà passée dans cet événement. */
    attente: false,
  };
  /** Les fenêtres de la page, recensées d'avance : « montrer "…" » peut venir avant elles. */
  private readonly fenetres: { noeud: Fenetre; id: string; nom: string; ouverte: boolean; fermee: boolean }[] = [];
  /** Les blocs nommés (« section … avec nom "catalogue" »), et la ligne de leur « arrive en bas de ». */
  private readonly blocsNommes = new Map<string, { id: string; ligne: number; bas?: number; fil?: true }>();
  /** « glisse vers … sur "x" » : le bloc et le sens de chaque geste déjà écrit, et sa ligne. */
  private readonly gestes = new Map<string, number>();
  /** Les listes déplaçables (« pour chaque … dans taches avec deplacement »), avec la ligne de leur boucle. */
  private readonly listesDeplacees = new Map<string, number>();
  /** Les raccourcis de la page (« controle+k », ou « entree@recherche » dans un champ), avec leur ligne. */
  private readonly raccourcis = new Map<string, number>();
  /** Les « quand l'ordre de … change », vérifiés à la fin : la boucle peut venir après. */
  private readonly evenementsOrdre: Evenement[] = [];
  /** « {choisie.jour} » d'une fiche dont le champ ne reçoit une date que plus loin (« changer choisie par fiche avec jour c.jour ») : revu à la fin. */
  private readonly datesEnAttente: { partie: PartieChaine; fiche: Extract<TypeValeur, { genre: 'fiche' }>; champ: string }[] = [];
  /** Les « {…} » d'un texte lu par la machine (« date et heure "{demain} 00:00" ») : la valeur telle quelle, sans habillage. */
  private readonly partiesBrutes = new Set<PartieChaine>();

  constructor(
    private readonly page: Page,
    private readonly nomsPages: Set<string>,
    private readonly resultat: ResultatAnalyse,
    private readonly classesDefinies?: Set<string>,
    private readonly partages: Symbole[] = [],
    private readonly composants: Composants = { externes: new Set(), humalis: new Map() },
    private readonly parametres: Parametre[] = [],
    private readonly liens: Liens = { sources: new Map(), routes: new Map(), donnees: new Map(), comptes: { invitations: false, oublie: false } },
    private readonly fonctions: Map<string, InfoFonction> = new Map(),
  ) {
    this.elements = new ElementsPage(page, resultat.diagnostics);
    resultat.elements.set(page, this.elements);
    this.jeux = new JeuxDeLaPage(this.hote(), page.corps, composants.dessins3d ?? new Set());
    this.recenserInteractions(page.corps);

    for (const instruction of page.corps) {
      if (instruction.type === 'Variable' && !this.declareesPlusLoin.has(instruction.nom)) {
        this.declareesPlusLoin.set(instruction.nom, instruction.ligne);
      }
    }
  }

  /** Les scènes, « a chaque image » et les valeurs des jeux de la page (jeux.ts). */
  private readonly jeux: JeuxDeLaPage;

  /** Le nombre de boucles ouvertes dans un événement ou une fonction (pour « arreter »). */
  private boucles = 0;
  /** Les « pour chaque » de la page autour de ce qui est lu, du plus large au plus proche (un champ y a une valeur par ligne). */
  private readonly bouclesDeVue: Boucle[] = [];
  /** Les éléments de chaque branche « si / sinon » ouverte : un événement y vise d'abord ceux de sa branche. */
  private branches: ElementRecense[][] = [];

  /** La fonction dont on analyse le corps, et les types de ce qu'elle rend. */
  private fonctionOuverte?: { info: InfoFonction; rendus: TypeValeur[] };
  /** Le corps déplié d'une fonction-outil d'un agent de l'appareil : « rendre » y donne la valeur au modèle. */
  private outilOuvert?: { nom: string };

  /** Dans « programme : » : les fichiers et « quitter » y sont permis. */
  private dansProgramme = false;

  /**
   * Le réseau d'un programme : les ports sont des nombres, les adresses des textes ; « envoyer … a », « recevoir de » et
   * « fermer » visent une connexion (ou le client d'un « ecouter en tcp »), « repondre » un message d'« ecouter en udp ».
   * Le texte reçu peut être rien (l'autre côté a fermé, ou rien n'est venu en UDP).
   */
  private reseau(i: Extract<Instruction, { type: 'ActionReseau' }>, contexte: Contexte, place: Place): void {
    // « fermer m » quand m est un canal : la même phrase ferme un canal ou une connexion.
    // Dans une fonction (où le réseau n'existe pas), une valeur reçue sans type se ferme comme un canal.
    const typeFerme = i.operation === 'fermer' ? this.portees.chercher(i.nom!)?.type : undefined;
    if (typeFerme && (typeFerme.genre === 'canal' || (!estConnu(typeFerme) && this.fonctionOuverte))) {
      this.resultat.fermeturesDeCanal.add(i);
      this.tacheOuCanal({ type: 'OperationCanal', operation: 'fermer', canal: { type: 'Reference', nom: i.nom!, ligne: i.ligne }, ligne: i.ligne });
      return;
    }
    const mot = { ecouter: `ecouter en ${i.protocole}`, connecter: `se connecter en ${i.protocole}`, envoyer: 'envoyer … a', recevoir: 'recevoir de', fermer: 'fermer', arreter: "arreter d'ecouter", envoyerUdp: 'envoyer … en udp', repondre: 'repondre' }[i.operation];
    if (!this.dansProgramme || this.fonctionOuverte) {
      this.erreur(`« ${mot} » s'écrit dans le bloc « programme : » (humalis compile … --cible programme) : une page, une fonction ou une application n'ouvrent pas de connexion réseau.`, i.ligne);
      return;
    }
    this.cadre.attente = true;
    const sorte = (v: Expression, genre: 'texte' | 'nombre', quoi: string) => {
      const t = this.typeDe(v);
      if (estConnu(t) && t.genre !== genre) this.erreur(`« ${mot} » attend ${quoi} ; ${decrire(v)} est ${decrireType(t)}.`, i.ligne);
    };
    if (i.port) {
      sorte(i.port, 'nombre', 'un numéro de port (un nombre)');
      if (i.port.type === 'Nombre' && (!Number.isInteger(i.port.valeur) || i.port.valeur < 1 || i.port.valeur > 65535)) this.erreur(`le port ${i.port.valeur} n'existe pas : un port va de 1 à 65535.`, i.ligne);
    }
    if (i.adresse) {
      sorte(i.adresse, 'texte', i.protocole === 'websocket' ? 'une adresse en texte (ws://… ou wss://…)' : 'la machine en texte ("localhost", "192.168.1.20")');
      const ecrite = i.adresse.type === 'Chaine' && i.adresse.parties.every((p) => p.type === 'texte') ? i.adresse.parties.map((p) => p.valeur).join('') : undefined;
      if (i.protocole === 'websocket' && ecrite !== undefined && !/^wss?:\/\/[^\s/]+/.test(ecrite)) this.erreur(`« se connecter en websocket » attend une adresse complète en ws:// ou wss:// ; « ${ecrite} » n'en est pas une.`, i.ligne);
    }
    if (i.valeur) {
      const t = this.typeDe(i.valeur);
      if (estConnu(t) && t.genre !== 'texte' && t.genre !== 'nombre') this.erreur(`« ${mot} » envoie un texte ; ${decrire(i.valeur)} est ${decrireType(t)}. Une fiche ou une liste s'envoie en texte avec « en json de … ».`, i.ligne);
    }
    // La cible d'un envoi, d'une lecture ou d'une fermeture : une connexion ; d'une réponse : un message UDP.
    const viser = (modele: string) => {
      const symbole = this.portees.chercher(i.nom!);
      if (!symbole) {
        this.erreur(`« ${i.nom} » n'existe pas ici : « ${mot} » vise ${modele === CONNEXION_RESEAU.modele ? 'une connexion (se connecter en tcp … dans connexion, ou le client d\'un « ecouter en tcp … avec client »)' : 'le message d\'un « ecouter en udp … avec message »'}.`, i.ligne);
        return;
      }
      if (estConnu(symbole.type) && !(symbole.type.genre === 'fiche' && symbole.type.modele === modele)) this.erreur(`« ${mot} » vise ${modele === CONNEXION_RESEAU.modele ? 'une connexion' : 'un message reçu en UDP'} ; « ${i.nom} » est ${decrireType(symbole.type)}.`, i.ligne);
    };
    // « dans x » : la connexion, ou le texte reçu (qui peut être rien).
    const recevoirDans = (nom: string, type: TypeValeur, peutManquer: boolean) => {
      const deja = this.portees.chercher(nom);
      if (!deja) {
        this.declarer(nom, i.ligne, type);
        const symbole = this.portees.chercher(nom);
        if (peutManquer && symbole) this.facultatifs.add(symbole);
      } else if (estConnu(deja.type) && !compatibles(deja.type, type)) this.erreur(`« ${nom} » est ${decrireType(deja.type)} : ${type === TEXTE ? 'le texte reçu est un texte' : 'une connexion ne va pas dans une autre sorte de valeur'}.`, i.ligne);
    };
    switch (i.operation) {
      case 'ecouter':
        this.portees.ouvrir();
        this.declarer(i.nom!, i.ligne, i.protocole === 'udp' ? MESSAGE_UDP : CONNEXION_RESEAU);
        this.bloc(i.corps ?? [], contexte, place);
        this.portees.fermer();
        return;
      case 'connecter':
        recevoirDans(i.variable!, CONNEXION_RESEAU, false);
        return;
      case 'envoyer':
      case 'fermer':
        viser(CONNEXION_RESEAU.modele!);
        return;
      case 'recevoir':
        viser(CONNEXION_RESEAU.modele!);
        recevoirDans(i.variable!, TEXTE, true);
        return;
      case 'repondre':
        viser(MESSAGE_UDP.modele!);
        return;
      case 'envoyerUdp':
        if (i.variable !== undefined) recevoirDans(i.variable, TEXTE, true);
        return;
      case 'arreter':
        return;
    }
  }

  /** « programme : » : « arguments » (les textes écrits après le nom du programme) est déclaré, ses actions se suivent. */
  /** Un corps d'un micrologiciel (démarrage, tâche, interruption) : les variables de la carte sont visibles, et leurs types appris reviennent. */
  analyserCorpsCarte(corps: Instruction[], ligne: number, variables: Map<string, { type: TypeValeur; ligne: number }>): void {
    this.portees.ouvrir();
    for (const [nom, v] of variables) this.declarer(nom, v.ligne, v.type);
    this.portees.ouvrir();
    this.dansProgramme = true;
    this.bloc(corps, 'evenement', { genre: 'page' });
    this.dansProgramme = false;
    this.portees.fermer();
    for (const [nom, v] of variables) v.type = this.portees.chercher(nom)?.type ?? v.type;
    this.portees.fermer();
  }

  /** Une fonction d'un pilote : ses champs sont des variables, que ses actions changent (src/analyse/embarque.ts). */
  analyserFonctionPilote(info: InfoFonction, champs: Map<string, TypeValeur>): void {
    this.portees.ouvrir();
    for (const [nom, type] of champs) this.declarer(nom, info.definition.ligne, type);
    this.analyserFonction(info);
    this.portees.fermer();
  }

  analyserProgramme(corps: Instruction[], ligne: number): void {
    this.portees.ouvrir();
    this.declarer('arguments', ligne, { genre: 'liste', de: TEXTE });
    this.dansProgramme = true;
    this.bloc(corps, 'evenement', { genre: 'page' });
    this.dansProgramme = false;
    this.portees.fermer();
  }

  /** Le corps d'une fonction : ses paramètres sont déclarés, ses actions calculent. */
  analyserFonction(info: InfoFonction): void {
    this.portees.ouvrir();
    info.definition.parametres.forEach((p, i) => {
      this.declarer(p.nom, p.ligne, info.types?.[i] ?? INCONNU);
      const symbole = this.portees.chercher(p.nom);
      if (p.type?.ouRien && symbole) this.facultatifs.add(symbole);
    });
    this.fonctionOuverte = { info, rendus: [] };
    // Une fonction qui s'appelle elle-même connaît déjà ce qu'elle rend, s'il est écrit.
    if (info.retourDeclare) info.retour = info.retourDeclare;
    this.bloc(info.definition.corps, 'evenement', { genre: 'page' });
    // Ce que rend la fonction : le type écrit (« rend nombre »), sinon le premier type connu parmi ses « rendre ».
    if (info.retourDeclare) {
      for (const rendu of this.fonctionOuverte.rendus) {
        if (!compatibles(info.retourDeclare, rendu)) this.erreur(`la fonction « ${info.definition.nom} » rend ${decrireType(info.retourDeclare)} (rend ${decrireAnnote(info.definition.retour!)}), mais un « rendre » donne ${decrireType(rendu)}.`, info.definition.ligne);
      }
    }
    info.retour = info.retourDeclare ?? this.fonctionOuverte.rendus.find(estConnu) ?? INCONNU;
    this.fonctionOuverte = undefined;
    this.portees.fermer();
  }

  /**
   * « selon f : cas cercle : … » : chaque cas nomme une forme du type ; dans le cas, f est de cette forme (ses champs
   * se lisent). Sans « sinon », chaque forme a son cas.
   */
  private selonDeFormes(instruction: Extract<Instruction, { type: 'Selon' }>, type: Extract<TypeValeur, { genre: 'fiche' }>, contexte: Contexte, place: Place): void {
    this.resultat.selonsDeFormes.add(instruction);
    const noms = type.formes!.map((f) => f.nom);
    const vues = new Set<string>();
    const symbole = instruction.valeur.type === 'Reference' ? this.portees.chercher(instruction.valeur.nom) : undefined;
    for (const cas of instruction.cas) {
      const formes: string[] = [];
      for (const v of cas.valeurs) {
        if (v.type !== 'Reference' || !noms.includes(v.nom)) {
          this.erreur(`« selon » sur « ${type.modele} » : chaque cas nomme une forme (${noms.join(', ')}).`, cas.ligne);
          continue;
        }
        if (vues.has(v.nom)) this.erreur(`la forme « ${v.nom} » a déjà son cas.`, cas.ligne);
        vues.add(v.nom);
        formes.push(v.nom);
      }
      // Dans « cas cercle », f est un cercle : ses champs se lisent.
      const avant = symbole?.type;
      if (symbole && formes.length === 1) symbole.type = { ...type, forme: formes[0] };
      this.sousBloc(cas.corps, contexte, place);
      if (symbole) symbole.type = avant!;
    }
    const oubliees = noms.filter((n) => !vues.has(n));
    if (instruction.sinon.length === 0 && oubliees.length > 0) {
      this.erreur(`« selon » oublie ${oubliees.length > 1 ? 'les formes' : 'la forme'} ${oubliees.join(', ')} de « ${type.modele} » : ajoutez ${oubliees.length > 1 ? 'leurs cas' : 'son cas'} (cas ${oubliees[0]} :), ou « sinon : ».`, instruction.ligne);
    }
    this.sousBloc(instruction.sinon, contexte, place);
  }

  /** « test "double" : » : chaque « verifier que … vaut … » ; la valeur attendue est du type de la valeur obtenue. */
  analyserEssai(test: CasTest): void {
    this.portees.ouvrir();
    this.dansProgramme = true;
    for (const etape of test.etapes) {
      if (etape.type !== 'VerifierValeur' && etape.type !== 'VerifierRefus') continue;
      const obtenu = this.typeDe(etape.valeur);
      if (etape.type === 'VerifierValeur') {
        const attendu = this.typeDe(etape.attendu);
        if (!compatibles(obtenu, attendu)) this.erreur(`le test « ${test.nom} » compare ${decrireType(obtenu)} à ${decrireType(attendu)} : la valeur attendue est de la même sorte.`, etape.ligne);
      }
    }
    this.dansProgramme = false;
    this.portees.fermer();
  }

  /** `gardeDesPages` : pour un composant, ce que garantissent les pages où il est placé. */
  analyser(gardeDesPages?: Garde): void {
    // « reservee a admin » : seule cette personne arrive ici, ses requêtes ne seront pas refusées.
    this.garde = plusForte(gardeDesPages, this.page.reservee?.qui);
    this.portees.ouvrir();
    // Les mêmes symboles pour toutes les pages : le type d'une liste vide,
    // appris par un ajout dans une page, vaut aussi pour les autres.
    for (const symbole of this.partages) this.portees.declarerSymbole(symbole);
    this.portees.ouvrir();
    for (const p of this.parametres) {
      const declare = this.composants.typesParametres?.get(this.page.nom)?.get(p.nom);
      const type = declare ? declare.type : typeRecu(this.resultat.typesParametres.get(`${this.page.nom}.${p.nom}`) ?? []);
      this.declarer(p.nom, p.ligne, type);
      const symbole = this.portees.chercher(p.nom);
      if (p.typeAnnote?.ouRien && symbole) this.facultatifs.add(symbole);
    }
    // Les paramètres de la page sont lus dans son adresse : du texte.
    for (const p of this.page.parametres) {
      // « lien … vers "produit" avec nom … » lirait l'option « nom » : ce nom ne peut pas servir.
      if (NOMS_OPTIONS_ELEMENT.has(simplifier(p))) {
        this.erreur(
          `« ${p} » ne peut pas nommer un paramètre de page : c'est une option des éléments (avec ${p} …). Choisissez un autre nom.`,
          this.page.ligne,
        );
      }
      this.declarer(p, this.page.ligne, TEXTE);
    }
    // Les filtres sont lus dans la requête de l'adresse : un texte, ou un nombre, et « rien » quand l'adresse ne les a pas.
    for (const f of this.page.filtres ?? []) {
      if (NOMS_OPTIONS_ELEMENT.has(simplifier(f.nom))) {
        this.erreur(`« ${f.nom} » ne peut pas nommer un filtre de page : c'est une option des éléments (avec ${f.nom} …). Choisissez un autre nom.`, f.ligne);
      }
      if (this.page.parametres.includes(f.nom)) {
        this.erreur(`« ${f.nom} » est à la fois un paramètre et un filtre de la page « ${this.page.nom} » : choisissez un seul rôle (un paramètre est dans le chemin, un filtre dans ?${f.nom}=…).`, f.ligne);
        continue;
      }
      this.declarer(f.nom, f.ligne, f.nombre ? NOMBRE : TEXTE);
    }
    this.recenserGardes(this.page.corps, undefined);
    this.fichiers = recenserFichiers(this.page.corps);
    this.captures = recenserCaptures(this.page.corps);
    this.bloc(this.page.corps, 'vue', { genre: 'page' });
    for (const { partie, fiche, champ } of this.datesEnAttente) {
      if (!this.partiesBrutes.has(partie) && fiche.champs.some((c) => c.nom === champ && c.date)) this.resultat.formats.set(partie, 'date');
    }
    // L'aperçu lit les variables de la page, comme un texte (« {produit.nom} | Boutique Démo »).
    for (const valeur of [this.page.apercu?.titre, this.page.apercu?.description, this.page.apercu?.image]) {
      if (valeur) this.typeDe(valeur);
    }
    this.verifierEtatsRequetes();
    // « jeton = verification humaine » : le jeton vient du contrôle de cette page.
    if (this.verificationHumaine === undefined) {
      for (const ligne of new Set(this.jetonsVerification)) this.erreur('« verification humaine » lit le jeton du contrôle anti-robots : ajoutez « verification humaine » dans un formulaire de cette page.', ligne);
      for (const ligne of new Set(this.envoisVerifies)) this.erreur('cette route demande la vérification humaine : ajoutez « verification humaine » au formulaire de cette page, avant son bouton.', ligne);
    }
    verifierDefilementsDeLaPage(this.defilements, this.signaler());
    verifierPrioritairesDeLaPage(this.prioritaires, this.signaler());
    this.jeux.finDePage();
    this.finInteractions();
    this.portees.fermer();
    this.portees.fermer();
    // Un formulaire sans « est soumis » n'envoie rien (un formulaire en double est déjà refusé,
    // et un événement qui vise un nom mal écrit l'est aussi : pas de remarque de plus).
    for (const formulaire of this.soumissionPerdue ? [] : this.elements.formulaires) {
      if (this.soumissions.has(formulaire.id) || this.formulairesVus.get(formulaire.nom) !== formulaire.ligne) continue;
      this.avertissement(
        `le formulaire « ${formulaire.nom} » n’envoie rien : ajoutez quand le formulaire "${formulaire.nom}" est soumis : suivi de ce qu’il faut faire.`,
        formulaire.ligne,
      );
    }
    // Le code produit nomme la session « utilisateur » : une variable du même nom la cacherait.
    // Une variable partagée du même nom aussi, signalée une seule fois à sa déclaration.
    const partagee = this.partages.find((p) => simplifier(p.nom) === 'utilisateur');
    const ligne = this.ligneNomUtilisateur ?? partagee?.ligne;
    const message =
      'le nom « utilisateur » est pris par la session (« si utilisateur est … », « se connecter ») : donnez un autre nom à cette variable, par exemple « membre ».';
    if (this.litLaSession && ligne !== undefined && !this.resultat.diagnostics.some((d) => d.ligne === ligne && d.message === message)) {
      this.erreur(message, ligne);
    }
  }

  /** Les éléments de la vue placés dans un « si utilisateur est connecte|admin : ». */
  private recenserGardes(instructions: Instruction[], garde: Garde): void {
    for (const instruction of instructions) {
      if (instruction.type === 'Element' && garde) {
        const id = this.elements.idDe(instruction);
        if (id) this.elementsGardes.set(id, garde);
      } else if (instruction.type === 'Condition') {
        this.recenserGardes(instruction.alors, plusForte(garde, gardeDe(instruction.test)));
        this.recenserGardes(instruction.sinon, garde);
      } else if (instruction.type === 'Boucle' || instruction.type === 'Formulaire' || instruction.type === 'Bloc' || instruction.type === 'Fenetre') {
        this.recenserGardes(instruction.corps, garde);
      }
    }
  }

  /** Analyse les variables du haut du fichier et renvoie leurs symboles. */
  declarerPartages(declarations: DeclarationVariable[], micrologiciel = false): Symbole[] {
    this.portees.ouvrir();
    const symboles: Symbole[] = [];
    for (const declaration of declarations) {
      // Dans un micrologiciel, une variable du haut du fichier est une variable de la carte (src/analyse/embarque.ts).
      if (!declaration.options?.partagee && !micrologiciel) {
        this.erreur(
          `en haut du fichier, une variable est partagée entre les pages : ajoutez « avec partagee » (variable ${declaration.nom} = … avec partagee).`,
          declaration.ligne,
        );
      }
      const attendu = declaration.typeAnnote ? typeDeAnnote(declaration.typeAnnote, typesEcrits(this.resultat), this.resultat.diagnostics) : undefined;
      const ecrit = this.versLaCase(declaration.valeur, attendu, (e) => { declaration.valeur = e; });
      if (attendu && !compatibles(attendu, ecrit)) this.erreur(`dans cette déclaration partagée, « ${declaration.nom} » attend ${decrireType(attendu)}, mais reçoit ${decrireType(ecrit)}.`, declaration.ligne);
      const type = attendu ?? ecrit;
      if (declaration.fichierDonnees) {
        let fiche = type;
        while (fiche.genre === 'liste') fiche = fiche.de;
        if (fiche.genre === 'fiche') fiche.fichier = declaration.fichierDonnees;
      }
      this.resultat.types.set(declaration, type);
      this.declarer(declaration.nom, declaration.ligne, type, declaration);
      const symbole = this.portees.chercher(declaration.nom);
      if (symbole) symboles.push(symbole);
    }
    this.portees.fermer();
    return symboles;
  }

  private erreur(message: string, ligne: number): void {
    this.resultat.diagnostics.push({ gravite: 'erreur', message, ligne });
  }

  private avertissement(message: string, ligne: number): void {
    this.resultat.diagnostics.push({ gravite: 'avertissement', message, ligne });
  }

  /** `place` dit où se trouve le bloc : dans la page, ou dans une boucle de la vue. */
  private bloc(instructions: Instruction[], contexte: Contexte, place: Place): void {
    this.surs.push(new Map());
    for (let i = 0; i < instructions.length; i++) {
      // « mien.deposer(5) » : l'appel d'une méthode qui change devient « changer mien par compte__deposer(mien, 5) ».
      const deplie = this.deplierAppelQuiChange(instructions[i]!);
      if (deplie) {
        instructions.splice(i, 1, ...deplie);
        i--;
        continue;
      }
      const instruction = instructions[i]!;
      const avant = this.contexteActuel;
      this.contexteActuel = contexte;
      this.instruction(instruction, contexte, place);
      this.contexteActuel = avant;
      this.apresInstruction(instruction);
    }
    this.surs.pop();
  }

  /** Une variable qui peut être rien : « = rien », « premier de … », « (client ou rien) », une fonction qui rend « … ou rien ». */
  private peutEtreRien(nom: string): boolean {
    const symbole = this.portees.chercher(nom);
    if (!symbole) return false;
    if (this.facultatifs.has(symbole)) return true;
    return symbole.origine?.type === 'Variable' && this.resultat.facultatives.has(symbole.origine);
  }

  /** Vrai si, ici, la variable a sûrement une valeur (un « si … est different de rien » autour, une valeur reçue plus haut). */
  private estSur(nom: string): boolean {
    for (let i = this.surs.length - 1; i >= 0; i--) {
      const su = this.surs[i]!.get(nom);
      if (su !== undefined) return su;
    }
    return false;
  }

  private marquer(noms: Iterable<string>, sur: boolean): void {
    const ici = this.surs[this.surs.length - 1];
    if (ici) for (const nom of noms) ici.set(nom, sur);
  }

  /** Ce qu'une instruction apprend sur les variables qui peuvent être rien, pour les suivantes du même bloc. */
  private apresInstruction(instruction: Instruction): void {
    const i = instruction as unknown as Record<string, unknown>;
    if (instruction.type === 'Affectation') {
      if (instruction.position || instruction.cle) return;
      this.marquer([instruction.nom], !(instruction.valeur.type === 'Rien' || this.expressionPeutEtreRien(instruction.valeur)));
      return;
    }
    // « envoyer requete … dans x », « lire le fichier … dans x », « photo dans x » : x a une valeur après.
    for (const champ of ['resultat', 'variable']) if (typeof i[champ] === 'string' && instruction.type !== 'Variable') this.marquer([i[champ] as string], true);
    // « en meme temps : » : la suite attend chaque ligne ; ce qu'elles ont rempli a une valeur.
    if (instruction.type === 'EnMemeTemps') {
      for (const ligne of instruction.corps as unknown as Record<string, unknown>[]) {
        for (const champ of ['resultat', 'variable']) if (typeof ligne[champ] === 'string') this.marquer([ligne[champ] as string], true);
      }
    }
    // « si x est rien : rendre … » : après ce « si », x a une valeur.
    if (instruction.type === 'Condition' && toujoursSortant(instruction.alors) && instruction.sinon.length === 0) this.marquer(sureteDuTest(instruction.test).faux, true);
  }

  /** Une valeur qui peut être rien : « rien », une variable qui peut l'être, un appel d'une fonction qui « rend … ou rien ». */
  private expressionPeutEtreRien(expression: Expression): boolean {
    if (expression.type === 'Rien' || expression.type === 'Premier' || expression.type === 'DerniereLecture') return true;
    if (expression.type === 'OperationGeneraliste' && ['premierEnfantXml', 'attributXml'].includes(expression.operation)) return true;
    if (expression.type === 'Reference') return this.peutEtreRien(expression.nom) && !this.estSur(expression.nom);
    if (expression.type === 'Appel') return this.fonctions.get(expression.nom)?.definition.retour?.ouRien === true;
    return false;
  }

  /** « c.nom » dans du code qui s'exécute, quand c peut être rien et qu'aucun « si » ne l'a vérifié : une erreur. */
  private verifierRien(acces: AccesChamp, partout = false): void {
    if (acces.objet.type !== 'Reference' || (!partout && this.contexteActuel !== 'evenement')) return;
    const nom = acces.objet.nom;
    if (!this.peutEtreRien(nom) || this.estSur(nom)) return;
    const cle = `${acces.ligne}:${nom}`;
    if (this.rienSignales.has(cle)) return;
    this.rienSignales.add(cle);
    this.erreur(`« ${nom} » peut être rien ici : on ne lit pas « ${nom}.${acces.champ} » sans vérifier avant. Écrivez la lecture sous « si ${nom} est different de rien : », ou sortez plus haut avec « si ${nom} est rien : » puis rendre, refuser ou arreter.`, acces.ligne);
  }

  /** Ouvre une portée le temps d'analyser un bloc, à la même place que son parent. */
  private sousBloc(instructions: Instruction[], contexte: Contexte, place: Place): void {
    this.portees.ouvrir();
    this.bloc(instructions, contexte, place);
    this.portees.fermer();
  }

  private instruction(instruction: Instruction, contexte: Contexte, place: Place): void {
    const avant = this.lecturePermise;
    this.lecturePermise = contexte === 'evenement' && this.fonctionOuverte === undefined && !this.dansProgramme;
    try { this.uneInstruction(instruction, contexte, place); } finally { this.lecturePermise = avant; }
  }

  private uneInstruction(instruction: Instruction, contexte: Contexte, place: Place): void {
    // Une fonction calcule : elle n'affiche rien, n'envoie rien, ne change pas de page.
    const interdite = this.fonctionOuverte ? actionInterditeDansUneFonction(instruction) : undefined;
    // Une tâche ou une suite d'un programme (« lancer tache f(x) », « rend suite de … ») écrit dans le terminal, comme le programme.
    const tacheQuiAffiche = interdite?.startsWith('afficher') && !this.resultat.avecPages && (this.resultat.fonctionsLancees.has(this.fonctionOuverte!.info.definition.nom) || this.fonctionOuverte!.info.retourDeclare?.genre === 'suite');
    if (interdite && !tacheQuiAffiche) {
      this.erreur(`une fonction calcule une valeur : « ${interdite} » s'écrit dans un événement, pas dans une fonction.`, instruction.ligne);
      return;
    }
    switch (instruction.type) {
      case 'Essayer': {
        const execution = estEssaiPersistance(instruction) ? 'evenement' : contexte;
        if (execution !== 'evenement') {
          this.erreur('« essayer » s\'écrit dans un événement : il attrape l\'erreur d\'une requête ou d\'une action.', instruction.ligne);
          return;
        }
        this.sousBloc(instruction.corps, execution, place);
        // « raison » : le message de l'erreur, lisible seulement dans « si erreur ».
        this.portees.ouvrir();
        this.declarer('raison', instruction.ligne, TEXTE);
        // « erreur.statut » : le statut de la réponse refusée (401, 429…), ou rien sans réponse. Une variable « erreur » du programme passe avant.
        const declaree = this.portees.chercher('erreur') || instruction.siErreur.some((i) => i.type === 'Variable' && i.nom === 'erreur');
        if (!declaree && lireStatutDeLErreur(instruction.siErreur)) {
          this.portees.declarerSymbole({ nom: STATUT_DE_L_ERREUR, ligne: instruction.ligne, type: NOMBRE });
          const symbole = this.portees.chercher(STATUT_DE_L_ERREUR);
          if (symbole) this.facultatifs.add(symbole);
        }
        this.sousBloc(instruction.siErreur, execution, place);
        this.portees.fermer();
        return;
      }

      case 'Supposant':
        if (contexte !== 'evenement') this.erreur('« en supposant que ça marche » ne sert que dans un événement.', instruction.ligne);
        for (const action of instruction.corps) {
          if (action.type !== 'Affectation' && action.type !== 'ModificationListe') this.erreur('un élément ne se défait pas : placez ici changer, ajouter ou retirer.', action.ligne);
          this.instruction(action, contexte, place);
        }
        return;
      case 'TantQue':
      case 'Repeter':
      case 'Selon': {
        const mot = instruction.type === 'TantQue' ? 'tant que' : instruction.type === 'Repeter' ? 'repeter' : 'selon';
        if (contexte === 'vue') {
          this.erreur(
            mot === 'selon'
              ? '« selon » s\'écrit dans un événement ou une fonction : dans la page, utilisez « si ».'
              : `« ${mot} » s'écrit dans un événement ou une fonction : dans la page, « pour chaque » affiche une liste.`,
            instruction.ligne,
          );
        }
        if (instruction.type === 'Selon') {
          const type = this.typeDe(instruction.valeur);
          if (type.genre === 'fiche' && type.formes) {
            this.selonDeFormes(instruction, type, contexte, place);
            return;
          }
          for (const cas of instruction.cas) {
            cas.valeurs.forEach((v) => this.typeDe(v));
            this.sousBloc(cas.corps, contexte, place);
          }
          this.sousBloc(instruction.sinon, contexte, place);
          return;
        }
        if (instruction.type === 'TantQue') {
          this.comparaison(instruction.test);
          // Une condition dont aucune variable ne change dans la boucle ne devient jamais fausse.
          const lues = nomsLus(instruction.test);
          const changees = nomsChanges(instruction.corps);
          if (lues.length > 0 && !lues.some((n) => changees.has(n))) {
            this.avertissement(`cette boucle ne change jamais « ${lues[0]} » : elle risque de ne jamais s'arrêter.`, instruction.ligne);
          }
          // « tant que 1 est egal a 1 » : aucune variable dans la condition, elle vaut toujours la même chose.
          if (toutEcrit(instruction.test)) {
            this.avertissement('la condition de cette boucle compare deux valeurs écrites : elle ne change jamais, la boucle ne s’arrêterait pas (ou ne commencerait pas).', instruction.ligne);
          }
        } else {
          // « repeter 999999999999 fois » : la page se figerait.
          if (instruction.fois.type === 'Nombre' && instruction.fois.valeur > REPETITIONS_RAISONNABLES) {
            this.avertissement(`« repeter ${instruction.fois.valeur} fois » fige la page pendant la boucle : au-delà de ${REPETITIONS_RAISONNABLES.toLocaleString('fr-FR')} tours, découpez le travail ou confiez-le au serveur.`, instruction.ligne);
          }
          const type = this.typeDe(instruction.fois);
          if (estConnu(type) && type.genre !== 'nombre') {
            this.erreur(`« repeter » attend un nombre de fois ; ${decrire(instruction.fois)} est ${decrireType(type)}.`, instruction.ligne);
          }
        }
        this.boucles++;
        this.sousBloc(instruction.corps, contexte, place);
        this.boucles--;
        return;
      }

      case 'Arreter':
      case 'PasserAuSuivant': {
        const mot = instruction.type === 'Arreter' ? 'arreter' : 'passer au suivant';
        if (this.boucles === 0) this.erreur(`« ${mot} » s'écrit dans une boucle (pour chaque, tant que, repeter).`, instruction.ligne);
        return;
      }

      case 'Rendre': {
        if (this.fonctionOuverte?.info.retourDeclare?.genre === 'suite') {
          this.erreur(`une fonction qui rend une suite ne « rend » pas de valeur : elle donne chacune avec « produire », et s'arrête à sa dernière ligne.`, instruction.ligne);
          return;
        }
        const type = this.versLaCase(instruction.valeur, this.fonctionOuverte?.info.retourDeclare, (e) => {
          instruction.valeur = e;
        });
        if (!this.fonctionOuverte && this.outilOuvert) {
          // La fonction-outil d'un agent de l'appareil, dépliée dans la page : sa valeur va au modèle.
        } else if (!this.fonctionOuverte) {
          this.erreur('« rendre » ne s\'écrit que dans une fonction (fonction … avec … :).', instruction.ligne);
        } else {
          this.fonctionOuverte.rendus.push(type);
          const ecrit = this.fonctionOuverte.info.definition.retour;
          const nom = this.fonctionOuverte.info.definition.nom;
          // « rend nombre entre 0 et 100 » : un nombre écrit hors des bornes se voit dès ici.
          const rendu = nombreEcrit(instruction.valeur);
          if (ecrit?.genre === 'nombre' && ecrit.bornes && rendu !== undefined && (rendu < ecrit.bornes.min || rendu > ecrit.bornes.max)) {
            this.erreur(`la fonction « ${nom} » rend un nombre entre ${formaterBorne(ecrit.bornes.min)} et ${formaterBorne(ecrit.bornes.max)} ; ${formaterBorne(rendu)} n'y est pas.`, instruction.ligne);
          }
          // « rend nombre entier » : un nombre à virgule écrit tel quel se voit dès ici.
          if (ecrit?.genre === 'nombre' && ecrit.entier && instruction.valeur.type === 'Nombre' && !Number.isInteger(instruction.valeur.valeur)) {
            this.erreur(`la fonction « ${nom} » rend un nombre entier ; ${String(instruction.valeur.valeur).replace('.', ',')} n'en est pas un.`, instruction.ligne);
          }
          // « rend texte » sans « ou rien » : rendre rien serait une surprise pour qui l'appelle.
          if (ecrit && !ecrit.ouRien && this.expressionPeutEtreRien(instruction.valeur)) {
            this.erreur(`la fonction « ${nom} » rend ${decrireAnnote(ecrit)}, et ici elle peut rendre rien. Écrivez « rend ${decrireAnnote(ecrit)} ou rien », ou vérifiez la valeur avant de la rendre.`, instruction.ligne);
          }
        }
        return;
      }

      case 'DeclarationSymbole': {
        analyserDeclarationSymbole(this.hoteSymbolique(), instruction);
        return;
      }

      case 'Variable': {
        if (instruction.options?.partagee) {
          this.erreur('une variable partagée se déclare en haut du fichier, hors des pages.', instruction.ligne);
        }
        // « variable choses (liste de affichables) = […] » : le type écrit, vérifié comme celui d'un paramètre.
        const declare = instruction.typeAnnote ? typeDeAnnote(instruction.typeAnnote, typesEcrits(this.resultat), this.resultat.diagnostics) : undefined;
        // « calcul proches = les 5 plus proches de … parmi article » : la seule place d'une recherche par le sens dans une page.
        this.rechercheSensPermise = Boolean(instruction.calcul) && instruction.valeur.type === 'PlusProches';
        let ecrit = this.versLaCase(instruction.valeur, declare, (e) => {
          instruction.valeur = e;
        });
        if (declare?.genre === 'formule' && (ecrit.genre === 'nombre' || ecrit.genre === 'decimal')) {
          this.resultat.symbolique.typesNoeuds.set(instruction.valeur, ecrit);
          this.resultat.symbolique.expressionsFormules.add(instruction.valeur);
          ecrit = FORMULE;
        }
        this.rechercheSensPermise = false;
        if (declare && !compatibles(declare, ecrit)) this.erreur(`« ${instruction.nom} » est ${decrireType(declare)} (${decrireAnnote(instruction.typeAnnote!)}) ; la valeur donnée est ${decrireType(ecrit)}.${manquesDeFiche(declare, ecrit)}`, instruction.ligne);
        // « variable produits = [] » remplie plus bas par une requête : son type est connu dès ici,
        // pour qu'un calcul écrit avant « quand la page se charge » lise ses champs.
        const attendu = declare ?? (estConnu(ecrit) && !(ecrit.genre === 'liste' && !estConnu(ecrit.de)) ? undefined : this.typeRecuDuServeur(instruction.nom));
        let type = attendu ?? ecrit;
        if (instruction.tailleTuple !== undefined && (!estTuple(type) || type.champs.length !== instruction.tailleTuple)) {
          this.erreur(`la décomposition attend un tuple : ${estTuple(type) ? `le tuple a ${type.champs.length} éléments` : `la valeur donnée est ${decrireType(type)}`}, et ${instruction.tailleTuple} variables sont écrites.`, instruction.ligne);
          type = INCONNU;
        }
        this.resultat.types.set(instruction, type);
        // « calcul bilan = resume de ventes : … » dans une page : un calcul attendu, suivi comme une requête.
        if (instruction.calcul && this.litUnTableau(instruction.valeur)) this.calculsDeTableaux.add(instruction.nom);
        // « = rien » et « premier de … » : il peut ne pas y avoir de valeur.
        if (instruction.valeur.type === 'Rien' || instruction.valeur.type === 'Premier' ||
            type.genre === 'elementXml' && instruction.typeAnnote?.ouRien ||
            instruction.valeur.type === 'OperationGeneraliste' && ['premierEnfantXml', 'attributXml'].includes(instruction.valeur.operation)) {
          this.resultat.facultatives.add(instruction);
        }
        this.declarer(instruction.nom, instruction.ligne, type, instruction);
        if (instruction.valeur.type === 'Appel' && this.fonctions.get(instruction.valeur.nom)?.definition.retour?.ouRien) {
          const symbole = this.portees.chercher(instruction.nom);
          if (symbole) this.facultatifs.add(symbole);
        }
        return;
      }

      case 'ActionPersistance':
        this.typeDe(instruction.valeur);
        return;

      // Le multijoueur (salons.ts) : creer, rejoindre, quitter, partager, envoyer evenement.
      case 'ActionSalon':
        this.actionSalon(instruction, contexte);
        return;

      // Parler en direct avec une IA, arrêter un son, revenir en bas d'un fil (voix.ts).
      case 'ActionVoix':
        this.actionVoix(instruction, contexte);
        return;

      case 'Affectation': {
        const chargement = estChargement(instruction);
        if (!chargement && contexte === 'vue') this.horsEvenement('changer … par', instruction.ligne);
        // Sans bloc « langues », « changer langue par … » le demande, une seule fois.
        if (languesActives.size === 0 && simplifier(instruction.nom) === 'langue' && !this.portees.chercher(instruction.nom)) {
          this.variable(instruction.nom, instruction.ligne);
          return;
        }
        // « changer langue par anglais » : la langue choisie par la personne.
        if (this.valeurDeLangue(instruction.nom) === 'langue' && !instruction.champs) {
          // « changer langue par automatique » : le choix gardé s'efface, la langue de l'appareil revient.
          const choisie = instruction.valeur.type !== 'Reference' ? undefined : this.estAutomatique(instruction.valeur) ? 'automatique' : languesActives.get(simplifier(instruction.valeur.nom));
          if (choisie === undefined) {
            const mots = [...languesActives.keys()];
            this.erreur(`« changer langue par » attend une langue du bloc « langues » : ${mots.join(' ou ')}, ou automatique (sans guillemets).`, instruction.ligne);
          } else {
            this.resultat.changementsLangue.set(instruction, choisie);
          }
          return;
        }
        const symbole = this.variable(instruction.nom, instruction.ligne);
        if (symbole?.origine?.type === 'Variable' && symbole.origine.fichierDonnees) {
          this.erreur(`« ${instruction.nom} » vient d'un fichier : on peut la lire, pas la changer. Pour la modifier, copiez-la : variable mes_${instruction.nom} = ${instruction.nom}.`, instruction.ligne);
          return;
        }
        const valeurDans = (attendu?: TypeValeur) => this.versLaCase(instruction.valeur, attendu, (e) => { instruction.valeur = e; });
        if (chargement && symbole && estConnu(symbole.type) && symbole.type.genre !== 'fiche') {
          this.erreur('« charger la partie … dans » demande une variable qui contient une fiche.', instruction.ligne);
          valeurDans();
          return;
        }
        if (chargement && symbole?.origine?.type === 'Variable') DESTINATIONS_PARTIES.set(instruction, symbole.origine);
        if (symbole && this.page.parametres.includes(instruction.nom)) {
          valeurDans();
          this.erreur(`« changer » sur « ${instruction.nom} » : un paramètre vient du chemin de l'adresse, on ne le change pas. Changez de page avec rediriger vers "${this.page.nom}" avec ${instruction.nom} …`, instruction.ligne);
          return;
        }
        if (symbole && (this.page.filtres ?? []).some((f) => f.nom === instruction.nom)) {
          const type = valeurDans();
          if (instruction.champs) this.erreur(`« ${instruction.nom} » est un filtre d'adresse : il n'a pas de champs.`, instruction.ligne);
          else if (!compatibles(symbole.type, type)) this.erreur(`le filtre « ${instruction.nom} » est ${decrireType(symbole.type)} ; on ne peut pas lui donner ${decrireType(type)}.`, instruction.ligne);
          return;
        }
        if (symbole && this.estCalcul(symbole, instruction.ligne)) {
          valeurDans();
          return;
        }
        // « changer valeur de mot dans compte par … » : un dictionnaire (une valeur souple, créée par « dictionnaire vide »).
        if (instruction.cle) {
          valeurDans();
          this.typeDe(instruction.cle);
          const dictionnaire = symbole?.type;
          if (dictionnaire && estConnu(dictionnaire)) {
            this.erreur(`« changer valeur de … dans ${instruction.nom} » change un dictionnaire ; « ${instruction.nom} » est ${decrireType(dictionnaire)}. Créez-le avec : variable ${instruction.nom} = dictionnaire vide`, instruction.ligne);
          }
          return;
        }
        // « changer element i de nombres par … » : la liste reste une liste, la position est un nombre.
        if (instruction.position) {
          const position = this.typeDe(instruction.position);
          if (estConnu(position) && position.genre !== 'nombre') this.erreur(`« changer element … de ${instruction.nom} » attend une position en nombre (changer element 1 de ${instruction.nom} par …) ; ${decrire(instruction.position)} est ${decrireType(position)}.`, instruction.ligne);
          const liste = symbole?.type;
          const type = valeurDans(liste?.genre === 'liste' ? liste.de : undefined);
          if (liste && estConnu(liste) && liste.genre !== 'liste') {
            this.erreur(`« changer element … de ${instruction.nom} » change une position d'une liste ; « ${instruction.nom} » est ${decrireType(liste)}.`, instruction.ligne);
          } else if (liste?.genre === 'liste' && !compatibles(liste.de, type)) {
            this.erreur(`« ${instruction.nom} » est ${decrireListe(liste)} ; on ne peut pas y mettre ${decrireType(type)}.`, instruction.ligne);
          }
          return;
        }
        let cible = symbole?.type;
        if (symbole && instruction.champs) {
          let objet: Expression = { type: 'Reference', nom: instruction.nom, ligne: instruction.ligne };
          for (const champ of instruction.champs) objet = { type: 'AccesChamp', objet, champ, ligne: instruction.ligne };
          cible = this.typeDe(objet);
        }
        const type = valeurDans(cible);
        const nom = [instruction.nom, ...(instruction.champs ?? [])].join('.');
        if (cible && !compatibles(cible, type)) {
          this.erreur(`« ${nom} » est ${decrireType(cible)} ; on ne peut pas lui donner ${decrireType(type)}.`, instruction.ligne);
        } else if (cible?.genre === 'fiche' && type.genre === 'fiche' && !instruction.champs) {
          // « changer choisie par fiche avec jour c.jour » : le champ reçoit une date, il s'affiche comme une date.
          for (const champ of type.champs) {
            const vise = cible.champs.find((c) => c.nom === champ.nom);
            if (champ.date && vise && !vise.date) vise.date = true;
          }
        }
        return;
      }

      case 'ModificationListe':
        this.modificationListe(instruction, contexte);
        return;

      // « lire le fichier … dans contenu », « ecrire … dans le fichier … », « ajouter … au fichier … », « quitter avec le code … » :
      // un programme en ligne de commande seulement (une page n'a pas de fichiers ni de terminal).
      case 'OperationArchive': {
        if (!this.dansProgramme) {
          this.erreur('les opérations sur une archive s’écrivent dans le bloc « programme : ». Compilez avec la cible programme ou C.', instruction.ligne);
          return;
        }
        const chemin = (expression: Expression) => {
          const type = this.typeDe(expression);
          if (!compatibles(TEXTE, type)) this.erreur('le chemin d’une archive, d’un fichier ou d’un dossier doit être un texte.', instruction.ligne);
        };
        chemin(instruction.archive);
        if ('membre' in instruction) chemin(instruction.membre);
        if ('source' in instruction) {
          if (instruction.operation === 'creerFichiers') {
            if (!compatibles(listeDe(TEXTE), this.typeDe(instruction.source))) this.erreur('« avec les fichiers » attend une liste de chemins en texte.', instruction.ligne);
          } else chemin(instruction.source);
        }
        if ('variable' in instruction) {
          const type = instruction.operation === 'lister' ? ENTREES_ARCHIVE : instruction.operation === 'lireOctets' ? OCTETS : TEXTE;
          const destination = this.portees.chercher(instruction.variable);
          if (!destination) this.declarer(instruction.variable, instruction.ligne, type);
          else if (!estConnu(destination.type)) destination.type = type;
          else if (!compatibles(destination.type, type)) this.erreur(`la lecture de l’archive donne ${decrireType(type)} ; choisissez une variable de ce type.`, instruction.ligne);
        }
        return;
      }

      case 'OperationFichier':
      case 'Quitter': {
        const mot = instruction.type === 'Quitter' ? 'quitter avec le code' : { lire: 'lire le fichier', lireOctets: 'lire les octets du fichier', ecrire: 'ecrire … dans le fichier', ajouter: 'ajouter … au fichier' }[instruction.operation];
        if (!this.dansProgramme) {
          this.erreur(`« ${mot} » s'écrit dans le bloc « programme : » (humalis compile … --cible programme) : une page ou une fonction n'a ni fichiers ni terminal.`, instruction.ligne);
          return;
        }
        const nombreOuTexte = (valeur: Expression, attendu: 'texte' | 'nombre', quoi: string) => {
          const type = this.typeDe(valeur);
          if (estConnu(type) && type.genre !== attendu) this.erreur(`« ${mot} » attend ${quoi} ; ${decrire(valeur)} est ${decrireType(type)}.`, instruction.ligne);
        };
        if (instruction.type === 'Quitter') {
          nombreOuTexte(instruction.code, 'nombre', 'un code de sortie en nombre (0 quand tout s\'est bien passé)');
          return;
        }
        nombreOuTexte(instruction.chemin, 'texte', 'le chemin du fichier en texte');
        if (instruction.valeur) this.typeDe(instruction.valeur);
        if (instruction.variable !== undefined) {
          const deja = this.portees.chercher(instruction.variable);
          const contenu = instruction.operation === 'lireOctets' ? OCTETS : TEXTE;
          if (!deja) this.declarer(instruction.variable, instruction.ligne, contenu);
          else if (!estConnu(deja.type)) deja.type = contenu;
          else if (!compatibles(deja.type, contenu)) {
            if (instruction.operation === 'lireOctets') this.erreur(`« ${instruction.variable} » est ${decrireType(deja.type)} : la lecture donne des octets.`, instruction.ligne);
            else this.erreur(`« ${instruction.variable} » est ${decrireType(deja.type)} : le contenu d'un fichier est un texte.`, instruction.ligne);
          }
        }
        return;
      }

      // Les tâches et les canaux : dans un programme, ou une fonction d'un fichier sans page.
      case 'LancementTache':
      case 'FinDeTache':
      case 'OperationCanal':
        this.tacheOuCanal(instruction);
        return;

      // « attendre 2 secondes », « en meme temps : » : dans un événement ou un programme (une fonction calcule sans attendre).
      case 'Attente':
      case 'EnMemeTemps': {
        const mot = instruction.type === 'Attente' ? 'attendre' : 'en meme temps';
        if (contexte === 'vue') {
          this.horsEvenement(mot, instruction.ligne);
          return;
        }
        // Dans un fichier sans page (un programme), une fonction peut attendre : elle travaille alors comme une tâche.
        // Une fonction peut attendre : elle devient une fonction qui attend, appelée dans un événement ou lancée en tâche.
        if (this.fonctionOuverte && instruction.type !== 'Attente') {
          this.erreur(`une fonction calcule une valeur sans attendre : « ${mot} » s'écrit dans un événement ou dans le programme.`, instruction.ligne);
          return;
        }
        if (this.fonctionOuverte) this.resultat.fonctionsQuiAttendent.add(this.fonctionOuverte.info.definition.nom);
        this.cadre.attente = true;
        if (instruction.type === 'Attente') {
          const type = this.typeDe(instruction.duree);
          if (estConnu(type) && type.genre !== 'nombre') this.erreur(`« attendre » attend une durée en nombre (attendre 2 secondes) ; ${decrire(instruction.duree)} est ${decrireType(type)}.`, instruction.ligne);
          return;
        }
        this.cadre.attente = true;
        this.bloc(instruction.corps, contexte, place);
        return;
      }
      // Dans un programme : « creer le dossier », « supprimer le fichier », « lancer la commande … dans … ».
      case 'ActionSysteme': {
        const mot = { creerDossier: 'creer le dossier', supprimerFichier: 'supprimer le fichier', commande: 'lancer la commande' }[instruction.operation];
        if (!this.dansProgramme) {
          this.erreur(`« ${mot} » s'écrit dans le bloc « programme : » (humalis compile … --cible programme) : une page n'a ni fichiers ni commandes.`, instruction.ligne);
          return;
        }
        const chemin = this.typeDe(instruction.chemin);
        if (estConnu(chemin) && chemin.genre !== 'texte') this.erreur(`« ${mot} » attend ${instruction.operation === 'commande' ? 'le nom de la commande' : 'un chemin'} en texte ; ${decrire(instruction.chemin)} est ${decrireType(chemin)}.`, instruction.ligne);
        if (instruction.arguments) {
          const args = this.typeDe(instruction.arguments);
          if (estConnu(args) && args.genre !== 'liste') this.erreur(`« lancer la commande … avec » attend la liste des arguments (avec ["status", "--short"]) ; ${decrire(instruction.arguments)} est ${decrireType(args)}.`, instruction.ligne);
        }
        if (instruction.variable !== undefined) {
          const resultat: TypeValeur = { genre: 'fiche', champs: [{ nom: 'sortie', type: TEXTE }, { nom: 'erreur', type: TEXTE }, { nom: 'code', type: NOMBRE }] };
          const deja = this.portees.chercher(instruction.variable);
          if (!deja) this.declarer(instruction.variable, instruction.ligne, resultat);
          else if (estConnu(deja.type) && !compatibles(deja.type, resultat)) this.erreur(`« ${instruction.variable} » est ${decrireType(deja.type)} : le résultat d'une commande est une fiche (sortie, erreur, code).`, instruction.ligne);
        }
        return;
      }

      // Le réseau d'un programme : « ecouter en tcp … », « se connecter en tcp … », « envoyer … a connexion »… (parser/reseau.ts).
      case 'ActionReseau':
        this.reseau(instruction, contexte, place);
        return;
      // L'embarqué : « ecrire [0xF4] sur capteurs a 0x76 », « lire 6 octets de … dans brut », « meteo.preparer() ».
      case 'ActionBus':
        if (contexte === 'vue') return this.horsEvenement(instruction.operation === 'lireLigne' ? 'lire une ligne' : instruction.operation, instruction.ligne);
        verifierActionBus(instruction, {
          typeDe: (e) => this.typeDe(e),
          recevoir: (nom, type) => {
            if (this.declarerOuChanger(nom, type, instruction.ligne)) this.resultat.declarationsDeTaches.add(instruction);
          },
          erreur: this.erreur.bind(this),
        });
        return;
      case 'AppelPilote':
        this.typeDe(instruction);
        return;
      // « se connecter au wifi … », « publier … sur … », « mettre a jour depuis … », « dormir … ».
      case 'ActionCarte':
        if (contexte === 'vue') return this.horsEvenement(instruction.operation, instruction.ligne);
        verifierActionCarte(instruction, { typeDe: (e) => this.typeDe(e), erreur: this.erreur.bind(this) });
        return;
      // « publier odometrie sur "/odom" », « passer en etat "…" », « arreter les moteurs », « rendre "…" ».
      case 'ActionRos':
        if (contexte === 'vue') return this.horsEvenement(instruction.operation, instruction.ligne);
        verifierActionRos(instruction, { typeDe: (e) => this.typeDe(e), erreur: this.erreur.bind(this) });
        return;
      // L'embarqué : « allumer led », « regler ventilateur a 60 % ».
      case 'ActionBroche':
        if (contexte === 'vue') return this.horsEvenement(instruction.operation, instruction.ligne);
        verifierActionBroche(instruction, instruction.valeur ? this.typeDe(instruction.valeur) : undefined, this.erreur.bind(this));
        return;

      // « refuser "…" » : une erreur, que « essayer … si erreur » rattrape ; sans « essayer », elle arrête l'action en cours.
      case 'Refus': {
        if (contexte === 'vue') {
          this.horsEvenement('refuser', instruction.ligne, ' Dans une fonction ou un programme, il arrête le calcul avec ce message.');
          return;
        }
        const type = this.typeDe(instruction.message);
        if (estConnu(type) && type.genre !== 'texte' && type.genre !== 'nombre') this.erreur(`« refuser » attend un message en texte (refuser "Solde insuffisant") ; ${decrire(instruction.message)} est ${decrireType(type)}.`, instruction.ligne);
        return;
      }

      case 'Rechargement':
        if (contexte === 'evenement') this.cadre.attente = true;
        if (contexte === 'vue') this.horsEvenement('recharger', instruction.ligne);
        this.usagesEtat.push({ nom: instruction.variable, ligne: instruction.ligne, mot: 'recharger' });
        return;

      case 'RelecturePage':
        if (contexte === 'vue') this.horsEvenement('relire la page', instruction.ligne);
        if (this.cadre.evenement === 'chargement' && this.cadre.minuteries === 0) this.erreur('« relire la page » ne s’écrit pas dans « quand la page se charge » : elle se relirait sans fin. Mettez-la dans un clic ou une minuterie.', instruction.ligne);
        return;

      case 'Suppression':
      case 'Modification': {
        const verbe = instruction.type === 'Suppression' ? 'supprimer' : 'modifier';
        if (contexte === 'evenement') this.cadre.attente = true;
        if (contexte === 'vue') this.horsEvenement(verbe, instruction.ligne);
        this.operationServeur(instruction);
        return;
      }

      case 'EnvoiFichier':
        if (contexte === 'vue') this.horsEvenement('envoyer fichier', instruction.ligne, " Un fichier se choisit par une action de la personne : placez-le dans un événement (quand … clique sur …).");
        this.envoiFichier(instruction);
        return;

      case 'Requete':
        if (contexte === 'evenement') this.cadre.attente = true;
        if (contexte === 'vue') {
          this.horsEvenement(
            'envoyer requete',
            instruction.ligne,
            " Pour charger des données à l'ouverture de la page, placez-la dans : quand la page se charge :",
          );
        }
        this.requete(instruction);
        if (instruction.corps) {
          // Chaque fiche reçue : le bloc est joué à part, « arreter » et « passer au suivant » n'y visent pas la boucle d'autour.
          const boucles = this.boucles;
          this.boucles = 0;
          this.portees.ouvrir();
          this.declarer(instruction.variable!, instruction.ligne, this.resultat.typesRecus.get(instruction) ?? INCONNU);
          this.bloc(instruction.corps, contexte, place);
          this.portees.fermer();
          this.boucles = boucles;
        }
        if (instruction.suite) {
          // La suite s'exécute à l'arrivée de la réponse : le résultat a une valeur.
          this.surs.push(new Map(instruction.resultat ? [[instruction.resultat, true]] : []));
          this.sousBloc(instruction.suite, contexte, place);
          this.surs.pop();
        }
        return;

      case 'Element':
        if (instruction.place) this.jeux.placeElement(instruction as Element & { place: NonNullable<Element['place']> });
        this.element(instruction, contexte);
        if (!['image', 'audio', 'video'].includes(instruction.element)) this.valeursDeLaDescription(instruction.styles, instruction.ligne);
        return;

      case 'Graphique':
        this.graphique(instruction, contexte);
        return;

      // « tableau bilan par 50 » : les lignes d'un tableau de données (tableaux.ts).
      case 'TableauDonnees':
        analyserTableauMontre(this.hoteTableaux(), instruction, contexte === 'evenement');
        return;

      // La simulation dans une page : un élément de page, et une action d'événement.
      case 'SimulationPage':
        if (contexte !== 'vue') this.erreur(`« simulation "${instruction.monde}" » est un élément de page : écrivez-le dans le corps de la page, pas dans un événement ni une fonction.`, instruction.ligne);
        return;
      case 'RecommencerSimulation':
        if (contexte === 'vue') this.horsEvenement('recommencer la simulation', instruction.ligne);
        return;

      // Les jeux (jeux.ts).
      case 'Scene':
        this.jeux.scene(instruction, { contexte, dansFonction: this.fonctionOuverte !== undefined, dansUneBoucle: this.bouclesDeVue.length > 0, corps: () => this.sousBloc(instruction.corps, 'vue', place) });
        return;
      case 'ParDessusScene':
        this.jeux.parDessus(instruction, { corps: () => this.sousBloc(instruction.corps, 'vue', place) });
        return;
      case 'VueDessus':
        this.jeux.vueDessus(instruction);
        return;
      case 'MesuresScene':
        this.jeux.mesuresScene(instruction);
        return;
      case 'RenduRealiste':
      case 'Etalonnage':
        this.jeux.ligneRealiste(instruction);
        return;
      case 'LumiereIndirecte':
        this.jeux.ligneIndirecte(instruction.ligne);
        return;
      case 'Vent':
        this.jeux.ligneVent(instruction.ligne);
        return;
      case 'FormeScene':
        this.jeux.forme(instruction);
        if (instruction.corps) this.sousBloc(instruction.corps, 'vue', place);
        return;
      case 'SonJeu':
        this.jeux.son(instruction, { contexte, dansFonction: this.fonctionOuverte !== undefined });
        return;
      case 'Sequence':
        this.jeux.sequence(instruction, { contexte, dansFonction: this.fonctionOuverte !== undefined, dansUneBoucle: this.bouclesDeVue.length > 0 });
        return;
      case 'JouerSequence':
        this.jeux.jouerSequence(instruction, { contexte, dansFonction: this.fonctionOuverte !== undefined });
        return;
      case 'Materiau':
        this.jeux.materiau(instruction, { contexte, dansFonction: this.fonctionOuverte !== undefined });
        return;
      case 'TournerCamera':
        this.jeux.tourner(instruction, { contexte, dansFonction: this.fonctionOuverte !== undefined });
        return;
      case 'PhysiqueJeu':
        this.jeux.physique(instruction, { contexte, dansFonction: this.fonctionOuverte !== undefined });
        return;
      case 'MouvementJeu': {
        // « deplacer heros … », « rebondir balle sur … » : des lignes ordinaires (une variable, des « changer »).
        const lignes = this.jeux.mouvement(instruction, { contexte, dansFonction: this.fonctionOuverte !== undefined });
        if (lignes) {
          MOUVEMENTS.set(instruction, lignes);
          this.sousBloc(lignes, contexte, place);
        }
        return;
      }

      case 'Formulaire':
        this.formulaire(instruction, contexte, place);
        return;

      case 'Bloc':
        // Deux blocs « sur site » et « sur application » n'existent jamais ensemble, comme « si » et « sinon ».
        if (instruction.plateforme) this.branches.push(this.elements.elementsDe(instruction.corps));
        this.blocMiseEnPage(instruction, contexte, place);
        if (instruction.genre === 'menu') this.verifierSousMenus(instruction);
        this.valeursDeLaDescription(instruction.styles, instruction.ligne);
        if (instruction.plateforme) this.branches.pop();
        return;

      case 'CodeDocumentation':
        if (contexte === 'evenement') this.erreur('un bloc de code se place dans une page.', instruction.ligne);
        return;

      case 'TableauDocumentation':
        if (!instruction.legende) this.erreur('un tableau attend une légende entre guillemets : tableau "Commandes" :', instruction.ligne);
        if (instruction.colonnes.length === 0) this.erreur('un tableau attend une ligne « colonnes ».', instruction.ligne);
        for (const rangee of instruction.rangees) {
          if (instruction.colonnes.length > 0 && rangee.length !== instruction.colonnes.length) this.erreur(`la rangée a ${rangee.length} cellules, mais le tableau a ${instruction.colonnes.length} colonnes.`, rangee[0]?.ligne ?? instruction.ligne);
        }
        if (instruction.legende) this.typeDe(instruction.legende);
        instruction.colonnes.forEach((cellule) => this.typeDe(cellule));
        instruction.rangees.flat().forEach((cellule) => this.typeDe(cellule));
        return;

      case 'Action':
        this.action(instruction, contexte);
        if (instruction.message) {
          verifierMessage(this.hote(), instruction, contexte === 'vue', this.cadre.minuteries > 0);
          if (instruction.message.action && contexte === 'evenement') {
            this.cadre.actionsMessage++;
            this.sousBloc(instruction.message.action.corps, 'evenement', place);
            this.cadre.actionsMessage--;
          }
        }
        return;

      case 'Condition': {
        this.comparaison(instruction.test);
        const avant = this.garde;
        this.garde = plusForte(avant, gardeDe(instruction.test));
        // Ce que regarde ce « si » : dans ses deux branches, une variable « = rien » est déjà prise en compte.
        this.testees.push(JSON.stringify(instruction.test));
        const surete = sureteDuTest(instruction.test);
        this.branches.push(this.elements.elementsDe(instruction.alors));
        this.surs.push(new Map(surete.vrai.map((n) => [n, true])));
        // « si l'utilisateur touche "terrain" : » : sa branche lit « point » (jeux.ts).
        const touchee = sceneDuTest(instruction.test) !== undefined;
        if (touchee) {
          this.portees.ouvrir();
          this.portees.declarerSymbole({ nom: 'point', ligne: instruction.ligne, type: TYPE_POINT });
        }
        this.sousBloc(instruction.alors, contexte, place);
        if (touchee) this.portees.fermer();
        this.surs.pop();
        this.branches.pop();
        this.garde = avant;
        this.branches.push(this.elements.elementsDe(instruction.sinon));
        this.surs.push(new Map(surete.faux.map((n) => [n, true])));
        this.sousBloc(instruction.sinon, contexte, place);
        this.surs.pop();
        this.branches.pop();
        this.testees.pop();
        return;
      }

      case 'TelechargementBon':
        if (contexte === 'evenement') this.cadre.attente = true;
        if (contexte === 'vue') this.horsEvenement('telecharger bon', instruction.ligne, " Un téléchargement part d'une action de la personne : placez-le dans un événement (quand … clique sur …).");
        this.telechargementBon(instruction);
        return;

      case 'TelechargementSource':
        if (contexte === 'vue') this.horsEvenement('telecharger', instruction.ligne, " Un téléchargement part d'une action de la personne : placez-le dans un événement (quand … clique sur …).");
        if (contexte === 'evenement') this.cadre.attente = true;
        this.telechargementSource(instruction);
        return;

      case 'TelechargementCsv': {
        if (contexte === 'vue') this.horsEvenement('telecharger … en csv', instruction.ligne, " Un téléchargement part d'une action de la personne : placez-le dans un événement (quand … clique sur …).");
        if (contexte === 'evenement') this.cadre.attente = true;
        const type = this.typeDe(instruction.liste);
        if (estConnu(type) && type.genre !== 'liste') this.erreur(`« telecharger … en csv » attend une liste, et ${decrire(instruction.liste)} est ${decrireType(type)}.`, instruction.ligne);
        return;
      }

      case 'Invitation':
      case 'DemandeLienMotDePasse':
      case 'ChoixMotDePasse': {
        const nom = { Invitation: 'inviter', DemandeLienMotDePasse: 'demander un lien de mot de passe', ChoixMotDePasse: 'choisir le mot de passe' }[instruction.type];
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement(nom, instruction.ligne);
        this.demandeUnServeur(nom, instruction.ligne);
        this.typeDe(instruction.type === 'ChoixMotDePasse' ? instruction.nouveau : instruction.email);
        if (instruction.type === 'Invitation' && instruction.groupe) this.typeDe(instruction.groupe.valeur);
        if (instruction.type === 'Invitation' && instruction.champs) this.champsDeCompte(instruction.champs, instruction.ligne);
        const { invitations, oublie } = this.liens.comptes;
        const manque =
          instruction.type === 'Invitation' ? (invitations ? null : 'invitations vers "…"') : instruction.type === 'DemandeLienMotDePasse' ? (oublie ? null : 'mot de passe oublie vers "…"') : invitations || oublie ? null : 'invitations vers "…" ou mot de passe oublie vers "…"';
        if (manque !== null && this.liens.serveur !== undefined) this.erreur(`« ${nom} » demande la ligne « ${manque} » dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        return;
      }

      case 'TelechargementDocument': {
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement('telecharger document', instruction.ligne);
        this.demandeUnServeur('telecharger document', instruction.ligne);
        this.ficheAttendue(instruction.objet, 'telecharger document', this.liens.documentsDonnees?.get(instruction.nom), instruction.ligne);
        const trouve = this.liens.documents?.get(instruction.nom);
        if (trouve !== undefined) this.resultat.adressesRequetes.set(instruction, `${trouve}/documents/${simplifier(instruction.nom).replace(/_/g, '-')}`);
        else if (this.liens.serveur !== undefined) this.erreur(`aucun document « ${instruction.nom} » n'est écrit dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        return;
      }

      case 'Paiement': {
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement('payer', instruction.ligne);
        this.demandeUnServeur('payer', instruction.ligne);
        const type = this.typeDe(instruction.objet);
        const donnee = estConnu(type) && type.genre === 'donnee' ? type.nom : undefined;
        const route = donnee === undefined ? undefined : this.liens.payees?.get(donnee);
        if (route === undefined) {
          if (this.liens.serveur !== undefined) this.erreur(`« payer » attend une fiche d'une donnée payable, lue sur sa route. Écrivez dans sa route : quand ${donnee ?? 'commande'} est payee :`, instruction.ligne);
          return;
        }
        const champ = this.liens.donnees.get(donnee!)?.champs.find((c) => simplifier(c.nom) === simplifier(instruction.champ));
        if (champ?.type.genre !== 'nombre') this.erreur(`« payer ${instruction.champ} » : ce doit être un champ nombre de « ${donnee} ».`, instruction.ligne);
        this.resultat.adressesRequetes.set(instruction, `${route}/payer/${simplifier(champ?.nom ?? instruction.champ).replace(/_/g, '-')}`);
        return;
      }

      case 'ClassementIa': {
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement('classer', instruction.ligne);
        this.demandeUnServeur('classer', instruction.ligne);
        this.typeDe(instruction.valeur);
        const refus = refusEtiquettes(instruction.etiquettes);
        if (refus) this.erreur(refus, instruction.ligne);
        const ias = this.liens.ia;
        if (this.liens.serveur !== undefined && (!ias || !ias.noms.includes(''))) this.erreur(`« classer » demande la ligne « ia » dans le serveur "${ias?.serveur ?? this.liens.serveur}".`, instruction.ligne);
        else if (ias && !ias.droit) this.erreur(`« classer » depuis une page demande un droit dans le serveur "${ias.serveur}" : connecte peut demander a ia.`, instruction.ligne);
        this.typeDe({ type: 'Reference', nom: instruction.variable, ligne: instruction.ligne });
        return;
      }

      case 'DemandeIa': {
        if (contexte === 'vue') this.horsEvenement('demander a ia', instruction.ligne);
        const iaApp = instruction.ia !== undefined ? this.liens.iasAppareil?.get(instruction.ia) : undefined;
        if (iaApp) {
          if (iaApp.repliServeur) this.litLaSession = true;
          this.typeDe(instruction.question);
          if (instruction.image) {
            this.typeDe(instruction.image);
            this.erreur(`« demander a ia "${iaApp.nom}" … avec l'image » : les images ne sont pas encore prises en charge sur l’appareil. Utilisez une IA du serveur.`, instruction.ligne);
          }
          if (instruction.comme !== undefined) {
            if (iaApp.moteur === 'onnx') {
              this.erreur(`« demander a ia "${iaApp.nom}" … comme ${instruction.comme} » : un modèle ONNX ne prend pas en charge la réponse guidée par schéma. Utilisez un modèle .gguf, le modèle du système ou une IA du serveur.`, instruction.ligne);
            } else {
              const donneesServeur = this.liens.ia?.donnees ?? [];
              const types = this.liens.typesIa ?? [];
              const forme = formeIa(instruction.comme, donneesServeur, types);
              if (!forme) {
                const nomsTypes = types.map((t) => t.nom);
                if (this.liens.ia) {
                  const donnees = donneesServeur.filter((d) => !d.comptes && !d.reponseSeule).map((d) => d.nom);
                  this.erreur(`« comme ${instruction.comme} » : « ${instruction.comme} » n’est ni une donnée du serveur "${this.liens.ia.serveur}" ni un type du programme. Données : ${donnees.join(', ') || 'aucune'}.${proposerNom(instruction.comme, [...donnees, ...nomsTypes])}`, instruction.ligne);
                } else {
                  this.erreur(`« comme ${instruction.comme} » : le type « ${instruction.comme} » n’existe pas dans le programme. Types : ${nomsTypes.join(', ') || 'aucun'}.${proposerNom(instruction.comme, nomsTypes)}`, instruction.ligne);
                }
              } else if ('erreur' in forme) this.erreur(forme.erreur, instruction.ligne);
            }
          }
          this.typeDe({ type: 'Reference', nom: instruction.variable, ligne: instruction.ligne });
          return;
        }
        if (this.liens.serveur === undefined && this.liens.iasAppareil && this.liens.iasAppareil.size > 0 && instruction.ia !== undefined) {
          this.typeDe(instruction.question);
          if (instruction.image) this.typeDe(instruction.image);
          const nomsApp = [...this.liens.iasAppareil.keys()];
          this.erreur(`l’IA sur l’appareil « ${instruction.ia} » n’existe pas. IA déclarées : ${nomsApp.map((n) => `ia "${n}"`).join(', ')}.${proposerNom(instruction.ia, nomsApp)}`, instruction.ligne);
          this.typeDe({ type: 'Reference', nom: instruction.variable, ligne: instruction.ligne });
          return;
        }
        this.litLaSession = true;
        this.demandeUnServeur('demander a ia', instruction.ligne);
        this.typeDe(instruction.question);
        if (instruction.image) this.typeDe(instruction.image);
        const ias = this.liens.ia;
        if (ias && !ias.droit) this.erreur(`« demander a ia » depuis une page demande un droit dans le serveur "${ias.serveur}" : connecte peut demander a ia.`, instruction.ligne);
        if (instruction.comme !== undefined && ias) {
          const forme = formeIa(instruction.comme, ias.donnees ?? [], this.liens.typesIa ?? []);
          if (!forme) {
            const donnees = (ias.donnees ?? []).filter((d) => !d.comptes && !d.reponseSeule).map((d) => d.nom);
            this.erreur(`« comme ${instruction.comme} » : « ${instruction.comme} » n’est ni une donnée du serveur "${ias.serveur}" ni un type du programme. Données : ${donnees.join(', ') || 'aucune'}.${proposerNom(instruction.comme, [...donnees, ...(this.liens.typesIa ?? []).map((t) => t.nom)])}`, instruction.ligne);
          } else if ('erreur' in forme) this.erreur(forme.erreur, instruction.ligne);
        }
        if (!ias && this.liens.serveur !== undefined) this.erreur(`« demander a ia » demande la ligne « ia » dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        else if (ias && instruction.ia === undefined && !ias.noms.includes('')) {
          this.erreur(`« demander a ia » sans nom demande la ligne « ia » dans le serveur "${ias.serveur}" ; ou nommez une de ses IA : demander a ia "${ias.noms[0]}" "…" dans reponse.`, instruction.ligne);
        } else if (ias && instruction.ia !== undefined && !ias.noms.includes(instruction.ia)) {
          const nommees = ias.noms.filter((n) => n !== '');
          this.erreur(`l’IA « ${instruction.ia} » n’existe pas dans le serveur "${ias.serveur}". IA du serveur : ${ias.noms.map((n) => (n ? `ia "${n}"` : 'ia')).join(', ')}.${proposerNom(instruction.ia, nommees)}`, instruction.ligne);
        }
        this.typeDe({ type: 'Reference', nom: instruction.variable, ligne: instruction.ligne });
        return;
      }

      case 'ParlerAgent': {
        const agentAppareil = this.liens.agentsAppareil?.get(instruction.agent);
        if (!agentAppareil || (agentAppareil.ia !== undefined && this.liens.iasAppareil?.get(agentAppareil.ia)?.repliServeur)) this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement('parler a agent', instruction.ligne);
        // Vers un agent de l'appareil : aucune route ; ses outils, dépliés ici, sont des blocs de l'événement.
        if (agentAppareil) {
          this.typeDe(instruction.message);
          for (const outil of instruction.outils ?? []) {
            const avant = this.outilOuvert;
            this.outilOuvert = { nom: outil.fonction };
            this.sousBloc(outil.corps, contexte, place);
            this.outilOuvert = avant;
          }
          this.typeDe({ type: 'Reference', nom: instruction.variable, ligne: instruction.ligne });
          return;
        }
        // Un nom mal écrit, quand le programme a des agents de l'appareil : on propose le bon, sans parler de serveur.
        if (this.liens.agentsAppareil?.size && !this.liens.agents?.noms.includes(instruction.agent)) {
          const noms = [...this.liens.agentsAppareil.keys(), ...(this.liens.agents?.noms ?? [])];
          this.erreur(`« parler a agent "${instruction.agent}" » : cet agent n’existe pas. Agents du programme : ${noms.join(', ')}.${proposerNom(instruction.agent, noms)}`, instruction.ligne);
          this.typeDe(instruction.message);
          this.typeDe({ type: 'Reference', nom: instruction.variable, ligne: instruction.ligne });
          return;
        }
        this.demandeUnServeur('parler a agent', instruction.ligne);
        this.typeDe(instruction.message);
        const agents = this.liens.agents;
        if (!agents && this.liens.serveur !== undefined) {
          this.erreur(`« parler a agent "${instruction.agent}" » demande un agent déclaré dans le serveur "${this.liens.serveur}" (agent "${instruction.agent}" :).`, instruction.ligne);
        } else if (agents && !agents.noms.includes(instruction.agent)) {
          this.erreur(`« parler a agent "${instruction.agent}" » : cet agent n’existe pas dans le serveur "${agents.serveur}". Agents : ${agents.noms.join(', ')}.${proposerNom(instruction.agent, agents.noms)}`, instruction.ligne);
        } else if (agents) {
          const route = agents.routes.get(instruction.agent);
          if (!route) {
            this.erreur(`« parler a agent "${instruction.agent}" » : aucune route du serveur "${agents.serveur}" n’ouvre cet agent. Ajoutez une route : route "aide" : puis connecte peut parler a agent "${instruction.agent}".`, instruction.ligne);
          } else {
            this.resultat.adressesRequetes.set(instruction, route);
          }
        }
        this.typeDe({ type: 'Reference', nom: instruction.variable, ligne: instruction.ligne });
        return;
      }

      case 'ActivationNotifications': {
        this.litLaSession = true;
        this.resultat.activeNotifications = true;
        if (contexte === 'vue') this.horsEvenement('activer notifications', instruction.ligne);
        this.demandeUnServeur('activer notifications', instruction.ligne);
        return;
      }

      case 'NombreSurIcone': {
        // Le nombre suit une lecture du serveur ou une minuterie : aucun geste n'est demandé.
        if (contexte === 'vue') this.horsEvenement('afficher … sur l’icone', instruction.ligne);
        const type = this.typeDe(instruction.valeur);
        if (estConnu(type) && (type.genre !== 'nombre' || type.unite)) {
          this.erreur(`« afficher … sur l’icone » attend un nombre ; ici, c’est ${decrireType(type)}. Zéro efface le nombre : afficher 0 sur l’icone.`, instruction.ligne);
        }
        return;
      }

      case 'PrisePhoto':
      case 'FichierColle':
      case 'EnregistrementMedia':
      case 'ScanDocument':
      case 'RecadragePhoto':
      case 'Localisation':
      case 'ScanCode':
      case 'VerificationIdentite':
      case 'Vibration':
        this.fonctionAppareil(instruction, contexte, place);
        return;

      case 'EnregistrerImage': {
        if (contexte === 'vue') this.horsEvenement('enregistrer', instruction.ligne);
        const typeImg = this.typeDe(instruction.image);
        const typeChemin = this.typeDe(instruction.chemin);
        analyserEnregistrerImage(instruction, typeImg, typeChemin, this.erreur.bind(this));
        return;
      }

      case 'EtalonnerCamera': {
        if (contexte === 'vue') this.horsEvenement('etalonner la camera', instruction.ligne);
        const typeImages = this.typeDe(instruction.images);
        const typeColonnes = this.typeDe(instruction.colonnes);
        const typeLignes = this.typeDe(instruction.lignes);
        const typeTaille = this.typeDe(instruction.tailleCase);
        analyserEtalonnerCamera(instruction, typeImages, typeColonnes, typeLignes, typeTaille, this.erreur.bind(this));
        const deja = this.portees.chercher(instruction.variable);
        if (!deja) this.declarer(instruction.variable, instruction.ligne, ETALONNAGE_VISION);
        else if (!estConnu(deja.type)) deja.type = ETALONNAGE_VISION;
        else if (!compatibles(deja.type, ETALONNAGE_VISION)) {
          this.erreur(`« ${instruction.variable} » est ${decrireType(deja.type)} : l’étalonnage donne une fiche de paramètres de caméra.`, instruction.ligne);
        }
        return;
      }

      case 'GesteReunion':
        if (contexte === 'vue') this.horsEvenement('geste de réunion', instruction.ligne);
        else if (instruction.puis) this.sousBloc(instruction.puis, contexte, place);
        if (instruction.valeur) this.typeDe(instruction.valeur);
        return;

      // « commencer activite "livraison" », « terminer activite … » : le nom est vérifié avec les formes.
      case 'CommencerActivite':
      case 'TerminerActivite':
        if (contexte === 'vue') this.horsEvenement(actionInterditeDansUneFonction(instruction)!, instruction.ligne);
        return;

      // « transcrire note dans texte_dit » : un son (fichier) en texte, sur l'appareil.
      case 'Transcription': {
        if (contexte === 'vue') this.horsEvenement('transcrire', instruction.ligne);
        const type = this.typeDe(instruction.audio);
        if (estConnu(type) && !compatibles(type, typeFichierChoisi(false))) {
          const nom = instruction.audio.type === 'Reference' ? instruction.audio.nom : instruction.audio.type === 'Nombre' ? String(instruction.audio.valeur) : 'cette valeur';
          this.erreur(`« ${nom} » ne contient pas un fichier : transcrire attend le son d’un enregistrement (enregistrer audio dans note) ou d’un fichier choisi.`, instruction.ligne);
        }
        this.variableDeTexte(instruction.variable, instruction.ligne, 'le texte transcrit');
        return;
      }

      // « lire a voix haute texte_dit » : les voix du système.
      case 'LectureVoix':
        if (contexte === 'vue') this.horsEvenement('lire a voix haute', instruction.ligne);
        this.typeDe(instruction.texte);
        return;

      // « dire "…" » : la réponse d'une commande vocale, avec les variables qu'elle lit.
      case 'Dire':
        if (contexte === 'vue') this.horsEvenement('dire', instruction.ligne);
        this.typeDe(instruction.texte);
        return;

      case 'FaireAction': {
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement('faire', instruction.ligne);
        this.demandeUnServeur('faire', instruction.ligne);
        this.ficheAttendue(instruction.objet, 'faire', this.liens.actionsDonnees?.get(instruction.nom), instruction.ligne);
        {
          const attendus = this.liens.actionsParametres?.get(instruction.nom);
          const donnes = instruction.avec ?? [];
          for (const v of donnes) this.typeDe(v.valeur);
          if (attendus) {
            for (const v of donnes) if (!attendus.includes(v.champ)) this.erreur(`l'action « ${instruction.nom} » n'attend pas « ${v.champ} ». Elle attend : ${attendus.join(', ') || 'rien'}.`, instruction.ligne);
            const manquants = attendus.filter((a) => !donnes.some((v) => v.champ === a));
            if (manquants.length) this.erreur(`il manque ${manquants.map((m) => `« ${m} »`).join(', ')} pour l'action « ${instruction.nom} ».`, instruction.ligne);
          }
        }
        const trouvee = this.liens.actions?.get(instruction.nom);
        if (trouvee !== undefined) this.resultat.adressesRequetes.set(instruction, `${trouvee}/faire/${simplifier(instruction.nom).replace(/_/g, '-')}`);
        else if (this.liens.serveur !== undefined) this.erreur(`aucune action « ${instruction.nom} » n'est écrite dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        return;
      }

      case 'ChangementCompte': {
        this.litLaSession = true;
        this.resultat.changeDeCompte = true;
        if (contexte === 'vue') this.horsEvenement('changer compte', instruction.ligne);
        this.demandeUnServeur('changer compte', instruction.ligne);
        this.typeDe(instruction.cible);
        this.champsDeCompte(instruction.champs, instruction.ligne);
        return;
      }

      case 'ChangementRole': {
        this.litLaSession = true;
        this.resultat.changeDeRole = true;
        if (contexte === 'vue') this.horsEvenement('changer role', instruction.ligne);
        this.demandeUnServeur('changer role', instruction.ligne);
        this.typeDe(instruction.cible);
        this.typeDe(instruction.role);
        return;
      }

      case 'ChangementMotDePasse': {
        const nom = 'changer le mot de passe';
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement(nom, instruction.ligne);
        this.demandeUnServeur(nom, instruction.ligne);
        for (const valeur of [instruction.actuel, instruction.nouveau]) this.typeDe(valeur);
        return;
      }

      // « compter la reussite de l'experience "…" » : l'expérience est vérifiée par analyserExperiences (experiences.ts).
      case 'CompterReussite':
        if (contexte === 'vue') this.horsEvenement('compter la reussite', instruction.ligne);
        return;

      case 'CreationCompte':
      case 'ConfirmationAdresse': {
        const nom = instruction.type === 'CreationCompte' ? 'creer mon compte' : 'confirmer mon adresse';
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement(nom, instruction.ligne);
        this.demandeUnServeur(nom, instruction.ligne);
        if (instruction.type === 'CreationCompte') {
          this.typeDe(instruction.email);
          this.typeDe(instruction.motDePasse);
          if (instruction.champs) this.champsDeCompte(instruction.champs, instruction.ligne);
        }
        if (this.liens.serveur !== undefined && !this.liens.comptes.inscription) {
          this.erreur(`« ${nom} » demande la ligne « inscription libre comme … vers "…" » dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        }
        return;
      }

      case 'SuppressionCompte': {
        const nom = 'supprimer mon compte';
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement(nom, instruction.ligne);
        this.demandeUnServeur(nom, instruction.ligne);
        if (instruction.motDePasse) this.typeDe(instruction.motDePasse);
        if (this.liens.serveur !== undefined && !this.liens.suppressionCompte) {
          this.erreur('« supprimer mon compte » demande une route du serveur avec : connecte peut supprimer son compte', instruction.ligne);
        }
        return;
      }

      case 'Connexion':
      case 'ConnexionGoogle':
      case 'ConnexionApple':
      case 'Deconnexion': {
        const nom = instruction.type === 'Deconnexion' ? 'se deconnecter' : instruction.type === 'ConnexionGoogle' ? 'se connecter avec google' : instruction.type === 'ConnexionApple' ? 'se connecter avec apple' : 'se connecter';
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement(nom, instruction.ligne);
        // Par les routes d'une API (« par "…" de la source "…" »), c'est sa source qui doit donner la session : dit plus bas.
        if (!((instruction.type === 'ConnexionGoogle' || instruction.type === 'ConnexionApple') && instruction.externe)) this.demandeUnServeur(nom, instruction.ligne);
        if (instruction.type === 'Connexion') this.connexion(instruction);
        if ((instruction.type === 'ConnexionGoogle' || instruction.type === 'ConnexionApple') && instruction.externe) {
          // Les routes d'une API existante : sa source donne la session que la connexion ouvre.
          const { source, code } = instruction.externe;
          const info = this.liens.sources.get(source);
          if (!info) this.erreur(`aucune source « ${source} ». Sources : ${[...this.liens.sources.keys()].join(', ') || 'aucune'}.${proposerNom(source, this.liens.sources.keys())}`, instruction.ligne);
          else if (!info.source.session) this.erreur(`« ${nom} par … » ouvre la session de la source, et la source « ${source} » ne donne pas de session : ajoutez « session astratra » à la source.`, instruction.ligne);
          if (code) {
            const type = this.typeDe(code);
            if (estConnu(type) && type.genre !== 'texte') this.erreur(`le code d'invitation est ${decrireType(type)} : donnez un texte, par exemple avec code champ "Code d'invitation".`, instruction.ligne);
          }
          return;
        }
        if (instruction.type === 'ConnexionGoogle' && this.liens.serveur !== undefined && !this.liens.connexionGoogle) {
          this.erreur(`« se connecter avec google » demande la ligne « connexion google » dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        }
        if (instruction.type === 'ConnexionApple' && this.liens.serveur !== undefined && !this.liens.connexionApple) {
          this.erreur(`« se connecter avec apple » demande la ligne « connexion apple » dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        }
        return;
      }

      // Les clés d'accès et la double authentification : le serveur doit les ouvrir.
      case 'SignatureDefi': {
        const nom = "signer … avec cle d'acces";
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement(nom, instruction.ligne);
        if (contexte === 'evenement') this.cadre.attente = true;
        this.demandeUnServeur(nom, instruction.ligne);
        if (this.liens.serveur !== undefined && !this.liens.connexionCleAcces && ![...this.liens.sources.values()].some((i) => i.source.session)) {
          this.erreur(`« ${nom} » demande la ligne « connexion par cle d'acces » dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        }
        this.typeDe(instruction.options);
        const recoit = this.variable(instruction.resultat, instruction.ligne);
        if (recoit && estConnu(recoit.type) && ['texte', 'nombre', 'booleen', 'liste', 'date'].includes(recoit.type.genre)) {
          this.erreur(`« ${instruction.resultat} » est ${decrireType(recoit.type)} ; elle reçoit la signature, un objet à renvoyer au serveur. Déclarez variable ${instruction.resultat} = rien.`, instruction.ligne);
        }
        return;
      }

      case 'AccordGoogle': {
        const nom = 'demander un accord a google';
        if (contexte === 'vue') this.horsEvenement(nom, instruction.ligne);
        if (contexte === 'evenement') this.cadre.attente = true;
        // L'identifiant de client de l'application est public : une API le donne, ou il est réglé sur le serveur Humalis, qui le dit.
        if (instruction.identifiant) {
          const type = this.typeDe(instruction.identifiant);
          if (estConnu(type) && type.genre !== 'texte') this.erreur(`l'identifiant de Google est ${decrireType(type)} : donnez le texte que l'API rend, par exemple avec identifiant externes.googleClientId.`, instruction.ligne);
        } else if (!this.liens.connexionGoogle) {
          this.erreur(`« ${nom} » lit sur le serveur l'identifiant que Google a donné à l'application : ajoutez la ligne « connexion google » dans ${this.liens.serveur !== undefined ? `le serveur "${this.liens.serveur}"` : 'un bloc serveur "…" :'}. Une API le donne elle-même : demander un accord a google avec identifiant externes.googleClientId dans ${instruction.resultat}.`, instruction.ligne);
        }
        const recoit = this.variable(instruction.resultat, instruction.ligne);
        if (recoit && estConnu(recoit.type) && ['texte', 'nombre', 'booleen', 'liste', 'date'].includes(recoit.type.genre)) {
          this.erreur(`« ${instruction.resultat} » est ${decrireType(recoit.type)} ; elle reçoit l'accord, un objet avec code, preuve et retour. Déclarez variable ${instruction.resultat} = rien.`, instruction.ligne);
        }
        return;
      }

      // « ouvrir la session avec reponse » : la réponse d'une API porte la session.
      case 'OuvertureSession': {
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement('ouvrir la session', instruction.ligne);
        if (contexte === 'evenement') this.cadre.attente = true;
        this.demandeUnServeur('ouvrir la session', instruction.ligne);
        const type = this.typeDe(instruction.reponse);
        if (instruction.reponse.type !== 'Reference' || (estConnu(type) && type.genre !== 'donnee' && type.genre !== 'fiche')) {
          this.erreur('« ouvrir la session avec … » attend la réponse de l\'API, dans une variable : envoyer requete vers "…" … dans reponse, puis ouvrir la session avec reponse.', instruction.ligne);
          return;
        }
        const champs = type.genre === 'fiche' ? type.champs.map((c) => c.nom) : type.genre === 'donnee' ? this.liens.donnees.get(type.nom)?.champs.map((c) => c.nom) : undefined;
        if (champs && !champs.includes('token')) {
          this.erreur(`${type.genre === 'donnee' ? `la donnée « ${type.nom} »` : 'cette fiche'} n'a pas de champ « token » : c'est là que l'API donne la session. Déclarez-le : token : texte.`, instruction.ligne);
        } else if (champs && !champs.includes('refreshToken')) {
          this.avertissement('la réponse ne déclare pas « refreshToken : texte » : la personne devra se reconnecter dès que son jeton court finit, même si l\'API lui permet de rester connectée.', instruction.ligne);
        }
        this.resultat.jetonsDeSession.set(instruction.reponse, { ...(champs ? { champs: ['token', 'refreshToken'].filter((c) => champs.includes(c)) } : {}), type });
        return;
      }

      case 'ConnexionCleAcces':
      case 'AjoutCleAcces':
      case 'ActivationDoubleAuthentification': {
        const nom = actionInterditeDansUneFonction(instruction)!;
        this.litLaSession = true;
        if (contexte === 'vue') this.horsEvenement(nom, instruction.ligne);
        this.demandeUnServeur(nom, instruction.ligne);
        const double = instruction.type === 'ActivationDoubleAuthentification';
        if (this.liens.serveur !== undefined && !(double ? this.liens.doubleAuthentification : this.liens.connexionCleAcces)) {
          this.erreur(`« ${nom} » demande la ligne « ${double ? 'double authentification' : "connexion par cle d'acces"} » dans le serveur "${this.liens.serveur}".`, instruction.ligne);
        }
        return;
      }

      case 'Boucle':
        this.boucle(instruction, contexte, place);
        return;

      case 'Composant':
        this.usageComposant(instruction, contexte);
        return;

      case 'Apercu':
        this.erreur('« apercu » décrit toute la page : écrivez-le directement sous « page "…" : », hors des blocs et des événements.', instruction.ligne);
        return;

      // Un appel resté tel quel : une fonction de calcul, ou une fonction inconnue (les fonctions d'actions sont déjà dépliées).
      case 'Produire': {
        const fonction = this.fonctionOuverte;
        const suite = fonction?.info.retourDeclare?.genre === 'suite' ? fonction.info.retourDeclare : undefined;
        const type = this.typeDe(instruction.valeur);
        if (!suite) {
          this.erreur('« produire » s’écrit dans une fonction qui « rend suite de … » : elle donne la valeur suivante de la suite.', instruction.ligne);
          return;
        }
        if (!compatibles(suite.de, type)) this.erreur(`la fonction « ${fonction!.info.definition.nom} » rend ${decrireType(suite)} ; « produire » produit ${decrireType(type)}.`, instruction.ligne);
        return;
      }

      case 'ExecutionMethode':
        this.erreur(`« ${instruction.appel.methode}(…) » s'appelle dans un événement, une fonction ou le programme.`, instruction.ligne);
        return;

      case 'Execution':
        if (this.fonctions.has(instruction.nom)) {
          this.erreur(`« ${instruction.nom} » rend une valeur : emploie-la dans un calcul, par exemple « calcul x = ${instruction.nom}(…) ».`, instruction.ligne);
        } else this.typeDe({ type: 'Appel', nom: instruction.nom, arguments: instruction.arguments, ligne: instruction.ligne });
        return;

      case 'SousPage':
        if (contexte === 'evenement') this.erreur('« sous page » est un endroit de la page, pas une action : placez-le dans la page, hors des événements.', instruction.ligne);
        return;

      case 'Parametre':
        this.erreur('« parametre » ne s\'utilise qu\'au début d\'un composant (composant "…" :).', instruction.ligne);
        return;

      case 'Evenement':
        this.evenement(instruction, contexte, place);
        return;

      case 'Minuterie':
        this.minuterie(instruction, contexte, place);
        return;

      case 'Copier':
        verifierCopier(this.hote(), instruction, this.placeGeste(contexte));
        return;

      case 'Impression':
        verifierImprimer(this.hote(), instruction, this.placeGeste(contexte));
        return;

      case 'Noter':
        verifierNoter(this.hote(), instruction, this.placeGeste(contexte));
        return;

      case 'ReglerJournal':
        // « journal a partir de … », « journal en json » : le programme seulement (le serveur les lit dans son bloc).
        if (!this.dansProgramme) this.erreur('« journal a partir de … » et « journal en json » se règlent dans le bloc « programme : » ou sous « serveur … : ».', instruction.ligne);
        return;

      case 'Partager':
        verifierPartager(this.hote(), instruction, this.placeGeste(contexte));
        if (instruction.lien) {
          this.pageCible(instruction.lien.adresse, instruction.ligne);
          const page = lireCible(instruction.lien.adresse).page;
          if (page !== undefined && page !== '') this.argumentsPage(page, instruction.lien.parametres ?? [], 'partager … avec lien vers', instruction.ligne);
        }
        return;

      case 'Confirmer': {
        const geste = this.placeGeste(contexte);
        verifierConfirmer(this.hote(), instruction, { dansLaPage: contexte === 'vue', sansGeste: geste.sansGeste, dansUneAction: this.cadre.actionsMessage > 0, profondeur: this.cadre.questions });
        // La réponse se fait attendre : un « copier » après elle a perdu le geste de la personne.
        this.cadre.attente = true;
        this.cadre.questions++;
        this.sousBloc(instruction.alors, contexte, place);
        this.cadre.questions--;
        this.sousBloc(instruction.sinon, contexte, place);
        return;
      }

      case 'Fenetre':
        verifierFenetre(this.hote(), instruction, { dansUnEvenement: contexte === 'evenement', dansUneFenetre: this.cadre.fenetres > 0 });
        this.cadre.fenetres++;
        this.sousBloc(instruction.corps, 'vue', place);
        this.cadre.fenetres--;
        return;
    }
  }

  // ─── Les interactions ───────────────────────────────────────────────────

  /** Ce que l'analyse prête à la vérification des noyaux de la carte graphique (gpu.ts). */
  private hoteNoyau(): HoteNoyau {
    return {
      ...this.hote(),
      fonction: (nom) => {
        const info = this.fonctions.get(nom);
        return info ? { parametres: info.definition.parametres.map((p) => p.nom), corps: info.definition.corps } : undefined;
      },
    };
  }

  /** Ce que l'analyse prête au fichier des interactions (ses messages sont comptés dans ce fichier-là). */
  /** Les cases d'un tableau dont le type est écrit (« variable ventes (tableau de vente) = … »). */
  private readonly tableauxAttendus = new Map<Expression, TypeValeur>();
  /** Plus que zéro pendant l'analyse d'une expression lue sur chaque ligne d'un tableau. */
  private lignesDeTableau = 0;

  /** Ce que l'analyse des tableaux de données emprunte à l'analyseur (tableaux.ts). */
  private hoteTableaux(): HoteTableaux {
    const dansLaLigne = <T>(colonnes: ColonneTableau[], ligne: number, lire: () => T): T => {
      this.portees.ouvrir();
      for (const c of colonnes) this.portees.declarerSymbole({ nom: c.nom, ligne, type: typeDeColonne(c.type) });
      this.lignesDeTableau++;
      try {
        return lire();
      } finally {
        this.lignesDeTableau--;
        this.portees.fermer();
      }
    };
    return {
      erreur: (message, ligne) => this.resultat.diagnostics.push({ gravite: 'erreur', message, ligne }),
      typeDe: (expression) => this.typeDe(expression),
      typeDansLaLigne: (expression, colonnes) => dansLaLigne(colonnes, expression.ligne, () => this.typeDe(expression)),
      testDansLaLigne: (test, colonnes) => dansLaLigne(colonnes, test.ligne, () => this.comparaison(test)),
      attendu: (expression) => this.tableauxAttendus.get(expression),
      dansUneLigne: () => this.lignesDeTableau > 0,
      typeDuNom: (nom) => this.portees.chercher(nom)?.type,
      info: this.resultat.tableaux,
    };
  }

  private hoteOptim(): HoteOptim {
    return {
      erreur: (message, ligne) => this.resultat.diagnostics.push({ gravite: 'erreur', message, ligne }),
      typeDe: (expression) => this.typeDe(expression),
      dansPortee: (variables, fn) => {
        this.portees.ouvrir();
        for (const v of variables) this.portees.declarerSymbole({ nom: v.nom, ligne: v.ligne, type: v.type });
        try {
          return fn();
        } finally {
          this.portees.fermer();
        }
      },
      colonnesTableau: (expression, type) => schemaConnu(this.resultat.tableaux, expression, type)?.colonnes,
      info: this.resultat.optim,
    };
  }

  private hoteSymbolique(): HoteSymbolique {
    return {
      erreur: (message, ligne) => this.resultat.diagnostics.push({ gravite: 'erreur', message, ligne }),
      typeDe: (expression) => {
        const t = this.typeDe(expression);
        this.resultat.symbolique.typesNoeuds.set(expression, t);
        return t;
      },
      declarerSymbole: (nom, ligne) => this.declarer(nom, ligne, FORMULE),
      info: this.resultat.symbolique,
    };
  }

  private hote(): Hote {
    return {
      erreur: (message, ligne) => this.resultat.diagnostics.push({ gravite: 'erreur', message, ligne }),
      avertissement: (message, ligne) => this.resultat.diagnostics.push({ gravite: 'avertissement', message, ligne }),
      typeDe: (expression) => this.typeDe(expression),
    };
  }

  /** Où se trouve un « copier », un « partager » ou un « confirmer » : il leur faut le geste de la personne. */
  private placeGeste(contexte: Contexte): PlaceGeste {
    return {
      dansLaPage: contexte === 'vue',
      sansGeste: this.cadre.minuteries > 0 ? 'minuterie' : this.cadre.evenement === 'chargement' ? 'chargement' : undefined,
      apresUneAttente: this.cadre.attente,
    };
  }

  /** Les fenêtres et les blocs nommés de la page, recensés avant l'analyse. */
  private recenserInteractions(instructions: Instruction[]): void {
    for (const i of instructions) {
      if (i.type === 'Fenetre') {
        const nom = i.nom ?? i.titre;
        const deja = this.fenetres.find((f) => f.nom === nom);
        if (deja) {
          fenetreEnDouble(this.hote(), nom, deja.noeud.ligne, i.ligne);
        } else {
          this.fenetres.push({ noeud: i, id: `fenetre_${simplifier(nom) || i.ligne}`, nom, ouverte: false, fermee: false });
        }
        this.recenserInteractions(i.corps);
      } else if (i.type === 'Bloc') {
        if (i.nom !== undefined) {
          const deja = this.blocsNommes.get(i.nom);
          if (deja) blocEnDouble(this.hote(), i.nom, deja.ligne, i.ligne);
          else this.blocsNommes.set(i.nom, { id: `bloc_${simplifier(i.nom) || i.ligne}`, ligne: i.ligne, ...(i.styles.some((s) => s.propriete === 'defilement' && s.valeur === 'bas') ? { fil: true as const } : {}) });
        }
        this.recenserInteractions(i.corps);
      } else if (i.type === 'Condition') {
        this.recenserInteractions(i.alors);
        this.recenserInteractions(i.sinon);
      } else if (i.type === 'Boucle' || i.type === 'Formulaire') {
        this.recenserInteractions(i.corps);
      }
    }
  }

  /** « montrer "Détails" » ouvre une fenêtre, « cacher "Détails" » la ferme : son identifiant, si c'en est une. */
  private fenetreVisee(action: Action, texte: string): string | undefined {
    const fenetre = this.fenetres.find((f) => f.nom === texte);
    if (!fenetre) return undefined;
    if (action.action === 'montrer') fenetre.ouverte = true;
    if (action.action === 'cacher') fenetre.fermee = true;
    return fenetre.id;
  }

  /** « apres 3 secondes : », « toutes les 5 secondes tant que … : », dans la page ou dans un événement. */
  private minuterie(minuterie: Minuterie, contexte: Contexte, place: Place): void {
    const dePage = contexte === 'vue';
    verifierMinuterie(this.hote(), minuterie, { page: dePage, auPremierNiveau: this.page.corps.includes(minuterie), survol: this.cadre.evenement === 'survol' });
    if (minuterie.tantQue) this.comparaison(minuterie.tantQue);
    // « arreter » arrête la minuterie, comme une boucle.
    this.cadre.minuteries++;
    this.boucles++;
    this.sousBloc(minuterie.corps, 'evenement', place);
    this.boucles--;
    this.cadre.minuteries--;
  }

  /** Les événements des interactions : touches, frappe, bas d'un bloc, ordre d'une liste. */
  private evenementInteraction(evenement: Evenement, place: Place): void {
    const parmi = place.genre === 'boucle' ? place.elements : undefined;
    switch (evenement.genre) {
      case 'touche': {
        if (evenement.cible !== undefined) this.cible(evenement, evenement.cible, parmi);
        const touches = verifierTouches(this.hote(), evenement.touches ?? '', evenement.ligne, { dansUnChamp: evenement.cible !== undefined });
        if (touches !== undefined) this.raccourci(touches, evenement.cible, evenement.ligne);
        return;
      }
      case 'saisie':
      case 'collage':
      case 'pauseSaisie': {
        const nom = evenement.cible ?? '';
        const resolution = this.resoudreChamp(nom, parmi);
        if (!('ids' in resolution)) {
          const champs = this.elements.elements.filter((e) => e.noeud.element === 'champ').map((e) => e.nom ?? e.libelle).filter((n): n is string => !!n);
          champIntrouvable(this.hote(), nom, this.page.nom, champs, evenement.ligne);
          return;
        }
        this.resultat.cibles.set(evenement, resolution.ids);
        const sorte = this.elements.parId(resolution.ids[0])?.noeud.sorte;
        verifierSaisie(this.hote(), evenement, sorte, place.genre === 'boucle');
        return;
      }
      case 'bas': {
        const nom = evenement.cible ?? '';
        const bloc = this.blocsNommes.get(nom);
        if (!bloc || bloc.bas !== undefined) {
          blocDuBas(this.hote(), nom, bloc?.bas, evenement.ligne);
        } else {
          bloc.bas = evenement.ligne;
          this.resultat.cibles.set(evenement, [bloc.id]);
        }
        if (evenement.tantQue) this.comparaison(evenement.tantQue);
        avertirBas(this.hote(), evenement, evenement.tantQue ? nomsLus(evenement.tantQue) : []);
        return;
      }
      case 'ordre':
        this.variable(evenement.variable ?? '', evenement.ligne);
        this.evenementsOrdre.push(evenement);
        return;
      // « glisse vers la gauche sur "livre" » : le bloc nommé ; un geste par sens.
      case 'glisse': {
        const nom = evenement.cible ?? '';
        const bloc = this.blocsNommes.get(nom);
        if (!bloc) {
          blocDuGeste(this.hote(), nom, evenement.ligne);
          return;
        }
        const cle = `${bloc.id}|${evenement.sens}`;
        const deja = this.gestes.get(cle);
        if (deja !== undefined) this.erreur(`le bloc « ${nom} » a déjà son « glisse vers ${evenement.sens === 'haut' || evenement.sens === 'bas' ? 'le' : 'la'} ${evenement.sens} » (ligne ${deja}) : réunissez les deux.`, evenement.ligne);
        else this.gestes.set(cle, evenement.ligne);
        this.resultat.cibles.set(evenement, [bloc.id]);
        return;
      }
    }
  }

  /** « pour chaque t dans taches avec deplacement » : une variable de liste de la page, une seule boucle par liste. */
  private deplacement(boucle: Boucle, contexte: Contexte): void {
    const liste = boucle.liste;
    const symbole = liste.type === 'Reference' ? this.portees.chercher(liste.nom) : undefined;
    const origine = symbole?.origine;
    const variable = liste.type === 'Reference' && origine?.type === 'Variable' && !origine.calcul ? liste.nom : undefined;
    const deja = variable !== undefined ? this.listesDeplacees.get(variable) : undefined;
    if (verifierDeplacement(this.hote(), boucle, { dansUnEvenement: contexte === 'evenement', variable, deja }) && variable !== undefined) {
      this.listesDeplacees.set(variable, boucle.ligne);
    }
  }

  /** Un raccourci de la page : deux effets pour les mêmes touches, c'est une erreur. */
  private raccourci(touches: string, champ: string | undefined, ligne: number): void {
    const cle = champ !== undefined ? `${touches}@${champ}` : touches;
    const deja = this.raccourcis.get(cle);
    if (deja !== undefined) {
      raccourciEnDouble(this.hote(), touches, deja, ligne);
    } else {
      this.raccourcis.set(cle, ligne);
    }
  }

  /** Ce qui ne se vérifie qu'une fois la page lue : fenêtres ouvertes et fermées, listes déplacées. */
  private finInteractions(): void {
    for (const f of this.fenetres) avertirFenetre(this.hote(), f.noeud, f.ouverte, f.fermee);
    for (const evenement of this.evenementsOrdre) verifierOrdre(this.hote(), evenement, this.listesDeplacees.has(evenement.variable ?? ''));
    for (const f of this.fenetres) this.resultat.fenetres.set(f.noeud, f.id);
    for (const [nom, bloc] of this.blocsNommes) this.resultat.blocsNommes.set(nom, bloc.id);
  }

  private element(element: Element, contexte: Contexte): void {
    if (contexte === 'evenement') {
      this.erreur(
        'un élément ne peut pas être créé dans un événement. Placez-le dans la page, puis utilisez montrer "…" pour le faire apparaître.',
        element.ligne,
      );
    }
    this.elementEnCours = element.element;
    this.typeDe(element.contenu);
    this.elementEnCours = undefined;
    if (element.cibleValeur) this.adresseDuLien(element, element.cibleValeur);
    // « vers "https://wa.me/…?text={message}" » : les {…} d'une adresse externe lisent les variables de la page.
    if (element.cible !== undefined && element.cibleParties && !lireCible(element.cible).externe) {
      this.erreur(`les {…} ne s'écrivent que dans une adresse externe (https://…, mailto:, tel:) ; pour une page, écrivez vers "page" avec un paramètre.`, element.ligne);
    } else if (element.cible !== undefined && element.element !== 'lien' && element.element !== 'bouton') {
      this.erreur(`« vers "${element.cible}" » s'applique à un lien ou à un bouton, pas à un ${element.element}.`, element.ligne);
    } else if (element.cible !== undefined) {
      this.pageCible(element.cible, element.ligne);
      const lue = lireCible(element.cible);
      // « bouton "Acheter" vers "https://…" » : un bouton ouvre un site, comme la vue web, en https seulement.
      if (element.element === 'bouton' && lue.externe && !/^https:\/\/[^\s/{}]/i.test(element.cible.trim())) {
        this.erreur(`un bouton ouvre seulement une adresse https:// (ici « ${element.cible.trim()} ») : pour un courriel, un téléphone ou une adresse http, écrivez un lien : lien "…" vers "…".`, element.ligne);
      }
      if (element.cibleParties) this.typeDe({ type: 'Chaine', parties: element.cibleParties, ligne: element.ligne });
      if (lue.page !== undefined) this.argumentsPage(lue.page, element.arguments ?? [], `${element.element} … vers`, element.ligne);
      else if (element.arguments?.length) {
        this.erreur(lue.externe ? `une adresse externe (${element.cible}) n'a pas de paramètres de page : retirez « avec ${element.arguments[0].nom} … ».` : `« avec ${element.arguments[0].nom} … » demande une page : écrivez vers "page" avec …`, element.ligne);
      }
    }
    if (element.desactive !== undefined) {
      if (element.element !== 'bouton' && element.element !== 'champ') this.erreur(`« avec desactive » s'applique à un bouton ou à un champ, pas à un ${element.element}.`, element.ligne);
      if (element.desactive !== true) this.comparaison(element.desactive);
    }
    if (element.interrupteur && element.sorte !== 'case') this.erreur('« avec interrupteur » s’applique à une case à cocher : case a cocher "Notifications" avec interrupteur', element.ligne);
    if (element.enfonce !== undefined) {
      if (element.element !== 'bouton') this.erreur(`« avec enfonce » s'applique à un bouton, pas à un ${element.element}.`, element.ligne);
      if (element.enfonce !== true) this.comparaison(element.enfonce);
    }
    // « avec style "allume" si nuit » : la condition se vérifie comme celle de « avec desactive si … ».
    for (const { si } of element.stylesSi ?? []) this.comparaison(si);
    // « progression lus avec maximum serie.tomes » : un nombre lu dans une valeur, pour une progression seulement.
    if (element.maximumValeur) {
      const type = this.typeDe(element.maximumValeur);
      if (element.element !== 'progression') this.erreur('« maximum » prend ici un nombre écrit (maximum 10) : seule une progression lit son maximum dans une valeur.', element.ligne);
      else if (estConnu(type) && type.genre !== 'nombre') this.erreur(`le maximum d'une progression est un nombre : ${decrire(element.maximumValeur)} est ${decrireType(type)}.`, element.ligne);
    }
    if (element.nouvelOnglet && element.element !== 'lien') {
      this.erreur(`« avec nouvel onglet » s'applique à un lien, pas à un ${element.element}.`, element.ligne);
    }
    for (const style of element.styles) {
      // « description "…" en anglais "…" » : la version lit les variables de la page.
      if (style.texte && !style.texte.parties.some((p) => p.type === 'variable')) this.versionsLues(style.texte);
      if (style.propriete === 'decoratif') continue;
      // Un son qui démarre seul est refusé par verifierAudio, avec son explication.
      if (element.element === 'audio' && style.propriete === 'automatique') continue;
      const option = optionCanonique(style.propriete, style.valeur, this.resultat.couleursTheme);
      if ('erreur' in option) this.erreur(option.erreur, element.ligne);
      else {
        const refus = erreurSurElement(style.propriete, element.element);
        if (refus) this.erreur(refus, element.ligne);
        this.contrasteDuTheme(option.propriete, option.valeur, element.ligne);
      }
    }
    for (const classe of [...element.classes, ...(element.stylesSi ?? []).flatMap((s) => s.classes)]) {
      if (this.classesDefinies && !estClasseInterne(classe) && !estStyleDefini(this.classesDefinies, sansPlateforme(classe))) {
        this.avertissement(`le style « ${sansPlateforme(classe)} » n'est défini dans aucun CSS du projet.${proposerNom(sansPlateforme(classe), [...this.classesDefinies].filter((c) => !c.startsWith('natif:')))}`, element.ligne);
      }
    }
    verifierElementEcran(element, this.signaler());
    // « description ("Pause" si lecture sinon "Lire") », « icone (… si … sinon …) » : la valeur est vérifiée comme les autres.
    for (const style of element.styles) if (style.expression) this.typeDe(style.expression);
    if (verifierMouvement(element.styles, element.element, this.formulaireOuvert !== undefined, element.ligne, this.signaler())) this.defilements.push(element.ligne);
    if (element.element === 'image' && verifierImage(element, this.signaler())) this.prioritaires.push(element.ligne);
    if (element.element === 'fichier') this.choixFichier(element);
    if (element.element === 'signature' && element.contenu.type === 'Reference') this.variableDeTexte(element.contenu.nom, element.ligne, 'une signature');
    if (element.element === 'audio') verifierAudio(element, this.signaler());
    if (element.element === 'video') verifierVideo(element, this.signaler());
    if (element.element === 'vueWeb') verifierVueWeb(element, this.signaler());
    if (element.element === 'vueDocument') verifierVueDocument(element, this.signaler());
    if (element.element === 'verificationHumaine') {
      if (!this.formulaireOuvert) this.erreur('« verification humaine » se place dans un formulaire, avant son bouton : le formulaire ne part qu’une fois le contrôle fait.', element.ligne);
      if (this.verificationHumaine !== undefined) this.erreur(`une seule « verification humaine » par page (la première est ligne ${this.verificationHumaine}).`, element.ligne);
      else this.verificationHumaine = element.ligne;
    }
    if (element.element === 'marqueur') verifierMarqueur(element, this.pileBlocs.some((b) => b.genre === 'carte'), this.signaler());
    this.optionsDeChamp(element);
    // « avec raccourci "controle+k" » : la touche clique le bouton ou le lien, ou met le focus dans le champ.
    if (element.raccourci !== undefined) {
      const touches = verifierRaccourciElement(this.hote(), element);
      if (touches !== undefined) this.raccourci(touches, undefined, element.ligne);
    }
  }

  /** « photo dans image », « scanner code dans valeur », « verifier identite : », « vibrer » : un geste de la personne les déclenche. */
  private fonctionAppareil(instruction: PrisePhoto | FichierColle | EnregistrementMedia | ScanDocument | RecadragePhoto | ScanCode | VerificationIdentite | Vibration | Localisation, contexte: Contexte, place: Place): void {
    if (contexte === 'vue') this.horsEvenement(actionInterditeDansUneFonction(instruction)!, instruction.ligne);
    if (this.cadre.evenement === 'arrierePlan' && instruction.type !== 'Vibration') {
      this.erreur(`« ${actionInterditeDansUneFonction(instruction)} » demande la personne devant l’écran : cela ne se place pas dans « en arriere plan ».`, instruction.ligne);
    }
    if (instruction.type === 'Localisation') {
      this.variablePosition(instruction);
      return;
    }
    if (instruction.type === 'VerificationIdentite') {
      this.sousBloc(instruction.alors, contexte, place);
      this.sousBloc(instruction.sinon, contexte, place);
    } else if (['PrisePhoto', 'FichierColle', 'EnregistrementMedia', 'ScanDocument', 'RecadragePhoto'].includes(instruction.type)) {
      const fichier = instruction as PrisePhoto | FichierColle | EnregistrementMedia | ScanDocument | RecadragePhoto;
      // Sans fenêtre, rien à l'écran ne demande l'accord de la personne : le micro ne s'ouvre que sur son geste.
      const { sansGeste } = fichier.type === 'EnregistrementMedia' && fichier.sansFenetre ? this.placeGeste(contexte) : { sansGeste: undefined };
      if (sansGeste) this.erreur(`« enregistrer audio … sans fenetre » ouvre le micro : il lui faut le geste de la personne (un clic), pas ${sansGeste === 'chargement' ? 'l’ouverture de la page' : 'une minuterie'}.`, fichier.ligne);
      const symbole = this.variable(fichier.variable, fichier.ligne);
      if (!symbole) return;
      const type = typeFichierChoisi(false);
      if (!estConnu(symbole.type)) {
        symbole.type = type;
        if (symbole.origine) this.resultat.types.set(symbole.origine, type);
      } else if (!compatibles(symbole.type, type)) {
        if (fichier.type === 'PrisePhoto') this.erreur(`« ${fichier.variable} » est ${decrireType(symbole.type)} ; elle reçoit une photo. Déclarez variable ${fichier.variable} = rien.`, fichier.ligne);
        else this.erreur(`« ${fichier.variable} » est ${decrireType(symbole.type)} ; elle reçoit un fichier. Déclarez variable ${fichier.variable} = rien.`, fichier.ligne);
      }
    } else if (instruction.type === 'ScanCode') {
      this.variableDeTexte(instruction.variable, instruction.ligne, 'un code');
    }
  }

  /** « position dans lieu » : la variable reçoit une fiche de trois nombres. */
  private variablePosition(instruction: Localisation): void {
    const symbole = this.variable(instruction.variable, instruction.ligne);
    if (!symbole) return;
    const type: TypeValeur = { genre: 'fiche', champs: ['latitude', 'longitude', 'precision'].map((nom) => ({ nom, type: NOMBRE })) };
    if (!estConnu(symbole.type)) {
      symbole.type = type;
      if (symbole.origine) this.resultat.types.set(symbole.origine, type);
    } else if (!compatibles(symbole.type, type)) {
      this.erreur(`« ${instruction.variable} » est ${decrireType(symbole.type)} ; elle reçoit une position. Déclarez variable ${instruction.variable} = rien.`, instruction.ligne);
    }
  }

  /** La variable d'un « scanner code » ou d'une « signature » reçoit un texte. */
  private variableDeTexte(nom: string, ligne: number, quoi: string): void {
    const symbole = this.variable(nom, ligne);
    if (!symbole) return;
    if (!estConnu(symbole.type)) {
      symbole.type = TEXTE;
      if (symbole.origine) this.resultat.types.set(symbole.origine, TEXTE);
    } else if (symbole.type.genre !== 'texte') {
      this.erreur(`« ${nom} » est ${decrireType(symbole.type)} ; elle reçoit ${quoi}, qui est un texte. Déclarez variable ${nom} = "".`, ligne);
    }
  }

  /** « fichier "Choisir" dans photo accepte images » : la variable reçoit un fichier choisi (une fiche de quatre champs). */
  private choixFichier(element: Element): void {
    verifierChoixFichier(element, this.signaler());
    const choix = element.fichier!;
    const symbole = this.variable(choix.variable, element.ligne);
    if (!symbole) return;
    const origine = symbole.origine?.type === 'Variable' ? symbole.origine : undefined;
    if (origine?.options?.memorisee || origine?.options?.partagee) {
      this.erreur('un fichier choisi ne se garde pas (ni mémorisé dans le navigateur, ni partagé entre les pages) : déclarez variable ' + choix.variable + ' = rien dans la page.', element.ligne);
    }
    const type = typeFichierChoisi(choix.plusieurs);
    if (!estConnu(symbole.type) || (symbole.type.genre === 'liste' && !estConnu(symbole.type.de))) {
      symbole.type = type;
      if (symbole.origine) this.resultat.types.set(symbole.origine, type);
    } else if (!compatibles(symbole.type, type)) {
      this.erreur(`« ${choix.variable} » est ${decrireType(symbole.type)} ; elle reçoit un fichier choisi. Déclarez variable ${choix.variable} = rien.`, element.ligne);
    }
  }

  /**
   * « telecharger "…" de la source "…" dans le fichier "…" » : la source existe, la route (si la source les décrit) se lit
   * (« lire … »), et le nom du fichier est un texte.
   */
  private telechargementSource(t: TelechargementSource): void {
    const type = this.typeDe(t.fichier);
    if (estConnu(type) && type.genre !== 'texte') this.erreur(`le nom du fichier est ${decrireType(type)} : écrivez un texte, comme dans le fichier "export.json".`, t.ligne);
    if (!this.valeursDansLAdresse(t)) return;
    const info = this.liens.sources.get(t.source);
    if (!info) {
      this.erreur(`aucune source « ${t.source} ». Sources : ${[...this.liens.sources.keys()].join(', ') || 'aucune'}.${proposerNom(t.source, this.liens.sources.keys())}`, t.ligne);
      return;
    }
    if (!verifierNomsDansLAdresse(t.adresse, false, t.ligne, (m, l) => this.resultat.diagnostics.push({ gravite: 'erreur', message: m, ligne: l }))) return;
    if (info.source.routes.length === 0) {
      this.avertissement(`la source « ${info.source.nom} » ne décrit pas ses routes : « ${t.adresse} » n'est pas vérifiée.`, t.ligne);
      return;
    }
    const route = routeDeSource(info.source, t.adresse, t.morceaux);
    if (!route) this.erreur(`aucune route « ${t.adresse} » dans la source « ${info.source.nom} ». Routes : ${info.source.routes.map((r) => r.adresse).join(', ')}.`, t.ligne);
    else if (!route.regles.some((r) => r.action === 'lire')) this.erreur(`la route « ${route.adresse} » de la source « ${info.source.nom} » ne dit pas « lire … » : elle ne se télécharge pas.`, t.ligne);
  }

  /** « envoyer fichier photo vers "…" de la source "…" » : voir `analyse/fichiers.ts`. */
  private envoiFichier(envoi: EnvoiFichier): void {
    if (!this.valeursDansLAdresse(envoi)) return;
    const typeDe = (nom: string, ligne: number) => this.variable(nom, ligne)?.type;
    const serveurDuProjet = this.liens.routes.size > 0;
    const methode = verifierEnvoiFichier(envoi, { fichiers: this.fichiers, captures: this.captures, sources: this.liens.sources, typeDe, serveurDuProjet }, this.signaler());
    if (methode) this.resultat.methodesDesEnvois.set(envoi, methode);
    if (envoi.source === undefined && serveurDuProjet && !estPieceDeDiscussion(envoi.adresse)) this.envoiFichierAuServeur(envoi);
    // La réponse peut être suivie comme celle d'une requête : « adresse est en chargement », « erreur de adresse ».
    if (envoi.resultat !== undefined) this.ciblesSources.add(envoi.resultat);
  }

  /** « envoyer fichier choisi vers "tomes" avec serie = … » : une route du serveur du projet, dont la donnée a un champ fichier. */
  private envoiFichierAuServeur(envoi: EnvoiFichier): void {
    const route = this.routeDe(envoi);
    if (!route) return;
    const champFichier = route.donnee.champs.find((c) => c.type.genre === 'fichier');
    if (!champFichier) {
      this.erreur(`la donnée « ${route.donnee.nom} » de la route « ${route.adresse} » n’a pas de champ fichier : ajoutez-en un, par exemple fichier : fichier accepte pdf avec maximum 20 Mo.`, envoi.ligne);
      return;
    }
    this.resultat.champsDesEnvois.set(envoi, champFichier.nom);
    if (envoi.corpsBrut || envoi.champ !== undefined) {
      this.erreur(`« en corps brut » et « sous le nom » règlent l’envoi vers une source : le serveur du projet reçoit le fichier sous le nom de son champ, « ${champFichier.nom} ».`, envoi.ligne);
    }
    for (const { champ, valeur } of envoi.champs ?? []) {
      const type = this.typeDe(valeur);
      if (champ === champFichier.nom) this.erreur(`« ${champ} » est le fichier envoyé : retirez-le de « avec », il part déjà avec envoyer fichier ${envoi.variable}.`, envoi.ligne);
      else this.verifierChampEnvoye(route, champ, valeur, type, envoi.ligne);
    }
    // La réponse : la fiche créée, avec son fichier (nom, type, taille, adresse).
    if (envoi.resultat !== undefined) {
      const symbole = this.variable(envoi.resultat, envoi.ligne);
      const type: TypeValeur = { genre: 'donnee', nom: route.donnee.nom };
      if (symbole && !estConnu(symbole.type)) {
        symbole.type = type;
        if (symbole.origine) this.resultat.types.set(symbole.origine, type);
      }
    }
    this.avertirDroits(route, 'creer', envoi.ligne);
  }

  /**
   * « lien "Notre site" vers site » : l'adresse est un texte, lu au moment d'afficher. Une adresse
   * http(s)://, mailto: ou tel: sort du site ; une autre est une adresse du site ; les autres schémas
   * (javascript:…) sont écartés par chaque cible.
   */
  private adresseDuLien(element: Element, valeur: Expression): void {
    const type = this.typeDe(valeur);
    const nom = valeur.type === 'Reference' || valeur.type === 'AccesChamp' ? nomExpression(valeur) : 'adresse';
    if (element.element !== 'lien') {
      this.erreur(`« vers ${nom} » (une adresse lue dans une variable) s'applique à un lien : écrivez lien "…" vers ${nom}.`, element.ligne);
    } else if (estConnu(type) && type.genre !== 'texte') {
      this.erreur(`un lien vers une variable attend une adresse en texte (https://…, mailto:, tel: ou une adresse du site) : ${decrire(valeur)} est ${decrireType(type)}.`, element.ligne);
    }
  }

  /**
   * « champ "Nom" avec valeur nom » : ce que le champ contient au départ. Une case à cocher
   * attend vrai ou faux ; les autres champs, un texte, un nombre ou une date (écrite en texte).
   */
  private valeurDeChamp(element: Element, valeur: Expression): void {
    const type = this.typeDe(valeur);
    if (this.bouclesDeVue.length > 0) {
      this.erreur('« avec valeur » ne s’écrit pas pour un champ placé dans « pour chaque ». Placez-le hors de la boucle.', element.ligne);
      return;
    }
    if (!estConnu(type)) return;
    if (element.sorte === 'case') {
      if (type.genre !== 'booleen') this.erreur(`la valeur de départ d’une case à cocher est vrai ou faux : ${decrire(valeur)} est ${decrireType(type)}.`, element.ligne);
    } else if (type.genre !== 'texte' && type.genre !== 'nombre') {
      this.erreur(`la valeur de départ d’un champ est un texte ou un nombre : ${decrire(valeur)} est ${decrireType(type)}.`, element.ligne);
    }
  }

  /** Les valeurs d'un champ (« parmi ») et ses options. */
  private optionsDeChamp(element: Element): void {
    // Les bornes servent aussi à la progression, aux étoiles et au compteur (vérifiés avec eux).
    const avecBornes = ['progression', 'etoiles', 'compteur'].includes(element.element);
    const options = (['obligatoire', 'indice', 'valeur', 'minimum', 'maximum'] as const).filter(
      (o) => element[o] !== undefined && !(avecBornes && (o === 'minimum' || o === 'maximum')),
    );
    if (element.element !== 'champ') {
      if (options.length > 0) {
        this.erreur(
          `l’option « ${options[0]} » s’applique à un champ (champ, case à cocher, choix, liste déroulante), pas à un ${element.element}.`,
          element.ligne,
        );
      }
      return;
    }

    if (element.parmi) {
      const type = this.typeDe(element.parmi);
      const textes = type.genre === 'liste' && (type.de.genre === 'texte' || !estConnu(type.de));
      if (estConnu(type) && !textes) {
        this.erreur(
          `après « parmi », il faut une liste de textes, par exemple ["S", "M", "L"] ; ici, c’est ${type.genre === 'liste' ? decrireListe(type) : decrireType(type)}.`,
          element.ligne,
        );
      }
    }

    for (const texte of element.etiquettes?.elements ?? []) {
      const type = this.typeDe(texte);
      if (estConnu(type) && type.genre !== 'texte') this.erreur(`ce que la personne lit dans un choix est un texte ; ici, c’est ${decrireType(type)}.`, texte.ligne);
    }

    for (const borne of ['minimum', 'maximum'] as const) {
      if (element[borne] !== undefined && element.sorte !== 'nombre' && !avecBornes) {
        this.erreur(`l’option « ${borne} » s’applique à un champ nombre : écrivez champ nombre "…" avec ${borne} ….`, element.ligne);
      }
    }
    if (element.minimum !== undefined && element.maximum !== undefined && element.minimum > element.maximum) {
      this.erreur(`le minimum (${element.minimum}) est plus grand que le maximum (${element.maximum}).`, element.ligne);
    }
    if (element.valeur) this.valeurDeChamp(element, element.valeur);
    // Les {variables} d'un indice existent et se lisent comme dans un texte.
    if (element.indiceTexte?.parties.some((p) => p.type === 'variable')) this.typeDe(element.indiceTexte);
    if (element.indice !== undefined && (element.sorte === 'case' || element.sorte === 'choix')) {
      this.erreur('l’option « indice » ne s’applique pas à une case à cocher ni à un choix : il n’y a rien à écrire dedans.', element.ligne);
    }
    const verifie = element.obligatoire || element.minimum !== undefined || element.maximum !== undefined;
    if (verifie && !this.formulaireOuvert) {
      this.avertissement(
        '« obligatoire », « minimum » et « maximum » sont vérifiés à l’envoi d’un formulaire : placez ce champ dans un bloc formulaire "…" :',
        element.ligne,
      );
    }
  }

  /** « formulaire "message" : » : un bloc de la vue, qui regroupe des champs et un bouton. */
  private formulaire(formulaire: Formulaire, contexte: Contexte, place: Place): void {
    for (const classe of formulaire.classes ?? []) {
      if (this.classesDefinies && !estClasseInterne(classe) && !estStyleDefini(this.classesDefinies, sansPlateforme(classe))) {
        this.avertissement(`le style « ${sansPlateforme(classe)} » n'est défini dans aucun CSS du projet.${proposerNom(sansPlateforme(classe), [...this.classesDefinies].filter((c) => !c.startsWith('natif:')))}`, formulaire.ligne);
      }
    }
    if (contexte === 'evenement') {
      this.erreur(
        'un formulaire ne peut pas être créé dans un événement. Placez-le dans la page, puis utilisez montrer "…" pour le faire apparaître.',
        formulaire.ligne,
      );
    } else if (this.formulaireOuvert) {
      this.erreur(
        `un formulaire ne peut pas contenir un autre formulaire : placez « ${formulaire.nom} » à côté de « ${this.formulaireOuvert.nom} ».`,
        formulaire.ligne,
      );
    } else {
      const deja = this.formulairesVus.get(formulaire.nom);
      if (deja !== undefined) {
        this.erreur(`le formulaire « ${formulaire.nom} » existe déjà dans cette page (ligne ${deja}).`, formulaire.ligne);
      } else {
        this.formulairesVus.set(formulaire.nom, formulaire.ligne);
      }
      // Un champ répété dans le formulaire a une valeur par ligne : l'envoi, unique, ne saurait ni la vérifier ni la vider.
      for (const id of this.elements.formulaires.find((f) => f.noeud === formulaire)?.champs ?? []) {
        const boucle = this.elements.boucleDe(id);
        const champ = this.elements.parId(id);
        if (champ && boucle?.type === 'Boucle' && !this.bouclesDeVue.includes(boucle)) {
          this.erreur(`le champ « ${champ.nom ?? champ.libelle ?? id} » est répété dans le formulaire « ${formulaire.nom} » : chaque ligne a le sien, et l'envoi n'en lit qu'un. Mettez le formulaire dans la boucle, ou le champ hors de la boucle.`, champ.ligne);
        }
      }
    }

    // Le bloc se lit comme celui d'une condition de la vue.
    const avant = this.formulaireOuvert;
    this.formulaireOuvert ??= formulaire;
    this.sousBloc(formulaire.corps, 'vue', place);
    this.formulaireOuvert = avant;
  }

  /** Les blocs ouverts autour de celui qu'on analyse (un onglet doit être dans des onglets). */
  private readonly pileBlocs: Bloc[] = [];

  private signaler(): Signaler {
    return {
      erreur: (message, ligne) => this.resultat.diagnostics.push({ gravite: 'erreur', message, ligne }),
      avertissement: (message, ligne) => this.resultat.diagnostics.push({ gravite: 'avertissement', message, ligne }),
      typeDe: (expression) => this.typeDe(expression),
    };
  }

  /** Un graphique : les vérifications sont dans medias.ts. */
  private graphique(graphique: Graphique, contexte: Contexte): void {
    if (graphique.description?.type === 'Chaine' && !graphique.description.parties.some((p) => p.type === 'variable')) this.versionsLues(graphique.description);
    verifierGraphique(graphique, {
      ...this.signaler(),
      dansEvenement: contexte === 'evenement',
      champsDe: (type) => this.champsDesElements(type),
      // La liste écrite dans le programme : la liste elle-même, ou la valeur de départ de sa variable.
      listeEcrite: (expression) => {
        if (expression.type === 'Liste') return expression;
        const origine = expression.type === 'Reference' ? this.portees.chercher(expression.nom)?.origine : undefined;
        return origine?.type === 'Variable' && origine.valeur.type === 'Liste' ? origine.valeur : undefined;
      },
      couleur: (nom) => {
        const option = optionCanonique('couleur', nom, this.resultat.couleursTheme);
        if ('erreur' in option) return option;
        const valeur = this.resultat.valeursTheme.get(option.valeur) ?? COULEURS_CSS[option.valeur];
        return { nom: option.valeur, clair: valeur.clair, sombre: valeur.sombre };
      },
      modes: this.resultat.modesVus,
      fond: this.resultat.fondPage,
    });
  }

  /** Un texte dans une couleur du thème qui se verrait mal sur le fond de la page (contraste inférieur à 3:1). */
  private contrasteDuTheme(propriete: string, valeur: string, ligne: number): void {
    if (propriete !== 'couleur' && propriete !== 'texte') return;
    const couleur = this.resultat.valeursTheme.get(valeur);
    if (!couleur) return;
    for (const mode of this.resultat.modesVus) {
      const rapport = contraste(couleur[mode], this.resultat.fondPage[mode]);
      if (rapport < 3) {
        this.avertissement(
          `la couleur « ${valeur} » (mode ${mode}) se voit mal sur le fond de la page (contraste ${rapport.toFixed(1).replace('.', ',')} pour 1, il en faut au moins 3). Choisissez une couleur plus ${mode === 'clair' ? 'foncée' : 'claire'} pour ce mode.`,
          ligne,
        );
        return;
      }
    }
  }

  /** « section », « bloc », « ligne », « colonne », « grille » : un groupe de la vue, mis en forme par le CSS. */
  /** « deroulant "Ressources" : » dans un menu : un sous-menu, fait de liens, sur un seul niveau, qui s'ouvre au clic. */
  private verifierSousMenus(menu: Bloc): void {
    const enfants = menu.corps.flatMap((i) => (i.type === 'Bloc' && i.plateforme ? i.corps : [i]));
    for (const sous of enfants) {
      if (sous.type !== 'Bloc' || sous.genre !== 'deroulant') continue;
      if (sous.styles.some((s) => s.propriete.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() === 'ouvert')) this.erreur('un sous-menu s’ouvre au clic : « avec ouvert » ne s’y écrit pas.', sous.ligne);
      for (const i of sous.corps) {
        if (i.type === 'Element' && i.element === 'lien') continue;
        if (i.type === 'Bloc' && i.genre === 'deroulant') this.erreur('un sous-menu ne s’ouvre pas dans un autre : un seul niveau, pour que le clavier et le téléphone s’y retrouvent.', i.ligne);
        else this.erreur(`un sous-menu (un deroulant dans un menu) ne contient que des liens : « ${i.type === 'Element' ? i.element : i.type === 'Bloc' ? i.genre : i.type === 'Condition' ? 'si' : 'cette ligne'} » n’y va pas.`, 'ligne' in i && typeof i.ligne === 'number' ? i.ligne : sous.ligne);
      }
      if (sous.corps.length === 0) this.erreur(`le sous-menu « ${(sous.titre && texteSimple(sous.titre)) ?? ''} » n’a aucun lien.`, sous.ligne);
    }
  }

  private blocMiseEnPage(bloc: Bloc, contexte: Contexte, place: Place): void {
    if (contexte === 'evenement') {
      this.erreur(
        'un bloc ne peut pas être créé dans un événement. Placez-le dans la page, puis utilisez montrer "…" pour faire apparaître ce qu’il contient.',
        bloc.ligne,
      );
    }
    for (const style of bloc.styles) {
      const option = optionCanonique(style.propriete, style.valeur, this.resultat.couleursTheme);
      if ('erreur' in option) this.erreur(option.erreur, bloc.ligne);
      else {
        const refus = erreurSurElement(style.propriete, bloc.genre);
        if (refus) this.erreur(refus, bloc.ligne);
        this.contrasteDuTheme(option.propriete, option.valeur, bloc.ligne);
      }
    }
    // « ligne avec style "nuit" si nuit : » : la condition se vérifie comme sur un élément ; seuls les blocs qui
    // sont une simple boîte la portent (un onglet ou un déroulant change déjà selon ce qui est ouvert).
    for (const { classes, si } of bloc.stylesSi ?? []) {
      if (!BLOCS_STYLE_SI.has(bloc.genre)) {
        this.erreur(`« avec style "${classes.join(' ')}" si … » se règle sur un bloc, une ligne, une colonne, une grille ou une section, pas sur ${NOMS_DES_BLOCS[bloc.genre] ?? `un ${bloc.genre}`} : posez-le sur un bloc à l'intérieur.`, bloc.ligne);
      }
      this.comparaison(si);
    }
    for (const classe of [...bloc.classes, ...(bloc.stylesSi ?? []).flatMap((s) => s.classes)]) {
      if (this.classesDefinies && !estClasseInterne(classe) && !estStyleDefini(this.classesDefinies, sansPlateforme(classe))) {
        this.avertissement(`le style « ${sansPlateforme(classe)} » n'est défini dans aucun CSS du projet.${proposerNom(sansPlateforme(classe), [...this.classesDefinies].filter((c) => !c.startsWith('natif:')))}`, bloc.ligne);
      }
    }
    if (bloc.largeurReglable !== undefined) this.largeurReglable(bloc, bloc.largeurReglable);
    if (bloc.nomDuBord) this.typeDe(bloc.nomDuBord);
    if (bloc.aideDuBord) this.typeDe(bloc.aideDuBord);
    verifierBlocEcran(bloc, this.pileBlocs[this.pileBlocs.length - 1], this.signaler());
    if (bloc.genre === 'carte') verifierCarte(bloc, this.signaler());
    if (verifierMouvement(bloc.styles, bloc.genre, this.formulaireOuvert !== undefined, bloc.ligne, this.signaler())) this.defilements.push(bloc.ligne);
    // Dans un événement, le bloc est déjà refusé : son contenu se vérifie
    // comme celui de la page, sans une erreur de plus par élément.
    this.pileBlocs.push(bloc);
    this.sousBloc(bloc.corps, 'vue', place);
    this.pileBlocs.pop();
  }

  /** « bloc avec largeur reglable dans l » : la variable reçoit un nombre de points, ou rien (la largeur du CSS). */
  private largeurReglable(bloc: Bloc, nom: string): void {
    if (!['bloc', 'ligne', 'colonne', 'grille'].includes(bloc.genre)) {
      this.erreur('« largeur reglable » se règle sur un bloc, une ligne, une colonne ou une grille.', bloc.ligne);
      return;
    }
    const symbole = this.variable(nom, bloc.ligne);
    if (!symbole || this.estCalcul(symbole, bloc.ligne)) return;
    if (symbole.origine?.type === 'Variable' && symbole.origine.valeur.type === 'Nombre') this.resultat.largeursDeDepart.set(bloc, symbole.origine.valeur.valeur);
    // « rien » : la largeur du CSS.
    this.facultatifs.add(symbole);
    if (symbole.origine?.type === 'Variable') this.resultat.facultatives.add(symbole.origine);
    if (!estConnu(symbole.type)) {
      symbole.type = NOMBRE;
      if (symbole.origine) this.resultat.types.set(symbole.origine, NOMBRE);
    } else if (!compatibles(symbole.type, NOMBRE)) {
      this.erreur(`« ${nom} » est ${decrireType(symbole.type)} ; elle reçoit une largeur en points. Déclarez variable ${nom} = rien.`, bloc.ligne);
    }
  }

  private action(action: Action, contexte: Contexte): void {
    const nom = NOMS_ACTIONS[action.action];
    if (contexte === 'vue' && action.action !== 'afficher') {
      this.horsEvenement(nom, action.ligne);
    }

    switch (action.action) {
      case 'afficher':
      case 'afficherErreur': {
        const type = this.typeDe(action.arguments[0]);
        if (type.genre === 'nombre' && type.unite) this.resultat.mesuresAffichees.set(action.arguments[0], symboleDe(type.unite));
        return;
      }

      case 'viderChamp':
        this.typeDe(action.arguments[0]);
        return;

      case 'remplirChamp':
        this.typeDe(action.arguments[0]);
        this.typeDe(action.arguments[1]);
        return;

      case 'changerTheme': {
        const valeur = texteLitteral(action.arguments[0]);
        if (valeur === undefined || !['clair', 'sombre', 'automatique', 'bascule'].includes(valeur)) {
          this.erreur(`« changer theme par … » prend clair, sombre ou automatique (ici : « ${valeur ?? '?'} »).`, action.ligne);
        }
        return;
      }

      case 'rediriger': {
        const texte = texteLitteral(action.arguments[0]);
        if (texte !== undefined) this.pageCible(texte, action.ligne);
        else this.typeDe(action.arguments[0]);
        const page = texte !== undefined ? lireCible(texte).page : undefined;
        if (texte !== undefined && page !== undefined) this.argumentsPage(page, action.parametres ?? [], 'rediriger vers', action.ligne);
        else if (texte !== undefined && action.parametres?.length) this.erreur('« rediriger vers … avec … » demande une page : rediriger vers "produit" avec id …', action.ligne);
        else if (action.parametres?.length) {
          // La page n'est connue qu'à l'exécution : ses paramètres ne peuvent pas être vérifiés ni placés.
          for (const a of action.parametres) this.typeDe(a.valeur);
          this.erreur(
            '« rediriger vers … avec … » demande le nom de la page entre guillemets : rediriger vers "produit" avec id …',
            action.ligne,
          );
        }
        return;
      }

      case 'revenir': {
        if (action.arguments.length > 0) {
          const texte = texteLitteral(action.arguments[0]);
          if (texte === undefined) {
            this.typeDe(action.arguments[0]);
            this.erreur('« revenir vers » demande le nom de la page entre guillemets : revenir vers "catalogue"', action.ligne);
          } else if (!this.nomsPages.has(texte)) {
            this.erreur(`« revenir vers ${texte} » : la page n'existe pas. Pages : ${[...this.nomsPages].join(', ')}.${proposerNom(texte, this.nomsPages)}`, action.ligne);
          }
        }
        return;
      }

      case 'montrer':
      case 'cacher':
      case 'changerTexte': {
        const texte = texteLitteral(action.arguments[0]);
        if (texte === undefined) {
          const exemple =
            action.action === 'changerTexte'
              ? 'changer texte de "description" par …'
              : `${nom} "menu"`;
          this.erreur(
            `écrivez le nom de l'élément entre guillemets, par exemple : ${exemple}`,
            action.ligne,
          );
        } else {
          this.cible(action, texte);
        }
        if (action.action === 'changerTexte') this.typeDe(action.arguments[1]);
        return;
      }
    }
  }

  private usageComposant(usage: UsageComposant, contexte: Contexte): void {
    if (contexte === 'evenement') {
      this.erreur(
        'un composant ne peut pas être créé dans un événement. Placez-le dans la page, puis utilisez montrer "…" pour le faire apparaître.',
        usage.ligne,
      );
    }
    const types = usage.proprietes.map((p) => this.typeDe(p.valeur));

    const parametres = this.composants.humalis.get(usage.nom);
    if (parametres) {
      usage.proprietes.forEach((p, i) => {
        if (!parametres.includes(p.nom)) {
          this.erreur(
            `« ${p.nom} » n'est pas un paramètre du composant « ${usage.nom} ». Paramètres : ${parametres.join(', ')}.`,
            usage.ligne,
          );
          return;
        }
        const declare = this.composants.typesParametres?.get(usage.nom)?.get(p.nom);
        if (declare && !compatibles(declare.type, types[i]!)) {
          this.erreur(`le composant « ${usage.nom} » attend ${decrireType(declare.type)} pour « ${p.nom} » (${p.nom} (${decrireAnnote(declare.annote)})) ; ${decrire(p.valeur)} est ${decrireType(types[i]!)}.${manquesDeFiche(declare.type, types[i]!)}`, usage.ligne);
          return;
        }
        const cle = `${usage.nom}.${p.nom}`;
        this.resultat.typesParametres.set(cle, [...(this.resultat.typesParametres.get(cle) ?? []), types[i]]);
      });
      for (const parametre of parametres) {
        if (!usage.proprietes.some((p) => p.nom === parametre)) {
          this.avertissement(
            `le paramètre « ${parametre} » du composant « ${usage.nom} » n'est pas donné.`,
            usage.ligne,
          );
        }
      }
    } else if (!this.composants.externes.has(usage.nom)) {
      this.erreur(
        `le composant « ${usage.nom} » n'est pas déclaré. Écrivez-le en haut du fichier avec composant "${usage.nom}" :, ou ajoutez utiliser module "${usage.nom}" depuis "…" pour un module JavaScript.`,
        usage.ligne,
      );
    }
  }

  private boucle(boucle: Boucle, contexte: Contexte, parent: Place): void {
    const typeListe = this.typeDe(boucle.liste);
    // « pour chaque v dans m » sur un canal : chaque valeur reçue, jusqu'à ce que le canal soit fermé.
    // Dans une tâche, une valeur de sorte inconnue (une valeur reçue sans type) peut être un canal : la boucle attend.
    const peutEtreUnCanal = !estConnu(typeListe) && this.fonctionOuverte !== undefined && this.resultat.fonctionsLancees.has(this.fonctionOuverte.info.definition.nom);
    if (typeListe.genre === 'canal' || peutEtreUnCanal) {
      this.resultat.bouclesDeCanal.add(boucle);
      this.attenteDeCanal('pour chaque … dans', boucle.ligne);
    }
    if (estConnu(typeListe) && typeListe.genre !== 'liste' && typeListe.genre !== 'canal' && typeListe.genre !== 'suite' && typeListe.genre !== 'tableau') {
      this.erreur(
        `${decrire(boucle.liste)} est ${decrireType(typeListe)} ; pour chaque … dans attend une liste.`,
        boucle.ligne,
      );
    }

    // « pour chaque ligne dans ventes » : chaque ligne d'un tableau, lue comme une fiche ; la boucle lit ses lignes en liste.
    if (typeListe.genre === 'tableau') {
      const schema = schemaConnu(this.resultat.tableaux, boucle.liste, typeListe);
      if (schema) this.resultat.tableaux.boucles.set(boucle, schema.colonnes);
    }
    const probable = leProbable(typeListe);
    const typeVariable = typeListe.genre === 'liste' || typeListe.genre === 'canal' || typeListe.genre === 'suite' || typeListe.genre === 'tableau' ? typeListe.de : probablement(probable.genre === 'liste' ? probable.de : undefined);
    // Une suite : parcourue à la demande ; les cibles le savent (src/ri/construire.ts).
    if (typeListe.genre === 'suite') this.resultat.bouclesDeSuite.add(boucle);
    this.resultat.types.set(boucle, typeVariable);
    if (boucle.deplacement) this.deplacement(boucle, contexte);

    this.portees.ouvrir();
    this.declarer(boucle.variable, boucle.ligne, typeVariable, boucle);
    const place: Place =
      contexte === 'vue'
        ? { genre: 'boucle', elements: this.elements.elementsDe(boucle.corps), formulaires: this.elements.formulairesDe(boucle.corps) }
        : parent;
    if (contexte === 'evenement') this.boucles++;
    else this.bouclesDeVue.push(boucle);
    this.bloc(boucle.corps, contexte, place);
    if (contexte === 'evenement') this.boucles--;
    else this.bouclesDeVue.pop();
    if (!boucle.carteGraphique) {
      const calcul = (nom: string) => {
        const origine = this.portees.chercher(nom)?.origine;
        return origine?.type === 'Variable' && origine.calcul && !origine.constante ? origine.valeur : undefined;
      };
      verifierBoucleQuiChange({ erreur: this.hote().erreur, changement: (a) => this.instruction(a, 'evenement', place) }, boucle, contexte === 'vue' ? { definition: calcul } : undefined);
    }
    // « pour chaque i de 1 a n sur la carte graphique : » : un noyau, qui attend son résultat (gpu.ts).
    if (boucle.carteGraphique && this.attenteDeCanal('pour chaque … sur la carte graphique', boucle.ligne)) {
      verifierBoucleCarteGraphique(this.hoteNoyau(), boucle);
      this.cadre.attente = true;
    }
    this.portees.fermer();

    this.boucleFermee.set(boucle.variable, boucle.ligne);
  }

  private evenement(evenement: Evenement, contexte: Contexte, place: Place): void {
    if (contexte === 'evenement') {
      this.erreur(
        'un événement ne se place pas dans un autre événement : écrivez-le dans la page, sous son élément.',
        evenement.ligne,
      );
    }

    let implicite: { nom: string; type: TypeValeur } | undefined;
    if (evenement.genre === 'arrierePlan' && (place.genre !== 'page' || this.pileBlocs.some((b) => b.plateforme === undefined))) {
      this.erreur('« en arriere plan : » s’écrit directement dans la page, hors de tout bloc et de toute boucle.', evenement.ligne);
    }
    if (evenement.genre === 'soumission') {
      this.soumission(evenement, place);
    } else if (evenement.genre === 'adresseVueWeb') {
      this.vueWebVisee(evenement, place);
    } else if (evenement.genre === 'fermetureFenetre') {
      const fenetre = this.fenetres.find((f) => f.nom === evenement.cible);
      if (!fenetre) this.erreur(`aucune fenêtre « ${evenement.cible} » dans cette page. Fenêtres : ${this.fenetres.map((f) => f.nom).join(', ') || 'aucune'}.`, evenement.ligne);
      else this.resultat.cibles.set(evenement, [fenetre.id]);
    } else if (evenement.genre === 'evenementSalon') {
      this.demandeUnServeur(`quand un evenement "${evenement.cible}" arrive`, evenement.ligne);
      if (place.genre === 'boucle' || this.pileBlocs.length > 0) this.erreur('« quand un evenement … arrive » s’écrit directement dans la page, hors de tout bloc et de toute boucle.', evenement.ligne);
      this.resultat.cibles.set(evenement, [evenement.cible ?? '']);
    } else if (evenement.genre === 'image' || evenement.genre === 'toucheScene') {
      // Les jeux (jeux.ts) : « a chaque image », « quand l'utilisateur touche "terrain" ».
      const jeu = this.jeux.evenement(evenement, { auPremierNiveau: place.genre === 'page' && this.pileBlocs.length === 0, dansUneBoucle: place.genre === 'boucle' });
      this.resultat.cibles.set(evenement, jeu.cibles);
      implicite = jeu.implicite;
    } else if (['touche', 'saisie', 'collage', 'pauseSaisie', 'bas', 'ordre', 'glisse'].includes(evenement.genre)) {
      this.evenementInteraction(evenement, place);
    } else if (evenement.cible !== undefined) {
      if (place.genre === 'boucle' && !place.elements.some((e) => vise(e, evenement.cible!))) {
        this.erreur(
          `« ${evenement.cible} » n’est pas dans cette boucle : un événement placé dans une boucle vise un élément de la même boucle.`,
          evenement.ligne,
        );
      } else {
        this.cible(evenement, evenement.cible, place.genre === 'boucle' ? place.elements : undefined);
      }
      if (evenement.genre === 'changement') verifierChangement(this.hote(), evenement, this.elements.parId((this.resultat.cibles.get(evenement) ?? [])[0] ?? '')?.noeud);
      // Un avatar se clique par son nom : c'est lui que le lecteur d'écran lit sur le bouton qu'il devient.
      if (evenement.genre === 'clic' && (this.resultat.cibles.get(evenement) ?? []).some((id) => {
        const vu = this.elements.parId(id);
        return vu?.noeud.element === 'avatar' && vu.nom === undefined;
      })) {
        this.erreur('un avatar se clique par son nom : écrivez avatar "…" avec nom "Ouvrir le profil", puis quand l\'utilisateur clique sur "Ouvrir le profil".', evenement.ligne);
      }
      // « bouton "Reprendre" vers "lecteur" » a déjà son clic : il mène à la page.
      const versUnePage = evenement.genre === 'clic' ? (this.resultat.cibles.get(evenement) ?? []).map((id) => this.elements.parId(id)?.noeud).find((n) => n?.element === 'bouton' && n.cible !== undefined) : undefined;
      if (versUnePage) {
        this.erreur(`le bouton « ${evenement.cible} » mène déjà à une page (vers "…") : retirez « vers », et écrivez rediriger vers "…" à la fin de l'événement.`, evenement.ligne);
      }
    }

    // Un événement dont l'élément n'est affiché qu'à une personne connectée
    // est gardé comme son élément.
    const ids = this.resultat.cibles.get(evenement) ?? [];
    const gardes = ids.map((id) => this.elementsGardes.get(id));
    const avant = this.garde;
    if (ids.length > 0 && gardes.every((g) => g !== undefined)) {
      this.garde = plusForte(avant, gardes.includes('connecte') ? 'connecte' : 'admin');
    }
    evenement.corps.forEach((action, index) => {
      if (action.type === 'Supposant' && !(['Requete', 'Suppression', 'Modification'] as const).some((type) => evenement.corps[index + 1]?.type === type)) {
        this.erreur('« en supposant que ça marche » demande une requête juste après : sinon il n’y a rien à défaire.', action.ligne);
      }
    });
    if (EVENEMENTS_DE_LA_PAGE.has(evenement.genre) && place.genre === 'boucle') this.ligneDeBoucleInconnue(evenement);
    const cadre = { ...this.cadre };
    this.cadre.evenement = evenement.genre;
    this.cadre.attente = false;
    // « change d'adresse » : « adresse » est la nouvelle adresse de la vue web, lisible dans l'événement seulement.
    this.portees.ouvrir();
    if (evenement.genre === 'adresseVueWeb') this.portees.declarerSymbole({ nom: 'adresse', ligne: evenement.ligne, type: TEXTE });
    // « ecart » dans « a chaque image », « point » dans « quand l'utilisateur touche "…" ».
    if (implicite) this.portees.declarerSymbole({ ...implicite, ligne: evenement.ligne });
    // « quand un evenement "tour" arrive » : « evenement » (la fiche reçue) et « expediteur » (qui l'envoie).
    if (evenement.genre === 'evenementSalon') {
      this.portees.declarerSymbole({ nom: 'evenement', ligne: evenement.ligne, type: INCONNU });
      this.portees.declarerSymbole({ nom: 'expediteur', ligne: evenement.ligne, type: TEXTE });
    }
    this.sousBloc(evenement.corps, 'evenement', place);
    this.portees.fermer();
    Object.assign(this.cadre, cadre);
    this.garde = avant;
  }

  /** « quand la page se charge » dans une boucle : il a lieu une fois pour la page, il n'y a pas de ligne à lire. */
  private ligneDeBoucleInconnue(evenement: Evenement): void {
    const dUneLigne = (nom: string, vus: Set<string>): boolean => {
      if (vus.has(nom)) return false;
      vus.add(nom);
      const origine = this.portees.chercher(nom)?.origine;
      return origine?.type === 'Boucle' || (origine?.type === 'Variable' && this.bouclesDeVue.length > 0 && !origine.constante && [...nomsDansUneValeur(origine.valeur)].some((lu) => dUneLigne(lu, vus)));
    };
    const lu = [...nomsDansUneValeur(evenement.corps)].find((nom) => dUneLigne(nom, new Set()));
    if (lu === undefined) return;
    this.erreur(`« ${EVENEMENTS_DE_LA_PAGE.get(evenement.genre)} » a lieu pour toute la page, pas pour une ligne : il ne connaît pas « ${lu} », qui change à chaque tour de la boucle. Mettez la ligne dans un composant, où chaque exemplaire a son propre événement, ou écrivez l'événement hors de la boucle.`, evenement.ligne);
  }

  /** « quand la vue web "service" change d'adresse » : une vue web de la page (ou de la boucle) porte ce nom. */
  private vueWebVisee(evenement: Evenement, place: Place): void {
    const nom = evenement.cible ?? '';
    const vues = (place.genre === 'boucle' ? place.elements : this.elements.elements).filter((e) => e.noeud.element === 'vueWeb' && e.nom === nom);
    if (vues.length === 0) {
      this.erreur(`aucune vue web ne s’appelle « ${nom} » dans cette page. Donnez-lui ce nom : vue web "https://…" avec description "…" et nom "${nom}".`, evenement.ligne);
      return;
    }
    this.resultat.cibles.set(evenement, vues.map((v) => v.id));
  }

  /** « quand le formulaire "message" est soumis » : le formulaire existe, et n'a qu'un événement. */
  private soumission(evenement: Evenement, place: Place): void {
    const nom = evenement.cible ?? '';
    const tous = this.elements.formulaires;
    const formulaire = (place.genre === 'boucle' ? place.formulaires : tous).find((f) => f.nom === nom);
    if (!formulaire) {
      this.soumissionPerdue = true;
      if (place.genre === 'boucle' && tous.some((f) => f.nom === nom)) {
        this.erreur(
          `« ${nom} » n’est pas dans cette boucle : un événement placé dans une boucle vise un formulaire de la même boucle.`,
          evenement.ligne,
        );
      } else if (tous.length === 0) {
        this.erreur(
          `le formulaire « ${nom} » n’existe pas dans cette page : créez-le avec formulaire "${nom}" : suivi de ses champs et d’un bouton.`,
          evenement.ligne,
        );
      } else {
        this.erreur(
          `le formulaire « ${nom} » n’existe pas dans cette page. Formulaires de la page : ${[...new Set(tous.map((f) => f.nom))].join(', ')}.`,
          evenement.ligne,
        );
      }
      return;
    }
    const deja = this.soumissions.get(formulaire.id);
    if (deja !== undefined) {
      this.erreur(
        `le formulaire « ${nom} » a déjà son événement « est soumis » (ligne ${deja}) : réunissez les deux dans le même événement.`,
        evenement.ligne,
      );
      return;
    }
    this.soumissions.set(formulaire.id, evenement.ligne);
    this.resultat.cibles.set(evenement, [formulaire.id]);
  }

  /**
   * « se connecter avec champ "email" et champ "mot de passe" » : deux
   * champs de la page, différents. Le mot de passe ne vit que dans son champ.
   */
  private connexion(connexion: Connexion): void {
    const champs = [connexion.email, connexion.motDePasse];
    for (const champ of champs) this.typeDe(champ);
    // Deux champs où l'on écrit : pas une case à cocher, un choix ni une liste déroulante.
    const sortes = champs.map((c) => (c.type === 'Champ' ? this.sorteDuChamp(c) : undefined));
    if (champs.some((c) => c.type !== 'Champ') || sortes.some((s) => s === 'case' || s === 'choix' || s === 'liste')) {
      this.erreur(
        '« se connecter » attend deux champs de la page : se connecter avec champ "email" et champ "mot de passe"',
        connexion.ligne,
      );
      return;
    }
    const [email, motDePasse] = champs.map((c) => this.resultat.champs.get(c));
    if (email !== undefined && email === motDePasse) {
      this.erreur('« se connecter » attend deux champs différents : l’email, puis le mot de passe.', connexion.ligne);
    }
  }

  /** La connexion passe par le serveur du même fichier (packs Astratra) : il en faut un. */
  private demandeUnServeur(nom: string, ligne: number): void {
    if (this.liens.serveur !== undefined || [...this.liens.sources.values()].some((i) => i.source.session)) return;
    this.erreur(
      `« ${nom} » demande un serveur dans le même fichier : la connexion passe par ses packs Astratra. Ajoutez un bloc serveur "…" :`,
      ligne,
    );
  }

  private comparaison(test: Test): void {
    const avant = this.lecturePermise;
    this.lecturePermise = false;
    try { this.laComparaison(test); } finally { this.lecturePermise = avant; }
  }

  private laComparaison(test: Test): void {
    // « la dictee est possible » : pareil pour deux variables « dictee » et « possible ».
    if (test.type === 'Comparaison' && test.gauche.type === 'ValeurVoix' && test.gauche.etat === 'dicteePossible' && this.portees.chercher('dictee')) {
      const { ligne } = test.gauche;
      Object.assign(test, { gauche: { type: 'Reference', nom: 'dictee', ligne }, operateur: test.operateur === 'faux' ? 'different' : 'egal', droite: { type: 'Reference', nom: 'possible', ligne }, seule: undefined });
    }
    // « langue est automatique » : deux variables du programme qui portent ces noms se comparent entre elles, comme les autres.
    if (test.type === 'Comparaison' && test.gauche.type === 'LangueAutomatique' && (this.portees.chercher('langue') || this.portees.chercher('automatique'))) {
      const { ligne } = test.gauche;
      Object.assign(test, { gauche: { type: 'Reference', nom: 'langue', ligne }, operateur: test.operateur === 'faux' ? 'different' : 'egal', droite: { type: 'Reference', nom: 'automatique', ligne } });
    }
    // « … et … », « … ou … » : chaque morceau est vérifié.
    if (test.type === 'Combinaison') {
      this.comparaison(test.gauche);
      // « c est different de rien et c.nom … » : à droite d'un « et », ce que la gauche a vérifié vaut.
      const gauche = sureteDuTest(test.gauche);
      this.surs.push(new Map((test.operateur === 'et' ? gauche.vrai : gauche.faux).map((n) => [n, true])));
      this.comparaison(test.droite);
      this.surs.pop();
      return;
    }
    // « contact est en ligne » : une fiche se reconnaît à son identifiant.
    if (test.enLigne && this.typeDe(test.gauche).genre === 'donnee') test.gauche = { type: 'AccesChamp', objet: test.gauche, champ: 'id', ligne: test.ligne };
    const gaucheEcrit = estCalculEcrit(test.gauche);
    const droiteEcrite = test.droite !== undefined && estCalculEcrit(test.droite);
    let gauche = gaucheEcrit ? NOMBRE : this.typeDe(test.gauche);
    let droite = test.droite ? (droiteEcrite ? NOMBRE : this.typeDe(test.droite)) : INCONNU;
    if (test.operateur === 'equivalente' && test.droite) {
      if (gaucheEcrit) gauche = this.typeDe(test.gauche);
      if (droiteEcrite) droite = this.typeDe(test.droite);
      analyserEquivalenceSymbolique(this.hoteSymbolique(), test.gauche, gauche, test.droite, droite, test.ligne);
      return;
    }
    if (test.droite && comparaisonsDecimales.has(test.operateur) && (gauche.genre === 'decimal' || droite.genre === 'decimal')) {
      if (gaucheEcrit) gauche = this.versLaCase(test.gauche, DECIMAL, (e) => { test.gauche = e; });
      if (droiteEcrite) droite = this.versLaCase(test.droite, DECIMAL, (e) => { test.droite = e; });
      if (!compatibles(gauche, droite)) this.erreur(gauche.genre === 'nombre' || droite.genre === 'nombre' ? MELANGE_DECIMAL : `on ne peut pas comparer ${decrireType(gauche)} et ${decrireType(droite)}.`, test.ligne);
      else if (test.droite.type !== 'Rien' && test.gauche.type !== 'Rien') this.resultat.comparaisonsExactes.set(test, 'comparerDecimaux');
      return;
    }
    if (gauche.genre === 'octets' && droite.genre === 'octets' && (test.operateur === 'egal' || test.operateur === 'different')) {
      this.resultat.comparaisonsExactes.set(test, 'comparerOctets');
    }
    if (gaucheEcrit) gauche = this.typeDe(test.gauche);
    if (test.droite && droiteEcrite) droite = this.typeDe(test.droite);

    switch (test.operateur) {
      case 'dans':
        if (estConnu(droite) && droite.genre !== 'liste') {
          this.erreur(`« est dans » cherche dans une liste ; cette valeur est ${decrireType(droite)}.`, test.ligne);
        } else if (droite.genre === 'liste' && estConnu(droite.de) && !compatibles(gauche, droite.de)) {
          this.erreur(`on ne peut pas chercher ${decrireType(gauche)} dans ${decrireListe(droite)}.`, test.ligne);
        }
        return;

      case 'egal':
      case 'different':
        if (!compatibles(gauche, droite)) {
          this.erreur(
            `on ne peut pas comparer ${decrireType(gauche)} et ${decrireType(droite)}.`,
            test.ligne,
          );
        }
        return;

      case 'vide':
        if (estConnu(gauche) && gauche.genre !== 'texte' && gauche.genre !== 'liste') {
          this.erreur(
            `${decrire(test.gauche)} est ${decrireType(gauche)} ; « est vide » s'applique à un texte ou à une liste.`,
            test.ligne,
          );
        }
        return;

      // « produit est rien » : toute variable peut ne pas encore avoir de valeur.
      case 'rien':
        return;

      case 'commencePar':
      case 'finitPar':
        if (estConnu(gauche) && gauche.genre !== 'texte') {
          this.erreur(`${decrire(test.gauche)} est ${decrireType(gauche)} ; « ${test.operateur === 'commencePar' ? 'commence par' : 'finit par'} » s'applique à un texte.`, test.ligne);
        }
        return;

      // « panier contient "Livre" », « nom contient "Liv" » : une liste ou un texte.
      case 'contient':
        if (estConnu(gauche) && gauche.genre !== 'texte' && gauche.genre !== 'liste') {
          this.erreur(`${decrire(test.gauche)} est ${decrireType(gauche)} ; « contient » s'applique à un texte ou à une liste.`, test.ligne);
        }
        return;

      case 'vrai':
      case 'faux':
        if (estConnu(gauche) && gauche.genre !== 'booleen' && test.seule) {
          // « si prix : » : seule, une valeur doit être vrai ou faux.
          this.erreur(
            `${decrire(test.gauche)} est ${decrireType(gauche)} : une valeur seule comme condition doit être vrai ou faux. Écrivez une comparaison, par exemple « ${nomExpression(test.gauche)} est egal a … ».`,
            test.ligne,
          );
        } else if (estConnu(gauche) && gauche.genre !== 'booleen') {
          this.erreur(
            `${decrire(test.gauche)} est ${decrireType(gauche)} ; « est ${test.operateur} » attend vrai ou faux.`,
            test.ligne,
          );
        }
        return;

      default: {
        // Deux dates (« 2026-11-01 ») se comparent comme leurs textes : « jour est superieur a debut ».
        const dates = ([[test.gauche, leProbable(gauche)], [test.droite, leProbable(droite)]] as const).filter(([e, t]) => e !== undefined && (this.estExpressionDate(e) || (t.genre === 'texte' && t.date !== undefined)));
        if (dates.length > 0 && [gauche, droite].every((t) => !estConnu(t) || t.genre === 'texte')) {
          // Une date d'une source peut être un instant, dans n'importe quel fuseau : l'ordre se calcule, il ne se lit pas.
          if (dates.some(([, t]) => t.genre === 'texte' && t.date === 'instant')) this.resultat.comparaisonsExactes.set(test, 'comparerDates');
          return;
        }
        const instant = estConnu(gauche) && estConnu(droite) ? dates.find(([, t]) => t.genre === 'texte' && t.date === 'instant') : undefined;
        if (instant) {
          this.erreur(`${decrire(instant[0]!)} est une date ; « ${NOMS_OPERATEURS[test.operateur]} » attend aussi une date de l'autre côté (« maintenant », « aujourd'hui », un autre champ date).`, test.ligne);
          return;
        }
        for (const [expression, type] of [
          [test.gauche, gauche],
          [test.droite, droite],
        ] as const) {
          if (expression && estConnu(type) && type.genre !== 'nombre') {
            this.erreur(
              `${decrire(expression)} est ${decrireType(type)} ; « ${NOMS_OPERATEURS[test.operateur]} » compare des nombres.`,
              test.ligne,
            );
          }
        }
        // « d est plus grand que 2 secondes » : des mesures de même sorte, et « 5 metres » plutôt que « 5 ».
        const ug = dimensionDe(gauche);
        const ud = dimensionDe(droite);
        if (ug && ud && !memesDimensions(ug, ud)) this.erreur(`on ne peut pas comparer ${decrireDimension(ug)} et ${decrireDimension(ud)}.`, test.ligne);
        const seul = ug && !ud ? test.droite : ud && !ug ? test.gauche : undefined;
        if (seul && nombreSansUnite(seul)) this.erreur(`${nombreEcritTel(seul)} n'a pas d'unité, et l'autre côté de « ${NOMS_OPERATEURS[test.operateur]} » est ${decrireDimension(ug ?? ud)} : écrivez son unité, par exemple ${(seul as { valeur: number }).valeur} ${motDeLUnite((ug ?? ud)!)}.`, test.ligne);
      }
    }
  }

  /** Une date : « aujourd'hui », « … moins 7 jours », une variable ou un calcul qui en contient une, un champ « date » du serveur. */
  private estExpressionDate(expression: Expression): boolean {
    if (expression.type === 'DateDuJour' || expression.type === 'DateDecalee') return true;
    if (expression.type === 'Reference') return this.estUneDate(expression.nom);
    if (expression.type === 'AccesChamp' && expression.objet.type === 'Reference') return this.estChampDate(expression.objet.nom, expression.champ);
    // « champ "Naissance" » d'un « champ date "Naissance" » : la saisie est une date (texte ISO).
    if (expression.type === 'Champ') return this.sorteDuChamp(expression) === 'date';
    return false;
  }

  /** Les versions d'autres langues d'un texte lisent les mêmes variables que lui. */
  private versionsLues(texte: LitteralChaine): void {
    for (const version of texte.versions ?? []) this.interpolations({ type: 'Chaine', parties: version.parties, ligne: version.ligne });
    for (const parties of this.resultat.langues.traductions.get(texteSource(texte.parties))?.values() ?? []) {
      this.interpolations({ type: 'Chaine', parties, ligne: texte.ligne });
    }
  }

  /** Vrai le temps d'analyser « calcul proches = les N plus proches … » au premier niveau d'une page. */
  private rechercheSensPermise = false;

  /** « les 5 plus proches de "…" parmi article » dans une page : la route qui lit la donnée, et le type rendu. */
  private plusProches(expression: PlusProches): TypeValeur {
    const permise = this.rechercheSensPermise;
    this.rechercheSensPermise = false;
    this.typeDe(expression.texte);
    const liste: TypeValeur = { genre: 'liste', de: { genre: 'donnee', nom: expression.donnee } };
    if (!permise) {
      this.erreur(`« les ${expression.nombre} plus proches » s’écrit dans un calcul de la page : calcul proches = les ${expression.nombre} plus proches de "…" parmi ${expression.donnee}.`, expression.ligne);
      return liste;
    }
    const refusNombre = refusNombreProches(expression.nombre);
    if (refusNombre) this.erreur(refusNombre, expression.ligne);
    const serveur = (this.liens.serveursSens ?? []).find((s) => s.donnees.some((d) => d.nom === expression.donnee && !d.comptes));
    if (!serveur) {
      const toutes = (this.liens.serveursSens ?? []).flatMap((s) => s.donnees);
      this.erreur(refusDonneeProches(expression.nombre, expression.donnee, toutes) ?? `la donnée « ${expression.donnee} » n’existe pas.`, expression.ligne);
      return liste;
    }
    const refusDonnee = refusDonneeProches(expression.nombre, expression.donnee, serveur.donnees);
    if (refusDonnee) {
      this.erreur(refusDonnee, expression.ligne);
      return liste;
    }
    const route = routeQuiLit(serveur, expression.donnee);
    if (route === undefined) this.erreur(`« les ${expression.nombre} plus proches … parmi ${expression.donnee} » : aucune route du serveur "${serveur.nom}" ne lit « ${expression.donnee} » ; écrivez-en une (route "${expression.donnee}s" : … peut lire ${expression.donnee}).`, expression.ligne);
    else this.resultat.recherchesSens.set(expression, route);
    return liste;
  }

  /** Les valeurs d'une action où un fichier peut se lire : tout le reste (une condition, un choix, une fonction) se recalcule, ou ne se calcule pas toujours. */
  private lecturePermise = false;

  private typeDe(expression: Expression): TypeValeur {
    if (!this.lecturePermise || VALEURS_QUI_LISENT.has(expression.type)) return this.typeDeLaValeur(expression);
    this.lecturePermise = false;
    try { return this.typeDeLaValeur(expression); } finally { this.lecturePermise = true; }
  }

  private typeDeLaValeur(expression: Expression): TypeValeur {
    switch (expression.type) {
      case 'PlusProches':
        return this.plusProches(expression);
      case 'Chaine':
        if ([expression.parties, ...(expression.versions?.map((v) => v.parties) ?? [])].some((parties) => parties.some((p) => p.type === 'accent')) && !['titre', 'soustitre', 'texte'].includes(this.elementEnCours ?? '')) {
          this.erreur('accent s’emploie seulement dans un titre, un soustitre ou un texte.', expression.ligne);
        }
        this.interpolations(expression);
        this.versionsLues(expression);
        return TEXTE;
      case 'Nombre':
        // Au-delà de 9 007 199 254 740 991, un nombre entier n'est plus gardé au chiffre près.
        if (Number.isInteger(expression.valeur) && !Number.isSafeInteger(expression.valeur)) {
          this.avertissement('ce nombre est trop grand pour être gardé au chiffre près (au-delà de 9 007 199 254 740 991) : ses derniers chiffres seront arrondis. Pour un numéro, écrivez un texte entre guillemets.', expression.ligne);
        }
        return NOMBRE;
      case 'Mesure':
        return nombreEn(mesureEcrite(expression.unite).dimension);
      case 'CanalVide':
        return { genre: 'canal', de: INCONNU };
      // L'embarqué : « bouton est appuye » (un booléen), « tension de sonde » (des volts), « liste de nombres de 60 au plus ».
      case 'ValeurBroche':
        // Les messages sont ceux de src/analyse/embarque.ts (comptés là par le catalogue).
        return typeValeurBroche(expression, this.erreur.bind(this));
      case 'ListeBornee':
        return { genre: 'liste', de: expression.de === 'booleen' ? BOOLEEN : expression.de === 'texte' ? TEXTE : expression.de === 'entier' ? { genre: 'nombre', entier: true } : expression.unite ? { genre: 'nombre', unite: mesureEcrite(expression.unite).dimension } : NOMBRE };
      // « etat », « aucune commande depuis 500 millisecondes » (src/analyse/ros.ts).
      case 'ValeurRos':
        return typeValeurRos(expression, (e) => this.typeDe(e), this.erreur.bind(this));
      // « meteo.temperature() » : ce que rend la fonction du pilote.
      case 'AppelPilote':
        return typeAppelPilote(expression, expression.arguments.map((a) => this.typeDe(a)), this.erreur.bind(this));
      case 'Booleen':
        return BOOLEEN;
      case 'Liste': {
        if (expression.virgulesCollees) {
          this.avertissement('dans cette liste, une virgule collée entre deux chiffres fait un nombre à virgule : [3,1,2] contient 3,1 et 2. Pour des nombres séparés, mettez une espace après chaque virgule : [3, 1, 2].', expression.ligne);
        }
        const types = expression.elements.map((e) => this.typeDe(e));
        // Une liste garde un seul genre de valeur : « somme de », « trier » et l'affichage comptent dessus.
        const genres = [...new Set(types.filter(estConnu).map((type) => type.genre))];
        if (genres.length > 1) {
          const premier = types.find(estConnu)!;
          const autre = types.find((type) => estConnu(type) && type.genre !== premier.genre)!;
          this.avertissement(`cette liste mélange ${decrireType(premier)} et ${decrireType(autre)} : une liste garde un seul genre de valeur, le calcul ou le tri d’une liste mêlée donne un résultat inattendu. Pour ranger des valeurs différentes ensemble, écrivez une fiche.`, expression.ligne);
        }
        return listeDe(types[0] ?? INCONNU);
      }
      case 'Reference': {
        const langue = this.valeurDeLangue(expression.nom);
        if (langue !== undefined) {
          this.resultat.referencesLangue.set(expression, langue);
          return TEXTE;
        }
        // « vide » : une forme sans champ, écrite par son nom.
        if (!this.portees.chercher(expression.nom) && this.resultat.formes.has(expression.nom)) {
          const general = this.resultat.typesDeclares.get(this.resultat.formes.get(expression.nom)!) as Extract<TypeValeur, { genre: 'fiche' }>;
          const forme = general.formes!.find((f) => f.nom === expression.nom)!;
          if (forme.champs.length > 0) this.erreur(`la forme « ${expression.nom} » a des champs : on l'écrit avec eux (${expression.nom} avec ${forme.champs.map((c) => `${c.nom} …`).join(' et ')}).`, expression.ligne);
          this.resultat.valeursDeFormes.set(expression, expression.nom);
          return { ...general, forme: expression.nom };
        }
        // « double » sans parenthèses : la fonction elle-même, passée comme valeur.
        if (!this.portees.chercher(expression.nom)) {
          const fonction = this.fonctions.get(expression.nom);
          if (fonction) {
            this.resultat.referencesFonctions.add(expression);
            return { genre: 'fonction', parametres: fonction.definition.parametres.map((_, i) => fonction.types?.[i] ?? INCONNU), retour: fonction.retour };
          }
          if (this.resultat.fonctionsActions.has(expression.nom)) {
            this.erreur(`« ${expression.nom} » fait des actions sans rendre de valeur : elle ne se passe pas comme une valeur. Une fonction passée à une autre rend une valeur (rendre …).`, expression.ligne);
            return INCONNU;
          }
        }
        return this.variable(expression.nom, expression.ligne)?.type ?? INCONNU;
      }
      case 'FonctionAnonyme':
        return this.fonctionAnonyme(expression);
      case 'OperationSysteme': {
        const mot = { fichiers: 'fichiers du dossier', existe: 'le fichier … existe', environnement: 'environnement', lignes: 'lignes du fichier' }[expression.operation];
        if (!this.dansProgramme) this.erreur(`« ${mot} » s'écrit dans le bloc « programme : » (humalis compile … --cible programme) : une page n'a ni fichiers ni environnement.`, expression.ligne);
        const type = this.typeDe(expression.argument);
        if (estConnu(type) && type.genre !== 'texte') this.erreur(`« ${mot} » attend ${expression.operation === 'environnement' ? 'le nom de la variable' : 'un chemin'} en texte ; ${decrire(expression.argument)} est ${decrireType(type)}.`, expression.ligne);
        if (expression.operation === 'lignes') return { genre: 'suite', de: TEXTE };
        return expression.operation === 'fichiers' ? listeDe(TEXTE) : expression.operation === 'existe' ? BOOLEEN : TEXTE;
      }
      case 'ListeAvecFonction':
        return this.listeAvecFonction(expression);
      case 'Calcul':
        return this.calcul(expression);
      case 'AccesChamp':
        return this.accesChamp(expression);
      case 'Rien':
        // « rien » : pas encore de valeur. Le type viendra de ce que la variable reçoit (une requête).
        return INCONNU;
      // « "Lecture" si lecture sinon "Pause" » : la condition est vérifiée, et les deux valeurs ont le même type.
      case 'ValeurAuChoix': {
        this.comparaison(expression.test);
        const alors = this.typeDe(expression.alors);
        const sinon = this.typeDe(expression.sinon);
        if (estConnu(alors) && estConnu(sinon) && alors.genre !== sinon.genre) {
          const montrer = (e: Expression): string => {
            if (e.type === 'Chaine' && e.parties.every((p) => p.type === 'texte')) return `« "${e.parties.map((p) => (p as { valeur: string }).valeur).join('')}" »`;
            if (e.type === 'Nombre') return `« ${String(e.valeur).replace('.', ',')} »`;
            return decrire(e);
          };
          this.erreur(`les deux valeurs d’un choix ont le même type : ${montrer(expression.alors)} est ${decrireType(alors)}, ${montrer(expression.sinon)} ${decrireType(sinon)}.`, expression.ligne);
        }
        return estConnu(alors) ? alors : sinon;
      }
      // Ces valeurs ne s'écrivent que sur le serveur (une tâche, une action, un message reçu).
      case 'ValeurDeSecours':
      case 'TableLue':
      case 'TexteServeur':
      case 'Horodatage':
      case 'TexteCoupe':
      case 'FichierTexte':
      case 'TexteAvant':
        this.erreur(`${DECRIRE_VALEUR_SERVEUR[expression.type]} s’écrit sur le serveur (une tâche, une action ou un message reçu), pas dans une page.`, expression.ligne);
        return INCONNU;
      case 'Appel':
        return this.appel(expression);
      case 'Agregat': {
        const type = this.typeDe(expression.liste);
        // « somme de ventes.prix » : le calcul se fait sur la colonne du tableau (tableaux.ts).
        const surColonne = analyserAgregatDeColonne(this.hoteTableaux(), expression, expression.operation, expression.liste);
        if (surColonne) return surColonne;
        if (type.genre === 'liste' && type.de.genre === 'decimal') {
          this.resultat.listesDecimales.add(expression);
          return DECIMAL;
        }
        const mot = `« ${expression.operation} de »`;
        if (estConnu(type) && (type.genre !== 'liste' || (estConnu(type.de) && type.de.genre !== 'nombre'))) {
          this.erreur(
            `${mot} calcule sur une liste de nombres ; ${decrire(expression.liste)} est ${type.genre === 'liste' ? decrireListe(type) : decrireType(type)}.`,
            expression.ligne,
          );
        }
        return NOMBRE;
      }
      case 'Filtre':
      case 'Tri':
      case 'Premier':
      case 'Premiers':
      case 'Groupement':
        return this.operationDeListe(expression);
      case 'OperationTableau':
        return analyserOperationTableau(this.hoteTableaux(), expression);
      case 'OperationOptim':
        if (this.fonctionOuverte) this.resultat.fonctionsQuiAttendent.add(this.fonctionOuverte.info.definition.nom);
        if (this.contexteActuel === 'evenement') this.cadre.attente = true;
        return analyserOperationOptim(this.hoteOptim(), expression);
      case 'OperationSymbolique':
        // « infini » n'est la constante symbolique que si le programme n'a pas de variable de ce nom : un programme
        // écrit avant le calcul symbolique (« variable infini = 1 / zero ») garde le sens de sa variable.
        if (expression.operation === 'infini' && this.portees.chercher('infini')) {
          const reference = expression as unknown as { type: string; nom: string; ligne: number; operation?: string };
          reference.type = 'Reference';
          reference.nom = 'infini';
          delete reference.operation;
          return this.typeDe(expression);
        }
        return analyserOperationSymbolique(this.hoteSymbolique(), expression);
      case 'SommeOptim':
      case 'AccesDecisionOptim':
        return NOMBRE;
      case 'OperationTexte':
      case 'Remplacement': {
        const valeurs = expression.type === 'OperationTexte' ? [expression.valeur] : [expression.cherche, expression.remplace, expression.dans];
        const mot = expression.type === 'OperationTexte' ? `« ${expression.operation} de »` : '« remplacer »';
        for (const valeur of valeurs) {
          const type = this.typeDe(valeur);
          if (estConnu(type) && type.genre !== 'texte') this.erreur(`${mot} attend un texte ; ${decrire(valeur)} est ${decrireType(type)}.`, expression.ligne);
        }
        return expression.type === 'OperationTexte' && expression.operation === 'longueur' ? NOMBRE : TEXTE;
      }
      case 'DateDuJour':
        return TEXTE;
      case 'DateDecalee':
      case 'JoursEntre': {
        const dates = expression.type === 'DateDecalee' ? [expression.date] : [expression.debut, expression.fin];
        for (const date of dates) {
          const type = this.typeDe(date);
          if (estConnu(type) && type.genre !== 'texte') this.erreur(`une date s'écrit comme « aujourd'hui » ou « 2026-11-07 » ; ${decrire(date)} est ${decrireType(type)}.`, expression.ligne);
        }
        if (expression.type === 'DateDecalee') {
          if (expression.unite === 'heures' || expression.unite === 'minutes') {
            this.erreur(`« ${expression.signe > 0 ? 'plus' : 'moins'} … ${expression.unite} » donne un moment précis, qui se calcule sur le serveur (dans « quand … est cree : », une action ou une tâche). Dans une page, on décale une date de jours, de semaines ou de mois.`, expression.ligne);
          }
          const nombre = this.typeDe(expression.nombre);
          if (estConnu(nombre) && nombre.genre !== 'nombre') this.erreur(`« ${expression.signe > 0 ? 'plus' : 'moins'} … ${expression.unite} » attend un nombre ; ${decrire(expression.nombre)} est ${decrireType(nombre)}.`, expression.ligne);
          return TEXTE;
        }
        return NOMBRE;
      }
      case 'TestValeur':
        this.comparaison(expression.test);
        return BOOLEEN;
      // « pour chaque n de 1 a 3 » : une liste d'entiers ; ses bornes sont des nombres.
      case 'Intervalle': {
        for (const borne of [expression.debut, expression.fin]) {
          const type = this.typeDe(borne);
          if (estConnu(type) && type.genre !== 'nombre') this.erreur(`« de … a … » va d'un nombre à un autre ; ${decrire(borne)} est ${decrireType(type)}.`, expression.ligne);
        }
        return { genre: 'liste', de: NOMBRE };
      }
      case 'OperationGeneraliste':
        return this.operationGeneraliste(expression);
      // « element 3 de nombres » : un élément de la liste, lu à sa position (la première est 1).
      case 'ElementDe': {
        const liste = this.typeDe(expression.liste);
        if (estTuple(liste)) {
          const champ = liste.champs[positionTuple(expression.position, liste.champs.length) - 1];
          if (!champ) {
            this.erreur(`la position dans un tuple doit être un nombre entier écrit entre 1 et ${liste.champs.length}.`, expression.ligne);
            return INCONNU;
          }
          this.resultat.champsDeTuple.set(expression, champ.nom);
          return champ.type;
        }
        const position = this.typeDe(expression.position);
        if (estConnu(position) && position.genre !== 'nombre') this.erreur(`« element … de » attend une position en nombre (element 1 de nombres) ; ${decrire(expression.position)} est ${decrireType(position)}.`, expression.ligne);
        if (liste.genre === 'octets') {
          this.resultat.lecturesOctets.add(expression);
          return NOMBRE;
        }
        if (expression.position.type === 'Nombre' && (!Number.isInteger(expression.position.valeur) || expression.position.valeur < 1)) this.erreur(`« element ${expression.position.valeur} de » : la position est un nombre entier, à partir de 1 (element 1 de nombres est le premier).`, expression.ligne);
        if (estConnu(liste) && liste.genre !== 'liste') {
          this.erreur(`« element … de » lit une liste ; ${decrire(expression.liste)} est ${decrireType(liste)}.`, expression.ligne);
          return INCONNU;
        }
        return liste.genre === 'liste' ? liste.de : INCONNU;
      }
      // « liste de 10 fois 0 » : une liste de n fois la même valeur.
      case 'ListeRepetee': {
        const nombre = this.typeDe(expression.nombre);
        if (estConnu(nombre) && nombre.genre !== 'nombre') this.erreur(`« liste de … fois » attend un nombre d'éléments (liste de 10 fois 0) ; ${decrire(expression.nombre)} est ${decrireType(nombre)}.`, expression.ligne);
        if (expression.nombre.type === 'Nombre' && (!Number.isInteger(expression.nombre.valeur) || expression.nombre.valeur < 0)) this.erreur(`« liste de ${expression.nombre.valeur} fois » : le nombre d'éléments est un entier, zéro ou plus.`, expression.ligne);
        return { genre: 'liste', de: this.typeDe(expression.valeur) };
      }
      // « racine de x », « reste de a par b », « quotient de a par b ».
      case 'OperationNombre': {
        const typePremier = this.typeDe(expression.valeur);
        if (expression.operation === 'racine' && typePremier.genre === 'formule') {
          this.resultat.symbolique.typesNoeuds.set(expression.valeur, typePremier);
          this.resultat.symbolique.expressionsFormules.add(expression);
          return FORMULE;
        }
        const valeurs = [
          [expression.valeur, typePremier] as const,
          ...(expression.diviseur ? [[expression.diviseur, this.typeDe(expression.diviseur)] as const] : []),
        ];
        for (const [valeur, type] of valeurs) {
          if (estConnu(type) && type.genre !== 'nombre') this.erreur(`« ${expression.operation} de » attend un nombre ; ${decrire(valeur)} est ${decrireType(type)}.`, expression.ligne);
        }
        if (expression.diviseur?.type === 'Nombre' && expression.diviseur.valeur === 0) this.erreur(`« ${expression.operation} de … par 0 » : on ne divise pas par zéro.`, expression.ligne);
        if (expression.operation === 'racine' && expression.valeur.type === 'Nombre' && expression.valeur.valeur < 0) this.erreur(`« racine de ${expression.valeur.valeur} » : un nombre négatif n'a pas de racine.`, expression.ligne);
        return NOMBRE;
      }
      case 'Arrondi':
      case 'Hasard': {
        const valeurs = expression.type === 'Arrondi' ? [expression.valeur] : [expression.minimum, expression.maximum];
        for (const valeur of valeurs) {
          const type = this.typeDe(valeur);
          if (estConnu(type) && type.genre !== 'nombre') {
            this.erreur(`« ${expression.type === 'Arrondi' ? 'arrondi de' : 'hasard entre'} » attend un nombre ; ${decrire(valeur)} est ${decrireType(type)}.`, expression.ligne);
          }
        }
        return NOMBRE;
      }
      case 'Fiche': {
        const champs: { nom: string; type: TypeValeur; date?: true }[] = [];
        for (const champ of expression.champs) {
          if (champs.some((c) => c.nom === champ.nom)) {
            this.erreur(`le champ « ${champ.nom} » est donné deux fois dans cette fiche.`, champ.ligne);
            continue;
          }
          // Une date recopiée dans une fiche garde son format français à l'affichage. Un champ d'un rôle emballe sa valeur.
          const declare = expression.modele !== undefined ? this.resultat.typesDeclares.get(expression.modele) : undefined;
          const attendu = declare?.genre === 'fiche' && !declare.formes ? declare.champs.find((c) => c.nom === champ.nom)?.type : undefined;
          const typeDuChamp = this.versLaCase(champ.valeur, attendu, (e) => {
            champ.valeur = e;
          });
          champs.push({ nom: champ.nom, type: typeDuChamp, ...(this.estExpressionDate(champ.valeur) ? { date: true as const } : {}) });
        }
        if (expression.modele !== undefined) {
          if (this.resultat.formes.has(expression.modele)) this.resultat.valeursDeFormes.set(expression, expression.modele);
          return this.ficheDuType(expression.modele, champs, expression.ligne);
        }
        return { genre: 'fiche', champs, ...(expression.tuple ? { tuple: true as const } : {}) };
      }
      case 'EtatRequete':
        this.usagesEtat.push({ nom: expression.variable, ligne: expression.ligne, mot: `est ${expression.etat === 'introuvable' ? '' : 'en '}${expression.etat}` });
        return BOOLEEN;
      case 'ErreurRequete':
        this.usagesEtat.push({ nom: expression.variable, ligne: expression.ligne, mot: 'erreur de' });
        return TEXTE;
      case 'MouvementReduit':
      case 'ThemeSombre':
      case 'ThemeAutomatique':
        return BOOLEEN;
      case 'HorsLigne':
        this.sansPagesGardees('hors ligne', expression.ligne);
        return BOOLEEN;
      case 'DerniereLecture':
        this.sansPagesGardees('derniere lecture', expression.ligne);
        return TEXTE;
      case 'LangueAutomatique':
        if (languesActives.size === 0) this.sansBlocLangues('langue', expression.ligne);
        return BOOLEEN;
      // « l'experience "connexion" » : le nom de la variante tirée.
      case 'VarianteExperience':
        return TEXTE;
      case 'JetonVerification':
        this.jetonsVerification.push(expression.ligne);
        return TEXTE;
      case 'AdresseSource':
        if (!this.liens.sources.has(expression.source)) this.erreur(`aucune source « ${expression.source} ». Sources : ${[...this.liens.sources.keys()].join(', ') || 'aucune'}.${proposerNom(expression.source, this.liens.sources.keys())}`, expression.ligne);
        return TEXTE;
      case 'ValeurSalon':
        return this.valeurSalon(expression);
      case 'ValeurVoix':
        this.valeurVoix(expression);
        return BOOLEEN;
      case 'ValeurJeu':
        return this.jeux.valeur(expression, { contexte: this.contexteActuel, dansFonction: this.fonctionOuverte !== undefined });
      case 'SurCarteGraphique':
        // « … sur la carte graphique » : un calcul qui attend son résultat (gpu.ts).
        if (this.attenteDeCanal('… sur la carte graphique', expression.ligne)) {
          verifierCarteGraphique(this.hoteNoyau(), expression, (e) => this.typeDe(e));
          this.cadre.attente = true;
        }
        return this.typeDe(expression.valeur);
      case 'EtatUtilisateur':
        this.litLaSession = true;
        this.demandeUnServeur(`utilisateur est ${expression.etat.replace(/^role:/, '')}`, expression.ligne);
        return BOOLEEN;
      case 'Compte': {
        const type = this.typeDe(expression.liste);
        const lignes = analyserLectureDeTableau(this.hoteTableaux(), expression, type);
        if (lignes) return lignes;
        if (type.genre === 'octets') {
          this.resultat.lecturesOctets.add(expression);
          return NOMBRE;
        }
        if (estConnu(type) && type.genre !== 'liste') {
          this.erreur(
            `${decrire(expression.liste)} est ${decrireType(type)} ; « nombre de » compte les éléments d’une liste.`,
            expression.ligne,
          );
        }
        return NOMBRE;
      }
      case 'Champ': {
        const resolution = this.resoudreChamp(expression.nom);
        if ('ids' in resolution) {
          this.resultat.champs.set(expression, resolution.ids[0]);
          const boucle = this.elements.boucleDe(resolution.ids[0]);
          if (boucle?.type === 'Boucle' && !this.bouclesDeVue.includes(boucle)) {
            this.erreur(`le champ « ${expression.nom} » est dans un « pour chaque » : chaque ligne a le sien. Lisez-le dans la boucle (ligne ${ligneLocale(boucle.ligne)}), ou gardez sa valeur dans une variable de la page.`, expression.ligne);
          }
        } else {
          this.erreur(
            `aucun champ « ${expression.nom} » dans la page « ${this.page.nom} ».${proposerNom(expression.nom, this.elements.elements.filter((e) => e.noeud.element === 'champ').flatMap((e) => [e.nom, e.libelle].filter((nom): nom is string => nom !== undefined)))}`,
            expression.ligne,
          );
        }
        // Un champ nombre vaut un nombre, une case à cocher vrai ou faux, les autres un texte.
        const sorte = this.sorteDuChamp(expression);
        return sorte === 'nombre' ? NOMBRE : sorte === 'case' ? BOOLEEN : TEXTE;
      }
      case 'AppelMethode': {
        const resolue = this.resoudreMethode(expression);
        if (!resolue) return INCONNU;
        if (resolue.info.change) {
          this.erreur(
            resolue.info.rendValeur
              ? `« ${expression.methode} » change ${decrireType(resolue.type)} et rend une valeur : rangez d'abord le résultat dans une variable (variable resultat = x.${expression.methode}(…)).`
              : `« ${expression.methode} » change ${decrireType(resolue.type)} sans rendre de valeur : elle s'appelle seule sur une ligne (x.${expression.methode}(…)).`,
            expression.ligne,
          );
          return INCONNU;
        }
        return this.typeDe(this.versAppel(expression, resolue.info));
      }
      case 'EmballageRole': {
        this.typeDe(expression.valeur);
        const role = this.resultat.typesDeclares.get(expression.role);
        return role ? { ...(role as Extract<TypeValeur, { genre: 'fiche' }>), forme: expression.nomType } : INCONNU;
      }
      case 'CetteFiche':
        this.erreur(`« ce ${expression.nomType} » s'écrit dans une méthode du type « ${expression.nomType} ».`, expression.ligne);
        return INCONNU;
    }
  }

  /** « remise(prix, 10) » : la fonction existe et reçoit autant de valeurs qu'elle en attend. */
  private appel(appel: Extract<Expression, { type: 'Appel' }>): TypeValeur {
    // « f(x) » où f est une valeur reçue ou une variable : une fonction passée comme valeur.
    const valeur = this.portees.chercher(appel.nom);
    if (valeur) return this.appelDeValeur(appel, valeur.type);
    const info = this.fonctions.get(appel.nom);
    // Une fonction qui attend (un canal, une tâche, une durée) : appelée dans un événement, jamais dans ce que la page affiche.
    if (info && this.contexteActuel === 'vue' && !this.dansProgramme && !this.fonctionOuverte && this.resultat.fonctionsQuiAttendent.has(appel.nom)) {
      if (info.definition.externe?.web !== undefined) this.erreur(`« ${appel.nom} » vient de la bibliothèque web « ${info.definition.externe.bibliotheque} », qui se charge pendant qu'on l'attend : appelez-la dans un événement, et gardez son résultat dans une variable que la page affiche.`, appel.ligne);
      else this.erreur(`« ${appel.nom} » attend (un canal, une tâche ou une durée) : appelez-la dans un événement, et gardez son résultat dans une variable que la page affiche.`, appel.ligne);
    }
    // Une fonction sans nom donnée à une fonction qui l'attend reçoit les types que celle-ci déclare.
    const types = appel.arguments.map((a, i) => {
      const attendu = info?.types?.[i];
      if (a.type === 'FonctionAnonyme' && attendu?.genre === 'fonction') return this.fonctionAnonyme(a, attendu.parametres);
      return this.versLaCase(a, attendu, (e) => {
        appel.arguments[i] = e;
      });
    });
    if (!info && this.resultat.fonctionsActions.has(appel.nom)) {
      this.erreur(`« ${appel.nom} » fait des actions sans rendre de valeur : appelle-la seule sur une ligne, dans un événement (« ${appel.nom}() »).`, appel.ligne);
      return INCONNU;
    }
    if (!info) {
      // Les fonctions « interne » d'un paquet restent cachées : on ne propose que ce que les paquets montrent.
      const connues = [...this.fonctions].filter(([, f]) => !f.definition.interne).map(([nom]) => nom);
      this.erreur(
        connues.length > 0
          ? `la fonction « ${appel.nom} » n'existe pas. Fonctions : ${connues.join(', ')}.${proposerNom(appel.nom, connues)}`
          : `la fonction « ${appel.nom} » n'existe pas : écrivez-la en haut du fichier, avec fonction ${appel.nom} avec … :`,
        appel.ligne,
      );
      return INCONNU;
    }
    const attendus = info.definition.parametres.map((p) => p.nom);
    if (attendus.length !== types.length) {
      const valeurs = (n: number) => `${n} valeur${n > 1 ? 's' : ''}`;
      this.erreur(
        `la fonction « ${appel.nom} » attend ${valeurs(attendus.length)}${attendus.length > 0 ? ` (${attendus.join(', ')})` : ''}, mais en reçoit ${types.length}.`,
        appel.ligne,
      );
    } else {
      info.appels.push(types.map((t, i) => (t.genre === 'texte' && t.date === undefined && this.estExpressionDate(appel.arguments[i]!) ? { genre: 'texte', date: true } : t)));
      const liens = new Map<string, TypeValeur>();
      info.definition.parametres.forEach((p, i) => {
        const attendu = info.types?.[i];
        if (attendu && !compatibles(attendu, types[i]!)) {
          this.erreur(`la fonction « ${appel.nom} » attend ${decrireType(attendu)} pour « ${p.nom} » (${p.nom} (${decrireAnnote(p.type!)})) ; ${decrire(appel.arguments[i]!)} est ${decrireType(types[i]!)}.${manquesDeFiche(attendu, types[i]!)}`, appel.ligne);
          return;
        }
        // « (nombre entier) » : un nombre écrit à virgule se voit dès la compilation.
        const argument = appel.arguments[i]!;
        // « (client) » sans « ou rien » : une valeur qui peut être rien ne s'y donne pas sans vérifier.
        if (p.type && !p.type.ouRien && (this.contexteActuel === 'evenement' || p.type.genre === 'elementXml') && this.expressionPeutEtreRien(argument)) {
          this.erreur(`la fonction « ${appel.nom} » attend ${decrireAnnote(p.type)} pour « ${p.nom} », et ${decrire(argument)} peut être rien ici. Vérifiez-la avant (si … est different de rien :), ou écrivez « ${p.nom} (${decrireAnnote(p.type)} ou rien) ».`, appel.ligne);
        }
        if (attendu?.genre === 'nombre' && attendu.entier && argument.type === 'Nombre' && !Number.isInteger(argument.valeur)) {
          this.erreur(`la fonction « ${appel.nom} » attend un nombre entier pour « ${p.nom} » ; ${String(argument.valeur).replace('.', ',')} n'en est pas un.`, appel.ligne);
        }
        // « (nombre entre -90 et 90) » : un nombre écrit hors des bornes se voit dès la compilation.
        const ecrit = nombreEcrit(argument);
        if (attendu?.genre === 'nombre' && attendu.bornes && ecrit !== undefined && (ecrit < attendu.bornes.min || ecrit > attendu.bornes.max)) {
          this.erreur(`la fonction « ${appel.nom} » attend pour « ${p.nom} » un nombre entre ${formaterBorne(attendu.bornes.min)} et ${formaterBorne(attendu.bornes.max)} ; ${formaterBorne(ecrit)} n'y est pas.`, appel.ligne);
        }
        // « quelque chose » : la même sorte partout dans un appel (deux valeurs de sortes différentes, une erreur).
        if (attendu) {
          const ici = new Map<string, TypeValeur>();
          lierSortes(attendu, types[i]!, ici);
          for (const [nom, lie] of ici) {
            const deja = liens.get(nom);
            if (deja && !compatibles(deja, lie)) this.erreur(`la fonction « ${appel.nom} » reçoit « ${nom} » deux fois, de sortes différentes : ${decrireType(deja)} puis ${decrireType(lie)}.`, appel.ligne);
            else if (!deja) liens.set(nom, lie);
          }
        }
      });
      // « rend la meme chose » : ce que la sorte a reçu dans cet appel.
      if (liens.size) return avecSortes(info.retour, liens);
    }
    return info.retour;
  }

  /** « f(x) » : f doit être une fonction, qui reçoit autant de valeurs qu'on lui en donne. */
  private appelDeValeur(appel: Extract<Expression, { type: 'Appel' }>, type: TypeValeur): TypeValeur {
    this.resultat.appelsDeValeurs.add(appel);
    const types = appel.arguments.map((a, i) => (a.type === 'FonctionAnonyme' ? this.fonctionAnonyme(a, type.genre === 'fonction' ? (type.parametres?.[i]?.genre === 'fonction' ? (type.parametres[i] as { parametres?: TypeValeur[] }).parametres : undefined) : undefined) : this.typeDe(a)));
    if (!estConnu(type)) return INCONNU;
    if (type.genre !== 'fonction') {
      this.erreur(`« ${appel.nom} » est ${decrireType(type)}, pas une fonction : on ne peut pas l'appeler avec des parenthèses.`, appel.ligne);
      return INCONNU;
    }
    if (type.parametres && type.parametres.length !== types.length) {
      const valeurs = (n: number) => `${n} valeur${n > 1 ? 's' : ''}`;
      this.erreur(`la fonction « ${appel.nom} » reçoit ${valeurs(type.parametres.length)}, mais on lui en donne ${types.length}.`, appel.ligne);
    }
    return type.retour;
  }

  /**
   * « (n donne n * 2) » : chaque valeur reçue est une variable du calcul écrit après « donne ». `attendus` : leur type,
   * quand celui qui reçoit la fonction le sait (les éléments de la liste de « transformer »).
   */
  private fonctionAnonyme(fonction: FonctionAnonyme, attendus?: TypeValeur[]): TypeValeur {
    this.portees.ouvrir();
    const parametres: TypeValeur[] = [];
    fonction.parametres.forEach((p, i) => {
      const deja = this.portees.chercher(p.nom);
      if (fonction.parametres.findIndex((q) => q.nom === p.nom) !== i) this.erreur(`« ${p.nom} » est reçu deux fois par cette fonction : chaque valeur reçue a son nom.`, p.ligne);
      else if (deja) this.erreur(`« ${p.nom} » existe déjà (ligne ${deja.ligne}) : donnez un autre nom à la valeur que reçoit la fonction (${fonction.parametres.length > 1 ? 'x et y donne …' : 'x donne …'}).`, p.ligne);
      const type = attendus?.[i] ?? INCONNU;
      parametres.push(type);
      if (!deja) this.portees.declarer({ nom: p.nom, ligne: p.ligne, type });
    });
    const retour = this.typeDe(fonction.corps);
    this.portees.fermer();
    const deja = this.resultat.fonctionsAnonymes.get(fonction);
    // Un premier passage sans les types attendus ne remplace pas celui qui les connaissait.
    if (!deja || attendus) this.resultat.fonctionsAnonymes.set(fonction, { parametres, retour });
    return { genre: 'fonction', parametres, retour };
  }

  /**
   * « transformer l avec f », « filtrer l avec f », « trier l avec f », « cumuler l avec f depuis v » : la fonction
   * reçoit chaque élément (et le cumul pour « cumuler ») ; l'analyse vérifie combien de valeurs elle reçoit et ce qu'elle rend.
   */
  private listeAvecFonction(expression: ListeAvecFonction): TypeValeur {
    const mot = `« ${expression.operation} … avec »`;
    const liste = this.typeDe(expression.liste);
    if (estConnu(liste) && liste.genre !== 'liste') this.erreur(`${mot} parcourt une liste ; ${decrire(expression.liste)} est ${decrireType(liste)}.`, expression.ligne);
    const element = liste.genre === 'liste' ? liste.de : INCONNU;
    const depart = expression.depart ? this.typeDe(expression.depart) : undefined;
    const recus = expression.operation === 'cumuler' ? [depart ?? INCONNU, element] : [element];
    const exemple = { transformer: '(n donne n * 2)', filtrer: '(n donne n est superieur a 10)', trier: '(m donne longueur de m)', cumuler: '(somme et n donne somme + n)' }[expression.operation];
    let type: TypeValeur;
    if (expression.fonction.type === 'FonctionAnonyme') {
      type = this.fonctionAnonyme(expression.fonction, recus);
    } else {
      type = this.typeDe(expression.fonction);
      // « transformer notes avec double » : double reçoit les éléments de la liste, comme si on l'appelait.
      if (expression.fonction.type === 'Reference' && this.resultat.referencesFonctions.has(expression.fonction)) {
        const info = this.fonctions.get(expression.fonction.nom)!;
        if (info.definition.parametres.length === recus.length) info.appels.push(recus);
      }
    }
    if (estConnu(type) && type.genre !== 'fonction') {
      this.erreur(`${mot} attend une fonction (${exemple}, ou le nom d'une fonction) ; ${decrire(expression.fonction)} est ${decrireType(type)}.`, expression.ligne);
      return expression.operation === 'cumuler' ? (depart ?? INCONNU) : expression.operation === 'transformer' ? listeDe(INCONNU) : liste;
    }
    const fonction = type.genre === 'fonction' ? type : undefined;
    if (fonction?.parametres && fonction.parametres.length !== recus.length) {
      const quoi = expression.operation === 'cumuler' ? 'deux valeurs : le cumul, puis l\'élément' : 'une valeur : l\'élément';
      this.erreur(`${mot} donne à la fonction ${quoi} ${exemple} ; celle-ci en reçoit ${fonction.parametres.length}.`, expression.ligne);
    }
    const rendu = fonction?.retour ?? INCONNU;
    if (expression.parallele) {
      verifierFonctionParallele(expression, this.fonctions, new Set(this.partages.map((p) => p.nom)), this.erreur.bind(this));
    }
    switch (expression.operation) {
      case 'transformer':
        return listeDe(rendu);
      case 'filtrer':
        if (estConnu(rendu) && rendu.genre !== 'booleen') this.erreur(`${mot} garde les éléments pour lesquels la fonction rend vrai ; elle rend ${decrireType(rendu)} ${exemple}.`, expression.ligne);
        return liste.genre === 'liste' ? liste : listeDe(INCONNU);
      case 'trier':
        if (estConnu(rendu) && rendu.genre !== 'nombre' && rendu.genre !== 'texte') this.erreur(`${mot} trie selon un nombre ou un texte rendu par la fonction ; elle rend ${decrireType(rendu)} ${exemple}.`, expression.ligne);
        return liste.genre === 'liste' ? liste : listeDe(INCONNU);
      case 'cumuler':
        if (depart && estConnu(depart) && !compatibles(depart, rendu)) this.erreur(`${mot} : le cumul est ${decrireType(depart)} (depuis …), mais la fonction rend ${decrireType(rendu)} ${exemple}.`, expression.ligne);
        return depart && estConnu(depart) ? depart : rendu;
    }
  }

  /** « point avec x 3 et y 4 » : chaque champ du type, et rien d'autre, du bon type. */
  /**
   * « mien.deposer(5) » : la méthode, d'après le type de la valeur. Le type est lu sans laisser de diagnostic quand la
   * méthode est trouvée : l'appel réécrit relira la valeur et dira ses erreurs une seule fois.
   */
  private resoudreMethode(appel: AppelMethode): { info: InfoMethode; type: TypeValeur } | undefined {
    const avant = this.resultat.diagnostics.length;
    const type = this.typeDe(appel.objet);
    if (!estConnu(type)) {
      this.erreur(`on ne sait pas de quel type est la valeur dont on appelle « ${appel.methode} » : écrivez son type (avec x (compte), ou variable x (compte) = …).`, appel.ligne);
      return undefined;
    }
    const modele = type.genre === 'fiche' ? type.modele : undefined;
    const methodes = modele !== undefined ? this.resultat.methodes.get(modele) : undefined;
    const info = methodes?.get(appel.methode);
    if (!info) {
      const connues = [...(methodes?.keys() ?? [])];
      this.erreur(
        modele !== undefined
          ? `le type « ${modele} » n'a pas de méthode « ${appel.methode} ».${connues.length ? proposerNom(appel.methode, connues) : ` Écrivez-la dans son bloc (fonction ${appel.methode} … :).`}`
          : `${decrireType(type)} n'a pas de méthode : « ${appel.methode} » s'appelle sur une valeur d'un type déclaré qui l'écrit dans son bloc.`,
        appel.ligne,
      );
      return undefined;
    }
    this.resultat.diagnostics.length = avant;
    return { info, type };
  }

  private convertirCaseSansType(expression: Expression, type: TypeValeur, attendu: TypeValeur, remplacer: (e: Expression) => void): TypeValeur {
    if (estConnu(type) || expression.type === 'Rien') return type;
    remplacer({
      type: 'OperationGeneraliste',
      operation: attendu.genre === 'decimal' ? 'decimalDuServeur' : 'octetsDuServeur',
      arguments: [expression, { type: 'Booleen', valeur: true, ligne: expression.ligne }],
      ligne: expression.ligne,
    });
    return attendu;
  }

  /**
   * Une valeur donnée à une case dont on connaît le type. Si c'est un rôle et la valeur une fiche d'un type qui le
   * respecte, la valeur est emballée (la forme du type dans le type caché du rôle) et `remplacer` range l'emballage à sa
   * place ; une liste écrite est emballée élément par élément, une liste rangée l'est par « transformer ». Rend le type
   * de ce qui est rangé.
   */
  private versLaCase(expression: Expression, attendu: TypeValeur | undefined, remplacer: (e: Expression) => void): TypeValeur {
    // « variable ventes (tableau de vente) = lire tableau "…" » : le type écrit donne les colonnes (tableaux.ts).
    if (attendu?.genre === 'tableau') this.tableauxAttendus.set(expression, attendu);
    if (attendu?.genre === 'decimal') {
      const decimal = nombreEcritEnDecimal(expression);
      if (decimal) {
        remplacer(decimal);
        return DECIMAL;
      }
      const type = expression.type === 'Calcul' ? this.calcul(expression, true) : this.typeDe(expression);
      if (type.genre === 'nombre') {
        this.erreur(MELANGE_DECIMAL, expression.ligne);
        return DECIMAL;
      }
      return this.convertirCaseSansType(expression, type, attendu, remplacer);
    }
    if (attendu?.genre === 'octets' && expression.type === 'Liste') {
      // « [0xF4, 0x27] » là où des octets sont attendus (une trame, un registre) : des nombres de 0 à 255, devenus des octets.
      for (const element of expression.elements) {
        const t = this.typeDe(element);
        if (estConnu(t) && t.genre !== 'nombre') this.erreur(`des octets s'écrivent [0x42, 0x4D] : des nombres de 0 à 255 ; ici, ${decrireType(t)}.`, element.ligne);
        else if (element.type === 'Nombre' && (!Number.isInteger(element.valeur) || element.valeur < 0 || element.valeur > 255)) this.erreur(`un octet va de 0 à 255 (0xFF) : ${element.valeur} n'en est pas un.`, element.ligne);
      }
      remplacer({ type: 'OperationGeneraliste', operation: 'octetsDuServeur', arguments: [expression, { type: 'Booleen', valeur: true, ligne: expression.ligne }], ligne: expression.ligne });
      return attendu;
    }
    if (attendu?.genre === 'octets') {
      // Une liste de nombres rangée (une trame lue sur un bus) : vérifiée de 0 à 255 à l'exécution, devenue des octets.
      const t = this.typeDe(expression);
      if (t.genre === 'liste' && (t.de.genre === 'nombre' || !estConnu(t.de))) {
        remplacer({ type: 'OperationGeneraliste', operation: 'octetsDuServeur', arguments: [expression, { type: 'Booleen', valeur: true, ligne: expression.ligne }], ligne: expression.ligne });
        return attendu;
      }
      return this.convertirCaseSansType(expression, t, attendu, remplacer);
    }
    if (attendu?.genre === 'liste' && (attendu.de.genre === 'decimal' || attendu.de.genre === 'octets') && expression.type === 'Liste') {
      const de = attendu.de;
      expression.elements.forEach((element, i) => {
        const type = this.versLaCase(element, de, (valeur) => { expression.elements[i] = valeur; });
        if (!compatibles(de, type)) this.erreur(de.genre === 'decimal' ? `une liste de decimaux attend un décimal exact, mais reçoit ${decrireType(type)}.` : `une liste de octets attend des octets, mais reçoit ${decrireType(type)}.`, element.ligne);
      });
      return attendu;
    }
    if (attendu && estTuple(attendu) && expression.type === 'Fiche' && expression.tuple) {
      return typeTuple(expression.champs.map((champ, i) => this.versLaCase(champ.valeur, attendu.champs[i]?.type, (valeur) => {
        champ.valeur = valeur;
      })));
    }
    const role = attendu?.genre === 'fiche' && attendu.role ? attendu : undefined;
    const roleDesElements = attendu?.genre === 'liste' && attendu.de.genre === 'fiche' && attendu.de.role ? attendu.de : undefined;
    if (roleDesElements && expression.type === 'Liste') {
      const elements = expression.elements;
      const types = elements.map((element, i) =>
        this.versLaCase(element, roleDesElements, (e) => {
          elements[i] = e;
        }),
      );
      return types.every((t) => compatibles(roleDesElements, t)) ? listeDe(roleDesElements) : listeDe(INCONNU);
    }
    const type = this.typeDe(expression);
    if (attendu?.genre === 'nombre' && type.genre === 'decimal') {
      this.erreur(MELANGE_DECIMAL, expression.ligne);
      return attendu;
    }
    const nomDuRole = role?.modele ?? roleDesElements?.modele;
    const respecte = (t: TypeValeur): t is Extract<TypeValeur, { genre: 'fiche' }> & { modele: string } =>
      t.genre === 'fiche' && !t.role && t.modele !== undefined && (role ?? roleDesElements)!.formes!.some((f) => f.nom === t.modele);
    const nonRespecte = (t: TypeValeur) => t.genre === 'fiche' && !t.role && t.modele !== undefined && !respecte(t);
    if (role) {
      if (respecte(type)) {
        remplacer({ type: 'EmballageRole', role: nomDuRole!, nomType: type.modele, valeur: expression, ligne: expression.ligne });
        return { ...role, forme: type.modele };
      }
      if (nonRespecte(type)) {
        this.erreur(`« ${(type as { modele: string }).modele} » ne respecte pas le rôle « ${nomDuRole} » : ajoutez « qui respecte ${nomDuRole} » à sa déclaration (type ${(type as { modele: string }).modele} qui respecte ${nomDuRole} :), avec ses fonctions.`, expression.ligne);
        return INCONNU;
      }
    }
    if (roleDesElements && type.genre === 'liste') {
      if (respecte(type.de)) {
        const element = `${nomDuRole}_element`;
        const ligne = expression.ligne;
        const transformee: Expression = {
          type: 'ListeAvecFonction',
          operation: 'transformer',
          liste: expression,
          fonction: { type: 'FonctionAnonyme', parametres: [{ nom: element, ligne }], corps: { type: 'EmballageRole', role: nomDuRole!, nomType: type.de.modele, valeur: { type: 'Reference', nom: element, ligne }, ligne }, ligne },
          ligne,
        };
        remplacer(transformee);
        this.typeDe(transformee);
        return listeDe(roleDesElements);
      }
      if (nonRespecte(type.de)) {
        this.erreur(`« ${(type.de as { modele: string }).modele} » ne respecte pas le rôle « ${nomDuRole} » : ajoutez « qui respecte ${nomDuRole} » à sa déclaration, avec ses fonctions.`, expression.ligne);
        return INCONNU;
      }
    }
    return type;
  }

  /** L'appel réécrit en place : « mien.deposer(5) » devient « compte__deposer(mien, 5) ». */
  private versAppel(appel: AppelMethode, info: InfoMethode): Expression {
    const noeud = appel as unknown as Record<string, unknown>;
    const objet = appel.objet;
    const arguments_ = appel.arguments;
    delete noeud.objet;
    delete noeud.methode;
    Object.assign(noeud, { type: 'Appel', nom: info.fonction, arguments: [objet, ...arguments_] });
    return noeud as unknown as Expression;
  }

  /** La case où ranger la fiche changée : « mien », « b.principal », « element 2 de comptes ». */
  private caseDe(objet: Expression): Pick<AffectationAst, 'nom' | 'champs' | 'position'> | undefined {
    if (objet.type === 'Reference') return { nom: objet.nom };
    if (objet.type === 'AccesChamp') {
      const champs: string[] = [];
      let racine: Expression = objet;
      while (racine.type === 'AccesChamp') {
        champs.unshift(racine.champ);
        racine = racine.objet;
      }
      return racine.type === 'Reference' ? { nom: racine.nom, champs } : undefined;
    }
    if (objet.type === 'ElementDe' && objet.liste.type === 'Reference') return { nom: objet.liste.nom, position: objet.position };
    return undefined;
  }

  /**
   * Les appels de méthodes qui changent, dépliés avant d'être analysés :
   * - « mien.deposer(5) » devient « changer mien par compte__deposer(mien, 5) » ;
   * - « variable ok = mien.retirer(4) » devient « variable r = compte__retirer(mien, 4) », « changer mien par r.fiche »,
   *   « variable ok = r.valeur » (de même pour « changer x par … » et « rendre … »).
   * Rend undefined quand l'instruction reste telle quelle.
   */
  private deplierAppelQuiChange(instruction: Instruction): Instruction[] | undefined {
    const ligne = instruction.ligne;
    if (instruction.type === 'ExecutionMethode') {
      const appel = instruction.appel;
      const resolue = this.resoudreMethode(appel);
      if (!resolue) return [];
      if (!resolue.info.change) {
        this.erreur(`« ${appel.methode} » rend une valeur sans rien changer : emploie-la, par exemple « variable x = …${appel.methode}(…) ».`, ligne);
        return [];
      }
      const place = this.caseDe(appel.objet);
      if (!place) {
        this.erreur(`« ${appel.methode} » change la valeur : elle s'appelle sur une variable, un champ (b.principal) ou un élément de liste (element 2 de comptes), où la valeur changée est rangée.`, ligne);
        return [];
      }
      const objet = appel.objet;
      const nouvelle: Expression = this.versAppel(appel, resolue.info);
      const valeur: Expression = resolue.info.rendValeur ? { type: 'AccesChamp', objet: nouvelle, champ: 'fiche', ligne } : nouvelle;
      void objet;
      return [{ type: 'Affectation', ...place, valeur, ligne }];
    }
    const porteuse = instruction.type === 'Variable' || instruction.type === 'Affectation' || instruction.type === 'Rendre' ? instruction : undefined;
    if (!porteuse || porteuse.valeur.type !== 'AppelMethode') return undefined;
    const appel = porteuse.valeur;
    const avant = this.resultat.diagnostics.length;
    const resolue = this.resoudreMethode(appel);
    this.resultat.diagnostics.length = avant;
    if (!resolue?.info.change) return undefined;
    if (!resolue.info.rendValeur) {
      this.erreur(`« ${appel.methode} » change la valeur sans en rendre une : elle s'appelle seule sur une ligne (x.${appel.methode}(…)).`, ligne);
      return [];
    }
    if (porteuse.type === 'Variable' && porteuse.calcul) {
      this.erreur(`« ${appel.methode} » change la valeur : un calcul se recalcule seul et ne peut pas l'appeler ; écrivez « variable … = ».`, ligne);
      return [];
    }
    const place = this.caseDe(appel.objet);
    if (!place) {
      this.erreur(`« ${appel.methode} » change la valeur : elle s'appelle sur une variable, un champ (b.principal) ou un élément de liste (element 2 de comptes), où la valeur changée est rangée.`, ligne);
      return [];
    }
    this.compteurMethodes = (this.compteurMethodes ?? 0) + 1;
    const temporaire = `${resolue.info.fonction}_resultat_${this.compteurMethodes}`;
    const lu = (champ: string): Expression => ({ type: 'AccesChamp', objet: { type: 'Reference', nom: temporaire, ligne }, champ, ligne });
    const resultat: Instruction = { type: 'Variable', nom: temporaire, valeur: this.versAppel(appel, resolue.info), ligne };
    porteuse.valeur = lu('valeur');
    return [resultat, { type: 'Affectation', ...place, valeur: lu('fiche'), ligne }, porteuse];
  }

  private compteurMethodes: number | undefined;

  private ficheDuType(nom: string, champs: { nom: string; type: TypeValeur; date?: true }[], ligne: number): TypeValeur {
    // « cercle avec rayon 3 » : une forme d'un type à plusieurs formes ; ses champs sont ceux de la forme.
    const typeDeLaForme = this.resultat.formes.get(nom);
    if (typeDeLaForme !== undefined) {
      const general = this.resultat.typesDeclares.get(typeDeLaForme) as Extract<TypeValeur, { genre: 'fiche' }>;
      const forme = general.formes!.find((f) => f.nom === nom)!;
      this.verifierChamps(`la forme « ${nom} »`, nom, forme.champs, champs, ligne);
      return { ...(this.sortesRecues(general, forme.champs, champs, ligne) as Extract<TypeValeur, { genre: 'fiche' }>), forme: nom };
    }
    const declare = this.resultat.typesDeclares.get(nom);
    if (!declare || declare.genre !== 'fiche') {
      this.erreur(`le type « ${nom} » n'existe pas : déclarez-le en haut du fichier (type ${nom} : puis ses champs, décalés).`, ligne);
      return { genre: 'fiche', champs };
    }
    if (declare.formes) {
      this.erreur(`« ${nom} » a plusieurs formes : on crée l'une d'elles (${declare.formes.map((f) => f.nom).join(', ')}), par exemple ${declare.formes[0]!.nom} avec ….`, ligne);
      return declare;
    }
    this.verifierChamps(`le type « ${nom} »`, nom, declare.champs, champs, ligne);
    return this.sortesRecues(declare, declare.champs, champs, ligne);
  }

  /**
   * « boite avec contenu 3 » : ce que reçoit chaque sorte d'un type générique, d'après les champs donnés (ici, une boite
   * de nombres). Une même sorte qui reçoit deux sortes de valeurs est une erreur.
   */
  private sortesRecues(declare: Extract<TypeValeur, { genre: 'fiche' }>, attendus: { nom: string; type: TypeValeur }[], champs: { nom: string; type: TypeValeur }[], ligne: number): Extract<TypeValeur, { genre: 'fiche' }> {
    if (!declare.sortes?.length) return declare;
    const liens = new Map<string, TypeValeur>();
    for (const champ of champs) {
      const attendu = attendus.find((c) => c.nom === champ.nom);
      if (!attendu) continue;
      const ici = new Map<string, TypeValeur>();
      lierSortes(attendu.type, champ.type, ici);
      for (const [sorte, recu] of ici) {
        const deja = liens.get(sorte);
        if (deja && !compatibles(deja, recu)) this.erreur(`dans « ${declare.modele} », « ${sorte} » reçoit ${decrireType(deja)} puis ${decrireType(recu)} (champ « ${champ.nom} ») : une sorte garde un seul genre de valeur.`, ligne);
        else if (!deja) liens.set(sorte, recu);
      }
    }
    return avecSortes(declare, liens) as Extract<TypeValeur, { genre: 'fiche' }>;
  }

  /** Chaque champ du type (ou de la forme), et rien d'autre, du bon type. */
  private verifierChamps(quoi: string, nom: string, attendus: { nom: string; type: TypeValeur }[], champs: { nom: string; type: TypeValeur }[], ligne: number): void {
    for (const champ of champs) {
      const attendu = attendus.find((c) => c.nom === champ.nom);
      if (!attendu) {
        this.erreur(`${quoi} n'a pas de champ « ${champ.nom} ». Champs : ${attendus.map((c) => c.nom).join(', ') || 'aucun'}.${proposerNom(champ.nom, attendus.map((c) => c.nom))}`, ligne);
      } else if (!compatibles(attendu.type, champ.type)) {
        this.erreur(`le champ « ${champ.nom} » ${quoi.replace(/^l[ae] /, 'de la ').replace(/^de la type/, 'du type')} est ${decrireType(attendu.type)} ; il reçoit ${decrireType(champ.type)}.`, ligne);
      }
    }
    const manquants = attendus.filter((c) => !champs.some((d) => d.nom === c.nom));
    if (manquants.length > 0) this.erreur(`il manque ${manquants.length > 1 ? 'les champs' : 'le champ'} ${manquants.map((c) => `« ${c.nom} »`).join(', ')} au « ${nom} » : chaque champ ${quoi.startsWith('la forme') ? 'de la forme' : 'du type'} reçoit une valeur (${nom} avec ${attendus.map((c) => `${c.nom} …`).join(' et ')}).`, ligne);
  }

  /**
   * Le texte, le JSON et les dictionnaires. Un dictionnaire et une valeur lue dans du JSON sont des valeurs
   * souples : leur forme n'est connue qu'à l'exécution, et une erreur dit alors ce qui ne va pas.
   */
  private operationGeneraliste(expression: Extract<Expression, { type: 'OperationGeneraliste' }>): TypeValeur {
    const texteDe = expression.operation === 'texteDesOctets' ? this.typeDe(expression.arguments[0]!) : undefined;
    if (texteDe?.genre === 'elementXml') expression.operation = 'texteXml';
    const signature = SIGNATURES_XML_ARCHIVES[expression.operation];
    if (signature) {
      if (estGzip(expression.operation) && !this.dansProgramme) {
        this.erreur('la compression gzip s’écrit dans le bloc « programme : ». Compilez avec la cible programme ou C.', expression.ligne);
      }
      signature.arguments.forEach((attendu, i) => {
        const argument = expression.arguments[i]!;
        const type = i === 0 && texteDe ? texteDe : this.typeDe(argument);
        if (!compatibles(attendu, type)) this.erreur(`« ${signature.mot} » attend ${decrireType(attendu)} ; la valeur donnée est ${decrireType(type)}.`, expression.ligne);
        if (attendu.genre === 'elementXml' && (argument.type === 'Reference' || argument.type === 'Rien') && this.expressionPeutEtreRien(argument)) {
          this.erreur('cet élément XML peut être rien ici. Vérifiez-le avec « si … est different de rien : ».', expression.ligne);
        }
      });
      return signature.retour;
    }
    if (estOperationPersistance(expression.operation)) {
      return analyserPersistance(expression, expression.operation, expression.arguments.map((argument) => this.typeDe(argument)), this.erreur.bind(this));
    }
    if (estOperationVision(expression.operation)) {
      return analyserOperationVision(expression, expression.operation, expression.arguments.map((argument) => this.typeDe(argument)), this.erreur.bind(this));
    }
    if (expression.operation === 'plusGrandeDe') {
      const typeListe = this.typeDe(expression.arguments[0]!);
      if (typeListe.genre !== 'liste' && typeListe.genre !== 'inconnu') {
        this.erreur(`« la plus grande de » attend une liste ; la valeur donnée est ${decrireType(typeListe)}.`, expression.ligne);
        return INCONNU;
      }
      if (typeListe.genre === 'inconnu') return INCONNU;
      const de = typeListe.de;
      if (de.genre === 'nombre' || de.genre === 'inconnu') return de;
      if (de.genre === 'fiche' && de.champs.some((c) => c.nom === 'surface' && (c.type.genre === 'nombre' || c.type.genre === 'inconnu'))) return de;
      this.erreur(`« la plus grande de » attend une liste de taches (avec un champ « surface ») ou de nombres ; la liste contient ${decrireType(de)}.`, expression.ligne);
      return de;
    }
    const MOTS: Record<string, string> = {
      decouper: 'decouper … par', joindre: 'joindre … avec', caracteres: 'caractere … de', place: 'place de … dans', sansEspaces: 'sans espaces de',
      enDecimal: 'en decimal de', octetsDe: 'octets de', texteDesOctets: 'texte de',
      enNombre: 'en nombre de', lireJson: 'lire json', enJson: 'en json de', dictionnaireVide: 'dictionnaire vide', valeurDans: 'valeur de … dans', cles: 'cles de', aLaCle: 'a la cle',
      puissance: 'puissance de … par', valeurAbsolue: 'valeur absolue de', arrondiInferieur: 'arrondi inferieur de', arrondiSuperieur: 'arrondi superieur de', sinus: 'sinus de', cosinus: 'cosinus de', pi: 'pi', hasardGraine: 'hasard entre … avec la graine',
      heureLocale: 'heure de', heureDansFuseau: 'heure de … a', dateEtHeure: 'date et heure', fuseauHoraire: 'fuseau horaire',
      annee: 'annee de', mois: 'mois de', jourDuMois: 'jour du mois de', jourDeLaSemaine: 'jour de la semaine de',
      correspond: 'correspond au motif', trouverMotif: 'trouver le motif … dans', remplacerMotif: 'remplacer le motif … par … dans',
      ensembleVide: 'ensemble vide', ensembleDe: 'ensemble de', union: 'union de … et', intersection: 'intersection de … et', difference: 'difference de … et',
      logarithme: 'logarithme de', exponentielle: 'exponentielle de', tangente: 'tangente de', mediane: 'mediane de', ecartType: 'ecart type de',
      inverse: 'inverse de', sansDoublons: 'sans doublons de', tranche: 'elements … a … de', empreinte: 'empreinte de',
      identifiantUnique: 'identifiant unique', enBase64: 'en base64 de', depuisBase64: 'depuis base64 de', enHexadecimal: 'en hexadecimal de', lireCsv: 'lire csv', enCsv: 'en csv de',
      matrice: 'matrice', produitMatrices: 'fois', additionMatrices: '+', soustractionMatrices: '-', echelleMatrice: '*', transposee: 'transposee de',
      determinant: 'determinant de', inverseMatrice: 'matrice inverse de', identite: 'identite de', produitScalaire: 'produit scalaire de … et', elementMatrice: 'element … , … de',
      resoudreSysteme: 'resoudre systeme', valeursPropres: 'valeurs propres de', vecteursPropres: 'vecteurs propres de',
      decompositionLu: 'decomposition lu de', decompositionQr: 'decomposition qr de', decompositionCholesky: 'decomposition cholesky de', decompositionSvd: 'decomposition svd de',
      variance: 'variance de', ecartTypeEchantillon: 'ecart type echantillon de', quantile: 'quantile … de',
      correlation: 'correlation de … et', covariance: 'covariance de … et', regressionLineaire: 'regression lineaire de … et', testStudent: 'test de student de … et',
      transformeeFourier: 'transformee de fourier de', spectre: 'spectre de', transformeeInverseFourier: 'transformee inverse de fourier de',
      resoudreEdo: 'resoudre equation differentielle',
      etBinaire: 'et binaire', ouBinaire: 'ou binaire', ouExclusif: 'ou exclusif', nonBinaire: 'non binaire', decalageGauche: 'decale de … a gauche', decalageDroite: 'decale de … a droite', bit: 'bit … de', entierDeOctets: 'entier de',
    };
    const mot = `« ${MOTS[expression.operation]} »`;
    if (expression.operation === 'enDecimal') {
      const decimal = nombreEcritEnDecimal(expression.arguments[0]!);
      if (decimal) expression.arguments[0] = decimal.arguments[0]!;
    }
    const types = expression.arguments.map((a, i) => {
      if (i === 0 && texteDe) return texteDe;
      if (i === 0 && expression.operation === 'resoudreEdo' && a.type === 'FonctionAnonyme') return this.fonctionAnonyme(a, [NOMBRE, listeDe(NOMBRE)]);
      return this.typeDe(a);
    });
    // « en base64 de piece », « octets de piece », « empreinte de piece » : le contenu d'un fichier choisi, lu juste avant l'action.
    if (['octetsDe', 'enBase64', 'enHexadecimal', 'empreinte'].includes(expression.operation) && estFichierChoisi(types[0])) {
      if (!this.lecturePermise) this.erreur(`${mot} lit un fichier : écrivez-le directement dans une action (envoyer requete …, changer … par), hors d'une condition, d'un choix entre parenthèses et d'une fonction.`, expression.ligne);
      this.resultat.fichiersLus.set(expression, { nom: `contenu_du_fichier_${this.resultat.fichiersLus.size + 1}`, fichier: expression.arguments[0]! });
      return expression.operation === 'octetsDe' ? OCTETS : TEXTE;
    }
    const attendre = (i: number, genre: 'texte' | 'nombre' | 'liste' | 'octets', quoi: string) => {
      const type = types[i];
      if (type && estConnu(type) && type.genre !== genre) this.erreur(`${mot} attend ${quoi} ; ${decrire(expression.arguments[i])} est ${decrireType(type)}.`, expression.ligne);
    };
    const dictionnaire = (i: number) => {
      const type = types[i];
      if (type && estConnu(type)) this.erreur(`${mot} lit un dictionnaire (variable compte = dictionnaire vide) ; ${decrire(expression.arguments[i])} est ${decrireType(type)}.`, expression.ligne);
    };
    /** Une liste ou un ensemble : le type de ses éléments. */
    const collection = (i: number): TypeValeur => {
      const type = types[i];
      if (!type || !estConnu(type)) return INCONNU;
      if (type.genre === 'liste') return type.de;
      this.erreur(`${mot} attend une liste ou un ensemble ; ${decrire(expression.arguments[i])} est ${decrireType(type)}.`, expression.ligne);
      return INCONNU;
    };
    /** Une liste de nombres : rend le type de ses éléments (avec leur unité). */
    const listeNombres = (i: number): TypeValeur => {
      const element = collection(i);
      if (estConnu(element) && element.genre !== 'nombre') this.erreur(`${mot} se calcule sur une liste de nombres ; ${decrire(expression.arguments[i])} est ${decrireListe(types[i]!)}.`, expression.ligne);
      return element;
    };
    /** Deux listes de nombres : rend les types de leurs éléments. */
    const deuxListesNombres = (): [TypeValeur, TypeValeur] => {
      const elems: TypeValeur[] = [];
      for (const i of [0, 1]) {
        const element = collection(i);
        if (estConnu(element) && element.genre !== 'nombre') this.erreur(`${mot} se calcule sur deux listes de nombres ; ${decrire(expression.arguments[i])} est ${decrireListe(types[i]!)}.`, expression.ligne);
        elems.push(element);
      }
      return [elems[0]!, elems[1]!];
    };
    /** Une matrice : une liste de lignes, chacune une liste de nombres. */
    const matrice = (i: number) => {
      const type = types[i];
      if (!type || !estConnu(type) || estMatrice(type)) return;
      this.erreur(`${mot} attend une matrice (matrice [[1, 2], [3, 4]]) ; ${decrire(expression.arguments[i])} est ${decrireType(type)}.`, expression.ligne);
    };
    switch (expression.operation) {
      // Les matrices : une liste de lignes de nombres, de même longueur.
      case 'matrice': {
        const lignes = expression.arguments[0];
        if (lignes?.type === 'Liste') {
          const longueurs = lignes.elements.map((l) => (l.type === 'Liste' ? l.elements.length : undefined));
          if (!lignes.elements.length || longueurs.some((n) => n === 0)) this.erreur('« matrice » attend au moins une ligne d\'au moins un nombre : matrice [[1, 2], [3, 4]].', expression.ligne);
          else if (longueurs.every((n) => n !== undefined) && new Set(longueurs).size > 1) this.erreur(`« matrice » : chaque ligne a autant de nombres ; ici ${longueurs.join(', ')}.`, expression.ligne);
        }
        matrice(0);
        return MATRICE;
      }
      case 'produitMatrices':
      case 'additionMatrices':
      case 'soustractionMatrices':
        matrice(0);
        matrice(1);
        return MATRICE;
      case 'echelleMatrice':
        attendre(0, 'nombre', 'un nombre');
        matrice(1);
        return MATRICE;
      case 'transposee':
      case 'inverseMatrice':
        matrice(0);
        return MATRICE;
      case 'determinant':
        matrice(0);
        return NOMBRE;
      case 'identite':
        attendre(0, 'nombre', 'une taille en nombre (identite de 3)');
        if (expression.arguments[0]?.type === 'Nombre' && (!Number.isInteger(expression.arguments[0].valeur) || expression.arguments[0].valeur < 1)) this.erreur(`${mot} : la taille est un nombre entier, au moins 1.`, expression.ligne);
        return MATRICE;
      case 'produitScalaire':
        deuxListesNombres();
        return NOMBRE;
      case 'elementMatrice':
        matrice(0);
        attendre(1, 'nombre', 'une ligne en nombre (la première est 1)');
        attendre(2, 'nombre', 'une colonne en nombre (la première est 1)');
        for (const position of expression.arguments.slice(1)) {
          if (position.type === 'Nombre' && (!Number.isInteger(position.valeur) || position.valeur < 1)) this.erreur(`${mot} : la ligne et la colonne sont des nombres entiers, à partir de 1.`, expression.ligne);
        }
        return NOMBRE;
      case 'resoudreSysteme': {
        matrice(0);
        const tb = types[1];
        if (tb && estConnu(tb) && !estMatrice(tb) && !(tb.genre === 'liste' && (!estConnu(tb.de) || tb.de.genre === 'nombre'))) {
          this.erreur(`${mot} attend une liste de nombres ou une matrice comme second membre ; ${decrire(expression.arguments[1])} est ${decrireType(tb)}.`, expression.ligne);
        }
        return tb && estMatrice(tb) ? MATRICE : { genre: 'liste', de: NOMBRE };
      }
      case 'valeursPropres':
        matrice(0);
        return { genre: 'liste', de: { genre: 'fiche', champs: [{ nom: 'reelle', type: NOMBRE }, { nom: 'imaginaire', type: NOMBRE }] } };
      case 'vecteursPropres':
        matrice(0);
        return {
          genre: 'fiche',
          champs: [
            { nom: 'valeurs', type: { genre: 'liste', de: { genre: 'fiche', champs: [{ nom: 'reelle', type: NOMBRE }, { nom: 'imaginaire', type: NOMBRE }] } } },
            { nom: 'vecteurs', type: MATRICE },
          ],
        };
      case 'decompositionLu':
        matrice(0);
        return { genre: 'fiche', champs: [{ nom: 'l', type: MATRICE }, { nom: 'u', type: MATRICE }, { nom: 'p', type: MATRICE }] };
      case 'decompositionQr':
        matrice(0);
        return { genre: 'fiche', champs: [{ nom: 'q', type: MATRICE }, { nom: 'r', type: MATRICE }] };
      case 'decompositionCholesky':
        matrice(0);
        return MATRICE;
      case 'decompositionSvd':
        matrice(0);
        return { genre: 'fiche', champs: [{ nom: 'u', type: MATRICE }, { nom: 'valeurs', type: { genre: 'liste', de: NOMBRE } }, { nom: 'vt', type: MATRICE }] };
      case 'resoudreEdo': {
        const fExpr = expression.arguments[0]!;
        if (fExpr.type === 'Reference' && this.resultat.referencesFonctions.has(fExpr)) {
          const info = this.fonctions.get(fExpr.nom)!;
          if (info.definition.parametres.length === 2) info.appels.push([NOMBRE, listeDe(NOMBRE)]);
        }
        const tf = types[0];
        if (tf && estConnu(tf) && tf.genre !== 'fonction') {
          this.erreur(`${mot} attend une fonction dérivée f(t, y) ; ${decrire(fExpr)} est ${decrireType(tf)}.`, expression.ligne);
        } else if (tf?.genre === 'fonction' && tf.parametres && tf.parametres.length !== 2) {
          this.erreur(`${mot} donne deux valeurs à la fonction dérivée (t et y) ; celle-ci en reçoit ${tf.parametres.length}.`, expression.ligne);
        }
        listeNombres(1);
        attendre(2, 'nombre', 'le temps de départ, en nombre');
        attendre(3, 'nombre', 'le temps de fin, en nombre');
        attendre(4, 'nombre', 'le pas, en nombre');
        return {
          genre: 'liste',
          de: {
            genre: 'fiche',
            champs: [
              { nom: 't', type: NOMBRE },
              { nom: 'y', type: { genre: 'liste', de: NOMBRE } },
            ],
          },
        };
      }
      case 'decouper':
        attendre(0, 'texte', 'un texte à découper');
        attendre(1, 'texte', 'le séparateur en texte (decouper phrase par " ")');
        return { genre: 'liste', de: TEXTE };
      case 'joindre':
        attendre(0, 'liste', 'une liste à joindre');
        attendre(1, 'texte', 'le séparateur en texte (joindre mots avec ", ")');
        return TEXTE;
      case 'caracteres':
        attendre(0, 'texte', 'un texte');
        attendre(1, 'nombre', 'une position en nombre (la première est 1)');
        if (expression.arguments[2]) attendre(2, 'nombre', 'une position en nombre (la première est 1)');
        for (const position of expression.arguments.slice(1)) {
          if (position.type === 'Nombre' && (!Number.isInteger(position.valeur) || position.valeur < 1)) this.erreur(`${mot} : la position est un nombre entier, à partir de 1 (caractere 1 de nom est le premier).`, expression.ligne);
        }
        return TEXTE;
      case 'place':
        attendre(0, 'texte', 'le texte cherché');
        attendre(1, 'texte', 'le texte où chercher');
        return NOMBRE;
      case 'sansEspaces':
        attendre(0, 'texte', 'un texte');
        return TEXTE;
      case 'decimalDuServeur':
        return DECIMAL;
      case 'octetsDuServeur':
        return OCTETS;
      case 'enDecimal':
        if (types[0]?.genre !== 'nombre' && types[0]?.genre !== 'decimal') attendre(0, 'texte', 'un nombre ou un texte décimal');
        return DECIMAL;
      case 'trierDecimaux':
        return listeDe(DECIMAL);
      case 'agregatDecimal':
      case 'additionDecimale':
      case 'soustractionDecimale':
      case 'produitDecimal':
      case 'divisionDecimale':
        return DECIMAL;
      case 'comparerDecimaux':
      case 'comparerOctets':
      case 'compterOctets':
      case 'elementOctets':
        return NOMBRE;
      case 'octetsDe':
        attendre(0, 'texte', 'un texte');
        return OCTETS;
      case 'texteDesOctets':
        attendre(0, 'octets', 'des octets');
        return TEXTE;
      case 'formaterDecimal':
        return TEXTE;
      case 'enNombre':
        if (types[0]?.genre === 'decimal') return NOMBRE;
        attendre(0, 'texte', 'un texte qui contient un nombre (en nombre de "42")');
        return NOMBRE;
      case 'lireJson':
        attendre(0, 'texte', 'un texte écrit en JSON');
        return INCONNU;
      case 'enJson': {
        const source = types[0] && this.sourceDeLaDonnee(types[0]);
        if (source !== undefined) this.resultat.jsonDesSources.set(expression, source);
        return TEXTE;
      }
      case 'puissance':
        if (types[0]?.genre === 'formule' || types[1]?.genre === 'formule') {
          for (let i = 0; i < 2; i++) {
            const t = types[i];
            if (t) this.resultat.symbolique.typesNoeuds.set(expression.arguments[i]!, t);
            if (t && estConnu(t) && t.genre !== 'formule' && t.genre !== 'nombre' && t.genre !== 'decimal') {
              this.erreur(`« puissance de » sur une formule attend une formule ou un nombre ; ici c'est ${decrireType(t)}.`, expression.ligne);
            }
          }
          this.resultat.symbolique.expressionsFormules.add(expression);
          return FORMULE;
        }
        attendre(0, 'nombre', 'un nombre');
        attendre(1, 'nombre', 'un exposant en nombre (puissance de 2 par 10)');
        return NOMBRE;
      case 'valeurAbsolue':
        if (types[0]?.genre === 'formule') {
          this.resultat.symbolique.typesNoeuds.set(expression.arguments[0]!, types[0]);
          this.resultat.symbolique.expressionsFormules.add(expression);
          return FORMULE;
        }
        attendre(0, 'nombre', 'un nombre');
        // « valeur absolue de d » : une mesure garde son unité.
        return nombreEn(types[0] ? dimensionDe(types[0]) : undefined);
      case 'arrondiInferieur':
      case 'arrondiSuperieur':
        attendre(0, 'nombre', 'un nombre');
        // « valeur absolue de d » : une mesure garde son unité.
        return nombreEn(types[0] ? dimensionDe(types[0]) : undefined);
      case 'sinus':
      case 'cosinus':
        if (types[0]?.genre === 'formule') {
          this.resultat.symbolique.typesNoeuds.set(expression.arguments[0]!, types[0]);
          this.resultat.symbolique.expressionsFormules.add(expression);
          return FORMULE;
        }
        attendre(0, 'nombre', 'un angle en radians, en nombre');
        this.angleAttendu(mot, expression.arguments[0], types[0], expression.ligne);
        return NOMBRE;
      case 'pi':
        return NOMBRE;
      case 'hasardGraine':
        attendre(0, 'nombre', 'la plus petite valeur en nombre');
        attendre(1, 'nombre', 'la plus grande valeur en nombre');
        attendre(2, 'nombre', 'une graine en nombre (avec la graine 42)');
        return NOMBRE;
      case 'heureLocale':
      case 'heureDansFuseau':
      case 'dateEtHeure':
        attendre(0, 'texte', expression.operation === 'dateEtHeure' ? 'une date écrite en texte' : 'un instant');
        attendre(1, 'texte', 'un nom de fuseau');
        verifierFuseaux(expression, this.erreur.bind(this));
        // « date et heure "{demain} 00:00" » : le texte est lu par la machine. Une date y garde AAAA-MM-JJ, un nombre
        // n'a pas d'espace de milliers ; l'habillage français reste pour ce qui s'affiche.
        for (const argument of expression.arguments) {
          if (argument?.type !== 'Chaine') continue;
          for (const partie of argument.parties) {
            this.partiesBrutes.add(partie);
            this.resultat.formats.delete(partie);
            this.resultat.unitesAffichees.delete(partie);
          }
        }
        return TEXTE;
      case 'fuseauHoraire':
        return TEXTE;
      case 'annee':
      case 'mois':
      case 'jourDuMois':
      case 'jourDeLaSemaine':
        attendre(0, 'texte', 'une date (aujourd\'hui, ou un texte AAAA-MM-JJ)');
        return expression.operation === 'jourDeLaSemaine' ? TEXTE : NOMBRE;
      case 'correspond':
        attendre(0, 'texte', 'un texte');
        attendre(1, 'texte', 'un motif en texte (correspond au motif "^[0-9]+$")');
        return BOOLEEN;
      case 'trouverMotif':
        attendre(0, 'texte', 'un motif en texte (trouver le motif "[0-9]+" dans t)');
        attendre(1, 'texte', 'le texte où chercher');
        return listeDe(TEXTE);
      case 'remplacerMotif':
        attendre(0, 'texte', 'un motif en texte');
        attendre(1, 'texte', 'le texte qui remplace');
        attendre(2, 'texte', 'le texte où remplacer');
        return TEXTE;
      case 'dictionnaireVide':
        return INCONNU;
      case 'valeurDans':
        dictionnaire(1);
        return INCONNU;
      case 'cles':
        dictionnaire(0);
        return { genre: 'liste', de: TEXTE };
      case 'aLaCle':
        dictionnaire(1);
        return BOOLEEN;
      // Les ensembles : une liste où chaque valeur n'est qu'une fois.
      case 'ensembleVide':
        return ensembleDe(INCONNU);
      case 'ensembleDe':
        return ensembleDe(collection(0));
      case 'union':
      case 'intersection':
      case 'difference': {
        const a = collection(0);
        const b = collection(1);
        if (estConnu(a) && estConnu(b) && !compatibles(a, b)) this.erreur(`${mot} réunit des valeurs d'une même sorte ; ici ${decrireType(a)} et ${decrireType(b)}.`, expression.ligne);
        return ensembleDe(estConnu(a) ? a : b);
      }
      // Les nombres du matériel, sur 32 bits sans signe (src/parser/binaire.ts).
      case 'etBinaire':
      case 'ouBinaire':
      case 'ouExclusif':
      case 'decalageGauche':
      case 'decalageDroite':
        attendre(0, 'nombre', 'un nombre entier (de 0 à 4294967295)');
        attendre(1, 'nombre', expression.operation.startsWith('decalage') ? 'un nombre de bits (de 0 à 31)' : 'un nombre entier (de 0 à 4294967295)');
        return { genre: 'nombre', entier: true };
      case 'nonBinaire':
        attendre(0, 'nombre', 'un nombre entier (de 0 à 4294967295)');
        return { genre: 'nombre', entier: true };
      case 'bit':
        attendre(0, 'nombre', 'un nombre entier (de 0 à 4294967295)');
        attendre(1, 'nombre', 'le rang du bit (de 0 à 31)');
        return BOOLEEN;
      case 'entierDeOctets':
        // Une trame lue sur un bus (une liste de nombres) ou de vrais octets (octets de …, lire les octets du fichier).
        if (types[0]?.genre !== 'octets') attendre(0, 'liste', 'une liste d\'octets');
        attendre(1, 'nombre', 'la position du premier octet');
        attendre(2, 'nombre', 'la position du dernier octet');
        return { genre: 'nombre', entier: true };
      case 'logarithme':
      case 'exponentielle':
      case 'tangente':
        if (types[0]?.genre === 'formule') {
          this.resultat.symbolique.typesNoeuds.set(expression.arguments[0]!, types[0]);
          this.resultat.symbolique.expressionsFormules.add(expression);
          return FORMULE;
        }
        attendre(0, 'nombre', expression.operation === 'tangente' ? 'un angle en radians, en nombre' : 'un nombre');
        if (expression.operation === 'tangente') this.angleAttendu(mot, expression.arguments[0], types[0], expression.ligne);
        return NOMBRE;
      case 'mediane':
      case 'ecartType': {
        const surColonne = analyserAgregatDeColonne(this.hoteTableaux(), expression, expression.operation, expression.arguments[0]!);
        if (surColonne) return surColonne;
        listeNombres(0);
        return NOMBRE;
      }
      case 'variance': {
        const u = dimensionDe(listeNombres(0));
        return nombreEn(u ? multiplierDimensions(u, u) : undefined);
      }
      case 'ecartTypeEchantillon': {
        const u = dimensionDe(listeNombres(0));
        return nombreEn(u);
      }
      case 'quantile': {
        attendre(0, 'nombre', 'une proportion entre 0 et 1, en nombre');
        const u = dimensionDe(listeNombres(1));
        return nombreEn(u);
      }
      case 'covariance': {
        const [e0, e1] = deuxListesNombres();
        const u0 = dimensionDe(e0), u1 = dimensionDe(e1);
        return nombreEn(u0 && u1 ? multiplierDimensions(u0, u1) : (u0 ?? u1));
      }
      case 'correlation':
        deuxListesNombres();
        return NOMBRE;
      case 'regressionLineaire': {
        const [e0, e1] = deuxListesNombres();
        const u0 = dimensionDe(e0), u1 = dimensionDe(e1);
        const uPente = u0 && u1 ? diviserDimensions(u1, u0) : (u1 ?? (u0 ? diviserDimensions(SANS_UNITE, u0) : undefined));
        return {
          genre: 'fiche',
          champs: [
            { nom: 'ordonnee', type: nombreEn(u1) },
            { nom: 'pente', type: nombreEn(uPente) },
            { nom: 'r2', type: NOMBRE },
          ],
        };
      }
      case 'testStudent':
        deuxListesNombres();
        return {
          genre: 'fiche',
          champs: [
            { nom: 'p', type: NOMBRE },
            { nom: 't', type: NOMBRE },
          ],
        };
      case 'transformeeFourier': {
        const u = dimensionDe(listeNombres(0));
        return {
          genre: 'liste',
          de: {
            genre: 'fiche',
            champs: [
              { nom: 'amplitude', type: nombreEn(u) },
              { nom: 'imaginaire', type: nombreEn(u) },
              { nom: 'phase', type: NOMBRE },
              { nom: 'reelle', type: nombreEn(u) },
            ],
          },
        };
      }
      case 'spectre': {
        const u = dimensionDe(listeNombres(0));
        return { genre: 'liste', de: nombreEn(u) };
      }
      case 'transformeeInverseFourier': {
        const elem = collection(0);
        let unite: Dimension | undefined;
        if (estConnu(elem)) {
          const deplie = this.deplier(elem);
          const re = deplie.genre === 'fiche' ? deplie.champs.find((c) => c.nom === 'reelle') : undefined;
          const im = deplie.genre === 'fiche' ? deplie.champs.find((c) => c.nom === 'imaginaire') : undefined;
          if (!re || !im || (estConnu(re.type) && re.type.genre !== 'nombre') || (estConnu(im.type) && im.type.genre !== 'nombre')) {
            this.erreur(`${mot} attend une liste de points (avec reelle et imaginaire) ; ${decrire(expression.arguments[0])} est ${decrireListe(types[0]!)}.`, expression.ligne);
          } else {
            unite = dimensionDe(re.type);
          }
        }
        return { genre: 'liste', de: nombreEn(unite) };
      }
      case 'inverse': {
        const type = types[0];
        if (type && estConnu(type) && type.genre !== 'liste' && type.genre !== 'texte') this.erreur(`${mot} retourne une liste ou un texte ; ${decrire(expression.arguments[0])} est ${decrireType(type)}.`, expression.ligne);
        return type ?? INCONNU;
      }
      case 'sansDoublons':
        return listeDe(collection(0));
      case 'tranche':
        attendre(1, 'nombre', 'la première position, en nombre');
        attendre(2, 'nombre', 'la dernière position, en nombre');
        return listeDe(collection(0));
      case 'empreinte':
      case 'enBase64':
      case 'enHexadecimal':
        if (types[0]?.genre !== 'octets') attendre(0, 'texte', 'un texte ou des octets');
        return TEXTE;
      case 'depuisBase64':
        attendre(0, 'texte', 'un texte');
        return TEXTE;
      case 'identifiantUnique':
        return TEXTE;
      case 'lireCsv':
        attendre(0, 'texte', 'le texte d\'un fichier CSV');
        return listeDe(INCONNU);
      case 'enCsv':
        collection(0);
        return TEXTE;
    }
    return INCONNU;
  }

  /** Une tâche ou un canal : dans un événement, le programme ou une fonction (qui attend alors) ; jamais dans ce qu'une page affiche. */
  private permisPourTache(): boolean {
    return this.dansProgramme || this.fonctionOuverte !== undefined || this.contexteActuel === 'evenement';
  }

  /** Une attente de canal ou de tâche : une fonction qui la contient attend à son tour. */
  private attenteDeCanal(mot: string, ligne: number): boolean {
    if (!this.permisPourTache()) {
      this.erreur(`« ${mot} » s'écrit dans un événement, le programme ou une fonction : ce qu'une page affiche se calcule sans attendre.`, ligne);
      return false;
    }
    if (this.fonctionOuverte) this.resultat.fonctionsQuiAttendent.add(this.fonctionOuverte.info.definition.nom);
    return true;
  }

  /** « lancer tache f(x) dans t », « attendre t », « arreter t », « envoyer v dans m », « recevoir v depuis m », « fermer m ». */
  private tacheOuCanal(instruction: Extract<Instruction, { type: 'LancementTache' | 'FinDeTache' | 'OperationCanal' }>): void {
    const mot =
      instruction.type === 'LancementTache' ? 'lancer tache' : instruction.type === 'FinDeTache' ? `${instruction.operation} …` : { envoyer: 'envoyer … dans', recevoir: 'recevoir … depuis', fermer: 'fermer' }[instruction.operation];
    const attend = (instruction.type === 'FinDeTache' && instruction.operation === 'attendre') || (instruction.type === 'OperationCanal' && instruction.operation === 'recevoir');
    if (attend ? !this.attenteDeCanal(mot, instruction.ligne) : !this.permisPourTache()) {
      if (!attend) this.erreur(`« ${mot} » s'écrit dans un événement, le programme ou une fonction : ce qu'une page affiche se calcule sans attendre.`, instruction.ligne);
      return;
    }
    if (this.contexteActuel === 'evenement') this.cadre.attente = true;
    if (instruction.type === 'LancementTache') {
      const appel = instruction.appel;
      if (!this.fonctions.has(appel.nom)) {
        this.erreur(`« lancer tache » lance une fonction écrite dans le fichier ; « ${appel.nom} » n'en est pas une.${proposerNom(appel.nom, [...this.fonctions.keys()])}`, instruction.ligne);
        return;
      }
      this.typeDe(appel);
      if (instruction.variable && this.declarerOuChanger(instruction.variable, { genre: 'tache' }, instruction.ligne)) this.resultat.declarationsDeTaches.add(instruction);
      return;
    }
    const type = this.typeDe(instruction.type === 'FinDeTache' ? instruction.tache : instruction.canal);
    const attendu = instruction.type === 'FinDeTache' ? 'tache' : 'canal';
    if (estConnu(type) && type.genre !== attendu) {
      const exemple = attendu === 'tache' ? 'lancer tache compter(10) dans t' : 'variable m = canal';
      this.erreur(`« ${mot} » ${attendu === 'tache' ? 'attend une tâche' : 'attend un canal'} (${exemple}) ; ${decrire(instruction.type === 'FinDeTache' ? instruction.tache : instruction.canal)} est ${decrireType(type)}.`, instruction.ligne);
      return;
    }
    if (instruction.type !== 'OperationCanal') return;
    const canal = type.genre === 'canal' ? type : undefined;
    if (instruction.operation === 'envoyer') {
      const envoye = this.typeDe(instruction.valeur!);
      if (canal && estConnu(canal.de) && estConnu(envoye) && !compatibles(canal.de, envoye)) {
        const contenu = decrireListe(listeDe(canal.de)).replace(/^une liste de /, 'des ').replace(/^une liste$/, `des valeurs comme ${decrireType(canal.de)}`);
        this.erreur(`ce canal passe ${contenu} ; ${decrire(instruction.valeur!)} est ${decrireType(envoye)}.`, instruction.ligne);
      }
      // Un canal tout neuf prend la sorte de la première valeur envoyée.
      const symbole = instruction.canal.type === 'Reference' ? this.portees.chercher(instruction.canal.nom) : undefined;
      if (symbole && canal && !estConnu(canal.de) && estConnu(envoye)) symbole.type = { genre: 'canal', de: envoye };
      return;
    }
    if (instruction.operation === 'recevoir') this.resultat.typesDeReception.set(instruction, canal?.de ?? INCONNU);
    if (instruction.operation === 'recevoir' && this.declarerOuChanger(instruction.variable!, canal?.de ?? INCONNU, instruction.ligne)) this.resultat.declarationsDeTaches.add(instruction);
  }

  /** « recevoir v depuis m », « lancer tache … dans t » : la variable est déclarée ici, ou changée si elle l'est déjà. */
  private declarerOuChanger(nom: string, type: TypeValeur, ligne: number): boolean {
    const symbole = this.portees.chercher(nom);
    if (!symbole) {
      this.declarer(nom, ligne, type);
      return true;
    }
    if (!compatibles(symbole.type, type)) this.erreur(`« ${nom} » est ${decrireType(symbole.type)}, et ce qu'il reçoit ici est ${decrireType(type)}.`, ligne);
    return false;
  }

  /** « sinus de 30 degres » : un angle (en degrés ou en radians), ou un nombre sans unité, lu en radians. */
  private angleAttendu(mot: string, argument: Expression | undefined, type: TypeValeur | undefined, ligne: number): void {
    const dimension = type ? dimensionDe(type) : undefined;
    if (argument && dimension && !memesDimensions(dimension, DIMENSION_ANGLE)) this.erreur(`${mot} attend un angle (30 degres, 0,5 radian) ; ${decrire(argument)} est ${decrireDimension(dimension)}.`, ligne);
  }

  /** « … dont … », « trier … par … », « premier de … », « les n premiers de … » (tâche 2). */
  private operationDeListe(expression: Extract<Expression, { type: 'Filtre' | 'Tri' | 'Premier' | 'Premiers' | 'Groupement' }>): TypeValeur {
    const type = this.typeDe(expression.liste);
    // Sur un tableau de données : le même schéma, vérifié colonne par colonne (tableaux.ts).
    if (type.genre === 'tableau') return analyserListeDeTableau(this.hoteTableaux(), expression, type);
    if (estConnu(type) && type.genre !== 'liste') {
      const mot = { Filtre: '« dont »', Tri: '« trier »', Premier: '« premier de »', Premiers: '« les … premiers de »', Groupement: '« grouper »' }[expression.type];
      this.erreur(`${mot} s'applique à une liste ; ${decrire(expression.liste)} est ${decrireType(type)}.`, expression.ligne);
      return INCONNU;
    }
    const vu = leProbable(type);
    const element = type.genre === 'liste' ? type.de : probablement(vu.genre === 'liste' ? vu.de : undefined);
    const champs = this.champsDesElements(leProbable(element)).map((c) => (estConnu(element) ? c : { ...c, type: probablement(c.type) }));
    const inconnu = (nom: string) =>
      this.erreur(
        `« ${nom} » n'est pas un champ des éléments de ${decrire(expression.liste)}. Champs : ${champs.map((c) => c.nom).join(', ')}.${proposerNom(nom, champs.map((c) => c.nom))}`,
        expression.ligne,
      );
    switch (expression.type) {
      case 'Groupement': {
        if (estConnu(element) && !champs.length) {
          this.erreur(`« grouper » range une liste de fiches ou de données du serveur par un de leurs champs ; ${decrire(expression.liste)} est ${decrireListe(type)}.`, expression.ligne);
          return INCONNU;
        }
        const champ = champs.find((c) => c.nom === expression.champ);
        if (!champ && estConnu(element)) inconnu(expression.champ);
        if (champ?.enSecret) this.erreur(`le champ « ${champ.nom} » est « en secret » : impossible de grouper sur un champ chiffré.`, expression.ligne);
        // Chaque groupe : son nom (la valeur commune du champ) et ses éléments.
        return { genre: 'liste', de: { genre: 'fiche', champs: [{ nom: 'nom', type: champ?.type ?? INCONNU }, { nom: 'elements', type }] } };
      }
      case 'Filtre': {
        if (estConnu(element) && !champs.length) {
          this.erreur(`« dont » filtre une liste de fiches ou de données du serveur ; ${decrire(expression.liste)} est ${decrireListe(type)}.`, expression.ligne);
          return type;
        }
        // Les noms de la condition qui ne sont ni des champs ni des variables visibles.
        const absents = nomsLus(expression.test).filter((n) => !champs.some((c) => c.nom === n) && !this.portees.chercher(n));
        if (absents.length > 0 && champs.length > 0) {
          inconnu(absents[0]);
          return type;
        }
        for (const n of nomsLus(expression.test)) {
          if (champs.find((c) => c.nom === n)?.enSecret) {
            this.erreur(`le champ « ${n} » est « en secret » : impossible de chercher ou filtrer sur un champ chiffré.`, expression.ligne);
          }
        }
        // Les champs de chaque élément se lisent par leur nom, le temps de la condition.
        this.portees.ouvrir();
        for (const c of champs) this.portees.declarerSymbole({ nom: c.nom, ligne: expression.ligne, type: c.type });
        this.comparaison(expression.test);
        this.portees.fermer();
        this.resultat.filtres.set(expression, champs.map((c) => c.nom));
        return type;
      }
      case 'Tri': {
        if (expression.champ === undefined) {
          if (element.genre === 'decimal') this.resultat.listesDecimales.add(expression);
          this.resultat.tris.set(expression, element.genre === 'texte' ? 'texte' : 'nombre');
          return type;
        }
        const champ = champs.find((c) => c.nom === expression.champ);
        if (!champ) {
          if (estConnu(element)) inconnu(expression.champ);
          return type;
        }
        if (champ.enSecret) this.erreur(`le champ « ${champ.nom} » est « en secret » : impossible de trier sur un champ chiffré.`, expression.ligne);
        this.resultat.tris.set(expression, champ.type.genre === 'texte' ? 'texte' : 'nombre');
        return type;
      }
      case 'Premier':
        return element;
      case 'Premiers': {
        const nombre = this.typeDe(expression.nombre);
        if (estConnu(nombre) && nombre.genre !== 'nombre') this.erreur('« les … premiers de » attend un nombre.', expression.ligne);
        return type;
      }
    }
  }

  /** Les champs d'un élément : ceux d'une fiche, ou d'une donnée du serveur (avec son identifiant). */
  private champsDesElements(element: TypeValeur): { nom: string; type: TypeValeur; enSecret?: true }[] {
    if (element.genre === 'fiche') return element.champs;
    if (element.genre === 'donnee') {
      const donnee = this.liens.donnees.get(element.nom);
      return donnee ? [{ nom: 'id', type: TEXTE }, ...donnee.champs.map((c) => ({ nom: c.nom, type: this.typeDeChamp(c.type), ...(c.enSecret ? { enSecret: true as const } : {}) }))] : [];
    }
    return [];
  }

  /** La sorte du champ que désigne « champ "…" », s'il est trouvé. */
  private sorteDuChamp(expression: Extract<Expression, { type: 'Champ' }>): Element['sorte'] {
    const resolution = this.resoudreChamp(expression.nom);
    return 'ids' in resolution ? this.elements.parId(resolution.ids[0])?.noeud.sorte : undefined;
  }

  private calcul(calcul: Extract<Expression, { type: 'Calcul' }>, decimalAttendu = false): TypeValeur {
    const gaucheEcrit = estCalculEcrit(calcul.gauche);
    const droiteEcrite = estCalculEcrit(calcul.droite);
    const gaucheDecimale = () => this.versLaCase(calcul.gauche, DECIMAL, (e) => { calcul.gauche = e; });
    const droiteDecimale = () => this.versLaCase(calcul.droite, DECIMAL, (e) => { calcul.droite = e; });
    let typeGauche = decimalAttendu ? gaucheDecimale() : gaucheEcrit ? NOMBRE : this.typeDe(calcul.gauche);
    let typeDroite = decimalAttendu ? droiteDecimale() : droiteEcrite ? NOMBRE : this.typeDe(calcul.droite);
    if (decimalAttendu || typeGauche.genre === 'decimal' || typeDroite.genre === 'decimal') {
      if (!decimalAttendu && gaucheEcrit) typeGauche = gaucheDecimale();
      if (!decimalAttendu && droiteEcrite) typeDroite = droiteDecimale();
      if ([typeGauche, typeDroite].some((type) => estConnu(type) && type.genre !== 'decimal')) {
        this.erreur(MELANGE_DECIMAL, calcul.ligne);
      } else {
        this.resultat.calculsDecimaux.set(calcul, OPERATIONS_DECIMALES[calcul.operateur]);
      }
      return DECIMAL;
    }
    if (gaucheEcrit) typeGauche = this.typeDe(calcul.gauche);
    if (droiteEcrite) typeDroite = this.typeDe(calcul.droite);
    // Propagation symbolique exacte : dès qu'un opérande est une formule, tout le calcul devient une formule exacte.
    if (typeGauche.genre === 'formule' || typeDroite.genre === 'formule') {
      this.resultat.symbolique.typesNoeuds.set(calcul.gauche, typeGauche);
      this.resultat.symbolique.typesNoeuds.set(calcul.droite, typeDroite);
      for (const [membre, type] of [[calcul.gauche, typeGauche], [calcul.droite, typeDroite]] as const) {
        if (estConnu(type) && type.genre !== 'formule' && type.genre !== 'nombre' && type.genre !== 'decimal') {
          this.erreur(`impossible de combiner une formule et ${decrireType(type)} avec « ${calcul.operateur} » (${decrire(membre)}).`, calcul.ligne);
        }
      }
      if (calcul.operateur === '/' && calcul.droite.type === 'Nombre' && calcul.droite.valeur === 0) {
        this.erreur('division par zéro dans une formule : le dénominateur après « / » ne peut pas être 0.', calcul.ligne);
      }
      this.resultat.symbolique.expressionsFormules.add(calcul);
      return FORMULE;
    }
    // « a + b », « a - b » : deux matrices ; « 2 * a » : un nombre et une matrice.
    if ((calcul.operateur === '+' || calcul.operateur === '-') && estMatrice(typeGauche) && estMatrice(typeDroite) && (estMatriceConnue(typeGauche) || estMatriceConnue(typeDroite))) {
      this.resultat.calculsMatrices.set(calcul, { operation: calcul.operateur === '+' ? 'additionMatrices' : 'soustractionMatrices' });
      return MATRICE;
    }
    if (calcul.operateur === '*' && ((typeGauche.genre === 'nombre' && estMatriceConnue(typeDroite)) || (typeDroite.genre === 'nombre' && estMatriceConnue(typeGauche)))) {
      this.resultat.calculsMatrices.set(calcul, { operation: 'echelleMatrice', ...(typeDroite.genre === 'nombre' ? { nombreADroite: true as const } : {}) });
      return MATRICE;
    }
    const resultat = this.calculDesUnites(calcul, typeGauche, typeDroite);
    for (const [membre, type] of [[calcul.gauche, typeGauche], [calcul.droite, typeDroite]] as const) {
      if (estConnu(type) && type.genre !== 'nombre') {
        if (estMatriceConnue(type)) {
          this.erreur(`${decrire(membre)} est une matrice ; « ${calcul.operateur} » ${calcul.operateur === '*' ? 'multiplie une matrice par un nombre (2 * a) ; deux matrices se multiplient avec « fois » (a fois b)' : calcul.operateur === '/' ? 'ne divise pas une matrice : multipliez par son inverse (a fois matrice inverse de b)' : 'réunit deux matrices'}.`, calcul.ligne);
          continue;
        }
        const conseil =
          type.genre === 'texte' && calcul.operateur === '+'
            ? ' Pour coller du texte, écrivez par exemple : "Total : {total}"'
            : '';
        this.erreur(
          `${decrire(membre)} est ${decrireType(type)} ; « ${calcul.operateur} » calcule avec des nombres.${conseil}`,
          calcul.ligne,
        );
      }
    }
    if (calcul.operateur === '/' && calcul.droite.type === 'Nombre' && calcul.droite.valeur === 0) {
      this.erreur('division par zéro : le nombre après « / » ne peut pas être 0.', calcul.ligne);
    }
    return resultat;
  }

  /**
   * Les unités d'un calcul : « + » et « - » gardent l'unité et la veulent la même des deux côtés, « * » et « / »
   * multiplient et divisent les dimensions (« distance / duree » est une vitesse).
   */
  private calculDesUnites(calcul: Extract<Expression, { type: 'Calcul' }>, gauche: TypeValeur, droite: TypeValeur): TypeValeur {
    const ug = dimensionDe(gauche);
    const ud = dimensionDe(droite);
    if (!ug && !ud) return NOMBRE;
    if (calcul.operateur === '*') return nombreEn(ug && ud ? multiplierDimensions(ug, ud) : (ug ?? ud));
    if (calcul.operateur === '/') return nombreEn(ug && ud ? diviserDimensions(ug, ud) : ug ?? diviserDimensions(SANS_UNITE, ud!));
    if (ug && ud && !memesDimensions(ug, ud)) {
      this.erreur(`« ${calcul.operateur} » ${calcul.operateur === '+' ? 'additionne' : 'soustrait'} des mesures de même sorte ; ${decrire(calcul.gauche)} est ${decrireDimension(ug)}, ${decrire(calcul.droite)} est ${decrireDimension(ud)}.`, calcul.ligne);
      return NOMBRE;
    }
    // « d + 5 » : le 5 n'a pas d'unité ; on écrit « d + 5 metres ».
    const seul = !ug ? calcul.gauche : !ud ? calcul.droite : undefined;
    if (seul && nombreSansUnite(seul)) {
      this.erreur(`${nombreEcritTel(seul)} n'a pas d'unité, et l'autre côté de « ${calcul.operateur} » est ${decrireDimension(ug ?? ud)} : écrivez son unité, par exemple ${(seul as { valeur: number }).valeur} ${motDeLUnite(ug ?? ud!)}.`, calcul.ligne);
    }
    return nombreEn(ug ?? ud);
  }


  /** « ajouter lu à tous » quand « lu » commence à rien et qu'aucun « si » autour ne le regarde : tsc refuserait le code produit. */
  private avertirSiRien(modification: ModificationListe): void {
    const { valeur, operation, liste, ligne } = modification;
    if (operation !== 'ajouter' || valeur.type !== 'Reference' || this.testees.some((test) => test.includes(`"${valeur.nom}"`))) return;
    const origine = this.portees.chercher(valeur.nom)?.origine;
    if (origine?.type === 'Variable' && origine.valeur.type === 'Rien') {
      this.avertissement(`« ${valeur.nom} » peut encore être rien ici : ajoutez-le à « ${liste} » sous « si ${valeur.nom} est different de rien : ».`, ligne);
    }
  }

  private modificationListe(modification: ModificationListe, contexte: Contexte): void {
    if (contexte === 'vue') this.horsEvenement(modification.operation, modification.ligne);

    const typeListe = this.portees.chercher(modification.liste)?.type;
    if (typeListe?.genre === 'elementXml' && modification.operation === 'ajouter') {
      if (!modification.liaisonAjout) this.erreur('écrivez « ajouter enfant a parent » pour ajouter un élément XML.', modification.ligne);
      const parent: Expression = { type: 'Reference', nom: modification.liste, ligne: modification.ligne };
      this.operationGeneraliste({ type: 'OperationGeneraliste', operation: 'ajouterXml', arguments: [modification.valeur, parent], ligne: modification.ligne });
      this.resultat.ajoutsXml.add(modification);
      return;
    }
    const attendu = modification.operation === 'ajouter' && typeListe?.genre === 'liste' && typeListe.de.genre === 'decimal' ? typeListe.de : undefined;
    const typeValeur = this.versLaCase(modification.valeur, attendu, (e) => { modification.valeur = e; });
    this.avertirSiRien(modification);
    const symbole = this.variable(modification.liste, modification.ligne);
    if (symbole?.origine?.type === 'Variable' && symbole.origine.fichierDonnees) {
      this.erreur(`« ${modification.liste} » vient d'un fichier : on peut la lire, pas la changer. Pour la modifier, copiez-la : variable mes_${modification.liste} = ${modification.liste}.`, modification.ligne);
      return;
    }
    if (!symbole || this.estCalcul(symbole, modification.ligne)) return;

    const type = symbole.type;
    // « variable d = dictionnaire vide » : un dictionnaire n'a pas de type précis, mais son origine le dit.
    if (!estConnu(type) && symbole.origine?.type === 'Variable' && symbole.origine.valeur.type === 'OperationGeneraliste' && symbole.origine.valeur.operation === 'dictionnaireVide') {
      this.erreur(`« ${modification.liste} » est un dictionnaire ; on ne peut ajouter ou retirer que dans une liste. Pour une clé, écrivez : changer valeur de "cle" dans ${modification.liste} par …`, modification.ligne);
      return;
    }
    if (estConnu(type) && type.genre !== 'liste') {
      this.erreur(
        `« ${modification.liste} » est ${decrireType(type)} ; on ne peut ajouter ou retirer que dans une liste.`,
        modification.ligne,
      );
      return;
    }
    if (type.genre !== 'liste') return;
    if (type.ensemble && modification.operation === 'ajouter') this.resultat.ajoutsUniques.add(modification);

    if (!estConnu(type.de)) {
      // Une liste vide prend le type de ce qu'on y ajoute.
      if (modification.operation === 'ajouter' && estConnu(typeValeur)) {
        symbole.type = listeDe(typeValeur);
        if (symbole.origine) this.resultat.types.set(symbole.origine, symbole.type);
      }
    } else if (!compatibles(type.de, typeValeur)) {
      const verbe = modification.operation === 'ajouter' ? 'y ajouter' : 'en retirer';
      this.erreur(
        `« ${modification.liste} » est ${decrireListe(type)} ; on ne peut pas ${verbe} ${decrireType(typeValeur)}.`,
        modification.ligne,
      );
    }
  }

  /** Un calcul, ou ce qu'un composant a reçu, ne se change pas : on le signale et on renvoie vrai. */
  private estCalcul(symbole: Symbole, ligne: number): boolean {
    if (this.parametres.some((p) => p.nom === symbole.nom && p.ligne === symbole.ligne)) {
      this.erreur(`« ${symbole.nom} » est un paramètre de ce composant : il montre ce que la page lui donne, sans le changer. Écrivez l'événement dans la page, ou gardez une copie (variable copie = ${symbole.nom}).`, ligne);
      return true;
    }
    if (symbole.origine?.type !== 'Variable' || !symbole.origine.calcul) return false;
    if (symbole.origine.constante) {
      this.erreur(`« ${symbole.nom} » est une constante : sa valeur ne change pas (ligne ${symbole.ligne}). Écrivez « variable ${symbole.nom} = … » si elle doit changer.`, ligne);
      return true;
    }
    this.erreur(
      `« ${symbole.nom} » est un calcul : sa valeur se recalcule seule (ligne ${symbole.ligne}). Changez plutôt les variables dont il dépend.`,
      ligne,
    );
    return true;
  }

  private interpolations(chaine: LitteralChaine): void {
    for (const partie of chaine.parties) {
      if (partie.type !== 'variable') continue;
      // « {d en kilometres} », « {v en kilometres par heure} » : une mesure convertie à l'affichage.
      if (this.conversionDUnite(partie, chaine.ligne)) continue;
      // « {constante e} », « {infini} » : constantes symboliques exactes dans un texte.
      const brute = partie.valeur.trim();
      if (brute === 'constante e' || (brute === 'infini' && !this.portees.chercher('infini'))) {
        this.calculDuTexte(partie, { chemin: brute }, chaine.ligne);
        continue;
      }
      // « {prix en FC} » (argent) et « {n article} » (pluriel).
      const habillage = habillageDe(partie.valeur);
      if ('erreur' in habillage) {
        this.erreur(habillage.erreur, chaine.ligne);
        continue;
      }
      // « {nombre de panier} », « {l.prix * l.quantite} » : un calcul, pas un simple nom.
      if ('majuscule' in habillage && habillage.majuscule) this.resultat.majuscules.add(partie);
      // « {taille(arbre)} » : l'appel d'une fonction est un calcul aussi, même sans espace.
      // « {pi} » : la constante du langage, quand aucune variable ne porte ce nom.
      // « {350 lux} », « {3 metres} » : un nombre écrit suivi d'une unité est une mesure (pas un pluriel : « {n article} »).
      if ('pluriel' in habillage && habillage.pluriel && /^[0-9]/.test(habillage.chemin)) {
        this.calculDuTexte(partie, { chemin: partie.valeur }, chaine.ligne);
        continue;
      }
      if (/[\s*+/()-]/.test(habillage.chemin) || (habillage.chemin === 'pi' && !this.portees.chercher('pi'))) {
        this.calculDuTexte(partie, habillage, chaine.ligne);
        continue;
      }
      if (habillage.chemin !== partie.valeur) this.resultat.chemins.set(partie, habillage.chemin);
      // « {p.prix} » : la variable, puis ses champs.
      const [racine, ...champs] = habillage.chemin.split('.');
      if (!this.portees.chercher(racine)) {
        this.erreur(
          `le texte utilise {${partie.valeur}}, mais la variable « ${racine} » n'est pas déclarée.${proposerNom(racine, this.portees.nomsVisibles())}`,
          chaine.ligne,
        );
        continue;
      }
      let expression: Expression = { type: 'Reference', nom: racine, ligne: chaine.ligne };
      for (const champ of champs) expression = { type: 'AccesChamp', objet: expression, champ, ligne: chaine.ligne };
      const type = champs.length > 0 ? this.typeDe(expression) : this.portees.chercher(racine)!.type;
      if (this.resultat.dimensionsImage.has(expression)) this.resultat.expressions.set(partie, expression);
      if (type.genre === 'decimal' && !habillage.pluriel && !('forme' in habillage && habillage.forme) && !('depuis' in habillage && habillage.depuis)) {
        this.resultat.formatsDecimaux.set(partie, { expression, devise: habillage.devise });
        continue;
      }
      if ('forme' in habillage && habillage.forme) {
        const attendu = habillage.forme === 'lettres' ? 'nombre' : 'texte';
        if (estConnu(type) && type.genre !== attendu) {
          this.erreur(`« ${habillage.chemin} » est ${decrireType(type)} ; « ${habillage.forme === 'lettres' ? 'en lettres' : 'en date longue'} » s'écrit après ${attendu === 'nombre' ? 'un nombre' : 'une date'}.`, chaine.ligne);
          continue;
        }
        this.resultat.formats.set(partie, habillage.forme);
        continue;
      }
      if ('depuis' in habillage && habillage.depuis) {
        if (estConnu(type) && type.genre !== 'texte') {
          this.erreur(`« ${habillage.chemin} » est ${decrireType(type)} ; « depuis » s'écrit après une date.`, chaine.ligne);
          continue;
        }
        this.resultat.formats.set(partie, 'depuis');
        continue;
      }
      if (habillage.devise || habillage.pluriel) {
        if (estConnu(type) && type.genre !== 'nombre') {
          const suite = habillage.devise ? `« en ${habillage.mot} »` : `« ${habillage.pluriel} »`;
          this.erreur(`« ${habillage.chemin} » est ${decrireType(type)} ; ${suite} s'écrit après un nombre.`, chaine.ligne);
          continue;
        }
        if (habillage.devise) this.resultat.formats.set(partie, habillage.devise);
        if (habillage.pluriel) this.resultat.pluriels.set(partie, habillage.pluriel);
        continue;
      }
      // Le format français : les nombres, les champs « date » du serveur, et les dates du programme.
      const vu = leProbable(type);
      if (vu.genre === 'nombre') this.resultat.formats.set(partie, 'nombre');
      if (vu.genre === 'booleen') this.resultat.booleensAffiches.add(partie);
      if (vu.genre === 'nombre' && vu.unite) this.resultat.unitesAffichees.set(partie, symboleDe(vu.unite));
      else if ((vu.genre === 'texte' && vu.date !== undefined) || (champs.length === 1 && this.estChampDate(racine, champs[0]))) this.resultat.formats.set(partie, 'date');
      else if (champs.length === 1 && this.portees.chercher(racine)?.type.genre === 'fiche' && type.genre === 'texte') {
        this.datesEnAttente.push({ partie, fiche: this.portees.chercher(racine)!.type as Extract<TypeValeur, { genre: 'fiche' }>, champ: champs[0] });
      }
      else if (champs.length === 0 && this.estUneDate(racine)) this.resultat.formats.set(partie, 'date');
      else if (champs.length === 0 && !estConnu(type) && this.fonctionOuverte) {
        const rang = this.fonctionOuverte.info.definition.parametres.findIndex((p) => p.nom === racine);
        if (rang >= 0) this.resultat.datesDesFonctions.push({ partie, info: this.fonctionOuverte.info, rang });
      }
    }
  }

  /** Les noms qui créent une valeur (« point avec x 3 », « cercle avec rayon 2 ») : les types déclarés et leurs formes. */
  private typesConstructibles(): string[] {
    return [...[...this.resultat.typesDeclares].filter(([, t]) => !(t.genre === 'fiche' && t.role)).map(([nom]) => nom), ...this.resultat.formes.keys()];
  }

  private calculDuTexte(partie: PartieChaine, habillage: { chemin: string; devise?: FormatDevise; forme?: 'dateLongue' | 'lettres' }, ligne: number): void {
    let expression: Expression;
    try {
      expression = avecNoms(lireExpressionDuTexte(habillage.chemin, ligne, this.typesConstructibles()), partie);
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
      this.erreur(`le texte utilise {${partie.valeur}}, que Humalis ne sait pas lire : ${erreur.message}.`, ligne);
      return;
    }
    const type = this.typeDe(expression);
    this.resultat.expressions.set(partie, expression);
    // « {annee de d} » : une année s'écrit sans l'espace des milliers (« 2026 », pas « 2 026 »).
    const annee = expression.type === 'OperationGeneraliste' && expression.operation === 'annee';
    if (type.genre === 'decimal' && !habillage.forme) this.resultat.formatsDecimaux.set(partie, { expression, devise: habillage.devise });
    else if (habillage.forme) this.resultat.formats.set(partie, habillage.forme);
    else if (habillage.devise) this.resultat.formats.set(partie, habillage.devise);
    else if (type.genre === 'nombre' && !annee) this.resultat.formats.set(partie, 'nombre');
    else if (type.genre === 'texte' && type.date !== undefined) this.resultat.formats.set(partie, 'date');
    if (type.genre === 'nombre' && type.unite && !habillage.devise && !habillage.forme) this.resultat.unitesAffichees.set(partie, symboleDe(type.unite));
  }

  /**
   * « {d en kilometres} » : la mesure divisée par la taille de l'unité, puis son symbole (« 1,5 km »). `false` quand
   * ce qui suit « en » n'est pas une unité (« {prix en euros} », « {jour en date longue} »).
   */
  private conversionDUnite(partie: PartieChaine, ligne: number): boolean {
    const lu = /^(.+?)\s+en\s+(.+)$/u.exec(partie.valeur.trim());
    const unite = lu ? uniteComposee(lu[2]!) : undefined;
    if (!lu || !unite) return false;
    let expression: Expression;
    try {
      expression = avecNoms(lireExpressionDuTexte(lu[1]!, ligne, this.typesConstructibles()), partie);
    } catch (erreur) {
      if (!(erreur instanceof ErreurSyntaxique)) throw erreur;
      this.erreur(`le texte utilise {${partie.valeur}}, que Humalis ne sait pas lire : ${erreur.message}.`, ligne);
      return true;
    }
    const type = this.typeDe(expression);
    if (estConnu(type) && type.genre !== 'nombre') {
      this.erreur(`« ${lu[1]} » est ${decrireType(type)} ; « en ${lu[2]} » s'écrit après une mesure (100 metres).`, ligne);
      return true;
    }
    const dimension = dimensionDe(type);
    if (estConnu(type) && (!dimension || !memesDimensions(dimension, unite.dimension))) {
      this.erreur(`« ${lu[1]} » est ${decrireDimension(dimension)} ; « ${lu[2]} » mesure ${decrireDimension(unite.dimension)}.`, ligne);
      return true;
    }
    const convertie: Expression = unite.facteur === 1 ? expression : { type: 'Calcul', operateur: '/', gauche: expression, droite: { type: 'Nombre', valeur: unite.facteur, ligne }, ligne };
    this.resultat.expressions.set(partie, convertie);
    this.resultat.formats.set(partie, 'nombre');
    this.resultat.unitesAffichees.set(partie, unite.symbole);
    return true;
  }

  /** « r.jour » : le champ « jour » de la donnée que porte « r » est une date. */
  /** Une variable qui contient une date du programme (« aujourd'hui », « … plus 3 jours »). */
  private estUneDate(nom: string): boolean {
    const origine = this.portees.chercher(nom)?.origine;
    const valeur = origine?.type === 'Variable' ? origine.valeur : undefined;
    return valeur?.type === 'DateDuJour' || valeur?.type === 'DateDecalee';
  }

  private estChampDate(racine: string, champ: string): boolean {
    const type = this.portees.chercher(racine)?.type;
    const deplie = type ? this.deplier(type) : type;
    if (deplie?.genre === 'fiche') return deplie.champs.some((c) => c.nom === champ && c.date);
    if (type?.genre === 'donnee') return this.liens.donnees.get(type.nom)?.champs.find((c) => c.nom === champ)?.type.genre === 'date';
    if (type && estConnu(type)) return false;
    // Le paramètre d'un composant n'a pas de type : un champ qui est une date dans toutes les données qui le portent en est une.
    const porteurs = [...this.liens.donnees.values()].flatMap((d) => d.champs.filter((c) => c.nom === champ));
    return porteurs.length > 0 && porteurs.every((c) => c.type.genre === 'date');
  }

  /** Le type d'un champ de donnée, vu depuis une page. */
  private typeDeChamp(type: TypeChamp): TypeValeur {
    if (type.genre === 'liste') return listeDe(this.typeDeChamp(type.de));
    if (type.genre === 'fiche') return typeTuple(type.champs.map((champ) => this.typeDeChamp(champ.type)));
    // « fichier : fichier … » : la page lit son nom, son type, sa taille et son adresse, jamais sa clé de rangement.
    if (type.genre === 'fichier') return TYPE_FICHIER_DU_SERVEUR;
    if (type.genre === 'donnee') return { genre: 'donnee', nom: type.nom };
    if (type.genre === 'nombre') return NOMBRE;
    if (type.genre === 'decimal') return DECIMAL;
    if (type.genre === 'octets') return OCTETS;
    if (type.genre === 'booleen') return BOOLEEN;
    if (type.genre === 'dictionnaire') return INCONNU;
    if (type.genre === 'date') return { genre: 'texte', date: type.instant ? 'instant' : true };
    return TEXTE;
  }

  /** Les paramètres et les filtres donnés à une page : chacun existe, et aucun paramètre ne manque. */
  private argumentsPage(page: string, donnes: { nom: string; valeur: Expression }[], ecrit: string, ligne: number): void {
    const types = donnes.map((a) => this.typeDe(a.valeur));
    const attendus = parametresDesPages.get(page);
    if (attendus === undefined) return;
    const filtres = filtresDesPages.get(page) ?? [];
    donnes.forEach((a, i) => {
      const filtre = filtres.find((f) => f.nom === a.nom);
      if (filtre) {
        const attendu = filtre.nombre ? NOMBRE : TEXTE;
        if (!compatibles(attendu, types[i]) && a.valeur.type !== 'Rien') {
          this.erreur(`le filtre « ${filtre.nom} » de la page « ${page} » est ${decrireType(attendu)} ; on ne peut pas lui donner ${decrireType(types[i])}.`, ligne);
        }
        return;
      }
      if (attendus.includes(a.nom)) return;
      this.erreur(
        filtres.length > 0
          ? `« ${a.nom} » n'est ni un paramètre ni un filtre de la page « ${page} ». Paramètres : ${attendus.join(', ') || 'aucun'}. Filtres : ${filtres.map((f) => f.nom).join(', ')}.`
          : `la page « ${page} » n'a pas de paramètre « ${a.nom} ». Paramètres : ${attendus.join(', ') || 'aucun'}.`,
        ligne,
      );
    });
    const manquant = attendus.find((nom) => !donnes.some((a) => a.nom === nom));
    if (manquant !== undefined) {
      this.erreur(`la page « ${page} » attend le paramètre « ${manquant} » : écrivez ${ecrit} "${page}" avec ${manquant} …`, ligne);
    }
  }

  /** « avec description "Redémarrer {nom}" » : ses valeurs existent, comme celles d'un texte. */
  private valeursDeLaDescription(styles: Element['styles'], ligne: number): void {
    for (const s of styles) {
      if (simplifier(s.propriete) === 'description' && s.parties?.some((p) => p.type !== 'texte')) this.typeDe(s.texte ?? { type: 'Chaine', parties: s.parties, ligne });
    }
  }

  private accesChamp(acces: AccesChamp): TypeValeur {
    this.verifierRien(acces);
    const type = this.typeDe(acces.objet);
    if (type.genre === 'elementXml') {
      this.verifierRien(acces, true);
      if (acces.champ !== 'nom') {
        this.erreur('un élément XML a le champ « nom ». Pour lire un attribut, utilisez « attribut "…" de … ».', acces.ligne);
        return INCONNU;
      }
      this.resultat.nomsXml.add(acces);
      return TEXTE;
    }
    if (type.genre === 'image') {
      if (acces.champ !== 'largeur' && acces.champ !== 'hauteur') {
        this.erreur(`une image a deux champs : « largeur » et « hauteur » ; « ${acces.champ} » n'existe pas.`, acces.ligne);
        return INCONNU;
      }
      this.resultat.dimensionsImage.add(acces);
      return NOMBRE_ENTIER;
    }
    // « photo.apercu » d'un PDF : il n'y a rien à montrer.
    if (acces.champ === 'apercu' && acces.objet.type === 'Reference') {
      const choisi = this.fichiers.get(acces.objet.nom);
      if (choisi && !aUnApercu(choisi.choix)) this.erreur(`un fichier accepté « ${choisi.choix.accepte.join(' ou ')} » n'a pas d'aperçu : « apercu » existe pour des images, des sons et des vidéos.`, acces.ligne);
    }
    // « ventes.prix » sur un tableau de données : la colonne (tableaux.ts).
    if (type.genre === 'tableau') return analyserColonneDeTableau(this.hoteTableaux(), acces, type);
    // « panier.prix » sur une liste de fiches ou de données : la liste des prix.
    // Une liste vide au départ (« variable panier = [] ») se remplit de fiches plus tard.
    if (type.genre === 'liste' && (type.de.genre === 'fiche' || type.de.genre === 'donnee' || !estConnu(type.de))) {
      this.resultat.projections.add(acces);
      return listeDe(estConnu(type.de) ? this.champDe(type.de, acces) : INCONNU);
    }
    if (type.genre === 'inconnu') return probablement(this.champsDesElements(leProbable(type)).find((c) => c.nom === acces.champ)?.type);
    return this.champDe(type, acces);
  }

  /** Le type d'un champ lu sur une donnée du serveur ou une fiche. */
  /** Un renvoi d'un type à lui-même (« enfants : liste de noeuds ») : le type déclaré, avec ses champs. */
  private deplier(type: TypeValeur): TypeValeur {
    return type.genre === 'fiche' && type.recursif && type.modele !== undefined ? (this.resultat.typesDeclares.get(type.modele) ?? type) : type;
  }

  private champDe(typeLu: TypeValeur, acces: AccesChamp): TypeValeur {
    const type = this.deplier(typeLu);
    // Une valeur d'un rôle : seules ses fonctions s'appellent (et « .forme » donne le nom de son type).
    if (type.genre === 'fiche' && type.role && acces.champ !== 'forme' && !(type.forme !== undefined && acces.champ === type.forme)) {
      this.erreur(`seules les fonctions du rôle « ${type.modele} » s'appellent sur cette valeur (${[...(this.resultat.methodes.get(type.modele!)?.keys() ?? [])].map((f) => `.${f}()`).join(', ')}) : « ${acces.champ} » est un champ de l'un des types qui le respectent.`, acces.ligne);
      return INCONNU;
    }
    // Un type à plusieurs formes : « f.forme », un champ de toutes les formes, ou celui de la forme connue (« cas cercle »).
    if (type.genre === 'fiche' && type.formes) {
      if (acces.champ === 'forme') return TEXTE;
      const dans = type.forme !== undefined ? type.formes.filter((f) => f.nom === type.forme) : type.formes;
      const champs = dans.map((f) => f.champs.find((c) => c.nom === acces.champ));
      if (champs.every((c) => c !== undefined)) return champs[0]!.type;
      const avec = type.formes.filter((f) => f.champs.some((c) => c.nom === acces.champ)).map((f) => f.nom);
      if (avec.length === 0) this.erreur(`aucune forme de « ${type.modele} » n'a de champ « ${acces.champ} ». Formes : ${type.formes.map((f) => `${f.nom} (${f.champs.map((c) => c.nom).join(', ') || 'sans champ'})`).join(', ')}.`, acces.ligne);
      else this.erreur(`« ${acces.champ} » n'existe que pour ${avec.length > 1 ? 'les formes' : 'la forme'} ${avec.join(', ')} : lisez-le dans « selon … : cas ${avec[0]} : ».`, acces.ligne);
      return INCONNU;
    }
    // Chaque donnée du serveur a son identifiant, donné par le serveur.
    if (type.genre === 'donnee' && acces.champ === 'id') return TEXTE;
    if (type.genre === 'donnee') {
      const donnee = this.liens.donnees.get(type.nom);
      const champ = donnee?.champs.find((c) => c.nom === acces.champ);
      if (donnee && !champ) {
        this.erreur(
          `le champ « ${acces.champ} » n'existe pas dans la donnée « ${donnee.nom} ». Champs : ${donnee.champs.map((c) => c.nom).join(', ')}.${proposerNom(acces.champ, donnee.champs.map((c) => c.nom))}`,
          acces.ligne,
        );
        return INCONNU;
      }
      if (champ?.type.genre === 'decimal' || champ?.type.genre === 'octets') {
        this.resultat.champsDecimauxOctets.set(acces, champ.type.genre === 'decimal' ? 'decimalDuServeur' : 'octetsDuServeur');
      }
      return champ ? this.typeDeChamp(champ.type) : INCONNU;
    }
    if (type.genre === 'fiche') {
      const champ = type.champs.find((c) => c.nom === acces.champ);
      if (!champ) {
        this.erreur(
          `le champ « ${acces.champ} » n'existe pas dans ${type.fichier ? `le fichier « ${type.fichier} »` : 'cette fiche'}. ${type.fichier ? 'Colonnes' : 'Champs'} : ${type.champs.map((c) => c.nom).join(', ')}.${proposerNom(acces.champ, type.champs.map((c) => c.nom))}`,
          acces.ligne,
        );
        return INCONNU;
      }
      return champ.type;
    }
    if (estConnu(type)) {
      this.erreur(
        `${decrire(acces.objet)} est ${decrireType(type)} ; on ne lit un champ (${nomExpression(acces)}) que sur une donnée du serveur ou une fiche.`,
        acces.ligne,
      );
    }
    return INCONNU;
  }

  /**
   * Une requête vers le serveur du même fichier : la route doit exister ;
   * la réponse donne son type à la variable ; les champs envoyés doivent
   * exister dans la donnée ; et on prévient si la règle d'accès refusera
   * la requête à un visiteur.
   */
  private requete(requete: Requete): void {
    // « vers l'environnement "ERREURS_ADRESSE" » : seulement dans « quand une erreur arrive » (capture-erreurs.ts), où le serveur lit l'adresse.
    if (requete.adresseEnvironnement !== undefined) {
      this.erreur('« vers l\'environnement "…" » s\'écrit seulement dans « quand une erreur arrive » : ailleurs, l\'adresse s\'écrit entre guillemets.', requete.ligne);
      requete.donnees.forEach((d) => this.typeDe(d));
      return;
    }
    if (!this.valeursDansLAdresse(requete)) return;
    // « du serveur "catalogue" » : facultatif ; s'il est écrit, la route doit être celle de ce service.
    if (requete.serveur !== undefined) {
      const service = this.liens.servicesDesRoutes?.get(adresseNormalisee(requete.adresse));
      if (!(this.liens.services ?? []).includes(requete.serveur)) this.erreur(`le serveur « ${requete.serveur} » n'existe pas dans le projet. Serveurs : ${(this.liens.services ?? []).join(', ') || 'aucun'}.${proposerNom(requete.serveur, this.liens.services ?? [])}`, requete.ligne);
      else if (service !== undefined && service !== requete.serveur) this.erreur(`la route « ${requete.adresse} » est celle du serveur « ${service} », pas de « ${requete.serveur} ».`, requete.ligne);
    }
    if (requete.corps && requete.source === undefined) {
      this.erreur(`« recevoir chaque ${requete.variable} » lit une API déclarée : ajoutez « de la source "…" », et « creer … et rend une suite de … » dans sa route.`, requete.ligne);
      requete.donnees.forEach((d) => this.typeDe(d));
      return;
    }
    // Vers une source, un envoi peut n'avoir aucun champ : c'est la règle de sa route qui le dit, plus bas (requeteSource).
    if (requete.enAttente && ((requete.source === undefined && requete.donnees.length === 0) || requete.resultat !== undefined)) this.horsLigneMalPlace(requete.ligne);
    if (requete.enAttente) this.secretDansLaFile([requete.donnees, requete.morceaux], requete.ligne);
    if (requete.direct && !estRouteTempsReel(requete.adresse) && (requete.source !== undefined || requete.donnees.length > 0 || requete.resultat === undefined)) {
      this.erreur('« en direct » se met sur une lecture d’une route du serveur de ce fichier : envoyer requete vers "commandes" dans commandes en direct.', requete.ligne);
    }
    if (requete.direct) this.resultat.directs.add(adresseNormalisee(requete.adresse));
    // « par 20 » : le serveur de ce fichier découpe la liste (« ?limite=…&depuis=… ») ; une autre adresse ne le promet pas.
    if (requete.tranche) {
      if (requete.tranche.depuis) this.typeDe(requete.tranche.depuis);
      const adresse = adresseNormalisee(requete.adresse);
      if (!this.liens.routes.has(adresse) || estRouteTempsReel(requete.adresse) || this.liens.resumes?.has(adresse)) {
        const taille = requete.tranche.limite - 1;
        this.erreur(
          this.liens.routes.size === 0
            ? `« par ${taille} » lit une route du serveur de ce fichier, et ce fichier n’a pas de serveur. Une source se lit page par page avec ses propres paramètres : filtrant par numero = suivant`
            : `« par ${taille} » lit une route du serveur de ce fichier : « ${requete.adresse} » n’en est pas une liste de fiches.`,
          requete.ligne,
        );
        return;
      }
    }
    const types = requete.donnees.map((d) => this.typeDe(d));
    const symbole = requete.resultat !== undefined ? this.variable(requete.resultat, requete.ligne) : undefined;
    if (requete.resultat !== undefined) (requete.source !== undefined ? this.ciblesSources : this.ciblesAutres).add(requete.resultat);
    if (requete.parId && requete.resultat === undefined) {
      this.erreur(`« avec id … » lit un seul élément : dites où le ranger, avec « dans » (envoyer requete vers "${requete.adresse}" avec id x dans element).`, requete.ligne);
      return;
    }
    if (requete.source !== undefined || requete.filtrant !== undefined) {
      this.requeteSource(requete, symbole);
      return;
    }
    // « envoyer requete vers "fidelite" avec id c.telephone dans carte » : la carte à tampons, pas une route des données.
    if (this.liens.serveur !== undefined && adresseNormalisee(requete.adresse) === 'fidelite' && !this.liens.routes.has('fidelite')) {
      this.requeteFidelite(requete, types[0], symbole);
      return;
    }
    // « envoyer requete vers "commandes/resume" dans resume » : un résumé calculé par le serveur, pas une route de fiches.
    const cheminResume = this.liens.resumes?.get(adresseNormalisee(requete.adresse));
    if (cheminResume !== undefined) {
      this.resultat.adressesRequetes.set(requete, cheminResume);
      return;
    }
    if (this.liens.routes.size === 0) {
      // Une adresse hors du fichier : « avec id » reste une lecture, jamais un envoi.
      if (requete.parId) this.resultat.lecturesUn.add(requete);
      return;
    }

    const route = this.routeDe(requete);
    if (!route) return;
    // Les routes du temps réel se gardent elles-mêmes et acceptent une fiche à la place d'un identifiant.
    if (estRouteTempsReel(requete.adresse)) {
      if (requete.parId) this.resultat.lecturesUn.add(requete);
      const type: TypeValeur = requete.parId || requete.donnees.length > 0 ? { genre: 'donnee', nom: route.donnee.nom } : listeDe({ genre: 'donnee', nom: route.donnee.nom });
      if (symbole && (!estConnu(symbole.type) || (symbole.type.genre === 'liste' && !estConnu(symbole.type.de)))) {
        symbole.type = type;
        if (symbole.origine) this.resultat.types.set(symbole.origine, type);
      }
      return;
    }
    if (requete.parId && !this.idEstUnTexte(types[0], requete)) return;

    // « avec id dans produit », dans une page à paramètre (ou « avec id c.produit ») : un seul élément, lu par son identifiant.
    const seul = requete.donnees[0];
    if (requete.parId || (requete.donnees.length === 1 && seul.type === 'Reference' && this.page.parametres.includes(seul.nom) && symbole)) {
      this.resultat.lecturesUn.add(requete);
      const type: TypeValeur = { genre: 'donnee', nom: route.donnee.nom };
      if (symbole && !estConnu(symbole.type)) {
        symbole.type = type;
        if (symbole.origine) this.resultat.types.set(symbole.origine, type);
      }
      // « par identifiant » : le droit de cette lecture est le sien, celui de la liste ne compte pas.
      if (!route.droits.lireUn) this.avertirDroits(route, 'lire', requete.ligne);
      return;
    }

    const envoi = requete.donnees.length > 0;
    if (symbole && !envoi) {
      // La réponse d'une lecture est une liste de la donnée de la route.
      const type = listeDe({ genre: 'donnee', nom: route.donnee.nom });
      if (!estConnu(symbole.type) || (symbole.type.genre === 'liste' && !estConnu(symbole.type.de))) {
        symbole.type = type;
        if (symbole.origine) this.resultat.types.set(symbole.origine, type);
      }
    }

    // Une fiche qui a un fichier se crée par l'envoi du fichier : le serveur attend un formulaire, pas du JSON.
    if (envoi && route.donnee.champs.some((c) => c.type.genre === 'fichier')) {
      this.erreur(`la donnée « ${route.donnee.nom} » a un champ fichier : une fiche se crée avec envoyer fichier … vers "${route.adresse}" avec …, qui envoie le fichier et les autres champs ensemble.`, requete.ligne);
      return;
    }

    // « avec verification humaine » sur la route : la page joint d'elle-même le jeton du contrôle. Sinon, un jeton
    // envoyé dans un champ ne serait vérifié par personne.
    const jeton = requete.donnees.some((d) => d.type === 'JetonVerification');
    if (envoi && route.verificationHumaine) {
      this.resultat.requetesVerifiees.add(requete);
      this.envoisVerifies.push(requete.ligne);
      if (jeton) this.erreur(`la route « ${route.adresse} » demande la vérification humaine : la page joint le jeton d’elle-même. Retirez « verification humaine » de cet envoi.`, requete.ligne);
    } else if (envoi && jeton) {
      this.avertissement(`la route « ${route.adresse} » ne vérifie pas le jeton de « verification humaine » : ajoutez « avec verification humaine » à sa règle de création (… peut creer ${route.donnee.nom} avec verification humaine).`, requete.ligne);
    }

    requete.donnees.forEach((donnee, i) => {
      if (donnee.type === 'JetonVerification' && route.verificationHumaine) return;
      // « avec nom = client » : le nom donné passe avant celui de la variable.
      const cle = requete.cles?.[i] ?? (donnee.type === 'Champ' ? simplifier(donnee.nom) : donnee.type === 'Reference' ? donnee.nom : undefined);
      if (cle !== undefined) this.verifierChampEnvoye(route, cle, donnee, types[i], requete.ligne);
    });

    this.avertirDroits(route, envoi ? 'creer' : 'lire', requete.ligne);
  }

  /**
   * « vers "organisations/{organisation}/problemes" » : chaque valeur est un texte ou un nombre. Là où elle ne peut pas
   * partir (le serveur de ce fichier, l'hôte, une relecture en direct, un envoi gardé), c'est dit ici, jamais envoyé tel quel.
   */
  private valeursDansLAdresse(operation: Requete | Suppression | Modification | EnvoiFichier | TelechargementSource): boolean {
    const { morceaux, adresse, ligne } = operation;
    if (!morceaux) return true;
    let juste = true;
    const refuser = (message: string): void => {
      juste = false;
      this.erreur(message, ligne);
    };
    for (const morceau of morceaux) {
      if ('texte' in morceau) continue;
      const type = this.typeDe(morceau.valeur);
      if (estConnu(type) && !['texte', 'nombre', 'booleen', 'sorte'].includes(type.genre)) refuser(`${decrire(morceau.valeur)} est ${decrireType(type)} : dans l'adresse « ${adresse} », une valeur est un texte ou un nombre (un identifiant, une page).`);
    }
    if (operation.source !== undefined) return juste;
    if (this.liens.routes.size > 0) {
      const route = morceaux[0] && 'texte' in morceaux[0] ? adresseNormalisee(morceaux[0].texte).replace(/\/.*$/, '') : '';
      const exemple = this.liens.routes.has(route) ? route : [...this.liens.routes.keys()][0] ?? 'notes';
      refuser(
        operation.type === 'Requete'
          ? `« ${adresse} » vise le serveur de ce fichier, dont les routes n'ont pas de valeur au milieu. Pour une seule fiche, écrivez : envoyer requete vers "${exemple}" avec id valeur dans fiche. Pour une autre API, ajoutez « de la source "…" ».`
          : `« ${adresse} » vise le serveur de ce fichier, dont les routes n'ont pas de valeur au milieu : écrivez la route seule ("${exemple}"), l'identifiant de la fiche est ajouté tout seul. Pour une autre API, ajoutez « de la source "…" ».`,
      );
      return false;
    }
    const ecrite = morceaux.map((m) => ('texte' in m ? m.texte : '{…}')).join('');
    const debut = morceaux[0] && 'texte' in morceaux[0] ? morceaux[0].texte : '';
    if (/^[^/?#]*:\/\/|^\/\//.test(ecrite) && !/^(?:[a-z][a-z0-9+.-]*:)?\/\/[^/?#]+[/?#]/i.test(debut)) {
      refuser(`dans l'adresse « ${adresse} », une valeur choisirait l'hôte : écrivez l'hôte en entier, les {…} viennent après lui ("https://api.exemple.org/villes/{ville}").`);
    }
    if (operation.type === 'Requete' && operation.direct) refuser(`« en direct » se met sur une route du serveur de ce fichier, sans valeur au milieu : « ${adresse} » n'en est pas une.`);
    if (operation.type !== 'EnvoiFichier' && operation.type !== 'TelechargementSource' && operation.enAttente) refuser(`« hors ligne » garde un envoi vers une route du serveur de ce fichier, sans valeur au milieu : « ${adresse} » n'en est pas une.`);
    return juste;
  }

  /** Un champ d'une création (« envoyer requete … avec », « envoyer fichier … avec ») : ni décidé par le serveur, ni d'un autre type. */
  private verifierChampEnvoye(route: NonNullable<ReturnType<AnalysePage['routeDe']>>, cle: string, valeur: Expression, type: TypeValeur, ligne: number): void {
    // Seule la création est refusée : modifier reste une affaire de droits, ceux de la route.
    const regle = route.donnee.champs.find((c) => c.nom === cle)?.regle;
    if (regle?.genre === 'depart' || regle?.genre === 'nombreDe' || regle?.genre === 'somme') {
      this.erreur(`le serveur décide lui-même du champ « ${cle} » de « ${route.donnee.nom} » à la création : retirez-le de cet envoi, il serait refusé.`, ligne);
    } else this.verifierChamp(route, cle, valeur, type, ligne);
  }

  /** Une valeur lue « avec id » désigne un élément par un texte (l'identifiant, le numéro…). */
  private idEstUnTexte(type: TypeValeur, requete: Requete): boolean {
    if (!estConnu(type) || compatibles(TEXTE, type)) return true;
    this.erreur(`${decrire(requete.donnees[0])} est ${decrireType(type)} : « avec id » attend un texte.`, requete.ligne);
    return false;
  }

  /** La carte d'un client : refusée sans bloc « fidelite », lue seulement par sa valeur ; la réponse a un type connu. */
  private requeteFidelite(requete: Requete, type: TypeValeur, symbole: Symbole | undefined): void {
    if (!this.liens.fidelite) {
      this.erreur(`la route « fidelite » n'existe pas : ajoutez dans le serveur "${this.liens.serveur}" un bloc « fidelite par … de … : ».`, requete.ligne);
      return;
    }
    if (!requete.parId || !symbole) {
      this.erreur(`on ne lit qu'une carte à la fois, et personne n'y écrit : envoyer requete vers "fidelite" avec id c.${this.liens.fidelite.champ} dans carte.`, requete.ligne);
      return;
    }
    if (!this.idEstUnTexte(type, requete)) return;
    this.resultat.lecturesUn.add(requete);
    this.resultat.adressesRequetes.set(requete, '/api/fidelite');
    if (!estConnu(symbole.type)) {
      symbole.type = TYPE_FIDELITE;
      if (symbole.origine) this.resultat.types.set(symbole.origine, TYPE_FIDELITE);
    }
    this.avertirDroits({ donnee: { nom: 'fidelite' }, droits: { lire: 'admin', creer: null, modifier: null, supprimer: null } }, 'lire', requete.ligne);
  }

  /** « telecharger bon de commande de c » : une fiche de cette donnée, lue sur sa route, avec les droits de la lecture. */
  /** « faire … sur c » et « telecharger document … de c » agissent sur une fiche : c'est elle qui donne l'identifiant. */
  /** Les champs écrits sur un compte : déclarés dans « compte : ». */
  private champsDeCompte(champs: { champ: string; valeur: Expression }[], ligne: number): void {
    for (const { champ, valeur } of champs) {
      this.typeDe(valeur);
      if (!this.liens.champsCompte?.includes(champ)) this.erreur(`« ${champ} » n'est pas un champ du compte. Ajoutez-le au serveur, dans le bloc « compte : ». Champs : ${this.liens.champsCompte?.join(', ') || 'aucun'}.`, ligne);
    }
  }

  private ficheAttendue(objet: Expression, phrase: string, donnee: string | undefined, ligne: number): void {
    const type = this.typeDe(objet);
    if (donnee !== undefined && estConnu(type) && !(type.genre === 'donnee' && type.nom === donnee)) {
      this.erreur(`${decrire(objet)} est ${decrireType(type)} : « ${phrase} » attend une fiche « ${donnee} », lue sur sa route.`, ligne);
    }
  }

  private telechargementBon(telechargement: TelechargementBon): void {
    const typeObjet = this.typeDe(telechargement.objet);
    if (this.liens.serveur === undefined) {
      this.erreur(`« telecharger bon » demande un serveur dans le même fichier : le serveur produit le document. Ajoutez un bloc serveur "…" :`, telechargement.ligne);
      return;
    }
    const routes = [...this.liens.routes.values()].filter((r) => r.droits.lire !== null);
    const route = routes.find((r) => r.donnee.nom === telechargement.donnee);
    if (!route) {
      const donnees = [...new Set(routes.map((r) => r.donnee.nom))];
      this.erreur(`« telecharger bon » : aucune route ne permet de lire la donnée « ${telechargement.donnee} », et son bon a les droits de cette lecture. Données lisibles : ${donnees.join(', ') || 'aucune'}.${proposerNom(telechargement.donnee, donnees)}`, telechargement.ligne);
      return;
    }
    if (estConnu(typeObjet) && !(typeObjet.genre === 'donnee' && typeObjet.nom === route.donnee.nom)) {
      this.erreur(
        `${decrire(telechargement.objet)} est ${decrireType(typeObjet)} : « telecharger bon de ${route.donnee.nom} » attend un « ${route.donnee.nom} » lu sur sa route (par exemple la variable d’une boucle « pour chaque c dans ${route.adresse} »).`,
        telechargement.ligne,
      );
    }
    const adresse = adresseNormalisee(route.adresse);
    this.resultat.adressesRequetes.set(telechargement, route.chemin ?? `/api/${adresse}`);
    this.resultat.bons.add(adresse);
    this.avertirDroits(route, 'lire', telechargement.ligne);
  }

  /** Les variables qui reçoivent une requête vers une source (ils ont un état : chargement, erreur…). */
  private readonly ciblesSources = new Set<string>();
  /** Les calculs de page qui lisent un tableau de données : « bilan est en chargement » et « erreur de bilan » s'y lisent. */
  private readonly calculsDeTableaux = new Set<string>();

  /** Vrai si l'expression lit un tableau de données (un plan, ou une lecture : « somme de ventes.prix »). */
  private litUnTableau(expression: Expression): boolean {
    const info = this.resultat.tableaux;
    let trouve = false;
    const vus = new Set<unknown>();
    const visiter = (noeud: unknown): void => {
      if (trouve || !noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
      vus.add(noeud);
      if (info.schemas.has(noeud as Expression) || info.lectures.has(noeud as Expression)) {
        trouve = true;
        return;
      }
      for (const valeur of Object.values(noeud as Record<string, unknown>)) visiter(valeur);
    };
    visiter(expression);
    return trouve;
  }
  /** Les variables remplies par une requête vers le serveur du fichier ou une adresse : sans état pour l'instant. */
  private readonly ciblesAutres = new Set<string>();
  /** Les tests des « si » autour de l'instruction lue. */
  private readonly testees: string[] = [];
  /**
   * « rien » vérifié : par bloc ouvert, ce qu'on sait d'une variable qui peut être rien (vrai : elle a une valeur ici,
   * faux : elle peut de nouveau être rien). Le bloc le plus proche l'emporte.
   */
  private readonly surs: Map<string, boolean>[] = [];
  /** Les valeurs reçues « (client ou rien) » et les variables remplies par une fonction qui « rend … ou rien ». */
  private readonly facultatifs = new WeakSet<Symbole>();
  /** Le contexte de l'instruction lue : un champ lu sur rien n'est refusé que dans du code qui s'exécute (pas la vue). */
  private contexteActuel: Contexte = 'vue';
  private readonly rienSignales = new Set<string>();
  private readonly usagesEtat: { nom: string; ligne: number; mot: string }[] = [];

  /** « produits est en chargement », « erreur de produits », « recharger produits » : la variable doit recevoir une requête vers une source. */
  private verifierEtatsRequetes(): void {
    const lus = new Set<string>();
    for (const usage of this.usagesEtat) {
      lus.add(usage.nom);
      if (this.ciblesSources.has(usage.nom) || this.calculsDeTableaux.has(usage.nom) || this.resultat.ciblesSourcesPartagees.has(usage.nom)) continue;
      this.resultat.diagnostics.push({
        gravite: 'erreur',
        ligne: usage.ligne,
        message: this.ciblesAutres.has(usage.nom)
          ? `« ${usage.mot} » ne marche pas encore pour « ${usage.nom} » : l'état d'une requête n'existe que pour une requête vers une source (de la source "…").`
          : `« ${usage.nom} » ne reçoit aucune requête vers une source : « ${usage.mot} » n'a pas de sens. Ajoutez envoyer requete vers "…" de la source "…" dans ${usage.nom}.`,
      });
    }
    this.resultat.etatsLus.set(this.page, lus);
  }

  /** « hors ligne » sur une lecture, ou sur un envoi dont la page attend la réponse. */
  private horsLigneMalPlace(ligne: number): void {
    this.erreur('« hors ligne » se met sur un envoi, vers une route du serveur de ce fichier ou une route « creer … » d’une source, sans « dans » : la réponse n’arrivera que plus tard.', ligne);
  }

  /** Un secret ne se garde pas sur l'appareil en attendant le serveur : la file vit jusqu'à trente jours, en clair dans un navigateur. */
  private secretDansLaFile(valeurs: unknown[], ligne: number): void {
    const secret = (x: unknown): string | undefined => {
      if (!x || typeof x !== 'object') return undefined;
      const o = x as { type?: string; nom?: string; valeur?: unknown };
      // « "clé {jeton}" » : une variable citée dans un texte.
      if (o.type === 'variable' && typeof o.valeur === 'string') return secret({ type: 'Reference', nom: o.valeur.split('.')[0] });
      if (o.type === 'Champ' && o.nom !== undefined) {
        const r = this.resoudreChamp(o.nom);
        return 'ids' in r && this.elements.elements.some((e) => r.ids.includes(e.id) && e.noeud.sorte === 'motDePasse') ? `le champ « ${o.nom} » est un mot de passe` : undefined;
      }
      if (o.type === 'Reference' && o.nom !== undefined) {
        const origine = this.portees.chercher(o.nom)?.origine;
        return origine?.type === 'Variable' && origine.options?.secret ? `la variable « ${o.nom} » est « memorisee en secret »` : undefined;
      }
      for (const dedans of Object.values(o)) { const trouve = secret(dedans); if (trouve) return trouve; }
      return undefined;
    };
    const raison = secret(valeurs);
    if (raison) this.erreur(`un secret ne se garde pas « hors ligne » : ${raison}, et cet envoi attendrait sur l'appareil. Retirez « hors ligne ».`, ligne);
  }

  /** Une requête vers une source (« de la source \"boutique\" ») : voir `analyse/sources.ts`. */
  private requeteSource(requete: Requete, symbole: Symbole | undefined): void {
    for (const f of requete.filtrant ?? []) this.typeDe(f.valeur);
    const parUnId =
      symbole !== undefined && requete.donnees.length === 1 && (requete.parId === true || (requete.donnees[0].type === 'Reference' && this.page.parametres.includes(requete.donnees[0].nom)));
    const signaler = (gravite: 'erreur' | 'avertissement') => (message: string, ligne: number) => void this.resultat.diagnostics.push({ gravite, message, ligne });
    const verifie = verifierRequeteSource(requete, this.liens.sources, parUnId, symbole?.type.genre === 'liste', signaler('erreur'), signaler('avertissement'));
    if (verifie?.regle) this.resultat.reglesSources.set(requete, verifie.regle);
    if (requete.enAttente && requete.resultat === undefined && requete.donnees.length === 0 && verifie?.regle?.action !== 'creer') this.horsLigneMalPlace(requete.ligne);
    if (requete.corps && verifie?.type) this.resultat.typesRecus.set(requete, verifie.type);
    const type = verifie?.type;
    if (!type || !symbole) return;
    if (parUnId) this.resultat.lecturesUn.add(requete);
    if (!estConnu(symbole.type) || (symbole.type.genre === 'liste' && !estConnu(symbole.type.de))) {
      symbole.type = type;
      if (symbole.origine) this.resultat.types.set(symbole.origine, type);
    }
  }

  /** « supprimer p de "produits" », « modifier p dans "produits" avec … ». */
  private operationServeur(operation: Suppression | Modification): void {
    const verbe = operation.type === 'Suppression' ? 'supprimer' : 'modifier';
    if (!this.valeursDansLAdresse(operation)) return;
    if (operation.type === 'Suppression' && operation.tout) {
      if (operation.source === undefined) return void this.erreur('« supprimer tout » vide la liste d’une API existante : ajoutez « de la source "…" ». Avec le serveur de ce fichier, supprimez les fiches une par une.', operation.ligne);
      // Une faute de frappe ne doit pas vider une liste : la personne répond d'abord à une question.
      if (this.cadre.questions === 0) this.erreur(`« supprimer tout » se place dans une question, sous « confirmer » : confirmer "Tout effacer ?" : puis supprimer tout dans "${operation.adresse}" de la source "${operation.source}".`, operation.ligne);
    }
    if (operation.enAttente && operation.type === 'Suppression' && operation.tout) this.erreur('« supprimer tout » ne se garde pas pour plus tard : d’ici là, la liste peut contenir ce que la personne n’a jamais vu. Retirez « hors ligne ».', operation.ligne);
    if (operation.enAttente) this.secretDansLaFile([operation.type === 'Modification' ? operation.changements : operation.confirmations, operation.morceaux], operation.ligne);
    const typeObjet = this.typeDe(operation.objet);
    const types = (operation.type === 'Modification' ? operation.changements : operation.confirmations ?? []).map((c) => this.typeDe(c.valeur));
    if (operation.type === 'Suppression' && operation.confirmations && operation.source === undefined) {
      this.erreur(`« supprimer … avec … » envoie ses champs à une API existante : ajoutez « de la source "…" ». Une route du serveur de ce fichier supprime sans confirmation.`, operation.ligne);
      return;
    }
    if (operation.source !== undefined) {
      const visee = verifierOperationSource(operation, this.liens.sources, typeObjet, (m, l) => this.resultat.diagnostics.push({ gravite: 'erreur', message: m, ligne: l }));
      if (visee) this.resultat.reglesOperations.set(operation, visee);
      return;
    }
    if (this.liens.routes.size === 0) {
      this.erreur(
        `« ${verbe} » demande un serveur dans le même fichier : ajoutez un bloc serveur "…" : avec la route « ${adresseNormalisee(operation.adresse)} ».`,
        operation.ligne,
      );
      return;
    }
    const route = this.routeDe(operation);
    if (!route) return;

    // Il faut une donnée lue sur cette route : c'est son identifiant qui est envoyé.
    if (estConnu(typeObjet) && !(typeObjet.genre === 'donnee' && typeObjet.nom === route.donnee.nom)) {
      const ecrit = verbe === 'supprimer' ? `supprimer … de "${route.adresse}"` : `modifier … dans "${route.adresse}"`;
      this.erreur(
        `${decrire(operation.objet)} est ${decrireType(typeObjet)} : « ${ecrit} » attend un « ${route.donnee.nom} » lu sur cette route (par exemple la variable d’une boucle « pour chaque p dans ${route.adresse} »).`,
        operation.ligne,
      );
    }
    if (operation.type === 'Modification') {
      operation.changements.forEach((c, i) => this.verifierChamp(route, simplifier(c.champ), c.valeur, types[i], operation.ligne));
    }
    this.avertirDroits(route, verbe, operation.ligne);
  }

  /** La route visée, et son adresse réelle ; une erreur si elle n'existe pas. */
  /** Le type qu'une requête de la page donnera à cette variable (« … dans produits »), sans rien vérifier encore. */
  private typeRecuDuServeur(nom: string): TypeValeur | undefined {
    let trouve: TypeValeur | undefined;
    const visiter = (valeur: unknown): void => {
      if (trouve || valeur === null || typeof valeur !== 'object') return;
      if (Array.isArray(valeur)) {
        for (const v of valeur) visiter(v);
        return;
      }
      const noeud = valeur as Omit<Partial<Requete>, 'type'> & { type?: string };
      // « envoyer fichier … vers "tomes" … fichier dans tome » : la fiche créée.
      if (noeud.type === 'EnvoiFichier' && (noeud as Partial<EnvoiFichier>).resultat === nom && noeud.source === undefined && noeud.adresse !== undefined) {
        const route = this.liens.routes.get(adresseNormalisee(noeud.adresse));
        if (route?.donnee.champs.some((c) => c.type.genre === 'fichier')) trouve = { genre: 'donnee', nom: route.donnee.nom };
        return;
      }
      if (noeud.type === 'Requete' && noeud.resultat === nom && noeud.source === undefined && noeud.filtrant === undefined && noeud.adresse !== undefined) {
        const route = this.liens.routes.get(adresseNormalisee(noeud.adresse));
        const seul = noeud.donnees?.[0];
        if (!route && noeud.parId && adresseNormalisee(noeud.adresse) === 'fidelite' && this.liens.fidelite) trouve = TYPE_FIDELITE;
        else if (route && noeud.parId) trouve = { genre: 'donnee', nom: route.donnee.nom };
        else
        if (route && noeud.donnees?.length === 0) trouve = listeDe({ genre: 'donnee', nom: route.donnee.nom });
        else if (route && noeud.donnees?.length === 1 && seul?.type === 'Reference' && this.page.parametres.includes(seul.nom)) trouve = { genre: 'donnee', nom: route.donnee.nom };
        return;
      }
      for (const v of Object.values(noeud)) visiter(v);
    };
    visiter(this.page.corps);
    return trouve;
  }

  private routeDe(operation: Requete | Suppression | Modification | EnvoiFichier) {
    const route = this.liens.routes.get(adresseNormalisee(operation.adresse));
    if (!route) {
      this.erreur(
        `aucune route « ${adresseNormalisee(operation.adresse)} » dans le serveur « ${this.liens.serveur} ». Routes : ${[...this.liens.routes.values()].map((r) => r.adresse).join(', ')}.`,
        operation.ligne,
      );
      return undefined;
    }
    this.resultat.adressesRequetes.set(operation, route.chemin ?? `/api/${adresseNormalisee(route.adresse)}`);
    return route;
  }

  /** Un champ envoyé au serveur : il existe dans la donnée, avec le bon type. */
  private verifierChamp(
    route: NonNullable<ReturnType<AnalysePage['routeDe']>>,
    cle: string,
    valeur: Expression,
    type: TypeValeur,
    ligne: number,
  ): void {
    const champ = route.donnee.champs.find((c) => c.nom === cle);
    if (!champ) {
      this.erreur(
        `la donnée « ${route.donnee.nom} » n'a pas de champ « ${cle} ». Champs : ${route.donnee.champs.map((c) => c.nom).join(', ')}.${cle === 'id' ? ' Pour lire une fiche par son identifiant, écrivez : avec id valeur dans fiche.' : proposerNom(cle, route.donnee.champs.map((c) => c.nom))}`,
        ligne,
      );
    } else if (champ.type.genre === 'fichier') {
      // « modifier t dans "tomes" avec fichier = … » : le fichier arrive par un envoi, à la création seulement.
      this.erreur(`le fichier d’une fiche ne se change pas : supprimez la fiche, puis envoyez-en une nouvelle avec envoyer fichier … vers "${route.adresse}".`, ligne);
    } else if (champ.type.genre === 'texte' && champ.type.image && compatibles(typeFichierChoisi(false), type)) {
      // « photo : image » reçoit un fichier choisi dans la page : une image, réduite avant l'envoi.
      const choisi = valeur.type === 'Reference' ? this.fichiers.get(valeur.nom) : undefined;
      if (choisi && !choisi.choix.accepte.every((a) => a === 'images')) {
        this.erreur(`le champ « ${champ.nom} » de « ${route.donnee.nom} » est une image : le choix de ${decrire(valeur)} doit accepter seulement des images (accepte images).`, ligne);
      }
    } else if (!compatibles(this.typeDeChamp(champ.type), type)) {
      this.erreur(
        `${decrire(valeur)} est ${decrireType(type)} ; le champ « ${champ.nom} » de « ${route.donnee.nom} » attend ${decrireType(this.typeDeChamp(champ.type))}.`,
        ligne,
      );
    }
  }

  /** Prévient quand la règle d'accès refusera l'action à un visiteur. */
  private avertirDroits(route: { donnee: { nom: string }; droits: Droits }, action: 'lire' | 'creer' | 'modifier' | 'supprimer', ligne: number): void {
    const verbe = action === 'creer' ? 'créer' : action;
    const qui = route.droits[action];
    if (action === 'lire' && qui === null && route.droits.lireUn) {
      this.avertissement(`« ${route.donnee.nom} » ne se lit que par identifiant : cette lecture de toute la liste sera refusée. Écrivez « avec id ».`, ligne);
      return;
    }
    // Une action que personne ne peut faire est déjà signalée sur la route ;
    // une requête déjà gardée par « si utilisateur est … » ne sera pas refusée.
    if (qui === 'connecte' && this.garde !== undefined) return;
    if (qui === 'admin' && this.garde === 'admin') return;
    if (qui?.startsWith('role:') && (this.garde === 'admin' || this.garde === qui)) return;
    // « roles … dans chaque boutique … » : une page ne peut pas tester ce rôle ; être connecté est tout ce qu'elle sait dire.
    if (qui?.startsWith('role:') && this.garde !== undefined && this.liens.serveursSens?.some((s) => s.rolesDans && s.donnees.some((d) => d.nom === route.donnee.nom && (d.nom === s.rolesDans!.groupe || d.par === s.rolesDans!.groupe)))) return;
    if (qui === 'connecte') {
      this.avertissement(`il faut être connecté pour ${verbe} « ${route.donnee.nom} » : cette requête sera refusée à un visiteur.`, ligne);
    } else if (qui === 'admin') {
      this.avertissement(`seul un admin peut ${verbe} « ${route.donnee.nom} » : cette requête sera refusée à un visiteur.`, ligne);
    } else if (qui?.startsWith('role:')) {
      this.avertissement(`seuls certains rôles peuvent ${verbe} « ${route.donnee.nom} » (${qui.slice(5).split(',').join(', ')}) : cette requête sera refusée aux autres.`, ligne);
    }
  }

  private declarer(
    nom: string,
    ligne: number,
    type: TypeValeur,
    origine?: DeclarationVariable | Boucle,
  ): void {
    if (simplifier(nom) === 'utilisateur') this.ligneNomUtilisateur ??= ligne;
    if (languesActives.size > 0 && simplifier(nom) === 'langue') {
      this.erreur('« langue » est la langue choisie par la personne (« si langue est anglais », « changer langue par anglais ») : donnez un autre nom à cette variable.', ligne);
      return;
    }
    const existant = this.portees.declarer({ nom, ligne, type, origine });
    if (existant) {
      this.erreur(
        `la variable « ${nom} » existe déjà (ligne ${existant.ligne}). Pour changer sa valeur, écrivez : changer ${nom} par …`,
        ligne,
      );
    }
  }

  /**
   * Avec un bloc « langues », « langue » (la langue choisie) et le nom d'une
   * langue déclarée (« anglais ») sont des valeurs intégrées, sauf si une
   * variable du même nom est visible. Rend « langue » ou le code, sinon rien.
   */
  private valeurDeLangue(nom: string): string | undefined {
    if (languesActives.size === 0 || this.portees.chercher(nom)) return undefined;
    const simple = simplifier(nom);
    return simple === 'langue' ? 'langue' : languesActives.get(simple);
  }

  /** « langue » ou « anglais » dans un programme qui ne déclare pas ses langues. */
  private sansPagesGardees(mot: string, ligne: number): void {
    if (this.dansProgramme) return this.erreur(`« ${mot} » se lit dans une page : un programme en ligne de commande ne garde aucune page.`, ligne);
    if (pagesGardeesActives) return;
    this.erreur(`« ${mot} » parle de ce que l'appareil garde quand le serveur ne répond plus : écrivez d'abord « pages gardees sur l'appareil » en haut du programme, sur une ligne à elle.`, ligne);
  }

  private sansBlocLangues(nom: string, ligne: number): void {
    this.erreur(
      `« ${nom} » ${simplifier(nom) === 'langue' ? 'est la langue choisie par la personne' : 'est une langue'} : déclarez d'abord les langues en haut du fichier, avec « langues : » puis « francais » et « anglais » sur deux lignes décalées.`,
      ligne,
    );
  }

  /** « automatique » après « langue » : le mot, sauf si une variable visible porte ce nom. */
  private estAutomatique(reference: { nom: string }): boolean {
    return simplifier(reference.nom) === 'automatique' && !this.portees.chercher(reference.nom);
  }

  /** Une variable utilisée : visible ici, ou une erreur qui dit pourquoi. */
  private variable(nom: string, ligne: number) {
    const symbole = this.portees.chercher(nom);
    if (symbole) return symbole;

    const plusLoin = this.declareesPlusLoin.get(nom);
    const boucle = this.boucleFermee.get(nom);

    if (plusLoin !== undefined && plusLoin > ligne) {
      this.erreur(
        `la variable « ${nom} » est utilisée avant d'être déclarée (ligne ${plusLoin}).`,
        ligne,
      );
    } else if (boucle !== undefined) {
      this.erreur(`« ${nom} » n'existe que dans la boucle de la ligne ${boucle}.`, ligne);
    } else if (this.fonctionOuverte && this.liens.partagees?.has(nom)) {
      const fonction = this.fonctionOuverte.info.definition.nom;
      this.erreur(`« ${nom} » est une variable partagée : une fonction qui rend une valeur ne lit que ce qu'on lui donne. Ajoutez-la à ses valeurs (« fonction ${fonction} avec … et ${nom} … »), et donnez-la à chaque appel.`, ligne);
    } else if (languesActives.size === 0 && (simplifier(nom) === 'langue' || langueDuMot(nom)?.disponible)) {
      // « si langue est anglais » sans bloc « langues » : le bloc manque, pas une variable.
      this.sansBlocLangues(nom, ligne);
    } else {
      this.erreur(
        `la variable « ${nom} » n'est pas déclarée. Déclarez-la avec : variable ${nom} = …${proposerNom(nom, this.portees.nomsVisibles())}${this.elementEnCours ? ` Si c'est un texte, mettez-le entre guillemets : ${this.elementEnCours} "${nom}"` : ''}`,
        ligne,
      );
    }
    return undefined;
  }

  /** Un champ par son nom ; s'il existe dans deux branches qui ne coexistent pas, celui de la branche en cours. */
  /** La source d'une donnée (ou d'une liste, d'une fiche qui en contient), si son API écrit des noms autrement ; undefined s'il y en a deux. */
  private sourceDeLaDonnee(type: TypeValeur): string | undefined {
    const donnees = new Set<string>();
    const voir = (t: TypeValeur): void => {
      if (t.genre === 'donnee') donnees.add(t.nom);
      else if (t.genre === 'liste') voir(t.de);
      else if (t.genre === 'fiche' && !('recursif' in t && t.recursif)) t.champs.forEach((c) => voir(c.type));
    };
    voir(type);
    const sources = [...this.liens.sources.values()].filter((s) => s.source.donnees.some((d) => d.champs.some((c) => (c.depuis ?? c.nom) !== nomDansLaPage(c.nom))) && [...s.cles.values()].some((cle) => donnees.has(cle)));
    return sources.length === 1 ? sources[0]!.source.nom : undefined;
  }

  private resoudreChamp(nom: string, parmi?: ElementRecense[]) {
    const resolution = this.elements.resoudre(nom, 'champ', parmi);
    if (!('erreur' in resolution) || resolution.erreur === 'inconnu') return resolution;
    for (const branche of [...this.branches].reverse()) {
      const dansLaBranche = this.elements.resoudre(nom, 'champ', branche.filter((e) => !parmi || parmi.includes(e)));
      if ('ids' in dansLaBranche) return dansLaBranche;
    }
    return resolution;
  }

  private cible(instruction: Evenement | Action, texte: string, parmiDemandes?: ElementRecense[]): void {
    // Un clic écrit par Humalis (la barre d'une réunion) ne vise que ses éléments ; un clic ou une action de la page,
    // jamais ceux-là.
    const interne = instruction.type === 'Evenement' && instruction.interne === true;
    const parmi = (parmiDemandes ?? this.elements.elements).filter((e) => Boolean(e.noeud.interne) === interne);
    let resolution = this.elements.resoudre(texte, undefined, parmi);
    // Deux éléments de même nom, l'un dans « si », l'autre dans « sinon » : ils ne coexistent jamais ;
    // l'événement vise celui de sa propre branche.
    if (instruction.type === 'Evenement' && 'erreur' in resolution && resolution.erreur !== 'inconnu') {
      for (const branche of [...this.branches].reverse()) {
        const dansLaBranche = this.elements.resoudre(texte, undefined, branche.filter((e) => !parmi || parmi.includes(e)));
        if ('ids' in dansLaBranche) {
          resolution = dansLaBranche;
          break;
        }
      }
    }
    // Hors des deux branches, l'événement ou l'action vise les deux : un seul des deux est affiché à la fois.
    if ('erreur' in resolution && resolution.erreur === 'ambigu' && this.elements.exclusifs(resolution.candidats)) resolution = { ids: resolution.candidats };
    // « montrer "message" », « cacher "message" » : un formulaire ou un bloc nommé se vise aussi par son nom.
    const estVisibilite = instruction.type === 'Action' && (instruction.action === 'montrer' || instruction.action === 'cacher');
    const formulaire = estVisibilite ? this.elements.formulaires.find((f) => f.nom === texte) : undefined;
    const bloc = estVisibilite ? this.blocsNommes.get(texte) : undefined;
    // « montrer "Détails" » : une fenêtre se vise par son titre ou son nom.
    const fenetre = instruction.type === 'Action' ? this.fenetreVisee(instruction, texte) : undefined;
    if (fenetre !== undefined) {
      this.resultat.cibles.set(instruction, [fenetre]);
    } else if ('ids' in resolution) {
      this.resultat.cibles.set(instruction, resolution.ids);
    } else if (formulaire) {
      this.resultat.cibles.set(instruction, [formulaire.id]);
    } else if (bloc) {
      this.resultat.cibles.set(instruction, [bloc.id]);
    } else if (resolution.erreur === 'inconnu') {
      this.erreur(`aucun élément « ${texte} » dans la page « ${this.page.nom} ».${proposerNom(texte, (parmi ?? this.elements.elements).flatMap((e) => [e.nom, e.libelle].filter((nom): nom is string => nom !== undefined)))}`, instruction.ligne);
    } else {
      const [a, b] = resolution.lignes;
      this.erreur(
        `deux éléments s'appellent « ${texte} » (ligne ${a} et ligne ${b}). Donnez un nom à l'un d'eux : avec nom "…"`,
        instruction.ligne,
      );
    }
  }

  private pageCible(cible: string, ligne: number): void {
    const lue = lireCible(cible);
    if (lue.refus) {
      this.erreur(lue.refus, ligne);
      return;
    }
    if (lue.externe || lue.page === undefined || lue.page === '') return;
    if (!this.nomsPages.has(lue.page)) {
      this.avertissement(`la page « ${lue.page} » n'existe pas dans ce fichier.${proposerNom(lue.page, this.nomsPages)}`, ligne);
    }
  }

  /** Une phrase de conversation, de son ou de fil (voix.ts). */
  private actionVoix(action: ActionVoix, contexte: Contexte): void {
    const phrase = PHRASES_VOIX[action.operation];
    if (this.fonctionOuverte !== undefined) this.erreur(`une fonction calcule une valeur : « ${phrase} » s’écrit dans un événement.`, action.ligne);
    else if (contexte === 'vue') this.horsEvenement(phrase, action.ligne);
    if (action.operation === 'basDuFil') {
      this.fil(action);
      return;
    }
    if (action.operation === 'arreterSons' || action.operation === 'arreterEnregistrement' || action.operation === 'annulerEnregistrement' || action.operation === 'arreterReponse' || action.operation === 'arreterDictee') return;
    if (action.operation === 'dicter') return this.dictee(action, contexte);
    if (action.operation !== 'parler') {
      this.conversationAttendue(phrase, action.ligne);
      if (action.operation === 'ecrire') {
        const type = this.typeDe(action.texte!);
        if (estConnu(type) && !['texte', 'nombre', 'sorte'].includes(type.genre)) this.erreur(`« ecrire … pendant l'appel » envoie un texte, et ${decrire(action.texte!)} est ${decrireType(type)}.`, action.ligne);
      }
      return;
    }
    // Le micro ne s'ouvre jamais seul : il faut un geste, et les navigateurs l'exigent aussi.
    const { sansGeste } = this.placeGeste(contexte);
    if (sansGeste) this.erreur(`« parler en direct » ouvre le micro : il lui faut le geste de la personne (un clic), pas ${sansGeste === 'chargement' ? 'l’ouverture de la page' : 'une minuterie'}.`, action.ligne);
    for (const morceau of action.morceaux ?? []) {
      if ('texte' in morceau) continue;
      const type = this.typeDe(morceau.valeur);
      if (estConnu(type) && !['texte', 'nombre', 'booleen', 'sorte'].includes(type.genre)) this.erreur(`${decrire(morceau.valeur)} est ${decrireType(type)} : dans l'adresse « ${action.adresse} », une valeur est un texte ou un nombre (un identifiant, une page).`, action.ligne);
    }
    for (const { cle, valeur } of action.parametres ?? []) {
      const type = this.typeDe(valeur);
      if (estConnu(type) && !['texte', 'nombre', 'booleen', 'sorte'].includes(type.genre)) this.erreur(`« ${cle} = … » est ${decrireType(type)} : à l'ouverture d'une conversation, une valeur est un texte, un nombre, vrai ou faux.`, action.ligne);
    }
    verifierParler(action, this.liens.sources, (m, l) => this.erreur(m, l));
    const symbole = this.variable(action.variable!, action.ligne);
    if (!symbole) return;
    if (action.partout && !this.liens.partagees?.has(action.variable!)) {
      this.erreur(`« parler en direct partout » continue sur les autres pages, et « ${action.variable} » finit avec celle-ci : écrivez en haut du fichier variable ${action.variable} = rien avec partagee.`, action.ligne);
    }
    if (!estConnu(symbole.type)) {
      symbole.type = TYPE_APPEL_DIRECT;
      if (symbole.origine) this.resultat.types.set(symbole.origine, TYPE_APPEL_DIRECT);
    } else if (!compatibles(symbole.type, TYPE_APPEL_DIRECT)) {
      this.erreur(`« ${action.variable} » est ${decrireType(symbole.type)} ; elle suit l'appel (etat, entendu, dit, niveau, duree, fin). Déclarez variable ${action.variable} = rien.`, action.ligne);
    }
  }

  /** « dicter dans champ "Message" » : le micro s'ouvre sur un geste, et le texte va dans un champ de texte ou une variable. */
  private dictee(action: ActionVoix, contexte: Contexte): void {
    const { sansGeste } = this.placeGeste(contexte);
    if (sansGeste) this.erreur(`« dicter » ouvre le micro : il lui faut le geste de la personne (un clic), pas ${sansGeste === 'chargement' ? 'l’ouverture de la page' : 'une minuterie'}.`, action.ligne);
    if (action.champ?.type === 'Champ') {
      this.typeDe(action.champ);
      const sorte = this.sorteDuChamp(action.champ);
      if (sorte !== undefined && !CHAMPS_DICTES.has(sorte)) this.erreur(`le champ « ${action.champ.nom} » n'est pas un champ de texte, et la dictée écrit du texte : choisissez un champ "…" ou un champ texte long "…".`, action.ligne);
    } else if (action.variable !== undefined) this.variableDeTexte(action.variable, action.ligne, 'le texte dicté');
    if (action.enLigne) this.avertissement('« sinon en ligne » : quand l\'appareil ne reconnaît pas la voix seul, la voix peut partir vers un service extérieur (Apple, Google, Microsoft, ou l\'éditeur du navigateur). Dites-le dans votre page de confidentialité.', action.ligne);
  }

  /** « micro est coupe », « un son joue », « "fil" est remonte ». */
  private valeurVoix(valeur: ValeurVoix): void {
    if (valeur.etat === 'microCoupe') this.conversationAttendue('micro est coupe', valeur.ligne);
    if (valeur.etat === 'filRemonte') this.fil(valeur);
  }

  private conversationAttendue(phrase: string, ligne: number): void {
    if (this.liens.parleEnDirect) return;
    this.erreur(`« ${phrase} » agit sur une conversation, et aucune page n'en ouvre : écrivez d'abord parler en direct avec "…" de la source "…" dans appel. Pour un appel entre personnes, il faut un bloc serveur "…" dans ce fichier.`, ligne);
  }

  /** Le bloc nommé par « "fil" est remonte » ou « aller en bas de "fil" » : il suit sa fin. */
  private fil(phrase: { fil?: string; bloc?: string; ligne: number }): void {
    const nom = phrase.fil!;
    const bloc = this.blocsNommes.get(nom);
    if (!bloc) {
      this.erreur(`aucun fil « ${nom} » dans cette page : écrivez colonne "${nom}" avec defilement interne depuis le bas :${proposerNom(nom, this.blocsNommes.keys())}`, phrase.ligne);
      return;
    }
    if (!bloc.fil) this.erreur(`« ${nom} » ne suit pas sa fin : écrivez colonne "${nom}" avec defilement interne depuis le bas :`, phrase.ligne);
    phrase.bloc = bloc.id;
  }

  /** Une phrase de salon dans une page (salons.ts). */
  private actionSalon(action: ActionSalon, contexte: Contexte): void {
    const phrase = { creer: 'creer un salon', rejoindre: 'rejoindre le salon', quitter: 'quitter le salon', partager: 'partager … avec le salon', evenement: 'envoyer evenement … au salon' }[action.operation];
    this.demandeUnServeur(phrase, action.ligne);
    if (this.fonctionOuverte !== undefined) this.erreur(`une fonction calcule une valeur : « ${phrase} » s’écrit dans un événement ou dans « a chaque image ».`, action.ligne);
    else if (contexte === 'vue') this.horsEvenement(phrase, action.ligne);
    if (action.salon !== undefined && this.liens.serveur !== undefined) salonDeLaPage(action.salon, this.liens.salons ?? new Map(), action.ligne, (m, l) => this.erreur(m, l));
    if (action.code) {
      const type = this.typeDe(action.code);
      if (estConnu(type) && type.genre !== 'texte') this.erreur('« rejoindre le salon … avec code … » attend le code en texte (6 caractères).', action.ligne);
    }
    if (action.destination !== undefined) {
      const symbole = this.variable(action.destination, action.ligne);
      if (symbole && estConnu(symbole.type) && symbole.type.genre !== 'texte') this.erreur(`« creer un salon … dans ${action.destination} » range le code du salon, un texte : « ${action.destination} » n’en est pas un.`, action.ligne);
    }
    if (action.evenement !== undefined) verifierNomEvenement(action.evenement, action.ligne, (m, l) => this.erreur(m, l));
    if (action.valeur) {
      const type = this.typeDe(action.valeur);
      if (estConnu(type) && type.genre !== 'fiche') this.erreur(`« ${phrase} » attend une fiche (fiche avec x 10 et y 20) : ses champs sont des nombres, textes, booléens, listes ou fiches.`, action.ligne);
    }
  }

  /** « joueurs du salon » (les autres joueurs, avec ce qu'ils partagent), « le salon est connecte ». */
  private valeurSalon(expression: ValeurSalon): TypeValeur {
    this.demandeUnServeur(expression.operation === 'joueurs' ? 'joueurs du salon' : 'le salon est connecte', expression.ligne);
    if (expression.operation === 'connecte') return BOOLEEN;
    if (expression.operation !== 'joueurs') return TEXTE;
    // Les fiches partagées par cette page : leur type, quand il se lit sans rien évaluer (« partager moi … »).
    const partages: (TypeValeur | undefined)[] = [];
    for (const action of actionsSalon(this.page.corps)) {
      if (action.operation !== 'partager') continue;
      const nom = nomPartage(action.valeur);
      if (nom === undefined) partages.push(undefined);
      else {
        const type = this.portees.chercher(nom)?.type;
        if (type) partages.push(type);
      }
    }
    const type = typeDesJoueurs(partages);
    TYPES_JOUEURS.set(expression, type);
    return type;
  }

  private horsEvenement(nom: string, ligne: number, conseil = ''): void {
    this.erreur(`« ${nom} » ne s'utilise que dans un événement (quand …).${conseil}`, ligne);
  }
}

/** Vrai si l'élément porte ce nom ou ce libellé. */
function vise(element: ElementRecense, texte: string): boolean {
  return element.nom === texte || element.libelle === texte || element.modele === texte;
}

/** Le texte d'une chaîne écrite sans {variable}, sinon undefined. */
function texteLitteral(expression: Expression): string | undefined {
  if (expression.type !== 'Chaine') return undefined;
  if (expression.parties.some((p) => p.type === 'variable')) return undefined;
  return expression.parties.map((p) => p.valeur).join('');
}

/** « « stock » », « le champ « email » » ou « cette valeur ». */
/** « p.prix » : l'écriture d'une variable ou d'un champ. */
function nomExpression(expression: Expression): string {
  if (expression.type === 'Reference') return expression.nom;
  if (expression.type === 'AccesChamp') return `${nomExpression(expression.objet)}.${expression.champ}`;
  return '…';
}

function decrire(expression: Expression): string {
  if (expression.type === 'Reference' || expression.type === 'AccesChamp') return `« ${nomExpression(expression)} »`;
  if (expression.type === 'Champ') return `le champ « ${expression.nom} »`;
  if (expression.type === 'Mesure') return `« ${String(expression.valeur).replace('.', ',')} ${expression.unite}${Math.abs(expression.valeur) >= 2 ? 's' : ''} »`;
  return 'cette valeur';
}

/** La réponse de « envoyer requete vers "fidelite" avec id … » : les champs que rend le serveur produit. */
const TYPE_FIDELITE: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'tampons', type: { genre: 'nombre' } },
    { nom: 'objectif', type: { genre: 'nombre' } },
    { nom: 'restant', type: { genre: 'nombre' } },
    { nom: 'recompenses', type: { genre: 'nombre' } },
    { nom: 'recompense', type: { genre: 'texte' } },
  ],
};

const PHRASES_VOIX: Record<ActionVoix['operation'], string> = {
  parler: 'parler en direct', ecrire: 'ecrire … pendant l\'appel', raccrocher: 'raccrocher', couperMicro: 'couper micro', activerMicro: 'activer micro',
  couperParole: 'couper la parole', arreterSons: 'arreter le son', basDuFil: 'aller en bas de', arreterEnregistrement: 'arreter l\'enregistrement', annulerEnregistrement: 'annuler l\'enregistrement',
  arreterReponse: 'arreter la reponse', dicter: 'dicter', arreterDictee: 'arreter la dictee',
};

/** Les champs où la voix s'écrit. */
const CHAMPS_DICTES = new Set(['texte', 'texteLong', 'recherche']);

/** Ce qu'une fonction ne peut pas faire (elle calcule une valeur) : le nom de l'action, ou rien. */
function actionInterditeDansUneFonction(instruction: Instruction): string | undefined {
  switch (instruction.type) {
    case 'Action':
      return instruction.action === 'afficher' ? 'afficher' : NOMS_ACTIONS[instruction.action];
    case 'Requete':
      return 'envoyer requete';
    case 'Connexion':
      return 'se connecter';
    case 'ConnexionGoogle':
      return 'se connecter avec google';
    case 'ConnexionApple':
      return 'se connecter avec apple';
    case 'OuvertureSession':
      return 'ouvrir la session';
    case 'ConnexionCleAcces':
      return "se connecter par cle d'acces";
    case 'AjoutCleAcces':
      return "ajouter cle d'acces";
    case 'AccordGoogle':
      return 'demander un accord a google';
    case 'SignatureDefi':
      return "signer … avec cle d'acces";
    case 'ActivationDoubleAuthentification':
      return 'activer double authentification';
    case 'ChangementMotDePasse':
      return 'changer le mot de passe';
    case 'Invitation':
      return 'inviter';
    case 'ChangementRole':
      return 'changer role';
    case 'ChangementCompte':
      return 'changer compte';
    case 'FaireAction':
      return 'faire';
    case 'ActivationNotifications':
      return 'activer notifications';
    case 'PrisePhoto':
      return 'photo';
    case 'FichierColle':
      return 'coller un fichier';
    case 'EnregistrementMedia':
      return 'enregistrer';
    case 'EnregistrerImage':
      return 'enregistrer';
    case 'EtalonnerCamera':
      return 'etalonner la camera';
    case 'ScanDocument':
      return 'scanner document';
    case 'RecadragePhoto':
      return 'recadrer photo';
    case 'Localisation':
      return 'position';
    case 'ScanCode':
      return 'scanner code';
    case 'VerificationIdentite':
      return 'verifier identite';
    case 'Impression':
      return 'imprimer la page';
    case 'Vibration':
      return 'vibrer';
    case 'NombreSurIcone':
      return 'afficher … sur l’icone';
    case 'ActionVoix':
      return PHRASES_VOIX[instruction.operation];
    case 'GesteReunion':
      return 'geste de réunion';
    case 'CommencerActivite':
      return 'commencer activite';
    case 'TerminerActivite':
      return 'terminer activite';
    case 'Dire':
      return 'dire';
    case 'Transcription':
      return 'transcrire';
    case 'LectureVoix':
      return 'lire a voix haute';
    case 'DemandeIa':
      return 'demander a ia';
    case 'ParlerAgent':
      return 'parler a agent';
    case 'Paiement':
      return 'payer';
    case 'TelechargementDocument':
      return 'telecharger document';
    case 'DemandeLienMotDePasse':
      return 'demander un lien de mot de passe';
    case 'ChoixMotDePasse':
      return 'choisir le mot de passe';
    case 'TelechargementBon':
      return 'telecharger bon';
    case 'TelechargementCsv':
      return 'telecharger en csv';
    case 'TelechargementSource':
      return 'telecharger';
    case 'Deconnexion':
      return 'se deconnecter';
    case 'SuppressionCompte':
      return 'supprimer mon compte';
    case 'CreationCompte':
      return 'creer mon compte';
    case 'ConfirmationAdresse':
      return 'confirmer mon adresse';
    case 'CompterReussite':
      return 'compter la reussite';
    case 'Suppression':
      return 'supprimer';
    case 'Modification':
      return 'modifier';
    case 'Minuterie':
      return instruction.mode === 'apres' ? 'apres …' : 'toutes les …';
    case 'Copier':
      return 'copier';

    case 'Partager':
      return 'partager';
    case 'Confirmer':
      return 'confirmer';
    default:
      return undefined;
  }
}

/** Les variables lues par une comparaison (« n est inferieur a fin » : n, fin). */
/** Au-delà, « repeter » fige la page. */
const REPETITIONS_RAISONNABLES = 100000;

/** « 1 est egal a 1 » : une comparaison entre deux valeurs écrites, sans variable ni lecture. */
function toutEcrit(test: Test): boolean {
  if (test.type === 'Combinaison') return toutEcrit(test.gauche) && toutEcrit(test.droite);
  const ecrite = (e: Expression | undefined) => e !== undefined && (e.type === 'Nombre' || e.type === 'Booleen');
  return ecrite(test.gauche) && ecrite(test.droite);
}

function nomsLus(test: Test): string[] {
  if (test.type === 'Combinaison') return [...nomsLus(test.gauche), ...nomsLus(test.droite)];
  const noms: string[] = [];
  const lire = (e: Expression | undefined): void => {
    if (!e) return;
    if (e.type === 'Reference') noms.push(e.nom);
    else if (e.type === 'AccesChamp') lire(e.objet);
    else if (e.type === 'Calcul') {
      lire(e.gauche);
      lire(e.droite);
    } else if (e.type === 'Compte') lire(e.liste);
  };
  lire(test.gauche);
  lire(test.droite);
  return noms;
}

/** « envoyer fichier … vers "api/discussions_…_pieces" » : la pièce jointe d'une discussion, reçue par le temps réel. */
const estPieceDeDiscussion = (adresse: string): boolean => /^api\/discussions_[a-z0-9_]+_pieces$/.test(adresse);

/** Les variables changées par des instructions (changer, ajouter, retirer, une réponse de requête), blocs compris. */
function nomsChanges(instructions: Instruction[], noms = new Set<string>()): Set<string> {
  for (const i of instructions) {
    if (i.type === 'Affectation') noms.add(i.nom);
    else if (i.type === 'ModificationListe') noms.add(i.liste);
    else if ((i.type === 'OperationFichier' || i.type === 'OperationArchive' && 'variable' in i) && i.variable !== undefined) noms.add(i.variable);
    else if (i.type === 'Requete' && i.resultat !== undefined) noms.add(i.resultat);
    else if (i.type === 'EnvoiFichier') {
      if (i.suivi !== undefined) noms.add(i.suivi);
      if (i.resultat !== undefined) noms.add(i.resultat);
    } else if (i.type === 'Condition') {
      nomsChanges(i.alors, noms);
      nomsChanges(i.sinon, noms);
    } else if (i.type === 'Boucle' || i.type === 'TantQue' || i.type === 'Repeter') nomsChanges(i.corps, noms);
    else if (i.type === 'Selon') {
      for (const c of i.cas) nomsChanges(c.corps, noms);
      nomsChanges(i.sinon, noms);
    }
  }
  return noms;
}

/**
 * Ce qui habille un « {…} » de texte : « prix en FC » (une
 * devise) ou « n article » (un mot à accorder), et le chemin de la valeur.
 */
type FormatDevise = 'FC' | 'EUR' | 'USD' | 'Ko' | 'Mo';

function habillageDe(texteLu: string): { chemin: string; devise?: FormatDevise; mot?: string; pluriel?: string; depuis?: boolean; forme?: 'dateLongue' | 'lettres'; majuscule?: boolean } | { erreur: string } {
  // « {jour en date longue avec majuscule} », « {total en lettres} ».
  const majuscule = /^(.+?)\s+avec\s+majuscule$/u.exec(texteLu);
  const texte = majuscule ? majuscule[1] : texteLu;
  const longue = /^(.+?)\s+en\s+date\s+longue$/u.exec(texte);
  if (longue) return { chemin: longue[1], forme: 'dateLongue', ...(majuscule ? { majuscule: true } : {}) };
  const lettres = /^(.+?)\s+en\s+lettres$/u.exec(texte);
  if (lettres) return { chemin: lettres[1], forme: 'lettres', ...(majuscule ? { majuscule: true } : {}) };
  if (majuscule) return { erreur: '« avec majuscule » s\'écrit après « en date longue » ou « en lettres » : {jour en date longue avec majuscule}.' };
  // « {r.cree depuis} » : « il y a 3 jours ».
  const depuis = /^(\S+)\s+depuis$/u.exec(texte);
  if (depuis) return { chemin: depuis[1], depuis: true };
  const argent = /^(.+?)\s+en\s+(\S+)$/u.exec(texte);
  if (argent) {
    // « {photo.taille en Mo} » : une taille de fichier, écrite en kilo-octets ou en mégaoctets.
    const unite = ({ ko: 'Ko', mo: 'Mo' } as const)[argent[2].toLowerCase() as 'ko' | 'mo'];
    if (unite) return { chemin: argent[1], devise: unite, mot: argent[2] };
    const devise = DEVISES[argent[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()];
    if (!devise) return { erreur: `« ${argent[2]} » n'est pas une devise connue. Devises : FC, euros, dollars (et Ko, Mo pour une taille).${proposerNom(argent[2], [...Object.keys(DEVISES), 'Ko', 'Mo'])}` };
    return { chemin: argent[1], devise, mot: argent[2] };
  }
  if (/^fuseau\s+horaire$/iu.test(texte)) return { chemin: texte };
  const pluriel = /^(\S+)\s+(\p{L}[\p{L}'-]*)$/u.exec(texte);
  if (pluriel) return { chemin: pluriel[1], pluriel: pluriel[2] };
  return { chemin: texte };
}

/** Le nom des valeurs propres au serveur, pour dire qu'elles ne vont pas dans une page. */
const DECRIRE_VALEUR_SERVEUR: Record<'ValeurAuChoix' | 'ValeurDeSecours' | 'TableLue' | 'TexteServeur' | 'Horodatage' | 'TexteCoupe' | 'FichierTexte' | 'TexteAvant', string> = {
  ValeurAuChoix: '« … si … sinon … »',
  ValeurDeSecours: '« … sinon … »',
  TableLue: 'la lecture d’une table',
  TexteServeur: '« sans balises de » ou « simplifie de »',
  Horodatage: '« jour de l’horodatage » ou « heure de l’horodatage »',
  TexteCoupe: '« coupe a … caracteres »',
  FichierTexte: '« le fichier "…" »',
  TexteAvant: '« … avant "…" »',
};

/** « liste de nombres », « point » : un type écrit, comme on l'a écrit. */
/** « boite de nombres » : le type générique, avec ce que reçoit chacune de ses sortes. */
function specialiser(declare: TypeValeur, annote: Extract<TypeAnnote, { genre: 'nomme' }>, declares: Map<string, TypeValeur>, diagnostics: Diagnostic[]): TypeValeur {
  if (declare.genre !== 'fiche') return declare;
  const sortes = declare.sortes ?? [];
  const recus = annote.arguments ?? [];
  if (sortes.length === 0) {
    diagnostics.push({ gravite: 'erreur', ligne: annote.ligne, message: `le type « ${declare.modele} » n'a pas de sorte à choisir : écrivez « ${declare.modele} » seul. Un type générique se déclare « type ${declare.modele} de quelque chose : ».` });
    return declare;
  }
  if (recus.length !== sortes.length) {
    diagnostics.push({ gravite: 'erreur', ligne: annote.ligne, message: `le type « ${declare.modele} » a ${sortes.length} sorte${sortes.length > 1 ? 's' : ''} (${sortes.join(' et ')}) ; ici, ${recus.length} sont données : ${decrireAnnote(annote)}.` });
    return declare;
  }
  const liens = new Map(sortes.map((nom, i): [string, TypeValeur] => [nom, typeDeAnnote(recus[i]!, declares, diagnostics)]));
  return avecSortes(declare, liens);
}

export function decrireAnnote(annote: TypeAnnote): string {
  const rien = annote.ouRien ? ' ou rien' : '';
  if (annote.genre === 'elementXml') return 'element xml' + rien;
  if (annote.genre === 'liste' || annote.genre === 'ensemble') return `${annote.genre} de ${decrireAnnote(annote.de)}${rien}`;
  if (annote.genre === 'tuple') return `(${annote.elements.map(decrireAnnote).join(', ')})${rien}`;
  if (annote.genre === 'nomme' && annote.arguments) return `${annote.nom} de ${annote.arguments.map(decrireAnnote).join(' et ')}${rien}`;
  if (annote.genre === 'nomme' || annote.genre === 'sorte') return annote.nom + rien;
  const bornes = 'bornes' in annote && annote.bornes ? ` entre ${annote.bornes.min} et ${annote.bornes.max}` : '';
  return `${annote.genre}${'entier' in annote && annote.entier ? ' entier' : ''}${bornes}${rien}`;
}

/** Les événements de toute la page : écrits dans une boucle, ils n'en reçoivent pas la ligne. */
const EVENEMENTS_DE_LA_PAGE = new Map<Evenement['genre'], string>([['chargement', 'quand la page se charge'], ['touche', "quand l'utilisateur appuie sur …"], ['fermetureFenetre', 'quand la fenetre … se ferme']]);

/**
 * Dans une application, la date qu'une fonction ou un composant reçoit peut être l'instant d'une API, dans n'importe quel
 * fuseau : l'ordre de deux dates s'y calcule. Un programme seul compare les jours comme leurs textes.
 */
function dateRecue(type: TypeValeur, avecPages: boolean): TypeValeur {
  if (!avecPages) return type;
  if (type.genre === 'texte' && type.date !== undefined) return { genre: 'texte', date: 'instant' };
  return type.genre === 'liste' ? listeDe(dateRecue(type.de, avecPages)) : type;
}

/** Ce qu'un type écrit peut nommer : un type déclaré, sinon une donnée d'une source. */
const typesEcrits = (resultat: ResultatAnalyse): Map<string, TypeValeur> => new Map([...resultat.donneesDesSources, ...resultat.typesDeclares]);

/**
 * Un type écrit (« nombre », « liste de points »), en type de l'analyse. Une date est un texte qui s'affiche comme une
 * date ; un dictionnaire est une valeur souple ; « fonction » seul ne dit pas combien de valeurs elle reçoit.
 */
export function typeDeAnnote(annote: TypeAnnote, declares: Map<string, TypeValeur>, diagnostics: Diagnostic[]): TypeValeur {
  switch (annote.genre) {
    case 'texte':
      return TEXTE;
    case 'date':
      return { genre: 'texte', date: true };
    case 'nombre': {
      // « liste de tours », quand le programme a son « type tour : » : ce type, et non l'unité du même nom.
      const propre = annote.unite && [annote.unite, annote.unite.replace(/[sx]$/, '')].find((n) => declares.has(n));
      if (propre) return declares.get(propre)!;
      return { genre: 'nombre', ...(annote.entier ? { entier: true as const } : {}), ...(annote.bornes ? { bornes: annote.bornes } : {}), ...(annote.unite ? { unite: mesureEcrite(annote.unite).dimension } : {}) };
    }
    case 'booleen':
      return BOOLEEN;
    case 'decimal':
      return DECIMAL;
    case 'octets':
      return OCTETS;
    case 'elementXml':
      return ELEMENT_XML;
    case 'image':
      return IMAGE;
    case 'formule':
      return FORMULE;
    case 'dictionnaire':
      return INCONNU;
    case 'fonction':
      return { genre: 'fonction', retour: INCONNU };
    case 'liste':
      return listeDe(typeDeAnnote(annote.de, declares, diagnostics));
    case 'tuple':
      return typeTuple(annote.elements.map((element) => typeDeAnnote(element, declares, diagnostics)));
    case 'suite':
      return { genre: 'suite', de: typeDeAnnote(annote.de, declares, diagnostics) };
    case 'tableau':
      return { genre: 'tableau', de: typeDeAnnote(annote.de, declares, diagnostics) };
    case 'ensemble':
      return ensembleDe(typeDeAnnote(annote.de, declares, diagnostics));
    case 'sorte':
      return { genre: 'sorte', nom: annote.nom };
    case 'nomme': {
      // « liste de points » : le nom au pluriel.
      const nom = [annote.nom, annote.nom.replace(/[sx]$/, '')].find((n) => declares.has(n));
      if (nom) return annote.arguments ? specialiser(declares.get(nom)!, annote, declares, diagnostics) : declares.get(nom)!;
      const connus = [...declares.keys()];
      diagnostics.push({
        gravite: 'erreur',
        ligne: annote.ligne,
        message: `le type « ${annote.nom} » n'existe pas. Types : texte, nombre, booleen, date, liste de …, dictionnaire, fonction${connus.length ? `, ${connus.join(', ')}` : ''}.${proposerNom(annote.nom, ['texte', 'nombre', 'booleen', 'date', 'dictionnaire', 'fonction', ...connus])}`,
      });
      return INCONNU;
    }
  }
}

/** « type point : » : chaque type devient une fiche, avec le type de chaque champ ; un type ne se contient pas lui-même. */
function enregistrerTypes(declarations: DeclarationType[], resultat: ResultatAnalyse): void {
  const parNom = new Map<string, DeclarationType>();
  for (const declaration of declarations) {
    const deja = parNom.get(declaration.nom);
    if (deja) {
      resultat.diagnostics.push({ gravite: 'erreur', ligne: declaration.ligne, message: `le type « ${declaration.nom} » est déjà déclaré (ligne ${deja.ligne}).` });
      continue;
    }
    if (['texte', 'nombre', 'booleen', 'date', 'dictionnaire', 'fonction', 'liste', 'fiche'].includes(simplifier(declaration.nom))) {
      resultat.diagnostics.push({ gravite: 'erreur', ligne: declaration.ligne, message: `« ${declaration.nom} » est déjà un type du langage : donnez un autre nom à ce type.` });
      continue;
    }
    parNom.set(declaration.nom, declaration);
  }
  const enCours: string[] = [];
  const resoudre = (nom: string): TypeValeur => {
    const deja = resultat.typesDeclares.get(nom);
    if (deja) return deja;
    const declaration = parNom.get(nom)!;
    if (enCours.includes(nom)) {
      resultat.diagnostics.push({ gravite: 'erreur', ligne: declaration.ligne, message: `le type « ${nom} » se contient lui-même (${[...enCours.slice(enCours.indexOf(nom)), nom].join(' → ')}) : une valeur n'aurait jamais de fin. Rangez-les dans une liste (enfants : liste de ${nom}s), qui peut être vide.` });
      return INCONNU;
    }
    enCours.push(nom);
    if (declaration.formes) {
      const type = typeAFormes(declaration);
      enCours.pop();
      resultat.typesDeclares.set(nom, type);
      return type;
    }
    const champs: { nom: string; type: TypeValeur; date?: true }[] = [];
    for (const champ of declaration.champs) {
      if (champs.some((c) => c.nom === champ.nom)) {
        resultat.diagnostics.push({ gravite: 'erreur', ligne: champ.ligne, message: `le champ « ${champ.nom} » est déjà dans le type « ${nom} ».` });
        continue;
      }
      champs.push({ nom: champ.nom, type: typeDuChamp(champ.type, false), ...(champ.type.genre === 'date' ? { date: true as const } : {}) });
    }
    enCours.pop();
    verifierSortesEmployees(declaration);
    const type: TypeValeur = { genre: 'fiche', champs, modele: nom, ...sortesDe(declaration) };
    resultat.typesDeclares.set(nom, type);
    return type;
  };
  /** « type boite de quelque chose : » : ses sortes, et elles-mêmes comme ce qu'elles reçoivent tant qu'on ne les choisit pas. */
  const sortesDe = (declaration: DeclarationType) =>
    declaration.sortes?.length ? { sortes: [...declaration.sortes], arguments: declaration.sortes.map((nom): TypeValeur => ({ genre: 'sorte', nom })) } : {};
  /** Un champ qui emploie « quelque chose » demande que le type le déclare (« type boite de quelque chose : »). */
  const verifierSortesEmployees = (declaration: DeclarationType) => {
    const employees = (annote: TypeAnnote): string[] =>
      annote.genre === 'sorte' ? [annote.nom] : annote.genre === 'liste' || annote.genre === 'ensemble' ? employees(annote.de) : annote.genre === 'tuple' ? annote.elements.flatMap(employees) : annote.genre === 'nomme' ? (annote.arguments ?? []).flatMap(employees) : [];
    const champs = [...declaration.champs, ...(declaration.formes ?? []).flatMap((f) => f.champs)];
    for (const champ of champs) {
      const absente = employees(champ.type).find((sorte) => !declaration.sortes?.includes(sorte as 'quelque chose'));
      if (absente) {
        const ecrites = [...new Set([...(declaration.sortes ?? []), absente])].sort((x, y) => (x === 'quelque chose' ? -1 : y === 'quelque chose' ? 1 : 0));
        resultat.diagnostics.push({ gravite: 'erreur', ligne: champ.ligne, message: `le champ « ${champ.nom} » emploie « ${absente} » : écrivez « type ${declaration.nom} de ${ecrites.join(' et ')} : » pour que le type reçoive cette sorte à l'emploi.` });
      }
    }
  };
  // `dansListe` : un type peut se contenir par une liste (un arbre : « enfants : liste de noeuds »), qui peut être vide.
  const typeDuChamp = (annote: TypeAnnote, dansListe: boolean): TypeValeur => {
    if (annote.genre === 'liste') return listeDe(typeDuChamp(annote.de, true));
    if (annote.genre === 'tuple') return typeTuple(annote.elements.map((element) => typeDuChamp(element, dansListe)));
    if (annote.genre === 'nomme') {
      const nom = [annote.nom, annote.nom.replace(/[sx]$/, '')].find((n) => parNom.has(n));
      if (nom && dansListe && enCours.includes(nom)) return { genre: 'fiche', champs: [], modele: nom, recursif: true };
      if (nom) return annote.arguments ? specialiser(resoudre(nom), annote, resultat.typesDeclares, resultat.diagnostics) : resoudre(nom);
    }
    return typeDeAnnote(annote, typesEcrits(resultat), resultat.diagnostics);
  };
  /** Un type à plusieurs formes : ses formes, et tous leurs champs réunis (plus « forme »). */
  const typeAFormes = (declaration: DeclarationType): TypeValeur => {
    const formes: NonNullable<Extract<TypeValeur, { genre: 'fiche' }>['formes']> = [];
    const reunis: { nom: string; type: TypeValeur; date?: true }[] = [{ nom: 'forme', type: TEXTE }];
    for (const forme of declaration.formes!) {
      // Le type caché d'un rôle : ses formes portent le nom des types, et ne se créent pas par leur nom.
      if (declaration.role) {
        const type = typeDuChamp(forme.champs[0]!.type, false);
        reunis.push({ nom: forme.nom, type });
        formes.push({ nom: forme.nom, champs: [{ nom: forme.nom, type }] });
        continue;
      }
      if (resultat.formes.has(forme.nom) || parNom.has(forme.nom)) {
        resultat.diagnostics.push({ gravite: 'erreur', ligne: forme.ligne, message: `« ${forme.nom} » nomme déjà ${parNom.has(forme.nom) ? 'un type' : 'une forme'} : chaque forme a son nom.` });
        continue;
      }
      resultat.formes.set(forme.nom, declaration.nom);
      const champs: { nom: string; type: TypeValeur; date?: true }[] = [];
      for (const champ of forme.champs) {
        if (simplifier(champ.nom) === 'forme') {
          resultat.diagnostics.push({ gravite: 'erreur', ligne: champ.ligne, message: `« forme » est le nom de la forme d'une valeur (f.forme) : donnez un autre nom à ce champ.` });
          continue;
        }
        const type = typeDuChamp(champ.type, false);
        champs.push({ nom: champ.nom, type, ...(champ.type.genre === 'date' ? { date: true as const } : {}) });
        const deja = reunis.find((c) => c.nom === champ.nom);
        if (!deja) reunis.push({ nom: champ.nom, type, ...(champ.type.genre === 'date' ? { date: true as const } : {}) });
        else if (!compatibles(deja.type, type)) resultat.diagnostics.push({ gravite: 'erreur', ligne: champ.ligne, message: `le champ « ${champ.nom} » est ${decrireType(deja.type)} dans une autre forme de « ${declaration.nom} » : un même nom garde un même type d'une forme à l'autre.` });
      }
      formes.push({ nom: forme.nom, champs });
    }
    verifierSortesEmployees(declaration);
    return { genre: 'fiche', champs: reunis, modele: declaration.nom, formes, ...(declaration.role ? { role: true as const } : {}), ...sortesDe(declaration) };
  };
  for (const nom of parNom.keys()) resoudre(nom);
}

/** « il manque le champ y » : ce qui sépare une fiche du type attendu. */
function manquesDeFiche(attendu: TypeValeur, recu: TypeValeur): string {
  if (attendu.genre !== 'fiche' || recu.genre !== 'fiche') return '';
  const manquants = attendu.champs.filter((c) => !recu.champs.some((d) => d.nom === c.nom)).map((c) => c.nom);
  return manquants.length ? ` Il lui manque : ${manquants.join(', ')}.` : '';
}

/**
 * Ce qu'un test dit des variables qui peuvent être rien : `vrai`, celles qui ont une valeur quand le test est vrai
 * (« c est different de rien », « c n'est pas rien ») ; `faux`, quand il est faux (« c est rien »).
 */
function sureteDuTest(test: Test): { vrai: string[]; faux: string[] } {
  if (test.type === 'Combinaison') {
    const g = sureteDuTest(test.gauche);
    const d = sureteDuTest(test.droite);
    if (test.operateur === 'et') return { vrai: [...g.vrai, ...d.vrai], faux: g.faux.filter((n) => d.faux.includes(n)) };
    return { vrai: g.vrai.filter((n) => d.vrai.includes(n)), faux: [...g.faux, ...d.faux] };
  }
  if (test.gauche.type !== 'Reference') return { vrai: [], faux: [] };
  const nom = test.gauche.nom;
  const droiteRien = test.droite?.type === 'Rien';
  let aUneValeurSiVrai: boolean | undefined;
  if (test.operateur === 'rien') aUneValeurSiVrai = false;
  else if (test.operateur === 'different' && droiteRien) aUneValeurSiVrai = true;
  else if (test.operateur === 'egal' && droiteRien) aUneValeurSiVrai = false;
  if (aUneValeurSiVrai === undefined) return { vrai: [], faux: [] };
  if (test.negation) aUneValeurSiVrai = !aUneValeurSiVrai;
  return aUneValeurSiVrai ? { vrai: [nom], faux: [] } : { vrai: [], faux: [nom] };
}

/** Un bloc qui sort toujours : sa dernière instruction rend, refuse, arrête ou quitte. */
function toujoursSortant(corps: Instruction[]): boolean {
  const derniere = corps[corps.length - 1];
  if (!derniere) return false;
  if (['Rendre', 'Retour', 'Refus', 'Arreter', 'PasserAuSuivant', 'Quitter'].includes(derniere.type)) return true;
  return derniere.type === 'Condition' && derniere.sinon.length > 0 && toujoursSortant(derniere.alors) && toujoursSortant(derniere.sinon);
}

/** Un nombre écrit tel quel (« 45 », « -2,5 »), sinon undefined. */
function nombreEcrit(expression: Expression): number | undefined {
  if (expression.type === 'Nombre') return expression.valeur;
  const e = expression as unknown as { type: string; operateur?: string; valeur?: unknown; droite?: unknown; gauche?: unknown };
  if (e.type === 'Negation' && typeof (e.valeur as { valeur?: unknown })?.valeur === 'number') return -(e.valeur as { valeur: number }).valeur;
  return undefined;
}

const formaterBorne = (n: number) => String(n).replace('.', ',');

/** Une connexion du réseau (TCP ou WebSocket) : son adresse et son port se lisent. */
const CONNEXION_RESEAU: Extract<TypeValeur, { genre: 'fiche' }> = { genre: 'fiche', modele: 'connexion', champs: [{ nom: 'adresse', type: TEXTE }, { nom: 'port', type: NOMBRE }] };
/** Un message reçu par « ecouter en udp » : son texte, et d'où il vient. */
const MESSAGE_UDP: Extract<TypeValeur, { genre: 'fiche' }> = { genre: 'fiche', modele: 'message udp', champs: [{ nom: 'texte', type: TEXTE }, { nom: 'adresse', type: TEXTE }, { nom: 'port', type: NOMBRE }] };
