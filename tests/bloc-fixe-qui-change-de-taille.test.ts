import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

const SOURCE = `site :
    nom "Essai"
utiliser style "./s.css"
page "accueil" dessinee pour 390 par 844 :
    bloc avec style "actions" :
        bloc avec style "pilule" :
            bouton "Nouveau projet" avec style "neuf"
    bloc avec style "long" :
        texte "Bonjour"
`;
const CSS = `html { container-type:scroll-state; }
body { margin:0; background:#fff; }
.actions { position:fixed; right:18px; bottom:80px; display:flex; flex-direction:column; align-items:stretch; }
.pilule { display:flex; width:auto; max-width:330px; height:64px; overflow:hidden; border-radius:32px; background:#000; transition:max-width 2.4s cubic-bezier(.34,1.4,.5,1); }
.neuf { flex:none; height:64px; padding:0 26px 0 60px; border:0; background:none; color:#fff; font-size:17px; white-space:nowrap; }
.long { height:2400px; }
@container scroll-state(scrolled: block-end) { .pilule.pilule { max-width:64px; } }`;

/** Photographie la page pendant le changement (lent, pour un ordinateur chargé), et rend les bords noirs de la pilule. */
const MESURE = `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.accessory)
    let hote = NSHostingView(rootView: PageAccueil().frame(width: 390, height: 844))
    hote.frame = NSRect(x: 0, y: 0, width: 390, height: 844)
    let f = NSWindow(contentRect: NSRect(x: -3000, y: 0, width: 390, height: 844), styleMask: [.borderless], backing: .buffered, defer: false)
    f.contentView = hote; f.orderBack(nil)
    func attendre(_ s: Double) { RunLoop.main.run(until: Date(timeIntervalSinceNow: s)) }
    func bords() -> [Int] {
        guard let i = hote.bitmapImageRepForCachingDisplay(in: hote.bounds) else { return [] }
        hote.cacheDisplay(in: hote.bounds, to: i)
        let e = Double(i.pixelsWide) / 390, y = Int((844 - 80 - 58) * e)
        let noirs = (0..<i.pixelsWide).filter { x in i.colorAt(x: x, y: y).map { $0.alphaComponent > 0.5 && $0.brightnessComponent < 0.5 } ?? false }
        return noirs.isEmpty ? [] : [Int(Double(noirs.first!) / e), Int(Double(noirs.last!) / e)]
    }
    attendre(0.8)
    var tout: [[[Int]]] = [[bords()]]
    for sens in [1, 2] {
        DefilementHumalis.commun.poser(sens, anime: true)
        var l: [[Int]] = []; let t = Date()
        while Date().timeIntervalSince(t) < 3.6 { attendre(0.045); l.append(bords()) }
        tout.append(l)
    }
    print(String(data: try! JSONEncoder().encode(tout), encoding: .utf8)!)
}
`;

describe('un bloc « position: fixed » accroché à droite, dont le contenu change de largeur avec une « transition »', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le bord droit ne bouge pas ; le bord gauche glisse, rebondit au repli et s’arrête au texte à l’ouverture', () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((x) => x.gravite === 'erreur').map((x) => x.message)).toEqual([]);
    const { fichiers } = genererProjetApple(application as never, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./s.css', CSS]]) } as never);
    const d = mkdtempSync(join(tmpdir(), 'bloc-fixe-'));
    try {
      const sources: string[] = [join(d, 'main.swift')];
      writeFileSync(sources[0]!, MESURE);
      for (const [chemin, code] of fichiers) {
        if (!chemin.startsWith('Essai/') || !chemin.endsWith('.swift') || chemin.endsWith('EssaiApp.swift')) continue;
        mkdirSync(dirname(join(d, chemin)), { recursive: true });
        writeFileSync(join(d, chemin), String(code));
        sources.push(join(d, chemin));
      }
      const c = spawnSync('swiftc', ['-Onone', '-swift-version', '5', '-target', `${process.arch === 'arm64' ? 'arm64' : 'x86_64'}-apple-macos14.0`, '-module-name', 'Essai', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'mesure'), ...sources], { encoding: 'utf8' });
      expect(c.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
      const [[repos], repli, ouverture] = JSON.parse(spawnSync(join(d, 'mesure'), { encoding: 'utf8' }).stdout.trim().split('\n').at(-1)!) as [number, number][][];
      const [gauche, droite] = repos!;
      // Un rond de 64 points, lu près de son bord haut : la corde y fait une quarantaine de points.
      const replie = droite! - 40;
      // Le bord droit ne bouge pas. Seul le rebond le fait paraître plus loin : sous 64 points, l'arrondi se resserre et la corde lue
      // s'allonge de 5 points au plus. Un navigateur donne les mêmes positions, au point près (330 à gauche, 363 à droite, puis 321 et 358).
      for (const l of [repli!, ouverture!]) for (const [g, x] of l) {
        expect(x - droite!, `${g} à ${x}`).toBeGreaterThanOrEqual(-1);
        expect(x - droite!, `${g} à ${x}`).toBeLessThanOrEqual(g > replie + 3 ? 6 : 1);
      }
      const entre = (l: [number, number][]) => l.filter(([x]) => x > gauche! + 8 && x < replie - 8).length;
      expect(entre(repli!)).toBeGreaterThanOrEqual(2);
      expect(entre(ouverture!)).toBeGreaterThanOrEqual(2);
      // Au repli, la courbe dépasse son arrivée, puis y revient.
      expect(Math.max(...repli!.map(([x]) => x))).toBeGreaterThan(repli!.at(-1)![0] + 5);
      // À l'ouverture, « max-width » dépasse aussi la sienne, mais le texte borne la largeur : la pilule s'arrête net, comme dans un navigateur.
      expect(Math.min(...ouverture!.map(([x]) => x))).toBeGreaterThanOrEqual(gauche! - 1);
      expect(Math.abs(ouverture!.at(-1)![0] - gauche!)).toBeLessThanOrEqual(1);
      expect(Math.abs(repli!.at(-1)![0] - replie)).toBeLessThanOrEqual(8);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 180_000);
});
