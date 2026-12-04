/**
 * Le rendu réaliste (palier R2) sur Apple : `Humalis/Realiste.swift`, la chaîne d'image sur Metal, écrit seulement
 * quand une scène a « rendu realiste ». Les fonctions des passes viennent de `commun/rendu-realiste.ts` (écrites une
 * fois, traduites en MSL) ; seules les portes Metal (textures, échantillonneurs, entrées) sont écrites ici.
 *
 * Repère des textures de Metal : l'origine est en haut à gauche ; un pixel de coordonnées (u, v) est au point
 * (2u − 1, 1 − 2v) de l'écran, et la profondeur va de 0 à 1 (la projection de Moteur3dHumalis).
 */
import { mslEcran } from '../commun/reflets-ecran.js';
import { filtrerAccroche } from '../commun/lumiere-indirecte.js';
import { traduireNuanceur } from '../commun/nuanceurs.js';
import { ATTENTE_REMONTEE_MAX_MS, ATTENTE_REMONTEE_MS, CRANS_RESOLUTION, DECALAGES_LISSAGE, DUREE_BAISSE_MS, FORCE_CONTACT, HALO_DEFAUT, HALO_PART, MELANGE_LISSAGE, RAYON_CONTACT, REALISTE, SEUIL_BAISSE_MS, SEUIL_TENUE_MS, TAILLE_LUMINANCE } from '../commun/rendu-realiste.js';
import { filtrerMesures } from '../commun/mesures-scene.js';

const r = (n: number) => `${Number.isInteger(n) ? n.toFixed(1) : String(n)}f`;

/** Les variantes « haute dynamique » de la bibliothèque de la scène (dans jeux3d.ts, qui les emploie). */
export { MSL_HD, MSL_MATIERE_HD } from './jeux3d.js';

