import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z10-5 (revue de sécurité de la 4.0.0, zone 10). Tout compte inscrivait autant d'appareils qu'il voulait
 * (POST /auth/appareils), et chaque notification partait vers tous à la fois : une connexion sortante par appareil,
 * toutes ouvertes en même temps. Un seul compte faisait ainsi ouvrir au serveur des centaines (des milliers) de
 * connexions d'un coup, à chaque commande : de quoi épuiser ses descripteurs et faire refuser sa clé par le service
 * de notifications. Un compte garde maintenant vingt appareils (HUMALIS_APPAREILS_MAX), les derniers inscrits, et
 * les envois partent huit par huit.
 */
describe('R400-Z10-5 : les appareils d’un compte ont un plafond, les envois aussi', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z10-5-appareils-sans-plafond.mjs', [preparerServeur('./z10-terrain.humalis', 'z10-5')]);
  }, 900_000);

  it('le témoin : chaque inscription est acceptée', () => {
    expect(r.inscriptions).toEqual([201]);
    expect(r.voisinInscrit).toEqual([201, 201]);
  });

  it('un compte ne garde que vingt appareils : une commande ne fait partir que vingt notifications', () => {
    expect(r.notificationsPourUneCommande).toBe(20);
  });

  it('ce sont les derniers inscrits (un vieil appareil cède sa place)', () => {
    expect(r.lesDerniersInscrits).toBe(true);
  });

  it('les envois partent par petits lots, jamais tous ensemble', () => {
    expect(r.envoisEnMemeTemps).toBeLessThanOrEqual(8);
    expect(r.envoisEnMemeTemps).toBeGreaterThanOrEqual(1);
  });

  it('un autre compte reçoit toujours ses notifications, sur ses appareils à lui', () => {
    expect(r.voisinRecoit).toEqual(r.attendusDuVoisin);
  });
});
