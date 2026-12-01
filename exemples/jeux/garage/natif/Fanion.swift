// Un fanion qui flotte, dessiné à la main avec Metal :
//   utiliser dessin 3d "Fanion" sur web "./natif/fanion.js" et sur apple "./natif/Fanion.swift"
// Humalis le crée une fois, puis l'appelle à chaque image, dans la passe de la scène 3d.
import MetalKit
import simd

final class Fanion: Dessin3dHumalis {
    private var pipeline: MTLRenderPipelineState?
    private var profondeur: MTLDepthStencilState?
    private var points: [SIMD2<Float>] = []

    private struct Uniformes {
        var vueProjection: simd_float4x4
        var modele: simd_float4x4
        var temps: Float
        var vent: Float
        var couleur: SIMD3<Float>
    }

    required init() {
        // Un triangle découpé en bandes, la pointe à droite : il ondule avec le temps.
        let n = 12
        for i in 0..<n {
            let a = Float(i) / Float(n), b = Float(i + 1) / Float(n)
            let ha = 0.5 * (1 - a), hb = 0.5 * (1 - b)
            points += [SIMD2(a, -ha), SIMD2(b, -hb), SIMD2(a, ha), SIMD2(a, ha), SIMD2(b, -hb), SIMD2(b, hb)]
        }
    }

    func dessiner(_ encodeur: MTLRenderCommandEncoder, _ c: Contexte3dHumalis) {
        if pipeline == nil {
            let source = """
            #include <metal_stdlib>
            using namespace metal;
            struct U { float4x4 vp; float4x4 m; float temps; float vent; float3 couleur; };
            struct S { float4 position [[position]]; float clair; };
            vertex S sommets(uint id [[vertex_id]], constant float2* points [[buffer(0)]], constant U& u [[buffer(1)]]) {
              float2 p = points[id];
              float onde = sin(p.x * 4.0f - u.temps * 6.0f) * 0.15f * u.vent * p.x;
              S s;
              s.clair = 0.75f + onde;
              s.position = u.vp * u.m * float4(p.x, p.y, onde, 1.0f);
              return s;
            }
            fragment float4 pixels(S s [[stage_in]], constant U& u [[buffer(1)]]) { return float4(u.couleur * s.clair, 1.0f); }
            """
            guard let bibliotheque = try? c.appareil.makeLibrary(source: source, options: nil) else { return }
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = bibliotheque.makeFunction(name: "sommets")
            d.fragmentFunction = bibliotheque.makeFunction(name: "pixels")
            d.colorAttachments[0].pixelFormat = c.formatCouleur
            d.depthAttachmentPixelFormat = c.formatProfondeur
            pipeline = try? c.appareil.makeRenderPipelineState(descriptor: d)
            let p = MTLDepthStencilDescriptor()
            p.depthCompareFunction = .less
            p.isDepthWriteEnabled = true
            profondeur = c.appareil.makeDepthStencilState(descriptor: p)
        }
        guard let pipeline else { return }
        var u = Uniformes(vueProjection: c.vueProjection, modele: c.modele, temps: Float(c.temps), vent: Float(c.reglages["vent"] ?? 1), couleur: SIMD3(0.95, 0.75, 0.1))
        encodeur.setRenderPipelineState(pipeline)
        encodeur.setDepthStencilState(profondeur)
        encodeur.setVertexBytes(points, length: points.count * MemoryLayout<SIMD2<Float>>.stride, index: 0)
        encodeur.setVertexBytes(&u, length: MemoryLayout<Uniformes>.stride, index: 1)
        encodeur.setFragmentBytes(&u, length: MemoryLayout<Uniformes>.stride, index: 1)
        encodeur.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: points.count)
    }
}
