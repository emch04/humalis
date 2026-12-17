import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADRESSES_AVEC_VALEURS_CS, ADRESSES_JS, ADRESSES_KT, ADRESSES_SWIFT } from '../src/cibles/commun/adresses.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { programme } from './analyse/aide.js';

/**
 * Des valeurs hostiles au milieu d'une adresse, par le code produit de chaque cible, exécuté pour de vrai : une valeur
 * ne change jamais la route visée, et les quatre langages donnent la même réponse.
 */
const MANQUE = "REFUS:Rien n'a été envoyé : il manque une valeur dans l'adresse « o/…/p ».";
const REFUS = "REFUS:Rien n'a été envoyé : une valeur ne convient pas dans l'adresse « o/…/p ».";
const CAS: [string | number | boolean | null, string][] = [
  ['o1', 'o/o1/p'],
  [1000, 'o/1000/p'],
  [3.5, 'o/3.5/p'],
  [true, 'o/true/p'],
  ['a/b', 'o/a%2Fb/p'],
  ['x?admin=1', 'o/x%3Fadmin%3D1/p'],
  ['x#fin', 'o/x%23fin/p'],
  ['%2e%2e', 'o/%252e%252e/p'],
  ['é 🙂', 'o/%C3%A9%20%F0%9F%99%82/p'],
  [':id', 'o/%3Aid/p'],
  ['{organisation}', 'o/%7Borganisation%7D/p'],
  ['a~b-c_d.e', 'o/a~b-c_d.e/p'],
  ['..a', 'o/..a/p'],
  ['..', REFUS],
  ['.', REFUS],
  [' .. ', REFUS],
  ['../admin', REFUS],
  ['a/../b', REFUS],
  ['..\\admin', REFUS],
  ['a\nb', REFUS],
  ['a\u0000b', REFUS],
  ['', MANQUE],
  ['   ', MANQUE],
  [null, MANQUE],
];
/** Dans les paramètres, « .. » ne désigne rien : il part, encodé ; une valeur vide est toujours refusée. */
const PARAMETRES: [string, string][] = [['..', 'r?q=..'], ['a&b=c', 'r?q=a%26b%3Dc'], ['', "REFUS:Rien n'a été envoyé : il manque une valeur dans l'adresse « r?q=… »."]];
/** L'identifiant d'une fiche, à la fin ou à la place de « :id ». */
const IDENTIFIANTS: [string, string, string][] = [
  ['/api/notes', 'a/b', '/api/notes/a%2Fb'],
  ['/api/notes/:id/champs', '7', '/api/notes/7/champs'],
  ['/api/:identite/notes', '7', '/api/:identite/notes/7'],
  ['/api/notes', '..', "REFUS:Rien n'a été envoyé : une valeur ne convient pas dans l'adresse « /api/notes/… »."],
  ['/api/notes', '', "REFUS:Rien n'a été envoyé : il manque une valeur dans l'adresse « /api/notes/… »."],
];
const ATTENDU = [...CAS.map(([, t]) => t), ...PARAMETRES.map(([, t]) => t), ...IDENTIFIANTS.map(([, , t]) => t)];

const application = () => compiler(programme('source "s" :', '>adresse "https://api.exemple.org"', 'page "a" avec parametre o :', '>variable l = []', '>quand la page se charge :', '>>envoyer requete vers "o/{o}/p" de la source "s" dans l', '>titre "A"')).application!;
const fichier = (fichiers: Map<string, string>, nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1];

/** Un texte en toutes lettres, échappé caractère par caractère : le même pour les quatre langages. */
const echappe = (t: string, forme: (code: string) => string, dollar = false) => `"${[...t].map((c) => (/[A-Za-z0-9 .\/~_?=&:-]/.test(c) && !(dollar && c === '$') ? c : [...c].flatMap((x) => (forme('').includes('{') ? [x.codePointAt(0)!.toString(16)] : Array.from({ length: x.length }, (_, i) => x.charCodeAt(i).toString(16).padStart(4, '0')))).map(forme).join(''))).join('')}"`;

