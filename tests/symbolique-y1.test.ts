/**
 * Essais de la Zone 7, étape Y1 :
 * - type `formule`, déclaration `symbole x` / `symbole x, y, t`, fonctions typées `formule` ;
 * - propagation exacte `(1 / 3) * x`, `0,5 * x`, `racine de 2 * x`, `sinus de (pi / 6) * x` ;
 * - constantes exactes (`pi`, `infini`, `constante e`, `exponentielle de 1`) ;
 * - `lire formule` (littéral validé à la compilation + dynamique rattrapé par `essayer … si erreur`) ;
 * - affichage texte et `en latex de` identiques entre Node (WASM) et C (natif) ;
 * - erreurs en français avec la ligne (codes HUM-4300+) et refus sur cibles interdites (`statique`, `carte`, `godot`, `ros2`).
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierSymboliquePourLaCible } from '../src/cibles/symbolique-refus.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { executerNodeEtC } from './outils-symbolique.js';

describe('Zone 7 — Y1 : type formule, symbole, lire formule, constantes, propagation exacte, LaTeX', () => {
  it('construit des formules exactes en Humalis pur (propagation rationnelle) en Node et en C', () => {
    const source = `
programme :
    symbole x, y
    variable f = puissance de x par 3 - 3 * x + 1
    variable g = (1 / 3) * x
    variable h = 0,5 * x + 0,25 * y
    variable k = (1 / 3) * puissance de x par 3 + sinus de x
    variable r = racine de 2 * x
    variable p = sinus de (pi / 6) * x
    variable ce = constante e + infini * 0
    variable num = 1 / 3
    afficher "f={f}"
    afficher "g={g}"
    afficher "h={h}"
    afficher "k={k}"
    afficher "r={r}"
    afficher "p={p}"
    afficher "e={constante e}"
    afficher "inf={infini}"
    afficher "latex_g={en latex de g}"
    afficher "latex_f={en latex de f}"
    afficher "liste={joindre [g, f] avec ", "}"
    variable num_ok = num est superieur a 0,33
    afficher "num_ok={num_ok}"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);

    const lignes = node.stdout.trim().split('\n');
    const carte = Object.fromEntries(lignes.map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1)];
    }));

    expect(carte.g).toBe('(1/3)*x');
    expect(carte.g).not.toContain('0.333');
    expect(carte.h).toContain('(1/2)*x');
    expect(carte.h).toContain('(1/4)*y');
    expect(carte.k).toContain('(1/3)*x^3');
    expect(carte.k).toContain('sin(x)');
    expect(carte.r).toContain('sqrt(2)');
    expect(carte.p).toBe('(1/2)*x');
    expect(carte.e).toBe('e');
    expect(carte.inf).toBe('infini');
    expect(carte.latex_g).toBe('\\frac{x}{3}');
    expect(carte.latex_f).toContain('x^3');
    expect(carte.liste).toContain('(1/3)*x, ');
    expect(carte.num_ok).toBe('vrai');
  });

  it('supporte lire formule (littéral et dynamique) et rattrape les erreurs avec essayer … si erreur', () => {
    const source = `
programme :
    variable f = lire formule "x^3 - 3*x + 1"
    variable g = lire formule "sin(x)^2 + cos(x)^2"
    variable h = lire formule "e^x + ln(x) + racine(x) + abs(x)"
    afficher "f={f}"
    afficher "latex_f={en latex de f}"
    afficher "g={g}"
    afficher "h={h}"

    variable saisie = "x^2 + (3*x"
    essayer :
        variable mauvais = lire formule saisie
        afficher mauvais
    si erreur :
        afficher "capture=oui"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);
    expect(node.stdout).toContain('capture=oui');
    expect(node.stdout).toContain('sin(x)^2');
    expect(node.stdout).toContain('ln(x)');
    expect(node.stdout).toContain('sqrt(x)');
    expect(node.stdout).toContain('abs(x)');
  });

  it('accepte formule et liste de formules comme types de fonctions et variables', () => {
    const source = `
fonction carre_plus_un avec expr (formule) rend formule :
    rendre puissance de expr par 2 + 1

programme :
    symbole x
    variable f (formule) = 1 / 3
    variable c = carre_plus_un(x)
    variable liste (liste de formules) = [f, c]
    afficher "{f} | {c} | {joindre liste avec "; "}"
`;
    const { node, c } = executerNodeEtC(source);
    expect(node.statut, node.stderr).toBe(0);
    expect(c.statut, c.stderr).toBe(0);
    expect(c.stdout).toBe(node.stdout);
    expect(node.stdout.trim()).toBe('1/3 | 1 + x^2 | 1/3; 1 + x^2');
  });

  it('signale les erreurs de compilation en français avec la ligne et des codes HUM-4300+', () => {
    const cas: { source: string; ligne: number; motif: RegExp }[] = [
      { source: 'programme :\n    variable f = lire formule "x^2 + (3*x"\n    afficher f\n', ligne: 2, motif: /parenthèse fermante/ },
      { source: 'programme :\n    variable f = lire formule "foo(x)"\n    afficher f\n', ligne: 2, motif: /fonction inconnue/ },
      { source: 'programme :\n    variable f = lire formule "2**3"\n    afficher f\n', ligne: 2, motif: /\^/ },
      { source: 'programme :\n    variable f = lire formule "1 / 0"\n    afficher f\n', ligne: 2, motif: /division par zéro/ },
      { source: 'programme :\n    symbole x, x\n    afficher x\n', ligne: 2, motif: /deux fois/ },
      { source: 'programme :\n    symbole x\n    variable f = x + "abc"\n    afficher f\n', ligne: 3, motif: /impossible de combiner une formule/ },
      { source: 'programme :\n    symbole x\n    variable f = x / 0\n    afficher f\n', ligne: 3, motif: /division par zéro dans une formule/ },
      { source: 'programme :\n    variable s = en latex de "bonjour"\n    afficher s\n', ligne: 2, motif: /en latex de/ },
    ];
    for (const c of cas) {
      const res = compiler(c.source);
      const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
      expect(erreurs.length, `aurait dû échouer : ${c.source}`).toBeGreaterThan(0);
      const diag = erreurs[0]!;
      expect(diag.ligne).toBe(c.ligne);
      expect(diag.message).toMatch(c.motif);
      const code = codeDuMessage(diag.message);
      expect(code, `code HUM attendu pour ${diag.message}`).toMatch(/^HUM-43\d\d$/);
    }
  });

  it('refuse le calcul symbolique sur site statique, carte, godot, ros2 et provisoirement web/serveur', () => {
    const { application } = compiler(`
programme :
    symbole x
    afficher x + 1
`);
    expect(verifierSymboliquePourLaCible(application, 'programme')).toEqual([]);
    expect(verifierSymboliquePourLaCible(application, 'c')).toEqual([]);

    for (const cible of ['statique', 'carte', 'godot', 'ros2']) {
      const diags = verifierSymboliquePourLaCible(application, cible);
      expect(diags.length, cible).toBeGreaterThan(0);
      expect(diags[0]!.message).toContain("n'est pas disponible");
    }
    for (const cible of ['web', 'serveur', 'desktop', 'apple', 'android', 'windows']) {
      const diags = verifierSymboliquePourLaCible(application, cible);
      expect(diags.length, cible).toBeGreaterThan(0);
      expect(diags[0]!.message).toContain('une étape suivante');
    }
  });
});
