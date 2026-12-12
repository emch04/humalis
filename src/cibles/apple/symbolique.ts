/**
 * Calcul symbolique exact (Zone 7, étape Y6) sur Apple (iOS / iPadOS / macOS) :
 * - SymEngine 0.15.0 (`boostmp`, zéro LGPL) + notre enveloppe C++ MIT empaquetés dans
 *   `HumalisSymbolique.xcframework` (dans le paquet Swift local `SymboliqueHumalis`).
 * - `Humalis/Symbolique.swift` exécute chaque calcul symbolique dans
 *   `Task.detached(priority: .userInitiated)` afin de ne jamais bloquer `@MainActor` (SwiftUI).
 */
import type { NoeudSymboliqueRI, ValeurSymboliqueRI } from '../../ri/symbolique.js';
import type { TypeValeur, Valeur } from '../../ri/types.js';
import { EMPREINTE_SYMENGINE, VERSION_SYMENGINE } from '../commun/symbolique-natif.js';
import { ERREUR_EVALUATION_BRUTE, ERREUR_EVALUATION_REELLE } from '../commun/symbolique-meta.js';
import { chaineSwift } from './noms.js';
import { VERSION_IOS, VERSION_MACOS } from './xcode.js';

/** Le dossier du paquet Swift local, à côté des sources de l'application. */
export const PAQUET_SYMBOLIQUE_APPLE = 'SymboliqueHumalis';

/** Les fichiers du paquet Swift local `SymboliqueHumalis` autour de `HumalisSymbolique.xcframework`. */
export function paquetSymboliqueApple(avecFramework = true): Map<string, string> {
  const packageSwift = `// swift-tools-version:5.9
// Produit par Humalis : SymEngine ${VERSION_SYMENGINE} (boostmp, MIT, zéro LGPL, SHA-256 ${EMPREINTE_SYMENGINE}).
import PackageDescription

let package = Package(
    name: "${PAQUET_SYMBOLIQUE_APPLE}",
    platforms: [.iOS(.v${VERSION_IOS.split('.')[0]}), .macOS(.v${VERSION_MACOS.split('.')[0]})],
    products: [.library(name: "${PAQUET_SYMBOLIQUE_APPLE}", targets: ["CSymboliqueHumalis"])],
    targets: [${avecFramework ? `
        .binaryTarget(name: "HumalisSymbolique", path: "HumalisSymbolique.xcframework"),` : ''}
        .target(
            name: "CSymboliqueHumalis",
            dependencies: [${avecFramework ? '"HumalisSymbolique"' : ''}],
            path: "Sources/CSymboliqueHumalis",
            publicHeadersPath: "include",
            linkerSettings: [.linkedLibrary("c++")]
        ),
    ]
)
`;
  const shimH = `/* Produit par Humalis : passerelle C++ vers HumalisSymbolique.xcframework. */
#ifndef CSYMBOLIQUE_HUMALIS_SHIM_H
#define CSYMBOLIQUE_HUMALIS_SHIM_H
#if __has_include(<humalis-symbolique.h>)
#include <humalis-symbolique.h>
#endif
#endif
`;
  const shimC = `/* Produit par Humalis : ancre de liaison libc++ pour HumalisSymbolique.xcframework. */
int humalis_symbolique_apple_ancre(void) { return 1; }
`;
  return new Map([
    [`${PAQUET_SYMBOLIQUE_APPLE}/Package.swift`, packageSwift],
    [`${PAQUET_SYMBOLIQUE_APPLE}/Sources/CSymboliqueHumalis/include/csymbolique-shim.h`, shimH],
    [`${PAQUET_SYMBOLIQUE_APPLE}/Sources/CSymboliqueHumalis/shim.c`, shimC],
  ]);
}

