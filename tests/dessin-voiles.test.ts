import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';

const corps = `    bouton "Retirer"
    quand l'utilisateur clique sur "Retirer" :
        confirmer "Retirer ?" avec oui "Oui" et non "Non" :
            afficher "Retiré"
    fenetre "Détails" avec nom "details" :
        texte "Contenu"`;
const cibles = dessins(corps, 'dialog.humalis-question::backdrop{background:linear-gradient(red,blue);backdrop-filter:blur(7px)}dialog.humalis-fenetre::backdrop{background-color:#16161644}');
it('le voile de confirmation porte ses propres couches et son flou', () => {
  for (const { texte } of cibles) {
    expect(texte.includes('question-voile')).toBe(true);
    expect(texte.includes('"bl":7')).toBe(true);
  }
});
it('sans voile personnalisé la confirmation conserve son fond', () => {
  for (const { texte } of dessins(corps, 'body{color:red}')) expect(texte.includes('question-voile')).toBe(false);
});
verifierDessin(cibles);
