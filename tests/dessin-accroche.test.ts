/** Pages dessinées : une rangée qui défile s'ouvre sur l'élément que son CSS accroche (« scroll-snap-align » sur l'onglet choisi), comme dans un navigateur. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const bloc = (classes: string[], ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
function styles(css: string, os: 'ios' | 'android' | 'windows' = 'ios') {
  const onglet = bloc(['onglet']), rangee = bloc(['rangee'], onglet);
  const exact = new CssExact([{ css }], new Set()), lu = exact.resoudre([rangee], { largeur: 402, hauteur: 874 }, 'page', os);
  const de = (n: NoeudVue) => JSON.parse(exact.table.find((t) => lu.de(n)!.code.endsWith(`.${t.nom}`))!.json) as Record<string, unknown>;
  return { rangee: de(rangee), onglet: de(onglet) };
}
const RANGEE = '.rangee{display:flex;overflow-x:auto;';

describe('le CSS', () => {
  it('la rangée s’accroche, et l’onglet dit par où', () => {
    const { rangee, onglet } = styles(`${RANGEE}scroll-snap-type:x mandatory}.onglet{scroll-snap-align:center}`);
    expect([rangee.sp, onglet.sa]).toEqual([true, 'c']);
  });
  it.each(['ios', 'android', 'windows'] as const)('%s : l’accroche donnée le temps d’une animation vaut à l’ouverture, sans animation à jouer', (os) => {
    const { rangee } = styles(`${RANGEE}animation:poser .4s}@keyframes poser{from,to{scroll-snap-type:x mandatory}}.onglet{scroll-snap-align:center}`, os);
    expect(rangee.sp).toBe(true);
    expect(rangee.ka).toBeUndefined();
  });
  it('« start », « end », les deux sens, et rien sans rangée qui défile ou sans accroche', () => {
    const de = (align: string) => styles(`${RANGEE}scroll-snap-type:x proximity}.onglet{scroll-snap-align:${align}}`).onglet.sa;
    expect(['start', 'end', 'start center', 'none'].map(de)).toEqual(['s', 'e', 'c', undefined]);
    expect(styles('.rangee{display:flex;scroll-snap-type:x mandatory}').rangee.sp).toBeUndefined();
    expect(styles(`${RANGEE}}`).rangee.sp).toBeUndefined();
    expect(styles(`${RANGEE}scroll-snap-type:none}`).rangee.sp).toBeUndefined();
    expect(styles(`${RANGEE}scroll-snap-type:y mandatory}`).rangee.sp).toBeUndefined();
  });
});

const SOURCE = `utiliser style "./e.css"

page "accueil" avec filtre vue en pleine fenetre dessinee pour 1440 par 900 :
    titre "Accueil"
    bloc avec style "onglets" :
        lien "Général" vers "accueil" avec vue "a" et style "actif" si vue est egal a "a"
        lien "Robots bannis" vers "accueil" avec vue "e" et style "actif" si vue est egal a "e"
`;
const CSS = '.onglets{display:flex;gap:24px;overflow-x:auto;scroll-snap-type:x mandatory}.onglets a{flex:none}.onglets .actif{scroll-snap-align:center}';
const produire = (generer: unknown): Map<string, string> => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const lire = (f: Map<string, string>, fin: string) => [...f].find(([c]) => c.endsWith(fin))![1];

/** La place, le milieu ou la fin de l'onglet dans ce qui se voit ; jamais au-delà du contenu ; de plusieurs, le plus proche de la place actuelle. */
const CAS = [
  // [ce qui se voit, tout le contenu, la place actuelle, [début, largeur, accroche]…] → la place
  [300, 1000, 0, [[500, 100, 'c']], 400], [300, 1000, 0, [[500, 100, 's']], 500], [300, 1000, 0, [[500, 100, 'e']], 300],
  [300, 1000, 0, [[20, 100, 'c']], 0], [300, 1000, 0, [[950, 50, 'c']], 700], [300, 200, 0, [[100, 100, 'c']], 0],
  [300, 1000, 0, [[0, 300, 's'], [310, 300, 's']], 0], [300, 1000, 290, [[0, 300, 's'], [310, 300, 's']], 310],
] as const;

