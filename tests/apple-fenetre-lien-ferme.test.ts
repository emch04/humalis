import { describe, expect, it } from 'vitest';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 74 : un « lien » dans une « fenetre » ouvrait sa page, mais la fenêtre restait par-dessus. Sur le web, la
 * fenêtre appartient à la page remplacée et disparaît. Sur Apple, une fenêtre se ferme dès que la navigation change.
 */
const FERMER = '.onChange(of: Routeur.commun.chemin) { _, _ in if ouverte { ouverte = false } }';

describe('une fenêtre se ferme quand un lien change de page', () => {
  it('la fenêtre d’une page dessinée', () => {
    const fenetre = DESSIN_SWIFT.slice(DESSIN_SWIFT.indexOf('struct FenetreDessineeHumalis'), DESSIN_SWIFT.indexOf('extension View {', DESSIN_SWIFT.indexOf('struct FenetreDessineeHumalis')));
    expect(fenetre).toContain(FERMER);
  });

  it('la fenêtre d’une page ordinaire', () => {
    const r = compiler(programme('page "accueil" :', '>titre "Accueil"', '>bouton "Compte"', '>quand l\'utilisateur clique sur "Compte" :', '>>montrer "Compte"', '>fenetre "Compte" :', '>>lien "Projets" vers "projets"', 'page "projets" :', '>titre "Projets"'));
    const swift = [...genererProjetApple(r.application!, { nom: 'e', source: 'e.humalis' }).fichiers.values()].filter((v) => typeof v === 'string').join('\n');
    const fenetre = swift.slice(swift.indexOf('struct FenetreHumalis<'), swift.indexOf('struct FenetreHumalis<') + 2500);
    expect(fenetre).toContain(FERMER);
  });
});
