import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';

/**
 * Un message (« afficher erreur … ») donné pendant qu'une fenêtre est ouverte. La fenêtre est un dialog modal :
 * il passe au-dessus de toute la page et rend le reste inerte. La zone des messages, restée dans la page, était
 * cachée derrière lui : l'utilisateur croyait que rien ne se passait. Elle va maintenant dans la fenêtre ouverte,
 * et revient dans la page quand la fenêtre se ferme.
 */
const SOURCE = [
  'page "accueil" :',
  '    titre "Catalogue"',
  '    bouton "Ajouter"',
  '    quand l\'utilisateur clique sur "Ajouter" :',
  '        montrer "Nouvel article"',
  '    fenetre "Nouvel article" :',
  '        formulaire "article" :',
  '            champ "Nom"',
  '            bouton "Enregistrer"',
  '        quand le formulaire "article" est soumis :',
  '            afficher erreur "Indique le club."',
  '',
].join('\n');

const application = () => {
  const resultat = compiler(SOURCE);
  expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return resultat.application!;
};
const tout = (fichiers: Map<string, string>) => [...fichiers.values()].join('\n');

describe('les messages au-dessus d’une fenêtre ouverte', () => {
  it('statique : le message va dans la fenêtre modale ouverte, puis la zone revient dans la page', () => {
    const code = tout(genererProjetStatique(application(), { nom: 'a', source: 'a.humalis' }));
    expect(code).toContain('const zone = placerLesMessages();');
    expect(code).toContain("matches(':modal')");
    expect(code).toContain("addEventListener('close', placerLesMessages");
    // Le site statique redessine ses fenêtres après chaque événement : la zone, gardée, est replacée après le dessin.
    expect(code).toMatch(/humalis-fenetre-ouverte', ouvertes\.size > 0\);\n\s*\/\/[^\n]*\n\s*placerLesMessages\(\);/);
  });

  it('moteur : la même chose, avec le même code des messages, et après chaque ouverture de fenêtre', () => {
    const code = tout(genererProjetMoteur(application(), { nom: 'a', source: 'a.humalis' }));
    expect(code).toContain('const zone = placerLesMessages();');
    expect(code).toMatch(/compter\(\);\n\s*\/\/[^\n]*\n\s*placerLesMessages\(\);/);
    expect(code).toContain("matches(':modal')");
  });

  it('web (React) : la pile des messages passe dans la fenêtre ouverte par un portail', () => {
    const code = tout(genererProjetWeb(application(), { nom: 'a', adresse: 'https://exemple.test', source: 'a.humalis' }));
    expect(code).toContain("import { createPortal } from 'react-dom';");
    expect(code).toContain("matches(':modal')");
    expect(code).toContain('createPortal(pile, fenetre)');
  });
});
