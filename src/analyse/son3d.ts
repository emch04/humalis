/**
 * L'analyse sémantique du son 3D (niveau 5G, phrases 51 et 52) :
 * - « son "riviere.wav" a x, y, z | sur fiche en boucle [avec portee N metres] [et volume V] » ;
 * - « acoustique "grotte" [avec reverberation R] [et murs qui etouffent le son] ».
 * La portée (plus grande que 0) est vérifiée avec les autres nombres d'une forme 3d (jeux3d.ts).
 */
import type { FormeScene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import type { OutilsForme3d } from './jeux3d.js';
import { NOMS_ACOUSTIQUES } from '../cibles/commun/son3d.js';
import { EXEMPLES_SON3D } from '../parser/son3d.js';

/** Les formats qu'un son 3D lit pareil partout : Web Audio et miniaudio (Apple, Android, Windows). */
export const FORMATS_SON3D = /\.(wav|mp3)$/i;

/** Vérifie une source sonore de la scène ou son acoustique. */
export function formeSon3d(hote: Hote, forme: FormeScene, o: OutilsForme3d): void {
  if (forme.genre === 'son') {
    if (forme.fichier !== undefined && !FORMATS_SON3D.test(forme.fichier)) {
      hote.erreur(`« ${forme.fichier} » : une source sonore 3d lit un fichier .wav ou .mp3, que chaque plateforme décode de la même façon. Convertissez-le (par exemple avec Audacity : Fichier › Exporter).`, forme.ligne);
    }
    if (forme.suivi) o.point3d(forme.suivi, EXEMPLES_SON3D.suivi, 'le son suit');
    if (forme.volume) {
      o.nombre(forme.volume, 'le volume est un nombre, de 0 à 1');
      if (forme.volume.type === 'Nombre' && (forme.volume.valeur < 0 || forme.volume.valeur > 1)) hote.erreur(`le volume va de 0 (muet) à 1 (plein) : ${forme.volume.valeur} n’en est pas un.`, forme.ligne);
    }
  }
  if (forme.genre === 'acoustique') {
    if (forme.ambiance !== undefined && !NOMS_ACOUSTIQUES.includes(forme.ambiance)) {
      hote.erreur(`« ${forme.ambiance} » n’est pas une ambiance connue. Ambiances possibles : ${NOMS_ACOUSTIQUES.join(', ')}. Par exemple : ${EXEMPLES_SON3D.acoustique}`, forme.ligne);
    }
    if (forme.reverberation) {
      o.nombre(forme.reverberation, 'la réverbération est un nombre, de 0 à 1');
      if (forme.reverberation.type === 'Nombre' && (forme.reverberation.valeur < 0 || forme.reverberation.valeur > 1)) hote.erreur(`la réverbération va de 0 (aucun écho) à 1 (le plus fort) : ${forme.reverberation.valeur} n’en est pas une.`, forme.ligne);
    }
    if (forme.mursEtouffent && o.scenePhysique === false) {
      hote.erreur('« murs qui etouffent le son » cherche les murs dans la physique de la scène, et celle-ci n’en a pas : ajoutez la gravité à la scène (scene 3d "grotte" de 800 par 600 avec description "…" et gravite 9,81 :) ou des formes solides qui bougent.', forme.ligne);
    }
  }
}
