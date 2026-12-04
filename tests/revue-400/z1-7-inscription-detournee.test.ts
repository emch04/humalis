import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-7 (revue de sécurité de la 4.0.0, zone 1). L'inscription libre garde, pour une adresse pas encore confirmée,
 * le mot de passe du premier qui l'a inscrite. Une seconde inscription de la même adresse dans les dix minutes répond
 * « envoyé » sans rien changer ni rien envoyer : la vraie personne n'a dans sa boîte que le lien de la première, et
 * en l'ouvrant elle confirme un compte dont l'attaquant a le mot de passe. Le compte porte son adresse, confirmée.
 */
describe('R400-Z1-7 : le lien de confirmation n’ouvre pas le compte avec le mot de passe d’un autre', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z1-7-inscription-detournee.mjs', [preparerServeur('./terrain.humalis', 'z1-7')]);
  }, 900_000);

  it('le témoin : les deux inscriptions reçoivent la même réponse, et le lien confirme', () => {
    expect(r.inscriptionDeLAttaquant).toBe(200);
    expect(r.inscriptionDeLaPersonne).toEqual({ envoye: true });
  });

  it('après la confirmation par la personne, le mot de passe de l’attaquant n’ouvre pas son compte', () => {
    expect(r.connexionDeLAttaquant).not.toBe(200);
    expect(r.compteLuParLAttaquant).toBeNull();
  });
});
