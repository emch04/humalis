/** Pages dessinées sur Apple : badge, chargement et compteur suivent leur CSS ; ce qui garde l'allure du système garde sa place ; une ombre intérieure floue se voit. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 900 par 700 :
    variable n = 2
    variable note = 3
    titre "A"
    badge "Neuf" avec style "pastille"
    chargement "Lecture" avec style "roue"
    chargement
    compteur n avec minimum 0 et maximum 5 et style "pas" et description "Places"
    etoiles note avec modifiable et style "notes"
    progression 40 avec maximum 100 et style "barre"
`;
const CSS = '.pastille{padding:2px 9px;border-radius:9px;background:#0a0}.roue{color:#00f}.pas{display:flex;gap:6px}.notes{margin:12px 0}.barre{height:6px}';
function produire() {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) });
}

it('chacun est dessiné, et le système n’est annoncé que pour ce qui le garde', () => {
  const { fichiers, diagnostics } = produire() as unknown as { fichiers: Map<string, string>; diagnostics?: { message: string }[] };
  const page = String([...fichiers].find(([c]) => c.endsWith('PageAccueil.swift'))![1]);
  expect(page).toMatch(/TexteCalculeHumalis\("Neuf"/);
  expect(page).toMatch(/ChargementDessineHumalis\(s: .*nom: "Lecture"\)/);
  expect(page).toMatch(/CompteurDessineHumalis\(s: .*valeur: .*, minimum: 0, maximum: 5, description: "Places"\)/);
  expect(page).toMatch(/Group \{\s+EtoilesHumalis\(note: \$note[\s\S]*?\}\s+\.itemHumalis\(/);
  const avis = JSON.stringify(diagnostics ?? []);
  for (const g of ['badge', 'chargement', 'compteur', 'progression']) expect(avis).not.toContain(`« ${g} »`);
});

it('sur Windows aussi, badge et chargement suivent leur CSS', () => {
  const { application } = compiler(SOURCE);
  const page = String((genererProjetWindows(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) } as never).fichiers as Map<string, unknown>).get('Pages/PageAccueil.cs'));
  expect(page).toMatch(/Dessin\.Boite\([^\n]*Dessin\.Texte\([^\n]*"Neuf"\)\)/);
  expect(page).toMatch(/Dessin\.Chargement\([^\n]*"Lecture", true\)/);
  expect(page).not.toMatch(/UI\.(Badge|Chargement)\(/);
});

describe.skipIf(!avecSwift)('dans une vraie fenêtre Mac', () => {
  it('toute la page se compile, et l’ombre intérieure assombrit le bord, pas le milieu', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-petits-'));
    try {
      const sources = [...(produire().fichiers as Map<string, unknown>)].filter(([n, t]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n) && typeof t === 'string').map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let s = StyleHumalis.lire("{\\"d\\":\\"block\\",\\"la\\":{\\"p\\":200},\\"ha\\":{\\"p\\":100},\\"fo\\":[{\\"c\\":[1,1,1,1]}],\\"om\\":[{\\"x\\":0,\\"y\\":4,\\"f\\":12,\\"e\\":0,\\"c\\":[0,0,0,0.6],\\"i\\":true}]}")
    let f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 200, height: 100), styleMask: [.borderless], backing: .buffered, defer: false)
    f.contentView = NSHostingView(rootView: BoiteHumalis(s) { EmptyView() }.frame(width: 200, height: 100).ignoresSafeArea())
    f.orderBack(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(0.6))
    let v = f.contentView!, r = v.bitmapImageRepForCachingDisplay(in: v.bounds)!
    v.cacheDisplay(in: v.bounds, to: r)
    func gris(_ y: Double) -> Int { Int((r.colorAt(x: r.pixelsWide / 2, y: Int(Double(r.pixelsHigh) * y))?.usingColorSpace(.sRGB)?.redComponent ?? -1) * 100) }
    print(gris(0.02), gris(0.5), gris(0.98))
}
`);
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 6)).toEqual([]);
      const [haut, milieu, bas] = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split(' ').map(Number) as [number, number, number];
      expect(milieu).toBeGreaterThanOrEqual(99);
      expect(haut).toBeLessThan(75);
      expect(bas).toBeGreaterThan(haut + 10);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});
