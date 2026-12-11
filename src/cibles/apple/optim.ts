/**
 * L'optimisation mathématique (Zone 6, étape O6) sur Apple (iOS / iPadOS / macOS) :
 * - HiGHS 1.16.1 (licence MIT, variante sans HiPO) empaqueté en `Highs.xcframework`
 *   dans le paquet Swift local `OptimHumalis`, appelé via notre enveloppe C mince
 *   (`humalis-optim.h` / `humalis-optim.c`).
 * - `Humalis/Optim.swift` exécute chaque résolution dans `Task.detached(priority: .userInitiated)`
 *   afin de ne jamais bloquer le fil principal SwiftUI (`@MainActor`).
 * - OR-Tools (tournées, emploi du temps, contraintes combinatoires CP-SAT) est refusé à la
 *   compilation sur Apple (code HUM-4093) en invitant à placer le calcul dans une action du serveur.
 */
import type { ContrainteOptimRI, ExprLineaireRI, ValeurAffecterRI, ValeurFichierModeleRI, ValeurOptimRI } from '../../ri/optim.js';
import type { TypeValeur, Valeur } from '../../ri/types.js';
import { EMPREINTE_HIGHS, HUMALIS_OPTIM_C, HUMALIS_OPTIM_H, VERSION_HIGHS } from '../commun/optim-natif.js';
import { chaineSwift, nomSwift } from './noms.js';
import { VERSION_IOS, VERSION_MACOS } from './xcode.js';

/** Le dossier du paquet Swift local, à côté des sources de l'application. */
export const PAQUET_OPTIM_APPLE = 'OptimHumalis';

/** Les fichiers du paquet Swift local `OptimHumalis` autour de HiGHS 1.16.1 (`Highs.xcframework`). */
export function paquetOptimApple(avecFramework = true): Map<string, string> {
  const packageSwift = `// swift-tools-version:5.9
// Produit par Humalis : HiGHS ${VERSION_HIGHS} (variante MIT, sans HiPO, SHA-256 ${EMPREINTE_HIGHS}).
import PackageDescription

let package = Package(
    name: "${PAQUET_OPTIM_APPLE}",
    platforms: [.iOS(.v${VERSION_IOS.split('.')[0]}), .macOS(.v${VERSION_MACOS.split('.')[0]})],
    products: [.library(name: "${PAQUET_OPTIM_APPLE}", targets: ["COptimHumalis"])],
    targets: [${avecFramework ? `
        .binaryTarget(name: "Highs", path: "Highs.xcframework"),` : ''}
        .target(
            name: "COptimHumalis",
            dependencies: [${avecFramework ? '"Highs"' : ''}],
            path: "Sources/COptimHumalis",
            publicHeadersPath: "include",
            linkerSettings: [.linkedLibrary("c++")]
        ),
    ]
)
`;
  return new Map([
    [`${PAQUET_OPTIM_APPLE}/Package.swift`, packageSwift],
    [`${PAQUET_OPTIM_APPLE}/Sources/COptimHumalis/include/humalis-optim.h`, HUMALIS_OPTIM_H],
    [`${PAQUET_OPTIM_APPLE}/Sources/COptimHumalis/humalis-optim.c`, HUMALIS_OPTIM_C],
  ]);
}

