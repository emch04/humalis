/** Le graphique d'une page dessinée sur Android : les mêmes formes que sur le site, pour les mêmes données. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GEOMETRIE_GRAPHIQUE_KT } from '../src/cibles/android/graphique-dessine.js';
import { attendu, CAS, propre } from './aide-graphiques-dessines.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

const PROGRAMME = `
fun n(v: Double) = java.math.BigDecimal(Math.round(v * 100) / 100.0 + 0.0).setScale(2, java.math.RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
fun montrer(g: Graphe) {
    println("§" + listOf(n(g.largeur), n(g.hauteur), g.vide, g.legende.joinToString(",") { it.nom + "/" + it.couleur + "/" + it.repere }, g.lignes.joinToString(";") { it.joinToString("/") }).joinToString("|"))
    for (f in g.formes) println("§" + listOf(f.type, f.role, f.couleur, when (f.type) { "ligne", "rect" -> listOf(f.x, f.y, f.x2, f.y2); "cercle" -> listOf(f.x, f.y, f.x2); "texte" -> listOf(f.x, f.y); else -> emptyList() }.joinToString(" ") { n(it) }, f.texte, if (f.type == "texte") f.ancre else "", f.d.joinToString(" ") { if (it is Double) n(it) else it.toString() }).joinToString("|"))
    println("§fin")
}
fun main() {
${CAS.map((c) => `    montrer(GeometrieGraphique.calculer("${c.genre}", listOf(${c.etiquettes.map((e) => JSON.stringify(e)).join(', ')}), listOf(${c.series.map((s, i) => `SerieGraphe("s${i}", listOf(${s.map((v) => (v === null ? 'null' : Number.isInteger(v) ? `${v}.0` : v)).join(', ')}))`).join(', ')}), ${'proportions' in c ? `Pair(${c.proportions[0]}.0, ${c.proportions[1]}.0)` : 'null'}, ${c.douce}, { v -> n(v) }, ${c.largeur}.0))`).join('\n')}
}
`;

const jvm = outilsJvm();
describe.skipIf('raison' in jvm)('Android : la géométrie d’un graphique est celle du site', () => {
  let sorties: string[][] = [];
  if (!('raison' in jvm)) {
    const d = mkdtempSync(join(tmpdir(), 'humalis-graphe-kt-'));
    try {
      writeFileSync(join(d, 'Graphe.kt'), GEOMETRIE_GRAPHIQUE_KT.replace(/^package .+$/m, '').replaceAll('#{', '${'));
      writeFileSync(join(d, 'Programme.kt'), PROGRAMME);
      sorties = executerKotlinJvm(jvm, d, ['Graphe.kt', 'Programme.kt'], 'ProgrammeKt').split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1)).join('\n').split('fin').map((x) => x.trim().split('\n'));
    } finally { rmSync(d, { recursive: true, force: true }); }
  }
  it.each(CAS.map((c, i) => [i, c.genre] as const))('cas %i : %s', (i) => {
    expect(sorties[i]!.map(propre)).toEqual(attendu(i));
  });
});
