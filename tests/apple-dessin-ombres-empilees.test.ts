import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

/**
 * Plusieurs ombres sur une boîte : en CSS, la première est au-dessus des autres. Des anneaux faits de deux ombres (« 0 0 0 4px blanc,
 * 0 0 0 8px rouge ») donnaient un disque plein : la rouge, plus large, recouvrait la blanche. Dessiné pour de vrai, puis lu point par point.
 */
const COULEUR = { bleu: '[0,0,1,1]', blanc: '[1,1,1,1]', rouge: '[1,0,0,1]' };
const boite = (ombres: string) => `{"d":"block","la":{"p":20},"ha":{"p":20},"fo":[{"c":${COULEUR.bleu}}],"om":[${ombres}]}`;
const DEHORS = boite(`{"x":0,"y":0,"f":0,"e":4,"c":${COULEUR.blanc}},{"x":0,"y":0,"f":0,"e":8,"c":${COULEUR.rouge}}`);
const DEDANS = boite(`{"x":0,"y":0,"f":0,"e":3,"c":${COULEUR.blanc},"i":true},{"x":0,"y":0,"f":0,"e":6,"c":${COULEUR.rouge},"i":true}`);

it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('la première ombre est au-dessus', () => {
  const { application } = compiler('page "accueil" dessinee pour 390 par 800 :\n    texte "a"\n');
  const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' });
  const d = mkdtempSync(join(tmpdir(), 'humalis-ombres-'));
  try {
    const sources = [...fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    for style in [#"${DEHORS}"#, #"${DEDANS}"#] {
        let rendu = ImageRenderer(content: ZStack { Color.green; BoiteHumalis(StyleHumalis.lire(style)) { EmptyView() }.frame(width: 20, height: 20) }.frame(width: 60, height: 60))
        rendu.scale = 1
        let image = NSBitmapImageRep(cgImage: rendu.cgImage!)
        func nom(_ x: Int) -> String {
            guard let c = image.colorAt(x: x, y: 30)?.usingColorSpace(.deviceRGB) else { return "rien" }
            return c.redComponent > 0.5 ? (c.blueComponent > 0.5 ? "blanc" : "rouge") : c.blueComponent > 0.5 ? "bleu" : "vert"
        }
        print("§" + [5, 14, 18, 21, 24, 30].map(nom).joined(separator: " "))
    }
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
    const lues = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1));
    expect(lues).toEqual(['vert rouge blanc bleu bleu bleu', 'vert vert vert blanc rouge bleu']);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 700_000);
