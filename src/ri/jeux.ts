/**
 * Les jeux dans la représentation intermédiaire (plan 2026-12-01-jeux-et-gpu) : la scène et ses formes,
 * les sons, les valeurs lues pendant une partie, et ce que chaque cible partage (taille des textes,
 * couleurs, collisions, médias à recopier).
 *
 * Une scène est redessinée entière à chaque image où ce qu'elle lit a changé : chaque cible évalue ses
 * formes dans l'ordre (la dernière par-dessus) et les peint. « a chaque image » passe 60 fois par
 * seconde exactement (rattrapage de 5 pas au plus par image affichée), et `ecart` vaut 1/60.
 */
import { nomDeLaCopie } from './medias.js';
import type { Expression, Instruction, Test as TestAst } from '../parser/ast.js';
import type { Etalonnage, FormeScene, LumiereIndirecte, Vent, ParDessusScene, RenduRealiste, PhysiqueJeu, PlaceEcran, Scene, SonJeu, TournerCamera, ValeurJeu, VueDessus } from '../parser/ast-jeux.js';
import { ventDe } from '../analyse/rendu-r4.js';
import { ROLES_PHYSIQUES, SCENES_PHYSIQUES, type RolePhysique } from '../analyse/physique.js';
import { ECART_IMAGE, idScene, sceneDuTest, toucheTenue, TYPE_POINT, ROTATIONS_EN_RADIANS, MATERIAUX_DES_SCENES, SCENES_MESUREES } from '../analyse/jeux.js';
import type { Action, Gestionnaire, NoeudVue, Valeur } from './types.js';
import { estFichierLocal, fichierDuDecor } from './medias.js';
import { nombreEcrit } from '../analyse/rendu-realiste.js';
import { ancreDeForme, type SequenceRI } from './sequences.js';

export { ECART_IMAGE, idScene };

/** Une scène : sa taille écrite, sa description, son fond, et ses formes (avec des `repetition`, `condition`, `locale`). */
export interface SceneRI {
  type: 'scene';
  id: string;
  nom: string;
  largeur: number;
  hauteur: number;
  description: Valeur;
  fond?: Valeur;
  /** Niveau 3 : une scène 3d ; `ciel` pour « fond "ciel" » (un dégradé) ; ses matériaux (ceux de la page). */
  troisD?: true;
  ciel?: true;
  materiaux?: MateriauRI[];
  /** Niveau 4 : la scène a de la physique (Jolt) ; sa gravité, en m/s² (9,81 sans elle). */
  physique?: true;
  gravite?: Valeur;
  classes: string[];
  corps: NoeudVue[];
  /**
   * « par-dessus la scene : » (I1, I2) : chaque ligne placée, traduite comme dans la page ; un « si » est descendu
   * jusqu'à chaque élément (une condition à un seul élément), pour que chacun garde sa place. Absent sans le bloc.
   */
  parDessus?: EntreeParDessus[];
  /** Niveau 6 (phrase 59) : « montrer les mesures de la scene » affiche le bandeau discret. */
  bandeauMesures?: true;
  /** Niveau 6 (phrase 59) : vrai si le bandeau est demandé ou si « mesures de la scene » lit cette scène. */
  mesurer?: true;
  /** Palier R2 du rendu réaliste (phrases 63, 64 et 66) : la chaîne d'image et ses réglages. Absent sans « rendu realiste ». */
  realiste?: ReglagesRealisteRI;
  /**
   * Palier R3 (phrase 67) : « lumiere indirecte », calculée à la compilation dans une grille de sondes (`.hlum`) ;
   * `suitLeSoleil` la recalcule sur la carte graphique quand l'heure du ciel change. Absent sans la ligne.
   */
  indirecte?: { suitLeSoleil?: true };
  /** Le vent (palier R4, phrase 72) : direction sur le sol, normée (x, z), et force de 0 à 2. */
  vent?: { x: number; z: number; force: number };
  ligne: number;
}

/**
 * « rendu realiste avec exposition 1,2 et halo 0,6 », « … sans halo et sans ombre de contact », « etalonnage "…" a 60 % » :
 * l'exposition fixe (sans elle : automatique), la force du halo (0 à 1), les effets retirés, la table d'étalonnage (le
 * .cube écrit, converti en .hlut) et sa force de 0 à 1.
 */
export interface ReglagesRealisteRI {
  exposition?: number;
  halo?: number;
  sansHalo?: true;
  sansContact?: true;
  etalonnage?: { fichier: string; force: number };
}

/** Une ligne de « par-dessus la scene » et sa place. */
export interface EntreeParDessus {
  place: PlaceEcran;
  noeud: NoeudVue;
}

/**
 * « vue de dessus de 160 par 160 en bas a gauche qui suit voiture » (I3) : la case de la mini-carte dans l'interface.
 * La forme `dessus` de même `rang` (en fin de formes de la scène) donne, à chaque image, ce qu'elle suit et sa hauteur.
 */
export interface VueDessusRI {
  type: 'vueDessus';
  /** L'identifiant de la case : `<id de la scène>-dessus-<rang>`. */
  id: string;
  /** L'identifiant de la scène. */
  scene: string;
  /** Son rang parmi les vues de dessus de la scène (0, 1…), dans l'ordre écrit. */
  rang: number;
  /** La taille de la case, en unités de la scène, et celle de la scène : la case en est une part, qui grandit avec elle. */
  largeur: number;
  hauteur: number;
  largeurScene: number;
  hauteurScene: number;
  ligne: number;
}

