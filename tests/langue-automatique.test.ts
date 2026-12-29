import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LANGUES_KT } from '../src/cibles/android/bibliotheque.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { LANGUES_SWIFT } from '../src/cibles/apple/systeme.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { erreurs, programme } from './analyse/aide.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';
import { avecDotnet } from './api-existante/api-simple.js';
import { construireWeb, ecrireStatique, playwright, projetWeb, SANS_NAVIGATEUR, servir, siteStatique, type Site } from './revue-400/aide-z7.js';

/** « changer langue par automatique » : le choix gardé s'efface, la langue de l'appareil revient ; « si langue est automatique » le dit. */
const LANGUES = ['langues :', '>francais', '>anglais'];
const SOURCE = programme(
  ...LANGUES, 'page "accueil" a l\'adresse "/" :', '>titre "Bonjour" en anglais "Hello"',
  '>bouton "FR" sans traduction', '>quand l\'utilisateur clique sur "FR" :', '>>changer langue par francais',
  '>bouton "AUTO" sans traduction', '>quand l\'utilisateur clique sur "AUTO" :', '>>changer langue par automatique',
  '>si langue est automatique :', '>>texte "[suit]" sans traduction', '>sinon :', '>>texte "[choisie]" sans traduction',
  '>si langue n\'est pas automatique :', '>>texte "[fixe]" sans traduction',
  '>si langue est anglais :', '>>texte "[en]" sans traduction',
);
const app = () => compiler(SOURCE).application!;

