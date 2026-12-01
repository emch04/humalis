/**
 * La carte graphique sur iPhone, iPad et Mac (plan 2026-12-01-jeux-et-gpu) : `Humalis/CarteGraphique.swift`
 * compile les noyaux Metal (écrits par src/cibles/commun/gpu.ts) à l'exécution, une fois chacun, et les
 * lance en précision simple. Metal est présent sur chaque appareil que vise l'application (iOS 17, macOS 14).
 */
import { GROUPE, PARTIELLES, noyauProduitMatrices, noyauSomme } from '../commun/gpu.js';

export const CARTE_SWIFT = String.raw`// Produit par Humalis : le calcul sur la carte graphique (Metal), en précision simple.
import Foundation
import Metal

/// Une erreur de la carte graphique, dite en français.
struct ErreurCarteGraphiqueHumalis: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

@MainActor enum CarteGraphiqueHumalis {
    static let appareil = MTLCreateSystemDefaultDevice()
    static let file = appareil?.makeCommandQueue()
    static var pipelines: [String: MTLComputePipelineState] = [:]

    static func simple(_ l: [Double]) -> [Float] { l.map { Float($0) } }
    static func simple(_ l: [Int]) -> [Float] { l.map { Float($0) } }
    static func simple(_ l: [ValeurHumalis]) -> [Float] { l.map { Float($0.enNombre) } }
    static func simple(_ l: ValeurHumalis) -> [Float] { l.enListe.map { Float($0.enNombre) } }
    static func doubles(_ l: [Float]) -> [Double] { l.map { Double($0) } }
    static func valeurs(_ l: [Float]) -> [ValeurHumalis] { l.map { .nombre(Double($0)) } }

    private static func pipeline(_ source: String) throws -> MTLComputePipelineState {
        if let deja = pipelines[source] { return deja }
        guard let appareil else { throw ErreurCarteGraphiqueHumalis(message: "cet appareil n'a pas de carte graphique Metal.") }
        let bibliotheque = try appareil.makeLibrary(source: source, options: nil)
        guard let fonction = bibliotheque.makeFunction(name: "principal") else { throw ErreurCarteGraphiqueHumalis(message: "le noyau de la carte graphique n'a pas de point d'entrée.") }
        let lu = try appareil.makeComputePipelineState(function: fonction)
        pipelines[source] = lu
        return lu
    }

    /// Le noyau sur la carte : « p », puis une liste par tampon ; rend les listes après le calcul.
    static func noyau(_ source: String, _ p: [Float], _ listes: [[Float]], tours: Int) async throws -> [[Float]] {
        guard let appareil, let file else { throw ErreurCarteGraphiqueHumalis(message: "cet appareil n'a pas de carte graphique Metal.") }
        let etat = try pipeline(source)
        let tampon = { (l: [Float]) -> MTLBuffer? in
            l.isEmpty ? appareil.makeBuffer(length: 16, options: .storageModeShared) : appareil.makeBuffer(bytes: l, length: l.count * MemoryLayout<Float>.stride, options: .storageModeShared)
        }
        let tampons = ([p] + listes).map(tampon)
        guard tampons.allSatisfy({ $0 != nil }), let commandes = file.makeCommandBuffer(), let codeur = commandes.makeComputeCommandEncoder() else {
            throw ErreurCarteGraphiqueHumalis(message: "la carte graphique n'a pas pu préparer le calcul.")
        }
        codeur.setComputePipelineState(etat)
        for (k, t) in tampons.enumerated() { codeur.setBuffer(t, offset: 0, index: k) }
        if tours > 0 {
            let largeur = min(etat.maxTotalThreadsPerThreadgroup, ${GROUPE})
            codeur.dispatchThreadgroups(MTLSize(width: (tours + largeur - 1) / largeur, height: 1, depth: 1), threadsPerThreadgroup: MTLSize(width: largeur, height: 1, depth: 1))
        }
        codeur.endEncoding()
        await withCheckedContinuation { (suite: CheckedContinuation<Void, Never>) in
            commandes.addCompletedHandler { _ in suite.resume() }
            commandes.commit()
        }
        if let erreur = commandes.error { throw ErreurCarteGraphiqueHumalis(message: "la carte graphique a échoué : \(erreur.localizedDescription)") }
        return listes.indices.map { k in
            let n = listes[k].count
            guard n > 0, let t = tampons[k + 1] else { return [] }
            return Array(UnsafeBufferPointer(start: t.contents().assumingMemoryBound(to: Float.self), count: n))
        }
    }

    private static let sourceSomme = ${JSON.stringify(noyauSomme('msl').code)}
    private static let sourceProduit = ${JSON.stringify(noyauProduitMatrices('msl').code)}

    /// « somme de l sur la carte graphique » : ${PARTIELLES} sommes partielles, puis leur somme dans l'ordre.
    static func somme(_ liste: [Float]) async throws -> Double {
        let partielles = try await noyau(sourceSomme, [Float(liste.count)], [liste, [Float](repeating: 0, count: ${PARTIELLES})], tours: ${PARTIELLES})[1]
        var s: Float = 0
        for x in partielles { s += x }
        return Double(s)
    }

    /// « m fois n sur la carte graphique ».
    static func produit(_ m: [[Double]], _ n: [[Double]]) async throws -> [[Double]] {
        guard let premiere = m.first, !premiere.isEmpty, m.allSatisfy({ $0.count == premiere.count }), let ligneN = n.first, !ligneN.isEmpty, n.allSatisfy({ $0.count == ligneN.count }) else {
            throw ErreurCarteGraphiqueHumalis(message: "« m fois n sur la carte graphique » : une matrice est une liste de lignes de nombres, toutes de même longueur.")
        }
        guard premiere.count == n.count else {
            throw ErreurCarteGraphiqueHumalis(message: "« a fois b » : la première matrice a \(premiere.count) colonne\(premiere.count > 1 ? "s" : ""), la seconde \(n.count) ligne\(n.count > 1 ? "s" : "") ; il en faut autant.")
        }
        let lignes = m.count, colonnes = ligneN.count
        let r = try await noyau(sourceProduit, [Float(lignes), Float(colonnes), Float(n.count)], [simple(m.flatMap { $0 }), simple(n.flatMap { $0 }), [Float](repeating: 0, count: lignes * colonnes)], tours: lignes * colonnes)[2]
        return (0..<lignes).map { l in (0..<colonnes).map { c in Double(r[l * colonnes + c]) } }
    }

    /// « transformer l avec f sur la carte graphique ».
    static func transformer(_ liste: [Float], _ source: String) async throws -> [Double] {
        let n = Float(liste.count)
        return doubles(try await noyau(source, [1, n, n, n], [liste, [Float](repeating: 0, count: liste.count)], tours: liste.count)[1])
    }
}
`;
