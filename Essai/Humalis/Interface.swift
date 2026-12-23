// Produit par Humalis : la page, la ligne et la grille, partagées par l'iPhone, l'iPad et le Mac.
import os
import SwiftUI

/** Le nom réel de chaque police du thème, lu dans son fichier au lancement. */
enum PolicesHumalis {
    /** Pour chaque nom du thème, ses fichiers : la graisse écrite, et le nom réel. */
    nonisolated(unsafe) static var fichiers: [String: [(graisse: Double, vrai: String)]] = [:]

    /** Le fichier de la graisse voulue, sinon la plus proche, comme un navigateur (à partir de 600 : d'abord plus gras). */
    static func fichier(_ nom: String, _ graisse: Double = 400) -> (graisse: Double, vrai: String)? {
        fichiers[nom]?.min { a, b in
            func ecart(_ g: Double) -> Double { abs(g - graisse) + ((graisse > 500 ? g < graisse : g > graisse) ? 1000 : 0) }
            return ecart(a.graisse) < ecart(b.graisse)
        }
    }
    static func vrai(_ nom: String, _ graisse: Double = 400) -> String { fichier(nom, graisse)?.vrai ?? nom }

    /**
     * Une police du thème, de cette graisse. Le fichier qui la porte, ou le plus proche, s'emploie tel quel : lui
     * redemander une graisse ferait chercher au système un autre fichier de la même famille. Le système ne grossit
     * qu'un fichier trop maigre, comme un navigateur, ou un fichier seul (il peut porter toutes les graisses).
     */
    static func police(_ nom: String, _ graisse: Double, _ taille: CGFloat, _ poids: Font.Weight) -> Font {
        guard let lu = fichier(nom, graisse) else { return Font.custom(nom, fixedSize: taille).weight(poids) }
        let base = Font.custom(lu.vrai, fixedSize: taille)
        if lu.graisse == graisse { return base }
        return fichiers[nom]!.count == 1 || (graisse >= 600 && lu.graisse < 600) ? base.weight(poids) : base
    }
}

/** « avec fond translucide » : le verre des systèmes récents, sinon le matériau translucide. */
struct FondTranslucideHumalis: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26, macOS 26, watchOS 26, tvOS 26, *) {
            content.glassEffect(in: RoundedRectangle(cornerRadius: 12))
        } else {
            content.background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
        }
    }
}

/** Une ligne d'une « table » : un tableau Mac demande un identifiant par ligne. */
struct LigneTableHumalis<Valeur>: Identifiable {
    let id: Int
    let valeur: Valeur
    let cles: [CleTriHumalis]
}

/** Un nombre se compare comme un nombre, un texte selon la langue. */
enum CleTriHumalis: Comparable {
    case nombre(Double)
    case texte(String)

    static func < (a: CleTriHumalis, b: CleTriHumalis) -> Bool {
        switch (a, b) {
        case let (.nombre(x), .nombre(y)): return x < y
        case let (.texte(x), .texte(y)): return x.localizedStandardCompare(y) == .orderedAscending
        case (.nombre, .texte): return true
        case (.texte, .nombre): return false
        }
    }
}

enum RacinePageHumalis { case defilement, liste, reglages }

/** L'écart entre les enfants d'un bloc, quand iOS et macOS en ont un différent. */
func ecartHumalis(ios: CGFloat, mac: CGFloat) -> CGFloat {
    #if os(iOS)
    return ios
    #else
    return mac
    #endif
}

/** Une couleur en clair et en sombre. */
func couleurHumalis(_ clair: UInt32, _ sombre: UInt32) -> Color {
    func composante(_ valeur: UInt32, _ decalage: UInt32) -> CGFloat { CGFloat((valeur >> decalage) & 255) / 255 }
    #if os(macOS)
    return Color(nsColor: NSColor(name: nil) { apparence in
        let v = apparence.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? sombre : clair
        return NSColor(srgbRed: composante(v, 16), green: composante(v, 8), blue: composante(v, 0), alpha: 1)
    })
    #elseif os(watchOS)
    // La montre est toujours sombre.
    return Color(red: composante(sombre, 16), green: composante(sombre, 8), blue: composante(sombre, 0))
    #else
    return Color(uiColor: UIColor { traits in
        let v = traits.userInterfaceStyle == .dark ? sombre : clair
        return UIColor(red: composante(v, 16), green: composante(v, 8), blue: composante(v, 0), alpha: 1)
    })
    #endif
}

