/** Pages dessinées : un menu qui défile garde sa place d'une page à l'autre, et un mot trop long pour sa place reste entier, comme dans un navigateur. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    variable gens = ["a", "b"]
    titre "Accueil"
    Navigation avec ici "accueil"
    Resultats

page "equipe" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Équipe"
    Navigation avec ici "equipe"

composant "Navigation" :
    parametre ici
    variable vu = 0
    bloc avec style "cadre" :
        bloc avec style "menu" :
            lien "Accueil" vers "accueil" avec style "actif" si ici est egal a "accueil"
            bloc avec style "entree" :
                lien "Équipe" vers "equipe" avec style "actif" si ici est egal a "equipe"
    quand la page se charge :
        changer vu par vu + 1

composant "Resultats" :
    variable noms = ["a", "b"]
    bloc avec style "liste" :
        pour chaque nom dans noms :
            lien nom vers "equipe"
`;
const CSS = '.menu, .liste { height:200px; overflow-y:auto; }';
const produire = (generer: unknown): Map<string, unknown> => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return (generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers;
};
const code = (f: Map<string, unknown>, quoi: RegExp) => [...f].filter(([c]) => quoi.test(c)).map(([, t]) => String(t)).join('\n');

describe.each([
  ['Android', genererProjetAndroid, 'kt', /menu = "([^"]+)"/g],
  ['Apple', genererProjetApple, 'swift', /menu: "([^"]+)"/g],
  ['Windows', genererProjetWindows, 'cs', /Dessin\.Menu\(\s*"([^"]+)"/g],
] as const)('%s', (_, generer, ext, cle) => {
  it('le menu a la même clé sur chaque page ; une liste et une entrée seule n’en ont pas', () => {
    const f = produire(generer), cles = [...code(f, new RegExp(`Navigation\\w*\\.${ext}$`)).matchAll(cle)].map((m) => m[1]);
    expect(new Set(cles)).toEqual(new Set(['Navigation/1', 'Navigation/2']));
    expect(code(f, new RegExp(`Resultats\\w*\\.${ext}$`))).not.toMatch(new RegExp(cle.source));
  });
  it('un menu dans une fenêtre n’en a pas : elle s’ouvre en haut sur chaque page, comme dans un navigateur', () => {
    const c = compiler(SOURCE.replace('    quand la page se charge :', '    fenetre "Pages" :\n        bloc avec style "panneau" :\n            lien "Accueil" vers "accueil"\n            lien "Équipe" vers "equipe"\n    quand la page se charge :'));
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    const cles = [...genererProjetAndroid(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', '.menu,.panneau{overflow:auto;height:80px}']]) }).fichiers.values()].flatMap((f) => [...String(f).matchAll(/, menu = "([^"]+)"/g)].map((m) => m[1]));
    // Le cadre et son menu, comme sans la fenêtre ; rien pour le panneau.
    expect([...new Set(cles)].sort()).toEqual(['Navigation/1', 'Navigation/2']);
  });
});

it('chaque application range la place au geste, et la retrouve à l’ouverture', () => {
  expect(code(produire(genererProjetAndroid), /Dessin\.kt$/)).toMatch(/ScrollState\(PlacesDesMenus\.places\[menu\] \?: 0\)/);
  expect(code(produire(genererProjetApple), /Dessin\.swift$/)).toMatch(/ScrollPosition\(y: PlacesDesMenusHumalis\.places\[menu\] \?\? 0\)/);
  expect(code(produire(genererProjetWindows), /Interface\.cs$/)).toMatch(/places\.TryGetValue\(menu, out var place\)\) ScrollToVerticalOffset\(place\)/);
});

it('Android : un mot plus long que sa place reste entier, sauf si le CSS le coupe', () => {
  const dessin = code(produire(genererProjetAndroid), /Dessin\.kt$/);
  expect(dessin).toMatch(/ceil\(max\(l, if \(allure\.uneLigne \|\| allure\.j\.has\("cm"\)\) 0\.0 else motLePlusLong\(\)\) - 0\.01\)/);
});

it.skipIf(manqueCompose())('le Kotlin produit se compile', () => { expect(compilerCompose(produire(genererProjetAndroid))).toEqual([]); }, 300_000);

/** Les plus anciens systèmes que l'application accepte (xcode.ts) : un outil plus récent y est refusé, alors qu'il compile pour le Mac de l'essai. */
const SDK = process.platform === 'darwin' ? ['macosx', 'iphonesimulator'].map((s) => spawnSync('xcrun', ['--sdk', s, '--show-sdk-path'], { encoding: 'utf8' }).stdout?.trim()) : [];
it.skipIf(!SDK[0]).each([['macOS 14', 'arm64-apple-macos14.0', SDK[0]], ['iOS 17', 'arm64-apple-ios17.0-simulator', SDK[1]]])('le Swift produit se compile pour %s', (_, cible, sdk) => {
  if (!sdk) return;
  const d = mkdtempSync(join(tmpdir(), 'humalis-ancien-'));
  try {
    const sources = [...produire(genererProjetApple)].filter(([c]) => c.endsWith('.swift')).map(([c, t]) => { const x = join(d, c); mkdirSync(dirname(x), { recursive: true }); writeFileSync(x, String(t)); return x; });
    const r = spawnSync('swiftc', ['-typecheck', '-swift-version', '6', '-sdk', sdk, '-target', cible, '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 300_000 });
    expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
