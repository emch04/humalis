import { describe, expect, it } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync, copyFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { schemaEnGbnf, VERSIONS_IA_APPAREIL } from '../src/cibles/commun/ia-appareil.js';
import {
  EMPREINTE_LLAMA_ANDROID,
  EMPREINTE_LLAMA_APPLE,
  EMPREINTE_ONNX_ANDROID,
  EMPREINTE_ONNX_APPLE,
  ONNX_HUMALIS_C,
  ONNX_HUMALIS_H,
  VERSION_LLAMA_CPP,
  VERSION_ONNX_RUNTIME,
} from '../src/cibles/commun/ia-natif.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};

const SOURCE_SYSTEME = `ia "locale" sur l'appareil

page "notes" :
    titre "Notes"
    variable resume = ""
    texte resume
    bouton "Go"
    quand l'utilisateur clique sur "Go" :
        demander a ia "locale" "Bonjour" dans resume
`;

const SOURCE_GGUF = `ia "maison" sur l'appareil avec le modele "modeles/qwen.gguf"

type demande :
    produit : texte
    quantite : nombre
    urgent : booleen

page "notes" :
    titre "Notes"
    variable resume = ""
    variable fiche = rien
    texte resume
    bouton "Texte"
    bouton "Fiche"
    quand l'utilisateur clique sur "Texte" :
        demander a ia "maison" "Dis bonjour" dans resume
    quand l'utilisateur clique sur "Fiche" :
        demander a ia "maison" "Extrais 3 vélos urgent" comme demande dans fiche
`;

const SOURCE_ONNX = `ia "classeur" sur l'appareil avec le modele "modeles/classif.onnx"

page "notes" :
    titre "Notes"
    variable resultat = ""
    texte resultat
    bouton "Classer"
    quand l'utilisateur clique sur "Classer" :
        demander a ia "classeur" "Bonjour" dans resultat
`;

