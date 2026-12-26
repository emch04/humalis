/** Les graphiques des pages dessinées : les mêmes données, et le dessin que le site en fait. Android et Windows s'y comparent. */
import { calculerGraphique } from '../src/cibles/commun/graphique/geometrie.js';

export const CAS = [
  { genre: 'courbe', etiquettes: ['a', 'b', 'c', 'd'], series: [[3, 5, null, 2]], douce: false, largeur: 640 },
  { genre: 'courbe', etiquettes: ['lun.', 'mar.', 'mer.', 'jeu.', 'ven.'], series: [[120.5, 80, 0, 42, 300]], douce: true, largeur: 640, proportions: [5, 2] },
  { genre: 'courbe', etiquettes: ['un', 'deux'], series: [[-4, 9], [2, 7]], douce: true, largeur: 400 },
  { genre: 'courbe', etiquettes: Array.from({ length: 24 }, (_, i) => `${i} h`), series: [Array.from({ length: 24 }, (_, i) => (i * 7) % 11)], douce: true, largeur: 390, proportions: [390, 160] },
  { genre: 'barres', etiquettes: ['Janvier 2026 long', 'b', 'c'], series: [[1, 2, 3], [4, null, 0.5], [2, 2, 2]], douce: false, largeur: 640 },
  { genre: 'camembert', etiquettes: ['Loyer', 'Transport', 'Reste'], series: [[50, 25, 25]], douce: false, largeur: 640 },
  { genre: 'camembert', etiquettes: ['Tout'], series: [[7]], douce: false, largeur: 400 },
  { genre: 'courbe', etiquettes: ['a'], series: [[0]], douce: false, largeur: 640 },
  // Des nombres entiers seulement : aucune graduation à virgule.
  { genre: 'courbe', etiquettes: ['1 h', '2 h', '3 h'], series: [[0, 1, 0]], douce: true, largeur: 640 },
  { genre: 'barres', etiquettes: ['a', 'b'], series: [[2, 0.5], [1, 1]], douce: false, largeur: 640 },
] as const;

export const nombre = (n: number) => String(Math.round(n * 100) / 100 + 0);
export const propre = (t: string) => t.replace(/[\u00a0\u202f]/g, ' ');

/** Le dessin du site, une ligne par forme. */
export function attendu(i: number): string[] {
  const c = CAS[i]!;
  const lignes = c.etiquettes.map((e, k) => Object.fromEntries([['e', e], ...c.series.map((s, j) => [`s${j}`, s[k]])]));
  const g = calculerGraphique({ genre: c.genre, etiquette: 'e', series: c.series.map((_, j) => ({ nom: `s${j}`, valeur: `s${j}` })), ...('proportions' in c ? { proportions: c.proportions } : {}), ...(c.douce ? { douce: true, remplie: true } : {}) }, lignes, nombre, c.largeur);
  return [
    [nombre(g.largeur), nombre(g.hauteur), g.vide, g.legende.map((l) => `${l.nom}/${l.couleur}/${l.repere}`).join(','), g.table.lignes.map((l) => l.join('/')).join(';')].join('|'),
    ...g.formes.map((f) => [f.type, f.role, 'couleur' in f ? f.couleur : '', (f.type === 'ligne' ? [f.x1, f.y1, f.x2, f.y2] : f.type === 'rect' ? [f.x, f.y, f.largeur, f.hauteur] : f.type === 'cercle' ? [f.x, f.y, f.r] : f.type === 'texte' ? [f.x, f.y] : []).map(nombre).join(' '), f.type === 'texte' ? f.texte : '', f.type === 'texte' ? f.ancre : '', f.type === 'chemin' ? f.d.split(' ').map((m) => (/^[A-Z]$/.test(m) ? m : nombre(Number(m)))).join(' ') : ''].join('|')),
  ].map(propre);
}
