/**
 * Les jeux sur iPhone, iPad et Mac (plan 2026-12-01-jeux-et-gpu) : `Humalis/Jeux.swift` (la scène dans
 * un Canvas SwiftUI, la boucle de 60 pas par seconde, le clavier par onKeyPress, les manettes par
 * GameController, le doigt, les sons par AVFoundation) et l'écriture des formes, des valeurs et des sons.
 *
 * Mêmes règles que le web (src/cibles/commun/jeux-web.ts) : collisions bords compris, planche qui
 * reprend au début après la dernière case, couleur invalide signalée puis forme sautée.
 */
import { EPAISSEUR_LIGNE } from '../../ri/jeux.js';
import { ESPACE_PAR_DESSUS, MARGE_PAR_DESSUS, vueDessusSwift } from '../commun/vue-dessus.js';
import type { CarteTuilesRI } from '../../ri/tuiles.js';

const texteSwift = (t: string) => JSON.stringify(t);
const nombreSwift = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

/** `Humalis/CartesTuiles.swift` : les cartes de Tiled lues à la compilation ; `ressource` rend le nom de l'image recopiée. */
export function cartesSwift(cartes: Record<string, CarteTuilesRI> | undefined, ressource: (chemin: string) => string): string {
  const entrees = Object.entries(cartes ?? {}).map(([fichier, c]) => {
    const couches = c.couches.map((k) => `CoucheTuiles(nom: ${texteSwift(k.nom)}, visible: ${k.visible}, opacite: ${nombreSwift(k.opacite)}, donnees: ${texteSwift(k.donnees)})`);
    const jeux = c.jeux.map((j) => `JeuTuiles(premier: ${j.premier}, image: ${texteSwift(ressource(j.image))}, colonnes: ${j.colonnes}, largeurTuile: ${nombreSwift(j.largeurTuile)}, hauteurTuile: ${nombreSwift(j.hauteurTuile)}, marge: ${nombreSwift(j.marge)}, espacement: ${nombreSwift(j.espacement)})`);
    return `        ${texteSwift(fichier)}: CarteTuiles(colonnes: ${c.colonnes}, lignes: ${c.lignes}, largeurTuile: ${nombreSwift(c.largeurTuile)}, hauteurTuile: ${nombreSwift(c.hauteurTuile)}, couches: [\n            ${couches.join(',\n            ')}\n        ], jeux: [\n            ${jeux.join(',\n            ')}\n        ])`;
  });
  return `// Produit par Humalis : les cartes de Tiled des jeux, lues à la compilation.\n\nenum CartesHumalis {\n    static let toutes: [String: CarteTuiles] = ${entrees.length ? `[\n${entrees.join(',\n')}\n    ]` : '[:]'}\n}\n`;
}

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
import CoreHaptics
import ImageIO
import simd
import Observation

/// Une forme d'une scène, dans les coordonnées du monde (« r » rectangle, « c » cercle, « l » ligne, « t » texte,
/// « i » image ; niveau 2 : « k » caméra, « u » tuiles, « a » animation, « p » particules).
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
    // Niveau 2 : la caméra (fiche suivie, monde en l × h, zoom), les tuiles (la carte), l'animation (cases, vitesse),
    // les particules (nombre, durée, place dans le programme).
    var suivi: BoiteJeu? = nil
    var z = 1.0
    var carte = ""
    var ka = 1.0
    var kb = 1.0
    var vitesse = 0.0
    var nombre = 20.0
    var duree = 0.5
    var q = 0
}

/// Une particule : sa place, sa vitesse, son âge et sa durée de vie, en secondes.
struct ParticuleJeu {
    var x: Double
    var y: Double
    var vx: Double
    var vy: Double
    var age = 0.0
    var duree: Double
    var couleur: Color
}

/// Ce que « deplacer » et « rebondir » rendent : la nouvelle place (le centre d'un cercle), la vitesse, et « au_sol ».
struct MouvementJeu {
    var x: Double
    var y: Double
    var vx: Double
    var vy: Double
    var sol = false
    func vers<R>(_ f: (MouvementJeu) -> R) -> R { f(self) }
}

/// L'état d'une scène d'une image à l'autre : la caméra, son horloge (animations, particules) et ses doigts posés.
@MainActor final class EtatScene {
    var camera = (x: 0.0, y: 0.0, z: 1.0)
    var pas = 0
    var dernier: Date? = nil
    var reste = 0.0
    var graine: Int32 = 1
    var sources: [String: (derniere: Int, particules: [ParticuleJeu])] = [:]
    var orphelines: [ParticuleJeu] = []
    var poses: [(id: Int, x: Double, y: Double)] = []

    /// Le hasard des particules : le même sur chaque appareil (mulberry32), à part de celui du jeu.
    func hasard() -> Double {
        graine = graine &+ 0x6d2b79f5
        var t = UInt32(bitPattern: graine)
        t = (t ^ (t >> 15)) &* (t | 1)
        t ^= t &+ ((t ^ (t >> 7)) &* (t | 61))
        return Double(t ^ (t >> 14)) / 4294967296
    }
}

/// Une carte de Tiled lue à la compilation (Humalis/CartesTuiles.swift).
struct CarteTuiles {
    let colonnes: Int
    let lignes: Int
    let largeurTuile: Double
    let hauteurTuile: Double
    let couches: [CoucheTuiles]
    let jeux: [JeuTuiles]
}
struct CoucheTuiles {
    let nom: String
    let visible: Bool
    let opacite: Double
    let donnees: String
}
struct JeuTuiles {
    let premier: Int
    let image: String
    let colonnes: Int
    let largeurTuile: Double
    let hauteurTuile: Double
    let marge: Double
    let espacement: Double
}

