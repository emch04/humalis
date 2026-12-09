import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { schemaEnGbnf, VERSIONS_IA_APPAREIL } from '../src/cibles/commun/ia-appareil.js';
import {
  EMPREINTE_LLAMA_ANDROID,
  EMPREINTE_LLAMA_APPLE,
  EMPREINTE_ONNX_ANDROID,
  EMPREINTE_ONNX_APPLE,
  VERSION_LLAMA_CPP,
  VERSION_ONNX_RUNTIME,
} from '../src/cibles/commun/ia-natif.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';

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
