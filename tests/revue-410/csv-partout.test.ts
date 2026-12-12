import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { EOL, tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { genererProgramme } from '../../src/cibles/programme/projet.js';
import { genererProjetStatique } from '../../src/cibles/statique/projet.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { executerKotlinJvm, outilsJvm } from '../aide-kotlin-jvm.js';

// Revue 4.1.0 : « en csv de » et « telecharger … en csv » suivent la même règle sur chaque cible, celle de « ecrire t dans
// le fichier "….csv" » (tableaux-natifs.test.ts) : une formule reçoit une apostrophe, un téléphone ou un nombre reste tel quel.

const CAS: [string, string][] = [
  ['+33 6 12 34 56 78', '+33 6 12 34 56 78'], ['+33 6 12 34', '+33 6 12 34'], ['+33 (0)6-12.34', '+33 (0)6-12.34'],
  ['-5', '-5'], ['-5,2', '-5,2'], ['-', '-'], ['ordinaire', 'ordinaire'], ['', ''], ['a;b', '"a;b"'], ['dit "oui"', '"dit ""oui"""'],
  ['=1+1', "'=1+1"], ['@SUM(A1)', "'@SUM(A1)"], ['+1+1', "'+1+1"], ['-A1', "'-A1"], ["+CMD|' /C calc'!A0", "'+CMD|' /C calc'!A0"],
  ['\t=1', "'\t=1"], ['\r=1', '"\'\r=1"'], ['\r\n=1', '"\'\r\n=1"'], ['=́', "'=́"], ['+336\n=1', '"\'+336\n=1"'], ['+', "'+"],
];
const ENTREES = CAS.map(([e]) => e);
const ATTENDUS = CAS.map(([, s]) => s);
const PAGE = `page "a" :
    variable l = [fiche avec nom "A"]
    variable s = ""
    titre "A"
    texte s
    bouton "T"
    bouton "C"
    quand l'utilisateur clique sur "T" :
        telecharger l en csv
    quand l'utilisateur clique sur "C" :
        changer s par en csv de l
`;

const application = (source: string) => {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application!;
};
const extraire = (texte: string, motif: RegExp): string => {
  const m = motif.exec(texte);
  expect(m, String(motif)).not.toBeNull();
  return m![0];
};
const avec = (travail: (d: string) => void) => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-r410-csv-'));
  try { travail(d); } finally { rmSync(d, { recursive: true, force: true }); }
};
/** Le texte d'un fichier CSV d'une colonne « nom » : sa ligne de titre, puis une case par ligne. */
const enColonne = () => ['nom', ...ATTENDUS].join('\r\n');

