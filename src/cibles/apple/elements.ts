/**
 * Les éléments d'écran en SwiftUI. Chaque groupe n'est recopié dans le projet
 * que si une page s'en sert (voir `fichiersElements`).
 */

import { COLLAGE_SWIFT } from './collage.js';
import { VERROUILLAGE_SWIFT } from './verrouillage.js';
import { NOMBRE_ICONE_SWIFT } from '../commun/nombre-icone.js';
import { GRAPHIQUE_DESSINE_SWIFT } from './graphique-dessine.js';
import { filtrerRealiste } from '../commun/rendu-realiste.js';
import { realisteSwift } from './rendu-realiste.js';
import { JEUX_SWIFT } from './jeux.js';
import { JEUX3D_SWIFT } from './jeux3d.js';
import { SEQUENCE_SWIFT } from './sequence.js';
import { filtrerAccroche } from '../commun/lumiere-indirecte.js';
import { MESURES_SWIFT, filtrerMesures, filtrerEffetsMesures } from '../commun/mesures-scene.js';
import { NAVIGATION_SWIFT } from '../commun/navigation3d.js';
import { CARTE_SWIFT } from './gpu.js';
import { CAPTURES, emploieCaptures } from './captures.js';
import { ENREGISTREMENT_SWIFT } from './enregistrement.js';

const CHAMPS = String.raw`// Produit par Humalis : les champs d'un formulaire.
import SwiftUI

func estVideHumalis(_ texte: String) -> Bool { texte.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }

func correspondHumalis(_ texte: String, _ motif: String) -> Bool {
    texte.trimmingCharacters(in: .whitespacesAndNewlines).range(of: motif, options: .regularExpression) != nil
}

enum ClavierHumalis { case texte, email, telephone, nombre, adresseWeb }

private struct LibelleHumalis: View {
    let libelle: String
    let obligatoire: Bool
    var body: some View {
        (Text(verbatim: libelle) + Text(verbatim: obligatoire ? " *" : "")).font(.subheadline.weight(.medium))
    }
}

extension View {
    @ViewBuilder func clavierHumalis(_ clavier: ClavierHumalis) -> some View {
        #if os(iOS)
        switch clavier {
        case .texte: self
        case .email: self.keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
        case .telephone: self.keyboardType(.phonePad).textContentType(.telephoneNumber)
        case .nombre: self.keyboardType(.decimalPad)
        case .adresseWeb: self.keyboardType(.URL).textContentType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
        }
        #else
        self
        #endif
    }
}

struct ChampHumalis: View {
    let libelle: String
    @Binding var texte: String
    var clavier: ClavierHumalis = .texte
    var obligatoire = false
    var indice: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            LibelleHumalis(libelle: libelle, obligatoire: obligatoire)
            TextField(libelle, text: $texte, prompt: indice.map { Text(verbatim: $0) })
                .labelsHidden()
                .textFieldStyle(.roundedBorder)
                .clavierHumalis(clavier)
        }
    }
}

/** Un mot de passe montré se cache de nouveau dès qu'un événement le lit (l'envoi du formulaire, la connexion). */
@MainActor @Observable final class SecretsHumalis {
    static let commun = SecretsHumalis()
    private(set) var tour = 0
    func cacher() { tour += 1 }
}

/** L'œil d'un mot de passe : montrer ce qu'on a tapé, puis le cacher. */
struct BlocCliquableHumalis: ViewModifier {
    let nom: String
    let identifiant: String
    let action: () -> Void
    init(nom: String, identifiant: String, action: @escaping () -> Void) { self.nom = nom; self.identifiant = identifiant; self.action = action }
    func body(content: Content) -> some View {
        content
            // Derrière le contenu : le bouton que trouvent VoiceOver et la touche Tab. Un bouton du bloc garde son toucher.
            .background { Button(action: action) { Color.clear.contentShape(Rectangle()) }.buttonStyle(.plain).accessibilityLabel(Text(verbatim: nom)).accessibilityIdentifier(identifiant) }
            .contentShape(Rectangle())
            .onTapGesture(perform: action)
            .accessibilityElement(children: .contain)
    }
}

struct OeilHumalis: View {
    @Binding var visible: Bool
    var body: some View {
        Button { visible.toggle() } label: { Image(systemName: visible ? "eye.slash" : "eye").contentShape(Rectangle()) }
            .buttonStyle(.plain)
            .accessibilityLabel(visible ? "Masquer le mot de passe" : "Afficher le mot de passe")
            .onChange(of: SecretsHumalis.commun.tour) { visible = false }
    }
}

/** Un mot de passe a son œil : pour vérifier ce qu'on a tapé. */
struct MotDePasseHumalis: View {
    let libelle: String
    @Binding var texte: String
    var nouveau = false
    var obligatoire = false
    var indice: String? = nil
    @State private var visible = false

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            LibelleHumalis(libelle: libelle, obligatoire: obligatoire)
            HStack {
                Group {
                    if visible { TextField(libelle, text: $texte, prompt: indice.map { Text(verbatim: $0) }) }
                    else { SecureField(libelle, text: $texte, prompt: indice.map { Text(verbatim: $0) }) }
                }
                .labelsHidden()
                .textFieldStyle(.roundedBorder)
                #if os(iOS)
                .textContentType(nouveau ? .newPassword : .password)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                #endif
                OeilHumalis(visible: $visible)
            }
        }
    }
}

/**
 * « champ code » : chasse fixe, ni correction ni majuscule ; une tabulation tapée devient quatre espaces, et les
 * guillemets typographiques que le clavier pose (“ ” ‘ ’) redeviennent droits, comme le code les attend.
 */
struct ZoneDeCodeHumalis: ViewModifier {
    let actif: Bool
    @Binding var texte: String

    @ViewBuilder func body(content: Content) -> some View {
        if actif {
            content
                .font(.system(.body, design: .monospaced))
                .autocorrectionDisabled()
                #if os(iOS)
                .textInputAutocapitalization(.never)
                #endif
                .onChange(of: texte) { _, nouveau in
                    let propre = nouveau.replacingOccurrences(of: "\t", with: "    ")
                        .replacingOccurrences(of: "“", with: "\"").replacingOccurrences(of: "”", with: "\"")
                        .replacingOccurrences(of: "‘", with: "'").replacingOccurrences(of: "’", with: "'")
                    if propre != nouveau { texte = propre }
                }
        } else {
            content
        }
    }
}

struct TexteLongHumalis: View {
    let libelle: String
    @Binding var texte: String
    var obligatoire = false
    var indice: String? = nil
    var code = false

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            LibelleHumalis(libelle: libelle, obligatoire: obligatoire)
            TextEditor(text: $texte)
                .modifier(ZoneDeCodeHumalis(actif: code, texte: $texte))
                .frame(minHeight: code ? 240 : 96)
                .overlay(alignment: .topLeading) {
                    if texte.isEmpty, let indice {
                        Text(verbatim: indice).foregroundStyle(.secondary).padding(8).allowsHitTesting(false)
                    }
                }
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(.secondary.opacity(0.5)))
                .accessibilityLabel(libelle)
        }
    }
}

/** Un choix parmi quelques valeurs : des boutons ronds. */
/** Le même lien, qui prévient quand la personne change la valeur (« quand l'utilisateur change "Niveau" »). */
@MainActor func suiviHumalis<Valeur: Equatable>(_ lien: Binding<Valeur>, _ faire: @escaping @MainActor () -> Void) -> Binding<Valeur> {
    Binding(get: { lien.wrappedValue }, set: { nouvelle in
        let change = lien.wrappedValue != nouvelle
        lien.wrappedValue = nouvelle
        if change { faire() }
    })
}

/** Ce que la personne lit pour une valeur (« "Haute" valeur "haute" ») ; sans texte à part, la valeur elle-même. */
func texteDuChoixHumalis(_ valeur: String, _ valeurs: [String], _ etiquettes: [String]?) -> String {
    guard let etiquettes, let i = valeurs.firstIndex(of: valeur), i < etiquettes.count else { return valeur }
    return etiquettes[i]
}

struct ChoixHumalis: View {
    let libelle: String
    let valeurs: [String]
    var etiquettes: [String]? = nil
    @Binding var choisi: String
    var obligatoire = false

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            LibelleHumalis(libelle: libelle, obligatoire: obligatoire)
            ForEach(valeurs, id: \.self) { valeur in
                Button { choisi = valeur } label: {
                    Label { Text(verbatim: texteDuChoixHumalis(valeur, valeurs, etiquettes)) } icon: { Image(systemName: choisi == valeur ? "largecircle.fill.circle" : "circle") }
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(choisi == valeur ? .isSelected : [])
            }
        }
    }
}

struct ListeHumalis: View {
    let libelle: String
    let valeurs: [String]
    var etiquettes: [String]? = nil
    @Binding var choisi: String
    var obligatoire = false
    var indice: String? = nil

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            LibelleHumalis(libelle: libelle, obligatoire: obligatoire)
            Picker(libelle, selection: $choisi) {
                Text(verbatim: indice ?? "Choisissez…").tag("")
                ForEach(valeurs, id: \.self) { Text(verbatim: texteDuChoixHumalis($0, valeurs, etiquettes)).tag($0) }
            }
            .labelsHidden()
            .pickerStyle(.menu)
        }
    }
}

enum GenreDate { case date, heure }

/** Une date ou une heure, gardée en texte : « 2026-11-08 », « 14:30 ». */
struct ChampDateHumalis: View {
    let libelle: String
    @Binding var texte: String
    let genre: GenreDate
    var obligatoire = false

    private var format: DateFormatter {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.calendar = Calendar(identifier: .gregorian)
        f.dateFormat = genre == .date ? "yyyy-MM-dd" : "HH:mm"
        return f
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            LibelleHumalis(libelle: libelle, obligatoire: obligatoire)
            if let date = format.date(from: texte) {
                HStack {
                    DatePicker(libelle, selection: Binding(get: { date }, set: { texte = format.string(from: $0) }), displayedComponents: genre == .date ? .date : .hourAndMinute)
                        .labelsHidden()
                    Button { texte = "" } label: { Image(systemName: "xmark.circle") }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Effacer")
                }
            } else {
                Button(genre == .date ? "Choisir une date" : "Choisir une heure") { texte = format.string(from: Date()) }
                    .buttonStyle(.bordered)
                    .accessibilityLabel(libelle)
            }
        }
    }
}
`;

const BLOCS = String.raw`// Produit par Humalis : onglets, dépliants, carrousel, fenêtres, listes à déplacer.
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
`;

