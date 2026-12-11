/**
 * Essais de la Zone 7, étape Y3 :
 * - `simplifier f` et `factoriser f` (facteur commun, sans carré, identités remarquables,
 *   polynômes univariés sur Q jusqu'au degré 6 réductibles, multivariés homogènes et regroupements,
 *   fractions rationnelles, identités trigonométriques et exp/ln) ;
 * - vérification systématique de `developper (factoriser f) est equivalente a f` ;
 * - comparaison aux références précalculées SymPy (tests/donnees/symbolique-sympy-y3.json) ;
 * - sorties strictement identiques entre Node (WASM) et C natif ;
 * - erreurs de type à la compilation et garde-fous à l'exécution.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { executerNodeEtC } from './outils-symbolique.js';

interface RefY3 {
  sympy_version: string;
  factoriser: {
    id: string;
    expr: string;
    sympy: string;
    nb_facteurs: number;
    est_fraction: boolean;
  }[];
  simplifier: {
    id: string;
    expr: string;
    sympy: string;
  }[];
}

const REF: RefY3 = JSON.parse(
  readFileSync(new URL('./donnees/symbolique-sympy-y3.json', import.meta.url), 'utf8'),
);

function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

// Ces essais compilent et lancent du C et du WebAssembly : seuls, 1,6 à 4,9 s chacun ; dans la suite complète, en
// parallèle, ils dépassaient le délai de 5 s par défaut (finitions du 11 déc.).
describe('Zone 7 — Y3 : simplifier et factoriser (Node et C vs SymPy)', { timeout: 60_000 }, () => {
  it('exécute les phrases du § 5.2 avec sorties identiques entre Node (WASM) et C (natif)', () => {
    const source = `
programme :
    symbole x, y
    variable q = factoriser (puissance de x par 2 - 1)
    variable s = simplifier (puissance de (sinus de x) par 2 + puissance de (cosinus de x) par 2)
    variable f = simplifier ((puissance de x par 2 - 1) / (x + 1))
    variable m = factoriser (puissance de x par 2 - puissance de y par 2)
    variable eq_q = (developper q) est equivalente a (puissance de x par 2 - 1)
    variable eq_m = (developper m) est equivalente a (puissance de x par 2 - puissance de y par 2)

    afficher "q={q}"
    afficher "s={s}"
    afficher "f={f}"
    afficher "m={m}"
    afficher "eq_q={eq_q}"
    afficher "eq_m={eq_m}"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const carte = Object.fromEntries(
      node.stdout.trim().split('\n').map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1)];
      }),
    );

    expect(carte.s).toBe('1');
    expect(carte.f).toMatch(/^(-1 \+ x|x - 1)$/);
    expect(carte.q).toContain('(');
    expect(carte.m).toContain('(');
    expect(carte.eq_q).toBe('vrai');
    expect(carte.eq_m).toBe('vrai');
  });

  it('factorise les 52 cas de référence SymPy en vérifiant developper (factoriser f) == f en Node et en C', () => {
    const lignes: string[] = ['programme :'];
    for (let i = 0; i < REF.factoriser.length; i++) {
      const cas = REF.factoriser[i]!;
      lignes.push(`    variable f_${i} = lire formule "${esc(cas.expr)}"`);
      lignes.push(`    variable fac_${i} = factoriser f_${i}`);
      lignes.push(`    variable eq_orig_${i} = (developper fac_${i}) est equivalente a f_${i}`);
      lignes.push(`    variable eq_ref_${i} = fac_${i} est equivalente a (lire formule "${esc(cas.sympy)}")`);
      lignes.push(`    afficher "${cas.id}|{eq_orig_${i}}|{eq_ref_${i}}|{fac_${i}}"`);
    }

    const { node, c } = executerNodeEtC(lignes.join('\n') + '\n');
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const sorties = node.stdout.trim().split('\n');
    expect(sorties.length).toBe(REF.factoriser.length);

    for (let i = 0; i < REF.factoriser.length; i++) {
      const cas = REF.factoriser[i]!;
      const [id, eqOrig, eqRef, texteFac] = sorties[i]!.split('|');
      expect(id).toBe(cas.id);
      expect(eqOrig, `developper(factoriser(${cas.id})) != orig (obtenu ${texteFac})`).toBe('vrai');
      expect(eqRef, `factoriser(${cas.id}) != sympy (obtenu ${texteFac} vs ${cas.sympy})`).toBe('vrai');

      // Vérifie que les cas réductibles (nb_facteurs >= 2) sont effectivement factorisés en produit ou puissance
      if (cas.nb_facteurs >= 2 && !cas.est_fraction) {
        const estFactorise = texteFac!.includes(')*') || texteFac!.includes('*(') || texteFac!.includes(')^');
        expect(estFactorise, `cas réductible ${cas.id} non factorisé : obtenu « ${texteFac} » (SymPy: ${cas.sympy})`).toBe(true);
      }
      // Vérifie que la mise en facteur numérique (ex. 6*x + 9 -> 3*(2*x + 3)) a bien eu lieu
      if (cas.id === 'facteur_commun_num') {
        expect(texteFac).toContain('3*(');
      }
      if (cas.id === 'fraction_simplifiee_fact') {
        expect(texteFac).toBe('x');
      }
    }
  });

  it('simplifie les 30 cas de référence SymPy (rationnelles, trigo, exp/ln, cas pièges) en Node et en C', () => {
    const lignes: string[] = ['programme :'];
    for (let i = 0; i < REF.simplifier.length; i++) {
      const cas = REF.simplifier[i]!;
      lignes.push(`    variable f_${i} = lire formule "${esc(cas.expr)}"`);
      lignes.push(`    variable s_${i} = simplifier f_${i}`);
      lignes.push(`    variable eq_ref_${i} = s_${i} est equivalente a (lire formule "${esc(cas.sympy)}")`);
      lignes.push(`    afficher "${cas.id}|{eq_ref_${i}}|{s_${i}}"`);
    }

    const { node, c } = executerNodeEtC(lignes.join('\n') + '\n');
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const carte = new Map<string, { eq: string; texte: string }>();
    for (const l of node.stdout.trim().split('\n')) {
      const [id, eq, texte] = l.split('|');
      carte.set(id!, { eq: eq!, texte: texte! });
    }

    for (const cas of REF.simplifier) {
      const res = carte.get(cas.id)!;
      expect(res, `manquant ${cas.id}`).toBeDefined();
      expect(res.eq, `simplifier(${cas.id}) != sympy (obtenu ${res.texte} vs ${cas.sympy})`).toBe('vrai');
    }

    // Vérifications de forme réduite sur les cas clés et pièges
    expect(carte.get('simp_const')!.texte).toBe('1');
    expect(carte.get('simp_poly_zero')!.texte).toBe('0');
    expect(carte.get('simp_frac_diff_carres')!.texte).not.toContain('/');
    expect(carte.get('simp_frac_diff_carres_plus')!.texte).not.toContain('/');
    expect(carte.get('simp_frac_diff_cubes')!.texte).not.toContain('/');
    expect(carte.get('simp_frac_commun')!.texte).not.toContain('/');
    expect(carte.get('simp_frac_deg3_pgcd')!.texte).not.toContain('/');
    expect(carte.get('simp_frac_multivar')!.texte).not.toContain('/');
    expect(carte.get('simp_frac_multivar_comm')!.texte).not.toContain('/');
    expect(carte.get('simp_trigo_pyth')!.texte).toBe('1');
    expect(carte.get('simp_trigo_pyth_coeff')!.texte).toBe('5');
    expect(carte.get('simp_trigo_pyth_arg')!.texte).toBe('1');
    expect(carte.get('simp_trigo_tan_cos')!.texte).toBe('sin(x)');
    expect(carte.get('simp_trigo_sin_sur_cos')!.texte).toBe('tan(x)');
    expect(carte.get('simp_exp_ln')!.texte).toBe('x');
    expect(carte.get('simp_ln_exp')!.texte).toBe('x');
    expect(carte.get('simp_exp_zero')!.texte).toBe('1');
    expect(carte.get('simp_ln_e')!.texte).toBe('1');
    expect(carte.get('simp_ln_1')!.texte).toBe('0');
    // Cas piège : ln(x^2) ne doit PAS devenir 2*ln(x) sans hypothèse x > 0
    expect(carte.get('simp_piege_ln_x2')!.texte).toBe('ln(x^2)');
  });

  it('signale les erreurs de type à la compilation et préserve les mots contextuels', () => {
    const errSimp = compiler('programme :\n    variable s = simplifier "bonjour"\n    afficher s\n');
    expect(errSimp.diagnostics.some((d) => d.gravite === 'erreur' && /attend une formule/.test(d.message))).toBe(true);

    const errFac = compiler('programme :\n    variable q = factoriser vrai\n    afficher q\n');
    expect(errFac.diagnostics.some((d) => d.gravite === 'erreur' && /attend une formule/.test(d.message))).toBe(true);

    // Mots contextuels : une fonction nommée simplifier reste valide
    const okCtx = compiler('fonction simplifier avec n :\n    rendre n + 1\nprogramme :\n    afficher simplifier(4)\n');
    expect(okCtx.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });

  it('protège factoriser contre les explosions de degré (garde-fou rattrapable)', () => {
    const source = `
programme :
    symbole x
    essayer :
        variable boom = factoriser (puissance de (x + 1) par 100000)
        afficher boom
    si erreur :
        afficher "boom_fac=oui"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);
    expect(node.stdout.trim()).toBe('boom_fac=oui');
  });
});
