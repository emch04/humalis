/**
 * Ce que l'application demande au système, en Swift : les messages, les
 * questions, les minuteries, ce qui reste sur l'appareil (préférences et
 * Keychain), le thème, les langues, le presse-papier et le partage.
 */

import { RETOUR_LOCAL_SWIFT } from './retour-local.js';
import { ADRESSES_SWIFT } from '../commun/adresses.js';
import { NOMS_DE_CHAMPS_SWIFT } from '../commun/noms-de-champs.js';
import { REPONSES_SWIFT } from '../commun/reponses-source.js';
import { BINAIRE_SANS_REND_DEBUT, BINAIRE_SANS_REND_FIN, PAS_UNE_IMAGE, emploieRendSource } from '../commun/medias-sources.js';
import type { Application } from '../../ri/types.js';
import { messageSwift } from './noms.js';
import { JOURS_ENVOIS_GARDES } from '../envois-gardes.js';

export const MESSAGES_SWIFT = String.raw`// Produit par Humalis : les messages (« afficher ») et les questions (« confirmer »).
import SwiftUI

enum GenreMessage { case info, reussite, avertissement, erreur }

struct ActionMessage {
    let libelle: String
    let faire: @MainActor () async -> Void
    init(libelle: String, faire: @escaping @MainActor () async -> Void) {
        self.libelle = libelle
        self.faire = faire
    }
}

struct MessageHumalis: Identifiable {
    let id: Int
    let texte: String
    let genre: GenreMessage
    var action: ActionMessage?
    /** Combien de fois ce message a été redemandé pendant qu'il était à l'écran : à chaque fois, il tressaille. */
    var repetitions = 0
}

/** Une pile en haut de l'écran : au plus trois messages, pour ne pas noyer un lecteur d'écran. */
@MainActor @Observable final class Messages {
    static let commun = Messages()
    private(set) var liste: [MessageHumalis] = []
    private var suivant = 0

    /**
     * Le même message déjà à l'écran (même texte, même genre, même bouton) ne s'empile pas : il reste seul, son délai
     * repart de zéro, il tressaille, et VoiceOver l'annonce de nouveau.
     */
    func afficher(_ texte: String, _ genre: GenreMessage = .info, duree: Double? = nil, persistant: Bool = false, action: ActionMessage? = nil) {
        AccessibilityNotification.Announcement(texte).post()
        let attente: Double? = persistant ? nil : duree ?? (action != nil ? 6000 : (genre == .erreur || genre == .avertissement ? 8000 : 4000))
        if let i = liste.firstIndex(where: { $0.texte == texte && $0.genre == genre && $0.action?.libelle == action?.libelle }) {
            if let action { liste[i].action = action }
            liste[i].repetitions += 1
            programmer(liste[i].id, liste[i].repetitions, attente)
            return
        }
        suivant += 1
        let id = suivant
        liste = Array((liste + [MessageHumalis(id: id, texte: texte, genre: genre, action: action)]).suffix(3))
        programmer(id, 0, attente)
    }

    /** Le départ du message ; seule compte la dernière demande : un message redemandé entre-temps reste. */
    private func programmer(_ id: Int, _ repetition: Int, _ attente: Double?) {
        guard let attente else { return }
        Task {
            try? await Task.sleep(for: .milliseconds(Int(attente)))
            if self.liste.first(where: { $0.id == id })?.repetitions == repetition { self.fermer(id) }
        }
    }

    func fermer(_ id: Int) { liste.removeAll { $0.id == id } }
}

/** Un message redemandé tressaille (« .humalis-message-repete » du site), sauf si la personne demande moins d'animations. */
struct SecousseMessageHumalis: ViewModifier {
    let repetitions: Int
    @Environment(\.accessibilityReduceMotion) private var moinsDAnimations

    func body(content: Content) -> some View {
        // Lu ici : la fermeture de l'animation ne lit pas l'environnement (elle n'est pas sur l'acteur principal).
        let ampleur: CGFloat = moinsDAnimations ? 0 : 1
        return content.keyframeAnimator(initialValue: CGFloat(0), trigger: repetitions) { vue, decalage in
            vue.offset(x: decalage * ampleur)
        } keyframes: { _ in
            KeyframeTrack {
                LinearKeyframe(-6, duration: 0.08)
                LinearKeyframe(6, duration: 0.08)
                LinearKeyframe(-6, duration: 0.08)
                LinearKeyframe(6, duration: 0.08)
                LinearKeyframe(0, duration: 0.08)
            }
        }
    }
}

struct PileMessagesHumalis: View {
    /** Avec un en-tête, les messages s'affichent dessous : ils ne cachent pas le menu. */
    var decalage: CGFloat = 0

    private func couleur(_ genre: GenreMessage) -> Color {
        switch genre {
        case .info: return Couleurs.bleu
        case .reussite: return Couleurs.vert
        case .avertissement: return Couleurs.orange
        case .erreur: return Couleurs.rouge
        }
    }
    /** L'encre qui se lit sur ce fond : noire sur les couleurs claires du mode sombre, comme sur le site. */
    private func encre(_ genre: GenreMessage) -> Color {
        switch genre {
        case .info: return Couleurs.encreBleu
        case .reussite: return Couleurs.encreVert
        case .avertissement: return Couleurs.encreOrange
        case .erreur: return Couleurs.encreRouge
        }
    }

    var body: some View {
        VStack(spacing: 8) {
            ForEach(Messages.commun.liste) { message in
                HStack(spacing: 8) {
                    Text(verbatim: message.texte).frame(maxWidth: .infinity, alignment: .leading)
                    if let action = message.action {
                        Button(action.libelle) {
                            Messages.commun.fermer(message.id)
                            Task { await action.faire() }
                        }
                        .buttonStyle(.bordered)
                    }
                    Button { Messages.commun.fermer(message.id) } label: { Image(systemName: "xmark") }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Fermer")
                }
                .foregroundStyle(encre(message.genre))
                .padding(12)
                .background(couleur(message.genre), in: RoundedRectangle(cornerRadius: 10))
                .shadow(color: .black.opacity(0.2), radius: 8, y: 3)
                .modifier(SecousseMessageHumalis(repetitions: message.repetitions))
                .transition(.move(edge: .top).combined(with: .opacity))
                .identifiantHumalis("message")
            }
        }
        .frame(maxWidth: 560)
        .padding(.horizontal, 16)
        .padding(.top, 8 + decalage)
        .animation(.default, value: Messages.commun.liste.map(\.id))
    }
}

/** Une question, Oui ou Non : l'événement attend la réponse. */
@MainActor @Observable final class Confirmation {
    static let commun = Confirmation()
    struct Demande {
        let question: String
        let oui: String
        let non: String
        let reponse: CheckedContinuation<Bool, Never>
    }
    var demande: Demande?
    /** Vrai quand une vue dessinée pose la question elle-même. */
    static var dessinee = false

    func repondre(_ oui: Bool) {
        demande?.reponse.resume(returning: oui)
        demande = nil
    }
}

@MainActor func confirmer(_ question: String, oui: String = "Oui", non: String = "Non") async -> Bool {
    await withCheckedContinuation { reponse in
        Confirmation.commun.demande = .init(question: question, oui: oui, non: non, reponse: reponse)
    }
}

struct QuestionHumalis: ViewModifier {
    func body(content: Content) -> some View {
        let confirmation = Confirmation.commun
        content.alert(
            confirmation.demande?.question ?? "",
            // Dans une application dessinée, la question est dessinée comme sur le site (QuestionDessineeHumalis).
            isPresented: Binding(get: { confirmation.demande != nil && !Confirmation.dessinee }, set: { ouverte in if !ouverte, confirmation.demande != nil { confirmation.repondre(false) } })
        ) {
            Button(confirmation.demande?.oui ?? "Oui") { confirmation.repondre(true) }
            Button(confirmation.demande?.non ?? "Non", role: .cancel) { confirmation.repondre(false) }
        }
    }
}
`;

export const MINUTERIES_SWIFT = String.raw`// Produit par Humalis : « apres 3 secondes », « toutes les 5 secondes ».
import SwiftUI

/**
 * Où est une page dans la pile : devant, ou couverte par une autre. Couverte, elle garde son état et suspend ses réactions :
 * ses minuteries, ses écoutes et ses réponses reçues peu à peu attendent ici. Devant de nouveau, elles reprennent, une fois.
 */
@MainActor final class PlaceDePageHumalis {
    private let cachee: @MainActor () -> Bool
    private var attentes: [AsyncStream<Void>.Continuation] = []

    init(cachee: @escaping @MainActor () -> Bool) { self.cachee = cachee }

    var couverte: Bool { cachee() }

    /** Rend la main tout de suite devant ; couverte, au retour, ou quand la tâche est annulée. */
    func devant() async {
        while couverte && !Task.isCancelled {
            let (retour, suite) = AsyncStream.makeStream(of: Void.self)
            attentes.append(suite)
            for await _ in retour {}
        }
    }

    func reveiller() {
        let ici = attentes
        attentes = []
        for suite in ici { suite.finish() }
    }
}

extension EnvironmentValues {
    /** Rien hors d'une pile de pages (une fenêtre de la barre des menus, une montre) : toujours devant. */
    @Entry var placeHumalis: PlaceDePageHumalis? = nil
}

/** Une page posée dans la pile, et sa place. */
struct EtageHumalis<Contenu: View>: View {
    @State private var place: PlaceDePageHumalis
    private let contenu: Contenu

    init(cachee: @escaping @MainActor () -> Bool, @ViewBuilder contenu: () -> Contenu) {
        _place = State(initialValue: PlaceDePageHumalis(cachee: cachee))
        self.contenu = contenu()
    }

    var body: some View {
        contenu
            .environment(\.placeHumalis, place)
            .onChange(of: place.couverte) { if !place.couverte { place.reveiller() } }
    }
}

/** La tâche d'une page : elle vit avec elle, même couverte ; elle s'arrête quand la page est quittée. */
@MainActor private final class VieDeTacheHumalis<Cle: Equatable & Sendable> {
    private var tache: Task<Void, Never>?
    private var cle: Cle?

    func lancer(_ nouvelle: Cle, encore: Bool = false, _ faire: @escaping @MainActor () async -> Void) {
        if !encore, cle == nouvelle { return }
        tache?.cancel()
        cle = nouvelle
        tache = Task { await faire() }
    }

    func arreter() {
        tache?.cancel()
        (tache, cle) = (nil, nil)
    }

    // Une page retirée de la pile alors qu'elle était couverte ne disparaît pas de nouveau : elle s'arrête ici.
    deinit { tache?.cancel() }
}

private struct TacheDePageHumalis<Cle: Equatable & Sendable>: ViewModifier {
    @Environment(\.placeHumalis) private var place
    @State private var vie = VieDeTacheHumalis<Cle>()
    let cle: Cle
    let auRetour: Bool
    let faire: @MainActor () async -> Void

    func body(content: Content) -> some View {
        content
            .onAppear { if place?.couverte != true { vie.lancer(cle, faire) } }
            .onChange(of: cle) { if place?.couverte != true { vie.lancer(cle, faire) } }
            .onChange(of: place?.couverte ?? false) { _, couverte in if !couverte { vie.lancer(cle, encore: auRetour, faire) } }
            .onDisappear { if place?.couverte != true { vie.arreter() } }
    }
}

private struct FinHumalis: ViewModifier {
    @Environment(\.placeHumalis) private var place
    @State private var fin = AQuitterHumalis()
    let couverte: @MainActor () -> Void
    let quittee: @MainActor () -> Void

    func body(content: Content) -> some View {
        content
            .onAppear { fin.faire = quittee }
            .onChange(of: place?.couverte ?? false) { _, cachee in if cachee { couverte() } }
            .onDisappear {
                if place?.couverte == true { return }
                couverte()
                quittee()
                fin.faire = nil
            }
    }
}

@MainActor private final class AQuitterHumalis {
    var faire: (@MainActor () -> Void)?
    deinit {
        guard let faire else { return }
        Task { @MainActor in faire() }
    }
}

/** Une vue écrite en Swift : couverte, elle garde la dernière valeur reçue ; au retour, elle prend celle du moment, une fois. */
struct NatifHumalis<Contenu: View>: View {
    @Environment(\.placeHumalis) private var place
    @ViewBuilder let contenu: Contenu

    private struct Figee: View, Equatable {
        let couverte: Bool
        let contenu: Contenu
        nonisolated static func == (_: Self, nouvelle: Self) -> Bool { nouvelle.couverte }
        var body: some View { contenu }
    }

    var body: some View { Figee(couverte: place?.couverte ?? false, contenu: contenu).equatable() }
}

extension View {
    /** « quand la page se charge », les minuteries, les écoutes : lancé avec la page, et relancé quand « id » change. « auRetour » : relu une fois quand elle revient devant. */
    func tacheHumalis<Cle: Equatable & Sendable>(id: Cle, auRetour: Bool = false, _ faire: @escaping @MainActor () async -> Void) -> some View {
        modifier(TacheDePageHumalis(cle: id, auRetour: auRetour, faire: faire))
    }

    func tacheHumalis(auRetour: Bool = false, _ faire: @escaping @MainActor () async -> Void) -> some View {
        modifier(TacheDePageHumalis(cle: true, auRetour: auRetour, faire: faire))
    }

    /** Ce qui s'arrête dès que la page est couverte (le micro), et ce qui ne s'arrête que quand elle est quittée. */
    func finHumalis(couverte: @escaping @MainActor () -> Void = {}, quittee: @escaping @MainActor () -> Void = {}) -> some View {
        modifier(FinHumalis(couverte: couverte, quittee: quittee))
    }
}

/** Attend, puis agit, une fois ou en boucle ; une tâche annulée (la page est quittée) s'arrête. Couverte, la page attend son retour. */
@MainActor func minuterie(_ millisecondes: Double, repete: Bool, place: PlaceDePageHumalis? = nil, faire: @MainActor (@MainActor () -> Void) async -> Void) async {
    var arretee = false
    repeat {
        try? await Task.sleep(for: .milliseconds(Int(millisecondes)))
        await place?.devant()
        if Task.isCancelled { return }
        await faire { arretee = true }
    } while repete && !arretee && !Task.isCancelled
}

/** Les minuteries lancées par un événement : annulées quand la page est quittée. */
@MainActor final class Planificateur {
    private var taches: [Task<Void, Never>] = []

    func apres(_ millisecondes: Double, place: PlaceDePageHumalis?, tantQue: (@MainActor () -> Bool)? = nil, faire: @escaping @MainActor (@MainActor () -> Void) async -> Void) {
        lancer(millisecondes, repete: false, place: place, tantQue: tantQue, faire: faire)
    }

    func toutes(_ millisecondes: Double, place: PlaceDePageHumalis?, tantQue: (@MainActor () -> Bool)? = nil, faire: @escaping @MainActor (@MainActor () -> Void) async -> Void) {
        lancer(millisecondes, repete: true, place: place, tantQue: tantQue, faire: faire)
    }

    private func lancer(_ millisecondes: Double, repete: Bool, place: PlaceDePageHumalis?, tantQue: (@MainActor () -> Bool)?, faire: @escaping @MainActor (@MainActor () -> Void) async -> Void) {
        taches.append(Task { @MainActor in
            await minuterie(millisecondes, repete: repete, place: place) { arreter in
                if let tantQue, !tantQue() { arreter(); return }
                await faire(arreter)
            }
        })
    }

    func annuler() {
        taches.forEach { $0.cancel() }
        taches = []
    }
}

/** « en meme temps » : vrai dès qu'une branche a vu son envoi refusé ; la suite de l'événement ne s'exécute pas. */
@MainActor final class EnsembleHumalis {
    var refuse = false
}

/** « la dernière requête gagne » : une réponse arrivée après une requête plus récente ne remplace rien. */
@MainActor final class JetonsRequetes {
    /** Celui des variables partagées : une demande d'un composant rend dépassée celle d'un autre. */
    static let partages = JetonsRequetes()
    /** Combien de fois quelqu'un est parti d'ici (Session) : une réponse demandée avant ne s'écrit plus après. */
    static var fins = 0
    /** Combien d'envois sont partis : une lecture d'avant un envoi ne vaut plus celle d'après. */
    private static var envois = 0
    static func unEnvoi() { envois += 1 }
    private struct Demande { let jeton: Int, fins: Int, envois: Int, question: [String] }
    private var demandes: [String: [Demande]] = [:]
    private var ecrites: [String: Int] = [:]

    /** « question » : ce qui est demandé (source, adresse, filtres). Rien pour un envoi. */
    func nouveau(_ variable: String, _ question: Any?...) -> Int {
        let jeton = (demandes[variable]?.last?.jeton ?? 0) + 1
        demandes[variable, default: []].append(Demande(jeton: jeton, fins: Self.fins, envois: Self.envois, question: question.map { String(describing: $0) }))
        if demandes[variable]!.count > 8 { demandes[variable]!.removeFirst() }
        return jeton
    }

    /**
     * La dernière demande ; ou une autre qui pose la même question au même moment, tant qu'aucune plus récente n'a été écrite : la
     * vue de la dernière peut disparaître, et sa demande avec elle. Sa réponse à elle vaut autant.
     */
    func estDernier(_ variable: String, _ jeton: Int) -> Bool {
        guard let toutes = demandes[variable], let derniere = toutes.last, let une = toutes.last(where: { $0.jeton == jeton }), une.fins == Self.fins, jeton >= ecrites[variable] ?? 0 else { return false }
        return une.jeton == derniere.jeton || (!une.question.isEmpty && une.question == derniere.question && une.envois == derniere.envois)
    }

    /** La réponse va s'écrire : une demande plus ancienne ne la remplace plus. */
    func prendre(_ variable: String, _ jeton: Int) -> Bool {
        guard estDernier(variable, jeton) else { return false }
        ecrites[variable] = jeton
        return true
    }

    /** Un fichier reçu ou envoyé pour une session finie entre-temps : le geste s'arrête, sans rien montrer. */
    static func verifierEncoreLa(_ depart: Int, _ recu: URL? = nil) throws {
        guard depart != fins else { return }
        if let recu { try? FileManager.default.removeItem(at: recu) }
        throw ErreurHumalis.annulee
    }
}
`;

