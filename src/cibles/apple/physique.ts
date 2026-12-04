/**
 * La physique sur iPhone, iPad et Mac (niveau 4 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : `Humalis/Physique.swift`
 * appelle notre couche C sur Jolt (src/cibles/commun/physique-natif.ts), compilée dans le paquet Swift local
 * `JoltHumalis` du projet, avec les sources de Jolt.
 */
import { PHYSIQUE_CPP, PHYSIQUE_H, VERSION_JOLT } from '../commun/physique-natif.js';
import { VERSION_IOS, VERSION_MACOS } from './xcode.js';

/** Le dossier du paquet local, à côté du dossier des sources de l'application. */
export const PAQUET_JOLT = 'JoltHumalis';

export const PHYSIQUE_SWIFT = String.raw`// Produit par Humalis : la physique des scènes 3d (Jolt), par la couche C de JoltHumalis.
import Foundation
import simd
import JoltHumalis

/// Le monde d'une scène 3d qui a de la physique.
@MainActor final class MondePhysiqueHumalis: MondePhysique3d {
    private var monde: OpaquePointer?
    private var numeros: [Int: Int32] = [:]
    private static var modeles = Set<String>()
    private static var terrains = Set<String>()
    private static let genres: [String: Int32] = ["cube": 0, "sphere": 1, "plan": 2, "mod": 3, "veh": 4, "perso": 5, "terrain": 6]

    init() {
        monde = hp_monde_creer()
        JeuHumalis.contacts = { a, b in
            guard let za = a.z, let zb = b.z else { return nil }
            let c = hp_contact(a.x, a.y, za, b.x, b.y, zb)
            return c < 0 ? nil : c == 1
        }
    }

    func fermer() {
        if let monde { hp_monde_fermer(monde) }
        monde = nil
    }

    func lire(_ liste: [Forme3dJeu], _ gravite: Double, _ modele: (String) -> Modele3dHumalis?, _ terrain: (String) -> Terrain3dHumalis?) {
        guard let monde else { return }
        hp_lecture_debut(monde, gravite)
        numeros = [:]
        for (i, f) in liste.enumerated() where f.ph >= 0 {
            guard let genre = Self.genres[f.genre] else { continue }
            var cle = ""
            if genre == 3, let nom = f.modele {
                // La forme d'un modèle : donnée une fois, quand il est lu.
                if !Self.modeles.contains(nom), let m = modele(nom) {
                    let g = m.geometrie()
                    g.points.withUnsafeBufferPointer { p in g.indices.withUnsafeBufferPointer { i in hp_modele(nom, p.baseAddress, Int32(g.points.count / 3), i.baseAddress, Int32(g.indices.count)) } }
                    Self.modeles.insert(nom)
                }
                cle = nom
            } else if genre == 6, let nomT = f.terrain {
                if !Self.terrains.contains(nomT), let t = terrain(nomT) {
                    t.hauteurs.withUnsafeBufferPointer { h in hp_terrain(nomT, h.baseAddress, Int32(t.hauteurs.count), Int32(t.colonnes), Int32(t.lignes)) }
                    Self.terrains.insert(nomT)
                }
                cle = nomT
            }
            numeros[i] = hp_lecture_forme(monde, Int32(f.k), genre, Int32(f.ph), f.x, f.y, f.z, f.rx, f.ry, f.rz, f.l, f.h, f.p, f.r, f.e, f.masse, f.rebond, f.frottement, Int32(f.roues), f.rayonRoues, cle)
        }
        hp_lecture_fin(monde)
    }

    func orientation(_ i: Int) -> [Float]? {
        guard let monde, let n = numeros[i] else { return nil }
        var q = [Double](repeating: 0, count: 4)
        return hp_orientation(monde, n, &q) == 1 ? q.map { Float($0) } : nil
    }

    func camera(_ cible: SIMD3<Double>, _ oeil: SIMD3<Double>) -> SIMD3<Double> {
        guard let monde else { return oeil }
        var s = [Double](repeating: 0, count: 3)
        hp_camera(monde, cible.x, cible.y, cible.z, oeil.x, oeil.y, oeil.z, &s)
        return SIMD3(s[0], s[1], s[2])
    }

    func zonesNonChargees(_ spheres: [Double]) {
        guard let monde else { return }
        if spheres.isEmpty {
            hp_zones_non_chargees(monde, nil, 0)
        } else {
            spheres.withUnsafeBufferPointer { ptr in
                hp_zones_non_chargees(monde, ptr.baseAddress, Int32(spheres.count / 4))
            }
        }
    }
}

/// Ce que les pages appellent : le pas, la relecture d'un corps, pousser, conduire, la vitesse, un rayon.
@MainActor enum PhysiqueHumalis {
    /// Un pas de 1/60 s de chaque monde, en tête de « a chaque image ».
    static func avancer() {
        let tPhysique = ProcessInfo.processInfo.systemUptime * 1000.0 // @mesures
        hp_avancer()
        MesuresHumalis.commun.noterPhysique(ProcessInfo.processInfo.systemUptime * 1000.0 - tPhysique) // @mesures
    }

    /// La fiche, relue dans son corps (x, y, z, vitesse x, y, z, rotation, au sol) : \`ecrire\` y range ce qu'elle garde.
    static func relire<F>(_ f: F, _ x: Double, _ y: Double, _ z: Double, _ ecrire: (inout F, [Double]) -> Void) -> F {
        var e = [Double](repeating: 0, count: 8)
        guard hp_corps(x, y, z, &e) == 1 else { return f }
        var r = f
        ecrire(&r, e)
        return r
    }

    static func pousser(_ x: Double, _ y: Double, _ z: Double, _ vx: Double, _ vy: Double, _ vz: Double) { hp_pousser(x, y, z, vx, vy, vz) }
    static func force(_ x: Double, _ y: Double, _ z: Double, _ fx: Double, _ fy: Double, _ fz: Double) { hp_force(x, y, z, fx, fy, fz) }
    static func conduire(_ x: Double, _ y: Double, _ z: Double, _ acceleration: Double, _ direction: Double, _ frein: Double) { hp_conduire(x, y, z, acceleration, direction, frein) }
    static func deplacer(_ x: Double, _ y: Double, _ z: Double, _ dx: Double, _ dy: Double, _ dz: Double) { hp_deplacer(x, y, z, dx, dy, dz) }
    static func vitesse(_ x: Double, _ y: Double, _ z: Double) -> Double { hp_vitesse(x, y, z) }

    /// « ce que touche le rayon … » : touche, distance, x, y, z.
    static func rayon(_ x: Double, _ y: Double, _ z: Double, _ dx: Double, _ dy: Double, _ dz: Double, _ longueur: Double) -> (touche: Bool, distance: Double, x: Double, y: Double, z: Double) {
        var s = [Double](repeating: 0, count: 5)
        hp_rayon(x, y, z, dx, dy, dz, longueur, &s)
        return (s[0] == 1, s[1], s[2], s[3], s[4])
    }

    /// Le son 3d (niveau 5G) : vrai si un mur ou le terrain coupe le segment de l'auditeur a vers la source b.
    static func occulte(_ a: SIMD3<Double>, _ b: SIMD3<Double>) -> Bool { hp_occlusion(a.x, a.y, a.z, b.x, b.y, b.z) == 1 }
}
`;

