/**
 * L'analyse des jeux (plan 2026-12-01-jeux-et-gpu) : la scène et ses formes, « a chaque image »,
 * « quand l'utilisateur touche "…" », les sons, et les valeurs lues pendant une partie.
 *
 * L'analyseur d'une page (analyse.ts) garde une instance de `JeuxDeLaPage` et lui passe chaque phrase
 * des jeux ; les messages et les règles vivent ici, pour que le reste du langage n'y rencontre pas ces lignes.
 */
import type { Evenement, Expression, Instruction, Test } from '../parser/ast.js';
import type { FormeScene, Scene, SonJeu, ValeurJeu } from '../parser/ast-jeux.js';
import { normaliser } from '../lexer/motsCles.js';
import type { Hote } from './interactions.js';
import { lireTouches } from './interactions.js';
import { lireCouleur } from './couleurs.js';
import { type TypeValeur, BOOLEEN, NOMBRE, INCONNU, estConnu, decrireType, listeDe } from './types.js';
import { memesDimensions } from './unites.js';

/** Les rotations écrites en angle (« 30 degres », une variable d'angle) : déjà en radians. Les autres nombres sont des degrés. */
export const ROTATIONS_EN_RADIANS = new WeakSet<Expression>();

/** Le temps d'une image, en secondes : « a chaque image » passe 60 fois par seconde, sur chaque appareil. */
export const ECART_IMAGE = 1 / 60;

/** « point » : là où le doigt (ou la souris) touche la scène, dans ses coordonnées. */
export const TYPE_POINT: TypeValeur = { genre: 'fiche', champs: [{ nom: 'x', type: NOMBRE }, { nom: 'y', type: NOMBRE }] };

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

/** Ce qu'une forme garde d'une valeur qu'on peut heurter : un rectangle (x, y, largeur, hauteur) ou un cercle (x, y, rayon). */
type Boite = 'rectangle' | 'cercle' | 'inconnue' | { manque: string };

function boiteDe(type: TypeValeur): Boite {
  if (!estConnu(type) || type.genre === 'sorte' || type.genre === 'donnee') return 'inconnue';
  if (type.genre !== 'fiche') return { manque: `${decrireType(type)}, pas une fiche` };
  if (type.formes?.length) return 'inconnue';
  const nombre = (nom: string) => {
    const champ = type.champs.find((c) => c.nom === nom);
    return champ !== undefined && (!estConnu(champ.type) || champ.type.genre === 'nombre');
  };
  if (!nombre('x') || !nombre('y')) return { manque: 'une fiche sans x et y en nombres' };
  if (nombre('rayon')) return 'cercle';
  if (nombre('largeur') && nombre('hauteur')) return 'rectangle';
  return { manque: 'une fiche sans largeur et hauteur, ni rayon' };
}

const PHRASES_SCENE = 'rectangle, cercle, ligne, image, texte, avec pour chaque, si et variable';

/** Les instructions qui attendent : interdites à chaque image (la partie ne s'arrête pas pour elles). */
const ATTENTES = new Set(['Attente', 'Requete', 'Confirmer', 'EnMemeTemps', 'FinDeTache']);

function parcourir(instructions: Instruction[], f: (i: Instruction) => void): void {
  for (const i of instructions) {
    f(i);
    const r = i as unknown as Record<string, unknown>;
    for (const champ of ['corps', 'alors', 'sinon', 'siErreur']) if (Array.isArray(r[champ])) parcourir(r[champ] as Instruction[], f);
    if (i.type === 'Selon') for (const c of i.cas) parcourir(c.corps, f);
  }
}

/** Où l'on est quand on lit une valeur des jeux. */
export interface PlaceJeu {
  contexte: 'vue' | 'evenement';
  dansFonction: boolean;
}

export class JeuxDeLaPage {
  /** Les scènes de la page, par nom. */
  readonly scenes = new Map<string, { id: string; ligne: number }>();
  /** La ligne du « a chaque image » de la page. */
  private image?: number;
  /** Plus que 0 pendant l'analyse des formes d'une scène. */
  private profondeur = 0;

  constructor(private readonly hote: Hote, corps: Instruction[]) {
    parcourir(corps, (i) => {
      if (i.type !== 'Scene') return;
      const deja = this.scenes.get(i.nom);
      if (deja) this.hote.erreur(`la page a déjà une scène « ${i.nom} » (ligne ${deja.ligne}) : donnez-lui un autre nom.`, i.ligne);
      else this.scenes.set(i.nom, { id: idScene(i.nom), ligne: i.ligne });
    });
  }

