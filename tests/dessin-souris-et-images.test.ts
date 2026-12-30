/** Pages dessinées : curseur, texte à copier, cadrage d'une image, taille d'une icône en masque, et bulle d'un bouton sans texte, sur les trois cibles. */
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

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 900 par 700 :
    titre "A"
    texte "ABCD-1234" avec style "code"
    image "https://exemple.fr/a.png" avec style "photo" et description "Un visage"
    bouton icone "supprimer" avec nom "Supprimer" et style "poubelle"
    bouton "Ouvrir" avec style "ouvrir"
`;
const CSS = `.code { user-select: all; cursor: text; }
.photo { width: 100px; height: 60px; object-fit: cover; object-position: 50% 10%; }
.poubelle { width: 40px; height: 40px; cursor: pointer; }
.ouvrir::before { content: ""; display: inline-block; width: 40px; height: 40px; background: #0a0; -webkit-mask-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 10 10'%3E%3Cpath d='M0 0H10V10H0Z'/%3E%3C/svg%3E"); -webkit-mask-size: 16px 16px; -webkit-mask-position: center; }
`;
const { application, diagnostics } = compiler(SOURCE);
const options = { nom: 'Essai', source: 'a.humalis', identifiant: 'fr.essai.a', fichiersStyle: new Map([['./e.css', CSS]]) };
const apple = genererProjetApple(application!, options).fichiers as Map<string, unknown>;
const android = genererProjetAndroid(application!, options as never).fichiers as Map<string, unknown>;
const windows = genererProjetWindows(application!, options as never).fichiers as Map<string, unknown>;
const tout = (f: Map<string, unknown>) => [...f.values()].filter((t) => typeof t === 'string').join('\n').replaceAll('""', '"').replaceAll('\\"', '"');

it('le CSS arrive sur les trois cibles', () => {
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  for (const cible of [apple, android, windows]) {
    const t = tout(cible);
    expect(t).toContain('"cu":"text"');
    expect(t).toContain('"se":true');
    expect(t).toContain('"oj":[0.5,0.1]');
    expect(t).toMatch(/"ic":0[^\n]*"fip":\{"n":"+,"w":\{"p":16\},"h":\{"p":16\}/);
  }
  expect(tout(apple)).toContain('visee: UnitPoint(x: 0.5, y: 0.1)');
  expect(tout(apple)).toMatch(/\.accessibilityLabel\((.*)\)\n\s*\.bulleHumalis\(\1\)/);
});

describe.skipIf(manqueCompose() !== null)('Android', () => {
  it('le projet se compile', () => {
    expect(compilerCompose(android)).toEqual([]);
  }, 600_000);
});

describe.skipIf(!avecSwift)('Mac', () => {
  it('« object-position » montre le haut, et l’icône d’un masque garde sa taille', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-souris-'));
    try {
      const sources = [...apple].filter(([n, t]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n) && typeof t === 'string').map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor func image(_ v: some View, _ l: CGFloat, _ h: CGFloat) async -> NSBitmapImageRep {
    let f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: l, height: h), styleMask: [.borderless], backing: .buffered, defer: false)
    f.contentView = NSHostingView(rootView: v.frame(width: l, height: h).ignoresSafeArea())
    f.orderBack(nil)
    try? await Task.sleep(for: .milliseconds(700))
    let r = f.contentView!.bitmapImageRepForCachingDisplay(in: f.contentView!.bounds)!
    f.contentView!.cacheDisplay(in: f.contentView!.bounds, to: r)
    return r
}
@MainActor func essai() async {
    NSApplication.shared.setActivationPolicy(.prohibited)
    // Une image haute : rouge en haut, bleue en bas.
    let src = NSImage(size: NSSize(width: 100, height: 300), flipped: true) { _ in NSColor.red.setFill(); NSRect(x: 0, y: 0, width: 100, height: 150).fill(); NSColor.blue.setFill(); NSRect(x: 0, y: 150, width: 100, height: 150).fill(); return true }
    let png = NSBitmapImageRep(data: src.tiffRepresentation!)!.representation(using: .png, properties: [:])!
    @MainActor func teinte(_ v: UnitPoint) async -> String {
        let r = await image(ImageHumalis(source: .adresse("data:image/png;base64," + png.base64EncodedString()), ajustement: .remplir, visee: v).frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity).clipped(), 100, 60)
        let c = r.colorAt(x: r.pixelsWide / 2, y: r.pixelsHigh / 2)!.usingColorSpace(.sRGB)!
        return c.redComponent > c.blueComponent ? "rouge" : "bleu"
    }
    print(await teinte(UnitPoint(x: 0.5, y: 0.1)), await teinte(UnitPoint(x: 0.5, y: 0.9)))
    let s = StyleHumalis.lire("{\\"d\\":\\"block\\",\\"la\\":{\\"p\\":40},\\"ha\\":{\\"p\\":40},\\"fo\\":[{\\"c\\":[0,0.6,0,1]}],\\"ic\\":0,\\"fip\\":{\\"n\\":\\"\\",\\"w\\":{\\"p\\":16},\\"h\\":{\\"p\\":16},\\"x\\":{\\"c\\":50},\\"y\\":{\\"c\\":50}}}")
    let r = await image(BoiteHumalis(s) { EmptyView() }, 40, 40), k = r.pixelsWide / 40
    print((0..<40).filter { (r.colorAt(x: ($0 * k) + k / 2, y: 20 * k)?.alphaComponent ?? 0) > 0.5 }.count)
    exit(0)
}
Task { @MainActor in await essai() }
RunLoop.main.run()
`);
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 6)).toEqual([]);
      expect(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n')).toEqual(['rouge bleu', '16']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});
