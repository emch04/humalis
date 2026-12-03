/**
 * L'analyse de l'interface par-dessus une scène (I1, I2, I3, validées le 2 décembre 2026) : où s'écrivent
 * « par-dessus la scene : », la place d'un élément et la vue de dessus, et ce que le bloc accepte.
 *
 * Les éléments du bloc sont ensuite analysés comme tous les éléments de la page (types, événements, accessibilité) :
 * ce module ne vérifie que la forme du bloc.
 */
import type { Element, Expression, Instruction } from '../parser/ast.js';
import { PLACES_ECRITES, type ParDessusScene, type PlaceEcran, type Scene, type VueDessus } from '../parser/ast-jeux.js';

/** Les éléments qu'on pose par-dessus une scène : ceux qui se lisent ou se touchent d'un coup d'œil. */
export const ELEMENTS_PAR_DESSUS = new Set(['texte', 'titre', 'soustitre', 'bouton', 'image', 'icone', 'progression', 'badge', 'compteur', 'etoiles', 'chargement', 'avatar']);

/** La taille d'une vue de dessus : un nombre entier d'unités de la scène, de 16 à 4000. */
export const TAILLE_VUE_DESSUS = { min: 16, max: 4000 } as const;

const EXEMPLE_PLACE = 'texte "Score" en haut a gauche';
const LISTE_PLACES = Object.values(PLACES_ECRITES).join(', ');

/** Ce que l'analyse prête à ce module. */
export interface OutilsParDessus {
  erreur(message: string, ligne: number): void;
  /** Vérifie qu'une valeur est un nombre. */
  nombre(e: Expression, message: string): void;
  /** Vérifie qu'une valeur est une fiche 3d (x, y, z). */
  point3d(e: Expression, exemple: string, quoi: string): void;
}

/** Le nom d'une ligne, pour les messages. */
function quoi(i: Instruction): string {
  switch (i.type) {
    case 'Element':
      return `un élément « ${i.element === 'soustitre' ? 'sous-titre' : i.element} »`;
    case 'FormeScene':
      return `la forme « ${i.genre} »`;
    case 'Bloc':
      return `un bloc « ${i.genre} »`;
    case 'Boucle':
      return '« pour chaque »';
    case 'Variable':
      return 'une variable';
    case 'Scene':
      return 'une scène';
    case 'ParDessusScene':
      return 'un autre « par-dessus la scene »';
    case 'MesuresScene':
      return '« montrer les mesures de la scene »';
    default:
      return 'cette ligne';
  }
}

/**
 * La forme du bloc d'une scène : écrit une seule fois, directement dans la scène ; il ne contient que des éléments
 * placés, des vues de dessus et des « si ». Appelée par l'analyse de la scène, avant celle de ses lignes.
 */
export function verifierBlocsParDessus(o: OutilsParDessus, scene: Scene): void {
  const blocs = scene.corps.filter((i): i is ParDessusScene => i.type === 'ParDessusScene');
  for (const second of blocs.slice(1)) o.erreur(`« par-dessus la scene » s’écrit une seule fois par scène (déjà ligne ${blocs[0]!.ligne}) : mettez tous les éléments dans le même bloc.`, second.ligne);
  // Un bloc écrit dans un « si » ou un « pour chaque » de la scène.
  const chercher = (instructions: Instruction[], profond: boolean): void => {
    for (const i of instructions) {
      if (i.type === 'ParDessusScene') {
        if (profond) o.erreur('« par-dessus la scene : » s’écrit directement dans la scène, une fois, pas dans un « si » ni un « pour chaque » : pour montrer un élément selon une condition, écrivez le « si » dans le bloc.', i.ligne);
        continue;
      }
      const r = i as unknown as Record<string, unknown>;
      for (const champ of ['corps', 'alors', 'sinon']) if (Array.isArray(r[champ])) chercher(r[champ] as Instruction[], true);
    }
  };
  chercher(scene.corps, false);
  for (const bloc of blocs) {
    if (bloc.corps.length === 0) o.erreur(`« par-dessus la scene » est vide : écrivez ses éléments en dessous, décalés, chacun à sa place (${EXEMPLE_PLACE}).`, bloc.ligne);
    verifierLignes(o, bloc.corps, scene);
  }
}

