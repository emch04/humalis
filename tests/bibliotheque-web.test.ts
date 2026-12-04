/**
 * « utiliser bibliotheque "compilateur" depuis web "/navigateur.js" : » : des fonctions d'une bibliothèque JavaScript
 * chargée par la page, au premier appel. Ce qu'elles rendent est vérifié contre le type écrit.
 */
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { compilerProjet } from '../src/fichiers.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { verifierBibliothequesWeb, BIBLIOTHEQUES_WEB_JS, schemaBibliotheque } from '../src/cibles/commun/bibliotheques-web.js';
import { verifierBibliothequesHorsC } from '../src/cibles/c/projet.js';
import { verifierPourC } from '../src/cibles/c/projet.js';

const ENTETE = [
  'utiliser bibliotheque "compilateur" depuis web "/navigateur.js" :',
  '    fonction compiler_en_document avec source (texte) rend compilation depuis "compilerEnDocument"',
  '',
  'type message_compilateur :',
  '    ligne : nombre',
  '    texte : texte',
  '    erreur : booleen',
  '',
  'type compilation :',
  '    document : texte',
  '    messages : liste de message_compilateur',
  '',
].join('\n');

const PAGE = [
  'page "essai" :',
  '    variable resultat = compilation avec document "" et messages []',
  '    variable etat = "chargement"',
  '    titre "Essai"',
  '    champ texte long "Programme"',
  '    bouton "Compiler"',
  '    texte etat',
  '    pour chaque m dans resultat.messages :',
  '        texte "Ligne {m.ligne} : {m.texte}"',
  '    quand l\'utilisateur clique sur "Compiler" :',
  '        essayer :',
  '            changer resultat par compiler_en_document(champ "Programme")',
  '            changer etat par "pret"',
  '        si erreur :',
  '            changer etat par raison',
  '',
].join('\n');

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
const options = { nom: 'essai', source: 'essai.humalis' };

