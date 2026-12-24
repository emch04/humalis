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
