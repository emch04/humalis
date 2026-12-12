/**
 * Essais de l'étape S7 (point 4) : cibles Apple (framework officiel OpenCV 5.1.0),
 * Android (SDK Android officiel OpenCV 5.1.0 + pont JNI) et Windows (enveloppe C
 * humalis-vision.dll appelée par P/Invoke depuis C#, sans OpenCvSharp).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { EMPREINTE_OPENCV_ANDROID, EMPREINTE_SOURCES_OPENCV, VERSION_OPENCV, dossierCacheHumalis } from '../src/cibles/commun/vision-natif.js';
import { contientTranches } from '../src/cibles/commun/xcframework-apple.js';

const SOURCE_PAGE_VISION = `page "atelier" :
    titre "Vision S7"
    variable cliche = rien
    variable resume = ""
    texte resume
    bouton "Analyser"
    quand l'utilisateur clique sur "Analyser" :
        photo dans cliche
        variable gris = niveaux de gris de cliche
        variable petite = gris redimensionnee a 160 par 120
        variable douce = flou de petite de 5 pixels
        variable contours = bords de douce
        variable p = pixel de cliche a 10, 10
        variable taches_rouges = taches de couleur rouge dans cliche
        variable taches_hex = taches de couleur "#d03030" a 20 pres dans cliche
        variable cible = la plus grande de taches_rouges
        variable segs = lignes dans contours
        variable qrs = codes qr dans cliche
        variable tags = marqueurs dans cliche
        variable objs = objets dans cliche avec le modele "modeles/yolo.onnx"
        variable flux = mouvement entre cliche et gris
        variable photos = [cliche]
        etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage
        changer resume par "{petite.largeur}x{petite.hauteur} p={p.rouge} t={nombre de taches_hex} s={cible.surface} l={nombre de segs} q={nombre de qrs} m={nombre de tags} o={nombre de objs} f={flux.x} e={etalonnage.fx}"
        enregistrer contours dans "sortie/bords.png"
`;

const SWIFTC = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/swiftc';
const CLANGXX = '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang++';
const IPHONEOS_SDK = '/Applications/Xcode.app/Contents/Developer/Platforms/iPhoneOS.platform/Developer/SDKs/iPhoneOS.sdk';
const OPENCV_APPLE = join(dossierCacheHumalis(), 'opencv', `apple-xcframework-${VERSION_OPENCV}`, 'opencv2.xcframework');

describe('Vision S7 — cibles natives (Apple, Android, Windows)', () => {
  it('produit le projet Apple avec Humalis/Vision.swift et le paquet VisionHumalis (OpenCV 5.1.0)', () => {
    const res = compiler(SOURCE_PAGE_VISION);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetApple(res.application!, { nom: 'atelier', source: 'atelier.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const visionSwift = [...fichiers.entries()].find(([k]) => k.endsWith('/Humalis/Vision.swift'))?.[1];
    expect(visionSwift).toBeDefined();
    expect(visionSwift).toContain('struct ImageVisionHumalis');
    expect(visionSwift).toContain('hv_decoder');
    expect(visionSwift).toContain('hv_taches');
    expect(visionSwift).toContain('hv_codes_qr');
    expect(visionSwift).toContain('hv_etalonner_camera');
    expect(visionSwift).toContain('hv_marqueurs');
    expect(visionSwift).toContain('hv_objets');
    expect(visionSwift).toContain('hv_mouvement');
    expect(visionSwift).toContain('func plusGrandeDeHumalis');

    const pkg = fichiers.get('VisionHumalis/Package.swift');
    expect(pkg).toBeDefined();
    expect(pkg).toContain(VERSION_OPENCV);
    expect(pkg).toContain(EMPREINTE_SOURCES_OPENCV);
    // « .iOS(.v17.0) » ne se lit pas : Xcode refusait le paquet, donc toute application qui emploie la vision.
    expect(pkg).toMatch(/platforms: \[\.iOS\("\d+\.\d+"\), \.macOS\("\d+\.\d+"\)\]/);
    expect(pkg).toContain('CVisionHumalis');
    expect(fichiers.has('VisionHumalis/Sources/CVisionHumalis/include/humalis-vision.h')).toBe(true);
    expect(fichiers.has('VisionHumalis/Sources/CVisionHumalis/humalis-vision.cpp')).toBe(true);

    const pbx = [...fichiers.entries()].find(([k]) => k.endsWith('project.pbxproj'))?.[1] ?? '';
    expect(pbx).toContain('VisionHumalis');

    // Vérifie la syntaxe Swift avec le vrai compilateur swiftc s'il est installé.
    if (existsSync(SWIFTC)) {
      const dir = mkdtempSync(join(tmpdir(), 'humalis-vision-apple-'));
      try {
        const swiftFiles: string[] = [];
        for (const [chemin, contenu] of fichiers) {
          if (!chemin.endsWith('.swift') || chemin.startsWith('VisionHumalis/')) continue;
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

    // Le vrai paquet Swift, lu par Swift lui-même (un manifeste faux arrête Xcode avant la première ligne).
    if (existsSync(SWIFTC)) {
      const dir = mkdtempSync(join(tmpdir(), 'humalis-vision-paquet-'));
      try {
        writeFileSync(join(dir, 'Package.swift'), pkg!);
        const lu = spawnSync('swift', ['package', '--package-path', dir, 'dump-package'], { encoding: 'utf8', timeout: 120_000 });
        expect(lu.status, lu.stderr).toBe(0);
        expect(JSON.parse(lu.stdout).name).toBe('VisionHumalis');
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }

    // Compile et lie humalis-vision.cpp contre le vrai opencv2.xcframework, pour un iPhone, s'il est déjà construit.
    if (existsSync(CLANGXX) && existsSync(IPHONEOS_SDK) && contientTranches(OPENCV_APPLE)) {
      const dir = mkdtempSync(join(tmpdir(), 'humalis-vision-ios-cpp-'));
      try {
        writeFileSync(join(dir, 'humalis-vision.h'), fichiers.get('VisionHumalis/Sources/CVisionHumalis/include/humalis-vision.h')!, 'utf8');
        writeFileSync(join(dir, 'humalis-vision.cpp'), fichiers.get('VisionHumalis/Sources/CVisionHumalis/humalis-vision.cpp')!, 'utf8');
        const tranche = join(OPENCV_APPLE, 'ios-arm64');
        const cadres = [...pkg!.matchAll(/linkedFramework\("(\w+)"\)/g)].flatMap((m) => ['-framework', m[1]!]);
        const comp = spawnSync(CLANGXX, [
          '-std=c++17', '-target', 'arm64-apple-ios17.0', '-isysroot', IPHONEOS_SDK, `-I${join(tranche, 'Headers')}`, `-I${dir}`,
          '-dynamiclib', join(dir, 'humalis-vision.cpp'), join(tranche, 'libopencv2.a'), ...cadres, '-o', join(dir, 'libhumalis-vision.dylib'),
        ], { encoding: 'utf8' });
        if (comp.status !== 0) throw new Error(`compilation pour iPhone contre OpenCV 5.1.0 échouée :\n${comp.stderr}`);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 240_000);

  it('produit le projet Android avec Vision.kt, pont JNI C++ et CMakeLists OpenCV 5.1.0', () => {
    const res = compiler(SOURCE_PAGE_VISION);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetAndroid(res.application!, { nom: 'atelier', source: 'atelier.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const visionKt = [...fichiers.entries()].find(([k]) => k.endsWith('/Vision.kt'))?.[1] ?? '';
    expect(visionKt).toContain('object VisionHumalis');
    expect(visionKt).toContain('System.loadLibrary("vision_humalis")');
    expect(visionKt).toContain('fun visionGrisHumalis');
    expect(visionKt).toContain('fun plusGrandeDeHumalis');

    const cmakeRacine = fichiers.get('app/src/main/cpp/CMakeLists.txt') ?? '';
    expect(cmakeRacine).toContain('add_subdirectory(vision)');

    const cmakeVision = fichiers.get('app/src/main/cpp/vision/CMakeLists.txt') ?? '';
    expect(cmakeVision).toContain(`find_package(OpenCV ${VERSION_OPENCV} REQUIRED COMPONENTS core imgproc objdetect imgcodecs calib video dnn)`);
    expect(cmakeVision).toContain(EMPREINTE_OPENCV_ANDROID);
    expect(fichiers.has('app/src/main/cpp/vision/humalis-vision.h')).toBe(true);
    expect(fichiers.has('app/src/main/cpp/vision/humalis-vision.cpp')).toBe(true);
    const jni = fichiers.get('app/src/main/cpp/vision/pont_jni.cpp') ?? '';
    expect(jni).toContain('VisionHumalis_nativeTaches');
    expect(jni).toContain('VisionHumalis_nativeCodesQr');
    expect(jni).toContain('VisionHumalis_nativeEtalonner');
    expect(jni).toContain('VisionHumalis_nativeMarqueurs');
    expect(jni).toContain('VisionHumalis_nativeObjets');
    expect(jni).toContain('VisionHumalis_nativeMouvement');

    const gradle = fichiers.get('app/build.gradle.kts') ?? '';
    expect(gradle).toContain('externalNativeBuild');
    expect(gradle).toContain('"arm64-v8a", "x86_64"');

    // Compile réellement libvision_humalis.so (arm64-v8a) avec le NDK contre le vrai SDK Android OpenCV 5.1.0 si présents.
    const opencvAndroidSdk = join(dossierCacheHumalis(), 'opencv', `android-${VERSION_OPENCV}`, 'OpenCV-android-sdk');
    const ndk = process.env.ANDROID_NDK_HOME;
    if (ndk && existsSync(join(ndk, 'build/cmake/android.toolchain.cmake')) && existsSync(join(opencvAndroidSdk, 'sdk/native/jni'))) {
      const dir = mkdtempSync(join(tmpdir(), 'humalis-vision-android-ndk-'));
      try {
        for (const nom of ['CMakeLists.txt', 'humalis-vision.h', 'humalis-vision.cpp', 'pont_jni.cpp']) {
          writeFileSync(join(dir, nom), fichiers.get(`app/src/main/cpp/vision/${nom}`)!, 'utf8');
        }
        const env = { ...process.env, OPENCV_ANDROID_SDK: opencvAndroidSdk };
        const cfg = spawnSync('cmake', [
          '-S', dir, '-B', join(dir, 'build'),
          `-DCMAKE_TOOLCHAIN_FILE=${join(ndk, 'build/cmake/android.toolchain.cmake')}`,
          '-DANDROID_ABI=arm64-v8a',
          '-DANDROID_PLATFORM=android-26',
          '-DCMAKE_BUILD_TYPE=Release',
        ], { env, encoding: 'utf8', timeout: 120_000 });
        if (cfg.status !== 0) throw new Error(`cmake Android NDK a échoué :\n${cfg.stderr}\n${cfg.stdout}`);
        const bld = spawnSync('cmake', ['--build', join(dir, 'build'), '-j', '4'], { env, encoding: 'utf8', timeout: 120_000 });
        if (bld.status !== 0) throw new Error(`build Android NDK libvision_humalis.so a échoué :\n${bld.stderr}\n${bld.stdout}`);
        expect(existsSync(join(dir, 'build', 'libvision_humalis.so'))).toBe(true);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    }
  }, 120_000);

  it('produit le projet Windows avec P/Invoke C# vers humalis-vision.dll (sans OpenCvSharp)', () => {
    const sourceWin = `page "atelier" :
    titre "Vision S7"
    variable cliche = rien
    variable resume = ""
    fichier "Choisir une photo" dans cliche accepte images
    texte resume
    bouton "Analyser"
    quand l'utilisateur clique sur "Analyser" :
        variable gris = niveaux de gris de cliche
        variable petite = gris redimensionnee a 160 par 120
        variable douce = flou de petite de 5 pixels
        variable contours = bords de douce
        variable p = pixel de cliche a 10, 10
        variable taches_rouges = taches de couleur rouge dans cliche
        variable taches_hex = taches de couleur "#d03030" a 20 pres dans cliche
        variable cible = la plus grande de taches_rouges
        variable segs = lignes dans contours
        variable qrs = codes qr dans cliche
        variable tags = marqueurs dans cliche
        variable objs = objets dans cliche avec le modele "modeles/yolo.onnx"
        variable flux = mouvement entre cliche et gris
        variable photos = [cliche]
        etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage
        changer resume par "{petite.largeur}x{petite.hauteur} p={p.rouge} t={nombre de taches_hex} s={cible.surface} l={nombre de segs} q={nombre de qrs} m={nombre de tags} o={nombre de objs} f={flux.x} e={etalonnage.fx}"
        enregistrer contours dans "sortie/bords.png"
`;
    const res = compiler(sourceWin);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const { fichiers, diagnostics } = genererProjetWindows(res.application!, { nom: 'atelier', source: 'atelier.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const visionCs = fichiers.get('Humalis/Vision.cs') ?? '';
    expect(visionCs).toContain('DllImport(DLL, CallingConvention = CallingConvention.Cdecl)');
    expect(visionCs).toContain('private const string DLL = "humalis-vision";');
    expect(visionCs).toContain('hv_decoder');
    expect(visionCs).toContain('hv_taches');
    expect(visionCs).toContain('hv_codes_qr');
    expect(visionCs).toContain('hv_etalonner_camera');
    expect(visionCs).toContain('hv_marqueurs');
    expect(visionCs).toContain('hv_objets');
    expect(visionCs).toContain('hv_mouvement');
    expect(visionCs).toContain('public static partial class V');
    expect(visionCs).toContain('VisionEnregistrer');
    expect(visionCs).toContain('VisionEtalonner');
    expect(visionCs).toContain('VisionMarqueurs');
    expect(visionCs).toContain('VisionObjets');
    expect(visionCs).toContain('VisionMouvement');
    expect(visionCs).toContain('PlusGrandeDe');
    expect(visionCs).not.toContain('OpenCvSharp');

    const csproj = [...fichiers.entries()].find(([k]) => k.endsWith('.csproj'))?.[1] ?? '';
    expect(csproj).not.toContain('OpenCvSharp');

    const cmakeWin = fichiers.get('natif/vision/CMakeLists.txt') ?? '';
    expect(cmakeWin).toContain('add_library(humalis-vision SHARED humalis-vision.cpp)');
    expect(cmakeWin).toContain('HUMALIS_VISION_EXPORTS');
    expect(cmakeWin).toContain(`find_package(OpenCV ${VERSION_OPENCV} REQUIRED COMPONENTS core imgproc objdetect imgcodecs calib video dnn)`);
    expect(fichiers.has('natif/vision/humalis-vision.h')).toBe(true);
    expect(fichiers.has('natif/vision/humalis-vision.cpp')).toBe(true);

    const pageCs = [...fichiers.entries()].find(([k]) => k.startsWith('Pages/') && k.endsWith('.cs'))?.[1] ?? '';
    expect(pageCs).toContain('V.VisionGris(');
    expect(pageCs).toContain('V.VisionEnregistrer(');
  });
});
