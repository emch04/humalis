/**
 * Revue 4.1.0 — banc commun des essais de l'IA de l'appareil sur Android : le vrai `IaAppareil.kt` produit se compile
 * avec `kotlinc` et se lance sur la JVM (org.json et kotlinx-coroutines), avec le dossier de l'application dans un
 * dossier d'essai. Seuls le contexte Android, les messages et le serveur sont remplacés.
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { compiler } from '../../src/compilateur.js';
import { outilsJvm } from '../aide-kotlin-jvm.js';

export const OUTILS_JVM = outilsJvm(true);
export const RAISON_JVM = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

const STUBS_OS_KT = String.raw`
package android.os
class Looper { companion object { @JvmStatic fun getMainLooper() = Looper() } }
class Handler(val l: Looper) { fun post(r: Runnable): Boolean { r.run(); return true } }
`;
const STUBS_LOG_KT = 'package android.util\nobject Log { @JvmStatic fun w(marque: String, texte: String): Int { System.err.println(marque + " : " + texte); return 0 } }\n';

/** Ce que l'application fournit autour de l'IA de l'appareil, réduit à ce que `IaAppareil.kt` appelle. */
const bouchons = (filesDir: string) => `
object Appli { val contexte = Contexte(java.io.File(${JSON.stringify(filesDir)})) }
class InfosAppli { val nativeLibraryDir = "" }
class Contexte(val filesDir: java.io.File) { val applicationInfo = InfosAppli() }
object Messages {
    val recus = mutableListOf<String>()
    fun afficher(texte: String, genre: String) { recus.add(genre + ":" + texte) }
}
object Serveur {
    val envois = mutableListOf<Map<String, Any?>>()
    suspend fun demanderIaAvecOuEchouer(envoi: Map<String, Any?>, recevoir: (Any?) -> Unit) { envois.add(envoi); recevoir("réponse du serveur") }
}
`;

export interface BancAndroid {
  dossier: string;
  filesDir: string;
  /** Le fichier produit, tel qu'il sera compilé. */
  iaAppareil: string;
  lancer: (args?: string[], delaiMs?: number) => Promise<{ status: number | null; stdout: string; stderr: string; expire: boolean }>;
}

/**
 * Produit le projet Android de « source », compile `IaAppareil.kt` avec « principal » (un `fun main`) et rend de quoi le lancer.
 * Lève une erreur claire si la compilation échoue.
 */
export function bancIaAndroid(nom: string, source: string, modelesIa: Record<string, unknown>, principal: string): BancAndroid {
  if ('raison' in OUTILS_JVM) throw new Error(OUTILS_JVM.raison);
  const outils = OUTILS_JVM;
  const r = compiler(source);
  const erreurs = r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message);
  if (erreurs.length > 0) throw new Error(erreurs.join('\n'));
  const projet = genererProjetAndroid(r.application!, { nom, source: `${nom}.humalis`, modelesIa } as never);
  const lire = (fin: string) => [...projet.fichiers.entries()].find(([k]) => k.endsWith('/' + fin))![1] as string;
  const iaAppareil = lire('IaAppareil.kt');
  const paquet = /^package (.+)$/m.exec(iaAppareil)![1]!;

  const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), `humalis-r410-android-${nom}-`));
  const filesDir = join(dossier, 'files');
  mkdirSync(filesDir, { recursive: true });
  writeFileSync(join(dossier, 'StubsOs.kt'), STUBS_OS_KT);
  writeFileSync(join(dossier, 'StubsLog.kt'), STUBS_LOG_KT);
  writeFileSync(join(dossier, 'Valeurs.kt'), lire('Valeurs.kt'));
  writeFileSync(join(dossier, 'Formats.kt'), lire('Formats.kt'));
  writeFileSync(join(dossier, 'IaAppareil.kt'), iaAppareil);
  writeFileSync(join(dossier, 'Bouchons.kt'), `package ${paquet}\n${bouchons(filesDir)}`);
  writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}\n${principal}`);
  const comp = spawnSync(outils.commande, [
    ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar',
    'StubsOs.kt', 'StubsLog.kt', 'Valeurs.kt', 'Formats.kt', 'IaAppareil.kt', 'Bouchons.kt', 'Essai.kt',
  ], { cwd: dossier, encoding: 'utf8', timeout: 240_000 });
  if (comp.status !== 0) throw new Error(`Compilation Kotlin JVM (${comp.status ?? comp.signal}) :\n${comp.stderr}`);

  const lancer: BancAndroid['lancer'] = (args = [], delaiMs = 40_000) => new Promise((ok) => {
    const p = spawn(outils.java, ['-cp', ['essai.jar', ...outils.dependances].join(delimiter), `${paquet}.EssaiKt`, ...args], { cwd: dossier });
    let stdout = '';
    let stderr = '';
    let expire = false;
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    const minuteur = setTimeout(() => { expire = true; p.kill('SIGKILL'); }, delaiMs);
    p.on('close', (status) => { clearTimeout(minuteur); ok({ status, stdout, stderr, expire }); });
  });
  return { dossier, filesDir, iaAppareil, lancer };
}

/** « cle=valeur » par ligne. */
export function lignes(stdout: string): Record<string, string> {
  return Object.fromEntries(stdout.trim().split('\n').filter((l) => l.includes('=')).map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1)]; }));
}
