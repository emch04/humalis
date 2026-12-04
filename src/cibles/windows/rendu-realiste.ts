/**
 * Le rendu réaliste (palier R2) sur Windows : `Humalis/Realiste.cs`, la chaîne d'image sur Direct3D 11, écrit seulement
 * quand une scène a « rendu realiste ». Les fonctions des passes viennent de `commun/rendu-realiste.ts` (traduites en
 * HLSL) ; seules les portes sont écrites ici, pour le profil 4_0 (SampleLevel, pas de Gather ni de calcul).
 *
 * Les registres des passes (b7, t11 à t15, s3 et s4) ne recouvrent aucun de ceux de la scène : rien n'est à relier
 * entre deux images. Repère : comme Metal, l'origine des textures est en haut à gauche, la profondeur va de 0 à 1.
 */
import { hlslEcran } from '../commun/reflets-ecran.js';
import { filtrerAccroche } from '../commun/lumiere-indirecte.js';
import { traduireNuanceur } from '../commun/nuanceurs.js';
import { ATTENTE_REMONTEE_MAX_MS, ATTENTE_REMONTEE_MS, CRANS_RESOLUTION, DECALAGES_LISSAGE, DUREE_BAISSE_MS, FORCE_CONTACT, HALO_DEFAUT, HALO_PART, MELANGE_LISSAGE, RAYON_CONTACT, REALISTE, SEUIL_BAISSE_MS, SEUIL_TENUE_MS, TAILLE_LUMINANCE } from '../commun/rendu-realiste.js';
import { filtrerMesures } from '../commun/mesures-scene.js';

/** Les variantes « haute dynamique » du HLSL de la scène (dans jeux3d.ts, qui les emploie). */
export { HLSL_HD, HLSL_MATIERE_HD } from './jeux3d.js';

const r = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

/** Les points d'entrée des passes (pixels), dans l'ordre de la chaîne. */
export const POINTS_ENTREE_HLSL_REALISTE = ['contactRealiste', 'lissageRealiste', 'luminanceRealiste', 'reductionRealiste', 'expositionRealiste', 'miseAuPointRealiste', 'haloDescenteRealiste', 'haloRemonteeRealiste', 'finitionRealiste'] as const;

