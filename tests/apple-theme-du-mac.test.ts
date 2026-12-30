import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

// « mode automatique » sur Mac : la page prend le thème du système en même temps que la barre de la fenêtre, sans attendre qu'autre chose
// la redessine. Une vraie fenêtre, et le thème que son contenu lit.
const PROGRAMME = `import SwiftUI
import AppKit
nonisolated(unsafe) var lu: ColorScheme?
struct Temoin: View { @Environment(\\.colorScheme) private var theme; var body: some View { Color.clear.onChange(of: theme, initial: true) { lu = $1 } } }
struct Racine: View { var body: some View { Temoin().themeHumalis(Apparence.commun.schema) } }
MainActor.assumeIsolated {
    UserDefaults.standard.removeObject(forKey: "humalis:theme")
    NSApplication.shared.setActivationPolicy(.prohibited)
    let f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 200, height: 200), styleMask: [.titled], backing: .buffered, defer: false)
    f.contentView = NSHostingView(rootView: Racine())
    func attendre() { f.contentView!.layoutSubtreeIfNeeded(); RunLoop.main.run(until: Date().addingTimeInterval(0.3)) }
    func dire(_ quoi: String) { attendre(); print("\\(quoi) \\(lu == .dark ? "sombre" : "clair") \\(f.effectiveAppearance.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? "sombre" : "clair")") }
    dire("depart")
    Apparence.commun.definir(.clair); dire("clair")
    Apparence.commun.definir(.automatique); dire("auto")
    Apparence.commun.definir(.sombre); dire("sombre")
    Apparence.commun.definir(.automatique); dire("auto")
}
`;

describe.skipIf(!avecSwift)('Mac : le thème choisi', () => {
  it('la page et la barre de la fenêtre changent ensemble, retour au thème du système compris', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-theme-mac-'));
    try {
      const { application } = compiler('page "accueil" en pleine fenetre dessinee pour 1000 par 700 :\n    titre "A"\n');
      const sources = [...genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' }).fichiers].filter(([n, t]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n) && typeof t === 'string').map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t as string); return f; });
      writeFileSync(join(d, 'main.swift'), PROGRAMME);
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 8)).toEqual([]);
      const lignes = spawnSync(join(d, 'p'), [], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, CFFIXED_USER_HOME: d } }).stdout.trim().split('\n').map((l) => l.split(' '));
      const systeme = lignes[0]![1]!;
      expect(lignes).toEqual([['depart', systeme, systeme], ['clair', 'clair', 'clair'], ['auto', systeme, systeme], ['sombre', 'sombre', 'sombre'], ['auto', systeme, systeme]]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});