const WIDGETS = String.raw`// Produit par Humalis : badge, avatar, progression, étoiles, compteur.
import SwiftUI

struct BadgeHumalis: View {
    let texte: String
    var body: some View {
        Text(verbatim: texte)
            .font(.footnote.weight(.semibold))
            .foregroundStyle(Couleurs.encreRouge)
            .padding(.horizontal, 10)
            .padding(.vertical, 2)
            .background(Couleurs.rouge, in: Capsule())
    }
}

struct AvatarHumalis: View {
    let nom: String
    var photo: String? = nil

    private var initiales: String {
        nom.split(separator: " ").prefix(2).compactMap(\.first).map(String.init).joined().uppercased()
    }

    var body: some View {
        Group {
            if let photo, !photo.isEmpty {
                ImageHumalis(source: .adresse(photo), description: nom, ajustement: .remplir)
            } else {
                ZStack {
                    Circle().fill(.secondary.opacity(0.25))
                    Text(verbatim: initiales).font(.headline)
                }
                .accessibilityLabel(nom)
            }
        }
        .frame(width: 48, height: 48)
        .clipShape(Circle())
    }
}

struct ProgressionHumalis: View {
    let valeur: Double
    var maximum: Double = 100
    var description: String? = nil
    var pourcentage = false

    /// Un maximum lu dans une valeur peut valoir 0 (une série sans tome) : la barre reste vide.
    private var total: Double { maximum > 0 ? maximum : 1 }

    var body: some View {
        HStack {
            ProgressView(value: maximum > 0 ? Swift.min(Swift.max(valeur, 0), total) : 0, total: total)
                .accessibilityLabel(description ?? "Progression")
            if pourcentage { Text(verbatim: "\(formaterNombre(maximum > 0 ? (valeur / maximum * 100).rounded() : 0)) %").font(.footnote) }
        }
    }
}

struct ChargementHumalis: View {
    let texte: String
    var body: some View {
        HStack(spacing: 8) {
            ProgressView()
            if !texte.isEmpty { Text(verbatim: texte) }
        }
    }
}

struct EtoilesHumalis: View {
    @Binding var note: Double
    var maximum: Int = 5
    var modifiable = true
    /** « avec description "…" » : le nom lu par VoiceOver, avant la note. */
    var description: String? = nil

    private var lue: String { "\(formaterNombre(note)) sur \(maximum)" }

    private func dessin(_ i: Int) -> String {
        if note >= Double(i) { return "star.fill" }
        return note >= Double(i) - 0.5 ? "star.leadinghalf.filled" : "star"
    }

    var body: some View {
        HStack(spacing: 2) {
            ForEach(1...Swift.max(1, maximum), id: \.self) { i in
                if modifiable {
                    Button { note = Double(i) } label: { Image(systemName: dessin(i)) }.buttonStyle(.plain)
                } else {
                    Image(systemName: dessin(i))
                }
            }
        }
        .foregroundStyle(Couleurs.jaune)
        .accessibilityElement(children: modifiable ? .contain : .ignore)
        .accessibilityLabel(description ?? lue)
        .accessibilityValue(description == nil ? "" : lue)
    }
}

struct CompteurHumalis: View {
    @Binding var valeur: Double
    var minimum: Double = 0
    var maximum: Double = .greatestFiniteMagnitude
    var description: String? = nil

    var body: some View {
        HStack(spacing: 12) {
            Button { valeur = Swift.max(minimum, valeur - 1) } label: { Image(systemName: "minus") }
                .buttonStyle(.bordered).disabled(valeur <= minimum).accessibilityLabel("Moins")
            Text(verbatim: formaterNombre(valeur)).monospacedDigit().accessibilityLabel(description ?? "Quantité").accessibilityValue(formaterNombre(valeur))
            Button { valeur = Swift.min(maximum, valeur + 1) } label: { Image(systemName: "plus") }
                .buttonStyle(.bordered).disabled(valeur >= maximum).accessibilityLabel("Plus")
        }
    }
}
`;

const MOUVEMENT = String.raw`// Produit par Humalis : les animations d'entrée et les effets au survol.
import SwiftUI

enum AnimationHumalis { case apparition, montee, descente, agrandissement }

/**
 * L'élément arrive en douceur ; rien ne bouge si l'appareil demande de réduire les animations.
 * « depuis » : la distance du mouvement, en points ; « ressort » : un léger dépassement à l'arrivée.
 */
struct AnimeHumalis: ViewModifier {
    let animation: AnimationHumalis
    let duree: Double
    let delai: Double
    var depuis: Double = 16
    var ressort: Bool = false
    @Environment(\.accessibilityReduceMotion) private var reduit
    @State private var arrive = false

    func body(content: Content) -> some View {
        let montre = arrive || reduit
        content
            .opacity(montre ? 1 : 0)
            .offset(y: montre ? 0 : animation == .montee ? depuis : animation == .descente ? -depuis : 0)
            .scaleEffect(!montre && animation == .agrandissement ? 0.95 : 1)
            .onAppear {
                let courbe: Animation = ressort ? .spring(response: duree / 1000, dampingFraction: 0.62) : .easeOut(duration: duree / 1000)
                withAnimation(courbe.delay(delai / 1000)) { arrive = true }
            }
    }
}

enum EffetHumalis { case leve, agrandi }

struct EffetSurvolHumalis: ViewModifier {
    let effet: EffetHumalis
    @Environment(\.accessibilityReduceMotion) private var reduit
    @State private var survole = false

    func body(content: Content) -> some View {
        let actif = survole && !reduit
        content
            .offset(y: actif && effet == .leve ? -2 : 0)
            .scaleEffect(actif && effet == .agrandi ? 1.03 : 1)
            .animation(.easeOut(duration: 0.15), value: survole)
            .onHover { survole = $0 }
    }
}
`;

