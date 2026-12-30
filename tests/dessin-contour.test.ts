import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';

const corps = '    bloc avec style "cadre" :\n        bouton "Lire"\n        champ "Nom"';
const cibles = dessins(corps, '.cadre:focus-within{color:blue}button:focus{color:red}button:focus-visible,input:focus-visible{outline:3px solid #ee4411;outline-offset:2px}');
it('le focus du descendant se distingue du focus direct et du focus visible', () => {
  for (const { texte } of cibles) {
    for (const etat of ['focus', 'focusVisible', 'focusDedans']) expect(new RegExp('etat[0-9]+\\.' + etat + '\\b').test(texte), etat).toBe(true);
    expect(texte.includes('"anneau":[3,2,0.933,0.267,0.067,1]')).toBe(true);
  }
});
it('un contour invisible ne remplace jamais celui du système', () => {
  for (const { texte } of dessins(corps, 'button:focus{outline:none}')) expect(texte.includes('"anneau":')).toBe(false);
});
verifierDessin(cibles);
