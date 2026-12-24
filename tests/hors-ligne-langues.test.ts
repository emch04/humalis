import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { atelier } from './aide-serveur-coupe.js';

/** Une application en deux langues : ce que dit la file « hors ligne » suit la langue de la personne, sur chaque plateforme. */
const source = `langues :\n    francais\n    anglais\n\n${atelier('https://api.exemple.fr')}`;
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'http://localhost' } as never;
const lire = (r: unknown, nom: string): string => String([...((r as { fichiers?: Map<string, unknown> }).fichiers ?? (r as Map<string, unknown>))].find(([c]) => c.endsWith(`/${nom}`))![1]);
describe('les phrases de la file, dans chaque langue', () => {
  it.each([
    ['le web', () => lire(genererProjetMoteur(pourLaCible(compiler(source).application!, 'web'), options), 'serveur.js')],
    ['Apple', () => lire(genererProjetApple(pourLaCible(compiler(source).application!, 'apple'), options), 'EnvoisSources.swift')],
    ['Android', () => lire(genererProjetAndroid(pourLaCible(compiler(source).application!, 'android'), options), 'EnvoisSources.kt')],
    ['Windows', () => lire(genererProjetWindows(pourLaCible(compiler(source).application!, 'windows'), options), 'EnvoisSources.cs')],
  ])('sur %s', (_, code) => {
    const lu = code();
    for (const anglais of ['No network: this will be sent as soon as the connection is back.', 'Requests kept for too long were erased.', 'A kept request was refused: ', 'This request could not be kept on this device.']) expect(lu).toContain(anglais);
    // Jamais figé au lancement : la personne peut changer de langue en route.
    expect(lu).not.toMatch(/(static let|const val|const string) (attendra|ATTENDRA|Attendra)\b/);
  });
});

describe('avec une route qui rend un son', () => {
  // Le transport produit n'est pas tout à fait le même : la file s'y ajoute aussi.
  const sons = atelier('https://api.exemple.fr').replace("pages gardees sur l'appareil", `source "voix" :\n    adresse "https://voix.exemple.fr"\n    donnee phrase :\n        texte : texte\n    route "dire" :\n        creer phrase et rend un son\n\npages gardees sur l'appareil`)
    .replace('    champ "Nom"\n', `    champ "Nom"\n    variable son = rien\n    bouton "Dire"\n    quand l'utilisateur clique sur "Dire" :\n        envoyer requete vers "dire" de la source "voix" avec texte = "bonjour" dans son\n        jouer le son son\n`);
  it.each([['web', () => genererProjetMoteur(pourLaCible(compiler(sons).application!, 'web'), options)], ['apple', () => genererProjetApple(pourLaCible(compiler(sons).application!, 'apple'), options)], ['android', () => genererProjetAndroid(pourLaCible(compiler(sons).application!, 'android'), options)], ['windows', () => genererProjetWindows(pourLaCible(compiler(sons).application!, 'windows'), options)]])('%s', (_, produire) => {
    expect(compiler(sons).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    expect(produire).not.toThrow();
  });
});
