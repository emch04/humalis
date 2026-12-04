import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-1 (revue de sécurité de la 4.0.0, zone 1). Une route « en cache », lue par tout le monde : un filtre donné
 * deux fois dans l'adresse (« ?nom=a&nom=b ») rend une liste vide, et cette liste vide est gardée sous la clé de la
 * liste sans filtre. Tous les visiteurs reçoivent alors une liste vide, le temps du cache, et l'attaquant recommence.
 * HUMALIS_ESSAI_REDIS=redis://127.0.0.1:6379 rejoue l'essai avec le cache partagé (tous les exemplaires touchés).
 */
describe('R400-Z1-1 : le cache d’une liste publique ne se vide pas par un filtre donné deux fois', () => {
  let r: Releve;
  let redis: Releve | undefined;

  beforeAll(() => {
    const dossier = preparerServeur('./terrain.humalis', 'z1-1');
    r = jouer('./z1-1-cache-vide.mjs', [dossier]);
    if (process.env.HUMALIS_ESSAI_REDIS) redis = jouer('./z1-1-cache-vide.mjs', [dossier, process.env.HUMALIS_ESSAI_REDIS]);
  }, 900_000);

  it('le témoin : la liste publique a ses deux produits', () => {
    expect(r.temoin).toBe(2);
  });

  it('après la requête de l’attaquant, un autre visiteur lit toujours les trois produits', () => {
    expect(r.listeDuVisiteur).toBe(3);
  });

  it.skipIf(!process.env.HUMALIS_ESSAI_REDIS)('avec le cache partagé (Redis) aussi', () => {
    expect(redis!.listeDuVisiteur).toBe(3);
  });
});
