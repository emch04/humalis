import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { espacerEnFrancais } from '../src/ri/typographie.js';
import { programme } from './analyse/aide.js';

const FINE = ' ';
const INSECABLE = ' ';
const OPTIONS = { nom: 'b', adresse: 'https://b.cd', source: 'b.humalis' };
const application = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return application!;
};
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');

describe('les espaces insécables du français', () => {
  it('devant « ; : ? ! » et dans « », sans toucher aux adresses, aux heures ni au code', () => {
    expect(espacerEnFrancais('Bonjour !')).toBe(`Bonjour${FINE}!`);
    expect(espacerEnFrancais('Quoi? Vraiment?!')).toBe(`Quoi${FINE}? Vraiment${FINE}?!`);
    expect(espacerEnFrancais('Prix: 12 ; total : 20')).toBe(`Prix${INSECABLE}: 12${FINE}; total${INSECABLE}: 20`);
    expect(espacerEnFrancais('«Bonjour» et « au revoir »')).toBe(`«${FINE}Bonjour${FINE}» et «${FINE}au revoir${FINE}»`);
    expect(espacerEnFrancais('Ouvert à 9:30, ratio 1:2')).toBe('Ouvert à 9:30, ratio 1:2');
    expect(espacerEnFrancais('Voir https://exemple.fr/a?b=1&c=2 ou www.exemple.fr!')).toBe('Voir https://exemple.fr/a?b=1&c=2 ou www.exemple.fr!');
    expect(espacerEnFrancais('Écrire : mailto:contact@exemple.fr')).toBe(`Écrire${INSECABLE}: mailto:contact@exemple.fr`);
    expect(espacerEnFrancais('Déjà espacé !')).toBe(`Déjà espacé${FINE}!`);
  });

  it('dans les textes affichés de chaque cible : moteur, statique, Apple', () => {
    const source = programme('page "p" :', '>titre "Bonjour !"', '>variable nom = "Léa"', '>texte "Prix : 12 € ; merci {nom} !"', '>texte "Le code `a ; b` reste"', '>bouton "Envoyer ?"', '>quand l\'utilisateur clique sur "Envoyer ?" :', '>>afficher "Merci !"');
    const app = application(source);
    for (const [nom, sortie] of [
      ['moteur', tout(genererProjetMoteur(app, OPTIONS as never))],
      ['statique', tout(genererProjetStatique(app, OPTIONS as never))],
      
    ] as const) {
      expect(sortie, nom).toContain(`Bonjour${FINE}!`);
      expect(sortie, nom).toContain(`Merci${FINE}!`);
    }
    const apple = tout(genererProjetApple(app, OPTIONS as never).fichiers);
    // Les polices d'Apple dessinent l'espace fine presque sans largeur : une espace insécable ordinaire, à sa place.
    expect(apple).toContain(`Bonjour${INSECABLE}!`);
    expect(apple).toContain(`Merci${INSECABLE}!`);
    expect(apple).not.toContain(`Bonjour${FINE}!`);
    // L'application donnée ne change pas : une autre cible garde l'espace fine.
    expect(tout(genererProjetStatique(app, OPTIONS as never))).toContain(`Bonjour${FINE}!`);
  });

});
