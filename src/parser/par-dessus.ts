/**
 * L'interface par-dessus une scène (phrases I1, I2 et I3, validées le 2 décembre 2026) :
 *
 *     scene 3d "course" de 960 par 540 avec description "Une voiture sur un circuit" :
 *         camera qui suit voiture a 7 metres derriere
 *         par-dessus la scene :
 *             texte "Tour {tour} sur 3" en haut a gauche
 *             progression vie avec maximum 100 et description "Vie" en haut a droite
 *             bouton "Pause" en bas a droite
 *             vue de dessus de 160 par 160 en bas a gauche qui suit voiture
 *
 * Le bloc contient des éléments de page ordinaires, lus par le parser habituel ; ce module lit la ligne du bloc, la
 * place d'un élément (`lirePlace`) et la vue de dessus. Aucun de ces mots n'est réservé : « par-dessus », « haut »,
 * « bas », « centre », « vue » et « dessus » ne comptent qu'à leur place. « a » et « au » sont des petits mots marqués
 * par le lexer, retrouvés par `liaisonAvant`.
 */
import type { Token } from '../lexer/types.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Expression, Instruction } from './ast.js';
import type { ParDessusScene, PlaceEcran, VueDessus } from './ast-jeux.js';
import { ErreurSyntaxique } from './erreurs.js';
import { estLeMot } from './miseEnPage.js';
import { commenceUneValeur } from './elements.js';
import { normaliser } from '../lexer/motsCles.js';

const EXEMPLE_BLOC = 'par-dessus la scene :';
const EXEMPLE_VUE = 'vue de dessus de 160 par 160 en bas a gauche qui suit voiture';

const estTiret = (t: Token) => t.type === 'PONCTUATION' && t.valeur === '-';
const estDeuxPoints = (t: Token) => t.type === 'PONCTUATION' && t.valeur === ':';
const finDeLigne = (t: Token): boolean => t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT' || t.type === 'INDENT';
const estPar = (t: Token) => (t.type === 'MOT_CLE' && t.valeur === 'par') || estLeMot(t, 'par');

/** « par-dessus la scene » en tête de ligne (« la » est un petit mot, déjà sauté). */
export function estParDessus(flux: FluxTokens): boolean {
  return estPar(flux.actuel()) && estTiret(flux.regarder(1)) && estLeMot(flux.regarder(2), 'dessus');
}

/** « par-dessus la scene : » et son bloc d'éléments ; `bloc` lit les lignes décalées en dessous (comme dans la page). */
export function analyserParDessus(flux: FluxTokens, bloc: (flux: FluxTokens) => Instruction[]): ParDessusScene {
  const debut = flux.avancer();
  flux.avancer();
  flux.avancer();
  if (!estLeMot(flux.actuel(), 'scene')) throw new ErreurSyntaxique(`on écrit : ${EXEMPLE_BLOC}, puis les éléments en dessous, chacun à sa place (texte "Score" en haut a gauche)`, debut.ligne);
  flux.avancer();
  if (!estDeuxPoints(flux.actuel())) throw new ErreurSyntaxique(`deux-points à la fin, puis les éléments en dessous : ${EXEMPLE_BLOC}`, debut.ligne);
  flux.avancer();
  return { type: 'ParDessusScene', corps: bloc(flux), ligne: debut.ligne };
}

/**
 * La place d'un élément, si elle est écrite ici : « en haut a gauche », « en haut », « en haut a droite »,
 * « a gauche », « au centre », « a droite », « en bas a gauche », « en bas », « en bas a droite ». Les mots lus sont
 * consommés ; rien n'est consommé sinon.
 */
export function lirePlace(flux: FluxTokens): PlaceEcran | undefined {
  const t = flux.actuel();
  if (estLeMot(t, 'en') && (estLeMot(flux.regarder(1), 'haut') || estLeMot(flux.regarder(1), 'bas'))) {
    flux.avancer();
    const rang = estLeMot(flux.avancer(), 'haut') ? 'haut' : 'bas';
    if (flux.liaisonAvant()?.valeur === 'a' && (estLeMot(flux.actuel(), 'gauche') || estLeMot(flux.actuel(), 'droite'))) {
      const cote = estLeMot(flux.avancer(), 'gauche') ? 'gauche' : 'droite';
      return `${rang}-${cote}` as PlaceEcran;
    }
    return rang;
  }
  if (flux.liaisonAvant()?.valeur === 'a' && (estLeMot(t, 'gauche') || estLeMot(t, 'droite'))) {
    flux.avancer();
    return estLeMot(t, 'gauche') ? 'gauche' : 'droite';
  }
  if (flux.liaisonAvant()?.valeur === 'au' && estLeMot(t, 'centre')) {
    flux.avancer();
    return 'centre';
  }
  return undefined;
}