/** `Humalis/Optim.swift` : façade Swift sûre et asynchrone (`Task.detached`) au-dessus de `COptimHumalis` (HiGHS 1.16.1). */
export const OPTIM_SWIFT = String.raw`// Produit par Humalis : l'optimisation mathématique sur Apple (HiGHS ${VERSION_HIGHS}, licence MIT, enveloppe C humalis-optim).
import Foundation
#if canImport(COptimHumalis)
import COptimHumalis
#endif

private struct OptimVarDescHumalis: Sendable {
    let basse: Double
    let haute: Double
    let sorte: Int32 // 0 = continue, 1 = entiere, 2 = booleenne
}

private struct OptimContrainteDescHumalis: Sendable {
    let indices: [Int32]
    let coeffs: [Double]
    let basse: Double
    let haute: Double
}

private enum OptimFormeVarHumalis: Sendable {
    case scalaire(col: Int, sorte: Int32)
    case unD(cles: [String], cols: [Int], sorte: Int32)
    case deuxD(cles1: [String], cles2: [String], cols: [[Int]], sorte: Int32)
}

private struct OptimModelePretHumalis: Sendable {
    let sens: Int32
    let constanteObj: Double
    let couts: [Double]
    let variables: [OptimVarDescHumalis]
    let contraintes: [OptimContrainteDescHumalis]
    let formes: [(String, OptimFormeVarHumalis)]
    let delai: Double
}

final class OptimContexteHumalis {
    private static let maxVars = 50_000
    private static let maxRows = 100_000

    private let ligne: Int
    private let sens: Int32
    private var variables: [OptimVarDescHumalis] = []
    private var couts: [Double] = []
    private var constanteObj: Double = 0
    private var contraintes: [OptimContrainteDescHumalis] = []
    private var formes: [(String, OptimFormeVarHumalis)] = []
    private var parNom: [String: Int] = [:]
    private var indexCle1: [String: [String: Int]] = [:]
    private var indexCle2: [String: [String: Int]] = [:]

    init(sens: String, ligne: Int) {
        self.ligne = ligne
        self.sens = sens == "maximiser" ? -1 : (sens == "minimiser" ? 1 : 0)
    }

    static func enNombre(_ v: Any?) -> Double {
        if let d = v as? Double { return d }
        if let i = v as? Int { return Double(i) }
        if let b = v as? Bool { return b ? 1.0 : 0.0 }
        if let s = v as? String, let d = Double(s) { return d }
        if let vh = v as? ValeurHumalis {
            switch vh {
            case .nombre(let d): return d
            case .booleen(let b): return b ? 1.0 : 0.0
            case .texte(let s): return Double(s) ?? .nan
            default: return .nan
            }
        }
        return .nan
    }

    static func versValeur(_ v: Any?) -> ValeurHumalis {
        if let vh = v as? ValeurHumalis { return vh }
        if v == nil { return .rien }
        if let b = v as? Bool { return .booleen(b) }
        if let d = v as? Double { return .nombre(d) }
        if let i = v as? Int { return .nombre(Double(i)) }
        if let s = v as? String { return .texte(s) }
        if let arr = v as? [Any] { return .liste(arr.map { versValeur($0) }) }
        if let dic = v as? [String: Any] {
            var out: [String: ValeurHumalis] = [:]
            for (k, val) in dic { out[k] = versValeur(val) }
            return .fiche(out)
        }
        return .texte(String(describing: v!))
    }

    static func enListe(_ v: Any?) -> [ValeurHumalis] {
        if let arr = v as? [ValeurHumalis] { return arr }
        if let arr = v as? [Any] { return arr.map { versValeur($0) } }
        if let vh = v as? ValeurHumalis, case .liste(let items) = vh { return items }
        return []
    }

    static func cleDe(_ item: Any, rang: Int) -> String {
        if let s = item as? String { return s }
        if let d = item as? Double { return d.rounded() == d ? String(Int(d)) : String(d) }
        if let i = item as? Int { return String(i) }
        if let vh = item as? ValeurHumalis {
            switch vh {
            case .texte(let s): return s
            case .nombre(let d): return d.rounded() == d ? String(Int(d)) : String(d)
            case .fiche(let map):
                for cle in ["nom", "id", "libelle", "titre", "code"] {
                    if let champ = map[cle], case .texte(let s) = champ { return s }
                }
            default: break
            }
        }
        return String(rang + 1)
    }

    private func ajouterColonne(basse: Double, haute: Double, sorte: Int32) throws -> Int {
        if variables.count >= Self.maxVars {
            throw ErreurHumalis.refus("le modèle dépasse le plafond autorisé de \(Self.maxVars) variables (ligne \(ligne)).")
        }
        if basse.isNaN || haute.isNaN || basse > haute {
            throw ErreurHumalis.refus("bornes de variable invalides dans « optimiser : » (ligne \(ligne)).")
        }
        let col = variables.count
        variables.append(OptimVarDescHumalis(basse: basse, haute: haute, sorte: sorte))
        couts.append(0.0)
        return col
    }

    func declarer(
        _ nom: String,
        sorte: String,
        liste1: Any? = nil,
        liste2: Any? = nil,
        min borneMin: ((ValeurHumalis, ValeurHumalis) throws -> Double)? = nil,
        max borneMax: ((ValeurHumalis, ValeurHumalis) throws -> Double)? = nil
    ) throws {
        let codeSorte: Int32 = sorte == "booleen" ? 2 : (sorte == "entier" ? 1 : 0)
        let defBasse: Double = codeSorte == 2 ? 0.0 : -Double.infinity
        let defHaute: Double = codeSorte == 2 ? 1.0 : Double.infinity

        if liste1 == nil {
            let lb = (try borneMin?(.rien, .rien)) ?? defBasse
            let ub = (try borneMax?(.rien, .rien)) ?? defHaute
            let col = try ajouterColonne(basse: lb, haute: ub, sorte: codeSorte)
            parNom[nom] = formes.count
            formes.append((nom, .scalaire(col: col, sorte: codeSorte)))
            return
        }

        let l1 = Self.enListe(liste1)
        if liste2 == nil {
            var cles: [String] = []
            var cols: [Int] = []
            var map1: [String: Int] = [:]
            for (i, item) in l1.enumerated() {
                let cle = Self.cleDe(item, rang: i)
                let lb = (try borneMin?(item, .rien)) ?? defBasse
                let ub = (try borneMax?(item, .rien)) ?? defHaute
                let col = try ajouterColonne(basse: lb, haute: ub, sorte: codeSorte)
                cles.append(cle)
                cols.append(col)
                map1[cle] = i
            }
            parNom[nom] = formes.count
            formes.append((nom, .unD(cles: cles, cols: cols, sorte: codeSorte)))
            indexCle1[nom] = map1
            return
        }

        let l2 = Self.enListe(liste2)
        var cles1: [String] = []
        var cles2: [String] = []
        var map1: [String: Int] = [:]
        var map2: [String: Int] = [:]
        for (i, it1) in l1.enumerated() {
            let c1 = Self.cleDe(it1, rang: i)
            cles1.append(c1)
            map1[c1] = i
        }
        for (j, it2) in l2.enumerated() {
            let c2 = Self.cleDe(it2, rang: j)
            cles2.append(c2)
            map2[c2] = j
        }
        var cols: [[Int]] = []
        for it1 in l1 {
            var ligneCols: [Int] = []
            for it2 in l2 {
                let lb = (try borneMin?(it1, it2)) ?? defBasse
                let ub = (try borneMax?(it1, it2)) ?? defHaute
                ligneCols.append(try ajouterColonne(basse: lb, haute: ub, sorte: codeSorte))
            }
            cols.append(ligneCols)
        }
        parNom[nom] = formes.count
        formes.append((nom, .deuxD(cles1: cles1, cles2: cles2, cols: cols, sorte: codeSorte)))
        indexCle1[nom] = map1
        indexCle2[nom] = map2
    }

    private func resoudreIndice(_ nom: String, valeur: Any?, rang: Int?, map: [String: Int]?, taille: Int, ligne: Int) throws -> Int {
        if let r = rang, r >= 0 && r < taille { return r }
        if let map, let v = valeur {
            let cle = Self.cleDe(v, rang: 0)
            if let idx = map[cle] { return idx }
        }
        let n = Self.enNombre(valeur)
        if n.isFinite {
            let idx = Int(n) - 1
            if idx >= 0 && idx < taille { return idx }
        }
        throw ErreurHumalis.refus("indice inconnu pour la décision « \(nom) » dans « optimiser : » (ligne \(ligne)).")
    }

    func colonne(_ nom: String, idx1: Any? = nil, rang1: Int? = nil, idx2: Any? = nil, rang2: Int? = nil, ligne: Int) throws -> Int {
        guard let pos = parNom[nom] else {
            throw ErreurHumalis.refus("décision inconnue « \(nom) » dans « optimiser : » (ligne \(ligne)).")
        }
        switch formes[pos].1 {
        case .scalaire(let col, _):
            return col
        case .unD(_, let cols, _):
            let i = try resoudreIndice(nom, valeur: idx1, rang: rang1, map: indexCle1[nom], taille: cols.count, ligne: ligne)
            return cols[i]
        case .deuxD(_, _, let cols, _):
            let i = try resoudreIndice(nom, valeur: idx1, rang: rang1, map: indexCle1[nom], taille: cols.count, ligne: ligne)
            let j = try resoudreIndice(nom, valeur: idx2, rang: rang2, map: indexCle2[nom], taille: cols[i].count, ligne: ligne)
            return cols[i][j]
        }
    }

    func terme(_ termes: inout [Int: Double], _ nom: String, coeff: Double, idx1: Any? = nil, rang1: Int? = nil, idx2: Any? = nil, rang2: Int? = nil, ligne: Int) throws {
        if !coeff.isFinite {
            throw ErreurHumalis.refus("coefficient invalide dans « optimiser : » (ligne \(ligne)).")
        }
        if coeff == 0 { return }
        let col = try colonne(nom, idx1: idx1, rang1: rang1, idx2: idx2, rang2: rang2, ligne: ligne)
        termes[col, default: 0.0] += coeff
    }

    func definirObjectif(_ termes: [Int: Double], constante: Double) throws {
        if !constante.isFinite {
            throw ErreurHumalis.refus("constante d'objectif invalide dans « optimiser : » (ligne \(ligne)).")
        }
        constanteObj = constante
        for (col, coef) in termes {
            couts[col] += coef
        }
    }

    func ajouterContrainte(_ termes: [Int: Double], operateur: String, rhs: Double, ligne: Int) throws {
        if contraintes.count >= Self.maxRows {
            throw ErreurHumalis.refus("le modèle dépasse le plafond autorisé de \(Self.maxRows) contraintes (ligne \(ligne)).")
        }
        if !rhs.isFinite {
            throw ErreurHumalis.refus("borne de contrainte invalide dans « optimiser : » (ligne \(ligne)).")
        }
        let lb = (operateur == ">=" || operateur == "=") ? rhs : -Double.infinity
        let ub = (operateur == "<=" || operateur == "=") ? rhs : Double.infinity
        let tries = termes.filter { $0.value != 0 }.sorted { $0.key < $1.key }
        contraintes.append(OptimContrainteDescHumalis(
            indices: tries.map { Int32($0.key) },
            coeffs: tries.map { $0.value },
            basse: lb,
            haute: ub
        ))
    }

    fileprivate func preparer(delai: Double?) throws -> OptimModelePretHumalis {
        let d = delai ?? 30.0
        if !d.isFinite || d <= 0 {
            throw ErreurHumalis.refus("le délai d'optimisation doit être un nombre strictement positif (ligne \(ligne)).")
        }
        return OptimModelePretHumalis(
            sens: sens,
            constanteObj: constanteObj,
            couts: couts,
            variables: variables,
            contraintes: contraintes,
            formes: formes,
            delai: min(d, 60.0)
        )
    }
}

enum OptimHumalis {
    private static let tailleMaxFichier: Int = 10 * 1024 * 1024

    private static func normaliserValeur(_ v: Double, sorte: Int32) -> ValeurHumalis {
        if sorte == 2 { return .booleen(v >= 0.5) }
        if sorte == 1 { return .nombre(v.rounded()) }
        return .nombre(v == 0 ? 0 : v)
    }

    private static func executerModeleHighs(_ pret: OptimModelePretHumalis) throws -> ValeurHumalis {
        #if canImport(COptimHumalis)
        guard let m = ho_creer() else {
            throw ErreurHumalis.refus("impossible d'initialiser le moteur HiGHS.")
        }
        defer { ho_detruire(m) }
        ho_objectif(m, HOSens(rawValue: pret.sens), pret.constanteObj)
        for (i, v) in pret.variables.enumerated() {
            let col = ho_ajouter_variable(m, v.basse, v.haute, pret.couts[i], HOVarType(rawValue: UInt32(v.sorte)))
            if col < 0 {
                throw ErreurHumalis.refus("impossible d'ajouter une variable au modèle HiGHS.")
            }
        }
        for c in pret.contraintes {
            let ok: Int32 = c.indices.withUnsafeBufferPointer { idxBuf in
                c.coeffs.withUnsafeBufferPointer { coefBuf in
                    ho_ajouter_contrainte(m, Int32(c.indices.count), idxBuf.baseAddress, coefBuf.baseAddress, c.basse, c.haute)
                }
            }
            if ok != 0 {
                throw ErreurHumalis.refus("impossible d'ajouter une contrainte au modèle HiGHS.")
            }
        }
        var res = ho_resoudre(m, pret.delai, 1)
        defer { ho_liberer_resultat(&res) }
        if res.statut == HO_STATUT_ERREUR {
            let msg = withUnsafePointer(to: res.erreur) { ptr in
                ptr.withMemoryRebound(to: CChar.self, capacity: 512) { String(cString: $0) }
            }
            throw ErreurHumalis.refus(msg.isEmpty ? "échec de l'optimisation HiGHS." : msg)
        }
        let statut = String(cString: ho_libelle_statut(res.statut))
        let objectif: ValeurHumalis = res.a_objectif != 0 ? .nombre(res.objectif) : .rien
        var sol: [String: ValeurHumalis] = [:]
        if res.a_solution != 0, let vals = res.valeurs {
            for (nom, forme) in pret.formes {
                switch forme {
                case .scalaire(let col, let sorte):
                    sol[nom] = normaliserValeur(vals[col], sorte: sorte)
                case .unD(let cles, let cols, let sorte):
                    var d1: [String: ValeurHumalis] = [:]
                    for (k, cle) in cles.enumerated() {
                        d1[cle] = normaliserValeur(vals[cols[k]], sorte: sorte)
                    }
                    sol[nom] = .fiche(d1)
                case .deuxD(let cles1, let cles2, let cols, let sorte):
                    var d1: [String: ValeurHumalis] = [:]
                    for (i, c1) in cles1.enumerated() {
                        var d2: [String: ValeurHumalis] = [:]
                        for (j, c2) in cles2.enumerated() {
                            d2[c2] = normaliserValeur(vals[cols[i][j]], sorte: sorte)
                        }
                        d1[c1] = .fiche(d2)
                    }
                    sol[nom] = .fiche(d1)
                }
            }
        }
        return .fiche([
            "statut": .texte(statut),
            "objectif": objectif,
            "ecart": .nombre(res.ecart),
            "duree": .nombre(res.duree),
            "solution": res.a_solution != 0 ? .fiche(sol) : .rien,
        ])
        #else
        throw ErreurHumalis.refus("le paquet natif OptimHumalis (Highs.xcframework) n'est pas lié à cette cible.")
        #endif
    }

    @MainActor
    static func optimiser(
        sens: String,
        delai: Double? = nil,
        ligne: Int,
        construire: (OptimContexteHumalis) throws -> Void
    ) async throws -> ValeurHumalis {
        let ctx = OptimContexteHumalis(sens: sens, ligne: ligne)
        try construire(ctx)
        let pret = try ctx.preparer(delai: delai)
        return try await Task.detached(priority: .userInitiated) {
            try executerModeleHighs(pret)
        }.value
    }

    private static func validerCheminModele(_ chemin: String, ligne: Int) throws -> String {
        if chemin.isEmpty || chemin.contains("\0") {
            throw ErreurHumalis.refus("chemin de fichier modèle invalide (ligne \(ligne)).")
        }
        if chemin.hasPrefix("/") || chemin.hasPrefix("\\") || chemin.contains("://") {
            throw ErreurHumalis.refus("« resoudre fichier modele » n'accepte qu'un chemin relatif au projet (ligne \(ligne)).")
        }
        let segments = chemin.split(whereSeparator: { $0 == "/" || $0 == "\\" })
        if segments.contains("..") {
            throw ErreurHumalis.refus("« resoudre fichier modele » interdit de remonter hors du projet avec « .. » (ligne \(ligne)).")
        }
        let min = chemin.lowercased()
        if !min.hasSuffix(".lp") && !min.hasSuffix(".mps") {
            throw ErreurHumalis.refus("« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps (ligne \(ligne)).")
        }
        return chemin
    }

    static func resoudreFichierModele(_ chemin: String, delai: Double? = nil, ligne: Int) async throws -> ValeurHumalis {
        let propre = try validerCheminModele(chemin, ligne: ligne)
        let d = min(max(delai ?? 30.0, 0.001), 60.0)
        return try await Task.detached(priority: .userInitiated) {
            #if canImport(COptimHumalis)
            var cheminEffectif = propre
            if !FileManager.default.fileExists(atPath: cheminEffectif),
               let url = Bundle.main.resourceURL?.appendingPathComponent(propre),
               FileManager.default.fileExists(atPath: url.path) {
                cheminEffectif = url.path
            }
            var res = cheminEffectif.withCString { cPath in
                ho_resoudre_fichier_modele(cPath, d, tailleMaxFichier, 1)
            }
            defer { ho_liberer_resultat(&res) }
            if res.statut == HO_STATUT_ERREUR {
                let msg = withUnsafePointer(to: res.erreur) { ptr in
                    ptr.withMemoryRebound(to: CChar.self, capacity: 512) { String(cString: $0) }
                }
                throw ErreurHumalis.refus(msg.isEmpty ? "échec de la lecture du fichier modèle HiGHS." : msg)
            }
            let statut = String(cString: ho_libelle_statut(res.statut))
            var vars: [String: ValeurHumalis] = [:]
            if res.a_solution != 0, let vals = res.valeurs {
                for i in 0..<Int(res.nb_variables) {
                    let nom = (res.noms != nil && res.noms![i] != nil) ? String(cString: res.noms![i]!) : "x\(i)"
                    vars[nom] = .nombre(vals[i] == 0 ? 0 : vals[i])
                }
            }
            return .fiche([
                "statut": .texte(statut),
                "objectif": res.a_objectif != 0 ? .nombre(res.objectif) : .rien,
                "ecart": .nombre(res.ecart),
                "duree": .nombre(res.duree),
                "variables": res.a_solution != 0 ? .fiche(vars) : .rien,
            ])
            #else
            throw ErreurHumalis.refus("le paquet natif OptimHumalis (Highs.xcframework) n'est pas lié à cette cible.")
            #endif
        }.value
    }

    @MainActor
    static func affecter(
        sources: Any?,
        cibles: Any?,
        couts: Any?,
        capacites: Any? = nil,
        besoins: Any? = nil,
        maximiser: Bool = false,
        delai: Double? = nil,
        ligne: Int
    ) async throws -> ValeurHumalis {
        let srcs = OptimContexteHumalis.enListe(sources)
        let cibs = OptimContexteHumalis.enListe(cibles)
        let mat = OptimContexteHumalis.enListe(couts).map { OptimContexteHumalis.enListe($0).map { OptimContexteHumalis.enNombre($0) } }
        let caps = capacites == nil ? [] : OptimContexteHumalis.enListe(capacites).map { OptimContexteHumalis.enNombre($0) }
        let bes = besoins == nil ? [] : OptimContexteHumalis.enListe(besoins).map { OptimContexteHumalis.enNombre($0) }

        if srcs.isEmpty || cibs.isEmpty {
            return .fiche([
                "statut": .texte("impossible"),
                "cout_total": .rien,
                "coutTotal": .rien,
                "objectif": .rien,
                "duree": .nombre(0),
                "affectations": .liste([]),
            ])
        }
        let ctx = OptimContexteHumalis(sens: maximiser ? "maximiser" : "minimiser", ligne: ligne)
        try ctx.declarer("x", sorte: "booleen", liste1: srcs, liste2: cibs)
        var obj: [Int: Double] = [:]
        for i in 0..<srcs.count {
            for j in 0..<cibs.count {
                let c = (i < mat.count && j < mat[i].count) ? mat[i][j] : 0.0
                try ctx.terme(&obj, "x", coeff: c, rang1: i, rang2: j, ligne: ligne)
            }
        }
        try ctx.definirObjectif(obj, constante: 0)
        for i in 0..<srcs.count {
            var ligneT: [Int: Double] = [:]
            for j in 0..<cibs.count {
                try ctx.terme(&ligneT, "x", coeff: 1.0, rang1: i, rang2: j, ligne: ligne)
            }
            let cap = i < caps.count && caps[i].isFinite ? caps[i] : 1.0
            try ctx.ajouterContrainte(ligneT, operateur: "<=", rhs: cap, ligne: ligne)
        }
        for j in 0..<cibs.count {
            var colT: [Int: Double] = [:]
            for i in 0..<srcs.count {
                try ctx.terme(&colT, "x", coeff: 1.0, rang1: i, rang2: j, ligne: ligne)
            }
            let b = j < bes.count && bes[j].isFinite ? bes[j] : 1.0
            try ctx.ajouterContrainte(colT, operateur: "=", rhs: b, ligne: ligne)
        }
        let pret = try ctx.preparer(delai: delai)
        let res = try await Task.detached(priority: .userInitiated) {
            try executerModeleHighs(pret)
        }.value
        guard case .fiche(let map) = res else { return res }
        var affectations: [ValeurHumalis] = []
        if case .fiche(let sol) = map["solution"], case .fiche(let xMap) = sol["x"] {
            for (i, sItem) in srcs.enumerated() {
                let c1 = OptimContexteHumalis.cleDe(sItem, rang: i)
                if case .fiche(let row) = xMap[c1] {
                    for (j, tItem) in cibs.enumerated() {
                        let c2 = OptimContexteHumalis.cleDe(tItem, rang: j)
                        if case .booleen(true) = row[c2] {
                            let c = (i < mat.count && j < mat[i].count) ? mat[i][j] : 0.0
                            affectations.append(.fiche([
                                "source": .texte(c1),
                                "cible": .texte(c2),
                                "cout": .nombre(c),
                            ]))
                        }
                    }
                }
            }
        }
        return .fiche([
            "statut": map["statut"] ?? .texte("impossible"),
            "cout_total": map["objectif"] ?? .rien,
            "coutTotal": map["objectif"] ?? .rien,
            "objectif": map["objectif"] ?? .rien,
            "duree": map["duree"] ?? .nombre(0),
            "affectations": .liste(affectations),
        ])
    }
}
`;

