import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift } from './aide-serveur-natif.js';

// « tableau "…" » et « tableau … par 50 » dans une page dessinée : les boîtes du site, dessinées par le CSS du projet, sur chaque cible.
const CSS = 'table{background:#eef4ff} table caption{color:#aa0000} th{background:#1d3557;color:#fff} tbody tr:nth-child(even) td{background:#dbe7ff} .humalis-tableau-donnees td{padding:9px} .humalis-tableau-donnees tr:nth-child(even) td{background:#eeffee}';
const SOURCE = `utiliser style "./a.css"

type vente :
    region : texte
    prix : decimal

page "accueil" dessinee pour 900 par 700 :
    titre "Bulletin"
    tableau "Les commandes" :
        colonnes "Commande", "Rôle"
        rangee "compile", "produit le projet"
        rangee "essaie", "joue les essais"
    variable choisi = rien
    fichier "Choisir" dans choisi accepte ".csv"
    calcul ventes (tableau de vente) = lire tableau choisi
    tableau ventes par 3
`;
const lire = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return r.application!;
};
const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./a.css', CSS]]) };
const texte = (f: ReadonlyMap<string, unknown>) => [...f.values()].filter((x): x is string => typeof x === 'string').join('\n');

describe('un tableau dans une page dessinée', () => {
  it.skipIf(!avecSwift)('Apple : le projet entier compile, chaque tableau dans ses boîtes', () => {
    const { fichiers, diagnostics } = genererProjetApple(lire(SOURCE), options);
    expect(diagnostics.filter((d) => /tableau/.test(d.message))).toEqual([]);
    const tout = texte(fichiers);
    expect(tout).toContain('TableauDonneesDessineHumalis(tableau: ventes');
    expect([...fichiers].find(([n]) => n.endsWith('PageAccueil.swift'))![1]).not.toContain('TableauHumalis(legende');
    const d = mkdtempSync(join(tmpdir(), 'humalis-tableaux-swift-'));
    try {
      const sources = [...fichiers].filter(([n, t]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n) && typeof t === 'string').map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t as string); return f; });
      const c = spawnSync('swiftc', ['-typecheck', '-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 300_000 });
      expect(c.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);

  it.skipIf(manqueCompose() !== null)('Android : le projet entier compile, chaque tableau dans ses boîtes', () => {
    const { fichiers, diagnostics } = genererProjetAndroid(lire(SOURCE), options);
    expect(diagnostics.filter((d) => /tableau/.test(d.message))).toEqual([]);
    expect(texte(fichiers)).toContain('TableauDonneesDessine(');
    expect(compilerCompose(fichiers)).toEqual([]);
  }, 400_000);

  it('Windows : chaque tableau dans ses boîtes', () => {
    const { fichiers, diagnostics } = genererProjetWindows(lire(SOURCE), options);
    expect(diagnostics.filter((d) => /tableau/.test(d.message))).toEqual([]);
    const page = [...fichiers].find(([n]) => n.endsWith('PageAccueil.cs'))![1] as string;
    expect(page).toContain('TableauDessine.Creer(');
    expect(page).not.toContain('UI.Tableau(');
  });

  it('une page ordinaire garde le tableau du système', () => {
    const nue = SOURCE.replace(' dessinee pour 900 par 700', '');
    expect(texte(genererProjetApple(lire(nue), options).fichiers)).toContain('TableauHumalis(legende: ');
    expect(texte(genererProjetWindows(lire(nue), options).fichiers)).toContain('UI.Tableau(new');
  });
});
