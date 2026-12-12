import { beforeAll, expect, it } from 'vitest';
import { executer } from './programmes.js';

let sciences: string[][], echelles: string[][];
beforeAll(() => {
  sciences = executer('sciences');
  echelles = executer('echelles');
}, 60000);

it('résout le système presque singulier', () => {
  for (const sortie of sciences) expect(JSON.parse(sortie[0])).toEqual([2, -2]);
});
it('inverse la matrice de déterminant moins un', () => {
  for (const sortie of sciences) expect(JSON.parse(sortie[1])).toEqual([[-9999, 10000], [10000, -10001]]);
});
it('conserve la petite composante du vecteur', () => {
  for (const sortie of echelles) expect(JSON.parse(sortie[0])).toEqual([1, 1e-14]);
});
it('conserve les petits coefficients de plusieurs seconds membres', () => {
  for (const sortie of echelles) expect(JSON.parse(sortie[1])).toEqual([[1, 1e-14], [1e-14, 1]]);
});
// Une valeur propre ou singulière 10¹⁶ fois plus petite que la plus grande est sous la précision des nombres : elle vaut 0.
it('met à 0 les valeurs propres et singulières perdues dans la précision', () => {
  for (const sortie of echelles) {
    expect(JSON.parse(sortie[2]).map((v: { reelle: number }) => v.reelle)).toEqual([1e8, 0]);
    expect(JSON.parse(sortie[3])).toEqual([1e8, 0]);
  }
});
it('n’affiche jamais le bruit du calcul, même quand un coefficient est lui-même du bruit', () => {
  for (const sortie of echelles) {
    expect(JSON.parse(sortie[8])).toEqual([0, 1, 0]);
    expect(JSON.parse(sortie[9]).map((v: { reelle: number }) => v.reelle)).toEqual([5, 0, 0]);
    expect(JSON.parse(sortie[10]).slice(1)).toEqual([0, 0]);
    expect(JSON.parse(sortie[11]).slice(1)).toEqual([0, 0]);
  }
});
it('accepte les pivots positifs de tailles différentes', () => {
  for (const sortie of echelles) expect(sortie[4]).toBe('[[0.0001,0],[0,10000]]');
});
it('soustrait les produits entiers sans perdre leur différence', () => {
  for (const sortie of echelles) expect(sortie[5]).toBe('-1');
});
it('refuse la matrice de rang un', () => {
  for (const sortie of echelles) {
    expect(sortie[6]).toContain('symétrique définie positive');
    expect(sortie[7]).toContain('pas de solution unique');
  }
});
it('applique le test de Welch : chaque liste garde sa variance', () => {
  for (const sortie of sciences) {
    expect(JSON.parse(sortie[24]!).p).toBeCloseTo(0.328852689791, 11);
    const { p, t } = JSON.parse(sortie[25]!);
    expect(t).toBeCloseTo(-2 / Math.sqrt(3), 10);
    expect(p).toBeCloseTo(1 - 2 / Math.sqrt(10), 11);
  }
});
it('refuse deux listes constantes, même quand leur moyenne s’arrondit', () => {
  for (const sortie of echelles) expect(sortie[12]).toContain('les deux listes sont constantes');
});
it('résout la diagonale à échelles mêlées et garde les multiplicités', () => {
  for (const l of sciences) {
    expect(l.slice(2, 6)).toEqual(['-1', '[3,-4]', '[[1000000000,0],[0,1e-9]]', '1']);
    expect(JSON.parse(l[6])).toEqual([6, 6, -3].map(reelle => ({ reelle, imaginaire: 0 })));
    expect(JSON.parse(l[7])).toEqual([7, -7].map(imaginaire => ({ reelle: -2, imaginaire })));
  }
});

it('reconstruit la matrice rectangulaire par QR et par valeurs singulières', () => {
  for (const l of sciences) {
    const [q, r, chol, u, s, vt] = l.slice(8, 14).map(v => JSON.parse(v));
    expect(chol).toEqual([[3, 0], [-2, 4]]);
    const m = [[4, 1], [-3, 5], [2, 9]];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      expect(q[i][0] * r[0][j] + q[i][1] * r[1][j]).toBeCloseTo(m[i][j], 9);
      expect(u[i][0] * s[0] * vt[0][j] + u[i][1] * s[1] * vt[1][j]).toBeCloseTo(m[i][j], 9);
    }
    for (const a of [q, u, vt]) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      expect(a.reduce((somme: number, ligne: number[]) => somme + ligne[i] * ligne[j], 0)).toBeCloseTo(Number(i === j), 10);
    }
  }
});

it('retrouve les spectres premiers par sommation directe et le signal par inversion', () => {
  for (const l of sciences) {
    const [tf, retour, amplitudes] = l.slice(14, 17).map(v => JSON.parse(v));
    const signal = [3, -1, 0, 5, 6, -2, 4];
    for (const valeurs of [signal, [4, 2, -1, 0, 1, 7, 9, 3, 2, -2, 1]]) {
      const n = valeurs.length;
      for (let k = 0; k < n; k++) {
        const angle = -2 * Math.PI * k / n;
        const re = valeurs.reduce((s, v, j) => s + v * Math.cos(angle * j), 0);
        const im = valeurs.reduce((s, v, j) => s + v * Math.sin(angle * j), 0);
        expect(n === 7 ? tf[k].amplitude : amplitudes[k]).toBeCloseTo(Math.hypot(re, im), 9);
        if (n === 7) {
          expect(tf[k].reelle).toBeCloseTo(re, 9);
          expect(tf[k].imaginaire).toBeCloseTo(im, 9);
          expect(tf[k].phase).toBeCloseTo(Math.atan2(im, re), 9);
          expect(retour[k]).toBeCloseTo(signal[k], 9);
        }
      }
    }
  }
});

it('suit la solution exacte du système raide à chaque instant', () => {
  for (const l of sciences) {
    const points = JSON.parse(l[17]);
    expect(points).toHaveLength(5);
    for (const [i, point] of points.entries()) {
      expect(point.t).toBe(i / 100);
      expect(point.y[0]).toBeCloseTo(point.t + 2 * Math.exp(-800 * point.t), 8);
    }
  }
});

it('distingue population et échantillon et vérifie la droite des moindres carrés', () => {
  for (const l of sciences) {
    const attendus = [10.8, Math.sqrt(13.5), 4.2, 17.25, 17.25 / Math.sqrt(13.5 * 27.5)];
    attendus.forEach((v, i) => expect(Number(l[18 + i])).toBeCloseTo(v, 10));
    const droite = JSON.parse(l[23]);
    expect(droite.pente).toBeCloseTo(17.25 / 13.5, 10);
    expect(droite.ordonnee).toBeCloseTo(-14 / 3, 10);
    expect(droite.r2).toBeCloseTo(attendus[4] ** 2, 10);
  }
});