// ─── Génération d'expressions Swift pour les opérations d'optimisation ───

export interface ContexteGenOptimSwift {
  expr: (v: Valeur, attendu?: TypeValeur) => { code: string; type: TypeValeur; opt: boolean };
  nombre: (v: Valeur) => string;
  texte: (v: Valeur) => string;
  souple: (v: Valeur) => string;
  avecLocales: <T>(noms: { nom: string; code: string; type: TypeValeur }[], f: () => T) => T;
}

const INCONNU: TypeValeur = { genre: 'inconnu' };
const NOMBRE: TypeValeur = { genre: 'nombre' };

let compteurSwiftOptim = 0;
const tmpSw = (p: string) => `_ho_${p}_${++compteurSwiftOptim}`;

function exprLinSwift(
  expr: ExprLineaireRI,
  echelle: string,
  termesVar: string,
  constVar: string,
  rangs: ReadonlyMap<string, string>,
  ctx: ContexteGenOptimSwift,
): string {
  switch (expr.genre) {
    case 'constante':
      return `${constVar} += (${echelle}) * (${ctx.nombre(expr.valeur)})`;
    case 'decision': {
      const idx1 = expr.index1 ? ctx.souple(expr.index1) : 'nil';
      const idx2 = expr.index2 ? ctx.souple(expr.index2) : 'nil';
      const r1 = expr.index1?.type === 'variable' ? (rangs.get(expr.index1.nom) ?? 'nil') : 'nil';
      const r2 = expr.index2?.type === 'variable' ? (rangs.get(expr.index2.nom) ?? 'nil') : 'nil';
      return `try _ctx.terme(&${termesVar}, ${chaineSwift(expr.nom)}, coeff: ${echelle}, idx1: ${idx1}, rang1: ${r1}, idx2: ${idx2}, rang2: ${r2}, ligne: ${expr.ligne})`;
    }
    case 'oppose':
      return exprLinSwift(expr.valeur, `-(${echelle})`, termesVar, constVar, rangs, ctx);
    case 'somme': {
      const g = exprLinSwift(expr.gauche, echelle, termesVar, constVar, rangs, ctx);
      const d = exprLinSwift(expr.droite, expr.operateur === '+' ? echelle : `-(${echelle})`, termesVar, constVar, rangs, ctx);
      return `${g}\n${d}`;
    }
    case 'echelle': {
      const f = tmpSw('f');
      const corps = exprLinSwift(expr.cible, f, termesVar, constVar, rangs, ctx);
      return `do { let ${f} = (${echelle}) * (${ctx.nombre(expr.facteur)}); if ${f} != 0 { ${corps} } }`;
    }
    case 'division': {
      const div = tmpSw('div');
      const f = tmpSw('f');
      const corps = exprLinSwift(expr.cible, f, termesVar, constVar, rangs, ctx);
      return `do { let ${div} = (${ctx.nombre(expr.diviseur)}); if ${div} == 0 { throw ErreurHumalis.refus("division par zéro dans « optimiser : » (ligne ${expr.ligne}).") }; let ${f} = (${echelle}) / ${div}; if ${f} != 0 { ${corps} } }`;
    }
    case 'sommeBoucle': {
      const vSw = nomSwift(expr.variable);
      if (expr.liste) {
        const lVar = tmpSw('l');
        const iVar = tmpSw('i');
        const listeCode = ctx.souple(expr.liste);
        const sousRangs = new Map(rangs);
        sousRangs.set(expr.variable, iVar);
        const corps = ctx.avecLocales([{ nom: expr.variable, code: vSw, type: INCONNU }], () =>
          exprLinSwift(expr.corps, echelle, termesVar, constVar, sousRangs, ctx),
        );
        return `do { let ${lVar} = OptimContexteHumalis.enListe(${listeCode}); for (${iVar}, ${vSw}) in ${lVar}.enumerated() { ${corps} } }`;
      }
      const deb = tmpSw('deb');
      const fin = tmpSw('fin');
      const debCode = ctx.nombre(expr.debut!);
      const finCode = ctx.nombre(expr.fin!);
      const sousRangs = new Map(rangs);
      sousRangs.delete(expr.variable);
      const corps = ctx.avecLocales([{ nom: expr.variable, code: `Double(${vSw})`, type: NOMBRE }], () =>
        exprLinSwift(expr.corps, echelle, termesVar, constVar, sousRangs, ctx),
      );
      return `do { let ${deb} = Int(${debCode}); let ${fin} = Int(${finCode}); if ${deb} <= ${fin} { for ${vSw} in ${deb}...${fin} { ${corps} } } }`;
    }
  }
}