/** Une page : elle défile, garde une largeur lisible et donne son titre à la fenêtre. */
extension EnvironmentValues {
    /** Le pied commun qui n'est pas « colle » : il défile à la fin de chaque page, comme sur un site. */
    @Entry var piedHumalis: AnyView? = nil
    /** Sur iPhone, un en-tête de site trop haut défile avec la page au lieu de cacher l'écran. */
    @Entry var enteteHumalis: AnyView? = nil
    /** La place d'un composant dans la page : ses listes ont ainsi des lignes à elles, même s'il y est deux fois. */
    @Entry var cheminHumalis = ""
}

struct PageHumalis<Contenu: View>: View {
    @Environment(\.piedHumalis) private var pied
    @Environment(\.enteteHumalis) private var enteteDefilante
    let titre: String
    var largeur: CGFloat = 768
    /** Une page avec une liste : seules les lignes visibles sont construites. */
    var paresseuse = false
    /** Une liste système (pour glisser une ligne) ou un formulaire façon Réglages remplacent le défilement. */
    var racine: RacinePageHumalis = .defilement
    /** « en pleine fenetre » : le contenu va jusqu'aux bords. */
    var pleineFenetre = false
    @ViewBuilder let contenu: () -> Contenu

    private var natif: Bool {
        #if os(iOS)
        return racine != .defilement
        #else
        return racine == .reglages
        #endif
    }

    @ViewBuilder private var pageNative: some View {
        if racine == .reglages {
            Form {
                if let enteteDefilante { enteteDefilante }
                contenu()
                if let pied { pied }
            }
            .formStyle(.grouped)
        } else {
            List {
                if let enteteDefilante { enteteDefilante }
                contenu()
                    #if !os(watchOS) && !os(tvOS)
                    .listRowSeparator(.hidden)
                    #endif
                if let pied { pied }
            }
            .listStyle(.plain)
        }
    }

    var body: some View {
        Group {
            if natif {
                pageNative.navigationTitle(titre)
                    #if os(iOS)
                    // Le titre est déjà dans la page : la barre du haut ne le répète pas.
                    .toolbarTitleDisplayMode(.inline)
                    .toolbar { ToolbarItem(placement: .principal) { Color.clear.frame(width: 1, height: 1).accessibilityHidden(true) } }
                    #endif
            } else { pageDefilante }
        }
        .fondDePageHumalis()
    }

    private var pageDefilante: some View {
        ScrollViewReader { lecteur in
            ScrollView {
                VStack(spacing: 0) {
                    if let enteteDefilante { enteteDefilante }
                    Group {
                        if paresseuse {
                            LazyVStack(alignment: .leading, spacing: 12) { contenu() }
                        } else {
                            VStack(alignment: .leading, spacing: 12) { contenu() }
                        }
                    }
                    .padding(pleineFenetre ? 0 : 16)
                    .padding(.bottom, pleineFenetre ? 0 : 32)
                    .frame(maxWidth: pleineFenetre ? .infinity : largeur, alignment: .leading)
                    .frame(maxWidth: .infinity)
                    if let pied { pied }
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: Routeur.commun.ancre) { _, ancre in
                guard let ancre else { return }
                withAnimation { lecteur.scrollTo(ancre, anchor: .top) }
                Routeur.commun.ancre = nil
            }
        }
        .navigationTitle(titre)
        #if os(iOS)
        .toolbarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .principal) { Color.clear.frame(width: 1, height: 1).accessibilityHidden(true) }
            // Le pavé numérique de l'iPhone n'a pas de touche pour se fermer.
            #if !HUMALIS_SANS_FENETRE
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("OK") { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
            }
            #endif
        }
        #endif
    }
}

