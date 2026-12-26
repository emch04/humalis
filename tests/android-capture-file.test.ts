import { spawnSync, type ChildProcess, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { captureErreursKotlin } from '../src/cibles/android/capture-erreurs.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { captureClient } from '../src/cibles/capture-erreurs.js';
import { compiler } from '../src/compilateur.js';
import { outilsJvm } from './aide-kotlin-jvm.js';

// « quand une erreur arrive » sur Android : le rapport était effacé avant de partir. Une relance sans réseau le perdait, un second
// plantage remplaçait le premier, et une application qui se ferme dès l'ouverture n'envoyait jamais rien.

const PAGE = '\npage "accueil" :\n    titre "A"\n';
const source = (adresse: string) => `quand une erreur arrive :\n    envoyer requete vers "${adresse}" avec m = erreur.message\n${PAGE}`;

/** Ce qu'Android donne à la capture : des réglages gardés dans un fichier, ses pages qui s'ouvrent. */
const ANDROID = (dossier: string) => `package android.content
import java.io.File
class SharedPreferences(private val f: File) {
    private val p = java.util.Properties().apply { if (f.exists()) f.inputStream().use { load(it) } }
    fun getString(n: String, d: String?): String? = p.getProperty(n) ?: d
    fun getLong(n: String, d: Long) = p.getProperty(n)?.toLong() ?: d
    fun getInt(n: String, d: Int) = p.getProperty(n)?.toInt() ?: d
    fun edit() = this
    fun putString(n: String, v: String) = apply { p.setProperty(n, v) }
    fun putLong(n: String, v: Long) = apply { p.setProperty(n, v.toString()) }
    fun putInt(n: String, v: Int) = apply { p.setProperty(n, v.toString()) }
    fun remove(n: String) = apply { p.remove(n) }
    fun commit(): Boolean { synchronized(p) { f.outputStream().use { p.store(it, null) } }; return true }
}
class Paquet { val versionName: String? = "1.0" }
class Paquets { fun getPackageInfo(n: String, i: Int) = Paquet() }
open class Context {
    val applicationContext: Context? get() = this
    val packageManager = Paquets(); val packageName = "essai"
    fun getSharedPreferences(n: String, m: Int) = SharedPreferences(File(${JSON.stringify(dossier)}, n))
    companion object { const val MODE_PRIVATE = 0 }
}
`;
const APPLICATION = `package android.app
class Activity
open class Application : android.content.Context() {
    interface ActivityLifecycleCallbacks {
        fun onActivityStarted(activite: Activity); fun onActivityCreated(activite: Activity, etat: android.os.Bundle?); fun onActivityResumed(activite: Activity)
        fun onActivityPaused(activite: Activity); fun onActivityStopped(activite: Activity); fun onActivitySaveInstanceState(activite: Activity, etat: android.os.Bundle); fun onActivityDestroyed(activite: Activity)
    }
    var suivi: ActivityLifecycleCallbacks? = null
    fun registerActivityLifecycleCallbacks(s: ActivityLifecycleCallbacks) { suivi = s }
}
`;
const jvm = outilsJvm();
let service: Server, base = '', recus: string[] = [], etat: 'marche' | 'panne' | 'refuse' | 'portail' = 'marche';
beforeAll(async () => {
  service = createServer((req, res) => {
    let corps = '';
    req.on('data', (d) => { corps += d; }).on('end', () => {
      if (etat === 'marche') recus.push((JSON.parse(corps) as { m: string }).m);
      res.writeHead({ marche: 202, panne: 503, refuse: 401, portail: 302 }[etat], { connection: 'close', ...(etat === 'portail' ? { location: '/accueil' } : {}) }).end();
    });
  });
  await new Promise<void>((pret) => service.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(service.address() as AddressInfo).port}/v1`;
});
afterAll(() => { service.closeAllConnections(); service.close(); });

describe('la capture d’Android garde ses rapports jusqu’à leur arrivée', () => {
  it('elle s’installe dès le réveil du processus, avant tout ce qui peut échouer', () => {
    const { fichiers } = genererProjetAndroid(compiler(source('https://erreurs.exemple.fr/v1')).application!, { nom: 'essai', source: 'a.humalis' });
    const processus = [...fichiers].find(([c]) => c.endsWith('/ProcessusHumalis.kt'))![1];
    expect(processus).toMatch(/Appli\.contexte = this\n\s+HumalisLignes\.installer\(this\)\n\s+CaptureErreurs\.installer\(this\)/);
    const sans = genererProjetAndroid(compiler(PAGE.trim() + '\n').application!, { nom: 'essai', source: 'a.humalis' }).fichiers;
    expect([...sans].find(([c]) => c.endsWith('/ProcessusHumalis.kt'))![1]).not.toContain('CaptureErreurs');
  });

  it.skipIf('raison' in jvm)('panne, wifi à page d’accueil, plantages de suite, clé refusée (exécuté)', async () => {
    if ('raison' in jvm) return;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-capture-'));
    try {
      const code = captureErreursKotlin(captureClient(compiler(source('https://erreurs.exemple.fr/v1')).application!.formes)).replace('package PAQUET', 'package essai').replace('https://erreurs.exemple.fr/v1', base);
      const fichiers: Record<string, string> = {
        'Android.kt': ANDROID(dossier), 'Application.kt': APPLICATION, 'Capture.kt': code,
        'Os.kt': 'package android.os\nclass Bundle\n', 'Log.kt': 'package android.util\nobject Log { fun w(a: String, b: String) { println("JOURNAL " + b) } }\n',
        'Essai.kt': `package essai
object HumalisLignes { fun pile(e: Throwable) = e.toString(); fun ligne(e: Throwable) = "a.humalis:3"; fun situer(f: String?, l: Int): Pair<String, Int>? = null }
object ErreursRattrapees { var signaler: ((Throwable) -> Unit)? = null }
fun main(args: Array<String>) {
    val application = android.app.Application()
    Thread.setDefaultUncaughtExceptionHandler { _, _ -> Runtime.getRuntime().halt(3) }
    CaptureErreurs.installer(application); CaptureErreurs.installer(application)
    when (args[0]) {
        "plante" -> throw IllegalStateException(args[1])
        "signale" -> repeat(5) { ErreursRattrapees.signaler!!(IllegalStateException(args[1])) }
        "revient" -> { Thread.sleep(600); println("PRET"); readln(); application.suivi!!.onActivityStarted(android.app.Activity()) }
    }
    Thread.sleep(900)
}
` };
      for (const [nom, texte] of Object.entries(fichiers)) writeFileSync(join(dossier, nom), texte);
      const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', ...Object.keys(fichiers)], { cwd: dossier, encoding: 'utf8', timeout: 240_000 });
      expect(c.status, c.stdout + c.stderr).toBe(0);
      const lancer = (...args: string[]) => new Promise<{ code: number | null; sortie: string }>((fini) => {
        const p: ChildProcess = spawn(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), 'essai.EssaiKt', ...args], { cwd: dossier });
        let sortie = '';
        p.stdout!.on('data', (d: Buffer) => { sortie += d; if (String(d).includes('PRET')) { etat = 'marche'; p.stdin!.write('\n'); } });
        p.stderr!.on('data', (d: Buffer) => { sortie += d; });
        p.on('close', (code) => fini({ code, sortie }));
      });
      const depuis = async (e: typeof etat, ...args: string[]) => { etat = e; recus = []; const r = await lancer(...args); return { ...r, recus }; };

      // Avec le réseau, un plantage part avant que l'application se ferme ; rien n'est renvoyé ensuite.
      expect(await depuis('marche', 'plante', 'A')).toMatchObject({ code: 3, recus: ['A'] });
      expect((await depuis('marche', 'ouvre')).recus).toEqual([]);
      // Sans service : deux plantages de suite, une relance toujours sans service, puis tout part, dans l'ordre et une fois.
      expect((await depuis('panne', 'plante', 'B')).code).toBe(3);
      await depuis('portail', 'plante', 'C');
      expect((await depuis('panne', 'ouvre')).recus).toEqual([]);
      expect((await depuis('marche', 'ouvre')).recus).toEqual(['B', 'C']);
      expect((await depuis('marche', 'ouvre')).recus).toEqual([]);
      // La même erreur en boucle : trois rapports par minute.
      expect((await depuis('marche', 'signale', 'D')).recus).toEqual(['D', 'D', 'D']);
      // Le réseau revient pendant que l'application est ouverte.
      await depuis('panne', 'plante', 'E');
      expect((await depuis('panne', 'revient')).recus).toEqual(['E']);
      // Une clé refusée est dite dans le journal, et ne bloque pas les suivants.
      const refus = await depuis('refuse', 'signale', 'F');
      expect(refus.sortie).toContain('refusé par le service de suivi : 401');
      expect((await depuis('marche', 'plante', 'G')).recus).toEqual(['G']);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 300_000);
});
