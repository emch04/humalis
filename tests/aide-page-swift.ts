/** La page de l'essai : les lectures et les envois tels que le compilateur les écrit. */
export const PAGE_SWIFT = String.raw`
struct Personne: Codable, Equatable { var id = ""; var nom = "" }
struct Dossier: Codable, Equatable { var profil = Personne() }
struct Avis: Codable, Equatable { var id = ""; var titre = ""; var lue = false }
struct Lot: Codable, Equatable { var avis: [Avis] = [] }
struct Compteur: Codable, Equatable { var nonlues: Double = 0 }
func dire(_ t: String) { print("§" + t) }
func attendre(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
@MainActor func ouvrirCompte(_ x: String) async { await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])])) }
@MainActor final class Page {
    var compte: Dossier? = nil, compteur: Compteur? = nil, lignes: [Avis] = [], vues: [String] = []
    let c = LecturesGardees.Chargement()
    func charger() async {
        c.commencer { [self] in await charger() }
        if let lue = await c.lire("montrer", "/profil", comme: Dossier.self, pose: PoseHumalis(.fiche("dossier"), [("compte", [])]), source: Sources.atelier, plusTard: { [self] in compte = $0; vues.append($0.profil.nom) }) { compte = lue; vues.append(lue.profil.nom) }
        if let lue = await c.lire("montrer", "/non-lues", comme: Compteur.self, pose: PoseHumalis(.fiche("compteur"), [("compteur", [])]), source: Sources.atelier, plusTard: { [self] in compteur = $0 }) { compteur = lue }
        if let lue = await c.lire("rejouer", "/avis", comme: Lot.self, pose: PoseHumalis(.fiche("lot"), [("accueil.lot", []), ("lignes", ["avis"])]), source: Sources.atelier, plusTard: { [self] in lignes = $0.avis }) { lignes = lue.avis }
    }
    func changer(_ nom: String) async -> String {
        var ecran1 = PhotoHumalis()
        ecran1.prendre("compte", compte)
        compte?.profil.nom = nom
        do { try await EnvoisDesSources.commun.envoyer(Sources.atelier, "PATCH", "profil", envoi: ["nom": .texte(nom)], ecran: [(.fiche("dossier"), "compte", ecran1["compte"], ValeurHumalis(compte))]); return "fait" } catch { return "refus : " + raisonDe(error) }
    }
    func lireAvis(_ id: String) async {
        var ecran2 = PhotoHumalis()
        ecran2.prendre("lignes", lignes); ecran2.prendre("compteur", compteur)
        lignes = lignes.map { $0.id == id ? Avis(id: id, titre: $0.titre, lue: true) : $0 }
        compteur?.nonlues -= 1
        _ = await EnvoisDesSources.commun.envoyerReussi(Sources.atelier, "POST", adresseAvec(["avis/", "/lue"], id), envoi: [:], ecran: [(.liste("avis"), "lignes", ecran2["lignes"], ValeurHumalis(lignes)), (.fiche("compteur"), "compteur", ecran2["compteur"], ValeurHumalis(compteur))])
    }
    func retirer(_ id: String) async {
        var ecran3 = PhotoHumalis()
        ecran3.prendre("lignes", lignes)
        lignes.removeAll { $0.id == id }
        _ = await EnvoisDesSources.commun.envoyerReussi(Sources.atelier, "DELETE", "avis/:id", id: id, ecran: [(.liste("avis"), "lignes", ecran3["lignes"], ValeurHumalis(lignes))])
    }
    var vue: String { "\(compte?.profil.nom ?? "rien"), \(Int(compteur?.nonlues ?? -1)) non lues, " + lignes.map { $0.id + ($0.lue ? " lue" : "") }.joined(separator: " ") }
}
/** Ce que l'essai demande au serveur : le couper, le rallumer. */
@MainActor func demander(_ quoi: String) async { print("§§" + quoi); fflush(stdout); _ = readLine() }
`;