const IMAGES = String.raw`// Produit par Humalis : les images, d'un fichier de l'application, d'une adresse ou d'une donnée.
import SwiftUI
#if os(macOS)
import AppKit
typealias ImageSysteme = NSImage
#else
import UIKit
typealias ImageSysteme = UIImage
#endif
#if os(iOS)
import WebKit
#endif

enum SourceMedia {
    case locale(String)
    case adresse(String)

    /// Le fichier recopié dans l'application : « salle.jpg », ou un chemin relatif lu dans une variable,
    /// recopié par « utiliser dossier "./images" » sous un nom plat (« images/a b.jpg » : images_a_b.jpg).
    var fichierLocal: URL? {
        switch self {
        case .locale(let nom): return Bundle.main.url(forResource: nom, withExtension: nil)
        case .adresse(let texte):
            guard !texte.isEmpty, !texte.contains(":"), !texte.hasPrefix("/") else { return nil }
            var propre = Substring(texte.replacingOccurrences(of: "\\", with: "/"))
            while propre.hasPrefix("./") { propre = propre.dropFirst(2) }
            let nom = String(propre.map { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "." || $0 == "_" || $0 == "-") ? $0 : "_" })
            return Bundle.main.url(forResource: nom, withExtension: nil)
        }
    }
}

enum AjustementHumalis { case remplir, contenir }

private extension Image {
    init(systeme: ImageSysteme) {
        #if os(macOS)
        self.init(nsImage: systeme)
        #else
        self.init(uiImage: systeme)
        #endif
    }
}

/**
 * Une image lue pendant que l'application tourne : une photo, ou un dessin SVG. Le Mac lit le SVG lui-même ; l'iPhone et l'iPad ne le
 * savent que dans le catalogue de l'application, alors WebKit le peint une fois, en image : ni script, ni adresse extérieure.
 */
@MainActor enum DessinSvgHumalis {
    static func lire(_ donnees: Data) async -> ImageSysteme? {
        if let image = ImageSysteme(data: donnees), image.size.width > 0 { return image }
        #if os(iOS)
        guard donnees.count < 2_000_000, let texte = String(data: donnees, encoding: .utf8),
              // Le dessin commence le fichier : une page d'erreur qui contient un « <svg> » n'en est pas un.
              let entete = texte.range(of: "^\\uFEFF?(?:\\s|<\\?[^>]*>|<!--[\\s\\S]*?-->|<!DOCTYPE svg[^>]*>)*<svg\\b[^>]*>", options: [.regularExpression, .caseInsensitive]) else { return nil }
        return await peindre(donnees, taille(String(texte[entete])))
        #else
        return nil
        #endif
    }

    /** « width » et « height », sinon la « viewBox », sinon la taille qu'un navigateur donne. */
    static func taille(_ entete: String) -> CGSize {
        func lu(_ nom: String) -> String? {
            guard let r = entete.range(of: "\\s" + nom + "\\s*=\\s*[\"'][^\"']*[\"']", options: [.regularExpression, .caseInsensitive]) else { return nil }
            return entete[r].split(whereSeparator: { $0 == "\"" || $0 == "'" }).dropFirst().first.map(String.init)
        }
        func mesure(_ nom: String) -> Double? { lu(nom).flatMap { $0.hasSuffix("%") ? nil : Double($0.trimmingCharacters(in: CharacterSet(charactersIn: "0123456789.").inverted)) }.flatMap { $0 > 0 ? $0 : nil } }
        let boite = (lu("viewBox") ?? "").split(whereSeparator: { $0 == " " || $0 == "," }).compactMap { Double($0) }
        let (bl, bh) = boite.count == 4 && boite[2] > 0 && boite[3] > 0 ? (boite[2], boite[3]) : (300, 150)
        switch (mesure("width"), mesure("height")) {
        case (let l?, let h?): return CGSize(width: l, height: h)
        case (let l?, nil): return CGSize(width: l, height: l * bh / bl)
        case (nil, let h?): return CGSize(width: h * bl / bh, height: h)
        default: return CGSize(width: bl, height: bh)
        }
    }

    #if os(iOS)
    private final class Suivi: NSObject, WKNavigationDelegate {
        var suite: CheckedContinuation<Bool, Never>?
        func finir(_ reussi: Bool) { suite?.resume(returning: reussi); suite = nil }
        func webView(_ v: WKWebView, didFinish navigation: WKNavigation!) { finir(true) }
        func webView(_ v: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { finir(false) }
        func webView(_ v: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { finir(false) }
        func webViewWebContentProcessDidTerminate(_ v: WKWebView) { finir(false) }
    }
    private static func peindre(_ donnees: Data, _ naturelle: CGSize) async -> UIImage? {
        // Peint assez grand pour rester net, quelle que soit la place que l'écran lui donnera.
        let k = max(1, 640 / max(naturelle.width, naturelle.height)), taille = CGSize(width: min(2048, naturelle.width * k), height: min(2048, naturelle.height * k))
        let reglages = WKWebViewConfiguration()
        reglages.defaultWebpagePreferences.allowsContentJavaScript = false
        reglages.websiteDataStore = .nonPersistent()
        let vue = WKWebView(frame: CGRect(origin: .zero, size: taille), configuration: reglages), suivi = Suivi()
        vue.isOpaque = false
        vue.backgroundColor = .clear
        vue.scrollView.backgroundColor = .clear
        vue.scrollView.contentInsetAdjustmentBehavior = .never
        vue.navigationDelegate = suivi
        let page = "<!DOCTYPE html><meta name=viewport content='width=device-width,initial-scale=1'><meta http-equiv=Content-Security-Policy content=\"default-src 'none'; img-src data:; style-src 'unsafe-inline'\"><style>html,body{margin:0;background:transparent}img{display:block;width:100vw;height:100vh}</style><img src='data:image/svg+xml;base64,\(donnees.base64EncodedString())'>"
        guard await withCheckedContinuation({ suivi.suite = $0; vue.loadHTMLString(page, baseURL: nil) }) else { return nil }
        guard let photo = try? await vue.takeSnapshot(configuration: nil), let cg = photo.cgImage else { return nil }
        return UIImage(cgImage: cg, scale: CGFloat(cg.width) / max(1, naturelle.width), orientation: .up)
    }
    #endif
}

/** Les proportions d'une image. Avec « object-position », c'est la boîte qui décide : la part à montrer se calcule dans sa taille à elle. */
private struct RapportHumalis: ViewModifier {
    let proportions: CGFloat?, remplit: Bool, vise: Bool
    @ViewBuilder func body(content: Content) -> some View { if vise && proportions == nil { content } else { content.aspectRatio(proportions, contentMode: remplit ? .fill : .fit) } }
}
struct ImageHumalis: View {
    let source: SourceMedia
    var description: String = ""
    var proportions: CGFloat? = nil
    var ajustement: AjustementHumalis = .contenir
    /** « object-position » : la part de l'image gardée en vue quand elle dépasse son cadre. */
    var visee: UnitPoint = .center
    @State private var chargee: ImageSysteme?
    @State private var echec = false

    init(source: SourceMedia, description: String = "", proportions: CGFloat? = nil, ajustement: AjustementHumalis = .contenir, visee: UnitPoint = .center) {
        self.source = source
        self.visee = visee
        self.description = description
        self.proportions = proportions
        self.ajustement = ajustement
        // Une image de l'application se lit tout de suite : pas de roue, et son animation d'entrée la montre.
        _chargee = State(initialValue: ImageHumalis.locale(source))
    }

    /// Une image recopiée dans l'application (fichier, ou SVG du catalogue), lue sans attendre ; nil sinon.
    static func locale(_ source: SourceMedia) -> ImageSysteme? {
        guard case .locale(let nom) = source else { return nil }
        if let url = Bundle.main.url(forResource: nom, withExtension: nil), let donnees = try? Data(contentsOf: url), let image = ImageSysteme(data: donnees) { return image }
        return ImageSysteme(named: (nom as NSString).deletingPathExtension)
    }

    @ViewBuilder private func dessin(_ image: Image) -> some View {
        let vue = image.resizable().aspectRatio(contentMode: ajustement == .remplir ? .fill : .fit)
        if visee == .center { vue } else {
            // La première garde la taille ; la seconde, posée dessus, montre la part voulue.
            vue.opacity(0).accessibilityHidden(true).frame(minWidth: 0, maxWidth: .infinity, minHeight: 0, maxHeight: .infinity).overlay {
                GeometryReader { g in
                    let t = chargee?.size ?? .zero, l = g.size.width / max(1, t.width), h = g.size.height / max(1, t.height)
                    let k = ajustement == .remplir ? max(l, h) : min(l, h)
                    image.resizable().frame(width: t.width * k, height: t.height * k)
                        .offset(x: (g.size.width - t.width * k) * visee.x, y: (g.size.height - t.height * k) * visee.y)
                }
            }
        }
    }

    private func charger() async {
        switch source {
        case .locale(let nom):
            if let url = Bundle.main.url(forResource: nom, withExtension: nil), let donnees = try? Data(contentsOf: url) { chargee = ImageSysteme(data: donnees) }
            // Un SVG vit dans le catalogue d'images, sous son nom sans extension.
            if chargee == nil { chargee = ImageSysteme(named: (nom as NSString).deletingPathExtension) }
            if chargee == nil { echec = true }
        case .adresse(let adresse):
            // Un chemin lu dans une variable, recopié par « utiliser dossier » : lu dans l'application.
            if let url = source.fichierLocal, let donnees = try? Data(contentsOf: url), let image = await DessinSvgHumalis.lire(donnees) { chargee = image; return }
            var lues: Data?
            if adresse.hasPrefix("data:"), let virgule = adresse.firstIndex(of: ",") {
                let corps = String(adresse[adresse.index(after: virgule)...])
                lues = adresse[..<virgule].lowercased().hasSuffix(";base64") ? Data(base64Encoded: corps.removingPercentEncoding ?? corps, options: .ignoreUnknownCharacters) : (corps.removingPercentEncoding ?? corps).data(using: .utf8)
            }
            else {
                lues = await chargerImageDistanteHumalis(adresse)
            }
            if let lues, let image = await DessinSvgHumalis.lire(lues) { chargee = image } else { echec = true }
        }
    }

    private var identite: String {
        switch source {
        case .locale(let v): return v
        case .adresse(let v): return v
        }
    }

    var body: some View {
        Group {
            if let chargee { dessin(Image(systeme: chargee)) }
            // Comme dans un navigateur : l'image manquante laisse sa description.
            else if echec {
                HStack(spacing: 8) {
                    Image(systemName: "photo")
                    if !description.isEmpty { Text(verbatim: description).font(.footnote).lineLimit(2) }
                }
                .foregroundStyle(.secondary).frame(minWidth: 44, minHeight: 44)
            }
            else { ProgressView().frame(minWidth: 44, minHeight: 44) }
        }
        .modifier(RapportHumalis(proportions: proportions, remplit: ajustement == .remplir, vise: visee != .center))
        .frame(maxWidth: .infinity)
        .clipped()
        .accessibilityElement()
        .accessibilityLabel(description)
        .accessibilityHidden(description.isEmpty)
        .accessibilityAddTraits(.isImage)
        .task(id: identite) {
            if let locale = ImageHumalis.locale(source) { chargee = locale; echec = false; return }
            chargee = nil; echec = false; await charger()
        }
    }
}

/** Vrai uniquement pour l'origine exacte du serveur du projet (schéma https ou local, hôte, port normalisé et chemin de base, sans identifiants). */
func memeServeurPourJetonHumalis(_ cible: URL, _ serveur: String) -> Bool {
    guard let s = URL(string: serveur.trimmingCharacters(in: .whitespacesAndNewlines)),
          cible.user == nil, cible.password == nil, s.user == nil, s.password == nil,
          let schema = cible.scheme?.lowercased(), let schemaServeur = s.scheme?.lowercased(), schema == schemaServeur,
          let hote = cible.host?.lowercased(), let hoteServeur = s.host?.lowercased(), hote == hoteServeur else { return false }
    let local = ["localhost", "127.0.0.1", "::1", "[::1]"].contains(hote)
    guard schema == "https" || (schema == "http" && local) else { return false }
    func portDe(_ u: URL, _ sch: String) -> Int { u.port ?? (sch == "https" ? 443 : sch == "http" ? 80 : -1) }
    let port = portDe(cible, schema)
    guard port > 0, port == portDe(s, schemaServeur) else { return false }
    var base = s.path
    while base.count > 1 && base.hasSuffix("/") { base.removeLast() }
    if base.isEmpty || base == "/" { return true }
    let chemin = cible.path
    return chemin == base || chemin.hasPrefix(base + "/")
}

private final class SansRedirectionImageHumalis: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    // Le cache ordinaire du système : une image déjà vue s'affiche sans la redemander (le serveur marque ses images privées « no-store »).
    static let session = URLSession(configuration: .default, delegate: SansRedirectionImageHumalis(), delegateQueue: nil)
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest, completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

/** Charge une image HTTP(S) en revérifiant l'origine du jeton Bearer à chaque redirection (5 sauts au plus). */
func chargerImageDistanteHumalis(_ adresse: String) async -> Data? {
    let propre = adresse.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !propre.isEmpty else { return nil }
    let jeton = Coffre.lire("humalis.jeton").flatMap({ String(data: $0, encoding: .utf8) })
    func lireDepuis(_ depart: String) async -> Data? {
        guard var courante = URL(string: depart) else { return nil }
        for _ in 0...5 {
            guard let schema = courante.scheme?.lowercased(), schema == "https" || schema == "http" else { return nil }
            var demande = URLRequest(url: courante)
            demande.httpShouldHandleCookies = false
            if let jeton, !jeton.isEmpty, memeServeurPourJetonHumalis(courante, Configuration.serveur) {
                demande.setValue("Bearer \(jeton)", forHTTPHeaderField: "Authorization")
                demande.setValue("1", forHTTPHeaderField: "x-humalis-mobile")
            }
            guard let (donnees, reponse) = try? await ReponseBorneeHumalis.lire(demande, SansRedirectionImageHumalis.session, octetsMax: 16_777_216),
                  let http = reponse as? HTTPURLResponse else { return nil }
            if [301, 302, 303, 307, 308].contains(http.statusCode) {
                guard let lieu = http.value(forHTTPHeaderField: "Location")?.trimmingCharacters(in: .whitespacesAndNewlines), !lieu.isEmpty,
                      let suivante = URL(string: lieu, relativeTo: courante)?.absoluteURL,
                      let schSuivant = suivante.scheme?.lowercased(),
                      schSuivant == "https" || (schSuivant == "http" && schema == "http") else { return nil }
                courante = suivante
                continue
            }
            guard (200..<300).contains(http.statusCode) else { return nil }
            // Un serveur qui répond sa page d'accueil à toute adresse inconnue n'a pas cette image : elle se cherche sur le site.
            if http.mimeType?.lowercased() == "text/html" { return nil }
            return donnees
        }
        return nil
    }
    if propre.hasPrefix("//") { return await lireDepuis("https:" + propre) }
    if propre.hasPrefix("/") {
        let baseServeur = String(Configuration.serveur.reversed().drop(while: { $0 == "/" }).reversed())
        let baseSite = String(Configuration.adresseDuSite.reversed().drop(while: { $0 == "/" }).reversed())
        if !baseServeur.isEmpty, let lues = await lireDepuis(baseServeur + propre) { return lues }
        if !baseSite.isEmpty, baseSite != baseServeur { return await lireDepuis(baseSite + propre) }
        return nil
    }
    return await lireDepuis(propre)
}
// FIN_CHARGEMENT_IMAGE_HUMALIS
`;

