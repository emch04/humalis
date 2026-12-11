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
  /** « avec gravite 9,8 » (niveau 4) : la pesanteur de la scène 3d, en m/s² (9,81 sans elle ; 0 pour l'espace). */
  gravite?: Expression;
  /** Les formes, dans l'ordre du dessin (la dernière par-dessus), avec des « pour chaque » et des « si ». */
  corps: Instruction[];
  ligne: number;
}

/**
 * Les formes du niveau 1, puis celles du niveau 2 (plan 2026-12-01-jeux-niveaux-2-3) : `camera` (qui suit une
 * fiche dans un monde plus grand que la scène), `tuiles` (une carte faite avec Tiled), `animation` (une bande
 * d'images qui défile) et `particules` (des gerbes).
 */
export type GenreForme = 'rectangle' | 'cercle' | 'ligne' | 'image' | 'texte' | 'camera' | 'tuiles' | 'animation' | 'particules' | 'dessus' | GenreForme3d;

/**
 * Les formes d'une scène 3d (niveau 3) : `vue` (« camera a x, y, z regardant x, y, z »), `poursuite` (« camera qui
 * suit voiture a 6 metres derriere »), `modele` (un fichier glTF), `cube`, `sphere`, `plan`, les lumières
 * (`soleil`, `lumiere`, `ambiante`) et `natif` (un dessin écrit à la main, « Ocean a x, y, z »). Le niveau 4 (la
 * physique) ajoute `vehicule` (« vehicule a … avec modele "voiture.glb" et masse 1200 et 4 roues de rayon 0,35 ») et
 * `personnage` (« personnage a heros.x, heros.y, heros.z de 1,8 metres »).
 */
