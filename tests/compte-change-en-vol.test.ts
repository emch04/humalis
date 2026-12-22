import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

/**
 * Le compte change pendant qu'une requête est en route. Une requête garde le compte qui l'a envoyée : refusée, elle ne repart
 * jamais avec le jeton d'un autre. Une ouverture ratée ne laisse rien, ni du compte d'avant ni du nouveau. Et une réponse
 * qui arrive peu à peu se ferme avec la session, même quand le serveur se tait.
 */
const app = (base: string) => compiler(programme(
  'source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>donnee question :', '>>message : texte', '>donnee evenement :', '>>texte : texte',
  '>donnee ouverture :', '>>token : texte', '>>refreshToken : texte', '>route "discuter" :', '>>creer question et rend une suite de evenement', '>route "entrer" :', '>>creer ouverture',
  'page "accueil" :', '>variable vu = ""', '>variable reponse = rien', '>titre "A"', '>si utilisateur est connecte :', '>>texte vu', '>bouton "Go"', '>quand l\'utilisateur clique sur "Go" :',
  '>>envoyer requete vers "discuter" de la source "api" avec message = "m" et recevoir chaque evenement :', '>>>changer vu par evenement.texte',
  '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>envoyer requete vers "entrer" de la source "api" avec token = "x" dans reponse', '>>ouvrir la session avec reponse',
)).application! as never;