describe('revue 4.1.0 : la même règle CSV partout', () => {
  it('programme Node : « en csv de »', () => {
    const js = genererProgramme(application('programme :\n    afficher en csv de ["a"]\n'), { nom: 'p', source: 'p.humalis' }).get('programme.mjs')!;
    const corps = extraire(js, /function celluleCsvHumalis\([\s\S]*?\n( *)\}\n/);
    expect(ENTREES.map(new Function(`${corps}; return celluleCsvHumalis;`)() as (v: unknown) => string)).toEqual(ATTENDUS);
  });

  it('site statique : « telecharger … en csv »', () => {
    const fichiers = genererProjetStatique(application(PAGE.replace('    bouton "C"\n', '').replace(/    quand l'utilisateur clique sur "C" :\n.*\n/, '')), { nom: 'a', source: 'a.humalis' });
    const js = [...fichiers.values()].find((c) => c.includes('function texteCsv('))!;
    const corps = extraire(js, /function texteCsv\([\s\S]*?\n {2}\}\n/);
    expect((new Function(`${corps}; return texteCsv;`)() as (l: unknown) => string)(ENTREES.map((nom) => ({ nom })))).toBe(enColonne());
  });

  it.skipIf(process.platform !== 'darwin')('Apple : les deux écritures, en Swift', () => {
    const swift = [...genererProjetApple(application(PAGE), { nom: 'a', source: 'a.humalis' }).fichiers];
    const tout = swift.map(([, c]) => String(c)).join('\n');
    avec((d) => {
      writeFileSync(join(d, 'main.swift'), `import Foundation
enum ValeurHumalis { case rien, texte(String), liste([ValeurHumalis]), fiche([String: ValeurHumalis])
  var enTexte: String { if case .texte(let t) = self { return t } else { return "" } }
  var brutHumalis: String { enTexte } }
${extraire(tout, /func celluleCsv\([\s\S]*?\n\}\n/)}
${extraire(tout, /func enCsvHumalis\([\s\S]*?\n\}\n/)}
let e = try! JSONSerialization.jsonObject(with: FileHandle.standardInput.readDataToEndOfFile()) as! [String]
let r = [e.map { celluleCsv(.texte($0)) }, [enCsvHumalis(.liste(e.map { .fiche(["nom": .texte($0)]) }))]]
print(String(data: try! JSONSerialization.data(withJSONObject: r), encoding: .utf8)!)
`);
      const c = spawnSync('swiftc', ['-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8' });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(join(d, 'essai'), { input: JSON.stringify(ENTREES), encoding: 'utf8' });
      expect(JSON.parse(r.stdout)).toEqual([ATTENDUS, [enColonne()]]);
    });
  }, 180_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Android : les deux écritures, en Kotlin', () => {
    const tout = [...genererProjetAndroid(application(PAGE), { nom: 'a', source: 'a.humalis' }).fichiers].map(([, c]) => String(c)).join('\n');
    avec((d) => {
      writeFileSync(join(d, 'e.json'), JSON.stringify(ENTREES));
      writeFileSync(join(d, 'Essai.kt'), `import org.json.JSONArray
fun texte(v: Any?): String = v?.toString() ?: ""
fun brutHumalis(v: Any?): String = texte(v)
fun collectionLueHumalis(mot: String, v: Any?): List<Any?> = v as List<Any?>
${extraire(tout, /fun celluleCsv\([\s\S]*?\n\}\n/)}
${extraire(tout, /fun enCsvHumalis\([\s\S]*?\n\}\n/)}
fun main() {
    val a = JSONArray(java.io.File("e.json").readText())
    val e = (0 until a.length()).map { a.getString(it) }
    println(JSONArray(listOf(JSONArray(e.map { celluleCsv(it) }), JSONArray(listOf(enCsvHumalis(e.map { mapOf("nom" to it) }))))))
}
`);
      expect(JSON.parse(executerKotlinJvm(jvm, d, ['Essai.kt'], 'EssaiKt'))).toEqual([ATTENDUS, [enColonne()]]);
    });
  }, 240_000);

  it.skipIf(!process.env.HUMALIS_DOTNET)('Windows : « en csv de », en C#', () => {
    const tout = [...genererProjetWindows(application(PAGE), { nom: 'a', source: 'a.humalis' }).fichiers].map(([, c]) => String(c)).join('\n');
    avec((d) => {
      writeFileSync(join(d, 'e.json'), JSON.stringify(ENTREES));
      writeFileSync(join(d, 'essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Essai.cs'), `using System.Text;
using System.Text.Json;
Console.OutputEncoding = new UTF8Encoding(false);
var e = JsonSerializer.Deserialize<string[]>(File.ReadAllText("e.json"))!;
Console.Write(JsonSerializer.Serialize(V.EnCsv(e.Select(x => (object?)new Fiche { ["nom"] = x }).ToList())));
public class Fiche : Dictionary<string, object?> { }
public static class V
{
    static List<object?> L(object? l) => (List<object?>)l!;
    static string T(object? v) => v?.ToString() ?? "";
${extraire(tout, / {4}public static string EnCsv\([\s\S]*?\n {4}\}\n/)}
}`);
      const r = spawnSync(process.env.HUMALIS_DOTNET!, ['run', '--project', d], { encoding: 'utf8', cwd: d });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      // AppendLine : « \r\n » sous Windows, « \n » sur la machine d'essai.
      expect(JSON.parse(r.stdout)).toBe(['nom', ...ATTENDUS, ''].join(EOL));
    });
  }, 240_000);
});
