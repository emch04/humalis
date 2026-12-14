import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';

const messages = (source: string) =>
  compiler(source).diagnostics.filter((d) => d.categorie === 'accessibilite').map((d) => `${d.ligne} ${d.niveau ?? d.gravite} ${d.message}`);
const page = (corps: string) => `page "a" :\n    titre "Accueil"\n${corps}`;

describe('le contrôle d’accessibilité regarde partout', () => {
  it('dans une fenêtre : libellé vide, contraste, icône seule, lien vague', () => {
    const m = messages(page('    fenetre "Ajouter" :\n        champ ""\n        texte "Pâle" avec couleur jaune\n        icone "coeur"\n        lien "ici" vers "/a"\n'));
    expect(m[0]).toMatch(/^4 erreur le champ n'a pas de texte/);
    expect(m[1]).toMatch(/^5 avertissement le contraste du texte en jaune/);
    expect(m[2]).toMatch(/^6 avertissement cette icône seule/);
    expect(m[3]).toMatch(/^7 avertissement le lien « ici »/);
    expect(m).toHaveLength(4);
  });

  it('une fenêtre a ses propres champs et ses propres titres', () => {
    expect(messages(page('    champ "Nom"\n    fenetre "Un" :\n        champ "Nom"\n    fenetre "Deux" :\n        champ "Nom"\n        soustitre "Détail"\n'))).toEqual([]);
    expect(messages('page "a" :\n    fenetre "Un" :\n        soustitre "Détail"\n    titre "Accueil"\n')).toEqual([]);
    expect(messages(page('    fenetre "Un" :\n        champ "Nom"\n        champ "Nom"\n')).join()).toMatch(/5 .*deux champs du même formulaire portent « Nom »/);
    expect(messages('page "a" :\n    fenetre "Un" :\n        titre "Dedans"\n    texte "x"\n').join()).toMatch(/n'a pas de titre principal/);
  });

  it('dans chaque cas d’un « selon », dont un seul s’affiche', () => {
    const m = messages(page('    variable n = 1\n    selon n :\n        cas 1 :\n            champ "Nom"\n        cas 2 :\n            champ "Nom"\n            champ ""\n        sinon :\n            icone "coeur"\n'));
    expect(m).toHaveLength(2);
    expect(m[0]).toMatch(/^9 erreur le champ/);
    expect(m[1]).toMatch(/^11 avertissement cette icône/);
  });

  it('dans un composant, l’en-tête et le pied, sans leur demander de titre', () => {
    const m = messages(`entete :\n    icone "coeur"\n\npied :\n    lien "cliquez ici" vers "/a"\n\ncomposant "Carte" :\n    parametre nom\n    soustitre nom\n    bouton ""\n\n${page('    Carte avec nom "x"\n')}`);
    expect(m.map((x) => x.split(' ').slice(0, 2).join(' ')).sort()).toEqual(['10 erreur', '2 avertissement', '5 avertissement']);
  });
});