/** Ce que l'API a reçu, avec le compte de chaque requête ; et combien de temps les réponses peu à peu sont restées ouvertes. */
let api: Server, base = '', recus: string[] = [], fermees: number[] = [], perimes = new Set<string>(), enPanne = false;
beforeAll(async () => {
  api = createServer((req, res) => {
    let corps = '';
    req.on('data', (m) => { corps += m; }).on('end', () => {
      const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
      const jeton = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? 'personne', adresse = req.url!, permis = /^jeton-/.test(jeton) && !perimes.has(jeton);
      if (adresse.startsWith('/perimer/')) { perimes.add(adresse.slice(9)); return repondre(200, { data: {} }); }
      if (adresse === '/panne' || adresse === '/reparer') { enPanne = adresse === '/panne'; return repondre(200, { data: {} }); }
      if (adresse === '/auth/me') return enPanne ? repondre(500, {}) : permis ? repondre(200, { data: { id: jeton[6] } }) : repondre(401, {});
      if (adresse === '/auth/refresh') { const s = /suite-(\w)/.exec(corps)?.[1]; return s ? repondre(200, { data: { token: `jeton-${s}2`, refreshToken: `suite-${s}` } }) : repondre(401, {}); }
      if (adresse === '/auth/logout') return repondre(200, {});
      if (req.method === 'GET' && adresse === '/lent') return repondre(401, {});
      recus.push(`${adresse} ${jeton}`);
      if (adresse === '/discuter') {
        const debut = Date.now();
        res.on('close', () => fermees.push(Date.now() - debut));
        res.writeHead(200, { 'content-type': 'application/x-ndjson' });
        return void res.write('{"texte":"un"}\n');
      }
      // La réponse de « lent » n'arrive qu'après le changement de compte.
      setTimeout(() => (permis && !perimes.has(jeton) ? repondre(200, { data: { id: jeton } }) : repondre(401, { message: 'Non' })), adresse === '/lent' ? 700 : 0);
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { recus = []; fermees = []; perimes = new Set(); enPanne = false; });
afterAll(() => { api.closeAllConnections(); api.close(); });

const ATTENDU = [
  // Le jeton d'A finit, sa session se renouvelle : la requête repart, une fois, avec A.
  'renouvelée : fait',
  // A envoie, B se connecte, A est refusé : rien ne repart.
  'compte changé : refus', 'compte b',
  // Un visiteur envoie, B se connecte.
  'visiteur : refus',
  // Le serveur est en panne pendant l'ouverture : rien d'A, et rien de ce qui n'a pas été reconnu.
  "La session n'a pas pu s'ouvrir.", 'compte personne', 'jeton rien', 'suite rien',
  // Le serveur se tait, la personne se déconnecte.
  'flux un, fini',
];
const verifier = async () => {
  expect(recus).toEqual(['/lent jeton-a', '/lent jeton-a2', '/lent jeton-c', '/lent personne', '/discuter jeton-d']);
  for (let i = 0; i < 40 && !fermees.length; i++) await new Promise((r) => setTimeout(r, 50));
  expect(fermees[0]).toBeLessThan(3000);
};

describe('le compte change pendant une requête', () => {
  it.skipIf(!avecDotnet)('C#', async () => {
    const f = genererProjetWindows(app(base), { nom: 'Essai', source: 'a.humalis' } as never).fichiers, prendre = (nom: string) => String([...f].find(([c]) => c.endsWith(`/${nom}`))![1]);
    expect(await lancerCs(app(base), `
Configuration.Serveur = "${base}";
Fiche Compte(string x) => V.FicheDe(("token", "jeton-" + x), ("refreshToken", "suite-" + x));
void Dire(string t) => Console.WriteLine("§" + t);
async System.Threading.Tasks.Task Api(string chemin) { using var h = new System.Net.Http.HttpClient(); await h.GetAsync("${base}" + chemin); }
async System.Threading.Tasks.Task<string> Lent() { try { await Serveur.Appel("/lent", "POST", V.FicheDe(("x", "1")), source: Sources.Api); return "fait"; } catch (ErreurHumalis) { return "refus"; } }
await Session.Ouvrir(Compte("a"));
await Api("/perimer/jeton-a");
Dire("renouvelée : " + await Lent());
await Session.Ouvrir(Compte("c"));
var enVol = Lent(); await System.Threading.Tasks.Task.Delay(150);
await Api("/perimer/jeton-c");
await Session.Ouvrir(Compte("b"));
Dire("compte changé : " + await enVol); Dire("compte " + (Session.IdCompte ?? "personne"));
await Session.SeDeconnecter();
enVol = Lent(); await System.Threading.Tasks.Task.Delay(300);
await Session.Ouvrir(Compte("b"));
Dire("visiteur : " + await enVol);
await Api("/panne");
try { await Session.OuvrirAvecReponse(Compte("a")); } catch (ErreurHumalis e) { Dire(e.Message); }
Dire("compte " + (Session.IdCompte ?? "personne")); Dire("jeton " + (Coffre.Lire("humalis.jeton") ?? "rien")); Dire("suite " + (Coffre.Lire("humalis.renouvellement") ?? "rien"));
await Api("/reparer");
await Session.Ouvrir(Compte("d"));
var page = new ReponsesOuvertesHumalis(); var vu = "";
var flux = Serveur.RecevoirOuEchouer("/discuter", V.FicheDe(("message", "m")), Sources.Api, page, e => { vu += V.T(V.Champ(e, "texte")); return System.Threading.Tasks.Task.CompletedTask; });
await System.Threading.Tasks.Task.Delay(400);
await Session.SeDeconnecter();
Dire("flux " + vu + (await System.Threading.Tasks.Task.WhenAny(flux, System.Threading.Tasks.Task.Delay(3000)) == flux ? ", fini" : ", ouvert"));`, { 'Suites.cs': prendre('Suites.cs'), 'FluxBornes.cs': prendre('FluxBornes.cs') })).toEqual(ATTENDU);
    await verifier();
  }, 240_000);

  it.skipIf(!avecSwift)('Swift', async () => {
    expect(await jouerSwift(app(base), `
struct Evenement: Codable { var texte: String? }
func dire(_ t: String) { print("§" + t) }
func compte(_ x: String) -> ValeurHumalis { .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)]) }
func api(_ chemin: String) async { _ = try? await URLSession.shared.data(from: URL(string: "${base}" + chemin)!) }
func attendre(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
@MainActor func ouvrir(_ x: String) async { await Session.commun.ouvrirSession(.fiche(["data": compte(x)])) }
@MainActor func lent() async -> String { do { try await Serveur.commun.appelSansReponse("/lent", methode: "POST", envoi: ["x": .texte("1")], source: Sources.api); return "fait" } catch { return "refus" } }
@MainActor func garde(_ cle: String) -> String { Coffre.lire(cle).flatMap { String(data: $0, encoding: .utf8) } ?? "rien" }
await ouvrir("a")
await api("/perimer/jeton-a")
dire("renouvelée : " + (await lent()))
await ouvrir("c")
var enVol = Task { await lent() }; await attendre(150)
await api("/perimer/jeton-c")
await ouvrir("b")
dire("compte changé : " + (await enVol.value)); dire("compte " + (Session.commun.compteGarde ?? "personne"))
await Session.commun.seDeconnecter()
enVol = Task { await lent() }; await attendre(300)
await ouvrir("b")
dire("visiteur : " + (await enVol.value))
await api("/panne")
do { try await Session.commun.ouvrirAvecReponse(compte("a")) } catch { dire(raisonDe(error)) }
dire("compte " + (Session.commun.compteGarde ?? "personne")); dire("jeton " + garde("humalis.jeton")); dire("suite " + garde("humalis.renouvellement"))
await api("/reparer")
await ouvrir("d")
let page = ReponsesOuvertesHumalis()
var vu = "", fini = false
Task { try? await Serveur.commun.recevoirOuEchouer("/discuter", comme: Evenement.self, envoi: ["message": .texte("m")], source: Sources.api, page: page) { vu += $0.texte ?? "" }; fini = true }
await attendre(400)
await Session.commun.seDeconnecter()
for _ in 0..<30 where !fini { await attendre(100) }
dire("flux " + vu + (fini ? ", fini" : ", ouvert"))`)).toEqual(ATTENDU);
    await verifier();
  }, 300_000);

  it.skipIf('raison' in jvm)('Kotlin', async () => {
    expect(await jouerKotlin(app(base), base, `
    fun dire(t: String) = println("§" + t)
    fun compte(x: String) = mapOf("token" to "jeton-" + x, "refreshToken" to "suite-" + x)
    fun api(chemin: String) = java.net.URL(Configuration.SERVEUR + chemin).readText()
    suspend fun lent() = try { Serveur.appel("/lent", "POST", mapOf("x" to "1"), source = Sources.api); "fait" } catch (e: ErreurHumalis) { "refus" }
    val fond = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default)
    Session.ouvrir(compte("a"))
    api("/perimer/jeton-a")
    dire("renouvelée : " + lent())
    Session.ouvrir(compte("c"))
    var enVol = fond.async { lent() }; kotlinx.coroutines.delay(150)
    api("/perimer/jeton-c")
    Session.ouvrir(compte("b"))
    dire("compte changé : " + enVol.await()); dire("compte " + (Session.compteGarde ?: "personne"))
    Session.seDeconnecter()
    enVol = fond.async { lent() }; kotlinx.coroutines.delay(300)
    Session.ouvrir(compte("b"))
    dire("visiteur : " + enVol.await())
    api("/panne")
    try { Session.ouvrirAvecReponse(compte("a")) } catch (e: ErreurHumalis) { dire(e.raison) }
    dire("compte " + (Session.compteGarde ?: "personne")); dire("jeton " + (Coffre.lire("humalis.jeton") ?: "rien")); dire("suite " + (Coffre.lire("humalis.renouvellement") ?: "rien"))
    api("/reparer")
    Session.ouvrir(compte("d"))
    val page = ReponsesOuvertesHumalis()
    var vu = ""
    fond.async { Serveur.recevoirOuEchouer("/discuter", mapOf("message" to "m"), Sources.api, page = page) { vu += texte(champ(it, "texte")) } }
    kotlinx.coroutines.delay(400)
    // La JVM d'un ordinateur n'interrompt pas une lecture en cours, Android si : ici, on regarde que la réponse est bien coupée.
    val autre = page.ouvrir(deLaSession = true)
    val libre = page.ouvrir(deLaSession = false)
    Session.seDeconnecter()
    dire("flux " + vu + (if (autre.arretee && !libre.arretee) ", fini" else ", ouvert"))`)).toEqual(ATTENDU);
    await verifier();
  }, 300_000);
});
