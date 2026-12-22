import { describe, it, expect } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';

/** « :has(> x) » et « :has(x) » dans une page dessinée : la règle ne vaut que si l'enfant convient. */
const bloc = (classes: string[], corps: NoeudVue[] = []): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: 1 }) as NoeudVue;
const taille = (css: string) => {
  const petit = bloc(['petit']);
  const enfant = bloc(['enfant'], [petit]);
  const parent = bloc(['parent'], [enfant]);
  const exact = new CssExact([{ css: `.parent{font-size:20px} ${css}` }], new Set());
  const code = exact.resoudre([parent], { largeur: 402, hauteur: 874 }).de(parent)!.code;
  const table = new Map([...exact.swift().matchAll(/static let (s\d+) = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => [m[1], JSON.parse(m[2])]));
  return table.get(/StylesDessines\.(s\d+)/.exec(code)![1]).t;
};

describe(':has dans une page dessinée', () => {
  it('« > x » : un enfant direct qui convient', () => {
    expect(taille('.parent:has(> .enfant){font-size:30px}')).toBe(30);
    expect(taille('.parent:has(> .autre){font-size:0}')).toBe(20);
    expect(taille('.parent:has(> div.autre){font-size:0}')).toBe(20);
  });
  it('« > x » ne regarde pas les petits-enfants', () => {
    expect(taille('.parent:has(> .petit){font-size:0}')).toBe(20);
  });
  it('« x » : un descendant, à n’importe quelle profondeur', () => {
    expect(taille('.parent:has(.petit){font-size:30px}')).toBe(30);
    expect(taille('.parent:has(.autre){font-size:0}')).toBe(20);
  });
  it('une liste : l’un ou l’autre', () => {
    expect(taille('.parent:has(.autre, > .enfant){font-size:30px}')).toBe(30);
    expect(taille('.parent:has(.autre, .rien){font-size:0}')).toBe(20);
  });
  it('un argument illisible écarte la règle au lieu de la donner à tous', () => {
    expect(taille('.parent:has(.enfant .petit){font-size:0}')).toBe(20);
    expect(taille('.parent:has(> :nth-child(2)){font-size:0}')).toBe(20);
    expect(taille('.parent:not(:nth-child(2 of .x)){font-size:0}')).toBe(20);
  });
  it('au repos, aucun élément n’a d’attribut ni d’état : « :has » n’y trouve rien, « :not » est vrai', () => {
    expect(taille('.parent:has(> [data-x]){font-size:0}')).toBe(20);
    expect(taille('.parent:has(.enfant:focus-visible){font-size:0}')).toBe(20);
    expect(taille('.parent:has([data-x], > .enfant){font-size:30px}')).toBe(30);
    expect(taille('.parent:not([data-theme="clair"]){font-size:30px}')).toBe(30);
    expect(taille('.parent:not(:hover){font-size:30px}')).toBe(30);
    expect(taille('.parent:not(.parent:hover){font-size:30px}')).toBe(30);
    expect(taille('.parent[data-x]{font-size:0}')).toBe(20);
    expect(taille('.parent:hover{font-size:0}')).toBe(20);
  });
});