/** « materiau "roche" avec texture "roche.ktx2" et relief "roche-relief.ktx2" et rugosite "roche-rugosite.ktx2" et repetition 12 ». */
export interface MateriauRI {
  nom: string;
  couleur?: Valeur;
  metal?: Valeur;
  rugosite?: Valeur;
  /** L'image, écrite à côté du fichier Humalis (recopiée avec les autres). */
  texture?: string;
  /** Carte de normales en espace tangent (niveau 5C, phrase 47). */
  relief?: string;
  /** Carte de rugosité/métal (niveau 5C, phrase 47). */
  carteRugosite?: string;
  /** Nombre de répétitions des UV (niveau 5C, phrase 47). */
  repetition?: Valeur;
  /** La force de la lueur (phrase 61), et sa couleur quand ce n'est pas celle de la surface. */
  lueur?: Valeur;
  couleurLueur?: Valeur;
  /** La transparence (phrase 62), de 0 (opaque) à 1 (invisible). */
  transparence?: Valeur;
  /** La découpe selon l'alpha de l'image (phrase 62). */
  decoupe?: true;
  /** Palier R4 (phrase 71) : vernis (0 à 1), réfraction (indice, 1 à 3), velours (0 à 1), translucidité (0 à 1). */
  vernis?: Valeur;
  refraction?: Valeur;
  velours?: Valeur;
  translucidite?: Valeur;
}

/** Une forme d'une scène. Les angles sont en radians ; les couleurs, des textes "#rrggbb" (ou "#rgb"). */
export interface FormeRI {
  type: 'forme';
  genre: FormeScene['genre'];
  x: Valeur;
  y: Valeur;
  largeur?: Valeur;
  hauteur?: Valeur;
  rayon?: Valeur;
  x2?: Valeur;
  y2?: Valeur;
  /** Le texte écrit, ou le chemin de l'image. */
  contenu?: Valeur;
  /** Une image écrite en toutes lettres, à côté du fichier Humalis : recopiée par la commande. */
  locale?: string;
  couleur?: Valeur;
  rotation?: Valeur;
  opacite?: Valeur;
  case?: { numero: Valeur; total: number };
  /** La taille d'un texte, en unités de la scène. */
  taille?: number;
  /** Niveau 2 : la caméra (fiche suivie, monde, zoom), les tuiles (fichier de Tiled), l'animation, les particules. */
  suivi?: Valeur;
  mondeLargeur?: Valeur;
  mondeHauteur?: Valeur;
  zoom?: Valeur;
  fichier?: string;
  cases?: { debut: Valeur; fin: Valeur; vitesse: Valeur };
  nombre?: Valeur;
  duree?: Valeur;
  /** Les particules : leur place dans le programme, pour reconnaître une source d'une image à l'autre. */
  source?: number;
  /** Niveau 3, en mètres et en degrés (voir FormeScene dans src/parser/ast-jeux.ts). */
  z?: Valeur;
  rotation3?: [Valeur, Valeur, Valeur];
  echelle?: Valeur;
  profondeur?: Valeur;
  materiau?: string;
  animationModele?: Valeur;
  cible?: [Valeur, Valeur, Valeur];
  champ?: Valeur;
  /** Zone 8 (P1) : focale plein format en mm (10 à 300) et ouverture f-stop (1 à 22). */
  focale?: Valeur;
  ouverture?: Valeur;
  distance?: Valeur;
  direction?: [Valeur, Valeur, Valeur];
  intensite?: Valeur;
  portee?: Valeur;
  /** Zone 8 (P2) : angle d'ouverture d'un projecteur, en degrés (5 à 170). */
  angle?: Valeur;
  /** Un dessin écrit à la main : son nom et ses réglages (des nombres). */
  natif?: { nom: string; reglages: { nom: string; valeur: Valeur }[] };
  /**
   * Niveau 4, dans une scène qui a de la physique : `mobile` (un corps qui bouge, sa place relue dans sa fiche),
   * `fixe` (immobile et solide) ; sans rôle, la forme n'est pas solide (une lumière, ou ce qui suit un corps).
   * `cle` reconnaît le corps d'une image à l'autre (la ligne de la forme).
   */
  physique?: RolePhysique;
  cle?: number;
  masse?: Valeur;
  rebond?: Valeur;
  frottement?: Valeur;
  roues?: { nombre: number; rayon: Valeur };
  sansTraverser?: true;
  /** Niveau 5A : l'atmosphère (ombres du soleil, sans ombre, ciel physique/panoramique, brouillard). */
  ombres?: true;
  porteeOmbres?: Valeur;
  sansOmbre?: true;
  heure?: Valeur;
  nuages?: Valeur;
  debut?: Valeur;
  fin?: Valeur;
  /** Niveau 5B : squelettes GPU et animations mélangées (phrase 49). */
  fonduAnimation?: Valeur;
  melangeAnimation?: { premiere: Valeur; seconde: Valeur; facteur: Valeur };
  sansBoucle?: true;
  vitesseAnimation?: Valeur;
  /** Niveau 5C : terrain et matériau de pente > 35° (phrase 45). */
  materiauPente?: string;
  /** Niveau 5D : milliers d'objets instanciés et niveaux de détail (phrase 46). */
  sourceInstances?: Valeur;
  modeleLointain?: string;
  distanceLointain?: Valeur;
  /** Niveau 5G : le son 3D (phrases 51 et 52) ; le fichier est dans `fichier`, la fiche suivie dans `suivi`. */
  volume?: Valeur;
  ambiance?: string;
  reverberation?: Valeur;
  mursEtouffent?: true;
  /** Niveau 5E : monde par morceaux — zones et morceaux .hscene (phrase 48). */
  nomZone?: string;
  corps?: NoeudVue[];
  /** Niveau 6C : un décor (« decor "village.hscene" [a x, y, z] ») est un morceau toujours chargé ; `fichier` est le nom
   *  de son conteneur (un par place, fichierDuDecor), `fichierSource` le .hscene lu, `decalage` sa place. */
  toujours?: true;
  fichierSource?: string;
  decalage?: [number, number, number];
  /** Niveau 5F : la navigation (phrase 50) ; la hauteur et le rayon du marcheur sont `hauteur` et `rayon`. */
  penteMaximale?: Valeur;
  hauteurMarche?: Valeur;
  /** La carte navigable (« vallee.hnav ») de la scène, sur sa ligne « navigation », ou d'un morceau (« foret-nord.hscene.hnav »). */
  carteNavigation?: string;
  /** Palier R2 : la mise au point (phrase 65) ; la fiche nette dans `suivi`, ou sa distance dans `distance`. */
  flou?: Valeur;
  /** Palier R3 : les vagues de l'eau (0 à 1, phrase 69) ; les rayons du soleil dans le brouillard (phrase 70). */
  vagues?: Valeur;
  rayons?: true;
  /** Palier R4 : le modèle plie au vent (phrase 72). */
  feuillage?: true;
  /** Zone 8 (P10) : fiche d'ancrage (« voiture ») quand la page a des séquences et que la forme est placée à `fiche.x, fiche.y, fiche.z`. */
  ancre?: string;
  ligne: number;
}

