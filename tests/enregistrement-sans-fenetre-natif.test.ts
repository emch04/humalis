import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { verifierVoixPourLaCible } from '../src/cibles/voix.js';
import { avecSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, DOTNET } from './api-existante/api-simple.js';

// « enregistrer audio dans note sans fenetre » sur iPhone, iPad, Mac, Android et Windows : le même enregistreur que le web.

const PROGRAMME = [
  'page "dictee" :', '    titre "Dictée"', '    variable note = rien', '    bouton "Dicter"',
  '    si un enregistrement est en cours :', '        texte "Je t’écoute"',
  "    quand l'utilisateur clique sur \"Dicter\" :",
  '        si un enregistrement est en cours :', "            arreter l'enregistrement",
  '        sinon :', '            enregistrer audio dans note sans fenetre',
  '            si note n\'est pas rien :', '                afficher "Reçu"',
].join('\n');
const { application } = compiler(PROGRAMME);
const avecFenetre = compiler(['page "dictee" :', '    titre "Dictée"', '    variable note = rien', '    bouton "Dicter"', "    quand l'utilisateur clique sur \"Dicter\" :", '        enregistrer audio dans note'].join('\n')).application!;
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const apple = genererProjetApple(application!, options).fichiers;
const android = genererProjetAndroid(application!, options).fichiers;
const windows = genererProjetWindows(application!, options).fichiers;
const fichier = (fichiers: Map<string, unknown>, nom: string) => String([...fichiers].find(([c]) => c.endsWith(`/${nom}`))?.[1] ?? '');

