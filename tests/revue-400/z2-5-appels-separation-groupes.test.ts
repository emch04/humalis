import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

/**
 * R400-Z2-5 : dans une application séparée par groupe (« par ecole »), POST /api/appels ne doit permettre ni d'énumérer
 * l'adresse e-mail d'un compte d'une autre école, ni de lire son identifiant interne, ni de le faire sonner, ni
 * d'obtenir un jeton de salle d'appel avec lui. Essayé contre un serveur produit lancé par « npm start » en production
 * sur une vraie base SQLite.
 */
const SOURCE = `serveur "ecoles" :
    roles eleve et professeur
    donnee devoir par ecole :
        titre : texte
    route "devoirs" :
        connecte peut lire et creer devoir
    discussion "aide" entre eleve et professeur par ecole
    salle "cours" pour eleve et professeur par ecole animee par professeur

page "accueil" :
    titre "École"
    bouton "Appeler"
    quand l'utilisateur clique sur "Appeler" :
        appeler en video "prof@essai.test"
`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MOT_DE_PASSE = 'Essai-Solide-2026!';

describe('R400-Z2-5 — POST /api/appels respecte la séparation par groupe et ne divulgue pas les comptes d’autres groupes', () => {
  const dossier = dossierDEssai('humalis-r400-z2-5');
  let serveur: ChildProcess | undefined;
  let base = '';
  let adminJeton = '';
  let eleveNordJeton = '';
  let profNordJeton = '';
  let cibleSudJeton = '';
  let cibleSudId = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts', 'donnees']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'ecoles', source: 'ecoles.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossier, stdio: 'pipe' });

    const fichierSqlite = join(dossier, 'donnees', 'ecoles.sqlite');
    const amorce = `
      import { ouvrirSqlite } from './dist/src/humalis/sqlite.js';
      import { createPostgresUsersStore } from '@astratra/store-postgres';
      import { hashPassword } from '@astratra/security';
      const sql = ouvrirSqlite(${JSON.stringify(fichierSqlite)});
      const store = createPostgresUsersStore({ pool: sql });
      const passwordHash = await hashPassword(${JSON.stringify(MOT_DE_PASSE)});
      await store.create({ email: 'eleve.nord@essai.test', role: 'eleve', ecole: 'nord', passwordHash });
      await store.create({ email: 'prof.nord@essai.test', role: 'professeur', ecole: 'nord', passwordHash });
      await store.create({ email: 'sans.ecole@essai.test', role: 'eleve', passwordHash });
      const sud = await store.create({ email: 'directeur.sud@essai.test', role: 'professeur', ecole: 'sud', passwordHash });
      sql.fermer();
      console.log(String(sud.id));
    `;
    cibleSudId = execFileSync('node', ['--input-type=module', '-e', amorce], { cwd: dossier, encoding: 'utf8' }).trim();

    const port = await portLibre();
    const { NODE_ENV: _retire, ...envBase } = process.env;
    void _retire;
    serveur = spawn('npm', ['start', '--silent'], {
      cwd: dossier,
      detached: true,
      env: {
        ...envBase,
        NODE_ENV: 'production',
        PORT: String(port),
        HUMALIS_ECOUTE: '127.0.0.1',
        HUMALIS_BASE: fichierSqlite,
        JWT_SECRET: 's'.repeat(40),
        HUMALIS_ADMIN_EMAIL: 'admin@essai.test',
        HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
        HUMALIS_REUNIONS_ADRESSE: 'wss://reunions.essai.test',
        HUMALIS_REUNIONS_CLE: 'cle-reunions',
        HUMALIS_REUNIONS_SECRET: 'secret-reunions-assez-long-pour-signer-hs256',
        HUMALIS_LIMITE_API: '100000',
        HUMALIS_LIMITE_CONNEXION: '1000',
      },
    });
    await attendrePret(serveur, 'ecoles');
    base = `http://127.0.0.1:${port}`;
    const json = { 'content-type': 'application/json' };
    const connecter = async (email: string) =>
      ((await (await fetch(`${base}/auth/login`, { method: 'POST', headers: json, body: JSON.stringify({ email, password: MOT_DE_PASSE }) })).json()) as { data: { token: string } }).data.token;

    adminJeton = await connecter('admin@essai.test');
    eleveNordJeton = await connecter('eleve.nord@essai.test');
    profNordJeton = await connecter('prof.nord@essai.test');
    cibleSudJeton = await connecter('directeur.sud@essai.test');
  }, 120_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveur?.pid) process.kill(-serveur.pid, signal); } catch { /* déjà arrêté */ }
      await pause(250);
    }
  });

  it('refuse (404 indiscernable) un appel vers un compte d’une autre école, par e-mail comme par identifiant', async () => {
    const entetesNord = { 'content-type': 'application/json', authorization: `Bearer ${eleveNordJeton}` };
    const inexistant = await fetch(`${base}/api/appels`, { method: 'POST', headers: entetesNord, body: JSON.stringify({ appele: 'personne.inconnue@essai.test', video: true }) });
    const parEmail = await fetch(`${base}/api/appels`, { method: 'POST', headers: entetesNord, body: JSON.stringify({ appele: 'directeur.sud@essai.test', video: true }) });
    const parId = await fetch(`${base}/api/appels`, { method: 'POST', headers: entetesNord, body: JSON.stringify({ appele: cibleSudId, video: false }) });

    expect(inexistant.status).toBe(404);
    expect(parEmail.status).toBe(404);
    expect(parId.status).toBe(404);
    const corpsEmail = await parEmail.json();
    expect(JSON.stringify(corpsEmail)).not.toContain(cibleSudId);

    const entrantSud = await (await fetch(`${base}/api/appels/entrant`, { headers: { authorization: `Bearer ${cibleSudJeton}` } })).json() as { id: string };
    expect(entrantSud.id).toBe('');

    const sansEcoleJeton = ((await (await fetch(`${base}/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'sans.ecole@essai.test', password: MOT_DE_PASSE }),
    })).json()) as { data: { token: string } }).data.token;
    const depuisSansEcole = await fetch(`${base}/api/appels`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${sansEcoleJeton}` },
      body: JSON.stringify({ appele: 'prof.nord@essai.test', video: false }),
    });
    expect(depuisSansEcole.status).toBe(404);
  });

  it('permet toujours un appel au sein de la même école, ainsi que par un admin (témoin)', async () => {
    const entetesNord = { 'content-type': 'application/json', authorization: `Bearer ${eleveNordJeton}` };
    const memeEcole = await fetch(`${base}/api/appels`, { method: 'POST', headers: entetesNord, body: JSON.stringify({ appele: 'prof.nord@essai.test', video: true }) });
    expect(memeEcole.status).toBe(201);
    const entrantNord = await (await fetch(`${base}/api/appels/entrant`, { headers: { authorization: `Bearer ${profNordJeton}` } })).json() as { id: string };
    expect(entrantNord.id).not.toBe('');

    const parAdmin = await fetch(`${base}/api/appels`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${adminJeton}` },
      body: JSON.stringify({ appele: 'directeur.sud@essai.test', video: false }),
    });
    expect(parAdmin.status).toBe(201);
  });
});
