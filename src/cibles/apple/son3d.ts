/**
 * Le son 3d sur iPhone, iPad et Mac (niveau 5G des jeux, phrases 51 et 52) : `Humalis/Son3D.swift` appelle notre
 * couche C sur miniaudio (src/cibles/commun/son-natif.ts), compilée en Objective-C dans le paquet Swift local
 * `SonHumalis`. L'auditeur est la caméra de la scène ; gain, Doppler et murs viennent des formules communes.
 */
import { FORMULES_SON_SWIFT } from '../commun/son3d.js';
import { SON_C, SON_H, VERSION_MINIAUDIO } from '../commun/son-natif.js';
import { VERSION_IOS, VERSION_MACOS } from './xcode.js';

/** Le dossier du paquet local, à côté du dossier des sources de l'application. */
export const PAQUET_SON = 'SonHumalis';

/** `Humalis/Son3D.swift`. Avec la physique, les murs coupent le son (rayon « murs seuls » de Jolt). */
export function son3dSwift(physique: boolean): string {
  const occulte = physique
    ? 'PhysiqueHumalis.occulte(a, b)'
    : 'false';
  return `// Produit par Humalis : le son 3d des scènes (miniaudio ${VERSION_MINIAUDIO}), par la couche C de ${PAQUET_SON}.
import Foundation
import QuartzCore
import simd
import ${PAQUET_SON}
#if os(iOS)
import UIKit
#elseif os(macOS)
import AppKit
#endif

${FORMULES_SON_SWIFT}
/// Le son des scènes 3d : l'auditeur suit la caméra, chaque « son "…" … en boucle » est une source placée.
@MainActor final class Son3dHumalis {
    /// Branché au lancement de l'application (dans son init).
    static let pret: Bool = {
        Moteur3dHumalis.sonPas = { id, liste, oeil, cible in partage.pas(id, liste, oeil, cible) }
        Moteur3dHumalis.sonFin = { id in partage.fin(id) }
        JeuHumalis.sonSpatial = { source, volume, depuis in partage.ponctuel(source, volume, depuis) }
        return true
    }()
    static let partage = Son3dHumalis()

    private struct Source {
        var numero: Int32
        var place: SIMD3<Double>
        var vitesse = SIMD3<Double>(repeating: 0)
        var occlusion = 0.0
        var derriere = 0.0
        var prochainRayon = 0.0
    }
    private var ouvert: Bool?
    private var sources: [String: Source] = [:]
    private var scene: ObjectIdentifier?
    private var oeil: SIMD3<Double>?
    private var vitesseOeil = SIMD3<Double>(repeating: 0)
    private var dernier: CFTimeInterval?
    private var murs = false
    private var duree = 0.0
    private var humide = 0.0
    private var humideEnvoye = -1.0
    private var observateurs: [NSObjectProtocol] = []

    private func ouvrir() -> Bool {
        if let ouvert { return ouvert }
        JeuHumalis.preparerSon()
        let ok = hs_ouvrir() == 1
        ouvert = ok
        if !ok { print("Humalis : le son 3d n'a pas pu s'ouvrir ; les sons des scènes 3d restent muets.") }
        // L'application passe en arrière-plan : le son s'arrête, et reprend à son retour.
        let centre = NotificationCenter.default
        #if os(iOS)
        let (part, revient) = (UIApplication.willResignActiveNotification, UIApplication.didBecomeActiveNotification)
        #else
        let (part, revient) = (NSApplication.didHideNotification, NSApplication.didUnhideNotification)
        #endif
        observateurs.append(centre.addObserver(forName: part, object: nil, queue: .main) { _ in hs_pause(1) })
        observateurs.append(centre.addObserver(forName: revient, object: nil, queue: .main) { _ in hs_pause(0) })
        return ok
    }

    /// Les octets d'un son de l'application, donnés une fois à miniaudio.
    private func charger(_ nom: String) -> Bool {
        if hs_connu(nom) == 1 { return true }
        guard let url = Bundle.main.url(forResource: nom, withExtension: nil), let donnees = try? Data(contentsOf: url) else {
            print("Humalis : le son « \\(nom) » est introuvable dans l'application.")
            return false
        }
        return donnees.withUnsafeBytes { o in hs_donnees(nom, o.baseAddress, Int32(donnees.count)) == 1 }
    }

    private func occulte(_ a: SIMD3<Double>, _ b: SIMD3<Double>) -> Bool { ${occulte} }

    private func toutArreter() {
        for s in sources.values { hs_arreter(s.numero, FormulesSonHumalis.fonduArret) }
        sources = [:]
    }

    /// Chaque image d'une scène 3d : la caméra, les sources lues, l'acoustique.
    func pas(_ id: ObjectIdentifier, _ liste: [Forme3dJeu], _ o: SIMD3<Double>, _ cible: SIMD3<Double>) {
        // Une seule scène 3d s'entend à la fois : la première qui joue, jusqu'à ce qu'elle parte.
        if let scene, scene != id { return }
        let aDuSon = liste.contains { $0.genre == "son" || $0.genre == "acoustique" }
        if scene == nil && !aDuSon { return }
        guard ouvrir() else { return }
        scene = id
        let maintenant = CACurrentMediaTime()
        let dt = min(0.25, max(1.0 / 240, dernier.map { maintenant - $0 } ?? 1.0 / 60))
        dernier = maintenant
        if let ancien = oeil { vitesseOeil += ((o - ancien) / dt - vitesseOeil) * FormulesSonHumalis.lissageVitesse }
        oeil = o
        let avant = cible - o
        hs_ecouteur(o.x, o.y, o.z, avant.x, avant.y, avant.z)

        // L'acoustique du lieu : la traîne change aussitôt, sa force glisse en une seconde.
        let acoustique = liste.first { $0.genre == "acoustique" }
        murs = acoustique?.murs ?? false
        let reglages = acoustique.map { FormulesSonHumalis.reglagesAcoustique($0.ambiance ?? "exterieur", $0.reverberation) } ?? (duree: duree, humide: 0.0)
        duree = reglages.duree
        humide += (reglages.humide - humide) * (1 - exp(-dt * 3 / FormulesSonHumalis.transitionAcoustique))
        if abs(humide - humideEnvoye) > 0.001 || (humide == 0) != (humideEnvoye == 0) {
            hs_acoustique(duree, humide)
            humideEnvoye = humide
        }

        var vus = Set<String>()
        var rangs: [String: Int] = [:]
        for f in liste where f.genre == "son" {
            guard let nom = f.son else { continue }
            let base = "\\(f.k)|\\(nom)"
            let rang = rangs[base, default: 0]
            rangs[base] = rang + 1
            let cle = "\\(base)#\\(rang)"
            let p = f.suivi.map { SIMD3($0.x, $0.y, $0.z ?? 0) } ?? SIMD3(f.x, f.y, f.z)
            var s: Source
            if let deja = sources[cle] {
                s = deja
                s.vitesse += ((p - s.place) / dt - s.vitesse) * FormulesSonHumalis.lissageVitesse
                s.place = p
            } else {
                guard charger(nom) else { continue }
                let numero = hs_source(nom)
                if numero < 0 { continue }
                s = Source(numero: numero, place: p)
            }
            vus.insert(cle)
            let portee = f.portee > 0 ? f.portee : FormulesSonHumalis.porteeDefaut
            let distance = simd_length(p - o)
            // Les murs : un rayon caméra → source dix fois par seconde, et un glissement de 0,15 s.
            if murs && distance < portee {
                s.prochainRayon -= dt
                if s.prochainRayon <= 0 { s.prochainRayon = 0.1; s.derriere = occulte(o, p) ? 1 : 0 }
            } else {
                s.derriere = 0
            }
            s.occlusion += (s.derriere - s.occlusion) * min(1, dt / FormulesSonHumalis.lissageOcclusion)
            let gain = FormulesSonHumalis.gainDistance(distance, portee) * max(0, min(1, f.volume)) * (1 - (1 - FormulesSonHumalis.gainOcclusion) * s.occlusion)
            let coupure = FormulesSonHumalis.coupureLibre * pow(FormulesSonHumalis.coupureOcclusion / FormulesSonHumalis.coupureLibre, s.occlusion)
            let hauteur = FormulesSonHumalis.hauteurDoppler(p, s.vitesse, o, vitesseOeil)
            hs_regler(s.numero, p.x, p.y, p.z, gain, hauteur, coupure)
            sources[cle] = s
        }
        // Une ligne disparue (un « si ») : un fondu de 50 ms, sans claquement.
        for (cle, s) in sources where !vus.contains(cle) {
            hs_arreter(s.numero, FormulesSonHumalis.fonduArret)
            sources[cle] = nil
        }
    }

    /// La scène part : ses sons s'éteignent en fondu, la réverbération aussi.
    func fin(_ id: ObjectIdentifier) {
        guard scene == id else { return }
        toutArreter()
        scene = nil
        oeil = nil
        dernier = nil
        vitesseOeil = SIMD3(repeating: 0)
        humide = 0
        humideEnvoye = 0
        hs_acoustique(duree, 0)
    }

    /// « jouer le son "choc.wav" depuis caisse » dans une scène 3d : placé dans l'espace, une fois.
    func ponctuel(_ source: SourceMedia, _ volume: Double, _ depuis: BoiteJeu) -> Bool {
        guard let o = oeil, case .locale(let nom) = source, ouvrir(), charger(nom) else { return false }
        let p = SIMD3(depuis.x, depuis.y, depuis.z ?? 0)
        let derriere = murs && occulte(o, p)
        let gain = FormulesSonHumalis.gainPonctuel(simd_length(p - o)) * max(0, min(1, volume)) * (derriere ? FormulesSonHumalis.gainOcclusion : 1)
        hs_ponctuel(nom, p.x, p.y, p.z, gain, derriere ? FormulesSonHumalis.coupureOcclusion : FormulesSonHumalis.coupureLibre)
        return true
    }
}
`;
}

