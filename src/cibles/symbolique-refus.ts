/**
 * Contrôle des cibles pour le calcul symbolique (Zone 7, étapes Y1–Y2) :
 * - Aux étapes Y1–Y2, le calcul symbolique (`symbole`, `formule`, `lire formule`, `en latex de`, dérivées…)
 *   est traduit dans les cibles programme Node (--cible programme, humalis lancer) et programme C natif
 *   (--cible programme --natif).
 * - Les cibles statique (--cible web --statique), carte (ESP32), godot et ros2 le refusent définitivement ;
 *   les autres cibles (web, bureau, serveur, Apple, Android, Windows) le recevront à l'étape Y6.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { ANCIENS_NOMS } from '../outils/cibles.js';

const CIBLES_SYMBOLIQUE_Y1 = new Set(['programme', 'c']);
const CIBLES_REFUSEES_DEFINITIVEMENT = new Set(['statique', 'carte', 'godot', 'ros2']);

function lignesSymbolique(racine: unknown): number[] {
  const lignes = new Set<number>();
  const vus = new Set<unknown>();
  const visiter = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) {
      for (const el of noeud) visiter(el);
      return;
    }
    const objet = noeud as Record<string, unknown>;
    if (objet.type === 'symbolique' && typeof objet.ligne === 'number') {
      lignes.add(objet.ligne);
      return;
    }
    for (const v of Object.values(objet)) visiter(v);
  };
  visiter(racine);
  return [...lignes].sort((a, b) => a - b);
}

export function verifierSymboliquePourLaCible(application: Application, cible: string): Diagnostic[] {
  if (CIBLES_SYMBOLIQUE_Y1.has(cible)) return [];
  const montre = (ANCIENS_NOMS as Record<string, string>)[cible] ?? cible;
  return lignesSymbolique(application).map((ligne) => ({
    gravite: 'erreur' as const,
    ligne,
    message: CIBLES_REFUSEES_DEFINITIVEMENT.has(cible)
      ? `le calcul symbolique (« symbole », « formule », « lire formule ») n'est pas disponible sur la cible « ${montre} » : compilez en programme (--cible programme ou --cible programme --natif).`
      : `le calcul symbolique (« symbole », « formule », « lire formule ») est disponible pour l'instant dans un programme (--cible programme, --cible programme --natif, humalis lancer) ; la cible « ${montre} » le recevra dans une étape suivante.`,
  }));
}