export const HLSL_REALISTE = `${traduireNuanceur(REALISTE, 'hlsl')}
cbuffer PasseRealiste : register(b7) { float4x4 rM0; float4x4 rM1; float4 rA; float4 rB; float4 rC; };
Texture2D rT0 : register(t11);
Texture2D rT1 : register(t12);
Texture2D rT2 : register(t13);
Texture2D rT3 : register(t14);
Texture3D rEtalonnage : register(t15);
SamplerState rLineaire : register(s3);
SamplerState rProche : register(s4);
struct SortieRealiste { float4 position : SV_POSITION; float2 uv : TEXCOORD0; };
SortieRealiste pleinEcranRealiste(uint id : SV_VertexID) {
  float2 p = float2((float)((id << 1) & 2), (float)(id & 2));
  SortieRealiste s;
  s.uv = float2(p.x, 1.0 - p.y);
  s.position = float4(p * 2.0 - 1.0, 0.0, 1.0);
  return s;
}
float3 positionVueRealiste(Texture2D prof, float4x4 invProj, float2 uv) {
  float d = prof.SampleLevel(rProche, uv, 0).r;
  float4 v = mul(invProj, float4(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, d, 1.0));
  return v.xyz / v.w;
}
// L'ombre de contact. rM0 : l'inverse de la projection ; rA : texel de la profondeur, pixels par mètre à 1 m, image ; rT0 : profondeur.
float4 contactRealiste(SortieRealiste e) : SV_TARGET {
  float d = rT0.SampleLevel(rProche, e.uv, 0).r;
  if (d >= 1.0) return float4(1.0, 1.0, 1.0, 1.0);
  float2 texel = rA.xy;
  float3 p = positionVueRealiste(rT0, rM0, e.uv);
  float3 n = normaleProfondeurHumalis(p, positionVueRealiste(rT0, rM0, e.uv - float2(texel.x, 0.0)), positionVueRealiste(rT0, rM0, e.uv + float2(texel.x, 0.0)), positionVueRealiste(rT0, rM0, e.uv + float2(0.0, texel.y)), positionVueRealiste(rT0, rM0, e.uv - float2(0.0, texel.y)));
  float rayonPx = min(${r(RAYON_CONTACT)} * rA.z / max(-p.z, 0.1), 0.12 / texel.y);
  float angle = bruitHumalis(e.position.xy, rA.w) * 6.2831853;
  float somme = 0.0;
  [unroll] for (int i = 0; i < 8; i++) {
    float2 o = spiraleHumalis((float)i, 8.0, angle) * rayonPx * texel;
    somme += contactEchantillonHumalis(p, n, positionVueRealiste(rT0, rM0, e.uv + o), ${r(RAYON_CONTACT)});
  }
  float a = contactHumalis(somme, 8.0, 1.6);
  return float4(a, a, a, 1.0);
}
float4 echantillonLissage(float2 uv) {
  float4 c = rT0.SampleLevel(rLineaire, uv, 0);
  return float4(c.rgb * lerp(1.0, rT1.SampleLevel(rLineaire, uv, 0).r, rA.w), c.a);
}
// Le lissage. rM0 : l'inverse de la vue-projection ; rM1 : la précédente ; rA : texel, mélange, force du contact ;
// rT0 : couleur, rT1 : contact, rT2 : profondeur, rT3 : historique.
float4 lissageRealiste(SortieRealiste e) : SV_TARGET {
  float4 courant = echantillonLissage(e.uv);
  float3 cc = versYcocgHumalis(compresserHumalis(courant.rgb));
  float3 mini = cc;
  float3 maxi = cc;
  [unroll] for (int y = -1; y <= 1; y++) {
    [unroll] for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      float3 v = versYcocgHumalis(compresserHumalis(echantillonLissage(e.uv + float2((float)x, (float)y) * rA.xy).rgb));
      mini = min(mini, v);
      maxi = max(maxi, v);
    }
  }
  float d = rT2.SampleLevel(rProche, e.uv, 0).r;
  float2 ndc = reprojeterHumalis(rM0, rM1, float3(e.uv.x * 2.0 - 1.0, 1.0 - e.uv.y * 2.0, d));
  float2 avant = float2(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  float melange = rA.z;
  if (avant.x < 0.0 || avant.y < 0.0 || avant.x > 1.0 || avant.y > 1.0) melange = 1.0;
  float4 h = rT3.SampleLevel(rLineaire, avant, 0);
  // Une remise à zéro, ou un historique illisible (une texture neuve de Direct3D n'est pas forcément à zéro) : l'image courante.
  if (melange > 0.999 || any(isnan(h))) return courant;
  float3 hc = bornerHistoriqueHumalis(versYcocgHumalis(compresserHumalis(h.rgb)), mini, maxi);
  float3 resultat = lerp(hc, cc, melange);
  return float4(decompresserHumalis(depuisYcocgHumalis(resultat)), lerp(h.a, courant.a, melange));
}
// La luminance (log₂), pondérée vers le centre, réduite à ${TAILLE_LUMINANCE} × ${TAILLE_LUMINANCE}. rT0 : l'image.
float4 luminanceRealiste(SortieRealiste e) : SV_TARGET {
  float s = 0.0;
  [unroll] for (int i = 0; i < 4; i++) {
    float2 o = float2((float)(i & 1) - 0.5, (float)(i >> 1) - 0.5) * (0.5 / ${r(TAILLE_LUMINANCE)});
    s += clamp(log2(max(luminanceHumalis(rT0.SampleLevel(rLineaire, e.uv + o, 0).rgb), 0.00001)), -16.0, 16.0);
  }
  float w = poidsCentreHumalis(e.uv);
  return float4(s * 0.25 * w, w, 0.0, 1.0);
}
// Une réduction par 4. rA : texel de la source ; rT0 : la source.
float4 reductionRealiste(SortieRealiste e) : SV_TARGET {
  float2 s = rT0.SampleLevel(rLineaire, e.uv + float2(-1.0, -1.0) * rA.xy, 0).rg + rT0.SampleLevel(rLineaire, e.uv + float2(1.0, -1.0) * rA.xy, 0).rg + rT0.SampleLevel(rLineaire, e.uv + float2(-1.0, 1.0) * rA.xy, 0).rg + rT0.SampleLevel(rLineaire, e.uv + float2(1.0, 1.0) * rA.xy, 0).rg;
  return float4(s * 0.25, 0.0, 1.0);
}
// L'exposition. rA : écart de temps (s), remise à zéro ; rT0 : luminance 1 × 1, rT1 : exposition précédente.
float4 expositionRealiste(SortieRealiste e) : SV_TARGET {
  float2 l = rT0.SampleLevel(rLineaire, float2(0.5, 0.5), 0).rg;
  float cible = expositionCibleHumalis(l.x / max(l.y, 0.0001), 1.0);
  float v = rA.y > 0.5 ? cible : adapterExpositionHumalis(rT1.SampleLevel(rLineaire, float2(0.5, 0.5), 0).r, cible, rA.x);
  return float4(v, 0.0, 0.0, 1.0);
}
// La mise au point. rM0 : l'inverse de la projection ; rA : texel, distance nette, flou ; rB.x : rayon maximal (pixels) ;
// rT0 : historique, rT1 : profondeur.
float4 miseAuPointRealiste(SortieRealiste e) : SV_TARGET {
  float dC = -positionVueRealiste(rT1, rM0, e.uv).z;
  float cocC = cercleConfusionHumalis(dC, rA.z, rA.w);
  float3 somme = rT0.SampleLevel(rLineaire, e.uv, 0).rgb;
  float poids = 1.0;
  [unroll] for (int i = 0; i < 16; i++) {
    float2 s = spiraleHumalis((float)i, 16.0, 0.0);
    float2 uv = e.uv + s * rB.x * rA.xy;
    float dS = -positionVueRealiste(rT1, rM0, uv).z;
    float w = poidsFlouHumalis(cercleConfusionHumalis(dS, rA.z, rA.w), cocC, length(s), dS < dC ? 1.0 : 0.0);
    somme += rT0.SampleLevel(rLineaire, uv, 0).rgb * w;
    poids += w;
  }
  return float4(somme / poids, cocC);
}
float3 lireHalo(float2 uv, float x, float y) { return rT0.SampleLevel(rLineaire, uv + float2(x, y) * rA.xy, 0).rgb; }
// La descente du halo. rA : texel de la source, premier niveau ; rT0 : la source.
float4 haloDescenteRealiste(SortieRealiste e) : SV_TARGET {
  float2 u = e.uv;
  return float4(descenteHaloHumalis(lireHalo(u, -2.0, -2.0), lireHalo(u, 0.0, -2.0), lireHalo(u, 2.0, -2.0), lireHalo(u, -2.0, 0.0), lireHalo(u, 0.0, 0.0), lireHalo(u, 2.0, 0.0), lireHalo(u, -2.0, 2.0), lireHalo(u, 0.0, 2.0), lireHalo(u, 2.0, 2.0), lireHalo(u, -1.0, -1.0), lireHalo(u, 1.0, -1.0), lireHalo(u, -1.0, 1.0), lireHalo(u, 1.0, 1.0), rA.z), 1.0);
}
// La remontée du halo (ajoutée au niveau plus fin). rA : texel de la source ; rT0 : la source.
float4 haloRemonteeRealiste(SortieRealiste e) : SV_TARGET {
  float2 u = e.uv;
  return float4(remonteeHaloHumalis(lireHalo(u, -1.0, -1.0), lireHalo(u, 0.0, -1.0), lireHalo(u, 1.0, -1.0), lireHalo(u, -1.0, 0.0), lireHalo(u, 0.0, 0.0), lireHalo(u, 1.0, 0.0), lireHalo(u, -1.0, 1.0), lireHalo(u, 0.0, 1.0), lireHalo(u, 1.0, 1.0)), 1.0);
}
// La finition. rA : mise au point, force du halo, norme du halo, exposition fixe ; rB : force et taille de l'étalonnage,
// image ; rT0 : historique, rT1 : flou, rT2 : halo, rT3 : exposition, rEtalonnage : la table 3D.
float4 finitionRealiste(SortieRealiste e) : SV_TARGET {
  float4 h = rT0.SampleLevel(rLineaire, e.uv, 0);
  float3 c = h.rgb;
  if (rA.x > 0.5) {
    float4 f = rT1.SampleLevel(rLineaire, e.uv, 0);
    c = lerp(c, f.rgb, smoothstep(0.05, 0.5, f.a));
  }
  if (rA.y > 0.0) c = lerp(c, rT2.SampleLevel(rLineaire, e.uv, 0).rgb * rA.z, rA.y);
  float ex = rA.w > 0.0 ? rA.w : rT3.SampleLevel(rLineaire, float2(0.5, 0.5), 0).r;
  float3 v = agxHumalis(c * ex);
  if (rB.x > 0.0) v = lerp(v, rEtalonnage.SampleLevel(rLineaire, coordEtalonnageHumalis(v, rB.y), 0).rgb, rB.x);
  float b = (bruitHumalis(e.position.xy, rB.z) - 0.5) / 255.0;
  v += float3(b, b, b);
  return float4(v, h.a);
}
`;