function verifierLignes(o: OutilsParDessus, lignes: Instruction[], scene: Scene): void {
  for (const i of lignes) {
    if (i.type === 'Condition') {
      verifierLignes(o, i.alors, scene);
      verifierLignes(o, i.sinon, scene);
    } else if (i.type === 'Element') {
      if (!ELEMENTS_PAR_DESSUS.has(i.element)) {
        o.erreur(`par-dessus la scene, on pose : texte, titre, sous-titre, bouton, image, icone, progression, badge, compteur, etoiles, chargement, avatar, la vue de dessus, et des « si ». ${capitale(quoi(i))} se place dans la page, hors de la scène.`, i.ligne);
      } else if (!i.place) {
        o.erreur(`un élément par-dessus la scene dit sa place, à la fin de la ligne : ${EXEMPLE_PLACE}. Places : ${LISTE_PLACES}.`, i.ligne);
      }
    } else if (i.type === 'VueDessus') {
      if (!i.place) o.erreur(`une vue de dessus dit sa place : vue de dessus de ${i.largeur} par ${i.hauteur} en bas a gauche. Places : ${LISTE_PLACES}.`, i.ligne);
    } else if (i.type === 'Boucle') {
      o.erreur('« pour chaque » ne s’écrit pas par-dessus la scene : chaque élément y a sa place. Pour une liste, écrivez un texte qui la résume (texte "{nombre de pieces} pièces" en haut).', i.ligne);
    } else {
      o.erreur(`par-dessus la scene, on pose : texte, titre, sous-titre, bouton, image, icone, progression, badge, compteur, etoiles, chargement, avatar, la vue de dessus, et des « si ». ${capitale(quoi(i))} n’y va pas${i.type === 'FormeScene' ? ' : elle se dessine dans la scène, hors du bloc' : ''}.`, i.ligne);
    }
  }
}

const capitale = (texte: string) => texte[0]!.toUpperCase() + texte.slice(1);

/** « par-dessus la scene » hors d'une scène. */
export function parDessusHorsScene(o: OutilsParDessus, bloc: ParDessusScene): void {
  o.erreur('« par-dessus la scene : » s’écrit dans une scène, sous ses formes : scene 3d "course" de 960 par 540 avec description "…" : puis par-dessus la scene :', bloc.ligne);
}

/** La place d'un élément hors du bloc : refusée clairement (seulement par-dessus une scène, pour l'instant). */
export function placeHorsBloc(o: OutilsParDessus, element: Element, place: PlaceEcran): void {
  o.erreur(`« ${PLACES_ECRITES[place]} » place un élément par-dessus une scène, et seulement dans « par-dessus la scene : » pour l’instant. Dans la page, les éléments se suivent ; pour les aligner, écrivez avec position gauche, centree ou droite.`, element.ligne);
}

/** « vue de dessus de L par H [place] [qui suit …] [avec hauteur N metres] » : dans le bloc, dans les bornes. */
export function verifierVueDessus(o: OutilsParDessus, vue: VueDessus, scene: Scene | undefined, dansLeBloc: boolean): void {
  if (!dansLeBloc || !scene) {
    o.erreur('« vue de dessus » se pose par-dessus une scène : écrivez-la dans « par-dessus la scene : », avec sa place (vue de dessus de 160 par 160 en bas a gauche).', vue.ligne);
    return;
  }
  for (const [nom, valeur] of [['largeur', vue.largeur], ['hauteur', vue.hauteur]] as const) {
    if (!Number.isInteger(valeur) || valeur < TAILLE_VUE_DESSUS.min || valeur > TAILLE_VUE_DESSUS.max) {
      o.erreur(`la ${nom} d’une vue de dessus est un nombre entier de ${TAILLE_VUE_DESSUS.min} à ${TAILLE_VUE_DESSUS.max}, en unités de la scène : vue de dessus de 160 par 160 en bas a gauche`, vue.ligne);
    }
  }
  if (vue.largeur > scene.largeur || vue.hauteur > scene.hauteur) {
    o.erreur(`la vue de dessus (${vue.largeur} par ${vue.hauteur}) est plus grande que la scène (${scene.largeur} par ${scene.hauteur}) : elle se pose dans un coin, plus petite.`, vue.ligne);
  }
  if (!scene.troisD) {
    if (vue.suivi) o.erreur('« qui suit » va avec la vue de dessus d’une scène 3d ; dans une scène 2d, elle montre toute la scène, avec un cadre autour de ce que voit la caméra.', vue.ligne);
    if (vue.hauteurVue) o.erreur('« avec hauteur » va avec la vue de dessus d’une scène 3d ; dans une scène 2d, elle montre toute la scène.', vue.ligne);
    return;
  }
  if (vue.suivi) o.point3d(vue.suivi, 'vue de dessus de 160 par 160 en bas a gauche qui suit voiture', 'suit');
  if (vue.hauteurVue) {
    o.nombre(vue.hauteurVue, 'la hauteur de la vue de dessus est un nombre de mètres');
    if (vue.hauteurVue.type === 'Nombre' && !(vue.hauteurVue.valeur > 0)) o.erreur('la hauteur de la vue de dessus est plus que 0 mètre : avec hauteur 120 metres', vue.ligne);
  }
}
