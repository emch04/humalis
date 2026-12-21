import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Des volutes de fumée, affichées pour de vrai (Swift, Mac), comme sur un site. Un cercle et une ellipse remplis
 * d'un dégradé radial par une classe, floutés, qui montent et grossissent (@keyframes sur transform et opacity, autour de
 * transform-origin en pixels, avec animation-delay). Elles doivent se voir, et monter d'une capture à l'autre.
 */
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice">
<style>.volute{fill:url(#volute);filter:url(#flou-fumee);transform-origin:200px 250px;opacity:0;animation:monte 4s linear infinite}
.v2{animation-delay:.5s}
@keyframes monte{0%{opacity:0;transform:translate(0px,0px) scale(.5)}10%{opacity:1}60%{opacity:1;transform:translate(0px,-100px) scale(1.2)}100%{opacity:0;transform:translate(20px,-180px) scale(1.8)}}</style>
<defs><filter id="flou-fumee"><feGaussianBlur stdDeviation="3"/></filter><radialGradient id="volute"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#ffffff" stop-opacity=".8"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient></defs>
<circle class="volute v1" cx="200" cy="250" r="30"/><ellipse class="volute v2" cx="200" cy="250" rx="34" ry="26"/></svg>`;
const MEDIAS = new Map<string, unknown>([['./images/fumee.svg', { genre: 'image', dossier: true, contenu: Buffer.from(SVG).toString('base64') }]]);
const CSS = 'body { margin: 0; } .humalis-page { padding: 0; margin: 0; max-width: none; }\n.scene { height: 300px; background: url("/images/fumee.svg") 50% 100% / cover no-repeat, #000000; }';
const SOURCE = programme('utiliser dossier "./images"', 'utiliser style "./page.css"', '', 'page "accueil" dessinee pour 400 par 300 :', '>bloc avec style "scene" :', '>>texte ""');

describe('des volutes de fumée d\'un fond SVG, dans une page dessinée', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]), medias: MEDIAS as never });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('sur Mac : les volutes se voient et montent', () => {
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-svg-volutes-'));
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
/** Ce que l'écran montre : les calques tels que le système les anime à cet instant, pas leurs valeurs de repos. */
@MainActor func photographier(_ vue: NSView) -> NSBitmapImageRep {
    let image = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(vue.bounds.width), pixelsHigh: Int(vue.bounds.height), bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    let ctx = NSGraphicsContext(bitmapImageRep: image)!.cgContext
    CATransaction.flush()
    let calque = vue.layer!.presentation() ?? vue.layer!
    if calque.contentsAreFlipped() { ctx.translateBy(x: 0, y: vue.bounds.height); ctx.scaleBy(x: 1, y: -1) }
    calque.render(in: ctx)
    return image
}
/** Les secondes de processeur prises par ce programme depuis son départ. */
func travail() -> Double {
    var u = rusage()
    getrusage(RUSAGE_SELF, &u)
    return Double(u.ru_utime.tv_sec + u.ru_stime.tv_sec) + Double(u.ru_utime.tv_usec + u.ru_stime.tv_usec) / 1e6
}
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 400, height: 300), styleMask: [.borderless], backing: .buffered, defer: false)
    let vue = NSHostingView(rootView: PageAccueil().frame(width: 400, height: 300))
    fenetre.contentView = vue
    fenetre.orderFront(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(1))
    let avant = travail()
    RunLoop.main.run(until: Date().addingTimeInterval(3))
    print("travail", Int((travail() - avant) / 3 * 1000))
    for attente in [1.0, 0.5] {
        RunLoop.main.run(until: Date().addingTimeInterval(attente))
        let image = photographier(vue)
        let k = CGFloat(image.pixelsWide) / vue.bounds.width
        // Un point sur deux de la page (la lecture de chaque pixel prendrait plusieurs secondes entre deux captures).
        var clairs = 0, somme = 0.0
        for y in stride(from: 0, to: 300, by: 2) { for x in stride(from: 0, to: 400, by: 2) {
            guard let c = image.colorAt(x: Int(CGFloat(x) * k), y: Int(CGFloat(y) * k))?.usingColorSpace(.sRGB) else { continue }
            if c.redComponent > 0.3 { clairs += 1; somme += Double(y) }
        } }
        print("image", clairs, clairs > 0 ? Int(somme / Double(clairs)) : -1)
    }
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      const images = [...sortie.matchAll(/^image (\d+) (-?\d+)$/gm)].map((m) => m.slice(1).map(Number));
      expect(images, sortie).toHaveLength(2);
      // Le système anime seul les calques : au repos, l'app prend moins de 3 % d'un cœur (en millièmes ici).
      expect(Number(/^travail (\d+)$/m.exec(sortie)?.[1] ?? NaN), sortie).toBeLessThan(30);
      const [a, b] = images as [number[], number[]];
      // Les volutes se voient (de la fumée claire sur le noir), et leur milieu monte d'une capture à l'autre (environ 20 points
      // en une demi-seconde).
      expect(a[0], sortie).toBeGreaterThan(40);
      expect(b[0], sortie).toBeGreaterThan(40);
      expect(a[1]! - b[1]!, sortie).toBeGreaterThan(10);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
