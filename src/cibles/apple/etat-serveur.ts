/**
 * « pages gardees sur l'appareil », sur iPhone, iPad et Mac : quand le serveur n'est plus atteint, l'application passe seule hors
 * ligne, et relit seule la page ouverte à son retour. La règle est celle de src/cibles/commun/etat-serveur-js.ts.
 */
import { parleHorsLigne, type PhrasesHorsLigne } from '../../ri/hors-ligne.js';
import { LECTURES_FAITES_SWIFT } from './envois-sources.js';

export const ETAT_SERVEUR_SWIFT = String.raw`// Produit par Humalis : le serveur est-il joignable ?
import Foundation
import Network
#if os(iOS) && !HUMALIS_SANS_FENETRE
import UIKit
#endif

/** Quand l'application est hors ligne, et quand la question se repose. Les heures sont en millisecondes. */
struct RegleHorsLigne {
    private static let groupe = 800.0, fenetre = 30_000.0, suite = 3, poses = [1000.0, 3000.0], relances = [5000.0, 15_000.0, 30_000.0], tenue = 5000.0
    private(set) var horsLigne = false
    /** Ce que l'écran en dit : il tient au moins cinq secondes. */
    private(set) var affiche = false
    /** L'heure de la prochaine question ; rien quand tout va bien, ou pendant une question. */
    private(set) var prochaine: Double?
    private(set) var echecs: [Double] = []
    private(set) var enQuestion = false
    private var posees = 0
    private var change = -Double.infinity

    mutating func poser() { enQuestion = true; prochaine = nil }
    /** Un appel, ou la question, est resté sans réponse du serveur. */
    mutating func echec(_ t: Double, question: Bool = false) {
        if question { enQuestion = false }
        if horsLigne {
            if question { prochaine = t + Self.relances[min(posees, Self.relances.count - 1)]; posees += 1 }
        } else {
            let dernier = echecs.last
            echecs = echecs.filter { t - $0 <= Self.fenetre }
            if dernier.map({ t - $0 >= Self.groupe }) ?? true { echecs.append(t) }
            if echecs.count >= Self.suite { couper(t) }
            else if question || (prochaine == nil && !enQuestion) { prochaine = t + Self.poses[min(posees, Self.poses.count - 1)]; posees += 1 }
        }
        montrer(t)
    }
    private mutating func couper(_ t: Double) {
        horsLigne = true; echecs = []; posees = 1
        if !enQuestion { prochaine = t + Self.relances[0] }
    }
    /** Le serveur a répondu, même par un refus. Vrai si quelque chose avait manqué. */
    mutating func reussite(_ t: Double) -> Bool {
        let revenu = horsLigne || !echecs.isEmpty
        horsLigne = false; echecs = []; posees = 0; prochaine = nil; enQuestion = false
        montrer(t)
        return revenu
    }
    /** Ce que dit le système : son « il y a du réseau » n'est pas une preuve, la question part. */
    mutating func reseau(_ present: Bool, _ t: Double) {
        if present { return demander(t) }
        if !horsLigne { couper(t) }
        montrer(t)
    }
    mutating func demander(_ t: Double) {
        if horsLigne || !echecs.isEmpty, !enQuestion { prochaine = t }
        montrer(t)
    }
    mutating func montrer(_ t: Double) { if affiche != horsLigne, t - change >= Self.tenue { affiche = horsLigne; change = t } }
    /** Dans combien de temps l'affichage pourra suivre ; rien s'il est juste. */
    func retard(_ t: Double) -> Double? { affiche == horsLigne ? nil : max(0, change + Self.tenue - t) }
}

/** Un serveur suivi : celui de l'application, ou une API avec la session du compte. */
@MainActor final class EtatDuServeur {
    private static var suivis: [String: EtatDuServeur] = [:]
    private static var moniteur: NWPathMonitor?
    /** Le système dit qu'il n'y a aucune interface réseau. */
    private static var sansReseau = false
    static var horsLigne: Bool { suivis.values.contains { $0.regle.horsLigne } }
    static var affiche: Bool { suivis.values.contains { $0.regle.affiche } }

    static func de(_ source: SourceHumalis?) -> EtatDuServeur? {
        guard source == nil || source?.session == true else { return nil }
        let nom = source?.nom ?? ""
        if let deja = suivis[nom] { return deja }
        let neuf = EtatDuServeur(source)
        suivis[nom] = neuf
        ecouter()
        if sansReseau { neuf.regle.reseau(false, maintenant); neuf.planifier() }
        return neuf
    }
    private static var maintenant: Double { ProcessInfo.processInfo.systemUptime * 1000 }

    /** Le réseau part ou revient, la personne revient sur l'application : pour tous les serveurs. */
    private static func ecouter() {
        guard moniteur == nil else { return }
        let neuf = NWPathMonitor()
        moniteur = neuf
        neuf.pathUpdateHandler = { chemin in
            let present = chemin.status != .unsatisfied
            Task { @MainActor in reseau(present) }
        }
        neuf.start(queue: DispatchQueue(label: "humalis.etat"))
        #if os(iOS) && !HUMALIS_SANS_FENETRE
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { _ in
            Task { @MainActor in for s in suivis.values { s.regle.demander(maintenant); s.planifier() } }
        }
        #endif
    }
    static func interrogerLesCoupes() async { for s in suivis.values where s.regle.horsLigne { await s.interroger() } }
    static func reseau(_ present: Bool) {
        sansReseau = !present
        for s in suivis.values {
            let etait = s.regle.horsLigne
            s.regle.reseau(present, maintenant)
            if !etait, s.regle.horsLigne { s.couper() }
            s.planifier()
        }
    }

    private let source: SourceHumalis?
    private var regle = RegleHorsLigne()
    private var minuteur: Task<Void, Never>?
    private var question: Task<Bool, Never>?
    /** Les lectures en route (à abandonner si le serveur est hors ligne), et celles qui attendent de savoir. */
    private var numero = 0
    private var enRoute: [Int: @MainActor () -> Void] = [:]
    private var attentes: [Int: @MainActor (Bool) -> Void] = [:]
    private init(_ source: SourceHumalis?) { self.source = source }

    var coupe: Bool { regle.horsLigne }

    /** Chaque appel dit s'il a eu une réponse. Une lecture attend le verdict au lieu d'insister : un petit trou ne se voit pas. */
    func suivre(lecture: Bool, _ faire: @escaping @MainActor () async throws -> (Data, HTTPURLResponse), muet: @escaping @MainActor (Data, HTTPURLResponse) -> Bool) async throws -> (Data, HTTPURLResponse) {
        func noter() async throws -> (recu: (Data, HTTPURLResponse), manque: Bool) {
            do {
                let recu = try await faire()
                if muet(recu.0, recu.1) { echec(); return (recu, true) }
                reussite()
                return (recu, false)
            } catch {
                // Une page quittée arrête sa lecture : ce n'est pas une panne.
                if !Task.isCancelled, (error as? ErreurHumalis)?.sansReponse == true { echec() }
                throw error
            }
        }
        guard lecture else { return try await noter().recu }
        var refaite = false
        while true {
            if regle.horsLigne { throw ErreurHumalis.sansReseau }
            do {
                let (recu, manque) = try await ouAbandon(noter)
                if !manque { return recu }
                try await verdict()
                if refaite { return recu }
            } catch let erreur as ErreurHumalis where erreur.sansReponse {
                if Task.isCancelled { throw erreur }
                try await verdict()
                if refaite { throw erreur }
            }
            refaite = true
        }
    }

    private func ouAbandon<T>(_ faire: @escaping @MainActor () async throws -> T) async throws -> T {
        let (flux, fin) = AsyncThrowingStream.makeStream(of: T.self)
        let travail = Task { @MainActor in
            do { fin.yield(try await faire()); fin.finish() } catch { fin.finish(throwing: error) }
        }
        numero += 1
        let ici = numero
        enRoute[ici] = { travail.cancel(); fin.finish(throwing: ErreurHumalis.sansReseau) }
        // Muette depuis deux secondes et demie : la question dit si le serveur est lent, ou absent.
        let silence = Task { @MainActor in try await Task.sleep(for: .milliseconds(2500)); _ = await interroger() }
        defer { enRoute[ici] = nil; silence.cancel() }
        return try await withTaskCancellationHandler {
            for try await recu in flux { return recu }
            throw CancellationError()
        } onCancel: { travail.cancel() }
    }

    /** Attend de savoir : rend la main si le serveur répond, lève « sans réseau » s'il est hors ligne. */
    func verdict() async throws {
        if regle.horsLigne { throw ErreurHumalis.sansReseau }
        if regle.echecs.isEmpty { return }
        let (flux, fin) = AsyncStream.makeStream(of: Bool.self)
        numero += 1
        let ici = numero
        attentes[ici] = { fin.yield($0); fin.finish() }
        defer { attentes[ici] = nil }
        for await revenu in flux { if revenu { return }; throw ErreurHumalis.sansReseau }
        throw CancellationError()
    }

    private func echec(question: Bool = false) {
        let etait = regle.horsLigne
        regle.echec(EtatDuServeur.maintenant, question: question)
        if !etait, regle.horsLigne { couper() }
        planifier()
    }
    private func couper() {
        let (routes, attendent) = (enRoute.values, attentes.values)
        (enRoute, attentes) = ([:], [:])
        for abandonner in routes { abandonner() }
        for repondre in attendent { repondre(false) }
    }
    private func reussite() {
        let etait = regle.horsLigne
        if regle.reussite(EtatDuServeur.maintenant) {
            // Les pages à relire se choisissent maintenant : une page ouverte après lit déjà le serveur.
            let relire = etait ? LecturesGardees.commun.pagesARelire() : []
            Task { @MainActor in
                // Ce qui attend part d'abord, puis la page ouverte se relit, une fois.
                VIDER
                if regle.horsLigne { return }
                let attendent = attentes.values
                attentes = [:]
                for repondre in attendent { repondre(true) }
                for page in relire { await page() }
            }
        }
        planifier()
    }

    /** Une petite question au serveur. N'importe quelle réponse de sa part suffit, même « connecte-toi ». */
    @discardableResult func interroger() async -> Bool {
        if regle.enQuestion, let question { return await question.value }
        regle.poser()
        let neuve = Task { @MainActor in
            let repond = await Serveur.commun.repond(source)
            if repond { reussite() } else if regle.enQuestion { echec(question: true) }
            return repond
        }
        question = neuve
        return await neuve.value
    }

    /** La prochaine question, et l'affichage qui suit quand il a assez duré. */
    private func planifier() {
        minuteur?.cancel()
        minuteur = nil
        LecturesGardees.commun.etatChange()
        let t = EtatDuServeur.maintenant
        let attentes = [regle.prochaine.map { max(0, $0 - t) }, regle.retard(t)].compactMap { $0 }
        guard let attente = attentes.min() else { return }
        minuteur = Task { @MainActor in
            guard (try? await Task.sleep(for: .milliseconds(attente))) != nil else { return }
            let t = EtatDuServeur.maintenant
            regle.montrer(t)
            if let prochaine = regle.prochaine, prochaine <= t {
                // Rien derrière une autre application : la question repart quand elle revient devant.
                if EtatDuServeur.devant { Task { await interroger() } } else { minuteur = nil; LecturesGardees.commun.etatChange(); return }
            } else { planifier() }
        }
    }
    static var devant: Bool {
        #if os(iOS) && !HUMALIS_SANS_FENETRE
        return UIApplication.shared.applicationState == .active
        #else
        return true
        #endif
    }
}

extension ErreurHumalis {
    /** L'appel n'a reçu aucune réponse. Un refus en est une. */
    var sansReponse: Bool { if case .refusDuServeur = self { return false }; return raisonDe(self) == pasDeReponse }
}
`;

