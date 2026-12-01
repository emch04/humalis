// Un fanion qui flotte, dessiné à la main avec Direct3D 11 (par Vortice) :
//   utiliser dessin 3d "Fanion" sur web "…" et sur apple "…" et sur android "…" et sur windows "./natif/Fanion.cs"
// Humalis le crée une fois, puis l'appelle à chaque image, dans la passe de la scène 3d.
using System.Collections.Generic;
using System.Linq;
using Vortice.D3DCompiler;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;

namespace Humalis;

public sealed class Fanion : Dessin3dHumalis
{
    private ID3D11VertexShader? vs;
    private ID3D11PixelShader? ps;
    private ID3D11InputLayout? disposition;
    private ID3D11Buffer? points, constantes;
    private int n;

    private const string Source = @"
cbuffer U : register(b0) { float4x4 vp; float4x4 m; float4 reglages; };
struct S { float4 position : SV_POSITION; float clair : TEXCOORD0; };
S sommets(float2 p : POSITION) {
  float onde = sin(p.x * 4.0 - reglages.x * 6.0) * 0.15 * reglages.y * p.x;
  S s;
  s.clair = 0.75 + onde;
  s.position = mul(vp, mul(m, float4(p.x, p.y, onde, 1.0)));
  return s;
}
float4 pixels(S s) : SV_TARGET { return float4(float3(0.95, 0.75, 0.1) * s.clair, 1.0); }";

    public void Dessiner(Contexte3dHumalis c)
    {
        if (vs is null)
        {
            var codeVs = Compiler.Compile(Source, "sommets", "fanion", "vs_4_0");
            vs = c.Appareil.CreateVertexShader(codeVs.Span);
            ps = c.Appareil.CreatePixelShader(Compiler.Compile(Source, "pixels", "fanion", "ps_4_0").Span);
            disposition = c.Appareil.CreateInputLayout(new[] { new InputElementDescription("POSITION", 0, Format.R32G32_Float, 0, 0) }, codeVs.Span);
            // Un triangle découpé en bandes, la pointe à droite : il ondule avec le temps.
            var p = new List<float>();
            const int bandes = 12;
            for (var i = 0; i < bandes; i++)
            {
                float a = (float)i / bandes, b = (float)(i + 1) / bandes, ha = 0.5f * (1 - a), hb = 0.5f * (1 - b);
                p.AddRange(new[] { a, -ha, b, -hb, a, ha, a, ha, b, -hb, b, hb });
            }
            n = p.Count / 2;
            points = c.Appareil.CreateBuffer(p.ToArray(), new BufferDescription((uint)(p.Count * 4), BindFlags.VertexBuffer));
            constantes = c.Appareil.CreateBuffer(new BufferDescription(36 * 4, BindFlags.ConstantBuffer));
        }
        var vent = c.Reglages.TryGetValue("vent", out var v) ? (float)v : 1f;
        c.Contexte.UpdateSubresource<float>(c.VueProjection.Concat(c.Modele).Concat(new[] { (float)c.Temps, vent, 0, 0 }).ToArray(), constantes!);
        c.Contexte.IASetInputLayout(disposition);
        c.Contexte.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
        c.Contexte.IASetVertexBuffers(0, new[] { points! }, new uint[] { 8 }, new uint[] { 0 });
        c.Contexte.VSSetShader(vs);
        c.Contexte.VSSetConstantBuffer(0, constantes);
        c.Contexte.PSSetShader(ps);
        c.Contexte.Draw((uint)n, 0);
    }
}
