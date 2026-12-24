import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { pourLaCible } from '../src/ri/plateforme.js';

import { programme } from './analyse/aide.js';

/** « pour chaque o dans compte.profil.equipes : changer o.nom par … » : la liste est dans une fiche qui commence à rien. Apple le refusait. */
const source = programme(
  'source "api" :', '>adresse "https://api.exemple.fr"', '>donnee equipe :', '>>nom : texte', '>donnee profil :', '>>equipes : liste de equipe', '>donnee dossier :', '>>profil : profil', '>route "profil" :', '>>lire un dossier', '',
  'variable compte = rien avec partagee', '', 'page "a" :', '>titre "A"', '>quand la page se charge :', '>>envoyer requete vers "profil" de la source "api" dans compte',
  '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', ">>si compte n'est pas rien :", '>>>pour chaque o dans compte.profil.equipes :', '>>>>si o.id est egal a "2" :', '>>>>>changer o.nom par "Sud"',
);
describe('changer une fiche dans une liste elle-même dans une fiche', () => {
  const application = pourLaCible(compiler(source).application!, 'apple');
  it('le projet Apple s’écrit', () => {
    const { fichiers, diagnostics } = genererProjetApple(application, { nom: 'Essai', source: 'a.humalis' } as never) as unknown as { fichiers: Map<string, string>; diagnostics: { gravite: string; message: string }[] };
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    expect([...fichiers.values()].join('\n')).toMatch(/changerElementHumalis\(&/);
  });
});

