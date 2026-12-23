import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

// « -apple-visual-effect: -apple-system-glass-material » : le Liquid Glass du système sur iPhone, iPad et Mac ; ailleurs, le fond écrit à côté.
const SOURCE = 'utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 844 :\n    bouton "Retour" avec style "rond"\n    bloc avec style "barre" :\n        texte "Barre"\n';
const CSS = '.rond { width:44px; height:44px; border-radius:50%; border:1px solid #cccccc; background:#ffffff; -apple-visual-effect:-apple-system-glass-material; }\n.barre { border-radius:31px; background:#ffffff; backdrop-filter:blur(20px); -apple-visual-effect:-apple-system-glass-material-subdued; }';
const produire = (generer: unknown) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const tout = (f: Map<string, string>) => [...f.values()].join('\n');

describe('le verre d\'Apple', () => {
  it('un bouton répond au doigt, une barre reste calme, et le fond reste écrit pour les versions d\'avant', () => {
    const swift = tout(produire(genererProjetApple));
    expect(swift).toMatch(/"lg":1/);
    expect(swift).toMatch(/"lg":2/);
    expect(swift).toMatch(/glassEffect\(sorte == 1 \? \.regular\.interactive\(\) : \.regular, in: forme\)/);
    expect(swift).toMatch(/if !s\.enVerre \{ DecorHumalis/);
  });
  it('Android garde le fond et le flou', () => expect(tout(produire(genererProjetAndroid))).not.toMatch(/\\?"lg\\?":/));
  it.skipIf(process.platform !== 'darwin' || spawnSync('xcrun', ['-sdk', 'iphoneos', '--show-sdk-path']).status !== 0)('le Swift produit se vérifie pour iPhone', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-verre-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of produire(genererProjetApple)) {
        if (!/\/(Humalis|Pages)\/\w+\.swift$/.test(nom)) continue;
        const f = join(d, nom); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, texte); sources.push(f);
      }
      const r = spawnSync('xcrun', ['-sdk', 'iphoneos', 'swiftc', '-typecheck', '-swift-version', '6', '-target', 'arm64-apple-ios17.0', '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 280_000 });
      expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 300_000);
});