/** Les retours d'une partie : « jouer le son "…" », « jouer la musique "…" en boucle », « arreter la musique », « faire vibrer la manette ». */
export interface ActionSonRI {
  type: 'son';
  operation: SonJeu['operation'];
  fichier?: string;
  volume?: Valeur;
  boucle?: boolean;
  /** Vibrer : en secondes ; la manette 1 à 4. */
  duree?: Valeur;
  manette?: number;
  /** Niveau 3 : « jouer le son … depuis voiture » ; « tourner la camera de … » (operation « tourner », en degrés). */
  depuis?: Valeur;
  angle?: Valeur;
}

/**
 * La physique (niveau 4) : « pousser caisse de 0, 6, 0 », « appliquer une force de … a caisse », « conduire voiture
 * avec … », « deplacer heros de … » et le pas de la physique (« avancer », en tête de « a chaque image »).
 */
export interface ActionPhysiqueRI {
  type: 'physique';
  operation: PhysiqueJeu['operation'];
  objet?: Valeur;
  vecteur?: [Valeur, Valeur, Valeur];
  acceleration?: Valeur;
  direction?: Valeur;
  frein?: Valeur;
}

/** Une valeur lue pendant une partie (voir ValeurJeu dans src/parser/ast-jeux.ts) ; `scene` est l'identifiant de la scène. */
export interface ValeurJeuRI {
  type: 'jeu';
  operation: ValeurJeu['operation'];
  touche?: string;
  bouton?: ValeurJeu['bouton'];
  axe?: 'horizontal' | 'vertical';
  manette?: number;
  scene?: string;
  zone?: string;
  /** « repere "depart" dans "village.hscene" » (6C) : remplacé par une fiche quand le fichier est lu (chargerMorceaux3d). */
  repere?: string;
  gauche?: Valeur;
  droite?: Valeur;
  negation?: boolean;
  /** Déplacer : la carte de Tiled et la couche des murs. */
  fichier?: string;
  couche?: string;
  /** Niveau 4 : le rayon (direction, longueur) ; le corps relu (ses champs, et `liste` pour une liste de fiches). */
  vecteur?: [Valeur, Valeur, Valeur];
  distance?: Valeur;
  champs?: string[];
  liste?: true;
  /** La ligne du programme (« repere … dans … », pour dire où est l'erreur quand le fichier est lu). */
  ligne?: number;
}

/**
 * « repere "…" dans "….hscene" » se lit à la compilation, quand les fichiers à côté du programme sont lus
 * (chargerMorceaux3d, src/ri/hscene.ts) : arrivé à une cible sans avoir été lu, il est refusé clairement.
 */
export function repereNonLu(v: ValeurJeuRI): Error {
  return new Error(`le repère « ${v.repere ?? ''} » de « ${v.fichier ?? ''} » n’a pas été lu : il se lit à la compilation, dans le fichier .hscene posé à côté du programme (humalis compile, humalis lancer).`);
}

/** La taille d'un texte de scène, en unités de la scène. */
export const TAILLES_TEXTE: Record<NonNullable<FormeScene['taille']>, number> = { petite: 14, normale: 20, grande: 28, tres_grande: 40 };

/** L'épaisseur d'une ligne, en unités de la scène. */
export const EPAISSEUR_LIGNE = 2;

interface Traduire {
  valeur(e: Expression): Valeur;
  vue(i: Instruction[]): NoeudVue[];
}

/** Vrai si ces instructions lisent ce nom (« ecart », « point ») : la locale n'est écrite que si elle sert. */
function lit(corps: Instruction[], nom: string): boolean {
  return JSON.stringify(corps).includes(`"nom":${JSON.stringify(nom)}`);
}

