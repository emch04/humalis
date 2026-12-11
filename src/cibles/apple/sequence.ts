/**
 * Lecteur déterministe de séquences pour Apple / Swift (`Humalis/Sequence3D.swift`, Zone 8, U4).
 *
 * Émis uniquement quand l'application emploie au moins une `sequence` : zéro octet changé sinon.
 * Même calcul exact (courbe douce, Catmull-Rom, orbite `sinusExactHumalis`/`cosinusExactHumalis`,
 * focale `arcTangenteExactHumalis`) que `sequence-calcul.ts`, `sequence-web.ts` et `humalis_sequence.gd`.
 */
import type { Valeur } from '../../ri/types.js';
import type { CibleRegardRI, SequenceRI } from '../../ri/sequences.js';
import { chaineSwift } from './noms.js';

export const SEQUENCE_SWIFT = String.raw`// Produit par Humalis : lecteur déterministe de séquences cinématographiques (Zone 8, U4).
import Foundation

struct RegardSequenceHumalis {
    let cibleNom: String?
    let lirePoint: () -> SIMD3<Double>
}

enum MouvementCameraSequence {
    case deplacement(de: () -> SIMD3<Double>, vers: () -> SIMD3<Double>, regardant: RegardSequenceHumalis, douce: Bool)
    case chemin(points: () -> [SIMD3<Double>], regardant: RegardSequenceHumalis, douce: Bool)
    case orbite(autour: RegardSequenceHumalis, rayon: Double, hauteur: () -> Double, a1: () -> Double, a2: () -> Double, douce: Bool)
}

struct DeplacementObjetSequence {
    let cibleNom: String
    let de: () -> SIMD3<Double>
    let vers: () -> SIMD3<Double>
    let douce: Bool
}

struct AnimationObjetSequence {
    let cibleNom: String
    let nom: String
    let instant: Double
    let sansBoucle: Bool
    let vitesse: Double
}

struct PlanSequenceHumalis {
    let nom: String
    let debut: Double
    let fin: Double
    let camera: MouvementCameraSequence?
    let focaleDebut: Double?
    let focaleFin: Double?
    let ouverture: Double?
    let heureDebut: Double?
    let heureFin: Double?
    let expositionDebut: Double?
    let expositionFin: Double?
    let mapDistanceDebut: Double?
    let mapDistanceFin: Double?
    let mapFiche: RegardSequenceHumalis?
    let deplacements: [DeplacementObjetSequence]
    let rotations: [DeplacementObjetSequence]
    let animations: [AnimationObjetSequence]
    let fonduDepuisNoir: Double
    let fonduVersNoir: Double
}

struct DefinitionSequenceHumalis {
    let nom: String
    let duree: Double
    let plans: [PlanSequenceHumalis]
}

@MainActor
final class Sequence3dHumalis {
    static weak var courant: Sequence3dHumalis?

    private let parNom: [String: DefinitionSequenceHumalis]
    private var active: DefinitionSequenceHumalis?
    private var pas: Int = 0
    private var enCours: Bool = false
    var fonduNoir: Double = 0

    init(_ definitions: [DefinitionSequenceHumalis], auto: Bool) {
        var d: [String: DefinitionSequenceHumalis] = [:]
        for s in definitions { d[s.nom] = s }
        self.parNom = d
        if auto, let premiere = definitions.first {
            self.active = premiere
            self.enCours = true
        }
        Sequence3dHumalis.courant = self
    }

    static func jouer(_ nom: String) {
        courant?.demarrer(nom)
    }

    func demarrer(_ nom: String) {
        guard let s = parNom[nom] else { return }
        active = s
        pas = 0
        enCours = true
    }

    func avancer() {
        guard let s = active, enCours else { return }
        pas += 1
        if Double(pas) / 60.0 >= s.duree { enCours = false }
    }

    static func focaleEnChamp(_ f: Double) -> Double {
        let fc = max(10.0, min(300.0, f))
        return 2.0 * arcTangenteExactHumalis(12.0 / fc) * (180.0 / .pi)
    }

    private static func courbe(_ u: Double, douce: Bool) -> Double {
        let c = max(0.0, min(1.0, u))
        return douce ? c * c * (3.0 - 2.0 * c) : c
    }

    private static func lerp3(_ a: SIMD3<Double>, _ b: SIMD3<Double>, _ k: Double) -> SIMD3<Double> {
        SIMD3(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k)
    }

    private static func spline(_ pts: [SIMD3<Double>], _ k: Double) -> SIMD3<Double> {
        let n = pts.count
        if n == 0 { return SIMD3(0, 0, 0) }
        if n == 1 { return pts[0] }
        let c = max(0.0, min(1.0, k))
        let s = c * Double(n - 1)
        let i = min(n - 2, max(0, Int(floor(s))))
        let f = s - Double(i)
        let f2 = f * f
        let f3 = f2 * f
        let p0 = pts[max(0, i - 1)]
        let p1 = pts[i]
        let p2 = pts[i + 1]
        let p3 = pts[min(n - 1, i + 2)]
        func eval(_ a0: Double, _ a1: Double, _ a2: Double, _ a3: Double) -> Double {
            0.5 * (2 * a1 + (-a0 + a2) * f + (2 * a0 - 5 * a1 + 4 * a2 - a3) * f2 + (-a0 + 3 * a1 - 3 * a2 + a3) * f3)
        }
        return SIMD3(eval(p0.x, p1.x, p2.x, p3.x), eval(p0.y, p1.y, p2.y, p3.y), eval(p0.z, p1.z, p2.z, p3.z))
    }

    private static func resoudre(_ r: RegardSequenceHumalis, _ positions: [String: SIMD3<Double>]) -> SIMD3<Double> {
        if let nom = r.cibleNom, let pos = positions[nom] { return pos }
        return r.lirePoint()
    }

    func appliquer(_ liste: [Forme3dJeu]) -> [Forme3dJeu] {
        guard let seq = active else { return liste }
        let tc = max(0.0, min(seq.duree, Double(pas) / 60.0))
        var positions: [String: SIMD3<Double>] = [:]
        var rotations: [String: SIMD3<Double>] = [:]
        var animations: [String: AnimationObjetSequence] = [:]
        var oeil: SIMD3<Double>? = nil
        var cible: SIMD3<Double>? = nil
        var focale: Double? = nil
        var ouverture: Double? = nil
        var heure: Double? = nil
        var mapDistance: Double? = nil
        var mapPoint: SIMD3<Double>? = nil
        var fondu = 0.0

        for (idx, p) in seq.plans.enumerated() {
            if tc < p.debut { break }
            let estDernier = idx == seq.plans.count - 1
            let fini = tc >= p.fin && !estDernier
            let u = p.fin > p.debut ? max(0.0, min(1.0, (tc - p.debut) / (p.fin - p.debut))) : 1.0

            for d in p.deplacements { positions[d.cibleNom] = Self.lerp3(d.de(), d.vers(), Self.courbe(u, douce: d.douce)) }
            for r in p.rotations { rotations[r.cibleNom] = Self.lerp3(r.de(), r.vers(), Self.courbe(u, douce: r.douce)) }
            for a in p.animations where tc >= a.instant { animations[a.cibleNom] = a }

            if let fd = p.focaleDebut, let ff = p.focaleFin { focale = fd + (ff - fd) * u }
            if let o = p.ouverture { ouverture = o }
            if let hd = p.heureDebut, let hf = p.heureFin { heure = hd + (hf - hd) * u }
            if let md = p.mapDistanceDebut, let mf = p.mapDistanceFin { mapDistance = md + (mf - md) * u; mapPoint = nil }
            else if let mf = p.mapFiche { mapPoint = Self.resoudre(mf, positions); mapDistance = nil }

            if let cam = p.camera {
                switch cam {
                case let .deplacement(de, vers, reg, douce):
                    oeil = Self.lerp3(de(), vers(), Self.courbe(u, douce: douce))
                    cible = Self.resoudre(reg, positions)
                case let .chemin(pts, reg, douce):
                    oeil = Self.spline(pts(), Self.courbe(u, douce: douce))
                    cible = Self.resoudre(reg, positions)
                case let .orbite(aut, rayon, hauteur, a1, a2, douce):
                    let c = Self.resoudre(aut, positions)
                    let k = Self.courbe(u, douce: douce)
                    let rad = (a1() + (a2() - a1()) * k) * .pi / 180.0
                    oeil = SIMD3(c.x + sinusExactHumalis(rad) * rayon, c.y + hauteur(), c.z + cosinusExactHumalis(rad) * rayon)
                    cible = c
                }
            }

            if !fini {
                var fn = 0.0
                if p.fonduDepuisNoir > 0 && tc - p.debut < p.fonduDepuisNoir { fn = max(fn, 1.0 - (tc - p.debut) / p.fonduDepuisNoir) }
                if p.fonduVersNoir > 0 && p.fin - tc < p.fonduVersNoir { fn = max(fn, 1.0 - (p.fin - tc) / p.fonduVersNoir) }
                fondu = max(0.0, min(1.0, fn))
                break
            } else {
                fondu = p.fonduVersNoir > 0 ? 1.0 : 0.0
            }
        }
        fonduNoir = fondu

        var out: [Forme3dJeu] = []
        var aCam = false
        var aCiel = false
        for var f in liste {
            if (f.genre == "vue" || f.genre == "suit") && (oeil != nil || focale != nil || ouverture != nil) {
                aCam = true
                if let o = oeil, let c = cible {
                    f.genre = "vue"
                    f.x = o.x; f.y = o.y; f.z = o.z
                    f.cx = c.x; f.cy = c.y; f.cz = c.z
                }
                if let fc = focale { f.focale = fc }
                if let ou = ouverture { f.ouverture = ou }
                out.append(f)
                continue
            }
            if f.genre == "ciel", let h = heure {
                aCiel = true
                f.heure = h
                out.append(f)
                continue
            }
            if let an = f.ancre {
                if let p = positions[an] { f.x = p.x; f.y = p.y; f.z = p.z }
                if let r = rotations[an] { f.rx = r.x; f.ry = r.y; f.rz = r.z }
                if let a = animations[an] { f.animation = a.nom; f.sansBoucle = a.sansBoucle; f.vitesseAnim = a.vitesse }
                out.append(f)
                continue
            }
            out.append(f)
        }
        if !aCam && (oeil != nil || focale != nil || ouverture != nil) {
            let o = oeil ?? SIMD3(0, 2, 8)
            let c = cible ?? SIMD3(0, 0, 0)
            out.append(Forme3dJeu(genre: "vue", x: o.x, y: o.y, z: o.z, focale: focale, ouverture: ouverture, cx: c.x, cy: c.y, cz: c.z))
        }
        if !aCiel, let h = heure { out.append(Forme3dJeu(genre: "ciel", heure: h)) }
        if let md = mapDistance { out.append(Forme3dJeu(genre: "map", d: md)) }
        else if let mp = mapPoint { out.append(Forme3dJeu(genre: "map", suivi: BoiteJeu(x: mp.x, y: mp.y, z: mp.z))) }
        return out
    }
}
`;

