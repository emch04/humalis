/**
 * Graphiques des pages dessinées : toucher, survoler ou parcourir au clavier un point, une barre ou une part montre une bulle avec sa
 * valeur, avec les mêmes mots que le site ; un graphique à nombreuses valeurs défile et s'ouvre sur les dernières.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { GEOMETRIE_JS } from '../src/cibles/commun/graphique/geometrie.js';
import { LECTURE_JS } from '../src/cibles/web/graphique.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable visites = [12, 30, 25, 40, 38, 52, 61]
    graphique en barres visites avec etiquettes ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"] et description "Les visites montent."
`;
const produire = (generer: unknown): Map<string, string> => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'body{margin:0}']]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const lire = (f: Map<string, string>, fin: RegExp) => [...f].find(([c]) => fin.test(c))?.[1] ?? '';

/** Ce que lit le site, pour ces données : la phrase de chaque point (texteDuPoint), et si le dessin défile. */
const DONNEES = {
  barres: { genre: 'barres', nom: 'Visites', etiquettes: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'], valeurs: [12, 30, 25, 40, 38, 52, 61] },
  long: { genre: 'courbe', nom: 'Ventes', etiquettes: Array.from({ length: 90 }, (_, i) => `J${i + 1}`), valeurs: Array.from({ length: 90 }, (_, i) => (i + 1) % 7) },
  parts: { genre: 'camembert', nom: 'Total', etiquettes: ['Loyer', 'Courses', 'Divers'], valeurs: [600, 300, 100] },
};
const duSite = (d: (typeof DONNEES)[keyof typeof DONNEES]) => runInNewContext(`${GEOMETRIE_JS}\n${LECTURE_JS}\nconst l = lireGraphique(config, 640, (r, n) => calculerGraphique(r, lignes, (v) => String(v), n)); ({ phrases: l.points.map(texteDuPoint), defilant: l.defilant, hauteur: l.graphe.hauteur });`, {
  config: { genre: d.genre, etiquette: 'e', series: [{ nom: d.nom, valeur: 's0' }] },
  lignes: d.etiquettes.map((e, i) => ({ e, s0: d.valeurs[i] })),
}) as { phrases: string[]; defilant: boolean; hauteur: number };

const swift = (nom: string, d: (typeof DONNEES)[keyof typeof DONNEES]) => `let ${nom} = GraphiqueDessineHumalis(genre: .${d.genre}, titre: "Essai", description: "", etiquettes: ${JSON.stringify(d.etiquettes)}, series: [SerieHumalis(nom: "${d.nom}", valeurs: ${JSON.stringify(d.valeurs)})], styles: [:])`;

describe('Apple', () => {
  it('la lecture du site tourne sur l’appareil, avec la géométrie', () => {
    const graphiques = lire(produire(genererProjetApple), /GraphiquesDessines\.swift$/);
    expect(graphiques).toContain('function lireGraphique(config, largeur, calculer)');
    expect(graphiques).toContain('lireGrapheHumalis');
    expect(graphiques).toContain('.onKeyPress(keys: [.leftArrow, .rightArrow, .home, .end, .escape])');
    expect(graphiques).toContain('.defaultScrollAnchor(.trailing)');
  });

  it.skipIf(!avecSwift)('Mac : les mêmes points et les mêmes mots que le site, une bulle qui reste dans le dessin, un long graphique qui défile', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-bulle-'));
    try {
      const f = produire(genererProjetApple);
      const sources = [...f].filter(([c]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(c)).map(([c, t]) => { const x = join(d, c); mkdirSync(dirname(x), { recursive: true }); writeFileSync(x, t); return x; });
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
@MainActor func taille<V: View>(_ v: V) -> CGSize {
    let h = NSHostingView(rootView: v.environment(\\.echelleHumalis, 1))
    h.layoutSubtreeIfNeeded()
    return h.fittingSize
}
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    ${swift('barres', DONNEES.barres)}
    ${swift('long', DONNEES.long)}
    ${swift('parts', DONNEES.parts)}
    for (nom, g) in [("barres", barres), ("long", long), ("parts", parts)] {
        let l = g.lecture(640)!
        print("§\\(nom)|\\(l.defilant)|" + l.points.map(\\.phrase).joined(separator: "¤"))
    }
    let l = barres.lecture(640)!
    print("sous", l.ligneSous(x: l.points[3].x + 1, y: 0, camembert: false)!)
    print("touches", l.suivante(apres: nil, .rightArrow)!, l.suivante(apres: 6, .rightArrow)!, l.suivante(apres: nil, .leftArrow)!, l.suivante(apres: 2, .home)!, l.suivante(apres: 2, .end)!, l.suivante(apres: 2, .space) == nil)
    let lp = parts.lecture(640)!, pt = lp.points[1]
    print("part", lp.ligneSous(x: pt.x, y: pt.y, camembert: true) ?? -1, lp.ligneSous(x: 1, y: 1, camembert: true) ?? -1)
    let b = CGSize(width: 120, height: 50)
    func place(_ x: CGFloat, _ y: CGFloat, _ bulle: CGSize, _ visible: ClosedRange<CGFloat>, _ camembert: Bool) -> String {
        let p = GraphiqueDessineHumalis.placeDeLaBulle(x: x, y: y, bulle: bulle, hauteur: 360, visible: visible, camembert: camembert, z: 1)
        return "\\(Int(p.x)),\\(Int(p.y))"
    }
    print("bulle", place(630, 0, b, 0...640, false), place(10, 0, b, 0...640, false), place(100, 0, CGSize(width: 600, height: 50), 0...640, false), place(1000, 350, b, 800...1200, true))
    print("hauteurs", Int(taille(barres.frame(width: 640)).height), Int(taille(long.frame(width: 640)).height))
    let mots = PointLuHumalis(index: 0, x: 0, y: 0, libelle: String(repeating: "mot ", count: 40), lignes: ["Ventes : 12"])
    print("bulleLarge", taille(BulleDuGraphiqueHumalis(point: mots, fond: .black, encre: .white, z: 1)).width)
}
`);
      const c = spawnSync('swiftc', ['-swift-version', '6', '-disable-sandbox', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      for (const [nom, donnees] of Object.entries(DONNEES)) {
        const site = duSite(donnees), ligne = new RegExp(`^§${nom}\\|(\\w+)\\|(.*)$`, 'm').exec(sortie);
        expect(ligne?.[1], sortie).toBe(String(site.defilant));
        // Les nombres s'écrivent comme dans l'application (ici, sans séparateur) : les mots sont ceux du site.
        expect(ligne?.[2].split('¤'), nom).toEqual(site.phrases);
      }
      expect(duSite(DONNEES.long).defilant).toBe(true);
      expect(sortie).toContain('sous 3');
      expect(sortie).toContain('touches 0 6 6 0 6 true');
      expect(sortie).toContain('part 1 -1');
      // À gauche du point près du bord droit, à droite près du bord gauche ; trop large, collée au bord ; un camembert, à la hauteur de la part.
      expect(sortie).toContain('bulle 498,4 22,4 40,4 868,281');
      // 16:9 sur 640 : 360 ; le long graphique ajoute ses boutons Début et Fin (4 + 44).
      expect(sortie).toContain('hauteurs 360 408');
      // « max-width: 14rem » et 0,6 rem de chaque côté ; macOS arrondit la vue au point.
      expect(Math.abs(Number(/^bulleLarge ([\d.]+)$/m.exec(sortie)?.[1]) - 243.2), sortie).toBeLessThanOrEqual(1);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});
