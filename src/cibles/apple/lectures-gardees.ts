/**
 * « pages gardees sur l'appareil », sur iPhone, iPad et Mac : ce que les pages ont lu reste sur l'appareil, chiffré, pour ce compte
 * seulement. Une page déjà lue, ou préparée d'avance, se montre dès sa première image ; le serveur répond derrière.
 */
import type { Application } from '../../ri/types.js';

export const LECTURES_GARDEES_SWIFT = String.raw`// Produit par Humalis : « pages gardees sur l'appareil ».
import CryptoKit
import Foundation
import Network
#if os(iOS)
import UIKit
#endif

/** Les fichiers des lectures, l'un après l'autre : un effacement passe toujours après les écritures déjà demandées. */
private enum FichiersDesLectures {
    static let file = DispatchQueue(label: "humalis.lectures", qos: .userInitiated)
    static let cleDuCoffre = "humalis.lectures"
    static let entrees = 400, octets = 40_000_000, uneEntree = 2_000_000
    static let jours: TimeInterval = 30 * 24 * 3600

    static var dossier: URL? {
        FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first?.appendingPathComponent(Bundle.main.bundleIdentifier ?? "humalis").appendingPathComponent("humalis-lectures")
    }

    /** La clé des fichiers, elle-même au trousseau : effacée, plus rien ne se relit. */
    static func cle(creer: Bool) -> SymmetricKey? {
        if let gardee = Coffre.lire(cleDuCoffre) { return SymmetricKey(data: gardee) }
        guard creer else { return nil }
        let neuve = SymmetricKey(size: .bits256)
        Coffre.ecrire(cleDuCoffre, neuve.withUnsafeBytes { Data($0) })
        return neuve
    }

    static func lire(_ nom: String) async -> (ValeurHumalis, Date)? {
        await withCheckedContinuation { suite in
            file.async {
                guard let url = dossier?.appendingPathComponent(nom), let donnees = try? Data(contentsOf: url), let cle = cle(creer: false),
                      let boite = try? AES.GCM.SealedBox(combined: donnees),
                      // Le nom du fichier est vérifié avec son contenu : une réponse ne se fait pas passer pour une autre.
                      let clair = try? AES.GCM.open(boite, using: cle, authenticating: Data(nom.utf8)), clair.count > 8 else { return suite.resume(returning: nil) }
                let secondes = Double(bitPattern: clair.prefix(8).reduce(UInt64(0)) { $0 << 8 | UInt64($1) })
                let lueA = Date(timeIntervalSince1970: secondes)
                guard Date().timeIntervalSince(lueA) < jours, let valeur = try? JSONDecoder().decode(ValeurHumalis.self, from: clair.dropFirst(8)) else {
                    try? FileManager.default.removeItem(at: url)
                    return suite.resume(returning: nil)
                }
                try? FileManager.default.setAttributes([.modificationDate: Date()], ofItemAtPath: url.path)
                suite.resume(returning: (valeur, lueA))
            }
        }
    }

    static func ecrire(_ nom: String, _ valeur: ValeurHumalis, _ lueA: Date, encore: @escaping @Sendable () -> Bool) {
        file.async {
            guard encore(), var dossier, let json = try? JSONEncoder().encode(valeur) else { return }
            let url = dossier.appendingPathComponent(nom)
            guard json.count <= uneEntree else { try? FileManager.default.removeItem(at: url); return }
            if !FileManager.default.fileExists(atPath: dossier.path) {
                try? FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
                // Ni dans une sauvegarde, ni sur un autre appareil.
                var valeurs = URLResourceValues()
                valeurs.isExcludedFromBackup = true
                try? dossier.setResourceValues(valeurs)
            }
            let heure = withUnsafeBytes(of: lueA.timeIntervalSince1970.bitPattern.bigEndian) { Data($0) }
            guard let cle = cle(creer: true), let scellee = try? AES.GCM.seal(heure + json, using: cle, authenticating: Data(nom.utf8)).combined, encore() else { return }
            #if os(iOS)
            try? scellee.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
            #else
            try? scellee.write(to: url, options: .atomic)
            #endif
        }
    }

    static func effacer(_ nom: String) {
        file.async { if let url = dossier?.appendingPathComponent(nom) { try? FileManager.default.removeItem(at: url) } }
    }

    static func toutEffacer() {
        Coffre.effacer(cleDuCoffre)
        file.async {
            Coffre.effacer(cleDuCoffre)
            if let dossier { try? FileManager.default.removeItem(at: dossier) }
        }
    }

    /** Les moins lues partent d'abord. */
    static func menage() {
        file.async {
            guard let dossier, let tous = try? FileManager.default.contentsOfDirectory(at: dossier, includingPropertiesForKeys: [.contentModificationDateKey, .fileSizeKey]) else { return }
            let lus = tous.map { url in (url, try? url.resourceValues(forKeys: [.contentModificationDateKey, .fileSizeKey])) }
                .sorted { ($0.1?.contentModificationDate ?? .distantPast) > ($1.1?.contentModificationDate ?? .distantPast) }
            var total = 0
            for (i, (url, valeurs)) in lus.enumerated() {
                total += valeurs?.fileSize ?? 0
                if i >= entrees || total > octets { try? FileManager.default.removeItem(at: url) }
            }
        }
    }
}

/** Le numéro de la session en cours, lu aussi par le fil des fichiers. */
private final class EpoqueDesLectures: @unchecked Sendable {
    private let verrou = NSLock()
    private var numero = 0
    var valeur: Int { verrou.withLock { numero } }
    func suivante() { verrou.withLock { numero += 1 } }
}

@MainActor final class LecturesGardees {
    static let commun = LecturesGardees()
    struct Lue { let valeur: ValeurHumalis; let lueA: Date }

    private var memoire: [String: Lue] = [:]
    private var ordre: [String] = []
    private let epoque = EpoqueDesLectures()
    /** Le dernier envoi réussi : ce qui a été lu avant est à vérifier. */
    private(set) var dernierEnvoi = Date.distantPast
    private var enCours = 0
    private var derniereDemande = Date.distantPast
    /** Le message « le serveur ne répond pas », tant qu'il est à l'écran, et s'il dit déjà une date. */
    private var avis: String?
    private var avisDate = false
    private var ditA = Date.distantPast

    private init() { Session.commun.quandSessionFermee.append { LecturesGardees.commun.toutOublier() } }

    /** Un envoi a réussi : ce qui est gardé a pu changer. */
    func envoiReussi() { dernierEnvoi = Date() }

    /** « relire apres … » : le temps pendant lequel ce qui est gardé suffit, sans rien redemander. */
    static var fraicheur: TimeInterval = 2
    private var neufDepuis = Date.distantPast
    /** « relire la page » : ce qui a été lu avant ne suffit plus. */
    func demanderDuNeuf() { neufDepuis = Date() }
    fileprivate func fraiche(_ lueA: Date) -> Bool { lueA > neufDepuis && Date().timeIntervalSince(lueA) < Self.fraicheur }

    /** Le compte, l'adresse entière et ses filtres ; rien sans personne connectée. */
    private func cle(_ adresse: String, _ id: String?, _ source: SourceHumalis?, _ filtres: [(String, String)], _ dans: String?) -> String? {
        guard let compte = Session.commun.compteConnecte, !compte.isEmpty, let url = Serveur.commun.adresseDeLecture(adresse, id: id, source: source, filtres: filtres) else { return nil }
        let tout = [compte, source?.nom ?? "", url, dans ?? "", Configuration.langueEnvoyee].joined(separator: "\n")
        return SHA256.hash(data: Data(tout.utf8)).map { String(format: "%02x", $0) }.joined()
    }

    private func retenir(_ cle: String, _ lue: Lue) {
        if memoire.updateValue(lue, forKey: cle) == nil { ordre.append(cle) }
        if ordre.count > 200 { memoire[ordre.removeFirst()] = nil }
    }

    /** La réponse gardée ; en mémoire, elle est là sans attendre. */
    private func lue(_ cle: String) async -> Lue? {
        if let deja = memoire[cle] { return deja }
        let partie = epoque.valeur
        guard let (valeur, lueA) = await FichiersDesLectures.lire(cle), partie == epoque.valeur else { return nil }
        let lue = Lue(valeur: valeur, lueA: lueA)
        retenir(cle, lue)
        return lue
    }

    private func garder(_ cle: String, _ valeur: ValeurHumalis, _ partie: Int) {
        guard partie == epoque.valeur else { return }
        let lue = Lue(valeur: valeur, lueA: Date())
        retenir(cle, lue)
        let epoque = epoque
        FichiersDesLectures.ecrire(cle, valeur, lue.lueA) { partie == epoque.valeur }
    }

    private func oublier(_ cle: String) {
        memoire[cle] = nil
        ordre.removeAll { $0 == cle }
        FichiersDesLectures.effacer(cle)
    }

    /** La session se ferme, ou le compte change : la clé d'abord, les fichiers ensuite. */
    private func toutOublier() {
        epoque.suivante()
        memoire = [:]
        vaines = [:]
        (coupes, sonde) = ([:], nil)
        ordre = []
        dernierEnvoi = .distantPast
        FichiersDesLectures.toutEffacer()
    }

    /** Pas de réseau, ou un serveur en panne : ce qui est gardé vaut mieux que rien. */
    private func coupure(_ erreur: Error) -> Bool {
        switch erreur as? ErreurHumalis {
        case .sansReseau?: return true
        case .refusDuServeur(_, let statut)?: return statut >= 500
        default: return false
        }
    }

    private func retiree(_ erreur: Error) -> Bool {
        if case .refusDuServeur(_, let statut)? = erreur as? ErreurHumalis { return [401, 403, 404, 410].contains(statut) }
        return false
    }

    /**
     * Un seul message, qui dit de quand datent les données et reste jusqu'au retour du serveur. Sans date : rien n'était gardé.
     * Fermé par la personne, il ne revient pas avant une minute.
     */
    private func direHorsLigne(_ lueA: Date?) {
        let ouvert = avis.flatMap { texte in Messages.commun.liste.first { $0.texte == texte } }
        let texte = "Le serveur ne répond pas." + (lueA.map { " Données du " + $0.formatted(date: .numeric, time: .shortened) + "." } ?? "")
        if let ouvert, ouvert.texte == texte || (lueA == nil && avisDate) { return }
        if ouvert == nil, Date().timeIntervalSince(ditA) < 60 { return }
        ditA = Date()
        if let ouvert { Messages.commun.fermer(ouvert.id) }
        (avis, avisDate) = (texte, lueA != nil)
        Messages.commun.afficher(texte, .info, persistant: true)
        veiller()
    }

    private var guet = false
    private var attendu: Bool { avis != nil || !coupes.isEmpty }
    private func veiller() { if !guet { guet = true; Task { await guetter() } } }
    /** La dernière lecture coupée : c'est elle qu'on refait pour savoir si le serveur répond. */
    private var sonde: (@MainActor () async -> Void)?
    private var coupes: [ObjectIdentifier: Chargement] = [:]

    /**
     * Tant que le serveur ne répond pas, une lecture de temps en temps, sans attendre un geste : toutes les trois secondes la première
     * minute, puis dix, puis trente. Rien derrière une autre application.
     */
    private func guetter() async {
        defer { guet = false }
        var n = 0
        while attendu {
            try? await Task.sleep(for: .seconds(n < 20 ? 3 : n < 45 ? 10 : 30))
            n += 1
            if attendu, devant { await sonde?() }
        }
    }

    private var devant: Bool {
        #if os(iOS) && !HUMALIS_SANS_FENETRE
        return UIApplication.shared.applicationState == .active
        #else
        return true
        #endif
    }

    /** Une lecture sans rien de gardé a échoué sur une coupure : le même message, au lieu d'un deuxième. */
    func coupureDite(_ erreur: Error) -> Bool {
        guard coupure(erreur) else { return false }
        direHorsLigne(nil)
        return true
    }

    /** Le serveur a répondu : le message s'en va. */
    func serveurRevenu() {
        guard attendu else { return }
        let texte = avis
        (avis, ditA) = (nil, .distantPast)
        for message in Messages.commun.liste where message.texte == texte { Messages.commun.fermer(message.id) }
        // La page ouverte se met à jour, sans geste.
        let attendent = coupes.values
        (coupes, sonde) = ([:], nil)
        for c in attendent { Task { await c.reprendre() } }
    }

    private typealias Suivi = @MainActor (EtatRequete) -> Void

    /** Une lecture que le serveur fait vraiment ; sa réponse se garde, un droit retiré l'efface. */
    private func demander(_ cle: String?, _ adresse: String, _ id: String?, _ source: SourceHumalis?, _ filtres: [(String, String)], _ dans: String?, _ suivi: Suivi?) async throws -> ValeurHumalis? {
        let partie = epoque.valeur
        var prive = false
        var etat = EtatRequete()
        enCours += 1
        defer { enCours -= 1; derniereDemande = Date() }
        do {
            let lue = try await Serveur.commun.appel(adresse, comme: ValeurHumalis.self, id: id, source: source, filtres: filtres, dans: dans, suivi: { etat = $0; suivi?($0) }, prive: { prive = $0 })
            if let cle {
                if !prive, etat.statut != .introuvable, let lue { garder(cle, lue, partie) } else { oublier(cle) }
            }
            return lue
        } catch {
            if let cle, retiree(error) { oublier(cle) }
            if coupure(error) { sonde = { [self] in _ = try? await demander(cle, adresse, id, source, filtres, dans, nil) } }
            throw error
        }
    }

    /** Une lecture faite par un geste : le serveur d'abord ; ce qui est gardé seulement s'il ne répond pas. */
    @inline(never) @_semantics("optimize.sil.specialize.generic.never")
    func appel<T: Decodable>(_ adresse: String, comme type: T.Type, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil) async throws -> T? {
        let cle = cle(adresse, id, source, filtres, dans)
        do {
            return try await demander(cle, adresse, id, source, filtres, dans, suivi).flatMap { Serveur.decoder($0, T.self) }
        } catch {
            guard let cle, coupure(error), let gardee = await lue(cle), let valeur = Serveur.decoder(gardee.valeur, T.self) else { throw error }
            direHorsLigne(gardee.lueA)
            suivi?(EtatRequete())
            return valeur
        }
    }

    @inline(never) @_semantics("optimize.sil.specialize.generic.never")
    func lire<T: Decodable>(_ adresse: String, comme type: T.Type, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, horsLigne: Bool = false) async -> T? {
        do { return try await appel(adresse, comme: type, id: id, source: source, filtres: filtres, dans: dans, suivi: suivi) } catch {
            if (horsLigne && raisonDe(error) == pasDeReponse) || Task.isCancelled { return nil }
            if suivi == nil, !coupureDite(error) { Serveur.commun.dire(error) }
            return nil
        }
    }

    /** Ce que le serveur a répondu à une lecture faite derrière une page déjà montrée. */
    private struct Retour { var valeur: ValeurHumalis?; var erreur: Error?; var introuvable: String? }

    /** Les lectures d'un chargement de page. */
    @MainActor final class Chargement {
        private var numero = 0
        private var attendues = 0
        private var change = false
        private var rejeu = false
        private var rejouer: (@MainActor () async -> Void)?
        private var neuves: Set<String> = []
        private var tout: LecturesGardees { .commun }

        nonisolated init() {}

        /** Le chargement part, ou repart avec les réponses neuves. */
        func commencer(_ encore: @escaping @MainActor () async -> Void) {
            rejouer = encore
            if rejeu { return }
            numero += 1
            attendues = 0
            change = false
            neuves = []
            perdues = []
        }

        /** Les lectures que la coupure a manquées, à refaire au retour du serveur ; et la page qui les attend. */
        private var perdues: [@MainActor () async -> Void] = []
        private var page = ""
        private var ici: String { "\(Routeur.commun.chemin)" }

        @inline(never) @_semantics("optimize.sil.specialize.generic.never")
        private func perdre<T: Decodable>(_ genre: String, _ cle: String, _ montree: ValeurHumalis?, _ suivi: (@MainActor (EtatRequete) -> Void)?, _ plusTard: (@MainActor (T) -> Void)?, _ refaire: @escaping @MainActor () async -> Retour) {
            // La suite d'une lecture « peindre » envoie quelque chose : elle ne part pas toute seule.
            if genre == "peindre" { return }
            page = ici
            tout.coupes[ObjectIdentifier(self)] = self
            tout.veiller()
            perdues.append { [self] in
                let partie = numero, retour = await refaire()
                guard partie == numero, retour.erreur == nil, retour.introuvable == nil, page == ici else { return }
                neuves.insert(cle)
                suivi?(EtatRequete())
                guard let neuve = retour.valeur, neuve != montree else { return }
                if genre == "rejouer" { change = true } else if let lue = Serveur.decoder(neuve, T.self) { plusTard?(lue) }
            }
        }

        /** Le serveur est revenu : la page encore ouverte relit ce qui lui a manqué. */
        fileprivate func reprendre() async {
            let aRefaire = perdues
            perdues = []
            guard page == ici else { return }
            let taches = aRefaire.map { une in Task { await une() } }
            for t in taches { await t.value }
            await refaireLeChargement()
        }

        private func refaireLeChargement() async {
            guard attendues == 0, change else { return }
            change = false
            rejeu = true
            await rejouer?()
            rejeu = false
        }

        private func redemander(_ cle: String, _ adresse: String, _ id: String?, _ source: SourceHumalis?, _ filtres: [(String, String)], _ dans: String?) async -> Retour {
            var introuvable: String?
            do {
                let lue = try await tout.demander(cle, adresse, id, source, filtres, dans) { if $0.statut == .introuvable { introuvable = $0.message } }
                return Retour(valeur: lue, introuvable: introuvable)
            } catch { return Retour(erreur: error) }
        }

        /**
         * Ce qui est gardé tout de suite, le serveur derrière. « montrer » : la variable change si la réponse a changé ; « rejouer » : la
         * suite s'en est servie, tout le chargement se refait avec les réponses neuves ; « peindre » : la suite attend le serveur.
         */
        @inline(never) @_semantics("optimize.sil.specialize.generic.never")
        func lireOuEchouer<T: Decodable>(_ genre: String, _ adresse: String, comme type: T.Type, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, horsLigne: Bool = false, vider: (@MainActor () -> Void)? = nil, plusTard: (@MainActor (T) -> Void)? = nil) async throws -> T? {
            let cle = tout.cle(adresse, id, source, filtres, dans)
            guard let cle, let gardee = await tout.lue(cle), let valeur = Serveur.decoder(gardee.valeur, T.self) else {
                do {
                    let lue = try await tout.appel(adresse, comme: type, id: id, source: source, filtres: filtres, dans: dans, suivi: suivi)
                    if let cle { neuves.insert(cle) }
                    return lue
                } catch {
                    if let cle, tout.coupure(error) { perdre(genre, cle, nil, suivi, plusTard) { [self] in await redemander(cle, adresse, id, source, filtres, dans) } }
                    throw error
                }
            }
            let aVerifier = gardee.lueA < tout.dernierEnvoi
            // Deux composants qui lisent la même chose ensemble ne la demandent qu'une fois.
            if neuves.contains(cle) || (!aVerifier && tout.fraiche(gardee.lueA)) {
                neuves.insert(cle)
                suivi?(EtatRequete())
                return valeur
            }
            if genre == "peindre" {
                suivi?(EtatRequete())
                plusTard?(valeur)
            }
            let tout = tout
            let demande = Task { @MainActor in await redemander(cle, adresse, id, source, filtres, dans) }
            // Après un envoi, ou quand la suite envoie quelque chose, la réponse du serveur vaut mieux : elle a le temps d'arriver.
            let vite = genre == "peindre" ? await demande.value : aVerifier ? await auPlus(.milliseconds(400), demande) : nil
            if let vite {
                neuves.insert(cle)
                if let erreur = vite.erreur, tout.coupure(erreur) {
                    tout.direHorsLigne(gardee.lueA)
                    perdre(genre, cle, gardee.valeur, suivi, plusTard) { [self] in await redemander(cle, adresse, id, source, filtres, dans) }
                    suivi?(EtatRequete())
                    return valeur
                }
                if vite.erreur != nil || vite.introuvable != nil {
                    refuser(vite, gardee, suivi, vider, plusTard)
                    if let erreur = vite.erreur { throw erreur }
                    return nil
                }
                suivi?(EtatRequete())
                return vite.valeur.flatMap { Serveur.decoder($0, T.self) } ?? valeur
            }
            suivi?(EtatRequete())
            let partie = numero
            attendues += 1
            Task { @MainActor in
                let retour = await demande.value
                guard partie == numero else { return }
                neuves.insert(cle)
                attendues -= 1
                if let erreur = retour.erreur, tout.coupure(erreur) {
                    tout.direHorsLigne(gardee.lueA)
                    perdre(genre, cle, gardee.valeur, nil, plusTard) { [self] in await redemander(cle, adresse, id, source, filtres, dans) }
                }
                else if retour.erreur != nil || retour.introuvable != nil { refuser(retour, gardee, suivi, vider, plusTard) }
                else if let neuve = retour.valeur, neuve != gardee.valeur {
                    if genre == "rejouer" { change = true } else if let lue = Serveur.decoder(neuve, T.self) { plusTard?(lue) }
                }
                await refaireLeChargement()
            }
            return valeur
        }

        @inline(never) @_semantics("optimize.sil.specialize.generic.never")
        func lire<T: Decodable>(_ genre: String, _ adresse: String, comme type: T.Type, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, horsLigne: Bool = false, vider: (@MainActor () -> Void)? = nil, plusTard: (@MainActor (T) -> Void)? = nil) async -> T? {
            do { return try await lireOuEchouer(genre, adresse, comme: type, id: id, source: source, filtres: filtres, dans: dans, suivi: suivi, horsLigne: horsLigne, vider: vider, plusTard: plusTard) } catch {
                if (horsLigne && raisonDe(error) == pasDeReponse) || Task.isCancelled { return nil }
                if suivi == nil, !tout.coupureDite(error) { Serveur.commun.dire(error) }
                return nil
            }
        }

        private func auPlus(_ duree: Duration, _ demande: Task<Retour, Never>) async -> Retour? {
            let (premier, fin) = AsyncStream.makeStream(of: Retour?.self)
            Task { fin.yield(await demande.value) }
            Task { try? await Task.sleep(for: duree); fin.yield(nil) }
            for await retour in premier { return retour }
            return nil
        }

        /** Un droit retiré, une fiche supprimée : ce qui était montré s'en va, et la page dit pourquoi. */
        @inline(never) @_semantics("optimize.sil.specialize.generic.never")
        private func refuser<T: Decodable>(_ retour: Retour, _ gardee: Lue, _ suivi: (@MainActor (EtatRequete) -> Void)?, _ vider: (@MainActor () -> Void)?, _ plusTard: (@MainActor (T) -> Void)?) {
            if let vider { vider() }
            else if case .liste = gardee.valeur, let vide = Serveur.decoder(ValeurHumalis.liste([]), T.self) { plusTard?(vide) }
            suivi?(EtatRequete(statut: retour.introuvable != nil ? .introuvable : .erreur, message: retour.introuvable ?? retour.erreur.map(raisonDe) ?? ""))
        }
    }

    // ─── Les pages préparées d'avance ───

    private var interrompu = false
    private var demarree = false
    private let reseau = NWPathMonitor()
    private var chemin: NWPath?
    private var reveil: AsyncStream<Void>.Continuation?

    /** Une page qui se charge passe devant : une préparation attend deux secondes de calme. */
    private func calme() async {
        while enCours > 0 || Date().timeIntervalSince(derniereDemande) < 2 { try? await Task.sleep(for: .milliseconds(250)) }
    }

    /** Ni en économie de données ou d'énergie, ni derrière une autre application. */
    private var moment: Bool {
        guard chemin?.status == .satisfied, chemin?.isConstrained != true, !ProcessInfo.processInfo.isLowPowerModeEnabled else { return false }
        return devant
    }

    private var vaines: [String: Date] = [:]

    /** Une lecture d'une page préparée : ce qui est encore frais ne se redemande pas. */
    @inline(never) @_semantics("optimize.sil.specialize.generic.never")
    func preparer<T: Decodable>(_ adresse: String, comme type: T.Type, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil) async -> T? {
        guard let cle = cle(adresse, id, source, filtres, dans) else { return nil }
        let gardee = await lue(cle)
        func rendre(_ v: ValeurHumalis?) -> T? { v.flatMap { Serveur.decoder($0, T.self) } }
        if let gardee, gardee.lueA >= dernierEnvoi, Date().timeIntervalSince(gardee.lueA) < 900 { return rendre(gardee.valeur) }
        // Une réponse que le serveur réserve (« no-store ») ou refuse ne se garde pas : la redemander à chaque page ne servirait à rien.
        if let vaine = vaines[cle], vaine >= dernierEnvoi, Date().timeIntervalSince(vaine) < 900 { return rendre(gardee?.valeur) }
        if interrompu { return rendre(gardee?.valeur) }
        await calme()
        guard moment else { interrompu = true; return rendre(gardee?.valeur) }
        let partie = epoque.valeur
        var prive = false
        do {
            let lue = try await Serveur.commun.appel(adresse, comme: ValeurHumalis.self, id: id, source: source, filtres: filtres, dans: dans, prive: { prive = $0 })
            // Réservée (« no-store »), vide ou introuvable : rien ne se garde, et ce qui l'était d'avant s'en va.
            if !prive, let lue { garder(cle, lue, partie) } else { oublier(cle); vaines[cle] = Date() }
            return rendre(lue)
        } catch {
            if coupure(error) { interrompu = true } else { if retiree(error) { oublier(cle) }; vaines[cle] = Date() }
            return rendre(gardee?.valeur)
        }
    }

    /** Les pages de « preparer », dans l'ordre : à l'ouverture, au retour du réseau, quand une variable dont elles dépendent change, et tous les quarts d'heure. */
    func demarrer(_ pages: [@MainActor () async -> Void], reperes: @escaping @MainActor () -> [ValeurHumalis]) {
        guard !demarree else { return }
        demarree = true
        FichiersDesLectures.menage()
        let (signaux, suite) = AsyncStream.makeStream(of: Void.self, bufferingPolicy: .bufferingNewest(1))
        reveil = suite
        reseau.pathUpdateHandler = { chemin in
            Task { @MainActor in
                let revenu = chemin.status == .satisfied && LecturesGardees.commun.chemin?.status != .satisfied
                LecturesGardees.commun.chemin = chemin
                if revenu { LecturesGardees.commun.reveil?.yield() }
            }
        }
        reseau.start(queue: .global(qos: .utility))
        Task { @MainActor in
            while true { try? await Task.sleep(for: .seconds(900)); suite.yield() }
        }
        // L'espace choisi, un filtre, la personne : changés, les pages se préparent de nouveau.
        Task { @MainActor in
            var vus: [ValeurHumalis] = []
            while true {
                let lus = reperes() + [.texte(Session.commun.compteConnecte ?? "")]
                if lus != vus { vus = lus; suite.yield() }
                try? await Task.sleep(for: .seconds(2))
            }
        }
        Task { @MainActor in
            for await _ in signaux {
                interrompu = false
                guard Session.commun.compteConnecte != nil else { continue }
                for page in pages where !interrompu { await page() }
            }
        }
    }
}
`;

