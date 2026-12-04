import { describe, it, expect } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from './aide-qualite.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { programme, erreurs, avertissements } from './analyse/aide.js';

// Huit lignes : la page commence ligne 9.
const SERVEUR = [
  'serveur "contact" :',
  '>donnee message :',
  '>>email : texte',
  '>>contenu : texte',
  '>route "messages" :',
  '>>tout le monde peut lire message',
  '>>tout le monde peut creer message',
  '>>seul admin peut modifier message',
];

/** Une page « contact » : formulaire ligne 10, champs 11 et 12, bouton 13, événement 14. */
const contact = (...evenement: string[]) =>
  programme(
    ...SERVEUR,
    'page "contact" :',
    '>formulaire "message" :',
    '>>champ "email"',
    '>>champ "contenu"',
    '>>bouton "Envoyer"',
    ...(evenement.length
      ? evenement
      : [
          '>quand le formulaire "message" est soumis :',
          '>>envoyer requete vers "messages" avec champ "email" et champ "contenu"',
          '>>afficher "Merci !"',
        ]),
  );

const projetWeb = (source: string) => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetMoteur(application!, { nom: 'contact', adresse: 'https://contact.exemple.cd', source: 'contact.humalis' });
};

describe('formulaire — parser', () => {
  it('lit le bloc « formulaire "…" : » et ses champs', () => {
    const page = analyserSyntaxe(analyser(contact())).pages[0];
    expect(page.corps[0]).toMatchObject({
      type: 'Formulaire',
      nom: 'message',
      ligne: 10,
      corps: [
        { type: 'Element', element: 'champ', ligne: 11 },
        { type: 'Element', element: 'champ', ligne: 12 },
        { type: 'Element', element: 'bouton', ligne: 13 },
      ],
    });
    expect(page.corps[1]).toMatchObject({ type: 'Evenement', genre: 'soumission', cible: 'message', ligne: 14 });
  });

  it('demande les deux-points après le nom du formulaire', () => {
    expect(() => analyserSyntaxe(analyser(programme('page "a" :', '>formulaire "message"', '>>champ "email"')))).toThrow(
      'Ligne 2 : il manque deux-points après le nom du formulaire',
    );
  });

  it('« formulaire » reste un nom de variable possible', () => {
    expect(erreurs(programme('page "a" :', '>variable formulaire = "x"', '>texte formulaire'))).toEqual([]);
  });
});

