import { estChargement, estEssaiPersistance } from '../parser/persistance.js';
/**
 * L'analyse des jeux (plan 2026-12-01-jeux-et-gpu) : la scène et ses formes, « a chaque image »,
 * « quand l'utilisateur touche "…" », les sons, et les valeurs lues pendant une partie.
 *
 * L'analyseur d'une page (analyse.ts) garde une instance de `JeuxDeLaPage` et lui passe chaque phrase
 * des jeux ; les messages et les règles vivent ici, pour que le reste du langage n'y rencontre pas ces lignes.
 */
import type { Evenement, Expression, Instruction, Test } from '../parser/ast.js';
import type { JouerSequence, Sequence } from '../parser/ast-sequences.js';
import { analyserSequencePage, verifierFinSequencesPage } from './sequences.js';
import type { Etalonnage, FormeScene, Materiau, MesuresScene, RenduRealiste, MouvementJeu, ParDessusScene, PhysiqueJeu, PlaceEcran, Scene, SonJeu, TournerCamera, ValeurJeu, VueDessus } from '../parser/ast-jeux.js';
import type { Element } from '../parser/ast.js';
import { parDessusHorsScene, placeHorsBloc, verifierBlocsParDessus, verifierVueDessus, type OutilsParDessus } from './par-dessus.js';
import { champsDuCorps, phrasePhysique, preparerPhysique, SCENES_PHYSIQUES, TYPE_RAYON } from './physique.js';
import { GENRES_3D, forme3d, materiau as verifierMateriau } from './jeux3d.js';
import { SANS_NAVIGATION, TYPE_CHEMIN } from './navigation3d.js';
import { EXEMPLES_ZONES } from '../parser/zones.js';
import { EXEMPLES_REALISTE } from '../parser/rendu-realiste.js';
import { verifierRenduRealiste } from './rendu-realiste.js';
import { ligneIndirecteHorsScene, verifierR3 } from './rendu-r3.js';
import { ventHorsScene, verifierVent } from './rendu-r4.js';
import { normaliser } from '../lexer/motsCles.js';
import type { Hote } from './interactions.js';
import { lireTouches } from './interactions.js';
import { lireCouleur } from './couleurs.js';
import { type TypeValeur, BOOLEEN, NOMBRE, INCONNU, estConnu, decrireType, listeDe } from './types.js';
import { memesDimensions, DIMENSION_ANGLE } from './unites.js';

/** Les rotations écrites en angle (« 30 degres », une variable d'angle) : déjà en radians. Les autres nombres sont des degrés. */
export const ROTATIONS_EN_RADIANS = new WeakSet<Expression>();

/** Le temps d'une image, en secondes : « a chaque image » passe 60 fois par seconde, sur chaque appareil. */
export const ECART_IMAGE = 1 / 60;

/** « point » : là où le doigt (ou la souris) touche la scène, dans ses coordonnées. */
export const TYPE_POINT: TypeValeur = { genre: 'fiche', champs: [{ nom: 'x', type: NOMBRE }, { nom: 'y', type: NOMBRE }] };

/** « deplacer heros … » : la nouvelle place et la nouvelle vitesse, et « au_sol » (posée en descendant). */
export const TYPE_DEPLACEMENT: TypeValeur = {
  genre: 'fiche',
  champs: [{ nom: 'x', type: NOMBRE }, { nom: 'y', type: NOMBRE }, { nom: 'vx', type: NOMBRE }, { nom: 'vy', type: NOMBRE }, { nom: 'au_sol', type: BOOLEEN }],
};

/** « rebondir balle sur raquette » : la nouvelle place et la nouvelle vitesse. */
export const TYPE_REBOND: TypeValeur = { genre: 'fiche', champs: [{ nom: 'x', type: NOMBRE }, { nom: 'y', type: NOMBRE }, { nom: 'vx', type: NOMBRE }, { nom: 'vy', type: NOMBRE }] };

/** « mesures de la scene » (niveau 6, phrase 59) : la fiche des mesures moyennées sur 500 ms. */
export const TYPE_MESURES: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'images_par_seconde', type: NOMBRE },
    { nom: 'duree_ms', type: NOMBRE },
    { nom: 'logique_ms', type: NOMBRE },
    { nom: 'physique_ms', type: NOMBRE },
    { nom: 'dessin_ms', type: NOMBRE },
    { nom: 'appels', type: NOMBRE },
    { nom: 'triangles', type: NOMBRE },
    { nom: 'textures_mo', type: NOMBRE },
  ],
};

/** Les scènes dont les compteurs doivent être compilés (bandeau ou lecture par « mesures de la scene »). */
export const SCENES_MESUREES = new WeakSet<Scene>();

/** Les cartes de Tiled acceptées (format JSON). */
/** « repere "depart" dans "village.hscene" » (phrase 53) : la place d'un repère dans le monde, et sa direction. */
export const TYPE_REPERE: TypeValeur = { genre: 'fiche', champs: [{ nom: 'x', type: NOMBRE }, { nom: 'y', type: NOMBRE }, { nom: 'z', type: NOMBRE }, { nom: 'rotation', type: NOMBRE }] };
const EXEMPLE_REPERE = EXEMPLES_ZONES.valeurRepere;

export const EXTENSIONS_TUILES = /\.(tmj|json)$/i;

/** L'identifiant d'une scène, le même pour l'analyse, la représentation intermédiaire et les cibles. */
export function idScene(nom: string): string {
  return `scene-${normaliser(nom).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'jeu'}`;
}

/** Les touches qu'on peut tenir : une touche seule (« gauche », « espace », « a ») ou un modificateur. */
export function toucheTenue(texte: string): string | undefined {
  const seul = normaliser(texte.trim());
  if (['maj', 'controle', 'alt'].includes(seul)) return seul;
  const lu = lireTouches(texte);
  return 'touches' in lu && !lu.touches.includes('+') ? lu.touches : undefined;
}

/** « si l'utilisateur touche "terrain" : » : la scène, si le test est cette seule condition (sa branche lit « point »). */
export function sceneDuTest(test: Test): string | undefined {
  if (test.type !== 'Comparaison' || test.operateur !== 'vrai' || test.negation) return undefined;
  const g = test.gauche;
  return g.type === 'ValeurJeu' && g.operation === 'sceneTouchee' ? g.scene : undefined;
}

/**
 * Ce qu'une forme garde d'une valeur qu'on peut heurter : un rectangle (x, y, largeur, hauteur) ou un cercle
 * (x, y, rayon) ; en 3d (niveau 3, la fiche a z), une boîte (largeur, hauteur, profondeur) ou une sphère (rayon).
 */
export type Boite = 'rectangle' | 'cercle' | 'boite' | 'sphere' | 'inconnue' | { manque: string };

export function boiteDe(type: TypeValeur): Boite {
  if (!estConnu(type) || type.genre === 'sorte' || type.genre === 'donnee') return 'inconnue';
  if (type.genre !== 'fiche') return { manque: `${decrireType(type)}, pas une fiche` };
  if (type.formes?.length) return 'inconnue';
  const nombre = (nom: string) => {
    const champ = type.champs.find((c) => c.nom === nom);
    return champ !== undefined && (!estConnu(champ.type) || champ.type.genre === 'nombre');
  };
  if (!nombre('x') || !nombre('y')) return { manque: 'une fiche sans x et y en nombres' };
  if (nombre('z')) {
    if (nombre('rayon')) return 'sphere';
    if (nombre('largeur') && nombre('hauteur') && nombre('profondeur')) return 'boite';
    return { manque: 'une fiche 3d (avec z) sans largeur, hauteur et profondeur, ni rayon' };
  }
  if (nombre('rayon')) return 'cercle';
  if (nombre('largeur') && nombre('hauteur')) return 'rectangle';
  return { manque: 'une fiche sans largeur et hauteur, ni rayon' };
}
const en3d = (b: Boite) => b === 'boite' || b === 'sphere';

