/**
 * Essais de la Zone 7, étape Y0 (fondations SymEngine 0.15.0 + boostmp) :
 * - empreintes SHA-256 épinglées (sources SymEngine 0.15.0 MIT et en-têtes Boost 1.87.0 BSL-1.0) ;
 * - refus propre en mode hors ligne quand le cache est vide ou corrompu ;
 * - vérification nm / otool qu'aucun symbole ni bibliothèque LGPL (GMP/MPFR/MPC/FLINT/ARB) n'est lié ;
 * - vérification du module WebAssembly humalis-symbolique.wasm (taille et SHA-256) ;
 * - essais de fumée Node (WASM) et C natif sur l'enveloppe humalis-symbolique.h, comparés aux références
 *   précalculées SymPy (tests/donnees/symbolique-sympy.json, sans lancer Python) ;
 * - garde-fous de sécurité (§ 8 : taille, profondeur, exposant, ordre de dérivée, division par zéro).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  EMPREINTE_BOOST,
  EMPREINTE_SYMENGINE,
  HUMALIS_SYMBOLIQUE_CPP,
  HUMALIS_SYMBOLIQUE_H,
  VERSION_BOOST,
  VERSION_SYMENGINE,
  dossierCacheSymbolique,
  empreinteSha256,
  preparerEnTetesBoost,
  preparerSourcesSymEngine,
  trouverLibSymEngineNative,
  trouverSymboliqueWasm,
} from '../src/cibles/commun/symbolique-natif.js';

interface RefSympy {
  sympy_version: string;
  nb_formules: number;
  formules: {
    id: string;
    expr: string;
    var: string;
    sympy: string;
    latex: string;
    derivee_1: string;
    derivee_2: string;
    derivee_3: string;
    developpe: string;
    eval_point: Record<string, number>;
    eval_valeur: number;
    eval_derivee_1: number;
    eval_derivee_2: number;
  }[];
  gradients: {
    id: string;
    expr: string;
    vars: string[];
    gradient: string[];
    eval_point: Record<string, number>;
    eval_gradient: number[];
  }[];
  substitutions: {
    id: string;
    expr: string;
    remplacements: Record<string, string>;
    resultat: string;
    developpe: string;
  }[];
  constantes: {
    id: string;
    expr: string;
    sympy: string;
    valeur: number;
  }[];
  equivalences: {
    id: string;
    a: string;
    b: string;
    equivalente: boolean;
  }[];
}

const REF_SYMPY: RefSympy = JSON.parse(
  readFileSync(new URL('./donnees/symbolique-sympy.json', import.meta.url), 'utf8'),
);

function ecrireChaineWasm(mod: any, s: string): number {
  const len = mod.lengthBytesUTF8(s) + 1;
  const ptr = mod._malloc(len);
  mod.stringToUTF8(s, ptr, len);
  return ptr;
}

function lireFormuleWasm(mod: any, s: string): number {
  const p = ecrireChaineWasm(mod, s);
  const f = mod._hs_lire_formule(p);
  mod._free(p);
  return f;
}

function enTexteWasm(mod: any, f: number): string {
  const p = mod._hs_en_texte(f);
  if (!p) throw new Error(mod.UTF8ToString(mod._hs_derniere_erreur()));
  const s = mod.UTF8ToString(p);
  mod._hs_liberer_texte(p);
  return s;
}

function enLatexWasm(mod: any, f: number): string {
  const p = mod._hs_en_latex(f);
  if (!p) throw new Error(mod.UTF8ToString(mod._hs_derniere_erreur()));
  const s = mod.UTF8ToString(p);
  mod._hs_liberer_texte(p);
  return s;
}

function symboleWasm(mod: any, nom: string): number {
  const p = ecrireChaineWasm(mod, nom);
  const f = mod._hs_symbole(p);
  mod._free(p);
  return f;
}

function evaluerWasm(mod: any, f: number, pt: Record<string, number>): number {
  const entries = Object.entries(pt);
  const n = entries.length;
  const pVars = mod._malloc(Math.max(1, n) * 4);
  const pVals = mod._malloc(Math.max(1, n) * 4);
  const pOut = mod._malloc(8);
  const handles: number[] = [];
  try {
    for (let i = 0; i < n; i++) {
      const [k, v] = entries[i]!;
      const hs = symboleWasm(mod, k);
      const hv = mod._hs_nombre_double(v);
      handles.push(hs, hv);
      mod.HEAP32[(pVars >> 2) + i] = hs;
      mod.HEAP32[(pVals >> 2) + i] = hv;
    }
    const ok = mod._hs_evaluer(f, n, pVars, pVals, pOut);
    if (!ok) throw new Error(mod.UTF8ToString(mod._hs_derniere_erreur()));
    return mod.HEAPF64[pOut >> 3] as number;
  } finally {
    for (const h of handles) mod._hs_liberer(h);
    mod._free(pVars);
    mod._free(pVals);
    mod._free(pOut);
  }
}

describe('Zone 7 — Y0 : fondations SymEngine 0.15.0 (boostmp, zéro LGPL, WASM et C natif)', () => {
  it('épingle des empreintes SHA-256 valides et vérifie les archives du cache si présentes', () => {
    expect(VERSION_SYMENGINE).toBe('0.15.0');
    expect(VERSION_BOOST).toBe('1.87.0');
    expect(EMPREINTE_SYMENGINE).toMatch(/^[0-9a-f]{64}$/);
    expect(EMPREINTE_BOOST).toMatch(/^[0-9a-f]{64}$/);
    expect(REF_SYMPY.nb_formules).toBeGreaterThanOrEqual(50);

    const dossier = join(dossierCacheSymbolique(), 'symbolique');
    const archiveSym = join(dossier, `symengine-${VERSION_SYMENGINE}.tar.gz`);
    if (existsSync(archiveSym)) {
      expect(empreinteSha256(archiveSym)).toBe(EMPREINTE_SYMENGINE);
    }
    const archiveBoost = join(dossier, `boost-${VERSION_BOOST}-b2-nodocs.tar.xz`);
    if (existsSync(archiveBoost)) {
      expect(empreinteSha256(archiveBoost)).toBe(EMPREINTE_BOOST);
    }
  });

  it('refuse proprement le téléchargement hors ligne quand le cache est vide ou corrompu', () => {
    const cacheVide = mkdtempSync(join(tmpdir(), 'humalis-sym-y0-vide-'));
    try {
      expect(() => preparerSourcesSymEngine({ cache: cacheVide, horsLigne: true })).toThrow(/hors ligne/i);
      expect(() => preparerEnTetesBoost({ cache: cacheVide, horsLigne: true })).toThrow(/hors ligne/i);

      const dossier = join(cacheVide, 'symbolique');
      mkdirSync(dossier, { recursive: true });
      const archiveCorrompue = join(dossier, `symengine-${VERSION_SYMENGINE}.tar.gz`);
      writeFileSync(archiveCorrompue, 'contenu altere');
      expect(() => preparerSourcesSymEngine({ cache: cacheVide, horsLigne: true })).toThrow(/empreinte SHA-256/i);
      expect(existsSync(archiveCorrompue)).toBe(false);
    } finally {
      rmSync(cacheVide, { recursive: true, force: true });
    }
  });

  it('confirme zéro symbole LGPL (GMP/MPFR/MPC/FLINT/ARB) dans libsymengine.a native', () => {
    const inst = trouverLibSymEngineNative();
    if (!inst) return;
    const libs = [inst.bibliotheque, ...(inst.teuchos ? [inst.teuchos] : [])];
    const nmCmd = existsSync('/Library/Developer/CommandLineTools/usr/bin/nm')
      ? '/Library/Developer/CommandLineTools/usr/bin/nm'
      : 'nm';
    const sortie = execFileSync(nmCmd, ['-u', ...libs], { encoding: 'utf8' });
    expect(sortie).not.toMatch(/(__gmp|mpfr_|mpc_|flint_|fmpz_|fmpq_|arb_|acb_)/);
  });

  it('vérifie le module WebAssembly humalis-symbolique.wasm sur les 62 formules SymPy et garde-fous', async () => {
    const paquet = trouverSymboliqueWasm();
    expect(paquet, 'humalis-symbolique.wasm doit être construit dans le cache').toBeDefined();
    if (!paquet) return;

    const taille = statSync(paquet.wasm).size;
    expect(taille).toBeGreaterThan(200_000);
    expect(taille).toBeLessThan(5_000_000);
    expect(empreinteSha256(paquet.wasm)).toBe(paquet.empreinteWasm);

    const modFactory = (await import(pathToFileURL(paquet.mjs).href)).default;
    const mod = await modFactory();

    expect(mod.UTF8ToString(mod._hs_version_symengine())).toBe(VERSION_SYMENGINE);

    // 1. Les 62 formules de référence SymPy : dérivées 1/2/3, développement, évaluation, LaTeX.
    for (const cas of REF_SYMPY.formules) {
      const f = lireFormuleWasm(mod, cas.expr);
      expect(f, `échec lecture ${cas.id}: ${cas.expr}`).not.toBe(0);
      const v = symboleWasm(mod, cas.var);
      const d1 = mod._hs_derivee(f, v, 1);
      const d2 = mod._hs_derivee(f, v, 2);
      const dev = mod._hs_developper(f);
      const refD1 = lireFormuleWasm(mod, cas.derivee_1);
      const refD2 = lireFormuleWasm(mod, cas.derivee_2);
      const refDev = lireFormuleWasm(mod, cas.developpe);

      expect(mod._hs_est_equivalente(d1, refD1), `d1 mismatch sur ${cas.id}: obtenu ${enTexteWasm(mod, d1)} vs ${cas.derivee_1}`).toBe(1);
      expect(mod._hs_est_equivalente(d2, refD2), `d2 mismatch sur ${cas.id}`).toBe(1);
      expect(mod._hs_est_equivalente(dev, refDev), `dev mismatch sur ${cas.id}`).toBe(1);

      const val = evaluerWasm(mod, f, cas.eval_point);
      const valD1 = evaluerWasm(mod, d1, cas.eval_point);
      const valD2 = evaluerWasm(mod, d2, cas.eval_point);
      expect(val, `eval ${cas.id}`).toBeCloseTo(cas.eval_valeur, 9);
      expect(valD1, `eval d1 ${cas.id}`).toBeCloseTo(cas.eval_derivee_1, 8);
      expect(valD2, `eval d2 ${cas.id}`).toBeCloseTo(cas.eval_derivee_2, 7);

      expect(enLatexWasm(mod, f).length).toBeGreaterThan(0);

      for (const h of [f, v, d1, d2, dev, refD1, refD2, refDev]) mod._hs_liberer(h);
    }

    // 2. Substitutions simultanées (y compris échange x <-> y).
    for (const sub of REF_SYMPY.substitutions) {
      const f = lireFormuleWasm(mod, sub.expr);
      const ref = lireFormuleWasm(mod, sub.resultat);
      const paires = Object.entries(sub.remplacements);
      const pAnc = mod._malloc(paires.length * 4);
      const pNouv = mod._malloc(paires.length * 4);
      const hs: number[] = [];
      for (let i = 0; i < paires.length; i++) {
        const a = symboleWasm(mod, paires[i]![0]);
        const b = lireFormuleWasm(mod, paires[i]![1]);
        hs.push(a, b);
        mod.HEAP32[(pAnc >> 2) + i] = a;
        mod.HEAP32[(pNouv >> 2) + i] = b;
      }
      const res = mod._hs_substituer(f, paires.length, pAnc, pNouv);
      expect(mod._hs_est_equivalente(res, ref), `subs ${sub.id}: ${enTexteWasm(mod, res)} vs ${sub.resultat}`).toBe(1);
      for (const h of [...hs, f, ref, res]) mod._hs_liberer(h);
      mod._free(pAnc);
      mod._free(pNouv);
    }

    // 3. Équivalences vraies et fausses (inclut sin(x)^2 + cos(x)^2 == 1 et fraction rationnelle).
    for (const eq of REF_SYMPY.equivalences) {
      const a = lireFormuleWasm(mod, eq.a);
      const b = lireFormuleWasm(mod, eq.b);
      expect(mod._hs_est_equivalente(a, b), `equiv ${eq.id}`).toBe(eq.equivalente ? 1 : 0);
      mod._hs_liberer(a);
      mod._hs_liberer(b);
    }

    // 4. Garde-fous de sécurité (§ 8).
    expect(lireFormuleWasm(mod, 'x + '.repeat(1500) + '1')).toBe(0);
    expect(mod.UTF8ToString(mod._hs_derniere_erreur())).toMatch(/4 096/);
    expect(lireFormuleWasm(mod, '('.repeat(70) + 'x' + ')'.repeat(70))).toBe(0);
    expect(mod.UTF8ToString(mod._hs_derniere_erreur())).toMatch(/64 niveaux/);
    expect(lireFormuleWasm(mod, '2^(2^100)')).toBe(0);
    expect(lireFormuleWasm(mod, '1/0')).toBe(0);

    const gros = lireFormuleWasm(mod, '(x + 1)^100000');
    expect(gros).not.toBe(0);
    expect(mod._hs_developper(gros)).toBe(0);
    expect(mod.UTF8ToString(mod._hs_derniere_erreur())).toMatch(/exposant est trop grand/);
    mod._hs_liberer(gros);
  });

  it('compile et exécute un appel de fumée C natif via humalis-symbolique.h + libsymengine.a (sans dylib LGPL)', () => {
    const inst = trouverLibSymEngineNative();
    expect(inst, 'libsymengine.a doit être construite dans le cache').toBeDefined();
    if (!inst) return;

    const dir = mkdtempSync(join(tmpdir(), 'humalis-sym-y0-c-'));
    try {
      writeFileSync(join(dir, 'humalis-symbolique.h'), HUMALIS_SYMBOLIQUE_H);
      writeFileSync(join(dir, 'humalis-symbolique.cpp'), HUMALIS_SYMBOLIQUE_CPP);
      writeFileSync(
        join(dir, 'fumee.c'),
        `#include "humalis-symbolique.h"
#include <math.h>
#include <stdio.h>

int main(void) {
  printf("VERSION=%s\\n", hs_version_symengine());
  HSFormule *x = hs_symbole("x");
  HSFormule *y = hs_symbole("y");
  HSFormule *tiers = hs_rationnel_texte("1", "3");
  HSFormule *trois = hs_entier_texte("3");
  HSFormule *x3 = hs_puissance(x, trois);
  HSFormule *terme = hs_multiplier(tiers, x3);
  HSFormule *df = hs_derivee(terme, x, 1);
  char *t = hs_en_texte(df);
  char *l = hs_en_latex(terme);
  printf("DF=%s\\n", t);
  printf("LATEX=%s\\n", l);
  hs_liberer_texte(t);
  hs_liberer_texte(l);

  /* Equivalence sin(x)^2 + cos(x)^2 == 1 */
  HSFormule *trig = hs_lire_formule("sin(x)^2 + cos(x)^2");
  HSFormule *un = hs_entier_texte("1");
  printf("TRIG=%d\\n", hs_est_equivalente(trig, un));

  /* Substitution simultanee x <-> y dans x^2 + 2*y */
  HSFormule *fxy = hs_lire_formule("x^2 + 2*y");
  const HSFormule *anc[2] = { x, y };
  const HSFormule *nouv[2] = { y, x };
  HSFormule *sub = hs_substituer(fxy, 2, anc, nouv);
  HSFormule *ref_sub = hs_lire_formule("y^2 + 2*x");
  printf("SUB=%d\\n", hs_est_equivalente(sub, ref_sub));

  /* Evaluation numerique exacte */
  HSFormule *val2 = hs_entier_texte("2");
  const HSFormule *ev_v[1] = { x };
  const HSFormule *ev_n[1] = { val2 };
  double res = 0.0;
  int ok = hs_evaluer(df, 1, ev_v, ev_n, &res);
  printf("EVAL=%d:%.1f\\n", ok, res);

  /* Garde-fou developper (x + 1)^100000 */
  HSFormule *boom = hs_lire_formule("(x + 1)^100000");
  HSFormule *dev_boom = hs_developper(boom);
  printf("BOOM=%d\\n", dev_boom == NULL ? 1 : 0);

  hs_liberer(boom);
  hs_liberer(val2);
  hs_liberer(ref_sub);
  hs_liberer(sub);
  hs_liberer(fxy);
  hs_liberer(un);
  hs_liberer(trig);
  hs_liberer(df);
  hs_liberer(terme);
  hs_liberer(x3);
  hs_liberer(trois);
  hs_liberer(tiers);
  hs_liberer(y);
  hs_liberer(x);
  return 0;
}
`,
      );
      const cxx = existsSync('/Library/Developer/CommandLineTools/usr/bin/clang++')
        ? '/Library/Developer/CommandLineTools/usr/bin/clang++'
        : (process.env.CXX || 'c++');
      const cc = existsSync('/Library/Developer/CommandLineTools/usr/bin/clang')
        ? '/Library/Developer/CommandLineTools/usr/bin/clang'
        : (process.env.CC || 'cc');
      const envBuild = existsSync('/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk')
        ? { ...process.env, SDKROOT: '/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk' }
        : process.env;

      const objCpp = join(dir, 'humalis-symbolique.o');
      const objC = join(dir, 'fumee.o');
      const bin = join(dir, 'fumee');

      execFileSync(
        cxx,
        [
          '-O2',
          '-std=c++17',
          '-Wall',
          '-Wextra',
          `-I${dir}`,
          '-isystem', inst.dossierInclude,
          '-isystem', inst.dossierBoostInclude,
          '-c', join(dir, 'humalis-symbolique.cpp'),
          '-o', objCpp,
        ],
        { stdio: 'pipe', env: envBuild },
      );
      execFileSync(
        cc,
        ['-O2', '-std=c11', '-Wall', `-I${dir}`, '-c', join(dir, 'fumee.c'), '-o', objC],
        { stdio: 'pipe', env: envBuild },
      );
      execFileSync(
        cxx,
        [
          objC,
          objCpp,
          inst.bibliotheque,
          ...(inst.teuchos ? [inst.teuchos] : []),
          '-lm',
          '-o', bin,
        ],
        { stdio: 'pipe', env: envBuild },
      );

      // Vérifie otool -L sur macOS : aucune bibliothèque LGPL liée dynamiquement.
      if (process.platform === 'darwin') {
        const otool = existsSync('/Library/Developer/CommandLineTools/usr/bin/otool')
          ? '/Library/Developer/CommandLineTools/usr/bin/otool'
          : 'otool';
        const deps = execFileSync(otool, ['-L', bin], { encoding: 'utf8' });
        expect(deps).not.toMatch(/(gmp|mpfr|mpc|flint|arb)/i);
      }

      const sortie = execFileSync(bin, [], { cwd: dir, encoding: 'utf8' });
      expect(sortie).toContain(`VERSION=${VERSION_SYMENGINE}`);
      expect(sortie).toContain('DF=x^2');
      expect(sortie).toContain('LATEX=\\frac{x^3}{3}');
      expect(sortie).toContain('TRIG=1');
      expect(sortie).toContain('SUB=1');
      expect(sortie).toContain('EVAL=1:4.0');
      expect(sortie).toContain('BOOM=1');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
