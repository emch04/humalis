export const PASSAGE_SWIFT = String.raw`
/** Le départ est la dernière image affichée, même lors d'une inversion. */
struct PassageHumalis<Contenu: View>: View {
    let cible: StyleHumalis
    let contenu: (StyleHumalis) -> Contenu
    @Environment(\.accessibilityReduceMotion) private var reduire
    @State private var ici: StyleHumalis?

    init(_ cible: StyleHumalis, @ViewBuilder contenu: @escaping (StyleHumalis) -> Contenu) {
        self.cible = cible
        self.contenu = contenu
    }

    var body: some View {
        contenu(reduire ? cible : ici ?? cible)
            .task(id: reduire ? nil : cible) {
                guard !reduire, let avant = ici, avant != cible, let pas = cible.pas else { ici = cible; return }
                let debut = ProcessInfo.processInfo.systemUptime
                let origine = valeurs(avant), arrivee = valeurs(cible)
                let actifs = pas.filter { !egal(origine[$0.key], arrivee[$0.key]) }
                let fin = actifs.values.map { $0[0] + $0[1] }.max() ?? 0
                while !Task.isCancelled {
                    let temps = ProcessInfo.processInfo.systemUptime - debut
                    if temps >= fin { ici = cible; return }
                    var image = arrivee
                    for (cle, t) in actifs {
                        let ecoule = temps - t[1]
                        if ecoule >= t[0] { continue }
                        let part = ecoule <= 0 ? 0 : courbeHumalis(Array(t.dropFirst(2)), ecoule / t[0])
                        image[cle] = milieu(origine[cle] ?? repos[cle], arrivee[cle] ?? repos[cle], part)
                    }
                    guard let donnees = try? JSONSerialization.data(withJSONObject: image),
                          let s = try? JSONDecoder().decode(StyleHumalis.self, from: donnees) else { ici = cible; return }
                    ici = s
                    try? await Task.sleep(for: .milliseconds(16))
                }
            }
    }

    private var repos: [String: Any] {
        ["ec": [1,1], "mt": [1,0,0,1], "tx": ["p":0], "ty": ["p":0], "ro2":0, "op":1, "ar":[0,0,0,0], "pa":[0,0,0,0], "fo":[["c":[0,0,0,0]]]]
    }
    private func valeurs(_ s: StyleHumalis) -> [String: Any] {
        guard let d = try? JSONEncoder().encode(s) else { return [:] }
        return (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] ?? [:]
    }
    private func egal(_ a: Any?, _ b: Any?) -> Bool {
        if let a = a as? NSObject { return a.isEqual(b) }
        return b == nil
    }
    private func milieu(_ a: Any?, _ b: Any?, _ u: Double) -> Any? {
        if let x = a as? NSNumber, let y = b as? NSNumber, CFGetTypeID(y) != CFBooleanGetTypeID() {
            return x.doubleValue + (y.doubleValue - x.doubleValue) * u
        }
        if let x = a as? [Any], let y = b as? [Any], x.count == y.count {
            return zip(x, y).map { milieu($0, $1, u) ?? $1 }
        }
        if let x = a as? [String: Any], let y = b as? [String: Any] {
            var r = y
            for (k, v) in y { r[k] = milieu(x[k], v, u) }
            return r
        }
        return b
    }
}
`;
