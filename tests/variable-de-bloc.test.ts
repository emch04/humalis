import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * Une variable déclarée dans un bloc, une fenêtre, un formulaire ou un « si », puis changée par un événement : le programme
 * était accepté, et la page s'arrêtait au premier clic (la variable n'existait que dans l'affichage, en lecture seule).
 */
const CHERCHE = ['variable saisie = ""', 'champ "Chercher"', 'quand l\'utilisateur ecrit dans "Chercher" :', '>changer saisie par champ "Chercher"', 'texte "Tu cherches : {saisie}"'];
const dans = (tete: string, lignes = CHERCHE, avant: string[] = []) => programme('page "accueil" :', '>titre "Essai"', ...(tete.startsWith('fenetre') ? ['>bouton "Ouvrir"', '>quand l\'utilisateur clique sur "Ouvrir" :', '>>montrer "Recherche"'] : []), ...avant.map((l) => `>${l}`), `>${tete}`, ...lignes.map((l) => `>>${l}`));
const LIEUX = ['bloc :', 'fenetre "Recherche" :', 'formulaire "Recherche" :', 'si vrai est vrai :'];
const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
const tout = (f: Map<string, unknown>) => [...f].filter(([c]) => /Accueil\.|accueil\./.test(c) && !c.endsWith('.map')).map(([, v]) => v).join('\n');
const application = (source: string) => {
  const c = compiler(source);
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};

describe('une variable de bloc changée par un événement', () => {
  for (const lieu of LIEUX) {
    it(`${lieu} elle est une variable de la page, sur toutes les cibles`, () => {
      const a = () => application(dans(lieu));
      expect(a().ecrans[0]!.etat.map((e) => e.nom)).toContain('saisie');
      const web = tout(genererProjetMoteur(a(), options));
      expect(web).toContain("const saisie = signal('')");
      expect(web).not.toContain('const saisie = lecture');
      expect(tout(genererProjetApple(a(), options).fichiers)).toMatch(/@State private var saisie: String = ""/);
      expect(tout(genererProjetAndroid(a(), options as never).fichiers)).toMatch(/var saisie(: [^=]+)? by (remember|garder|rememberSaveable)/);
      expect(tout(genererProjetWindows(a(), options as never).fichiers)).toMatch(/Signal saisie|saisie = new Signal/);
    });
  }

  it('dans un composant, chaque exemplaire garde la sienne', () => {
    const a = application(programme('composant "Recherche" :', '>bloc :', ...CHERCHE.map((l) => `>>${l}`), '', 'page "accueil" :', '>titre "A"', '>Recherche'));
    expect(a.composants[0]!.etat.map((e) => e.nom)).toEqual(['saisie']);
  });

  it('sans événement qui la change, rien ne bouge : elle suit ce qui l’entoure', () => {
    const a = application(dans('bloc :', ['variable double_prix = prix * 2', 'texte "{double_prix}"'], ['variable prix = 3']));
    expect(a.ecrans[0]!.etat.map((e) => e.nom)).toEqual(['prix']);
  });

  it('sa valeur de départ peut lire une variable de la page', () => {
    const a = application(dans('bloc :', ['variable choisi = prix', 'bouton "Plus"', 'quand l\'utilisateur clique sur "Plus" :', '>changer choisi par choisi + 1', 'texte "{choisi}"'], ['variable prix = 3']));
    expect(a.ecrans[0]!.etat.map((e) => e.nom)).toEqual(['prix', 'choisi']);
  });

  it('une réponse, un ajout, un retrait ou « essayer » la changent aussi', () => {
    for (const action of ['envoyer requete vers "x" de la source "api" dans recue', 'ajouter "a" a recue', 'essayer :\n                changer recue par []\n            si erreur :\n                changer recue par []']) {
      const source = programme('source "api" :', '>adresse "https://api.exemple.org"', '', 'page "accueil" :', '>titre "A"', '>bloc :', '>>variable recue = []', '>>bouton "Aller"', '>>quand l\'utilisateur clique sur "Aller" :', `>>>${action}`, '>>pour chaque x_lu dans recue :', '>>>texte "{x_lu}"');
      expect(application(source).ecrans[0]!.etat.map((e) => e.nom), action).toContain('recue');
    }
  });
});

describe('là où elle ne peut pas marcher, le compilateur le dit', () => {
  const BASCULE = ['variable ouvert = faux', 'bouton "Voir"', 'quand l\'utilisateur clique sur "Voir" :', '>changer ouvert par vrai', 'si ouvert :', '>texte "détail"'];
  it('dans une boucle : chaque ligne devrait avoir la sienne', () => {
    const source = dans('pour chaque t dans taches :', BASCULE, ['variable taches = ["a", "b"]']);
    expect(erreurs(source).join('\n')).toMatch(/« ouvert » est déclarée dans une boucle.*composant/);
    expect(erreurs(dans('pour chaque t dans taches :', ['bloc :', ...BASCULE.map((l) => `>${l}`)], ['variable taches = ["a", "b"]'])).join('\n')).toMatch(/« ouvert » est déclarée dans une boucle/);
  });
  it('une valeur de départ lue sous une condition', () => {
    const source = dans('si produit n\'est pas rien :', ['variable nom_choisi = produit.nom', 'bouton "Voir"', 'quand l\'utilisateur clique sur "Voir" :', '>changer nom_choisi par "x"', 'texte nom_choisi'], ['variable produit = rien']);
    expect(erreurs(source).join('\n')).toMatch(/« nom_choisi ».*en haut de la page/);
  });
  it('une fiche de départ ne lit rien : elle est permise sous une condition ; un texte qui lit une valeur, non', () => {
    const avec = (depart: string) => dans('si produit n\'est pas rien :', [`variable brouillon = ${depart}`, 'bouton "Voir"', 'quand l\'utilisateur clique sur "Voir" :', `>changer brouillon par ${depart.replace('{produit}', '')}`], ['variable produit = rien']);
    expect(erreurs(avec('fiche avec nom "Léo" et variable_lue 2'))).toEqual([]);
    expect(erreurs(avec('"Sur {produit}"')).join('\n')).toMatch(/« brouillon ».*« produit »/);
  });
  it('deux blocs qui donnent le même nom à deux variables', () => {
    const source = programme('page "accueil" :', '>titre "A"', ...['Un', 'Deux'].flatMap((n) => ['>bloc :', '>>variable saisie = ""', `>>champ "${n}"`, `>>quand l'utilisateur ecrit dans "${n}" :`, `>>>changer saisie par champ "${n}"`, '>>texte "{saisie}"']));
    expect(erreurs(source).join('\n')).toMatch(/« saisie ».*déjà/);
  });
});
