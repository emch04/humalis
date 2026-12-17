import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pageJouable } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/**
 * Un champ « obligatoire » écrit dans un « si » faux bloquait l'envoi, avec « Le champ « X » est obligatoire. », alors qu'il
 * n'était pas à l'écran. Seuls les champs affichés sont vérifiés ; un champ caché vaut vide ; réapparu, il est de nouveau vérifié.
 */
const FORMULAIRE = (d = '>') => [
  `${d}variable genre = "a"`, `${d}variable avance = faux`,
  `${d}fenetre "Cle" :`, `${d}>formulaire "valeur" :`,
  `${d}>>champ "Nom" avec obligatoire`,
  `${d}>>si genre est egal a "a" :`, `${d}>>>champ texte long "Cle privee" avec obligatoire`, `${d}>>>si avance :`, `${d}>>>>champ nombre "Jours" avec obligatoire et minimum 1 et maximum 30`,
  `${d}>>sinon :`, `${d}>>>champ mot de passe "Nouvelle valeur" avec obligatoire`, `${d}>>>champ email "Copie"`,
  `${d}>>bloc avec nom "plus" :`, `${d}>>>champ "Plus" avec obligatoire`, `${d}>>bouton "Garder"`,
  `${d}quand le formulaire "valeur" est soumis :`, `${d}>afficher "[{champ "Nom"}|{champ "Cle privee"}|{champ "Nouvelle valeur"}|{champ "Copie"}]"`,
  ...[['Autre', 'changer genre par "b"'], ['Retour', 'changer genre par "a"'], ['Avance', 'changer avance par vrai'], ['Cacher', 'cacher "plus"'], ['Montrer', 'montrer "plus"']].flatMap(([b, a]) => [`${d}bouton "${b}"`, `${d}quand l'utilisateur clique sur "${b}" :`, `${d}>${a}`]),
];
const SERVEUR = ['serveur "s" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>tout le monde peut lire note', ''];
const LIRE = ['>variable notes = []', '>quand la page se charge :', '>>envoyer requete vers "notes" dans notes'];
const PAGE = programme(...SERVEUR, 'page "accueil" :', '>titre "Essai"', ...LIRE, ...FORMULAIRE());
const COMPOSANT = programme(...SERVEUR, 'composant "Cle" :', '>parametre p', ...FORMULAIRE(), '', 'page "accueil" :', '>titre "Essai"', ...LIRE, '>Cle avec p 1');
afterEach(() => { vi.unstubAllGlobals(); });