extension View {
    /** « couleur fond … » et « couleur texte … » du thème : le fond et l'encre de toutes les pages ; sans eux, ceux du système. */
    @ViewBuilder func fondDePageHumalis() -> some View {
        if let page = Couleurs.page {
            encreDePageHumalis()
                #if !os(tvOS)
                .scrollContentBackground(.hidden)
                #endif
                .background(page.ignoresSafeArea())
        } else {
            encreDePageHumalis()
        }
    }

    @ViewBuilder private func encreDePageHumalis() -> some View {
        if let encre = Couleurs.encre { foregroundStyle(encre) } else { self }
    }
}

extension EnvironmentValues {
    /** Sur iPad et Mac, le menu de l'en-tête passe dans la barre latérale. */
    @Entry var menuLateral = false
    /** L'écart de la pile où l'on est, pour AncreHumalis. */
    @Entry var ecartHumalis: CGFloat = 12
}

extension View {
    /** « avec style "choisi" si … » : le style de chaque cas, choisi selon la condition. */
    @ViewBuilder func siHumalis<Alors: View, Sinon: View>(_ condition: Bool, _ alors: (Self) -> Alors, sinon: (Self) -> Sinon) -> some View {
        if condition { alors(self) } else { sinon(self) }
    }

    /** Nomme un groupe sans donner ce nom à chacun de ses éléments. */
    func identifiantHumalis(_ id: String) -> some View {
        accessibilityElement(children: .contain).accessibilityIdentifier(id)
    }
}

enum RepartitionHumalis { case debut, centree, fin, entre, autour }

/** Une zone « defilement interne », ou un bloc qui en tient une : il prend la place qui reste au lieu de s'étaler. */
struct BorneeHumalis: LayoutValueKey { static let defaultValue = false }

/** Le contenu garde sa hauteur tant qu'elle tient dans la place donnée, sinon dans la hauteur visible de la page. */
private struct HauteurBorneeHumalis: Layout {
    var plafond: CGFloat

    private func taille(_ proposition: ProposedViewSize, _ vues: Subviews) -> CGSize {
        guard let vue = vues.first else { return .zero }
        let place = proposition.height.flatMap { $0.isFinite ? $0 : nil } ?? plafond
        let ideale = vue.sizeThatFits(ProposedViewSize(width: proposition.width, height: nil))
        return CGSize(width: ideale.width, height: Swift.min(ideale.height, place))
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { taille(proposal, subviews) }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
    }
}

/**
 * Où en est la personne dans un fil : en bas, il la suit ; remontée, il ne bouge plus. SwiftUI garde bien le bas, mais le perd
 * quand le contenu grandit pendant le rebond de la fin : c'est ici qu'on le rejoint.
 */
@MainActor
private final class SuiviDuFilHumalis {
    struct Place: Equatable { var haut, contenu, vue: CGFloat }

    private var enBas = true
    private var avant: Place?
    /** L'instant où l'on a demandé de rejoindre la fin : d'ici là, la fin du rebond ne compte pas pour un geste. */
    private var demande: Date?
    var remonte: Bool { !enBas }
    func revenir() { enBas = true; demande = Date() }

    func doitRejoindre(_ place: Place) -> Bool {
        let reste = place.contenu - place.vue - place.haut
        defer { avant = place }
        guard place.vue > 0 else { return false }
        if reste <= 1 {
            enBas = true
            demande = nil
            return false
        }
        if let demande, Date().timeIntervalSince(demande) > 0.4 { self.demande = nil }
        if let avant, avant.contenu == place.contenu, avant.vue == place.vue, demande == nil {
            // Vers le haut : la personne relit. Vers le bas, jusqu'à la fin : elle revient, et le fil repart.
            if place.haut < avant.haut { enBas = false } else if place.haut > avant.haut, reste <= 24 { enBas = true }
        }
        if enBas, demande == nil { demande = Date() }
        return enBas
    }
}

/** Un fil nommé : la personne est-elle remontée (« "fil" est remonte ») ; « aller en bas de "fil" » l'y ramène. */
@MainActor @Observable final class FilHumalis {
    fileprivate(set) var remonte = false
    fileprivate(set) var demandes = 0
    func allerEnBas() { demandes += 1 }
}