describe('une valeur hostile ne change pas la route visée', () => {
  it('JavaScript', async () => {
    const module = await import(/* @vite-ignore */ `data:text/javascript,${encodeURIComponent(ADRESSES_JS + '\nexport { avecId, adresseSure };')}`) as { adresseAvec(t: string[], ...v: unknown[]): string; avecId(a: string, id: string): string; adresseSure(a: string): string };
    const lire = (f: () => string) => { try { return module.adresseSure(f()); } catch (e) { return 'REFUS:' + (e as Error).message; } };
    const obtenu = [
      ...CAS.map(([v]) => lire(() => module.adresseAvec(['o/', '/p'], v))),
      ...PARAMETRES.map(([v]) => lire(() => module.adresseAvec(['r?q=', ''], v))),
      ...IDENTIFIANTS.map(([a, id]) => lire(() => module.avecId(a, id))),
    ];
    expect(obtenu).toEqual(ATTENDU);
    for (const v of [undefined, NaN, Infinity, {}, ['a'], () => 1, '\ud800']) expect(lire(() => module.adresseAvec(['o/', '/p'], v))).toMatch(/^REFUS:/);
    expect(module.adresseAvec(['o/', '/x/', ''], 'a', 2)).toBe('o/a/x/2');
  });

  const swift = spawnSync('swiftc', ['--version']).status === 0;
  it.skipIf(!swift)('Swift', () => {
    const valeurs = fichier(genererProjetApple(application(), { nom: 'Essai', source: 'a.humalis' }).fichiers, 'Valeurs.swift');
    const texte = (t: string) => echappe(t, (c) => `\\u{${c}}`);
    const ecrit = (v: string | number | boolean | null) => (v === null ? 'nil' : typeof v === 'string' ? texte(v) : typeof v === 'number' ? v.toFixed(1) : String(v));
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-adresse-swift-'));
    try {
      const debutDec = valeurs.indexOf('// ─── Décimaux exacts et octets');
      const finDec = valeurs.indexOf('// ───', debutDec + 10);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
func formaterNombre(_ v: Int) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }
${valeurs.slice(valeurs.indexOf('protocol AffichableHumalis'), valeurs.indexOf('// ─── Listes et nombres'))}
${valeurs.slice(debutDec, finDec === -1 ? undefined : finDec)}
${/func texteNombreJsHumalis[\s\S]*?\n\}\n/.exec(valeurs)![0]}
${ADRESSES_SWIFT}
func lire(_ adresse: String, _ id: String? = nil) {
    do { print(try adresseSure(adresse, id: id)) }
    catch ErreurHumalis.refus(let raison) { print("REFUS:" + raison) }
    catch { print("?") }
}
${CAS.map(([v]) => `lire(adresseAvec(["o/", "/p"], morceauDe(${ecrit(v)})))`).join('\n')}
${PARAMETRES.map(([v]) => `lire(adresseAvec(["r?q=", ""], morceauDe(${ecrit(v)})))`).join('\n')}
${IDENTIFIANTS.map(([a, id]) => `lire(${texte(a)}, ${texte(id)})`).join('\n')}
let absente: String? = nil
lire(adresseAvec(["o/", "/p"], morceauDe(absente)))
lire(adresseAvec(["o/", "/p"], morceauDe(ValeurHumalis.nombre(1000))))
lire(adresseAvec(["o/", "/p"], morceauDe(ValeurHumalis.liste([]))))
lire(adresseAvec(["o/", "/p"], morceauDe(ValeurHumalis.fiche([:]))))
lire(adresseAvec(["o/", "/p"], morceauDe(Double.nan)))
`);
      const c = spawnSync('swiftc', ['-module-cache-path', join(dossier, 'cache'), 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8' });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(join(dossier, 'essai'), { encoding: 'utf8' });
      expect(r.stdout.trimEnd().split('\n')).toEqual([...ATTENDU, MANQUE, 'o/1000/p', REFUS, REFUS, REFUS]);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);

  const jvm = outilsJvm();
  const sansJvm = 'raison' in jvm ? jvm.raison : undefined;
  it.skipIf(sansJvm !== undefined)(`Kotlin${sansJvm ? ` (sauté : ${sansJvm})` : ''}`, () => {
    if ('raison' in jvm) return;
    const projet = genererProjetAndroid(application(), { nom: 'Essai', source: 'a.humalis' });
    const valeurs = fichier(projet.fichiers, 'Valeurs.kt');
    const paquet = valeurs.match(/^package (.+)$/m)![1]!;
    const texte = (t: string) => echappe(t, (c) => `\\u${c}`);
    const ecrit = (v: string | number | boolean | null) => (v === null ? 'null' : typeof v === 'string' ? texte(v) : typeof v === 'number' ? v.toFixed(1) : String(v));
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-adresse-kotlin-'));
    try {
      writeFileSync(join(dossier, 'Valeurs.kt'), valeurs);
      writeFileSync(join(dossier, 'Formats.kt'), fichier(projet.fichiers, 'Formats.kt'));
      writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}
${ADRESSES_KT}
fun lire(adresse: String, id: String? = null) = println(try { adresseSure(adresse, id) } catch (e: ErreurHumalis) { "REFUS:" + e.raison })
fun main() {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    ${CAS.map(([v]) => `lire(adresseAvec(listOf("o/", "/p"), ${ecrit(v)}))`).join('\n    ')}
    ${PARAMETRES.map(([v]) => `lire(adresseAvec(listOf("r?q=", ""), ${ecrit(v)}))`).join('\n    ')}
    ${IDENTIFIANTS.map(([a, id]) => `lire(${texte(a)}, ${texte(id)})`).join('\n    ')}
    lire(adresseAvec(listOf("o/", "/p"), listOf("a")))
    lire(adresseAvec(listOf("o/", "/p"), mapOf("id" to "a")))
    lire(adresseAvec(listOf("o/", "/p"), Double.NaN))
    lire(adresseAvec(listOf("o/", "/p"), "\\ud800"))
}
`);
      const commun = { cwd: dossier, encoding: 'utf8' as const };
      const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { ...commun, timeout: 180_000 });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], commun);
      expect(r.status, r.stderr).toBe(0);
      expect(r.stdout.trimEnd().split('\n')).toEqual([...ATTENDU, REFUS, REFUS, REFUS, REFUS]);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);

  const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
  const dotnet = spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
  it.skipIf(!dotnet)('C#', () => {
    const projet = genererProjetWindows(application(), { nom: 'Essai', source: 'a.humalis' });
    const texte = (t: string) => echappe(t, (c) => `\\u${c}`);
    const ecrit = (v: string | number | boolean | null) => (v === null ? '(object?)null' : typeof v === 'string' ? texte(v) : typeof v === 'number' ? v.toFixed(1) : String(v));
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-adresse-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable><InvariantGlobalization>true</InvariantGlobalization></PropertyGroup></Project>');
      for (const nom of ['Valeurs.cs', 'Fonctions.cs']) writeFileSync(join(dossier, nom), fichier(projet.fichiers, nom));
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      writeFileSync(join(dossier, 'Adresses.cs'), `using System;\nusing System.Collections.Generic;\nusing System.Linq;\nnamespace Humalis;\n${ADRESSES_AVEC_VALEURS_CS}`);
      writeFileSync(join(dossier, 'Program.cs'), `using System;
using System.Collections.Generic;
using Humalis;
Console.OutputEncoding = new System.Text.UTF8Encoding(false);
void Lire(string adresse, string? id = null) { try { Console.WriteLine(AdresseHumalis.Sure(adresse, id)); } catch (ErreurHumalis e) { Console.WriteLine("REFUS:" + e.Message); } }
${CAS.map(([v]) => `Lire(AdresseHumalis.Avec(new[] { "o/", "/p" }, ${ecrit(v)}));`).join('\n')}
${PARAMETRES.map(([v]) => `Lire(AdresseHumalis.Avec(new[] { "r?q=", "" }, ${ecrit(v)}));`).join('\n')}
${IDENTIFIANTS.map(([a, id]) => `Lire(${texte(a)}, ${texte(id)});`).join('\n')}
Lire(AdresseHumalis.Avec(new[] { "o/", "/p" }, new List<object?> { "a" }));
Lire(AdresseHumalis.Avec(new[] { "o/", "/p" }, double.NaN));
Lire(AdresseHumalis.Avec(new[] { "o/", "/p" }, "\\ud800"));
`);
      const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.trimEnd().split('\n').map((l) => l.trimEnd())).toEqual([...ATTENDU, REFUS, REFUS, REFUS]);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 240_000);
});
