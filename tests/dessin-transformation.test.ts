/** « transform » d'une page dessinée : dans l'ordre du CSS, avec « skew », « matrix » et des fonctions mêlées, sur les trois cibles. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { composer, type EtapeDeTransformation, type Transformation } from '../src/cibles/commun/transformation-css.js';
import type { NoeudVue } from '../src/ri/types.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';
import { avecSwift } from './aide-serveur-natif.js';

type Affine = [number, number, number, number, number, number];
const fois = (m: Affine, n: Affine): Affine => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const tour = (a: number): Affine => { const r = (a * Math.PI) / 180; return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]; };
const seule = (e: EtapeDeTransformation): Affine => e.g === 't' ? [1, 0, 0, 1, e.x?.p ?? 0, e.y?.p ?? 0] : e.g === 'r' ? tour(e.a) : e.g === 'e' ? [e.x, 0, 0, e.y, 0, 0] : [...e.m, e.e, e.f];
/** Ce que les cibles dessinent : le déplacement, la rotation, la taille, puis la matrice. */
const dessinee = (t: Transformation): Affine => [[1, 0, 0, 1, t.tx?.p ?? 0, t.ty?.p ?? 0] as Affine, tour(t.ro2 ?? 0), [t.ec?.[0] ?? 1, 0, 0, t.ec?.[1] ?? 1, 0, 0] as Affine, [...(t.mt ?? [1, 0, 0, 1]), 0, 0] as Affine].reduce(fois);

const bloc = (...corps: NoeudVue[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes: ['x'], corps, ligne: 1 }) as NoeudVue;
const lire = (regles: string) => {
  const b = bloc(), exact = new CssExact([{ css: `.x{${regles}}` }], new Set());
  const lu = exact.resoudre([b], { largeur: 1000, hauteur: 800 }, 'page', 'macos', false);
  const style = JSON.parse(exact.table.find((t) => lu.de(b)!.code.endsWith(`.${t.nom}`))!.json) as Record<string, unknown>;
  return { t: Object.fromEntries(['tx', 'ty', 'ro2', 'ec', 'mt'].flatMap((k) => (k in style ? [[k, style[k]]] : []))), dit: JSON.stringify([...exact.nonRepris]) };
};