export type GenreForme3d = 'vue' | 'poursuite' | 'modele' | 'modeles' | 'cube' | 'sphere' | 'plan' | 'soleil' | 'lumiere' | 'ambiante' | 'projecteur' | 'panneau' | 'natif' | 'vehicule' | 'personnage' | 'ciel' | 'brouillard' | 'terrain' | 'zone' | 'morceau' | 'navigation' | 'son' | 'acoustique' | 'repere' | 'miseAuPoint' | 'reflets' | 'eau';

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
  /** « avec focale 35 millimetres » (Zone 8, P1 — exclusif avec champ de vision, capteur plein format 36 × 24 mm). */
  focale?: Expression;
  /** « et ouverture 2,8 » (Zone 8, P1 — diaphragme f-stop de 1 à 22, règle la profondeur de champ). */
  ouverture?: Expression;
  /** « camera qui suit voiture a 6 metres derriere ». */
  distance?: Expression;
  /** « lumiere du soleil venant de 1, -1, 0,5 » : la direction de la lumière. */
  direction?: [Expression, Expression, Expression];
  /** « avec intensite 3 », « avec portee 10 », « lumiere ambiante 0,2 ». */
  intensite?: Expression;
  portee?: Expression;
  /** Un dessin écrit à la main : son nom et ses réglages (« hauteur des vagues 0,5 » devient hauteurVagues). */
  natif?: { nom: string; reglages: { nom: string; valeur: Expression }[] };
  // ─── Niveau 4 : la physique (plan 2026-12-01-jeux-niveaux-2-3, phrases 32 à 41) ───
  /** « avec masse 10 » : en kilogrammes ; la forme devient un corps qui tombe, heurte et tourne. Sans elle, immobile et solide. */
  masse?: Expression;
  /** « et rebond 0,3 » (0 à 1, 0 sans lui) et « et frottement 0,8 » (0,5 sans lui). */
  rebond?: Expression;
  frottement?: Expression;
  /** « et 4 roues de rayon 0,35 » : les roues d'un véhicule. */
  roues?: { nombre: number; rayon: Expression };
  /** « camera qui suit voiture a 7 metres derriere sans traverser les murs ». */
  sansTraverser?: true;
  // ─── Niveau 5A : l'atmosphère (phrases 42 à 44) ───
  /** « lumiere du soleil ... et ombres » ou « ... et ombres sur 80 metres ». */
  ombres?: true;
  /** Portée maximale des ombres en cascades, en mètres (défaut : 60). */
  porteeOmbres?: Expression;
  /** « cube ... sans ombre » ou « modele ... sans ombre » : ne projette ni ne reçoit d'ombre. */
  sansOmbre?: true;
  /** « ciel avec heure 17,5 et nuages 0,4 » : heure de 0 à 24, couverture nuageuse de 0 à 1 (défaut : 0). */
  heure?: Expression;
  nuages?: Expression;
  /** « brouillard entre 40 et 220 metres avec couleur "#c9d9e8" » : distances en mètres. */
  debut?: Expression;
  fin?: Expression;
  // ─── Niveau 5B : squelettes sur la carte graphique et animations mélangées (phrase 49) ───
  /** « en fondu de 0,25 seconde » : durée de transition en secondes quand l'animation change. */
  fonduAnimation?: Expression;
  /** « melange de "marcher" et "courir" par facteur » : deux animations et leur facteur de mélange (0 à 1). */
  melangeAnimation?: { premiere: Expression; seconde: Expression; facteur: Expression };
  /** « sans boucle » : joue l'animation une fois et s'arrête sur sa dernière pose. */
  sansBoucle?: true;
  /** « et vitesse 1,2 » : allure de lecture de l'animation (> 0, défaut : 1). */
  vitesseAnimation?: Expression;
  // ─── Niveau 5C : terrain et matériaux riches (phrases 45 et 47) ───
  /** « et materiau de pente "roche" » : second matériau mélangé au-delà de 35° sur un terrain. */
  materiauPente?: string;
  // ─── Niveau 5D : milliers d'objets et niveaux de détail (phrase 46) ───
  /** « modeles "sapin.glb" selon foret » : la liste de fiches (x, y, z, et facultativement rotation/rx/ry/rz, echelle). */
  sourceInstances?: Expression;
  /** « modele lointain "sapin-loin.glb" apres 80 metres » : fichier glTF léger au-delà de la distance. */
  modeleLointain?: string;
  /** « … avec feuillage » (palier R4, phrase 72) : le modèle plie au vent de la scène. */
  feuillage?: true;
  /** Distance de bascule en mètres vers le modèle lointain. */
  distanceLointain?: Expression;
  // ─── Niveau 5G : le son 3D (phrases 51 et 52) ───
  /** « son "riviere.wav" a … en boucle avec portee 40 metres et volume 0,7 » : le volume (0 à 1). La place est x, y, z,
   *  ou la fiche suivie (« sur vehicule », dans `suivi`) ; le fichier est dans `fichier`, la portée dans `portee`. */
  volume?: Expression;
  /** « acoustique "grotte" » : l'ambiance (exterieur, foret, salle, couloir, grotte, cathedrale). */
  ambiance?: string;
  /** « avec reverberation 0,7 » : la force de l'écho (0 à 1). */
  reverberation?: Expression;
  /** « et murs qui etouffent le son » : un mur entre la caméra et une source en coupe les aigus. */
  mursEtouffent?: true;
  // ─── Niveau 5E : monde par morceaux (phrase 48) ───
  /** « zone "village" autour de 200, 0, -150 de rayon 180 metres : » ou nom dérivé d'un « morceau "foret-nord.hscene" ». */
  nomZone?: string;
  /** Les formes et boucles à l'intérieur d'un bloc « zone "…" … : ». */
  corps?: Instruction[];
  // ─── Niveau 6C : décor et repères (phrase 53) ───
  /** « decor "village.hscene" [a x, y, z] » : un morceau toujours chargé, sans zone ; sa place, s'il en a une, est x, y, z. */
  toujours?: true;
  /** « repere "depart" a x, y, z avec rotation 90 degres » (dans un .hscene) : le nom du repère. */
  nomRepere?: string;
  /** La direction d'un repère, un angle en degrés autour de la verticale. */
  angle?: Expression;
  // ─── Niveau 5F : chemins et navigation (phrase 50) ───
  /** « navigation pour marcheur … avec pente maximale 45 degres » (45 sans elle) ; la hauteur et le rayon du marcheur sont `hauteur` et `rayon`. */
  penteMaximale?: Expression;
  /** « … et hauteur de marche 0,4 metre » (0,4 sans elle). */
  hauteurMarche?: Expression;
  // ─── Palier R2 du rendu réaliste : la mise au point (phrase 65) ───
  /** « mise au point sur voiture avec flou 0,4 » (la fiche dans `suivi`) ou « mise au point a 12 metres » (dans `distance`) : le flou, de 0 à 1. */
  flou?: Expression;
  // ─── Palier R3 du rendu réaliste : l'eau et les rayons du soleil (phrases 69 et 70) ───
  /** « eau … avec vagues 0,3 » : de 0 (miroir) à 1 (mer agitée). */
  vagues?: Expression;
  /** « brouillard entre 20 et 160 metres avec rayons du soleil » : les rayons du soleil dans le brouillard. */
  rayons?: true;
  ligne: number;
}

