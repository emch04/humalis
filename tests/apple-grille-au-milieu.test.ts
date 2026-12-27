/**
 * Apple, pages dessinées : « align-content » et « justify-content » d'une grille (« place-content: center ») placent ses rangées et ses
 * colonnes dans la place libre. Les places de vraies vues SwiftUI, comparées à celles de Chromium pour le même CSS.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { BASE_DU_NAVIGATEUR, CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';
import { playwright } from './revue-400/aide-z7.js';

/** Chaque grille fait 100 sur 50, et contient des cases de 10 sur 10. */
const CAS: Record<string, { css: string; cases: number; /** Des boîtes dans la première case. */ dedans?: number }> = {
  'une pastille : place-content et place-items au milieu': { css: 'place-items:center;place-content:center', cases: 1 },
  'place-items seul : la rangée s’étire': { css: 'place-items:center', cases: 1 },
  'deux rangées au milieu': { css: 'align-content:center;gap:4px', cases: 2 },
  'deux rangées en bas, colonne à droite': { css: 'align-content:end;justify-content:end', cases: 2 },
  'en haut, sans étirer': { css: 'align-content:start;align-items:center', cases: 2 },
  'colonnes au contenu, au milieu': { css: 'grid-template-columns:auto auto;justify-content:center;gap:4px', cases: 2 },
  'colonnes au contenu, étirées': { css: 'grid-template-columns:auto auto', cases: 2 },
  // La même forme que le journal d'aide-cas-de-placement.ts.
  '« grid-area », et un élément sur deux colonnes « auto »': { css: 'grid-template-columns:minmax(0,1fr) auto auto;gap:3px 4px}.k:nth-child(1){grid-area:1 / 1 / 2 / 3}.k:nth-child(2){grid-column:2 / -1;width:60px}.k:nth-child(3){grid-area:1 / 3}.zz{color:red', cases: 3 },
  'la hauteur d’une rangée est celle de l’élément à sa largeur bornée': { css: 'justify-items:end;align-content:start}.z{width:40px;height:10px}.g>.k:nth-child(1){display:flex;flex-wrap:wrap;width:auto;height:auto;max-width:50%}.zz{color:red', cases: 2, dedans: 2 },
  'la même, étirée': { css: 'align-content:start}.z{width:40px;height:10px}.g>.k:nth-child(1){display:flex;flex-wrap:wrap;width:auto;height:auto;max-width:50%}.zz{color:red', cases: 2, dedans: 2 },
  'une largeur minimale en pourcentage': { css: 'justify-items:end;align-content:start}.z{width:40px;height:10px}.g>.k:nth-child(1){display:flex;flex-wrap:wrap;width:auto;height:auto;min-width:60%}.zz{color:red', cases: 2, dedans: 1 },
  // La pilule d'un appel en cours, posée en haut entre deux marges « auto ».
  '« width: max-content » tenue des deux côtés : au milieu': { css: 'position:relative;align-content:start}.z{width:40px;height:10px}.g>.k:nth-child(1){position:absolute;left:0;right:0;top:20px;width:max-content;height:auto;margin:0 auto;display:flex}.zz{color:red', cases: 2, dedans: 1 },
  '« width: fit-content » dans une case étirée': { css: 'align-content:start}.z{width:40px;height:10px}.g>.k:nth-child(1){width:fit-content;height:auto;margin:0;display:flex;justify-self:end}.zz{color:red', cases: 2, dedans: 1 },
  // Le nom d'une clé (parti de zéro, avec une marge intérieure), puis sa valeur sur toute la largeur.
  'une rangée : une boîte partie de zéro garde sa ligne': { css: 'display:flex;flex-wrap:wrap;align-content:flex-start}.g>.k:nth-child(1){flex:1 1 0;min-width:0;padding-right:12px;overflow:hidden}.g>.k:nth-child(2){flex:1 0 100%}.zz{color:red', cases: 3 },
  'une rangée : la part de deux boîtes, dont une avec une marge intérieure': { css: 'display:flex}.g>.k:nth-child(1){flex:1;padding:0 20px}.g>.k:nth-child(2){flex:1}.zz{color:red', cases: 2 },
  // Une conversation passe sous la saisie posée dessus : la saisie reste en bas.
  'une colonne : une marge négative, sous le suivant': { css: 'display:flex;flex-direction:column}.g>.k:nth-child(1){flex:1;min-height:0;height:auto;overflow-y:auto;padding-bottom:30px;margin-bottom:-30px}.zz{color:red', cases: 2 },
  'une colonne : la même, plus grande que la place': { css: 'display:flex;flex-direction:column}.g>.k:nth-child(1){flex:1;min-height:0;height:auto;overflow-y:auto;padding-bottom:70px;margin-bottom:-70px}.zz{color:red', cases: 2 },
  'colonnes fixes à droite': { css: 'grid-template-columns:20px 20px;justify-content:end;place-items:center', cases: 2 },
};
const css = (c: { css: string }) => `.g{display:grid;width:100px;height:50px;${c.css}}.k{width:10px;height:10px}`;
const module = playwright();

