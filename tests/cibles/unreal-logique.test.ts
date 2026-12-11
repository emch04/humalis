import { describe, it, expect, beforeAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProgramme } from '../../src/cibles/programme/projet.js';
import { chaineCpp, genererProgrammeCpp, nombreCpp } from '../../src/cibles/unreal/cpp-logique.js';
import { avecReperes, appliquerLignesHumalis } from '../../src/cibles/lignes-humalis.js';

// La logique Humalis en C++ (cible Unreal, étape U6) : chaque programme du corpus de la cible C (tests/cible-c/) est
// compilé deux fois, par la cible « programme » (Node) et en C++ (celui que produit la cible unreal pour un jeu), puis
// lancé des deux côtés ; la sortie, la sortie d'erreur et le code de sortie doivent être identiques. Le C++ est compilé
// par le compilateur de la machine (c++, sans Unreal) : c'est le même code que celui qu'Unreal compile dans le module du
// jeu (le moteur d'exécution n'emploie aucun type d'Unreal).

const compilateur = process.env.CXX || 'c++';
const compilateurC = process.env.CC || 'cc';
const avecCpp = spawnSync(compilateur, ['--version'], { encoding: 'utf8' }).status === 0;
const dossierEssais = mkdtempSync(join(tmpdir(), 'humalis-unreal-logique-'));
const corpus = new URL('../cible-c/', import.meta.url).pathname;
const fichiersDuCorpus = readdirSync(corpus).filter((f) => f.endsWith('.humalis')).sort();

/**
 * Ce que la logique C++ ne traduit pas : refusé à la compilation, avec sa ligne. Un jeu n'attend jamais (ni tâche, ni
 * canal, ni durée : la boucle du jeu tourne 60 fois par seconde), comme dans la cible Godot.
 */
const ECARTS: Record<string, string> = {
  'bloque-taches.humalis': 'les tâches et les canaux',
  'bloque.humalis': 'les tâches et les canaux',
  'canaux.humalis': 'les tâches et les canaux',
  'dort-arrete.humalis': 'les tâches et les canaux',
  'erreur-et-taches.humalis': 'les tâches et les canaux',
  'ordre-taches.humalis': 'les tâches et les canaux',
  'ping-pong.humalis': 'les tâches et les canaux',
  'relances.humalis': 'les tâches et les canaux',
  'fichiers.humalis': '« attendre »',
  'carte-graphique.humalis': 'le calcul sur la carte graphique',
  'dates.humalis': 'les dates',
  'matrices.humalis': 'les matrices',
  'tri-nombres.humalis': 'les décimaux exacts',
  'types-natifs.humalis': 'les décimaux exacts et les dates',
};

