import type { Monde, Robot } from './ast-robots.js';
import type { IconeDessinee } from '../icones-svg.js';
import type { PartieChaine } from '../lexer/types.js';
import type { Dessin3d, Etalonnage, FormeScene, LumiereIndirecte, Vent, Materiau, MesuresScene, RenduRealiste, MouvementJeu, ParDessusScene, PhysiqueJeu, PlaceEcran, Scene, SonJeu, TournerCamera, ValeurJeu, VueDessus } from './ast-jeux.js';
import type { JouerSequence, Sequence } from './ast-sequences.js';
import type { SurCarteGraphique } from './ast-gpu.js';

export type { Dessin3d, Etalonnage, FormeScene, LumiereIndirecte, Vent, Materiau, MesuresScene, RenduRealiste, MouvementJeu, ParDessusScene, PhysiqueJeu, PlaceEcran, Scene, SonJeu, TournerCamera, ValeurJeu, VueDessus } from './ast-jeux.js';
export type { ActionPlanSequence, CibleRegard, CourbeSequence, JouerSequence, MusiqueSequence, PlanSequence, QualiteSequence, Sequence } from './ast-sequences.js';
export type { SurCarteGraphique } from './ast-gpu.js';

export interface Programme {
  type: 'Programme';
  pages: Page[];
  /** « constante … » et « calcul … » en haut du fichier : déjà écrits dans ses pages ; `reunir` les écrit dans celles des autres fichiers. */
  calculsPartages?: DeclarationVariable[];
  /** Les blocs « style : », en CSS recopié tel quel. */
  styles: BlocStyle[];
  /** « style "carte" : » : les styles écrits en Humalis, déjà en déclarations CSS (aussi ajoutés à `styles`). */
  stylesHumalis?: { nom: string; declarations: [string, string][] }[];
  /** Les « utiliser style "…" » : des fichiers CSS séparés. */
  fichiersStyle: FichierStyle[];
  /** « utiliser icones "./icones.svg" » : les dessins propres au projet. */
  fichiersIcones?: { chemin: string; ligne: number }[];
  /** « utiliser dossier "./images" » : un dossier de médias recopié tout entier dans le site et les applications. */
  dossiersMedias?: { chemin: string; ligne: number }[];
  /** « utiliser dessin 3d "Ocean" sur web "…" et sur apple "…" » : les dessins 3d écrits à la main (ast-jeux.ts). */
  dessins3d?: Dessin3d[];
  /** Les icônes lues dans ces fichiers (rempli à la lecture des fichiers). */
  iconesDessinees?: IconeDessinee[];
  /** « barre laterale avec style "x" : » : la barre latérale écrite comme une page. */
  barreDessinee?: Disposition;
  /** « utiliser donnees … » (CSV, JSON) ; avec `texte`, « utiliser texte … » : le fichier tel quel, en texte. */
  donneesFichiers: { nom: string; chemin: string; ligne: number; texte?: true }[];
  /** Les variables déclarées en haut du fichier (« avec partagee »). */
  partages: DeclarationVariable[];
  /** Les « utiliser module … depuis … » (JavaScript) et « utiliser composant … sur apple … » (vues natives). */
  composantsExternes: ComposantExterne[];
  /** « paquet swift "https://…" version "1.2" » : une bibliothèque Swift, pour les vues écrites à la main. */
  paquetsSwift?: { adresse: string; version: string; produit?: string; ligne: number }[];
  /** « paquet android "groupe:nom" version "1.2" » : une bibliothèque Gradle, pour les vues Kotlin écrites à la main. */
  paquetsAndroid?: { nom: string; version: string; ligne: number }[];
  /** « paquet windows "Nom" version "1.2" » : une bibliothèque NuGet, pour les vues C# écrites à la main. */
  paquetsWindows?: { nom: string; version: string; ligne: number }[];
  /** Les composants ESP-IDF du micrologiciel, à version exacte. */
  paquetsCarte?: { nom: string; version: string; ligne: number }[];
  /** Les formes d'application spéciales : widgets, activités en direct, raccourcis, voix, clavier… */
  formes?: Formes;
  /** « liens profonds "magasin" » : les adresses magasin://… ouvrent les pages de l'application. */
  /** « onglets de l'application : » : les pages principales. */
  ongletsApplication?: { titre: string; page: string; icone?: string; groupe?: string; plateformes?: string[]; ligne: number }[];
  /** « avec barre laterale "X" » : la barre du Mac est dessinée par ce module. */
  barreLaterale?: string;
  /** « onglets de l'application avec barre seulement sur les onglets » : la barre se cache sur les autres pages. */
  barreSurOngletsSeulement?: boolean;
  liensProfonds?: { schema: string; /** Le site, et éventuellement le début du chemin. */ domaine?: string; ligne: number };
  /** « mises a jour depuis "https://…" » : où l'application de bureau installée cherche ses nouvelles versions. */
  misesAJour?: { adresse: string; ligne: number };
  /** « mises a jour par le magasin » : sur Android, Google Play télécharge la nouvelle version pendant l'emploi. */
  misesAJourMagasin?: { ligne: number };
  /** « pages gardees sur l'appareil » : ce que les pages ont lu s'affiche dès l'ouverture, même hors ligne. */
  pagesGardees?: PagesGardees;
  /** « vibration legere au toucher » : chaque toucher d'un bouton, d'un lien ou d'une carte se sent sous le doigt. */
  vibrationAuToucher?: { ligne: number };
  /** Les « composant "Fiche" : » écrits en Humalis. */
  composants: DefinitionComposant[];
  /** Les « serveur "…" : » : données, routes et règles d'accès. */
  serveurs: Serveur[];
  /** Les « ia "locale" sur l'appareil … » déclarées en haut du fichier. */
  iasAppareil?: DeclarationIaAppareil[];
  /** Les « agent "coach" avec ia "locale" : » déclarés en haut du fichier : ils tournent sur l'appareil. */
  agentsAppareil?: AgentAppareil[];
  /** Les fonctions du haut du fichier telles qu'écrites, avant le dépliage : l'analyse des outils des agents les lit. */
  definitionsOutils?: DefinitionFonction[];
  /** Les « source "…" : » : des API existantes (adresse, jeton, forme des réponses). */
  sources: Source[];
  /** Les « experience "…" : » : des variantes tirées de façon stable pour chaque personne (src/parser/experiences.ts). */
  experiences?: Experience[];
  /** Les « utiliser fichier "./panier.humalis" » : les autres fichiers du projet. */
  fichiersHumalis: { chemin: string; ligne: number }[];
  /** Les « fonction prix_ttc avec montant : » écrites en haut du fichier. */
  fonctions: DefinitionFonction[];
  /** « programme : » : ce que fait le programme en ligne de commande (cible « programme »), une fois, du début à la fin. */
  programme?: { corps: Instruction[]; ligne: number };
  /** « micrologiciel pour "esp32-s3" : » avec ses branchements, ses tâches et ses interruptions (src/parser/embarque.ts). */
  micrologiciel?: Micrologiciel;
  /** « pilote bme280 sur i2c a l'adresse 0x76 : » : les pilotes de composants (dans un paquet, ou dans le fichier). */
  pilotes?: Pilote[];
  /** « robot "base" : » : les robots décrits pour la simulation (src/parser/robots.ts). */
  robots?: Robot[];
  /** « monde "salle" : » : les mondes simulés. */
  mondes?: Monde[];
  /** « type point : » : les types déclarés en haut du fichier. */
  typesDeclares?: DeclarationType[];
  /** « role affichable : » puis des signatures : ce qu'un type promet de savoir faire (« type compte qui respecte affichable »). */
  roles?: DeclarationRole[];
  /** Les méthodes des types, une fois dépliées en fonctions (src/parser/methodes.ts) : type, puis méthode. */
  methodes?: Map<string, Map<string, InfoMethode>>;
  /** « paquet "dates-fr" version "1.0.0" » : ce fichier est le point d'entrée d'un paquet Humalis. */
  paquet?: { nom: string; version: string; ligne: number };
  /** « utiliser paquet "dates-fr" » : les paquets Humalis dont ce fichier se sert. */
  /** `version` : « utiliser paquet "dates-fr" version "1.2" » (1.2.x convient). */
  paquetsHumalis?: { nom: string; ligne: number; version?: string }[];
  /** Les noms des fonctions d'actions (sans « rendre ») : leurs appels sont déjà dépliés. */
  fonctionsActions?: string[];
  /** Ces fonctions telles qu'elles sont écrites : leurs appels sont dépliés, l'éditeur lit encore leur corps. */
  definitionsActions?: DefinitionFonction[];
  /** Celles du haut du fichier, que les autres fichiers du projet peuvent appeler, et combien de fois chacune est déjà dépliée ici. */
  actionsEnHaut?: { noms: string[]; utilises: Map<string, number> };
  /** Les « test "…" de page "…" : » des fichiers *.test.humalis. */
  tests: CasTest[];
  /** Le bloc « theme : » : couleurs, polices, mode. */
  theme?: Theme;
  /** Le bloc « site : » : la déclaration « je publie » (nom, description, image, logo, adresse). */
  site?: Site;
  /** Le bloc « langues : » : la première langue est celle des textes écrits (partie 1 du plan qualité). */
  langues?: Langues;
  /** Les blocs « traductions anglais : » : les versions rangées en un seul endroit. */
  traductions?: Traductions[];
  /** « entete : » et « pied : » : communs à toutes les pages. */
  entete?: Disposition;
  pied?: Disposition;
  /** « ouverture pendant 1,8 secondes : » : jouée une fois au lancement, par-dessus la première page. */
  ouverture?: Disposition;
}

/**
 * « test "la page d'accueil salue" de page "accueil" : » : des gestes et des
 * vérifications sur une page, lancés par « humalis tester ».
 */
export interface CasTest {
  type: 'Test';
  nom: string;
  /** La page visitée ; absente pour un essai de fonctions (« test "double" : »), lancé par Node. */
  page?: string;
  /** « test "…" dans le monde "salle" avec base_mobile et cerveau : » : un essai en simulation, les nœuds lancés. */
  monde?: { nom: string; avec: string[] };
  etapes: EtapeTest[];
  ligne: number;
}

export type EtapeTest =
  /** Un essai de fonctions : « verifier que double(2) vaut 4 ». */
  | { type: 'VerifierValeur'; valeur: Expression; attendu: Expression; ligne: number }
  /** « verifier que retirer(10, 30) refuse "Solde insuffisant" » : une erreur dont le message contient ce texte. */
  | { type: 'VerifierRefus'; valeur: Expression; message: string; ligne: number }
  | { type: 'Cliquer'; cible: string; ligne: number }
  | { type: 'RemplirChamp'; cible: string; valeur: string; ligne: number }
  | { type: 'AllerVers'; cible: string; ligne: number }
  | { type: 'VerifierTexteVisible'; cible: string; ligne: number }
  | { type: 'VerifierTexteAbsent'; cible: string; ligne: number }
  | { type: 'VerifierPage'; cible: string; ligne: number }
  | { type: 'VerifierChamp'; cible: string; valeur: string; ligne: number }
  /** « avec une ia simulee qui repond "…" » : l'IA répond ce texte pendant l'essai, sans service ni réseau. */
  | { type: 'IaSimulee'; geste: GesteIaSimulee; ligne: number }
  /** Dans un essai en simulation : « simuler pendant 10 secondes » (en microsecondes). */
  | { type: 'Simuler'; duree: number; ligne: number }
  /**
   * « verifier que la position de "base" en x est inferieure a 2,8 metres », « … la vitesse de "base" … »,
   * « … le cap de "base" … » (en unités du système international : mètres, mètres par seconde, radians),
   * « verifier que l'etat de base_mobile est egal a "normal" ».
   */
  | { type: 'VerifierMonde'; grandeur: 'position' | 'vitesse' | 'cap' | 'etat'; objet: string; axe?: 'x' | 'y' | 'z'; comparaison: 'inferieur' | 'superieur' | 'egal'; attendu: number | string; ligne: number }
  /** « verifier qu'aucun contact n'a eu lieu entre "base" et "mur" ». */
  | { type: 'AucunContact'; a: string; b: string; ligne: number };

/** Ce que fait l'IA simulée : elle répond, ou elle demande un outil sur une fiche. */
export type GesteIaSimulee =
  | { genre: 'repond'; texte: string }
  /**
   * Sans « sur <donnee> » (« qui demande "seances_de_la_semaine" ») : une fonction-outil d'un agent de l'appareil,
   * avec ses arguments éventuels (« avec sport "vélo" et minutes 30 »).
   */
  | { genre: 'demande'; outil: string; donnee?: string; cible?: string; arguments?: Record<string, string | number | boolean> };

/** « fonction remise avec prix et taux : … rendre … » : un calcul réutilisable. */
export interface DefinitionFonction {
  type: 'Fonction';
  nom: string;
  /** « interne fonction … » : dans un paquet, visible seulement dans ce paquet. */
  interne?: true;
  /** `type` : « avec a (point) » : le type que la valeur reçue doit avoir (facultatif). */
  parametres: { nom: string; type?: TypeAnnote; ligne: number }[];
  /** « … rend nombre : » : le type de la valeur rendue (facultatif). */
  retour?: TypeAnnote;
  corps: Instruction[];
  /** Les nuanceurs d'une fonction, par plateforme. */
  calculNatif?: import('./calcul-natif.js').CalculNatif;
  /**
   * « utiliser bibliotheque "m" : fonction … depuis "cbrt" » : une fonction C, sans corps (pour C et carte).
   * Avec `web` : « utiliser bibliotheque "compilateur" depuis web "/navigateur.js" : » : une fonction d'une bibliothèque
   * JavaScript, chargée par la page au premier appel (web, site statique, bureau) ; `web` est son adresse.
   */
  externe?: { symbole: string } & (
    | { bibliotheque: string; fichier?: never; web?: never }
    | { bibliotheque?: never; fichier: SourceC; web?: never }
    | { bibliotheque: string; web: string; fichier?: never }
  );
  ligne: number;
}

/** Le C d'un bloc « utiliser code c », lu à côté du fichier Humalis qui le déclare. */
export interface SourceC {
  chemin: string;
  ligne: number;
  sortie?: string;
  contenu?: string;
  entete?: string;
}

/**
 * Un type écrit dans le programme : « texte », « nombre », « booleen », « date », « dictionnaire », « fonction »,
 * « liste de nombres », ou le nom d'un type déclaré (« point »).
 */
export type TypeAnnote = (
  /** `entier` : « nombre entier » (une position, un compteur). */
  /** `bornes` : « nombre entre -90 et 90 », un contrat sur la valeur (bornes comprises). */
  /** `unite` : « (degres celsius) », « rend metres par seconde » : un nombre de cette unité (l'embarqué). */
  | { genre: 'texte' | 'nombre' | 'decimal' | 'octets' | 'elementXml' | 'image' | 'formule' | 'booleen' | 'date' | 'dictionnaire' | 'fonction'; ligne: number; entier?: true; bornes?: { min: number; max: number }; unite?: string }
  | { genre: 'liste' | 'ensemble'; de: TypeAnnote; ligne: number }
  | { genre: 'tuple'; elements: TypeAnnote[]; ligne: number }
  /** « suite de nombres » : des valeurs produites une à une, à la demande (« produire »). */
  | { genre: 'suite'; de: TypeAnnote; ligne: number }
  /** « tableau de vente » : un tableau de données dont chaque ligne a la forme du type (src/parser/tableaux.ts). */
  | { genre: 'tableau'; de: TypeAnnote; ligne: number }
  /** `arguments` : « boite de nombres », « paire de nombres et textes » : les sortes d'un type générique. */
  | { genre: 'nomme'; nom: string; arguments?: TypeAnnote[]; ligne: number }
  /** Une sorte libre : « (liste de quelque chose) rend la meme chose », « autre chose » pour une deuxième. */
  | { genre: 'sorte'; nom: 'quelque chose' | 'autre chose'; ligne: number }
) & {
  /** « (client ou rien) », « rend texte ou rien » : la valeur peut être rien ; il faut la vérifier avant de la lire. */
  ouRien?: true;
};

/** « type point : » puis « x : nombre », « y : nombre » : une forme de fiche, créée par « point avec x 3 et y 4 ». */
export interface DeclarationType {
  type: 'DeclarationType';
  nom: string;
  /** « interne type … » : dans un paquet, visible seulement dans ce paquet. */
  interne?: true;
  champs: { nom: string; type: TypeAnnote; ligne: number }[];
  /**
   * Un type à plusieurs formes : « cercle avec rayon : nombre », une ligne par forme (`champs` est alors vide). Une
   * valeur est d'une seule forme ; « selon f : cas cercle : … » la traite cas par cas.
   */
  formes?: { nom: string; champs: { nom: string; type: TypeAnnote; ligne: number }[]; ligne: number }[];
  /** « type boite de quelque chose : », « type paire de quelque chose et autre chose : » : un type générique. */
  sortes?: ('quelque chose' | 'autre chose')[];
  /** Les « fonction … » écrites dans le bloc, après les champs (ou les formes) : les méthodes du type. */
  methodes?: DefinitionFonction[];
  /** « type compte qui respecte affichable et comparable : » : les rôles que le type promet. */
  respecte?: { nom: string; ligne: number }[];
  /** Le type caché d'un rôle : une forme par type qui le respecte, qui contient la fiche entière (src/parser/methodes.ts). */
  role?: true;
  ligne: number;
}

/** « role affichable : » puis, décalées, des signatures sans corps (« fonction description rend texte »). */
export interface DeclarationRole {
  type: 'DeclarationRole';
  nom: string;
  /** « interne role … » : dans un paquet, visible seulement dans ce paquet. */
  interne?: true;
  fonctions: { nom: string; parametres: DefinitionFonction['parametres']; retour?: TypeAnnote; ligne: number }[];
  ligne: number;
}

/** Une méthode dépliée : la fonction qui la porte, et ce que son appel doit faire de la valeur rendue. */
export interface InfoMethode {
  type: string;
  nom: string;
  /** Le nom de la fonction produite : « compte__deposer ». */
  fonction: string;
  /** Elle change un champ : elle rend la fiche changée, et l'appel la range dans sa case. */
  change: boolean;
  /** Elle rend une valeur (avec « change » : la fonction rend « fiche avec fiche … et valeur … »). */
  rendValeur: boolean;
  definition: DefinitionFonction;
}

/** « mien.deposer(5) » : l'appel d'une méthode sur une valeur. */
export interface AppelMethode {
  type: 'AppelMethode';
  objet: Expression;
  methode: string;
  arguments: Expression[];
  ligne: number;
}

/** « produire n » : dans une fonction qui « rend suite de … », la valeur suivante de la suite ; la fonction attend la demande d'après. */
export interface Production {
  type: 'Produire';
  valeur: Expression;
  ligne: number;
}

/** « option sortie (texte) = "resultat.txt" : "le fichier écrit" » : au début d'un programme, une option de la ligne de commande. */
export interface OptionProgramme {
  type: 'OptionProgramme';
  nom: string;
  typeAnnote: TypeAnnote;
  defaut?: string | number | boolean;
  aide: string;
  ligne: number;
}

