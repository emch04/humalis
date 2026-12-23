import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

// Sur Mac, la même page avec un autre filtre (un onglet, un tri) remplace la précédente : avant, chaque clic en ajoutait une
// par-dessus, toutes vivantes, et l'application ralentissait à chaque onglet. « revenir » retrouve le filtre d'avant.

const SOURCE = [
  'variable charges = 0 avec partagee', 'variable montree = "" avec partagee', '',
  'page "accueil" :', '    titre "Accueil"', '    lien "Réglages" vers "reglages"', '',
  'page "reglages" avec filtre vue :', '    titre "Réglages"',
  '    quand la page se charge :', '        changer charges par charges + 1', '        changer montree par "aucune"', '        si vue n\'est pas rien :', '            changer montree par vue',
  '    lien "Sécurité" vers "reglages" avec vue "securite"', '    lien "Produit" vers "produit" avec id "1"', '',
  'page "produit" avec parametre id :', '    titre "Produit"', '    quand la page se charge :', '        changer montree par "produit {id}"', '    lien "Un autre" vers "produit" avec id "2"', '',
].join('\n');

const produire = () => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const r = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' } as never);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.fichiers as Map<string, unknown>;
};

const PROGRAMME = `import SwiftUI
import AppKit

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let fenetre = NSWindow(contentRect: .init(x: -4000, y: 0, width: 800, height: 600), styleMask: [.titled], backing: .buffered, defer: false)
fenetre.contentView = NSHostingView(rootView: RacineHumalis())
fenetre.orderFrontRegardless()
Task { @MainActor in
    let p = Partage.commun, r = Routeur.commun
    /// Laisse la page se charger, puis dit ce qui est montré et combien de pages vivent dans la pile.
    @MainActor func dire(_ quand: String, _ attendue: String) async {
        for _ in 0..<200 where p.montree != attendue { try? await Task.sleep(for: .seconds(0.05)) }
        try? await Task.sleep(for: .seconds(0.3))
        print("§" + quand + " : " + p.montree + ", pile " + String(r.chemin.count))
    }
    try? await Task.sleep(for: .seconds(1))
    r.allerAuMenu(.reglages()); await dire("menu", "aucune")
    for vue in ["a", "b", "c"] { r.aller(.reglages(vue: vue)); await dire("onglet " + vue, vue) }
    r.revenir(); await dire("revenir", "b")
    r.aller(.produit(id: "1")); await dire("produit 1", "produit 1")
    r.aller(.produit(id: "2")); await dire("produit 2", "produit 2")
    r.aller(.reglages(vue: "x")); await dire("onglet x", "x")
    r.aller(.reglages(vue: "y")); await dire("onglet y", "y")
    // Le bouton de retour du système retire la page entière, avec ses filtres d'avant.
    r.chemin.removeLast(); p.montree = "-"; r.aller(.reglages(vue: "z")); await dire("retour du système, puis z", "z")
    r.revenir(); try? await Task.sleep(for: .seconds(0.5)); print("§revenir de z : pile \\(r.chemin.count)")
    r.allerAuMenu(.reglages(vue: "m")); await dire("menu vers un filtre", "m")
    r.allerAuMenu(.reglages(vue: "n")); await dire("menu vers un autre filtre", "n")
    r.revenir(); try? await Task.sleep(for: .seconds(0.5)); print("§revenir du menu : pile \\(r.chemin.count)")
    exit(0)
}
app.run()
`;

describe('la même page avec un autre filtre, sur Mac', () => {
  it('l’iPhone et l’iPad gardent la pile du système ; seul le Mac remplace', () => {
    const routes = [...produire()].find(([n]) => n.endsWith('Routes.swift'))![1] as string;
    expect(routes).toMatch(/#if os\(macOS\)[\s\S]*?ici\.memePage\(que: route\)[\s\S]*?#endif/);
    expect(routes).toContain('case .produit(let id): return ["produit", id]');
    expect(routes).toContain('case .reglages: return ["reglages"]');
  });

  it.skipIf(!avecSwift)('les onglets ne s’empilent pas, chacun montre sa page, « revenir » retrouve le précédent (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-meme-page-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of produire()) {
        if (!nom.endsWith('.swift') || typeof texte !== 'string') continue;
        const f = join(d, `${sources.length}-${basename(nom)}`);
        writeFileSync(f, texte.replace(/^@main\n/m, ''));
        sources.push(f);
      }
      writeFileSync(join(d, 'main.swift'), PROGRAMME);
      mkdirSync(join(d, 'cache'));
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), ...sources, join(d, 'main.swift')], { encoding: 'utf8', timeout: 400_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const r = spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 90_000 });
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))).toEqual([
        'menu : aucune, pile 1',
        'onglet a : a, pile 1', 'onglet b : b, pile 1', 'onglet c : c, pile 1',
        'revenir : b, pile 1',
        'produit 1 : produit 1, pile 2', 'produit 2 : produit 2, pile 3',
        'onglet x : x, pile 4', 'onglet y : y, pile 4',
        'retour du système, puis z : z, pile 4',
        'revenir de z : pile 3',
        'menu vers un filtre : m, pile 1', 'menu vers un autre filtre : n, pile 1',
        'revenir du menu : pile 0',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 520_000);
});
