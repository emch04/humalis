import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-6 (revue de sécurité de la 4.0.0, zone 1). Le pack des comptes monte de lui-même GET /dashboard/summary,
 * ouvert à tout compte connecté : le nombre de comptes, par rôle (admins, gérants, clients, comptes supprimés). Le
 * programme ne l'a jamais demandé, et le serveur produit ne la ferme pas. Avec l'inscription libre, n'importe qui
 * lit ces chiffres.
 */
describe('R400-Z1-6 : un compte ordinaire ne lit pas le nombre de comptes par rôle', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z1-6-tableau-de-bord.mjs', [preparerServeur('./terrain.humalis', 'z1-6')]);
  }, 900_000);

  it('le témoin : sans compte, la route est refusée (ou n’existe pas)', () => {
    expect([401, 404]).toContain(r.anonyme);
  });

  // ATTEND @astratra/saas-kit 2.3.0 (corrigé dans le dépôt du pack, pas encore publié). « it.fails » : l'essai échoue
  // tant que le serveur produit installe la 2.2.0 ; quand la version épinglée passera à la 2.3.0, vitest le signalera,
  // et « .fails » se retire.
  it.fails('un compte né de l’inscription libre ne reçoit pas le résumé des comptes (attend le pack des comptes)', () => {
    expect([403, 404]).toContain(r.statut);
    expect(r.lu).toBeNull();
  });
});