/** Comme `lit`, et aussi dans un texte : « "{evenement.nom} arrive" ». */
function litAussiDansUnTexte(corps: Instruction[], nom: string): boolean {
  return lit(corps, nom) || new RegExp(`"valeur":"${nom}(\\.|")`).test(JSON.stringify(corps));
}

/** « point » dans la branche d'un « si l'utilisateur touche "terrain" : » : une locale ajoutée en tête. */
export function localePoint(test: TestAst, corps: Instruction[]): Action[] {
  const scene = sceneDuTest(test);
  return scene === undefined || !lit(corps, 'point') ? [] : [{ type: 'locale', nom: 'point', typeValeur: TYPE_POINT, valeur: { type: 'jeu', operation: 'point', scene: idScene(scene) } }];
}

/** Le même « point », en tête de la branche d'un « si » d'une scène. */
export function localePointVue(test: TestAst, corps: Instruction[], ligne: number): NoeudVue[] {
  const scene = sceneDuTest(test);
  return scene === undefined || !lit(corps, 'point') ? [] : [{ type: 'locale', nom: 'point', typeValeur: TYPE_POINT, valeur: { type: 'jeu', operation: 'point', scene: idScene(scene) }, ligne }];
}

/** Ce que l'événement offre en tête de ses actions : « ecart » (a chaque image) ou « point » (touche une scène). */
export function localesEvenement(gestionnaire: Gestionnaire, corps: Instruction[]): Action[] {
  // « quand un evenement "tour" arrive » : la fiche reçue et son expéditeur, lus avant toute attente.
  if (gestionnaire.declencheur === 'evenementSalon') {
    return [
      ...(litAussiDansUnTexte(corps, 'evenement') ? [{ type: 'locale' as const, nom: 'evenement', typeValeur: { genre: 'inconnu' as const }, valeur: { type: 'salon' as const, operation: 'evenement' as const } }] : []),
      ...(litAussiDansUnTexte(corps, 'expediteur') ? [{ type: 'locale' as const, nom: 'expediteur', typeValeur: { genre: 'texte' as const }, valeur: { type: 'salon' as const, operation: 'expediteur' as const } }] : []),
    ];
  }
  if (gestionnaire.declencheur === 'image' && lit(corps, 'ecart')) return [{ type: 'locale', nom: 'ecart', typeValeur: { genre: 'nombre' }, valeur: { type: 'nombre', valeur: ECART_IMAGE } }];
  if (gestionnaire.declencheur === 'toucheScene' && gestionnaire.cibles[0] && lit(corps, 'point')) {
    return [{ type: 'locale', nom: 'point', typeValeur: TYPE_POINT, valeur: { type: 'jeu', operation: 'point', scene: gestionnaire.cibles[0] } }];
  }
  return [];
}

export function sceneDe(scene: Scene, t: Traduire): SceneRI {
  const ciel = scene.troisD === true && texteEcrit(scene.fond) === 'ciel';
  const materiaux = scene.troisD ? (MATERIAUX_DES_SCENES.get(scene) ?? []) : [];
  const bandeauMesures = scene.corps.some((i) => i.type === 'MesuresScene');
  const mesurer = bandeauMesures || SCENES_MESUREES.has(scene);
  // L'interface par-dessus la scène (I1 à I3) est retirée des formes ; puis, niveau 5F : la carte navigable.
  const { corps, parDessus } = corpsEtParDessus(scene, t);
  // Niveau 5F : la carte navigable de la scène (« <scène>.hnav ») et celle de chacun de ses morceaux.
  if (scene.troisD && corps.some((n) => n.type === 'forme' && n.genre === 'navigation')) {
    for (const n of corps) {
      if (n.type !== 'forme') continue;
      if (n.genre === 'navigation') n.carteNavigation = `${idScene(scene.nom)}.hnav`;
      else if (n.genre === 'morceau' && n.fichier !== undefined) n.carteNavigation = nomDeLaCopie(`${n.fichier}.hnav`);
    }
  }
  return {
    type: 'scene',
    id: idScene(scene.nom),
    nom: scene.nom,
    largeur: scene.largeur,
    hauteur: scene.hauteur,
    description: scene.description ? t.valeur(scene.description) : { type: 'texte', parties: [{ texte: scene.nom }] },
    ...(scene.fond && !ciel ? { fond: t.valeur(scene.fond) } : {}),
    ...(scene.troisD ? { troisD: true as const } : {}),
    ...(ciel ? { ciel: true as const } : {}),
    ...(SCENES_PHYSIQUES.has(scene) ? { physique: true as const } : {}),
    ...(scene.gravite ? { gravite: t.valeur(scene.gravite) } : {}),
    ...(scene.troisD
      ? {
          materiaux: materiaux.map((m) => ({
            nom: m.nom,
            ...(m.couleur ? { couleur: t.valeur(m.couleur) } : {}),
            ...(m.metal ? { metal: t.valeur(m.metal) } : {}),
            ...(m.rugosite ? { rugosite: t.valeur(m.rugosite) } : {}),
            ...(m.texture !== undefined ? { texture: m.texture } : {}),
            ...(m.relief !== undefined ? { relief: m.relief } : {}),
            ...(m.carteRugosite !== undefined ? { carteRugosite: m.carteRugosite } : {}),
            ...(m.repetition ? { repetition: t.valeur(m.repetition) } : {}),
            ...(m.lueur ? { lueur: t.valeur(m.lueur) } : {}),
            ...(m.couleurLueur ? { couleurLueur: t.valeur(m.couleurLueur) } : {}),
            ...(m.transparence ? { transparence: t.valeur(m.transparence) } : {}),
            ...(m.decoupe ? { decoupe: true as const } : {}),
            ...(m.vernis ? { vernis: t.valeur(m.vernis) } : {}),
            ...(m.refraction ? { refraction: t.valeur(m.refraction) } : {}),
            ...(m.velours ? { velours: t.valeur(m.velours) } : {}),
            ...(m.translucidite ? { translucidite: t.valeur(m.translucidite) } : {}),
          })),
        }
      : {}),
    classes: scene.classes,
    corps,
    ...(parDessus ? { parDessus } : {}),
    ...(bandeauMesures ? { bandeauMesures: true as const } : {}),
    ...(mesurer ? { mesurer: true as const } : {}),
    ...(scene.troisD ? realisteDe(scene) : {}),
    ...(scene.troisD ? indirecteDe(scene) : {}),
    ...(scene.troisD ? ventDeScene(scene) : {}),
    ligne: scene.ligne,
  };
}

