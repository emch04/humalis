// Produit par Humalis : « apres 3 secondes », « toutes les 5 secondes ».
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
    private var derniers: [String: Int] = [:]

    func nouveau(_ variable: String) -> Int {
        let jeton = (derniers[variable] ?? 0) + 1
        derniers[variable] = jeton
        return jeton
    }

    func estDernier(_ variable: String, _ jeton: Int) -> Bool { derniers[variable] == jeton }
}
