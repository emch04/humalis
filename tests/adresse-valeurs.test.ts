import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { programme, erreurs, analyse } from './analyse/aide.js';

/**
 * Une valeur au milieu d'une adresse : « envoyer requete vers "organisations/{organisation}/problemes" ». Les accolades
 * partaient telles quelles, sur toutes les cibles, sans un mot du compilateur.
 */
const SOURCE = [
  'source "suivi" :',
  '>adresse "https://api.exemple.org"',
  '>donnee probleme :',
  '>>id : texte',
  '>>titre : texte',
  '>donnee projet :',
  '>>id : texte',
  '>>nom : texte',
  '>route "organisations/:organisation/problemes" :',
  '>>lire une liste de probleme dans "problemes"',
  '>>lire un probleme dans "probleme"',
  '>>creer probleme dans "probleme"',
  '>>modifier probleme',
  '>>supprimer probleme',
  '>route "organisations/:organisation/projets/:id" :',
  '>>lire un projet',
  '>>supprimer projet',
  '>route "organisations/:organisation/projets/:projet/problemes" :',
  '>>lire une liste de probleme',
  '',
];
const page = (...lignes: string[]) => programme(
  ...SOURCE,
  'page "accueil" :',
  '>lien "Voir" vers "problemes" avec organisation "o1"',
  'page "problemes" avec parametre organisation :',
  '>variable problemes = []',
  '>variable probleme = rien',
  '>variable projet = rien',
  '>variable numero = 12',
  '>variable noms = ["a"]',
  ...lignes,
);
const chargement = (...lignes: string[]) => page('>quand la page se charge :', ...lignes.map((l) => `>>${l}`));

