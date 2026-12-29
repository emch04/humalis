/**
 * Les moteurs d'optimisation d'un serveur installé sur une autre machine que celle qui l'a compilé : OR-Tools s'installe là où
 * le serveur tourne, avec ses bibliothèques à côté de lui, et l'image Docker emporte tout ce que le serveur lit hors de « dist ».
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { preparerPaquetOrTools } from '../src/cibles/commun/optim-ortools-installer.js';
import { archiveOrToolsPlateforme } from '../src/cibles/commun/optim-ortools-natif.js';

const TOURNEES = `serveur "atelier" :
    donnee planning :
        nom : texte
        distance : nombre
    route "plannings" :
        connecte peut lire planning
        connecte peut modifier planning
        connecte peut faire "planifier" sur planning :
            calcul trajets = matrice [[0, 3, 4], [3, 0, 5], [4, 5, 0]]
            calcul plan = planifier tournees :
                depot 1
                distances trajets
                vehicules 1
            changer planning.distance par plan.distance_totale
`;
const SIMPLE = `serveur "boutique" :
    donnee note :
        nom : texte
    route "notes" :
        tout le monde peut lire note
`;

const dossiers: string[] = [];
const dossier = (): string => { const d = mkdtempSync(join(tmpdir(), 'humalis-moteurs-')); dossiers.push(d); return d; };
afterAll(() => { for (const d of dossiers) rmSync(d, { recursive: true, force: true }); });

const produire = (source: string): Map<string, string> => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetServeur(application!.serveurs[0]!, { nom: application!.serveurs[0]!.nom, source: 'essai.humalis' });
};

describe('un serveur qui planifie des tournées, installé ailleurs', () => {
  it('le projet emporte les sources de l’enveloppe et la commande « npm run ortools »', () => {
    const fichiers = produire(TOURNEES);
    for (const nom of ['humalis-ortools.h', 'humalis-ortools.cpp', 'humalis-ortools-cli.cpp']) expect(fichiers.has(`optim/ortools-sources/${nom}`), nom).toBe(true);
    expect(fichiers.has('scripts/installer-ortools.mjs')).toBe(true);
    expect(JSON.parse(fichiers.get('package.json')!).scripts.ortools).toBe('node scripts/installer-ortools.mjs');
    expect(fichiers.get('.gitignore')).toContain('optim/ortools/');
    expect(fichiers.get('LISEZMOI.md')).toContain('npm run ortools');
    expect(fichiers.get('src/demarrer.ts')).toContain('verifierOrToolsServeur');
  });

  it('un serveur sans optimisation ne reçoit rien de tout cela', () => {
    const fichiers = produire(SIMPLE);
    expect([...fichiers.keys()].filter((f) => /ortools|^optim/.test(f))).toEqual([]);
    expect(JSON.parse(fichiers.get('package.json')!).scripts.ortools).toBeUndefined();
    expect(fichiers.get('LISEZMOI.md')).not.toContain('ortools');
    expect(fichiers.get('src/demarrer.ts')).not.toContain('OrTools');
    expect(fichiers.get('deploiement/Dockerfile')).not.toContain('g++');
  });

  it('l’image Docker installe OR-Tools pour elle-même et emporte ce que le serveur lit hors de « dist »', () => {
    const docker = produire(TOURNEES).get('deploiement/Dockerfile')!;
    expect(docker).toContain('npm run ortools');
    expect(docker).toContain('COPY --from=construction /app/optim ./optim');
    expect(docker.indexOf('npm run ortools')).toBeLessThan(docker.indexOf('COPY --from=construction'));
  });

  it('l’image ne reçoit ni secrets, ni paquets de la machine qui l’envoie', () => {
    const ignores = produire(SIMPLE).get('.dockerignore')!.split('\n');
    for (const nom of ['node_modules', 'dist', '.env', 'sauvegardes', 'optim/ortools']) expect(ignores, nom).toContain(nom);
  });

  it('sur PC, l’archive Linux est celle qui tourne aussi sur les systèmes plus anciens', () => {
    expect(archiveOrToolsPlateforme('linux', 'x64')!.nomArchive).toContain('AlmaLinux-8.10');
    expect(archiveOrToolsPlateforme('linux', 'arm64')!.nomArchive).toContain('AlmaLinux-8.10');
  });
});

const jouable = archiveOrToolsPlateforme() !== undefined && spawnSync(process.platform === 'darwin' ? 'clang++' : 'c++', ['--version']).status === 0;
describe.skipIf(!jouable)('OR-Tools installé pour de vrai', () => {
  const REQUETE = JSON.stringify({ genre: 'inconnu' });
  it('le paquet marche déplacé, sans le cache qui l’a construit', () => {
    const paquet = preparerPaquetOrTools();
    const ailleurs = join(dossier(), 'copie');
    cpSync(paquet, ailleurs, { recursive: true });
    const programme = join(ailleurs, 'humalis-ortools-cli');
    expect(readdirSync(join(ailleurs, 'lib')).length).toBeGreaterThan(10);
    const liens = process.platform === 'darwin' ? execFileSync('otool', ['-l', programme], { encoding: 'utf8' }) : execFileSync('readelf', ['-d', programme], { encoding: 'utf8' });
    expect(liens).toContain(process.platform === 'darwin' ? '@loader_path/lib' : '$ORIGIN/lib');
    expect(liens).not.toContain(dirname(paquet));
    const r = spawnSync(programme, [], { input: REQUETE, encoding: 'utf8', env: {} });
    expect(JSON.parse(r.stdout).erreur).toContain('OR-Tools');
  }, 600_000);

  it('le serveur trouve le programme de sa machine ; sans lui, il le dit et répond 503', async () => {
    preparerPaquetOrTools();
    const d = dossier();
    const fichiers = produire(TOURNEES);
    for (const [chemin, contenu] of fichiers) {
      if (!/^(optim\/|scripts\/installer|src\/humalis\/optim)/.test(chemin)) continue;
      mkdirSync(dirname(join(d, chemin)), { recursive: true });
      writeFileSync(join(d, chemin), contenu);
    }
    const vide = join(d, 'cache-vide');
    const interroger = (): { message: string | null; statut: number | null } => {
      const essai = `const m = await import(${JSON.stringify(pathToFileURL(join(d, 'src/humalis/optim.mjs')).href)});
        const message = await m.verifierOrToolsServeur();
        let statut = null; try { await m.appelerOrToolsServeur({ genre: 'inconnu' }, 2); } catch (e) { statut = e.statut ?? 0; }
        console.log(JSON.stringify({ message, statut }));`;
      return JSON.parse(execFileSync('node', ['--input-type=module', '-e', essai], { cwd: d, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: vide, HUMALIS_CACHE: vide } }));
    };
    const avant = interroger();
    expect(avant.message).toContain('npm run ortools');
    expect(avant.statut).toBe(503);

    execFileSync('node', ['scripts/installer-ortools.mjs'], { cwd: d, stdio: 'pipe' });
    const cle = `${process.platform}-${process.arch}`;
    expect(existsSync(join(d, 'optim/ortools', cle, 'humalis-ortools-cli'))).toBe(true);
    expect(interroger()).toEqual({ message: null, statut: 0 });

    // Le programme d'une autre machine ne se lance pas : même message, au lieu d'une erreur à la première demande.
    writeFileSync(join(d, 'optim/ortools', cle, 'humalis-ortools-cli'), 'pas un programme de cette machine');
    chmodSync(join(d, 'optim/ortools', cle, 'humalis-ortools-cli'), 0o755);
    expect(interroger().message).toContain('npm run ortools');
  }, 600_000);
});
