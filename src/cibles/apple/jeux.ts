/**
 * Les jeux sur iPhone, iPad et Mac (plan 2026-12-01-jeux-et-gpu) : `Humalis/Jeux.swift` (la scène dans
 * un Canvas SwiftUI, la boucle de 60 pas par seconde, le clavier par onKeyPress, les manettes par
 * GameController, le doigt, les sons par AVFoundation) et l'écriture des formes, des valeurs et des sons.
 *
 * Mêmes règles que le web (src/cibles/commun/jeux-web.ts) : collisions bords compris, planche qui
 * reprend au début après la dernière case, couleur invalide signalée puis forme sautée.
 */
import { EPAISSEUR_LIGNE } from '../../ri/jeux.js';

/** Les touches GameController de chaque bouton Humalis. */
const BOUTONS_SWIFT: Record<string, string> = {
  a: 'm.buttonA', b: 'm.buttonB', x: 'm.buttonX', y: 'm.buttonY',
  'epaule gauche': 'm.leftShoulder', 'epaule droite': 'm.rightShoulder',
  'gachette gauche': 'm.leftTrigger', 'gachette droite': 'm.rightTrigger',
  menu: 'm.buttonMenu', haut: 'm.dpad.up', bas: 'm.dpad.down', gauche: 'm.dpad.left', droite: 'm.dpad.right',
};

