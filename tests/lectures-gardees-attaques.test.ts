import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

/**
 * « pages gardees sur l'appareil », attaquées : le vrai client de chaque cible, devant un vrai serveur. A et B se passent le même
 * appareil ; A se déconnecte pendant que le serveur répond encore. B ne voit jamais rien d'A, et rien d'A ne reste sur le disque.
 * Une page préparée, elle, ne perd pas ce qu'elle gardait parce que le serveur demande d'attendre, et n'en garde rien s'il le réserve.
 */
const app = () => compiler(programme("source \"api\" :", `>adresse "${base}"`, '>session astratra', '>essais 0', '', "pages gardees sur l'appareil", '',
  'page "accueil" :', '>titre "A"', '>variable lignes = []', '>quand la page se charge :', '>>envoyer requete vers "libre" de la source "api" dans lignes', '>si utilisateur est connecte :', '>>texte "{lignes}"')).application! as never;

let api: Server, base = '', modes = new Map<string, string>(), servies = new Map<string, number>();
beforeAll(async () => {
  api = createServer((req, res) => {
    req.resume().on('end', () => {
      const compte = /^Bearer jeton-(\w)/.exec(req.headers.authorization ?? '')?.[1], adresse = req.url!;
      const repondre = (statut: number, d: unknown, entetes = {}) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close', ...entetes }); res.end(JSON.stringify(d)); };
      const reglage = /^\/mode\/(\w+)\/(\w+)$/.exec(adresse);
      if (reglage) { modes.set(`/${reglage[1]}`, reglage[2]!); return repondre(200, {}); }
      if (adresse === '/auth/me') return compte ? repondre(200, { data: { id: compte } }) : repondre(401, {});
      if (adresse.startsWith('/auth/')) return repondre(200, {});
      if (!compte) return repondre(401, {});
      const fois = (servies.get(adresse) ?? 0) + 1, mode = modes.get(adresse) ?? '';
      servies.set(adresse, fois);
      const secret = { data: [`secret ${fois} de ${compte}`] };
      if (mode === 'lent') return void setTimeout(() => repondre(200, secret), 900);
      if (mode === 'prive') return repondre(200, secret, { 'cache-control': 'private, no-store' });
      if (/^\d+$/.test(mode)) return repondre(Number(mode), { message: 'Non' });
      repondre(200, secret);
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { modes = new Map(); servies = new Map(); });
afterAll(() => { api.closeAllConnections(); api.close(); });

const ATTENDU = [
  // A lit, se déconnecte, B se connecte, puis la réponse d'A arrive : elle n'est rendue à personne.
  'réponse tardive : rien',
  // La page d'A montrait sa version gardée et attendait la neuve : la neuve ne s'écrit pas chez B.
  'page restée ouverte : secret 1 de a',
  'sur le disque : 0, clé effacée',
  'B, sans serveur : rien',
  'B, serveur revenu : secret 3 de b',
  // Les pages préparées de B.
  '429 : secret 1 de b',
  '404 : rien',
  'no-store : rien',
];

describe('deux comptes sur le même appareil, une réponse en retard', () => {
  it.skipIf('raison' in jvm)('Android', async () => {
    expect(await jouerKotlin(app(), base, `
    val s = Sources.api
    fun compte(x: String) = mapOf("token" to "jeton-" + x, "refreshToken" to "suite-" + x)
    fun mode(page: String, m: String) = java.net.URL(Configuration.SERVEUR + "/mode/" + page + "/" + m).readText()
    fun dit(v: Any?) = (v as? List<*>)?.joinToString("+")?.ifEmpty { "rien" } ?: "rien"
    fun dire(quoi: String, v: String) = println("§" + quoi + " : " + v)
    suspend fun pause(ms: Long) = kotlinx.coroutines.delay(ms)
    val fond = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default + kotlinx.coroutines.SupervisorJob())
    fun disque() = File(Appli.contexte.noBackupFilesDir, "humalis-lectures").listFiles()?.size ?: 0

    Session.ouvrir(compte("a"))
    LecturesGardees.lire("/page", source = s); mode("page", "lent"); mode("lente", "lent"); pause(2100)
    var tardive: Any? = null
    val jetons = JetonsRequetes.partages
    // Comme le code produit : une réponse ne s'écrit que si sa demande est la dernière.
    fond.launch { val j = jetons.nouveau("liste"); LecturesGardees.lire("/lente", source = s)?.let { if (jetons.estDernier("liste", j)) tardive = it } }
    val vus = mutableListOf<String>()
    val chargement = LecturesGardees.Chargement(fond)
    chargement.commencer { }
    val jp = jetons.nouveau("page")
    chargement.lire("montrer", "/page", source = s) { if (jetons.estDernier("page", jp)) vus.add(dit(it)) }
    pause(200)
    Session.seDeconnecter()
    Session.ouvrir(compte("b"))
    pause(1500)
    dire("réponse tardive", dit(tardive)); dire("page restée ouverte", vus.joinToString(", "))
    dire("sur le disque", disque().toString() + ", clé " + (if (Coffre.lire("humalis.lectures") == null) "effacée" else "restée"))
    mode("page", "503"); dire("B, sans serveur", dit(LecturesGardees.lire("/page", source = s)))
    mode("page", "libre"); dire("B, serveur revenu", dit(LecturesGardees.lire("/page", source = s)).replace(Regex("secret \\\\d+"), "secret 3"))
    suspend fun preparee(page: String, m: String) {
        LecturesGardees.lire("/" + page, source = s); mode(page, m); pause(20); LecturesGardees.envoiReussi()
        LecturesGardees.preparer("/" + page, source = s)
        mode(page, "503"); dire(if (m == "prive") "no-store" else m, dit(LecturesGardees.lire("/" + page, source = s)))
    }
    preparee("limitee", "429"); preparee("partie", "404"); preparee("reservee", "prive")`)).toEqual(ATTENDU);
  }, 300_000);

  it.skipIf(!avecSwift)('iPhone, iPad et Mac', async () => {
    expect(await jouerSwift(app(), `
let s = Sources.api
func compte(_ x: String) -> ValeurHumalis { .fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])]) }
func mode(_ page: String, _ m: String) async { _ = try? await URLSession.shared.data(from: URL(string: "${base}/mode/" + page + "/" + m)!) }
func dit(_ v: [String]?) -> String { let t = (v ?? []).joined(separator: "+"); return t.isEmpty ? "rien" : t }
func dire(_ quoi: String, _ v: String) { print("§" + quoi + " : " + v) }
func pause(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
let l = LecturesGardees.commun
@MainActor func lire(_ a: String) async -> [String]? { await l.lire(a, comme: [String].self, source: s) }
let dossier = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("humalis/humalis-lectures")

await Session.commun.ouvrirSession(compte("a"))
_ = await lire("/page"); await mode("page", "lent"); await mode("lente", "lent"); await pause(2100)
var tardive: [String]? = nil
let jetons = JetonsRequetes.partages
Task { let j = jetons.nouveau("liste"); if let v = await lire("/lente"), jetons.estDernier("liste", j) { tardive = v } }
var vus: [String] = []
let chargement = LecturesGardees.Chargement()
chargement.commencer { }
let jp = jetons.nouveau("page")
if let v = await chargement.lire("montrer", "/page", comme: [String].self, source: s, plusTard: { if jetons.estDernier("page", jp) { vus.append(dit($0)) } }), jetons.estDernier("page", jp) { vus.insert(dit(v), at: 0) }
await pause(200)
await Session.commun.seDeconnecter()
await Session.commun.ouvrirSession(compte("b"))
await pause(1500)
dire("réponse tardive", dit(tardive)); dire("page restée ouverte", vus.joined(separator: ", "))
dire("sur le disque", "\\(((try? FileManager.default.contentsOfDirectory(atPath: dossier.path)) ?? []).count), clé \\(Coffre.lire("humalis.lectures") == nil ? "effacée" : "restée")")
await mode("page", "503"); dire("B, sans serveur", dit(await lire("/page")))
await mode("page", "libre"); dire("B, serveur revenu", dit(await lire("/page")).replacingOccurrences(of: "secret \\\\d+", with: "secret 3", options: .regularExpression))
l.demarrer([]) { [] }; await pause(300)
@MainActor func preparee(_ page: String, _ m: String) async {
  _ = await lire("/" + page); await mode(page, m); await pause(20); l.envoiReussi()
  _ = await l.preparer("/" + page, comme: [String].self, source: s)
  await mode(page, "503"); dire(m == "prive" ? "no-store" : m, dit(await lire("/" + page)))
}
await preparee("limitee", "429"); await preparee("partie", "404"); await preparee("reservee", "prive")`)).toEqual(ATTENDU);
  }, 300_000);

  it.skipIf(!avecDotnet)('Windows', async () => {
    const fichiers = genererProjetWindows(app(), { nom: 'Essai', source: 'a.humalis' } as never).fichiers;
    expect(await lancerCs(app(), `
Configuration.Serveur = "${base}";
var s = Sources.Api;
Fiche Compte(string x) => V.FicheDe(("token", "jeton-" + x), ("refreshToken", "suite-" + x));
async System.Threading.Tasks.Task Mode(string page, string m) { using var h = new System.Net.Http.HttpClient(); await h.GetAsync("${base}/mode/" + page + "/" + m); }
string Dit(object? v) => v is Liste l && l.Count > 0 ? string.Join("+", l) : "rien";
void Dire(string quoi, string v) => Console.WriteLine("§" + quoi + " : " + v);
async System.Threading.Tasks.Task<object?> Lire(string a) => (await LecturesGardees.Lire(a, source: s)).valeur;
var dossier = System.IO.Path.Combine(Memoire.Dossier, "lectures");

await Session.Ouvrir(Compte("a"));
await Lire("/page"); await Mode("page", "lent"); await Mode("lente", "lent"); await System.Threading.Tasks.Task.Delay(2100);
object? tardive = null;
var page = new PageDEssai();
async System.Threading.Tasks.Task Tard() { var j = page.Un("partage:liste"); var v = await Lire("/lente"); if (v is not null && page.Dernier("partage:liste", j)) tardive = v; }
_ = Tard();
var vus = new System.Collections.Generic.List<string>();
var chargement = new LecturesGardees.Chargement();
chargement.Commencer(() => System.Threading.Tasks.Task.CompletedTask);
var jp = page.Un("partage:page");
await chargement.Lire("montrer", "/page", v => { if (page.Dernier("partage:page", jp)) vus.Add(Dit(v)); }, source: s);
await System.Threading.Tasks.Task.Delay(200);
await Session.SeDeconnecter();
await Session.Ouvrir(Compte("b"));
await System.Threading.Tasks.Task.Delay(1500);
Dire("réponse tardive", Dit(tardive)); Dire("page restée ouverte", string.Join(", ", vus));
Dire("sur le disque", (System.IO.Directory.Exists(dossier) ? System.IO.Directory.GetFiles(dossier).Length : 0) + ", clé " + (Coffre.Lire("humalis.lectures") is null ? "effacée" : "restée"));
await Mode("page", "503"); Dire("B, sans serveur", Dit(await Lire("/page")));
await Mode("page", "libre"); Dire("B, serveur revenu", System.Text.RegularExpressions.Regex.Replace(Dit(await Lire("/page")), "secret \\\\d+", "secret 3"));
async System.Threading.Tasks.Task Preparee(string page, string m)
{
    await Lire("/" + page); await Mode(page, m); await System.Threading.Tasks.Task.Delay(20); LecturesGardees.EnvoiReussi();
    await LecturesGardees.Preparer("/" + page, source: s);
    await Mode(page, "503"); Dire(m == "prive" ? "no-store" : m, Dit(await Lire("/" + page)));
}
await Preparee("limitee", "429"); await Preparee("partie", "404"); await Preparee("reservee", "prive");`, {
      'LecturesGardees.cs': String([...fichiers].find(([c]) => c.endsWith('/LecturesGardees.cs'))![1]),
      'EtatServeur.cs': String([...fichiers].find(([c]) => c.endsWith('/EtatServeur.cs'))![1]),
      'PageDEssai.cs': `using System.Collections.Generic; namespace Humalis;\npublic sealed class PageDEssai {\n${/    private readonly Dictionary<string, [^=]+> jetons = new\(\);[\s\S]*?protected bool EstDernier[^\n]*\n/.exec(String([...fichiers].find(([c]) => c.endsWith('/Systeme.cs'))![1]))![0]}    public int Un(string v) => Jeton(v);\n    public bool Dernier(string v, int j) => EstDernier(v, j);\n}\n`,
      'Calcul.cs': 'namespace Humalis; public static class Calcul { public static bool Pareil(object? a, object? b) => V.EnJson(a) == V.EnJson(b); }',
    })).toEqual(ATTENDU);
  }, 300_000);
});
