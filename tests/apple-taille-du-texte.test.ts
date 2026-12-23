/**
 * La taille du texte réglée dans l'iPhone : les pages dessinées la suivent, comme sur Android. Les lettres et leurs lignes grandissent,
 * les boîtes gardent leurs mesures. Mesuré dans une vraie vue SwiftUI.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le texte suit la taille choisie, jusqu’à deux fois', () => {
  const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    titre "Essai"\n');
  const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'h1 { font-size:20px; line-height:1.5; margin:0; }']]) });
  const d = mkdtempSync(join(tmpdir(), 'humalis-lettres-'));
  try {
    const sources = [...fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    let s = StyleHumalis.lire(#"{"d":"block","t":20,"li":1.5}"#)
    for (nom, taille) in [("petit", DynamicTypeSize.xSmall), ("normal", .large), ("grand", .xxxLarge), ("immense", .accessibility5)] {
        let v = NSHostingView(rootView: Text(verbatim: "Hg").modifier(StyleTexteHumalis(s)).environment(\\.dynamicTypeSize, taille))
        v.frame = CGRect(x: 0, y: 0, width: 300, height: 200); v.layoutSubtreeIfNeeded()
        RunLoop.main.run(until: Date().addingTimeInterval(0.2)); v.layoutSubtreeIfNeeded()
        print(nom, Int(v.fittingSize.height.rounded()))
    }
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    // Une ligne de 20 × 1,5 = 30 points à la taille normale.
    expect(spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n')).toEqual(['petit 25', 'normal 30', 'grand 41', 'immense 60']);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
