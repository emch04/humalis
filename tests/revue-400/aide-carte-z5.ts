import { expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererMicrologiciel, verifierPourCarte } from '../../src/cibles/carte/projet.js';
import { dossierDEssai } from '../aide-installation.js';

// Les aides des essais d'attaque de la zone E (revue 4.0.0) : la carte simulée, compilée avec AddressSanitizer.

export const ccPresent = spawnSync(process.env.CC || 'cc', ['--version'], { encoding: 'utf8' }).status === 0;
export const racine = dossierDEssai('revue-400-z5');
mkdirSync(racine, { recursive: true });

export type Options = Parameters<typeof genererMicrologiciel>[1] & { version?: number };

/** Compile pour la carte simulée (avec AddressSanitizer quand on le demande), puis joue le scénario. */
/** Le micrologiciel simulé d'un programme, construit une fois : les scénarios d'un même programme le rejouent. */
const construits = new Map<string, string>();

function construire(source: string, options: Partial<Options>): string {
  const cle = JSON.stringify([source, options]);
  const deja = construits.get(cle);
  if (deja) return deja;
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourCarte(r.application!, 'm.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'sim-'));
  const produits = genererMicrologiciel(r.application!, { nom: 'm', source: 'm.humalis', simulee: true, ...options } as Options);
  for (const [chemin, contenu] of produits) {
    mkdirSync(join(dossier, chemin, '..'), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
  const maj = produits.has('hm-mldsa.c') ? ['-DHC_AVEC_OTA', '-I.', 'hm-mldsa.c'] : [];
  const cc = spawnSync(process.env.CC || 'cc', ['-O1', '-g', '-fsanitize=address,undefined', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', 'programme.c', 'humalis.c', 'carte-simulee.c', ...maj, '-lm'], { cwd: dossier, encoding: 'utf8' });
  expect(cc.status, cc.stderr).toBe(0);
  construits.set(cle, dossier);
  return dossier;
}

export function simuler(source: string, scenario: string | Buffer, options: Partial<Options> = {}) {
  const construit = construire(source, options);
  // Chaque scénario part d'un dossier neuf : la flash simulée (les variables memorisees) y est vide.
  const dossier = mkdtempSync(join(racine, 'jeu-'));
  writeFileSync(join(dossier, 'scenario.txt'), scenario);
  return spawnSync(join(construit, 'micrologiciel'), ['scenario.txt'], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
}