const FICHIERS = String.raw`// Produit par Humalis : le choix d'un fichier.
import SwiftUI
import UniformTypeIdentifiers
#if os(iOS)
import PhotosUI

/** Une étiquette de la page donnée au PhotosPicker, qui la veut Sendable ; SwiftUI la lit sur le fil principal. */
private struct EtiquetteEnvoyableHumalis: View, @unchecked Sendable {
    let vue: AnyView
    var body: some View { vue }
}
#endif

struct FamilleFichier {
    let nom: String
    let mime: [String]
    /// « accepte ".cbz", ".cbr" » : reconnues au nom du fichier.
    var extensions: [String] = []
}

/** Un fichier choisi : ce que la page peut lire (nom, taille, type, apercu). */
struct FichierChoisi: Codable, Hashable, Sendable, AffichableHumalis {
    var nom: String = ""
    var taille: Double = 0
    var type: String = ""
    var apercu: String? = nil
    var mime: String = "application/octet-stream"
    var url: URL = URL(fileURLWithPath: "/")
    var enTexteHumalis: String { nom }
}

/** « en base64 de piece », « octets de piece » : le contenu d'un fichier choisi, 25 Mo au plus. */
func octetsDuFichierHumalis(_ fichier: FichierChoisi?) async throws -> OctetsHumalis {
    guard let url = fichier?.url else { throw ErreurHumalis.refus("Choisissez d'abord un fichier.") }
    // Hors du fil de l'écran : un gros fichier, ou un fichier encore dans le nuage, ne le fige pas.
    return try await Task.detached(priority: .userInitiated) {
        let taille = (try? FileManager.default.attributesOfItem(atPath: url.path)[.size] as? Int) ?? 0
        if taille > 25 * 1024 * 1024 { throw ErreurHumalis.refus("Ce fichier est trop gros : 25 Mo au plus.") }
        guard let donnees = try? Data(contentsOf: url) else { throw ErreurHumalis.refus("Le fichier n'a pas pu être lu.") }
        return OctetsHumalis(donnees)
    }.value
}

/** Le même, hors d'un « essayer » : la raison s'affiche, et l'événement s'arrête. */
@MainActor func octetsDuFichierOuDire(_ fichier: FichierChoisi?) async -> OctetsHumalis? {
    do { return try await octetsDuFichierHumalis(fichier) } catch {
        Messages.commun.afficher(raisonDe(error), .erreur)
        return nil
    }
}

private let motsDesFamilles = ["images": "image", "audio": "audio", "videos": "video", "pdf": "pdf", "documents": "document"]
private let refusDesFamilles = ["images": "une image", "audio": "un son", "videos": "une vidéo", "pdf": "un PDF", "documents": "un document"]

/** Un fichier déposé, copié à l'abri : celui du système disparaît dès qu'il est lu. Un dossier n'est pas un fichier. */
/** Un fichier déposé : sa copie, ou son nom et son poids quand il dépasse le maximum (il n'est alors jamais copié). */
enum FichierDeposeHumalis: Sendable { case copie(URL), tropGros(nom: String, taille: Double) }

@MainActor func fichierDeposeHumalis(_ depose: NSItemProvider, maximum: Double? = nil) async -> FichierDeposeHumalis? {
    await withCheckedContinuation { suite in
        _ = depose.loadFileRepresentation(forTypeIdentifier: UTType.data.identifier) { url, _ in
            // Un lien se suit d'abord : c'est le vrai fichier que l'on contrôle, son nom et son poids.
            guard let url = url?.resolvingSymlinksInPath(), (try? url.resourceValues(forKeys: [.isDirectoryKey]))?.isDirectory != true else { suite.resume(returning: nil); return }
            if let maximum, let poids = (try? url.resourceValues(forKeys: [.fileSizeKey]))?.fileSize, Double(poids) > maximum {
                suite.resume(returning: .tropGros(nom: url.lastPathComponent, taille: Double(poids))); return
            }
            let dossier = DossierDePassage.ouvert.appendingPathComponent(UUID().uuidString, isDirectory: true), copie = dossier.appendingPathComponent(url.lastPathComponent)
            do {
                try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true)
                try FileManager.default.copyItem(at: url, to: copie)
                suite.resume(returning: .copie(copie))
            } catch { suite.resume(returning: nil) }
        }
    }
}

struct ChoixFichierHumalis: View {
    let libelle: String
    var fichier: Binding<FichierChoisi?>? = nil
    var liste: Binding<[FichierChoisi]>? = nil
    let familles: [FamilleFichier]
    var maximum: Double? = nil
    var apercu = true
    /// Dans une page dessinée : le bouton tel que le CSS du site le dessine.
    var etiquette: AnyView? = nil
    var iconeSeule = false
    @State private var ouvert = false
    @State private var erreur = ""
    @Environment(\.isEnabled) private var actif
    #if os(iOS)
    @State private var photo: PhotosPickerItem? = nil

    /// Des images seules, une à la fois : la photothèque, comme les vraies applications de l'iPhone.
    private var photos: Bool { liste == nil && !familles.isEmpty && familles.allSatisfy { $0.nom == "images" } }

    /// La photo choisie, réduite à 2048 points au plus et écrite en JPEG : le serveur et le site la lisent.
    private func recevoirPhoto(_ item: PhotosPickerItem?) async {
        guard let item else { return }
        defer { photo = nil }
        poserPhoto(try? await item.loadTransferable(type: Data.self))
    }
    private func poserPhoto(_ donnees: Data?) {
        guard let donnees, let image = UIImage(data: donnees) else {
            erreur = "Cette photo n'a pas pu s'ouvrir. Réessayez."
            return
        }
        let cote = max(image.size.width, image.size.height)
        let reduite: UIImage
        if cote > 2048 {
            let r = 2048 / cote
            let format = UIGraphicsImageRendererFormat.default()
            format.scale = 1
            reduite = UIGraphicsImageRenderer(size: CGSize(width: image.size.width * r, height: image.size.height * r), format: format).image { _ in
                image.draw(in: CGRect(x: 0, y: 0, width: image.size.width * r, height: image.size.height * r))
            }
        } else { reduite = image }
        guard let jpeg = reduite.jpegData(compressionQuality: 0.85) else { erreur = "Cette photo n'a pas pu s'ouvrir. Réessayez."; return }
        let taille = Double(jpeg.count)
        if let maximum, taille > maximum {
            erreur = "Cette photo est trop grosse : \(ecrireTaille(taille)), le maximum est \(ecrireTaille(maximum))."
            return
        }
        let nom = "photo.jpg"
        let copie = DossierDePassage.ouvert.appendingPathComponent(UUID().uuidString + "-" + nom)
        guard (try? jpeg.write(to: copie)) != nil else { erreur = "Cette photo n'a pas pu s'ouvrir. Réessayez."; return }
        erreur = ""
        fichier?.wrappedValue = FichierChoisi(nom: nom, taille: taille, type: "image", apercu: apercu ? copie.absoluteString : nil, mime: "image/jpeg", url: copie)
    }
    #endif

    private var types: [UTType] {
        let lus = familles.flatMap(\.mime).compactMap { UTType(mimeType: $0) }
            + familles.flatMap(\.extensions).compactMap { UTType(filenameExtension: String($0.dropFirst())) }
        if lus.isEmpty { return [.data] }
        // Une extension que le système ne connaît pas (.cbz, .cbr) a un type « dynamique », que le sélecteur de
        // l'iPhone peut griser : il montre alors tous les fichiers, et « recevoir » refuse ceux d'une autre extension.
        #if os(iOS)
        if lus.contains(where: \.isDynamic) { return lus + [.data] }
        #endif
        return lus
    }

    /// « un fichier .cbz, .cbr ou .pdf » pour une famille d'extensions, « une image » pour les autres.
    private func refusDe(_ famille: FamilleFichier) -> String? {
        guard !famille.extensions.isEmpty else { return refusDesFamilles[famille.nom] }
        let liste = famille.extensions
        return "un fichier " + (liste.count == 1 ? liste[0] : liste.dropLast().joined(separator: ", ") + " ou " + liste.last!)
    }

    private func ecrireTaille(_ octets: Double) -> String { formaterTaille(octets, octets >= 1_048_576 ? "Mo" : "Ko") }

    /// Déposé sur le bouton depuis une autre application : les mêmes contrôles de type et de poids qu'un fichier choisi.
    private func deposer(_ deposes: [NSItemProvider]) -> Bool {
        guard actif, !deposes.isEmpty else { return false }
        let gardes = liste == nil ? Array(deposes.prefix(1)) : deposes
        Task {
            var urls: [URL] = [], refus: [String] = []
            // Une photo se réduit avant d'être gardée : son poids d'origine ne compte pas.
            #if os(iOS)
            let limite = photos ? nil : maximum
            #else
            let limite = maximum
            #endif
            for d in gardes {
                switch await fichierDeposeHumalis(d, maximum: limite) {
                case .copie(let url): urls.append(url)
                case .tropGros(let nom, let taille): refus.append(refusDuPoids(gardes.count == 1 ? "Ce fichier" : nom, taille, maximum ?? 0))
                case nil: break
                }
            }
            defer { for url in urls { try? FileManager.default.removeItem(at: url.deletingLastPathComponent()) } }
            #if os(iOS)
            if photos, let url = urls.first { poserPhoto(try? Data(contentsOf: url)); return }
            #endif
            recevoir(urls.isEmpty && refus.isEmpty ? .failure(CocoaError(.fileReadUnknown)) : .success(urls), refus, seul: gardes.count == 1)
        }
        return true
    }

    private func refusDuPoids(_ sujet: String, _ taille: Double, _ maximum: Double) -> String {
        "\(sujet) est trop gros : \(ecrireTaille(taille)), le maximum est \(ecrireTaille(maximum))."
    }

    private func recevoir(_ resultat: Result<[URL], Error>, _ dejaRefuses: [String] = [], seul: Bool? = nil) {
        guard case .success(let urls) = resultat else { erreur = "Vos fichiers n'ont pas pu s'ouvrir. Réessayez."; return }
        var gardes: [FichierChoisi] = []
        var refus = dejaRefuses
        for source in urls {
            let acces = source.startAccessingSecurityScopedResource()
            defer { if acces { source.stopAccessingSecurityScopedResource() } }
            let sujet = seul ?? (urls.count == 1) ? "Ce fichier" : source.lastPathComponent
            // Le poids d'abord : un fichier trop gros n'est pas copié.
            let trouvee = Double((try? source.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0)
            let copie = DossierDePassage.ouvert.appendingPathComponent(UUID().uuidString + "-" + source.lastPathComponent)
            let tropGros = maximum.map { trouvee > $0 } ?? false
            guard tropGros || (try? FileManager.default.copyItem(at: source, to: copie)) != nil else { refus.append("\(sujet) n'a pas pu être lu."); continue }
            let taille = tropGros ? trouvee : Double((try? copie.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0)
            if let maximum, taille > maximum {
                refus.append(refusDuPoids(sujet, taille, maximum))
                continue
            }
            let mime = UTType(filenameExtension: source.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            let suffixe = source.pathExtension.isEmpty ? "" : "." + source.pathExtension.lowercased()
            let famille = familles.first { $0.mime.contains(mime) || $0.mime.contains { m in m.hasSuffix("/*") && mime.hasPrefix(m.dropLast(1)) } || (!suffixe.isEmpty && $0.extensions.contains(suffixe)) }
            if !familles.isEmpty && famille == nil {
                refus.append("\(sujet) n'est pas \(familles.compactMap { refusDe($0) }.joined(separator: " ni ")).")
                continue
            }
            let visible = apercu && (mime.hasPrefix("image/") || mime.hasPrefix("audio/") || mime.hasPrefix("video/"))
            // Une famille d'extensions donne l'extension pour type (« cbz »).
            let type = famille.map { $0.extensions.isEmpty ? (motsDesFamilles[$0.nom] ?? "fichier") : String(suffixe.dropFirst()) } ?? (mime.hasPrefix("image/") ? "image" : "fichier")
            gardes.append(FichierChoisi(nom: source.lastPathComponent, taille: taille, type: type, apercu: visible ? copie.absoluteString : nil, mime: mime, url: copie))
        }
        erreur = refus.joined(separator: " ")
        fichier?.wrappedValue = gardes.first
        liste?.wrappedValue = gardes
    }

    private var noms: [String] {
        if let liste { return liste.wrappedValue.map(\.nom) }
        return fichier?.wrappedValue.map { [$0.nom] } ?? []
    }

    @ViewBuilder private var boutonFichiers: some View {
        if let etiquette { Button { ouvert = true } label: { etiquette }.buttonStyle(.plain) }
        else { Button(libelle) { ouvert = true }.buttonStyle(.bordered) }
    }

    @ViewBuilder private var bouton: some View {
        #if os(iOS)
        if photos {
            if let etiquette {
                // L'étiquette passe par une vue « envoyable » : le PhotosPicker veut une étiquette Sendable.
                let envoyable = EtiquetteEnvoyableHumalis(vue: etiquette)
                PhotosPicker(selection: $photo, matching: .images) { envoyable }.buttonStyle(.plain)
            }
            else { PhotosPicker(libelle, selection: $photo, matching: .images).buttonStyle(.bordered) }
        } else { boutonFichiers }
        #else
        boutonFichiers
        #endif
    }

    /// Une photo se voit dans son aperçu : son nom de fichier n'apprend rien.
    private var nomsVisibles: [String] {
        #if os(iOS)
        if photos { return [] }
        #endif
        // Un bouton à icône seule ne dit que son icône : la page montre elle-même le fichier choisi, comme sur le site.
        return iconeSeule ? [] : noms
    }

    var body: some View {
        VStack(alignment: etiquette == nil ? .leading : .center, spacing: 4) {
            bouton
            ForEach(nomsVisibles, id: \.self) { Text(verbatim: $0).font(.footnote) }
            if !erreur.isEmpty { Text(verbatim: erreur).foregroundStyle(Couleurs.rouge).font(.footnote) }
        }
        #if !os(watchOS) && !os(tvOS)
        .fileImporter(isPresented: $ouvert, allowedContentTypes: types, allowsMultipleSelection: liste != nil, onCompletion: { recevoir($0) })
        .onDrop(of: [.data], isTargeted: nil) { deposer($0) }
        #endif
        #if os(iOS)
        .onChange(of: photo) { _, item in Task { await recevoirPhoto(item) } }
        #endif
    }
}
`;

