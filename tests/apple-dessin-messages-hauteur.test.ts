import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 83 : la feuille de base pose « .humalis-messages { position: fixed; top: 1rem; display: grid } », sans « bottom ».
 * Le navigateur donne à la liste la hauteur de ses messages (39 px pour une ligne). Le dessin iPhone lui donnait toute la
 * hauteur de l'écran, et le message s'étirait de la barre d'état jusqu'au clavier. La pile est affichée pour de vrai (Mac).
 */
const SOURCE = programme('page "accueil" dessinee pour 390 par 800 :', '>titre "Porte"');

describe('un message d’une page dessinée garde la hauteur de son texte', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis' });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('affiché sur Mac en 390 par 800 : une bande, pas tout l’écran', () => {
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-messages-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        // La taille du message une fois posé.
        const ecrit = nom.endsWith('Dessin.swift')
          ? contenu.replace('.identifiantHumalis("message")', '.identifiantHumalis("message").background(GeometryReader { g in Color.clear.onAppear { print("message", Int(g.size.height)) } })')
          : contenu;
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, ecrit);
        sources.push(chemin);
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    Messages.commun.afficher("Le champ « Adresse e-mail » est obligatoire.", .erreur, persistant: true)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 390, height: 800), styleMask: [.titled], backing: .buffered, defer: false)
    fenetre.contentView = NSHostingView(rootView: PileMessagesDessineeHumalis().frame(width: 390, height: 800))
    fenetre.orderFront(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(1.5))
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      const hauteur = Number(/^message (\d+)$/m.exec(sortie)?.[1]);
      // Sur le site, une ligne de message mesure 39 px (texte, marges, bouton « × »).
      expect(hauteur, sortie).toBeGreaterThan(20);
      expect(hauteur, sortie).toBeLessThan(80);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