describe('formulaire — analyse', () => {
  it('accepte un formulaire et son événement, sans avertissement', () => {
    expect(erreurs(contact())).toEqual([]);
    expect(avertissements(contact())).toEqual([]);
  });

  it('n’a plus l’avertissement « pas encore pris en charge »', () => {
    expect(avertissements(contact()).join('\n')).not.toContain('pas encore pris en charge');
  });

  it('refuse un événement sur un formulaire qui n’existe pas', () => {
    expect(erreurs(contact('>quand le formulaire "inscription" est soumis :', '>>afficher "Merci"'))).toEqual([
      '14 : le formulaire « inscription » n’existe pas dans cette page. Formulaires de la page : message.',
    ]);
  });

  it('dit comment créer le formulaire quand la page n’en a aucun', () => {
    expect(erreurs(programme('page "a" :', '>quand le formulaire "connexion" est soumis :', '>>afficher "ok"'))).toEqual([
      '2 : le formulaire « connexion » n’existe pas dans cette page : créez-le avec formulaire "connexion" : suivi de ses champs et d’un bouton.',
    ]);
  });

  it('avertit quand un formulaire n’a pas d’événement « est soumis »', () => {
    expect(avertissements(programme('page "a" :', '>formulaire "message" :', '>>champ "email"', '>>bouton "Envoyer"'))).toEqual([
      '2 : le formulaire « message » n’envoie rien : ajoutez quand le formulaire "message" est soumis : suivi de ce qu’il faut faire.',
    ]);
  });

  it('refuse deux formulaires du même nom', () => {
    const source = programme(
      'page "contact" :',
      '>formulaire "message" :',
      '>>champ "email"',
      '>formulaire "message" :',
      '>>champ "nom"',
      '>quand le formulaire "message" est soumis :',
      '>>afficher "ok"',
    );
    expect(erreurs(source)).toEqual(['4 : le formulaire « message » existe déjà dans cette page (ligne 2).']);
  });

  it('refuse deux événements « est soumis » pour le même formulaire', () => {
    const source = contact(
      '>quand le formulaire "message" est soumis :',
      '>>afficher "Un"',
      '>quand le formulaire "message" est soumis :',
      '>>afficher "Deux"',
    );
    expect(erreurs(source)).toEqual([
      '16 : le formulaire « message » a déjà son événement « est soumis » (ligne 14) : réunissez les deux dans le même événement.',
    ]);
  });

  it('refuse un formulaire dans un événement', () => {
    const source = programme(
      'page "contact" :',
      '>bouton "Écrire"',
      '>quand l\'utilisateur clique sur "Écrire" :',
      '>>formulaire "message" :',
      '>>>champ "email"',
    );
    expect(erreurs(source)).toEqual([
      '4 : un formulaire ne peut pas être créé dans un événement. Placez-le dans la page, puis utilisez montrer "…" pour le faire apparaître.',
    ]);
  });

  it('refuse un formulaire dans un formulaire', () => {
    const source = programme(
      'page "contact" :',
      '>formulaire "message" :',
      '>>champ "email"',
      '>>formulaire "adresse" :',
      '>>>champ "ville"',
      '>quand le formulaire "message" est soumis :',
      '>>afficher "ok"',
    );
    expect(erreurs(source)).toContain('4 : un formulaire ne peut pas contenir un autre formulaire : placez « adresse » à côté de « message ».');
  });

  it('accepte l’événement écrit dans le bloc du formulaire, sous ses champs (décision F2)', () => {
    const source = programme(
      'page "contact" :',
      '>formulaire "message" :',
      '>>champ "email"',
      '>>quand le formulaire "message" est soumis :',
      '>>>afficher "ok"',
    );
    expect(erreurs(source)).toEqual([]);
  });

  it('accepte un formulaire dans une condition ou dans une boucle', () => {
    const source = programme(
      'page "contact" :',
      '>variable sujets = ["A", "B"]',
      '>variable ouvert = vrai',
      '>si ouvert est vrai :',
      '>>formulaire "message" :',
      '>>>champ "email"',
      '>>>bouton "Envoyer"',
      '>quand le formulaire "message" est soumis :',
      '>>afficher "ok"',
      '>pour chaque sujet dans sujets :',
      '>>formulaire "avis" :',
      '>>>champ "note"',
      '>>quand le formulaire "avis" est soumis :',
      '>>>afficher "Merci pour {sujet}"',
    );
    expect(erreurs(source)).toEqual([]);
    expect(avertissements(source)).toEqual([]);
  });

  it('vise les champs et le bouton du formulaire depuis la page', () => {
    const source = contact('>quand l\'utilisateur clique sur "Envoyer" :', '>>si champ "email" est vide :', '>>>afficher erreur "Email requis"');
    expect(erreurs(source)).toEqual([]);
  });
});

describe('formulaire — cible web', () => {
  const fichiers = projetWeb(contact());
  const page = fichiers.get('index.html')!;

  it('produit une vraie balise <form> envoyée par Entrée ou par le bouton', () => {
    expect(page).toContain('<form data-humalis="formulaire_message" class="humalis-formulaire" novalidate="true"');
    expect(page).toContain('<button type="submit" data-humalis="bouton_envoyer">Envoyer</button>');
    expect(page).toContain('</form>');
    expect(fichiers.get('src/couches/contact.js')).toContain('soumettre(');
  });

});

