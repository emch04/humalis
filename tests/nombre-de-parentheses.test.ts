import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { erreurs, programme } from './analyse/aide.js';

// « nombre de (cles de d) » : « nombre de » suivi d'une valeur entre parenthèses, et non l'appel d'une fonction « nombre ».

const corps = (ligne: string) => analyserSyntaxe(analyser(programme('programme :', '>variable d = dictionnaire vide', `>${ligne}`))).programme!.corps[1];

describe('« nombre de » suivi de parenthèses', () => {
  it('se lit comme un compte, pas comme un appel', () => {
    expect(corps('afficher nombre de (cles de d)')).toMatchObject({ arguments: [{ type: 'Compte', liste: { type: 'OperationGeneraliste', operation: 'cles' } }] });
    expect(corps('calcul n = (nombre de (cles de d)) + 1')).toMatchObject({ valeur: { type: 'Calcul', gauche: { type: 'Compte' } } });
    expect(corps('afficher 1 + nombre de (cles de d)')).toMatchObject({ arguments: [{ type: 'Calcul', droite: { type: 'Compte' } }] });
    // Sans « de », c'est toujours l'appel d'une fonction.
    expect(corps('afficher nombre (3)')).toMatchObject({ arguments: [{ type: 'Appel', nom: 'nombre' }] });
  });

  it('compile et compte pour de vrai', () => {
    const source = programme('programme :', '>variable d = dictionnaire vide', '>changer valeur de "a1" dans d par 1', '>changer valeur de "b2" dans d par 2', '>afficher nombre de (cles de d)', '>calcul n = (nombre de (cles de d)) + 1', '>afficher n');
    expect(erreurs(source)).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-nombre-de-'));
    try {
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(compiler(source).application!, { nom: 'n', source: 'n.humalis' }).get('programme.mjs')!);
      expect(spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8' }).stdout).toBe('2\n3\n');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
