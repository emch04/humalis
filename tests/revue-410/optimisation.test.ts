import { beforeAll, describe, expect, it } from 'vitest';
import { trouverLibHighsNative } from '../../src/cibles/commun/optim-natif.js';
import { preparerEnveloppeOrTools } from '../../src/cibles/commun/optim-ortools-natif.js';
import { executer } from './programmes.js';

/** HiGHS et OR-Tools viennent du cache : sans eux, rien à comparer. */
function moteursPresents() {
  try {
    preparerEnveloppeOrTools({ horsLigne: true });
    return trouverLibHighsNative() !== undefined;
  } catch {
    return false;
  }
}
const PRESENTS = moteursPresents();

describe.skipIf(!PRESENTS)(`optimisation, comparée à une énumération${PRESENTS ? '' : ' (HiGHS ou OR-Tools absents du cache)'}`, () => {

let plans: string[][], horaires: string[][];
beforeAll(() => {
  plans = executer('optimisation');
  horaires = executer('planning');
}, 120000);

it('atteint le maximum entier et le minimum continu avec leurs constantes', () => {
  const possibles = [];
  for (let x = 0; x <= 6; x++) for (let y = 0; y <= 8; y++) {
    if (3 * x + 2 * y <= 13 && x + 3 * y <= 12) possibles.push([7 * x + 5 * y + 3, x, y]);
  }
  const meilleur = possibles.sort((a, b) => b[0] - a[0])[0];
  for (const l of plans) {
    expect(l[0]).toBe('optimal ' + meilleur.join(' '));
    // Intersection de 2x + y = 9 et x + 3y = 10.
    expect(l[1]).toBe('optimal 17 3,4 2,2');
  }
});
it('distingue absence de borne et impossibilité entière', () => {
  for (const l of plans) expect(l.slice(2, 4).map(s => s.trim())).toEqual(['non borne', 'impossible']);
});
it('accepte chaque optimum du segment réalisable', () => {
  for (const l of plans) {
    const [statut, gain, a, b] = l[4].replaceAll(',', '.').split(' ');
    expect([statut, gain]).toEqual(['optimal', '7']);
    expect(Math.min(+a, +b)).toBeGreaterThanOrEqual(0);
    expect(+a + +b).toBe(7);
  }
});
it('vérifie la capacité, les visites, les fenêtres, les services et le retour', () => {
  for (const l of horaires) {
    expect(l[0]).toBe('trouve 13');
    const trajets = JSON.parse(l[1]);
    expect(trajets).toHaveLength(1);
    const t = trajets[0];
    expect(t.indices).toEqual([1, 2, 3, 4, 1]);
    expect(t.etapes).toEqual(['Dépôt', 'A', 'B', 'C', 'Dépôt']);
    expect(t.charge).toBe(2 + 3 + 1);
    expect(t.distance).toBe(4 + 3 + 4 + 2);
    expect(t.horaires).toHaveLength(5);
    expect(t.horaires[0]).toBe(0);
    for (const [i, [min, max, trajet]] of [[4, 5, 4], [11, 12, 3], [19, 22, 4], [0, Infinity, 2]].entries()) {
      expect(t.horaires[i + 1]).toBeGreaterThanOrEqual(Math.max(min, t.horaires[i] + trajet + (i ? 3 : 0)));
      expect(t.horaires[i + 1]).toBeLessThanOrEqual(max);
    }
    expect(l[2]).toBe('impossible');
  }
});
it('respecte ressources, durées, indisponibilité, précédence et horizon', () => {
  for (const l of horaires) {
    expect(l[3]).toBe('optimal 12');
    const ops = JSON.parse(l[4]);
    expect(ops).toHaveLength(3);
    const [a, b, c] = ops.sort((x: { nom: string }, y: { nom: string }) => x.nom.localeCompare(y.nom));
    expect([a.nom, b.nom, c.nom]).toEqual(['A', 'B', 'C']);
    expect([a.ressource, b.ressource, c.ressource]).toEqual(['X', 'X', 'Y']);
    expect([a.debut, a.fin, b.debut, b.fin]).toEqual([0, 4, 7, 12]);
    expect(c.debut).toBeGreaterThanOrEqual(a.fin);
    expect(c.fin - c.debut).toBe(3);
    expect(c.fin).toBeLessThanOrEqual(12);
  }
});
});
