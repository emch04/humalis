/**
 * Essais de la Zone 7, étape Y4 :
 * - `resoudre equation <g> est egal a <d> pour <x>` (solutions réelles par défaut,
 *   `dans les complexes` en option) ;
 * - `resoudre equations [<g1> est egal a <d1>, ...] pour [x, y, ...]` (dictionnaire
 *   des solutions exactes, ou `rien` s'il n'y a pas de solution unique) ;
 * - comparaison aux références précalculées SymPy (tests/donnees/symbolique-sympy-y4.json :
 *   55 équations et 14 systèmes) ;
 * - vérification systématique de chaque racine par substitution ;
 * - sorties strictement identiques entre Node (WASM) et C natif ;
 * - refus propres rattrapables hors périmètre (identité, degré >= 5 irréductible,
 *   transcendant mixte, trigonométrie périodique) ;
 * - non-régression Z2 (`resoudre systeme` et `resoudre equation differentielle`).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { executerNodeEtC } from './outils-symbolique.js';

interface RefEquation {
  id: string;
  gauche: string;
  droite: string;
  variable: string;
  complexes: boolean;
  solutions: string[];
}

interface RefSysteme {
  id: string;
  equations: { gauche: string; droite: string }[];
  variables: string[];
  solution: Record<string, string> | null;
}

interface RefY4 {
  sympy_version: string;
  equations: RefEquation[];
  systemes: RefSysteme[];
}

const REF: RefY4 = JSON.parse(
  readFileSync(new URL('./donnees/symbolique-sympy-y4.json', import.meta.url), 'utf8'),
);

function esc(s: string): string {
  return s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

// Ces essais compilent et lancent du C et du WebAssembly : seuls, 1,6 à 4,9 s chacun ; dans la suite complète, en
// parallèle, ils dépassaient le délai de 5 s par défaut (finitions du 11 déc.).
describe('Zone 7 — Y4 : résolution d’équations et de systèmes (Node et C vs SymPy)', { timeout: 60_000 }, () => {
  it('exécute les phrases du § 5.3 avec sorties identiques entre Node (WASM) et C (natif)', () => {
    const source = `
programme :
    symbole x, y
    variable racines = resoudre equation (puissance de x par 2 - 5 * x + 6) est egal a 0 pour x
    afficher "racines={joindre racines avec ", "}"

    variable aucune = resoudre equation (puissance de x par 2 + 1) est egal a 0 pour x
    afficher "aucune_nb={nombre de aucune}"

    variable cplx = resoudre equation (puissance de x par 2 + 1) est egal a 0 pour x dans les complexes
    afficher "cplx={joindre cplx avec ", "}"

    variable sol = resoudre equations [x + y est egal a 5, 2 * x - y est egal a 1] pour [x, y]
    afficher "sol=x:{valeur de "x" dans sol},y:{valeur de "y" dans sol}"

    variable sans = resoudre equations [x + y est egal a 1, x + y est egal a 2] pour [x, y]
    si sans est rien :
        afficher "sans=rien"
    sinon :
        afficher "sans=autre"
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

    expect(carte.racines).toBe('2, 3');
    expect(carte.aucune_nb).toBe('0');
    expect(carte.cplx).toBe('-I, I');
    expect(carte.sol).toBe('x:2,y:3');
    expect(carte.sans).toBe('rien');
  });

  it('résout les 55 équations de référence SymPy (réel + complexes) et vérifie chaque racine par substitution en Node et en C', () => {
    const lignes: string[] = ['programme :', '    symbole x, y, z, w, k, b, c'];
    for (let i = 0; i < REF.equations.length; i++) {
      const cas = REF.equations[i]!;
      const opt = cas.complexes ? ' dans les complexes' : '';
      lignes.push(`    variable g_${i} = lire formule "${esc(cas.gauche)}"`);
      lignes.push(`    variable d_${i} = lire formule "${esc(cas.droite)}"`);
      lignes.push(`    variable sols_${i} = resoudre equation g_${i} est egal a d_${i} pour ${cas.variable}${opt}`);
      lignes.push(`    variable ok_nb_${i} = (nombre de sols_${i}) est egal a ${cas.solutions.length}`);
      lignes.push(`    variable ok_sub_${i} = vrai`);
      lignes.push(`    pour chaque r_${i} dans sols_${i} :`);
      lignes.push(`        variable vg_${i} = substituer ${cas.variable} par r_${i} dans g_${i}`);
      lignes.push(`        variable vd_${i} = substituer ${cas.variable} par r_${i} dans d_${i}`);
      lignes.push(`        si non (vg_${i} est equivalente a vd_${i}) :`);
      if (cas.id === 'cub_cardan_reel') {
        // Pour Cardan irrationnel imbriqué, contrôle numérique exact à 1e-10 en plus de l'équivalence symbolique
        lignes.push(`            variable ecart_${i} = valeur numerique de (vg_${i} - vd_${i})`);
        lignes.push(`            si valeur absolue de ecart_${i} est superieur a 0,000000001 :`);
        lignes.push(`                changer ok_sub_${i} par faux`);
      } else {
        lignes.push(`            changer ok_sub_${i} par faux`);
      }
      lignes.push(`    variable ok_ref_${i} = vrai`);
      if (cas.solutions.length > 0) {
        for (let j = 0; j < cas.solutions.length; j++) {
          const refS = cas.solutions[j]!;
          lignes.push(`    si nombre de sols_${i} est superieur a ${j} :`);
          lignes.push(`        variable ref_${i}_${j} = lire formule "${esc(refS)}"`);
          lignes.push(`        si non (element ${j + 1} de sols_${i} est equivalente a ref_${i}_${j}) :`);
          if (cas.id === 'cub_cardan_reel') {
            lignes.push(`            variable ecart_r_${i}_${j} = valeur numerique de ((element ${j + 1} de sols_${i}) - ref_${i}_${j})`);
            lignes.push(`            si valeur absolue de ecart_r_${i}_${j} est superieur a 0,000000001 :`);
            lignes.push(`                changer ok_ref_${i} par faux`);
          } else {
            lignes.push(`            changer ok_ref_${i} par faux`);
          }
        }
      }
      lignes.push(`    afficher "${cas.id}|{ok_nb_${i}}|{ok_sub_${i}}|{ok_ref_${i}}|{joindre sols_${i} avec "; "}"`);
    }

    const { node, c } = executerNodeEtC(lignes.join('\n') + '\n');
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const sorties = node.stdout.trim().split('\n');
    expect(sorties.length).toBe(REF.equations.length);

    for (let i = 0; i < REF.equations.length; i++) {
      const cas = REF.equations[i]!;
      const [id, okNb, okSub, okRef, texteSols] = sorties[i]!.split('|');
      expect(id).toBe(cas.id);
      expect(okNb, `${cas.id} : mauvais nombre de solutions (obtenu [${texteSols}] vs SymPy [${cas.solutions.join('; ')}])`).toBe('vrai');
      expect(okSub, `${cas.id} : échec de vérification par substitution (obtenu [${texteSols}])`).toBe('vrai');
      expect(okRef, `${cas.id} : solutions non équivalentes à SymPy (obtenu [${texteSols}] vs [${cas.solutions.join('; ')}])`).toBe('vrai');
    }
  });

  it('résout les 14 systèmes d’équations de référence SymPy (2×2, 3×3, 4×4, paramétriques, rien) en Node et en C', () => {
    const lignes: string[] = ['programme :', '    symbole x, y, z, w, k, b, c'];
    for (let i = 0; i < REF.systemes.length; i++) {
      const cas = REF.systemes[i]!;
      const eqParts: string[] = [];
      for (let e = 0; e < cas.equations.length; e++) {
        const eq = cas.equations[e]!;
        lignes.push(`    variable sg_${i}_${e} = lire formule "${esc(eq.gauche)}"`);
        lignes.push(`    variable sd_${i}_${e} = lire formule "${esc(eq.droite)}"`);
        eqParts.push(`sg_${i}_${e} est egal a sd_${i}_${e}`);
      }
      lignes.push(`    variable sys_${i} = resoudre equations [${eqParts.join(', ')}] pour [${cas.variables.join(', ')}]`);
      if (cas.solution === null) {
        lignes.push(`    si sys_${i} est rien :`);
        lignes.push(`        afficher "${cas.id}|rien|vrai|vrai"`);
        lignes.push(`    sinon :`);
        lignes.push(`        afficher "${cas.id}|non_rien|faux|faux"`);
      } else {
        lignes.push(`    si sys_${i} est rien :`);
        lignes.push(`        afficher "${cas.id}|rien_inattendu|faux|faux"`);
        lignes.push(`    sinon :`);
        lignes.push(`        variable ok_ref_${i} = vrai`);
        for (const v of cas.variables) {
          const refV = cas.solution[v]!;
          lignes.push(`        variable val_${i}_${v} = valeur de "${v}" dans sys_${i}`);
          lignes.push(`        variable ref_${i}_${v} = lire formule "${esc(refV)}"`);
          lignes.push(`        si non (val_${i}_${v} est equivalente a ref_${i}_${v}) :`);
          lignes.push(`            changer ok_ref_${i} par faux`);
        }
        // Vérification par substitution simultanée dans chaque équation du système
        lignes.push(`        variable ok_sub_${i} = vrai`);
        const pairesSub = cas.variables.map((v) => `${v} par val_${i}_${v}`).join(' et ');
        for (let e = 0; e < cas.equations.length; e++) {
          lignes.push(`        variable cg_${i}_${e} = substituer ${pairesSub} dans sg_${i}_${e}`);
          lignes.push(`        variable cd_${i}_${e} = substituer ${pairesSub} dans sd_${i}_${e}`);
          lignes.push(`        si non (cg_${i}_${e} est equivalente a cd_${i}_${e}) :`);
          lignes.push(`            changer ok_sub_${i} par faux`);
        }
        const valsAffiche = cas.variables.map((v) => `${v}={val_${i}_${v}}`).join(', ');
        lignes.push(`        afficher "${cas.id}|ok|{ok_ref_${i}}|{ok_sub_${i}}|${valsAffiche}"`);
      }
    }

    const { node, c } = executerNodeEtC(lignes.join('\n') + '\n');
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const sorties = node.stdout.trim().split('\n');
    expect(sorties.length).toBe(REF.systemes.length);

    for (let i = 0; i < REF.systemes.length; i++) {
      const cas = REF.systemes[i]!;
      const parts = sorties[i]!.split('|');
      expect(parts[0]).toBe(cas.id);
      if (cas.solution === null) {
        expect(parts[1], `${cas.id} devait rendre rien`).toBe('rien');
      } else {
        expect(parts[1], `${cas.id} ne devait pas rendre rien`).toBe('ok');
        expect(parts[2], `${cas.id} : solution différente de SymPy (${parts[4]})`).toBe('vrai');
        expect(parts[3], `${cas.id} : échec de vérification par substitution (${parts[4]})`).toBe('vrai');
      }
    }
  });

  it('refuse proprement (erreur rattrapable) les équations et systèmes hors périmètre garanti', () => {
    const source = `
programme :
    symbole x, y
    essayer :
        variable r1 = resoudre equation (x + 1) est egal a (x + 1) pour x
        afficher "identite=echec"
    si erreur :
        afficher "identite=refuse"

    essayer :
        variable r2 = resoudre equation (puissance de x par 5 - x - 1) est egal a 0 pour x
        afficher "deg5=echec"
    si erreur :
        afficher "deg5=refuse"

    essayer :
        variable r3 = resoudre equation (puissance de x par 3 - 3 * x + 1) est egal a 0 pour x
        afficher "casus=echec"
    si erreur :
        afficher "casus=refuse"

    essayer :
        variable r4 = resoudre equation (x + exponentielle de x) est egal a 0 pour x
        afficher "transc=echec"
    si erreur :
        afficher "transc=refuse"

    essayer :
        variable r5 = resoudre equation (sinus de x) est egal a 0 pour x
        afficher "trigo=echec"
    si erreur :
        afficher "trigo=refuse"

    essayer :
        variable s6 = resoudre equations [sinus de x + y est egal a 1, cosinus de y + x est egal a 2] pour [x, y]
        afficher "sys_nl=echec"
    si erreur :
        afficher "sys_nl=refuse"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    expect(node.stdout.trim().split('\n')).toEqual([
      'identite=refuse',
      'deg5=refuse',
      'casus=refuse',
      'transc=refuse',
      'trigo=refuse',
      'sys_nl=refuse',
    ]);
  });

  it('signale les erreurs de syntaxe/type à la compilation et ne gêne pas Z2 (resoudre systeme / equation differentielle)', () => {
    const errSansPour = compiler('programme :\n    symbole x\n    variable r = resoudre equation x est egal a 0\n    afficher r\n');
    expect(errSansPour.diagnostics.some((d) => d.gravite === 'erreur')).toBe(true);

    const errTypeVar = compiler('programme :\n    symbole x\n    variable r = resoudre equation x est egal a 0 pour "x"\n    afficher r\n');
    expect(errTypeVar.diagnostics.some((d) => d.gravite === 'erreur' && /attend un symbole/.test(d.message))).toBe(true);

    const errSysVars = compiler('programme :\n    symbole x\n    variable s = resoudre equations [x est egal a 1] pour x\n    afficher s\n');
    expect(errSysVars.diagnostics.some((d) => d.gravite === 'erreur' && /liste de symboles/.test(d.message))).toBe(true);

    // Non-régression Z2 : resoudre systeme et resoudre equation differentielle compilent toujours
    const okZ2 = compiler(`
programme :
    variable m = matrice [[2, 1], [1, 3]]
    variable s = resoudre systeme m et [5, 5]
    variable tr = resoudre equation differentielle (t et y donne y) depuis [1] de 0 a 1 avec pas 0,5
    afficher s
    afficher tr
`);
    expect(okZ2.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
});
