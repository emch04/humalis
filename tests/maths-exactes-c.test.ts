import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgrammeC, LANCER_WASM, OPTIONS_WASM } from '../src/cibles/c/projet.js';
import { genererMicrologiciel } from '../src/cibles/carte/projet.js';
import * as M from '../src/cibles/commun/maths-exactes.js';
import { bits, corpus, corpusPuissance, piresCas } from './aide-maths-corpus.js';
import { programme } from './analyse/aide.js';

// Étape 2 — Fonctions mathématiques arrondies exactement (CORE-MATH MIT + repli 32 bits sans __int128)
// sur les cibles C natif, WebAssembly (--wasm), carte ESP32 (et simulée) et ROS 2.

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const wasiSdk = process.env.WASI_SDK_PATH || '/opt/wasi-sdk';
const clangWasm = join(wasiSdk, 'bin', 'clang');
const wasmPresent = existsSync(clangWasm);
const trouverOutil = (envVar: string, binaire: string): string | undefined => {
  const explicite = process.env[envVar];
  if (explicite && existsSync(explicite)) return explicite;
  const r = spawnSync(binaire, ['--version'], { encoding: 'utf8' });
  return r.status === 0 ? binaire : undefined;
};
const gccEsp32 = trouverOutil('HUMALIS_ESP32_GCC', 'xtensa-esp32-elf-gcc');
const gccEsp32Riscv = trouverOutil('HUMALIS_ESP32_RISCV_GCC', 'riscv32-esp-elf-gcc');
const espGccPresent = Boolean(gccEsp32);
const espRiscvPresent = Boolean(gccEsp32Riscv);

const asanDisponible = ccPresent && (() => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-cm-asan-'));
  try {
    writeFileSync(join(d, 't.c'), 'int main(void) { return 0; }\n');
    return spawnSync(compilateurC, ['-fsanitize=address,undefined', '-o', join(d, 't'), join(d, 't.c')], { encoding: 'utf8' }).status === 0;
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
})();

const ecrireMap = (dossier: string, fichiers: Map<string, string>) => {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, contenu);
  }
};

const sourcesC = (fichiers: Map<string, string>) =>
  [...fichiers.keys()].filter((k) => k.endsWith('.c')).sort();

const HEX_BUF = new ArrayBuffer(8);
const HEX_F64 = new Float64Array(HEX_BUF);
const HEX_U64 = new BigUint64Array(HEX_BUF);
const versDouble = (h: string): number => {
  HEX_U64[0] = BigInt('0x' + h);
  return HEX_F64[0]!;
};

const REF_10: Record<string, (x: number, y: number) => number> = {
  sin: (x) => M.sinus(x),
  cos: (x) => M.cosinus(x),
  tan: (x) => M.tangente(x),
  asin: (x) => M.arcSinus(x),
  acos: (x) => M.arcCosinus(x),
  atan: (x) => M.arcTangente(x),
  atan2: (y, x) => M.arcTangente2(y, x),
  exp: (x) => M.exponentielle(x),
  log: (x) => M.logarithme(x),
  pow: (x, y) => M.puissance(x, y),
};

const SOURCE_PROG = programme(
  'programme :',
  '>afficher "P1={en json de (puissance de 205 par 7)}"',
  '>afficher "P2={en json de (puissance de 3 par 34)}"',
  '>afficher "P3={en json de (puissance de 5 par 23)}"',
  '>afficher "S1={en json de (sinus de 100000000000000000000)}"',
  '>afficher "C1={en json de (cosinus de 100000000000000000000)}"',
  '>afficher "T1={en json de (tangente de 1,5707963267948966)}"',
  '>afficher "E1={en json de (exponentielle de 0,7)}"',
  '>afficher "L1={en json de (logarithme de 3)}"',
);

const ATTENDU_PROG = [
  `P1=${M.puissance(205, 7)}`,
  `P2=${M.puissance(3, 34)}`,
  `P3=${M.puissance(5, 23)}`,
  `S1=${M.sinus(1e20)}`,
  `C1=${M.cosinus(1e20)}`,
  `T1=${M.tangente(1.5707963267948966)}`,
  `E1=${M.exponentielle(0.7)}`,
  `L1=${M.logarithme(3)}`,
].join('\n');