const PHRASES_SCENE = 'rectangle, cercle, ligne, image, texte, camera, tuiles, animation, particules, avec pour chaque, si et variable';
const PHRASES_SCENE_3D = 'camera, modele, modeles, cube, sphere, plan, terrain, zone, morceau, decor, navigation, lumiere, ciel, brouillard, son, acoustique, un dessin écrit à la main, avec pour chaque, si et variable';

/** « heros », « partie.heros » : la variable et le chemin des champs ; undefined pour une autre valeur. */
function cheminDe(e: Expression): { nom: string; champs: string[] } | undefined {
  if (e.type === 'Reference') return { nom: e.nom, champs: [] };
  if (e.type === 'AccesChamp') {
    const objet = cheminDe(e.objet);
    return objet && { nom: objet.nom, champs: [...objet.champs, e.champ] };
  }
  return undefined;
}

/** Les lignes écrites pour chaque « deplacer » et « rebondir » accepté : la représentation intermédiaire les traduit. */
export const MOUVEMENTS = new WeakMap<MouvementJeu, Instruction[]>();

/** Les instructions qui attendent : interdites à chaque image (la partie ne s'arrête pas pour elles). */
const ATTENTES = new Set(['Attente', 'Requete', 'Confirmer', 'EnMemeTemps', 'FinDeTache']);

function parcourir(instructions: Instruction[], f: (i: Instruction) => void, ignorer?: (i: Instruction) => boolean): void {
  for (const i of instructions) {
    if (ignorer?.(i)) continue;
    f(i);
    const r = i as unknown as Record<string, unknown>;
    for (const champ of ['corps', 'alors', 'sinon', 'siErreur']) if (Array.isArray(r[champ])) parcourir(r[champ] as Instruction[], f, ignorer);
    if (i.type === 'Selon') for (const c of i.cas) parcourir(c.corps, f, ignorer);
  }
}

/** Où l'on est quand on lit une valeur des jeux. */
export interface PlaceJeu {
  contexte: 'vue' | 'evenement';
  dansFonction: boolean;
}

/** Les matériaux de la page de chaque scène 3d (niveau 3) : la représentation intermédiaire les lui donne. */
export const MATERIAUX_DES_SCENES = new WeakMap<Scene, Materiau[]>();

export class JeuxDeLaPage {
  /** Les scènes de la page, par nom. */
  readonly scenes = new Map<string, { id: string; ligne: number; troisD: boolean; noeud: Scene }>();
  /** Les matériaux de la page (niveau 3), par nom. */
  readonly materiaux = new Map<string, Materiau>();
  /** La ligne du « a chaque image » de la page. */
  private image?: number;
  /** Plus que 0 pendant l'analyse des formes d'une scène. */
  private profondeur = 0;

  /** Les genres des formes des scènes qui ont de la physique (niveau 4) : « vehicule », « personnage »… */
  private readonly genresPhysiques = new Set<string>();
  private aDeLaPhysique = false;
  /** Les fichiers de terrains déclarés dans les scènes 3d de la page (niveau 5C). */
  readonly terrains = new Set<string>();
  /** Les zones et morceaux déclarés dans les scènes 3d de la page (niveau 5E), par nom. */
  readonly zones = new Map<string, number>();
  /** Les décors posés (niveau 6C), par fichier et place : la ligne. */
  private readonly decors = new Map<string, number>();
  /** La ligne de la navigation de la page (niveau 5F) : une seule par page ; le nom de sa carte (« scene-x.hnav »). */
  navigation?: number;
  carteNavigation?: string;
  /** Zone 8 (P4 à P12) : les séquences de la page, leurs appels « jouer la sequence » et les tailles de listes littérales. */
  private readonly sequencesPage: Sequence[] = [];
  private readonly nomsSequences = new Map<string, number>();
  private readonly appelsSequences: JouerSequence[] = [];
  private readonly taillesListes = new Map<string, number>();

  constructor(private readonly hote: Hote, corps: Instruction[], private readonly dessins3d: ReadonlySet<string> = new Set()) {
    // Le niveau 4 : les scènes qui ont de la physique, et le pas écrit en tête de « a chaque image » (physique.ts).
    preparerPhysique(hote, corps);
    for (const i of corps) {
      if (i.type === 'Variable' && i.valeur.type === 'Liste') this.taillesListes.set(i.nom, i.valeur.elements.length);
    }
    parcourir(corps, (i) => {
      if (i.type === 'Scene' && i.troisD) {
        parcourir(i.corps, (f) => {
          if (f.type === 'FormeScene' && f.genre === 'terrain' && f.fichier !== undefined) this.terrains.add(f.fichier);
          if (f.type === 'FormeScene' && f.genre === 'navigation') {
            if (this.navigation !== undefined) {
              this.hote.erreur(`la page a déjà une navigation (ligne ${this.navigation}) : « chemin depuis … vers … » cherche sur une seule carte navigable par page.`, f.ligne);
            } else {
              this.navigation = f.ligne;
              this.carteNavigation = `${idScene(i.nom)}.hnav`;
            }
          }
          // Un décor (phrase 53) n'est pas une zone : le même fichier peut être posé à deux places, pas deux fois à la même.
          if (f.type === 'FormeScene' && f.genre === 'morceau' && f.toujours) {
            const place = [f.x, f.y, f.z].map((e) => (e?.type === 'Nombre' ? e.valeur : '?')).join(',');
            const cle = `${f.fichier}@${place}`;
            const deja = this.decors.get(cle);
            if (deja !== undefined) this.hote.erreur(`ce décor est déjà posé à cette place (ligne ${deja}) : retirez une des deux lignes, ou donnez-lui une autre place.`, f.ligne);
            else this.decors.set(cle, f.ligne);
          } else if (f.type === 'FormeScene' && (f.genre === 'zone' || f.genre === 'morceau') && f.nomZone) {
            const deja = this.zones.get(f.nomZone);
            if (deja !== undefined) {
              this.hote.erreur(`la page a déjà une zone « ${f.nomZone} » (ligne ${deja}) : donnez-lui un autre nom.`, f.ligne);
            } else {
              this.zones.set(f.nomZone, f.ligne);
            }
          }
        });
      }
      if (i.type === 'Scene' && SCENES_PHYSIQUES.has(i)) {
        this.aDeLaPhysique = true;
        parcourir(i.corps, (f) => {
          if (f.type === 'FormeScene') this.genresPhysiques.add(f.genre);
        });
      }
    });
    parcourir(corps, (i) => {
      if (i.type === 'Materiau') {
        const deja = this.materiaux.get(i.nom);
        if (deja) this.hote.erreur(`la page a déjà un matériau « ${i.nom} » (ligne ${deja.ligne}) : donnez-lui un autre nom.`, i.ligne);
        else this.materiaux.set(i.nom, i);
      }
      if (i.type !== 'Scene') return;
      const deja = this.scenes.get(i.nom);
      if (deja) this.hote.erreur(`la page a déjà une scène « ${i.nom} » (ligne ${deja.ligne}) : donnez-lui un autre nom.`, i.ligne);
      else this.scenes.set(i.nom, { id: idScene(i.nom), ligne: i.ligne, troisD: i.troisD === true, noeud: i });
    });
    parcourir(corps, (i) => {
      if (i.type === 'Scene' && i.troisD) MATERIAUX_DES_SCENES.set(i, [...this.materiaux.values()]);
    });
  }

