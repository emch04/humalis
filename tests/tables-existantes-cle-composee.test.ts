import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { installerSiBesoin } from './aide-installation.js';
import { descriptionTable, TABLES_TS } from '../src/cibles/serveur/tables-existantes.js';

const PROGRAMME = `serveur "commerce" :
    roles gerant et vendeur dans chaque boutique selon membre
    donnee boutique dans la table "shops" :
        nom : texte dans la colonne "name"
        creeLe : date dans la colonne "created_at" au depart maintenant
    donnee membre par boutique dans la table "memberships" :
        identifiant dans les colonnes "shop_id" et "account_id"
        boutique : boutique dans la colonne "shop_id"
        compte : texte dans la colonne "account_id"
        role : texte
        creeLe : date dans la colonne "created_at" au depart maintenant
    route "boutiques" :
        connecte peut creer boutique
        ses membres peuvent lire boutique
        seul gerant peut modifier boutique
    route "membres" :
        ses membres peuvent lire membre
        seul gerant peut modifier membre
`;

const erreurs = (source: string) =>
  compiler(source)
    .diagnostics.filter((d) => d.gravite === 'erreur')
    .map((d) => ({ message: d.message, ligne: d.ligne }));

const avec = (avant: string, apres: string) => {
  if (!PROGRAMME.includes(avant)) throw new Error(`PROGRAMME n'a pas « ${avant} »`);
  return PROGRAMME.replace(avant, apres);
};

describe('clé composée d’une table existante — compilation', () => {
  it('compile « identifiant dans les colonnes "shop_id" et "account_id" » et laisse les champs dans ces colonnes', () => {
    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const membre = application!.serveurs[0]!.donnees.find((d) => d.nom === 'membre')!;
    expect(membre.table).toEqual({ nom: 'memberships', identifiants: ['shop_id', 'account_id'], ligne: 6 });
    expect(descriptionTable(membre)).toMatchObject({
      donnee: 'membre',
      table: 'memberships',
      identifiants: ['shop_id', 'account_id'],
    });
    expect(descriptionTable(membre)).not.toHaveProperty('identifiant');
  });

  it('refuse moins de deux colonnes, un doublon, un nom piégé ou une utilisation sans table existante', () => {
    const uneSeule = avec('identifiant dans les colonnes "shop_id" et "account_id"', 'identifiant dans les colonnes "shop_id"');
    expect(erreurs(uneSeule).length).toBeGreaterThan(0);

    const doublon = avec('"shop_id" et "account_id"', '"shop_id" et "shop_id"');
    expect(erreurs(doublon).some((e) => e.ligne === 7 && e.message.includes('shop_id'))).toBe(true);

    const piege = avec('"account_id"', '"account_id; DROP TABLE shops"');
    expect(erreurs(piege).some((e) => e.ligne === 7)).toBe(true);

    const sansTable = `serveur "s" :\n    donnee lien :\n        identifiant dans les colonnes "a" et "b"\n        a : texte\n        b : texte\n    route "liens" :\n        tout le monde peut lire lien\n`;
    expect(erreurs(sansTable).some((e) => e.ligne === 3 && e.message.includes('dans la table'))).toBe(true);

    const doubleId = avec('identifiant dans les colonnes "shop_id" et "account_id"', 'identifiant dans les colonnes "shop_id" et "account_id"\n        identifiant dans la colonne "id"');
    expect(erreurs(doubleId).some((e) => e.ligne === 8 && e.message.includes('déjà'))).toBe(true);
  });
});

