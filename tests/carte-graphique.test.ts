import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { programme, erreurs, avertissements } from './analyse/aide.js';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { ecrireNoyau, noyauSomme, noyauProduitMatrices } from '../src/cibles/commun/gpu.js';
import type { ActionParalleleRI } from '../src/ri/gpu.js';

const tout = (source: string) => [...erreurs(source), ...avertissements(source)];

const FONCTIONS = [
  'fonction carre avec x (nombre) rend nombre :',
  '>rendre x * x',
  'fonction borne avec v (nombre) et haut (nombre) rend nombre :',
  '>si v est superieur a haut :',
  '>>rendre haut',
  '>rendre v',
  'fonction avancer avec xs (liste de nombres) et vxs (liste de nombres) et duree (nombre) rend liste de nombres :',
  '>variable suivantes = liste de nombre de xs fois 0',
  '>pour chaque i de 1 a nombre de xs sur la carte graphique :',
  '>>changer element i de suivantes par borne(element i de xs + element i de vxs * duree, 100)',
  '>rendre suivantes',
];

const PROGRAMME = programme(
  ...FONCTIONS,
  'programme :',
  '>variable xs = [1, 2, 3, 4]',
  '>variable apres = avancer(xs, [10, 20, 30, 400], 0,5)',
  '>afficher "avancer : {joindre apres avec ", "}"',
  '>variable carres = transformer xs avec carre sur la carte graphique',
  '>afficher "carres : {joindre carres avec ", "}"',
  '>variable doubles = transformer xs avec (x donne x * 2) sur la carte graphique',
  '>afficher "doubles : {joindre doubles avec ", "}"',
  '>afficher "somme : {somme de [0,1, 0,2, 0,3] sur la carte graphique}"',
  '>variable m = matrice [[1, 2], [3, 4]]',
  '>variable p = m fois m sur la carte graphique',
  '>afficher "produit : {element 1, 1 de p} {element 1, 2 de p} {element 2, 1 de p} {element 2, 2 de p}"',
);

