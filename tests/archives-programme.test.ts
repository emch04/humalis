import { expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgrammeC, verifierPourC } from '../src/cibles/c/projet.js';
import { genererEssais, genererProgramme } from '../src/cibles/programme/projet.js';
import { dossierDEssai } from './aide-installation.js';

it.each(['programme', 'c'] as const)('crée, indexe, extrait et relit une archive, et compresse des octets (%s)', cible => {
  const source = `programme :
    creer l'archive "sauvegarde.zip" avec le dossier "donnees"
    creer l'archive "envoi.zip" avec les fichiers ["note.txt"]
    lire l'archive "envoi.zip" dans archive
    pour chaque entree dans archive :
        afficher entree.nom
        afficher entree.taille
        afficher entree.dossier
    lire le fichier "note.txt" de l'archive "envoi.zip" dans note
    lire les octets du fichier "note.txt" de l'archive "envoi.zip" dans brut
    afficher note
    afficher texte de (decompresser (compresser brut))
    extraire l'archive "sauvegarde.zip" dans le dossier "destination/sortie"
`;
  const r = compiler(source);
  expect(r.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  const parent = dossierDEssai('archives-programme');
  mkdirSync(parent, { recursive: true });
  const dossier = mkdtempSync(join(parent, 'zip-'));
  try {
    mkdirSync(join(dossier, 'donnees'));
    writeFileSync(join(dossier, 'donnees', 'note.txt'), 'été');
    writeFileSync(join(dossier, 'note.txt'), 'été');
    const options = { nom: 'archives', source: 'archives.humalis' };
    let lance;
    if (cible === 'programme') {
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, options).get('programme.mjs')!);
      lance = spawnSync(process.execPath, ['programme.mjs'], { cwd: dossier, encoding: 'utf8' });
    } else {
      expect(verifierPourC(r.application!)).toEqual([]);
      const cc = process.env.CC || 'cc';
      if (spawnSync(cc, ['--version']).error) return;
      for (const [nom, contenu] of genererProgrammeC(r.application!, options)) writeFileSync(join(dossier, nom), contenu);
      const compilation = spawnSync('make', ['CC=' + cc], { cwd: dossier, encoding: 'utf8' });
      expect(compilation.status, compilation.stdout + compilation.stderr).toBe(0);
      lance = spawnSync('./programme', [], { cwd: dossier, encoding: 'utf8' });
    }
    expect(lance.stderr).toBe('');
    expect(lance.status).toBe(0);
    expect(lance.stdout).toBe('note.txt\n5\nfaux\nété\nété\n');
    expect(readFileSync(join(dossier, 'destination', 'sortie', 'note.txt'), 'utf8')).toBe('été');
    const externe = spawnSync('unzip', ['-t', 'envoi.zip'], { cwd: dossier, encoding: 'utf8' });
    if (!externe.error) expect(externe.status, externe.stdout + externe.stderr).toBe(0);
  } finally {
    rmSync(dossier, { recursive: true });
  }
}, 60_000);

it('émet aussi gzip dans le script « humalis tester »', () => {
  const r = compiler(`test "gzip" :
    verifier que texte de (decompresser (compresser (octets de "été"))) vaut "été"
`);
  expect(r.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  const script = genererEssais(r.application!, { nom: 'gzip', source: 'gzip.humalis' });
  const lance = spawnSync(process.execPath, ['--input-type=module'], { input: script, encoding: 'utf8' });
  expect(lance.status, lance.stderr).toBe(0);
  expect(JSON.parse(lance.stdout)).toMatchObject({ essai: 'gzip', reussie: true });
});