describe('clé composée — stockage PostgreSQL réel dans humalis_tables_test', () => {
  const BASE = 'postgres://localhost:5432/humalis_tables_test';
  const psql = (sql: string, base = BASE) =>
    execFileSync('psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-c', sql, base], { encoding: 'utf8' }).trim();
  const A = '00000000-0000-4000-8000-00000000000a';
  const B = '00000000-0000-4000-8000-00000000000b';

  let tablesMod: {
    lireTablesExistantes: (base: unknown, tables: unknown[]) => Promise<void>;
    creerStockageTable: (base: unknown, desc: unknown) => {
      lister: (f?: unknown) => Promise<Record<string, unknown>[]>;
      trouver: (id: string, pourEcrire?: boolean) => Promise<Record<string, unknown> | null>;
      creer: (v: Record<string, unknown>) => Promise<Record<string, unknown>>;
      modifier: (id: string, v: Record<string, unknown>) => Promise<Record<string, unknown> | null>;
      supprimer: (id: string) => Promise<boolean>;
    };
  };
  let pool: { query: (sql: string, vals?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>; end: () => Promise<void> };

  beforeAll(async () => {
    const existe = psql("SELECT 1 FROM pg_database WHERE datname = 'humalis_tables_test'", 'postgres://localhost:5432/postgres');
    if (existe !== '1') execFileSync('createdb', ['humalis_tables_test'], { stdio: 'pipe' });
    psql(`
      DROP TABLE IF EXISTS memberships_sans_pk, memberships_nullable, memberships, shops CASCADE;
      CREATE TABLE shops (id UUID PRIMARY KEY DEFAULT gen_random_uuid(), name TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
      CREATE TABLE memberships (
        shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
        account_id TEXT NOT NULL,
        role TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (shop_id, account_id)
      );
      CREATE TABLE memberships_sans_pk (shop_id UUID NOT NULL, account_id TEXT NOT NULL, role TEXT NOT NULL);
      CREATE TABLE memberships_nullable (shop_id UUID NOT NULL, account_id TEXT, role TEXT NOT NULL, UNIQUE (shop_id, account_id));
      INSERT INTO shops (id, name) VALUES ('${A}', 'Boutique A'), ('${B}', 'Boutique B');
    `);
    const paquets = join(tmpdir(), 'humalis-tables-existantes-cle');
    mkdirSync(paquets, { recursive: true });
    writeFileSync(join(paquets, 'package.json'), JSON.stringify({ private: true, dependencies: { pg: '^8.16.0' } }));
    installerSiBesoin(paquets);
    const pgMod = (await import(join(paquets, 'node_modules/pg/esm/index.mjs'))) as { default: { Pool: new (cfg: { connectionString: string }) => typeof pool } };
    pool = new pgMod.default.Pool({ connectionString: BASE });
    const js = stripTypeScriptTypes(TABLES_TS).replace(/from '\.\/stockage\.js';/, '');
    tablesMod = (await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)) as typeof tablesMod;
  });

  afterAll(async () => {
    await pool?.end();
  });

  it('lit, crée, modifie, supprime avec encodeURIComponent et |, refuse les doublons et rejette les identifiants mal formés sans requête SQL', async () => {
    const { application, diagnostics } = compiler(PROGRAMME);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const descMembre = descriptionTable(application!.serveurs[0]!.donnees.find((d) => d.nom === 'membre')!);
    await tablesMod.lireTablesExistantes(pool, [descMembre]);

    let requetes = 0;
    const espion = {
      query: (sql: string, vals?: unknown[]) => {
        requetes++;
        return pool.query(sql, vals);
      },
    };
    const stockage = tablesMod.creerStockageTable(espion, descMembre);

    // Création avec un compte contenant « | », « % » et espace : encodé sans collision.
    const cree = await stockage.creer({ boutique: A, compte: 'alice|100% test', role: 'gerant', creeLe: '2026-12-24T00:00:00.000Z' });
    const idAttendu = `${encodeURIComponent(A)}|${encodeURIComponent('alice|100% test')}`;
    expect(cree.id).toBe(idAttendu);
    expect(cree.boutique).toBe(A);
    expect(cree.compte).toBe('alice|100% test');
    expect(cree.role).toBe('gerant');

    // Doublon refusé (409).
    await expect(stockage.creer({ boutique: A, compte: 'alice|100% test', role: 'vendeur', creeLe: '2026-12-24T00:00:00.000Z' })).rejects.toMatchObject({ statusCode: 409 });

    // Relecture, modification, suppression par l'identifiant composé.
    expect(await stockage.trouver(idAttendu)).toMatchObject({ id: idAttendu, role: 'gerant' });
    expect(await stockage.modifier(idAttendu, { role: 'vendeur' })).toMatchObject({ id: idAttendu, role: 'vendeur' });
    expect(await stockage.lister({ egal: { boutique: A } })).toHaveLength(1);

    // Identifiants mal formés : introuvable sans aucune requête à la base !
    requetes = 0;
    for (const mauvais of ['', 'sans-barre', `${A}|a|b`, `pas-un-uuid|alice`, `${A}|%ZZ`, `${A}|a\u0000b`]) {
      expect(await stockage.trouver(mauvais), mauvais).toBeNull();
      expect(await stockage.modifier(mauvais, { role: 'gerant' }), mauvais).toBeNull();
      expect(await stockage.supprimer(mauvais), mauvais).toBe(false);
    }
    expect(requetes).toBe(0);

    expect(await stockage.supprimer(idAttendu)).toBe(true);
    expect(await stockage.trouver(idAttendu)).toBeNull();
  });

  it('refuse au démarrage une clé composée sans unicité ou avec une colonne nullable', async () => {
    const sansPk = {
      donnee: 'membre_bad',
      ligne: 1,
      table: 'memberships_sans_pk',
      ecrite: 'memberships_sans_pk',
      identifiants: ['shop_id', 'account_id'],
      champs: [
        { champ: 'boutique', nom: 'boutique', colonne: 'shop_id', genre: 'reference', ligne: 2 },
        { champ: 'compte', nom: 'compte', colonne: 'account_id', genre: 'texte', ligne: 3 },
        { champ: 'role', nom: 'role', colonne: 'role', genre: 'texte', ligne: 4 },
      ],
    };
    await expect(tablesMod.lireTablesExistantes(pool, [sansPk])).rejects.toThrow(/clé primaire ni unique/);

    const nullable = { ...sansPk, donnee: 'membre_null', table: 'memberships_nullable', ecrite: 'memberships_nullable' };
    await expect(tablesMod.lireTablesExistantes(pool, [nullable])).rejects.toThrow(/NULL/);
  });
});