describe('la place où la rangée s’ouvre', () => {
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Apple (exécuté)', () => {
    const corps = /func placeAccrocheeHumalis\([\s\S]*?\n\}\n/.exec(lire(produire(genererProjetApple), 'Humalis/Dessin.swift'))![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-accroche-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation\n${corps}\n${CAS.map(([vue, tout, ici, l]) => `print(Int(placeAccrocheeHumalis([${l.map(([x, w, a]) => `(${x}, ${w}, "${a}")`).join(', ')}], vue: ${vue}, tout: ${tout}, ici: ${ici})!))`).join('\n')}`);
      const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 200_000 });
      expect(r.status, r.stderr).toBe(0);
      expect(spawnSync(join(d, 'p'), { encoding: 'utf8' }).stdout.trim().split('\n').map(Number)).toEqual(CAS.map((c) => c[4]));
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
  it('Android et Windows font le même calcul', () => {
    const android = lire(produire(genererProjetAndroid), '/Dessin.kt');
    // Les mêmes expressions, jouées ici : la place voulue, bornée, puis la plus proche.
    const kt = /fun placeAccrochee\([\s\S]*?\n\n/.exec(android)![0];
    const cs = /double\? PlaceAccrochee\([\s\S]*?;\n/.exec(lire(produire(genererProjetWindows), 'Humalis/Dessin.cs'))![0];
    for (const code of [kt, cs]) {
      expect(code).toMatch(/"c"/);
      expect(code).toMatch(/"e"/);
      expect(code).toMatch(/[mM]ax\(0(\.0)?, tout - vue\)/);
      expect(code).toMatch(/[mM]inByOrNull|MinBy/);
    }
  });
});

describe.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('dans une vraie fenêtre Mac', () => {
  it('la rangée s’ouvre sur l’onglet choisi, suit celui qui le devient, et reste où la personne l’a mise', (essai) => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-accroche-vue-'));
    try {
      const sources = [...produire(genererProjetApple)].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t); return f; });
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor final class Choix: ObservableObject { @Published var rang = 6; @Published var large: CGFloat = 300 }
func style(_ j: String) -> StyleHumalis { StyleHumalis.lire("{\\"d\\":\\"block\\",\\(j)}") }
struct Rangee: View {
    @ObservedObject var choix: Choix
    func onglet(_ i: Int) -> StyleHumalis { style("\\"fo\\":[{\\"c\\":\\(i == choix.rang ? "[0,0,1,1]" : "[1,0,0,1]")}],\\"la\\":{\\"p\\":100},\\"ha\\":{\\"p\\":30},\\"fs\\":0\\(i == choix.rang ? ",\\"sa\\":\\"c\\"" : "")") }
    var body: some View {
        BoiteHumalis(StyleHumalis.lire("{\\"d\\":\\"flex\\",\\"sx\\":true,\\"sp\\":true}")) {
            ForEach(0..<10, id: \\.self) { i in BoiteHumalis(onglet(i)) { EmptyView() }.itemHumalis(onglet(i)).modifier(ParOuAccrocherHumalis(onglet(i))) }
        }.frame(width: choix.large, height: 40)
    }
}
@MainActor func trouver(_ v: NSView) -> NSScrollView? {
    if let z = v as? NSScrollView { return z }
    for s in v.subviews { if let z = trouver(s) { return z } }
    return nil
}
// Écran endormi : le système n'avance aucune animation, la rangée ne glisserait jamais.
if CGDisplayIsAsleep(CGMainDisplayID()) != 0 { print("écran endormi"); exit(0) }
MainActor.assumeIsolated {
    _ = NSApplication.shared
    let choix = Choix(), f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 400, height: 80), styleMask: [.titled], backing: .buffered, defer: false)
    f.contentView = NSHostingView(rootView: Rangee(choix: choix))
    @MainActor func place() -> Int { Int((trouver(f.contentView!)?.contentView.bounds.minX ?? -1).rounded()) }
    // Un Mac chargé prend son temps : la place voulue est attendue, six secondes au plus ; puis elle ne doit plus bouger.
    @MainActor func dire(_ quoi: String, _ voulue: Int) {
        let fin = Date().addingTimeInterval(6)
        while place() != voulue, Date() < fin { RunLoop.main.run(until: Date().addingTimeInterval(0.05)) }
        RunLoop.main.run(until: Date().addingTimeInterval(0.8)); print(quoi, place())
    }
    // À la fin de chaque passage de la boucle, donc à chaque image possible : au milieu, l'onglet choisi (bleu) ou rien, jamais un autre (rouge).
    let v = f.contentView!
    var vus: [String] = []
    let guet = CFRunLoopObserverCreateWithHandler(nil, CFRunLoopActivity.beforeWaiting.rawValue, true, 10_000_000) { _, _ in
        MainActor.assumeIsolated {
            guard vus.count < 40, let r = v.bitmapImageRepForCachingDisplay(in: v.bounds) else { return }
            v.cacheDisplay(in: v.bounds, to: r)
            guard let c = r.colorAt(x: r.pixelsWide / 2, y: r.pixelsHigh / 2)?.usingColorSpace(.sRGB) else { return }
            let vu = c.alphaComponent < 0.5 ? "rien" : c.redComponent > 0.6 && c.blueComponent < 0.4 ? "rouge" : c.blueComponent > 0.6 && c.redComponent < 0.4 ? "bleu" : "rien"
            if vus.last != vu { vus.append(vu) }
        }
    }
    CFRunLoopAddObserver(CFRunLoopGetMain(), guet, .commonModes)
    f.orderBack(nil)
    dire("ouverture", 500)
    CFRunLoopRemoveObserver(CFRunLoopGetMain(), guet, .commonModes)
    print("images", vus.contains("rouge") ? "la rangée s'est montrée au début" : vus.last ?? "aucune")
    choix.rang = 3; dire("choisi", 200)
    // La main de la personne : le geste recommence tant que le glissement d'avant n'est pas fini (un vrai doigt l'interrompt).
    for _ in 0..<20 where place() != 40 {
        let z = trouver(f.contentView!)!; z.contentView.scroll(to: NSPoint(x: 40, y: 0)); z.reflectScrolledClipView(z.contentView)
        RunLoop.main.run(until: Date().addingTimeInterval(0.4))
    }
    dire("personne", 40)
    choix.large = 320; dire("largeur", 40)
    choix.rang = 9; dire("dernier", 680)
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
      // L'onglet 6 au milieu : 600 + 50 - 150. L'onglet 3 : 300 + 50 - 150. Le dernier : la fin de la rangée, 1000 - 320.
      const lu = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim();
      if (lu === 'écran endormi') essai.skip("l'écran de ce Mac dort : les animations n'y avancent pas, la rangée ne peut pas glisser. À rejouer écran allumé.");
      expect(lu.split('\n')).toEqual(['ouverture 500', 'images bleu', 'choisi 200', 'personne 40', 'largeur 40', 'dernier 680']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});

describe('les trois cibles', () => {
  it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(new Map(produire(genererProjetAndroid)))).toEqual([]); }, 300_000);
  it('chacune place la rangée d’après l’élément, et laisse la personne défiler ensuite', () => {
    expect(lire(produire(genererProjetAndroid), '/Dessin.kt')).toMatch(/if \(rangee != null\) \{[^\n]*SuivreLAccroche\(rangee, etat\)/);
    // La page aussi : les barres du système sont connues avant son premier dessin, elle ne s'ouvre pas sous l'heure pour descendre ensuite.
    expect(lire(produire(genererProjetAndroid), '/Dessin.kt')).toMatch(/max\(haut, ouverture\.top\)[\s\S]*currentWindowMetrics\?\.windowInsets/);
    // Elle s'ouvre à sa place dès le premier dessin : après la mesure, avant que son contenu soit posé.
    expect(lire(produire(genererProjetAndroid), '/Dessin.kt')).toMatch(/val mesure = rang\.measure\(c\)\s+layout\([^\n]*rangee\.ouvrir\(etat, noeud\.accroches\)[^\n]*mesure\.place\(0, 0\)/);
    // Seuls les éléments que le CSS accroche le disent.
    expect(lire(produire(genererProjetApple), 'Pages/PageAccueil.swift').match(/ParOuAccrocherHumalis\(/g)!.length).toBeGreaterThanOrEqual(2);
    expect(lire(produire(genererProjetApple), 'Humalis/Dessin.swift')).toMatch(/if s\.sp == true \{ DefilementAccrocheHumalis\(/);
    expect(lire(produire(genererProjetWindows), 'Humalis/Dessin.cs')).toMatch(/if \(style\.Accroche\) new AccrocheDessin\(zone, deroule\)\.Suivre\(\)/);
  });
});
