import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z10-4 (revue de sécurité de la 4.0.0, zone 10). Avec HUMALIS_CACHE_ADRESSE, les clés de Redis portent le nom
 * du serveur et de sa base : deux applications (ou la production et sa copie d'essai) peuvent partager un Redis. Le
 * canal des annonces, lui, était le même pour toutes : une écriture dans l'une prévenait les pages « en direct » de
 * l'autre (qui apprenaient ainsi chaque écriture d'une donnée du même nom) et vidait son cache. Et deux applications
 * sur SQLite (DATABASE_URL vide, HUMALIS_BASE=donnees/base.sqlite) avaient les mêmes clés : l'une servait à ses
 * visiteurs les réponses gardées par l'autre.
 * L'essai demande un Redis : HUMALIS_ESSAI_REDIS=redis://127.0.0.1:6379.
 */
describe.skipIf(!process.env.HUMALIS_ESSAI_REDIS)('R400-Z10-4 : deux applications sur un même Redis ne s’entendent pas', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z10-4-annonces-partagees.mjs', [preparerServeur('./z10-4-vitrine.humalis', 'z10-4'), process.env.HUMALIS_ESSAI_REDIS!]);
  }, 900_000);

  it('le témoin : la liste publique se lit dans le cache', () => {
    expect(r.temoinCache).toEqual(['garde', 'garde']);
  });

  it('chacune lit sa propre liste, jamais la copie gardée par l’autre', () => {
    expect(r.listes).toEqual({ ici: ['Café'], ailleurs: ['Thé'] });
  });

  it('une écriture dans l’autre application ne prévient pas les pages « en direct » de celle-ci', () => {
    expect(r.annoncesVenuesDAilleurs).toBe(0);
  });

  it('ni ne vide son cache', () => {
    expect(r.cacheApresEcritureAilleurs).toEqual(['garde', 'garde']);
  });

  it('une écriture de l’application elle-même prévient toujours ses pages et vide son cache', () => {
    expect(r.annoncesDIci).toBeGreaterThanOrEqual(1);
    expect(r.cacheApresEcritureIci).toEqual(['base', 'garde']);
  });
});