/** « mien.deposer(5) » seul sur une ligne. */
export interface ExecutionMethode {
  type: 'ExecutionMethode';
  appel: AppelMethode;
  ligne: number;
}

/** « ce compte », « cette forme » : dans une méthode, la fiche entière. */
export interface CetteFiche {
  type: 'CetteFiche';
  nomType: string;
  ligne: number;
}

/** Une valeur d'un type rangée dans une case de rôle : la forme « compte » du rôle, qui contient la fiche (posé par l'analyse). */
export interface EmballageRole {
  type: 'EmballageRole';
  role: string;
  nomType: string;
  valeur: Expression;
  ligne: number;
}

/** « (n donne n * 2) », « (a et b donne a + b) » : une fonction sans nom, qui rend la valeur écrite après « donne ». */
export interface FonctionAnonyme {
  type: 'FonctionAnonyme';
  parametres: { nom: string; ligne: number }[];
  corps: Expression;
  ligne: number;
}

/**
 * Une liste parcourue avec une fonction : « transformer l avec f » (la valeur que f rend pour chaque élément),
 * « filtrer l avec f » (les éléments pour lesquels f rend vrai), « trier l avec f » (selon la valeur que f rend,
 * « decroissant » possible), « cumuler l avec f depuis v » (f reçoit le cumul et l'élément, et rend le nouveau cumul).
 */
export interface ListeAvecFonction {
  type: 'ListeAvecFonction';
  operation: 'transformer' | 'filtrer' | 'trier' | 'cumuler';
  liste: Expression;
  fonction: Expression;
  /** « cumuler … depuis 0 » : la valeur de départ du cumul. */
  depart?: Expression;
  /** « trier … avec f decroissant ». */
  decroissant?: boolean;
  /** « transformer … avec f en parallele » ou « filtrer … avec f en parallele » : réparti sur plusieurs cœurs. */
  parallele?: true;
  ligne: number;
}

/** « attendre 2 secondes » : dans un événement ou un programme, la suite attend. */
export interface Attente {
  type: 'Attente';
  duree: Expression;
  /** En millisecondes, la durée d'une unité (« secondes » : 1000). */
  unite: number;
  ligne: number;
}

/**
 * Les tâches et les canaux, dans un programme. « lancer tache f(x) dans t » : f travaille à côté, la suite
 * continue ; « avec relance 3 fois » la relance si elle échoue.
 */
export interface LancementTache {
  type: 'LancementTache';
  /** L'appel de la fonction lancée : « f(x) ». */
  appel: Extract<Expression, { type: 'Appel' }>;
  /** « dans t » : la variable qui garde la tâche (pour « attendre t » ou « arreter t »). */
  variable?: string;
  /** « avec relance 3 fois » : combien de fois elle est relancée après une erreur. */
  relances: number;
  ligne: number;
}

/** « attendre t » : la suite attend que la tâche finisse ; son erreur remonte ici. « arreter t » l'arrête. */
export interface FinDeTache {
  type: 'FinDeTache';
  operation: 'attendre' | 'arreter';
  tache: Expression;
  ligne: number;
}

/** « envoyer v dans m », « recevoir v depuis m », « fermer m » : un canal passe des valeurs d'une tâche à l'autre. */
export interface OperationCanal {
  type: 'OperationCanal';
  operation: 'envoyer' | 'recevoir' | 'fermer';
  canal: Expression;
  /** « envoyer v dans m » : la valeur envoyée. */
  valeur?: Expression;
  /** « recevoir v depuis m » : la variable qui reçoit (déclarée si elle ne l'est pas). */
  variable?: string;
  ligne: number;
}

/** « en meme temps : » puis des lignes, lancées ensemble ; la suite attend qu'elles soient toutes finies. */
export interface EnMemeTemps {
  type: 'EnMemeTemps';
  corps: Instruction[];
  ligne: number;
}

/**
 * Dans un programme : « creer le dossier "x" », « supprimer le fichier "x" », « lancer la commande "git" avec
 * ["status"] dans resultat » (les arguments en liste, jamais de shell).
 */
export interface ActionSysteme {
  type: 'ActionSysteme';
  operation: 'creerDossier' | 'supprimerFichier' | 'commande';
  chemin: Expression;
  arguments?: Expression;
  variable?: string;
  ligne: number;
}

/**
 * Le réseau dans un programme :
 * - « ecouter en tcp sur le port 7000 avec client : » (et « en udp … avec message : ») : le bloc sert chaque client
 *   (chaque message en UDP) ;
 * - « se connecter en tcp a "localhost" port 7000 dans connexion », « se connecter en websocket a "ws://…" dans c » ;
 * - « envoyer "bonjour" a connexion », « recevoir de connexion dans reponse », « fermer connexion » ;
 * - « envoyer "bonjour" en udp a "localhost" port 7001 [dans reponse] », « repondre "bien reçu" a message » ;
 * - « arreter d'ecouter le port 7000 ».
 */
export interface ActionReseau {
  type: 'ActionReseau';
  operation: 'ecouter' | 'connecter' | 'envoyer' | 'recevoir' | 'fermer' | 'arreter' | 'envoyerUdp' | 'repondre';
  protocole?: 'tcp' | 'udp' | 'websocket';
  port?: Expression;
  /** L'hôte (tcp, udp) ou l'adresse complète ws:// ou wss:// (websocket). */
  adresse?: Expression;
  /** Le texte envoyé. */
  valeur?: Expression;
  /** La connexion, le client ou le message visé (envoyer, recevoir, fermer, repondre), ou le nom donné à chaque client (ecouter). */
  nom?: string;
  /** « dans x » : la connexion ouverte, ou le texte reçu. */
  variable?: string;
  corps?: Instruction[];
  ligne: number;
}

/** Dans un programme : « fichiers du dossier "x" », « le fichier "x" existe », « environnement "PORT" ». */
export interface OperationSysteme {
  type: 'OperationSysteme';
  /** `lignes` : « lignes du fichier "x" », une suite de textes lue à la demande. */
  operation: 'fichiers' | 'existe' | 'environnement' | 'lignes';
  argument: Expression;
  ligne: number;
}

/** « refuser "Solde insuffisant" » dans une fonction, une page ou un programme : une erreur, rattrapée par « essayer ». */
export interface Refus {
  type: 'Refus';
  message: Expression;
  ligne: number;
}

/** « essayer : … si erreur : … » : la première erreur arrête le bloc, et « si erreur » la reçoit dans « raison ». */
export interface Essayer {
  type: 'Essayer';
  corps: Instruction[];
  siErreur: Instruction[];
  ligne: number;
}

/** « vider_panier() » seul sur une ligne : l'appel d'une fonction d'actions (déplié avant l'analyse). */
export interface Execution {
  type: 'Execution';
  nom: string;
  arguments: Expression[];
  ligne: number;
}

/** « rendre prix * 2 » : la valeur d'une fonction ; arrête la fonction. */
export interface Rendre {
  type: 'Rendre';
  valeur: Expression;
  ligne: number;
}

/** « remise(prix, 10) » : l'appel d'une fonction. */
export interface Appel {
  type: 'Appel';
  nom: string;
  arguments: Expression[];
  ligne: number;
}

/** Le bloc « theme : » (couleurs et polices du projet). */
export interface Theme {
  type: 'Theme';
  couleurs: { nom: string; clair: string; sombre?: string; ligne: number }[];
  /** « couleur fond clair "…" sombre "…" » : le fond de toutes les pages. */
  fond?: { clair: string; sombre: string; ligne: number };
  /** « couleur texte clair "…" sombre "…" » : l'encre de toutes les pages. */
  texte?: { clair: string; sombre: string; ligne: number };
  /** Sans `role` : une police en plus, que le CSS nomme. `graisse` : celle de ce fichier (400 sans rien). */
  polices: { role?: string; nom: string; graisse?: number; fichier?: string; ligne: number }[];
  mode?: { valeur: string; ligne: number };
  largeur?: { valeur: string; ligne: number };
  ligne: number;
}

/** « entete : » ou « pied : » : un bloc commun à toutes les pages ; « ouverture pendant … : », joué au lancement. */
export interface Disposition {
  type: 'Disposition';
  genre: 'entete' | 'pied' | 'barre' | 'ouverture';
  /** « ouverture pendant 1,8 secondes » : la durée, en millisecondes. */
  duree?: number;
  styles: Style[];
  classes: string[];
  corps: Instruction[];
  ligne: number;
}

export interface Serveur {
  type: 'Serveur';
  /** « salon "circuit" jusqu'a 8 joueurs … » (salons.ts) ; et les blocs rattachés par leur nom. */
  salons?: import('./salons.js').SalonServeur[];
  blocsSalons?: import('./salons.js').BlocSalon[];
  /** « websocket "partie" pour joueur : » et ses événements (un client arrive, un message arrive, un client part). */
  websockets?: WebsocketServeur[];
  /** « discussion "support" entre client et agent ». */
  discussions?: { nom: string; entre: string[]; par?: string; ligne: number }[];
  /** « salle "conseil" pour membre animee par direction ». */
  salles?: { nom: string; pour: string[]; par?: string; animateurs?: string[]; ligne: number }[];
  /** « documentation de l'api [pour admin] » : sert GET /openapi.json et la page /documentation. */
  documentationApi?: { pour: 'tous' | 'admin'; ligne: number };
  /** « journal a partir de avertissement », « journal en json » : le seuil et le format du journal du serveur. */
  journal?: { seuil?: NiveauJournal; json?: true; ligne: number };
  /** Capture des erreurs du processus et d'Express. */
  captureErreurs?: { corps: InstructionServeur[]; /** « jeton secret depuis l'environnement "ERREURS_CLE" » : la clé ajoutée à chaque requête. */ jeton?: JetonSource; ligne: number };
  /** « comptes du serveur "comptes" » : ce service reconnaît les comptes d'un autre service du projet, sans en garder. */
  comptesDu?: { serveur: string; ligne: number };
  /** « quand le serveur "commandes" signale "commande-validee" avec c : » : un message d'un autre service. */
  receveurs?: ReceveurMessage[];
  /** « donnees de depart pour produit : » : les fiches écrites au premier démarrage, si la table est vide. */
  departs?: { donnee: string; fiches: { champs: { champ: string; valeur: string | number | boolean; ligne: number }[]; ligne: number }[]; ligne: number }[];
  /** « avant chaque requete : » ou « avant chaque requete vers "commandes" : » : passe après la sécurité d'Astratra. */
  avantRequetes?: { route?: string; corps: InstructionServeur[]; ligne: number }[];
  /** « quand on recoit POST "/v1/envoi" avec … : » : une adresse libre sur le serveur. */
  requetesLibres?: RequeteLibre[];
  /** « journal scelle action par boutique : ». */
  journauxScelles?: JournalScelle[];
  nom: string;
  donnees: Donnee[];
  routes: Route[];
  /** « connexion google » : un compte déjà connu du serveur peut se connecter avec Google (ligne). */
  connexionGoogle?: number;
  /** « connexion apple ». */
  connexionApple?: number;
  /** « connexion par cle d'acces » : la connexion sans mot de passe (Face ID, Touch ID, Windows Hello). */
  connexionCleAcces?: number;
  /** « double authentification » : un code à six chiffres après le mot de passe, pour les comptes qui l'ont activée. */
  doubleAuthentification?: number;
  /** « double authentification par application et email et sms » : ce que la personne peut choisir ; sans liste, l'application de codes. */
  moyensDouble?: MoyenDouble[];
  /** « appareils de confiance pendant 30 jours ». */
  appareilsConfiance?: { jours: number; ligne: number };
  /** « code avant de changer le mot de passe » : un code par e-mail, puis un message qui prévient. */
  codeMotDePasse?: number;
  /** « roles directeur, enseignant et parent ». */
  roles?: string[];
  /** « roles gerant et vendeur dans chaque boutique selon membre » : le rôle vaut dans une boutique, et la donnée « membre » dit qui y est. */
  rolesDans?: { groupe: string; selon: string; ligne: number };
  /** « refus dans "message" » : remplace la clé « erreur » de tous les refus du serveur. */
  refusDans?: { cle: string; ligne: number };
  /** « texte du refus introuvable "Introuvable." en anglais "Not found." » : textes propres aux refus. */
  textesRefus?: Partial<Record<'introuvable' | 'interdit' | 'donnees' | 'session' | 'csrf', { fr: string; en?: string; ligne: number }>>;
  /** « compte : » puis ses champs. */
  champsCompte?: { nom: string; type: TypeChamp; ligne: number }[];
  /** « paiements » : le service se branche dans le .env. `ancien` : la forme d'avant (« paiements par stripe »), encore acceptée. */
  paiements?: { ligne: number; ancien?: string };
  /** « ia » et « connecte peut demander a ia » : le service se choisit dans le .env. */
  ia?: { ligne: number; ancien?: string };
  /** « ia "rapide" » : une IA nommée, réglée par HUMALIS_IA_RAPIDE_… dans le .env. */
  iasNommees?: { nom: string; ligne: number }[];
  droitIa?: DroitIa;
  /** « agent "conseiller" avec ia "rapide" : » : un agent sur le serveur. */
  agents?: AgentServeur[];
  /** « document "facture" de commande : ». */
  documents?: DocumentServeur[];
  /** « tous les jours a 7 h : » : le travail que le serveur fait seul. */
  taches?: TachePlanifiee[];
  /** « table statuts : "FINISHED" donne "termine" » : une correspondance, lue par « statuts de m.status ». */
  tables?: TableServeur[];
  /** « emails » : le serveur d'envoi (SMTP) se choisit dans le .env. */
  emails?: { ligne: number; ancien?: string };
  /** « invitations vers "bienvenue" » : un admin invite une adresse ; le lien ouvre cette page. */
  invitations?: { page: string; ligne: number };
  /** « mot de passe oublie vers "bienvenue" » : le lien reçu par e-mail ouvre cette page. */
  motDePasseOublie?: { page: string; ligne: number };
  /** « inscription libre comme client vers "confirmation" » : chacun crée son compte ; le lien de confirmation ouvre cette page. */
  inscriptionLibre?: { role: string; page: string; ligne: number };
  /** « fidelite par telephone de commande : » : une carte à tampons calculée sur les fiches. */
  fidelite?: Fidelite;
  /** Les lignes « directeur peut … » lues avant que des rôles soient connus : une erreur si aucun fichier n'en déclare. */
  rolesAttendus?: { ligne: number }[];
  ligne: number;
}

/** « journal scelle action par boutique dans la table "audit" a l'adresse "/boutiques/:boutique/journal" : ». */
export interface JournalScelle {
  nom: string;
  /** Un journal par groupe (« roles … dans chaque boutique »). */
  par?: string;
  /** Une table qui existe déjà. */
  table?: { nom: string; ligne: number };
  colonne?: { groupe: string; nom: string; ligne: number };
  chemin?: string;
  /** « "boutique.creation" donne "Boutique {nom} créée" en anglais "…" ». */
  textes: { type: string; fr: string; en?: string; ligne: number }[];
  /** « seul gerant peut lire action ». */
  lecture?: Regle;
  ligne: number;
}

/**
 * « fidelite par telephone de commande : », avec ses deux lignes
 * « 1 tampon par commande livree » et « apres 5 tampons, recompense "…" ».
 */
export interface Fidelite {
  type: 'Fidelite';
  /** Le champ qui désigne le client (« telephone »). */
  champ: string;
  donnee: string;
  /** « 1 tampon par commande livree » : combien, par fiche de quelle donnée, à quelle valeur du champ « statut ». */
  gain?: { tampons: number; donnee: string; statut: string; ligne: number };
  /** « apres 5 tampons, recompense "…" ». */
  objectif?: { tampons: number; recompense: string; ligne: number };
  ligne: number;
}

/** Où un jeton voyage : « dans l'entete "X-Cle" », « dans le parametre "key" ». Par défaut : Authorization: Bearer. */
export type PlaceJeton = { genre: 'autorisation' } | { genre: 'entete'; nom: string } | { genre: 'parametre'; nom: string };

/** « jeton public "…" » ou « jeton secret depuis l'environnement "NOM" ». */
export interface JetonSource {
  /** Public : la valeur est écrite dans le fichier. Secret : seulement le nom de la variable d'environnement. */
  genre: 'public' | 'secret';
  valeur: string;
  place: PlaceJeton;
  ligne: number;
}

/** « lire une liste de produit dans "products" » : un verbe d'une route de source. */
export interface RegleSource {
  type: 'RegleSource';
  /** Qui peut appeler la route par la passerelle (seulement pour une source à jeton secret). */
  qui?: Qui;
  action: ActionDonnee;
  /** « lire une liste de … » : une liste ; « lire un … » : un seul élément. */
  liste: boolean;
  donnee: string;
  /** « supprimer tout » : la route vide la liste ; `donnee` est alors vide. */
  tout?: true;
  /** « modifier produit par remplacement » : la route remplace tout (PUT) au lieu de changer des champs (PATCH). */
  remplacement?: boolean;
  /** Le chemin de la valeur utile dans la réponse (« products »). */
  dans?: string;
  /** « et rend un son », « et rend une image » ou « et rend un fichier » : réponse binaire gardée en mémoire. */
  rend?: 'son' | 'image' | 'fichier';
  /** « et rend une suite de evenement » : la réponse arrive peu à peu, une fiche de cette donnée après l'autre. */
  suite?: string;
  ligne: number;
}

export interface RouteSource {
  type: 'RouteSource';
  adresse: string;
  regles: RegleSource[];
  /** « parler en direct » : la route ouvre une conversation vocale. */
  direct?: true;
  ligne: number;
}

/** « source "boutique" : » — une API qui existe déjà. */
export interface Source {
  type: 'Source';
  nom: string;
  adresse?: string;
  /** « adresse API » : le nom d'une constante, lue avant l'analyse (src/analyse/sources.ts). */
  adresseConstante?: string;
  /** « session astratra » : cette API donne la session (cookie et CSRF des packs). */
  session: boolean;
  enveloppe?: string;
  erreurDans?: string;
  entetes: { nom: string; valeur: string; ligne: number }[];
  jeton?: JetonSource;
  /** « cache 5 minutes » : la page garde les réponses, en secondes. */
  cache?: number;
  /** « en cache pendant 30 minutes » : la passerelle du serveur garde les réponses, pour tout le monde, en secondes. */
  cacheServeur?: number;
  essais?: number;
  delai?: number;
  donnees: Donnee[];
  routes: RouteSource[];
  ligne: number;
}

