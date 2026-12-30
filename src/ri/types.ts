import type { SchemaIa } from '../analyse/ia-outils.js';
import type { BornesChamp, DonneeLocaleOptions, NiveauJournal, OperationGeneralisteNom } from '../parser/ast.js';
import type { IconeDessinee } from '../icones-svg.js';
/**
 * La représentation intermédiaire (RI) : un arbre neutre, sans aucun mot
 * de plateforme, que chaque cible (web, statique, Apple, Android, Windows, bureau, serveur) lit
 * pour produire son code. Ce sont des données pures, sérialisables en
 * JSON.
 *
 * Elle sépare ce qui est affiché (la vue, qui dépend de l'état) de ce
 * qui se passe (les gestionnaires d'événements).
 */
import type { TypeValeur } from '../analyse/types.js';
import type { GenreBloc } from '../parser/ast.js';
import type { ActionPhysiqueRI, ActionSonRI, FormeRI, SceneRI, ValeurJeuRI, VueDessusRI } from './jeux.js';
import type { ActionJouerSequenceRI, SequenceRI } from './sequences.js';

export type { ActionPhysiqueRI, ActionSonRI, FormeRI, SceneRI, ValeurJeuRI } from './jeux.js';
export type { ActionJouerSequenceRI, AnimationCibleRI, CameraPlanRI, CibleRegardRI, DeplacementCibleRI, FocalePlanRI, MiseAuPointPlanRI, MusiqueSequenceRI, PlanSequenceRI, RotationCibleRI, SequenceRI } from './sequences.js';
import type { ActionParalleleRI, ValeurGpuRI } from './gpu.js';
export type { ActionParalleleRI, ValeurGpuRI } from './gpu.js';

export type { TypeValeur };

/** Un salon du multijoueur, tel que le serveur le sert (salons.ts). */
export interface SalonRI {
  nom: string;
  max: number;
  /** Les envois par seconde (20 par défaut). */
  cadence: number;
  /** Qui peut entrer : « tous », « connecte », ou des rôles. */
  pour: string[];
  rejoint: InstructionServeurRI[];
  quitte: InstructionServeurRI[];
  pas: InstructionServeurRI[];
  /** Le pas écrit dans les données : il passe alors par une transaction. */
  pasEcrit?: true;
  /** « quand un evenement "x" arrive dans "circuit" » : ces événements ne vont qu'au serveur. */
  evenementsServeur: { nom: string; corps: InstructionServeurRI[] }[];
  /** Les noms d'événements que les pages envoient : la liste fermée qu'un client a le droit d'envoyer. */
  evenementsClients: string[];
  ligne: number;
}

/** Une IA déclarée sur l'appareil : « ia "locale" sur l'appareil … ». */
export interface IaAppareilRI {
  nom: string;
  moteur: 'systeme' | 'gguf' | 'onnx';
  modele?: string;
  repliServeur: boolean;
  ligne: number;
}

/**
 * Un agent de l'appareil : la boucle produite (JavaScript, Swift, Kotlin) lit ces réglages tels quels.
 * `systeme` et `decision` sont écrits une fois ici, pour que les trois langages disent exactement la même chose ;
 * `§NONCE§` y est remplacé, à chaque conversation, par un nonce tiré au hasard.
 */
export interface AgentAppareilRI {
  nom: string;
  ia: string;
  consignes: string;
  outils: { nom: string; parametres: { cle: string; type: 'texte' | 'nombre' | 'booleen'; schema: Record<string, unknown> }[]; rend: boolean }[];
  /** La consigne système complète : les consignes, les outils, la forme d'une décision, la règle des données. */
  systeme: string;
  /** Le schéma JSON d'une décision : un outil de la liste avec ses arguments, ou la réponse. */
  decision: Record<string, unknown>;
  maxEtapes: number;
  memoire: boolean;
  ligne: number;
}

/** Un outil déplié dans la page qui parle à un agent de l'appareil : ses paramètres sont des variables locales du corps. */
export interface OutilAgentAppareilRI {
  nom: string;
  parametres: { nom: string; cle: string; typeValeur: import('../analyse/types.js').TypeValeur }[];
  corps: Action[];
  rend: boolean;
}

/** La forme d'une réponse : le nom d'une donnée d'une source, ou la liste de cette donnée (`["avis"]`). */
export type FormeGardee = string | [string];

export interface Application {
  /** Les pages de la barre du système retirées de cette cible, qui n'a pas de barre : dites une fois à la compilation. */
  barresOtees?: { nom: string; ligne: Ecran['ligne'] }[];
  /** Le multijoueur : le serveur qui sert les salons, et leurs noms (les pages s'y connectent). */
  salons?: { serveur: string; noms: string[] };
  ecrans: Ecran[];
  /** Le CSS des blocs « style : », recopié tel quel. */
  css: string[];
  /** Les fichiers CSS séparés (« utiliser style "…" »), à copier par la commande. */
  fichiersStyle: { chemin: string; ligne: number; plateforme?: string }[];
  /** « utiliser icones "…" » : les dessins propres au projet. */
  iconesDessinees?: IconeDessinee[];
  /** « utiliser dossier "./images" » : les dossiers de médias recopiés tout entiers (lus par la commande). */
  dossiersMedias?: { chemin: string; ligne: number }[];
  /** « utiliser dessin 3d "Ocean" sur web "…" et sur apple "…" » : les dessins 3d écrits à la main (lus par la commande). */
  dessins3d?: { nom: string; web?: string; apple?: string; android?: string; windows?: string; godot?: string; /** La classe C++ pour Unreal. */ unreal?: string; composant?: true; ligne: number; contenus?: { web?: string; apple?: string; android?: string; windows?: string; godot?: string; unreal?: string; /** L'en-tête voisin (.h) de la classe C++ pour Unreal. */ unrealEntete?: string } }[];
  /** Les cartes de Tiled des jeux (« tuiles "niveau1.tmj" », « deplacer … de "niveau1.tmj" »), lues par la commande (src/ri/tuiles.ts). */
  cartesTuiles?: Record<string, import('./tuiles.js').CarteTuilesRI>;
  /** Les variables partagées entre les pages (« avec partagee »). */
  partages: Etat[];
  /** Les modules JavaScript (« utiliser module … depuis … ») et les vues natives (« utiliser composant … sur … »). */
  /** « utiliser composant » et « utiliser module » : le fichier du web (« depuis ») et les vues natives écrites à la main. */
  composantsExternes: { nom: string; /** Absent : le composant n'a que des vues natives. */ chemin?: string; ligne: number; module?: true; /** « sur apple "Carte.swift" ». */ apple?: string; /** « sur android "Carte.kt" ». */ android?: string; /** « sur windows "Carte.cs" ». */ windows?: string; /** « avec microphone "Pour écrire ce que tu dis." » : l'accès, et la raison lue par la personne. */ acces?: Partial<Record<AccesNatif, string>> }[];
  /** « paquet swift "https://…" version "1.2" ». */
  paquetsSwift?: { adresse: string; version: string; produit?: string; ligne: number }[];
  /** « paquet android "groupe:nom" version "1.2" ». */
  paquetsAndroid?: { nom: string; version: string; ligne: number }[];
  /** « paquet windows "Nom" version "1.2" ». */
  paquetsWindows?: { nom: string; version: string; ligne: number }[];
  /** Les composants ESP-IDF du micrologiciel, à version exacte. */
  paquetsCarte?: { nom: string; version: string; ligne: number }[];
  /** Les formes d'application spéciales (widget, activité en direct, tuile, clavier…). */
  formes?: FormesRI;
  /** « liens profonds "magasin" ». */
  /** « onglets de l'application : ». */
  ongletsApplication?: { titre: string; page: string; icone?: string; groupe?: string; plateformes?: string[]; ligne: number }[];
  /** « avec barre laterale "X" » : la barre du Mac est dessinée par ce module. */
  barreLaterale?: string;
  /** « onglets de l'application avec barre seulement sur les onglets » : la barre se cache sur les autres pages. */
  barreSurOngletsSeulement?: boolean;
  liensProfonds?: { schema: string; domaine?: string; ligne: number };
  /** « mises a jour depuis "https://…" » : l'adresse des nouvelles versions de l'application de bureau, sans « / » à la fin. */
  misesAJour?: { adresse: string; ligne: number };
  /** « mises a jour par le magasin » : Google Play, sur Android. */
  misesAJourMagasin?: { ligne: number };
  /** « vibration legere au toucher » : sur iPhone et Android, chaque toucher se sent sous le doigt. */
  vibrationAuToucher?: { ligne: number };
  /** « pages gardees sur l'appareil » : les pages chargées d'avance (dans l'ordre) et celles dont rien ne reste. */
  pagesGardees?: { preparer: string[]; jamais: string[]; relireApres?: number; ligne: number };
  /** Les pages de « preparer », sans écran : leurs seules lectures, sur des copies des variables (src/ri/lectures-gardees.ts). */
  preparations?: { page: string; actions: Action[] }[];
  /** « … hors ligne » vers une source : la forme des fiches, et les seules adresses qui partent de la file (src/ri/envois-gardes.ts). */
  envoisGardes?: { formes: Record<string, Record<string, FormeGardee>>; permis: { source: string; methode: string; adresse: string }[] };
  /** Les composants écrits en Humalis : des écrans qui reçoivent des paramètres. */
  composants: ComposantHumalis[];
  /** Les serveurs : données, routes et droits. */
  serveurs: ServeurRI[];
  /** Les IA déclarées sur l'appareil. */
  iasAppareil?: IaAppareilRI[];
  /** Les agents déclarés en haut du fichier, qui tournent sur l'appareil. */
  agentsAppareil?: AgentAppareilRI[];
  /** Les schémas JSON des « comme <type|donnee> » utilisés avec une IA sur l'appareil. */
  schemasIaAppareil?: Record<string, SchemaIa>;
  /** Les API existantes que les pages appellent (« source "…" : »). */
  sources: SourceRI[];
  /** Les « experience "…" » du fichier (src/ri/experiences.ts) ; absent sans expérience. */
  experiences?: ExperienceRI[];
  /** Les fonctions écrites en haut du fichier : des calculs réutilisables. */
  fonctions: FonctionRI[];
  /** « programme : » : ce que fait le programme en ligne de commande (cible « programme »). « arguments » y est une variable. */
  programme?: { corps: Action[]; ligne: number };
  /** « micrologiciel pour "esp32-s3" : » : le micrologiciel d'une carte (cible « carte »). */
  micrologiciel?: MicrologicielRI;
  /** « robot "base" : » et « monde "salle" : » : pour la simulation, tels que lus (en unités du système international). */
  robots?: import('../parser/ast-robots.js').Robot[];
  mondes?: import('../parser/ast-robots.js').Monde[];
  /** « pilote bme280 sur i2c … » : les pilotes de composants, avec leurs champs et leurs fonctions. */
  pilotes?: PiloteRI[];
  /**
   * « test "double" : » : les essais de fonctions, lancés par « humalis tester » avec Node. `attendu` : la valeur
   * attendue (« vaut ») ; `refus` : le message d'erreur attendu (« refuse »).
   */
  essais?: { nom: string; ligne: number; verifications: { ligne: number; valeur: Valeur; attendu?: Valeur; refus?: string }[] }[];
  /** Le bloc « theme : » (absent si le programme n'en a pas). */
  theme?: ThemeRI;
  /** Le bloc « site : » : la déclaration « je publie » (absent sinon, et rien ne change). */
  site?: SiteRI;
  /**
   * Le bloc « langues : » : la première est celle des textes écrits. Absent
   * sans bloc (ou avec une seule langue) : le code produit ne change pas.
   */
  langues?: LangueRI[];
  /** « style "carte" : » : les styles écrits en Humalis, en déclarations CSS ; leur CSS est aussi dans `css`, en dernier. */
  stylesHumalis?: { nom: string; declarations: [string, string][] }[];
  /** « avec adresse par langue » : la langue se lit dans l'adresse (/en/accueil), une page par langue pour les moteurs de recherche. */
  adresseParLangue?: boolean;
  /** La ligne de « avec adresse par langue », pour situer ce que la commande en dit (« --adresse » manquant). */
  ligneAdresseParLangue?: number;
  /** « entete : » et « pied : » : communs à toutes les pages qui ne s'en passent pas. */
  disposition?: { entete?: DispositionRI; pied?: DispositionRI; barre?: DispositionRI };
  /** « ouverture pendant … : » : son écran, joué une fois au lancement, et sa durée en millisecondes. */
  ouverture?: DispositionRI & { duree: number };
}

/** Une phrase de conversation en direct, de son ou de fil. `parler` porte la source, l'adresse, les valeurs et la variable qui suit l'appel. */
export type ActionVoixRI =
  | { type: 'voix'; operation: 'parler'; source: string; adresse: string; morceaux?: MorceauAdresseRI[]; parametres: { cle: string; valeur: Valeur }[]; variable: string; partout?: true;
      /** « activite en direct "appel" », du nom de la variable d'un appel « partout » : elle dure ce que dure l'appel. */
      activite?: string }
  /** « ecrire champ "Message" pendant l'appel » : l'IA répond à voix haute. */
  | { type: 'voix'; operation: 'ecrire'; texte: Valeur }
  | { type: 'voix'; operation: 'raccrocher' | 'couperMicro' | 'activerMicro' | 'couperParole' | 'arreterSons' | 'arreterEnregistrement' | 'annulerEnregistrement' | 'arreterReponse' }
  /** « arreter la dictee » ; `attendre` : la suite attend que le micro soit rendu (src/ri/micro.ts). */
  | { type: 'voix'; operation: 'arreterDictee'; attendre?: true }
  /** « dicter dans champ "Message" » : l'identifiant du champ, ou la variable ; la langue par son code ; « sinon en ligne ». */
  | { type: 'voix'; operation: 'dicter'; champ?: string; variable?: string; langue: string; suitLaLangue?: true; enLigne?: true; apresConversation?: true }
  | { type: 'voix'; operation: 'basDuFil'; fil: string };

/** Une API existante : ce que le code produit doit savoir pour l'appeler. Un jeton secret n'y figure jamais. */
export interface SourceRI {
  nom: string;
  adresse: string;
  /** Les cookies de session et le jeton CSRF des packs voyagent avec les appels. */
  session: boolean;
  enveloppe?: string;
  erreurDans?: string;
  entetes: { nom: string; valeur: string }[];
  /** « jeton secret depuis l'environnement "NOM" » : les pages passent par la passerelle du serveur, qui seul lit le secret. */
  passerelle?: boolean;
  /** Un jeton public : sa valeur part dans le code envoyé au client. */
  jetonPublic?: { valeur: string; place: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string } };
  /** Secondes. */
  cache?: number;
  essais?: number;
  delai?: number;
  /** Les formes de réponse déclarées (comme les données d'un serveur). */
  donnees: { nom: string; champs: { nom: string; type: TypeChamp; /** Son nom dans l'API, quand ce n'est pas le même (« depuis "le" »). */ depuis?: string }[] }[];
  /** Vrai quand au moins une route de cette source annonce « et rend un son / une image / un fichier ». */
  avecRend?: true;
}

/** Un « {…} » d'un texte : la valeur lue, et comment l'écrire en français. */
export interface PartieVariable {
  variable: string;
  /** « {nombre de panier} » : un calcul ; `variable` garde alors ce qui est écrit. */
  expression?: Valeur;
  format?: 'nombre' | 'date' | 'depuis' | 'dateLongue' | 'lettres' | 'FC' | 'EUR' | 'USD' | 'Ko' | 'Mo';
  /** « avec majuscule » : la première lettre du résultat. */
  majuscule?: boolean;
  pluriel?: string;
  /** Un vrai ou faux (même le champ d'une fiche lue sur le serveur) : « vrai » ou « faux », sur toutes les cibles. */
  booleen?: true;
}