/** Le vent (palier R4, phrase 72) : la première ligne « vent » du premier niveau. */
function ventDeScene(scene: Scene): { vent?: { x: number; z: number; force: number } } {
  const vent = ventDe(scene.corps.find((i): i is Vent => i.type === 'Vent'));
  return vent ? { vent } : {};
}

/** La lumière indirecte (palier R3, phrase 67). */
function indirecteDe(scene: Scene): { indirecte?: { suitLeSoleil?: true } } {
  const ligne = scene.corps.find((i): i is LumiereIndirecte => i.type === 'LumiereIndirecte');
  return ligne ? { indirecte: ligne.suitLeSoleil ? { suitLeSoleil: true } : {} } : {};
}

/** Les réglages du rendu réaliste (palier R2) : des nombres écrits, vérifiés par l'analyse. */
function realisteDe(scene: Scene): { realiste?: ReglagesRealisteRI } {
  const rendu = scene.corps.find((i): i is RenduRealiste => i.type === 'RenduRealiste');
  if (!rendu) return {};
  const etalonnage = scene.corps.find((i): i is Etalonnage => i.type === 'Etalonnage');
  const exposition = nombreEcrit(rendu.exposition);
  const halo = nombreEcrit(rendu.halo);
  const force = etalonnage ? nombreEcrit(etalonnage.force) : undefined;
  return {
    realiste: {
      ...(exposition !== undefined ? { exposition } : {}),
      ...(halo !== undefined ? { halo } : {}),
      ...(rendu.sansHalo ? { sansHalo: true as const } : {}),
      ...(rendu.sansContact ? { sansContact: true as const } : {}),
      ...(etalonnage ? { etalonnage: { fichier: etalonnage.fichier, force: force === undefined ? 1 : force / 100 } } : {}),
    },
  };
}

/**
 * Les formes de la scène et son interface (« par-dessus la scene », I1 à I3). Sans le bloc, les formes sont
 * traduites exactement comme avant. Avec lui : chaque élément garde sa place, un « si » est descendu jusqu'à chaque
 * élément, et chaque vue de dessus ajoute une forme `dessus` en fin de formes (sous le même « si »).
 */
function corpsEtParDessus(scene: Scene, t: Traduire): { corps: NoeudVue[]; parDessus?: EntreeParDessus[] } {
  const bloc = scene.corps.find((i): i is ParDessusScene => i.type === 'ParDessusScene');
  const sansMeta = scene.corps.filter((i) => i.type !== 'ParDessusScene' && i.type !== 'MesuresScene' && i.type !== 'RenduRealiste' && i.type !== 'Etalonnage' && i.type !== 'LumiereIndirecte' && i.type !== 'Vent');
  if (!bloc) return { corps: t.vue(sansMeta) };
  const corps = t.vue(sansMeta);
  const entrees: EntreeParDessus[] = [];
  const formes: NoeudVue[] = [];
  let rang = 0;
  /** Une condition traduite sans ses branches : son test, et ses locales éventuelles. */
  const condition = (c: Extract<Instruction, { type: 'Condition' }>): Extract<NoeudVue, { type: 'condition' }> => {
    const [traduite] = t.vue([{ ...c, alors: [], sinon: [] }]);
    return traduite as Extract<NoeudVue, { type: 'condition' }>;
  };
  /** `envelopper` remet le noeud sous les conditions qui le gardent, de la plus proche à la plus lointaine. */
  const lire = (lignes: Instruction[], envelopper: (n: NoeudVue) => NoeudVue): void => {
    for (const i of lignes) {
      if (i.type === 'Condition') {
        const c = condition(i);
        lire(i.alors, (n) => envelopper({ ...c, alors: [...c.alors, n], sinon: [] }));
        lire(i.sinon, (n) => envelopper({ ...c, alors: [], sinon: [n] }));
      } else if (i.type === 'VueDessus' && i.place) {
        const vue = vueDessusDe(i, scene, rang++, t);
        entrees.push({ place: i.place, noeud: envelopper(vue.case) });
        formes.push(envelopper(vue.forme));
      } else if (i.type === 'Element' && i.place) {
        for (const n of t.vue([i])) entrees.push({ place: i.place, noeud: envelopper(n) });
      }
    }
  };
  lire(bloc.corps, (n) => n);
  return { corps: [...corps, ...formes], parDessus: entrees };
}

