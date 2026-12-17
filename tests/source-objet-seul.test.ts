import { afterEach, describe, expect, it, vi } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { pageJouable } from './aide-page-web.js';
import { programme } from './analyse/aide.js';

/**
 * « modifier moi dans "profil" » : l'adresse désigne déjà l'objet. L'identifiant était ajouté à la fin quand même, et l'envoi
 * partait vers « profil/7 », ou vers « …/regles/incident/undefined ». Les adresses sont lues sur les vrais envois.
 */
const ROUTES = [
  '>route "profil" :', '>>lire un Lu', '>>modifier Profil', '>>supprimer Profil',
  '>route "o/:org/regles" :', '>>lire une liste de Regle', '>route "o/:org/regles/:type" :', '>>modifier Regle par remplacement', '>>supprimer Regle',
  '>route "orgs" :', '>>lire une liste de Org', '>route "orgs/:id" :', '>>supprimer Org', '>>modifier Org', '>route "orgs/:id/alertes/reglages" :', '>>modifier Org par remplacement', '>>supprimer Org',
  '>route "alertes/reglages" :', '>>modifier Org', '>route "notes" :', '>>creer Note', '>>supprimer Note', '>route "tickets" :', '>>lire un Note', '>>modifier Note',
];
const SOURCE = (evenements: string[], routes = ROUTES, entete: string[] = []) => programme(
  ...entete, 'source "c" :', '>adresse "https://api.exemple.org"', '>donnee Profil :', '>>id : texte', '>>prenom : texte', '>donnee Lu :', '>>profil : Profil', '>donnee Regle :', '>>type : texte', '>>active : booleen', '>donnee Org :', '>>id : texte', '>>nomCourt : texte', '>donnee Note :', '>>id : texte', ...routes, '',
  'page "accueil" :', '>variable lu = rien', '>variable regles = []', '>variable orgs = []', '>variable note = rien', '>titre "Essai"', ...evenements,
);
const clic = (nom: string, ...corps: string[]) => [`>bouton "${nom}"`, `>quand l'utilisateur clique sur "${nom}" :`, ...corps.map((l) => `>>${l}`)];
const ENVOIS: [string, string[], string[]][] = [
  ['Modprofil', ['si lu n\'est pas rien :', '>variable moi = lu.profil', '>modifier moi dans "profil" de la source "c" avec prenom = "Z"'], ['PATCH /profil']],
  ['Supprofil', ['si lu n\'est pas rien :', '>variable moi = lu.profil', '>supprimer moi de "profil" de la source "c" avec confirmation = "X"'], ['DELETE /profil']],
  ['Regle', ['pour chaque r dans regles :', '>modifier r dans "o/7/regles/{r.type}" de la source "c" avec active = faux'], ['PUT /o/7/regles/incident', 'PUT /o/7/regles/a%20b']],
  ['Supregle', ['pour chaque r dans regles :', '>supprimer r de "o/7/regles/{r.type}" de la source "c"'], ['DELETE /o/7/regles/incident', 'DELETE /o/7/regles/a%20b']],
  ['Liste', ['pour chaque o dans orgs :', '>supprimer o de "orgs" de la source "c"'], ['DELETE /orgs/o1']],
  ['Element', ['pour chaque o dans orgs :', '>supprimer o de "orgs/{o.id}" de la source "c"'], ['DELETE /orgs/o1']],
  ['Milieu', ['pour chaque o dans orgs :', '>modifier o dans "orgs/:id/alertes/reglages" de la source "c" avec nomCourt = o.nomCourt'], ['PUT /orgs/o1/alertes/reglages']],
  ['Donne', ['pour chaque o dans orgs :', '>supprimer o de "orgs/{o.id}/alertes/reglages" de la source "c"'], ['DELETE /orgs/o1/alertes/reglages']],
  ['Seule', ['pour chaque o dans orgs :', '>modifier o dans "alertes/reglages" de la source "c" avec nomCourt = "x"'], ['PATCH /alertes/reglages']],
  ['Creee', ['si note n\'est pas rien :', '>supprimer note de "notes" de la source "c"'], ['DELETE /notes/n1']],
  ['Lueparid', ['si note n\'est pas rien :', '>modifier note dans "tickets" de la source "c" avec texte = "x"'], ['PATCH /tickets/n1']],
];
const CHARGE = ['>quand la page se charge :', '>>envoyer requete vers "profil" de la source "c" dans lu', '>>envoyer requete vers "o/7/regles" de la source "c" dans regles', '>>envoyer requete vers "orgs" de la source "c" dans orgs', '>>envoyer requete vers "tickets" de la source "c" avec id "n1" dans note'];
const TOUT = SOURCE([...CHARGE, ...ENVOIS.flatMap(([nom, corps]) => clic(nom, ...corps))]);
const refus = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const REPONSES: Record<string, unknown> = { '/profil': { profil: { id: '7', prenom: 'A' } }, '/o/7/regles': [{ type: 'incident', active: true }, { type: 'a b', active: true }], '/orgs': [{ id: 'o1', nomCourt: 'N' }], '/tickets/n1': { id: 'n1' } };
afterEach(() => { vi.unstubAllGlobals(); });

