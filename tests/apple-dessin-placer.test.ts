import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { BASE_DU_NAVIGATEUR, CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';
import { CAS, COMMUN, type Bloc } from './aide-cas-de-placement.js';
import { avecSwift } from './aide-serveur-natif.js';
import { playwright } from './revue-400/aide-z7.js';

// Les pages « dessinee pour » sur Mac : chaque boîte à la même place que dans Chromium, à un point près (macOS arrondit au pixel),
// avec les cas de Windows et d'Android, dans de vraies vues SwiftUI.
const DESSIN = { largeur: 1000, hauteur: 700 };
const MIENS = Object.entries(CAS).filter(([nom]) => !nom.startsWith('« largeur reglable »'));
interface Arbre { i: number; s: string; e: Arbre[] }
const arbres = MIENS.map(([nom, { css, vue }]) => {
  const exact = new CssExact([{ css: COMMUN + css }], new Set()), lu = exact.resoudre(vue, DESSIN, 'page', 'macos');
  const json = (code: string) => exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json;
  let n = 0;
  const arbre = (x: Bloc): Arbre => ({ i: n++, s: json(lu.de(x)!.code), e: (x.corps as Bloc[]).map(arbre) });
  return { nom, racine: { i: -1, s: json(lu.page), e: vue.map(arbre) } as Arbre };
});

const PROGRAMME = `import SwiftUI
import AppKit
struct Arbre: Codable { var i: Int; var s: String; var e: [Arbre] }
struct Cas: Codable { var nom: String; var racine: Arbre }
nonisolated(unsafe) var places: [Int: CGRect] = [:]
@MainActor func vue(_ a: Arbre) -> AnyView {
    let s = StyleHumalis.lire(a.s), numero = a.i
    return AnyView(BoiteHumalis(s) { ForEach(a.e.indices, id: \\.self) { vue(a.e[$0]) } }
        .background { GeometryReader { g in Color.clear.onChange(of: g.frame(in: .global), initial: true) { places[numero] = $1 } } }
        .itemHumalis(s))
}
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: ${DESSIN.largeur}, height: 4000), styleMask: [.borderless], backing: .buffered, defer: false)
    for cas in try! JSONDecoder().decode([Cas].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) {
        places = [:]
        f.contentView = NSHostingView(rootView: vue(cas.racine).environment(\\.vueHumalis, CGSize(width: ${DESSIN.largeur}, height: ${DESSIN.hauteur})).environment(\\.echelleHumalis, 1)
            .frame(width: ${DESSIN.largeur}, alignment: .topLeading).frame(height: 4000, alignment: .topLeading).ignoresSafeArea())
        f.contentView!.layoutSubtreeIfNeeded()
        RunLoop.main.run(until: Date().addingTimeInterval(0.06))
        for (i, r) in places.sorted(by: { $0.key < $1.key }) where i >= 0 { print("§\\(cas.nom)|\\(i)|\\(r.minX)|\\(r.minY)|\\(r.width)|\\(r.height)") }
    }
}
`;

const module = playwright();
describe.skipIf(!module || !avecSwift)('Mac : une page dessinée place ses boîtes comme un navigateur', async () => {
  const places = new Map<string, Map<number, number[]>>(), attendues = new Map<string, Map<number, number[]>>();
  if (module && avecSwift) {
    const d = mkdtempSync(join(tmpdir(), 'humalis-placer-swift-'));
    try {
      const { application } = compiler('page "accueil" en pleine fenetre dessinee pour 1000 par 700 :\n    titre "A"\n');
      const sources = [...genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' }).fichiers].filter(([n, t]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n) && typeof t === 'string').map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
      writeFileSync(join(d, 'main.swift'), PROGRAMME);
      writeFileSync(join(d, 'cas.json'), JSON.stringify(arbres));
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      if (c.status !== 0) throw new Error(c.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 8).join('\n'));
      for (const l of spawnSync(join(d, 'p'), [join(d, 'cas.json')], { encoding: 'utf8', timeout: 120_000 }).stdout.split('\n').filter((x) => x.startsWith('§'))) {
        const [nom, i, ...cadre] = l.slice(1).split('|');
        places.set(nom!, (places.get(nom!) ?? new Map()).set(Number(i), cadre.map(Number)));
      }
    } finally { rmSync(d, { recursive: true, force: true }); }
    const navigateur = await module.chromium.launch();
    const page = await navigateur.newPage({ viewport: { width: DESSIN.largeur, height: DESSIN.hauteur } });
    for (const [nom, { css, vue }] of MIENS) {
      let n = 0;
      const html = (x: Bloc): string => `<div data-i="${n++}" class="humalis-bloc ${x.classes.join(' ')}">${(x.corps as Bloc[]).map(html).join('')}</div>`;
      await page.setContent(`<!doctype html><html><head><style>body{margin:0}::-webkit-scrollbar{display:none}${BASE_DU_NAVIGATEUR}${COMMUN}${css}</style></head><body><div><main class="humalis-page">${vue.map(html).join('')}</main></div></body></html>`);
      const lus: [number, number[]][] = await page.evaluate(() => [...(globalThis as any).document.querySelectorAll('[data-i]')].map((e: any) => { const r = e.getBoundingClientRect(); return [Number(e.dataset.i), [r.x, r.y, r.width, r.height]]; }));
      attendues.set(nom, new Map(lus));
    }
    await navigateur.close();
  }
  // SwiftUI ne dit pas à une boîte la largeur de celle qui la contient : un espace en pour cent se mesure sur elle-même quand sa largeur est donnée.
  const CONNUS = new Set(['un espace intérieur qui suit l’écran ou la largeur']);
  it.each(MIENS.map(([nom]) => nom).filter((nom) => !CONNUS.has(nom)))('%s', (nom) => {
    const proche = (a: number[] | undefined, z: number[]) => a?.every((v, i) => Math.abs(v - z[i]!) <= 1) ?? false;
    expect([...attendues.get(nom)!].filter(([i, z]) => !proche(places.get(nom)?.get(i), z)).map(([i, z]) => `n° ${i} : ${places.get(nom)?.get(i)?.map((v) => v.toFixed(1)).join(' ')} au lieu de ${z.join(' ')}`)).toEqual([]);
  });
});