  /** Vrai si la page a une scène 3d. */
  get aUneScene3d(): boolean {
    return [...this.scenes.values()].some((s) => s.troisD);
  }

  /** « materiau "carrosserie" avec … » : dans la page, hors des scènes ; couleur, metal et rugosite dans leurs bornes. */
  materiau(m: Materiau, place: PlaceJeu): void {
    if (place.dansFonction || place.contexte === 'evenement' || this.profondeur > 0) {
      this.hote.erreur('un matériau se déclare dans la page, hors des scènes et des événements : materiau "carrosserie" avec couleur rouge', m.ligne);
      return;
    }
    verifierMateriau(this.hote, m, (e) => this.couleur(e));
  }

  /** « pousser … », « appliquer une force … », « conduire … », « deplacer … de x, y, z » (niveau 4, physique.ts). */
  physique(p: PhysiqueJeu, place: PlaceJeu): void {
    phrasePhysique(this.hote, p, {
      dansUnEvenement: place.contexte === 'evenement' && !place.dansFonction,
      aDeLaPhysique: this.aDeLaPhysique,
      genres: this.genresPhysiques,
      nombre: (e, message) => this.attendre(e, 'nombre', message),
      fiche3d: (e, exemple) => this.point3d(e, exemple, 'vise'),
    });
  }

  /** « tourner la camera de … » : dans un événement d'une page qui a une scène 3d. */
  tourner(t: TournerCamera, place: PlaceJeu): void {
    if (place.dansFonction || place.contexte === 'vue') {
      this.hote.erreur('« tourner la camera » s’écrit dans un événement ou dans « a chaque image ».', t.ligne);
      return;
    }
    if (!this.aUneScene3d) this.hote.erreur('« tourner la camera » tourne la caméra d’une scène 3d, et la page n’en a pas : scene 3d "garage" de 800 par 600 avec description "…" :', t.ligne);
    this.attendre(t.angle, 'nombre', 'l’angle de « tourner la camera » est un nombre de degrés');
  }

  get dansUneScene(): boolean {
    return this.profondeur > 0;
  }

  // ─── L'interface par-dessus une scène (I1, I2, I3 : par-dessus.ts) ───

  /** Plus que 0 pendant l'analyse des lignes d'un « par-dessus la scene : ». */
  private parDessusEnCours = 0;

  private get outilsParDessus(): OutilsParDessus {
    return {
      erreur: (message, ligne) => this.hote.erreur(message, ligne),
      nombre: (e, message) => this.attendre(e, 'nombre', message),
      point3d: (e, exemple, quoi) => this.point3d(e, exemple, quoi),
    };
  }

  /** « par-dessus la scene : » ; `corps` analyse ses éléments comme ceux de la page. */
  parDessus(bloc: ParDessusScene, place: { corps: () => void }): void {
    if (this.profondeur === 0) parDessusHorsScene(this.outilsParDessus, bloc);
    this.parDessusEnCours++;
    try {
      place.corps();
    } finally {
      this.parDessusEnCours--;
    }
  }

  /** « vue de dessus de 160 par 160 en bas a gauche qui suit voiture ». */
  vueDessus(vue: VueDessus): void {
    verifierVueDessus(this.outilsParDessus, vue, this.sceneEnCours, this.parDessusEnCours > 0);
  }

  /** « texte "Score" en haut a gauche » : la place d'un élément, seulement par-dessus une scène. */
  placeElement(element: Element & { place: PlaceEcran }): void {
    if (this.parDessusEnCours === 0) placeHorsBloc(this.outilsParDessus, element, element.place);
  }

  /** « rendu realiste » et « etalonnage » (palier R2) : seulement dans une scène (la scène vérifie le reste). */
  ligneRealiste(i: RenduRealiste | Etalonnage): void {
    if (this.profondeur === 0) {
      const quoi = i.type === 'RenduRealiste' ? 'rendu realiste' : 'etalonnage';
      this.hote.erreur(`« ${quoi} » s’écrit dans une scène 3d : scene 3d "vallee" de 960 par 540 avec description "…" : puis ${quoi === 'rendu realiste' ? EXEMPLES_REALISTE.rendu : EXEMPLES_REALISTE.etalonnage}`, i.ligne);
    }
  }

  /** « vent » (palier R4) : seulement dans une scène (la scène vérifie le reste). */
  ligneVent(ligne: number): void {
    if (this.profondeur === 0) ventHorsScene(this.hote, ligne);
  }

  /** « lumiere indirecte » (palier R3) : seulement dans une scène (la scène vérifie le reste). */
  ligneIndirecte(ligne: number): void {
    if (this.profondeur === 0) ligneIndirecteHorsScene(this.hote, ligne);
  }

  /** « montrer les mesures de la scene » (niveau 6, phrase 59) : seulement dans une scène (2d ou 3d). */
  mesuresScene(m: MesuresScene): void {
    if (this.profondeur === 0) {
      this.hote.erreur('« montrer les mesures de la scene » s’écrit dans une scène (2d ou 3d) : scene "terrain" de 800 par 600 avec description "…" : puis montrer les mesures de la scene', m.ligne);
    }
  }

