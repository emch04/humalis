/**
 * Les plateformes d'une bibliothèque native d'Apple (`.xcframework`) que Humalis construit : un vrai iPhone ou iPad, le
 * simulateur, et le Mac. Sans la première, l'application se lance dans le simulateur mais ne se construit ni pour un appareil,
 * ni pour l'App Store.
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export type TrancheApple = 'iphoneos' | 'iphonesimulator' | 'macos';
export const TRANCHES_APPLE: readonly TrancheApple[] = ['iphoneos', 'iphonesimulator', 'macos'];

const DOSSIERS: Record<TrancheApple, string> = { iphoneos: 'ios-arm64', iphonesimulator: 'ios-arm64-simulator', macos: 'macos-arm64' };
const CIBLES: Record<TrancheApple, string> = { iphoneos: 'arm64-apple-ios17.0', iphonesimulator: 'arm64-apple-ios17.0-simulator', macos: 'arm64-apple-macos14.0' };

/** Vrai si ce `.xcframework` contient toutes ces plateformes (un ancien, gardé dans le cache, peut n'en avoir que deux). */
export const contientTranches = (xcframework: string, tranches: readonly TrancheApple[] = TRANCHES_APPLE): boolean =>
  existsSync(join(xcframework, 'Info.plist')) && tranches.every((t) => existsSync(join(xcframework, DOSSIERS[t])));

/** Les réglages de CMake pour construire une bibliothèque C++ vers cette plateforme. */
export function cmakePourTranche(tranche: TrancheApple): string[] {
  if (tranche === 'macos') return ['-DCMAKE_OSX_ARCHITECTURES=arm64', '-DCMAKE_OSX_DEPLOYMENT_TARGET=14.0'];
  const sdk = execFileSync('xcrun', ['--sdk', tranche, '--show-sdk-path'], { encoding: 'utf8' }).trim();
  return [
    '-DCMAKE_SYSTEM_NAME=iOS', '-DCMAKE_SYSTEM_PROCESSOR=arm64', '-DCMAKE_OSX_ARCHITECTURES=arm64', `-DCMAKE_OSX_SYSROOT=${sdk}`, '-DCMAKE_OSX_DEPLOYMENT_TARGET=17.0',
    ...(tranche === 'iphonesimulator' ? [`-DCMAKE_C_FLAGS=-target ${CIBLES[tranche]}`, `-DCMAKE_CXX_FLAGS=-target ${CIBLES[tranche]}`] : []),
  ];
}