export const MEMOIRE_SWIFT = String.raw`// Produit par Humalis : ce qui reste sur l'appareil (« memorisee », « memorisee en secret »).
import Foundation
import Security
import SwiftUI

/** Les préférences de l'application, et le Keychain pour les secrets. */
enum Memoire {
    /** Un fichier de l'application : les réponses du serveur gardées « hors ligne » peuvent être longues. */
    private static func chemin(_ cle: String) -> URL? {
        guard let dossier = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        let humalis = dossier.appendingPathComponent("humalis", isDirectory: true)
        try? FileManager.default.createDirectory(at: humalis, withIntermediateDirectories: true)
        return humalis.appendingPathComponent(cle.replacingOccurrences(of: "[^A-Za-z0-9_-]", with: "_", options: .regularExpression) + ".json")
    }

    @inline(never) @_semantics("optimize.sil.specialize.generic.never")
    static func lire<T: Decodable>(_ cle: String, secret: Bool = false, fichier: Bool = false) -> T? {
        let donnees = fichier ? chemin(cle).flatMap { try? Data(contentsOf: $0) } : secret ? Coffre.lire(cle) : UserDefaults.standard.data(forKey: cle)
        guard let donnees else { return nil }
        return try? JSONDecoder().decode(T.self, from: donnees)
    }

    static func ecrire<T: Encodable>(_ cle: String, _ valeur: T, secret: Bool = false, fichier: Bool = false) {
        guard let donnees = try? JSONEncoder().encode(valeur) else { return }
        if fichier {
            if let url = chemin(cle) { try? donnees.write(to: url, options: .atomic) }
        } else if secret { Coffre.ecrire(cle, donnees) } else { UserDefaults.standard.set(donnees, forKey: cle) }
    }
}

/**
 * Le Keychain : le coffre du système, chiffré et propre à l'application.
 *
 * Un Mac en a deux. L'ancien retient le certificat de l'application qui a rangé la valeur : signée autrement (un essai après la version
 * publiée), elle déclenche une demande de mot de passe. Le récent reconnaît l'équipe du développeur et ne demande rien ; il faut un profil
 * dans l'application, sinon l'ancien sert encore. Ce que l'ancien gardait passe dans le récent à la première lecture.
 */
enum Coffre {
    private static func requete(_ cle: String, recent: Bool = Coffre.recent) -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: Bundle.main.bundleIdentifier ?? "humalis", kSecAttrAccount as String: cle]
        if recent { q[kSecUseDataProtectionKeychain as String] = true }
        return q
    }

    #if os(macOS)
    /** L'application a-t-elle droit au trousseau récent ? Seule une suppression le dit : une lecture répond « rien » dans les deux cas. */
    private static let recent: Bool = SecItemDelete(requete("humalis.droit", recent: true) as CFDictionary) != errSecMissingEntitlement
    #else
    /** iPhone et iPad n'ont qu'un trousseau, le récent. */
    private static let recent = false
    #endif

    /** Ce que le trousseau refuse de garder (appareil jamais déverrouillé, accès refusé) : en mémoire seulement, le temps que l'application vive. Sinon « se connecter » ne ferait rien, sans un mot. */
    nonisolated(unsafe) private static var refusees: [String: Data] = [:]
    private static let verrou = NSLock()

    static func lire(_ cle: String) -> Data? {
        if let refusee = verrou.withLock({ refusees[cle] }) { return refusee }
        return copier(cle).donnees
    }

    private static func chercher(_ requete: [String: Any]) -> (statut: OSStatus, donnees: Data?) {
        var q = requete
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var resultat: CFTypeRef?
        let statut = SecItemCopyMatching(q as CFDictionary, &resultat)
        return (statut, statut == errSecSuccess ? resultat as? Data : nil)
    }

    /** La valeur, et ce que le système a répondu : un coffre fermé n'est pas une valeur absente. */
    static func copier(_ cle: String) -> (statut: OSStatus, donnees: Data?) {
        let (statut, donnees) = chercher(requete(cle))
        if statut == errSecSuccess, donnees == effacee { return (errSecItemNotFound, nil) }
        #if os(macOS)
        if recent, statut == errSecItemNotFound { return reprendre(cle) }
        #endif
        return (statut, donnees)
    }

    /** Range une valeur nouvelle : errSecDuplicateItem si une autre y est déjà. */
    static func ajouter(_ cle: String, _ donnees: Data) -> OSStatus {
        var ajout = requete(cle)
        ajout[kSecValueData as String] = donnees
        // « ThisDeviceOnly » : la session et les secrets ne partent ni dans une sauvegarde ni vers un autre appareil.
        ajout[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(ajout as CFDictionary, nil)
    }

    static func changer(_ cle: String, _ donnees: Data) -> OSStatus {
        SecItemUpdate(requete(cle) as CFDictionary, [kSecValueData as String: donnees, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly] as CFDictionary)
    }

    static func ecrire(_ cle: String, _ donnees: Data) {
        var statut = changer(cle, donnees)
        if statut == errSecItemNotFound {
            statut = ajouter(cle, donnees)
            #if os(macOS)
            if recent, statut == errSecSuccess { _ = oterAncienne(cle) }
            #endif
        }
        verrou.withLock { refusees[cle] = statut == errSecSuccess ? nil : donnees }
    }

    /** Ce qui remplace une valeur que le système refuse de supprimer : elle ne se lit plus, nulle part. */
    private static let effacee = Data([0])

    /** macOS peut refuser de supprimer une entrée qu'une construction signée autrement a créée, et la laisser réécrire : la valeur est alors écrasée. */
    static func effacer(_ cle: String) {
        verrou.withLock { refusees[cle] = nil }
        let statut = SecItemDelete(requete(cle) as CFDictionary)
        if statut != errSecSuccess, statut != errSecItemNotFound { _ = changer(cle, effacee) }
        #if os(macOS)
        // L'ancienne valeur ne part pas : la marque « effacée » reste dans le récent, pour qu'une session fermée ne revienne jamais.
        if recent, !oterAncienne(cle), ajouter(cle, effacee) == errSecDuplicateItem { _ = changer(cle, effacee) }
        #endif
    }

    #if os(macOS)
    /** L'ancien trousseau seul : sans ce « false », macOS supprime la valeur dans les deux. */
    private static func ancienne(_ cle: String) -> [String: Any] {
        var q = requete(cle, recent: false)
        q[kSecUseDataProtectionKeychain as String] = false
        return q
    }

    /** L'ancien trousseau refuse au lieu de demander un mot de passe à la personne. Aucun autre réglage de macOS n'y suffit. */
    private static func sansQuestion<T>(_ travail: () -> T) -> T {
        questions.withLock {
            let trousseau: QuestionsDuTrousseau.Type = Questions.self
            let avant = trousseau.permises()
            trousseau.permettre(false)
            defer { trousseau.permettre(avant) }
            return travail()
        }
    }
    private static let questions = NSLock()
    /** Apple déconseille ces deux appels sans rien donner à la place pour l'ancien trousseau : ils passent par un protocole, sans avertissement. */
    private enum Questions: QuestionsDuTrousseau {
        @available(macOS, deprecated: 10.10) static func permises() -> Bool { var oui = DarwinBoolean(true); SecKeychainGetUserInteractionAllowed(&oui); return oui.boolValue }
        @available(macOS, deprecated: 10.10) static func permettre(_ oui: Bool) { SecKeychainSetUserInteractionAllowed(oui) }
    }
    private protocol QuestionsDuTrousseau { static func permises() -> Bool; static func permettre(_ oui: Bool) }

    private static func reprendre(_ cle: String) -> (statut: OSStatus, donnees: Data?) {
        let (statut, donnees) = sansQuestion { chercher(ancienne(cle)) }
        guard statut == errSecSuccess, let donnees else { return (statut, nil) }
        if donnees == effacee { return (errSecItemNotFound, nil) }
        if ajouter(cle, donnees) == errSecSuccess { _ = oterAncienne(cle) }
        return (statut, donnees)
    }

    /** Vrai si l'ancien trousseau ne garde plus rien de lisible sous ce nom. */
    private static func oterAncienne(_ cle: String) -> Bool {
        let q = ancienne(cle) as CFDictionary
        return sansQuestion {
            let statut = SecItemDelete(q)
            return statut == errSecSuccess || statut == errSecItemNotFound || SecItemUpdate(q, [kSecValueData as String: effacee] as CFDictionary) == errSecSuccess
        }
    }
    #endif
}

/** Une variable gardée : sa valeur revient au prochain lancement. */
@MainActor @propertyWrapper struct Memorisee<Valeur: Codable>: DynamicProperty {
    @State private var valeur: Valeur
    private let cle: String
    private let secret: Bool
    private let fichier: Bool

    init(wrappedValue: Valeur, _ cle: String, secret: Bool = false, fichier: Bool = false) {
        self.cle = cle
        self.secret = secret
        self.fichier = fichier
        _valeur = State(initialValue: Memoire.lire(cle, secret: secret, fichier: fichier) ?? wrappedValue)
    }

    var wrappedValue: Valeur {
        get { valeur }
        nonmutating set {
            valeur = newValue
            Memoire.ecrire(cle, newValue, secret: secret, fichier: fichier)
        }
    }

    var projectedValue: Binding<Valeur> {
        Binding(get: { wrappedValue }, set: { wrappedValue = $0 })
    }
}
`;

export const SYSTEME_SWIFT = String.raw`// Produit par Humalis : le thème choisi, le presse-papier, le partage, les liens externes.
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
@MainActor @Observable final class AgrandissementHumalis {
    static let commun = AgrandissementHumalis()
    private static let pas: [Double] = [0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2]
    private static let cle = "humalis.zoom"
    private(set) var facteur: CGFloat = 1
    #if os(macOS)
    @ObservationIgnored private var ecoute: Any?
    private init() {
        let garde = UserDefaults.standard.double(forKey: AgrandissementHumalis.cle)
        if AgrandissementHumalis.pas.contains(garde) { facteur = garde }
        // Le menu entend ⌘ +, ⌘ − et ⌘ 0. « + » demande la touche Maj sur beaucoup de claviers : la même touche sans elle compte aussi.
        ecoute = NSEvent.addLocalMonitorForEvents(matching: .keyDown) { touche in
            guard touche.modifierFlags.intersection([.command, .option, .control]) == .command else { return touche }
            let ecrit = [touche.charactersIgnoringModifiers ?? "", touche.characters ?? ""]
            guard ecrit.contains(where: { ["+", "=", "-", "0"].contains($0) }) else { return touche }
            return MainActor.assumeIsolated {
                // Un raccourci écrit par le programme, ou le menu lui-même, passe d'abord.
                if NSApp.mainMenu?.performKeyEquivalent(with: touche) == true { return true }
                if ecrit.contains("+") || ecrit.contains("=") { AgrandissementHumalis.commun.agrandir() } else if ecrit.contains("-") { AgrandissementHumalis.commun.retrecir() } else { AgrandissementHumalis.commun.tailleReelle() }
                return true
            } ? nil : touche
        }
    }
    #else
    private init() {}
    #endif
    private func choisir(_ i: Int) {
        facteur = AgrandissementHumalis.pas[max(0, min(AgrandissementHumalis.pas.count - 1, i))]
        UserDefaults.standard.set(Double(facteur), forKey: AgrandissementHumalis.cle)
    }
    private var rang: Int { AgrandissementHumalis.pas.lastIndex { $0 <= facteur + 0.001 } ?? 5 }
    func agrandir() { choisir(rang + 1) }
    func retrecir() { choisir(rang - 1) }
    func tailleReelle() { choisir(5) }
}

#if os(macOS)
/** Menu Présentation : les trois gestes, avec leurs touches. */
struct CommandesAgrandirHumalis: Commands {
    var body: some Commands {
        CommandGroup(after: .toolbar) {
            Button("Agrandir") { AgrandissementHumalis.commun.agrandir() }.keyboardShortcut("+", modifiers: .command)
            Button("Rétrécir") { AgrandissementHumalis.commun.retrecir() }.keyboardShortcut("-", modifiers: .command)
            Button("Taille réelle") { AgrandissementHumalis.commun.tailleReelle() }.keyboardShortcut("0", modifiers: .command)
            Divider()
        }
    }
}

/** Une fenêtre qui n'est pas dessinée par un CSS : ses vues reçoivent moins de place, puis se montrent plus grandes. */
struct AgrandirVueHumalis: ViewModifier {
    func body(content: Content) -> some View {
        let z = AgrandissementHumalis.commun.facteur
        PlaceAgrandieHumalis(z: z) { content.scaleEffect(z, anchor: .topLeading) }
    }
}
private struct PlaceAgrandieHumalis: Layout {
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

    private init() { mode = Mode(rawValue: UserDefaults.standard.string(forKey: "humalis:theme") ?? "") ?? Configuration.themeDeDepart; poser() }

    func definir(_ nouveau: Mode) {
        if nouveau == .bascule { mode = mode == .sombre ? .clair : .sombre }
        else { mode = nouveau }
        UserDefaults.standard.set(mode.rawValue, forKey: "humalis:theme")
        poser()
    }

    /** Sur Mac, le thème se pose sur toute l'application : sans thème à elle, elle suit le système, et ses pages changent avec la barre de leur fenêtre. */
    private func poser() {
        #if os(macOS)
        NSApplication.shared.appearance = schema.flatMap { NSAppearance(named: $0 == .dark ? .darkAqua : .aqua) }
        #endif
    }

    var schema: ColorScheme? { mode == .clair ? .light : mode == .sombre ? .dark : nil }
}

#if os(iOS)
/** Le thème choisi se pose sur la fenêtre, avant sa première image. */
private struct ThemeDeLaFenetreHumalis: UIViewRepresentable {
    let style: UIUserInterfaceStyle
    final class Vue: UIView {
        var style = UIUserInterfaceStyle.unspecified { didSet { window?.overrideUserInterfaceStyle = style } }
        override func willMove(toWindow fenetre: UIWindow?) {
            super.willMove(toWindow: fenetre)
            fenetre?.overrideUserInterfaceStyle = style
        }
    }
    func makeUIView(context: Context) -> Vue {
        let vue = Vue()
        vue.isUserInteractionEnabled = false
        vue.isAccessibilityElement = false
        vue.style = style
        return vue
    }
    func updateUIView(_ vue: Vue, context: Context) { if vue.style != style { vue.style = style } }
}
#endif

extension View {
    /**
     * Le thème de toute l'application. Sur iPhone et iPad, « preferredColorScheme » fixerait aussi la couleur de l'heure et de la batterie :
     * en clair, noires même sur une image noire. Posé sur la fenêtre, le système les accorde à ce qu'il y a dessous. Sur Mac, il laisserait
     * la page dans l'ancien thème au retour à celui du système : Apparence le pose sur l'application.
     */
    @ViewBuilder func themeHumalis(_ schema: ColorScheme?) -> some View {
        #if os(iOS)
        background(ThemeDeLaFenetreHumalis(style: schema == .light ? .light : schema == .dark ? .dark : .unspecified).frame(width: 0, height: 0))
        #else
        self
        #endif
    }
}

/** Les fichiers de passage de cette application, et d'elle seule : sur Mac, le dossier temporaire est commun à tous les programmes. */
enum DossierDePassage {
    static var url: URL { FileManager.default.temporaryDirectory.appendingPathComponent("humalis-" + (Bundle.main.bundleIdentifier ?? "application"), isDirectory: true) }
    /** Le dossier, prêt à recevoir un fichier. */
    static var ouvert: URL {
        try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }
}

/**
 * Vérifie qu'une adresse de fichier venue de l'extérieur (presse-papiers, partage) désigne un vrai fichier régulier
 * hors des dossiers internes de l'application (même derrière un lien symbolique).
 */
func fichierExterneSurHumalis(_ url: URL, interditsSupplementaires: [URL] = []) -> URL? {
    guard url.isFileURL else { return nil }
    let resolue = url.standardizedFileURL.resolvingSymlinksInPath()
    guard let valeurs = try? resolue.resourceValues(forKeys: [.isRegularFileKey, .isDirectoryKey]),
          valeurs.isRegularFile == true, valeurs.isDirectory != true else { return nil }
    let fm = FileManager.default
    let id = Bundle.main.bundleIdentifier ?? "humalis"
    let paquet = Bundle.main.bundleURL
    let racinePaquet = (paquet.pathExtension == "app" || paquet.pathExtension == "appex") ? paquet : (Bundle.main.executableURL ?? paquet)
    var interdits: [URL] = [racinePaquet, DossierDePassage.url] + interditsSupplementaires
    if let support = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask).first {
        interdits.append(support.appendingPathComponent(id, isDirectory: true))
        interdits.append(support.appendingPathComponent("humalis", isDirectory: true))
    }
    if let caches = fm.urls(for: .cachesDirectory, in: .userDomainMask).first {
        interdits.append(caches.appendingPathComponent(id, isDirectory: true))
    }
    if let biblio = fm.urls(for: .libraryDirectory, in: .userDomainMask).first {
        #if os(iOS)
        interdits.append(biblio)
        #else
        for sous in ["Containers/\(id)", "Group Containers", "Preferences", "Cookies", "HTTPStorages", "WebKit", "Keychains"] {
            interdits.append(biblio.appendingPathComponent(sous, isDirectory: true))
        }
        #endif
    }
    let cible = resolue.path
    for dossier in interdits {
        let base = dossier.standardizedFileURL.resolvingSymlinksInPath().path
        let prefixe = base.hasSuffix("/") ? base : base + "/"
        if cible == base || cible.hasPrefix(prefixe) { return nil }
    }
    return resolue
}
// FIN_GARDE_FICHIER_EXTERNE

/** Les textes venus d'une réponse que le serveur réserve (« Cache-Control: no-store ») : une clé, un code. En mémoire seulement, et pour cette session. */
@MainActor enum ValeursReservees {
    private static var textes: [String] = []
    static func noter(_ v: ValeurHumalis) {
        switch v {
        case .texte(let t): if t.count >= 8, !textes.contains(t) { textes.append(t); if textes.count > 300 { textes.removeFirst() } }
        case .fiche(let f): for (_, x) in f { noter(x) }
        case .liste(let l): for x in l { noter(x) }
        default: break
        }
    }
    static func contient(_ texte: String) -> Bool { textes.contains { texte.contains($0) } }
    static func oublier() { textes = [] }
}

/**
 * « secret » : la copie reste sur cet appareil (ni presse-papiers partagé, ni historique) et s'efface au bout de deux minutes. Une valeur
 * réservée par le serveur se reconnaît seule ; une copie ordinaire reste comme d'habitude.
 */
@MainActor func copier(_ texte: String, message: String?, secret: Bool = false) {
    let reserve = secret || ValeursReservees.contient(texte)
    #if os(macOS)
    let presse = NSPasteboard.general
    if reserve { presse.prepareForNewContents(with: .currentHostOnly) } else { presse.clearContents() }
    presse.setString(texte, forType: .string)
    if reserve {
        // Le signe que lisent les historiques de presse-papiers : ne pas garder.
        presse.setString("", forType: NSPasteboard.PasteboardType("org.nspasteboard.ConcealedType"))
        let ici = presse.changeCount
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(120))
            if NSPasteboard.general.changeCount == ici { NSPasteboard.general.clearContents() }
        }
    }
    #elseif os(watchOS) || os(tvOS)
    // La montre et la télévision n'ont pas de presse-papier.
    #else
    if reserve { UIPasteboard.general.setItems([["public.utf8-plain-text": texte]], options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(120)]) }
    else { UIPasteboard.general.string = texte }
    #endif
    if let message { Messages.commun.afficher(message, .reussite) }
}

/** Vérifie une adresse ouverte hors de l'application (navigateur, courriel sans pièce jointe, téléphone), comme sur Windows. */
func adresseExterneSureHumalis(_ complete: String) -> URL? {
    guard !complete.isEmpty, complete.count <= 4096 else { return nil }
    for s in complete.unicodeScalars {
        let v = s.value
        if v <= 0x20 || v == 0x22 || v == 0x7F || v == 0x200B || v == 0x200E || v == 0x200F || v == 0x2028 || v == 0x2029 || v == 0xFEFF || (v >= 0x202A && v <= 0x202E) || (v >= 0x2066 && v <= 0x2069) {
            return nil
        }
    }
    guard let comp = URLComponents(string: complete), let schema = comp.scheme?.lowercased() else { return nil }
    switch schema {
    case "https", "http":
        guard comp.user == nil, comp.password == nil, let hote = comp.host, !hote.isEmpty, let url = comp.url else { return nil }
        return url
    case "mailto":
        let permis: Set<String> = ["to", "cc", "bcc", "subject", "body"]
        if let requete = comp.percentEncodedQuery, !requete.isEmpty {
            for morceau in requete.split(whereSeparator: { $0 == "&" || $0 == ";" }) where !morceau.isEmpty {
                let brut = String(morceau.split(separator: "=", maxSplits: 1).first ?? "")
                let champ = (brut.removingPercentEncoding ?? brut).trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                if !permis.contains(champ) { return nil }
            }
        }
        return comp.url
    case "tel":
        guard comp.percentEncodedQuery == nil, comp.percentEncodedFragment == nil else { return nil }
        let numero = (comp.percentEncodedPath.removingPercentEncoding ?? comp.path).replacingOccurrences(of: " ", with: "")
        guard numero.range(of: #"^\+?[0-9][0-9\-.()]{0,31}$"#, options: .regularExpression) != nil else { return nil }
        return URL(string: "tel:" + numero)
    default:
        return nil
    }
}
// FIN_ADRESSE_EXTERNE_SURE

@MainActor func ouvrirExterne(_ adresse: String) {
    // « /images/logo.svg » : un fichier du site, qui n'est pas dans l'application ; il s'ouvre sur le site en ligne
    // (bloc « site : », ligne « adresse »), sinon sur le serveur.
    let propre = adresse.trimmingCharacters(in: .whitespaces)
    let site = Configuration.adresseDuSite.isEmpty ? String(Configuration.serveur.reversed().drop(while: { $0 == "/" }).reversed()) : Configuration.adresseDuSite
    let complete = propre.hasPrefix("/") && !propre.hasPrefix("//") ? site + propre : propre
    guard let url = adresseExterneSureHumalis(complete) else {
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
    let url = DossierDePassage.ouvert.appendingPathComponent(fichier)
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
`;

export const LANGUES_SWIFT = String.raw`// Produit par Humalis : la langue choisie par la personne, gardée par son appareil.
import SwiftUI

@MainActor @Observable final class Langues {
    static let commun = Langues()
    private(set) var code: String
    /** La personne n'a pas choisi : la langue suit celle de l'appareil. */
    private(set) var automatique: Bool

    private init() {
        let gardee = UserDefaults.standard.string(forKey: "humalis:langue").flatMap { g in Configuration.langues.contains { $0.code == g } ? g : nil }
        automatique = gardee == nil
        code = gardee ?? Langues.deLAppareil
    }

    /** La langue de l'appareil si l'application l'a, sinon la première. */
    private static var deLAppareil: String {
        let appareil = Locale.preferredLanguages.first.map { String($0.prefix(2)) }
        return Configuration.langues.first { $0.code == appareil }?.code ?? Configuration.langues[0].code
    }

    func changer(_ nouvelle: String) {
        automatique = false
        code = nouvelle
        UserDefaults.standard.set(nouvelle, forKey: "humalis:langue")
    }

    /** « changer langue par automatique » : le choix gardé s'efface. */
    func suivreAppareil() {
        UserDefaults.standard.removeObject(forKey: "humalis:langue")
        automatique = true
        code = Langues.deLAppareil
    }
}

/** Le texte dans la langue choisie, sinon dans la langue de base du site. */
@MainActor func t(_ versions: [String: String]) -> String {
    versions[Langues.commun.code] ?? versions[Configuration.langues[0].code] ?? versions.values.first ?? ""
}

/**
 * Un message de Humalis dans la langue choisie. À l'écran, la langue lue est celle que SwiftUI observe : la vue se redessine
 * quand la personne en change. Hors du fil de l'écran, il la relit sur l'appareil.
 */
func messageHumalis(_ versions: [String: String]) -> String {
    let code = Thread.isMainThread ? MainActor.assumeIsolated { Langues.commun.code } : Configuration.langueEnvoyee
    return versions[code] ?? versions[Configuration.langues[0].code] ?? versions.values.first ?? ""
}

struct SelecteurLangueHumalis: View {
    var body: some View {
        Picker("Langue", selection: Binding(get: { Langues.commun.code }, set: { Langues.commun.changer($0) })) {
            ForEach(Configuration.langues, id: \.code) { langue in Text(verbatim: langue.nom).tag(langue.code) }
        }
        .pickerStyle(.segmented)
        .fixedSize()
    }
}
`;

