import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/** Un élément qui change au survol et suit le thème : au changement de thème, il montre le nouveau tout de suite, sans qu'on quitte la page. */
const CSS = 'body{margin:0}.humalis-page{padding:0;margin:0;max-width:none}.choix{width:100px;height:100px;background:#00ff00}.choix:hover{opacity:.9}.choix.mis{background:#ff0000}';
const SOURCE = programme('utiliser style "./page.css"', '', 'variable repos = 0 avec partagee', '', 'composant "Choix" :', '>bouton "Sombre" avec nom "sombre" et style "choix" et style "mis" si theme est sombre', '>quand l\'utilisateur clique sur "sombre" :', '>>changer repos par 0', '>>changer theme par sombre', '', 'composant "Menu" :', '>variable ouvert = vrai', '>bouton "Ouvrir" avec nom "ouvrir"', '>quand l\'utilisateur clique sur "ouvrir" :', '>>changer ouvert par faux', '>si ouvert :', '>>bloc avec style "menu" :', '>>>texte "Apparence"', '>>>Choix', '', 'page "accueil" dessinee pour 390 par 800 :', '>Menu');

describe('le thème lu dans un élément qui suit la souris, sur Apple', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('l’élément suit le thème aussitôt (vraie fenêtre)', () => {
    const c = compiler(SOURCE);
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
    const d = mkdtempSync(join(tmpdir(), 'humalis-theme-'));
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
struct Racine: View { var body: some View { PageAccueil().frame(width: 390, height: 800).preferredColorScheme(Apparence.commun.schema) } }
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    Apparence.commun.definir(.clair)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 390, height: 800), styleMask: [.borderless], backing: .buffered, defer: false)
    let vue = NSHostingView(rootView: Racine())
    fenetre.contentView = vue
    fenetre.orderFront(nil)
    @MainActor func teinte() -> String {
        RunLoop.main.run(until: Date().addingTimeInterval(1.2))
        let image = vue.bitmapImageRepForCachingDisplay(in: vue.bounds)!
        vue.cacheDisplay(in: vue.bounds, to: image)
        var rouge = 0, vert = 0
        for y in stride(from: 0, to: image.pixelsHigh, by: 4) { for x in stride(from: 0, to: image.pixelsWide, by: 4) {
            guard let c = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) else { continue }
            if c.redComponent > 0.8 && c.greenComponent < 0.3 { rouge += 1 }
            if c.greenComponent > 0.8 && c.redComponent < 0.6 && c.blueComponent < 0.6 { vert += 1 }
        } }
        return rouge > 200 && vert == 0 ? "rouge" : vert > 200 && rouge == 0 ? "vert" : "\\(rouge) \\(vert)"
    }
    print("clair", teinte())
    Apparence.commun.definir(.sombre); print("sombre", teinte())
    Apparence.commun.definir(.clair); print("clair", teinte())
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } }).stdout;
      expect(sortie.trim().split('\n')).toEqual(['clair vert', 'sombre rouge', 'clair vert']);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
