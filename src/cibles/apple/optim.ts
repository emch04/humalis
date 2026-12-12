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
import { chaineSwift, cleJson, nomSwift } from './noms.js';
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

private struct VariableOptimHumalis: Sendable {
    var basse: Double?
    var haute: Double?
    var cout: Double = 0
    let sorte: Int32 // 0 = nombre, 1 = entier, 2 = booléen
}

private struct ContrainteOptimHumalis: Sendable {
    let indices: [Int32]
    let coeffs: [Double]
    let basse: Double?
    let haute: Double?
}

private struct ModeleOptimHumalis: Sendable {
    let sens: String
    var constante: Double = 0
    var variables: [VariableOptimHumalis] = []
    var contraintes: [ContrainteOptimHumalis] = []
}

private struct ReponseOptimHumalis: Sendable {
    let statut: String
    let objectif: Double?
    let ecart: Double
    let duree: Double
    let valeurs: [Double]?
    let noms: [String]

    func enFiche(solution: [String: ValeurHumalis]) -> ValeurHumalis {
        .fiche(["statut": .texte(statut), "objectif": objectif.map { .nombre($0) } ?? .rien, "ecart": .nombre(ecart), "duree": .nombre(duree), "solution": .fiche(solution)])
    }
}

/** Les contrôles et les conversions communs à toutes les opérations d'optimisation, les mêmes que sur le web. */
private enum OutilsOptimHumalis {
    static let maxVars = 50_000
    static let maxRows = 100_000
    static let delaiMax = 60.0

    static func refus(_ message: String, _ ligne: Int) -> ErreurHumalis { .refus("\(message) (ligne \(ligne)).") }

    static func delai(_ d: Double, _ ligne: Int) throws -> Double {
        if !d.isFinite || d <= 0 { throw refus("le délai de « en au plus … secondes » doit être strictement supérieur à 0", ligne) }
        return min(d, delaiMax)
    }

    /** Le nombre d'une valeur ; ce qui n'en est pas un n'est jamais lu comme 0. */
    static func nombre(_ v: ValeurHumalis) -> Double {
        switch v {
        case .nombre(let d): return d
        case .decimal(let d): return d.enNombre
        case .booleen(let b): return b ? 1 : 0
        case .texte(let s): return Double(s) ?? .nan
        default: return .nan
        }
    }

    static func liste(_ v: ValeurHumalis) -> [ValeurHumalis]? {
        if case .liste(let l) = v { return l }
        return nil
    }

    /** L'entier le plus proche, une moitié vers le haut : le même arrondi que sur le web. */
    static func arrondir(_ v: Double) -> Double {
        let bas = v.rounded(.down)
        return v - bas >= 0.5 ? bas + 1 : bas
    }

    static func sansZeroNegatif(_ v: Double) -> Double { v == 0 ? 0 : v }

    static func ecrire(_ v: Double) -> String { v == v.rounded() && abs(v) < 1e15 ? String(Int(v)) : String(v) }

    static func libelle(_ v: ValeurHumalis) -> String {
        switch v {
        case .texte(let s): return s
        case .nombre(let d): return ecrire(d)
        case .fiche(let f): if case .texte(let nom)? = f["nom"] { return nom } else { return "fiche" }
        case .rien: return "rien"
        default: return v.enTexte
        }
    }
}

final class OptimContexteHumalis {
    private struct Decision {
        let nom: String
        let champ: String
        let sorte: Int32
        let liste1: [ValeurHumalis]?
        let liste2: [ValeurHumalis]?
        let debut: Int
    }

    private let ligne: Int
    private var decisions: [Decision] = []
    private var parNom: [String: Int] = [:]
    fileprivate var modele: ModeleOptimHumalis

    init(sens: String, ligne: Int) {
        self.ligne = ligne
        modele = ModeleOptimHumalis(sens: sens)
    }

    /** La liste d'une boucle ; ce qui n'est pas une liste est refusé, jamais lu comme une liste vide. */
    static func enListe(_ v: ValeurHumalis) throws -> [ValeurHumalis] {
        guard let l = OutilsOptimHumalis.liste(v) else { throw ErreurHumalis.refus("l'optimisation attend une liste.") }
        return l
    }