/** « fonction remise avec prix et taux : » ; le type des paramètres vient des appels. */
export interface FonctionRI {
  nom: string;
  /** `ouRien` : « (client ou rien) », la valeur reçue peut manquer. */
  parametres: { nom: string; type: TypeValeur; ouRien?: true }[];
  retour: TypeValeur;
  /** « rend client ou rien » : la fonction peut rendre rien. */
  retourOuRien?: true;
  /** Elle attend (un canal, une tâche, une durée) : dans le programme, « async », et ses appels attendus. */
  attend?: true;
  /** « rend suite de … » : elle produit ses valeurs une à une (« produire ») ; JavaScript : « function* ». */
  suite?: true;
  corps: Action[];
  /** « utiliser bibliotheque "m" : fonction … depuis "cbrt" » : une fonction C (la cible C seulement) ; `rendVide` : sans « rend ». */
  calculNatif?: import('../parser/calcul-natif.js').CalculNatif;
  externe?: NonNullable<import('../parser/ast.js').DefinitionFonction['externe']> & { rendVide?: true };
  ligne: number;
}

/** L'en-tête ou le pied de page commun : un écran sans paramètre, et les réglages de son bloc. */
export interface DispositionRI {
  ecran: ComposantHumalis;
  options: Option[];
  /** Les classes CSS (« avec style "…" »). */
  classes: string[];
}

/** Les couleurs, les polices et le mode du projet (bloc « theme : »). */
export interface ThemeRI {
  /** Chaque couleur nommée, avec son « encre » (la couleur du texte lisible dessus) dans les deux modes. */
  couleurs: { nom: string; clair: string; sombre: string; encreClair: string; encreSombre: string }[];
  /** « couleur fond clair "…" sombre "…" » : le fond de toutes les pages ; absent, celui de chaque plateforme. */
  page?: { clair: string; sombre: string };
  /** « couleur texte clair "…" sombre "…" » : l'encre (le texte) de toutes les pages. */
  encre?: { clair: string; sombre: string };
  /** Sans `role` : une police en plus, que le CSS nomme. `graisse` : celle de ce fichier (400 sans rien). */
  polices: { role?: 'titres' | 'texte' | 'code'; nom: string; graisse?: number; fichier?: string }[];
  /** Le mode au départ : « automatique » suit le système. */
  mode: 'automatique' | 'clair' | 'sombre';
  largeur: 'etroite' | 'normale' | 'large' | 'pleine';
}

/** « role:directeur,parent » : des rôles déclarés dans le serveur ; un admin passe toujours. */
export type QuiPeut = 'tout_le_monde' | 'connecte' | 'admin' | `role:${string}`;

export type TypeChamp =
  /** « photo : image » : un texte (l'image réduite par la page), vérifié comme une image par le serveur. */
  | { genre: 'texte'; image?: true }
  | { genre: 'decimal' }
  | { genre: 'octets' }
  | { genre: 'nombre' }
  | { genre: 'booleen' }
  | { genre: 'date' }
  /** Dans une source : des clés choisies par l'API. */
  | { genre: 'dictionnaire' }
  | { genre: 'liste'; de: TypeChamp }
  | { genre: 'fiche'; champs: { nom: string; type: TypeChamp }[]; tuple: true }
  | { genre: 'donnee'; nom: string }
  /**
   * « fichier : fichier accepte ".cbz", ".pdf" avec maximum 500 Mo » : un fichier reçu et rangé par le serveur (disque ou
   * stockage objet). `accepte` : les familles (images, pdf…) ; `extensions` : avec leur point ; `octets` : le maximum,
   * toujours présent une fois l'analyse passée. La fiche garde { nom, type, taille, cle } ; la page lit { nom, type, taille, adresse }.
   */
  | { genre: 'fichier'; accepte: string[]; extensions: string[]; octets?: number };

/** Un e-mail après une création : les textes sont en morceaux, un morceau « champ » vient de la fiche. */
export interface EnvoiEmailRI {
  destinataire: { genre: 'admins' } | { genre: 'adresse'; adresse: string } | { genre: 'champ'; champ: string };
  sujet: MorceauEmail[];
  texte: MorceauEmail[];
}
/** Une valeur écrite dans le serveur, ou la date du jour (l'instant, avec « maintenant ») au moment de la création. */
export type ValeurFixeRI = { genre: 'valeur'; valeur: string | number | boolean } | { genre: 'aujourdhui' } | { genre: 'maintenant' };
export type ValeurLieeRI = ValeurFixeRI | { genre: 'champ'; champ: string };

/** Ce que le serveur décide d'un champ ; les noms sont ceux du programme. */
export type RegleChampRI =
  | { genre: 'depart'; valeur: ValeurFixeRI; paiement?: true }
  /** « par defaut "aucune" » : la valeur quand le client ne l'envoie pas. */
  | { genre: 'defaut'; valeur: ValeurFixeRI }
  | { genre: 'site' }
  | { genre: 'nombreDe'; liste: string }
  | { genre: 'somme'; prix: string; donnee: string; liste: string; plus?: string }
  | { genre: 'auPlus'; prix: string; donnee: string; par: string }
  | { genre: 'groupe' }
  /** « seul son auteur peut … » : le compte qui a créé la fiche, rempli par le serveur seul. */
  | { genre: 'auteur' };

export type OperandeRI = { genre: 'fiche'; champ: string } | { genre: 'utilisateur'; champ: string } | { genre: 'valeur'; valeur: string | number | boolean };
export interface ConditionRegleRI {
  qui: QuiPeut;
  gauche: OperandeRI;
  dans: boolean;
  droite: OperandeRI;
}

export type ValeurServeurRI =
  /**
   * Un tableau de données ou sa lecture (src/analyse/tableaux-serveur.ts) : la suite de valeurs du petit programme
   * (RI commune), la dernière étant rendue ; les valeurs du serveur qu'elle lit ; estTableau si elle rend un tableau.
   */
  | { genre: 'tableau'; chaine: { nom: string; valeur: Valeur }[]; libres: { nom: string; valeur: ValeurServeurRI }[]; estTableau: boolean }
  /** Une opération d'optimisation (src/analyse/optim-serveur.ts) : valeur RI commune + valeurs libres du serveur. */
  | { genre: 'optim'; valeur: Valeur; chaine: { nom: string; valeur: Valeur }[]; libres: { nom: string; valeur: ValeurServeurRI }[] }
  /** Une opération symbolique (src/analyse/symbolique-serveur.ts) : valeur RI commune + valeurs libres du serveur. */
  | { genre: 'symbolique'; valeur: Valeur; libres: { nom: string; valeur: ValeurServeurRI }[] }
  | { genre: 'valeur'; valeur: string | number | boolean | null }
  | { genre: 'aujourdhui' }
  | { genre: 'maintenant' }
  | { genre: 'champ'; fiche: string; champ: string }
  | { genre: 'local'; nom: string }
  | { genre: 'libre'; identifiant: number }
  | { genre: 'acces'; objet: ValeurServeurRI; champ: string }
  | { genre: 'liste'; elements: ValeurServeurRI[] }
  | { genre: 'utilisateur'; champ: string }
  | { genre: 'texte'; parties: ({ texte: string } | { valeur: ValeurServeurRI })[] }
  | { genre: 'appelCalculNatif'; nom: string; arguments: ValeurServeurRI[] }
  | { genre: 'calcul'; operateur: '+' | '-' | '*' | '/'; gauche: ValeurServeurRI; droite: ValeurServeurRI }
  /** Une fiche entière (« deja » dans « si deja est rien »). */
  | { genre: 'fiche'; fiche: string }
  /** « fiche avec type "MANGA" et nombre 30 » : un objet, envoyé tel quel en JSON. */
  | { genre: 'objet'; champs: { nom: string; valeur: ValeurServeurRI }[] }
  /** « majuscules de », « minuscules de », « longueur de », « initiales de », « sans balises de », « simplifie de ». */
  | { genre: 'texteOp'; operation: 'majuscules' | 'minuscules' | 'longueur' | 'initiales' | 'sansBalises' | 'simplifie'; valeur: ValeurServeurRI }
  | { genre: 'remplacer'; cherche: ValeurServeurRI; par: ValeurServeurRI; dans: ValeurServeurRI }
  | { genre: 'choix'; test: TestServeurRI; alors: ValeurServeurRI; sinon: ValeurServeurRI }
  | { genre: 'secours'; valeur: ValeurServeurRI; secours: ValeurServeurRI }
  /** Une table du serveur : ses lignes recopiées là où on la lit. */
  | { genre: 'table'; lignes: [string | number, string | number | boolean][]; cle: ValeurServeurRI }
  | { genre: 'horodatage'; partie: 'jour' | 'heure'; valeur: ValeurServeurRI }
  | { genre: 'coupe'; valeur: ValeurServeurRI; longueur: number }
  /** « premier de reponse.liste », « les 2 premiers de … », « nombre de … » sur une liste reçue. */
  | { genre: 'premier'; liste: ValeurServeurRI }
  | { genre: 'premiers'; nombre: number; liste: ValeurServeurRI }
  | { genre: 'compte'; liste: ValeurServeurRI }
  /** « reponse.data dont type est "MANGA" » : les éléments qui vérifient le test, lu sur chacun (identifiant de l'élément). */
  | { genre: 'filtre'; liste: ValeurServeurRI; identifiant: number; test: TestServeurRI }
  /** « serie dont cle est "x" » : les fiches de la donnée qui vérifient le test (chacune lue sous le nom `fiche`). */
  | { genre: 'filtreDonnee'; donnee: string; fiche: string; test: TestServeurRI }
  /** « de 1 a 3 » : les entiers du début à la fin, 10 000 au plus. */
  | { genre: 'intervalle'; debut: ValeurServeurRI; fin: ValeurServeurRI }
  /** « resume avant "(Source:" » : le texte avant le repère, ou tout le texte. */
  | { genre: 'texteAvant'; valeur: ValeurServeurRI; repere: ValeurServeurRI }
  /** « element 3 de reponse.liste » : l'élément à cette position (la première est 1). */
  | { genre: 'element'; position: ValeurServeurRI; liste: ValeurServeurRI }
  /** « racine de x », « reste de a par b », « quotient de a par b ». */
  | { genre: 'operationNombre'; operation: 'racine' | 'reste' | 'quotient'; valeur: ValeurServeurRI; diviseur?: ValeurServeurRI }
  /** Le texte, le JSON et la lecture d'un dictionnaire (« decouper … par … », « lire json … », « valeur de … dans … »…). */
  | { genre: 'generaliste'; operation: OperationGeneralisteNom; arguments: ValeurServeurRI[] }
  /** « (n donne n * 2) » : chaque valeur reçue est une valeur libre (`identifiants`), lue par le calcul. */
  | { genre: 'fonctionAnonyme'; identifiants: number[]; corps: ValeurServeurRI }
  /** « transformer l avec (…) », « filtrer », « trier … avec », « cumuler … depuis ». */
  | { genre: 'listeFonction'; operation: 'transformer' | 'filtrer' | 'trier' | 'cumuler'; liste: ValeurServeurRI; fonction: ValeurServeurRI; depart?: ValeurServeurRI; decroissant?: boolean }
  /** « n est superieur a 10 » rendu comme une valeur, vraie ou fausse. */
  /** « conge.date_fin plus 3 jours », « jours entre debut et fin ». */
  /** « maintenant moins 1 heure » : les heures et les minutes donnent un moment précis, les autres unités un jour. */
  | { genre: 'dateDecalee'; date: ValeurServeurRI; nombre: ValeurServeurRI; unite: 'jours' | 'semaines' | 'mois' | 'heures' | 'minutes'; signe: 1 | -1 }
  | { genre: 'joursEntre'; debut: ValeurServeurRI; fin: ValeurServeurRI }
  | { genre: 'requete'; champ: 'adresse' | 'methode' }
  | { genre: 'requeteEntete'; nom: ValeurServeurRI }
  | { genre: 'condition'; test: TestServeurRI };

export interface FiltreServeurRI {
  champ: string;
  operateur: 'egal' | 'superieur' | 'inferieur' | 'different' | 'contient' | 'commencePar' | 'finitPar';
  decimal?: true;
  /** Un champ « date » : comparé comme un instant, pas comme un nombre. */
  dates?: true;
  valeur: ValeurServeurRI;
}
export interface ResumeRI {
  nom: string;
  qui: QuiPeut;
  filtres: FiltreServeurRI[];
  calculs: { nom: string; operation: string; champ?: string }[];
  regroupePar?: string;
}
export type LigneDocumentRI =
  | { genre: 'titre' | 'texte'; valeur: ValeurServeurRI }
  | { genre: 'tableau'; donnee: string; filtres: FiltreServeurRI[]; colonnes: string[]; groupeDe?: string };

export type TestServeurRI =
  /** `dates` : l'un des deux côtés est une date, « est superieur a » compare alors des instants. */
  | { genre: 'comparaison'; operateur: string; gauche: ValeurServeurRI; droite?: ValeurServeurRI; negation?: boolean; dates?: true }
  | { genre: 'combinaison'; operateur: 'et' | 'ou'; gauche: TestServeurRI; droite: TestServeurRI };

/** « jeton public "…" » ou « jeton secret depuis l'environnement "NOM" » (alors `valeur` est le nom de la variable). */
export interface JetonRI {
  genre: 'public' | 'secret';
  valeur: string;
  place: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string };
}

/**
 * `ligne` : « boutique.humalis:12 », la première ligne Humalis de la pile (vide si aucune). `type` : le nom de l'erreur.
 * `date` : l'instant de l'erreur, pas de l'envoi. `appels` : la pile en liste, le plus récent d'abord.
 */
export type ChampErreurRI = 'message' | 'pile' | 'page' | 'version' | 'ligne' | 'type' | 'date' | 'plateforme' | 'appels';
export type ChampAppelRI = 'fichier' | 'fonction' | 'ligne' | 'du_projet';

/**
 * Une valeur envoyée par « quand une erreur arrive ». Il n'y a rien ici pour une variable de page, un champ, une source ou
 * la session : elles ne peuvent pas être représentées, donc jamais produites.
 */
export type ValeurCaptureRI =
  | { genre: 'erreur'; champ: ChampErreurRI }
  | { genre: 'fixe'; valeur: string | number | boolean }
  /** « "Panne : {erreur.message}" », dans un serveur seulement. */
  | { genre: 'texte'; parties: ({ texte: string } | { champ: ChampErreurRI })[] }
  | { genre: 'identifiant' }
  | { genre: 'maintenant' }
  /** Un calcul du bloc, ou l'élément d'une transformation : son nom dans le code produit. */
  | { genre: 'local'; code: string }
  | { genre: 'acces'; objet: ValeurCaptureRI; champ: string }
  | { genre: 'fiche'; champs: { nom: string; valeur: ValeurCaptureRI }[] }
  | { genre: 'liste'; elements: ValeurCaptureRI[] }
  | { genre: 'transformer'; liste: ValeurCaptureRI; element: string; corps: ValeurCaptureRI }
  | { genre: 'inverse'; liste: ValeurCaptureRI };

/** « quand une erreur arrive », dans une application ou dans un serveur : ses calculs, dans l'ordre, puis ses requêtes. */
export interface CaptureRI {
  calculs: { nom: string; code: string; valeur: ValeurCaptureRI }[];
  requetes: RequeteCaptureRI[];
}

/** Une requête de « quand une erreur arrive », lue de façon sûre. */
export interface RequeteCaptureRI {
  /** Vide quand l'adresse est lue dans le .env (`adresseEnvironnement`). */
  adresse: string;
  adresseEnvironnement?: string;
  champs: { nom: string; valeur: ValeurCaptureRI }[];
  jeton?: JetonRI;
}

/** Une instruction du serveur, avec sa ligne Humalis (ligne fusionnée du projet). */
export type InstructionServeurRI = InstructionServeurSeule & { ligne?: number };