/** Le serveur, les sources et la connexion. */
export const SERVEUR_SWIFT = String.raw`// Produit par Humalis : les requêtes vers le serveur et les API, et la session.
import SwiftUI

// ErreurHumalis, pasDeReponse et raisonDe sont dans Valeurs.swift : « refuser » et « essayer » s'en servent aussi sans serveur.

/** L'état de la requête d'une variable : « produits est en chargement », « erreur de produits ». */
struct EtatRequete {
    enum Statut { case repos, chargement, erreur, introuvable }
    var statut: Statut = .repos
    var message: String = ""
}

/** Une API existante (« source "…" : »). Un jeton secret n'est jamais dans l'application. */
struct SourceHumalis: Sendable {
    enum Place: Sendable { case autorisation, entete(String), parametre(String) }
    let nom: String
    let adresse: String
    var entetes: [(String, String)] = []
    var jeton: (valeur: String, place: Place)? = nil
    var enveloppe: String? = nil
    var erreurDans: String? = nil
    /** Les jetons de session de l'application voyagent avec les appels (« session astratra »). */
    var session: Bool = false
    var essais: Int = 2
    var delai: Double = 10_000
    var noms = NomsDeSource()
}

${NOMS_DE_CHAMPS_SWIFT}

${REPONSES_SWIFT}

/** Vrai seulement pour une adresse de paiement https (ou http local de développement), sans userinfo ni hôte contourné. */
func adressePaiementSureHumalis(_ url: String) -> Bool {
    let propre = url.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !propre.isEmpty, propre.count <= 4096 else { return false }
    for s in propre.unicodeScalars {
        let v = s.value
        if v <= 0x20 || v == 0x22 || v == 0x7F || v == 0x200B || v == 0x200E || v == 0x200F || v == 0x2028 || v == 0x2029 || v == 0xFEFF || (v >= 0x202A && v <= 0x202E) || (v >= 0x2066 && v <= 0x2069) {
            return false
        }
    }
    guard let comp = URLComponents(string: propre),
          comp.user == nil, comp.password == nil,
          let schema = comp.scheme?.lowercased(), let hote = comp.host?.lowercased(), !hote.isEmpty else { return false }
    if schema == "https" { return true }
    return schema == "http" && ["localhost", "127.0.0.1", "::1", "[::1]"].contains(hote)
}
// FIN_ADRESSE_PAIEMENT_SURE

/**
 * Une redirection n'est suivie que pour une lecture, vers https, et sans jamais porter un secret (jeton, session, en-tête
 * d'une source) à un autre hôte : un envoi redirigé, ou un « http: », est refusé.
 */
private class RedirectionsSuresHumalis: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    private static let anodins: Set<String> = ["accept", "accept-language", "accept-encoding", "content-type", "user-agent"]
    private static func portEffectif(_ url: URL) -> Int {
        if let p = url.port { return p }
        switch url.scheme?.lowercased() {
        case "https": return 443
        case "http": return 80
        default: return -1
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        guard let depart = task.originalRequest, (depart.httpMethod ?? "GET") == "GET", let de = depart.url, let vers = request.url,
              let hote = vers.host?.lowercased(), vers.user == nil, vers.password == nil else { return completionHandler(nil) }
        let memeHote = hote == de.host?.lowercased()
        let memeOrigine = memeHote && vers.scheme?.lowercased() == de.scheme?.lowercased() && Self.portEffectif(vers) == Self.portEffectif(de)
        let https = vers.scheme?.lowercased() == "https"
        let secret = (depart.allHTTPHeaderFields ?? [:]).keys.contains { !Self.anodins.contains($0.lowercased()) }
        completionHandler(memeOrigine || (https && !secret) ? request : nil)
    }
}

/**
 * Les lignes d'un flux SSE permanent (« en direct »), plafonnées ligne par ligne (64 Kio par ligne) : un flux sain
 * peut durer indéfiniment, mais une ligne sans « \n » est coupée aussitôt sans remplir la mémoire.
 */
struct LignesDirectBorneesHumalis: AsyncSequence, Sendable {
    typealias Element = String
    let flux: URLSession.AsyncBytes
    var octetsMaxParLigne = 65_536

    struct AsyncIterator: AsyncIteratorProtocol {
        var octets: URLSession.AsyncBytes.AsyncIterator
        let octetsMaxParLigne: Int

        mutating func next() async throws -> String? {
            var ligne = Data()
            while let octet = try await octets.next() {
                if octet == 10 {
                    if ligne.last == 13 { ligne.removeLast() }
                    return String(decoding: ligne, as: UTF8.self)
                }
                if ligne.count >= octetsMaxParLigne {
                    throw ErreurHumalis.refus("Ligne SSE trop longue.")
                }
                ligne.append(octet)
            }
            if ligne.isEmpty { return nil }
            if ligne.last == 13 { ligne.removeLast() }
            return String(decoding: ligne, as: UTF8.self)
        }
    }

    func makeAsyncIterator() -> AsyncIterator {
        AsyncIterator(octets: flux.makeAsyncIterator(), octetsMaxParLigne: octetsMaxParLigne)
    }
}
// FIN_LIGNES_DIRECT_BORNEES

/**
 * Les lignes d'un flux d'événements, sans jamais garder plus que ce plafond en mémoire : « lines » attendrait la fin d'une
 * ligne qui ne finit pas. La lecture des octets se fait hors du fil de l'écran : seule chaque ligne y revient.
 */
struct LignesBorneesHumalis: AsyncSequence, Sendable {
    typealias Element = String
    let flux: URLSession.AsyncBytes
    let tropLong: String
    var octetsMax = 8_388_608

    struct AsyncIterator: AsyncIteratorProtocol {
        var octets: URLSession.AsyncBytes.AsyncIterator
        let tropLong: String
        var reste: Int

        mutating func next() async throws -> String? {
            var ligne = Data()
            while let octet = try await octets.next() {
                reste -= 1
                if reste < 0 { throw ErreurHumalis.refus(tropLong) }
                if octet != 10 { ligne.append(octet); continue }
                if ligne.last == 13 { ligne.removeLast() }
                // Une ligne vide compte : elle finit un événement.
                return String(decoding: ligne, as: UTF8.self)
            }
            return ligne.isEmpty ? nil : String(decoding: ligne, as: UTF8.self)
        }
    }

    func makeAsyncIterator() -> AsyncIterator { AsyncIterator(octets: flux.makeAsyncIterator(), tropLong: tropLong, reste: octetsMax) }
}

/** Le début d'une réponse (un message d'erreur) : le reste n'est pas gardé. */
func debutDuFluxHumalis(_ flux: URLSession.AsyncBytes, octetsMax: Int = 1_048_576) async throws -> Data {
    var corps = Data()
    for try await octet in flux {
        corps.append(octet)
        if corps.count >= octetsMax { break }
    }
    return corps
}

${ADRESSES_SWIFT.trim()}

/**
 * La preuve récente : avant une action sensible, une API existante répond 403 { code: "preuve_recente_requise" }. La
 * personne confirme avec sa clé d'accès, une seule fois pour toutes les requêtes refusées ensemble, puis chacune repart
 * une fois. Le serveur reste seul juge de la durée : rien n'est gardé ici.
 */
@MainActor final class PreuveRecenteHumalis {
    static let commun = PreuveRecenteHumalis()
    /** La fenêtre de la clé d'accès (CompteSecurise.swift), branchée au lancement ; sans elle, le refus de l'API s'affiche tel quel. */
    var demander: (@MainActor () async throws -> Void)?
    /** Le nombre de preuves déjà données : une requête le note avant de partir. */
    private(set) var combien = 0
    private var enCours: Task<String?, Never>?

    func demandee(_ donnees: Data, _ reponse: HTTPURLResponse, source: SourceHumalis?) -> Bool {
        guard demander != nil, source?.session == true, reponse.statusCode == 403, let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else { return false }
        return corps["code"] == .texte("preuve_recente_requise")
    }

    /** Attend une preuve donnée après « depuis » ; lève la raison si la personne renonce. */
    func assurer(depuis: Int) async throws {
        if combien > depuis { return }
        let demande = enCours ?? Task {
            defer { enCours = nil }
            do {
                try await demander?()
                combien += 1
                return nil
            } catch { return raisonDe(error) }
        }
        enCours = demande
        if let raison = await demande.value { throw ErreurHumalis.refus(raison) }
    }
}

@MainActor final class Serveur {
    static let commun = Serveur()

    private static let redirections = RedirectionsSuresHumalis()
    /**
     * Les messages du serveur dans la langue de l'application, pas dans celle de l'appareil : l'en-tête est réglé avec la
     * session réseau, refaite quand la personne change de langue. Les envois déjà partis finissent avec l'ancienne.
     */
    private var ouverte: (langue: String, session: URLSession)?
    private var session: URLSession {
        let langue = Configuration.langueEnvoyee
        if let ouverte, ouverte.langue == langue { return ouverte.session }
        ouverte?.session.finishTasksAndInvalidate()
        let reglages = URLSessionConfiguration.default
        reglages.httpCookieStorage = nil
        reglages.httpShouldSetCookies = false
        // Pas de cache caché : après un envoi, une lecture doit voir la nouvelle réponse.
        reglages.urlCache = nil
        reglages.requestCachePolicy = .reloadIgnoringLocalCacheData
        reglages.httpAdditionalHeaders = ["Accept-Language": langue]
        let neuve = URLSession(configuration: reglages, delegate: Serveur.redirections, delegateQueue: nil)
        ouverte = (langue, neuve)
        return neuve
    }
    /** La session réseau de l'application, que la connexion emploie aussi : les mêmes redirections refusées. */
    var sessionReseau: URLSession { session }

    /**
     * L'adresse du serveur : celle de la compilation. HUMALIS_SERVEUR la remplace seulement dans une construction de
     * mise au point (Debug) : une application publiée n'envoie jamais ses jetons à une autre adresse.
     */
    static var base: String {
        #if DEBUG
        let adresse = ProcessInfo.processInfo.environment["HUMALIS_SERVEUR"] ?? Configuration.serveur
        #else
        let adresse = Configuration.serveur
        #endif
        return adresse.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
    }

    /** Le jeton CSRF posé par le serveur : un visiteur sans connexion le renvoie avec ses envois. */
    private var jetonCsrf: String?

    private func retenirCsrf(_ reponse: HTTPURLResponse) {
        guard let cookies = reponse.value(forHTTPHeaderField: "Set-Cookie"), let debut = cookies.range(of: "astratra_csrf=") else { return }
        let valeur = cookies[debut.upperBound...].prefix { $0 != ";" && $0 != "," }
        if !valeur.isEmpty { jetonCsrf = String(valeur) }
    }

    private func url(_ adresse: String, id: String?, source: SourceHumalis?, filtres: [(String, String)]) throws -> URL {
        let base = source?.adresse ?? Serveur.base
        let sure = try adresseSure(adresse, id: id)
        let chemin = sure.hasPrefix("/") ? sure : "/" + sure
        let texte = base.trimmingCharacters(in: CharacterSet(charactersIn: "/")) + chemin
        guard var composantes = URLComponents(string: texte) else { throw ErreurHumalis.refus(pasDeReponse) }
        var parametres = composantes.queryItems ?? []
        // Une valeur absente n'est pas envoyée : un filtre vide ne fait pas « ?categorie= ».
        for (cle, valeur) in filtres where !valeur.isEmpty { parametres.append(URLQueryItem(name: cle, value: valeur)) }
        if case .parametre(let nom)? = source?.jeton?.place, let jeton = source?.jeton?.valeur { parametres.append(URLQueryItem(name: nom, value: jeton)) }
        if !parametres.isEmpty { composantes.queryItems = parametres }
        guard let url = composantes.url else { throw ErreurHumalis.refus(pasDeReponse) }
        return url
    }

    /** Un envoi commencé va au bout, même si la page qui l'a fait est quittée pendant que le serveur répond ; une lecture s'arrête avec elle. */
    private func envoyerRequete(_ requete: URLRequest, source: SourceHumalis?) async throws -> (Data, HTTPURLResponse) {
        if requete.httpMethod == "GET" { return try await envoyerMaintenant(requete, source: source) }
        JetonsRequetes.unEnvoi()
        return try await Task { try await envoyerMaintenant(requete, source: source) }.value
    }

    /** Un appel brut, avec le jeton de session ; sur un 401, la session se renouvelle et l'appel repart une fois. */
    private func envoyerMaintenant(_ requete: URLRequest, source: SourceHumalis?) async throws -> (Data, HTTPURLResponse) {
        var essai = requete
        let avecSession = source == nil || source?.session == true
        if avecSession, let jeton = Session.commun.jeton {
            essai.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
        } else if avecSession, requete.httpMethod != "GET" {
            // Un visiteur : le serveur demande le jeton CSRF qu'il a posé à la première lecture.
            if jetonCsrf == nil, var amorce = Optional(requete) {
                amorce.httpMethod = "GET"
                amorce.httpBody = nil
                if let (_, premiere) = try? await lancer(amorce, source: source) { retenirCsrf(premiere) }
            }
            if let jetonCsrf {
                essai.setValue("astratra_csrf=\(jetonCsrf)", forHTTPHeaderField: "Cookie")
                essai.setValue(jetonCsrf, forHTTPHeaderField: "x-csrf-token")
            }
        }
        var (donnees, reponse) = try await lancer(essai, source: source)
        if reponse.statusCode == 401, avecSession, let jeton = try await jetonNeuf(essai, donnees, source: source) {
            essai.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
            (donnees, reponse) = try await lancer(essai, source: source)
        }
        retenirCsrf(reponse)
        return (donnees, reponse)
    }

    /**
     * Après un 401 : le jeton neuf avec lequel la requête peut repartir. Quand la session de l'API est toujours ouverte, le 401
     * est sa réponse (un mot de passe actuel faux) : elle est levée tout de suite, et un envoi ne part jamais deux fois.
     * Une requête garde le compte qui l'a envoyée : sans jeton au départ, ou quand le compte a changé, elle ne repart pas.
     */
    private func jetonNeuf(_ envoyee: URLRequest, _ donnees: Data, source: SourceHumalis?) async throws -> String? {
        let parti = envoyee.value(forHTTPHeaderField: "Authorization")
        if let source, source.session, let parti, parti == Session.commun.jeton.map({ "Bearer \($0)" }), await sessionOuverte(source) {
            throw refusSessionOuverte(donnees, source: source) ?? refus(donnees, code: 401, source: source)
        }
        return await Session.commun.jetonNeuf(parti)
    }

    /** Une lecture en flux refusée (401) : la même demande avec un jeton neuf de sa session, ou rien. */
    private func repartie(_ envoyee: URLRequest) async -> URLRequest? {
        guard let jeton = await Session.commun.jetonNeuf(envoyee.value(forHTTPHeaderField: "Authorization")) else { return nil }
        var r = envoyee
        r.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
        return r
    }

    /** Un appel dont le code de réponse compte (la synchronisation, le compte), avec le même renouvellement de session que les autres. */
    func brut(_ adresse: String, methode: String, envoi: [String: ValeurHumalis]? = nil, filtres: [(String, String)] = []) async throws -> (statut: Int, corps: ValeurHumalis) {
        var r = try requete(adresse, methode: methode, id: nil, envoi: envoi, source: nil, filtres: filtres)
        r.timeoutInterval = 30
        let (donnees, reponse) = try await envoyerRequete(r, source: nil)
        return (reponse.statusCode, (try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)) ?? .rien)
    }

    private func lancer(_ requete: URLRequest, source: SourceHumalis?) async throws -> (Data, HTTPURLResponse) {
        // Seules les lectures sont rejouées : un envoi rejoué pourrait commander deux fois.
        let essais = requete.httpMethod == "GET" ? (source?.essais ?? 0) : 0
        var tentative = 0
        func pause() async { try? await Task.sleep(for: .milliseconds(tentative == 0 ? 500 : 1500)) }
        while true {
            do {
                let (donnees, reponse) = try await ReponseBorneeHumalis.lire(requete, session)
                guard let http = reponse as? HTTPURLResponse else { throw ErreurHumalis.refus(pasDeReponse) }
                if tentative < essais && [429, 502, 503, 504].contains(http.statusCode) {
                    await pause()
                    tentative += 1
                    continue
                }
                return (donnees, http)
            } catch let erreur as ErreurHumalis {
                throw erreur
            } catch {
                if tentative < essais {
                    await pause()
                    tentative += 1
                    continue
                }
                let coupures: [URLError.Code] = [.notConnectedToInternet, .cannotConnectToHost, .cannotFindHost, .dnsLookupFailed, .dataNotAllowed, .internationalRoamingOff, .timedOut, .networkConnectionLost]
                if let coupure = error as? URLError, coupures.contains(coupure.code) { throw ErreurHumalis.sansReseau }
                throw ErreurHumalis.refus(pasDeReponse)
            }
        }
    }

    private func requete(_ adresse: String, methode: String, id: String?, envoi: [String: ValeurHumalis]?, source: SourceHumalis?, filtres: [(String, String)]) throws -> URLRequest {
        var r = URLRequest(url: try url(adresse, id: id, source: source, filtres: filtres))
        r.httpMethod = methode
        if let delai = source?.delai { r.timeoutInterval = delai / 1000 }
        r.setValue("application/json", forHTTPHeaderField: "Accept")
        if source == nil || source?.session == true { r.setValue("1", forHTTPHeaderField: "x-humalis-mobile") }
        for (nom, valeur) in source?.entetes ?? [] { r.setValue(valeur, forHTTPHeaderField: nom) }
        switch source?.jeton?.place {
        case .autorisation?: r.setValue("Bearer \(source!.jeton!.valeur)", forHTTPHeaderField: "Authorization")
        case .entete(let nom)?: r.setValue(source!.jeton!.valeur, forHTTPHeaderField: nom)
        default: break
        }
        if let envoi {
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = try? JSONEncoder().encode(source?.noms.envoyes(envoi) ?? envoi)
        }
        return r
    }

    private func suivre(_ depart: ValeurHumalis, _ chemin: String?) -> ValeurHumalis {
        (chemin ?? "").split(separator: ".").reduce(depart) { $0[String($1)] }
    }

    private func refus(_ donnees: Data, code: Int, source: SourceHumalis?) -> ErreurHumalis {
        .refusDuServeur(raisonDuRefus(donnees, code: code, source: source), statut: code)
    }

    private func raisonDuRefus(_ donnees: Data, code: Int, source: SourceHumalis?) -> String {
        if source != nil && code == 429 { return "Trop de demandes en peu de temps. Patientez un moment, puis réessayez." }
        if source != nil && code == 401 { return "Connectez-vous pour continuer." }
        let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)
        var texte = suivre(corps ?? .rien, source?.erreurDans ?? "erreur").enTexte
        if source != nil && code == 404 && texte.isEmpty { return "Ce que vous cherchez n'existe pas." }
        // Un 503 porte une phrase écrite pour la personne (une pause, un plafond) ; le texte des autres 5xx est un détail interne.
        if texte.isEmpty || (source != nil && code >= 500 && code != 503) { return pasDeReponse }
        texte = texte.prefix(1).uppercased() + texte.dropFirst()
        return texte.hasSuffix(".") ? texte : texte + "."
    }

    /**
     * Le refus d'une source. Un 401 ne dit pas toujours que la session est finie : elle se relit une fois, et si elle est
     * toujours ouverte, l'API refuse autre chose (un mot de passe actuel faux) et sa phrase le dit.
     */
    private func refusDe(_ donnees: Data, code: Int, source: SourceHumalis) async -> ErreurHumalis {
        if code == 401, source.session, let erreur = refusSessionOuverte(donnees, source: source), await sessionOuverte(source) { return erreur }
        return refus(donnees, code: code, source: source)
    }

    /** Ce que l'API dit d'un 401 quand la session est ouverte ; rien sans phrase d'elle. */
    private func refusSessionOuverte(_ donnees: Data, source: SourceHumalis) -> ErreurHumalis? {
        guard source.erreurDans != nil, let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else { return nil }
        let texte = suivre(corps, source.erreurDans).enTexte
        return texte.isEmpty ? nil : .refusDuServeur(texte.prefix(1).uppercased() + texte.dropFirst() + (texte.hasSuffix(".") ? "" : "."), statut: 401)
    }

    private var relectures: [String: Task<Bool, Never>] = [:]

    /** La session de cette API est-elle toujours ouverte ? Des refus arrivés ensemble partagent une seule relecture. */
    private func sessionOuverte(_ source: SourceHumalis) async -> Bool {
        if let enCours = relectures[source.adresse] { return await enCours.value }
        let relecture = Task { await relireLaSession(source) }
        relectures[source.adresse] = relecture
        defer { relectures[source.adresse] = nil }
        return await relecture.value
    }

    /** Une coupure ne prouve pas que la session est ouverte. */
    private func relireLaSession(_ source: SourceHumalis) async -> Bool {
        guard let jeton = Session.commun.jeton, var r = try? requete("/auth/me", methode: "GET", id: nil, envoi: nil, source: source, filtres: []) else { return false }
        r.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
        guard let (donnees, reponse) = try? await ReponseBorneeHumalis.lire(r, session, octetsMax: 8_388_608), let http = reponse as? HTTPURLResponse, (200..<300).contains(http.statusCode),
              let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else { return false }
        return !corps["data"]["id"].enTexte.isEmpty
    }

    /** Un appel qui lève son erreur ; nil pour une réponse vide ou un élément qui n'existe plus. */
    @inline(never) @_semantics("optimize.sil.specialize.generic.never")
    func appel<T: Decodable>(_ adresse: String, comme type: T.Type, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, cleEnvoi: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, sansReponse: Bool = false) async throws -> T? {
        suivi?(EtatRequete(statut: .chargement))
        do {
            let verbe = methode ?? (envoi != nil ? "POST" : "GET")
            // Sans identifiant (une page pas encore remplie), il n'y a rien à lire : la valeur actuelle reste.
            if source == nil, verbe == "GET", id?.isEmpty == true {
                suivi?(EtatRequete(statut: .introuvable))
                return nil
            }
            // Une valeur hors de ses limites n'est pas envoyée : la raison s'affiche comme un refus du serveur.
            if source == nil, let envoi, let faute = Limites.faute(adresse, verbe, id, envoi) { throw ErreurHumalis.refus(faute) }
            var r = try requete(adresse, methode: verbe, id: id, envoi: envoi, source: source, filtres: filtres)
            if let cleEnvoi { r.setValue(cleEnvoi, forHTTPHeaderField: "X-Humalis-Envoi") }
            let depuis = PreuveRecenteHumalis.commun.combien
            var (donnees, reponse) = try await envoyerRequete(r, source: source)
            if PreuveRecenteHumalis.commun.demandee(donnees, reponse, source: source) {
                try await PreuveRecenteHumalis.commun.assurer(depuis: depuis)
                (donnees, reponse) = try await envoyerRequete(r, source: source)
            }
            // Le premier essai de cet envoi tourne encore sur le serveur : on réessaiera.
            if reponse.statusCode == 409 && cleEnvoi != nil { throw ErreurHumalis.sansReseau }
            if reponse.statusCode == 404 && verbe == "GET" && source == nil {
                suivi?(EtatRequete(statut: .introuvable))
                return nil
            }
            if reponse.statusCode == 401 && source == nil { throw ErreurHumalis.refusDuServeur("Connectez-vous pour continuer.", statut: 401) }
            guard (200..<300).contains(reponse.statusCode) else {
                let erreur = if let source { await refusDe(donnees, code: reponse.statusCode, source: source) } else { refus(donnees, code: reponse.statusCode, source: nil) }
                if reponse.statusCode == 404 {
                    suivi?(EtatRequete(statut: .introuvable, message: raisonDe(erreur)))
                    if suivi != nil { return nil }
                }
                throw erreur
            }
            // Une réponse qu'aucune variable n'attend n'est pas lue ; celle d'une API qui ne se lit pas est une erreur.
            if donnees.isEmpty || sansReponse {
                suivi?(EtatRequete(statut: .repos))
                return nil
            }
            let json = source == nil ? try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) : try lireReponse(donnees, enveloppe: source?.enveloppe)
            if let json, (reponse.value(forHTTPHeaderField: "Cache-Control") ?? "").lowercased().contains("no-store") { ValeursReservees.noter(json) }
            suivi?(EtatRequete(statut: .repos))
            guard let json else { return nil }
            let recue = suivre(json, dans)
            let valeur = source?.noms.recus(recue) ?? recue
            if valeur == .rien { return nil }
            // On attendait une liste et on reçoit autre chose : la valeur actuelle est gardée.
            guard let lue = Serveur.decoder(valeur, T.self) else { return nil }
            return lue
        } catch {
            // La page a été quittée pendant la lecture : la variable n'est pas « en erreur ».
            if !Task.isCancelled { suivi?(EtatRequete(statut: .erreur, message: raisonDe(error))) }
            throw error
        }
    }

    fileprivate static func decoder<T: Decodable>(_ valeur: ValeurHumalis, _ type: T.Type) -> T? {
        guard let donnees = try? JSONEncoder().encode(valeur) else { return nil }
        return try? JSONDecoder().decode(T.self, from: donnees)
    }

    /** Une lecture ou un envoi : en cas d'échec, un message s'affiche et la valeur actuelle est gardée. */
    @inline(never) @_semantics("optimize.sil.specialize.generic.never")
    func lire<T: Decodable>(_ adresse: String, comme type: T.Type, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, horsLigne: Bool = false) async -> T? {
        do {
            return try await appel(adresse, comme: type, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans, suivi: suivi)
        } catch {
            // Sans réseau, une variable « hors ligne » montre simplement ce qu'elle a gardé.
            if horsLigne && raisonDe(error) == pasDeReponse { return nil }
            // La page a été quittée pendant la lecture : ce n'est pas une panne, il n'y a rien à dire.
            if Task.isCancelled { return nil }
            // La page parle de l'état de la variable : elle montre l'erreur elle-même.
            if suivi == nil { dire(error) }
            return nil
        }
    }

    func appelSansReponse(_ adresse: String, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, cleEnvoi: String? = nil) async throws {
        _ = try await appel(adresse, comme: ValeurHumalis.self, methode: methode, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans, cleEnvoi: cleEnvoi, sansReponse: true)
    }

    /** Vrai si l'appel a réussi ; sinon un message s'affiche. */
    func appelReussi(_ adresse: String, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil) async -> Bool {
        do {
            try await appelSansReponse(adresse, methode: methode, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans)
            return true
        } catch {
            // La page a été quittée pendant l'envoi : ce n'est pas une panne, il n'y a rien à dire.
            if !Task.isCancelled { dire(error) }
            return false
        }
    }

    /** Un envoi dont dépend la suite d'un événement : ce qu'il rend (nil pour une réponse vide), ou rien du tout après avoir dit le refus. */
    func tenter<T>(muet: Bool = false, _ envoi: @MainActor () async throws -> T) async -> T? {
        do {
            return try await envoi()
        } catch {
            // La page a été quittée, ou montre l'erreur elle-même (l'état de sa variable) : il n'y a rien à dire.
            // Une session finie pendant la demande non plus.
            if case ErreurHumalis.annulee = error { return nil }
            if !muet && !Task.isCancelled { dire(error) }
            return nil
        }
    }

    private func dire(_ erreur: Error) {
        let raison = raisonDe(erreur)
        Messages.commun.afficher(raison == pasDeReponse ? "Le serveur n'a pas répondu. Réessayez dans un instant." : raison, .erreur)
    }

    /** La session ou le jeton CSRF d'un visiteur, posés sur une requête qui ne passe pas par « appel ». */
    private func identifiee(_ requete: URLRequest) async -> URLRequest {
        var r = requete
        r.setValue("1", forHTTPHeaderField: "x-humalis-mobile")
        // La langue de l'application, sauf si la source écrit elle-même cet en-tête.
        if r.value(forHTTPHeaderField: "Accept-Language") == nil { r.setValue(Configuration.langueEnvoyee, forHTTPHeaderField: "Accept-Language") }
        if let jeton = Session.commun.jeton {
            r.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
        } else if r.httpMethod != "GET" {
            if jetonCsrf == nil, let url = URL(string: Serveur.base + "/auth/me"), let (_, reponse) = try? await ReponseBorneeHumalis.lire(URLRequest(url: url), session, octetsMax: 8_388_608), let http = reponse as? HTTPURLResponse { retenirCsrf(http) }
            if let jetonCsrf {
                r.setValue("astratra_csrf=\(jetonCsrf)", forHTTPHeaderField: "Cookie")
                r.setValue(jetonCsrf, forHTTPHeaderField: "x-csrf-token")
            }
        }
        return r
    }

    /** « payer … pour c » : le serveur prépare le paiement, et sa page s'ouvre dans le navigateur. */
    func payerOuEchouer(_ adresse: String, id: String) async throws {
        guard let reponse = try await appel(adresse, comme: ValeurHumalis.self, methode: "POST", envoi: ["retour": .texte("/")], id: id) else { throw ErreurHumalis.refus(pasDeReponse) }
        let url = reponse["url"].enTexte
        guard adressePaiementSureHumalis(url) else { throw ErreurHumalis.refus("Le paiement n'a pas pu s'ouvrir.") }
        ouvrirExterne(url)
    }

    func payer(_ adresse: String, id: String) async -> Bool {
        await tenter { try await payerOuEchouer(adresse, id: id) } != nil
    }

    /** « demander a ia » : la réponse arrive morceau par morceau ; « ia », une IA nommée du serveur. */
    func demanderIaOuEchouer(_ question: String, ia: String? = nil, recevoir: @MainActor (String) -> Void) async throws {
        var envoi: [String: ValeurHumalis] = ["question": .texte(question)]
        if let ia { envoi["ia"] = .texte(ia) }
        try await fluxIa(envoi) { lue in recevoir(lue["t"].enTexte) }
    }

    /**
     * Les outils IA (« comme demande », « avec l'image photo », « classer … parmi […] ») : une fiche ou une étiquette,
     * vérifiée par le serveur, arrive d'un coup ({ v }) ; un texte arrive au fil de l'eau, rassemblé.
     */
    func demanderIaAvecOuEchouer(_ envoi: [String: ValeurHumalis], recevoir: @MainActor (ValeurHumalis) -> Void) async throws {
        var texte = ""
        try await fluxIa(envoi) { lue in
            if case .fiche(let champs) = lue, let v = champs["v"] { recevoir(v); return }
            texte += lue["t"].enTexte
            recevoir(.texte(texte))
        }
    }

    func demanderIaAvec(_ envoi: [String: ValeurHumalis], recevoir: @MainActor (ValeurHumalis) -> Void) async {
        do { try await demanderIaAvecOuEchouer(envoi, recevoir: recevoir) } catch { dire(error) }
    }

    /** La question d'une page : le flux de la route /auth/ia, message par message ; une erreur arrête tout. */
    private func fluxIa(_ envoi: [String: ValeurHumalis], message: @MainActor (ValeurHumalis) -> Void) async throws {
        var demande = try requete("/auth/ia", methode: "POST", id: nil, envoi: envoi, source: nil, filtres: [])
        demande.timeoutInterval = 300
        demande.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        let partie = await identifiee(demande)
        var (flux, reponse) = try await session.bytes(for: partie)
        if (reponse as? HTTPURLResponse)?.statusCode == 401, let neuve = await repartie(partie) {
            (flux, reponse) = try await session.bytes(for: neuve)
        }
        guard let http = reponse as? HTTPURLResponse else { throw ErreurHumalis.refus(pasDeReponse) }
        guard (200..<300).contains(http.statusCode) else {
            throw refus(try await debutDuFluxHumalis(flux), code: http.statusCode, source: nil)
        }
        do {
            for try await ligne in LignesBorneesHumalis(flux: flux, tropLong: "La réponse était trop longue : elle a été coupée.") where ligne.hasPrefix("data: ") {
                guard let lue = try? JSONDecoder().decode(ValeurHumalis.self, from: Data(ligne.dropFirst(6).utf8)) else { continue }
                let erreur = lue["erreur"].enTexte
                if !erreur.isEmpty { throw ErreurHumalis.refus(erreur) }
                message(lue)
            }
        } catch let erreur as ErreurHumalis {
            throw erreur
        } catch {
            throw ErreurHumalis.refus(pasDeReponse)
        }
    }

    func demanderIa(_ question: String, ia: String? = nil, recevoir: @MainActor (String) -> Void) async {
        do { try await demanderIaOuEchouer(question, ia: ia, recevoir: recevoir) } catch { dire(error) }
    }

    /**
     * Une image jointe (« avec l'image photo ») : une photo prise ou un fichier choisi, une adresse data:, ou une image
     * de l'application ; 5 Mo au plus, JPEG, PNG, WebP ou GIF. Le serveur revérifie ses octets.
     */
    func imageIa(_ valeur: Any?) throws -> ValeurHumalis {
        let types = ["image/jpeg", "image/png", "image/webp", "image/gif"]
        var donnees: Data?
        var type = ""
        if let fichier = valeur as? FichierChoisi {
            donnees = try? Data(contentsOf: fichier.url)
            type = fichier.mime
        } else if let texte = (valeur as? String) ?? (valeur as? ValeurHumalis)?.enTexte {
            if texte.hasPrefix("data:"), let virgule = texte.firstIndex(of: ","), texte[..<virgule].hasSuffix(";base64") {
                type = String(texte[texte.index(texte.startIndex, offsetBy: 5)..<virgule].dropLast(7))
                donnees = Data(base64Encoded: String(texte[texte.index(after: virgule)...]))
            } else if let url = Bundle.main.url(forResource: texte, withExtension: nil) {
                donnees = try? Data(contentsOf: url)
                type = texte.lowercased().hasSuffix(".png") ? "image/png" : texte.lowercased().hasSuffix(".webp") ? "image/webp" : texte.lowercased().hasSuffix(".gif") ? "image/gif" : "image/jpeg"
            }
        }
        guard let octets = donnees, !octets.isEmpty else { throw ErreurHumalis.refus("Aucune image à joindre.") }
        guard types.contains(type) else { throw ErreurHumalis.refus("L'image doit être une image JPEG, PNG, WebP ou GIF.") }
        guard octets.count <= 5 * 1024 * 1024 else { throw ErreurHumalis.refus("L'image dépasse 5 Mo.") }
        return .fiche(["type": .texte(type), "donnees": .texte(octets.base64EncodedString())])
    }

    /** « calcul proches = les 5 plus proches de … parmi article » : les fiches les plus proches, lues sur le serveur. */
    func proches<T: Decodable>(_ adresse: String, texte: String, nombre: Int, comme type: T.Type) async -> T? {
        let cherche = texte.trimmingCharacters(in: .whitespacesAndNewlines)
        if cherche.isEmpty { return Serveur.decoder(.liste([]), T.self) }
        return await lire(adresse + "/proches", comme: type, filtres: [("texte", cherche), ("nombre", String(nombre))])
    }

    /** « en direct » : attend les annonces du serveur et appelle « changement » à chacune. */
    func fluxDirect(_ adresse: String, ouvert: @MainActor () async -> Void, changement: @MainActor () async -> Void) async throws {
        guard let url = URL(string: Serveur.base + adresse + "/direct") else { return }
        var demande = URLRequest(url: url)
        demande.httpMethod = "GET"
        // Le serveur bat toutes les 25 secondes : un silence plus long est une coupure muette.
        demande.timeoutInterval = 60
        demande.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        let partie = await identifiee(demande)
        var (flux, reponse) = try await session.bytes(for: partie)
        if (reponse as? HTTPURLResponse)?.statusCode == 401, let neuve = await repartie(partie) {
            (flux, reponse) = try await session.bytes(for: neuve)
        }
        guard let http = reponse as? HTTPURLResponse, (200..<300).contains(http.statusCode) else { throw ErreurHumalis.refus(pasDeReponse) }
        await ouvert()
        for try await ligne in LignesDirectBorneesHumalis(flux: flux) where ligne == "data: change" { await changement() }
    }

    /** Le compte pour qui cet appareil a activé les notifications. */
    static let cleNotifie = "humalis.notifications"

    /** Un appareil qui reçoit les notifications du compte. */
    func enregistrerAppareil(_ jeton: String) async {
        #if os(macOS)
        let plateforme = "macos"
        #else
        let plateforme = "ios"
        #endif
        if await appelReussi("/auth/appareils", methode: "POST", envoi: ["apple": .texte(jeton), "plateforme": .texte(plateforme)]), let compte = Session.commun.compteGarde {
            Coffre.ecrire(Serveur.cleNotifie, Data(compte.utf8))
        }
    }

    /** « telecharger bon de … » : le PDF arrive avec la session, puis se montre. */
    /** Un identifiant dans un nom de fichier : des lettres, des chiffres, « - » et « _ », jamais un autre dossier. */
    static func nomDeFichier(_ id: String) -> String {
        String(id.prefix(80).map { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" ? $0 : "_" })
    }

    func telechargerBonOuEchouer(_ adresse: String, id: String) async throws -> Bool {
        let r = try requete(adresse + "/" + id + "/bon", methode: "GET", id: nil, envoi: nil, source: nil, filtres: [])
        let session = JetonsRequetes.fins
        let (donnees, reponse) = try await envoyerRequete(r, source: nil)
        try JetonsRequetes.verifierEncoreLa(session)
        guard (200..<300).contains(reponse.statusCode) else { throw refus(donnees, code: reponse.statusCode, source: nil) }
        let url = DossierDePassage.ouvert.appendingPathComponent("bon-\(Serveur.nomDeFichier(id)).pdf")
        do { try donnees.write(to: url) } catch { throw ErreurHumalis.refus("Le fichier n'a pas pu être écrit.") }
        return try await enregistrerFichier(url)
    }

    func telechargerBon(_ adresse: String, id: String) async -> Bool {
        await tenter { try await telechargerBonOuEchouer(adresse, id: id) } == true
    }

    /** Un nom de fichier sûr : ni dossier, ni caractère qu'un système refuse, ni nom vide (comme sur le web). */
    static func nomDeFichierSur(_ nom: String) -> String {
        var propre = String(String.UnicodeScalarView(nom.precomposedStringWithCanonicalMapping.unicodeScalars.filter { $0.value >= 0x20 && $0.value != 0x7f }))
        propre = propre.replacingOccurrences(of: "[\\\\/:*?\"<>|]+", with: "-", options: .regularExpression)
        propre = propre.replacingOccurrences(of: "-{2,}", with: "-", options: .regularExpression)
        propre = propre.replacingOccurrences(of: "^[\\s.-]+|[\\s.-]+$", with: "", options: .regularExpression)
        propre = String(propre.prefix(150))
        return propre.isEmpty ? "telechargement" : propre
    }

    /**
     * « telecharger "…" de la source "…" dans le fichier "…" » : la réponse arrive en flux dans un fichier (jamais en mémoire),
     * puis la personne choisit où l'enregistrer (faux si elle renonce). Une preuve récente demandée fait confirmer la personne, puis repartir
     * une seule fois ; un refus ou une coupure ne laisse aucun fichier.
     */
    func telechargerDeLaSourceOuEchouer(_ adresse: String, source: SourceHumalis, fichier nom: String) async throws -> Bool {
        var r = try requete(adresse, methode: "GET", id: nil, envoi: nil, source: source, filtres: [])
        if source.session { r = await identifiee(r) }
        let session = JetonsRequetes.fins
        let depuis = PreuveRecenteHumalis.commun.combien
        var (recu, http) = try await telechargerVersFichier(r)
        try JetonsRequetes.verifierEncoreLa(session, recu)
        if http.statusCode == 401, source.session, let jeton = try await jetonNeuf(r, Self.debutDe(recu), source: source) {
            try? FileManager.default.removeItem(at: recu)
            r.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
            (recu, http) = try await telechargerVersFichier(r)
        }
        if !(200..<300).contains(http.statusCode), PreuveRecenteHumalis.commun.demandee(Self.debutDe(recu), http, source: source) {
            try? FileManager.default.removeItem(at: recu)
            try await PreuveRecenteHumalis.commun.assurer(depuis: depuis)
            (recu, http) = try await telechargerVersFichier(r)
        }
        guard (200..<300).contains(http.statusCode) else {
            let corps = Self.debutDe(recu)
            try? FileManager.default.removeItem(at: recu)
            throw await refusDe(corps, code: http.statusCode, source: source)
        }
        try JetonsRequetes.verifierEncoreLa(session, recu)
        // Un dossier à part : le nom reste celui demandé, sans écraser un autre téléchargement.
        let dossier = DossierDePassage.ouvert.appendingPathComponent("telechargement-\(UUID().uuidString)", isDirectory: true)
        let destination = dossier.appendingPathComponent(Serveur.nomDeFichierSur(nom))
        do {
            try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
            try FileManager.default.moveItem(at: recu, to: destination)
        } catch {
            try? FileManager.default.removeItem(at: recu)
            throw ErreurHumalis.refus("Le fichier n'a pas pu être écrit.")
        }
        return try await enregistrerFichier(destination)
    }

    func telechargerDeLaSource(_ adresse: String, source: SourceHumalis, fichier nom: String) async -> Bool {
        await tenter { try await telechargerDeLaSourceOuEchouer(adresse, source: source, fichier: nom) } == true
    }

    /** La réponse écrite par morceaux dans un fichier temporaire, que l'appelant déplace ou efface. */
    private func telechargerVersFichier(_ r: URLRequest) async throws -> (URL, HTTPURLResponse) {
        let url: URL, reponse: URLResponse
        do { (url, reponse) = try await session.download(for: r) }
        catch { throw ErreurHumalis.refus(pasDeReponse) }
        guard let http = reponse as? HTTPURLResponse else { try? FileManager.default.removeItem(at: url); throw ErreurHumalis.refus(pasDeReponse) }
        return (url, http)
    }

    /** Le début d'une réponse refusée (son message d'erreur), sans lire un gros fichier en entier. */
    private static func debutDe(_ url: URL) -> Data {
        guard let lecteur = try? FileHandle(forReadingFrom: url) else { return Data() }
        defer { try? lecteur.close() }
        return (try? lecteur.read(upToCount: 65_536)) ?? Data()
    }

    /**
     * « envoyer fichier … » : le fichier seul, ou un formulaire (les autres champs de la fiche, puis le fichier) ;
     * la progression va de 0 à 100. Le corps part d'un fichier : un gros tome n'est jamais chargé en mémoire.
     */
    func televerserOuEchouer<T: Decodable>(_ fichier: FichierChoisi?, vers adresse: String, comme type: T.Type, source: SourceHumalis?, corpsBrut: Bool = false, champ: String = "fichier", methode: String = "POST", champs: [String: ValeurHumalis] = [:], attendue: Bool = false, progression: (@MainActor (Double) -> Void)? = nil) async throws -> T? {
        guard let fichier else { throw ErreurHumalis.refus("Choisissez d'abord un fichier.") }
        // La méthode de la route : POST pour « creer », PATCH ou PUT pour « modifier ».
        var r = try requete(adresse, methode: methode, id: nil, envoi: nil, source: source, filtres: [])
        // Le serveur du projet, ou une source qui donne la session : l'envoi part avec elle (ou le jeton CSRF d'un visiteur).
        let avecSession = source == nil || source?.session == true
        if avecSession { r = await identifiee(r) }
        let corps: URL
        let temporaire: Bool
        if corpsBrut {
            r.setValue(fichier.mime, forHTTPHeaderField: "Content-Type")
            corps = fichier.url
            temporaire = false
        } else {
            let limite = "humalis-\(UUID().uuidString)"
            r.setValue("multipart/form-data; boundary=\(limite)", forHTTPHeaderField: "Content-Type")
            corps = try formulaire(fichier, champ: champ, champs: champs, limite: limite)
            temporaire = true
        }
        defer { if temporaire { try? FileManager.default.removeItem(at: corps) } }
        progression?(0)
        let depart = JetonsRequetes.fins
        let suivi = SuiviEnvoi { valeur in Task { @MainActor in if depart == JetonsRequetes.fins { progression?(valeur) } } }
        let depuis = PreuveRecenteHumalis.commun.combien
        var (donnees, http) = try await envoyer(corps, r, suivi: suivi)
        try JetonsRequetes.verifierEncoreLa(depart)
        // Une session expirée : elle se renouvelle et l'envoi repart une fois (le serveur a refusé avant de garder le fichier).
        if http.statusCode == 401, avecSession, let jeton = try await jetonNeuf(r, donnees, source: source) {
            r.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
            progression?(0)
            (donnees, http) = try await envoyer(corps, r, suivi: suivi)
            try JetonsRequetes.verifierEncoreLa(depart)
        }
        if PreuveRecenteHumalis.commun.demandee(donnees, http, source: source) {
            try await PreuveRecenteHumalis.commun.assurer(depuis: depuis)
            progression?(0)
            (donnees, http) = try await envoyer(corps, r, suivi: suivi)
            try JetonsRequetes.verifierEncoreLa(depart)
        }
        guard (200..<300).contains(http.statusCode) else {
            if let source { throw await refusDe(donnees, code: http.statusCode, source: source) }
            throw refus(donnees, code: http.statusCode, source: nil)
        }
        progression?(100)
        // Le serveur du projet répond la fiche créée ; une source, ce que son enveloppe désigne.
        guard let source else { return (try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)).flatMap { Serveur.decoder($0, T.self) } }
        guard attendue, !donnees.isEmpty else { return nil }
        return Serveur.decoder(source.noms.recus(try lireReponse(donnees, enveloppe: source.enveloppe)), T.self)
    }

    /** Un envoi depuis un fichier, avec sa progression. */
    private func envoyer(_ corps: URL, _ r: URLRequest, suivi: SuiviEnvoi) async throws -> (Data, HTTPURLResponse) {
        let reponse: URLResponse
        let donnees: Data
        do { (donnees, reponse) = try await session.upload(for: r, fromFile: corps, delegate: suivi) }
        catch { throw ErreurHumalis.refus(pasDeReponse) }
        guard let http = reponse as? HTTPURLResponse else { throw ErreurHumalis.refus(pasDeReponse) }
        return (donnees, http)
    }

    /** Le formulaire multipart, écrit dans un fichier temporaire : les autres champs d'abord, puis le fichier, recopié par morceaux. */
    private func formulaire(_ fichier: FichierChoisi, champ: String, champs: [String: ValeurHumalis], limite: String) throws -> URL {
        let url = DossierDePassage.ouvert.appendingPathComponent("envoi-\(UUID().uuidString)")
        guard FileManager.default.createFile(atPath: url.path, contents: nil), let sortie = try? FileHandle(forWritingTo: url) else {
            throw ErreurHumalis.refus("Le fichier n'a pas pu être préparé pour l'envoi.")
        }
        defer { try? sortie.close() }
        guard let entree = try? FileHandle(forReadingFrom: fichier.url) else {
            try? FileManager.default.removeItem(at: url)
            throw ErreurHumalis.refus("Le fichier n'a pas pu être lu.")
        }
        defer { try? entree.close() }
        do {
            // Les autres champs d'abord : le serveur les a déjà quand le fichier arrive.
            for (nom, valeur) in champs.sorted(by: { $0.key < $1.key }) {
                guard let texte = texteDeChamp(valeur) else { continue }
                try sortie.write(contentsOf: Data("--\(limite)\r\nContent-Disposition: form-data; name=\"\(nomDeFormulaire(nom))\"\r\n\r\n\(texte)\r\n".utf8))
            }
            try sortie.write(contentsOf: Data("--\(limite)\r\nContent-Disposition: form-data; name=\"\(nomDeFormulaire(champ))\"; filename=\"\(nomDeFormulaire(fichier.nom))\"\r\nContent-Type: \(fichier.mime)\r\n\r\n".utf8))
            while let morceau = try entree.read(upToCount: 1_048_576), !morceau.isEmpty { try sortie.write(contentsOf: morceau) }
            try sortie.write(contentsOf: Data("\r\n--\(limite)--\r\n".utf8))
        } catch {
            try? FileManager.default.removeItem(at: url)
            throw ErreurHumalis.refus("Le fichier n'a pas pu être lu.")
        }
        return url
    }
}

/** Un champ du formulaire est du texte : un texte tel quel, un nombre écrit pour une machine, vrai ou faux en true/false, le reste en JSON ; rien ne part pas. */
func texteDeChamp(_ valeur: ValeurHumalis) -> String? {
    switch valeur {
    case .rien: return nil
    case .texte(let v): return v
    case .nombre(let v): return parametreDe(v as Double?)
    case .decimal(let v): return v.canonique
    case .booleen(let v): return v ? "true" : "false"
    case .octets, .liste, .fiche: return (try? JSONEncoder().encode(valeur)).flatMap { String(data: $0, encoding: .utf8) }
    }
}

/** Un nom écrit dans Content-Disposition : un guillemet ou un retour à la ligne casseraient le formulaire. */
func nomDeFormulaire(_ nom: String) -> String {
    nom.replacingOccurrences(of: "\"", with: "%22").replacingOccurrences(of: "\r", with: "").replacingOccurrences(of: "\n", with: "")
}

/** La progression d'un envoi. */
private final class SuiviEnvoi: NSObject, URLSessionTaskDelegate, Sendable {
    let rappel: @Sendable (Double) -> Void
    init(rappel: @escaping @Sendable (Double) -> Void) { self.rappel = rappel }
    func urlSession(_ session: URLSession, task: URLSessionTask, didSendBodyData bytesSent: Int64, totalBytesSent: Int64, totalBytesExpectedToSend: Int64) {
        guard totalBytesExpectedToSend > 0 else { return }
        rappel(Double(totalBytesSent) / Double(totalBytesExpectedToSend) * 100)
    }
}

/** Les routes écoutées « en direct » par une page : fermées quand on la quitte, relancées après une coupure. */
@MainActor final class ConnexionsDirect {
    private var taches: [String: Task<Void, Never>] = [:]
    private var enRetard: Set<String> = []
    /** Combien de lectures ont commencé pour une adresse, et combien quand sa dernière annonce est arrivée. */
    private var lectures: [String: Int] = [:]
    private var annoncees: [String: Int] = [:]
    /** Une annonce attend sa lecture, ou une autre est arrivée pendant cette lecture. */
    private var enCours: Set<String> = []
    private var encore: Set<String> = []

    private func lire(_ adresse: String, _ relire: @MainActor () async -> Void) async {
        lectures[adresse, default: 0] += 1
        await relire()
    }

    /** Une lecture à la fois : des annonces rapprochées n'en font qu'une, et une lecture commencée après elles les montre déjà. */
    private func annoncer(_ adresse: String, _ place: PlaceDePageHumalis?, _ relire: @escaping @MainActor () async -> Void) {
        annoncees[adresse] = lectures[adresse, default: 0]
        guard enCours.insert(adresse).inserted else { encore.insert(adresse); return }
        taches[adresse + " annoncée"] = Task { @MainActor in
            repeat {
                // Le hasard évite que tout le monde relise au même instant.
                try? await Task.sleep(for: .milliseconds(Int.random(in: 120...920)))
                if Task.isCancelled { return }
                encore.remove(adresse)
                if lectures[adresse, default: 0] == annoncees[adresse] { await relireDevant(adresse, place, relire) }
                if Task.isCancelled { return }
            } while encore.contains(adresse)
            enCours.remove(adresse)
        }
    }

    /** Page couverte : les changements ne sont pas relus un par un ; une seule lecture part à son retour. */
    private func relireDevant(_ adresse: String, _ place: PlaceDePageHumalis?, _ relire: @escaping @MainActor () async -> Void) async {
        guard let place, place.couverte else { return await lire(adresse, relire) }
        guard enRetard.insert(adresse).inserted else { return }
        taches[adresse + " au retour"] = Task { @MainActor in
            await place.devant()
            enRetard.remove(adresse)
            if !Task.isCancelled { await lire(adresse, relire) }
        }
    }

    func ecouter(_ adresse: String, place: PlaceDePageHumalis?, relire: @escaping @MainActor () async -> Void) {
        guard taches[adresse] == nil else { return }
        taches[adresse] = Task { @MainActor in
            var attente = 1.0
            var dejaOuvert = false
            while !Task.isCancelled {
                try? await Serveur.commun.fluxDirect(adresse, ouvert: {
                    attente = 1
                    // Après une coupure, on rattrape ce qui a changé entre-temps.
                    if dejaOuvert { await self.relireDevant(adresse, place, relire) }
                    dejaOuvert = true
                }, changement: { self.annoncer(adresse, place, relire) })
                if Task.isCancelled { return }
                try? await Task.sleep(for: .seconds(attente))
                attente = Swift.min(attente * 2, 30)
            }
        }
    }

    func annuler() {
        taches.values.forEach { $0.cancel() }
        taches = [:]
        enRetard = []
        enCours = []
        encore = []
    }
}

/** Qui est connecté : toujours lu sur /auth/me du serveur, jamais deviné par l'application. */
@MainActor @Observable final class Session {
    static let commun = Session()

    private struct Personne: Codable {
        let id: ValeurHumalis?
        let email: String?
        let role: String?
    }

    private static let cleJeton = "humalis.jeton"
    private static let cleRenouvellement = "humalis.renouvellement"

    private static let cleCompte = "humalis.compte"
    /** « appareils de confiance » : le secret de cet appareil, et le compte à qui il sert. Il reste après une déconnexion. */
    private static let cleAppareil = "humalis.appareil"
    private static let cleCompteAppareil = "humalis.appareil.compte"
    private static let clePersonne = "humalis.personne"

    private var personne: Personne? {
        didSet {
            let id = personne?.id?.enTexte ?? ""
            guard !id.isEmpty, id != compteGarde else { return }
            compteGarde = id
            Coffre.ecrire(Session.cleCompte, Data(id.utf8))
            quandCompteConnu?()
        }
    }

    /** Le compte connecté, connu aussi sans réseau ; nil pour un visiteur. */
    private(set) var compteGarde: String? = Coffre.lire(Session.cleCompte).flatMap { String(data: $0, encoding: .utf8) }
    /** Appelée quand une personne est reconnue : ce qui attendait pour elle peut partir. */
    var quandCompteConnu: (@MainActor () -> Void)?
    /** Vrai dès que /auth/me a répondu, ou qu'il tarde trop : avant, la page ne sait pas encore qui est là. */
    private var reponseRecue = false
    var pret: Bool { demander(); return reponseRecue }
    private var demande: Task<Void, Never>?
    private var renouvellement: Task<Bool, Never>?
    /** Vrai tant que le serveur n'a pas pu dire si la session est toujours ouverte. */
    @ObservationIgnored private var coupee = false
    @ObservationIgnored private var reessai: Task<Void, Never>?
    /** Change à chaque session ouverte ou fermée : une réponse demandée avant ne parle plus de celle-ci. */
    @ObservationIgnored private var ouverture = 0

    var connecte: Bool { demander(); return personne != nil }
    var admin: Bool { demander(); return personne?.role == "admin" }

    /** « si utilisateur est gerant » : un admin passe toujours. */
    func aRole(_ roles: [String]) -> Bool {
        demander()
        guard let role = personne?.role else { return false }
        return role == "admin" || roles.contains(role)
    }

    var jeton: String? { Coffre.lire(Session.cleJeton).flatMap { String(data: $0, encoding: .utf8) } }
    private var jetonRenouvellement: String? { Coffre.lire(Session.cleRenouvellement).flatMap { String(data: $0, encoding: .utf8) } }

    /** Les jetons courts que cette session a eus avant le sien : une requête partie avec l'un d'eux lui appartient encore. */
    private var anciensJetons: [String] = []
    /** Vrai si cette session (et pas celle d'un autre compte, ouverte depuis) a envoyé la requête. */
    func aEnvoye(_ autorisation: String?) -> Bool {
        guard let autorisation, let jeton else { return false }
        return autorisation == "Bearer \(jeton)" || anciensJetons.contains { autorisation == "Bearer \($0)" }
    }
    /** Après un 401 : le jeton avec lequel la requête partie avec « autorisation » peut repartir, renouvelé s'il le faut ; rien si le compte a changé. */
    func jetonNeuf(_ autorisation: String?) async -> String? {
        guard aEnvoye(autorisation), let jeton else { return nil }
        // Une autre requête vient de renouveler la session.
        if autorisation != "Bearer \(jeton)" { return jeton }
        guard await renouveler(), aEnvoye(autorisation) else { return nil }
        return self.jeton
    }
    /** Les réponses reçues peu à peu avec cette session : elles se ferment avec elle. */
    var fermerLesReponses: (@MainActor () -> Void)?

    private func garder(_ corps: ValeurHumalis) {
        if case .texte(let v) = corps["token"], let avant = jeton, avant != v { anciensJetons = anciensJetons.suffix(19) + [avant] }
        if case .texte(let v) = corps["token"] { Coffre.ecrire(Session.cleJeton, Data(v.utf8)) }
        if case .texte(let v) = corps["refreshToken"] { Coffre.ecrire(Session.cleRenouvellement, Data(v.utf8)) }
        // Le secret change à chaque usage : l'ancien ne vaut plus rien.
        if case .texte(let v) = corps["appareil"] { Coffre.ecrire(Session.cleAppareil, Data(v.utf8)) }
    }
    private var appareil: String? { Coffre.lire(Session.cleAppareil).flatMap { String(data: $0, encoding: .utf8) } }

    /** Face ID, Touch ID ou le code de l'appareil, avant de rouvrir une session expirée ; vrai si c'est bien la personne. */
    var confirmerLaPersonne: (@MainActor () async -> Bool)?

    /** La session a expiré, mais cet appareil est de confiance pour ce même compte : la personne se confirme, et elle continue. */
    private func reprendreParAppareil() async -> Bool {
        guard let confirmerLaPersonne, let appareil, let compteGarde else { return false }
        guard Coffre.lire(Session.cleCompteAppareil).flatMap({ String(data: $0, encoding: .utf8) }) == compteGarde else { return false }
        let numero = ouverture
        guard await confirmerLaPersonne(), numero == ouverture else { return false }
        guard let (donnees, http) = try? await envoyer("/auth/appareil/connexion", ["appareil": appareil]), numero == ouverture else { return false }
        guard (200..<300).contains(http.statusCode), let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else {
            // Retiré, trop ancien ou copié : le garder ne servirait plus.
            if http.statusCode == 401 { Coffre.effacer(Session.cleAppareil) }
            return false
        }
        garder(corps["data"])
        return true
    }

    /** Ce que la déconnexion ou la fermeture de session efface aussitôt sur l'appareil. */
    var quandSessionFermee: [@MainActor () -> Void] = []
    /** Quelqu'un était là et n'y est plus (une sortie, une session finie, un autre compte) ; jamais pour un visiteur qui se connecte. */
    var quandPersonnePartie: [@MainActor () -> Void] = []
    private func personnePartie() {
        JetonsRequetes.fins += 1
        ValeursReservees.oublier()
        // Ses photos, ses enregistrements et ses téléchargements de passage.
        try? FileManager.default.removeItem(at: DossierDePassage.url)
        for partie in quandPersonnePartie { partie() }
    }

    private func oublier() {
        let quelquUn = personne != nil || compteGarde != nil
        ouverture += 1
        coupee = false
        fermerLesReponses?()
        compteGarde = nil
        personne = nil
        anciensJetons = []
        Coffre.effacer(Session.cleCompte)
        Coffre.effacer(Session.clePersonne)
        Coffre.effacer(Session.cleJeton)
        Coffre.effacer(Session.cleRenouvellement)
        for fermee in quandSessionFermee { fermee() }
        if quelquUn { personnePartie() }
    }

    /** Une requête vers le serveur de la session (aussi pour Connexions.swift). */
    func requete(_ chemin: String, methode: String, corps: (any Encodable)? = nil) -> URLRequest? {
        guard let url = URL(string: Serveur.base + chemin) else { return nil }
        var r = URLRequest(url: url)
        r.httpMethod = methode
        r.cachePolicy = .reloadIgnoringLocalCacheData
        // Sur Apple, la session passe par le jeton du Keychain : un ancien cookie ne doit pas faire croire qu'on est connecté.
        r.httpShouldHandleCookies = false
        r.setValue("1", forHTTPHeaderField: "x-humalis-mobile")
        r.setValue(Configuration.langueEnvoyee, forHTTPHeaderField: "Accept-Language")
        if let jeton { r.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization") }
        if let corps {
            r.setValue("application/json", forHTTPHeaderField: "Content-Type")
            r.httpBody = try? JSONEncoder().encode(corps)
        }
        return r
    }

    /** Demande /auth/me une seule fois, à la première lecture de la session. */
    private func demander() {
        guard demande == nil else { return }
        if Coffre.lire(Session.cleAdieux) != nil { finirLesAdieux(tout: true) }
        demande = Task {
            let lecture = Task { await relire() }
            // Quelqu'un est connu : un serveur muet ne retient pas la page plus de trois secondes. Sa réponse compte dès qu'elle arrive.
            if personneGardee != nil {
                let (premiere, fin) = AsyncStream.makeStream(of: Void.self)
                let patience = Task { try? await Task.sleep(for: .seconds(3)); fin.finish() }
                Task { await lecture.value; fin.finish() }
                for await _ in premiere {}
                patience.cancel()
                if !reponseRecue, let gardee = personneGardee {
                    personne = gardee
                    reponseRecue = true
                }
            }
            if !reponseRecue { await lecture.value }
        }
    }

    /** Attend de savoir qui est connecté. */
    func attendre() async {
        demander()
        await demande?.value
    }

    /** La personne reconnue la dernière fois, tant que sa session est au Keychain : le serveur ne l'a pas refusée. */
    private var personneGardee: Personne? {
        guard let compteGarde, jeton != nil || jetonRenouvellement != nil else { return nil }
        if let octets = Coffre.lire(Session.clePersonne), let lue = try? JSONDecoder().decode(Personne.self, from: octets), lue.id?.enTexte == compteGarde { return lue }
        // Reconnue avant que l'application garde son rôle.
        return Personne(id: .texte(compteGarde), email: nil, role: nil)
    }

    private enum Lecture {
        case connue(Personne)
        /** Le serveur répond, et personne n'est connecté. */
        case visiteur
        case refus
        /** Pas de réseau, un serveur en panne, la page d'accueil d'un wifi : rien n'est dit de la session. */
        case coupure
    }

    private func lireSession(renouvelee: Bool = false) async -> Lecture {
        let numero = ouverture
        guard let r = requete("/auth/me", methode: "GET"), let (donnees, reponse) = try? await ReponseBorneeHumalis.lire(r, Serveur.commun.sessionReseau, octetsMax: 8_388_608), let http = reponse as? HTTPURLResponse else { return .coupure }
        // Un autre compte s'est ouvert pendant la lecture : cette réponse ne renouvelle pas sa session.
        guard numero == ouverture else { return .coupure }
        if http.statusCode == 401 {
            if renouvelee { return .refus }
            if await renouveler() { return await lireSession(renouvelee: true) }
            // Un renouvellement refusé efface son jeton ; s'il est encore là, c'est le réseau qui a manqué.
            return jetonRenouvellement == nil ? .refus : .coupure
        }
        guard let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees), case .fiche = corps else { return .coupure }
        if http.statusCode == 403 { return .refus }
        guard (200..<300).contains(http.statusCode) else { return .coupure }
        struct Reponse: Decodable { let data: Personne? }
        if let lue = (try? JSONDecoder().decode(Reponse.self, from: donnees))?.data, lue.id?.enTexte.isEmpty == false { return .connue(lue) }
        return .visiteur
    }

    /// « voulue » : la personne vient de se déconnecter elle-même ; le refus attendu du serveur ne se dit pas.
    private func relire(voulue: Bool = false) async {
        defer { reponseRecue = true }
        let numero = ouverture
        let lecture = await lireSession()
        // Une session s'est ouverte ou fermée pendant la demande : cette réponse est celle d'avant.
        guard numero == ouverture else { return }
        coupee = false
        switch lecture {
        case .connue(let lue):
            personne = lue
            if let octets = try? JSONEncoder().encode(lue) { Coffre.ecrire(Session.clePersonne, octets) }
        case .visiteur:
            let quelquUn = personne != nil || compteGarde != nil
            personne = nil
            compteGarde = nil
            Coffre.effacer(Session.cleCompte)
            Coffre.effacer(Session.clePersonne)
            // Quelqu'un était connu, le serveur dit qu'il n'y a plus personne : ce qui était à lui s'en va. Seul un refus efface le jeton.
            if quelquUn {
                for fermee in quandSessionFermee { fermee() }
                personnePartie()
            }
        case .refus:
            let etaitConnecte = personne != nil
            if jeton != nil || jetonRenouvellement != nil || compteGarde != nil { oublier() }
            personne = nil
            if etaitConnecte, !voulue { Messages.commun.afficher("Votre session a expiré. Connectez-vous de nouveau.", .avertissement) }
        case .coupure:
            coupee = true
            let gardee = personneGardee
            if personne?.id?.enTexte != gardee?.id?.enTexte { personne = gardee }
            reessayer()
        }
    }

    /** Le serveur est redemandé, de moins en moins souvent, tant qu'il n'a pas dit si la session est toujours ouverte. */
    private func reessayer() {
        guard reessai == nil, jeton != nil || jetonRenouvellement != nil else { return }
        reessai = Task { [weak self] in
            var delai = 3.0
            while true {
                try? await Task.sleep(for: .seconds(delai))
                guard let self, self.coupee else { break }
                await self.relire()
                delai = min(delai * 2, 30)
            }
            self?.reessai = nil
        }
    }

    /** Le serveur n'avait pas pu répondre : le retour du réseau relit la session. */
    func relireSiHorsLigne() async {
        if reponseRecue, coupee { await relire() }
    }

    /** Le jeton d'accès dure 15 minutes ; le jeton de renouvellement, gardé au Keychain, en donne un autre. Plusieurs requêtes refusées, un seul renouvellement. */
    func renouveler() async -> Bool {
        if let renouvellement { return await renouvellement.value }
        let tache = Task<Bool, Never> { [self] in
            defer { renouvellement = nil }
            guard let jeton = jetonRenouvellement, let r = requete("/auth/refresh", methode: "POST", corps: ["refreshToken": jeton]) else { return false }
            guard let (donnees, reponse) = try? await ReponseBorneeHumalis.lire(r, Serveur.commun.sessionReseau, octetsMax: 8_388_608), let http = reponse as? HTTPURLResponse else { return false }
            // Une autre session s'est ouverte pendant la demande : cette réponse est celle du compte d'avant.
            guard jetonRenouvellement == jeton else { return false }
            guard (200..<300).contains(http.statusCode) else {
                // Une coupure ou une limite ne ferme pas la session ; un refus, si.
                if [400, 401, 403].contains(http.statusCode) {
                    if await reprendreParAppareil() { return true }
                    let etaitConnecte = personne != nil
                    oublier()
                    personne = nil
                    if etaitConnecte { Messages.commun.afficher("Votre session a expiré. Connectez-vous de nouveau.", .avertissement) }
                }
                return false
            }
            if let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) { garder(corps["data"]) }
            return true
        }
        renouvellement = tache
        return await tache.value
    }

    /** Une action sur le compte : refusée, le message s'affiche ; vrai si elle a réussi. */
    func afficherSiRefus(_ action: @MainActor () async throws -> Void) async -> Bool {
        do {
            try await action()
            return true
        } catch ErreurHumalis.annulee {
            return false
        } catch {
            Messages.commun.afficher(raisonDe(error) == pasDeReponse ? "Le serveur n'a pas répondu. Réessayez dans un instant." : raisonDe(error), .erreur)
            return false
        }
    }

    private func envoyer(_ chemin: String, _ corps: [String: String]) async throws -> (Data, HTTPURLResponse) {
        guard let r = requete(chemin, methode: "POST", corps: corps), let (donnees, reponse) = try? await ReponseBorneeHumalis.lire(r, Serveur.commun.sessionReseau, octetsMax: 8_388_608), let http = reponse as? HTTPURLResponse else {
            throw ErreurHumalis.refus(pasDeReponse)
        }
        return (donnees, http)
    }

    func seConnecter(email: String, motDePasse: String) async throws {
        let (donnees, http) = try await envoyer("/auth/login", ["email": email, "password": motDePasse].merging(appareil.map { ["appareil": $0] } ?? [:]) { $1 })
        if http.statusCode == 429 { throw ErreurHumalis.refusDuServeur("Trop de tentatives de connexion. Réessayez dans quelques minutes.", statut: 429) }
        // Jamais lequel des deux est faux : on ne dit pas si un compte existe.
        guard (200..<300).contains(http.statusCode) else { throw ErreurHumalis.refusDuServeur("Email ou mot de passe incorrect.", statut: http.statusCode) }
        let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)
        if let corps { try await entrer(corps) } else { await relire() }
    }

    /** La première preuve est faite (mot de passe, Google, Apple) : la session, ou l'étape du code d'abord. */
    private func entrer(_ corps: ValeurHumalis) async throws {
        // Le compte a le code : pas encore de session, l'écran du code la demande.
        if corps["data"]["etape"].enTexte == "code" {
            guard let quandCodeDemande else { throw ErreurHumalis.refus("Ce compte demande un code que cette application ne sait pas recevoir.") }
            guard await quandCodeDemande(corps["data"]) else { throw ErreurHumalis.annulee }
            return
        }
        await ouvrirSession(corps)
    }

    /** Appelée après un mot de passe juste, quand le compte a le code : vraie si la session est ouverte. */
    var quandCodeDemande: (@MainActor (ValeurHumalis) async -> Bool)?
    /** Appelée quand un code part avant de changer le mot de passe : la réponse du serveur, ou rien si la personne renonce. */
    var quandCodeMotDePasse: (@MainActor (String, @escaping @MainActor (String) async throws -> (statut: Int, corps: ValeurHumalis)) async -> ValeurHumalis?)?

    /** La session reçue (mot de passe, code à six chiffres, clé d'accès). */
    func ouvrirSession(_ corps: ValeurHumalis) async {
        // Au bout, même si l'écran qui l'a lancé s'en va pendant que le serveur répond.
        await Task {
            ouverture += 1
            // Tant que la personne n'est pas reconnue, rien de ce qui attendait ne part avec sa session.
            let avant = compteGarde
            fermerLesReponses?()
            personne = nil
            compteGarde = nil
            anciensJetons = []
            Coffre.effacer(Session.cleCompte)
            Coffre.effacer(Session.clePersonne)
            // Les jetons du compte d'avant s'effacent d'abord : une session sans renouvellement garderait le sien, et il reviendrait.
            Coffre.effacer(Session.cleJeton)
            Coffre.effacer(Session.cleRenouvellement)
            garder(corps["data"])
            await relire()
            if case .texte = corps["data"]["appareil"], let compteGarde { Coffre.ecrire(Session.cleCompteAppareil, Data(compteGarde.utf8)) }
            // Un autre compte que celui d'avant : ce qui était lu pour lui s'efface.
            if avant != nil, compteGarde != avant {
                for fermee in quandSessionFermee { fermee() }
                personnePartie()
            }
            if compteGarde != nil, let quandOuverte { Task { await quandOuverte() } }
        }.value
    }

    /** Quelqu'un vient d'ouvrir sa session : cet appareil reprend ses notifications, s'il les avait. */
    var quandOuverte: (@MainActor () async -> Void)?

    /** Une réponse de forme inconnue, sans les jetons de la session. */
    static func sansJetons(_ reponse: ValeurHumalis) -> ValeurHumalis {
        guard case .fiche(let champs) = reponse else { return reponse }
        return .fiche(champs.filter { !["token", "refreshtoken"].contains($0.key.lowercased()) })
    }

    /** « ouvrir la session avec reponse » : la session qu'une API rend dans une réponse ordinaire. Sans jeton, rien ne change. */
    func ouvrirAvecReponse(_ reponse: ValeurHumalis) async throws {
        // Au bout, même si l'écran qui l'a lancé s'en va pendant que le serveur répond.
        try await Task {
            guard !reponse["token"].enTexte.isEmpty else { throw ErreurHumalis.refus("La session n'a pas pu s'ouvrir.") }
            // Un champ d'une source se lit en minuscules dans l'application : « refreshToken » y est « refreshtoken ».
            let suite = reponse["refreshToken"].enTexte.isEmpty ? reponse["refreshtoken"].enTexte : reponse["refreshToken"].enTexte
            await ouvrirSession(.fiche(["data": .fiche(["token": .texte(reponse["token"].enTexte)].merging(suite.isEmpty ? [:] : ["refreshToken": .texte(suite)]) { $1 })]))
            if personne == nil {
                // Une session que l'API n'a pas reconnue ne reste pas dans le coffre.
                if aEnvoye("Bearer \(reponse["token"].enTexte)") { oublier() }
                throw ErreurHumalis.refus("La session n'a pas pu s'ouvrir.")
            }
        }.value
    }

    /** Un jeton d'identité (Apple, Google) : le serveur le vérifie et ouvre la session d'un compte déjà connu. */
    func ouvrirAvecJeton(_ chemin: String, jeton: String, nonce: String, fournisseur: String, code: String? = nil) async throws {
        var envoi = ["idToken": jeton, "nonce": nonce]
        if let code, !code.isEmpty { envoi["code"] = code }
        try await ouvrirAvecEnvoi(chemin, envoi, amorce: chemin, fournisseur: fournisseur)
    }

    /** Ce que le fournisseur a rendu, donné au serveur : lui seul le vérifie, puis ouvre la session. */
    func ouvrirAvecEnvoi(_ chemin: String, _ envoi: [String: String], amorce chemin0: String, fournisseur: String) async throws {
        // L'application y dit qu'elle sait montrer l'étape du code, et donne l'appareil de confiance qui la remplace.
        var complet = envoi.mapValues { ValeurHumalis.texte($0) }
        if quandCodeDemande != nil {
            complet["etapeCode"] = .booleen(true)
            if let appareil { complet["appareil"] = .texte(appareil) }
        }
        guard var demande = requete(chemin, methode: "POST", corps: complet) else { throw ErreurHumalis.refus(pasDeReponse) }
        // Un visiteur : le serveur demande le jeton CSRF qu'il pose à la première lecture.
        if let amorce = requete(chemin0, methode: "GET"), let (_, lue) = try? await ReponseBorneeHumalis.lire(amorce, Serveur.commun.sessionReseau, octetsMax: 8_388_608), let cookies = (lue as? HTTPURLResponse)?.value(forHTTPHeaderField: "Set-Cookie"), let debut = cookies.range(of: "astratra_csrf=") {
            let valeur = String(cookies[debut.upperBound...].prefix { $0 != ";" && $0 != "," })
            demande.httpShouldHandleCookies = false
            demande.setValue("astratra_csrf=\(valeur)", forHTTPHeaderField: "Cookie")
            demande.setValue(valeur, forHTTPHeaderField: "x-csrf-token")
        }
        guard let (donnees, reponse) = try? await ReponseBorneeHumalis.lire(demande, Serveur.commun.sessionReseau, octetsMax: 8_388_608), let http = reponse as? HTTPURLResponse else { throw ErreurHumalis.refus(pasDeReponse) }
        if http.statusCode == 429 { throw ErreurHumalis.refusDuServeur("Trop de tentatives de connexion. Réessayez dans quelques minutes.", statut: 429) }
        let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)
        guard (200..<300).contains(http.statusCode) else {
            // La raison du serveur : « erreur », ou « message » pour une API existante (un refus d'invitation, tel quel).
            var raison = corps?["erreur"].enTexte ?? ""
            if raison.isEmpty { raison = corps?["message"].enTexte ?? "" }
            if raison.isEmpty { raison = "la connexion avec \(fournisseur) a été refusée" }
            if raison.hasSuffix(".") { raison.removeLast() }
            throw ErreurHumalis.refus(raison.prefix(1).uppercased() + raison.dropFirst() + ".")
        }
        guard let corps else { return await relire() }
        try await entrer(corps["token"].enTexte.isEmpty ? corps : .fiche(["data": corps]))
    }

    func changerMotDePasse(actuel: String, nouveau: String) async throws {
        let envoi = ["actuel": actuel, "nouveau": nouveau]
        let (donnees, http) = try await envoyer("/auth/mot-de-passe", envoi)
        if http.statusCode == 429 { throw ErreurHumalis.refusDuServeur("Trop de tentatives. Réessayez dans quelques minutes.", statut: 429) }
        let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)
        if http.statusCode == 403, let corps, corps["codeRequis"].enBooleen, let quandCodeMotDePasse {
            let change = await quandCodeMotDePasse(corps["indice"].enTexte) { [self] code in
                let (donnees, http) = try await envoyer("/auth/mot-de-passe", envoi.merging(["code": code]) { $1 })
                return (http.statusCode, (try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)) ?? .rien)
            }
            guard let change else { throw ErreurHumalis.annulee }
            return garder(change)
        }
        guard (200..<300).contains(http.statusCode) else {
            var raison = corps?["erreur"].enTexte ?? ""
            if raison.isEmpty { raison = "le mot de passe n'a pas été changé" }
            throw ErreurHumalis.refus(raison.prefix(1).uppercased() + raison.dropFirst() + ".")
        }
        if let corps { garder(corps) }
    }

    /** Le jeton reçu par un lien d'invitation ou de mot de passe oublié (#jeton=…). */
    var jetonDeLien: String?

    func inviter(email: String, role: String, groupes: [String: ValeurHumalis] = [:], champs: [String: ValeurHumalis] = [:]) async throws {
        var envoi: [String: ValeurHumalis] = ["email": .texte(email), "role": .texte(role)]
        if !groupes.isEmpty { envoi["groupes"] = .fiche(groupes) }
        if !champs.isEmpty { envoi["champs"] = .fiche(champs) }
        try await Serveur.commun.appelSansReponse("/auth/invitations", methode: "POST", envoi: envoi)
    }

    func demanderLienMotDePasse(email: String) async throws {
        try await Serveur.commun.appelSansReponse("/auth/forgot-password", methode: "POST", envoi: ["email": .texte(email)])
    }

    func choisirMotDePasse(nouveau: String) async throws {
        guard let jeton = jetonDeLien else { throw ErreurHumalis.refus("Ouvrez le lien reçu par e-mail pour choisir votre mot de passe.") }
        try await Serveur.commun.appelSansReponse("/auth/reset-password", methode: "POST", envoi: ["token": .texte(jeton), "password": .texte(nouveau)])
        jetonDeLien = nil
    }

    /** « creer mon compte » : un lien de confirmation part par e-mail ; la réponse est la même que l'adresse ait un compte ou non. */
    func creerMonCompte(email: String, motDePasse: String, champs: [String: ValeurHumalis] = [:]) async throws {
        var envoi: [String: ValeurHumalis] = ["email": .texte(email), "motDePasse": .texte(motDePasse)]
        if !champs.isEmpty { envoi["champs"] = .fiche(champs) }
        try await Serveur.commun.appelSansReponse("/auth/inscription", methode: "POST", envoi: envoi)
    }

    /** « confirmer mon adresse » : le jeton du lien de confirmation ouvert dans l'application (#jeton=…). */
    func confirmerMonAdresse() async throws {
        guard let jeton = jetonDeLien else { throw ErreurHumalis.refus("Ouvrez le lien reçu par e-mail pour confirmer votre adresse.") }
        try await Serveur.commun.appelSansReponse("/auth/confirmation", methode: "POST", envoi: ["jeton": .texte(jeton)])
        jetonDeLien = nil
    }

    /** « supprimer mon compte » : le mot de passe s'il y en a un ; réussie, la session se ferme comme avec « se deconnecter ». */
    func supprimerMonCompte(motDePasse: String?) async throws {
        // Au bout, même si l'écran qui l'a lancé s'en va pendant que le serveur répond.
        try await Task {
            let (donnees, http) = try await envoyer("/auth/suppression-compte", motDePasse.map { ["motDePasse": $0] } ?? [:])
            if http.statusCode == 429 { throw ErreurHumalis.refusDuServeur("Trop de tentatives. Réessayez dans quelques minutes.", statut: 429) }
            guard (200..<300).contains(http.statusCode) else {
                let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)
                var raison = corps?["erreur"].enTexte ?? ""
                if raison.isEmpty { raison = "le compte n'a pas été supprimé" }
                throw ErreurHumalis.refus(raison.prefix(1).uppercased() + raison.dropFirst() + ".")
            }
            let compte = compteGarde
            oublier()
            // Ce que l'appareil gardait pour ce compte (ses données locales) s'en va aussi.
            if let compte { for oublierAussi in quandCompteSupprime { await oublierAussi(compte) } }
            await relire(voulue: true)
        }.value
    }

    /** Ce que « supprimer mon compte » efface en plus sur l'appareil : les données locales de ce compte. */
    var quandCompteSupprime: [@MainActor (String) async -> Void] = []

    // ─── Une sortie que le serveur n'a pas entendue ───

    /** Ferme cette session sur le serveur. Rien : c'est fait, ou elle n'existe plus ; sinon, les jetons avec lesquels réessayer. */
    private func direAdieu(_ jetons: [String]) async -> [String]? {
        func partir(_ chemin: String, _ corps: [String: String], _ avec: String) async -> (Data, Int)? {
            guard var r = requete(chemin, methode: "POST", corps: corps) else { return nil }
            r.setValue(avec.isEmpty ? nil : "Bearer \(avec)", forHTTPHeaderField: "Authorization")
            guard let (donnees, reponse) = try? await ReponseBorneeHumalis.lire(r, Serveur.commun.sessionReseau, octetsMax: 8_388_608), let http = reponse as? HTTPURLResponse else { return nil }
            return http.statusCode >= 500 || http.statusCode == 408 || http.statusCode == 429 ? nil : (donnees, http.statusCode)
        }
        guard let sortie = await partir("/auth/logout", [:], jetons[0]) else { return jetons }
        if sortie.1 != 401 || jetons[1].isEmpty { return nil }
        // Le jeton court avait expiré : un dernier renouvellement, jamais donné à l'application, pour fermer aussi la session du serveur.
        guard let (donnees, statut) = await partir("/auth/refresh", ["refreshToken": jetons[1]], "") else { return jetons }
        guard (200..<300).contains(statut), let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees), case .texte(let dernier) = corps["data"]["token"], !dernier.isEmpty else { return nil }
        let suite = corps["data"]["refreshToken"].enTexte
        return await partir("/auth/logout", [:], dernier) == nil ? [dernier, suite.isEmpty ? jetons[1] : suite] : nil
    }

    /** Au trousseau, seulement de quoi finir cette sortie : jamais relu pour ouvrir une session. */
    private static let cleAdieux = "humalis.adieux"
    private var adieux: [[String]] {
        get { Coffre.lire(Session.cleAdieux).flatMap { try? JSONDecoder().decode([[String]].self, from: $0) }?.filter { $0.count == 2 } ?? [] }
        set { if newValue.isEmpty { Coffre.effacer(Session.cleAdieux) } else if let octets = try? JSONEncoder().encode(newValue) { Coffre.ecrire(Session.cleAdieux, octets) } }
    }
    private func garderAdieu(_ jetons: [String]) { adieux = Array((adieux + [jetons]).suffix(5)); finirLesAdieux() }

    private var adieuxEnCours = false
    /** Le serveur est redemandé, de moins en moins souvent, et au prochain lancement. */
    private func finirLesAdieux(tout: Bool = false) {
        guard !adieuxEnCours else { return }
        adieuxEnCours = true
        Task {
            var delai = tout ? 0.0 : 3.0
            while !adieux.isEmpty {
                try? await Task.sleep(for: .seconds(delai))
                delai = Swift.min(Swift.max(delai, 1.5) * 2, 60)
                for a in adieux {
                    let reste = await direAdieu(a)
                    adieux = adieux.compactMap { $0 == a ? reste : $0 }
                }
            }
            adieuxEnCours = false
        }
    }

    func seDeconnecter() async {
        // Au bout, même si l'écran qui l'a lancé s'en va pendant que le serveur répond.
        await Task {
            // L'appareil d'abord : sans réseau, ou coupée en route, rien de ce compte ne s'y lit plus.
            let fini = [jeton ?? "", jetonRenouvellement ?? ""]
            oublier()
            if fini.contains(where: { !$0.isEmpty }), let reste = await direAdieu(fini) { garderAdieu(reste) }
            await relire(voulue: true)
        }.value
    }
}

/** Une page réservée : les autres sont renvoyés vers « sinon », puis reviennent ici après s'être connectés. */
struct GardeHumalis<Contenu: View>: View {
    enum Qui { case connecte, admin, roles([String]) }
    let qui: Qui
    let sinon: Route
    let ici: Route
    @ViewBuilder let contenu: () -> Contenu

    private var autorise: Bool {
        switch qui {
        case .connecte: return Session.commun.connecte
        case .admin: return Session.commun.admin
        case .roles(let roles): return Session.commun.aRole(roles)
        }
    }

    var body: some View {
        Group {
            if !Session.commun.pret { ProgressView() }
            else if autorise { contenu() }
            // Sur Mac, la page de départ reste vivante sous les autres : la porte se rejoue quand un lien ou un retour y ramène.
            else { Color.clear.task(id: Routeur.commun.chemin) { Routeur.commun.remplacerPourConnexion(sinon, puis: ici) } }
        }
        .task { await Session.commun.attendre() }
    }
}
`;

