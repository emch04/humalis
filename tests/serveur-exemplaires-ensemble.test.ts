import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

/**
 * Quatre exemplaires du même serveur, lancés à la même seconde sur une base neuve : la première mise en ligne derrière un répartiteur.
 * Tous démarrent, un seul crée l'administrateur, et chacun lit ce que les autres ont écrit. Le vrai serveur produit, plusieurs fois de
 * suite : deux créations de table au même instant ne se croisent pas à chaque essai.
 */
const POSTGRES = process.env.HUMALIS_ESSAI_POSTGRES ?? 'postgres://localhost:5432/postgres';
const avecPostgres = spawnSync('psql', ['-X', '-q', '-t', '-A', '-c', 'SELECT 1', POSTGRES], { encoding: 'utf8' }).status === 0;
const BASES = [['PostgreSQL', avecPostgres ? POSTGRES : undefined], ['MySQL', process.env.HUMALIS_ESSAI_MYSQL], ['MariaDB', process.env.HUMALIS_ESSAI_MARIADB]] as const;

const SOURCE = `serveur "ateliers" :
    double authentification
    donnee trace :
        quoi : texte
    donnee atelier :
        nom : texte unique
        lieu : texte
    donnee avis :
        note : nombre
    journal scelle action :
        "atelier.creation" donne "Atelier {nom} créé"
        seul admin peut lire action
    route "ateliers" :
        connecte peut creer atelier
        connecte peut lire atelier
        quand atelier est cree :
            creer trace avec quoi = atelier.nom
            creer action avec type = "atelier.creation" et nom = atelier.nom
    route "avis" :
        connecte peut creer avis
        connecte peut lire avis
    toutes les heures :
        creer trace avec quoi = "heure"

page "accueil" :
    titre "A"
`;

const LANCEUR = String.raw`
import { spawn } from 'node:child_process';
import { attendrePret, portsLibres } from './aide-ports.ts';
const ADMIN = process.env.ADRESSE_ADMIN, enPg = /^postgres/.test(ADMIN), tours = [];
const ouvrir = async (adresse) => { if (enPg) { const pg = (await import('pg')).default; const p = new pg.Pool({ connectionString: adresse, max: 2 }); p.on('error', () => {}); return { q: async (t) => (await p.query(t)).rows, fin: () => p.end() }; }
  const m = (await import('mysql2/promise')).default; const c = await m.createConnection(adresse.replace(/^mariadb:/, 'mysql:')); return { q: async (t) => (await c.query(t))[0], fin: () => c.end() }; };
const admin = await ouvrir(ADMIN);
for (let tour = 0; tour < Number(process.argv[2]); tour++) {
  const nom = 'humalis_essai_ensemble_' + process.pid + '_' + tour, adresse = new URL(ADMIN); adresse.pathname = '/' + nom;
  await admin.q('CREATE DATABASE ' + nom);
  const ports = await portsLibres(4), sorties = ports.map(() => ''), enfants = ports.map((port, i) => { const e = spawn('node', ['dist/src/demarrer.js'], { stdio: 'pipe', env: { ...process.env, HUMALIS_BASE: '', DATABASE_URL: adresse.href, PORT: String(port), JWT_SECRET: 'x'.repeat(40), HUMALIS_LIMITE_API: '100000', HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: 'Essai-Solide-2026!' } }); for (const f of [e.stdout, e.stderr]) f.on('data', (d) => (sorties[i] += d)); return e; });
  const prets = await Promise.all(enfants.map((e, i) => attendrePret(e, 'exemplaire ' + i, 60_000).then(() => true, () => false)));
  const q = async (i, m, chemin, corps, jeton) => { const x = await fetch('http://127.0.0.1:' + ports[i] + chemin, { method: m, headers: { 'content-type': 'application/json', 'x-humalis-mobile': '1', ...(jeton ? { authorization: 'Bearer ' + jeton } : {}) }, ...(corps ? { body: JSON.stringify(corps) } : {}) }).catch(() => null); return { statut: x?.status ?? 0, corps: await x?.json().catch(() => null) }; };
  const vivants = [0, 1, 2, 3].filter((i) => prets[i]);
  // La première requête crée les tables qui restent : les quatre la reçoivent ensemble.
  const jetons = await Promise.all(vivants.map(async (i) => (await q(i, 'POST', '/auth/login', { email: 'admin@essai.test', password: 'Essai-Solide-2026!' })).corps?.data?.token));
  const crees = await Promise.all(vivants.map((i, n) => q(i, 'POST', '/api/ateliers', { nom: 'Atelier ' + i, lieu: 'ici' }, jetons[n]).then((x) => x.statut)));
  const lus = await Promise.all(vivants.map((i, n) => q(i, 'GET', '/api/ateliers', undefined, jetons[n]).then((x) => x.corps?.length ?? x.corps?.data?.length ?? -1)));
  const base = await ouvrir(adresse.href), comptes = Number((await base.q('SELECT count(*) AS n FROM astratra_users'))[0].n); await base.fin();
  tours.push({ prets, crees, lus, comptes, pannes: sorties.map((s) => s.split('\n').filter((l) => /duplicate|deadlock|already exists|erreur|error/i.test(l) && !/astratra-security-audit/.test(l)).slice(0, 3).join(' / ').slice(0, 300)).filter(Boolean) });
  await Promise.all(enfants.map((e) => new Promise((ok) => { if (e.exitCode !== null) return ok(); e.once('exit', ok); e.kill('SIGTERM'); setTimeout(() => e.kill('SIGKILL'), 5000).unref(); })));
  await admin.q('DROP DATABASE ' + nom).catch(() => {});
}
await admin.fin(); console.log('RESULTAT' + JSON.stringify(tours)); process.exit(0);
`;

describe('quatre exemplaires lancés ensemble sur une base neuve', () => {
  let dossier = '';
  beforeAll(() => {
    if (!BASES.some(([, adresse]) => adresse)) return;
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    dossier = dossierDEssai('humalis-exemplaires-ensemble');
    for (const d of ['src', 'dist']) rmSync(join(dossier, d), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'ateliers', source: 'a.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'lancer.mjs'), LANCEUR);
    copyFileSync(new URL('./aide-ports.ts', import.meta.url), join(dossier, 'aide-ports.ts'));
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
  }, 300_000);
  for (const [nom, adresse] of BASES) {
    it.skipIf(!adresse)(nom, async () => {
      const { stdout } = await promisify(execFile)('node', ['lancer.mjs', process.env.HUMALIS_ESSAI_TOURS ?? '3'], { cwd: dossier, encoding: 'utf8', timeout: 240_000, maxBuffer: 1e8, env: { ...process.env, ADRESSE_ADMIN: adresse } });
      const tours = JSON.parse(stdout.slice(stdout.lastIndexOf('RESULTAT') + 8)) as unknown[];
      for (const tour of tours) expect(tour).toEqual({ prets: [true, true, true, true], crees: [201, 201, 201, 201], lus: [4, 4, 4, 4], comptes: 1, pannes: [] });
    }, 300_000);
  }
});
