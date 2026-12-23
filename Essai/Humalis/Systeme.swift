// Produit par Humalis : le thème choisi, le presse-papier, le partage, les liens externes.
import SwiftUI
#if os(macOS)
import AppKit
#else
import UIKit
#endif

/**
 * Agrandir ou rétrécir ce que montre la fenêtre, comme dans un navigateur : ⌘ +, ⌘ − et ⌘ 0 sur Mac. Le choix reste d'une
 * ouverture à l'autre. Sur iPhone et iPad, la taille du texte est celle des réglages de l'appareil.
 */
@MainActor @Observable final class ZoomHumalis {
    static let commun = ZoomHumalis()
    private static let pas: [Double] = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]
    private static let cle = "humalis.zoom"
    private(set) var facteur: CGFloat = 1
    #if os(macOS)
    @ObservationIgnored private var ecoute: Any?
    private init() {
        let garde = UserDefaults.standard.double(forKey: ZoomHumalis.cle)
        if ZoomHumalis.pas.contains(garde) { facteur = garde }
        // Le menu entend ⌘ +, ⌘ − et ⌘ 0. « + » demande la touche Maj sur beaucoup de claviers : la même touche sans elle compte aussi.
        ecoute = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { touche in
            guard touche.modifierFlags.intersection([.command, .option, .control]) == .command else { return touche }
            let ecrit = [touche.charactersIgnoringModifiers ?? "", touche.characters ?? ""]
            guard ecrit.contains(where: { ["+", "=", "-", "0"].contains($0) }) else { return touche }
            return MainActor.assumeIsolated {
                // Un raccourci écrit par le programme, ou le menu lui-même, passe d'abord.
                if NSApp.mainMenu?.performKeyEquivalent(with: touche) == true { return true }
                if ecrit.contains("+") || ecrit.contains("=") { ZoomHumalis.commun.agrandir() } else if ecrit.contains("-") { ZoomHumalis.commun.retrecir() } else { ZoomHumalis.commun.tailleReelle() }
                return true
            } ? nil : touche
        }
    }
    #else
    private init() {}
    #endif
    private func choisir(_ i: Int) {
        facteur = ZoomHumalis.pas[max(0, min(ZoomHumalis.pas.count - 1, i))]
        UserDefaults.standard.set(Double(facteur), forKey: ZoomHumalis.cle)
    }
    private var rang: Int { ZoomHumalis.pas.lastIndex { $0 <= facteur + 0.001 } ?? 5 }
    func agrandir() { choisir(rang + 1) }
    func retrecir() { choisir(rang - 1) }
    func tailleReelle() { choisir(5) }
}

#if os(macOS)
/** Menu Présentation : les trois gestes, avec leurs touches. */
struct CommandesZoomHumalis: Commands {
    var body: some Commands {
        CommandGroup(after: .toolbar) {
            Button("Agrandir") { ZoomHumalis.commun.agrandir() }.keyboardShortcut("+", modifiers: .command)
            Button("Rétrécir") { ZoomHumalis.commun.retrecir() }.keyboardShortcut("-", modifiers: .command)
            Button("Taille réelle") { ZoomHumalis.commun.tailleReelle() }.keyboardShortcut("0", modifiers: .command)
            Divider()
        }
    }
}

/** Une fenêtre qui n'est pas dessinée par un CSS : ses vues reçoivent moins de place, puis se montrent plus grandes. */
struct ZoomNatifHumalis: ViewModifier {
    func body(content: Content) -> some View {
        let z = ZoomHumalis.commun.facteur
        PlaceZoomHumalis(z: z) { content.scaleEffect(z, anchor: .topLeading) }
    }
}
private struct PlaceZoomHumalis: Layout {
    let z: CGFloat
    private func reduite(_ p: ProposedViewSize) -> ProposedViewSize { ProposedViewSize(width: p.width.map { $0 / z }, height: p.height.map { $0 / z }) }
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let t = subviews.first?.sizeThatFits(reduite(proposal)) ?? .zero
        return CGSize(width: t.width * z, height: t.height * z)
    }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, anchor: .topLeading, proposal: ProposedViewSize(width: bounds.width / z, height: bounds.height / z))
    }
}
#endif

/** Le thème choisi par la personne, gardé par son appareil. */
@MainActor @Observable final class Apparence {
    static let commun = Apparence()
    enum Mode: String { case automatique, clair, sombre, bascule }
    private(set) var mode: Mode

