/**
 * Pages dessinées : les dégradés « conic-gradient », « repeating-conic-gradient », « repeating-linear-gradient » et
 * « repeating-radial-gradient », en mode clair comme en mode sombre, avec leur position animable (« background-position »),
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

page "peinture" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Dégradés"
    bloc avec style "conique" :
        texte "Conique"
    bloc avec style "conique-repete" :
        texte "Conique répété"
    bloc avec style "lineaire-repete" :
        texte "Linéaire répété"
    bloc avec style "radial-repete" :
        texte "Radial répété"
    bloc avec style "glisse-conique" :
        texte "Glisse"
`;

const CSS = `
.conique {
  width: 100px; height: 100px;
  background: conic-gradient(from 45deg at 50% 50%, light-dark(#d91e26, #ff453a), #ffb340, #32d74b, light-dark(#d91e26, #ff453a));
}
.conique-repete {
  width: 100px; height: 100px;
  background: repeating-conic-gradient(from 0deg, #ffffff 0deg 30deg, #222222 30deg 60deg);
}
.lineaire-repete {
  width: 100px; height: 40px;
  background: repeating-linear-gradient(45deg, #f2f2f6 0 10px, #d9d9e0 10px 20px);
}
.radial-repete {
  width: 100px; height: 100px;
  background: repeating-radial-gradient(circle at 50% 50%, #f2f2f6 0 8px, #111111 8px 16px);
}
.glisse-conique {
  height: 40px;
  background: repeating-linear-gradient(90deg, #efeff3 0 20px, #d9d9e0 20px 40px);
  background-size: 200% 100%;
  animation: glisse 1.4s ease-in-out infinite;
}
@keyframes glisse {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}
@media (prefers-color-scheme: dark) {
  .lineaire-repete {
    background: repeating-linear-gradient(45deg, #1c1c1e 0 10px, #2c2c2e 10px 20px);
  }
}
`;

const produire = (generer: unknown, css = CSS): Map<string, string> => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, {
    nom: 'Essai',
    source: 'a.humalis',
    identifiant: 'fr.essai.degrades',
    fichiersStyle: new Map([['./p.css', css]]),
  }).fichiers].map(([c, t]) => [c, String(t)]));
};
const tout = (f: Map<string, string>) => [...f.values()].join('\n').replaceAll('\\"', '"').replaceAll('""', '"');
const ecrireSwift = (d: string, f: Map<string, string>) => [...f].filter(([c]) => /\/(Humalis|Pages|Composants)\/\w+\.swift$/.test(c)).map(([c, t]) => { const x = join(d, c); mkdirSync(dirname(x), { recursive: true }); writeFileSync(x, t); return x; });
const swiftc = (d: string, args: string[]) => spawnSync('swiftc', ['-swift-version', '6', '-disable-sandbox', '-module-cache-path', join(d, 'cache'), ...args], { encoding: 'utf8', timeout: 300_000 });
const erreursSwift = (r: { stderr: string }) => r.stderr;

describe('lecture CSS des dégradés coniques et répétés', () => {
  const bloc = (classes: string[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps: [], ligne: 1 }) as NoeudVue;
  const styleDe = (regles: string, sombre = false) => {
    const b = bloc(['x']), exact = new CssExact([{ css: `.x{${regles}}` }], new Set());
    const lu = exact.resoudre([b], { largeur: 1000, hauteur: 800 }, 'page', 'macos', sombre);
    return { style: JSON.parse(exact.table.find((t) => lu.de(b)!.code.endsWith(`.${t.nom}`))!.json) as Record<string, any>, exact };
  };

  it('lit « conic-gradient » et « repeating-conic-gradient » avec angle, centre et unités variées', () => {
    const { style: un } = styleDe('background: conic-gradient(from 0.25turn at 25% 75%, #ff0000 0deg 90deg, #0000ff 90deg 1turn)');
    expect(un.fo).toHaveLength(1);
    expect(un.fo[0].co).toMatchObject({ a: 90, x: 25, y: 75 });
    expect(un.fo[0].co.s.length).toBeGreaterThanOrEqual(4);

    const { style: rep } = styleDe('background: repeating-conic-gradient(from 15deg, #ffffff 0deg 30deg, #000000 30deg 60deg)');
    expect(rep.fo).toHaveLength(1);
    expect(rep.fo[0].co.a).toBe(15);
    // Six périodes de 60° couvrent le tour complet.
    expect(rep.fo[0].co.s.length).toBeGreaterThanOrEqual(12);
    expect(rep.fo[0].co.s[0].p).toBe(0);
    expect(rep.fo[0].co.s.at(-1).p).toBe(1);
  });

  it('lit « repeating-linear-gradient » et « repeating-radial-gradient » sans toucher aux dégradés simples', () => {
    const { style: lin } = styleDe('background: repeating-linear-gradient(45deg, #f2f2f6 0 10px, #d9d9e0 10px 20px)');
    expect(lin.fo[0].l).toMatchObject({ a: 45, rp: true });
    expect(lin.fo[0].l.s.map((a: any) => [a.p, a.q ?? 0])).toEqual([[0, 0], [0, 10], [0, 10], [0, 20]]);

    const { style: rad } = styleDe('background: repeating-radial-gradient(circle at 20% 30%, #ff0000 0 8px, #0000ff 8px 16px)');
    expect(rad.fo[0].r).toMatchObject({ x: 20, y: 30, ci: true, rp: true });

    // Coût zéro sur un dégradé ordinaire : ni « rp » ni « t ».
    const { style: simple } = styleDe('background: linear-gradient(90deg, #112233, #445566)');
    expect(simple.fo).toEqual([{ l: { a: 90, s: [{ c: [0.067, 0.133, 0.2, 1], p: 0 }, { c: [0.267, 0.333, 0.4, 1], p: 1 }] } }]);
  });

  it('suit le thème clair et sombre, même avec « light-dark() » seul, et anime « background-position »', () => {
    const exactSeul = new CssExact([{ css: '.x { background: conic-gradient(light-dark(#ffffff, #000000), #888888); }' }], new Set());
    expect(exactSeul.aDuSombre).toBe(true);
    expect(styleDe('background: conic-gradient(light-dark(#ffffff, #000000), #888888)', false).style.fo[0].co.s[0].c).toEqual([1, 1, 1, 1]);
    expect(styleDe('background: conic-gradient(light-dark(#ffffff, #000000), #888888)', true).style.fo[0].co.s[0].c).toEqual([0, 0, 0, 1]);

    const { style: anime } = styleDe('background: repeating-linear-gradient(90deg, #efeff3 0 20px, #d9d9e0 20px 40px); background-size: 200% 100%; animation: glisse 1.4s infinite; } @keyframes glisse { from { background-position: 200% 0; } to { background-position: -200% 0; }');
    expect(anime.ka).toBeDefined();
    expect(anime.ka.e.map((e: any) => e.s.fo[0].t.x)).toEqual([{ c: 200 }, { c: -200 }]);
  });
});

describe('les trois cibles natives', () => {
  it.each(['apple', 'android', 'windows'] as const)('%s reçoit les dégradés en clair et en sombre sans avertissement de perte', (cible) => {
    const f = produire({ apple: genererProjetApple, android: genererProjetAndroid, windows: genererProjetWindows }[cible]);
    const code = tout(f);
    expect(code).toContain('"co":');
    expect(code).toContain('"rp":true');
    // Clair (#d91e26 -> 0.851) et sombre (#ff453a -> 1, 0.271, 0.227) sont tous les deux produits.
    expect(code).toContain('[0.851,0.118,0.149,1]');
    expect(code).toContain('[1,0.271,0.227,1]');
    if (cible !== 'windows') expect(code).toContain('"ka":');
  });

  it.skipIf(!avecSwift)('Apple : se compile pour Mac et iPhone, et peint les bons pixels à l’écran', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-degrades-'));
    try {
      const f = produire(genererProjetApple);
      const sources = ecrireSwift(d, f);
      const sdkIos = spawnSync('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-path'], { encoding: 'utf8' }).stdout.trim();
      if (sdkIos) {
        const ios = swiftc(d, ['-typecheck', '-sdk', sdkIos, '-target', 'arm64-apple-ios18.0-simulator', ...sources]);
        expect(ios.status, erreursSwift(ios)).toBe(0);
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    @MainActor func image(_ json: String, _ l: CGFloat, _ h: CGFloat) -> NSBitmapImageRep {
        let s = StyleHumalis.lire(json)
        let r = ImageRenderer(content: BoiteHumalis(s) { EmptyView() }.environment(\\.echelleHumalis, 1).frame(width: l, height: h))
        r.scale = 1
        let cg = r.cgImage!
        return NSBitmapImageRep(cgImage: cg)
    }
    func teinte(_ rep: NSBitmapImageRep, _ x: Int, _ y: Int) -> String {
        let c = rep.colorAt(x: x, y: y)!.usingColorSpace(.sRGB)!
        let r = c.redComponent, v = c.greenComponent, b = c.blueComponent
        if r > 0.9 && v > 0.9 && b < 0.2 { return "jaune" }
        if r > 0.9 && v < 0.25 && b < 0.1 { return "rouge" }
        if r < 0.1 && v > 0.9 && b < 0.2 { return "vert" }
        if r < 0.1 && v < 0.25 && b > 0.9 { return "bleu" }
        return "\(r),\(v),\(b)"
    }
    // 0deg est en haut et tourne dans le sens horaire : haut-droite rouge, bas-droite vert, bas-gauche bleu, haut-gauche jaune.
    let conique = image(#"{"d":"block","la":{"p":100},"ha":{"p":100},"fo":[{"co":{"a":0,"x":50,"y":50,"s":[{"c":[1,0,0,1],"p":0},{"c":[1,0,0,1],"p":0.25},{"c":[0,1,0,1],"p":0.25},{"c":[0,1,0,1],"p":0.5},{"c":[0,0,1,1],"p":0.5},{"c":[0,0,1,1],"p":0.75},{"c":[1,1,0,1],"p":0.75},{"c":[1,1,0,1],"p":1}]}}]}"#, 100, 100)
    print("q1", teinte(conique, 75, 25))
    print("q2", teinte(conique, 75, 75))
    print("q3", teinte(conique, 25, 75))
    print("q4", teinte(conique, 25, 25))
    // Linéaire répété horizontal : tranches de 10 px rouges puis bleues sur 100 px.
    let repLin = image(#"{"d":"block","la":{"p":100},"ha":{"p":40},"fo":[{"l":{"a":90,"rp":true,"s":[{"c":[1,0,0,1],"p":0},{"c":[1,0,0,1],"p":0,"q":10},{"c":[0,0,1,1],"p":0,"q":10},{"c":[0,0,1,1],"p":0,"q":20}]}}]}"#, 100, 40)
    print("l5", teinte(repLin, 5, 20))
    print("l15", teinte(repLin, 15, 20))
    print("l65", teinte(repLin, 65, 20))
    print("l75", teinte(repLin, 75, 20))
    // Radial répété en cercle depuis le centre (50, 50) : anneaux de 10 px rouges puis bleus.
    let repRad = image(#"{"d":"block","la":{"p":100},"ha":{"p":100},"fo":[{"r":{"x":50,"y":50,"rx":70.7,"ry":70.7,"ci":true,"rp":true,"s":[{"c":[1,0,0,1],"p":0},{"c":[1,0,0,1],"p":0,"q":10},{"c":[0,0,1,1],"p":0,"q":10},{"c":[0,0,1,1],"p":0,"q":20}]}}]}"#, 100, 100)
    print("r5", teinte(repRad, 55, 50))
    print("r15", teinte(repRad, 65, 50))
    print("r25", teinte(repRad, 75, 50))
    print("r35", teinte(repRad, 85, 50))
}
`);
      const mac = swiftc(d, [...sources, join(d, 'main.swift'), '-o', join(d, 'programme')]);
      expect(mac.status, erreursSwift(mac)).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      expect(sortie).toContain('q1 rouge');
      expect(sortie).toContain('q2 vert');
      expect(sortie).toContain('q3 bleu');
      expect(sortie).toContain('q4 jaune');
      expect(sortie).toContain('l5 rouge');
      expect(sortie).toContain('l15 bleu');
      expect(sortie).toContain('l65 rouge');
      expect(sortie).toContain('l75 bleu');
      expect(sortie).toContain('r5 rouge');
      expect(sortie).toContain('r15 bleu');
      expect(sortie).toContain('r25 rouge');
      expect(sortie).toContain('r35 bleu');
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);

  it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => {
    expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]);
  }, 400_000);
});
