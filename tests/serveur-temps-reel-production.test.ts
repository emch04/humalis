import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { fichiersEntree } from '../src/cibles/serveur/entree.js';
import { installerSiBesoin, dossierDEssai } from './aide-installation.js';

/**
 * Le temps réel d'un projet en services, rejoué de bout en bout comme en production (vérifications d'avant la revue de
 * la 4.0.0, 3 décembre 2026) : chaque service lancé par « npm start » avec NODE_ENV=production, derrière le relais
 * « entree » lancé par « npm start » lui aussi. La liste en direct, le websocket, la discussion, le jeton de réunion et
 * le salon sont joués sur chaque service, puis par la seule adresse du relais, celle que les pages et les applications
 * connaissent. Ce chemin n'avait jamais été parcouru par le relais.
 *
 * En mémoire. HUMALIS_ESSAI_POSTGRES=postgres://… rejoue en plus le tout sur PostgreSQL (une base par service : les
 * annonces en direct passent alors par la base).
 */
const POSTGRES = process.env.HUMALIS_ESSAI_POSTGRES;
const suffixe = `_${process.pid}_${Date.now()}`;

type Gestes = Record<string, unknown> & { reunion?: Record<string, unknown>; salonGardes?: Record<string, number> };
type Releve = { production?: Record<string, boolean>; service: Gestes; relais: Gestes; erreur?: string };

/** Le scénario demande ses ports au système et attend la ligne « prêt » de chaque processus (tests/aide-ports.ts). */
function jouer(dossier: string, env: Record<string, string> = {}): Releve {
  let sortie: string;
  try {
    sortie = execFileSync('node', [new URL('./serveur-temps-reel-production.mjs', import.meta.url).pathname, dossier], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ...env }, timeout: 240_000 });
  } catch (erreur) {
    const releve = JSON.parse(String((erreur as { stdout?: unknown }).stdout ?? '').trim().split('\n').at(-1) || '{}') as Releve;
    throw new Error(String(releve.erreur ?? (erreur as { stderr?: unknown }).stderr ?? erreur));
  }
  return JSON.parse(sortie.trim().split('\n').at(-1)!) as Releve;
}

/** Les bases PostgreSQL de l'essai : créées avant, effacées après. */
function bases(dossier: string, faire: 'creer' | 'effacer'): void {
  if (!POSTGRES) return;
  const noms = ['comptes', 'notes'].map((n) => 'tempsreel_' + n + suffixe);
  const requetes = faire === 'creer' ? noms.map((n) => `CREATE DATABASE ${n}`) : noms.map((n) => `DROP DATABASE IF EXISTS ${n} WITH (FORCE)`);
  const code = `import pg from 'pg'; const c = new pg.Client({ connectionString: ${JSON.stringify(POSTGRES)} }); await c.connect();
for (const q of ${JSON.stringify(requetes)}) await c.query(q).catch(() => undefined);
await c.end();`;
  execFileSync('node', ['--input-type=module', '-e', code], { cwd: join(dossier, 'comptes'), stdio: 'pipe' });
}

const ATTENDU_PAR_ADRESSE = (r: Gestes) => {
  expect(r.connexion, 'la connexion').toBe(true);
  // La liste lue en direct.
  expect(r.notesEcoute).toBe(200);
  expect(r.noteCreee).toBe(201);
  expect(r.noteAnnoncee, 'la création de la note est annoncée en direct').toBe(true);
  // Le websocket.
  expect(r.echoOuvert).toBe(true);
  expect(r.echo).toBe('écho : bonjour');
  // La discussion : la seconde session est prévenue, et lit le message.
  expect(r.discussionEcoute).toBe(200);
  expect(r.messageEnvoye).toBe(201);
  expect(r.messageAnnonce, 'le message est annoncé en direct').toBe(true);
  expect(r.conversations).toBe(200);
  expect(String(r.dernierMessage)).toMatch(/^bonjour /);
  // Le jeton de réunion : la clé et le secret du serveur de réunions du .env, la seule salle demandée, une durée courte.
  expect(r.salleJeton).toBe(201);
  expect(r.reunion).toMatchObject({ adresse: 'wss://reunions.essai.test', signe: true, cle: 'cle-reunions-essai', rejoindre: true });
  // Le nom de la salle chez le serveur de réunions est tiré du nom et du programme, jamais choisi par la personne.
  expect(String(r.reunion?.salle)).toMatch(/^salle-[0-9a-f]{16,}$/);
  expect(Number(r.reunion?.duree)).toBeLessThanOrEqual(600);
  expect(r.salleSansSession).toBe(401);
  // Le salon (ses gardes d'origine : l'essai suivant).
  expect(r.salonGardes?.sansOrigine).toBe(101);
  expect(r.salonGardes?.inconnu).toBe(404);
  expect(r.salonOuvert).toBe(true);
  expect(r.salonMemeCode).toBe(true);
  expect(r.bienvenue).toBe(true);
  expect(r.etatVuParB).toBe(true);
  expect(r.salonPlein).toBeTruthy();
};

