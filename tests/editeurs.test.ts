import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MOTS_EN_TETE, OPTIONS, TOURNURES } from '../src/vocabulaire/coloration.js';
import { MOTS_CONTEXTUELS, MOTS_RESERVES, VARIANTES } from '../src/lexer/motsCles.js';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const lire = (chemin: string) => readFileSync(join(racine, chemin), 'utf8');

/** Les mots que colorent les éditeurs, calculés comme scripts/generer-mots.mjs depuis le vocabulaire. */
function motsAttendus() {
  const constantes = new Set(['vrai', 'faux']);
  const avecVariantes = (mots: string[]) => {
    const formes = new Set(mots);
    for (const [variante, canonique] of VARIANTES) if (formes.has(canonique)) formes.add(variante);
    return [...formes].sort();
  };
  const mots = {
    reserves: avecVariantes([...MOTS_RESERVES].filter((m) => !constantes.has(m))),
    contextuels: avecVariantes([...MOTS_CONTEXTUELS]),
    constantes: [...constantes].sort(),
  };
  const deja = new Set([...mots.reserves, ...mots.contextuels, ...mots.constantes]);
  return { ...mots, entetes: MOTS_EN_TETE.filter((m) => !deja.has(m)) };
}

describe('les extensions des autres éditeurs suivent le vocabulaire', () => {
  it('les mots lus à leur place viennent de la table, sans mot de liaison seul ni doublon', () => {
    for (const mot of ['route', 'donnee', 'fonction', 'optimiser', 'agent', 'transcrire', 'sequence']) expect(MOTS_EN_TETE).toContain(mot);
    for (const mot of ['le', 'de', 'a', 'rouge']) expect(MOTS_EN_TETE).not.toContain(mot);
    expect(TOURNURES).toContain('planifier emploi temps');
    expect(TOURNURES.every((t) => t.includes(' '))).toBe(true);
    expect(OPTIONS).toContain('couleur');
    for (const liste of [MOTS_EN_TETE, TOURNURES, OPTIONS]) {
      expect(new Set(liste).size).toBe(liste.length);
      expect(liste.every((m) => /^[a-z][a-z0-9_ ]*$/.test(m))).toBe(true);
    }
  });

  it('mots.json (Zed, Helix, Neovim, JetBrains) a les mots du compilateur', () => {
    expect(JSON.parse(lire('editeur/tree-sitter-humalis/mots.json'))).toEqual(motsAttendus());
  });

  it('le mode Emacs a les mêmes mots', () => {
    const mots = motsAttendus();
    const emacs = lire('editeur/emacs/humalis-mode.el');
    const liste = (nom: string) => [...(new RegExp(`\\(defconst ${nom}\\s+'\\(([^)]*)\\)\\)`).exec(emacs)?.[1] ?? '').matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(liste('humalis--mots-reserves')).toEqual(mots.reserves);
    expect(liste('humalis--mots-contextuels')).toEqual(mots.contextuels);
    expect(liste('humalis--constantes')).toEqual(mots.constantes);
    expect(liste('humalis--mots-en-tete')).toEqual(mots.entetes);
  });

  it('la grammaire de Sublime Text est à jour avec celle de VS Code', () => {
    execFileSync(process.execPath, [join(racine, 'editeur/sublime/generer.mjs'), '--verifier'], { stdio: 'pipe' });
    const syntaxe = lire('editeur/sublime/Humalis/Humalis.sublime-syntax');
    // Le format natif de Sublime Text (version 2), conseillé par les relecteurs de Package Control.
    expect(syntaxe.startsWith('%YAML 1.2\n---\n')).toBe(true);
    expect(syntaxe).toContain('\nversion: 2\n');
    expect(syntaxe).toContain("\nscope: 'source.humalis'\n");
    expect(syntaxe).toContain("\nfile_extensions:\n  - 'humalis'\n");
    expect(syntaxe).toMatch(/\ncontexts:\n {2}main:\n/);
    // Chaque règle de la grammaire de VS Code a son contexte, et chaque « include » vise un contexte qui existe.
    for (const nom of ['blocCode', 'blocStyle', 'tournures', 'tetes', 'options', 'milieu', 'commentaire', 'chaine', 'constante', 'reserve', 'contextuel', 'nombre', 'ponctuation']) {
      expect(syntaxe).toContain(`\n  ${nom}:\n`);
    }
    for (const [, cible] of syntaxe.matchAll(/- include: '([^']+)'/g)) {
      if (!cible!.startsWith('scope:')) expect(syntaxe).toContain(`\n  ${cible}:\n`);
    }
    // Sublime refuse les regards en arrière de longueur variable : il n'en reste aucun.
    expect(syntaxe).not.toMatch(/\(\?<=[^)]*[*+]/);
    // L'ancien format n'est plus livré.
    expect(existsSync(join(racine, 'editeur/sublime/Humalis/Humalis.tmLanguage'))).toBe(false);
  });

  it('la coloration de Sublime Text a ses essais (fichier syntax_test de Sublime)', () => {
    const essai = lire('editeur/sublime/Humalis/tests/syntax_test_humalis.humalis');
    expect(essai.startsWith('# SYNTAX TEST "Packages/Humalis/Humalis.sublime-syntax"\n')).toBe(true);
    // Au moins un essai pour les commentaires, les textes, les nombres, les mots réservés et les blocs de code et de style.
    for (const portee of ['comment.line', 'string.quoted.double', 'constant.numeric', 'keyword', 'string.unquoted', 'source.css.embedded']) {
      expect(essai).toContain(portee);
    }
  });

  it('Zed colore avec les requêtes de la grammaire tree-sitter', () => {
    expect(lire('editeur/zed/languages/humalis/highlights.scm')).toBe(lire('editeur/tree-sitter-humalis/queries/zed/highlights.scm'));
  });

  it('chaque éditeur lance « humalis editeur --stdio »', () => {
    expect(lire('editeur/neovim/humalis.lua')).toContain("cmd = { 'humalis', 'editeur', '--stdio' }");
    expect(lire('editeur/helix/languages.toml')).toContain('command = "humalis"\nargs = ["editeur", "--stdio"]');
    expect(lire('editeur/emacs/humalis-mode.el')).toContain(`'("humalis" "editeur" "--stdio")`);
    // Sublime : le serveur se déclare dans les réglages du module LSP, comme le montre le guide des éditeurs.
    expect(lire('editeur/README.md')).toContain('"command": ["humalis", "editeur", "--stdio"]');
    expect(lire('editeur/zed/src/lib.rs')).toContain('vec!["editeur".into(), "--stdio".into()]');
    expect(lire('editeur/jetbrains/src/main/kotlin/dev/humalis/intellij/HumalisServeur.kt')).toContain('"editeur", "--stdio"');
    expect(lire('editeur/visual-studio/Humalis.VisualStudio/HumalisServeur.cs')).toContain('editeur --stdio');
  });

  it('le réglage Helix nomme les requêtes de coloration qui existent (essai du 4 déc. : « queries/humalis/ » n’existait pas)', () => {
    const reglage = lire('editeur/helix/languages.toml');
    expect(reglage).toContain('tree-sitter-humalis/queries/helix/highlights.scm');
    expect(reglage).not.toContain('copier queries/humalis/');
    expect(lire('editeur/tree-sitter-humalis/queries/helix/highlights.scm').length).toBeGreaterThan(0);
  });

  it('les numéros de version des extensions se suivent', () => {
    const zed = /^version = "([^"]+)"/m.exec(lire('editeur/zed/extension.toml'))?.[1];
    expect(/^version = "([^"]+)"/m.exec(lire('editeur/zed/Cargo.toml'))?.[1]).toBe(zed);
    expect(/^version=(.+)$/m.exec(lire('editeur/jetbrains/gradle.properties'))?.[1]).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