// ─── L'interface par-dessus une scène (I1, I2, I3, validées le 2 déc. 2026) ───

/**
 * Les neuf places d'un élément de « par-dessus la scene » : « en haut a gauche » (haut-gauche), « en haut » (haut),
 * « en haut a droite », « a gauche », « au centre », « a droite », « en bas a gauche », « en bas », « en bas a droite ».
 */
export const PLACES_ECRAN = ['haut-gauche', 'haut', 'haut-droite', 'gauche', 'centre', 'droite', 'bas-gauche', 'bas', 'bas-droite'] as const;
export type PlaceEcran = (typeof PLACES_ECRAN)[number];

/** Les places telles qu'on les écrit, pour les messages. */
export const PLACES_ECRITES: Record<PlaceEcran, string> = {
  'haut-gauche': 'en haut a gauche',
  haut: 'en haut',
  'haut-droite': 'en haut a droite',
  gauche: 'a gauche',
  centre: 'au centre',
  droite: 'a droite',
  'bas-gauche': 'en bas a gauche',
  bas: 'en bas',
  'bas-droite': 'en bas a droite',
};

/**
 * « par-dessus la scene : » (I1) : dans une scène, une fois, des éléments de page ordinaires qui ne bougent pas avec
 * la caméra, chacun à sa place (I2) :
 *
 *     par-dessus la scene :
 *         texte "Tour {tour} sur 3" en haut a gauche
 *         bouton "Pause" en bas a droite
 *         vue de dessus de 160 par 160 en bas a gauche qui suit voiture
 */
export interface ParDessusScene {
  type: 'ParDessusScene';
  corps: Instruction[];
  ligne: number;
}

/**
 * « rendu realiste » (palier R2, phrases 63 et 64) : une ligne par scène 3d, qui allume la chaîne d'image (haute
 * dynamique, rendu filmique, exposition automatique, halo, ombre de contact, lissage) ; ses réglages sont des nombres
 * écrits : « avec exposition 1,2 et halo 0,6 », « sans halo et sans ombre de contact ».
 */
export interface RenduRealiste {
  type: 'RenduRealiste';
  exposition?: Expression;
  halo?: Expression;
  sansHalo?: true;
  sansContact?: true;
  ligne: number;
}

/**
 * « lumiere indirecte » (palier R3, phrase 67) : une ligne par scène 3d. La lumière qui rebondit est calculée à la
 * compilation dans une grille de sondes ; « qui suit le soleil » la recalcule sur la carte graphique quand l'heure du
 * ciel change.
 */
export interface LumiereIndirecte {
  type: 'LumiereIndirecte';
  suitLeSoleil?: true;
  ligne: number;
}

