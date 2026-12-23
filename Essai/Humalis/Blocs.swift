// Produit par Humalis : onglets, dépliants, carrousel, fenêtres, listes à déplacer.
import SwiftUI

struct OngletsHumalis<Contenu: View>: View {
    @Binding var choisi: Int
    let titres: [String]
    @ViewBuilder let contenu: () -> Contenu

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Picker("", selection: $choisi) {
                ForEach(Array(titres.enumerated()), id: \.offset) { i, titre in Text(verbatim: titre).tag(i) }
            }
            .labelsHidden()
            #if !os(watchOS)
            .pickerStyle(.segmented)
            #endif
            contenu()
        }
    }
}

struct DeroulantHumalis<Contenu: View>: View {
    let titre: String
    @Binding var ouvert: Bool
    @ViewBuilder let contenu: () -> Contenu

    var body: some View {
        #if os(watchOS) || os(tvOS)
        // La montre et la télévision n'ont pas de groupe dépliant : un bouton ouvre et ferme.
        VStack(alignment: .leading, spacing: 8) {
            Button { ouvert.toggle() } label: { Label(titre, systemImage: ouvert ? "chevron.down" : "chevron.right") }
            if ouvert { contenu() }
        }
        #else
        DisclosureGroup(isExpanded: $ouvert) {
            VStack(alignment: .leading, spacing: 12) { contenu() }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, 8)
        } label: {
            Text(verbatim: titre).font(.headline)
        }
        #endif
    }
}

struct CarrouselHumalis<Contenu: View>: View {
    @ViewBuilder let contenu: () -> Contenu

    var body: some View {
        ScrollView(.horizontal) {
            LazyHStack(spacing: 12) {
                contenu().containerRelativeFrame(.horizontal)
            }
            .scrollTargetLayout()
        }
        .scrollTargetBehavior(.paging)
    }
}

/** Une fenêtre au-dessus de la page ; « obligatoire » : il faut répondre pour la fermer. */
struct FenetreHumalis<Contenu: View>: View {
    @Binding var ouverte: Bool
    let titre: String
    var description: String? = nil
    var obligatoire = false
    @ViewBuilder let contenu: () -> Contenu

    var body: some View {
        Color.clear.frame(width: 0, height: 0)
            // Un lien de la fenêtre ouvre une autre page : comme sur le web, la fenêtre ne reste pas par-dessus.
            .onChange(of: Routeur.commun.chemin) { _, _ in if ouverte { ouverte = false } }
            .sheet(isPresented: $ouverte) {
                NavigationStack {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 12) {
                            if let description { Text(verbatim: description).foregroundStyle(.secondary) }
                            contenu()
                        }
                        .padding(16)
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    .navigationTitle(titre)
                    #if os(iOS)
                    .toolbarTitleDisplayMode(.inline)
                    #endif
                    .toolbar {
                        if !obligatoire {
                            ToolbarItem(placement: .cancellationAction) {
                                Button { ouverte = false } label: { Image(systemName: "xmark") }.accessibilityLabel("Fermer")
                            }
                        }
                    }
                }
                .interactiveDismissDisabled(obligatoire)
                #if os(macOS)
                .frame(minWidth: 420, minHeight: 280)
                #endif
            }
    }
}

/** Un élément d'une liste « avec deplacement » : monter et descendre, au doigt, à la souris et au lecteur d'écran. */
struct LigneDeplacableHumalis<Contenu: View>: View {
    let index: Int
    let total: Int
    let deplacer: (Int, Int) -> Void
    @ViewBuilder let contenu: () -> Contenu

    var body: some View {
        HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 4) { contenu() }.frame(maxWidth: .infinity, alignment: .leading)
            Button { deplacer(index, index - 1) } label: { Image(systemName: "chevron.up") }
                .buttonStyle(.bordered).disabled(index == 0).accessibilityLabel("Monter")
            Button { deplacer(index, index + 1) } label: { Image(systemName: "chevron.down") }
                .buttonStyle(.bordered).disabled(index >= total - 1).accessibilityLabel("Descendre")
        }
    }
}

/** Le bouton « Voir plus », et la suite qui se charge quand le bas arrive à l'écran. */
struct VoirPlusHumalis: View {
    let libelle: String?
    let charger: @MainActor () async -> Void
    @State private var enCours = false

    private func lancer() {
        guard !enCours else { return }
        enCours = true
        Task {
            await charger()
            enCours = false
        }
    }

    var body: some View {
        Group {
            if let libelle {
                Button(libelle) { lancer() }.buttonStyle(.bordered).disabled(enCours)
            } else if enCours {
                ProgressView()
            } else {
                Color.clear.frame(height: 1)
            }
        }
        .onAppear { lancer() }
    }
}

enum AppareilHumalis { case telephone, tablette, ordinateur }

/** Un bloc « sur telephone : » n'est montré que sur ces appareils. */
struct SurAppareilHumalis<Contenu: View>: View {
    let appareils: [AppareilHumalis]
    @ViewBuilder let contenu: () -> Contenu
    init(_ appareils: [AppareilHumalis], @ViewBuilder contenu: @escaping () -> Contenu) {
        self.appareils = appareils
        self.contenu = contenu
    }

    private var actuel: AppareilHumalis {
        #if os(macOS)
        return .ordinateur
        #elseif os(watchOS)
        return .telephone
        #else
        return UIDevice.current.userInterfaceIdiom == .pad ? .tablette : .telephone
        #endif
    }

    var body: some View {
        if appareils.contains(actuel) { contenu() }
    }
}

/** Le code affiché dans la documentation. */
struct CodeHumalis: View {
    let code: String
    var body: some View {
        ScrollView(.horizontal) {
            Text(verbatim: code).font(.system(.callout, design: .monospaced))
                #if !os(watchOS) && !os(tvOS)
                .textSelection(.enabled)
                #endif
                .padding(12)
        }
        .background(.secondary.opacity(0.12), in: RoundedRectangle(cornerRadius: 8))
    }
}

struct TableauHumalis: View {
    let legende: String
    let colonnes: [String]
    let rangees: [[String]]
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(verbatim: legende).font(.headline)
            ScrollView(.horizontal) {
                Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 8) {
                    GridRow { ForEach(Array(colonnes.enumerated()), id: \.offset) { _, c in Text(verbatim: c).bold() } }
                    Divider()
                    ForEach(Array(rangees.enumerated()), id: \.offset) { _, rangee in
                        GridRow { ForEach(Array(rangee.enumerated()), id: \.offset) { _, c in Text(verbatim: c) } }
                    }
                }
            }
        }
    }
}

/** Un texte avec des morceaux mis en avant ou en police de code. */
struct MorceauTexte {
    let texte: String
    var accent = false
    var code = false
    init(_ texte: String, accent: Bool = false, code: Bool = false) {
        self.texte = texte
        self.accent = accent
        self.code = code
    }
}

func texteRiche(_ morceaux: [MorceauTexte]) -> Text {
    var tout = AttributedString()
    for morceau in morceaux {
        var partie = AttributedString(morceau.texte)
        if morceau.accent { partie.foregroundColor = Couleurs.accent }
        if morceau.code { partie.font = .system(.body, design: .monospaced) }
        tout += partie
    }
    return Text(tout)
}
