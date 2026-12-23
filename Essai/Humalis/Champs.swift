// Produit par Humalis : les champs d'un formulaire.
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
