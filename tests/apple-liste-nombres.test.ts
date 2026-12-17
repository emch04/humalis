import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * « pour chaque j dans [0, 3, 7] » : Swift lisait une liste d'entiers, et « j » ne convenait ni à une fonction qui attend un
 * nombre, ni à « rendre j ». L'application ne se construisait pas.
 */
const SOURCE = programme(
  'fonction double_de avec n (nombre) rend nombre :', '>rendre n * 2', '',
  'fonction premier_grand avec seuil (nombre) rend nombre :', '>pour chaque j dans [0, 3, 7, 14] :', '>>si j est superieur a seuil :', '>>>rendre j', '>rendre -1', '',
  'fonction somme_de avec depart (nombre) rend nombre :', '>variable total = depart', '>pour chaque rangee dans [[1, 2], [3]] :', '>>pour chaque n dans rangee :', '>>>changer total par total + double_de(n)', '>rendre total', '',
  'fonction virgule rend nombre :', '>variable total = 0', '>pour chaque n dans [1, 2.5, -3] :', '>>changer total par total + n', '>rendre total', '',
  'page "accueil" :', '>titre "Essai"', '>pour chaque j dans [0, 3, 7, 14] :', '>>texte "{double_de(j)}"',
);

describe('Apple : une liste de nombres écrite dans « pour chaque »', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis' });
  const lire = (motif: RegExp) => String([...fichiers].find(([n]) => motif.test(n))![1]);
  it('compile sans erreur', () => expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));
  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('exécuté : dans une fonction, dans une liste de listes, et dans la page', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-liste-nombres-'));
    const liste = /enumererHumalis\((\[.*?\]), boucle/.exec(lire(/PageAccueil\.swift$/))![1];
    try {
      writeFileSync(join(d, 'Fonctions.swift'), lire(/\/Fonctions\.swift$/).replace('import SwiftUI', '').replace(/^\s*#sourceLocation.*\n/gm, '').replaceAll('@MainActor ', ''));
      writeFileSync(join(d, 'main.swift'), `func suite<T>(_ l: [T]) -> [T] { l }\nprint(premierGrand(seuil: 5), premierGrand(seuil: 20), sommeDe(depart: 1), virgule())\nprint(suite(${liste}).map { j in doubleDe(n: j) })\n`);
      const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), 'Fonctions.swift', 'main.swift', '-o', 'essai'], { cwd: d, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      expect(spawnSync(join(d, 'essai'), { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(['7.0 -1.0 13.0 0.5', '[0.0, 6.0, 14.0, 28.0]']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});
