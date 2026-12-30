import { expect, it } from 'vitest';
import { dessins, verifierDessin } from './aide-gestes-natifs.js';

const corps = `    formulaire "saisie" :
        champ email "Adresse" avec obligatoire
        champ nombre "Nombre" avec minimum 2 et maximum 12
        champ texte long "Notes"
        bouton "Envoyer"
    quand le formulaire "saisie" est soumis :
        afficher "Reçu"`;
const cibles = dessins(corps, 'input:required{padding:9px}input:invalid{color:red}input:valid{color:blue}textarea{resize:vertical;min-height:80px;max-height:300px}textarea::selection{background:red;color:white}');
it('la saisie choisit sa couleur selon sa validité', () => {
  for (const { texte } of cibles) {
    expect(texte.includes('"pa":[9,9,9,9]')).toBe(true);
    expect(texte.includes('"c":[1,0,0,1]')).toBe(true);
    expect(texte.includes('"c":[0,0,1,1]')).toBe(true);
  }
});
it('la sélection et la poignée verticale restent locales au champ', () => {
  for (const { texte } of cibles) {
    expect(texte.includes('"choisiFond":[1,0,0,1]')).toBe(true);
    expect(texte.includes('"choisiTexte":[1,1,1,1]')).toBe(true);
    expect(texte.includes('"vertical":true')).toBe(true);
  }
});
verifierDessin(cibles);
