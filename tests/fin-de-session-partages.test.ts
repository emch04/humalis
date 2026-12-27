import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

/**
 * À l'expiration de la session, les variables partagées gardaient le profil, les projets et les clés, en clair dans le
 * navigateur, sur l'écran de connexion. À la fin de la session, ce qui a été lu sur le serveur reprend sa valeur de départ ; ce
 * que la personne a choisi elle-même reste.
 */
const SOURCE = programme(
  'variable profil = rien avec partagee', 'variable projets = [] avec partagee et memorisee', 'variable theme_choisi = "clair" avec partagee et memorisee', '',
  'source "s" :', '>adresse "https://api.exemple.org"', '>session astratra', '>donnee fiche :', '>>nom : texte', '>route "profil" :', '>>lire une fiche', '>route "projets" :', '>>lire une liste de fiche', '',
  'composant "Lecture" :', '>quand la page se charge :', '>>envoyer requete vers "profil" de la source "s" dans profil', '>>envoyer requete vers "projets" de la source "s" dans projets', '>texte "x"', '',
  'page "accueil" reservee a connecte sinon vers "entree" :', '>titre "T"', '>Lecture', '>texte "{nombre de projets}"', '>si profil est different de rien :', '>>texte profil.nom', '>bouton "Sombre"', '>quand l\'utilisateur clique sur "Sombre" :', '>>changer theme_choisi par "sombre"', '',
  'page "entree" :', '>titre "Entrée"', '>formulaire "connexion" :', '>>champ email "Adresse"', '>>champ mot de passe "Mot de passe"', '>>bouton "Entrer"', '>quand le formulaire "connexion" est soumis :', '>>se connecter avec champ "Adresse" et champ "Mot de passe"',
);
const r = compiler(SOURCE);
const options = { nom: 'Essai', source: 'a.humalis' };
const tout = (fichiers: Map<string, unknown>, motif: RegExp) => [...fichiers].filter(([n]) => motif.test(n)).map(([, c]) => String(c)).join('\n');

