/**
 * Contrôle des cibles pour l'optimisation mathématique (Zone 6, étape O1) :
 * - À l'étape O1, « optimiser : » et « resoudre fichier modele » sont traduits dans les cibles programme Node
 *   (--cible programme, humalis lancer) et programme C natif (--cible programme --natif).
 * - Les cibles statique (--cible web --statique), carte (ESP32), godot et ros2 les refusent définitivement ;
 *   les autres cibles (web, bureau, serveur, Apple, Android, Windows) les recevront aux étapes O5 et O6.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { ANCIENS_NOMS } from '../outils/cibles.js';

const CIBLES_OPTIM_O1 = new Set(['programme', 'c']);
const CIBLES_REFUSEES_DEFINITIVEMENT = new Set(['statique', 'carte', 'godot', 'ros2']);

function lignesOptim(racine: unknown): number[] {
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
    if ((objet.type === 'optimiser' || objet.type === 'fichierModele' || objet.type === 'tournees' || objet.type === 'emploiDuTemps' || objet.type === 'affecter') && typeof objet.ligne === 'number') {
      lignes.add(objet.ligne);
      return;
    }
    for (const v of Object.values(objet)) visiter(v);
  };
  visiter(racine);
  return [...lignes].sort((a, b) => a - b);
}

export function verifierOptimPourLaCible(application: Application, cible: string): Diagnostic[] {
  if (CIBLES_OPTIM_O1.has(cible)) return [];
  const montre = (ANCIENS_NOMS as Record<string, string>)[cible] ?? cible;
  return lignesOptim(application).map((ligne) => ({
    gravite: 'erreur' as const,
    ligne,
    message: CIBLES_REFUSEES_DEFINITIVEMENT.has(cible)
      ? `l'optimisation (« optimiser : » et « resoudre fichier modele ») n'est pas disponible sur la cible « ${montre} » : compilez en programme (--cible programme ou --cible programme --natif).`
      : `l'optimisation (« optimiser : » et « resoudre fichier modele ») est disponible pour l'instant dans un programme (--cible programme, --cible programme --natif, humalis lancer) ; la cible « ${montre} » la recevra dans une étape suivante.`,
  }));
}