describe('un champ qui n’est pas à l’écran ne bloque pas l’envoi', () => {
  for (const [ou, source, composant] of [['une page', PAGE, undefined], ['un composant, dans une fenêtre', COMPOSANT, { nom: 'Cle', proprietes: { p: 1 } }]] as const) {
    it(`web, dans ${ou}`, async () => {
      expect(compiler(source).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const p = await pageJouable(source, () => ({}), 'accueil', composant);
      // Chaque boîte, par le nom que la page lui donne : un champ d'un « si » n'est pas encore dessiné ici.
      const noms = [...p.page.matchAll(/const champ(\w+) = signal/g)].map((m) => m[1]!);
      const boite = (nom: string) => p.boites[noms.indexOf(nom)]!;
      const envoyer = () => p.jouer('quandSoumisValeur');
      const [nom, cle, jours, mdp, copie, plus] = ['Nom', 'ClePrivee', 'Jours', 'NouvelleValeur', 'Copie', 'Plus'].map(boite);
      nom!.v = 'n'; plus!.v = 'p';
      // Négatif : affiché et vide, il bloque toujours.
      expect((await envoyer())[0]).toMatch(/^erreur .*Cle privee.*obligatoire/);
      cle!.v = 'secret';
      expect(await envoyer()).toEqual(['info [n|secret||]']);
      nom!.v = 'n'; plus!.v = 'p'; cle!.v = 'secret';
      await p.jouer('quandCliqueAvance');
      expect((await envoyer())[0]).toMatch(/^erreur .*Jours/);
      jours!.v = '99';
      expect((await envoyer())[0]).toMatch(/^erreur .*Jours/);
      // L'autre branche : la clé tapée avant ne part pas, et « Jours » (99, hors des bornes) ne compte plus.
      await p.jouer('quandCliqueAutre');
      expect((await envoyer())[0]).toMatch(/^erreur .*Nouvelle valeur/);
      mdp!.v = 'x'; copie!.v = 'pas une adresse';
      expect((await envoyer())[0]).toMatch(/^erreur .*Copie|adresse/);
      copie!.v = '';
      const recu = await envoyer();
      expect(recu).toEqual(['info [n||x|]']);
      // Réapparu : de nouveau vérifié.
      nom!.v = 'n'; plus!.v = 'p';
      await p.jouer('quandCliqueRetour');
      expect((await envoyer())[0]).toMatch(/^erreur .*Cle privee.*obligatoire/);
    });
  }
  it('web : un bloc que « cacher » a retiré', async () => {
    const p = await pageJouable(PAGE, () => ({}));
    const noms = [...p.page.matchAll(/const champ(\w+) = signal/g)].map((m) => m[1]!);
    const remplir = () => { for (const n of ['Nom', 'ClePrivee']) p.boites[noms.indexOf(n)]!.v = 'x'; };
    // « montrer "plus" » existe dans la page : le bloc est caché au départ.
    remplir();
    expect((await p.jouer('quandSoumisValeur'))[0]).toMatch(/^info/);
    remplir();
    await p.jouer('quandCliqueMontrer');
    expect((await p.jouer('quandSoumisValeur'))[0]).toMatch(/^erreur .*Plus/);
    await p.jouer('quandCliqueCacher');
    expect((await p.jouer('quandSoumisValeur'))[0]).toMatch(/^info/);
  });

  const a = () => compiler(programme('page "accueil" :', '>titre "Essai"', ...FORMULAIRE())).application! as never;
  const options = { nom: 'Essai', source: 'a.humalis' } as never;
  const tout = (f: Map<string, unknown>, m: RegExp) => [...f].filter(([n]) => m.test(n)).map(([, v]) => v).join('\n');
  it('les autres cibles : la même condition devant chaque vérification, et le champ caché vidé', () => {
    const swift = tout(genererProjetApple(a(), options).fichiers, /PageAccueil\.swift$/);
    expect(swift).toContain('if !(((genre == "a"))) { champClePrivee = "" }');
    expect(swift).toMatch(/if \(\(genre == "a"\)\) && \(estVideHumalis\(champClePrivee\)\)/);
    expect(swift).toMatch(/if \(\(genre == "a"\) && avance\) && \(/);
    expect(swift).toMatch(/if \(!\(\(genre == "a"\)\)\) && \(estVideHumalis\(champNouvelleValeur/);
    expect(swift).toMatch(/if visibilite\["\w+"\] == true && \(estVideHumalis\(champPlus/);
    const kotlin = tout(genererProjetAndroid(a(), options).fichiers, /PageAccueil\.kt$/);
    expect(kotlin).toContain('if (!((egal(genre, "a")))) champClePrivee = ""');
    expect(kotlin).toMatch(/if \(\(!\(egal\(genre, "a"\)\)\) && \(champNouvelleValeur\.isBlank/);
    const cs = tout(genererProjetWindows(a(), options).fichiers, /PageAccueil\.cs$/);
    expect(cs).toMatch(/if \(!\(\(V\.Egal\(genre\.Lire\(\), "a"\)\)\)\) champClePrivee\.Ecrire\(""\);/);
    expect(cs).toMatch(/&& \(.*champNouvelleValeur\.Valeur/);
    const statique = tout(genererProjetStatique(a(), options) as never, /\.js$/);
    expect(statique).toMatch(/if \(!\(\(genre === 'a'\)\)\) champClePrivee = '';/);
  });
  it('un champ dans une boucle, dont la condition lit la ligne : toujours vérifié, comme avant', () => {
    const r = compiler(programme('page "accueil" :', '>titre "T"', '>variable l = ["a"]', '>formulaire "f" :', '>>pour chaque x dans l :', '>>>si x est egal a "a" :', '>>>>champ "Nom" avec obligatoire', '>>bouton "Ok"', '>quand le formulaire "f" est soumis :', '>>afficher "ok"'));
    if (r.application) expect(tout(genererProjetApple(r.application as never, options).fichiers, /PageAccueil\.swift$/)).not.toMatch(/if .*\bx ==.*champNom/);
  });
  it('une condition qui lit une variable de bloc ou la ligne d’une boucle : relue à l’envoi, sans nom inconnu', async () => {
    const source = programme(...SERVEUR, 'page "accueil" :', '>titre "T"', ...LIRE, '>variable compte = fiche avec sorte "a"', '>bouton "Autre"', '>quand l\'utilisateur clique sur "Autre" :', '>>changer compte par fiche avec sorte "b"',
      '>bloc :', '>>variable c = compte.sorte', '>>variable d = c', '>>formulaire "f" :', '>>>champ "Nom"', '>>>si d est egal a "a" :', '>>>>champ "Code" avec obligatoire', '>>>bouton "Ok"', '>quand le formulaire "f" est soumis :', '>>afficher "[{champ "Code"}]"');
    expect(compiler(source).diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const p = await pageJouable(source, () => ({}));
    expect((await p.jouer('quandSoumisF'))[0]).toMatch(/^erreur .*Code/);
    await p.jouer('quandCliqueAutre');
    expect(await p.jouer('quandSoumisF')).toEqual(['info []']);
    const boucle = programme('page "accueil" :', '>titre "T"', '>variable l = ["a", "b"]', '>pour chaque x dans l :', '>>formulaire "f" :', '>>>si x est egal a "a" :', '>>>>champ "Code" avec obligatoire', '>>>bouton "Ok"', '>>quand le formulaire "f" est soumis :', '>>>afficher "{x}"');
    const r = compiler(boucle);
    if (r.application) for (const cible of [genererProjetApple, genererProjetAndroid]) expect(tout(cible(r.application as never, options).fichiers, /PageAccueil/)).toMatch(/func? ?n? ?quandSoumis\w*\((_ )?x: /);
  });
  it('un « calcul » de bloc, un paramètre de composant : relus à l’envoi, sur toutes les cibles', async () => {
    // Le calcul n'existe que dans la couche du « si » : l'envoi s'arrêtait sur « c is not defined ».
    const corps = (d: string) => [`${d}fenetre "F" :`, `${d}>formulaire "f" :`, `${d}>>si c.secret :`, `${d}>>>champ "Code" avec obligatoire`, `${d}>>champ "Mot" avec obligatoire`, `${d}>>bouton "Envoyer"`,
      `${d}quand le formulaire "f" est soumis :`, `${d}>afficher "[{champ "Code"}|{champ "Mot"}]"`, `${d}bouton "Ouvrir"`, `${d}quand l'utilisateur clique sur "Ouvrir" :`, `${d}>montrer "F"`];
    const calcul = programme(...SERVEUR, 'type Dossier :', '>secret : booleen', '', 'page "accueil" :', ...LIRE, '>variable fiche = Dossier avec secret faux', '>variable vu = ""', '>titre "Essai"', '>si vu est egal a "" :', '>>calcul c = fiche', ...corps('>>'));
    const parametre = programme(...SERVEUR, 'type Dossier :', '>secret : booleen', '', 'composant "Cle" :', '>parametre c', ...corps('>'), '', 'page "accueil" :', '>titre "Essai"', ...LIRE, '>Cle avec c (Dossier avec secret faux)');
    for (const [source, composant] of [[calcul, undefined], [parametre, { nom: 'Cle', proprietes: { c: { secret: false } } }]] as const) {
      const r = compiler(source);
      expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      const p = await pageJouable(source, () => ({}), 'accueil', composant);
      const envoi = /function quandSoumisF\(\) \{[\s\S]*?\n  \}/.exec(p.page)![0];
      if (!composant) expect(envoi).not.toMatch(/\bc\.v\b/);
      if (composant) {
        // Exécuté : le paramètre est là, le champ caché vaut vide et ne bloque pas.
        const noms = [...p.page.matchAll(/const champ(\w+) = signal/g)].map((m) => m[1]!);
        p.boites[noms.indexOf('Mot')]!.v = 'm';
        p.boites[noms.indexOf('Code')]!.v = 'oublie';
        expect(await p.jouer('quandSoumisF')).toEqual(['info [|m]']);
      } else expect(envoi).toContain('if (!((fiche.v.secret === true))) champCode.v = \'\';');
      const fichier = composant ? /ComposantCle\.(swift|kt|cs)$/ : /PageAccueil\.(swift|kt|cs)$/;
      const swift = tout(genererProjetApple(r.application as never, options).fichiers, fichier);
      expect(swift).toContain(composant ? 'if !((c.secret)) { champCode = "" }' : 'if !((fiche.secret)) { champCode = "" }');
      expect(tout(genererProjetAndroid(r.application as never, options).fichiers, fichier)).toMatch(/champCode = ""/);
      expect(tout(genererProjetWindows(r.application as never, options).fichiers, fichier)).toMatch(/champCode\.Ecrire\(""\)/);
    }
  });
});