type InstructionServeurSeule =
  /** « demander a ia "…" comme demande dans d » sur le serveur : la réponse, en texte ou en fiche vérifiée. */
  /** `sortie` : « fiche » (comme une donnée : lue comme une fiche), « libre » (comme un type : `identifiant`), « texte ». */
  | { type: 'demandeIa'; ia?: string; question: ValeurServeurRI; comme?: string; image?: ValeurServeurRI; variable: string; sortie: 'fiche' | 'libre' | 'texte'; identifiant?: number }
  /** « demander a agent "veilleur" "…" dans resume » dans une tâche planifiée. */
  | { type: 'demandeAgent'; agent: string; question: ValeurServeurRI; variable: string }
  /** « classer avis.texte parmi […] dans humeur » sur le serveur. */
  | { type: 'classerIa'; valeur: ValeurServeurRI; etiquettes: string[]; variable: string }
  /** « transcrire memo.audio dans dit » : le fichier d'une fiche, transcrit par le service réglé dans le .env. */
  | { type: 'transcription'; audio: ValeurServeurRI; variable: string }
  /** « enregistrer img dans "vue.png" » sur le serveur. */
  | { type: 'enregistrerImage'; image: ValeurServeurRI; chemin: ValeurServeurRI }
  /** « etalonner la camera avec les images … dans etalonnage » sur le serveur. */
  | { type: 'etalonnerCamera'; images: ValeurServeurRI; colonnes: ValeurServeurRI; lignes: ValeurServeurRI; tailleCase: ValeurServeurRI; variable: string }
  /** « calcul proches = les 5 plus proches de "…" parmi article » sur le serveur. */
  | { type: 'proches'; nom: string; donnee: string; nombre: number; texte: ValeurServeurRI; identifiant: number }
  | { type: 'si'; test: TestServeurRI; alors: InstructionServeurRI[]; sinon: InstructionServeurRI[] }
  | {
    type: 'requeteExterne'; adresse: string; adresseEnvironnement?: string;
    /** L'adresse avec des valeurs après l'hôte : chacune est encodée. */
    morceaux?: ({ texte: string } | { valeur: ValeurServeurRI })[];
    /** Une route d'une source du projet (`adresse` est alors son adresse complète) : sa clé, lue dans le .env, va à sa place. */
    source?: string;
    cle?: { variable: string; place: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string } };
    entetes?: { nom: string; valeur: string }[];
    /** « vuLe : texte depuis "le" » : chaque champ renommé de la source, son nom dans l'API puis celui du programme. */
    depuis?: [string, string][];
    /** Un POST sans champ : sans lui, une requête sans champ est une lecture. */
    envoiVide?: boolean;
    champs: { nom: string; valeur: ValeurServeurRI }[]; variable: string; identifiant: number;
  }
  | ({ type: 'pourChaque'; variable: string; corps: InstructionServeurRI[] } &
    ({ donnee: string; filtres: FiltreServeurRI[]; /** « , une par une » : chaque tour dans sa transaction. */ uneParUne?: true } | { liste: ValeurServeurRI; identifiant: number }))
  | { type: 'calcul'; nom: string; operation: string; donnee: string; champ?: string; filtres: FiltreServeurRI[] }
  /** « calcul deja = premier de serie ou anilist est m.id » : une fiche de la donnée, ou rien. */
  | { type: 'premiere'; fiche: string; donnee: string; filtres: FiltreServeurRI[]; /** « premier de serie dont … » : le test, lu sur chaque fiche sous le nom `element`. */ test?: TestServeurRI; element?: string }
  /** « calcul statut = … » : une valeur locale. */
  | { type: 'valeurLocale'; nom: string; valeur: ValeurServeurRI }
  | { type: 'xml'; valeur: ValeurServeurRI }
  | { type: 'archive'; variable: string; archive: ValeurServeurRI; membre?: ValeurServeurRI; binaire?: true }

  | { type: 'changer'; fiche: string; donnee: string; champ: string; valeur: ValeurServeurRI }
  | { type: 'supprimer'; fiche: string; donnee: string }
  | { type: 'fileAttente'; nom: string; essais: number; fiches: string[]; locaux: string[]; corps: InstructionServeurRI[] }
  | { type: 'refuser'; message: ValeurServeurRI; statut?: number }
  | { type: 'repondre'; statut: number; valeur?: ValeurServeurRI }
  /** « noter commande.total et montant » : le terminal du serveur, jamais en production. */
  | { type: 'noter'; valeurs: { libelle: string; valeur: ValeurServeurRI; titre?: boolean }[]; /** « journal … » : écrit aussi en production ; la première valeur est le message. */ niveau?: NiveauJournal }
  /** « creer action avec type = "…" » : une inscription au journal scellé. `groupe` : la fiche qui dit à quel groupe il est. */
  | { type: 'sceller'; journal: string; inscription: string; niveau: string; acteur: ValeurServeurRI; cible: ValeurServeurRI; details: { nom: string; valeur: ValeurServeurRI }[]; groupe?: { fiche: string; champ: string } }
  | { type: 'creer'; donnee: string; valeurs: { champ: string; valeur: ValeurServeurRI }[]; groupeDe?: string; /** La fiche « groupeDe » est le groupe lui-même : son identifiant. */ groupeCle?: 'id'; verifier?: true }
  | { type: 'email'; a: { genre: 'admins' } | { genre: 'valeur'; valeur: ValeurServeurRI }; sujet: ValeurServeurRI; texte: ValeurServeurRI }
  | { type: 'notification'; a: { genre: 'roles'; roles: string[]; groupe?: { champ: string; fiche: string } } | { genre: 'compte'; valeur: ValeurServeurRI }; titre: ValeurServeurRI; texte: ValeurServeurRI; /** « et boutons "Accepter" et "Refuser" ». */ boutons?: string[]; /** « et lien vers "probleme" avec id … » : la page que son toucher ouvre, et les valeurs de son adresse et de ses filtres. */ lien?: { page: string; valeurs: { nom: string; valeur: ValeurServeurRI }[] }; /** Un service sans les comptes : la notification part par le service des comptes, nommé ici. */ relais?: string }
  /** « mettre a jour activite "livraison" pour commande.client » : l'activité en direct de ces comptes. */
  | { type: 'activite'; nom: string; a: Extract<InstructionServeurSeule, { type: 'notification' }>['a'] }
  /** « envoyer requete vers "produits" du serveur "catalogue" avec id … dans produit » : GET /api/<route>/<id> d'un autre service. */
  | { type: 'appelService'; serveur: string; route: string; id: ValeurServeurRI; variable: string }
  /** « faire "reserver" sur produit du serveur "catalogue" avec quantite = 2 » : PATCH /api/<route>/faire/<action>/<id>. */
  | { type: 'faireService'; serveur: string; route: string; action: string; fiche: string; valeurs: { nom: string; valeur: ValeurServeurRI }[] }
  /** « signaler "commande-validee" avec commande » : un message à chaque service de « vers », après la transaction. */
  | { type: 'signaler'; message: string; fiche: string; vers: string[] }
  /** « vider le cache de "livres" » : `espace` est la donnée de la route (« livre »), ou « source:<nom> » pour une source. */
  | { type: 'viderCache'; cible: string; espace: string }
  /** « envoyer "bienvenue" au client », « envoyer message.texte a tous » : dans un websocket. */
  | { type: 'websocket'; a: 'client' | 'tous'; valeur: ValeurServeurRI }
  /** « envoyer evenement "…" avec … au salon » : dans un bloc d'un salon, à tous ses joueurs (salons.ts). */
  | { type: 'evenementSalon'; nom: string; valeur?: ValeurServeurRI };

export type FrequenceRI = { genre: 'heure' } | { genre: 'jour'; heure: number; minute: number } | { genre: 'semaine'; jour: number; heure: number; minute: number };

export type MorceauEmail = { texte: string } | { champ: string };

/** La passerelle d'une source à jeton secret : le serveur appelle l'API à la place du navigateur. */
export interface PasserelleRI {
  source: string;
  adresse: string;
  /** Le nom de la variable d'environnement qui porte le secret ; sa valeur n'est jamais dans le code. */
  variable: string;
  place: { genre: 'autorisation' } | { genre: 'entete' | 'parametre'; nom: string };
  entetes: { nom: string; valeur: string }[];
  /** Chaque route de la source et qui peut faire chaque action par la passerelle ; null : personne. */
  /** `lire` : la liste (« lire une liste de … ») ; `lireUn` : un seul élément (« lire un … »). */
  routes: { adresse: string; droits: Record<'lire' | 'lireUn' | 'creer' | 'modifier' | 'supprimer', QuiPeut | null>; /** Une page lit « lire un … » sans identifiant : la route est un seul objet. */ objetUnique?: boolean; /** « modifier » et « supprimer » visent l'adresse de la route telle quelle. */ seuls?: string[]; remplacement: boolean }[];
  /** « en cache pendant 30 minutes » : la passerelle garde les réponses des lectures, en secondes. */
  cache?: number;
}

/** Un projet à plusieurs services : ce que ce service sait des autres. */
export interface ProjetServicesRI {
  /** Tous les services du projet, dans l'ordre du fichier. */
  services: string[];
  /** Le service qui garde les comptes (les autres reconnaissent ses jetons). */
  comptes: string;
  /** Les services que celui-ci appelle ou à qui il signale un message : leurs adresses vont dans le .env. */
  joints: string[];
  /** Les messages reçus : « quand le serveur "x" signale "m" avec c : ». */
  receveurs: { serveur: string; message: string; variable: string; donnee: string; corps: InstructionServeurRI[]; ligne: number }[];
  /** Chaque route de tout le projet et son service : le relais « entree » s'en sert. */
  routes: { adresse: string; service: string }[];
  /** Au service des comptes : les services qui lui confient leurs notifications (« envoyer notification a fiche.compte » ailleurs). */
  notifiePar?: string[];
}

export interface ServeurRI {
  /** « ton familier » du bloc « site » : ses messages et ses e-mails tutoient. */
  ton?: 'familier';
  calculsNatifs?: FonctionRI[];
  /** Les expériences dont ce serveur reçoit les mesures (POST /api/experiences/mesures) et donne les résultats. */
  experiences?: ExperienceRI[];
  /**
   * « websocket "partie" pour joueur : » : l'adresse /ws/partie ; « pour » : tous, connecte ou des rôles. Chaque événement
   * voit « client » (id, compte) et, à l'arrivée d'un message, « message » (texte).
   */
  websockets?: { nom: string; pour: string[]; arrivee: InstructionServeurRI[]; message: InstructionServeurRI[]; depart: InstructionServeurRI[]; ligne: number }[];
  /** « salon "circuit" jusqu'a 8 joueurs … » et ses blocs (salons.ts) : servi à /humalis/salons/<nom>. */
  salons?: SalonRI[];
  /** Plusieurs services dans le projet : ce service en est un. */
  projet?: ProjetServicesRI;
  /** « discussion "support" entre client et agent ». */
  discussions?: { nom: string; entre: string[]; par?: string; ligne: number }[];
  /** « salle "conseil" pour membre animee par direction ». */
  salles?: { nom: string; pour: string[]; par?: string; animateurs?: string[]; ligne: number }[];
  /** « avant chaque requete : » et « avant chaque requete vers "…" : ». */
  avantRequetes?: { route?: string; corps: InstructionServeurRI[]; ligne: number }[];
  /** « quand on recoit GET|POST|PUT|PATCH|DELETE "/…" avec … : ». */
  /** « journal scelle action par boutique : ». `parametre` : le morceau de l'adresse qui nomme le groupe. */
  journauxScelles?: { nom: string; par?: string; table?: { nom: string; colonne?: string }; chemin: string; parametre?: string; qui?: QuiPeut; textes: { type: string; fr: string; en?: string }[]; ligne: number }[];
  requetesLibres?: {
    methode: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    chemin: string;
    qui?: QuiPeut;
    parametres?: { nom: string; type: TypeChamp }[];
    corps: InstructionServeurRI[];
    ligne: number;
  }[];
  captureErreurs?: CaptureRI;
  /** Version du projet (site.version), pour erreur.version sur le serveur. */
  version?: string;
  /** « documentation de l'api [pour admin] » : GET /openapi.json et la page /documentation. */
  documentationApi?: { pour: 'tous' | 'admin' };
  /** « journal a partir de … », « journal en json » sous « serveur … : ». */
  journal?: { seuil?: NiveauJournal; json?: true };
  /**
   * Les requêtes de « quand une erreur arrive » des pages et des applications qui passent par ce serveur (un secret,
   * une adresse du .env) : il les refait lui-même, sur « POST /humalis/erreurs », avec les seuls champs de l'erreur.
   */
  relaisErreurs?: CaptureRI;
  /** Les sources à jeton secret que ce serveur relaie (« /api/passerelle/<source> »). */
  passerelles?: PasserelleRI[];
  nom: string;
  /**
   * `suppressionCompte` : ce que deviennent les fiches d'une personne qui supprime son compte (la ligne écrite, sinon la
   * règle par défaut) ; absent si la donnée ne retient pas qui l'a écrite. `champsDeLaPersonne` : les champs qui la
   * désignent, ceux qui retrouvent ses fiches et ceux qu'« anonymiser » vide.
   * `table` : « dans la table "orders" », une table qui existe déjà (tables-existantes.ts) ; ses champs ont alors leur
   * `colonne` (« dans la colonne "name" », sinon leur nom) et leur `ligne`, que nomment les refus du démarrage.
   */
  donnees: { nom: string; /** « dans chaque boutique » : une fiche de ce groupe (« fiche »), ou le groupe lui-même (« groupe »). */ membres?: 'fiche' | 'groupe'; /** La ligne de « donnee … : » (sa description vient des commentaires au-dessus). */ ligne?: number; par?: string; reponseSeule?: boolean; suppressionCompte?: 'effacer' | 'anonymiser' | 'garder'; champsDeLaPersonne?: string[]; table?: { nom: string; identifiant?: string; identifiants?: string[]; ligne: number }; champs: { nom: string; type: TypeChamp; regle?: RegleChampRI; nonVide?: boolean; propre?: true; unique?: true; enSecret?: true; bornes?: BornesChamp; avant?: string; /** « cherchable par le sens ». */ sens?: true; colonne?: string; ligne?: number }[]; index?: string[][] }[];
  /** « comme demande » : les formes que l'IA peut remplir, avec leur schéma, vérifié par le serveur. */
  iaSchemas?: { nom: string; schema: SchemaIa }[];
  /** « classer … parmi […] » : les listes d'étiquettes ; une page envoie le numéro de la sienne. */
  iaEtiquettes?: string[][];
  /** Le serveur se sert lui-même de l'IA (actions, tâches) : le module IA est écrit, même sans route ouverte. */
  iaServeur?: true;
  /** Une page envoie une image à l'IA (« avec l'image photo ») : la route lit un corps plus grand. */
  iaImages?: true;
  /**
   * « transcrire memo.audio dans dit » dans le serveur : le module de transcription est écrit, avec la langue de
   * l'application (la première du bloc « langues », sinon le français).
   */
  transcription?: { langue: string };
  /** « donnees de depart pour produit : » : écrites au premier démarrage, seulement si la table est vide. */
  departs?: { donnee: string; fiches: Record<string, string | number | boolean>[] }[];
  routes: {
    adresse: string;
    /** « a l'adresse "/shops/:boutique/orders" » : remplace /api/<adresse>. */
    chemin?: string;
    /** « repondre dans "orders" » ou « repondre dans "orders" et "order" [avec le role] [et message "…"] » : enveloppe JSON des listes et des fiches. */
    enveloppe?: {
      liste: string;
      fiche?: string;
      avecRole?: true;
      message?: { fr: string; en?: string };
      messageCreation?: { fr: string; en?: string };
      messageModification?: { fr: string; en?: string };
    };
    donnee: string;
    /** Une route du temps réel : servie par src/cibles/serveur/temps-reel.ts, pas par le code ordinaire des routes. */
    interne?: string;
    /** Qui peut faire chaque action ; null : personne, la porte reste fermée. « lireUn » : la lecture « par identifiant ». */
    droits: Record<'lire' | 'creer' | 'modifier' | 'supprimer', QuiPeut | null> & { lireUn?: QuiPeut };
    /** « … peut creer … avec verification humaine » : la création demande le jeton du contrôle anti-robots (pack de sécurité). */
    verificationHumaine?: boolean;
    /** « client peut lire facture si … » : ces règles s'ajoutent aux droits sans condition. */
    conditions?: Partial<Record<'lire' | 'creer' | 'modifier' | 'supprimer', ConditionRegleRI[]>>;
    /** « quand commande est payee : ». */
    apresPaiement?: InstructionServeurRI[];
    /** La ligne de « après paiement de … » (débogueur : la fiche y prend son nom Humalis). */
    ligneApresPaiement?: number;
    /** Les champs que « payer … pour c » demande : POST /payer/<champ>/:id. */
    payables?: string[];
    /** « seul gerant peut faire "rembourser" sur commande : ». */
    /** `ligne` : celle de « … peut faire "x" sur … », où la fiche est lue (débogueur : son nom Humalis). */
    actions?: { nom: string; qui: QuiPeut; corps: InstructionServeurRI[]; parametres?: { nom: string; type: TypeChamp }[]; ligne?: number }[];
    /** « seul gerant peut lire "resume" de commande … : ». */
    resumes?: ResumeRI[];
    /** « quand commande est cree : envoyer notification … ». */
    notifications?: Extract<InstructionServeurRI, { type: 'notification' }>[];
    /** Le corps transactionnel de « quand … est cree ». */
    apresCreation?: InstructionServeurRI[];
    /** Le corps transactionnel de « quand … est modifie ». */
    apresModification?: InstructionServeurRI[];
    /** « creer suivi avec … dans commande.suivi » : les fiches liées, créées avant la réponse. */
    creations?: { donnee: string; valeurs: { champ: string; valeur: ValeurLieeRI }[]; dans?: string }[];
    /** Une page écrit « telecharger bon de … » : la route sert aussi GET /:id/bon. */
    bon?: boolean;
    /** Une page lit cette route « en direct » : la route annonce ses changements (GET /direct). */
    direct?: boolean;
    /** Une donnée locale se synchronise avec cette route (« synchronisee avec … ») : elle sert aussi /synchro. */
    synchronisee?: boolean;
    /** « quand message est cree : » : les e-mails que la création fait partir. */
    envois?: EnvoiEmailRI[];
    /** « le serveur "commandes" peut … » : ce qu'un autre service fait ici en son propre nom (action : le nom simplifié). */
    droitsServices?: { serveur: string; actions: ('lire' | 'creer' | 'modifier' | 'supprimer')[]; faire?: string }[];
    /** « en cache pendant 5 minutes » : les lectures se gardent ce nombre de secondes ; une écriture sur la donnée les efface. */
    cache?: number;
    ligne: number;
  }[];
  /** « seul admin peut lire comptes » : la route des comptes de la connexion, servie par les packs et non par une table. */
  routeComptes?: { adresse: string; chemin?: string; droits: Record<'lire' | 'creer' | 'modifier' | 'supprimer', QuiPeut | null>; ligne: number };
  /**
   * « connecte peut lire son compte » : une liste d'une seule fiche, celle de la personne connectée (`lire`).
   * « connecte peut supprimer son compte » : la personne supprime son propre compte (`supprimer`).
   */
  routeMonCompte?: { adresse: string; chemin?: string; ligne: number; lire: boolean; supprimer: boolean };
  /** « emails ». */
  emails?: boolean;
  /** « invitations vers "bienvenue" » : la page qu'ouvre le lien. */
  invitations?: string;
  /**
   * « inscription libre comme client vers "confirmation" » : chacun crée son compte (POST /auth/inscription), au rôle
   * donné ; le lien de confirmation (POST /auth/confirmation) ouvre la page. Jamais « admin ».
   */
  inscriptionLibre?: { role: string; page: string; ligne: number };
  /** « mot de passe oublie vers "bienvenue" » : la page qu'ouvre le lien. */
  motDePasseOublie?: string;
  /** « connexion google » : un compte déjà connu du serveur peut se connecter avec Google. */
  connexionGoogle?: boolean;
  /** « connexion apple » dans le serveur. */
  connexionApple?: boolean;
  /** « connexion par cle d'acces ». */
  connexionCleAcces?: boolean;
  /** « double authentification ». */
  doubleAuthentification?: boolean;
  /** Ce que la personne peut choisir ; l'application de codes seule quand rien n'est écrit. */
  moyensDouble?: ('application' | 'email' | 'sms')[];
  /** « appareils de confiance pendant 30 jours ». */
  appareilsConfiance?: number;
  /** « code avant de changer le mot de passe ». */
  codeMotDePasse?: boolean;
  /** « roles directeur, enseignant et parent ». */
  roles?: string[];
  /** « roles gerant et vendeur dans chaque boutique selon membre » : le rôle est relu à chaque requête dans la donnée « membre ». */
  rolesDans?: { groupe: string; selon: string };
  /** « refus dans "message" » : clé JSON des refus du serveur. */
  refusDans?: string;
  /** « texte du refus … en anglais … » : textes français/anglais des refus du serveur. */
  textesRefus?: Partial<Record<'introuvable' | 'interdit' | 'donnees' | 'session' | 'csrf', { fr: string; en?: string }>>;
  /** « paiements ». */
  paiements?: boolean;
  /** « connecte peut demander a ia ». */
  droitIa?: QuiPeut;
  /** « ia », « ia "rapide" » : les IA du serveur, « » pour l'IA sans nom (absent : la seule IA sans nom, si droitIa). */
  ias?: string[];
  /** « agent "conseiller" avec ia "rapide" : ». */
  agents?: AgentServeurRI[];
  /** « route "aide" : connecte peut parler a agent "conseiller" ». */
  routesAgents?: RouteAgentRI[];
  /** « route "outils" : agent externe connecte peut … ». */
  routesMcp?: RouteMcpRI[];
  /** « document "facture" de commande : ». */
  documents?: { nom: string; donnee: string; lignes: LigneDocumentRI[] }[];
  /** « compte : » puis ses champs. */
  champsCompte?: { nom: string; type: TypeChamp }[];
  /** Une page écrit « changer compte de … ». */
  changeDeCompte?: boolean;
  /** « tous les jours a 7 h : ». */
  taches?: { nom: string; frequence: FrequenceRI; corps: InstructionServeurRI[] }[];
  /** Une page écrit « activer notifications ». */
  activeNotifications?: boolean;
  /** Une page écrit « changer role de … ». */
  changeDeRole?: boolean;
  /** « fidelite par telephone de commande : » : la lecture réservée à l'admin de /api/fidelite/… */
  fidelite?: { champ: string; donnee: string; tampons: number; statut: string; objectif: number; recompense: string };
}