/** Les notifications : ajoutées au projet seulement si une page écrit « activer notifications ». */
export const ENVOIS_SWIFT = String.raw`// Produit par Humalis : les envois « hors ligne », gardés sur l'appareil puis envoyés dans l'ordre.
import Foundation
import Network

/** Chaque envoi appartient au compte qui l'a fait : il ne part jamais au nom d'une autre personne. */
struct EnvoiGarde: Codable {
    let compte: String?
    let cree: Date
    /** Le même à chaque essai : le serveur ne fait le travail qu'une fois. */
    let numero: UUID
    let adresse: String
    let methode: String?
    let envoi: [String: ValeurHumalis]?
    let cible: String?
}

@MainActor final class EnvoisGardes {
    static let commun = EnvoisGardes()
    private static let cle = "humalis.envois-gardes"
    private var file: [EnvoiGarde]
    private var enCours = false
    private var surveillance: NWPathMonitor?
    private var relance: Task<Void, Never>?

    private static let clePerdus = "humalis.envois-perdus"
    /** Un compte qui ne revient jamais (retiré, par exemple) ne laisse pas ses envois sur l'appareil pour toujours. */
    private static let dureeMaximale: TimeInterval = ProcessInfo.processInfo.environment["HUMALIS_ESSAI_DUREE_ENVOIS"].flatMap(TimeInterval.init) ?? ${JOURS_ENVOIS_GARDES} * 24 * 3600
    /** Combien d'envois trop vieux chaque compte doit apprendre ; rien de leur contenu n'est gardé. */
    private var perdus: [String: Int]

    private init() {
        file = Memoire.lire(EnvoisGardes.cle, fichier: true) ?? []
        perdus = Memoire.lire(EnvoisGardes.clePerdus, fichier: true) ?? [:]
    }

    /** Trop vieux pour partir : effacés, et la bonne personne en est prévenue quand elle est là. */
    private func retirerPerimes(annoncer: Bool) {
        let perimes = file.filter { -$0.cree.timeIntervalSinceNow >= EnvoisGardes.dureeMaximale }
        if !perimes.isEmpty {
            let numeros = Set(perimes.map(\.numero))
            file.removeAll { numeros.contains($0.numero) }
            for envoi in perimes { perdus[envoi.compte ?? "", default: 0] += 1 }
            enregistrer()
        }
        guard annoncer, let nombre = perdus.removeValue(forKey: Session.commun.compteGarde ?? "") else { return }
        enregistrer()
        let phrase = nombre == 1
            ? "Votre envoi n'est pas parti : il a attendu plus de ${JOURS_ENVOIS_GARDES} jours sans pouvoir partir. Refaites-le si besoin."
            : "\(nombre) envois ne sont pas partis : ils ont attendu plus de ${JOURS_ENVOIS_GARDES} jours sans pouvoir partir. Refaites-les si besoin."
        Messages.commun.afficher(phrase, .avertissement, persistant: true)
    }

    /** Seulement ceux de la personne connectée ; les autres restent de côté. */
    private var aEnvoyer: [EnvoiGarde] { file.filter { $0.compte == Session.commun.compteGarde } }

    var attend: Bool { !aEnvoyer.isEmpty }

    /** Au lancement : écoute le retour du réseau et envoie ce qui attendait. */
    func demarrer() {
        if surveillance == nil {
            Session.commun.quandCompteConnu = { Task { await EnvoisGardes.commun.envoyer() } }
            // Le compte n'existe plus : ce qui attendait en son nom ne partira jamais.
            Session.commun.quandCompteSupprime.append { compte in
                EnvoisGardes.commun.file.removeAll { $0.compte == compte }
                EnvoisGardes.commun.perdus[compte] = nil
                EnvoisGardes.commun.enregistrer()
            }
            let suivi = NWPathMonitor()
            suivi.pathUpdateHandler = { chemin in
                guard chemin.status == .satisfied else { return }
                Task { @MainActor in await EnvoisGardes.commun.envoyer() }
            }
            suivi.start(queue: DispatchQueue(label: "humalis.reseau"))
            surveillance = suivi
        }
        Task { await envoyer() }
    }

    /** « compte » : la personne qui a fait le geste ; une autre peut être là quand la réponse manque. */
    func garder(_ numero: UUID, compte: String?, _ adresse: String, methode: String?, envoi: [String: ValeurHumalis]?, id: String?) {
        file.append(EnvoiGarde(compte: compte, cree: Date(), numero: numero, adresse: adresse, methode: methode, envoi: envoi, cible: id))
        enregistrer()
        reessayerBientot()
    }

    /** Dans l'ordre, pour la personne connectée : si le réseau manque encore, tout attend ; un refus du serveur est dit, et on passe au suivant. */
    func envoyer(annoncer: Bool = true) async {
        retirerPerimes(annoncer: annoncer)
        guard !enCours, attend else { return }
        enCours = true
        defer {
            enCours = false
            reessayerBientot()
        }
        while let suivant = aEnvoyer.first {
            do {
                try await Serveur.commun.appelSansReponse(suivant.adresse, methode: suivant.methode, envoi: suivant.envoi, id: suivant.cible, cleEnvoi: suivant.numero.uuidString)
            } catch {
                let raison = raisonDe(error)
                // Une session à refaire attend ; un visiteur qui n'a pas le droit n'aura jamais de session à refaire.
                if raison == pasDeReponse || (raison == "Connectez-vous pour continuer." && suivant.compte != nil) { return }
                Messages.commun.afficher("Un envoi gardé a été refusé : \(raison)", .erreur)
            }
            file.removeAll { $0.numero == suivant.numero }
            enregistrer()
        }
    }

    private func enregistrer() {
        Memoire.ecrire(EnvoisGardes.cle, file, fichier: true)
        Memoire.ecrire(EnvoisGardes.clePerdus, perdus, fichier: true)
    }

    private func reessayerBientot() {
        guard attend, relance == nil else { return }
        relance = Task { [weak self] in
            try? await Task.sleep(for: .seconds(15))
            self?.relance = nil
            await self?.envoyer()
        }
    }
}

extension Serveur {
    /** Sans réseau, l'envoi attend et le geste continue. S'il y en a déjà en attente, celui-ci passe après eux. */
    func appelOuGarder(_ adresse: String, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil) async throws {
        let attente = EnvoisGardes.commun
        let numero = UUID(), compte = Session.commun.compteGarde
        if attente.attend {
            attente.garder(numero, compte: compte, adresse, methode: methode, envoi: envoi, id: id)
            await attente.envoyer()
            return
        }
        do {
            try await appelSansReponse(adresse, methode: methode, envoi: envoi, id: id, cleEnvoi: numero.uuidString)
        } catch ErreurHumalis.sansReseau {
            attente.garder(numero, compte: compte, adresse, methode: methode, envoi: envoi, id: id)
            Messages.commun.afficher("Pas de réseau : ce sera envoyé dès que la connexion revient.", .info)
        }
    }

    func appelReussiOuGarder(_ adresse: String, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil) async -> Bool {
        do {
            try await appelOuGarder(adresse, methode: methode, envoi: envoi, id: id)
            return true
        } catch {
            let raison = raisonDe(error)
            Messages.commun.afficher(raison == pasDeReponse ? "Le serveur n'a pas répondu. Réessayez dans un instant." : raison, .erreur)
            return false
        }
    }
}
`;