/// Ce qu'une collision regarde : un rectangle (largeur, hauteur) ou un cercle (rayon) ; en 3d (niveau 3, avec z),
/// une boîte centrée (largeur, hauteur, profondeur) ou une sphère (rayon), et sa rotation (pour la caméra qui suit).
struct BoiteJeu {
    var x: Double
    var y: Double
    var largeur = 0.0
    var hauteur = 0.0
    var rayon: Double? = nil
    var z: Double? = nil
    var profondeur = 0.0
    var rotation = 0.0
}

extension BoiteJeu {
    /// Une valeur souple : un cercle si elle a un rayon, sinon un rectangle (avec z : une sphère ou une boîte).
    init(_ v: ValeurHumalis) {
        x = v["x"].enNombre
        y = v["y"].enNombre
        if case .nombre(let r) = v["rayon"] { rayon = r } else {
            largeur = v["largeur"].enNombre
            hauteur = v["hauteur"].enNombre
        }
        if case .nombre(let zz) = v["z"] { z = zz; profondeur = v["profondeur"].enNombre }
        if case .nombre(let r) = v["rotation"] { rotation = r }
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
    // Les places sont gardées dans les coordonnées de la scène à l'écran ; la caméra les rend dans celles du monde.
    static var doigts: [String: (pose: Bool, x: Double, y: Double)] = [:]
    static var etats: [String: EtatScene] = [:]
    static func etat(_ id: String) -> EtatScene {
        if let e = etats[id] { return e }
        let e = EtatScene()
        etats[id] = e
        return e
    }
    static func dansLeMonde(_ id: String, _ x: Double, _ y: Double) -> (x: Double, y: Double) {
        let c = etat(id).camera
        return (c.x + x / c.z, c.y + y / c.z)
    }
    static func sceneTouchee(_ id: String) -> Bool { doigts[id]?.pose ?? false }
    static func point(_ id: String) -> (x: Double, y: Double) {
        let d = doigts[id] ?? (false, 0, 0)
        return dansLeMonde(id, d.x, d.y)
    }
    /// « pour chaque doigt sur "niveau" » : les doigts posés (la souris enfoncée compte pour un), dans l'ordre de la pose.
    static func doigtsPoses(_ id: String) -> [(x: Double, y: Double)] {
        etat(id).poses.map { dansLeMonde(id, $0.x, $0.y) }
    }
    static func poser(_ id: String, _ numero: Int, _ x: Double, _ y: Double) {
        let e = etat(id)
        if let i = e.poses.firstIndex(where: { $0.id == numero }) { e.poses[i] = (numero, x, y) } else { e.poses.append((numero, x, y)) }
        doigts[id] = (true, x, y)
    }
    static func lever(_ id: String, _ numero: Int) {
        let e = etat(id)
        e.poses.removeAll { $0.id == numero }
        doigts[id]?.pose = !e.poses.isEmpty
    }

    // ─── Déplacer, rebondir (niveau 2) ───
    static var cartes: [String: CarteTuiles] { CartesHumalis.toutes }
    static var grilles: [String: [Int32]] = [:]
    static var placesDesCartes: [String: (x: Double, y: Double)] = [:]
    static func cases(_ fichier: String, _ i: Int, _ couche: CoucheTuiles) -> [Int32] {
        let cle = "\(fichier)\u{0}\(i)"
        if let g = grilles[cle] { return g }
        let g = couche.donnees.split(separator: ",").map { Int32($0) ?? 0 }
        grilles[cle] = g
        return g
    }
    /// Le coin et la taille d'une boîte : un rectangle, ou le carré autour d'un cercle.
    nonisolated static func coin(_ b: BoiteJeu) -> (x: Double, y: Double, l: Double, h: Double) {
        if let r = b.rayon { return (b.x - r, b.y - r, 2 * r, 2 * r) }
        return (b.x, b.y, b.largeur, b.hauteur)
    }
    /// « deplacer heros sans traverser la couche "murs" de "niveau1.tmj" » : avance en x, puis en y, sans entrer dans une case pleine.
    static func deplacer(_ boite: BoiteJeu, vx vxDepart: Double, vy vyDepart: Double, carte fichier: String, couche nom: String) -> MouvementJeu {
        var (x, y, l, h) = coin(boite)
        var vx = vxDepart, vy = vyDepart
        let fin = { (x: Double, y: Double, vx: Double, vy: Double, sol: Bool) -> MouvementJeu in
            MouvementJeu(x: boite.rayon != nil ? x + l / 2 : x, y: boite.rayon != nil ? y + h / 2 : y, vx: vx, vy: vy, sol: sol)
        }
        guard let carte = cartes[fichier], let i = carte.couches.firstIndex(where: { $0.nom == nom }) else {
            print("Humalis : la carte « \(fichier) » n’a pas de couche « \(nom) ».")
            return fin(x, y, vx, vy, false)
        }
        let grille = cases(fichier, i, carte.couches[i])
        let place = placesDesCartes[fichier] ?? (0, 0)
        let tl = carte.largeurTuile, th = carte.hauteurTuile
        func pleine(_ c: Int, _ r: Int) -> Bool { c >= 0 && r >= 0 && c < carte.colonnes && r < carte.lignes && grille[r * carte.colonnes + c] != 0 }
        func colonne(_ x: Double) -> Int { Int(((x - place.x) / tl).rounded(.down)) }
        func rangee(_ y: Double) -> Int { Int(((y - place.y) / th).rounded(.down)) }
        func derniereColonne(_ x: Double) -> Int { Int(((x - place.x) / tl).rounded(.up)) - 1 }
        func derniereRangee(_ y: Double) -> Int { Int(((y - place.y) / th).rounded(.up)) - 1 }
        let ecart = 1.0 / 60.0
        if vx != 0 {
            let nx = x + vx * ecart
            let r0 = rangee(y), r1 = derniereRangee(y + h)
            func pleineDans(_ c: Int) -> Bool { r0 <= r1 && (r0...r1).contains { pleine(c, $0) } }
            var arret: Double? = nil
            if vx > 0 {
                var c = derniereColonne(x + l) + 1
                while c <= derniereColonne(nx + l) { if pleineDans(c) { arret = Double(c) * tl + place.x - l; break }; c += 1 }
            } else {
                var c = colonne(x) - 1
                while c >= colonne(nx) { if pleineDans(c) { arret = Double(c + 1) * tl + place.x; break }; c -= 1 }
            }
            if let arret { x = arret; vx = 0 } else { x = nx }
        }
        var sol = false
        if vy != 0 {
            let ny = y + vy * ecart
            let c0 = colonne(x), c1 = derniereColonne(x + l)
            func pleineDans(_ r: Int) -> Bool { c0 <= c1 && (c0...c1).contains { pleine($0, r) } }
            var arret: Double? = nil
            if vy > 0 {
                var r = derniereRangee(y + h) + 1
                while r <= derniereRangee(ny + h) { if pleineDans(r) { arret = Double(r) * th + place.y - h; break }; r += 1 }
            } else {
                var r = rangee(y) - 1
                while r >= rangee(ny) { if pleineDans(r) { arret = Double(r + 1) * th + place.y; break }; r -= 1 }
            }
            if let arret { y = arret; sol = vy > 0; vy = 0 } else { y = ny }
        }
        return fin(x, y, vx, vy, sol)
    }
    /// « rebondir balle sur raquette » : sortie par le côté le moins enfoncé, la vitesse change de signe sur cet axe.
    nonisolated static func rebondir(_ boite: BoiteJeu, vx vxDepart: Double, vy vyDepart: Double, sur obstacle: BoiteJeu) -> MouvementJeu {
        var a = coin(boite)
        let o = coin(obstacle)
        var vx = vxDepart, vy = vyDepart
        let ex = min(a.x + a.l - o.x, o.x + o.l - a.x)
        let ey = min(a.y + a.h - o.y, o.y + o.h - a.y)
        if ex >= 0 && ey >= 0 {
            if ex < ey {
                if a.x + a.l / 2 < o.x + o.l / 2 { a.x = o.x - a.l; vx = -abs(vx) } else { a.x = o.x + o.l; vx = abs(vx) }
            } else if a.y + a.h / 2 < o.y + o.h / 2 { a.y = o.y - a.h; vy = -abs(vy) } else { a.y = o.y + o.h; vy = abs(vy) }
        }
        return MouvementJeu(x: boite.rayon != nil ? a.x + a.l / 2 : a.x, y: boite.rayon != nil ? a.y + a.h / 2 : a.y, vx: vx, vy: vy)
    }

    // ─── La vibration (niveau 2) ───
    static var moteursVibration: [CHHapticEngine] = []
    static func vibrer(_ duree: Double, _ numero: Int = 1) {
        let liste = GCController.controllers().filter { $0.extendedGamepad != nil }
        guard numero >= 1, numero <= liste.count, let haptique = liste[numero - 1].haptics, let moteur = haptique.createEngine(withLocality: .default) else { return }
        let secondes = max(0, min(5, duree))
        do {
            try moteur.start()
            let evenement = CHHapticEvent(eventType: .hapticContinuous, parameters: [CHHapticEventParameter(parameterID: .hapticIntensity, value: 0.8)], relativeTime: 0, duration: secondes)
            try moteur.makePlayer(with: try CHHapticPattern(events: [evenement], parameters: [])).start(atTime: 0)
            moteursVibration.append(moteur)
            Task { @MainActor in
                try? await Task.sleep(for: .seconds(secondes + 0.1))
                try? await moteur.stop()
                moteursVibration.removeAll { $0 === moteur }
            }
        } catch {}
    }

    // ─── Les collisions ───
    /// La physique (niveau 4, Humalis/Physique.swift) : « touche » devient un vrai contact quand les deux fiches sont des corps.
    nonisolated(unsafe) static var contacts: ((BoiteJeu, BoiteJeu) -> Bool?)?

    nonisolated static func collision(_ a: BoiteJeu, _ b: BoiteJeu) -> Bool {
        if let za = a.z, let zb = b.z {
            if let contact = contacts?(a, b) { return contact }
            // En 3d : des boîtes centrées ou des sphères.
            let pa = [a.x, a.y, za], pb = [b.x, b.y, zb]
            if let ra = a.rayon, let rb = b.rayon {
                var somme = 0.0
                for i in 0..<3 { somme += (pa[i] - pb[i]) * (pa[i] - pb[i]) }
                return somme <= (ra + rb) * (ra + rb)
            }
            if a.rayon != nil || b.rayon != nil {
                let (s, k, ps, pk) = a.rayon != nil ? (a, b, pa, pb) : (b, a, pb, pa)
                let e = [k.largeur / 2, k.hauteur / 2, k.profondeur / 2]
                var somme = 0.0
                for i in 0..<3 { let c = max(pk[i] - e[i], min(ps[i], pk[i] + e[i])); somme += (ps[i] - c) * (ps[i] - c) }
                return somme <= s.rayon! * s.rayon!
            }
            let ea = [a.largeur / 2, a.hauteur / 2, a.profondeur / 2], eb = [b.largeur / 2, b.hauteur / 2, b.profondeur / 2]
            return (0..<3).allSatisfy { abs(pa[$0] - pb[$0]) <= ea[$0] + eb[$0] }
        }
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

    // ─── La souris (niveau 3) ───
    // Le mouvement s'accumule entre deux pas ; le premier pas d'une image le prend (0,2 degré par point).
    static var sourisCumul = (x: 0.0, y: 0.0)
    static var sourisPas = (x: 0.0, y: 0.0)
    static func prendreLaSouris(_ premier: Bool) {
        sourisPas = premier ? sourisCumul : (0, 0)
        if premier { sourisCumul = (0, 0) }
    }
    static func souris(_ axe: String) -> Double { (axe == "horizontal" ? sourisPas.x : sourisPas.y) * 0.2 }

    /// L'écouteur d'une scène 3d : la balance et le volume d'un son venu d'une fiche (niveau 3).
    static var ecouteur: ((BoiteJeu) -> (balance: Double, volume: Double))?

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
    /// Le son 3d (niveau 5G) : un son « depuis » une fiche, placé dans l'espace ; faux s'il n'a pas pu l'être.
    static var sonSpatial: ((SourceMedia, Double, BoiteJeu) -> Bool)?
    static func jouerSon(_ source: SourceMedia, volume: Double = 1, depuis: BoiteJeu? = nil) {
        if let depuis, let sonSpatial, sonSpatial(source, volume, depuis) { return }
        guard let url = url(source) else { print("Humalis : le son est introuvable dans l'application."); return }
        preparerSon()
        joueurs.removeAll { !$0.isPlaying }
        // « depuis voiture » : la balance et la baisse avec la distance, calculées par Humalis (les mêmes partout).
        let place = depuis.flatMap { d in ecouteur?(d) } ?? (balance: 0, volume: 1)
        let jouer = { (joueur: AVAudioPlayer?) in
            guard let joueur else { return }
            joueur.pan = Float(max(-1, min(1, place.balance)))
            joueur.volume = Float(max(0, min(1, volume)) * place.volume)
            joueur.play()
            joueurs.append(joueur)
        }
        if url.isFileURL { jouer(try? AVAudioPlayer(contentsOf: url)); return }
        if let donnees = telecharges[url] { jouer(try? AVAudioPlayer(data: donnees)); return }
        Task { @MainActor in
            guard let (donnees, _) = try? await ReponseBorneeHumalis.lire(URLRequest(url: url)) else { return }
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
                    guard let (donnees, _) = try? await ReponseBorneeHumalis.lire(URLRequest(url: url)) else { return }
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
    /// "#rrggbb" (ou "#rgb") en trois nombres de 0 à 1 ; nil pour une couleur fausse (dite une fois).
    static func couleurRVB(_ texte: String) -> (Float, Float, Float)? {
        var h = texte.trimmingCharacters(in: .whitespaces)
        guard h.hasPrefix("#") else { _ = couleur(texte); return nil }
        h.removeFirst()
        if h.count == 3 { h = h.map { "\($0)\($0)" }.joined() }
        guard h.count == 6, let n = UInt32(h, radix: 16) else { _ = couleur(texte); return nil }
        return (Float((n >> 16) & 0xff) / 255, Float((n >> 8) & 0xff) / 255, Float(n & 0xff) / 255)
    }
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
    /// Les pixels d'une image (pour en découper des cases), lus une fois.
    static var pixels: [String: CGImage] = [:]
    static func pixelsDe(_ source: SourceMedia) -> CGImage? {
        guard let url = url(source), url.isFileURL else { return nil }
        let cle = url.absoluteString
        if let p = pixels[cle] { return p }
        guard let lecteur = CGImageSourceCreateWithURL(url as CFURL, nil), let p = CGImageSourceCreateImageAtIndex(lecteur, 0, nil) else { return nil }
        pixels[cle] = p
        return p
    }
    /// Un morceau d'une image, en pixels (une tuile, une case d'une bande), découpé une fois, sans lissage.
    static var morceaux: [String: Image] = [:]
    static func morceau(_ source: SourceMedia, _ x: Double, _ y: Double, _ l: Double, _ h: Double) -> Image? {
        guard let url = url(source) else { return nil }
        let cle = "\(url.absoluteString)#\(x),\(y),\(l),\(h)"
        if let m = morceaux[cle] { return m }
        guard let p = pixelsDe(source), let coupe = p.cropping(to: CGRect(x: x, y: y, width: l, height: h)) else { return nil }
        let m = Image(decorative: coupe, scale: 1).interpolation(.none)
        morceaux[cle] = m
        return m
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
            JeuHumalis.prendreLaSouris(n == 1)
            let tPas = ProcessInfo.processInfo.systemUptime * 1000.0 // @mesures
            pas()
            MesuresHumalis.commun.noterLogique(ProcessInfo.processInfo.systemUptime * 1000.0 - tPas) // @mesures
        }
        if n == 5 { reste = 0 }
    }
}

#if os(iOS)
/// Les doigts sur une scène (iPhone, iPad) : plusieurs à la fois, chacun avec son numéro.
struct DoigtsHumalis: UIViewRepresentable {
    let poser: (Int, CGPoint, CGSize) -> Void
    let lever: (Int) -> Void
    final class Vue: UIView {
        var poser: (Int, CGPoint, CGSize) -> Void = { _, _, _ in }
        var lever: (Int) -> Void = { _ in }
        override init(frame: CGRect) {
            super.init(frame: frame)
            isMultipleTouchEnabled = true
            backgroundColor = .clear
        }
        required init?(coder: NSCoder) { fatalError() }
        private func numero(_ t: UITouch) -> Int { ObjectIdentifier(t).hashValue }
        override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { for t in touches { poser(numero(t), t.location(in: self), bounds.size) } }
        override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) { for t in touches { poser(numero(t), t.location(in: self), bounds.size) } }
        override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { for t in touches { lever(numero(t)) } }
        override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { for t in touches { lever(numero(t)) } }
    }
    func makeUIView(context: Context) -> Vue { Vue(frame: .zero) }
    func updateUIView(_ vue: Vue, context: Context) {
        vue.poser = poser
        vue.lever = lever
    }
}
#endif

/// Une scène : garde les proportions écrites et suit la largeur de la page ; redessinée quand ce qu'elle lit
/// change, à chaque image d'une partie, et 60 fois par seconde si elle a des animations ou des particules.
struct SceneHumalis: View {
    let id: String
    let largeur: Double
    let hauteur: Double
    let description: String
    var fond: String? = nil
    var boucle = false
    var anime = false
    var mesurer = false // @mesures
    var touche: (() -> Void)? = nil
    let formes: () -> [FormeJeu]
    @FocusState private var focus: Bool

    var body: some View {
        // Les cases des vues de dessus (« par-dessus la scene ») : lues ici, la scène se redessine quand elles bougent.
        let cadres = CasesVueDessusHumalis.partage.cadres
        TimelineView(.animation(paused: !boucle && !anime)) { temps in
            Canvas { ctx, taille in dessiner(&ctx, taille, temps.date, cadres) }
        }
        .aspectRatio(largeur / hauteur, contentMode: .fit)
        .frame(maxWidth: .infinity)
        .clipped()
        .overlay {
            GeometryReader { g in
                #if os(iOS)
                DoigtsHumalis(
                    poser: { numero, p, taille in
                        let etait = JeuHumalis.doigts[id]?.pose ?? false
                        JeuHumalis.poser(id, numero, p.x * largeur / max(1, taille.width), p.y * hauteur / max(1, taille.height))
                        if !etait { touche?() }
                    },
                    lever: { JeuHumalis.lever(id, $0) }
                )
                #else
                Color.clear
                    .contentShape(Rectangle())
                    .gesture(
                        DragGesture(minimumDistance: 0)
                            .onChanged { v in
                                let etait = JeuHumalis.doigts[id]?.pose ?? false
                                JeuHumalis.poser(id, 0, v.location.x * largeur / max(1, g.size.width), v.location.y * hauteur / max(1, g.size.height))
                                if !etait { touche?() }
                            }
                            .onEnded { _ in JeuHumalis.lever(id, 0) }
                    )
                #endif
            }
        }
        .focusable()
        .focusEffectDisabled()
        .focused($focus)
        .onKeyPress(phases: [.down, .repeat, .up]) { JeuHumalis.clavier($0) }
        .onAppear { focus = true }
        .onDisappear {
            JeuHumalis.doigts[id]?.pose = false
            JeuHumalis.etat(id).poses.removeAll()
            JeuHumalis.tenues.removeAll()
        }
        .accessibilityElement()
        .accessibilityLabel(description)
        .accessibilityAddTraits(.isImage)
        .accessibilityIdentifier(id)
    }

    /// La caméra : le coin du monde montré en haut à gauche, et le zoom. Sans caméra, le monde est la scène.
    private func camera(_ liste: [FormeJeu]) -> (x: Double, y: Double, z: Double) {
        guard let cam = liste.last(where: { $0.genre == "k" }), let suivi = cam.suivi else { return (0, 0, 1) }
        let z = max(0.01, cam.z)
        let vl = largeur / z, vh = hauteur / z
        let b = JeuHumalis.coin(suivi)
        func borne(_ centre: Double, _ vue: Double, _ monde: Double) -> Double { monde <= vue ? (monde - vue) / 2 : max(0, min(monde - vue, centre - vue / 2)) }
        return (borne(b.x + b.l / 2, vl, cam.l), borne(b.y + b.h / 2, vh, cam.h), z)
    }

    /// Un pas de la scène (60 par seconde) : les sources lancent leurs gerbes, les particules vivent.
    private func avancer(_ etat: EtatScene, _ liste: [FormeJeu]) {
        etat.pas += 1
        var vues = Set<String>()
        var compte: [Int: Int] = [:]
        for f in liste where f.genre == "p" {
            let rang = compte[f.q, default: 0]
            compte[f.q] = rang + 1
            let cle = "\(f.q):\(rang)"
            vues.insert(cle)
            var source = etat.sources[cle] ?? (derniere: Int.min / 2, particules: [])
            let duree = max(1.0 / 60.0, f.duree)
            if Double(etat.pas - source.derniere) >= duree * 60, let couleur = JeuHumalis.couleur(f.couleur ?? "#ffffff") {
                source.derniere = etat.pas
                let n = max(0, min(1000, Int(f.nombre.rounded(.down))))
                for _ in 0..<n {
                    let angle = etat.hasard() * Double.pi * 2
                    let vitesse = 60 + etat.hasard() * 120
                    source.particules.append(ParticuleJeu(x: f.x, y: f.y, vx: cosinusExactHumalis(angle) * vitesse, vy: sinusExactHumalis(angle) * vitesse, duree: duree, couleur: couleur))
                }
            }
            etat.sources[cle] = source
        }
        for (cle, source) in etat.sources where !vues.contains(cle) {
            etat.orphelines.append(contentsOf: source.particules)
            etat.sources[cle] = nil
        }
        func vivre(_ liste: inout [ParticuleJeu]) {
            for i in liste.indices {
                liste[i].x += liste[i].vx / 60
                liste[i].y += liste[i].vy / 60
                liste[i].age += 1.0 / 60.0
            }
            liste.removeAll { $0.age >= $0.duree }
        }
        for cle in etat.sources.keys { vivre(&etat.sources[cle]!.particules) }
        vivre(&etat.orphelines)
    }

    private func peindre(_ c: inout GraphicsContext, _ particules: [ParticuleJeu]) {
        for p in particules {
            var k = c
            k.opacity = max(0, 1 - p.age / p.duree)
            k.fill(Path(CGRect(x: p.x - 2, y: p.y - 2, width: 4, height: 4)), with: .color(p.couleur))
        }
    }

    /// Les tuiles visibles d'une carte de Tiled, couche après couche.
    private func tuiles(_ c: inout GraphicsContext, _ f: FormeJeu, _ cam: (x: Double, y: Double, l: Double, h: Double), _ pixel: Double) {
        guard let carte = JeuHumalis.cartes[f.carte] else { return }
        let tl = carte.largeurTuile, th = carte.hauteurTuile
        let vl = cam.l, vh = cam.h
        let plusHaute = carte.jeux.map { Int(($0.hauteurTuile / th).rounded(.up)) - 1 }.max() ?? 0
        let c0 = max(0, Int(((cam.x - f.x) / tl).rounded(.down))), c1 = min(carte.colonnes - 1, Int(((cam.x + vl - f.x) / tl).rounded(.down)))
        let r0 = max(0, Int(((cam.y - f.y) / th).rounded(.down))), r1 = min(carte.lignes - 1, Int(((cam.y + vh - f.y) / th).rounded(.down)) + max(0, plusHaute))
        guard c0 <= c1, r0 <= r1 else { return }
        for (i, couche) in carte.couches.enumerated() where couche.visible && couche.opacite > 0 {
            let cases = JeuHumalis.cases(f.carte, i, couche)
            var k = c
            k.opacity = couche.opacite
            for r in r0...r1 {
                for col in c0...c1 {
                    let n = Int(cases[r * carte.colonnes + col])
                    guard n != 0, let jeu = carte.jeux.last(where: { $0.premier <= n }) else { continue }
                    let rang = n - jeu.premier
                    let sx = jeu.marge + Double(rang % jeu.colonnes) * (jeu.largeurTuile + jeu.espacement)
                    let sy = jeu.marge + Double(rang / jeu.colonnes) * (jeu.hauteurTuile + jeu.espacement)
                    guard let image = JeuHumalis.morceau(.locale(jeu.image), sx, sy, jeu.largeurTuile, jeu.hauteurTuile) else { continue }
                    // Un pixel d'écran de plus : pas de fine ligne entre deux tuiles voisines.
                    k.draw(image, in: CGRect(x: f.x + Double(col) * tl, y: f.y + Double(r + 1) * th - jeu.hauteurTuile, width: jeu.largeurTuile + pixel, height: jeu.hauteurTuile + pixel))
                }
            }
        }
    }

    private func dessiner(_ ctx: inout GraphicsContext, _ taille: CGSize, _ maintenant: Date, _ cadres: [String: CGRect]) {
        let tDessin = mesurer ? ProcessInfo.processInfo.systemUptime * 1000.0 : 0.0 // @mesures
        let base = ctx
        let etat = JeuHumalis.etat(id)
        let liste = formes()
        etat.camera = camera(liste)
        for f in liste where f.genre == "u" { JeuHumalis.placesDesCartes[f.carte] = (f.x, f.y) }
        // L'horloge de la scène : 60 pas par seconde, 5 au plus par image affichée.
        if anime {
            if let dernier = etat.dernier {
                etat.reste += min(maintenant.timeIntervalSince(dernier) * 1000, 1000.0 / 60.0 * 5)
                var n = 0
                while etat.reste >= 1000.0 / 60.0 - 0.001 && n < 5 {
                    etat.reste -= 1000.0 / 60.0
                    n += 1
                    avancer(etat, liste)
                }
                if n == 5 { etat.reste = 0 }
            }
            etat.dernier = maintenant
        }
        let echelle = taille.width / largeur
        ctx.scaleBy(x: echelle, y: echelle)
        if let fond, let c = JeuHumalis.couleur(fond) {
            ctx.fill(Path(CGRect(x: 0, y: 0, width: largeur, height: hauteur)), with: .color(c))
        }
        let cam = etat.camera
        ctx.scaleBy(x: cam.z, y: cam.z)
        ctx.translateBy(x: -cam.x, y: -cam.y)
        peindreFormes(&ctx, liste, etat, (cam.x, cam.y, largeur / cam.z, hauteur / cam.z), 1 / max(0.01, echelle * cam.z))
        if !etat.orphelines.isEmpty { peindre(&ctx, etat.orphelines) }
        vuesDessus(base, taille, liste, etat, cadres)
        // @mesures:debut
        if mesurer {
            let appels = liste.filter { $0.genre != "k" && $0.genre != "d" }.count
            MesuresHumalis.commun.enregistrerImage(id: id, dessinMs: ProcessInfo.processInfo.systemUptime * 1000.0 - tDessin, appels: appels, triangles: 0, texturesOctets: 0)
        }
        // @mesures:fin
    }

    /// Les vues de dessus (I3) : toute la scène (ou le monde de la caméra) réduite dans sa case, et un cadre blanc
    /// autour de ce que voit la caméra. La case est posée par « par-dessus la scene » (CaseVueDessusHumalis).
    private func vuesDessus(_ base: GraphicsContext, _ taille: CGSize, _ liste: [FormeJeu], _ etat: EtatScene, _ cadres: [String: CGRect]) {
        let monde = liste.last(where: { $0.genre == "k" })
        let ml = max(1, monde?.l ?? largeur), mh = max(1, monde?.h ?? hauteur)
        let cam = etat.camera
        for f in liste where f.genre == "d" {
            guard let n = cadres["\(id)#\(f.q)"] else { continue }
            let r = CGRect(x: n.minX * taille.width, y: n.minY * taille.height, width: n.width * taille.width, height: n.height * taille.height)
            guard r.width > 0, r.height > 0 else { continue }
            var k = base
            k.clip(to: Path(r))
            let couleurFond = fond.flatMap { JeuHumalis.couleur($0) } ?? Color(red: 0.063, green: 0.078, blue: 0.1, opacity: 0.72)
            k.fill(Path(r), with: .color(couleurFond))
            let s = min(r.width / ml, r.height / mh)
            k.translateBy(x: r.minX + (r.width - ml * s) / 2, y: r.minY + (r.height - mh * s) / 2)
            k.scaleBy(x: s, y: s)
            peindreFormes(&k, liste, etat, (0, 0, ml, mh), 1 / max(0.01, s))
            if !etat.orphelines.isEmpty { peindre(&k, etat.orphelines) }
            k.stroke(Path(CGRect(x: cam.x, y: cam.y, width: largeur / cam.z, height: hauteur / cam.z)), with: .color(.white), lineWidth: 2 / s)
        }
    }

    /// Les formes, dans l'ordre du dessin, dans le repère déjà posé ; « vue » : ce qui est visible (pour les tuiles).
    private func peindreFormes(_ ctx: inout GraphicsContext, _ liste: [FormeJeu], _ etat: EtatScene, _ vue: (x: Double, y: Double, l: Double, h: Double), _ pixel: Double) {
        var rangs: [Int: Int] = [:]
        for f in liste {
            if f.genre == "k" || f.genre == "d" { continue }
            if f.genre == "u" {
                tuiles(&ctx, f, vue, pixel)
                continue
            }
            if f.genre == "p" {
                let rang = rangs[f.q, default: 0]
                rangs[f.q] = rang + 1
                if let source = etat.sources["\(f.q):\(rang)"] { peindre(&ctx, source.particules) }
                continue
            }
            var c = ctx
            c.opacity = max(0, min(1, f.opacite))
            if f.angle != 0 {
                let centre: CGPoint = f.genre == "r" || f.genre == "i" || f.genre == "a" ? CGPoint(x: f.x + f.l / 2, y: f.y + f.h / 2) : f.genre == "l" ? CGPoint(x: (f.x + f.x2) / 2, y: (f.y + f.y2) / 2) : CGPoint(x: f.x, y: f.y)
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
            case "a":
                // Une bande d'images : chaque case a les proportions de la taille écrite.
                guard let source = f.source, let pixels = JeuHumalis.pixelsDe(source), f.l > 0, f.h > 0 else { continue }
                let cote = Double(pixels.height) * f.l / f.h
                let total = max(1, Int(Double(pixels.width) / cote + 1e-6))
                let a = max(1, Int(f.ka.rounded(.down)))
                let b = max(a, Int(f.kb.rounded(.down)))
                let k = min(total, a + Int((Double(etat.pas) * max(0, f.vitesse) / 60).rounded(.down)) % (b - a + 1))
                guard let image = JeuHumalis.morceau(source, Double(k - 1) * cote, 0, cote, Double(pixels.height)) else { continue }
                c.draw(image, in: CGRect(x: f.x, y: f.y, width: f.l, height: f.h))
            default:
                continue
            }
        }
    }
}

// ─── L'interface par-dessus une scène (I1 à I3) ───

${vueDessusSwift()}
/// Les cases des vues de dessus posées à l'écran : « <id de la scène>#<rang> » → leur cadre, en parts de la scène.
@MainActor @Observable final class CasesVueDessusHumalis {
    static let partage = CasesVueDessusHumalis()
    var cadres: [String: CGRect] = [:]
}

private struct TailleSceneHumalis: EnvironmentKey { static let defaultValue = CGSize.zero }
extension EnvironmentValues {
    /// La taille de la scène à l'écran, pour les éléments de « par-dessus la scene ».
    var tailleSceneHumalis: CGSize {
        get { self[TailleSceneHumalis.self] }
        set { self[TailleSceneHumalis.self] = newValue }
    }
}

/// « par-dessus la scene » : posé en .overlay sur la scène, hors de son élément d'accessibilité (VoiceOver lit chaque
/// élément). Une marge de ${MARGE_PAR_DESSUS} points, et au moins la zone sûre de l'écran (encoche, coins arrondis).
struct ParDessusHumalis<Contenu: View>: View {
    let scene: String
    @ViewBuilder let contenu: () -> Contenu
    var body: some View {
        GeometryReader { g in
            VStack(spacing: ${ESPACE_PAR_DESSUS}) { contenu() }
                .padding(EdgeInsets(top: max(${MARGE_PAR_DESSUS}, g.safeAreaInsets.top), leading: max(${MARGE_PAR_DESSUS}, g.safeAreaInsets.leading), bottom: max(${MARGE_PAR_DESSUS}, g.safeAreaInsets.bottom), trailing: max(${MARGE_PAR_DESSUS}, g.safeAreaInsets.trailing)))
                .frame(width: g.size.width, height: g.size.height)
                .environment(\.tailleSceneHumalis, g.size)
        }
        .coordinateSpace(name: scene)
    }
}

/// Une rangée de places : celles du haut et du bas à la hauteur de leur contenu, celle du milieu prend le reste. Le
/// contenu du milieu est posé en surcouche : s'il est plus haut que la place qui reste, il déborde sans pousser les autres.
struct RangeeHumalis<Contenu: View>: View {
    var milieu = false
    @ViewBuilder let contenu: () -> Contenu
    var body: some View {
        // Chaque rangée est un groupe pour VoiceOver : ses places y sont lues de gauche à droite (rang).
        if milieu {
            Color.clear
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .overlay { ZStack { contenu() }.accessibilityElement(children: .contain) }
        } else {
            ZStack { contenu() }
                .frame(maxWidth: .infinity)
                .accessibilityElement(children: .contain)
        }
    }
}

/// Une des neuf places : ses éléments empilés du bord vers le centre (en bas, le premier écrit est au bord).
struct PlaceHumalis<Contenu: View>: View {
    let alignement: Alignment
    /// L'ordre de lecture dans la rangée (VoiceOver) : 0 à gauche, 1 au centre, 2 à droite.
    var rang = 0
    @ViewBuilder let contenu: () -> Contenu
    @Environment(\.tailleSceneHumalis) private var tailleScene
    var body: some View {
        // Les places des côtés tiennent dans le tiers de la largeur (une barre de progression n'y prend pas toute la
        // rangée) ; celles du centre, dans toute la largeur, comme la colonne du centre du web.
        let large = max(1, tailleScene.width - ${2 * MARGE_PAR_DESSUS})
        VStack(alignment: alignement.horizontal, spacing: ${ESPACE_PAR_DESSUS}) { contenu() }
            .multilineTextAlignment(alignement.horizontal == .center ? .center : alignement.horizontal == .trailing ? .trailing : .leading)
            .frame(maxWidth: alignement.horizontal == .center ? large : large / 3, alignment: Alignment(horizontal: alignement.horizontal, vertical: .center))
            .frame(maxWidth: .infinity, maxHeight: alignement.vertical == .center ? .infinity : nil, alignment: alignement)
            .accessibilityElement(children: .contain)
            .accessibilitySortPriority(Double(3 - rang))
    }
}

/// La case d'une vue de dessus (« vue de dessus de 160 par 160 en bas a gauche ») : une part de la scène ; la scène y
/// dessine sa seconde passe. Son cadre est publié pour la scène tant qu'elle est à l'écran.
struct CaseVueDessusHumalis: View {
    let scene: String
    let rang: Int
    let largeur: Double
    let hauteur: Double
    let largeurScene: Double
    @Environment(\.tailleSceneHumalis) private var tailleScene
    var body: some View {
        let l = tailleScene.width * largeur / max(1, largeurScene)
        RoundedRectangle(cornerRadius: 4)
            .strokeBorder(Color.white.opacity(0.85), lineWidth: 2)
            .frame(width: l, height: l * hauteur / max(1, largeur))
            .background(GeometryReader { g in
                Color.clear
                    .onAppear { publier(g.frame(in: .named(scene))) }
                    .onChange(of: g.frame(in: .named(scene))) { _, cadre in publier(cadre) }
            })
            .onDisappear { CasesVueDessusHumalis.partage.cadres["\(scene)#\(rang)"] = nil }
            .accessibilityElement()
            .accessibilityLabel("Vue de dessus")
            .accessibilityAddTraits(.isImage)
    }
    private func publier(_ f: CGRect) {
        guard tailleScene.width > 0, tailleScene.height > 0 else { return }
        let n = CGRect(x: f.minX / tailleScene.width, y: f.minY / tailleScene.height, width: f.width / tailleScene.width, height: f.height / tailleScene.height)
        if CasesVueDessusHumalis.partage.cadres["\(scene)#\(rang)"] != n { CasesVueDessusHumalis.partage.cadres["\(scene)#\(rang)"] = n }
    }
}
`;
