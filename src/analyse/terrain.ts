/**
 * L'analyse sémantique du terrain 3D (phrase 45) et des matériaux riches (phrase 47).
 */
import type { FormeScene, Materiau } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import type { OutilsForme3d } from './jeux3d.js';

/** Formats de textures acceptés sur un matériau 3D (phrase 19 + phrase 47). */
export const EXTENSIONS_TEXTURES_3D = /\.(png|jpe?g|webp|ktx2)$/i;

/** Vérifie une forme « terrain » : image PNG et matériau de pente connu. */
export function formeTerrain(hote: Hote, forme: FormeScene, o: OutilsForme3d): void {
  if (forme.genre !== 'terrain') return;
  if (forme.fichier !== undefined && !/\.png$/i.test(forme.fichier)) {
    hote.erreur(`« ${forme.fichier} » n’est pas une image d’altitudes PNG : un terrain lit un fichier .png en niveaux de gris (8 ou 16 bits).`, forme.ligne);
  }
  if (forme.materiauPente !== undefined && !o.materiaux.has(forme.materiauPente)) {
    hote.erreur(
      o.materiaux.size
        ? `la page n’a pas de matériau de pente « ${forme.materiauPente} ». Matériaux : ${[...o.materiaux.keys()].join(', ')}.`
        : `la page n’a pas de matériau de pente « ${forme.materiauPente} » : materiau "${forme.materiauPente}" avec couleur gris et rugosite 0,9`,
      forme.ligne,
    );
  }
}

/** Vérifie les options riches d'un matériau (phrase 47 : relief, carte de rugosité, répétition). */
export function materiauRiche(hote: Hote, m: Materiau): void {
  if (m.relief !== undefined && !EXTENSIONS_TEXTURES_3D.test(m.relief)) {
    hote.erreur(`« ${m.relief} » n’est pas une image de relief : utilisez un .png, un .jpg, un .webp ou un .ktx2.`, m.ligne);
  }
  if (m.carteRugosite !== undefined && !EXTENSIONS_TEXTURES_3D.test(m.carteRugosite)) {
    hote.erreur(`« ${m.carteRugosite} » n’est pas une carte de rugosité : utilisez un .png, un .jpg, un .webp ou un .ktx2.`, m.ligne);
  }
  if (m.repetition) {
    const type = hote.typeDe(m.repetition);
    if (type.genre !== 'nombre' && type.genre !== 'inconnu') {
      hote.erreur('la répétition d’un matériau est un nombre plus grand que 0 : et repetition 12', m.ligne);
    }
    if (m.repetition.type === 'Nombre' && m.repetition.valeur <= 0) {
      hote.erreur(`la répétition d’un matériau est plus grande que 0 : ${m.repetition.valeur} n’en est pas une.`, m.ligne);
    }
  }
}
