import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

/** Les adresses de vite.config.js, lues comme le ferait la construction du site. */
function adressesDe(adresse: string) {
  const { application } = compiler(`page "accueil" a l'adresse "/" :\n    titre "A"\n\npage "autre" a l'adresse "${adresse}" :\n    titre "B"\n`);
  const config = genererProjetMoteur(application!, { nom: 'x', source: 'x.humalis' }).get('vite.config.js')!;
  const contexte: Record<string, unknown> = {};
  vm.runInNewContext(`${/const adresses = \[[\s\S]*?\n\];/.exec(config)![0].replace('const adresses', 'globalThis.adresses')}`, contexte);
  return { contexte, sert: (url: string) => (contexte.adresses as [RegExp, string][]).find(([motif]) => motif.test(url))?.[1] };
}

describe('vite.config.js : l’adresse d’une page ne devient jamais du code', () => {
  it('une adresse qui ferme l’expression n’exécute rien', () => {
    const { contexte } = adressesDe('/x\\/,0],[0,`+(globalThis.intrus=1)],//z');
    expect(contexte.intrus).toBeUndefined();
  });
  it('les adresses ordinaires sont servies, un point n’est qu’un point', () => {
    expect(adressesDe('/panier').sert('/panier/')).toBe('/panier/index.html');
    const { sert } = adressesDe('/a.propos');
    expect([sert('/a.propos'), sert('/aXpropos')]).toEqual(['/a.propos/index.html', undefined]);
  });
});
