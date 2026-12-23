/** Apple, pages dessinées : un mot plus long que sa place reste entier, comme dans un navigateur, sauf si le CSS le coupe. Mesuré dans de vraies vues SwiftUI. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    texte "Un environnement" avec style "a"\n    texte "Un environnement" avec style "b"\n');
const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'p { font-size:20px; margin:0; }\n.b { overflow-wrap:anywhere; }']]) });

it('la page donne son texte à la mesure, et le CSS dit où un mot se coupe', () => {
  const tout = [...fichiers.values()].map(String).join('\n');
  expect(tout).toMatch(/\.modifier\(StyleTexteHumalis\([^\n]+, mots: "Un environnement"\)\)/);
  expect(tout).toMatch(/"cm":"a"/);
});

it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('trop étroit : deux lignes et un mot entier ; « anywhere » : coupé', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-mots-'));
  try {
    const sources = [...fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
struct Mesure: Layout {
    let large: CGFloat; let nom: String
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let t = subviews[0].sizeThatFits(ProposedViewSize(width: large, height: nil)), une = subviews[0].sizeThatFits(.unspecified)
        print(nom, "lignes", Int((t.height / une.height).rounded()), "large", t.width > large ? "dépasse" : "tient")
        return t
    }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) { subviews[0].place(at: b.origin, proposal: ProposedViewSize(b.size)) }
}
MainActor.assumeIsolated {
    for (nom, css, large) in [("entier", "", 60.0), ("coupe", ",\\"cm\\":\\"a\\"", 60.0), ("place", "", 400.0), ("minimum", "", 0.0)] {
        let v = NSHostingView(rootView: Mesure(large: large, nom: nom) { Text(verbatim: "Un environnement").modifier(StyleTexteHumalis(StyleHumalis.lire("{\\"d\\":\\"block\\",\\"t\\":20\\(css)}"), mots: "Un environnement")) })
        _ = v.fittingSize
    }
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    const lu = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n');
    expect([...new Set(lu)]).toEqual(['entier lignes 2 large dépasse', expect.stringMatching(/^coupe lignes ([3-9]) large tient$/), 'place lignes 1 large tient', 'minimum lignes 2 large dépasse']);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