/** Un outil autorisé dans le bloc d'un agent sur le serveur. */
export type OutilAgentRI =
  | { genre: 'lire'; donnee: string }
  | { genre: 'faire'; action: string; donnee: string; accord?: 'personne' | string }
  | { genre: 'confier'; agent: string }
  | { genre: 'mcp'; source: string; accord?: 'personne' | string };

/** Un outil offert aux agents extérieurs sur une route MCP. */
export type OutilMcpRI =
  | { genre: 'lire'; donnee: string; qui: QuiPeut }
  | { genre: 'faire'; action: string; donnee: string; qui: QuiPeut; accord?: 'personne' | string };

/** Une route serveur MCP (« route "outils" : agent externe connecte peut … »). */
export interface RouteMcpRI {
  adresse: string;
  outils: OutilMcpRI[];
}

/** Un agent déclaré sur le serveur. */
export interface AgentServeurRI {
  nom: string;
  /** « » pour l'IA sans nom, sinon le nom de l'IA (« rapide »). */
  ia: string;
  consignes: string;
  outils: OutilAgentRI[];
  maxEtapes?: number;
  maxEuros?: number;
  memoire?: true;
}

/** Une route ouvrant un agent (« route "aide" : connecte peut parler a agent "conseiller" »). */
export interface RouteAgentRI {
  adresse: string;
  agent: string;
  qui: QuiPeut;
}

export interface ComposantHumalis extends Ecran {
  /** `ouRien` : posé par la cible Apple (riens.ts), quand le composant compare ce qu'il reçoit à « rien ». */
  parametres: { nom: string; type: TypeValeur; ouRien?: true }[];
}

export interface Ecran {
  nom: string;
  /** « page "x" en reglages : ». */
  reglages?: boolean;
  /** « page "x" en pleine fenetre : » : sur Apple et Windows, sans marges ni largeur limitée. */
  pleineFenetre?: boolean;
  /** « dans la barre du systeme avec icone "horloge" et nombre reste » : barre des menus du Mac, zone de notification, et la variable partagée écrite à côté. */
  barreSysteme?: { icone?: string; nombre?: string };
  /** « sur montre », « sur tele » : la page de l'application de la montre ou de la télévision. */
  appareil?: 'montre' | 'tele';
  /** « dessinee pour 1440 par 900 » : sur Apple et Windows, le rendu suit le CSS au point près ; sur Windows, aussi la taille de la fenêtre qui s'ouvre. */
  dessin?: { largeur: number; hauteur: number; /** « en pleine fenetre » aussi : sur Mac, un pixel du CSS vaut un point, et « @media » suit la fenêtre. */ pleine?: true };
  /** Les variables déclarées au premier niveau de la page. */
  etat: Etat[];
  /** Les « calcul x = … » de la page : recalculés à chaque changement de l'état. */
  calculs: Calcul[];
  /**
   * « calcul proches = les 5 plus proches de … parmi article » : la variable (une liste, vide au départ) se
   * remplit par la route `adresse/proches`, et se relit quand le texte change.
   */
  recherchesSens?: { variable: string; adresse: string; donnee: string; nombre: number; texte: Valeur; ligne: number }[];
  /** Ce qui est affiché, dans l'ordre. */
  vue: NoeudVue[];
  /** Ce qui se passe quand l'utilisateur agit, ou au chargement. */
  gestionnaires: Gestionnaire[];
  /** « page "produit" avec parametre id » : les valeurs lues dans l'adresse (vide pour une page simple). */
  parametresAdresse?: string[];
  /** L'adresse choisie (« /collections/:slug »), au lieu de celle du nom de la page. */
  adresse?: string;
  /** Une page réservée aux connectés (ou aux admins) ; `sinon` est la page où l'on renvoie les autres. */
  reservee?: { qui: 'connecte' | 'admin' | `role:${string}`; sinon: string };
  /** « page "commandes" dans "admin" » : la page parente, qui montre celle-ci à l'endroit de sa « sous page ». */
  parent?: string;
  /** « avec filtre categorie » : les valeurs lues dans la requête de l'adresse (?categorie=…). */
  filtres?: { nom: string; nombre?: boolean }[];
  /** Les variables dont la page lit l'état de requête (en chargement, erreur…) ou qu'elle recharge. */
  etatsRequetes?: string[];
  /** « page "connexion" sans entete et sans pied » : la page se passe de l'en-tête et du pied communs. */
  sansEntete?: boolean;
  sansPied?: boolean;
  /** « apercu : » : le titre, la description et l'image de partage de la page. */
  apercu?: ApercuRI;
  /** Les séquences cinématographiques déclarées dans cette page. Absent sans séquence. */
  sequences?: SequenceRI[];
  ligne: number;
}

/** Le bloc « site : ». Les chemins d'images sont ceux du projet (« ./logo.svg »). */
/** Ce qu'une vue écrite à la main peut demander à l'appareil. */
export type AccesNatif = 'microphone' | 'camera' | 'position' | 'parole';

export interface SiteRI {
  /** « ton familier » : les phrases que Humalis dit lui-même tutoient la personne. */
  ton?: 'familier';
  nom?: string;
  version?: string;
  numero?: number;
  /** Le nom du site dans chaque langue, s'il en a plusieurs versions. */
  nomLangues?: TexteEnLangues;
  description?: string;
  /** La description du site dans chaque langue, s'il en a plusieurs versions. */
  descriptionLangues?: TexteEnLangues;
  image?: string;
  logo?: string;
  /** « logo "./Boutique.icon" sur macos ». */
  logoMac?: string;
  adresse?: string;
  /** Faux : « indexation non », le site est fermé aux moteurs de recherche. */
  indexation: boolean;
  /** « erreurs pendant 2 secondes », en millisecondes : la durée d'une erreur sans durée propre. */
  dureeErreurs?: number;
  /** « hors ligne » : un service worker garde les pages ouvertes ; le site s'installe comme une application. */
  horsLigne?: boolean;
  ligne: number;
}

/** Le bloc « apercu : » d'une page. */
export interface ApercuRI {
  titre?: Valeur;
  description?: Valeur;
  image?: Valeur;
  /** Faux : « indexation non », la page porte noindex et sort du plan du site. */
  indexation: boolean;
}

/** Une langue du site : son code (« en ») et son nom écrit dans cette langue (« English »). */
export interface LangueRI {
  code: string;
  nom: string;
}

/** Les parties d'un texte : du texte écrit, ou une valeur lue. */
export type PartiesTexte = ({ texte: string; accent?: true; code?: true } | PartieVariable)[];

/** Les paramètres donnés à une page cible : « avec id p.id ». */
export type ArgumentsPage = { nom: string; valeur: Valeur }[];

export interface Etat {
  nom: string;
  type: TypeValeur;
  initiale: Valeur;
  /** « avec memorisee » : gardée après un rechargement. */
  memorisee?: boolean;
  /** « avec hors ligne » : la dernière réponse du serveur reste lisible sans réseau. */
  horsLigne?: boolean;
  /** « avec memorisee en secret » : à garder dans un coffre sûr. */
  secret?: boolean;
  /** « = rien » : pas encore de valeur (null dans le code produit). */
  facultatif?: boolean;
  /** Les données d'un fichier (« utiliser donnees … depuis ») : en lecture seule, jamais gardées dans le navigateur. */
  lectureSeule?: boolean;
  /** « donnee locale notes : » : la liste vit dans la base de l'appareil, partie vide au démarrage. */
  locale?: DonneeLocaleOptions;
  ligne: number;
}

export interface Calcul {
  nom: string;
  type: TypeValeur;
  valeur: Valeur;
  /** « premier de … » : il peut ne pas y avoir de valeur (on y lit un champ avec « ?. »). */
  facultatif?: boolean;
  /** La ligne Humalis du calcul. */
  ligne?: number;
}

export type GenreElement = 'titre' | 'soustitre' | 'texte' | 'image' | 'bouton' | 'lien' | 'champ';

/** Les éléments d'écran d'une ligne. */
export type GenreWidget = 'reunion' | 'ondeMicro' | 'icone' | 'badge' | 'avatar' | 'progression' | 'chargement' | 'etoiles' | 'compteur' | 'qr' | 'fichier' | 'audio' | 'video' | 'selecteurLangue' | 'signature' | 'vueWeb' | 'vueDocument' | 'verificationHumaine';

/**
 * Un texte écrit en clair dans chaque langue du site, la langue de base en
 * premier (`[{ code: 'fr', texte: 'Ventes' }, { code: 'en', texte: 'Sales' }]`).
 * Absent sans bloc « langues » : le code produit est alors celui d'avant.
 */
export type TexteEnLangues = { code: string; texte: string }[];

/** Les réglages qui ne sont pas des styles : ils changent ce que l'élément dessine. */
export interface Reglages {
  /** Le texte lu par un lecteur d'écran. */
  description?: string;
  /** Le même texte dans chaque langue du site, s'il en a plusieurs versions. */
  descriptionLangues?: TexteEnLangues;
  /** « description "Redémarrer {nom}" » : le texte avec ses valeurs (et ses langues) ; il remplace les deux précédents. */
  descriptionValeur?: Valeur;
  decoratif?: boolean;
  /** Le nom canonique d'une icône (`panier`). */
  icone?: string;
  /** « bouton icone ("soleil" si theme est sombre sinon "lune") » : l'icône au choix (feuilles : des noms d'icônes) ; `icone` est la première. */
  iconeValeur?: Valeur;
  /** « video … avec commandes » : lecture, pause et son. */
  commandes?: boolean;
  /** « bouton icone "fermer" avec nom "…" » : seule l'icône se voit ; le texte reste pour le lecteur d'écran. */
  seule?: boolean;
  /** Le bouton d'un bloc « cliquable » : il le couvre, et porte son nom. */
  couvre?: boolean;
  /** L'image d'un avatar. */
  photo?: Valeur;
  modifiable?: boolean;
  ouvert?: boolean;
  plusieurs?: boolean;
  pourcentage?: boolean;
  /** Un audio : le texte de ce qui est dit, et la relance à la fin. */
  transcription?: string;
  boucle?: boolean;
  /** « audio … avec onde » : le lecteur dessine le son, au lieu de celui de l'appareil. */
  onde?: boolean;
  /** Secondes entre deux diapositives. */
  automatique?: number;
  visibles?: number;
  /** « vue document … avec scripts » : les scripts du document tournent (toujours sans réseau ni accès à la page). */
  scripts?: boolean;
}

