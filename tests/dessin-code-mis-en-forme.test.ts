/** Pages dessinées : le code d'un texte mis en forme prend le style du CSS (fond, police, lignes « + » et « - »), comme sur le site. */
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

const SOURCE = (dessinee: boolean) => `${dessinee ? 'utiliser style "./e.css"\n\n' : ''}page "accueil"${dessinee ? ' en pleine fenetre dessinee pour 1440 par 900' : ''} :
    titre "Accueil"
    variable reponse = "Voici"
    texte reponse avec mise en forme${dessinee ? ' et style "reponse"' : ''}
`;
const CSS = '.reponse pre{background:#eeeeee;border-radius:9px;padding:10px 20px}.reponse code{color:#111111;font-weight:600;font-size:13px}.reponse .humalis-mef-ajoute{color:#008800}.reponse :not(pre) > code{background:#dddddd}';
const produire = (generer: unknown, dessinee = true): Map<string, string> => {
  const { application, diagnostics } = compiler(SOURCE(dessinee));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const lire = (f: Map<string, string>, fin: RegExp) => [...f].find(([c]) => fin.test(c))?.[1] ?? '';

it('chaque partie a son style : le bloc, son texte, une ligne ajoutée, une ligne retirée, un mot de code', () => {
  const f = produire(genererProjetApple), page = lire(f, /PageAccueil\.swift$/), styles = lire(f, /Humalis\/Dessin\.swift$/);
  const style = (cle: string) => {
    const nom = new RegExp(`\\b${cle}: (?:varianteHumalis\\()?StylesDessines\\.(\\w+)`).exec(page)![1];
    return JSON.parse(new RegExp(`static let ${nom} = StyleHumalis\\.lire\\(#"(.*?)"#\\)`).exec(styles)![1]!) as Record<string, unknown>;
  };
  expect(style('pre')).toMatchObject({ fo: [{ c: [0.933, 0.933, 0.933, 1] }], ar: [9, 9, 9, 9], pa: [10, 20, 10, 20] });
  expect(style('code')).toMatchObject({ t: 13, g: 600, c: [0.067, 0.067, 0.067, 1] });
  // Sans règle du projet, le vert et le rouge du site.
  expect(style('ajoute')).toMatchObject({ c: [0, 0.533, 0, 1], fo: [{ c: [0.18, 0.627, 0.263, 0.16] }] });
  expect(style('retire')).toMatchObject({ fo: [{ c: [0.855, 0.212, 0.2, 0.16] }] });
  expect(style('mot')).toMatchObject({ fo: [{ c: [0.867, 0.867, 0.867, 1] }] });
});

describe.each([['Android', genererProjetAndroid, /PageAccueil\.kt$/, /MiseEnForme\.kt$/, /CodeDessine\.kt$/], ['Apple', genererProjetApple, /PageAccueil\.swift$/, /MiseEnForme\.swift$/, /CodeDessine\.swift$/], ['Windows', genererProjetWindows, /PageAccueil\.cs$/, /MiseEnForme\.cs$/, /CodeDessine\.cs$/]] as const)('%s', (_, generer, page, forme, dessine) => {
  it('la page dessinée donne ses styles au texte ; une page ordinaire garde l’allure du système, avec le rouge et le vert', () => {
    const f = produire(generer), ordinaire = produire(generer, false);
    expect(lire(f, page)).toMatch(/TexteMisEnFormeDessine\w*(\.Vue)?\(/);
    expect(lire(f, dessine)).not.toBe('');
    expect(lire(ordinaire, dessine)).toBe('');
    expect(lire(ordinaire, page)).not.toContain('Dessine');
    for (const x of [f, ordinaire]) expect(lire(x, forme)).toMatch(/lignesDuCode|LignesDuCode/);
  });
});

/** Ce qu'une application colore : la même règle que le site (« lignesDuCode »). */
const CODES = ['- un\n+ deux\n trois', '- un\n- deux', 'x = 1\n+ 2', '@@ 1 @@\n-a\n+b\n'];
const ATTENDU = ['retire,ajoute,', ',', ',', ',retire,ajoute,'];
it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Apple : le Swift produit se compile, et reconnaît une différence', () => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-code-'));
  try {
    const f = produire(genererProjetApple), sources = [...f].filter(([c]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(c)).map(([c, t]) => { const x = join(d, c); mkdirSync(dirname(x), { recursive: true }); writeFileSync(x, t); return x; });
    writeFileSync(join(d, 'main.swift'), `import Foundation\nfor c in [${CODES.map((c) => JSON.stringify(c)).join(', ')}] { print(MiseEnFormeHumalis.lignesDuCode(c).map(\\.sorte).joined(separator: ",")) }\n`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    expect(spawnSync(join(d, 'p'), { encoding: 'utf8' }).stdout.replace(/\n$/, '').split('\n')).toEqual(ATTENDU);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
it.skipIf(manqueCompose())('Android : le Kotlin produit se compile', () => { expect(compilerCompose(new Map(produire(genererProjetAndroid)))).toEqual([]); }, 300_000);
