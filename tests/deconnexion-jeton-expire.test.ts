import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

/**
 * L'application dort une heure, puis la personne se déconnecte : son jeton court a expiré, et le serveur refuse la déconnexion (401).
 * S'arrêter là laisserait la session ouverte sur le serveur : un jeton de renouvellement copié la rouvrirait. L'application, qui a
 * déjà tout effacé chez elle, renouvelle une dernière fois et ferme vraiment. Un serveur muet ne la retient pas, et rien ne revient.
 */
const app = () => compiler(programme('source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', 'page "accueil" :', '>titre "A"', '>si utilisateur est connecte :', '>>texte "Bonjour"')).application! as never;

let api: Server, base = '', ouvertes = new Set<string>(), expires = new Set<string>(), recus: string[] = [];
beforeAll(async () => {
  api = createServer((req, res) => {
    let corps = '';
    req.on('data', (m) => { corps += m; }).on('end', () => {
      const jeton = /^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1], valable = jeton !== undefined && !expires.has(jeton), compte = jeton?.[6];
      const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
      if (req.url!.startsWith('/expirer/')) { expires.add(req.url!.slice(9)); return repondre(200, {}); }
      if (req.url === '/auth/me') return valable ? repondre(200, { data: { id: compte } }) : repondre(401, {});
      recus.push(`${req.url} ${jeton ?? 'personne'}`);
      if (req.url === '/auth/refresh') {
        const suite = /suite-(\w)/.exec(corps)?.[1];
        // Le serveur ne répond plus à C.
        if (suite === 'c') return void req.socket.destroy();
        return suite && ouvertes.has(suite) ? repondre(200, { data: { token: `jeton-${suite}2`, refreshToken: `suite-${suite}` } }) : repondre(401, {});
      }
      if (req.url === '/auth/logout') { if (!valable) return repondre(401, {}); ouvertes.delete(compte!); return repondre(200, {}); }
      repondre(404, {});
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { ouvertes = new Set(['a', 'b', 'c']); expires = new Set(); recus = []; });
afterAll(() => { api.closeAllConnections(); api.close(); });

const ATTENDU = ['a : personne, jeton rien, suite rien', 'b : personne, jeton rien, suite rien', 'c : personne, jeton rien, suite rien', 'messages : 0'];
const verifier = () => {
  // A et B sont fermées sur le serveur ; C ne pouvait pas l'être, et l'appareil n'en garde rien.
  expect([...ouvertes]).toEqual(['c']);
  expect(recus.filter((r, i) => r !== recus[i - 1])).toEqual(['/auth/logout jeton-a', '/auth/logout jeton-b', '/auth/refresh personne', '/auth/logout jeton-b2', '/auth/logout jeton-c', '/auth/refresh personne']);
};

describe('se déconnecter avec un jeton expiré ferme la session sur le serveur', () => {
  it.skipIf('raison' in jvm)('Android', async () => {
    expect(await jouerKotlin(app(), base, `
    fun compte(x: String) = mapOf("token" to "jeton-" + x, "refreshToken" to "suite-" + x)
    suspend fun sortir(x: String, expire: Boolean) {
        Session.ouvrir(compte(x))
        if (expire) java.net.URL(Configuration.SERVEUR + "/expirer/jeton-" + x).readText()
        Session.seDeconnecter()
        println("§" + x + " : " + (Session.compteGarde ?: "personne") + ", jeton " + (Coffre.lire("humalis.jeton") ?: "rien") + ", suite " + (Coffre.lire("humalis.renouvellement") ?: "rien"))
    }
    sortir("a", false); sortir("b", true); sortir("c", true)
    println("§messages : " + Messages.dits.size)`)).toEqual(ATTENDU);
    verifier();
  }, 300_000);

  it.skipIf(!avecSwift)('iPhone, iPad et Mac', async () => {
    expect(await jouerSwift(app(), `
@MainActor func garde(_ cle: String) -> String { Coffre.lire(cle).flatMap { String(data: $0, encoding: .utf8) } ?? "rien" }
@MainActor func sortir(_ x: String, _ expire: Bool) async {
  await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])]))
  if expire { _ = try? await URLSession.shared.data(from: URL(string: "${base}/expirer/jeton-" + x)!) }
  await Session.commun.seDeconnecter()
  print("§\\(x) : \\(Session.commun.compteGarde ?? "personne"), jeton \\(garde("humalis.jeton")), suite \\(garde("humalis.renouvellement"))")
}
await sortir("a", false); await sortir("b", true); await sortir("c", true)
print("§messages : \\(Messages.commun.liste.count)")`)).toEqual(ATTENDU);
    verifier();
  }, 300_000);

  it.skipIf(!avecDotnet)('Windows', async () => {
    expect(await lancerCs(app(), `
Configuration.Serveur = "${base}";
async System.Threading.Tasks.Task Sortir(string x, bool expire)
{
    await Session.Ouvrir(V.FicheDe(("token", "jeton-" + x), ("refreshToken", "suite-" + x)));
    if (expire) { using var h = new System.Net.Http.HttpClient(); await h.GetAsync("${base}/expirer/jeton-" + x); }
    await Session.SeDeconnecter();
    Console.WriteLine("§" + x + " : " + (Session.IdCompte ?? "personne") + ", jeton " + (Coffre.Lire("humalis.jeton") ?? "rien") + ", suite " + (Coffre.Lire("humalis.renouvellement") ?? "rien"));
}
await Sortir("a", false); await Sortir("b", true); await Sortir("c", true);
Console.WriteLine("§messages : " + Messages.Dits.Count);`)).toEqual(ATTENDU);
    verifier();
  }, 300_000);
});
