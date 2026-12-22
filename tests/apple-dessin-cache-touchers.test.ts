import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Un élément caché par le CSS (« display: none ») recevait encore le toucher sur iPhone : sans place dans sa boîte, SwiftUI le posait
 * au milieu, et sa zone tactile de 44 points couvrait le bouton voisin (un bouton ouvrait celui d’à côté). Il est maintenant posé sans taille dans le
 * coin, et ne reçoit ni le toucher ni VoiceOver.
 */
const SOURCE = programme('utiliser style "./page.css"', '',
  'page "accueil" dessinee pour 390 par 800 :', '>variable masquer = vrai', '>titre "Essai"',
  '>bloc avec style "navigation" :', '>>bouton "Un"', '>>bouton "Assistant"', '>>bouton "Cles" avec style "cache" si masquer',
  '>quand l\'utilisateur clique sur "Assistant" :', '>>afficher "assistant"', '>quand l\'utilisateur clique sur "Cles" :', '>>afficher "cles"');
const CSS = '.navigation { display:grid; grid-template-columns:1fr 66px 1fr; height:60px; }\n.cache { display:none; }\n.navigation button { height:60px; }';

describe('Apple, page dessinée : un élément caché ne reçoit pas le toucher', () => {
  it('ni toucher ni VoiceOver, et une place sans taille', () => {
    const item = DESSIN_SWIFT.slice(DESSIN_SWIFT.indexOf('func itemHumalis('), DESSIN_SWIFT.indexOf('private func fini('));
    expect(item).toContain('.allowsHitTesting(s.d != "none").accessibilityHidden(s.d == "none")');
    expect(DESSIN_SWIFT).toContain('for i in subviews.indices where !places.contains(i) { subviews[i].place(at: bounds.origin, anchor: .topLeading, proposal: .zero) }');
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('dans une vraie fenêtre Mac, avec la zone tactile de l’iPhone : le bouton caché ne couvre pas Assistant', () => {
    const c = compiler(SOURCE);
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
    const d = mkdtempSync(join(tmpdir(), 'humalis-cache-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of fichiers) {
        if (!/\/(Humalis|Pages)\/\w+\.swift$/.test(nom)) continue;
        let t = String(texte);
        // La zone tactile de 44 points de l'iPhone, reprise sur le Mac.
        if (nom.endsWith('/Dessin.swift')) t = t.replace('struct CibleTactileHumalis: ViewModifier {\n    #if os(iOS)', 'struct CibleTactileHumalis: ViewModifier {\n    #if true');
        // Chaque bouton dit sa place dans la fenêtre.
        // (avant « itemHumalis », qui doit rester le dernier : sa valeur ne traverse pas onGeometryChange).
        if (nom.endsWith('/PageAccueil.swift')) t = t.replace(/(\n\s*)(\.itemHumalis\([^\n]*\)\n\s*\.accessibilityIdentifier\("(bouton_(?:assistant|cles))"\))/g, '$1.onGeometryChange(for: CGRect.self, of: { $$0.frame(in: .global) }) { print("$3", Int($$0.minX), Int($$0.minY), Int($$0.width), Int($$0.height)) }$1$2');
        const f = join(d, nom);
        mkdirSync(dirname(f), { recursive: true });
        writeFileSync(f, t);
        sources.push(f);
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let w = NSWindow(contentRect: .init(x: -4000, y: 0, width: 390, height: 500), styleMask: [.titled], backing: .buffered, defer: false)
w.contentView = NSHostingView(rootView: PageAccueil()); w.orderFrontRegardless()
DispatchQueue.main.asyncAfter(deadline: .now() + 2) { exit(0) }
app.run()
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-Onone', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr.slice(-3000)).toBe(0);
      const lu = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 30_000 }).stdout;
      const place = (id: string) => lu.trim().split('\n').filter((l) => l.startsWith(`${id} `)).at(-1)!.split(' ').slice(1).map(Number) as [number, number, number, number];
      const [cx, cy, cw, ch] = place('bouton_assistant');
      const [kx, ky, kw, kh] = place('bouton_cles');
      expect(cw).toBeGreaterThan(0);
      expect(ch).toBeGreaterThan(0);
      expect([kw, kh]).toEqual([0, 0]);
      // Ni dedans, ni au milieu de la barre.
      expect(kx >= cx && kx <= cx + cw && ky >= cy && ky <= cy + ch).toBe(false);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);
});
