/** Le bord d'un bloc à « largeur reglable » : son nom est celui du bloc, et le style dit s'il se voit au repos (« .humalis-largeur::after »). */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { reposDuBord } from '../src/cibles/commun/largeur-native.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { construireWeb, ecrireStatique, playwright, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

const CSS = `.rang { display:flex; height:200px; }
.liste { width:300px; min-width:200px; }
.suite { flex:1; }`;
const TRAIT = `${CSS}
.liste > .humalis-largeur::after { opacity:.5; background:#d00000; width:4px; }`;
const source = (dessinee: boolean, nom = ' et nom "Largeur de {quoi}"') => `${dessinee ? 'utiliser style "./e.css"\n\n' : ''}page "accueil"${dessinee ? ' en pleine fenetre dessinee pour 1000 par 600' : ' a l\'adresse "/"'} :
    variable l = 300
    variable quoi = "la liste"
    titre "Accueil"
    ligne avec style "rang" :
        colonne avec style "liste"${nom} et largeur reglable dans l :
            texte "Les conversations"
        colonne avec style "suite" :
            texte "La conversation"
`;
function lire(s: string) {
  const { application, diagnostics } = compiler(s);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return application!;
}
function projet(generer: unknown, dessinee: boolean, css: string, nom?: string): Map<string, unknown> {
  const a = lire(source(dessinee, nom));
  return (generer as (...x: unknown[]) => { fichiers: Map<string, unknown> })(dessinee ? a : { ...a, css: [css] }, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) }).fichiers;
}
const page = (f: Map<string, unknown>) => String([...f].find(([c]) => /PageAccueil\.(swift|kt|cs)$/.test(c))![1]);
const SWIFT = process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0;

