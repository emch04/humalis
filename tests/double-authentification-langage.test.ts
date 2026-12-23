import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { programme, erreurs } from './analyse/aide.js';

const serveur = (...lignes: string[]) => programme(
  'serveur "boutique" :', ...lignes.map((l) => `>${l}`), '>donnee note :', '>>titre : texte', '>route "notes" :', '>>connecte peut lire note', '',
  'page "accueil" :', '>titre "Notes"',
);
const ri = (...lignes: string[]) => compiler(serveur(...lignes)).application!.serveurs[0]!;

describe('la double authentification : les phrases', () => {
  it('« double authentification » seule garde son sens : l\'application de codes', () => {
    const s = ri('double authentification');
    expect(s.doubleAuthentification).toBe(true);
    expect(s.moyensDouble).toBeUndefined();
  });

  it('dit les moyens au choix', () => {
    expect(ri('emails', 'double authentification par application et email et sms').moyensDouble).toEqual(['application', 'email', 'sms']);
    expect(ri('double authentification par sms').moyensDouble).toEqual(['sms']);
  });

  it('les appareils de confiance et le code avant de changer le mot de passe', () => {
    const s = ri('emails', 'double authentification par email', 'appareils de confiance pendant 30 jours', 'code avant de changer le mot de passe');
    expect(s).toMatchObject({ appareilsConfiance: 30, codeMotDePasse: true });
  });

  it('demande « emails » pour envoyer un code par e-mail', () => {
    expect(erreurs(serveur('double authentification par email')).join()).toMatch(/ajoutez la ligne « emails »/);
    expect(erreurs(serveur('code avant de changer le mot de passe')).join()).toMatch(/ajoutez la ligne « emails »/);
    expect(erreurs(serveur('double authentification par sms'))).toEqual([]);
  });

  it('un appareil de confiance suppose une deuxième étape', () => {
    expect(erreurs(serveur('appareils de confiance pendant 30 jours')).join()).toMatch(/ajoutez « double authentification »/);
  });

  it.each([
    [['double authentification par pigeon'], /application, email et sms/],
    [['double authentification par'], /application, email et sms/],
    [['double authentification par sms et sms'], /deux fois/],
    [['double authentification', 'double authentification par sms'], /déjà écrit/],
    [['double authentification', 'appareils de confiance'], /pendant combien de temps/],
    [['double authentification', 'appareils de confiance pendant 2 semaines'], /en jours/],
    [['double authentification', 'appareils de confiance pendant 200 jours'], /entre 1 et 90 jours/],
    [['code avant de payer'], /code avant de changer le mot de passe/],
  ])('%j : un message clair', (lignes, message) => {
    expect(() => erreurs(serveur(...lignes))).toThrow(message);
  });
});
