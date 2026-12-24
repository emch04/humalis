import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RETOUCHES_JS } from '../src/cibles/commun/retouches-js.js';

/** Ce qu'un envoi « hors ligne » a changé à l'écran, retrouvé puis reposé sur les réponses gardées. Les quatre moteurs (web, Apple, Android, Windows) jouent ces mêmes cas. */
const { formes, cas } = JSON.parse(readFileSync(new URL('./donnees/retouches.json', import.meta.url), 'utf8'));
const { differences, poserRetouches } = new Function('FORMES', `${RETOUCHES_JS}\nreturn { differences, poserRetouches };`)(formes) as {
  differences: (forme: unknown, avant: unknown, apres: unknown, lecture: { cle: string; chemin: string[] } | undefined) => unknown[];
  poserRetouches: (forme: unknown, valeur: unknown, cle: string, retouches: unknown[]) => unknown;
};

describe('les retouches de l’écran', () => {
  it.each(cas as any[])('$nom', (c) => {
    const avant = JSON.stringify([c.avant, c.apres]);
    expect(differences(c.forme, c.avant, c.apres, { cle: 'lecture', chemin: c.chemin ?? [] })).toEqual(c.retouches);
    expect(JSON.stringify([c.avant, c.apres])).toBe(avant);
    for (const p of c.poser) {
      const lue = JSON.stringify(p.valeur);
      expect(poserRetouches(p.forme, p.valeur, p.cle, [...c.retouches, ...(c.ensuite ?? [])])).toEqual(p.rend);
      expect(JSON.stringify(p.valeur), 'la réponse gardée ne change pas').toBe(lue);
    }
  });
  it('une fiche sans identifiant dont on ne sait pas d’où elle vient : rien à retenir', () => {
    expect(differences('compteur', { nonLues: 3 }, { nonLues: 2 }, undefined)).toEqual([]);
  });
});
