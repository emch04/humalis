/**
 * Essais de la Zone 6, étape O2 (OR-Tools CP-SAT, contraintes combinatoires) :
 * - vérifie l'empreinte SHA-256 et le refus hors ligne de l'archive officielle OR-Tools 9.15 ;
 * - vérifie le routage automatique HiGHS vs CP-SAT et le contrôle des domaines entiers bornés ;
 * - exécute de vrais programmes Humalis en Programme Node et Programme C natif (`-Wall -std=c11`)
 *   et compare à `ortools` (Python) sur : coloration de graphe, N-reines (N=8), planning logique
 *   (`si … alors`, `au moins / au plus / exactement … parmi`) et cas impossible.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { utiliseHighs, utiliseOrTools } from '../src/ri/optim.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import {
  VERSION_ORTOOLS,
  archiveOrToolsPlateforme,
  preparerEnveloppeOrTools,
  preparerOrToolsNatif,
  trouverOrToolsNatif,
} from '../src/cibles/commun/optim-ortools-natif.js';
import { resoudreAvecOrtoolsPython } from './outils-optim.js';
import { dossierCacheHumalis, VERSION_OPENCV } from '../src/cibles/commun/vision-natif.js';
import { ATTENDUS_REFERENCE, imageReferenceTaches } from './helpers/images-reference.js';

function executerSurNode(source: string): string | null {
  if (!trouverOrToolsNatif()) return null;
  const envOr = preparerEnveloppeOrTools();
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs, erreurs.map((e) => `L${e.ligne}: ${e.message}`).join('\n')).toEqual([]);

  const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o2-node-'));
  try {
    const produits = genererProgramme(res.application!, { nom: 'essai', source: 'essai.humalis' });
    for (const [nom, contenu] of produits) writeFileSync(join(dir, nom), contenu);
    return execFileSync(process.execPath, [join(dir, 'programme.mjs')], {
      cwd: dir,
      env: { ...process.env, HUMALIS_ORTOOLS_CLI: envOr.binaireCli },
      encoding: 'utf8',
      timeout: 30000,
    }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function executerSurC(source: string): string | null {
  if (!trouverOrToolsNatif()) return null;
  const envOr = preparerEnveloppeOrTools();
  const res = compiler(source);
  const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
  expect(erreurs, erreurs.map((e) => `L${e.ligne}: ${e.message}`).join('\n')).toEqual([]);

  const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o2-c-'));
  try {
    const produits = genererProgrammeC(res.application!, { nom: 'essai', source: 'essai.humalis' });
    expect(produits.has('humalis-ortools.cpp')).toBe(true);
    expect(produits.has('humalis-optim.c')).toBe(false);
    for (const [nom, contenu] of produits) writeFileSync(join(dir, nom), contenu);
    const bin = join(dir, 'programme');
    const cSources = [...produits.keys()].filter((f) => f.endsWith('.c'));
    execFileSync(
      process.env.CC || 'cc',
      [
        '-O2',
        '-std=c11',
        '-ffp-contract=off',
        '-Wall',
        '-pthread',
        `-I${dir}`,
        ...cSources.map((f) => join(dir, f)),
        envOr.objetWrapper,
        ...envOr.drapeauxLien,
        '-lm',
        '-lpthread',
        '-o',
        bin,
      ],
      { cwd: dir, stdio: 'pipe' },
    );
    return execFileSync(bin, [], { cwd: dir, encoding: 'utf8', timeout: 30000 }).trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('Zone 6 — O2 : fondations OR-Tools 9.15 et vérifications de compilation', { timeout: 30_000 }, () => {
  it('refuse proprement hors ligne et rejette une archive corrompue', () => {
    const spec = archiveOrToolsPlateforme();
    if (!spec) return;
    const cacheVide = mkdtempSync(join(tmpdir(), 'humalis-or-vide-'));
    try {
      const ancienEnv = process.env.HUMALIS_ORTOOLS_C;
      delete process.env.HUMALIS_ORTOOLS_C;
      try {
        expect(() => preparerOrToolsNatif({ cache: cacheVide, horsLigne: true })).toThrow(/hors ligne/i);
        const dossier = join(cacheVide, 'ortools');
        mkdirSync(dossier, { recursive: true });
        writeFileSync(join(dossier, spec.nomArchive), 'archive alteree');
        expect(() => preparerOrToolsNatif({ cache: cacheVide, horsLigne: true })).toThrow(/SHA-256/);
      } finally {
        if (ancienEnv !== undefined) process.env.HUMALIS_ORTOOLS_C = ancienEnv;
      }
    } finally {
      rmSync(cacheVide, { recursive: true, force: true });
    }
  });

  it('route automatiquement vers CP-SAT ou HiGHS selon les contraintes', () => {
    const comb = compiler(`programme :
    variable p = optimiser :
        choisir p1 (booleen)
        choisir p2 (booleen)
        contrainte si p1 alors p2
    afficher p.statut
`);
    expect(comb.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(utiliseOrTools(comb.application)).toBe(true);
    expect(utiliseHighs(comb.application)).toBe(false);

    const csp = compiler(`programme :
    variable p = optimiser :
        choisir x (nombre entier entre 1 et 5)
        choisir y (nombre entier entre 1 et 5)
        contrainte x + y est egal a 6
    afficher p.statut
`);
    expect(csp.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(utiliseOrTools(csp.application)).toBe(true);
    expect(utiliseHighs(csp.application)).toBe(false);

    const milp = compiler(`programme :
    variable p = optimiser :
        choisir x (nombre entier entre 0 et 10)
        maximiser 3 * x
        contrainte x est inferieur ou egal a 8
    afficher p.statut
`);
    expect(milp.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(utiliseHighs(milp.application)).toBe(true);
    expect(utiliseOrTools(milp.application)).toBe(false);
  });

  it('vérifie les domaines entiers et booléens pour CP-SAT à la compilation', () => {
    const continu = compiler(`programme :
    variable p = optimiser :
        choisir x (nombre entre 0 et 10)
        choisir actif (booleen)
        contrainte si actif alors x est superieur ou egal a 2
    afficher p.statut
`);
    expect(continu.diagnostics.some((d) => d.message.includes('décisions entières ou booléennes'))).toBe(true);

    const nonBorne = compiler(`programme :
    variable p = optimiser :
        choisir x (nombre entier au moins 0)
        choisir y (nombre entier entre 0 et 5)
        contrainte tous differents parmi [x, y]
    afficher p.statut
`);
    expect(nonBorne.diagnostics.some((d) => d.message.includes('borne basse et une borne haute'))).toBe(true);

    const nonBool = compiler(`programme :
    variable p = optimiser :
        choisir x (nombre entier entre 0 et 5)
        choisir actif (booleen)
        contrainte si x alors actif
    afficher p.statut
`);
    expect(nonBool.diagnostics.some((d) => d.message.includes('n’est pas un booléen'))).toBe(true);
  });
});

describe('Zone 6 — O2 : exécution réelle Node et C natif comparée à ortools Python', { timeout: 30_000 }, () => {
  it('1. Coloration de graphe (5 sommets, minimiser le nombre de couleurs = 3)', () => {
    // Graphe : triangle (1-2-3) + 3-4, 4-5, 2-5 -> nombre chromatique = 3.
    const source = `type arete :
    u : nombre entier
    v : nombre entier

programme :
    variable sommets = [1, 2, 3, 4, 5]
    variable aretes = [arete avec u 1 et v 2, arete avec u 2 et v 3, arete avec u 1 et v 3, arete avec u 3 et v 4, arete avec u 4 et v 5, arete avec u 2 et v 5]
    variable plan = optimiser :
        choisir couleur pour chaque s dans sommets (nombre entier entre 1 et 5)
        choisir max_c (nombre entier entre 1 et 5)
        minimiser max_c
        pour chaque ar dans aretes :
            contrainte tous differents parmi [couleur de ar.u, couleur de ar.v]
        pour chaque s dans sommets :
            contrainte couleur de s est inferieur ou egal a max_c
        en au plus 5 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'cpsat',
      variables: [
        { basse: 1, haute: 5 }, { basse: 1, haute: 5 }, { basse: 1, haute: 5 },
        { basse: 1, haute: 5 }, { basse: 1, haute: 5 }, { basse: 1, haute: 5 },
      ],
      contraintes: [
        ...[[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [1, 4]].map(([u, v]) => ({
          genre: 'tousDifferents',
          expressions: [{ indices: [u], coeffs: [1], constante: 0 }, { indices: [v], coeffs: [1], constante: 0 }],
        })),
        ...[0, 1, 2, 3, 4].map((s) => ({
          genre: 'lineaire', indices: [s, 5], coeffs: [1, -1], basse: null, haute: 0,
        })),
      ],
      objectif: { sens: 'minimiser', indices: [5], coeffs: [1], constante: 0, echelle: 1 },
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('optimal');
      expect(p.objectif).toBe(3);
      const c: number[] = p.solution.couleur;
      expect(c).toHaveLength(5);
      for (const x of c) expect(x).toBeGreaterThanOrEqual(1);
      for (const x of c) expect(x).toBeLessThanOrEqual(3);
      for (const [u, v] of [[0, 1], [1, 2], [0, 2], [2, 3], [3, 4], [1, 4]]) {
        expect(c[u!]).not.toBe(c[v!]);
      }
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('optimal');
      expect(ref.objectif).toBe(3);
      expect(ref.version).toBe(VERSION_ORTOOLS);
    }
  });

  it('2. Problème des 8 reines (tous differents sur colonnes et diagonales)', () => {
    const source = `programme :
    variable lignes = [1, 2, 3, 4, 5, 6, 7, 8]
    variable plan = optimiser :
        choisir col pour chaque i dans lignes (nombre entier entre 1 et 8)
        contrainte tous differents pour chaque i dans lignes : col de i
        contrainte tous differents pour chaque i dans lignes : (col de i) + i
        contrainte tous differents pour chaque i dans lignes : (col de i) - i
        en au plus 5 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'cpsat',
      variables: Array.from({ length: 8 }, () => ({ basse: 1, haute: 8 })),
      contraintes: [
        { genre: 'tousDifferents', expressions: Array.from({ length: 8 }, (_, i) => ({ indices: [i], coeffs: [1], constante: 0 })) },
        { genre: 'tousDifferents', expressions: Array.from({ length: 8 }, (_, i) => ({ indices: [i], coeffs: [1], constante: i + 1 })) },
        { genre: 'tousDifferents', expressions: Array.from({ length: 8 }, (_, i) => ({ indices: [i], coeffs: [1], constante: -(i + 1) })) },
      ],
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('optimal');
      expect(p.objectif).toBeNull();
      const cols: number[] = p.solution.col;
      expect(cols).toHaveLength(8);
      expect(new Set(cols).size).toBe(8);
      expect(new Set(cols.map((c, i) => c + i + 1)).size).toBe(8);
      expect(new Set(cols.map((c, i) => c - (i + 1))).size).toBe(8);
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('optimal');
      const v = ref.valeurs as number[];
      expect(new Set(v).size).toBe(8);
    }
  });

  it('3. Planning logique (si … alors, au moins / au plus / exactement … parmi, objectif)', () => {
    // 5 membres : a, b, c, d, e (scores 10, 8, 7, 6, 5)
    // - au moins 2 parmi [a, b, c]
    // - au plus 3 parmi [a, b, c, d, e]
    // - exactement 1 parmi [a, d]
    // - si a alors non b
    // - si c et e alors d
    // Maximiser 10*a + 8*b + 7*c + 6*d + 5*e
    // Cas a=1 => d=0, b=0 ; si c=1 et e=1 => d=1 (impossible), donc max parmi {c, e} est c=1 => a=1, c=1 (score 17)
    // Cas a=0 => d=1 ; on peut prendre b=1, c=1, d=1 (total 3 <= 3, au moins 2 parmi [a,b,c] OK: b,c) => 8+7+6 = 21 !
    const source = `programme :
    variable plan = optimiser :
        choisir alice (booleen)
        choisir bruno (booleen)
        choisir claire (booleen)
        choisir david (booleen)
        choisir elise (booleen)
        maximiser 10 * alice + 8 * bruno + 7 * claire + 6 * david + 5 * elise
        contrainte au moins 2 parmi [alice, bruno, claire]
        contrainte au plus 3 parmi [alice, bruno, claire, david, elise]
        contrainte exactement 1 parmi [alice, david]
        contrainte si alice alors non bruno
        contrainte si claire et elise alors david
        en au plus 5 secondes
    afficher en json de plan
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'cpsat',
      variables: Array.from({ length: 5 }, () => ({ basse: 0, haute: 1, booleen: true })),
      contraintes: [
        { genre: 'cardinalite', elements: [0, 1, 2].map((v) => ({ genre: 'varBool', var: v })), basse: 2, haute: 3 },
        { genre: 'cardinalite', elements: [0, 1, 2, 3, 4].map((v) => ({ genre: 'varBool', var: v })), basse: 0, haute: 3 },
        { genre: 'cardinalite', elements: [0, 3].map((v) => ({ genre: 'varBool', var: v })), basse: 1, haute: 1 },
        { genre: 'implication', condition: { genre: 'varBool', var: 0 }, consequence: { genre: 'non', valeur: { genre: 'varBool', var: 1 } } },
        { genre: 'implication', condition: { genre: 'et', elements: [{ genre: 'varBool', var: 2 }, { genre: 'varBool', var: 4 }] }, consequence: { genre: 'varBool', var: 3 } },
      ],
      objectif: { sens: 'maximiser', indices: [0, 1, 2, 3, 4], coeffs: [10, 8, 7, 6, 5], constante: 0, echelle: 1 },
    });

    const verifier = (sortie: string | null) => {
      if (sortie === null) return;
      const p = JSON.parse(sortie);
      expect(p.statut).toBe('optimal');
      expect(p.objectif).toBe(21);
      expect(p.solution).toEqual({ alice: false, bruno: true, claire: true, david: true, elise: false });
    };

    verifier(executerSurNode(source));
    verifier(executerSurC(source));
    if (ref) {
      expect(ref.statut).toBe('optimal');
      expect(ref.objectif).toBe(21);
      expect(ref.valeurs).toEqual([0, 1, 1, 1, 0]);
    }
  });

  it('4. Problème combinatoire impossible (4 variables toutes différentes dans [1, 3])', () => {
    const source = `programme :
    variable plan = optimiser :
        choisir x1 (nombre entier entre 1 et 3)
        choisir x2 (nombre entier entre 1 et 3)
        choisir x3 (nombre entier entre 1 et 3)
        choisir x4 (nombre entier entre 1 et 3)
        contrainte tous differents parmi [x1, x2, x3, x4]
        en au plus 5 secondes
    variable sans_obj = plan.objectif est egal a rien
    afficher "{plan.statut}|{sans_obj}"
`;
    const ref = resoudreAvecOrtoolsPython({
      genre: 'cpsat',
      variables: Array.from({ length: 4 }, () => ({ basse: 1, haute: 3 })),
      contraintes: [
        { genre: 'tousDifferents', expressions: [0, 1, 2, 3].map((i) => ({ indices: [i], coeffs: [1], constante: 0 })) },
      ],
    });

    const outNode = executerSurNode(source);
    if (outNode !== null) expect(outNode).toBe('impossible|vrai');
    const outC = executerSurC(source);
    if (outC !== null) expect(outC).toBe('impossible|vrai');
    if (ref) expect(ref.statut).toBe('impossible');
  });
});

describe('Zone 6 + Zone 5 — Makefile C : optimisation et vision', { timeout: 60_000 }, () => {
  const opencvNatif = join(dossierCacheHumalis(), 'opencv', `natif-${VERSION_OPENCV}`);
  const avecOpenCvNatif =
    existsSync(join(opencvNatif, 'lib', 'libopencv_core.a')) ||
    existsSync(join(opencvNatif, 'lib', 'libopencv_core.dylib'));

  it('produit un Makefile qui lie par $(CXX) pour OR-Tools seul et pour OR-Tools + vision', () => {
    const seul = compiler(`programme :
    variable plan = optimiser :
        choisir x (nombre entier entre 1 et 3)
        choisir y (nombre entier entre 1 et 3)
        contrainte tous differents parmi [x, y]
        maximiser x + 2 * y
    afficher plan.statut
`);
    expect(seul.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiersSeul = genererProgrammeC(seul.application!, { nom: 'seul', source: 'seul.humalis' });
    const mkSeul = fichiersSeul.get('Makefile')!;
    expect(mkSeul).toContain('humalis-ortools.cpp');
    expect(mkSeul).toContain('$(CXX) -pthread -o programme');
    expect(mkSeul).toContain('ORTOOLS_C ?=');
    expect(mkSeul).not.toContain('OPENCV_PREFIX');
    expect(mkSeul).not.toContain('humalis-vision.cpp');

    const combine = compiler(`programme :
    lire les octets du fichier "taches.png" dans brut
    variable taches = taches de couleur rouge dans brut
    variable plan = optimiser :
        choisir x (nombre entier entre 1 et 3)
        choisir y (nombre entier entre 1 et 3)
        contrainte tous differents parmi [x, y]
        maximiser x + 2 * y
    afficher "{nombre de taches}|{plan.statut}"
`);
    expect(combine.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiersCombine = genererProgrammeC(combine.application!, { nom: 'combine', source: 'combine.humalis' });
    const mkCombine = fichiersCombine.get('Makefile')!;
    expect(fichiersCombine.get('programme.c')).toContain('#include "humalis-vision-c.h"');
    expect(fichiersCombine.get('programme.c')).toContain('#include "humalis-ortools.h"');
    expect(mkCombine).toContain('humalis-vision.cpp');
    expect(mkCombine).toContain('humalis-ortools.cpp');
    expect(mkCombine).toContain('$(CXX) -pthread -o programme');
    expect(mkCombine).toContain('OPENCV_PREFIX');
    expect(mkCombine).toContain('ORTOOLS_C ?=');
    expect(mkCombine).toContain('$(VISION_LDLIBS)');
  });

  it('compile via Makefile et exécute un programme C combinant optimiser (OR-Tools) et vision (OpenCV)', (ctx) => {
    const instOr = trouverOrToolsNatif();
    if (!avecOpenCvNatif || !instOr) {
      const absents = [!avecOpenCvNatif ? `OpenCV ${VERSION_OPENCV}` : '', !instOr ? `OR-Tools ${VERSION_ORTOOLS}` : ''].filter(Boolean).join(' et ');
      ctx.skip(`${absents} absent du cache Humalis`);
      return;
    }

    const source = `programme :
    lire les octets du fichier "taches.png" dans brut
    variable taches = taches de couleur rouge dans brut
    variable nb = nombre de taches
    variable plan = optimiser :
        choisir x (nombre entier entre 1 et 4)
        choisir y (nombre entier entre 1 et 4)
        contrainte tous differents parmi [x, y]
        contrainte x + y est inferieur ou egal a nb + 4
        maximiser 2 * x + y
        en au plus 5 secondes
    afficher "VISION:{nb}|OPTIM:{plan.statut}:{plan.objectif}:{plan.solution.x}:{plan.solution.y}"
`;
    const res = compiler(source);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'combine', source: 'combine.humalis' });

    const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-vision-c-'));
    try {
      for (const [nom, contenu] of fichiers) {
        const dest = join(dir, nom);
        mkdirSync(join(dest, '..'), { recursive: true });
        writeFileSync(dest, contenu);
      }
      writeFileSync(join(dir, 'taches.png'), imageReferenceTaches());

      execFileSync('make', [`OPENCV_PREFIX=${opencvNatif}`, `ORTOOLS_C=${instOr.dossierInstall}`], {
        cwd: dir,
        stdio: 'pipe',
      });
      const sortie = execFileSync('./programme', [], { cwd: dir, encoding: 'utf8', timeout: 30000 }).trim();
      const nb = ATTENDUS_REFERENCE.taches.nombreRouge;
      // Avec nb = 2 : x + y <= 6, x != y dans [1, 4], max 2*x + y -> x = 4, y = 2, objectif = 10.
      const xOpt = 4;
      const yOpt = Math.min(3, nb + 4 - xOpt);
      const objOpt = 2 * xOpt + yOpt;
      expect(sortie).toBe(`VISION:${nb}|OPTIM:optimal:${objOpt}:${xOpt}:${yOpt}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