/** Le paquet Swift local qui compile miniaudio et notre couche C (en Objective-C, comme miniaudio le demande sur iOS). */
export function paquetSon(sources: ReadonlyMap<string, string> | undefined): Map<string, string> {
  const fichiers = new Map<string, string>();
  const racine = `${PAQUET_SON}/Sources/${PAQUET_SON}`;
  // Les licences, et le nœud de réverbération que son_humalis.m inclut déjà (sinon ses fonctions seraient en double).
  const exclus = [...(sources?.keys() ?? [])].filter((c) => /(^|\/)LICENSE$/.test(c) || c.endsWith('ma_reverb_node.c'));
  fichiers.set(`${PAQUET_SON}/Package.swift`, `// swift-tools-version:5.9
// Produit par Humalis : miniaudio ${VERSION_MINIAUDIO} (le son 3d, licence MIT-0 ou domaine public, https://miniaud.io) et sa couche C.
import PackageDescription

let package = Package(
    name: "${PAQUET_SON}",
    platforms: [.iOS("${VERSION_IOS}"), .macOS("${VERSION_MACOS}")],
    products: [.library(name: "${PAQUET_SON}", targets: ["${PAQUET_SON}"])],
    targets: [
        .target(
            name: "${PAQUET_SON}",
            path: "Sources/${PAQUET_SON}",
            exclude: [${exclus.map((c) => JSON.stringify(c)).join(', ')}],
            publicHeadersPath: "include",
            cSettings: [.headerSearchPath("."), .define("NDEBUG", .when(configuration: .release))],
            linkerSettings: [.linkedFramework("CoreAudio", .when(platforms: [.macOS])), .linkedFramework("AudioToolbox"), .linkedFramework("AVFoundation"), .linkedFramework("CoreFoundation")]
        ),
    ]
)
`);
  fichiers.set(`${racine}/include/son_humalis.h`, SON_H);
  fichiers.set(`${racine}/son_humalis.m`, SON_C);
  for (const [chemin, contenu] of sources ?? []) fichiers.set(`${racine}/${chemin}`, contenu);
  return fichiers;
}