export type TypeChamp =
  /** « photo : image » : un texte pour la page (l'image reçue, réduite), vérifié comme une image par le serveur. */
  | { genre: 'texte'; image?: true; /** « boutique : boutique », dans une donnée rangée dans une table existante : l'identifiant d'une fiche de cette donnée (ou de ce groupe). */ reference?: string }
  | { genre: 'decimal' }
  | { genre: 'octets' }
  | { genre: 'nombre' }
  | { genre: 'booleen' }
  /** `instant` : le champ d'une source ; l'API y met un jour ou un instant, dans le fuseau de son choix. */
  | { genre: 'date'; instant?: true }
  /** « contexte : dictionnaire », dans une source : des clés choisies par l'API, gardées telles quelles. */
  | { genre: 'dictionnaire' }
  | { genre: 'liste'; de: TypeChamp }
  | { genre: 'fiche'; champs: { nom: string; type: TypeChamp }[]; tuple: true }
  /** Une autre donnée de la même source (« variants : liste de variante ») : un objet imbriqué. */
  | { genre: 'donnee'; nom: string }
  /**
   * « fichier : fichier accepte ".cbz", ".pdf" avec maximum 500 Mo » : un fichier reçu et rangé par le serveur.
   * `accepte` : les familles écrites (images, pdf…) ; `extensions` : celles écrites avec leur point ; `octets` : le
   * maximum (obligatoire, vérifié par l'analyse).
   */
  | { genre: 'fichier'; accepte: string[]; extensions: string[]; octets?: number };

/** « donnee produit : », avec un champ typé par ligne. */
/** Une valeur écrite dans le serveur : un texte, un nombre, vrai ou faux, ou la date du jour. */
export type ValeurFixe = { genre: 'valeur'; valeur: string | number | boolean } | { genre: 'aujourdhui' } | { genre: 'maintenant' };

/** Ce que le serveur décide d'un champ : « au depart "…" », « du site », « calcule … », « au plus … ». */
export type RegleChamp =
  | { genre: 'depart'; valeur: ValeurFixe; paiement?: true }
  /** « par defaut "aucune" » : la valeur quand le client ne l'envoie pas ; il peut l'envoyer. */
  | { genre: 'defaut'; valeur: ValeurFixe }
  | { genre: 'site' }
  | { genre: 'nombreDe'; liste: string }
  | { genre: 'somme'; prix: string; donnee: string; liste: string; plus?: string }
  | { genre: 'auPlus'; prix: string; donnee: string; par: string }
  /** Ajouté par « donnee commande par boutique : » : le serveur seul le remplit. */
  | { genre: 'groupe' }
  /** Ajouté par « seul son auteur peut … » : le compte qui a créé la fiche, rempli par le serveur seul. */
  | { genre: 'auteur' };

/** Les limites écrites après le type d'un champ : « nombre entre 0 et 100 », « texte de 2 a 80 caracteres », « au format email », « parmi … », « de 5 elements au plus ». */
export interface BornesChamp {
  min?: number;
  max?: number;
  entier?: boolean;
  longueurMin?: number;
  longueurMax?: number;
  format?: 'email' | 'telephone' | 'adresse_web';
  parmi?: string[];
  elementsMax?: number;
}

export interface Donnee {
  type: 'Donnee';
  /** Une réponse du temps réel : elle donne son type aux pages, sans table sur le serveur. */
  reponseSeule?: boolean;
  /** Écrite par Humalis pour une discussion ou une salle : la même dans chaque fichier d'un serveur. */
  interne?: string;
  nom: string;
  /** « par boutique » : chaque groupe ne voit que ses fiches ; « par compte » : chaque compte ne voit que les siennes. */
  par?: string;
  /** Le nom sous lequel l'analyse la connaît (« boutique_produit » si une autre donnée porte déjà « produit »). */
  cle?: string;
  /** `avant` : « telephone : texte (avant "tel") » : l'ancien nom du champ ; les fiches déjà écrites gardent leur valeur. */
  /** `sens` : « contenu : texte cherchable par le sens » : ses plongements sont rangés par la base. */
  champs: { nom: string; type: TypeChamp; regle?: RegleChamp; nonVide?: boolean; propre?: true; unique?: true; enSecret?: true; bornes?: BornesChamp; avant?: string; sens?: true; /** « horodatage : texte depuis "le" », dans une source : le nom du champ dans l'API. */ depuis?: string; /** « nom : texte dans la colonne "name" ». */ colonne?: string; ligne: number }[];
  /**
   * « donnee commande dans la table "orders" : » : la table existe déjà, Humalis ne la crée ni ne la change jamais.
   * `identifiant` : « identifiant dans la colonne "order_id" » (sinon « id ») ; `identifiants` : clé composée.
   */
  table?: { nom: string; identifiant?: string; identifiants?: string[]; ligneIdentifiant?: number; ligne: number };
  /** « index sur statut et cree_le » : index simple ou composé sur la donnée. */
  index?: { champs: string[]; ligne: number }[];
  /** Vrai pour « comptes », les comptes de la connexion : aucune table à créer, le serveur les lit dans ses packs. */
  comptes?: boolean;
  /** « a la suppression du compte : effacer » : ce que deviennent les fiches d'une personne qui supprime son compte. */
  suppressionCompte?: { choix: ChoixSuppressionCompte; ligne: number };
  ligne: number;
}

/** Ce que devient une fiche quand la personne qui l'a écrite supprime son compte. */
export type ChoixSuppressionCompte = 'effacer' | 'anonymiser' | 'garder';

/** « role:directeur,parent » : les rôles déclarés dans le serveur ; un admin passe toujours. */
export type Qui = 'tout_le_monde' | 'connecte' | 'admin' | `role:${string}`;
export type ActionDonnee = 'lire' | 'creer' | 'modifier' | 'supprimer';

export type MethodeHttp = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** « quand on recoit POST "/v1/envoi" avec titre : texte : » : une adresse libre. */
export interface RequeteLibre {
  type: 'RequeteLibre';
  methode: MethodeHttp;
  chemin: string;
  parametres?: { nom: string; type: TypeChamp; ligne: number }[];
  qui?: Qui;
  ligneDroit?: number;
  corps: InstructionServeur[];
  ligne: number;
}

/** « route "produits" : », avec une règle d'accès par ligne. */
export interface Route {
  type: 'Route';
  /** « personne ne peut supprimer boutique » : fermé, même quand « modifier » l'ouvrirait. */
  fermees?: { action: ActionDonnee; donnee: string; ligne: number }[];
  /** Une route d'une discussion, d'une salle ou d'un appel : servie par src/cibles/serveur/temps-reel.ts. */
  interne?: string;
  adresse: string;
  /** « a l'adresse "/shops/:boutique/orders" » : remplace /api/<adresse>. */
  chemin?: string;
  /** « repondre dans "orders" » ou « repondre dans "orders" et "order" [avec le role] [et message "…" [en anglais "…"]] ». */
  enveloppe?: {
    liste: string;
    fiche?: string;
    avecRole?: true;
    message?: { fr: string; en?: string; ligne: number };
    messageCreation?: { fr: string; en?: string; ligne: number };
    messageModification?: { fr: string; en?: string; ligne: number };
    ligne: number;
  };
  /** « message a la creation "…" » / « message a la modification "…" » (rattaché à « enveloppe »). */
  messageCreation?: { fr: string; en?: string; ligne: number };
  messageModification?: { fr: string; en?: string; ligne: number };
  regles: Regle[];
  /** « quand message est cree : … » : les e-mails que la création d'une fiche fait partir. */
  apresCreation?: ApresCreation;
  /** « quand commande est modifiee : » : une modification reçue par cette route, vérifiée avant d'être gardée. */
  apresModification?: { donnee: string; corps: InstructionServeur[]; ligne: number };
  /** « seul gerant peut faire "rembourser" sur commande : ». */
  actions?: ActionServeur[];
  apresPaiement?: ApresPaiement;
  resumes?: ResumeServeur[];
  /** « le serveur "commandes" peut … » : les droits des autres services du projet. */
  droitsServices?: DroitService[];
  /** « en cache pendant 5 minutes » : le serveur garde les lectures de la route, en secondes ; une écriture les efface. */
  cache?: { secondes: number; ligne: number };
  /** « connecte peut parler a agent "conseiller" » : cette route ouvre un agent du serveur. */
  droitAgent?: DroitAgent;
  /** « agent externe connecte peut … » : cette route expose des outils MCP aux agents extérieurs. */
  droitsMcp?: DroitAgentExterne[];
  ligne: number;
}

/** « quand le serveur "commandes" signale "commande-validee" avec c : » puis les instructions, comme dans une action. */
export interface ReceveurMessage {
  serveur: string;
  message: string;
  variable: string;
  corps: InstructionServeur[];
  ligne: number;
}

/** « le serveur "commandes" peut lire produit », « le serveur "commandes" peut faire "reserver" sur produit » : ce qu'un autre service peut faire sans personne connectée. */
export interface DroitService {
  type: 'DroitService';
  serveur: string;
  actions: ActionDonnee[];
  /** « faire "reserver" » : une action de la route. */
  faire?: string;
  donnee: string;
  ligne: number;
}

/** « quand message est cree : envoyer email … ». */
export interface ApresCreation {
  donnee: string;
  envois: EnvoiEmail[];
  creations: CreationLiee[];
  notifications?: EnvoiNotification[];
  corps?: InstructionServeur[];
  ligne: number;
}

/** « creer suivi avec etape "…" et total commande.total dans commande.suivi ». */
export interface CreationLiee {
  donnee: string;
  valeurs: { champ: string; valeur: ValeurFixe | { genre: 'champ'; donnee: string; champ: string } }[];
  dans?: { donnee: string; champ: string };
  ligne: number;
}

/** « envoyer email aux admins avec sujet "…" et texte "…" ». */
export interface EnvoiEmail {
  destinataire: { genre: 'admins' } | { genre: 'adresse'; adresse: string } | { genre: 'champ'; donnee: string; champ: string };
  sujet: PartieChaine[];
  texte: PartieChaine[];
  ligne: number;
}

/** « seul admin peut modifier produit ». */
export interface Regle {
  type: 'Regle';
  qui: Qui;
  actions: ActionDonnee[];
  donnee: string;
  /** « tout le monde peut lire suivi par identifiant » : une fiche à la fois, jamais la liste. */
  parIdentifiant?: boolean;
  /** « connecte peut lire son compte », « connecte peut supprimer son compte » : sur son propre compte seulement. */
  soi?: boolean;
  /** « … si facture.compte est dans utilisateur.comptes_lies » : la règle ne vaut que pour ces fiches. */
  si?: ConditionRegle;
  /** « seul son auteur peut modifier note » : la règle vaut pour les fiches que la personne a créées. */
  auteur?: boolean;
  /** « tout le monde peut creer message avec verification humaine » : la création demande le jeton du contrôle anti-robots. */
  verificationHumaine?: boolean;
  ligne: number;
}

export type OperandeRegle = { genre: 'fiche'; donnee: string; champ: string } | { genre: 'utilisateur'; champ: string } | { genre: 'valeur'; valeur: string | number | boolean };
export interface ConditionRegle {
  gauche: OperandeRegle;
  dans: boolean;
  droite: OperandeRegle;
  ligne: number;
}

/** « payer total pour commande » : le montant est relu par le serveur, jamais envoyé par la page. */
export interface Paiement {
  type: 'Paiement';
  champ: string;
  objet: Expression;
  ligne: number;
}

/** « quand commande est payee : ». */
export interface ApresPaiement {
  donnee: string;
  corps: InstructionServeur[];
  ligne: number;
}

/** « connecte peut demander a ia » : obligatoire, car chaque question coûte. */
export interface DroitIa {
  type: 'DroitIa';
  qui: Qui;
  ligne: number;
}

/** « connecte peut parler a agent "conseiller" » : ouvre une route vers cet agent. */
export interface DroitAgent {
  type: 'DroitAgent';
  qui: Qui;
  agent: string;
  ligne: number;
}

/** « agent externe connecte peut lire produit » ou « … peut faire "rembourser" sur commande avec accord ». */
export type DroitAgentExterne =
  | { type: 'DroitAgentExterne'; qui: Qui; genre: 'lire'; donnee: string; ligne: number }
  | { type: 'DroitAgentExterne'; qui: Qui; genre: 'faire'; action: string; donnee: string; accord?: 'personne' | string; ligne: number };

/** Un outil autorisé dans le bloc d'un agent : lecture, action (avec accord éventuel), délégation ou serveur MCP. */
export type OutilAgent =
  | { genre: 'lire'; donnee: string; ligne: number }
  | { genre: 'faire'; action: string; donnee: string; accord?: 'personne' | string; ligne: number }
  | { genre: 'confier'; agent: string; ligne: number }
  /** « peut utiliser les outils de "meteo" [avec accord [de <role>]] » : chaque appel attend l'accord d'une personne. */
  | { genre: 'mcp'; source: string; accord?: 'personne' | string; ligne: number }
  /** « peut utiliser ajouter_seance » : une fonction du programme, outil d'un agent de l'appareil. */
  | { genre: 'fonction'; fonction: string; ligne: number };

/** « agent "conseiller" avec ia "rapide" : » dans un serveur. */
export interface AgentServeur {
  type: 'AgentServeur';
  nom: string;
  /** « avec ia "rapide" » ; absent : l'IA sans nom (« ia »). */
  ia?: string;
  consignes?: { texte: string; ligne: number };
  outils: OutilAgent[];
  maxEtapes?: { valeur: number; ligne: number };
  maxEuros?: { valeur: number; ligne: number };
  memoire?: { ligne: number };
  ligne: number;
}

/** « agent "coach" avec ia "locale" : » en haut du fichier : un agent qui tourne sur l'appareil. */
export interface AgentAppareil extends Omit<AgentServeur, 'type'> {
  type: 'AgentAppareil';
}

/**
 * Un outil d'un agent de l'appareil, déplié dans la page qui lui parle : les paramètres deviennent des
 * variables locales (avec une valeur de départ du bon type, remplacée par l'argument vérifié), puis le corps de la
 * fonction, comme pour un appel de fonction d'actions.
 */
export interface OutilDeplie {
  fonction: string;
  parametres: { nom: string; cle: string; ligne: number }[];
  corps: Instruction[];
  /** La fonction rend une valeur (« rendre ») : elle va au modèle. */
  rend: boolean;
  ligne: number;
}

/** « demander a agent "veilleur" "…" dans resume » dans une tâche planifiée. */
export interface DemandeAgent {
  type: 'DemandeAgent';
  agent: string;
  question: Expression;
  variable: string;
  ligne: number;
}

/** « parler a agent "conseiller" champ "question" dans reponse » dans une page. */
export interface ParlerAgent {
  type: 'ParlerAgent';
  agent: string;
  message: Expression;
  variable: string;
  /** Vers un agent de l'appareil : ses outils, dépliés ici. */
  outils?: OutilDeplie[];
  ligne: number;
}

/** « demander a ia "…" dans reponse » : la réponse arrive au fil de l'eau dans la variable. */
export interface DeclarationIaAppareil {
  type: 'IaAppareil';
  nom: string;
  moteur: 'systeme' | 'gguf' | 'onnx';
  modele?: string;
  repliServeur: boolean;
  ligne: number;
}

export interface DemandeIa {
  type: 'DemandeIa';
  /** « demander a ia "rapide" "…" dans reponse » : une IA nommée du serveur ; absent, l'IA sans nom. */
  ia?: string;
  question: Expression;
  /** « comme demande » : la réponse est une fiche de cette donnée (ou de ce type), vérifiée contre ses champs. */
  comme?: string;
  /** « avec l'image photo » : une image jointe à la question. */
  image?: Expression;
  variable: string;
  ligne: number;
}

/** « classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur » : toujours l'une des étiquettes. */
export interface ClassementIa {
  type: 'ClassementIa';
  valeur: Expression;
  etiquettes: string[];
  variable: string;
  ligne: number;
}

/** « transcrire note dans texte_dit » : la parole d'un son en texte, sur l'appareil. */
export interface Transcription {
  type: 'Transcription';
  audio: Expression;
  variable: string;
  ligne: number;
}

/** « lire a voix haute reponse » : le texte lu par les voix du système. */
export interface LectureVoix {
  type: 'LectureVoix';
  texte: Expression;
  ligne: number;
}

/** « les 5 plus proches de "…" parmi article » : les fiches dont le sens est le plus proche du texte. */
export interface PlusProches {
  type: 'PlusProches';
  nombre: number;
  texte: Expression;
  donnee: string;
  ligne: number;
}

/** « document "facture" de commande : » puis ses « titre "…" » et « texte "…" ». */
export interface DocumentServeur {
  type: 'DocumentServeur';
  nom: string;
  donnee: string;
  lignes: ({ genre: 'titre' | 'texte'; parties: EnvoiEmail['sujet']; ligne: number } | { genre: 'tableau'; donnee: string; filtres: FiltreServeur[]; colonnes: string[]; ligne: number })[];
  ligne: number;
}

/** « seul gerant peut faire "rembourser" sur commande : ». */
export interface ActionServeur {
  type: 'ActionServeur';
  nom: string;
  qui: Qui;
  donnee: string;
  corps: InstructionServeur[];
  /** « avec montant : nombre et raison : texte » : ce que la page doit envoyer. */
  parametres?: { nom: string; type: TypeChamp; ligne: number }[];
  ligne: number;
}

/** « statut est "ouverte" », « total est superieur a 100 », « titre contient "a" », « cle commence par "x" ». */
export interface FiltreServeur {
  champ: string;
  operateur: 'egal' | 'superieur' | 'inferieur' | 'different' | 'contient' | 'commencePar' | 'finitPar';
  valeur: Expression;
}

/** « table statuts : » et ses lignes « "FINISHED" donne "termine" ». */
export interface TableServeur {
  nom: string;
  lignes: { cle: string | number; valeur: string | number | boolean; ligne: number }[];
  ligne: number;
}

export type OperationCalcul = 'somme' | 'moyenne' | 'minimum' | 'maximum' | 'nombre';

/** « seul gerant peut lire "resume" de commande ou statut est "payee" : ». */
export interface ResumeServeur {
  type: 'ResumeServeur';
  nom: string;
  qui: Qui;
  donnee: string;
  filtres: FiltreServeur[];
  calculs: { nom: string; operation: OperationCalcul; champ?: string; ligne: number }[];
  regroupePar?: string;
  ligne: number;
}

export type FrequenceTache = { genre: 'heure' } | { genre: 'jour'; heure: number; minute: number } | { genre: 'semaine'; jour: number; heure: number; minute: number };

export interface TachePlanifiee {
  type: 'TachePlanifiee';
  frequence: FrequenceTache;
  corps: InstructionServeur[];
  ligne: number;
}

/** « envoyer notification aux gerant avec titre "…" et texte "…" » ; le destinataire peut être commande.compte. */
export interface EnvoiNotification {
  destinataire: { genre: 'roles'; roles: string[] } | { genre: 'compte'; donnee: string; champ: string };
  titre: MorceauTexte[];
  texte: MorceauTexte[];
  /** « … et boutons "Accepter" et "Refuser" » : la personne répond sans ouvrir l'application. */
  boutons?: string[];
  /** « … et lien vers "probleme" avec id commande.id » : la page que son toucher ouvre. */
  lien?: { page: string; valeurs: ArgumentPage[]; ligne: number };
  ligne: number;
}
type MorceauTexte = EnvoiEmail['sujet'][number];

