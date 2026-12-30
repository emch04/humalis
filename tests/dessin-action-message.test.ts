import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';

const corps = `    bouton "Retirer"
    quand l'utilisateur clique sur "Retirer" :
        afficher "Retiré" avec action "Annuler" :
            afficher "Rétabli"`;
const cibles = dessins(corps, '.humalis-message-action{border:2px solid red;background:blue;padding:7px 13px}.humalis-message-erreur .humalis-message-action{padding:9px}');
it('la boîte et le texte du bouton ont le style de l’action pour les quatre genres', () => {
  for (const { texte } of cibles) {
    for (const genre of ['info','reussite','avertissement','erreur']) expect(texte.includes('message-' + genre + '-action')).toBe(true);
    expect(texte.includes('"pa":[7,13,7,13]')).toBe(true);
    expect(texte.includes('"pa":[9,9,9,9]')).toBe(true);
  }
});
it('sans règle dédiée aucune entrée supplémentaire', () => {
  for (const { texte } of dessins(corps, 'body{color:red}')) expect(texte.includes('message-info-action')).toBe(false);
});
verifierDessin(cibles);
