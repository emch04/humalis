import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « … hors ligne » vers une source : la même fin de phrase que vers une route du serveur, élargie. La modification reste
 * sur l'appareil avec ce qu'elle a changé à l'écran, et part au retour du serveur.
 */
const SOURCE = [
  'source "atelier" :', '>adresse "https://api.exemple.fr"', '>session astratra', '>enveloppe ""',
  '>donnee personne :', '>>nom : texte', '>donnee dossier :', '>>profil : personne',
  '>donnee avis :', '>>titre : texte', '>>lue : booleen', '>donnee lot :', '>>avis : liste de avis',
  '>donnee compteur :', '>>nonLues : nombre',
  '>route "profil" :', '>>lire un dossier', '>>modifier personne',
  '>route "avis" :', '>>lire un lot',
  '>route "non-lues" :', '>>lire un compteur',
  '>route "avis/:id" :', '>>supprimer avis',
  '>route "avis/:id/lue" :', '>>creer compteur', '>>supprimer avis', '',
];
const page = (...lignes: string[]) => programme(
  ...SOURCE, 'variable compte = rien avec partagee', 'variable compteur = rien avec partagee', 'variable lignes = [] avec partagee', '',
  'page "accueil" :', '>titre "Accueil"', '>variable lot = rien',
  '>quand la page se charge :', '>>envoyer requete vers "profil" de la source "atelier" dans compte', '>>envoyer requete vers "non-lues" de la source "atelier" dans compteur',
  '>>envoyer requete vers "avis" de la source "atelier" dans lot', ">>si lot n'est pas rien :", '>>>changer lignes par lot.avis',
  ...lignes,
);
const clic = (...lignes: string[]) => page('>pour chaque ligne_lue dans lignes :', '>>bouton "Lire"', '>>quand l\'utilisateur clique sur "Lire" :', ...lignes.map((l) => `>>>${l}`));

