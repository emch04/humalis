/** « fichier "…" » : un fichier déposé sur le bouton passe par les mêmes contrôles de type et de poids qu'un fichier choisi. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

const SOURCE = `page "accueil" :
    variable photo = rien
    variable pieces = []
    titre "Accueil"
    fichier "Une image" dans photo accepte images avec maximum 1 Ko
    fichier "Des images" dans pieces accepte images avec plusieurs
`;
const produire = (generer: unknown) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return [...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis' }).fichiers].map(([c, t]) => [c, String(t)] as const);
};

describe.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Mac : de vrais fichiers déposés sur le bouton', () => {
  it('garde l’image ; refuse le mauvais type, le trop lourd, le dossier et le lien qui se fait passer pour une image', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-depot-'));
    try {
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
      const deposes = join(d, 'deposes');
      mkdirSync(join(deposes, 'dossier.png'), { recursive: true });
      writeFileSync(join(deposes, 'a.png'), png); writeFileSync(join(deposes, 'b.png'), png);
      writeFileSync(join(deposes, 'gros.png'), Buffer.concat([png, Buffer.alloc(5000)]));
      writeFileSync(join(deposes, 'secret.txt'), 'secret');
      symlinkSync(join(deposes, 'secret.txt'), join(deposes, 'lien.png'));
      const sources = produire(genererProjetApple).filter(([n]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(n)).map(([n, t]) => { const f = join(d, n.split('/').pop()!); writeFileSync(f, t); return f; });
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor final class Etat: ObservableObject { @Published var un: FichierChoisi?; @Published var plusieurs: [FichierChoisi] = [] }
struct Vue: View {
    @ObservedObject var etat: Etat
    let images = [FamilleFichier(nom: "images", mime: ["image/*"], extensions: [])]
    var body: some View {
        VStack(spacing: 0) {
            ChoixFichierHumalis(libelle: "Un", fichier: $etat.un, familles: images, maximum: 1024).frame(width: 400, height: 150)
            ChoixFichierHumalis(libelle: "Plusieurs", liste: $etat.plusieurs, familles: images).frame(width: 400, height: 150)
        }
    }
}
final class Depot: NSObject, NSDraggingInfo {
    let pb: NSPasteboard, ou: NSPoint, f: NSWindow
    init(_ urls: [URL], _ ou: NSPoint, _ f: NSWindow) { pb = NSPasteboard(name: .init("humalis-essai-\\(UUID().uuidString)")); self.ou = ou; self.f = f; super.init(); pb.clearContents(); pb.writeObjects(urls as [NSURL]) }
    var draggingDestinationWindow: NSWindow? { f }
    var draggingSourceOperationMask: NSDragOperation { .copy }
    var draggingLocation: NSPoint { ou }
    var draggedImageLocation: NSPoint { ou }
    var draggedImage: NSImage? { nil }
    var draggingPasteboard: NSPasteboard { pb }
    var draggingSource: Any? { nil }
    var draggingSequenceNumber: Int { pb.changeCount }
    func slideDraggedImage(to screenPoint: NSPoint) {}
    var draggingFormation: NSDraggingFormation = .default
    var animatesToDestination = false
    var numberOfValidItemsForDrop = 1
    func enumerateDraggingItems(options: NSDraggingItemEnumerationOptions = [], for view: NSView?, classes: [AnyClass], searchOptions: [NSPasteboard.ReadingOptionKey: Any] = [:], using block: @escaping (NSDraggingItem, Int, UnsafeMutablePointer<ObjCBool>) -> Void) {}
    var springLoadingHighlight: NSSpringLoadingHighlight { .none }
    func resetSpringLoading() {}
}
MainActor.assumeIsolated {
    _ = NSApplication.shared
    NSApplication.shared.setActivationPolicy(.prohibited)
    let etat = Etat(), f = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 400, height: 300), styleMask: [.borderless], backing: .buffered, defer: false)
    f.contentView = NSHostingView(rootView: Vue(etat: etat)); f.orderBack(nil)
    @MainActor func attendre(_ n: Int = 12) { for _ in 0..<n { RunLoop.main.run(until: Date().addingTimeInterval(0.05)); f.contentView!.layoutSubtreeIfNeeded() } }
    @MainActor func cible(_ v: NSView, _ p: NSPoint) -> NSView? { for s in v.subviews.reversed() { if let c = cible(s, p) { return c } }; return !v.registeredDraggedTypes.isEmpty && v.convert(v.bounds, to: nil).contains(p) ? v : nil }
    @MainActor func deposer(_ noms: [String], _ y: CGFloat) {
        let p = NSPoint(x: 200, y: y), info = Depot(noms.map { URL(fileURLWithPath: CommandLine.arguments[1]).appendingPathComponent($0) }, p, f)
        guard let v = cible(f.contentView!, p) else { print("aucune cible"); return }
        _ = v.draggingEntered(info); _ = v.draggingUpdated(info)
        if v.prepareForDragOperation(info) { _ = v.performDragOperation(info); v.concludeDragOperation(info) }
        attendre()
    }
    attendre()
    for nom in ["a.png", "secret.txt", "gros.png", "dossier.png", "lien.png"] { etat.un = nil; deposer([nom], 225); print(nom, etat.un?.nom ?? "refusé", etat.un?.type ?? "-") }
    deposer(["a.png", "secret.txt", "b.png"], 75)
    // Trop lourd : son poids suffit, il n'est jamais copié.
    let passage = FileManager.default.enumerator(at: DossierDePassage.ouvert, includingPropertiesForKeys: nil)!.compactMap { ($0 as? URL)?.lastPathComponent }
    print("copié", passage.contains { $0.contains("gros") })
    print("plusieurs", etat.plusieurs.map(\\.nom).sorted().joined(separator: ","))
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
      expect(spawnSync(join(d, 'p'), [deposes], { encoding: 'utf8', timeout: 60_000 }).stdout.trim().split('\n')).toEqual(['a.png a.png image', 'secret.txt refusé -', 'gros.png refusé -', 'dossier.png refusé -', 'lien.png refusé -', 'copié false', 'plusieurs a.png,b.png']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});

it('Windows : le dépôt passe par le même contrôle que la fenêtre « Ouvrir », lien suivi d’abord, dossier écarté', () => {
  const cs = produire(genererProjetWindows).map(([, t]) => t).find((t) => t.includes('public static class Fichiers\n'))!;
  expect(cs).toMatch(/e\.Data\.GetData\(DataFormats\.FileDrop\) is string\[\] chemins\) Recevoir\(plusieurs \? chemins : chemins\.Where\(File\.Exists\)\.Take\(1\)/);
  expect(cs.indexOf('ResolveLinkTarget')).toBeLessThan(cs.indexOf('Accepte(mime, f.mime)) && !parExtension'));
});
