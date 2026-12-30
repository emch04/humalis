import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';

const corps = '    bouton "Valider" avec style "valider"';
const cibles = dessins(corps, '.valider{transition:transform 160ms ease-in 20ms, background-color .2s linear}.valider:hover{transform:scale(.97);background:red}');
it('chaque propriété conserve ses propres temps et sa courbe', () => {
  for (const [i, { texte }] of cibles.entries()) {
    expect(texte.includes(['PassageHumalis(', 'passageDessin((if', 'PassageDessin(element)'][i]!)).toBe(true);
    expect(texte.includes('"ec":[0.16,0.02,0.42,0,1,1]')).toBe(true);
    expect(texte.includes('"fo":[0.2,0,0,0,1,1]')).toBe(true);
  }
});
it('les listes courtes se répètent et une durée nulle annule la précédente', () => {
  const css = '.valider{transition-property:opacity,color,transform;transition-duration:.3s,0s;transition-delay:-50ms;transition-timing-function:ease-out}.valider:focus{opacity:.5}';
  for (const { texte } of dessins(corps, css)) {
    expect(texte.includes('"op":[0.3,-0.05,0,0,0.58,1]')).toBe(true);
    expect(texte.includes('"ec":[0.3,-0.05,0,0,0.58,1]')).toBe(true);
    expect(texte.includes('"c":[0,-0.05')).toBe(false);
  }
});
verifierDessin(cibles);
