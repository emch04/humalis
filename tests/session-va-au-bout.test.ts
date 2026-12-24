import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

/**
 * Une action qui ferme, supprime ou ouvre une session va au bout, même si le bouton qui l'a lancée quitte l'écran pendant que le
 * serveur répond : sinon les jetons et les données du compte resteraient sur l'appareil, alors que le serveur a fermé la session.
 * Une déconnexion efface l'appareil avant d'attendre le serveur : lente, coupée ou sans réseau, elle ne laisse rien à lire.
 */
const app = (base: string) => compiler(programme('source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', 'page "accueil" :', '>titre "A"', '>si utilisateur est connecte :', '>>texte "Bonjour"')).application! as never;

let api: Server, base = '', recus: string[] = [];
beforeAll(async () => {
  api = createServer((req, res) => {
    req.resume().on('end', () => {
      const jeton = /^Bearer jeton-(\w)/.exec(req.headers.authorization ?? '')?.[1];
      recus.push(`${req.url} ${jeton ?? 'personne'}`);
      const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
      // Le réseau tombe pendant la déconnexion de C.
      if (jeton === 'c' && req.url === '/auth/logout') return void req.socket.destroy();
      // Assez lent pour que le bouton quitte l'écran avant la réponse.
      setTimeout(() => (req.url === '/auth/me' ? (jeton ? repondre(200, { data: { id: jeton } }) : repondre(401, {})) : repondre(200, {})), 500);
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { recus = []; });
afterAll(() => { api.closeAllConnections(); api.close(); });

const ATTENDU = [
  'ouverte : a, jeton-a, 0 fermée',
  'pendant : personne, rien, 1 fermée',
  'déconnectée : personne, rien, 1 fermée',
  'ouverte malgré tout : b, jeton-b, 1 fermée',
  'supprimée : personne, rien, 2 fermée, données de b effacées',
  'coupée : personne, rien, 3 fermée',
];
const DEMANDES = ['/auth/me a', '/auth/logout a', '/auth/me personne', '/auth/me b', '/auth/suppression-compte b', '/auth/me personne', '/auth/me c', '/auth/logout c', '/auth/me personne'];

describe('le bouton quitte l’écran pendant que la session change', () => {
  it.skipIf('raison' in jvm)('Android', async () => {
    expect(await jouerKotlin(app(base), base, `
    fun compte(x: String) = mapOf("token" to "jeton-" + x, "refreshToken" to "suite-" + x)
    var fermees = 0; var effacees = ""
    Session.quandSessionFermee.add { fermees++ }
    Session.quandCompteSupprime.add { effacees += it }
    fun dire(quoi: String, fin: String = "") = println("§" + quoi + " : " + (Session.compteGarde ?: "personne") + ", " + (Coffre.lire("humalis.jeton") ?: "rien") + ", " + fermees + " fermée" + fin)
    // La portée d'un composant : elle se ferme quand il quitte l'écran.
    suspend fun quitter(pendant: String = "", action: suspend () -> Unit) {
        val composant = kotlinx.coroutines.CoroutineScope(kotlinx.coroutines.Dispatchers.Default + kotlinx.coroutines.SupervisorJob())
        val geste = composant.launch { action() }
        kotlinx.coroutines.delay(200)
        geste.cancel()
        if (pendant != "") dire(pendant)
        kotlinx.coroutines.delay(1600)
    }
    Session.ouvrir(compte("a")); dire("ouverte")
    quitter("pendant") { Session.seDeconnecter() }; dire("déconnectée")
    quitter { Session.ouvrir(compte("b")) }; dire("ouverte malgré tout")
    quitter { Session.supprimerMonCompte(null) }; dire("supprimée", ", données de " + effacees + " effacées")
    Session.ouvrir(compte("c")); Session.seDeconnecter(); dire("coupée")`)).toEqual(ATTENDU);
    // Une JVM d'ordinateur renvoie d'elle-même une demande coupée : la seconde ne compte pas.
    expect(recus.filter((r, i) => !r.startsWith('/auth/refresh') && r !== recus[i - 1])).toEqual(DEMANDES);
  }, 300_000);

  it.skipIf(!avecSwift)('iPhone, iPad et Mac', async () => {
    expect(await jouerSwift(app(base), `
func compte(_ x: String) -> ValeurHumalis { .fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])]) }
var fermees = 0, effacees = ""
Session.commun.quandSessionFermee.append { fermees += 1 }
Session.commun.quandCompteSupprime.append { effacees += $0 }
@MainActor func dire(_ quoi: String, _ fin: String = "") { print("§\\(quoi) : \\(Session.commun.compteGarde ?? "personne"), \\(Coffre.lire("humalis.jeton").flatMap { String(data: $0, encoding: .utf8) } ?? "rien"), \\(fermees) fermée\\(fin)") }
@MainActor func quitter(_ pendant: String = "", _ action: @escaping @MainActor () async -> Void) async {
  let geste = Task { await action() }
  try? await Task.sleep(for: .milliseconds(200))
  geste.cancel()
  if pendant != "" { dire(pendant) }
  try? await Task.sleep(for: .milliseconds(1600))
}
await Session.commun.ouvrirSession(compte("a")); dire("ouverte")
await quitter("pendant") { await Session.commun.seDeconnecter() }; dire("déconnectée")
await quitter { await Session.commun.ouvrirSession(compte("b")) }; dire("ouverte malgré tout")
await quitter { try? await Session.commun.supprimerMonCompte(motDePasse: nil) }; dire("supprimée", ", données de \\(effacees) effacées")
await Session.commun.ouvrirSession(compte("c")); await Session.commun.seDeconnecter(); dire("coupée")`)).toEqual(ATTENDU);
    expect(recus.filter((r) => !r.startsWith('/auth/refresh'))).toEqual(DEMANDES);
  }, 300_000);

  it.skipIf(!avecDotnet)('Windows : aucune action ne s’annule, et l’appareil est vide avant la réponse', async () => {
    expect(await lancerCs(app(base), `
Configuration.Serveur = "${base}";
Fiche Compte(string x) => V.FicheDe(("token", "jeton-" + x), ("refreshToken", "suite-" + x));
var fermees = 0; var effacees = "";
Session.SessionFermee += () => fermees++;
Session.QuandCompteSupprime.Add(x => { effacees += x; return System.Threading.Tasks.Task.CompletedTask; });
void Dire(string quoi, string fin = "") => Console.WriteLine("§" + quoi + " : " + (Session.IdCompte ?? "personne") + ", " + (Coffre.Lire("humalis.jeton") ?? "rien") + ", " + fermees + " fermée" + fin);
await Session.Ouvrir(Compte("a")); Dire("ouverte");
var sortie = Session.SeDeconnecter(); await System.Threading.Tasks.Task.Delay(200); Dire("pendant");
await sortie; Dire("déconnectée");
await Session.Ouvrir(Compte("b")); Dire("ouverte malgré tout");
await Session.SupprimerMonCompte(null); Dire("supprimée", ", données de " + effacees + " effacées");
await Session.Ouvrir(Compte("c")); await Session.SeDeconnecter(); Dire("coupée");`)).toEqual(ATTENDU);
    expect(recus.filter((r) => !r.startsWith('/auth/refresh'))).toEqual(DEMANDES);
  }, 300_000);
});
