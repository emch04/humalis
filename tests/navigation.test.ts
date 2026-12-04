import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { verifierNavigationPourLaCible } from '../src/cibles/sources.js';
import { programme, erreurs } from './analyse/aide.js';

const lire = (...lignes: string[]) => analyserSyntaxe(analyser(programme(...lignes)));
const SESSION = ['source "api" :', '>adresse "https://api.exemple.cd"', '>session astratra', ''];
const web = (source: string) => genererProjetMoteur(compiler(source).application!, { nom: 'site', adresse: 'http://localhost', source: 's.humalis' });

describe('navigation — parseur', () => {
  it("lit l'adresse choisie, et le « :slug » déclare le paramètre", () => {
    const [page] = lire('page "collection" a l\'adresse "/collections/:slug" :', '>titre "x"').pages;
    expect(page.adresse).toBe('/collections/:slug');
    expect(page.parametres).toEqual(['slug']);
  });

  it('lit « reservee a connecte sinon vers » avant « avec parametre »', () => {
    const [page] = lire('page "commande" reservee a admin sinon vers "connexion" avec parametre id :', '>titre "x"').pages;
    expect(page.reservee).toMatchObject({ qui: 'admin', sinon: 'connexion' });
    expect(page.parametres).toEqual(['id']);
  });

  it('refuse « reservee » suivi d\'un autre mot', () => {
    expect(() => lire('page "a" reservee a 3 :', '>titre "x"')).toThrow(/« connecte » ou de « admin »/);
  });

  it('une page sans nouveauté se lit comme avant', () => {
    const [page] = lire('page "produit" avec parametre id :', '>titre "x"').pages;
    expect(page.adresse).toBeUndefined();
    expect(page.reservee).toBeUndefined();
    expect(page.parametres).toEqual(['id']);
  });

  it('lit « continuer vers » comme une redirection qui revient à la page voulue', () => {
    const [page] = lire('page "a" :', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>continuer vers "accueil"').pages;
    const evenement = page.corps[1] as { corps: { action: string; continuer?: boolean }[] };
    expect(evenement.corps[0]).toMatchObject({ action: 'rediriger', continuer: true });
  });
});

describe('navigation — analyse', () => {
  it('accepte une page réservée avec une session et une page de connexion', () => {
    expect(erreurs(programme(...SESSION, 'page "compte" reservee a connecte :', '>titre "C"', 'page "connexion" :', '>titre "K"'))).toEqual([]);
  });

  it('refuse deux pages à la même adresse, et une adresse sans /', () => {
    expect(erreurs(programme('page "a" adresse "/x" :', '>titre "A"', 'page "b" adresse "/x" :', '>titre "B"')).join('\n')).toMatch(/déjà celle de la page « a »/);
    expect(erreurs(programme('page "a" adresse "x" :', '>titre "A"')).join('\n')).toMatch(/doit commencer par \//);
  });

  it('une page réservée demande une session et une page de renvoi', () => {
    expect(erreurs(programme('page "c" reservee a connecte sinon vers "a" :', '>titre "C"', 'page "a" :', '>titre "A"')).join('\n')).toMatch(/demande une session/);
    expect(erreurs(programme(...SESSION, 'page "c" reservee a connecte :', '>titre "C"')).join('\n')).toMatch(/écrivez une page « connexion »/);
    expect(erreurs(programme(...SESSION, 'page "c" reservee a connecte sinon vers "z" :', '>titre "C"')).join('\n')).toMatch(/« z », qui n'existe pas/);
  });

  it('refuse de renvoyer vers une page elle-même réservée', () => {
    const src = programme(...SESSION, 'page "a" reservee a connecte sinon vers "b" :', '>titre "A"', 'page "b" reservee a connecte sinon vers "a" :', '>titre "B"');
    expect(erreurs(src).join('\n')).toMatch(/tourneraient en rond/);
  });

  it('la page 404 est sans adresse, sans paramètre et sans réservation', () => {
    expect(erreurs(programme('page "introuvable" adresse "/x" :', '>titre "x"')).join('\n')).toMatch(/est la page 404/);
  });
});
