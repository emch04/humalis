/**
 * L'analyse sémantique des animations de squelettes 3D (niveau 5B des jeux, phrase 49) :
 * - fonduAnimation : nombre >= 0 (durée en secondes) ;
 * - melangeAnimation : deux noms d'animation (textes) et un facteur numérique entre 0 et 1 ;
 * - vitesseAnimation : nombre > 0 ;
 * - pas d'option « animation » et « melange » en même temps sur le même modèle.
 */
import type { Expression } from '../parser/ast.js';
import type { FormeScene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import type { OutilsForme3d } from './jeux3d.js';

function constanteNombre(expr: Expression): number | undefined {
  if (expr.type === 'Nombre') return expr.valeur;
  if (expr.type === 'Calcul' && expr.operateur === '-') {
    const g = constanteNombre(expr.gauche);
    const d = constanteNombre(expr.droite);
    if (g !== undefined && d !== undefined) return g - d;
  }
  if (expr.type === 'Calcul' && expr.operateur === '/') {
    const g = constanteNombre(expr.gauche);
    const d = constanteNombre(expr.droite);
    if (g !== undefined && d !== undefined && d !== 0) return g / d;
  }
  return undefined;
}

/** Vérifie les réglages d'animation avancés d'un modèle 3D (phrase 49). */
export function formeSquelette(hote: Hote, forme: FormeScene, o: OutilsForme3d): void {
  if (forme.animationModele && forme.melangeAnimation) {
    hote.erreur('un modèle choisit soit « animation », soit « melange », pas les deux.', forme.ligne);
  }
  if (forme.melangeAnimation) {
    o.texte(forme.melangeAnimation.premiere, 'le nom de la première animation du mélange est un texte');
    o.texte(forme.melangeAnimation.seconde, 'le nom de la seconde animation du mélange est un texte');
    o.nombre(forme.melangeAnimation.facteur, 'le facteur de mélange est un nombre');
    const facteur = constanteNombre(forme.melangeAnimation.facteur);
    if (facteur !== undefined && (facteur < 0 || facteur > 1)) {
      hote.erreur(`le facteur de mélange va de 0 à 1 : ${facteur} n’en est pas un.`, forme.ligne);
    }
  }
  if (forme.fonduAnimation) {
    o.nombre(forme.fonduAnimation, 'la durée du fondu est un nombre');
    const duree = constanteNombre(forme.fonduAnimation);
    if (duree !== undefined && duree < 0) {
      hote.erreur(`la durée du fondu est positive ou nulle : ${duree} n’en est pas une.`, forme.ligne);
    }
  }
  if (forme.vitesseAnimation) {
    o.nombre(forme.vitesseAnimation, 'la vitesse d’une animation est un nombre');
    const vitesse = constanteNombre(forme.vitesseAnimation);
    if (vitesse !== undefined && vitesse <= 0) {
      hote.erreur(`la vitesse d’une animation est plus grande que 0 : ${vitesse} n’en est pas une.`, forme.ligne);
    }
  }
}
