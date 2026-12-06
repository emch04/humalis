/**
 * Les tableaux de données ne sont traduits, pour l'instant, que dans un programme en ligne de commande (`--cible
 * programme` et `humalis lancer`). Ailleurs, la compilation les refuse avec leur ligne, au lieu de produire un projet
 * qui ne marcherait pas.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { ANCIENS_NOMS } from '../outils/cibles.js';

/** Les cibles qui savent lire un tableau de données. */
/** Les cibles qui savent lire un tableau de données : le programme Node, et le programme natif (« c », sans --wasm). */
const CIBLES_DES_TABLEAUX = new Set(['programme', 'c']);

/** La ligne de chaque tableau de la RI (une seule erreur par ligne). */
function lignesDesTableaux(racine: unknown): number[] {
  const lignes = new Set<number>();
  const vus = new Set<unknown>();
  const visiter = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) return noeud.forEach(visiter);
    const objet = noeud as Record<string, unknown>;
    if (objet.type === 'tableau' && objet.noeud && typeof objet.noeud === 'object') {
      lignes.add((objet.noeud as { ligne: number }).ligne);
      return;
    }
    if (objet.type === 'lectureTableau' && objet.tableau && typeof objet.tableau === 'object') {
      lignes.add((objet.tableau as { ligne: number }).ligne);
      return;
    }
    for (const valeur of Object.values(objet)) visiter(valeur);
  };
  visiter(racine);
  return [...lignes].sort((a, b) => a - b);
}

export function verifierTableauxPourLaCible(application: Application, cible: string): Diagnostic[] {
  if (CIBLES_DES_TABLEAUX.has(cible)) return [];
  // Le nom montré (« programme --natif »), et non le nom interne (« c »).
  const montre = (ANCIENS_NOMS as Record<string, string>)[cible] ?? cible;
  return lignesDesTableaux(application).map((ligne) => ({
    gravite: 'erreur' as const,
    ligne,
    message: `les tableaux de données se lisent pour l'instant dans un programme en ligne de commande (programme : …, puis --cible programme, --cible programme --natif ou humalis lancer) ; la cible « ${montre} » les recevra plus tard.`,
  }));
}