/** Une vue de dessus : sa case dans l'interface, et sa forme `dessus` réévaluée à chaque image avec les autres. */
function vueDessusDe(vue: VueDessus, scene: Scene, rang: number, t: Traduire): { case: VueDessusRI; forme: FormeRI } {
  const zero = { type: 'nombre' as const, valeur: 0 };
  return {
    case: { type: 'vueDessus', id: `${idScene(scene.nom)}-dessus-${rang}`, scene: idScene(scene.nom), rang, largeur: vue.largeur, hauteur: vue.hauteur, largeurScene: scene.largeur, hauteurScene: scene.hauteur, ligne: vue.ligne },
    forme: {
      type: 'forme',
      genre: 'dessus',
      x: zero,
      y: zero,
      largeur: { type: 'nombre', valeur: vue.largeur },
      hauteur: { type: 'nombre', valeur: vue.hauteur },
      cle: rang,
      ...(vue.suivi ? { suivi: t.valeur(vue.suivi) } : {}),
      ...(vue.hauteurVue ? { distance: t.valeur(vue.hauteurVue) } : {}),
      ligne: vue.ligne,
    },
  };
}

const texteEcrit = (e: Expression | undefined): string | undefined =>
  e?.type === 'Chaine' && e.parties.every((p) => p.type === 'texte') ? e.parties.map((p) => (p.type === 'texte' ? p.valeur : '')).join('') : undefined;

/** Un décor (phrase 53) : son conteneur à lui (un par place), le .hscene lu, sa place, et un nom interne qui n'est pas une zone. */
function decorDe(forme: FormeScene): Partial<FormeRI> {
  const nombre = (e: Expression | undefined) => (e?.type === 'Nombre' ? e.valeur : 0);
  const decalage: [number, number, number] = [nombre(forme.x), nombre(forme.y), nombre(forme.z)];
  const decale = decalage.some((n) => n !== 0);
  const source = forme.fichier ?? '';
  const fichier = fichierDuDecor(source, decale ? decalage : undefined);
  return { toujours: true, fichier, fichierSource: source, nomZone: `decor:${fichier}`, ...(decale ? { decalage } : {}) };
}

