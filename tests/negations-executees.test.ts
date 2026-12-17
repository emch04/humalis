import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { programme } from './analyse/aide.js';

/**
 * « si cles n'est pas en erreur » produisait « !cles.statut === 'erreur' » : toujours faux, sans un mot. Chaque condition est
 * ici EXÉCUTÉE, pour chaque état de la lecture, et comparée à ce que dit la phrase.
 */
const ETATS = ['', 'chargement', 'erreur', 'introuvable', 'vu'];
type Cas = { statut: string; oui: boolean };
const est = (e: string) => (c: Cas) => c.statut === e;
const CONDITIONS: [string, (c: Cas) => boolean][] = [
  ['cles est en erreur', est('erreur')], ['cles est en chargement', est('chargement')], ['cles est introuvable', est('introuvable')],
  ["cles n'est pas en erreur", (c) => c.statut !== 'erreur'], ["cles n'est pas en chargement", (c) => c.statut !== 'chargement'], ["cles n'est pas introuvable", (c) => c.statut !== 'introuvable'],
  ["cles n'est pas en erreur et cles n'est pas en chargement", (c) => c.statut !== 'erreur' && c.statut !== 'chargement'],
  ['oui et cles n\'est pas en erreur', (c) => c.oui && c.statut !== 'erreur'], ["cles n'est pas en chargement ou oui", (c) => c.statut !== 'chargement' || c.oui],
  ["oui n'est pas vrai", (c) => !c.oui], ['oui est faux et cles est en erreur', (c) => !c.oui && c.statut === 'erreur'], ["n n'est pas egal a 3", () => false], ["n n'est pas superieur a 4", () => true],
  ["mot n'est pas vide", () => true], ["non oui et mot n'est pas vide", (c) => !c.oui], ["non mot contient \"z\"", () => true], ['calme', (c) => c.statut !== 'erreur'], ["calme est faux", (c) => c.statut === 'erreur'],
];
const SOURCE = programme(
  'source "api" :', '>adresse "https://api.exemple.org"', '>donnee cle :', '>>id : texte', '>>nom : texte', '>route "cles" :', '>>lire une liste de cle', '',
  'page "accueil" :', '>variable cles = []', '>variable oui = vrai', '>variable n = 3', '>variable mot = "abc"', ">calcul calme = cles n'est pas en erreur", '>titre "Essai"',
  '>quand la page se charge :', '>>envoyer requete vers "cles" de la source "api" dans cles', '>bouton "Changer"', '>quand l\'utilisateur clique sur "Changer" :', '>>changer oui par non oui',
  ...CONDITIONS.flatMap(([c], i) => [`>si ${c} :`, `>>texte "marque${i}"`]),
);
const application = () => {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.application! as never;
};
const options = { nom: 'essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never;
const CAS: Cas[] = ETATS.flatMap((statut) => [true, false].map((oui) => ({ statut, oui })));
const attendu = CAS.map((c) => CONDITIONS.map(([, f]) => (f(c) ? 'V' : 'F')).join(''));
/** Les conditions écrites dans le code produit, dans l'ordre des marques. */
const conditions = (code: string, motif: (i: number) => RegExp) => CONDITIONS.map(([c], i) => { const m = motif(i).exec(code); expect(m, c).toBeTruthy(); return m![1]!; });

const executer = (nom: string, preparer: (dossier: string) => [string, string[]]) => {
  const dossier = mkdtempSync(join(tmpdir(), `humalis-negation-${nom}-`));
  try {
    const [commande, args] = preparer(dossier);
    const r = spawnSync(commande, args, { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
    const lignes = r.stdout.trim().split(/\r?\n/);
    for (const [i, c] of CAS.entries()) for (const [k, [phrase]] of CONDITIONS.entries()) expect(`${phrase} : ${lignes[i]?.[k]}`, `${JSON.stringify(c)} ${r.stderr}`).toBe(`${phrase} : ${attendu[i]![k]}`);
  } finally { rmSync(dossier, { recursive: true, force: true }); }
};
const construire = (commande: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) => {
  const r = spawnSync(commande, args, { cwd, encoding: 'utf8', timeout: 180_000, env });
  expect(r.status, r.stdout + r.stderr).toBe(0);
};

describe('une condition niée dit le contraire, quand elle s’exécute', () => {
  it('sur le web et le bureau', () => {
    const code = genererProjetMoteur(application(), options).get('src/couches/accueil.js') as string;
    const tests = [...code.matchAll(/\bsi\(r\[\d+\], \(\) => (.*) \? 0 : -1, \[/g)].map((m) => m[1]!);
    expect(tests).toHaveLength(CONDITIONS.length);
    const calme = /const calme = calcul\(\(\) => (.*)\);/.exec(code)![1]!;
    const jouer = new Function('clesReq', 'oui', 'n', 'mot', 'egauxHumalis', `const calme = () => ${calme}; return [${tests.join(', ')}].map((x) => (x ? 'V' : 'F')).join('');`);
    for (const [i, c] of CAS.entries()) expect(jouer({ v: { statut: c.statut, message: '' } }, { v: c.oui }, { v: 3 }, { v: 'abc' }, Object.is), JSON.stringify(c)).toBe(attendu[i]);
  });
  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('sur iPhone, iPad et Mac', () => executer('swift', (d) => {
    const code = [...genererProjetApple(application(), options).fichiers].find(([n]) => /PageAccueil\.swift$/.test(n))![1] as string;
    const tests = conditions(code, (i) => new RegExp(`if (.*) \\{\\n(?:\\s*#.*\\n)*\\s*Text\\(verbatim: "marque${i}"`));
    const calme = /var calme: Bool \{ (.*) \}/.exec(code)![1]!;
    writeFileSync(join(d, 'main.swift'), `import Foundation\nenum Statut { case rien, chargement, erreur, introuvable, vu }\nstruct Etat { var statut = Statut.rien }\nstruct Page {\n  var etatCles = Etat()\n  var oui = true, n = 3.0, mot = "abc"\n  var calme: Bool { ${calme} }\n  func lire() -> String { [${tests.join(', ')}].map { $0 ? "V" : "F" }.joined() }\n}\nfor (s, o) in [${CAS.map((c) => `(Statut.${c.statut || 'rien'}, ${c.oui})`).join(', ')}] { print(Page(etatCles: Etat(statut: s), oui: o).lire()) }\n`.replaceAll('etatCles', /(\w+)\.statut == \.erreur/.exec(code)![1]!));
    construire('swiftc', ['-module-cache-path', join(d, 'cache'), 'main.swift', '-o', 'essai'], d);
    return [join(d, 'essai'), []];
  }), 240_000);
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('sur Android', () => executer('kotlin', (d) => {
    if ('raison' in jvm) return ['true', []];
    const code = [...genererProjetAndroid(application(), options).fichiers].find(([n]) => /PageAccueil\.kt$/.test(n))![1] as string;
    const tests = conditions(code, (i) => new RegExp(`if \\((.*)\\) \\{\\n\\s*Text\\("marque${i}"`));
    const etat = /(\w+)\.statut == "erreur"/.exec(code)![1]!;
    const calme = /fun calme\(\): Any\? = (.*)/.exec(code)![1]!;
    writeFileSync(join(d, 'Essai.kt'), `class Etat(val statut: String)
fun vrai(v: Any?) = v == true
fun estVide(v: Any?) = v == null || v == ""
fun contient(a: Any?, b: Any?) = a.toString().contains(b.toString())
fun egal(a: Any?, b: Any?) = a == b
fun plusGrandHumalis(a: Any?, b: Any?) = (a as Double) > (b as Double)
fun auPlusHumalis(a: Any?, b: Any?) = (a as Double) <= (b as Double)
fun lire(${etat}: Etat, oui: Any?): String {
    val n: Any? = 3.0
    val mot: Any? = "abc"
    fun calme(): Any? = ${calme}
    return listOf(${tests.join(', ')}).joinToString("") { if (it) "V" else "F" }
}
fun main() { for ((s, o) in listOf(${CAS.map((c) => `${JSON.stringify(c.statut)} to ${c.oui}`).join(', ')})) println(lire(Etat(s), o)) }
`);
    construire(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Essai.kt'], d);
    return [jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), 'EssaiKt']];
  }), 240_000);
  const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
  it.skipIf(!spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)))('sur Windows', () => executer('cs', (d) => {
    const code = [...genererProjetWindows(application(), options).fichiers].find(([n]) => /PageAccueil\.cs$/.test(n))![1] as string;
    const tests = conditions(code, (i) => new RegExp(`UI\\.Si\\(\\(\\) => (.*), \\(\\) =>\\s*UI\\.Texte\\(\\(\\) => "marque${i}"`));
    writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType></PropertyGroup></Project>');
    const calme = /object\? calme => (.*);/.exec(code);
    writeFileSync(join(d, 'Program.cs'), `using System;\nusing System.Linq;\nforeach (var (s, o) in new[] { ${CAS.map((c) => `(${JSON.stringify(c.statut)}, ${c.oui})`).join(', ')} }) Console.WriteLine(new Page { S = s, oui = new B(o) }.Lire());
record B(object V) { public object Lire() => V; }
record E(string S) { public bool Est(string e) => S == e; }
static class V { public static bool B(object v) => v is true; public static bool Vide(object v) => v is null or ""; public static bool Egal(object a, object b) => Equals(a, b); public static bool Contient(object a, object b) => (a + "").Contains(b + ""); public static bool PlusGrand(object a, object b) => (double)a > (double)b; public static bool AuPlus(object a, object b) => (double)a <= (double)b; }
class Page { public string S = ""; public B oui; B n = new(3.0), mot = new("abc"); E Etat(string _) => new(S); object calme => ${calme![1]};
public string Lire() => string.Concat(new[] { ${tests.join(', ')} }.Select(x => x ? "V" : "F")); }\n`);
    construire(DOTNET, ['build', '-v', 'q', '-o', 'sortie', '-p:UseSharedCompilation=false'], d, { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' });
    return [DOTNET, [join('sortie', 'Essai.dll')]];
  }), 240_000);
});