/** La sortie d'erreur du compilateur, sans les avertissements de xcrun sur son cache (bac à sable de macOS). */
const propre = (s: string) => s.split('\n').filter((l) => !/xcrun_db|couldn't create cache file/.test(l)).join('\n');

/** Les objets du moteur d'exécution et des mathématiques exactes : compilés une fois. */
const objets: string[] = [];

function ecrire(dossier: string, fichiers: Map<string, string>, source: string, nom: string) {
  const lignes = appliquerLignesHumalis(fichiers, { fichiers: [`${nom}.humalis`], versLesSources: '..', dossierAbsolu: dossier, lire: () => source });
  for (const [chemin, contenu] of lignes) {
    mkdirSync(join(dossier, chemin, '..'), { recursive: true });
    writeFileSync(join(dossier, chemin), contenu);
  }
}

function compilerCpp(dossier: string, fichiers: string[], sortie: string) {
  return spawnSync(compilateur, ['-std=c++20', '-O1', '-ffp-contract=off', '-Wall', '-Wno-unused-variable', '-Wno-unused-but-set-variable', '-o', sortie, ...fichiers, ...objets], { cwd: dossier, encoding: 'utf8' });
}

beforeAll(() => {
  if (!avecCpp) return;
  // Le moteur d'exécution et les maths exactes ne dépendent pas du programme : on les écrit et on les compile une fois.
  const { fichiers } = genererProgrammeCpp(compiler('programme :\n    afficher 1\n').application!, { nom: 'base', source: 'base.humalis' });
  const dossier = join(dossierEssais, 'base');
  mkdirSync(dossier, { recursive: true });
  ecrire(dossier, fichiers, 'programme :\n    afficher 1\n', 'base');
  const c = spawnSync(compilateur, ['-std=c++20', '-O1', '-ffp-contract=off', '-Wall', '-Wextra', '-Werror', '-c', 'HumalisExecution.cpp', '-o', 'execution.o'], { cwd: dossier, encoding: 'utf8' });
  expect(propre(c.stderr)).toBe('');
  expect(c.status).toBe(0);
  objets.push(join(dossier, 'execution.o'));
  for (const f of readdirSync(join(dossier, 'maths')).filter((n) => n.endsWith('.c'))) {
    const o = join(dossier, `${f}.o`);
    const m = spawnSync(compilateurC, ['-std=c11', '-O1', '-ffp-contract=off', '-c', join('maths', f), '-o', o], { cwd: dossier, encoding: 'utf8' });
    expect(m.status, propre(m.stderr)).toBe(0);
    objets.push(o);
  }
}, 240_000);

/** Lance un programme dans un dossier vide : sa sortie et les fichiers qu'il laisse. */
function lancer(commande: string[], ici: string, env: Record<string, string> = {}) {
  mkdirSync(ici, { recursive: true });
  const fini = spawnSync(commande[0]!, commande.slice(1), { cwd: ici, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ...env } });
  const laisses: Record<string, string> = {};
  const parcourir = (d: string, prefixe = '') => {
    for (const n of readdirSync(d).sort()) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) parcourir(p, `${prefixe}${n}/`);
      else laisses[`${prefixe}${n}`] = readFileSync(p, 'utf8');
    }
  };
  parcourir(ici);
  return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr, fichiers: laisses };
}

