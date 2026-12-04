import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-4 (revue de sécurité de la 4.0.0, zone 1). POST /auth/login répond « Invalid credentials » dans tous les
 * cas, mais ne calcule l'empreinte du mot de passe que pour un compte ouvert : une adresse inconnue (ou une invitation
 * en attente) est refusée vingt à trente fois plus vite. Le temps d'un seul refus dit donc qui a un compte, alors
 * que l'inscription et le mot de passe oublié prennent soin de ne pas le dire. Le défaut est dans la route de
 * connexion du pack des comptes (aucune empreinte calculée pour une adresse inconnue), et dans la garde du serveur
 * produit pour une invitation en attente.
 */
describe('R400-Z1-4 : le temps d’un refus de connexion ne dit pas si l’adresse a un compte', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z1-4-enumeration-connexion.mjs', [preparerServeur('./terrain.humalis', 'z1-4')]);
  }, 900_000);

  it('le témoin : la réponse est la même, compte ouvert ou non', () => {
    expect(r.reponsesIdentiques).toBe(true);
  });

  // ATTEND LE PACK DES COMPTES : pour une adresse inconnue, sa route de connexion ne calcule aucune empreinte, et le
  // serveur produit n'est pas appelé (verifyPassword ne reçoit qu'un compte trouvé). « it.fails » : cet essai échoue
  // tant que le pack n'est pas corrigé ; le jour où il l'est, vitest le signale, et « .fails » se retire.
  it.fails('un refus prend le même temps pour un compte ouvert et pour une adresse inconnue (attend le pack des comptes)', () => {
    // Une marge large (trois fois, plus cinq millisecondes) : sur 2781f568, l'écart est de vingt à trente fois.
    expect(r.ouvert as number).toBeLessThan((r.inconnu as number) * 3 + 5);
  });

  it('un refus prend le même temps pour un compte ouvert et pour une invitation en attente (la part du serveur produit)', () => {
    expect(r.ouvert as number).toBeLessThan((r.attente as number) * 3 + 5);
  });
});
