import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DONNEES_LOCALES_SWIFT } from '../src/cibles/apple/donnees-comptes.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerKotlin, jouerSwift, jvm } from './aide-serveur-natif.js';
import { avecDotnet, lancerCs } from './api-existante/api-simple.js';

/**
 * Un serveur qui se tait n'est pas un refus : la personne reste connectée, avec son rôle, et l'application redemande seule.
 * Seul un refus (401 ou 403, sans renouvellement possible) ferme la session, et efface alors ses jetons de l'appareil.
 */
const app = (base: string) => compiler(programme(
  'source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>donnee note :', '>>id : texte', '>route "notes" :', '>>creer note',
  'page "accueil" :', '>titre "A"', '>si utilisateur est connecte :', '>>afficher "ici"',
)).application!;

type Etat = 'marche' | 'panne' | 'portail' | 'coupe' | 'muet' | 'refuse' | 'interdit' | 'renouveler' | 'renouvellement en panne' | 'personne';

describe('la session quand le serveur ne répond pas', () => {
  let api: Server, base = '', etat: Etat = 'marche';
  const muettes = new Set<ServerResponse>();
  beforeAll(async () => {
    api = createServer((req, res) => {
      req.resume().on('end', () => {
        const adresse = req.url!;
        const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json', connection: 'close' }); res.end(JSON.stringify(d)); };
        if (adresse.startsWith('/etat/')) { etat = decodeURIComponent(adresse.slice(6)) as Etat; return repondre(200, {}); }
        const neuf = req.headers.authorization === 'Bearer jeton-neuf';
        if (adresse === '/auth/refresh') {
          if (etat === 'renouvellement en panne') return repondre(503, {});
          return etat === 'renouveler' ? repondre(200, { data: { token: 'jeton-neuf', refreshToken: 'suite-neuve' } }) : repondre(401, {});
        }
        if (etat === 'panne') return repondre(500, { message: 'panne' });
        if (etat === 'portail') { res.writeHead(200, { 'content-type': 'text/html', connection: 'close' }); return void res.end('<html>Bienvenue sur le wifi</html>'); }
        if (etat === 'coupe') return void req.socket.destroy();
        if (etat === 'muet') return void muettes.add(res);
        if (etat === 'interdit') return repondre(403, { message: 'Compte suspendu' });
        if (etat === 'personne') return repondre(200, { data: null });
        if (etat !== 'marche' && !neuf) return repondre(401, {});
        return repondre(200, { data: { id: 7, email: 'a@exemple.org', role: 'gerant' } });
      });
    });
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  });
  beforeEach(() => { etat = 'marche'; });
  afterAll(() => { for (const r of muettes) r.destroy(); api.close(); });

  /**
   * Chaque ligne : ce que l'application lancée avec ce coffre montre devant ce serveur, puis ce qui reste au coffre.
   * « g » : le rôle est connu aussi. « suite » : un jeton de renouvellement est gardé.
   */
  const CAS: [Etat, boolean, string][] = [
    ['marche', true, '7 g jeton'],
    ['panne', true, '7 g jeton'],
    ['panne', false, '7 g jeton'],
    ['portail', false, '7 g jeton'],
    ['coupe', true, '7 g jeton'],
    ['renouvellement en panne', true, '7 g jeton'],
    ['renouveler', true, '7 g jeton'],
    ['refuse', true, 'personne vide'],
    ['refuse', false, 'personne vide'],
    ['interdit', true, 'personne vide'],
    ['personne', false, 'personne jeton'],
  ];
  const ATTENDU = CAS.map(([e, , a]) => `${e} : ${a}`);
  /** Le serveur ne répond jamais : la page s'ouvre quand même. Puis il revient, et refuse : la session se ferme d'elle-même. */
  const SUITE = ['muet : 7 g jeton, vite', 'revenu : personne vide, dit', 'visiteur : personne vide', 'autre compte : personne jeton', 'autre compte, revenu : 7 g jeton', 'déconnexion voulue : personne vide, sans un mot'];

  it.skipIf(!avecSwift)('Swift', async () => {
    const lignes = await jouerSwift(app(base), `
func dire(_ t: String) { print("§" + t) }
@MainActor func serveur(_ e: String) async { _ = try? await URLSession.shared.data(from: URL(string: "${base}/etat/" + e.addingPercentEncoding(withAllowedCharacters: .alphanumerics)!)!) }
@MainActor func montrer(_ s: Session) -> String { (s.connecte ? (s.compteGarde ?? "?") + (s.aRole(["gerant"]) ? " g" : " -") : "personne") + (Coffre.lire("humalis.jeton") == nil && Coffre.lire("humalis.renouvellement") == nil && Coffre.lire("humalis.personne") == nil ? " vide" : " jeton") }
@MainActor func ouvrir(_ suite: Bool) async {
    await serveur("marche")
    await Session().ouvrirSession(.fiche(["data": .fiche(["token": .texte("jeton-a")].merging(suite ? ["refreshToken": .texte("suite-a")] : [:]) { $1 })]))
}
for (etat, suite) in [${CAS.map(([e, s]) => `("${e}", ${s})`).join(', ')}] {
    await ouvrir(suite)
    await serveur(etat)
    let s = Session()
    await s.attendre()
    dire(etat + " : " + montrer(s))
}
await ouvrir(false)
await serveur("muet")
let s = Session()
let debut = Date()
await s.attendre()
dire("muet : " + montrer(s) + (Date().timeIntervalSince(debut) < 6 ? ", vite" : ", lent"))
await ouvrir(false)
await serveur("panne")
let r = Session()
await r.attendre()
await serveur("refuse")
for _ in 0..<80 where r.connecte { try? await Task.sleep(for: .milliseconds(100)) }
dire("revenu : " + montrer(r) + (Messages.commun.liste.contains { $0.texte.contains("expiré") } ? ", dit" : ", tu"))
await serveur("panne")
let v = Session()
await v.attendre()
dire("visiteur : " + montrer(v))
await ouvrir(true)
let b = Session()
await b.attendre()
await serveur("panne")
await b.ouvrirSession(.fiche(["data": .fiche(["token": .texte("jeton-b")])]))
dire("autre compte : " + montrer(b))
await serveur("marche")
for _ in 0..<80 where !b.connecte { try? await Task.sleep(for: .milliseconds(100)) }
dire("autre compte, revenu : " + montrer(b))
@MainActor func expirees() -> Int { Messages.commun.liste.filter { $0.texte.contains("expiré") }.reduce(0) { $0 + 1 + $1.repetitions } }
let dejaDites = expirees()
await serveur("refuse")
await b.seDeconnecter()
dire("déconnexion voulue : " + montrer(b) + (expirees() <= dejaDites ? ", sans un mot" : ", session dite expirée"))`);
    expect(lignes).toEqual([...ATTENDU, ...SUITE]);
  }, 300_000);

  it.skipIf('raison' in jvm)('Kotlin', async () => {
    // « Session » est un objet : une nouvelle application est un nouvel objet, fait par son constructeur privé.
    const lignes = await jouerKotlin(app(base), base, `
    fun ecrit(t: String) = println("§" + t)
    fun serveur(e: String) { java.net.URI("${base}/etat/" + java.net.URLEncoder.encode(e, "UTF-8").replace("+", "%20")).toURL().readText() }
    fun montrer() = (if (Session.connecte) (Session.compteGarde ?: "?") + (if (Session.aRole("gerant")) " g" else " -") else "personne") + (if (Coffre.lire("humalis.jeton") == null && Coffre.lire("humalis.renouvellement") == null && Coffre.lire("humalis.personne") == null) " vide" else " jeton")
    fun relancer() {
        for ((nom, valeur) in listOf("demande" to null, "reessai" to null)) Session::class.java.declaredFields.firstOrNull { it.name == nom }?.let { it.isAccessible = true; it.set(Session, valeur) }
        for (nom in listOf("setPersonne", "setPret")) Session::class.java.declaredMethods.first { it.name == nom }.let { it.isAccessible = true; it.invoke(Session, if (nom == "setPret") false else null) }
    }
    suspend fun ouvrir(suite: Boolean) { serveur("marche"); Session.ouvrir(if (suite) mapOf("token" to "jeton-a", "refreshToken" to "suite-a") else mapOf("token" to "jeton-a")) }
    for ((etat, suite) in listOf(${CAS.map(([e, s]) => `"${e}" to ${s}`).join(', ')})) {
        ouvrir(suite)
        serveur(etat)
        relancer()
        Session.attendre()
        ecrit(etat + " : " + montrer())
    }
    ouvrir(false)
    serveur("muet")
    relancer()
    val debut = System.currentTimeMillis()
    Session.attendre()
    ecrit("muet : " + montrer() + (if (System.currentTimeMillis() - debut < 6000) ", vite" else ", lent"))
    ouvrir(false)
    serveur("panne")
    relancer()
    Session.attendre()
    serveur("refuse")
    for (i in 0 until 80) if (Session.connecte) kotlinx.coroutines.delay(100)
    ecrit("revenu : " + montrer() + (if (Messages.dits.any { "expiré" in it }) ", dit" else ", tu"))
    serveur("panne")
    relancer()
    Session.attendre()
    ecrit("visiteur : " + montrer())
    ouvrir(true)
    serveur("panne")
    Session.ouvrir(mapOf("token" to "jeton-b"))
    ecrit("autre compte : " + montrer())
    serveur("marche")
    for (i in 0 until 80) if (!Session.connecte) kotlinx.coroutines.delay(100)
    ecrit("autre compte, revenu : " + montrer())
    Messages.dits.clear()
    serveur("refuse")
    Session.seDeconnecter()
    ecrit("déconnexion voulue : " + montrer() + (if (Messages.dits.isEmpty()) ", sans un mot" else ", " + Messages.dits[0]))`);
    expect(lignes).toEqual([...ATTENDU, ...SUITE]);
  }, 300_000);

  it.skipIf(!avecDotnet)('C#', async () => {
    const lignes = await lancerCs(app(base), `
Configuration.Serveur = "${base}";
var web = new System.Net.Http.HttpClient();
async System.Threading.Tasks.Task Etat(string e) => await web.GetStringAsync("${base}/etat/" + Uri.EscapeDataString(e));
string Montrer() => (Session.Connecte ? Session.IdCompte + (Session.ARole("gerant") ? " g" : " -") : "personne") + (Coffre.Lire("humalis.jeton") is null && Coffre.Lire("humalis.renouvellement") is null && Coffre.Lire("humalis.personne") is null ? " vide" : " jeton");
void Relancer()
{
    var prive = System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static;
    foreach (var nom in new[] { "demande", "reessai" }) typeof(Session).GetField(nom, prive)?.SetValue(null, null);
    ((Signal)typeof(Session).GetField("personne", prive)!.GetValue(null)!).Ecrire(null);
    ((Signal)typeof(Session).GetField("recue", prive)!.GetValue(null)!).Ecrire(false);
}
async System.Threading.Tasks.Task Ouvrir(bool suite) { await Etat("marche"); await Session.Ouvrir(suite ? V.FicheDe(("token", "jeton-a"), ("refreshToken", "suite-a")) : V.FicheDe(("token", "jeton-a"))); }
foreach (var (etat, suite) in new[] { ${CAS.map(([e, s]) => `("${e}", ${s})`).join(', ')} })
{
    await Ouvrir(suite);
    await Etat(etat);
    Relancer();
    await Session.Attendre();
    Console.WriteLine("§" + etat + " : " + Montrer());
}
await Ouvrir(false);
await Etat("muet");
Relancer();
var debut = DateTime.UtcNow;
await Session.Attendre();
Console.WriteLine("§muet : " + Montrer() + ((DateTime.UtcNow - debut).TotalSeconds < 6 ? ", vite" : ", lent"));
await Ouvrir(false);
await Etat("panne");
Relancer();
await Session.Attendre();
await Etat("refuse");
for (var i = 0; i < 80 && Session.Connecte; i++) await System.Threading.Tasks.Task.Delay(100);
Console.WriteLine("§revenu : " + Montrer() + (Messages.Dits.Exists(m => m.Contains("expiré")) ? ", dit" : ", tu"));
await Etat("panne");
Relancer();
await Session.Attendre();
Console.WriteLine("§visiteur : " + Montrer());
await Ouvrir(true);
await Etat("panne");
await Session.Ouvrir(V.FicheDe(("token", "jeton-b")));
Console.WriteLine("§autre compte : " + Montrer());
await Etat("marche");
for (var i = 0; i < 80 && !Session.Connecte; i++) await System.Threading.Tasks.Task.Delay(100);
Console.WriteLine("§autre compte, revenu : " + Montrer());
Messages.Dits.Clear();
await Etat("refuse");
await Session.SeDeconnecter();
Console.WriteLine("§déconnexion voulue : " + Montrer() + (Messages.Dits.Count == 0 ? ", sans un mot" : ", " + Messages.Dits[0]));`);
    expect(lignes).toEqual([...ATTENDU, ...SUITE]);
  }, 240_000);
});