/** Le choix d'un fichier : la variable, les types acceptés et la taille maximale. */
export interface ChoixFichierRI {
  variable: string;
  /**
   * Les familles demandées (images, pdf…), pour dire « Ce fichier n'est pas une image ». La famille « extensions »
   * (« accepte ".cbz", ".cbr" ») n'a pas de type MIME : elle se reconnaît au nom du fichier.
   */
  familles: { nom: string; mime: string[]; extensions?: string[] }[];
  /** La taille maximale, en octets. */
  octets?: number;
  plusieurs: boolean;
  /** Faux pour un PDF : pas d'aperçu à fabriquer. */
  apercu: boolean;
}

/** Ce qu'une image sait d'elle-même. */
export interface ImageRI {
  /** Le texte de remplacement ; absent : l'image est décorative (alt=""). */
  description?: Valeur;
  /** Le fichier écrit dans le programme, quand il est à côté du fichier Humalis (« salle.jpg ») : il est recopié. */
  locale?: string;
  /** « proportions 4 sur 3 ». */
  proportions?: [number, number];
  /** « prioritaire » : chargée tout de suite, en premier. */
  prioritaire?: boolean;
  /** « zoom » : pincer ou toucher deux fois pour agrandir (Ctrl + molette, double clic sur ordinateur). */
  zoom?: boolean;
}

/** « tableau bilan par 50 » : les lignes d'un tableau de données, `parPage` à la fois, avec « Voir plus ». */
export interface TableauDonneesRI {
  type: 'tableauDonnees';
  /** L'identifiant du tableau dans la page (sa légende, son bouton « Voir plus »). */
  id: string;
  tableau: Valeur;
  parPage: number;
  ligne: number;
}

/**
 * Un graphique : la liste dessinée, ses libellés, ses séries, sa
 * description. Chaque cible le confie à la même géométrie
 * (`cibles/commun/graphique/geometrie.ts`).
 */
export interface GraphiqueRI {
  type: 'graphique';
  /** L'identifiant de la figure : ses dessins s'y rattachent par aria-labelledby. */
  id: string;
  genre: 'courbe' | 'barres' | 'camembert';
  /** « courbe douce et remplie » : arrondie sans dépasser les valeurs, avec un fond qui s'efface jusqu'à zéro. */
  adoucie?: true;
  liste: Valeur;
  /** Le champ des libellés (liste de fiches ou de données). */
  etiquette?: string;
  /** Les libellés d'une liste de nombres. */
  etiquettes?: Valeur;
  /** L'en-tête de la colonne des libellés, dans la table de données (« Mois »). */
  nomEtiquettes: string;
  /** Avec des langues : l'en-tête de la colonne des libellés dans chaque langue. */
  nomEtiquettesLangues?: TexteEnLangues;
  /** Une série par courbe ou groupe de barres ; le camembert en a une. `valeur` absent : la liste est une liste de nombres. */
  series: { nom: string; nomLangues?: TexteEnLangues; valeur?: string; couleur?: string }[];
  devise?: 'FC' | 'EUR' | 'USD';
  /** Le nom du dessin, lu par les lecteurs d'écran (« Graphique en courbe »). */
  titre: string;
  /** Avec des langues : le nom du dessin dans chaque langue. */
  titreLangues?: TexteEnLangues;
  description: Valeur;
  proportions?: [number, number];
  classes: string[];
  ligne: number;
}

export type NoeudVue =
  /** « simulation "salle" avec base_mobile et cerveau de 800 par 450 ». */
  | { type: 'simulation'; id: string; monde: string; avec: string[]; largeur: number; hauteur: number; ligne: number }
  | { type: 'codeDocumentation'; langage?: string; frappe?: 'chargement' | 'defilement'; code: string; ligne: number }
  | { type: 'tableauDocumentation'; legende: Valeur; colonnes: Valeur[]; rangees: Valeur[][]; ligne: number }
  | {
      type: 'element';
      /** Identifiant stable : c'est par lui que les gestionnaires visent l'élément. */
      id: string;
      genre: GenreElement;
      /** Le texte d'une cellule de tableau dessiné : sa balise sur le site. */
      balise?: string;
      niveau?: number;
      contenu: Valeur;
      options: Option[];
      /** Les classes CSS (« avec style "…" »). */
      classes: string[];
      /** Pour un lien : l'écran visé. */
      cible?: string;
      /** Pour un lien vers une page à paramètre ou à filtre : les valeurs données. */
      arguments?: ArgumentsPage;
      /** « avec ancre "desserts" » : l'endroit de la page où un lien peut mener. */
      ancre?: string;
      /** Pour un lien : « carte#desserts » / « #desserts », l'ancre visée (sur la page `cible`, ou sur la page courante). */
      versAncre?: string;
      /** Pour un lien : une adresse externe (https://, http://, mailto:, tel:). */
      externe?: string;
      /** « vers "https://wa.me/…?text={message}" » : l'adresse externe à trous, lue au moment d'afficher. */
      externeValeur?: Valeur;
      /** « lien "Notre site" vers site » : l'adresse entière lue au moment d'afficher ; externe (https, mailto, tel) ou du site. */
      adresseValeur?: Valeur;
      /** « avec nouvel onglet ». */
      nouvelOnglet?: boolean;
      /** Pour un champ qui a une sorte ou des options : comment on y écrit, et ce qui est vérifié. */
      saisie?: Saisie;
      /** Une icône avant le texte (`avec icone "panier"`). */
      reglages?: Reglages;
      /** Une image : sa description, son fichier local et ses réglages. */
      image?: ImageRI;
      /** « avec raccourci "controle+k" » : les touches, sous leur forme canonique. */
      raccourci?: string;
      /** « avec annonce » : une région vivante (aria-live). */
      annonce?: boolean;
      /** « avec mise en forme » : l'écriture courante des IA (gras, listes, code, liens) est lue dans le texte (commun/mise-en-forme.ts). */
      miseEnForme?: boolean;
      /** « avec desactive [si …] » : visible, mais on ne peut pas cliquer ; `true` : toujours. */
      desactive?: Test | true;
      /** « avec enfonce [si …] » : un bouton à deux états (aria-pressed, trait « sélectionné ») ; `true` : toujours. */
      enfonce?: Test | true;
      /** Un onglet ou le titre d'un déroulant (cibles/commun/elements-dessines.ts) : l'état est « aria-selected » ou « aria-expanded ». */
      ouvrant?: 'onglet' | 'deroulant';
      /** « avec style "allume" si nuit » : des classes de plus, seulement quand la condition est vraie. */
      classesSi?: { classes: string[]; si: Test }[];
      ligne: number;
    }
  /**
   * Un élément d'écran d'une ligne : icône, badge, avatar, progression,
   * chargement, étoiles, compteur, code QR. `contenu` est sa valeur (le
   * texte du badge, le nombre de la progression, la variable du compteur).
   */
  | {
      type: 'widget';
      genre: GenreWidget;
      id: string;
      contenu: Valeur;
      options: Option[];
      classes: string[];
      reglages: Reglages;
      minimum?: number;
      maximum?: number;
      /** « progression lus avec maximum serie.tomes » : le maximum lu dans une valeur. */
      maximumValeur?: Valeur;
      /** « fichier "Choisir" dans photo … » : ce que le choix accepte et la variable qui le reçoit. */
      fichier?: ChoixFichierRI;
      /** Un audio : sa description et sa transcription, avec leurs {variables}. */
      textes?: { description?: Valeur; transcription?: Valeur };
      /** « avatar … avec nom "Ouvrir le profil" » : le nom qu'un clic vise, lu sur le bouton que l'avatar devient alors. */
      nom?: string;
      /** Ce nom, avec ses {valeurs} : ce que lit le lecteur d'écran. */
      nomLu?: Valeur;
      ligne: number;
    }
  /**
   * Un formulaire : ses champs et ses boutons, envoyés ensemble (touche
   * Entrée ou bouton). Son gestionnaire de soumission le vise par `id`.
   */
  | { type: 'formulaire'; id: string; nom: string; reglages?: boolean; classes?: string[]; corps: NoeudVue[]; ligne: number }
  /**
   * Un bloc de mise en page (« section », « bloc », « ligne », « colonne »,
   * « grille ») : il regroupe des nœuds, que le CSS met en forme.
   */
  | {
      type: 'bloc';
      genre: GenreBloc;
      /** Une partie d'un tableau dessiné : la balise que le site lui donne (cibles/commun/tableaux-dessines.ts). */
      balise?: string;
      /** Un composant natif ; sans lui, le bloc et ses enfants font l'équivalent. */
      natif?: { genre: 'outils' | 'vide' | 'recherche' | 'glisser' | 'options' | 'actualiser' | 'groupe' | 'table'; icone?: string; variable?: string; indice?: string; colonnes?: string[]; /** « action en glissant vers la droite » ; sans lui, vers la gauche. */ sens?: 'droite' };
      /** « sur application : », « sur site : ». */
      plateforme?: string;
      /** Un « deroulant » posé dans un « menu » : un sous-menu ; « colonne » dans un « menu vertical », « ligne » sinon. */
      sousMenu?: 'ligne' | 'colonne';
      options: Option[];
      classes: string[];
      /** « ligne avec style "nuit" si nuit : » : des classes qui suivent une condition. */
      classesSi?: { classes: string[]; si: Test }[];
      /** « avec ancre "desserts" » : un endroit de la page où un lien peut mener. */
      ancre?: string;
      /** « avec largeur reglable dans largeur_menu » : la variable (un nombre de points, ou rien). */
      largeurReglable?: string;
      /** « avec nom "Largeur de la liste" » : ce que le lecteur d'écran lit sur le bord ; sans lui, « Régler la largeur ». */
      nomDuBord?: Valeur;
      /** « avec aide "Glisse pour agrandir" » : lue après ce nom. */
      aideDuBord?: Valeur;
      /** La largeur que cette variable déclare : un double-clic y revient. Sans elle, celle du CSS. */
      largeurDeDepart?: number;
      corps: NoeudVue[];
      /** `onglet "Avis"`, `deroulant "Détails"` : le titre. */
      titre?: Valeur;
      reglages?: Reglages;
      /**
       * L'état caché des blocs qui s'ouvrent : l'onglet ouvert (nombre) pour des onglets,
       * l'index ouvert pour un accordéon, ouvert ou non (booléen) pour un deroulant seul.
       * Un onglet ou un deroulant d'un groupe porte celui de son groupe et son `index`.
       */
      etat?: string;
      index?: number;
      /** « avec nom "catalogue" » : l'identifiant du bloc, visé par « arrive en bas de ». */
      id?: string;
      ligne: number;
    }
  /**
   * Une carte : son nom (lu par les lecteurs d'écran), son centre
   * et son zoom quand ils sont écrits (sinon elle s'ajuste à ses marqueurs), ses tuiles, et
   * ses marqueurs (des `marqueur`, dans des `repetition` et des `condition`).
   */
  | {
      type: 'carte';
      id: string;
      nom: Valeur;
      latitude?: Valeur;
      longitude?: Valeur;
      zoom?: Valeur;
      /** Un autre fournisseur de tuiles : son adresse et son attribution (toujours affichée). */
      tuiles?: { adresse: string; attribution: string };
      classes: string[];
      corps: NoeudVue[];
      ligne: number;
    }
  /** Un marqueur d'une carte : son nom (la bulle), son adresse facultative, sa position. */
  | { type: 'marqueur'; nom: Valeur; adresse?: Valeur; latitude: Valeur; longitude: Valeur; ligne: number }
  /** Un graphique : la géométrie est calculée par chaque cible. */
  | GraphiqueRI
  | TableauDonneesRI
  /** Une scène et ses formes (jeux.ts). */
  | SceneRI
  | FormeRI
  /** « vue de dessus » : la case de la mini-carte, seulement dans `SceneRI.parDessus` (src/ri/jeux.ts). */
  | VueDessusRI
  /** « sous page » : l'endroit où la page montre sa sous-page. */
  | { type: 'sousPage'; ligne: number }
  /**
   * « fenetre "Détails" : » : fermée au départ ; « montrer » l'ouvre et
   * « cacher » la ferme, par l'état de visibilité de son `id`.
   */
  | { type: 'fenetre'; id: string; titre: string; titreLangues?: TexteEnLangues; description?: string; descriptionLangues?: TexteEnLangues; obligatoire?: boolean; classes: string[]; corps: NoeudVue[]; ligne: number }
  | { type: 'condition'; test: Test; alors: NoeudVue[]; sinon: NoeudVue[]; ligne: number }
  | {
      type: 'repetition';
      variable: string;
      typeVariable: TypeValeur;
      liste: Valeur;
      corps: NoeudVue[];
      /** Les événements écrits dans la boucle : ils voient sa variable. */
      gestionnaires: Gestionnaire[];
      /** Le nom que ces événements donnent à la position de la ligne touchée (1 pour la première), s'ils en ont besoin (boucles.ts). */
      rang?: string;
      /** « avec deplacement » : les éléments se déplacent ; la liste est une variable de la page. */
      deplacement?: boolean;
      /** « avec animation » : les lignes glissent quand la liste change (moteur de rendu). */
      animation?: boolean;
      ligne: number;
    }
  /** Un composant placé dans la vue : « Carte avec titre "…" ». */
  | { type: 'composant'; nom: string; proprietes: { nom: string; valeur: Valeur }[]; ligne: number }
  /** Une variable déclarée dans un bloc de la vue (si, pour chaque). */
  | { type: 'locale'; nom: string; typeValeur: TypeValeur; valeur: Valeur; ligne: number; /** Ce calcul peut échouer (« element 1 de lignes ») : il ne se lit que là où il sert (calculs-de-bloc.ts). */ fragile?: true };

/**
 * La sorte d'un champ (une idée, pas une balise) : chaque cible choisit sa
 * saisie (clavier, case, liste).
 */
export type SorteSaisie =
  | 'texte'
  | 'email'
  | 'telephone'
  | 'nombre'
  | 'date'
  | 'heure'
  | 'motDePasse'
  | 'texteLong'
  | 'code'
  | 'adresseWeb'
  | 'case'
  | 'choix'
  | 'liste';

export interface Saisie {
  sorte: SorteSaisie;
  /** Un choix ou une liste déroulante : la liste des valeurs possibles (des textes). */
  parmi?: Valeur;
  /** Ce que la personne lit pour chaque valeur de `parmi`, dans le même ordre ; sans elles, la valeur elle-même. */
  etiquettes?: Valeur;
  /** Vérifié avant l'envoi du formulaire, comme les bornes d'un nombre. */
  obligatoire?: boolean;
  /** Une case dessinée en glissière (« avec interrupteur »). */
  interrupteur?: true;
  /** Le texte gris d'un champ vide. */
  indice?: string;
  /** Le même texte dans chaque langue du site, s'il en a plusieurs versions. */
  indiceLangues?: TexteEnLangues;
  /** Un indice avec des {variables} (« {reglage.boutique} ») : sa valeur, calculée à l'affichage. */
  indiceValeur?: Valeur;
  /** « avec valeur nom » : ce que le champ contient au départ ; il suit cette valeur tant qu'il lui est égal. */
  valeur?: Valeur;
  minimum?: number;
  maximum?: number;
}

