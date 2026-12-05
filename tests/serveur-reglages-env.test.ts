import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { jouer } from './aide-serveur-produit.js';

describe('serveur — reglages .env (limites dev, pool, copie lecture)', () => {
  it('configure HUMALIS_BASE_CONNEXIONS et DATABASE_URL_LECTURE dans le serveur genere et .env.exemple', () => {
    const source = `serveur "boutique" :
    donnee article :
        nom : texte
    route "articles" :
        tout le monde peut creer article
        tout le monde peut lire article
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetServeur(application!.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' });
    const demarrer = fichiers.get('src/demarrer.ts') ?? '';
    const mysql = fichiers.get('src/humalis/mysql.ts') ?? '';
    const envExemple = fichiers.get('.env.exemple') ?? '';

    expect(demarrer).toContain('HUMALIS_BASE_CONNEXIONS');
    expect(demarrer).toContain('DATABASE_URL_LECTURE');
    expect(mysql).toContain('HUMALIS_BASE_CONNEXIONS');
    expect(envExemple).toContain('HUMALIS_LIMITES_EN_DEVELOPPEMENT');
    expect(envExemple).toContain('HUMALIS_BASE_CONNEXIONS');
    expect(envExemple).toContain('DATABASE_URL_LECTURE');
  });

  it('applique HUMALIS_LIMITES_EN_DEVELOPPEMENT=1 sur localhost et route lecture/principal apres ecriture', () => {
    const source = `serveur "boutique" :
    donnee article :
        nom : texte
    route "articles" :
        tout le monde peut creer article
        tout le monde peut lire article
`;
    const resultat = jouer(
      source,
      'reglages-env',
      () => `
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { reglagesDeSession } from './dist/src/humalis/sessions.js';

async function testerLimites(avecDev) {
  process.env.NODE_ENV = 'development';
  process.env.HUMALIS_LIMITE_API = '2';
  if (avecDev) process.env.HUMALIS_LIMITES_EN_DEVELOPPEMENT = '1';
  else delete process.env.HUMALIS_LIMITES_EN_DEVELOPPEMENT;

  const app = creerServeur({
    jwtSecret: 'a'.repeat(48),
    usersStore: createMemoryUsersStore(),
    stockages: { article: creerStockageMemoire() },
    session: reglagesDeSession(process.env),
    coffre: undefined,
  });
  const srv = app.listen(0);
  const url = 'http://127.0.0.1:' + srv.address().port + '/api/articles';
  const statuts = [];
  for (let i = 0; i < 4; i++) statuts.push((await fetch(url)).status);
  srv.close();
  return statuts;
}

const sansDev = await testerLimites(false);
const avecDev = await testerLimites(true);

delete process.env.HUMALIS_LIMITE_API;
delete process.env.HUMALIS_LIMITES_EN_DEVELOPPEMENT;

// Test de stockagesLecture : principal vs lecture
const principal = creerStockageMemoire();
const lecture = creerStockageMemoire();
await lecture.creer({ nom: 'DepuisLecture' });

const appLect = creerServeur({
  jwtSecret: 'a'.repeat(48),
  usersStore: createMemoryUsersStore(),
  stockages: { article: principal },
  stockagesLecture: { article: lecture },
  session: reglagesDeSession(process.env),
  coffre: undefined,
});
const srvLect = appLect.listen(0);
const baseUrl = 'http://127.0.0.1:' + srvLect.address().port;

// 1. Avant toute écriture : lit la copie en lecture
const g1 = await fetch(baseUrl + '/api/articles');
const avantEcriture = await g1.json();

// 2. Après écriture : relit la base principale
const cookieCsrf = (g1.headers.getSetCookie?.() ?? [g1.headers.get('set-cookie') ?? '']).find((c) => c.startsWith('astratra_csrf='))?.split(';')[0] ?? '';
const p1 = await fetch(baseUrl + '/api/articles', {
  method: 'POST',
  headers: { 'content-type': 'application/json', cookie: cookieCsrf, 'x-csrf-token': cookieCsrf.split('=')[1] ?? '' },
  body: JSON.stringify({ nom: 'DepuisPrincipal' }),
});
const apresEcriture = await (await fetch(baseUrl + '/api/articles')).json();

srvLect.close();
console.log(JSON.stringify({ sansDev, avecDev, avantEcriture, statutPost: p1.status, apresEcriture }));
`,
      'memoire',
    ) as unknown as {
      sansDev: number[];
      avecDev: number[];
      avantEcriture: { nom: string }[];
      statutPost: number;
      apresEcriture: { nom: string }[];
    };

    expect(resultat.sansDev).toEqual([200, 200, 200, 200]);
    expect(resultat.avecDev).toEqual([200, 200, 429, 429]);
    expect(resultat.avantEcriture.map((a) => a.nom)).toEqual(['DepuisLecture']);
    expect(resultat.statutPost).toBe(201);
    expect(resultat.apresEcriture.map((a) => a.nom)).toEqual(['DepuisPrincipal']);
  }, 60000);
});
