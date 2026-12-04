import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-5 (revue de sécurité de la 4.0.0, zone 1). « Mot de passe oublié » répond la même phrase que l'adresse ait
 * un compte ou non, mais la réponse attend que le serveur d'envoi ait pris l'e-mail : avec un serveur d'envoi à
 * 300 ms, une adresse qui a un compte répond en 300 ms, une adresse inconnue en une milliseconde. L'inscription libre
 * fait de même : elle répond vite pour une adresse qui a une invitation en attente (rien ne part), lentement sinon.
 */
describe('R400-Z1-5 : le temps de réponse ne dit pas si un e-mail est parti', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z1-5-enumeration-oubli.mjs', [preparerServeur('./terrain.humalis', 'z1-5')]);
  }, 900_000);

  it('le témoin : les réponses sont les mêmes au caractère près', () => {
    expect(r.oubliReponsesIdentiques).toBe(true);
    expect(r.inscriptionReponsesIdentiques).toBe(true);
  });

  it('mot de passe oublié : la réponse n’attend pas le serveur d’envoi (300 ms) quand l’adresse a un compte', () => {
    expect((r.oubliExiste as number) - (r.oubliInconnu as number)).toBeLessThan(150);
  });

  it('inscription : une adresse neuve et une adresse déjà invitée répondent dans le même temps', () => {
    expect(Math.abs((r.inscriptionNeuve as number) - (r.inscriptionInvitee as number))).toBeLessThan(150);
  });
});
