import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';

const SOURCE = `page "flux" :
    titre "Flux XML"
    quand la page se charge :
        essayer :
            variable racine = lire xml "<flux version='1'>avant<article>Milieu</article>après</flux>"
            variable nom = racine.nom
            si racine a l'attribut "version" :
                variable version = attribut "version" de racine
            pour chaque article dans enfants "article" de racine :
                variable contenu = texte de article
            variable directs = enfants de racine
            variable enchaines = enfants "article" de premier enfant "absent" de racine
            variable premier = premier enfant "article" de racine
            si premier est pas rien :
                variable element_lu = premier.nom
            variable branche = xml "dossier" avec attribut "id" vaut "42" et attribut "etat" vaut "ouvert" avec texte "A & B"
            ajouter branche a racine
            variable document_xml = en xml de racine
        si erreur :
            variable message = raison
`;

function applicationXml() {
  const resultat = compiler(SOURCE);
  expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return resultat.application!;
}

const OPTIONS = { nom: 'flux', source: 'flux.humalis' };
const CIBLES = [
  ['Apple', genererProjetApple, '.swift', 'XMLParser'],
  ['Android', genererProjetAndroid, '.kt', 'XmlPullParser'],
  ['Windows', genererProjetWindows, '.cs', 'DtdProcessing.Prohibit'],
] as const;