    private func verifierPlafond(_ enPlus: Int, _ ligne: Int) throws {
        if modele.variables.count + enPlus > OutilsOptimHumalis.maxVars {
            throw OutilsOptimHumalis.refus("le modèle dépasse le plafond de \(OutilsOptimHumalis.maxVars) variables autorisé", ligne)
        }
    }

    /** « choisir … » : une variable, une par élément d'une liste, ou une par paire d'éléments de deux listes. */
    func declarer(
        _ nom: String, champ: String, sorte: String, arite: Int, liste1: ValeurHumalis, liste2: ValeurHumalis,
        min borneMin: ((ValeurHumalis, ValeurHumalis) throws -> Double)?, max borneMax: ((ValeurHumalis, ValeurHumalis) throws -> Double)?, ligne: Int
    ) throws {
        let code: Int32 = sorte == "booleen" ? 2 : (sorte == "entier" ? 1 : 0)
        let l1 = arite >= 1 ? OutilsOptimHumalis.liste(liste1) : nil
        let l2 = arite == 2 ? OutilsOptimHumalis.liste(liste2) : nil
        if (arite >= 1 && l1 == nil) || (arite == 2 && l2 == nil) {
            throw OutilsOptimHumalis.refus("« choisir \(nom) » attend \(arite == 1 ? "une liste" : "deux listes")", ligne)
        }
        let (taille, deborde) = (l1?.count ?? 1).multipliedReportingOverflow(by: l2?.count ?? 1)
        try verifierPlafond(deborde ? OutilsOptimHumalis.maxVars + 1 : taille, ligne)
        parNom[nom] = decisions.count
        decisions.append(Decision(nom: nom, champ: champ, sorte: code, liste1: l1, liste2: l2, debut: modele.variables.count))
        for a in l1 ?? [.rien] {
            for b in l2 ?? [.rien] {
                var lb = try borneMin?(a, b)
                var ub = try borneMax?(a, b)
                if code == 2 { lb = 0; ub = 1 }
                if lb.map({ !$0.isFinite }) ?? false || ub.map({ !$0.isFinite }) ?? false {
                    throw OutilsOptimHumalis.refus("borne invalide pour la décision « \(nom) »", ligne)
                }
                if let bas = lb, let haut = ub, bas > haut {
                    throw OutilsOptimHumalis.refus("les bornes de la décision « \(nom) » sont inversées (\(OutilsOptimHumalis.ecrire(bas)) > \(OutilsOptimHumalis.ecrire(haut)))", ligne)
                }
                modele.variables.append(VariableOptimHumalis(basse: lb, haute: ub, sorte: code))
            }
        }
    }

    private func indice(_ liste: [ValeurHumalis], _ valeur: ValeurHumalis, _ rang: Int?, _ nom: String, _ ligne: Int) throws -> Int {
        // Le rang d'une boucle ne vaut que si la décision a le même élément à ce rang : la boucle parcourt peut-être une autre liste.
        if let r = rang, r < liste.count, liste[r] == valeur { return r }
        guard let trouve = liste.firstIndex(of: valeur) else {
            throw OutilsOptimHumalis.refus("élément introuvable dans l'index de la décision « \(nom) »", ligne)
        }
        return trouve
    }

    func terme(
        _ termes: inout [Int: Double], _ nom: String, coeff: Double,
        idx1: ValeurHumalis = .rien, rang1: Int? = nil, idx2: ValeurHumalis = .rien, rang2: Int? = nil, ligne: Int
    ) throws {
        if coeff == 0 { return }
        if !coeff.isFinite { throw OutilsOptimHumalis.refus("coefficient invalide dans « optimiser : »", ligne) }
        guard let d = parNom[nom].map({ decisions[$0] }) else { throw OutilsOptimHumalis.refus("décision inconnue « \(nom) »", ligne) }
        var col = d.debut
        if let l1 = d.liste1 {
            let i = try indice(l1, idx1, rang1, nom, ligne)
            if let l2 = d.liste2 { col += i * l2.count + (try indice(l2, idx2, rang2, nom, ligne)) } else { col += i }
        }
        termes[col, default: 0] += coeff
    }

    func definirObjectif(_ termes: [Int: Double], constante: Double) throws {
        if !constante.isFinite { throw OutilsOptimHumalis.refus("constante d'objectif invalide dans « optimiser : »", ligne) }
        modele.constante = constante
        for (col, coeff) in termes { modele.variables[col].cout = coeff }
    }

