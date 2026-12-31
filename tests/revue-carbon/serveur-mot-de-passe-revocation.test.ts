import { describe, expect, it, vi } from 'vitest';
import { compilerEtChargerServeur, ecouterLocal, extraireCookies } from './aide-serveur.js';

// Un vrai serveur démarre ici : cinq secondes ne suffisent pas toujours sur une machine occupée.
vi.setConfig({ testTimeout: 60_000 });

const PROGRAMME = `serveur "coffre" :
    donnee secret_prive par compte :
        contenu : texte

    route "secrets" :
        connecte peut lire secret_prive
        connecte peut creer secret_prive
        connecte peut modifier secret_prive

    route "outils-mcp" :
        agent externe connecte peut lire secret_prive

page "accueil" :
    titre "Accueil"
`;

describe('Changement de mot de passe et révocation des sessions actives', () => {
  it('POST /auth/mot-de-passe révoque immédiatement les anciens jetons d’accès et garde la nouvelle session active', async () => {
    const construit = await compilerEtChargerServeur('mdp-revocation', PROGRAMME);
    const { creerServeur } = await construit.importer<{ creerServeur: (o: Record<string, unknown>) => unknown }>('src/serveur.js');
    const { creerStockageMemoire } = await construit.importer<{ creerStockageMemoire: () => unknown }>('src/humalis/stockage.js');
    const { ouvrirSqlite } = await construit.importer<{ ouvrirSqlite: (c: string) => { query: unknown; fermer: () => void } }>('src/humalis/sqlite.js');
    const { creerRevocationsPostgres } = await construit.importer<{
      creerRevocationsPostgres: (p: unknown) => {
        revokeAllForUser(u: string, avant: number): Promise<void>;
        isRevokedForUser(u: string, emis: number): Promise<boolean>;
      };
    }>('src/humalis/renouvellements.js');
    const { createMemoryUsersStore } = await construit.importer<{
      createMemoryUsersStore: () => { create: (u: Record<string, unknown>) => Promise<{ id: string }> };
    }>('../node_modules/@astratra/saas-kit/src/index.js');
    const { hashPassword } = await construit.importer<{ hashPassword: (p: string) => Promise<string> }>(
      '../node_modules/@astratra/security/src/index.js',
    );

    const ancienMdp = 'Ancien-Solide-2026!';
    const nouveauMdp = 'Nouveau-Solide-2026!';
    const usersStore = createMemoryUsersStore();
    const utilisateur = await usersStore.create({
      email: 'alice@exemple.test',
      role: 'utilisateur',
      passwordHash: await hashPassword(ancienMdp),
    });

    const app = creerServeur({
      jwtSecret: 'secret-de-test-tres-long-pour-verifier-les-sessions-2026',
      usersStore,
      stockages: { secretPrive: creerStockageMemoire() },
    });
    const ecoute = await ecouterLocal(app);
    try {
      // 1. Session A (par ex. jeton d'accès intercepté sur un autre appareil).
      const connA = await fetch(`${ecoute.url}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'alice@exemple.test', password: ancienMdp }),
      });
      expect(connA.status).toBe(200);
      const jetonVole = ((await connA.json()) as { data: { token: string } }).data.token;

      // Crée une fiche privée avec cette session.
      const creation = await fetch(`${ecoute.url}/api/secrets`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${jetonVole}` },
        body: JSON.stringify({ contenu: 'confidentiel' }),
      });
      expect(creation.status).toBe(201);

      // 2. Session B (le navigateur légitime d'Alice, qui change son mot de passe).
      const connB = await fetch(`${ecoute.url}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'alice@exemple.test', password: ancienMdp }),
      });
      expect(connB.status).toBe(200);
      const { cookie, csrf } = extraireCookies(connB);

      // 3. Alice change son mot de passe via POST /auth/mot-de-passe.
      const chg = await fetch(`${ecoute.url}/auth/mot-de-passe`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie, 'x-csrf-token': csrf },
        body: JSON.stringify({ actuel: ancienMdp, nouveau: nouveauMdp }),
      });
      expect(chg.status).toBe(200);
      const corpsChg = (await chg.json()) as { change: boolean; token: string };
      expect(corpsChg.change).toBe(true);
      expect(typeof corpsChg.token).toBe('string');

      // 4. La nouvelle session rendue par POST /auth/mot-de-passe doit être immédiatement active.
      const lectureNeuve = await fetch(`${ecoute.url}/api/secrets`, {
        headers: { authorization: `Bearer ${corpsChg.token}` },
      });
      expect(lectureNeuve.status).toBe(200);

      // 5. L'ancien jeton d'accès (jetonVole) DOIT être refusé (401) tout de suite sur les routes de données et /auth/me.
      const lectureVolee = await fetch(`${ecoute.url}/api/secrets`, {
        headers: { authorization: `Bearer ${jetonVole}` },
      });
      expect(lectureVolee.status).toBe(401);

      const moiVole = await fetch(`${ecoute.url}/auth/me`, {
        headers: { authorization: `Bearer ${jetonVole}` },
      });
      expect(moiVole.status).toBe(401);
    } finally {
      await ecoute.fermer();
    }

    // 6. En base SQL (SQLite / PostgreSQL), un jeton sans date d'émission lisible (iat absent -> NaN)
    // est lui aussi révoqué après revokeAllForUser, conformément au contrat de @astratra/security.
    const sqlite = ouvrirSqlite(':memory:');
    try {
      const revSql = creerRevocationsPostgres(sqlite);
      expect(await revSql.isRevokedForUser(utilisateur.id, Number.NaN)).toBe(false);
      await revSql.revokeAllForUser(utilisateur.id, Date.now());
      expect(await revSql.isRevokedForUser(utilisateur.id, Number.NaN)).toBe(true);
    } finally {
      sqlite.fermer();
    }
  });
});