  get dansUneScene(): boolean {
    return this.profondeur > 0;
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
    if (scene.fond) this.couleur(scene.fond);
    if (scene.corps.length === 0) this.hote.avertissement(`la scène « ${scene.nom} » ne dessine rien : écrivez ses formes en dessous, décalées (rectangle a 0, 0 de 10 par 10).`, scene.ligne);
    parcourir(scene.corps, (i) => {
      if (!['FormeScene', 'Boucle', 'Condition', 'Variable', 'Selon'].includes(i.type)) {
        const quoi = i.type === 'Element' ? `un élément « ${i.element} »` : i.type === 'Evenement' ? 'un événement' : i.type === 'Bloc' ? `un bloc « ${i.genre} »` : 'cette ligne';
        erreur(`dans une scène, on dessine : ${PHRASES_SCENE}. ${quoi[0].toUpperCase()}${quoi.slice(1)} se place hors de la scène, dans la page.`, i.ligne);
      }
    });
    this.profondeur++;
    try {
      place.corps();
    } finally {
      this.profondeur--;
    }
  }

  /** Une forme : ses valeurs ont le bon type, ses réglages écrits sont dans leurs bornes. */
  forme(forme: FormeScene): void {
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
      if (estConnu(type) && (type.genre !== 'nombre' || (type.unite && !memesDimensions(type.unite, [0, 0, 0, 0, 1])))) {
        this.hote.erreur(`la rotation est un angle (30 degres, 0,5 radian) ou un nombre lu en degrés ; ici, ${decrireType(type)}.`, forme.ligne);
      } else if (type.genre === 'nombre' && type.unite) {
        ROTATIONS_EN_RADIANS.add(forme.rotation);
      }
    }
    if (forme.case) {
      this.attendre(forme.case.numero, 'nombre', 'la case d’une planche est un nombre');
      const n = forme.case.numero;
      if (n.type === 'Nombre' && (!Number.isInteger(n.valeur) || n.valeur < 1 || n.valeur > forme.case.total)) {
        this.hote.erreur(`la planche a ${forme.case.total} cases, de 1 à ${forme.case.total} : la case ${n.valeur} n’existe pas.`, forme.ligne);
      }
    }
  }

  /** « jouer le son "…" », « jouer la musique "…" en boucle », « arreter la musique ». */
  son(son: SonJeu, place: PlaceJeu): void {
    const phrase = son.operation === 'arreterMusique' ? 'arreter la musique' : `jouer ${son.operation === 'son' ? 'le son' : 'la musique'}`;
    if (place.dansFonction) {
      this.hote.erreur(`une fonction calcule une valeur : « ${phrase} » s’écrit dans un événement ou dans « a chaque image ».`, son.ligne);
      return;
    }
    if (place.contexte === 'vue') {
      this.hote.erreur(`« ${phrase} » s’écrit dans un événement ou dans « a chaque image » : un son ne démarre jamais tout seul.`, son.ligne);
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
      case 'collision': {
        this.boite(valeur.gauche!, 'balle touche raquette');
        this.boite(valeur.droite!, 'balle touche raquette');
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

  /** Une valeur qu'on peut heurter : un rectangle ou un cercle. */
  private boite(expression: Expression, exemple: string): void {
    const type = this.hote.typeDe(expression);
    if (type.genre === 'liste') {
      this.hote.erreur(`« touche » compare deux formes ; pour une liste, écrivez : briques qui touchent balle.`, expression.ligne);
      return;
    }
    const boite = boiteDe(type);
    if (typeof boite === 'object') {
      this.hote.erreur(`« ${exemple} » compare deux formes : chacune a x et y, et largeur et hauteur (un rectangle) ou rayon (un cercle). Ici, ${boite.manque}.`, expression.ligne);
    }
  }

  /** Une couleur : un texte, et "#rgb" ou "#rrggbb" quand il est écrit. */
  private couleur(expression: Expression): void {
    this.attendre(expression, 'texte', 'une couleur est un texte, comme "#e63946"');
    if (expression.type === 'Chaine' && expression.parties.every((p) => p.type === 'texte')) {
      const texte = expression.parties.map((p) => (p.type === 'texte' ? p.valeur : '')).join('');
      if (!lireCouleur(texte)) this.hote.erreur(`« ${texte} » n’est pas une couleur : écrivez "#e63946" (ou "#e34"), ou un nom : bleu, rouge, vert, jaune, orange, violet, rose, gris, noir, blanc.`, expression.ligne);
    }
  }

  private attendre(expression: Expression, genre: 'texte' | 'nombre', message: string): void {
    const type = this.hote.typeDe(expression);
    if (estConnu(type) && type.genre !== genre && !(genre === 'texte' && type.genre === 'nombre')) this.hote.erreur(`${message} ; ici, ${decrireType(type)}.`, expression.ligne);
  }
}


