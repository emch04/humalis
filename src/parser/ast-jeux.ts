/**
 * L'arbre des jeux (plan 2026-12-01-jeux-et-gpu) : la scène et ses formes, les sons, et les valeurs
 * lues pendant une partie (touches tenues, manette, doigt, collisions).
 *
 *     scene "terrain" de 800 par 600 avec description "Le terrain" et fond "#101820" :
 *         rectangle a raquette.x, raquette.y de 100 par 12 avec couleur blanc
 *         cercle a balle.x, balle.y de rayon 8 avec couleur "#FFD23F"
 *     a chaque image tant que en_jeu est vrai :
 *         si la touche "gauche" est enfoncee :
 *             changer raquette.x par raquette.x - 400 * ecart
 *         si balle touche raquette :
 *             jouer le son "rebond.wav"
 *
 * À part de ast.ts, pour que les autres chantiers du langage n'y rencontrent pas ces lignes.
 */
import type { Expression, Instruction } from './ast.js';

/** « scene "terrain" de 800 par 600 avec description "…" et fond "#101820" : » : une zone où l'on dessine. */
export interface Scene {
  type: 'Scene';
  /** Son nom : c'est par lui que « quand l'utilisateur touche "terrain" » la vise. */
  nom: string;
  /** La taille écrite : les coordonnées des formes, quelle que soit la place à l'écran. */
  largeur: number;
  hauteur: number;
  /** Ce que la scène montre, lu par les lecteurs d'écran (obligatoire, comme pour une vidéo). */
  description?: Expression;
  /** La couleur du fond ; transparent sans elle. */
  fond?: Expression;
  /** « avec style "x" » : les classes CSS du web. */
  classes: string[];
  /** « scene 3d "garage" … » : une scène en trois dimensions (niveau 3, plan 2026-12-01-jeux-niveaux-2-3). */
  troisD?: true;
  /** Les formes, dans l'ordre du dessin (la dernière par-dessus), avec des « pour chaque » et des « si ». */
  corps: Instruction[];
  ligne: number;
}

/**
 * Les formes du niveau 1, puis celles du niveau 2 (plan 2026-12-01-jeux-niveaux-2-3) : `camera` (qui suit une
 * fiche dans un monde plus grand que la scène), `tuiles` (une carte faite avec Tiled), `animation` (une bande
 * d'images qui défile) et `particules` (des gerbes).
 */
export type GenreForme = 'rectangle' | 'cercle' | 'ligne' | 'image' | 'texte' | 'camera' | 'tuiles' | 'animation' | 'particules' | GenreForme3d;

/**
 * Les formes d'une scène 3d (niveau 3) : `vue` (« camera a x, y, z regardant x, y, z »), `poursuite` (« camera qui
 * suit voiture a 6 metres derriere »), `modele` (un fichier glTF), `cube`, `sphere`, `plan`, les lumières
 * (`soleil`, `lumiere`, `ambiante`) et `natif` (un dessin écrit à la main, « Ocean a x, y, z »).
 */
export type GenreForme3d = 'vue' | 'poursuite' | 'modele' | 'cube' | 'sphere' | 'plan' | 'soleil' | 'lumiere' | 'ambiante' | 'natif';

