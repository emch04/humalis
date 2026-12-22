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
const lancer = (commande: string, args: string[], cwd: string) => new Promise<string[]>((ok, rate) => {
  const p = spawn(commande, args, { cwd });
  let sortie = '', erreurs = '';
  p.stdout.on('data', (d) => { sortie += d; });
  p.stderr.on('data', (d) => { erreurs += d; });
  p.on('error', rate);
  p.on('close', (statut) => (statut === 0 ? ok(sortie.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))) : rate(new Error(erreurs + sortie))));
});
const fautes = (texte: string) => texte.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n');

/** `programme` : la suite de main.swift, après « import Foundation ». Il reçoit le chemin d'un fichier « a.png ». */
export async function jouerSwift(application: Application, programme: string): Promise<string[]> {
  const { fichiers } = genererProjetApple(application, { nom: 'Essai', source: 'a.humalis' });
  const fichier = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1] as string;
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-serveur-swift-'));
  try {
    const noms = ['Valeurs.swift', 'Formats.swift', 'Couleurs.swift', 'Configuration.swift', 'Messages.swift', 'Minuteries.swift', 'Systeme.swift', 'Limites.swift', 'Serveur.swift', 'Sources.swift'];
    for (const nom of noms) writeFileSync(join(dossier, nom), fichier(nom));
    writeFileSync(join(dossier, 'Bouchons.swift'), `import SwiftUI
@MainActor enum Coffre {
    private static var garde: [String: Data] = [:]
    static func lire(_ cle: String) -> Data? { garde[cle] }
    static func ecrire(_ cle: String, _ donnees: Data) { garde[cle] = donnees }
    static func effacer(_ cle: String) { garde.removeValue(forKey: cle) }
}
extension SwiftUI.View { func identifiantHumalis(_ v: String) -> some SwiftUI.View { self } }
func couleurHumalis(_ clair: UInt32, _ sombre: UInt32) -> SwiftUI.Color { .blue }
struct FichierChoisi: Codable, Hashable, Sendable { var nom = "a.png"; var taille = 1.0; var type = "image"; var apercu: String? = nil; var mime = "image/png"; var url: URL }
enum Route: Sendable {}
@MainActor final class Routeur { static let commun = Routeur(); func remplacerPourConnexion(_ s: Route, puis: Route) {} }
`);
    writeFileSync(join(dossier, 'main.swift'), `import Foundation\n${programme}\nexit(0)\n`);
    writeFileSync(join(dossier, 'a.png'), 'x');
    const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(dossier, 'cache'), '-o', 'essai', ...noms, 'Bouchons.swift', 'main.swift'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, CFFIXED_USER_HOME: dossier } });
    if (c.status !== 0) throw new Error(fautes(c.stderr));
    return await lancer(join(dossier, 'essai'), [join(dossier, 'a.png')], dossier);
  } finally { rmSync(dossier, { recursive: true, force: true }); }
}

/** `programme` : le corps de main, dans une coroutine ; `image` est le chemin d'un fichier « a.png ». */
export async function jouerKotlin(application: Application, base: string, programme: string): Promise<string[]> {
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
    ecrire('Serveur.kt', importer(fichier('Serveur.kt')).replace('connexion.setFixedLengthStreamingMode(total)', '').replaceAll('android.util.Base64.encodeToString(octets, android.util.Base64.NO_WRAP)', 'java.util.Base64.getEncoder().encodeToString(octets)').replaceAll('Dispatchers.Main.immediate', 'Dispatchers.Unconfined').replaceAll('Dispatchers.Main', 'Dispatchers.Unconfined'));
    ecrire('Essai.kt', `package ${paquet}
import java.io.File
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
object Appli { val contexte = Contexte() }
class Contexte { val cacheDir = File(${JSON.stringify(join(dossier, 'fichiers'))}) }
object FichiersGardes { fun ouvrir(chemin: String): File? = File(chemin) }
object Coffre {
    private val garde = HashMap<String, String>()
    fun lire(nom: String): String? = garde[nom]
    fun ecrire(nom: String, valeur: String) { garde[nom] = valeur }
    fun effacer(nom: String) { garde.remove(nom) }
}
object Configuration { const val SERVEUR = "${base}"; const val LANGUE_ENVOYEE = "fr"; val ERREUR_DE_L_API: String? = "message" }
object Messages { val dits = mutableListOf<String>(); fun afficher(t: String, g: String) { dits.add(t) } }
data class EtatRequete(val statut: String = "repos", val message: String = "")
object Limites { fun faute(a: String, v: String, id: String?, e: Map<String, Any?>): String? = null }
fun ouvrirExterne(u: String) {}
fun montrerFichier(f: File, m: String) {}
fun octetsBornes(flux: java.io.InputStream, octetsMax: Int = 67_108_864): ByteArray = flux.readBytes()
suspend fun dire(action: suspend () -> Unit) { try { action(); println("§accepté") } catch (e: ErreurHumalis) { println("§" + e.raison) } }
fun main(): Unit = runBlocking {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    val image = ${JSON.stringify(join(dossier, 'a.png'))}
${programme}
    System.out.flush()
    Runtime.getRuntime().halt(0)
}
`);
    const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Os.kt', 'Compose.kt', 'Valeurs.kt', 'Formats.kt', 'Sources.kt', 'Serveur.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
    if (c.status !== 0) throw new Error(fautes(c.stderr));
    return await lancer(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], dossier);
  } finally { rmSync(dossier, { recursive: true, force: true }); }
}