  /** « scene "terrain" de 800 par 600 … : » ; `corps` analyse ses formes (dans la vue). */
  scene(scene: Scene, place: PlaceJeu & { dansUneBoucle: boolean; corps: () => void }): void {
    const { erreur } = this.hote;
    if (place.dansFonction || place.contexte === 'evenement') {
      erreur('une scène s’écrit dans la page, comme une image : pas dans un événement ni une fonction.', scene.ligne);
      return;
    }
    if (place.dansUneBoucle) erreur('une scène ne se répète pas dans une boucle : chaque scène a son nom, et une seule place.', scene.ligne);
    if (this.profondeur > 0) erreur('une scène ne se place pas dans une autre scène.', scene.ligne);
    for (const [nom, valeur] of [['largeur', scene.largeur], ['hauteur', scene.hauteur]] as const) {
      if (!Number.isInteger(valeur) || valeur < 1 || valeur > 10000) erreur(`la ${nom} d’une scène est un nombre entier de 1 à 10000 : scene "${scene.nom}" de 800 par 600`, scene.ligne);
    }
    if (!scene.description) {
      erreur(`une scène a sa description, lue par les lecteurs d’écran : scene "${scene.nom}" de ${scene.largeur} par ${scene.hauteur} avec description "Ce que montre la scène" :`, scene.ligne);
    } else {
      this.attendre(scene.description, 'texte', 'la description d’une scène est un texte');
    }
    // « fond "ciel" » : un ciel dégradé, dans une scène 3d.
    const ciel = scene.troisD && scene.fond?.type === 'Chaine' && scene.fond.parties.length === 1 && scene.fond.parties[0]!.type === 'texte' && scene.fond.parties[0]!.valeur === 'ciel';
    if (scene.fond && !ciel) this.couleur(scene.fond);
    if (scene.corps.length === 0) this.hote.avertissement(`la scène « ${scene.nom} » ne dessine rien : écrivez ses formes en dessous, décalées (rectangle a 0, 0 de 10 par 10).`, scene.ligne);
    // « par-dessus la scene : » (par-dessus.ts) : sa forme ici, ses éléments analysés comme ceux de la page.
    verifierBlocsParDessus(this.outilsParDessus, scene);
    // « montrer les mesures de la scene » (niveau 6, phrase 59) : une fois, directement dans la scène.
    const mesuresDirectes = scene.corps.filter((i): i is MesuresScene => i.type === 'MesuresScene');
    if (mesuresDirectes.length > 0) SCENES_MESUREES.add(scene);
    for (const second of mesuresDirectes.slice(1)) {
      erreur(`« montrer les mesures de la scene » s’écrit une seule fois par scène (déjà ligne ${mesuresDirectes[0]!.ligne}).`, second.ligne);
    }
    const chercherMesuresImbriquees = (instructions: Instruction[], profond: boolean): void => {
      for (const i of instructions) {
        if (i.type === 'ParDessusScene') continue;
        if (i.type === 'MesuresScene') {
          if (profond) erreur('« montrer les mesures de la scene » s’écrit directement dans la scène, une fois, pas dans un « si » ni un « pour chaque ».', i.ligne);
          continue;
        }
        const r = i as unknown as Record<string, unknown>;
        for (const champ of ['corps', 'alors', 'sinon']) if (Array.isArray(r[champ])) chercherMesuresImbriquees(r[champ] as Instruction[], true);
      }
    };
    chercherMesuresImbriquees(scene.corps, false);
    // Palier R2 du rendu réaliste (phrases 63 à 66) : « rendu realiste », « mise au point », « etalonnage ».
    verifierRenduRealiste(this.hote, scene, { nombre: (e, message) => this.attendre(e, 'nombre', message) });
    // Palier R3 (phrases 67 à 70) : « lumiere indirecte », lieux de reflets, rayons du soleil.
    verifierR3(this.hote, scene);
    // Palier R4 (phrase 72) : le vent.
    verifierVent(this.hote, scene);
    parcourir(scene.corps, (i) => {
      // « vue de dessus » hors de son bloc : par-dessus.ts le dit plus précisément.
      if (!estChargement(i) && !['FormeScene', 'Boucle', 'Condition', 'Variable', 'Selon', 'ActionPersistance', 'VueDessus', 'MesuresScene', 'RenduRealiste', 'Etalonnage', 'LumiereIndirecte', 'Vent'].includes(i.type)) {
        const quoi = i.type === 'Element' ? `un élément « ${i.element} »` : i.type === 'Evenement' ? 'un événement' : i.type === 'Bloc' ? `un bloc « ${i.genre} »` : i.type === 'Materiau' ? 'un matériau' : 'cette ligne';
        erreur(`dans une scène${scene.troisD ? ' 3d' : ''}, on dessine : ${scene.troisD ? PHRASES_SCENE_3D : PHRASES_SCENE}. ${quoi[0]!.toUpperCase()}${quoi.slice(1)} se place hors de la scène, dans la page.`, i.ligne);
      } else if (i.type === 'FormeScene' && GENRES_3D.has(i.genre) !== (scene.troisD === true)) {
        erreur(scene.troisD ? `« ${i.genre} » se dessine dans une scène 2d ; dans une scène 3d, on dessine : ${PHRASES_SCENE_3D}.` : `« ${i.genre} » se dessine dans une scène 3d : scene 3d "${scene.nom}" de ${scene.largeur} par ${scene.hauteur} avec description "…" :`, i.ligne);
      }
    }, (i) => estEssaiPersistance(i) || i.type === 'ParDessusScene');
    if (scene.troisD) {
      const formes: FormeScene[] = [];
      parcourir(scene.corps, (i) => {
        if (i.type === 'FormeScene') formes.push(i);
      });
      const compter = (genres: string[]) => formes.filter((f) => genres.includes(f.genre));
      if (compter(['vue', 'poursuite']).length > 1) erreur('une scène 3d a une seule caméra.', compter(['vue', 'poursuite'])[1]!.ligne);
      if (compter(['soleil']).length > 1) erreur('une scène 3d a un seul soleil.', compter(['soleil'])[1]!.ligne);
      if (compter(['ambiante']).length > 1) erreur('une scène 3d a une seule lumière ambiante.', compter(['ambiante'])[1]!.ligne);
      if (compter(['ciel']).length > 1) erreur('une scène 3d a un seul ciel.', compter(['ciel'])[1]!.ligne);
      if (compter(['brouillard']).length > 1) erreur('une scène 3d a un seul brouillard.', compter(['brouillard'])[1]!.ligne);
      if (compter(['acoustique']).length > 1) erreur('une scène 3d a une seule acoustique (une zone pourra avoir la sienne).', compter(['acoustique'])[1]!.ligne);
      if (compter(['lumiere']).length > 8) erreur('une scène 3d a 8 lumières au plus (le soleil et la lumière ambiante en plus).', compter(['lumiere'])[8]!.ligne);
    }
    this.profondeur++;
    const avant = this.sceneEnCours;
    this.sceneEnCours = scene;
    try {
      place.corps();
    } finally {
      this.profondeur--;
      this.sceneEnCours = avant;
    }
  }

