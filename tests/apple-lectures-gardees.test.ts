/** « pages gardees sur l'appareil », sur Apple : le moteur tourne pour de vrai, avec un serveur d'essai. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LECTURES_GARDEES_SWIFT } from '../src/cibles/apple/lectures-gardees.js';

/** Ce que le moteur attend du reste de l'application, réduit au nécessaire. */
const AUTOUR = String.raw`import Foundation
enum ValeurHumalis: Codable, Hashable, Sendable {
    case rien, nombre(Double), texte(String), liste([ValeurHumalis])
    init(from d: Decoder) throws { let b = try d.singleValueContainer(); if let v = try? b.decode(Double.self) { self = .nombre(v) } else if let v = try? b.decode(String.self) { self = .texte(v) } else if let v = try? b.decode([ValeurHumalis].self) { self = .liste(v) } else { self = .rien } }
    func encode(to e: Encoder) throws { var b = e.singleValueContainer(); switch self { case .rien: try b.encodeNil(); case .nombre(let v): try b.encode(v); case .texte(let v): try b.encode(v); case .liste(let v): try b.encode(v) } }
}
enum ErreurHumalis: Error { case refus(String), refusDuServeur(String, statut: Int), sansReseau, annulee }
let pasDeReponse = "pas de réponse"
func raisonDe(_ e: Error) -> String { if case .refusDuServeur(let r, _)? = e as? ErreurHumalis { return r }; return pasDeReponse }
struct EtatRequete { enum Statut { case repos, chargement, erreur, introuvable }; var statut: Statut = .repos; var message = "" }
struct SourceHumalis: Sendable { let nom: String }
/** Le réseau de l'essai, et non celui de l'ordinateur qui le joue (un partage de connexion est en « données réduites »). */
@MainActor enum ReseauDEssai { static var reduit = false }
@MainActor enum Configuration { static let langueEnvoyee = "fr" }
@MainActor final class Messages { static let commun = Messages(); enum Genre { case info, erreur }; struct Un { let id: Int; let texte: String }; var dits: [String] = []; var liste: [Un] = []; func afficher(_ t: String, _ g: Genre, persistant: Bool = false) { dits.append(t); liste.append(Un(id: dits.count, texte: t)) }; func fermer(_ id: Int) { liste.removeAll { $0.id == id } } }
enum Coffre {
    nonisolated(unsafe) static var tout: [String: Data] = [:]; static let v = NSLock()
    static func lire(_ c: String) -> Data? { v.withLock { tout[c] } }
    static func ecrire(_ c: String, _ d: Data) { v.withLock { tout[c] = d } }
    static func effacer(_ c: String) { v.withLock { tout[c] = nil } }
}
@MainActor final class Routeur { static let commun = Routeur(); var chemin: [String] = [] }
@MainActor final class Session { static let commun = Session(); var compteConnecte: String? = "anna"; var quandSessionFermee: [@MainActor () -> Void] = []; func fermer() { compteConnecte = nil; for f in quandSessionFermee { f() } } }
@MainActor final class Serveur {
    static let commun = Serveur()
    var reponses: [String: ValeurHumalis] = [:], refus: [String: Int] = [:], prives: Set<String> = [], coupe = false, demandes: [String] = [], delai = 20
    func adresseDeLecture(_ a: String, id: String?, source: SourceHumalis?, filtres: [(String, String)]) -> String? { a + filtres.map { $0.0 + "=" + $0.1 }.joined() }
    func appel<T: Decodable>(_ a: String, comme type: T.Type, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, prive: (@MainActor (Bool) -> Void)? = nil) async throws -> T? {
        suivi?(EtatRequete(statut: .chargement)); demandes.append(a)
        if !coupe { try? await Task.sleep(for: .milliseconds(delai)) }
        if coupe { suivi?(EtatRequete(statut: .erreur)); throw ErreurHumalis.sansReseau }
        if let s = refus[a] { suivi?(EtatRequete(statut: .erreur)); throw ErreurHumalis.refusDuServeur("refusé", statut: s) }
        LecturesGardees.commun.serveurRevenu(); prive?(prives.contains(a)); suivi?(EtatRequete())
        return reponses[a].flatMap { Self.decoder($0, T.self) }
    }
    static func decoder<T: Decodable>(_ v: ValeurHumalis, _ t: T.Type) -> T? { (try? JSONEncoder().encode(v)).flatMap { try? JSONDecoder().decode(T.self, from: $0) } }
    func dire(_ e: Error) { Messages.commun.afficher(raisonDe(e), .erreur) }
}
`;
const ESSAI = String.raw`import Foundation
@MainActor final class Page {
    var liste: [String] = [], vues: [String] = [], etat = EtatRequete.Statut.repos, combien = 0, tours = 0
    let c = LecturesGardees.Chargement()
    func noter() { vues.append(liste.joined(separator: "+")) }
    func ouvrir(_ genre: String, _ a: String = "/l") async {
        c.commencer { [self] in await ouvrir(genre, a) }
        tours += 1
        if let lue = await c.lire(genre, a, comme: [String].self, suivi: { [self] in etat = $0.statut; if $0.statut == .chargement { vues.append("…") } }, plusTard: { [self] in liste = $0; noter() }) { liste = lue; noter() }
        combien = liste.count
    }
}
func pause(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
@main struct Essai {
    @MainActor static func main() async {
        let s = Serveur.commun, t = { (l: [String]) in ValeurHumalis.liste(l.map { .texte($0) }) }
        func dire(_ quoi: String, _ v: Any) { print("§\(quoi) : \(v)") }
        s.reponses["/l"] = t(["a"])
        var p = Page(); await p.ouvrir("montrer"); dire("première fois", p.vues)
        await pause(2100); s.reponses["/l"] = t(["a", "b"])
        p = Page(); await p.ouvrir("montrer"); dire("déjà lue", p.vues); await pause(60); dire("puis le serveur", p.vues)
        await pause(2100); p = Page(); await p.ouvrir("montrer"); await pause(60); dire("réponse pareille", p.vues)
        LecturesGardees.fraicheur = 60; await pause(2100); let vues = s.demandes.count
        p = Page(); await p.ouvrir("montrer"); await pause(60); dire("revue dans la durée", "\(p.vues), \(s.demandes.count - vues) demande")
        LecturesGardees.commun.demanderDuNeuf(); p = Page(); await p.ouvrir("montrer"); await pause(60); dire("page relue", "\(p.vues), \(s.demandes.count - vues) demande"); LecturesGardees.fraicheur = 2
        await pause(2100); s.reponses["/l"] = t(["a", "b", "c"])
        p = Page(); await p.ouvrir("rejouer"); dire("la suite s'en sert", "\(p.combien)"); await pause(80); dire("rejouée une fois", "\(p.combien) en \(p.tours) tours")
        await pause(2100); s.reponses["/l"] = t(["d"])
        p = Page(); await p.ouvrir("peindre"); dire("la suite attend le serveur", p.vues)
        LecturesGardees.commun.envoiReussi(); s.reponses["/l"] = t(["e"])
        p = Page(); await p.ouvrir("montrer"); dire("après un envoi", p.vues)
        LecturesGardees.commun.envoiReussi(); s.delai = 700
        p = Page(); await p.ouvrir("montrer"); dire("après un envoi, serveur lent", p.vues); await pause(800); s.delai = 20
        await pause(2100); s.coupe = true
        p = Page(); await p.ouvrir("montrer"); await pause(40); dire("hors ligne", "\(p.vues) \(p.etat) \(Messages.commun.dits.count) message")
        dire("un geste hors ligne", await LecturesGardees.commun.lire("/l", comme: [String].self) ?? ["rien"])
        _ = await LecturesGardees.commun.lire("/jamais-lue", comme: [String].self); dire("une lecture sans rien de gardé", "\(Messages.commun.liste.count) message, daté : \(Messages.commun.liste[0].texte.contains("Données du"))"); s.coupe = false
        _ = await LecturesGardees.commun.lire("/l", comme: [String].self); dire("le serveur revient", "\(Messages.commun.liste.count) message")
        func coupee(_ genre: String, _ a: String, _ quoi: String, _ vers: [String] = []) async {
            await pause(2100); s.coupe = true; let p = Page(); await p.ouvrir(genre, a); await pause(60)
            s.reponses[a] = t(["n1", "n2"]); s.coupe = false; Routeur.commun.chemin = vers
            for _ in 0..<80 where !Messages.commun.liste.isEmpty || p.etat == .erreur { await pause(100) }; await pause(300); dire(quoi, "\(p.vues) \(p.etat), \(p.combien) en \(p.tours) tours, \(Messages.commun.liste.count) message"); Routeur.commun.chemin = []
            s.reponses["/l"] = t(["e"]); _ = await LecturesGardees.commun.lire("/l", comme: [String].self)
        }
        await coupee("montrer", "/l", "le serveur revient sans geste")
        await coupee("rejouer", "/l", "et la suite se rejoue")
        await coupee("montrer", "/neuve", "rien de gardé, puis le serveur")
        await coupee("montrer", "/l", "page quittée entre-temps", ["ailleurs"])
        s.prives = ["/p"]; s.reponses["/p"] = t(["secret"])
        _ = await LecturesGardees.commun.lire("/p", comme: [String].self); s.coupe = true
        dire("réponse privée, hors ligne", await LecturesGardees.commun.lire("/p", comme: [String].self) ?? ["rien"]); s.coupe = false
        LecturesGardees.commun.demarrer([]) { [] }; await pause(300); let avant = s.demandes.count
        for _ in 0..<3 { _ = await LecturesGardees.commun.preparer("/p", comme: [String].self) }
        dire("trois pages préparées lisent une réponse privée", "\(s.demandes.count - avant) demande")
        ReseauDEssai.reduit = true; let sobre = s.demandes.count; _ = await LecturesGardees.commun.preparer("/q", comme: [String].self)
        dire("données ou énergie réduites, rien ne se prépare", "\(s.demandes.count - sobre) demande"); ReseauDEssai.reduit = false
        await pause(2100); s.refus["/l"] = 403
        p = Page(); await p.ouvrir("montrer"); await pause(60); dire("droit retiré", "\(p.vues) \(p.etat)"); s.coupe = true
        dire("puis hors ligne", await LecturesGardees.commun.lire("/l", comme: [String].self) ?? ["rien"]); s.coupe = false; s.refus = [:]
        _ = await LecturesGardees.commun.lire("/l", comme: [String].self); Session.commun.compteConnecte = "boris"; s.coupe = true
        dire("un autre compte", await LecturesGardees.commun.lire("/l", comme: [String].self) ?? ["rien"]); s.coupe = false
        Session.commun.compteConnecte = "anna"; await pause(50)
        let dossier = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("humalis/humalis-lectures")
        let fichiers = (try? FileManager.default.contentsOfDirectory(at: dossier, includingPropertiesForKeys: nil)) ?? []
        dire("sur le disque", "\(fichiers.count) fichier, lisible : \(fichiers.contains { ((try? Data(contentsOf: $0)) ?? Data()).range(of: Data("\"e\"".utf8)) != nil })")
        let tard = Task { await LecturesGardees.commun.lire("/tard", comme: [String].self) }; s.reponses["/tard"] = t(["x"]); await pause(5); Session.commun.fermer(); _ = await tard.value; await pause(80)
        dire("après la déconnexion", "\(((try? FileManager.default.contentsOfDirectory(atPath: dossier.path)) ?? []).count) fichier, clé \(Coffre.lire("humalis.lectures") == nil ? "effacée" : "restée")")
    }
}
`;
const mac = process.platform === 'darwin' && spawnSync('xcrun', ['--find', 'swiftc']).status === 0;

