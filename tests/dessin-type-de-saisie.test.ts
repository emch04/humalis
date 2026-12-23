import { describe, expect, it } from 'vitest';
import type { NoeudVue } from '../src/ri/types.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import { compiler } from '../src/compilateur.js';

// Pages dessinées : « input:not([type="checkbox"]) » vise les champs, pas les cases à cocher, comme dans un navigateur. La case
// recevait le fond et la hauteur des champs : une pastille grise derrière elle.
const vue = compiler('page "a" dessinee pour 1280 par 820 :\n    bloc avec style "f" :\n        champ email "Adresse"\n        champ mot de passe "Mot"\n        champ texte "Nom"\n        case a cocher "Accord"\n').application!.ecrans[0]!.vue;
const champs = ((vue.find((n) => n.type === 'bloc') as { corps: NoeudVue[] }).corps);
const vises = (selecteur: string, os: 'android' | 'ios' | 'windows') => {
  const exact = new CssExact([{ css: `${selecteur}{box-sizing:border-box;min-height:41px}` }], new Set());
  const lu = exact.resoudre(vue, { largeur: 1280, hauteur: 820 }, 'page', os as never);
  return champs.filter((n) => { const code = lu.de(n)?.code; const t = exact.table.find((x) => code?.endsWith(`.${x.nom}`)); return t?.json.includes('"hm":{"p":41}'); }).map((n) => (n as { saisie?: { sorte: string } }).saisie?.sorte ?? 'texte');
};

describe('la sorte de saisie dans un sélecteur', () => {
  it.each(['android', 'ios', 'windows'] as const)('%s', (os) => {
    expect(vises('.f input:not([type="checkbox"]):not([type="radio"])', os)).toEqual(['email', 'motDePasse', 'texte']);
    expect(vises('.f input[type="checkbox"]', os)).toEqual(['case']);
    expect(vises("input[type='password']", os)).toEqual(['motDePasse']);
    expect(vises('.f input', os)).toEqual(['email', 'motDePasse', 'texte', 'case']);
  });
});

describe('un champ sans couleur écrite, dans une page sombre', () => {
  // Noir sur noir sur une vraie tablette : le fond suivait le thème, pas le texte. Un navigateur l'écrit en blanc.
  const encre = (feuille: string, sombre: boolean) => {
    const exact = new CssExact([{ css: feuille }], new Set());
    const lu = exact.resoudre(vue, { largeur: 1280, hauteur: 820 }, 'page', 'android' as never, sombre);
    const code = lu.de(champs[1]!)?.code;
    return { c: JSON.parse(exact.table.find((x) => code?.endsWith(`.${x.nom}`))!.json).c, deux: exact.aDuSombre };
  };
  const THEME = ':root{--doux:#eeeeee} @media (prefers-color-scheme:dark){:root{--doux:#1c1c1e}} .f input{background:var(--doux)}';
  it('s\'écrit en blanc en sombre, en noir en clair', () => {
    expect(encre(THEME, true)).toEqual({ c: [1, 1, 1, 1], deux: true });
    expect(encre(THEME, false).c).toEqual([0, 0, 0, 1]);
  });
  it('la couleur du projet passe devant, et une page sans mode sombre n\'en gagne pas un', () => {
    expect(encre(`${THEME} .f input{color:#ff0000}`, true).c).toEqual([1, 0, 0, 1]);
    expect(encre('.f input{background:#eeeeee}', false).deux).toBe(false);
  });
});
