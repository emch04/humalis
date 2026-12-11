/**
 * L'analyse sémantique des lumières de studio (Zone 8, P2 `projecteur` et P3 `panneau lumineux`).
 */
import type { Expression } from '../parser/ast.js';
import type { FormeScene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import { valeurConstante } from './rendu-r3.js';

export const ANGLE_PROJECTEUR_MIN = 5;
export const ANGLE_PROJECTEUR_MAX = 170;
export const ANGLE_PROJECTEUR_DEFAUT = 45;
export const INTENSITE_PROJECTEUR_DEFAUT = 10;
export const INTENSITE_PANNEAU_DEFAUT = 8;
export const PORTEE_STUDIO_DEFAUT = 15;

export function formeLumiereStudio(
  hote: Hote,
  forme: FormeScene,
  o: { nombre(e: Expression, message: string): void },
): void {
  if (forme.genre !== 'projecteur' && forme.genre !== 'panneau') return;

  if (forme.angle) {
    o.nombre(forme.angle, 'l’angle d’un projecteur est un nombre, en degrés');
    const v = valeurConstante(forme.angle);
    if (v !== undefined && (v < ANGLE_PROJECTEUR_MIN || v > ANGLE_PROJECTEUR_MAX)) {
      hote.erreur(`l’angle d’un projecteur va de ${ANGLE_PROJECTEUR_MIN} à ${ANGLE_PROJECTEUR_MAX} degrés : ${v} n’en est pas un.`, forme.ligne);
    }
  }

  if (forme.cible) {
    const px = valeurConstante(forme.x);
    const py = valeurConstante(forme.y);
    const pz = valeurConstante(forme.z);
    const cx = valeurConstante(forme.cible[0]);
    const cy = valeurConstante(forme.cible[1]);
    const cz = valeurConstante(forme.cible[2]);
    if (
      px !== undefined && py !== undefined && pz !== undefined &&
      cx !== undefined && cy !== undefined && cz !== undefined &&
      Math.hypot(cx - px, cy - py, cz - pz) < 1e-6
    ) {
      const quoi = forme.genre === 'projecteur' ? 'projecteur' : 'panneau lumineux';
      hote.erreur(`un ${quoi} ne peut pas regarder sa propre place : indiquez une cible différente de sa position.`, forme.ligne);
    }
  }
}