const QR = String.raw`// Produit par Humalis : le code QR, dessiné par le système.
import SwiftUI
import CoreImage.CIFilterBuiltins

struct QrHumalis: View {
    let texte: String
    var description: String? = nil

    private var image: CGImage? {
        let filtre = CIFilter.qrCodeGenerator()
        filtre.message = Data(texte.utf8)
        guard let sortie = filtre.outputImage else { return nil }
        return CIContext().createCGImage(sortie, from: sortie.extent)
    }

    var body: some View {
        Group {
            if let image {
                Image(decorative: image, scale: 1)
                    .interpolation(.none)
                    .resizable()
                    .frame(width: 180, height: 180)
                    .padding(12)
                    .background(.white, in: RoundedRectangle(cornerRadius: 8))
            }
        }
        .accessibilityElement()
        .accessibilityLabel(description ?? "Code QR")
    }
}
`;

const VIDEO = String.raw`// Produit par Humalis : une vidéo, avec les commandes du système ; elle ne démarre jamais toute seule.
import SwiftUI
import AVKit

struct VideoHumalis: View {
    let source: SourceMedia
    var description: String? = nil
    var transcription: String? = nil
    var boucle = false
    @State private var joueur: AVPlayer?
    @State private var fin: NSObjectProtocol?

    private var url: URL? {
        switch source {
        case .locale(let nom): return Bundle.main.url(forResource: nom, withExtension: nil)
        case .adresse(let texte): return source.fichierLocal ?? URL(string: texte)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            VideoPlayer(player: joueur)
                .aspectRatio(16 / 9, contentMode: .fit)
                .accessibilityLabel(description ?? "")
            if let transcription {
                DisclosureGroup("Lire la transcription") { Text(transcription) }
            }
        }
        .onAppear {
            guard joueur == nil, let url else { return }
            let j = AVPlayer(url: url)
            joueur = j
            if boucle {
                fin = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: j.currentItem, queue: .main) { _ in
                    j.seek(to: .zero)
                    j.play()
                }
            }
        }
        .onDisappear {
            joueur?.pause()
            if let fin { NotificationCenter.default.removeObserver(fin) }
        }
    }
}
`;

const AUDIO = String.raw`// Produit par Humalis : le lecteur de son.
import SwiftUI
import AVFoundation

@MainActor @Observable private final class LecteurSon {
    private var joueur: AVPlayer?
    private var fin: NSObjectProtocol?
    var joue = false

    func preparer(_ url: URL, boucle: Bool) {
        let element = AVPlayerItem(url: url)
        let joueur = AVPlayer(playerItem: element)
        self.joueur = joueur
        fin = NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: element, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated {
                guard let self else { return }
                self.joueur?.seek(to: .zero)
                if boucle { self.joueur?.play() } else { self.joue = false }
            }
        }
    }

    func basculer() {
        if joue { joueur?.pause() } else { joueur?.play() }
        joue.toggle()
    }

    func arreter() {
        joueur?.pause()
        joue = false
    }
}

struct LecteurHumalis: View {
    let source: SourceMedia
    var description: String? = nil
    var transcription: String? = nil
    var boucle = false
    @State private var lecteur = LecteurSon()
    @State private var transcriptionOuverte = false

    private var url: URL? {
        switch source {
        case .locale(let nom): return Bundle.main.url(forResource: nom, withExtension: nil)
        case .adresse(let adresse): return source.fichierLocal ?? URL(string: adresse)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Button { lecteur.basculer() } label: { Image(systemName: lecteur.joue ? "pause.fill" : "play.fill") }
                    .buttonStyle(.bordered)
                    .accessibilityLabel(lecteur.joue ? "Pause" : "Lecture")
                if let description { Text(verbatim: description) }
            }
            if let transcription {
                DisclosureGroup("Transcription", isExpanded: $transcriptionOuverte) { Text(verbatim: transcription).font(.footnote) }
            }
        }
        .onAppear { if let url { lecteur.preparer(url, boucle: boucle) } }
        .onDisappear { lecteur.arreter() }
    }
}
`;

const GRAPHIQUES = String.raw`// Produit par Humalis : les graphiques, avec Swift Charts.
import SwiftUI
import Charts

struct SerieHumalis {
    let nom: String
    let valeurs: [Double]
    var couleur: Color? = nil
}

enum GenreGraphique { case courbe, barres, camembert }

struct GraphiqueHumalis: View {
    let genre: GenreGraphique
    let titre: String
    let description: String
    let etiquettes: [String]
    let series: [SerieHumalis]
    var devise: DeviseHumalis? = nil
    var proportions: CGFloat? = nil
    /** « courbe douce et remplie » : arrondie sans dépasser les valeurs, avec un fond qui s'efface. */
    var adoucie = false

    private struct Point: Identifiable {
        let id: String
        let etiquette: String
        let serie: String
        let valeur: Double
    }

    private var points: [Point] {
        series.flatMap { serie in
            zip(etiquettes, serie.valeurs).enumerated().map { i, couple in
                Point(id: "\(serie.nom)-\(i)", etiquette: couple.0, serie: serie.nom, valeur: couple.1)
            }
        }
    }

    private var couleurs: [Color] { series.enumerated().map { i, s in s.couleur ?? [Couleurs.bleu, Couleurs.vert, Couleurs.orange, Couleurs.violet, Couleurs.rose][i % 5] } }

    private func ecrire(_ valeur: Double) -> String { devise.map { formaterArgent(valeur, $0) } ?? formaterNombre(valeur) }

    @ChartContentBuilder private func marques(_ point: Point) -> some ChartContent {
        switch genre {
        case .barres:
            BarMark(x: .value("Libellé", point.etiquette), y: .value(point.serie, point.valeur))
                .foregroundStyle(by: .value("Série", point.serie))
                .position(by: .value("Série", point.serie))
        case .courbe:
            if adoucie {
                let couleur = couleurs[series.firstIndex { $0.nom == point.serie } ?? 0]
                AreaMark(x: .value("Libellé", point.etiquette), yStart: .value(point.serie, 0), yEnd: .value(point.serie, point.valeur), series: .value("Série", point.serie))
                    .interpolationMethod(.monotone)
                    .foregroundStyle(LinearGradient(colors: [couleur.opacity(0.28), couleur.opacity(0)], startPoint: .top, endPoint: .bottom))
                LineMark(x: .value("Libellé", point.etiquette), y: .value(point.serie, point.valeur))
                    .interpolationMethod(.monotone)
                    .foregroundStyle(by: .value("Série", point.serie))
            } else {
                LineMark(x: .value("Libellé", point.etiquette), y: .value(point.serie, point.valeur))
                    .foregroundStyle(by: .value("Série", point.serie))
            }
            PointMark(x: .value("Libellé", point.etiquette), y: .value(point.serie, point.valeur))
                .foregroundStyle(by: .value("Série", point.serie))
        case .camembert:
            SectorMark(angle: .value(point.serie, point.valeur), innerRadius: .ratio(0.5), angularInset: 1)
                .foregroundStyle(by: .value("Libellé", point.etiquette))
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Chart(points) { marques($0) }
                .chartForegroundStyleScale(range: genre == .camembert ? [Couleurs.bleu, Couleurs.vert, Couleurs.orange, Couleurs.violet, Couleurs.rose, Couleurs.jaune, Couleurs.rouge, Couleurs.gris] : couleurs)
                // Des valeurs toutes entières n'ont pas de graduation à virgule.
                .chartYAxis { AxisMarks(values: .automatic(minimumStride: points.allSatisfy { $0.valeur == $0.valeur.rounded() } ? 1.0 : 0.0)) { valeur in
                    AxisGridLine()
                    AxisValueLabel { if let v = valeur.as(Double.self) { Text(verbatim: ecrire(v)) } }
                } }
                .aspectRatio(proportions ?? 16 / 9, contentMode: .fit)
                .accessibilityLabel("\(titre). \(description)")
            // Les mêmes chiffres en tableau, pour qui ne voit pas le dessin.
            DisclosureGroup("Voir les données") {
                Grid(alignment: .leading, horizontalSpacing: 16, verticalSpacing: 4) {
                    GridRow {
                        Text(verbatim: "")
                        ForEach(series, id: \.nom) { Text(verbatim: $0.nom).bold() }
                    }
                    ForEach(Array(etiquettes.enumerated()), id: \.offset) { i, etiquette in
                        GridRow {
                            Text(verbatim: etiquette)
                            ForEach(series, id: \.nom) { serie in Text(verbatim: i < serie.valeurs.count ? ecrire(serie.valeurs[i]) : "") }
                        }
                    }
                }
                .font(.footnote)
                .padding(.top, 4)
            }
        }
    }
}
`;

