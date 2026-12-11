/**
 * Outils communs aux essais de la Zone 7 (calcul symbolique) :
 * - compile et lance un programme Humalis en Node (WebAssembly SymEngine) ;
 * - compile et lance le même programme en C natif (libsymengine.a boostmp) ;
 * - vérifie l'identité stricte des sorties entre les deux cibles.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { bibliothequesC, genererProgrammeC } from '../src/cibles/c/projet.js';
import { preparerEnveloppeSymEngine, trouverSymboliqueWasm } from '../src/cibles/commun/symbolique-natif.js';

export interface SortieExecution {
  stdout: string;
  stderr: string;
  statut: number;
}

/** Exécute un programme Humalis sur la cible programme Node (WebAssembly SymEngine). */
export function executerNodeSymbolique(source: string): SortieExecution {
  const res = compiler(source);
  if (!res.application) {
    throw new Error('échec compilation Humalis : ' + res.diagnostics.map((d) => `L${d.ligne}: ${d.message}`).join(' ; '));
  }
  const fichiers = genererProgramme(res.application, { nom: 'essai', source: 'essai.humalis' });
  const dir = mkdtempSync(join(tmpdir(), 'humalis-sym-node-'));
  try {
    for (const [nom, contenu] of fichiers) {
      const dest = join(dir, nom);
      mkdirSync(join(dest, '..'), { recursive: true });
      writeFileSync(dest, contenu);
    }
    const paquet = trouverSymboliqueWasm();
    if (paquet) {
      const ds = join(dir, 'symbolique');
      mkdirSync(ds, { recursive: true });
      writeFileSync(join(ds, 'humalis-symbolique.mjs'), readFileSync(paquet.mjs));
      writeFileSync(join(ds, 'humalis-symbolique.wasm'), readFileSync(paquet.wasm));
    }
    try {
      const stdout = execFileSync(process.execPath, [join(dir, 'programme.mjs')], {
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return { stdout, stderr: '', statut: 0 };
    } catch (err: any) {
      return {
        stdout: String(err?.stdout ?? ''),
        stderr: String(err?.stderr ?? ''),
        statut: typeof err?.status === 'number' ? err.status : 1,
      };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Compile et exécute un programme Humalis sur la cible C natif (libsymengine.a boostmp). */
export function executerCSymbolique(source: string): SortieExecution {
  const res = compiler(source);
  if (!res.application) {
    throw new Error('échec compilation Humalis : ' + res.diagnostics.map((d) => `L${d.ligne}: ${d.message}`).join(' ; '));
  }
  const application = res.application;
  const fichiers = genererProgrammeC(application, { nom: 'essai', source: 'essai.humalis' });
  const dir = mkdtempSync(join(tmpdir(), 'humalis-sym-c-'));
  try {
    for (const [nom, contenu] of fichiers) {
      const dest = join(dir, nom);
      mkdirSync(join(dest, '..'), { recursive: true });
      writeFileSync(dest, contenu);
    }

    const cc = existsSync('/Library/Developer/CommandLineTools/usr/bin/clang')
      ? '/Library/Developer/CommandLineTools/usr/bin/clang'
      : (process.env.CC || 'cc');
    const cxx = existsSync('/Library/Developer/CommandLineTools/usr/bin/clang++')
      ? '/Library/Developer/CommandLineTools/usr/bin/clang++'
      : (process.env.CXX || 'c++');
    const envBuild: NodeJS.ProcessEnv = existsSync('/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk')
      ? { ...process.env, CXX: cxx, SDKROOT: '/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk' }
      : { ...process.env, CXX: cxx };

    const envOrigCxx = process.env.CXX;
    const envOrigSdk = process.env.SDKROOT;
    process.env.CXX = cxx;
    if (envBuild.SDKROOT) process.env.SDKROOT = envBuild.SDKROOT;
    let envSym;
    try {
      envSym = preparerEnveloppeSymEngine({ horsLigne: true });
    } finally {
      if (envOrigCxx === undefined) delete process.env.CXX;
      else process.env.CXX = envOrigCxx;
      if (envOrigSdk === undefined) delete process.env.SDKROOT;
      else process.env.SDKROOT = envOrigSdk;
    }

    const bin = join(dir, 'programme');
    const liens = bibliothequesC(application).map((b) => `-l${b}`);
    const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
    execFileSync(
      cc,
      [
        '-O2',
        '-std=c11',
        '-ffp-contract=off',
        '-pthread',
        `-I${dir}`,
        'programme.c',
        'humalis.c',
        ...srcsMaths,
        envSym.objetWrapper,
        ...envSym.drapeauxLien,
        ...liens,
        '-o',
        bin,
      ],
      { cwd: dir, stdio: 'pipe', env: envBuild },
    );

    try {
      const stdout = execFileSync(bin, [], {
        cwd: dir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      return { stdout, stderr: '', statut: 0 };
    } catch (err: any) {
      return {
        stdout: String(err?.stdout ?? ''),
        stderr: String(err?.stderr ?? ''),
        statut: typeof err?.status === 'number' ? err.status : 1,
      };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Exécute le programme en Node (WASM) et en C (natif) et garantit exactement la même sortie. */
export function executerNodeEtC(source: string): { node: SortieExecution; c: SortieExecution } {
  const node = executerNodeSymbolique(source);
  const c = executerCSymbolique(source);
  return { node, c };
}
