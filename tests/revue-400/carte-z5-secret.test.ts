import { describe, it, expect } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { programme } from '../analyse/aide.js';
import { ccPresent, simuler } from './aide-carte-z5.js';

// Revue 4.0.0, zone E, R400-Z5-3 : une variable « en secret » montrée par Bluetooth en lecture ou en notification.
// Le Bluetooth de la carte ne demande aucun appairage : tout téléphone à portée lit une caractéristique « en lecture »
// et s'abonne à ses notifications. Le compilateur doit refuser de montrer un secret ; l'écrire reste permis (c'est ainsi
// qu'un téléphone règle le réseau Wi-Fi).
//
//   npx vitest run tests/revue-400/carte-z5-secret.test.ts

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);

const STATION = (mode: string, notifier = false) => programme(
  'variable reseau = "Atelier" avec memorisee en secret',
  'variable cle_reseau = "mot-de-passe-du-wifi" avec memorisee en secret',
  '',
  'bluetooth "Station" :',
  '>service "181A" :',
  '>>caracteristique reseau "FF01" en ecriture',
  `>>caracteristique cle_reseau "FF02" ${mode}`,
  '',
  'tache annonce toutes les 1 seconde :',
  notifier ? '>notifier cle_reseau' : '>afficher "tour"',
  '',
  'micrologiciel pour "esp32-s3" :',
  '>se connecter au wifi reseau avec cle_reseau',
);

describe('R400-Z5-3 : une variable « en secret » ne se montre pas par Bluetooth', { timeout: 120_000 }, () => {
  it('« en lecture » ou « en notification » sur un secret : refusé à la compilation, avec la ligne', () => {
    // Avant la correction : aucune erreur, et la carte simulée envoie la clé du Wi-Fi au téléphone :
    // « bluetooth → cle_reseau : 6d 6f 74 2d 64 65 2d 70 61 73 73 65 … ».
    for (const mode of ['en lecture et en ecriture', 'en lecture', 'en ecriture et en notification']) {
      expect(erreurs(STATION(mode, mode.includes('notification'))), mode).toEqual([
        `7 : « cle_reseau » est « en secret » : le Bluetooth ne le montre pas (un téléphone à portée le lirait sans appairage). Écrivez « caracteristique cle_reseau "FF02" en ecriture ».`,
      ]);
    }
  });

  it.skipIf(!ccPresent)('essai négatif : « en ecriture » seule sur un secret reste permise, et rien ne sort', () => {
    expect(erreurs(STATION('en ecriture'))).toEqual([]);
    const r = simuler(STATION('en ecriture'), ['500 ms : bluetooth ecrit cle_reseau = "nouvelle-cle"', 'fin a 1500 ms', ''].join('\n'));
    expect(r.stdout).toContain('bluetooth ← cle_reseau');
    expect(r.stdout).not.toMatch(/bluetooth → cle_reseau|6d 6f 74|nouvelle-cle/);
  });

  it('essai négatif : une variable mémorisée sans « en secret » se lit toujours', () => {
    expect(erreurs(programme(
      'variable intervalle = 60 avec memorisee',
      'bluetooth "Station" :',
      '>service "181A" :',
      '>>caracteristique intervalle "2A21" en lecture et en ecriture',
      'micrologiciel pour "esp32-s3" :',
      '>afficher "prêt"',
    ))).toEqual([]);
  });
});