const changer = (texte: string, avant: string, apres: string, ou: string): string => {
  if (!texte.includes(avant)) throw new Error(`${ou} a changé : « ${avant.trim().slice(0, 70)} » n'y est plus (état du serveur).`);
  return texte.replace(avant, () => apres);
};

/** « si hors ligne » et « derniere lecture » : ce que l'écran en lit. */
const HORS_LIGNE_SWIFT = `
/** « hors ligne » et « derniere lecture », tels que l'écran les montre. */
@MainActor @Observable final class HorsLigneHumalis {
    static let commun = HorsLigneHumalis()
    private static let cle = "humalis:derniere-lecture"
    private(set) var oui = false
    /** À la minute, la même sur toutes les pages, et encore connue à la prochaine ouverture ; effacée avec la session. */
    private(set) var derniereLecture = UserDefaults.standard.string(forKey: cle)
    private init() {}

    func suivre() { if oui != EtatDuServeur.affiche { oui = EtatDuServeur.affiche } }
    /** Une lecture partie avant la sortie peut répondre après elle : elle est à la personne d'avant, et ne se note plus. */
    private(set) var session = 0
    func lue(_ partie: Int) {
        if partie != session { return }
        let instant = maintenant()
        if derniereLecture?.prefix(16) == instant.prefix(16) { return }
        derniereLecture = instant
        UserDefaults.standard.set(instant, forKey: Self.cle)
    }
    func oublier() {
        session += 1
        derniereLecture = nil
        UserDefaults.standard.removeObject(forKey: Self.cle)
    }
}
`;

