import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { FICHIERS_CS } from '../src/cibles/windows/bibliotheque/fichiers.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { avecDotnet, lancerCs, siteSimple } from './api-existante/api-simple.js';

/**
 * Un refus qui porte une phrase écrite pour la personne la montre : un 503 (« Le service reprend dans 5 minutes »), et un 401
 * quand la session est toujours ouverte (« Le mot de passe actuel est incorrect »). Une session finie garde « Connectez-vous pour
 * continuer. », et les autres 5xx leur message général : leur texte est un détail interne.
 */
const CONNEXION = 'Connectez-vous pour continuer.';
const REPRISE = 'Le service reprend dans 5 minutes.';
const MOT_DE_PASSE = 'Le mot de passe actuel est incorrect.';
const REFUS: Record<string, [number, string]> = {
  '/503-dit': [503, JSON.stringify({ message: REPRISE })],
  '/503-nu': [503, '{}'],
  '/503-html': [503, '<h1>nginx 10.0.0.4</h1>'],
  '/500-dit': [500, '{"message":"connexion refusée à la base 10.0.0.4"}'],
  '/502-dit': [502, '{"message":"amont 10.0.0.4 muet"}'],
  '/504-dit': [504, '{"message":"amont 10.0.0.4 muet"}'],
  '/401-dit': [401, JSON.stringify({ message: MOT_DE_PASSE })],
  '/401-nu': [401, '{}'],
};
/** L'état de la session, l'adresse demandée, et ce que la personne lit (« GENERAL » : le message général de la plateforme). */
const CAS: [session: string, adresse: string, attendu: string][] = [
  ['ouverte', '/503-dit', REPRISE], ['ouverte', '/503-nu', 'GENERAL'], ['ouverte', '/503-html', 'GENERAL'],
  ['ouverte', '/500-dit', 'GENERAL'], ['ouverte', '/502-dit', 'GENERAL'], ['ouverte', '/504-dit', 'GENERAL'],
  ['ouverte', '/401-dit', MOT_DE_PASSE], ['ouverte', '/401-nu', CONNEXION],
  // La relecture ne prouve rien : le serveur en panne ne dit pas que la session est ouverte.
  ['panne', '/401-dit', CONNEXION],
  ['finie', '/401-dit', CONNEXION],
];
const general = (t: string) => (t.startsWith("Le serveur n'a pas répondu.") ? 'GENERAL' : t);

const application = (base: string) => {
  const c = compiler(programme(
    'source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>donnee avis :', '>>id : texte', '>route "avis" :', '>>lire une liste de avis', '>>creer avis',
    'source "publique" :', `>adresse "${base}"`, '>jeton public "pk_essai"', '>erreur dans "message"', '>essais 0', '>donnee note :', '>>id : texte', '>route "notes" :', '>>creer note',
    'page "a" :', '>variable f = rien', '>titre "A"', '>fichier "Une image" dans f accepte images',
    '>bouton "Envoyer"', '>quand l\'utilisateur clique sur "Envoyer" :', '>>envoyer fichier f vers "avis" de la source "api"',
    '>bouton "Exporter"', '>quand l\'utilisateur clique sur "Exporter" :', '>>telecharger "avis" de la source "api" dans le fichier "avis.json"',
  ));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return c.application!;
};

