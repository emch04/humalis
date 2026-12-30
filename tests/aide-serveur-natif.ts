import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import type { Application } from '../src/ri/types.js';
import { outilsJvm } from './aide-kotlin-jvm.js';

/** Le vrai transport produit (Serveur.swift, Serveur.kt), avec sa session et ses sources, lancé sans simulateur devant une API de l'essai. */
export const avecSwift = process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0;
export const jvm = outilsJvm(true);

/** Un programme lancé à côté : l'API de l'essai doit pouvoir lui répondre. Rend ses lignes qui commencent par « § ». */
/** « commandes » : une ligne « §§couper » fait l'action de ce nom, puis rend la main au programme (une ligne sur son entrée). */
export type Commandes = Record<string, () => unknown>;
const lancer = (commande: string, args: string[], cwd: string, env = process.env, commandes: Commandes = {}) => new Promise<string[]>((ok, rate) => {
  const p = spawn(commande, args, { cwd, env });
  let sortie = '', erreurs = '';
  let lues = 0;
  p.stdout.on('data', (d) => {
    sortie += d;
    const lignes = sortie.split('\n');
    for (; lues < lignes.length - 1; lues++) {
      const nom = /^§§(\w+)/.exec(lignes[lues]!)?.[1];
      if (nom) void Promise.resolve().then(() => commandes[nom]!()).then(() => p.stdin.write('\n'), (e) => { p.kill(); rate(e as Error); });
    }
  });
  p.stderr.on('data', (d) => { erreurs += d; });
  p.on('error', rate);
  p.on('close', (statut) => (statut === 0 ? ok(sortie.split('\n').filter((l) => l.startsWith('§') && !l.startsWith('§§')).map((l) => l.slice(1))) : rate(new Error(erreurs + sortie))));
});
const fautes = (texte: string) => texte.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n');

/** Ce qu'un essai regarde de la file « hors ligne » : combien attendent, une mémoire vide comme après un redémarrage, une ligne glissée dedans. */
const POUR_ESSAI_SWIFT = `
extension EnvoisDesSources {
    var attendent: Int { registre(compte).file.count }
    func oublierPourEssai() { oublierLecran() }
    /** L'heure de l'appareil avançait d'autant quand la file a été écrite. */
    func avancerPourEssai(_ s: TimeInterval) {
        var r = registre(compte)
        r.file = r.file.map { EnvoiDeSource(numero: $0.numero, source: $0.source, methode: $0.methode, adresse: $0.adresse, cible: $0.cible, corps: $0.corps, retouches: $0.retouches, cree: $0.cree.addingTimeInterval(s), essais: 1, pasAvant: Date().addingTimeInterval(s)) }
        r.parties = r.parties.map { .init(source: $0.source, quand: $0.quand.addingTimeInterval(s), retouches: $0.retouches) }
        ranger(compte, r); oublierLecran()
    }
    func ajouterPourEssai(_ methode: String, _ adresse: String) { var r = registre(compte); r.file.append(EnvoiDeSource(numero: UUID().uuidString, source: "atelier", methode: methode, adresse: adresse, cible: nil, corps: nil, retouches: [], cree: Date())); ranger(compte, r) }
}
`;

