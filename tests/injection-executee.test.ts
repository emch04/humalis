import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { parseSync } from 'rolldown/utils';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet } from './api-existante/api-simple.js';

/**
 * Des textes piégés, compilés puis exécutés par le vrai compilateur de chaque cible. Chaque chaîne du code produit est rendue par le
 * programme : elle doit redonner le texte de l'auteur, au caractère près, et rien d'autre ne doit s'être écrit ni arrêté.
 */
const PIEGES = [
  '\\(print("PRIS"))', '\\\\(print("PRIS"))', '$PRIS', '$$PRIS', '#PRIS', '") + print("PRIS") + ("', '*/ PRIS /*', '"""', 'fin \\\\', '\\u0022', '%@ %s %d', '</string><script>PRIS</script>', '&lt&#34', "'",
  'a\u0085b', 'a\u2028b\u2029c', 'a\u0007\u001bb', 'a\u202eb', 'é👩‍👧\u0301', '<!--', ']]>', 'a\tb',
];
/** Un texte écrit dans un programme Humalis : seul le guillemet s'y protège ; une barre y est une barre. */
const enHumalis = (t: string) => t.replace(/"/g, '\\"');
/** Entre accents graves, les accolades sont recopiées : « ${…} » arrive en entier jusqu'au code produit. */
const CODE = '${PRIS()}', CODE_SWIFT = '\\(PRIS())';
const D = 'dessinee pour 390 par 844';
const SOURCE = [
  'langues : francais, anglais', '',
  "onglets de l'application :", ...PIEGES.slice(0, 5).map((p) => `    onglet "${enHumalis(p)}" en anglais "${enHumalis(p)}" vers "accueil" avec icone "maison" sur ios et android`), '',
  'ouverture pendant 1 seconde :', `    texte "${enHumalis(PIEGES[5]!)}"`, '',
  `page "accueil" ${D} :`, '    titre "A"', ...PIEGES.map((p) => `    texte "${enHumalis(p)}"`), `    texte "\`${CODE}\` et \`${CODE_SWIFT}\`"`, '',
].join('\n');
const { application, diagnostics } = compiler(SOURCE);
const options = { nom: 'Essai', source: 'a.humalis', identifiant: 'fr.essai' } as never;
const fichiersDe = (faire: unknown) => { const s = (faire as (a: unknown, o: unknown) => { fichiers?: Map<string, unknown> } & Map<string, unknown>)(application, options); return (s.fichiers ?? s) as Map<string, unknown>; };
/** Les chaînes de la page produite, telles qu'elles sont écrites dans son code. */
const chainesDe = (code: string) => [...new Set(code.match(/"(?:\\[\s\S]|[^"\\\n])*"/g) ?? [])];
const lire = (f: Map<string, unknown>, fin: string) => String([...f].find(([n]) => n.endsWith(fin))![1]);
/** Ce que chaque programme écrit : une ligne de codes UTF-16 par chaîne. */
const codes = (t: string) => Array.from({ length: t.length }, (_, i) => t.charCodeAt(i)).join(' ');
const verifier = (r: { status: number | null; stdout: string; stderr: string }, chaines: string[]) => {
  expect(r.status, r.stderr.slice(0, 800)).toBe(0);
  const lignes = r.stdout.trimEnd().split('\n').map((l) => l.trimEnd());
  expect(lignes).toHaveLength(chaines.length);
  // Dans une page dessinée, un code garde sa phrase, entre deux signes que le moteur retire en l'affichant.
  const marquee = `\uE011${CODE}\uE012 et \uE011${CODE_SWIFT}\uE012`;
  // C# écrit la phrase en morceaux, chaque code entier dans le sien.
  const enMorceaux = [CODE, CODE_SWIFT].every((c) => lignes.includes(codes(`\uE011${c}\uE012`)));
  if (enMorceaux || lignes.includes(codes(marquee))) lignes.push(codes(`\`${CODE}\` et \`${CODE_SWIFT}\``));
  for (const p of [...PIEGES, ...(lignes.some((l) => l === codes(CODE)) ? [CODE, CODE_SWIFT] : lignes.some((l) => l === codes(`${CODE} et ${CODE_SWIFT}`)) ? [] : [`\`${CODE}\` et \`${CODE_SWIFT}\``])]) expect(lignes, JSON.stringify(p)).toContain(codes(p));
};
const dans = <T>(faire: (d: string) => T): T => { const d = mkdtempSync(join(tmpdir(), 'humalis-injection-')); try { return faire(d); } finally { rmSync(d, { recursive: true, force: true }); } };

describe('des textes piégés, compilés et exécutés', () => {
  it('le programme piégé est accepté', () => { expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} ${d.message}`)).toEqual([]); });

  it.skipIf(!avecSwift)('Swift : chaque texte revient tel quel', () => dans((d) => {
    const chaines = chainesDe(lire(fichiersDe(genererProjetApple), 'PageAccueil.swift'));
    writeFileSync(join(d, 'main.swift'), `let toutes: [String] = [\n${chaines.join(',\n')}\n]\nfor t in toutes { print(t.utf16.map { String($0) }.joined(separator: " ")) }\n`);
    const c = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8', timeout: 120_000 });
    expect(c.status, c.stderr.slice(0, 800)).toBe(0);
    verifier(spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 20_000 }), chaines);
  }), 200_000);

  it.skipIf('raison' in jvm)('Kotlin : chaque texte revient tel quel', () => dans((d) => {
    if ('raison' in jvm) return;
    const chaines = chainesDe(lire(fichiersDe(genererProjetAndroid), 'PageAccueil.kt'));
    writeFileSync(join(d, 'Essai.kt'), `fun main() { for (t in listOf<String>(\n${chaines.join(',\n')}\n)) println(t.map { it.code }.joinToString(" ")) }\n`);
    const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', join(d, 'essai.jar'), join(d, 'Essai.kt')], { encoding: 'utf8', timeout: 180_000 });
    expect(c.status, c.stderr.slice(0, 800)).toBe(0);
    verifier(spawnSync(jvm.java, ['-cp', [join(d, 'essai.jar'), ...jvm.dependances].join(delimiter), 'EssaiKt'], { encoding: 'utf8', timeout: 30_000 }), chaines);
  }), 260_000);

  it.skipIf(!avecDotnet)('C# : chaque texte revient tel quel', () => dans((d) => {
    const chaines = chainesDe(lire(fichiersDe(genererProjetWindows), 'PageAccueil.cs'));
    writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType></PropertyGroup></Project>');
    writeFileSync(join(d, 'Program.cs'), `using System; using System.Linq;\nforeach (var t in new string[] {\n${chaines.join(',\n')}\n}) Console.WriteLine(string.Join(" ", t.Select(c => (int)c)));\n`);
    verifier(spawnSync(process.env.HUMALIS_DOTNET ?? 'dotnet', ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: d, encoding: 'utf8', timeout: 180_000, env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } }), chaines);
  }), 200_000);

  it.skipIf(manqueCompose() !== null)('l’application Android entière se compile, onglets et ouverture compris', () => { expect(compilerCompose(fichiersDe(genererProjetAndroid))).toEqual([]); }, 300_000);

  it('les scripts du site se lisent sans faute, et ses pages ne portent aucun script de trop', () => {
    const f = [...fichiersDe(genererProjetMoteur)].map(([n, t]) => [n, String(t)] as const);
    expect(parseSync('a.ts', 'let a = "x;').errors).toHaveLength(1);
    for (const [n, t] of f.filter(([n]) => /\.(ts|js|mjs)$/.test(n))) {
      expect(parseSync(n, t).errors.map((x) => `${n} ${x.message}`)).toEqual([]);
    }
    expect(f.filter(([n]) => n.endsWith('.html')).filter(([, t]) => t.includes('<script>PRIS')).map(([n]) => n)).toEqual([]);
  });

  it.skipIf(spawnSync('xmllint', ['--version']).status !== 0)('le XML d’Android et les réglages d’Apple sont bien formés', () => dans((d) => {
    const xml = [...fichiersDe(genererProjetAndroid), ...fichiersDe(genererProjetApple)].filter(([n]) => /\.(xml|plist|entitlements|xcprivacy)$/.test(n));
    expect(xml.length).toBeGreaterThan(5);
    for (const [n, t] of xml) {
      const chemin = join(d, 'f.xml');
      writeFileSync(chemin, String(t));
      const r = spawnSync('xmllint', ['--noout', '--nonet', chemin], { encoding: 'utf8' });
      expect(`${n} ${r.status} ${r.stderr}`).toBe(`${n} 0 `);
    }
  }));
});
