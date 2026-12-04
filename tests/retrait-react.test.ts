import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { diagnosticEnJson } from '../src/analyse/json.js';

/**
 * Le moteur Humalis produit seul le web et le bureau. Les formes qui menaient ailleurs répondent par une erreur claire :
 * la forme JavaScript de « utiliser composant », « --moteur » autre que « humalis », « --composants », et un dossier
 * produit autrefois par l'ancien générateur.
 */
const PAGE = ['page "accueil" :', '    titre "Accueil"', '    Carte avec titre "Café"'];

describe('« utiliser composant … depuis "…" » : la forme JavaScript est refusée', () => {
  const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur');

  it('donne la ligne et propose « utiliser module » et la vue native', () => {
    const [erreur, ...autres] = erreurs(['utiliser composant "Carte" depuis "./composants/Carte"', '', ...PAGE].join('\n'));
    expect(autres).toEqual([]);
    expect(erreur.ligne).toBe(1);
    expect(erreur.message).toContain('utiliser module "Carte" depuis "./composants/Carte"');
    expect(erreur.message).toContain('sur apple');
    expect(erreur.message).toContain('sur android');
    expect(erreur.message).toContain('sur windows');
    expect(erreur.message).not.toMatch(/react/i);
  });

  it('même suivie de vues natives, et plus bas dans le fichier', () => {
    const source = ['# Une vitrine', '', 'utiliser composant "Carte" depuis "./Carte.jsx" sur apple "./natif/Carte.swift"', '', ...PAGE].join('\n');
    const [erreur] = erreurs(source);
    expect(erreur.ligne).toBe(3);
    expect(erreur.message).toContain('utiliser module "Carte" depuis "./Carte.jsx"');
  });

  it('a un code stable du catalogue', () => {
    const resultat = compiler(['utiliser composant "Carte" depuis "./Carte"', '', ...PAGE].join('\n'));
    const json = diagnosticEnJson(resultat.diagnostics.find((d) => d.gravite === 'erreur')!, 'essai.humalis');
    expect(json.code).toMatch(/^HUM-\d{4}$/);
  });

  it('« utiliser module » et la forme native restent acceptés', () => {
    expect(erreurs(['utiliser module "Carte" depuis "./modules/Carte.js"', '', ...PAGE].join('\n'))).toEqual([]);
    expect(erreurs(['utiliser module "Carte" depuis "./modules/Carte.js" sur apple "./natif/Carte.swift"', '', ...PAGE].join('\n'))).toEqual([]);
    expect(erreurs(['utiliser composant "Carte" sur apple "./natif/Carte.swift" et sur windows "./natif/Carte.cs"', '', ...PAGE].join('\n'))).toEqual([]);
  });
});

// La commande, construite une fois.
const construction = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-commande-'));
const COMMANDE = join(construction, 'cli.js');
const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-retrait-react-'));
const fichier = join(dossier, 'essai.humalis');

/** Lance la commande ; rend son code de sortie et tout ce qu'elle a écrit. */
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
const dependances = (sortie: string): string[] => {
  const paquet = JSON.parse(readFileSync(join(sortie, 'package.json'), 'utf8')) as { dependencies?: object; devDependencies?: object };
  return [...Object.keys(paquet.dependencies ?? {}), ...Object.keys(paquet.devDependencies ?? {})];
};