export const CONNEXIONS_SWIFT = String.raw`// Produit par Humalis : la connexion avec un compte Apple ou Google.
import AuthenticationServices
import CryptoKit
import Network
import SwiftUI

@MainActor private func fenetreDeConnexion() -> ASPresentationAnchor {
    #if HUMALIS_SANS_FENETRE
    return ASPresentationAnchor()
    #elseif os(macOS)
    return NSApplication.shared.keyWindow ?? NSApplication.shared.windows.first ?? NSWindow()
    #else
    let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
    return scenes.flatMap(\.windows).first { $0.isKeyWindow } ?? scenes.first.map { UIWindow(windowScene: $0) } ?? UIWindow()
    #endif
}

@MainActor final class ConnexionGoogle: NSObject {
    private static var service: String { ProcessInfo.processInfo.environment["HUMALIS_ESSAI_GOOGLE"] ?? "" }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { fenetreDeConnexion() }

    /** La page de Google dans une fenêtre du système ; un code à usage unique revient, puis Google l'échange contre le jeton. */
    func jeton(identifiant: String, nonce: String) async throws -> String {
        let base = identifiant.replacingOccurrences(of: ".apps.googleusercontent.com", with: "")
        let schema = "com.googleusercontent.apps." + base
        let retour = schema + ":/oauth2redirect"
        let verificateur = UUID().uuidString + UUID().uuidString
        let empreinte = Data(SHA256.hash(data: Data(verificateur.utf8))).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
        let etat = UUID().uuidString
        let essai = ConnexionGoogle.service
        guard var adresse = URLComponents(string: essai.isEmpty ? "https://accounts.google.com/o/oauth2/v2/auth" : essai + "/auth") else { throw ErreurHumalis.refus(pasDeReponse) }
        adresse.queryItems = ["client_id": identifiant, "redirect_uri": retour, "response_type": "code", "scope": "openid email", "code_challenge": empreinte, "code_challenge_method": "S256", "nonce": nonce, "state": etat, "prompt": "select_account"].map { URLQueryItem(name: $0.key, value: $0.value) }
        guard let url = adresse.url else { throw ErreurHumalis.refus(pasDeReponse) }
        let reponse: URL = try await withCheckedThrowingContinuation { suite in
            // « @Sendable » : macOS appelle cette fin depuis un autre fil ; sans lui, Swift 6 arrête l'application.
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: schema) { @Sendable lu, erreur in
                if let lu { suite.resume(returning: lu) }
                else {
                    let annulee = (erreur as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                    suite.resume(throwing: ErreurHumalis.refus(annulee ? "La connexion avec Google a été annulée." : "La fenêtre de Google n'a pas pu s'ouvrir. Réessayez dans un instant."))
                }
            }
            session.presentationContextProvider = self
            session.start()
        }
        let lus = URLComponents(url: reponse, resolvingAgainstBaseURL: false)?.queryItems ?? []
        guard lus.first(where: { $0.name == "state" })?.value == etat, let code = lus.first(where: { $0.name == "code" })?.value else { throw ErreurHumalis.refus("La connexion avec Google a été annulée.") }
        guard let echange = URL(string: essai.isEmpty ? "https://oauth2.googleapis.com/token" : essai + "/token") else { throw ErreurHumalis.refus(pasDeReponse) }
        var demande = URLRequest(url: echange)
        demande.httpMethod = "POST"
        demande.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        var corps = URLComponents()
        corps.queryItems = [URLQueryItem(name: "client_id", value: identifiant), URLQueryItem(name: "code", value: code), URLQueryItem(name: "code_verifier", value: verificateur), URLQueryItem(name: "grant_type", value: "authorization_code"), URLQueryItem(name: "redirect_uri", value: retour)]
        demande.httpBody = corps.percentEncodedQuery?.data(using: .utf8)
        guard let (donnees, _) = try? await ReponseBorneeHumalis.lire(demande, octetsMax: 8_388_608), let lu = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees), !lu["id_token"].enTexte.isEmpty else { throw ErreurHumalis.refus("Google n'a pas confirmé votre compte.") }
        return lu["id_token"].enTexte
    }
}

// Swift 6.4 (Xcode 27) sait déjà ces protocoles isolés au fil principal ; avant, « @preconcurrency » évite une erreur.
#if compiler(>=6.4)
extension ConnexionGoogle: ASWebAuthenticationPresentationContextProviding {}
#else
extension ConnexionGoogle: @preconcurrency ASWebAuthenticationPresentationContextProviding {}
#endif

@MainActor final class ConnexionApple: NSObject {
    private var suite: CheckedContinuation<String, Error>?

    func jeton(nonce: String) async throws -> String {
        let demande = ASAuthorizationAppleIDProvider().createRequest()
        demande.requestedScopes = [.email]
        demande.nonce = nonce
        let controleur = ASAuthorizationController(authorizationRequests: [demande])
        controleur.delegate = self
        controleur.presentationContextProvider = self
        return try await withCheckedThrowingContinuation { suite in
            self.suite = suite
            controleur.performRequests()
        }
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        let lu = (authorization.credential as? ASAuthorizationAppleIDCredential)?.identityToken.flatMap { String(data: $0, encoding: .utf8) }
        if let lu { suite?.resume(returning: lu) } else { suite?.resume(throwing: ErreurHumalis.refus("Apple n'a pas confirmé votre compte.")) }
        suite = nil
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        let annulee = (error as? ASAuthorizationError)?.code == .canceled
        suite?.resume(throwing: ErreurHumalis.refus(annulee ? "La connexion avec Apple a été annulée." : "La connexion avec Apple n'a pas pu s'ouvrir sur cet appareil."))
        suite = nil
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { fenetreDeConnexion() }
}

// Swift 6.4 (Xcode 27) sait déjà ces protocoles isolés au fil principal ; avant, « @preconcurrency » évite une erreur.
#if compiler(>=6.4)
extension ConnexionApple: ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {}
#else
extension ConnexionApple: @preconcurrency ASAuthorizationControllerDelegate, @preconcurrency ASAuthorizationControllerPresentationContextProviding {}
#endif

extension Session {
    /** « se connecter avec apple » : la fenêtre du système, puis la session d'un compte déjà connu du serveur. */
    func seConnecterAvecApple() async throws {
        let nonce = ProcessInfo.processInfo.environment["HUMALIS_ESSAI_NONCE_APPLE"] ?? UUID().uuidString
        let jeton: String
        if let essai = ProcessInfo.processInfo.environment["HUMALIS_ESSAI_JETON_APPLE"] {
            jeton = essai
        } else {
            jeton = try await ConnexionApple().jeton(nonce: nonce)
        }
        try await ouvrirAvecJeton("/auth/apple", jeton: jeton, nonce: nonce, fournisseur: "Apple")
    }

    /**
     * « se connecter avec google par "auth/externe" de la source "…" » (ou apple) : les routes d'une API existante, sous ce préfixe.
     * Les identifiants de client de cet appareil (GET fournisseurs), le nonce émis par le serveur (POST nonce), la fenêtre du
     * système, puis le jeton avec le code d'une invitation : la réponse ouvre la session comme un mot de passe.
     */
    func seConnecterParAPI(_ fournisseur: String, prefixe: String, code: String?) async throws {
        let nom = fournisseur == "google" ? "Google" : "Apple"
        let nonRegle = fournisseur == "google" ? "La connexion avec Google n'est pas encore réglée sur le serveur." : "La connexion avec Apple n'est pas encore réglée sur le serveur."
        let base = "/" + prefixe.trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        guard let lecture = requete(base + "/fournisseurs", methode: "GET"), let (donnees, _) = try? await ReponseBorneeHumalis.lire(lecture, Serveur.commun.sessionReseau, octetsMax: 1_048_576), let lu = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else { throw ErreurHumalis.refus(pasDeReponse) }
        #if os(macOS)
        let bureau = lu["google"]["bureau"].enTexte
        if fournisseur == "google", lu["disponible"].enBooleen, !bureau.isEmpty {
            try await connexionDeBureau(bureau, base + "/google/echange", amorce: base + "/fournisseurs", invitation: code)
            return
        }
        let identifiant = lu[fournisseur]["mac"].enTexte
        #else
        let identifiant = lu[fournisseur]["ios"].enTexte
        #endif
        guard lu["disponible"].enBooleen, !identifiant.isEmpty else { throw ErreurHumalis.refus(nonRegle) }
        guard let demande = requete(base + "/nonce", methode: "POST"), let (lus, reponse) = try? await ReponseBorneeHumalis.lire(demande, Serveur.commun.sessionReseau, octetsMax: 65_536), let http = reponse as? HTTPURLResponse else { throw ErreurHumalis.refus(pasDeReponse) }
        let corps = try? JSONDecoder().decode(ValeurHumalis.self, from: lus)
        if http.statusCode == 429 { throw ErreurHumalis.refusDuServeur("Trop de tentatives de connexion. Réessayez dans quelques minutes.", statut: 429) }
        guard (200..<300).contains(http.statusCode), let nonce = corps?["nonce"].enTexte, !nonce.isEmpty else {
            let message = corps?["message"].enTexte ?? ""
            throw ErreurHumalis.refus(message.isEmpty ? nonRegle : message)
        }
        let jeton = fournisseur == "google" ? try await ConnexionGoogle().jeton(identifiant: identifiant, nonce: nonce) : try await ConnexionApple().jeton(nonce: nonce)
        try await ouvrirAvecJeton(base + "/" + fournisseur, jeton: jeton, nonce: nonce, fournisseur: nom, code: code)
    }

    /** « se connecter avec google » : la page de Google, puis la session d'un compte déjà connu du serveur. */
    func seConnecterAvecGoogle() async throws {
        guard let url = URL(string: Serveur.base + "/auth/google"), let (donnees, _) = try? await ReponseBorneeHumalis.lire(URLRequest(url: url), octetsMax: 8_388_608), let lu = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else { throw ErreurHumalis.refus(pasDeReponse) }
        #if os(macOS)
        let bureau = lu["clientIdBureau"].enTexte
        if !bureau.isEmpty {
            try await connexionDeBureau(bureau, "/auth/google/echange", amorce: "/auth/google", invitation: nil)
            return
        }
        #endif
        let identifiant = lu["clientIdApple"].enTexte
        if identifiant.isEmpty { throw ErreurHumalis.refus("La connexion avec Google n'est pas encore réglée pour l'application.") }
        let nonce = UUID().uuidString
        let jeton = try await ConnexionGoogle().jeton(identifiant: identifiant, nonce: nonce)
        try await ouvrirAvecJeton("/auth/google", jeton: jeton, nonce: nonce, fournisseur: "Google")
    }

    /**
     * « demander un accord a google dans accord » : la page de Google dans le navigateur de l'ordinateur, puis le code, sa preuve
     * et l'adresse de retour. Le serveur les échange avec son secret et vérifie le jeton : aucun jeton n'arrive ici.
     * L'identifiant de client est public : une API le donne, sinon le serveur Humalis.
     */
    func accordGoogle(identifiant: String? = nil) async throws -> ValeurHumalis {
        #if os(macOS)
        var bureau = identifiant ?? ""
        if identifiant == nil {
            guard let url = URL(string: Serveur.base + "/auth/google"), let (donnees, _) = try? await ReponseBorneeHumalis.lire(URLRequest(url: url), octetsMax: 1_048_576), let lu = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else { throw ErreurHumalis.refus(pasDeReponse) }
            bureau = lu["clientIdBureau"].enTexte
        }
        if bureau.isEmpty { throw ErreurHumalis.refus("La connexion avec Google n'est pas encore réglée pour l'application.") }
        let rendu = try await RetourLocalHumalis.code(identifiant: bureau, avecNonce: false)
        NSApplication.shared.activate()
        return .fiche(["code": .texte(rendu.code), "preuve": .texte(rendu.preuve), "retour": .texte(rendu.retour)])
        #else
        throw ErreurHumalis.refus("Cette connexion avec Google se fait sur un ordinateur.")
        #endif
    }

    /** La même, hors de « essayer » : un refus est dit, et rien n'est rendu. */
    func accordGoogleOuDire(identifiant: String? = nil) async -> ValeurHumalis? {
        do { return try await accordGoogle(identifiant: identifiant) } catch {
            Messages.commun.afficher(raisonDe(error) == pasDeReponse ? "Le serveur n'a pas répondu. Réessayez dans un instant." : raisonDe(error), .erreur)
            return nil
        }
    }

    #if os(macOS)
    /** Le code rendu au navigateur part au serveur, qui l'échange chez Google et vérifie le jeton. */
    private func connexionDeBureau(_ identifiant: String, _ chemin: String, amorce: String, invitation: String?) async throws {
        let rendu = try await RetourLocalHumalis.code(identifiant: identifiant)
        NSApplication.shared.activate()
        var envoi = ["code": rendu.code, "codeVerifier": rendu.preuve, "redirectUri": rendu.retour, "nonce": rendu.nonce]
        if let invitation, !invitation.isEmpty { envoi["invitation"] = invitation }
        try await ouvrirAvecEnvoi(chemin, envoi, amorce: amorce, fournisseur: "Google")
    }
    #endif
}

#if os(macOS)
${RETOUR_LOCAL_SWIFT}
#endif
`;

