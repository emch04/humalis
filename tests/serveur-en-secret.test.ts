import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { jouer } from './aide-serveur-produit.js';

describe('serveur — en secret', () => {
  it('refuse de rendre unique, indexer, chercher ou trier sur un champ en secret', () => {
    const avecUnique = `serveur "boutique" :
    donnee client :
        numero : texte en secret unique
    route "clients" :
        tout le monde peut lire client
`;
    expect(compiler(avecUnique).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('unique'))).toBe(true);

    const avecIndex = `serveur "boutique" :
    donnee client :
        numero : texte en secret
        index sur numero
    route "clients" :
        tout le monde peut lire client
`;
    expect(compiler(avecIndex).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('index'))).toBe(true);

    const avecRecherche = `serveur "boutique" :
    donnee client :
        numero : texte en secret
    route "clients" :
        tout le monde peut lire client
    tous les jours a 7 h :
        calcul n = nombre de client ou numero est "42"
        noter n
`;
    expect(compiler(avecRecherche).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('en secret'))).toBe(true);

    const avecTri = `serveur "boutique" :
    donnee client :
        numero : texte en secret
    route "clients" :
        tout le monde peut lire client
page "accueil" :
    variable clients = []
    quand la page se charge :
        envoyer requete vers "clients" dans clients
        variable tries = trier clients par numero
`;
    expect(compiler(avecTri).diagnostics.some((d) => d.gravite === 'erreur' && d.message.includes('en secret'))).toBe(true);
  });

  it('chiffre en base via le coffre Astratra (ENCRYPTION_KEY) et dechiffre a la lecture', () => {
    const source = `serveur "boutique" :
    donnee client :
        nom : texte
        numero : texte en secret
    route "clients" :
        tout le monde peut creer client
        tout le monde peut lire client
        tout le monde peut modifier client
`;
    const resultat = jouer(
      source,
      'en-secret',
      () => `
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageSqlite, ouvrirSqlite, preparerTableSqlite } from './dist/src/humalis/sqlite.js';
import { ouvrirCoffre } from './dist/src/humalis/coffre.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

const dir = mkdtempSync(join(tmpdir(), 'humalis-sec-'));
const base = ouvrirSqlite(join(dir, 'base.sqlite'));
await preparerTableSqlite(base, 'client');

const cle = Buffer.alloc(32, 9).toString('base64');
const coffre = await ouvrirCoffre(null, { ENCRYPTION_KEY: cle });

const app = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore: createMemoryUsersStore(),
  stockages: { client: creerStockageSqlite(base, 'client', ['nom', 'numero']) },
  session: reglagesDeSession(process.env),
  coffre,
});
const srv = app.listen(0);
const baseUrl = 'http://127.0.0.1:' + srv.address().port;

const g0 = await fetch(baseUrl + '/api/clients');
const cookieCsrf = (g0.headers.getSetCookie?.() ?? [g0.headers.get('set-cookie') ?? '']).find((c) => c.startsWith('astratra_csrf='))?.split(';')[0] ?? '';
const jetonCsrf = cookieCsrf.split('=')[1] ?? '';
const envoie = (methode, chemin, corps) => fetch(baseUrl + chemin, {
  method: methode,
  headers: { 'content-type': 'application/json', cookie: cookieCsrf, 'x-csrf-token': jetonCsrf },
  body: JSON.stringify(corps),
});

const c1 = await envoie('POST', '/api/clients', { nom: 'Alice', numero: '4111-SECRET-9999' });
const cree = await c1.json();

// Lecture brute SQLite : jamais en clair !
const brut1 = await base.query('SELECT data FROM client WHERE id = $1', [cree.id]);
const dataBrut1 = String(brut1.rows[0].data);

// Lecture via API : déchiffré !
const l1 = await (await fetch(baseUrl + '/api/clients/' + cree.id)).json();

// Modification : re-chiffré en base, déchiffré à la lecture
await envoie('PATCH', '/api/clients/' + cree.id, { numero: '5555-NOUVEAU-0000' });
const brut2 = await base.query('SELECT data FROM client WHERE id = $1', [cree.id]);
const dataBrut2 = String(brut2.rows[0].data);
const l2 = await (await fetch(baseUrl + '/api/clients/' + cree.id)).json();

srv.close();

// Sans coffre (ENCRYPTION_KEY absent) -> 503
const appSansCoffre = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore: createMemoryUsersStore(),
  stockages: { client: creerStockageSqlite(base, 'client', ['nom', 'numero']) },
  session: reglagesDeSession(process.env),
  coffre: null,
});
const srv2 = appSansCoffre.listen(0);
const url2 = 'http://127.0.0.1:' + srv2.address().port;
const g2 = await fetch(url2 + '/api/clients');
const c2Cookie = (g2.headers.getSetCookie?.() ?? [g2.headers.get('set-cookie') ?? '']).find((c) => c.startsWith('astratra_csrf='))?.split(';')[0] ?? '';
const r503 = await fetch(url2 + '/api/clients', {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie: c2Cookie, 'x-csrf-token': c2Cookie.split('=')[1] ?? '' },
  body: JSON.stringify({ nom: 'Bob', numero: '9999' }),
});
srv2.close();
rmSync(dir, { recursive: true, force: true });

console.log(JSON.stringify({
  statutCreation: c1.status,
  clairDansBase1: dataBrut1.includes('4111-SECRET-9999'),
  lu1: l1.numero,
  clairDansBase2: dataBrut2.includes('5555-NOUVEAU-0000'),
  lu2: l2.numero,
  statutSansCoffre: r503.status,
}));
`,
      'memoire',
    ) as unknown as {
      statutCreation: number;
      clairDansBase1: boolean;
      lu1: string;
      clairDansBase2: boolean;
      lu2: string;
      statutSansCoffre: number;
    };

    expect(resultat.statutCreation).toBe(201);
    expect(resultat.clairDansBase1).toBe(false);
    expect(resultat.lu1).toBe('4111-SECRET-9999');
    expect(resultat.clairDansBase2).toBe(false);
    expect(resultat.lu2).toBe('5555-NOUVEAU-0000');
    expect(resultat.statutSansCoffre).toBe(503);
  }, 60000);
});