/** Les passes d'image en MSL : la structure des réglages est commune (deux matrices, trois vecteurs). */
export const MSL_REALISTE = `#include <metal_stdlib>
using namespace metal;
${traduireNuanceur(REALISTE, 'msl')}
constexpr sampler lineaireRealiste(filter::linear, address::clamp_to_edge);
constexpr sampler procheRealiste(filter::nearest, address::clamp_to_edge);
struct PasseRealiste { float4x4 m0; float4x4 m1; float4 a; float4 b; float4 c; };
struct SortieRealiste { float4 position [[position]]; float2 uv; };
vertex SortieRealiste pleinEcranRealiste(uint id [[vertex_id]]) {
  float2 p = float2(float((id << 1) & 2), float(id & 2));
  SortieRealiste s;
  s.uv = float2(p.x, 1.0f - p.y);
  s.position = float4(p * 2.0f - 1.0f, 0.0f, 1.0f);
  return s;
}
static float3 positionVueRealiste(depth2d<float> prof, float4x4 invProj, float2 uv) {
  float d = prof.sample(procheRealiste, uv);
  float4 v = invProj * float4(uv.x * 2.0f - 1.0f, 1.0f - uv.y * 2.0f, d, 1.0f);
  return v.xyz / v.w;
}
/// L'ombre de contact. m0 : l'inverse de la projection ; a : texel de la profondeur (x, y), pixels par mètre à 1 m, image.
fragment float4 contactRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], depth2d<float> prof [[texture(0)]]) {
  float d = prof.sample(procheRealiste, e.uv);
  if (d >= 1.0f) return float4(1.0f);
  float2 texel = r.a.xy;
  float3 p = positionVueRealiste(prof, r.m0, e.uv);
  float3 n = normaleProfondeurHumalis(p, positionVueRealiste(prof, r.m0, e.uv - float2(texel.x, 0.0f)), positionVueRealiste(prof, r.m0, e.uv + float2(texel.x, 0.0f)), positionVueRealiste(prof, r.m0, e.uv + float2(0.0f, texel.y)), positionVueRealiste(prof, r.m0, e.uv - float2(0.0f, texel.y)));
  float rayonPx = min(${r(RAYON_CONTACT)} * r.a.z / max(-p.z, 0.1f), 0.12f / texel.y);
  float angle = bruitHumalis(e.position.xy, r.a.w) * 6.2831853f;
  float somme = 0.0f;
  for (int i = 0; i < 8; i++) {
    float2 o = spiraleHumalis(float(i), 8.0f, angle) * rayonPx * texel;
    somme += contactEchantillonHumalis(p, n, positionVueRealiste(prof, r.m0, e.uv + o), ${r(RAYON_CONTACT)});
  }
  return float4(float3(contactHumalis(somme, 8.0f, 1.6f)), 1.0f);
}
static float4 echantillonLissage(texture2d<float> couleur, texture2d<float> contact, float force, float2 uv) {
  float4 c = couleur.sample(lineaireRealiste, uv);
  return float4(c.rgb * mix(1.0f, contact.sample(lineaireRealiste, uv).r, force), c.a);
}
/// Le lissage. m0 : l'inverse de la vue-projection ; m1 : la vue-projection précédente ; a : texel (x, y), mélange, force du contact.
fragment float4 lissageRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], texture2d<float> couleur [[texture(0)]], texture2d<float> contact [[texture(1)]], depth2d<float> prof [[texture(2)]], texture2d<float> historique [[texture(3)]]) {
  float4 courant = echantillonLissage(couleur, contact, r.a.w, e.uv);
  float3 cc = versYcocgHumalis(compresserHumalis(courant.rgb));
  float3 mini = cc;
  float3 maxi = cc;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      float3 v = versYcocgHumalis(compresserHumalis(echantillonLissage(couleur, contact, r.a.w, e.uv + float2(float(x), float(y)) * r.a.xy).rgb));
      mini = min(mini, v);
      maxi = max(maxi, v);
    }
  }
  float d = prof.sample(procheRealiste, e.uv);
  float2 ndc = reprojeterHumalis(r.m0, r.m1, float3(e.uv.x * 2.0f - 1.0f, 1.0f - e.uv.y * 2.0f, d));
  float2 avant = float2(ndc.x * 0.5f + 0.5f, 0.5f - ndc.y * 0.5f);
  float melange = r.a.z;
  if (avant.x < 0.0f || avant.y < 0.0f || avant.x > 1.0f || avant.y > 1.0f) melange = 1.0f;
  float4 h = historique.sample(lineaireRealiste, avant);
  // Une remise à zéro, ou un historique illisible (une texture neuve de Metal n'est pas à zéro) : l'image courante.
  if (melange > 0.999f || any(isnan(h))) return courant;
  float3 hc = bornerHistoriqueHumalis(versYcocgHumalis(compresserHumalis(h.rgb)), mini, maxi);
  float3 resultat = mix(hc, cc, melange);
  return float4(decompresserHumalis(depuisYcocgHumalis(resultat)), mix(h.a, courant.a, melange));
}
/// La luminance (log₂), pondérée vers le centre, réduite à ${TAILLE_LUMINANCE} × ${TAILLE_LUMINANCE}.
fragment float4 luminanceRealiste(SortieRealiste e [[stage_in]], texture2d<float> source [[texture(0)]]) {
  float s = 0.0f;
  for (int i = 0; i < 4; i++) {
    float2 o = float2(float(i & 1) - 0.5f, float(i >> 1) - 0.5f) * (0.5f / ${r(TAILLE_LUMINANCE)});
    s += clamp(log2(max(luminanceHumalis(source.sample(lineaireRealiste, e.uv + o).rgb), 0.00001f)), -16.0f, 16.0f);
  }
  float w = poidsCentreHumalis(e.uv);
  return float4(s * 0.25f * w, w, 0.0f, 1.0f);
}
/// Une réduction par 4. a : texel de la source.
fragment float4 reductionRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], texture2d<float> source [[texture(0)]]) {
  float2 s = source.sample(lineaireRealiste, e.uv + float2(-1.0f, -1.0f) * r.a.xy).rg + source.sample(lineaireRealiste, e.uv + float2(1.0f, -1.0f) * r.a.xy).rg + source.sample(lineaireRealiste, e.uv + float2(-1.0f, 1.0f) * r.a.xy).rg + source.sample(lineaireRealiste, e.uv + float2(1.0f, 1.0f) * r.a.xy).rg;
  return float4(s * 0.25f, 0.0f, 1.0f);
}
/// L'exposition. a : écart de temps (s), remise à zéro.
fragment float4 expositionRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], texture2d<float> luminance [[texture(0)]], texture2d<float> precedente [[texture(1)]]) {
  float2 l = luminance.sample(lineaireRealiste, float2(0.5f)).rg;
  float cible = expositionCibleHumalis(l.x / max(l.y, 0.0001f), 1.0f);
  float v = r.a.y > 0.5f ? cible : adapterExpositionHumalis(precedente.sample(lineaireRealiste, float2(0.5f)).r, cible, r.a.x);
  return float4(v, 0.0f, 0.0f, 1.0f);
}
/// La mise au point. m0 : l'inverse de la projection ; a : texel (x, y), distance nette, flou ; b : rayon maximal (pixels).
fragment float4 miseAuPointRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], texture2d<float> historique [[texture(0)]], depth2d<float> prof [[texture(1)]]) {
  float dC = -positionVueRealiste(prof, r.m0, e.uv).z;
  float cocC = cercleConfusionHumalis(dC, r.a.z, r.a.w);
  float3 somme = historique.sample(lineaireRealiste, e.uv).rgb;
  float poids = 1.0f;
  for (int i = 0; i < 16; i++) {
    float2 s = spiraleHumalis(float(i), 16.0f, 0.0f);
    float2 uv = e.uv + s * r.b.x * r.a.xy;
    float dS = -positionVueRealiste(prof, r.m0, uv).z;
    float w = poidsFlouHumalis(cercleConfusionHumalis(dS, r.a.z, r.a.w), cocC, length(s), dS < dC ? 1.0f : 0.0f);
    somme += historique.sample(lineaireRealiste, uv).rgb * w;
    poids += w;
  }
  return float4(somme / poids, cocC);
}
/// La descente du halo. a : texel de la source, premier niveau.
fragment float4 haloDescenteRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], texture2d<float> source [[texture(0)]]) {
  float2 t = r.a.xy;
  #define L(x, y) source.sample(lineaireRealiste, e.uv + float2(x, y) * t).rgb
  float3 v = descenteHaloHumalis(L(-2.0f, -2.0f), L(0.0f, -2.0f), L(2.0f, -2.0f), L(-2.0f, 0.0f), L(0.0f, 0.0f), L(2.0f, 0.0f), L(-2.0f, 2.0f), L(0.0f, 2.0f), L(2.0f, 2.0f), L(-1.0f, -1.0f), L(1.0f, -1.0f), L(-1.0f, 1.0f), L(1.0f, 1.0f), r.a.z);
  #undef L
  return float4(v, 1.0f);
}
/// La remontée du halo (ajoutée au niveau plus fin). a : texel de la source.
fragment float4 haloRemonteeRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], texture2d<float> source [[texture(0)]]) {
  float2 t = r.a.xy;
  #define L(x, y) source.sample(lineaireRealiste, e.uv + float2(x, y) * t).rgb
  float3 v = remonteeHaloHumalis(L(-1.0f, -1.0f), L(0.0f, -1.0f), L(1.0f, -1.0f), L(-1.0f, 0.0f), L(0.0f, 0.0f), L(1.0f, 0.0f), L(-1.0f, 1.0f), L(0.0f, 1.0f), L(1.0f, 1.0f));
  #undef L
  return float4(v, 1.0f);
}
/// La finition. a : mise au point, force du halo, norme du halo, exposition fixe ; b : force et taille de l'étalonnage, image.
fragment float4 finitionRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], texture2d<float> historique [[texture(0)]], texture2d<float> flou [[texture(1)]], texture2d<float> halo [[texture(2)]], texture2d<float> exposition [[texture(3)]], texture3d<float> etalonnage [[texture(4)]]) {
  float4 h = historique.sample(lineaireRealiste, e.uv);
  float3 c = h.rgb;
  if (r.a.x > 0.5f) {
    float4 f = flou.sample(lineaireRealiste, e.uv);
    c = mix(c, f.rgb, smoothstep(0.05f, 0.5f, f.a));
  }
  if (r.a.y > 0.0f) c = mix(c, halo.sample(lineaireRealiste, e.uv).rgb * r.a.z, r.a.y);
  float ex = r.a.w > 0.0f ? r.a.w : exposition.sample(lineaireRealiste, float2(0.5f)).r;
  float3 v = agxHumalis(c * ex);
  if (r.b.x > 0.0f) v = mix(v, etalonnage.sample(lineaireRealiste, coordEtalonnageHumalis(v, r.b.y)).rgb, r.b.x);
  v += float3((bruitHumalis(e.position.xy, r.b.z) - 0.5f) / 255.0f);
  return float4(v, h.a);
}
`;

