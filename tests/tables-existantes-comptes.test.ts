import { describe, expect, it } from 'vitest';
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { installerSiBesoin } from './aide-installation.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';

const PROGRAMME = `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique dans la table "shops" :
        nom : texte propre de 1 a 80 caracteres dans la colonne "name"
        cree_le : date dans la colonne "created_at" au depart maintenant
    donnee membre par boutique dans la table "memberships" :
        identifiant dans les colonnes "shop_id" et "account_id"
        boutique : boutique dans la colonne "shop_id"
        compte : texte dans la colonne "account_id"
        role : texte
        cree_le : date dans la colonne "created_at" au depart maintenant
    route "boutiques" a l'adresse "/boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
        repondre dans "boutiques" et "boutique" avec le role
`;

describe('comptes et sessions existants par variables d’environnement', () => {
  it('documente HUMALIS_CHAMP_MOT_DE_PASSE, HUMALIS_JWT_EMETTEUR et HUMALIS_JWT_AUDIENCE dans LISEZMOI.md et .env.exemple', () => {
    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetServeur(application!.serveurs[0]!, { nom: 'commerce', source: 'commerce.humalis' });
    const lisezmoi = fichiers.get('LISEZMOI.md')!;
    const env = fichiers.get('.env.exemple')!;
    for (const variable of ['HUMALIS_CHAMP_MOT_DE_PASSE', 'HUMALIS_TABLE_RENOUVELLEMENTS', 'HUMALIS_TABLE_JETONS_REVOQUES', 'HUMALIS_TABLE_COMPTES_REVOQUES', 'HUMALIS_JWT_EMETTEUR', 'HUMALIS_JWT_AUDIENCE']) {
      expect(lisezmoi, `LISEZMOI ${variable}`).toContain(variable);
      expect(env, `.env.exemple ${variable}`).toContain(variable);
    }
  });

  it('connecte un compte déjà présent dans astratra_users (champ « password »), lit ses boutiques et ferme la session', async () => {
    const BASE = 'postgres://localhost:5432/humalis_tables_test';
    const PORT = 18315;
    const ADRESSE = `http://127.0.0.1:${PORT}`;
    const DOSSIER = join(tmpdir(), 'humalis-tables-existantes-comptes');
    const A = '00000000-0000-4000-8000-00000000001a';
    const psql = (sql: string, base = BASE) =>
      execFileSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', sql, base], { encoding: 'utf8' }).trim();

    const existe = psql("SELECT 1 FROM pg_database WHERE datname = 'humalis_tables_test'", 'postgres://localhost:5432/postgres');
    if (existe !== '1') execFileSync('createdb', ['humalis_tables_test'], { stdio: 'pipe' });
    psql(`
      DROP TABLE IF EXISTS memberships, shops, astratra_users, jetons_revoques, comptes_revoques, sessions_renouvellement CASCADE;
      CREATE TABLE shops (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE TABLE memberships (
        shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        account_id TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (shop_id, account_id)
      );
      CREATE TABLE sessions_renouvellement (
        id UUID PRIMARY KEY,
        famille UUID NOT NULL,
        compte_id TEXT NOT NULL,
        empreinte TEXT NOT NULL UNIQUE,
        cree_le TIMESTAMPTZ NOT NULL,
        expire_le TIMESTAMPTZ NOT NULL,
        consomme_le TIMESTAMPTZ,
        revoque_le TIMESTAMPTZ
      );
      CREATE TABLE jetons_revoques (jti TEXT PRIMARY KEY, expire_le TIMESTAMPTZ NOT NULL);
      CREATE TABLE comptes_revoques (compte_id TEXT PRIMARY KEY, avant_le TIMESTAMPTZ NOT NULL);
    `);

    const pgMod = (await import(join(tmpdir(), 'humalis-tables-existantes/node_modules/pg/esm/index.mjs'))) as { default: { Pool: new (cfg: { connectionString: string }) => { end: () => Promise<void> } } };
    const storeMod = (await import(join(tmpdir(), 'humalis-tables-existantes/node_modules/@astratra/store-postgres/src/index.js'))) as { default: { createPostgresUsersStore: (o: { pool: unknown }) => { create: (u: Record<string, unknown>) => Promise<{ id: string }> } } };
    const secMod = (await import(join(tmpdir(), 'humalis-tables-existantes/node_modules/@astratra/security/src/index.js'))) as { default: { hashPassword: (p: string) => Promise<string> } };

    const pool = new pgMod.default.Pool({ connectionString: BASE });
    try {
      const magasin = storeMod.default.createPostgresUsersStore({ pool });
      const empreinte = await secMod.default.hashPassword('Essai-Comptes-2026!');
      const gerant = await magasin.create({ email: 'gerant@boutique.test', role: 'membre', password: empreinte });
      await magasin.create({ email: 'attente@boutique.test', role: 'membre', password: empreinte, emailVerifie: false });
      psql(`INSERT INTO shops (id, name) VALUES ('${A}', 'Atelier Exist'); INSERT INTO memberships (shop_id, account_id, role) VALUES ('${A}', '${gerant.id}', 'gerant');`);
    } finally {
      await pool.end();
    }

    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const d of ['src', 'dist']) rmSync(join(DOSSIER, d), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'commerce', source: 'commerce.humalis' })) {
      mkdirSync(dirname(join(DOSSIER, chemin)), { recursive: true });
      writeFileSync(join(DOSSIER, chemin), contenu);
    }
    installerSiBesoin(DOSSIER);
    execFileSync('npx', ['tsc'], { cwd: DOSSIER, stdio: 'pipe' });

    const serveur = spawn('node', ['dist/src/demarrer.js'], {
      cwd: DOSSIER,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: BASE,
        JWT_SECRET: 'secret-de-test-assez-long-pour-les-sessions-2026',
        PORT: String(PORT),
        HUMALIS_ECOUTE: '127.0.0.1',
        HUMALIS_LIMITE_CONNEXION: '1000',
        HUMALIS_LIMITE_API: '100000',
        HUMALIS_CHAMP_MOT_DE_PASSE: 'password',
        HUMALIS_TABLE_JETONS_REVOQUES: 'jetons_revoques',
        HUMALIS_TABLE_COMPTES_REVOQUES: 'comptes_revoques',
        HUMALIS_JWT_EMETTEUR: 'commerce-existant',
        HUMALIS_JWT_AUDIENCE: 'commerce-existant',
      },
    });
    let sorties = '';
    for (const flux of [serveur.stdout!, serveur.stderr!]) flux.on('data', (m: Buffer) => { sorties += m.toString(); });
    try {
      for (let i = 0; i < 100 && !sorties.includes('prêt'); i++) await new Promise((f) => setTimeout(f, 100));
      expect(sorties).toContain('prêt');

      // Compte existant avec champ « password » : connexion acceptée + cookies session et CSRF posés.
      const login = await fetch(ADRESSE + '/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'gerant@boutique.test', password: 'Essai-Comptes-2026!' }),
      });
      expect(login.status).toBe(200);
      const corpsLogin = (await login.json()) as { data: { token: string } };
      const jeton = corpsLogin.data.token;
      const cookies = login.headers.getSetCookie();
      expect(cookies.some((c) => c.startsWith('astratra_session='))).toBe(true);
      expect(cookies.some((c) => c.startsWith('astratra_csrf='))).toBe(true);
      // Vérifie iss et aud dans le payload JWT.
      const payload = JSON.parse(Buffer.from(jeton.split('.')[1]!, 'base64url').toString('utf8')) as { iss?: string; aud?: string };
      expect(payload.iss).toBe('commerce-existant');
      expect(payload.aud).toBe('commerce-existant');

      // Compte non confirmé (emailVerifie: false) refusé.
      const nonConfirme = await fetch(ADRESSE + '/auth/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'attente@boutique.test', password: 'Essai-Comptes-2026!' }),
      });
      expect(nonConfirme.status).toBe(401);

      // Lecture des boutiques avec ce jeton.
      const liste = await fetch(ADRESSE + '/boutiques', { headers: { authorization: 'Bearer ' + jeton } });
      expect(liste.status).toBe(200);
      expect(await liste.json()).toEqual({ boutiques: [expect.objectContaining({ id: A, nom: 'Atelier Exist', role: 'gerant' })] });

      // Déconnexion -> jeton refusé (401).
      const logout = await fetch(ADRESSE + '/auth/logout', { method: 'POST', headers: { authorization: 'Bearer ' + jeton, 'content-type': 'application/json' }, body: '{}' });
      expect(logout.status).toBe(200);
      const apres = await fetch(ADRESSE + '/boutiques', { headers: { authorization: 'Bearer ' + jeton } });
      expect(apres.status).toBe(401);
    } finally {
      serveur.kill();
      await new Promise((f) => serveur.once('exit', f));
    }
  }, 60_000);
});
