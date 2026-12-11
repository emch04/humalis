import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, basename, dirname } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC, bibliothequesC, OPTIONS_WASM, LANCER_WASM, GenerateurC } from '../src/cibles/c/projet.js';
import { avecReperes, appliquerLignesHumalis } from '../src/cibles/lignes-humalis.js';
import { programme } from './analyse/aide.js';

// La cible C : chaque programme est compilé deux fois, par la cible « programme » (Node) et par la cible C (cc), puis
// lancé des deux côtés. La sortie, la sortie d'erreur, le code de sortie et les fichiers écrits doivent être identiques.
// Le C est compilé avec -DH_COMPTER (il dit à la fin s'il reste un objet non libéré : une fuite) et, quand le
// compilateur les a, avec AddressSanitizer et UBSan (accès hors des bornes, mémoire libérée deux fois…).

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const dossierEssais = mkdtempSync(join(tmpdir(), 'humalis-cible-c-'));
const asan = ccPresent && (() => {
  writeFileSync(join(dossierEssais, 'asan.c'), 'int main(void) { return 0; }\n');
  return spawnSync(compilateurC, ['-fsanitize=address,undefined', '-o', join(dossierEssais, 'asan'), join(dossierEssais, 'asan.c')], { encoding: 'utf8' }).status === 0;
})();

// Le WebAssembly : par wasi-sdk (WASI_SDK_PATH, sinon /opt/wasi-sdk), lancé par Node (lancer.mjs).
const clangWasm = join(process.env.WASI_SDK_PATH || '/opt/wasi-sdk', 'bin', 'clang');
const wasm = existsSync(clangWasm);

/** Les deux programmes d'un même fichier Humalis, écrits comme la commande les écrit (avec les lignes Humalis). */
function produire(source: string, nom: string): { dossier: string; c: string; js: string } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  expect(verifierPourC(r.application!, `${nom}.humalis`)).toEqual([]);
  const dossier = mkdtempSync(join(dossierEssais, `${nom}-`));
  const ecrire = (sous: string, fichiers: Map<string, string>) => {
    mkdirSync(join(dossier, sous), { recursive: true });
    const lignes = appliquerLignesHumalis(fichiers, { fichiers: [`${nom}.humalis`], versLesSources: '..', dossierAbsolu: dossier, lire: () => source });
    for (const [chemin, contenu] of lignes) {
      const cible = join(dossier, sous, chemin);
      mkdirSync(dirname(cible), { recursive: true });
      writeFileSync(cible, contenu);
    }
    return lignes;
  };
  ecrire('js', avecReperes(() => genererProgramme(r.application!, { nom, source: `${nom}.humalis` })));
  const fichiersC = ecrire('c', avecReperes(() => genererProgrammeC(r.application!, { nom, source: `${nom}.humalis` })));
  const srcsMaths = [...fichiersC.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
  const options = asan ? ['-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : ['-O1'];
  const liens = bibliothequesC(r.application!).map((b) => `-l${b}`);
  const cc = spawnSync(compilateurC, [...options, '-std=c11', '-ffp-contract=off', '-pthread', '-Wall', '-Wextra', '-DH_COMPTER', '-o', 'programme', 'programme.c', 'humalis.c', ...srcsMaths, ...liens], { cwd: join(dossier, 'c'), encoding: 'utf8' });
  expect(cc.stderr).not.toMatch(/warning|error/);
  expect(cc.status).toBe(0);
  // Les capacités absentes en WebAssembly restent comparées entre Node et le C natif.
  if (wasm && verifierPourC(r.application!, `${nom}.humalis`, { wasm: true }).length === 0) {
    writeFileSync(join(dossier, 'c', 'lancer.mjs'), LANCER_WASM);
    const w = spawnSync(clangWasm, ['--target=wasm32-wasip1', ...OPTIONS_WASM, '-Wall', '-Wextra', '-DH_COMPTER', '-o', 'programme.wasm', 'programme.c', 'humalis.c', ...srcsMaths, ...liens, '-lsetjmp'], { cwd: join(dossier, 'c'), encoding: 'utf8' });
    expect(w.stderr).not.toMatch(/warning|error/);
    expect(w.status).toBe(0);
  }
  return { dossier, c: join(dossier, 'c', 'programme'), js: join(dossier, 'js', 'programme.mjs') };
}

/** Le programme C seul (sans la comparaison avec Node), compilé avec ses bibliothèques. */
function produireC(source: string): { dossier: string; c: string } {
  const r = compiler(source);
  const dossier = mkdtempSync(join(dossierEssais, 'c-'));
  const fichiers = genererProgrammeC(r.application!, { nom: 'b', source: 'b.humalis' });
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, contenu);
  }
  const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
  const options = asan ? ['-O1', '-g', '-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : ['-O1'];
  const cc = spawnSync(compilateurC, [...options, '-std=c11', '-ffp-contract=off', '-pthread', '-Wall', '-DH_COMPTER', '-o', 'programme', 'programme.c', 'humalis.c', ...srcsMaths, ...bibliothequesC(r.application!).map((b) => `-l${b}`)], { cwd: dossier, encoding: 'utf8' });
  expect(cc.stderr).toBe('');
  return { dossier, c: join(dossier, 'programme') };
}

