import { describe, expect, it } from 'vitest';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Le coût de « :has(…) » qui suit les conditions : un élément ne reçoit que les branches qui peuvent changer ses propres
 * règles. Avant, tout élément visé par une règle à « :has » recevait jusqu'à quatre branches de la page (seize cas chacun) :
 * la compilation Apple d'une grande application ne finissait plus.
 */
const ZONES = Array.from({ length: 12 }, (_, i) => [`>>si etat${i} :`, `>>>texte "Avis ${i}" avec style "avis"`]).flat();
const TITRES = Array.from({ length: 40 }, (_, i) => `>texte "Titre ${i}" avec style "titre"`);
const SOURCE = programme('utiliser style "./page.css"', '', 'page "accueil" dessinee pour 390 par 800 :',
  ...Array.from({ length: 12 }, (_, i) => `>variable etat${i} = faux`), '>titre "Essai"',
  '>bloc avec style "zone" :', '>>texte "Dans la zone" avec style "titre"', ...ZONES, ...TITRES);
const CSS = '.titre { color:#000000; }\n.zone:has(.avis) .titre { color:#ff0000; }';

describe('« :has » et les conditions : seulement les branches utiles', () => {
  // Le nombre de styles calculés : chaque cas d'une condition en coûte un de plus par élément.
  const prototype = CssExact.prototype as unknown as { calculer: (...a: unknown[]) => unknown };
  const calculer = prototype.calculer;
  let calcules = 0;
  prototype.calculer = function (this: unknown, ...a: unknown[]) { calcules++; return calculer.apply(this, a); };
  const r = compiler(SOURCE);
  let page: string;
  try {
    page = String(genererProjetApple(r.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) }).fichiers.get('Essai/Pages/PageAccueil.swift'));
  } finally {
    prototype.calculer = calculer;
  }
  const ligneDe = (texte: string) => { const l = page.split('\n'); return l[l.findIndex((x) => x.includes(`Text(verbatim: "${texte}")`)) + 1]!; };

  it('peu de styles calculés : les titres hors de la zone n’ont qu’un cas (2 812 calculs avant, 412 après)', () => {
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(calcules).toBeLessThan(800);
  });

  it('un titre hors de la zone ne dépend d’aucune condition', () => {
    for (const i of [0, 17, 39]) expect(ligneDe(`Titre ${i}`)).not.toMatch(/etat\d+/);
  });

  it('le titre dans la zone suit les avis (quatre conditions au plus)', () => {
    expect(ligneDe('Dans la zone')).toMatch(/etat\d+/);
  });
});
