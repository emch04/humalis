import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * SwiftUI n'affiche pas un groupe vide : la tâche d'un composant qui ne fait que « quand la page se charge : » ne partait jamais,
 * et l'application attendait ses données pour toujours. Ici, la vraie vue est montrée dans une vraie fenêtre, hors de l'écran.
 */
const produire = (...lignes: string[]) => {
  const c = compiler(programme(...lignes));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis' });
  return (motif: RegExp) => String([...fichiers].find(([n]) => motif.test(n))![1]);
};
const SOURCE = [
  'variable journal = "" avec partagee', 'variable plein = faux avec partagee', 'variable tours = 0 avec partagee', '',
  'composant "Session" :', '>quand la page se charge :', '>>changer journal par "{journal}session "', '',
  'composant "Cache" :', '>si plein :', '>>texte "Enfin"', '>quand la page se charge :', '>>changer journal par "{journal}cache "', '>toutes les 250 millisecondes :', '>>changer tours par tours + 1', '',
  'composant "Visible" :', '>texte "Toujours"', '>quand la page se charge :', '>>changer journal par "{journal}visible "', '',
  'page "accueil" :', '>titre "Essai"', '>Session', '>bloc :', '>>texte "a"', '>>Cache', '>>texte "b"', '>Visible',
];

describe('Apple : un composant sans rien à montrer vit quand même', () => {
  it('une ancre quand il le faut, et seulement là', () => {
    const lire = produire(...SOURCE);
    expect(lire(/ComposantSession\.swift$/)).toContain('AncreHumalis()');
    expect(lire(/ComposantCache\.swift$/)).toContain('AncreHumalis()');
    expect(lire(/ComposantVisible\.swift$/)).not.toContain('AncreHumalis()');
    // Un composant vide qui n'a rien à faire n'a pas besoin d'ancre.
    expect(produire('composant "Peut" :', '>parametre p', '>si p est egal a 1 :', '>>texte "x"', '', 'page "accueil" :', '>titre "E"', '>Peut avec p 2')(/ComposantPeut\.swift$/)).not.toContain('AncreHumalis()');
  });
  it('à côté d’une liste, il n’est pas dans une pile paresseuse, qui ne le ferait pas vivre', () => {
    const page = (nom: string) => produire(...SOURCE.slice(0, -7), '>titre "Essai"', '>variable noms = ["a"]', '>pour chaque n dans noms :', '>>texte n', `>${nom}`)(/PageAccueil\.swift$/);
    expect(page('Cache')).not.toContain('paresseuse: true');
    expect(page('pour chaque k dans ["a"] :\n        Session')).not.toContain('paresseuse: true');
    expect(page('Visible')).toContain('paresseuse: true');
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('dans une vraie fenêtre : les tâches partent une fois, la minuterie tourne, la mise en page ne bouge pas', () => {
    const lire = produire(...SOURCE);
    const biblio = lire(/\/Interface\.swift$/);
    const ancre = /struct AncreHumalis: View \{[\s\S]*?\n\}\n/.exec(biblio)![0];
    const nettoyer = (vue: string) => vue.replace(/^\s*#sourceLocation.*\n/gm, '').replace('import SwiftUI', '');
    const d = mkdtempSync(join(tmpdir(), 'humalis-ancre-'));
    try {
      writeFileSync(join(d, 'Vues.swift'), `import SwiftUI
@MainActor @Observable final class Partage { static let commun = Partage(); var journal = ""; var plein = false; var tours: Double = 0 }
extension EnvironmentValues { @Entry var ecartHumalis: CGFloat = 12 }
func minuterie(_ ms: Double, repete: Bool, _ corps: @MainActor (Bool) async -> Void) async {
  repeat { try? await Task.sleep(for: .milliseconds(ms)); if Task.isCancelled { return }; await corps(false) } while repete
}
${ancre}
${['Session', 'Cache', 'Visible'].map((n) => nettoyer(lire(new RegExp(`Composant${n}\\.swift$`)))).join('\n')}
`);
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
nonisolated(unsafe) var hauteurs: [String: CGFloat] = [:]
struct Mesure: ViewModifier { let n: String; func body(content: Content) -> some View { content.onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { hauteurs[n] = $0 } } }
struct Racine: View { var body: some View { VStack {
  VStack(spacing: 12) { Text("a"); Text("b") }.modifier(Mesure(n: "sans"))
  VStack(spacing: 12) { Text("a"); ComposantSession(); Text("b"); ComposantVisible() }.modifier(Mesure(n: "trois"))
  VStack(spacing: 30) { Text("a"); ComposantCache(); Text("b") }.environment(\\.ecartHumalis, 30).modifier(Mesure(n: "avec"))
} } }
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let w = NSWindow(contentRect: .init(x: -4000, y: 0, width: 400, height: 600), styleMask: [.titled], backing: .buffered, defer: false)
w.contentView = NSHostingView(rootView: Racine()); w.orderFrontRegardless()
func dire(_ q: String) { MainActor.assumeIsolated { print(q, Partage.commun.journal.split(separator: " ").sorted().joined(separator: ","), Partage.commun.tours > 2, hauteurs["avec"]! - hauteurs["sans"]!) } }
DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { dire("1"); MainActor.assumeIsolated { Partage.commun.plein = true; Partage.commun.tours = 0 } }
DispatchQueue.main.asyncAfter(deadline: .now() + 3) { MainActor.assumeIsolated { Partage.commun.plein = false; Partage.commun.tours = 0 } }
DispatchQueue.main.asyncAfter(deadline: .now() + 5) { dire("2"); exit(0) }
app.run()
`);
      const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), 'Vues.swift', 'main.swift', '-o', 'essai'], { cwd: d, encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      const lu = spawnSync(join(d, 'essai'), { encoding: 'utf8', timeout: 30_000 });
      // Écart de 30 au lieu de 12 : 18 points de plus, et rien pour l'ancre. Le contenu parti, la minuterie tourne encore.
      expect(lu.stdout.trim().split('\n'), lu.stderr).toEqual(['1 cache,session,visible true 18.0', '2 cache,session,visible true 18.0']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});
