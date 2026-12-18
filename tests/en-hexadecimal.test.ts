import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme, erreurs } from './analyse/aide.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

/**
 * « en hexadecimal de t » : les octets UTF-8 du texte, chacun en deux chiffres hexadécimaux minuscules. Sert à envoyer
 * un JSON (« en hexadecimal de (en json de signature) ») à un serveur dont le pare-feu lit mal le base64url.
 */
const CAS: [string, string][] = [['Aé', '41c3a9'], ['', ''], ['😀', 'f09f9880'], ['a--b', '612d2d62'], ['a b', '612062']];
const options = { nom: 'hexa', source: 'hexa.humalis', adresse: 'https://hexa.exemple.org' };
const tout = (f: Map<string, unknown>, motif: RegExp) => [...f].filter(([n, c]) => motif.test(n) && typeof c === 'string').map(([, c]) => String(c)).join('\n');

describe('en hexadecimal de : l’analyse', () => {
  it('un texte ou des octets donnent un texte', () => {
    expect(erreurs(programme('programme :', '>variable t = en hexadecimal de "Aé"', '>variable o = en hexadecimal de (octets de "Aé")', '>afficher "{t} {o}"'))).toEqual([]);
  });

  it('le JSON d’une réponse signée, envoyé à une source', () => {
    const source = programme(
      'source "centrale" :',
      '>adresse "https://api.exemple.org"',
      '>session astratra',
      '>donnee ordre :',
      '>>action : texte',
      '>route "actions/signer" :',
      '>>creer ordre',
      'page "p" :',
      '>variable defi = rien',
      '>variable signature = rien',
      '>titre "P"',
      '>bouton "Go"',
      '>quand l\'utilisateur clique sur "Go" :',
      '>>signer defi avec cle d\'acces dans signature',
      '>>calcul reponse_hex = en hexadecimal de (en json de signature)',
      '>>envoyer requete vers "actions/signer" de la source "centrale" avec reponseHex = reponse_hex',
    );
    expect(erreurs(source)).toEqual([]);
  });

  it('un nombre est refusé avec la ligne', () => {
    expect(erreurs(programme('programme :', '>afficher en hexadecimal de 255')).join('\n')).toMatch(/« en hexadecimal de » attend un texte ou des octets/);
  });
});

describe('en hexadecimal de : exécuté', () => {
  it('le web et Node (programme)', () => {
    const r = compiler(programme('programme :', ...CAS.flatMap(([t], i) => [`>variable t${i} = ${JSON.stringify(t)}`, `>afficher "[{en hexadecimal de t${i}}]"`]), '>afficher en hexadecimal de (octets de "Aé")'));
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-hexa-'));
    try {
      writeFileSync(join(d, 'programme.mjs'), genererProgramme(r.application!, options).get('programme.mjs')!);
      const fini = spawnSync(process.execPath, ['programme.mjs'], { cwd: d, encoding: 'utf8' });
      expect(fini.stdout.trim().split('\n')).toEqual([...CAS.map(([, h]) => `[${h}]`), '41c3a9']);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  });

  it('la page web appelle la même fonction', () => {
    const r = compiler(programme('page "p" :', '>variable motif = "Aé"', '>titre "P"', '>texte "{en hexadecimal de motif}"'));
    const f = genererProjetMoteur(r.application!, options);
    expect(String(f.get('src/couches/p.js'))).toContain('enHexadecimalHumalis(motif.v)');
  });

  const page = () => compiler(programme('page "p" :', '>variable motif = "Aé"', '>titre "P"', '>texte "{en hexadecimal de motif}"')).application!;

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Apple (Swift exécuté)', () => {
    const swift = tout(genererProjetApple(page(), options).fichiers, /\.swift$/);
    expect(swift).toMatch(/enHexadecimalHumalis\((ValeurHumalis\()?motif\b/);
    const corps = /func enHexadecimalHumalis\(_ texte: String\) -> String \{[^\n]*\}\n/.exec(swift)![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-hexa-swift-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation\n${corps}\n${CAS.map(([t]) => `print("[" + enHexadecimalHumalis(${JSON.stringify(t)}) + "]")`).join('\n')}\n`);
      const r = spawnSync('swiftc', ['-module-cache-path', join(d, 'cache'), join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
      expect(r.status, r.stderr).toBe(0);
      expect(spawnSync(join(d, 'programme'), { encoding: 'utf8' }).stdout.trim().split('\n')).toEqual(CAS.map(([, h]) => `[${h}]`));
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Android (Kotlin exécuté)', () => {
    const kt = tout(genererProjetAndroid(page(), options as never).fichiers, /\.kt$/);
    expect(kt).toContain('enHexadecimalHumalis(motif)');
    const corps = /fun enHexadecimalHumalis\(t: Any\?\): String = [^\n]*\n/.exec(kt)![0];
    const d = mkdtempSync(join(tmpdir(), 'humalis-hexa-kt-'));
    try {
      writeFileSync(join(d, 'Hexa.kt'), `fun donneesOctetsHumalis(v: Any?): ByteArray = v as? ByteArray ?: v.toString().toByteArray(Charsets.UTF_8)\n${corps}\nfun main() {\n${CAS.map(([t]) => `    println("[" + enHexadecimalHumalis(${JSON.stringify(t).replace(/\$/g, '\\$')}) + "]")`).join('\n')}\n}\n`);
      expect(executerKotlinJvm(jvm, d, ['Hexa.kt'], 'HexaKt').trim().split('\n')).toEqual(CAS.map(([, h]) => `[${h}]`));
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);

  const dotnet = process.env.HUMALIS_DOTNET || 'dotnet';
  it.skipIf(spawnSync(dotnet, ['--version']).status !== 0)('Windows (C# exécuté, Valeurs.cs produit)', () => {
    const fichiers = genererProjetWindows(page(), options as never).fichiers;
    expect(tout(fichiers, /\.cs$/)).toContain('V.EnHexadecimal(');
    const valeurs = [...fichiers].find(([n]) => n.endsWith('/Valeurs.cs'))![1] as string;
    const d = mkdtempSync(join(tmpdir(), 'humalis-hexa-cs-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>${process.env.HUMALIS_DOTNET_TFM || 'net10.0'}</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings></PropertyGroup></Project>\n`);
      writeFileSync(join(d, 'Valeurs.cs'), valeurs);
      writeFileSync(join(d, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues\n{\n    public static string Actuelle => "fr";\n    public static System.Globalization.CultureInfo Culture => V.Fr;\n    public static string T(params (string code, string texte)[] versions) => versions.Length > 0 ? versions[0].texte : "";\n}\n');
      writeFileSync(join(d, 'Programme.cs'), `namespace Humalis;\npublic static class Programme\n{\n    public static void Main()\n    {\n        System.Console.OutputEncoding = System.Text.Encoding.UTF8;\n${CAS.map(([t]) => `        System.Console.WriteLine("[" + V.EnHexadecimal(${JSON.stringify(t)}) + "]");`).join('\n')}\n    }\n}\n`);
      const r = spawnSync(dotnet, ['run', '--project', join(d, 'Essai.csproj'), '-v', 'q', '-p:UseSharedCompilation=false'], { encoding: 'utf8', timeout: 400_000 });
      expect(r.status, r.stdout + r.stderr).toBe(0);
      expect(r.stdout.trim().split('\n').filter((l) => l.startsWith('['))).toEqual(CAS.map(([, h]) => `[${h}]`));
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 500_000);
});