export const NOTIFICATIONS_SWIFT = String.raw`// Produit par Humalis : les notifications de l'appareil.
import SwiftUI
import UserNotifications

/** « activer notifications » : la permission du système, puis le jeton de cet appareil envoyé au serveur. */
@MainActor func activerNotifications() async {
    let accord = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .badge, .sound])) ?? false
    guard accord else {
        Messages.commun.afficher("Les notifications sont désactivées. Vous pouvez les activer dans les réglages de l'appareil.", .avertissement)
        return
    }
    #if HUMALIS_SANS_FENETRE
    #elseif os(macOS)
    NSApplication.shared.registerForRemoteNotifications()
    #else
    UIApplication.shared.registerForRemoteNotifications()
    #endif
}

/** Le serveur oublie cet appareil avec la session. La même personne revient : il est réinscrit en silence ; une autre choisit pour elle. */
@MainActor private func reprendreNotifications() async {
    guard let compte = Session.commun.compteGarde, Coffre.lire(Serveur.cleNotifie) == Data(compte.utf8), await UNUserNotificationCenter.current().notificationSettings().authorizationStatus == .authorized else { return }
    #if HUMALIS_SANS_FENETRE
    #elseif os(macOS)
    NSApplication.shared.registerForRemoteNotifications()
    #else
    UIApplication.shared.registerForRemoteNotifications()
    #endif
}

#if os(macOS)
typealias DelegueSysteme = NSApplicationDelegate
typealias ApplicationSysteme = NSApplication
#else
typealias DelegueSysteme = UIApplicationDelegate
typealias ApplicationSysteme = UIApplication
#endif

/** Ce que le système répond : le jeton de l'appareil, ou le refus. */
final class DelegueNotifications: NSObject, DelegueSysteme, UNUserNotificationCenterDelegate {
    // Posé avant la fin du lancement : la notification qui a ouvert l'application arrive aussitôt après.
    #if os(macOS)
    func applicationDidFinishLaunching(_ notification: Notification) {
        UNUserNotificationCenter.current().delegate = self
        Session.commun.quandOuverte = { await reprendreNotifications() }
    }
    #else
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        Session.commun.quandOuverte = { await reprendreNotifications() }
        return true
    }
    #endif

    func application(_ application: ApplicationSysteme, didRegisterForRemoteNotificationsWithDeviceToken jeton: Data) {
        let texte = jeton.map { String(format: "%02x", $0) }.joined()
        Task { @MainActor in
            await Serveur.commun.enregistrerAppareil(texte)
            #if !HUMALIS_SANS_FENETRE
            LienDeNotification.commun.inscrire()
            #endif
        }
    }

    func application(_ application: ApplicationSysteme, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        Task { @MainActor in Messages.commun.afficher("Cet appareil ne peut pas recevoir de notifications pour l'instant.", .avertissement) }
    }

    /** Une notification reçue pendant qu'on utilise l'application s'affiche quand même. « nonisolated » : la classe est
     *  aussi le délégué de l'application (fil principal), et Swift 6 refuse la réponse isolée à une demande qui ne l'est pas. */
    nonisolated func userNotificationCenter(_ centre: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler repondre: @escaping (UNNotificationPresentationOptions) -> Void) {
        #if HUMALIS_SANS_FENETRE
        repondre([.banner, .sound, .badge])
        #else
        // Celle d'un autre compte (sorti sans réseau : le serveur ne le sait pas encore) ne se montre pas à la personne présente.
        let suite = SuiteDePresentationHumalis(dire: repondre), compte = compteDeLaNotificationHumalis(notification.request.content.userInfo)
        Task { @MainActor in suite.dire(LienDeNotification.commun.estPourIci(compte) ? [.banner, .sound, .badge] : []) }
        #endif
    }

    #if !HUMALIS_SANS_FENETRE
    /** Une notification touchée : la page de son lien, l'application déjà ouverte ou non. */
    nonisolated func userNotificationCenter(_ centre: UNUserNotificationCenter, didReceive reponse: UNNotificationResponse, withCompletionHandler finir: @escaping () -> Void) {
        let fin = FinDeReponseHumalis(dire: finir), lu = lienDeLaReponseHumalis(reponse)
        Task { @MainActor in
            if let lu { LienDeNotification.commun.recevoir(lu.lien, compte: lu.compte) }
            fin.dire()
        }
    }
    #endif
}

#if !HUMALIS_SANS_FENETRE
/** Ce que le système attend une fois la réponse traitée. UIKit n'accepte cet appel que sur le fil principal : une méthode « async » le
 *  ferait d'un autre fil, et l'application touchée en arrière-plan se fermerait. */
private struct FinDeReponseHumalis: @unchecked Sendable { let dire: () -> Void }
/** Ce que le système attend avant de montrer une notification. */
struct SuiteDePresentationHumalis: @unchecked Sendable { let dire: (UNNotificationPresentationOptions) -> Void }
#endif
`;

