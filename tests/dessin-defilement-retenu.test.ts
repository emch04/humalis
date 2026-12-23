/** « overscroll-behavior: contain » : une zone arrivée au bout de son défilement ne fait pas bouger la page derrière elle. */
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const produire = (g: unknown, css: string) => {
  const { application, diagnostics } = compiler(`utiliser style "./p.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    bloc avec style "menu" :
        pour chaque nom dans ["un", "deux"] :
            texte nom
`);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return [...(g as (...a: unknown[]) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) }).fichiers.values()].map(String).join('\n');
};
const RETENU = /\\?"rd\\?":true/;

describe('le défilement retenu dans sa zone', () => {
  it('Android : « contain » et « none » retiennent, « auto » laisse passer', () => {
    for (const mot of ['contain', 'none', 'auto contain']) expect(produire(genererProjetAndroid, `.menu { height:200px; overflow-y:auto; overscroll-behavior:${mot}; }`)).toMatch(RETENU);
    expect(produire(genererProjetAndroid, '.menu { height:200px; overflow-y:auto; overscroll-behavior-y:contain; }')).toMatch(RETENU);
    for (const css of ['overflow-y:auto;', 'overflow-y:auto; overscroll-behavior:auto;', 'overflow-y:auto; overscroll-behavior-x:contain;', 'overflow-y:auto; overscroll-behavior:contain; overscroll-behavior:auto;'])
      expect(produire(genererProjetAndroid, `.menu { height:200px; ${css} }`)).not.toMatch(RETENU);
  });
  it('iPhone : le système retient déjà, le style n’en dit rien', () => {
    expect(produire(genererProjetApple, '.menu { height:200px; overflow-y:auto; overscroll-behavior:contain; }')).not.toMatch(RETENU);
  });
});