    func ajouterContrainte(_ termes: [Int: Double], operateur: String, rhs: Double, ligne: Int) throws {
        if modele.contraintes.count >= OutilsOptimHumalis.maxRows {
            throw OutilsOptimHumalis.refus("le modèle dépasse le plafond de \(OutilsOptimHumalis.maxRows) contraintes autorisé", ligne)
        }
        if !rhs.isFinite { throw OutilsOptimHumalis.refus("constante invalide dans une contrainte", ligne) }
        let tries = termes.filter { $0.value != 0 }.sorted { $0.key < $1.key }
        modele.contraintes.append(ContrainteOptimHumalis(
            indices: tries.map { Int32($0.key) }, coeffs: tries.map { $0.value },
            basse: operateur == "<=" ? nil : rhs, haute: operateur == ">=" ? nil : rhs
        ))
    }

    /** Une valeur, une liste ou une liste de listes par décision, dans l'ordre des listes du programme. */
    fileprivate func solution(_ valeurs: [Double]?) -> [String: ValeurHumalis] {
        var sol: [String: ValeurHumalis] = [:]
        for d in decisions {
            let lire = { (k: Int) -> ValeurHumalis in
                let v = valeurs![d.debut + k]
                return d.sorte == 2 ? .booleen(v >= 0.5) : .nombre(v)
            }
            let valeur: ValeurHumalis
            if valeurs == nil { valeur = d.liste1 == nil ? .rien : .liste([]) }
            else if let l1 = d.liste1 {
                if let l2 = d.liste2 { valeur = .liste(l1.indices.map { i in .liste(l2.indices.map { lire(i * l2.count + $0) }) }) }
                else { valeur = .liste(l1.indices.map(lire)) }
            } else { valeur = lire(0) }
            sol[d.champ] = valeur
        }
        return sol
    }
}

/** Une règle « chaque element de … recoit … » de « affecter … a … : ». */
struct RegleAffecterHumalis {
    let liste: ValeurHumalis
    let cote: String
    let min: Double?
    let max: Double?
    let ligne: Int
}

enum OptimHumalis {
    private static let tailleMaxFichier: Int = 10 * 1024 * 1024

    #if canImport(COptimHumalis)
    private static func lire(_ res: HOResultat, aObjectif: Bool, sortes: [Int32]?) throws -> ReponseOptimHumalis {
        if res.statut == HO_STATUT_ERREUR {
            let msg = withUnsafePointer(to: res.erreur) { ptr in
                ptr.withMemoryRebound(to: CChar.self, capacity: 512) { String(cString: $0) }
            }
            throw ErreurHumalis.refus(msg.isEmpty ? "échec de l'optimisation HiGHS." : msg)
        }
        var valeurs: [Double]?
        var noms: [String] = []
        if res.a_solution != 0, let vals = res.valeurs {
            valeurs = (0..<Int(res.nb_variables)).map { i in
                OutilsOptimHumalis.sansZeroNegatif(sortes.map { $0[i] != 0 } ?? false ? OutilsOptimHumalis.arrondir(vals[i]) : vals[i])
            }
            if sortes == nil {
                noms = (0..<Int(res.nb_variables)).map { i in
                    let nom = res.noms.flatMap { $0[i] }.map { String(cString: $0) } ?? ""
                    return nom.isEmpty ? "x\(i + 1)" : nom
                }
            }
        }
        return ReponseOptimHumalis(
            statut: String(cString: ho_libelle_statut(res.statut)),
            objectif: aObjectif && res.a_objectif != 0 ? OutilsOptimHumalis.sansZeroNegatif(res.objectif) : nil,
            ecart: res.ecart, duree: res.duree, valeurs: valeurs, noms: noms
        )
    }
    #endif

