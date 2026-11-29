import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique, LISTES_JS } from '../src/cibles/statique/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { genererProgramme, verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { GENERALISTE_JS, appliquerGeneraliste } from '../src/cibles/web/generaliste.js';
import { programme, erreurs } from './analyse/aide.js';

// Humalis généraliste : le texte (« decouper », « joindre », « caractere … de »…), le JSON, les dictionnaires,
// et le programme en ligne de commande (« programme : », les fichiers, « quitter avec le code »).
const CALCULS = programme(
  'fonction compter avec mots :',
  '>variable compte = dictionnaire vide',
  '>pour chaque mot dans mots :',
  '>>si compte a la cle mot :',
  '>>>changer valeur de mot dans compte par valeur de mot dans compte + 1',
  '>>sinon :',
  '>>>changer valeur de mot dans compte par 1',
  '>rendre compte',
  '',
  'fonction mesures avec texte :',
  '>rendre [joindre (decouper texte par ",") avec " | ", caractere 2 de texte, caracteres 1 a 3 de texte, place de "," dans texte, sans espaces de "  a  "]',
  '',
  'fonction json avec texte :',
  '>calcul valeur = lire json texte',
  '>rendre en json de valeur',
  '',
  'fonction nombre_lu avec texte :',
  '>rendre en nombre de texte',
  '',
  'fonction gardee :',
  '>variable d = dictionnaire vide',
  '>variable copie = d',
  '>changer valeur de "a" dans d par 1',
  '>rendre [cles de copie, cles de d]',
  '',
  'page "accueil" :',
  '>titre "Accueil"',
  '>variable valeur = 3',
  '>variable place = "ici"',
  '>variable panier = dictionnaire vide',
  '>calcul articles = cles de panier',
  '>texte "{valeur} {place} {nombre de articles}"',
  '>bouton "Ajouter"',
  '>quand l\'utilisateur clique sur "Ajouter" :',
  '>>changer valeur de "livre" dans panier par 1',
);