it.skipIf(!module || process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('les cases sont où Chromium les met', async () => {
  const navigateur = await module!.chromium.launch(), attendu: string[] = [];
  try {
    const page = await navigateur.newPage();
    for (const [nom, c] of Object.entries(CAS)) {
      await page.setContent(`<!doctype html><style>*{box-sizing:border-box}body{margin:0}${BASE_DU_NAVIGATEUR}${css(c)}</style><div class="g">${Array.from({ length: c.cases }, (_, i) => `<div class="k">${i ? '' : '<div class="z"></div>'.repeat(c.dedans ?? 0)}</div>`).join('')}</div>`);
      const lus = await page.evaluate(() => [...(globalThis as any).document.querySelectorAll('.k')].map((e: any) => { const r = e.getBoundingClientRect(); return `${r.x},${r.y}`; }));
      attendu.push(`${nom} : ${lus.join(' ')}`);
    }
  } finally { await navigateur.close(); }
  const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    texte "a"\n');
  const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'p{margin:0}']]) });
  const bloc = (classes: string[], ...corps: NoeudVue[]) => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as unknown as NoeudVue;
  const vues = Object.entries(CAS).map(([nom, c]) => {
    const zs = Array.from({ length: c.dedans ?? 0 }, () => bloc(['z'])), ks = Array.from({ length: c.cases }, (_, i) => bloc(['k'], ...(i ? [] : zs))), g = bloc(['g'], ...ks), exact = new CssExact([{ css: `*{box-sizing:border-box}${css(c)}` }], new Set()), lu = exact.resoudre([g], { largeur: 390, hauteur: 800 });
    const json = (n: NoeudVue) => JSON.stringify(exact.table.find((t) => lu.de(n)!.code.endsWith(`.${t.nom}`))!.json);
    return `(${JSON.stringify(nom)}, ${json(g)}, [${ks.map(json).join(', ')}], ${c.cases}, [${zs.map(json).join(', ')}] as [String])`;
  });
  const d = mkdtempSync(join(tmpdir(), 'humalis-milieu-'));
  try {
    const sources = [...fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
nonisolated(unsafe) var places: [Int: CGPoint] = [:]
struct Temoin: Layout {
    let rang: Int
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { subviews[0].sizeThatFits(proposal) }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) { places[rang] = b.origin; subviews[0].place(at: b.origin, proposal: ProposedViewSize(b.size)) }
}
MainActor.assumeIsolated {
    for (nom, g, k, n, z) in [${vues.join(', ')}] {
        places = [:]
        let boite = StyleHumalis.lire(g), unes = k.map { StyleHumalis.lire($0) }, petites = z.map { StyleHumalis.lire($0) }
        let v = NSHostingView(rootView: Temoin(rang: -1) { BoiteHumalis(boite) { ForEach(0..<n, id: \\.self) { i in Temoin(rang: i) { BoiteHumalis(unes[i]) { if i == 0 { ForEach(0..<petites.count, id: \\.self) { p in BoiteHumalis(petites[p]) { EmptyView() }.itemHumalis(petites[p]) } } } }.itemHumalis(unes[i]) } } }.frame(width: 100, height: 50))
        v.frame = NSRect(x: 0, y: 0, width: 100, height: 50); v.layoutSubtreeIfNeeded()
        let o = places[-1]!
        func t(_ x: CGFloat) -> String { x == x.rounded() ? String(Int(x)) : String(Double(x)) }
        print(nom, ":", (0..<n).map { "\\(t(places[$0]!.x - o.x)),\\(t(places[$0]!.y - o.y))" }.joined(separator: " "))
    }
    // Un élément posé à l'écran, large de 200 : son bord gauche dans un écran de 400.
    let x = ContexteDessin(z: 1, vue: CGSize(width: 400, height: 800), zoneHaut: 0, zoneBas: 0)
    let entre = #","ma":[{"p":0},"auto",{"p":0},"auto"]"#, bords = #"{"d":"flex","fx":true,"le":{"p":0},"ri":{"p":0}"#
    for (nom, j) in [("au contenu", bords + #","lk":"m""# + entre + "}"), ("largeur donnée", bords + #","la":{"p":200}"# + entre + "}"), ("sans marge auto", bords + #","lk":"m"}"#), ("à droite", #"{"d":"flex","fx":true,"ri":{"p":10}}"#)] {
        print("fixe", nom, ":", ColleHumalis.gauche(StyleHumalis.lire(j), x, 200, 0, 0).map { Int($0) } ?? -1)
    }
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    expect(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n')).toEqual([...attendu, 'fixe au contenu : 100', 'fixe largeur donnée : 100', 'fixe sans marge auto : 0', 'fixe à droite : 190']);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