/** « websocket "partie" pour joueur : » : l'adresse /ws/partie, ouverte à « tous », à « connecte » ou à des rôles. */
export interface WebsocketServeur {
  nom: string;
  pour: string[];
  evenements: { quand: 'arrivee' | 'message' | 'depart'; corps: InstructionServeur[]; ligne: number }[];
  ligne: number;
}

export type InstructionServeur =
  | import('./salons.js').EnvoiEvenementSalon
  | OperationArchive
  | EnregistrerImage
  | EtalonnerCamera
  | { type: 'AjoutXmlServeur'; enfant: Expression; parent: Expression; ligne: number }
  /** « envoyer "bienvenue" au client », « envoyer message.texte a tous » : dans un bloc « websocket ». */
  | { type: 'EnvoiWebsocket'; valeur: Expression; a: 'client' | 'tous'; ligne: number }
  | {
    type: 'RequeteServeur'; adresse: string; /** « vers l'environnement "NOM" » : l'adresse lue dans le .env ; `adresse` est alors vide. */ adresseEnvironnement?: string;
    /** « vers "https://api.x.org/manga?title={titre}" » : les morceaux de l'adresse, chaque valeur encodée ; l'hôte reste écrit en dur. */
    morceaux?: ({ texte: string } | { valeur: Expression })[];
    /** « vers "translate" de la source "deepl" » : une route d'une source du projet, avec sa clé secrète. */
    source?: string;
    champs: { nom: string; valeur: Expression }[]; dans?: string; ligne: number;
  }
  /** « envoyer requete vers "produits" du serveur "catalogue" avec id commande.produit dans produit » : une fiche d'un autre service. */
  | { type: 'AppelService'; serveur: string; route: string; id: Expression; variable: string; ligne: number }
  /** « faire "reserver" sur produit du serveur "catalogue" avec quantite = 2 » : une action d'un autre service. */
  | { type: 'FaireService'; serveur: string; action: string; cible: string; valeurs: { nom: string; valeur: Expression }[]; ligne: number }
  /** « signaler "commande-validee" avec commande » : un message aux services qui l'écoutent, parti seulement si tout a réussi. */
  | { type: 'Signaler'; message: string; fiche: string; ligne: number }
  /** « noter commande.total et montant » : le terminal du serveur, jamais en production. */
  | { type: 'NoterServeur'; valeurs: { expression: Expression; libelle: string }[]; /** « journal … » : écrit aussi en production. */ niveau?: NiveauJournal; ligne: number }
  | { type: 'SiServeur'; test: Test; alors: InstructionServeur[]; sinon: InstructionServeur[]; ligne: number }
  | { type: 'PourChaqueServeur'; variable: string; parcours: Expression; filtres: FiltreServeur[]; corps: InstructionServeur[]; /** « , une par une » : chaque tour dans sa transaction. */ uneParUne?: true; ligne: number }
  /**
   * « calcul recette = somme de commande.total », « calcul deja = premier de serie ou anilist est m.id ».
   * `valeur` : la même ligne lue comme une valeur des pages, quand le nom n'est pas une donnée (« premier de reponse.liste »).
   */
  | { type: 'CalculServeur'; nom: string; operation: OperationCalcul | 'premier'; donnee: string; champ?: string; filtres: FiltreServeur[]; valeur?: Expression; ligne: number }
  /** « calcul statut = "termine" si m.status est "FINISHED" sinon "en_cours" » : une valeur locale, de toute forme. */
  | { type: 'ValeurServeur'; nom: string; valeur: Expression; ligne: number; tailleTuple?: number; estSymbole?: true }
  | { type: 'ChangerChamp'; cible: string; champ: string; valeur: Expression; ligne: number }
  | { type: 'SupprimerFiche'; cible: string; ligne: number }
  | { type: 'FileAttente'; essais: number; corps: InstructionServeur[]; ligne: number }
  | { type: 'Refuser'; message: Expression; statut?: number; ligne: number }
  | { type: 'RepondreServeur'; statut: number; valeur?: Expression; ligne: number }
  | { type: 'CreerFiche'; creation: CreationLiee | { donnee: string; expressions: { nom: string; valeur: Expression }[] }; ligne: number }
  | { type: 'EmailServeur'; envoi: EnvoiEmail; ligne: number }
  /** « mettre a jour activite "livraison" pour commande.client » : l'activité en direct, application fermée. */
  | { type: 'MiseAJourActivite'; nom: string; pour: EnvoiNotification['destinataire']; ligne: number }
  /** « vider le cache de "livres" » : une route ou une source en cache, quand ses données ont changé ailleurs. */
  | { type: 'ViderCache'; cible: string; ligne: number }
  | { type: 'NotificationServeur'; envoi: EnvoiNotification; ligne: number }
  /** « demander a ia "…" comme demande dans d », « classer avis.texte parmi […] dans humeur » : sur le serveur. */
  | DemandeIa
  | ClassementIa
  /** « transcrire memo.audio dans dit » : le fichier d'une fiche, par le service réglé dans le .env. */
  | Transcription
  /** « demander a agent "veilleur" "…" dans resume » : un agent appelé dans une tâche planifiée. */
  | DemandeAgent;

export interface ComposantExterne {
  type: 'ComposantExterne';
  nom: string;
  /** « depuis "./carte.js" » : le fichier JavaScript d'un module, pour le web et le bureau. Absent : le composant n'est que natif. */
  chemin?: string;
  ligne: number;
  /** « utiliser module » : du JavaScript simple, `(element, proprietes) => nettoyage`, sans framework. */
  module?: true;
  /** « sur apple "Carte.swift" » : la vue SwiftUI écrite à la main, pour la cible Apple. */
  apple?: string;
  /** « sur android "Carte.kt" » : la vue Jetpack Compose écrite à la main, pour la cible Android. */
  android?: string;
  /** « sur windows "Carte.cs" » : la vue WPF écrite à la main, pour la cible Windows. */
  windows?: string;
  /** « avec microphone "Pour écrire ce que tu dis." » : l'accès demandé à l'appareil, et sa raison. */
  acces?: Partial<Record<'microphone' | 'camera' | 'position' | 'parole', string>>;
}

/** « composant "Fiche" : » : un morceau de page réutilisable, avec ses paramètres. */
export interface DefinitionComposant {
  type: 'DefinitionComposant';
  nom: string;
  parametres: Parametre[];
  corps: Instruction[];
  ligne: number;
}

/** « parametre nom » ou « parametre total (nombre) », au début d'un composant. */
export interface Parametre {
  type: 'Parametre';
  nom: string;
  typeAnnote?: TypeAnnote;
  ligne: number;
}

/** « Carte avec titre "Bienvenue" et prix prix » : un composant placé dans la page. */
export interface UsageComposant {
  type: 'Composant';
  nom: string;
  proprietes: { nom: string; valeur: Expression; ligne: number }[];
  ligne: number;
}

export interface BlocStyle {
  type: 'BlocStyle';
  css: string;
  ligne: number;
}

export interface FichierStyle {
  type: 'FichierStyle';
  chemin: string;
  /** « utiliser style "…" sur apple » : pour cette plateforme seulement. */
  plateforme?: string;
  ligne: number;
}

/** « pages gardees sur l'appareil : », ses lignes « preparer » et « jamais ». */
export interface PagesGardees {
  /** Les pages chargées d'avance, dans l'ordre écrit. */
  preparer: { nom: string; ligne: number }[];
  /** Les pages dont rien ne reste sur l'appareil. */
  jamais: { nom: string; ligne: number }[];
  /** « relire apres 1 minute » : revue avant, une page ne redemande rien au serveur. */
  relireApres?: { ms: number; ligne: number };
  ligne: number;
}

export interface Page {
  type: 'Page';
  nom: string;
  /** « page "x" en reglages : » : la fenêtre Réglages sur Mac. */
  reglages?: boolean;
  /** « page "x" en pleine fenetre : » : sur Apple et Windows, le contenu va jusqu'aux bords de la fenêtre. */
  pleineFenetre?: boolean;
  /** « page "rapide" dans la barre du systeme avec icone "horloge" et nombre reste : » : barre des menus du Mac, zone de notification ; « nombre » : une variable partagée, écrite à côté de l'icône. */
  barreSysteme?: { icone?: string; nombre?: string; ligne: number };
  /** « page "x" sur montre : », « sur tele : » : la page de l'application de la montre ou de la télévision. */
  appareil?: 'montre' | 'tele';
  /** « page "x" dessinee pour 1440 par 900 : » : sur Mac et Windows, le rendu suit le CSS au point près, à l'échelle de la fenêtre ; sur Windows, aussi la taille de la fenêtre qui s'ouvre. */
  dessin?: { largeur: number; hauteur: number };
  /** « page "produit" avec parametre id : » : les valeurs lues dans l'adresse de la page. */
  parametres: string[];
  /** « page "collection" a l'adresse "/collections/:slug" : » : l'adresse choisie, au lieu de celle du nom. */
  adresse?: string;
  /** « page "admin" reservee a connecte sinon vers "connexion" : » : seulement pour les connectés (ou les admins). */
  reservee?: { qui: 'connecte' | 'admin' | `role:${string}`; sinon?: string; ligne: number };
  /** « page "connexion" sans entete et sans pied : » : la page se passe de l'en-tête et du pied communs. */
  sansEntete?: boolean;
  sansPied?: boolean;
  /** Le bloc « apercu : » de la page : son titre, sa description et son image de partage. */
  apercu?: Apercu;
  /** « page "commandes" dans "admin" : » : la page s'affiche dans la page parente, à l'endroit de « sous page ». */
  parent?: string;
  /** « page "catalogue" avec filtre categorie : » : des valeurs facultatives lues dans la requête de l'adresse (?categorie=…). */
  filtres?: FiltrePage[];
  corps: Instruction[];
  ligne: number;
}

/** Un filtre d'adresse : un texte, ou un nombre quand c'est écrit (« filtre page nombre »). */
export interface FiltrePage {
  nom: string;
  nombre?: boolean;
  ligne: number;
}

/** « sous page » : l'endroit où la page parente montre la sous-page choisie par l'adresse. */
export interface SousPage {
  type: 'SousPage';
  ligne: number;
}

export type Instruction =
  | import('./ast-robots.js').SimulationPage
  | import('./ast-robots.js').RecommencerSimulation
  | import('./salons.js').ActionSalon
  | import('./voix.js').ActionVoix
  | Production
  | OptionProgramme
  | import('./persistance.js').ActionPersistance
  | ExecutionMethode
  | CodeDocumentation
  | TableauDocumentation
  | DeclarationVariable
  | import('./symbolique.js').DeclarationSymbole
  | Affectation
  | ModificationListe
  | OperationFichier
  | OperationArchive
  | Quitter
  | Refus
  | Attente
  | LancementTache
  | FinDeTache
  | OperationCanal
  | EnMemeTemps
  | ActionSysteme
  | ActionReseau
  | ActionBroche
  | ActionBus
  | AppelPilote
  | ActionCarte
  | ActionRos
  | Requete
  | UsageComposant
  | Parametre
  | SousPage
  | Element
  | Formulaire
  | Bloc
  | Action
  | Condition
  | Boucle
  | Evenement
  | Connexion
  | ConnexionGoogle
  | ConnexionApple
  | ChangementMotDePasse
  | Invitation
  | ChangementRole
  | ChangementCompte
  | FaireAction
  | TelechargementDocument
  | ActivationNotifications
  | PrisePhoto
  | FichierColle
  | EnregistrementMedia
  | EnregistrerImage
  | EtalonnerCamera
  | ScanDocument
  | RecadragePhoto
  | Localisation
  | ScanCode
  | VerificationIdentite
  | Vibration
  | Impression
  | NombreSurIcone
  | ConnexionCleAcces
  | OuvertureSession
  | AjoutCleAcces
  | ActivationDoubleAuthentification
  | SignatureDefi
  | AccordGoogle
  | CommencerActivite
  | TerminerActivite
  | Dire
  | DemandeIa
  | ParlerAgent
  | ClassementIa
  | Transcription
  | LectureVoix
  | Paiement
  | DemandeLienMotDePasse
  | ChoixMotDePasse
  | TelechargementBon
  | TelechargementSource
  | TelechargementCsv
  | Deconnexion
  | SuppressionCompte
  | CreationCompte
  | ConfirmationAdresse
  | CompterReussite
  | Suppression
  | Modification
  | EnvoiFichier
  | GesteReunion
  | Rendre
  | TantQue
  | Repeter
  | Arreter
  | PasserAuSuivant
  | Selon
  | Rechargement
  | RelecturePage
  | Execution
  | Essayer
  | DefinitionFonction
  | Apercu
  | Supposant
  // Les interactions
  | Minuterie
  | Copier
  | Noter
  | ReglerJournal
  | Partager
  | Confirmer
  | Fenetre
  | Graphique
  | TableauDonnees
  // Les jeux (ast-jeux.ts)
  | Scene
  | FormeScene
  | SonJeu
  | MouvementJeu
  | Materiau
  | TournerCamera
  | PhysiqueJeu
  | ParDessusScene
  | VueDessus
  | MesuresScene
  | RenduRealiste
  | Etalonnage
  | LumiereIndirecte
  | Vent
  // Séquences et lecture en jeu
  | Sequence
  | JouerSequence;

/** Une unité de durée : « 300 millisecondes », « 2 secondes », « 1 minute », « 1 heure ». */
export type UniteDuree = 'milliseconde' | 'seconde' | 'minute' | 'heure';

/** « 3 secondes », « 1,5 seconde », « delai secondes » : un nombre (ou une variable) et son unité. */
export interface Duree {
  valeur: Expression;
  unite: UniteDuree;
  ligne: number;
}

/** « apres 3 secondes : … », « toutes les 5 secondes [tant que …] : … » : une minuterie. */
export interface Minuterie {
  type: 'Minuterie';
  mode: 'apres' | 'toutes';
  duree: Duree;
  /** « tant que actif est vrai » : la minuterie n'existe que tant que la condition est vraie. */
  tantQue?: Comparaison;
  corps: Instruction[];
  ligne: number;
}

/** « copier code », « copier code avec message "Code copié" », « copier code sans message ». */
export interface Copier {
  type: 'Copier';
  valeur: Expression;
  /** Le texte du message de réussite ; null : « sans message ». Absent : « Copié ». */
  message?: string | null;
  /** « avec message "Copié" en anglais "Copied" » : le message et ses versions. */
  texte?: LitteralChaine;
  ligne: number;
}

/**
 * « noter panier et total », « noter "Après paiement" et total » : écrit les
 * valeurs dans la console du développement, avec la ligne Humalis. Rien en
 * production.
 */
export interface Noter {
  type: 'Noter';
  /** Chaque valeur et son libellé tel qu'il est écrit (« panier », « p.prix »). */
  valeurs: { expression: Expression; libelle: string }[];
  /**
   * « journal "…" avec … » : le niveau d'un événement du journal, écrit aussi en
   * production. La première valeur est alors le message. Absent : « noter ».
   */
  niveau?: NiveauJournal;
  ligne: number;
}

/** Les niveaux du journal, du plus fin au plus grave. */
export type NiveauJournal = 'detail' | 'information' | 'avertissement' | 'erreur';

/** « journal a partir de avertissement », « journal en json » : le seuil et le format du journal. */
export interface ReglerJournal {
  type: 'ReglerJournal';
  seuil?: NiveauJournal;
  json?: true;
  ligne: number;
}

/** « partager "Regarde" avec titre "…" avec lien vers "produit" avec id p.id ». */
export interface Partager {
  type: 'Partager';
  texte: Expression;
  titre?: Expression;
  /** Une adresse écrite (https://…) ou une page du programme, avec ses paramètres. */
  lien?: { adresse: string; parametres?: ArgumentPage[] };
  ligne: number;
}

/** « confirmer "Supprimer ?" avec oui "Supprimer" et non "Garder" : … sinon : … ». */
export interface Confirmer {
  type: 'Confirmer';
  question: Expression;
  oui?: string;
  non?: string;
  alors: Instruction[];
  sinon: Instruction[];
  ligne: number;
}

/** « fenetre "Détails" avec nom "…" et description "…" et obligatoire : » : fermée au départ, ouverte par « montrer ». */
export interface Fenetre {
  type: 'Fenetre';
  titre: string;
  nom?: string;
  description?: string;
  /** « avec obligatoire » : ni Échap ni un clic à l'extérieur ne la ferment. */
  obligatoire?: boolean;
  classes: string[];
  corps: Instruction[];
  ligne: number;
}

/** La suite d'un « afficher » dans un événement : genre, durée, message qui reste, bouton d'action. */
export interface SuiteMessage {
  genre?: 'reussite' | 'avertissement';
  duree?: Duree;
  /** « sans disparaitre » : le message reste jusqu'à ce qu'on le ferme. */
  persistant?: boolean;
  /** « avec action "Annuler" : » et son bloc, exécuté si l'on clique sur le bouton. */
  action?: { libelle: string; corps: Instruction[]; ligne: number };
}

/** Les genres de graphique. */
export type GenreGraphique = 'courbe' | 'barres' | 'camembert';

/**
 * « tableau bilan par 50 » dans une page : les lignes d'un tableau de données dans un vrai tableau (des en-têtes
 * nommés par ses colonnes), `parPage` lignes à la fois avec « Voir plus » (50 sans « par »).
 */
export interface TableauDonnees {
  type: 'TableauDonnees';
  valeur: Expression;
  parPage?: number;
  ligne: number;
}

/**
 * « graphique en courbe ventes avec etiquette mois et valeur montant en FC et
 * description "…" », ou la forme en bloc, une ligne « serie » par série.
 */
export interface Graphique {
  type: 'Graphique';
  genre: GenreGraphique;
  /** « graphique en courbe douce et remplie … » : arrondie, avec un fond qui s'efface vers le bas. */
  adoucie?: true;
  /** La liste dessinée : des fiches, des données, ou des nombres. */
  liste: Expression;
  /** « etiquette mois » : le champ des libellés. */
  etiquette?: string;
  /** « etiquettes ["Lun", "Mar"] » : les libellés d'une liste de nombres. */
  etiquettes?: Expression;
  /** La forme en ligne : « valeur montant en FC » écrit sur la ligne du graphique. */
  valeur?: ValeurGraphique;
  /** La forme en ligne : « couleur vert ». */
  couleur?: string;
  description?: Expression;
  /** « proportions 2 sur 1 ». */
  proportions?: [number, number];
  /** La forme en bloc : une série par ligne « serie "Ventes" valeur ventes … ». */
  series: SerieGraphique[];
  /** Les classes CSS données par « avec style "…" ». */
  classes: string[];
  ligne: number;
}

/** « valeur montant en FC » : un champ, et peut-être sa devise (le mot écrit : « FC », « euros »…). */
export interface ValeurGraphique {
  champ: string;
  devise?: string;
  ligne: number;
}

