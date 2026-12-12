import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetUnreal } from '../../src/cibles/unreal/projet.js';

const COMPILATEUR_CPP = existsSync('/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang++')
  ? '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang++'
  : process.env.CXX || 'c++';
const COMPILATEUR_C = existsSync('/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang')
  ? '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr/bin/clang'
  : process.env.CC || 'cc';
const SDK_MAC = '/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk';
const FAUX_UNREAL_H = new URL('./faux-unreal.h', import.meta.url).pathname;

const ENTETES_FAUX = [
  'CoreMinimal.h',
  'HumalisSauvegarde.generated.h',
  'HumalisModeDeJeu.generated.h',
  'HumalisVehicule.generated.h',
  'HumalisInterface.generated.h',
  'HumalisJeu.generated.h',
  'ChaosVehicleWheel.h',
  'ChaosWheeledVehicleMovementComponent.h',
  'EngineUtils.h',
  'EnhancedInputSubsystems.h',
  'EnhancedPlayerInput.h',
  'InputAction.h',
  'InputCoreTypes.h',
  'InputMappingContext.h',
  'LevelSequence.h',
  'LevelSequenceActor.h',
  'LevelSequencePlayer.h',
  'IWebSocket.h',
  'WebSocketsModule.h',
  'Animation/AnimSequence.h',
  'AssetRegistry/AssetRegistryModule.h',
  'Blueprint/UserWidget.h',
  'Blueprint/WidgetTree.h',
  'Camera/CameraComponent.h',
  'CineCameraActor.h',
  'CineCameraComponent.h',
  'Components/AudioComponent.h',
  'Components/BoxComponent.h',
  'Components/Button.h',
  'Components/CanvasPanel.h',
  'Components/CanvasPanelSlot.h',
  'Components/CapsuleComponent.h',
  'Components/DirectionalLightComponent.h',
  'Components/EditableTextBox.h',
  'Components/ExponentialHeightFogComponent.h',
  'Components/PointLightComponent.h',
  'Components/ProgressBar.h',
  'Components/SkeletalMeshComponent.h',
  'Components/SkyLightComponent.h',
  'Components/SphereComponent.h',
  'Components/StaticMeshComponent.h',
  'Components/TextBlock.h',
  'Components/VerticalBox.h',
  'Components/VerticalBoxSlot.h',
  'Components/VolumetricCloudComponent.h',
  'Containers/BackgroundableTicker.h',
  'Containers/Ticker.h',
  'Engine/DirectionalLight.h',
  'Engine/Engine.h',
  'Engine/ExponentialHeightFog.h',
  'Engine/GameViewportClient.h',
  'Engine/LocalPlayer.h',
  'Engine/OverlapResult.h',
  'Engine/PointLight.h',
  'Engine/SkeletalMesh.h',
  'Engine/StaticMesh.h',
  'Engine/StaticMeshActor.h',
  'Engine/World.h',
  'GameFramework/Actor.h',
  'GameFramework/Character.h',
  'GameFramework/CharacterMovementComponent.h',
  'GameFramework/GameModeBase.h',
  'GameFramework/Pawn.h',
  'GameFramework/PlayerController.h',
  'GameFramework/SaveGame.h',
  'GameFramework/WorldSettings.h',
  'HAL/FileManager.h',
  'HAL/IConsoleManager.h',
  'HAL/PlatformProcess.h',
  'HAL/PlatformTime.h',
  'Kismet/GameplayStatics.h',
  'Kismet/KismetSystemLibrary.h',
  'Materials/MaterialInstanceDynamic.h',
  'Materials/MaterialInterface.h',
  'Misc/CommandLine.h',
  'Misc/FileHelper.h',
  'Misc/Parse.h',
  'Misc/Paths.h',
  'Modules/ModuleManager.h',
  'PhysicalMaterials/PhysicalMaterial.h',
  'Sound/SoundAttenuation.h',
  'Sound/SoundBase.h',
  'Sound/SoundWave.h',
  'Styling/CoreStyle.h',
];

function envCompilation(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  if (process.platform === 'darwin' && existsSync(SDK_MAC) && !env.SDKROOT) env.SDKROOT = SDK_MAC;
  return env;
}

