import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

/**
 * A se déconnecte dans le métro. L'appareil l'oublie tout de suite, mais le serveur n'en sait rien : sa session et ses alertes y vivent
 * encore. L'application le lui dit dès qu'il répond, sans jamais rouvrir A, et sans toucher à la session de B, entré entre-temps.
 * Les fichiers de passage d'A (une photo, un enregistrement) partent avec lui.
 */
const app = () => compiler(programme('source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', 'page "accueil" :', '>titre "A"', '>si utilisateur est connecte :', '>>texte "Bonjour"')).application! as never;
let api: Server, base = '', ouvertes = new Set<string>(), coupe = false, expires = new Set<string>(), lectures: string[] = [];
beforeAll(async () => {
  api = createServer((req, res) => {
    let corps = '';
    req.on('data', (m) => { corps += m; }).on('end', () => {
      const jeton = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1], compte = jeton?.[6], valable = jeton !== undefined && !expires.has(jeton) && ouvertes.has(compte!);
      const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
      if (req.url === '/couper' || req.url === '/revenir') { coupe = req.url === '/couper'; return repondre(200, {}); }
      if (req.url === '/ouvertes') return repondre(200, [...ouvertes].sort().join(''));
      if (req.url!.startsWith('/expirer/')) { expires.add(req.url!.slice(9)); return repondre(200, {}); }
      if (req.url === '/auth/me') { lectures.push(compte ?? 'personne'); return valable ? repondre(200, { data: { id: compte } }) : repondre(401, {}); }
      if (coupe) return void req.socket.destroy();
      if (req.url === '/auth/refresh') { const s = /suite-(\w)/.exec(corps)?.[1]; return s && ouvertes.has(s) ? repondre(200, { data: { token: `jeton-${s}2`, refreshToken: `suite-${s}` } }) : repondre(401, {}); }
      if (req.url === '/auth/logout') { if (!valable) return repondre(401, {}); ouvertes.delete(compte!); return repondre(200, {}); }
      repondre(404, {});
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { ouvertes = new Set(['a', 'b']); coupe = false; expires = new Set(); lectures = []; });
afterAll(() => { api.closeAllConnections(); api.close(); });

const ATTENDU = ['sortie coupée : personne, jeton rien, fichiers 0', 'chez le serveur : ab', 'B entré : b', 'réseau revenu : b, adieux finis', 'B toujours là : b'];
const verifier = () => { expect([...ouvertes]).toEqual(['b']); expect(lectures.lastIndexOf('a')).toBe(lectures.indexOf('a')); };

describe('une sortie sans réseau se finit au retour du serveur', () => {
  it.skipIf('raison' in jvm)('Android', async () => {
    expect(await jouerKotlin(app(), base, `
    fun compte(x: String) = mapOf("token" to "jeton-" + x, "refreshToken" to "suite-" + x)
    fun api(c: String) = java.net.URL(Configuration.SERVEUR + c).readText().trim('"')
    fun dire(q: String, v: String) = println("§" + q + " : " + v)
    Session.ouvrir(compte("a"))
    val passage = File(Appli.contexte.cacheDir, "humalis").apply { mkdirs() }; File(passage, "photo-1.jpg").writeText("A")
    api("/expirer/jeton-a"); api("/couper")
    Session.seDeconnecter()
    dire("sortie coupée", (Session.compteGarde ?: "personne") + ", jeton " + (Coffre.lire("humalis.jeton") ?: "rien") + ", fichiers " + (passage.listFiles()?.size ?: 0))
    dire("chez le serveur", api("/ouvertes"))
    Session.ouvrir(compte("b")); dire("B entré", Session.compteGarde ?: "personne")
    api("/revenir")
    for (i in 0 until 100) { if (Coffre.lire("humalis.adieux") == null) break; kotlinx.coroutines.delay(100) }
    dire("réseau revenu", api("/ouvertes") + ", adieux " + (if (Coffre.lire("humalis.adieux") == null) "finis" else "restés"))
    dire("B toujours là", Session.compteGarde ?: "personne")`)).toEqual(ATTENDU);
    verifier();
  }, 300_000);

  it.skipIf(!avecSwift)('iPhone, iPad et Mac', async () => {
    expect(await jouerSwift(app(), `
func compte(_ x: String) -> ValeurHumalis { .fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])]) }
func api(_ c: String) async -> String { ((try? await URLSession.shared.data(from: URL(string: "${base}" + c)!)).map { String(decoding: $0.0, as: UTF8.self) } ?? "").trimmingCharacters(in: ["\\""]) }
func dire(_ q: String, _ v: String) { print("§\\(q) : \\(v)") }
let s = Session.commun
await s.ouvrirSession(compte("a"))
try? Data("A".utf8).write(to: DossierDePassage.ouvert.appendingPathComponent("photo-1.jpg"))
_ = await api("/expirer/jeton-a"); _ = await api("/couper")
await s.seDeconnecter()
dire("sortie coupée", "\\(s.compteGarde ?? "personne"), jeton \\(Coffre.lire("humalis.jeton") == nil ? "rien" : "resté"), fichiers \\((try? FileManager.default.contentsOfDirectory(atPath: DossierDePassage.url.path))?.count ?? 0)")
dire("chez le serveur", await api("/ouvertes"))
await s.ouvrirSession(compte("b")); dire("B entré", s.compteGarde ?? "personne")
_ = await api("/revenir")
for _ in 0..<100 where Coffre.lire("humalis.adieux") != nil { try? await Task.sleep(for: .milliseconds(100)) }
dire("réseau revenu", "\\(await api("/ouvertes")), adieux \\(Coffre.lire("humalis.adieux") == nil ? "finis" : "restés")")
dire("B toujours là", s.compteGarde ?? "personne")`)).toEqual(ATTENDU);
    verifier();
  }, 300_000);

  it.skipIf(!avecDotnet)('Windows', async () => {
    expect(await lancerCs(app(), `
Configuration.Serveur = "${base}";
Fiche Compte(string x) => V.FicheDe(("token", "jeton-" + x), ("refreshToken", "suite-" + x));
async System.Threading.Tasks.Task<string> Api(string c) { using var h = new System.Net.Http.HttpClient(); return (await h.GetStringAsync("${base}" + c)).Trim('"'); }
void Dire(string q, string v) => Console.WriteLine("§" + q + " : " + v);
var passage = System.IO.Path.Combine(System.IO.Path.GetTempPath(), "humalis-" + Configuration.Identifiant);
await Session.Ouvrir(Compte("a"));
System.IO.Directory.CreateDirectory(passage); System.IO.File.WriteAllText(System.IO.Path.Combine(passage, "photo-1.jpg"), "A");
await Api("/expirer/jeton-a"); await Api("/couper");
await Session.SeDeconnecter();
Dire("sortie coupée", (Session.IdCompte ?? "personne") + ", jeton " + (Coffre.Lire("humalis.jeton") ?? "rien") + ", fichiers " + System.IO.Directory.GetFiles(passage).Length);
Dire("chez le serveur", await Api("/ouvertes"));
await Session.Ouvrir(Compte("b")); Dire("B entré", Session.IdCompte ?? "personne");
await Api("/revenir");
for (var i = 0; i < 100 && Coffre.Lire("humalis.adieux") is not null; i++) await System.Threading.Tasks.Task.Delay(100);
Dire("réseau revenu", await Api("/ouvertes") + ", adieux " + (Coffre.Lire("humalis.adieux") is null ? "finis" : "restés"));
Dire("B toujours là", Session.IdCompte ?? "personne");
System.IO.Directory.Delete(passage, true);`)).toEqual(ATTENDU);
    verifier();
  }, 300_000);
});
