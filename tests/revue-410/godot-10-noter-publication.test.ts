import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetGodot } from '../../src/cibles/godot/projet.js';

const godot = process.env.HUMALIS_GODOT ?? process.env.GODOT ?? 'godot';

describe('revue 4.1.0 — Godot, constat 10 : désactivation des traces de mise au point « noter » dans le jeu publié', () => {
  it('n’émet aucune trace « noter » dans un binaire publié (--export-release), tout en la conservant en mise au point', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-r410-g10-'));
    try {
      const r = compiler(`page "jeu" :
    titre "Jeu publié"
    variable jeton_interne = "JETON_MISE_AU_POINT_410"
    scene "monde" de 320 par 240 avec description "Jeu" :
        rectangle a 10, 10 de 20 par 20 avec couleur "#336699"

    quand la page se charge :
        noter jeton_interne
`);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const projet = genererProjetGodot(r.application!, { nom: 'jeu-publie', source: 'jeu.humalis' });
      for (const [chemin, contenu] of projet.fichiers) {
        const dest = join(dossier, chemin);
        mkdirSync(join(dest, '..'), { recursive: true });
        if (typeof contenu === 'string') writeFileSync(dest, contenu, 'utf8');
        else writeFileSync(dest, Buffer.from(contenu.base64, 'base64'));
      }

      const envJoueur = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_ENV'));

      // 1) Essai négatif : en mise au point (éditeur / --path), « noter » écrit bien sur stderr
      const dev = spawnSync(godot, ['--headless', '--path', dossier, '--quit-after', '5'], {
        encoding: 'utf8',
        env: envJoueur,
        timeout: 60_000,
      });
      expect(`${dev.stdout}\n${dev.stderr}`).toContain('JETON_MISE_AU_POINT_410');

      // 2) En version publiée (--export-release), le binaire livré aux joueurs ne doit jamais divulguer « noter »
      const zipSortie = join(dossier, 'exports/macos/jeu-publie.zip');
      mkdirSync(join(dossier, 'exports/macos'), { recursive: true });
      const imp = spawnSync(godot, ['--headless', '--path', dossier, '--import'], {
        encoding: 'utf8',
        env: envJoueur,
        timeout: 120_000,
      });
      expect(imp.status, `${imp.stdout}\n${imp.stderr}`).toBe(0);

      const exp = spawnSync(godot, ['--headless', '--path', dossier, '--export-release', 'macOS', zipSortie], {
        encoding: 'utf8',
        env: envJoueur,
        timeout: 180_000,
      });
      expect(exp.status, `${exp.stdout}\n${exp.stderr}`).toBe(0);

      const deplie = join(dossier, 'deplie');
      mkdirSync(deplie, { recursive: true });
      expect(spawnSync('ditto', ['-x', '-k', zipSortie, deplie]).status).toBe(0);
      const app = join(deplie, readdirSync(deplie).find((f) => f.endsWith('.app'))!);
      const binaire = join(app, 'Contents/MacOS', readdirSync(join(app, 'Contents/MacOS'))[0]!);

      const publie = spawnSync(binaire, ['--headless', '--quit-after', '5'], {
        cwd: deplie,
        encoding: 'utf8',
        env: envJoueur,
        timeout: 60_000,
      });
      expect(publie.status, `${publie.stdout}\n${publie.stderr}`).toBe(0);
      expect(`${publie.stdout}\n${publie.stderr}`).not.toContain('JETON_MISE_AU_POINT_410');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);
});
