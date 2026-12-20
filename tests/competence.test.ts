import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compiler } from '../src/compilateur';

/*
 * La compétence livrée avec Humalis pour les assistants (format des compétences d'agents : un SKILL.md avec son
 * en-tête). Chaque exemple doit compiler, chaque commande citée doit exister, chaque lien doit mener à un fichier.
 */
const racine = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dossier = join(racine, 'competences', 'humalis');
const fichiers = (d: string): string[] =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(join(d, e.name)) : e.name.endsWith('.md') ? [join(d, e.name)] : []));

/** Les commandes de l'aide de `humalis` : le premier mot après « humalis » sur chaque ligne d'utilisation. */
function commandesDeLAide(): Set<string> {
  const cli = readFileSync(join(racine, 'src', 'cli.ts'), 'utf8');
  const aide = /const AIDE = `([\s\S]*?)`;/.exec(cli)?.[1] ?? '';
  return new Set([...aide.matchAll(/^\s+humalis (\S+)/gm)].map((m) => m[1]!));
}

describe('compétence pour les assistants', () => {
  it('existe, avec un en-tête valide', () => {
    const skill = join(dossier, 'SKILL.md');
    expect(existsSync(skill)).toBe(true);
    const texte = readFileSync(skill, 'utf8');
    const entete = /^---\n([\s\S]*?)\n---\n/.exec(texte)?.[1];
    expect(entete, 'en-tête entre deux lignes « --- »').toBeDefined();
    expect(entete).toMatch(/^name: humalis$/m);
    expect(entete).toMatch(/^description: .{40,1024}$/m);
    expect(entete).toMatch(/^license: /m);
  });

  it('compile chaque exemple Humalis sans erreur', () => {
    const blocs = fichiers(dossier).flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/```humalis\n([\s\S]*?)\n```/g)].map((m) => ({ f, code: m[1]! })));
    expect(blocs.length).toBeGreaterThan(2);
    for (const { f, code } of blocs) {
      const resultat = compiler(code);
      // La compétence demande de ne laisser aucun avertissement : ses exemples n'en ont pas non plus.
      expect(resultat.diagnostics.map((d) => `${d.gravite}, ligne ${d.ligne} : ${d.message}`), `${f}\n${code}`).toEqual([]);
      expect(resultat.application, `${f}\n${code}`).toBeDefined();
    }
  });

  it('ne cite que des commandes qui existent', () => {
    const connues = commandesDeLAide();
    expect(connues.has('verifier')).toBe(true);
    for (const f of fichiers(dossier)) {
      for (const m of readFileSync(f, 'utf8').matchAll(/`humalis ([a-z-]+)/g)) {
        expect(connues.has(m[1]!), `${f} : « humalis ${m[1]} » n'est pas dans l'aide`).toBe(true);
      }
    }
  });

  it('ne renvoie qu’à des fichiers qui existent', () => {
    for (const f of fichiers(dossier)) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\]\(([^)#:]+)(#[^)]*)?\)/g)) {
        expect(existsSync(resolve(dirname(f), m[1]!)), `${f} : lien ${m[1]}`).toBe(true);
      }
    }
  });
});
