import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { cartesDe } from '../src/analyse/carte.js';
import { mediasLocaux } from '../src/ri/medias.js';
import { changeLeTheme } from '../src/cibles/web/theme.js';
import { adressesDeRequetes } from '../src/cibles/web/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';

/**
 * Ce qu'une fenêtre contient compte comme le reste de la page : le choix de fichier, les images à copier, les cartes,
 * les ancres, les actions d'une boucle. Plusieurs parcours de la vue s'arrêtaient à sa porte.
 */
const page = (dedans: string[], avant: string[] = [], serveur = '') => `${serveur}page "accueil" :
    titre "Accueil"
${avant.map((l) => `    ${l}\n`).join('')}    bouton "Ouvrir"
    quand l'utilisateur clique sur "Ouvrir" :
        montrer "ajout"
    fenetre "ajout" avec description "Ajouter" :
${dedans.map((l) => `        ${l}\n`).join('')}        bouton "Fermer"
        quand l'utilisateur clique sur "Fermer" :
            cacher "ajout"
`;
const lire = (source: string) => {
  const { application, diagnostics } = compiler(source);
  return { application: application!, erreurs: diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message) };
};

const DOCS = `serveur "test" :
    donnee doc :
        titre : texte
        piece : fichier accepte pdf avec maximum 5 Mo
    route "docs" :
        tout le monde peut lire doc
        tout le monde peut creer doc

`;
const ENVOI = [
  'fichier "PDF" dans piece accepte pdf avec maximum 5 Mo',
  'formulaire "doc" :',
  '    champ "Titre" avec obligatoire',
  '    bouton "Envoyer"',
  'quand le formulaire "doc" est soumis :',
  "    si piece n'est pas rien :",
  '        envoyer fichier piece vers "docs" avec titre = champ "Titre"',
];

describe('le contenu d’une fenêtre', () => {
  it('un fichier choisi dans la fenêtre s’envoie, sur le web, Apple et Android', () => {
    const { application, erreurs } = lire(page(ENVOI, ['variable piece = rien'], DOCS));
    expect(erreurs).toEqual([]);
    const options = { nom: 'essai', source: 'essai.humalis' };
    for (const [cible, generer] of Object.entries({ web: genererProjetMoteur, apple: genererProjetApple, android: genererProjetAndroid })) {
      const projet = generer(application, options) as unknown as { fichiers: Map<string, string> } | Map<string, string>;
      const pages = [...(projet instanceof Map ? projet : projet.fichiers)].filter(([c]) => /accueil/i.test(c)).map(([, t]) => t).join('\n');
      expect(pages, cible).toMatch(/choixFichier\(|ChoixFichierHumalis\(/);
      expect(pages, cible).toMatch(/televerser/);
    }
  });

  it('un fichier que la page ne choisit nulle part reste une erreur', () => {
    expect(lire(page(ENVOI.slice(1), ['variable piece = rien'], DOCS)).erreurs.join()).toContain("n'est pas un fichier choisi");
  });

  it('ses images, ses cartes, ses ancres et les actions de ses boucles sont vues', () => {
    const { application, erreurs } = lire(page([
      'image "images/plan.png" avec description "Plan"',
      'carte "Paris" avec latitude 48,85 et longitude 2,35 et zoom 12',
      'champ "Note"',
      'section "Détails" avec ancre "details" :',
      '    texte "Ici"',
      'pour chaque t dans themes :',
      '    bouton "Choisir {t}"',
      '    quand l\'utilisateur clique sur "Choisir {t}" :',
      '        changer theme par sombre',
      '        envoyer requete vers "/choix" avec le champ "Note" dans reponse',
    ], ['variable themes = ["a", "b"]', 'variable reponse = rien', 'lien "Les détails" vers "#details"']));
    expect(erreurs).toEqual([]);
    expect(mediasLocaux(application).map((m) => m.chemin)).toEqual(['images/plan.png']);
    expect(cartesDe(application.ecrans[0]!.vue)).toHaveLength(1);
    expect(changeLeTheme(application)).toBe(true);
    expect(adressesDeRequetes(application.ecrans[0]!)).toEqual(['/choix']);
  });
});
