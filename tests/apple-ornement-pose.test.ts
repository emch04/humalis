/** « ::before » en « position: fixed » ou « sticky » : il garde sa place dans l'écran quand la page défile, comme un élément ordinaire. */
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const page = (css: string) => String(genererProjetApple(compiler('utiliser style "./p.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    bloc avec style "vue" :\n        texte "Bonjour"\n').application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) } as never).fichiers.get('Essai/Pages/PageAccueil.swift'));

it('un bandeau posé dans l’écran suit l’écran, pas la page', () => {
  expect(page('.vue::before { content:""; position:fixed; z-index:9; top:0; left:0; right:0; height:20px; background:#c00; }')).toMatch(/\{ EmptyView\(\) \}\.itemHumalis\([^\n]*\)\.modifier\(ColleHumalis\(/);
  expect(page('.vue::before { content:""; position:absolute; top:0; left:0; right:0; height:20px; background:#c00; }')).not.toContain('ColleHumalis');
});
