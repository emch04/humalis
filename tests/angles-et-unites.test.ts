import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { enUniteDeBase } from '../src/analyse/unites.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';

const messages = (corps: string) =>
  compiler(`programme :\n    variable x = 2\n    variable l = [1]\n    ${corps}\n`).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);

describe('un angle en degrés ou en tours garde toute sa précision', () => {
  it('écrit, multiplié ou gardé dans une variable : le même angle, donc le même sinus', () => {
    const { application, diagnostics } = compiler(`programme :
    variable deg = 30
    variable angle = 30 degres
    si sinus de 30 degres est egal a sinus de (deg * 1 degre) et sinus de angle est egal a sinus de 30 degres :
        afficher "pareil"
    afficher sinus de 30 degres
    afficher cosinus de 60 degres
    afficher sinus de 180 degres
    afficher "{sinus de 30 degres} {cosinus de 60 degres} {tangente de 45 degres} {sinus de 180 degres}"
    afficher 3,3 millimetres
`);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-angles-'));
    try {
      for (const [chemin, contenu] of genererProgramme(application!, { nom: 'a', source: 'a.humalis' })) {
        mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
        writeFileSync(join(dossier, chemin), contenu);
      }
      const r = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 20_000 });
      expect(r.stderr).toBe('');
      expect(r.stdout.replace(/[\u00a0\u202f]/g, ' ')).toBe(`pareil\n${Math.sin(Math.PI / 6)}\n${Math.cos(Math.PI / 3)}\n${Math.sin(Math.PI)}\n0,5 0,5 1 0\n0,003 m\n`);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('seules les unités décimales s’arrondissent', () => {
    expect(enUniteDeBase(180, 'degres')).toBe(Math.PI);
    expect(enUniteDeBase(1, 'tour')).toBe(2 * Math.PI);
    expect(enUniteDeBase(60, 'tours par minute')).toBe(2 * Math.PI);
    expect(enUniteDeBase(0.5, 'radian')).toBe(0.5);
    expect(enUniteDeBase(3.3, 'millimetres')).toBe(0.0033);
    expect(enUniteDeBase(36, 'kilometres par heure')).toBe(10);
  });
});

describe('une unité écrite après une variable : le message montre la bonne écriture', () => {
  it.each([
    ['afficher sinus de (x radians)', '« x radians » ne se lit pas : une unité s\'écrit après un nombre, comme « 3 radians ». Après une autre valeur, on multiplie : x * 1 radian.'],
    ['afficher cosinus de (x degrés)', 'on multiplie : x * 1 degre.'],
    ['afficher sinus de x degres', 'on multiplie : x * 1 degre.'],
    ['variable d = x metres', '« x metres » ne se lit pas'],
    ['variable d = (x * 2) metres', 'on multiplie : (…) * 1 metre.'],
    ['variable v = x kilometres par heure', '« x kilometres par heure » ne se lit pas'],
    ['variable v = x kilometres par heure', 'on multiplie : x * 1 kilometre par heure.'],
  ])('%s', (corps, attendu) => {
    expect(messages(corps)[0]).toContain(attendu);
  });

  it('la bonne écriture se lit, et les autres erreurs gardent leur message', () => {
    expect(messages('afficher sinus de (x * 1 radian)')).toEqual([]);
    expect(messages('variable v = x * 1 kilometre par heure')).toEqual([]);
    expect(messages('attendre x secondes')).toEqual([]);
    expect(messages('afficher tangant de 1')[0]).toContain("n'est pas une opération de Humalis");
    expect(messages('afficher x 3')[0]).not.toContain('unité');
  });
});
