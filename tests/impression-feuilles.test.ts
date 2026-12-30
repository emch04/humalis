import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FEUILLES } from '../src/cibles/commun/impression-native.js';
import { CssExact } from '../src/cibles/commun/css-exact.js';
import type { NoeudVue } from '../src/ri/types.js';
import { DOTNET, avecDotnet } from './api-existante/api-simple.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { avecSwift } from './aide-serveur-natif.js';

// Le découpage d'une page en feuilles : le même calcul en Swift, en Kotlin et en C#, joué sans écran.
type Cas = [total: number, feuille: number, entiers: [number, number][], sauts: number[]];
const RANGEES = Array.from({ length: 12 }, (_, i) => [i * 30, i * 30 + 30] as [number, number]);
const CAS: [string, Cas, string][] = [
  ['tient sur une feuille', [80, 100, [], []], '0-80'],
  ['une page vide n’a pas de feuille', [0, 100, [], []], ''],
  ['coupe avant la rangée qui dépasserait', [360, 100, RANGEES, []], '0-90 90-180 180-270 270-360'],
  ['un bloc entier emporte la rangée qui le chevauche', [200, 100, [[60, 120], [50, 70]], []], '0-50 50-150 150-200'],
  ['plus haut qu’une feuille, il se coupe quand même', [300, 100, [[20, 280]], []], '0-100 100-200 200-300'],
  ['un saut commence une feuille neuve', [180, 100, RANGEES, [40]], '0-40 40-120 120-180'],
  ['un saut au tout début ne laisse pas de feuille blanche', [90, 100, [], [0]], '0-90'],
  ['un bloc posé juste en haut de la feuille ne tourne pas en rond', [250, 100, [[0, 100], [100, 200]], []], '0-100 100-200 200-250'],
];
const dossier = <T>(faire: (d: string) => T): T => { const d = mkdtempSync(join(tmpdir(), 'humalis-feuilles-')); try { return faire(d); } finally { rmSync(d, { recursive: true, force: true }); } };
const n = (x: number) => x.toFixed(1);
const attendu = CAS.map(([, , a]) => a);
const lire = (sortie: string) => sortie.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trim());

describe('une page découpée en feuilles', () => {
  it.skipIf(!avecSwift)('Swift', () => dossier((d) => {
    writeFileSync(join(d, 'main.swift'), `import Foundation\n${FEUILLES.swift}\n${CAS.map(([, [t, f, e, s]]) => `print("§" + FeuillesHumalis.decouper(total: ${n(t)}, feuille: ${n(f)}, entiers: [${e.map(([x, y]) => `.init(de: ${n(x)}, a: ${n(y)})`).join(', ')}], sauts: [${s.map(n).join(', ')}]).map { "\\(Int($0.de))-\\(Int($0.a))" }.joined(separator: " "))`).join('\n')}`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 120_000 });
    expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
    expect(lire(spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 20_000 }).stdout)).toEqual(attendu);
  }), 150_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin', () => dossier((d) => {
    writeFileSync(join(d, 'Feuilles.kt'), `${FEUILLES.kotlin}\nfun main() {\n${CAS.map(([, [t, f, e, s]]) => `println("§" + decouperEnFeuilles(${n(t)}, ${n(f)}, listOf(${e.map(([x, y]) => `BandeDeFeuille(${n(x)}, ${n(y)})`).join(', ')}), listOf(${s.map(n).join(', ')})).joinToString(" ") { "" + it.de.toInt() + "-" + it.a.toInt() })`).join('\n')}\n}\n`);
    if ('raison' in jvm) return;
    expect(lire(executerKotlinJvm(jvm, d, ['Feuilles.kt'], 'FeuillesKt'))).toEqual(attendu);
  }), 150_000);

  it.skipIf(!avecDotnet)('C#', () => dossier((d) => {
    writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
    writeFileSync(join(d, 'Programme.cs'), `using System;\nusing System.Collections.Generic;\nusing System.Linq;\n${CAS.map(([, [t, f, e, s]]) => `Console.WriteLine("§" + string.Join(" ", FeuillesHumalis.Decouper(${n(t)}, ${n(f)}, new List<(double, double)> { ${e.map(([x, y]) => `(${n(x)}, ${n(y)})`).join(', ')} }, new List<double> { ${s.map(n).join(', ')} }).Select(b => (int)b.De + "-" + (int)b.A)));`).join('\n')}\n${FEUILLES.csharp}`);
    const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: d, encoding: 'utf8', timeout: 170_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
    expect(lire(r.stdout)).toEqual(attendu);
  }), 180_000);
});

describe('« @media print » dans une page dessinée', () => {
  const bloc = (...classes: string[]): NoeudVue => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps: [], ligne: 1 }) as unknown as NoeudVue;
  const dessin = { largeur: 800, hauteur: 600 };
  const styles = (css: string, noeud: NoeudVue) => {
    const exact = new CssExact([{ css }], new Set()), code = exact.resoudreVariantes([noeud], dessin, 'windows').de(noeud)!.code;
    const table = new Map(exact.table.map((t) => [`StylesDessines.${t.nom}`, JSON.parse(t.json)]));
    return { exact, lus: [...code.matchAll(/StylesDessines\.s\d+/g)].map(([nom]) => table.get(nom)) };
  };
  it('ses règles ne valent que sur le papier, celles de « screen » que sur l’écran', () => {
    const { exact, lus } = styles('.a{width:100px} @media print{.a{width:200px;break-before:page}} @media screen{.a{height:9px}}', bloc('a'));
    expect(exact.imprimable).toBe(true);
    expect(lus.map((s) => [s.la.p, s.ha?.p, s.pj])).toEqual([[100, 9, undefined], [200, undefined, 1]]);
  });
  it('en mode sombre, le papier reste clair', () => {
    const { lus } = styles('.a{color:#000000} @media (prefers-color-scheme:dark){.a{color:#ffffff}} @media print{.a{width:50px}}', bloc('a'));
    expect(lus.map((s) => [s.c[0], s.la?.p])).toEqual([[0, undefined], [1, undefined], [0, 50], [0, 50]]);
  });
  it('sans règle pour le papier, la page garde ses seules façons d’être vue à l’écran', () => {
    const { exact, lus } = styles('.a{width:100px;break-inside:avoid}', bloc('a'));
    expect([exact.imprimable, lus.length, lus[0].pj]).toEqual([false, 1, 4]);
  });
});
