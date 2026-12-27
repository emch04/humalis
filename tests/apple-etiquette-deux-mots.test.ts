/**
 * Apple, pages dessinées : une étiquette de deux mots entre une pastille et son nombre (« ▪ Solo offert 0 »), dans des rangées qui
 * passent à la ligne. SwiftUI pose parfois la boîte avec un cheveu de moins que ce qu'elle a demandé (l'arrondi au pixel) : le texte
 * rétrécissait d'autant, se mesurait sur deux lignes et montait d'une demi-ligne. Un manque d'un point au plus ne rétrécit personne.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';
import type { NoeudVue } from '../src/ri/types.js';

const CSS = '*{box-sizing:border-box}.cle{display:flex;align-items:center;gap:8px}.pastille{flex:none;width:10px;height:10px}.mot{display:block}';

it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('l’étiquette garde sa ligne quand la boîte est arrondie', () => {
  const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    texte "a"\n');
  const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'p{margin:0}']]) });
  const bloc = (classe: string, ...corps: NoeudVue[]) => ({ type: 'bloc', genre: 'bloc', options: [], classes: [classe], corps, ligne: 1 }) as unknown as NoeudVue;
  const mot = bloc('mot'), pastille = bloc('pastille'), cle = bloc('cle', pastille, mot), exact = new CssExact([{ css: CSS }], new Set()), lu = exact.resoudre([cle], { largeur: 390, hauteur: 800 });
  const lire = (n: NoeudVue) => `StyleHumalis.lire(${JSON.stringify(exact.table.find((t) => lu.de(n)!.code.endsWith(`.${t.nom}`))!.json)})`;
  const d = mkdtempSync(join(tmpdir(), 'humalis-etiquette-'));
  try {
    const sources = [...fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
nonisolated(unsafe) var retrait: CGFloat = 0
nonisolated(unsafe) var pose = CGRect.zero
/** Pose sa boîte avec un peu moins que ce qu'elle a demandé, comme SwiftUI quand il l'arrondit au pixel. */
struct Arrondie: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { subviews[0].sizeThatFits(.unspecified) }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) { let t = subviews[0].sizeThatFits(.unspecified); subviews[0].place(at: b.origin, proposal: ProposedViewSize(width: t.width - retrait, height: t.height)) }
}
/** Un texte de deux mots, large de 70 points : à la moindre place de moins, il passe sur deux lignes, comme sur iPhone. */
struct DeuxMots: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { (proposal.width ?? 70) >= 70 ? CGSize(width: 70, height: 18) : CGSize(width: 40, height: 36) }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) { pose = b }
}
MainActor.assumeIsolated {
    let cle = ${lire(cle)}, pastille = ${lire(pastille)}, mot = ${lire(mot)}
    for pas in [0, 0.2, 0.34, 0.5, 0.9, 20] as [CGFloat] {
        retrait = pas
        let v = NSHostingView(rootView: Arrondie { BoiteHumalis(cle) { BoiteHumalis(pastille) { SwiftUI.Color.clear }.itemHumalis(pastille); DeuxMots { SwiftUI.Color.clear }.itemHumalis(mot) } }.frame(width: 340, height: 100, alignment: .topLeading))
        v.frame = NSRect(x: 0, y: 0, width: 340, height: 100); v.layoutSubtreeIfNeeded()
        print(Double(pas), Int(pose.height))
    }
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    // Le dernier manque est un vrai manque de place : le texte passe bien à la ligne.
    expect(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n')).toEqual(['0.0 18', '0.2 18', '0.34 18', '0.5 18', '0.9 18', '20.0 36']);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