export function formeDe(forme: FormeScene, t: Traduire, avecAncre = false): FormeRI {
  const v = (e: Expression | undefined) => (e ? t.valeur(e) : undefined);
  const rotation = forme.rotation
    ? ROTATIONS_EN_RADIANS.has(forme.rotation)
      ? t.valeur(forme.rotation)
      : ({ type: 'calcul', operateur: '*', gauche: t.valeur(forme.rotation), droite: { type: 'nombre', valeur: Math.PI / 180 } } satisfies Valeur)
    : undefined;
  const ecrite = forme.genre === 'image' ? texteEcrit(forme.contenu) : undefined;
  const ecriteAnimation = forme.genre === 'animation' ? texteEcrit(forme.contenu) : undefined;
  const champs = {
    x: v(forme.x)!, y: v(forme.y)!, largeur: v(forme.largeur), hauteur: v(forme.hauteur), rayon: v(forme.rayon), x2: v(forme.x2), y2: v(forme.y2), contenu: v(forme.contenu), couleur: v(forme.couleur), rotation, opacite: v(forme.opacite),
    suivi: v(forme.suivi), mondeLargeur: v(forme.mondeLargeur), mondeHauteur: v(forme.mondeHauteur), zoom: v(forme.zoom), nombre: v(forme.nombre), duree: v(forme.duree),
  };
  return {
    type: 'forme',
    genre: forme.genre,
    ...Object.fromEntries(Object.entries(champs).filter(([, valeur]) => valeur !== undefined)),
    ...(ecrite !== undefined && estFichierLocal(ecrite) ? { locale: ecrite } : {}),
    ...(ecriteAnimation !== undefined && estFichierLocal(ecriteAnimation) ? { locale: ecriteAnimation } : {}),
    ...(forme.fichier !== undefined ? { fichier: forme.fichier } : {}),
    ...(forme.cases ? { cases: { debut: t.valeur(forme.cases.debut), fin: t.valeur(forme.cases.fin), vitesse: t.valeur(forme.cases.vitesse) } } : {}),
    ...(forme.genre === 'particules' ? { source: forme.ligne } : {}),
    ...(forme.z ? { z: t.valeur(forme.z) } : {}),
    ...(forme.rotation3 ? { rotation3: forme.rotation3.map((e) => t.valeur(e)) as [Valeur, Valeur, Valeur] } : {}),
    ...(forme.echelle ? { echelle: t.valeur(forme.echelle) } : {}),
    ...(forme.profondeur ? { profondeur: t.valeur(forme.profondeur) } : {}),
    ...(forme.materiau !== undefined ? { materiau: forme.materiau } : {}),
    ...(forme.animationModele ? { animationModele: t.valeur(forme.animationModele) } : {}),
    ...(forme.cible ? { cible: forme.cible.map((e) => t.valeur(e)) as [Valeur, Valeur, Valeur] } : {}),
    ...(forme.champ ? { champ: t.valeur(forme.champ) } : {}),
    ...(forme.focale ? { focale: t.valeur(forme.focale) } : {}),
    ...(forme.ouverture ? { ouverture: t.valeur(forme.ouverture) } : {}),
    ...(forme.distance ? { distance: t.valeur(forme.distance) } : {}),
    ...(forme.direction ? { direction: forme.direction.map((e) => t.valeur(e)) as [Valeur, Valeur, Valeur] } : {}),
    ...(forme.intensite ? { intensite: t.valeur(forme.intensite) } : {}),
    ...(forme.portee ? { portee: t.valeur(forme.portee) } : {}),
    ...(forme.angle ? { angle: t.valeur(forme.angle) } : {}),
    ...(forme.natif ? { natif: { nom: forme.natif.nom, reglages: forme.natif.reglages.map((r) => ({ nom: r.nom, valeur: t.valeur(r.valeur) })) } } : {}),
    ...(forme.case ? { case: { numero: t.valeur(forme.case.numero), total: forme.case.total } } : {}),
    ...(ROLES_PHYSIQUES.has(forme) ? { physique: ROLES_PHYSIQUES.get(forme)!, cle: forme.ligne } : {}),
    ...(forme.masse ? { masse: t.valeur(forme.masse) } : {}),
    ...(forme.rebond ? { rebond: t.valeur(forme.rebond) } : {}),
    ...(forme.frottement ? { frottement: t.valeur(forme.frottement) } : {}),
    ...(forme.roues ? { roues: { nombre: forme.roues.nombre, rayon: t.valeur(forme.roues.rayon) } } : {}),
    ...(forme.sansTraverser ? { sansTraverser: true as const } : {}),
    ...(forme.ombres ? { ombres: true as const } : {}),
    ...(forme.porteeOmbres ? { porteeOmbres: t.valeur(forme.porteeOmbres) } : {}),
    ...(forme.sansOmbre ? { sansOmbre: true as const } : {}),
    ...(forme.heure ? { heure: t.valeur(forme.heure) } : {}),
    ...(forme.nuages ? { nuages: t.valeur(forme.nuages) } : {}),
    ...(forme.debut ? { debut: t.valeur(forme.debut) } : {}),
    ...(forme.fin ? { fin: t.valeur(forme.fin) } : {}),
    ...(forme.fonduAnimation ? { fonduAnimation: t.valeur(forme.fonduAnimation) } : {}),
    ...(forme.melangeAnimation ? { melangeAnimation: { premiere: t.valeur(forme.melangeAnimation.premiere), seconde: t.valeur(forme.melangeAnimation.seconde), facteur: t.valeur(forme.melangeAnimation.facteur) } } : {}),
    ...(forme.sansBoucle ? { sansBoucle: true as const } : {}),
    ...(forme.vitesseAnimation ? { vitesseAnimation: t.valeur(forme.vitesseAnimation) } : {}),
    ...(forme.materiauPente !== undefined ? { materiauPente: forme.materiauPente } : {}),
    ...(forme.sourceInstances ? { sourceInstances: t.valeur(forme.sourceInstances) } : {}),
    ...(forme.modeleLointain !== undefined ? { modeleLointain: forme.modeleLointain } : {}),
    ...(forme.distanceLointain ? { distanceLointain: t.valeur(forme.distanceLointain) } : {}),
    ...(forme.volume ? { volume: t.valeur(forme.volume) } : {}),
    ...(forme.ambiance !== undefined ? { ambiance: forme.ambiance } : {}),
    ...(forme.reverberation ? { reverberation: t.valeur(forme.reverberation) } : {}),
    ...(forme.mursEtouffent ? { mursEtouffent: true as const } : {}),
    ...(forme.nomZone !== undefined ? { nomZone: forme.nomZone } : {}),
    ...(forme.toujours ? decorDe(forme) : {}),
    ...(forme.penteMaximale ? { penteMaximale: t.valeur(forme.penteMaximale) } : {}),
    ...(forme.hauteurMarche ? { hauteurMarche: t.valeur(forme.hauteurMarche) } : {}),
    ...(forme.flou ? { flou: t.valeur(forme.flou) } : {}),
    ...(forme.vagues ? { vagues: t.valeur(forme.vagues) } : {}),
    ...(forme.rayons ? { rayons: true as const } : {}),
    ...(forme.feuillage ? { feuillage: true as const } : {}),
    ...(avecAncre ? (() => { const a = ancreDeForme(forme); return a !== undefined ? { ancre: a } : {}; })() : {}),
    ...(forme.corps ? { corps: t.vue(forme.corps) } : {}),
    ...(forme.genre === 'texte' ? { taille: TAILLES_TEXTE[forme.taille ?? 'normale'] } : {}),
    ligne: forme.ligne,
  } as FormeRI;
}

export function sonDe(son: SonJeu, t: Pick<Traduire, 'valeur'>): ActionSonRI {
  return {
    type: 'son',
    operation: son.operation,
    ...(son.fichier !== undefined ? { fichier: son.fichier } : {}),
    ...(son.volume ? { volume: t.valeur(son.volume) } : {}),
    ...(son.boucle ? { boucle: true } : {}),
    ...(son.duree ? { duree: t.valeur(son.duree) } : {}),
    ...(son.manette !== undefined ? { manette: son.manette } : {}),
    ...(son.depuis ? { depuis: t.valeur(son.depuis) } : {}),
  };
}

/** « pousser … », « appliquer une force … », « conduire … », « deplacer … de … », « avancer » (niveau 4). */
export function physiqueDe(p: PhysiqueJeu, t: Pick<Traduire, 'valeur'>): ActionPhysiqueRI {
  return {
    type: 'physique',
    operation: p.operation,
    ...(p.objet ? { objet: t.valeur(p.objet) } : {}),
    ...(p.vecteur ? { vecteur: p.vecteur.map((e) => t.valeur(e)) as [Valeur, Valeur, Valeur] } : {}),
    ...(p.acceleration ? { acceleration: t.valeur(p.acceleration) } : {}),
    ...(p.direction ? { direction: t.valeur(p.direction) } : {}),
    ...(p.frein ? { frein: t.valeur(p.frein) } : {}),
  };
}

