import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Une icône plate (« moins » : un trait) garde ses proportions dans sa case carrée. Le navigateur la centre ; le dessin Apple la
 * posait contre le haut, et le « − » d'un compteur montait dans son rond. L'icône est dessinée pour de vrai, puis on mesure son encre.
 */
const SOURCE = programme('page "accueil" dessinee pour 390 par 800 :', '>bouton icone "moins" avec nom "Un de moins"', '>bouton icone "plus" avec nom "Un de plus"', '>icone "moins"');

describe('une icône plate d’une page dessinée', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis' });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('est au milieu de sa case', () => {
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-icone-plate-'));
    try {
      const sources: string[] = [], vus = new Set<string>();
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        for (const ligne of contenu.split('\n')) {
          const image = /Image\(systemName: "(?:minus|plus)"\)\.resizable\(\).*?(?=\.itemHumalis\(StyleHumalis\.plein\))/.exec(ligne);
          if (image) vus.add(image[0].replace(/\.foregroundStyle\(couleurHumalis\(.*?\)\)(?=[.\n]|$)/, ''));
        }
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, contenu);
        sources.push(chemin);
      }
      const dessins = [...vus];
      // Les trois icônes de la page : deux boutons et une icône seule.
      expect(dessins, dessins.join('\n')).toHaveLength(3);
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let dessins: [AnyView] = [${dessins.map((v) => `AnyView(${v})`).join(', ')}]
    for v in dessins {
        // Une case carrée de 40 points, comme la boîte de l'icône : elle propose sa place et pose son contenu en haut à gauche.
        let rendu = ImageRenderer(content: ZStack(alignment: .topLeading) { Color.white; v.foregroundStyle(.black) }.frame(width: 40, height: 40, alignment: .topLeading))
        let image = NSBitmapImageRep(cgImage: rendu.cgImage!)
        var lignes: [Int] = []
        for y in 0..<image.pixelsHigh { for x in 0..<image.pixelsWide where (image.colorAt(x: x, y: y)?.usingColorSpace(.deviceRGB)?.redComponent ?? 1) < 0.5 { lignes.append(y); break } }
        print("milieu", Double(lignes.first! + lignes.last! + 1) / 2 / Double(image.pixelsHigh))
    }
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      const milieux = [...sortie.matchAll(/^milieu ([\d.]+)$/gm)].map((m) => Number(m[1]));
      expect(milieux, sortie).toHaveLength(3);
      for (const m of milieux) expect(Math.abs(m - 0.5), sortie).toBeLessThan(0.05);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
