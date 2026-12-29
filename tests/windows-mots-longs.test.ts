import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACER_DESSIN_CS } from '../src/cibles/windows/bibliotheque/placer-dessin.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';

// Windows, page dessinée : « overflow-wrap » coupe un mot plus long que sa colonne, comme dans un navigateur.

const styles = (css: string) => {
  const { application } = compiler('page "a" dessinee pour 1280 par 820 :\n    titre "T"\n    colonne avec style "c" :\n        texte "adresse@exemple.org" avec style "m"\n');
  const f = genererProjetWindows({ ...application!, css: [css] }, { nom: 'Essai', source: 'a.humalis' } as never).fichiers as Map<string, unknown>;
  return { code: String(f.get('Humalis/StylesDessines.cs')), peintre: String(f.get('Humalis/PeindreDessin.cs')) };
};
const dotnet = process.env.HUMALIS_DOTNET ?? 'dotnet';

describe('un mot plus long que sa colonne, sur Windows', () => {
  it('le style dit s’il se coupe, et s’il compte dans la plus petite largeur ; il s’hérite', () => {
    const cm = (css: string) => /\\"cm\\":\\"(\w)\\"/.exec(styles(css).code)?.[1];
    expect(cm('.m{color:#111}')).toBeUndefined();
    expect(cm('.m{overflow-wrap:anywhere}')).toBe('a');
    expect(cm('.m{word-break:break-all}')).toBe('a');
    expect(cm('.c{overflow-wrap:break-word}')).toBe('m');
    expect(cm('.m{overflow-wrap:break-word}')).toBe('m');
    expect(cm('.c .m{overflow-wrap:anywhere}.c .m{overflow-wrap:normal}')).toBeUndefined();
  });
  it('« white-space » dit si les espaces et les retraits se gardent ; il s’hérite', () => {
    const eg = (css: string) => /\\"eg\\":true/.test(styles(css).code);
    expect(eg('.m{color:#111}')).toBe(false);
    for (const v of ['pre', 'pre-wrap', 'break-spaces']) expect(eg(`.m{white-space:${v}}`), v).toBe(true);
    expect(eg('.c{white-space:pre-wrap}')).toBe(true);
    expect(eg('.c .m{white-space:pre-wrap}.c .m{white-space:normal}')).toBe(false);
    expect(eg('.m{white-space:nowrap}')).toBe(false);
    expect(styles('.m{white-space:pre-wrap}').peintre).toMatch(/if \(allure\.Gardes\) \{ lignes\.AddRange\(MotsDessin\.Gardees\(/);
  });
  it('le texte s’en sert pour ses lignes et pour sa plus petite largeur', () => {
    const { peintre } = styles('.m{overflow-wrap:anywhere}');
    expect(peintre).toMatch(/allure\.Coupure is null \? new\[\] \{ morceau\.Texte \} : MotsDessin\.Tailler\(morceau\.Texte, large, Largeur\)/);
    expect(peintre).toMatch(/PlusLongMot =>[^;]*allure\.Coupure == "a"/);
  });
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('coupé en morceaux qui tiennent, un signe au moins par ligne, jamais au milieu d’un signe (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-mots-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      const classe = /\/\/\/ <summary>[^\n]*\npublic static class MotsDessin\n\{[\s\S]*?\n\}\n/.exec(PLACER_DESSIN_CS)![0];
      writeFileSync(join(d, 'Mots.cs'), `using System; using System.Collections.Generic; using System.Globalization; using System.Linq;\nnamespace Humalis;\n${classe}`);
      writeFileSync(join(d, 'P.cs'), `using Humalis; using System; using System.Globalization;
Console.OutputEncoding = System.Text.Encoding.UTF8;
double L(string t) => new StringInfo(t).LengthInTextElements * 10;
foreach (var (mot, large) in new[] { ("adresse@exemple.org", 60.0), ("court", 60.0), ("abc", 0.0), ("e\\u0301e\\u0301e\\u0301", 20.0), ("abcdef", 30.0) }) Console.WriteLine("§" + string.Join("|", MotsDessin.Tailler(mot, large, L)));
foreach (var (ligne, large, coupe) in new[] { ("  cle: 'abc',", 200.0, false), ("  cle: 'abcdef',", 100.0, false), ("a  b", 200.0, false), ("  cle: abcdefghijkl", 80.0, true), ("", 80.0, false), ("  x  y", double.PositiveInfinity, false) }) Console.WriteLine("§" + string.Join("|", MotsDessin.Gardees(ligne, large, coupe, L)));
`);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 230_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd())).toEqual(['adress|e@exem|ple.or|g', 'court', 'a|b|c', 'e\u0301e\u0301|e\u0301', 'abc|def',
        "  cle: 'abc',", "  cle:|'abcdef',", 'a  b', '  cle:|abcdefgh|ijkl', '', '  x  y']);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});