@MainActor final class FilsHumalis {
    static let communs = FilsHumalis()
    private var fils: [String: FilHumalis] = [:]
    func fil(_ nom: String) -> FilHumalis {
        if let fil = fils[nom] { return fil }
        let neuf = FilHumalis()
        fils[nom] = neuf
        return neuf
    }
}

/**
 * « defilement interne » : le bloc défile seul, au doigt. « depuis le bas » : il s'ouvre sur sa fin et suit ce qui s'ajoute,
 * un dernier message qui grandit compris, tant que la personne n'est pas remontée.
 */
struct ZoneDefilanteHumalis<Contenu: View>: View {
    var depuisLeBas = false
    var suiviPar: FilHumalis? = nil
    @ViewBuilder var contenu: () -> Contenu
    @State private var plafond: CGFloat = 480

    var body: some View {
        HauteurBorneeHumalis(plafond: plafond) {
            if depuisLeBas { DefilementDuFilHumalis(suiviPar: suiviPar, contenu: contenu) } else { ScrollView(.vertical) { contenu() } }
        }
        .background(alignment: .top) {
            Color.clear
                .containerRelativeFrame(.vertical)
                .onGeometryChange(for: CGFloat.self, of: { $0.size.height }) { if $0 > 0 { plafond = $0 } }
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
    }
}

/** Le défilement d'un fil, dans une page ordinaire ou dessinée : ouvert sur sa fin, il la suit tant que la personne y est. */
struct DefilementDuFilHumalis<Contenu: View>: View {
    var suiviPar: FilHumalis? = nil
    @ViewBuilder var contenu: () -> Contenu
    @State private var suivi = SuiviDuFilHumalis()

    var body: some View {
        ScrollViewReader { lecteur in
            ScrollView(.vertical) {
                VStack(alignment: .leading, spacing: 0) { contenu() }
                    .id("humalis-fil")
                    .onGeometryChange(for: SuiviDuFilHumalis.Place.self) { g in
                        .init(haut: -g.frame(in: .scrollView).minY, contenu: g.size.height, vue: g.bounds(of: .scrollView)?.height ?? 0)
                    } action: { place in
                        if suivi.doitRejoindre(place) { lecteur.scrollTo("humalis-fil", anchor: .bottom) }
                        if let suiviPar, suiviPar.remonte != suivi.remonte { suiviPar.remonte = suivi.remonte }
                    }
            }
            .defaultScrollAnchor(.bottom)
            .onChange(of: suiviPar?.demandes) {
                suivi.revenir()
                lecteur.scrollTo("humalis-fil", anchor: .bottom)
            }
            .onDisappear { suiviPar?.remonte = false }
        }
    }
}

/**
 * « largeur reglable » : le bord d'un bloc, du côté de son voisin, se glisse à la souris ou au doigt. Les flèches font pareil
 * (20 points, 80 avec Majuscule) ; un double-clic, un double toucher ou la touche Début rend la largeur de départ.
 */
struct BordReglableHumalis: View {
    let couleur: Color
    @Binding var largeur: Double?
    let depart: Double?
    let droite: Bool
    let nom: String
    var echelle: CGFloat = 1
    /** La largeur la plus proche dans les limites du bloc. */
    let tenir: (CGFloat) -> CGFloat
    @State private var auDebut: CGFloat?
    @State private var survol = false
    @FocusState private var focus: Bool

    private func points(_ v: CGFloat) -> Double { Double((tenir(v) / echelle).rounded()) }
    private var force: Double {
        #if os(macOS)
        focus ? 0.8 : survol || auDebut != nil ? 0.35 : 0
        #else
        // Au doigt, rien ne survole : un repère discret reste visible.
        auDebut != nil ? 0.6 : 0.25
        #endif
    }

