import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { analyser } from '../src/lexer/lexer.js';
import { formaterSource } from '../src/outils/formatage.js';

/** Entre crochets ou entre parenthèses, une valeur continue sur les lignes suivantes, plus décalées que la première. */
const sansLignes = (v: unknown) => JSON.parse(JSON.stringify(v, (cle, x) => (/^(ligne|colonne|source)/i.test(cle) ? undefined : x)));
const app = (corps: string) => {
  const r = compiler(`programme :\n${corps}`);
  return { erreurs: r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`), programme: sansLignes(r.application?.programme ?? null) };
};
const memeChose = (long: string, court: string) => {
  const [a, b] = [app(long), app(court)];
  expect(b.erreurs).toEqual([]);
  expect(a.erreurs).toEqual([]);
  expect(a.programme).toEqual(b.programme);
};

describe('une valeur sur plusieurs lignes', () => {
  it('une liste, avec la fermeture au niveau de départ, des lignes vides et des commentaires', () => {
    memeChose(`    variable l = [
        "Maths",      # la première
        "Français",

        # une autre
        "Sciences"
    ]
    afficher nombre de l
`, '    variable l = ["Maths", "Français", "Sciences"]\n    afficher nombre de l\n');
  });

  it('une liste de listes, de fiches, et un calcul entre parenthèses', () => {
    memeChose(`    variable g = [
        [1, 2],
        [
            3,
            4
        ]
    ]
    variable f = [
        fiche avec nom "a" et n 1,
        fiche avec nom "b"
            et n 2]
    calcul t = (nombre de g
        + nombre de f
        + 1)
    afficher t
`, '    variable g = [[1, 2], [3, 4]]\n    variable f = [fiche avec nom "a" et n 1, fiche avec nom "b" et n 2]\n    calcul t = (nombre de g + nombre de f + 1)\n    afficher t\n');
  });

  it('le bloc qui suit garde son indentation', () => {
    memeChose(`    pour chaque m dans [
        "a",
        "b"
    ] :
        si (m est "a"
            ou m est "b") :
            afficher m
        afficher "fin"
`, '    pour chaque m dans ["a", "b"] :\n        si (m est "a" ou m est "b") :\n            afficher m\n        afficher "fin"\n');
  });

  it('le décalage des lignes de suite est libre, et chaque mot garde sa ligne', () => {
    const jetons = analyser('variable l = [\n   "a",\n      "b"]\nvariable x = 1\n');
    expect(jetons.filter((t) => t.type === 'CHAINE').map((t) => t.ligne)).toEqual([2, 3]);
    expect(jetons.filter((t) => t.type === 'FIN_LIGNE').map((t) => t.ligne)).toEqual([3, 4]);
    expect(jetons.some((t) => t.type === 'INDENT' || t.type === 'DEDENT')).toBe(false);
  });

  it('un crochet oublié se dit à sa ligne, sans avaler la suite du programme', () => {
    const r = app('    variable l = [1, 2\n    afficher nombre de l\n    afficher "fin"\n');
    expect(r.erreurs).toHaveLength(1);
    expect(r.erreurs[0]).toMatch(/^2 : /);
    const bloc = app('    variable prix = 1\n    si (prix est 1 :\n        afficher prix\n    afficher "fin"\n');
    expect(bloc.erreurs).toHaveLength(1);
    expect(bloc.erreurs[0]).toMatch(/^3 : /);
  });

  it('une virgule oubliée, ou de trop, se dit à sa ligne', () => {
    expect(app('    variable l = [\n        "a"\n        "b"\n    ]\n').erreurs.join()).toMatch(/^4 : .*virgule/);
    expect(app('    variable l = [\n        "a",\n        "b",\n    ]\n').erreurs.join()).toMatch(/^4 : .*virgule/);
  });

  it('la mise en forme garde les lignes de suite', () => {
    const source = 'programme :\n    variable l = [\n      "a",\n            "b"\n    ]\n    afficher nombre de l\n';
    expect(formaterSource(source)).toBe(source);
  });
});