/** « tourner la camera de … » (niveau 3) : une action de jeu, comme les sons. */
export function tournerDe(t: TournerCamera, tr: Pick<Traduire, 'valeur'>): ActionSonRI {
  return { type: 'son', operation: 'tourner', angle: tr.valeur(t.angle) };
}

export function valeurJeuDe(valeur: ValeurJeu, t: Pick<Traduire, 'valeur'>): ValeurJeuRI {
  return {
    type: 'jeu',
    operation: valeur.operation,
    ...(valeur.touche !== undefined ? { touche: toucheTenue(valeur.touche) ?? valeur.touche } : {}),
    ...(valeur.bouton !== undefined ? { bouton: valeur.bouton } : {}),
    ...(valeur.axe !== undefined ? { axe: valeur.axe } : {}),
    ...(valeur.manette !== undefined ? { manette: valeur.manette } : {}),
    ...(valeur.scene !== undefined ? { scene: idScene(valeur.scene) } : {}),
    ...(valeur.zone !== undefined ? { zone: valeur.zone } : {}),
    ...(valeur.repere !== undefined ? { repere: valeur.repere, ligne: valeur.ligne } : {}),
    ...(valeur.gauche ? { gauche: t.valeur(valeur.gauche) } : {}),
    ...(valeur.droite ? { droite: t.valeur(valeur.droite) } : {}),
    ...(valeur.negation ? { negation: true } : {}),
    ...(valeur.fichier !== undefined ? { fichier: valeur.fichier } : {}),
    ...(valeur.couche !== undefined ? { couche: valeur.couche } : {}),
    ...(valeur.vecteur ? { vecteur: valeur.vecteur.map((e) => t.valeur(e)) as [Valeur, Valeur, Valeur] } : {}),
    ...(valeur.distance ? { distance: t.valeur(valeur.distance) } : {}),
    ...(valeur.champs ? { champs: valeur.champs } : {}),
    ...(valeur.liste ? { liste: true as const } : {}),
  };
}

// ─── Ce que les cibles partagent ──────────────────────────────────────────

/** Les scènes d'une vue (dans les blocs, les conditions, les fenêtres). */
export function scenesDe(vue: NoeudVue[]): SceneRI[] {
  const trouvees: SceneRI[] = [];
  const parcourir = (noeuds: NoeudVue[]) => {
    for (const n of noeuds) {
      if (n.type === 'scene') trouvees.push(n);
      else if (n.type === 'condition') {
        parcourir(n.alors);
        parcourir(n.sinon);
      } else if ('corps' in n && Array.isArray(n.corps)) parcourir(n.corps as NoeudVue[]);
    }
  };
  parcourir(vue);
  return trouvees;
}

/** Vrai si l'écran emploie une phrase des jeux (une scène, un son, une valeur de partie, une séquence). */
export function emploieLesJeux(ecran: { vue: NoeudVue[]; gestionnaires: Gestionnaire[]; sequences?: SequenceRI[] }): boolean {
  if (ecran.sequences && ecran.sequences.length > 0) return true;
  const texte = JSON.stringify([ecran.vue, ecran.gestionnaires]);
  return /"type":"(scene|son|jeu|physique|salon|jouerSequence)"/.test(texte) || /"declencheur":"(image|toucheScene|evenementSalon)"/.test(texte);
}

/** Les images des scènes et les sons écrits en toutes lettres : la commande les recopie avec les autres médias. */
export function mediasDesJeux(ecrans: { vue: NoeudVue[]; gestionnaires: Gestionnaire[]; sequences?: SequenceRI[] }[]): { chemin: string; genre: 'image' | 'audio'; ligne: number }[] {
  const trouves: { chemin: string; genre: 'image' | 'audio'; ligne: number }[] = [];
  const voir = (x: unknown, ligne: number): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e, ligne);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    if (o.type === 'forme' && typeof o.locale === 'string') trouves.push({ chemin: o.locale, genre: 'image', ligne: ici });
    // Les textures des matériaux 3d (niveaux 3 et 5C), écrites à côté du fichier Humalis.
    if (o.type === 'scene' && Array.isArray(o.materiaux)) {
      for (const m of o.materiaux as { texture?: string; relief?: string; carteRugosite?: string }[]) {
        for (const c of [m.texture, m.relief, m.carteRugosite]) {
          if (typeof c === 'string' && estFichierLocal(c)) trouves.push({ chemin: c, genre: 'image', ligne: ici });
        }
      }
    }
    if (o.type === 'son' && typeof o.fichier === 'string' && estFichierLocal(o.fichier)) trouves.push({ chemin: o.fichier, genre: 'audio', ligne: ici });
    // Les sources sonores des scènes 3d (niveau 5G) : « son "riviere.wav" a … en boucle ».
    if (o.type === 'forme' && o.genre === 'son' && typeof o.fichier === 'string' && estFichierLocal(o.fichier)) trouves.push({ chemin: o.fichier, genre: 'audio', ligne: ici });
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur, ici);
  };
  for (const e of ecrans) {
    voir(e.vue, 0);
    for (const g of e.gestionnaires) voir(g, g.ligne);
    for (const seq of e.sequences ?? []) {
      if (seq.musique && estFichierLocal(seq.musique.fichier)) {
        trouves.push({ chemin: seq.musique.fichier, genre: 'audio', ligne: seq.musique.ligne });
      }
    }
  }
  return trouves;
}