describe('le trousseau d’Apple qui refuse de supprimer', () => {
  /** Le vrai « Coffre » produit, devant un trousseau de l'essai : il refuse la suppression, comme pour une application signée autrement. */
  const COFFRE = (corps: string, programmeSwift: string) => `import Foundation
import Security
nonisolated(unsafe) var trousseau: [String: Data] = [:]
nonisolated(unsafe) var refuse = true
func cle(_ q: CFDictionary) -> String { (q as NSDictionary)[kSecAttrAccount as String] as! String }
func SecItemDelete(_ q: CFDictionary) -> OSStatus {
    // Une application sans profil : le trousseau récent du Mac lui est fermé, l'ancien sert encore.
    if (q as NSDictionary)[kSecUseDataProtectionKeychain as String] as? Bool == true { return errSecMissingEntitlement }
    if trousseau[cle(q)] == nil { return errSecItemNotFound }
    if refuse { return -25244 }
    trousseau[cle(q)] = nil
    return errSecSuccess
}
func SecItemUpdate(_ q: CFDictionary, _ a: CFDictionary) -> OSStatus {
    guard trousseau[cle(q)] != nil else { return errSecItemNotFound }
    if let v = (a as NSDictionary)[kSecValueData as String] as? Data, !v.isEmpty { trousseau[cle(q)] = v }
    return errSecSuccess
}
@discardableResult func SecItemAdd(_ q: CFDictionary, _ r: UnsafeMutablePointer<CFTypeRef?>?) -> OSStatus {
    guard trousseau[cle(q)] == nil else { return errSecDuplicateItem }
    trousseau[cle(q)] = (q as NSDictionary)[kSecValueData as String] as? Data
    return errSecSuccess
}
func SecItemCopyMatching(_ q: CFDictionary, _ r: UnsafeMutablePointer<CFTypeRef?>?) -> OSStatus {
    guard let v = trousseau[cle(q)] else { return errSecItemNotFound }
    r?.pointee = v as CFData
    return errSecSuccess
}
enum ErreurBaseHumalis: Error { case coffre(OSStatus) }
${corps}
func dire(_ t: String) { print(t) }
func lu(_ d: Data?) -> String { d.map { String(decoding: $0, as: UTF8.self) } ?? "rien" }
func tout() -> String { trousseau.values.map { String(decoding: $0, as: UTF8.self) }.joined() }
${programmeSwift}
`;
  const jouer = (texte: string) => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-coffre-'));
    try {
      writeFileSync(join(dossier, 'main.swift'), texte);
      const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(dossier, 'cache'), '-o', 'essai', 'main.swift'], { cwd: dossier, encoding: 'utf8' });
      expect(c.status, c.stderr).toBe(0);
      const r = spawnSync(join(dossier, 'essai'), { encoding: 'utf8' });
      expect(r.status, r.stderr).toBe(0);
      return r.stdout.trim().split('\n');
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  };
  const extrait = (texte: string, nom: string) => {
    const debut = texte.indexOf(`enum ${nom} {`);
    expect(debut, nom).toBeGreaterThan(-1);
    return texte.slice(debut, texte.indexOf('\n}\n', debut) + 3);
  };

  it.skipIf(!avecSwift)('un jeton que le trousseau garde n’est plus lisible, et une nouvelle valeur s’y range', () => {
    const { fichiers } = genererProjetApple(app('https://api.exemple.org'), { nom: 'Essai', source: 'a.humalis' });
    const source = String([...fichiers].find(([c, v]) => c.endsWith('.swift') && String(v).includes('enum Coffre {'))![1]);
    expect(jouer(COFFRE(extrait(source, 'Coffre'), `
Coffre.ecrire("a", Data("jeton".utf8))
dire(lu(Coffre.lire("a")))
Coffre.effacer("a")
dire(lu(Coffre.lire("a")))
dire(String(tout().contains("jeton")))
Coffre.ecrire("a", Data("neuf".utf8))
dire(lu(Coffre.lire("a")))
refuse = false
Coffre.effacer("a")
dire(lu(Coffre.lire("a")))
Coffre.effacer("jamais")
dire(String(trousseau.count))`))).toEqual(['jeton', 'rien', 'false', 'neuf', 'rien', '0']);
  }, 120_000);

  it.skipIf(!avecSwift)('la clé d’une base effacée ne se relit plus, et une clé neuve prend sa place', () => {
    const source = String([...genererProjetApple(app('https://api.exemple.org'), { nom: 'Essai', source: 'a.humalis' }).fichiers].find(([c, v]) => c.endsWith('.swift') && String(v).includes('enum Coffre {'))![1]);
    expect(jouer(COFFRE(extrait(source, 'Coffre') + extrait(DONNEES_LOCALES_SWIFT, 'CleBaseHumalis'), `
try CleBaseHumalis.creer("b:cle", Data("secrete".utf8))
dire(lu(try CleBaseHumalis.lire("b:cle")))
do { try CleBaseHumalis.creer("b:cle", Data("autre".utf8)); dire("remplacée") } catch { dire("gardée") }
CleBaseHumalis.effacer("b:cle")
dire(lu(try CleBaseHumalis.lire("b:cle")))
dire(String(tout().contains("secrete")))
try CleBaseHumalis.creer("b:cle", Data("neuve".utf8))
dire(lu(try CleBaseHumalis.lire("b:cle")))`))).toEqual(['secrete', 'gardée', 'rien', 'false', 'neuve']);
  }, 120_000);
});
