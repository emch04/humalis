/**
 * La vision (S7) sur Apple (iOS / iPadOS / macOS) : `Humalis/Vision.swift` appelle notre
 * enveloppe C (`humalis-vision.h` / `humalis-vision.cpp`, identique aux cibles C, ROS 2 et Web)
 * compilée dans le paquet Swift local `VisionHumalis`, liée au framework officiel OpenCV 5.1.0.
 */
import { EMPREINTE_OPENCV_APPLE, HUMALIS_VISION_CPP, HUMALIS_VISION_H, VERSION_OPENCV } from '../commun/vision-natif.js';
import { VERSION_IOS, VERSION_MACOS } from './xcode.js';

/** Le dossier du paquet Swift local, à côté des sources de l'application. */
export const PAQUET_VISION_APPLE = 'VisionHumalis';

/** Les fichiers du paquet Swift local `VisionHumalis` autour d'OpenCV 5.1.0 (`opencv2.xcframework`). */
export function paquetVisionApple(avecFramework = true): Map<string, string> {
  const packageSwift = `// swift-tools-version:5.9
// Produit par Humalis : OpenCV ${VERSION_OPENCV} (framework officiel, licence Apache 2.0, SHA-256 ${EMPREINTE_OPENCV_APPLE}).
import PackageDescription

let package = Package(
    name: "${PAQUET_VISION_APPLE}",
    platforms: [.iOS(.v${VERSION_IOS}), .macOS(.v${VERSION_MACOS})],
    products: [.library(name: "${PAQUET_VISION_APPLE}", targets: ["CVisionHumalis"])],
    targets: [${avecFramework ? `
        .binaryTarget(name: "opencv2", path: "opencv2.xcframework"),` : ''}
        .target(
            name: "CVisionHumalis",
            dependencies: [${avecFramework ? '"opencv2"' : ''}],
            path: "Sources/CVisionHumalis",
            publicHeadersPath: "include",
            cxxSettings: [.define("HUMALIS_VISION_APPLE", to: "1")],
            linkerSettings: [
                .linkedLibrary("c++"),
                .linkedFramework("Accelerate"),
                .linkedFramework("CoreGraphics"),
                .linkedFramework("CoreImage"),
                .linkedFramework("CoreMedia"),
                .linkedFramework("CoreVideo"),
                .linkedFramework("QuartzCore"),
            ]
        ),
    ],
    cxxLanguageStandard: .cxx17
)
`;
  return new Map([
    [`${PAQUET_VISION_APPLE}/Package.swift`, packageSwift],
    [`${PAQUET_VISION_APPLE}/Sources/CVisionHumalis/include/humalis-vision.h`, HUMALIS_VISION_H],
    [`${PAQUET_VISION_APPLE}/Sources/CVisionHumalis/humalis-vision.cpp`, HUMALIS_VISION_CPP],
  ]);
}

