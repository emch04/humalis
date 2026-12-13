import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * Les pages du site qui s'ouvrent sur un décor montrent le code de ce décor. La fenêtre ne doit jamais
 * montrer autre chose que la vraie scène de la page : chaque ligne y est recopiée mot pour mot.
 */
const site = (chemin: string) => fileURLToPath(new URL(`../site-public/${chemin}`, import.meta.url));
const lignes = (page: string) => readFileSync(site(`pages/${page}.humalis`), 'utf8').split('\n');
const marge = (ligne: string) => ligne.length - ligne.trimStart().length;

/** Les lignes d'un bloc, sans celle qui l'ouvre. */
const corps = (toutes: string[], debut: number) => {
  const fin = toutes.findIndex((l, i) => i > debut && l.trim() !== '' && marge(l) <= marge(toutes[debut]!));
  return toutes.slice(debut + 1, fin === -1 ? undefined : fin);
};

describe('le code des décors du site', () => {
  for (const page of ['accueil', 'pourquoi', 'exemples', 'bancs']) {
    it(`la page « ${page} » montre le vrai code de sa scène`, () => {
      const toutes = lignes(page);
      const debut = toutes.findIndex((l) => l.trim().startsWith('scene 3d "'));
      const scene = [toutes[debut]!, ...corps(toutes, debut)].map((l) => l.trim());
      const fenetre = toutes.findIndex((l) => l.includes('style "decor-code"'));
      const code = toutes.findIndex((l, i) => i > fenetre && l.trim().startsWith('code humalis'));
      const montrees = corps(toutes, code).map((l) => l.trim()).filter(Boolean);
      expect(montrees.length).toBeGreaterThan(3);
      expect(montrees.filter((l) => !scene.includes(l))).toEqual([]);
    });
  }

  it('chaque image des décors existe', () => {
    const citees = ['accueil', 'pourquoi', 'exemples', 'bancs', 'installer', 'introuvable']
      .flatMap((page) => [...lignes(page).join('\n').matchAll(/"\.\/(scene\/[^"]+)"/g)].map((m) => m[1]!));
    expect(citees.length).toBeGreaterThan(20);
    expect([...new Set(citees)].filter((f) => !existsSync(site(f)))).toEqual([]);
  });
});

describe('la documentation du site', () => {
  it('ne montre jamais un accent grave ni un astérisque du Markdown', () => {
    const page = readFileSync(site('pages/documentation.humalis'), 'utf8').split('\n');
    expect(page.filter((l) => /\{accent "[^"`]*`/.test(l) || /^\s*texte "[^`]*\*\*/.test(l)).slice(0, 5)).toEqual([]);
  });
});