export const etatServeurSwift = (envois: boolean, phrases: PhrasesHorsLigne): string => (parleHorsLigne(phrases) ? ETAT_SERVEUR_SWIFT.replace('import Network\n', 'import Network\nimport Observation\n') + HORS_LIGNE_SWIFT : ETAT_SERVEUR_SWIFT).replace('                VIDER\n', () => (envois ? '                await EnvoisDesSources.commun.reessayer()\n' : ''));

/** Serveur.swift : chaque appel d'un serveur suivi passe par son état ; la question est la plus petite lecture qui existe. */
export function serveurSwiftAvecEtat(code: string, phrases: PhrasesHorsLigne): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'Serveur.swift');
  let t = c(code, '    private func lancer(_ requete: URLRequest, source: SourceHumalis?) async throws -> (Data, HTTPURLResponse) {\n        // Seules les lectures sont rejouées : un envoi rejoué pourrait commander deux fois.\n        let essais = requete.httpMethod == "GET" ? (source?.essais ?? 0) : 0\n', `    /** Un relais répond à la place du serveur : il n'est pas là. Un 503 avec une phrase vient bien de lui. */
    private func relaisMuet(_ donnees: Data, _ statut: Int, _ source: SourceHumalis?) -> Bool {
        if statut == 502 || statut == 504 || (520...530).contains(statut) { return true }
        return statut == 503 && suivre((try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)) ?? .rien, source?.erreurDans ?? "erreur").enTexte.isEmpty
    }

    /** « Es-tu là ? » : trois secondes, sans jeton ni rien garder. */
    func repond(_ source: SourceHumalis?) async -> Bool {
        guard var r = try? requete("/auth/me", methode: "GET", id: nil, envoi: nil, source: source, filtres: []) else { return false }
        r.timeoutInterval = 3
        r.cachePolicy = .reloadIgnoringLocalCacheData
        guard let (donnees, reponse) = try? await ReponseBorneeHumalis.lire(r, session), let http = reponse as? HTTPURLResponse else { return false }
        // Un portail Wi-Fi ou un relais rend une page : le serveur, lui, ne répond jamais ainsi à cette question.
        return !relaisMuet(donnees, http.statusCode, source) && !((200..<300).contains(http.statusCode) && PageDePortail.est(donnees))
    }

    private func lancer(_ requete: URLRequest, source: SourceHumalis?) async throws -> (Data, HTTPURLResponse) {
        guard let etat = EtatDuServeur.de(source) else { return try await lancerSeul(requete, source: source, suivi: false) }
        ${parleHorsLigne(phrases) ? 'let partie = HorsLigneHumalis.commun.session\n        let recu =' : 'return'} try await etat.suivre(lecture: requete.httpMethod == "GET", { [self] in try await lancerSeul(requete, source: source, suivi: true) }, muet: { [self] in relaisMuet($0, $1.statusCode, source) })
${parleHorsLigne(phrases) ? '        if requete.httpMethod == "GET", (200..<300).contains(recu.1.statusCode), requete.url?.path.hasSuffix("/auth/me") != true { HorsLigneHumalis.commun.lue(partie) }\n        return recu\n' : ''}    }

    private func lancerSeul(_ requete: URLRequest, source: SourceHumalis?, suivi: Bool) async throws -> (Data, HTTPURLResponse) {
        // Seules les lectures sont rejouées : un envoi rejoué pourrait commander deux fois. Un serveur suivi répond de sa panne lui-même.
        let essais = requete.httpMethod == "GET" ? (source?.essais ?? 0) : 0
`);
  t = c(t, 'if tentative < essais && [429, 502, 503, 504].contains(http.statusCode) {', 'if tentative < essais && [429, 502, 503, 504].contains(http.statusCode) && !(suivi && relaisMuet(donnees, http.statusCode, source)) {');
  return c(t, '            } catch {\n                if tentative < essais {', '            } catch {\n                if tentative < essais && !suivi {');
}

