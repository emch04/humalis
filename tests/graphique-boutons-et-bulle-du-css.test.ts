/**
 * Pages dessinées, graphique qui défile : ses boutons « Début » et « Fin » suivent « .humalis-graphique-navigation » du CSS du projet, et
 * la bulle de la valeur lue suit « .humalis-graphique-bulle » : l'encre et le fond de la page par défaut, jamais la couleur des étiquettes.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

const valeurs = Array.from({ length: 90 }, (_, i) => i % 7).join(', '), noms = Array.from({ length: 90 }, (_, i) => `"J${i}"`).join(', ');
const graphique = `graphique en courbe ventes avec etiquettes [${noms}] et description "Ventes."`;
const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable ventes = [${valeurs}]
    bloc avec style "calme" :
        ${graphique}
    bloc avec style "libre" :
        ${graphique}
    bloc avec style "peinte" :
        ${graphique}
`;
const CSS = `:root{--humalis-encre:#eeeeee;--humalis-page:#101010}
body{margin:0}
.calme .humalis-graphique-navigation{display:none}
.humalis-graphique-etiquette{fill:#888888}
.peinte .humalis-graphique-bulle{background:#123456;color:#fedcba}`;
const produire = (generer: unknown): Map<string, string> => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return (generer as (a: unknown, o: unknown) => { fichiers: Map<string, string> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers;
};

describe('un graphique qui défile, et le CSS du projet', () => {
  it.skipIf(!avecSwift)('Mac : les boutons cachés par le CSS n’ont ni dessin ni place ; la bulle a les couleurs de la page, ou celles du CSS', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-graphique-css-'));
    try {
      const f = produire(genererProjetApple);
      const styles = [...f.get('Essai/Pages/PageAccueil.swift')!.matchAll(/GraphiqueDessineHumalis\(.*?, styles: (\[.*?\])(?:, nomEtiquettes|\)\.itemHumalis)/g)].map((m) => m[1]!);
      expect(styles.length).toBeGreaterThanOrEqual(3);
      const sources = [...f].filter(([c]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(c)).map(([c, t]) => { const x = join(d, c); mkdirSync(dirname(x), { recursive: true }); writeFileSync(x, t); return x; });
      const un = (nom: string, s: string) => `let ${nom} = GraphiqueDessineHumalis(genre: .courbe, titre: "Essai", description: "", etiquettes: (0..<90).map { "J\\($0)" }, series: [SerieHumalis(nom: "Ventes", valeurs: (0..<90).map { Double($0 % 7) })], couleurs: [""], styles: ${s})`;
      const [calme, libre, peinte] = [...new Set(styles)];
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor func hauteur(_ v: GraphiqueDessineHumalis) -> Int {
    let h = NSHostingView(rootView: v.environment(\\.echelleHumalis, 1).frame(width: 640)); h.layoutSubtreeIfNeeded(); return Int(h.fittingSize.height.rounded())
}
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    ${un('calme', calme!)}
    ${un('libre', libre!)}
    ${un('peinte', peinte!)}
    func hexa(_ c: Color) -> String { let n = NSColor(c).usingColorSpace(.sRGB)!; return [n.redComponent, n.greenComponent, n.blueComponent].map { String(format: "%02x", Int(($0 * 255).rounded())) }.joined() }
    print("boutons", hauteur(libre) - hauteur(calme))
    for (nom, g) in [("libre", libre), ("peinte", peinte)] { let b = g.couleursDeLaBulle("l"); print(nom, hexa(b.fond), hexa(b.encre)) }
}
`);
      const c = spawnSync('swiftc', ['-swift-version', '6', '-disable-sandbox', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      expect(sortie).toContain('boutons 48');
      expect(sortie).toContain('libre eeeeee 101010');
      expect(sortie).toContain('peinte 123456 fedcba');
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);

  it('Windows : les mêmes parties arrivent à la page, et le dessin les lit', () => {
    const f = produire(genererProjetWindows), page = f.get('Pages/PageAccueil.cs')!, dessin = f.get('Humalis/GraphiqueDessine.cs')!;
    const style = (rang: number, cle: string) => [...page.matchAll(new RegExp(`\\["${cle}"\\] = StylesDessines\\.(s\\d+)`, 'g'))][rang]?.[1];
    const valeur = (nom?: string) => new RegExp(`\\b${nom} = [^\\n]*`).exec([...f.values()].filter((t) => typeof t === 'string').join('\n'))?.[0] ?? '';
    expect(style(0, 'navigation')).toBeDefined();
    expect(valeur(style(0, 'navigation'))).toContain('none');
    expect(valeur(style(1, 'navigation'))).not.toContain('none');
    expect(style(0, 'bulle')).not.toBe(style(2, 'bulle'));
    expect(dessin).toContain('S("navigation").D != "none"');
    expect(dessin).toContain('GetValueOrDefault("bulle")');
  });
});