    private static func executer(_ modele: ModeleOptimHumalis, delai: Double) throws -> ReponseOptimHumalis {
        #if canImport(COptimHumalis)
        guard let m = ho_creer() else { throw ErreurHumalis.refus("impossible d'initialiser le moteur HiGHS.") }
        defer { ho_detruire(m) }
        ho_objectif(m, HOSens(rawValue: modele.sens == "maximiser" ? -1 : (modele.sens == "minimiser" ? 1 : 0)), modele.constante)
        for v in modele.variables where ho_ajouter_variable(m, v.basse ?? -.infinity, v.haute ?? .infinity, v.cout, HOVarType(rawValue: UInt32(v.sorte))) < 0 {
            throw ErreurHumalis.refus("impossible d'ajouter une variable au modèle HiGHS.")
        }
        for c in modele.contraintes where ho_ajouter_contrainte(m, Int32(c.indices.count), c.indices, c.coeffs, c.basse ?? -.infinity, c.haute ?? .infinity) != 0 {
            throw ErreurHumalis.refus("impossible d'ajouter une contrainte au modèle HiGHS.")
        }
        var res = ho_resoudre(m, delai, 1)
        defer { ho_liberer_resultat(&res) }
        return try lire(res, aObjectif: modele.sens != "aucun", sortes: modele.variables.map(\.sorte))
        #else
        throw ErreurHumalis.refus("le paquet natif OptimHumalis (Highs.xcframework) n'est pas lié à cette cible.")
        #endif
    }

    @MainActor
    static func optimiser(sens: String, delai: Double, ligne: Int, construire: (OptimContexteHumalis) throws -> Void) async throws -> ValeurHumalis {
        let d = try OutilsOptimHumalis.delai(delai, ligne)
        let ctx = OptimContexteHumalis(sens: sens, ligne: ligne)
        try construire(ctx)
        let modele = ctx.modele
        let rep = try await Task.detached(priority: .userInitiated) { try executer(modele, delai: d) }.value
        return rep.enFiche(solution: ctx.solution(rep.valeurs))
    }

    static func resoudreFichierModele(_ chemin: String, delai: Double, ligne: Int) async throws -> ValeurHumalis {
        let d = try OutilsOptimHumalis.delai(delai, ligne)
        if chemin.isEmpty || chemin.contains("\0") || chemin.contains(":") || chemin.hasPrefix("/") || chemin.hasPrefix("\\")
            || chemin.split(whereSeparator: { $0 == "/" || $0 == "\\" }).contains("..") {
            throw OutilsOptimHumalis.refus("« resoudre fichier modele » n'accepte qu'un chemin relatif au projet sans « .. »", ligne)
        }
        if !chemin.lowercased().hasSuffix(".lp") && !chemin.lowercased().hasSuffix(".mps") {
            throw OutilsOptimHumalis.refus("« resoudre fichier modele » n'accepte que les fichiers .lp ou .mps", ligne)
        }
        let rep = try await Task.detached(priority: .userInitiated) { () throws -> ReponseOptimHumalis in
            #if canImport(COptimHumalis)
            var effectif = chemin
            if !FileManager.default.fileExists(atPath: effectif), let url = Bundle.main.resourceURL?.appendingPathComponent(chemin), FileManager.default.fileExists(atPath: url.path) {
                effectif = url.path
            }
            var res = ho_resoudre_fichier_modele(effectif, d, tailleMaxFichier, 1)
            defer { ho_liberer_resultat(&res) }
            return try lire(res, aObjectif: true, sortes: nil)
            #else
            throw ErreurHumalis.refus("le paquet natif OptimHumalis (Highs.xcframework) n'est pas lié à cette cible.")
            #endif
        }.value
        return rep.enFiche(solution: Dictionary(zip(rep.noms, (rep.valeurs ?? []).map { .nombre($0) }), uniquingKeysWith: { $1 }))
    }

