/**
 * Les cibles sans salon : le site statique, le programme, le C et la carte. Le programme s'y arrête avec une
 * raison claire plutôt que d'y être imité. Le multijoueur se joue sur le web et le bureau (moteur Humalis), Apple,
 * Android, Windows et Godot ; le serveur le sert.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';
import { nomMontre } from '../outils/cibles.js';

const CIBLES_DES_SALONS = new Set(['web', 'desktop', 'apple', 'android', 'windows', 'godot', 'serveur']);

export function verifierSalonsPourLaCible(application: Application, cible: string): Diagnostic[] {
  const salons = application.salons;
  if (!salons) return [];
  const serveur = application.serveurs.find((s) => s.nom === salons.serveur);
  const ligne = serveur?.salons?.[0]?.ligne ?? 1;
  const phrase = `le salon « ${salons.noms[0]} »`;
  if (!CIBLES_DES_SALONS.has(cible)) {
    return [{ gravite: 'erreur', ligne, message: `${phrase} (le multijoueur) a besoin d'un jeu en direct relié au serveur : il n'est pas produit pour la cible ${nomMontre(cible)}. Compilez avec --cible web, linux, apple, android, windows ou godot (et le serveur avec --cible serveur).` }];
  }
  return [];
}
