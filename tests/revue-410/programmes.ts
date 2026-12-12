import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { trouverLibHighsNative } from '../../src/cibles/commun/optim-natif.js';
import { preparerEnveloppeOrTools } from '../../src/cibles/commun/optim-ortools-natif.js';
import { utiliseHighs, utiliseOrTools } from '../../src/ri/optim.js';
import { compiler } from '../../src/compilateur.js';
import { genererProgramme } from '../../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../../src/cibles/c/projet.js';

export function lire(nom: string) {
  return readFileSync(new URL(nom, import.meta.url), 'utf8');
}

export function executer(nom: string) {
  const { application, diagnostics } = compiler(lire(nom + '.humalis'));
  if (!application) throw new Error(diagnostics.map(d => d.message).join('\n'));
  const cwd = mkdtempSync(join(tmpdir(), 'justesse-'));
  const options = { nom, source: nom + '.humalis' };
  try {
    for (const generer of [genererProgramme, genererProgrammeC]) {
      for (const [fichier, contenu] of generer(application, options)) {
        const chemin = join(cwd, fichier);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, contenu);
      }
    }
    const env = { ...process.env };
    const lancer = (commande: string, args: string[]) =>
      execFileSync(commande, args, { cwd, env, encoding: 'utf8', stdio: 'pipe', timeout: 60000 }).trimEnd().split('\n');
    if (utiliseOrTools(application)) {
      const moteur = preparerEnveloppeOrTools({ horsLigne: true });
      env.HUMALIS_ORTOOLS_CLI = moteur.binaireCli;
      lancer(env.CC || 'cc', ['-std=c11', '-ffp-contract=off', '-pthread', 'programme.c', 'humalis.c',
        moteur.objetWrapper, ...moteur.drapeauxLien, '-lm', '-o', 'programme']);
    } else {
      if (utiliseHighs(application)) {
        const moteur = trouverLibHighsNative();
        if (!moteur) throw new Error('Bibliothèque de programmation linéaire absente du cache.');
        env.HIGHS_C = moteur.dossierInstall;
      }
      lancer('make', ['programme']);
    }
    return [lancer(process.execPath, ['programme.mjs']), lancer('./programme', [])];
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}
