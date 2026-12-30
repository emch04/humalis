export const FOCUS_SWIFT = String.raw`
private struct FocusInterieur: PreferenceKey {
    static let defaultValue = false
    static func reduce(value: inout Bool, nextValue: () -> Bool) { value = value || nextValue() }
}
private struct SuiviDuFocus: ViewModifier {
    @FocusState private var actif: Bool
    func body(content: Content) -> some View {
        content.focused($actif).preference(key: FocusInterieur.self, value: actif)
    }
}
`;
export const ETAT_FOCUS = String.raw`
    var saisie = false
    var groupe = false
    init(saisie: Bool = false, groupe: Bool = false, @ViewBuilder contenu: @escaping (EtatDeVueHumalis) -> Contenu) {
        self.saisie = saisie
        self.groupe = groupe
        self.contenu = contenu
    }
    @State private var dedans = false
    @State private var clavier = false
    @GestureState private var doigt = false
    private var visible: Bool { focus && (saisie || clavier) }
`;
export const SUIVI_FOCUS = String.raw`
            .onPreferenceChange(FocusInterieur.self) { valeur in Task { @MainActor in dedans = valeur } }
            .simultaneousGesture(DragGesture(minimumDistance: 0).updating($doigt) { _, etat, _ in etat = true })
            .onChange(of: focus) { _, pris in
                #if os(macOS)
                clavier = pris && NSApp.currentEvent?.type == .keyDown
                #else
                clavier = pris && !doigt
                #endif
            }
`;
export const ANNEAU_SWIFT = String.raw`
            .overlay {
                if let a = s.anneau {
                    let epaisseur = CGFloat(a[0]) * z
                    let couleur = Color(.sRGB, red: a[2], green: a[3], blue: a[4], opacity: a[5])
                    forme.stroke(couleur, lineWidth: epaisseur)
                        .padding(-CGFloat(a[1]) * z - epaisseur / 2)
                        .allowsHitTesting(false).accessibilityHidden(true)
                }
            }`;