/** Lance un programme dans un dossier vide (avec les fichiers donnés) : sa sortie et les fichiers qu'il laisse. */
function lancer(commande: string[], args: string[], fichiers: Record<string, string | Buffer>, ici: string) {
  mkdirSync(ici, { recursive: true });
  for (const [nom, contenu] of Object.entries(fichiers)) writeFileSync(join(ici, nom), contenu);
  const fini = spawnSync(commande[0]!, [...commande.slice(1), ...args], { cwd: ici, encoding: 'utf8', env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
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

/** Le même programme par les deux cibles : tout doit être identique. */
function comparer(source: string, nom: string, args: string[] = [], fichiers: Record<string, string> = {}) {
  const { dossier, c, js } = produire(source, nom);
  try {
    const parNode = lancer([process.execPath, '--enable-source-maps', js], args, fichiers, join(dossier, 'lance-js'));
    const parC = lancer([c], args, fichiers, join(dossier, 'lance-c'));
    expect(parC.erreur).not.toContain('objets non libérés');
    expect(parC.erreur).not.toMatch(/AddressSanitizer|runtime error/);
    expect(parC).toEqual(parNode);
    if (wasm && existsSync(join(dossier, 'c', 'programme.wasm'))) {
      const parWasm = lancer([process.execPath, join(dossier, 'c', 'lancer.mjs')], args, fichiers, join(dossier, 'lance-wasm'));
      expect(parWasm.erreur).not.toContain('objets non libérés');
      expect(parWasm).toEqual(parNode);
    }
    return parC;
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/** Les exemples qui ont un bloc « programme : ». */
function exemplesDeProgramme(): string[] {
  const trouves: string[] = [];
  const parcourir = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) parcourir(p);
      else if (n.endsWith('.humalis')) {
        const source = readFileSync(p, 'utf8');
        // Les exemples propres à la cible C ont leur essai dans portes-natives-c.test.ts ; ceux qui lisent un tableau de
        // données attendent la cible C des tableaux (tableaux-donnees.test.ts les essaie dans un programme).
        // Ceux qui optimisent ou calculent en formules demandent les bibliothèques natives (HiGHS, OR-Tools, SymEngine) :
        // leurs essais les lient (optim-*.test.ts, symbolique-*.test.ts).
        const natives = /\b(optimiser|planifier tournees|planifier emploi du temps|affecter|resoudre fichier modele|symbole|lire formule|derivee de|primitive de|integrale de|limite de|resoudre equations?)\b/.test(source);
        if (/^programme\s*:/m.test(source) && !/^utiliser code c\s/m.test(source) && !/\blire tableau\b/.test(source) && !natives) trouves.push(p);
      }
    }
  };
  parcourir(new URL('../exemples', import.meta.url).pathname);
  return trouves.sort();
}

describe.skipIf(!ccPresent)('la cible C : la même sortie que la cible programme', () => {
  const exemples = exemplesDeProgramme();

  it('les exemples qui ont un bloc « programme : » existent', () => {
    expect(exemples.map((e) => basename(e))).toContain('compter-mots.humalis');
  });

  for (const chemin of exemples) {
    it(`${basename(chemin)} : avec et sans argument`, () => {
      const source = readFileSync(chemin, 'utf8');
      const nom = basename(chemin, '.humalis');
      const texte = 'Le chat et le chien.\nLe chat dort, été comme hiver.\n  Été   chat  \n';
      const avec = comparer(source, nom, ['texte.txt'], { 'texte.txt': texte });
      expect(avec.code).toBe(0);
      comparer(source, nom, [], {});
      comparer(source, nom, ['absent.txt'], {});
      // Trois compilations C par exemple : sous une forte charge (d'autres constructions en même temps), une minute ne suffit pas.
    }, 240_000);
  }

  it('un nombre qui s’affiche zéro s’écrit « 0 », jamais « -0 » (Node et C)', () => {
    const source = programme(
      'programme :',
      '>variable petit = -0,2',
      '>afficher "{arrondi de petit} ; {petit * 0} ; {-0,0004} ; {-0,0006}"',
      '>afficher arrondi de petit',
    );
    const { dossier, c, js } = produire(source, 'zero-negatif');
    try {
      const parNode = lancer([process.execPath, js], [], {}, join(dossier, 'z-js'));
      const parC = lancer([c], [], {}, join(dossier, 'z-c'));
      expect(parNode.sortie).toBe('0 ; 0 ; 0 ; -0,001\n0\n');
      expect(parC.sortie).toBe(parNode.sortie);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('recopie les octets d’un PNG à l’identique et vérifie leur empreinte', () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
    const source = programme(
      'programme :',
      '>lire les octets du fichier "photo.png" dans image',
      '>afficher nombre de image',
      '>afficher element 1 de image',
      '>afficher empreinte de image',
      '>ecrire image dans le fichier "copie.png"',
    );
    const { dossier, c, js } = produire(source, 'copie-binaire');
    try {
      const fichiers = { 'photo.png': png };
      const dossierNode = join(dossier, 'bin-js');
      const dossierC = join(dossier, 'bin-c');
      const parNode = lancer([process.execPath, js], [], fichiers, dossierNode);
      const parC = lancer([c], [], fichiers, dossierC);
      expect(parC).toEqual(parNode);
      expect(parC.code).toBe(0);
      expect(parC.sortie).toMatch(/^68\n137\n[0-9a-f]{64}\n$/);
      expect(readFileSync(join(dossierNode, 'copie.png'))).toEqual(png);
      expect(readFileSync(join(dossierC, 'copie.png'))).toEqual(png);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('un fichier de sauvegarde passe de Node à C et de C à Node', () => {
    const source = programme('programme :',
      '>variable etat = fiche avec score 12,5 et libelle "Étage 🧭" et niveaux [fiche avec ouvert vrai et objets ["carte", "clé"]]',
      '>si element 1 de arguments est egal a "ecrire" :',
      '>>sauvegarder etat dans la partie "départ" avec version 2',
      '>sinon :',
      '>>changer etat.score par -1',
      '>>essayer :',
      '>>>charger la partie "départ" dans etat',
      '>>si erreur :',
      '>>>afficher raison',
      '>>afficher (en json de etat)',
      '>>pour chaque emplacement dans parties sauvegardees :',
      '>>>afficher emplacement.date',
      '>>>afficher emplacement.version',
    );
    const { dossier, c, js } = produire(source, 'portabilite');
    try {
      const lancerDepuis = (commande: string[], mode: string) => {
        const resultat = lancer(commande, [mode], {}, join(dossier, 'execution'));
        expect(resultat.erreur).toBe('');
        expect(resultat.code).toBe(0);
        return resultat.sortie.trim().split('\n');
      };
      const dossierC = join(dossier, 'c', 'sauvegardes');
      const dossierJs = join(dossier, 'js', 'sauvegardes');
      const echanger = (depart: string, arrivee: string) => {
        mkdirSync(arrivee, { recursive: true });
        const [nom] = readdirSync(depart);
        writeFileSync(join(arrivee, nom!), readFileSync(join(depart, nom!)));
      };
      const verifier = (lignes: string[]) => {
        expect(JSON.parse(lignes[0]!)).toEqual({ score: 12.5, libelle: 'Étage 🧭', niveaux: [{ ouvert: true, objets: ['carte', 'clé'] }] });
        expect(lignes.slice(1)).toEqual([expect.stringMatching(/^\d{4}-\d\d-\d\dT/), '2']);
      };
      lancerDepuis([process.execPath, js], 'ecrire');
      echanger(dossierJs, dossierC);
      verifier(lancerDepuis([c], 'lire'));
      lancerDepuis([c], 'ecrire');
      echanger(dossierC, dossierJs);
      verifier(lancerDepuis([process.execPath, js], 'lire'));
      const fichierC = join(dossierC, readdirSync(dossierC)[0]!);
      writeFileSync(fichierC, readFileSync(fichierC, 'utf8').replace('Étage', 'étage'));
      const corrompue = lancerDepuis([c], 'lire');
      expect(corrompue[0]).toBe('La partie est illisible.');
      expect(JSON.parse(corrompue[1]!).score).toBe(-1);
      expect(corrompue).toHaveLength(2);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  const corpus = new URL('./cible-c/', import.meta.url).pathname;
  it('le tri numérique C conserve les représentations et l’ordre des égalités', () => {
    const source = programme('programme :', '>afficher trier [2, 1]');
    const { dossier } = produire(source, 'tri-nombres-binaire');
    try {
      const cwd = join(dossier, 'c');
      const sonde = join(corpus, 'tri-nombres-binaire.c');
      const options = asan ? ['-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : [];
      const cc = spawnSync(compilateurC, [...options, '-O1', '-std=c11', '-pthread', '-Wall', '-Wextra',
        '-I.', '-o', 'sonde', sonde, 'humalis.c'], { cwd, encoding: 'utf8' });
      expect(cc.stderr).toBe('');
      expect(cc.status).toBe(0);
      const resultat = lancer([join(cwd, 'sonde')], [], {}, join(dossier, 'lance-sonde'));
      expect(resultat.erreur).toBe('');
      expect(resultat.code).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  for (const fichier of readdirSync(corpus).filter((f) => f.endsWith('.humalis')).sort()) {
    it(`${fichier}`, () => {
      const source = readFileSync(join(corpus, fichier), 'utf8');
      const args = (/^# arguments : (.*)$/m.exec(source)?.[1] ?? '').split(' ').filter(Boolean);
      comparer(source, basename(fichier, '.humalis'), args);
    }, 60_000);
  }
});

describe.skipIf(!ccPresent)('la cible C : le code produit', () => {
  it('inclut la voie rapide seulement pour un tri numérique direct', () => {
    const execution = (action: string) => genererProgrammeC(
      compiler(programme('programme :', `>${action}`)).application!,
      { nom: 'tri', source: 'tri.humalis' },
    ).get('humalis.c');
    expect(execution('afficher trier [2, 1]')).toContain('static void h_tri_entiers_32(');
    expect(execution('afficher trier ["b", "a"]')).not.toContain('static void h_tri_entiers_32(');
    expect(execution('afficher "h_trier_nombres"')).not.toContain('static void h_tri_entiers_32(');
  });

  it('se lit : une fonction C par fonction Humalis, une variable par case, une ligne par action', () => {
    const r = compiler(readFileSync(new URL('../exemples/compter-mots.humalis', import.meta.url), 'utf8'));
    const c = genererProgrammeC(r.application!, { nom: 'compter-mots', source: 'compter-mots.humalis' }).get('programme.c')!;
    // « mots » n'est pas changé par la fonction : il est lu tel quel, sans copie ni case.
    expect(c).toContain('static HValeur compter(HValeur mots) {');
    expect(c).toContain('HValeur *compte = h_variable();');
    expect(c).toContain('h_ligne = 11; h_changer_cle(compte, *mot, h_plus(h_valeur_dans(*mot, *compte), h_entier(1))); h_vider(cadre);');
    expect(c).toContain('h_ligne = 13; h_changer_cle(compte, *mot, h_entier(1)); h_vider(cadre);');
    expect(c).toContain('return h_lancer(argc, argv, programme_humalis);');
  });

  it('le type connu s’écrit en C : des double et des bool, sans valeur générique ni cadre ; « nombre entier » est vérifié', () => {
    const source = programme('fonction factorielle avec n (nombre entier) rend nombre entier :', '>si n est inferieur ou egal a 1 :', '>>rendre 1', '>rendre n * factorielle(n - 1)', '', 'programme :', '>afficher factorielle(20)', '>afficher factorielle(25)');
    const c = genererProgrammeC(compiler(source).application!, { nom: 'f', source: 'f.humalis' }).get('programme.c')!;
    // La version en doubles (factorielle_d) ; l'aiguillage « factorielle » essaie d'abord la voie rapide (entiers-rapides.ts).
    expect(c).toContain('static double factorielle_d(double n) {');
    expect(c).toContain('n = h_entier_n(n, "la fonction « factorielle » (n)", 1);');
    expect(c).toContain('if (n <= 1.0) {');
    expect(c).toContain('h_entier_n((n * factorielle_d((n - 1.0))), "la fonction « factorielle » (rend nombre entier)", 4)');
    expect(c).not.toMatch(/factorielle_d\(double n\) \{\n  HCadre/);
    // Les mêmes nombres que JavaScript (des doubles), même au-delà de 2^53.
    expect(comparer(source, 'factorielle').sortie).toBe('2432902008176640000\n1.5511210043330986e+25\n');
  }, 60_000);

  it('une fonction pure en nombres entiers a une voie rapide en entiers machine, reprise en doubles au-delà de 2^53', () => {
    const source = programme(
      'fonction fib avec n (nombre entier) rend nombre entier :',
      '>si n est inferieur a 2 :',
      '>>rendre n',
      '>rendre fib(n - 1) + fib(n - 2)',
      '',
      'fonction factorielle avec n (nombre entier) rend nombre entier :',
      '>si n est inferieur ou egal a 1 :',
      '>>rendre 1',
      '>rendre n * factorielle(n - 1)',
      '',
      'fonction suite avec x (nombre entier) et y (nombre entier) et n (nombre entier) rend nombre entier :',
      '>si n est egal a 0 ou x est superieur a 1000000000000 :',
      '>>rendre x',
      '>rendre suite(y, x + y, n - 1)',
      '',
      'programme :',
      '>afficher fib(30)',
      '>afficher factorielle(18)',
      '>afficher factorielle(19)',
      '>afficher factorielle(25)',
      '>afficher suite(0, 1, 90)',
      '>afficher suite(-5, 3, 10)',
      '>afficher fib(5 / 2)',
    );
    const c = genererProgrammeC(compiler(source).application!, { nom: 'e', source: 'e.humalis' }).get('programme.c')!;
    expect(c).toContain('static int64_t fib_e(int64_t n)');
    expect(c).toContain('if (!h_e_dans(n)) return H_E_DEBORDE;');
    expect(c).toContain('h_plus_e(fib_e((n - INT64_C(1))), fib_e((n - INT64_C(2))))');
    expect(c).toContain('static double fib_d(double n)');
    // La version en doubles se rappelle elle-même, sans repasser par la voie rapide.
    expect(c).toMatch(/fib_d\(\(n - 1\.0\)\)/);
    const r = comparer(source, 'entiers-rapides');
    expect(r.sortie).toBe('832040\n6402373705728000\n121645100408832000\n1.5511210043330986e+25\n1548008755920\n-5\n');
    expect(r.erreur).toMatch(/^Erreur, ligne \d+ : la fonction « fib » \(n\) attend un nombre entier ; 2,5 n'en est pas un\.\n$/);
  }, 60_000);

  it('les calculs à virgule donnent exactement ceux de Node : pas de multiplication-addition fusionnée (FMA)', () => {
    // Le compilateur C peut fusionner « a * b + c » en une seule opération arrondie une fois ; JavaScript arrondit deux
    // fois. Sans le réglage, « 0.1 * 10 - 1 » valait 5.551115123125783e-17 en C, et 0 dans Node.
    const source = programme(
      'fonction calcul avec x et y et z :',
      '>rendre x * y + z',
      '',
      'fonction somme_des_produits avec u et v :',
      '>variable total = 0',
      '>pour chaque i de 1 a nombre de u :',
      '>>changer total par total + element i de u * element i de v',
      '>rendre total',
      '',
      'programme :',
      '>variable dixieme = en nombre de element 1 de arguments',
      '>afficher calcul(dixieme, 10, -1)',
      '>afficher calcul(dixieme, 3, -0.3)',
      '>afficher somme_des_produits([dixieme, 0.7, 1.1], [10, 3, 0.3])',
    );
    expect(comparer(source, 'fma', ['0.1']).sortie).toBe('0\n5.551115123125783e-17\n3.4299999999999997\n');
  }, 60_000);

  it('« pour chaque i de 1 a n » compte avec un entier machine et lit la liste par ce compteur, avec les mêmes résultats', () => {
    const source = programme(
      'fonction somme avec liste et fin :',
      '>variable total = 0',
      '>pour chaque i de 1 a fin :',
      '>>si i est egal a 3 :',
      '>>>passer au suivant',
      '>>si i est superieur a 6 :',
      '>>>arreter',
      '>>changer total par total + element i de liste * i',
      '>rendre total',
      '',
      'fonction produits avec u :',
      '>variable n = nombre de u',
      '>variable total = 0',
      '>pour chaque i de 1 a n :',
      '>>pour chaque j de 1 a n :',
      '>>>changer total par total + element i de u * element j de u / (i + j)',
      '>rendre total',
      '',
      'programme :',
      '>variable fin = en nombre de element 1 de arguments',
      '>afficher somme([1.5, 2, 3, 4, 5, 6, 7, 8], fin)',
      '>afficher somme([1, 2, 3], 2.7)',
      '>afficher somme([1, 2, 3], -4)',
      '>afficher produits([0.1, 0.2, 0.3, 0.4])',
      '>pour chaque k de -2 a 1 :',
      '>>afficher k',
      '>afficher somme([1, 2], 5)',
    );
    const c = genererProgrammeC(compiler(source).application!, { nom: 'k', source: 'k.humalis' }).get('programme.c')!;
    expect(c).toMatch(/int64_t i_k\b/);
    expect(c).toMatch(/h_element_(k|vue)\(/);
    const r = comparer(source, 'compteurs-entiers', ['7.9']);
    expect(r.sortie).toBe('82.5\n5\n0\n0.17928571428571433\n-2\n-1\n0\n1\n');
    expect(r.erreur).toMatch(/element 4 de … » : la liste a 2 éléments/);
  }, 60_000);

  it('une liste lue dans une boucle qui ne la change pas est lue par une vue en doubles, rendue à la sortie', () => {
    const source = programme(
      'fonction produit avec u et v :',
      '>variable n = nombre de u',
      '>variable total = 0',
      '>pour chaque i de 1 a n :',
      '>>pour chaque j de 1 a n :',
      '>>>changer total par total + element i de u * element j de v',
      '>rendre total',
      '',
      'fonction premier_negatif avec u :',
      '>pour chaque i de 1 a nombre de u :',
      '>>si element i de u est inferieur a 0 :',
      '>>>rendre i',
      '>rendre 0',
      '',
      'fonction doubles avec u :',
      '>pour chaque i de 1 a nombre de u :',
      '>>changer element i de u par element i de u * 2',
      '>rendre u',
      '',
      'fonction lire_trop avec u :',
      '>variable total = 0',
      '>pour chaque i de 1 a nombre de u + 1 :',
      '>>changer total par total + element i de u',
      '>rendre total',
      '',
      'programme :',
      '>afficher produit([1, 2.5, 3], [0.5, 1, 2])',
      '>afficher premier_negatif([3, 1, -2, 5])',
      '>afficher doubles([1, 2, 3])',
      '>essayer :',
      '>>afficher lire_trop([1, 2])',
      '>si erreur :',
      '>>afficher "rattrapé"',
      '>afficher produit([1, "deux"], [1, 1])',
    );
    const c = genererProgrammeC(compiler(source).application!, { nom: 'v', source: 'v.humalis' }).get('programme.c')!;
    expect(c).toContain('h_vue_n(');
    // « doubles » change sa liste dans la boucle : pas de vue.
    expect(c.slice(c.indexOf('/* fonction doubles'), c.indexOf('/* fonction lire_trop'))).not.toContain('h_vue_n(');
    const r = comparer(source, 'vues');
    // « 1 * "deux" » vaut NaN, comme dans Node : la liste qui n'est pas faite que de nombres n'a pas de vue.
    expect(r.sortie).toBe('22.75\n3\n[ 2, 4, 6 ]\nrattrapé\nNaN\n');
  }, 60_000);

  it('« nombre de » compte les octets reçus par une fonction (le type n’y est pas connu)', () => {
    // Défaut trouvé en écrivant le banc de tri en C : h_nombre_de ne connaissait pas les octets et rendait rien (0).
    const source = programme(
      'fonction taille avec brut :',
      '>rendre nombre de brut',
      '',
      'fonction lire_entiers avec brut :',
      '>variable n = quotient de nombre de brut par 4',
      '>variable nombres = liste de n fois 0',
      '>pour chaque i de 1 a n :',
      '>>changer element i de nombres par entier de brut 4 * i - 3 a 4 * i, poids faible d\'abord',
      '>rendre nombres',
      '',
      'programme :',
      '>variable brut = octets de "été !"',
      '>afficher taille(brut)',
      '>afficher lire_entiers(octets de "abcdefgh")',
    );
    expect(comparer(source, 'nombre-octets').sortie).toBe('7\n[ 1684234849, 1751606885 ]\n');
  }, 60_000);

  it('« entier de » lit des octets sans les recopier : 100 000 entiers d’un fichier binaire en un instant', () => {
    // Défaut trouvé avec le banc de tri : pour des octets, chaque « entier de » recopiait tous les octets dans une liste
    // (400 000 octets pour en lire 4) ; 100 000 lectures prenaient 160 s.
    const octets = Buffer.alloc(400_000);
    for (let i = 0; i < 100_000; i++) octets.writeUInt32LE((i * 2654435761) % 1_000_000_000, 4 * i);
    const source = programme(
      'fonction lire_entiers avec brut :',
      '>variable n = quotient de nombre de brut par 4',
      '>variable nombres = liste de n fois 0',
      '>pour chaque i de 1 a n :',
      '>>changer element i de nombres par entier de brut 4 * i - 3 a 4 * i, poids faible d\'abord',
      '>rendre nombres',
      '',
      'programme :',
      '>lire les octets du fichier "entiers.bin" dans brut',
      '>variable nombres = lire_entiers(brut)',
      '>afficher nombre de nombres',
      '>afficher element 1 de nombres',
      '>afficher element 100000 de nombres',
      '>afficher entier de brut 5 a 8, poids fort d\'abord, signe',
    );
    const debut = Date.now();
    const r = comparer(source, 'octets-rapides', [], { 'entiers.bin': octets as unknown as string });
    expect(r.sortie.split('\n')[0]).toBe('100000');
    expect(Date.now() - debut).toBeLessThan(30_000);
  }, 40_000);

  it('un type déduit qui ne tient pas (un « rendre » d’un autre type) garde la valeur générique', () => {
    const source = programme('fonction lente avec n :', '>essayer :', '>>rendre element 5 de [1, 2]', '>si erreur :', '>>rendre "rattrapé : {raison}"', '', 'programme :', '>afficher lente(1)');
    const c = genererProgrammeC(compiler(source).application!, { nom: 'l', source: 'l.humalis' }).get('programme.c')!;
    expect(c).toContain('static HValeur lente(double n) {');
    expect(comparer(source, 'lente').sortie).toBe('rattrapé : « element 5 de … » : la liste a 2 éléments, de la position 1 à 2.\n');
  }, 60_000);

  it('les fuseaux horaires en WebAssembly sont refusés à la ligne de chaque opération', () => {
    const source = programme('programme :', '>afficher fuseau horaire', '>afficher heure de maintenant');
    const application = compiler(source).application!;
    const diagnostics = verifierPourC(application, 'fuseaux.humalis', { wasm: true });
    expect(diagnostics.map((d) => d.ligne)).toEqual([2, 3]);
    expect(diagnostics.every((d) => d.message.includes('les fuseaux horaires demandent un système POSIX'))).toBe(true);
  });

  it('le C conserve le fuseau initial et traite les changements d’heure comme Node', () => {
    const source = programme('programme :',
      '>variable repetition = date et heure "2026-11-01 01:30" a "America/New_York"',
      '>afficher heure de repetition a "UTC"',
      '>afficher heure de repetition',
      '>essayer :',
      '>>afficher date et heure "2026-03-08 02:30" a "America/New_York"',
      '>si erreur :',
      '>>afficher raison',
      '>variable zone = "Asia/Inconnue"',
      '>essayer :',
      '>>afficher heure de repetition a zone',
      '>si erreur :',
      '>>afficher raison',
      '>afficher heure de repetition',
    );
    const resultat = comparer(source, 'fuseaux-changements').sortie.split('\n');
    expect(resultat[0]).toBe('05:30');
    expect(resultat[1]).toBe(resultat[4]);
    expect(resultat[2]).toContain('n’existe pas dans le fuseau « America/New_York »');
    expect(resultat[3]).toBe('le fuseau « Asia/Inconnue » est inconnu.');
  }, 60_000);

  it('les tâches ne vont pas en WebAssembly (sans fils d’exécution) : refusées avec leur ligne', () => {
    const taches = compiler(readFileSync(new URL('../exemples/taches.humalis', import.meta.url), 'utf8'));
    expect(verifierPourC(taches.application!)).toEqual([]);
    expect(verifierPourC(taches.application!, 'taches.humalis', { wasm: true }).map((d) => `${d.ligne} ${d.message}`)).toEqual([
      "21 cible C : « lancer tache » n'existe pas en WebAssembly, qui n'a pas de fils d'exécution : compilez sans --wasm.",
      "22 cible C : « lancer tache » n'existe pas en WebAssembly, qui n'a pas de fils d'exécution : compilez sans --wasm.",
      "23 cible C : « lancer tache » n'existe pas en WebAssembly, qui n'a pas de fils d'exécution : compilez sans --wasm.",
      "37 cible C : « lancer tache » n'existe pas en WebAssembly, qui n'a pas de fils d'exécution : compilez sans --wasm.",
    ]);
  });

  it('les contrats (« entre », « exige que ») et les unités de mesure : la même sortie que Node', () => {
    const source = programme(
      'fonction n avec x (nombre entre 0 et 10) rend nombre entre 0 et 5 :',
      '>exige que x est plus grand que 1',
      '>rendre x',
      '',
      'programme :',
      '>variable lu = 20',
      '>essayer :',
      '>>afficher n(lu)',
      '>si erreur :',
      '>>afficher raison',
      '>essayer :',
      '>>afficher n(8)',
      '>si erreur :',
      '>>afficher raison',
      '>afficher n(4)',
      '>variable vitesse = 100 metres / 20 secondes',
      '>afficher "{vitesse en kilometres par heure}"',
    );
    expect(comparer(source, 'contrats').sortie).toBe("la fonction « n » attend pour « x » un nombre entre 0 et 10 ; 20 n'y est pas.\nla fonction « n » rend un nombre entre 0 et 5 ; 8 n'y est pas.\n4\n18\u00a0km/h\n");
  }, 60_000);

  it('les valeurs passent par copie, sans ramasse-miettes : une liste partagée est recopiée quand on la change', () => {
    const source = programme(
      'fonction ajouter_un avec l :', '>ajouter 1 a l', '>rendre l', '',
      'programme :', '>variable a1 = [1, 2]', '>variable b1 = a1', '>ajouter 3 a b1', '>variable c1 = ajouter_un(a1)',
      '>afficher a1', '>afficher b1', '>afficher c1',
    );
    expect(comparer(source, 'copie').sortie).toBe('[ 1, 2 ]\n[ 1, 2, 3 ]\n[ 1, 2, 1 ]\n');
  }, 60_000);

  it('une erreur non rattrapée donne sa ligne Humalis et le code 1 ; « quitter » donne son code', () => {
    const erreur = comparer(programme('programme :', '>afficher "avant"', '>refuser "Stock épuisé"'), 'refus');
    expect(erreur).toMatchObject({ code: 1, sortie: 'avant\n', erreur: 'Erreur, ligne 3 : Stock épuisé\n' });
    expect(comparer(programme('programme :', '>quitter avec le code 7'), 'quitter').code).toBe(7);
  }, 60_000);

  it('se compile aussi sans système de fichiers (-DH_SANS_SYSTEME), pour une carte sans système d’exploitation', () => {
    const dossier = mkdtempSync(join(dossierEssais, 'sans-systeme-'));
    try {
      const r = compiler(programme('programme :', '>afficher "bonjour"'));
      for (const [chemin, contenu] of genererProgrammeC(r.application!, { nom: 'b', source: 'b.humalis' })) writeFileSync(join(dossier, chemin), contenu);
      const cc = spawnSync(compilateurC, ['-std=c11', '-Wall', '-Wextra', '-pedantic', '-DH_SANS_SYSTEME', '-c', 'humalis.c', '-o', 'humalis.o'], { cwd: dossier, encoding: 'utf8' });
      expect(cc.stderr).toBe('');
      expect(cc.status).toBe(0);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it.skipIf(!asan)('« make verifier » construit le programme avec AddressSanitizer et UBSan', () => {
    const r = compiler(programme('programme :', '>afficher "bonjour"'));
    const makefile = genererProgrammeC(r.application!, { nom: 'b', source: 'b.humalis' }).get('Makefile')!;
    expect(makefile).toContain('-fsanitize=address,undefined');
  });
});

describe.skipIf(!ccPresent)('« utiliser bibliotheque » : appeler une fonction C depuis Humalis', () => {
  const BIBLIOTHEQUES = [
    'utiliser bibliotheque "m" :',
    '>fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt"',
    '>fonction angle avec y (nombre) et x (nombre) rend nombre depuis "atan2"',
    '',
    'utiliser bibliotheque "c" :',
    '>fonction valeur_absolue avec n (nombre entier) rend nombre entier depuis "abs"',
    '>fonction variable_systeme avec nom (texte) rend texte depuis "getenv"',
    '',
  ];

  it('la fonction C reçoit et rend des valeurs Humalis ; un nombre entier est vérifié à l’appel', () => {
    const source = programme(...BIBLIOTHEQUES, 'programme :', '>afficher racine_cubique(27)', '>afficher angle(1, 1)', '>afficher valeur_absolue(-42)',
      '>afficher variable_systeme("HUMALIS_ABSENTE")', '>afficher transformer [8, 64] avec racine_cubique', '>variable moitie = 5 / 2', '>afficher valeur_absolue(moitie)');
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { dossier, c } = produireC(source);
    try {
      const fini = spawnSync(c, [], { encoding: 'utf8', env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
      expect(fini.stdout).toBe('3\n0.7853981633974483\n42\nnull\n[ 2, 4 ]\n');
      expect(fini.stderr).toBe('Erreur, ligne 16 : la fonction « valeur_absolue » (n) attend un nombre entier ; 2,5 n\'en est pas un.\n');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
    const code = genererProgrammeC(r.application!, { nom: 'b', source: 'b.humalis' }).get('programme.c')!;
    expect(code).toContain('extern double cbrt(double);');
    expect(code).toContain('extern const char *getenv(const char *);');
    expect(code).toContain('double x_c = h_c_double(h_c_0, "la fonction « racine_cubique » (x)");');
    expect(bibliothequesC(r.application!)).toEqual(['m', 'c']);
  }, 60_000);

  it('les autres cibles la refusent, avec sa ligne', async () => {
    const { verifierPourLeProgramme } = await import('../src/cibles/programme/projet.js');
    const r = compiler(programme(...BIBLIOTHEQUES, 'programme :', '>afficher racine_cubique(27)'));
    expect(verifierPourLeProgramme(r.application!).map((d) => `${d.ligne} ${d.message}`)[0]).toBe('2 la fonction « racine_cubique » vient de la bibliothèque C « m » (cbrt) : elle n\'existe que dans un programme natif. Compilez avec --cible programme --natif.');
  });

  it('la phrase est vérifiée : les types, « depuis », le nom C', () => {
    const erreur = (...lignes: string[]) => compiler(programme(...lignes, '', 'programme :', '>afficher "x"')).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)[0];
    expect(erreur('utiliser bibliotheque "m" :', '>fonction f avec x rend nombre depuis "cbrt"')).toContain('le type de « x » entre parenthèses');
    expect(erreur('utiliser bibliotheque "m" :', '>fonction f avec x (liste de nombres) rend nombre depuis "cbrt"')).toContain('une fonction C reçoit et rend un nombre, un nombre entier, un texte ou un booleen');
    expect(erreur('utiliser bibliotheque "m" :', '>fonction f avec x (nombre) rend nombre')).toContain('écrivez « depuis » puis le nom de la fonction en C');
    expect(erreur('utiliser bibliotheque "m" :', '>fonction f avec x (nombre) rend nombre depuis "racine cubique"')).toContain('n\'est pas un nom de fonction C');
  });
});

describe('la cible C : ce qui n’est pas encore traduit est refusé, avec sa ligne', () => {
  it('une requête, « en meme temps », « lancer la commande » : une erreur par endroit', () => {
    const r = compiler(programme('programme :', '>variable reponse = rien', '>envoyer requete vers "https://exemple.org/a" dans reponse', '>lancer la commande "git" avec ["status"] dans resultat', '>afficher "x"'));
    const refus = verifierPourC(r.application!);
    expect(refus.map((d) => d.ligne)).toEqual([3, 4]);
    expect(refus[0]!.message).toBe('cible C : « envoyer requete » n\'existe pas encore dans la cible C (un programme C sait calculer, afficher, lire et écrire des fichiers, attendre et quitter).');
    expect(refus[1]!.message).toBe('cible C : « lancer la commande » n\'existe pas encore dans la cible C.');
  });

  it('le CSV, pas encore écrit en C', () => {
    const r = compiler(programme('programme :', '>afficher en csv de [1]'));
    expect(verifierPourC(r.application!).map((d) => `${d.ligne} ${d.message}`)).toEqual([
      '2 cible C : « en csv de » n\'existe pas encore dans la cible C.',
    ]);
  });

  it('un fichier sans bloc « programme : »', () => {
    const r = compiler('page "a" :\n    titre "A"');
    expect(verifierPourC(r.application!)[0]!.message).toContain('ce fichier n\'a pas de bloc « programme : »');
  });
});

describe.skipIf(!ccPresent)('la commande « humalis compile --cible c »', () => {
  const cli = new URL('../dist/cli.js', import.meta.url).pathname;
  it.skipIf(!existsSync(cli))('écrit programme.c, l’exécution, un Makefile, et construit le programme', () => {
    const dossier = mkdtempSync(join(dossierEssais, 'commande-'));
    try {
      writeFileSync(join(dossier, 'bonjour.humalis'), programme('programme :', '>afficher "Bonjour, {element 1 de arguments}"'));
      const fini = spawnSync(process.execPath, [cli, 'compile', 'bonjour.humalis', '--cible', 'c', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8' });
      expect(fini.status).toBe(0);
      expect(readdirSync(join(dossier, 'sortie')).filter((n) => !n.startsWith('.')).sort()).toEqual(['LISEZMOI.md', 'Makefile', 'humalis.c', 'humalis.h', 'programme', 'programme.c']);
      expect(spawnSync(join(dossier, 'sortie', 'programme'), ['monde'], { encoding: 'utf8' }).stdout).toBe('Bonjour, monde\n');
      // L'ancien nom « c » reste accepté ; le message donne le nom de la commande, « programme --natif ».
      const refuse = spawnSync(process.execPath, [cli, 'verifier', 'bonjour.humalis', '--cible', 'c'], { cwd: dossier, encoding: 'utf8' });
      expect(refuse.stderr).toContain('Aucune erreur pour la cible programme --natif.');
      const nouveau = spawnSync(process.execPath, [cli, 'verifier', 'bonjour.humalis', '--cible', 'programme', '--natif'], { cwd: dossier, encoding: 'utf8' });
      expect(nouveau.stderr).toBe(refuse.stderr);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});

// Le débogueur (essai du 4 déc.) : lldb s'arrêtait sur programme.c, jamais sur le fichier Humalis.
const lldbPresent = process.platform === 'darwin' && spawnSync('lldb', ['--version'], { encoding: 'utf8' }).status === 0;
describe.skipIf(!ccPresent || !lldbPresent)('la cible C dans le débogueur (lldb)', () => {
  it('un point d’arrêt sur une ligne Humalis, les variables sous leur nom, le pas à pas d’une ligne Humalis à la suivante', (contexte) => {
    const source = [
      'fonction doubler avec n (nombre) rend nombre :',
      '    variable resultat = n * 2',
      '    rendre resultat',
      '',
      'programme :',
      '    variable prix = 21',
      '    variable total = doubler(prix)',
      '    afficher "Total : {total}"',
    ].join('\n');
    const r = compiler(source);
    const dossier = mkdtempSync(join(dossierEssais, 'lldb-'));
    writeFileSync(join(dossier, 'calcul.humalis'), source);
    mkdirSync(join(dossier, 'c'));
    const fichiers = appliquerLignesHumalis(avecReperes(() => genererProgrammeC(r.application!, { nom: 'calcul', source: 'calcul.humalis' })), { fichiers: ['calcul.humalis'], versLesSources: '..', dossierAbsolu: dossier, lire: () => source });
    for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, 'c', chemin), contenu);
    const make = spawnSync('make', ['deboguer'], { cwd: join(dossier, 'c'), encoding: 'utf8' });
    expect(make.stderr).toBe('');
    expect(make.status).toBe(0);
    const lldb = spawnSync('lldb', ['-b', '-o', 'breakpoint set --file calcul.humalis --line 7', '-o', 'run', '-o', 'frame variable prix', '-o', 'thread step-in', '-o', 'frame variable n', '-o', 'thread step-out', '-o', 'next', '-o', 'kill', './programme-debogue'], { cwd: join(dossier, 'c'), encoding: 'utf8', timeout: 60_000 });
    const sortie = lldb.stdout;
    // Sans le mode développeur de macOS, lancer un programme sous lldb demande une autorisation (valable quelques heures) :
    // expirée, ou l'écran verrouillé, lldb attend une fenêtre de mot de passe que personne ne voit, jusqu'au délai. Ce
    // blocage AVANT le lancement du programme vient de la machine, pas de la cible C : l'essai est sauté, raison écrite.
    // Un blocage APRÈS le lancement reste un échec.
    if ((lldb.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT' && !/Process \d+ launched/.test(sortie ?? '')) {
      contexte.skip('lldb attend l’autorisation de débogage de macOS (mode développeur désactivé, autorisation expirée ou écran verrouillé) : rien n’a été lancé');
    }
    expect(sortie).toMatch(/Breakpoint 1: where = programme-debogue`programme_humalis \+ \d+ at calcul\.humalis:7/);
    expect(sortie).toMatch(/stop reason = breakpoint 1\.1[\s\S]*calcul\.humalis:7/);
    expect(sortie).toContain('(double) prix = 21');
    // « step-in » : la première ligne de « doubler », son paramètre lu ; « next » après en être sorti : la ligne Humalis suivante.
    expect(sortie).toMatch(/stop reason = step in[\s\S]*calcul\.humalis:2/);
    expect(sortie).toContain('(double) n = 21');
    expect(sortie).toMatch(/stop reason = step over[\s\S]*calcul\.humalis:8/);
    expect(sortie).not.toMatch(/at programme\.c:/);
  }, 120_000);
});

describe.skipIf(!ccPresent)('la cible C : une fonction jamais appelée (défaut trouvé le 1er décembre)', () => {
  it('se compile sans avertissement, avec -Wall -Wextra', () => {
    const source = programme('fonction inutile avec x (nombre) rend nombre :', '>rendre x * 2', '', 'type compte :', '>solde : nombre', '', '>fonction double rend nombre :', '>>rendre solde * 2', '', 'programme :', '>afficher 1');
    expect(comparer(source, 'jamais-appelee').sortie).toBe('1\n');
  }, 60_000);
});

describe.skipIf(!ccPresent)('la cible C et la cible programme : vrai et faux (défaut trouvé le 1er décembre)', () => {
  it('un booléen s’affiche « vrai » ou « faux », seul, dans un texte, dans une liste et dans une fiche', () => {
    const source = programme('programme :', '>variable ok = 2 est superieur a 1', '>afficher ok', '>afficher faux', '>afficher "{ok}"', '>afficher [vrai, faux]', '>afficher fiche avec ok vrai et n 3', '>variable non_plus = 1 est superieur a 2', '>afficher "fini : {non_plus}"');
    expect(comparer(source, 'vrai-faux').sortie).toBe('vrai\nfaux\nvrai\n[ vrai, faux ]\n{ ok: vrai, n: 3 }\nfini : faux\n');
  }, 60_000);
});

describe.skipIf(!ccPresent)('la cible C : les motifs (expressions régulières)', () => {
  it('correspond au motif, trouver le motif et remplacer le motif donnent la même sortie que Node', () => {
    const source = readFileSync(new URL('../exemples/motifs.humalis', import.meta.url), 'utf8');
    const resultat = comparer(source, 'motifs');
    expect(resultat.code).toBe(0);
    expect(resultat.sortie).toBe(
      "vrai\nfaux\n[ '104', '27', '9001' ]\n[ 'un', 'deux', 'trois' ]\nCommande # puis # et #\n01/12/2026\ntrop d'espaces ici\n[]\n"
      + "vrai\nfievre elevee\n[ 'éé', 'é', 'é' ]\n[ 'été', 'fièvre', 'Noël' ]\né.é\n42/éé\n",
    );
  }, 60_000);

  it('refuse clairement les syntaxes JavaScript hors sous-ensemble POSIX (regards, paresseux, références arrière)', () => {
    const source = programme(
      'programme :',
      '>essayer :',
      '>>variable ok1 = "abc" correspond au motif "a(?=b)"',
      '>>afficher ok1',
      '>si erreur :',
      '>>afficher raison',
      '>essayer :',
      '>>variable m1 = trouver le motif "a+?" dans "aaa"',
      '>>afficher m1',
      '>si erreur :',
      '>>afficher raison',
      '>essayer :',
      '>>variable ok2 = "aa" correspond au motif "(a)\\1"',
      '>>afficher ok2',
      '>si erreur :',
      '>>afficher raison',
    );
    const { dossier, c } = produireC(source);
    try {
      const fini = spawnSync(c, [], { encoding: 'utf8', env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
      expect(fini.status).toBe(0);
      const lignes = fini.stdout.trim().split('\n');
      expect(lignes).toHaveLength(3);
      expect(lignes[0]).toContain('(?');
      expect(lignes[1]).toContain('paresseux');
      expect(lignes[2]).toContain('référence');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);
});

// ─── Les fiches à forme fixe (formes.ts) ───────────────────────────────────────────────────────────────────────────

/** Ce que l'analyse des formes décide pour un programme : chaque forme par ses champs, et qui la porte. */
function formesDe(source: string) {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  const a = new GenerateurC(r.application!, 'f.humalis').formes;
  const nom = (k: number | undefined) => (k === undefined ? undefined : a.formes[k - 1]!.champs.map((c) => `${c.nom}:${c.sorte === 'forme' ? `F${c.forme}` : c.sorte}`).join(' '));
  return {
    formes: a.formes.map((f) => nom(f.numero)),
    retours: Object.fromEntries([...a.retours].map(([f, k]) => [f, nom(k)])),
    parametres: Object.fromEntries([...a.parametres].filter(([, ks]) => ks.some((k) => k !== undefined)).map(([f, ks]) => [f, ks.map(nom)])),
    locales: Object.fromEntries([...a.locales].filter(([, m]) => m.size).map(([f, m]) => [f, Object.fromEntries([...m].map(([x, k]) => [x, nom(k)]))])),
  };
}

const ARBRES = programme(
  'fonction arbre avec profondeur :',
  '>si profondeur est egal a 0 :',
  '>>rendre fiche avec gauche rien et droite rien',
  '>rendre fiche avec gauche arbre(profondeur - 1) et droite arbre(profondeur - 1)',
  '',
  'fonction compter avec noeud :',
  '>si noeud.gauche est rien :',
  '>>rendre 1',
  '>rendre 1 + compter(noeud.gauche) + compter(noeud.droite)',
  '',
);

describe('la cible C : l’analyse des fiches à forme fixe (liste blanche)', () => {
  it('binary-trees entre dans la forme : la fiche écrite, son créateur, son lecteur et la variable qui la garde', () => {
    const source = readFileSync(new URL('../bancs/humalis/arbres.humalis', import.meta.url), 'utf8');
    expect(formesDe(source)).toEqual({
      formes: ['gauche:F1 droite:F1'],
      retours: { arbre: 'gauche:F1 droite:F1' },
      parametres: { compter: ['gauche:F1 droite:F1'] },
      locales: { arbres: { longue: 'gauche:F1 droite:F1' } },
    });
  });

  it('les champs nombres et booléens, une chaîne construite dans une boucle, « est egal a rien »', () => {
    const source = programme(
      'fonction chaine avec n :',
      '>variable l = rien',
      '>pour chaque i de 1 a n :',
      '>>changer l par fiche avec valeur i * 1.5 et pair vrai et suivant l',
      '>rendre l',
      '',
      'fonction somme avec l :',
      '>si l est egal a rien :',
      '>>rendre 0',
      '>rendre l.valeur + somme(l.suivant)',
      '',
      'programme :',
      '>afficher somme(chaine(4))',
    );
    expect(formesDe(source)).toEqual({
      formes: ['valeur:n pair:b suivant:F1'],
      retours: { chaine: 'valeur:n pair:b suivant:F1' },
      parametres: { somme: ['valeur:n pair:b suivant:F1'] },
      locales: { chaine: { l: 'valeur:n pair:b suivant:F1' } },
    });
  });

  it('ce qui sort de la forme la rejette : afficher, mettre dans une liste, comparer, changer un champ, un texte, une fonction en valeur', () => {
    const avec = (...lignes: string[]) => formesDe(programme(...ARBRES.split('\n'), ...lignes));
    // Le paramètre mis dans une liste : voir reçoit une fiche générique (arbre rend sa forme, convertie à l'appel) ; compter garde la sienne.
    expect(avec('fonction voir avec noeud :', '>variable l = [noeud, noeud]', '>rendre nombre de l', '', 'programme :', '>afficher voir(arbre(2))', '>afficher compter(arbre(2))').parametres).toEqual({ compter: ['gauche:F1 droite:F1'] });
    // Une variable mise dans une liste, comparée, changée champ par champ, lue dans un texte, en JSON : générique.
    for (const usage of [['>afficher [t]'], ['>si t est egal a arbre(1) :', '>>afficher 1'], ['>changer t.gauche par rien'], ['>afficher "{t.gauche}"'], ['>afficher en json de t']]) {
      expect(avec('programme :', '>variable t = arbre(2)', ...usage, '>afficher compter(t)').locales).toEqual({});
    }
    // compter passée comme valeur (transformer) : ses paramètres restent génériques.
    expect(avec('programme :', '>afficher transformer [arbre(1), arbre(2)] avec compter').parametres).toEqual({});
    // Une fiche générique passée à compter : compter reste générique.
    expect(avec('programme :', '>variable l = [fiche avec gauche rien et droite rien]', '>afficher compter(element 1 de l)').parametres).toEqual({});
    // Un champ qui reçoit un texte : la forme n'existe pas.
    expect(avec('programme :', '>afficher fiche avec gauche "x" et droite rien').formes).toEqual([]);
    // Une variable déclarée rien puis lue par un champ (lecture facultative) : générique.
    expect(avec('programme :', '>variable t = rien', '>changer t par arbre(1)', '>si t.gauche est rien :', '>>afficher 1').locales).toEqual({});
  });
});

describe.skipIf(!ccPresent)('la cible C : les fiches à forme fixe, la même sortie que Node', () => {
  it('binary-trees : de vraies structures C, converties en fiches à l’affichage', () => {
    const source = programme(
      ...ARBRES.split('\n'),
      'fonction arbres avec n :',
      '>variable longue = arbre(n)',
      '>variable total = 0',
      '>variable d = 4',
      '>tant que d est inferieur ou egal a n :',
      '>>variable iterations = 1',
      '>>repeter n - d + 4 fois :',
      '>>>changer iterations par iterations * 2',
      '>>repeter iterations fois :',
      '>>>changer total par total + compter(arbre(d))',
      '>>changer d par d + 2',
      '>rendre total + compter(longue)',
      '',
      'programme :',
      '>afficher arbres(6)',
      '>afficher arbre(2)',
      '>afficher [arbre(0), compter(arbre(3))]',
      '>afficher "{compter(arbre(2))} nœuds : {arbre(1)}"',
      '>afficher en json de arbre(1)',
    );
    const c = genererProgrammeC(compiler(source).application!, { nom: 'a', source: 'a.humalis' }).get('programme.c')!;
    expect(c).toContain('typedef struct HF_1 HF_1;');
    expect(c).toMatch(/static HF_1 \*arbre\(double profondeur\)/);
    expect(c).toMatch(/static double compter\(HF_1 \*noeud\)/);
    expect(c).not.toContain('h_fiche_cles(2, cles_1, (HValeur[]){H_RIEN_V, H_RIEN_V})');
    const r = comparer(source, 'formes-arbres');
    expect(r.code).toBe(0);
    expect(r.sortie.split('\n')[0]).toBe('4143');
  }, 60_000);

  it('un arbre partagé entre deux parents, remplacé, gardé : ni fuite ni double libération', () => {
    const source = programme(
      ...ARBRES.split('\n'),
      'fonction paire avec x et y :',
      '>rendre fiche avec gauche x et droite y',
      '',
      'fonction gauche_de avec t :',
      '>rendre t.gauche',
      '',
      'fonction partages avec n :',
      '>variable feuille = arbre(1)',
      '>variable deux = paire(feuille, feuille)',
      '>variable haut = fiche avec gauche deux et droite deux',
      '>variable total = compter(haut) + compter(deux)',
      '>changer feuille par arbre(2)',
      '>changer deux par gauche_de(haut)',
      '>changer haut par haut.droite',
      '>changer total par total + compter(haut) + compter(feuille) + compter(deux)',
      '>repeter n fois :',
      '>>changer feuille par paire(feuille, haut)',
      '>changer total par total + compter(feuille)',
      '>changer haut par rien',
      '>si haut est rien :',
      '>>changer total par total + 1000',
      '>rendre total',
      '',
      'fonction dag avec n :',
      '>variable t = arbre(0)',
      '>repeter n fois :',
      '>>changer t par fiche avec gauche t et droite t',
      '>rendre t',
      '',
      'programme :',
      '>afficher partages(5)',
      '>afficher dag(3)',
      '>afficher compter(dag(20))',
    );
    const r = comparer(source, 'formes-partages');
    expect(r.code).toBe(0);
    expect(r.erreur).toBe('');
  }, 60_000);

  it('les champs nombres et booléens, et une chaîne de 200 000 fiches libérée sans récursion', () => {
    const source = programme(
      'fonction chaine avec n :',
      '>variable l = rien',
      '>pour chaque i de 1 a n :',
      '>>changer l par fiche avec valeur i * 1.5 et pair vrai et suivant l',
      '>rendre l',
      '',
      'fonction somme avec l :',
      '>si l est egal a rien :',
      '>>rendre 0',
      '>rendre l.valeur + somme(l.suivant)',
      '',
      'fonction premier avec l :',
      '>si l.pair :',
      '>>rendre l.valeur',
      '>rendre -1',
      '',
      'programme :',
      '>afficher chaine(3)',
      '>afficher somme(chaine(4))',
      '>variable longue = chaine(200000)',
      '>afficher premier(longue)',
      '>changer longue par chaine(2)',
      '>afficher premier(longue)',
      '>afficher en json de chaine(2)',
    );
    const r = comparer(source, 'formes-chaine');
    expect(r.code).toBe(0);
    expect(r.sortie).toContain('300000\n');
  }, 60_000);

  it('une lecture sur rien : la même erreur, à la même ligne, rattrapée ou non, sans fuite', () => {
    const source = programme(
      ...ARBRES.split('\n'),
      'fonction bancal avec n :',
      '>rendre fiche avec gauche arbre(n) et droite rien',
      '',
      // Un « rendre » de forme et un paramètre de forme sous « essayer » : l'erreur remonte au milieu, rien ne fuit.
      'fonction prudent avec noeud :',
      '>essayer :',
      '>>rendre compter(noeud)',
      '>si erreur :',
      '>>rendre -1',
      '',
      'fonction sur avec n :',
      '>variable t = bancal(n)',
      '>essayer :',
      '>>variable c = compter(t)',
      '>>rendre t',
      '>si erreur :',
      '>>rendre arbre(n)',
      '',
      'programme :',
      '>variable garde = arbre(3)',
      '>essayer :',
      '>>afficher compter(bancal(2))',
      '>si erreur :',
      '>>afficher "rattrapé : {raison}"',
      '>afficher prudent(bancal(1))',
      '>afficher prudent(garde)',
      '>afficher compter(sur(2))',
      '>afficher compter(garde)',
      '>afficher compter(fiche avec gauche arbre(2) et droite bancal(1))',
    );
    const r = comparer(source, 'formes-erreurs');
    expect(r.code).toBe(1);
    expect(r.sortie).toMatch(/^rattrapé : .*gauche.*\n-1\n15\n7\n15\n$/);
    expect(r.erreur).toMatch(/^Erreur, ligne 7 : .*gauche/);
  }, 60_000);

  it('des champs nommés comme les noms internes du C (x, f, n), une forme sans champ de forme', () => {
    const source = programme(
      'fonction point avec base :',
      '>rendre fiche avec x base et f base * 2 et n vrai',
      '',
      'fonction somme avec p :',
      '>si p.n :',
      '>>rendre p.x + p.f',
      '>rendre 0',
      '',
      'programme :',
      '>afficher somme(point(1.5))',
      '>afficher point(2)',
    );
    expect(formesDe(source).formes).toEqual(['x:n f:n n:b']);
    expect(comparer(source, 'formes-noms').sortie).toMatch(/^4\.5\n/);
  }, 60_000);

  it('une fonction de forme appelée avec une fiche générique : tout reste générique, même sortie', () => {
    const source = programme(
      ...ARBRES.split('\n'),
      'programme :',
      '>variable l = [arbre(2), fiche avec gauche rien et droite rien]',
      '>afficher compter(element 1 de l)',
      '>afficher compter(arbre(3))',
      '>variable x = arbre(1)',
      '>afficher x',
    );
    expect(comparer(source, 'formes-frontiere').sortie).toMatch(/^7\n15\n\{/);
  }, 60_000);
});