  /** Une forme : ses valeurs ont le bon type, ses réglages écrits sont dans leurs bornes. */
  forme(forme: FormeScene): void {
    if (GENRES_3D.has(forme.genre)) {
      forme3d(this.hote, forme, {
        couleur: (e) => this.couleur(e),
        nombre: (e, message) => this.attendre(e, 'nombre', message),
        texte: (e, message) => this.attendre(e, 'texte', message),
        materiaux: this.materiaux,
        dessins: this.dessins3d,
        boite3d: (e, exemple, quoi) => this.boite3d(e, exemple, quoi),
        point3d: (e, exemple, quoi) => this.point3d(e, exemple, quoi),
        ...(this.sceneEnCours ? { scenePhysique: SCENES_PHYSIQUES.has(this.sceneEnCours) } : {}),
      });
      if (this.sceneEnCours?.gravite) this.attendre(this.sceneEnCours.gravite, 'nombre', 'la gravité est un nombre de m/s² (9,81 sur Terre, 0 dans l’espace)');
      return;
    }
    const nombres: [string, Expression | undefined][] = [
      ['x', forme.x],
      ['y', forme.y],
      ['la largeur', forme.largeur],
      ['la hauteur', forme.hauteur],
      ['le rayon', forme.rayon],
      ['x d’arrivée', forme.x2],
      ['y d’arrivée', forme.y2],
      ['l’opacité', forme.opacite],
    ];
    for (const [quoi, valeur] of nombres) if (valeur) this.attendre(valeur, 'nombre', `${quoi} d’une forme est un nombre`);
    for (const [quoi, valeur] of [['la largeur', forme.largeur], ['la hauteur', forme.hauteur], ['le rayon', forme.rayon]] as const) {
      if (valeur?.type === 'Nombre' && valeur.valeur < 0) this.hote.erreur(`${quoi} d’une forme ne peut pas être négative : ${valeur.valeur}.`, forme.ligne);
    }
    if (forme.opacite?.type === 'Nombre' && (forme.opacite.valeur < 0 || forme.opacite.valeur > 1)) {
      this.hote.erreur(`l’opacité va de 0 (invisible) à 1 (pleine) : ${forme.opacite.valeur} n’en est pas une.`, forme.ligne);
    }
    if (forme.contenu) this.attendre(forme.contenu, 'texte', forme.genre === 'image' ? 'le fichier d’une image est un texte' : 'le texte d’une forme est un texte');
    if (forme.couleur) this.couleur(forme.couleur);
    if (forme.rotation) {
      const type = this.hote.typeDe(forme.rotation);
      if (estConnu(type) && (type.genre !== 'nombre' || (type.unite && !memesDimensions(type.unite, DIMENSION_ANGLE)))) {
        this.hote.erreur(`la rotation est un angle (30 degres, 0,5 radian) ou un nombre lu en degrés ; ici, ${decrireType(type)}.`, forme.ligne);
      } else if (type.genre === 'nombre' && type.unite) {
        ROTATIONS_EN_RADIANS.add(forme.rotation);
      }
    }
    if (forme.genre === 'camera') this.camera(forme);
    if (forme.genre === 'tuiles' && forme.fichier !== undefined && !EXTENSIONS_TUILES.test(forme.fichier)) {
      this.hote.erreur(`« ${forme.fichier} » n’est pas une carte de Tiled : enregistrez-la au format JSON (.tmj).`, forme.ligne);
    }
    if (forme.cases) {
      const { debut, fin, vitesse } = forme.cases;
      for (const [quoi, v] of [['la première case', debut], ['la dernière case', fin], ['la vitesse', vitesse]] as const) this.attendre(v, 'nombre', `${quoi} d’une animation est un nombre`);
      for (const v of [debut, fin]) if (v.type === 'Nombre' && (!Number.isInteger(v.valeur) || v.valeur < 1)) this.hote.erreur(`les cases d’une bande se comptent à partir de 1, en entiers : ${v.valeur} n’en est pas une.`, forme.ligne);
      if (debut.type === 'Nombre' && fin.type === 'Nombre' && debut.valeur > fin.valeur) this.hote.erreur(`la première case vient avant la dernière : avec cases ${fin.valeur} a ${debut.valeur}.`, forme.ligne);
      if (vitesse.type === 'Nombre' && (vitesse.valeur <= 0 || vitesse.valeur > 60)) this.hote.erreur(`une animation va de plus de 0 à 60 images par seconde : ${vitesse.valeur} n’en est pas une.`, forme.ligne);
    }
    if (forme.genre === 'particules') {
      if (forme.nombre) {
        this.attendre(forme.nombre, 'nombre', 'le nombre de particules est un nombre');
        if (forme.nombre.type === 'Nombre' && (!Number.isInteger(forme.nombre.valeur) || forme.nombre.valeur < 1 || forme.nombre.valeur > 1000)) {
          this.hote.erreur(`une gerbe a de 1 à 1000 particules, en entier : ${forme.nombre.valeur} n’en est pas un.`, forme.ligne);
        }
      }
      if (forme.duree) this.duree(forme.duree, 'la durée des particules', forme.ligne);
    }
    if (forme.case) {
      this.attendre(forme.case.numero, 'nombre', 'la case d’une planche est un nombre');
      const n = forme.case.numero;
      if (n.type === 'Nombre' && (!Number.isInteger(n.valeur) || n.valeur < 1 || n.valeur > forme.case.total)) {
        this.hote.erreur(`la planche a ${forme.case.total} cases, de 1 à ${forme.case.total} : la case ${n.valeur} n’existe pas.`, forme.ligne);
      }
    }
  }

  /** Les caméras de la scène en cours : une seule par scène. */
  private cameras = new WeakSet<Scene>();
  private sceneEnCours?: Scene;

  /** « camera qui suit heros dans un monde de 4000 par 600 avec zoom 2 ». */
  private camera(forme: FormeScene): void {
    if (this.sceneEnCours) {
      if (this.cameras.has(this.sceneEnCours)) this.hote.erreur('une scène a une seule caméra.', forme.ligne);
      this.cameras.add(this.sceneEnCours);
    }
    this.boite(forme.suivi!, 'camera qui suit heros', 'la caméra suit');
    for (const [quoi, v] of [['la largeur du monde', forme.mondeLargeur], ['la hauteur du monde', forme.mondeHauteur], ['le zoom', forme.zoom]] as const) {
      if (!v) continue;
      this.attendre(v, 'nombre', `${quoi} est un nombre`);
      if (v.type === 'Nombre' && v.valeur <= 0) this.hote.erreur(`${quoi} est plus grand que 0 : ${v.valeur} n’en est pas un.`, forme.ligne);
    }
  }

  /** Une durée en secondes, plus grande que 0. */
  private duree(e: Expression, quoi: string, ligne: number): void {
    this.attendre(e, 'nombre', `${quoi} est un nombre de secondes`);
    if (e.type === 'Nombre' && e.valeur <= 0) this.hote.erreur(`${quoi} est plus grande que 0 : ${e.valeur} seconde n’en est pas une.`, ligne);
  }

  /**
   * « deplacer heros sans traverser la couche "murs" de "niveau1.tmj" », « rebondir balle sur raquette » :
   * rend les lignes qui le font (une variable qui reçoit la nouvelle place, puis « changer heros.x par … »
   * pour chaque champ), à analyser et à traduire comme les autres ; undefined si la phrase est refusée.
   */
  mouvement(m: MouvementJeu, place: PlaceJeu): Instruction[] | undefined {
    const { erreur } = this.hote;
    const phrase = m.operation === 'deplacer' ? 'deplacer heros sans traverser la couche "murs" de "niveau1.tmj"' : 'rebondir balle sur raquette';
    if (place.dansFonction || place.contexte === 'vue') {
      erreur(`« ${m.operation} » s’écrit dans un événement ou dans « a chaque image » : ${phrase}.`, m.ligne);
      return undefined;
    }
    const chemin = cheminDe(m.objet);
    if (!chemin) {
      erreur(`« ${m.operation} » change une fiche gardée dans une variable (heros, ou partie.heros) : ${phrase}. Pour un élément d’une liste, changez la liste.`, m.ligne);
      return undefined;
    }
    const type = this.hote.typeDe(m.objet);
    const boite = boiteDe(type);
    const champ = (nom: string, genre: 'nombre' | 'booleen') => type.genre === 'fiche' && type.champs.some((c) => c.nom === nom && (!estConnu(c.type) || c.type.genre === genre));
    if (!estConnu(type) || type.genre !== 'fiche' || typeof boite === 'object' || boite === 'inconnue' || !champ('vx', 'nombre') || !champ('vy', 'nombre')) {
      erreur(`« ${m.operation} » fait bouger une fiche qui a x, y, vx et vy (sa vitesse), et largeur et hauteur ou rayon ; ici, ${typeof boite === 'object' ? boite.manque : estConnu(type) ? `${decrireType(type)}` : 'une valeur dont le genre n’est pas connu'}.`, m.ligne);
      return undefined;
    }
    if (m.operation === 'deplacer' && m.fichier !== undefined && !EXTENSIONS_TUILES.test(m.fichier)) {
      erreur(`« ${m.fichier} » n’est pas une carte de Tiled : enregistrez-la au format JSON (.tmj).`, m.ligne);
      return undefined;
    }
    if (m.operation === 'rebondir') this.boite(m.obstacle!, phrase);
    const temporaire = `mouvement_humalis_${m.ligne}`;
    const ligne = m.ligne;
    const valeur: ValeurJeu = m.operation === 'deplacer'
      ? { type: 'ValeurJeu', operation: 'deplacer', gauche: m.objet, fichier: m.fichier!, couche: m.couche!, ligne }
      : { type: 'ValeurJeu', operation: 'rebondir', gauche: m.objet, droite: m.obstacle!, ligne };
    const champs = ['x', 'y', 'vx', 'vy', ...(m.operation === 'deplacer' && champ('au_sol', 'booleen') ? ['au_sol'] : [])];
    return [
      { type: 'Variable', nom: temporaire, valeur, ligne },
      ...champs.map((c): Instruction => ({ type: 'Affectation', nom: chemin.nom, champs: [...chemin.champs, c], valeur: { type: 'AccesChamp', objet: { type: 'Reference', nom: temporaire, ligne }, champ: c, ligne }, ligne })),
    ];
  }

