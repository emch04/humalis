import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-3 (revue de sécurité de la 4.0.0, zone 1). Devant /auth/login, le serveur produit regarde si le compte a le
 * code à six chiffres ; il passe la main au pack quand l'adresse n'est pas un texte. Le pack, lui, accepte une adresse
 * dans un tableau (« "email": ["admin@…"] ») et ouvre la session : avec le seul mot de passe, sans aucun code.
 * Rejoué en mémoire, sur SQLite, et sur chaque vraie base de l'environnement.
 */
describe('R400-Z1-3 : la double authentification ne se saute pas avec une adresse e-mail dans un tableau', () => {
  let bases: Record<string, { active: number; temoin: string | null; temoinSession: boolean; sessionSansCode: boolean; comptesLus: number | null; variantes: Record<string, { statut: number; session: boolean }>; mauvaisCode: number; mauvaisMotDePasse: number; sessionAvecCode: boolean }>;
  let sansCode: Record<string, unknown>;

  beforeAll(() => {
    const dossier = preparerServeur('./terrain-appareils.humalis', 'z1-3');
    const releve = jouer('./z1-3-double-authentification.mjs', [dossier]) as Releve;
    bases = releve.bases as typeof bases;
    sansCode = releve.sansCode as typeof sansCode;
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

  it('aucune autre écriture de la connexion n’ouvre de session sans le code, et aucune ne rend une erreur 500', () => {
    for (const [genre, b] of Object.entries(bases)) {
      expect(Object.keys(b.variantes), genre).toHaveLength(10);
      for (const [nom, v] of Object.entries(b.variantes)) {
        expect(v.session, genre + ', ' + nom).toBe(false);
        expect(v.statut, genre + ', ' + nom).toBeLessThan(500);
      }
    }
  });

  it('la connexion ordinaire marche toujours : le mot de passe puis un code de secours ouvrent la session, un mauvais code non', () => {
    for (const [genre, b] of Object.entries(bases)) {
      expect(b.mauvaisCode, genre).toBe(401);
      expect(b.sessionAvecCode, genre).toBe(true);
      expect(b.mauvaisMotDePasse, genre).toBe(401);
    }
  });

  it('un compte qui n’a pas activé le code entre toujours avec son seul mot de passe', () => {
    expect(sansCode).toEqual({ connexion: 200, session: true, adresseEnTableau: 400 });
  });
});
