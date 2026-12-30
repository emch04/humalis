/**
 * « quand l'utilisateur colle un fichier dans "Message" dans piece : », sur Mac, iPhone et iPad. Le champ reste celui du
 * système : une sonde posée derrière lui reconnaît la vraie zone de texte, et le geste « Coller » (menu, ⌘V, appui long)
 * donne l'image ou le fichier à l'événement. Un texte se colle comme avant.
 */
export const COLLAGE_SWIFT = String.raw`// Produit par Humalis : coller une image ou un fichier dans un champ.
import SwiftUI
import UniformTypeIdentifiers
#if os(macOS)
import AppKit
#else
import UIKit
#endif
import ObjectiveC

typealias QuandColleHumalis = @MainActor () async -> Void

@MainActor enum CollageHumalis {
    /** Le fichier que la personne vient de coller : lu tout de suite par l'événement, avant toute attente. */
    static var fichier: FichierChoisi?
    private static var file: Task<Void, Never>?

    /** Un événement par fichier, l'un après l'autre. */
    static func donner(_ choisi: FichierChoisi, _ faire: @escaping QuandColleHumalis) {
        let avant = file
        file = Task { await avant?.value; fichier = choisi; await faire() }
    }

    /** Le contenu collé devient un fichier de l'application, comme un fichier choisi. */
    static func ecrire(_ donnees: Data, nom: String, mime: String) -> FichierChoisi? {
        let copie = DossierDePassage.ouvert.appendingPathComponent(UUID().uuidString + "-" + nom)
        guard (try? donnees.write(to: copie)) != nil else { return nil }
        return fiche(copie, nom: nom, taille: Double(donnees.count), mime: mime)
    }

    static func fiche(_ copie: URL, nom: String, taille: Double, mime: String) -> FichierChoisi {
        let visible = ["image/", "audio/", "video/"].contains { mime.hasPrefix($0) }
        return FichierChoisi(nom: nom, taille: taille, type: mime.hasPrefix("image/") ? "image" : "fichier", apercu: visible ? copie.absoluteString : nil, mime: mime, url: copie)
    }
}

extension View {
    /** « quand l'utilisateur colle un fichier dans … » : ce champ reçoit aussi les images et les fichiers. */
    func collerFichiersHumalis(_ faire: @escaping QuandColleHumalis) -> some View { background(SondeDeCollageHumalis(faire: faire)) }
}

/// Une méthode de la zone de texte passe d'abord par la nôtre ; héritée, elle est recopiée dans cette classe seulement.
@MainActor private func echangerHumalis(_ classe: AnyClass, _ origine: Selector, _ autre: Selector) {
    guard let a = class_getInstanceMethod(classe, origine), let commune = class_getInstanceMethod(classe, autre) else { return }
    // La nôtre d'abord dans cette classe : sinon l'échange toucherait celle que toutes les vues partagent.
    class_addMethod(classe, autre, method_getImplementation(commune), method_getTypeEncoding(commune))
    guard let b = class_getInstanceMethod(classe, autre) else { return }
    if class_addMethod(classe, origine, method_getImplementation(b), method_getTypeEncoding(b)) {
        class_replaceMethod(classe, autre, method_getImplementation(a), method_getTypeEncoding(a))
    } else { method_exchangeImplementations(a, b) }
}

#if os(macOS)
private struct SondeDeCollageHumalis: NSViewRepresentable {
    let faire: QuandColleHumalis
    func makeNSView(context: Context) -> ZoneDeCollageHumalis { ZoneDeCollageHumalis() }
    func updateNSView(_ vue: ZoneDeCollageHumalis, context: Context) { vue.faire = faire }
}

/** La place du champ dans la fenêtre : la zone de texte qui s'y trouve est la sienne. */
final class ZoneDeCollageHumalis: NSView {
    var faire: QuandColleHumalis?
    private static let toutes = NSHashTable<ZoneDeCollageHumalis>.weakObjects()

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if window == nil { Self.toutes.remove(self) } else { Self.toutes.add(self); CollerSurMacHumalis.brancher() }
    }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    static func de(_ texte: NSTextView) -> ZoneDeCollageHumalis? {
        guard let fenetre = texte.window else { return nil }
        let r = texte.convert(texte.visibleRect, to: nil), milieu = NSPoint(x: r.midX, y: r.midY)
        return toutes.allObjects.filter { $0.window === fenetre && !$0.isHiddenOrHasHiddenAncestor && $0.convert($0.bounds, to: nil).contains(milieu) }
            .min { $0.bounds.width * $0.bounds.height < $1.bounds.width * $1.bounds.height }
    }
}

/** « Coller » (menu Édition, ⌘V, clic droit) : la zone de texte n'accepte que du texte ; l'image va d'abord à l'événement. */
@MainActor private enum CollerSurMacHumalis {
    private static var fait = false
    static func brancher() {
        guard !fait else { return }
        fait = true
        echangerHumalis(NSTextView.self, #selector(NSText.paste(_:)), #selector(NSTextView.collerHumalis(_:)))
        echangerHumalis(NSTextView.self, #selector(NSTextView.validateUserInterfaceItem(_:)), #selector(NSTextView.validerHumalis(_:)))
    }

    private static func adresses(_ planche: NSPasteboard) -> [URL] {
        (planche.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL]) ?? []
    }

    /// Un tableur copie son texte et son image : c'est le texte qui se colle. Un fichier du Finder porte aussi son nom en texte.
    static func attend(_ planche: NSPasteboard = .general) -> Bool {
        if planche.canReadObject(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) { return true }
        return (planche.string(forType: .string) ?? "").isEmpty && planche.canReadItem(withDataConformingToTypes: [UTType.image.identifier])
    }

    static func lire(_ planche: NSPasteboard = .general) -> [FichierChoisi] {
        let fichiers = adresses(planche)
        if !fichiers.isEmpty {
            return fichiers.compactMap { source in
                guard let sure = fichierExterneSurHumalis(source) else { return nil }
                let nomPropre = source.lastPathComponent.replacingOccurrences(of: "/", with: "_")
                let copie = DossierDePassage.ouvert.appendingPathComponent(UUID().uuidString + "-" + (nomPropre.isEmpty ? "fichier" : nomPropre))
                guard (try? FileManager.default.copyItem(at: sure, to: copie)) != nil,
                      let lu = try? copie.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey]), lu.isRegularFile == true else { return nil }
                return CollageHumalis.fiche(copie, nom: source.lastPathComponent, taille: Double(lu.fileSize ?? 0), mime: UTType(filenameExtension: source.pathExtension)?.preferredMIMEType ?? "application/octet-stream")
            }
        }
        if let png = planche.data(forType: .png) { return [CollageHumalis.ecrire(png, nom: "image.png", mime: "image/png")].compactMap { $0 } }
        // Une copie d'écran ou une image d'un autre programme arrive souvent en TIFF : le serveur et le site lisent le PNG.
        guard let image = NSImage(pasteboard: planche), let tiff = image.tiffRepresentation, let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:]) else { return [] }
        return [CollageHumalis.ecrire(png, nom: "image.png", mime: "image/png")].compactMap { $0 }
    }
}

extension NSTextView {
    @objc fileprivate func collerHumalis(_ expediteur: Any?) {
        if isEditable, let faire = ZoneDeCollageHumalis.de(self)?.faire, CollerSurMacHumalis.attend() {
            let lus = CollerSurMacHumalis.lire()
            if !lus.isEmpty { for f in lus { CollageHumalis.donner(f, faire) }; return }
        }
        // Les deux méthodes sont échangées : ce nom mène à celle du système.
        collerHumalis(expediteur)
    }

    @objc fileprivate func validerHumalis(_ geste: any NSValidatedUserInterfaceItem) -> Bool {
        if geste.action == #selector(NSText.paste(_:)), isEditable, ZoneDeCollageHumalis.de(self) != nil, CollerSurMacHumalis.attend() { return true }
        return validerHumalis(geste)
    }
}
#else
private struct SondeDeCollageHumalis: UIViewRepresentable {
    let faire: QuandColleHumalis
    func makeUIView(context: Context) -> ZoneDeCollageHumalis { ZoneDeCollageHumalis() }
    func updateUIView(_ vue: ZoneDeCollageHumalis, context: Context) { vue.faire = faire }
}

/** La place du champ : la zone de texte qui s'y ouvre accepte aussi les images et les fichiers. */
final class ZoneDeCollageHumalis: UIView, UITextPasteDelegate {
    var faire: QuandColleHumalis?
    /** Le champ que cette zone suit. */
    private weak var champ: UIView?
    private static let toutes = NSHashTable<ZoneDeCollageHumalis>.weakObjects()

    static func de(_ champ: UIView) -> ZoneDeCollageHumalis? { toutes.allObjects.first { $0.champ === champ && $0.window != nil } }

    override init(frame: CGRect) {
        super.init(frame: frame)
        Self.toutes.add(self)
        CollerAuDoigtHumalis.brancher()
        isUserInteractionEnabled = false
        for nom in [UITextView.textDidBeginEditingNotification, UITextField.textDidBeginEditingNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(ouverte(_:)), name: nom, object: nil)
        }
    }
    required init?(coder: NSCoder) { nil }

    @objc private func ouverte(_ avis: Notification) {
        guard window != nil, let champ = avis.object as? (UIView & UITextPasteConfigurationSupporting), champ.window === window else { return }
        let r = champ.convert(champ.bounds, to: nil)
        guard convert(bounds, to: nil).contains(CGPoint(x: r.midX, y: r.midY)) else { return }
        self.champ = champ
        champ.pasteDelegate = self
        champ.pasteConfiguration = UIPasteConfiguration(acceptableTypeIdentifiers: [UTType.text, .url, .image, .data].map(\.identifier))
    }

    func textPasteConfigurationSupporting(_ champ: any UITextPasteConfigurationSupporting, transform item: any UITextPasteItem) {
        let source = item.itemProvider
        // Le texte passe avant l'image qui l'accompagne (un tableur copie les deux).
        guard let faire, let genre = Self.genre(source), !UIPasteboard.general.hasStrings else { item.setDefaultResult(); return }
        item.setNoResult()
        Self.donner(source, genre, faire)
    }

    /** « Coller » du menu : chaque image ou fichier du presse-papiers. */
    func toutColler() {
        guard let faire else { return }
        for source in UIPasteboard.general.itemProviders { if let genre = Self.genre(source) { Self.donner(source, genre, faire) } }
    }

    private static func genre(_ source: NSItemProvider) -> String? {
        source.registeredTypeIdentifiers.first { UTType($0)?.conforms(to: .image) == true }
            ?? source.registeredTypeIdentifiers.first { UTType($0).map { $0.conforms(to: .data) && !$0.conforms(to: .text) && !$0.conforms(to: .url) } == true }
    }

    private static func donner(_ source: NSItemProvider, _ genre: String, _ faire: @escaping QuandColleHumalis) {
        let nom = source.suggestedName
        source.loadDataRepresentation(forTypeIdentifier: genre) { donnees, _ in
            guard let donnees else { return }
            Task { @MainActor in
                if let choisi = Self.fiche(donnees, genre: UTType(genre) ?? .data, nom: nom) { CollageHumalis.donner(choisi, faire) }
            }
        }
    }

    /// Une image garde son format si le serveur et le site le lisent ; sinon, ou au-delà de 2048 points, un JPEG comme une photo choisie.
    private static func fiche(_ donnees: Data, genre: UTType, nom: String?) -> FichierChoisi? {
        let base = nom.map { ($0 as NSString).deletingPathExtension }.flatMap { $0.isEmpty ? nil : $0 } ?? (genre.conforms(to: .image) ? "image" : "fichier")
        guard genre.conforms(to: .image) else {
            return CollageHumalis.ecrire(donnees, nom: base + (genre.preferredFilenameExtension.map { "." + $0 } ?? ""), mime: genre.preferredMIMEType ?? "application/octet-stream")
        }
        guard let image = UIImage(data: donnees) else { return nil }
        let cote = max(image.size.width * image.scale, image.size.height * image.scale)
        if cote <= 2048, let garde = [UTType.png, .jpeg, .gif, .webP].first(where: { genre.conforms(to: $0) }), let mime = garde.preferredMIMEType {
            return CollageHumalis.ecrire(donnees, nom: base + "." + (garde.preferredFilenameExtension ?? "png"), mime: mime)
        }
        let r = min(1, 2048 / cote) * image.scale
        let format = UIGraphicsImageRendererFormat.default()
        format.scale = 1
        let taille = CGSize(width: image.size.width * r, height: image.size.height * r)
        let jpeg = UIGraphicsImageRenderer(size: taille, format: format).jpegData(withCompressionQuality: 0.85) { _ in
            UIColor.white.setFill()
            UIRectFill(CGRect(origin: .zero, size: taille))
            image.draw(in: CGRect(origin: .zero, size: taille))
        }
        return CollageHumalis.ecrire(jpeg, nom: base + ".jpg", mime: "image/jpeg")
    }
}

/** Le menu de l'appui long et ⌘V d'un clavier : iOS n'y montre « Coller » que pour du texte. */
@MainActor private enum CollerAuDoigtHumalis {
    private static var fait = false
    static func brancher() {
        guard !fait else { return }
        fait = true
        for classe in [UITextView.self, UITextField.self] as [AnyClass] {
            echangerHumalis(classe, #selector(UIResponder.canPerformAction(_:withSender:)), #selector(UIView.peutCollerHumalis(_:withSender:)))
            echangerHumalis(classe, #selector(UIResponderStandardEditActions.paste(_:)), #selector(UIView.collerHumalis(_:)))
        }
    }

    /// Ne lit que la présence : aucun avis du système avant que la personne touche « Coller ».
    static func attend() -> Bool {
        let planche = UIPasteboard.general
        return !planche.hasStrings && (planche.hasImages || planche.contains(pasteboardTypes: [UTType.pdf.identifier, UTType.fileURL.identifier]))
    }
}

extension UIView {
    @objc fileprivate func peutCollerHumalis(_ action: Selector, withSender expediteur: Any?) -> Bool {
        if action == #selector(UIResponderStandardEditActions.paste(_:)), ZoneDeCollageHumalis.de(self) != nil, CollerAuDoigtHumalis.attend() { return true }
        // Les deux méthodes sont échangées : ce nom mène à celle du système.
        return peutCollerHumalis(action, withSender: expediteur)
    }

    @objc fileprivate func collerHumalis(_ expediteur: Any?) {
        if let zone = ZoneDeCollageHumalis.de(self), CollerAuDoigtHumalis.attend() { zone.toutColler(); return }
        collerHumalis(expediteur)
    }
}
#endif
`;