/** `Humalis/Symbolique.swift` : façade Swift asynchrone (`Task.detached`) au-dessus de `HumalisSymbolique`. */
export const SYMBOLIQUE_SWIFT = String.raw`// Produit par Humalis : calcul symbolique exact sur Apple (SymEngine ${VERSION_SYMENGINE} boostmp, HumalisSymbolique.xcframework).
import Foundation
#if canImport(HumalisSymbolique)
import HumalisSymbolique
#endif

private enum SymArgHumalis: Sendable {
    case formule(String)
    case symbole(String)
    case decimal(String)
    case nombre(Double)
    case constante(Int32)
}

enum SymboliqueHumalis {
    private static let delaiDefautMs: Int32 = 5_000

    private static func convertirArg(_ v: Any?, ligne: Int) throws -> SymArgHumalis {
        if let s = v as? String { return .formule(s) }
        if let d = v as? Double {
            if d.isNaN { throw ErreurHumalis.refus("un nombre NaN ne peut pas entrer dans une formule (ligne \(ligne)).") }
            return .nombre(d)
        }
        if let i = v as? Int { return .nombre(Double(i)) }
        if let vh = v as? ValeurHumalis {
            switch vh {
            case .texte(let s): return .formule(s)
            case .nombre(let d):
                if d.isNaN { throw ErreurHumalis.refus("un nombre NaN ne peut pas entrer dans une formule (ligne \(ligne)).") }
                return .nombre(d)
            default:
                break
            }
        }
        throw ErreurHumalis.refus("une formule attend un symbole, une formule ou un nombre (ligne \(ligne)).")
    }

    private static func convertirListe(_ v: Any?) -> [Any] {
        if let arr = v as? [ValeurHumalis] { return arr }
        if let arr = v as? [Any] { return arr }
        if let vh = v as? ValeurHumalis, case .liste(let items) = vh { return items }
        return []
    }

    #if canImport(HumalisSymbolique)
    private static func derniereErreur(_ ligne: Int) -> ErreurHumalis {
        let message = hs_derniere_erreur().map { String(cString: $0) } ?? ""
        let brut = message == ${JSON.stringify(ERREUR_EVALUATION_BRUTE)} ? ${JSON.stringify(ERREUR_EVALUATION_REELLE)} : message
        return ErreurHumalis.refus((brut.isEmpty ? "erreur de calcul symbolique." : brut) + " (ligne \(ligne))")
    }

    private static func enTexte(_ ptr: OpaquePointer, ligne: Int) throws -> String {
        guard let cstr = hs_en_texte(ptr) else { throw derniereErreur(ligne) }
        defer { hs_liberer_texte(cstr) }
        return String(cString: cstr)
    }

    private static func reconstruire(_ arg: SymArgHumalis, dans alloues: inout [OpaquePointer], ligne: Int) throws -> OpaquePointer {
        // L'interface de SymEngine est en C : un texte s'y arrête au premier caractère nul.
        if case .formule(let txt) = arg, txt.utf8.contains(0) { throw ErreurHumalis.refus("la formule contient un caractère nul (U+0000) : elle est refusée, seul son début serait lu (ligne \(ligne))") }
        let p: OpaquePointer?
        switch arg {
        case .symbole(let nom):
            p = nom.withCString { hs_symbole($0) }
        case .formule(let txt):
            p = txt.withCString { hs_lire_formule($0) }
        case .decimal(let dec):
            p = dec.withCString { hs_decimal_texte($0) }
        case .nombre(let d):
            p = hs_nombre_double(d)
        case .constante(let code):
            p = hs_constante(code)
        }
        guard let ptr = p else { throw derniereErreur(ligne) }
        alloues.append(ptr)
        return ptr
    }

    private static func libererTous(_ alloues: [OpaquePointer]) {
        for ptr in alloues.reversed() { hs_liberer(ptr) }
    }
    #endif

    private static func executerTexte(_ ligne: Int, bloc: @Sendable @escaping () throws -> String) async throws -> ValeurHumalis {
        let s = try await Task.detached(priority: .userInitiated) { try bloc() }.value
        return .texte(s)
    }

    static func symbole(_ nom: String, ligne: Int) async throws -> ValeurHumalis {
        try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let p = try reconstruire(.symbole(nom), dans: &alloues, ligne: ligne)
            return try enTexte(p, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis (HumalisSymbolique.xcframework) n'est pas lié.")
            #endif
        }
    }

    static func constante(_ genre: String, ligne: Int) async throws -> ValeurHumalis {
        let code: Int32 = genre == "pi" ? 1 : (genre == "e" ? 2 : (genre == "infini" ? 3 : 4))
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let p = try reconstruire(.constante(code), dans: &alloues, ligne: ligne)
            return try enTexte(p, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func decimal(_ ecriture: String, ligne: Int) async throws -> ValeurHumalis {
        try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let p = try reconstruire(.decimal(ecriture), dans: &alloues, ligne: ligne)
            return try enTexte(p, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func depuisValeur(_ v: Any?, ligne: Int) async throws -> ValeurHumalis {
        let arg = try convertirArg(v, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let p = try reconstruire(arg, dans: &alloues, ligne: ligne)
            return try enTexte(p, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func oppose(_ v: Any?, ligne: Int) async throws -> ValeurHumalis {
        let a = try convertirArg(v, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pa = try reconstruire(a, dans: &alloues, ligne: ligne)
            guard let r = hs_oppose(pa) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func binaire(_ op: String, _ g: Any?, _ d: Any?, ligne: Int) async throws -> ValeurHumalis {
        let ag = try convertirArg(g, ligne: ligne)
        let ad = try convertirArg(d, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pg = try reconstruire(ag, dans: &alloues, ligne: ligne)
            let pd = try reconstruire(ad, dans: &alloues, ligne: ligne)
            let res: OpaquePointer?
            switch op {
            case "+": res = hs_ajouter(pg, pd)
            case "-": res = hs_soustraire(pg, pd)
            case "*": res = hs_multiplier(pg, pd)
            case "/": res = hs_diviser(pg, pd)
            case "^": res = hs_puissance(pg, pd)
            default: res = nil
            }
            guard let r = res else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func unaire(_ fn: String, _ v: Any?, ligne: Int) async throws -> ValeurHumalis {
        let a = try convertirArg(v, ligne: ligne)
        let code: Int32 = ["sin": 1, "cos": 2, "tan": 3, "exp": 4, "ln": 5, "sqrt": 6, "abs": 7][fn] ?? 0
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pa = try reconstruire(a, dans: &alloues, ligne: ligne)
            guard let r = hs_fonction_unaire(code, pa) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func lireFormule(_ texte: String, ligne: Int) async throws -> ValeurHumalis {
        try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let p = try reconstruire(.formule(texte), dans: &alloues, ligne: ligne)
            return try enTexte(p, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func enLatex(_ f: Any?, ligne: Int) async throws -> String {
        let af = try convertirArg(f, ligne: ligne)
        return try await Task.detached(priority: .userInitiated) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            guard let cstr = hs_en_latex(pf) else { throw derniereErreur(ligne) }
            defer { hs_liberer_texte(cstr) }
            return String(cString: cstr)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }.value
    }

    static func derivee(_ f: Any?, _ variable: Any?, _ ordre: Double, ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        let av = try convertirArg(variable, ligne: ligne)
        if !ordre.isFinite || ordre.rounded() != ordre || ordre < 1 || ordre > 20 {
            throw ErreurHumalis.refus("l'ordre d'une dérivée doit être un entier entre 1 et 20 (ligne \(ligne)).")
        }
        let n = Int32(ordre)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            let pv = try reconstruire(av, dans: &alloues, ligne: ligne)
            guard let r = hs_derivee(pf, pv, n) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func gradient(_ f: Any?, _ variables: Any?, ligne: Int) async throws -> [ValeurHumalis] {
        let af = try convertirArg(f, ligne: ligne)
        let vars = try convertirListe(variables).map { try convertirArg($0, ligne: ligne) }
        return try await Task.detached(priority: .userInitiated) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            var sortie: [ValeurHumalis] = []
            for v in vars {
                let pv = try reconstruire(v, dans: &alloues, ligne: ligne)
                guard let r = hs_derivee(pf, pv, 1) else { throw derniereErreur(ligne) }
                alloues.append(r)
                sortie.append(.texte(try enTexte(r, ligne: ligne)))
            }
            return sortie
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }.value
    }

    static func developper(_ f: Any?, ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            guard let r = hs_developper(pf) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func simplifier(_ f: Any?, ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            guard let r = hs_simplifier(pf) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func factoriser(_ f: Any?, ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            guard let r = hs_factoriser(pf) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func substituer(_ f: Any?, _ paires: [(Any?, Any?)], ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        let ps = try paires.map { (try convertirArg($0.0, ligne: ligne), try convertirArg($0.1, ligne: ligne)) }
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            var anc: [OpaquePointer?] = []
            var nouv: [OpaquePointer?] = []
            for (c, v) in ps {
                anc.append(try reconstruire(c, dans: &alloues, ligne: ligne))
                nouv.append(try reconstruire(v, dans: &alloues, ligne: ligne))
            }
            guard let r = hs_substituer(pf, Int32(ps.count), anc, nouv) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    private static func evaluerSynchrone(_ af: SymArgHumalis, _ ps: [(SymArgHumalis, SymArgHumalis)], ligne: Int) throws -> Double {
        #if canImport(HumalisSymbolique)
        hs_fixer_delai_ms(delaiDefautMs)
        var alloues: [OpaquePointer] = []
        defer { libererTous(alloues) }
        let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
        var anc: [OpaquePointer?] = []
        var nouv: [OpaquePointer?] = []
        for (c, v) in ps {
            anc.append(try reconstruire(c, dans: &alloues, ligne: ligne))
            nouv.append(try reconstruire(v, dans: &alloues, ligne: ligne))
        }
        var out: Double = 0
        if hs_evaluer(pf, Int32(ps.count), anc, nouv, &out) == 0 {
            throw derniereErreur(ligne)
        }
        return out == 0 ? 0 : out
        #else
        throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
        #endif
    }

    static func evaluer(_ f: Any?, _ paires: [(Any?, Any?)], ligne: Int) async throws -> Double {
        let af = try convertirArg(f, ligne: ligne)
        let ps = try paires.map { (try convertirArg($0.0, ligne: ligne), try convertirArg($0.1, ligne: ligne)) }
        return try await Task.detached(priority: .userInitiated) {
            try evaluerSynchrone(af, ps, ligne: ligne)
        }.value
    }

    static func valeurNumerique(_ f: Any?, ligne: Int) async throws -> Double {
        let af = try convertirArg(f, ligne: ligne)
        return try await Task.detached(priority: .userInitiated) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            var out: Double = 0
            if hs_valeur_numerique(pf, &out) == 0 { throw derniereErreur(ligne) }
            return out == 0 ? 0 : out
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }.value
    }

    static func equivalente(_ g: Any?, _ d: Any?, ligne: Int) async throws -> Bool {
        let ag = try convertirArg(g, ligne: ligne)
        let ad = try convertirArg(d, ligne: ligne)
        return try await Task.detached(priority: .userInitiated) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pg = try reconstruire(ag, dans: &alloues, ligne: ligne)
            let pd = try reconstruire(ad, dans: &alloues, ligne: ligne)
            let r = hs_est_equivalente(pg, pd)
            if r < 0 { throw derniereErreur(ligne) }
            return r == 1
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }.value
    }

    static func enFonction(_ variables: [Any?], _ f: Any?, ligne: Int) async throws -> FonctionHumalis {
        let af = try convertirArg(f, ligne: ligne)
        let avs = try variables.map { try convertirArg($0, ligne: ligne) }
        let (texteFormule, nomsVars) = try await Task.detached(priority: .userInitiated) { () -> (String, [String]) in
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            var ptrs: [OpaquePointer?] = []
            var noms: [String] = []
            for v in avs {
                let pv = try reconstruire(v, dans: &alloues, ligne: ligne)
                ptrs.append(pv)
                noms.append(try enTexte(pv, ligne: ligne))
            }
            if hs_verifier_parametres(pf, Int32(ptrs.count), ptrs) == 0 {
                throw derniereErreur(ligne)
            }
            return (try enTexte(pf, ligne: ligne), noms)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }.value
        return FonctionHumalis(nombre: nomsVars.count) { recues in
            var ps: [(SymArgHumalis, SymArgHumalis)] = []
            for (idx, nom) in nomsVars.enumerated() {
                let val = recues[idx]
                let num: Double
                switch val {
                case .nombre(let d): num = d
                default: throw ErreurHumalis.refus("un argument numérique fini est attendu (ligne \(ligne)).")
                }
                ps.append((.symbole(nom), .nombre(num)))
            }
            let r = try evaluerSynchrone(.formule(texteFormule), ps, ligne: ligne)
            return .nombre(r)
        }
    }

    static func resoudreEquation(_ g: Any?, _ d: Any?, _ variable: Any?, complexes: Bool, ligne: Int) async throws -> [ValeurHumalis] {
        let ag = try convertirArg(g, ligne: ligne)
        let ad = try convertirArg(d, ligne: ligne)
        let av = try convertirArg(variable, ligne: ligne)
        return try await Task.detached(priority: .userInitiated) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pg = try reconstruire(ag, dans: &alloues, ligne: ligne)
            let pd = try reconstruire(ad, dans: &alloues, ligne: ligne)
            let pv = try reconstruire(av, dans: &alloues, ligne: ligne)
            var racines: UnsafeMutablePointer<OpaquePointer?>? = nil
            var nb: Int32 = 0
            if hs_resoudre_equation(pg, pd, pv, complexes ? 1 : 0, &racines, &nb) == 0 {
                throw derniereErreur(ligne)
            }
            defer { hs_liberer_liste(racines, nb) }
            var sortie: [ValeurHumalis] = []
            if let tab = racines, nb > 0 {
                for i in 0..<Int(nb) {
                    if let p = tab[i] {
                        sortie.append(.texte(try enTexte(p, ligne: ligne)))
                    }
                }
            }
            return sortie
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }.value
    }

    static func resoudreEquations(_ equations: [(Any?, Any?)], _ variables: Any?, ligne: Int) async throws -> ValeurHumalis {
        let eqs = try equations.map { (try convertirArg($0.0, ligne: ligne), try convertirArg($0.1, ligne: ligne)) }
        let vars = try convertirListe(variables).map { try convertirArg($0, ligne: ligne) }
        return try await Task.detached(priority: .userInitiated) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            var gs: [OpaquePointer?] = []
            var ds: [OpaquePointer?] = []
            for (g, d) in eqs {
                gs.append(try reconstruire(g, dans: &alloues, ligne: ligne))
                ds.append(try reconstruire(d, dans: &alloues, ligne: ligne))
            }
            var vs: [OpaquePointer?] = []
            var noms: [String] = []
            for v in vars {
                let pv = try reconstruire(v, dans: &alloues, ligne: ligne)
                vs.append(pv)
                noms.append(try enTexte(pv, ligne: ligne))
            }
            var vals: UnsafeMutablePointer<OpaquePointer?>? = nil
            var statut: Int32 = 0
            if hs_resoudre_systeme(Int32(gs.count), gs, ds, Int32(vs.count), vs, &vals, &statut) == 0 {
                throw derniereErreur(ligne)
            }
            defer { hs_liberer_liste(vals, Int32(vs.count)) }
            if statut == 0 { return .rien }
            var dico: [String: ValeurHumalis] = [:]
            if let tab = vals {
                for i in 0..<vs.count {
                    if let p = tab[i] {
                        dico[noms[i]] = .texte(try enTexte(p, ligne: ligne))
                    }
                }
            }
            return .fiche(dico)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }.value
    }

    static func primitive(_ f: Any?, _ variable: Any?, ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        let av = try convertirArg(variable, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            let pv = try reconstruire(av, dans: &alloues, ligne: ligne)
            guard let r = hs_primitive(pf, pv) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func integrale(_ f: Any?, _ variable: Any?, _ debut: Any?, _ fin: Any?, ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        let av = try convertirArg(variable, ligne: ligne)
        let ad = try convertirArg(debut, ligne: ligne)
        let afi = try convertirArg(fin, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            let pv = try reconstruire(av, dans: &alloues, ligne: ligne)
            let pd = try reconstruire(ad, dans: &alloues, ligne: ligne)
            let pfi = try reconstruire(afi, dans: &alloues, ligne: ligne)
            guard let r = hs_integrale(pf, pv, pd, pfi) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func serie(_ f: Any?, _ variable: Any?, _ centre: Any?, _ ordre: Double, ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        let av = try convertirArg(variable, ligne: ligne)
        let ac = try convertirArg(centre, ligne: ligne)
        if !ordre.isFinite || ordre.rounded() != ordre || ordre < 0 || ordre > 30 {
            throw ErreurHumalis.refus("l'ordre d'une série de Taylor doit être un entier entre 0 et 30 (ligne \(ligne)).")
        }
        let n = Int32(ordre)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            let pv = try reconstruire(av, dans: &alloues, ligne: ligne)
            let pc = try reconstruire(ac, dans: &alloues, ligne: ligne)
            guard let r = hs_serie(pf, pv, pc, n) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }

    static func limite(_ f: Any?, _ variable: Any?, _ cible: Any?, _ cote: Int32, ligne: Int) async throws -> ValeurHumalis {
        let af = try convertirArg(f, ligne: ligne)
        let av = try convertirArg(variable, ligne: ligne)
        let ac = try convertirArg(cible, ligne: ligne)
        return try await executerTexte(ligne) {
            #if canImport(HumalisSymbolique)
            hs_fixer_delai_ms(delaiDefautMs)
            var alloues: [OpaquePointer] = []
            defer { libererTous(alloues) }
            let pf = try reconstruire(af, dans: &alloues, ligne: ligne)
            let pv = try reconstruire(av, dans: &alloues, ligne: ligne)
            let pc = try reconstruire(ac, dans: &alloues, ligne: ligne)
            guard let r = hs_limite(pf, pv, pc, cote) else { throw derniereErreur(ligne) }
            alloues.append(r)
            return try enTexte(r, ligne: ligne)
            #else
            throw ErreurHumalis.refus("le paquet natif SymboliqueHumalis n'est pas lié.")
            #endif
        }
    }
}
`;