/** Le paquet Swift local qui compile Jolt et notre couche C (C++17). */
export function paquetJolt(sources: ReadonlyMap<string, string> | undefined): Map<string, string> {
  const fichiers = new Map<string, string>();
  const racine = `${PAQUET_JOLT}/Sources/${PAQUET_JOLT}`;
  fichiers.set(`${PAQUET_JOLT}/Package.swift`, `// swift-tools-version:5.9
// Produit par Humalis : Jolt ${VERSION_JOLT} (la physique, licence MIT, https://github.com/jrouwe/JoltPhysics) et sa couche C.
import PackageDescription

let package = Package(
    name: "${PAQUET_JOLT}",
    platforms: [.iOS("${VERSION_IOS}"), .macOS("${VERSION_MACOS}")],
    products: [.library(name: "${PAQUET_JOLT}", targets: ["${PAQUET_JOLT}"])],
    targets: [
        .target(
            name: "${PAQUET_JOLT}",
            path: "Sources/${PAQUET_JOLT}",
            exclude: ["Jolt/LICENSE"],
            publicHeadersPath: "include",
            cxxSettings: [.headerSearchPath("."), .define("NDEBUG", .when(configuration: .release))],
            linkerSettings: [.linkedLibrary("c++")]
        ),
    ],
    cxxLanguageStandard: .cxx17
)
`);
  fichiers.set(`${racine}/include/physique_humalis.h`, PHYSIQUE_H);
  fichiers.set(`${racine}/physique_humalis.cpp`, PHYSIQUE_CPP);
  for (const [chemin, contenu] of sources ?? []) fichiers.set(`${racine}/${chemin}`, contenu);
  return fichiers;
}
