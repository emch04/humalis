/**
 * Essais de la Zone 6, étape O0 (fondations HiGHS) :
 * - empreintes SHA-256 épinglées (sources HiGHS 1.16.1 MIT et paquet npm `highs` 1.16.0) ;
 * - refus propre en mode hors ligne quand le cache est vide ou corrompu ;
 * - appel de fumée Node (highs 1.16.0 WebAssembly) ;
 * - appel de fumée C natif sur l'enveloppe mince `humalis-optim.h` / `humalis-optim.c` + `libhighs` ;
 * - comparaison au banc de référence Python `highspy` (sauté proprement s'il manque).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  EMPREINTE_HIGHS,
  EMPREINTE_HIGHS_NPM,
  HUMALIS_OPTIM_C,
  HUMALIS_OPTIM_H,
  VERSION_HIGHS,
  VERSION_HIGHS_NPM,
  dossierCacheOptim,
  empreinteSha256,
  preparerHighsNpm,
  preparerSourcesHighs,
  trouverLibHighsNative,
} from '../src/cibles/commun/optim-natif.js';
import { resoudreAvecHighspy, trouverPythonHighspy } from './outils-optim.js';

describe('Zone 6 — O0 : fondations HiGHS (SHA-256, hors ligne, Node, C, highspy)', () => {
  it('épingle des empreintes SHA-256 valides et vérifie les archives du cache si présentes', () => {
    expect(VERSION_HIGHS).toBe('1.16.1');
    expect(VERSION_HIGHS_NPM).toBe('1.16.0');
    expect(EMPREINTE_HIGHS).toMatch(/^[0-9a-f]{64}$/);
    expect(EMPREINTE_HIGHS_NPM).toMatch(/^[0-9a-f]{64}$/);

    const archiveSources = join(dossierCacheOptim(), 'highs', `HiGHS-${VERSION_HIGHS}.tar.gz`);
    if (existsSync(archiveSources)) {
      expect(empreinteSha256(archiveSources)).toBe(EMPREINTE_HIGHS);
    }
    const archiveNpm = join(dossierCacheOptim(), 'highs', `highs-${VERSION_HIGHS_NPM}.tgz`);
    if (existsSync(archiveNpm)) {
      expect(empreinteSha256(archiveNpm)).toBe(EMPREINTE_HIGHS_NPM);
    }
  });

  it('refuse proprement le téléchargement hors ligne quand le cache est vide ou corrompu', () => {
    const cacheVide = mkdtempSync(join(tmpdir(), 'humalis-optim-o0-vide-'));
    try {
      expect(() => preparerSourcesHighs({ cache: cacheVide, horsLigne: true })).toThrow(/hors ligne/i);
      expect(() => preparerHighsNpm({ cache: cacheVide, horsLigne: true })).toThrow(/hors ligne/i);

      // Archive corrompue dans le cache : rejetée et effacée.
      const dossierHighs = join(cacheVide, 'highs');
      mkdirSync(dossierHighs, { recursive: true });
      const archiveCorrompue = join(dossierHighs, `highs-${VERSION_HIGHS_NPM}.tgz`);
      writeFileSync(archiveCorrompue, 'contenu altere');
      expect(() => preparerHighsNpm({ cache: cacheVide, horsLigne: true })).toThrow(/empreinte SHA-256/i);
      expect(existsSync(archiveCorrompue)).toBe(false);
    } finally {
      rmSync(cacheVide, { recursive: true, force: true });
    }
  });

  it('résout un MILP de fumée avec highs 1.16.0 (Node WASM) et concorde avec highspy', async () => {
    const paquet = preparerHighsNpm({ horsLigne: true });
    expect(existsSync(paquet.mjs)).toBe(true);
    expect(existsSync(paquet.wasm)).toBe(true);

    const mod = await import(pathToFileURL(paquet.mjs).href);
    const loadHighs = mod.default ?? mod;
    const highs = await loadHighs();

    // Atelier de menuiserie : max 30*chaises + 50*tables, s.c. chaises + 2*tables <= 120, 2*chaises + tables <= 100
    const res = highs.withModel((model: any) => {
      model.options.set({ output_flag: false, time_limit: 5 });
      model.changeObjectiveSense(highs.constants.objectiveSense.maximize);
      model.addVar(0, 100);
      model.addVar(0, 100);
      model.changeColCost(0, 30);
      model.changeColCost(1, 50);
      model.changeColIntegrality(0, highs.constants.variableType.integer);
      model.changeColIntegrality(1, highs.constants.variableType.integer);
      model.addRow(-highs.infinity, 120, { indices: [0, 1], values: [1, 2] });
      model.addRow(-highs.infinity, 100, { indices: [0, 1], values: [2, 1] });
      model.run();
      return {
        statut: model.getModelStatus(),
        objectif: model.getObjectiveValue(),
        valeurs: Array.from(model.getSolution().colValue, (v: any) => Math.round(Number(v))),
      };
    });

    expect(res.statut).toBe(highs.constants.modelStatus.optimal);
    // Optimum exact : chaises = 26, tables = 47 => 30*26 + 50*47 = 780 + 2350 = 3130 (ou 27*30+46*50=3110 ; LP: 26.67, 46.67 => 3133.33)
    expect(res.objectif).toBeCloseTo(3130, 6);
    expect(res.valeurs).toEqual([26, 47]);

    const ref = resoudreAvecHighspy({
      sens: 'maximiser',
      variables: [
        { nom: 'chaises', basse: 0, haute: 100, cout: 30, type: 'entier' },
        { nom: 'tables', basse: 0, haute: 100, cout: 50, type: 'entier' },
      ],
      contraintes: [
        { termes: [{ indice: 0, coeff: 1 }, { indice: 1, coeff: 2 }], basse: null, haute: 120 },
        { termes: [{ indice: 0, coeff: 2 }, { indice: 1, coeff: 1 }], basse: null, haute: 100 },
      ],
    });
    if (ref) {
      expect(ref.statut).toBe('optimal');
      expect(res.objectif).toBeCloseTo(ref.objectif!, 6);
      expect(res.valeurs).toEqual(ref.valeurs);
    }
  });

  it('compile et exécute un appel de fumée C natif via humalis-optim.h + libhighs', () => {
    const inst = trouverLibHighsNative();
    if (!inst) {
      // Sauté proprement si libhighs.a n'a pas encore été construite dans le cache.
      return;
    }
    const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-o0-c-'));
    try {
      writeFileSync(join(dir, 'humalis-optim.h'), HUMALIS_OPTIM_H);
      writeFileSync(join(dir, 'humalis-optim.c'), HUMALIS_OPTIM_C);
      writeFileSync(
        join(dir, 'modele.lp'),
        `Maximize\n obj: 30 x + 50 y\nSubject To\n c1: x + 2 y <= 120\n c2: 2 x + y <= 100\nBounds\n 0 <= x <= 100\n 0 <= y <= 100\nGenerals\n x y\nEnd\n`,
      );
      writeFileSync(
        join(dir, 'fumee.c'),
        `#include "humalis-optim.h"
#include <math.h>
#include <stdio.h>
#include <string.h>

int main(void) {
  printf("VERSION=%s\\n", ho_version_highs());

  /* 1. MILP menuiserie */
  HOModele *m = ho_creer();
  ho_objectif(m, HO_SENS_MAXIMISER, 0.0);
  int c = ho_ajouter_variable(m, 0.0, 100.0, 30.0, HO_VAR_ENTIERE);
  int t = ho_ajouter_variable(m, 0.0, 100.0, 50.0, HO_VAR_ENTIERE);
  int idx[2] = { c, t };
  double k1[2] = { 1.0, 2.0 };
  double k2[2] = { 2.0, 1.0 };
  ho_ajouter_contrainte(m, 2, idx, k1, -INFINITY, 120.0);
  ho_ajouter_contrainte(m, 2, idx, k2, -INFINITY, 100.0);
  HOResultat r = ho_resoudre(m, 5.0, 1);
  printf("MILP=%s:%.0f:%.0f:%.0f\\n", ho_libelle_statut(r.statut), r.objectif, r.valeurs[0], r.valeurs[1]);
  ho_liberer_resultat(&r);
  ho_detruire(m);

  /* 2. Impossible */
  HOModele *imp = ho_creer();
  ho_objectif(imp, HO_SENS_MINIMISER, 0.0);
  int x = ho_ajouter_variable(imp, 0.0, 10.0, 1.0, HO_VAR_CONTINUE);
  int ix[1] = { x };
  double cx[1] = { 1.0 };
  ho_ajouter_contrainte(imp, 1, ix, cx, 20.0, INFINITY);
  HOResultat ri = ho_resoudre(imp, 5.0, 1);
  printf("IMP=%s\\n", ho_libelle_statut(ri.statut));
  ho_liberer_resultat(&ri);
  ho_detruire(imp);

  /* 3. Non borne */
  HOModele *nb = ho_creer();
  ho_objectif(nb, HO_SENS_MAXIMISER, 0.0);
  ho_ajouter_variable(nb, 0.0, INFINITY, 1.0, HO_VAR_CONTINUE);
  HOResultat rn = ho_resoudre(nb, 5.0, 1);
  printf("NB=%s\\n", ho_libelle_statut(rn.statut));
  ho_liberer_resultat(&rn);
  ho_detruire(nb);

  /* 4. Fichier modele .lp */
  HOResultat rf = ho_resoudre_fichier_modele("modele.lp", 5.0, 0, 1);
  printf("FICHIER=%s:%.0f:%d\\n", ho_libelle_statut(rf.statut), rf.objectif, rf.nb_variables);
  ho_liberer_resultat(&rf);

  /* 5. Chemin piege refuse */
  HOResultat rp = ho_resoudre_fichier_modele("../secret.lp", 5.0, 0, 1);
  printf("PIEGE=%s\\n", ho_libelle_statut(rp.statut));
  ho_liberer_resultat(&rp);
  return 0;
}
`,
      );
      const bin = join(dir, 'fumee');
      const cppLib = process.platform === 'darwin' ? '-lc++' : '-lstdc++';
      execFileSync(
        process.env.CC || 'cc',
        [
          '-O2',
          '-std=c11',
          '-Wall',
          `-I${dir}`,
          `-I${inst.dossierInclude}`,
          join(dir, 'fumee.c'),
          join(dir, 'humalis-optim.c'),
          inst.bibliotheque,
          cppLib,
          '-lm',
          '-lpthread',
          '-o',
          bin,
        ],
        { stdio: 'pipe' },
      );
      const sortie = execFileSync(bin, [], { cwd: dir, encoding: 'utf8' });
      expect(sortie).toContain(`VERSION=${VERSION_HIGHS}`);
      expect(sortie).toContain('MILP=optimal:3130:26:47');
      expect(sortie).toContain('IMP=impossible');
      expect(sortie).toContain('NB=non borne');
      expect(sortie).toContain('FICHIER=optimal:3130:2');
      expect(sortie).toContain('PIEGE=erreur');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('vérifie la disponibilité du banc Python highspy (optionnel)', () => {
    const py = trouverPythonHighspy();
    if (!py) return;
    const ref = resoudreAvecHighspy({
      sens: 'minimiser',
      variables: [{ nom: 'x', basse: 2, haute: 10, cout: 3, type: 'continu' }],
      contraintes: [],
    });
    expect(ref?.statut).toBe('optimal');
    expect(ref?.objectif).toBeCloseTo(6, 6);
    expect(ref?.valeurs?.[0]).toBeCloseTo(2, 6);
  });
});
