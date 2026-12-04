import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z10-1 (revue de sécurité de la 4.0.0, zone 10). Les limites écrites dans une donnée (« nombre entre 0 et 500 »,
 * « nombre entier au moins 0 », « texte de 1 a 10 caracteres », et les limites par défaut) valent « à la création et à
 * la modification, pour tout le monde ». Une action du serveur (« changer … », « creer … ») écrivait pourtant sans les
 * regarder : une personne connectée faisait monter un bon au-dessus de son plafond avec un montant négatif, laissait
 * un stock à virgule, ou faisait grossir un texte sans fin.
 */
describe('R400-Z10-1 : une action du serveur garde les limites écrites dans la donnée', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z10-1-limites-action.mjs', [preparerServeur('./z10-terrain.humalis', 'z10-1')]);
  }, 900_000);

  it('un montant négatif ne fait pas monter un bon au-dessus de son plafond (« entre 0 et 500 »)', () => {
    expect(r.depenserNegatif).toBe(400);
    expect(r.valeurApresNegatif).toBe(10);
  });

  it('une quantité à virgule ne laisse pas un stock à virgule (« nombre entier »)', () => {
    expect(r.reserverVirgule).toBe(400);
    expect(r.stockApresVirgule).toBe(5);
  });

  it('« creer … » dans une action ne recopie pas un texte trop long pour son champ', () => {
    expect(r.etiqueter).toBe(400);
    expect(r.etiquettes).toEqual([]);
  });

  it('un texte qu’une action allonge s’arrête à 10 000 caractères, la limite par défaut', () => {
    expect(r.allonger).toEqual([200, 400, 400]);
    expect(r.longueurDeLaNote).toBe(6001);
  });

  it('les témoins : une dépense et une réservation honnêtes passent toujours', () => {
    expect([r.depenserHonnete, r.valeurApresHonnete]).toEqual([200, 6]);
    expect([r.reserverHonnete, r.stockApresHonnete]).toEqual([200, 3]);
  });

  it('tout ou rien : l’action refusée pour une limite n’a rien écrit d’autre', () => {
    expect(r.journaux).toBe(1);
  });
});