describe('modifier et supprimer : l’adresse de l’objet', () => {
  it('web : chaque envoi part vers la bonne adresse', async () => {
    expect(refus(TOUT)).toEqual([]);
    const p = await pageJouable(TOUT, (m, chemin) => ({ corps: m === 'GET' ? REPONSES[chemin] : {} }));
    await p.charger();
    for (const [nom, , attendus] of ENVOIS) {
      p.recus.length = 0;
      await p.jouer(`quandClique${nom}`);
      expect(p.recus.map(([m, c]) => `${m} ${c}`), nom).toEqual(attendus);
    }
  });
  it('web : une valeur vide, « .. », avec « / », ou une fiche sans identifiant : rien ne part', async () => {
    for (const type of ['', '.', '..', 'a/b', null, undefined, '../../profil']) {
      const p = await pageJouable(TOUT, (m, chemin) => ({ corps: m === 'GET' ? (chemin === '/o/7/regles' ? [{ type }] : chemin === '/orgs' ? [{ nomCourt: 'sans id' }] : REPONSES[chemin]) : {} }));
      await p.charger();
      p.recus.length = 0;
      for (const nom of ['Regle', 'Supregle', 'Liste', 'Milieu', 'Donne']) await p.jouer(`quandClique${nom}`);
      // « a/b » est encodé en un seul morceau : il ne change pas de route.
      expect(p.recus.map(([m, c]) => `${m} ${c}`), String(type)).toEqual(type === 'a/b' ? ['PUT /o/7/regles/a%2Fb', 'DELETE /o/7/regles/a%2Fb'] : []);
      vi.unstubAllGlobals();
    }
  });
  it('les applications : sans identifiant pour un objet seul, avec lui pour une liste', () => {
    const application = compiler(TOUT).application! as never, options = { nom: 'Essai', source: 'a.humalis' } as never;
    const page = (f: Map<string, unknown>, m: RegExp) => [...f].find(([n]) => m.test(n))![1] as string;
    const lignes = (code: string) => code.split('\n').filter((l) => /"(PATCH|PUT|DELETE)"/.test(l));
    for (const [nom, code] of [['Apple', page(genererProjetApple(application, options).fichiers, /PageAccueil\.swift$/)], ['Android', page(genererProjetAndroid(application, options).fichiers, /PageAccueil\.kt$/)], ['Windows', page(genererProjetWindows(application, options).fichiers, /PageAccueil\.cs$/)]] as const) {
      const l = lignes(code);
      expect(l, nom).toHaveLength(ENVOIS.length);
      for (const [i, [quoi]] of ENVOIS.entries()) expect(/\bid( =|:) /.test(l[i]!), `${nom} ${quoi} ${l[i]}`).toBe(['Liste', 'Milieu', 'Creee', 'Lueparid'].includes(quoi));
    }
  });
});