describe('génération XML native', () => {
  it.each(CIBLES)('%s émet le lecteur et raccorde toutes les opérations de la page', (_nom, generer, extension, lecteur) => {
    const resultat = generer(applicationXml(), OPTIONS);
    expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = [...resultat.fichiers].filter(([nom]) => nom.endsWith(extension));
    const bibliotheque = fichiers.find(([nom]) => nom.endsWith(`XmlHumalis${extension}`))?.[1];
    expect(bibliotheque).toContain(lecteur);
    const page = fichiers.find(([nom]) => /PageFlux\./.test(nom))?.[1];
    if (extension === '.kt') expect(bibliotheque?.match(/^package .+$/m)?.[0]).toBe(page?.match(/^package .+$/m)?.[0]);
    for (const operation of ['lire', 'nom', 'aAttribut', 'attribut', 'enfantsNom', 'texte', 'enfants', 'premierEnfant', 'creer', 'ajouter', 'ecrire']) {
      expect(page).toMatch(new RegExp(`XmlHumalis\\.${operation}\\(`, 'i'));
    }
    expect(page).not.toMatch(/XmlHumalis\.\w+\([^\n]*\d+f\b/);
    if (extension === '.swift') expect(page).toMatch(/XmlHumalis\.exiger\(XmlHumalis\.premierEnfant/);
  });
});

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const swiftDisponible = () => spawnSync(SWIFTC, ['-parse', '-'], {
  input: 'let valeur = 1', encoding: 'utf8',
}).status === 0;
const swiftTronc = `import Foundation
import Observation
protocol AffichableHumalis { var enTexteHumalis: String { get } }
enum ErreurHumalis: LocalizedError {
    case refus(String)
    var errorDescription: String? { if case .refus(let message) = self { return message }; return nil }
}
`;
const swiftEssais = String.raw`
func refus(_ extrait: String, _ operation: () throws -> Void) {
    do {
        try operation()
        fatalError("Le lecteur devait refuser : \(extrait)")
    } catch { precondition(error.localizedDescription.contains(extrait), error.localizedDescription) }
}

let doc = try XmlHumalis.lire("<flux version=''>avant<atom:article id='1'><titre>A &amp; B</titre></atom:article><![CDATA[ après <texte> ]]><atom:article id='2'/></flux>", 7)
precondition(doc.nom == "flux")
precondition(XmlHumalis.texte(doc, 7) == "avantA & B après <texte> ")
precondition(XmlHumalis.aAttribut(doc, "version", 7))
precondition(XmlHumalis.attribut("version", doc, 7) == "")
precondition(XmlHumalis.attribut("absent", doc, 7) == nil)
precondition(XmlHumalis.enfants(doc, 7).count == 2)
precondition(XmlHumalis.enfantsNom("atom:article", doc, 7).count == 2)
precondition(XmlHumalis.premierEnfant("absent", doc, 7) == nil)
let premier = XmlHumalis.premierEnfant("atom:article", doc, 7)!
precondition(XmlHumalis.nom(premier, 7) == "atom:article")
precondition(XmlHumalis.attribut("id", premier, 7) == "1")

let parent = try XmlHumalis.creer("dossier", "A < B & C\r", [["id", "\"valeur\"\t\n\r"]], 8)
let enfant = try XmlHumalis.creer("article", "Simple", [], 8)
try XmlHumalis.ajouter(enfant, parent, 8)
try XmlHumalis.ajouter(doc, enfant, 8)
let serialise = try XmlHumalis.ecrire(parent, 8)
precondition(serialise.hasPrefix("<?xml version=\"1.0\" encoding=\"UTF-8\"?>"))
precondition(serialise.contains("A &lt; B &amp; C&#13;"), "Échappement du texte")
precondition(serialise.contains("&quot;valeur&quot;"))
let relu = try XmlHumalis.lire(serialise, 8)
precondition(XmlHumalis.texte(relu, 8) == "A < B & C\rSimple", "L’ajout copie l’enfant")
precondition(XmlHumalis.attribut("id", relu, 8) == "\"valeur\"\t\n\r")

let declarationEnCommentaire = try XmlHumalis.lire("<!-- <!DOCTYPE exemple> --><flux><![CDATA[<!DOCTYPE exemple>]]></flux>", 9)
precondition(XmlHumalis.texte(declarationEnCommentaire, 9) == "<!DOCTYPE exemple>")
refus("ligne 41") { _ = try XmlHumalis.lire("<!DOCTYPE flux><flux />", 41) }
refus("DOCTYPE") { _ = try XmlHumalis.lire("<!DOCTYPE flux><flux />", 41) }
refus("ligne 42") { _ = try XmlHumalis.exiger(XmlHumalis.premierEnfant("absent", doc, 42), 42) }
refus("ligne 42") { _ = try XmlHumalis.lire("<flux><article></flux>", 42) }
refus("ligne 43") { _ = try XmlHumalis.lire("<flux/><autre/>", 43) }
refus("ligne 44") { _ = try XmlHumalis.creer("nom invalide", nil, [], 44) }
refus("ligne 45") { _ = try XmlHumalis.creer("flux", "texte\u{0}", [], 45) }
let maximum = String(repeating: "<n>", count: 256) + String(repeating: "</n>", count: 256)
let profond = try XmlHumalis.lire(maximum, 46)
refus("256") { _ = try XmlHumalis.lire("<n>" + maximum + "</n>", 47) }
refus("ligne 48") { try XmlHumalis.ajouter(profond, parent, 48) }
refus("ligne 49") { try XmlHumalis.ajouter(parent, parent, 49) }
let final = try XmlHumalis.ecrire(parent, 50)
precondition(final == serialise)
final class ObservationEssai: @unchecked Sendable { var changements = 0 }
let observation = ObservationEssai()
let racineObservee = try XmlHumalis.lire("<flux><groupe>avant</groupe></flux>", 51)
let groupe = XmlHumalis.premierEnfant("groupe", racineObservee, 51)!
withObservationTracking {
    precondition(XmlHumalis.texte(racineObservee, 51) == "avant")
} onChange: {
    observation.changements += 1
}
try XmlHumalis.ajouter(enfant, groupe, 51)
precondition(observation.changements == 1, "La vue qui lit le texte mélangé doit se redessiner.")
print("XML Swift vérifié")
`;

it.skipIf(!swiftDisponible())('Swift exécute le XML produit, les validations et les bornes', () => {
  const { fichiers } = genererProjetApple(applicationXml(), OPTIONS);
  const swift = [...fichiers].find(([nom]) => nom.endsWith('/Humalis/XmlHumalis.swift'))?.[1];
  expect(swift).toBeDefined();
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-xml-swift-'));
  try {
    const sources = [...fichiers].filter(([nom]) => nom.endsWith('.swift'));
    const noms = sources.map(([, code], i) => {
      const nom = `produit-${i}.swift`;
      writeFileSync(join(dossier, nom), code);
      return nom;
    });
    const parsing = spawnSync(SWIFTC, ['-parse', ...noms], { cwd: dossier, encoding: 'utf8' });
    expect(parsing.status, parsing.stderr).toBe(0);
    writeFileSync(join(dossier, 'XmlHumalis.swift'), swift!);
    writeFileSync(join(dossier, 'main.swift'), swiftTronc + swiftEssais);
    const compilerSwift = spawnSync(SWIFTC, ['-swift-version', '6', '-module-cache-path', join(dossier, 'modules'), 'XmlHumalis.swift', 'main.swift', '-o', 'essai'], {
      cwd: dossier, encoding: 'utf8', env: { ...process.env, CLANG_MODULE_CACHE_PATH: join(dossier, 'modules') },
    });
    expect(compilerSwift.status, compilerSwift.stderr).toBe(0);
    const execution = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8' });
    expect(execution.status, execution.stderr).toBe(0);
    expect(execution.stdout.trim()).toBe('XML Swift vérifié');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}, 30_000);

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const dotnetDisponible = () => spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((ligne) => /^10\./.test(ligne)) ?? false;
const projetCs = '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>';
const troncCs = `using System;
using System.Collections.Generic;
namespace Humalis;
public sealed class Liste : List<object?>
{
    public Liste() {}
    public Liste(IEnumerable<object?> valeurs) : base(valeurs) {}
}
public sealed class ErreurHumalis(string message) : Exception(message);
`;
const essaisCs = String.raw`
using System;
using Humalis;

void Verifier(bool vrai, string objet)
{
    if (!vrai) throw new Exception(objet);
}

void Refus(string extrait, Action action)
{
    try { action(); }
    catch (ErreurHumalis erreur)
    {
        Verifier(erreur.Message.Contains(extrait), erreur.Message);
        return;
    }
    throw new Exception("Le lecteur devait refuser : " + extrait);
}

var doc = XmlHumalis.Lire("<flux version=''>avant<atom:article id='1'><titre>A &amp; B</titre></atom:article><![CDATA[ après <texte> ]]><atom:article id='2'/></flux>", 7);
Verifier(XmlHumalis.Nom(doc, 7) == "flux", "nom littéral");
Verifier(XmlHumalis.Texte(doc, 7) == "avantA & B après <texte> ", "texte mêlé");
Verifier(XmlHumalis.AAttribut(doc, "version", 7), "attribut vide présent");
Verifier(XmlHumalis.Attribut("version", doc, 7) == "", "attribut vide");
Verifier(XmlHumalis.Attribut("absent", doc, 7) is null, "attribut absent");
Verifier(XmlHumalis.Enfants(doc, 7).Count == 2, "enfants directs");
Verifier(XmlHumalis.EnfantsNom("atom:article", doc, 7).Count == 2, "enfants de nom littéral");
Verifier(XmlHumalis.PremierEnfant("absent", doc, 7) is null, "enfant absent");
var premier = XmlHumalis.PremierEnfant("atom:article", doc, 7)!;
Verifier(XmlHumalis.Nom(premier, 7) == "atom:article", "préfixe retenu");
Verifier(XmlHumalis.Attribut("id", premier, 7) == "1", "premier enfant");

var parent = XmlHumalis.Creer("dossier", "A < B & C\r", new Liste { new Liste { "id", "\"valeur\"\t\n\r" } }, 8);
var enfant = XmlHumalis.Creer("article", "Simple", new Liste(), 8);
XmlHumalis.Ajouter(enfant, parent, 8);
XmlHumalis.Ajouter(doc, enfant, 8);
var serialise = XmlHumalis.Ecrire(parent, 8);
Verifier(serialise.StartsWith("<?xml version=\"1.0\" encoding=\"UTF-8\"?>"), "déclaration");
Verifier(serialise.Contains("A &lt; B &amp; C&#13;"), "texte échappé");
Verifier(serialise.Contains("&quot;valeur&quot;"), "attribut échappé");
var relu = XmlHumalis.Lire(serialise, 8);
Verifier(XmlHumalis.Texte(relu, 8) == "A < B & C\rSimple", "texte relu");
Verifier(XmlHumalis.Attribut("id", relu, 8) == "\"valeur\"\t\n\r", "attribut relu");
var commentaire = XmlHumalis.Lire("<!-- <!DOCTYPE exemple> --><flux><![CDATA[<!DOCTYPE exemple>]]></flux>", 9);
Verifier(XmlHumalis.Texte(commentaire, 9) == "<!DOCTYPE exemple>", "commentaire et CDATA");

Refus("ligne 41", () => XmlHumalis.Lire("<!DOCTYPE flux><flux />", 41));
Refus("DOCTYPE", () => XmlHumalis.Lire("<!DOCTYPE flux><flux />", 41));
Refus("ligne 42", () => XmlHumalis.Lire("<flux><article></flux>", 42));
Refus("ligne 43", () => XmlHumalis.Lire("<flux/><autre/>", 43));
Refus("ligne 44", () => XmlHumalis.Creer("nom invalide", null, new Liste(), 44));
Refus("ligne 45", () => XmlHumalis.Creer("flux", "texte\0", new Liste(), 45));
var maximum = string.Concat(System.Linq.Enumerable.Repeat("<n>", 256)) + string.Concat(System.Linq.Enumerable.Repeat("</n>", 256));
var profond = XmlHumalis.Lire(maximum, 46);
Refus("256", () => XmlHumalis.Lire("<n>" + maximum + "</n>", 47));
Refus("ligne 48", () => XmlHumalis.Ajouter(profond, parent, 48));
Refus("ligne 49", () => XmlHumalis.Ajouter(parent, parent, 49));
Verifier(XmlHumalis.Ecrire(parent, 50) == serialise, "ajout refusé atomique");
string observe = "";
var racineObservee = XmlHumalis.Lire("<flux><groupe>avant</groupe></flux>", 51);
var groupe = XmlHumalis.PremierEnfant("groupe", racineObservee, 51)!;
using var observation = new Effet(() => observe = XmlHumalis.Texte(racineObservee, 51));
Verifier(observe == "avant", "texte avant le changement");
XmlHumalis.Ajouter(XmlHumalis.Creer("nouveau", "+après", new Liste(), 51), groupe, 51);
Verifier(observe == "avant+après", "texte redessiné après le changement");
Console.WriteLine("XML C# vérifié");
`;

it.skipIf(!dotnetDisponible())('C# exécute le XML produit, les validations et les bornes', () => {
  const { fichiers } = genererProjetWindows(applicationXml(), OPTIONS);
  const cSharp = [...fichiers].find(([nom]) => nom.endsWith('Humalis/XmlHumalis.cs'))?.[1];
  expect(cSharp).toBeDefined();
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-xml-cs-'));
  try {
    writeFileSync(join(dossier, 'Essai.csproj'), projetCs);
    writeFileSync(join(dossier, 'XmlHumalis.cs'), cSharp!);
    const reactif = [...fichiers].find(([nom]) => nom.endsWith('Humalis/Reactif.cs'))?.[1];
    expect(reactif).toBeDefined();
    writeFileSync(join(dossier, 'Reactif.cs'), reactif!);
    writeFileSync(join(dossier, 'Types.cs'), troncCs);
    writeFileSync(join(dossier, 'Program.cs'), essaisCs);
    const execution = spawnSync(DOTNET, ['run', '--project', 'Essai.csproj'], {
      cwd: dossier, encoding: 'utf8', env: { ...process.env, DOTNET_CLI_HOME: dossier, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' },
    });
    expect(execution.status, execution.stderr + execution.stdout).toBe(0);
    expect(execution.stdout).toContain('XML C# vérifié');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}, 30_000);

const KOTLINC = process.env.HUMALIS_KOTLINC;
const SDK_ANDROID = process.env.HUMALIS_ANDROID_JAR;
const COMPOSE_KT = process.env.HUMALIS_COMPOSE_JAR;
const KXML = process.env.HUMALIS_KXML_JAR;
// Seul le point d'entrée de la fabrique Android est adapté pour la JVM de bureau.
// KXml2 2.3 ne traite pas la DTD et ne connaît pas la propriété de son fork Android.
const fabriqueKotlin = `package android.util

import org.kxml2.io.KXmlParser
import org.xmlpull.v1.XmlPullParser

object Xml {
    @JvmStatic fun newPullParser(): XmlPullParser {
        val lecteur = KXmlParser()
        return object : XmlPullParser by lecteur {
            override fun setFeature(nom: String, actif: Boolean) {
                if (nom == XmlPullParser.FEATURE_PROCESS_DOCDECL && !actif) return
                lecteur.setFeature(nom, actif)
            }
        }
    }
}
`;
const essaisKotlin = String.raw`import androidx.compose.runtime.snapshots.Snapshot

fun refus(extrait: String, action: () -> Unit) {
    try { action() }
    catch (erreur: ErreurHumalis) {
        check(erreur.raison.contains(extrait)) { erreur.raison }
        return
    }
    error("Le lecteur devait refuser : $extrait")
}

fun main() {
    val doc = XmlHumalis.lire("<flux version=''>avant<atom:article id='1'><titre>A &amp; B</titre></atom:article><![CDATA[ après <texte> ]]><atom:article id='2'/></flux>", 7.0)
    check(doc.nom == "flux")
    check(XmlHumalis.texte(doc, 7.0) == "avantA & B après <texte> ")
    check(XmlHumalis.aAttribut(doc, "version", 7.0))
    check(XmlHumalis.attribut("version", doc, 7.0) == "")
    check(XmlHumalis.attribut("absent", doc, 7.0) == null)
    check(XmlHumalis.enfants(doc, 7.0).size == 2)
    check(XmlHumalis.enfantsNom("atom:article", doc, 7.0).size == 2)
    check(XmlHumalis.premierEnfant("absent", doc, 7.0) == null)
    val premier = XmlHumalis.premierEnfant("atom:article", doc, 7.0)!!
    check(XmlHumalis.nom(premier, 7.0) == "atom:article")
    check(XmlHumalis.attribut("id", premier, 7.0) == "1")

    val parent = XmlHumalis.creer("dossier", "A < B & C\r", listOf(listOf("id", "\"valeur\"\t\n\r")), 8.0)
    val enfant = XmlHumalis.creer("article", "Simple", emptyList<Any?>(), 8.0)
    XmlHumalis.ajouter(enfant, parent, 8.0)
    XmlHumalis.ajouter(doc, enfant, 8.0)
    val serialise = XmlHumalis.ecrire(parent, 8.0)
    check(serialise.startsWith("<?xml version=\"1.0\" encoding=\"UTF-8\"?>"))
    check(serialise.contains("A &lt; B &amp; C&#13;"))
    check(serialise.contains("&quot;valeur&quot;"))
    val relu = XmlHumalis.lire(serialise, 8.0)
    check(XmlHumalis.texte(relu, 8.0) == "A < B & C\rSimple")
    check(XmlHumalis.attribut("id", relu, 8.0) == "\"valeur\"\t\n\r")

    val commentaire = XmlHumalis.lire("<!-- <!DOCTYPE exemple> --><flux><![CDATA[<!DOCTYPE exemple>]]></flux>", 9.0)
    check(XmlHumalis.texte(commentaire, 9.0) == "<!DOCTYPE exemple>")
    refus("ligne 41") { XmlHumalis.lire("<!DOCTYPE flux><flux />", 41.0) }
    refus("DOCTYPE") { XmlHumalis.lire("<!DOCTYPE flux><flux />", 41.0) }
    refus("ligne 42") { XmlHumalis.lire("<flux><article></flux>", 42.0) }
    refus("ligne 43") { XmlHumalis.lire("<flux/><autre/>", 43.0) }
    refus("ligne 44") { XmlHumalis.creer("nom invalide", null, emptyList<Any?>(), 44.0) }
    refus("ligne 45") { XmlHumalis.creer("flux", "texte\u0000", emptyList<Any?>(), 45.0) }
    refus("ligne 55") { XmlHumalis.lire("<![CDATA[ ]]><flux/>", 55.0) }
    refus("ligne 56") { XmlHumalis.lire("<flux/>&#32;", 56.0) }
    val maximum = "<n>".repeat(256) + "</n>".repeat(256)
    val profond = XmlHumalis.lire(maximum, 46.0)
    refus("256") { XmlHumalis.lire("<n>" + maximum + "</n>", 47.0) }
    refus("ligne 48") { XmlHumalis.ajouter(profond, parent, 48.0) }
    refus("ligne 49") { XmlHumalis.ajouter(parent, parent, 49.0) }
    check(XmlHumalis.ecrire(parent, 50.0) == serialise)
    val racineObservee = XmlHumalis.lire("<flux><groupe>avant</groupe></flux>", 51.0)
    val groupe = XmlHumalis.premierEnfant("groupe", racineObservee, 51.0)!!
    val lectures = mutableSetOf<Any>()
    val ecritures = mutableSetOf<Any>()
    Snapshot.observe(readObserver = { lectures.add(it) }) {
        check(XmlHumalis.texte(racineObservee, 51.0) == "avant")
    }
    Snapshot.observe(writeObserver = { ecritures.add(it) }) {
        XmlHumalis.ajouter(enfant, groupe, 51.0)
    }
    check(lectures.intersect(ecritures).size == 1) { "La vue qui lit le texte mélangé doit se redessiner." }
    println("XML Kotlin vérifié")
}
`;

it.skipIf(!(KOTLINC && SDK_ANDROID && COMPOSE_KT && KXML))('Kotlin compile contre le SDK Android et exécute XmlPullParser sur la JVM', () => {
  const { fichiers } = genererProjetAndroid(applicationXml(), OPTIONS);
  const kotlin = [...fichiers].find(([nom]) => nom.endsWith('XmlHumalis.kt'))?.[1];
  expect(kotlin).toBeDefined();
  const paquet = kotlin!.match(/^package (.+)$/m)?.[1];
  expect(paquet).toBeDefined();
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-xml-kt-'));
  try {
    writeFileSync(join(dossier, 'XmlHumalis.kt'), kotlin!);
    writeFileSync(join(dossier, 'Types.kt'), `package ${paquet}
class ErreurHumalis(val raison: String) : Exception(raison)
`);
    writeFileSync(join(dossier, 'XmlAndroid.kt'), fabriqueKotlin);
    writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}

${essaisKotlin}`);
    const commun = { cwd: dossier, encoding: 'utf8' as const, timeout: 20_000 };
    const environnement = { ...process.env, TMPDIR: dossier, JAVA_OPTS: `-Djava.io.tmpdir=${dossier}` };
    const classe = (noms: string[]) => noms.join(delimiter);
    const compilation = spawnSync(KOTLINC!, [
      '-classpath', classe([SDK_ANDROID!, COMPOSE_KT!]), 'Types.kt', 'XmlHumalis.kt', '-d', 'xml.jar',
    ], { ...commun, env: environnement });
    expect(compilation.status, compilation.stderr).toBe(0);
    const lanceur = spawnSync(KOTLINC!, [
      '-classpath', classe([KXML!, COMPOSE_KT!]), 'Types.kt', 'XmlHumalis.kt', 'XmlAndroid.kt',
      'Essai.kt', '-include-runtime', '-d', 'essai.jar',
    ], { ...commun, env: environnement });
    expect(lanceur.status, lanceur.stderr).toBe(0);
    const execution = spawnSync('java', [
      '-cp', classe(['essai.jar', KXML!, COMPOSE_KT!, SDK_ANDROID!]), `${paquet}.EssaiKt`,
    ], commun);
    expect(execution.status, execution.stderr).toBe(0);
    expect(execution.stdout.trim()).toBe('XML Kotlin vérifié');
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}, 45_000);