export function propreStderr(s: string): string {
  return s.split('\n').filter((l) => !/xcrun_db|couldn't create cache file/.test(l)).join('\n').trim();
}

export function compilerEtJouerMoteurUnreal(
  sourceHumalis: string,
  piloteCpp: string,
  options: { nom?: string; serveur?: string; shipping?: boolean; sanitizers?: boolean; fichiers3d?: Map<string, string>; medias?: Map<string, { octets: number; genre: 'audio' | 'image'; contenu: string }> } = {},
) {
  const nom = options.nom ?? 'essai';
  const r = compiler(sourceHumalis);
  const erreursAnalyse = r.diagnostics.filter((d) => d.gravite === 'erreur');
  if (erreursAnalyse.length > 0) throw new Error(`Erreurs Humalis: ${erreursAnalyse.map((d) => `${d.ligne}: ${d.message}`).join('\n')}`);
  const { fichiers, diagnostics } = genererProjetUnreal(r.application!, {
    nom,
    source: `${nom}.humalis`,
    ...(options.serveur !== undefined ? { serveur: options.serveur } : {}),
    ...(options.fichiers3d ? { fichiers3d: options.fichiers3d } : {}),
    ...(options.medias ? { medias: options.medias as never } : {}),
  });
  const erreursGen = diagnostics.filter((d) => d.gravite === 'erreur');
  if (erreursGen.length > 0) throw new Error(`Erreurs Unreal: ${erreursGen.map((d) => `${d.ligne}: ${d.message}`).join('\n')}`);

  const module = [...fichiers.keys()].find((k) => k.endsWith('.Build.cs'))!.split('/')[1]!;
  const dossier = mkdtempSync(join(tmpdir(), `humalis-r410-ue-${nom}-`));
  try {
    const srcDir = join(dossier, 'src');
    const fauxDir = join(dossier, 'faux');
    const runDir = join(dossier, 'run');
    mkdirSync(srcDir, { recursive: true });
    mkdirSync(fauxDir, { recursive: true });
    mkdirSync(runDir, { recursive: true });

    for (const [chemin, contenu] of fichiers) {
      if (!chemin.startsWith(`Source/${module}/`)) continue;
      const rel = chemin.slice(`Source/${module}/`.length);
      const dest = join(srcDir, rel);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, contenu, 'utf8');
    }
    for (const h of ENTETES_FAUX) {
      const dest = join(fauxDir, h);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, `#pragma once\n#include "${FAUX_UNREAL_H}"\n`, 'utf8');
    }
    writeFileSync(join(srcDir, 'Pilote.cpp'), piloteCpp, 'utf8');

    const sanitizers = options.sanitizers !== false;
    const flagsCommuns = ['-O1', '-g', '-fno-omit-frame-pointer', '-ffp-contract=off', ...(sanitizers ? ['-fsanitize=address,undefined', '-fno-sanitize-recover=all'] : [])];
    const flagsCpp = ['-std=c++20', ...flagsCommuns, ...(options.shipping ? ['-DUE_BUILD_SHIPPING=1'] : ['-DUE_BUILD_SHIPPING=0']), '-I', srcDir, '-I', fauxDir];
    const env = envCompilation();

    const objets: string[] = [];
    for (const f of readdirSync(join(srcDir, 'Maths')).filter((n) => n.endsWith('.c'))) {
      const o = join(dossier, `${f}.o`);
      const m = spawnSync(COMPILATEUR_C, ['-std=c11', ...flagsCommuns, '-c', join(srcDir, 'Maths', f), '-o', o], { env, encoding: 'utf8' });
      if (m.status !== 0) throw new Error(`Échec C (${f}): ${propreStderr(m.stderr)}`);
      objets.push(o);
    }
    const cpps = readdirSync(srcDir).filter((n) => n.endsWith('.cpp') && n !== `${module}.cpp`);
    for (const f of cpps) {
      const o = join(dossier, `${f}.o`);
      const c = spawnSync(COMPILATEUR_CPP, [...flagsCpp, '-Wall', '-Wextra', '-Wno-unused-parameter', '-c', join(srcDir, f), '-o', o], { env, encoding: 'utf8' });
      if (c.status !== 0) throw new Error(`Échec C++ (${f}): ${propreStderr(c.stderr)}`);
      objets.push(o);
    }
    const binaire = join(dossier, 'pilote');
    const link = spawnSync(COMPILATEUR_CPP, [...flagsCpp, '-o', binaire, ...objets], { env, encoding: 'utf8' });
    if (link.status !== 0) throw new Error(`Échec édition de liens: ${propreStderr(link.stderr)}`);

    const ex = spawnSync(binaire, [], {
      cwd: runDir,
      encoding: 'utf8',
      timeout: 30_000,
      env: { ...env, HUMALIS_SAVED_DIR: join(runDir, 'saved'), ASAN_OPTIONS: 'detect_leaks=0' },
    });
    return { code: ex.status, signal: ex.signal, stdout: ex.stdout, stderr: ex.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}
