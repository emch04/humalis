/**
 * Les robots et les mondes simulés (Zone 5, phrases validées par le responsable le 10 décembre 2026) :
 *
 *     robot "base" :
 *         chassis : boite de 30 par 20 par 8 centimetres, 2 kilogrammes
 *         roue gauche : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a 0, 9, -2 centimetres
 *         moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par moteur_gauche et sens_gauche
 *         codeur gauche : sur roue gauche, 20 fentes par tour, vers codeur_gauche
 *         laser : sur le chassis a 0, 0, 6 centimetres, 360 rayons, de 0,1 a 8 metres, publie sur "/scan"
 *         contact : a l'avant du chassis, vers pare_chocs
 *
 *     monde "salle" :
 *         sol de 6 par 6 metres avec frottement 0,9
 *         cube "mur" a 3, 0, 0,5 de 0,1 par 6 par 1 metres
 *         robot "base" a 0, 0, 0 regardant vers 1, 0, 0
 *
 * Toutes les grandeurs sont rangées dans les unités du système international (mètres, kilogrammes, newtons mètres,
 * radians) : les unités sont exigées dans `robot` et `monde`, et converties à la lecture.
 */

export interface Vecteur3 {
  x: number;
  y: number;
  z: number;
}

export type FormePiece =
  | { genre: 'boite'; longueur: number; largeur: number; hauteur: number }
  | { genre: 'cylindre'; rayon: number; largeur: number }
  | { genre: 'sphere'; rayon: number }
  | { genre: 'modele'; fichier: string };

/** « roue gauche : cylindre de …, 60 grammes, a 0, 9, -2 centimetres ». La première pièce est le corps du robot. */
export interface PieceRobot {
  nom: string;
  forme: FormePiece;
  /** En kilogrammes ; absente, la compilation la refuse (pas de densité par défaut). */
  masse?: number;
  /** Le centre de la pièce, par rapport au centre de la première. */
  place: Vecteur3;
  ligne: number;
}

/** « moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par moteur_gauche et sens_gauche ». */
export interface MoteurRobot {
  nom: string;
  piece: string;
  /** Le couple le plus fort, en newtons mètres. */
  coupleMax: number;
  /** La broche en modulation qui donne la force du moteur, et la sortie qui donne son sens (pont en H). */
  modulation?: string;
  sens?: string;
  /** « commande par "/cmd_vel" » : une roue d'une base différentielle, commandée par les consignes (Twist) d'un sujet. */
  sujet?: string;
  ligne: number;
}

/** « codeur gauche : sur roue gauche, 20 fentes par tour, vers codeur_gauche ». */
export interface CodeurRobot {
  nom: string;
  piece: string;
  fentes: number;
  entree: string;
  ligne: number;
}

export type FaceContact = 'avant' | 'arriere' | 'gauche' | 'droite' | 'dessus' | 'dessous';

export type CapteurRobot =
  | { genre: 'laser'; nom: string; piece: string; place: Vecteur3; rayons: number; minimum: number; maximum: number; sujet: string; ligne: number }
  | { genre: 'camera'; nom: string; piece: string; place: Vecteur3; largeur: number; hauteur: number; champ: number; sujet: string; ligne: number }
  | { genre: 'centrale'; nom: string; piece: string; place: Vecteur3; sujet: string; ligne: number }
  | { genre: 'distance'; nom: string; piece: string; place: Vecteur3; minimum: number; maximum: number; sujet: string; ligne: number }
  | { genre: 'articulations'; nom: string; sujet: string; ligne: number }
  | { genre: 'contact'; nom: string; piece: string; face: FaceContact; entree: string; ligne: number };

export interface Robot {
  type: 'Robot';
  nom: string;
  /** « robot "bras" depuis "bras.urdf" » : le robot décrit dans un fichier URDF ou MJCF. */
  depuis?: string;
  pieces: PieceRobot[];
  moteurs: MoteurRobot[];
  codeurs: CodeurRobot[];
  capteurs: CapteurRobot[];
  ligne: number;
}

export type GenreFormeMonde = 'sol' | 'cube' | 'sphere' | 'cylindre' | 'modele';

/** Une forme du monde, avec les options des scènes 3d : « avec couleur rouge et masse 0,5 ». */
export interface FormeMonde {
  genre: GenreFormeMonde;
  /** « cube "mur" a … » : nommée pour les essais et les contacts. */
  nom?: string;
  place: Vecteur3;
  /** Boîte et sol : longueur (x), largeur (y), hauteur (z). */
  taille?: Vecteur3;
  rayon?: number;
  hauteur?: number;
  fichier?: string;
  /** Avec une masse, la forme bouge (on la pousse) ; sans masse, elle est fixe. */
  masse?: number;
  frottement?: number;
  rebond?: number;
  couleur?: string;
  ligne: number;
}

/** « robot "base" a 0, 0, 0 regardant vers 1, 0, 0 » : un robot posé dans le monde, par son point le plus bas. */
export interface RobotDansLeMonde {
  nom: string;
  place: Vecteur3;
  regard: Vecteur3;
  ligne: number;
}

export interface Monde {
  type: 'Monde';
  nom: string;
  /** « monde "entrepot" depuis "entrepot.sdf" » (ou un fichier MJCF). */
  depuis?: string;
  formes: FormeMonde[];
  /** « lumiere du soleil venant de 1, -2, -1 » : la direction de la lumière. */
  soleil?: Vecteur3;
  robots: RobotDansLeMonde[];
  ligne: number;
}

/** « simulation "salle" avec base_mobile et cerveau de 800 par 450 » : le monde joué dans la page (Zone 5, S6). */
export interface SimulationPage {
  type: 'SimulationPage';
  monde: string;
  /** Les nœuds lancés dans le monde (leurs fichiers sont cherchés dans le projet). */
  avec: string[];
  largeur: number;
  hauteur: number;
  ligne: number;
}

/** « recommencer la simulation "salle" » : le monde et ses programmes repartent du début. */
export interface RecommencerSimulation {
  type: 'RecommencerSimulation';
  monde: string;
  ligne: number;
}
