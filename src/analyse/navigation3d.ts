/**
 * L'analyse sémantique des chemins et de la navigation 3D (niveau 5F des jeux, phrase 50).
 *
 * La carte navigable se construit à la compilation : la hauteur et le rayon du marcheur, la pente maximale et la
 * hauteur de marche s'écrivent donc en nombres, dans leurs bornes.
 */
import type { Expression } from '../parser/ast.js';
import type { FormeScene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import { type TypeValeur, NOMBRE, listeDe } from './types.js';

/** Ce que rend « chemin depuis a vers b » : une liste de fiches { x, y, z }. */
export const TYPE_ETAPE: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'x', type: NOMBRE },
    { nom: 'y', type: NOMBRE },
    { nom: 'z', type: NOMBRE },
  ],
};
export const TYPE_CHEMIN: TypeValeur = listeDe(TYPE_ETAPE);

/** Les réglages par défaut (phrase 50) : pente maximale 45°, hauteur de marche 0,4 m. */
export const PENTE_MAXIMALE_DEFAUT = 45;
export const HAUTEUR_MARCHE_DEFAUT = 0.4;

const EXEMPLE = 'navigation pour marcheur de hauteur 1,8 metres et rayon 0,4 metre';

/** Un nombre écrit (la carte se construit à la compilation) : sa valeur, ou undefined après l'erreur. */
function nombreEcrit(hote: Hote, e: Expression | undefined, quoi: string, ligne: number): number | undefined {
  if (!e) return undefined;
  if (e.type === 'Nombre') return e.valeur;
  hote.erreur(`${quoi} s’écrit en nombre : la carte navigable est construite à la compilation. Par exemple : ${EXEMPLE}`, ligne);
  return undefined;
}

/** Vérifie une ligne « navigation pour marcheur … ». */
export function formeNavigation(hote: Hote, forme: FormeScene): void {
  if (forme.genre !== 'navigation') return;
  const hauteur = nombreEcrit(hote, forme.hauteur, 'la hauteur du marcheur', forme.ligne);
  const rayon = nombreEcrit(hote, forme.rayon, 'le rayon du marcheur', forme.ligne);
  const pente = nombreEcrit(hote, forme.penteMaximale, 'la pente maximale', forme.ligne);
  const marche = nombreEcrit(hote, forme.hauteurMarche, 'la hauteur de marche', forme.ligne);
  if (hauteur !== undefined && (hauteur < 0.1 || hauteur > 50)) {
    hote.erreur(`la hauteur du marcheur va de 0,1 à 50 mètres : ${hauteur} n’en est pas une.`, forme.ligne);
  }
  if (rayon !== undefined && (rayon < 0.05 || rayon > 20)) {
    hote.erreur(`le rayon du marcheur va de 0,05 à 20 mètres : ${rayon} n’en est pas un.`, forme.ligne);
  }
  if (pente !== undefined && (pente <= 0 || pente >= 90)) {
    hote.erreur(`la pente maximale va de plus de 0 à moins de 90 degrés : ${pente} n’en est pas une.`, forme.ligne);
  }
  if (marche !== undefined && marche < 0) {
    hote.erreur(`la hauteur de marche est positive ou nulle : ${marche} n’en est pas une.`, forme.ligne);
  }
  if (marche !== undefined && hauteur !== undefined && marche >= hauteur) {
    hote.erreur(`la hauteur de marche (${marche} m) est plus petite que la hauteur du marcheur (${hauteur} m).`, forme.ligne);
  }
}

/** Le message quand « chemin » est écrit dans une page sans navigation. */
export const SANS_NAVIGATION = `« chemin depuis … vers … » cherche un passage sur la carte navigable d’une scène 3d, et la page n’en a pas : écrivez dans la scène 3d ${EXEMPLE}`;