describe('les lectures gardées, sur Apple', () => {
  it.skipIf(!mac)('ce qui est gardé d’abord, le serveur derrière ; rien ne reste d’un droit retiré, d’une réponse privée ou d’une session fermée (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-lectures-'));
    try {
      const reseau = 'guard chemin?.status == .satisfied, chemin?.isConstrained != true, !ProcessInfo.processInfo.isLowPowerModeEnabled else { return false }';
      expect(LECTURES_GARDEES_SWIFT.split(reseau)).toHaveLength(2);
      writeFileSync(join(d, 'Lectures.swift'), LECTURES_GARDEES_SWIFT.replace(reseau, 'guard !ReseauDEssai.reduit else { return false }'));
      writeFileSync(join(d, 'Autour.swift'), AUTOUR);
      writeFileSync(join(d, 'Essai.swift'), ESSAI);
      const c = spawnSync('xcrun', ['swiftc', '-swift-version', '6', '-parse-as-library', '-target', 'arm64-apple-macos15.0', '-o', join(d, 'essai'), ...readdirSync(d).filter((f) => f.endsWith('.swift')).map((f) => join(d, f))], { encoding: 'utf8', timeout: 200_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => /error/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const r = spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } });
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))).toEqual([
        'première fois : ["…", "a"]',
        'déjà lue : ["a"]',
        'puis le serveur : ["a", "a+b"]',
        'réponse pareille : ["a+b"]',
        'revue dans la durée : ["a+b"], 0 demande',
        'page relue : ["a+b"], 1 demande',
        "la suite s'en sert : 2",
        'rejouée une fois : 3 en 2 tours',
        'la suite attend le serveur : ["a+b+c", "d"]',
        'après un envoi : ["e"]',
        'après un envoi, serveur lent : ["e"]',
        'hors ligne : ["e"] repos 1 message',
        'un geste hors ligne : ["e"]',
        'une lecture sans rien de gardé : 1 message, daté : true',
        'le serveur revient : 0 message',
        'le serveur revient sans geste : ["e", "n1+n2"] repos, 1 en 1 tours, 0 message',
        'et la suite se rejoue : ["e", "n1+n2"] repos, 2 en 2 tours, 0 message',
        'rien de gardé, puis le serveur : ["…", "n1+n2"] repos, 0 en 1 tours, 0 message',
        'page quittée entre-temps : ["e"] repos, 1 en 1 tours, 0 message',
        'réponse privée, hors ligne : ["rien"]',
        'trois pages préparées lisent une réponse privée : 1 demande',
        'données ou énergie réduites, rien ne se prépare : 0 demande',
        'droit retiré : ["e", ""] erreur',
        'puis hors ligne : ["rien"]',
        'un autre compte : ["rien"]',
        'sur le disque : 2 fichier, lisible : false',
        'après la déconnexion : 0 fichier, clé effacée',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 280_000);
});
