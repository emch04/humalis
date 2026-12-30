export const RADIOS_SWIFT = String.raw`
struct ChoixDessineHumalis: View {
    let legende, etiquette, radio, coche: StyleHumalis
    let libelle: String
    let valeurs: [String]
    var etiquettes: [String]? = nil
    @Binding var choisi: String
    var obligatoire = false
    @FocusState private var actif: String?

    private func changer(_ touche: KeyPress) -> KeyPress.Result {
        guard let i = valeurs.firstIndex(of: actif ?? choisi), !valeurs.isEmpty else { return .ignored }
        let avant = touche.key == .leftArrow || touche.key == .upArrow
        choisi = valeurs[(i + (avant ? -1 : 1) + valeurs.count) % valeurs.count]
        actif = choisi
        return .handled
    }
    var body: some View {
        Text(verbatim: libelle + (obligatoire ? " *" : "")).modifier(StyleTexteHumalis(legende)).itemHumalis(legende)
        ForEach(valeurs, id: \.self) { valeur in
            let selection = choisi == valeur
            let style = selection ? coche : radio
            let mot = texteDuChoixHumalis(valeur, valeurs, etiquettes)
            Button { choisi = valeur } label: {
                BoiteHumalis(etiquette) {
                    Image(systemName: selection ? "largecircle.fill.circle" : "circle")
                        .foregroundStyle(style.aa?.couleurHumalis ?? Color.accentColor)
                        .accessibilityHidden(true).itemHumalis(style)
                    Text(verbatim: mot).modifier(StyleTexteHumalis(etiquette))
                }
            }
            .buttonStyle(BoutonDessineHumalis()).itemHumalis(etiquette)
            .focused($actif, equals: valeur)
            .onKeyPress(keys: [.leftArrow, .rightArrow, .upArrow, .downArrow], action: changer)
            .accessibilityLabel(Text(verbatim: libelle + ", " + mot))
            .accessibilityAddTraits(selection ? .isSelected : [])
        }
    }
}
`;