/** « serie "Ventes" valeur ventes en FC avec couleur bleu ». */
export interface SerieGraphique {
  nom: string;
  /** « serie "Ventes" en anglais "Sales" » : le nom avec ses versions, seulement quand il en a. */
  texteNom?: LitteralChaine;
  valeur?: ValeurGraphique;
  couleur?: string;
  ligne: number;
}

/** Actions locales exécutées avant la requête suivante, puis défaites si elle échoue. */
export interface Supposant {
  type: 'Supposant';
  corps: Instruction[];
  ligne: number;
}

/** « tant que n est inferieur a 10 : » : répète tant que la condition est vraie. */
export interface TantQue {
  type: 'TantQue';
  test: Test;
  corps: Instruction[];
  ligne: number;
}

/** « repeter 3 fois : ». */
export interface Repeter {
  type: 'Repeter';
  fois: Expression;
  corps: Instruction[];
  ligne: number;
}

/** « arreter » : sort de la boucle. */
export interface Arreter {
  type: 'Arreter';
  ligne: number;
}

/** « passer au suivant » : passe au tour suivant de la boucle. */
export interface PasserAuSuivant {
  type: 'PasserAuSuivant';
  ligne: number;
}

/** « selon jour : cas "lundi" : … cas "samedi" ou "dimanche" : … sinon : … ». */
export interface Selon {
  type: 'Selon';
  valeur: Expression;
  cas: { valeurs: Expression[]; corps: Instruction[]; ligne: number }[];
  sinon: Instruction[];
  ligne: number;
}

/** Un morceau d'une adresse à valeurs : du texte, ou une valeur (`ecrit` : ce qui est entre les accolades). */
export type MorceauAdresse = { texte: string } | { valeur: Expression; ecrit: string };

/** « supprimer p de "produits" » : la donnée est supprimée sur le serveur. */
export interface Suppression {
  type: 'Suppression';
  /** « supprimer tout dans "souvenirs" » : la route elle-même, sans élément. */
  tout?: true;
  objet: Expression;
  adresse: string;
  /** « organisations/{organisation}/problemes » : les morceaux de l'adresse ; absent quand elle n'a pas de valeur. */
  morceaux?: MorceauAdresse[];
  /** « de la source "boutique" » : l'API visée, au lieu du serveur du fichier. */
  source?: string;
  /** « avec confirmation = nom_tape » : le corps que demande l'API. */
  confirmations?: ChampEnvoye[];
  /** « … hors ligne » : sans réseau, gardée puis envoyée au retour de la connexion. */
  enAttente?: boolean;
  ligne: number;
}

/**
 * « envoyer fichier photo vers "api/photo" de la source "boutique" en corps brut
 * suivi dans envoi et fichier dans adresse » : envoie le fichier choisi, avec
 * sa progression.
 */
export interface EnvoiFichier {
  type: 'EnvoiFichier';
  /** La variable qui contient le fichier choisi. */
  variable: string;
  /** La route : celle de la source, ou celle du serveur du projet (sans « de la source »). */
  adresse: string;
  /** « organisations/{organisation}/problemes » : les morceaux de l'adresse ; absent quand elle n'a pas de valeur. */
  morceaux?: MorceauAdresse[];
  source?: string;
  /** « en corps brut » : le fichier seul, sans formulaire. */
  corpsBrut?: boolean;
  /** « sous le nom "photo" » : le nom du champ du formulaire (« fichier » par défaut). */
  champ?: string;
  /** « suivi dans envoi » : la variable nombre qui reçoit 0 à 100 pendant l'envoi. */
  suivi?: string;
  /** « fichier dans adresse » : la variable qui reçoit la réponse de la route. */
  resultat?: string;
  /** « avec serie = "Frieren" et numero = 1 » : les autres champs de la fiche, envoyés à côté du fichier. */
  champs?: { champ: string; valeur: Expression }[];
  ligne: number;
}

/** « modifier p dans "produits" avec prix = … et nom = … » : sur le serveur. */
/** « prix = 10 » : le champ, sous son nom exact ; « champ "Prix" » : le champ de la page, dont le libellé donne le nom (`libelle`). */
export interface ChampEnvoye {
  champ: string;
  valeur: Expression;
  libelle?: true;
}

export interface Modification {
  type: 'Modification';
  objet: Expression;
  adresse: string;
  /** « organisations/{organisation}/problemes » : les morceaux de l'adresse ; absent quand elle n'a pas de valeur. */
  morceaux?: MorceauAdresse[];
  source?: string;
  /** Chaque champ changé : « prix = p.prix - 1 », ou « champ "prix" » (la valeur d'un champ de la page). */
  changements: ChampEnvoye[];
  /** « … hors ligne » : sans réseau, gardée puis envoyée au retour de la connexion. */
  enAttente?: boolean;
  ligne: number;
}

/**
 * « se connecter avec champ "email" et champ "mot de passe" » : la
 * connexion au serveur du même fichier, par ses packs Astratra.
 */
export interface Connexion {
  type: 'Connexion';
  email: Expression;
  motDePasse: Expression;
  ligne: number;
}

/** « se connecter avec google » : la fenêtre de Google, puis la session d'un compte déjà connu du serveur. */
export interface ConnexionGoogle {
  type: 'ConnexionGoogle';
  /** « par "auth/externe" de la source "atelier" [avec code …] » : les routes d'une API existante. */
  externe?: ConnexionExterne;
  ligne: number;
}

/** Sous le préfixe : fournisseurs (GET), nonce (POST), puis google ou apple (POST { idToken, nonce, code? }). */
export interface ConnexionExterne {
  prefixe: string;
  source: string;
  /** « avec code champ "Code d’invitation" » : le code d'une invitation, facultatif. */
  code?: Expression;
}

/** « se connecter avec apple » : la fenêtre d'Apple, puis la session d'un compte déjà connu du serveur. */
export interface ConnexionApple {
  type: 'ConnexionApple';
  externe?: ConnexionExterne;
  ligne: number;
}

/** « inviter champ "Adresse" comme admin » : un lien par e-mail pour rejoindre l'application. */
export interface Invitation {
  type: 'Invitation';
  email: Expression;
  role: string;
  /** « dans boutique b » : le groupe du nouveau compte. */
  groupe?: { champ: string; valeur: Expression };
  /** « avec telephone = champ "Tél" » : les champs déclarés dans « compte : ». */
  champs?: { champ: string; valeur: Expression }[];
  ligne: number;
}

/** « activer notifications » : cet appareil reçoit les notifications du compte connecté. */
/** « photo dans image » : l'appareil photo, et la variable reçoit le fichier. */
/** « position dans lieu » : la latitude, la longitude et la précision de l'appareil. */
export interface Localisation {
  type: 'Localisation';
  variable: string;
  ligne: number;
}

/** « enregistrer audio/video dans fichier » : le résultat est un fichier. « sans fenetre » : aucun écran, « arreter l'enregistrement » le termine. */
export interface EnregistrementMedia {
  type: 'EnregistrementMedia';
  media: 'audio' | 'video';
  sansFenetre?: boolean;
  variable: string;
  ligne: number;
}

/** « enregistrer img dans "vue.png" » : écrit une image. */
export interface EnregistrerImage {
  type: 'EnregistrerImage';
  image: Expression;
  chemin: Expression;
  ligne: number;
}

/** « etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage ». */
export interface EtalonnerCamera {
  type: 'EtalonnerCamera';
  images: Expression;
  colonnes: Expression;
  lignes: Expression;
  tailleCase: Expression;
  variable: string;
  ligne: number;
}

/** « scanner document dans fichier ». */
export interface ScanDocument {
  type: 'ScanDocument';
  variable: string;
  ligne: number;
}

/** « recadrer photo » : modifie la variable seulement après validation. */
export interface RecadragePhoto {
  type: 'RecadragePhoto';
  variable: string;
  ligne: number;
}

/** Le début du corps de « colle un fichier dans "…" dans piece » : la variable reçoit le fichier collé. */
export interface FichierColle {
  type: 'FichierColle';
  variable: string;
  ligne: number;
}

export interface PrisePhoto {
  type: 'PrisePhoto';
  variable: string;
  ligne: number;
}

/** « scanner code dans valeur » : un code QR ou un code-barres. */
export interface ScanCode {
  type: 'ScanCode';
  variable: string;
  ligne: number;
}

/** « verifier identite : … sinon : … » : Face ID, Touch ID ou le code de l'appareil. */
export interface VerificationIdentite {
  type: 'VerificationIdentite';
  alors: Instruction[];
  sinon: Instruction[];
  ligne: number;
}

/** Un geste sur la réunion en cours : micro, caméra, écran, main. */
export interface GesteReunion {
  type: 'GesteReunion';
  geste: 'rejoindre' | 'quitter' | 'couperMicro' | 'activerMicro' | 'couperCamera' | 'activerCamera' | 'partagerEcran' | 'arreterPartage' | 'leverMain' | 'baisserMain';
  /** Le nom de la salle à rejoindre. */
  valeur?: Expression;
  /** Ce que la page change tout de suite après ce geste. */
  puis?: Instruction[];
  ligne: number;
}

/** « afficher nonLues sur l'icone » : le nombre posé sur l'icône de l'application ; zéro l'efface. */
export interface NombreSurIcone {
  type: 'NombreSurIcone';
  valeur: Expression;
  ligne: number;
}

/** Un moyen de la double authentification. Les codes de secours vont avec tous. */
export type MoyenDouble = 'application' | 'email' | 'sms';

/** « imprimer la page » : la page affichée, avec ses règles « @media print ». */
export interface Impression {
  type: 'Impression';
  ligne: number;
}

/** « vibrer ». */
export interface Vibration {
  type: 'Vibration';
  ligne: number;
}

export interface ActivationNotifications {
  type: 'ActivationNotifications';
  ligne: number;
}

/** « telecharger document "facture" de c » : le PDF écrit sur le serveur. */
export interface TelechargementDocument {
  type: 'TelechargementDocument';
  nom: string;
  objet: Expression;
  ligne: number;
}

/** « faire "rembourser" sur c » : lance l'action écrite sur le serveur. */
export interface FaireAction {
  type: 'FaireAction';
  nom: string;
  objet: Expression;
  avec?: { champ: string; valeur: Expression }[];
  ligne: number;
}

/** « changer compte de c avec telephone = champ "Tél" ». */
export interface ChangementCompte {
  type: 'ChangementCompte';
  cible: Expression;
  champs: { champ: string; valeur: Expression }[];
  ligne: number;
}

/** « changer role de c en "vendeur" » : compte tout de suite, le serveur relit le compte à chaque requête. */
export interface ChangementRole {
  type: 'ChangementRole';
  cible: Expression;
  role: Expression;
  ligne: number;
}

/** « demander un lien de mot de passe pour champ "Email" » : la réponse ne dit jamais si le compte existe. */
export interface DemandeLienMotDePasse {
  type: 'DemandeLienMotDePasse';
  email: Expression;
  ligne: number;
}

/** « choisir le mot de passe avec champ "Nouveau" » : sur la page ouverte par le lien reçu. */
export interface ChoixMotDePasse {
  type: 'ChoixMotDePasse';
  nouveau: Expression;
  ligne: number;
}

/** « changer le mot de passe avec champ "Actuel" et champ "Nouveau" » : celui du compte connecté. */
export interface ChangementMotDePasse {
  type: 'ChangementMotDePasse';
  actuel: Expression;
  nouveau: Expression;
  ligne: number;
}

/** « telecharger commandes en csv » : le fichier se fait dans l'appareil, à partir de la liste. */
export interface TelechargementCsv {
  type: 'TelechargementCsv';
  /** Le nom écrit de la liste, quand la fonction qui la télécharge a été recopiée dans l'événement (fonctionsActions.ts). */
  fichier?: string;
  liste: Expression;
  ligne: number;
}

/** « telecharger bon de commande de c » : le PDF d'une fiche du serveur, sans quitter la page. */
export interface TelechargementBon {
  type: 'TelechargementBon';
  /** La donnée citée (« commande ») : sa route donne l'adresse et les droits. */
  donnee: string;
  objet: Expression;
  ligne: number;
}

/**
 * « telecharger "organisations/{organisation}/export" de la source "atelier" dans le fichier "export.json" » : la réponse
 * d'une route, enregistrée telle quelle dans un fichier de l'appareil (ou proposée au téléchargement sur le web).
 */
export interface TelechargementSource {
  type: 'TelechargementSource';
  adresse: string;
  /** Les morceaux de l'adresse ; absent quand elle n'a pas de valeur. */
  morceaux?: MorceauAdresse[];
  source: string;
  /** Le nom proposé pour le fichier : nettoyé à l'enregistrement (ni dossier, ni caractère interdit). */
  fichier: Expression;
  ligne: number;
}

/** « se deconnecter ». */
export interface Deconnexion {
  type: 'Deconnexion';
  ligne: number;
}

/** « supprimer mon compte avec champ "Mot de passe" », ou « supprimer mon compte » pour un compte sans mot de passe. */
export interface SuppressionCompte {
  type: 'SuppressionCompte';
  motDePasse?: Expression;
  ligne: number;
}

/** « creer mon compte avec champ "Email" et champ "Mot de passe" [avec nom = champ "Nom"] » : l'inscription libre. */
export interface CreationCompte {
  type: 'CreationCompte';
  email: Expression;
  motDePasse: Expression;
  /** « avec nom = champ "Nom" » : les champs déclarés dans « compte : ». */
  champs?: { champ: string; valeur: Expression }[];
  ligne: number;
}

/** « confirmer mon adresse » : sur la page ouverte par le lien de confirmation (#jeton=…). */
export interface ConfirmationAdresse {
  type: 'ConfirmationAdresse';
  ligne: number;
}

export interface OptionsVariable {
  /** Visible et modifiable depuis toutes les pages. */
  partagee?: boolean;
  /** Gardée après un rechargement, sur l'appareil du visiteur. */
  memorisee?: boolean;
  /** « avec hors ligne » : la dernière réponse du serveur reste lisible sans réseau. */
  horsLigne?: boolean;
  /** Avec « memorisee » : un secret, à garder dans le coffre de l'appareil. */
  secret?: boolean;
  /** « variable compteur = 0 gardee pendant le sommeil » : une variable de la carte qui survit au sommeil profond. */
  gardee?: boolean;
  /** « donnee locale notes : » : la liste vit dans la base de l'appareil. */
  locale?: DonneeLocaleOptions;
}

/** Ce qu'une donnée locale garde de sa déclaration. */
export interface DonneeLocaleOptions {
  chiffree: boolean;
  champs: { nom: string; type: TypeChamp }[];
  /** « synchronisee avec "notes" » : la route du serveur avec laquelle elle se synchronise. */
  synchronisee?: string;
}

export interface DeclarationVariable {
  /** Valeur réservée pour un champ de message ROS. */
  champRos?: true;
  type: 'Variable';
  nom: string;
  valeur: Expression;
  /** « calcul x = … » : la valeur se recalcule seule, et ne se change pas. */
  calcul?: boolean;
  /** « constante tva = 16 » : une valeur fixe (un calcul qui ne dépend de rien qui change). */
  constante?: boolean;
  /** « avec partagee », « avec memorisee », « avec memorisee en secret ». */
  options?: OptionsVariable;
  /** Valeur chargée à la compilation depuis un fichier, jamais modifiable. */
  fichierDonnees?: string;
  /** « variable choses (liste de affichables) = […] » : le type écrit, vérifié comme celui d'un paramètre. */
  typeAnnote?: TypeAnnote;
  /** Taille attendue pour la variable cachée d'une décomposition. */
  tailleTuple?: number;
  ligne: number;
}

/** « changer clics par 1 » : nouvelle valeur d'une variable déjà déclarée. */
export interface Affectation {
  type: 'Affectation';
  nom: string;
  /** « changer client.adresse.rue par … » : le chemin des champs changés dans la fiche. */
  champs?: string[];
  /** « changer element i de nombres par … » : la position changée dans la liste (le premier est l'élément 1). */
  position?: Expression;
  /** « changer valeur de mot dans compte par … » : la clé changée dans le dictionnaire `nom`. */
  cle?: Expression;
  /** « retirer la cle "a" de compte » : la clé `cle` est retirée du dictionnaire (`valeur` est rien). */
  retraitCle?: true;
  valeur: Expression;
  ligne: number;
}

/**
 * Dans un programme : « lire le fichier chemin dans contenu », « ecrire texte dans le fichier chemin »,
 * « ajouter texte au fichier chemin ».
 */
export type OperationArchive = { type: 'OperationArchive'; archive: Expression; ligne: number } & (
  | { operation: 'lister'; variable: string }
  | { operation: 'lire' | 'lireOctets'; membre: Expression; variable: string }
  | { operation: 'extraire' | 'creerDossier' | 'creerFichiers'; source: Expression }
);

export interface OperationFichier {
  type: 'OperationFichier';
  operation: 'lire' | 'lireOctets' | 'ecrire' | 'ajouter';
  chemin: Expression;
  /** Le texte écrit ou ajouté. */
  valeur?: Expression;
  /** La variable qui reçoit le contenu lu. */
  variable?: string;
  ligne: number;
}

/** Dans un programme : « quitter avec le code 1 » arrête le programme, avec ce code de sortie. */
export interface Quitter {
  type: 'Quitter';
  code: Expression;
  ligne: number;
}

/** « ajouter nom à panier », « retirer "Livre" de panier ». */
export interface ModificationListe {
  type: 'ModificationListe';
  operation: 'ajouter' | 'retirer';
  valeur: Expression;
  liaisonAjout?: true;
  liste: string;
  ligne: number;
}

/**
 * « envoyer requete vers "/connexion" avec champ "email" dans reponse ».
 * Avec des données, la requête envoie ; sans données, elle lit.
 */
export interface Requete {
  type: 'Requete';
  adresse: string;
  /** « organisations/{organisation}/problemes » : les morceaux de l'adresse ; absent quand elle n'a pas de valeur. */
  morceaux?: MorceauAdresse[];
  /** « vers l'environnement "ERREURS_ADRESSE" » (seulement dans « quand une erreur arrive ») : l'adresse lue dans le .env du serveur ; `adresse` est alors vide. */
  adresseEnvironnement?: string;
  /** « de la source "boutique" » : l'API visée, au lieu du serveur du fichier. */
  source?: string;
  /** « du serveur "catalogue" » : facultatif, le service du projet qui a la route. */
  serveur?: string;
  /** « filtrant par categorie = "robes" » : les paramètres d'adresse d'une lecture. */
  filtrant?: { cle: string; valeur: Expression }[];
  donnees: Expression[];
  /** « avec id c.telephone » : un seul élément, lu par la valeur écrite (la seule de « donnees »). */
  parId?: boolean;
  /** « avec customer = client » : le nom de chaque donnée envoyée, quand il est écrit (sinon celui de la variable ou du champ). */
  cles?: (string | undefined)[];
  resultat?: string;
  /** « … dans commandes en direct » : relue quand le serveur change. */
  direct?: boolean;
  /** « envoyer requete … hors ligne » : sans réseau, gardée puis envoyée au retour de la connexion. */
  enAttente?: boolean;
  /** Le temps réel : ce qui se passe après chaque lecture réussie (un message arrivé, un appel). */
  suite?: Instruction[];
  /** « … et recevoir chaque evenement : » : `corps` se joue à chaque fiche reçue, nommée `variable`. */
  variable?: string;
  corps?: Instruction[];
  /** « par 20 » : la liste se lit par morceaux de cette taille ; « charger la suite de … » lit le morceau suivant. */
  morceau?: number;
  /**
   * Le morceau demandé au serveur (« ?limite=21&depuis=40 ») : une fiche de plus que le morceau, pour savoir
   * s'il y a une suite. Écrit par le lecteur (parser/morceaux.ts), jamais à la main.
   */
  tranche?: { limite: number; depuis?: Expression };
  ligne: number;
}