describe('modifier et supprimer : jamais un choix silencieux', () => {
  const une = (routes: string[], ...corps: string[]) => SOURCE(['>quand la page se charge :', '>>envoyer requete vers "orgs" de la source "c" dans orgs', '>pour chaque o dans orgs :', '>>bouton "B"', '>>quand l\'utilisateur clique sur "B" :', ...corps.map((l) => `>>>${l}`)], ['>route "orgs" :', '>>lire une liste de Org', ...routes]);
  it('deux routes possibles : une erreur, sa ligne, et ce qu’il faut écrire', () => {
    expect(refus(une(['>route "fiche" :', '>>modifier Org', '>route "fiche/:id" :', '>>modifier Org'], 'modifier o dans "fiche" de la source "c" avec nomCourt = "x"'))[0]).toMatch(/^\d+ : .*deux routes.*« fiche ».*« fiche\/:id ».*écrivez "fiche\/:id"/);
  });
  it('une route lue avec et sans identifiant', () => {
    const source = SOURCE(['>quand la page se charge :', '>>envoyer requete vers "tickets" de la source "c" avec id "1" dans note', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>envoyer requete vers "tickets" de la source "c" dans note', '>>modifier note dans "tickets" de la source "c" avec texte = "x"']);
    expect(refus(source)[0]).toMatch(/lue avec un identifiant et sans.*tickets\/:id/);
  });
  it('une donnée sans champ « id » : refusé avant de partir vers « …/undefined »', () => {
    const source = SOURCE(['>quand la page se charge :', '>>envoyer requete vers "o/7/regles" de la source "c" dans regles', '>pour chaque r dans regles :', '>>bouton "B"', '>>quand l\'utilisateur clique sur "B" :', '>>>supprimer r de "o/7/regles" de la source "c"'], ROUTES.map((l) => (l === '>>lire une liste de Regle' ? '>>lire une liste de Regle\n        supprimer Regle' : l)));
    expect(refus(source)[0]).toMatch(/la donnée « Regle » n'a pas de champ « id »/);
  });
  it('« ne dit pas supprimer » propose la route « …/:id/… » qui le permet', () => {
    expect(refus(une(['>route "orgs/:id/secret" :', '>>supprimer Org'], 'supprimer o de "orgs" de la source "c"'))[0]).toContain('supprimer o de "orgs/:id/secret" de la source "c"');
    expect(refus(une(['>route "orgs/:id/droits" :', '>>modifier Org'], 'modifier o dans "orgs" de la source "c" avec nomCourt = "x"'))[0]).toContain('modifier o dans "orgs/:id/droits" de la source "c" avec …');
  });
});

it('la passerelle d’une source à jeton secret ouvre l’adresse de l’objet, et elle seule', () => {
  const routes = ['>jeton secret depuis l\'environnement "CLE_API"', '>route "profil" :', '>>tout le monde peut lire un Lu', '>>tout le monde peut modifier Profil', '>route "orgs" :', '>>tout le monde peut lire une liste de Org', '>>tout le monde peut supprimer Org'];
  const source = SOURCE(['>quand la page se charge :', '>>envoyer requete vers "profil" de la source "c" dans lu', '>>envoyer requete vers "orgs" de la source "c" dans orgs', ...clic('M', 'si lu n\'est pas rien :', '>variable moi = lu.profil', '>modifier moi dans "profil" de la source "c" avec prenom = "Z"'), ...clic('S', 'pour chaque o dans orgs :', '>supprimer o de "orgs" de la source "c"')], routes, ['serveur "s" :', '>donnee note :', '>>texte : texte', '>route "notes" :', '>>tout le monde peut lire note', '']);
  expect(refus(source)).toEqual([]);
  const a = compiler(source).application!;
  const code = [...genererProjetServeur(a.serveurs[0]! as never, { nom: 'essai', source: 'a.humalis' } as never)].map(([, v]) => v).join('\n');
  expect(code).toMatch(/passerelleC\.patch\("\/profil", \.\.\.acces/);
  expect(code).not.toMatch(/passerelleC\.patch\("\/profil\/:id", \.\.\.acces/);
  expect(code).toMatch(/passerelleC\.delete\("\/orgs\/:id", \.\.\.acces/);
});

describe('le nom exact d’un champ de l’API, dans un composant comme dans une page', () => {
  it('« {m.nomCourt} » dans une adresse, un texte, un lien, modifier et supprimer', async () => {
    const usages = (d: string) => [`${d}lien "L" vers "https://x.org/{m.nomCourt}"`, `${d}bouton "Agir"`, `${d}quand l'utilisateur clique sur "Agir" :`, `${d}>modifier m dans "orgs/{m.nomCourt}" de la source "c" avec nomCourt = m.nomCourt`, `${d}>supprimer m de "orgs/{m.nomCourt}" de la source "c"`, `${d}>afficher "{m.nomCourt}"`];
    const source = SOURCE([...CHARGE, ...clic('Page', 'pour chaque m dans orgs :', '>modifier m dans "orgs/{m.nomCourt}" de la source "c" avec nomCourt = m.nomCourt', '>afficher "{m.nomCourt}"'), '>pour chaque m dans orgs :', '>>Bulle avec m m'], ROUTES, ['composant "Bulle" :', '>parametre m', ...usages('>'), '']);
    expect(refus(source)).toEqual([]);
    const p = await pageJouable(source, (m, chemin) => ({ corps: m === 'GET' ? REPONSES[chemin] : {} }));
    await p.charger();
    p.recus.length = 0;
    expect(await p.jouer('quandCliquePage')).toEqual(['info N']);
    expect(p.recus).toEqual([['PATCH', '/orgs/N', { nomCourt: 'N' }]]);
    // Le composant lit le même nom interne que la page : celui que la réponse reçoit à son arrivée.
    const noms = (code: string) => [...new Set([...code.matchAll(/\bm\.(?:v\.)?(nom\w+)/g)].map((x) => x[1]))];
    expect(noms(p.fichiers.get('src/humalis/composants.js') as string)).toEqual(noms(p.page));
    for (const cible of [genererProjetAndroid, genererProjetWindows, genererProjetApple]) {
      const code = [...cible(compiler(source).application! as never, { nom: 'Essai', source: 'a.humalis' } as never).fichiers].filter(([n]) => /Bulle/.test(n)).map(([, v]) => v).join('\n');
      expect(code).toContain('https://x.org/');
      expect(code).not.toContain('{m.nomCourt}');
    }
  });
});