/** LecturesGardees.swift : hors ligne, ce qui est gardé tout de suite ; le message suit l'état ; la page ouverte se relit au retour. */
export function lecturesSwiftAvecEtat(code: string, envois: boolean, phrases: PhrasesHorsLigne): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'LecturesGardees.swift');
  let t = c(envois ? code : avecLecturesFaites(code), '        let ouvert = avis.flatMap { texte in Messages.commun.liste.first { $0.texte == texte } }\n        let texte', '        // Pas encore affiché : ce qui est gardé se montre, sans message.\n        if EtatDuServeur.horsLigne, !EtatDuServeur.affiche { aDire = (true, lueA ?? aDire.date); return }\n        let ouvert = avis.flatMap { texte in Messages.commun.liste.first { $0.texte == texte } }\n        let texte');
  t = c(t, '    private var guet = false\n', `    /** Une lecture a manqué pendant que l'affichage tenait encore : elle se dira quand il changera. */
    private var aDire: (oui: Bool, date: Date?) = (false, nil)
    func etatChange() {
${parleHorsLigne(phrases) ? '        HorsLigneHumalis.commun.suivre()\n' : ''}        if EtatDuServeur.affiche { if aDire.oui { let date = aDire.date; aDire = (false, nil); direHorsLigne(date) } }
        else if !EtatDuServeur.horsLigne { aDire = (false, nil); if avisDeCoupure { effacerAvis() } }
    }
    private var avisDeCoupure = false
    private func effacerAvis() {
        let texte = avis
        (avis, ditA, avisDeCoupure) = (nil, .distantPast, false)
        for message in Messages.commun.liste where message.texte == texte { Messages.commun.fermer(message.id) }
    }

    /** Les pages ouvertes, et ce qu'il faut relire au retour du serveur : ce qui a manqué, sinon tout le chargement. */
    private struct Ouverte { weak var page: Chargement? }
    private var ouvertes: [Ouverte] = []
    private func ouvrir(_ page: Chargement) {
        ouvertes.removeAll { $0.page == nil || $0.page === page }
        ouvertes.append(Ouverte(page: page))
    }
    func pagesARelire() -> [@MainActor () async -> Void] {
        (coupes, sonde) = ([:], nil)
        return ouvertes.compactMap { $0.page }.map { page in { await page.auRetour() } }
    }

    private var guet = false
`);
  t = c(t, '        Messages.commun.afficher(texte, .info, persistant: true)\n', '        Messages.commun.afficher(texte, .info, persistant: true)\n        avisDeCoupure = EtatDuServeur.horsLigne\n');
  // La question remplace la lecture refaite : elle ne sert plus qu'à un serveur qui répond par une erreur.
  t = c(t, 'if attendu, devant { await sonde?() }', 'if attendu, devant, !EtatDuServeur.horsLigne { await sonde?() }');
  t = c(t, '        guard attendu else { return }\n        let texte = avis\n        (avis, ditA) = (nil, .distantPast)\n        for message in Messages.commun.liste where message.texte == texte { Messages.commun.fermer(message.id) }\n', '        guard attendu, !EtatDuServeur.horsLigne else { return }\n        if !EtatDuServeur.affiche { effacerAvis() }\n');
  // Un geste sans rien de gardé : la personne insiste, la question part tout de suite.
  t = c(t, '        let cle = cle(adresse, id, source, filtres, dans)\n        do {\n            return try await demander(', '        let cle = cle(adresse, id, source, filtres, dans)\n        if let etat = EtatDuServeur.de(source), etat.coupe {\n            var gardee: Lue?\n            if let cle { gardee = await lue(cle) }\n            if gardee == nil { await etat.interroger() }\n        }\n        do {\n            return try await demander(');
  t = c(t, '            numero += 1\n            attendues = 0\n', '            numero += 1\n            page = ici\n            tout.ouvrir(self)\n            attendues = 0\n');
  t = c(t, '        private func refaireLeChargement() async {', `        fileprivate func auRetour() async {
            guard page == ici else { return }
            if perdues.isEmpty { return await relireApresRefus() }
            await reprendre()
        }

        private func refaireLeChargement() async {`);
  if (phrases.condition) t = c(t, '        // Pas encore affiché : ce qui est gardé se montre, sans message.\n', '        // Dit par le programme : « si hors ligne ».\n        if EtatDuServeur.horsLigne { return }\n        // Pas encore affiché : ce qui est gardé se montre, sans message.\n');
  if (parleHorsLigne(phrases)) t = c(t, '        epoque.suivante()\n', '        epoque.suivante()\n        HorsLigneHumalis.commun.oublier()\n');
  return t;
}