export type NomElement =
  | 'titre'
  | 'soustitre'
  | 'texte'
  | 'image'
  | 'bouton'
  | 'lien'
  | 'champ'
  // Les éléments d'écran
  | 'icone'
  | 'badge'
  | 'avatar'
  | 'progression'
  | 'chargement'
  | 'etoiles'
  | 'compteur'
  | 'qr'
  // Les médias
  | 'fichier'
  | 'audio'
  | 'video'
  | 'marqueur'
  /** L'image d'une réunion : les participants, par LiveKit. */
  | 'reunion'
  /** « selecteur de langue » : le choix de la langue (partie 1 du plan qualité). */
  | 'selecteurLangue'
  | 'ondeMicro'
  | 'signature'
  /** « vue web "https://…" » : la page d'un autre site, dans l'application. */
  | 'vueWeb'
  /** « vue document modele » : un document écrit par le programme, dans un cadre isolé. */
  | 'vueDocument'
  /** « verification humaine » : le contrôle anti-robots d'un formulaire, du fournisseur choisi au déploiement. */
  | 'verificationHumaine';

/**
 * La sorte d'un champ : « champ email "…" », « case a cocher "…" »,
 * « choix "…" parmi … », « liste deroulante "…" parmi … ». Sans sorte
 * écrite, un champ est un texte d'une ligne.
 */
export type SorteChamp =
  | 'texte'
  | 'email'
  | 'telephone'
  | 'nombre'
  | 'date'
  | 'heure'
  | 'motDePasse'
  | 'texteLong'
  /** « champ code » : plusieurs lignes, chasse fixe, Tab écrit quatre espaces. */
  | 'code'
  | 'adresseWeb'
  | 'case'
  | 'choix'
  | 'liste';

/** « formulaire "message" : » : des champs et un bouton, envoyés ensemble. */
export interface Formulaire {
  type: 'Formulaire';
  nom: string;
  /** « formulaire "x" en reglages : ». */
  reglages?: boolean;
  /** « avec style "carte" » : les classes CSS du formulaire. */
  classes?: string[];
  corps: Instruction[];
  ligne: number;
}

/** Les blocs de mise en page : ils regroupent des éléments, que le CSS met en forme. */
export interface CodeDocumentation {
  type: 'CodeDocumentation';
  langage?: string;
  /** « avec animation frappe » : le code s'écrit lettre par lettre, au chargement ou quand il arrive à l'écran. */
  frappe?: 'chargement' | 'defilement';
  code: string;
  ligne: number;
}

/** Les colonnes et les rangées d'un tableau de documentation. */
export interface TableauDocumentation {
  type: 'TableauDocumentation';
  legende?: Expression;
  colonnes: Expression[];
  rangees: Expression[][];
  ligne: number;
}

export type GenreBloc =
  | 'liste'
  | 'listeNumerotee'
  | 'section'
  | 'bloc'
  | 'ligne'
  | 'colonne'
  | 'grille'
  | 'appareil'
  | 'entete'
  | 'pied'
  | 'contenu'
  // Les blocs d'éléments d'écran
  | 'onglets'
  | 'onglet'
  | 'deroulant'
  | 'accordeon'
  | 'carrousel'
  | 'filAriane'
  | 'menu'
  // La carte
  | 'carte';

/**
 * « section "Nos plats" : », « bloc : », « ligne : », « colonne : »,
 * « grille : » : un groupe d'instructions de la vue. Le titre d'une
 * section est le premier élément de son corps (un « titre »).
 */
/** Un composant natif : le bloc garde un équivalent simple pour les cibles qui ne l'ont pas. */
export interface NatifBloc {
  genre: 'outils' | 'vide' | 'recherche' | 'glisser' | 'options' | 'actualiser' | 'groupe' | 'table';
  icone?: string;
  variable?: string;
  indice?: string;
  colonnes?: string[];
  /** « action en glissant vers la droite » ; sans lui, vers la gauche. */
  sens?: 'droite';
}

export interface Bloc {
  type: 'Bloc';
  natif?: NatifBloc;
  genre: GenreBloc;
  /** « sur application : », « sur site : » : montré sur cette plateforme seulement. */
  plateforme?: string;
  /** Les styles nommés (« avec fond vert »). */
  styles: Style[];
  /** Les classes CSS données par « avec style "…" ». */
  classes: string[];
  /** « avec style "nuit" si nuit » : des classes qui suivent une condition. */
  stylesSi?: { classes: string[]; si: Test }[];
  /** `onglet "Avis" :`, `deroulant "Détails" :` : le titre écrit après le mot. */
  titre?: Expression;
  /** « carte "…" avec latitude … et zoom … » : les réglages d'une carte. */
  carte?: OptionsCarte;
  /** « avec ancre "desserts" » : un endroit de la page où un lien peut mener. */
  ancre?: string;
  /** « avec nom "catalogue" » : pour viser le bloc (« quand l'utilisateur arrive en bas de "catalogue" »). */
  nom?: string;
  /** « avec largeur reglable dans largeur_menu » : la variable qui reçoit la largeur, en points. */
  largeurReglable?: string;
  /** Le nom écrit sur un bloc à largeur réglable : le lecteur d'écran le lit sur son bord. */
  nomDuBord?: Expression;
  /** « avec aide "Glisse pour agrandir" » : ce que le lecteur d'écran dit après ce nom. */
  aideDuBord?: Expression;
  /** « avec nom "Ouvrir {p.nom}" et cliquable » : tout le bloc reçoit le clic ; son premier élément est le bouton qui le porte. */
  cliquable?: true;
  /** « menu repliable : » : sur un petit écran, les liens se cachent derrière un bouton « Menu ». */
  repliable?: boolean;
  /** « menu vertical : » : les liens en colonne, sans passer sur une deuxième colonne. */
  vertical?: boolean;
  corps: Instruction[];
  ligne: number;
}

export interface Element {
  type: 'Element';
  element: NomElement;
  /** Écrit par Humalis lui-même (la barre d'une réunion, la sonnerie d'un appel) : son nom ne se mêle pas à ceux de la page. */
  interne?: true;
  contenu: Expression;
  styles: Style[];
  /** Niveau explicite d'un sous-titre, entre 2 et 6. */
  niveau?: number;
  /** Le titre écrit sur la ligne d'une section (« section "Nos plats" : ») : affiché en titre de section, pas en titre de page. */
  deSection?: true;
  /** Donné par « avec nom "…" » pour viser l'élément depuis un événement. */
  nom?: string;
  /** Les classes CSS données par « avec style "…" ». */
  classes: string[];
  cible?: string;
  /** « lien … vers "https://wa.me/…?text={message}" » : les parties d'une adresse externe à trous. */
  cibleParties?: PartieChaine[];
  /** « lien "Notre site" vers site » : l'adresse lue dans une variable ou un champ de fiche (« reglage.site »). */
  cibleValeur?: Expression;
  /** « lien … vers "produit" avec id p.id » : les paramètres donnés à la page cible. */
  arguments?: ArgumentPage[];
  /** « avec ancre "desserts" » : un endroit de la page où un lien peut mener. */
  ancre?: string;
  /** « lien … vers "https://…" avec nouvel onglet ». */
  nouvelOnglet?: boolean;
  /** Les champs seulement, et seulement quand c'est écrit : la sorte et ses options. */
  sorte?: SorteChamp;
  /** « parmi ["S", "M"] » : les valeurs d'un choix ou d'une liste déroulante. */
  parmi?: Expression;
  /** « parmi ["Haute" en anglais "High" valeur "haute"] » : ce que la personne lit, dans l'ordre des valeurs de `parmi`. */
  etiquettes?: LitteralListe;
  /** « avec obligatoire » : le formulaire n'est pas envoyé sans ce champ. */
  obligatoire?: boolean;
  /** Le nom d'un avatar, avec ses {valeurs} et ses langues. */
  nomLu?: Expression;
  /** « case a cocher "…" avec interrupteur » : la même case, dessinée en glissière. */
  interrupteur?: boolean;
  /** « avec indice "…" » : le texte gris d'un champ vide. */
  indice?: string;
  /** « avec indice "Votre nom" en anglais "Your name" » : l'indice avec ses versions, seulement quand il en a. */
  indiceTexte?: LitteralChaine;
  /** « champ "Nom" avec valeur nom » : ce que le champ contient au départ. */
  valeur?: Expression;
  /** « avec minimum 1 », « avec maximum 10 » : pour un champ nombre. */
  minimum?: number;
  maximum?: number;
  /** « progression lus avec maximum serie.tomes » : un maximum lu dans une valeur (une progression seulement). */
  maximumValeur?: Expression;
  /** « avec raccourci "controle+k" » : la touche qui clique le bouton (ou met le focus dans le champ). */
  raccourci?: string;
  /** « avec annonce » : un lecteur d'écran lit ce texte quand il change. */
  annonce?: boolean;
  /** « texte m.contenu avec mise en forme » : le gras, les listes, le code et les liens écrits dans la valeur. */
  miseEnForme?: boolean;
  /** « avec desactive » (toujours) ou « avec desactive si panier est vide » : on voit le bouton, on ne peut pas cliquer. */
  desactive?: Test | true;
  /** « avec enfonce si gras » : un bouton à deux états, enfoncé quand la condition est vraie ; `true` : toujours. */
  enfonce?: Test | true;
  /** « avec style "allume" si nuit » : des classes qui ne s'appliquent que si la condition est vraie. */
  stylesSi?: { classes: string[]; si: Test }[];
  /** « fichier "Choisir" dans photo accepte images avec maximum 5 Mo » : le choix d'un fichier. */
  fichier?: ChoixFichier;
  /** « marqueur "Gombe" avec latitude … et longitude … » : où il est. */
  lieu?: LieuMarqueur;
  /** « texte "Score" en haut a gauche » : sa place dans « par-dessus la scene : » (ast-jeux.ts). */
  place?: PlaceEcran;
  ligne: number;
}

/** Ce que dit « carte "…" avec latitude … et longitude … et zoom … et tuiles "…" et attribution "…" ». */
export interface OptionsCarte {
  latitude?: Expression;
  longitude?: Expression;
  zoom?: Expression;
  /** L'adresse des tuiles d'un autre fournisseur, avec {z}, {x} et {y}. */
  tuiles?: string;
  attribution?: string;
}

/** La position d'un marqueur : latitude et longitude (obligatoires, vérifiées par l'analyse), adresse facultative. */
export interface LieuMarqueur {
  latitude?: Expression;
  longitude?: Expression;
  adresse?: Expression;
}

/** Ce que dit la ligne « fichier "…" dans photo accepte … avec maximum … ». */
export interface ChoixFichier {
  /** La variable qui reçoit le fichier choisi (ou une liste avec « plusieurs »). */
  variable: string;
  /** Les mots de « accepte » (images, audio, videos, pdf, documents), sans accent ; vide : tout fichier. */
  accepte: string[];
  /** « accepte ".cbz", ".cbr" » : des extensions au choix, telles qu'écrites (vérifiées par l'analyse). */
  extensions?: string[];
  /** « maximum 5 Mo », en octets. */
  octets?: number;
  plusieurs?: boolean;
}

/** Un paramètre donné à une page : « id p.id ». */
export interface ArgumentPage {
  nom: string;
  valeur: Expression;
}

export interface Style {
  propriete: string;
  valeur: string;
  /** « description ("Pause" si lecture sinon "Lire") », « icone ("soleil" si … sinon "lune") » : la valeur entre parenthèses. */
  expression?: Expression;
  /** Un texte avec des {variables} (`photo "{p.photo}"`) : ses parties. */
  parties?: PartieChaine[];
  /**
   * « description "Le fleuve" en anglais "The river" » : le texte avec ses
   * versions, seulement quand il en a (pour la description et la transcription).
   */
  texte?: LitteralChaine;
  /** « animation montee depuis 20 » : la distance du mouvement, en points (16 sans elle). */
  depuis?: string;
  /** « animation montee au defilement » : l'animation attend que l'élément entre à l'écran. */
  defilement?: boolean;
  /** « … au defilement et en cascade » : les enfants du bloc apparaissent l'un après l'autre. */
  cascade?: boolean;
}

export type NomAction =
  | 'afficher'
  | 'cacher'
  | 'montrer'
  | 'rediriger'
  | 'revenir'
  | 'changerTexte'
  | 'changerTheme'
  | 'viderChamp'
  | 'remplirChamp'
  | 'afficherErreur';

export interface Action {
  type: 'Action';
  action: NomAction;
  arguments: Expression[];
  /** « rediriger vers "produit" avec id p.id » : les paramètres de la page cible. */
  parametres?: ArgumentPage[];
  /** « continuer vers "admin" » : là où la personne allait avant de se connecter, sinon cette page. */
  continuer?: boolean;
  /** « afficher reussite "…" pendant 10 secondes » : ce qui suit le texte d'un message. */
  message?: SuiteMessage;
  ligne: number;
}

export interface Condition {
  type: 'Condition';
  test: Test;
  alors: Instruction[];
  sinon: Instruction[];
  ligne: number;
}

export type Operateur =
  | 'different'
  | 'egal'
  | 'equivalente'
  | 'inferieur'
  | 'superieur'
  | 'inferieurOuEgal'
  | 'superieurOuEgal'
  | 'vide'
  | 'vrai'
  | 'faux'
  | 'rien'
  /** « panier contient "Livre" », « nom contient "Liv" » (tâche 2). */
  | 'contient'
  /** « nom commence par "Awa" », « nom finit par "Mbuyi" ». */
  | 'commencePar'
  | 'finitPar'
  /** « categorie est dans ["robes", "pagnes"] » : la valeur fait partie de la liste. */
  | 'dans';

/** Une condition : une comparaison, ou plusieurs reliées par « et » et « ou » (« et » lie plus fort). */
export type Test = Comparaison | Combinaison;

/** « stock est superieur a 0 et prix est inferieur a 20000 ». */
export interface Combinaison {
  type: 'Combinaison';
  operateur: 'et' | 'ou';
  gauche: Test;
  droite: Test;
  ligne: number;
}

export interface Comparaison {
  type: 'Comparaison';
  gauche: Expression;
  /** « contact est en ligne » : l'analyse lit l'identifiant d'une fiche. */
  enLigne?: boolean;
  operateur: Operateur;
  droite?: Expression;
  /** « n'est pas vide » : le contraire, quand l'opérateur n'a pas de contraire direct. */
  negation?: boolean;
  /** « si actif : », « si non actif : » : la valeur seule, sans « est vrai » écrit. */
  seule?: true;
  ligne: number;
}

export interface Boucle {
  type: 'Boucle';
  variable: string;
  liste: Expression;
  /** « pour chaque t dans taches avec deplacement : » : chaque élément peut être pris et déplacé. */
  deplacement?: boolean;
  /** « pour chaque t dans taches avec animation : » : les lignes glissent quand la liste change. */
  animation?: boolean;
  /** « pour chaque i de 1 a n sur la carte graphique : » : chaque tour sur la carte graphique (ast-gpu.ts). */
  carteGraphique?: true;
  corps: Instruction[];
  ligne: number;
}

export type GenreEvenement =
  | 'clic'
  | 'survol'
  | 'chargement'
  | 'soumission'
  // Les interactions
  | 'touche'
  | 'saisie'
  | 'pauseSaisie'
  /** « change "Niveau" » : une case, un choix, une liste, une date ou une heure que la personne change. */
  | 'changement'
  /** « colle un fichier dans "Message" dans piece » : une image ou un fichier collé au clavier ; le corps commence par FichierColle. */
  | 'collage'
  | 'bas'
  | 'ordre'
  /** « glisse vers la gauche sur "livre" » : un geste d'un doigt (ou de la souris) sur le bloc nommé. */
  | 'glisse'
  /** « commande "Nouveau" » d'un « menu de l'application ». */
  | 'commandeMenu'
  /** « en arriere plan : » : quand le système réveille l'application. */
  | 'arrierePlan'
  /** « quand la vue web "service" change d'adresse : » : `adresse` est la nouvelle adresse. */
  | 'adresseVueWeb'
  /** « a chaque image : » : 60 fois par seconde, dans une page qui a une scène (ast-jeux.ts). */
  | 'image'
  /** « quand l'utilisateur touche "terrain" : » : un doigt (ou la souris) se pose sur la scène. */
  | 'toucheScene'
  /** « quand un evenement "tour" arrive : » : un événement du salon (salons.ts) ; `cible` est son nom. */
  | 'evenementSalon'
  /** « quand la fenetre "Ajouter une clé" se ferme : » : après chaque fermeture, quelle qu'en soit la façon ; `cible` est son titre. */
  | 'fermetureFenetre';

export interface Evenement {
  type: 'Evenement';
  /** Écrit par Humalis lui-même : il ne vise que des éléments internes, et un clic de la page ne vise jamais ceux-ci. */
  interne?: true;
  /** « menu de l'application "Fichier" » : le menu et le titre de la commande. */
  menuApplication?: string;
  titreCommande?: string;
  genre: GenreEvenement;
  cible?: string;
  /** « appuie sur "controle+k" » : les touches, telles qu'elles sont écrites. */
  touches?: string;
  /** « glisse vers la gauche » : le sens du geste. */
  sens?: 'gauche' | 'droite' | 'haut' | 'bas';
  /** « arrete d'ecrire dans "x" apres 500 millisecondes ». */
  duree?: Duree;
  /** « arrive en bas de "x" tant que il_reste est vrai ». */
  tantQue?: Comparaison;
  /** « avec bouton "Voir plus" » ; null : « sans bouton ». */
  bouton?: string | null;
  /** « quand l'ordre de taches change » : la variable de liste. */
  variable?: string;
  corps: Instruction[];
  ligne: number;
}

/** « non ouvert », « role est dans ["gerant", "direction"] » : une condition qui vaut vrai ou faux. */
export interface TestValeur {
  type: 'TestValeur';
  test: Test;
  ligne: number;
}