function contrainteSwift(c: ContrainteOptimRI, rangs: ReadonlyMap<string, string>, ctx: ContexteGenOptimSwift): string {
  if (c.genre === 'boucle') {
    const vSw = nomSwift(c.variable);
    if (c.liste) {
      const lVar = tmpSw('cl');
      const iVar = tmpSw('ci');
      const listeCode = ctx.souple(c.liste);
      const sousRangs = new Map(rangs);
      sousRangs.set(c.variable, iVar);
      const corps = ctx.avecLocales([{ nom: c.variable, code: vSw, type: INCONNU }], () =>
        c.corps.map((s) => contrainteSwift(s, sousRangs, ctx)).join('\n'),
      );
      return `do { let ${lVar} = OptimContexteHumalis.enListe(${listeCode}); for (${iVar}, ${vSw}) in ${lVar}.enumerated() { ${corps} } }`;
    }
    const deb = tmpSw('cdeb');
    const fin = tmpSw('cfin');
    const debCode = ctx.nombre(c.debut!);
    const finCode = ctx.nombre(c.fin!);
    const sousRangs = new Map(rangs);
    sousRangs.delete(c.variable);
    const corps = ctx.avecLocales([{ nom: c.variable, code: `Double(${vSw})`, type: NOMBRE }], () =>
      c.corps.map((s) => contrainteSwift(s, sousRangs, ctx)).join('\n'),
    );
    return `do { let ${deb} = Int(${debCode}); let ${fin} = Int(${finCode}); if ${deb} <= ${fin} { for ${vSw} in ${deb}...${fin} { ${corps} } } }`;
  }
  if (c.genre !== 'lineaire') {
    return `throw ErreurHumalis.refus("cette contrainte combinatoire OR-Tools n'est pas disponible sur Apple (ligne ${c.ligne}).")`;
  }
  const tVar = tmpSw('t');
  const kVar = tmpSw('k');
  const g = exprLinSwift(c.gauche, '1.0', tVar, kVar, rangs, ctx);
  const d = exprLinSwift(c.droite, '-1.0', tVar, kVar, rangs, ctx);
  return `do { var ${tVar}: [Int: Double] = [:]; var ${kVar}: Double = 0.0; ${g}; ${d}; try _ctx.ajouterContrainte(${tVar}, operateur: ${chaineSwift(c.operateur)}, rhs: -${kVar}, ligne: ${c.ligne}) }`;
}