    var body: some View {
        #if os(macOS) || os(iOS) || os(visionOS)
        GeometryReader { g in
            Group {
                #if os(macOS)
                Rectangle().fill(couleur).frame(width: focus ? 3 : 2).frame(width: 10, height: g.size.height)
                #else
                Capsule().fill(couleur).frame(width: 4, height: 36).frame(width: 28, height: g.size.height, alignment: droite ? .trailing : .leading)
                #endif
            }
            .opacity(force)
            .contentShape(Rectangle())
            #if os(macOS)
            .onHover { dessus in survol = dessus; if dessus { NSCursor.resizeLeftRight.push() } else { NSCursor.pop() } }
            #endif
            .onTapGesture(count: 2) { largeur = depart }
            .highPriorityGesture(DragGesture(minimumDistance: 2, coordinateSpace: .global)
                .onChanged { t in
                    let debut = auDebut ?? g.size.width
                    auDebut = debut
                    largeur = points(debut + (droite ? 1 : -1) * t.translation.width)
                }
                // Un voisin a pu arrêter le bord avant : la largeur gardée est celle qui se voit.
                .onEnded { _ in auDebut = nil; largeur = points(g.size.width) })
            .focusable()
            .focusEffectDisabled()
            .focused($focus)
            .onKeyPress(keys: [.leftArrow, .rightArrow, .home]) { touche in
                guard touche.key != .home else { largeur = depart; return .handled }
                let sens: CGFloat = (touche.key == .rightArrow) == droite ? 1 : -1
                largeur = points(g.size.width + sens * (touche.modifiers.contains(.shift) ? 80 : 20) * echelle)
                return .handled
            }
            .accessibilityElement()
            .accessibilityLabel(Text(verbatim: nom))
            .accessibilityValue(Text(verbatim: "\(Int((g.size.width / echelle).rounded()))"))
            .accessibilityAdjustableAction { sens in largeur = points(g.size.width + (sens == .increment ? 20 : -20) * echelle) }
            .frame(width: g.size.width, height: g.size.height, alignment: droite ? .trailing : .leading)
        }
        #else
        EmptyView()
        #endif
    }
}

/** Ce que la ligne dit au bord d'un bloc réglable : le côté de son voisin (0 : aucun, pas de bord) et ses limites. */
@MainActor @Observable final class ReglageHumalis {
    private(set) var cote = 0
    private struct Mesure { var cote = 0; var limites: ClosedRange<CGFloat> = 0...CGFloat.greatestFiniteMagnitude }
    /** La mise en page n'est pas tenue au fil principal : ce qu'elle trouve passe par un verrou. */
    @ObservationIgnored private nonisolated let mesure = OSAllocatedUnfairLock(initialState: Mesure())
    var limites: ClosedRange<CGFloat> { mesure.withLock { $0.limites } }
    nonisolated func placer(_ ou: Int, _ limites: ClosedRange<CGFloat>) {
        let change = mesure.withLock { m in
            let autre = m.cote != ou
            m = Mesure(cote: ou, limites: limites)
            return autre
        }
        // La mise en page est en cours : le bord change après elle.
        if change { Task { @MainActor in self.cote = self.mesure.withLock { $0.cote } } }
    }
}

/** Le bloc réglable d'une ligne, et ses mesures : la largeur choisie, celle de son style, ses limites. */
struct MesuresReglablesHumalis {
    let reglage: ReglageHumalis
    let largeur: CGFloat?
    let naturelle: CGFloat?
    let minimum: CGFloat
    let maximum: CGFloat
}
struct CleReglableHumalis: LayoutValueKey { static let defaultValue: MesuresReglablesHumalis? = nil }
/** « min-width » d'un bloc à côté d'un bloc réglable. */
struct MinimumHumalis: LayoutValueKey { static let defaultValue: CGFloat = 120 }

/** « bloc avec largeur reglable dans l », dans une ligne : elle le place à la largeur choisie, et son voisin prend la place qui reste. */
struct BlocReglableHumalis<Contenu: View>: View {
    @Binding var largeur: Double?
    let depart: Double?
    var naturelle: CGFloat? = nil
    var minimum: CGFloat = 120
    var maximum: CGFloat = .greatestFiniteMagnitude
    let nom: String
    @ViewBuilder let contenu: () -> Contenu
    @State private var reglage = ReglageHumalis()