describe('les étapes, dans l’ordre du CSS', () => {
  it('trois mille suites tirées au sort donnent la même place qu’une multiplication de matrices', () => {
    let g = 7; const hasard = () => (g = (g * 48271) % 2147483647) / 2147483647, n = (a: number, b: number) => a + hasard() * (b - a);
    for (let i = 0; i < 3000; i++) {
      const etapes = Array.from({ length: 1 + Math.floor(hasard() * 5) }, (): EtapeDeTransformation => {
        const k = hasard();
        if (k < 0.3) return { g: 't', x: { p: n(-50, 50) }, ...(hasard() < 0.5 ? { y: { p: n(-50, 50) } } : {}) };
        if (k < 0.55) return { g: 'r', a: n(-400, 400) };
        if (k < 0.7) { const x = n(0.2, 3); return { g: 'e', x, y: x }; }
        if (k < 0.85) return { g: 'e', x: n(-2, 3), y: n(0.2, 3) };
        return { g: 'm', m: [n(0.5, 1.5), n(-1, 1), n(-1, 1), n(0.5, 1.5)], e: n(-9, 9), f: n(-9, 9) };
      });
      const t = composer(etapes), attendu = etapes.map(seule).reduce(fois);
      expect(t.approche).toBeUndefined();
      // Arrondi au millième à chaque nombre : l'écart grandit avec les tailles, jamais au-delà du pixel visible.
      dessinee(t).forEach((x, j) => expect(Math.abs(x - attendu[j]!), JSON.stringify(etapes)).toBeLessThan(j < 4 ? 0.05 : 0.01));
    }
  });
  it('ce qui se dit sans matrice garde ses nombres simples, pour une transition douce', () => {
    expect(lire('transform:translate(-50%,-50%) rotate(45deg) scale(1.2)').t).toEqual({ tx: { c: -50 }, ty: { c: -50 }, ro2: 45, ec: [1.2, 1.2] });
    expect(lire('transform:scale(1.1) rotate(.5turn)').t).toEqual({ ro2: 180, ec: [1.1, 1.1] });
    expect(lire('transform:translate(-50%,-50%) translateX(10px)').t).toEqual({ tx: { p: 10, c: -50 }, ty: { c: -50 } });
    expect(lire('transform:scale(.5) translateX(20px)').t).toEqual({ tx: { p: 10 }, ec: [0.5, 0.5] });
    expect(lire('transform:rotate(90deg) translateX(20px)').t).toEqual({ tx: { p: 0 }, ty: { p: 20 }, ro2: 90 });
  });
  it('« skew », « matrix » et les formes 3D qui restent dans le plan', () => {
    expect(lire('transform:skewX(45deg)').t).toEqual({ mt: [1, 0, 1, 1] });
    expect(lire('transform:skew(0deg, 45deg)').t).toEqual({ mt: [1, 1, 0, 1] });
    expect(lire('transform:matrix(1, .5, -.25, 2, 10, 20)').t).toEqual({ tx: { p: 10 }, ty: { p: 20 }, mt: [1, 0.5, -0.25, 2] });
    expect(lire('transform:matrix3d(1,.5,0,0, -.25,2,0,0, 0,0,1,0, 10,20,0,1)').t).toEqual({ tx: { p: 10 }, ty: { p: 20 }, mt: [1, 0.5, -0.25, 2] });
    expect(lire('transform:translate3d(10px, 5px, 0) rotateZ(5deg) translateZ(0)').t).toEqual({ tx: { p: 10 }, ty: { p: 5 }, ro2: 5 });
    expect(lire('transform:translate(calc(10px + 5px), 0)').t).toEqual({ tx: { p: 15 }, ty: { p: 0 } });
  });
  it('« translate », « rotate » et « scale » s’ajoutent à « transform », et la dernière règle efface la précédente', () => {
    expect(lire('transform:rotate(10deg);rotate:5deg;translate:4px 6px;scale:2').t).toEqual({ tx: { p: 4 }, ty: { p: 6 }, ro2: 15, ec: [2, 2] });
    expect(lire('transform:translateX(9px) skewX(45deg);transform:rotate(3deg)').t).toEqual({ ro2: 3 });
    expect(lire('transform:skewX(45deg);transform:none').t).toEqual({});
  });
  it('ce qui sort du plan est dit, comme un déplacement en part après une rotation', () => {
    for (const v of ['rotateX(30deg)', 'perspective(400px) rotateY(20deg)', 'matrix3d(1,0,0,.1, 0,1,0,0, 0,0,1,0, 0,0,0,1)']) expect(lire(`transform:${v}`).dit, v).toContain('dans le plan');
    expect(lire('transform:rotate(45deg) translateX(50%)').dit).toContain('après une rotation');
    expect(lire('transform:rotateX(0) skewX(4deg)').dit).not.toContain('transform');
  });
});