describe('Étape 2 — fonctions mathématiques exactes en C natif, WebAssembly, ESP32 et ROS 2', () => {
  it('un programme sans fonction mathématique n’embarque aucun fichier CORE-MATH', () => {
    const res = compiler(programme('programme :', '>afficher "bonjour"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'simple', source: 'simple.humalis' });
    expect([...fichiers.keys()].some((k) => k.startsWith('maths/'))).toBe(false);
  });

  it('un programme avec fonctions mathématiques embarque les fichiers CORE-MATH avec leurs avis de licence MIT', () => {
    const res = compiler(SOURCE_PROG);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'maths', source: 'maths.humalis' });
    expect(fichiers.has('maths/humalis_maths.h')).toBe(true);
    expect(fichiers.has('maths/sin.c')).toBe(true);
    expect(fichiers.has('maths/pow.c')).toBe(true);
    expect(fichiers.get('maths/sin.c')!).toContain('Permission is hereby granted, free of charge');
    expect(fichiers.get('maths/sin.c')!).toContain('Paul Zimmermann');
    expect(fichiers.get('Makefile')!).toContain('maths/sin.c');
  });

  it.skipIf(!ccPresent)('cible C natif (-std=c11 -Wall -Wextra -pedantic + ASan/UBSan) : sortie identique à la référence', () => {
    const res = compiler(SOURCE_PROG);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'maths', source: 'maths.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-cm-natif-'));
    try {
      ecrireMap(dossier, fichiers);
      const srcs = sourcesC(fichiers);
      const san = asanDisponible ? ['-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : [];
      const comp = spawnSync(compilateurC, ['-O1', '-g', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-pedantic', ...san, '-o', 'programme', ...srcs, '-lm'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const exec = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      expect(exec.stdout.trim()).toBe(ATTENDU_PROG);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!ccPresent)('les 10 fonctions C (CORE-MATH et repli 32 bits -DH_MATHS_REPLI32) rendent bit pour bit la référence sur les 15 000 pires cas et tirages', () => {
    const res = compiler(SOURCE_PROG);
    const fichiers = genererProgrammeC(res.application!, { nom: 'maths', source: 'maths.humalis' });
    const pc = piresCas();
    const xs = corpus(1_500, 2026);
    const ys = corpus(1_500, 12);
    const cas: [string, string, string][] = [];
    for (const c of pc) cas.push([c.f, bits(c.x), bits(c.y)]);
    for (const f of ['sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'exp', 'log'] as const) {
      for (const x of xs) cas.push([f, bits(x), '0000000000000000']);
    }
    for (let i = 0; i < xs.length; i++) cas.push(['atan2', bits(xs[i]!), bits(ys[i]!)]);
    for (const c of corpusPuissance(2_000, 99)) cas.push(['pow', bits(c.x), bits(c.y)]);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-cm-corpus-'));
    try {
      ecrireMap(dossier, fichiers);
      const mathsSrcs = [...fichiers.keys()].filter((k) => k.startsWith('maths/') && k.endsWith('.c')).sort();
      writeFileSync(join(dossier, 'entrees.txt'), cas.map(([f, hx, hy]) => `${f} ${hx} ${hy}`).join('\n') + '\n');
      writeFileSync(join(dossier, 'harnais.c'), `#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
#include "maths/humalis_maths.h"

static double lire_hex(uint64_t u) { double d; memcpy(&d, &u, 8); return d; }
static uint64_t vers_hex(double d) { uint64_t u; memcpy(&u, &d, 8); return u; }

int main(void) {
  char fn[16];
  unsigned long long ux, uy;
  while (scanf("%15s %llx %llx", fn, &ux, &uy) == 3) {
    double x = lire_hex((uint64_t)ux), y = lire_hex((uint64_t)uy), r = 0.0;
    if (strcmp(fn, "sin") == 0) r = h_sinus_exact(x);
    else if (strcmp(fn, "cos") == 0) r = h_cosinus_exact(x);
    else if (strcmp(fn, "tan") == 0) r = h_tangente_exact(x);
    else if (strcmp(fn, "asin") == 0) r = h_asin_exact(x);
    else if (strcmp(fn, "acos") == 0) r = h_acos_exact(x);
    else if (strcmp(fn, "atan") == 0) r = h_atan_exact(x);
    else if (strcmp(fn, "atan2") == 0) r = h_atan2_exact(x, y);
    else if (strcmp(fn, "exp") == 0) r = h_exp_exact(x);
    else if (strcmp(fn, "log") == 0) r = h_log_exact(x);
    else if (strcmp(fn, "pow") == 0) r = h_puissance_exact(x, y);
    if (isnan(r)) puts("NaN");
    else printf("%016llx\\n", (unsigned long long)vers_hex(r));
  }
  return 0;
}
`);
      for (const mode of ['core-math', 'repli32'] as const) {
        const extra = mode === 'repli32' ? ['-DH_MATHS_REPLI32'] : [];
        const san = asanDisponible && mode === 'core-math' ? ['-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : [];
        const bin = `harnais_${mode}`;
        const comp = spawnSync(compilateurC, ['-O2', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-pedantic', ...extra, ...san, '-o', bin, 'harnais.c', ...mathsSrcs, '-lm'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
        expect(comp.stderr, mode).toBe('');
        expect(comp.status, mode).toBe(0);
        const exec = spawnSync(join(dossier, bin), [], { cwd: dossier, input: cas.map(([f, hx, hy]) => `${f} ${hx} ${hy}`).join('\n') + '\n', encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120_000 });
        expect(exec.stderr, mode).toBe('');
        expect(exec.status, mode).toBe(0);
        const lignes = exec.stdout.trim().split('\n');
        expect(lignes.length, mode).toBe(cas.length);
        const ecarts: string[] = [];
        for (let i = 0; i < cas.length; i++) {
          const [f, hx, hy] = cas[i]!;
          const ref = REF_10[f]!(versDouble(hx), versDouble(hy));
          const attendu = Number.isNaN(ref) ? 'NaN' : bits(ref);
          if (lignes[i] !== attendu && ecarts.length < 10) {
            ecarts.push(`[${mode}] ${f}(${hx}, ${hy}) : obtenu ${lignes[i]}, attendu ${attendu}`);
          }
        }
        expect(ecarts, mode).toEqual([]);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!wasmPresent)('cible WebAssembly (--wasm avec wasi-sdk) : compile sans avertissement et rend exactement la référence', () => {
    const res = compiler(SOURCE_PROG);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'maths', source: 'maths.humalis' });
    fichiers.set('lancer.mjs', LANCER_WASM);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-cm-wasm-'));
    try {
      ecrireMap(dossier, fichiers);
      const mathsSrcs = [...fichiers.keys()].filter((k) => k.startsWith('maths/') && k.endsWith('.c')).sort();
      for (const f of mathsSrcs) {
        const c = spawnSync(clangWasm, ['--target=wasm32-wasip1', '-O2', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-pedantic', '-c', f, '-o', join(dossier, 'tmp.o')], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
        expect(c.stderr, f).toBe('');
        expect(c.status, f).toBe(0);
      }
      const srcs = sourcesC(fichiers);
      const comp = spawnSync(clangWasm, ['--target=wasm32-wasip1', ...OPTIONS_WASM, '-o', 'programme.wasm', ...srcs, '-lm', '-lsetjmp'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(comp.status, comp.stderr).toBe(0);
      const out = execFileSync(process.execPath, ['lancer.mjs'], { cwd: dossier, encoding: 'utf8', timeout: 30_000 }).trim();
      expect(out).toBe(ATTENDU_PROG);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it('cibles carte (ESP32, simulée) et ROS 2 : embarquent maths/ uniquement quand le programme s’en sert et compilent', () => {
    const srcSansMaths = programme(
      'branchements :',
      '>led sur la broche 2 en sortie',
      '',
      'micrologiciel pour "esp32-s3" :',
      '>allumer led',
    );
    const resSans = compiler(srcSansMaths);
    expect(resSans.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const espSans = genererMicrologiciel(resSans.application!, { nom: 'nu', source: 'nu.humalis', simulee: false });
    expect([...espSans.keys()].some((k) => k.includes('maths/'))).toBe(false);

    const srcCarte = programme(
      'branchements :',
      '>led sur la broche 2 en sortie',
      '',
      'tache calcul toutes les 100 millisecondes :',
      '>variable s = sinus de 100000000000000000000',
      '>variable p = puissance de 205 par 7',
      '>afficher "S={en json de s} P={en json de p}"',
      '>allumer led',
      '',
      'micrologiciel pour "esp32" :',
      '>afficher "pret"',
    );
    const res = compiler(srcCarte);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    // Carte simulée : compile et rend exactement la référence.
    const sim = genererMicrologiciel(res.application!, { nom: 'capteur', source: 'capteur.humalis', simulee: true });
    expect(sim.get('Makefile')!).toContain('maths/humalis_maths.c');
    if (ccPresent) {
      const dossierSim = mkdtempSync(join(tmpdir(), 'humalis-cm-sim-'));
      try {
        ecrireMap(dossierSim, sim);
        const srcsSim = sourcesC(sim);
        const comp = spawnSync(compilateurC, ['-O1', '-std=c11', '-ffp-contract=off', '-pthread', '-Wall', '-Wextra', '-DH_CARTE', '-DH_CARTE_SIMULEE', '-o', 'micrologiciel', ...srcsSim, '-lm'], { cwd: dossierSim, encoding: 'utf8', timeout: 120_000 });
        expect(comp.stderr).toBe('');
        expect(comp.status).toBe(0);
        writeFileSync(join(dossierSim, 'scenario.txt'), 'fin a 150 ms\n');
        const ex = spawnSync(join(dossierSim, 'micrologiciel'), ['scenario.txt'], { cwd: dossierSim, encoding: 'utf8', timeout: 30_000 });
        expect(ex.status, ex.stderr).toBe(0);
        expect(ex.stdout).toContain(`S=${M.sinus(1e20)} P=${M.puissance(205, 7)}`);
      } finally {
        rmSync(dossierSim, { recursive: true, force: true });
      }
    }

    // ESP32 : main/CMakeLists.txt embarque maths/*.c, et xtensa-esp32-elf-gcc compile tous les maths/*.c.
    const esp = genererMicrologiciel(res.application!, { nom: 'capteur', source: 'capteur.humalis', simulee: false });
    expect(esp.get('main/CMakeLists.txt')!).toContain('maths/humalis_maths.c');
    expect(esp.has('main/maths/repli32.c')).toBe(true);
    if (espGccPresent || espRiscvPresent) {
      const dossierEsp = mkdtempSync(join(tmpdir(), 'humalis-cm-esp32-'));
      try {
        ecrireMap(dossierEsp, esp);
        const mathsEsp = [...esp.keys()].filter((k) => k.startsWith('main/maths/') && k.endsWith('.c')).sort();
        const ciblesEsp = [...(gccEsp32 ? [gccEsp32] : []), ...(gccEsp32Riscv ? [gccEsp32Riscv] : [])];
        for (const gcc of ciblesEsp) {
          for (const f of mathsEsp) {
            const comp = spawnSync(gcc, ['-std=c11', '-ffp-contract=off', '-O2', '-Wall', '-Wextra', '-DH_CARTE', '-c', f, '-o', join(dossierEsp, 'out.o')], { cwd: dossierEsp, encoding: 'utf8', timeout: 60_000 });
            expect(comp.stderr, `${gcc} ${f}`).toBe('');
            expect(comp.status, `${gcc} ${f}: ${comp.stderr}`).toBe(0);
          }
        }
      } finally {
        rmSync(dossierEsp, { recursive: true, force: true });
      }
    }

    // ROS 2 : CMakeLists.txt embarque src/maths/*.c.
    const srcRos = programme(
      'noeud "capteur" :',
      '>recevoir commande (Twist) sur "/cmd_vel" :',
      '>>variable s = sinus de 100000000000000000000',
      '>>afficher s',
    );
    const resRos = compiler(srcRos);
    expect(resRos.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const ros = genererMicrologiciel(resRos.application!, { nom: 'capteur', source: 'capteur.humalis', simulee: false });
    expect(ros.get('CMakeLists.txt')!).toContain('src/maths/humalis_maths.c');
    expect(ros.has('src/maths/sin.c')).toBe(true);
  }, 180_000);
});
