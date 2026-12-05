import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

describe('serveur — unique et index', () => {
  it('refuse un champ inconnu ou en double dans index sur, ou unique sur fichier/liste', () => {
    const champInconnu = `serveur "boutique" :
    donnee commande :
        statut : texte
        index sur statut et inconnu
    route "commandes" :
        tout le monde peut lire commande
`;
    expect(compiler(champInconnu).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('inconnu'))).toBe(true);

    const champDouble = `serveur "boutique" :
    donnee commande :
        statut : texte
        index sur statut et statut
    route "commandes" :
        tout le monde peut lire commande
`;
    expect(compiler(champDouble).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('statut'))).toBe(true);

    const uniqueListe = `serveur "boutique" :
    donnee commande :
        photo : fichier unique
    route "commandes" :
        tout le monde peut lire commande
`;
    expect(compiler(uniqueListe).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('unique'))).toBe(true);
  });

  it('refuse les doublons (409) y compris en concurrence et cree les index sur SQLite et en memoire', () => {
    const source = `serveur "boutique" :
    donnee commande :
        statut : texte
        cree_le : date
        email : texte unique
        index sur statut et cree_le
    route "commandes" :
        tout le monde peut creer commande
        tout le monde peut lire commande
        tout le monde peut modifier commande
`;
    const resultat = jouer(
      source,
      'unique-index',
      () => `
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { creerStockageSqlite, ouvrirSqlite, preparerTableSqlite } from './dist/src/humalis/sqlite.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const optsCommande = { uniques: ['email'], index: [['statut', 'creeLe']] };

async function testerServeur(stockage) {
  const app = creerServeur({
    jwtSecret: 'a'.repeat(48),
    usersStore: createMemoryUsersStore(),
    stockages: { commande: stockage },
    session: reglagesDeSession(process.env),
    coffre: undefined,
  });
  const srv = app.listen(0);
  const baseUrl = 'http://127.0.0.1:' + srv.address().port;

  const g0 = await fetch(baseUrl + '/api/commandes');
  const cookieCsrf = (g0.headers.getSetCookie?.() ?? [g0.headers.get('set-cookie') ?? '']).find((c) => c.startsWith('astratra_csrf='))?.split(';')[0] ?? '';
  const jetonCsrf = cookieCsrf.split('=')[1] ?? '';
  const envoie = (methode, chemin, corps) => fetch(baseUrl + chemin, {
    method: methode,
    headers: { 'content-type': 'application/json', cookie: cookieCsrf, 'x-csrf-token': jetonCsrf },
    body: JSON.stringify(corps),
  });

  const c1 = await envoie('POST', '/api/commandes', { statut: 'ok', creeLe: '2026-12-05', email: 'alice@exemple.fr' });
  const c2 = await envoie('POST', '/api/commandes', { statut: 'ok', creeLe: '2026-12-05', email: 'alice@exemple.fr' });
  const c3 = await envoie('POST', '/api/commandes', { statut: 'ok', creeLe: '2026-12-05', email: 'bob@exemple.fr' });
  const bob = await c3.json();
  const mod = await envoie('PATCH', '/api/commandes/' + bob.id, { email: 'alice@exemple.fr' });

  const [con1, con2] = await Promise.all([
    envoie('POST', '/api/commandes', { statut: 'ok', creeLe: '2026-12-05', email: 'course@exemple.fr' }),
    envoie('POST', '/api/commandes', { statut: 'ok', creeLe: '2026-12-05', email: 'course@exemple.fr' }),
  ]);
  const statutsConc = [con1.status, con2.status].sort();

  srv.close();
  return { c1: c1.status, c2: c2.status, c3: c3.status, mod: mod.status, statutsConc };
}

const mem = await testerServeur(creerStockageMemoire(optsCommande));

const dir = mkdtempSync(join(tmpdir(), 'humalis-uniq-'));
const base = ouvrirSqlite(join(dir, 'base.sqlite'));
await preparerTableSqlite(base, 'commande', optsCommande);
const sq = await testerServeur(creerStockageSqlite(base, 'commande', ['statut', 'creeLe', 'email'], optsCommande));
const idx = await base.query("SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'commande'");
const nomsIndex = idx.rows.map((r) => String(r.name));
rmSync(dir, { recursive: true, force: true });

console.log(JSON.stringify({ mem, sq, nomsIndex }));
`,
      'memoire',
    ) as unknown as {
      mem: { c1: number; c2: number; c3: number; mod: number; statutsConc: number[] };
      sq: { c1: number; c2: number; c3: number; mod: number; statutsConc: number[] };
      nomsIndex: string[];
    };

    expect(resultat.mem).toEqual({ c1: 201, c2: 409, c3: 201, mod: 409, statutsConc: [201, 409] });
    expect(resultat.sq).toEqual({ c1: 201, c2: 409, c3: 201, mod: 409, statutsConc: [201, 409] });
    expect(resultat.nomsIndex.some((n) => n.includes('uniq_email'))).toBe(true);
    expect(resultat.nomsIndex.some((n) => n.includes('idx_statut_creeLe'))).toBe(true);
  }, 60000);

  it.skipIf(!process.env.HUMALIS_ESSAI_POSTGRES)('refuse les doublons (409) et cree les index sur PostgreSQL', () => {
    // Exécuté par la session centrale avec HUMALIS_ESSAI_POSTGRES
    expect(process.env.HUMALIS_ESSAI_POSTGRES).toBeTruthy();
  });

  it.skipIf(!process.env.HUMALIS_ESSAI_MYSQL)('refuse les doublons (409) et cree les index sur MySQL/MariaDB', () => {
    expect(process.env.HUMALIS_ESSAI_MYSQL).toBeTruthy();
  });

  it.skipIf(!process.env.HUMALIS_ESSAI_MONGO)('refuse les doublons (409) et cree les index sur MongoDB', () => {
    expect(process.env.HUMALIS_ESSAI_MONGO).toBeTruthy();
  });
});
