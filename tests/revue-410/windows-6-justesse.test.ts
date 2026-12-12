/**
 * Revue 4.1.0 — Cible Windows, Constat 6 (Attaquant 6 : justesse par rapport à Node) :
 * - `Symbolique.cs` (`DeriveeAsync`, `SerieAsync`) :
 *   `Convert.ToInt32(ordre)` arrondit les non-entiers (`1.5 -> 2`) et ignore les bornes `[1..20]` / `[0..30]`
 *   là où Node exige un entier dans ces bornes ;
 * - `Optim.cs` (`sommeBoucle` et `contrainteCs` boucle d'intervalle) :
 *   `(int)OptimContexteHumalis.EnNombre(NaN)` donne `int.MinValue` (`-2147483648`), exécutant des itérations
 *   fantômes au lieu de 0 itération comme Node (`Math.trunc(NaN)`).
 */
import { describe, expect, it } from 'vitest';
import { executerReference, executerWindows, manqueWindows, type Cas } from '../aide-calculs-cibles.js';

const MANQUE = manqueWindows();

describe.skipIf(MANQUE !== null)(`Revue 4.1.0 — Windows Constat 6 : justesse Optim et Symbolique vs Node${MANQUE ? ` (${MANQUE})` : ''}`, () => {
  it('Symbolique : DeriveeAsync et SerieAsync refusent non-entiers et hors-bornes comme Node (et gardent les entiers valides)', () => {
    const cas: Cas[] = [
      {
        nom: 'dérivée ordre non entier (1.5)',
        source: `programme :
    symbole x
    variable o = 1,5
    essayer :
        variable d = derivee d'ordre o de (puissance de x par 3) par rapport a x
        afficher "CALPU:{d}"
    si erreur :
        afficher "REFUS"
`,
      },
      {
        nom: 'dérivée ordre > 20',
        source: `programme :
    symbole x
    variable o = 21
    essayer :
        variable d = derivee d'ordre o de (puissance de x par 3) par rapport a x
        afficher "CALPU:{d}"
    si erreur :
        afficher "REFUS"
`,
      },
      {
        nom: 'dérivée ordre 0',
        source: `programme :
    symbole x
    variable o = 0
    essayer :
        variable d = derivee d'ordre o de (puissance de x par 3) par rapport a x
        afficher "CALPU:{d}"
    si erreur :
        afficher "REFUS"
`,
      },
      {
        nom: 'série ordre non entier (1.5)',
        source: `programme :
    symbole x
    variable o = 1,5
    essayer :
        variable s = serie de (sinus de x) par rapport a x autour de 0 a l'ordre o
        afficher "CALPU:{s}"
    si erreur :
        afficher "REFUS"
`,
      },
      {
        nom: 'série ordre > 30',
        source: `programme :
    symbole x
    variable o = 31
    essayer :
        variable s = serie de (sinus de x) par rapport a x autour de 0 a l'ordre o
        afficher "CALPU:{s}"
    si erreur :
        afficher "REFUS"
`,
      },
      {
        nom: 'cas sains dérivée et série valides',
        source: `programme :
    symbole x
    variable d = derivee d'ordre 2 de (puissance de x par 3) par rapport a x
    variable s = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 3
    afficher "{d} ; {s}"
`,
      },
    ];

    const attendu = cas.map((c) => executerReference(c));
    const windows = executerWindows(cas);
    expect(windows).toEqual(attendu);
    expect(windows.slice(0, 5)).toEqual(['REFUS', 'REFUS', 'REFUS', 'REFUS', 'REFUS']);
  }, 180_000);

  it('Optim : boucle d’intervalle avec début NaN fait 0 itération comme Node (et ne convertit pas NaN en int.MinValue / 0)', () => {
    const cas: Cas[] = [
      {
        nom: 'contrainte boucle NaN..2',
        source: `programme :
    variable source = fiche avec deb "aucun"
    variable deb = source.deb
    variable fin = 2
    variable p = optimiser :
        choisir x (nombre entre 0 et 5)
        pour chaque i de deb a fin :
            contrainte x est inferieur ou egal a i
        maximiser x
    afficher "{p.statut} {p.objectif}"
`,
      },
      {
        nom: 'somme boucle NaN..2',
        source: `programme :
    variable source = fiche avec deb "aucun"
    variable deb = source.deb
    variable fin = 2
    variable p = optimiser :
        choisir x (nombre entre 0 et 5)
        maximiser x + (somme pour chaque i de deb a fin de x)
    afficher "{p.statut} {p.objectif}"
`,
      },
      {
        nom: 'boucle normale 1..3',
        source: `programme :
    variable deb = 1
    variable fin = 3
    variable p = optimiser :
        choisir x (nombre entre 0 et 10)
        pour chaque i de deb a fin :
            contrainte x est inferieur ou egal a i + 4
        maximiser x
    afficher "{p.statut} {p.objectif}"
`,
      },
    ];

    const attendu = cas.map((c) => executerReference(c));
    const windows = executerWindows(cas);
    expect(windows).toEqual(attendu);
  }, 180_000);
});
