import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC } from '../src/cibles/c/projet.js';
import { programme, erreurs } from './analyse/aide.js';
import { dossierDEssai } from './aide-installation.js';

// Les nombres du matériel (niveau 2 de l'embarqué, validé par le responsable le 1er déc. 2026) : 0x76 et 0b1010, les opérations
// binaires sur des entiers de 32 bits sans signe, et « entier de brut 1 a 2, poids fort d'abord ». Le même programme
// tourne en JavaScript (cible programme) et en C : les deux sorties doivent être identiques.

const racine = dossierDEssai('octets');
mkdirSync(racine, { recursive: true });
const ccPresent = spawnSync(process.env.CC || 'cc', ['--version'], { encoding: 'utf8' }).status === 0;

function lancerLesDeux(source: string): { js: string; c: string | undefined } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'o-'));
  writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'o', source: 'o.humalis' }).get('programme.mjs')!);
  const js = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 20_000 });
  if (!ccPresent) return { js: js.stdout + js.stderr, c: undefined };
  expect(verifierPourC(r.application!, 'o.humalis')).toEqual([]);
  for (const [chemin, contenu] of genererProgrammeC(r.application!, { nom: 'o', source: 'o.humalis' })) writeFileSync(join(dossier, chemin), contenu);
  const cc = spawnSync(process.env.CC || 'cc', ['-O1', '-std=c11', '-Wall', '-Wextra', '-o', 'programme', 'programme.c', 'humalis.c', '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  const c = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8', timeout: 20_000 });
  return { js: js.stdout + js.stderr, c: c.stdout + c.stderr };
}

describe('les nombres du matériel', { timeout: 60_000 }, () => {
  it('0x76 et 0b1010 sont des nombres entiers', () => {
    const { js, c } = lancerLesDeux(programme('programme :', '>afficher 0x76', '>afficher 0b1010', '>afficher 0xFF + 1', '>afficher [0xF4, 0x27]'));
    expect(js).toBe('118\n10\n256\n[ 244, 39 ]\n');
    if (c !== undefined) expect(c).toBe(js);
  });

  it('les opérations binaires, sur 32 bits sans signe', () => {
    const { js, c } = lancerLesDeux(
      programme(
        'programme :',
        '>afficher 0xF0 et binaire 0x3C',
        '>afficher 0xF0 ou binaire 0x3C',
        '>afficher 0xF0 ou exclusif 0x3C',
        '>afficher non binaire 0',
        '>afficher 1 decale de 4 a gauche',
        '>afficher 0x80 decale de 7 a droite',
        '>afficher 0x80000000 decale de 1 a gauche',
        '>afficher bit 3 de 0b1000',
        '>afficher bit 2 de 0b1000',
        '>variable statut = 0x0C',
        '>si bit 2 de statut :',
        '>>afficher "prêt"',
        '>afficher (statut et binaire 0x08) decale de 3 a droite',
      ),
    );
    expect(js).toBe('48\n252\n204\n4294967295\n16\n1\n0\nvrai\nfaux\nprêt\n1\n');
    if (c !== undefined) expect(c).toBe(js);
  });

  it('« entier de … » assemble des octets, dans un ordre ou dans l’autre, avec ou sans signe', () => {
    const { js, c } = lancerLesDeux(
      programme(
        'programme :',
        '>variable brut = [0x01, 0x02, 0xFF, 0xFE]',
        '>afficher entier de brut 1 a 2, poids fort d\'abord',
        '>afficher entier de brut 1 a 2, poids faible d\'abord',
        '>afficher entier de brut 3 a 4, poids fort d\'abord',
        '>afficher entier de brut 3 a 4, poids fort d\'abord, signe',
        '>afficher entier de brut 1 a 3, poids faible d\'abord',
      ),
    );
    expect(js).toBe('258\n513\n65534\n-2\n16712193\n');
    if (c !== undefined) expect(c).toBe(js);
  });

  it('une valeur hors des 32 bits, ou un octet de trop, est une erreur qui le dit', () => {
    const { js, c } = lancerLesDeux(
      programme(
        'programme :',
        '>variable x = -1',
        '>essayer :',
        '>>afficher x et binaire 1',
        '>si erreur :',
        '>>afficher raison',
        '>variable brut = [1, 300]',
        '>essayer :',
        '>>afficher entier de brut 1 a 2, poids fort d\'abord',
        '>si erreur :',
        '>>afficher raison',
        '>variable n = 40',
        '>essayer :',
        '>>afficher 1 decale de n a gauche',
        '>si erreur :',
        '>>afficher raison',
      ),
    );
    expect(js).toBe(
      [
        '« et binaire » calcule sur des nombres entiers de 0 à 4294967295 ; -1 n\'en est pas un.',
        '« entier de » assemble des octets (de 0 à 255) ; 300 n\'en est pas un.',
        'un décalage va de 0 à 31 bits ; 40 n\'y est pas.',
        '',
      ].join('\n'),
    );
    if (c !== undefined) expect(c).toBe(js);
  });

  it('les erreurs de lecture et de sens', () => {
    expect(compiler(programme('programme :', '>afficher 0xZZ')).diagnostics[0]!.message).toContain('« 0xZZ » n\'est pas un nombre hexadécimal');
    expect(erreurs(programme('programme :', '>afficher "a" et binaire 1'))[0]).toContain('« et binaire » attend un nombre entier (de 0 à 4294967295)');
    expect(compiler(programme('programme :', '>afficher 1 decale de 2')).diagnostics[0]!.message).toContain('« a gauche » ou « a droite »');
    expect(compiler(programme('programme :', '>variable brut = [1, 2]', '>afficher entier de brut 1 a 2')).diagnostics[0]!.message).toContain('poids fort d\'abord');
  });
});
