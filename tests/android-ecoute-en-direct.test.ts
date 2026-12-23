/**
 * Android, « en direct » : des changements rapprochés font une seule lecture, et une page qui revient ne relit pas deux fois.
 * L'écoute et la vie de la page produites sont exécutées sur la JVM, avec un vrai serveur qui annonce.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { executerKotlinJvm, outilsJvm } from './aide-kotlin-jvm.js';

const jvm = outilsJvm(true);
const produits = () => {
  const { application, diagnostics } = compiler('page "accueil" :\n    variable notes = []\n    quand la page se charge :\n        envoyer requete vers "/notes" dans notes en direct\n    titre "A"\n');
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return genererProjetAndroid(application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers;
};

it.skipIf('raison' in jvm)('des changements rapprochés font une seule lecture, et le retour de la page ne relit pas deux fois (exécuté)', () => {
  const fichiers = produits();
  const lire = (nom: string) => String([...fichiers].find(([n]) => n.endsWith(`/${nom}`))![1]);
  const ecoute = lire('PageAccueil.kt').match(/if \(relances\.put\(.*ecouterDirect\(.*/)![0].replace(/, charger\d+\)/, ', charger)');
  const vie = lire('PagesGardees.kt').match(/val gestesHumalis = [\s\S]*?\nclass VieHumalis\([\s\S]*?\n\}\n/)![0];
  const direct = lire('Direct.kt').replace(/^package .*$/m, '');
  const d = mkdtempSync(join(tmpdir(), 'humalis-direct-'));
  try {
    writeFileSync(join(d, 'Direct.kt'), direct);
    writeFileSync(join(d, 'Vie.kt'), `import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import java.util.concurrent.Executors

object AndroidUiDispatcher { val Main = Executors.newSingleThreadExecutor { Thread(it).apply { isDaemon = true } }.asCoroutineDispatcher() }
class EntreeHumalis { val devant = MutableStateFlow(true); val quittee = false; fun suivre(v: VieHumalis) {}; fun oublier(v: VieHumalis) {} }
class JetonsRequetes
object Session { val jeton: String? = null; fun renouveler() {} }
object Configuration { var SERVEUR = "" }
${vie}`);
    writeFileSync(join(d, 'Essai.kt'), `import com.sun.net.httpserver.HttpServer
import kotlinx.coroutines.*
import java.io.OutputStream
import java.net.InetSocketAddress
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors

fun main() {
    val flux = CopyOnWriteArrayList<OutputStream>()
    val api = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    api.executor = Executors.newCachedThreadPool { Thread(it).apply { isDaemon = true } }
    api.createContext("/") { e ->
        e.responseHeaders.add("Content-Type", "text/event-stream"); e.sendResponseHeaders(200, 0)
        e.responseBody.write(": la\\n\\n".toByteArray()); e.responseBody.flush(); flux.add(e.responseBody)
    }
    api.start()
    Configuration.SERVEUR = "http://127.0.0.1:" + api.address.port
    runBlocking(AndroidUiDispatcher.Main) {
        val page = EntreeHumalis()
        val vieHumalis = VieHumalis(page)
        val portee = vieHumalis.portee
        val relances = vieHumalis.relances
        var relus = 0
        val charger: suspend () -> Unit = { relus++ }
        suspend fun annoncer() { withContext(Dispatchers.IO) { for (f in flux) { f.write("data: change\\n\\n".toByteArray()); f.flush() } }; delay(35) }
        fun dire(quoi: String) { println(quoi + " : " + relus); relus = 0 }
        ${ecoute}
        while (flux.isEmpty()) delay(20)
        delay(300)
        annoncer(); annoncer(); annoncer(); delay(2200); dire("trois changements d'un coup")
        page.devant.value = false
        annoncer(); page.devant.value = true; delay(2200); dire("revenue aussitôt")
        page.devant.value = false
        annoncer(); delay(1200); dire("couverte")
        annoncer(); page.devant.value = true; delay(2200); dire("revenue pendant une annonce")
        annoncer(); delay(1200); annoncer(); delay(1200); dire("deux changements éloignés")
        vieHumalis.arreter()
        for (f in flux) f.close()
        println("fini")
    }
    kotlin.system.exitProcess(0)
}
`);
    expect(executerKotlinJvm(jvm, d, ['Direct.kt', 'Vie.kt', 'Essai.kt'], 'EssaiKt').trim().split('\n')).toEqual([
      'trois changements d\'un coup : 1', 'revenue aussitôt : 1', 'couverte : 0', 'revenue pendant une annonce : 1', 'deux changements éloignés : 2', 'fini',
    ]);
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 240_000);

it.skipIf(manqueCompose() !== null)('la page se compile avec le vrai Kotlin', () => {
  expect(compilerCompose(produits())).toEqual([]);
}, 180_000);
