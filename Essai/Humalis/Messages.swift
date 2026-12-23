// Produit par Humalis : les messages (« afficher ») et les questions (« confirmer »).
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
                .foregroundStyle(.white)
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