    private init() { mode = Mode(rawValue: UserDefaults.standard.string(forKey: "humalis:theme") ?? "") ?? Configuration.themeDeDepart }

    func definir(_ nouveau: Mode) {
        if nouveau == .bascule { mode = mode == .sombre ? .clair : .sombre }
        else { mode = nouveau }
        UserDefaults.standard.set(mode.rawValue, forKey: "humalis:theme")
    }

    var schema: ColorScheme? { mode == .clair ? .light : mode == .sombre ? .dark : nil }
}

@MainActor func copier(_ texte: String, message: String?) {
    #if os(macOS)
    NSPasteboard.general.clearContents()
    NSPasteboard.general.setString(texte, forType: .string)
    #elseif os(watchOS) || os(tvOS)
    // La montre et la télévision n'ont pas de presse-papier.
    #else
    UIPasteboard.general.string = texte
    #endif
    if let message { Messages.commun.afficher(message, .reussite) }
}

@MainActor func ouvrirExterne(_ adresse: String) {
    // « /images/logo.svg » : un fichier du site, qui n'est pas dans l'application ; il s'ouvre sur le site en ligne
    // (bloc « site : », ligne « adresse »), sinon sur le serveur.
    let propre = adresse.trimmingCharacters(in: .whitespaces)
    let site = Configuration.adresseDuSite.isEmpty ? String(Configuration.serveur.reversed().drop(while: { $0 == "/" }).reversed()) : Configuration.adresseDuSite
    let complete = propre.hasPrefix("/") && !propre.hasPrefix("//") ? site + propre : propre
    guard let url = URL(string: complete), ["http", "https", "mailto", "tel"].contains(url.scheme?.lowercased() ?? "") else {
        Messages.commun.afficher("Ce lien ne peut pas s'ouvrir.", .erreur)
        return
    }
    #if HUMALIS_SANS_FENETRE
    _ = url
    #elseif os(macOS)
    NSWorkspace.shared.open(url)
    #else
    UIApplication.shared.open(url)
    #endif
}

/** La feuille de partage du système. */
@MainActor func partager(texte: String, titre: String?, adresse: String?) {
    var elements: [Any] = [texte]
    if let adresse, let url = URL(string: adresse) { elements.append(url) }
    #if HUMALIS_SANS_FENETRE
    _ = elements
    #elseif os(macOS)
    guard let vue = NSApp.keyWindow?.contentView else { return }
    NSSharingServicePicker(items: elements).show(relativeTo: .zero, of: vue, preferredEdge: .minY)
    #else
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
    guard let racine = scene?.keyWindow?.rootViewController else { return }
    let feuille = UIActivityViewController(activityItems: elements, applicationActivities: nil)
    feuille.popoverPresentationController?.sourceView = racine.view
    feuille.popoverPresentationController?.sourceRect = CGRect(x: racine.view.bounds.midX, y: racine.view.bounds.midY, width: 0, height: 0)
    feuille.popoverPresentationController?.permittedArrowDirections = []
    var haut = racine
    while let suivante = haut.presentedViewController { haut = suivante }
    haut.present(feuille, animated: true)
    #endif
}

/**
 * « telecharger commandes en csv » : le fichier se fait sur l'appareil, puis la personne choisit où l'enregistrer. Les mêmes règles que le
 * web : toutes les colonnes de toutes les fiches, le point-virgule et la marque UTF-8 pour Excel en français, et une
 * apostrophe devant un texte qui commence par = + - ou @ (le tableur ne le lira pas comme une formule).
 */
@discardableResult
@MainActor func telechargerCsv<T: Encodable>(_ liste: [T], fichier: String) async -> Bool {
    let lignes: [[String: ValeurHumalis]] = liste.map {
        let v = ValeurHumalis($0)
        if case .fiche(let f) = v { return f }
        return ["valeur": v]
    }
    if lignes.isEmpty {
        Messages.commun.afficher("Il n'y a rien à télécharger.", .info)
        return false
    }
    var colonnes: [String] = []
    for ligne in lignes { for cle in ligne.keys.sorted() where !colonnes.contains(cle) { colonnes.append(cle) } }
    let corps = lignes.map { ligne in colonnes.map { celluleCsv(ligne[$0] ?? .rien) }.joined(separator: ";") }
    let texte = "\u{FEFF}" + ([colonnes.map { celluleCsv(.texte($0)) }.joined(separator: ";")] + corps).joined(separator: "\r\n")
    let url = FileManager.default.temporaryDirectory.appendingPathComponent(fichier)
    do {
        try texte.write(to: url, atomically: true, encoding: .utf8)
        return try await enregistrerFichier(url)
    } catch {
        Messages.commun.afficher("Le fichier n'a pas pu être écrit.", .erreur)
        return false
    }
}