  /** « jouer le son "…" », « jouer la musique "…" en boucle », « arreter la musique », « faire vibrer la manette ». */
  son(son: SonJeu, place: PlaceJeu): void {
    const phrase = son.operation === 'arreterMusique' ? 'arreter la musique' : son.operation === 'vibrer' ? 'faire vibrer la manette' : `jouer ${son.operation === 'son' ? 'le son' : 'la musique'}`;
    if (son.duree) this.duree(son.duree, 'la durée de la vibration', son.ligne);
    if (son.depuis) {
      if (!this.aUneScene3d) this.hote.erreur('« jouer le son … depuis … » place le son dans une scène 3d, et la page n’en a pas : scene 3d "garage" de 800 par 600 avec description "…" :', son.ligne);
      else this.boite3d(son.depuis, 'jouer le son "moteur.wav" depuis voiture', 'le son vient d’');
    }
    if (place.dansFonction) {
      this.hote.erreur(`une fonction calcule une valeur : « ${phrase} » s’écrit dans un événement ou dans « a chaque image ».`, son.ligne);
      return;
    }
    if (place.contexte === 'vue') {
      this.hote.erreur(`« ${phrase} » s’écrit dans un événement ou dans « a chaque image » : ${son.operation === 'vibrer' ? 'une vibration' : 'un son'} ne démarre jamais tout seul.`, son.ligne);
      return;
    }
    if (son.fichier !== undefined && !/\.(wav|mp3|m4a|aac|ogg)$/i.test(son.fichier)) {
      this.hote.erreur(`« ${son.fichier} » n’est pas un son : les formats acceptés sont .wav, .mp3, .m4a, .aac et .ogg (le .ogg ne se lit pas sur iPhone).`, son.ligne);
    } else if (son.fichier && /\.ogg$/i.test(son.fichier)) {
      this.hote.avertissement(`« ${son.fichier} » : l’iPhone, l’iPad et le Mac ne lisent pas le .ogg. Préférez .wav (court) ou .m4a.`, son.ligne);
    }
    if (son.volume) {
      this.attendre(son.volume, 'nombre', 'le volume est un nombre, de 0 à 1');
      if (son.volume.type === 'Nombre' && (son.volume.valeur < 0 || son.volume.valeur > 1)) this.hote.erreur(`le volume va de 0 (muet) à 1 (plein) : ${son.volume.valeur} n’en est pas un.`, son.ligne);
    }
  }

  /**
   * « a chaque image : » et « quand l'utilisateur touche "terrain" : ». Rend l'identifiant de la scène visée
   * (pour `cibles`), et la variable que l'événement offre (« ecart », « point »).
   */
  evenement(evenement: Evenement, place: { auPremierNiveau: boolean; dansUneBoucle: boolean }): { cibles: string[]; implicite?: { nom: string; type: TypeValeur } } {
    const { erreur } = this.hote;
    if (evenement.genre === 'image') {
      if (!place.auPremierNiveau) erreur('« a chaque image » s’écrit au premier niveau de la page, hors de tout bloc et de toute boucle.', evenement.ligne);
      if (this.scenes.size === 0) erreur('« a chaque image » fait avancer une partie : la page a besoin d’une scène où la dessiner (scene "terrain" de 800 par 600 avec description "…" :).', evenement.ligne);
      if (this.image !== undefined) erreur(`la page a déjà son « a chaque image » (ligne ${this.image}) : réunissez les deux.`, evenement.ligne);
      this.image ??= evenement.ligne;
      if (evenement.corps.length === 0) erreur('« a chaque image » ne fait rien : écrivez en dessous, décalé, ce qui change à chaque image.', evenement.ligne);
      parcourir(evenement.corps, (i) => {
        if (ATTENTES.has(i.type) || (i.type === 'Requete')) {
          erreur('« a chaque image » ne peut pas attendre (une requête, une durée, une question) : la partie avance 60 fois par seconde. Lancez une tâche (lancer tache …), ou écrivez cette ligne dans un autre événement.', i.ligne);
        }
      });
      return { cibles: [], implicite: { nom: 'ecart', type: NOMBRE } };
    }
    const nom = evenement.cible ?? '';
    const scene = this.scenes.get(nom);
    if (place.dansUneBoucle) erreur('« quand l’utilisateur touche "…" » vise une scène : écrivez-le dans la page, hors de la boucle.', evenement.ligne);
    if (!scene) {
      erreur(this.scenes.size ? `aucune scène ne s’appelle « ${nom} » dans cette page. Scènes : ${[...this.scenes.keys()].join(', ')}.` : `« quand l’utilisateur touche "${nom}" » vise une scène, et la page n’en a pas : scene "${nom}" de 800 par 600 avec description "…" :`, evenement.ligne);
      return { cibles: [], implicite: { nom: 'point', type: TYPE_POINT } };
    }
    return { cibles: [scene.id], implicite: { nom: 'point', type: TYPE_POINT } };
  }

