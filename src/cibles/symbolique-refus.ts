/**
 * Contrôle des cibles pour le calcul symbolique (Zone 7, étape Y6) :
 * - Pris en charge sur programme Node (`--cible programme`, `humalis lancer`), programme C natif
 *   (`--cible programme --natif`), web (`--cible web`, Web Worker WASM), bureau (`--cible desktop`),
 *   serveur (`--cible serveur`, `worker_threads`), Apple (`HumalisSymbolique.xcframework`),
 *   Android (NDK/JNI) et Windows (DLL + P/Invoke).
 * - Refusé définitivement sur `statique` (`--cible web --statique`), `carte` (ESP32), `godot` et `ros2`.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { ANCIENS_NOMS } from '../outils/cibles.js';

const CIBLES_SYMBOLIQUE_SUPPORTEES = new Set([
  'programme',
  'c',
  'web',
  'moteur',
  'desktop',
  'serveur',
  'apple',
  'android',
  'windows',
]);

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
  if (CIBLES_SYMBOLIQUE_SUPPORTEES.has(cible)) return [];
  const montre = (ANCIENS_NOMS as Record<string, string>)[cible] ?? cible;
  return lignesSymbolique(application).map((ligne) => ({
    gravite: 'erreur' as const,
    ligne,
    message: `le calcul symbolique (« symbole », « formule », « lire formule ») n'est pas disponible sur la cible « ${montre} » : compilez en programme, serveur, web, bureau ou application native.`,
  }));
}