/** `programme` : la suite de main.swift, après « import Foundation ». Il reçoit le chemin d'un fichier « a.png ». */
export async function jouerSwift(application: Application, programme: string, commandes: Commandes = {}, retoucher: (code: string) => string = (c) => c, serveur?: string): Promise<string[]> {
  const { fichiers } = genererProjetApple(application, { nom: 'Essai', source: 'a.humalis', ...(serveur ? { serveur } : {}) });
  const fichier = (nom: string) => {
    const code = [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1] as string;
    if (nom !== 'LecturesGardees.swift') return code;
    // Un Mac en partage de connexion ou en énergie réduite ne prépare aucune page : l'essai ne dépend pas de ce réglage.
    const reseau = 'guard chemin?.status == .satisfied, chemin?.isConstrained != true, !ProcessInfo.processInfo.isLowPowerModeEnabled else { return false }';
    if (!code.includes(reseau)) throw new Error('la condition de réseau des pages préparées a changé : mettre cette aide à jour');
    return code.replace(reseau, '');
  };
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-serveur-swift-'));
  try {
    const noms = ['Valeurs.swift', 'Formats.swift', 'Couleurs.swift', 'Configuration.swift', 'Messages.swift', 'Minuteries.swift', 'Systeme.swift', 'Limites.swift', 'Serveur.swift', 'Sources.swift'];
    // « pages gardees sur l'appareil » : le vrai stockage chiffré, dans le dossier de l'essai.
    if ([...fichiers.keys()].some((c) => c.endsWith('/LecturesGardees.swift'))) noms.push('LecturesGardees.swift', 'EtatServeur.swift');
    if ([...fichiers.keys()].some((c) => c.endsWith('/EnvoisSources.swift'))) noms.push('EnvoisSources.swift');
    if ([...fichiers.keys()].some((c) => c.endsWith('/Envois.swift'))) noms.push('Envois.swift');
    for (let i = noms.length - 1; i >= 0; i--) if (![...fichiers.keys()].some((c) => c.endsWith(`/${noms[i]}`))) noms.splice(i, 1);
    for (const nom of noms) writeFileSync(join(dossier, nom), nom === 'EnvoisSources.swift' ? retoucher(fichier(nom)) + POUR_ESSAI_SWIFT : fichier(nom));
    // La file du serveur de ce fichier écrit dans le dossier personnel : ici, en mémoire.
    if (noms.includes('Envois.swift')) writeFileSync(join(dossier, 'MemoireDEssai.swift'), 'import Foundation\nenum Memoire {\n    nonisolated(unsafe) private static var garde: [String: Data] = [:]\n    static func lire<T: Decodable>(_ cle: String, fichier: Bool = false) -> T? { garde[cle].flatMap { try? JSONDecoder().decode(T.self, from: $0) } }\n    static func ecrire<T: Encodable>(_ cle: String, _ v: T, fichier: Bool = false) { garde[cle] = try? JSONEncoder().encode(v) }\n}\n');
    writeFileSync(join(dossier, 'Bouchons.swift'), `import SwiftUI
enum Coffre {
    nonisolated(unsafe) private static var garde: [String: Data] = [:]
    static func lire(_ cle: String) -> Data? { garde[cle] }
    static func ecrire(_ cle: String, _ donnees: Data) { garde[cle] = donnees }
    static func effacer(_ cle: String) { garde.removeValue(forKey: cle) }
}
extension SwiftUI.View { func identifiantHumalis(_ v: String) -> some SwiftUI.View { self } }
func couleurHumalis(_ clair: UInt32, _ sombre: UInt32) -> SwiftUI.Color { .blue }
struct FichierChoisi: Codable, Hashable, Sendable { var nom = "a.png"; var taille = 1.0; var type = "image"; var apercu: String? = nil; var mime = "image/png"; var url: URL }
enum Route: Hashable, Sendable {}
@MainActor final class Routeur { static let commun = Routeur(); var chemin: [Route] = []; func remplacerPourConnexion(_ s: Route, puis: Route) {} }
`);
    writeFileSync(join(dossier, 'main.swift'), `import Foundation\n${programme}\nexit(0)\n`);
    writeFileSync(join(dossier, 'a.png'), 'x');
    const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(dossier, 'cache'), '-o', 'essai', ...noms, ...(noms.includes('Envois.swift') ? ['MemoireDEssai.swift'] : []), 'Bouchons.swift', 'main.swift'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, CFFIXED_USER_HOME: dossier } });
    if (c.status !== 0) throw new Error(fautes(c.stderr));
    return await lancer(join(dossier, 'essai'), [join(dossier, 'a.png')], dossier, { ...process.env, HOME: dossier, CFFIXED_USER_HOME: dossier }, commandes);
  } finally { rmSync(dossier, { recursive: true, force: true }); }
}

const POUR_ESSAI_KOTLIN = `    val attendent: Int get() = file(compte).size
    fun oublierPourEssai() { lectures.clear(); connus.clear() }
    /** L'heure de l'appareil avançait d'autant quand la file a été écrite. */
    fun avancerPourEssai(ms: Double) {
        val m = System.currentTimeMillis() + ms
        @Suppress("UNCHECKED_CAST")
        ranger(compte, file(compte).map { it + mapOf("cree" to m, "essais" to 1.0, "pasAvant" to m) }, parties(compte).map { (it as Map<String, Any?>) + mapOf("quand" to m) })
        oublierPourEssai()
    }
    fun ajouterPourEssai(methode: String, adresse: String) { ranger(compte, file(compte) + fiche("numero" to java.util.UUID.randomUUID().toString(), "source" to "atelier", "methode" to methode, "adresse" to adresse, "retouches" to emptyList<Any?>(), "cree" to System.currentTimeMillis().toDouble()), parties(compte)) }
`;

const ANDROID_DES_LECTURES = `package android.app
import android.os.Bundle
class Activity
open class Application {
    interface ActivityLifecycleCallbacks { fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?); fun onActivityStarted(activity: Activity); fun onActivityResumed(activity: Activity); fun onActivityPaused(activity: Activity); fun onActivityStopped(activity: Activity); fun onActivitySaveInstanceState(activity: Activity, outState: Bundle); fun onActivityDestroyed(activity: Activity) }
    fun registerActivityLifecycleCallbacks(c: ActivityLifecycleCallbacks) {}
}
class ActivityManager {
    class RunningAppProcessInfo { var importance = 100; companion object { const val IMPORTANCE_VISIBLE = 200 } }
    companion object { fun getMyMemoryState(i: RunningAppProcessInfo) {} }
}
`;

