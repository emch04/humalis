// Le code montré dans une page (« code humalis : ») a les mêmes couleurs que dans les éditeurs : tous les mots du langage, à
// leur place, et jamais un nom choisi par l'auteur.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { colorerCodeHumalis } from '../src/cibles/commun/colorerCode.js';

const mots = (code: string) => [...colorerCodeHumalis(code, 'humalis').matchAll(/<span class="humalis-code-mot">([^<]*)<\/span>/g)].map((m) => m[1]);

describe('la couleur du code montré dans une page', () => {
  it.each([
    ['scene 3d "aube" de 1600 par 900 avec description "L" :', ['scene', 'par', 'avec', 'description']],
    ['    modeles "sapin.glb" selon foret', ['modeles']],
    ['    lumiere du soleil venant de 0, 1, 0', ['lumiere']],
    ['route "/ventes" :', ['route']],
    ['donnée produit :', ['donnée']],
    ['    texte "Bonjour" avec couleur rouge et taille grande', ['texte', 'avec', 'couleur', 'et', 'taille']],
  ])('%s', (ligne, attendus) => expect(mots(ligne)).toEqual(attendus));

  it.each(['    couleur = 3', '    route += 1', '    plan.ouvrir(2)', '    plan(3)', '    sequence : nombre', '    Carte avec nom "x"', '    Fiche'])('un nom reste un nom : %s', (ligne) => {
    expect(mots(ligne)[0]).not.toBe(/[\p{L}]+/u.exec(ligne)![0]);
  });

  it('le texte du code ne change jamais, et les exemples du guide ont une couleur en tête de ligne', () => {
    const blocs = [...readFileSync('docs/guide.md', 'utf8').matchAll(/```humalis\n([\s\S]*?)```/g)].map((m) => m[1]!);
    let lignes = 0, sans = 0;
    for (const bloc of blocs) {
      const rendu = colorerCodeHumalis(bloc, 'humalis');
      expect(rendu.replace(/<[^>]*>/g, '').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&')).toBe(bloc);
      for (const l of rendu.split('\n')) {
        if (!/^\s*(?:<span class="humalis-code-mot">)?\p{L}/u.test(l)) continue;
        lignes++;
        if (!/^\s*<span class="humalis-code-mot">/.test(l)) sans++;
      }
    }
    expect(lignes).toBeGreaterThan(2000);
    // Le reste commence par un nom (« total = 3 », « prix : nombre ») ou un bloc que le lexer ne lit pas seul.
    expect(sans / lignes).toBeLessThan(0.2);
  });
});
