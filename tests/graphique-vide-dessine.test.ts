/** Un graphique sans rien à montrer, dans une page dessinée : l'application écrit le même message que le site, dans le même cadre. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const { application, diagnostics } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    variable v = [0, 0]\n    graphique en courbe v avec etiquettes ["a", "b"] et description "Rien"\n');
const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'p{margin:0}']]) };
const swift = () => genererProjetApple(application!, options).fichiers, kotlin = () => genererProjetAndroid(application!, options as never).fichiers;
const tout = (f: Map<string, unknown>) => [...f.values()].map(String).join('\n');

it('le cadre en tirets et le message sont dans l’application', () => {
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  for (const f of [tout(swift()), tout(kotlin())]) {
    expect(f).toMatch(/"vide"(:| to) /);
    expect(f).toContain('Aucune donnée à afficher.');
  }
});

it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('sa hauteur est celle du message, pas celle du dessin (SwiftUI)', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-graphe-vide-'));
  try {
    const sources = [...swift()].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    let vide = StyleHumalis.lire(#"{"d":"block","pa":[16,16,16,16]}"#)
    func hauteur(_ v: [Double]) -> CGFloat {
        let h = NSHostingView(rootView: GraphiqueDessineHumalis(genre: .courbe, titre: "T", description: "D", etiquettes: ["a", "b"], series: [SerieHumalis(nom: "v", valeurs: v)], styles: ["vide": vide]).frame(width: 300))
        return h.fittingSize.height
    }
    let rien = hauteur([0, 0]), plein = hauteur([1, 2])
    print(rien > 40 && rien < 60, plein > 100)
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    expect(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim()).toBe('true true');
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