/**
 * « vent venant de 1, 0, 0,3 avec force 0,4 » (palier R4, phrase 72) : une ligne par scène 3d. Il plie les modèles
 * « avec feuillage » et oriente les vagues de l'eau ; sa direction est ramenée sur le sol, sa force va de 0 à 2.
 */
export interface Vent {
  type: 'Vent';
  direction: [Expression, Expression, Expression];
  force: Expression;
  ligne: number;
}

/** « etalonnage "soir-dore.cube" a 60 % » (palier R2, phrase 66) : la table de couleurs et sa force, en pour cent. */
export interface Etalonnage {
  type: 'Etalonnage';
  fichier: string;
  force?: Expression;
  ligne: number;
}

/** « montrer les mesures de la scene » (niveau 6, phrase 59) : bandeau discret dans la scène (2d ou 3d). */
export interface MesuresScene {
  type: 'MesuresScene';
  ligne: number;
}

/** « vue de dessus de 160 par 160 en bas a gauche qui suit voiture avec hauteur 120 metres » (I3) : la mini-carte. */
export interface VueDessus {
  type: 'VueDessus';
  /** La taille de la case, en unités de la scène (elle grandit avec la scène). */
  largeur: number;
  hauteur: number;
  place?: PlaceEcran;
  /** « qui suit voiture » (scène 3d) : la vue est centrée sur cette fiche. */
  suivi?: Expression;
  /** « avec hauteur 120 metres » (scène 3d) : la hauteur de l'œil au-dessus du centre, en mètres. */
  hauteurVue?: Expression;
  ligne: number;
}

