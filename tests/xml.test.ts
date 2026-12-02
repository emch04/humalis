import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { genererProgrammeC, verifierPourC } from '../src/cibles/c/projet.js';
import { dossierDEssai } from './aide-installation.js';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';

const flux = `programme :
    variable doc (element xml) = lire xml "<rss version='2'><channel><item>été &amp; thé</item><item>soir</item></channel></rss>"
    afficher doc.nom
    si doc a l'attribut "version" :
        afficher attribut "version" de doc
    pour chaque article dans enfants "item" de premier enfant "channel" de doc :
        afficher texte de article
    afficher nombre de enfants de doc
    variable sortie = xml "commande" avec attribut "id" vaut "42" et attribut "etat" vaut "A&B"
    ajouter xml "ligne" avec texte "1 < 2" a sortie
    afficher en xml de sortie
    variable copie = lire xml (en xml de sortie)
    afficher texte de copie
`;

const sortie = [
  'rss', '2', 'été & thé', 'soir', '1',
  '<?xml version="1.0" encoding="UTF-8"?><commande id="42" etat="A&amp;B"><ligne>1 &lt; 2</ligne></commande>',
  '1 < 2',
].join('\n') + '\n';

describe('les phrases XML', () => {
  it('lit un flux, filtre ses enfants et relit un document écrit', () => {
    const resultat = compiler(flux);
    expect(resultat.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
    const js = genererProgramme(resultat.application!, { nom: 'flux', source: 'flux.humalis' }).get('programme.mjs')!;
    const lance = spawnSync(process.execPath, ['--input-type=module'], { input: js, encoding: 'utf8' });
    expect(lance.stderr).toBe('');
    expect(lance.status).toBe(0);
    expect(lance.stdout).toBe(sortie);
  });

  it('exécute les mêmes opérations dans le C produit', () => {
    const resultat = compiler(flux);
    expect(resultat.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourC(resultat.application!)).toEqual([]);
    const cc = process.env.CC || 'cc';
    if (spawnSync(cc, ['--version']).error) return;
    const parent = dossierDEssai('xml-c');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, 'flux-'));
    try {
      for (const [nom, contenu] of genererProgrammeC(resultat.application!, { nom: 'flux', source: 'flux.humalis' })) {
        writeFileSync(join(dossier, nom), contenu);
      }
      const construction = spawnSync(cc, ['-std=c11', '-Wall', '-Wextra', 'programme.c', 'humalis.c', '-lm', '-o', 'programme'], { cwd: dossier, encoding: 'utf8' });
      expect(construction.stderr).toBe('');
      expect(construction.status).toBe(0);
      const lance = spawnSync('./programme', [], { cwd: dossier, encoding: 'utf8' });
      expect(lance.stderr).toBe('');
      expect(lance.status).toBe(0);
      expect(lance.stdout).toBe(sortie);
    } finally {
      rmSync(dossier, { recursive: true });
    }
  });

  it('refuse une DTD et le 257e niveau avec la ligne, dans le C produit', () => {
    const source = `programme :
    lire le fichier "flux.xml" dans contenu
    variable doc = lire xml contenu
    afficher doc.nom
`;
    const r = compiler(source);
    expect(r.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
    const cc = process.env.CC || 'cc';
    if (spawnSync(cc, ['--version']).error) return;
    const parent = dossierDEssai('xml-c');
    mkdirSync(parent, { recursive: true });
    const dossier = mkdtempSync(join(parent, 'refus-'));
    try {
      for (const [nom, contenu] of genererProgrammeC(r.application!, { nom: 'flux', source: 'flux.humalis' })) writeFileSync(join(dossier, nom), contenu);
      const ccResultat = spawnSync(cc, ['-std=c11', '-Wall', '-Wextra', 'programme.c', 'humalis.c', '-lm', '-o', 'programme'], { cwd: dossier, encoding: 'utf8' });
      expect(ccResultat.status, ccResultat.stderr).toBe(0);
      const lancer = (contenu: string) => {
        writeFileSync(join(dossier, 'flux.xml'), contenu);
        return spawnSync('./programme', [], { cwd: dossier, encoding: 'utf8' });
      };
      const niveaux = (n: number) => '<niveau>'.repeat(n) + '</niveau>'.repeat(n);
      expect(lancer(niveaux(256)).stdout).toBe('niveau\n');
      const dtd = lancer('<!DOCTYPE niveau><niveau/>');
      expect(dtd.status).toBe(1);
      expect(dtd.stderr).toMatch(/ligne 3.*DOCTYPE/i);
      const profondeur = lancer(niveaux(257));
      expect(profondeur.status).toBe(1);
      expect(profondeur.stderr).toMatch(/ligne 3.*niveau.*256/i);
    } finally {
      rmSync(dossier, { recursive: true });
    }
  });

  it('protège la lecture d’un premier enfant facultatif', () => {
    const debut = `programme :
    variable racine = xml "racine"
    variable enfant (element xml ou rien) = premier enfant "ligne" de racine
`;
    const erreurs = (source: string) => compiler(source).diagnostics.filter(d => d.gravite === 'erreur');
    expect(erreurs(debut + '    afficher enfant.nom\n').map(d => d.ligne)).toContain(4);
    expect(erreurs(debut + '    si enfant est different de rien :\n        afficher enfant.nom\n')).toEqual([]);
  });
});