export interface Gestionnaire {
  /** Écrit dans « sur site : », « sur macos : »… : l'événement ne vaut que là (« site », « ios+macos »). */
  plateforme?: string;
  declencheur:
    | 'clic'
    | 'survol'
    | 'soumission'
    | 'chargement'
    /** Une minuterie écrite dans la page (« apres 3 secondes : ») : elle démarre à l'ouverture de la page. */
    | 'minuterie'
    /** « appuie sur "controle+k" » : `touches` ; avec « dans "x" », les cibles. */
    | 'touche'
    /** « ecrit dans "x" » : à chaque changement de la valeur du champ. */
    | 'saisie'
    /** « arrete d'ecrire dans "x" » : après `millisecondes` sans frappe. */
    | 'pauseSaisie'
    /** « change "x" » : le geste de la personne sur une case, un choix, une liste, une date ou une heure ; jamais une valeur posée par la page. */
    | 'changement'
    /** « colle un fichier dans "x" dans piece » : une fois par fichier collé ; la première action le donne à la variable. */
    | 'collage'
    /** « arrive en bas de "x" » : le bas du bloc devient visible (et le bouton « Voir plus »). */
    | 'bas'
    /** « l'ordre de taches change » : après chaque déplacement d'un élément de la liste. */
    | 'ordre'
    /** « glisse vers la gauche sur "x" » : un geste sur le bloc (`cibles`), dans le sens `sens`. */
    | 'glisse'
    /** Une commande d'un « menu de l'application ». */
    | 'commandeMenu'
    /** « en arriere plan : » : quand le système réveille l'application. */
    | 'arrierePlan'
    /**
     * « la vue web "service" change d'adresse » : après chaque page ouverte dans la vue web (`cibles`) ;
     * les actions lisent la nouvelle adresse dans la variable « adresse ».
     */
    | 'adresseVueWeb'
    /** « a chaque image : » : 60 fois par seconde (jeux.ts) ; `tantQue` peut l'arrêter. Ses actions commencent par la locale « ecart ». */
    | 'image'
    /** « quand l'utilisateur touche "terrain" » : `cibles` est la scène ; ses actions commencent par la locale « point ». */
    | 'toucheScene'
    /** « quand un evenement "tour" arrive » : `cibles` est le nom de l'événement ; ses actions lisent « evenement » et « expediteur ». */
    | 'evenementSalon'
    /** « quand la fenetre "…" se ferme » : `cibles` est l'identifiant de la fenêtre ; après chaque passage d'ouverte à fermée. */
    | 'fermetureFenetre';
  /** Pour une commande de menu : le menu et son titre. */
  menu?: string;
  titreCommande?: string;
  /** Les éléments visés (vide pour « chargement »). */
  cibles: string[];
  actions: Action[];
  /** Les touches, écrites sous leur forme canonique (« controle+maj+a »). */
  touches?: string;
  /** « glisse vers la gauche » : le sens du geste. */
  sens?: 'gauche' | 'droite' | 'haut' | 'bas';
  millisecondes?: number;
  /** Un chargement qui se rejoue sans conséquence : il se refait quand un envoi « hors ligne » est refusé, et au retour du serveur. */
  relisible?: true;
  /** Un chargement qui envoie quelque chose : il se refait au retour du serveur seulement si une lecture a été coupée avant tout envoi. */
  reprenable?: true;
  /** L'événement n'est actif que tant que ce test est vrai. */
  tantQue?: Test;
  /** Le texte du bouton « Voir plus » ; null : pas de bouton. */
  bouton?: string | null;
  /** La variable de liste réordonnée. */
  variable?: string;
  ligne: number;
}

/** Un morceau d'une adresse à valeurs : du texte, ou une valeur encodée au moment de l'envoi. */
export type MorceauAdresseRI = { texte: string } | { valeur: Valeur };

/**
 * Une action, avec la ligne Humalis qui l'a écrite (ligne fusionnée du
 * projet, voir src/fichiers.ts) : les cibles s'en servent pour relier le code
 * produit au fichier Humalis (cartes de sources, tables de lignes).
 */
/** « se connecter avec google par "auth/externe" de la source "atelier" avec code … » : les routes d'une API existante. */
export interface ConnexionExterneRI {
  prefixe: string;
  source: string;
  code?: Valeur;
}

export type Action = ActionSeule & { ligne?: number };

type ActionSeule =
  /** « recommencer la simulation "salle" ». */
  | { type: 'recommencerSimulation'; monde: string }
  | { type: 'persistance'; valeur: Extract<Valeur, { type: 'generaliste' }> }
  /** Le multijoueur (salons.ts) : entrer dans un salon (creer, rejoindre), le quitter, partager une fiche, envoyer un événement. */
  | { type: 'salon'; operation: 'creer' | 'rejoindre' | 'quitter' | 'partager' | 'evenement'; salon?: string; code?: Valeur; valeur?: Valeur; evenement?: string }
  /** Parler en direct avec une IA, arrêter les sons, revenir en bas d'un fil (src/parser/voix.ts). */
  | ActionVoixRI
  /** « jouer le son "…" », « jouer la musique "…" en boucle », « arreter la musique » (jeux.ts). */
  | ActionSonRI
  | ActionPhysiqueRI
  | ActionJouerSequenceRI
  /** « pour chaque i de a a b sur la carte graphique : » (gpu.ts). */
  | ActionParalleleRI
  | { type: 'optimiste'; corps: Action[]; variables: string[] }
  /** « recharger produits » : relance la requête de la variable, sans le cache. */
  | { type: 'recharger'; variable: string }
  /** « relire la page » : son chargement et celui de ses composants, avec des réponses neuves. */
  | { type: 'relirePage' }
  | {
      type: 'message';
      genre: 'info' | 'erreur' | 'reussite' | 'avertissement';
      texte: Valeur;
      /** « pendant 10 secondes » : en millisecondes. */
      duree?: Valeur;
      /** « sans disparaitre ». */
      persistant?: boolean;
      /** « avec action "Annuler" : » : le bouton du message et ce qu'il fait. */
      action?: { libelle: string; actions: Action[] };
    }
  /**
   * « apres 3 secondes : », « toutes les 5 secondes : » : une minuterie, annulée
   * quand la page est quittée. `tantQue` : elle n'existe que tant que le test est vrai.
   */
  | { type: 'minuterie'; mode: 'apres' | 'toutes'; millisecondes: Valeur; tantQue?: Test; corps: Action[] }
  /**
   * « noter panier et total » : les valeurs écrites dans la console du
   * développement, avec leur lieu (« boutique.humalis:12 »). `titre` : un
   * texte écrit tel quel (« noter "Après paiement" et total »). Rien en
   * production.
   */
  | { type: 'note'; valeurs: { libelle: string; valeur: Valeur; titre?: boolean }[]; /** « journal … » : écrit aussi en production ; la première valeur est le message. */ niveau?: NiveauJournal }
  /** « journal a partir de avertissement », « journal en json » (bloc programme). */
  | { type: 'reglageJournal'; seuil?: NiveauJournal; json?: true }
  /** « copier code » ; `message` null : sans message. */
  | { type: 'copie'; valeur: Valeur; message: string | null; texte?: Valeur }
  /** « partager … » : la feuille de partage du système, sinon le lien copié. */
  | { type: 'partage'; texte: Valeur; titre?: Valeur; lien?: { externe: string } | { ecran: string; arguments?: ArgumentsPage } }
  /** « confirmer "…" : … sinon : … » : une question, Oui ou Non. */
  /** `ouiEnLangues`, `nonEnLangues` : les deux boutons dans chaque langue de l'application (bloc « traductions », ou les mots de Humalis). */
  | { type: 'confirmation'; question: Valeur; oui: string; non: string; ouiEnLangues?: Valeur; nonEnLangues?: Valeur; alors: Action[]; sinon: Action[] }
  | { type: 'visibilite'; ids: string[]; visible: boolean }
  /** `nouvelOnglet` : « bouton "Acheter" vers "https://…" » ouvre le site à côté (un nouvel onglet, le navigateur des apps). */
  | { type: 'navigation'; ecran: Valeur; arguments?: ArgumentsPage; continuer?: boolean; nouvelOnglet?: true }
  /** « changer categorie par "costumes" » : change le filtre dans l'adresse (rien l'enlève). */
  | { type: 'filtre'; nom: string; valeur: Valeur }
  /** « revenir » : le retour du navigateur ; avec `vers`, la page où aller si l'on n'a pas d'historique. */
  | { type: 'retour'; vers?: string }
  | { type: 'changerTexte'; ids: string[]; texte: Valeur }
  /** « vider champ "Message" » : le champ revient à vide. */
  | { type: 'viderChamp'; id: string }
  /** « remplir champ "Adresse" avec habituelle » : le champ prend cette valeur. */
  | { type: 'remplirChamp'; id: string; valeur: Valeur }
  /** « changer theme par sombre » : le choix du visiteur, gardé par son appareil. */
  | { type: 'theme'; valeur: 'clair' | 'sombre' | 'automatique' | 'bascule' }
  /** « changer langue par anglais » : le choix de la personne, gardé par son appareil. */
  /** Le code d'une langue du bloc « langues », ou « automatique » : le choix gardé s'efface. */
  | { type: 'langue'; code: string }
  /** « rendre … » : la valeur d'une fonction. */
  | { type: 'rendre'; valeur: Valeur }
  /** « produire n » : la valeur suivante d'une suite ; la fonction attend la demande d'après (JavaScript : « yield »). */
  | { type: 'produire'; valeur: Valeur }
  /** `champs` : « changer client.adresse.rue par … », le chemin dans la fiche ; `position` : « changer element i de nombres par … ». */
  /** `retraitCle` : « retirer la cle k de d » (la valeur ne sert pas). */
  | { type: 'affectation'; nom: string; champs?: string[]; position?: Valeur; cle?: Valeur; retraitCle?: true; valeur: Valeur }
  /** Dans un programme : lire un fichier dans une variable, écrire ou ajouter un texte dans un fichier. */
  | { type: 'xml'; nom: string; valeur: Valeur }
  | { type: 'archive'; operation: 'lister' | 'lire' | 'lireOctets' | 'extraire' | 'creerDossier' | 'creerFichiers'; archive: Valeur; autre?: Valeur; variable?: string }
  | { type: 'fichier'; operation: 'lire' | 'lireOctets' | 'ecrire' | 'ajouter'; chemin: Valeur; valeur?: Valeur; variable?: string }
  /** « enregistrer img dans "vue.png" » : écrit une image. */
  | { type: 'enregistrerImage'; image: Valeur; chemin: Valeur; ligne: number }
  /** « etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage ». */
  | { type: 'etalonnerCamera'; images: Valeur; colonnes: Valeur; lignes: Valeur; tailleCase: Valeur; variable: string; ligne: number }
  /** Dans un programme : « quitter avec le code 1 ». */
  | { type: 'quitter'; code: Valeur }
  /** « refuser "…" » : une erreur avec ce message, que « essayer … si erreur » rattrape (« raison »). */
  | { type: 'refus'; message: Valeur }
  /** « attendre 2 secondes » : `millisecondes` par unité de la durée. */
  | { type: 'attente'; duree: Valeur; millisecondes: number }
  /** « lancer tache f(x) avec relance 3 fois », sans « dans » : f travaille à côté. Avec « dans t », c'est la valeur `tacheLancee` donnée à t. */
  | { type: 'lancementTache'; fonction: string; arguments: Valeur[]; relances: number; ligne: number }
  /** « attendre t », « arreter t ». */
  | { type: 'finDeTache'; operation: 'attendre' | 'arreter'; tache: Valeur }
  /** « envoyer v dans m », « fermer m ». « recevoir v depuis m » est la valeur `reception` donnée à v. */
  | { type: 'canal'; operation: 'envoyer' | 'fermer'; canal: Valeur; valeur?: Valeur }
  /** « en meme temps : » : chaque action est lancée en même temps ; la suite attend qu'elles soient toutes finies. */
  | { type: 'enMemeTemps'; corps: Action[] }
  /** Dans un programme : « creer le dossier », « supprimer le fichier », « lancer la commande … avec … dans … ». */
  | { type: 'systeme'; operation: 'creerDossier' | 'supprimerFichier' | 'commande'; chemin: Valeur; arguments?: Valeur; variable?: string }
  /**
   * Dans un programme, le réseau : écouter un port (TCP, UDP ; `corps` sert chaque client ou message, nommé `nom`), se
   * connecter (TCP, WebSocket ; la connexion dans `variable`), envoyer, recevoir, fermer, répondre, arrêter d'écouter.
   */
  | {
      type: 'reseau';
      operation: 'ecouter' | 'connecter' | 'envoyer' | 'recevoir' | 'fermer' | 'arreter' | 'envoyerUdp' | 'repondre';
      protocole?: 'tcp' | 'udp' | 'websocket';
      port?: Valeur;
      adresse?: Valeur;
      valeur?: Valeur;
      nom?: string;
      variable?: string;
      corps?: Action[];
    }
  | { type: 'locale'; nom: string; typeValeur: TypeValeur; valeur: Valeur }
  /** Les variables telles qu'elles sont avant l'événement : ce qu'un envoi « hors ligne » change à l'écran se garde avec lui. */
  | { type: 'photoEcran'; numero: number; variables: { nom: string; repere: string; forme: FormeGardee }[]; /** Reprise en route : après une réponse neuve, après un envoi. */ encore?: true }
  /** Une page préparée d'avance, trop longue pour une seule fonction : un de ses morceaux (src/cibles/android/lectures-gardees.ts). */
  | { type: 'appelDePreparation'; nom: string }
  /** L'embarqué : « allumer led », « eteindre led », « basculer led », « regler ventilateur a 60 % » (`valeur` en pourcents). */
  | { type: 'broche'; operation: 'allumer' | 'eteindre' | 'basculer' | 'regler'; broche: string; valeur?: Valeur }
  /** « ecrire [0xF4, 0x27] sur capteurs a 0x76 » ; sans `bus` : dans un pilote, vers son appareil. */
  | { type: 'bus'; operation: 'ecrire'; genre: 'i2c' | 'spi' | 'serie'; bus?: string; adresse?: Valeur; valeur: Valeur }
  /** « meteo.preparer() » seul sur une ligne. */
  | { type: 'appelPilote'; appareil: string; fonction: string; arguments: Valeur[] }
  /** Wi-Fi, « publier », « notifier », « mettre a jour depuis … signee par … », « valider la mise a jour », « dormir ». */
  | { type: 'carte'; operation: 'wifi' | 'publier' | 'notifier' | 'mettreAJour' | 'valider' | 'dormir'; valeurs: Valeur[]; nom?: string; front?: 'monte' | 'descend' }
  /** « publier odometrie sur "/odom" », « passer en etat "urgence" », « arreter les moteurs », « rendre "…" », « changer batterie par mesure ». */
  | { type: 'ros'; operation: 'publier' | 'etat' | 'arreter' | 'rendre' | 'copier'; noms: string[]; valeur?: Valeur }
  | {
      type: 'requete';
      adresse: string;
      /** « organisations/{organisation}/problemes » : les morceaux de l'adresse ; présent, il remplace `adresse` (voir cibles/commun/adresses.ts). */
      morceaux?: MorceauAdresseRI[];
      /** « … hors ligne » : sans réseau, l'envoi attend le retour de la connexion. */
      enAttente?: boolean;
      /** « hors ligne » vers une source : la photo de l'écran d'avant (`photoEcran`), si l'événement a changé quelque chose. */
      photo?: number;
      /** Une lecture : la forme de sa réponse, et les variables qu'elle remplit (src/ri/envois-gardes.ts). */
      pose?: { forme: FormeGardee; variables: { nom: string; /** Son nom dans toute l'application (« accueil.lot »). */ repere: string; chemin: string[] }[] };
      /** Vers une route « avec verification humaine » : le jeton du contrôle part dans l'en-tête x-human-token. */
      verificationHumaine?: boolean;
      /** Avec des données, la requête envoie ; sans données, elle lit. */
      /** « lireUn » : un seul élément, par l'identifiant donné dans `donnees`. */
      mode: 'lire' | 'envoyer' | 'lireUn';
      donnees: Valeur[];
      /** Les noms écrits (« avec customer = client ») ; sinon celui de la variable ou du champ. */
      cles?: (string | undefined)[];
      /** La variable qui reçoit la réponse. */
      resultat?: string;
      /** « … en direct » : relue quand le serveur annonce un changement sur cette route. */
      direct?: boolean;
      /** « pages gardees sur l'appareil » : comment la réponse gardée sert (src/ri/lectures-gardees.ts). */
      garde?: 'montrer' | 'rejouer' | 'peindre' | 'noter' | 'preparer';
      /** Le temps réel : ce qui se passe après chaque lecture réussie. */
      suite?: Action[];
      /** « de la source "boutique" » : l'API visée. */
      source?: string;
      /**
       * Les paramètres d'adresse d'une lecture : « filtrant par k = v » pour une source ; sans source,
       * le morceau d'une liste du serveur du fichier (« par 20 » : limite, depuis).
       */
      filtrant?: { cle: string; valeur: Valeur }[];
      /** Le chemin de la valeur utile dans la réponse de la source (« products »). */
      dans?: string;
      /** « et rend un son / une image / un fichier » : réponse binaire gardée en mémoire. */
      rend?: 'son' | 'image' | 'fichier';
      /** « … et recevoir chaque evenement : » : la réponse arrive peu à peu ; `corps` se joue à chaque fiche, nommée `recu`. */
      recu?: { nom: string; type: TypeValeur };
      corps?: Action[];
    }
  /** « supprimer p de "produits" » : sur le serveur, par l'identifiant de la donnée. */
  | { type: 'suppression'; adresse: string; morceaux?: MorceauAdresseRI[]; objet: Valeur; source?: string; /** Le corps que demande l'API : « avec confirmation = nom_tape ». */ confirmations?: { champ: string; valeur: Valeur }[]; /** L'adresse désigne déjà l'objet : son identifiant ne s'y ajoute pas. */ seul?: true; enAttente?: boolean; photo?: number }
  /** « modifier p dans "produits" avec prix = … » : seuls les champs nommés changent. */
  | { type: 'modification'; adresse: string; morceaux?: MorceauAdresseRI[]; objet: Valeur; changements: { champ: string; valeur: Valeur }[]; source?: string; remplacement?: boolean; /** L'adresse désigne déjà l'objet : son identifiant ne s'y ajoute pas. */ seul?: true; enAttente?: boolean; photo?: number }
  /** « envoyer fichier photo vers "…" de la source "…" » : le fichier choisi, avec sa progression. */
  | {
      type: 'envoiFichier';
      variable: string;
      adresse: string;
      morceaux?: MorceauAdresseRI[];
      source: string;
      /** Le fichier seul comme corps ; sinon un formulaire (multipart) sous le nom `champ`. */
      corpsBrut: boolean;
      /** La route modifie : PATCH, ou PUT « par remplacement ». Absente : POST. */
      methode?: 'PATCH' | 'PUT';
      champ: string;
      /** La variable nombre qui reçoit 0 à 100. */
      suivi?: string;
      /** La variable qui reçoit la réponse. */
      resultat?: string;
      /**
       * Une route du serveur du projet (« envoyer fichier f vers "tomes" avec … », sans source) dont la donnée a un champ
       * fichier : `champ` est ce champ ; `champs`, les autres champs de la fiche, envoyés dans le même formulaire.
       */
      serveurDuProjet?: true;
      champs?: { champ: string; valeur: Valeur }[];
      /** La ligne Humalis : une cible qui ne sait pas encore envoyer au serveur du projet la cite dans son refus. */
      ligne?: number;
    }
  /** `unique` : la liste est un ensemble ; la valeur n'est ajoutée que si elle n'y est pas. */
  | { type: 'ajout'; liste: string; valeur: Valeur; unique?: true }
  /** Retire la première valeur égale ; ne fait rien si la liste ne la contient pas. */
  | { type: 'retrait'; liste: string; valeur: Valeur }
  | { type: 'si'; test: Test; alors: Action[]; sinon: Action[] }
  /** « tant que … : », « repeter n fois : », « arreter », « passer au suivant » (tâche 1). */
  | { type: 'tantQue'; test: Test; corps: Action[] }
  /** « essayer : … si erreur : … » : la première erreur arrête « corps » ; « siErreur » lit « raison ». */
  /** `implicite` : écrit par Humalis autour d'un événement qui peut refuser (refus.ts) ; les envois y gardent leur propre message, et l'événement s'arrête après « siErreur ». */
  | { type: 'essayer'; corps: Action[]; siErreur: Action[]; implicite?: true }
  | { type: 'repeter'; fois: Valeur; corps: Action[] }
  | { type: 'arreter' }
  | { type: 'passer' }
  /** « selon jour : cas "lundi" : … sinon : … » : le premier cas égal à la valeur. */
  | { type: 'selon'; valeur: Valeur; cas: { valeurs: Valeur[]; corps: Action[] }[]; sinon: Action[] }
  /**
   * La connexion au serveur, avec deux champs de la page : l'email, puis le
   * mot de passe. En cas d'échec, un message s'affiche et la suite des
   * actions ne s'exécute pas. La session est gardée par le serveur.
   */
  | { type: 'connexion'; email: Valeur; motDePasse: Valeur }
  /** « ouvrir la session avec reponse » : la réponse d'une API porte la session (token, refreshToken). */
  | { type: 'ouvertureSession'; reponse: Valeur }
  /** La même, avant d'ouvrir : une réponse de forme inconnue perd ses jetons (token, refreshToken). */
  | { type: 'retraitJetons'; nom: string }
  /** « se connecter avec google » : la fenêtre de Google, puis la session d'un compte déjà connu. */
  | { type: 'connexionGoogle'; externe?: ConnexionExterneRI }
  /** « se connecter avec apple ». */
  | { type: 'connexionApple'; externe?: ConnexionExterneRI }
  /** « se connecter par cle d'acces », « ajouter cle d'acces », « activer double authentification ». */
  | { type: 'compteSecurise'; quoi: 'connexionCle' | 'ajoutCle' | 'doubleAuthentification' }
  /** « signer defi.options avec cle d'acces dans signature » : la réponse WebAuthn d'une clé de l'appareil. */
  | { type: 'signatureDefi'; options: Valeur; resultat: string }
  /** « demander un accord a google dans accord » : code, preuve et retour, à échanger par le serveur (Mac et Windows). Sans identifiant, celui du serveur Humalis. */
  | { type: 'accordGoogle'; identifiant?: Valeur; resultat: string }
  /** « en base64 de piece », « octets de piece » : les octets du fichier choisi, lus juste avant l'action qui les emploie. Raté : comme un envoi refusé. */
  | { type: 'lectureFichier'; nom: string; fichier: Valeur }
  /** « changer le mot de passe avec … et … » : celui du compte connecté, vérifié par le serveur. */
  | { type: 'changementMotDePasse'; actuel: Valeur; nouveau: Valeur }
  /** « inviter champ "Adresse" comme admin » : un lien par e-mail. */
  | { type: 'invitation'; email: Valeur; role: string; groupe?: { champ: string; valeur: Valeur }; champs?: { champ: string; valeur: Valeur }[] }
  /** « changer compte de c avec telephone = … ». */
  | { type: 'changementCompte'; cible: Valeur; champs: { champ: string; valeur: Valeur }[] }
  /** « payer total pour commande ». */
  | { type: 'paiement'; adresse: string; objet: Valeur }
  /** « demander a ia "…" dans reponse ». */
  /** `comme` : la forme de la réponse ; `image` : une image jointe ; `appareil` : IA sur l'appareil. */
  | { type: 'demandeIa'; question: Valeur; variable: string; ia?: string; comme?: string; image?: Valeur; appareil?: true; ligne?: number }
  /** « parler a agent "conseiller" champ "question" dans reponse ». */
  | { type: 'parlerAgent'; agent: string; route: string; message: Valeur; variable: string; ligne: number; /** Un agent de l'appareil. */ appareil?: true; outils?: OutilAgentAppareilRI[] }
  /** « classer … parmi […] dans humeur » : `parmi` est le numéro de la liste dans le serveur. */
  | { type: 'classerIa'; valeur: Valeur; parmi: number; etiquettes: string[]; variable: string }
  /** « transcrire note dans texte_dit » : le son d'un fichier en texte, sur l'appareil. */
  | { type: 'transcription'; audio: Valeur; variable: string; ligne: number }
  /** « lire a voix haute texte_dit » : le texte lu par les voix du système. */
  | { type: 'lectureVoix'; texte: Valeur; ligne: number }
  /** « activer notifications » : cet appareil reçoit celles du compte. */
  | { type: 'activationNotifications' }
  /** « photo dans image ». */
  | { type: 'prisePhoto'; variable: string }
  /** Le fichier que la personne vient de coller, donné à la variable. */
  | { type: 'fichierColle'; variable: string }
  | { type: 'enregistrerAudio' | 'enregistrerVideo' | 'scannerDocument' | 'recadrerPhoto'; variable: string; sansFenetre?: boolean }
  /** « position dans lieu ». */
  | { type: 'localisation'; variable: string }
  /** « scanner code dans valeur ». */
  | { type: 'scanCode'; variable: string }
  /** « verifier identite : … sinon : … ». */
  | { type: 'verificationIdentite'; alors: Action[]; sinon: Action[] }
  /** « imprimer la page ». */
  | { type: 'impression'; ligne: number }
  /** « vibrer ». */
  | { type: 'vibration' }
  /** « afficher nonLues sur l'icone » : zéro efface le nombre. */
  | { type: 'nombreIcone'; valeur: Valeur }
  /** Un geste sur la réunion en cours : micro, caméra, écran, main ; « rejoindre » porte le nom de la salle. */
  | { type: 'gesteReunion'; geste: 'rejoindre' | 'quitter' | 'couperMicro' | 'activerMicro' | 'couperCamera' | 'activerCamera' | 'partagerEcran' | 'arreterPartage' | 'leverMain' | 'baisserMain'; valeur?: Valeur }
  /** « commencer activite "livraison" », « terminer activite … ». */
  | { type: 'activite'; mode: 'commencer' | 'terminer'; nom: string }
  /** « dire "…" » : la réponse d'une commande vocale. */
  | { type: 'dire'; texte: Valeur }
  /** « changer role de c en "vendeur" ». */
  | { type: 'changementRole'; cible: Valeur; role: Valeur }
  /** « demander un lien de mot de passe pour champ "Email" ». */
  | { type: 'demandeLienMotDePasse'; email: Valeur }
  /** « choisir le mot de passe avec champ "Nouveau" » : le jeton est dans l'adresse du lien. */
  | { type: 'choixMotDePasse'; nouveau: Valeur }
  /** « telecharger bon de commande de c » : le PDF arrive avec la session, sans ouvrir de page. */
  | { type: 'telechargementBon'; adresse: string; objet: Valeur }
  /** « telecharger "…" de la source "…" dans le fichier "export.json" » : la réponse d'une route, enregistrée dans un fichier. */
  | { type: 'telechargementSource'; adresse: string; morceaux?: MorceauAdresseRI[]; source: string; fichier: Valeur; ligne: number }
  /** « telecharger commandes en csv » : le fichier se fait dans l'appareil. */
  | { type: 'telechargementCsv'; liste: Valeur; fichier: string }
  | { type: 'deconnexion' }
  /** « supprimer mon compte avec champ "Mot de passe" » : sans `motDePasse` pour un compte qui n'en a pas. */
  | { type: 'suppressionCompte'; motDePasse?: Valeur }
  /** « creer mon compte avec champ "Email" et champ "Mot de passe" [avec nom = champ "Nom"] » : POST /auth/inscription. */
  | { type: 'creationCompte'; email: Valeur; motDePasse: Valeur; champs?: { champ: string; valeur: Valeur }[] }
  /** « confirmer mon adresse » : POST /auth/confirmation avec le jeton lu dans l'adresse (#jeton=…). */
  | { type: 'confirmationAdresse' }
  /** « compter la reussite de l'experience "connexion" » : une fois par personne, vers le serveur ou la source. */
  | { type: 'reussiteExperience'; nom: string }
  | {
      type: 'repetition';
      variable: string;
      typeVariable: TypeValeur;
      liste: Valeur;
      corps: Action[];
      /** « pour chaque v dans m », m étant un canal : chaque valeur est attendue. */
      canal?: true;
      /** « pour chaque n dans pairs(10) » : une suite, parcourue à la demande ; « arreter » la ferme. */
      suite?: true;
    };