/** « materiau "roche" avec texture "roche.ktx2" et relief "roche-relief.ktx2" et rugosite "roche-rugosite.ktx2" et repetition 12 ». */
export interface Materiau {
  type: 'Materiau';
  nom: string;
  couleur?: Expression;
  metal?: Expression;
  rugosite?: Expression;
  /** L'image de la couleur, écrite en toutes lettres (.png, .jpg, .webp ou .ktx2). */
  texture?: string;
  /** La carte de normales en espace tangent (phrase 47), écrite en toutes lettres. */
  relief?: string;
  /** La carte de rugosité/métal (phrase 47, en complément d'un nombre), écrite en toutes lettres. */
  carteRugosite?: string;
  /** Nombre de répétitions de la texture (phrase 47, > 0, défaut : 1). */
  repetition?: Expression;
  /** La lueur (phrase 61) : le matériau émet sa couleur, ou `couleurLueur`, avec cette force (0 par défaut). */
  lueur?: Expression;
  couleurLueur?: Expression;
  /** La transparence (phrase 62) : 0 opaque, 1 invisible ; le matériau est dessiné après les opaques, trié. */
  transparence?: Expression;
  /** La découpe (phrase 62) : les pixels transparents de l'image sont découpés (feuillage, grillages). */
  decoupe?: true;
  /** Le vernis (phrase 71) : une seconde couche brillante, de 0 à 1. */
  vernis?: Expression;
  /** La réfraction (phrase 71) : l'indice d'un matériau transparent, de 1 à 3 (verre : 1,5). */
  refraction?: Expression;
  /** Le velours (phrase 71) : la lueur de bord des tissus, de 0 à 1. */
  velours?: Expression;
  /** La translucidité (phrase 71) : la lumière qui traverse (feuilles, peau, cire), de 0 à 1. */
  translucidite?: Expression;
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

/**
 * La physique d'une scène 3d (niveau 4) :
 * - `pousser` : « pousser caisse de 0, 6, 0 », un élan d'un coup (la vitesse ajoutée, en m/s) ;
 * - `force` : « appliquer une force de 0, 0, -20 a caisse », en newtons, pendant l'image ;
 * - `conduire` : « conduire voiture avec acceleration A et direction D et frein F », chacun de -1 à 1 (0 s'il manque) ;
 * - `deplacer` : « deplacer heros de dx, dy, dz », le pas voulu d'un personnage (il glisse le long des murs) ;
 * - `avancer` : le pas de la physique (1/60 de seconde), écrit par l'analyse en tête de « a chaque image ».
 */
export interface PhysiqueJeu {
  type: 'PhysiqueJeu';
  operation: 'pousser' | 'force' | 'conduire' | 'deplacer' | 'avancer';
  /** La fiche du corps : une variable, ou un champ d'une variable (pas pour « avancer », écrit par l'analyse). */
  objet?: Expression;
  vecteur?: [Expression, Expression, Expression];
  acceleration?: Expression;
  direction?: Expression;
  frein?: Expression;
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
 *   « rebondir … » (src/analyse/jeux.ts), jamais par le parser ;
 * - `vitesse` : « vitesse de caisse » (niveau 4), en m/s ;
 * - `rayon` : « ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres » (niveau 4), une fiche
 *   { touche, distance, x, y, z } ;
 * - `corps` : la fiche `gauche` (ou chaque fiche de la liste `gauche` si `liste`) dont les `champs` sont relus dans
 *   le corps physique qu'elle dessine ; écrite par l'analyse en tête de « a chaque image », jamais par le parser.
 */
export interface ValeurJeu {
  type: 'ValeurJeu';
  operation: 'touche' | 'bouton' | 'axe' | 'sceneTouchee' | 'point' | 'collision' | 'collisions' | 'doigts' | 'deplacer' | 'rebondir' | 'souris' | 'objetTouche' | 'vitesse' | 'rayon' | 'corps' | 'hauteurTerrain' | 'zoneChargee' | 'chemin' | 'mesures' | 'repere';
  touche?: string;
  bouton?: BoutonManette;
  axe?: 'horizontal' | 'vertical';
  /** La manette : 1 à 4 (1 sans numéro écrit). */
  manette?: number;
  /** Le nom de la scène touchée. */
  scene?: string;
  /** Le nom de la zone vérifiée (« si la zone "village" est chargee »). */
  zone?: string;
  /** « repere "depart" dans "village.hscene" » (phrase 53) : le nom du repère ; le fichier est dans `fichier`. */
  repere?: string;
  gauche?: Expression;
  droite?: Expression;
  negation?: boolean;
  fichier?: string;
  couche?: string;
  /** Le rayon : sa direction et sa longueur, en mètres. */
  vecteur?: [Expression, Expression, Expression];
  distance?: Expression;
  /** Le corps relu : les champs réécrits (x, y, z, et vitesse_x, vitesse_y, vitesse_z, rotation, au_sol s'ils existent). */
  champs?: string[];
  liste?: boolean;
  ligne: number;
}

/**
 * « utiliser dessin 3d "Ocean" sur web "./natif/ocean.js" et sur apple "./natif/Ocean.swift" et sur android "…kt" et sur
 * windows "…cs" » (phrase 31, niveau 3) : un dessin écrit à la main dans la langue de chaque plateforme, placé dans
 * une scène 3d par « Ocean a x, y, z avec hauteur des vagues 0,5 ». « utiliser composant "Ocean" sur web "./ocean.js" et sur
 * godot "./ocean.gd" » (porte de sortie vers Godot) en déclare un aussi, avec son script ou sa scène Godot.
 */
export interface Dessin3d {
  type: 'Dessin3d';
  nom: string;
  web?: string;
  apple?: string;
  android?: string;
  windows?: string;
  /** « sur godot "./ocean.gd" » ou « "./ocean.tscn" » : le script ou la scène Godot joints au projet (cible godot). */
  godot?: string;
  /** « sur unreal "./Ocean.cpp" » (P13) : la classe C++ héritant de AActor, avec son en-tête voisin (cible unreal). */
  unreal?: string;
  /** Déclaré par « utiliser composant "Ocean" sur web "…" et sur godot "…" » : le composant posé dans une scène. */
  composant?: true;
  ligne: number;
}
