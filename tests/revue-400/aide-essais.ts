import { expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { fichiersEntree } from '../../src/cibles/serveur/entree.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';

/**
 * Revue de sécurité de la 4.0.0, zone 1 (le serveur produit). Chaque essai produit un vrai serveur, le construit, et
 * lance un scénario (.mjs) qui le démarre comme « npm start » en production et l'attaque par le réseau. L'essai dit ce
 * que le serveur doit faire ; le relevé du scénario dit ce qu'il fait.
 */
export type Releve = Record<string, unknown>;

/** Les fichiers d'un serveur produit, écrits dans son dossier (les anciens d'abord retirés). */
function ecrire(dossier: string, fichiers: Iterable<[string, string]>): void {
  for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
  for (const [chemin, contenu] of fichiers) {
    mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
}

/** Produit et construit le serveur d'un programme (le texte, ou un fichier voisin) ; rend son dossier. */
export function preparerServeur(programme: string, nom: string): string {
  const source = programme.includes('\n') ? programme : readFileSync(new URL(programme, import.meta.url), 'utf8');
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const dossier = dossierDEssai('humalis-revue-400-' + nom);
  const serveur = application!.serveurs[0]!;
  ecrire(dossier, genererProjetServeur(serveur, { nom: serveur.nom, source: 'programme.humalis' }));
  installerSiBesoin(dossier);
  execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
  return dossier;
}

/** Produit et construit les services d'un programme « en services » et leur relais « entree » ; rend leur dossier commun. */
export function preparerServices(programme: string, nom: string): { racine: string; noms: string[] } {
  const { application, diagnostics } = compiler(readFileSync(new URL(programme, import.meta.url), 'utf8'));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const racine = dossierDEssai('humalis-revue-400-' + nom);
  const serveurs = application!.serveurs;
  for (const s of serveurs) ecrire(join(racine, s.nom), genererProjetServeur(s, { nom: s.nom, source: 'programme.humalis' }));
  for (const [chemin, contenu] of fichiersEntree(serveurs)) {
    mkdirSync(dirname(join(racine, 'entree', chemin)), { recursive: true });
    writeFileSync(join(racine, 'entree', chemin), contenu);
  }
  // Les services ont les mêmes paquets : une installation, partagée.
  const premier = serveurs[0]!.nom;
  installerSiBesoin(join(racine, premier));
  for (const s of serveurs.slice(1)) if (!existsSync(join(racine, s.nom, 'node_modules'))) symlinkSync(join(racine, premier, 'node_modules'), join(racine, s.nom, 'node_modules'));
  for (const s of serveurs) execFileSync('npx', ['tsc'], { cwd: join(racine, s.nom), stdio: 'pipe' });
  return { racine, noms: serveurs.map((s) => s.nom) };
}

/** Lance un scénario et rend son relevé : la dernière ligne qu'il écrit. */
export function jouer(scenario: string, arguments_: string[], env: Record<string, string> = {}): Releve {
  let sortie: string;
  try {
    sortie = execFileSync('node', [new URL(scenario, import.meta.url).pathname, ...arguments_], { encoding: 'utf8', stdio: 'pipe', env: { ...process.env, ...env } });
  } catch (erreur) {
    throw new Error(String((erreur as { stderr?: unknown }).stderr || (erreur as { stdout?: unknown }).stdout || erreur).slice(-3000));
  }
  return JSON.parse(sortie.trim().split('\n').at(-1)!) as Releve;
}