/** Ce que « pages gardees » change dans Serveur.swift : l'adresse d'une lecture, une réponse privée, et l'envoi qui rend les lectures à vérifier. */
export function serveurSwiftAvecLectures(code: string): string {
  const changer = (texte: string, avant: string, apres: string): string => {
    if (!texte.includes(avant)) throw new Error(`Serveur.swift a changé : « ${avant.trim().slice(0, 60)} » n'y est plus (lectures gardées).`);
    return texte.replace(avant, () => apres);
  };
  let t = changer(code, 'suivi: (@MainActor (EtatRequete) -> Void)? = nil, sansReponse: Bool = false) async throws -> T? {', 'suivi: (@MainActor (EtatRequete) -> Void)? = nil, sansReponse: Bool = false, prive: (@MainActor (Bool) -> Void)? = nil) async throws -> T? {');
  t = changer(t, "            // Une réponse qu'aucune variable n'attend n'est pas lue", "            // « Cache-Control: no-store » : rien de cette réponse ne reste sur l'appareil.\n            prive?((reponse.value(forHTTPHeaderField: \"Cache-Control\") ?? \"\").lowercased().contains(\"no-store\"))\n            // Une réponse qu'aucune variable n'attend n'est pas lue");
  t = changer(t, '    private func url(_ adresse: String, id: String?,', '    func adresseDeLecture(_ adresse: String, id: String?, source: SourceHumalis?, filtres: [(String, String)]) -> String? {\n        (try? url(adresse, id: id, source: source, filtres: filtres))?.absoluteString\n    }\n\n    private func url(_ adresse: String, id: String?,');
  t = changer(t, '    fileprivate static func decoder<T: Decodable>', '    static func decoder<T: Decodable>');
  t = changer(t, '    private func dire(_ erreur: Error) {', '    func dire(_ erreur: Error) {');
  t = changer(t, '        retenirCsrf(reponse)\n        return (donnees, reponse)\n', '        retenirCsrf(reponse)\n        if requete.httpMethod != "GET", (200..<300).contains(reponse.statusCode) { LecturesGardees.commun.envoiReussi() }\n        if reponse.statusCode < 500 { LecturesGardees.commun.serveurRevenu() }\n        return (donnees, reponse)\n');
  t = changer(t, '    var jeton: String? { Coffre.lire(Session.cleJeton)', '    /** Le compte de la personne connectée. */\n    var compteConnecte: String? { personne?.id?.enTexte }\n    var jeton: String? { Coffre.lire(Session.cleJeton)');
  t = changer(t, '            if suivi == nil { dire(error) }', '            if suivi == nil, !LecturesGardees.commun.coupureDite(error) { dire(error) }');
  // Une personne déjà connue voit ses pages tout de suite ; la réponse du serveur compte dès qu'elle arrive.
  return changer(t, 'try? await Task.sleep(for: .seconds(3)); fin.finish()', 'try? await Task.sleep(for: .milliseconds(1)); fin.finish()');
}

/** Les textes, nombres et oui ou non partagés que les pages préparées lisent au départ. */
export function reperesDesPreparations(application: Application): string[] {
  const partages = new Set(application.partages.map((p) => p.nom));
  return [...new Set((application.preparations ?? []).flatMap((p) => p.actions.flatMap((a) => (a.type === 'locale' && a.valeur.type === 'variable' && ['texte', 'nombre', 'booleen'].includes(a.typeValeur.genre) ? [a.valeur.nom] : []))))].filter((nom) => partages.has(nom));
}