describe.each([['en mémoire', false], ...(POSTGRES ? [['sur PostgreSQL', true] as const] : [])] as const)('le temps réel en production, %s, sur chaque service puis par le relais « entree »', (_nom, surPostgres) => {
  const dossier = dossierDEssai('humalis-temps-reel-production');
  let r: Releve;

  beforeAll(() => {
    const { application, diagnostics } = compiler(readFileSync(new URL('./serveur-temps-reel-production.humalis', import.meta.url), 'utf8'));
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const serveurs = application!.serveurs;
    for (const s of serveurs) {
      const ici = join(dossier, s.nom);
      for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(ici, sous), { recursive: true, force: true });
      for (const [chemin, contenu] of genererProjetServeur(s, { nom: s.nom, source: 'projet.humalis' })) {
        mkdirSync(dirname(join(ici, chemin)), { recursive: true });
        writeFileSync(join(ici, chemin), contenu);
      }
    }
    for (const [chemin, contenu] of fichiersEntree(serveurs)) {
      mkdirSync(dirname(join(dossier, 'entree', chemin)), { recursive: true });
      writeFileSync(join(dossier, 'entree', chemin), contenu);
    }
    // Les deux services ont les mêmes paquets : une installation, partagée. Chacun est construit comme le LISEZMOI le dit.
    installerSiBesoin(join(dossier, 'comptes'));
    if (!existsSync(join(dossier, 'notes', 'node_modules'))) symlinkSync(join(dossier, 'comptes', 'node_modules'), join(dossier, 'notes', 'node_modules'));
    for (const s of serveurs) execFileSync('npm', ['run', 'build', '--silent'], { cwd: join(dossier, s.nom), stdio: 'pipe' });
    if (surPostgres) bases(dossier, 'creer');
    r = jouer(dossier, surPostgres ? { BASE: POSTGRES!.replace(/\/[^/?]*(\?|$)/, '/{nom}$1'), SUFFIXE: suffixe } : {});
  }, 900_000);

  afterAll(() => {
    if (surPostgres) bases(dossier, 'effacer');
  });

  it('chaque service, lancé par « npm start » en production, sert tout le temps réel', () => {
    ATTENDU_PAR_ADRESSE(r.service);
  });

  it('par la seule adresse du relais « entree », tout le temps réel passe aussi : liste en direct, websocket, discussion, réunion, salon', () => {
    ATTENDU_PAR_ADRESSE(r.relais);
  });

  // Vérifications d'avant la revue 4.0.0 : le relais réécrit « Host » (l'adresse du service), et le service comparait
  // l'origine de la page à cet hôte-là. Une page servie par le relais lui-même (même origine) était refusée (403).
  it('une page servie à l’adresse demandée ouvre le salon, sur le service comme par le relais ; une page d’un autre site, jamais', () => {
    for (const [ou, gestes] of [['service', r.service], ['relais', r.relais]] as const) {
      expect(gestes.salonGardes, ou).toEqual({ sansOrigine: 101, memeOrigine: 101, autreSite: 403, inconnu: 404 });
    }
  });

  it('par le relais, un « X-Forwarded-Host » écrit par le client ne fait pas passer une page d’un autre site', () => {
    expect(r.relais.salonHoteInvente).toBe(403);
    expect(r.relais.salonHoteInventeAutre).toBe(403);
  });
});