/** « parler a agent » : méthodes ajoutées dans Serveur.swift seulement si l'application parle à un agent. */
export const AGENTS_SERVEUR_SWIFT = String.raw`
    /** « parler a agent » : flux SSE de l'agent, continuité de conversation et demandes d'accord. */
    func parlerAgentOuEchouer(_ route: String, agent: String, message: String, recevoir: @escaping @MainActor (String) -> Void) async throws {
        // La conversation est celle de ce compte : après une déconnexion ou un autre compte, elle repart de zéro.
        let compte = Session.commun.compteGarde ?? ""
        let cle = "\(route)|\(agent)|\(compte)"
        AccordsAgent.commun.rappels[cle] = recevoir
        var envoi: [String: ValeurHumalis] = ["message": .texte(message)]
        if let conv = AccordsAgent.commun.conversations[cle], !conv.isEmpty {
            envoi["conversationId"] = .texte(conv)
        }
        var demande = try requete(route, methode: "POST", id: nil, envoi: envoi, source: nil, filtres: [])
        demande.timeoutInterval = 300
        demande.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        let partie = await identifiee(demande)
        var (flux, reponse) = try await session.bytes(for: partie)
        if (reponse as? HTTPURLResponse)?.statusCode == 401, let neuve = await repartie(partie) {
            (flux, reponse) = try await session.bytes(for: neuve)
        }
        guard let http = reponse as? HTTPURLResponse else { throw ErreurHumalis.refus(pasDeReponse) }
        guard (200..<300).contains(http.statusCode) else {
            throw refus(try await debutDuFluxHumalis(flux), code: http.statusCode, source: nil)
        }
        recevoir("")
        do {
            _ = try await lireFluxAgent(flux, route: route, agent: agent, compte: compte, recevoir: recevoir)
        } catch is CancellationError {
            // La personne s'est déconnectée (ou un autre compte est là) pendant la réponse : rien n'est écrit, rien n'est dit.
        }
    }

    func parlerAgent(_ route: String, agent: String, message: String, recevoir: @escaping @MainActor (String) -> Void) async {
        do { try await parlerAgentOuEchouer(route, agent: agent, message: message, recevoir: recevoir) } catch { dire(error) }
    }

    /**
     * Lit le flux d'un agent (une question, ou la suite après un accord) : le texte au fil de l'eau, les demandes
     * d'accord, l'identifiant de la conversation. Rend le texte reçu ; échoue si le flux s'arrête avant sa fin.
     */
    private func lireFluxAgent(_ flux: URLSession.AsyncBytes, route: String, agent: String, compte: String, recevoir: (@MainActor (String) -> Void)?, surDecision: (@MainActor () -> Void)? = nil) async throws -> String {
        let cle = "\(route)|\(agent)|\(compte)"
        var texte = ""
        var recuFin = false
        let limite = 250_000
        // Compter tout le texte à chaque morceau coûterait de plus en plus cher.
        var longueur = 0
        do {
            for try await ligne in LignesBorneesHumalis(flux: flux, tropLong: "La réponse de l'agent était trop longue : elle a été coupée.") where ligne.hasPrefix("data: ") {
                // Un flux d'un compte qui n'est plus connecté s'arrête : ni texte, ni conversation, ni demande d'accord.
                if (Session.commun.compteGarde ?? "") != compte { throw CancellationError() }
                let brut = String(ligne.dropFirst(6))
                if brut == "[DONE]" { continue }
                guard let donnees = brut.data(using: .utf8), let lue = try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) else { continue }
                let erreur = lue["erreur"].enTexte
                if !erreur.isEmpty { throw ErreurHumalis.refus(erreur) }
                if case .fiche = lue["decision"] { surDecision?() }
                let conv = lue["conversation"].enTexte
                if !conv.isEmpty { AccordsAgent.commun.conversations[cle] = conv }
                if case .fiche(let champs) = lue["accord"], let accord = AccordsAgent.accord(champs, route: route, agent: agent, compte: compte) {
                    AccordsAgent.commun.ajouter(accord)
                }
                let morceau = lue["t"].enTexte
                if !morceau.isEmpty {
                    if longueur + morceau.count > limite {
                        texte += String(morceau.prefix(max(0, limite - longueur)))
                        recevoir?(texte)
                        throw ErreurHumalis.refus("La réponse de l'agent était trop longue : elle a été coupée.")
                    }
                    texte += morceau
                    longueur += morceau.count
                    recevoir?(texte)
                }
                if case .fiche(let fin) = lue["fin"] {
                    recuFin = true
                    let idFin = fin["conversation"]?.enTexte ?? ""
                    if !idFin.isEmpty { AccordsAgent.commun.conversations[cle] = idFin }
                    if fin["raisonArret"]?.enTexte == "trop-long" {
                        Messages.commun.afficher("La réponse de l'agent était trop longue : elle a été coupée.", .avertissement)
                    }
                }
            }
        } catch let erreur as ErreurHumalis {
            throw erreur
        } catch is CancellationError {
            throw CancellationError()
        } catch {
            if (Session.commun.compteGarde ?? "") != compte { throw CancellationError() }
            throw ErreurHumalis.refus("La connexion avec l'agent a été interrompue.")
        }
        if (Session.commun.compteGarde ?? "") != compte { throw CancellationError() }
        if !recuFin {
            throw ErreurHumalis.refus("La réponse de l'agent a été interrompue avant la fin.")
        }
        return texte
    }

    /**
     * Envoie la décision de la personne (approuver / refuser) sur POST /api/<route>/accords/:id, en flux : la décision
     * arrive d'abord (surDecision), puis l'agent conclut dans la même conversation (dans la variable de la page quand
     * elle est connue, sinon dans un message). Rend le statut et, s'il y en a une, l'erreur à dire.
     */
    func trancherAccordAgent(_ accord: AccordAgentHumalis, decision: String, surDecision: @escaping @MainActor () -> Void) async throws -> (statut: Int, erreur: String?) {
        if accord.id.isEmpty || accord.id == "." || accord.id == ".." || accord.id.contains("/") || accord.id.contains("\\") {
            return (400, "Impossible d'enregistrer votre décision.")
        }
        let segment = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        let echappe = accord.id.addingPercentEncoding(withAllowedCharacters: segment) ?? accord.id
        var demande = try requete("\(accord.route)/accords/\(echappe)", methode: "POST", id: nil, envoi: ["decision": .texte(decision)], source: nil, filtres: [])
        demande.timeoutInterval = 300
        demande.setValue("text/event-stream", forHTTPHeaderField: "Accept")
        let partie = await identifiee(demande)
        var (flux, reponse) = try await session.bytes(for: partie)
        if (reponse as? HTTPURLResponse)?.statusCode == 401, let neuve = await repartie(partie) {
            (flux, reponse) = try await session.bytes(for: neuve)
        }
        guard let http = reponse as? HTTPURLResponse else { throw ErreurHumalis.refus(pasDeReponse) }
        if (200..<300).contains(http.statusCode) {
            if (http.value(forHTTPHeaderField: "Content-Type") ?? "").contains("text/event-stream") {
                let rappel = AccordsAgent.commun.rappels["\(accord.route)|\(accord.agent)|\(accord.compte)"]
                do {
                    let conclusion = try await lireFluxAgent(flux, route: accord.route, agent: accord.agent, compte: accord.compte, recevoir: rappel, surDecision: surDecision)
                    surDecision()
                    if rappel == nil, !conclusion.isEmpty { Messages.commun.afficher(conclusion, .info) }
                    return (http.statusCode, nil)
                } catch is CancellationError {
                    // Déconnexion pendant la suite : la décision est faite, rien d'autre n'est écrit ni dit.
                    return (http.statusCode, nil)
                } catch {
                    // La décision est faite : seule la suite de l'agent manque.
                    surDecision()
                    return (http.statusCode, raisonDe(error))
                }
            }
            _ = try await debutDuFluxHumalis(flux, octetsMax: 65_536)
            surDecision()
            return (http.statusCode, nil)
        }
        let donnees = try await debutDuFluxHumalis(flux)
        let msg = (try? JSONDecoder().decode(ValeurHumalis.self, from: donnees))?["erreur"].enTexte
        let repli: String
        switch http.statusCode {
        case 410: repli = "Cet accord a expiré."
        case 409: repli = "Cet accord a déjà été traité."
        case 403: repli = "Vous n'avez pas le droit de décider cet accord."
        case 401: repli = "Connectez-vous pour décider cet accord."
        default: repli = "Impossible d'enregistrer votre décision."
        }
        return (http.statusCode, (msg?.isEmpty == false ? msg! : repli))
    }

    /** Les demandes d'accord encore en attente que ce compte peut trancher (GET /api/<route>/accords?pour=moi). */
    func accordsEnAttente(_ route: String) async -> [ValeurHumalis] {
        guard let demande = try? requete("\(route)/accords", methode: "GET", id: nil, envoi: nil, source: nil, filtres: [("pour", "moi")]) else { return [] }
        let partie = await identifiee(demande)
        guard var (donnees, reponse) = try? await ReponseBorneeHumalis.lire(partie, session, octetsMax: 8_388_608) else { return [] }
        if (reponse as? HTTPURLResponse)?.statusCode == 401, let neuve = await repartie(partie), let encore = try? await ReponseBorneeHumalis.lire(neuve, session, octetsMax: 8_388_608) {
            (donnees, reponse) = encore
        }
        guard (reponse as? HTTPURLResponse).map({ (200..<300).contains($0.statusCode) }) == true,
              case .liste(let liste) = (try? JSONDecoder().decode(ValeurHumalis.self, from: donnees)) ?? .rien else { return [] }
        return liste
    }
`;