export interface ContexteGenSymboliqueSwift {
  nombre: (v: Valeur) => string;
  texte: (v: Valeur) => string;
  souple: (v: Valeur) => string;
  leve: (code: string) => string;
}

const FORMULE: TypeValeur = { genre: 'formule' };
const TEXTE: TypeValeur = { genre: 'texte' };
const NOMBRE: TypeValeur = { genre: 'nombre' };
const BOOLEEN: TypeValeur = { genre: 'booleen' };
const INCONNU: TypeValeur = { genre: 'inconnu' };

export function symboliqueSwift(
  valeur: ValeurSymboliqueRI,
  ctx: ContexteGenSymboliqueSwift,
): { code: string; type: TypeValeur; opt: boolean } {
  const n: NoeudSymboliqueRI = valeur.noeud;
  const appel = (code: string, type: TypeValeur) => ({ code: ctx.leve(`await ${code}`), type, opt: false });
  switch (n.genre) {
    case 'symbole':
      return appel(`SymboliqueHumalis.symbole(${chaineSwift(n.nom)}, ligne: ${n.ligne})`, FORMULE);
    case 'constante':
      return appel(`SymboliqueHumalis.constante(${chaineSwift(n.constante)}, ligne: ${n.ligne})`, FORMULE);
    case 'decimalExact':
      return appel(`SymboliqueHumalis.decimal(${chaineSwift(n.ecriture)}, ligne: ${n.ligne})`, FORMULE);
    case 'depuisNombre':
      return appel(`SymboliqueHumalis.depuisValeur(${ctx.souple(n.valeur)}, ligne: ${n.ligne})`, FORMULE);
    case 'oppose':
      return appel(`SymboliqueHumalis.oppose(${ctx.souple(n.valeur)}, ligne: ${n.ligne})`, FORMULE);
    case 'binaire':
      return appel(`SymboliqueHumalis.binaire(${chaineSwift(n.operateur)}, ${ctx.souple(n.gauche)}, ${ctx.souple(n.droite)}, ligne: ${n.ligne})`, FORMULE);
    case 'unaire':
      return appel(`SymboliqueHumalis.unaire(${chaineSwift(n.fonction)}, ${ctx.souple(n.valeur)}, ligne: ${n.ligne})`, FORMULE);
    case 'lireFormule':
      return appel(`SymboliqueHumalis.lireFormule(${ctx.texte(n.texte)}, ligne: ${n.ligne})`, FORMULE);
    case 'enLatex':
      return appel(`SymboliqueHumalis.enLatex(${ctx.souple(n.formule)}, ligne: ${n.ligne})`, TEXTE);
    case 'enFonction': {
      const vars = n.variables.map((v) => ctx.souple(v)).join(', ');
      return appel(
        `SymboliqueHumalis.enFonction([${vars}], ${ctx.souple(n.formule)}, ligne: ${n.ligne})`,
        { genre: 'fonction', parametres: n.variables.map(() => NOMBRE), retour: NOMBRE },
      );
    }
    case 'derivee':
      return appel(`SymboliqueHumalis.derivee(${ctx.souple(n.formule)}, ${ctx.souple(n.variable)}, ${n.ordre ? ctx.nombre(n.ordre) : '1.0'}, ligne: ${n.ligne})`, FORMULE);
    case 'gradient':
      return appel(`SymboliqueHumalis.gradient(${ctx.souple(n.formule)}, ${ctx.souple(n.variables)}, ligne: ${n.ligne})`, { genre: 'liste', de: FORMULE });
    case 'developper':
      return appel(`SymboliqueHumalis.developper(${ctx.souple(n.formule)}, ligne: ${n.ligne})`, FORMULE);
    case 'simplifier':
      return appel(`SymboliqueHumalis.simplifier(${ctx.souple(n.formule)}, ligne: ${n.ligne})`, FORMULE);
    case 'factoriser':
      return appel(`SymboliqueHumalis.factoriser(${ctx.souple(n.formule)}, ligne: ${n.ligne})`, FORMULE);
    case 'substituer': {
      const paires = n.paires.map((p) => `(${ctx.souple(p.cible)}, ${ctx.souple(p.valeur)})`).join(', ');
      return appel(`SymboliqueHumalis.substituer(${ctx.souple(n.formule)}, [${paires}], ligne: ${n.ligne})`, FORMULE);
    }
    case 'evaluer': {
      const paires = n.paires.map((p) => `(${ctx.souple(p.cible)}, ${ctx.souple(p.valeur)})`).join(', ');
      return appel(`SymboliqueHumalis.evaluer(${ctx.souple(n.formule)}, [${paires}], ligne: ${n.ligne})`, NOMBRE);
    }
    case 'valeurNumerique':
      return appel(`SymboliqueHumalis.valeurNumerique(${ctx.souple(n.formule)}, ligne: ${n.ligne})`, NOMBRE);
    case 'equivalente':
      return appel(`SymboliqueHumalis.equivalente(${ctx.souple(n.gauche)}, ${ctx.souple(n.droite)}, ligne: ${n.ligne})`, BOOLEEN);
    case 'resoudreEquation':
      return appel(`SymboliqueHumalis.resoudreEquation(${ctx.souple(n.gauche)}, ${ctx.souple(n.droite)}, ${ctx.souple(n.variable)}, complexes: ${n.complexes ? 'true' : 'false'}, ligne: ${n.ligne})`, { genre: 'liste', de: FORMULE });
    case 'resoudreEquations': {
      const eqs = n.equations.map((eq) => `(${ctx.souple(eq.gauche)}, ${ctx.souple(eq.droite)})`).join(', ');
      return appel(`SymboliqueHumalis.resoudreEquations([${eqs}], ${ctx.souple(n.variables)}, ligne: ${n.ligne})`, INCONNU);
    }
    case 'primitive':
      return appel(`SymboliqueHumalis.primitive(${ctx.souple(n.formule)}, ${ctx.souple(n.variable)}, ligne: ${n.ligne})`, FORMULE);
    case 'integrale':
      return appel(`SymboliqueHumalis.integrale(${ctx.souple(n.formule)}, ${ctx.souple(n.variable)}, ${ctx.souple(n.debut)}, ${ctx.souple(n.fin)}, ligne: ${n.ligne})`, FORMULE);
    case 'serie':
      return appel(`SymboliqueHumalis.serie(${ctx.souple(n.formule)}, ${ctx.souple(n.variable)}, ${n.centre ? ctx.souple(n.centre) : '0.0'}, ${ctx.nombre(n.ordre)}, ligne: ${n.ligne})`, FORMULE);
    case 'limite': {
      const code = n.cote === 'droite' ? 1 : n.cote === 'gauche' ? -1 : 0;
      return appel(`SymboliqueHumalis.limite(${ctx.souple(n.formule)}, ${ctx.souple(n.variable)}, ${ctx.souple(n.cible)}, ${code}, ligne: ${n.ligne})`, FORMULE);
    }
  }
}
