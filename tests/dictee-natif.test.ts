import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { verifierVoixPourLaCible } from '../src/cibles/voix.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { CAS_DU_TEXTE } from './aide-dictee.js';
import { avecSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';
import { page } from './dictee.test.js';

// « dicter dans champ "Message" » dans les applications installées : le code produit, puis la dictée jouée avec un faux moteur.

const options = { nom: 'Essai', source: 'a.humalis' } as never;
const app = (p: string, ...plus: string[]) => compiler(page(p, ...plus)).application!;
const fichier = (fichiers: Map<string, unknown>, nom: string) => String([...fichiers].find(([c]) => c.endsWith(`/${nom}`))?.[1] ?? '');
const pageDe = (fichiers: Map<string, unknown>, motif: string) => String([...fichiers].find(([c, t]) => /\/Pages?\//i.test(c) && String(t).includes(motif))?.[1] ?? '');
const SON = ['>variable son = rien', '>bouton "Son"', ">quand l'utilisateur clique sur \"Son\" :", '>>enregistrer audio dans son sans fenetre'];

/** Ce que chaque programme dit, dans l'ordre : le même partout. */
const ATTENDU = [
  ...CAS_DU_TEXTE.map((c) => `texte : ${c.attendu.replace('\n', '|')}`),
  'commence : true', 'deuxième : true', 'écoutes : 1', 'pendant : Bonjour à', 'fini : true false Bonjour à tous',
  'silence : true false Je suis là',
  'refusé : false false', "message : L'accès au micro est refusé sur cet appareil.",
  'occupé : false', 'message : Le micro sert déjà : finissez la conversation en cours, puis réessayez.',
  'panne : false false Début', "message : La dictée s'est arrêtée : réessayez.",
  'arrêté pendant l’installation : true false', 'sans message : 0',
  'rendu avant la suite : true false',
];
/** Une chaîne telle que Kotlin la lit (« $ » y est spécial). */
const k = (t: string) => JSON.stringify(t).replaceAll('$', '\\$');
const remplacer = (code: string, avant: string | RegExp, apres: string) => { const r = code.replace(avant, () => apres); expect(r, String(avant)).not.toBe(code); return r; };
const lancer = (commande: string, args: string[], cwd: string, env = {}) => {
  const r = spawnSync(commande, args, { cwd, encoding: 'utf8', timeout: 180_000, env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error((r.stderr + r.stdout).split('\n').filter((l) => /error|rror:|xception/.test(l)).slice(0, 15).join('\n') || r.stderr + r.stdout);
  return r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd());
};
const dansUnDossier = (nom: string, faire: (dossier: string) => string[]) => {
  const dossier = mkdtempSync(join(tmpdir(), `humalis-dictee-${nom}-`));
  try { return faire(dossier); } finally { rmSync(dossier, { recursive: true, force: true }); }
};

describe('iPhone, iPad et Mac', () => {
  const produit = (p: string, ...plus: string[]) => genererProjetApple(app(p, ...plus), options).fichiers as Map<string, unknown>;
  it('la page donne son champ, sa langue, et finit la dictée en se fermant', () => {
    const f = produit('dicter en anglais dans champ "Message" sinon en ligne'), vue = pageDe(f, 'DicteeHumalis');
    expect(vue).toMatch(/guard await DicteeHumalis\.commune\.dicter\(langue: "en", enLigne: true, lire: \{ (\w+) \}, ecrire: \{ \1 = \$0 \}\) else \{ return \}/);
    expect(vue).toMatch(/\.finHumalis\(couverte: \{ .*DicteeHumalis\.commune\.arreter\(\)/);
    expect(vue).toContain('DicteeHumalis.commune.enCours');
  });
  it('les autorisations disent ce qui se passe, et le micro est déclaré', () => {
    const tout = (f: Map<string, unknown>) => [...f.values()].join('\n');
    const local = tout(produit('dicter dans brouillon')), ligne = tout(produit('dicter dans brouillon sinon en ligne'));
    for (const t of [local, ligne]) for (const m of ['NSMicrophoneUsageDescription', 'com.apple.security.device.audio-input', 'NSSpeechRecognitionUsageDescription']) expect(t).toContain(m);
    expect(local).toContain('ce que vous dictez, sur l&apos;appareil.');
    expect(ligne).toContain('passer par le service d&apos;Apple');
  });
  it('dans « essayer », l’erreur passe à « si erreur »', () => {
    expect(pageDe(produit('essayer :', '>>essayer :', '>>>dicter dans brouillon', '>>si erreur :', '>>>afficher raison'), 'DicteeHumalis')).toContain('try await DicteeHumalis.commune.dicterOuEchouer(');
  });
  it('le micro sert à une chose à la fois', () => {
    const f = produit('dicter dans brouillon', ...SON), vue = pageDe(f, 'DicteeHumalis');
    expect(vue).toMatch(/EnregistrementHumalis\.commun\.arreter\(\)\s*guard await DicteeHumalis/);
    expect(vue).toMatch(/await DicteeHumalis\.commune\.finir\(\)\s*if let humalisMedia/);
    expect(fichier(f, 'Dictee.swift')).toContain('await EnregistrementHumalis.fermeture?.value');
    expect(fichier(produit('dicter dans brouillon'), 'Dictee.swift')).not.toContain('EnregistrementHumalis');
  });
  it('sans « sinon en ligne », jamais de service : l’ancien moteur demande la reconnaissance sur l’appareil', () => {
    const code = fichier(produit('dicter dans brouillon'), 'Dictee.swift');
    expect(code).toContain('ancien.supportsOnDeviceRecognition || enLigne else { return nil }');
    expect(code).toContain('demande.requiresOnDeviceRecognition = reconnaisseur.supportsOnDeviceRecognition');
  });
  it.skipIf(!avecSwift)('la dictée jouée en Swift', () => {
    const lignes = dansUnDossier('swift', (dossier) => {
      let code = fichier(produit('dicter dans brouillon'), 'Dictee.swift');
      code = remplacer(code, /let locale = Locale\(identifier: region\(langue\)\)\n[\s\S]*?return MoteurAncienHumalis\(ancien\)/, 'return Faux.moteur()');
      code = remplacer(code, 'AVCaptureDevice.requestAccess(for: .audio)', 'Faux.demander()');
      code = remplacer(code, 'AVCaptureDevice.default(for: .audio) != nil', 'true');
      code = remplacer(code, '.milliseconds(30000)', '.milliseconds(1200)');
      writeFileSync(join(dossier, 'Dictee.swift'), code);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
enum ErreurHumalis: Error { case refus(String) }
func raisonDe(_ e: Error) -> String { if case ErreurHumalis.refus(let t) = e { return t }; return "?" }
enum GenreMessage { case erreur }
@MainActor final class Messages { static let commun = Messages(); var dits: [String] = []; func afficher(_ t: String, _ g: GenreMessage) { dits.append(t) } }
@MainActor enum Faux {
    static var refuse = false, installe = 0, ecoutes = 0
    static var dernier: FauxMoteur!
    static func demander() async -> Bool { !refuse }
    static func moteur() -> any MoteurDicteeHumalis { dernier = FauxMoteur(); return dernier }
}
@MainActor final class FauxMoteur: MoteurDicteeHumalis {
    var dire: @MainActor (String, Bool) -> Void = { _, _ in }, rater: @MainActor (Error) -> Void = { _ in }
    var derniers: String?, ouvert = false
    func commencer(_ surTexte: @escaping @MainActor (String, Bool) -> Void, _ surEchec: @escaping @MainActor (Error) -> Void) async throws {
        dire = surTexte; rater = surEchec; Faux.ecoutes += 1
        if Faux.installe > 0 { try? await Task.sleep(for: .milliseconds(Faux.installe)) }
        ouvert = true
    }
    func finir() async { try? await Task.sleep(for: .milliseconds(30)); if let derniers { dire(derniers, true) }; ouvert = false }
}
let cas: [(String, [(String, String)])] = [${CAS_DU_TEXTE.map((c) => `(${JSON.stringify(c.depart)}, [${c.pas.map((p) => ('tape' in p ? `("tape", ${JSON.stringify(p.tape)})` : `(${p.sure ? '"sure"' : '"dit"'}, ${JSON.stringify(p.dit)})`)).join(', ')}])`).join(', ')}]
@MainActor final class Champ { var v = "" }
let champ = Champ(), d = DicteeHumalis.commune
for (depart, pas) in cas {
    champ.v = depart
    var texte = TexteDicteHumalis(lire: { champ.v }, ecrire: { champ.v = $0 })
    for (genre, mots) in pas { if genre == "tape" { champ.v = mots } else { texte.poser(mots, sure: genre == "sure") } }
    print("§texte : \\(champ.v.replacingOccurrences(of: "\\n", with: "|"))")
}
@MainActor func un(occupe: Bool = false, _ faire: @MainActor () async -> Void) async -> Bool {
    champ.v = ""
    let fin = Task { await d.dicter(langue: "fr", occupe: occupe, lire: { champ.v }, ecrire: { champ.v = $0 }) }
    try? await Task.sleep(for: .milliseconds(40))
    await faire()
    return await fin.value
}
var r = await un {
    print("§commence : \\(d.enCours)")
    print("§deuxième : \\(await d.dicter(langue: "fr", lire: { "" }, ecrire: { _ in }))"); print("§écoutes : \\(Faux.ecoutes)")
    Faux.dernier.dire("bonjour à", false); print("§pendant : \\(champ.v)")
    Faux.dernier.derniers = "bonjour à tous"; d.arreter()
}
print("§fini : \\(r) \\(d.enCours) \\(champ.v)")
r = await un { try? await Task.sleep(for: .milliseconds(700)); Faux.dernier.dire("je suis là", true); try? await Task.sleep(for: .milliseconds(700)); if !d.enCours { print("§trop tôt") } }
print("§silence : \\(r) \\(d.enCours) \\(champ.v)")
Faux.refuse = true; r = await un {}
print("§refusé : \\(r) \\(d.enCours)"); print("§message : \\(Messages.commun.dits.removeLast())")
Faux.refuse = false; r = await un(occupe: true) {}
print("§occupé : \\(r)"); print("§message : \\(Messages.commun.dits.removeLast())")
r = await un { Faux.dernier.dire("début", false); Faux.dernier.rater(ErreurHumalis.refus("La dictée s'est arrêtée : réessayez.")) }
print("§panne : \\(r) \\(d.enCours) \\(champ.v)"); print("§message : \\(Messages.commun.dits.removeLast())")
Faux.installe = 100; r = await un { d.arreter() }
print("§arrêté pendant l’installation : \\(r) \\(d.enCours)"); print("§sans message : \\(Messages.commun.dits.count)")
Faux.installe = 0; r = await un { try? await Task.sleep(for: .milliseconds(120)); await d.finir(); if Faux.dernier.ouvert { print("§micro encore ouvert") } }
print("§rendu avant la suite : \\(r) \\(d.enCours)")
`);
      const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(dossier, 'cache'), '-o', 'essai', 'Dictee.swift', 'main.swift'], { cwd: dossier, encoding: 'utf8' });
      if (c.status !== 0) throw new Error(c.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n'));
      return lancer(join(dossier, 'essai'), [], dossier);
    });
    expect(lignes).toEqual(ATTENDU);
  }, 180_000);
});

describe('Android', () => {
  const produit = (p: string, ...plus: string[]) => genererProjetAndroid(app(p, ...plus), options).fichiers as Map<string, unknown>;
  const vueDe = (f: Map<string, unknown>) => String([...f].find(([c]) => /\/Page\w+\.kt$/.test(c))?.[1]);
  it('la page donne son champ, sa langue, et finit la dictée en se fermant ; le micro et le service sont déclarés', () => {
    const f = produit('dicter en anglais dans champ "Message" sinon en ligne'), vue = vueDe(f);
    expect(vue).toMatch(/if \(!DicteeHumalis\.dicter\("en", enLigne = true, lire = \{ (\w+) \}, ecrire = \{ \1 = it \}\)\) return/);
    expect(vue).toContain('DisposableEffect(Unit) { onDispose { DicteeHumalis.arreter() } }');
    const manifeste = String(f.get('app/src/main/AndroidManifest.xml'));
    expect(manifeste).toContain('android.permission.RECORD_AUDIO');
    expect(manifeste).toContain('android.speech.RecognitionService');
  });
  it('le micro sert à une chose à la fois', () => {
    const vue = vueDe(produit('dicter dans brouillon', ...SON));
    expect(vue).toMatch(/EnregistrementHumalis\.arreter\(\)\s*if \(!DicteeHumalis\.dicter/);
    expect(vue).toMatch(/DicteeHumalis\.finir\(\)\s*EnregistrementHumalis\.enregistrer/);
  });
  it('sans « sinon en ligne », le service du téléphone n’est jamais ouvert', () => {
    const code = fichier(produit('dicter dans brouillon'), 'MoteurDictee.kt');
    expect(code.match(/SpeechRecognizer\.createSpeechRecognizer\(/g)).toHaveLength(1);
    expect(code).toMatch(/if \(!enLigne \|\| [^\n]*\) throw ErreurHumalis\([^\n]*\n\s*return MoteurDuSystemeHumalis\(SpeechRecognizer\.createSpeechRecognizer/);
  });
  it.skipIf('raison' in jvm)('la dictée jouée en Kotlin', () => {
    if ('raison' in jvm) return;
    const lignes = dansUnDossier('kotlin', (dossier) => {
      let code = fichier(produit('dicter dans brouillon'), 'Dictee.kt');
      const paquet = code.match(/^package (.+)$/m)![1]!;
      const ecrire = (nom: string, texte: string) => writeFileSync(join(dossier, nom), texte);
      code = remplacer(code, 'SILENCE = 30000L', 'SILENCE = 1200L').replaceAll('Dispatchers.Main', 'Faux.ecran');
      ecrire('Dictee.kt', code);
      ecrire('Android.kt', 'package android\nobject Manifest { object permission { const val RECORD_AUDIO = "micro" } }\n');
      ecrire('Pm.kt', 'package android.content.pm\nobject PackageManager { const val FEATURE_MICROPHONE = "micro" }\n');
      ecrire('Compose.kt', `package androidx.compose.runtime
fun <T> mutableStateOf(v: T) = State(v)
class State<T>(var value: T)
operator fun <T> State<T>.getValue(ici: Any?, prop: kotlin.reflect.KProperty<*>): T = value
operator fun <T> State<T>.setValue(ici: Any?, prop: kotlin.reflect.KProperty<*>, v: T) { value = v }
`);
      ecrire('Cycle.kt', `package androidx.lifecycle
interface LifecycleOwner
fun interface LifecycleEventObserver { fun onStateChanged(o: LifecycleOwner?, e: Lifecycle.Event) }
class Lifecycle {
    enum class Event { ON_PAUSE, ON_STOP }
    val suivent = mutableListOf<LifecycleEventObserver>()
    fun addObserver(o: LifecycleEventObserver) { suivent.add(o) }
    fun removeObserver(o: LifecycleEventObserver) { suivent.remove(o) }
    fun dire(e: Event) { for (o in suivent.toList()) o.onStateChanged(null, e) }
}
`);
      ecrire('Essai.kt', `package ${paquet}
import androidx.lifecycle.Lifecycle
import kotlinx.coroutines.*
object Faux { val ecran = java.util.concurrent.Executors.newSingleThreadExecutor { Thread(it).apply { isDaemon = true } }.asCoroutineDispatcher(); var refuse = false; var installe = 0L; var ecoutes = 0; lateinit var dernier: FauxMoteur }
class FauxMoteur : MoteurDicteeHumalis {
    lateinit var dire: (String, Boolean) -> Unit
    lateinit var rater: (String) -> Unit
    var derniers: String? = null
    var ouvert = false
    override suspend fun commencer(surTexte: (String, Boolean) -> Unit, surEchec: (String) -> Unit) {
        dire = surTexte; rater = surEchec; Faux.ecoutes++
        delay(Faux.installe)
        ouvert = true
    }
    override suspend fun finir() { delay(30); derniers?.let { dire(it, true) }; ouvert = false }
}
suspend fun moteurDeDictee(langue: String, enLigne: Boolean): MoteurDicteeHumalis = FauxMoteur().also { Faux.dernier = it }
suspend fun dicteeDisponible(langue: String, enLigne: Boolean) = true
class ErreurHumalis(val raison: String) : Exception(raison)
class Systeme { fun hasSystemFeature(n: String) = true }
class Contexte { val packageManager = Systeme() }
object Appli { val contexte = Contexte() }
class Ecran { val lifecycle = Lifecycle() }
object Activite { val courante: Ecran? = Ecran() }
suspend fun permission(vararg n: String): Boolean = !Faux.refuse
object Messages { val dits = mutableListOf<String>(); fun afficher(t: String, g: String) { dits.add(t) } }
var champ = ""
val d = DicteeHumalis
suspend fun CoroutineScope.un(occupe: Boolean = false, faire: suspend () -> Unit): Boolean {
    champ = ""
    val fin = async { d.dicter("fr", occupe = occupe, lire = { champ }, ecrire = { champ = it }) }
    delay(40)
    faire()
    return fin.await()
}
fun main(): Unit = runBlocking {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    withContext(Faux.ecran) {
        val cas = listOf(${CAS_DU_TEXTE.map((c) => `${k(c.depart)} to listOf(${c.pas.map((p) => ('tape' in p ? `"tape" to ${k(p.tape)}` : `${p.sure ? '"sure"' : '"dit"'} to ${k(p.dit)}`)).join(', ')})`).join(', ')})
        for ((depart, pas) in cas) {
            champ = depart
            val texte = TexteDicteHumalis({ champ }, { champ = it })
            for ((genre, mots) in pas) if (genre == "tape") champ = mots else texte.poser(mots, genre == "sure")
            println("§texte : " + champ.replace("\\n", "|"))
        }
        var r = un {
            println("§commence : \${d.enCours}")
            println("§deuxième : \${d.dicter("fr", lire = { "" }, ecrire = {})}"); println("§écoutes : \${Faux.ecoutes}")
            Faux.dernier.dire("bonjour à", false); println("§pendant : $champ")
            Faux.dernier.derniers = "bonjour à tous"; d.arreter()
        }
        println("§fini : $r \${d.enCours} $champ")
        r = un { delay(700); Faux.dernier.dire("je suis là", true); delay(700); if (!d.enCours) println("§trop tôt") }
        println("§silence : $r \${d.enCours} $champ")
        Faux.refuse = true; r = un {}
        println("§refusé : $r \${d.enCours}"); println("§message : \${Messages.dits.removeAt(0)}")
        Faux.refuse = false; r = un(occupe = true) {}
        println("§occupé : $r"); println("§message : \${Messages.dits.removeAt(0)}")
        r = un { Faux.dernier.dire("début", false); Faux.dernier.rater("La dictée s'est arrêtée : réessayez.") }
        println("§panne : $r \${d.enCours} $champ"); println("§message : \${Messages.dits.removeAt(0)}")
        Faux.installe = 60_000; r = un { d.arreter() }
        println("§arrêté pendant l’installation : $r \${d.enCours}"); println("§sans message : \${Messages.dits.size}")
        Faux.installe = 0; r = un { d.finir(); if (Faux.dernier.ouvert) println("§micro encore ouvert") }
        println("§rendu avant la suite : $r \${d.enCours}")
        val cycle = Activite.courante!!.lifecycle
        r = un { cycle.dire(Lifecycle.Event.ON_PAUSE); println("§encore : \${d.enCours}"); cycle.dire(Lifecycle.Event.ON_STOP) }
        println("§passée derrière : $r \${d.enCours} \${cycle.suivent.size}")
        val page = launch { d.dicter("fr", lire = { "" }, ecrire = {}); println("§jamais") }
        delay(40); page.cancelAndJoin()
        println("§portée annulée : \${d.enCours} \${Faux.dernier.ouvert}")
    }
    System.out.flush()
    Runtime.getRuntime().halt(0)
}
`);
      const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Android.kt', 'Pm.kt', 'Compose.kt', 'Cycle.kt', 'Dictee.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      if (c.status !== 0) throw new Error(c.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n'));
      return lancer(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], dossier);
    });
    expect(lignes).toEqual([...ATTENDU, 'encore : true', 'passée derrière : true false 0', 'portée annulée : false false']);
  }, 180_000);
});

describe('Windows', () => {
  const produit = (p: string, ...plus: string[]) => genererProjetWindows(app(p, ...plus), options).fichiers as Map<string, unknown>;
  const vueDe = (f: Map<string, unknown>) => String([...f].find(([c]) => /\/Page\w+\.cs$/.test(c))?.[1]);
  it('demande « sinon en ligne » : la dictée de Windows passe par le service de Microsoft', () => {
    expect(verifierVoixPourLaCible(app('dicter dans brouillon'), 'windows')[0]!.message).toContain('sinon en ligne');
    expect(verifierVoixPourLaCible(app('dicter dans brouillon sinon en ligne'), 'windows')).toEqual([]);
  });
  it('la page donne son champ, sa langue, et finit la dictée en se fermant', () => {
    const f = produit('dicter en anglais dans champ "Message" sinon en ligne'), vue = vueDe(f);
    expect(vue).toMatch(/if \(!await DicteeHumalis\.Dicter\("en", \(\) => V\.T\((\w+)\.Valeur\), t => \1\.Ecrire\(t\)\)\) return;/);
    expect(vue).toContain('Arreter(DicteeHumalis.DeLaPage);');
    // Vus dans un vrai Windows : le réglage en ligne coupé, la langue pas installée.
    const moteur = fichier(f, 'MoteurDictee.cs');
    expect(moteur).toMatch(/0x80045509\) => "Activez « Reconnaissance vocale en ligne »/);
    expect(moteur).toMatch(/0x800455BC\) => "Cet appareil ne connaît pas encore cette langue/);
    expect(String([...f].find(([n]) => n.endsWith('.csproj'))![1])).toContain('net10.0-windows10.0');
  });
  it.skipIf(!avecDotnet)('la dictée jouée en C#', () => {
    const lignes = dansUnDossier('cs', (dossier) => {
      const code = remplacer(fichier(produit('dicter dans brouillon sinon en ligne'), 'Dictee.cs'), 'Silence = TimeSpan.FromMilliseconds(30000)', 'Silence = TimeSpan.FromMilliseconds(1200)');
      const ecrire = (nom: string, texte: string) => writeFileSync(join(dossier, nom), texte);
      ecrire('Essai.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      ecrire('Dictee.cs', code);
      ecrire('Bouchons.cs', `using System;
using System.Collections.Generic;
using System.Threading.Tasks;
namespace Humalis;
public class Signal { object? v; public Signal(object? d) { v = d; } public object? Lire() => v; public object? Valeur => v; public void Ecrire(object? x) => v = x; }
public class ErreurHumalis(string m) : Exception(m);
public static class Messages { public static List<string> Dits = new(); public static void Afficher(string t, string g) => Dits.Add(t); }
public static class Faux { public static bool Refuse; public static int Installe, Ecoutes; public static MoteurDicteeHumalis Dernier = null!; }
public sealed class MoteurDicteeHumalis(string langue) : IMoteurDicteeHumalis {
    public Action<string, bool> Dire = null!; public Action<string> Rater = null!; public string? Derniers; public bool Ouvert; public string Langue = langue;
    public static Task<bool> Disponible(string langue) => Task.FromResult(true);
    public async Task Commencer(Action<string, bool> surTexte, Action<string> surEchec) {
        Faux.Dernier = this; Dire = surTexte; Rater = surEchec; Faux.Ecoutes++;
        if (Faux.Refuse) throw new ErreurHumalis("L'accès au micro est refusé sur cet appareil.");
        await Task.Delay(Faux.Installe);
        Ouvert = true;
    }
    public async Task Finir() { await Task.Delay(30); if (Derniers is not null) Dire(Derniers, true); Ouvert = false; }
}
`);
      ecrire('Programme.cs', `using System;
using System.Threading.Tasks;
using Humalis;
var champ = "";
string Etat() => (bool)DicteeHumalis.EnCours.Lire()! ? "true" : "false";
string B(bool b) => b ? "true" : "false";
string Dit() { var t = Messages.Dits[0]; Messages.Dits.RemoveAt(0); return t; }
void E(string t) => Console.WriteLine("§" + t);
var cas = new (string, (string, string)[])[] { ${CAS_DU_TEXTE.map((c) => `(${JSON.stringify(c.depart)}, new (string, string)[] { ${c.pas.map((p) => ('tape' in p ? `("tape", ${JSON.stringify(p.tape)})` : `(${p.sure ? '"sure"' : '"dit"'}, ${JSON.stringify(p.dit)})`)).join(', ')} })`).join(', ')} };
foreach (var (depart, pas) in cas) {
    champ = depart;
    var texte = new TexteDicteHumalis(() => champ, t => champ = t);
    foreach (var (genre, mots) in pas) if (genre == "tape") champ = mots; else texte.Poser(mots, genre == "sure");
    E("texte : " + champ.Replace("\\n", "|"));
}
async Task<bool> Un(Func<Task> faire, bool occupe = false) {
    champ = "";
    var fin = DicteeHumalis.Dicter("fr", () => champ, t => champ = t, occupe);
    await Task.Delay(40);
    await faire();
    return await fin;
}
var r = await Un(async () => {
    E("commence : " + Etat());
    E("deuxième : " + B(await DicteeHumalis.Dicter("fr", () => "", _ => { }))); E("écoutes : " + Faux.Ecoutes);
    Faux.Dernier.Dire("bonjour à", false); E("pendant : " + champ);
    Faux.Dernier.Derniers = "bonjour à tous"; DicteeHumalis.Arreter();
});
E($"fini : {B(r)} {Etat()} {champ}");
r = await Un(async () => { await Task.Delay(700); Faux.Dernier.Dire("je suis là", true); await Task.Delay(700); if (Etat() == "false") E("trop tôt"); });
E($"silence : {B(r)} {Etat()} {champ}");
Faux.Refuse = true; r = await Un(async () => { });
E($"refusé : {B(r)} {Etat()}"); E("message : " + Dit());
Faux.Refuse = false; r = await Un(async () => { }, true);
E($"occupé : {B(r)}"); E("message : " + Dit());
r = await Un(async () => { Faux.Dernier.Dire("début", false); Faux.Dernier.Rater("La dictée s'est arrêtée : réessayez."); });
E($"panne : {B(r)} {Etat()} {champ}"); E("message : " + Dit());
Faux.Installe = 60_000; r = await Un(async () => DicteeHumalis.Arreter());
E($"arrêté pendant l’installation : {B(r)} {Etat()}"); E("sans message : " + Messages.Dits.Count);
Faux.Installe = 0; r = await Un(async () => { await DicteeHumalis.Finir(); if (Faux.Dernier.Ouvert) E("micro encore ouvert"); });
E($"rendu avant la suite : {B(r)} {Etat()}");
r = await Un(async () => DicteeHumalis.DeLaPage.Dispose());
E($"page quittée : {B(r)} {Etat()}");
`);
      return lancer(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], dossier, { TMPDIR: dossier, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' });
    });
    expect(lignes).toEqual([...ATTENDU, 'page quittée : true false']);
  }, 180_000);
});