/** Une forme d'une scène : « rectangle a x, y de 40 par 10 », « cercle a x, y de rayon 8 »… */
export interface FormeScene {
  type: 'FormeScene';
  genre: GenreForme;
  /** Le coin en haut à gauche (rectangle, image, texte), le centre (cercle), le départ (ligne). */
  x: Expression;
  y: Expression;
  largeur?: Expression;
  hauteur?: Expression;
  rayon?: Expression;
  /** L'arrivée d'une ligne. */
  x2?: Expression;
  y2?: Expression;
  /** Le texte écrit, ou le fichier de l'image. */
  contenu?: Expression;
  /** « avec couleur "#e63946" », « avec couleur rouge » (devenu "#c62828") ou une valeur. */
  couleur?: Expression;
  /** « avec rotation 30 degres » : un angle, ou un nombre lu en degrés. */
  rotation?: Expression;
  /** « avec opacite 0,5 » : de 0 (invisible) à 1. */
  opacite?: Expression;
  /** « avec case etape sur 4 » : la case montrée d'une planche de 4 images côte à côte. */
  case?: { numero: Expression; total: number };
  /** « avec taille grande » : la taille d'un texte (petite, normale, grande, tres_grande). */
  taille?: 'petite' | 'normale' | 'grande' | 'tres_grande';
  /** « camera qui suit heros dans un monde de 4000 par 600 avec zoom 2 » : la fiche suivie, le monde, le zoom. */
  suivi?: Expression;
  mondeLargeur?: Expression;
  mondeHauteur?: Expression;
  zoom?: Expression;
  /** « tuiles "niveau1.tmj" a 0, 0 » : le fichier de Tiled, écrit en toutes lettres (lu à la compilation). */
  fichier?: string;
  /** « animation … avec cases 1 a 6 a 12 images par seconde » : les cases montrées et leur vitesse. */
  cases?: { debut: Expression; fin: Expression; vitesse: Expression };
  /** « particules a x, y avec couleur "orange" et nombre 40 et duree 0,5 seconde ». */
  nombre?: Expression;
  duree?: Expression;
  // ─── Niveau 3 : la 3D (en mètres, y vers le haut ; les angles en degrés) ───
  /** La troisième coordonnée ; le centre d'un cube, d'une sphère, d'un plan, l'origine d'un modèle. */
  z?: Expression;
  /** « avec rotation 0, 90, 0 degres » : autour de x, de y et de z (appliquée en y, puis x, puis z). */
  rotation3?: [Expression, Expression, Expression];
  /** « avec echelle 2 ». */
  echelle?: Expression;
  /** « cube a x, y, z de 1 par 1 par 1 » : la profondeur (le long de z). */
  profondeur?: Expression;
  /** « avec materiau "carrosserie" » : un matériau de la page. */
  materiau?: string;
  /** « modele … avec animation "rouler" » : l'animation jouée. */
  animationModele?: Expression;
  /** « camera a … regardant x, y, z ». */
  cible?: [Expression, Expression, Expression];
  /** « avec champ de vision 60 degres ». */
  champ?: Expression;
  /** « camera qui suit voiture a 6 metres derriere ». */
  distance?: Expression;
  /** « lumiere du soleil venant de 1, -1, 0,5 » : la direction de la lumière. */
  direction?: [Expression, Expression, Expression];
  /** « avec intensite 3 », « avec portee 10 », « lumiere ambiante 0,2 ». */
  intensite?: Expression;
  portee?: Expression;
  /** Un dessin écrit à la main : son nom et ses réglages (« hauteur des vagues 0,5 » devient hauteurVagues). */
  natif?: { nom: string; reglages: { nom: string; valeur: Expression }[] };
  ligne: number;
}

/** « materiau "carrosserie" avec couleur "rouge" et metal 0,9 et rugosite 0,2 et texture "peinture.png" ». */
export interface Materiau {
  type: 'Materiau';
  nom: string;
  couleur?: Expression;
  metal?: Expression;
  rugosite?: Expression;
  /** L'image de la couleur, écrite en toutes lettres (recopiée). */
  texture?: string;
  ligne: number;
}

/** « tourner la camera de axe horizontal de la souris » : l'angle horizontal de la caméra 3d, en degrés. */
export interface TournerCamera {
  type: 'TournerCamera';
  angle: Expression;
  ligne: number;
}

/**
 * « deplacer heros sans traverser la couche "murs" de "niveau1.tmj" », « rebondir balle sur raquette » : la
 * fiche change de place et de vitesse (ses champs x, y, vx, vy, et au_sol s'il existe).
 */
export interface MouvementJeu {
  type: 'MouvementJeu';
  operation: 'deplacer' | 'rebondir';
  /** La fiche qui bouge : une variable, ou un champ d'une variable (« partie.heros »). */
  objet: Expression;
  /** Rebondir : ce sur quoi elle rebondit. */
  obstacle?: Expression;
  /** Déplacer : la carte de Tiled et la couche des murs. */
  fichier?: string;
  couche?: string;
  ligne: number;
}

