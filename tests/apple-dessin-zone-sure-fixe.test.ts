import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Un bouton posé en haut de l'écran (« position: fixed ; top: max(24px, env(safe-area-inset-top)) ») faisait passer toute la page
 * sous la barre d'état de l'iPhone : les titres, qui n'en tiennent pas compte, s'y cachaient. Seule une lecture qui sert à la page
 * (un remplissage, une marge, une hauteur) la fait passer dessous ; le placement d'un élément non, comme dans Safari sans
 * « viewport-fit=cover », où cette valeur vaut 0.
 */
const SOURCE = programme('utiliser style "./p.css"', '', 'page "accueil" dessinee pour 390 par 800 :', '>titre "Problèmes"', '>bloc avec style "compte" :', '>>texte "E"');
const ios = (css: string) => {
  const { fichiers } = genererProjetApple(compiler(SOURCE).application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', css]]) });
  return String(fichiers.get('Essai/Pages/PageAccueil.swift')).split('#else')[1]!;
};

describe('Apple, page dessinée : la zone sûre du haut', () => {
  it('lue pour placer un élément fixe : la page reste sous la barre d’état', () => {
    expect(ios('.compte { position:fixed; top:max(24px,env(safe-area-inset-top)); right:16px; }')).not.toContain('pleinEcran: true');
    expect(ios('.compte { position:fixed; inset:env(safe-area-inset-top) 0 auto; }')).not.toContain('pleinEcran: true');
  });
  it('lue par la page elle-même : elle passe dessous, comme avant', () => {
    expect(ios('.humalis-page { padding-top:env(safe-area-inset-top); }')).toContain('pleinEcran: true');
    expect(ios('.compte { position:fixed; top:0; padding-top:max(12px,env(safe-area-inset-top)); }')).toContain('pleinEcran: true');
  });
});
