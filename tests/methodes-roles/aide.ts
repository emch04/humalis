import { expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProgramme, verifierPourLeProgramme } from '../../src/cibles/programme/projet.js';

/** Les lignes d'un programme, indentées avec « > » pour rester lisibles. */
export const programme = (...lignes: string[]) => lignes.map((l) => l.replace(/^>+/, (m) => '    '.repeat(m.length))).join('\n');

/** Les erreurs de compilation (lecture et analyse), en texte. */
export function erreursDe(source: string): string[] {
  try {
    return compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
  } catch (erreur) {
    return [(erreur as Error).message];
  }
}

/** Compile pour la cible programme, lance avec Node, et rend la sortie. */
export function lancer(source: string, environnement: NodeJS.ProcessEnv = process.env): { code: number | null; sortie: string; erreur: string } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourLeProgramme(r.application!)).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-methodes-'));
  try {
    writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'methodes', source: 'methodes.humalis' }).get('programme.mjs')!);
    const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8', env: environnement });
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Le type « compte » des essais : des méthodes qui changent, qui rendent, et les deux. */
export const COMPTE = [
  'type compte :',
  '>titulaire : texte',
  '>solde : nombre',
  '',
  '>fonction deposer avec montant (nombre) :',
  '>>changer solde par solde + montant',
  '',
  '>fonction description rend texte :',
  '>>rendre "{titulaire} : {solde}"',
  '',
  '>fonction doubler :',
  '>>deposer(solde)',
  '',
  '>fonction retirer avec montant (nombre) rend booleen :',
  '>>si montant est superieur a solde :',
  '>>>rendre faux',
  '>>changer solde par solde - montant',
  '>>rendre vrai',
  '',
  '>fonction moi_meme rend compte :',
  '>>rendre ce compte',
  '',
];
