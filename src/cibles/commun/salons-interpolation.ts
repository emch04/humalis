/**
 * Le lissage des autres joueurs d'un salon (étape 6D), écrit une fois ici et recopié tel quel dans les bibliothèques
 * du moteur (JavaScript), d'Apple (Swift), d'Android (Kotlin) et de Windows (C#).
 *
 * - Chaque état reçu porte l'heure du serveur (`h`). L'horloge du serveur est estimée par le plus petit écart vu entre
 *   l'arrivée et `h` (le trajet le plus court), qui remonte doucement (0,5 ms par état) si le réseau ralentit pour de bon.
 * - On affiche les autres 100 ms en arrière : il y a presque toujours deux états autour de l'instant montré.
 * - `x`, `y`, `z` sont interpolés au prorata du temps, `rotation` (en degrés) par le plus court chemin ; les autres
 *   champs gardent la valeur de l'état d'avant. Après le dernier état, on le tient (on ne devine pas la suite).
 */

export const RETARD_AFFICHAGE = 100;
/** Combien l'écart estimé remonte à chaque état plus lent que lui (ms). */
export const REMONTEE = 0.5;
export const CHAMPS_LISSES = ['x', 'y', 'z'] as const;

export interface EchantillonSalon {
  /** L'heure du serveur de cet état (ms). */
  h: number;
  d: Record<string, unknown>;
}

export function interpolerSalon(echantillons: readonly EchantillonSalon[], t: number): Record<string, unknown> {
  if (echantillons.length === 0) return {};
  let i = echantillons.length - 1;
  while (i >= 0 && echantillons[i]!.h > t) i--;
  if (i < 0) return { ...echantillons[0]!.d };
  const a = echantillons[i]!;
  const b = echantillons[i + 1];
  if (!b || b.h <= a.h) return { ...a.d };
  const f = (t - a.h) / (b.h - a.h);
  const r: Record<string, unknown> = { ...a.d };
  for (const cle of CHAMPS_LISSES) {
    const va = a.d[cle];
    const vb = b.d[cle];
    if (typeof va === 'number' && typeof vb === 'number') r[cle] = va + (vb - va) * f;
  }
  const ra = a.d.rotation;
  const rb = b.d.rotation;
  if (typeof ra === 'number' && typeof rb === 'number') {
    const ecart = ((((rb - ra) % 360) + 540) % 360) - 180;
    r.rotation = ra + ecart * f;
  }
  return r;
}

/** L'horloge d'affichage : `recevoir` à chaque état (arrivée locale, heure du serveur), `affichage` à chaque image. */
export function horlogeSalon(): { recevoir(local: number, serveur: number): void; affichage(local: number): number } {
  let decalage = Number.POSITIVE_INFINITY;
  let dernier = Number.NEGATIVE_INFINITY;
  return {
    recevoir(local, serveur) {
      const ecart = local - serveur;
      decalage = ecart < decalage ? ecart : Math.min(ecart, decalage + REMONTEE);
    },
    affichage(local) {
      if (!Number.isFinite(decalage)) return local;
      dernier = Math.max(dernier, local - decalage - RETARD_AFFICHAGE);
      return dernier;
    },
  };
}
