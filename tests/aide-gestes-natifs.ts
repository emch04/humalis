import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift } from './aide-serveur-natif.js';

export function dessins(corps: string, css: string) {
  const { application, diagnostics } = compiler('utiliser style "./e.css"\npage "accueil" en pleine fenetre dessinee pour 900 par 700 :\n    titre "A"\n' + corps + '\n');
  expect(diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  const options = { nom: 'Essai', source: 'a.humalis', identifiant: 'fr.essai.a', fichiersStyle: new Map([['./e.css', css]]) };
  return [genererProjetApple, genererProjetAndroid, genererProjetWindows].map(g => {
    const fichiers = g(application!, options as never).fichiers as Map<string, unknown>;
    const texte = [...fichiers.values()].filter(t => typeof t === 'string').join('\n').replaceAll('""', '"').replaceAll('\\"', '"');
    return { fichiers, texte };
  });
}

export function verifierDessin(cibles: ReturnType<typeof dessins>) {
  for (const sdk of ['macosx', 'iphoneos']) it.skipIf(!avecSwift)('Swift accepte les vues sur ' + sdk, () => {
    const d = mkdtempSync(join(tmpdir(), 'gestes-'));
    const sources = [...cibles[0]!.fichiers].flatMap(([n, t]) => {
      if (!/\/(Humalis|Pages)\/\w+\.swift$/.test(n)) return [];
      const f = join(d, basename(n));
      writeFileSync(f, String(t));
      return [f];
    });
    expect(sources.length).toBeGreaterThan(1);
    const chemin = (option: string) => spawnSync('xcrun', ['--sdk', sdk, option], { encoding: 'utf8' }).stdout.trim();
    const plateforme = chemin('--show-sdk-platform-path');
    const serveur = join(plateforme, 'Developer/usr/lib/swift/host/libSwiftInProcPluginServer.dylib');
    const extensions = existsSync(serveur) ? [ '-Xfrontend', '-in-process-plugin-server-path', '-Xfrontend', serveur, ...['Observation', 'SwiftUI', 'Foundation', 'Swift'].flatMap(n => ['-Xfrontend', '-load-plugin-library', '-Xfrontend', join(serveur, '..', 'plugins', 'lib' + n + 'Macros.dylib')])] : [];
    const cible = sdk === 'iphoneos' ? ['-sdk', chemin('--show-sdk-path'), '-target', 'arm64-apple-ios18.0'] : [];
    const r = spawnSync('swiftc', ['-typecheck', ...cible, ...extensions, '-module-cache-path', join(tmpdir(), 'cache-swift-gestes'), '-swift-version', '6', ...sources], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter(l => l.includes('error:')).slice(0, 10).join('\n')).toBe(0);
  }, 320_000);
  it.skipIf(manqueCompose() !== null)('Compose accepte les vues', () => {
    expect(compilerCompose(cibles[1]!.fichiers)).toEqual([]);
  }, 600_000);
}