describe('à la fin de la session, rien de privé ne reste', () => {
  it('compile', () => expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]));
  it('web : les variables lues sur le serveur reprennent leur valeur de départ, le choix de la personne reste', () => {
    const f = genererProjetMoteur(r.application!, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' });
    const partages = tout(f, /partages\.js$/);
    const fin = /addEventListener\?\.\('humalis:fin-de-session', \(\) => \{([\s\S]*?)\}\);/.exec(partages)![1]!;
    expect(fin).toContain('profil.v = null;');
    expect(fin).toContain('projets.v = [];');
    expect(fin).not.toContain('themeChoisi');
    const serveur = tout(f, /serveur\.js$/);
    // Déconnexion, suppression du compte, expiration (401 sans renouvellement), changement de compte.
    // Avec un serveur Humalis, l'expiration passe par finDeSession ; avec une source, par la relecture de la session.
    if (serveur.includes('function finDeSession()')) expect(serveur).toMatch(/function finDeSession\(\) \{[\s\S]*?finirDonneesPrivees\(\);/);
    expect(serveur).toContain("addEventListener?.('humalis:deconnexion', () => { oublierSessionLectures(); finirDonneesPrivees(); });");
    expect(serveur).toContain('if (avant !== null && String(apres) !== String(avant)) finirDonneesPrivees();');
  });
  it('site statique, Apple, Android et Windows', () => {
    const statique = tout(genererProjetStatique(r.application as never, options) as never, /\.js$/);
    expect(statique).toMatch(/addEventListener\('humalis:deconnexion', \(\) => \{\s*profil = null;\s*projets = \[\];\s*garder\(\);/);
    const swift = tout(genererProjetApple(r.application as never, options).fichiers, /Partage\.swift$/);
    expect(swift).toContain('Session.commun.quandSessionFermee.append { Partage.commun.oublierDonneesDuServeur() }');
    expect(/func oublierDonneesDuServeur\(\) \{([\s\S]*?)\n  \}/.exec(swift)![1]).toMatch(/profil = nil\s+projets = \[\]\s*$/);
    const kotlin = tout(genererProjetAndroid(r.application as never, options).fichiers, /Partage\.kt$/);
    expect(kotlin).toContain('init { Session.quandSessionFermee += { oublierDonneesDuServeur() } }');
    expect(kotlin).not.toMatch(/oublierDonneesDuServeur\(\) \{[^}]*themeChoisi/);
    const cs = tout(genererProjetWindows(r.application as never, options).fichiers, /Partage\.cs$/);
    expect(cs).toContain('static Partage() { Session.SessionFermee += OublierDonneesDuServeur; }');
    expect(cs).toMatch(/OublierDonneesDuServeur\(\)\s*\{\s*profil\.Ecrire\(\(object\?\)null\);\s*projets\.Ecrire/);
  });
  it('« memorisee en secret » part avec la personne ; un choix « memorisee » reste', () => {
    const app = () => compiler(programme(
      'source "s" :', '>adresse "https://api.exemple.org"', '>session astratra', '',
      'variable cle_perso = "" avec partagee et memorisee en secret', 'variable theme_choisi = "clair" avec partagee et memorisee', '',
      'page "accueil" reservee a connecte sinon vers "entree" :', '>titre "T"', '>texte cle_perso', '>texte theme_choisi', '>champ mot de passe "Clé"', '>bouton "Garder"', '>quand l\'utilisateur clique sur "Garder" :', '>>changer cle_perso par champ "Clé"', '>>changer theme_choisi par "sombre"', '>bouton "Sortir"', '>quand l\'utilisateur clique sur "Sortir" :', '>>se deconnecter', '',
      'page "entree" :', '>titre "Entrée"',
    ));
    expect(app().diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const corps = (code: string, debut: RegExp) => debut.exec(code)?.[1] ?? 'ABSENT';
    const produits = [
      corps(tout(genererProjetApple(app().application as never, options).fichiers, /Partage\.swift$/), /func oublierLaPersonne\(\) \{([\s\S]*?)\n  \}/),
      corps(tout(genererProjetAndroid(app().application as never, options).fichiers, /Partage\.kt$/), /fun oublierLaPersonne\(\) \{([\s\S]*?)\n {2,4}\}/),
      corps(tout(genererProjetWindows(app().application as never, options).fichiers, /Partage\.cs$/), /void OublierLaPersonne\(\)\s*\{([\s\S]*?)\n {4,8}\}/),
    ];
    for (const code of produits) { expect(code).toMatch(/clePerso/); expect(code).not.toMatch(/themeChoisi/); }
  });
  it('un secret gardé par une page (sans « partagee ») part du coffre avec la personne, même sa page fermée', () => {
    const app = (...debut: string[]) => compiler(programme(
      ...debut, 'page "accueil" :', '>titre "T"', '>lien "Coffre" vers "coffre"', '',
      'page "coffre" :', '>variable jeton_perso = "" avec memorisee en secret', '>variable vue = "liste" avec memorisee', '>titre "Coffre"', '>texte jeton_perso', '>texte vue', '>champ mot de passe "Jeton"', '>bouton "Garder"', '>quand l\'utilisateur clique sur "Garder" :', '>>changer jeton_perso par champ "Jeton"', '>>changer vue par "carte"',
    )).application as never;
    const compte = ['source "s" :', '>adresse "https://api.exemple.org"', '>session astratra', ''];
    const swift = (a: never) => tout(genererProjetApple(a, options).fichiers, /\.swift$/), kotlin = (a: never) => tout(genererProjetAndroid(a, options).fichiers, /\.kt$/), cs = (a: never) => tout(genererProjetWindows(a, options).fichiers, /\.cs$/);
    const effaces = [/for secret in \[([^\]]*)\] \{ Coffre\.effacer\(secret\) \}/, /for \(secret in listOf\(([^)]*)\)\) Coffre\.effacer\(secret\)/, /foreach \(var secret in new\[\] \{ ([^}]*) \}\) Coffre\.Ecrire\(secret, "null"\);/];
    [swift, kotlin, cs].forEach((produire, i) => {
      const code = produire(app(...compte)), cles = effaces[i]!.exec(code)?.[1] ?? '';
      expect(cles).toMatch(/^"[^"]*jeton_?perso"$/i);
      // La clé effacée est bien celle où la page garde son secret.
      expect(code.split(cles).length - 1).toBeGreaterThanOrEqual(2);
      // Sans compte, personne ne part : rien n'est écrit de plus.
      expect(produire(app())).not.toMatch(effaces[i]!);
    });
  });
  it('une application sans requête qui remplit une variable partagée n’écrit rien de plus', () => {
    const sans = compiler(programme('variable theme_choisi = "clair" avec partagee', '', 'page "accueil" :', '>titre "T"'));
    expect(tout(genererProjetMoteur(sans.application!, { nom: 'essai', adresse: 'http://localhost', source: 'a.humalis' }), /partages\.js$/)).not.toContain('fin-de-session');
    expect(tout(genererProjetApple(sans.application as never, options).fichiers, /Partage\.swift$/)).not.toContain('oublierDonneesDuServeur');
  });
});