export type Valeur =
  /** L'embarqué : « bouton est appuye », « est haut », « est bas » (un booléen) ; « tension de sonde » (en volts). */
  | { type: 'lectureBroche'; lecture: 'appuye' | 'haut' | 'bas' | 'tension'; broche: string }
  /** « etat », « aucune commande depuis 500 millisecondes » (`duree` en microsecondes). */
  | { type: 'valeurRos'; lecture: 'etat' | 'aucune'; message?: string; duree?: number }
  /** « liste de nombres de 60 au plus » : une liste vide qui ne dépassera jamais `borne` éléments. */
  | { type: 'listeBornee'; de: 'nombre' | 'entier' | 'booleen' | 'texte'; borne: number }
  /** Ce qu'un bus rend : « lire 6 octets de capteurs a 0x76 au registre 0xF7 », « lire une ligne de gps », « echanger … avec ecran ». */
  | { type: 'lectureBus'; operation: 'lire' | 'lireLigne' | 'echanger'; genre: 'i2c' | 'spi' | 'serie'; bus?: string; adresse?: Valeur; registre?: Valeur; nombre?: Valeur; valeur?: Valeur }
  /** « meteo.temperature() » : la valeur que rend une fonction du pilote d'un appareil. */
  | { type: 'appelPilote'; appareil: string; fonction: string; arguments: Valeur[] }
  /**
   * Un texte ; un « {…} » au format français porte `format` (nombre, date et
   * devise), et un mot à accorder porte `pluriel`.
   */
  | {
      type: 'texte';
      /** « sans traduction » : la typographie française n'y touche pas (typographie.ts, qui retire cette marque). */
      telQuel?: true;
      parties: PartiesTexte;
      /**
       * Un texte qui a des versions dans d'autres langues : toutes les
       * versions, celle de la langue de base (`parties`) en premier. Absent
       * pour un texte d'une seule langue.
       */
      versions?: { code: string; parties: PartiesTexte }[];
    }
  | { type: 'nombre'; valeur: number }
  | { type: 'booleen'; valeur: boolean }
  | { type: 'liste'; elements: Valeur[] }
  | { type: 'variable'; nom: string }
  | { type: 'localeChargee'; cache: Valeur; depart: Valeur }
  /** « joueurs du salon » (`typeValeur` : la liste et ses champs), « le salon est connecte », le code du salon où l'on est. */
  | { type: 'salon'; operation: 'joueurs' | 'connecte' | 'code' | 'evenement' | 'expediteur'; typeValeur?: TypeValeur }
  | { type: 'champ'; id: string }
  | { type: 'calcul'; operateur: '+' | '-' | '*' | '/'; gauche: Valeur; droite: Valeur }
  /** Le nombre d'éléments d'une liste. */
  | { type: 'compte'; liste: Valeur }
  /** « fiche avec nom "Livre" et prix 12 ». */
  | { type: 'fiche'; champs: { nom: string; valeur: Valeur }[] }
  /** « remise(prix, 10) » : l'appel d'une fonction. `valeur` : « f(x) », f étant une valeur (un paramètre, une variable). */
  /** `attend` : la fonction attend (un canal, une tâche, une durée) ; son appel est attendu. */
  | { type: 'appel'; nom: string; arguments: Valeur[]; valeur?: true; attend?: true }
  /** Dans un programme : « fichiers du dossier "x" », « le fichier "x" existe », « environnement "PORT" ». */
  | { type: 'systeme'; operation: 'fichiers' | 'existe' | 'environnement' | 'lignes'; argument: Valeur }
  /** « double » sans parenthèses : la fonction écrite en haut du fichier, passée comme valeur. */
  | { type: 'fonctionNommee'; nom: string }
  /** « canal » : un canal vide. */
  | { type: 'canalVide' }
  /** « lancer tache f(x) dans t » : la tâche lancée, gardée dans t. */
  | { type: 'tacheLancee'; fonction: string; arguments: Valeur[]; relances: number; ligne: number }
  /** « recevoir v depuis m » : la prochaine valeur du canal, attendue. */
  | { type: 'reception'; canal: Valeur }
  /** « (n donne n * 2) » : une fonction sans nom ; le type de chaque valeur reçue et de ce qu'elle rend. */
  | { type: 'fonctionAnonyme'; parametres: { nom: string; type: TypeValeur }[]; corps: Valeur; retour: TypeValeur }
  /**
   * « transformer l avec f », « filtrer l avec f », « trier l avec f [decroissant] », « cumuler l avec f depuis v ».
   * `element` : le type des éléments de la liste ; `rendu` : ce que rend la fonction.
   */
  | { type: 'listeAvecFonction'; operation: 'transformer' | 'filtrer' | 'trier' | 'cumuler'; liste: Valeur; fonction: Valeur; depart?: Valeur; decroissant?: boolean; parallele?: true; ligne?: number; element: TypeValeur; rendu: TypeValeur }
  /** « moyenne de notes », « somme de … », « minimum de … », « maximum de … ». */
  | { type: 'agregat'; operation: 'moyenne' | 'somme' | 'minimum' | 'maximum'; liste: Valeur }
  /** « arrondi de x [a n chiffres] ». */
  | { type: 'arrondi'; valeur: Valeur; chiffres?: number }
  /** « hasard entre 1 et 6 » : un entier, bornes comprises. */
  | { type: 'hasard'; minimum: Valeur; maximum: Valeur }
  /** « de 1 a 3 » : les entiers du début à la fin (rien si la fin est plus petite), 10 000 au plus. */
  /** `positions` : les positions d'une liste (boucles.ts) ; une boucle les parcourt toutes, sans ce plafond. */
  | { type: 'intervalle'; debut: Valeur; fin: Valeur; positions?: true }
  /** « aujourd'hui », « maintenant », « … plus 3 jours », « jours entre … et … » : des dates en texte (AAAA-MM-JJ). */
  | { type: 'dateDuJour'; maintenant: boolean }
  | { type: 'dateDecalee'; date: Valeur; nombre: Valeur; unite: 'jours' | 'semaines' | 'mois'; signe: 1 | -1 }
  | { type: 'joursEntre'; debut: Valeur; fin: Valeur }
  /** « panier.prix » sur une liste : la liste des valeurs du champ. */
  | { type: 'champs'; liste: Valeur; champ: string }
  /** « produits dont … » : `champs` sont les noms lus sur chaque élément dans `test`. */
  | { type: 'filtre'; liste: Valeur; champs: string[]; test: Test }
  /** « non ouvert », « role est dans [...] » : une condition qui vaut vrai ou faux. */
  | { type: 'test'; test: Test }
  /** « "Lecture" si lecture sinon "Pause" » : la valeur au choix ; les deux valeurs ont le même type. */
  | { type: 'choix'; test: Test; alors: Valeur; sinon: Valeur }
  /** « trier … [par champ] [decroissant] » : des nombres ou des textes. */
  | { type: 'tri'; liste: Valeur; champ?: string; decroissant: boolean; genre: 'nombre' | 'texte' }
  /** « grouper produits par categorie » : des fiches { nom, elements }, dans l'ordre d'apparition. */
  | { type: 'groupement'; liste: Valeur; champ: string }
  /** « premier de … » : le premier élément, ou rien. */
  | { type: 'premier'; liste: Valeur }
  /** « majuscules de nom », « minuscules de … », « longueur de … ». */
  | { type: 'operationTexte'; operation: 'majuscules' | 'minuscules' | 'longueur' | 'initiales'; valeur: Valeur }
  /** « remplacer "a" par "b" dans nom ». */
  | { type: 'remplacement'; cherche: Valeur; remplace: Valeur; dans: Valeur }
  /** « les n premiers de … ». */
  | { type: 'premiers'; nombre: Valeur; liste: Valeur }
  /** « element 3 de nombres » : l'élément à cette position, la première étant 1 ; hors de la liste, une erreur. */
  | { type: 'element'; position: Valeur; liste: Valeur }
  /** « liste de 10 fois 0 » : n fois la même valeur (n entier, zéro ou plus). */
  | { type: 'listeRepetee'; nombre: Valeur; valeur: Valeur }
  /** « racine de x » ; « reste de a par b » (le signe suit a) ; « quotient de a par b » (la division entière, vers zéro). */
  | { type: 'operationNombre'; operation: 'racine' | 'reste' | 'quotient'; valeur: Valeur; diviseur?: Valeur }
  /** Le texte, le JSON et les dictionnaires : les arguments sont décrits avec `OperationGeneraliste` (src/parser/ast.ts). */
  | { type: 'generaliste'; operation: OperationGeneralisteNom; arguments: Valeur[] }
  /** « en json de reponse » : la donnée d'une source, avec les noms que son API leur donne (« refreshToken »). */
  | { type: 'nomsDeLApi'; source: string; valeur: Valeur }
  /** « p.prix » : le champ d'une donnée du serveur. */
  | { type: 'champDonnee'; objet: Valeur; champ: string }
  /** « utilisateur est connecte » (ou « admin ») : vrai ou faux, selon la session. */
  | { type: 'utilisateur'; etat: 'connecte' | 'admin' | `role:${string}` }
  /** « produits est en chargement » : l'état de la requête qui remplit la variable. */
  | { type: 'etatRequete'; variable: string; etat: 'chargement' | 'erreur' | 'introuvable' }
  /** « erreur de produits » : le message de la dernière requête refusée. */
  | { type: 'erreurRequete'; variable: string }
  /** « mouvement est reduit » : la personne a demandé de réduire les animations. */
  | { type: 'mouvementReduit' }
  /** « micro est coupe » d'une conversation, « un son joue », « "fil" est remonte » (`fil` : l'identifiant du bloc). */
  | { type: 'voix'; etat: 'microCoupe' | 'sonJoue' | 'filRemonte' | 'enregistre' | 'dicte' | 'dicteePossible'; fil?: string }
  /** « verification humaine » dans une action : le jeton du contrôle anti-robots de la page. */
  | { type: 'jetonVerification' }
  /** « adresse de la source "atelier" » : l'adresse de base de la source, telle que réglée pour la construction. */
  | { type: 'adresseSource'; source: string }
  | { type: 'themeSombre' }
  /** « theme est automatique » : le thème suit celui du système. */
  | { type: 'themeAutomatique' }
  /** « hors ligne » : le serveur n'est plus atteint ; « derniere lecture » : l'instant de sa dernière réponse à une lecture, ou rien. */
  | { type: 'horsLigne' }
  | { type: 'derniereLecture' }
  /** « langue est automatique » : la personne n'a pas choisi sa langue, l'application suit celle de l'appareil. */
  | { type: 'langueAutomatique' }
  /** « l'experience "connexion" » : le nom de la variante tirée pour cette personne (src/ri/experiences.ts). */
  | { type: 'experience'; nom: string }
  /** « rien » : pas encore de valeur. */
  | { type: 'rien' }
  /** Une valeur lue pendant une partie : touches, manette, doigt, collisions (jeux.ts). */
  | ValeurJeuRI
  /** « m fois n », « transformer … avec f », « somme de … » sur la carte graphique (gpu.ts). */
  | ValeurGpuRI
  /** Un tableau de données : son plan (src/ri/tableaux.ts). */
  | { type: 'tableau'; noeud: import('./tableaux.js').NoeudTableau }
  /** Une lecture d'un tableau qui rend autre chose qu'un tableau : « nombre de t », « t.prix », « somme de t.prix »… */
  | { type: 'lectureTableau'; lecture: import('./tableaux.js').LectureTableauRI; tableau: import('./tableaux.js').NoeudTableau }
  | import('./optim.js').ValeurOptimRI
  | import('./optim.js').ValeurFichierModeleRI
  | import('./optim.js').ValeurTourneesRI
  | import('./optim.js').ValeurEmploiDuTempsRI
  | import('./optim.js').ValeurAffecterRI
  | import('./symbolique.js').ValeurSymboliqueRI;

