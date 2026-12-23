// Produit par Humalis : les pages et la navigation.
import SwiftUI

enum Route: Hashable {
  case accueil

  static let accueilHumalis: Route = .accueil

  var sansRetour: Bool { false }
  var pageHumalis: String { switch self { case .accueil: return "accueil" } }

  private var memeAdresse: [String] { switch self { case .accueil: return ["accueil"] } }
  func memePage(que autre: Route) -> Bool { memeAdresse == autre.memeAdresse }

  /** Ouverte par-dessus les autres : elle est couverte dès que la pile monte plus haut qu'elle. */
  @MainActor var etage: some View {
    let rang = (Routeur.commun.chemin.lastIndex(of: self) ?? 0) + 1
    return EtageHumalis(cachee: { Routeur.commun.chemin.count > rang }) { vue }.id(self)
  }

  /** La vue de chaque page ; une sous-page se montre dans sa page parente. */
  @MainActor @ViewBuilder var vue: some View {
    switch self {
      case .accueil:
        PageAccueil()
    }
  }
}

/** Où en est la personne dans les pages. */
@MainActor @Observable final class Routeur {
  static let commun = Routeur()
  var chemin: [Route] = [] {
    // Une page retirée emporte ses filtres d'avant.
    didSet { if chemin.count < oldValue.count { avant = avant.filter { $0.key < chemin.count } } }
  }
  /** Mac : les filtres d'avant de chaque page de la pile, pour « revenir ». */
  private var avant: [Int: [Route]] = [:]
  var ancre: String?
  private(set) var apresConnexion: Route?
  /** L'entrée ouverte par un lien de la navigation commune : seule sur la pile, elle n'a pas de bouton retour. */
  private(set) var entreeOuverte: Route?

  func aller(_ route: Route, ancre: String? = nil) {
    if route == .accueilHumalis { chemin = []; self.ancre = ancre; return }
    #if os(macOS)
    if let ici = chemin.last, ici != route, ici.memePage(que: route) {
      let rang = chemin.count - 1
      avant[rang] = Array(((avant[rang] ?? []) + [ici]).suffix(50))
      chemin[rang] = route
      self.ancre = ancre
      return
    }
    #endif
    if chemin.last != route { chemin.append(route) }
    self.ancre = ancre
  }

  /** Un lien du menu : la pile repart de cette page. */
  func allerAuMenu(_ route: Route) {
    avant = [:]
    chemin = route == .accueilHumalis ? [] : [route]
    entreeOuverte = route
  }

  func revenir(sinon: Route? = nil) {
    if let precedente = avant[chemin.count - 1]?.popLast() { chemin[chemin.count - 1] = precedente; return }
    if !chemin.isEmpty { chemin.removeLast() } else if let sinon { aller(sinon) }
  }

  /** Vers la page de connexion, en se souvenant de la page voulue. */
  func remplacerPourConnexion(_ route: Route, puis ici: Route) {
    guard chemin.last == ici || (chemin.isEmpty && ici == .accueilHumalis) else { return }
    apresConnexion = ici
    if chemin.last == ici { chemin.removeLast() }
    aller(route)
  }

  /** « continuer vers » : la page voulue avant la connexion, sinon celle-ci. */
  func continuer(sinon: Route) {
    if !chemin.isEmpty { chemin.removeLast() }
    aller(apresConnexion ?? sinon)
    apresConnexion = nil
  }

  /** Une adresse reçue : une page du programme, ou une adresse externe permise. */
  func allerVers(_ adresse: String) {
    if adresse.contains(":") && !adresse.hasPrefix("/") { ouvrirExterne(adresse); return }
    switch adresse.hasPrefix("/") ? adresse : "/" + adresse {
      case "/": aller(.accueil)
      default: Messages.commun.afficher("Cette page n'existe pas.", .erreur)
    }
  }

  /** L'adresse publique d'une page, pour la partager. */
  nonisolated static func adressePublique(_ page: String) -> String {
    Configuration.adresseDuSite + "/" + page
  }
}
