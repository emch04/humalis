/** « champ date » et « champ heure » d'une page dessinée, sur Apple : la saisie du site, puis le calendrier du système. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';
import { avecSwift } from './aide-serveur-natif.js';

const CSS = 'body{margin:0}.humalis-page{padding:0;margin:0;max-width:none}.humalis-page .humalis-champ input{box-sizing:border-box;width:260px;height:48px;border:4px solid #ff0000;background:#00ff00;border-radius:0;padding:0 10px;color:#0000ff;font-size:16px}';
const cibles = dessins('    champ date "Jour"\n    champ heure "Heure"', CSS);
const page = [...cibles[0]!.fichiers].find(([n]) => n.endsWith('PageAccueil.swift'))![1] as string;

it('la saisie suit le CSS, et le sélecteur du système n’apparaît plus à sa place', () => {
  expect(page.match(/DateDessineeHumalis\(s: [^,]+, libelle: "Jour", texte: [^,]+, genre: \.date/g)?.length).toBeGreaterThan(0);
  expect(page).toMatch(/DateDessineeHumalis\([^\n]*genre: \.heure/);
  expect(page).not.toContain('ChampDateHumalis');
});

it.skipIf(process.platform !== 'darwin' || !avecSwift)('Mac : à la taille et aux couleurs du site, vide puis rempli ; rien n’est choisi en l’ouvrant (vraie fenêtre)', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-date-'));
  try {
    const sources = [...cibles[0]!.fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    const style = /DateDessineeHumalis\(s: ([^,]+(?:\([^)]*\))?), libelle: "Jour"/.exec(page)![1]!;
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor final class Etat: ObservableObject { @Published var jour = "" }
struct Essai: View {
    @ObservedObject var e: Etat
    var body: some View { BoiteHumalis(StyleHumalis.racine) { DateDessineeHumalis(s: ${style}, libelle: "Jour", texte: $e.jour, genre: .date) }.frame(width: 600, height: 400, alignment: .topLeading) }
}
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 600, height: 400), styleMask: [.borderless], backing: .buffered, defer: false)
    let e = Etat(), vue = NSHostingView(rootView: Essai(e: e))
    fenetre.contentView = vue
    fenetre.orderFront(nil)
    @MainActor func mesurer(_ nom: String) {
        RunLoop.main.run(until: Date().addingTimeInterval(0.8))
        let image = vue.bitmapImageRepForCachingDisplay(in: vue.bounds)!
        vue.cacheDisplay(in: vue.bounds, to: image)
        let k = CGFloat(image.pixelsWide) / vue.bounds.width
        var x0 = Int.max, x1 = -1, y0 = Int.max, y1 = -1, encre = 0
        for y in 0..<image.pixelsHigh { for x in 0..<image.pixelsWide {
            guard let c = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB), c.alphaComponent > 0.5 else { continue }
            if c.redComponent > 0.8 && c.greenComponent < 0.3 { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) }
            if c.blueComponent > 0.6 && c.redComponent < 0.4 { encre += 1 }
        } }
        print(nom, Int((CGFloat(x1 - x0 + 1) / k).rounded()), Int((CGFloat(y1 - y0 + 1) / k).rounded()), encre > 60 ? "ecrit" : "blanc", e.jour.isEmpty ? "vide" : e.jour)
    }
    mesurer("sans")
    e.jour = "2026-11-08"
    mesurer("avec")
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 400_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 6).join('\n')).toBe(0);
    expect(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } }).stdout.trim().split('\n')).toEqual(['sans 260 48 ecrit vide', 'avec 260 48 ecrit 2026-11-08']);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 500_000);
verifierDessin([cibles[0]!, cibles[1]!]);