  /** Le type d'une valeur des jeux, après ses vérifications. */
  valeur(valeur: ValeurJeu, place: PlaceJeu): TypeValeur {
    const { erreur } = this.hote;
    const horsDeLaVue = (phrase: string) => {
      if (place.contexte === 'vue' && !this.dansUneScene && !place.dansFonction) {
        erreur(`« ${phrase} » se lit dans un événement, dans « a chaque image » ou dans une scène : l’affichage de la page ne la suit pas d’image en image.`, valeur.ligne);
      }
    };
    switch (valeur.operation) {
      case 'touche':
        if (toucheTenue(valeur.touche ?? '') === undefined) {
          erreur(`« ${valeur.touche} » n’est pas une touche qu’on tient : une lettre, un chiffre, espace, entree, echap, tab, haut, bas, gauche, droite, maj, controle ou alt.`, valeur.ligne);
        }
        horsDeLaVue(`la touche "${valeur.touche}" est enfoncee`);
        return BOOLEEN;
      case 'bouton':
        horsDeLaVue(`le bouton "${valeur.bouton}" de la manette est enfonce`);
        return BOOLEEN;
      case 'axe':
        horsDeLaVue(`axe ${valeur.axe} de la manette`);
        return NOMBRE;
      case 'sceneTouchee':
        if (place.dansFonction) erreur(`« l’utilisateur touche "${valeur.scene}" » vise une scène de la page : écrivez-le dans la page, pas dans une fonction.`, valeur.ligne);
        else if (!this.scenes.has(valeur.scene ?? '')) erreur(this.scenes.size ? `aucune scène ne s’appelle « ${valeur.scene} » dans cette page. Scènes : ${[...this.scenes.keys()].join(', ')}.` : `« l’utilisateur touche "${valeur.scene}" » vise une scène, et la page n’en a pas.`, valeur.ligne);
        horsDeLaVue(`l’utilisateur touche "${valeur.scene}"`);
        return BOOLEEN;
      case 'point':
        return TYPE_POINT;
      case 'doigts':
        if (place.dansFonction) erreur(`« pour chaque doigt sur "${valeur.scene}" » vise une scène de la page : écrivez-le dans la page, pas dans une fonction.`, valeur.ligne);
        else if (!this.scenes.has(valeur.scene ?? '')) erreur(this.scenes.size ? `aucune scène ne s’appelle « ${valeur.scene} » dans cette page. Scènes : ${[...this.scenes.keys()].join(', ')}.` : `« pour chaque doigt sur "${valeur.scene}" » vise une scène, et la page n’en a pas.`, valeur.ligne);
        horsDeLaVue(`pour chaque doigt sur "${valeur.scene}"`);
        return listeDe(TYPE_POINT);
      case 'souris':
        horsDeLaVue(`axe ${valeur.axe} de la souris`);
        return NOMBRE;
      case 'objetTouche':
        if (place.dansFonction) erreur('« l’utilisateur touche … » vise une fiche d’une scène 3d de la page : écrivez-le dans la page, pas dans une fonction.', valeur.ligne);
        else if (!this.aUneScene3d) erreur('« si l’utilisateur touche voiture » vise une fiche d’une scène 3d, et la page n’en a pas. Pour une scène 2d : si l’utilisateur touche "terrain".', valeur.ligne);
        else this.boite3d(valeur.gauche!, 'si l’utilisateur touche voiture', 'le doigt touche');
        horsDeLaVue('l’utilisateur touche …');
        return BOOLEEN;
      case 'deplacer':
        return TYPE_DEPLACEMENT;
      // Le niveau 4 : la vitesse d'un corps, un rayon, et le corps relu dans sa fiche (écrit par l'analyse).
      case 'vitesse':
        if (!this.aDeLaPhysique) erreur('« vitesse de … » lit la vitesse d’un corps d’une scène 3d, et la page n’en a pas : cube a caisse.x, caisse.y, caisse.z de 1 par 1 par 1 avec masse 10.', valeur.ligne);
        this.point3d(valeur.gauche!, 'vitesse de caisse', 'lit la vitesse d’');
        horsDeLaVue('vitesse de …');
        return NOMBRE;
      case 'rayon':
        if (!this.aDeLaPhysique) erreur('« ce que touche le rayon … » cherche dans une scène 3d, et la page n’en a pas.', valeur.ligne);
        this.point3d(valeur.gauche!, 'ce que touche le rayon depuis voiture vers 0, -1, 0 sur 2 metres', 'part d’');
        for (const v of valeur.vecteur ?? []) this.attendre(v, 'nombre', 'la direction du rayon est faite de nombres (x, y, z)');
        if (valeur.vecteur?.every((v) => v.type === 'Nombre' && v.valeur === 0)) erreur('le rayon a une direction : 0, 0, 0 n’en est pas une. Par exemple : vers 0, -1, 0 (vers le bas).', valeur.ligne);
        if (valeur.distance) {
          this.attendre(valeur.distance, 'nombre', 'la longueur du rayon est un nombre de mètres');
          if (valeur.distance.type === 'Nombre' && valeur.distance.valeur <= 0) erreur(`la longueur du rayon est plus grande que 0 : ${valeur.distance.valeur} n’en est pas une.`, valeur.ligne);
        }
        horsDeLaVue('ce que touche le rayon …');
        return TYPE_RAYON;
      case 'corps': {
        const type = this.hote.typeDe(valeur.gauche!);
        valeur.champs = champsDuCorps(valeur.liste ? (type.genre === 'liste' ? type.de : type) : type);
        return type;
      }
      case 'hauteurTerrain': {
        if (!valeur.fichier || !this.terrains.has(valeur.fichier)) {
          const detail = this.terrains.size
            ? `la page n’a pas de terrain « ${valeur.fichier} ». Terrains : ${[...this.terrains].join(', ')}.`
            : `« hauteur du terrain "${valeur.fichier}" » lit l’altitude d’un terrain de la scène 3d, et la page n’en a pas : terrain "${valeur.fichier}" a 0, 0, 0 de 500 par 500 metres et hauteur 80 metres avec materiau "herbe"`;
          erreur(`${detail}`, valeur.ligne);
        }
        if (valeur.gauche) this.attendre(valeur.gauche, 'nombre', 'la coordonnée x de « hauteur du terrain » est un nombre');
        if (valeur.droite) this.attendre(valeur.droite, 'nombre', 'la coordonnée z de « hauteur du terrain » est un nombre');
        return NOMBRE;
      }
      case 'chemin': {
        if (place.dansFonction) {
          erreur('« chemin depuis … vers … » cherche sur la carte navigable de la page : écrivez-le dans la page, pas dans une fonction.', valeur.ligne);
        } else if (this.navigation === undefined) erreur(`${SANS_NAVIGATION}`, valeur.ligne);
        else valeur.fichier = this.carteNavigation;
        if (valeur.gauche) this.point3d(valeur.gauche, 'chemin depuis sentinelle vers voyageur', 'part d’');
        if (valeur.droite) this.point3d(valeur.droite, 'chemin depuis sentinelle vers voyageur', 'va vers');
        horsDeLaVue('chemin depuis … vers …');
        return TYPE_CHEMIN;
      }
      case 'repere': {
        if (place.dansFonction) {
          erreur(`« repere "${valeur.repere ?? ''}" dans "${valeur.fichier ?? ''}" » lit un fichier du jeu à la compilation : écrivez-le dans la page, pas dans une fonction.`, valeur.ligne);
        } else if (!valeur.fichier || !/\.hscene$/i.test(valeur.fichier)) {
          erreur(`« ${valeur.fichier ?? ''} » n’est pas un décor : un repère se lit dans un fichier .hscene. ${EXEMPLE_REPERE}`, valeur.ligne);
        }
        return TYPE_REPERE;
      }
      case 'zoneChargee': {
        if (place.dansFonction) {
          erreur(`« la zone "${valeur.zone}" est chargee » regarde une zone de la page : écrivez-le dans la page, pas dans une fonction.`, valeur.ligne);
        } else if (!valeur.zone || !this.zones.has(valeur.zone)) {
          const detail = this.zones.size
            ? `aucune zone ne s’appelle « ${valeur.zone} » dans cette page. Zones : ${[...this.zones.keys()].join(', ')}.`
            : `« la zone "${valeur.zone}" est chargee » regarde une zone d’une scène 3d, et la page n’en a pas : zone "${valeur.zone}" autour de 0, 0, 0 de rayon 180 metres :`;
          erreur(`${detail}`, valeur.ligne);
        }
        return BOOLEEN;
      }
      case 'mesures': {
        if (place.dansFonction) {
          erreur('« mesures de la scene » lit les mesures d’une scène de la page : écrivez-le dans la page, pas dans une fonction.', valeur.ligne);
        } else if (this.scenes.size === 0) {
          erreur('« mesures de la scene » lit les mesures d’une scène, et la page n’en a pas : scene "terrain" de 800 par 600 avec description "…" :', valeur.ligne);
        } else if (valeur.scene !== undefined) {
          const cible = this.scenes.get(valeur.scene);
          if (!cible) {
            erreur(`aucune scène ne s’appelle « ${valeur.scene} » dans cette page. Scènes : ${[...this.scenes.keys()].join(', ')}.`, valeur.ligne);
          } else {
            SCENES_MESUREES.add(cible.noeud);
          }
        } else if (this.scenes.size > 1) {
          const noms = [...this.scenes.keys()];
          erreur(`la page a plusieurs scènes (${noms.join(', ')}) : précisez laquelle avec mesures de la scene "${noms[0]}".`, valeur.ligne);
        } else {
          const [nom, cible] = [...this.scenes.entries()][0]!;
          valeur.scene = nom;
          SCENES_MESUREES.add(cible.noeud);
        }
        horsDeLaVue(valeur.scene ? `mesures de la scene "${valeur.scene}"` : 'mesures de la scene');
        return TYPE_MESURES;
      }
      case 'rebondir':
        return TYPE_REBOND;
      case 'collision': {
        // Le niveau 4 : avec la physique, deux corps se touchent par contact, même si leur fiche n'a pas de taille.
        const corps = (e: Expression) => {
          const t = this.hote.typeDe(e);
          return t.genre === 'fiche' && ['x', 'y', 'z'].every((n) => t.champs.some((c) => c.nom === n)) && !['largeur', 'rayon'].some((n) => t.champs.some((c) => c.nom === n));
        };
        if (this.aDeLaPhysique && (corps(valeur.gauche!) || corps(valeur.droite!))) {
          this.point3d(valeur.gauche!, 'caisse touche voiture', 'compare');
          this.point3d(valeur.droite!, 'caisse touche voiture', 'compare');
          return BOOLEEN;
        }
        const a = this.boite(valeur.gauche!, 'balle touche raquette');
        const b = this.boite(valeur.droite!, 'balle touche raquette');
        if (a !== undefined && b !== undefined && a !== 'inconnue' && b !== 'inconnue' && en3d(a) !== en3d(b)) {
          erreur('« touche » compare deux fiches de même sorte : deux formes 2d (x, y), ou deux formes 3d (x, y, z).', valeur.ligne);
        }
        return BOOLEEN;
      }
      case 'collisions': {
        const liste = this.hote.typeDe(valeur.gauche!);
        this.boite(valeur.droite!, 'briques qui touchent balle');
        if (estConnu(liste) && liste.genre !== 'liste') {
          erreur(`« qui touchent » choisit dans une liste : ici, ${decrireType(liste)}. Pour deux valeurs seules, écrivez : si balle touche raquette :`, valeur.ligne);
          return INCONNU;
        }
        if (liste.genre === 'liste') {
          const boite = boiteDe(liste.de);
          if (typeof boite === 'object') erreur(`« qui touchent » regarde des formes : chaque élément a x et y, et largeur et hauteur (un rectangle) ou rayon (un cercle). Ici, ${boite.manque}.`, valeur.ligne);
          return liste;
        }
        return listeDe(INCONNU);
      }
    }
  }