const CARTES = String.raw`// Produit par Humalis : les cartes, avec Plans d'Apple.
import SwiftUI
import MapKit

struct CarteHumalis<Lieux: MapContent>: View {
    let nom: String
    var latitude: Double? = nil
    var longitude: Double? = nil
    var zoom: Double? = nil
    @MapContentBuilder let lieux: () -> Lieux

    private var position: MapCameraPosition {
        guard let latitude, let longitude else { return .automatic }
        // Le zoom des cartes du web : chaque niveau divise par deux la distance couverte.
        let etendue = 360 / pow(2, zoom ?? 13)
        return .region(MKCoordinateRegion(center: CLLocationCoordinate2D(latitude: latitude, longitude: longitude), span: MKCoordinateSpan(latitudeDelta: etendue, longitudeDelta: etendue)))
    }

    var body: some View {
        Map(initialPosition: position) { lieux() }
            .frame(height: 320)
            .clipShape(RoundedRectangle(cornerRadius: 8))
            .accessibilityLabel(nom)
    }
}
`;

const POSITION = String.raw`// Produit par Humalis : la position de l'appareil, demandée une fois, quand la page en a besoin.
import CoreLocation

struct PositionHumalis {
    let latitude: Double
    let longitude: Double
    let precision: Double
}

@MainActor final class LecteurPosition: NSObject, CLLocationManagerDelegate {
    static let commun = LecteurPosition()
    private let gestionnaire = CLLocationManager()
    private var attente: CheckedContinuation<PositionHumalis?, Never>?
    private var delai: Task<Void, Never>?

    override init() {
        super.init()
        gestionnaire.delegate = self
    }

    func lire() async -> PositionHumalis? {
        // Une lecture à la fois : une deuxième demande attend la fin de la première.
        guard attente == nil else { return nil }
        return await withCheckedContinuation { suite in
            attente = suite
            delai = Task { [weak self] in
                try? await Task.sleep(for: .seconds(20))
                if !Task.isCancelled { self?.terminer(nil, "La position n'a pas pu être lue. Réessayez dehors ou près d'une fenêtre.") }
            }
            avancer()
        }
    }

    private func avancer() {
        switch gestionnaire.authorizationStatus {
        case .notDetermined: gestionnaire.requestWhenInUseAuthorization()
        case .denied, .restricted: terminer(nil, "L'accès à la position est refusé. Vous pouvez l'autoriser dans les réglages de l'appareil.")
        default: gestionnaire.requestLocation()
        }
    }

    private func terminer(_ position: PositionHumalis?, _ message: String? = nil) {
        guard let suite = attente else { return }
        attente = nil
        delai?.cancel()
        delai = nil
        if let message { Messages.commun.afficher(message, .erreur) }
        suite.resume(returning: position)
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in
            if self.attente != nil && self.gestionnaire.authorizationStatus != .notDetermined { self.avancer() }
        }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let lieu = locations.last else { return }
        let lue = PositionHumalis(latitude: lieu.coordinate.latitude, longitude: lieu.coordinate.longitude, precision: lieu.horizontalAccuracy)
        Task { @MainActor in self.terminer(lue) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.terminer(nil, "La position n'a pas pu être lue. Réessayez dans un instant.") }
    }
}

/** « position dans lieu ». */
@MainActor func lirePosition() async -> PositionHumalis? {
    await LecteurPosition.commun.lire()
}
`;

const APPAREIL = String.raw`// Produit par Humalis : l'appareil photo, le scanner, Face ID, la vibration et la signature.
import SwiftUI
import LocalAuthentication
import UniformTypeIdentifiers
#if os(iOS)
import VisionKit
#endif

/** « vibrer » : un petit retour au toucher ; rien sur un appareil qui ne sait pas le faire. */
@MainActor func vibrer() {
    #if os(iOS)
    UIImpactFeedbackGenerator(style: .medium).impactOccurred()
    #else
    NSHapticFeedbackManager.defaultPerformer.perform(.generic, performanceTime: .now)
    #endif
}

/** « verifier identite » : Face ID, Touch ID ou, à défaut, le code de l'appareil. */
@MainActor func verifierIdentite() async -> Bool {
    let contexte = LAContext()
    var probleme: NSError?
    guard contexte.canEvaluatePolicy(.deviceOwnerAuthentication, error: &probleme) else {
        // Sans code, l'application l'explique ; un autre refus (l'accès fermé après trop d'essais) se dit en message.
        if await VerrouillageHumalis.proposer(VerrouillageHumalis.pourIdentite) { Messages.commun.afficher("Cet appareil ne peut pas vérifier votre identité.", .avertissement) }
        return false
    }
    return (try? await contexte.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Confirmez que c'est bien vous.")) ?? false
}

/** Une photo prise ou choisie, rangée comme un fichier choisi. */
private func fichierPhoto(_ donnees: Data) -> FichierChoisi? {
    let url = DossierDePassage.ouvert.appendingPathComponent("photo-\(UUID().uuidString).jpg")
    guard (try? donnees.write(to: url)) != nil else { return nil }
    return FichierChoisi(nom: url.lastPathComponent, taille: Double(donnees.count), type: "image", apercu: url.absoluteString, mime: "image/jpeg", url: url)
}

#if os(iOS)
/** Présente un écran du système au-dessus de tout ce qui est ouvert. */
@MainActor private func presenter(_ ecran: UIViewController) {
    #if !HUMALIS_SANS_FENETRE
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first
    guard var haut = scene?.keyWindow?.rootViewController else { return }
    while let suivante = haut.presentedViewController { haut = suivante }
    haut.present(ecran, animated: true)
    #endif
}

/** Garde le délégué en vie pendant que l'écran du système est ouvert. */
@MainActor private var delegueOuvert: AnyObject?

private final class DeleguePhoto: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
    let fin: (Data?) -> Void
    init(fin: @escaping (Data?) -> Void) { self.fin = fin }

    func imagePickerController(_ ecran: UIImagePickerController, didFinishPickingMediaWithInfo infos: [UIImagePickerController.InfoKey: Any]) {
        ecran.dismiss(animated: true)
        fin((infos[.originalImage] as? UIImage)?.jpegData(compressionQuality: 0.85))
    }

    func imagePickerControllerDidCancel(_ ecran: UIImagePickerController) {
        ecran.dismiss(animated: true)
        fin(nil)
    }
}

@MainActor private final class DelegueScanner: NSObject, DataScannerViewControllerDelegate {
    let fin: (String?) -> Void
    private var fini = false
    init(fin: @escaping (String?) -> Void) { self.fin = fin }

    private func terminer(_ valeur: String?, _ ecran: UIViewController) {
        guard !fini else { return }
        fini = true
        ecran.dismiss(animated: true)
        fin(valeur)
    }

    func dataScanner(_ ecran: DataScannerViewController, didAdd elements: [RecognizedItem], allItems: [RecognizedItem]) {
        for element in elements {
            if case .barcode(let code) = element, let valeur = code.payloadStringValue { terminer(valeur, ecran); return }
        }
    }

    @objc func annuler(_ bouton: UIBarButtonItem) {
        if let ecran = bouton.target as? UIViewController { terminer(nil, ecran) }
    }
}
#endif

/** « photo dans image » : l'appareil photo ; sans appareil photo, le choix d'une image. */
@MainActor func prendrePhoto() async -> FichierChoisi? {
    #if os(iOS)
    let donnees: Data? = await withCheckedContinuation { suite in
        let ecran = UIImagePickerController()
        ecran.sourceType = UIImagePickerController.isSourceTypeAvailable(.camera) ? .camera : .photoLibrary
        let delegue = DeleguePhoto { valeur in
            delegueOuvert = nil
            suite.resume(returning: valeur)
        }
        delegueOuvert = delegue
        ecran.delegate = delegue
        presenter(ecran)
    }
    return donnees.flatMap(fichierPhoto)
    #else
    let panneau = NSOpenPanel()
    panneau.allowedContentTypes = [.image]
    panneau.allowsMultipleSelection = false
    guard panneau.runModal() == .OK, let url = panneau.url, let donnees = try? Data(contentsOf: url) else { return nil }
    return fichierPhoto(donnees)
    #endif
}

/** « scanner code dans valeur » : un code QR ou un code-barres, avec l'appareil photo. */
@MainActor func scannerCode() async -> String? {
    #if os(iOS)
    guard DataScannerViewController.isSupported, DataScannerViewController.isAvailable else {
        Messages.commun.afficher("Cet appareil ne peut pas scanner de code.", .avertissement)
        return nil
    }
    return await withCheckedContinuation { suite in
        let scanner = DataScannerViewController(recognizedDataTypes: [.barcode()], isHighlightingEnabled: true)
        let delegue = DelegueScanner { valeur in
            delegueOuvert = nil
            suite.resume(returning: valeur)
        }
        delegueOuvert = delegue
        scanner.delegate = delegue
        scanner.navigationItem.leftBarButtonItem = UIBarButtonItem(title: "Annuler", primaryAction: UIAction { [weak scanner, weak delegue] _ in
            guard let scanner, let delegue else { return }
            scanner.dismiss(animated: true)
            delegue.fin(nil)
        })
        let cadre = UINavigationController(rootViewController: scanner)
        cadre.modalPresentationStyle = .fullScreen
        presenter(cadre)
        try? scanner.startScanning()
    }
    #else
    Messages.commun.afficher("Le scan d'un code n'est pas disponible sur Mac.", .avertissement)
    return nil
    #endif
}

/** « signature dans trace » : la personne signe, la variable reçoit l'image en texte (PNG). */
struct SignatureHumalis: View {
    @Binding var trace: String
    @State private var traits: [[CGPoint]] = []
    @State private var courant: [CGPoint] = []

    private func dessin(_ tous: [[CGPoint]], largeur: CGFloat) -> some View {
        Canvas { contexte, _ in
            var chemin = Path()
            for trait in tous {
                guard let premier = trait.first else { continue }
                chemin.move(to: premier)
                trait.dropFirst().forEach { chemin.addLine(to: $0) }
            }
            contexte.stroke(chemin, with: .color(.black), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
        }
        .frame(width: largeur, height: 180)
        .background(Color.white)
    }

    @MainActor private func exporter(largeur: CGFloat) {
        let rendu = ImageRenderer(content: dessin(traits, largeur: largeur))
        rendu.scale = 2
        guard let image = rendu.cgImage else { return }
        #if os(macOS)
        let donnees = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])
        #else
        let donnees = UIImage(cgImage: image).pngData()
        #endif
        if let donnees { trace = "data:image/png;base64," + donnees.base64EncodedString() }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            GeometryReader { cadre in
                dessin(traits + [courant], largeur: cadre.size.width)
                    .gesture(DragGesture(minimumDistance: 0).onChanged { courant.append($0.location) }.onEnded { _ in
                        traits.append(courant)
                        courant = []
                        exporter(largeur: cadre.size.width)
                    })
            }
            .frame(height: 180)
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(.secondary.opacity(0.5)))
            .accessibilityElement()
            .accessibilityLabel("Zone de signature")
            .accessibilityIdentifier("zone_signature")
            Button("Effacer la signature") {
                traits = []
                trace = ""
            }
            .buttonStyle(.bordered)
        }
    }
}
`;

