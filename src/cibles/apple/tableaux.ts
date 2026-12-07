/**
 * Les tableaux de données en Swift (iPhone, iPad, Mac) : l'exécuteur de repli, en mémoire. Il interprète le plan d'un
 * tableau (src/cibles/commun/tableaux-plan.ts) et rend exactement ce que rend l'exécuteur de repli JavaScript
 * (src/cibles/commun/tableaux-js.ts) : mêmes lignes, même ordre, décimaux exacts, ordre français, manques, arrondi,
 * mêmes messages, et les mêmes fichiers CSV et JSON octet pour octet.
 *
 * Écrit avec String.raw : le Swift s'écrit tel quel.
 */

export const TABLEAUX_SWIFT = String.raw`// Produit par Humalis : les tableaux de données, calculés en mémoire.
import Foundation

// ─── Le plan, lu une fois ────────────────────────────────────────────────

/** Une expression lue sur chaque ligne (src/ri/tableaux.ts). */
indirect enum ExpressionTableauHumalis {
    case colonne(String, String)
    case valeur(Int)
    case calcul(String, ExpressionTableauHumalis, ExpressionTableauHumalis)
    case fonction(String, [ExpressionTableauHumalis], Int)
    case test(TestTableauHumalis)
    case decalage(ExpressionTableauHumalis, ExpressionTableauHumalis, String, Int)
    case agregat(String, ExpressionTableauHumalis?, Bool, Bool)
    /** La k-ième fenêtre de la colonne calculée, calculée avant sur tout le tableau. */
    case fenetre(Int)
}

indirect enum TestTableauHumalis {
    case et(TestTableauHumalis, TestTableauHumalis)
    case ou(TestTableauHumalis, TestTableauHumalis)
    case comparaison(String, ExpressionTableauHumalis, ExpressionTableauHumalis?, Bool)
}

/** « cumul de », « rang par »… : sa valeur pour chaque ligne vient de tout le tableau. */
struct FenetreTableauHumalis {
    let operation: String
    let valeur: ExpressionTableauHumalis
    let type: String
    let partition: [ExpressionTableauHumalis]
    let decroissant: Bool
    let lignes: Int
}

/** Une colonne calculée, une clé, un calcul de résumé : son nom, son expression et ses fenêtres. */
struct CalculTableauHumalis {
    let nom: String
    let valeur: ExpressionTableauHumalis
    let fenetres: [FenetreTableauHumalis]
}

/** Lit les expressions d'un plan ; « fenetres » reçoit les fenêtres dans l'ordre où le calcul les nomme. */
private struct LecteurPlanHumalis {
    var fenetres: [FenetreTableauHumalis] = []

    mutating func expression(_ e: Any?) -> ExpressionTableauHumalis {
        let d = e as? [String: Any] ?? [:]
        switch d["genre"] as? String ?? "" {
        case "colonne": return .colonne(d["nom"] as? String ?? "", d["type"] as? String ?? "")
        case "valeur": return .valeur(entierHumalis(d["rang"]))
        case "calcul": return .calcul(d["operateur"] as? String ?? "+", expression(d["gauche"]), expression(d["droite"]))
        case "fonction": return .fonction(d["nom"] as? String ?? "", (d["arguments"] as? [Any] ?? []).map { expression($0) }, entierHumalis(d["chiffres"]))
        case "test": return .test(test(d["test"]))
        case "decalage": return .decalage(expression(d["date"]), expression(d["nombre"]), d["unite"] as? String ?? "jours", entierHumalis(d["signe"]))
        case "agregat":
            let valeur = d["valeur"].map { expression($0) }
            return .agregat(d["operation"] as? String ?? "", valeur, d["lignes"] as? Bool ?? false, d["valeur"].map(typeLigneHumalis) == "decimal")
        case "fenetre":
            // Les expressions d'une fenêtre ne lisent pas d'autre fenêtre : un lecteur à part.
            var interne = LecteurPlanHumalis()
            let fenetre = FenetreTableauHumalis(
                operation: d["operation"] as? String ?? "", valeur: interne.expression(d["valeur"]), type: d["type"] as? String ?? "nombre",
                partition: (d["partition"] as? [Any] ?? []).map { interne.expression($0) }, decroissant: d["decroissant"] as? Bool ?? false,
                lignes: entierHumalis(d["lignes"] ?? 1))
            fenetres.append(fenetre)
            return .fenetre(fenetres.count - 1)
        default: return .valeur(-1)
        }
    }

    mutating func test(_ t: Any?) -> TestTableauHumalis {
        let d = t as? [String: Any] ?? [:]
        let operateur = d["operateur"] as? String ?? ""
        if operateur == "et" { return .et(test(d["gauche"]), test(d["droite"])) }
        if operateur == "ou" { return .ou(test(d["gauche"]), test(d["droite"])) }
        return .comparaison(operateur, expression(d["gauche"]), d["droite"].map { expression($0) }, d["negation"] as? Bool ?? false)
    }
}

func entierHumalis(_ v: Any?) -> Int {
    if let n = v as? NSNumber { return n.intValue }
    return 0
}

/** Le type d'une expression de ligne, quand il se déduit de ses colonnes (comme typeLigne en TypeScript). */
func typeLigneHumalis(_ e: Any?) -> String? {
    guard let d = e as? [String: Any] else { return nil }
    switch d["genre"] as? String ?? "" {
    case "colonne", "valeur": return d["type"] as? String
    case "calcul":
        let a = typeLigneHumalis(d["gauche"]), b = typeLigneHumalis(d["droite"])
        if a == "decimal" || b == "decimal" { return "decimal" }
        return d["operateur"] as? String != "/" && a == "entier" && b == "entier" ? "entier" : "nombre"
    case "fonction":
        let nom = d["nom"] as? String
        return nom == "enDecimal" ? "decimal" : nom == "enNombre" ? "nombre" : nil
    case "agregat":
        if d["operation"] as? String == "nombre" { return "entier" }
        return typeLigneHumalis(d["valeur"]) == "decimal" ? "decimal" : nil
    case "fenetre": return d["operation"] as? String == "rang" ? "entier" : d["type"] as? String
    default: return nil
    }
}

private func calculsHumalis(_ v: Any?) -> [CalculTableauHumalis] {
    (v as? [Any] ?? []).map { brut in
        let d = brut as? [String: Any] ?? [:]
        var lecteur = LecteurPlanHumalis()
        let valeur = lecteur.expression(d["valeur"])
        return CalculTableauHumalis(nom: d["nom"] as? String ?? "", valeur: valeur, fenetres: lecteur.fenetres)
    }
}

// ─── Le tableau ──────────────────────────────────────────────────────────

/** Une ligne : ses cases, par nom de colonne. */
typealias LigneTableauHumalis = [String: ValeurHumalis]

/** Une colonne : son nom, son type, son nom dans une fiche, son nom dans le fichier. */
struct ColonneTableauHumalis: Sendable {
    let nom: String
    let type: String
    let fiche: String
    let source: String?
}

/**
 * Un tableau de données : son plan (un nœud), ses valeurs et ses entrées. Le calcul se fait à la première lecture,
 * puis reste en mémoire.
 */
final class DonneesTableauHumalis: @unchecked Sendable {
    let op: String
    let ligne: Int
    private(set) var colonnes: [ColonneTableauHumalis]
    let plan: [String: Any]
    let valeurs: [ValeurHumalis]
    let source: DonneesTableauHumalis?
    let autre: DonneesTableauHumalis?
    private var calculees: [LigneTableauHumalis]?
    private var entetes: [ValeurHumalis]?

    init(plan: [String: Any], valeurs: [ValeurHumalis], source: DonneesTableauHumalis? = nil, autre: DonneesTableauHumalis? = nil) {
        self.plan = plan
        self.op = plan["op"] as? String ?? ""
        self.ligne = entierHumalis(plan["ligne"])
        self.colonnes = (plan["colonnes"] as? [[Any]] ?? []).map { c in
            let nom = c[0] as? String ?? ""
            return ColonneTableauHumalis(nom: nom, type: c[1] as? String ?? "texte", fiche: (c.count > 2 ? c[2] as? String : nil) ?? nom, source: c.count > 3 ? c[3] as? String : nil)
        }
        self.valeurs = valeurs
        self.source = source
        self.autre = autre
    }

    /** Le plan écrit en JSON par le compilateur. */
    convenience init(json: String, valeurs: [ValeurHumalis], source: DonneesTableauHumalis? = nil, autre: DonneesTableauHumalis? = nil) {
        let plan = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any] ?? [:]
        self.init(plan: plan, valeurs: valeurs, source: source, autre: autre)
    }

    private func erreur(_ message: String) -> ErreurHumalis { .refus(message) }

    /** Les lignes, dans leur ordre. */
    func lignes() throws -> [LigneTableauHumalis] {
        if let calculees { return calculees }
        let lignes = try calculer()
        calculees = lignes
        return lignes
    }

    /** Une ligne en fiche : ses cases par nom de champ. */
    func fiche(_ l: LigneTableauHumalis) -> ValeurHumalis {
        var champs: [String: ValeurHumalis] = [:]
        for c in colonnes { champs[c.fiche] = l[c.nom] ?? .rien }
        return .fiche(champs)
    }

    // ─── Les lectures ────────────────────────────────────────────────────

    func enListe() throws -> [ValeurHumalis] { try lignes().map(fiche) }
    func nombre() throws -> Int { try lignes().count }
    func colonne(_ nom: String) throws -> [ValeurHumalis] { try lignes().map { $0[nom] ?? .rien } }
    func manquants(_ nom: String) throws -> Int { try lignes().filter { ($0[nom] ?? .rien) == .rien }.count }
    /** La seule ligne d'un résumé sans « regroupe par ». */
    func premiereFiche() throws -> ValeurHumalis {
        let l = try lignes()
        return l.isEmpty ? .rien : fiche(l[0])
    }

    /** « somme de t.prix »… : comme sur une liste, une colonne sans valeur donne 0 (sauf médiane et écart type). */
    func agregat(_ operation: String, _ nom: String) throws -> ValeurHumalis {
        let decimal = colonnes.first { $0.nom == nom }?.type == "decimal"
        let g = try lignes()
        let n = g.filter { ($0[nom] ?? .rien) != .rien }.count
        if n == 0 {
            if operation == "mediane" || operation == "ecartType" {
                throw erreur("« \(operation == "mediane" ? "mediane de" : "ecart type de") » se calcule sur une colonne qui a au moins un nombre ; « \(nom) » n’en a pas.")
            }
            return decimal ? .decimal(DecimalHumalis()) : .nombre(0)
        }
        return try agregerHumalis(operation, g.map { $0[nom] ?? .rien }, decimal)
    }

    // ─── Le calcul ───────────────────────────────────────────────────────

    private func entree(_ i: Int) -> ValeurHumalis { i < valeurs.count ? valeurs[i] : .rien }

    private func calculer() throws -> [LigneTableauHumalis] {
        let v = Array(valeurs.dropFirst(entierHumalis(plan["entrees"])))
        let s = { () throws -> [LigneTableauHumalis] in try self.source!.lignes() }
        switch op {
        case "lire":
            guard case .texte(let chemin) = entree(0) else { throw erreur("« lire tableau » attend le chemin du fichier (ligne \(ligne)).") }
            let format = plan["format"] as? String ?? formatDuCheminHumalis(chemin)
            if format == "parquet" { throw erreur("lire un fichier Parquet demande DuckDB (ligne \(ligne)).") }
            guard FileManager.default.fileExists(atPath: chemin) else { throw erreur("le fichier « \(chemin) » n’existe pas (ligne \(ligne)).") }
            return format == "json" ? try lireJson(chemin) : try lireCsv(chemin)
        case "liste":
            guard case .liste(let fiches) = entree(0) else { throw erreur("« en tableau de » attend une liste de fiches (ligne \(ligne)).") }
            return fiches.map { f in Dictionary(uniqueKeysWithValues: colonnes.map { ($0.nom, f[$0.fiche]) }) }
        case "filtre":
            var lecteur = LecteurPlanHumalis()
            let test = lecteur.test(plan["test"])
            return try s().filter { try evaluerTest(test, $0, v, [], 0, nil) }
        case "tri":
            let cles = (plan["cles"] as? [[String: Any]] ?? []).map { ($0["colonne"] as? String ?? "", $0["type"] as? String ?? "", $0["decroissant"] as? Bool ?? false) }
            let rangees = try s().enumerated().map { ($0.offset, $0.element) }
            return rangees.sorted { a, b in
                for (colonne, type, decroissant) in cles {
                    let x = a.1[colonne] ?? .rien, y = b.1[colonne] ?? .rien
                    var c = comparerValeursTableauHumalis(x, y, type)
                    if decroissant && x != .rien && y != .rien { c = -c }
                    if c != 0 { return c < 0 }
                }
                return a.0 < b.0
            }.map(\.1)
        case "premiers":
            let n = max(0, Int(entierLoinDeZeroHumalis(entree(0).enNombre)))
            return Array(try s().prefix(n))
        case "colonnes":
            return try s().map { l in Dictionary(uniqueKeysWithValues: colonnes.map { ($0.nom, l[$0.nom] ?? .rien) }) }
        case "renommer":
            let ancien = plan["ancien"] as? String ?? "", nouveau = plan["nouveau"] as? String ?? ""
            return try s().map { l in Dictionary(uniqueKeysWithValues: colonnes.map { ($0.nom, ($0.nom == nouveau ? l[ancien] : l[$0.nom]) ?? .rien) }) }
        case "calculs":
            // Une colonne après l'autre : la suivante lit la précédente, et les fenêtres voient tout le tableau.
            var courantes = try s()
            for calcul in calculsHumalis(plan["calculs"]) {
                let fenetres = try calcul.fenetres.map { try fenetreHumalis($0, courantes, v) }
                courantes = try courantes.enumerated().map { (i, l) in
                    var suite = l
                    suite[calcul.nom] = try evaluer(calcul.valeur, l, v, [], i, fenetres)
                    return suite
                }
            }
            return courantes.map { l in Dictionary(uniqueKeysWithValues: colonnes.map { ($0.nom, l[$0.nom] ?? .rien) }) }
        case "resume":
            return try resume(s(), v)
        case "joindre":
            return try jointure(s(), autre!.lignes())
        case "sansManquants":
            let noms = plan["noms"] as? [String] ?? []
            return try s().filter { l in noms.allSatisfy { (l[$0] ?? .rien) != .rien } }
        case "remplir":
            let nom = plan["colonne"] as? String ?? ""
            return try s().map { l in
                var suite = l
                if (l[nom] ?? .rien) == .rien { suite[nom] = v.first ?? .rien }
                return suite
            }
        case "statistiques":
            return try statistiques(s())
        case "croise":
            return try croise(s(), v)
        case "sql":
            throw erreur("« requete sql » demande DuckDB (ligne \(ligne)).")
        default:
            throw erreur("opération de tableau inconnue : \(op)")
        }
    }

    // ─── Les fichiers ────────────────────────────────────────────────────

    private func lireCsv(_ chemin: String) throws -> [LigneTableauHumalis] {
        let texte = (try? String(contentsOfFile: chemin, encoding: .utf8)) ?? ""
        var premiere = texte.hasPrefix("\u{FEFF}") ? String(texte.dropFirst()) : texte
        if let fin = premiere.unicodeScalars.firstIndex(where: { $0 == "\n" || $0 == "\r" }) { premiere = String(premiere.unicodeScalars[..<fin]) }
        let separateur = (plan["separateur"] as? String)?.unicodeScalars.first ?? devinerSeparateurHumalis(premiere)
        let virgule = plan["virguleDecimale"] as? Bool == true || separateur == ";"
        let sansEntete = plan["sansEntete"] as? Bool == true
        var fichier: [(brut: String, nom: String)]
        if sansEntete {
            let n = decouperCsvHumalis(premiere, separateur, 1).first?.count ?? 0
            fichier = (0..<n).map { ("colonne_\($0 + 1)", "colonne_\($0 + 1)") }
        } else {
            var pris = Set<String>()
            fichier = (decouperCsvHumalis(premiere, separateur, 1).first ?? []).enumerated().map { ($0.element, nomDeColonneHumalis($0.element, $0.offset + 1, &pris)) }
        }
        var rangs: [Int] = []
        for c in colonnes {
            guard let i = fichier.firstIndex(where: { c.source != nil ? $0.brut == c.source : $0.nom == c.nom }) else {
                throw erreur("le fichier « \(chemin) » n’a pas de colonne « \(c.source ?? c.nom) » (ligne \(ligne)).")
            }
            rangs.append(i)
        }
        let toutes = decouperCsvHumalis(texte, separateur, Int.max)
        let donnees = sansEntete ? toutes : Array(toutes.dropFirst())
        return try donnees.enumerated().map { (n, cases) in
            var l: LigneTableauHumalis = [:]
            for (i, c) in colonnes.enumerated() {
                let brute = rangs[i] < cases.count ? cases[rangs[i]] : ""
                l[c.nom] = try valeurDeCaseHumalis(brute, c.type, virgule, "le fichier « \(chemin) », à sa ligne \(n + (sansEntete ? 1 : 2)), colonne « \(c.nom) »", ligne)
            }
            return l
        }
    }

    private func lireJson(_ chemin: String) throws -> [LigneTableauHumalis] {
        var texte = (try? String(contentsOfFile: chemin, encoding: .utf8)) ?? ""
        if texte.hasPrefix("\u{FEFF}") { texte.removeFirst() }
        let parLignes = chemin.lowercased().hasSuffix(".jsonl") || chemin.lowercased().hasSuffix(".ndjson")
        let objets: [Any]
        if parLignes {
            objets = texte.split(whereSeparator: { $0 == "\n" || $0 == "\r\n" }).filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
                .map { (try? JSONSerialization.jsonObject(with: Data($0.utf8), options: [.fragmentsAllowed])) ?? NSNull() }
        } else {
            guard let lu = try? JSONSerialization.jsonObject(with: Data(texte.utf8), options: [.fragmentsAllowed]) as? [Any] else {
                throw erreur("le fichier « \(chemin) » n’est pas une liste d’objets JSON (ligne \(ligne)).")
            }
            objets = lu
        }
        return try objets.enumerated().map { (n, objet) in
            var l: LigneTableauHumalis = [:]
            for c in colonnes {
                let x = (objet as? [String: Any])?[c.source ?? c.nom]
                let ou = "le fichier « \(chemin) », à son objet \(n + 1), colonne « \(c.nom) »"
                guard let x, !(x is NSNull) else { l[c.nom] = .rien; continue }
                let estBooleen = (x as? NSNumber).map { CFGetTypeID($0) == CFBooleanGetTypeID() } ?? false
                switch c.type {
                case "texte":
                    if let t = x as? String { l[c.nom] = .texte(t) }
                    else if estBooleen, let b = x as? Bool { l[c.nom] = .texte(b ? "true" : "false") }
                    else if let n = x as? NSNumber { l[c.nom] = .texte(texteNombreJsHumalis(n.doubleValue)) }
                    else { l[c.nom] = .texte("\(x)") }
                case "entier", "nombre":
                    guard !estBooleen, let n = x as? NSNumber, !(x is String), c.type == "nombre" || n.doubleValue.rounded() == n.doubleValue else {
                        throw erreur("\(ou) : \(jsonDeHumalis(x)) n’est pas \(c.type == "entier" ? "un nombre entier" : "un nombre").")
                    }
                    l[c.nom] = .nombre(n.doubleValue)
                case "booleen":
                    guard estBooleen, let b = x as? Bool else { throw erreur("\(ou) : \(jsonDeHumalis(x)) n’est pas un booléen.") }
                    l[c.nom] = .booleen(b)
                case "decimal":
                    let texte: String
                    if let t = x as? String { texte = t } else if !estBooleen, let n = x as? NSNumber { texte = texteNombreJsHumalis(n.doubleValue) }
                    else { throw erreur("\(ou) : \(jsonDeHumalis(x)) n’est pas un nombre décimal.") }
                    l[c.nom] = try valeurDeCaseHumalis(texte, "decimal", false, ou, ligne)
                default:
                    l[c.nom] = try valeurDeCaseHumalis(x as? String ?? "\(x)", "date", false, ou, ligne)
                }
            }
            return l
        }
    }

    // ─── Résumé, jointure, statistiques, tableau croisé ──────────────────

    private func groupes(_ lignes: [LigneTableauHumalis], _ cles: [CalculTableauHumalis], _ v: [ValeurHumalis]) throws -> [(valeurs: [ValeurHumalis], lignes: [LigneTableauHumalis])] {
        if cles.isEmpty { return [([], lignes)] }
        var ordre: [String] = []
        var parCle: [String: (valeurs: [ValeurHumalis], lignes: [LigneTableauHumalis])] = [:]
        for l in lignes {
            let valeurs = try cles.map { try evaluer($0.valeur, l, v, [], 0, []) }
            let cle = valeurs.map(cleDeValeurHumalis).joined(separator: "\u{1F}")
            if parCle[cle] == nil { ordre.append(cle); parCle[cle] = (valeurs, []) }
            parCle[cle]!.lignes.append(l)
        }
        return ordre.map { parCle[$0]! }
    }

    private func resume(_ lignes: [LigneTableauHumalis], _ v: [ValeurHumalis]) throws -> [LigneTableauHumalis] {
        let cles = calculsHumalis(plan["cles"]), calculs = calculsHumalis(plan["calculs"])
        var sortie = try groupes(lignes, cles, v).map { groupe in
            var l: LigneTableauHumalis = [:]
            for (i, c) in cles.enumerated() { l[c.nom] = groupe.valeurs[i] }
            for c in calculs { l[c.nom] = try evaluer(c.valeur, [:], v, groupe.lignes, 0, []) }
            return l
        }
        if plan["parFrequence"] as? Bool == true, let nom = calculs.first?.nom {
            // Du plus fréquent au moins fréquent, à égalité dans l'ordre d'apparition.
            sortie = sortie.enumerated().sorted { a, b in
                let x = a.element[nom]?.enNombre ?? 0, y = b.element[nom]?.enNombre ?? 0
                return x != y ? x > y : a.offset < b.offset
            }.map(\.element)
        }
        return sortie
    }

    private func jointure(_ gauche: [LigneTableauHumalis], _ droite: [LigneTableauHumalis]) throws -> [LigneTableauHumalis] {
        let paires = (plan["paires"] as? [[String]] ?? []).map { ($0[0], $0[1]) }
        let reliant = plan["reliant"] as? Bool ?? false
        let sorte = plan["jointure"] as? String ?? "interne"
        func cle(_ l: LigneTableauHumalis, _ gaucheOuDroite: Bool) -> String? {
            let valeurs = paires.map { l[gaucheOuDroite ? $0.0 : $0.1] ?? .rien }
            return valeurs.contains(.rien) ? nil : valeurs.map(cleDeValeurHumalis).joined(separator: "\u{1F}")
        }
        var index: [String: [Int]] = [:]
        for (i, l) in droite.enumerated() { if let k = cle(l, false) { index[k, default: []].append(i) } }
        let partagees = reliant ? Set<String>() : Set(paires.map(\.0))
        let nomsGauche = Set(source!.colonnes.map(\.nom))
        func assembler(_ a: LigneTableauHumalis?, _ b: LigneTableauHumalis?) -> LigneTableauHumalis {
            Dictionary(uniqueKeysWithValues: colonnes.map { c in
                let nom = c.nom
                if partagees.contains(nom) {
                    let x = a?[nom] ?? .rien
                    return (nom, x != .rien ? x : (b?[nom] ?? .rien))
                }
                let deGauche = a != nil ? a![nom] != nil : nomsGauche.contains(nom) || !(b != nil && b![nom] != nil)
                return (nom, (deGauche ? a?[nom] : b?[nom]) ?? .rien)
            })
        }
        var sortie: [LigneTableauHumalis] = []
        var vues = Set<Int>()
        for a in gauche {
            if let k = cle(a, true), let trouvees = index[k] {
                for i in trouvees { vues.insert(i); sortie.append(assembler(a, droite[i])) }
            } else if sorte != "interne" { sortie.append(assembler(a, nil)) }
        }
        if sorte == "complete" { for (i, b) in droite.enumerated() where !vues.contains(i) { sortie.append(assembler(nil, b)) } }
        return sortie
    }

    private func statistiques(_ lignes: [LigneTableauHumalis]) throws -> [LigneTableauHumalis] {
        try (plan["mesurees"] as? [String] ?? []).map { nom in
            let valeurs = lignes.compactMap { l -> ValeurHumalis? in
                switch l[nom] ?? .rien {
                case .rien: return nil
                case .decimal(let d): return .nombre(d.enNombre)
                case let x: return x
                }
            }
            let nombres = valeurs.map(\.enNombre)
            return [
                "colonne": .texte(nom), "nombre": .nombre(Double(valeurs.count)), "manquants": .nombre(Double(lignes.count - valeurs.count)),
                "minimum": try agregerHumalis("minimum", valeurs, false), "maximum": try agregerHumalis("maximum", valeurs, false),
                "moyenne": try agregerHumalis("moyenne", valeurs, false), "ecart_type": try agregerHumalis("ecartType", valeurs, false),
                "premier_quartile": nombres.isEmpty ? .rien : .nombre(quantileHumalis(nombres, 0.25)), "mediane": try agregerHumalis("mediane", valeurs, false),
                "troisieme_quartile": nombres.isEmpty ? .rien : .nombre(quantileHumalis(nombres, 0.75)),
            ]
        }
    }

    /** Un tableau croisé : une colonne par valeur de la seconde clé (triées, l'ordre français pour des textes). */
    private func croise(_ lignes: [LigneTableauHumalis], _ v: [ValeurHumalis]) throws -> [LigneTableauHumalis] {
        let lignesCle = calculsHumalis([plan["lignes"] as Any])[0]
        let entetesCle = calculsHumalis([plan["entetes"] as Any])[0]
        let calcul = calculsHumalis([plan["calcul"] as Any])[0]
        let typeEntetes = (plan["entetes"] as? [String: Any])?["type"] as? String ?? "texte"
        let typeCalcul = (plan["calcul"] as? [String: Any])?["type"] as? String ?? "nombre"
        var vus = Set<String>()
        var distinctes: [ValeurHumalis] = []
        for l in lignes {
            let x = try evaluer(entetesCle.valeur, l, v, [], 0, [])
            if x != .rien && vus.insert(cleDeValeurHumalis(x)).inserted { distinctes.append(x) }
        }
        distinctes.sort { comparerValeursTableauHumalis($0, $1, typeEntetes) < 0 }
        entetes = distinctes
        colonnes = [colonnes[0]] + distinctes.map { x in
            let nom = nomDEnTeteHumalis(x)
            return ColonneTableauHumalis(nom: nom, type: typeCalcul, fiche: nom, source: nil)
        }
        return try groupes(lignes, [lignesCle], v).map { groupe in
            var l: LigneTableauHumalis = [lignesCle.nom: groupe.valeurs[0]]
            for x in distinctes {
                let dedans = try groupe.lignes.filter { try egalesHumalis(evaluer(entetesCle.valeur, $0, v, [], 0, []), x) }
                l[nomDEnTeteHumalis(x)] = dedans.isEmpty ? .rien : try evaluer(calcul.valeur, [:], v, dedans, 0, [])
            }
            return l
        }
    }

    /** Les colonnes d'un tableau croisé viennent des données : son calcul les donne. */
    func colonnesFinales() throws -> [ColonneTableauHumalis] {
        if op == "croise" { _ = try lignes() }
        return colonnes
    }

    // ─── Les expressions ─────────────────────────────────────────────────

    /** Une expression sur la ligne « l » (ou le groupe « g » d'un résumé) ; « f[k][i] » : la k-ième fenêtre de la ligne i. */
    private func evaluer(_ e: ExpressionTableauHumalis, _ l: LigneTableauHumalis, _ v: [ValeurHumalis], _ g: [LigneTableauHumalis], _ i: Int, _ f: [[ValeurHumalis]]?) throws -> ValeurHumalis {
        switch e {
        case .colonne(let nom, _): return l[nom] ?? .rien
        case .valeur(let rang): return rang >= 0 && rang < v.count ? v[rang] : .rien
        case .calcul(let operateur, let a, let b):
            return try calculLigneHumalis(operateur, evaluer(a, l, v, g, i, f), evaluer(b, l, v, g, i, f), ligne)
        case .fonction(let nom, let arguments, let chiffres):
            return try fonctionLigneHumalis(nom, arguments.map { try evaluer($0, l, v, g, i, f) }, chiffres, ligne)
        case .test(let t): return .booleen(try evaluerTest(t, l, v, g, i, f))
        case .decalage(let date, let nombre, let unite, let signe):
            return decalerLigneHumalis(try evaluer(date, l, v, g, i, f), try evaluer(nombre, l, v, g, i, f), unite, signe)
        case .agregat(let operation, let valeur, let lignes, let decimal):
            if lignes { return .nombre(Double(g.count)) }
            return try agregerHumalis(operation, g.map { try evaluer(valeur!, $0, v, [], 0, nil) }, decimal)
        case .fenetre(let k): return f?[k][i] ?? .rien
        }
    }

    private func evaluerTest(_ t: TestTableauHumalis, _ l: LigneTableauHumalis, _ v: [ValeurHumalis], _ g: [LigneTableauHumalis], _ i: Int, _ f: [[ValeurHumalis]]?) throws -> Bool {
        switch t {
        case .et(let a, let b): return try evaluerTest(a, l, v, g, i, f) && evaluerTest(b, l, v, g, i, f)
        case .ou(let a, let b): return try evaluerTest(a, l, v, g, i, f) || evaluerTest(b, l, v, g, i, f)
        case .comparaison(let operateur, let a, let b, let negation):
            let resultat = compareLigneHumalis(operateur, try evaluer(a, l, v, g, i, f), try b.map { try evaluer($0, l, v, g, i, f) } ?? .rien)
            return negation ? !resultat : resultat
        }
    }

    /** Une fenêtre : sa valeur pour chaque ligne, dans l'ordre du tableau, groupe par groupe. */
    private func fenetreHumalis(_ w: FenetreTableauHumalis, _ lignes: [LigneTableauHumalis], _ v: [ValeurHumalis]) throws -> [ValeurHumalis] {
        var sortie = [ValeurHumalis](repeating: .rien, count: lignes.count)
        var ordre: [String] = []
        var groupes: [String: [Int]] = [:]
        for (i, l) in lignes.enumerated() {
            let cle = try w.partition.map { cleDeValeurHumalis(try evaluer($0, l, v, [], 0, nil)) }.joined(separator: "\u{1F}")
            if groupes[cle] == nil { ordre.append(cle) }
            groupes[cle, default: []].append(i)
        }
        for cle in ordre {
            let indices = groupes[cle]!
            let valeurs = try indices.map { try evaluer(w.valeur, lignes[$0], v, [], 0, nil) }
            let n = valeurs.count
            switch w.operation {
            case "cumul":
                var somme: ValeurHumalis = w.type == "decimal" ? .decimal(DecimalHumalis()) : .nombre(0)
                var vu = false
                for (k, x) in valeurs.enumerated() {
                    if x != .rien { somme = try calculLigneHumalis("+", somme, x, ligne); vu = true }
                    sortie[indices[k]] = vu ? somme : .rien
                }
            case "precedent":
                for k in 0..<n { sortie[indices[k]] = k > 0 ? valeurs[k - 1] : .rien }
            case "suivant":
                for k in 0..<n { sortie[indices[k]] = k < n - 1 ? valeurs[k + 1] : .rien }
            case "moyenneGlissante":
                for k in 0..<n {
                    let fenetre = Array(valeurs[max(0, k - w.lignes + 1)...k])
                    sortie[indices[k]] = try agregerHumalis("moyenne", fenetre, w.type == "decimal")
                }
            case "rang":
                // Le rang de compétition (1, 1, 3…) : les égaux ont le même, les manques viennent à la fin.
                let ordre = (0..<n).sorted { a, b in
                    var c = comparerValeursTableauHumalis(valeurs[a], valeurs[b], w.type)
                    if w.decroissant && valeurs[a] != .rien && valeurs[b] != .rien { c = -c }
                    return c != 0 ? c < 0 : a < b
                }
                var rang = 0
                for (position, k) in ordre.enumerated() {
                    if position == 0 || comparerValeursTableauHumalis(valeurs[ordre[position - 1]], valeurs[k], w.type) != 0 { rang = position + 1 }
                    sortie[indices[k]] = .nombre(Double(rang))
                }
            default: break
            }
        }
        return sortie
    }

    // ─── Afficher et écrire ──────────────────────────────────────────────

    /** « afficher t » : les 20 premières lignes en colonnes, et le nombre de lignes (comme le programme Node). */
    func enTexte() throws -> String {
        let toutes = try lignes()
        let cols = try colonnesFinales()
        let lignes = Array(toutes.prefix(20))
        let noms = cols.map(\.nom)
        func ecrire(_ x: ValeurHumalis) -> String {
            switch x {
            case .rien: return ""
            case .booleen(let b): return b ? "vrai" : "faux"
            case .nombre(let n): return texteNombreJsHumalis(n)
            case .decimal(let d): return d.enTexteHumalis
            case .texte(let t): return t
            default: return x.enTexte
            }
        }
        let cases = [noms] + lignes.map { l in noms.map { ecrire(l[$0] ?? .rien) } }
        let largeurs = noms.indices.map { i in cases.map { $0[i].unicodeScalars.count }.max() ?? 0 }
        let nombres = cols.map { ["nombre", "entier", "decimal"].contains($0.type) }
        func rangee(_ r: [String]) -> String {
            var texte = r.enumerated().map { (i, x) in
                let marge = String(repeating: " ", count: largeurs[i] - x.unicodeScalars.count)
                return nombres[i] ? marge + x : x + marge
            }.joined(separator: "  ")
            while texte.hasSuffix(" ") { texte.removeLast() }
            return texte
        }
        var sortie = [rangee(cases[0]), largeurs.map { String(repeating: "─", count: $0) }.joined(separator: "  ")] + cases.dropFirst().map(rangee)
        let total = toutes.count
        sortie.append(total > lignes.count ? "… \(total) lignes en tout" : "\(total)" + (total > 1 ? " lignes" : " ligne"))
        return sortie.joined(separator: "\n")
    }

    /** « ecrire t dans le fichier "x.csv" » : CSV (« ; » et virgule décimale), JSON (une ligne par objet), JSON par lignes. */
    func ecrire(_ chemin: String) throws {
        let bas = chemin.lowercased()
        let format = bas.hasSuffix(".parquet") ? "parquet" : bas.hasSuffix(".jsonl") || bas.hasSuffix(".ndjson") ? "jsonl" : bas.hasSuffix(".json") ? "json"
            : bas.hasSuffix(".csv") || bas.hasSuffix(".txt") ? "csv" : ""
        if format.isEmpty { throw erreur("« ecrire … dans le fichier » : un tableau s’écrit dans un fichier .csv, .json, .jsonl ou .parquet (« \(chemin) »).") }
        if format == "parquet" { throw erreur("« ecrire … dans le fichier » : écrire un fichier Parquet demande DuckDB.") }
        let toutes = try lignes()
        let noms = try colonnesFinales().map(\.nom)
        var texte = ""
        if format == "csv" {
            texte = noms.map { caseCsvHumalis(.texte($0)) }.joined(separator: ";") + "\n"
            for l in toutes { texte += noms.map { caseCsvHumalis(l[$0] ?? .rien) }.joined(separator: ";") + "\n" }
        } else {
            for (i, l) in toutes.enumerated() {
                let objet = "{" + noms.map { jsonTexteHumalis($0) + ":" + jsonValeurTableauHumalis(l[$0] ?? .rien) }.joined(separator: ",") + "}"
                texte += format == "jsonl" ? objet + "\n" : (i == 0 ? "[\n " : ",\n ") + objet
            }
            if format == "json" { texte += toutes.isEmpty ? "[]\n" : "\n]\n" }
        }
        do { try texte.write(toFile: chemin, atomically: true, encoding: .utf8) }
        catch { throw erreur("« ecrire … dans le fichier » : impossible d'écrire « \(chemin) ».") }
    }
}

// ─── Les calculs sur une ligne (les mêmes règles que le programme Node) ──

private let joursHumalis = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"]

private var calendrierUtcHumalis: Calendar {
    var c = Calendar(identifier: .gregorian)
    c.timeZone = TimeZone(identifier: "UTC")!
    return c
}

/** Une date AAAA-MM-JJ en ses trois nombres. */
private func partiesDeDateHumalis(_ d: String) -> (Int, Int, Int) {
    let p = d.split(separator: "-").map { Int($0) ?? 0 }
    return (p.count > 0 ? p[0] : 0, p.count > 1 ? p[1] : 1, p.count > 2 ? p[2] : 1)
}

private func dateUtcHumalis(_ d: String) -> Date {
    let (a, m, j) = partiesDeDateHumalis(d)
    return calendrierUtcHumalis.date(from: DateComponents(year: a, month: m, day: j))!
}

private func texteDateUtcHumalis(_ date: Date) -> String {
    let c = calendrierUtcHumalis.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
}

/** L'arrondi d'un nombre en entier, un demi loin de zéro. */
func entierLoinDeZeroHumalis(_ x: Double) -> Double { (x < 0 ? -1 : 1) * abs(x).rounded(.toNearestOrAwayFromZero) }

private func signeHumalis(_ x: Double) -> Double { x > 0 ? 1 : x < 0 ? -1 : x }

func calculLigneHumalis(_ operateur: String, _ a: ValeurHumalis, _ b: ValeurHumalis, _ ligne: Int) throws -> ValeurHumalis {
    if a == .rien || b == .rien { return .rien }
    if case .decimal = a { return try calculDecimalHumalis(operateur, a, b, ligne) }
    if case .decimal = b { return try calculDecimalHumalis(operateur, a, b, ligne) }
    let x = a.enNombre, y = b.enNombre
    switch operateur {
    case "+": return .nombre(x + y)
    case "-": return .nombre(x - y)
    case "*": return .nombre(x * y)
    default:
        if y == 0 { throw ErreurHumalis.refus("division par zéro (ligne \(ligne)).") }
        return .nombre(x / y)
    }
}

private func calculDecimalHumalis(_ operateur: String, _ a: ValeurHumalis, _ b: ValeurHumalis, _ ligne: Int) throws -> ValeurHumalis {
    let x = try enDecimalHumalisEssai(a), y = try enDecimalHumalisEssai(b)
    switch operateur {
    case "+": return .decimal(try additionDecimaleHumalisEssai(x, y))
    case "-": return .decimal(try soustractionDecimaleHumalisEssai(x, y))
    case "*": return .decimal(try produitDecimalHumalisEssai(x, y))
    default:
        if comparerDecimauxHumalis(y, DecimalHumalis()) == 0 { throw ErreurHumalis.refus("division par zéro (ligne \(ligne)).") }
        return .decimal(try divisionDecimaleHumalisEssai(x, y))
    }
}

func fonctionLigneHumalis(_ nom: String, _ a: [ValeurHumalis], _ chiffres: Int, _ ligne: Int) throws -> ValeurHumalis {
    if a.contains(.rien) { return .rien }
    let x = a[0]
    let texte: String = { if case .texte(let t) = x { return t } else { return x.enTexte } }()
    switch nom {
    case "annee": return .nombre(Double(partiesDeDateHumalis(texte).0))
    case "mois": return .nombre(Double(partiesDeDateHumalis(texte).1))
    case "jourDuMois": return .nombre(Double(partiesDeDateHumalis(texte).2))
    case "jourDeLaSemaine": return .texte(joursHumalis[calendrierUtcHumalis.component(.weekday, from: dateUtcHumalis(texte)) - 1])
    case "debutSemaine":
        let date = dateUtcHumalis(texte)
        let jour = calendrierUtcHumalis.component(.weekday, from: date) - 1
        return .texte(texteDateUtcHumalis(calendrierUtcHumalis.date(byAdding: .day, value: -((jour + 6) % 7), to: date)!))
    case "debutMois": return .texte(String(texte.prefix(8)) + "01")
    case "debutAnnee": return .texte(String(texte.prefix(5)) + "01-01")
    case "arrondi":
        let facteur = pow(10.0, Double(chiffres))
        return .nombre(signeHumalis(x.enNombre) * (abs(x.enNombre) * facteur).rounded(.toNearestOrAwayFromZero) / facteur)
    case "majuscules": return .texte(texte.uppercased(with: Locale(identifier: "fr")))
    case "minuscules": return .texte(texte.lowercased(with: Locale(identifier: "fr")))
    case "longueur": return .nombre(Double(texte.unicodeScalars.count))
    case "valeurAbsolue": return .nombre(abs(x.enNombre))
    case "arrondiInferieur": return .nombre(x.enNombre.rounded(.down))
    case "arrondiSuperieur": return .nombre(x.enNombre.rounded(.up))
    case "puissance": return .nombre(pow(x.enNombre, a[1].enNombre))
    case "racine":
        if x.enNombre < 0 { throw ErreurHumalis.refus("la racine d'un nombre négatif n'existe pas (ligne \(ligne)).") }
        return .nombre(x.enNombre.squareRoot())
    case "reste":
        if a[1].enNombre == 0 { throw ErreurHumalis.refus("division par zéro (ligne \(ligne)).") }
        return .nombre(x.enNombre.truncatingRemainder(dividingBy: a[1].enNombre))
    case "quotient":
        if a[1].enNombre == 0 { throw ErreurHumalis.refus("division par zéro (ligne \(ligne)).") }
        return .nombre((x.enNombre / a[1].enNombre).rounded(.towardZero))
    case "enDecimal": return .decimal(try enDecimalHumalisEssai(x))
    case "enNombre": if case .decimal(let d) = x { return .nombre(d.enNombre) } else { return x }
    default: throw ErreurHumalis.refus("fonction de ligne inconnue : \(nom)")
    }
}

func decalerLigneHumalis(_ d: ValeurHumalis, _ n: ValeurHumalis, _ unite: String, _ signe: Int) -> ValeurHumalis {
    guard case .texte(let texte) = d, n != .rien else { return .rien }
    let pas = Int(entierLoinDeZeroHumalis(n.enNombre)) * signe
    let date = dateUtcHumalis(texte)
    if unite == "mois" {
        // Le jour reste le même, ramené au dernier jour du mois s'il n'existe pas (31 janvier + 1 mois → 28 février).
        let (a, m, j) = partiesDeDateHumalis(texte)
        let premier = calendrierUtcHumalis.date(byAdding: .month, value: pas, to: calendrierUtcHumalis.date(from: DateComponents(year: a, month: m, day: 1))!)!
        let dernier = calendrierUtcHumalis.range(of: .day, in: .month, for: premier)!.count
        return .texte(texteDateUtcHumalis(calendrierUtcHumalis.date(byAdding: .day, value: min(j, dernier) - 1, to: premier)!))
    }
    return .texte(texteDateUtcHumalis(calendrierUtcHumalis.date(byAdding: .day, value: pas * (unite == "semaines" ? 7 : 1), to: date)!))
}

/** Deux valeurs égales au sens d'une ligne : la valeur exacte pour deux décimaux. */
func egalesHumalis(_ a: ValeurHumalis, _ b: ValeurHumalis) -> Bool {
    if case .decimal(let x) = a, case .decimal(let y) = b { return comparerDecimauxHumalis(x, y) == 0 }
    return a == b
}

/** « est » et « est different de » comparent aussi les manques ; une autre comparaison avec un manque est fausse. */
func compareLigneHumalis(_ operateur: String, _ a: ValeurHumalis, _ b: ValeurHumalis) -> Bool {
    switch operateur {
    case "egal": return egalesHumalis(a, b)
    case "different": return !egalesHumalis(a, b)
    case "rien": return a == .rien
    case "vide": return a == .texte("")
    case "vrai": return a == .booleen(true)
    case "faux": return a == .booleen(false)
    default: break
    }
    if a == .rien || b == .rien { return false }
    if operateur == "contient" || operateur == "commencePar" || operateur == "finitPar" {
        let x = texteJsHumalis(a), y = texteJsHumalis(b)
        return operateur == "contient" ? (y.isEmpty || x.contains(y)) : operateur == "commencePar" ? x.hasPrefix(y) : x.hasSuffix(y)
    }
    let c = Double(comparerValeursTableauHumalis(a, b, ""))
    switch operateur {
    case "inferieur": return c < 0
    case "superieur": return c > 0
    case "inferieurOuEgal": return c <= 0
    case "superieurOuEgal": return c >= 0
    default: return false
    }
}

/**
 * Un calcul sur un groupe : les manques sont ignorés ; une somme sans valeur vaut 0, les autres calculs rien.
 * « decimal » : des décimaux, calculés exactement (la somme d'abord, puis la règle de Humalis).
 */
func agregerHumalis(_ operation: String, _ valeurs: [ValeurHumalis], _ decimal: Bool) throws -> ValeurHumalis {
    let presentes = valeurs.filter { $0 != .rien }
    if operation == "nombre" { return .nombre(Double(presentes.count)) }
    if decimal {
        let d = try presentes.map { try enDecimalHumalisEssai($0) }
        if operation == "somme" { return .decimal(try agregatDecimalHumalisEssai(d, "somme")) }
        return d.isEmpty ? .rien : .decimal(try agregatDecimalHumalisEssai(d, operation))
    }
    if operation == "somme" {
        var s = 0.0
        for x in presentes { s += x.enNombre }
        return .nombre(s)
    }
    if presentes.isEmpty { return .rien }
    switch operation {
    case "moyenne":
        var s = 0.0
        for x in presentes { s += x.enNombre }
        return .nombre(s / Double(presentes.count))
    case "minimum", "maximum":
        var extreme = presentes[0]
        for x in presentes.dropFirst() {
            let c = comparerValeursTableauHumalis(x, extreme, "")
            if operation == "minimum" ? c < 0 : c > 0 { extreme = x }
        }
        return extreme
    case "mediane": return .nombre(quantileHumalis(presentes.map(\.enNombre), 0.5))
    case "ecartType":
        // L'algorithme de Welford, comme stddev_pop de DuckDB et le programme Node.
        var n = 0.0, moyenne = 0.0, m2 = 0.0
        for x in presentes.map(\.enNombre) {
            n += 1
            let ecart = x - moyenne
            moyenne += ecart / n
            m2 += ecart * (x - moyenne)
        }
        return .nombre((m2 / n).squareRoot())
    default: throw ErreurHumalis.refus("calcul inconnu : \(operation)")
    }
}

/** Le quantile continu (interpolation linéaire), lo × (1 - d) + hi × d, comme quantile_cont et le programme Node. */
func quantileHumalis(_ valeurs: [Double], _ q: Double) -> Double {
    let tries = valeurs.sorted()
    let position = Double(tries.count - 1) * q
    let bas = Int(position.rounded(.down)), haut = Int(position.rounded(.up))
    let d = position - Double(bas)
    return bas == haut ? tries[bas] : tries[bas] * (1 - d) + tries[haut] * d
}

private let ordreFrancaisHumalis = Locale(identifier: "fr")

/** Un texte comme JavaScript l'écrit (String(x)) : un nombre par ses chiffres, un décimal comme il s'affiche. */
func texteJsHumalis(_ x: ValeurHumalis) -> String {
    switch x {
    case .nombre(let n): return texteNombreJsHumalis(n)
    case .booleen(let b): return b ? "true" : "false"
    case .decimal(let d): return d.enTexteHumalis
    case .texte(let t): return t
    default: return x.enTexte
    }
}

/**
 * L'ordre d'un tri : les textes d'une colonne de textes dans l'ordre français ; les autres textes (des dates) dans
 * l'ordre de leurs unités UTF-16, comme « < » en JavaScript ; les manques à la fin dans les deux sens.
 */
func comparerValeursTableauHumalis(_ a: ValeurHumalis, _ b: ValeurHumalis, _ type: String) -> Int {
    let ma = a == .rien, mb = b == .rien
    if ma || mb { return ma && mb ? 0 : ma ? 1 : -1 }
    switch (a, b) {
    case (.texte(let x), .texte(let y)):
        if type != "texte" { return x == y ? 0 : Array(x.utf16).lexicographicallyPrecedes(Array(y.utf16)) ? -1 : 1 }
        switch x.compare(y, options: [], range: nil, locale: ordreFrancaisHumalis) {
        case .orderedAscending: return -1
        case .orderedDescending: return 1
        default: return 0
        }
    case (.decimal(let x), .decimal(let y)): return Int(comparerDecimauxHumalis(x, y))
    case (.booleen(let x), .booleen(let y)): return x == y ? 0 : x ? 1 : -1
    default:
        let x = a.enNombre, y = b.enNombre
        return x < y ? -1 : x > y ? 1 : 0
    }
}

/** La clé d'une valeur dans un groupe ou une jointure : un décimal par sa valeur (0,10 = 0,1). */
func cleDeValeurHumalis(_ x: ValeurHumalis) -> String {
    switch x {
    case .rien: return "r"
    case .booleen(let b): return b ? "v" : "f"
    case .nombre(let n): return "n" + texteNombreJsHumalis(n)
    case .decimal(let d): return "d" + d.canonique
    case .texte(let t): return "t" + t
    default: return "x" + x.enTexte
    }
}

/** Le nom d'une colonne d'un tableau croisé, tiré d'une valeur. */
func nomDEnTeteHumalis(_ x: ValeurHumalis) -> String {
    switch x {
    case .booleen(let b): return b ? "vrai" : "faux"
    case .nombre(let n): return texteNombreJsHumalis(n)
    case .decimal(let d): return d.enTexteHumalis
    case .texte(let t): return t
    default: return x.enTexte
    }
}

// ─── Les fichiers : noms, séparateur, cases ──────────────────────────────

func formatDuCheminHumalis(_ chemin: String) -> String {
    let bas = chemin.lowercased()
    if bas.hasSuffix(".csv") || bas.hasSuffix(".tsv") || bas.hasSuffix(".txt") { return "csv" }
    if bas.hasSuffix(".parquet") { return "parquet" }
    if bas.hasSuffix(".json") || bas.hasSuffix(".jsonl") || bas.hasSuffix(".ndjson") { return "json" }
    return ""
}

/** Un nom de colonne en nom Humalis, comme le compilateur (« Prix TTC (€) » → prix_ttc). */
func nomDeColonneHumalis(_ brut: String, _ rang: Int, _ pris: inout Set<String>) -> String {
    let sansAccent = String(String.UnicodeScalarView(brut.decomposedStringWithCanonicalMapping.unicodeScalars.filter { !(0x300...0x36F).contains($0.value) }))
    let bas = sansAccent.lowercased().replacingOccurrences(of: "œ", with: "oe").replacingOccurrences(of: "æ", with: "ae")
    var nom = ""
    var tiret = false
    for s in bas.unicodeScalars {
        if ("a"..."z").contains(s) || ("0"..."9").contains(s) || s == "_" {
            if s == "_" { if !tiret { nom.unicodeScalars.append(s) }; tiret = true } else { nom.unicodeScalars.append(s); tiret = false }
        } else if !tiret { nom += "_"; tiret = true }
    }
    while nom.hasPrefix("_") { nom.removeFirst() }
    while nom.hasSuffix("_") { nom.removeLast() }
    if nom.isEmpty { nom = "colonne_\(rang)" }
    if let premier = nom.unicodeScalars.first, ("0"..."9").contains(premier) { nom = "c_" + nom }
    var unique = nom
    var n = 2
    while pris.contains(unique) { unique = "\(nom)_\(n)"; n += 1 }
    pris.insert(unique)
    return unique
}

/** Le séparateur d'un CSV : le plus fréquent de la première ligne, hors guillemets (« ; » d'abord à égalité). */
func devinerSeparateurHumalis(_ premiere: String) -> Unicode.Scalar {
    let candidats: [Unicode.Scalar] = [";", ",", "\t", "|"]
    var comptes: [Unicode.Scalar: Int] = [";": 0, ",": 0, "\t": 0, "|": 0]
    var dansGuillemets = false
    for c in premiere.unicodeScalars {
        if c == "\"" { dansGuillemets.toggle() } else if !dansGuillemets, comptes[c] != nil { comptes[c]! += 1 }
    }
    var meilleur: Unicode.Scalar = ";"
    for c in candidats where comptes[c]! > comptes[meilleur]! { meilleur = c }
    return comptes[meilleur]! > 0 ? meilleur : ","
}

/** Les cases d'un CSV, ligne par ligne (guillemets doublés, retours à la ligne dans les guillemets). */
func decouperCsvHumalis(_ texte: String, _ separateur: Unicode.Scalar, _ maximum: Int) -> [[String]] {
    var lignes: [[String]] = []
    var ligne: [String] = []
    var caseLue = String.UnicodeScalarView()
    var dansGuillemets = false
    let s = Array(texte.unicodeScalars)
    var i = s.first == "\u{FEFF}" ? 1 : 0
    while i < s.count && lignes.count < maximum {
        let c = s[i]
        if dansGuillemets {
            if c == "\"" && i + 1 < s.count && s[i + 1] == "\"" { caseLue.append("\""); i += 1 }
            else if c == "\"" { dansGuillemets = false }
            else { caseLue.append(c) }
        } else if c == "\"" && caseLue.isEmpty { dansGuillemets = true }
        else if c == separateur { ligne.append(String(caseLue)); caseLue = String.UnicodeScalarView() }
        else if c == "\n" || c == "\r" {
            if c == "\r" && i + 1 < s.count && s[i + 1] == "\n" { i += 1 }
            ligne.append(String(caseLue))
            caseLue = String.UnicodeScalarView()
            if !(ligne.count == 1 && ligne[0].isEmpty) { lignes.append(ligne) }
            ligne = []
        } else { caseLue.append(c) }
        i += 1
    }
    if lignes.count < maximum && (!caseLue.isEmpty || !ligne.isEmpty) {
        ligne.append(String(caseLue))
        lignes.append(ligne)
    }
    return lignes
}

private func correspondHumalis(_ texte: String, _ motif: String) -> Bool {
    texte.range(of: motif, options: .regularExpression) != nil
}

/** Une case lue dans un fichier, dans le type de sa colonne ; une case vide est un manque (un texte vide pour un texte). */
func valeurDeCaseHumalis(_ brute: String, _ type: String, _ virgule: Bool, _ ou: String, _ ligne: Int) throws -> ValeurHumalis {
    if type == "texte" { return .texte(brute) }
    let c = brute.trimmingCharacters(in: .whitespacesAndNewlines)
    if c.isEmpty { return .rien }
    func refus(_ quoi: String) -> ErreurHumalis { .refus("\(ou) : « \(brute) » n’est pas \(quoi) (ligne \(ligne)).") }
    switch type {
    case "entier":
        guard correspondHumalis(c, #"\A[+-]?[0-9]+\z"#), let n = Double(c), abs(n) <= 9007199254740991 else { throw refus("un nombre entier") }
        return .nombre(n)
    case "nombre":
        let texte = virgule ? c.replacingOccurrences(of: ",", with: ".") : c
        guard correspondHumalis(texte, #"\A[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\z"#), !(virgule && c.contains(".")), let n = Double(texte) else { throw refus("un nombre") }
        return .nombre(n)
    case "decimal":
        let motif = virgule ? #"\A[+-]?([0-9]+(,[0-9]*)?|,[0-9]+)\z"# : #"\A[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)\z"#
        guard correspondHumalis(c, motif) else { throw refus("un nombre décimal") }
        var texte = c.replacingOccurrences(of: ",", with: ".")
        if texte.hasSuffix(".") { texte.removeLast() }
        if texte.hasPrefix(".") || texte.hasPrefix("-.") || texte.hasPrefix("+.") { texte = texte.replacingOccurrences(of: ".", with: "0.") }
        return .decimal(try enDecimalHumalisEssai(.texte(texte)))
    case "date":
        let (a, m, j) = partiesDeDateHumalis(c)
        guard correspondHumalis(c, #"\A[0-9]{4}-[0-9]{2}-[0-9]{2}\z"#), m >= 1, m <= 12, j >= 1,
              j <= calendrierUtcHumalis.range(of: .day, in: .month, for: calendrierUtcHumalis.date(from: DateComponents(year: a, month: m, day: 1))!)!.count else {
            throw refus("une date (AAAA-MM-JJ)")
        }
        return .texte(c)
    case "booleen":
        let bas = c.lowercased()
        guard bas == "true" || bas == "false" else { throw refus("un booléen (true ou false)") }
        return .booleen(bas == "true")
    default: return .texte(brute)
    }
}

// ─── Les nombres et les textes écrits comme en JavaScript ────────────────

/**
 * Un nombre écrit comme JavaScript l'écrit (String(x)) : les chiffres les plus courts qui redonnent le nombre (ceux
 * de Swift), puis la forme de JavaScript (1e+21, 1e-7, 0.000001, 100).
 */
func texteNombreJsHumalis(_ x: Double) -> String {
    if x.isNaN { return "NaN" }
    if x.isInfinite { return x < 0 ? "-Infinity" : "Infinity" }
    if x == 0 { return "0" }
    let ecrit = "\(abs(x))"
    var mantisse = Substring(ecrit)
    var exposant = 0
    if let e = ecrit.firstIndex(where: { $0 == "e" || $0 == "E" }) {
        mantisse = ecrit[..<e]
        exposant = Int(ecrit[ecrit.index(after: e)...]) ?? 0
    }
    let morceaux = mantisse.split(separator: ".", omittingEmptySubsequences: false)
    var chiffres = String(morceaux[0]) + (morceaux.count > 1 ? String(morceaux[1]) : "")
    var n = morceaux[0].count + exposant
    while chiffres.count > 1 && chiffres.hasPrefix("0") { chiffres.removeFirst(); n -= 1 }
    while chiffres.count > 1 && chiffres.hasSuffix("0") { chiffres.removeLast() }
    let k = chiffres.count
    var texte: String
    if k <= n && n <= 21 { texte = chiffres + String(repeating: "0", count: n - k) }
    else if 0 < n && n <= 21 { texte = String(chiffres.prefix(n)) + "." + String(chiffres.dropFirst(n)) }
    else if -6 < n && n <= 0 { texte = "0." + String(repeating: "0", count: -n) + chiffres }
    else {
        let e = n - 1
        let signe = e >= 0 ? "+" : "-"
        texte = (k == 1 ? chiffres : String(chiffres.prefix(1)) + "." + String(chiffres.dropFirst())) + "e" + signe + String(abs(e))
    }
    return x < 0 ? "-" + texte : texte
}

/** Un texte en JSON, échappé comme JSON.stringify. */
func jsonTexteHumalis(_ t: String) -> String {
    var sortie = "\""
    for s in t.unicodeScalars {
        switch s {
        case "\"": sortie += "\\\""
        case "\\": sortie += "\\\\"
        case "\n": sortie += "\\n"
        case "\r": sortie += "\\r"
        case "\t": sortie += "\\t"
        case "\u{08}": sortie += "\\b"
        case "\u{0C}": sortie += "\\f"
        default:
            if s.value < 0x20 { sortie += String(format: "\\u%04x", s.value) } else { sortie.unicodeScalars.append(s) }
        }
    }
    return sortie + "\""
}

/** Une case d'un JSON écrit : un décimal en texte canonique (« "12.5" »), comme partout dans Humalis. */
func jsonValeurTableauHumalis(_ x: ValeurHumalis) -> String {
    switch x {
    case .rien: return "null"
    case .booleen(let b): return b ? "true" : "false"
    case .nombre(let n): return n.isFinite ? texteNombreJsHumalis(n) : "null"
    case .decimal(let d): return jsonTexteHumalis(d.canonique)
    case .texte(let t): return jsonTexteHumalis(t)
    default: return enJsonHumalis(x)
    }
}

/** Une valeur JSON lue (un message d'erreur la montre telle quelle). */
func jsonDeHumalis(_ x: Any) -> String {
    if let t = x as? String { return jsonTexteHumalis(t) }
    if let n = x as? NSNumber { return CFGetTypeID(n) == CFBooleanGetTypeID() ? (n.boolValue ? "true" : "false") : texteNombreJsHumalis(n.doubleValue) }
    guard let donnees = try? JSONSerialization.data(withJSONObject: x, options: [.fragmentsAllowed, .withoutEscapingSlashes]) else { return "null" }
    return String(decoding: donnees, as: UTF8.self)
}

/** Une case d'un CSV écrit : « ; » entre les cases, virgule décimale, guillemets si besoin. */
func caseCsvHumalis(_ x: ValeurHumalis) -> String {
    switch x {
    case .rien: return ""
    case .nombre(let n): return remplacerPremierPointHumalis(texteNombreJsHumalis(n))
    case .decimal(let d): return remplacerPremierPointHumalis(d.canonique)
    case .booleen(let b): return b ? "true" : "false"
    default:
        let texte = x.enTexte
        if texte.unicodeScalars.contains(where: { $0 == ";" || $0 == "\"" || $0 == "\r" || $0 == "\n" }) {
            return "\"" + texte.replacingOccurrences(of: "\"", with: "\"\"") + "\""
        }
        return texte
    }
}

private func remplacerPremierPointHumalis(_ t: String) -> String {
    guard let point = t.firstIndex(of: ".") else { return t }
    return t.replacingCharacters(in: point...point, with: ",")
}
`;

