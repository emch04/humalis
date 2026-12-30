import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';

const corps = '    choix "Transport" parmi ["Train", "Bus"]';
const cibles = dessins(corps, '.humalis-choix{display:flex;gap:12px;padding:12px}.humalis-choix label{font-size:23px}.humalis-choix legend{color:red}.humalis-choix input[type="radio"]{accent-color:#e23145}.humalis-choix input:checked{accent-color:blue}');
it('la légende, les libellés et les radios gardent leur style', () => {
  for (const { texte } of cibles) {
    expect(texte.includes('"t":23')).toBe(true);
    expect(texte.includes('"aa":[0.886,0.192,0.271,1]')).toBe(true);
    expect(texte.includes('"aa":[0,0,1,1]'), texte.match(/"aa":\[[^\]]+\]/g)?.join(' ')).toBe(true);
    expect(texte.includes('ChoixDessine')).toBe(true);
  }
});
it('sans CSS de choix aucun composant supplémentaire', () => {
  for (const { texte } of dessins(corps, 'body{color:red}')) expect(texte.includes('ChoixDessine')).toBe(false);
});
verifierDessin(cibles);
