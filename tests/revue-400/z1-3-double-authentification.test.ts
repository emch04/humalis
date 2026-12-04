import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-3 (revue de sécurité de la 4.0.0, zone 1). Devant /auth/login, le serveur produit regarde si le compte a le
 * code à six chiffres ; il passe la main au pack quand l'adresse n'est pas un texte. Le pack, lui, accepte une adresse
 * dans un tableau (« "email": ["admin@…"] ») et ouvre la session : avec le seul mot de passe, sans aucun code.
 * Rejoué en mémoire, sur SQLite, et sur chaque vraie base de l'environnement.
 */
describe('R400-Z1-3 : la double authentification ne se saute pas avec une adresse e-mail dans un tableau', () => {
  let bases: Record<string, { active: number; temoin: string | null; temoinSession: boolean; sessionSansCode: boolean; comptesLus: number | null }>;

  beforeAll(() => {
    const dossier = preparerServeur('./terrain-appareils.humalis', 'z1-3');
    bases = (jouer('./z1-3-double-authentification.mjs', [dossier]) as Releve).bases as typeof bases;
  }, 900_000);

  it('le témoin : le code est actif, et le bon mot de passe ne donne que l’étape du code', () => {
    expect(Object.keys(bases)).toContain('sqlite');
    for (const [genre, b] of Object.entries(bases)) {
      expect(b.active, genre).toBe(200);
      expect(b.temoin, genre).toBe('code');
      expect(b.temoinSession, genre).toBe(false);
    }
  });

  it('l’adresse dans un tableau n’ouvre aucune session sans le code', () => {
    for (const [genre, b] of Object.entries(bases)) {
      expect(b.sessionSansCode, genre).toBe(false);
      expect(b.comptesLus, genre).toBeNull();
    }
  });
});
