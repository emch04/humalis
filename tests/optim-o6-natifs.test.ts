/**
 * Essais de la Zone 6, étape O6 : cibles natives Apple (HiGHS en XCFramework),
 * Android (HiGHS par NDK/JNI) et Windows (HiGHS et OR-Tools par notre enveloppe C
 * en P/Invoke, sans NuGet tiers) + refus HUM-4093 d'OR-Tools sur Apple et Android.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { codeDuMessage } from '../src/analyse/codes.js';
import { verifierOptimPourLaCible } from '../src/cibles/optim-refus.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import {
  EMPREINTE_HIGHS,
  VERSION_HIGHS,
  preparerHighsAndroidNdk,
  preparerHighsXcframework,
  preparerLibHighsNative,
  trouverNdkAndroid,
} from '../src/cibles/commun/optim-natif.js';
import {
  VERSION_ORTOOLS,
  drapeauxLienOrTools,
  preparerOrToolsNatif,
} from '../src/cibles/commun/optim-ortools-natif.js';

const SOURCE_PAGE_HIGHS = `page "atelier" :
    titre "Atelier O6"
    variable statut = ""
    variable gain = 0
    variable cout_aff = 0
    texte statut
    bouton "Calculer"
    quand l'utilisateur clique sur "Calculer" :
        variable res = optimiser :
            choisir chaises (nombre entier au moins 0)
            choisir tables (nombre entier au moins 0)
            maximiser 45 * chaises + 80 * tables
            contrainte 2 * chaises + 5 * tables est inferieur ou egal a 300
            contrainte 3 * chaises + 2 * tables est inferieur ou egal a 172
            en au plus 5 secondes
        changer statut par "{res.statut}"
        changer gain par res.objectif
        variable ouvriers = ["A", "B"]
        variable postes = ["P1", "P2"]
        variable couts = matrice [[10, 4], [3, 9]]
        variable aff = affecter ouvriers a postes :
            cout couts
            minimiser cout total
        changer cout_aff par aff.cout_total
`;

const SOURCE_PAGE_ORTOOLS = `type tache_o6 :
    nom : texte
    duree : nombre entier
    poste : texte

page "logistique" :
    titre "Logistique O6"
    variable resume = ""
    texte resume
    bouton "Planifier"
    quand l'utilisateur clique sur "Planifier" :
        variable d = matrice [[0, 4, 8], [4, 0, 6], [8, 6, 0]]
        variable t = planifier tournees :
            distances d
            vehicules 1
        variable taches = [tache_o6 avec nom "A" et duree 30 et poste "Four", tache_o6 avec nom "B" et duree 40 et poste "Four"]
        variable edt = planifier emploi du temps :
            taches taches avec duree duree et ressource poste
            horizon 200
            minimiser duree totale
        variable cp = optimiser :
            choisir x (nombre entier entre 1 et 3)
            choisir y (nombre entier entre 1 et 3)
            contrainte tous differents parmi [x, y]
            contrainte x + y est egal a 5
        changer resume par "{t.statut}:{t.distance_totale}|{edt.statut}:{edt.duree_totale}|{cp.statut}"
`;

const SOURCE_PAGE_WINDOWS_MIXTE = `type tache_win :
    nom : texte
    duree : nombre entier
    poste : texte

page "planification" :
    titre "Windows O6"
    variable resume = ""
    texte resume
    bouton "Tout lancer"
    quand l'utilisateur clique sur "Tout lancer" :
        variable lp = optimiser :
            choisir chaises (nombre entier au moins 0)
            choisir tables (nombre entier au moins 0)
            maximiser 45 * chaises + 80 * tables
            contrainte 2 * chaises + 5 * tables est inferieur ou egal a 300
            contrainte 3 * chaises + 2 * tables est inferieur ou egal a 172
        variable d = matrice [[0, 4, 8], [4, 0, 6], [8, 6, 0]]
        variable tr = planifier tournees :
            distances d
            vehicules 1
        variable taches = [tache_win avec nom "A" et duree 30 et poste "Four", tache_win avec nom "B" et duree 40 et poste "Four"]
        variable edt = planifier emploi du temps :
            taches taches avec duree duree et ressource poste
            horizon 200
            minimiser duree totale
        variable cp = optimiser :
            choisir v1 (nombre entier entre 1 et 3)
            choisir v2 (nombre entier entre 1 et 3)
            contrainte tous differents parmi [v1, v2]
            contrainte v1 + v2 est egal a 5
        variable couts = matrice [[10, 4], [3, 9]]
        variable aff = affecter ["A", "B"] a ["P1", "P2"] :
            cout couts
            minimiser cout total
        changer resume par "{lp.statut}|{tr.statut}|{edt.statut}|{cp.statut}|{aff.statut}"
`;

const SWIFTC = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/swiftc';
const XCODEBUILD = '/usr/bin/xcodebuild';
const CLANG = '/usr/bin/clang';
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

describe('Optimisation Z6 O6 — cibles natives (Apple, Android, Windows)', () => {
  it('1. Autorise HiGHS sur Apple/Android/Windows, autorise OR-Tools sur Windows et refuse OR-Tools sur Apple/Android (HUM-4093)', () => {
    const resHighs = compiler(SOURCE_PAGE_HIGHS);
    expect(resHighs.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierOptimPourLaCible(resHighs.application!, 'apple')).toEqual([]);
    expect(verifierOptimPourLaCible(resHighs.application!, 'android')).toEqual([]);
    expect(verifierOptimPourLaCible(resHighs.application!, 'windows')).toEqual([]);

    const resOrTools = compiler(SOURCE_PAGE_ORTOOLS);
    expect(resOrTools.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierOptimPourLaCible(resOrTools.application!, 'windows')).toEqual([]);

    for (const cible of ['apple', 'android'] as const) {
      const diags = verifierOptimPourLaCible(resOrTools.application!, cible);
      expect(diags.length).toBeGreaterThanOrEqual(3);
      for (const d of diags) {
        expect(codeDuMessage(d.message)).toBe('HUM-4093');
        expect(d.message).toContain('serveur');
      }
    }

    // Les générateurs Apple et Android remontent eux-mêmes le refus HUM-4093.
    const genAppleOr = genererProjetApple(resOrTools.application!, { nom: 'logistique', source: 'logistique.humalis' });
    expect(genAppleOr.diagnostics.some((d) => codeDuMessage(d.message) === 'HUM-4093')).toBe(true);
    const genAndroidOr = genererProjetAndroid(resOrTools.application!, { nom: 'logistique', source: 'logistique.humalis' });
    expect(genAndroidOr.diagnostics.some((d) => codeDuMessage(d.message) === 'HUM-4093')).toBe(true);
  });

  it('2. Apple : génère Optim.swift (Task.detached) + paquet OptimHumalis (Highs.xcframework) et compile sur iOS Simulator (xcodebuild)', () => {
    const res = compiler(SOURCE_PAGE_HIGHS);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetApple(res.application!, { nom: 'atelier', source: 'atelier.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const optimSwift = [...fichiers.entries()].find(([k]) => k.endsWith('/Humalis/Optim.swift'))?.[1];
    expect(optimSwift).toBeDefined();
    expect(optimSwift).toContain('Task.detached(priority: .userInitiated)');
    expect(optimSwift).toContain('ho_creer');
    expect(optimSwift).toContain('ho_resoudre');
    expect(optimSwift).toContain('ho_resoudre_fichier_modele');

    const pkg = fichiers.get('OptimHumalis/Package.swift');
    expect(pkg).toBeDefined();
    expect(pkg).toContain(VERSION_HIGHS);
    expect(pkg).toContain(EMPREINTE_HIGHS);
    expect(pkg).toContain('Highs.xcframework');
    expect(fichiers.has('OptimHumalis/Sources/COptimHumalis/include/humalis-optim.h')).toBe(true);
    expect(fichiers.has('OptimHumalis/Sources/COptimHumalis/humalis-optim.c')).toBe(true);
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('MIT');

    const pbx = [...fichiers.entries()].find(([k]) => k.endsWith('project.pbxproj'))?.[1] ?? '';
    expect(pbx).toContain('OptimHumalis');

    // Vérification syntaxique Swift par le vrai swiftc.
    if (existsSync(SWIFTC)) {
      const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-apple-parse-'));
      try {
        const swiftFiles: string[] = [];
        for (const [chemin, contenu] of fichiers) {
          if (!chemin.endsWith('.swift') || chemin.startsWith('OptimHumalis/')) continue;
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

    // Compilation complète du projet Xcode avec le vrai Highs.xcframework sur iOS Simulator.
    if (existsSync(XCODEBUILD) && process.platform === 'darwin') {
      const xcf = preparerHighsXcframework({ horsLigne: true });
      // Un vrai iPhone aussi : sans lui, l'application ne se construit que pour le simulateur.
      expect(existsSync(join(xcf, 'ios-arm64'))).toBe(true);
      expect(existsSync(join(xcf, 'Info.plist'))).toBe(true);

      const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-apple-xcode-'));
      const derived = join(dir, 'DerivedData');
      try {
        ecrireCarte(dir, fichiers);
        cpSync(xcf, join(dir, 'OptimHumalis', 'Highs.xcframework'), { recursive: true });
        const build = spawnSync(
          XCODEBUILD,
          [
            '-project', join(dir, 'Atelier.xcodeproj'),
            '-scheme', 'Atelier',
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
    }
  }, 300_000);

  it('3. Android : génère Optim.kt (Dispatchers.Default), pont JNI C++ et compile liboptim_humalis.so (arm64-v8a) avec le NDK', () => {
    const res = compiler(SOURCE_PAGE_HIGHS);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetAndroid(res.application!, { nom: 'atelier', source: 'atelier.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const optimKt = [...fichiers.entries()].find(([k]) => k.endsWith('/Optim.kt'))?.[1] ?? '';
    expect(optimKt).toContain('object OptimHumalis');
    expect(optimKt).toContain('System.loadLibrary("optim_humalis")');
    expect(optimKt).toContain('withContext(Dispatchers.Default)');
    expect(optimKt).toContain('suspend fun optimiser');
    expect(optimKt).toContain('suspend fun resoudreFichierModele');
    expect(optimKt).toContain('suspend fun affecter');

    expect(fichiers.get('app/src/main/cpp/CMakeLists.txt')).toContain('add_subdirectory(optim)');
    expect(fichiers.get('app/src/main/cpp/optim/CMakeLists.txt')).toContain(EMPREINTE_HIGHS);
    expect(fichiers.has('app/src/main/cpp/optim/humalis-optim.h')).toBe(true);
    expect(fichiers.has('app/src/main/cpp/optim/humalis-optim.c')).toBe(true);
    expect(fichiers.get('app/src/main/cpp/optim/pont_jni.cpp')).toContain('OptimHumalis_nativeResoudre');
    expect(fichiers.get('app/src/main/cpp/optim/pont_jni.cpp')).toContain('OptimHumalis_nativeResoudreFichierModele');
    expect(fichiers.get('app/build.gradle.kts')).toContain('externalNativeBuild');
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('MIT');

    // Compile réellement liboptim_humalis.so (arm64-v8a) avec le vrai Android NDK + HiGHS 1.16.1 précompilé.
    const ndk = trouverNdkAndroid();
    if (ndk) {
      const highsNdk = preparerHighsAndroidNdk('arm64-v8a', { horsLigne: true, ndk });
      expect(existsSync(highsNdk.bibliotheque)).toBe(true);

      const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-android-ndk-'));
      try {
        for (const nom of ['CMakeLists.txt', 'humalis-optim.h', 'humalis-optim.c', 'pont_jni.cpp']) {
          writeFileSync(join(dir, nom), fichiers.get(`app/src/main/cpp/optim/${nom}`)!, 'utf8');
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
            `-DHIGHS_ANDROID_DIR=${highsNdk.dossierInstall}`,
          ],
          { encoding: 'utf8', timeout: 120_000 },
        );
        if (cfg.status !== 0) throw new Error(`cmake Android NDK a échoué :\n${cfg.stderr}\n${cfg.stdout}`);
        const bld = spawnSync('cmake', ['--build', join(dir, 'build'), '-j', '4'], { encoding: 'utf8', timeout: 120_000 });
        if (bld.status !== 0) throw new Error(`build Android NDK liboptim_humalis.so a échoué :\n${bld.stderr}\n${bld.stdout}`);
        expect(existsSync(join(dir, 'build', 'liboptim_humalis.so'))).toBe(true);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 300_000);

  it('4. Windows : génère Optim.cs (P/Invoke sans NuGet tiers) + enveloppes C HiGHS & OR-Tools et exécute les points d’entrée C P/Invoke', () => {
    const res = compiler(SOURCE_PAGE_WINDOWS_MIXTE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetWindows(res.application!, { nom: 'planification', source: 'planification.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const optimCs = fichiers.get('Humalis/Optim.cs') ?? '';
    expect(optimCs).toContain('private const string DLL = "humalis-optim";');
    expect(optimCs).toContain('private const string DLL = "humalis-ortools";');
    expect(optimCs).toContain('ho_resoudre_ptr');
    expect(optimCs).toContain('ho_resoudre_fichier_modele_ptr');
    expect(optimCs).toContain('ho_ortools_executer_json');
    expect(optimCs).toContain('Task.Run(');
    expect(optimCs).not.toContain('Google.OrTools');

    const csproj = [...fichiers.entries()].find(([k]) => k.endsWith('.csproj'))?.[1] ?? '';
    expect(csproj).not.toContain('Google.OrTools');
    expect(csproj).not.toContain('Highs');

    const cmakeWin = fichiers.get('natif/optim/CMakeLists.txt') ?? '';
    expect(cmakeWin).toContain('add_library(humalis-optim SHARED humalis-optim.c)');
    expect(cmakeWin).toContain('HUMALIS_OPTIM_EXPORTS');
    expect(cmakeWin).toContain('add_library(humalis-ortools SHARED humalis-ortools.cpp humalis-ortools-json.cpp)');
    expect(cmakeWin).toContain('HUMALIS_ORTOOLS_EXPORTS');
    expect(cmakeWin).toContain('HUMALIS_ORTOOLS_SANS_MAIN');
    expect(cmakeWin).toContain(VERSION_ORTOOLS);
    expect(fichiers.has('natif/optim/humalis-optim.h')).toBe(true);
    expect(fichiers.has('natif/optim/humalis-optim.c')).toBe(true);
    expect(fichiers.has('natif/optim/humalis-ortools.h')).toBe(true);
    expect(fichiers.has('natif/optim/humalis-ortools.cpp')).toBe(true);
    expect(fichiers.has('natif/optim/humalis-ortools-json.cpp')).toBe(true);
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('MIT');
    expect(fichiers.get('LICENCES-TIERCES.md')).toContain('Apache');

    const pageCs = [...fichiers.entries()].find(([k]) => k.startsWith('Pages/') && k.endsWith('.cs'))?.[1] ?? '';
    expect(pageCs).toContain('OptimHumalis.OptimiserAsync(');
    expect(pageCs).toContain('OptimHumalis.PlanifierTourneesAsync(');
    expect(pageCs).toContain('OptimHumalis.PlanifierEmploiDuTempsAsync(');
    expect(pageCs).toContain('OptimHumalis.AffecterAsync(');

    // Compile et exécute sur l'hôte les points d'entrée C exacts appelés par P/Invoke (ho_resoudre_ptr + ho_ortools_executer_json).
    if (existsSync(CLANG) && existsSync(CLANGXX)) {
      const highsNative = preparerLibHighsNative({ horsLigne: true });
      const orNative = preparerOrToolsNatif({ horsLigne: true });
      const dir = mkdtempSync(join(tmpdir(), 'humalis-optim-win-pinvoke-'));
      try {
        for (const f of ['humalis-optim.h', 'humalis-optim.c', 'humalis-ortools.h', 'humalis-ortools.cpp', 'humalis-ortools-json.cpp']) {
          writeFileSync(join(dir, f), fichiers.get(`natif/optim/${f}`)!, 'utf8');
        }
        writeFileSync(
          join(dir, 'essai_pinvoke.cpp'),
          `#include "humalis-optim.h"
#include "humalis-ortools.h"
#include <cmath>
#include <cstdio>
#include <cstring>

int main() {
  HOModele *m = ho_creer();
  ho_objectif(m, HO_SENS_MAXIMISER, 0.0);
  ho_ajouter_variable(m, 0.0, INFINITY, 45.0, HO_VAR_ENTIERE);
  ho_ajouter_variable(m, 0.0, INFINITY, 80.0, HO_VAR_ENTIERE);
  int idx[2] = {0, 1};
  double c1[2] = {2.0, 5.0};
  double c2[2] = {3.0, 2.0};
  ho_ajouter_contrainte(m, 2, idx, c1, -INFINITY, 300.0);
  ho_ajouter_contrainte(m, 2, idx, c2, -INFINITY, 172.0);
  HOResultat *r = ho_resoudre_ptr(m, 5.0, 1);
  ho_detruire(m);
  std::printf("HIGHS=%s:%.0f:%.0f:%.0f\\n",
    ho_libelle_statut((HOStatut)ho_res_statut(r)),
    ho_res_objectif(r),
    ho_res_valeur(r, 0),
    ho_res_valeur(r, 1));
  ho_res_detruire(r);

  char *rep = ho_ortools_executer_json("{\\"genre\\":\\"tournees\\",\\"nbNoeuds\\":3,\\"depot\\":0,\\"nbVehicules\\":1,\\"distances\\":[0,4000,8000,4000,0,6000,8000,6000,0],\\"echelleDistance\\":1000,\\"echelleDuree\\":1000,\\"dureeService\\":0,\\"sansRetour\\":false,\\"coutFixe\\":0,\\"delai\\":5,\\"deterministe\\":true}");
  std::printf("OR=%s", rep);
  ho_ortools_liberer_texte(rep);
  return 0;
}
`,
        );
        execFileSync(CLANG, ['-O2', `-I${dir}`, `-I${highsNative.dossierInclude}`, '-c', join(dir, 'humalis-optim.c'), '-o', join(dir, 'humalis-optim.o')], { stdio: 'pipe' });
        execFileSync(CLANGXX, ['-O2', '-std=c++17', '-DOR_PROTO_DLL=', `-I${dir}`, `-I${orNative.dossierInclude}`, '-c', join(dir, 'humalis-ortools.cpp'), '-o', join(dir, 'humalis-ortools.o')], { stdio: 'pipe' });
        execFileSync(CLANGXX, ['-O2', '-std=c++17', '-DHUMALIS_ORTOOLS_SANS_MAIN', `-I${dir}`, '-c', join(dir, 'humalis-ortools-json.cpp'), '-o', join(dir, 'humalis-ortools-json.o')], { stdio: 'pipe' });
        execFileSync(
          CLANGXX,
          [
            '-O2', '-std=c++17', `-I${dir}`,
            join(dir, 'essai_pinvoke.cpp'),
            join(dir, 'humalis-optim.o'),
            join(dir, 'humalis-ortools.o'),
            join(dir, 'humalis-ortools-json.o'),
            highsNative.bibliotheque,
            ...drapeauxLienOrTools(orNative),
            '-o', join(dir, 'essai_pinvoke'),
          ],
          { stdio: 'pipe' },
        );
        const sortie = execFileSync(join(dir, 'essai_pinvoke'), [], { encoding: 'utf8' });
        expect(sortie).toContain('HIGHS=optimal:5080:24:50');
        expect(sortie).toContain('"statut":"trouve"');
        expect(sortie).toContain('"distance_totale":18');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 120_000);
});