describe('carte graphique — l’analyse : ce qui passe', () => {
  it('une boucle, transformer (fonction du fichier ou écrite sur place), somme, produit de matrices', () => {
    expect(tout(PROGRAMME)).toEqual([]);
  });

  it('dans un événement d’une page', () => {
    expect(tout(programme(...FONCTIONS, 'page "p" :', '>variable r = []', '>titre "P"', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :', '>>changer r par avancer([1], [2], 1)'))).toEqual([]);
  });
});

describe('carte graphique — l’analyse : les erreurs', () => {
  const dans = (...corps: string[]) => programme('programme :', '>variable xs = [1, 2, 3]', '>variable ys = liste de 3 fois 0', '>variable total = 0', ...corps);

  it('une boucle n’écrit que dans la case de son tour', () => {
    expect(erreurs(dans('>pour chaque i de 1 a 3 sur la carte graphique :', '>>changer element 1 de ys par i'))[0]).toContain('n\'écrit que dans la case de son tour');
  });

  it('une boucle ne change pas une variable d’avant elle', () => {
    expect(erreurs(dans('>pour chaque i de 1 a 3 sur la carte graphique :', '>>changer total par total + i'))[0]).toContain('ne change pas une variable d\'avant la boucle');
  });

  it('pas de texte, pas d’affichage sur la carte', () => {
    expect(erreurs(dans('>pour chaque i de 1 a 3 sur la carte graphique :', '>>afficher "tour"'))[0]).toContain('s\'écrit hors de la boucle');
    expect(erreurs(dans('>variable nom = "a"', '>pour chaque i de 1 a 3 sur la carte graphique :', '>>changer element i de ys par longueur de nom'))[0]).toContain('ne se calcule pas sur la carte');
  });

  it('une liste écrite ne se lit qu’à la case du tour', () => {
    expect(erreurs(dans('>pour chaque i de 1 a 3 sur la carte graphique :', '>>changer element i de ys par element 1 de ys'))[0]).toContain('elle ne la lit qu\'à la case de son tour');
  });

  it('« arreter » au premier niveau est refusé ; « passer au suivant » finit le tour', () => {
    expect(erreurs(dans('>pour chaque i de 1 a 3 sur la carte graphique :', '>>arreter'))[0]).toContain('« arreter » ne s’écrit pas au premier niveau');
    expect(erreurs(dans('>pour chaque i de 1 a 3 sur la carte graphique :', '>>si i est egal a 2 :', '>>>passer au suivant', '>>changer element i de ys par i'))).toEqual([]);
  });

  it('une fonction qui s’appelle elle-même ne va pas sur la carte', () => {
    const source = programme('fonction f avec x (nombre) rend nombre :', '>si x est inferieur a 1 :', '>>rendre 0', '>rendre f(x - 1)', 'programme :', '>afficher "{joindre (transformer [1, 2] avec f sur la carte graphique) avec ", "}"');
    expect(erreurs(source)[0]).toContain('s\'appelle elle-même');
  });

  it('« sur la carte graphique » mal placé, ou dans l’affichage d’une page', () => {
    expect(erreurs(dans('>variable z = xs sur la carte graphique'))[0]).toContain('« sur la carte graphique » suit m fois n');
    expect(erreurs(programme('page "p" :', '>variable xs = [1, 2]', '>titre "P"', '>texte "{somme de xs sur la carte graphique}"'))[0]).toContain('s\'écrit dans un événement, le programme ou une fonction');
  });

  it('une liste de textes ne va pas sur la carte', () => {
    const source = programme('fonction moitie avec x (nombre) rend nombre :', '>rendre x / 2', 'programme :', '>variable noms = ["a", "b"]', '>variable n = transformer noms avec moitie sur la carte graphique');
    expect(erreurs(source)).toEqual(['5 : « transformer … » sur la carte graphique demande une liste de nombres ; ici, une liste de textes.']);
  });
});

describe('carte graphique — la représentation et le programme Node', () => {
  it('la boucle devient un noyau : ce qu’il lit, ce qu’il écrit, les fonctions qu’il appelle', () => {
    const app = compiler(PROGRAMME).application!;
    const avancer = app.fonctions.find((f) => f.nom === 'avancer')!;
    expect(avancer.attend).toBe(true);
    const boucle = avancer.corps.find((a) => a.type === 'parallele') as ActionParalleleRI;
    expect(boucle.noyau.listes).toEqual([{ nom: 'xs', ecrite: false }, { nom: 'suivantes', ecrite: true }, { nom: 'vxs', ecrite: false }]);
    expect(boucle.noyau.scalaires).toEqual([{ nom: 'duree', genre: 'nombre' }]);
    expect(boucle.noyau.definitions?.map((f) => f.nom)).toEqual(['borne']);
  });

  it('le programme Node calcule sur le processeur, en précision simple', () => {
    const resultat = compiler(PROGRAMME);
    const code = genererProgramme(resultat.application!, { nom: 'carte', source: 'carte.humalis' }).get('programme.mjs')!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-carte-'));
    writeFileSync(join(dossier, 'programme.mjs'), code);
    const sortie = execFileSync('node', [join(dossier, 'programme.mjs')], { encoding: 'utf8' });
    expect(sortie).toContain('avancer : 6, 12, 18, 100');
    expect(sortie).toContain('carres : 1, 4, 9, 16');
    expect(sortie).toContain('doubles : 2, 4, 6, 8');
    // 0,1 + 0,2 + 0,3 en précision simple : 0,6000000238… ; l'affichage arrondit à 0,6.
    expect(sortie).toContain('somme : 0,6');
    expect(sortie).toContain('produit : 7 10 15 22');
  });
});

describe('carte graphique — les langues des cartes', () => {
  const app = compiler(PROGRAMME).application!;
  const boucle = app.fonctions.find((f) => f.nom === 'avancer')!.corps.find((a) => a.type === 'parallele') as ActionParalleleRI;
  const ecrit = (d: Parameters<typeof ecrireNoyau>[0]) => ecrireNoyau(d, boucle.noyau, boucle.corps, boucle.variable, boucle.noyau.definitions ?? []).code;

  it('WGSL, Metal et GLSL : un point d’entrée, la case du tour, les fonctions appelées', () => {
    expect(ecrit('wgsl')).toContain('@compute @workgroup_size(64)');
    expect(ecrit('wgsl')).toContain('fn f_borne(a_v: f32, a_haut: f32) -> f32 {');
    expect(ecrit('wgsl')).toContain('if (f32(tour) < p[3]) { b1[tour] = f_borne(');
    expect(ecrit('msl')).toContain('kernel void principal(device const float* p [[buffer(0)]], device float* b0 [[buffer(1)]]');
    expect(ecrit('glsl')).toContain('#version 310 es');
    expect(ecrit('glsl')).toContain('layout(std430, binding = 1) buffer B0 { float b0[]; };');
  });

  it('le processeur : JavaScript, Kotlin, C#, C, en précision simple', () => {
    expect(ecrit('js')).toContain('Math.fround(');
    expect(ecrit('kotlin')).toContain('fun noyau(p: FloatArray, b: Array<FloatArray>) {');
    expect(ecrit('csharp')).toContain('void noyau(float[] p, float[][] b)');
    expect(ecrit('c')).toContain('static float noyau_f_borne(float a_v, float a_haut) {');
  });

  it('somme et produit : les mêmes noyaux pour chaque langue', () => {
    for (const d of ['wgsl', 'msl', 'glsl', 'js', 'kotlin', 'csharp', 'c'] as const) {
      expect(noyauSomme(d).code.length).toBeGreaterThan(50);
      expect(noyauProduitMatrices(d).code.length).toBeGreaterThan(50);
    }
  });

  it('le noyau JavaScript donne le même résultat que la boucle ordinaire, en précision simple', () => {
    const { code, entree } = { ...ecrireNoyau('js', boucle.noyau, boucle.corps, boucle.variable, boucle.noyau.definitions ?? [], 'k') };
    const k = new Function(`${code}; return ${entree};`)() as (p: Float32Array, b: Float32Array[]) => void;
    const xs = Float32Array.of(1, 2, 3, 4);
    const vxs = Float32Array.of(10, 20, 30, 400);
    const sortie = new Float32Array(4);
    k(Float32Array.of(1, 4, 4, 4, 4, 0.5), [xs, sortie, vxs]);
    expect(Array.from(sortie)).toEqual([6, 12, 18, 100]);
  });

  it('des noms accentués ou commençant par un souligné ne se confondent pas et ne produisent jamais « __ »', () => {
    const source = programme(
      'fonction _aide avec été (nombre) et ôté (nombre) rend nombre :',
      '>variable a__b = été + ôté * 10',
      '>rendre a__b',
      'fonction calculer avec xs (liste de nombres) rend liste de nombres :',
      '>variable sortie = liste de nombre de xs fois 0',
      '>pour chaque _i de 1 a nombre de xs sur la carte graphique :',
      '>>variable été = element _i de xs',
      '>>variable ôté = été + 1',
      '>>changer element _i de sortie par _aide(été, ôté)',
      '>rendre sortie',
      'programme :',
      '>afficher "{joindre calculer([1, 2, 3]) avec ", "}"',
    );
    expect(tout(source)).toEqual([]);
    const appNoms = compiler(source).application!;
    const fn = appNoms.fonctions.find((f) => f.nom === 'calculer')!;
    const b = fn.corps.find((a) => a.type === 'parallele') as ActionParalleleRI;
    for (const d of ['wgsl', 'msl', 'glsl', 'js', 'kotlin', 'csharp', 'c'] as const) {
      const code = ecrireNoyau(d, b.noyau, b.corps, b.variable, b.noyau.definitions ?? []).code;
      expect(code, `double souligné interdit en ${d}`).not.toContain('__');
    }
    const { code, entree } = ecrireNoyau('js', b.noyau, b.corps, b.variable, b.noyau.definitions ?? [], 'k');
    const k = new Function(`${code}; return ${entree};`)() as (p: Float32Array, bufs: Float32Array[]) => void;
    const xs = Float32Array.of(1, 2, 3);
    const sortie = new Float32Array(3);
    k(Float32Array.of(1, 3, 3, 3), [xs, sortie]);
    expect(Array.from(sortie)).toEqual([21, 32, 43]);
  });
});