export type Expression =
  | import('./salons.js').ValeurSalon
  | import('./voix.js').ValeurVoix
  | AppelMethode
  | CetteFiche
  | EmballageRole
  | TestValeur
  | LitteralChaine
  | LitteralNombre
  | LitteralMesure
  | CanalVide
  | LitteralBooleen
  | LitteralListe
  | ReferenceVariable
  | ReferenceChamp
  | Calcul
  | Compte
  | AccesChamp
  | EtatUtilisateur
  | EtatRequete
  | ErreurRequete
  | LitteralFiche
  | Appel
  | Agregat
  | Arrondi
  | Hasard
  | DateDuJour
  | DateDecalee
  | JoursEntre
  | Filtre
  | Tri
  | Groupement
  | import('./tableaux.js').OperationTableau
  | import('./optim.js').OperationOptim
  | import('./optim.js').SommeOptim
  | import('./optim.js').AccesDecisionOptim
  | import('./symbolique.js').OperationSymbolique
  | Premier
  | Premiers
  | ElementDe
  | ListeRepetee
  | OperationNombre
  | OperationGeneraliste
  | FonctionAnonyme
  | ListeAvecFonction
  | OperationSysteme
  | OperationTexte
  | Remplacement
  | MouvementReduit
  | JetonVerification
  | AdresseSource
  | ThemeSombre
  | ThemeAutomatique
  | HorsLigne
  | DerniereLecture
  | LangueAutomatique
  | VarianteExperience
  | Rien
  | ValeurAuChoix
  | ValeurDeSecours
  | TableLue
  | TexteServeur
  | Horodatage
  | TexteCoupe
  | FichierTexte
  | Intervalle
  | TexteAvant
  | ValeurJeu
  | SurCarteGraphique
  | ValeurBroche
  | ValeurRos
  | ListeBornee
  | PlusProches
  | AppelPilote;

/** « de 1 a 3 » dans « pour chaque n de 1 a 3 : » : les entiers de 1 à 3. */
export interface Intervalle {
  type: 'Intervalle';
  debut: Expression;
  fin: Expression;
  ligne: number;
}

/** « resume avant "(Source:" » : le texte avant le repère, ou tout le texte (serveur). */
export interface TexteAvant {
  type: 'TexteAvant';
  valeur: Expression;
  repere: Expression;
  ligne: number;
}

/** « "termine" si m.status est "FINISHED" sinon "en_cours" » (serveur). */
export interface ValeurAuChoix {
  type: 'ValeurAuChoix';
  alors: Expression;
  test: Test;
  sinon: Expression;
  ligne: number;
}

/** « m.volumes sinon 0 » : la valeur, ou la seconde si elle est absente, nulle ou vide (serveur). */
export interface ValeurDeSecours {
  type: 'ValeurDeSecours';
  valeur: Expression;
  secours: Expression;
  ligne: number;
}

/** « statuts de m.status » : la ligne d'une table du serveur (rien si la clé n'y est pas ; une liste se traduit élément par élément). */
export interface TableLue {
  type: 'TableLue';
  table: string;
  cle: Expression;
  ligne: number;
}

/** « sans balises de m.description », « simplifie de m.title.romaji » (serveur). */
export interface TexteServeur {
  type: 'TexteServeur';
  operation: 'sansBalises' | 'simplifie';
  valeur: Expression;
  ligne: number;
}

/** « jour de l'horodatage p.airingAt » (« 2026-11-28 »), « heure de l'horodatage p.airingAt » (« 21:30 »), au fuseau du serveur. */
export interface Horodatage {
  type: 'Horodatage';
  partie: 'jour' | 'heure';
  valeur: Expression;
  ligne: number;
}

/** « resume coupe a 2000 caracteres » : au plus N caractères, « … » compris (serveur). */
export interface TexteCoupe {
  type: 'TexteCoupe';
  valeur: Expression;
  longueur: number;
  ligne: number;
}

/** « le fichier "requetes/catalogue.graphql" » : un texte du projet, lu tel quel à la compilation (serveur). */
export interface FichierTexte {
  type: 'FichierTexte';
  chemin: string;
  /** Rempli par la compilation du projet (fichiers.ts). */
  contenu?: string;
  ligne: number;
}

/** « majuscules de nom », « minuscules de nom », « longueur de nom ». */
export interface OperationTexte {
  type: 'OperationTexte';
  operation: 'majuscules' | 'minuscules' | 'longueur' | 'initiales';
  valeur: Expression;
  ligne: number;
}

/** « remplacer "a" par "b" dans nom ». */
export interface Remplacement {
  type: 'Remplacement';
  cherche: Expression;
  remplace: Expression;
  dans: Expression;
  ligne: number;
}

/** « produits dont prix est inferieur a 20000 » : les éléments qui vérifient la condition. */
export interface Filtre {
  type: 'Filtre';
  liste: Expression;
  /** La condition, où les noms des champs désignent ceux de chaque élément. */
  test: Test;
  ligne: number;
}

/** « trier produits par prix [decroissant] », « trier notes ». */
/** « grouper produits par categorie » : un groupe par valeur du champ, avec « nom » et « elements ». */
export interface Groupement {
  type: 'Groupement';
  liste: Expression;
  champ: string;
  ligne: number;
}

export interface Tri {
  type: 'Tri';
  liste: Expression;
  champ?: string;
  decroissant: boolean;
  /** « trier ventes par region puis par prix decroissant » : les clés suivantes, dans l'ordre (tableaux de données). */
  puis?: { champ: string; decroissant: boolean }[];
  ligne: number;
}

/** « premier de produits [dont …] » : le premier élément, ou rien. */
export interface Premier {
  type: 'Premier';
  liste: Expression;
  ligne: number;
}

/** « les 4 premiers de produits ». */
export interface Premiers {
  type: 'Premiers';
  nombre: Expression;
  liste: Expression;
  ligne: number;
}

/** « element 3 de nombres » : l'élément à cette position (le premier est l'élément 1). */
export interface ElementDe {
  type: 'ElementDe';
  position: Expression;
  liste: Expression;
  ligne: number;
}

/** « liste de 10 fois 0 » : une liste de n fois la même valeur. */
export interface ListeRepetee {
  type: 'ListeRepetee';
  nombre: Expression;
  valeur: Expression;
  ligne: number;
}

/** « racine de x », « reste de a par b » (le signe suit celui de a), « quotient de a par b » (la division entière). */
export interface OperationNombre {
  type: 'OperationNombre';
  operation: 'racine' | 'reste' | 'quotient';
  valeur: Expression;
  /** Le diviseur de « reste » et « quotient ». */
  diviseur?: Expression;
  ligne: number;
}

/**
 * Le texte, le JSON et les dictionnaires (Humalis généraliste). Les arguments, dans l'ordre :
 * - « decouper t par "," » : [t, ","] → une liste de textes ; « joindre l avec ", " » : [l, ", "] → un texte ;
 * - « caractere 3 de t » : [t, 3] ; « caracteres 2 a 5 de t » : [t, 2, 5] (positions à partir de 1) ;
 * - « place de "x" dans t » : ["x", t] → sa position, 0 s'il n'y est pas ;
 * - « sans espaces de t » : [t] ; « en nombre de "42" » : ["42"] ;
 * - « lire json t » : [t] → la valeur ; « en json de v » : [v] → le texte ;
 * - « dictionnaire vide » : [] ; « valeur de cle dans d » : [cle, d] (rien si absente) ; « cles de d » : [d] ;
 *   « d a la cle k » (dans une condition) : [k, d] → vrai ou faux.
 */
export interface OperationGeneraliste {
  type: 'OperationGeneraliste';
  operation: OperationGeneralisteNom;
  arguments: Expression[];
  ligne: number;
}

export type OperationGeneralisteNom =
  | 'enDecimal' | 'additionDecimale' | 'soustractionDecimale' | 'produitDecimal' | 'divisionDecimale' | 'comparerDecimaux'
  | 'trierDecimaux' | 'agregatDecimal' | 'comparerOctets' | 'comparerDates'
  | 'formaterDecimal' | 'decimalDuServeur' | 'octetsDuServeur' | 'octetsDe' | 'texteDesOctets' | 'compterOctets' | 'elementOctets'
  | import('./persistance.js').OperationPersistance
  | 'decouper' | 'joindre' | 'caracteres' | 'place' | 'sansEspaces' | 'enNombre'
  | 'lireJson' | 'enJson'
  | 'lireXml' | 'creerXml' | 'nomXml' | 'texteXml' | 'enfantsXml' | 'enfantsXmlNom' | 'premierEnfantXml'
  | 'attributXml' | 'aAttributXml' | 'ajouterXml' | 'enXml' | 'compresserOctets' | 'decompresserOctets'
  | 'dictionnaireVide' | 'valeurDans' | 'cles' | 'aLaCle'
  // Les nombres : « puissance de a par b », « valeur absolue de x », « arrondi inferieur de x »… ; « hasard entre … avec la graine g ».
  | 'puissance' | 'valeurAbsolue' | 'arrondiInferieur' | 'arrondiSuperieur' | 'sinus' | 'cosinus' | 'pi' | 'hasardGraine'
  // Les dates : « annee de d », « mois de d », « jour du mois de d », « jour de la semaine de d ».
  | 'annee' | 'mois' | 'jourDuMois' | 'jourDeLaSemaine'
  | 'heureLocale' | 'heureDansFuseau' | 'fuseauHoraire' | 'dateEtHeure'
  // Les ensembles : « ensemble vide », « ensemble de l », « union de a et b », « intersection de a et b », « difference de a et b ».
  | 'ensembleVide' | 'ensembleDe' | 'union' | 'intersection' | 'difference'
  // « logarithme de x », « exponentielle de x », « tangente de x », « mediane de l », « ecart type de l »,
  // « inverse de l », « sans doublons de l », « elements 2 a 4 de l », « empreinte de t »,
  // « identifiant unique », « en base64 de t », « depuis base64 de t », « lire csv t », « en csv de l ».
  | 'logarithme' | 'exponentielle' | 'tangente' | 'mediane' | 'ecartType' | 'inverse' | 'sansDoublons' | 'tranche'
  | 'empreinte' | 'identifiantUnique' | 'enBase64' | 'depuisBase64' | 'enHexadecimal' | 'lireCsv' | 'enCsv'
  // Les matrices : « matrice [[1, 2], [3, 4]] », « a fois b », « transposee de a », « determinant de a »,
  // « matrice inverse de a », « identite de 3 », « produit scalaire de u et v », « element 1, 2 de a » ; « a + b »,
  // « a - b » et « 2 * a » sur des matrices deviennent additionMatrices, soustractionMatrices et echelleMatrice.
  | 'matrice' | 'produitMatrices' | 'additionMatrices' | 'soustractionMatrices' | 'echelleMatrice' | 'transposee' | 'determinant'
  | 'inverseMatrice' | 'identite' | 'produitScalaire' | 'elementMatrice'
  // Algèbre linéaire avancée : « resoudre systeme a et b », « valeurs propres de m », « vecteurs propres de m »,
  // « decomposition lu|qr|cholesky|svd de m ».
  | 'resoudreSysteme' | 'valeursPropres' | 'vecteursPropres'
  | 'decompositionLu' | 'decompositionQr' | 'decompositionCholesky' | 'decompositionSvd'
  // Statistiques avancées : « variance de l », « ecart type echantillon de l », « quantile q de l »,
  // « correlation de u et v », « covariance de u et v », « regression lineaire de u et v », « test de student de u et v ».
  | 'variance' | 'ecartTypeEchantillon' | 'quantile' | 'correlation' | 'covariance' | 'regressionLineaire' | 'testStudent'
  // Transformée de Fourier : « transformee de fourier de signal », « spectre de signal », « transformee inverse de fourier de spectre ».
  | 'transformeeFourier' | 'spectre' | 'transformeeInverseFourier'
  // Équations différentielles ordinaires : « resoudre equation differentielle f depuis y0 de t0 a t1 avec pas h [methode raide] ».
  | 'resoudreEdo'
  // Les motifs : « t correspond au motif "…" », « trouver le motif "…" dans t », « remplacer le motif "…" par "…" dans t ».
  | 'correspond' | 'trouverMotif' | 'remplacerMotif'
  // Les nombres du matériel, sur 32 bits sans signe : « a et binaire b », « a ou binaire b »,
  // « a ou exclusif b », « non binaire a », « a decale de n a gauche », « … a droite », « bit n de a » (un booléen),
  // « entier de l 1 a 2, poids fort d'abord[, signe] » (arguments : liste, début, fin, poids fort, signe).
  | 'etBinaire' | 'ouBinaire' | 'ouExclusif' | 'nonBinaire' | 'decalageGauche' | 'decalageDroite' | 'bit' | 'entierDeOctets'
  // La vision : gris, redimensionnement, flou, bords, taches, lignes, codes QR, pixel, dimensions,
  // plus grande, marqueurs (ArUco/AprilTag), objets (ONNX), mouvement (flux optique).
  | 'visionGris' | 'visionRedimensionner' | 'visionFlou' | 'visionBords' | 'visionTaches'
  | 'visionLignes' | 'visionCodesQr' | 'visionPixel' | 'visionLargeur' | 'visionHauteur' | 'plusGrandeDe'
  | 'visionMarqueurs' | 'visionObjets' | 'visionMouvement';

/** « moyenne de notes », « somme de panier.prix », « minimum de … », « maximum de … ». */
export interface Agregat {
  type: 'Agregat';
  operation: 'moyenne' | 'somme' | 'minimum' | 'maximum';
  liste: Expression;
  ligne: number;
}

/** « arrondi de x », « arrondi de x a 2 chiffres ». */
export interface Arrondi {
  type: 'Arrondi';
  valeur: Expression;
  chiffres?: number;
  ligne: number;
}

/** « hasard entre 1 et 6 » : un nombre entier au hasard, bornes comprises. */
/** « aujourd'hui » (la date du jour) ou « maintenant » (l'instant présent). */
export interface DateDuJour {
  type: 'DateDuJour';
  maintenant: boolean;
  ligne: number;
}

/** Des jours, des semaines ou des mois donnent un jour ; des heures ou des minutes, un moment précis (sur le serveur). */
export type UniteDeDate = 'jours' | 'semaines' | 'mois' | 'heures' | 'minutes';

/** « aujourd'hui plus 3 jours », « livraison moins 1 semaine », « maintenant moins 1 heure ». */
export interface DateDecalee {
  type: 'DateDecalee';
  date: Expression;
  nombre: Expression;
  unite: UniteDeDate;
  /** 1 pour « plus », -1 pour « moins ». */
  signe: 1 | -1;
  ligne: number;
}

/** « jours entre debut et fin » : un nombre de jours. */
export interface JoursEntre {
  type: 'JoursEntre';
  debut: Expression;
  fin: Expression;
  ligne: number;
}

export interface Hasard {
  type: 'Hasard';
  minimum: Expression;
  maximum: Expression;
  ligne: number;
}

/** « fiche avec nom "Livre" et prix 12 » : une fiche, lue par « livre.prix ». */
export interface LitteralFiche {
  type: 'Fiche';
  tuple?: true;
  champs: { nom: string; valeur: Expression; ligne: number }[];
  /** « point avec x 3 et y 4 » : une fiche du type déclaré « point », dont l'analyse vérifie chaque champ. */
  modele?: string;
  ligne: number;
}

/** « rien » : pas encore de valeur (un produit pas encore lu sur le serveur). */
export interface Rien {
  type: 'Rien';
  ligne: number;
}

/** « jeton = verification humaine » : le jeton que le contrôle anti-robots de la page a donné (vide sans contrôle fait). */
/** « adresse de la source "atelier" » : l'adresse de base de la source, telle que réglée pour la construction. */
export interface AdresseSource {
  type: 'AdresseSource';
  source: string;
  ligne: number;
}

export interface JetonVerification {
  type: 'JetonVerification';
  ligne: number;
}

/** « mouvement est reduit » : la personne a demandé à son système de réduire les animations. */
export interface MouvementReduit {
  type: 'MouvementReduit';
  ligne: number;
}

/** « theme est sombre » : le thème affiché (choix du visiteur ou du projet, sinon le système) est sombre. */
export interface ThemeSombre {
  type: 'ThemeSombre';
  ligne: number;
}

/** « l'experience "connexion" » : le nom de la variante tirée pour cette personne (src/parser/experiences.ts). */
export interface VarianteExperience {
  type: 'VarianteExperience';
  nom: string;
  ligne: number;
}

/** « compter la reussite de l'experience "connexion" » : la personne a réussi (une fois par personne). */
export interface CompterReussite {
  type: 'CompterReussite';
  nom: string;
  ligne: number;
}

/**
 * « experience "connexion" : » et ses variantes, ou « experience "connexion" entre "a" et "b" ». Les poids sont en
 * pourcentage ; `gagnante` finit le test ; `source` relie l'expérience à une API écrite ailleurs.
 */
export interface Experience {
  type: 'Experience';
  nom: string;
  variantes: { nom: string; poids: number; ligne: number }[];
  gagnante?: { nom: string; ligne: number };
  source?: { nom: string; ligne: number };
  ligne: number;
}

/** « si hors ligne » : le serveur n'est plus atteint, et la page montre ce qui est gardé. */
export interface HorsLigne {
  type: 'HorsLigne';
  ligne: number;
}

/** « derniere lecture » : l'instant de la dernière lecture réussie du serveur ; rien s'il n'a jamais répondu. */
export interface DerniereLecture {
  type: 'DerniereLecture';
  ligne: number;
}

/** « theme est automatique » : le thème suit celui du système (ni le visiteur ni le projet n'en a fixé un). */
export interface ThemeAutomatique {
  type: 'ThemeAutomatique';
  ligne: number;
}

/** « langue est automatique » : la personne n'a pas choisi, la langue suit celle de l'appareil. */
export interface LangueAutomatique {
  type: 'LangueAutomatique';
  ligne: number;
}

/** « utilisateur est connecte » (ou « admin ») : vrai ou faux, lu sur la session du serveur. */
export interface EtatUtilisateur {
  type: 'EtatUtilisateur';
  etat: 'connecte' | 'admin' | `role:${string}`;
  ligne: number;
}

/** « recharger produits » : relance la requête qui remplit la variable, sans le cache. */
export interface Rechargement {
  type: 'Rechargement';
  variable: string;
  ligne: number;
}

/** « relire la page » : le chargement de la page ouverte se refait, avec des réponses neuves. */
export interface RelecturePage {
  type: 'RelecturePage';
  ligne: number;
}

/** « produits est en chargement », « est en erreur », « est introuvable » : l'état de la requête d'une variable. */
export interface EtatRequete {
  type: 'EtatRequete';
  variable: string;
  etat: 'chargement' | 'erreur' | 'introuvable';
  ligne: number;
}

/** « erreur de produits » : le message de la dernière requête refusée (un texte). */
export interface ErreurRequete {
  type: 'ErreurRequete';
  variable: string;
  ligne: number;
}

/** « p.prix » : le champ d'une donnée. */
export interface AccesChamp {
  type: 'AccesChamp';
  objet: Expression;
  champ: string;
  ligne: number;
}

export type OperateurCalcul = '+' | '-' | '*' | '/';

/** « prix * 2 + livraison ». */
export interface Calcul {
  type: 'Calcul';
  operateur: OperateurCalcul;
  gauche: Expression;
  droite: Expression;
  ligne: number;
}

