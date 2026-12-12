/**
 * Essais de la Zone 7, étape Y6 : cibles natives Apple (HumalisSymbolique.xcframework),
 * Android (NDK/JNI -> libsymbolique_humalis.so) et Windows (enveloppe C humalis-symbolique.dll
 * par P/Invoke sans NuGet tiers). Vérifie que les résultats exacts concordent avec Node et C.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { verifierSymboliquePourLaCible } from '../src/cibles/symbolique-refus.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import {
  EMPREINTE_SYMENGINE,
  VERSION_SYMENGINE,
  preparerLibSymEngineNative,
  preparerSymEngineAndroidNdk,
  preparerSymEngineXcframework,
  trouverNdkAndroidSymbolique,
} from '../src/cibles/commun/symbolique-natif.js';
import { executerNodeEtC } from './outils-symbolique.js';

const SOURCE_PAGE_SYMBOLIQUE = `page "etude" :
    titre "Etude symbolique"
    variable formule_saisie = "x^3 - 3*x + 1"
    variable resume = ""
    texte resume
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        symbole x
        variable f = lire formule formule_saisie
        variable df = derivee de f par rapport a x
        variable fact = factoriser df
        variable rac = resoudre equation df est egal a 0 pour x
        variable aire = integrale de f par rapport a x de 0 a 2
        variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
        variable lim = limite de (sinus de x / x) quand x tend vers 0
        variable ltx = en latex de df
        variable fn = en fonction de x de f
        variable y2 = fn(2)
        changer resume par "{df}|{fact}|{joindre rac avec ","}|{aire}|{dl}|{lim}|{ltx}|{y2}"
`;

const SWIFTC = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/swiftc';
const XCODEBUILD = '/usr/bin/xcodebuild';
const CLANGXX = '/usr/bin/clang++';

function ecrireCarte(dossier: string, fichiers: Map<string, string>) {
  for (const [chemin, contenu] of fichiers) {
    const dest = join(dossier, chemin);
    mkdirSync(dirname(dest), { recursive: true });
    if (contenu.startsWith('base64:')) {
      writeFileSync(dest, Buffer.from(contenu.slice(7), 'base64'));
    } else {
      writeFileSync(dest, contenu, 'utf8');
    }
  }
}

describe('Zone 7 — Y6 : cibles natives (Apple, Android, Windows)', () => {
  it('1. Autorise le calcul symbolique sur Apple, Android et Windows', () => {
    const res = compiler(SOURCE_PAGE_SYMBOLIQUE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierSymboliquePourLaCible(res.application!, 'apple')).toEqual([]);
    expect(verifierSymboliquePourLaCible(res.application!, 'android')).toEqual([]);
    expect(verifierSymboliquePourLaCible(res.application!, 'windows')).toEqual([]);
  });

  it('2. Apple : génère Symbolique.swift (Task.detached) + SymboliqueHumalis (HumalisSymbolique.xcframework), compile iOS Simulator (xcodebuild) et vérifie les résultats exacts sur macOS', () => {
    const res = compiler(SOURCE_PAGE_SYMBOLIQUE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetApple(res.application!, { nom: 'etude', source: 'etude.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const symSwift = [...fichiers.entries()].find(([k]) => k.endsWith('/Humalis/Symbolique.swift'))?.[1];
    expect(symSwift).toBeDefined();
    expect(symSwift).toContain('Task.detached(priority: .userInitiated)');
    expect(symSwift).toContain('hs_derivee');
    expect(symSwift).toContain('hs_factoriser');
    expect(symSwift).toContain('hs_resoudre_equation');
    expect(symSwift).toContain('hs_integrale');
    expect(symSwift).toContain('hs_serie');
    expect(symSwift).toContain('hs_limite');
    expect(symSwift).toContain('hs_verifier_parametres');

    const pkg = fichiers.get('SymboliqueHumalis/Package.swift');
    expect(pkg).toBeDefined();
    expect(pkg).toContain(VERSION_SYMENGINE);
    expect(pkg).toContain(EMPREINTE_SYMENGINE);
    expect(pkg).toContain('HumalisSymbolique.xcframework');
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('SymEngine');
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('MIT');

    const pbx = [...fichiers.entries()].find(([k]) => k.endsWith('project.pbxproj'))?.[1] ?? '';
    expect(pbx).toContain('SymboliqueHumalis');

    // Vérification syntaxique Swift par le vrai swiftc.
    if (existsSync(SWIFTC)) {
      const dir = mkdtempSync(join(tmpdir(), 'humalis-sym-apple-parse-'));
      try {
        const swiftFiles: string[] = [];
        for (const [chemin, contenu] of fichiers) {
          if (!chemin.endsWith('.swift') || chemin.startsWith('SymboliqueHumalis/')) continue;
          const dest = join(dir, chemin);
          mkdirSync(dirname(dest), { recursive: true });
          writeFileSync(dest, contenu, 'utf8');
          swiftFiles.push(dest);
        }
        const verif = spawnSync(SWIFTC, ['-parse', ...swiftFiles], { encoding: 'utf8' });
        if (verif.status !== 0) throw new Error(`swiftc -parse a échoué :\n${verif.stderr}`);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }

    // Compilation complète du projet Xcode avec le vrai HumalisSymbolique.xcframework sur iOS Simulator.
    if (existsSync(XCODEBUILD) && process.platform === 'darwin') {
      const xcf = preparerSymEngineXcframework({ horsLigne: true });
      // Un vrai iPhone aussi : sans lui, l'application ne se construit que pour le simulateur.
      expect(existsSync(join(xcf, 'ios-arm64'))).toBe(true);
      expect(existsSync(join(xcf, 'Info.plist'))).toBe(true);

      const dir = mkdtempSync(join(tmpdir(), 'humalis-sym-apple-xcode-'));
      const derived = join(dir, 'DerivedData');
      try {
        ecrireCarte(dir, fichiers);
        cpSync(xcf, join(dir, 'SymboliqueHumalis', 'HumalisSymbolique.xcframework'), { recursive: true });
        const build = spawnSync(
          XCODEBUILD,
          [
            '-project', join(dir, 'Etude.xcodeproj'),
            '-scheme', 'Etude',
            '-sdk', 'iphonesimulator',
            '-destination', 'generic/platform=iOS Simulator',
            '-derivedDataPath', derived,
            'ARCHS=arm64',
            'ONLY_ACTIVE_ARCH=YES',
            'CODE_SIGNING_ALLOWED=NO',
            'build',
          ],
          { encoding: 'utf8', timeout: 240_000 },
        );
        if (build.status !== 0) {
          const erreurs = build.stdout.split('\n').filter((l) => /error:/i.test(l)).join('\n');
          throw new Error(`xcodebuild iOS Simulator a échoué :\n${erreurs}\n---\n${build.stderr}`);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }

      // Vérifie aussi l'exécution réelle de la tranche macOS du XCFramework contre la référence Node/C.
      const macTranche = join(xcf, 'macos-arm64');
      if (existsSync(macTranche) && existsSync(CLANGXX)) {
        const ref = executerNodeEtC(`
programme :
    symbole x
    variable f = lire formule "x^3 - 3*x + 1"
    variable df = derivee de f par rapport a x
    variable fact = factoriser df
    variable rac = resoudre equation df est egal a 0 pour x
    variable aire = integrale de f par rapport a x de 0 a 2
    variable dl = serie de (sinus de x) par rapport a x autour de 0 a l'ordre 5
    variable lim = limite de (sinus de x / x) quand x tend vers 0
    variable ltx = en latex de df
    afficher "{df}|{fact}|{joindre rac avec ","}|{aire}|{dl}|{lim}|{ltx}"
`);
        expect(ref.node.statut).toBe(0);
        expect(ref.c.stdout).toBe(ref.node.stdout);

        const dirExec = mkdtempSync(join(tmpdir(), 'humalis-sym-apple-exec-'));
        try {
          writeFileSync(
            join(dirExec, 'essai_xcf.cpp'),
            `#include "humalis-symbolique.h"
#include <cstdio>
#include <string>

static std::string txt(HSFormule *f) {
  char *s = hs_en_texte(f);
  std::string out = s ? s : "";
  hs_liberer_texte(s);
  return out;
}

int main() {
  HSFormule *x = hs_symbole("x");
  HSFormule *f = hs_lire_formule("x^3 - 3*x + 1");
  HSFormule *df = hs_derivee(f, x, 1);
  HSFormule *fact = hs_factoriser(df);
  HSFormule *zero = hs_entier_texte("0");
  int nb = 0;
  HSFormule **racs = nullptr;
  hs_resoudre_equation(df, zero, x, 0, &racs, &nb);
  std::string racStr;
  for (int i = 0; i < nb; ++i) {
    if (i > 0) racStr += ",";
    racStr += txt(hs_liste_element(racs, i));
  }
  HSFormule *deux = hs_entier_texte("2");
  HSFormule *aire = hs_integrale(f, x, zero, deux);
  HSFormule *sinx = hs_fonction_unaire(HS_FN_SIN, x);
  HSFormule *dl = hs_serie(sinx, x, zero, 5);
  HSFormule *sinx_x = hs_diviser(sinx, x);
  HSFormule *lim = hs_limite(sinx_x, x, zero, 0);
  char *ltx = hs_en_latex(df);
  std::printf("%s|%s|%s|%s|%s|%s|%s\\n",
    txt(df).c_str(), txt(fact).c_str(), racStr.c_str(),
    txt(aire).c_str(), txt(dl).c_str(), txt(lim).c_str(), ltx ? ltx : "");
  hs_liberer_texte(ltx);
  hs_liberer_liste(racs, nb);
  hs_liberer(lim); hs_liberer(sinx_x); hs_liberer(dl); hs_liberer(sinx);
  hs_liberer(aire); hs_liberer(deux); hs_liberer(zero);
  hs_liberer(fact); hs_liberer(df); hs_liberer(f); hs_liberer(x);
  return 0;
}
`,
          );
          execFileSync(
            CLANGXX,
            [
              '-O2', '-std=c++17',
              `-I${join(macTranche, 'Headers')}`,
              join(dirExec, 'essai_xcf.cpp'),
              join(macTranche, 'libhumalis_symbolique.a'),
              '-o', join(dirExec, 'essai_xcf'),
            ],
            { stdio: 'pipe' },
          );
          const sortie = execFileSync(join(dirExec, 'essai_xcf'), [], { encoding: 'utf8' });
          expect(sortie.trim()).toBe(ref.node.stdout.trim());
        } finally {
          rmSync(dirExec, { recursive: true, force: true });
        }
      }
    }
  }, 600_000);

  it('3. Android : génère Symbolique.kt (Dispatchers.Default), pont JNI C++ et compile libsymbolique_humalis.so (arm64-v8a) avec le NDK', () => {
    const res = compiler(SOURCE_PAGE_SYMBOLIQUE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetAndroid(res.application!, { nom: 'etude', source: 'etude.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const symKt = [...fichiers.entries()].find(([k]) => k.endsWith('/Symbolique.kt'))?.[1] ?? '';
    expect(symKt).toContain('object SymboliqueHumalis');
    expect(symKt).toContain('System.loadLibrary("symbolique_humalis")');
    expect(symKt).toContain('withContext(Dispatchers.Default)');
    expect(symKt).toContain('suspend fun derivee');
    expect(symKt).toContain('suspend fun factoriser');
    expect(symKt).toContain('suspend fun resoudreEquation');
    expect(symKt).toContain('suspend fun integrale');
    expect(symKt).toContain('suspend fun serie');
    expect(symKt).toContain('suspend fun limite');
    expect(symKt).toContain('suspend fun enFonction');

    expect(fichiers.get('app/src/main/cpp/CMakeLists.txt')).toContain('add_subdirectory(symbolique)');
    expect(fichiers.get('app/src/main/cpp/symbolique/CMakeLists.txt')).toContain(EMPREINTE_SYMENGINE);
    expect(fichiers.has('app/src/main/cpp/symbolique/humalis-symbolique.h')).toBe(true);
    expect(fichiers.has('app/src/main/cpp/symbolique/humalis-symbolique.cpp')).toBe(true);
    expect(fichiers.get('app/src/main/cpp/symbolique/pont_jni.cpp')).toContain('SymboliqueHumalis_nativeDerivee');
    expect(fichiers.get('app/src/main/cpp/symbolique/pont_jni.cpp')).toContain('SymboliqueHumalis_nativeResoudreEquation');
    expect(fichiers.get('app/build.gradle.kts')).toContain('externalNativeBuild');
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('SymEngine');

    // Compile réellement libsymbolique_humalis.so (arm64-v8a) avec le vrai Android NDK + SymEngine 0.15.0 (boostmp).
    const ndk = trouverNdkAndroidSymbolique();
    if (ndk) {
      const symNdk = preparerSymEngineAndroidNdk('arm64-v8a', { horsLigne: true, ndk });
      expect(existsSync(symNdk.bibliotheque)).toBe(true);

      const dir = mkdtempSync(join(tmpdir(), 'humalis-sym-android-ndk-'));
      try {
        for (const nom of ['CMakeLists.txt', 'humalis-symbolique.h', 'humalis-symbolique.cpp', 'pont_jni.cpp']) {
          writeFileSync(join(dir, nom), fichiers.get(`app/src/main/cpp/symbolique/${nom}`)!, 'utf8');
        }
        const cfg = spawnSync(
          'cmake',
          [
            '-S', dir,
            '-B', join(dir, 'build'),
            `-DCMAKE_TOOLCHAIN_FILE=${join(ndk, 'build/cmake/android.toolchain.cmake')}`,
            '-DANDROID_ABI=arm64-v8a',
            '-DANDROID_PLATFORM=android-26',
            '-DCMAKE_BUILD_TYPE=Release',
            `-DSYMENGINE_ANDROID_DIR=${symNdk.dossierInstall}`,
            `-DBOOST_HEADERS_DIR=${symNdk.dossierBoostInclude}`,
          ],
          { encoding: 'utf8', timeout: 180_000 },
        );
        if (cfg.status !== 0) throw new Error(`cmake Android NDK a échoué :\n${cfg.stderr}\n${cfg.stdout}`);
        const bld = spawnSync('cmake', ['--build', join(dir, 'build'), '-j', '4'], { encoding: 'utf8', timeout: 180_000 });
        if (bld.status !== 0) throw new Error(`build Android NDK libsymbolique_humalis.so a échoué :\n${bld.stderr}\n${bld.stdout}`);
        expect(existsSync(join(dir, 'build', 'libsymbolique_humalis.so'))).toBe(true);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 600_000);

  it('4. Windows : génère Symbolique.cs (P/Invoke sans NuGet tiers, sans unsafe) + CMake DLL et exécute les points d’entrée C P/Invoke', () => {
    const res = compiler(SOURCE_PAGE_SYMBOLIQUE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetWindows(res.application!, { nom: 'etude', source: 'etude.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const symCs = fichiers.get('Humalis/Symbolique.cs') ?? '';
    expect(symCs).toContain('private const string DLL = "humalis-symbolique";');
    expect(symCs).toContain('hs_derivee');
    expect(symCs).toContain('hs_factoriser');
    expect(symCs).toContain('hs_resoudre_equation');
    expect(symCs).toContain('hs_liste_element');
    expect(symCs).toContain('hs_verifier_parametres');
    expect(symCs).toContain('Task.Run<');
    expect(symCs).not.toContain('unsafe ');

    const csproj = [...fichiers.entries()].find(([k]) => k.endsWith('.csproj'))?.[1] ?? '';
    expect(csproj).not.toContain('SymEngine');
    expect(csproj).not.toContain('AngouriMath');

    const cmakeWin = fichiers.get('natif/symbolique/CMakeLists.txt') ?? '';
    expect(cmakeWin).toContain('add_library(humalis-symbolique SHARED humalis-symbolique.cpp)');
    expect(cmakeWin).toContain('HUMALIS_SYMBOLIQUE_EXPORTS');
    expect(fichiers.has('natif/symbolique/humalis-symbolique.h')).toBe(true);
    expect(fichiers.has('natif/symbolique/humalis-symbolique.cpp')).toBe(true);
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('SymEngine');

    const pageCs = [...fichiers.entries()].find(([k]) => k.startsWith('Pages/') && k.endsWith('.cs'))?.[1] ?? '';
    expect(pageCs).toContain('SymboliqueHumalis.DeriveeAsync(');
    expect(pageCs).toContain('SymboliqueHumalis.FactoriserAsync(');
    expect(pageCs).toContain('SymboliqueHumalis.ResoudreEquationAsync(');
    expect(pageCs).toContain('SymboliqueHumalis.EnFonctionAsync(');

    // Compile et exécute sur l'hôte les points d'entrée C exacts appelés par P/Invoke, en comparant à Node/C.
    if (existsSync(CLANGXX)) {
      const ref = executerNodeEtC(`
programme :
    symbole x
    variable f = lire formule "x^3 - 3*x + 1"
    variable df = derivee de f par rapport a x
    variable fact = factoriser df
    variable rac = resoudre equation df est egal a 0 pour x
    variable aire = integrale de f par rapport a x de 0 a 2
    variable fn = en fonction de x de f
    afficher "{df}|{fact}|{joindre rac avec ","}|{aire}|{fn(2)}"
`);
      expect(ref.node.statut).toBe(0);
      expect(ref.c.stdout).toBe(ref.node.stdout);

      const symNative = preparerLibSymEngineNative({ horsLigne: true });
      const dir = mkdtempSync(join(tmpdir(), 'humalis-sym-win-pinvoke-'));
      try {
        writeFileSync(join(dir, 'humalis-symbolique.h'), fichiers.get('natif/symbolique/humalis-symbolique.h')!, 'utf8');
        writeFileSync(join(dir, 'humalis-symbolique.cpp'), fichiers.get('natif/symbolique/humalis-symbolique.cpp')!, 'utf8');
        writeFileSync(
          join(dir, 'essai_pinvoke.cpp'),
          `#include "humalis-symbolique.h"
#include <cstdio>
#include <string>

static std::string txt(HSFormule *f) {
  char *s = hs_en_texte(f);
  std::string out = s ? s : "";
  hs_liberer_texte(s);
  return out;
}

int main() {
  hs_fixer_delai_ms(5000);
  HSFormule *x = hs_symbole("x");
  HSFormule *f = hs_lire_formule("x^3 - 3*x + 1");
  HSFormule *df = hs_derivee(f, x, 1);
  HSFormule *fact = hs_factoriser(df);
  HSFormule *zero = hs_entier_texte("0");
  int nb = 0;
  HSFormule **racs = nullptr;
  hs_resoudre_equation(df, zero, x, 0, &racs, &nb);
  std::string racStr;
  for (int i = 0; i < nb; ++i) {
    if (i > 0) racStr += ",";
    racStr += txt(hs_liste_element(racs, i));
  }
  HSFormule *deux = hs_entier_texte("2");
  HSFormule *aire = hs_integrale(f, x, zero, deux);
  const HSFormule *params[1] = { x };
  int okParams = hs_verifier_parametres(f, 1, params);
  const HSFormule *vals[1] = { deux };
  double y2 = 0.0;
  int okEval = hs_evaluer(f, 1, params, vals, &y2);
  std::printf("%s|%s|%s|%s|%.0f|ok=%d,%d\\n",
    txt(df).c_str(), txt(fact).c_str(), racStr.c_str(), txt(aire).c_str(), y2, okParams, okEval);
  hs_liberer_liste(racs, nb);
  hs_liberer(aire); hs_liberer(deux); hs_liberer(zero);
  hs_liberer(fact); hs_liberer(df); hs_liberer(f); hs_liberer(x);
  return 0;
}
`,
        );
        const libs = [symNative.bibliotheque];
        if (symNative.teuchos) libs.push(symNative.teuchos);
        execFileSync(
          CLANGXX,
          [
            '-O2', '-std=c++17',
            `-I${dir}`,
            `-I${symNative.dossierInclude}`,
            `-I${symNative.dossierBoostInclude}`,
            join(dir, 'humalis-symbolique.cpp'),
            join(dir, 'essai_pinvoke.cpp'),
            ...libs,
            '-o', join(dir, 'essai_pinvoke'),
          ],
          { stdio: 'pipe' },
        );
        const sortie = execFileSync(join(dir, 'essai_pinvoke'), [], { encoding: 'utf8' });
        expect(sortie.trim()).toBe(`${ref.node.stdout.trim()}|ok=1,1`);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 180_000);
});