/** `programme` : le corps de main, dans une coroutine ; `image` est le chemin d'un fichier « a.png ». */
export async function jouerKotlin(application: Application, base: string, programme: string, commandes: Commandes = {}, retoucher: (code: string) => string = (c) => c): Promise<string[]> {
  if ('raison' in jvm) throw new Error(jvm.raison);
  const { fichiers } = genererProjetAndroid(application, { nom: 'Essai', source: 'a.humalis' } as never);
  const fichier = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1] as string;
  const paquet = fichier('Valeurs.kt').match(/^package (.+)$/m)![1]!;
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-serveur-kotlin-'));
  try {
    mkdirSync(join(dossier, 'fichiers'));
    writeFileSync(join(dossier, 'a.png'), 'x');
    const ecrire = (nom: string, texte: string) => writeFileSync(join(dossier, nom), texte);
    ecrire('Os.kt', 'package android.os\nclass Looper { companion object { fun getMainLooper() = Looper() } }\nclass Handler(val l: Looper) { fun post(r: Runnable) = r.run() }\n');
    ecrire('Compose.kt', `package androidx.compose.runtime
fun <T> mutableStateOf(v: T) = State(v)
class State<T>(var value: T)
operator fun <T> State<T>.getValue(ici: Any?, prop: kotlin.reflect.KProperty<*>): T = value
operator fun <T> State<T>.setValue(ici: Any?, prop: kotlin.reflect.KProperty<*>, v: T) { value = v }
`);
    const importer = (texte: string) => texte.replace(/^import androidx\.compose\..*$/gm, '').replace(/^package .+$/m, (m) => `${m}\nimport androidx.compose.runtime.getValue\nimport androidx.compose.runtime.setValue\nimport androidx.compose.runtime.mutableStateOf`);
    ecrire('Valeurs.kt', fichier('Valeurs.kt'));
    ecrire('Formats.kt', fichier('Formats.kt'));
    ecrire('Sources.kt', fichier('Sources.kt').replaceAll('10.0.2.2', '127.0.0.1'));
    // Une JVM d'ordinateur cache le corps d'un 401 quand l'envoi part en flux ; Android le donne.
    ecrire('Serveur.kt', importer(fichier('Serveur.kt')).replace('connexion.setFixedLengthStreamingMode(total)', '').replaceAll('connexion.requestMethod = methode', 'verbe(connexion, methode)').replaceAll('android.util.Base64.encodeToString(octets, android.util.Base64.NO_WRAP)', 'java.util.Base64.getEncoder().encodeToString(octets)').replaceAll('Dispatchers.Main.immediate', 'Dispatchers.Unconfined').replaceAll('Dispatchers.Main', 'Dispatchers.Unconfined'));
    const lectures = [...fichiers.keys()].some((c) => c.endsWith('/LecturesGardees.kt'));
    const envois = [...fichiers.keys()].some((c) => c.endsWith('/EnvoisSources.kt'));
    if (envois) ecrire('EnvoisSources.kt', retoucher(fichier('EnvoisSources.kt')).replaceAll('Dispatchers.Main', 'Dispatchers.Unconfined').replace(/\nobject EnvoisDesSources \{\n/, (m) => m + POUR_ESSAI_KOTLIN));
    if (lectures) {
      ecrire('LecturesGardees.kt', fichier('LecturesGardees.kt').replaceAll('Dispatchers.Main', 'Dispatchers.Unconfined'));
      ecrire('Appareil.kt', ANDROID_DES_LECTURES);
      ecrire('Android.kt', 'package android.content\nobject Context { const val CONNECTIVITY_SERVICE = "reseau"; const val BATTERY_SERVICE = "batterie" }\n');
      ecrire('Reseau.kt', 'package android.net\nclass Network\nclass ConnectivityManager { val isActiveNetworkMetered = false; val restrictBackgroundStatus = 1; val activeNetwork: Network? = Network(); open class NetworkCallback { open fun onAvailable(network: Network) {}; open fun onLost(network: Network) {} }; fun registerDefaultNetworkCallback(c: NetworkCallback) {}; companion object { const val RESTRICT_BACKGROUND_STATUS_ENABLED = 3 } }\n');
      ecrire('Base64.kt', 'package android.util\nobject Base64 { const val NO_WRAP = 2; fun decode(t: String, m: Int): ByteArray = java.util.Base64.getDecoder().decode(t); fun encodeToString(o: ByteArray, m: Int): String = java.util.Base64.getEncoder().encodeToString(o) }\n');
      ecrire('Batterie.kt', 'package android.os\nclass Bundle\nclass BatteryManager { val isCharging = true; fun getIntProperty(n: Int) = 90; companion object { const val BATTERY_PROPERTY_CAPACITY = 4 } }\n');
      ecrire('Suivi.kt', 'package androidx.compose.runtime\nfun <T> snapshotFlow(lire: () -> T): kotlinx.coroutines.flow.Flow<T> = kotlinx.coroutines.flow.flow { while (true) { emit(lire()); kotlinx.coroutines.delay(50) } }\n');
    }
    if (lectures) ecrire('EtatServeur.kt', fichier('EtatServeur.kt').replaceAll('Dispatchers.Main', 'Dispatchers.Unconfined'));
    const jetons = /\/\*\* « La dernière requête gagne »[\s\S]*?\nclass JetonsRequetes \{[\s\S]*?\n\}\n/.exec(fichier('Interface.kt'))![0];
    ecrire('Essai.kt', `package ${paquet}
import java.io.File
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
object Appli { val contexte = Contexte() }
class Contexte {
    val cacheDir = File(${JSON.stringify(join(dossier, 'fichiers'))})
    val noBackupFilesDir = cacheDir
    val applicationContext: Any = this${lectures ? '\n    fun getSystemService(nom: String): Any = if (nom == "reseau") android.net.ConnectivityManager() else android.os.BatteryManager()' : ''}
}
object FichiersGardes { fun ouvrir(chemin: String): File? = File(chemin) }
object Coffre {
    private val garde = HashMap<String, String>()
    fun lire(nom: String): String? = garde[nom]
    fun ecrire(nom: String, valeur: String) { garde[nom] = valeur }
    fun effacer(nom: String) { garde.remove(nom) }
}
object Memoire { private val v = HashMap<String, Any?>(); fun lire(cle: String, depart: Any?): Any? = v[cle] ?: depart; fun ecrire(cle: String, valeur: Any?) { v[cle] = valeur } }
object Configuration { const val SERVEUR = "${base}"; const val LANGUE_ENVOYEE = "fr"; val ERREUR_DE_L_API: String? = "message" }
class MessageHumalis(val texte: String)
object Messages { val dits = mutableListOf<String>(); val enCours = mutableListOf<MessageHumalis>(); fun afficher(t: String, g: String, persistant: Boolean = false) { dits.add(t); if (persistant) enCours.add(MessageHumalis(t)) } }
data class EtatRequete(val statut: String = "repos", val message: String = "")
object Limites { fun faute(a: String, v: String, id: String?, e: Map<String, Any?>): String? = null }
/** La JVM d'un ordinateur refuse « PATCH », qu'Android envoie : le même verbe, posé directement. */
fun verbe(c: java.net.HttpURLConnection, m: String) { if (m != "PATCH") { c.requestMethod = m; return }; c.requestMethod = "POST"; java.net.HttpURLConnection::class.java.getDeclaredField("method").apply { isAccessible = true }.set(c, m) }
fun ouvrirExterne(u: String) {}
fun montrerFichier(f: File, m: String) {}
fun octetsBornes(flux: java.io.InputStream, octetsMax: Int = 67_108_864): ByteArray = flux.readBytes()
${jetons}suspend fun dire(action: suspend () -> Unit) { try { action(); println("§accepté") } catch (e: ErreurHumalis) { println("§" + e.raison) } }
fun main(): Unit = runBlocking {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    // Un programme coincé dit où il en est, au lieu d'attendre la fin de l'essai.
    Thread { Thread.sleep(90_000); System.err.println("coincé :"); Thread.getAllStackTraces().filter { (t, p) -> t.name == "main" || p.any { "humalis" in it.className } }.forEach { (t, p) -> System.err.println(t.name + "\\n  " + p.take(12).joinToString("\\n  ")) }; Runtime.getRuntime().halt(3) }.apply { isDaemon = true; start() }
    val image = ${JSON.stringify(join(dossier, 'a.png'))}
${programme}
    System.out.flush()
    Runtime.getRuntime().halt(0)
}
`);
    const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Os.kt', 'Compose.kt', 'Valeurs.kt', 'Formats.kt', 'Sources.kt', 'Serveur.kt', ...(envois ? ['EnvoisSources.kt'] : []), ...(lectures ? ['LecturesGardees.kt', 'EtatServeur.kt', 'Appareil.kt', 'Android.kt', 'Reseau.kt', 'Base64.kt', 'Batterie.kt', 'Suivi.kt'] : []), 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
    if (c.status !== 0) throw new Error(fautes(c.stderr));
    return await lancer(jvm.java, ['--add-opens', 'java.base/java.net=ALL-UNNAMED', '-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], dossier, process.env, commandes);
  } finally { rmSync(dossier, { recursive: true, force: true }); }
}
