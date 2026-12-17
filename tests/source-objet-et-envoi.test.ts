import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { erreurs, analyse, programme } from './analyse/aide.js';

/**
 * Une API a des routes d'un seul objet (« health » : « lire un bilan ») et des envois sans champ (« deconnexion » :
 * « creer session »). La première était refusée, la seconde passait pour une lecture.
 */
const page = (regles: string[], ...lignes: string[]) => programme(
  'source "api" :', '>adresse "https://api.exemple.org"', '>donnee bilan :', '>>ok : booleen', '>>etat : texte',
  '>route "sante" :', ...regles.map((r) => `>>${r}`), '',
  'page "accueil" avec parametre numero :', '>variable resultat = rien', '>variable liste_recue = []', '>titre "A"', ...lignes,
);
const charge = (regles: string[], ...lignes: string[]) => page(regles, '>quand la page se charge :', ...lignes.map((l) => `>>${l}`));
const VERS = 'envoyer requete vers "sante" de la source "api"';

describe('lire un objet unique, sans identifiant', () => {
  it('« lire un bilan » se lit sans « avec id », et la réponse a son type', () => {
    expect(erreurs(charge(['lire un bilan'], `${VERS} dans resultat`))).toEqual([]);
    const faute = page(['lire un bilan'], '>quand la page se charge :', `>>${VERS} dans resultat`, '>si resultat n\'est pas rien :', '>>texte resultat.etta');
    expect(erreurs(faute).join('\n')).toMatch(/« etta » n'existe pas dans la donnée « bilan »/);
  });
  it('« avec id » lit toujours un élément, et la liste passe d’abord si la route a les deux', () => {
    expect(erreurs(charge(['lire un bilan'], `${VERS} avec id numero dans resultat`))).toEqual([]);
    expect(erreurs(page(['lire une liste de bilan', 'lire un bilan'], '>quand la page se charge :', `>>${VERS} dans liste_recue`, '>pour chaque b dans liste_recue :', '>>texte b.etat'))).toEqual([]);
  });
  it('une variable qui attend une liste le dit toujours', () => {
    expect(erreurs(charge(['lire un bilan'], `${VERS} dans liste_recue`)).join('\n')).toMatch(/ne dit pas « lire une liste de … »/);
    expect(erreurs(charge(['supprimer bilan'], `${VERS} dans resultat`)).join('\n')).toMatch(/n'est pas permise/);
  });
});

describe('envoyer sans champ', () => {
  it('une route qui ne sait que créer reçoit un envoi, avec ou sans « dans »', () => {
    expect(erreurs(charge(['creer bilan'], VERS))).toEqual([]);
    expect(erreurs(charge(['creer bilan dans "bilan"'], `${VERS} dans resultat`))).toEqual([]);
    expect(erreurs(charge(['creer bilan'], `${VERS} filtrant par etat = "x" dans resultat`)).join('\n')).toMatch(/ne dit pas « lire une liste de … »/);
  });
  it('si la route sait aussi lire, la requête lit ; sans « dans », un avertissement le dit', () => {
    const avertis = (s: string) => analyse(s).diagnostics.filter((d) => d.gravite === 'avertissement').map((d) => d.message).join('\n');
    expect(avertis(charge(['lire un bilan', 'creer bilan'], VERS))).toMatch(/lit « sante » .*rien n'est envoyé/);
    expect(avertis(charge(['lire un bilan', 'creer bilan'], `${VERS} dans resultat`))).not.toMatch(/rien n'est envoyé/);
    expect(avertis(charge(['creer bilan'], VERS))).not.toMatch(/rien n'est envoyé/);
  });

  const options = { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' };
  const tout = (f: Map<string, unknown>) => [...f.values()].filter((v): v is string => typeof v === 'string').join('\n');
  const COMPLET = page(['creer bilan dans "bilan"'], '>bouton "Vérifier"', '>quand l\'utilisateur clique sur "Vérifier" :', `>>${VERS} dans resultat`, '>bouton "Sans réponse"', '>quand l\'utilisateur clique sur "Sans réponse" :', `>>${VERS}`);
  const cibles: [string, (a: never) => string, RegExp][] = [
    ['web', (a) => tout(genererProjetMoteur(a, options)), /serveur\.envoyer\('\/sante', \{\s*\}/g],
    ['Apple', (a) => tout(genererProjetApple(a, options).fichiers), /"\/sante"[^\n]*envoi: \[:\]/g],
    ['Android', (a) => tout(genererProjetAndroid(a, options as never).fichiers), /"\/sante"[^\n]*(fiche\(\)|envoi = fiche\(\))/g],
    ['Windows', (a) => tout(genererProjetWindows(a, options as never).fichiers), /"\/sante"[^\n]*envoi: V\.FicheDe\(\)/g],
  ];
  for (const [nom, code, motif] of cibles) {
    it(`${nom} : un POST sans champ, jamais une lecture`, () => {
      const c = compiler(COMPLET);
      expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      expect(code(c.application as never).match(motif)?.length).toBe(2);
    });
  }

  it('une action du serveur : un POST sans champ aussi', () => {
    const c = compiler(programme('serveur "s" :', '>donnee note :', '>>cle : texte', '>route "notes" :', '>>connecte peut lire note', '>>connecte peut faire "jeton" sur note :', '>>>envoyer requete vers "jetons" de la source "depot" dans reponse', '>>>changer note.cle par reponse.cle', 'source "depot" :', '>adresse "https://api.exemple.org"', '>jeton secret depuis l\'environnement "CLE"', '>donnee jeton_recu :', '>>cle : texte', '>route "jetons" :', '>>connecte peut creer jeton_recu', 'page "a" :', '>titre "A"'));
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const code = genererProjetServeur(c.application!.serveurs[0]!, { nom: 's', source: 's.humalis' }).get('src/serveur.ts') as string;
    expect(code).toMatch(/lireApiExterne\(Refus, "?'?https:\/\/api\.exemple\.org\/jetons'?"?, \{\s*\}/);
  });
});

/** « lire un Lot » et « lire une liste de Signal dans "lignes" » sur la même adresse : la liste gagnait toujours, et le curseur « suivant » était perdu. */
describe('une route qui rend un objet, et la liste qu’il contient', () => {
  const route = (objet: string[], regles: string[], variable: string, ...suite: string[]) => programme(
    'source "suivi" :', '>adresse "https://api.exemple.org"', '>donnee ligne_lue :', '>>texte_lu : texte', '>donnee lot :', ...objet.map((c) => `>>${c}`), '>route "signaux" :', ...regles.map((r) => `>>${r}`), '',
    'page "accueil" :', `>variable recu = ${variable}`, '>titre "Essai"', '>quand la page se charge :', '>>envoyer requete vers "signaux" de la source "suivi" dans recu', ...suite,
  );
  const LOT = ['suivant : texte', 'lignes : liste de ligne_lue'], DEUX = ['lire un lot', 'lire une liste de ligne_lue dans "lignes"'];
  const EN_OBJET = ['>si recu n\'est pas rien :', '>>texte "{recu.suivant}"', '>>pour chaque l dans recu.lignes :', '>>>texte l.texte_lu'], EN_LISTE = ['>pour chaque l dans recu :', '>>texte l.texte_lu'];

  it('« variable recu = rien » reçoit l’objet, avec son curseur ; « = [] », la liste', () => {
    for (const regles of [DEUX, [...DEUX].reverse()]) {
      expect(erreurs(route(LOT, regles, 'rien', ...EN_OBJET))).toEqual([]);
      expect(erreurs(route(LOT, regles, '[]', ...EN_LISTE))).toEqual([]);
    }
    const page = (source: string) => genererProjetMoteur(compiler(source).application! as never, { nom: 'E', source: 'a', adresse: 'https://s.exemple.org' } as never).get('src/couches/accueil.js') as string;
    expect(page(route(LOT, DEUX, 'rien', ...EN_OBJET))).not.toContain("dans: 'lignes'");
    expect(page(route(LOT, DEUX, '[]', ...EN_LISTE))).toContain("dans: 'lignes'");
  });
  it('un champ renommé avec « depuis » se reconnaît aussi', () => {
    expect(erreurs(route(['suivant : texte', 'toutes : liste de ligne_lue depuis "lignes"'], DEUX, 'rien', '>si recu n\'est pas rien :', '>>texte "{recu.suivant}"'))).toEqual([]);
  });
  it('un détail qui se lit avec son identifiant ne prend pas la place de la liste', () => {
    // « lire un lot » est ici la fiche d'une ligne (avec id …) : rien ne dit qu'elle contient la liste.
    expect(erreurs(route(['suivant : texte'], DEUX, 'rien', '>si recu n\'est pas rien :', ...EN_LISTE.map((l) => `>${l}`)))).toEqual([]);
    expect(erreurs(route(['suivant : texte'], ['lire un lot', 'lire une liste de lot'], 'rien', '>si recu n\'est pas rien :', '>>pour chaque l dans recu :', '>>>texte l.suivant'))).toEqual([]);
  });
});