const SWIFT_SOURCE = String.raw`// Produit par Humalis : le rendu réaliste sur Metal (haute dynamique, ombre de contact, lissage, exposition, mise au point, halo, AgX, étalonnage).
import Foundation
import Metal
import MetalKit
import QuartzCore
import simd

/// Les réglages d'une scène réaliste (« rendu realiste avec exposition 1,2 et halo 0,6 », « etalonnage "…" a 60 % »).
struct ReglagesRealisteHumalis {
    var exposition: Double? = nil
    var halo: Double? = nil
    var sansHalo = false
    var sansContact = false
    var etalonnage: String? = nil
    var force = 1.0
}

/// Les réglages d'une passe, comme PasseRealiste en MSL : deux matrices et trois vecteurs.
struct PasseRealisteMetal {
    var m0 = matrix_identity_float4x4
    var m1 = matrix_identity_float4x4
    var a = SIMD4<Float>(repeating: 0)
    var b = SIMD4<Float>(repeating: 0)
    var c = SIMD4<Float>(repeating: 0)
}

/// La résolution du rendu, adaptée à l'appareil (la même règle que le web) : un cran de moins au-dessus de ${SEUIL_BAISSE_MS} ms
/// pendant ${DUREE_BAISSE_MS} ms, un cran de plus après ${ATTENTE_REMONTEE_MS} ms à 60 images par seconde (attente doublée à chaque échec, ${ATTENTE_REMONTEE_MAX_MS} ms au plus).
final class ResolutionAdaptativeHumalis {
    static let crans: [Double] = ${JSON.stringify(CRANS_RESOLUTION)}
    private(set) var cran = 0
    private(set) var echelle = 1.0
    private var moyenne = 16.7
    private var lentDepuis = -1.0
    private var tenuDepuis = -1.0
    private var attente = ${ATTENTE_REMONTEE_MS}.0
    private var derniereRemontee = -Double.infinity

    func noter(_ dureeMs: Double, _ maintenantMs: Double) -> Bool {
        moyenne = moyenne * 0.9 + min(dureeMs, 100) * 0.1
        if moyenne > ${SEUIL_BAISSE_MS} {
            tenuDepuis = -1
            if lentDepuis < 0 { lentDepuis = maintenantMs }
            if maintenantMs - lentDepuis >= ${DUREE_BAISSE_MS} && cran < Self.crans.count - 1 {
                cran += 1
                echelle = Self.crans[cran]
                lentDepuis = maintenantMs
                if maintenantMs - derniereRemontee < 5000 { attente = min(attente * 2, ${ATTENTE_REMONTEE_MAX_MS}) }
                return true
            }
            return false
        }
        lentDepuis = -1
        if moyenne < ${SEUIL_TENUE_MS} {
            if tenuDepuis < 0 { tenuDepuis = maintenantMs }
            if maintenantMs - tenuDepuis >= attente && cran > 0 {
                cran -= 1
                echelle = Self.crans[cran]
                tenuDepuis = maintenantMs
                derniereRemontee = maintenantMs
                return true
            }
        } else {
            tenuDepuis = -1
        }
        return false
    }
}

// @mesures:debut
/// Le coût de chaque passe, lu par la carte graphique (gpuStartTime, gpuEndTime d'un tampon de commandes par passe).
final class DureesRealisteHumalis: @unchecked Sendable {
    private let verrou = NSLock()
    private var durees: [String: Double] = [:]
    func noter(_ cle: String, _ ms: Double) {
        verrou.lock()
        durees[cle] = durees[cle].map { $0 * 0.7 + ms * 0.3 } ?? ms
        verrou.unlock()
    }
    func texte(_ echelle: Double) -> String {
        verrou.lock()
        defer { verrou.unlock() }
        func d1(_ v: Double) -> String { String(format: "%.1f", v).replacingOccurrences(of: ".", with: ",") }
        var morceaux = ["Réaliste \(Int((echelle * 100).rounded())) %", "scène \(d1(durees["scene"] ?? 0))"]
        for (nom, cle) in [("contact", "contact"), ("lissage", "lissage"), ("exposition", "exposition"), ("halo", "halo"), ("mise au point", "miseAuPoint"), ("finition", "finition")] { // @!ecran
        for (nom, cle) in [("contact", "contact"), ("reflets écran", "ecran"), ("lissage", "lissage"), ("exposition", "exposition"), ("halo", "halo"), ("mise au point", "miseAuPoint"), ("finition", "finition")] { // @ecran
            if let v = durees[cle] { morceaux.append("\(nom) \(d1(v))") }
        }
        return morceaux.joined(separator: " · ") + " ms"
    }
}
// @mesures:fin

/// La chaîne d'image d'une scène réaliste : la scène en RGBA16F, puis les passes jusqu'à l'écran.
@MainActor final class ChaineRealisteHumalis {
    let appareil: MTLDevice
    let file: MTLCommandQueue
    let reglages: ReglagesRealisteHumalis
    private let telephone: Bool
    private var pipelines: [String: MTLRenderPipelineState] = [:]
    private let resolution = ResolutionAdaptativeHumalis()
    private var rl = 0, rh = 0
    private var couleur: MTLTexture?
    private var profondeur: MTLTexture?
    // @ecran:debut
    /// Les reflets à l'écran (palier R3, sur Mac) : le terme et le poids du reflet écrits par la scène, et la sortie de la passe.
    private var ecranActif = false
    private var terme: MTLTexture?
    private var poids: MTLTexture?
    private var ecranSortie: MTLTexture?
    // @ecran:fin
    private var contact: MTLTexture?
    private var historique: [MTLTexture] = []
    private var flou: MTLTexture?
    private var halo: [MTLTexture] = []
    private var luminance: [MTLTexture] = []
    private var expo: [MTLTexture] = []
    private var blanc: MTLTexture?
    private var etalonnage: MTLTexture?
    private var tailleEtalonnage = 2.0
    private var etalonnageLu = false
    private var courant = 0, expoCourante = 0, image = 0
    private var reinit = true
    private var dernier: CFTimeInterval?
    private var dernierTerminer: CFTimeInterval?
    private var vpPrecedente: simd_float4x4?
    private let forceHalo: Float
    private let niveauxHalo: Int
    private let premierHalo: Int
    let durees = DureesRealisteHumalis() // @mesures

    init?(_ appareil: MTLDevice, _ file: MTLCommandQueue, _ reglages: ReglagesRealisteHumalis) {
        self.appareil = appareil
        self.file = file
        self.reglages = reglages
        #if os(iOS)
        telephone = true
        #else
        telephone = false
        #endif
        forceHalo = reglages.sansHalo ? 0 : Float(reglages.halo ?? ${HALO_DEFAUT}) * ${HALO_PART}
        niveauxHalo = telephone ? 4 : 5
        premierHalo = telephone ? 2 : 1
        do {
            let bibliotheque = try appareil.makeLibrary(source: ${JSON.stringify(MSL_REALISTE)}, options: nil)
            func pipeline(_ nom: String, _ format: MTLPixelFormat, additif: Bool = false) throws -> MTLRenderPipelineState {
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = bibliotheque.makeFunction(name: "pleinEcranRealiste")
                d.fragmentFunction = bibliotheque.makeFunction(name: nom)
                d.colorAttachments[0].pixelFormat = format
                if additif {
                    d.colorAttachments[0].isBlendingEnabled = true
                    d.colorAttachments[0].sourceRGBBlendFactor = .one
                    d.colorAttachments[0].destinationRGBBlendFactor = .one
                    d.colorAttachments[0].sourceAlphaBlendFactor = .one
                    d.colorAttachments[0].destinationAlphaBlendFactor = .one
                }
                return try appareil.makeRenderPipelineState(descriptor: d)
            }
            pipelines["contact"] = try pipeline("contactRealiste", .rgba8Unorm)
            for nom in ["lissage", "luminance", "reduction", "exposition", "miseAuPoint", "haloDescente"] {
                pipelines[nom] = try pipeline("\(nom)Realiste", .rgba16Float)
            }
            pipelines["haloRemontee"] = try pipeline("haloRemonteeRealiste", .rgba16Float, additif: true)
            pipelines["finition"] = try pipeline("finitionRealiste", .bgra8Unorm)
        } catch {
            print("Humalis : les passes du rendu réaliste ne se compilent pas : \(error)")
            return nil
        }
        let t = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: 1, height: 1, mipmapped: false)
        blanc = appareil.makeTexture(descriptor: t)
        var b: [UInt8] = [255, 255, 255, 255]
        blanc?.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, withBytes: &b, bytesPerRow: 4)
        var neutre = [UInt8](repeating: 255, count: 32)
        for i in 0..<8 { neutre[i * 4] = UInt8((i & 1) * 255); neutre[i * 4 + 1] = UInt8(((i >> 1) & 1) * 255); neutre[i * 4 + 2] = UInt8(((i >> 2) & 1) * 255) }
        etalonnage = table(2, &neutre)
        if let nom = reglages.etalonnage {
            if let url = Bundle.main.url(forResource: nom, withExtension: nil), let donnees = try? Data(contentsOf: url), donnees.count >= 12,
               donnees.prefix(4) == Data([0x48, 0x4C, 0x55, 0x54]) {
                let taille = Int(donnees.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: 8, as: UInt32.self).littleEndian })
                if taille >= 2 && taille <= 256 && donnees.count - 12 >= taille * taille * taille * 4 {
                    var texels = [UInt8](donnees[12..<(12 + taille * taille * taille * 4)])
                    etalonnage = table(taille, &texels)
                    tailleEtalonnage = Double(taille)
                    etalonnageLu = true
                }
            } else {
                print("Humalis : la table d’étalonnage « \(nom) » ne se lit pas.")
            }
        }
    }

    private func table(_ taille: Int, _ texels: inout [UInt8]) -> MTLTexture? {
        let d = MTLTextureDescriptor()
        d.textureType = .type3D
        d.pixelFormat = .rgba8Unorm
        d.width = taille; d.height = taille; d.depth = taille
        let tex = appareil.makeTexture(descriptor: d)
        tex?.replace(region: MTLRegionMake3D(0, 0, 0, taille, taille, taille), mipmapLevel: 0, slice: 0, withBytes: &texels, bytesPerRow: taille * 4, bytesPerImage: taille * taille * 4)
        return tex
    }

    private func cible(_ l: Int, _ h: Int, _ format: MTLPixelFormat = .rgba16Float) -> MTLTexture? {
        let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: format, width: max(1, l), height: max(1, h), mipmapped: false)
        d.usage = [.renderTarget, .shaderRead]
        d.storageMode = .private
        return appareil.makeTexture(descriptor: d)
    }

    private func allouer() {
        couleur = cible(rl, rh)
        profondeur = cible(rl, rh, .depth32Float)
        if ecranActif { terme = cible(rl, rh); poids = cible(rl, rh); ecranSortie = cible(rl, rh) } // @ecran
        let div = telephone ? 2 : 1
        contact = reglages.sansContact ? nil : cible(rl / div, rh / div, .rgba8Unorm)
        historique = [cible(rl, rh), cible(rl, rh)].compactMap { $0 }
        flou = cible(rl / 2, rh / 2)
        halo = forceHalo > 0 ? (0..<niveauxHalo).compactMap { i in cible(rl >> (premierHalo + i), rh >> (premierHalo + i)) } : []
        luminance = [${TAILLE_LUMINANCE}, 16, 4, 1].compactMap { cible($0, $0) }
        expo = [cible(1, 1), cible(1, 1)].compactMap { $0 }
        reinit = true
    }

    /// La résolution du rendu, de 0,7 à 1.
    var echelle: Double { resolution.echelle }

    /// Avant la scène : la taille du rendu (adaptée à l'appareil) et la passe de la scène, en haute dynamique.
    func commencer(largeurEcran: Int, hauteurEcran: Int, fond: SIMD3<Double>, opaque: Bool) -> MTLRenderPassDescriptor? {
        let maintenant = CACurrentMediaTime()
        let duree = dernier.map { (maintenant - $0) * 1000 } ?? 16.7
        dernier = maintenant
        let change = resolution.noter(duree, maintenant * 1000)
        let l = max(1, Int((Double(largeurEcran) * resolution.echelle).rounded()))
        let h = max(1, Int((Double(hauteurEcran) * resolution.echelle).rounded()))
        if change || l != rl || h != rh || couleur == nil {
            rl = l; rh = h
            allouer()
        }
        guard let couleur, let profondeur else { return nil }
        let p = MTLRenderPassDescriptor()
        p.colorAttachments[0].texture = couleur
        p.colorAttachments[0].loadAction = .clear
        p.colorAttachments[0].clearColor = MTLClearColor(red: fond.x, green: fond.y, blue: fond.z, alpha: opaque ? 1 : 0)
        p.colorAttachments[0].storeAction = .store
        p.depthAttachment.texture = profondeur
        p.depthAttachment.loadAction = .clear
        p.depthAttachment.clearDepth = 1
        p.depthAttachment.storeAction = .store
        return p
    }

    // @ecran:debut
    /// Les reflets à l'écran (choix C4 : sur Mac seulement) : la passe, et la scène qui écrira le terme et le poids du reflet.
    func activerEcran() -> Bool {
        if ecranActif { return true }
        if telephone { return false }
        do {
            let bibliotheque = try appareil.makeLibrary(source: ${JSON.stringify(MSL_REALISTE)} + ${JSON.stringify(mslEcran())}, options: nil)
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = bibliotheque.makeFunction(name: "pleinEcranRealiste")
            d.fragmentFunction = bibliotheque.makeFunction(name: "ecranRealiste")
            d.colorAttachments[0].pixelFormat = .rgba16Float
            pipelines["ecran"] = try appareil.makeRenderPipelineState(descriptor: d)
        } catch {
            print("Humalis : la passe des reflets à l’écran ne se compile pas : \(error)")
            return false
        }
        ecranActif = true
        couleur = nil
        return true
    }
    /// La passe des formes opaques : la couleur et la profondeur reprises, le terme et le poids du reflet effacés.
    func passeOpaques() -> MTLRenderPassDescriptor? {
        guard ecranActif, let couleur, let profondeur, let terme, let poids else { return nil }
        let p = MTLRenderPassDescriptor()
        p.colorAttachments[0].texture = couleur
        p.colorAttachments[0].loadAction = .load
        p.colorAttachments[0].storeAction = .store
        for (k, t) in [(1, terme), (2, poids)] {
            p.colorAttachments[k].texture = t
            p.colorAttachments[k].loadAction = .clear
            p.colorAttachments[k].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
            p.colorAttachments[k].storeAction = .store
        }
        p.depthAttachment.texture = profondeur
        p.depthAttachment.loadAction = .load
        p.depthAttachment.storeAction = .store
        return p
    }
    /// Après les opaques : la couleur seule, reprise (eau, transparents, dessins écrits à la main).
    func passeReprise() -> MTLRenderPassDescriptor? {
        guard let couleur, let profondeur else { return nil }
        let p = MTLRenderPassDescriptor()
        p.colorAttachments[0].texture = couleur
        p.colorAttachments[0].loadAction = .load
        p.colorAttachments[0].storeAction = .store
        p.depthAttachment.texture = profondeur
        p.depthAttachment.loadAction = .load
        p.depthAttachment.storeAction = .store
        return p
    }

    // @ecran:fin
    /// La vue-projection décalée d'une fraction de pixel (suite de Halton, 8 positions) pour le lissage.
    func decaler(_ vp: simd_float4x4) -> simd_float4x4 {
        let decalages: [(Float, Float)] = [${DECALAGES_LISSAGE.map(([x, y]) => `(${x}, ${y})`).join(', ')}]
        let (jx, jy) = decalages[image % decalages.count]
        let ox = 2 * jx / Float(max(1, rl)), oy = 2 * jy / Float(max(1, rh))
        var r = vp
        for c in 0..<4 {
            r[c].x = vp[c].x + ox * vp[c].w
            r[c].y = vp[c].y + oy * vp[c].w
        }
        return r
    }

    private func passe(_ commandes: MTLCommandBuffer, _ cible: MTLTexture, _ nom: String, chargement: MTLLoadAction = .dontCare, _ regler: (MTLRenderCommandEncoder) -> Void) {
        let p = MTLRenderPassDescriptor()
        p.colorAttachments[0].texture = cible
        p.colorAttachments[0].loadAction = chargement
        p.colorAttachments[0].storeAction = .store
        guard let pipeline = pipelines[nom], let enc = commandes.makeRenderCommandEncoder(descriptor: p) else { return }
        enc.setRenderPipelineState(pipeline)
        regler(enc)
        enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
        enc.endEncoding()
    }

    /// Après la scène : les passes, jusqu'à l'écran. Rend le tampon de commandes où la suite s'écrit (présentation comprise).
    func terminer(_ commandes: MTLCommandBuffer, ecran: MTLTexture, vueProjection: simd_float4x4, projection: simd_float4x4, miseAuPoint: (nette: Double, flou: Double)?, mesurer: Bool, id: String) -> MTLCommandBuffer {
        guard let couleur, let profondeur, historique.count == 2, expo.count == 2, luminance.count == 4, let flou else { return commandes }
        let maintenant = CACurrentMediaTime()
        let dt = Float(min(0.25, dernierTerminer.map { maintenant - $0 } ?? (1.0 / 60.0)))
        dernierTerminer = maintenant
        let invProj = projection.inverse
        let invVp = vueProjection.inverse
        var cb = commandes // @mesures
        let cb = commandes // @!mesures
        // @mesures:debut
        let mesurerCetteImage = mesurer && image % 30 == 0
        let durees = self.durees
        let echelleCourante = resolution.echelle
        /// Une image mesurée : chaque passe a son tampon de commandes, et la carte graphique dit son temps.
        func suivante(_ cle: String) {
            guard mesurerCetteImage, let nouveau = file.makeCommandBuffer() else { return }
            cb.addCompletedHandler { b in durees.noter(cle, (b.gpuEndTime - b.gpuStartTime) * 1000) }
            cb.commit()
            cb = nouveau
        }
        suivante("scene")
        // @mesures:fin
        let h = historique[courant], avant = historique[1 - courant]
        if let contact {
            passe(cb, contact, "contact") { enc in
                var r = PasseRealisteMetal(m0: invProj, a: SIMD4(1 / Float(rl), 1 / Float(rh), projection[1][1] * Float(rh) * 0.5, Float(image % 64)))
                enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
                enc.setFragmentTexture(profondeur, index: 0)
            }
            suivante("contact") // @mesures
        }
        // @ecran:debut
        if let ecranSortie, let terme, let poids {
            passe(cb, ecranSortie, "ecran") { enc in
                var r = PasseRealisteMetal(m0: invProj, m1: projection, a: SIMD4(1 / Float(rl), 1 / Float(rh), 0, 0))
                enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
                enc.setFragmentTexture(couleur, index: 0)
                enc.setFragmentTexture(profondeur, index: 1)
                enc.setFragmentTexture(terme, index: 2)
                enc.setFragmentTexture(poids, index: 3)
            }
            suivante("ecran") // @mesures
        }
        // @ecran:fin
        passe(cb, h, "lissage") { enc in
            var r = PasseRealisteMetal(m0: invVp, m1: vpPrecedente ?? vueProjection, a: SIMD4(1 / Float(rl), 1 / Float(rh), reinit ? 1 : ${MELANGE_LISSAGE}, contact != nil ? ${FORCE_CONTACT} : 0))
            enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
            enc.setFragmentTexture(couleur, index: 0) // @!ecran
            enc.setFragmentTexture(ecranSortie ?? couleur, index: 0) // @ecran
            enc.setFragmentTexture(contact ?? blanc, index: 1)
            enc.setFragmentTexture(profondeur, index: 2)
            enc.setFragmentTexture(avant, index: 3)
        }
        suivante("lissage") // @mesures
        if reglages.exposition == nil {
            passe(cb, luminance[0], "luminance") { enc in enc.setFragmentTexture(h, index: 0) }
            for k in 1..<4 {
                let de = luminance[k - 1]
                passe(cb, luminance[k], "reduction") { enc in
                    var r = PasseRealisteMetal(a: SIMD4(1 / Float(de.width), 1 / Float(de.height), 0, 0))
                    enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
                    enc.setFragmentTexture(de, index: 0)
                }
            }
            expoCourante = 1 - expoCourante
            let precedente = expo[1 - expoCourante]
            passe(cb, expo[expoCourante], "exposition") { enc in
                var r = PasseRealisteMetal(a: SIMD4(dt, reinit ? 1 : 0, 0, 0))
                enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
                enc.setFragmentTexture(luminance[3], index: 0)
                enc.setFragmentTexture(precedente, index: 1)
            }
            suivante("exposition") // @mesures
        }
        if let m = miseAuPoint {
            passe(cb, flou, "miseAuPoint") { enc in
                var r = PasseRealisteMetal(m0: invProj, a: SIMD4(1 / Float(rl), 1 / Float(rh), Float(max(0.05, m.nette)), Float(m.flou)), b: SIMD4(Float((2 + 12 * m.flou) * Double(rh) / 1080), 0, 0, 0))
                enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
                enc.setFragmentTexture(h, index: 0)
                enc.setFragmentTexture(profondeur, index: 1)
            }
            suivante("miseAuPoint") // @mesures
        }
        if !halo.isEmpty {
            for (i, n) in halo.enumerated() {
                let source = i == 0 ? h : halo[i - 1]
                passe(cb, n, "haloDescente") { enc in
                    var r = PasseRealisteMetal(a: SIMD4(1 / Float(source.width), 1 / Float(source.height), i == 0 ? 1 : 0, 0))
                    enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
                    enc.setFragmentTexture(source, index: 0)
                }
            }
            for i in stride(from: halo.count - 2, through: 0, by: -1) {
                let source = halo[i + 1]
                passe(cb, halo[i], "haloRemontee", chargement: .load) { enc in
                    var r = PasseRealisteMetal(a: SIMD4(1 / Float(source.width), 1 / Float(source.height), 0, 0))
                    enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
                    enc.setFragmentTexture(source, index: 0)
                }
            }
            suivante("halo") // @mesures
        }
        passe(cb, ecran, "finition") { enc in
            var r = PasseRealisteMetal(
                a: SIMD4(miseAuPoint != nil ? 1 : 0, halo.isEmpty ? 0 : forceHalo, halo.isEmpty ? 0 : 1 / Float(halo.count), Float(reglages.exposition ?? 0)),
                b: SIMD4(etalonnageLu ? Float(reglages.force) : 0, Float(tailleEtalonnage), Float(image % 64), 0)
            )
            enc.setFragmentBytes(&r, length: MemoryLayout<PasseRealisteMetal>.stride, index: 0)
            enc.setFragmentTexture(h, index: 0)
            enc.setFragmentTexture(flou, index: 1)
            enc.setFragmentTexture(halo.first ?? blanc, index: 2)
            enc.setFragmentTexture(expo[expoCourante], index: 3)
            enc.setFragmentTexture(etalonnage, index: 4)
        }
        // @mesures:debut
        if mesurerCetteImage {
            cb.addCompletedHandler { b in
                durees.noter("finition", (b.gpuEndTime - b.gpuStartTime) * 1000)
                let texte = durees.texte(echelleCourante)
                DispatchQueue.main.async { MesuresHumalis.commun.noterEffets(id, texte) }
            }
        }
        // @mesures:fin
        vpPrecedente = vueProjection
        courant = 1 - courant
        reinit = false
        image += 1
        return cb
    }
}
`;

/** `Humalis/Realiste.swift`, avec ou sans les mesures des effets. */
export const realisteSwift = (avecMesures = false, avecEcran = false): string => filtrerMesures(filtrerAccroche(SWIFT_SOURCE, 'ecran', avecEcran), avecMesures);
export const REALISTE_SWIFT_SOURCE = SWIFT_SOURCE;