const application = () => {
  const r = compiler(CALCULS);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

/** Les fonctions produites, exécutées avec les outils de humalis.js (listes, texte, JSON, dictionnaires). */
function executer(fonctionsJs: string): Record<string, (...a: unknown[]) => unknown> {
  const sansImports = fonctionsJs.replace(/^import .*$/gm, '').replace(/^export /gm, '');
  const noms = [...sansImports.matchAll(/^function (\w+)\(/gm)].map((m) => m[1]);
  return new Function(`${LISTES_JS}\n${GENERALISTE_JS}\n${sansImports}\nreturn { ${noms.join(', ')} };`)();
}

describe('Humalis généraliste — l’analyse', () => {
  it('accepte les nouvelles tournures ; « valeur », « place » et « cles » restent des noms ordinaires', () => {
    expect(erreurs(CALCULS)).toEqual([]);
  });

  it('dit ce qui ne va pas', () => {
    const page = (...lignes: string[]) => programme('page "a" :', '>titre "A"', ...lignes.map((l) => `>${l}`));
    expect(erreurs(page('calcul x = decouper 12 par " "', 'texte "{nombre de x}"'))).toEqual(['3 : « decouper … par » attend un texte à découper ; cette valeur est un nombre.']);
    expect(erreurs(page('calcul x = valeur de "a" dans [1]', 'texte "{x}"'))[0]).toContain('« valeur de … dans » lit un dictionnaire');
    expect(erreurs(page('bouton "Lire"', 'quand l\'utilisateur clique sur "Lire" :', '>lire le fichier "a.txt" dans contenu'))[0]).toContain('« lire le fichier » s\'écrit dans le bloc « programme : »');
    expect(erreurs(programme('programme :', '>quitter avec le code "un"'))[0]).toContain('« quitter avec le code » attend un code de sortie en nombre');
  });
});

describe('Humalis généraliste — exécuté pour de vrai', () => {
  for (const [cible, fonctionsDe] of [
    ['moteur', () => genererProjetMoteur(application(), { nom: 'a', source: 'a.humalis' }).get('src/humalis/fonctions.js')!],
    ['statique', () => genererProjetStatique(application(), { nom: 'a', source: 'a.humalis' }).get('fonctions.js')!],
  ] as const) {
    it(`${cible} : texte, JSON, nombre lu`, () => {
      const { mesures, json, nombreLu } = executer(fonctionsDe());
      expect(mesures('ab,cd,é')).toEqual(['ab | cd | é', 'b', 'ab,', 3, 'a']);
      expect(json('{"b": [1, {"d": 2, "c": 3}], "a": null}')).toBe('{"a":null,"b":[1,{"c":3,"d":2}]}');
      expect(() => json('{oups')).toThrow('« lire json » : ce texte n\'est pas du JSON valide');
      expect(nombreLu(' 14 000,5 ')).toBe(14000.5);
      expect(() => nombreLu('douze')).toThrow('« en nombre de » : « douze » n\'est pas un nombre.');
    });

    it(`${cible} : un dictionnaire de fonction change sur place, sans qu'une autre variable le voie`, () => {
      const code = fonctionsDe();
      expect(code).toContain('changerValeurHumalis(compte, mot,');
      const { compter, gardee } = executer(code);
      expect(compter(['b', 'a', 'b'])).toEqual({ b: 2, a: 1 });
      expect(gardee()).toEqual([[], ['a']]);
    });
  }

  it('moteur : dans une page, « changer valeur de … dans » donne un nouveau dictionnaire', () => {
    const fichiers = genererProjetMoteur(application(), { nom: 'a', source: 'a.humalis' });
    const page = [...fichiers].filter(([nom]) => nom.endsWith('.js') && nom.includes('accueil')).map(([, code]) => code).join('\n');
    expect(page).toContain('avecValeurHumalis(');
  });

  it('les outils disent l’erreur, et les clés vont dans l’ordre alphabétique', () => {
    expect(appliquerGeneraliste('cles', [{ poire: 1, abricot: 2 }])).toEqual(['abricot', 'poire']);
    expect(appliquerGeneraliste('valeurDans', ['absente', {}])).toBeNull();
    expect(appliquerGeneraliste('aLaCle', [1, { 1: 'un' }])).toBe(true);
    expect(() => appliquerGeneraliste('caracteres', ['abc', 4])).toThrow('« caractere 4 de … » : le texte a 3 caractères, de la position 1 à 3.');
    expect(() => appliquerGeneraliste('cles', [[1, 2]])).toThrow('« cles de » lit un dictionnaire');
    expect(appliquerGeneraliste('decouper', ['a😀b', ''])).toEqual(['a', '😀', 'b']);
    expect(appliquerGeneraliste('place', ['b', '😀b'])).toBe(2);
  });
});

describe('le programme en ligne de commande', () => {
  const SOURCE = programme(
    'fonction compter avec mots :',
    '>variable compte = dictionnaire vide',
    '>pour chaque mot dans mots :',
    '>>si mot est different de "" :',
    '>>>si compte a la cle mot :',
    '>>>>changer valeur de mot dans compte par valeur de mot dans compte + 1',
    '>>>sinon :',
    '>>>>changer valeur de mot dans compte par 1',
    '>rendre compte',
    '',
    'programme :',
    '>si arguments est vide :',
    '>>afficher erreur "Donnez le fichier à lire."',
    '>>quitter avec le code 2',
    '>calcul chemin = element 1 de arguments',
    '>lire le fichier chemin dans contenu',
    '>calcul compte = compter(decouper (minuscules de contenu) par " ")',
    '>pour chaque mot dans cles de compte :',
    '>>afficher "{mot} : {valeur de mot dans compte}"',
    '>ecrire en json de compte dans le fichier "compte.json"',
    '>ajouter "lu : {chemin}" au fichier "journal.txt"',
    '>ajouter "fini" au fichier "journal.txt"',
  );

  function lancer(args: string[], fichiers: Record<string, string> = {}) {
    const r = compiler(SOURCE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourLeProgramme(r.application!)).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-essai-programme-'));
    try {
      writeFileSync(join(dossier, 'programme.mjs'), genererProgramme(r.application!, { nom: 'mots', source: 'mots.humalis' }).get('programme.mjs')!);
      for (const [nom, contenu] of Object.entries(fichiers)) writeFileSync(join(dossier, nom), contenu);
      const fini = spawnSync(process.execPath, ['programme.mjs', ...args], { cwd: dossier, encoding: 'utf8' });
      const lire = (nom: string) => { try { return readFileSync(join(dossier, nom), 'utf8'); } catch { return undefined; } };
      return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr, compte: lire('compte.json'), journal: lire('journal.txt') };
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }

  it('lit ses arguments et un fichier, affiche, écrit et ajoute dans des fichiers', () => {
    const r = lancer(['texte.txt'], { 'texte.txt': 'Le chat et le chien' });
    expect(r.erreur).toBe('');
    expect(r.code).toBe(0);
    expect(r.sortie).toBe('chat : 1\nchien : 1\net : 1\nle : 2\n');
    expect(r.compte).toBe('{"chat":1,"chien":1,"et":1,"le":2}');
    expect(r.journal).toBe('lu : texte.txt\nfini\n');
  });

  it('« quitter avec le code 2 » écrit tout, puis sort avec ce code', () => {
    const r = lancer([]);
    expect(r.code).toBe(2);
    expect(r.erreur).toBe('Donnez le fichier à lire.\n');
  });

  it('une erreur arrête le programme avec le code 1 et un message en français', () => {
    const r = lancer(['absent.txt']);
    expect(r.code).toBe(1);
    expect(r.erreur).toBe('Erreur : « lire le fichier » : impossible de lire « absent.txt » (il n\'existe pas).\n');
  });

  it('refuse ce qu’un programme ne sait pas encore faire, et l’absence du bloc', () => {
    // Une requête vers une adresse complète est permise ; copier dans le presse-papiers ne l'est pas.
    const avecRequete = compiler(programme('programme :', '>variable reponse = rien', '>envoyer requete vers "https://exemple.org/a" dans reponse'));
    expect(verifierPourLeProgramme(avecRequete.application!)).toEqual([]);
    const avecCopie = compiler(programme('programme :', '>copier "bonjour"'));
    if (avecCopie.application) expect(verifierPourLeProgramme(avecCopie.application)[0].message).toContain('n\'existe pas encore dans un programme en ligne de commande');
    const sansProgramme = compiler(programme('page "a" :', '>titre "A"'));
    expect(verifierPourLeProgramme(sansProgramme.application!)[0].message).toContain('pas de bloc « programme : »');
  });
});

describe('Humalis généraliste — les autres cibles', () => {
  const exemple = () => compiler(readFileSync(new URL('../exemples/textes-et-dictionnaires.humalis', import.meta.url), 'utf8')).application!;

  it('serveur : une tâche découpe un texte et lit du JSON', () => {
    const source = programme(
      'serveur "mots" :',
      '>donnee mot :',
      '>>texte : texte',
      '>route "mots" :',
      '>>tout le monde peut lire mot',
      '>>seul admin peut modifier mot',
      '>tous les jours a 4 h :',
      '>>calcul liste = lire json "[\\"un\\", \\"deux\\"]"',
      '>>pour chaque m dans decouper (joindre liste avec " ") par " " :',
      '>>>creer mot avec texte = m',
      '',
      'page "accueil" :',
      '>titre "Accueil"',
    );
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = [...genererProjetServeur(r.application!.serveurs[0], { nom: 'mots', source: 'mots.humalis' }).values()].join('\n');
    expect(code).toContain('decouperHumalis(joindreHumalis(');
    expect(code).toContain('export function decouperHumalis(texte?: any, separateur?: any): any');
  });

  it('React : les outils sont écrits et importés', () => {
    const fichiers = genererProjetWeb(application(), { nom: 'a', adresse: 'https://a.cd', source: 'a.humalis' });
    expect(fichiers.get('src/humalis/fonctions.ts')).toMatch(/import \{[^}]*dictionnaireHumalis[^}]*\} from '\.\/outils';/);
    expect(fichiers.get('src/humalis/outils.ts')).toContain('export function enJsonHumalis(valeur?: any): any');
  });

  it('Apple : un dictionnaire est une valeur souple, changée sur place', () => {
    const { fichiers, diagnostics } = genererProjetApple(exemple(), { nom: 'a', source: 'a.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const code = [...fichiers.values()].join('\n');
    // Dans une fonction qui transmet ses erreurs (« throws ») : la variante qui lève, que « essayer » peut rattraper.
    expect(code).toContain('try changerValeurHumalisEssai(&compte, ValeurHumalis(mot), ');
    expect(code).toContain('decouperHumalis(');
    expect(code).toContain('func enJsonHumalis(_ valeur: ValeurHumalis) -> String {');
  });

  it('Android et Windows : les mêmes outils', () => {
    const android = [...genererProjetAndroid(exemple(), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(android).toContain('compte = changerValeurSurPlace(compte, mot, ');
    expect(android).toContain('fun lireJsonHumalis(texte: Any?): Any? {');
    const windows = [...genererProjetWindows(exemple(), { nom: 'a', source: 'a.humalis' }).fichiers.values()].join('\n');
    expect(windows).toContain('compte = V.ChangerValeurSurPlace(compte, mot, ');
    expect(windows).toContain('public static object? LireJson(object? texte)');
  });
});