/** « nombre de panier » : le nombre d'éléments d'une liste. */
export interface Compte {
  type: 'Compte';
  liste: Expression;
  ligne: number;
}

export interface LitteralChaine {
  type: 'Chaine';
  parties: PartieChaine[];
  /** « "Bienvenue" en anglais "Welcome" » : les versions écrites à côté, dans l'ordre. */
  versions?: VersionChaine[];
  /** « "GitHub" sans traduction » : le même texte dans toutes les langues, sans avertissement. */
  sansTraduction?: boolean;
  ligne: number;
}

/** « en anglais "Welcome" » : une version du texte dans une autre langue. */
export interface VersionChaine {
  /** Le mot de la langue, sans accent (« anglais »). */
  langue: string;
  parties: PartieChaine[];
  ligne: number;
}

/** « langues : » puis une langue par ligne. */
export interface Langues {
  type: 'Langues';
  langues: { mot: string; ligne: number }[];
  /** « langues : francais, anglais avec adresse par langue » : chaque langue a sa propre adresse (/en/accueil). */
  adresseParLangue?: boolean;
  ligne: number;
}

/** « traductions anglais : » puis des lignes « "texte" : "version" ». */
export interface Traductions {
  type: 'Traductions';
  langue: string;
  entrees: { texte: PartieChaine[]; version: PartieChaine[]; ligne: number }[];
  ligne: number;
}

export interface LitteralNombre {
  type: 'Nombre';
  valeur: number;
  ecriture?: string;
  ligne: number;
}

/** « variable m = canal » : un canal vide, où des tâches envoient et reçoivent des valeurs. */
export interface CanalVide {
  type: 'CanalVide';
  ligne: number;
}

/** « 100 metres », « 1,5 kilogramme », « 30 degres » : un nombre écrit avec son unité. */
export interface LitteralMesure {
  type: 'Mesure';
  /** Le nombre écrit, dans l'unité écrite. */
  valeur: number;
  /** Le mot de l'unité, au singulier et sans accent : « kilometre ». */
  unite: string;
  ligne: number;
}

export interface LitteralBooleen {
  type: 'Booleen';
  valeur: boolean;
  ligne: number;
}

export interface LitteralListe {
  type: 'Liste';
  elements: Expression[];
  ligne: number;
  /** « [3,1,2] » : un nombre à virgule et des virgules collées ; l'analyse prévient (on voulait sans doute [3, 1, 2]). */
  virgulesCollees?: true;
}

export interface ReferenceVariable {
  type: 'Reference';
  nom: string;
  ligne: number;
}

export interface ReferenceChamp {
  type: 'Champ';
  nom: string;
  ligne: number;
}

/** Le bloc « site : » en haut du fichier. */
export interface Site {
  type: 'Site';
  nom?: string;
  version?: string;
  numero?: number;
  description?: string;
  /** L'image de partage, chemin du projet (« ./partage/boutique.jpg ») ou adresse https. */
  image?: string;
  /** L'icône du site : un SVG, ou un PNG carré. */
  logo?: string;
  /** « logo "./Boutique.icon" sur macos » : un document d'Icon Composer, l'icône du Mac en plusieurs versions. */
  logoMac?: string;
  adresse?: string;
  /** « indexation non » : le site est fermé aux moteurs de recherche. */
  indexation: boolean;
  /** « erreurs pendant 2 secondes » : combien de temps reste une erreur sans durée propre. */
  erreurs?: Duree;
  /** « hors ligne » (sa ligne) : un service worker garde les pages ouvertes, et le site s'installe. */
  /** « ton familier » : les phrases de Humalis tutoient. */
  ton?: { valeur: 'familier' | 'poli'; ligne: number };
  horsLigne?: number;
  /** « nom "Le Fleuve" en anglais "The River" » : le texte avec ses versions, seulement quand il en a. */
  textes?: Partial<Record<'nom' | 'description', LitteralChaine>>;
  /** La ligne de chaque réglage, pour les messages. */
  lignes: Partial<Record<'nom' | 'description' | 'image' | 'logo' | 'logoMac' | 'adresse' | 'version' | 'numero', number>>;
  ligne: number;
}

/** « apercu : » dans une page : ce que montrent l'onglet, les moteurs et les réseaux sociaux. */
export interface Apercu {
  type: 'Apercu';
  titre?: Expression;
  description?: Expression;
  image?: Expression;
  /** « indexation non » : la page est cachée aux moteurs (noindex). */
  indexation: boolean;
  ligne: number;
}

// ─── Les formes d'application spéciales ───

/** « commencer activite "livraison" ». */
export interface CommencerActivite {
  type: 'CommencerActivite';
  nom: string;
  ligne: number;
}

/** « terminer activite "livraison" ». */
export interface TerminerActivite {
  type: 'TerminerActivite';
  nom: string;
  ligne: number;
}

/** « dire "Votre solde est de {solde} €" » : la réponse d'une commande vocale. */
export interface Dire {
  type: 'Dire';
  texte: Expression;
  ligne: number;
}

/** Ce que contient une forme qui s'affiche (widget, activité en direct) : des éléments de page. */
export interface CorpsForme {
  corps: Instruction[];
}

export interface Formes {
  /** « quand une erreur arrive : » : actions exécutées avec la fiche erreur. */
  erreurArrive?: CorpsForme & { /** « jeton secret depuis l'environnement "ERREURS_CLE" » : un secret passe par le serveur, qui l'ajoute. */ jeton?: JetonSource; ligne: number };
  /** « widget "solde" avec taille petite vers "compte" : » ; « actualiser toutes les 30 minutes ». */
  widgets: (CorpsForme & { nom: string; taille?: 'petite' | 'moyenne' | 'grande'; vers?: string; actualiser?: { nombre: number; unite: 'minutes' | 'heures' }; ligne: number })[];
  /** « activite en direct "livraison" : » (titre, texte, progression). */
  activites: (CorpsForme & { nom: string; ligne: number })[];
  /** « raccourcis de l'icone : » avec « raccourci "…" vers "page" avec icone "…" ». */
  raccourcisIcone: { titre: string; page: string; icone?: string; ligne: number }[];
  /** « commande vocale "Mon solde" : » (dire …) ou « commande vocale "Commander {produit}" vers "commande" ». */
  commandesVocales: (CorpsForme & { phrase: string; parametres: string[]; vers?: string; ligne: number })[];
  /** « lancer au demarrage de l'ordinateur » (avec discret). */
  demarrage?: { discret: boolean; ligne: number };
  /** « recherche du systeme : » avec « produits avec titre nom et texte description vers "produit" ». */
  recherches: { liste: string; titre: string; texte?: string; vers: string; ligne: number }[];
  /** « tuile "Pointer" avec icone "horloge" : » puis les actions. */
  tuiles: (CorpsForme & { nom: string; icone?: string; ligne: number })[];
  /** « mini application "commander" : » avec « page "commande" ». */
  minis: { nom: string; page: string; ligne: number }[];
  /** « voiture "Livraisons" : » avec « liste livraisons avec titre adresse et texte client vers "livraison" ». */
  voitures: { nom: string; liste: string; titre: string; texte?: string; vers?: string; ligne: number }[];
  /** « menu clic droit "Envoyer à Boutique Démo" pour les fichiers ".jpg" et ".png" : » puis les actions. */
  menusClicDroit: (CorpsForme & { titre: string; extensions: string[]; ligne: number })[];
  /** « clavier "Réponses rapides" : » avec « touche "Bonjour" ecrit "…" ». */
  claviers: { nom: string; touches: { texte: string; ecrit: string; ligne: number }[]; ligne: number }[];
  /** « quand on partage vers l'application : » (partage.texte, partage.lien, partage.fichier). */
  partageRecu?: CorpsForme & { ligne: number };
  /** « quand on ouvre un fichier ".csv" ou ".pdf" : » (fichier.nom, fichier.type, fichier.contenu). */
  fichiersOuverts: (CorpsForme & { extensions: string[]; ligne: number })[];
  /** « quand l'utilisateur touche "Accepter" dans une notification : ». */
  boutonsNotification: (CorpsForme & { bouton: string; ligne: number })[];
  /** « donnee locale notes avec chiffree : » : une vraie base sur l'appareil. */
  donneesLocales: (DonneeLocaleOptions & { nom: string; ligne: number })[];
}

/** « se connecter par cle d'acces ». */
export interface OuvertureSession {
  type: 'OuvertureSession';
  reponse: Expression;
  ligne: number;
}

/** « se connecter par cle d'acces » : sans mot de passe. */
export interface ConnexionCleAcces {
  type: 'ConnexionCleAcces';
  ligne: number;
}

/** « ajouter cle d'acces » : au compte de la personne connectée. */
export interface AjoutCleAcces {
  type: 'AjoutCleAcces';
  ligne: number;
}

/**
 * « signer defi.options avec cle d'acces dans signature » : le défi d'un serveur (des options WebAuthn) signé par une clé
 * d'accès de l'appareil ; la réponse WebAuthn arrive dans la variable, pour repartir telle quelle dans un envoi.
 */
export interface SignatureDefi {
  type: 'SignatureDefi';
  options: Expression;
  resultat: string;
  ligne: number;
}

/**
 * « demander un accord a google dans accord » : sur un ordinateur, la page de Google dans le navigateur, puis ce que le serveur
 * échange : `code`, `preuve` (PKCE) et `retour` (l'adresse locale). Aucun jeton n'arrive dans l'application.
 * « … avec identifiant externes.googleClientId dans accord » : l'identifiant public donné par une API.
 */
export interface AccordGoogle {
  type: 'AccordGoogle';
  /** Sans lui, l'application le demande à son serveur Humalis (« connexion google »). */
  identifiant?: Expression;
  resultat: string;
  ligne: number;
}

/** « activer double authentification » : le code QR à scanner dans une application d'authentification. */
export interface ActivationDoubleAuthentification {
  type: 'ActivationDoubleAuthentification';
  ligne: number;
}

/* ─── L'embarqué (src/parser/embarque.ts) ───────────────────────────────── */

export type ModeBroche = 'sortie' | 'entree' | 'modulation' | 'analogique';

/** Une ligne de « branchements : » : « led sur la broche 2 en sortie ». */
export interface Branchement {
  nom: string;
  numero: number;
  mode: ModeBroche;
  /** « tiree vers le haut » (entrée). */
  tirage?: 'haut' | 'bas';
  /** « a 25 kilohertz » (modulation) : la fréquence écrite. */
  frequence?: LitteralMesure | LitteralNombre;
  /** « entre 0 et 80 % » (modulation) : les bornes du rapport, en pourcents. */
  bornes?: { min: number; max: number };
  ligne: number;
}

/** « tache regulation toutes les 10 millisecondes, priorite haute, au plus 2 millisecondes : ». */
export interface TacheCarte {
  nom: string;
  periode?: Expression;
  /** « supervision » : la tâche d'un bloc « superviser … : », au-dessus de « haute ». */
  priorite?: 'haute' | 'normale' | 'basse' | 'supervision';
  echeance?: Expression;
  memoire?: Expression;
  coeur?: number;
  corps: Instruction[];
  /** « si elle depasse : » : joué quand un tour dure plus que l'échéance. */
  depasse?: { corps: Instruction[]; ligne: number };
  ligne: number;
}

/** « quand bouton descend : » (une interruption) ou « toutes les 500 millisecondes : » (une minuterie). */
export type EvenementCarte =
  | { genre: 'interruption'; broche: string; front: 'monte' | 'descend' | 'change'; corps: Instruction[]; ligne: number }
  | { genre: 'minuterie'; periode: Expression; corps: Instruction[]; ligne: number }
  /** « quand le wifi se coupe : », « quand le wifi revient : ». */
  | { genre: 'wifi'; etat: 'coupe' | 'revient'; corps: Instruction[]; ligne: number }
  /** « recevoir commande (Twist) sur "/cmd_vel" : » et « service "arret_urgence" : » dans un nœud ROS 2. */
  | { genre: 'message'; noeud: string; nom: string; message: string; sujet: Expression; corps: Instruction[]; ligne: number }
  | { genre: 'service'; noeud: string; nom: string; corps: Instruction[]; ligne: number };

/** Un nœud ROS 2 (« noeud "base_mobile" : ») : ce qu'il déclare ; ses blocs sont des événements de la carte. */
export interface NoeudRos {
  nom: string;
  /** « parametre vitesse_max = 0,5 metres par seconde » : des variables de la carte, réglables de l'extérieur. */
  parametres: { nom: string; ligne: number }[];
  /** « variable odometrie (Odometry) » et les messages reçus : leur type. */
  messages: { nom: string; message: string; recu: boolean; ligne: number }[];
  /** « publier odometrie sur "/odom" toutes les 20 millisecondes » (la minuterie est dans les événements). */
  publications: { variable: string; sujet: Expression; ligne: number }[];
  ligne: number;
}

/** « publier odometrie sur "/odom" », « passer en etat "urgence" », « arreter les moteurs », « rendre "…" » dans un service, « changer batterie par mesure ». */
export interface ActionRos {
  type: 'ActionRos';
  operation: 'publier' | 'etat' | 'arreter' | 'rendre' | 'copier';
  /** publier : le message ; copier : la destination, puis la source. */
  noms: string[];
  /** publier : le sujet ; etat : le nom de l'état ; rendre : la réponse. */
  valeur?: Expression;
  ligne: number;
}

/** « etat » (l'état du robot) et « aucune commande depuis 500 millisecondes ». */
export interface ValeurRos {
  type: 'ValeurRos';
  lecture: 'etat' | 'aucune';
  message?: string;
  duree?: Expression;
  ligne: number;
}

export interface Micrologiciel {
  carte: string;
  corps: Instruction[];
  ligne: number;
  branchements: Branchement[];
  taches: TacheCarte[];
  evenements: EvenementCarte[];
  /** « chien de garde 2 secondes ». */
  chienDeGarde?: { duree: Expression; ligne: number };
  /** « bus i2c capteurs : … », « bus spi ecran : … », « liaison serie gps : … ». */
  bus: BusCarte[];
  /** « meteo sur le bus capteurs en bme280 » : un composant, son bus et son pilote. */
  appareils: AppareilCarte[];
  /** « messagerie "mqtts://…" : » et ses abonnements (« quand un message arrive sur "station/commandes" : »). */
  messagerie?: { adresse: Expression; abonnements: { sujet: Expression; corps: Instruction[]; ligne: number }[]; ligne: number };
  /** « bluetooth "Station" : », ses services et leurs caractéristiques. */
  bluetooth?: BluetoothCarte;
  /** « sommeil leger autorise » : la carte s'endort seule entre deux tâches. */
  sommeilLeger?: { ligne: number };
  /** Les nœuds ROS 2 et les états nommés par « passer en etat "…" ». */
  ros?: { types: Record<string, import('./messages-ros.js').MessageRos>; noeuds: NoeudRos[]; etats: string[]; superviseurs: { noeud: string; ligne: number }[] };
}

export interface BluetoothCarte {
  nom: string;
  services: { uuid: string; caracteristiques: { variable: string; uuid: string; lecture: boolean; ecriture: boolean; notification: boolean; ligne: number }[]; ligne: number }[];
  ligne: number;
}

/**
 * Le micrologiciel connecté : « se connecter au wifi reseau avec cle_reseau », « publier mesure sur "station/mesures" »,
 * « notifier temperature », « mettre a jour depuis "https://…" signee par cle_publique », « valider la mise a jour »,
 * « dormir 10 minutes », « dormir jusqu'a ce que bouton descende ».
 */
export interface ActionCarte {
  type: 'ActionCarte';
  operation: 'wifi' | 'publier' | 'notifier' | 'mettreAJour' | 'valider' | 'dormir';
  valeurs: Expression[];
  /** « notifier temperature » : la variable ; « dormir jusqu'a ce que bouton descende » : la broche. */
  nom?: string;
  front?: 'monte' | 'descend';
  ligne: number;
}

export type GenreBus = 'i2c' | 'spi' | 'serie';

/** « bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz » ; « liaison serie gps : emission 17, reception 18, a 9600 bauds ». */
export interface BusCarte {
  nom: string;
  genre: GenreBus;
  broches: { role: 'donnees' | 'horloge' | 'retour' | 'choix' | 'emission' | 'reception'; numero: number; ligne: number }[];
  /** La fréquence (I2C, SPI) ou le débit (liaison série), écrits. */
  frequence?: LitteralMesure | LitteralNombre;
  ligne: number;
}

/** « meteo sur le bus capteurs en bme280 [a l'adresse 0x77] ». */
export interface AppareilCarte {
  nom: string;
  bus: string;
  pilote: string;
  adresse?: number;
  ligne: number;
}

/** « pilote bme280 sur i2c a l'adresse 0x76 : » puis ses champs (« t1 : nombre ») et ses fonctions. */
export interface Pilote {
  nom: string;
  genre: GenreBus;
  adresse?: number;
  champs: { nom: string; type: TypeAnnote; ligne: number }[];
  fonctions: DefinitionFonction[];
  ligne: number;
}

/**
 * Une action sur un bus : « ecrire [0xF4, 0x27] sur capteurs a 0x76 », « lire 6 octets de capteurs a 0x76 au registre
 * 0xF7 dans brut », « lire une ligne de gps dans phrase », « echanger donnees avec ecran dans retour ». Sans `bus` : dans
 * un pilote, le bus et l'adresse de l'appareil (« lire 3 octets au registre 0xFA dans brut », « ecrire [0xF4, 0x27] »).
 */
export interface ActionBus {
  type: 'ActionBus';
  operation: 'ecrire' | 'lire' | 'lireLigne' | 'echanger';
  genre: GenreBus;
  bus?: string;
  adresse?: Expression;
  registre?: Expression;
  nombre?: Expression;
  valeur?: Expression;
  variable?: string;
  ligne: number;
}

/** « meteo.temperature() » : une fonction du pilote d'un appareil (une valeur, ou seule sur une ligne). */
export interface AppelPilote {
  type: 'AppelPilote';
  appareil: string;
  fonction: string;
  arguments: Expression[];
  ligne: number;
}

/** « allumer led », « eteindre led », « basculer led », « regler ventilateur a 60 % ». */
export interface ActionBroche {
  type: 'ActionBroche';
  operation: 'allumer' | 'eteindre' | 'basculer' | 'regler';
  broche: string;
  valeur?: Expression;
  /** La ligne de « branchements » de cette broche (son mode, ses bornes). */
  branchement?: Branchement;
  ligne: number;
}

/** « bouton est appuye », « bouton est haut », « bouton est bas », « tension de sonde ». */
export interface ValeurBroche {
  type: 'ValeurBroche';
  lecture: 'appuye' | 'haut' | 'bas' | 'tension';
  broche: string;
  branchement?: Branchement;
  ligne: number;
}

/** « liste de nombres de 60 au plus » : une liste vide qui ne dépassera jamais 60 éléments. */
export interface ListeBornee {
  type: 'ListeBornee';
  de: 'nombre' | 'entier' | 'booleen' | 'texte';
  unite?: string;
  borne: number;
  ligne: number;
}
