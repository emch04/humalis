import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme, verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { programme, erreursDe } from './methodes-roles/aide.js';

// Les options de la ligne de commande (groupe A, validé par le responsable le 1er décembre 2026) :
// « option sortie (texte) = "resultat.txt" : "le fichier écrit" », au début d'un « programme : ».

function lancerAvec(source: string, args: string[]): { code: number | null; sortie: string; erreur: string } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourLeProgramme(r.application!)).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-options-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'outil', source: 'outil.humalis' }).get('programme.mjs')!);
    const fini = spawnSync(process.execPath, ['programme.mjs', ...args], { cwd: dossier, encoding: 'utf8' });
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const OUTIL = programme(
  'programme :',
  '>option sortie (texte) = "resultat.txt" : "le fichier écrit"',
  '>option fois (nombre entier) = 1 : "le nombre de passages"',
  '>option detail (booleen) : "affiche chaque étape"',
  '>afficher "{fois} passage(s) vers {sortie}"',
  '>si detail :',
  '>>afficher "détail"',
  '>afficher joindre arguments avec "|"',
);

describe('les options de la ligne de commande', () => {
  it('les valeurs données, et ce qui reste dans « arguments »', () => {
    expect(lancerAvec(OUTIL, ['a', '--sortie', 'rapport.txt', '--detail', 'b', '--fois=3']).sortie).toBe('3 passage(s) vers rapport.txt\ndétail\na|b\n');
  });

  it('les valeurs par défaut quand rien n’est donné', () => {
    expect(lancerAvec(OUTIL, []).sortie).toBe('1 passage(s) vers resultat.txt\n\n');
  });

  it('« -- » arrête les options : la suite reste dans « arguments »', () => {
    expect(lancerAvec(OUTIL, ['--', '--detail', 'x']).sortie).toBe('1 passage(s) vers resultat.txt\n--detail|x\n');
  });

  it('« --aide » affiche l’aide écrite à partir des options', () => {
    const r = lancerAvec(OUTIL, ['--aide']);
    expect(r.code).toBe(0);
    expect(r.sortie).toContain('--sortie <texte>');
    expect(r.sortie).toContain('le fichier écrit (par défaut : resultat.txt)');
    expect(r.sortie).toContain('--fois <nombre entier>');
    expect(r.sortie).toContain('--detail');
    expect(r.sortie).toContain('--aide');
  });

  it('une option inconnue est refusée, avec la liste des options', () => {
    const r = lancerAvec(OUTIL, ['--sorti', 'x']);
    expect(r.code).toBe(2);
    expect(r.erreur).toContain('option inconnue « --sorti »');
    expect(r.erreur).toContain('--sortie');
  });

  it('une valeur qui n’est pas un nombre entier', () => {
    const r = lancerAvec(OUTIL, ['--fois', '2,5']);
    expect(r.code).toBe(2);
    expect(r.erreur).toContain('« --fois » attend un nombre entier ; « 2,5 » n’en est pas un.');
  });

  it('une option sans valeur', () => {
    const r = lancerAvec(OUTIL, ['--sortie']);
    expect(r.code).toBe(2);
    expect(r.erreur).toContain('« --sortie » attend une valeur');
  });

  it('une option obligatoire absente', () => {
    const r = lancerAvec(programme('programme :', '>option nom (texte) : "le nom à saluer"', '>afficher "Bonjour {nom}"'), []);
    expect(r.code).toBe(2);
    expect(r.erreur).toContain('l’option « --nom » est obligatoire');
  });
});

describe('les options — les refus à la compilation', () => {
  it('une option écrite après une autre instruction', () => {
    expect(erreursDe(programme('programme :', '>afficher 1', '>option nom (texte) : "x"'))[0]).toContain('une option s’écrit au début du programme');
  });

  it('un type d’option qui ne se lit pas sur la ligne de commande', () => {
    expect(erreursDe(programme('programme :', '>option noms (liste de textes) : "x"', '>afficher 1'))[0]).toContain('une option est un texte, un nombre, un nombre entier ou un booléen');
  });

  it('une valeur par défaut du mauvais type', () => {
    expect(erreursDe(programme('programme :', '>option fois (nombre) = "trois" : "x"', '>afficher fois'))[0]).toContain('la valeur par défaut de « fois »');
  });
});

describe('« changer arguments par … » (défaut trouvé le 1er décembre)', () => {
  it('change la liste des arguments au lieu de planter', () => {
    expect(lancerAvec(programme('programme :', '>changer arguments par ["a", "b"]', '>afficher nombre de arguments'), ['x']).sortie).toBe('2\n');
  });
});