    @MainActor
    static func affecter(
        sources: ValeurHumalis, cibles: ValeurHumalis, cout: ValeurHumalis?, regles: [RegleAffecterHumalis],
        interdits: [(ValeurHumalis, ValeurHumalis)], obliges: [(ValeurHumalis, ValeurHumalis)], objectif: String?, delai: Double, ligne: Int
    ) async throws -> ValeurHumalis {
        typealias O = OutilsOptimHumalis
        let d = try O.delai(delai, ligne)
        guard let srcs = O.liste(sources), let cibs = O.liste(cibles) else { throw O.refus("« affecter … a … : » attend deux listes", ligne) }
        let (ns, nc) = (srcs.count, cibs.count)
        let (taille, deborde) = ns.multipliedReportingOverflow(by: nc)
        if deborde || taille > O.maxVars { throw O.refus("l'affectation dépasse le plafond de \(O.maxVars) variables autorisé", ligne) }

        var couts = [Double](repeating: 0, count: taille)
        if let cout {
            let lignes = O.liste(cout)?.map { O.liste($0) ?? [] }
            guard let lignes, lignes.count == ns, lignes.allSatisfy({ $0.count == nc }) else {
                throw O.refus("la matrice « cout » doit avoir \(ns) lignes et \(nc) colonnes", ligne)
            }
            couts = lignes.joined().map(O.nombre)
            if couts.contains(where: { !$0.isFinite }) { throw O.refus("coût invalide dans la matrice « cout »", ligne) }
        }
        func position(_ source: ValeurHumalis, _ cible: ValeurHumalis) throws -> Int {
            guard let i = srcs.firstIndex(of: source) else { throw O.refus("élément « \(O.libelle(source)) » introuvable dans la liste des sources", ligne) }
            guard let j = cibs.firstIndex(of: cible) else { throw O.refus("élément « \(O.libelle(cible)) » introuvable dans la liste des cibles", ligne) }
            return i * nc + j
        }
        func resultat(_ statut: String, _ total: Double?, _ duree: Double, _ affectations: [ValeurHumalis]) -> ValeurHumalis {
            let t: ValeurHumalis = total.map { .nombre($0) } ?? .rien
            return .fiche(["statut": .texte(statut), "coutTotal": t, "objectif": t, "duree": .nombre(duree), "affectations": .liste(affectations)])
        }

        // Bornées à 0 ou 1 une par une : une paire interdite reste à 0, une paire obligée à 1.
        var modele = ModeleOptimHumalis(sens: objectif ?? "aucun")
        modele.variables = couts.map { VariableOptimHumalis(basse: 0, haute: 1, cout: $0, sorte: 2) }
        for (s, c) in interdits { modele.variables[try position(s, c)].haute = 0 }
        for (s, c) in obliges { modele.variables[try position(s, c)].basse = 1 }
        if modele.variables.contains(where: { $0.basse! > $0.haute! }) { return resultat("impossible", nil, 0, []) }

        for regle in regles {
            let parSource: Bool
            if regle.cote == "sources" || (regle.cote != "cibles" && regle.liste == sources) { parSource = true }
            else if regle.cote == "cibles" || regle.liste == cibles { parSource = false }
            else { throw O.refus("la liste de « chaque element de … recoit » doit être l'une des deux listes de « affecter … a … : »", regle.ligne) }
            for v in [regle.min, regle.max] where v.map({ !$0.isFinite }) ?? false { throw O.refus("nombre invalide dans « chaque element de … recoit »", regle.ligne) }
            for a in 0..<(parSource ? ns : nc) {
                if modele.contraintes.count >= O.maxRows { throw O.refus("l'affectation dépasse le plafond de \(O.maxRows) contraintes autorisé", regle.ligne) }
                let indices = parSource ? (0..<nc).map { Int32(a * nc + $0) } : (0..<ns).map { Int32($0 * nc + a) }
                modele.contraintes.append(ContrainteOptimHumalis(
                    indices: indices, coeffs: [Double](repeating: 1, count: indices.count), basse: regle.min.map(O.arrondir), haute: regle.max.map(O.arrondir)
                ))
            }
        }

        let pret = modele
        let rep = try await Task.detached(priority: .userInitiated) { try executer(pret, delai: d) }.value
        guard let valeurs = rep.valeurs else { return resultat(rep.statut, nil, rep.duree, []) }
        var affectations: [ValeurHumalis] = []
        var somme = 0.0
        for i in 0..<ns {
            for j in 0..<nc where valeurs[i * nc + j] >= 0.5 {
                somme += couts[i * nc + j]
                affectations.append(.fiche(["source": srcs[i], "cible": cibs[j], "cout": .nombre(couts[i * nc + j])]))
            }
        }
        return resultat(rep.statut, O.sansZeroNegatif(somme), rep.duree, affectations)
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
      const idx1 = expr.index1 ? ctx.souple(expr.index1) : '.rien';
      const idx2 = expr.index2 ? ctx.souple(expr.index2) : '.rien';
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
      return `do { let ${f}: Double = (${echelle}) * (${ctx.nombre(expr.facteur)}); if ${f} != 0 { ${corps} } }`;
    }
    case 'division': {
      const div = tmpSw('div');
      const f = tmpSw('f');
      const corps = exprLinSwift(expr.cible, f, termesVar, constVar, rangs, ctx);
      return `do { let ${div}: Double = (${ctx.nombre(expr.diviseur)}); if ${div} == 0 { throw ErreurHumalis.refus("division par zéro dans « optimiser : » (ligne ${expr.ligne}).") }; let ${f} = (${echelle}) / ${div}; if ${f} != 0 { ${corps} } }`;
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
        return `do { let ${lVar} = try OptimContexteHumalis.enListe(${listeCode}); for (${iVar}, ${vSw}) in ${lVar}.enumerated() { ${corps} } }`;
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
      return `do { let ${lVar} = try OptimContexteHumalis.enListe(${listeCode}); for (${iVar}, ${vSw}) in ${lVar}.enumerated() { ${corps} } }`;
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

/** Un nombre, ou `nil` quand l'option n'est pas écrite. */
const nombreSwift = (v: Valeur | undefined, ctx: ContexteGenOptimSwift, defaut = 'nil') => (v ? ctx.nombre(v) : defaut);

export function optimiserSwift(v: ValeurOptimRI, ctx: ContexteGenOptimSwift): string {
  const lignes: string[] = [];
  for (const d of v.decisions) {
    const l1 = d.index1 ? ctx.souple(d.index1.liste) : '.rien';
    const l2 = d.index2 ? ctx.souple(d.index2.liste) : '.rien';
    const locales: { nom: string; code: string; type: TypeValeur }[] = [];
    if (d.index1) locales.push({ nom: d.index1.variable, code: '_i1', type: INCONNU });
    if (d.index2) locales.push({ nom: d.index2.variable, code: '_i2', type: INCONNU });
    const borne = (b: Valeur | undefined) => (b ? `{ (_i1, _i2) in ${ctx.avecLocales(locales, () => ctx.nombre(b))} }` : 'nil');
    lignes.push(`try _ctx.declarer(${chaineSwift(d.nom)}, champ: ${chaineSwift(cleJson(d.nom))}, sorte: ${chaineSwift(d.sorte)}, arite: ${d.index2 ? 2 : d.index1 ? 1 : 0}, liste1: ${l1}, liste2: ${l2}, min: ${borne(d.min)}, max: ${borne(d.max)}, ligne: ${d.ligne})`);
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
  return `await OptimHumalis.optimiser(sens: ${chaineSwift(v.objectif ? v.objectif.sens : 'aucun')}, delai: ${nombreSwift(v.delai, ctx, '30')}, ligne: ${v.ligne}) { _ctx in ${lignes.join('; ')} }`;
}

export function fichierModeleSwift(v: ValeurFichierModeleRI, ctx: ContexteGenOptimSwift): string {
  return `await OptimHumalis.resoudreFichierModele(${chaineSwift(v.chemin)}, delai: ${nombreSwift(v.delai, ctx, '30')}, ligne: ${v.ligne})`;
}

export function affecterSwift(v: ValeurAffecterRI, ctx: ContexteGenOptimSwift): string {
  const paires = (ps: { source: Valeur; cible: Valeur }[]) => `[${ps.map((p) => `(${ctx.souple(p.source)}, ${ctx.souple(p.cible)})`).join(', ')}]`;
  const regles = v.regles.map((r) => `RegleAffecterHumalis(liste: ${ctx.souple(r.liste)}, cote: ${chaineSwift(r.cote)}, min: ${nombreSwift(r.min, ctx)}, max: ${nombreSwift(r.max, ctx)}, ligne: ${r.ligne})`);
  return `await OptimHumalis.affecter(${[
    `sources: ${ctx.souple(v.sources)}`,
    `cibles: ${ctx.souple(v.cibles)}`,
    `cout: ${v.cout ? ctx.souple(v.cout) : 'nil'}`,
    `regles: [${regles.join(', ')}]`,
    `interdits: ${paires(v.interdits)}`,
    `obliges: ${paires(v.obliges)}`,
    `objectif: ${v.objectif ? chaineSwift(v.objectif) : 'nil'}`,
    `delai: ${nombreSwift(v.delai, ctx, '30')}`,
    `ligne: ${v.ligne}`,
  ].join(', ')})`;
}