    var body: some View {
        contenu()
            .overlay {
                if reglage.cote != 0 {
                    BordReglableHumalis(couleur: .primary, largeur: $largeur, depart: depart, droite: reglage.cote > 0, nom: nom) { v in
                        Swift.max(reglage.limites.lowerBound, Swift.min(reglage.limites.upperBound, v))
                    }
                }
            }
            .layoutValue(key: CleReglableHumalis.self, value: MesuresReglablesHumalis(reglage: reglage, largeur: largeur.flatMap { $0 > 0 && $0.isFinite ? CGFloat($0) : nil }, naturelle: naturelle, minimum: minimum, maximum: maximum))
            .layoutValue(key: MinimumHumalis.self, value: minimum)
    }
}

/** Une ligne d'éléments qui passe à la ligne quand la place manque. */
struct LigneHumalis: Layout {
    var espacement: CGFloat = 12
    var alignement: VerticalAlignment = .center
    var repartition: RepartitionHumalis = .debut

    private struct Rangee {
        var indices: [Int] = []
        var largeur: CGFloat = 0
        var hauteur: CGFloat = 0
    }

    private func rangees(_ largeurMax: CGFloat, _ tailles: [CGSize]) -> [Rangee] {
        var liste: [Rangee] = []
        var courante = Rangee()
        for (i, taille) in tailles.enumerated() {
            let ajout = (courante.indices.isEmpty ? 0 : espacement) + taille.width
            if !courante.indices.isEmpty && courante.largeur + ajout > largeurMax {
                liste.append(courante)
                courante = Rangee(indices: [i], largeur: taille.width, hauteur: taille.height)
            } else {
                courante.indices.append(i)
                courante.largeur += ajout
                courante.hauteur = Swift.max(courante.hauteur, taille.height)
            }
        }
        if !courante.indices.isEmpty { liste.append(courante) }
        return liste
    }

    /**
     * « largeur reglable » : chaque bloc réglable à la largeur choisie, et un voisin sur toute la place qui reste. nil : pas de tel
     * bloc, ou pas la place pour le minimum de chacun ; la ligne se place alors comme d'habitude, sans bord.
     */
    private func reglees(_ largeur: CGFloat, _ hauteur: CGFloat, _ vues: Subviews) -> [CGSize]? {
        let blocs = vues.indices.filter { vues[$0][CleReglableHumalis.self] != nil }
        guard let premier = blocs.first else { return nil }
        let place = largeur - espacement * CGFloat(vues.count - 1)
        var largeurs = vues.map { $0[MinimumHumalis.self] }
        guard vues.count > 1, place.isFinite, largeurs.reduce(0, +) <= place else {
            for i in blocs { vues[i][CleReglableHumalis.self]?.reglage.placer(0, 0...0) }
            return nil
        }
        // Le voisin qui s'étire : après le premier bloc réglable, ou avant lui.
        let voisin = (Array(vues.indices[(premier + 1)...]) + vues.indices[..<premier].reversed()).first { !blocs.contains($0) } ?? (premier + 1 < vues.count ? premier + 1 : premier - 1)
        for i in vues.indices where !blocs.contains(i) && i != voisin { largeurs[i] = vues[i].sizeThatFits(.unspecified).width }
        for i in blocs {
            guard let m = vues[i][CleReglableHumalis.self] else { continue }
            // Ce que les autres prennent, ou leur minimum : le bord s'arrête là.
            let autres = largeurs.enumerated().reduce(CGFloat(0)) { $1.offset == i ? $0 : $0 + $1.element }
            let maximum = Swift.max(m.minimum, Swift.min(m.maximum, place - autres))
            m.reglage.placer(i == vues.count - 1 ? -1 : 1, m.minimum...maximum)
            if i != voisin { largeurs[i] = Swift.min(maximum, Swift.max(m.minimum, m.largeur ?? m.naturelle ?? vues[i].sizeThatFits(.unspecified).width)) }
        }
        largeurs[voisin] = Swift.max(largeurs[voisin], place - largeurs.enumerated().reduce(CGFloat(0)) { $1.offset == voisin ? $0 : $0 + $1.element })
        return vues.indices.map { i in
            let taille = vues[i].sizeThatFits(ProposedViewSize(width: largeurs[i], height: vues[i][BorneeHumalis.self] && hauteur.isFinite ? hauteur : nil))
            return CGSize(width: largeurs[i], height: taille.height)
        }
    }