describe('le projet produit', () => {
  it('les trois cibles prennent la phrase', () => {
    for (const cible of ['apple', 'android', 'windows']) expect(verifierVoixPourLaCible(application!, cible)).toEqual([]);
  });
  it('iPhone, iPad, Mac : la page commence, arrête, lit l’état et jette en se fermant ; le micro est déclaré', () => {
    const page = fichier(apple, 'PageDictee.swift');
    expect(page).toContain('if let humalisMedia = await EnregistrementHumalis.commun.enregistrer() {');
    expect(page).toContain('EnregistrementHumalis.commun.arreter()');
    expect(page).toContain('if EnregistrementHumalis.commun.enCours {');
    expect(page).toMatch(/\.finHumalis\(couverte: \{ .*EnregistrementHumalis\.commun\.jeter\(\)/);
    expect([...apple.values()].join('\n')).toContain('NSMicrophoneUsageDescription');
    expect(fichier(apple, 'Essai.entitlements')).toContain('com.apple.security.device.audio-input');
    expect(fichier(apple, 'Captures.swift')).toBe('');
    expect(fichier(apple, 'Fichiers.swift')).toContain('struct FichierChoisi');
  });
  it('iPhone : la session rendue finit de se fermer avant d’en ouvrir une autre', () => {
    expect(fichier(apple, 'Enregistrement.swift')).toMatch(/func ouvrirSession\(\) async throws \{[^}]*await fermeture\?\.value[\s\S]*setActive\(true\)[\s\S]*fermeture = Task\.detached/);
  });
  it('Android', () => {
    const page = fichier(android, 'PageDictee.kt');
    expect(page).toContain('EnregistrementHumalis.enregistrer()?.let { note = it }');
    expect(page).toContain('EnregistrementHumalis.arreter()');
    expect(page).toContain('(EnregistrementHumalis.enCours)');
    expect(page).toContain('DisposableEffect(Unit) { onDispose { EnregistrementHumalis.jeter() } }');
    expect(String(android.get('app/src/main/AndroidManifest.xml'))).toContain('android.permission.RECORD_AUDIO');
    expect(fichier(android, 'Captures.kt')).toBe('');
  });
  it('Windows', () => {
    const page = fichier(windows, 'PageDictee.cs');
    expect(page).toContain('await EnregistrementSansFenetre.Commencer();');
    expect(page).toContain('EnregistrementSansFenetre.Arreter();');
    expect(page).toContain('V.B(EnregistrementSansFenetre.EnCours.Lire())');
    expect(page).toContain('Arreter(EnregistrementSansFenetre.DeLaPage);');
    expect(fichier(windows, 'Enregistrement.cs')).toBe('');
    expect(String([...windows].find(([n]) => n.endsWith('.csproj'))![1])).toContain('net10.0-windows10.0');
  });
  it('« enregistrer audio dans note » garde sa fenêtre, et n’embarque pas l’autre', () => {
    const f = genererProjetApple(avecFenetre, options).fichiers;
    expect(fichier(f, 'Captures.swift')).not.toBe('');
    expect(fichier(f, 'Enregistrement.swift')).toBe('');
    expect(fichier(genererProjetAndroid(avecFenetre, options).fichiers, 'Enregistrement.kt')).toBe('');
    expect(fichier(genererProjetWindows(avecFenetre, options).fichiers, 'EnregistrementSansFenetre.cs')).toBe('');
  });
});

/** Ce que chaque programme dit : un fichier rendu, ou rien, et l'état après. */
const ATTENDU = [
  'commence : true', 'deuxième : rien', 'fini : audio 5 audio/mp4 false', 'micros : 1',
  'page quittée : rien false', 'fichiers laissés : 1',
  'refusé : rien false', "message : L'accès au micro est refusé sur cet appareil.",
  'arrêté pendant la question : rien false', 'sans message : 0',
  'panne : rien false', "message : L'enregistrement a échoué.",
  'vide : rien', 'oublié : audio 5 audio/mp4 false',
];
const lancer = (commande: string, args: string[], cwd: string, env = {}) => {
  const r = spawnSync(commande, args, { cwd, encoding: 'utf8', timeout: 180_000, env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error((r.stderr + r.stdout).split('\n').filter((l) => /error|rror:|xception/.test(l)).slice(0, 15).join('\n') || r.stderr + r.stdout);
  return r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1).trimEnd());
};
const dansUnDossier = (nom: string, faire: (dossier: string) => string[]) => {
  const dossier = mkdtempSync(join(tmpdir(), `humalis-enregistrement-${nom}-`));
  try { return faire(dossier); } finally { rmSync(dossier, { recursive: true, force: true }); }
};

describe('l’enregistreur, avec un faux micro', () => {
  it.skipIf(!avecSwift)('Swift', () => {
    const lignes = dansUnDossier('swift', (dossier) => {
      const code = fichier(apple, 'Enregistrement.swift');
      expect(code).toContain('.seconds(600)');
      writeFileSync(join(dossier, 'Enregistrement.swift'), code.replace(/\bAVAudioRecorder\b/g, 'FauxEnregistreur').replaceAll('AVCaptureDevice.requestAccess(for: .audio)', 'Faux.demander()').replaceAll('AVCaptureDevice.default(for: .audio) != nil', 'true').replace('.seconds(600)', '.milliseconds(Faux.duree)'));
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
struct FichierChoisi: Sendable { var nom: String; var taille: Double; var type: String; var apercu: String?; var mime: String; var url: URL }
enum GenreMessage { case erreur }
enum DossierDePassage { static var ouvert: URL { FileManager.default.temporaryDirectory } }
@MainActor final class Messages { static let commun = Messages(); var dits: [String] = []; func afficher(_ t: String, _ g: GenreMessage) { dits.append(t) } }
@MainActor enum Faux {
    static var duree = 60_000, refuse = false, lent = false, vide = false, micros = 0
    static var dernier: FauxEnregistreur?
    static func demander() async -> Bool { if lent { try? await Task.sleep(for: .milliseconds(60)) }; return !refuse }
}
@MainActor final class FauxEnregistreur: NSObject {
    var isMeteringEnabled = false
    func updateMeters() {}
    func averagePower(forChannel: Int) -> Float { -20 }
    let url: URL
    weak var delegate: EnregistrementHumalis?
    init(url: URL, settings: [String: Any]) throws { self.url = url }
    func record() -> Bool { Faux.micros += 1; Faux.dernier = self; try? Data(Faux.vide ? [] : [1, 2, 3, 4, 5]).write(to: url); return true }
    func stop() {}
    func casser() { delegate?.audioRecorderEncodeErrorDidOccur(self, error: nil) }
}
@MainActor func un(_ faire: @MainActor () async -> Void) async -> String {
    let fin = Task { await EnregistrementHumalis.commun.enregistrer() }
    try? await Task.sleep(for: .milliseconds(30))
    await faire()
    guard let f = await fin.value else { return "rien" }
    return "\\(f.type) \\(Int(f.taille)) \\(f.mime)"
}
let e = EnregistrementHumalis.commun, dossier = FileManager.default.temporaryDirectory
func reste() -> Int { ((try? FileManager.default.contentsOfDirectory(atPath: dossier.path)) ?? []).filter { $0.hasSuffix(".m4a") }.count }
let avant = reste()
var r = await un { print("§commence : \\(e.enCours)"); print("§deuxième :", await e.enregistrer() == nil ? "rien" : "fichier"); e.arreter() }
print("§fini : \\(r) \\(e.enCours)"); print("§micros : \\(Faux.micros)")
r = await un { e.jeter() }
print("§page quittée : \\(r) \\(e.enCours)"); print("§fichiers laissés : \\(reste() - avant)")
Faux.refuse = true; r = await un {}
print("§refusé : \\(r) \\(e.enCours)"); print("§message : \\(Messages.commun.dits.removeLast())")
Faux.lent = true; r = await un { e.arreter() }
print("§arrêté pendant la question : \\(r) \\(e.enCours)"); print("§sans message : \\(Messages.commun.dits.count)")
Faux.refuse = false; Faux.lent = false; r = await un { Faux.dernier?.casser() }
print("§panne : \\(r) \\(e.enCours)"); print("§message : \\(Messages.commun.dits.removeLast())")
Faux.vide = true; r = await un { e.arreter() }
print("§vide : \\(r)")
Faux.vide = false; Faux.duree = 50; r = await un {}
print("§oublié : \\(r) \\(e.enCours)")
`);
      const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(dossier, 'cache'), '-o', 'essai', 'Enregistrement.swift', 'main.swift'], { cwd: dossier, encoding: 'utf8' });
      if (c.status !== 0) throw new Error(c.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n'));
      return lancer(join(dossier, 'essai'), [], dossier, { TMPDIR: dossier });
    });
    expect(lignes).toEqual(ATTENDU);
  }, 180_000);

  it.skipIf('raison' in jvm)('Kotlin, et l’application qui passe derrière', () => {
    if ('raison' in jvm) return;
    const lignes = dansUnDossier('kotlin', (dossier) => {
      const code = fichier(android, 'Enregistrement.kt');
      expect(code).toContain('10 * 60 * 1000L');
      const paquet = code.match(/^package (.+)$/m)![1]!;
      const ecrire = (nom: string, texte: string) => writeFileSync(join(dossier, nom), texte);
      ecrire('Enregistrement.kt', code.replace('10 * 60 * 1000L', 'Faux.duree').replaceAll('Dispatchers.Main.immediate', 'Faux.immediat').replaceAll('Dispatchers.Main', 'Dispatchers.Unconfined').replace('private const val', 'private val').replace('private val DUREE_MAX = Faux.duree', 'private val DUREE_MAX get() = Faux.duree'));
      ecrire('Android.kt', 'package android\nobject Manifest { object permission { const val RECORD_AUDIO = "micro" } }\n');
      ecrire('Pm.kt', 'package android.content.pm\nobject PackageManager { const val FEATURE_MICROPHONE = "micro" }\n');
      ecrire('Os.kt', 'package android.os\nobject Build { object VERSION { val SDK_INT = 36 } }\n');
      ecrire('Media.kt', `package android.media
import ${paquet}.Faux
class MediaRecorder(c: Any? = null) {
    val maxAmplitude = 16_384
    object AudioSource { const val MIC = 1 }
    object OutputFormat { const val MPEG_4 = 1 }
    object AudioEncoder { const val AAC = 1 }
    private var chemin = ""
    var panne: ((MediaRecorder, Int, Int) -> Unit)? = null
    fun setAudioSource(v: Int) {}
    fun setOutputFormat(v: Int) {}
    fun setAudioEncoder(v: Int) {}
    fun setAudioChannels(v: Int) {}
    fun setAudioEncodingBitRate(v: Int) {}
    fun setAudioSamplingRate(v: Int) {}
    fun setOutputFile(v: String) { chemin = v }
    fun setOnErrorListener(f: (MediaRecorder, Int, Int) -> Unit) { panne = f }
    fun prepare() {}
    fun start() { Faux.micros++; Faux.dernier = this; java.io.File(chemin).writeBytes(ByteArray(5)) }
    fun stop() { if (Faux.vide) throw RuntimeException("vide") }
    fun release() { Faux.rendus++ }
}
`);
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
    /** Android le refuse hors du fil de l'écran, et l'application se ferme. */
    fun removeObserver(o: LifecycleEventObserver) { check(Thread.currentThread() === ecran) { "removeObserver hors du fil de l'écran" }; suivent.remove(o) }
    companion object { lateinit var ecran: Thread }
    fun dire(e: Event) { for (o in suivent.toList()) o.onStateChanged(null, e) }
}
`);
      ecrire('Essai.kt', `package ${paquet}
import java.io.File
import android.media.MediaRecorder
import androidx.lifecycle.Lifecycle
import kotlinx.coroutines.*
/** Le fil de l'écran : celui de l'essai. */
object Fil : CoroutineDispatcher() {
    lateinit var file: CoroutineDispatcher
    override fun isDispatchNeeded(context: kotlin.coroutines.CoroutineContext) = Thread.currentThread() !== Lifecycle.ecran
    override fun dispatch(context: kotlin.coroutines.CoroutineContext, block: Runnable) = file.dispatch(context, block)
}
object Faux { val immediat: CoroutineDispatcher = Fil; var duree = 60_000L; var refuse = false; var lent = false; var vide = false; var micros = 0; var rendus = 0; var dernier: MediaRecorder? = null }
class Systeme { fun hasSystemFeature(n: String) = true }
class Contexte { val cacheDir = File(${JSON.stringify(dossier)}); val packageManager = Systeme() }
object Appli { val contexte = Contexte() }
class Ecran { val lifecycle = Lifecycle() }
object Activite { val courante: Ecran? = Ecran() }
suspend fun permission(vararg n: String): Boolean { if (Faux.lent) delay(60); return !Faux.refuse }
fun fiche(vararg p: Pair<String, Any?>): Map<String, Any?> = mapOf(*p)
object Messages { val dits = mutableListOf<String>(); fun afficher(t: String, g: String) { dits.add(t) } }
val e = EnregistrementHumalis
suspend fun CoroutineScope.un(faire: suspend () -> Unit): String {
    val fin = async { e.enregistrer() }
    delay(30)
    faire()
    val f = fin.await() ?: return "rien"
    return "\${f["type"]} \${(f["taille"] as Double).toInt()} \${f["mime"]}"
}
fun reste() = File(${JSON.stringify(dossier)}, "humalis").listFiles().orEmpty().size
fun main(): Unit = runBlocking {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    Lifecycle.ecran = Thread.currentThread()
    Fil.file = coroutineContext[kotlin.coroutines.ContinuationInterceptor] as CoroutineDispatcher
    var r = un { println("§commence : \${e.enCours}"); println("§deuxième : " + if (e.enregistrer() == null) "rien" else "fichier"); e.arreter() }
    println("§fini : $r \${e.enCours}"); println("§micros : \${Faux.micros}")
    r = un { e.jeter() }
    println("§page quittée : $r \${e.enCours}"); println("§fichiers laissés : \${reste()}")
    Faux.refuse = true; r = un {}
    println("§refusé : $r \${e.enCours}"); println("§message : \${Messages.dits.removeAt(0)}")
    Faux.lent = true; r = un { e.arreter() }
    println("§arrêté pendant la question : $r \${e.enCours}"); println("§sans message : \${Messages.dits.size}")
    Faux.refuse = false; Faux.lent = false; r = un { Faux.dernier!!.panne!!(Faux.dernier!!, 1, 0) }
    println("§panne : $r \${e.enCours}"); println("§message : \${Messages.dits.removeAt(0)}")
    Faux.vide = true; r = un { e.arreter() }
    println("§vide : $r")
    Faux.vide = false; Faux.duree = 50; r = un {}
    println("§oublié : $r \${e.enCours}")
    Faux.duree = 60_000
    val cycle = Activite.courante!!.lifecycle
    r = un { cycle.dire(Lifecycle.Event.ON_PAUSE); println("§encore : \${e.enCours}"); cycle.dire(Lifecycle.Event.ON_STOP) }
    println("§passée derrière : $r \${e.enCours} \${cycle.suivent.size}")
    val page = launch { e.enregistrer(); println("§jamais") }
    delay(30); page.cancelAndJoin()
    println("§portée annulée : \${e.enCours} \${Faux.micros == Faux.rendus} \${reste()}")
    // Le système annonce la panne sur ses fils, pendant que la personne arrête : une seule fin.
    val pannes = java.util.concurrent.CopyOnWriteArrayList<String>()
    repeat(20) {
        r = un {
            val micro = Faux.dernier!!
            val fils = List(4) { kotlin.concurrent.thread { try { micro.panne!!(micro, 1, 0) } catch (x: Throwable) { pannes.add(x.message ?: "?") } } }
            e.arreter()
            fils.forEach { it.join() }
        }
    }
    println("§sur d'autres fils : \${pannes.toSet()} \${e.enCours} \${Faux.micros == Faux.rendus} \${cycle.suivent.size}")
    val autre = CoroutineScope(Dispatchers.IO).launch { e.enregistrer() }
    delay(60); autre.cancelAndJoin(); delay(30)
    println("§annulée ailleurs : \${Faux.micros == Faux.rendus} \${cycle.suivent.size}")
    System.out.flush()
    Runtime.getRuntime().halt(0)
}
`);
      const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Android.kt', 'Pm.kt', 'Os.kt', 'Media.kt', 'Compose.kt', 'Cycle.kt', 'Enregistrement.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      if (c.status !== 0) throw new Error(c.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n'));
      return lancer(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], dossier);
    });
    // Trois fichiers gardés : fini, oublié, passée derrière.
    expect(lignes).toEqual([...ATTENDU, 'encore : true', 'passée derrière : audio 5 audio/mp4 false 0', 'portée annulée : false true 3', "sur d'autres fils : [] false true 0", 'annulée ailleurs : true 0']);
  }, 180_000);

  it.skipIf(!avecDotnet)('C#', () => {
    const lignes = dansUnDossier('cs', (dossier) => {
      const code = fichier(windows, 'EnregistrementSansFenetre.cs');
      expect(code).toContain('TimeSpan.FromMinutes(10)');
      const ecrire = (nom: string, texte: string) => writeFileSync(join(dossier, nom), texte);
      ecrire('Essai.csproj', '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      ecrire('Enregistrement.cs', code.replace('TimeSpan.FromMinutes(10)', 'Faux.Duree').replace('static readonly TimeSpan DureeMax = Faux', 'static TimeSpan DureeMax => Faux'));
      ecrire('Bouchons.cs', `using System;
using System.Collections.Generic;
using System.IO;
using System.Threading.Tasks;
namespace Windows.Devices.Enumeration {
    public enum DeviceClass { AudioCapture }
    public static class DeviceInformation { public static Task<List<string>> FindAllAsync(DeviceClass c) => Task.FromResult(new List<string> { "micro" }); }
}
namespace Windows.Media.MediaProperties {
    public enum AudioEncodingQuality { Low }
    public class MediaEncodingProfile { public static MediaEncodingProfile CreateM4a(AudioEncodingQuality q) => new(); }
}
namespace Windows.Storage {
    public enum CreationCollisionOption { ReplaceExisting }
    public class StorageFile { public string Path = ""; }
    public class StorageFolder {
        string d = "";
        public static Task<StorageFolder> GetFolderFromPathAsync(string p) => Task.FromResult(new StorageFolder { d = p });
        public Task<StorageFile> CreateFileAsync(string n, CreationCollisionOption o) => Task.FromResult(new StorageFile { Path = System.IO.Path.Combine(d, n) });
    }
}
namespace Windows.Media.Capture {
    public enum StreamingCaptureMode { Audio }
    public class MediaCaptureInitializationSettings { public StreamingCaptureMode StreamingCaptureMode; }
    public class MediaCaptureFailedEventArgs { }
    public class MediaCapture : IDisposable {
        string chemin = "";
        public event Action<MediaCapture, MediaCaptureFailedEventArgs>? Failed;
        public async Task InitializeAsync(MediaCaptureInitializationSettings r) { if (Faux.Lent) await Task.Delay(60); if (Faux.Refuse) throw new UnauthorizedAccessException(); }
        public Task StartRecordToStorageFileAsync(Windows.Media.MediaProperties.MediaEncodingProfile p, Windows.Storage.StorageFile f) { chemin = f.Path; Faux.Micros++; Faux.Dernier = this; File.WriteAllBytes(chemin, Faux.Vide ? new byte[0] : new byte[5]); return Task.CompletedTask; }
        public Task StopRecordAsync() => Faux.Casse ? throw new Exception("panne") : Task.CompletedTask;
        public void Casser() => Failed?.Invoke(this, new());
        public void Dispose() => Faux.Rendus++;
    }
}
namespace System.Windows { public class Application { public static Application? Current => null; public Threading.Dispatcher Dispatcher => new(); } }
namespace System.Windows.Threading { public class Dispatcher { public void BeginInvoke(Action a) => a(); } }
public static class Faux { public static TimeSpan Duree = TimeSpan.FromMinutes(1); public static bool Refuse, Lent, Vide, Casse; public static int Micros, Rendus; public static Windows.Media.Capture.MediaCapture? Dernier; }
namespace Humalis {
    public class Signal { object? v; public Signal(object? d) { v = d; } public object? Lire() => v; public object? Valeur => v; public void Ecrire(object? x) => v = x; }
    public class Fiche : Dictionary<string, object?> { }
    public static class Configuration { public const string Identifiant = "essai"; }
    public static class Messages { public static List<string> Dits = new(); public static void Afficher(string t, string g) => Dits.Add(t); }
    public static class Fichiers { public static Fiche FicheDe(string c, bool a) => new() { ["type"] = "audio", ["taille"] = (double)new FileInfo(c).Length, ["mime"] = "audio/mp4", ["chemin"] = c }; }
}
`);
      ecrire('Programme.cs', `using System;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Humalis;
bool EnCours() => (bool)EnregistrementSansFenetre.EnCours.Lire()!;
string Etat() => EnCours() ? "true" : "false";
async Task<string> Un(Func<Task> faire) {
    var fin = EnregistrementSansFenetre.Commencer();
    await Task.Delay(30);
    await faire();
    var f = await fin;
    return f is null ? "rien" : $"{f["type"]} {f["taille"]} {f["mime"]}";
}
var dossier = Path.Combine(Path.GetTempPath(), "humalis-essai", "captures");
int Reste() => Directory.Exists(dossier) ? Directory.GetFiles(dossier).Length : 0;
string Dit() { var t = Messages.Dits[0]; Messages.Dits.RemoveAt(0); return t; }
void E(string t) => Console.WriteLine("§" + t);
var r = await Un(async () => { E("commence : " + Etat()); E("deuxième : " + (await EnregistrementSansFenetre.Commencer() is null ? "rien" : "fichier")); EnregistrementSansFenetre.Arreter(); });
E($"fini : {r} {Etat()}"); E("micros : " + Faux.Micros);
r = await Un(async () => EnregistrementSansFenetre.DeLaPage.Dispose());
E($"page quittée : {r} {Etat()}"); E("fichiers laissés : " + Reste());
Faux.Refuse = true; r = await Un(async () => { });
E($"refusé : {r} {Etat()}"); E("message : " + Dit());
Faux.Lent = true; r = await Un(async () => EnregistrementSansFenetre.Arreter());
E($"arrêté pendant la question : {r} {Etat()}"); E("sans message : " + Messages.Dits.Count);
Faux.Refuse = false; Faux.Lent = false; Faux.Casse = true; r = await Un(async () => Faux.Dernier!.Casser());
E($"panne : {r} {Etat()}"); E("message : " + Dit());
Faux.Casse = false; Faux.Vide = true; r = await Un(async () => EnregistrementSansFenetre.Arreter());
E("vide : " + r);
Faux.Vide = false; Faux.Duree = TimeSpan.FromMilliseconds(50); r = await Un(async () => { });
E($"oublié : {r} {Etat()}");
E("micros rendus : " + (Faux.Rendus >= Faux.Micros ? "true" : "false"));
`);
      return lancer(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], dossier, { TMPDIR: dossier, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' });
    });
    expect(lignes).toEqual([...ATTENDU, 'micros rendus : true']);
  }, 180_000);
});
