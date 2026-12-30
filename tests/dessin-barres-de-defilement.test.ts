/** « scrollbar-color », « scrollbar-width: thin » et « ::-webkit-scrollbar » dans une page dessinée. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';
import { avecSwift } from './aide-serveur-natif.js';

const bloc = (classes: string[], ...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
function lire(css: string) {
  const dedans = bloc(['y']), zone = bloc(['x'], dedans), exact = new CssExact([{ css: `.x{height:100px;overflow-y:auto}${css}` }], new Set());
  const lu = exact.resoudre([zone], { largeur: 1000, hauteur: 800 }, 'page', 'macos', false);
  const barre = (code: string) => { const s = JSON.parse(exact.table.find((t) => code.endsWith(`.${t.nom}`))!.json) as Record<string, unknown>; return Object.fromEntries(['sn', 'baf', 'bac'].flatMap((k) => (k in s ? [[k, s[k]]] : []))); };
  return { zone: barre(lu.de(zone)!.code), dedans: barre(lu.de(dedans)!.code), page: barre(lu.fond!), dit: JSON.stringify([...exact.nonRepris]), barres: exact.barres };
}
const ROUGE = [1, 0, 0, 1], BLEU = [0, 0, 1, 1], VIDE = [0, 0, 0, 0];

describe('ce que dit le CSS', () => {
  it('la couleur s’hérite jusqu’à la zone, sans charger ce qui ne défile pas', () => {
    const l = lire('body{scrollbar-color:red blue}');
    expect([l.zone, l.dedans, l.page]).toEqual([{ bac: [ROUGE, BLEU] }, {}, { bac: [ROUGE, BLEU] }]);
    expect(lire('body{scrollbar-color:red blue}.x{scrollbar-color:auto}').zone).toEqual({});
  });
  it('la finesse ne s’hérite pas', () => {
    const l = lire('html{scrollbar-width:thin}');
    expect([l.zone, l.page]).toEqual([{}, { baf: true }]);
    expect(lire('.x{scrollbar-width:thin}').zone).toEqual({ baf: true });
    expect(lire('.x{scrollbar-width:thin}.x{scrollbar-width:none}').zone).toEqual({ sn: true });
  });
  it('« ::-webkit-scrollbar » dit la même chose, et laisse la place à la forme standard', () => {
    expect(lire('.x::-webkit-scrollbar{width:6px}.x::-webkit-scrollbar-thumb{background:red;border-radius:9px}.x::-webkit-scrollbar-track{background:none}').zone).toEqual({ baf: true, bac: [ROUGE, VIDE] });
    expect(lire('.x::-webkit-scrollbar{display:none}').zone).toEqual({ sn: true });
    expect(lire('::-webkit-scrollbar{width:0}').zone).toEqual({ sn: true });
    expect(lire('.x::-webkit-scrollbar{width:16px}').zone).toEqual({});
    expect(lire('.x{scrollbar-color:blue red;scrollbar-width:thin}.x::-webkit-scrollbar{display:none}.x::-webkit-scrollbar-thumb{background:red}').zone).toEqual({ baf: true, bac: [BLEU, ROUGE] });
  });
  it('rien n’est annoncé comme perdu, sauf une valeur illisible', () => {
    expect(lire('.x{scrollbar-color:red blue;scrollbar-width:thin}').dit).not.toContain('scrollbar');
    expect(lire('.x{scrollbar-color:red}').dit).toContain('deux couleurs');
    expect(lire('.x{color:red}').barres).toBe(false);
  });
});

const lignes = Array.from({ length: 40 }, (_, i) => `        texte "Ligne ${i}"`).join('\n');
const CSS = 'body{margin:0}.humalis-page{padding:0;margin:0;max-width:none}html{scrollbar-color:#00aa00 #dddddd}.zone{width:300px;height:200px;overflow-y:auto;scrollbar-color:#ff0000 #0000ff}.fine{width:300px;height:200px;overflow-x:auto;scrollbar-width:thin}';
const cibles = dessins(`    bloc avec style "zone" :\n${lignes}\n    bloc avec style "fine" :\n        texte "Une rangée"`, CSS);

it('une page sans ces règles n’en porte rien', () => {
  const sans = dessins(`    bloc avec style "zone" :\n${lignes}`, '.zone{height:200px;overflow-y:auto}');
  expect(sans[0]!.texte).not.toContain('barreHumalis');
  expect(sans[2]!.texte).not.toContain('BarresDuSite');
});
it.skipIf(process.platform !== 'darwin' || !avecSwift)('Mac : le curseur rouge sur sa piste bleue, dans la zone seulement (vraie fenêtre)', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-barres-'));
  try {
    const sources = [...cibles[0]!.fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 600, height: 300), styleMask: [.borderless], backing: .buffered, defer: false)
    let vue = NSHostingView(rootView: PageAccueil().frame(width: 600, height: 300))
    fenetre.contentView = vue
    fenetre.orderFront(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(1))
    func toutes(_ v: NSView) -> [NSScrollView] { ((v as? NSScrollView).map { [$0] } ?? []) + v.subviews.flatMap(toutes) }
    for z in toutes(vue) {
        guard let b = z.verticalScroller as? BarreHumalis, z.documentView!.bounds.height > z.bounds.height + 1 else { continue }
        z.scrollerStyle = .legacy; b.scrollerStyle = .legacy; z.tile(); b.display()
        let image = b.bitmapImageRepForCachingDisplay(in: b.bounds)!
        b.cacheDisplay(in: b.bounds, to: image)
        func teinte(_ part: CGFloat) -> String { let c = image.colorAt(x: image.pixelsWide / 2, y: Int(CGFloat(image.pixelsHigh) * part))!.usingColorSpace(.sRGB)!; return [c.redComponent, c.greenComponent, c.blueComponent].map { $0 > 0.5 ? "1" : "0" }.joined() }
        print(Int(z.bounds.height) == 200 ? "zone" : "page", "haut", teinte(0.05), "bas", teinte(0.95), b.knobProportion < 1 ? "se glisse" : "pleine")
    }
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 400_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 6).join('\n')).toBe(0);
    const vus = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } }).stdout.trim().split('\n').sort();
    expect(vus).toEqual(['page haut 010 bas 111 se glisse', 'zone haut 100 bas 001 se glisse']);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 500_000);
it.skipIf(!avecDotnet)('Windows : l’application se construit', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-barres-win-'));
  try {
    for (const [nom, contenu] of cibles[2]!.fichiers) { mkdirSync(dirname(join(d, nom)), { recursive: true }); writeFileSync(join(d, nom), octetsAEcrire(contenu as never) as string); }
    const r = spawnSync(DOTNET, ['build', '-c', 'Debug', '-p:EnableWindowsTargeting=true', '-p:UseSharedCompilation=false', '-v', 'q', '-nologo'], { cwd: d, encoding: 'utf8', timeout: 230_000 });
    expect(r.stdout.split('\n').filter((l) => /\berror [A-Z]+\d+/.test(l)).slice(0, 5)).toEqual([]);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 240_000);
verifierDessin(cibles);