/** Une condition : une comparaison, ou deux conditions reliées par « et » ou « ou ». */
export type Test = TestSimple | TestCombine;

/** « stock est superieur a 0 et prix est inferieur a 20000 ». */
export interface TestCombine {
  operateur: 'et' | 'ou';
  gauche: Test;
  droite: Test;
}

/** Vrai pour « … et … » ou « … ou … ». */
export function estCombine(test: Test): test is TestCombine {
  return test.operateur === 'et' || test.operateur === 'ou';
}

export interface TestSimple {
  gauche: Valeur;
  operateur:
    | 'dans'
    | 'different'
  | 'egal'
    | 'inferieur'
    | 'superieur'
    | 'inferieurOuEgal'
    | 'superieurOuEgal'
    | 'vide'
    | 'vrai'
    | 'faux'
    | 'rien'
    | 'contient'
    | 'commencePar'
    | 'finitPar';
  droite?: Valeur;
  /** « n'est pas vide » : le contraire du test. */
  negation?: boolean;
}

export interface Option {
  nom: string;
  valeur: string;
}

/**
 * Les formes d'application spéciales. Ce qui s'affiche (widget, activité) est un écran ; ce qui agit (tuile,
 * commande vocale, partage reçu, fichier ouvert, menu clic droit, bouton de notification) est un écran dont
 * le gestionnaire « chargement » porte les actions, avec ses variables locales (partage, fichier, {produit}).
 */
export interface FormesRI {
  erreurArrive?: { capture: CaptureRI; ligne: number };
  widgets: { nom: string; taille?: 'petite' | 'moyenne' | 'grande'; vers?: string; actualiser?: { nombre: number; unite: 'minutes' | 'heures' }; ecran: Ecran; ligne: number }[];
  activites: { nom: string; ecran: Ecran; ligne: number; /** Elle porte le nom d'un appel « partout », et dure ce qu'il dure. */ appel?: true }[];
  raccourcisIcone: { titre: string; page: string; icone?: string; ligne: number }[];
  commandesVocales: { phrase: string; parametres: string[]; vers?: string; ecran: Ecran; ligne: number }[];
  demarrage?: { discret: boolean; ligne: number };
  recherches: { liste: string; titre: string; texte?: string; vers: string; ligne: number }[];
  tuiles: { nom: string; icone?: string; ecran: Ecran; ligne: number }[];
  minis: { nom: string; page: string; ligne: number }[];
  voitures: { nom: string; liste: string; titre: string; texte?: string; vers?: string; ligne: number }[];
  menusClicDroit: { titre: string; extensions: string[]; ecran: Ecran; ligne: number }[];
  claviers: { nom: string; touches: { texte: string; ecrit: string; ligne: number }[]; ligne: number }[];
  partageRecu?: { ecran: Ecran; ligne: number };
  fichiersOuverts: { extensions: string[]; ecran: Ecran; ligne: number }[];
  boutonsNotification: { bouton: string; ecran: Ecran; ligne: number }[];
  /** « donnee locale notes avec chiffree : » : une vraie base sur l'appareil (SQLite, IndexedDB). */
  donneesLocales: (DonneeLocaleOptions & { nom: string; ligne: number })[];
}

/* ─── L'embarqué ──────────────────────────────────────────────────────── */

export interface BrocheRI {
  nom: string;
  numero: number;
  mode: 'sortie' | 'entree' | 'modulation' | 'analogique';
  tirage?: 'haut' | 'bas';
  /** En hertz. */
  frequence?: number;
  /** Les bornes du rapport, en pourcents. */
  bornes?: { min: number; max: number };
  ligne: number;
}

export interface TacheRI {
  nom: string;
  /** En microsecondes ; sans période, la tâche tourne une fois (et peut boucler ou attendre un canal). */
  periode?: number;
  priorite: 'haute' | 'normale' | 'basse' | 'supervision';
  /** L'échéance d'un tour, en microsecondes. */
  echeance?: number;
  /** La zone de la tâche, en octets. */
  memoire: number;
  coeur?: number;
  corps: Action[];
  depasse?: Action[];
  ligne: number;
}

export type EvenementCarteRI =
  | { genre: 'interruption'; broche: string; front: 'monte' | 'descend' | 'change'; corps: Action[]; ligne: number }
  /** `periode` en microsecondes. */
  | { genre: 'minuterie'; periode: number; corps: Action[]; ligne: number }
  | { genre: 'wifi'; etat: 'coupe' | 'revient'; corps: Action[]; ligne: number }
  /** Un message reçu par un nœud ROS 2 (`recevoir` : son rang dans `ros.recevoirs`), un service appelé. */
  | { genre: 'message'; recevoir: number; corps: Action[]; ligne: number }
  | { genre: 'service'; service: number; corps: Action[]; ligne: number };

/** Un champ numérique d'un message ROS 2 : son chemin (« vitesse.lineaire.x »), la variable de la carte qui le porte. */
export interface ChampRosRI {
  chemin: string;
  variable: string;
  /** Une liste de nombres (les distances d'un LaserScan). */
  liste?: true;
  texte?: true;
  listeTextes?: true;
  booleen?: true;
  twist?: true;
}

/** Les nœuds ROS 2 d'un micrologiciel. */
export interface RosRI {
  types: Record<string, import('../parser/messages-ros.js').MessageRos>;
  messages: { nom: string; message: string; champs: ChampRosRI[]; ligne: number }[];
  noeuds: { nom: string; ligne: number }[];
  recevoirs: { noeud: number; nom: string; message: string; sujet: string; champs: ChampRosRI[]; ligne: number }[];
  /** Chaque couple (message, sujet) publié, par une minuterie ou dans un bloc. */
  publications: { noeud: number; variable: string; message: string; sujet: string; champs: ChampRosRI[] }[];
  services: { noeud: number; nom: string; ligne: number }[];
  parametres: { noeud: number; nom: string; ligne: number }[];
  /** Les états du robot ; « normal » est le premier. */
  etats: string[];
}

/** Une variable de la carte : statique, lue et changée sous une section critique (deux cœurs). */
export interface VariableCarteRI {
  nom: string;
  sorte: 'nombre' | 'entier' | 'booleen' | 'canal' | 'liste' | 'texte';
  /** La valeur de départ (nombre, booléen, ou texte d'une variable mémorisée). */
  depart?: number | boolean | string;
  /** « avec memorisee [en secret] » : gardée dans la mémoire flash (NVS) ; « gardee pendant le sommeil » : en mémoire RTC. */
  memorisee?: true;
  secret?: true;
  gardee?: true;
  /** Une liste bornée : la sorte de ses éléments et sa borne. */
  de?: 'nombre' | 'entier' | 'booleen' | 'texte';
  borne?: number;
  typeValeur: TypeValeur;
  ligne: number;
}

export interface MicrologicielRI {
  carte: string;
  ligne: number;
  corps: Action[];
  broches: BrocheRI[];
  taches: TacheRI[];
  evenements: EvenementCarteRI[];
  /** En microsecondes. */
  chienDeGarde?: number;
  variables: VariableCarteRI[];
  /** Les bus : leurs broches et leur fréquence (en hertz, ou en bauds pour une liaison série). */
  bus: { nom: string; genre: 'i2c' | 'spi' | 'serie'; broches: { role: string; numero: number }[]; frequence: number; ligne: number }[];
  /** Les appareils : leur bus, leur pilote, leur adresse (i2c). */
  appareils: { nom: string; bus: string; pilote: string; adresse?: number; ligne: number }[];
  /** La messagerie (MQTT) : son adresse et ses abonnements (« message » y est le texte reçu). */
  messagerie?: { adresse: Valeur; abonnements: { sujet: string; corps: Action[]; ligne: number }[]; ligne: number };
  bluetooth?: {
    nom: string;
    services: { uuid: string; caracteristiques: { variable: string; uuid: string; lecture: boolean; ecriture: boolean; notification: boolean; ligne: number }[]; ligne: number }[];
    ligne: number;
  };
  sommeilLeger?: true;
  ros?: RosRI;
}

export interface PiloteRI {
  nom: string;
  genre: 'i2c' | 'spi' | 'serie';
  adresse?: number;
  champs: { nom: string; typeValeur: TypeValeur }[];
  fonctions: FonctionRI[];
  ligne: number;
}

/**
 * Une expérience : ses variantes et leurs poids en pourcentage (total 100), sa gagnante (le test est fini : tout le
 * monde la voit, plus aucune mesure), et la source d'où viennent les poids et où vont les mesures.
 */
export interface ExperienceRI {
  nom: string;
  variantes: { nom: string; poids: number }[];
  gagnante?: string;
  source?: string;
  ligne: number;
}
