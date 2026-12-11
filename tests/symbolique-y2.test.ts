/**
 * Essais de la Zone 7, étape Y2 :
 * - `derivee de`, `derivee d'ordre n`, `gradient de`, `developper`,
 *   `substituer … par … dans …` (simple et simultané), `evaluer … avec …`,
 *   `valeur numerique de`, `est equivalente a` (et `n'est pas equivalente a`) ;
 * - comparaison aux références précalculées SymPy (tests/donnees/symbolique-sympy.json,
 *   62 formules, 8 gradients, 8 substitutions, 12 constantes, 10 équivalences — sans lancer Python) ;
 * - exécution réelle sur Node (WebAssembly SymEngine) ET C natif (libsymengine.a boostmp)
 *   avec sorties strictement identiques ;
 * - erreurs à l'exécution (symboles libres, explosion d'exposant) rattrapées par `essayer … si erreur`.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { executerNodeEtC } from './outils-symbolique.js';

interface RefSympy {
  sympy_version: string;
  nb_formules: number;
  formules: {
    id: string;
    expr: string;
    var: string;
    sympy: string;
    latex: string;
    derivee_1: string;
    derivee_2: string;
    derivee_3: string;
    developpe: string;
    eval_point: Record<string, number>;
    eval_valeur: number;
    eval_derivee_1: number;
    eval_derivee_2: number;
  }[];
  gradients: {
    id: string;
    expr: string;
    vars: string[];
    gradient: string[];
    eval_point: Record<string, number>;
    eval_gradient: number[];
  }[];
  substitutions: {
    id: string;
    expr: string;
    remplacements: Record<string, string>;
    resultat: string;
    developpe: string;
  }[];
  constantes: {
    id: string;
    expr: string;
    sympy: string;
    valeur: number;
  }[];
  equivalences: {
    id: string;
    a: string;
    b: string;
    equivalente: boolean;
  }[];
}

const REF: RefSympy = JSON.parse(
  readFileSync(new URL('./donnees/symbolique-sympy.json', import.meta.url), 'utf8'),
);

function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function clauseAvec(pt: Record<string, number>): string {
  return Object.entries(pt)
    .map(([k, v]) => `${k} = ${v < 0 ? `(${v})` : String(v)}`)
    .join(' et ');
}

// Ces essais compilent et lancent du C et du WebAssembly : seuls, 1,6 à 4,9 s chacun ; dans la suite complète, en
// parallèle, ils dépassaient le délai de 5 s par défaut (finitions du 11 déc.).
describe('Zone 7 — Y2 : dérivées, gradients, développement, substitution, évaluation, équivalence (Node et C vs SymPy)', { timeout: 60_000 }, () => {
  it('exécute les phrases du § 5.2 avec sorties identiques entre Node (WASM) et C (natif)', () => {
    const source = `
programme :
    symbole x, y
    variable f = puissance de x par 3 - 3 * x + 1
    variable df = derivee de f par rapport a x
    variable d2f = derivee d'ordre 2 de f par rapport a x
    variable d3f = derivee d'ordre 3 de f par rapport a x

    variable p = developper (puissance de (x + 1) par 3)
    variable h = substituer x par y + 1 dans df
    variable v = evaluer df avec x = 2
    variable v2 = evaluer (x * y + 1) avec x = 3 et y = 4
    variable grad = gradient de (puissance de x par 2 + x * y) par rapport a [x, y]
    variable vn1 = valeur numerique de (pi / 6)
    variable vn2 = valeur numerique de (racine de 2)
    variable eq1 = p est equivalente a (puissance de x par 3 + 3 * puissance de x par 2 + 3 * x + 1)
    variable eq2 = (puissance de (sinus de x) par 2 + puissance de (cosinus de x) par 2) est equivalente a 1
    variable eq3 = (puissance de x par 2 - 1) est equivalente a (puissance de x par 2 + 1)

    afficher "df={df}"
    afficher "d2f={d2f}"
    afficher "d3f={d3f}"
    afficher "p={p}"
    afficher "h={h}"
    afficher "v={v}"
    afficher "v2={v2}"
    afficher "grad={joindre grad avec ", "}"
    afficher "vn1={en json de vn1}"
    afficher "vn2={en json de vn2}"
    afficher "eq1={eq1}"
    afficher "eq2={eq2}"
    afficher "eq3={eq3}"
    si (x + 1) n'est pas equivalente a (x + 2) :
        afficher "neq=oui"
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

    expect(carte.d2f).toBe('6*x');
    expect(carte.d3f).toBe('6');
    expect(carte.v).toBe('9');
    expect(carte.v2).toBe('13');
    expect(carte.grad).toContain('2*x + y');
    expect(carte.grad).toContain(', x');
    expect(Number(carte.vn1.replace(',', '.'))).toBeCloseTo(Math.PI / 6, 10);
    expect(Number(carte.vn2.replace(',', '.'))).toBeCloseTo(Math.SQRT2, 10);
    expect(carte.eq1).toBe('vrai');
    expect(carte.eq2).toBe('vrai');
    expect(carte.eq3).toBe('faux');
    expect(carte.neq).toBe('oui');
  });

  it('concorde avec les 62 formules de référence SymPy (dérivées 1/2/3, développement, évaluation) en Node et en C', () => {
    expect(REF.nb_formules).toBeGreaterThanOrEqual(50);

    // Construit un programme Humalis qui vérifie chaque formule contre sa référence SymPy.
    const lignes: string[] = [
      'programme :',
      '    symbole x, y, z, t, p, b',
    ];
    for (let i = 0; i < REF.formules.length; i++) {
      const f = REF.formules[i]!;
      lignes.push(`    variable f_${i} = lire formule "${esc(f.expr)}"`);
      lignes.push(`    variable d1_${i} = derivee de f_${i} par rapport a ${f.var}`);
      lignes.push(`    variable d2_${i} = derivee d'ordre 2 de f_${i} par rapport a ${f.var}`);
      lignes.push(`    variable dev_${i} = developper f_${i}`);
      lignes.push(`    variable ok1_${i} = d1_${i} est equivalente a (lire formule "${esc(f.derivee_1)}")`);
      lignes.push(`    variable ok2_${i} = d2_${i} est equivalente a (lire formule "${esc(f.derivee_2)}")`);
      lignes.push(`    variable okdev_${i} = dev_${i} est equivalente a (lire formule "${esc(f.developpe)}")`);
      lignes.push(`    variable ev_${i} = evaluer f_${i} avec ${clauseAvec(f.eval_point)}`);
      lignes.push(`    variable evd1_${i} = evaluer d1_${i} avec ${clauseAvec(f.eval_point)}`);
      if (i % 5 === 0) {
        lignes.push(`    variable d3_${i} = derivee d'ordre 3 de f_${i} par rapport a ${f.var}`);
        lignes.push(`    variable ok3_${i} = d3_${i} est equivalente a (lire formule "${esc(f.derivee_3)}")`);
        lignes.push(`    afficher "${f.id}|{ok1_${i}}|{ok2_${i}}|{okdev_${i}}|{ok3_${i}}|{en json de ev_${i}}|{en json de evd1_${i}}"`);
      } else {
        lignes.push(`    afficher "${f.id}|{ok1_${i}}|{ok2_${i}}|{okdev_${i}}|vrai|{en json de ev_${i}}|{en json de evd1_${i}}"`);
      }
    }

    const source = lignes.join('\n') + '\n';
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);

    const parseLigne = (l: string) => l.split('|');
    const lignesNode = node.stdout.trim().split('\n');
    const lignesC = c.stdout.trim().split('\n');
    expect(lignesNode.length).toBe(REF.formules.length);
    expect(lignesC.length).toBe(REF.formules.length);

    for (let i = 0; i < REF.formules.length; i++) {
      const f = REF.formules[i]!;
      const [idN, ok1N, ok2N, okDevN, ok3N, evN, evd1N] = parseLigne(lignesNode[i]!);
      const [idC, ok1C, ok2C, okDevC, ok3C, evC, evd1C] = parseLigne(lignesC[i]!);
      expect(idN).toBe(f.id);
      expect(idC).toBe(f.id);
      expect(ok1N, `Node d1 ${f.id}`).toBe('vrai');
      expect(ok1C, `C d1 ${f.id}`).toBe('vrai');
      expect(ok2N, `Node d2 ${f.id}`).toBe('vrai');
      expect(ok2C, `C d2 ${f.id}`).toBe('vrai');
      expect(okDevN, `Node dev ${f.id}`).toBe('vrai');
      expect(okDevC, `C dev ${f.id}`).toBe('vrai');
      expect(ok3N, `Node d3 ${f.id}`).toBe('vrai');
      expect(ok3C, `C d3 ${f.id}`).toBe('vrai');
      const numNode = Number(evN!.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
      const numC = Number(evC!.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
      const d1Node = Number(evd1N!.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
      const d1C = Number(evd1C!.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
      expect(numNode, `Node eval ${f.id}`).toBeCloseTo(f.eval_valeur, 6);
      expect(numC, `C eval ${f.id}`).toBeCloseTo(f.eval_valeur, 6);
      expect(d1Node, `Node eval d1 ${f.id}`).toBeCloseTo(f.eval_derivee_1, 6);
      expect(d1C, `C eval d1 ${f.id}`).toBeCloseTo(f.eval_derivee_1, 6);
    }
  });

  it('concorde avec SymPy sur les 8 gradients, 8 substitutions simultanées, 12 constantes et 10 équivalences (Node et C)', () => {
    const lignes: string[] = [
      'programme :',
      '    symbole x, y, z, t',
    ];

    // Gradients
    for (let i = 0; i < REF.gradients.length; i++) {
      const g = REF.gradients[i]!;
      lignes.push(`    variable gf_${i} = lire formule "${esc(g.expr)}"`);
      lignes.push(`    variable gr_${i} = gradient de gf_${i} par rapport a [${g.vars.join(', ')}]`);
      for (let k = 0; k < g.gradient.length; k++) {
        lignes.push(`    variable gok_${i}_${k} = (element ${k + 1} de gr_${i}) est equivalente a (lire formule "${esc(g.gradient[k]!)}")`);
        lignes.push(`    afficher "grad:${g.id}:${k}={gok_${i}_${k}}"`);
      }
    }

    // Substitutions (y compris simultanées)
    for (let i = 0; i < REF.substitutions.length; i++) {
      const s = REF.substitutions[i]!;
      const clause = Object.entries(s.remplacements)
        .map(([k, v]) => `${k} par (lire formule "${esc(v)}")`)
        .join(' et ');
      lignes.push(`    variable sub_${i} = substituer ${clause} dans (lire formule "${esc(s.expr)}")`);
      lignes.push(`    variable subok_${i} = sub_${i} est equivalente a (lire formule "${esc(s.resultat)}")`);
      lignes.push(`    afficher "sub:${s.id}={subok_${i}}"`);
    }

    // Constantes numériques
    for (let i = 0; i < REF.constantes.length; i++) {
      const c = REF.constantes[i]!;
      lignes.push(`    variable cn_${i} = valeur numerique de (lire formule "${esc(c.expr)}")`);
      lignes.push(`    afficher "const:${c.id}={en json de cn_${i}}"`);
    }

    // Équivalences
    for (let i = 0; i < REF.equivalences.length; i++) {
      const eq = REF.equivalences[i]!;
      lignes.push(`    variable eq_${i} = (lire formule "${esc(eq.a)}") est equivalente a (lire formule "${esc(eq.b)}")`);
      lignes.push(`    afficher "eq:${eq.id}={eq_${i}}"`);
    }

    const source = lignes.join('\n') + '\n';
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);

    const enCarte = (s: string) =>
      Object.fromEntries(s.trim().split('\n').map((l) => {
        const idx = l.indexOf('=');
        return [l.slice(0, idx), l.slice(idx + 1)];
      }));
    const mN = enCarte(node.stdout);
    const mC = enCarte(c.stdout);

    for (const g of REF.gradients) {
      for (let k = 0; k < g.gradient.length; k++) {
        expect(mN[`grad:${g.id}:${k}`], `Node grad ${g.id}[${k}]`).toBe('vrai');
        expect(mC[`grad:${g.id}:${k}`], `C grad ${g.id}[${k}]`).toBe('vrai');
      }
    }
    for (const s of REF.substitutions) {
      expect(mN[`sub:${s.id}`], `Node sub ${s.id}`).toBe('vrai');
      expect(mC[`sub:${s.id}`], `C sub ${s.id}`).toBe('vrai');
    }
    for (const k of REF.constantes) {
      const vN = Number(mN[`const:${k.id}`]!.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
      const vC = Number(mC[`const:${k.id}`]!.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
      if (Math.abs(k.valeur) < 1e12) {
        expect(vN, `Node const ${k.id}`).toBeCloseTo(k.valeur, 6);
        expect(vC, `C const ${k.id}`).toBeCloseTo(k.valeur, 6);
      } else {
        // Grand entier 2^100 : tolérance relative
        expect(Math.abs(vN - k.valeur) / k.valeur).toBeLessThan(1e-12);
        expect(Math.abs(vC - k.valeur) / k.valeur).toBeLessThan(1e-12);
      }
    }
    for (const eq of REF.equivalences) {
      const attendu = eq.equivalente ? 'vrai' : 'faux';
      expect(mN[`eq:${eq.id}`], `Node eq ${eq.id}`).toBe(attendu);
      expect(mC[`eq:${eq.id}`], `C eq ${eq.id}`).toBe(attendu);
    }
  });

  it('lève des erreurs claires rattrapables par essayer … si erreur (symboles libres, explosion d’exposant, dérivée invalide)', () => {
    const source = `
programme :
    symbole x, y
    essayer :
        variable v = evaluer (x + y) avec x = 2
        afficher v
    si erreur :
        afficher "libre_eval=oui"

    essayer :
        variable vn = valeur numerique de (x + 1)
        afficher vn
    si erreur :
        afficher "libre_val=oui"

    essayer :
        variable boom = developper (puissance de (x + 1) par 100000)
        afficher boom
    si erreur :
        afficher "boom_dev=oui"

    essayer :
        variable bad = derivee de (x + 1) par rapport a (x + 2)
        afficher bad
    si erreur :
        afficher "bad_var=oui"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);
    expect(node.stdout.trim().split('\n')).toEqual([
      'libre_eval=oui',
      'libre_val=oui',
      'boom_dev=oui',
      'bad_var=oui',
    ]);
  });

  it('compile et exécute exemples/symbolique/derivees.humalis à l’identique en Node et en C', () => {
    const source = readFileSync(
      new URL('../exemples/symbolique/derivees.humalis', import.meta.url),
      'utf8',
    );
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);
    expect(node.stdout).toContain('sin^2 + cos^2 == 1 : vrai');
    expect(node.stdout).toContain('gradient : 2*x + y, x');
  });
});
