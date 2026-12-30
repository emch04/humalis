/** Pages dessinées : une fenêtre se pose contre le bouton que son CSS nomme (« position-anchor »), et le suit, comme dans un navigateur. */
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

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Accueil"
    bouton "Joindre" avec style "plus"
    quand l'utilisateur clique sur "Joindre" :
        montrer "Pièces"
    texte "à côté" avec style "bulle"
    fenetre "Pièces" avec style "menu" :
        texte "Une image"
`;
const MENU = 'position:fixed;margin:0;position-anchor:--plus;inset:auto auto calc(anchor(top) + 10px) anchor(left)';
const css = (menu = MENU, bouton = 'anchor-name:--plus', reste = '') => `.plus{${bouton}}dialog.humalis-fenetre.menu{width:320px}@supports (position-anchor:--plus){dialog.humalis-fenetre.menu{${menu}}}${reste}`;
type Generer = (a: unknown, o: unknown) => { fichiers: Map<string, unknown>; diagnostics?: { message: string }[] };
function produire(generer: unknown, feuille = css()): Map<string, string> {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as Generer)(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', feuille]]) }).fichiers].map(([c, t]) => [c, String(t)]));
}
/** Le style de la fenêtre, tel que l'application le lit. */
const styleDuMenu = (generer: unknown, feuille?: string, repere = '"la":{"p":320}') => {
  for (const t of produire(generer, feuille).values()) for (const m of t.replaceAll('\\"', '"').matchAll(/\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g)) {
    if (m[0].includes(repere)) try { return JSON.parse(m[0]) as Record<string, unknown>; } catch { /* un autre texte */ }
  }
  return undefined;
};

describe.each([['Apple', genererProjetApple], ['Android', genererProjetAndroid], ['Windows', genererProjetWindows]] as const)('le CSS, %s', (_nom, generer) => {
  it('chaque bord dit sur quelle part du bouton il se mesure, et ce qui s’y ajoute', () => {
    expect(styleDuMenu(generer)).toMatchObject({ xa: '--plus', xc: [null, null, 0, 0], bo: { p: 10 }, le: { p: 0 } });
    expect(styleDuMenu(generer, css('position:fixed;margin:0;inset:calc(anchor(--plus bottom) + 4px) anchor(--plus right) auto auto'))).toMatchObject({ xa: '--plus', xc: [1, 1, null, null], to: { p: 4 }, ri: { p: 0 } });
  });
  it('la largeur et la hauteur du bouton se lisent, seules ou dans un calcul', () => {
    const lu = styleDuMenu(generer, css('position:fixed;margin:0;inset:calc(anchor(--plus bottom) + 4px) auto auto anchor(--plus left);width:anchor-size(--plus width);min-height:calc(anchor-size(--plus height) + 6px);max-width:777px'), '"lM":{"p":777}')!;
    expect([lu.xa, lu.xs, lu.la, lu.hm]).toEqual(['--plus', { la: 'l', hm: 'h' }, { p: 0 }, { p: 6 }]);
    const remplace = styleDuMenu(generer, css('position:fixed;margin:0;inset:anchor(--plus bottom) auto auto 0;width:anchor-size(--plus width);width:220px;max-width:777px'), '"lM":{"p":777}')!;
    expect([remplace.xs, remplace.la]).toEqual([undefined, { p: 220 }]);
  });
  it('sans bouton nommé, ou remplacé par un bord ordinaire : rien ne reste', () => {
    const sans = styleDuMenu(generer, css('position:fixed;margin:0;inset:auto auto anchor(top) anchor(left)'))!;
    expect([sans.xa, sans.xc, sans.bo, sans.le]).toEqual([undefined, undefined, undefined, undefined]);
    const remplace = styleDuMenu(generer, css(`${MENU};inset:auto auto 82px 14px`))!;
    expect([remplace.xc, remplace.bo, remplace.le]).toEqual([undefined, { p: 82 }, { p: 14 }]);
  });
});

describe.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('dans une vraie fenêtre Mac', () => {
  it('le menu est posé 10 points au-dessus du bouton, aligné à sa gauche, le suit, passe dessous et reste dans l’écran au coin, et revient au milieu s’il s’en va', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-ancre-'));
    try {
      const produits = [...produire(genererProjetApple)];
      expect(produits.some(([n, t]) => /Pages\//.test(n) && t.includes('.modifier(AncreDuCssHumalis('))).toBe(true);
      const sources = produits.filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t); return f; });
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor final class Etat: ObservableObject { @Published var x: CGFloat = 60; @Published var y: CGFloat = 400; @Published var la = true }
nonisolated(unsafe) var menu = CGRect.zero
func style(_ j: String) -> StyleHumalis { StyleHumalis.lire(j) }
let bouton = style("{\\"d\\":\\"block\\",\\"la\\":{\\"p\\":40},\\"ha\\":{\\"p\\":30},\\"nx\\":\\"--plus\\"}")
let boite = style("{\\"d\\":\\"block\\",\\"ab\\":true,\\"fx\\":true,\\"la\\":{\\"p\\":160},\\"xs\\":{\\"la\\":\\"l\\"},\\"xa\\":\\"--plus\\",\\"xc\\":[null,null,0,0],\\"bo\\":{\\"p\\":10},\\"le\\":{\\"p\\":0}}")
// Un titre gardé pour VoiceOver seul : aucun de ses points (rouges) ne se voit.
let cache = style("{\\"d\\":\\"block\\",\\"ma\\":[{\\"p\\":0},{\\"p\\":0},{\\"p\\":19.92},{\\"p\\":0}],\\"pa\\":[0,0,0,0],\\"ab\\":true,\\"la\\":{\\"p\\":1},\\"ha\\":{\\"p\\":1},\\"lm\\":{\\"p\\":0},\\"hm\\":{\\"p\\":0},\\"oh\\":true,\\"op\\":0,\\"t\\":24,\\"g\\":700,\\"c\\":[1,0,0,1],\\"li\\":1.5}")
let contenu = style("{\\"d\\":\\"block\\",\\"ha\\":{\\"p\\":100}}")
struct Vue: View {
    @ObservedObject var etat: Etat
    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.white
            if etat.la { BoiteHumalis(bouton) { EmptyView() }.itemHumalis(bouton).frame(width: 40, height: 30).modifier(AncreDuCssHumalis(bouton)).offset(x: etat.x, y: etat.y) }
            FenetreDessineeHumalis(ouverte: .constant(true), titre: "Joindre", obligatoire: true, boite: boite, styles: ["contenu": contenu, "titre": cache]) {
                Color.clear.frame(width: 200, height: 100).onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { menu = $0 }
            }
        }
        .frame(width: 700, height: 500)
        .overlayPreferenceValue(CleFenetresHumalis.self) { posees in ZStack { ForEach(posees) { $0.vue(.light) } } }
    }
}
MainActor.assumeIsolated {
    _ = NSApplication.shared
    let etat = Etat(), f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 700, height: 500), styleMask: [.borderless], backing: .buffered, defer: false)
    f.contentView = NSHostingView(rootView: Vue(etat: etat))
    f.orderBack(nil)
    @MainActor func dire(_ quoi: String) {
        for _ in 0..<30 { RunLoop.main.run(until: Date().addingTimeInterval(0.05)); f.contentView!.layoutSubtreeIfNeeded() }
        print(quoi, Int(menu.minX.rounded()), Int(menu.maxY.rounded()))
    }
    dire("ouvert")
    let v = f.contentView!, r = v.bitmapImageRepForCachingDisplay(in: v.bounds)!
    v.cacheDisplay(in: v.bounds, to: r)
    var rouges = 0
    for y in 0..<r.pixelsHigh { for x in 0..<r.pixelsWide { if let c = r.colorAt(x: x, y: y)?.usingColorSpace(.sRGB), c.alphaComponent > 0.2, c.redComponent > c.greenComponent + 0.15 { rouges += 1 } } }
    print("titre", rouges)
    etat.x = 210; etat.y = 300; dire("déplacé"); etat.x = 640; etat.y = 40; dire("au coin"); etat.la = false; dire("parti")
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
      expect(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n')).toEqual(['ouvert 60 390', 'titre 0', 'déplacé 210 290', 'au coin 492 180', 'parti 250 300']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});

it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]); }, 300_000);
it('Android et Windows : la fenêtre suit le bouton nommé', () => {
  const lire = (g: unknown, fin: string) => [...produire(g)].find(([c]) => c.endsWith(fin))![1];
  expect(lire(genererProjetAndroid, '/Dessin.kt')).toMatch(/AncresDuCss\.places\[it\]\?\.second/);
  expect(lire(genererProjetWindows, 'Humalis/Dessin.cs')).toMatch(/voile\.LayoutUpdated \+= Suivre/);
});