/**
 * Les retours d'une partie : « jouer le son "rebond.wav" avec volume 0,5 », « jouer la musique "theme.mp3" en
 * boucle », « arreter la musique », et « faire vibrer la manette 2 pendant 0,2 seconde » (niveau 2).
 */
export interface SonJeu {
  type: 'SonJeu';
  operation: 'son' | 'musique' | 'arreterMusique' | 'vibrer' | 'tourner';
  fichier?: string;
  volume?: Expression;
  boucle?: boolean;
  /** Vibrer : la durée en secondes et la manette (1 sans numéro). */
  duree?: Expression;
  manette?: number;
  /** « jouer le son "moteur.wav" depuis voiture » : le son vient de cette fiche (x, y, z) dans la scène 3d. */
  depuis?: Expression;
  ligne: number;
}

/** Les boutons d'une manette, les mêmes noms sur chaque appareil. */
export const BOUTONS_MANETTE = ['a', 'b', 'x', 'y', 'haut', 'bas', 'gauche', 'droite', 'epaule gauche', 'epaule droite', 'gachette gauche', 'gachette droite', 'menu'] as const;
export type BoutonManette = (typeof BOUTONS_MANETTE)[number];

/**
 * Une valeur lue pendant une partie :
 * - `touche` : « la touche "gauche" est enfoncee » (vrai ou faux) ;
 * - `bouton` : « le bouton "a" de la manette 2 est enfonce » ;
 * - `axe` : « axe horizontal de la manette », de -1 à 1 ;
 * - `sceneTouchee` : « l'utilisateur touche "terrain" » ;
 * - `point` : là où le doigt (ou la souris) touche la scène, une fiche { x, y } ;
 * - `collision` : « balle touche raquette » ;
 * - `collisions` : « briques qui touchent balle » (`negation` : « qui ne touchent pas ») ;
 * - `doigts` : les doigts posés sur une scène, une liste de fiches { x, y } (« pour chaque doigt sur "niveau" ») ;
 * - `souris` : « axe horizontal de la souris » (niveau 3), le mouvement depuis le pas d'avant ;
 * - `objetTouche` : « l'utilisateur touche voiture » (niveau 3), le doigt sur la fiche `gauche` dans la scène 3d ;
 * - `deplacer`, `rebondir` : la nouvelle place et la nouvelle vitesse de la fiche `gauche` (contre la couche
 *   `couche` de la carte `fichier`, ou contre la fiche `droite`) ; écrites par l'analyse pour « deplacer … » et
 *   « rebondir … » (src/analyse/jeux.ts), jamais par le parser.
 */
export interface ValeurJeu {
  type: 'ValeurJeu';
  operation: 'touche' | 'bouton' | 'axe' | 'sceneTouchee' | 'point' | 'collision' | 'collisions' | 'doigts' | 'deplacer' | 'rebondir' | 'souris' | 'objetTouche';
  touche?: string;
  bouton?: BoutonManette;
  axe?: 'horizontal' | 'vertical';
  /** La manette : 1 à 4 (1 sans numéro écrit). */
  manette?: number;
  /** Le nom de la scène touchée. */
  scene?: string;
  gauche?: Expression;
  droite?: Expression;
  negation?: boolean;
  fichier?: string;
  couche?: string;
  ligne: number;
}

/**
 * « utiliser dessin 3d "Ocean" sur web "./natif/ocean.js" et sur apple "./natif/Ocean.swift" et sur android "…kt" et sur
 * windows "…cs" » (phrase 31, niveau 3) : un dessin écrit à la main dans la langue de chaque plateforme, placé dans
 * une scène 3d par « Ocean a x, y, z avec hauteur des vagues 0,5 ».
 */
export interface Dessin3d {
  type: 'Dessin3d';
  nom: string;
  web?: string;
  apple?: string;
  android?: string;
  windows?: string;
  ligne: number;
}
