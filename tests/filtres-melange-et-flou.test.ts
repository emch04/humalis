/**
 * Pages dessinées : les filtres graphiques (« filter: blur / brightness / contrast / grayscale / saturate /
 * sepia / hue-rotate / invert / opacity / drop-shadow »), les modes de fusion (« mix-blend-mode ») et le flou
 * d'arrière-plan au vrai rayon avec filtres (« backdrop-filter: blur(…) saturate(…) brightness(…) »),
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

const SOURCE = `utiliser style "./p.css"

page "effets" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Filtres, fusion et verre dépoli"
    bloc avec style "filtres-et-melange" :
        texte "Flou, luminosité et fusion"
    bloc avec style "verre-flou" :
        texte "Verre dépoli"
    bloc avec style "barre-fixe" :
        texte "Barre"
`;

const CSS = `
.filtres-et-melange {
  padding: 16px;
  background: #fde8e8;
  filter: brightness(0.9) grayscale(0.5) drop-shadow(0 4px 8px light-dark(rgba(0,0,0,0.2), rgba(255,255,255,0.3)));
  mix-blend-mode: multiply;
}
.verre-flou {
  padding: 16px;
  background: rgba(255, 255, 255, 0.45);
  -webkit-backdrop-filter: blur(24px) saturate(180%);
  backdrop-filter: blur(24px) saturate(180%);
}
.barre-fixe {
  position: fixed;
  bottom: 0;
  background: rgba(255, 255, 255, 0.55);
  backdrop-filter: blur(6px) brightness(90%);
}
`;

function styleDe(regle: string, os: 'macos' | 'ios' | 'android' | 'windows' = 'macos', sombre = false) {
  const noeud = { type: 'bloc', genre: 'bloc', options: [], classes: ['c'], corps: [], ligne: 1 } as unknown as NoeudVue;
  const exact = new CssExact([{ css: `.c { ${regle} }` }], new Set());
  const lu = exact.resoudre([noeud], { largeur: 1440, hauteur: 900 }, 'page', os, sombre);
  const code = lu.de(noeud)!.code;
  const entree = exact.table.find((t) => code.endsWith(`.${t.nom}`))!;
  return { style: JSON.parse(entree.json) as Record<string, any>, exact };
}

function produire(generer: unknown, css = CSS) {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const r = (generer as (...a: unknown[]) => { fichiers: Map<string, unknown>; diagnostics?: { gravite: string; message: string }[] })(application, {
    nom: 'Essai',
    source: 'a.humalis',
    identifiant: 'cd.essai',
    fichiersStyle: new Map([['./p.css', css]]),
  });
  return {
    fichiers: new Map([...r.fichiers].map(([k, v]) => [k, String(v)])),
    avertissements: (r.diagnostics ?? []).filter((d) => d.gravite === 'avertissement').map((d) => d.message),
  };
}

const tout = (f: Map<string, string>) => [...f.values()].join('\n').replaceAll('\\"', '"');

function ecrireSwift(d: string, fichiers: Map<string, string>): string[] {
  const sources: string[] = [];
  for (const [chemin, contenu] of fichiers) {
    if (!/\/(Humalis|Pages|Composants)\/\w+\.swift$/.test(chemin)) continue;
    const f = join(d, chemin);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, contenu);
    sources.push(f);
  }
  return sources;
}

const swiftc = (d: string, args: string[]) =>
  spawnSync('xcrun', ['swiftc', '-disable-sandbox', '-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...args], { encoding: 'utf8', timeout: 280_000 });

describe('lecture CSS de « filter », « mix-blend-mode » et « backdrop-filter »', () => {
  it('lit toutes les fonctions de « filter » dans leur ordre et les efface avec « none »', () => {
    const { style, exact } = styleDe(
      'filter: blur(6px) brightness(90%) contrast(1.25) grayscale(50%) saturate(180%) sepia(0.4) hue-rotate(0.25turn) invert(100%) opacity(80%) drop-shadow(2px 4px 8px rgba(255, 0, 0, 0.5));',
    );
    expect([...exact.nonRepris.keys()]).toEqual([]);
    expect(style.ft).toEqual([
      { b: 6 },
      { br: 0.9 },
      { ct: 1.25 },
      { gs: 0.5 },
      { sa: 1.8 },
      { sp: 0.4 },
      { hr: 90 },
      { iv: 1 },
      { op: 0.8 },
      { ds: { x: 2, y: 4, f: 8, c: [1, 0, 0, 0.5] } },
    ]);

    const { style: couleurDevant } = styleDe('color: #00ff00; filter: drop-shadow(rgba(0, 0, 255, 0.4) -1px 3px 5px) drop-shadow(1px 2px);');
    expect(couleurDevant.ft).toEqual([
      { ds: { x: -1, y: 3, f: 5, c: [0, 0, 1, 0.4] } },
      { ds: { x: 1, y: 2, f: 0, c: [0, 1, 0, 1] } },
    ]);

    const { style: efface } = styleDe('filter: blur(8px); filter: none;');
    expect(efface.ft).toBeUndefined();
  });

  it('lit « mix-blend-mode » et l’efface avec « normal »', () => {
    for (const mode of ['multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity', 'plus-lighter']) {
      const { style, exact } = styleDe(`mix-blend-mode: ${mode};`);
      expect(style.mb).toBe(mode);
      expect([...exact.nonRepris.keys()]).toEqual([]);
    }
    const { style: normal } = styleDe('mix-blend-mode: multiply; mix-blend-mode: normal;');
    expect(normal.mb).toBeUndefined();
  });

  it('lit le rayon et les filtres de « backdrop-filter » sur toutes les cibles, y compris Windows, en clair et en sombre', () => {
    for (const os of ['macos', 'ios', 'android', 'windows'] as const) {
      const { style, exact } = styleDe('backdrop-filter: blur(24px) saturate(180%) brightness(0.85);', os);
      expect([...exact.nonRepris.keys()]).toEqual([]);
      expect(style.bl).toBe(24);
      expect(style.bf).toEqual([{ sa: 1.8 }, { br: 0.85 }]);
    }
    const { style: sansFlou } = styleDe('backdrop-filter: blur(10px); backdrop-filter: saturate(2);');
    expect(sansFlou.bl).toBeUndefined();
    expect(sansFlou.bf).toEqual([{ sa: 2 }]);

    const cssSombre = 'filter: drop-shadow(0 2px 6px light-dark(#112233, #ddeeff));';
    const clair = styleDe(cssSombre, 'macos', false);
    const sombre = styleDe(cssSombre, 'macos', true);
    expect(clair.exact.aDuSombre).toBe(true);
    expect(clair.style.ft[0].ds.c[0]).toBeLessThan(0.2);
    expect(sombre.style.ft[0].ds.c[0]).toBeGreaterThan(0.8);
  });

  it('n’ajoute aucune clé au JSON des éléments ordinaires', () => {
    const { style } = styleDe('background: #ffffff; color: #111111; filter: blur(0px) brightness(100%) saturate(1); mix-blend-mode: normal; backdrop-filter: none;');
    expect(style.ft).toBeUndefined();
    expect(style.mb).toBeUndefined();
    expect(style.bl).toBeUndefined();
    expect(style.bf).toBeUndefined();
  });
});

describe('les trois cibles natives et les replis honnêtes', () => {
  it.each(['apple', 'android', 'windows'] as const)('%s reprend filter, mix-blend-mode et backdrop-filter sans les marquer non repris', (cible) => {
    const { fichiers } = produire({ apple: genererProjetApple, android: genererProjetAndroid, windows: genererProjetWindows }[cible]);
    const code = tout(fichiers);
    expect(code).toContain('"mb":"multiply"');
    expect(code).toContain('"bl":24');
    expect(code).toContain('"sa":1.8');
    expect(code).toContain('"gs":0.5');
    for (const rapport of ['DESSIN-SUR-APPLE.md', 'DESSIN-SUR-ANDROID.md', 'DESSIN-SUR-WINDOWS.md']) {
      expect(fichiers.get(rapport) ?? '').not.toMatch(/backdrop-filter|mix-blend-mode|\bfilter\b/);
    }
  });

  it('Android avertit honnêtement pour les appareils sous Android 12 (API 31) et conserve son repli lisible', () => {
    const avecFlou = produire(genererProjetAndroid);
    expect(avecFlou.avertissements.some((a) => /Android 12|API 31/.test(a))).toBe(true);
    expect(tout(avecFlou.fichiers)).toContain('sansFlou');

    const sansFlou = produire(genererProjetAndroid, '.filtres-et-melange { color: #111; }\n.verre-flou { background: #fff; }\n.barre-fixe { background: #eee; }');
    expect(sansFlou.avertissements.some((a) => /Android 12|API 31/.test(a))).toBe(false);
  });

  it.skipIf(!avecSwift)('Apple : se compile pour Mac et iPhone, applique filter, mix-blend-mode et un vrai rayon de backdrop-filter avec saturate()', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-filtres-'));
    try {
      const { fichiers } = produire(genererProjetApple);
      const sources = ecrireSwift(d, fichiers);
      const sdkIos = spawnSync('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-path'], { encoding: 'utf8' }).stdout.trim();
      if (sdkIos) {
        const ios = swiftc(d, ['-typecheck', '-sdk', sdkIos, '-target', 'arm64-apple-ios18.0-simulator', ...sources]);
        expect(ios.status, ios.stderr).toBe(0);
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    @MainActor func rendre<V: View>(_ v: V, _ l: CGFloat, _ h: CGFloat, fond: Color = .white) -> NSBitmapImageRep {
        let r = ImageRenderer(content: v.environment(\\.echelleHumalis, 1).frame(width: l, height: h).background(fond))
        r.scale = 1
        return NSBitmapImageRep(cgImage: r.cgImage!)
    }
    @MainActor func rendreFenetre<V: View>(_ v: V, _ l: CGFloat, _ h: CGFloat) -> (NSBitmapImageRep, CGFloat) {
        let hote = NSHostingView(rootView: v.environment(\\.echelleHumalis, 1).frame(width: l, height: h))
        let fenetre = NSWindow(contentRect: NSRect(x: 0, y: 0, width: l, height: h), styleMask: [.borderless], backing: .buffered, defer: false)
        fenetre.contentView = hote
        hote.frame = NSRect(x: 0, y: 0, width: l, height: h)
        fenetre.orderBack(nil)
        for _ in 0..<8 {
            RunLoop.main.run(until: Date().addingTimeInterval(0.02))
            hote.layoutSubtreeIfNeeded()
        }
        let rep = hote.bitmapImageRepForCachingDisplay(in: hote.bounds)!
        hote.cacheDisplay(in: hote.bounds, to: rep)
        let k = CGFloat(rep.pixelsWide) / max(1, hote.bounds.width)
        fenetre.close()
        return (rep, k)
    }
    func rvb(_ rep: NSBitmapImageRep, _ x: Int, _ y: Int) -> (Double, Double, Double) {
        let c = rep.colorAt(x: x, y: y)!.usingColorSpace(.sRGB)!
        return (Double(c.redComponent), Double(c.greenComponent), Double(c.blueComponent))
    }
    func rvbPt(_ pair: (NSBitmapImageRep, CGFloat), _ x: CGFloat, _ y: CGFloat) -> (Double, Double, Double) {
        rvb(pair.0, Int((x * pair.1).rounded()), Int((y * pair.1).rounded()))
    }

    // 1. filter: invert(1) sur du rouge pur -> cyan (R faible, V et B élevés).
    let sInv = StyleHumalis.lire(#"{"d":"block","la":{"p":40},"ha":{"p":40},"fo":[{"c":[1,0,0,1]}],"ft":[{"iv":1}]}"#)
    let (ir, ig, ib) = rvb(rendre(BoiteHumalis(sInv) { EmptyView() }, 40, 40), 20, 20)
    print("invert_cyan", ir < 0.2 && ig > 0.8 && ib > 0.8)

    // 2. filter: brightness(0.4) multiplicatif sur blanc -> ~0.4, et brightness(2) sur noir -> reste noir (< 0.05).
    let sBrBlanc = StyleHumalis.lire(#"{"d":"block","la":{"p":40},"ha":{"p":40},"fo":[{"c":[1,1,1,1]}],"ft":[{"br":0.4}]}"#)
    let (br1, _, _) = rvb(rendre(BoiteHumalis(sBrBlanc) { EmptyView() }, 40, 40), 20, 20)
    let sBrNoir = StyleHumalis.lire(#"{"d":"block","la":{"p":40},"ha":{"p":40},"fo":[{"c":[0,0,0,1]}],"ft":[{"br":2}]}"#)
    let (br0, _, _) = rvb(rendre(BoiteHumalis(sBrNoir) { EmptyView() }, 40, 40), 20, 20)
    print("brightness_exact", br1 > 0.32 && br1 < 0.48 && br0 < 0.05)

    // 3. filter: grayscale(1) sur rouge -> R, V, B proches.
    let sGris = StyleHumalis.lire(#"{"d":"block","la":{"p":40},"ha":{"p":40},"fo":[{"c":[1,0,0,1]}],"ft":[{"gs":1}]}"#)
    let (gr, gg, gb) = rvb(rendre(BoiteHumalis(sGris) { EmptyView() }, 40, 40), 20, 20)
    print("grayscale_gris", abs(gr - gg) < 0.06 && abs(gg - gb) < 0.06 && gr > 0.15 && gr < 0.35)

    // 4. mix-blend-mode: multiply de cyan (#00ffff) sur fond jaune (#ffff00) -> vert.
    let sMul = StyleHumalis.lire(#"{"d":"block","la":{"p":40},"ha":{"p":40},"fo":[{"c":[0,1,1,1]}],"mb":"multiply"}"#)
    let (mr, mg, mb) = rvb(rendre(BoiteHumalis(sMul) { EmptyView() }, 40, 40, fond: Color(.sRGB, red: 1, green: 1, blue: 0, opacity: 1)), 20, 20)
    print("multiply_vert", mr < 0.25 && mg > 0.8 && mb < 0.25)

    // 5. backdrop-filter : vrai rayon blur(2px) vs blur(28px), et saturate(250%).
    let fondBicolore = HStack(spacing: 0) {
        Color(.sRGB, red: 0.9, green: 0.1, blue: 0.1, opacity: 1).frame(width: 60, height: 80)
        Color(.sRGB, red: 0.1, green: 0.1, blue: 0.9, opacity: 1).frame(width: 60, height: 80)
    }
    let sFlou2 = StyleHumalis.lire(#"{"d":"block","la":{"p":100},"ha":{"p":60},"bl":2}"#)
    let sFlou28 = StyleHumalis.lire(#"{"d":"block","la":{"p":100},"ha":{"p":60},"bl":28}"#)
    let rep2 = rendreFenetre(ZStack { fondBicolore; BoiteHumalis(sFlou2) { EmptyView() } }, 120, 80)
    let rep28 = rendreFenetre(ZStack { fondBicolore; BoiteHumalis(sFlou28) { EmptyView() } }, 120, 80)
    // À x = 50 pt (10 pt à gauche de la frontière x = 60 pt) : blur(2px) est encore très rouge, blur(28px) mélange fortement le bleu voisin.
    let (r2, _, b2) = rvbPt(rep2, 50, 40)
    let (r28, _, b28) = rvbPt(rep28, 50, 40)
    print("rayon_distinct", (r2 - b2) > 0.5 && (r28 - b28) < (r2 - b2) - 0.2 && b28 > b2 + 0.08)

    let fondTerne = Color(.sRGB, red: 0.6, green: 0.4, blue: 0.4, opacity: 1).frame(width: 80, height: 80)
    let sSat = StyleHumalis.lire(#"{"d":"block","la":{"p":60},"ha":{"p":60},"bf":[{"sa":2.5}]}"#)
    let repTerne = rendreFenetre(fondTerne, 80, 80)
    let repSat = rendreFenetre(ZStack { fondTerne; BoiteHumalis(sSat) { EmptyView() } }, 80, 80)
    let (tr, tg, _) = rvbPt(repTerne, 40, 40)
    let (sr, sg, _) = rvbPt(repSat, 40, 40)
    print("backdrop_saturate", (sr - sg) > (tr - tg) + 0.12)
}
`);
      const mac = swiftc(d, [...sources, join(d, 'main.swift'), '-o', join(d, 'programme')]);
      expect(mac.status, mac.stderr).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      expect(sortie).toContain('invert_cyan true');
      expect(sortie).toContain('brightness_exact true');
      expect(sortie).toContain('grayscale_gris true');
      expect(sortie).toContain('multiply_vert true');
      expect(sortie).toContain('rayon_distinct true');
      expect(sortie).toContain('backdrop_saturate true');
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);

  it.skipIf(manqueCompose())('Android : le Kotlin produit se compile avec Compose', () => {
    expect(compilerCompose(produire(genererProjetAndroid).fichiers)).toEqual([]);
  }, 400_000);
});
