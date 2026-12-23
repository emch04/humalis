/**
 * Apple, pages dessinées : une colonne « auto » ou « 1fr » d'une grille et un élément d'une rangée ne descendent pas sous leur plus long mot,
 * comme dans un navigateur ; sinon un mot entier passerait sur son voisin. Placé dans de vraies vues SwiftUI.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    texte "Un environnement" avec style "a"\n');
const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'p { font-size:20px; margin:0; }']]) });

it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('le voisin commence après le mot, sauf si le CSS laisse rétrécir ou couper', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-plus-long-mot-'));
  try {
    const sources = [...fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
nonisolated(unsafe) var cadres: [String: CGRect] = [:]
struct Temoin: Layout {
    let nom: String
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { subviews[0].sizeThatFits(proposal) }
    func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) { cadres[nom] = b; subviews[0].place(at: b.origin, proposal: ProposedViewSize(b.size)) }
}
func style(_ j: String) -> StyleHumalis { StyleHumalis.lire("{\\"t\\":20\\(j.isEmpty ? "" : "," + j)}") }
struct Case: View {
    let nom: String, mot: String, s: StyleHumalis
    var body: some View { Temoin(nom: nom) { BoiteHumalis(s) { BoiteHumalis(style("\\"d\\":\\"block\\"")) { Text(verbatim: mot).modifier(StyleTexteHumalis(s, mots: mot)) }.itemHumalis(style("\\"d\\":\\"block\\"")) } }.itemHumalis(s) }
}
@MainActor func essayer(_ nom: String, _ boite: String, _ item: String, _ large: CGFloat) {
    cadres = [:]
    let i = style("\\"d\\":\\"block\\"" + (item.isEmpty ? "" : "," + item))
    let v = NSHostingView(rootView: BoiteHumalis(style(boite)) { Case(nom: "a", mot: "Un environnement", s: i); Case(nom: "b", mot: "à 11:25", s: i) }.frame(width: large, height: 300, alignment: .topLeading))
    v.frame = NSRect(x: 0, y: 0, width: large, height: 300)
    v.layoutSubtreeIfNeeded()
    let a = cadres["a"]!, b = cadres["b"]!
    print(nom, a.width > 115 ? "mot entier" : "plus étroit", a.maxX <= b.minX + 0.5 ? "sans chevauchement" : "chevauche", Int((a.height / b.height).rounded()) >= 1 ? "" : "?")
}
MainActor.assumeIsolated {
    let auto2 = "\\"d\\":\\"grid\\",\\"co\\":[{},{}]", part2 = "\\"d\\":\\"grid\\",\\"co\\":[{\\"fr\\":1},{\\"fr\\":1}]"
    essayer("auto", auto2, "", 130)
    essayer("part", part2, "", 130)
    essayer("rangée", "\\"d\\":\\"flex\\"", "", 130)
    essayer("auto-coupe", auto2, "\\"cm\\":\\"a\\"", 130)
    essayer("part-zéro", part2, "\\"lm\\":{\\"p\\":0}", 130)
    essayer("rangée-zéro", "\\"d\\":\\"flex\\"", "\\"lm\\":{\\"p\\":0}", 130)
    // « overflow-wrap: break-word » : le mot compte dans la plus petite largeur, mais il se coupe s'il manque de place.
    essayer("part-mot", part2, "\\"cm\\":\\"m\\"", 130)
    struct Hauteur: Layout {
        func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
            let t = subviews[0].sizeThatFits(ProposedViewSize(width: 60, height: nil)); print("break-word", t.width <= 60 ? "tient" : "dépasse"); return t
        }
        func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) { subviews[0].place(at: b.origin, proposal: ProposedViewSize(b.size)) }
    }
    // Des chiffres à largeur fixe (« tabular-nums ») sont plus larges que les autres : « 1184 » reste sur une ligne, dans la police du système et dans une autre.
    struct Chiffres: Layout {
        let nom: String
        func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
            let t = subviews[0].sizeThatFits(ProposedViewSize(width: 1, height: nil)), une = subviews[0].sizeThatFits(.unspecified)
            print(nom, "lignes", Int((t.height / une.height).rounded())); return t
        }
        func placeSubviews(in b: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) { subviews[0].place(at: b.origin, proposal: ProposedViewSize(b.size)) }
    }
    for (nom, police) in [("chiffres", ""), ("chiffres-police", ",\\"f\\":\\"Helvetica Neue\\"")] {
        _ = NSHostingView(rootView: Chiffres(nom: nom) { Text(verbatim: "1184").modifier(StyleTexteHumalis(style("\\"nb\\":true" + police), mots: "1184")) }).fittingSize
    }
    _ = NSHostingView(rootView: Hauteur { Text(verbatim: "Un environnement").modifier(StyleTexteHumalis(style("\\"cm\\":\\"m\\""), mots: "Un environnement")) }).fittingSize
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    const lu = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n').map((l) => l.trim());
    expect([...new Set(lu)]).toEqual([
      'auto mot entier sans chevauchement', 'part mot entier sans chevauchement', 'rangée mot entier sans chevauchement',
      'auto-coupe plus étroit sans chevauchement', 'part-zéro plus étroit sans chevauchement', 'rangée-zéro plus étroit sans chevauchement',
      'part-mot mot entier sans chevauchement', 'chiffres lignes 1', 'chiffres-police lignes 1', 'break-word tient',
    ]);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
