/** Le graphique d'une page dessinée sur Android : les mêmes formes que sur le site, pour les mêmes données. */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GEOMETRIE_GRAPHIQUE_KT } from '../src/cibles/android/graphique-dessine.js';
import { calculerGraphique } from '../src/cibles/commun/graphique/geometrie.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

const CAS = [
  { genre: 'courbe', etiquettes: ['a', 'b', 'c', 'd'], series: [[3, 5, null, 2]], douce: false, largeur: 640 },
  { genre: 'courbe', etiquettes: ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.'], series: [[120.5, 80, 0, 42, 300]], douce: true, largeur: 640, proportions: [5, 2] },
  { genre: 'courbe', etiquettes: ['un', 'deux'], series: [[-4, 9], [2, 7]], douce: true, largeur: 400 },
  { genre: 'courbe', etiquettes: Array.from({ length: 24 }, (_, i) => `${i} h`), series: [Array.from({ length: 24 }, (_, i) => (i * 7) % 11)], douce: true, largeur: 390, proportions: [390, 160] },
  { genre: 'barres', etiquettes: ['Janvier 2026 long', 'b', 'c'], series: [[1, 2, 3], [4, null, 0.5], [2, 2, 2]], douce: false, largeur: 640 },
  { genre: 'camembert', etiquettes: ['Loyer', 'Transport', 'Reste'], series: [[50, 25, 25]], douce: false, largeur: 640 },
  { genre: 'camembert', etiquettes: ['Tout'], series: [[7]], douce: false, largeur: 400 },
  { genre: 'courbe', etiquettes: ['a'], series: [[0]], douce: false, largeur: 640 },
] as const;

const nombre = (n: number) => String(Math.round(n * 100) / 100 + 0);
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
    const c = CAS[i]!;
    const lignes = c.etiquettes.map((e, k) => Object.fromEntries([['e', e], ...c.series.map((s, j) => [`s${j}`, s[k]])]));
    const g = calculerGraphique({ genre: c.genre, etiquette: 'e', series: c.series.map((_, j) => ({ nom: `s${j}`, valeur: `s${j}` })), ...('proportions' in c ? { proportions: c.proportions } : {}), ...(c.douce ? { douce: true, remplie: true } : {}) }, lignes, nombre, c.largeur);
    const propre = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ');
    const attendu = [
      [nombre(g.largeur), nombre(g.hauteur), g.vide, g.legende.map((l) => `${l.nom}/${l.couleur}/${l.repere}`).join(','), g.table.lignes.map((l) => l.join('/')).join(';')].join('|'),
      ...g.formes.map((f) => [f.type, f.role, 'couleur' in f ? f.couleur : '', (f.type === 'ligne' ? [f.x1, f.y1, f.x2, f.y2] : f.type === 'rect' ? [f.x, f.y, f.largeur, f.hauteur] : f.type === 'cercle' ? [f.x, f.y, f.r] : f.type === 'texte' ? [f.x, f.y] : []).map(nombre).join(' '), f.type === 'texte' ? f.texte : '', f.type === 'texte' ? f.ancre : '', f.type === 'chemin' ? f.d.split(' ').map((m) => (/^[A-Z]$/.test(m) ? m : nombre(Number(m)))).join(' ') : ''].join('|')),
    ];
    expect(sorties[i]!.map(propre)).toEqual(attendu.map(propre));
  });
});