const CS_SOURCE = String.raw`// Produit par Humalis : le rendu réaliste sur Direct3D 11 (haute dynamique, ombre de contact, lissage, exposition, mise au point, halo, AgX, étalonnage).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using Vortice.D3DCompiler;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;

namespace Humalis;

/// <summary>Les réglages d'une scène réaliste (« rendu realiste avec exposition 1,2 et halo 0,6 », « etalonnage "…" a 60 % »).</summary>
public sealed record ReglagesRealisteHumalis(double? Exposition = null, double? Halo = null, bool SansHalo = false, bool SansContact = false, string? Etalonnage = null, double Force = 1.0);

/// <summary>
/// La résolution du rendu, adaptée à l'appareil (la même règle que le web) : un cran de moins au-dessus de ${SEUIL_BAISSE_MS} ms pendant
/// ${DUREE_BAISSE_MS} ms, un cran de plus après ${ATTENTE_REMONTEE_MS} ms à 60 images par seconde (attente doublée à chaque échec, ${ATTENTE_REMONTEE_MAX_MS} ms au plus).
/// </summary>
public sealed class ResolutionAdaptativeHumalis
{
    private static readonly double[] Crans = { ${CRANS_RESOLUTION.map(r).join(', ')} };
    private int cran;
    private double moyenne = 16.7, lentDepuis = -1, tenuDepuis = -1, attente = ${ATTENTE_REMONTEE_MS}.0, derniereRemontee = double.NegativeInfinity;
    public double Echelle { get; private set; } = 1.0;

    public bool Noter(double dureeMs, double maintenantMs)
    {
        moyenne = moyenne * 0.9 + Math.Min(dureeMs, 100) * 0.1;
        if (moyenne > ${SEUIL_BAISSE_MS})
        {
            tenuDepuis = -1;
            if (lentDepuis < 0) lentDepuis = maintenantMs;
            if (maintenantMs - lentDepuis >= ${DUREE_BAISSE_MS} && cran < Crans.Length - 1)
            {
                cran++;
                Echelle = Crans[cran];
                lentDepuis = maintenantMs;
                if (maintenantMs - derniereRemontee < 5000) attente = Math.Min(attente * 2, ${ATTENTE_REMONTEE_MAX_MS});
                return true;
            }
            return false;
        }
        lentDepuis = -1;
        if (moyenne < ${SEUIL_TENUE_MS})
        {
            if (tenuDepuis < 0) tenuDepuis = maintenantMs;
            if (maintenantMs - tenuDepuis >= attente && cran > 0)
            {
                cran--;
                Echelle = Crans[cran];
                tenuDepuis = maintenantMs;
                derniereRemontee = maintenantMs;
                return true;
            }
        }
        else tenuDepuis = -1;
        return false;
    }
}

/// <summary>La chaîne d'image d'une scène réaliste : la scène en R16G16B16A16, puis les passes jusqu'à la cible de l'image.</summary>
public sealed class ChaineRealisteHumalis : IDisposable
{
    private sealed class Cible : IDisposable
    {
        public ID3D11Texture2D Tex = null!;
        public ID3D11RenderTargetView Rtv = null!;
        public ID3D11ShaderResourceView Srv = null!;
        public int L, H;
        public void Dispose() { Srv.Dispose(); Rtv.Dispose(); Tex.Dispose(); }
    }

    private static readonly float[][] Decalages = { ${DECALAGES_LISSAGE.map(([x, y]) => `new[] { ${r(x)}f, ${r(y)}f }`).join(', ')} };
    private readonly ID3D11Device appareil;
    private readonly ID3D11DeviceContext ctx;
    private readonly ReglagesRealisteHumalis reglages;
    private readonly ResolutionAdaptativeHumalis resolution = new();
    private readonly Dictionary<string, ID3D11PixelShader> pixels = new();
    private readonly ID3D11VertexShader sommets;
    private readonly ID3D11Buffer cb;
    private readonly ID3D11SamplerState lineaire, proche;
    private readonly ID3D11BlendState additif;
    private readonly ID3D11ShaderResourceView blanc;
    private ID3D11ShaderResourceView etalonnage;
    private readonly float forceHalo;
    private readonly bool etalonnageLu;
    private readonly float tailleEtalonnage = 2;
    private int rl, rh, courant, expoCourante, image;
    private bool reinit = true;
    private Cible? scene, contact, flou;
    // @ecran:debut
    /// <summary>Les reflets à l'écran (palier R3) : le terme et le poids du reflet écrits par la scène, et la sortie de la passe.</summary>
    private bool ecranActif;
    private Cible? terme, poids, ecran;
    // @ecran:fin
    private ID3D11Texture2D? profondeurTex;
    private ID3D11DepthStencilView? profondeurDsv;
    private ID3D11ShaderResourceView? profondeurSrv;
    private readonly List<Cible> historique = new(), halo = new(), luminance = new(), expo = new();
    private readonly Stopwatch horloge = Stopwatch.StartNew();
    private double? dernier, dernierTerminer;
    private float[]? vpPrecedente;
    // @mesures:debut
    private readonly Dictionary<string, double> durees = new();
    private ID3D11Query? requete;
    private bool mesurerCetteImage;
    private double debutScene;
    /// <summary>Attend la carte graphique (une requête d'événement) et rend l'instant.</summary>
    private double Attendre()
    {
        requete ??= appareil.CreateQuery(new QueryDescription(QueryType.Event, QueryFlags.None));
        ctx.End(requete);
        ctx.Flush();
        while (ctx.GetData(requete, IntPtr.Zero, 0, AsyncGetDataFlags.None).Code == 1) { }
        return horloge.Elapsed.TotalMilliseconds;
    }
    private double Noter(string cle, double debut)
    {
        var ms = Attendre() - debut;
        durees[cle] = durees.TryGetValue(cle, out var v) ? v * 0.7 + ms * 0.3 : ms;
        return horloge.Elapsed.TotalMilliseconds;
    }
    private string TexteEffets()
    {
        var fr = CultureInfo.GetCultureInfo("fr-FR");
        string D1(double v) => v.ToString("0.0", fr);
        var morceaux = new List<string> { $"Réaliste {Math.Round(resolution.Echelle * 100)} %", $"scène {D1(durees.TryGetValue("scene", out var s) ? s : 0)}" };
        foreach (var (nom, cle) in new[] { ("contact", "contact"), ("lissage", "lissage"), ("exposition", "exposition"), ("halo", "halo"), ("mise au point", "miseAuPoint"), ("finition", "finition") }) // @!ecran
        foreach (var (nom, cle) in new[] { ("contact", "contact"), ("reflets écran", "ecran"), ("lissage", "lissage"), ("exposition", "exposition"), ("halo", "halo"), ("mise au point", "miseAuPoint"), ("finition", "finition") }) // @ecran
            if (durees.TryGetValue(cle, out var v)) morceaux.Add($"{nom} {D1(v)}");
        return string.Join(" · ", morceaux) + " ms";
    }
    // @mesures:fin

    public ChaineRealisteHumalis(ID3D11Device appareil, ID3D11DeviceContext ctx, string profil, ReglagesRealisteHumalis reglages)
    {
        this.appareil = appareil;
        this.ctx = ctx;
        this.reglages = reglages;
        var source = ${JSON.stringify(HLSL_REALISTE)};
        sommets = appareil.CreateVertexShader(Compiler.Compile(source, "pleinEcranRealiste", "realiste", "vs_" + profil).Span);
        foreach (var nom in new[] { ${POINTS_ENTREE_HLSL_REALISTE.map((p) => JSON.stringify(p)).join(', ')} })
            pixels[nom] = appareil.CreatePixelShader(Compiler.Compile(source, nom, "realiste", "ps_" + profil).Span);
        cb = appareil.CreateBuffer(new BufferDescription(176, BindFlags.ConstantBuffer));
        lineaire = appareil.CreateSamplerState(new SamplerDescription(Filter.MinMagMipLinear, TextureAddressMode.Clamp, TextureAddressMode.Clamp, TextureAddressMode.Clamp));
        proche = appareil.CreateSamplerState(new SamplerDescription(Filter.MinMagMipPoint, TextureAddressMode.Clamp, TextureAddressMode.Clamp, TextureAddressMode.Clamp));
        var desc = new BlendDescription();
        desc.RenderTarget[0] = new RenderTargetBlendDescription
        {
            BlendEnable = true,
            SourceBlend = Blend.One,
            DestinationBlend = Blend.One,
            BlendOperation = BlendOperation.Add,
            SourceBlendAlpha = Blend.One,
            DestinationBlendAlpha = Blend.One,
            BlendOperationAlpha = BlendOperation.Add,
            RenderTargetWriteMask = ColorWriteEnable.All,
        };
        additif = appareil.CreateBlendState(desc);
        forceHalo = reglages.SansHalo ? 0f : (float)(reglages.Halo ?? ${HALO_DEFAUT}) * ${r(HALO_PART)}f;
        blanc = Texture2d(new byte[] { 255, 255, 255, 255 }, 1, 1);
        var neutre = new byte[32];
        for (var i = 0; i < 8; i++) { neutre[i * 4] = (byte)((i & 1) * 255); neutre[i * 4 + 1] = (byte)(((i >> 1) & 1) * 255); neutre[i * 4 + 2] = (byte)(((i >> 2) & 1) * 255); neutre[i * 4 + 3] = 255; }
        etalonnage = Table(2, neutre, 0);
        if (reglages.Etalonnage is string nom2)
        {
            try
            {
                var o = Medias.Adresse(nom2) is Uri u ? File.ReadAllBytes(u.LocalPath) : null;
                if (o is not null && o.Length >= 12 && o[0] == 0x48 && o[1] == 0x4C && o[2] == 0x55 && o[3] == 0x54)
                {
                    var tailleU = BitConverter.ToUInt32(o, 8);
                    if (tailleU >= 2 && tailleU <= 256 && o.Length - 12 >= (int)tailleU * (int)tailleU * (int)tailleU * 4)
                    {
                        var taille = (int)tailleU;
                        etalonnage.Dispose();
                        etalonnage = Table(taille, o, 12);
                        tailleEtalonnage = taille;
                        etalonnageLu = true;
                    }
                }
            }
            catch (Exception e) { Debug.WriteLine($"Humalis : la table d’étalonnage « {nom2} » ne se lit pas : {e.Message}"); }
        }
    }

    private ID3D11ShaderResourceView Texture2d(byte[] pixels, int l, int h)
    {
        var poignee = GCHandle.Alloc(pixels, GCHandleType.Pinned);
        try
        {
            using var t = appareil.CreateTexture2D(new Texture2DDescription(Format.R8G8B8A8_UNorm, (uint)l, (uint)h, 1, 1, BindFlags.ShaderResource), new[] { new SubresourceData(poignee.AddrOfPinnedObject(), (uint)(l * 4)) });
            return appareil.CreateShaderResourceView(t);
        }
        finally { poignee.Free(); }
    }

    private ID3D11ShaderResourceView Table(int taille, byte[] octets, int debut)
    {
        var poignee = GCHandle.Alloc(octets, GCHandleType.Pinned);
        try
        {
            var donnee = new SubresourceData(poignee.AddrOfPinnedObject() + debut, (uint)(taille * 4), (uint)(taille * taille * 4));
            using var t = appareil.CreateTexture3D(new Texture3DDescription(Format.R8G8B8A8_UNorm, (uint)taille, (uint)taille, (uint)taille, 1, BindFlags.ShaderResource, ResourceUsage.Default, CpuAccessFlags.None, ResourceOptionFlags.None), donnee);
            return appareil.CreateShaderResourceView(t);
        }
        finally { poignee.Free(); }
    }

    private Cible NouvelleCible(int l, int h, Format format = Format.R16G16B16A16_Float)
    {
        l = Math.Max(1, l); h = Math.Max(1, h);
        var tex = appareil.CreateTexture2D(new Texture2DDescription(format, (uint)l, (uint)h, 1, 1, BindFlags.RenderTarget | BindFlags.ShaderResource));
        return new Cible { Tex = tex, Rtv = appareil.CreateRenderTargetView(tex), Srv = appareil.CreateShaderResourceView(tex), L = l, H = h };
    }

    private void Liberer()
    {
        scene?.Dispose(); contact?.Dispose(); flou?.Dispose();
        terme?.Dispose(); poids?.Dispose(); ecran?.Dispose(); terme = poids = ecran = null; // @ecran
        foreach (var c in historique) c.Dispose();
        foreach (var c in halo) c.Dispose();
        foreach (var c in luminance) c.Dispose();
        foreach (var c in expo) c.Dispose();
        historique.Clear(); halo.Clear(); luminance.Clear(); expo.Clear();
        profondeurSrv?.Dispose(); profondeurDsv?.Dispose(); profondeurTex?.Dispose();
    }

    private void Allouer()
    {
        Liberer();
        scene = NouvelleCible(rl, rh);
        profondeurTex = appareil.CreateTexture2D(new Texture2DDescription(Format.R32_Typeless, (uint)rl, (uint)rh, 1, 1, BindFlags.DepthStencil | BindFlags.ShaderResource));
        profondeurDsv = appareil.CreateDepthStencilView(profondeurTex, new DepthStencilViewDescription(profondeurTex, DepthStencilViewDimension.Texture2D, Format.D32_Float));
        profondeurSrv = appareil.CreateShaderResourceView(profondeurTex, new ShaderResourceViewDescription(profondeurTex, ShaderResourceViewDimension.Texture2D, Format.R32_Float));
        contact = reglages.SansContact ? null : NouvelleCible(rl, rh, Format.R8G8B8A8_UNorm);
        if (ecranActif) { terme = NouvelleCible(rl, rh); poids = NouvelleCible(rl, rh); ecran = NouvelleCible(rl, rh); } // @ecran
        historique.Add(NouvelleCible(rl, rh)); historique.Add(NouvelleCible(rl, rh));
        flou = NouvelleCible(rl / 2, rh / 2);
        if (forceHalo > 0) for (var i = 0; i < 5; i++) halo.Add(NouvelleCible(rl >> (1 + i), rh >> (1 + i)));
        foreach (var t in new[] { ${TAILLE_LUMINANCE}, 16, 4, 1 }) luminance.Add(NouvelleCible(t, t));
        expo.Add(NouvelleCible(1, 1)); expo.Add(NouvelleCible(1, 1));
        reinit = true;
    }

    /// <summary>La résolution du rendu, de 0,7 à 1.</summary>
    public double Echelle => resolution.Echelle;

    /// <summary>Avant la scène : la taille du rendu (adaptée à l'appareil), la cible de la scène effacée et liée.</summary>
    public void Commencer(int largeurEcran, int hauteurEcran, float[] fond, bool mesurer)
    {
        var maintenant = horloge.Elapsed.TotalMilliseconds;
        var duree = dernier is double d ? maintenant - d : 16.7;
        dernier = maintenant;
        var change = resolution.Noter(duree, maintenant);
        var l = Math.Max(1, (int)Math.Round(largeurEcran * resolution.Echelle));
        var h = Math.Max(1, (int)Math.Round(hauteurEcran * resolution.Echelle));
        if (change || l != rl || h != rh || scene is null)
        {
            rl = l; rh = h;
            Allouer();
        }
        // @mesures:debut
        mesurerCetteImage = mesurer && image % 30 == 0;
        if (mesurerCetteImage) debutScene = Attendre();
        // @mesures:fin
        ctx.ClearRenderTargetView(scene!.Rtv, new Vortice.Mathematics.Color4(fond[0], fond[1], fond[2], fond[3]));
        ctx.ClearDepthStencilView(profondeurDsv!, DepthStencilClearFlags.Depth, 1, 0);
        if (terme is not null) { ctx.ClearRenderTargetView(terme.Rtv, new Vortice.Mathematics.Color4(0, 0, 0, 0)); ctx.ClearRenderTargetView(poids!.Rtv, new Vortice.Mathematics.Color4(0, 0, 0, 0)); } // @ecran
        ctx.OMSetRenderTargets(scene.Rtv, profondeurDsv);
        ctx.RSSetViewport(new Vortice.Mathematics.Viewport(rl, rh));
    }

    // @ecran:debut
    /// <summary>Les reflets à l'écran (choix C4 : sur ordinateur) : la scène écrira aussi le terme et le poids du reflet.</summary>
    public void ActiverEcran()
    {
        if (ecranActif) return;
        var source = ${JSON.stringify(HLSL_REALISTE)} + ${JSON.stringify(hlslEcran())};
        pixels["ecranRealiste"] = appareil.CreatePixelShader(Compiler.Compile(source, "ecranRealiste", "realiste", "ps_5_0").Span);
        ecranActif = true;
        scene?.Dispose(); scene = null;
    }
    public bool Ecran => ecranActif;
    /// <summary>Pendant les formes opaques : les trois cibles ; avant et après (ciel, eau, transparents) : la couleur seule.</summary>
    public void SortiesEcran(bool toutes)
    {
        if (scene is null || terme is null || poids is null) return;
        if (toutes) ctx.OMSetRenderTargets(new[] { scene.Rtv, terme.Rtv, poids.Rtv }, profondeurDsv);
        else ctx.OMSetRenderTargets(scene.Rtv, profondeurDsv);
    }

    // @ecran:fin
    /// <summary>La vue-projection décalée d'une fraction de pixel (suite de Halton) pour le lissage.</summary>
    public float[] Decaler(float[] vp)
    {
        var j = Decalages[image % Decalages.Length];
        float ox = 2f * j[0] / Math.Max(1, rl), oy = 2f * j[1] / Math.Max(1, rh);
        var r = (float[])vp.Clone();
        for (var c = 0; c < 4; c++)
        {
            r[c * 4] = vp[c * 4] + ox * vp[c * 4 + 3];
            r[c * 4 + 1] = vp[c * 4 + 1] + oy * vp[c * 4 + 3];
        }
        return r;
    }

    private void Passe(ID3D11RenderTargetView cible, int l, int h, string nom, float[] m0, float[] m1, float[] a, float[] b, params ID3D11ShaderResourceView?[] textures)
    {
        var donnees = new float[44];
        Array.Copy(m0, 0, donnees, 0, 16);
        Array.Copy(m1, 0, donnees, 16, 16);
        Array.Copy(a, 0, donnees, 32, 4);
        Array.Copy(b, 0, donnees, 36, 4);
        ctx.UpdateSubresource<float>(donnees, cb);
        ctx.OMSetRenderTargets(cible, null);
        ctx.RSSetViewport(new Vortice.Mathematics.Viewport(l, h));
        ctx.IASetInputLayout(null);
        ctx.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
        ctx.VSSetShader(sommets);
        ctx.PSSetShader(pixels[nom]);
        ctx.PSSetConstantBuffer(7, cb);
        ctx.PSSetSampler(3, lineaire);
        ctx.PSSetSampler(4, proche);
        for (var k = 0; k < 4; k++) ctx.PSSetShaderResource((uint)(11 + k), k < textures.Length ? textures[k]! : blanc);
        ctx.PSSetShaderResource(15, etalonnage);
        ctx.Draw(3, 0);
        // Les textures redeviennent des cibles à la passe suivante : elles ne restent pas liées en lecture.
        ctx.PSSetShaderResources(11, new ID3D11ShaderResourceView[] { null!, null!, null!, null! });
    }

    private static readonly float[] Identite = { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 };

    /// <summary>Après la scène : les passes, jusqu'à la cible de l'image (vueEcran). miseAuPoint : distance nette et flou, ou null.</summary>
    public void Terminer(ID3D11RenderTargetView vueEcran, int largeurEcran, int hauteurEcran, float[] vp, float[] invVp, float[] proj, float[] invProj, (double Nette, double Flou)? miseAuPoint, string id)
    {
        if (scene is null || flou is null) return;
        var maintenant = horloge.Elapsed.TotalMilliseconds;
        var dt = (float)Math.Min(0.25, dernierTerminer is double d ? (maintenant - d) / 1000 : 1.0 / 60);
        dernierTerminer = maintenant;
        ctx.OMSetBlendState(null);
        double t = 0; // @mesures
        if (mesurerCetteImage) t = Noter("scene", debutScene); // @mesures
        var h = historique[courant];
        var avant = historique[1 - courant];
        float tx = 1f / rl, ty = 1f / rh;
        if (contact is not null)
        {
            Passe(contact.Rtv, contact.L, contact.H, "contactRealiste", invProj, Identite, new[] { tx, ty, proj[5] * rh * 0.5f, image % 64 }, new float[4], profondeurSrv);
            if (mesurerCetteImage) t = Noter("contact", t); // @mesures
        }
        // @ecran:debut
        if (ecran is not null && terme is not null && poids is not null)
        {
            Passe(ecran.Rtv, ecran.L, ecran.H, "ecranRealiste", invProj, proj, new[] { tx, ty, 0f, 0f }, new float[4], scene.Srv, profondeurSrv, terme.Srv, poids.Srv);
            if (mesurerCetteImage) t = Noter("ecran", t); // @mesures
        }
        // @ecran:fin
        Passe(h.Rtv, h.L, h.H, "lissageRealiste", invVp, vpPrecedente ?? vp, new[] { tx, ty, reinit ? 1f : ${r(MELANGE_LISSAGE)}f, contact is not null ? ${r(FORCE_CONTACT)}f : 0f }, new float[4], scene.Srv, contact?.Srv ?? blanc, profondeurSrv, avant.Srv); // @!ecran
        Passe(h.Rtv, h.L, h.H, "lissageRealiste", invVp, vpPrecedente ?? vp, new[] { tx, ty, reinit ? 1f : ${r(MELANGE_LISSAGE)}f, contact is not null ? ${r(FORCE_CONTACT)}f : 0f }, new float[4], ecran?.Srv ?? scene.Srv, contact?.Srv ?? blanc, profondeurSrv, avant.Srv); // @ecran
        if (mesurerCetteImage) t = Noter("lissage", t); // @mesures
        if (reglages.Exposition is null)
        {
            Passe(luminance[0].Rtv, luminance[0].L, luminance[0].H, "luminanceRealiste", Identite, Identite, new float[4], new float[4], h.Srv);
            for (var k = 1; k < 4; k++)
            {
                var de = luminance[k - 1];
                Passe(luminance[k].Rtv, luminance[k].L, luminance[k].H, "reductionRealiste", Identite, Identite, new[] { 1f / de.L, 1f / de.H, 0, 0 }, new float[4], de.Srv);
            }
            expoCourante = 1 - expoCourante;
            Passe(expo[expoCourante].Rtv, 1, 1, "expositionRealiste", Identite, Identite, new[] { dt, reinit ? 1f : 0f, 0, 0 }, new float[4], luminance[3].Srv, expo[1 - expoCourante].Srv);
            if (mesurerCetteImage) t = Noter("exposition", t); // @mesures
        }
        if (miseAuPoint is (double nette, double force))
        {
            Passe(flou.Rtv, flou.L, flou.H, "miseAuPointRealiste", invProj, Identite, new[] { tx, ty, (float)Math.Max(0.05, nette), (float)force }, new[] { (float)((2 + 12 * force) * rh / 1080.0), 0, 0, 0 }, h.Srv, profondeurSrv);
            if (mesurerCetteImage) t = Noter("miseAuPoint", t); // @mesures
        }
        if (halo.Count > 0)
        {
            for (var i = 0; i < halo.Count; i++)
            {
                var source = i == 0 ? h : halo[i - 1];
                Passe(halo[i].Rtv, halo[i].L, halo[i].H, "haloDescenteRealiste", Identite, Identite, new[] { 1f / source.L, 1f / source.H, i == 0 ? 1f : 0f, 0 }, new float[4], source.Srv);
            }
            ctx.OMSetBlendState(additif);
            for (var i = halo.Count - 2; i >= 0; i--)
            {
                var source = halo[i + 1];
                Passe(halo[i].Rtv, halo[i].L, halo[i].H, "haloRemonteeRealiste", Identite, Identite, new[] { 1f / source.L, 1f / source.H, 0, 0 }, new float[4], source.Srv);
            }
            ctx.OMSetBlendState(null);
            if (mesurerCetteImage) t = Noter("halo", t); // @mesures
        }
        Passe(vueEcran, largeurEcran, hauteurEcran, "finitionRealiste", Identite, Identite,
            new[] { miseAuPoint is not null ? 1f : 0f, halo.Count > 0 ? forceHalo : 0f, halo.Count > 0 ? 1f / halo.Count : 0f, (float)(reglages.Exposition ?? 0) },
            new[] { etalonnageLu ? (float)reglages.Force : 0f, tailleEtalonnage, image % 64, 0 },
            h.Srv, flou.Srv, halo.Count > 0 ? halo[0].Srv : blanc, expo[expoCourante].Srv);
        // @mesures:debut
        if (mesurerCetteImage)
        {
            Noter("finition", t);
            MesuresHumalis.NoterEffets(id, TexteEffets());
        }
        // @mesures:fin
        vpPrecedente = vp;
        courant = 1 - courant;
        reinit = false;
        image++;
    }

    public void Dispose()
    {
        Liberer();
        foreach (var p in pixels.Values) p.Dispose();
        sommets.Dispose(); cb.Dispose(); lineaire.Dispose(); proche.Dispose(); additif.Dispose(); blanc.Dispose(); etalonnage.Dispose();
        requete?.Dispose(); // @mesures
    }
}
`;

/** `Humalis/Realiste.cs`, avec ou sans les mesures des effets. */
export const realisteCs = (avecMesures = false, avecEcran = false): string => filtrerMesures(filtrerAccroche(CS_SOURCE, 'ecran', avecEcran), avecMesures);
