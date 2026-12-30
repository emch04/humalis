import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';

const corps = '    bouton "Valider" avec style "valider"\n    bouton "Retour"';
const cibles = dessins(corps, '.valider:hover{color:red}.valider:active{transform:scale(.973);background:#765432;box-shadow:0 0 7px blue}');
it('l’appui se combine avec le survol et remplace la baisse d’opacité', () => {
  for (const { texte } of cibles) {
    expect(/etat\d+\.appui/.test(texte)).toBe(true);
    expect(texte.includes('0.973')).toBe(true);
    expect(texte.includes('appuiCss')).toBe(true);
  }
});
it('sans règle d’appui le bouton garde son rendu', () => {
  for (const { texte } of dessins(corps, '.valider:hover{color:red}')) expect(texte.includes('appuiCss')).toBe(false);
});
verifierDessin(cibles);