/** `Humalis/Vision.swift` : façade Swift sûre au-dessus de `CVisionHumalis` (OpenCV 5.1.0). */
export const VISION_SWIFT = String.raw`// Produit par Humalis : la vision par ordinateur (OpenCV ${VERSION_OPENCV}, enveloppe C humalis-vision).
import Foundation
#if canImport(CVisionHumalis)
import CVisionHumalis
#endif

/// Une image manipulée par la vision Humalis (octets PNG/JPEG/WebP/BMP et dimensions).
struct ImageVisionHumalis: Hashable, Sendable, AffichableHumalis {
    let octets: Data
    let largeur: Int
    let hauteur: Int

    init(octets: Data = Data(), largeur: Int = 0, hauteur: Int = 0) {
        self.octets = octets
        self.largeur = largeur
        self.hauteur = hauteur
    }

    var enTexteHumalis: String { "image(\(largeur)x\(hauteur))" }
}

private let extensionsVisionPermises: Set<String> = [".png", ".jpg", ".jpeg", ".webp", ".bmp"]

enum VisionHumalis {
    private static func erreur(_ message: String) -> ErreurHumalis {
        ErreurHumalis(message)
    }

    private static func extraireOctets(_ source: Any?) throws -> Data {
        if let img = source as? ImageVisionHumalis { return img.octets }
        if let data = source as? Data { return data }
        if let oct = source as? OctetsHumalis { return oct.donnees }
        if let fichier = source as? FichierChoisi {
            do { return try Data(contentsOf: fichier.url) }
            catch { throw erreur("impossible de lire le fichier image « \(fichier.nom) ».") }
        }
        if let v = source as? ValeurHumalis {
            if case .octets(let o) = v { return o.donnees }
        }
        throw erreur("la valeur fournie n'est pas une image (octets PNG, JPEG, WebP ou BMP attendus).")
    }

    private static func verifierChemin(_ chemin: String) throws -> (chemin: String, ext: String) {
        if chemin.isEmpty { throw erreur("le chemin d'enregistrement d'image est vide.") }
        if chemin.contains("\0") { throw erreur("le chemin d'image contient un caractère interdit.") }
        if chemin.hasPrefix("/") || chemin.hasPrefix("\\") || chemin.contains("://") {
            throw erreur("chemin d'image absolu ou adresse interdits : utilisez un chemin relatif dans le projet.")
        }
        let segments = chemin.split(whereSeparator: { $0 == "/" || $0 == "\\" })
        if segments.contains("..") {
            throw erreur("le chemin d'image ne peut pas sortir du projet avec « .. ».")
        }
        guard let point = chemin.lastIndex(of: ".") else {
            throw erreur("extension d'image manquante : utilisez .png, .jpg, .jpeg, .webp ou .bmp.")
        }
        let ext = String(chemin[point...]).lowercased()
        if !extensionsVisionPermises.contains(ext) {
            throw erreur("format d'image non autorisé : utilisez .png, .jpg, .jpeg, .webp ou .bmp.")
        }
        return (chemin, ext)
    }

    #if canImport(CVisionHumalis)
    private static func lireErreur(_ tampon: [CChar], defaut: String) -> String {
        let texte = String(cString: tampon)
        return texte.isEmpty ? defaut : texte
    }

    private static func decoder(_ source: Any?) throws -> OpaquePointer {
        let data = try extraireOctets(source)
        var err = [CChar](repeating: 0, count: 512)
        let ptr: OpaquePointer? = data.withUnsafeBytes { brut in
            let base = brut.bindMemory(to: UInt8.self).baseAddress
            return hv_decoder(base, data.count, &err, err.count)
        }
        guard let img = ptr else { throw erreur(lireErreur(err, defaut: "impossible de décoder l'image.")) }
        return img
    }

    private static func emballer(_ img: OpaquePointer) throws -> ImageVisionHumalis {
        let l = Int(hv_largeur(img))
        let h = Int(hv_hauteur(img))
        var err = [CChar](repeating: 0, count: 512)
        var out: UnsafeMutablePointer<UInt8>? = nil
        var taille: Int = 0
        let rc = hv_encoder(img, ".png", &out, &taille, &err, err.count)
        guard rc == 0, let p = out else {
            throw erreur(lireErreur(err, defaut: "impossible d'encoder l'image."))
        }
        let data = Data(bytes: p, count: taille)
        hv_liberer_octets(p)
        return ImageVisionHumalis(octets: data, largeur: l, hauteur: h)
    }
    #endif

    static func gris(_ source: Any?) throws -> ImageVisionHumalis {
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        guard let out = hv_gris(img, &err, err.count) else {
            throw erreur(lireErreur(err, defaut: "échec de niveaux de gris."))
        }
        defer { hv_liberer_image(out) }
        return try emballer(out)
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func redimensionner(_ source: Any?, largeur: Int, hauteur: Int) throws -> ImageVisionHumalis {
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        guard let out = hv_redimensionner(img, Int32(largeur), Int32(hauteur), &err, err.count) else {
            throw erreur(lireErreur(err, defaut: "échec du redimensionnement."))
        }
        defer { hv_liberer_image(out) }
        return try emballer(out)
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func flou(_ source: Any?, rayon: Int) throws -> ImageVisionHumalis {
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        guard let out = hv_flou(img, Int32(rayon), &err, err.count) else {
            throw erreur(lireErreur(err, defaut: "échec du flou."))
        }
        defer { hv_liberer_image(out) }
        return try emballer(out)
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func bords(_ source: Any?) throws -> ImageVisionHumalis {
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        guard let out = hv_bords(img, &err, err.count) else {
            throw erreur(lireErreur(err, defaut: "échec de la détection de bords."))
        }
        defer { hv_liberer_image(out) }
        return try emballer(out)
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func taches(_ source: Any?, couleur: String, tolerance: Double = -1) throws -> ValeurHumalis {
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        var taches: UnsafeMutablePointer<HumalisTache>? = nil
        var n: Int = 0
        let rc = couleur.withCString { hv_taches(img, $0, tolerance, &taches, &n, &err, err.count) }
        if rc != 0 { throw erreur(lireErreur(err, defaut: "échec de la détection de taches.")) }
        defer { hv_liberer_taches(taches) }
        var liste: [ValeurHumalis] = []
        if let base = taches {
            for i in 0..<n {
                let t = base[i]
                liste.append(.fiche([
                    "centre": .fiche(["x": .nombre(t.centre_x), "y": .nombre(t.centre_y)]),
                    "surface": .nombre(t.surface),
                    "boite": .fiche([
                        "x": .nombre(Double(t.boite_x)),
                        "y": .nombre(Double(t.boite_y)),
                        "largeur": .nombre(Double(t.boite_largeur)),
                        "hauteur": .nombre(Double(t.boite_hauteur)),
                    ]),
                ]))
            }
        }
        return .liste(liste)
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func lignes(_ source: Any?) throws -> ValeurHumalis {
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        var lignes: UnsafeMutablePointer<HumalisLigne>? = nil
        var n: Int = 0
        let rc = hv_lignes(img, &lignes, &n, &err, err.count)
        if rc != 0 { throw erreur(lireErreur(err, defaut: "échec de la détection de lignes.")) }
        defer { hv_liberer_lignes(lignes) }
        var liste: [ValeurHumalis] = []
        if let base = lignes {
            for i in 0..<n {
                let l = base[i]
                liste.append(.fiche([
                    "debut": .fiche(["x": .nombre(l.debut_x), "y": .nombre(l.debut_y)]),
                    "fin": .fiche(["x": .nombre(l.fin_x), "y": .nombre(l.fin_y)]),
                    "angle": .nombre(l.angle),
                ]))
            }
        }
        return .liste(liste)
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func codesQr(_ source: Any?) throws -> ValeurHumalis {
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        var codes: UnsafeMutablePointer<HumalisCodeQr>? = nil
        var n: Int = 0
        let rc = hv_codes_qr(img, &codes, &n, &err, err.count)
        if rc != 0 { throw erreur(lireErreur(err, defaut: "échec de la lecture des codes QR.")) }
        defer { hv_liberer_codes_qr(codes, n) }
        var liste: [ValeurHumalis] = []
        if let base = codes {
            for i in 0..<n {
                let c = base[i]
                let texte = c.texte.map { String(cString: $0) } ?? ""
                liste.append(.fiche([
                    "texte": .texte(texte),
                    "centre": .fiche(["x": .nombre(c.centre_x), "y": .nombre(c.centre_y)]),
                    "boite": .fiche([
                        "x": .nombre(Double(c.boite_x)),
                        "y": .nombre(Double(c.boite_y)),
                        "largeur": .nombre(Double(c.boite_largeur)),
                        "hauteur": .nombre(Double(c.boite_hauteur)),
                    ]),
                ]))
            }
        }
        return .liste(liste)
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func pixel(_ source: Any?, x: Int, y: Int) throws -> ValeurHumalis {
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        var p = HumalisPixel(rouge: 0, vert: 0, bleu: 0)
        let rc = hv_pixel(img, Int32(x), Int32(y), &p, &err, err.count)
        if rc != 0 { throw erreur(lireErreur(err, defaut: "échec de la lecture du pixel.")) }
        return .fiche([
            "rouge": .nombre(Double(p.rouge)),
            "vert": .nombre(Double(p.vert)),
            "bleu": .nombre(Double(p.bleu)),
        ])
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func largeur(_ source: Any?) throws -> Int {
        if let img = source as? ImageVisionHumalis, img.largeur > 0 { return img.largeur }
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        return Int(hv_largeur(img))
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func hauteur(_ source: Any?) throws -> Int {
        if let img = source as? ImageVisionHumalis, img.hauteur > 0 { return img.hauteur }
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        return Int(hv_hauteur(img))
        #else
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }

    static func enregistrer(_ source: Any?, chemin: String) throws {
        let verif = try verifierChemin(chemin)
        #if canImport(CVisionHumalis)
        let img = try decoder(source)
        defer { hv_liberer_image(img) }
        var err = [CChar](repeating: 0, count: 512)
        var out: UnsafeMutablePointer<UInt8>? = nil
        var taille: Int = 0
        let rc = verif.ext.withCString { hv_encoder(img, $0, &out, &taille, &err, err.count) }
        guard rc == 0, let p = out else { throw erreur(lireErreur(err, defaut: "impossible d'encoder l'image.")) }
        let data = Data(bytes: p, count: taille)
        hv_liberer_octets(p)
        guard let racine = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else {
            throw erreur("dossier des documents inaccessible.")
        }
        let cible = racine.appendingPathComponent(verif.chemin).standardizedFileURL
        guard cible.path.hasPrefix(racine.standardizedFileURL.path + "/") else {
            throw erreur("le chemin d'image ne peut pas sortir du projet.")
        }
        try FileManager.default.createDirectory(at: cible.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: cible, options: .atomic)
        #else
        _ = verif
        throw erreur("OpenCV 5.1.0 (CVisionHumalis) n'est pas lié à cette application.")
        #endif
    }
}

/// « la plus grande de taches » : rend l'élément de plus grande surface (ou le plus grand nombre).
func plusGrandeDeHumalis(_ source: Any?) throws -> ValeurHumalis {
    let elements: [ValeurHumalis]
    if let v = source as? ValeurHumalis, case .liste(let l) = v { elements = l }
    else if let l = source as? [ValeurHumalis] { elements = l }
    else { throw ErreurHumalis("« la plus grande de » attend une liste non vide.") }
    guard let premier = elements.first else { throw ErreurHumalis("« la plus grande de » : la liste est vide.") }
    func score(_ v: ValeurHumalis) -> Double {
        if case .fiche(let f) = v, case .nombre(let s) = f["surface"] { return s }
        if case .nombre(let n) = v { return n }
        return -.infinity
    }
    var meilleur = premier
    var maxScore = score(premier)
    for item in elements.dropFirst() {
        let s = score(item)
        if s > maxScore { maxScore = s; meilleur = item }
    }
    return meilleur
}
`;