/** Sans envoi « hors ligne » dans l'application, rien d'autre ne retient les lectures d'un chargement. */
function avecLecturesFaites(code: string): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'LecturesGardees.swift');
  const t = c(code, '            neuves = []\n            perdues = []\n        }\n', `            neuves = []\n            perdues = []\n            faites = []\n        }\n\n${LECTURES_FAITES_SWIFT}`);
  return c(t, '            let cle = tout.cle(adresse, id, source, filtres, dans)\n            guard let cle, let gardee', '            let cle = tout.cle(adresse, id, source, filtres, dans)\n            if let cle, !rejeu { retenir(genre, cle, plusTard) { [weak self] in await self?.redemander(cle, adresse, id, source, filtres, dans) ?? Retour() } }\n            guard let cle, let gardee');
}

/** EnvoisSources.swift : hors ligne, la file attend le retour ; et une lecture attend le verdict avec elle. */
export function envoisSwiftAvecEtat(code: string): string {
  const c = (t: string, a: string, b: string) => changer(t, a, b, 'EnvoisSources.swift');
  // Le réseau ou la personne revient : la question d'abord.
  let t = c(code, 'func reessayer() async { echecs = 0; ', 'func reessayer() async { echecs = 0; await EtatDuServeur.interrogerLesCoupes(); ');
  t = c(t, '            let issue = await Serveur.commun.tenterEnvoi(e, source)\n', '            if EtatDuServeur.de(source)?.coupe == true { return (issues, true) }\n            let issue = await Serveur.commun.tenterEnvoi(e, source)\n');
  return c(t, 'if await vider().coupe { throw ErreurHumalis.sansReseau }', 'if await vider().coupe {\n            guard let etat = EtatDuServeur.de(source) else { throw ErreurHumalis.sansReseau }\n            try await etat.verdict()\n        }');
}
