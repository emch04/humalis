import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 80 : sur un vrai iPhone, en Debug, la Centrale plantait à l'ouverture (« Thread stack size exceeded ») : chaque
 * niveau de mise en page (flex, grille) copiait des styles de 2 Ko sur la pile, environ 400 Ko par niveau, et le fil
 * principal d'un iPhone n'a qu'un mégaoctet. Le style vit maintenant sur le tas (une référence par copie).
 * L'essai construit une page à huit niveaux de lignes flexibles, sans optimisation, avec une pile de 512 Ko.
 */
const NIVEAUX = 8;
const IMBRIQUES = Array.from({ length: NIVEAUX }, (_, i) => `${'>'.repeat(i + 1)}bloc avec style "ligne" :`).concat([`${'>'.repeat(NIVEAUX + 1)}texte "Au fond"`, `${'>'.repeat(NIVEAUX + 1)}bouton "Ouvrir"`]);
const SOURCE = programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 402 par 900 :', '>titre "Pile"', ...IMBRIQUES);
const CSS = '.ligne { display:flex; justify-content:space-between; gap:8px; padding:2px; }';

describe('la mise en page dessinée tient dans une petite pile', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });

  it('le style est une référence vers un stockage partagé', () => {
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dessin = String(fichiers.get('Essai/Humalis/Dessin.swift'));
    expect(dessin).toContain('struct DonneesStyleHumalis: Codable, Hashable {');
    expect(dessin).toContain('private var stockage: Stockage');
  });

  for (const [mode, drapeau] of [['Debug', '-Onone'], ['Release', '-O']] as const) it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)(`construite en ${mode} avec une pile de 512 Ko : la page s’affiche sans déborder`, () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-pile-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        const ecrit = contenu.replace(/(\.accessibilityIdentifier\("bouton_ouvrir"\))/, '$1.background(GeometryReader { g in Color.clear.onAppear { print("pose", Int(g.size.width)) } })');
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, ecrit);
        sources.push(chemin);
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI\nimport AppKit\nMainActor.assumeIsolated {\n    NSApplication.shared.setActivationPolicy(.prohibited)\n    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 402, height: 900), styleMask: [.titled], backing: .buffered, defer: false)\n    fenetre.contentView = NSHostingView(rootView: PageAccueil())\n    fenetre.orderFront(nil)\n    RunLoop.main.run(until: Date().addingTimeInterval(1.5))\n    print("fini")\n}\n`);
      // -Onone ou -O : comme une construction Debug ou Release ; la pile du fil principal limitée à 512 Ko (la moitié de celle d'un iPhone).
      const r = spawnSync('swiftc', [drapeau, '-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-Xlinker', '-stack_size', '-Xlinker', '0x80000', '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 5).join('\n')).toBe(0);
      const lance = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 });
      expect(lance.signal).toBeNull();
      expect(lance.stdout).toMatch(/^pose \d+$/m);
      expect(lance.stdout).toContain('fini');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 900_000);
});
