import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

/**
 * Un compte qui a une deuxième étape entre par Google ou Apple : l'application ouvre la même fenêtre qu'après un mot de passe, et rien ne
 * s'ouvre avant le code. Renoncer laisse en place la personne déjà là ; l'appareil de confiance de son compte passe sans fenêtre.
 */
const app = () => compiler(programme('source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', 'page "accueil" :', '>titre "A"', '>si utilisateur est connecte :', '>>texte "Bonjour"')).application! as never;
let api: Server, base = '', recus: Record<string, unknown>[] = [];
beforeAll(async () => {
  api = createServer((req, res) => {
    let corps = '';
    req.on('data', (m) => { corps += m; }).on('end', () => {
      const lu = (corps ? JSON.parse(corps) : {}) as Record<string, string | boolean>;
      const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close', 'set-cookie': 'astratra_csrf=essai; Path=/' }); res.end(JSON.stringify(d)); };
      const session = (x: string) => ({ data: { token: `jeton-${x}`, refreshToken: `suite-${x}`, appareil: `appareil-${x}` } });
      if (req.url === '/auth/me') { const x = /^Bearer jeton-(\w)/.exec(req.headers.authorization ?? '')?.[1]; return x ? repondre(200, { data: { id: x } }) : repondre(401, {}); }
      if (req.url === '/auth/logout') return repondre(200, {});
      if (req.method === 'GET') return repondre(200, { clientId: 'web', clientIdBureau: 'bureau' });
      if (req.url === '/auth/google' || req.url === '/auth/google/echange') {
        const x = String(lu.idToken ?? lu.code);
        recus.push(lu);
        if (lu.etapeCode !== true) return repondre(403, { code: 'code_requis', erreur: 'ce compte demande un code' });
        return repondre(200, lu.appareil === `appareil-${x}` ? session(x) : { data: { etape: 'code', jeton: `etape-${x}`, moyens: [{ moyen: 'email', indice: 'a…' }], confiance: 30 } });
      }
      if (req.url === '/auth/double/verifier') return lu.code === '123456' ? repondre(200, session(String(lu.jeton).at(-1)!)) : repondre(401, {});
      repondre(404, {});
    });
  });
  await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
beforeEach(() => { recus = []; });
afterAll(() => { api.closeAllConnections(); api.close(); });

const ATTENDU = ['sans écran : Ce compte demande un code., personne', 'renoncé : personne', 'pendant l’étape : personne, jeton rien, étape etape-a', 'code donné : a', 'appareil de confiance : a, fenêtres 2', 'B est là, C renonce : b, fenêtres 3'];
const verifier = () => expect(recus.map((r) => [r.etapeCode ?? 'tu', r.appareil ?? 'aucun'])).toEqual([['tu', 'aucun'], [true, 'aucun'], [true, 'aucun'], [true, 'appareil-a'], [true, 'appareil-b']]);

describe('l’étape du code après Google ou Apple', () => {
  it.skipIf('raison' in jvm)('Android', async () => {
    expect(await jouerKotlin(app(), base, `
    fun dire(q: String, v: String) = println("§" + q + " : " + v)
    fun la() = Session.compteGarde ?: "personne"
    suspend fun google(x: String) = try { Session.ouvrirAvecJeton("/auth/google", x, "n"); "" } catch (e: ErreurHumalis) { e.message ?: "" }
    dire("sans écran", google("a") + ", " + la())
    var fenetres = 0; var code = ""; var pendant = ""
    Session.demanderCode = { etape ->
        fenetres++
        pendant = la() + ", jeton " + (Coffre.lire("humalis.jeton") ?: "rien") + ", étape " + texte(champ(etape, "jeton"))
        if (code.isEmpty()) false else { val r = Session.brut("/auth/double/verifier", "POST", fiche("jeton" to texte(champ(etape, "jeton")), "code" to code))!!; Session.ouvrir(champ(r.second, "data")); true }
    }
    google("a"); dire("renoncé", la())
    code = "123456"; google("a"); dire("pendant l’étape", pendant); dire("code donné", la())
    Session.seDeconnecter(); google("a"); dire("appareil de confiance", la() + ", fenêtres " + fenetres)
    Session.ouvrir(mapOf("token" to "jeton-b", "refreshToken" to "suite-b", "appareil" to "appareil-b"))
    code = ""; google("c"); dire("B est là, C renonce", la() + ", fenêtres " + fenetres)`)).toEqual(ATTENDU);
    verifier();
  }, 300_000);

  it.skipIf(!avecSwift)('iPhone, iPad et Mac', async () => {
    expect(await jouerSwift(app(), `
func dire(_ q: String, _ v: String) { print("§\\(q) : \\(v)") }
let s = Session.commun
@MainActor func la() -> String { Session.commun.compteGarde ?? "personne" }
@MainActor func google(_ x: String) async -> String { do { try await Session.commun.ouvrirAvecJeton("/auth/google", jeton: x, nonce: "n", fournisseur: "Google"); return "" } catch { return raisonDe(error) } }
dire("sans écran", await google("a") + ", " + la())
@MainActor enum Vu { static var fenetres = 0; static var code = ""; static var pendant = "" }
s.quandCodeDemande = { etape in
    Vu.fenetres += 1
    Vu.pendant = "\\(la()), jeton \\(Coffre.lire("humalis.jeton") == nil ? "rien" : "resté"), étape \\(etape["jeton"].enTexte)"
    if Vu.code.isEmpty { return false }
    guard let r = try? await Serveur.commun.brut("/auth/double/verifier", methode: "POST", envoi: ["jeton": etape["jeton"], "code": .texte(Vu.code)]) else { return false }
    await Session.commun.ouvrirSession(r.corps)
    return true
}
_ = await google("a"); dire("renoncé", la())
Vu.code = "123456"; _ = await google("a"); dire("pendant l’étape", Vu.pendant); dire("code donné", la())
await s.seDeconnecter(); _ = await google("a"); dire("appareil de confiance", "\\(la()), fenêtres \\(Vu.fenetres)")
await s.ouvrirSession(.fiche(["data": .fiche(["token": .texte("jeton-b"), "refreshToken": .texte("suite-b"), "appareil": .texte("appareil-b")])]))
Vu.code = ""; _ = await google("c"); dire("B est là, C renonce", "\\(la()), fenêtres \\(Vu.fenetres)")`)).toEqual(ATTENDU);
    verifier();
  }, 300_000);

  it.skipIf(!avecDotnet)('Windows, avec un faux navigateur', async () => {
    const google = String(genererProjetWindows(compiler(parGoogle()).application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers.get('Humalis/ConnexionGoogle.cs'));
    expect(await lancerCs(app(), `
Configuration.Serveur = "${base}";
void Dire(string q, string v) => Console.WriteLine("§" + q + " : " + v);
string La() => Session.IdCompte ?? "personne";
using var http = new System.Net.Http.HttpClient();
var choisi = "a";
ConnexionGoogleHumalis.OuvrirNavigateur = adresse =>
{
    var p = new Uri(adresse).Query.TrimStart('?').Split('&').Select(x => x.Split('=', 2)).ToDictionary(x => x[0], x => Uri.UnescapeDataString(x[1]));
    _ = System.Threading.Tasks.Task.Run(() => http.GetAsync(p["redirect_uri"] + "/?code=" + choisi + "&state=" + Uri.EscapeDataString(p["state"])));
};
async System.Threading.Tasks.Task<string> Google(string x) { choisi = x; try { return await ConnexionGoogleHumalis.SeConnecter() ? "" : "renoncé"; } catch (ErreurHumalis e) { return e.Message; } }
Dire("sans écran", await Google("a") + ", " + La());
var fenetres = 0; var code = ""; var pendant = "";
Session.DemanderCode = async etape =>
{
    fenetres++;
    pendant = La() + ", jeton " + (Coffre.Lire("humalis.jeton") ?? "rien") + ", étape " + V.T(V.Champ(etape, "jeton"));
    if (code.Length == 0) return false;
    var (_, corps) = await Session.Direct("/auth/double/verifier", "POST", V.FicheDe(("jeton", V.Champ(etape, "jeton")), ("code", code)));
    await Session.Ouvrir(V.Champ(corps, "data"));
    return true;
};
await Google("a"); Dire("renoncé", La());
code = "123456"; await Google("a"); Dire("pendant l’étape", pendant); Dire("code donné", La());
await Session.SeDeconnecter(); await Google("a"); Dire("appareil de confiance", La() + ", fenêtres " + fenetres);
await Session.Ouvrir(V.FicheDe(("token", "jeton-b"), ("refreshToken", "suite-b"), ("appareil", "appareil-b")));
code = ""; await Google("c"); Dire("B est là, C renonce", La() + ", fenêtres " + fenetres);`, { 'ConnexionGoogle.cs': google, 'Usages.cs': 'global using System.Linq;\n' })).toEqual(ATTENDU);
    verifier();
  }, 300_000);
});

/** Une page qui n'a que « se connecter avec google » : la fenêtre du code doit être là quand même. */
const parGoogle = (...serveur: string[]) => programme('serveur "carnet" :', '>emails', '>connexion google', ...serveur, '>donnee note :', '>>nom : texte', '>route "notes" :', '>>connecte peut lire note', '', 'page "accueil" :', '>titre "Connexion"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', '>>se connecter avec google');
const parAPI = (phrase: string) => programme('source "api" :', '>adresse "https://api.exemple.org"', '>session astratra', 'page "accueil" :', '>titre "Connexion"', '>bouton "Entrer"', '>quand l\'utilisateur clique sur "Entrer" :', `>>${phrase}`);
const tout = (p: { fichiers: ReadonlyMap<string, unknown> }) => [...p.fichiers].map(([n, t]) => `// ${n}\n${String(t)}`).join('\n');
const options = { nom: 'Essai', source: 'a.humalis' } as never;
const FENETRES = {
  Android: [(s: string) => tout(genererProjetAndroid(compiler(s).application!, options) as never), /Session\.demanderCode = \{ demanderCodeDeConnexion/, /fun demanderCodeDeConnexion/],
  Apple: [(s: string) => tout(genererProjetApple(compiler(s).application!, options) as never), /CompteSecuriseHumalis\.brancher\(\)/, /struct EcranCodeHumalis/],
  Windows: [(s: string) => tout(genererProjetWindows(compiler(s).application!, options) as never), /Session\.DemanderCode = CompteSecurise\.DemanderCode/, /class CompteSecurise/],
} as const;
describe.each(Object.entries(FENETRES))('une application où l’on n’entre que par Google : %s', (_, [produire, branchee, fenetre]) => {
  it('a la fenêtre du code si le serveur a la double authentification, ou si une API existante peut la demander', () => {
    for (const source of [parGoogle('>double authentification par email'), parAPI('se connecter avec google par "auth/externe" de la source "api"')]) {
      const code = produire(source);
      expect(code).toMatch(branchee);
      expect(code).toMatch(fenetre);
    }
    expect(produire(parGoogle())).not.toMatch(branchee);
  });
});
