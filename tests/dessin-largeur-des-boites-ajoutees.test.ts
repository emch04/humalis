import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

/** Le bouton radio, sa version cochée et l'option cochée n'existent que pendant le calcul : leur « @media » comptait pour rien. */
const styles = (generer: unknown, corps: string, css: string) => {
  const { application, diagnostics } = compiler(`utiliser style "./e.css"\n\npage "accueil" en pleine fenetre dessinee pour 1280 par 820 :\n${corps}`);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const { fichiers } = (generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) });
  return [...fichiers].filter(([c, t]) => /\.(swift|kt|cs)$/.test(c) && typeof t === 'string').map(([, t]) => String(t)).join('\n').replace(/\\"/g, '"').replace(/""/g, '"');
};
describe.each([['Apple', genererProjetApple], ['Android', genererProjetAndroid], ['Windows', genererProjetWindows]] as const)('%s', (nom, generer) => {
  it('un bouton radio coché suit sa règle de largeur, comme un bouton ordinaire', () => {
    expect(styles(generer, '    choix "Taille" parmi ["S", "M"]\n', '@media (min-width:701px){input[type="radio"]:checked{border:5px solid #ff0000}}')).toMatch(/\[5,\[1,0,0,1\]\]/);
    expect(styles(generer, '    bouton "B"\n', '@media (min-width:701px){button{border:5px solid #ff0000}}')).toMatch(/\[5,\[1,0,0,1\]\]/);
  });
  // Mac et iPhone gardent le menu du système.
  it.skipIf(nom === 'Apple')('une option cochée aussi', () => {
    expect(styles(generer, '    liste deroulante "Taille" parmi ["S", "M"]\n', '@media (max-width:700px){option:checked{background:#00ff00}}')).toMatch(/\[0,1,0,1\]/);
  });
});
