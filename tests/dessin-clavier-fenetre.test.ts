/** Mac, pages dessinées : Tab reste dans la fenêtre ouverte, et le curseur revient à la page quand elle se ferme. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" dessinee pour 700 par 500 :
    variable ouvrir = faux
    titre "Accueil"
    champ "Recherche"
    champ "Ville"
    bouton "Ajouter"
    quand l'utilisateur clique sur "Ajouter" :
        montrer "Élève"
    fenetre "Élève" :
        champ "Nom"
        champ "Classe"
`;

describe.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Tab dans une vraie fenêtre Mac', () => {
  it('va d’une saisie à l’autre de la fenêtre, dans les deux sens, puis le curseur revient où il était', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-clavier-'));
    try {
      const { application, diagnostics } = compiler(SOURCE);
      expect(diagnostics.filter((x) => x.gravite === 'erreur').map((x) => x.message)).toEqual([]);
      const produits = [...genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'body{margin:0}']]) }).fichiers].map(([c, t]) => [c, String(t)] as const);
      const sources = produits.filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t); return f; });
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor final class Etat: ObservableObject { @Published var ouverte = false; @Published var textes = ["", "", "", ""] }
struct Vue: View {
    @ObservedObject var etat: Etat
    func champ(_ i: Int) -> some View { SaisieDessineeHumalis(s: .racine, texte: $etat.textes[i], indice: ["Recherche", "Ville", "Nom", "Classe"][i]).frame(width: 200, height: 30) }
    var body: some View {
        VStack { champ(0); champ(1)
            FenetreDessineeHumalis(ouverte: $etat.ouverte, titre: "Élève", obligatoire: false, boite: .racine, styles: [:]) { champ(2); champ(3) }
        }
        .frame(width: 700, height: 500)
        .overlayPreferenceValue(CleFenetresHumalis.self) { posees in ZStack { ForEach(posees) { $0.vue(.light) } } }
    }
}
MainActor.assumeIsolated {
    _ = NSApplication.shared
    NSApplication.shared.setActivationPolicy(.prohibited)
    // « L'accès complet au clavier » des réglages du Mac, choisi par l'essai.
    let complet = CommandLine.arguments[1] == "complet", lire: @convention(block) (AnyObject) -> Bool = { _ in complet }
    method_setImplementation(class_getInstanceMethod(NSApplication.self, #selector(getter: NSApplication.isFullKeyboardAccessEnabled))!, imp_implementationWithBlock(lire))
    let etat = Etat(), f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 700, height: 500), styleMask: [.titled], backing: .buffered, defer: false)
    f.contentView = NSHostingView(rootView: Vue(etat: etat)); f.orderBack(nil)
    @MainActor func attendre(_ n: Int = 12) { for _ in 0..<n { RunLoop.main.run(until: Date().addingTimeInterval(0.05)); f.contentView!.layoutSubtreeIfNeeded() } }
    @MainActor func champs(_ v: NSView) -> [NSTextField] { ((v as? NSTextField).map { $0.isEditable ? [$0] : [] } ?? []) + v.subviews.flatMap(champs) }
    @MainActor func ici() -> String { let c = (f.firstResponder as? NSTextView)?.delegate as? NSTextField; return c?.placeholderAttributedString?.string ?? c?.placeholderString ?? "aucun" }
    @MainActor func tab(_ maj: Bool = false) {
        let e = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: maj ? .shift : [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: f.windowNumber, context: nil, characters: maj ? "\\u{19}" : "\\t", charactersIgnoringModifiers: "\\t", isARepeat: false, keyCode: 48)!
        NSApplication.shared.sendEvent(e); attendre(3)
    }
    attendre()
    f.makeFirstResponder(champs(f.contentView!)[1]); print("page", ici())
    etat.ouverte = true; attendre(20)
    print("ouverte", ici());
    var suite: [String] = []
    for _ in 0..<3 { tab(); suite.append(ici()) }
    tab(true); suite.append(ici())
    print("tab", suite.joined(separator: ","))
    etat.ouverte = false; attendre(20); print("fermée", ici())
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
      // Avec l'accès complet, macOS déplace lui-même le curseur ; la fenêtre d'essai n'est pas au premier plan, il n'y déplace rien.
      const lu = (mode: string) => spawnSync(join(d, 'p'), [mode], { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n');
      expect(lu('simple')).toEqual(['page Ville', 'ouverte Nom', 'tab Classe,Nom,Classe,Nom', 'fermée Ville']);
      expect(lu('complet').filter((l) => !l.startsWith('tab'))).toEqual(['page Ville', 'ouverte Nom', 'fermée Ville']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});
