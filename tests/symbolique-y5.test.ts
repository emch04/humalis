/**
 * Essais de la Zone 7, étape Y5 :
 * - `primitive de f par rapport a x` (avec vérification systématique `derivee de (primitive de f) == f`) ;
 * - `integrale de f par rapport a x de debut a fin` (bornes finies, négatives, impropres convergentes) ;
 * - `serie de f par rapport a x [autour de centre] a l'ordre n` ;
 * - `limite de f quand x tend vers cible [par la droite | par la gauche]` (fini, infini, -infini) ;
 * - comparaison aux 102 références précalculées SymPy (tests/donnees/symbolique-sympy-y5.json) ;
 * - sorties strictement identiques entre Node (WASM) et C natif ;
 * - refus propres (erreurs rattrapables, jamais un résultat faux) sur `exp(-x^2)`, `sin(x)/x`,
 *   intégrales divergentes / pôles intérieurs, séries sur un pôle, limites oscillantes ou disjointes.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { executerNodeEtC } from './outils-symbolique.js';

interface RefY5 {
  sympy_version: string;
  primitives: { id: string; expr: string; sympy: string }[];
  integrales: { id: string; expr: string; debut: string; fin: string; sympy: string }[];
  series: { id: string; expr: string; centre: string; ordre: number; sympy: string }[];
  limites: { id: string; expr: string; cible: string; cote: 'deux' | 'droite' | 'gauche'; sympy: string }[];
}

const REF: RefY5 = JSON.parse(
  readFileSync(new URL('./donnees/symbolique-sympy-y5.json', import.meta.url), 'utf8'),
);

function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

// Ces essais compilent et lancent du C et du WebAssembly : seuls, 1,6 à 4,9 s chacun ; dans la suite complète, en
// parallèle, ils dépassaient le délai de 5 s par défaut (finitions du 11 déc.).
describe('Zone 7 — Y5 : primitives, intégrales, séries et limites (Node et C vs SymPy)', { timeout: 60_000 }, () => {
  it('exécute les phrases du § 5.4 avec sorties identiques entre Node (WASM) et C (natif)', () => {
    const source = `
programme :
    symbole x
    variable f = 3 * puissance de x par 2 + cosinus de x
    variable prim = primitive de f par rapport a x
    variable aire = integrale de f par rapport a x de 0 a pi

    variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
    variable dl0 = serie de (exponentielle de x) par rapport a x a l'ordre 3
    variable lim1 = limite de (sinus de x / x) quand x tend vers 0
    variable lim2 = limite de (1 / x) quand x tend vers 0 par la droite
    variable lim3 = limite de ((2 * x + 1) / (x + 3)) quand x tend vers infini

    variable verif_prim = (derivee de prim par rapport a x) est equivalente a f
    variable verif_aire = aire est equivalente a (puissance de pi par 3)
    variable verif_dl = dl est equivalente a (x - puissance de x par 3 / 6 + puissance de x par 5 / 120)
    variable verif_dl0 = dl0 est equivalente a (1 + x + puissance de x par 2 / 2 + puissance de x par 3 / 6)

    afficher "verif_prim={verif_prim}"
    afficher "verif_aire={verif_aire}"
    afficher "verif_dl={verif_dl}"
    afficher "verif_dl0={verif_dl0}"
    afficher "lim1={lim1}"
    afficher "lim2={lim2}"
    afficher "lim3={lim3}"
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

    expect(carte.verif_prim).toBe('vrai');
    expect(carte.verif_aire).toBe('vrai');
    expect(carte.verif_dl).toBe('vrai');
    expect(carte.verif_dl0).toBe('vrai');
    expect(carte.lim1).toBe('1');
    expect(carte.lim2).toBe('infini');
    expect(carte.lim3).toBe('2');
  });

  it('calcule les 38 primitives de référence SymPy et vérifie derivee de (primitive de f) == f en Node et en C', () => {
    const lignes: string[] = ['programme :', '    symbole x'];
    for (let i = 0; i < REF.primitives.length; i++) {
      const cas = REF.primitives[i]!;
      lignes.push(`    variable f_${i} = lire formule "${esc(cas.expr)}"`);
      lignes.push(`    variable p_${i} = primitive de f_${i} par rapport a x`);
      lignes.push(`    variable dp_${i} = derivee de p_${i} par rapport a x`);
      lignes.push(`    variable ok_diff_${i} = dp_${i} est equivalente a f_${i}`);
      lignes.push(`    variable ref_${i} = lire formule "${esc(cas.sympy)}"`);
      lignes.push(`    variable d_ecart_${i} = derivee de (p_${i} - ref_${i}) par rapport a x`);
      lignes.push(`    variable ok_ref_${i} = d_ecart_${i} est equivalente a 0`);
      lignes.push(`    afficher "${cas.id}|{ok_diff_${i}}|{ok_ref_${i}}|{p_${i}}"`);
    }

    const { node, c } = executerNodeEtC(lignes.join('\n') + '\n');
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const sorties = node.stdout.trim().split('\n');
    expect(sorties.length).toBe(REF.primitives.length);
    for (let i = 0; i < REF.primitives.length; i++) {
      const cas = REF.primitives[i]!;
      const [id, okDiff, okRef, texte] = sorties[i]!.split('|');
      expect(id).toBe(cas.id);
      expect(okDiff, `${cas.id} : derivee(primitive) != f (obtenu ${texte})`).toBe('vrai');
      expect(okRef, `${cas.id} : primitive ne diffère pas d'une constante de SymPy (obtenu ${texte} vs ${cas.sympy})`).toBe('vrai');
    }
  });

  it('calcule les 20 intégrales définies de référence SymPy en Node et en C', () => {
    const lignes: string[] = ['programme :', '    symbole x'];
    for (let i = 0; i < REF.integrales.length; i++) {
      const cas = REF.integrales[i]!;
      lignes.push(`    variable f_${i} = lire formule "${esc(cas.expr)}"`);
      lignes.push(`    variable deb_${i} = lire formule "${esc(cas.debut)}"`);
      lignes.push(`    variable fin_${i} = lire formule "${esc(cas.fin)}"`);
      lignes.push(`    variable res_${i} = integrale de f_${i} par rapport a x de deb_${i} a fin_${i}`);
      lignes.push(`    variable ref_${i} = lire formule "${esc(cas.sympy)}"`);
      lignes.push(`    variable ok_${i} = res_${i} est equivalente a ref_${i}`);
      lignes.push(`    afficher "${cas.id}|{ok_${i}}|{res_${i}}"`);
    }

    const { node, c } = executerNodeEtC(lignes.join('\n') + '\n');
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const sorties = node.stdout.trim().split('\n');
    expect(sorties.length).toBe(REF.integrales.length);
    for (let i = 0; i < REF.integrales.length; i++) {
      const cas = REF.integrales[i]!;
      const [id, ok, texte] = sorties[i]!.split('|');
      expect(id).toBe(cas.id);
      expect(ok, `${cas.id} : obtenu ${texte} vs SymPy ${cas.sympy}`).toBe('vrai');
    }
  });

  it('calcule les 16 séries de Taylor de référence SymPy en Node et en C', () => {
    const lignes: string[] = ['programme :', '    symbole x'];
    for (let i = 0; i < REF.series.length; i++) {
      const cas = REF.series[i]!;
      lignes.push(`    variable f_${i} = lire formule "${esc(cas.expr)}"`);
      lignes.push(`    variable c_${i} = lire formule "${esc(cas.centre)}"`);
      lignes.push(`    variable s_${i} = serie de f_${i} par rapport a x autour de c_${i} a l'ordre ${cas.ordre}`);
      lignes.push(`    variable ref_${i} = lire formule "${esc(cas.sympy)}"`);
      lignes.push(`    variable ok_${i} = s_${i} est equivalente a ref_${i}`);
      lignes.push(`    afficher "${cas.id}|{ok_${i}}|{s_${i}}"`);
    }

    const { node, c } = executerNodeEtC(lignes.join('\n') + '\n');
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const sorties = node.stdout.trim().split('\n');
    expect(sorties.length).toBe(REF.series.length);
    for (let i = 0; i < REF.series.length; i++) {
      const cas = REF.series[i]!;
      const [id, ok, texte] = sorties[i]!.split('|');
      expect(id).toBe(cas.id);
      expect(ok, `${cas.id} : obtenu ${texte} vs SymPy ${cas.sympy}`).toBe('vrai');
    }
  });

  it('calcule les 28 limites de référence SymPy (bilatérales, droite, gauche, ±infini) en Node et en C', () => {
    const lignes: string[] = ['programme :', '    symbole x'];
    for (let i = 0; i < REF.limites.length; i++) {
      const cas = REF.limites[i]!;
      const optCote = cas.cote === 'droite' ? ' par la droite' : cas.cote === 'gauche' ? ' par la gauche' : '';
      lignes.push(`    variable f_${i} = lire formule "${esc(cas.expr)}"`);
      lignes.push(`    variable cible_${i} = lire formule "${esc(cas.cible)}"`);
      lignes.push(`    variable l_${i} = limite de f_${i} quand x tend vers cible_${i}${optCote}`);
      if (cas.sympy === 'infini' || cas.sympy === '-infini') {
        lignes.push(`    afficher "${cas.id}|inf|{l_${i}}"`);
      } else {
        lignes.push(`    variable ref_${i} = lire formule "${esc(cas.sympy)}"`);
        lignes.push(`    variable ok_${i} = l_${i} est equivalente a ref_${i}`);
        lignes.push(`    afficher "${cas.id}|{ok_${i}}|{l_${i}}"`);
      }
    }

    const { node, c } = executerNodeEtC(lignes.join('\n') + '\n');
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const sorties = node.stdout.trim().split('\n');
    expect(sorties.length).toBe(REF.limites.length);
    for (let i = 0; i < REF.limites.length; i++) {
      const cas = REF.limites[i]!;
      const [id, ok, texte] = sorties[i]!.split('|');
      expect(id).toBe(cas.id);
      if (cas.sympy === 'infini' || cas.sympy === '-infini') {
        expect(texte, `${cas.id} : obtenu ${texte} vs SymPy ${cas.sympy}`).toBe(cas.sympy);
      } else {
        expect(ok, `${cas.id} : obtenu ${texte} vs SymPy ${cas.sympy}`).toBe('vrai');
      }
    }
  });

  it('refuse proprement (erreur rattrapable, jamais un résultat faux) les cas hors forme fermée ou divergents', () => {
    const source = `
programme :
    symbole x
    essayer :
        variable p1 = primitive de (exponentielle de (-puissance de x par 2)) par rapport a x
        afficher "prim_exp_mx2=echec:{p1}"
    si erreur :
        afficher "prim_exp_mx2=refuse"

    essayer :
        variable p2 = primitive de (sinus de x / x) par rapport a x
        afficher "prim_sinc=echec:{p2}"
    si erreur :
        afficher "prim_sinc=refuse"

    essayer :
        variable p3 = primitive de (1 / logarithme de x) par rapport a x
        afficher "prim_inv_ln=echec:{p3}"
    si erreur :
        afficher "prim_inv_ln=refuse"

    essayer :
        variable i1 = integrale de (1 / puissance de x par 2) par rapport a x de -1 a 1
        afficher "int_pole_interieur=echec:{i1}"
    si erreur :
        afficher "int_pole_interieur=refuse"

    essayer :
        variable i2 = integrale de (1 / x) par rapport a x de 0 a 1
        afficher "int_div_borne=echec:{i2}"
    si erreur :
        afficher "int_div_borne=refuse"

    essayer :
        variable i3 = integrale de (1 / x) par rapport a x de 1 a infini
        afficher "int_div_inf=echec:{i3}"
    si erreur :
        afficher "int_div_inf=refuse"

    essayer :
        variable i4 = integrale de (exponentielle de (-puissance de x par 2)) par rapport a x de 0 a 1
        afficher "int_exp_mx2=echec:{i4}"
    si erreur :
        afficher "int_exp_mx2=refuse"

    essayer :
        variable s1 = serie de (1 / x) par rapport a x autour de 0 a l'ordre 3
        afficher "ser_pole=echec:{s1}"
    si erreur :
        afficher "ser_pole=refuse"

    essayer :
        variable s2 = serie de (logarithme de x) par rapport a x autour de 0 a l'ordre 3
        afficher "ser_ln0=echec:{s2}"
    si erreur :
        afficher "ser_ln0=refuse"

    essayer :
        variable l1 = limite de (1 / x) quand x tend vers 0
        afficher "lim_disjointe=echec:{l1}"
    si erreur :
        afficher "lim_disjointe=refuse"

    essayer :
        variable l2 = limite de (valeur absolue de x / x) quand x tend vers 0
        afficher "lim_abs=echec:{l2}"
    si erreur :
        afficher "lim_abs=refuse"

    essayer :
        variable l3 = limite de (sinus de x) quand x tend vers infini
        afficher "lim_osc_inf=echec:{l3}"
    si erreur :
        afficher "lim_osc_inf=refuse"

    essayer :
        variable l4 = limite de (sinus de (1 / x)) quand x tend vers 0 par la droite
        afficher "lim_osc_0=echec:{l4}"
    si erreur :
        afficher "lim_osc_0=refuse"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    expect(node.stdout.trim().split('\n')).toEqual([
      'prim_exp_mx2=refuse',
      'prim_sinc=refuse',
      'prim_inv_ln=refuse',
      'int_pole_interieur=refuse',
      'int_div_borne=refuse',
      'int_div_inf=refuse',
      'int_exp_mx2=refuse',
      'ser_pole=refuse',
      'ser_ln0=refuse',
      'lim_disjointe=refuse',
      'lim_abs=refuse',
      'lim_osc_inf=refuse',
      'lim_osc_0=refuse',
    ]);
  });

  it('signale les erreurs de syntaxe et de bornes à la compilation (ordre série 0..30, types)', () => {
    const errOrdre = compiler('programme :\n    symbole x\n    variable s = serie de (sinus de x) par rapport a x autour de 0 a l\'ordre 50\n    afficher s\n');
    expect(errOrdre.diagnostics.some((d) => d.gravite === 'erreur' && /entre 0 et 30/.test(d.message))).toBe(true);

    const errPrim = compiler('programme :\n    symbole x\n    variable p = primitive de "bonjour" par rapport a x\n    afficher p\n');
    expect(errPrim.diagnostics.some((d) => d.gravite === 'erreur' && /attend une formule/.test(d.message))).toBe(true);

    const errInt = compiler('programme :\n    symbole x\n    variable a = integrale de x par rapport a x\n    afficher a\n');
    expect(errInt.diagnostics.some((d) => d.gravite === 'erreur')).toBe(true);

    const errLim = compiler('programme :\n    symbole x\n    variable l = limite de x quand "x" tend vers 0\n    afficher l\n');
    expect(errLim.diagnostics.some((d) => d.gravite === 'erreur' && /attend un symbole/.test(d.message))).toBe(true);
  });

  it('compile et exécute l’exemple exemples/symbolique/analyse.humalis à l’identique en Node et en C', () => {
    const source = readFileSync(new URL('../exemples/symbolique/analyse.humalis', import.meta.url), 'utf8');
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);
    expect(node.stdout).toContain('simplifié : 1');
    expect(node.stdout).toContain('Racines : 2, 3 ; complexes : -I, I');
    expect(node.stdout).toContain('Système : x = 2, y = 3');
    expect(node.stdout).toContain('Limites : 1 ; infini ; 2');
    expect(node.stdout).toContain('Refus propre');
  });
});
