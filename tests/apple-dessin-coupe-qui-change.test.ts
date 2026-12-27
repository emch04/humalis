import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

/**
 * Un téléphone qu'on tourne : la boîte de la page se met à couper ce qui dépasse (« overflow: hidden » dans un « @media »). Ce qu'elle
 * contient garde son état, comme dans un navigateur : un texte en cours, une fenêtre ouverte. La vue changeait de forme, et tout repartait de zéro.
 */
const CSS = '.vue{padding:4px}@media (min-width:701px){.vue{overflow:hidden}}.fixe{overflow:hidden}.simple{padding:2px}';
const { application } = compiler('utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 800 :\n    titre "A"\n    bloc avec style "vue" :\n        champ "Message"\n    bloc avec style "fixe" :\n        texte "b"\n    bloc avec style "simple" :\n        texte "c"\n');
const { fichiers } = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) });
const dessin = String(fichiers.get('Essai/Humalis/Dessin.swift'));
const styles = new Map([...dessin.matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1]!, JSON.parse(m[2]!) as Record<string, unknown>]));
/** Les styles d'un même choix, écrits sur place (« varianteHumalis ») ou nommés dans la table (« choixHumalis »). */
const page = String(fichiers.get('Essai/Pages/PageAccueil.swift'));
const choix = [...`${page}\n${dessin}`.matchAll(/(?:varianteHumalis|choixHumalis)\(([^()]*StylesDessines[^()]*|\[[^()]*)\)/g)].map((m) => [...m[1]!.matchAll(/\bs\d+\b/g)].map((s) => styles.get(s[0])!));

it('seule une boîte qui coupe dans un cas et pas dans l’autre le dit', () => {
  const change = choix.filter((l) => new Set(l.map((s) => s.oh === true)).size > 1);
  expect(change.length).toBeGreaterThan(0);
  for (const l of change) expect(l.map((s) => s.cs)).toEqual(l.map(() => true));
  for (const l of choix.filter((l) => !change.includes(l))) expect(l.map((s) => s.cs)).toEqual(l.map(() => undefined));
});

it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('son contenu garde son état quand elle se met à couper', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-coupe-'));
  try {
    const sources = [...fichiers].filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, String(t)); return f; });
    const [avant, apres] = ['', ',"oh":true'].map((c) => `StyleHumalis.lire(#"{"d":"block","cs":true${c}}"#)`);
    const [verre, sans] = [',"lg":1', ''].map((c) => `StyleHumalis.lire(#"{"d":"block","vs":true${c}}"#)`);
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor @Observable final class Tour { var fait = false }
nonisolated(unsafe) var vies = 0
struct Saisie: View { @State private var vie: Int? = nil; var body: some View { Color.clear.frame(width: 10, height: 10).onAppear { vies += 1; vie = vies } } }
struct Page: View {
    let tour: Tour, a: StyleHumalis, b: StyleHumalis
    var body: some View { BoiteHumalis(tour.fait ? b : a) { Saisie() } }
}
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    for (nom, a, b) in [("coupe", ${avant}, ${apres}), ("verre", ${sans}, ${verre})] {
        vies = 0
        let tour = Tour(), fenetre = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 100, height: 100), styleMask: [], backing: .buffered, defer: false)
        fenetre.contentView = NSHostingView(rootView: Page(tour: tour, a: a, b: b)); fenetre.contentView?.layoutSubtreeIfNeeded()
        RunLoop.main.run(until: Date().addingTimeInterval(0.3))
        tour.fait = true
        RunLoop.main.run(until: Date().addingTimeInterval(0.3)); fenetre.contentView?.layoutSubtreeIfNeeded()
        print("§" + nom + " " + String(vies))
    }
}
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 600_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
    expect(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout.split('\n').filter((l) => l.startsWith('§'))).toEqual(['§coupe 1', '§verre 1']);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 700_000);
