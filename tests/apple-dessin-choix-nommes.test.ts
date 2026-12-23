import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Une page aux nombreux paliers de largeur : le choix d'un style selon la largeur et le mode sombre a un nom dans la table, écrit
 * une fois. Écrit à chaque élément, il donnait des fichiers énormes et une compilation sans fin.
 */
const PALIERS = [320, 420, 620, 820, 960, 1100, 1240];
const CSS = `.carte{padding:4px}${PALIERS.map((l, i) => `@media (min-width:${l}px){.carte{padding:${8 + i}px}}`).join('')}.ligne{color:#111}.ligne:last-child{color:#222}@media (min-width:960px){.ligne:last-child{color:#333}}@media (prefers-color-scheme:dark){.carte{background:#000}}`;
const projet = (pleine: boolean) => {
  const r = compiler(programme('utiliser style "./page.css"', '', `page "accueil"${pleine ? ' en pleine fenetre' : ''} dessinee pour 1440 par 900 :`, '>titre "A"', '>variable noms = ["x", "y"]', '>bloc avec style "carte" :', '>>pour chaque n dans noms :', '>>>texte n avec style "ligne"'));
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const { fichiers } = genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) });
  return { page: String(fichiers.get('Essai/Pages/PageAccueil.swift')), dessin: String(fichiers.get('Essai/Humalis/Dessin.swift')) };
};

describe('Apple, page dessinée : les choix de style nommés', () => {
  const { page, dessin } = projet(true);
  it('un élément cite un nom ; la table dit à partir de quel palier vaut chaque style, en clair et en sombre', () => {
    expect(page).toMatch(/StylesDessines\.v\d+/);
    expect(page).not.toContain('varianteHumalis(');
    const choix = [...dessin.matchAll(/static var (v\d+): StyleHumalis \{ choixHumalis\(\[([\d, ]+)\], \[([s\d, ]+)\], \[([\d, ]+)\], \[([s\d, ]+)\]\) \}/g)];
    expect(choix.length).toBeGreaterThan(0);
    for (const [, , debuts, styles, debutsSombres, sombres] of choix) {
      expect(debuts!.split(',')[0]).toBe('0');
      expect(debuts!.split(',')).toHaveLength(styles!.split(',').length);
      expect(debutsSombres!.split(',')).toHaveLength(sombres!.split(',').length);
    }
    // Chaque nom cité est dans la table.
    for (const [, nom] of page.matchAll(/StylesDessines\.(v\d+)/g)) expect(dessin).toContain(`static var ${nom}:`);
  });
  it('dans une liste, la place de la ligne se lit sur place, jamais dans la table', () => {
    expect(page).toMatch(/rangHumalis\([^§]*StylesDessines/);
    expect(dessin.split('enum StylesDessines')[1]!.split('enum PlagesDessinees')[0]).not.toMatch(/rangHumalis|§/);
  });
  it('sur Mac, les paliers plus étroits que la plus petite fenêtre agrandie au double (720 / 2) ne sont pas écrits ; sur iPhone, tous', () => {
    const [ios, mac] = [...dessin.matchAll(/static let debuts: \[CGFloat\] = \[([^\]]*)\]/g)].map((m) => m[1]!.split(', ').map(Number));
    expect(ios).toEqual([0, 320, 420, 620, 820, 960, 1100, 1240]);
    expect(mac).toEqual([320, 420, 620, 820, 960, 1100, 1240]);
  });
});
