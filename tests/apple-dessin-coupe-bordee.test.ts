import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * « overflow: hidden » avec une bordure et des coins ronds : un navigateur coupe au dedans de la bordure. Le dessin d'Apple
 * coupait au bord extérieur : une photo de profil ronde était aplatie sur ses quatre côtés et passait sur la bordure dans les coins.
 */
const CSS = [
  'body { margin: 0; } .humalis-page { padding: 0; margin: 0; max-width: none; }',
  '.rond { box-sizing: border-box; width: 200px; height: 200px; overflow: hidden; border-radius: 50%; border: 20px solid #0000ff; }',
  '.photo { width: 100%; height: 160px; background: #ff0000; }',
].join('\n');
const SOURCE = programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 390 par 800 :', '>bloc avec style "rond" :', '>>bloc avec style "photo" :', '>>>texte ""');

describe('une boîte ronde et bordée coupe au dedans de sa bordure, sur Apple', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le contenu reste rond et ne couvre jamais la bordure (vraie fenêtre)', () => {
    const c = compiler(SOURCE);
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
    const d = mkdtempSync(join(tmpdir(), 'humalis-rond-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, contenu);
        sources.push(chemin);
      }
      // Du centre vers un coin (45°) puis vers un côté : la couleur à chaque distance.
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 390, height: 800), styleMask: [.borderless], backing: .buffered, defer: false)
    let vue = NSHostingView(rootView: PageAccueil().frame(width: 390, height: 800))
    fenetre.contentView = vue
    fenetre.orderFront(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(1.5))
    let image = vue.bitmapImageRepForCachingDisplay(in: vue.bounds)!
    vue.cacheDisplay(in: vue.bounds, to: image)
    let k = CGFloat(image.pixelsWide) / vue.bounds.width
    var x0 = Int.max, x1 = -1, y0 = Int.max, y1 = -1
    func teinte(_ x: Int, _ y: Int) -> String {
        guard let c = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) else { return "?" }
        return c.redComponent > 0.8 && c.blueComponent < 0.3 ? "rouge" : c.blueComponent > 0.8 && c.redComponent < 0.3 ? "bleu" : "autre"
    }
    for y in 0..<image.pixelsHigh { for x in 0..<image.pixelsWide where teinte(x, y) == "bleu" { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) } }
    print("taille", Int(CGFloat(x1 - x0 + 1) / k), Int(CGFloat(y1 - y0 + 1) / k))
    for (nom, dx, dy) in [("coin", 0.7071, 0.7071), ("cote", 1.0, 0.0), ("bas", 0.0, 1.0)] {
        print(nom, [70.0, 90.0].map { r in teinte(Int(CGFloat(x0 + x1) / 2 + r * dx * k), Int(CGFloat(y0 + y1) / 2 + r * dy * k)) }.joined(separator: " "))
    }
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      // Le contenu va jusqu'à 80 points du centre, puis 20 points de bordure, dans toutes les directions.
      expect(sortie.trim().split('\n')).toEqual(['taille 200 200', 'coin rouge bleu', 'cote rouge bleu', 'bas rouge bleu']);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
