/**
 * Pages dessinées : la répétition d'un motif de fond (« background-repeat: repeat / repeat-x / repeat-y / no-repeat »)
 * et le texte rempli par un dégradé (« background-clip: text », « -webkit-background-clip: text »,
 * « -webkit-text-fill-color: transparent »), en clair comme en sombre et animables par « background-position »,
 * sur Apple (Mac, iPhone, iPad), Android et Windows.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift } from './aide-serveur-natif.js';

const CARRE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect x="2" y="2" width="16" height="16" fill="#ff0000"/></svg>';

const SOURCE = `utiliser dossier "./actifs"
utiliser style "./p.css"

page "motifs" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Motifs et texte découpé"
    bloc avec style "motif-tout" :
        texte "Motif"
    bloc avec style "motif-x" :
        texte "Frise horizontale"
    texte "Titre dégradé" avec style "texte-decoupe"
    texte "Titre animé" avec style "texte-anime"
`;

const CSS = `
.motif-tout {
  width: 80px; height: 60px;
  background-image: url("./actifs/motif.svg");
  background-size: 20px 20px;
  background-repeat: repeat;
}
.motif-x {
  width: 80px; height: 60px;
  background-image: url("./actifs/motif.svg");
  background-size: 20px 20px;
  background-repeat: repeat-x;
}
.texte-decoupe {
  font-size: 28px;
  font-weight: 800;
  background: linear-gradient(90deg, light-dark(#d91e26, #ff453a), #ff9f0a);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.texte-anime {
  font-size: 24px;
  font-weight: 700;
  background: linear-gradient(90deg, #ff0000, #0000ff, #ff0000);
  background-size: 200% 100%;
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  animation: defile 2s linear infinite;
}
@keyframes defile {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}
`;

const MEDIAS = new Map<string, unknown>([
  ['./actifs/motif.svg', { genre: 'image', dossier: true, contenu: Buffer.from(CARRE_SVG).toString('base64') }],
]);

const produire = (generer: unknown, css = CSS): Map<string, string> => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, {
    nom: 'Essai',
    source: 'a.humalis',
    identifiant: 'fr.essai.motifs',
    fichiersStyle: new Map([['./p.css', css]]),
    medias: MEDIAS as never,
  }).fichiers].map(([c, t]) => [c, String(t)]));
};
const tout = (f: Map<string, string>) => [...f.values()].join('\n').replaceAll('\\"', '"').replaceAll('""', '"');
const ecrireSwift = (d: string, f: Map<string, string>) => [...f].filter(([c]) => /\/(Humalis|Pages|Composants)\/\w+\.swift$/.test(c)).map(([c, t]) => { const x = join(d, c); mkdirSync(dirname(x), { recursive: true }); writeFileSync(x, t); return x; });
const swiftc = (d: string, args: string[]) => spawnSync('swiftc', ['-swift-version', '6', '-disable-sandbox', '-module-cache-path', join(d, 'cache'), ...args], { encoding: 'utf8', timeout: 300_000 });

describe('lecture CSS de « background-repeat » et « background-clip: text »', () => {
  const bloc = (classes: string[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps: [], ligne: 1 }) as NoeudVue;
  const fichiers = {
    svg: (u: string) => (u.endsWith('.svg') ? CARRE_SVG : undefined),
    photo: (u: string) => (u.endsWith('.png') ? 'motif.png' : undefined),
  };
  const styleDe = (regles: string, sombre = false) => {
    const b = bloc(['x']), exact = new CssExact([{ css: `.x{${regles}}` }], new Set(), '', fichiers);
    const lu = exact.resoudre([b], { largeur: 1000, hauteur: 800 }, 'page', 'macos', sombre);
    return { style: JSON.parse(exact.table.find((t) => lu.de(b)!.code.endsWith(`.${t.nom}`))!.json) as Record<string, any>, exact };
  };

  it('lit « repeat », « repeat-x », « repeat-y » et « no-repeat » sur SVG et photos', () => {
    expect(styleDe('background-image:url("./a.svg");background-size:20px 20px;background-repeat:repeat').style.fip).toMatchObject({ w: { p: 20 }, h: { p: 20 }, rp: 'r' });
    expect(styleDe('background-image:url("./a.svg");background-size:20px 20px;background-repeat:repeat-x').style.fip).toMatchObject({ w: { p: 20 }, h: { p: 20 }, rp: 'x' });
    expect(styleDe('background-image:url("./a.svg");background-size:20px 20px;background-repeat:no-repeat repeat').style.fip).toMatchObject({ w: { p: 20 }, h: { p: 20 }, rp: 'y' });
    expect(styleDe('background-image:url("./a.svg");background-size:20px 20px;background-repeat:no-repeat').style.fip.rp).toBeUndefined();

    expect(styleDe('background-image:url("./a.png");background-size:24px 24px;background-repeat:repeat-y').style.fo[0].im).toMatchObject({ n: 'motif.png', w: { p: 24 }, h: { p: 24 }, rp: 'y' });
    expect(styleDe('background:url("./a.png") center / cover no-repeat').style.fo[0].im.rp).toBeUndefined();
  });

  it('lit « background-clip: text », « -webkit-background-clip: text » et « -webkit-text-fill-color » sans plainte', () => {
    const { style, exact } = styleDe('background:linear-gradient(90deg,#d91e26,#ff9f0a);-webkit-background-clip:text;background-clip:text;color:transparent');
    expect(style.bct).toBe(true);
    expect(style.c).toEqual([0, 0, 0, 0]);
    expect([...exact.nonRepris.keys()]).toEqual([]);

    const { style: webkitFill } = styleDe('color:#111111;background:linear-gradient(90deg,#ff0000,#0000ff);-webkit-background-clip:text;-webkit-text-fill-color:transparent');
    expect(webkitFill.bct).toBe(true);
    expect(webkitFill.c).toEqual([0, 0, 0, 0]);

    // Remis à « border-box » : la boîte redevient ordinaire.
    expect(styleDe('-webkit-background-clip:text;background-clip:border-box').style.bct).toBeUndefined();
  });

  it('suit le thème clair/sombre et anime « background-position » sur un motif répété et sur un texte dégradé', () => {
    const { style: animeMotif } = styleDe('background-image:url("./a.svg");background-size:20px 20px;background-repeat:repeat;animation:g 1s infinite;}@keyframes g{from{background-position:0 0}to{background-position:40px 20px}');
    expect(animeMotif.ka).toBeDefined();
    expect(animeMotif.ka.e.map((e: any) => [e.s.fip.x, e.s.fip.y])).toEqual([[{ p: 0 }, { p: 0 }], [{ p: 40 }, { p: 20 }]]);

    const { style: animeTexte } = styleDe('background:linear-gradient(90deg,#f00,#00f);background-size:200% 100%;-webkit-background-clip:text;color:transparent;animation:d 1s infinite;}@keyframes d{from{background-position:200% 0}to{background-position:-200% 0}');
    expect(animeTexte.ka).toBeDefined();
    expect(animeTexte.ka.e.map((e: any) => [e.s.bct, e.s.fo[0].t.x])).toEqual([[true, { c: 200 }], [true, { c: -200 }]]);
  });
});

describe('les trois cibles natives', () => {
  it.each(['apple', 'android', 'windows'] as const)('%s reçoit la répétition et le découpage sur le texte sans avertissement sur background-clip', (cible) => {
    const f = produire({ apple: genererProjetApple, android: genererProjetAndroid, windows: genererProjetWindows }[cible]);
    const code = tout(f);
    expect(code).toContain('"bct":true');
    expect(code).toContain('"rp":"r"');
    expect(code).toContain('"rp":"x"');
    expect(code).not.toContain('la propriété « -webkit-background-clip »');
    expect(code).not.toContain('la propriété « -webkit-text-fill-color »');
  });

  it.skipIf(!avecSwift)('Apple : se compile pour Mac et iPhone, répète le motif SVG et découpe le dégradé par les lettres', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-motifs-'));
    try {
      const f = produire(genererProjetApple);
      const sources = ecrireSwift(d, f);
      const sdkIos = spawnSync('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-path'], { encoding: 'utf8' }).stdout.trim();
      if (sdkIos) {
        const ios = swiftc(d, ['-typecheck', '-sdk', sdkIos, '-target', 'arm64-apple-ios18.0-simulator', ...sources]);
        expect(ios.status, ios.stderr).toBe(0);
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    @MainActor func rendre<V: View>(_ v: V, _ l: CGFloat, _ h: CGFloat) -> NSBitmapImageRep {
        let r = ImageRenderer(content: v.environment(\\.echelleHumalis, 1).frame(width: l, height: h).background(Color.white))
        r.scale = 1
        return NSBitmapImageRep(cgImage: r.cgImage!)
    }
    func estRouge(_ rep: NSBitmapImageRep, _ x: Int, _ y: Int) -> Bool {
        let c = rep.colorAt(x: x, y: y)!.usingColorSpace(.sRGB)!
        return c.redComponent > 0.85 && c.greenComponent < 0.25 && c.blueComponent < 0.2
    }
    func estBlanc(_ rep: NSBitmapImageRep, _ x: Int, _ y: Int) -> Bool {
        let c = rep.colorAt(x: x, y: y)!.usingColorSpace(.sRGB)!
        return c.redComponent > 0.9 && c.greenComponent > 0.9 && c.blueComponent > 0.9
    }
    // 1. Motif SVG 20x20 répété dans 80x60 : présent en (10,10), (50,10) et (50,50).
    let sTout = StyleHumalis.lire(#"{"d":"block","la":{"p":80},"ha":{"p":60},"fi":0,"fip":{"n":"","w":{"p":20},"h":{"p":20},"x":{"c":0},"y":{"c":0},"rp":"r"}}"#)
    let imTout = rendre(BoiteHumalis(sTout) { EmptyView() }, 80, 60)
    print("tout_10_10", estRouge(imTout, 10, 10))
    print("tout_50_10", estRouge(imTout, 50, 10))
    print("tout_50_50", estRouge(imTout, 50, 50))
    // 2. Motif SVG 20x20 en repeat-x dans 80x60 : présent en (50,10), absent en (50,50).
    let sX = StyleHumalis.lire(#"{"d":"block","la":{"p":80},"ha":{"p":60},"fi":0,"fip":{"n":"","w":{"p":20},"h":{"p":20},"x":{"c":0},"y":{"c":0},"rp":"x"}}"#)
    let imX = rendre(BoiteHumalis(sX) { EmptyView() }, 80, 60)
    print("rx_50_10", estRouge(imX, 50, 10))
    print("rx_50_50_blanc", estBlanc(imX, 50, 50))
    // 3. Texte rempli par un dégradé rouge->bleu avec color: transparent : pas de rectangle plein dans les coins, et lettres colorées.
    let sTxt = StyleHumalis.lire(#"{"d":"block","t":36,"g":900,"c":[0,0,0,0],"bct":true,"fo":[{"l":{"a":90,"s":[{"c":[1,0,0,1],"p":0},{"c":[1,0,0,1],"p":0.5},{"c":[0,0,1,1],"p":0.5},{"c":[0,0,1,1],"p":1}]}}]}"#)
    let imTxt = rendre(BoiteHumalis(sTxt) { Text(verbatim: "HHHH").modifier(StyleTexteHumalis(sTxt, mots: "HHHH")) }, 160, 60)
    print("coin_blanc", estBlanc(imTxt, 155, 2))
    var vuRouge = false, vuBleu = false
    for py in 5..<55 {
        for px in 2..<158 {
            let c = imTxt.colorAt(x: px, y: py)!.usingColorSpace(.sRGB)!
            if c.redComponent > 0.8 && c.blueComponent < 0.25 && c.greenComponent < 0.3 { vuRouge = true }
            if c.blueComponent > 0.8 && c.redComponent < 0.25 && c.greenComponent < 0.3 { vuBleu = true }
        }
    }
    print("lettres_rouges", vuRouge)
    print("lettres_bleues", vuBleu)
    // La boîte est bien plus large que son mot : le dégradé la couvre, et le mot, à gauche, ne montre que son début.
    let sLarge = StyleHumalis.lire(#"{"d":"block","la":{"p":600},"t":36,"g":900,"c":[0,0,0,0],"bct":true,"fo":[{"l":{"a":90,"s":[{"c":[1,0,0,1],"p":0},{"c":[1,0,0,1],"p":0.5},{"c":[0,0,1,1],"p":0.5},{"c":[0,0,1,1],"p":1}]}}]}"#)
    let hote = NSHostingView(rootView: BoiteHumalis(sLarge) { Text(verbatim: "MM").modifier(StyleTexteHumalis(sLarge, mots: "MM")) }.environment(\\.echelleHumalis, 1).frame(width: 600, height: 60, alignment: .topLeading).background(Color.white))
    let fen = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 600, height: 60), styleMask: [.borderless], backing: .buffered, defer: false)
    fen.contentView = hote; fen.orderBack(nil)
    for _ in 0..<10 { RunLoop.main.run(until: Date().addingTimeInterval(0.03)); hote.layoutSubtreeIfNeeded() }
    let imLarge = hote.bitmapImageRepForCachingDisplay(in: hote.bounds)!
    hote.cacheDisplay(in: hote.bounds, to: imLarge)
    var rouges = 0, bleus = 0
    for py in 0..<imLarge.pixelsHigh { for px in 0..<imLarge.pixelsWide { if let c = imLarge.colorAt(x: px, y: py)?.usingColorSpace(.sRGB) { if c.redComponent > 0.7 && c.blueComponent < 0.3 { rouges += 1 }; if c.blueComponent > 0.7 && c.redComponent < 0.3 { bleus += 1 } } } }
    print("degrade_de_la_boite", rouges > 200 && bleus == 0)
}
`);
      const mac = swiftc(d, [...sources, join(d, 'main.swift'), '-o', join(d, 'programme')]);
      expect(mac.status, mac.stderr).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      expect(sortie).toContain('tout_10_10 true');
      expect(sortie).toContain('tout_50_10 true');
      expect(sortie).toContain('tout_50_50 true');
      expect(sortie).toContain('rx_50_10 true');
      expect(sortie).toContain('rx_50_50_blanc true');
      expect(sortie).toContain('coin_blanc true');
      expect(sortie).toContain('lettres_rouges true');
      expect(sortie).toContain('lettres_bleues true');
      expect(sortie).toContain('degrade_de_la_boite true');
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);

  it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => {
    expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]);
  }, 400_000);
});