describe('ce que le compilateur accepte', () => {
  it('« changer compte.nom par … » : une variable nommée « compte » a des champs, comme les autres', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>variable compte = fiche avec nom "Ada" et ville (fiche avec rue "Bleue")', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>changer compte.nom par "Lin"', '>>changer compte.ville.rue par "Verte"'))).toEqual([]);
  });
  it.each([
    ['un envoi sans champ', 'envoyer requete vers "avis/{ligne_lue.id}/lue" de la source "atelier" hors ligne'],
    ['une modification', 'modifier profil_lu dans "profil" de la source "atelier" avec nom = "Ada" hors ligne'],
    ['une suppression', 'supprimer ligne_lue de "avis/:id" de la source "atelier" hors ligne'],
    ['une suppression qui n’est pas celle de la fiche', 'supprimer ligne_lue de "avis/:id/lue" de la source "atelier" hors ligne'],
  ])('%s', (_, ligne) => expect(erreurs(clic("si compte n'est pas rien :", '>calcul profil_lu = compte.profil', `>${ligne}`))).toEqual([]));
  it('avec des champs, vers une route qui crée', () => {
    expect(erreurs(programme('source "s" :', '>adresse "https://api.exemple.fr"', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>creer note', '', 'page "a" :', '>titre "A"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>envoyer requete vers "notes" de la source "s" avec texte = "x" hors ligne'))).toEqual([]);
  });
});

describe('ce qu’il refuse, et pourquoi', () => {
  it('la réponse n’arrivera que plus tard : pas de « dans »', () => {
    expect(erreurs(clic('envoyer requete vers "avis/{ligne_lue.id}/lue" de la source "atelier" dans compteur hors ligne')).join('\n')).toMatch(/« hors ligne » se met sur un envoi.* sans « dans »/);
  });
  it('une lecture n’a rien à garder', () => {
    expect(erreurs(clic('envoyer requete vers "profil" de la source "atelier" hors ligne')).join('\n')).toMatch(/« hors ligne » se met sur un envoi/);
  });
  it('« supprimer tout » ne part jamais tout seul, plus tard', () => {
    const tout = programme('source "s" :', '>adresse "https://api.exemple.fr"', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>lire une liste de note', '>>supprimer tout', '', 'page "a" :', '>titre "A"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>confirmer "Tout effacer ?" :', '>>>supprimer tout dans "notes" de la source "s" hors ligne');
    expect(erreurs(tout).join('\n')).toMatch(/« supprimer tout » ne se garde pas pour plus tard/);
  });
  it('un secret n’attend jamais dans la file : un mot de passe tapé, une variable « memorisee en secret », même au milieu d’un calcul', () => {
    const envoi = (valeur: string, fin = ' hors ligne', adresse = 'notes') => erreurs(programme('source "s" :', '>adresse "https://api.exemple.fr"', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>creer note', '>route "notes/:cle" :', '>>creer note', '',
      'variable jeton = "" avec partagee et memorisee en secret', 'page "a" :', '>titre "A"', '>champ mot de passe "Code"', '>champ "Nom"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', `>>envoyer requete vers "${adresse}" de la source "s" avec texte = ${valeur}${fin}`)).join('\n');
    expect(envoi('champ "Code"')).toMatch(/un secret ne se garde pas « hors ligne » : le champ « Code » est un mot de passe/);
    expect(envoi('"clé {jeton}"')).toMatch(/un secret ne se garde pas « hors ligne » : la variable « jeton » est « memorisee en secret »/);
    expect(envoi('"x"', ' hors ligne', 'notes/{jeton}')).toMatch(/un secret ne se garde pas « hors ligne »/);
    expect(envoi('champ "Nom"')).toBe('');
    expect(envoi('champ "Code"', '')).toBe('');
  });
  it('vers la route du serveur de ce fichier, le secret est refusé aussi', () => {
    const f = programme('serveur "s" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>tout le monde peut creer note', '', 'page "a" :', '>titre "A"', '>champ mot de passe "Code"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>envoyer requete vers "notes" avec texte = champ "Code" hors ligne');
    expect(erreurs(f).join()).toMatch(/un secret ne se garde pas « hors ligne »/);
  });
  it('vers une route du serveur de ce fichier, rien ne change', () => {
    const f = programme('serveur "s" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>tout le monde peut creer note', '>>tout le monde peut lire note', '', 'page "a" :', '>titre "A"', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>envoyer requete vers "notes" avec texte = "x" hors ligne');
    expect(erreurs(f)).toEqual([]);
  });
});

type Objet = Record<string, any>;
const actionsDe = (source: string, declencheur: string): { application: Objet; actions: Objet[] } => {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  const lue = pourLaCible(application!, 'apple') as unknown as Objet;
  const trouver = (v: any): Objet[] => (Array.isArray(v) ? v.flatMap(trouver) : v && typeof v === 'object' ? [...(v.declencheur === declencheur ? [v] : []), ...Object.values(v).flatMap(trouver)] : []);
  return { application: lue, actions: trouver(lue.ecrans)[0]!.actions };
};
const envoi = (actions: Objet[]): Objet => {
  const trouver = (v: any): Objet | undefined => {
    if (!v || typeof v !== 'object') return undefined;
    if (v.enAttente === true) return v;
    for (const x of Object.values(v)) { const t = trouver(x); if (t) return t; }
    return undefined;
  };
  return trouver(actions)!;
};

describe('ce que l’envoi garde de l’écran', () => {
  const LUE = 'envoyer requete vers "avis/{ligne_lue.id}/lue" de la source "atelier" hors ligne';
  it('une photo des variables changées avant l’envoi, prise au début de l’événement', () => {
    const { actions } = actionsDe(clic('changer ligne_lue.lue par vrai', "si compteur n'est pas rien :", '>changer compteur.nonLues par compteur.nonLues - 1', LUE), 'clic');
    expect(actions[0]).toMatchObject({ type: 'photoEcran', variables: [{ nom: 'lignes', forme: ['avis'] }, { nom: 'compteur', forme: 'compteur' }] });
    expect(envoi(actions).photo).toBe(actions[0].numero);
  });
  it('rien de changé à l’écran avant l’envoi : pas de photo', () => {
    const { actions } = actionsDe(clic(LUE, 'changer ligne_lue.lue par vrai'), 'clic');
    expect(actions.some((a) => a.type === 'photoEcran')).toBe(false);
    expect(envoi(actions).photo).toBeUndefined();
  });
  it('une réponse neuve n’est pas un geste : la photo se reprend après elle, et après chaque envoi', () => {
    const { actions } = actionsDe(clic('envoyer requete vers "non-lues" de la source "atelier" dans compteur', "si compteur n'est pas rien :", '>changer compteur.nonLues par 1', `>${LUE}`, '>changer compteur.nonLues par 0', `>${LUE}`), 'clic');
    expect(actions.map((a) => [a.type, a.encore === true])).toEqual([['photoEcran', false], ['requete', false], ['photoEcran', true], ['si', false]]);
    expect(actions[3].alors.map((a: Objet) => [a.type, a.encore === true])).toEqual([['affectation', false], ['requete', false], ['photoEcran', true], ['affectation', false], ['requete', false]]);
  });
  it('« filtrer lignes … » retire des fiches ; « changer lignes par [] » n’en retire aucune', () => {
    const { actions } = actionsDe(clic('changer lignes par filtrer lignes avec (item donne item.id est different de ligne_lue.id)', LUE), 'clic');
    expect(actions[0]).toMatchObject({ type: 'photoEcran', variables: [{ nom: 'lignes' }] });
    expect(actionsDe(clic('changer lignes par []', LUE), 'clic').actions[0].type).toBe('affectation');
  });
  it('une fonction qui change une variable partagée, puis envoie, prend sa propre photo', () => {
    const source = page('>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>tout_lire()').replace('page "accueil" :', ['fonction tout_lire :', '    pour chaque ligne_lue dans lignes :', '        changer ligne_lue.lue par vrai', '    essayer :', '        envoyer requete vers "avis/tous/lue" de la source "atelier" hors ligne', '    si erreur :', '        afficher erreur raison', '', 'page "accueil" :'].join('\n'));
    const { application, actions } = actionsDe(source, 'clic');
    const texte = JSON.stringify([actions, application.fonctions]);
    expect(texte).toMatch(/"type":"photoEcran","numero":\d+,"variables":\[\{"nom":"lignes","repere":"lignes","forme":\["avis"\]\}\]/);
  });
  it('chaque lecture dit la forme de sa réponse, et les variables qu’elle remplit', () => {
    const { application, actions } = actionsDe(clic(LUE), 'chargement');
    expect(actions.filter((a) => a.type === 'requete').map((a) => a.pose)).toEqual([
      { forme: 'dossier', variables: [{ nom: 'compte', repere: 'compte', chemin: [] }] },
      { forme: 'compteur', variables: [{ nom: 'compteur', repere: 'compteur', chemin: [] }] },
      { forme: 'lot', variables: [{ nom: 'lot', repere: 'accueil.lot', chemin: [] }, { nom: 'lignes', repere: 'lignes', chemin: ['avis'] }] },
    ]);
    expect(application.envoisGardes.formes).toEqual({ dossier: { profil: 'personne' }, personne: {}, avis: {}, lot: { avis: ['avis'] }, compteur: {} });
  });
  it('la liste blanche : seules les adresses écrites « hors ligne » pourront partir de la file', () => {
    const { application } = actionsDe(clic(LUE, 'supprimer ligne_lue de "avis/:id" de la source "atelier" hors ligne', "si compte n'est pas rien :", '>calcul moi = compte.profil', '>modifier moi dans "profil" de la source "atelier" avec nom = "x" hors ligne'), 'clic');
    expect(application.envoisGardes.permis).toEqual([
      { source: 'atelier', methode: 'POST', adresse: 'avis/*/lue' },
      { source: 'atelier', methode: 'DELETE', adresse: 'avis/*' },
      { source: 'atelier', methode: 'PATCH', adresse: 'profil' },
    ]);
  });
  it('sur le web, une page et un composant relisent leur chargement après un refus', async () => {
    const { genererProjetMoteur } = await import('../src/cibles/moteur/projet.js');
    const chargement = ['>quand la page se charge :', '>>envoyer requete vers "profil" de la source "atelier" dans compte'];
    const f = genererProjetMoteur(pourLaCible(compiler(programme(...SOURCE, 'variable compte = rien avec partagee', '', 'composant "Fiche" :', ...chargement, '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', ">>si compte n'est pas rien :", '>>>calcul moi = compte.profil', '>>>changer compte.profil.nom par "x"', '>>>modifier moi dans "profil" de la source "atelier" avec nom = "x" hors ligne', '', 'page "accueil" :', '>titre "A"', ...chargement, '>Fiche')).application!, 'web'), { nom: 'e', adresse: 'http://localhost', source: 'a.humalis' });
    expect(f.get('src/couches/accueil.js')).toMatch(/relireApresRefus\(auChargement\);/);
    expect(f.get('src/humalis/composants.js')).toMatch(/relireApresRefus\(/);
  });
  it('sans « hors ligne » vers une source, rien ne change', () => {
    const { application, actions } = actionsDe(page(), 'chargement');
    expect(application.envoisGardes).toBeUndefined();
    expect(JSON.stringify(actions)).not.toMatch(/"pose"/);
  });
});