describe('adresse avec des valeurs : l’analyse relie l’adresse à la route', () => {
  it('lit une liste, un élément, crée, modifie, supprime, filtre', () => {
    const source = page(
      '>quand la page se charge :',
      '>>envoyer requete vers "organisations/{organisation}/problemes" de la source "suivi" filtrant par etat = "ouvert" dans problemes',
      '>>envoyer requete vers "organisations/{organisation}/problemes" de la source "suivi" avec id numero dans probleme',
      '>>envoyer requete vers "organisations/{organisation}/projets/{numero}" de la source "suivi" dans projet',
      '>>envoyer requete vers "organisations/{organisation}/projets/{numero}/problemes" de la source "suivi" dans problemes',
      '>>envoyer requete vers "organisations/{organisation}/problemes" de la source "suivi" avec titre = "Panne"',
      '>pour chaque p dans problemes :',
      '>>texte p.titre',
      '>>bouton "Fermer"',
      '>>quand l\'utilisateur clique sur "Fermer" :',
      '>>>modifier p dans "organisations/{organisation}/problemes" de la source "suivi" avec titre = "Fermé"',
      '>>>supprimer p de "organisations/{organisation}/problemes" de la source "suivi"',
    );
    expect(erreurs(source)).toEqual([]);
  });

  it('donne à la variable le type de la réponse : un champ inconnu est refusé', () => {
    const liste = page('>quand la page se charge :', '>>envoyer requete vers "organisations/{organisation}/problemes" de la source "suivi" dans problemes', '>pour chaque p dans problemes :', '>>texte p.titr');
    expect(erreurs(liste).join('\n')).toMatch(/« titr » n'existe pas dans la donnée « probleme »/);
    const seul = page('>quand la page se charge :', '>>envoyer requete vers "organisations/{organisation}/projets/{numero}" de la source "suivi" dans projet', '>si projet n\'est pas rien :', '>>texte projet.nomm');
    expect(erreurs(seul).join('\n')).toMatch(/« nomm » n'existe pas dans la donnée « projet »/);
  });

  it('refuse une route qui n’existe pas, et une action que la route ne permet pas', () => {
    expect(erreurs(chargement('envoyer requete vers "organisations/{organisation}/alertes" de la source "suivi" dans problemes')).join('\n')).toMatch(/aucune route « organisations\/\{organisation\}\/alertes »/);
    expect(erreurs(chargement('envoyer requete vers "{organisation}/problemes" de la source "suivi" dans problemes')).join('\n')).toMatch(/aucune route/);
    expect(erreurs(chargement('envoyer requete vers "organisations/{organisation}/projets/{numero}/problemes" de la source "suivi" avec titre = "x"')).join('\n')).toMatch(/ne dit pas « creer … »/);
    const supprimer = page('>pour chaque p dans problemes :', '>>bouton "X"', '>>quand l\'utilisateur clique sur "X" :', '>>>supprimer p de "organisations/{organisation}/projets/{numero}/problemes" de la source "suivi"');
    expect(erreurs(supprimer).join('\n')).toMatch(/ne dit pas « supprimer … »/);
  });

  it('refuse une valeur inconnue, une liste ou une fiche dans une adresse', () => {
    expect(erreurs(chargement('envoyer requete vers "organisations/{organisatio}/problemes" de la source "suivi" dans problemes')).join('\n')).toMatch(/organisatio/);
    expect(erreurs(chargement('envoyer requete vers "organisations/{noms}/problemes" de la source "suivi" dans problemes')).join('\n')).toMatch(/« noms » est une liste.*adresse.*texte ou un nombre/);
    expect(() => analyse(chargement('envoyer requete vers "organisations/{}/problemes" de la source "suivi" dans problemes'))).toThrow(/accolades vides/);
    expect(() => analyse(chargement('envoyer requete vers "organisations/{numero en FC}/problemes" de la source "suivi" dans problemes'))).toThrow(/adresse/);
  });

  it('« :organisation » écrit dans une requête partirait tel quel : refusé, avec la bonne écriture', () => {
    expect(erreurs(chargement('envoyer requete vers "organisations/:organisation/problemes" de la source "suivi" dans problemes')).join('\n')).toMatch(/« :organisation » partirait tel quel.*\{organisation\}/);
    // Sans route déclarée, rien n'est vérifié, sauf cela.
    const libre = programme('source "m" :', '>adresse "/a"', 'page "a" avec parametre x :', '>variable l = []', '>quand la page se charge :', '>>envoyer requete vers "b/:x/c" de la source "m" dans l');
    expect(erreurs(libre).join('\n')).toMatch(/« :x » partirait tel quel/);
  });

  it('« {…} » dans une route ou dans l’adresse d’une source est refusé', () => {
    const route = programme('source "m" :', '>adresse "/a"', '>donnee d :', '>>id : texte', '>route "b/{x}/c" :', '>>lire une liste de d', 'page "a" :', '>texte "x"');
    expect(erreurs(route).join('\n')).toMatch(/route « b\/\{x\}\/c ».*:x/);
    const adresse = programme('source "m" :', '>adresse "https://{x}.exemple.org"', 'page "a" :', '>texte "x"');
    expect(erreurs(adresse).join('\n')).toMatch(/adresse de la source « m ».*\{x\}/);
    const deux = programme('source "m" :', '>adresse "/a"', '>donnee d :', '>>id : texte', '>route "b/:x" :', '>>lire un d', '>route "b/:y" :', '>>lire un d', 'page "a" :', '>texte "x"');
    expect(erreurs(deux).join('\n')).toMatch(/déjà déclarée/);
  });

  it('une route écrite en entier passe avant une route à trou', () => {
    const source = programme('source "m" :', '>adresse "/a"', '>donnee d :', '>>nom : texte', '>donnee e :', '>>autre : texte', '>route "b/:x" :', '>>lire un d', '>route "b/miens" :', '>>lire une liste de e', 'page "a" avec parametre id :', '>variable l = []', '>quand la page se charge :', '>>envoyer requete vers "b/miens" de la source "m" dans l', '>pour chaque x dans l :', '>>texte x.autre');
    expect(erreurs(source)).toEqual([]);
  });

  it('l’identifiant d’une fiche supprimée est ajouté par Humalis : l’écrire aussi est refusé', () => {
    const libre = programme('source "m" :', '>adresse "/a"', 'page "a" avec parametre o :', '>variable l = []', '>pour chaque p dans l :', '>>bouton "X"', '>>quand l\'utilisateur clique sur "X" :', '>>>supprimer p de "b/{o}/c/{p.id}" de la source "m"');
    expect(erreurs(libre).join('\n')).toMatch(/identifiant de « p » est ajouté/);
  });
});

describe('adresse avec des valeurs : là où elle ne peut pas marcher, le compilateur le dit', () => {
  const serveur = ['serveur "api" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>tout le monde peut lire note', '>>tout le monde peut creer note', '>>tout le monde peut supprimer note', ''];
  it('une route du serveur du même fichier : « avec id »', () => {
    const lire = programme(...serveur, 'page "a" avec parametre n :', '>variable note = rien', '>quand la page se charge :', '>>envoyer requete vers "notes/{n}" dans note');
    expect(erreurs(lire).join('\n')).toMatch(/« notes\/\{n\} ».*serveur de ce fichier.*avec id/);
    const supprimer = programme(...serveur, 'page "a" avec parametre n :', '>variable notes = []', '>quand la page se charge :', '>>envoyer requete vers "notes" dans notes', '>pour chaque x dans notes :', '>>bouton "X"', '>>quand l\'utilisateur clique sur "X" :', '>>>supprimer x de "notes/{n}"');
    expect(erreurs(supprimer).join('\n')).toMatch(/« notes\/\{n\} »/);
  });

  it('« en direct », « hors ligne » et l’hôte d’une adresse complète', () => {
    const p = (ligne: string) => programme('page "a" avec parametre n :', '>variable l = []', '>quand la page se charge :', `>>${ligne}`);
    expect(erreurs(p('envoyer requete vers "notes/{n}" dans l en direct')).join('\n')).toMatch(/en direct/);
    expect(erreurs(p('envoyer requete vers "notes/{n}" avec nom = "x" hors ligne')).join('\n')).toMatch(/hors ligne/);
    expect(erreurs(p('envoyer requete vers "https://{n}.exemple.org/notes" dans l')).join('\n')).toMatch(/hôte/);
    expect(erreurs(p('envoyer requete vers "{n}://exemple.org/notes" dans l')).join('\n')).toMatch(/hôte/);
    expect(erreurs(p('envoyer requete vers "//{n}/notes" dans l')).join('\n')).toMatch(/hôte/);
    expect(erreurs(p('envoyer requete vers "https://exemple.org/notes/{n}" dans l'))).toEqual([]);
  });

  it('une action du serveur : la route de la source est reliée, « :equipe » est refusé', () => {
    const p = (adresse: string) => programme('serveur "s" :', '>donnee note :', '>>cle : texte', '>route "notes" :', '>>connecte peut lire note', `>>connecte peut faire "chercher" sur note :`, `>>>envoyer requete vers "${adresse}" de la source "depot" dans reponse`, '>>>changer note.cle par reponse.cle', 'source "depot" :', '>adresse "https://api.exemple.org"', '>jeton secret depuis l\'environnement "CLE"', '>donnee objet :', '>>cle : texte', '>route "equipes/:equipe/objets" :', '>>connecte peut lire un objet', 'page "a" :', '>titre "A"');
    expect(erreurs(p('equipes/{note.cle}/objets'))).toEqual([]);
    expect(erreurs(p('equipes/:equipe/objets')).join('\n')).toMatch(/« :equipe » partirait tel quel/);
    expect(erreurs(p('equipes/{note.cle}/autres')).join('\n')).toMatch(/n'a pas de route « equipes\/\{note\.cle\}\/autres »/);
    expect(erreurs(p('equipes/{note.cl}/objets')).join('\n')).toMatch(/cl/);
  });

  it('la capture des erreurs d’une page', () => {
    const source = programme('quand une erreur arrive :', '>envoyer requete vers "https://exemple.org/{erreur.page}" avec message = erreur.message', 'page "a" :', '>texte "x"');
    expect(erreurs(source).join('\n')).toMatch(/erreur arrive.*\{/);
  });
});

describe('adresse avec des valeurs : le code de chaque cible', () => {
  const COMPLET = page(
    '>quand la page se charge :',
    '>>envoyer requete vers "organisations/{organisation}/problemes" de la source "suivi" dans problemes',
    '>toutes les 30 secondes :',
    '>>recharger problemes',
    '>si problemes est en erreur :',
    '>>texte erreur de problemes',
    '>pour chaque p dans problemes :',
    '>>texte p.titre',
    '>>bouton "Fermer"',
    '>>quand l\'utilisateur clique sur "Fermer" :',
    '>>>modifier p dans "organisations/{organisation}/problemes" de la source "suivi" avec titre = "Fermé"',
    '>>>supprimer p de "organisations/{organisation}/problemes" de la source "suivi"',
    '>bouton "Créer"',
    '>quand l\'utilisateur clique sur "Créer" :',
    '>>envoyer requete vers "organisations/{organisation}/problemes" de la source "suivi" avec titre = "Panne"',
    '>>envoyer requete vers "organisations/{organisation}/projets/{numero}" de la source "suivi" dans projet',
    '>>essayer :',
    '>>>envoyer requete vers "organisations/{organisation}/projets/{numero}/problemes" de la source "suivi" dans problemes',
    '>>si erreur :',
    '>>>changer numero par 0',
  );
  const options = { nom: 'suivi', source: 's.humalis', adresse: 'https://s.exemple.org' };
  const application = () => {
    const c = compiler(COMPLET);
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    return c.application!;
  };
  const tout = (fichiers: Map<string, unknown>) => [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
  const cibles: [string, () => string][] = [
    ['web', () => tout(genererProjetMoteur(application(), options))],
    ['bureau', () => tout(genererProjetDesktop(application(), options))],
    ['Apple', () => tout(genererProjetApple(application(), options).fichiers)],
    ['Android', () => tout(genererProjetAndroid(application(), options as never).fichiers)],
    ['Windows', () => tout(genererProjetWindows(application(), options as never).fichiers)],
  ];
  for (const [nom, code] of cibles) {
    it(`${nom} : aucune accolade ni deux-points ne part`, () => {
      const texte = code();
      expect(texte).not.toContain('organisations/{organisation}');
      expect(texte).not.toContain('/projets/{numero}');
      expect(texte).not.toContain('organisations/:organisation');
      expect(texte).toContain('organisations/');
      expect(texte).toMatch(/adresseAvec|AdresseHumalis\.Avec/);
    });
  }

  it('un programme en ligne de commande insère aussi ses valeurs', () => {
    const c = compiler(programme('programme :', '>variable ville = "Lyon"', '>variable meteo = rien', '>envoyer requete vers "https://api.exemple.org/villes/{ville}/meteo" dans meteo', '>afficher meteo'));
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const code = tout(genererProgramme(c.application!, { nom: 'm', source: 'm.humalis' } as never) as Map<string, unknown>);
    expect(code).toContain("adresseAvec(['https://api.exemple.org/villes/', '/meteo'], ville)");
    expect(code).not.toContain('{ville}');
  });
});