/**
 * Les tableaux de données dans une page (D10) : l'état d'un calcul de tableau, le calcul hors du fil principal, les
 * fichiers lus (ressources de l'application ou fichier choisi), les lectures sûres du corps de la page, et l'élément
 * « tableau t par 50 ».
 */
export const TABLEAUX_PAGE_SWIFT = String.raw`// Produit par Humalis : les tableaux de données dans les pages.
import SwiftUI

/** L'état d'un calcul de tableau de la page : « bilan est en chargement », « erreur de bilan ». */
struct EtatCalculHumalis: Hashable, Sendable {
    enum Statut: Hashable, Sendable { case repos, chargement, erreur, introuvable }
    var statut: Statut = .repos
    var message: String = ""

    /** L'état de ce qui dépend de plusieurs calculs : une erreur d'abord, puis un chargement. */
    static func reunir(_ etats: [EtatCalculHumalis]) -> EtatCalculHumalis {
        etats.first { $0.statut == .erreur } ?? etats.first { $0.statut == .chargement } ?? EtatCalculHumalis()
    }
}

/** Rien à montrer encore : un tableau d'entrée pas encore calculé, ou « lire tableau choisi » sans fichier choisi. */
struct RienAMontrerHumalis: Error {}

/** Le tableau d'un calcul de la page, s'il est calculé. */
func tableauPresentHumalis(_ t: DonneesTableauHumalis?) throws -> DonneesTableauHumalis {
    guard let t else { throw RienAMontrerHumalis() }
    return t
}

/**
 * Le fichier que lit « lire tableau » dans une page : un fichier joint à l'application (sous le même nom, les
 * caractères autres que lettres, chiffres, « . », « _ » et « - » remplacés par « _ »), ou le fichier choisi.
 */
func cheminTableauHumalis(_ v: ValeurHumalis) throws -> ValeurHumalis {
    switch v {
    case .texte(let chemin):
        let propre = chemin.hasPrefix("./") ? String(chemin.dropFirst(2)) : chemin
        let permis = Set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-".unicodeScalars)
        let nom = String(String.UnicodeScalarView(propre.unicodeScalars.map { permis.contains($0) ? $0 : "_" }))
        if let url = Bundle.main.url(forResource: nom, withExtension: nil) { return .texte(url.path) }
        return v
    case .fiche:
        if case .texte(let adresse) = v["url"], let url = URL(string: adresse), url.isFileURL { return .texte(url.path) }
        throw RienAMontrerHumalis()
    case .rien:
        throw RienAMontrerHumalis()
    default:
        return v
    }
}

/** Calcule un tableau hors du fil principal : l'écran ne se fige pas ; ses lignes restent en mémoire. */
func calculerTableauHumalis(_ t: DonneesTableauHumalis) async throws -> DonneesTableauHumalis {
    try await Task.detached(priority: .userInitiated) {
        _ = try t.lignes()
        return t
    }.value
}

extension DonneesTableauHumalis {
    /** Une lecture : « nombre de t », « t.prix », « somme de t.prix », « nombre de manquants de t.c », la fiche, la liste. */
    func lu(_ genre: String, _ colonne: String = "", _ operation: String = "") throws -> ValeurHumalis {
        switch genre {
        case "nombre": return .nombre(Double(try nombre()))
        case "colonne": return .liste(try self.colonne(colonne))
        case "agregat": return try agregat(operation, colonne)
        case "manquants": return .nombre(Double(try manquants(colonne)))
        case "fiche": return try premiereFiche()
        default: return .liste(try enListe())
        }
    }
}

/** Une lecture dans le corps de la page : rien tant que le tableau se calcule (son erreur se lit par « erreur de »). */
func lectureTableauHumalis(_ lire: () throws -> ValeurHumalis) -> ValeurHumalis {
    (try? lire()) ?? .rien
}

/** Un tableau écrit dans le corps de la page (« tableau trier t par prix par 50 ») : nil tant qu'il n'est pas prêt. */
func tableauSurHumalis(_ construire: () throws -> DonneesTableauHumalis) -> DonneesTableauHumalis? {
    try? construire()
}

/**
 * « tableau t par 50 » : une grille, une ligne d'en-têtes nommés par les colonnes, les nombres à droite, parPage
 * lignes puis « Voir plus » ; « Chargement… » le temps du calcul, et son erreur s'il en a une.
 */
struct TableauDonneesHumalis: View {
    let tableau: DonneesTableauHumalis?
    var etat = EtatCalculHumalis()
    let parPage: Int
    @State private var pages = 1

    private func estNombre(_ c: ColonneTableauHumalis) -> Bool { ["nombre", "entier", "decimal"].contains(c.type) }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if etat.statut == .erreur {
                Text(etat.message).foregroundStyle(.red)
            } else if let tableau, let lignes = try? tableau.lignes() {
                let montrees = Array(lignes.prefix(max(1, pages) * parPage))
                ScrollView(.horizontal) {
                    Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 6) {
                        GridRow {
                            ForEach(tableau.colonnes, id: \.nom) { c in
                                Text(c.nom).fontWeight(.semibold).gridColumnAlignment(estNombre(c) ? .trailing : .leading)
                            }
                        }
                        .accessibilityElement(children: .combine)
                        .accessibilityAddTraits(.isHeader)
                        Divider()
                        ForEach(Array(montrees.enumerated()), id: \.offset) { _, ligne in
                            GridRow {
                                ForEach(tableau.colonnes, id: \.nom) { c in
                                    Text((ligne[c.nom] ?? .rien).enTexte).monospacedDigit()
                                }
                            }
                            .accessibilityElement(children: .combine)
                        }
                    }
                    .padding(.vertical, 4)
                }
                .opacity(etat.statut == .chargement ? 0.5 : 1)
                if lignes.count > montrees.count {
                    Text("\(formaterNombre(Double(montrees.count))) lignes sur \(formaterNombre(Double(lignes.count)))").foregroundStyle(.secondary)
                    Button("Voir plus") { pages += 1 }
                }
            } else if etat.statut == .chargement {
                ProgressView("Chargement…")
            }
        }
        .onChange(of: tableau.map(ObjectIdentifier.init)) { pages = 1 }
    }
}
`;