describe('le nom du bloc est celui de son bord', () => {
  it('Mac et iPhone, Windows, Android', () => {
    for (const dessinee of [true, false]) {
      expect(page(projet(genererProjetApple, dessinee, CSS))).toMatch(/(PoigneeLargeur|BlocReglable)Humalis\([^\n]*nom: "Largeur de \\\(quoi\)"/);
      expect(page(projet(genererProjetWindows, dessinee, CSS)).replace(/\s+/g, ' ')).toMatch(/300, \(\) => \("Largeur de " \+ V\.T\(quoi\.Lire\(\)\)\), "largeur_ligne_/);
    }
    expect(page(projet(genererProjetAndroid, false, CSS))).toMatch(/BlocReglableHumalis\([^\n]*nom = "Largeur de \$\{texte\(quoi\)\}"/);
  });
  it('sans nom, il reste « Régler la largeur »', () => {
    expect(page(projet(genererProjetApple, false, CSS, ''))).toContain('nom: "Régler la largeur")');
    expect(page(projet(genererProjetWindows, true, CSS, ''))).toContain('() => "Régler la largeur"');
  });
  it('une valeur inconnue dans ce nom est dite', () => {
    expect(compiler(source(false, ' et nom "Largeur de {autre}"')).diagnostics.map((d) => d.message).join()).toMatch(/« autre » n'est pas déclarée/);
  });
});

describe('le style montre le bord au repos', () => {
  it('page dessinée : opacité, couleur et épaisseur, sur Mac, iPhone et Windows', () => {
    const apple = projet(genererProjetApple, true, TRAIT), windows = projet(genererProjetWindows, true, TRAIT);
    expect(page(apple).match(/PoigneeLargeurHumalis\([^\n]*trait: /g)).toHaveLength(2);
    expect(page(windows)).toMatch(/trait: \(\) => /);
    for (const f of [apple, windows]) {
      const styles = [...f.values()].map(String).join('\n').replaceAll('\\"', '"').match(/\{[^\n]*"op":0\.5[^\n]*\}/g) ?? [];
      expect(styles.some((x) => x.includes('"la":{"p":4}') && x.includes('"fo":[{"c":[0.816,0,0,1]'))).toBe(true);
    }
  });
  it('page ordinaire : son opacité', () => {
    expect(page(projet(genererProjetApple, false, TRAIT))).toMatch(/BlocReglableHumalis\([^\n]*repos: 0\.5\)/);
    expect(page(projet(genererProjetWindows, false, TRAIT))).toMatch(/"largeur_ligne_\d+", repos: 0\.5\)/);
    expect(page(projet(genererProjetAndroid, false, TRAIT))).toMatch(/BlocReglableHumalis\([^\n]*repos = 0\.5f\)/);
  });
  it('sans cette règle, rien ne change', () => {
    for (const g of [genererProjetApple, genererProjetWindows]) for (const dessinee of [true, false]) expect(page(projet(g, dessinee, CSS))).not.toMatch(/trait: |repos: /);
  });
  it('une règle vaut pour tous les bords, ou sous une classe du bloc', () => {
    expect(reposDuBord('.humalis-largeur::after { opacity:35% }', [])).toBe(0.35);
    expect(reposDuBord('.a > .humalis-largeur::after, .b .humalis-largeur:after { color:red; opacity:.4; }', ['b'])).toBe(0.4);
    expect(reposDuBord('.a > .humalis-largeur::after { opacity:.4 }', ['b'])).toBeUndefined();
    expect(reposDuBord('@media (max-width:700px) { .humalis-largeur::after { opacity:.4 } }', [])).toBeUndefined();
  });
});

describe.skipIf(!SWIFT)('dans une vraie fenêtre Mac, sans la souris', () => {
  it.each([['dessinée', true], ['ordinaire', false]] as const)('page %s : le trait se voit au bord du bloc', (_, dessinee) => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-bord-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of projet(genererProjetApple, dessinee, TRAIT, ' et nom "Largeur de {quoi}" et aide "Glisse {quoi}"')) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        mkdirSync(dirname(join(d, nom)), { recursive: true });
        writeFileSync(join(d, nom), contenu);
        sources.push(join(d, nom));
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let f = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 1000, height: 600), styleMask: [.titled], backing: .buffered, defer: false)
    f.appearance = NSAppearance(named: .aqua)
    f.contentView = NSHostingView(rootView: PageAccueil().background(Color.white))
    f.orderFront(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(1))
    let v = f.contentView!, r = v.bitmapImageRepForCachingDisplay(in: v.bounds)!
    v.cacheDisplay(in: v.bounds, to: r)
    let k = CGFloat(r.pixelsWide) / v.bounds.width
    var traits: Set<Int> = []
    for y in stride(from: 0, to: r.pixelsHigh, by: 2) {
        func blanc(_ x: Int) -> Bool { let p = r.colorAt(x: x, y: y)!.usingColorSpace(.sRGB)!; return min(p.redComponent, p.greenComponent, p.blueComponent) > 0.95 }
        // Un trait étroit entre deux colonnes blanches, loin de tout texte (le bloc est vide à cet endroit).
        for x in Int(280 * k)..<Int(440 * k) where !blanc(x) && blanc(x - Int(8 * k)) && blanc(x + Int(8 * k)) { traits.insert(Int(CGFloat(x) / k)) }
    }
    print("traits", traits.count, traits.max() ?? 0)
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error/.test(l)).slice(0, 6).join('\n')).toBe(0);
      const lu = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000, env: { ...process.env, CFFIXED_USER_HOME: d, HOME: d } }).stdout;
      expect(Number(/^traits (\d+)/m.exec(lu)?.[1] ?? 0), lu).toBeGreaterThan(0);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 700_000);
});

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('dans un navigateur, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    const dossier = cible === 'web' ? await construireWeb('largeur-poignee', projetWeb(source(false))) : ecrireStatique('largeur-poignee-statique', siteStatique(source(false)));
    const html = join(dossier, 'index.html');
    writeFileSync(html, readFileSync(html, 'utf8').replace('</head>', `<style>${TRAIT}</style></head>`));
    site = await servir(dossier, { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });
  it('le nom du bloc se lit sur son bord, et la même règle le montre', async () => {
    const p = await (await nav.newContext({ viewport: { width: 1000, height: 700 } })).newPage();
    await p.goto(site.url);
    const bord = p.getByRole('separator', { name: 'Largeur de la liste' });
    await bord.waitFor();
    expect(await bord.evaluate((e: Element) => { const s = getComputedStyle(e, '::after'); return [s.opacity, s.backgroundColor, s.width]; })).toEqual(['0.5', 'rgb(208, 0, 0)', '4px']);
  });
});