let api: Server, base = '', session = 'ouverte';
let recus: string[] = [];
beforeAll(async () => {
  api = createServer((req, res) => {
    req.resume().on('end', () => {
      const adresse = req.url!.split('?')[0]!;
      const repondre = (statut: number, corps: string) => { res.writeHead(statut, { 'content-type': corps.startsWith('<') ? 'text/html' : 'application/json', connection: 'close' }); res.end(corps); };
      const regle = /^\/session-(\w+)$/.exec(adresse);
      if (regle) { session = regle[1]!; return repondre(200, '{"data":{}}'); }
      recus.push(`${req.method} ${adresse}`);
      if (adresse === '/auth/me') return session === 'ouverte' ? repondre(200, '{"data":{"id":"p1"}}') : session === 'panne' ? repondre(500, '{}') : repondre(401, '{"message":"Non connecté"}');
      if (adresse === '/auth/refresh') return session === 'finie' ? repondre(401, '{}') : repondre(200, '{"data":{"token":"jeton-2","refreshToken":"suite-2"}}');
      return repondre(...(REFUS[adresse] ?? [404, '{}']));
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { session = 'ouverte'; recus = []; });
afterAll(() => { api.close(); });
afterEach(() => { vi.unstubAllGlobals(); });

/** Un programme lancé à côté : l'API de l'essai doit pouvoir lui répondre. */
const lancer = (commande: string, args: string[], cwd: string) => new Promise<string[]>((ok, rate) => {
  const p = spawn(commande, args, { cwd });
  let sortie = '', erreurs = '';
  p.stdout.on('data', (d) => { sortie += d; });
  p.stderr.on('data', (d) => { erreurs += d; });
  p.on('error', rate);
  p.on('close', (statut) => (statut === 0 ? ok(sortie.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))) : rate(new Error(erreurs + sortie))));
});
/** Ce que chaque application écrit : chaque cas pour un envoi, puis un fichier envoyé et un fichier téléchargé, puis une source sans session. */
const ATTENDU = [...CAS.flatMap(([, , t]) => [t, t, t]), CONNEXION, REPRISE];
const lu = (lignes: string[]) => lignes.map(general);

describe('le message d’un refus, sur le web', () => {
  const site = async () => {
    const vrai = globalThis.fetch;
    const s = await siteSimple(application(base), {});
    // Le transport produit, devant la vraie API de l'essai.
    vi.stubGlobal('fetch', vrai);
    vi.stubGlobal('XMLHttpRequest', class {
      upload = {}; withCredentials = false; timeout = 0; status = 0; responseText = ''; onload?: () => void; onerror?: () => void;
      private adresse = ''; private methode = '';
      open(methode: string, adresse: string) { this.methode = methode; this.adresse = adresse; }
      setRequestHeader() {}
      send() { void vrai(this.adresse, { method: this.methode, body: 'x' }).then(async (r) => { this.status = r.status; this.responseText = await r.text(); this.onload?.(); }, () => this.onerror?.()); }
    });
    return { ...s, televerser: s.modules.televerser as (f: unknown, a: string, o: object, v: unknown) => Promise<unknown> };
  };

  it('un envoi, un fichier envoyé et un fichier téléchargé : le message et « raison » disent la même chose', async () => {
    const { serveur, messages, televerser } = await site();
    const ecrits: string[] = [];
    const noter = () => { expect(messages).toHaveLength(1); expect(serveur.raison()).toBe(messages[0]); ecrits.push(general(messages[0]!)); messages.length = 0; };
    for (const [etat, adresse] of CAS) {
      session = etat;
      await serveur.envoyer(adresse, { id: 'x' }, undefined, { source: 'api' }); noter();
      await televerser({ nom: 'a.png', brut: new Blob(['x']) }, adresse, { source: 'api' }, null); noter();
      expect(await serveur.telechargerDeLaSource(adresse, 'a.json', { source: 'api' })).toBe(false); noter();
    }
    session = 'ouverte';
    for (const adresse of ['/401-dit', '/503-dit']) { await serveur.envoyer(adresse, { id: 'x' }, undefined, { source: 'publique' }); noter(); }
    expect(ecrits).toEqual(ATTENDU);
  });

  it('la session se relit une seule fois pour des refus arrivés ensemble, et jamais sans message ni sans session', async () => {
    const { serveur } = await site();
    const relectures = () => recus.filter((r) => r === 'GET /auth/me').length;
    await Promise.all([1, 2, 3].map(() => serveur.envoyer('/401-dit', { id: 'x' }, undefined, { source: 'api' })));
    expect(relectures()).toBe(1);
    await serveur.envoyer('/401-dit', { id: 'x' }, undefined, { source: 'api' });
    expect(relectures()).toBe(2);
    await serveur.envoyer('/401-nu', { id: 'x' }, undefined, { source: 'api' });
    await serveur.envoyer('/401-dit', { id: 'x' }, undefined, { source: 'publique' });
    expect(relectures()).toBe(2);
  });

  it('l’état d’une lecture dit le même message', async () => {
    const { serveur } = await site();
    const etats: { statut: string; message: string }[] = [];
    await serveur.lire('/503-dit', [], { source: 'api', suivi: (e: { statut: string; message: string }) => etats.push(e) });
    await serveur.lire('/401-dit', [], { source: 'api', suivi: (e: { statut: string; message: string }) => etats.push(e) });
    expect(etats.filter((e) => e.statut === 'erreur').map((e) => e.message)).toEqual([REPRISE, MOT_DE_PASSE]);
  });
});

describe('le message d’un refus, dans les applications', () => {
  it.skipIf(!avecDotnet)('C#, par le Serveur.cs produit', async () => {
    const envoi = FICHIERS_CS.slice(FICHIERS_CS.indexOf('    /// <summary>Un contenu qui dit combien'));
    const lignes = await lancerCs(application(base), `
Configuration.Serveur = "${base}";
Coffre.Ecrire("humalis.jeton", "jeton-1");
Coffre.Ecrire("humalis.renouvellement", "suite-1");
var chemin = System.IO.Path.GetTempFileName();
async System.Threading.Tasks.Task Dire(System.Threading.Tasks.Task t) { try { await t; Console.WriteLine("§accepté"); } catch (ErreurHumalis e) { Console.WriteLine("§" + e.Message); } }
foreach (var (etat, adresse) in new[] { ${CAS.map(([s, a]) => `("${s}", "${a}")`).join(', ')} })
{
    await Serveur.Appel("/session-" + etat, source: Sources.Publique);
    await Dire(Serveur.Appel(adresse, envoi: new Fiche(), source: Sources.Api));
    await Dire(Fichiers.Envoyer(V.FicheDe(("chemin", chemin), ("nom", "a.png")), adresse, Sources.Api));
    await Dire(Serveur.TelechargerDeLaSource(adresse, Sources.Api, "a.json", _ => null));
}
await Serveur.Appel("/session-ouverte", source: Sources.Publique);
foreach (var adresse in new[] { "/401-dit", "/503-dit" }) await Dire(Serveur.Appel(adresse, envoi: new Fiche(), source: Sources.Publique));`, {
      'Fichiers.cs': `using System;\nusing System.Collections.Generic;\nusing System.IO;\nusing System.Linq;\nusing System.Net;\nusing System.Net.Http;\nusing System.Net.Http.Headers;\nusing System.Threading.Tasks;\nnamespace Humalis;\npublic static class Fichiers\n{\n${envoi.replace('System.Windows.Application.Current?.Dispatcher.BeginInvoke(() => progression(p));', 'progression(p);').replace('Chemins.DUneFiche(chemin)', 'chemin')}`,
    });
    expect(lu(lignes)).toEqual(ATTENDU);
  }, 240_000);

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Swift, par le Serveur.swift produit', async () => {
    const { fichiers } = genererProjetApple(application(base), { nom: 'Essai', source: 'a.humalis' });
    const fichier = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1] as string;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-refus-swift-'));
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
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
Coffre.ecrire("humalis.jeton", Data("jeton-1".utf8))
Coffre.ecrire("humalis.renouvellement", Data("suite-1".utf8))
let image = URL(fileURLWithPath: CommandLine.arguments[1])
func dire(_ action: () async throws -> Void) async { do { try await action(); print("§accepté") } catch { print("§" + raisonDe(error)) } }
for (etat, adresse) in [${CAS.map(([s, a]) => `("${s}", "${a}")`).join(', ')}] {
    try await Serveur.commun.appelSansReponse("/session-" + etat, source: Sources.publique)
    await dire { try await Serveur.commun.appelSansReponse(adresse, envoi: ["id": .texte("x")], source: Sources.api) }
    await dire { _ = try await Serveur.commun.televerserOuEchouer(FichierChoisi(url: image), vers: adresse, comme: ValeurHumalis.self, source: Sources.api) }
    await dire { try await Serveur.commun.telechargerDeLaSourceOuEchouer(adresse, source: Sources.api, fichier: "a.json") }
}
try await Serveur.commun.appelSansReponse("/session-ouverte", source: Sources.publique)
for adresse in ["/401-dit", "/503-dit"] { await dire { try await Serveur.commun.appelSansReponse(adresse, envoi: ["id": .texte("x")], source: Sources.publique) } }
exit(0)
`);
      writeFileSync(join(dossier, 'a.png'), 'x');
      const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(dossier, 'cache'), '-o', 'essai', ...noms, 'Bouchons.swift', 'main.swift'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, CFFIXED_USER_HOME: dossier } });
      expect(c.status, c.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n')).toBe(0);
      expect(lu(await lancer(join(dossier, 'essai'), [join(dossier, 'a.png')], dossier))).toEqual(ATTENDU);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 300_000);

  const jvm = outilsJvm(true);
  it.skipIf('raison' in jvm)('Kotlin, par le Serveur.kt produit', async () => {
    if ('raison' in jvm) return;
    const { fichiers } = genererProjetAndroid(application(base), { nom: 'Essai', source: 'a.humalis' } as never);
    const fichier = (nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1] as string;
    const paquet = fichier('Valeurs.kt').match(/^package (.+)$/m)![1]!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-refus-kotlin-'));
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
object Messages { fun afficher(t: String, g: String) {} }
data class EtatRequete(val statut: String = "repos", val message: String = "")
object Limites { fun faute(a: String, v: String, id: String?, e: Map<String, Any?>): String? = null }
fun ouvrirExterne(u: String) {}
fun montrerFichier(f: File, m: String) {}
fun octetsBornes(flux: java.io.InputStream, octetsMax: Int = 67_108_864): ByteArray = flux.readBytes()
suspend fun dire(action: suspend () -> Unit) { try { action(); println("§accepté") } catch (e: ErreurHumalis) { println("§" + e.raison) } }
fun main(): Unit = runBlocking {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    Coffre.ecrire("humalis.jeton", "jeton-1")
    Coffre.ecrire("humalis.renouvellement", "suite-1")
    for ((etat, adresse) in listOf(${CAS.map(([s, a]) => `"${s}" to "${a}"`).join(', ')})) {
        Serveur.appel("/session-" + etat, source = Sources.publique)
        dire { Serveur.appel(adresse, envoi = mapOf("id" to "x"), source = Sources.api) }
        dire { Serveur.televerserOuEchouer(mapOf("chemin" to ${JSON.stringify(join(dossier, 'a.png'))}, "nom" to "a.png"), adresse, Sources.api) }
        dire { Serveur.telechargerDeLaSourceOuEchouer(adresse, Sources.api, "a.json") }
    }
    Serveur.appel("/session-ouverte", source = Sources.publique)
    for (adresse in listOf("/401-dit", "/503-dit")) dire { Serveur.appel(adresse, envoi = mapOf("id" to "x"), source = Sources.publique) }
    System.out.flush()
    Runtime.getRuntime().halt(0)
}
`);
      const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Os.kt', 'Compose.kt', 'Valeurs.kt', 'Formats.kt', 'Sources.kt', 'Serveur.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n')).toBe(0);
      expect(lu(await lancer(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], dossier))).toEqual(ATTENDU);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 300_000);
});
