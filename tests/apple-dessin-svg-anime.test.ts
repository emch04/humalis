import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défauts 84 et 85, affichés pour de vrai (Swift, Mac) : un fond SVG avec un <style>, des @keyframes et un groupe coloré.
 * Avant, le <style> n'était pas lu : le trait prenait le remplissage noir par défaut, le rond du groupe était noir, et rien
 * ne bougeait. Maintenant, une lumière avance sur la ligne, et le rond a la couleur de son groupe.
 */
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 100" preserveAspectRatio="xMidYMid slice">
<style>.l{fill:none;stroke:#ffffff;stroke-width:16;stroke-linecap:butt;stroke-dasharray:40 2000;stroke-dashoffset:40;animation:c 4s linear infinite}
@keyframes c{from{stroke-dashoffset:40}to{stroke-dashoffset:-400}}</style>
<path class="l" stroke="none" fill="none" d="M0 50 L400 50"/><g fill="#00ff00"><circle cx="380" cy="20" r="12"/></g></svg>`;
const MEDIAS = new Map<string, unknown>([['./images/pouls.svg', { genre: 'image', dossier: true, contenu: Buffer.from(SVG).toString('base64') }]]);
const CSS = 'body { margin: 0; } .humalis-page { padding: 0; margin: 0; max-width: none; }\n.scene { height: 100px; background: url("/images/pouls.svg") 50% 50% / cover no-repeat, #800000; }';
const SOURCE = programme('utiliser dossier "./images"', 'utiliser style "./page.css"', '', 'page "accueil" dessinee pour 400 par 300 :', '>bloc avec style "scene" :', '>>texte ""');

describe('un fond SVG animé, dans une page dessinée', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]), medias: MEDIAS as never });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('sur Mac : la lumière avance, le rond est vert, rien de noir', () => {
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-svg-anime-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, contenu);
        sources.push(chemin);
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 400, height: 300), styleMask: [.borderless], backing: .buffered, defer: false)
    let vue = NSHostingView(rootView: PageAccueil().frame(width: 400, height: 300))
    fenetre.contentView = vue
    fenetre.orderFront(nil)
    for attente in [1.0, 1.0] {
        RunLoop.main.run(until: Date().addingTimeInterval(attente))
        let image = vue.bitmapImageRepForCachingDisplay(in: vue.bounds)!
        vue.cacheDisplay(in: vue.bounds, to: image)
        let k = CGFloat(image.pixelsWide) / vue.bounds.width
        var blanc = (Int.max, -1), vert = 0, noir = 0
        for y in 0..<Int(100 * k) { for x in 0..<image.pixelsWide {
            guard let c = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) else { continue }
            if c.redComponent > 0.9 && c.greenComponent > 0.9 && c.blueComponent > 0.9 { blanc = (min(blanc.0, x), max(blanc.1, x)) }
            if c.greenComponent > 0.8 && c.redComponent < 0.6 && c.blueComponent < 0.6 { vert += 1 }
            if c.redComponent < 0.1 && c.greenComponent < 0.1 && c.blueComponent < 0.1 { noir += 1 }
        } }
        print("image", Int(CGFloat(blanc.0) / k), Int(CGFloat(blanc.1 - blanc.0 + 1) / k), vert, noir)
    }
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      const images = [...sortie.matchAll(/^image (-?\d+) (-?\d+) (\d+) (\d+)$/gm)].map((m) => m.slice(1).map(Number));
      expect(images, sortie).toHaveLength(2);
      const [a, b] = images as [number[], number[]];
      // Une lumière de 40 points sur la ligne, plus loin une seconde après (4 s pour 440 points : environ 110 points).
      expect(a[1], sortie).toBeGreaterThan(20);
      expect(a[1], sortie).toBeLessThan(60);
      expect(b[0]! - a[0]!, sortie).toBeGreaterThan(60);
      // Le rond du groupe est vert, et plus rien n'est noir.
      expect(a[2], sortie).toBeGreaterThan(50);
      expect(a[3], sortie).toBe(0);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