    private func tailles(_ proposition: ProposedViewSize, _ vues: Subviews) -> [CGSize] {
        let largeur = proposition.width ?? .infinity
        let hauteur = proposition.height ?? .infinity
        if let reglees = reglees(largeur, hauteur, vues) { return reglees }
        return vues.map { vue in
            let ideale = vue.sizeThatFits(.unspecified)
            let taille = ideale.width > largeur ? vue.sizeThatFits(ProposedViewSize(width: largeur, height: nil)) : ideale
            // Une zone « defilement interne », ou le bloc qui la tient, s'arrête à la hauteur de la ligne.
            guard taille.height > hauteur, vue[BorneeHumalis.self] else { return taille }
            return vue.sizeThatFits(ProposedViewSize(width: taille.width, height: hauteur))
        }
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let mesures = tailles(proposal, subviews)
        let lignes = rangees(proposal.width ?? .infinity, mesures)
        let hauteur = lignes.map(\.hauteur).reduce(0, +) + espacement * CGFloat(Swift.max(0, lignes.count - 1))
        let largeurContenu = lignes.map(\.largeur).max() ?? 0
        return CGSize(width: repartition == .debut ? largeurContenu : (proposal.width ?? largeurContenu), height: hauteur)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let mesures = tailles(ProposedViewSize(width: bounds.width, height: proposal.height), subviews)
        var y = bounds.minY
        for rangee in rangees(bounds.width, mesures) {
            let libre = Swift.max(0, bounds.width - rangee.largeur)
            let nombre = CGFloat(rangee.indices.count)
            var x = bounds.minX
            var ecart = espacement
            switch repartition {
            case .debut: break
            case .centree: x += libre / 2
            case .fin: x += libre
            case .entre: if nombre > 1 { ecart += libre / (nombre - 1) }
            case .autour:
                x += libre / (nombre * 2)
                ecart += libre / nombre
            }
            for i in rangee.indices {
                let taille = mesures[i]
                let decalage: CGFloat
                switch alignement {
                case .top: decalage = 0
                case .bottom: decalage = rangee.hauteur - taille.height
                default: decalage = (rangee.hauteur - taille.height) / 2
                }
                subviews[i].place(at: CGPoint(x: x, y: y + decalage), proposal: ProposedViewSize(taille))
                x += taille.width + ecart
            }
            y += rangee.hauteur + espacement
        }
    }
}

/**
 * Toujours là, jamais vue : elle porte les chargements d'un composant qui n'a rien à montrer. SwiftUI n'affiche pas un groupe
 * vide, et sa tâche ne partirait pas. Sa taille négative rend à la pile l'écart qu'elle y ajoute.
 */
struct AncreHumalis: View {
    @Environment(\.ecartHumalis) private var ecart
    private struct Rien: Layout {
        let ecart: CGFloat
        func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { CGSize(width: -ecart, height: -ecart) }
        func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {}
    }
    var body: some View { Rien(ecart: ecart) {}.accessibilityHidden(true) }
}

/** Une grille : une seule colonne sur un écran étroit. */
struct GrilleHumalis<Contenu: View>: View {
    var colonnes: Int = 3
    var espacement: CGFloat = 16
    @ViewBuilder let contenu: () -> Contenu
    #if os(iOS)
    @Environment(\.horizontalSizeClass) private var classe
    private var nombre: Int { classe == .compact ? 1 : colonnes }
    #else
    private var nombre: Int { colonnes }
    #endif

    var body: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: espacement, alignment: .topLeading), count: Swift.max(1, nombre)), alignment: .leading, spacing: espacement) {
            contenu()
        }
    }
}