/** Vrai si la ligne commence par « vue de dessus ». */
export function estVueDessus(flux: FluxTokens): boolean {
  return estLeMot(flux.actuel(), 'vue') && flux.liaisonA(1)?.valeur === 'de' && estLeMot(flux.regarder(1), 'dessus');
}

/** « vue de dessus de 160 par 160 [place] [qui suit voiture] [avec hauteur 120 metres] ». */
export function analyserVueDessus(flux: FluxTokens, expression: (flux: FluxTokens) => Expression): VueDessus {
  const debut = flux.avancer();
  flux.avancer();
  const taille = (quoi: string): number => {
    const t = flux.actuel();
    if (t.type !== 'NOMBRE') throw new ErreurSyntaxique(`la ${quoi} de la vue de dessus est un nombre, en unités de la scène : ${EXEMPLE_VUE}`, debut.ligne);
    flux.avancer();
    return Number(t.valeur);
  };
  if (!flux.accepterLiaison('de')) throw new ErreurSyntaxique(`la vue de dessus a sa taille : ${EXEMPLE_VUE}`, debut.ligne);
  const largeur = taille('largeur');
  if (!estPar(flux.actuel())) throw new ErreurSyntaxique(`la largeur et la hauteur sont séparées par « par » : ${EXEMPLE_VUE}`, debut.ligne);
  flux.avancer();
  const hauteur = taille('hauteur');
  const vue: VueDessus = { type: 'VueDessus', largeur, hauteur, ligne: debut.ligne };
  const place = lirePlace(flux);
  if (place) vue.place = place;
  if (estLeMot(flux.actuel(), 'qui') && estLeMot(flux.regarder(1), 'suit')) {
    flux.avancer();
    flux.avancer();
    if (!commenceUneValeur(flux.actuel())) throw new ErreurSyntaxique(`il manque la fiche suivie : ${EXEMPLE_VUE}`, debut.ligne);
    vue.suivi = expression(flux);
  }
  if (flux.accepter('MOT_CLE', 'avec')) {
    if (!estLeMot(flux.actuel(), 'hauteur')) {
      const lu = flux.actuel();
      throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » ne se règle pas sur une vue de dessus ; elle se règle avec sa hauteur : vue de dessus de 200 par 200 en haut a droite avec hauteur 120 metres`, debut.ligne);
    }
    flux.avancer();
    if (!commenceUneValeur(flux.actuel()) && !(flux.actuel().type === 'PONCTUATION' && flux.actuel().valeur === '(')) {
      throw new ErreurSyntaxique('il manque la hauteur, en mètres : avec hauteur 120 metres', debut.ligne);
    }
    const lue = expression(flux);
    if (lue.type === 'Mesure') {
      const unite = normaliser(lue.unite);
      if (unite !== 'metre' && unite !== 'metres' && unite !== 'm') throw new ErreurSyntaxique('la hauteur de la vue de dessus se compte en mètres : avec hauteur 120 metres', debut.ligne);
      vue.hauteurVue = { type: 'Nombre', valeur: lue.valeur, ligne: lue.ligne };
    } else {
      vue.hauteurVue = lue;
      const unite = flux.actuel();
      const motUnite = normaliser(unite.original ?? unite.valeur);
      if (motUnite === 'metre' || motUnite === 'metres' || motUnite === 'm') flux.avancer();
      else throw new ErreurSyntaxique('il manque l’unité après la hauteur : avec hauteur 120 metres', debut.ligne);
    }
  }
  // La place peut aussi finir la ligne, après les réglages (comme pour les autres éléments).
  if (!vue.place) {
    const fin = lirePlace(flux);
    if (fin) vue.place = fin;
  }
  if (!finDeLigne(flux.actuel())) {
    const lu = flux.actuel();
    throw new ErreurSyntaxique(`« ${lu.original ?? lu.valeur} » est de trop ; on écrit : ${EXEMPLE_VUE}`, debut.ligne);
  }
  return vue;
}