/** Le même programme par Node et en C++ : tout doit être identique. */
function comparer(source: string, nom: string, args: string[] = []) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  const dossier = mkdtempSync(join(dossierEssais, `${nom}-`));
  try {
    mkdirSync(join(dossier, 'js'), { recursive: true });
    ecrire(join(dossier, 'js'), avecReperes(() => genererProgramme(r.application!, { nom, source: `${nom}.humalis` })), source, nom);
    const { fichiers, diagnostics } = genererProgrammeCpp(r.application!, { nom, source: `${nom}.humalis` });
    expect(diagnostics.map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
    const cpp = join(dossier, 'cpp');
    mkdirSync(cpp, { recursive: true });
    ecrire(cpp, new Map([...fichiers].filter(([c]) => c === 'Programme.cpp' || c === 'HumalisValeur.h')), source, nom);
    const c = compilerCpp(cpp, ['Programme.cpp'], 'programme');
    expect(propre(c.stderr)).toBe('');
    expect(c.status).toBe(0);
    const parNode = lancer([process.execPath, '--enable-source-maps', join(dossier, 'js', 'programme.mjs'), ...args], join(dossier, 'lance-js'));
    const ici = join(dossier, 'lance-cpp');
    const parCpp = lancer([join(cpp, 'programme'), ...args], ici, { HUMALIS_DOSSIER: ici });
    expect(parCpp).toEqual(parNode);
    return parCpp;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('cible Unreal (U6) : la logique en C++', () => {
  it('les nombres et les textes s\'écrivent en C++ sans perte ni injection', () => {
    expect(nombreCpp(0.1)).toBe('0.1');
    expect(nombreCpp(3)).toBe('3.0');
    expect(nombreCpp(-2.5)).toBe('(-2.5)');
    expect(nombreCpp(1e21)).toBe('1e+21');
    expect(nombreCpp(-0)).toBe('(-0.0)');
    expect(chaineCpp('a"b\\c\n')).toBe('"a\\"b\\\\c\\n"');
    // Aucune suite d'échappement ne peut avaler la lettre qui suit (octal à 3 chiffres), ni former un trigraphe.
    expect(chaineCpp('\u0001a??=')).toBe('"\\001a\\?\\?="');
  });

  it('le corpus de la cible C est là, et chaque écart connu en fait partie', () => {
    expect(fichiersDuCorpus.length).toBeGreaterThan(15);
    for (const f of Object.keys(ECARTS)) expect(fichiersDuCorpus).toContain(f);
  });

  for (const [fichier, raison] of Object.entries(ECARTS)) {
    it(`${fichier} : refusé avec sa ligne (${raison})`, () => {
      const r = compiler(readFileSync(join(corpus, fichier), 'utf8'));
      const { diagnostics } = genererProgrammeCpp(r.application!, { nom: 'x', source: fichier });
      expect(diagnostics.length).toBeGreaterThan(0);
      for (const d of diagnostics) {
        expect(d.gravite).toBe('erreur');
        expect(d.ligne).toBeGreaterThan(0);
        expect(d.message).toContain('pas encore dans la cible unreal');
      }
    });
  }

  for (const fichier of fichiersDuCorpus.filter((f) => !(f in ECARTS))) {
    it.skipIf(!avecCpp)(`${fichier} : la même sortie que Node`, () => {
      comparer(readFileSync(join(corpus, fichier), 'utf8'), fichier.replace(/\.humalis$/, ''));
    }, 120_000);
  }

  it.skipIf(!avecCpp)('les arguments de la ligne de commande, « quitter » et une erreur non rattrapée', () => {
    comparer('programme :\n    afficher arguments\n    afficher nombre de arguments\n', 'arguments', ['un', 'deux']);
    const q = comparer('programme :\n    afficher "avant"\n    quitter avec le code 4\n', 'quitter');
    expect(q.code).toBe(4);
    const e = comparer('fonction f avec n :\n    rendre element n de [1, 2]\n\nprogramme :\n    afficher f(1)\n    afficher f(3)\n', 'erreur');
    expect(e.code).toBe(1);
    expect(e.erreur).toContain('ligne 2');
  }, 120_000);

  it.skipIf(!avecCpp)('les fichiers, le dossier et l\'environnement (fichiers.humalis sans « attendre »)', () => {
    const source = readFileSync(join(corpus, 'fichiers.humalis'), 'utf8').replace(/^\s*attendre .*\n/m, '');
    const r = comparer(source, 'fichiers', ['premier', 'deuxième']);
    expect(r.code).toBe(1);
    expect(r.erreur).toContain('absent.txt');
  }, 120_000);

  it.skipIf(!avecCpp)('les mathématiques exactes : sinus, cosinus, exponentielle, logarithme et puissance comme Node', () => {
    const lignes = ['programme :'];
    for (const x of ['0,5', '1', '2,25', '10', '123,456', '0,000001', '-3,7', '1000000']) {
      lignes.push(`    afficher [sinus de ${x}, cosinus de ${x}, tangente de ${x}, exponentielle de (${x} / 100), puissance de 1,0001 par ${x}]`);
    }
    lignes.push('    afficher [logarithme de 2, logarithme de 10, logarithme de 0,3, 0,1 * 3, 1 / 3 * 3, 2 / 7]');
    comparer(`${lignes.join('\n')}\n`, 'maths');
  }, 120_000);

  it.skipIf(!avecCpp)('les parties et les succès (exemples/jeux/sauvegardes.humalis, le même fichier signé que les autres cibles)', () => {
    const source = readFileSync(new URL('../../exemples/jeux/sauvegardes.humalis', import.meta.url), 'utf8');
    comparer(source, 'sauvegardes');
  }, 120_000);
});

/** Le programme en C++ seul (sans comparaison avec Node), lancé dans un dossier où l'on a posé des fichiers. */
function lancerCppSeul(source: string, nom: string, poses: Record<string, string> = {}) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  const dossier = mkdtempSync(join(dossierEssais, `${nom}-`));
  try {
    const { fichiers } = genererProgrammeCpp(r.application!, { nom, source: `${nom}.humalis` });
    const cpp = join(dossier, 'cpp');
    mkdirSync(cpp, { recursive: true });
    ecrire(cpp, new Map([...fichiers].filter(([c]) => c === 'Programme.cpp' || c === 'HumalisValeur.h')), source, nom);
    const c = compilerCpp(cpp, ['Programme.cpp'], 'programme');
    expect(propre(c.stderr)).toBe('');
    const ici = join(dossier, 'ici');
    mkdirSync(ici, { recursive: true });
    for (const [f, contenu] of Object.entries(poses)) writeFileSync(join(ici, f), contenu);
    const fini = spawnSync(join(cpp, 'programme'), [], { cwd: ici, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_DOSSIER: ici } });
    return { code: fini.status, signal: fini.signal, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('cible Unreal (U9) : la logique en C++ face aux entrées piégées', () => {
  // Une partie gardée, un message de salon relayé par le serveur ou un fichier lu peuvent venir d'ailleurs : le C++ du
  // jeu répond par une erreur Humalis (que le jeu affiche, et qui ne l'arrête pas), jamais par un plantage.
  it.skipIf(!avecCpp)('un JSON imbriqué à l\'excès (lu ou écrit) : refusé au-delà de 512 niveaux, comme la cible C', () => {
    const lire = 'programme :\n    lire le fichier "profond.json" dans texte\n    variable v = lire json texte\n    afficher "lu"\n';
    const profond = lancerCppSeul(lire, 'profond', { 'profond.json': `${'['.repeat(1_000_000)}${']'.repeat(1_000_000)}` });
    expect(profond.signal).toBeNull();
    expect(profond.code).toBe(1);
    expect(profond.erreur).toContain('Erreur, ligne 3 : « lire json » : ce texte n\'est pas du JSON valide (la profondeur dépasse 512 niveaux imbriqués).');
    const fiches = lancerCppSeul(lire, 'fiches', { 'profond.json': `${'{"a":'.repeat(600)}1${'}'.repeat(600)}` });
    expect(fiches.code).toBe(1);
    expect(fiches.erreur).toContain('512 niveaux');
    const juste = lancerCppSeul(lire, 'juste', { 'profond.json': `${'['.repeat(512)}${']'.repeat(512)}` });
    expect(juste).toMatchObject({ code: 0, sortie: 'lu\n' });
    const ecrire = 'programme :\n    variable v = []\n    pour chaque i de 1 a 600 :\n        changer v par [v]\n    afficher en json de v\n';
    const ecrit = lancerCppSeul(ecrire, 'ecrit');
    expect(ecrit.code).toBe(1);
    expect(ecrit.erreur).toContain('Erreur, ligne 5 : « en json de » : la valeur dépasse 512 niveaux imbriqués.');
  }, 120_000);

  it.skipIf(!avecCpp)('une liste démesurée : une erreur avec sa ligne, pas un arrêt brutal ; un code de sortie énorme reste défini', () => {
    const enorme = lancerCppSeul('programme :\n    afficher "avant"\n    variable l = liste de 1000000000000000 fois 0\n    afficher nombre de l\n', 'enorme');
    expect(enorme.signal).toBeNull();
    expect(enorme.code).toBe(1);
    expect(enorme.sortie).toBe('avant\n');
    expect(enorme.erreur).toContain('Erreur, ligne 3 : la mémoire ne suffit pas');
    // Le code de sortie suit la règle des entiers de 32 bits de JavaScript (4294967300 → 4), sans conversion indéfinie.
    expect(lancerCppSeul('programme :\n    quitter avec le code 4294967300\n', 'code').code).toBe(4);
  }, 120_000);
});

void existsSync;
