/**
 * Graphiques des pages dessinées sur Apple et Android : la légende reprend la forme du repère de chaque série
 * (rond, carré, triangle, losange) comme sur le site et Windows, et les textes autour du dessin suivent la langue choisie.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift } from './aide-serveur-natif.js';

const CSS = '.humalis-graphique{margin:0}';

const SOURCE_DEUX_LANGUES = `utiliser style "./e.css"

langues : francais, anglais

page "accueil" dessinee pour 1280 par 800 :
    selecteur de langue
    titre "Tableau de bord" en anglais "Dashboard"
    variable ventes = [12, 28, 19, 34]
    variable parts = [60, 40]
    variable jours = [fiche avec jour "Lun" et visites 12 et objectif 15 et seuil 10 et plafond 40, fiche avec jour "Mar" et visites 28 et objectif 20 et seuil 12 et plafond 38]
    graphique en courbe ventes avec description "Quatre points" en anglais "Four points"
    graphique en camembert parts avec etiquettes ["A" en anglais "A", "B" en anglais "B"] et description "Répartition" en anglais "Split"
    graphique en courbe jours avec etiquette jour et description "Suivi" en anglais "Tracking" :
        serie "Visites" en anglais "Visits" valeur visites avec couleur bleu
        serie "Objectif" en anglais "Target" valeur objectif avec couleur orange
        serie "Seuil" en anglais "Floor" valeur seuil avec couleur vert
        serie "Plafond" en anglais "Cap" valeur plafond avec couleur violet
`;

const SOURCE_SANS_LANGUES = `utiliser style "./e.css"

page "accueil" dessinee pour 1280 par 800 :
    titre "Ventes"
    variable ventes = [10, 25]
    graphique en camembert ventes avec etiquettes ["En ligne", "Boutique"] et description "Répartition"
`;

function compilerSource(source: string) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return application!;
}

const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) };
const lire = (fichiers: ReadonlyMap<string, unknown>, fin: RegExp): string =>
  String([...fichiers].find(([c]) => fin.test(c))?.[1] ?? '');

describe('Apple : repères de la légende et langues des graphiques dessinés', () => {
  it('trace la forme du repère de chaque série dans la légende et traduit les textes en deux langues comme en anglais seul', () => {
    const deux = genererProjetApple(compilerSource(SOURCE_DEUX_LANGUES), options).fichiers;
    const swiftGraphe = lire(deux, /GraphiquesDessines\.swift$/);
    expect(swiftGraphe).toContain('cheminRepereLegendeHumalis(l.repere');
    expect(swiftGraphe).not.toContain('Circle().fill((styles["l:repere:');
    expect(swiftGraphe).toContain('"View the data"');
    expect(swiftGraphe).toContain('"No data to display."');
    expect(swiftGraphe).toContain('"Label"');
    expect(swiftGraphe).toContain('"Share"');
    expect(lire(deux, /PageAccueil\.swift$/)).toContain('nomEtiquettes: "Jour"');

    const sans = genererProjetApple(compilerSource(SOURCE_SANS_LANGUES), options).fichiers;
    const swiftSans = lire(sans, /GraphiquesDessines\.swift$/);
    expect(swiftSans).not.toContain('messageHumalis');
    expect(swiftSans).toContain('"Voir les données"');
    expect(swiftSans).toContain('"Aucune donnée à afficher."');
  });

  it.skipIf(!avecSwift)('exécuté (swiftc) : les quatre repères sont géométriquement distincts et les en-têtes suivent le passage en anglais', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-graphe-leg-'));
    try {
      const fichiers = genererProjetApple(compilerSource(SOURCE_DEUX_LANGUES), options).fichiers;
      const sources = [...fichiers]
        .filter(([c]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(c))
        .map(([c, t]) => {
          const x = join(d, c);
          mkdirSync(dirname(x), { recursive: true });
          writeFileSync(x, String(t));
          return x;
        });
      writeFileSync(
        join(d, 'main.swift'),
        `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let formes = ["rond", "carre", "triangle", "losange"].map { ($0, cheminRepereLegendeHumalis($0, 12)) }
    // Quatre points témoins dans le carré 12×12 : chacun distingue une forme des autres.
    let temoins = [CGPoint(x: 6, y: 6), CGPoint(x: 2.2, y: 2.2), CGPoint(x: 2, y: 10), CGPoint(x: 11, y: 6)]
    for (nom, chemin) in formes {
        print("forme:\\(nom):" + temoins.map { chemin.contains($0) ? "1" : "0" }.joined())
    }
    Langues.commun.changer("fr")
    let courbe = GraphiqueDessineHumalis(genre: .courbe, titre: t(["fr": "Courbe", "en": "Line"]), description: "", etiquettes: ["1", "2"], series: [SerieHumalis(nom: "S", valeurs: [3, 5])], styles: [:])
    let camembert = GraphiqueDessineHumalis(genre: .camembert, titre: t(["fr": "Parts", "en": "Pie"]), description: "", etiquettes: ["A", "B"], series: [SerieHumalis(nom: "Total", valeurs: [60, 40])], styles: [:])
    let nomme = GraphiqueDessineHumalis(genre: .courbe, titre: "Suivi", description: "", etiquettes: ["Lun", "Mar"], series: [SerieHumalis(nom: "V", valeurs: [1, 2]), SerieHumalis(nom: "O", valeurs: [2, 3]), SerieHumalis(nom: "S", valeurs: [3, 4]), SerieHumalis(nom: "P", valeurs: [4, 5])], styles: [:], nomEtiquettes: "Jour")
    print("reperes:" + nomme.lecture(640)!.graphe.legende.map(\\.repere).joined(separator: ","))
    print("fr:" + courbe.lecture(640)!.graphe.table.entetes.joined(separator: "|") + "/" + camembert.lecture(640)!.graphe.table.entetes.joined(separator: "|") + "/" + nomme.lecture(640)!.graphe.table.entetes[0])
    Langues.commun.changer("en")
    print("en:" + courbe.lecture(640)!.graphe.table.entetes.joined(separator: "|") + "/" + camembert.lecture(640)!.graphe.table.entetes.joined(separator: "|") + "/" + nomme.lecture(640)!.graphe.table.entetes[0])
}
`,
      );
      const c = spawnSync('swiftc', ['-swift-version', '6', '-disable-sandbox', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 10).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      expect(sortie).toContain('forme:rond:1000');
      expect(sortie).toContain('forme:carre:1100');
      expect(sortie).toContain('forme:triangle:1010');
      expect(sortie).toContain('forme:losange:1001');
      expect(sortie).toContain('reperes:rond,carre,triangle,losange');
      expect(sortie).toContain('fr:Libellé|S/Libellé|Total|Part/Jour');
      expect(sortie).toContain('en:Label|S/Label|Total|Share/Jour');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);
});

describe('Android : repères de la légende et langues des graphiques dessinés', () => {
  it('trace la forme du repère dans la légende et traduit Libellé, Part, Voir les données et Aucune donnée à afficher', () => {
    const deux = genererProjetAndroid(compilerSource(SOURCE_DEUX_LANGUES), options as never).fichiers;
    const grapheKt = lire(deux, /GraphiqueDessine\.kt$/);
    const geomKt = lire(deux, /GeometrieGraphique\.kt$/);
    expect(grapheKt).toContain('repereLegende(l.repere, teinte)');
    expect(grapheKt).not.toContain('Modifier.drawBehind { drawCircle(teinte) }');
    expect(grapheKt).toContain('"View the data"');
    expect(grapheKt).toContain('"No data to display."');
    expect(grapheKt).toContain('"Label"');
    expect(grapheKt).toContain('"Share"');
    expect(geomKt).toContain('nomEtiquettes: String');
    expect(geomKt).toContain('nomPart: String');
    expect(lire(deux, /PageAccueil\.kt$/)).toContain('nomEtiquettes = "Jour"');

    const sans = genererProjetAndroid(compilerSource(SOURCE_SANS_LANGUES), options as never).fichiers;
    const grapheSans = lire(sans, /GraphiqueDessine\.kt$/);
    expect(grapheSans).not.toContain('t(mapOf(');
    expect(grapheSans).toContain('"Voir les données"');
    expect(grapheSans).toContain('"Aucune donnée à afficher."');
  });

  it.skipIf(manqueCompose() !== null)('le Kotlin produit avec et sans langues se compile contre Compose', () => {
    expect(compilerCompose(genererProjetAndroid(compilerSource(SOURCE_DEUX_LANGUES), options as never).fichiers)).toEqual([]);
    expect(compilerCompose(genererProjetAndroid(compilerSource(SOURCE_SANS_LANGUES), options as never).fichiers)).toEqual([]);
  }, 240_000);
});