/** Une cellule du CSV : neutralisée si c'est une formule, entre guillemets si elle contient ; " ou un saut de ligne. */
func celluleCsv(_ v: ValeurHumalis) -> String {
    let lu = v.enTexte
    var sur = lu
    // Scalaire par scalaire : « \r\n » ou un accent combinant forment un seul caractère de Swift, qui cacherait la formule.
    if case .texte = v, let premier = lu.unicodeScalars.first, "=+-@\t\r".unicodeScalars.contains(premier), lu.range(of: "^[+-]?[0-9 \t\n\r\u{00A0}\u{2009}\u{202F}().,-]+$", options: .regularExpression) == nil { sur = "'" + lu }
    return sur.unicodeScalars.contains(where: { ";\"\n\r".unicodeScalars.contains($0) }) ? "\"" + sur.replacingOccurrences(of: "\"", with: "\"\"") + "\"" : sur
}

/**
 * La personne garde un fichier déjà prêt : « Enregistrer sous » sur Mac, la feuille de partage sur iPhone et iPad. Vrai une fois
 * le fichier rangé ; faux si elle renonce : la suite de l'événement ne s'exécute pas, et rien n'annonce un fichier qui n'existe pas.
 */
@MainActor func enregistrerFichier(_ url: URL) async throws -> Bool {
    #if HUMALIS_SANS_FENETRE
    _ = url
    return true
    #elseif os(macOS)
    let panneau = NSSavePanel()
    panneau.nameFieldStringValue = url.lastPathComponent
    panneau.canCreateDirectories = true
    panneau.isExtensionHidden = false
    let choix: NSApplication.ModalResponse
    if let fenetre = NSApplication.shared.keyWindow { choix = await panneau.beginSheetModal(for: fenetre) } else { choix = await panneau.begin() }
    guard choix == .OK, let destination = panneau.url else {
        try? FileManager.default.removeItem(at: url)
        return false
    }
    // « Remplacer » a déjà été demandé par le panneau. L'ancien fichier ne disparaît que si le nouveau est complet.
    do { try copierFichierSur(url, vers: destination) } catch { throw ErreurHumalis.refus("Le fichier n'a pas pu être écrit.") }
    try? FileManager.default.removeItem(at: url)
    return true
    #else
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
    guard var haut = scene?.keyWindow?.rootViewController else { return false }
    while let suivante = haut.presentedViewController { haut = suivante }
    let feuille = UIActivityViewController(activityItems: [url], applicationActivities: nil)
    feuille.popoverPresentationController?.sourceView = haut.view
    feuille.popoverPresentationController?.sourceRect = CGRect(x: haut.view.bounds.midX, y: haut.view.bounds.midY, width: 0, height: 0)
    feuille.popoverPresentationController?.permittedArrowDirections = []
    // La feuille se rappelle à chaque action : « completed » dit si le fichier est parti ; une action refermée laisse la feuille ouverte.
    return await withCheckedContinuation { suite in
        var rendue = false
        feuille.completionWithItemsHandler = { action, faite, _, _ in
            guard !rendue, faite || action == nil else { return }
            rendue = true
            suite.resume(returning: faite)
        }
        haut.present(feuille, animated: true)
    }
    #endif
}

/** Un fichier recopié en flux sur celui que la personne a choisi (dont le dossier n'est pas forcément permis à l'application). */
func copierFichierSur(_ source: URL, vers destination: URL) throws {
    if !FileManager.default.fileExists(atPath: destination.path) {
        try FileManager.default.copyItem(at: source, to: destination)
        return
    }
    let entree = try FileHandle(forReadingFrom: source)
    defer { try? entree.close() }
    let sortie = try FileHandle(forWritingTo: destination)
    defer { try? sortie.close() }
    try sortie.truncate(atOffset: 0)
    while let morceau = try entree.read(upToCount: 1_048_576), !morceau.isEmpty { try sortie.write(contentsOf: morceau) }
}