export function sequencesSwift(
  sequences: SequenceRI[],
  nombre: (v: Valeur) => string,
  boite: (v: Valeur) => string,
  chemin: (v: Valeur) => string,
  auto: boolean,
): string {
  const vec3 = (t: [Valeur, Valeur, Valeur]) => `{ SIMD3(${nombre(t[0])}, ${nombre(t[1])}, ${nombre(t[2])}) }`;
  const reg = (r: CibleRegardRI) =>
    r.genre === 'point'
      ? `RegardSequenceHumalis(cibleNom: nil, lirePoint: ${vec3(r.point)})`
      : `RegardSequenceHumalis(cibleNom: ${r.cibleNom !== undefined ? chaineSwift(r.cibleNom) : 'nil'}, lirePoint: { let b = ${boite(r.fiche)}; return SIMD3(b.x, b.y, b.z ?? 0) })`;

  const defs = sequences.map((s) => {
    const plans = s.plans.map((p) => {
      let cam = 'nil';
      if (p.camera) {
        if (p.camera.genre === 'deplacement') {
          cam = `.deplacement(de: ${vec3(p.camera.de)}, vers: ${vec3(p.camera.vers)}, regardant: ${reg(p.camera.regardant)}, douce: ${p.camera.courbe === 'douce'})`;
        } else if (p.camera.genre === 'chemin') {
          cam = `.chemin(points: { ${chemin(p.camera.chemin)} }, regardant: ${reg(p.camera.regardant)}, douce: ${p.camera.courbe === 'douce'})`;
        } else {
          cam = `.orbite(autour: ${reg(p.camera.autour)}, rayon: ${p.camera.rayon}, hauteur: { ${nombre(p.camera.hauteur)} }, a1: { ${nombre(p.camera.angleDebut)} }, a2: { ${nombre(p.camera.angleFin)} }, douce: ${p.camera.courbe === 'douce'})`;
        }
      }
      const fd = p.focale ? (p.focale.mode === 'fixe' ? String(p.focale.valeur) : String(p.focale.debut)) : 'nil';
      const ff = p.focale ? (p.focale.mode === 'fixe' ? String(p.focale.valeur) : String(p.focale.fin)) : 'nil';
      const depls = p.deplacements.map((d) => `DeplacementObjetSequence(cibleNom: ${chaineSwift(d.cibleNom)}, de: ${vec3(d.de)}, vers: ${vec3(d.vers)}, douce: ${d.courbe === 'douce'})`).join(', ');
      const rots = p.rotations.map((r) => `DeplacementObjetSequence(cibleNom: ${chaineSwift(r.cibleNom)}, de: ${vec3(r.de)}, vers: ${vec3(r.vers)}, douce: ${r.courbe === 'douce'})`).join(', ');
      const anims = p.animations.map((a) => `AnimationObjetSequence(cibleNom: ${chaineSwift(a.cibleNom)}, nom: ${chaineSwift(a.nom)}, instant: ${a.instant}, sansBoucle: ${a.sansBoucle}, vitesse: ${a.vitesse})`).join(', ');
      return `PlanSequenceHumalis(nom: ${chaineSwift(p.nom)}, debut: ${p.debut}, fin: ${p.fin}, camera: ${cam}, focaleDebut: ${fd}, focaleFin: ${ff}, ouverture: ${p.ouverture ?? 'nil'}, heureDebut: ${p.heure?.debut ?? 'nil'}, heureFin: ${p.heure?.fin ?? 'nil'}, expositionDebut: ${p.exposition?.debut ?? 'nil'}, expositionFin: ${p.exposition?.fin ?? 'nil'}, mapDistanceDebut: ${p.miseAuPoint?.mode === 'distance' ? p.miseAuPoint.debut : 'nil'}, mapDistanceFin: ${p.miseAuPoint?.mode === 'distance' ? p.miseAuPoint.fin : 'nil'}, mapFiche: ${p.miseAuPoint?.mode === 'fiche' ? reg({ genre: 'fiche', fiche: p.miseAuPoint.cible, cibleNom: p.miseAuPoint.cibleNom }) : 'nil'}, deplacements: [${depls}], rotations: [${rots}], animations: [${anims}], fonduDepuisNoir: ${p.fonduDepuisNoir ?? 0}, fonduVersNoir: ${p.fonduVersNoir ?? 0})`;
    });
    return `DefinitionSequenceHumalis(nom: ${chaineSwift(s.nom)}, duree: ${s.duree}, plans: [${plans.join(', ')}])`;
  });
  return `Sequence3dHumalis([${defs.join(', ')}], auto: ${auto})`;
}
