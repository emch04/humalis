import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { compilerProjet } from '../../src/fichiers.js';
import { genererProgramme } from '../../src/cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC } from '../../src/cibles/c/projet.js';

const RACINE = resolve('.');

function executerProgrammeValidation(lignesProgramme: string[]): string[] {
  const source = [
    'utiliser paquet "@humalis/validation" version "1.0"',
    '',
    'programme :',
    ...lignesProgramme.map((l) => `    ${l}`),
    '',
  ].join('\n');

  const r = compilerProjet('essai.humalis', (c) => {
    if (c === 'essai.humalis') return source;
    const absolu = resolve(RACINE, c);
    return existsSync(absolu) ? readFileSync(absolu, 'utf8') : undefined;
  });
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  expect(verifierPourC(r.application!, 'essai.humalis')).toEqual([]);
  expect(genererProgrammeC(r.application!, { nom: 'essai', source: 'essai.humalis' }).has('programme.c')).toBe(true);

  const fichiers = genererProgramme(r.application!, { nom: 'essai', source: 'essai.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'revue-carbon-paquet-val-'));
  try {
    const script = join(dossier, 'programme.mjs');
    writeFileSync(script, fichiers.get('programme.mjs')!, 'utf8');
    const sortie = execFileSync(process.execPath, [script], { encoding: 'utf8' });
    return sortie.trim().split('\n');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('Revue Carbon — @humalis/validation : est_email et est_adresse_web face aux entrées piégées', () => {
  it('est_email refuse les balises HTML/script, guillemets, barres obliques et domaines non-DNS', () => {
    const lignes = executerProgrammeValidation([
      'afficher est_email("<script>alert(1)</script>@exemple.fr")',
      'afficher est_email("camille@b<svg>.fr")',
      'afficher est_email("a\\"onclick=alert(1)@exemple.fr")',
      'afficher est_email("admin@127.0.0.1/../../etc.fr")',
      'afficher est_email("camille\u202e@exemple.fr")',
      'afficher est_email("prenom.nom+liste@sous-domaine.exemple.co.uk")',
      // Des adresses valables qui étaient acceptées et doivent le rester.
      'afficher est_email("camille.o\'brien@exemple.fr")',
      'afficher est_email("contact@école.fr")',
    ]);
    expect(lignes).toEqual(['faux', 'faux', 'faux', 'faux', 'faux', 'vrai', 'vrai', 'vrai']);
  });

  it('est_adresse_web refuse l’usurpation d’hôte par @, les antislashs, # sur hôte invalide, ports invalides et injections HTML', () => {
    const lignes = executerProgrammeValidation([
      'afficher est_adresse_web("https://humalis.dev@attaquant")',
      'afficher est_adresse_web("https://humalis.dev:443@attaquant.test/connexion")',
      'afficher est_adresse_web("https://attaquant\\\\@humalis.dev/")',
      'afficher est_adresse_web("https://a.#")',
      'afficher est_adresse_web("https://humalis.dev:99999/chemin")',
      'afficher est_adresse_web("https://humalis.dev/x\\"><script>alert(1)</script>")',
      'afficher est_adresse_web("https://a<svg>.fr/accueil")',
      'afficher est_adresse_web("https://humalis.dev/guide?page=2&tri=nom#installation")',
      'afficher est_adresse_web("http://localhost:3000/api/sante")',
      'afficher est_adresse_web("http://127.0.0.1:8080/api")',
      'afficher est_adresse_web("https://exemple.fr/été/l\'atelier")',
    ]);
    expect(lignes).toEqual(['faux', 'faux', 'faux', 'faux', 'faux', 'faux', 'faux', 'vrai', 'vrai', 'vrai', 'vrai']);
  });
});