  /** Une valeur qu'on peut heurter (ou suivre) : un rectangle ou un cercle (une boîte ou une sphère en 3d). Rend sa sorte. */
  private boite(expression: Expression, exemple: string, quoi = 'compare deux formes'): Boite | undefined {
    const type = this.hote.typeDe(expression);
    if (type.genre === 'liste') {
      if (quoi === 'compare deux formes') this.hote.erreur(`« touche » compare deux formes ; pour une liste, écrivez : briques qui touchent balle.`, expression.ligne);
      else this.hote.erreur(`« ${exemple} » : ${quoi} une seule fiche, pas une liste.`, expression.ligne);
      return undefined;
    }
    const boite = boiteDe(type);
    if (typeof boite === 'object') {
      this.hote.erreur(`« ${exemple} » ${quoi} : ${quoi === 'compare deux formes' ? 'chacune a' : 'elle a'} x et y, et largeur et hauteur (un rectangle) ou rayon (un cercle). Ici, ${boite.manque}.`, expression.ligne);
      return undefined;
    }
    return boite;
  }

  /** Une fiche 3d : x, y, z, et largeur, hauteur et profondeur, ou rayon. */
  private boite3d(expression: Expression, exemple: string, quoi: string): void {
    const type = this.hote.typeDe(expression);
    const boite = type.genre === 'liste' ? { manque: 'une liste' } : boiteDe(type);
    if (boite !== 'inconnue' && !en3d(boite)) {
      this.hote.erreur(`« ${exemple} » : ${quoi} une fiche 3d, qui a x, y et z, et largeur, hauteur et profondeur, ou rayon. Ici, ${typeof boite === 'object' ? boite.manque : 'une forme 2d, sans z'}.`, expression.ligne);
    }
  }

  /** Une fiche qui a x, y et z en nombres (un corps, ce que suit la caméra 3d). */
  private point3d(expression: Expression, exemple: string, quoi: string): void {
    const type = this.hote.typeDe(expression);
    if (!estConnu(type) || type.genre === 'sorte' || type.genre === 'donnee') return;
    const nombre = (nom: string) => type.genre === 'fiche' && type.champs.some((c) => c.nom === nom && (!estConnu(c.type) || c.type.genre === 'nombre'));
    if (type.genre !== 'fiche' || type.formes?.length || !nombre('x') || !nombre('y') || !nombre('z')) {
      this.hote.erreur(`« ${exemple} » ${quoi} une fiche 3d, qui a x, y et z en nombres ; ici, ${decrireType(type)}.`, expression.ligne);
    }
  }

  /** Une couleur : un texte, et "#rgb" ou "#rrggbb" quand il est écrit. */
  couleur(expression: Expression): void {
    this.attendre(expression, 'texte', 'une couleur est un texte, comme "#e63946"');
    if (expression.type === 'Chaine' && expression.parties.every((p) => p.type === 'texte')) {
      const texte = expression.parties.map((p) => (p.type === 'texte' ? p.valeur : '')).join('');
      if (!lireCouleur(texte)) this.hote.erreur(`« ${texte} » n’est pas une couleur : écrivez "#e63946" (ou "#e34"), ou un nom : bleu, rouge, vert, jaune, orange, violet, rose, gris, noir, blanc.`, expression.ligne);
    }
  }

  /** Zone 8 (P4 à P11) : un bloc « sequence "…" … : » dans la page. */
  sequence(seq: Sequence, place: { contexte: 'vue' | 'evenement'; dansFonction: boolean; dansUneBoucle: boolean }): void {
    const auPremierNiveau = place.contexte === 'vue' && !place.dansFonction && !place.dansUneBoucle && this.profondeur === 0;
    this.sequencesPage.push(seq);
    analyserSequencePage(
      this.hote,
      seq,
      {
        nombre: (e, m) => this.attendre(e, 'nombre', m),
        point3d: (e, ex, q) => this.point3d(e, ex, q),
        scene3d: () => [...this.scenes.values()].find((s) => s.troisD)?.noeud,
      },
      { auPremierNiveau, existantes: this.nomsSequences, listesVariables: this.taillesListes },
    );
  }

  /** Zone 8 (P12) : « jouer la sequence "…" » dans un événement. */
  jouerSequence(appel: JouerSequence, place: PlaceJeu): void {
    if (place.contexte !== 'evenement' || place.dansFonction) {
      this.hote.erreur(`« jouer la sequence "${appel.nom}" » ne s’utilise que dans un événement (quand …).`, appel.ligne);
      return;
    }
    this.appelsSequences.push(appel);
  }

  /** Vérifications en fin de page pour les séquences (scène 3d présente, séquences appelées déclarées). */
  finDePage(): void {
    if (this.sequencesPage.length === 0 && this.appelsSequences.length === 0) return;
    const scene3d = [...this.scenes.values()].find((s) => s.troisD)?.noeud;
    verifierFinSequencesPage(this.hote, this.sequencesPage, this.appelsSequences, scene3d);
  }

  private attendre(expression: Expression, genre: 'texte' | 'nombre', message: string): void {
    const type = this.hote.typeDe(expression);
    if (estConnu(type) && type.genre !== genre && !(genre === 'texte' && type.genre === 'nombre')) this.hote.erreur(`${message} ; ici, ${decrireType(type)}.`, expression.ligne);
  }
}