const VUE_WEB = String.raw`// Produit par Humalis : la page d'un autre site, dans l'application (WebKit).
// Aucun script n'est ajouté à la page et rien de ce qu'on y écrit n'est lu. La session du site (cookies,
// stockage) vit dans le magasin par défaut du système : elle est gardée d'une ouverture à l'autre.
import SwiftUI
#if os(iOS) || os(macOS)
import WebKit
#endif

/** Seule une adresse https:// s'ouvre dans une vue web. */
func adresseSureHumalis(_ texte: String) -> URL? {
    guard let url = URL(string: texte.trimmingCharacters(in: .whitespacesAndNewlines)),
          url.scheme?.lowercased() == "https", url.host != nil else { return nil }
    return url
}

struct VueWebHumalis: View {
    let adresse: String
    let description: String
    /** « quand la vue web "…" change d'adresse » : la nouvelle adresse, après chaque page ouverte. */
    var quandAdresseChange: ((String) -> Void)? = nil

    var body: some View {
        Group {
            #if os(iOS) || os(macOS)
            if let url = adresseSureHumalis(adresse) {
                CadreWebHumalis(url: url, quandAdresseChange: quandAdresseChange)
            } else {
                Text(verbatim: "Cette adresse ne peut pas s’ouvrir.").foregroundStyle(.secondary)
            }
            #else
            if let url = adresseSureHumalis(adresse) { Link("Ouvrir le site", destination: url) }
            #endif
        }
        .frame(maxWidth: .infinity, minHeight: 320)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(description)
    }
}

#if os(iOS) || os(macOS)
/** Suit les pages ouvertes : après chaque navigation, et quand la page change son adresse sans se recharger. */
@MainActor
final class SuiviVueWebHumalis: NSObject, WKNavigationDelegate {
    var quandAdresseChange: ((String) -> Void)?
    var adresseChargee: URL?
    private var derniere: String?
    private var observation: NSKeyValueObservation?

    func suivre(_ vue: WKWebView) {
        observation = vue.observe(\.url, options: [.new]) { [weak self] vue, _ in
            // L'adresse d'une vue web change sur le fil principal.
            MainActor.assumeIsolated { self?.signaler(vue.url) }
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        if navigationAction.targetFrame?.isMainFrame == true {
            let schema = navigationAction.request.url?.scheme?.lowercased() ?? ""
            guard schema == "https" || schema == "about" else { decisionHandler(.cancel); return }
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        signaler(webView.url)
    }

    private func signaler(_ url: URL?) {
        guard let texte = url?.absoluteString, texte != derniere, texte != "about:blank" else { return }
        derniere = texte
        quandAdresseChange?(texte)
    }
}

@MainActor
private func nouvelleVueWebHumalis(_ suivi: SuiviVueWebHumalis) -> WKWebView {
    let configuration = WKWebViewConfiguration()
    // Le magasin par défaut garde la session sur l'appareil, comme un navigateur.
    configuration.websiteDataStore = .default()
    let vue = WKWebView(frame: .zero, configuration: configuration)
    vue.navigationDelegate = suivi
    vue.allowsBackForwardNavigationGestures = true
    suivi.suivre(vue)
    return vue
}

@MainActor
private func chargerHumalis(_ vue: WKWebView, _ url: URL, _ suivi: SuiviVueWebHumalis) {
    guard suivi.adresseChargee != url else { return }
    suivi.adresseChargee = url
    vue.load(URLRequest(url: url))
}

#if os(iOS)
private struct CadreWebHumalis: UIViewRepresentable {
    let url: URL
    var quandAdresseChange: ((String) -> Void)?
    func makeCoordinator() -> SuiviVueWebHumalis { SuiviVueWebHumalis() }
    func makeUIView(context: Context) -> WKWebView { nouvelleVueWebHumalis(context.coordinator) }
    func updateUIView(_ vue: WKWebView, context: Context) {
        context.coordinator.quandAdresseChange = quandAdresseChange
        chargerHumalis(vue, url, context.coordinator)
    }
}
#else
private struct CadreWebHumalis: NSViewRepresentable {
    let url: URL
    var quandAdresseChange: ((String) -> Void)?
    func makeCoordinator() -> SuiviVueWebHumalis { SuiviVueWebHumalis() }
    func makeNSView(context: Context) -> WKWebView { nouvelleVueWebHumalis(context.coordinator) }
    func updateNSView(_ vue: WKWebView, context: Context) {
        context.coordinator.quandAdresseChange = quandAdresseChange
        chargerHumalis(vue, url, context.coordinator)
    }
}
#endif
#endif

/** Le document avec sa politique en tête (après « <!doctype … » s'il y en a un) : rien ne se charge ni ne part. */
func documentIsoleHumalis(_ html: String, scripts: Bool) -> String {
    let politique = "<meta http-equiv=\"Content-Security-Policy\" content=\"" + (scripts ? "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'" : "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'") + "\">"
    if let debut = html.range(of: #"^\s*<!doctype[^>]*>"#, options: [.regularExpression, .caseInsensitive]) {
        return String(html[debut]) + politique + String(html[debut.upperBound...])
    }
    return politique + html
}

/**
 * « vue document modele » : un document écrit par le programme. Ni réseau (la politique en tête du document), ni
 * stockage gardé, ni navigation ; ses scripts seulement « avec scripts ».
 */
struct VueDocumentHumalis: View {
    let contenu: String
    let description: String
    var scripts = false

    var body: some View {
        Group {
            #if os(iOS) || os(macOS)
            CadreDocumentHumalis(document: documentIsoleHumalis(contenu, scripts: scripts), scripts: scripts)
            #else
            Text(verbatim: description).foregroundStyle(.secondary)
            #endif
        }
        .frame(maxWidth: .infinity, minHeight: 320)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(description)
    }
}

#if os(iOS) || os(macOS)
/** Seul le document lui-même se charge (about:blank) : un lien ou un script ne mène nulle part ailleurs. */
@MainActor
final class GardeDocumentHumalis: NSObject, WKNavigationDelegate {
    var charge: String?
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        let adresse = navigationAction.request.url?.absoluteString ?? "about:blank"
        return adresse == "about:blank" ? .allow : .cancel
    }
}

@MainActor
private func nouvelleVueDocumentHumalis(_ garde: GardeDocumentHumalis, scripts: Bool) -> WKWebView {
    let configuration = WKWebViewConfiguration()
    configuration.websiteDataStore = .nonPersistent()
    let preferences = WKWebpagePreferences()
    preferences.allowsContentJavaScript = scripts
    configuration.defaultWebpagePreferences = preferences
    let vue = WKWebView(frame: .zero, configuration: configuration)
    vue.navigationDelegate = garde
    return vue
}

@MainActor
private func chargerDocumentHumalis(_ vue: WKWebView, _ document: String, _ garde: GardeDocumentHumalis) {
    guard garde.charge != document else { return }
    garde.charge = document
    vue.loadHTMLString(document, baseURL: nil)
}

#if os(iOS)
private struct CadreDocumentHumalis: UIViewRepresentable {
    let document: String
    let scripts: Bool
    func makeCoordinator() -> GardeDocumentHumalis { GardeDocumentHumalis() }
    func makeUIView(context: Context) -> WKWebView { nouvelleVueDocumentHumalis(context.coordinator, scripts: scripts) }
    func updateUIView(_ vue: WKWebView, context: Context) { chargerDocumentHumalis(vue, document, context.coordinator) }
}
#else
private struct CadreDocumentHumalis: NSViewRepresentable {
    let document: String
    let scripts: Bool
    func makeCoordinator() -> GardeDocumentHumalis { GardeDocumentHumalis() }
    func makeNSView(context: Context) -> WKWebView { nouvelleVueDocumentHumalis(context.coordinator, scripts: scripts) }
    func updateNSView(_ vue: WKWebView, context: Context) { chargerDocumentHumalis(vue, document, context.coordinator) }
}
#endif
#endif
`;

/** Un bloc ou une ligne qui glisse, et les boutons qu'il contient. */
const GLISSEMENT = String.raw`// Produit par Humalis : le glissement en cours.
import Foundation

/**
 * Vrai pendant qu'un bloc glisse sous le doigt : SwiftUI laisse le bouton d'où part le geste répondre aussi. Les boutons de
 * l'application demandent « libre » avant de répondre.
 */
@MainActor enum GlissementHumalis {
    private static var enCours = false
    private static var fini = Date.distantPast
    /** Un court instant après la fin du geste : le même lever du doigt ne compte pas. */
    static var libre: Bool { !enCours && Date().timeIntervalSince(fini) > 0.15 }
    static func commencer() { enCours = true }
    static func finir() { if enCours { enCours = false; fini = Date() } }
}
`;

