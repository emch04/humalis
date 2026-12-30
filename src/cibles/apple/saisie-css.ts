export const HAUTEUR_SWIFT = String.raw`
    @State private var hauteurChoisie: CGFloat?
    @State private var hauteurInitiale: CGFloat?
    private var hauteur: CGFloat {
        let ligne = hauteurLigneHumalis(s, lettres)
        guard s.vertical == true else { return ligne * CGFloat(lignes) }
        let minimum = max(ligne, (s.hm?.p ?? 0) * z)
        let maximum = max(minimum, (s.hM?.p ?? 10000) * z)
        return min(maximum, max(minimum, hauteurChoisie ?? ligne * CGFloat(lignes)))
    }
    @ViewBuilder private var poignee: some View {
        if s.vertical == true {
            Image(systemName: "arrow.up.and.down").font(.caption)
                .frame(width: 26, height: 26).contentShape(Rectangle())
                .gesture(DragGesture(coordinateSpace: .global).onChanged { d in
                    if hauteurInitiale == nil { hauteurInitiale = hauteur }
                    hauteurChoisie = (hauteurInitiale ?? hauteur) + d.translation.height
                }.onEnded { _ in hauteurChoisie = hauteur; hauteurInitiale = nil })
                .accessibilityLabel("Hauteur du champ")
                .accessibilityAdjustableAction { sens in hauteurChoisie = hauteur + (sens == .increment ? 1 : -1) * hauteurLigneHumalis(s, lettres) }
        }
    }
`;
export const SELECTION_SWIFT = String.raw`
private struct SelectionDuChamp: ViewModifier {
    let s: StyleHumalis
    let actif: Bool
    #if os(macOS)
    @State private var anciennes: [NSAttributedString.Key: Any]?
    @State private var editeur: NSTextView?
    private func appliquer(_ pris: Bool) {
        if !pris {
            if let anciennes { editeur?.selectedTextAttributes = anciennes }
            anciennes = nil
            editeur = nil
            return
        }
        guard let vue = NSApp.keyWindow?.firstResponder as? NSTextView else { return }
        anciennes = vue.selectedTextAttributes
        editeur = vue
        if let fond = s.choisiFond { vue.selectedTextAttributes[.backgroundColor] = NSColor(fond.couleurHumalis) }
        if let encre = s.choisiTexte { vue.selectedTextAttributes[.foregroundColor] = NSColor(encre.couleurHumalis) }
    }
    #endif
    func body(content: Content) -> some View {
        #if os(macOS)
        content.onChange(of: actif) { _, pris in appliquer(pris) }.onDisappear { appliquer(false) }
        #else
        content.tint((s.choisiFond ?? s.choisiTexte)?.couleurHumalis)
        #endif
    }
}
`;
