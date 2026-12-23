import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

// « sur macos : » autour d'un bouton et de son événement : l'iPhone n'a ni le bouton, ni ce qu'il fait.
const { application, diagnostics } = compiler([
  'page "accueil" :', '    variable etat = ""', '    titre "Accueil"', '    texte "{etat}"',
  '    sur macos :', '        bouton "Payer"', '        quand l\'utilisateur clique sur "Payer" :', '            afficher reussite "Paiement lancé"', '        quand la page se charge :', '            changer etat par "ordinateur"',
  '    sur ios :', '        bouton "Scanner"', '        quand l\'utilisateur clique sur "Scanner" :', '            afficher reussite "Scanné"', '',
].join('\n'));
const page = String([...genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers].find(([n]) => n.endsWith('PageAccueil.swift'))![1]);
/** Le code que garde le compilateur pour un système : les lignes hors des « #if » des autres. */
const pour = (systeme: string) => {
  const pile: boolean[] = [], gardees: string[] = [];
  for (const l of page.split('\n')) {
    const si = /^\s*#if (.+)$/.exec(l);
    if (si) pile.push(si[1]!.startsWith('!') ? true : si[1]!.includes(`os(${systeme})`));
    else if (/^\s*#endif/.test(l)) pile.pop();
    else if (pile.every(Boolean)) gardees.push(l);
  }
  return gardees.join('\n');
};

describe('un événement écrit pour un seul système, sur Apple', () => {
  it('se compile', () => expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]));
  it('l’iPhone ne contient pas l’action du Mac, ni l’inverse', () => {
    expect(pour('macOS')).toContain('Paiement lancé');
    expect(pour('macOS')).toContain('"ordinateur"');
    expect(pour('macOS')).not.toContain('Scanné');
    expect(pour('iOS')).toContain('Scanné');
    expect(pour('iOS')).not.toContain('Paiement lancé');
    expect(pour('iOS')).not.toContain('"ordinateur"');
  });
  it.skipIf(!avecSwift)('le Swift s’analyse', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-systeme-'));
    try {
      writeFileSync(join(d, 'Page.swift'), page);
      const r = spawnSync('swiftc', ['-parse', join(d, 'Page.swift')], { encoding: 'utf8' });
      expect(r.stderr).not.toMatch(/error:/);
    } finally { rmSync(d, { recursive: true, force: true }); }
  });
});
