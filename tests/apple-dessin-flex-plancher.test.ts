import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 76 (suite) : dans une ligne flexible trop étroite, le bouton « Afficher » rétrécissait jusqu'à couper son mot
 * (« Affic / her »). Le navigateur ne descend pas un élément flexible sous son contenu minimal (« min-width: auto ») :
 * c'est le texte de la date qui passe à la ligne. La page est construite et affichée pour de vrai (Swift, Mac, 390 points).
 */
const SOURCE = programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 390 par 800 :', '>titre "Coffre"',
  '>bloc avec style "lieu" :', '>>texte "Version 12"', '>>texte "13 novembre 2025, gardée jusqu’au 13 décembre 2025"', '>>bouton "Afficher" avec style "bouton"');
const CSS = '.lieu { display:flex; justify-content:space-between; gap:12px; }\n.lieu > p:first-child { flex:none; }\n.lieu p { overflow-wrap:anywhere; margin:0; }\n.bouton { display:inline-flex; padding:4px 12px; }';

describe('une ligne flexible trop étroite : le bouton garde son mot entier', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });

  it('le bouton est marqué insécable', () => {
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(String(fichiers.get('Essai/Humalis/Dessin.swift'))).toMatch(/"ins":true/);
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('affichée sur Mac en 390 points : le bouton entier, la date sur plusieurs lignes', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-flex-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        // Une mesure en arrière-plan de chaque élément : sa taille une fois posé.
        const ecrit = nom.endsWith('PageAccueil.swift')
          ? contenu.replace(/(\.accessibilityIdentifier\("(texte_version_12|texte_13_novembre[^"]*|bouton_afficher)"\))/g, '$1.background(GeometryReader { g in Color.clear.onAppear { print("$2", Int(g.size.width)) } })')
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
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 390, height: 800), styleMask: [.titled], backing: .buffered, defer: false)
    fenetre.contentView = NSHostingView(rootView: PageAccueil())
    fenetre.orderFront(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(1.5))
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      const largeur = (id: string) => Number(new RegExp(`^${id}\\S* (\\d+)$`, 'm').exec(sortie)?.[1]);
      // Le bouton seul, sans manque de place, mesure 83 points : il les garde ; la date prend le reste et passe à la ligne.
      expect(largeur('bouton_afficher')).toBeGreaterThanOrEqual(80);
      expect(largeur('texte_13_novembre')).toBeLessThan(200);
      expect(largeur('texte_version_12')).toBeGreaterThanOrEqual(70);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
