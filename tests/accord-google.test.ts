import { describe, expect, it } from 'vitest';
import { verifierAccordPourLaCible } from '../src/cibles/appareil.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * « demander un accord a google dans accord » : dans une application Mac ou Windows, la page de Google s'ouvre dans le navigateur,
 * et la page reçoit trois valeurs (code, preuve, retour) que son serveur échange. Aucun jeton n'arrive dans l'application.
 */
const SERVEUR = ['serveur "carnet" :', '>connexion google', '>donnee demande :', '>>code : texte', '>>preuve : texte', '>>retour : texte', '>route "echange" :', '>>tout le monde peut creer demande', ''];
const PAGE = (corps: string[], serveur = SERVEUR, variable = 'accord = rien') => programme(...serveur, 'page "accueil" :', `>variable ${variable}`, '>titre "Connexion"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', ...corps.map((l) => `>>${l}`));
const ENVOI = 'envoyer requete vers "echange" avec code = accord.code et preuve = accord.preuve et retour = accord.retour';
const SIMPLE = PAGE(['demander un accord a google dans accord', ENVOI]);
const ESSAI = PAGE(['essayer :', '>demander un accord a google dans accord', `>${ENVOI}`, 'si erreur :', '>afficher "{raison}"']);
/** Une phrase mal écrite s'arrête à la lecture. */
const dits = (s: string) => compiler(s).diagnostics.map((d) => d.message).join();
const app = (s: string) => compiler(s).application!;
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');

/** Une API qui a ses propres règles : elle donne l'identifiant public de Google, et échange elle-même le code. */
const API = ['source "api" :', '>adresse "https://api.exemple.org"', '>donnee reglage :', '>>googleClientId : texte', '>route "externes" :', '>>lire reglage', '>donnee demande :', '>>code : texte', '>>preuve : texte', '>>retour : texte', '>>resterConnecte : booleen', '>route "google/echange" :', '>>creer demande', ''];
const PAR_API = programme(...API, 'page "accueil" :', '>variable accord = rien', '>variable externes = rien', '>variable rester = vrai', '>quand la page se charge :', '>>envoyer requete vers "externes" de la source "api" dans externes', '>titre "Connexion"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>si externes est different de rien :',
  '>>>demander un accord a google avec identifiant externes.googleClientId dans accord', '>>>envoyer requete vers "google/echange" de la source "api" avec code = accord.code et preuve = accord.preuve et retour = accord.retour et resterConnecte = rester');

describe('demander un accord a google — la phrase', () => {
  it('avec l’identifiant donné par une API : sans serveur Humalis', () => {
    expect(erreurs(PAR_API)).toEqual([]);
    expect(dits(PAGE(['demander un accord a google avec identifiant dans accord']))).toContain('avec identifiant externes.googleClientId dans accord');
    expect(dits(PAGE(['demander un accord a google avec code "x" dans accord']))).toContain('avec identifiant externes.googleClientId dans accord');
    expect(erreurs(PAGE(['demander un accord a google avec identifiant 12 dans accord'])).join()).toContain("l'identifiant de Google est un nombre");
    expect(erreurs(PAR_API.replace(' avec identifiant externes.googleClientId', '')).join()).toMatch(/un bloc serveur "…" :\. Une API le donne elle-même/);
  });
  it('se lit dans un événement, et ses trois valeurs partent dans une requête', () => {
    expect(erreurs(SIMPLE)).toEqual([]);
    expect(erreurs(ESSAI)).toEqual([]);
  });
  it('mal écrite, hors d’un événement, sans variable ou sans « connexion google » : une phrase le dit', () => {
    expect(dits(PAGE(['demander un accord a google']))).toContain('demander un accord a google dans accord');
    expect(dits(PAGE(['demander un accord a apple dans accord']))).toContain('demander un accord a google dans accord');
    expect(erreurs(PAGE(['demander un accord a google dans inconnue'])).join()).toContain('inconnue');
    expect(erreurs(PAGE(['demander un accord a google dans accord'], SERVEUR, 'accord = ""')).join()).toMatch(/un objet avec code, preuve et retour/);
    expect(erreurs(programme(...SERVEUR, 'page "a" :', '>variable accord = rien', '>titre "A"', '>demander un accord a google dans accord')).join()).toContain('demander un accord a google');
    expect(erreurs(PAGE(['demander un accord a google dans accord'], SERVEUR.filter((l) => l !== '>connexion google'))).join()).toMatch(/ajoutez la ligne « connexion google » dans le serveur "carnet"/);
  });
  it('« accord » reste un nom ordinaire', () => {
    expect(erreurs(programme('page "a" :', '>variable accord = "oui"', '>titre "A"', '>texte accord'))).toEqual([]);
  });
  it('ailleurs que sur Mac et Windows : refusée avec la marche à suivre', () => {
    for (const cible of ['web', 'desktop', 'statique', 'android']) expect(verifierAccordPourLaCible(app(SIMPLE), cible).map((d) => d.gravite + d.message).join()).toMatch(/^erreur.*sur macos et windows.*se connecter avec google/);
    for (const cible of ['apple', 'windows']) expect(verifierAccordPourLaCible(app(SIMPLE), cible)).toEqual([]);
  });
});

describe('demander un accord a google — les applications', () => {
  it('l’identifiant de l’API part au navigateur, sans rien demander d’autre', () => {
    expect(tout(genererProjetApple(app(PAR_API), options).fichiers, /\.swift$/)).toMatch(/await Session\.commun\.accordGoogleOuDire\(identifiant: .*googleclientid.*\) else/i);
    expect(tout(genererProjetWindows(app(PAR_API), options).fichiers as never, /\.cs$/)).toMatch(/ConnexionGoogleHumalis\.Accord\(false, .*googleclientid.*\);/i);
  });
  it('Mac : le navigateur, l’écoute locale et son droit ; refusée, la suite s’arrête', () => {
    const { fichiers } = genererProjetApple(app(SIMPLE), options);
    expect(tout(fichiers, /\.swift$/)).toMatch(/guard let (accord\d+) = await Session\.commun\.accordGoogleOuDire\(\) else \{ return \}\n\s+accord = \1/);
    expect(tout(fichiers, /Connexions\.swift$/)).toContain('final class RetourLocalHumalis');
    expect(tout(fichiers, /\.entitlements$/)).toContain('com.apple.security.network.server');
    expect(tout(genererProjetApple(app(ESSAI), options).fichiers, /\.swift$/)).toMatch(/accord = try await Session\.commun\.accordGoogle\(\)/);
  });
  it('Windows', () => {
    const r = genererProjetWindows(app(SIMPLE), options);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(r.fichiers.has('Humalis/ConnexionGoogle.cs')).toBe(true);
    expect(tout(r.fichiers as never, /\.cs$/)).toMatch(/var (hAccord\d+) = await ConnexionGoogleHumalis\.Accord\(false\);\s+if \(\1 is null\) return;/);
    expect(tout(genererProjetWindows(app(ESSAI), options).fichiers as never, /\.cs$/)).toMatch(/ConnexionGoogleHumalis\.Accord\(true\)/);
  });
});
