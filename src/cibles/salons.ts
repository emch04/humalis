/**
 * Les cibles sans salon : le site statique, React, le programme, le C et la carte. Le programme s'y arrête avec une
 * raison claire plutôt que d'y être imité. Le multijoueur se joue sur le web et le bureau (moteur Humalis), Apple,
 * Android et Windows ; le serveur le sert.
 */
import type { Diagnostic } from '../analyse/erreurs.js';
import type { Application } from '../ri/types.js';

const CIBLES_DES_SALONS = new Set(['web', 'desktop', 'apple', 'android', 'windows', 'serveur']);

export function verifierSalonsPourLaCible(application: Application, cible: string, moteur: string | undefined): Diagnostic[] {
  const salons = application.salons;
  if (!salons) return [];
  const serveur = application.serveurs.find((s) => s.nom === salons.serveur);
  const ligne = serveur?.salons?.[0]?.ligne ?? 1;
  const phrase = `le salon « ${salons.noms[0]} »`;
  if ((cible === 'web' || cible === 'desktop') && moteur === 'react') return [{ gravite: 'erreur', ligne, message: `${phrase} (le multijoueur) n'existe qu'avec le moteur Humalis : retirez --moteur react.` }];
  if (!CIBLES_DES_SALONS.has(cible)) {
    return [{ gravite: 'erreur', ligne, message: `${phrase} (le multijoueur) a besoin d'un jeu en direct relié au serveur : il n'est pas produit pour la cible ${cible}. Compilez pour le web, le bureau, Apple, Android ou Windows (et le serveur avec --cible serveur).` }];
  }
  return [];
}