/** Les gestes : glisser sur un bloc, zoomer sur une image (« glisse vers la gauche sur "x" », « image … et zoom »). */
const GESTES = String.raw`// Produit par Humalis : glisser sur un bloc, zoomer sur une image.
import SwiftUI

/** Les images agrandies en ce moment : tant qu'il y en a une, glisser la déplace au lieu de tourner la page. */
@MainActor enum EtatZoomHumalis {
    static var agrandies = 0
}

/** « glisse vers la gauche sur "x" » : un geste d'au moins 50 points, plus long dans son sens que dans l'autre. */
struct GesteHumalis: ViewModifier {
    let gauche: (() -> Void)?
    let droite: (() -> Void)?
    let haut: (() -> Void)?
    let bas: (() -> Void)?
    @GestureState private var tenu = false

    /** Le geste qui répond à ce trajet, s'il est assez long. */
    private func attendu(_ t: CGSize) -> (() -> Void)? {
        guard EtatZoomHumalis.agrandies == 0, max(abs(t.width), abs(t.height)) >= 50 else { return nil }
        return abs(t.width) > abs(t.height) ? (t.width < 0 ? gauche : droite) : (t.height < 0 ? haut : bas)
    }

    func body(content: Content) -> some View {
        content
            .contentShape(Rectangle())
            .simultaneousGesture(DragGesture(minimumDistance: 20).updating($tenu) { _, t, _ in t = true }.onChanged { v in
                // Le geste est parti : le bouton d'où il part ne doit pas répondre en plus.
                if attendu(v.translation) != nil { GlissementHumalis.commencer() }
            }.onEnded { v in attendu(v.translation)?() })
            .onChange(of: tenu) { if !tenu { GlissementHumalis.finir() } }
            .onDisappear { GlissementHumalis.finir() }
    }
}

/** « zoom » : pincer, ou toucher deux fois ; de 1 à 4 fois. Agrandie, l'image se déplace au doigt ; elle revient quand sa source change. */
struct ZoomHumalis: ViewModifier {
    let source: String
    @State private var echelle: CGFloat = 1
    @State private var depart: CGFloat = 1
    @State private var decalage: CGSize = .zero
    @State private var prise: CGSize = .zero
    @Environment(\.accessibilityReduceMotion) private var reduire

    private func regler(_ niveau: CGFloat) {
        let avant = echelle > 1
        echelle = min(4, max(1, niveau))
        if echelle == 1 { decalage = .zero; prise = .zero }
        let apres = echelle > 1
        if avant != apres { EtatZoomHumalis.agrandies += apres ? 1 : -1 }
    }

    func body(content: Content) -> some View {
        content
            .scaleEffect(echelle)
            .offset(decalage)
            .gesture(MagnifyGesture()
                .onChanged { valeur in regler(depart * valeur.magnification) }
                .onEnded { _ in depart = echelle })
            .simultaneousGesture(DragGesture(minimumDistance: 0)
                .onChanged { valeur in
                    guard echelle > 1 else { return }
                    decalage = CGSize(width: prise.width + valeur.translation.width, height: prise.height + valeur.translation.height)
                }
                .onEnded { _ in prise = decalage }, including: echelle > 1 ? .all : .subviews)
            .onTapGesture(count: 2) {
                withAnimation(reduire ? nil : .easeOut(duration: 0.2)) { regler(echelle > 1 ? 1 : 2) }
                depart = echelle
            }
            .onChange(of: source) {
                regler(1)
                depart = 1
            }
            .onDisappear { regler(1) }
    }
}

extension View {
    func gesteHumalis(gauche: (() -> Void)? = nil, droite: (() -> Void)? = nil, haut: (() -> Void)? = nil, bas: (() -> Void)? = nil) -> some View {
        modifier(GesteHumalis(gauche: gauche, droite: droite, haut: haut, bas: bas))
    }
    func zoomHumalis(_ source: String) -> some View {
        modifier(ZoomHumalis(source: source))
    }
}
`;

/** Les fichiers d'aide dont les pages ont besoin, d'après leur code. */
export function fichiersElements(code: string, avecMesures = false, avecFines = false, avecRefraction = false): Map<string, string> {
  const emploie = (motif: RegExp) => motif.test(code);
  const fichiers = new Map<string, string>();
  fichiers.set('Humalis/Blocs.swift', BLOCS);
  if (emploie(/\b(suiviHumalis|ChampHumalis|MotDePasseHumalis|TexteLongHumalis|ChoixHumalis|ChoixDessineHumalis|ListeHumalis|ChampDateHumalis|estVideHumalis|SaisieDessineeHumalis|CaseDessineeHumalis|ListeDessineeHumalis|DateDessineeHumalis)\b/)) fichiers.set('Humalis/Champs.swift', CHAMPS);
  if (emploie(/\b(BadgeHumalis|AvatarHumalis|ProgressionHumalis|ChargementHumalis|EtoilesHumalis|CompteurHumalis)\b/)) fichiers.set('Humalis/Widgets.swift', WIDGETS);
  if (emploie(/\b(AnimeHumalis|EffetSurvolHumalis)\b/)) fichiers.set('Humalis/Mouvement.swift', MOUVEMENT);
  if (emploie(/\b(ImageHumalis|BadgeHumalis|AvatarHumalis|ProgressionHumalis|ChargementHumalis|EtoilesHumalis|CompteurHumalis|LecteurHumalis|VideoHumalis|SceneHumalis|Scene3dHumalis|JeuHumalis)\b/)) fichiers.set('Humalis/Images.swift', IMAGES);
  // Les jeux : scènes, « a chaque image », clavier, manettes, doigt et sons (jeux.ts).
  // Le rendu réaliste : seulement si une scène a « rendu realiste » (ses réglages sont dans la page).
  const avecRealiste = emploie(/\bReglagesRealisteHumalis\(/);
  // Le rendu réaliste : lumière indirecte, eau, rayons du soleil, lieux de reflets (la ligne « Effets » des mesures).
  const avecR3 = emploie(/\bindirecte: "|genre: "eau"|rayons: true|lieux: true/);
  if (emploie(/\b(SceneHumalis|Scene3dHumalis|JeuHumalis|boucleDeJeu)\b/)) {
    fichiers.set('Humalis/Jeux.swift', filtrerMesures(JEUX_SWIFT, avecMesures));
    if (avecMesures) fichiers.set('Humalis/Mesures.swift', filtrerEffetsMesures(MESURES_SWIFT, avecRealiste, avecR3));
  }
  // La 3D : Metal (jeux3d.ts).
  if (emploie(/\b(Scene3dHumalis|Camera3dHumalis)\b/)) {
    // La lumière indirecte : seulement si une scène a « lumiere indirecte » (son .hlum est dans la page).
    // Le vent et les sources gardées des pipelines (matières fines ou vent) : filtrés en dernier.
    const avecFines3d = avecFines || emploie(/\b(vernis|velours|translucidite|refraction): /);
    const avecVent = emploie(/\bvent: SIMD3<Float>\(/);
    const avecSequence = emploie(/\bSequence3dHumalis\b/);
    const avecStudio = emploie(/genre: "(projecteur|panneau)"/);
    let swift3d = filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerAccroche(filtrerRealiste(filtrerMesures(JEUX3D_SWIFT, avecMesures), avecRealiste), 'indirecte', emploie(/\bindirecte: "/)), 'suitsoleil', emploie(/\bsuitSoleil: true/)), 'eau', emploie(/genre: "eau"|rayons: true/) || avecRefraction || emploie(/\brefraction: /)), 'rayons', emploie(/rayons: true/)), 'reflets', emploie(/lieux: true/)), 'r3mesures', avecMesures && avecR3), 'fines', avecFines3d), 'vent', avecVent), 'sources', avecFines3d || avecVent), 'cinema', avecSequence || emploie(/\bfocale: |\bouverture: /)), 'sequence', avecSequence), 'studio', avecStudio);
    if (avecStudio) swift3d = swift3d.replaceAll('try appareil.makeLibrary(source: ', 'try bibStudioMsl(appareil, source: ');
    fichiers.set('Humalis/Jeux3D.swift', swift3d);
    if (avecSequence) fichiers.set('Humalis/Sequence3D.swift', SEQUENCE_SWIFT);
    if (avecRealiste) fichiers.set('Humalis/Realiste.swift', realisteSwift(avecMesures, emploie(/lieux: true/)));
    // Les chemins : la scène charge les cartes navigables, les pages y cherchent leurs chemins.
    fichiers.set('Humalis/Navigation3D.swift', NAVIGATION_SWIFT);
  }
  // La carte graphique : Metal, en précision simple (gpu.ts).
  if (emploie(/\bCarteGraphiqueHumalis\./)) fichiers.set('Humalis/CarteGraphique.swift', CARTE_SWIFT);
  if (emploie(/\b(ChoixFichierHumalis|FichierChoisi|televerser)\b/)) fichiers.set('Humalis/Fichiers.swift', FICHIERS);
  if (emploie(/\.collerFichiersHumalis /)) {
    fichiers.set('Humalis/Collage.swift', COLLAGE_SWIFT);
    fichiers.set('Humalis/Fichiers.swift', FICHIERS);
  }
  if (emploie(/\b(prendrePhoto|scannerCode|verifierIdentite|vibrer|SignatureHumalis)\(/)) {
    fichiers.set('Humalis/Appareil.swift', APPAREIL);
    fichiers.set('Humalis/Verrouillage.swift', VERROUILLAGE_SWIFT);
    fichiers.set('Humalis/Fichiers.swift', FICHIERS);
  }
  if (emploie(/\bnombreSurIcone\(/)) fichiers.set('Humalis/NombreIcone.swift', NOMBRE_ICONE_SWIFT);
  if (emploieCaptures(code)) {
    fichiers.set('Humalis/Captures.swift', CAPTURES);
    fichiers.set('Humalis/Fichiers.swift', FICHIERS);
  }
  // « enregistrer audio dans note sans fenetre ».
  if (emploie(/\bEnregistrementHumalis\b/)) {
    fichiers.set('Humalis/Enregistrement.swift', ENREGISTREMENT_SWIFT);
    fichiers.set('Humalis/Fichiers.swift', FICHIERS);
  }
  if (emploie(/\blirePosition\(/)) fichiers.set('Humalis/Position.swift', POSITION);
  if (emploie(/\bQrHumalis\b/)) fichiers.set('Humalis/Qr.swift', QR);
  if (emploie(/\bLecteurHumalis\b/)) fichiers.set('Humalis/Audio.swift', AUDIO);
  if (emploie(/\bVideoHumalis\b/)) fichiers.set('Humalis/Video.swift', VIDEO);
  if (emploie(/\b(VueWebHumalis|VueDocumentHumalis)\b/)) fichiers.set('Humalis/VueWeb.swift', VUE_WEB);
  if (emploie(/\bGraphique(Dessine)?Humalis\b/)) fichiers.set('Humalis/Graphiques.swift', GRAPHIQUES);
  if (emploie(/\bGraphiqueDessineHumalis\b/)) fichiers.set('Humalis/GraphiquesDessines.swift', GRAPHIQUE_DESSINE_SWIFT);
  if (emploie(/\bCarteHumalis\b/)) fichiers.set('Humalis/Cartes.swift', CARTES);
  if (emploie(/\.(gesteHumalis|zoomHumalis)\(/)) fichiers.set('Humalis/Gestes.swift', GESTES);
  if (emploie(/\.(gesteHumalis|zoomHumalis)\(|\bGlissementHumalis\b/)) fichiers.set('Humalis/Glissement.swift', GLISSEMENT);
  return fichiers;
}
