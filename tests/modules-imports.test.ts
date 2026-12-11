import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { importsRelatifs } from '../src/cibles/web/modules.js';

/**
 * Un module JavaScript (« utiliser module ») peut importer ses propres fichiers voisins : un élément personnalisé, une
 * aide, sa feuille de style. La commande les recopie avec lui, sans rien laisser sortir du dossier du module.
 */

describe('les imports relatifs d’un module', () => {
  it('sont lus dans les imports statiques, nus et dynamiques, pas les paquets', () => {
    const code = [
      "import './mon-badge.js';",
      "import { aide } from './aides/aide.js';",
      "import * as THREE from 'three';",
      "export { x } from '../haut.js';",
      "const m = await import('./tardif.js');",
      "import style from './style.css';",
    ].join('\n');
    expect(importsRelatifs(code)).toEqual(['../haut.js', './aides/aide.js', './mon-badge.js', './style.css', './tardif.js']);
  });
});

const construction = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-commande-'));
const COMMANDE = join(construction, 'cli.js');
const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-modules-imports-'));

const lancer = (...options: string[]): { code: number; texte: string } => {
  const ligne = ['node', COMMANDE, 'compile', ...options].map((m) => `'${m}'`).join(' ');
  try {
    return { code: 0, texte: execFileSync('sh', ['-c', `${ligne} 2>&1`], { encoding: 'utf8' }) };
  } catch (erreur) {
    const e = erreur as { status?: number; stdout?: string };
    if (e.status === undefined) throw erreur;
    return { code: e.status, texte: String(e.stdout ?? '') };
  }
};

/** Un projet : le fichier Humalis, et les fichiers donnés sous modules/. */
function projet(nom: string, fichiers: Record<string, string>): string {
  const ici = join(dossier, nom);
  for (const [chemin, contenu] of Object.entries(fichiers)) {
    mkdirSync(join(ici, chemin, '..'), { recursive: true });
    writeFileSync(join(ici, chemin), contenu);
  }
  writeFileSync(join(ici, 'site.humalis'), ['utiliser module "Badge" depuis "./modules/badge.js"', '', 'page "accueil" :', '    titre "Accueil"', '    Badge avec etiquette "Nouveau"', ''].join('\n'));
  return join(ici, 'site.humalis');
}

const BADGE = "import './mon-badge.js';\nimport { libelle } from './aides/libelle.js';\nexport default function Badge(element, p) { element.append(libelle(p.etiquette)); }\n";

describe('la commande recopie les fichiers voisins d’un module', () => {
  beforeAll(() => {
    execFileSync('npx', ['tsc', '--outDir', construction], { stdio: 'pipe' });
    writeFileSync(join(construction, 'package.json'), '{"type":"module"}');
  }, 180_000);
  afterAll(() => {
    rmSync(construction, { recursive: true, force: true });
    rmSync(dossier, { recursive: true, force: true });
  });

  it('sur le web et le bureau, à côté du module, avec leurs propres imports et leurs paquets', () => {
    const source = projet('voisins', {
      'modules/badge.js': BADGE,
      'modules/mon-badge.js': "customElements.define('mon-badge', class extends HTMLElement {});\n",
      'modules/aides/libelle.js': "import { gsap } from 'gsap';\nimport Lenis from 'lenis';\nimport './libelle.css';\nexport const libelle = (t) => t;\n",
      'modules/aides/libelle.css': 'mon-badge { color: teal; }\n',
    });
    for (const cible of ['web', 'desktop']) {
      const sortie = join(dossier, `voisins-${cible}`);
      const r = lancer(source, '--cible', cible, '--sortie', sortie);
      expect(r.code, r.texte).toBe(0);
      const racine = join(sortie, 'src', 'externes');
      expect(readFileSync(join(racine, 'badge.js'), 'utf8')).toBe(BADGE);
      expect(existsSync(join(racine, 'mon-badge.js'))).toBe(true);
      expect(existsSync(join(racine, 'aides', 'libelle.js'))).toBe(true);
      expect(readFileSync(join(racine, 'aides', 'libelle.css'), 'utf8')).toContain('teal');
      // Le paquet importé par un fichier voisin entre dans le package.json, avec sa version (sur le bureau, Vite
      // l'emballe : il est parmi les devDependencies).
      const paquet = JSON.parse(readFileSync(join(sortie, 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
      expect(paquet[cible === 'web' ? 'dependencies' : 'devDependencies']?.gsap).toBe('3.15.1');
      expect(paquet[cible === 'web' ? 'dependencies' : 'devDependencies']?.lenis).toBe('1.3.30');
    }
  });

  it('un fichier voisin introuvable arrête la commande, avec la ligne du module', () => {
    const source = projet('introuvable', { 'modules/badge.js': BADGE, 'modules/mon-badge.js': '' });
    const r = lancer(source, '--cible', 'web', '--sortie', join(dossier, 'introuvable-web'));
    expect(r.code).toBe(1);
    expect(r.texte).toMatch(/[Ll]igne 1/);
    expect(r.texte).toContain('./aides/libelle.js');
    expect(r.texte).toContain('introuvable');
    expect(existsSync(join(dossier, 'introuvable-web'))).toBe(false);
  });

  it('un import qui sort du dossier du module est refusé (rien d’autre du disque n’est recopié)', () => {
    const source = projet('dehors', { 'modules/badge.js': "import '../secret.js';\nexport default function Badge() {}\n", 'secret.js': 'export const cle = 1;\n' });
    const r = lancer(source, '--cible', 'web', '--sortie', join(dossier, 'dehors-web'));
    expect(r.code).toBe(1);
    expect(r.texte).toContain('../secret.js');
    expect(r.texte).toMatch(/dossier du module/);
    expect(existsSync(join(dossier, 'dehors-web'))).toBe(false);
  });

  it('un fichier voisin qui n’est pas du texte (image, police) est refusé avec la marche à suivre', () => {
    const source = projet('image', { 'modules/badge.js': "import logo from './logo.png';\nexport default function Badge() {}\n", 'modules/logo.png': 'x' });
    const r = lancer(source, '--cible', 'web', '--sortie', join(dossier, 'image-web'));
    expect(r.code).toBe(1);
    expect(r.texte).toContain('./logo.png');
    expect(existsSync(join(dossier, 'image-web'))).toBe(false);
  });
});