/** Humalis/Agents.swift : affichage automatique des demandes d'accord d'agent. */
export const AGENTS_SWIFT = String.raw`// Produit par Humalis : les demandes d'accord des agents IA (« parler a agent »).
import SwiftUI

struct AccordAgentHumalis: Identifiable, Sendable {
    let id: String
    /** Le compte pour qui la demande a été faite : seule cette personne la voit. */
    let compte: String
    let route: String
    let agent: String
    let action: String
    let donnee: String
    let cible: String
    /** Un champ lisible de la fiche, lu par le serveur avec les droits de la personne ; vide s'il n'y en a pas. */
    let libelle: String
    let parametres: String
    let roleRequis: String?
    var enCours: Bool = false
}

@MainActor @Observable final class AccordsAgent {
    static let commun = AccordsAgent()
    private init() {
        Session.commun.quandSessionFermee.append { AccordsAgent.commun.garderSeulement("") }
    }
    /** Les routes d'agents que les pages appellent : leurs demandes encore en attente reviennent à l'ouverture. */
    static let routes: [(route: String, agent: String)] = ROUTES_AGENTS
    var liste: [AccordAgentHumalis] = []
    var conversations: [String: String] = [:]
    /** La variable de chaque agent (« dans reponse ») : la conclusion après un accord y arrive aussi. */
    @ObservationIgnored var rappels: [String: @MainActor (String) -> Void] = [:]

    /** Retire les caractères de contrôle, invisibles et d'inversion de sens d'écriture (garde ZWJ/ZWNJ entre glyphes qui s'en servent). */
    private static func sain(_ texte: String) -> String {
        let scalaires = Array(texte.unicodeScalars)
        func estIgnorableOuControle(_ v: UInt32) -> Bool {
            v < 0x20 || (v >= 0x7F && v <= 0x9F) || v == 0x00AD || v == 0x034F || v == 0x061C || v == 0x180E
                || v == 0x115F || v == 0x1160 || v == 0x3164 || v == 0xFFA0 || (v >= 0x200B && v <= 0x200F) || (v >= 0x202A && v <= 0x202E) || (v >= 0x2060 && v <= 0x206F)
                || v == 0xFEFF || (v >= 0xFFF9 && v <= 0xFFFB) || (v >= 0xE0000 && v <= 0xE007F)
        }
        func estPorteurJoint(_ u: UnicodeScalar) -> Bool {
            let v = u.value
            return v > 0x7F && !estIgnorableOuControle(v) && !u.properties.isWhitespace
        }
        var out = ""
        out.unicodeScalars.reserveCapacity(scalaires.count)
        for (i, u) in scalaires.enumerated() {
            let v = u.value
            if v == 0x09 || v == 0x0A || v == 0x0D || v == 0x2028 || v == 0x2029 {
                out.append(" ")
                continue
            }
            if (v == 0x200C || v == 0x200D), i > 0, i + 1 < scalaires.count,
               estPorteurJoint(scalaires[i - 1]), estPorteurJoint(scalaires[i + 1]) {
                out.unicodeScalars.append(u)
                continue
            }
            if estIgnorableOuControle(v) { continue }
            out.unicodeScalars.append(u)
        }
        return out.trimmingCharacters(in: .whitespaces)
    }

    private static func sansGuillemets(_ t: String) -> String { sain(t).replacingOccurrences(of: "«", with: "‹").replacingOccurrences(of: "»", with: "›") }
    private static func texteParametre(_ v: ValeurHumalis?) -> String {
        guard let v else { return "" }
        switch v {
        case .fiche, .liste:
            let encodeur = JSONEncoder()
            encodeur.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
            return sain((try? encodeur.encode(v)).map { String(decoding: $0, as: UTF8.self) } ?? "")
        // Un texte s'écrit entre guillemets ; ceux qu'il contient deviennent ‹ › : il ne peut pas les refermer.
        case .texte(let t): return "« " + sansGuillemets(t) + " »"
        default: return sain(v.enTexte)
        }
    }

    /** Une demande d'accord lue dans le flux ou dans la liste du serveur. */
    static func accord(_ champs: [String: ValeurHumalis], route: String, agent: String, compte: String) -> AccordAgentHumalis? {
        let id = champs["id"]?.enTexte ?? ""
        guard !id.isEmpty else { return nil }
        var params = ""
        if case .fiche(let p) = champs["parametres"], !p.isEmpty {
            // Un argument par ligne : une valeur n'en imite pas un de plus par une virgule (un saut de ligne y devient une espace).
            params = p.keys.sorted().map { "\(sansGuillemets($0)) : \(texteParametre(p[$0]))" }.joined(separator: "\n")
        }
        let role = sain(champs["roleRequis"]?.enTexte ?? "")
        let nom = sain(champs["agent"]?.enTexte ?? "")
        let action = sain(champs["action"]?.enTexte ?? "")
        return AccordAgentHumalis(
            id: id,
            compte: compte,
            route: route,
            agent: nom.isEmpty ? sain(agent) : nom,
            action: action.isEmpty ? "action" : action,
            donnee: sain(champs["donnee"]?.enTexte ?? ""),
            cible: sain(champs["cible"]?.enTexte ?? ""),
            libelle: sain(champs["libelle"]?.enTexte ?? ""),
            parametres: params,
            roleRequis: role.isEmpty ? nil : role
        )
    }

    func ajouter(_ accord: AccordAgentHumalis) {
        guard accord.compte == (Session.commun.compteGarde ?? ""), !liste.contains(where: { $0.id == accord.id }) else { return }
        liste.append(accord)
    }

    /** Un autre compte (ou personne) : les conversations, variables et demandes des autres comptes sont oubliées. */
    func garderSeulement(_ compte: String) {
        let fin = "|\(compte)"
        conversations = conversations.filter { !compte.isEmpty && $0.key.hasSuffix(fin) }
        rappels = rappels.filter { !compte.isEmpty && $0.key.hasSuffix(fin) }
        liste.removeAll { compte.isEmpty || $0.compte != compte }
    }

    /** La personne connue : les demandes encore en attente de SON compte reviennent (jamais celles d'un autre). */
    func relire() async {
        let compte = Session.commun.compteGarde ?? ""
        guard !compte.isEmpty else { return }
        for (route, agent) in Self.routes {
            for valeur in await Serveur.commun.accordsEnAttente(route) {
                if case .fiche(let champs) = valeur, champs["agent"]?.enTexte == agent, let accord = Self.accord(champs, route: route, agent: agent, compte: compte) {
                    ajouter(accord)
                }
            }
        }
    }

    /** La décision est faite : la carte s'en va, une fois, et la personne le lit. */
    func decide(_ accord: AccordAgentHumalis, approuver: Bool) {
        guard liste.contains(where: { $0.id == accord.id }) else { return }
        liste.removeAll { $0.id == accord.id }
        Messages.commun.afficher(
            approuver ? "Accord donné : action « \(accord.action) » effectuée." : "Action « \(accord.action) » refusée.",
            approuver ? .reussite : .info
        )
    }

    func trancher(_ accord: AccordAgentHumalis, approuver: Bool) async {
        guard let idx = liste.firstIndex(where: { $0.id == accord.id }), !liste[idx].enCours else { return }
        liste[idx].enCours = true
        do {
            let res = try await Serveur.commun.trancherAccordAgent(accord, decision: approuver ? "approuver" : "refuser") {
                AccordsAgent.commun.decide(accord, approuver: approuver)
            }
            if (200..<300).contains(res.statut) {
                decide(accord, approuver: approuver)
                if let erreur = res.erreur { Messages.commun.afficher(erreur, .erreur) }
            } else {
                Messages.commun.afficher(res.erreur ?? "Impossible d'enregistrer votre décision.", .erreur)
                if res.statut == 404 || res.statut == 409 || res.statut == 410 {
                    liste.removeAll { $0.id == accord.id }
                } else if let i = liste.firstIndex(where: { $0.id == accord.id }) {
                    liste[i].enCours = false
                }
            }
        } catch {
            Messages.commun.afficher(raisonDe(error), .erreur)
            if let i = liste.firstIndex(where: { $0.id == accord.id }) {
                liste[i].enCours = false
            }
        }
    }
}

struct PileAccordsAgentHumalis: View {
    var body: some View {
        VStack(spacing: 10) {
            // Seules les demandes du compte connecté s'affichent : après une déconnexion, elles disparaissent.
            ForEach(AccordsAgent.commun.liste.filter { $0.compte == (Session.commun.compteGarde ?? "") }) { accord in
                VStack(alignment: .leading, spacing: 8) {
                    Text(verbatim: "Accord demandé par l’agent « \(accord.agent) »\(accord.roleRequis.map { " (rôle \($0))" } ?? "")")
                        .font(.headline)
                    Text(verbatim: "Action « \(accord.action) »\(accord.donnee.isEmpty ? "" : " sur \(accord.donnee)")\(!accord.libelle.isEmpty ? " « \(accord.libelle) »" : accord.cible.isEmpty ? "" : " (\(accord.cible))")")
                        .font(.subheadline)
                    if !accord.parametres.isEmpty {
                        Text(verbatim: accord.parametres).font(.footnote).foregroundStyle(.secondary)
                    }
                    HStack(spacing: 12) {
                        Spacer()
                        Button("Refuser") { Task { await AccordsAgent.commun.trancher(accord, approuver: false) } }
                            .buttonStyle(.bordered)
                            .disabled(accord.enCours)
                        Button("Accepter") { Task { await AccordsAgent.commun.trancher(accord, approuver: true) } }
                            .buttonStyle(.borderedProminent)
                            .disabled(accord.enCours)
                    }
                }
                .padding(14)
                .frame(maxWidth: 520, alignment: .leading)
                .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(.separator, lineWidth: 1))
                .shadow(color: .black.opacity(0.18), radius: 10, y: 4)
            }
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 16)
        // À l'ouverture de l'application et à chaque compte connecté : les demandes encore en attente reviennent.
        .task(id: Session.commun.compteGarde) {
            AccordsAgent.commun.garderSeulement(Session.commun.compteGarde ?? "")
            await AccordsAgent.commun.relire()
        }
    }
}
`;

export function serveurSwift(application: Application): string {
  if (!emploieRendSource(application)) return SERVEUR_SWIFT;
  const pasUneImage = messageSwift(PAS_UNE_IMAGE, application);
  const binaireDebut = messageSwift(BINAIRE_SANS_REND_DEBUT, application);
  const binaireFin = messageSwift(BINAIRE_SANS_REND_FIN, application);
  const blocMedias = `/** Les réponses binaires d'une source (« et rend un son / une image / un fichier ») : vérifiées et gardées avec leur type, sans dépendre de l'interface. */
@MainActor enum LecteurMediaSource {
    private static var donneesParAdresse: [String: (donnees: Data, type: String)] = [:]
    private static var ordre: [String] = []
    private static let limite = 32
    private static var branche = false
    static var nombreEnMemoire: Int { donneesParAdresse.count }

    static func toutLiberer() {
        let toutes = Set(donneesParAdresse.keys).union(ordre)
        donneesParAdresse.removeAll()
        ordre.removeAll()
        for a in toutes {
            if let url = URL(string: a), url.isFileURL {
                try? FileManager.default.removeItem(at: url)
            }
        }
    }

    static func estBinaire(_ type: String) -> Bool {
        type.hasPrefix("audio/") || type.hasPrefix("image/") || type.hasPrefix("video/")
            || type == "application/octet-stream" || type == "application/pdf"
    }

    static func typeImage(_ donnees: Data) -> String? {
        let o = [UInt8](donnees.prefix(12))
        guard o.count >= 12 else { return nil }
        if o[0] == 0x89 && o[1] == 0x50 && o[2] == 0x4E && o[3] == 0x47 { return "image/png" }
        if o[0] == 0xFF && o[1] == 0xD8 && o[2] == 0xFF { return "image/jpeg" }
        if o[0] == 0x47 && o[1] == 0x49 && o[2] == 0x46 { return "image/gif" }
        if o[0] == 0x52 && o[1] == 0x49 && o[2] == 0x46 && o[3] == 0x46
            && o[8] == 0x57 && o[9] == 0x45 && o[10] == 0x42 && o[11] == 0x50 { return "image/webp" }
        return nil
    }

    private static func extensionPour(_ type: String, rend: String) -> String {
        switch type {
        case "image/png": return "png"
        case "image/jpeg": return "jpg"
        case "image/gif": return "gif"
        case "image/webp": return "webp"
        case "audio/wav", "audio/x-wav", "audio/wave": return "wav"
        case "audio/mpeg", "audio/mp3": return "mp3"
        case "audio/mp4", "audio/m4a", "audio/aac": return "m4a"
        case "audio/ogg": return "ogg"
        case "application/pdf": return "pdf"
        default: return rend == "son" ? "wav" : "bin"
        }
    }

    static func liberer(_ adresse: String) {
        donneesParAdresse.removeValue(forKey: adresse)
        ordre.removeAll { $0 == adresse }
        if let url = URL(string: adresse), url.isFileURL {
            try? FileManager.default.removeItem(at: url)
        }
    }

    static func enregistrer(_ donnees: Data, typeContenu: String, rend: String) throws -> String {
        if !branche {
            branche = true
            Session.commun.quandPersonnePartie.append { LecteurMediaSource.toutLiberer() }
        }
        let image = typeImage(donnees)
        if rend == "image" && image == nil {
            throw ErreurHumalis.refus(${pasUneImage})
        }
        let type = image ?? (typeContenu.isEmpty ? (rend == "son" ? "audio/wav" : "application/octet-stream") : typeContenu)
        let ext = extensionPour(type, rend: rend)
        let url = DossierDePassage.ouvert.appendingPathComponent("humalis-media-\\(UUID().uuidString).\\(ext)")
        try donnees.write(to: url, options: .atomic)
        let cle = url.absoluteString
        donneesParAdresse[cle] = (donnees: donnees, type: type)
        ordre.append(cle)
        while ordre.count > limite, let ancienne = ordre.first {
            liberer(ancienne)
        }
        return cle
    }
}

@MainActor final class Serveur {`;

  return SERVEUR_SWIFT
    .replace('@MainActor final class Serveur {', () => blocMedias)
    .replace(
      'func appel<T: Decodable>(_ adresse: String, comme type: T.Type, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, cleEnvoi: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, sansReponse: Bool = false) async throws -> T? {',
      'func appel<T: Decodable>(_ adresse: String, comme type: T.Type, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, rend: String? = nil, cleEnvoi: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, sansReponse: Bool = false) async throws -> T? {',
    )
    .replace(
      '            let json = source == nil ? try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) : try lireReponse(donnees, enveloppe: source?.enveloppe)',
      () => `            let typeContenu = (reponse.value(forHTTPHeaderField: "Content-Type") ?? "").split(separator: ";").first.map { String($0).trimmingCharacters(in: .whitespaces).lowercased() } ?? ""
            if let rend {
                let urlMedia = try LecteurMediaSource.enregistrer(donnees, typeContenu: typeContenu, rend: rend)
                suivi?(EtatRequete(statut: .repos))
                if let directe = urlMedia as? T { return directe }
                return Serveur.decoder(.texte(urlMedia), T.self)
            }
            if source != nil && dans == nil && LecteurMediaSource.estBinaire(typeContenu) {
                throw ErreurHumalis.refus(${binaireDebut} + typeContenu + ${binaireFin})
            }
            let json = source == nil ? try? JSONDecoder().decode(ValeurHumalis.self, from: donnees) : try lireReponse(donnees, enveloppe: source?.enveloppe)`,
    )
    .replace(
      '    func lire<T: Decodable>(_ adresse: String, comme type: T.Type, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, horsLigne: Bool = false) async -> T? {\n        do {\n            return try await appel(adresse, comme: type, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans, suivi: suivi)',
      '    func lire<T: Decodable>(_ adresse: String, comme type: T.Type, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, rend: String? = nil, suivi: (@MainActor (EtatRequete) -> Void)? = nil, horsLigne: Bool = false) async -> T? {\n        do {\n            return try await appel(adresse, comme: type, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans, rend: rend, suivi: suivi)',
    )
    .replace(
      '    func appelSansReponse(_ adresse: String, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, cleEnvoi: String? = nil) async throws {\n        _ = try await appel(adresse, comme: ValeurHumalis.self, methode: methode, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans, cleEnvoi: cleEnvoi, sansReponse: true)\n    }\n\n    /** Vrai si l\'appel a réussi ; sinon un message s\'affiche. */\n    func appelReussi(_ adresse: String, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil) async -> Bool {\n        do {\n            try await appelSansReponse(adresse, methode: methode, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans)',
      '    func appelSansReponse(_ adresse: String, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, rend: String? = nil, cleEnvoi: String? = nil) async throws {\n        _ = try await appel(adresse, comme: ValeurHumalis.self, methode: methode, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans, rend: rend, cleEnvoi: cleEnvoi, sansReponse: true)\n    }\n\n    /** Vrai si l\'appel a réussi ; sinon un message s\'affiche. */\n    func appelReussi(_ adresse: String, methode: String? = nil, envoi: [String: ValeurHumalis]? = nil, id: String? = nil, source: SourceHumalis? = nil, filtres: [(String, String)] = [], dans: String? = nil, rend: String? = nil) async -> Bool {\n        do {\n            try await appelSansReponse(adresse, methode: methode, envoi: envoi, id: id, source: source, filtres: filtres, dans: dans, rend: rend)',
    );
}

export function lecteurMediaSourceSwift(avecRend: boolean): string {
  const entete = avecRend ? 'extension LecteurMediaSource {' : '@MainActor enum LecteurMediaSource {';
  return `// Produit par Humalis : lecture d'un son reçu en mémoire ou par adresse (« jouer le son … »).
import Foundation
#if canImport(AVFoundation)
import AVFoundation
#endif

${entete}
    #if canImport(AVFoundation) && !os(watchOS)
    @MainActor private static var lecteur: AVAudioPlayer?
    #endif

    static func jouer(_ adresse: String, volume: Double? = nil) {
        #if canImport(AVFoundation) && !os(watchOS)
        guard !adresse.isEmpty, let url = URL(string: adresse) else { return }
        do {
            let p = try AVAudioPlayer(contentsOf: url)
            if let volume { p.volume = Float(max(0, min(1, volume))) }
            p.prepareToPlay()
            p.play()
            lecteur = p
        } catch {
            // Lecture impossible : ignorée silencieusement comme sur le web.
        }
        #endif
    }
}
`;
}
