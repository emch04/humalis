import { describe, expect, it } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';

/**
 * Défaut 73 : « :is(.liste > h2, .liste > .projets-entete, .activite-entete) » ne gardait que ses choix simples ; un choix
 * avec un combinateur (« > », un espace) était écarté sans bruit. Le navigateur les accepte : chaque choix compte.
 */
const bloc = (classes: string[], corps: NoeudVue[] = []): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
const DESSIN = { largeur: 1440, hauteur: 900 };
const largeur = (exact: CssExact, vue: NoeudVue[], b: NoeudVue): number | undefined => {
  const code = exact.resoudreVariantes(vue, DESSIN, 'ios').de(b)?.code;
  if (!code) return undefined;
  const table = new Map([...exact.swift().matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2]!)]));
  return [...code.matchAll(/StylesDessines\.(s\d+)/g)].map((m) => table.get(m[1]!)?.la?.p).find((p) => p !== undefined);
};

describe(':is() et :where() avec des sélecteurs complexes', () => {
  it('chaque choix compte, combinateur compris ; un élément hors de la liste n’est pas pris', () => {
    const dedans = bloc(['projets-entete']);
    const dehors = bloc(['projets-entete']);
    const seul = bloc(['activite-entete']);
    const vue = [bloc(['liste'], [dedans]), dehors, seul];
    const exact = new CssExact([{ css: ':is(.liste > h2, .liste > .projets-entete, .activite-entete){width:56px}' }], new Set());
    expect(largeur(exact, vue, dedans)).toBe(56);
    expect(largeur(exact, vue, seul)).toBe(56);
    expect(largeur(exact, vue, dehors)).toBeUndefined();
  });

  it('dans une @media, et accroché à une classe du même élément', () => {
    const vise = bloc(['projets-entete', 'large']);
    const autre = bloc(['projets-entete']);
    const vue = [bloc(['liste'], [vise, autre])];
    const exact = new CssExact([{ css: '@media (max-width:700px){.large:is(.liste .projets-entete){width:12px}}' }], new Set());
    expect(largeur(exact, vue, vise)).toBe(12);
    expect(largeur(exact, vue, autre)).toBeUndefined();
  });

  it(':where() aussi, avec un descendant', () => {
    const vise = bloc(['titre']);
    const vue = [bloc(['carte'], [bloc([], [vise])])];
    const exact = new CssExact([{ css: ':where(.carte .titre, .rien){width:7px}' }], new Set());
    expect(largeur(exact, vue, vise)).toBe(7);
  });
});