export const JEUX_SWIFT = String.raw`// Produit par Humalis : les scènes, « a chaque image », le clavier, les manettes, le doigt et les sons.
import SwiftUI
import GameController
import AVFoundation

/// Une forme d'une scène, dans les coordonnées de la scène (« r » rectangle, « c » cercle, « l » ligne, « t » texte, « i » image).
struct FormeJeu {
    var genre: Character
    var x = 0.0
    var y = 0.0
    var l = 0.0
    var h = 0.0
    var r = 0.0
    var x2 = 0.0
    var y2 = 0.0
    var texte = ""
    var taille = 20.0
    var source: SourceMedia? = nil
    var couleur: String? = nil
    var angle = 0.0
    var opacite = 1.0
    var kase = 1.0
    var total = 0
}

/// Ce qu'une collision regarde : un rectangle (largeur, hauteur) ou un cercle (rayon).
struct BoiteJeu {
    var x: Double
    var y: Double
    var largeur = 0.0
    var hauteur = 0.0
    var rayon: Double? = nil
}

extension BoiteJeu {
    /// Une valeur souple : un cercle si elle a un rayon, sinon un rectangle.
    init(_ v: ValeurHumalis) {
        x = v["x"].enNombre
        y = v["y"].enNombre
        if case .nombre(let r) = v["rayon"] { rayon = r } else {
            largeur = v["largeur"].enNombre
            hauteur = v["hauteur"].enNombre
        }
    }
}

@MainActor enum JeuHumalis {
    // ─── Le clavier ───
    static var tenues = Set<String>()
    static func touche(_ nom: String) -> Bool { tenues.contains(nom) }
    static func nomDeTouche(_ k: KeyPress) -> String? {
        switch k.key {
        case .leftArrow: return "gauche"
        case .rightArrow: return "droite"
        case .upArrow: return "haut"
        case .downArrow: return "bas"
        case .space: return "espace"
        case .return: return "entree"
        case .escape: return "echap"
        case .tab: return "tab"
        case .deleteForward: return "suppr"
        case .delete: return "retour"
        case .home: return "debut"
        case .end: return "fin"
        default: break
        }
        let c = k.characters.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil).lowercased()
        if c == "+" { return "plus" }
        if c == "-" { return "moins" }
        if c.count == 1, let u = c.unicodeScalars.first, CharacterSet.alphanumerics.contains(u), u.isASCII { return c }
        return nil
    }
    static func clavier(_ k: KeyPress) -> KeyPress.Result {
        let modificateurs: [(EventModifiers, String)] = [(.shift, "maj"), (.control, "controle"), (.command, "controle"), (.option, "alt")]
        for (m, nom) in modificateurs { if k.modifiers.contains(m) { tenues.insert(nom) } else { tenues.remove(nom) } }
        guard let nom = nomDeTouche(k) else { return .ignored }
        if k.phase == .up { tenues.remove(nom) } else { tenues.insert(nom) }
        return .handled
    }

    // ─── Les manettes ───
    static var manettes: [GCExtendedGamepad] = []
    static func lireManettes() {
        manettes = GCController.controllers().compactMap { $0.extendedGamepad }
    }
    static func bouton(_ nom: String, _ numero: Int = 1) -> Bool {
        guard numero >= 1, numero <= manettes.count else { return false }
        let m = manettes[numero - 1]
        switch nom {
${Object.entries(BOUTONS_SWIFT).map(([nom, code]) => `        case ${JSON.stringify(nom)}: return ${code === 'm.buttonMenu' ? code : code}.isPressed`).join('\n')}
        default: return false
        }
    }
    static func axe(_ axe: String, _ numero: Int = 1) -> Double {
        guard numero >= 1, numero <= manettes.count else { return 0 }
        let m = manettes[numero - 1]
        // L'axe vertical de GameController monte : il est retourné, comme y qui descend dans la scène.
        let brut = axe == "horizontal" ? Double(m.leftThumbstick.xAxis.value) : -Double(m.leftThumbstick.yAxis.value)
        let v = abs(brut) < 0.15 ? 0 : max(-1, min(1, brut))
        if v != 0 { return v }
        let (moins, plus) = axe == "horizontal" ? ("gauche", "droite") : ("haut", "bas")
        return (bouton(plus, numero) ? 1 : 0) - (bouton(moins, numero) ? 1 : 0)
    }

    // ─── Le doigt ───
    static var doigts: [String: (pose: Bool, x: Double, y: Double)] = [:]
    static func sceneTouchee(_ id: String) -> Bool { doigts[id]?.pose ?? false }
    static func point(_ id: String) -> (x: Double, y: Double) {
        let d = doigts[id] ?? (false, 0, 0)
        return (d.x, d.y)
    }

    // ─── Les collisions ───
    nonisolated static func collision(_ a: BoiteJeu, _ b: BoiteJeu) -> Bool {
        if let ra = a.rayon, let rb = b.rayon {
            let dx = a.x - b.x, dy = a.y - b.y, r = ra + rb
            return dx * dx + dy * dy <= r * r
        }
        if a.rayon != nil || b.rayon != nil {
            let (c, r) = a.rayon != nil ? (a, b) : (b, a)
            let px = max(r.x, min(c.x, r.x + r.largeur))
            let py = max(r.y, min(c.y, r.y + r.hauteur))
            let dx = c.x - px, dy = c.y - py
            return dx * dx + dy * dy <= c.rayon! * c.rayon!
        }
        return a.x <= b.x + b.largeur && b.x <= a.x + a.largeur && a.y <= b.y + b.hauteur && b.y <= a.y + a.hauteur
    }

    // ─── Les sons ───
    static var joueurs: [AVAudioPlayer] = []
    static var musique: AVAudioPlayer?
    static var adresseMusique: String?
    static func url(_ source: SourceMedia) -> URL? {
        switch source {
        case .locale(let nom): return Bundle.main.url(forResource: nom, withExtension: nil)
        case .adresse(let texte): return source.fichierLocal ?? URL(string: texte)
        }
    }
    static func preparerSon() {
        #if os(iOS)
        try? AVAudioSession.sharedInstance().setCategory(.ambient, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        #endif
    }
    static var telecharges: [URL: Data] = [:]
    /// Un son court : plusieurs peuvent se superposer. Une adresse https est téléchargée une fois, puis gardée.
    static func jouerSon(_ source: SourceMedia, volume: Double = 1) {
        guard let url = url(source) else { print("Humalis : le son est introuvable dans l'application."); return }
        preparerSon()
        joueurs.removeAll { !$0.isPlaying }
        let jouer = { (joueur: AVAudioPlayer?) in
            guard let joueur else { return }
            joueur.volume = Float(max(0, min(1, volume)))
            joueur.play()
            joueurs.append(joueur)
        }
        if url.isFileURL { jouer(try? AVAudioPlayer(contentsOf: url)); return }
        if let donnees = telecharges[url] { jouer(try? AVAudioPlayer(data: donnees)); return }
        Task { @MainActor in
            guard let (donnees, _) = try? await URLSession.shared.data(from: url) else { return }
            telecharges[url] = donnees
            jouer(try? AVAudioPlayer(data: donnees))
        }
    }
    static func jouerMusique(_ source: SourceMedia, boucle: Bool, volume: Double = 1) {
        guard let url = url(source) else { print("Humalis : la musique est introuvable dans l'application."); return }
        preparerSon()
        if adresseMusique != url.absoluteString || musique == nil {
            musique?.stop()
            musique = url.isFileURL ? try? AVAudioPlayer(contentsOf: url) : telecharges[url].flatMap { try? AVAudioPlayer(data: $0) }
            adresseMusique = url.absoluteString
            if musique == nil, !url.isFileURL {
                Task { @MainActor in
                    guard let (donnees, _) = try? await URLSession.shared.data(from: url) else { return }
                    telecharges[url] = donnees
                    adresseMusique = nil
                    jouerMusique(source, boucle: boucle, volume: volume)
                }
                return
            }
        }
        musique?.numberOfLoops = boucle ? -1 : 0
        musique?.volume = Float(max(0, min(1, volume)))
        musique?.play()
    }
    static func arreterMusique() {
        musique?.stop()
        musique?.currentTime = 0
    }

    // ─── Les couleurs ───
    static var couleursSignalees = Set<String>()
    static func couleur(_ texte: String?) -> Color? {
        guard let texte else { return Color(red: 0x1d / 255, green: 0x1d / 255, blue: 0x1f / 255) }
        var h = texte.trimmingCharacters(in: .whitespaces)
        if h.hasPrefix("#") { h.removeFirst() }
        if h.count == 3 { h = h.map { "\($0)\($0)" }.joined() }
        guard h.count == 6, let n = UInt32(h, radix: 16), texte.hasPrefix("#") else {
            if couleursSignalees.insert(texte).inserted { print("Humalis : « \(texte) » n’est pas une couleur : écrivez \"#e63946\" (ou \"#e34\").") }
            return nil
        }
        return Color(red: Double((n >> 16) & 0xff) / 255, green: Double((n >> 8) & 0xff) / 255, blue: Double(n & 0xff) / 255)
    }

    // ─── Les images ───
    static var images: [String: Image] = [:]
    static var tailles: [String: CGSize] = [:]
    static func image(_ source: SourceMedia) -> (Image, CGSize)? {
        guard let url = url(source) else { return nil }
        let cle = url.absoluteString
        if let i = images[cle], let t = tailles[cle] { return (i, t) }
        guard url.isFileURL, let donnees = try? Data(contentsOf: url), let systeme = ImageSysteme(data: donnees) else { return nil }
        #if os(macOS)
        let image = Image(nsImage: systeme)
        #else
        let image = Image(uiImage: systeme)
        #endif
        images[cle] = image
        tailles[cle] = systeme.size
        return (image, systeme.size)
    }
}

/// « a chaque image » : 60 pas par seconde, quel que soit l'écran ; rattrape 5 pas au plus, puis ralentit.
@MainActor func boucleDeJeu(actif: @escaping @MainActor () -> Bool = { true }, pas: @escaping @MainActor () -> Void) async {
    let horloge = ContinuousClock()
    var dernier = horloge.now
    var reste = 0.0
    let duree = 1000.0 / 60.0
    while !Task.isCancelled {
        try? await Task.sleep(for: .milliseconds(4))
        let maintenant = horloge.now
        let ecoule = (maintenant - dernier) / .milliseconds(1)
        dernier = maintenant
        reste += min(ecoule, duree * 5)
        JeuHumalis.lireManettes()
        var n = 0
        while reste >= duree - 0.001 && n < 5 && !Task.isCancelled {
            reste -= duree
            n += 1
            guard actif() else { break }
            pas()
        }
        if n == 5 { reste = 0 }
    }
}

/// Une scène : garde les proportions écrites et suit la largeur de la page ; redessinée quand ce qu'elle lit
/// change, et à chaque image d'une partie.
struct SceneHumalis: View {
    let id: String
    let largeur: Double
    let hauteur: Double
    let description: String
    var fond: String? = nil
    var boucle = false
    var touche: (() -> Void)? = nil
    let formes: () -> [FormeJeu]
    @FocusState private var focus: Bool

    var body: some View {
        TimelineView(.animation(paused: !boucle)) { _ in
            Canvas { ctx, taille in dessiner(&ctx, taille) }
        }
        .aspectRatio(largeur / hauteur, contentMode: .fit)
        .frame(maxWidth: .infinity)
        .clipped()
        .overlay {
            GeometryReader { g in
                Color.clear
                    .contentShape(Rectangle())
                    .gesture(
                        DragGesture(minimumDistance: 0)
                            .onChanged { v in
                                let etait = JeuHumalis.doigts[id]?.pose ?? false
                                JeuHumalis.doigts[id] = (true, v.location.x * largeur / max(1, g.size.width), v.location.y * hauteur / max(1, g.size.height))
                                if !etait { touche?() }
                            }
                            .onEnded { _ in JeuHumalis.doigts[id]?.pose = false }
                    )
            }
        }
        .focusable()
        .focusEffectDisabled()
        .focused($focus)
        .onKeyPress(phases: [.down, .repeat, .up]) { JeuHumalis.clavier($0) }
        .onAppear { focus = true }
        .onDisappear {
            JeuHumalis.doigts[id]?.pose = false
            JeuHumalis.tenues.removeAll()
        }
        .accessibilityElement()
        .accessibilityLabel(description)
        .accessibilityAddTraits(.isImage)
        .accessibilityIdentifier(id)
    }

    private func dessiner(_ ctx: inout GraphicsContext, _ taille: CGSize) {
        let echelle = taille.width / largeur
        ctx.scaleBy(x: echelle, y: echelle)
        if let fond, let c = JeuHumalis.couleur(fond) {
            ctx.fill(Path(CGRect(x: 0, y: 0, width: largeur, height: hauteur)), with: .color(c))
        }
        for f in formes() {
            var c = ctx
            c.opacity = max(0, min(1, f.opacite))
            if f.angle != 0 {
                let centre: CGPoint = f.genre == "r" || f.genre == "i" ? CGPoint(x: f.x + f.l / 2, y: f.y + f.h / 2) : f.genre == "l" ? CGPoint(x: (f.x + f.x2) / 2, y: (f.y + f.y2) / 2) : CGPoint(x: f.x, y: f.y)
                c.translateBy(x: centre.x, y: centre.y)
                c.rotate(by: .radians(f.angle))
                c.translateBy(x: -centre.x, y: -centre.y)
            }
            switch f.genre {
            case "r":
                guard let couleur = JeuHumalis.couleur(f.couleur) else { continue }
                c.fill(Path(CGRect(x: f.x, y: f.y, width: max(0, f.l), height: max(0, f.h))), with: .color(couleur))
            case "c":
                guard let couleur = JeuHumalis.couleur(f.couleur) else { continue }
                let r = max(0, f.r)
                c.fill(Path(ellipseIn: CGRect(x: f.x - r, y: f.y - r, width: r * 2, height: r * 2)), with: .color(couleur))
            case "l":
                guard let couleur = JeuHumalis.couleur(f.couleur) else { continue }
                var p = Path()
                p.move(to: CGPoint(x: f.x, y: f.y))
                p.addLine(to: CGPoint(x: f.x2, y: f.y2))
                c.stroke(p, with: .color(couleur), style: StrokeStyle(lineWidth: ${EPAISSEUR_LIGNE}, lineCap: .round))
            case "t":
                guard let couleur = JeuHumalis.couleur(f.couleur) else { continue }
                c.draw(Text(verbatim: f.texte).font(.system(size: f.taille)).foregroundColor(couleur), at: CGPoint(x: f.x, y: f.y), anchor: .topLeading)
            case "i":
                guard let source = f.source, let (image, naturelle) = JeuHumalis.image(source) else { continue }
                if f.total > 0 {
                    // La planche : des cases côte à côte ; on n'en montre qu'une, et l'on reprend au début après la dernière.
                    let k = Double(((Int(f.kase.rounded(.down)) - 1) % f.total + f.total) % f.total)
                    c.clip(to: Path(CGRect(x: f.x, y: f.y, width: f.l, height: f.h)))
                    c.draw(image, in: CGRect(x: f.x - k * f.l, y: f.y, width: f.l * Double(f.total), height: f.h))
                } else {
                    _ = naturelle
                    c.draw(image, in: CGRect(x: f.x, y: f.y, width: f.l, height: f.h))
                }
            default:
                continue
            }
        }
    }
}
`;
