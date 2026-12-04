import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-10 (revue de sécurité de la 4.0.0, zone 1). La limite des essais de connexion (dix par adresse et par quart
 * d'heure, HUMALIS_LIMITE_CONNEXION) ne s'applique qu'aux chemins écrits exactement « /login », « /forgot-password » et
 * « /reset-password ». Express, lui, sert aussi « /auth/LOGIN » et « /auth/login/ » : par ces écritures, chaque essai de
 * mot de passe est regardé, sans limite propre (il ne reste que la limite générale des requêtes). Le défaut est dans le
 * pack des comptes (le choix des chemins limités compare le chemin tel qu'il est écrit) ; le serveur produit ne le ferme pas.
 */
describe('R400-Z1-10 : la limite des essais de connexion vaut pour toutes les écritures de la route', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z1-10-limite-connexion-casse.mjs', [preparerServeur('./terrain.humalis', 'z1-10')]);
  }, 900_000);

  it('le témoin : par « /auth/login », le quatrième essai est refusé', () => {
    expect(r.temoin).toEqual([401, 401, 401, 429, 429, 429]);
    expect(r.oubliTemoin).toEqual([429, 429, 429]);
  });

  it('« /auth/LOGIN » et « /auth/login/ » n’essaient plus aucun mot de passe une fois la limite atteinte (corrigé dans @astratra/saas-kit 3.0.0)', () => {
    expect(r.majuscules).not.toContain(401);
    expect(r.barreFinale).not.toContain(401);
    expect(r.quaranteEssais).toBe(0);
    expect(r.bonMotDePasse).toBe(429);
  });

  it('« mot de passe oublié » et le lien de mot de passe sont limités de même (corrigé dans @astratra/saas-kit 3.0.0)', () => {
    expect(r.oubli).not.toContain(200);
    expect(r.lien).not.toContain(400);
  });
});