const boites: [string, string, Affine, [number, number]][] = [
  ['skewX(20deg)', 'transform:skewX(20deg)', [1, 0, Math.tan((20 * Math.PI) / 180), 1, 0, 0], [50, 50]],
  ['matrix', 'transform:matrix(1,.3,-.2,.8,12,-6)', [1, 0.3, -0.2, 0.8, 12, -6], [50, 50]],
  ['taille inégale tournée', 'transform:rotate(30deg) scale(1.3,.6)', fois(tour(30), [1.3, 0, 0, 0.6, 0, 0]), [50, 50]],
  ['taille inégale puis rotation', 'transform:scale(1.3,.6) rotate(30deg)', fois([1.3, 0, 0, 0.6, 0, 0], tour(30)), [50, 50]],
  ['rotation au coin', 'transform:rotate(20deg);transform-origin:0% 100%', tour(20), [0, 100]],
];
const CSS = `body{margin:0}.humalis-page{padding:0;margin:0;max-width:none}${boites.map(([, r], i) => `.b${i}{position:absolute;left:150px;top:${60 + i * 200}px;width:100px;height:100px;background:#ff0000;${r}}`).join('')}`;
const cibles = dessins(boites.map((_, i) => `    bloc avec style "b${i}" :\n        texte ""`).join('\n'), CSS);

it('la matrice voyage jusqu’aux trois cibles ; une page sans elle n’en porte rien', () => {
  for (const { texte } of cibles) expect(texte).toContain('"mt":[1,0,0.36397,1]');
  expect(dessins('    texte "A" avec style "a"', '.a{transform:rotate(4deg)}')[0]!.texte).not.toContain('InclinaisonHumalis');
});

it.skipIf(process.platform !== 'darwin' || !avecSwift)('Mac : chaque coin est là où le CSS le met (vraie fenêtre)', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-transform-'));
  try {
    const sources = [...cibles[0]!.fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    // Dedans et dehors, à 7 pixels de chaque coin, le long de la diagonale de la boîte.
    const points = boites.flatMap(([nom, , m, [ox, oy]], i) => [[0, 0], [100, 0], [100, 100], [0, 100]].flatMap(([x, y]) => [7, -7].map((k) => {
      const px = x! + (x ? -k : k) - ox, py = y! + (y ? -k : k) - oy;
      return { nom: `${nom} ${x},${y} ${k > 0 ? 'dedans' : 'dehors'}`, x: 150 + ox + m[0] * px + m[2] * py + m[4], y: 60 + i * 200 + oy + m[1] * px + m[3] * py + m[5] };
    })));
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let taille = CGRect(x: 0, y: 0, width: 900, height: 1100)
    let fenetre = NSWindow(contentRect: taille, styleMask: [.borderless], backing: .buffered, defer: false)
    let vue = NSHostingView(rootView: PageAccueil().frame(width: 900, height: 1100))
    fenetre.contentView = vue
    fenetre.orderFront(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(1.5))
    let image = vue.bitmapImageRepForCachingDisplay(in: vue.bounds)!
    vue.cacheDisplay(in: vue.bounds, to: image)
    let k = CGFloat(image.pixelsWide) / vue.bounds.width
    for (x, y) in [${points.map((p) => `(${p.x.toFixed(2)}, ${p.y.toFixed(2)})`).join(', ')}] as [(CGFloat, CGFloat)] {
        let c = image.colorAt(x: Int(x * k), y: Int(y * k))?.usingColorSpace(.sRGB)
        print((c?.redComponent ?? 0) > 0.8 && (c?.greenComponent ?? 1) < 0.4 && (c?.alphaComponent ?? 0) > 0.5 ? "dedans" : "dehors")
    }
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 400_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 6).join('\n')).toBe(0);
    const vus = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } }).stdout.trim().split('\n');
    expect(points.map((p, i) => `${p.nom} : ${vus[i]}`)).toEqual(points.map((p) => `${p.nom} : ${p.nom.split(' ').pop()}`));
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 500_000);
it.skipIf(!avecDotnet)('Windows : l’application se construit', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-transform-win-'));
  try {
    for (const [nom, contenu] of cibles[2]!.fichiers) { mkdirSync(dirname(join(d, nom)), { recursive: true }); writeFileSync(join(d, nom), octetsAEcrire(contenu as never) as string); }
    const r = spawnSync(DOTNET, ['build', '-c', 'Debug', '-p:EnableWindowsTargeting=true', '-p:UseSharedCompilation=false', '-v', 'q', '-nologo'], { cwd: d, encoding: 'utf8', timeout: 230_000 });
    expect(r.stdout.split('\n').filter((l) => /\berror [A-Z]+\d+/.test(l)).slice(0, 5)).toEqual([]);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 240_000);
verifierDessin(cibles);