describe('utiliser bibliotheque … depuis web : la phrase', () => {
  it('se compile, avec des types déclarés', () => {
    expect(erreurs(ENTETE + PAGE)).toEqual([]);
    const fonction = compiler(ENTETE + PAGE).application!.fonctions.find((f) => f.nom === 'compiler_en_document')!;
    expect(fonction.externe).toEqual({ bibliotheque: 'compilateur', web: '/navigateur.js', symbole: 'compilerEnDocument' });
    expect(fonction.attend).toBe(true);
  });

  it('refuse une adresse d\'un autre site, un chemin qui remonte et un nom de fonction invalide', () => {
    const avec = (adresse: string, symbole = 'f') => erreurs(`utiliser bibliotheque "b" depuis web "${adresse}" :\n    fonction f avec x (texte) rend texte depuis "${symbole}"\n\npage "a" :\n    titre "A"\n`).join('\n');
    expect(avec('https://exemple.fr/b.js')).toMatch(/depuis le site lui-même/);
    expect(avec('//exemple.fr/b.js')).toMatch(/depuis le site lui-même/);
    expect(avec('../b.js')).toMatch(/« \.\. »/);
    expect(avec('/b.js', 'pas une fonction')).toMatch(/n'est pas un nom de fonction JavaScript/);
    expect(avec('/b.js')).toBe('');
    expect(avec('./outils/b.js')).toBe('');
    expect(avec('marked')).toBe('');
    expect(avec('@scope/paquet')).toBe('');
  });

  it('accepte texte, nombre, booleen, listes, fiches déclarées et « ou rien » ; refuse le reste', () => {
    const avec = (type: string) => erreurs(`utiliser bibliotheque "b" depuis web "/b.js" :\n    fonction f avec x (${type}) rend ${type} depuis "f"\n\ntype point :\n    x : nombre\n\npage "a" :\n    titre "A"\n`).join('\n');
    for (const bon of ['texte', 'nombre', 'nombre entier', 'booleen', 'liste de textes', 'liste de points', 'point', 'texte ou rien']) expect(avec(bon), bon).toBe('');
    expect(avec('date')).toMatch(/une fonction de bibliothèque web reçoit et rend/);
    expect(avec('fonction')).toMatch(/une fonction de bibliothèque web reçoit et rend/);
  });

  it('un appel dans ce que la page affiche est refusé : la bibliothèque se charge en attendant', () => {
    const source = `${ENTETE}page "a" :\n    calcul r = compiler_en_document("x")\n    titre "A"\n`;
    expect(erreurs(source).join('\n')).toMatch(/bibliothèque.*événement/);
  });
});

describe('utiliser bibliotheque … depuis web : les cibles', () => {
  it('le web charge la bibliothèque au premier appel, à son adresse, sans la regrouper', () => {
    const application = compiler(ENTETE + PAGE).application!;
    expect(verifierBibliothequesWeb(application, 'web')).toEqual([]);
    const fichiers = genererProjetMoteur(application, options);
    const fonctions = fichiers.get('src/humalis/fonctions.js')!;
    expect(fonctions).toMatch(/export async function (compiler_en_document|compilerEnDocument)\(source\)/);
    expect(fonctions).toContain("import(/* @vite-ignore */ adresse)");
    expect(fonctions).toContain('"/navigateur.js"');
    expect(fonctions).toContain('bibliothequeHumalis(');
    expect([...fichiers.values()].join('\n')).toMatch(/await (compiler_en_document|compilerEnDocument)\(/);
  });

  it('le site statique et le bureau aussi', () => {
    const application = compiler(ENTETE + PAGE).application!;
    expect(verifierBibliothequesWeb(application, 'statique')).toEqual([]);
    expect(verifierBibliothequesWeb(application, 'desktop')).toEqual([]);
    const statique = [...genererProjetStatique(application, options).values()].join('\n');
    expect(statique).toMatch(/async function (compiler_en_document|compilerEnDocument)\(source\)/);
    const bureau = [...genererProjetDesktop(application, options).values()].join('\n');
    expect(bureau).toMatch(/async function (compiler_en_document|compilerEnDocument)\(source\)/);
  });

  it('un paquet est ajouté au projet web ; le site statique le refuse', () => {
    const source = 'utiliser bibliotheque "marque" depuis web "marked" :\n    fonction en_html avec texte (texte) rend texte depuis "parse"\n\npage "a" :\n    variable h = ""\n    titre "A"\n    bouton "B"\n    quand l\'utilisateur clique sur "B" :\n        changer h par en_html("# Titre")\n';
    const application = compiler(source).application!;
    const fichiers = genererProjetMoteur(application, options);
    expect(JSON.parse(fichiers.get('package.json')!).dependencies).toHaveProperty('marked');
    expect(fichiers.get('src/humalis/fonctions.js')).toContain("import('marked')");
    expect(verifierBibliothequesWeb(application, 'statique').map((d) => d.message).join('\n')).toMatch(/site statique.*« \/… »/);
  });

  it('un fichier voisin est recopié dans le projet web', () => {
    const disque: Record<string, string> = { '/projet/outils/b.js': 'export function f(x) { return x; }' };
    const r = compilerProjet('/projet/app.humalis', (c) => disque[c], 'utiliser bibliotheque "b" depuis web "./outils/b.js" :\n    fonction f avec x (texte) rend texte depuis "f"\n\npage "a" :\n    titre "A"\n');
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(r.application!, { ...options, externes: new Map([['./outils/b.js', { nom: 'b.js', contenu: disque['/projet/outils/b.js'] }]]) });
    expect(fichiers.get('src/externes/b.js')).toContain('export function f');
    expect(fichiers.get('src/humalis/fonctions.js')).toContain("import('../externes/b.js')");
  });

  it('Apple, Android, Windows, le serveur et le programme refusent, avec la ligne ; le C aussi', () => {
    const application = compiler(ENTETE + PAGE).application!;
    for (const cible of ['apple', 'android', 'windows', 'serveur', 'programme']) {
      const refus = verifierBibliothequesWeb(application, cible);
      expect(refus, cible).toHaveLength(1);
      expect(refus[0]).toMatchObject({ gravite: 'erreur', ligne: 2 });
      expect(refus[0].message).toMatch(/bibliothèque web « compilateur »/);
    }
    expect(verifierBibliothequesWeb(application, 'apple')[0].message).toMatch(/vue native/);
    // « utiliser bibliotheque » en C ne concerne pas les fonctions web.
    expect(verifierBibliothequesHorsC(application, 'web')).toEqual([]);
    const programmeC = compiler(`${ENTETE}programme :\n    variable r = compiler_en_document("x")\n    afficher r.document\n`);
    expect(verifierPourC(programmeC.application!).map((d) => d.message).join('\n')).toMatch(/bibliothèque web « compilateur ».*programme C/);
  });
});

describe('utiliser bibliotheque … depuis web : le chargement et la vérification, dans la page', () => {
  const outils = new Function(`${BIBLIOTHEQUES_WEB_JS}\nreturn { bibliothequeHumalis };`)() as { bibliothequeHumalis: (...a: unknown[]) => Promise<unknown> };
  const application = compiler(ENTETE + PAGE).application!;
  const fonction = application.fonctions.find((f) => f.nom === 'compiler_en_document')!;
  const schema = schemaBibliotheque(fonction.retour, fonction.retourOuRien);

  it('charge une seule fois, et rend une fiche Humalis', async () => {
    let chargements = 0;
    const charger = async () => { chargements++; return { compilerEnDocument: (s: string) => ({ document: `<p>${s}</p>`, messages: [{ ligne: 2, texte: 'attention', erreur: false }], autre: 1 }) }; };
    const appel = () => outils.bibliothequeHumalis('compilateur', charger, 'compilerEnDocument', 'compiler_en_document', ['x'], schema);
    expect(await appel()).toEqual({ document: '<p>x</p>', messages: [{ ligne: 2, texte: 'attention', erreur: false }] });
    await appel();
    expect(chargements).toBe(1);
  });

  it('dit ce qui ne va pas : chargement, fonction absente, valeur d\'une autre sorte', async () => {
    const echec = () => Promise.reject(new Error('réseau'));
    await expect(outils.bibliothequeHumalis('b1', echec, 'f', 'f', [], schema)).rejects.toThrow(/la bibliothèque « b1 » n'a pas pu être chargée/);
    await expect(outils.bibliothequeHumalis('b2', async () => ({}), 'f', 'g', [], schema)).rejects.toThrow(/« b2 » n'a pas de fonction « f »/);
    const rendu = (valeur: unknown) => outils.bibliothequeHumalis(`b${Math.random()}`, async () => ({ f: () => valeur }), 'f', 'g', [], schema);
    await expect(rendu({ document: 3, messages: [] })).rejects.toThrow(/« g ».*champ « document ».*un nombre au lieu d'un texte/);
    await expect(rendu({ document: '', messages: [{ ligne: '2', texte: '', erreur: false }] })).rejects.toThrow(/élément 1, champ « ligne »/);
    await expect(rendu(null)).rejects.toThrow(/rien au lieu d'une fiche/);
    await expect(rendu('<script>')).rejects.toThrow(/un texte au lieu d'une fiche/);
  });

  it('une exception de la bibliothèque passe telle quelle à « si erreur »', async () => {
    await expect(outils.bibliothequeHumalis('b3', async () => ({ f: () => { throw new Error('cassé'); } }), 'f', 'f', [], schema)).rejects.toThrow('cassé');
  });

  it('un chargement raté se retente au prochain appel', async () => {
    let fois = 0;
    const charger = async () => { fois++; if (fois === 1) throw new Error('coupure'); return { f: () => ({ document: '', messages: [] }) }; };
    await expect(outils.bibliothequeHumalis('b4', charger, 'f', 'f', [], schema)).rejects.toThrow(/n'a pas pu être chargée/);
    await expect(outils.bibliothequeHumalis('b4', charger, 'f', 'f', [], schema)).resolves.toEqual({ document: '', messages: [] });
  });
});