describe('la commande ne produit plus que le moteur Humalis', () => {
  beforeAll(() => {
    execFileSync('npx', ['tsc', '--outDir', construction], { stdio: 'pipe' });
    writeFileSync(join(construction, 'package.json'), '{"type":"module"}');
    writeFileSync(fichier, 'page "accueil" :\n    titre "Accueil"\n    texte "Bonjour"\n');
  }, 180_000);
  afterAll(() => {
    rmSync(construction, { recursive: true, force: true });
    rmSync(dossier, { recursive: true, force: true });
  });

  it('le site et l’application de bureau produits ne dépendent d’aucun paquet React', () => {
    expect(lancer(fichier, '--cible', 'web', '--sortie', join(dossier, 'web')).code).toBe(0);
    expect(existsSync(join(dossier, 'web', 'src', 'humalis', 'moteur.js'))).toBe(true);
    expect(dependances(join(dossier, 'web')).filter((nom) => /react/i.test(nom))).toEqual([]);
    expect(lancer(fichier, '--cible', 'desktop', '--sortie', join(dossier, 'bureau')).code).toBe(0);
    expect(dependances(join(dossier, 'bureau')).filter((nom) => /react/i.test(nom))).toEqual([]);
  });

  it('« --moteur humalis » est accepté, sans effet', () => {
    expect(lancer(fichier, '--cible', 'web', '--moteur', 'humalis', '--sortie', join(dossier, 'web-humalis')).code).toBe(0);
    expect(readdirSync(join(dossier, 'web-humalis')).sort()).toEqual(readdirSync(join(dossier, 'web')).sort());
    expect(readFileSync(join(dossier, 'web-humalis', 'index.html'), 'utf8')).toBe(readFileSync(join(dossier, 'web', 'index.html'), 'utf8'));
  });

  it('« --moteur react » est refusé sur le web et le bureau, sans rien écrire', () => {
    for (const cible of ['web', 'desktop']) {
      const sortie = join(dossier, `refus-${cible}`);
      const refus = lancer(fichier, '--cible', cible, '--moteur', 'react', '--sortie', sortie);
      expect(refus.code).toBe(2);
      expect(refus.texte).toContain('React a été retiré de Humalis');
      expect(refus.texte).toContain('--moteur react');
      expect(existsSync(sortie)).toBe(false);
    }
  });

  it('« "moteur": "react" » dans humalis.projet.json est refusé de même', () => {
    const projet = join(dossier, 'projet');
    mkdirSync(projet);
    writeFileSync(join(projet, 'site.humalis'), 'page "accueil" :\n    titre "Accueil"\n');
    writeFileSync(join(projet, 'humalis.projet.json'), '{ "moteur": "react" }\n');
    const refus = lancer(join(projet, 'site.humalis'), '--cible', 'web', '--sortie', join(projet, 'sortie'));
    expect(refus.code).toBe(2);
    expect(refus.texte).toContain('React a été retiré de Humalis');
    expect(refus.texte).toContain('humalis.projet.json');
    expect(existsSync(join(projet, 'sortie'))).toBe(false);
  });

  it('un moteur inconnu est refusé', () => {
    const refus = lancer(fichier, '--cible', 'web', '--moteur', 'autre', '--sortie', join(dossier, 'inconnu'));
    expect(refus.code).toBe(2);
    expect(refus.texte).toContain('« autre »');
  });

  it('« --composants » est refusé et renvoie vers --sortie', () => {
    const refus = lancer(fichier, '--cible', 'web', '--composants', join(dossier, 'composants'));
    expect(refus.code).toBe(2);
    expect(refus.texte).toContain('--composants');
    expect(refus.texte).toContain('--sortie');
    expect(refus.texte).not.toMatch(/Usage|humalis compile <fichier/);
    expect(existsSync(join(dossier, 'composants'))).toBe(false);
  });

  it('la forme JavaScript de « utiliser composant » arrête la commande avec sa ligne', () => {
    const source = join(dossier, 'composant.humalis');
    writeFileSync(source, ['utiliser composant "Carte" depuis "./Carte"', '', ...PAGE].join('\n') + '\n');
    const refus = lancer(source, '--cible', 'web', '--sortie', join(dossier, 'composant'));
    expect(refus.code).toBe(1);
    expect(refus.texte).toMatch(/[Ll]igne 1/);
    expect(refus.texte).toContain('utiliser module "Carte" depuis "./Carte"');
    expect(existsSync(join(dossier, 'composant'))).toBe(false);
  });
});
