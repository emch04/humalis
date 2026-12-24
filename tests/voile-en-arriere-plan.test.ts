import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

/** L'image que le système garde de l'écran, pour montrer les applications ouvertes, ne montre pas la page d'une personne connectée. */
const AVEC = programme('source "s" :', '>adresse "https://api.exemple.fr"', '>session astratra', '', 'page "accueil" :', '>titre "A"', '>si utilisateur est connecte :', '>>texte "Bonjour"');
const SANS = programme('page "accueil" :', '>titre "A"');
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const apple = (s: string) => genererProjetApple(compiler(s).application!, options).fichiers as Map<string, unknown>;
const android = (s: string) => genererProjetAndroid(compiler(s).application!, options).fichiers as Map<string, unknown>;
const lire = (f: Map<string, unknown>, fin: string) => String([...f].find(([n]) => n.endsWith(fin))?.[1] ?? '');

describe('l’application se couvre quand elle passe derrière', () => {
  it('iPhone et iPad : une fenêtre par-dessus tout, posée au lancement ; rien sur Mac, rien sans connexion', () => {
    expect(lire(apple(AVEC), 'EssaiApp.swift')).toContain('VoileSessionHumalis.installer()');
    const voile = lire(apple(AVEC), 'Voile.swift');
    expect(voile).toMatch(/willDeactivateNotification, UIScene\.didEnterBackgroundNotification/);
    expect(voile).toMatch(/#else\s+static func installer\(\) \{\}\s+#endif/);
    expect([...apple(SANS).values()].join('\n')).not.toContain('VoileSessionHumalis');
  });
  it('Android : pas d’image parmi les applications récentes ; une capture d’écran de la personne marche toujours', () => {
    const m = lire(android(AVEC), 'MainActivity.kt');
    expect(m).toContain('SDK_INT >= 33) setRecentsScreenshotEnabled(false)');
    // Posé en partant, retiré en revenant, jamais à l'ouverture.
    expect(m).toMatch(/override fun onPause\(\) \{\s+if \(android\.os\.Build\.VERSION\.SDK_INT < 33\) window\.addFlags\([^\n]*FLAG_SECURE\)/);
    expect(m).toMatch(/override fun onResume\(\) \{\s+super\.onResume\(\)\s+if \(android\.os\.Build\.VERSION\.SDK_INT < 33\) window\.clearFlags\([^\n]*FLAG_SECURE\)/);
    expect(m.match(/FLAG_SECURE/g)).toHaveLength(2);
    expect(lire(android(SANS), 'MainActivity.kt')).not.toMatch(/FLAG_SECURE|setRecentsScreenshotEnabled/);
  });
  it.skipIf(process.platform !== 'darwin' || spawnSync('xcrun', ['-sdk', 'iphoneos', '--show-sdk-path']).status !== 0)('le Swift se vérifie, iPhone et Mac', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-voile-'));
    try {
      const sources: string[] = [];
      for (const [n, t] of apple(AVEC)) if (n.endsWith('.swift')) { const f = join(d, `${sources.length}-${basename(n)}`); writeFileSync(f, String(t)); sources.push(f); }
      for (const [sdk, cible] of [['iphoneos', 'arm64-apple-ios17.0'], ['macosx', 'arm64-apple-macosx14.0']]) {
        const r = spawnSync('xcrun', ['-sdk', sdk!, 'swiftc', '-typecheck', '-swift-version', '6', '-parse-as-library', '-target', cible!, '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 200_000 });
        expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
      }
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 420_000);
  it.skipIf(manqueCompose() !== null)('le Kotlin se compile contre le vrai Android', () => { expect(compilerCompose(android(AVEC))).toEqual([]); }, 300_000);
});