describe('changer langue par automatique — la phrase', () => {
  it('se lit, avec sa condition', () => {
    expect(erreurs(SOURCE)).toEqual([]);
    const vue = JSON.stringify(app().ecrans);
    expect(vue).toContain('"type":"langue","code":"automatique"');
    expect(vue).toContain('"gauche":{"type":"langueAutomatique"},"operateur":"vrai"');
    expect(vue).toContain('"gauche":{"type":"langueAutomatique"},"operateur":"faux"');
  });
  it('deux variables du programme qui portent ces noms se comparent entre elles', () => {
    const source = (...tete: string[]) => programme(...tete, 'page "a" :', '>variable langue = "x"', '>variable automatique = "x"', '>titre "T"', '>si langue est automatique :', '>>texte "même"', '>si langue n\'est pas automatique :', '>>texte "autre"').replaceAll(/"(T|même|autre)"/g, '"$1" sans traduction');
    // (Avec un bloc « langues », ce nom est déjà réservé.)
    for (const s of [source()]) {
      expect(erreurs(s)).toEqual([]);
      const vue = JSON.stringify(compiler(s).application!.ecrans[0]!.vue);
      expect(vue).not.toContain('langueAutomatique');
      expect(vue).toContain('"gauche":{"type":"variable","nom":"langue"},"operateur":"egal","droite":{"type":"variable","nom":"automatique"}');
    }
  });
  it('demande un bloc « langues » ; une langue inconnue propose aussi « automatique »', () => {
    expect(erreurs(programme('page "a" :', '>bouton "B"', '>quand l\'utilisateur clique sur "B" :', '>>changer langue par automatique')).join()).toMatch(/déclarez d'abord les langues/);
    expect(erreurs(programme(...LANGUES, 'page "a" :', '>bouton "B" en anglais "B"', '>quand l\'utilisateur clique sur "B" :', '>>changer langue par klingon')).join()).toMatch(/francais ou anglais, ou automatique/);
  });
  it('la condition demande le bloc aussi', () => {
    expect(erreurs(programme('page "a" :', '>titre "A"', '>si langue est automatique :', '>>texte "oui"')).join()).toMatch(/déclarez d'abord les langues/);
  });
});

describe('changer langue par automatique — les applications', () => {
  const o = { nom: 'Essai', source: 'a.humalis' } as never;
  const tout = (f: Map<string, unknown>, fin: string) => [...f].filter(([n]) => n.endsWith(fin)).map(([, c]) => String(c)).join('\n');
  it('chaque projet appelle le retour à la langue de l’appareil', () => {
    expect(tout(genererProjetApple(app(), o).fichiers, '.swift')).toContain('Langues.commun.suivreAppareil()');
    expect(tout(genererProjetAndroid(app(), o).fichiers, '.kt')).toContain('Langues.suivreAppareil()');
    expect(tout(genererProjetWindows(app(), o).fichiers, '.cs')).toContain('Langues.SuivreAppareil();');
  });

  const ATTENDU = ['en true', 'fr false', 'en true', 'rien'];
  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Swift, exécuté', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-langue-swift-'));
    try {
      writeFileSync(join(d, 'main.swift'), `${LANGUES_SWIFT.slice(0, LANGUES_SWIFT.indexOf('/** « selecteur de langue »') > 0 ? LANGUES_SWIFT.indexOf('/** « selecteur de langue »') : undefined)}
enum Configuration { static let langues: [(code: String, nom: String)] = [("fr", "Français"), ("en", "English")]; static let langueEnvoyee = "fr" }
UserDefaults.standard.removeObject(forKey: "humalis:langue")
@MainActor func jouer() {
let l = Langues.commun
print(l.code, l.automatique)
l.changer("fr"); print(l.code, l.automatique)
l.suivreAppareil(); print(l.code, l.automatique)
}
await jouer()
print(UserDefaults.standard.string(forKey: "humalis:langue") ?? "rien")
`);
      const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(d, 'cache'), 'main.swift', '-o', 'essai'], { cwd: d, encoding: 'utf8' });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(join(d, 'essai'), ['-AppleLanguages', '(en)'], { encoding: 'utf8', env: { ...process.env, CFFIXED_USER_HOME: d } });
      expect(r.stdout.trim().split('\n'), r.stderr).toEqual(ATTENDU);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin, exécuté', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-langue-kt-'));
    try {
      const objet = /object Langues \{[\s\S]*?\n\}\n/.exec(LANGUES_KT)![0].replace('LANGUES_DU_SITE', 'listOf("fr" to "Français", "en" to "English")');
      writeFileSync(join(d, 'Essai.kt'), `import java.util.Locale
var garde: Any? = null
class EtatMemorise(val cle: String, depart: Any?) {
    operator fun getValue(ici: Any?, p: kotlin.reflect.KProperty<*>): Any? = garde
    operator fun setValue(ici: Any?, p: kotlin.reflect.KProperty<*>, v: Any?) { garde = v }
}
${objet}
fun main() {
    Locale.setDefault(Locale.ENGLISH)
    println(Langues.code + " " + Langues.automatique)
    Langues.changer("fr"); println(Langues.code + " " + Langues.automatique)
    Langues.suivreAppareil(); println(Langues.code + " " + Langues.automatique)
    println(garde ?: "rien")
}
`);
      expect(executerKotlinJvm(jvm, d, ['Essai.kt'], 'EssaiKt').trim().split('\n')).toEqual(ATTENDU);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);

  it.skipIf(!avecDotnet)('C#, exécuté', () => {
    const systeme = String([...genererProjetWindows(app(), o).fichiers].find(([n]) => n.endsWith('/Systeme.cs'))![1]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-langue-cs-'));
    try {
      writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(d, 'Program.cs'), `using System;
using System.Collections.Generic;
using System.Linq;
System.Globalization.CultureInfo.CurrentUICulture = new System.Globalization.CultureInfo("en-GB");
Langues.Toutes = new[] { ("fr", "Français"), ("en", "English") };
Langues.Initialiser();
void Dire() => Console.WriteLine(Langues.Actuelle + " " + (Langues.Automatique ? "true" : "false"));
Dire(); Langues.Changer("fr"); Dire(); Langues.SuivreAppareil(); Dire();
Console.WriteLine(Memoire.Lire("humalis:langue") ?? "rien");
public sealed class Signal { object? v; public Signal(object? d = null) { v = d; } public object? Lire() => v; public void Ecrire(object? n) => v = n; }
public static class V { public static System.Globalization.CultureInfo Fr => System.Globalization.CultureInfo.InvariantCulture; }
public static class SaisiesGardees { public static Dictionary<string, object?> Relever() => new(); }
public static class Routeur { public static void Redessiner(Dictionary<string, object?> ecrit) { } }
public static class Memoire { static readonly Dictionary<string, object?> d = new(); public static object? Lire(string c) => d.GetValueOrDefault(c); public static void Ecrire(string c, object? v) => d[c] = v; }
${/public static class Langues\r?\n\{[\s\S]*?\n\}/.exec(systeme)![0]}
`);
      const r = spawnSync(process.env.HUMALIS_DOTNET ?? 'dotnet', ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { cwd: d, encoding: 'utf8', timeout: 180_000 });
      expect(r.stdout.trim().split(/\r?\n/), r.stdout + r.stderr).toEqual(ATTENDU);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
});

describe.skipIf(SANS_NAVIGATEUR).each(['web', 'statique'] as const)('changer langue par automatique — dans un navigateur, cible %s', (cible) => {
  let site: Site, nav: any;
  beforeAll(async () => {
    site = await servir(cible === 'web' ? await construireWeb('langue-auto', projetWeb(SOURCE)) : ecrireStatique('langue-auto-statique', siteStatique(SOURCE)), { entetes: false });
    nav = await (playwright() as any).chromium.launch();
  }, 180_000);
  afterAll(async () => { await nav?.close(); await site?.fermer(); });

  it('le choix se garde, puis s’efface, et la langue du navigateur revient', async () => {
    const p = await (await nav.newContext({ locale: 'en-GB' })).newPage();
    await p.goto(site.url);
    const lu = async (oui: string[], non: string[]) => {
      for (const t of oui) await p.getByText(t, { exact: true }).waitFor({ timeout: 5000 });
      for (const t of non) expect(await p.getByText(t, { exact: true }).count(), t).toBe(0);
    };
    await lu(['Hello', '[suit]', '[en]'], ['[choisie]', '[fixe]']);
    await p.getByRole('button', { name: 'FR' }).click();
    await lu(['Bonjour', '[choisie]', '[fixe]'], ['[suit]', '[en]']);
    await p.reload();
    await lu(['Bonjour', '[choisie]'], ['[suit]']);
    await p.getByRole('button', { name: 'AUTO' }).click();
    await lu(['Hello', '[suit]', '[en]'], ['[choisie]', '[fixe]']);
    expect(await p.evaluate(() => [document.documentElement.lang, localStorage.length])).toEqual(['en', 0]);
    await p.reload();
    await lu(['Hello', '[suit]'], ['[choisie]']);
  }, 60_000);
});

describe('changer langue par automatique — un site avec une adresse par langue', () => {
  it('mène à l’adresse de la langue du navigateur', () => {
    const outils = String(projetWeb(SOURCE.replace(programme(...LANGUES), 'langues : francais, anglais avec adresse par langue'), { adresse: 'https://exemple.org' }).get('src/humalis/outils.js'));
    expect(outils).toContain('if (code === \'automatique\') code = langueDuNavigateur();');
  });
});