export function optimiserSwift(v: ValeurOptimRI, ctx: ContexteGenOptimSwift): string {
  const lignes: string[] = [];
  for (const d of v.decisions) {
    const l1 = d.index1 ? ctx.souple(d.index1.liste) : 'nil';
    const l2 = d.index2 ? ctx.souple(d.index2.liste) : 'nil';
    const locales: { nom: string; code: string; type: TypeValeur }[] = [];
    if (d.index1) locales.push({ nom: d.index1.variable, code: '_i1', type: INCONNU });
    if (d.index2) locales.push({ nom: d.index2.variable, code: '_i2', type: INCONNU });
    const minFn = d.min ? `{ (_i1, _i2) in ${ctx.avecLocales(locales, () => ctx.nombre(d.min!))} }` : 'nil';
    const maxFn = d.max ? `{ (_i1, _i2) in ${ctx.avecLocales(locales, () => ctx.nombre(d.max!))} }` : 'nil';
    lignes.push(`try _ctx.declarer(${chaineSwift(d.nom)}, sorte: ${chaineSwift(d.sorte)}, liste1: ${l1}, liste2: ${l2}, min: ${minFn}, max: ${maxFn})`);
  }
  if (v.objectif) {
    const tVar = tmpSw('ot');
    const kVar = tmpSw('ok');
    const corps = exprLinSwift(v.objectif.expression, '1.0', tVar, kVar, new Map(), ctx);
    lignes.push(`do { var ${tVar}: [Int: Double] = [:]; var ${kVar}: Double = 0.0; ${corps}; try _ctx.definirObjectif(${tVar}, constante: ${kVar}) }`);
  }
  for (const c of v.contraintes) {
    lignes.push(contrainteSwift(c, new Map(), ctx));
  }
  const sens = v.objectif ? v.objectif.sens : 'aucun';
  const delai = v.delai ? ctx.nombre(v.delai) : 'nil';
  return `await OptimHumalis.optimiser(sens: ${chaineSwift(sens)}, delai: ${delai}, ligne: ${v.ligne}) { _ctx in ${lignes.join('; ')} }`;
}

export function fichierModeleSwift(v: ValeurFichierModeleRI, ctx: ContexteGenOptimSwift): string {
  const delai = v.delai ? ctx.nombre(v.delai) : 'nil';
  return `await OptimHumalis.resoudreFichierModele(${chaineSwift(v.chemin)}, delai: ${delai}, ligne: ${v.ligne})`;
}

export function affecterSwift(v: ValeurAffecterRI, ctx: ContexteGenOptimSwift): string {
  const cout = v.cout ? ctx.souple(v.cout) : 'nil';
  const delai = v.delai ? ctx.nombre(v.delai) : 'nil';
  return `await OptimHumalis.affecter(sources: ${ctx.souple(v.sources)}, cibles: ${ctx.souple(v.cibles)}, couts: ${cout}, capacites: nil, besoins: nil, maximiser: ${v.objectif === 'maximiser' ? 'true' : 'false'}, delai: ${delai}, ligne: ${v.ligne})`;
}
