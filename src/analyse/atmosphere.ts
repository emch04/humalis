/**
 * L'analyse sémantique de l'atmosphère 3D (niveau 5A des jeux, phrases 42 à 44) :
 * - 42 : portée des ombres du soleil > 0 ;
 * - 43 : heure du ciel entre 0 et 24, couverture de nuages entre 0 et 1, format d'image panoramique (.hdr, .png, .jpg) ;
 * - 44 : distances du brouillard (début >= 0, fin > 0, début < fin).
 */
import type { FormeScene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import type { OutilsForme3d } from './jeux3d.js';

/** Les images panoramiques acceptées pour « ciel avec image "…" » (converties en .hciel à la compilation). */
export const EXTENSIONS_CIELS = /\.(hdr|png|jpe?g)$/i;

/** Vérifie les réglages d'atmosphère d'une forme 3d (soleil avec ombres, ciel, brouillard). */
export function formeAtmosphere(hote: Hote, forme: FormeScene, o: OutilsForme3d): void {
  if (forme.genre === 'soleil' && forme.porteeOmbres) {
    o.nombre(forme.porteeOmbres, 'la portée des ombres est un nombre');
    if (forme.porteeOmbres.type === 'Nombre' && forme.porteeOmbres.valeur <= 0) {
      hote.erreur(`la portée des ombres est plus grande que 0 : ${forme.porteeOmbres.valeur} n’en est pas une.`, forme.ligne);
    }
  }
  if (forme.genre === 'ciel') {
    if (forme.heure) {
      o.nombre(forme.heure, 'l’heure du ciel est un nombre');
      if (forme.heure.type === 'Nombre' && (forme.heure.valeur < 0 || forme.heure.valeur > 24)) {
        hote.erreur(`l’heure du ciel va de 0 à 24 : ${forme.heure.valeur} n’en est pas une.`, forme.ligne);
      }
    }
    if (forme.nuages) {
      o.nombre(forme.nuages, 'la couverture de nuages est un nombre');
      if (forme.nuages.type === 'Nombre' && (forme.nuages.valeur < 0 || forme.nuages.valeur > 1)) {
        hote.erreur(`la couverture de nuages va de 0 à 1 : ${forme.nuages.valeur} n’en est pas une.`, forme.ligne);
      }
    }
    if (forme.fichier !== undefined && !EXTENSIONS_CIELS.test(forme.fichier)) {
      hote.erreur(`« ${forme.fichier} » n’est pas une image panoramique acceptée : utilisez un fichier .hdr, .png ou .jpg.`, forme.ligne);
    }
  }
  if (forme.genre === 'brouillard') {
    if (forme.debut) o.nombre(forme.debut, 'le début du brouillard est un nombre');
    if (forme.fin) o.nombre(forme.fin, 'la fin du brouillard est un nombre');
    const debutVal = forme.debut?.type === 'Nombre' ? forme.debut.valeur : undefined;
    const finVal = forme.fin?.type === 'Nombre' ? forme.fin.valeur : undefined;
    if (debutVal !== undefined && debutVal < 0) {
      hote.erreur(`le début du brouillard est positif ou nul : ${debutVal} n’en est pas un.`, forme.ligne);
    }
    if (finVal !== undefined && finVal <= 0) {
      hote.erreur(`la fin du brouillard est plus grande que 0 : ${finVal} n’en est pas une.`, forme.ligne);
    }
    if (debutVal !== undefined && finVal !== undefined && debutVal >= 0 && finVal > 0 && debutVal >= finVal) {
      hote.erreur(`le début du brouillard doit être avant sa fin : ${debutVal} n’est pas inférieur à ${finVal}.`, forme.ligne);
    }
  }
}