describe('IA5 suites — GBNF, paquets précompilés épinglés et moteurs natifs', () => {
  it('convertit un schéma JSON Humalis en grammaire GBNF déterministe pour llama.cpp', () => {
    const gbnf = schemaEnGbnf({
      type: 'object',
      additionalProperties: false,
      required: ['produit', 'quantite', 'urgent', 'tags', 'categorie', 'note'],
      properties: {
        produit: { type: 'string' },
        quantite: { type: 'integer' },
        urgent: { type: 'boolean' },
        tags: { type: 'array', items: { type: 'string' } },
        categorie: { type: 'string', enum: ['velo', 'casque'] },
        note: { anyOf: [{ type: 'number' }, { type: 'null' }] },
      },
    });
    expect(gbnf).toContain('root ::= "{"');
    expect(gbnf).toContain('\\"produit\\"');
    expect(gbnf).toContain('\\"quantite\\"');
    expect(gbnf).toContain('\\"urgent\\"');
    expect(gbnf).toContain('\\"velo\\"');
    expect(gbnf).toContain('\\"casque\\"');
    expect(gbnf).toContain('integer ::=');
    expect(gbnf).toContain('boolean ::=');
    expect(gbnf).toContain('null ::=');
  });

  it('épingle des versions et empreintes SHA-256 valides pour tous les moteurs (MIT / Apache 2.0)', () => {
    expect(VERSIONS_IA_APPAREIL.wllama).toBe('4.0.0');
    expect(VERSIONS_IA_APPAREIL.onnxRuntimeAndroid).toBe('1.32.0');
    expect(VERSION_LLAMA_CPP).toBe('b10400');
    expect(VERSION_ONNX_RUNTIME).toBe('1.32.0');
    for (const h of [EMPREINTE_LLAMA_APPLE, EMPREINTE_LLAMA_ANDROID, EMPREINTE_ONNX_APPLE, EMPREINTE_ONNX_ANDROID]) {
      expect(h).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it('Web : ajoute wllama 4.0.0, le plugin Vite /humalis/wllama.wasm et le streaming AsyncIterable seulement si .gguf', () => {
    const webGguf = genererProjetMoteur(application(SOURCE_GGUF), { nom: 'notes', source: 'notes.humalis' });
    const pkg = JSON.parse(webGguf.get('package.json')!);
    expect(pkg.dependencies['@wllama/wllama']).toBe('4.0.0');
    expect(pkg.dependencies['onnxruntime-web']).toBeUndefined();
    const vite = webGguf.get('vite.config.js')!;
    expect(vite).toContain('humalis/wllama.wasm');
    const iaJs = webGguf.get('src/humalis/ia-appareil.js')!;
    expect(iaJs).toContain("import('@wllama/wllama')");
    expect(iaJs).toContain('setCompat(null)');
    expect(iaJs).toContain('delta?.content');
    expect(iaJs).toContain('json_schema');

    const webSys = genererProjetMoteur(application(SOURCE_SYSTEME), { nom: 'notes', source: 'notes.humalis' });
    expect(webSys.get('vite.config.js')).not.toContain('humalis/wllama.wasm');
  });

  it('Apple : lie LlamaHumalis (b10400 + SHA-256 + C++ + GBNF) seulement si .gguf, et OnnxHumalis (1.32.0 + CoreML) seulement si .onnx', () => {
    const sys = genererProjetApple(application(SOURCE_SYSTEME), { nom: 'notes', source: 'notes.humalis' });
    expect(sys.fichiers.has('LlamaHumalis/Package.swift')).toBe(false);
    expect(sys.fichiers.has('OnnxHumalis/Package.swift')).toBe(false);

    const gguf = genererProjetApple(application(SOURCE_GGUF), { nom: 'notes', source: 'notes.humalis' });
    expect(gguf.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const pkgLlama = gguf.fichiers.get('LlamaHumalis/Package.swift');
    expect(pkgLlama).toBeDefined();
    expect(pkgLlama).toContain(VERSION_LLAMA_CPP);
    expect(pkgLlama).toContain(EMPREINTE_LLAMA_APPLE);
    expect(gguf.fichiers.get('LlamaHumalis/Sources/LlamaHumalis/llama_humalis.cpp')).toContain('llama_sampler_init_grammar');
    expect(gguf.fichiers.get('Notes.xcodeproj/project.pbxproj')).toContain('LlamaHumalis');
    expect(gguf.fichiers.has('OnnxHumalis/Package.swift')).toBe(false);
    const swiftGguf = gguf.fichiers.get('Notes/Humalis/IaAppareil.swift')!;
    expect(swiftGguf).toContain('import LlamaHumalis');
    expect(swiftGguf).toContain('MoteurLlamaAppleHumalis');
    expect(swiftGguf).toContain('grammairesGbnf');

    const onnx = genererProjetApple(application(SOURCE_ONNX), { nom: 'notes', source: 'notes.humalis' });
    expect(onnx.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const pkgOnnx = onnx.fichiers.get('OnnxHumalis/Package.swift');
    expect(pkgOnnx).toBeDefined();
    expect(pkgOnnx).toContain(VERSION_ONNX_RUNTIME);
    expect(pkgOnnx).toContain(EMPREINTE_ONNX_APPLE);
    expect(onnx.fichiers.get('OnnxHumalis/Sources/OnnxHumalis/onnx_humalis.c')).toContain('OrtSessionOptionsAppendExecutionProvider_CoreML');
    expect(onnx.fichiers.get('Notes.xcodeproj/project.pbxproj')).toContain('OnnxHumalis');
    expect(onnx.fichiers.has('LlamaHumalis/Package.swift')).toBe(false);
    const swiftOnnx = onnx.fichiers.get('Notes/Humalis/IaAppareil.swift')!;
    expect(swiftOnnx).toContain('MoteurOnnxAppleHumalis');
  });

  it('Android : ML Kit activé par défaut si modèle système ; llama.cpp JNI seulement si .gguf ; ONNX Runtime Maven seulement si .onnx', () => {
    // 1. Modèle système : ML Kit par défaut (plus d'option -Phumalis.mlkit.genai), pas de llama ni ONNX
    const sys = genererProjetAndroid(application(SOURCE_SYSTEME), { nom: 'notes', source: 'notes.humalis' });
    const gradleSys = sys.fichiers.get('app/build.gradle.kts')!;
    expect(gradleSys).toContain('implementation("com.google.mlkit:genai-prompt:1.0.0")');
    expect(gradleSys).not.toContain('humalis.mlkit.genai');
    expect(gradleSys).not.toContain('onnxruntime-android');
    expect(sys.fichiers.has('app/src/main/cpp/CMakeLists.txt')).toBe(false);
    const ktSys = [...sys.fichiers.entries()].find(([k]) => k.endsWith('IaAppareil.kt'))![1];
    expect(ktSys).toContain('import com.google.mlkit.genai.prompt.Generation');
    expect(ktSys).toContain('FeatureStatus.AVAILABLE');
    expect(ktSys).toContain('generateContentStream');

    // 2. Modèle GGUF : CMake + JNI llama.cpp b10400, sans ML Kit ni ONNX
    const gguf = genererProjetAndroid(application(SOURCE_GGUF), { nom: 'notes', source: 'notes.humalis' });
    const gradleGguf = gguf.fichiers.get('app/build.gradle.kts')!;
    expect(gradleGguf).toContain('externalNativeBuild');
    expect(gradleGguf).not.toContain('genai-prompt');
    expect(gradleGguf).not.toContain('onnxruntime-android');
    const cmakeGguf = gguf.fichiers.get('app/src/main/cpp/CMakeLists.txt')!;
    expect(cmakeGguf).toContain('llama_humalis');
    expect(cmakeGguf).toContain(VERSION_LLAMA_CPP);
    expect(gguf.fichiers.get('app/src/main/cpp/llama_humalis_jni.cpp')).toContain('JNI_OnLoad');
    const ktGguf = [...gguf.fichiers.entries()].find(([k]) => k.endsWith('IaAppareil.kt'))![1];
    expect(ktGguf).toContain('MoteurLlamaAndroidHumalis');
    expect(ktGguf).toContain('System.loadLibrary("llama_humalis")');
    expect(ktGguf).toContain('nativeLibraryDir');
    expect(ktGguf).toContain('grammairesGbnf');

    // 3. Modèle ONNX : onnxruntime-android 1.32.0 (MIT + SHA-256), sans ML Kit ni llama
    const onnx = genererProjetAndroid(application(SOURCE_ONNX), { nom: 'notes', source: 'notes.humalis' });
    const gradleOnnx = onnx.fichiers.get('app/build.gradle.kts')!;
    expect(gradleOnnx).toContain(`implementation("com.microsoft.onnxruntime:onnxruntime-android:${VERSION_ONNX_RUNTIME}")`);
    expect(gradleOnnx).toContain(EMPREINTE_ONNX_ANDROID);
    expect(gradleOnnx).not.toContain('genai-prompt');
    expect(onnx.fichiers.has('app/src/main/cpp/CMakeLists.txt')).toBe(false);
    const ktOnnx = [...onnx.fichiers.entries()].find(([k]) => k.endsWith('IaAppareil.kt'))![1];
    expect(ktOnnx).toContain('MoteurOnnxAndroidHumalis');
    expect(ktOnnx).toContain('ai.onnxruntime.OrtEnvironment');
  });
});

/**
 * Finitions du 11 déc. : l'essai réel avec les modèles du SSD (bge-m3, garde d'injection) a montré que le chemin ONNX
 * envoyait des balises de donnée au modèle et rendait l'erreur brute d'ONNX Runtime (« input 'attention_mask' is
 * missing »). Le contrat est maintenant écrit et vérifié avant de lancer le modèle : un seul texte en entrée, un texte
 * en sortie (un classeur de messages, par exemple) ; le reste est refusé en français.
 */
const CONTRAT = "Sur l'appareil, Humalis lance un modèle .onnx qui reçoit un seul texte et rend un texte";
const SOURCE_ONNX_DONNEE = `ia "classeur" sur l'appareil avec le modele "modeles/classif.onnx"

page "notes" :
    titre "Notes"
    variable resultat = ""
    texte resultat
    champ "message"
    bouton "Classer"
    quand l'utilisateur clique sur "Classer" :
        demander a ia "classeur" "Message : {resultat}" dans resultat
`;

describe('ONNX sur l’appareil — le texte tel quel, et le contrat vérifié avant de lancer le modèle', () => {
  it('web : le texte sans balises de donnée, refus en français d’un modèle à jetons ou qui ne rend pas de texte', () => {
    const js = genererProjetMoteur(application(SOURCE_ONNX_DONNEE), { nom: 'notes', source: 'notes.humalis' }).get('src/humalis/ia-appareil.js')!;
    expect(js).toContain("await executerOnnx(def.modele, texteDeLaQuestion(question), emettre)");
    expect(js).toContain('session.inputMetadata');
    expect(js).toContain(CONTRAT);
    expect(js).toContain("au lieu d'un seul texte");
    // Un programme sans modèle .onnx n'emporte pas ces aides.
    const sys = genererProjetMoteur(application(SOURCE_SYSTEME), { nom: 'notes', source: 'notes.humalis' });
    expect(sys.get('src/humalis/ia-appareil.js')!).not.toContain('CONTRAT_ONNX');
  });

  it('Apple, Android et Windows : le moteur ONNX reçoit le texte tel quel, sans consigne', () => {
    const app = application(SOURCE_ONNX_DONNEE);
    const swift = genererProjetApple(app, { nom: 'notes', source: 'notes.humalis' }).fichiers.get('Notes/Humalis/IaAppareil.swift')!;
    expect(swift).toContain('invite: texteDeLaQuestion(question), consigne: nil');
    expect(swift).toContain('let complet = invite');
    const kt = [...genererProjetAndroid(app, { nom: 'notes', source: 'notes.humalis' }).fichiers.entries()].find(([k]) => k.endsWith('IaAppareil.kt'))![1];
    expect(kt).toContain('moteur.executer(fichier, texteDeLaQuestion(question), null, null, null, emettre)');
    expect(kt).toContain('OnnxJavaType.STRING');
    expect(kt).toContain(CONTRAT);
    const cs = genererProjetWindows(app, { nom: 'notes', source: 'notes.humalis' }).fichiers.get('Humalis/IaAppareil.cs')!;
    expect(cs).toContain('MoteurOnnx.Executer(fichierOnnx, TexteDeLaQuestion(question), null, null, null, Emettre)');
    expect(cs).toContain('var entree = invite;');
    expect(ONNX_HUMALIS_C).toContain('SessionGetInputTypeInfo');
    expect(ONNX_HUMALIS_C).toContain(CONTRAT);
  });

  // La couche C commune (Apple et Windows) compilée et lancée pour de vrai sur macOS, contre la bibliothèque officielle
  // d'ONNX Runtime prise dans le paquet déjà vérifié par son empreinte (cache de Humalis), avec les modèles de référence
  // de tests/donnees/onnx (fabriquer.py).
  const cache = process.env.HUMALIS_CACHE ?? join(homedir(), 'Library', 'Caches', 'humalis');
  const paquet = join(cache, 'onnxruntime', `microsoft.ml.onnxruntime.${VERSION_ONNX_RUNTIME}.nupkg`);
  const possible = process.platform === 'darwin' && process.arch === 'arm64' && existsSync(paquet) && spawnSync('clang', ['--version']).status === 0;
  it.skipIf(!possible)('macOS : la couche C rend le texte d’un vrai modèle et refuse un modèle à jetons ou qui ne rend pas de texte', () => {
    const d = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'onnx-c-'));
    try {
      execFileSync('unzip', ['-q', '-o', paquet, 'build/native/include/*', 'runtimes/osx-arm64/native/libonnxruntime.dylib', '-d', join(d, 'x')]);
      mkdirSync(join(d, 'include', 'onnxruntime'), { recursive: true });
      mkdirSync(join(d, 'lib'));
      for (const h of readdirSync(join(d, 'x', 'build', 'native', 'include'))) copyFileSync(join(d, 'x', 'build', 'native', 'include', h), join(d, 'include', 'onnxruntime', h));
      copyFileSync(join(d, 'x', 'runtimes', 'osx-arm64', 'native', 'libonnxruntime.dylib'), join(d, 'lib', 'libonnxruntime.dylib'));
      symlinkSync('libonnxruntime.dylib', join(d, 'lib', 'libonnxruntime.1.dylib'));
      writeFileSync(join(d, 'onnx_humalis.c'), ONNX_HUMALIS_C);
      writeFileSync(join(d, 'onnx_humalis.h'), ONNX_HUMALIS_H);
      writeFileSync(join(d, 'essai.c'), `#include <stdio.h>
#include "onnx_humalis.h"
int main(int argc, char **argv) {
    if (argc < 3) return 2;
    char sortie[4096] = "", erreur[1024] = "";
    int rc = humalis_onnx_executer(argv[1], argv[2], sortie, sizeof sortie, erreur, sizeof erreur);
    printf("%s", rc == 0 ? sortie : erreur);
    return rc == 0 ? 0 : 1;
}
`);
      execFileSync('clang', ['-std=c11', '-Wall', '-Wextra', '-Werror', '-I', join(d, 'include'), '-I', d, join(d, 'onnx_humalis.c'), join(d, 'essai.c'),
        '-L', join(d, 'lib'), '-lonnxruntime', `-Wl,-rpath,${join(d, 'lib')}`, '-o', join(d, 'essai')]);
      const lancer = (modele: string) => spawnSync(join(d, 'essai'), [join(__dirname, 'donnees', 'onnx', modele), 'Bonjour à toi'], { encoding: 'utf8' });
      const texte = lancer('texte-vers-texte.onnx');
      expect(texte.status).toBe(0);
      expect(texte.stdout).toBe('BONJOUR À TOI');
      const jetons = lancer('jetons.onnx');
      expect(jetons.status).not.toBe(0);
      expect(jetons.stdout).toBe(`Ce modèle ONNX attend « input_ids », « attention_mask » au lieu d'un seul texte (un modèle qui attend des jetons a besoin d'un tokeniseur, que Humalis ne fournit pas). ${CONTRAT} (un classeur de messages, par exemple) ; pour un modèle de langue, prenez un fichier .gguf.`);
      const nombres = lancer('texte-vers-nombres.onnx');
      expect(nombres.status).not.toBe(0);
      expect(nombres.stdout).toContain('Ce modèle ONNX ne rend pas de texte (sa première sortie « forme » n\'est pas un texte).');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 120_000);

  // La même couche C dans le simulateur iOS, contre la tranche simulateur du XCFramework officiel (lancé avec
  // HUMALIS_ESSAI_IOS=<nom du simulateur>, déjà démarré). Sur iOS, StringNormalizer sans locale écrite dans le modèle
  // échoue (ONNX Runtime cherche « en-US.UTF-8 ») : le message est traduit et dit quoi changer.
  const simulateur = process.env.HUMALIS_ESSAI_IOS;
  it.skipIf(!possible || !simulateur)('simulateur iOS : la couche C rend le texte, refuse les modèles hors contrat et explique la locale', () => {
    const d = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'onnx-ios-'));
    try {
      execFileSync('unzip', ['-q', '-o', paquet, 'runtimes/ios/native/onnxruntime.xcframework.zip', '-d', join(d, 'x')]);
      execFileSync('unzip', ['-q', '-o', join(d, 'x', 'runtimes', 'ios', 'native', 'onnxruntime.xcframework.zip'), '-d', d]);
      writeFileSync(join(d, 'onnx_humalis.c'), ONNX_HUMALIS_C);
      writeFileSync(join(d, 'onnx_humalis.h'), ONNX_HUMALIS_H);
      writeFileSync(join(d, 'essai.c'), `#include <stdio.h>
#include "onnx_humalis.h"
int main(int argc, char **argv) {
    if (argc < 3) return 2;
    char sortie[4096] = "", erreur[1024] = "";
    int rc = humalis_onnx_executer(argv[1], argv[2], sortie, sizeof sortie, erreur, sizeof erreur);
    printf("%s", rc == 0 ? sortie : erreur);
    return rc == 0 ? 0 : 1;
}
`);
      const sdk = execFileSync('xcrun', ['--sdk', 'iphonesimulator', '--show-sdk-path'], { encoding: 'utf8' }).trim();
      execFileSync('xcrun', ['clang', '-target', 'arm64-apple-ios18.0-simulator', '-isysroot', sdk, '-F', join(d, 'onnxruntime.xcframework', 'ios-arm64_x86_64-simulator'), '-I', d,
        join(d, 'onnx_humalis.c'), join(d, 'essai.c'), '-framework', 'onnxruntime', '-framework', 'CoreML', '-framework', 'Network', '-framework', 'Foundation', '-framework', 'UIKit',
        '-lz', '-lsqlite3', '-lc++', '-o', join(d, 'essai')]);
      const lancer = (modele: string) => spawnSync('xcrun', ['simctl', 'spawn', simulateur!, join(d, 'essai'), join(__dirname, 'donnees', 'onnx', modele), 'Bonjour à toi'], { encoding: 'utf8' });
      expect(lancer('texte-vers-texte.onnx').stdout).toBe('BONJOUR À TOI');
      expect(lancer('sans-locale.onnx').stdout).toContain('Ce modèle ONNX normalise le texte sans préciser sa langue');
      expect(lancer('jetons.onnx').stdout).toContain('Ce modèle ONNX attend « input_ids », « attention_mask » au lieu d\'un seul texte');
      expect(lancer('texte-vers-nombres.onnx').stdout).toContain('Ce modèle ONNX ne rend pas de texte');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 300_000);
});
