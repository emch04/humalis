/**
 * Rendu SwiftUI des dégradés coniques, des dégradés répétés (linéaires et radiaux), de la répétition des tuiles de fond,
 * du découpage sur le texte, des filtres (« filter »), des modes de fusion (« mix-blend-mode ») et du flou d'arrière-plan
 * au vrai rayon (« backdrop-filter ») pour les pages dessinées sur Mac, iPhone et iPad.
 */
export const EFFETS_DESSIN_SWIFT = String.raw`
struct ConiqueHumalis: Codable, Hashable { var a: Double; var x: CGFloat; var y: CGFloat; var px: CGFloat?; var py: CGFloat?; var s: [ArretHumalis] }
struct OmbreFiltreHumalis: Codable, Hashable { var x: CGFloat; var y: CGFloat; var f: CGFloat; var c: [Double] }
struct FiltreHumalis: Codable, Hashable {
    var b: CGFloat?; var br: Double?; var ct: Double?; var gs: Double?; var sa: Double?
    var sp: Double?; var hr: Double?; var iv: Double?; var op: Double?; var ds: OmbreFiltreHumalis?
}

/** Des arrêts strictement croissants sur [0, 1] pour éviter toute fusion de coupure franche par CoreGraphics / Metal. */
private func stopsMonotonesHumalis(_ paires: [(Color, CGFloat)]) -> [Gradient.Stop] {
    guard !paires.isEmpty else { return [] }
    if paires.count == 1 { return [.init(color: paires[0].0, location: 0), .init(color: paires[0].0, location: 1)] }
    var locs = paires.map { min(1, max(0, $0.1)) }
    let eps: CGFloat = 0.00002
    for i in 1..<locs.count {
        if locs[i] <= locs[i - 1] { locs[i] = min(1, locs[i - 1] + eps) }
    }
    for i in stride(from: locs.count - 2, through: 0, by: -1) {
        if locs[i] >= locs[i + 1] { locs[i] = max(0, locs[i + 1] - eps) }
    }
    return zip(paires, locs).map { .init(color: $0.0, location: $1) }
}

/** Déplie un cycle périodique d'arrêts sur l'intervalle [0, limite] en points. */
private func stopsPeriodiquesHumalis(_ arrets: [ArretHumalis], _ longueur: CGFloat, _ limite: CGFloat, _ z: CGFloat) -> [Gradient.Stop] {
    guard !arrets.isEmpty, limite > 0.1 else { return [] }
    var avant: CGFloat = -.infinity
    let places: [CGFloat] = arrets.map { a in
        let v = a.p * longueur + (a.q ?? 0) * z
        avant = max(avant, v)
        return avant
    }
    let debut = places.first ?? 0, fin = places.last ?? 0, periode = fin - debut
    if periode <= 0.1 {
        let c = (arrets.last?.c ?? [0, 0, 0, 0]).couleurHumalis
        return [.init(color: c, location: 0), .init(color: c, location: 1)]
    }
    let couleurs = arrets.map { $0.c }
    func melanger(_ a: [Double], _ b: [Double], _ t: CGFloat) -> Color {
        let k = Double(min(1, max(0, t)))
        return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k].couleurHumalis
    }
    let kMin = Int(floor(-fin / periode)) - 1
    let kMax = min(kMin + 256, Int(ceil((limite - debut) / periode)) + 1)
    var bruts: [([Double], CGFloat)] = []
    for k in kMin...kMax {
        let dec = CGFloat(k) * periode
        for i in 0..<places.count { bruts.append((couleurs[i], places[i] + dec)) }
    }
    var coupe: [(Color, CGFloat)] = []
    for i in 0..<bruts.count {
        let cur = bruts[i]
        if i > 0, bruts[i - 1].1 < 0, cur.1 >= 0 {
            let d = cur.1 - bruts[i - 1].1
            coupe.append((melanger(bruts[i - 1].0, cur.0, d > 0 ? -bruts[i - 1].1 / d : 1), 0))
        }
        if cur.1 >= 0 && cur.1 <= limite {
            coupe.append((cur.0.couleurHumalis, cur.1 / limite))
        } else if i > 0, bruts[i - 1].1 <= limite, cur.1 > limite {
            if bruts[i - 1].1 < limite {
                let d = cur.1 - bruts[i - 1].1
                coupe.append((melanger(bruts[i - 1].0, cur.0, (limite - bruts[i - 1].1) / d), 1))
            }
            break
        }
    }
    return stopsMonotonesHumalis(coupe)
}

/** Peint un dégradé conique, linéaire répété ou radial répété dans « t ». Retourne « true » s'il a pris la main. */
@MainActor func peindreDegradeEtenduHumalis(_ ctx: inout GraphicsContext, _ t: CGSize, _ f: FondHumalis, _ z: CGFloat) -> Bool {
    if let co = f.co {
        let cx = t.width * co.x / 100 + (co.px ?? 0) * z
        let cy = t.height * co.y / 100 + (co.py ?? 0) * z
        let stops = stopsMonotonesHumalis(co.s.map { ($0.c.couleurHumalis, $0.p) })
        ctx.fill(Path(CGRect(origin: .zero, size: t)), with: .conicGradient(Gradient(stops: stops), center: CGPoint(x: cx, y: cy), angle: .degrees(co.a - 90)))
        return true
    }
    if let l = f.l, l.rp == true {
        let a = l.a * .pi / 180
        let long = abs(t.width * sin(a)) + abs(t.height * cos(a))
        let stops = stopsPeriodiquesHumalis(l.s, long, max(0.1, long), z)
        let c = CGPoint(x: t.width / 2 - sin(a) * long / 2, y: t.height / 2 + cos(a) * long / 2)
        let bout = max(0.1, long)
        ctx.fill(Path(CGRect(origin: .zero, size: t)), with: .linearGradient(Gradient(stops: stops), startPoint: c, endPoint: CGPoint(x: c.x + sin(a) * bout, y: c.y - cos(a) * bout)))
        return true
    }
    if let r = f.r, r.rp == true {
        var c = ctx
        let cx = t.width * r.x / 100 + (r.px ?? 0) * z, cy = t.height * r.y / 100 + (r.py ?? 0) * z
        var rx = max(0.1, t.width * r.rx / 100), ry = max(0.1, t.height * r.ry / 100)
        if r.ci == true { rx = max(0.1, hypot(max(cx, t.width - cx), max(cy, t.height - cy))); ry = rx }
        let echelleY = ry / rx
        let rMax = max(0.1, hypot(max(cx, t.width - cx), max(cy, t.height - cy) / max(0.01, echelleY)))
        let stops = stopsPeriodiquesHumalis(r.s, rx, rMax, z)
        c.translateBy(x: cx, y: cy)
        c.scaleBy(x: 1, y: echelleY)
        let grand = CGRect(x: -cx - 10, y: (-cy - 10) / max(0.01, echelleY), width: t.width + 20, height: (t.height + 20) / max(0.01, echelleY))
        c.fill(Path(grand), with: .radialGradient(Gradient(stops: stops), center: .zero, startRadius: 0, endRadius: rMax))
        return true
    }
    return false
}

/** Vue animable pour interpoler en continu « background-position » des couches de fond sous SwiftUI « withAnimation ». */
struct FondTuileAnimeHumalis: View, Animatable {
    let fo: [FondHumalis]
    let rang: Int
    var pxX: CGFloat, partX: CGFloat, pxY: CGFloat, partY: CGFloat
    let peindreTout: (inout GraphicsContext, CGSize, [FondHumalis]) -> Void
    nonisolated var animatableData: AnimatablePair<AnimatablePair<CGFloat, CGFloat>, AnimatablePair<CGFloat, CGFloat>> {
        get { .init(.init(pxX, partX), .init(pxY, partY)) }
        set { pxX = newValue.first.first; partX = newValue.first.second; pxY = newValue.second.first; partY = newValue.second.second }
    }
    var body: some View {
        var couches = fo
        couches[rang].t?.x = MesureHumalis(p: pxX, c: partX)
        couches[rang].t?.y = MesureHumalis(p: pxY, c: partY)
        return Canvas { ctx, t in peindreTout(&ctx, t, couches) }
    }
}

/** Répète une tuile de dégradé sur les axes demandés (« r », « x », « y »), ou la peint une fois (« nil »). */
@MainActor func peindreTuileDegradeHumalis(_ ctx: inout GraphicsContext, _ boite: CGSize, _ cadre: CGRect, _ rp: String?, _ peindreUn: (inout GraphicsContext, CGSize) -> Void) {
    guard cadre.width > 0.5, cadre.height > 0.5 else { return }
    let repX = rp == "r" || rp == "x", repY = rp == "r" || rp == "y"
    var x0 = cadre.minX
    if repX {
        x0 = x0.truncatingRemainder(dividingBy: cadre.width)
        if x0 > 0 { x0 -= cadre.width }
    }
    var y0 = cadre.minY
    if repY {
        y0 = y0.truncatingRemainder(dividingBy: cadre.height)
        if y0 > 0 { y0 -= cadre.height }
    }
    let xFin = repX ? boite.width : x0 + cadre.width
    let yFin = repY ? boite.height : y0 + cadre.height
    var py = y0, ny = 0
    while py < yFin && ny < 256 {
        var px = x0, nx = 0
        while px < xFin && nx < 256 {
            let r = CGRect(x: px, y: py, width: cadre.width, height: cadre.height)
            if r.intersects(CGRect(origin: .zero, size: boite)) {
                var c = ctx
                c.clip(to: Path(r))
                c.translateBy(x: r.minX, y: r.minY)
                peindreUn(&c, r.size)
            }
            if !repX { break }
            px += cadre.width; nx += 1
        }
        if !repY { break }
        py += cadre.height; ny += 1
    }
}

/** Motif SVG répété (« background-repeat ») et animable par « background-position ». */
struct MotifSvgAnimeHumalis: View, Animatable {
    let icone: IconeJSON
    let place: ImageFondHumalis
    let rp: String
    var pxX: CGFloat, partX: CGFloat, pxY: CGFloat, partY: CGFloat
    let x: ContexteDessin
    let encre: Color
    nonisolated var animatableData: AnimatablePair<AnimatablePair<CGFloat, CGFloat>, AnimatablePair<CGFloat, CGFloat>> {
        get { .init(.init(pxX, partX), .init(pxY, partY)) }
        set { pxX = newValue.first.first; partX = newValue.first.second; pxY = newValue.second.first; partY = newValue.second.second }
    }
    var body: some View {
        var p = place
        p.x = MesureHumalis(p: pxX, c: partX)
        p.y = MesureHumalis(p: pxY, c: partY)
        return Canvas { ctx, t in
            let r = p.cadre(CGSize(width: icone.largeur, height: icone.hauteur), dans: t, x)
            peindreTuileDegradeHumalis(&ctx, t, r, rp) { c, ts in
                let pl = PlaceIconeHumalis(icone, ts)
                for tr in icone.traces { tr.peindre(c, pl, .color(encre), tr.etat(nil)) }
            }
        }
    }
}

/** Fond seul d'un style, pour remplir les lettres sous « background-clip: text ». */
struct FondSeulHumalis: View {
    let s: StyleHumalis
    let x: ContexteDessin
    var body: some View {
        var nu = s; nu.bct = nil; nu.om = nil; nu.bd = nil; nu.ar = nil; nu.bl = nil; nu.bf = nil
        return DecorHumalis(s: nu, x: x)
    }
}

private struct CleBoiteDecoupee: EnvironmentKey { static let defaultValue = CGSize.zero }
extension EnvironmentValues {
    /** La taille de la boîte dont le fond ne se voit que dans les lettres (« background-clip: text ») ; zéro : aucune. */
    var boiteDecoupeeHumalis: CGSize { get { self[CleBoiteDecoupee.self] } set { self[CleBoiteDecoupee.self] = newValue } }
}
/** Le dégradé d'un texte découpé couvre toute sa boîte, pas ses lettres seules : elle dit sa taille et sa place au texte. */
struct BoiteDecoupeeHumalis: ViewModifier {
    let s: StyleHumalis
    @State private var taille = CGSize.zero
    func body(content: Content) -> some View {
        if s.bct == true { content.environment(\.boiteDecoupeeHumalis, taille).coordinateSpace(.named("boite-decoupee")).onGeometryChange(for: CGSize.self) { $0.size } action: { taille = $0 } } else { content }
    }
}

/** « background-clip: text » : le fond découpé par la silhouette exacte des lettres, puis l'encre éventuelle par-dessus. */
struct TexteDecoupeHumalis<Contenu: View>: View {
    let s: StyleHumalis
    let x: ContexteDessin
    let masque: Contenu
    let dessus: Contenu
    @Environment(\.boiteDecoupeeHumalis) private var boite
    var body: some View {
        let aEncre = (s.c?[3] ?? 1) > 0
        masque.opacity(0)
            .overlay {
                GeometryReader { g in
                    let ici = boite == .zero ? CGRect(origin: .zero, size: g.size) : g.frame(in: .named("boite-decoupee"))
                    let toute = boite == .zero ? g.size : boite
                    FondSeulHumalis(s: s, x: x).frame(width: toute.width, height: toute.height).offset(x: -ici.minX, y: -ici.minY)
                }
                .mask { masque }
            }
            .overlay { if aEncre { dessus } }
    }
}

// ─── « filter », « mix-blend-mode » et « backdrop-filter » ───

func modeDeFusionHumalis(_ nom: String) -> BlendMode {
    switch nom {
    case "multiply": return .multiply
    case "screen": return .screen
    case "overlay": return .overlay
    case "darken": return .darken
    case "lighten": return .lighten
    case "color-dodge": return .colorDodge
    case "color-burn": return .colorBurn
    case "hard-light": return .hardLight
    case "soft-light": return .softLight
    case "difference": return .difference
    case "exclusion": return .exclusion
    case "hue": return .hue
    case "saturation": return .saturation
    case "color": return .color
    case "luminosity": return .luminosity
    case "plus-lighter": return .plusLighter
    case "plus-darker": return .plusDarker
    default: return .normal
    }
}

/** Applique une chaîne ordonnée de « filter » CSS sur une vue SwiftUI aplatie. */
private struct ChaineFiltresHumalis<Contenu: View>: View {
    let etapes: [FiltreHumalis]
    let rang: Int
    let z: CGFloat
    let contenu: Contenu

    @ViewBuilder private var precedent: some View {
        if rang <= 0 { contenu.compositingGroup() }
        else { ChaineFiltresHumalis(etapes: etapes, rang: rang - 1, z: z, contenu: contenu) }
    }

    var body: some View {
        let f = etapes[rang]
        if let b = f.b {
            precedent.blur(radius: b * z)
        } else if let br = f.br {
            // En CSS, « brightness(k) » multiplie les canaux par k : contrast(k) suivi de brightness(0.5 * (k - 1)).
            precedent.contrast(br).brightness(0.5 * (br - 1))
        } else if let ct = f.ct {
            precedent.contrast(ct)
        } else if let gs = f.gs {
            precedent.grayscale(gs)
        } else if let sa = f.sa {
            precedent.saturation(sa)
        } else if let sp = f.sp {
            precedent.grayscale(sp)
                .colorMultiply(Color(.sRGB, red: 1, green: 1 - 0.11 * sp, blue: 1 - 0.29 * sp, opacity: 1))
                .contrast(1 + 0.08 * sp)
                .brightness(0.04 * sp)
        } else if let hr = f.hr {
            precedent.hueRotation(.degrees(hr))
        } else if let iv = f.iv {
            if iv >= 0.999 { precedent.colorInvert() }
            else { precedent.contrast(1 - 2 * iv) }
        } else if let op = f.op {
            precedent.opacity(op)
        } else if let ds = f.ds {
            precedent.shadow(color: ds.c.couleurHumalis, radius: ds.f * z / 2, x: ds.x * z, y: ds.y * z)
        } else {
            precedent
        }
    }
}

struct FiltresEtFusionHumalis: ViewModifier {
    let filtres: [FiltreHumalis]?
    let fusion: String?
    let z: CGFloat
    @ViewBuilder func body(content: Content) -> some View {
        if let filtres, !filtres.isEmpty {
            let filtre = ChaineFiltresHumalis(etapes: filtres, rang: filtres.count - 1, z: z, contenu: content)
            if let fusion { filtre.blendMode(modeDeFusionHumalis(fusion)) }
            else { filtre }
        } else if let fusion {
            content.blendMode(modeDeFusionHumalis(fusion))
        } else {
            content
        }
    }
}

/** Matrice affine 4x5 W3C composée pour une suite de filtres de couleur (« backdrop-filter »). */
private func matriceCouleurHumalis(_ etapes: [FiltreHumalis]) -> [CGFloat] {
    var m: [CGFloat] = [
        1, 0, 0, 0, 0,
        0, 1, 0, 0, 0,
        0, 0, 1, 0, 0,
        0, 0, 0, 1, 0,
    ]
    func empiler(_ n: [CGFloat]) {
        var r = [CGFloat](repeating: 0, count: 20)
        for i in 0..<4 {
            for j in 0..<4 {
                var s: CGFloat = 0
                for k in 0..<4 { s += n[i * 5 + k] * m[k * 5 + j] }
                r[i * 5 + j] = s
            }
            var b = n[i * 5 + 4]
            for k in 0..<4 { b += n[i * 5 + k] * m[k * 5 + 4] }
            r[i * 5 + 4] = b
        }
        m = r
    }
    func saturer(_ s: CGFloat) {
        empiler([
            0.2126 + 0.7874 * s, 0.7152 - 0.7152 * s, 0.0722 - 0.0722 * s, 0, 0,
            0.2126 - 0.2126 * s, 0.7152 + 0.2848 * s, 0.0722 - 0.0722 * s, 0, 0,
            0.2126 - 0.2126 * s, 0.7152 - 0.7152 * s, 0.0722 + 0.9278 * s, 0, 0,
            0, 0, 0, 1, 0,
        ])
    }
    for f in etapes {
        if let br = f.br {
            let k = CGFloat(br)
            empiler([k, 0, 0, 0, 0, 0, k, 0, 0, 0, 0, 0, k, 0, 0, 0, 0, 0, 1, 0])
        } else if let ct = f.ct {
            let k = CGFloat(ct), d = 0.5 * (1 - k)
            empiler([k, 0, 0, 0, d, 0, k, 0, 0, d, 0, 0, k, 0, d, 0, 0, 0, 1, 0])
        } else if let gs = f.gs {
            saturer(CGFloat(1 - gs))
        } else if let sa = f.sa {
            saturer(CGFloat(sa))
        } else if let sp = f.sp {
            let q = CGFloat(1 - sp)
            empiler([
                0.393 + 0.607 * q, 0.769 - 0.769 * q, 0.189 - 0.189 * q, 0, 0,
                0.349 - 0.349 * q, 0.686 + 0.314 * q, 0.168 - 0.168 * q, 0, 0,
                0.272 - 0.272 * q, 0.534 - 0.534 * q, 0.131 + 0.869 * q, 0, 0,
                0, 0, 0, 1, 0,
            ])
        } else if let hr = f.hr {
            let a = CGFloat(hr) * .pi / 180, c = cos(a), s = sin(a)
            empiler([
                0.213 + 0.787 * c - 0.213 * s, 0.715 - 0.715 * c - 0.715 * s, 0.072 - 0.072 * c + 0.928 * s, 0, 0,
                0.213 - 0.213 * c + 0.143 * s, 0.715 + 0.285 * c + 0.140 * s, 0.072 - 0.072 * c - 0.283 * s, 0, 0,
                0.213 - 0.213 * c - 0.787 * s, 0.715 - 0.715 * c + 0.715 * s, 0.072 + 0.928 * c + 0.072 * s, 0, 0,
                0, 0, 0, 1, 0,
            ])
        } else if let iv = f.iv {
            let k = CGFloat(1 - 2 * iv), d = CGFloat(iv)
            empiler([k, 0, 0, 0, d, 0, k, 0, 0, d, 0, 0, k, 0, d, 0, 0, 0, 1, 0])
        } else if let op = f.op {
            let k = CGFloat(op)
            empiler([1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, k, 0])
        }
    }
    return m
}

@MainActor @Observable final class MasqueCaptureFlouHumalis {
    var enCapture = false
}

@MainActor private enum CaptureArriereHumalis {
    static var enCours = false
    static let contexteCI = CIContext(options: nil)

    static func filtrerImage(brut: CGImage, zone: CGRect, cadre: CGRect, inverseY: Bool, rayon: CGFloat, filtres: [FiltreHumalis]) -> CGImage? {
        guard zone.width > 0.5, zone.height > 0.5 else { return nil }
        let echX = CGFloat(brut.width) / zone.width
        let echY = CGFloat(brut.height) / zone.height
        var image = CIImage(cgImage: brut)
        let etendue = image.extent
        if rayon > 0.05 {
            image = image.clampedToExtent()
                .applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: rayon * (echX + echY) * 0.5])
                .cropped(to: etendue)
        }
        if !filtres.isEmpty {
            let m = matriceCouleurHumalis(filtres)
            image = image.applyingFilter("CIColorMatrix", parameters: [
                "inputRVector": CIVector(x: m[0], y: m[1], z: m[2], w: m[3]),
                "inputGVector": CIVector(x: m[5], y: m[6], z: m[7], w: m[8]),
                "inputBVector": CIVector(x: m[10], y: m[11], z: m[12], w: m[13]),
                "inputAVector": CIVector(x: m[15], y: m[16], z: m[17], w: m[18]),
                "inputBiasVector": CIVector(x: m[4], y: m[9], z: m[14], w: m[19]),
            ]).cropped(to: etendue)
        }
        let rx = (cadre.minX - zone.minX) * echX
        let ry = (inverseY ? (zone.maxY - cadre.maxY) : (cadre.minY - zone.minY)) * echY
        let rw = max(1, min(etendue.width - rx, cadre.width * echX))
        let rh = max(1, min(etendue.height - ry, cadre.height * echY))
        let recadre = CGRect(x: max(0, rx), y: max(0, ry), width: rw, height: rh)
        return contexteCI.createCGImage(image, from: recadre)
    }
}

#if os(macOS)
private final class VueSondeFlouMac: NSView {
    var rayon: CGFloat = 0
    var filtres: [FiltreHumalis] = []
    var jetonPlace: CGRect = .zero
    var masque: MasqueCaptureFlouHumalis?
    var surImage: ((CGImage?) -> Void)?
    private var planifie = false

    override init(frame frameRect: NSRect) { super.init(frame: frameRect) }
    required init?(coder: NSCoder) { fatalError() }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    func demanderRafraichissement() {
        guard !planifie, !CaptureArriereHumalis.enCours else { return }
        planifie = true
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.planifie = false
            self.actualiser()
        }
    }

    override func viewDidMoveToSuperview() {
        super.viewDidMoveToSuperview()
        demanderRafraichissement()
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        demanderRafraichissement()
    }

    override func setFrameSize(_ newSize: NSSize) {
        let avant = frame.size
        super.setFrameSize(newSize)
        if abs(avant.width - newSize.width) > 0.25 || abs(avant.height - newSize.height) > 0.25 {
            demanderRafraichissement()
        }
    }

    func actualiser() {
        guard !CaptureArriereHumalis.enCours, bounds.width > 0.5, bounds.height > 0.5 else { return }
        var racine: NSView = self
        while let p = racine.superview { racine = p }
        guard racine !== self, racine.bounds.width > 0.5, racine.bounds.height > 0.5 else { return }
        let cadre = convert(bounds, to: racine)
        let marge = min(max(rayon * 2.5, 0), 160)
        let zone = cadre.insetBy(dx: -marge, dy: -marge).intersection(racine.bounds)
        guard zone.width > 0.5, zone.height > 0.5 else { return }

        CaptureArriereHumalis.enCours = true
        defer { CaptureArriereHumalis.enCours = false }

        masque?.enCapture = true
        racine.layoutSubtreeIfNeeded()
        let rep = racine.bitmapImageRepForCachingDisplay(in: zone)
        if let rep { racine.cacheDisplay(in: zone, to: rep) }
        masque?.enCapture = false
        racine.layoutSubtreeIfNeeded()

        if let brut = rep?.cgImage {
            let img = CaptureArriereHumalis.filtrerImage(brut: brut, zone: zone, cadre: cadre, inverseY: racine.isFlipped, rayon: rayon, filtres: filtres)
            surImage?(img)
        }
    }
}

private struct SondeFlouArriereHumalis: NSViewRepresentable {
    let rayon: CGFloat
    let filtres: [FiltreHumalis]
    let place: CGRect
    let masque: MasqueCaptureFlouHumalis?
    let surImage: (CGImage?) -> Void
    func makeNSView(context: Context) -> VueSondeFlouMac {
        let v = VueSondeFlouMac()
        v.rayon = rayon; v.filtres = filtres; v.jetonPlace = place; v.masque = masque; v.surImage = surImage
        return v
    }
    func updateNSView(_ v: VueSondeFlouMac, context: Context) {
        let d = abs(v.jetonPlace.minX - place.minX) + abs(v.jetonPlace.minY - place.minY) + abs(v.jetonPlace.width - place.width) + abs(v.jetonPlace.height - place.height)
        let change = v.rayon != rayon || v.filtres != filtres || d > 0.25
        v.rayon = rayon; v.filtres = filtres; v.jetonPlace = place; v.masque = masque; v.surImage = surImage
        if change { v.demanderRafraichissement() }
    }
}
#else
private final class VueSondeFlouIOS: UIView {
    var rayon: CGFloat = 0
    var filtres: [FiltreHumalis] = []
    var jetonPlace: CGRect = .zero
    var masque: MasqueCaptureFlouHumalis?
    var surImage: ((CGImage?) -> Void)?
    private var planifie = false

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        backgroundColor = .clear
    }
    required init?(coder: NSCoder) { fatalError() }

    func demanderRafraichissement() {
        guard !planifie, !CaptureArriereHumalis.enCours else { return }
        planifie = true
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            self.planifie = false
            self.actualiser()
        }
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        demanderRafraichissement()
    }

    override var bounds: CGRect {
        didSet {
            if abs(oldValue.width - bounds.width) > 0.25 || abs(oldValue.height - bounds.height) > 0.25 {
                demanderRafraichissement()
            }
        }
    }

    func actualiser() {
        guard !CaptureArriereHumalis.enCours, window != nil, bounds.width > 0.5, bounds.height > 0.5 else { return }
        var racine: UIView = self
        while let p = racine.superview { racine = p }
        guard racine !== self, racine.bounds.width > 0.5, racine.bounds.height > 0.5 else { return }
        let cadre = convert(bounds, to: racine)
        let marge = min(max(rayon * 2.5, 0), 160)
        let zone = cadre.insetBy(dx: -marge, dy: -marge).intersection(racine.bounds)
        guard zone.width > 0.5, zone.height > 0.5 else { return }

        CaptureArriereHumalis.enCours = true
        defer { CaptureArriereHumalis.enCours = false }

        let echelle = window?.screen.scale ?? 2
        let pas = rayon * echelle > 10 ? min(4.0, (rayon * echelle) / 6.0) : 1.0
        let ech = max(0.5, echelle / pas)
        let pw = max(1, Int(ceil(zone.width * ech)))
        let ph = max(1, Int(ceil(zone.height * ech)))
        guard let espace = CGColorSpace(name: CGColorSpace.sRGB),
              let ctx = CGContext(data: nil, width: pw, height: ph, bitsPerComponent: 8, bytesPerRow: 0, space: espace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return }

        CATransaction.begin()
        CATransaction.setDisableActions(true)
        masque?.enCapture = true
        racine.setNeedsLayout()
        racine.layoutIfNeeded()
        ctx.translateBy(x: 0, y: CGFloat(ph))
        ctx.scaleBy(x: CGFloat(pw) / zone.width, y: -CGFloat(ph) / zone.height)
        ctx.translateBy(x: -zone.minX, y: -zone.minY)
        racine.layer.render(in: ctx)
        masque?.enCapture = false
        racine.setNeedsLayout()
        racine.layoutIfNeeded()
        CATransaction.commit()

        if let brut = ctx.makeImage() {
            let img = CaptureArriereHumalis.filtrerImage(brut: brut, zone: zone, cadre: cadre, inverseY: true, rayon: rayon, filtres: filtres)
            surImage?(img)
        }
    }
}

private struct SondeFlouArriereHumalis: UIViewRepresentable {
    let rayon: CGFloat
    let filtres: [FiltreHumalis]
    let place: CGRect
    let masque: MasqueCaptureFlouHumalis?
    let surImage: (CGImage?) -> Void
    func makeUIView(context: Context) -> VueSondeFlouIOS {
        let v = VueSondeFlouIOS()
        v.rayon = rayon; v.filtres = filtres; v.jetonPlace = place; v.masque = masque; v.surImage = surImage
        return v
    }
    func updateUIView(_ v: VueSondeFlouIOS, context: Context) {
        let d = abs(v.jetonPlace.minX - place.minX) + abs(v.jetonPlace.minY - place.minY) + abs(v.jetonPlace.width - place.width) + abs(v.jetonPlace.height - place.height)
        let change = v.rayon != rayon || v.filtres != filtres || d > 0.25
        v.rayon = rayon; v.filtres = filtres; v.jetonPlace = place; v.masque = masque; v.surImage = surImage
        if change { v.demanderRafraichissement() }
    }
}
#endif

/** « backdrop-filter » au vrai rayon et avec ses filtres (« saturate », « brightness »…), suivi lors du défilement. */
struct FlouArriereHumalis: View {
    let rayon: CGFloat
    let filtres: [FiltreHumalis]
    let z: CGFloat
    var masque: MasqueCaptureFlouHumalis? = nil
    @State private var place: CGRect = .zero
    @State private var rendu: CGImage?
    var body: some View {
        ZStack {
            SondeFlouArriereHumalis(rayon: rayon, filtres: filtres, place: place, masque: masque) { rendu = $0 }
            if let rendu, masque?.enCapture != true {
                Image(decorative: rendu, scale: 1).resizable()
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .allowsHitTesting(false)
        .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { place = $0 }
    }
}
`;