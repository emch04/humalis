/**
 * La 3D sur Windows (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : `Humalis/Jeux3D.cs`, le même moteur de
 * rendu que le web (src/cibles/commun/jeux3d-web.ts), sur Direct3D 11 par les paquets Vortice (accordés par le
 * mainteneur le 1er décembre). Le calcul de la lumière est celui de src/cibles/commun/nuanceurs.ts, traduit en HLSL.
 *
 * La scène est dessinée hors écran, puis recopiée dans une image WPF à chaque image : elle se place dans la page
 * comme les autres éléments (pas de fenêtre à part). Sans carte graphique (une machine virtuelle), Direct3D passe
 * par WARP, son moteur sur le processeur. Direct3D range la profondeur de 0 à 1, comme Metal.
 */
import { RUGOSITE_VERNIS, TAILLE_MATIERE_FINE, remplacementsFines } from '../commun/matieres-fines.js';
import { LUMIERES_STUDIO_MAX, remplacementsStudio } from '../commun/lumieres-studio.js';
import { traduireNuanceur, ECLAIRAGE, ATMOSPHERE, PEAU, INSTANCIATION, MATERIAU_RICHE, MATIERE, LUMIERES_MAX, OS_MAX, CIEL, CASCADES_OMBRES, TAILLE_MATIERE, TAILLE_OMBRE, remplacerUnique, remplacerTout } from '../commun/nuanceurs.js';
import { MARGE_LOD, PORTEE_INSTANCES_DEFAUT } from '../commun/instances3d.js';
import { FLOU_DEFAUT, versHauteDynamique } from '../commun/rendu-realiste.js';
import { UNITES_SONDES, versIndirecte } from '../commun/lumiere-indirecte.js';
import { hlslSuitSoleil, BUDGET_SUIT, REGLAGES_SUIT, PONCTUELLES_SUIT, GROUPE_SUIT } from '../commun/suit-soleil.js';
import { versEcran } from '../commun/reflets-ecran.js';
import { CASES_EAU, hlslEau, versVentEau } from '../commun/eau.js';
import { remplacementsVent } from '../commun/vent.js';
import { hlslRayons } from '../commun/rayons.js';
import { UNITES_LIEUX, versReflets } from '../commun/reflets.js';
import { BUDGET_ENVOI_GPU_MS, BUDGET_ENVOI_GPU_OCTETS, MARGE_DECHARGEMENT_ZONE, RAYON_DECOR, SEUIL_TRANCHE_TEXTURE } from '../commun/zones3d.js';

/** Formatage des nombres propre à HLSL et C#. */
const reelHlsl = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));
const entierHlsl = (v: number) => String(Math.trunc(v));
const doubleCs = (v: number) => `${Number.isInteger(v) ? `${v}.0` : v}d`;
const entierCs = (v: number) => String(Math.trunc(v));

/** Les paquets NuGet de la 3D (Direct3D 11, DXGI, le compilateur HLSL). */
export const PAQUETS_3D_WINDOWS = [
  { nom: 'Vortice.Direct3D11', version: '3.8.3' },
  { nom: 'Vortice.DXGI', version: '3.8.3' },
  { nom: 'Vortice.D3DCompiler', version: '3.8.3' },
];

export const HLSL = `cbuffer ObjetHumalis : register(b0) { float4x4 uModele; float4x4 uVueProjection; float4x4 uNormales; };
cbuffer LumieresHumalis : register(b1) {
  float4 uCamera;
  float4 uCouleur;
  float4 uReglages;
  float4 uSoleilDirection;
  float4 uSoleil;
  float4 uAmbiante;
  float4 uPositions[${entierHlsl(LUMIERES_MAX)}];
  float4 uCouleurs[${entierHlsl(LUMIERES_MAX)}];
  float4x4 uMatricesOmbres[${entierHlsl(CASCADES_OMBRES)}];
  float4 uCoupesOmbres;
  float4 uBrouillard;
  float4 uBrouillardCouleur;
  float4 uSoleilCiel;
  float4 uMateriauRiche;
  float4 uCouleurPente;
  float4 uReglagesPente;
};
cbuffer CielParamHumalis : register(b2) {
  float4x4 uInvVueProj;
  float4 uCameraCiel;
  float4 uSoleilCielParam;
  float4 uReglagesCiel;
};
cbuffer OsHumalis : register(b3) {
  float4x4 uOs[${entierHlsl(OS_MAX)}];
};
Texture2D uTexture : register(t0);
Texture2DArray<float> uOmbres : register(t1);
TextureCube uReflets : register(t2);
Texture2D uRelief : register(t3);
Texture2D uCarteRugosite : register(t4);
Texture2D uTexturePente : register(t5);
Texture2D uReliefPente : register(t6);
Texture2D uCarteRugositePente : register(t7);
SamplerState uEchantillon : register(s0);
SamplerComparisonState uEchantillonOmbre : register(s1);
struct EntreeHumalis { float3 position : POSITION; float3 normale : NORMAL; float2 uv : TEXCOORD0; };
struct EntreePeauHumalis { float3 position : POSITION; float3 normale : NORMAL; float2 uv : TEXCOORD0; float4 articulations : BLENDINDICES0; float4 poids : BLENDWEIGHT0; };
struct EntreeInstanceHumalis { float3 position : POSITION; float3 normale : NORMAL; float2 uv : TEXCOORD0; float4 inst0 : TEXCOORD1; float4 inst1 : TEXCOORD2; float4 inst2 : TEXCOORD3; float4 inst3 : TEXCOORD4; };
struct SortieHumalis { float4 position : SV_POSITION; float3 monde : TEXCOORD1; float3 normale : TEXCOORD2; float2 uv : TEXCOORD0; };
${traduireNuanceur(PEAU, 'hlsl')}
${traduireNuanceur(INSTANCIATION, 'hlsl')}
float4 ombreSommets(EntreeHumalis e) : SV_POSITION {
  return mul(uVueProjection, mul(uModele, float4(e.position, 1.0)));
}
float4 ombreSommetsInstances(EntreeInstanceHumalis e) : SV_POSITION {
  float4 pNoeud = mul(uModele, float4(e.position, 1.0));
  float4 p = appliquerColonnesHumalis(e.inst0, e.inst1, e.inst2, e.inst3, pNoeud);
  return mul(uVueProjection, p);
}
float4 ombreSommetsPeau(EntreePeauHumalis e) : SV_POSITION {
  int i0 = (int)clamp(floor(e.articulations.x + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i1 = (int)clamp(floor(e.articulations.y + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i2 = (int)clamp(floor(e.articulations.z + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i3 = (int)clamp(floor(e.articulations.w + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  float4x4 mPeau = matricePeauHumalis(uOs[i0], uOs[i1], uOs[i2], uOs[i3], e.poids);
  float3 posPeau = deformerPositionHumalis(mPeau, e.position);
  return mul(uVueProjection, mul(uModele, float4(posPeau, 1.0)));
}
SortieHumalis sommetsHumalis(EntreeHumalis e) {
  SortieHumalis s;
  float4 p = mul(uModele, float4(e.position, 1.0));
  s.monde = p.xyz;
  s.normale = mul((float3x3)uNormales, e.normale);
  s.uv = e.uv;
  s.position = mul(uVueProjection, p);
  return s;
}
SortieHumalis sommetsPeauHumalis(EntreePeauHumalis e) {
  int i0 = (int)clamp(floor(e.articulations.x + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i1 = (int)clamp(floor(e.articulations.y + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i2 = (int)clamp(floor(e.articulations.z + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i3 = (int)clamp(floor(e.articulations.w + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  float4x4 mPeau = matricePeauHumalis(uOs[i0], uOs[i1], uOs[i2], uOs[i3], e.poids);
  float3 posPeau = deformerPositionHumalis(mPeau, e.position);
  float3 normPeau = deformerNormaleHumalis(mPeau, e.normale);
  SortieHumalis s;
  float4 p = mul(uModele, float4(posPeau, 1.0));
  s.monde = p.xyz;
  s.normale = mul((float3x3)uNormales, normPeau);
  s.uv = e.uv;
  s.position = mul(uVueProjection, p);
  return s;
}
SortieHumalis sommetsInstancesHumalis(EntreeInstanceHumalis e) {
  float4 pNoeud = mul(uModele, float4(e.position, 1.0));
  float4 p = appliquerColonnesHumalis(e.inst0, e.inst1, e.inst2, e.inst3, pNoeud);
  float3 nNoeud = mul((float3x3)uNormales, e.normale);
  SortieHumalis s;
  s.monde = p.xyz;
  s.normale = normaleColonnesHumalis(e.inst0.xyz, e.inst1.xyz, e.inst2.xyz, nNoeud);
  s.uv = e.uv;
  s.position = mul(uVueProjection, p);
  return s;
}
${traduireNuanceur(ECLAIRAGE + ATMOSPHERE + MATERIAU_RICHE, 'hlsl')}
float calculerOmbreHlsl(float3 position, float3 n, float3 versSoleil, float distVue) {
  if (uCoupesOmbres.w < 0.5 || uReglages.w < 0.5 || distVue > uCoupesOmbres.z) return 1.0;
  int tranche = distVue < uCoupesOmbres.x ? 0 : (distVue < uCoupesOmbres.y ? 1 : 2);
  float4 clip = mul(uMatricesOmbres[tranche], float4(position, 1.0));
  float3 ndc = clip.xyz / max(clip.w, 0.0001);
  float2 uv = float2(ndc.x * 0.5 + 0.5, 1.0 - (ndc.y * 0.5 + 0.5));
  float zRef = ndc.z;
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 || zRef < 0.0 || zRef > 1.0) return 1.0;
  float biais = biaisOmbreHumalis(n, versSoleil, (float)(tranche + 1));
  float pas = 1.0 / ${reelHlsl(TAILLE_OMBRE)};
  float couche = (float)tranche;
  float somme = 0.0;
  [unroll]
  for (int dy = -1; dy <= 1; dy++) {
    [unroll]
    for (int dx = -1; dx <= 1; dx++) {
      somme += uOmbres.SampleCmpLevelZero(uEchantillonOmbre, float3(uv + float2((float)dx, (float)dy) * pas, couche), zRef - biais);
    }
  }
  float ombre = somme / 9.0;
  float fondu = clamp((uCoupesOmbres.z - distVue) / max(uCoupesOmbres.z * 0.12, 1.0), 0.0, 1.0);
  return lerp(1.0, ombre, fondu);
}
float4 pixelsHumalis(SortieHumalis e, bool devant : SV_IsFrontFace) : SV_TARGET {
  float2 uv1 = e.uv * max(uMateriauRiche.x, 0.0001);
  float4 t = uTexture.Sample(uEchantillon, uv1);
  float3 base = uCouleur.rgb * pow(abs(t.rgb), float3(2.2, 2.2, 2.2));
  float4 mr1 = uCarteRugosite.Sample(uEchantillon, uv1);
  float metal = clamp(uReglages.x * mr1.b, 0.0, 1.0);
  float rugosite = clamp(uReglages.y * mr1.g, 0.0, 1.0);
  float3 nGeo = normalize(e.normale);
  if (!devant) nGeo = -nGeo;
  float3 dpDx = ddx(e.monde);
  float3 dpDy = -ddy(e.monde);
  float2 duvDx = ddx(uv1);
  float2 duvDy = -ddy(uv1);
  float3 n = uMateriauRiche.y > 0.5 ? appliquerReliefHumalis(nGeo, dpDx, dpDy, duvDx, duvDy, uRelief.Sample(uEchantillon, uv1).rgb, uMateriauRiche.y) : nGeo;
  if (uMateriauRiche.z > 0.5) {
    float fp = facteurPenteHumalis(nGeo.y);
    float2 uv2 = e.uv * max(uReglagesPente.z, 0.0001);
    float4 t2 = uTexturePente.Sample(uEchantillon, uv2);
    float3 base2 = uCouleurPente.rgb * pow(abs(t2.rgb), float3(2.2, 2.2, 2.2));
    float4 mr2 = uCarteRugositePente.Sample(uEchantillon, uv2);
    float metal2 = clamp(uReglagesPente.x * mr2.b, 0.0, 1.0);
    float rugosite2 = clamp(uReglagesPente.y * mr2.g, 0.0, 1.0);
    float2 duv2Dx = ddx(uv2);
    float2 duv2Dy = -ddy(uv2);
    float3 n2 = uMateriauRiche.w > 0.5 ? appliquerReliefHumalis(nGeo, dpDx, dpDy, duv2Dx, duv2Dy, uReliefPente.Sample(uEchantillon, uv2).rgb, uMateriauRiche.w) : nGeo;
    base = melangerCouleurPenteHumalis(base, base2, fp);
    metal = melangerScalairePenteHumalis(metal, metal2, fp);
    rugosite = melangerScalairePenteHumalis(rugosite, rugosite2, fp);
    n = melangerNormalePenteHumalis(n, n2, fp);
  }
  float3 versCam = uCamera.xyz - e.monde;
  float distCam = length(versCam);
  float3 v = versCam / max(distCam, 0.0001);
  float3 c = uAmbiante.rgb * base;
  float facteurOmbre = calculerOmbreHlsl(e.monde, n, -uSoleilDirection.xyz, distCam);
  c += lumiereHumalis(n, v, -uSoleilDirection.xyz, uSoleil.rgb, base, metal, rugosite) * facteurOmbre;
  int nombre = (int)uReglages.z;
  for (int i = 0; i < ${LUMIERES_MAX}; i++) {
    if (i >= nombre) break;
    float3 d = uPositions[i].xyz - e.monde;
    float distance = max(length(d), 0.0001);
    c += lumiereHumalis(n, v, d / distance, uCouleurs[i].rgb * attenuationHumalis(distance, uPositions[i].w), base, metal, rugosite);
  }
  int modeEnv = (int)uBrouillard.z;
  if (modeEnv > 0) {
    float3 refDir = reflect(-v, n);
    float3 env = modeEnv == 2
      ? decoderRgbmHumalis(uReflets.SampleLevel(uEchantillon, refDir, clamp(rugosite, 0.0, 1.0) * 3.0))
      : cielPhysiqueHumalis(refDir, uSoleilCiel.xyz, uBrouillard.w) * 0.45;
    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env);
  }
  return float4(finirAtmosphereHumalis(c, distCam, uBrouillard.x, uBrouillard.y, uBrouillardCouleur.rgb), 1.0);
}
// La recopie de la texture d'une vue de dessus dans sa case (interface par-dessus une scène).
Texture2D uCopie : register(t8);
struct CopieHumalis { float4 position : SV_POSITION; float2 uv : TEXCOORD0; };
CopieHumalis copieSommets(uint id : SV_VertexID) {
  float2 p = float2((float)((id << 1) & 2), (float)(id & 2));
  CopieHumalis s;
  s.uv = float2(p.x, 1.0 - p.y);
  s.position = float4(p * 2.0 - 1.0, 0.0, 1.0);
  return s;
}
float4 copiePixels(CopieHumalis e) : SV_TARGET {
  return float4(uCopie.Sample(uEchantillon, e.uv).rgb, 1.0);
}
struct CielHumalis { float4 position : SV_POSITION; float2 ecran : TEXCOORD0; };
CielHumalis cielSommets(uint id : SV_VertexID) {
  float2 p = float2((float)((id << 1) & 2), (float)(id & 2));
  CielHumalis s;
  s.ecran = p;
  s.position = float4(p * 2.0 - 1.0, 0.0, 1.0);
  return s;
}
float4 cielPixels(CielHumalis e) : SV_TARGET {
  int mode = (int)uReglagesCiel.x;
  if (mode == 0) {
    return float4(lerp(float3(${CIEL.bas.map(reelHlsl).join(', ')}), float3(${CIEL.haut.map(reelHlsl).join(', ')}), saturate(e.ecran.y * 1.2 - 0.1)), 1.0);
  }
  float2 ndc = e.ecran * 2.0 - 1.0;
  float4 loin = mul(uInvVueProj, float4(ndc, 1.0, 1.0));
  float3 dir = normalize(loin.xyz / max(abs(loin.w), 0.0001) * sign(loin.w) - uCameraCiel.xyz);
  if (mode == 2) {
    return float4(finirHumalis(decoderRgbmHumalis(uReflets.Sample(uEchantillon, dir))), 1.0);
  }
  return float4(finirHumalis(cielPhysiqueHumalis(dir, uSoleilCielParam.xyz, uReglagesCiel.y)), 1.0);
}
`;

/**
 * Le HLSL « matière » (palier R1 du rendu réaliste), tiré de celui d'avant : le second jeu d'UV dans la même attache
 * (float4), la lueur, l'occlusion cuite, la découpe et l'alpha de sortie (cbuffer b4, images t9 et t10), et la passe
 * d'ombre d'un matériau découpé. Compilé au premier matériau qui en a besoin.
 */
export const HLSL_MATIERE = (() => {
  let s = remplacerUnique(HLSL, 'struct EntreeHumalis { float3 position : POSITION; float3 normale : NORMAL; float2 uv : TEXCOORD0; };', 'struct EntreeHumalis { float3 position : POSITION; float3 normale : NORMAL; float4 uv : TEXCOORD0; };');
  s = remplacerUnique(s, 'struct EntreePeauHumalis { float3 position : POSITION; float3 normale : NORMAL; float2 uv : TEXCOORD0;', 'struct EntreePeauHumalis { float3 position : POSITION; float3 normale : NORMAL; float4 uv : TEXCOORD0;');
  s = remplacerUnique(s, 'struct EntreeInstanceHumalis { float3 position : POSITION; float3 normale : NORMAL; float2 uv : TEXCOORD0;', 'struct EntreeInstanceHumalis { float3 position : POSITION; float3 normale : NORMAL; float4 uv : TEXCOORD0;');
  s = remplacerUnique(s, 'struct SortieHumalis { float4 position : SV_POSITION; float3 monde : TEXCOORD1; float3 normale : TEXCOORD2; float2 uv : TEXCOORD0; };', 'struct SortieHumalis { float4 position : SV_POSITION; float3 monde : TEXCOORD1; float3 normale : TEXCOORD2; float2 uv : TEXCOORD0; float2 uv2 : TEXCOORD3; };');
  s = remplacerTout(s, '  s.uv = e.uv;', '  s.uv = e.uv.xy;\n  s.uv2 = e.uv.zw;');
  s = remplacerUnique(s, 'SamplerState uEchantillon : register(s0);', `cbuffer MatiereHumalis : register(b4) {
  float4 uMatiere[${TAILLE_MATIERE}];
};
Texture2D uTextureLueur : register(t9);
Texture2D uOcclusion : register(t10);
SamplerState uEchantillon : register(s0);`);
  s = remplacerUnique(s, 'float calculerOmbreHlsl(', `${traduireNuanceur(MATIERE, 'hlsl')}
struct OmbreSortieHumalis { float4 position : SV_POSITION; float2 uv : TEXCOORD0; float2 uv2 : TEXCOORD1; };
OmbreSortieHumalis ombreSommetsDecoupe(EntreeHumalis e) {
  OmbreSortieHumalis s;
  s.position = mul(uVueProjection, mul(uModele, float4(e.position, 1.0)));
  s.uv = e.uv.xy;
  s.uv2 = e.uv.zw;
  return s;
}
OmbreSortieHumalis ombreSommetsInstancesDecoupe(EntreeInstanceHumalis e) {
  float4 pNoeud = mul(uModele, float4(e.position, 1.0));
  OmbreSortieHumalis s;
  s.position = mul(uVueProjection, appliquerColonnesHumalis(e.inst0, e.inst1, e.inst2, e.inst3, pNoeud));
  s.uv = e.uv.xy;
  s.uv2 = e.uv.zw;
  return s;
}
OmbreSortieHumalis ombreSommetsPeauDecoupe(EntreePeauHumalis e) {
  int i0 = (int)clamp(floor(e.articulations.x + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i1 = (int)clamp(floor(e.articulations.y + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i2 = (int)clamp(floor(e.articulations.z + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  int i3 = (int)clamp(floor(e.articulations.w + 0.5), 0.0, ${reelHlsl(OS_MAX - 1)});
  float4x4 mPeau = matricePeauHumalis(uOs[i0], uOs[i1], uOs[i2], uOs[i3], e.poids);
  OmbreSortieHumalis s;
  s.position = mul(uVueProjection, mul(uModele, float4(deformerPositionHumalis(mPeau, e.position), 1.0)));
  s.uv = e.uv.xy;
  s.uv2 = e.uv.zw;
  return s;
}
// Un matériau découpé ne projette d'ombre que là où son image est pleine.
void ombrePixelsDecoupe(OmbreSortieHumalis e) {
  float alpha = uMatiere[11].w * uTexture.Sample(uEchantillon, uvMatiereHumalis(e.uv, e.uv2, uMatiere[0], uMatiere[1])).a;
  if (alpha < uMatiere[11].z) discard;
}
float calculerOmbreHlsl(`);
  s = remplacerUnique(s, `  float2 uv1 = e.uv * max(uMateriauRiche.x, 0.0001);
  float4 t = uTexture.Sample(uEchantillon, uv1);
  float3 base = uCouleur.rgb * pow(abs(t.rgb), float3(2.2, 2.2, 2.2));
  float4 mr1 = uCarteRugosite.Sample(uEchantillon, uv1);`, `  float2 uv1 = uvMatiereHumalis(e.uv, e.uv2, uMatiere[0], uMatiere[1]);
  float4 t = uTexture.Sample(uEchantillon, uv1);
  float alpha = uMatiere[11].w * t.a;
  float3 base = uCouleur.rgb * pow(abs(t.rgb), float3(2.2, 2.2, 2.2));
  float4 mr1 = uCarteRugosite.Sample(uEchantillon, uvMatiereHumalis(e.uv, e.uv2, uMatiere[4], uMatiere[5]));`);
  s = remplacerUnique(s, `  float2 duvDx = ddx(uv1);
  float2 duvDy = -ddy(uv1);
  float3 n = uMateriauRiche.y > 0.5 ? appliquerReliefHumalis(nGeo, dpDx, dpDy, duvDx, duvDy, uRelief.Sample(uEchantillon, uv1).rgb, uMateriauRiche.y) : nGeo;`, `  float2 uvRelief = uvMatiereHumalis(e.uv, e.uv2, uMatiere[2], uMatiere[3]);
  float2 duvDx = ddx(uvRelief);
  float2 duvDy = -ddy(uvRelief);
  float3 echRelief = uRelief.Sample(uEchantillon, uvRelief).rgb;
  float3 n = uMateriauRiche.y > 0.5 ? appliquerReliefHumalis(nGeo, dpDx, dpDy, duvDx, duvDy, echRelief, uMateriauRiche.y) : nGeo;
  float ao = occlusionHumalis(uOcclusion.Sample(uEchantillon, uvMatiereHumalis(e.uv, e.uv2, uMatiere[8], uMatiere[9])).r, uMatiere[11].x);
  float3 lueur = lueurHumalis(uMatiere[10], uTextureLueur.Sample(uEchantillon, uvMatiereHumalis(e.uv, e.uv2, uMatiere[6], uMatiere[7])).rgb);
  if (alpha < uMatiere[11].z) discard;`);
  s = remplacerUnique(s, '  float3 c = uAmbiante.rgb * base;', '  float3 c = uAmbiante.rgb * base * ao;');
  s = remplacerUnique(s, '    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env);', '    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env) * ao;');
  s = remplacerUnique(s, '  return float4(finirAtmosphereHumalis(c, distCam, uBrouillard.x, uBrouillard.y, uBrouillardCouleur.rgb), 1.0);', '  c += lueur;\n  return float4(finirAtmosphereHumalis(c, distCam, uBrouillard.x, uBrouillard.y, uBrouillardCouleur.rgb), alphaSortieHumalis(alpha, uMatiere[11].y));');
  return s;
})();

/** Palier R2 : le HLSL de la scène en haute dynamique, et la recopie d'une vue de dessus qui la finit comme avant. */
export const HLSL_HD = `${versHauteDynamique(HLSL, 'tout')}
float4 copiePixelsHd(CopieHumalis e) : SV_TARGET {
  return float4(finirHumalis(uCopie.Sample(uEchantillon, e.uv).rgb), 1.0);
}
`;
/** Palier R2 : le HLSL « matière » en haute dynamique. */
export const HLSL_MATIERE_HD = versHauteDynamique(HLSL_MATIERE, 'pixels');

export const JEUX3D_CS = String.raw`// Produit par Humalis : la 3d (modèles glTF convertis, formes, lumières, caméra), dessinée avec Direct3D 11.
using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Automation.Peers;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Vortice.D3DCompiler;
using Vortice.Direct3D;
using Vortice.Direct3D11;
using Vortice.DXGI;

namespace Humalis;

/// <summary>Une forme d'une scène 3d, dans les coordonnées du monde (en mètres ; les angles en degrés).</summary>
public sealed class Forme3dJeu
{
    public string Genre { get; init; } = "";
    public double X { get; init; }
    public double Y { get; init; }
    public double Z { get; init; }
    public double L { get; init; } = 1;
    public double H { get; init; } = 1;
    public double P { get; init; } = 1;
    public double R { get; init; } = 1;
    public double E { get; init; } = 1;
    public double Rx { get; init; }
    public double Ry { get; init; }
    public double Rz { get; init; }
    public string? Couleur { get; init; }
    public string? Materiau { get; init; }
    public string? Modele { get; init; }
    public string? Animation { get; init; }
    public object? Suivi { get; init; }
    public double D { get; init; } = 6;
    public double Champ { get; init; } = 60;
    public double? Focale { get; init; } // @cinema
    public double? Ouverture { get; init; } // @cinema
    public double Cx { get; init; }
    public double Cy { get; init; }
    public double Cz { get; init; }
    public double Dx { get; init; } = 1;
    public double Dy { get; init; } = -1;
    public double Dz { get; init; } = -0.5;
    public double? I { get; init; }
    public double Portee { get; init; } = 10;
    public string? Natif { get; init; }
    public Dictionary<string, double> Reglages { get; init; } = new();
    // La physique (niveau 4) : -1 pas solide, 0 immobile, 1 un corps qui bouge ; la ligne qui le reconnaît ; sa matière, ses roues.
    public int Ph { get; init; } = -1;
    public int K { get; init; }
    public double Masse { get; init; }
    public double Rebond { get; init; }
    public double Frottement { get; init; } = 0.5;
    public int Roues { get; init; }
    public double RayonRoues { get; init; } = 0.35;
    public bool St { get; init; }
    public bool Ombres { get; init; }
    public double? PorteeOmbres { get; init; }
    public bool SansOmbre { get; init; }
    /// <summary>Palier R4d : le modèle plie au vent (« avec feuillage »).</summary> // @vent
    public bool Feuillage { get; init; } // @vent
    public double? Heure { get; init; }
    public double Nuages { get; init; }
    public string? CielImage { get; init; }
    public double Debut { get; init; }
    public double Fin { get; init; }
    public double? Fondu { get; init; }
    public string? Melange1 { get; init; }
    public string? Melange2 { get; init; }
    public double MelangeFacteur { get; init; }
    public bool SansBoucle { get; init; }
    public double? VitesseAnim { get; init; }
    public string? Terrain { get; init; }
    public string? TerrainFichier { get; init; }
    public string? MateriauPente { get; init; }
    public string? ModeleLointain { get; init; }
    public double DistanceLointain { get; init; }
    public double PorteeInstances { get; init; } = ${doubleCs(PORTEE_INSTANCES_DEFAUT)};
    public object? SourceInstances { get; init; }
    // Niveau 5G : le son 3d (une source en boucle, l'acoustique de la scène), joué par Humalis/Son3D.cs.
    public string? Son { get; init; }
    public double Volume { get; init; } = 1;
    public string? Ambiance { get; init; }
    public double? Reverberation { get; init; }
    public bool Murs { get; init; }
    // Niveau 5E : monde par morceaux (zone et morceau .hscene, phrase 48).
    public string? NomZone { get; init; }
    public string? Morceau { get; init; }
    // Niveau 6C : un décor (« decor "village.hscene" ») est un morceau toujours chargé.
    public bool Toujours { get; init; }
    /// <summary>Niveau 5F : la carte navigable (.hnav) de la scène, sur sa ligne « navigation », ou d'un morceau.</summary>
    public string? Navigation { get; init; }
    /// <summary>Palier R2 : le flou de la mise au point (genre « map » ; la fiche nette dans Suivi, la distance dans D).</summary> // @realiste
    public double? Flou { get; init; } // @realiste
    /// <summary>Palier R3 : la force des vagues de l'eau (genre « eau »), de 0 à 1.</summary> // @eau
    public double? Vagues { get; init; } // @eau
    /// <summary>Palier R3 : les rayons du soleil dans le brouillard (genre « brouillard »).</summary> // @eau
    public bool Rayons { get; init; } // @eau
    public Func<List<Forme3dJeu>>? CorpsZone { get; init; }
    public string ProprietaireZone { get; set; } = "__global__";
    /// <summary>L'interface par-dessus une scène (I3) : la vue de dessus (genre « dessus », son rang dans K) et sa hauteur.</summary>
    public double? HauteurVue { get; init; }
    /// <summary>Zone 8 (U4) : nom de la fiche qui ancre cette forme pour une séquence.</summary> // @sequence
    public string? Ancre { get; init; } // @sequence
}

/// <summary>La physique d'une scène 3d (niveau 4) : fournie par Humalis/Physique.cs (Jolt) quand la page en a.</summary>
public interface MondePhysique3d
{
    /// <summary>Les formes de la scène, à cette lecture : chacune retrouve son corps, ou en crée un.</summary>
    void Lire(List<Forme3dJeu> liste, double gravite, Func<string, Modele3dHumalis?> modele, Func<string, Terrain3dHumalis?>? terrain = null);
    /// <summary>La rotation (x, y, z, w) du corps de la forme numéro i, s'il bouge.</summary>
    float[]? Orientation(int i);
    /// <summary>« sans traverser les murs » : l'œil ramené devant le premier mur entre la cible et lui.</summary>
    double[] Camera(double[] cible, double[] oeil);
    /// <summary>Sphères (x, y, z, rayon) des zones non encore chargées (niveau 5E) : suspend les corps mobiles qui y entrent.</summary>
    void ZonesNonChargees(double[] spheres);
    void Fermer();
}

/// <summary>Un morceau de scène converti à la compilation (.hscene, HSCN v1, src/ri/hscene.ts).</summary>
public sealed class Hscene3dHumalis
{
    public readonly List<Forme3dJeu> Formes;
    private Hscene3dHumalis(List<Forme3dJeu> formes) => Formes = formes;

    public static Hscene3dHumalis? Lire(byte[] octets)
    {
        if (octets.Length < 12 || octets[0] != 0x48 || octets[1] != 0x53 || octets[2] != 0x43 || octets[3] != 0x4E) return null; // "HSCN"
        var longueur = BitConverter.ToInt32(octets, 8);
        if (longueur <= 0 || longueur > octets.Length - 12) return null;
        try
        {
            using var doc = JsonDocument.Parse(octets.AsMemory(12, longueur));
        if (!doc.RootElement.TryGetProperty("formes", out var tab) || tab.ValueKind != JsonValueKind.Array) return null;
        var outFormes = new List<Forme3dJeu>();
        foreach (var o in tab.EnumerateArray())
        {
            if (!o.TryGetProperty("g", out var gp) || gp.GetString() is not string g) continue;
            double Dbl(string k, double def = 0d) => o.TryGetProperty(k, out var p) && p.ValueKind == JsonValueKind.Number ? p.GetDouble() : def;
            double? DblOpt(string k) => o.TryGetProperty(k, out var p) && p.ValueKind == JsonValueKind.Number ? p.GetDouble() : null;
            string? Str(string k) => o.TryGetProperty(k, out var p) && p.ValueKind == JsonValueKind.String ? p.GetString() : null;
            bool Bool(string k) => o.TryGetProperty(k, out var p) && p.ValueKind == JsonValueKind.True;
            object? instances = null;
            if (g == "mods" && o.TryGetProperty("src", out var srcEl) && srcEl.ValueKind == JsonValueKind.Array)
            {
                var listeInst = new List<object?>();
                foreach (var it in srcEl.EnumerateArray())
                {
                    if (it.ValueKind != JsonValueKind.Array || it.GetArrayLength() < 7) continue;
                    // Une Fiche (et non un simple dictionnaire) : V.Champ ne lit que les fiches.
                    listeInst.Add(new Fiche
                    {
                        ["x"] = it[0].GetDouble(), ["y"] = it[1].GetDouble(), ["z"] = it[2].GetDouble(),
                        ["rx"] = it[3].GetDouble(), ["ry"] = it[4].GetDouble(), ["rz"] = it[5].GetDouble(),
                        ["echelle"] = it[6].GetDouble(),
                    });
                }
                instances = listeInst;
            }
            outFormes.Add(new Forme3dJeu
            {
                Genre = g,
                X = Dbl("x"), Y = Dbl("y"), Z = Dbl("z"),
                L = Dbl("l", 1d), H = Dbl("h", 1d), P = g == "lum" ? 1d : Dbl("p", 1d),
                R = Dbl("r", 1d), E = Dbl("e", 1d),
                Rx = Dbl("rx"), Ry = Dbl("ry"), Rz = Dbl("rz"),
                Couleur = Str("c"), Materiau = Str("mat"), MateriauPente = Str("mp"),
                Modele = Str("m"), ModeleLointain = Str("ml"),
                DistanceLointain = Dbl("dl"), PorteeInstances = Dbl("pt", ${doubleCs(PORTEE_INSTANCES_DEFAUT)}),
                SourceInstances = instances,
                Animation = Str("a"), Fondu = DblOpt("fd"), Melange1 = Str("m1"), Melange2 = Str("m2"),
                MelangeFacteur = Dbl("mf"), SansBoucle = Bool("sb"), VitesseAnim = DblOpt("va"),
                Terrain = Str("ht"), TerrainFichier = Str("hf"),
                I = DblOpt("i"), Portee = g == "lum" ? Dbl("p", 10d) : 10d,
                SansOmbre = Bool("so"),
                Ph = Str("ph") == "fixe" ? 0 : -1,
                K = (int)Dbl("k"),
                Rebond = Dbl("rb"), Frottement = Dbl("fr", 0.5d),
                Natif = Str("n"),
            });
        }
        return new Hscene3dHumalis(outFormes);
        }
        catch { return null; }
    }
}

/// <summary>Un matériau d'une page : couleur, métal, rugosité, texture, relief, carte de rugosité, répétition ; lueur (et sa couleur), transparence et découpe (palier R1, phrases 61 et 62).</summary>
public sealed record Materiau3dJeu(
    string? Couleur = null,
    double Metal = 0,
    double? Rugosite = null,
    string? Texture = null,
    string? Relief = null,
    string? CarteRugosite = null,
    double Repetition = 1.0,
    double? Lueur = null,
    string? CouleurLueur = null,
    double? Transparence = null,
    bool Decoupe = false // @!fines
    bool Decoupe = false, // @fines
    double? Vernis = null, // @fines
    double? Velours = null, // @fines
    double? Translucidite = null, // @fines
    double? Refraction = null // @fines
);

/// <summary>Pont optionnel vers Basis Universal (renseigné par Humalis/TexturesKtx2.cs quand la scène utilise .ktx2).</summary>
public static class TranscodeurKtx2Humalis
{
    public static Func<byte[], int, (int Largeur, int Hauteur, int Format, byte[] Donnees, (int W, int H, int Off, int Len)[] Niveaux)?>? Transcoder;
}

/// <summary>Un terrain converti à la compilation (.hterr) : grille de hauteurs normalisées et normales précalculées.</summary>
public sealed class Terrain3dHumalis
{
    public sealed record MaillageTuile(float[] P, float[] N, float[] U, uint[] I, int NbIndicesSurface);
    public sealed record Tuile(double Cx, double Cy, double Cz, double Rayon, List<MaillageTuile> Niveaux);

    public readonly int Colonnes;
    public readonly int Lignes;
    public readonly float[] Hauteurs;
    public readonly float[] Normales;
    public readonly double LargeurDefaut;
    public readonly double ProfondeurDefaut;
    public readonly double HauteurDefaut;
    public readonly int TailleTuile;

    public Terrain3dHumalis(int colonnes, int lignes, float[] hauteurs, float[] normales, double largeurDefaut = 100d, double profondeurDefaut = 100d, double hauteurDefaut = 20d, int tailleTuile = 16)
    {
        Colonnes = colonnes;
        Lignes = lignes;
        Hauteurs = hauteurs;
        Normales = normales;
        LargeurDefaut = largeurDefaut;
        ProfondeurDefaut = profondeurDefaut;
        HauteurDefaut = hauteurDefaut;
        TailleTuile = Math.Max(4, tailleTuile);
    }

    public static Terrain3dHumalis? Lire(byte[] octets)
    {
        if (octets.Length < 12 || octets[0] != 'H' || octets[1] != 'T' || octets[2] != 'E' || octets[3] != 'R') return null;
        var longueur = BitConverter.ToInt32(octets, 8);
        if (longueur <= 0 || longueur > octets.Length - 12) return null;
        try
        {
            using var doc = JsonDocument.Parse(new ReadOnlyMemory<byte>(octets, 12, longueur));
            var json = doc.RootElement;
            var debut = 12 + longueur;
            var invalide = false;
            float[] F(string cle)
            {
                if (!json.TryGetProperty(cle, out var a) || a.ValueKind != JsonValueKind.Array || a.GetArrayLength() < 2) { invalide = true; return Array.Empty<float>(); }
                var rel = a[0].GetInt32();
                var cnt = a[1].GetInt32();
                if (rel < 0 || cnt < 0 || rel > octets.Length - debut || (long)cnt * 4L > (long)(octets.Length - debut - rel)) { invalide = true; return Array.Empty<float>(); }
                var off = debut + rel;
                var r = new float[cnt];
                Buffer.BlockCopy(octets, off, r, 0, cnt * 4);
                return r;
            }
            var cols = json.TryGetProperty("colonnes", out var ec) ? ec.GetInt32() : 0;
            var ligs = json.TryGetProperty("lignes", out var el) ? el.GetInt32() : 0;
            var h = F("hauteurs");
            var norm = F("normales");
            if (invalide || cols < 2 || cols > 8192 || ligs < 2 || ligs > 8192 || h.Length < cols * ligs || norm.Length < cols * ligs * 3) return null;
            var ld = json.TryGetProperty("largeurDefaut", out var eld) ? eld.GetDouble() : 100d;
            var pd = json.TryGetProperty("profondeurDefaut", out var epd) ? epd.GetDouble() : 100d;
            var hd = json.TryGetProperty("hauteurDefaut", out var ehd) ? ehd.GetDouble() : 20d;
            var tt = Math.Clamp(json.TryGetProperty("tailleTuile", out var ett) ? ett.GetInt32() : 16, 4, 512);
            return new Terrain3dHumalis(cols, ligs, h, norm, ld, pd, hd, tt);
        }
        catch { return null; }
    }

    public double HauteurLocale(double u, double v)
    {
        var uc = Math.Clamp(u, 0d, 1d);
        var vc = Math.Clamp(v, 0d, 1d);
        var fx = uc * (Colonnes - 1);
        var fz = vc * (Lignes - 1);
        var x0 = Math.Min(Colonnes - 1, (int)Math.Floor(fx));
        var z0 = Math.Min(Lignes - 1, (int)Math.Floor(fz));
        var x1 = Math.Min(Colonnes - 1, x0 + 1);
        var z1 = Math.Min(Lignes - 1, z0 + 1);
        var tx = fx - x0;
        var tz = fz - z0;
        double h00 = Hauteurs[z0 * Colonnes + x0], h10 = Hauteurs[z0 * Colonnes + x1];
        double h01 = Hauteurs[z1 * Colonnes + x0], h11 = Hauteurs[z1 * Colonnes + x1];
        var a = h00 + (h10 - h00) * tx;
        var b = h01 + (h11 - h01) * tx;
        return a + (b - a) * tz;
    }

    public double? HauteurMonde(double x, double z, double ox, double oy, double oz, double largeur, double profondeur, double hauteur)
    {
        if (largeur <= 0d || profondeur <= 0d) return null;
        var u = (x - (ox - largeur * 0.5d)) / largeur;
        var v = (z - (oz - profondeur * 0.5d)) / profondeur;
        if (u < 0d || u > 1d || v < 0d || v > 1d) return null;
        return oy + HauteurLocale(u, v) * hauteur;
    }

    public List<Tuile> ConstruireTuiles(float largeur, float profondeur, float hauteur)
    {
        var taille = Math.Max(4, TailleTuile);
        var sx = (float)(LargeurDefaut / Math.Max(1e-6d, largeur));
        var sy = (float)(hauteur / Math.Max(1e-6d, HauteurDefaut));
        var sz = (float)(ProfondeurDefaut / Math.Max(1e-6d, profondeur));
        var tuiles = new List<Tuile>();
        for (var z0 = 0; z0 < Lignes - 1; z0 += taille)
        {
            var z1 = Math.Min(Lignes - 1, z0 + taille);
            for (var x0 = 0; x0 < Colonnes - 1; x0 += taille)
            {
                var x1 = Math.Min(Colonnes - 1, x0 + taille);
                float hMin = float.PositiveInfinity, hMax = float.NegativeInfinity;
                for (var z = z0; z <= z1; z++) for (var x = x0; x <= x1; x++)
                {
                    var y = Hauteurs[z * Colonnes + x] * hauteur;
                    if (y < hMin) hMin = y;
                    if (y > hMax) hMax = y;
                }
                var profJupe = Math.Max(1.0f, Math.Max(hauteur * 0.05f, (hMax - hMin) * 0.5f));
                var pasListe = new List<int> { 1 };
                if (x1 - x0 >= 2 && z1 - z0 >= 2) pasListe.Add(2);
                if (x1 - x0 >= 4 && z1 - z0 >= 4) pasListe.Add(4);
                var niveaux = new List<MaillageTuile>();
                foreach (var pas in pasListe)
                {
                    var xs = new List<int>(); for (var xx = x0; xx < x1; xx += pas) xs.Add(xx); xs.Add(x1);
                    var zs = new List<int>(); for (var zz = z0; zz < z1; zz += pas) zs.Add(zz); zs.Add(z1);
                    int nx = xs.Count, nz = zs.Count;
                    var P = new List<float>(nx * nz * 3);
                    var N = new List<float>(nx * nz * 3);
                    var U = new List<float>(nx * nz * 2);
                    var I = new List<uint>((nx - 1) * (nz - 1) * 6);
                    for (var j = 0; j < nz; j++)
                    {
                        var gz = zs[j];
                        var v = (float)gz / (Lignes - 1);
                        var pz = (v - 0.5f) * profondeur;
                        for (var i = 0; i < nx; i++)
                        {
                            var gx = xs[i];
                            var u = (float)gx / (Colonnes - 1);
                            var px = (u - 0.5f) * largeur;
                            var idx = gz * Colonnes + gx;
                            P.Add(px); P.Add(Hauteurs[idx] * hauteur); P.Add(pz);
                            var nnx = Normales[idx * 3] * sx * sy;
                            var nny = Normales[idx * 3 + 1];
                            var nnz = Normales[idx * 3 + 2] * sz * sy;
                            var nLen = Math.Max(1e-6f, MathF.Sqrt(nnx * nnx + nny * nny + nnz * nnz));
                            N.Add(nnx / nLen); N.Add(nny / nLen); N.Add(nnz / nLen);
                            U.Add(u); U.Add(v);
                        }
                    }
                    for (var j = 0; j < nz - 1; j++) for (var i = 0; i < nx - 1; i++)
                    {
                        uint a = (uint)(j * nx + i), b = a + 1, c = a + (uint)nx, d = c + 1;
                        I.Add(a); I.Add(c); I.Add(b); I.Add(b); I.Add(c); I.Add(d);
                    }
                    var nbSurface = I.Count;
                    void Jupe(int[] bord)
                    {
                        var debutB = P.Count / 3;
                        for (var k = 0; k < bord.Length; k++)
                        {
                            var s = bord[k];
                            P.Add(P[s * 3]); P.Add(P[s * 3 + 1] - profJupe); P.Add(P[s * 3 + 2]);
                            N.Add(N[s * 3]); N.Add(N[s * 3 + 1]); N.Add(N[s * 3 + 2]);
                            U.Add(U[s * 2]); U.Add(U[s * 2 + 1]);
                        }
                        for (var k = 0; k < bord.Length - 1; k++)
                        {
                            uint t0 = (uint)bord[k], t1 = (uint)bord[k + 1], b0 = (uint)(debutB + k), b1 = (uint)(debutB + k + 1);
                            I.Add(t0); I.Add(t1); I.Add(b0); I.Add(t1); I.Add(b1); I.Add(b0);
                        }
                    }
                    var bN = new int[nx]; for (var i = 0; i < nx; i++) bN[i] = i;
                    var bS = new int[nx]; for (var i = 0; i < nx; i++) bS[i] = (nz - 1) * nx + (nx - 1 - i);
                    var bO = new int[nz]; for (var j = 0; j < nz; j++) bO[j] = (nz - 1 - j) * nx;
                    var bE = new int[nz]; for (var j = 0; j < nz; j++) bE[j] = j * nx + (nx - 1);
                    Jupe(bN); Jupe(bS); Jupe(bO); Jupe(bE);
                    niveaux.Add(new MaillageTuile(P.ToArray(), N.ToArray(), U.ToArray(), I.ToArray(), nbSurface));
                }
                double u0 = (double)x0 / (Colonnes - 1), u1 = (double)x1 / (Colonnes - 1);
                double v0 = (double)z0 / (Lignes - 1), v1 = (double)z1 / (Lignes - 1);
                double cx = ((u0 + u1) * 0.5d - 0.5d) * largeur, cz = ((v0 + v1) * 0.5d - 0.5d) * profondeur, cy = (hMin + hMax) * 0.5d;
                double dx = (u1 - u0) * largeur * 0.5d, dz = (v1 - v0) * profondeur * 0.5d, dy = (hMax - hMin) * 0.5d;
                tuiles.Add(new Tuile(cx, cy, cz, Math.Sqrt(dx * dx + dy * dy + dz * dz), niveaux));
            }
        }
        return tuiles;
    }
}

/// <summary>Ce que reçoit un dessin écrit à la main, à chaque image : de quoi dessiner dans la passe de la scène.</summary>
// @indirecte:debut
/// <summary>
/// La lumière indirecte cuite (.hlum, palier R3) : la grille de sondes dans quatre textures 3D (rouge, vert, bleu en
/// demi-flottants, puis part de ciel et vie), et les heures cuites mêlées quand l'heure du ciel change.
/// </summary>
public sealed class SondesHumalis : IDisposable
{
    private readonly float[] origine;
    private readonly float pas;
    private readonly int[] taille;
    private readonly List<ushort[]> heures;
    private readonly ID3D11Texture3D[] textures;
    private readonly ID3D11ShaderResourceView[] vues;
    private readonly ID3D11Buffer cb;
    private double heureChargee = double.NaN;
    private SuiviSoleilHumalis? suivi; // @suitsoleil
    public bool SuitLeSoleil => suivi is not null; // @r3mesures // @suitsoleil

    private SondesHumalis(float[] origine, float pas, int[] taille, List<ushort[]> heures, ID3D11Texture3D[] textures, ID3D11ShaderResourceView[] vues, ID3D11Buffer cb)
    {
        this.origine = origine; this.pas = pas; this.taille = taille; this.heures = heures; this.textures = textures; this.vues = vues; this.cb = cb;
    }

    /// <summary>Les sondes d'un fichier .hlum ; null s'il est illisible.</summary>
    public static SondesHumalis? Lire(byte[] o, ID3D11Device appareil, ID3D11DeviceContext ctx) // @!suitsoleil
    public static SondesHumalis? Lire(byte[] o, ID3D11Device appareil, ID3D11DeviceContext ctx, bool suit) // @suitsoleil
    {
        if (o.Length < 12 || o[0] != 0x48 || o[1] != 0x4C || o[2] != 0x55 || o[3] != 0x4D) return null;
        var longueur = BitConverter.ToInt32(o, 8);
        if (longueur <= 0 || longueur > 16 * 1024 * 1024 || longueur > o.Length - 12) return null;
        ID3D11Texture3D[]? textures = null;
        ID3D11ShaderResourceView[]? vues = null;
        ID3D11Buffer? cb = null;
        try
        {
            using var doc = System.Text.Json.JsonDocument.Parse(new ReadOnlyMemory<byte>(o, 12, longueur));
            var r = doc.RootElement;
            var org = r.GetProperty("origine").EnumerateArray().Select(e => (float)e.GetDouble()).ToArray();
            var taille = r.GetProperty("n").EnumerateArray().Select(e => e.GetInt32()).ToArray();
            var nb = r.GetProperty("sondes").GetInt32();
            var lues = r.GetProperty("heures").GetArrayLength();
            if (org.Length != 3 || taille.Length != 3 || taille[0] <= 0 || taille[1] <= 0 || taille[2] <= 0) return null;
            if (nb <= 0 || lues <= 0 || lues > 4096 || (long)taille[0] * taille[1] * taille[2] != nb || nb > 10_000_000) return null;
            var p = 12 + longueur;
            long octetsAttendus = (long)p + (long)lues * nb * 24L + (long)nb * 4L;
            if ((long)o.Length < octetsAttendus) return null;
            var heures = new List<ushort[]>(lues);
            int tailleBloc = checked(nb * 24);
            for (var h = 0; h < lues; h++)
            {
                var d = new ushort[checked(nb * 12)];
                Buffer.BlockCopy(o, p, d, 0, tailleBloc);
                p += tailleBloc;
                heures.Add(d);
            }
            textures = new ID3D11Texture3D[4];
            vues = new ID3D11ShaderResourceView[4];
            for (var k = 0; k < 4; k++)
            {
                textures[k] = appareil.CreateTexture3D(new Texture3DDescription(k < 3 ? Format.R16G16B16A16_Float : Format.R8G8B8A8_UNorm, (uint)taille[0], (uint)taille[1], (uint)taille[2], 1, BindFlags.ShaderResource)); // @!suitsoleil
                // « qui suit le soleil » (R3d) : au niveau 11_0, le noyau de calcul écrit aussi ces textures.
                var ecrire = suit && k < 3 && r.TryGetProperty("suit", out _) && appareil.FeatureLevel >= FeatureLevel.Level_11_0; // @suitsoleil
                textures[k] = appareil.CreateTexture3D(new Texture3DDescription(k < 3 ? Format.R16G16B16A16_Float : Format.R8G8B8A8_UNorm, (uint)taille[0], (uint)taille[1], (uint)taille[2], 1, ecrire ? BindFlags.ShaderResource | BindFlags.UnorderedAccess : BindFlags.ShaderResource)); // @suitsoleil
                vues[k] = appareil.CreateShaderResourceView(textures[k]);
            }
            var cielVie = new byte[checked(nb * 4)];
            Buffer.BlockCopy(o, p, cielVie, 0, cielVie.Length);
            Envoyer(ctx, textures[3], cielVie, checked(taille[0] * 4), checked(taille[0] * taille[1] * 4));
            cb = appareil.CreateBuffer(new BufferDescription(32, BindFlags.ConstantBuffer));
            ctx.UpdateSubresource<float>(new[] { org[0], org[1], org[2], (float)r.GetProperty("pas").GetDouble(), taille[0], taille[1], taille[2], 0f }, cb);
            var s = new SondesHumalis(org, (float)r.GetProperty("pas").GetDouble(), taille, heures, textures, vues, cb);
            s.ChargerCouleurs(heures[0], ctx);
            // @suitsoleil:debut
            if (suit && r.TryGetProperty("suit", out var lu) && appareil.FeatureLevel >= FeatureLevel.Level_11_0)
            {
                var nn = lu.GetProperty("noeuds").GetInt32();
                var nt = lu.GetProperty("triangles").GetInt32();
                var echelles = lu.GetProperty("echelles").EnumerateArray().Select(e => (float)e.GetDouble()).ToArray();
                long q = (long)p + (long)nb * 4L;
                if (nn >= 0 && nt >= 0 && nn <= 10_000_000 && nt <= 10_000_000
                    && (long)o.Length >= q + (long)nn * 32L + (long)nt * 60L && echelles.Length == 24)
                {
                    var noeuds = new byte[Math.Max(32, checked(nn * 32))];
                    Buffer.BlockCopy(o, (int)q, noeuds, 0, checked(nn * 32));
                    q += (long)nn * 32L;
                    var geometrie = new float[checked(nt * 15 + nb)];
                    Buffer.BlockCopy(o, (int)q, geometrie, 0, checked(nt * 60));
                    for (var k = 0; k < nb; k++) geometrie[nt * 15 + k] = cielVie[k * 4 + 1] > 127 ? 1 : 0;
                    var ponctuelles = new List<float>();
                    if (lu.TryGetProperty("ponctuelles", out var pl))
                        foreach (var l in pl.EnumerateArray().Take(${PONCTUELLES_SUIT}))
                        {
                            var c = l.GetProperty("couleur").EnumerateArray().Select(e => (float)e.GetDouble()).ToArray();
                            if (c.Length < 3) continue;
                            ponctuelles.AddRange(new[] { (float)l.GetProperty("x").GetDouble(), (float)l.GetProperty("y").GetDouble(), (float)l.GetProperty("z").GetDouble(), (float)l.GetProperty("portee").GetDouble(), c[0], c[1], c[2], 0f });
                        }
                    s.suivi = SuiviSoleilHumalis.Creer(appareil, noeuds, geometrie, nt, echelles, ponctuelles.ToArray(), textures.Take(3).ToArray(), org, s.pas, taille);
                }
            }
            // @suitsoleil:fin
            return s;
        }
        catch
        {
            if (vues is not null) foreach (var v in vues) v?.Dispose();
            if (textures is not null) foreach (var t in textures) t?.Dispose();
            cb?.Dispose();
            return null;
        }
    }

    private static void Envoyer<T>(ID3D11DeviceContext ctx, ID3D11Texture3D t, T[] donnees, int ligne, int tranche) where T : unmanaged
    {
        var poignee = System.Runtime.InteropServices.GCHandle.Alloc(donnees, System.Runtime.InteropServices.GCHandleType.Pinned);
        try { ctx.UpdateSubresource(t, 0, null, poignee.AddrOfPinnedObject(), (uint)ligne, (uint)tranche); }
        finally { poignee.Free(); }
    }

    /// <summary>Les trois textures de couleur depuis 12 demi-flottants par sonde (a, bx, by, bz en rouge, vert, bleu).</summary>
    private void ChargerCouleurs(ushort[] d, ID3D11DeviceContext ctx)
    {
        var nb = taille[0] * taille[1] * taille[2];
        for (var c = 0; c < 3; c++)
        {
            var canal = new ushort[nb * 4];
            for (var k = 0; k < nb; k++) for (var q = 0; q < 4; q++) canal[k * 4 + q] = d[k * 12 + c * 4 + q];
            Envoyer(ctx, textures[c], canal, taille[0] * 8, taille[0] * taille[1] * 8);
        }
    }

    /// <summary>Les sondes d'une heure : la plus proche des heures cuites, ou le mélange des deux qui l'encadrent.</summary>
    public ushort[] Melange(double h)
    {
        if (heures.Count < 2) return heures[0];
        var x = ((h % 24) + 24) % 24;
        var pasH = 24.0 / heures.Count;
        var i = (int)(x / pasH) % heures.Count;
        var t = (float)((x - i * pasH) / pasH);
        var a = heures[i];
        var b = heures[(i + 1) % heures.Count];
        if (t == 0) return a;
        var r = new ushort[a.Length];
        for (var k = 0; k < a.Length; k++)
        {
            var va = (float)BitConverter.UInt16BitsToHalf(a[k]);
            r[k] = BitConverter.HalfToUInt16Bits((Half)(va + ((float)BitConverter.UInt16BitsToHalf(b[k]) - va) * t));
        }
        return r;
    }

    public void Heure(double h, ID3D11DeviceContext ctx)
    {
        if (heures.Count < 2) return;
        if (suivi is not null) return; // @suitsoleil
        if (!double.IsNaN(heureChargee) && Math.Abs(heureChargee - h) < 1.0 / 60.0) return;
        heureChargee = h;
        ChargerCouleurs(Melange(h), ctx);
    }
    // @suitsoleil:debut

    /// <summary>Chaque image, avant le dessin : la carte refait une tranche de sondes.</summary>
    public void Suivre(ID3D11DeviceContext ctx, double h, double[] dirSoleil, float[] couleurSoleil, float nuages)
    {
        if (suivi is null) return;
        for (var k = 0; k < 4; k++) ctx.PSSetShaderResource((uint)(${UNITES_SONDES[0]} + k), null!);
        suivi.Pas(ctx, h, dirSoleil, couleurSoleil, nuages, Melange);
    }
    // @suitsoleil:fin

    /// <summary>Les textures (t${UNITES_SONDES[0]} à t${UNITES_SONDES[3]}) et la place de la grille (b5), pour les pixels de la scène.</summary>
    public void Lier(ID3D11DeviceContext c)
    {
        for (var k = 0; k < 4; k++) c.PSSetShaderResource((uint)(${UNITES_SONDES[0]} + k), vues[k]);
        c.PSSetConstantBuffer(5, cb);
    }

    public void Dispose()
    {
        foreach (var v in vues) v.Dispose();
        foreach (var t in textures) t.Dispose();
        cb.Dispose();
        suivi?.Dispose(); // @suitsoleil
    }
}
// @suitsoleil:debut
/// <summary>
/// « lumiere indirecte qui suit le soleil » (palier R3, R3d) : au niveau 11_0, les noyaux de calcul (écrits une fois,
/// traduits en HLSL cs_5_0) refont une tranche de sondes par image dans la grille de la carte (un fil par rayon, puis
/// un fil par sonde qui en fait la somme), puis la recopient dans les textures 3D. Le départ, et chaque saut de plus d'une heure, reprennent les heures cuites (choix C2) ; aux niveaux
/// 10_x, ou si le noyau ne se compile pas, les heures cuites seules. Quand l'heure ne change plus et que la grille a fait
/// ses tours, le noyau se tait.
/// </summary>
public sealed class SuiviSoleilHumalis : IDisposable
{
    private readonly ID3D11ComputeShader rayons, calcul, copie;
    private readonly ID3D11Buffer reglages, noeuds, geometrie, etat;
    private readonly ID3D11ShaderResourceView vueNoeuds, vueGeometrie;
    private readonly ID3D11UnorderedAccessView vueEtat;
    private readonly ID3D11UnorderedAccessView[] vuesTextures;
    private readonly int triangles, total;
    private readonly float[] echelles, ponctuelles, origine;
    private readonly float pas;
    private readonly int[] taille;
    private double heure = double.NaN;
    private int debut, restant, image;
    /// <summary>Les nombres du tampon de la grille : 12 par sonde, puis la zone de travail du noyau des rayons (3 par rayon).</summary>
    private static int Nombres(int total) => total * 12 + ${BUDGET_SUIT.ordinateur.sondes} * ${BUDGET_SUIT.ordinateur.rayons} * 3;

    private SuiviSoleilHumalis(ID3D11ComputeShader rayons, ID3D11ComputeShader calcul, ID3D11ComputeShader copie, ID3D11Buffer reglages, ID3D11Buffer noeuds, ID3D11Buffer geometrie, ID3D11Buffer etat, ID3D11ShaderResourceView vueNoeuds, ID3D11ShaderResourceView vueGeometrie, ID3D11UnorderedAccessView vueEtat, ID3D11UnorderedAccessView[] vuesTextures, int triangles, float[] echelles, float[] ponctuelles, float[] origine, float pas, int[] taille)
    {
        this.rayons = rayons; this.calcul = calcul; this.copie = copie; this.reglages = reglages; this.noeuds = noeuds; this.geometrie = geometrie; this.etat = etat;
        this.vueNoeuds = vueNoeuds; this.vueGeometrie = vueGeometrie; this.vueEtat = vueEtat; this.vuesTextures = vuesTextures;
        this.triangles = triangles; this.echelles = echelles; this.ponctuelles = ponctuelles; this.origine = origine; this.pas = pas; this.taille = taille;
        total = taille[0] * taille[1] * taille[2];
    }

    /// <summary>Le suivi, ou null si le noyau ne se compile pas (la lumière suit alors les heures cuites).</summary>
    public static SuiviSoleilHumalis? Creer(ID3D11Device appareil, byte[] noeuds, float[] geometrie, int triangles, float[] echelles, float[] ponctuelles, ID3D11Texture3D[] textures, float[] origine, float pas, int[] taille)
    {
        try
        {
            const string source = ${JSON.stringify(hlslSuitSoleil())};
            var rayons = appareil.CreateComputeShader(Compiler.Compile(source, "rayonsSuit", "suit-soleil", "cs_5_0").Span);
            var calcul = appareil.CreateComputeShader(Compiler.Compile(source, "suitSoleil", "suit-soleil", "cs_5_0").Span);
            var copie = appareil.CreateComputeShader(Compiler.Compile(source, "copieSondes", "suit-soleil", "cs_5_0").Span);
            var total = taille[0] * taille[1] * taille[2];
            var bNoeuds = appareil.CreateBuffer(noeuds, new BufferDescription((uint)noeuds.Length, BindFlags.ShaderResource, ResourceUsage.Default, CpuAccessFlags.None, ResourceOptionFlags.BufferStructured, 32));
            var geo = geometrie.Length == 0 ? new float[] { 0 } : geometrie;
            var bGeometrie = appareil.CreateBuffer(geo, new BufferDescription((uint)(geo.Length * 4), BindFlags.ShaderResource, ResourceUsage.Default, CpuAccessFlags.None, ResourceOptionFlags.BufferStructured, 4));
            var bEtat = appareil.CreateBuffer(new BufferDescription((uint)(Nombres(total) * 4), BindFlags.UnorderedAccess, ResourceUsage.Default, CpuAccessFlags.None, ResourceOptionFlags.BufferStructured, 4));
            var bReglages = appareil.CreateBuffer(new BufferDescription(${REGLAGES_SUIT} * 16, BindFlags.ConstantBuffer));
            return new SuiviSoleilHumalis(rayons, calcul, copie, bReglages, bNoeuds, bGeometrie, bEtat, appareil.CreateShaderResourceView(bNoeuds), appareil.CreateShaderResourceView(bGeometrie), appareil.CreateUnorderedAccessView(bEtat), textures.Select(t => appareil.CreateUnorderedAccessView(t)).ToArray(), triangles, echelles, ponctuelles, origine, pas, taille);
        }
        catch (Exception e)
        {
            System.Diagnostics.Debug.WriteLine("Humalis : le noyau de la lumière qui suit le soleil ne se compile pas (" + e.Message + ") ; elle suit les heures cuites.");
            return null;
        }
    }

    private void EcrireReglages(ID3D11DeviceContext ctx, int debutTranche, int nombre, double h, double[] dirSoleil, float[] couleurSoleil, float nuages)
    {
        // Le même rangement que reglagesSuitSoleil (src/cibles/commun/suit-soleil.ts).
        var x = ((h % 24) + 24) % 24;
        var i = (int)x % 24;
        var t = (float)(x - Math.Floor(x));
        var echelle = echelles[i] + (echelles[(i + 1) % 24] - echelles[i]) * t;
        var v = new float[${REGLAGES_SUIT} * 4];
        new[] { origine[0], origine[1], origine[2], pas, taille[0], taille[1], taille[2], (float)total }.CopyTo(v, 0);
        new[] { -(float)dirSoleil[0], -(float)dirSoleil[1], -(float)dirSoleil[2], nuages, couleurSoleil[0], couleurSoleil[1], couleurSoleil[2], echelle }.CopyTo(v, 8);
        new[] { debutTranche, nombre, ${BUDGET_SUIT.ordinateur.rayons}f, image % 4096, ${BUDGET_SUIT.garde}f, ponctuelles.Length / 8, triangles, 0f }.CopyTo(v, 16);
        ponctuelles.CopyTo(v, 24);
        ctx.UpdateSubresource<float>(v, reglages);
    }

    private void Lancer(ID3D11DeviceContext ctx, ID3D11ComputeShader p, int nombre)
    {
        ctx.CSSetShader(p);
        ctx.Dispatch((uint)((nombre + ${GROUPE_SUIT - 1}) / ${GROUPE_SUIT}), 1, 1);
    }

    public void Pas(ID3D11DeviceContext ctx, double h, double[] dirSoleil, float[] couleurSoleil, float nuages, Func<double, ushort[]> melange)
    {
        var recopier = false;
        if (double.IsNaN(heure) || Math.Abs(h - heure) > 1)
        {
            // Les heures cuites dans la grille de la carte, puis recopiées dans les textures.
            var d = melange(h);
            // Tout le tampon (UpdateSubresource lit la ressource entière) : la grille, puis la zone de travail à zéro.
            var f = new float[Nombres(total)];
            for (var k = 0; k < total * 12; k++) f[k] = (float)BitConverter.UInt16BitsToHalf(d[k]);
            ctx.UpdateSubresource<float>(f, etat);
            recopier = true;
        }
        if (double.IsNaN(heure) || Math.Abs(h - heure) >= 1.0 / 60.0)
        {
            heure = h;
            restant = ${BUDGET_SUIT.tours} * total;
        }
        if (restant <= 0 && !recopier) return;
        ctx.CSSetConstantBuffer(0, reglages);
        ctx.CSSetShaderResource(0, vueNoeuds);
        ctx.CSSetShaderResource(1, vueGeometrie);
        ctx.CSSetUnorderedAccessView(0, vueEtat);
        for (var k = 0; k < 3; k++) ctx.CSSetUnorderedAccessView((uint)(k + 1), vuesTextures[k]);
        if (recopier)
        {
            EcrireReglages(ctx, 0, total, h, dirSoleil, couleurSoleil, nuages);
            Lancer(ctx, copie, total);
        }
        if (restant > 0)
        {
            var nombre = Math.Min(${BUDGET_SUIT.ordinateur.sondes}, total - debut);
            EcrireReglages(ctx, debut, nombre, h, dirSoleil, couleurSoleil, nuages);
            // Un fil par rayon, puis un fil par sonde qui en fait la somme (Direct3D ordonne les écritures de u0).
            Lancer(ctx, rayons, nombre * ${BUDGET_SUIT.ordinateur.rayons});
            Lancer(ctx, calcul, nombre);
            Lancer(ctx, copie, nombre);
            debut = (debut + nombre) % total;
            restant -= nombre;
            image++;
        }
        // Les textures redeviennent lisibles par les pixels : plus aucune vue d'écriture liée.
        for (var k = 0; k < 4; k++) ctx.CSSetUnorderedAccessView((uint)k, null!);
        ctx.CSSetShader(null!);
    }

    public void Dispose()
    {
        foreach (var d in new IDisposable[] { rayons, calcul, copie, reglages, noeuds, geometrie, etat, vueNoeuds, vueGeometrie, vueEtat }) d.Dispose();
        foreach (var u in vuesTextures) u.Dispose();
    }
}
// @suitsoleil:fin
// @indirecte:fin
public sealed record Contexte3dHumalis(ID3D11Device Appareil, ID3D11DeviceContext Contexte, float[] VueProjection, float[] Modele, float[] Camera, double Temps, IReadOnlyDictionary<string, double> Reglages); // @!realiste
public sealed record Contexte3dHumalis(ID3D11Device Appareil, ID3D11DeviceContext Contexte, float[] VueProjection, float[] Modele, float[] Camera, double Temps, IReadOnlyDictionary<string, double> Reglages, bool Lineaire = false); // @realiste

/// <summary>Un dessin 3d écrit à la main : une classe du nom du dessin, créée une fois par place dans la scène.</summary>
public interface Dessin3dHumalis
{
    void Dessiner(Contexte3dHumalis contexte);
}

/// <summary>Les matrices (4 × 4, par colonnes, comme le web) et les petits calculs de la 3d.</summary>
internal static class M3
{
    public static readonly float[] Identite = { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1 };
    public static float[] Multiplier(float[] a, float[] b)
    {
        var r = new float[16];
        for (var c = 0; c < 4; c++) for (var l = 0; l < 4; l++) { float s = 0; for (var k = 0; k < 4; k++) s += a[k * 4 + l] * b[c * 4 + k]; r[c * 4 + l] = s; }
        return r;
    }
    public static float[] TRS(float[] t, float[] q, float[] s)
    {
        float x = q[0], y = q[1], z = q[2], w = q[3];
        return new[]
        {
            (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
            2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
            2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
            t[0], t[1], t[2], 1,
        };
    }
    public static float[] Quaternion(double rx, double ry, double rz)
    {
        static double[] Q(double[] a, double d) { var s = Math.Sin(d * Math.PI / 360); return new[] { a[0] * s, a[1] * s, a[2] * s, Math.Cos(d * Math.PI / 360) }; }
        static double[] Mul(double[] a, double[] b) => new[] { a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2] };
        return Mul(Mul(Q(new[] { 0.0, 1, 0 }, ry), Q(new[] { 1.0, 0, 0 }, rx)), Q(new[] { 0.0, 0, 1 }, rz)).Select(v => (float)v).ToArray();
    }
    public static double[] Unite(double[] v) { var l = Math.Sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]); return l > 1e-12 ? new[] { v[0] / l, v[1] / l, v[2] / l } : new double[3]; }
    public static double[] Croix(double[] a, double[] b) => new[] { a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0] };
    public static double Point(double[] a, double[] b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // @reflets:debut
    /// <summary>Une vue vers une cible avec son haut (les faces d'une carte cube).</summary>
    public static float[] RegarderAvecHaut(double[] oeil, double[] cible, double[] haut)
    {
        var z = Unite(new[] { oeil[0] - cible[0], oeil[1] - cible[1], oeil[2] - cible[2] });
        var x = Unite(Croix(haut, z));
        var y = Croix(z, x);
        return new[] { (float)x[0], (float)y[0], (float)z[0], 0, (float)x[1], (float)y[1], (float)z[1], 0, (float)x[2], (float)y[2], (float)z[2], 0, (float)-Point(x, oeil), (float)-Point(y, oeil), (float)-Point(z, oeil), 1 };
    }
    // @reflets:fin
    public static float[] Regarder(double[] oeil, double[] cible)
    {
        var z = Unite(new[] { oeil[0] - cible[0], oeil[1] - cible[1], oeil[2] - cible[2] });
        var x = Croix(new[] { 0.0, 1, 0 }, z);
        if (Math.Sqrt(Point(x, x)) < 1e-6) x = new[] { 1.0, 0, 0 };
        x = Unite(x);
        var y = Croix(z, x);
        return new[] { (float)x[0], (float)y[0], (float)z[0], 0, (float)x[1], (float)y[1], (float)z[1], 0, (float)x[2], (float)y[2], (float)z[2], 0, (float)-Point(x, oeil), (float)-Point(y, oeil), (float)-Point(z, oeil), 1 };
    }
    /// <summary>La projection de Direct3D : la profondeur va de 0 à 1.</summary>
    public static float[] Perspective(double champ, double rapport, double pres, double loin)
    {
        var f = 1 / Math.Tan(champ * Math.PI / 360);
        return new[] { (float)(f / rapport), 0, 0, 0, 0, (float)f, 0, 0, 0, 0, (float)(loin / (pres - loin)), -1, 0, 0, (float)(loin * pres / (pres - loin)), 0 };
    }
    /// <summary>Projection orthographique Direct3D (profondeur 0..1).</summary>
    public static float[] OrthoD3d(double g, double d, double b, double h, double pres, double loin) => new[]
    {
        (float)(2 / (d - g)), 0, 0, 0,
        0, (float)(2 / (h - b)), 0, 0,
        0, 0, (float)(-1 / (loin - pres)), 0,
        (float)(-(d + g) / (d - g)), (float)(-(h + b) / (h - b)), (float)(-pres / (loin - pres)), 1,
    };
    public static float[] Mix3(float[] u, float[] v, float t) => new[] { u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t, u[2] + (v[2] - u[2]) * t };
    public static (double[] VersSoleil, double[] DirLumiere, float[] CouleurSoleil, float ForceSoleil, float[] Ambiante, float[] Horizon) EtatCielPhysique(double heure)
    {
        var h = ((heure % 24.0) + 24.0) % 24.0;
        var angle = ((h - 6.0) / 12.0) * Math.PI;
        var versSoleil = Unite(new[] { Math.Cos(angle), Math.Sin(angle), -0.35 });
        var dirLumiere = new[] { -versSoleil[0], -versSoleil[1], -versSoleil[2] };
        var sh = (float)versSoleil[1];
        var jour = Math.Clamp((sh + 0.05f) / 0.35f, 0f, 1f);
        var soir = Math.Clamp(1f - Math.Abs(sh - 0.04f) / 0.26f, 0f, 1f);
        var couleurSoleil = Mix3(new[] { 1f, 0.48f, 0.16f }, new[] { 1f, 0.96f, 0.88f }, jour);
        var forceSoleil = 3.2f * Math.Clamp((sh + 0.03f) / 0.25f, 0f, 1f);
        var ambiante = Mix3(Mix3(new[] { 0.04f, 0.06f, 0.12f }, new[] { 0.22f, 0.28f, 0.38f }, jour), new[] { 0.28f, 0.18f, 0.18f }, soir * 0.65f);
        var horBrut = Mix3(Mix3(new[] { 0.02f, 0.035f, 0.075f }, new[] { 0.76f, 0.92f, 1.12f }, jour), new[] { 1.45f, 0.58f, 0.22f }, soir * 0.78f);
        var horizon = new[] { horBrut[0] / (horBrut[0] + 1f), horBrut[1] / (horBrut[1] + 1f), horBrut[2] / (horBrut[2] + 1f) };
        return (versSoleil, dirLumiere, couleurSoleil, forceSoleil, ambiante, horizon);
    }
    public static (float[][] Matrices, float[] Coupes) MatricesCascadesD3d(double[] oeil, double[] cible, double champ, double rapport, double[] dirSoleil, double portee)
    {
        var p = Math.Max(5.0, portee);
        var coupes = new[] { 0.1, p * 0.15, p * 0.45, p };
        var avant = Unite(new[] { cible[0] - oeil[0], cible[1] - oeil[1], cible[2] - oeil[2] });
        var droite = Croix(avant, new[] { 0.0, 1, 0 });
        if (Math.Sqrt(Point(droite, droite)) < 1e-6) droite = new[] { 1.0, 0, 0 };
        droite = Unite(droite);
        var haut = Croix(droite, avant);
        var tanDemie = Math.Tan(champ * Math.PI / 360);
        var mats = new float[${CASCADES_OMBRES}][];
        for (var k = 0; k < ${CASCADES_OMBRES}; k++)
        {
            double near = coupes[k], far = coupes[k + 1];
            double hn = near * tanDemie, wn = hn * rapport, hf = far * tanDemie, wf = hf * rapport;
            var cn = new[] { oeil[0] + avant[0] * near, oeil[1] + avant[1] * near, oeil[2] + avant[2] * near };
            var cf = new[] { oeil[0] + avant[0] * far, oeil[1] + avant[1] * far, oeil[2] + avant[2] * far };
            var coins = new List<double[]>(8);
            foreach (var (c, hh, ww) in new[] { (cn, hn, wn), (cf, hf, wf) })
                foreach (var sx in new[] { -1.0, 1.0 })
                    foreach (var sy in new[] { -1.0, 1.0 })
                        coins.Add(new[] { c[0] + droite[0] * sx * ww + haut[0] * sy * hh, c[1] + droite[1] * sx * ww + haut[1] * sy * hh, c[2] + droite[2] * sx * ww + haut[2] * sy * hh });
            var centre = new[] { coins.Average(q => q[0]), coins.Average(q => q[1]), coins.Average(q => q[2]) };
            var rayon = 0.0;
            foreach (var q in coins) rayon = Math.Max(rayon, Math.Sqrt((q[0] - centre[0]) * (q[0] - centre[0]) + (q[1] - centre[1]) * (q[1] - centre[1]) + (q[2] - centre[2]) * (q[2] - centre[2])));
            rayon = Math.Ceiling(rayon * 16.0) / 16.0;
            var dist = rayon * 2.5 + 40.0;
            var vueLum = Regarder(new[] { centre[0] - dirSoleil[0] * dist, centre[1] - dirSoleil[1] * dist, centre[2] - dirSoleil[2] * dist }, centre);
            var proj = OrthoD3d(-rayon, rayon, -rayon, rayon, 0.5, dist + rayon * 2.0 + 40.0);
            var mat = Multiplier(proj, vueLum);
            var pas = (2.0 * rayon) / ${TAILLE_OMBRE};
            var ox = (mat[12] * rayon) / pas; var oy = (mat[13] * rayon) / pas;
            mat[12] += (float)(((Math.Round(ox) - ox) * pas) / rayon);
            mat[13] += (float)(((Math.Round(oy) - oy) * pas) / rayon);
            mats[k] = mat;
        }
        return (mats, new[] { (float)coupes[1], (float)coupes[2], (float)coupes[3], 1f });
    }
    /// <summary>La matrice des normales (l'inverse transposée de la partie 3 × 3), rangée dans une 4 × 4.</summary>
    public static float[] Normales(float[] m)
    {
        float a = m[0], b = m[1], c = m[2], d = m[4], e = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
        float A = e * i - f * h, B = -(d * i - f * g), C = d * h - e * g;
        var det = a * A + b * B + c * C;
        if (det == 0) det = 1;
        return new[] { A / det, B / det, C / det, 0, -(b * i - c * h) / det, (a * i - c * g) / det, -(a * h - b * g) / det, 0, (b * f - c * e) / det, -(a * f - c * d) / det, (a * e - b * d) / det, 0, 0, 0, 0, 1 };
    }
    public static float[] Inverser(float[] m)
    {
        var mat = new System.Numerics.Matrix4x4(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8], m[9], m[10], m[11], m[12], m[13], m[14], m[15]);
        System.Numerics.Matrix4x4.Invert(mat, out var r);
        return new[] { r.M11, r.M12, r.M13, r.M14, r.M21, r.M22, r.M23, r.M24, r.M31, r.M32, r.M33, r.M34, r.M41, r.M42, r.M43, r.M44 };
    }
    /// <summary>"#rrggbb" en couleur linéaire.</summary>
    public static float[] Lineaire(string? c, float[] defaut)
    {
        if (c is null || JeuHumalis.Pinceau(c) is not SolidColorBrush p) return defaut;
        return new[] { (float)Math.Pow(p.Color.R / 255.0, 2.2), (float)Math.Pow(p.Color.G / 255.0, 2.2), (float)Math.Pow(p.Color.B / 255.0, 2.2) };
    }
}

/// <summary>La boîte d'une fiche 3d : son centre, ses demi-tailles (ou son rayon) et sa rotation.</summary>
public sealed record Boite3d(double[] C, double[] E, double? Rayon, double Rotation)
{
    public static Boite3d? De(object? f)
    {
        if (f is null) return null;
        var r = V.Champ(f, "rayon");
        return new Boite3d(new[] { V.N(V.Champ(f, "x")), V.N(V.Champ(f, "y")), V.N(V.Champ(f, "z")) }, new[] { V.N(V.Champ(f, "largeur")) / 2, V.N(V.Champ(f, "hauteur")) / 2, V.N(V.Champ(f, "profondeur")) / 2 }, r is double or int or long or float ? V.N(r) : null, V.Champ(f, "rotation") is double or int or long or float ? V.N(V.Champ(f, "rotation")) : 0);
    }
}

/// <summary>
/// La matière d'un dessin (palier R1 du rendu réaliste) : les ${TAILLE_MATIERE} vec4 du programme « matière » (même ordre que
/// nuanceurs.ts), son mode d'alpha (0 opaque, 1 découpe, 2 mélange), ses faces et ses images.
/// </summary>
public sealed record Matiere3dHumalis(float[] Valeurs, int Mode, bool DoubleFace, ID3D11ShaderResourceView? Texture, ID3D11ShaderResourceView? Lueur, ID3D11ShaderResourceView? Occlusion)
{
    public bool Decoupe => Valeurs[46] > 0;
    // @fines:debut
    /// <summary>Vrai pour une matière fine (palier R4) : les quatre vec4 de plus.</summary>
    public bool Fine => Valeurs.Length > ${TAILLE_MATIERE * 4};
    /// <summary>Vrai pour un transparent qui tord ce qu'on voit au travers (palier R4c) : son indice est dans le vec4 15.</summary>
    public bool Refringent => Mode == 2 && Fine && Valeurs[60] > 1;
    /// <summary>Les quatre vec4 de plus (12 à 15) : vernis (force, rugosité), velours (teinte, rugosité), translucidité (force, épaisseur), réfraction (indice, épaisseur).</summary>
    public static float[] FinesDe(float vernis, float rugositeVernis, float[] teinte, float rugositeVelours, float translucidite, float epaisseur, float refraction) =>
        new[] { vernis, rugositeVernis, 0f, 0f, teinte[0], teinte[1], teinte[2], rugositeVelours, translucidite, epaisseur, 0f, 0f, refraction, epaisseur, 0f, 0f };
    /// <summary>Les remplacements de la variante « fines » (les mêmes que ceux vérifiés à la compilation de Humalis).</summary>
    private static readonly (string Avant, string Apres)[] FinesHlsl = { ${remplacementsFines('hlsl').map((r) => `(${JSON.stringify(r.avant)}, ${JSON.stringify(r.apres)})`).join(', ')} };
    public static string VersFines(string source) => FinesHlsl.Aggregate(source, (s, r) => s.Replace(r.Avant, r.Apres));
    // @fines:fin
    // @studio:debut
    private static readonly (string Avant, string Apres)[] StudioHlsl = { ${remplacementsStudio('hlsl').map((r) => `(${JSON.stringify(r.avant)}, ${JSON.stringify(r.apres)})`).join(', ')} };
    public static string VersStudio(string source) => source.Contains("eclairementStudioHumalis") ? source : StudioHlsl.Aggregate(source, (s, r) => s.Replace(r.Avant, r.Apres));
    public static float[] PreparerStudio(List<Forme3dJeu> liste)
    {
        var tampon = new float[(1 + 5 * ${LUMIERES_STUDIO_MAX}) * 4];
        var studio = liste.Where(f => f.Genre == "projecteur" || f.Genre == "panneau").Take(${LUMIERES_STUDIO_MAX}).ToList();
        tampon[0] = studio.Count;
        var basePos = 4;
        var baseDir = (1 + ${LUMIERES_STUDIO_MAX}) * 4;
        var baseCol = (1 + 2 * ${LUMIERES_STUDIO_MAX}) * 4;
        var baseU = (1 + 3 * ${LUMIERES_STUDIO_MAX}) * 4;
        var baseV = (1 + 4 * ${LUMIERES_STUDIO_MAX}) * 4;
        for (var i = 0; i < studio.Count; i++)
        {
            var s = studio[i];
            var d = M3.Unite(new[] { s.Cx - s.X, s.Cy - s.Y, s.Cz - s.Z });
            var portee = (float)Math.Max(0.01, s.Portee);
            var estPanneau = s.Genre == "panneau";
            var intensite = (float)Math.Max(0.0, s.I ?? (estPanneau ? 8.0 : 10.0));
            var c = M3.Lineaire(s.Couleur, new float[] { 1, 1, 1 });
            var o = i * 4;
            tampon[basePos + o] = (float)s.X; tampon[basePos + o + 1] = (float)s.Y; tampon[basePos + o + 2] = (float)s.Z; tampon[basePos + o + 3] = portee;
            if (estPanneau)
            {
                var refVec = Math.Abs(d[1]) > 0.99 ? new[] { 0.0, 0.0, 1.0 } : new[] { 0.0, 1.0, 0.0 };
                var u = M3.Unite(M3.Croix(refVec, d));
                var v = M3.Unite(M3.Croix(d, u));
                tampon[baseDir + o] = (float)d[0]; tampon[baseDir + o + 1] = (float)d[1]; tampon[baseDir + o + 2] = (float)d[2]; tampon[baseDir + o + 3] = -2f;
                tampon[baseCol + o] = c[0] * intensite; tampon[baseCol + o + 1] = c[1] * intensite; tampon[baseCol + o + 2] = c[2] * intensite; tampon[baseCol + o + 3] = 0f;
                tampon[baseU + o] = (float)u[0]; tampon[baseU + o + 1] = (float)u[1]; tampon[baseU + o + 2] = (float)u[2]; tampon[baseU + o + 3] = (float)(Math.Max(0.01, s.L) * 0.5);
                tampon[baseV + o] = (float)v[0]; tampon[baseV + o + 1] = (float)v[1]; tampon[baseV + o + 2] = (float)v[2]; tampon[baseV + o + 3] = (float)(Math.Max(0.01, s.H) * 0.5);
            }
            else
            {
                var demi = Math.Clamp(s.Champ, 5.0, 170.0) * 0.5 * Math.PI / 180.0;
                tampon[baseDir + o] = (float)d[0]; tampon[baseDir + o + 1] = (float)d[1]; tampon[baseDir + o + 2] = (float)d[2]; tampon[baseDir + o + 3] = (float)Math.Cos(demi);
                tampon[baseCol + o] = c[0] * intensite; tampon[baseCol + o + 1] = c[1] * intensite; tampon[baseCol + o + 2] = c[2] * intensite; tampon[baseCol + o + 3] = (float)Math.Cos(demi * 0.8);
            }
        }
        return tampon;
    }
    // @studio:fin
    private static readonly string[] Textures = { "texture", "relief", "carteRugosite", "textureLueur", "occlusion" };
    public static float[] Remplir(float rep, Dictionary<string, float[]> transformations, List<string> uv2, float[] lueur, bool aTexLueur, float forceOcclusion, int mode, float seuil, float alpha)
    {
        var v = new float[${TAILLE_MATIERE * 4}];
        for (var k = 0; k < Textures.Length; k++)
        {
            var t = transformations.TryGetValue(Textures[k], out var tt) && tt.Length == 6 ? tt : new[] { rep, 0, 0, 0, rep, 0 };
            new[] { t[0], t[1], t[2], uv2.Contains(Textures[k]) ? 1f : 0f, t[3], t[4], t[5], 0f }.CopyTo(v, k * 8);
        }
        new[] { lueur[0], lueur[1], lueur[2], aTexLueur ? 1f : 0f, forceOcclusion, mode, seuil, alpha }.CopyTo(v, 40);
        return v;
    }
    /// <summary>Les UV des programmes « matière » : les deux jeux à la suite (u, v, u2, v2) ; le second reprend le premier s'il manque.</summary>
    public static float[] Uv4(float[] u, float[]? u2)
    {
        var n = u.Length / 2;
        var second = u2 is not null && u2.Length == u.Length ? u2 : u;
        var r = new float[n * 4];
        for (var i = 0; i < n; i++) { r[i * 4] = u[i * 2]; r[i * 4 + 1] = u[i * 2 + 1]; r[i * 4 + 2] = second[i * 2]; r[i * 4 + 3] = second[i * 2 + 1]; }
        return r;
    }
    /// <summary>Le centre d'une primitive placée par une matrice (pour trier les transparents).</summary>
    public static double[] Centre(float[] m, float[] p)
    {
        if (p.Length < 3) return new double[] { m[12], m[13], m[14] };
        float[] mn = { p[0], p[1], p[2] }, mx = { p[0], p[1], p[2] };
        for (var i = 0; i + 2 < p.Length; i += 3) for (var k = 0; k < 3; k++) { mn[k] = Math.Min(mn[k], p[i + k]); mx[k] = Math.Max(mx[k], p[i + k]); }
        var c = new[] { (mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2 };
        return Enumerable.Range(0, 3).Select(l => (double)(m[l] * c[0] + m[4 + l] * c[1] + m[8 + l] * c[2] + m[12 + l])).ToArray();
    }
}

/// <summary>Un modèle converti à la compilation (.hmod) : ses listes de nombres, ses nœuds, ses peaux, ses animations.</summary>
public sealed class Modele3dHumalis
{
    public sealed record Primitive(float[] P, float[] N, float[] U, uint[] I, float[]? J, float[]? W, int Materiau, float[]? U2 = null); // @!vent
    public sealed record Primitive(float[] P, float[] N, float[] U, uint[] I, float[]? J, float[]? W, int Materiau, float[]? U2 = null, float[]? PL = null); // @vent
    /// <summary>Ce que le palier R1 lit en plus dans un matériau (.hmod version 2) ; null pour un matériau qui n'en a aucun.</summary>
    public sealed record MatiereModele(float[]? Lueur, float ForceLueur, int? TextureLueur, int? Occlusion, float ForceOcclusion, string? Alpha, float Seuil, bool DoubleFace, Dictionary<string, float[]> Transformations, List<string> Uv2);
    public sealed record Noeud(int[] Enfants, float[]? M, float[] T, float[] R, float[] S, int? Maillage, int? Peau);
    public sealed record Canal(int Noeud, string Chemin, float[] T, float[] V, bool Marche);
    public sealed record Piste(string Nom, float Duree, List<Canal> Canaux);
    public sealed record Materiau(float[] Couleur, float Metal, float Rugosite, int? Texture, int? Relief = null, int? CarteRugosite = null);
    public readonly List<List<Primitive>> Primitives = new();
    public readonly List<Materiau> Materiaux = new();
    public readonly List<MatiereModele?> Matieres = new();
    public readonly List<float[]?> Fines = new(); // @fines
    public readonly List<byte[]> Images = new();
    public readonly List<Noeud> Noeuds = new();
    public int[] Racines = Array.Empty<int>();
    public readonly List<(int[] Articulations, float[] Inverses)> Peaux = new();
    public readonly List<Piste> Pistes = new();
    public float[] CentreBoite = new float[] { 0f, 0f, 0f };
    public float RayonBoite = 1f;
    public float[] BoiteY = new float[] { 0f, 1f }; // @vent

    public Modele3dHumalis(byte[] octets)
    {
        if (octets.Length < 12 || octets[0] != 'H' || octets[1] != 'M' || octets[2] != 'O' || octets[3] != 'D') throw new ErreurHumalis("ce n’est pas un modèle converti par Humalis.");
        var longueur = BitConverter.ToInt32(octets, 8);
        if (longueur <= 0 || longueur > octets.Length - 12) throw new ErreurHumalis("en-tête de modèle HMOD tronqué.");
        using var doc = JsonDocument.Parse(new ReadOnlyMemory<byte>(octets, 12, longueur));
        var json = doc.RootElement;
        var debut = 12 + longueur;
        int Bornes(int rel, int n, long tailleElt)
        {
            if (rel < 0 || n < 0 || rel > octets.Length - debut || (long)n * tailleElt > (long)(octets.Length - debut - rel))
                throw new ErreurHumalis("tranche binaire HMOD hors limites.");
            return debut + rel;
        }
        float[] F(JsonElement a) { if (a.ValueKind != JsonValueKind.Array) return Array.Empty<float>(); if (a.GetArrayLength() < 2) throw new ErreurHumalis("tranche flottante HMOD invalide."); var n = a[1].GetInt32(); var o = Bornes(a[0].GetInt32(), n, 4L); var r = new float[n]; Buffer.BlockCopy(octets, o, r, 0, n * 4); return r; }
        uint[] Ent(JsonElement a) { if (a.ValueKind != JsonValueKind.Array || a.GetArrayLength() < 2) throw new ErreurHumalis("tranche entière HMOD invalide."); var n = a[1].GetInt32(); var o = Bornes(a[0].GetInt32(), n, 4L); var r = new uint[n]; Buffer.BlockCopy(octets, o, r, 0, n * 4); return r; }
        float[] D(JsonElement e, string nom, float[] defaut) => e.TryGetProperty(nom, out var a) ? a.EnumerateArray().Select(x => (float)x.GetDouble()).ToArray() : defaut;
        foreach (var l in json.GetProperty("maillages").EnumerateArray())
            Primitives.Add(l.EnumerateArray().Select(p => new Primitive(F(p.GetProperty("positions")), F(p.GetProperty("normales")), F(p.GetProperty("uvs")), Ent(p.GetProperty("indices")), p.TryGetProperty("articulations", out var j) ? F(j) : null, p.TryGetProperty("poids", out var w) ? F(w) : null, p.TryGetProperty("materiau", out var m) ? m.GetInt32() : -1, p.TryGetProperty("uvs2", out var u2) ? F(u2) : null)).ToList()); // @!vent
            Primitives.Add(l.EnumerateArray().Select(p => new Primitive(F(p.GetProperty("positions")), F(p.GetProperty("normales")), F(p.GetProperty("uvs")), Ent(p.GetProperty("indices")), p.TryGetProperty("articulations", out var j) ? F(j) : null, p.TryGetProperty("poids", out var w) ? F(w) : null, p.TryGetProperty("materiau", out var m) ? m.GetInt32() : -1, p.TryGetProperty("uvs2", out var u2) ? F(u2) : null, p.TryGetProperty("plie", out var pl) ? F(pl) : null)).ToList()); // @vent
        foreach (var m in json.GetProperty("materiaux").EnumerateArray())
        {
            var coul = D(m, "couleur", new float[] { 1, 1, 1, 1 });
            if (coul.Length < 4) throw new ErreurHumalis("couleur HMOD invalide.");
            Materiaux.Add(new Materiau(coul, m.TryGetProperty("metal", out var me) ? (float)me.GetDouble() : 1, m.TryGetProperty("rugosite", out var ru) ? (float)ru.GetDouble() : 1, m.TryGetProperty("texture", out var t) ? t.GetInt32() : null, m.TryGetProperty("relief", out var rl) ? rl.GetInt32() : null, m.TryGetProperty("carteRugosite", out var rg) ? rg.GetInt32() : null));
        }
        // @fines:debut
        foreach (var m in json.GetProperty("materiaux").EnumerateArray())
        {
            if (!m.TryGetProperty("vernis", out _) && !m.TryGetProperty("velours", out _) && !m.TryGetProperty("translucidite", out _) && !m.TryGetProperty("refraction", out _)) { Fines.Add(null); continue; }
            float N(string cle, double defaut) => m.TryGetProperty(cle, out var x) ? (float)x.GetDouble() : (float)defaut;
            var teinte = D(m, "couleurVelours", new float[] { 0, 0, 0 });
            if (teinte.Length < 3) throw new ErreurHumalis("couleurVelours HMOD invalide.");
            // f2.z : la transmission du modèle (palier R4c), que le moteur lit pour en faire un transparent.
            var fin = Matiere3dHumalis.FinesDe(N("vernis", 0), N("rugositeVernis", ${RUGOSITE_VERNIS}), teinte, N("rugositeVelours", N("rugosite", 0.5)), N("translucidite", 0), N("epaisseur", 0.1), N("refraction", 1.5));
            fin[10] = N("transparence", 0);
            Fines.Add(fin);
        }
        // @fines:fin
        var champsMatiere = new[] { "lueur", "textureLueur", "occlusion", "alpha", "doubleFace", "transformations", "uv2" };
        foreach (var m in json.GetProperty("materiaux").EnumerateArray())
        {
            if (!champsMatiere.Any(cm => m.TryGetProperty(cm, out _))) { Matieres.Add(null); continue; }
            var transformations = new Dictionary<string, float[]>();
            if (m.TryGetProperty("transformations", out var tr)) foreach (var t in tr.EnumerateObject()) transformations[t.Name] = t.Value.EnumerateArray().Select(x => (float)x.GetDouble()).ToArray();
            Matieres.Add(new MatiereModele(
                m.TryGetProperty("lueur", out _) ? D(m, "lueur", new float[] { 0, 0, 0 }) : null,
                m.TryGetProperty("forceLueur", out var fl) ? (float)fl.GetDouble() : 1,
                m.TryGetProperty("textureLueur", out var tl) ? tl.GetInt32() : null,
                m.TryGetProperty("occlusion", out var oc) ? oc.GetInt32() : null,
                m.TryGetProperty("forceOcclusion", out var fo) ? (float)fo.GetDouble() : 1,
                m.TryGetProperty("alpha", out var al) ? al.GetString() : null,
                m.TryGetProperty("seuil", out var se) ? (float)se.GetDouble() : 0.5f,
                m.TryGetProperty("doubleFace", out var df) && df.GetBoolean(),
                transformations,
                m.TryGetProperty("uv2", out var uv2) ? uv2.EnumerateArray().Select(x => x.GetString() ?? "").ToList() : new List<string>()));
        }
        foreach (var im in json.GetProperty("images").EnumerateArray())
        {
            var relIm = im.GetProperty("debut").GetInt32();
            var lenIm = im.GetProperty("longueur").GetInt32();
            var absIm = Bornes(relIm, lenIm, 1L);
            Images.Add(octets.AsSpan(absIm, lenIm).ToArray());
        }
        foreach (var n in json.GetProperty("noeuds").EnumerateArray())
        {
            var matN = n.TryGetProperty("m", out _) ? D(n, "m", M3.Identite) : null;
            var tN = D(n, "t", new float[3]);
            var rN = D(n, "r", new float[] { 0, 0, 0, 1 });
            var sN = D(n, "s", new float[] { 1, 1, 1 });
            if ((matN is not null && matN.Length < 16) || tN.Length < 3 || rN.Length < 4 || sN.Length < 3) throw new ErreurHumalis("nœud HMOD invalide.");
            Noeuds.Add(new Noeud(n.TryGetProperty("enfants", out var e) ? e.EnumerateArray().Select(x => x.GetInt32()).ToArray() : Array.Empty<int>(), matN, tN, rN, sN, n.TryGetProperty("maillage", out var ma) ? ma.GetInt32() : null, n.TryGetProperty("peau", out var pe) ? pe.GetInt32() : null));
        }
        Racines = json.GetProperty("racines").EnumerateArray().Select(x => x.GetInt32()).ToArray();
        var etatNoeud = new byte[Noeuds.Count];
        var pile = new Stack<(int Idx, bool Sortie)>();
        foreach (var r in Racines)
        {
            if (r < 0 || r >= Noeuds.Count) throw new ErreurHumalis("racine de nœud HMOD invalide.");
            if (etatNoeud[r] == 0) pile.Push((r, false));
            while (pile.Count > 0)
            {
                var (idx, sortie) = pile.Pop();
                if (sortie) { etatNoeud[idx] = 2; continue; }
                if (etatNoeud[idx] == 1) throw new ErreurHumalis("hiérarchie de nœuds HMOD cyclique.");
                if (etatNoeud[idx] != 0) continue;
                etatNoeud[idx] = 1;
                pile.Push((idx, true));
                foreach (var enf in Noeuds[idx].Enfants)
                {
                    if (enf < 0 || enf >= Noeuds.Count || etatNoeud[enf] == 1) throw new ErreurHumalis("lien de nœud HMOD invalide.");
                    if (etatNoeud[enf] == 0) pile.Push((enf, false));
                }
            }
        }
        foreach (var p in json.GetProperty("peaux").EnumerateArray())
            Peaux.Add((p.GetProperty("articulations").EnumerateArray().Select(x => x.GetInt32()).ToArray(), F(p.GetProperty("inverses"))));
        foreach (var a in json.GetProperty("animations").EnumerateArray())
            Pistes.Add(new Piste(a.GetProperty("nom").GetString() ?? "", (float)a.GetProperty("duree").GetDouble(), a.GetProperty("canaux").EnumerateArray().Select(c => new Canal(c.GetProperty("noeud").GetInt32(), c.GetProperty("chemin").GetString() ?? "t", F(c.GetProperty("temps")), F(c.GetProperty("valeurs")), c.TryGetProperty("marche", out var mc) && mc.GetBoolean())).ToList()));
        if (json.TryGetProperty("boite", out var bJson) && bJson.TryGetProperty("min", out var bMin) && bJson.TryGetProperty("max", out var bMax) && bMin.GetArrayLength() >= 3 && bMax.GetArrayLength() >= 3)
        {
            double mn0 = bMin[0].GetDouble(), mn1 = bMin[1].GetDouble(), mn2 = bMin[2].GetDouble();
            double mx0 = bMax[0].GetDouble(), mx1 = bMax[1].GetDouble(), mx2 = bMax[2].GetDouble();
            CentreBoite = new[] { (float)((mn0 + mx0) * 0.5), (float)((mn1 + mx1) * 0.5), (float)((mn2 + mx2) * 0.5) };
            double dx = mx0 - mn0, dy = mx1 - mn1, dz = mx2 - mn2;
            RayonBoite = (float)Math.Max(0.25, Math.Sqrt(dx * dx + dy * dy + dz * dz) * 0.5);
            BoiteY = new[] { (float)mn1, (float)mx1 }; // @vent
        }
    }

    /// <summary>Les matrices des nœuds à ce moment de cette animation (en boucle).</summary>
    /// <summary>Les sommets et les triangles du modèle au repos, dans son repère (niveau 4 : sa forme solide).</summary>
    public (float[] Points, uint[] Indices) Geometrie()
    {
        var mondes = Poses(null, 0);
        var points = new List<float>();
        var indices = new List<uint>();
        for (var i = 0; i < Noeuds.Count; i++)
        {
            var noeud = Noeuds[i];
            if (noeud.Maillage is not int maillage || maillage < 0 || maillage >= Primitives.Count) continue;
            var m = noeud.Peau is not null ? M3.Identite : mondes[i];
            if (m.Length < 16) continue;
            foreach (var p in Primitives[maillage])
            {
                var debut = (uint)(points.Count / 3);
                for (var v = 0; v + 2 < p.P.Length; v += 3)
                    for (var l = 0; l < 3; l++) points.Add(m[l] * p.P[v] + m[4 + l] * p.P[v + 1] + m[8 + l] * p.P[v + 2] + m[12 + l]);
                indices.AddRange(p.I.Select(k => k + debut));
            }
        }
        return (points.ToArray(), indices.ToArray());
    }

    public sealed class PoseLocale
    {
        public float[]? M;
        public float[] T;
        public float[] R;
        public float[] S;
        public PoseLocale(float[]? m, float[] t, float[] r, float[] s) { M = m; T = t; R = r; S = s; }
    }

    public sealed class EtatAnimModele
    {
        public string? Cle;
        public float Temps;
        public PoseLocale[]? FonduPose;
        public float FonduDuree;
        public float FonduEcoule;
        public PoseLocale[]? DernierePose;
    }

    private static float[] SlerpQuat(float[] q1, float[] q2, float frac)
    {
        var d = q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3];
        float b0 = q2[0], b1 = q2[1], b2 = q2[2], b3 = q2[3];
        if (d < 0f) { b0 = -b0; b1 = -b1; b2 = -b2; b3 = -b3; d = -d; }
        d = Math.Min(1f, d);
        float w1 = 1f - frac, w2 = frac;
        if (d < 0.9995f)
        {
            var o = MathF.Acos(d);
            var so = MathF.Sin(o);
            w1 = MathF.Sin((1f - frac) * o) / so;
            w2 = MathF.Sin(frac * o) / so;
        }
        float qx = q1[0] * w1 + b0 * w2, qy = q1[1] * w1 + b1 * w2, qz = q1[2] * w1 + b2 * w2, qw = q1[3] * w1 + b3 * w2;
        var len = MathF.Sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
        var inv = len > 0f ? 1f / len : 1f;
        return new[] { qx * inv, qy * inv, qz * inv, qw * inv };
    }

    public PoseLocale[] EchantillonnerPose(string? animation, float tempsLocal, bool boucle)
    {
        var locaux = Noeuds.Select(n => new PoseLocale(n.M, (float[])n.T.Clone(), (float[])n.R.Clone(), (float[])n.S.Clone())).ToArray();
        var piste = Pistes.FirstOrDefault(p => p.Nom == animation);
        if (piste is not null && piste.Duree > 0f)
        {
            float t;
            if (boucle)
            {
                var rem = tempsLocal % piste.Duree;
                t = rem < 0f ? rem + piste.Duree : rem;
            }
            else t = Math.Min(piste.Duree, Math.Max(0f, tempsLocal));
            foreach (var c in piste.Canaux)
            {
                if (c.Noeud < 0 || c.Noeud >= locaux.Length || locaux[c.Noeud].M is not null || c.T.Length == 0) continue;
                var k = c.Chemin == "r" ? 4 : 3;
                int i = 0, j = 0;
                var frac = 0f;
                if (t <= c.T[0]) { i = 0; j = 0; frac = 0f; }
                else if (t >= c.T[^1]) { i = c.T.Length - 1; j = i; frac = 0f; }
                else
                {
                    while (i < c.T.Length - 1 && c.T[i + 1] <= t) i++;
                    j = Math.Min(i + 1, c.T.Length - 1);
                    frac = c.T[j] > c.T[i] && !c.Marche ? Math.Min(1f, Math.Max(0f, (t - c.T[i]) / (c.T[j] - c.T[i]))) : 0f;
                }
                if (j * k + k > c.V.Length || i * k + k > c.V.Length) continue;
                var vA = c.V.AsSpan(i * k, k).ToArray();
                var vB = c.V.AsSpan(j * k, k).ToArray();
                if (k == 4) locaux[c.Noeud].R = SlerpQuat(vA, vB, frac);
                else
                {
                    var v = new[] { vA[0] + (vB[0] - vA[0]) * frac, vA[1] + (vB[1] - vA[1]) * frac, vA[2] + (vB[2] - vA[2]) * frac };
                    if (c.Chemin == "t") locaux[c.Noeud].T = v; else locaux[c.Noeud].S = v;
                }
            }
        }
        return locaux;
    }

    public PoseLocale[] MelangerPoses(PoseLocale[] p1, PoseLocale[] p2, float facteur)
    {
        var f = Math.Min(1f, Math.Max(0f, facteur));
        var sortie = new PoseLocale[p1.Length];
        for (var idx = 0; idx < p1.Length; idx++)
        {
            var l1 = p1[idx];
            if (idx >= p2.Length || l1.M is not null || p2[idx].M is not null) { sortie[idx] = l1; continue; }
            var l2 = p2[idx];
            sortie[idx] = new PoseLocale(
                null,
                new[] { l1.T[0] + (l2.T[0] - l1.T[0]) * f, l1.T[1] + (l2.T[1] - l1.T[1]) * f, l1.T[2] + (l2.T[2] - l1.T[2]) * f },
                SlerpQuat(l1.R, l2.R, f),
                new[] { l1.S[0] + (l2.S[0] - l1.S[0]) * f, l1.S[1] + (l2.S[1] - l1.S[1]) * f, l1.S[2] + (l2.S[2] - l1.S[2]) * f }
            );
        }
        return sortie;
    }

    public float[][] MatricesMondes(PoseLocale[] locaux)
    {
        var mondes = new float[Noeuds.Count][];
        for (var i = 0; i < mondes.Length; i++) mondes[i] = M3.Identite;
        var visites = new bool[Noeuds.Count];
        var pile = new Stack<(int Idx, float[] Parent)>();
        foreach (var r in Racines) if (r >= 0 && r < Noeuds.Count) pile.Push((r, M3.Identite));
        while (pile.Count > 0)
        {
            var (i, parent) = pile.Pop();
            if (visites[i]) continue;
            visites[i] = true;
            var l = locaux[i];
            var m = M3.Multiplier(parent, l.M ?? M3.TRS(l.T, l.R, l.S));
            mondes[i] = m;
            foreach (var e in Noeuds[i].Enfants)
                if (e >= 0 && e < Noeuds.Count && !visites[e]) pile.Push((e, m));
        }
        return mondes;
    }

    public float[][] Poses(string? animation, float temps) => MatricesMondes(EchantillonnerPose(animation, temps, true));

    public float[][] Evaluer(Forme3dJeu f, float dt, EtatAnimModele etat)
    {
        var boucle = !f.SansBoucle;
        var vit = (f.VitesseAnim is double vd && vd > 0d) ? (float)vd : 1f;
        var dureeFondu = (float)Math.Max(0d, f.Fondu ?? 0d);
        var estMelange = f.Melange1 is not null && f.Melange2 is not null;
        var cleCible = estMelange ? $"mel:{f.Melange1}\0{f.Melange2}" : $"anim:{f.Animation ?? ""}";
        var pasSec = Math.Max(0f, dt);
        if (etat.Cle is null)
        {
            etat.Cle = cleCible;
            etat.Temps = 0f;
            etat.FonduPose = null;
            etat.FonduDuree = 0f;
            etat.FonduEcoule = 0f;
        }
        else if (cleCible != etat.Cle)
        {
            if (dureeFondu > 0f && etat.DernierePose is not null)
            {
                etat.FonduPose = etat.DernierePose;
                etat.FonduDuree = dureeFondu;
                etat.FonduEcoule = 0f;
            }
            else
            {
                etat.FonduPose = null;
                etat.FonduDuree = 0f;
                etat.FonduEcoule = 0f;
            }
            etat.Cle = cleCible;
            etat.Temps = 0f;
        }
        else
        {
            etat.Temps += pasSec * vit;
            if (etat.FonduPose is not null)
            {
                etat.FonduEcoule += pasSec;
                if (etat.FonduEcoule >= etat.FonduDuree) etat.FonduPose = null;
            }
        }
        PoseLocale[] pose;
        if (estMelange)
        {
            var p1 = EchantillonnerPose(f.Melange1, etat.Temps, boucle);
            var p2 = EchantillonnerPose(f.Melange2, etat.Temps, boucle);
            pose = MelangerPoses(p1, p2, (float)Math.Clamp(f.MelangeFacteur, 0d, 1d));
        }
        else pose = EchantillonnerPose(f.Animation, etat.Temps, boucle);
        if (etat.FonduPose is not null)
        {
            var alpha = etat.FonduDuree > 0f ? Math.Clamp(etat.FonduEcoule / etat.FonduDuree, 0f, 1f) : 1f;
            pose = MelangerPoses(etat.FonduPose, pose, alpha);
        }
        etat.DernierePose = pose;
        return MatricesMondes(pose);
    }

    /// <summary>Matrices d'os à plat (${entierCs(OS_MAX)} × 16 flottants) pour le cbuffer OsHumalis (Direct3D 11).</summary>
    public void MatricesOs(int indice, float[][] mondes, float[] sortie)
    {
        var (articulations, inverses) = Peaux[indice];
        var compte = Math.Min(${entierCs(OS_MAX)}, articulations.Length);
        for (var k = 0; k < compte; k++)
        {
            var n = articulations[k];
            var os = M3.Multiplier(mondes[n], inverses.AsSpan(k * 16, 16).ToArray());
            Array.Copy(os, 0, sortie, k * 16, 16);
        }
        for (var k = compte; k < ${entierCs(OS_MAX)}; k++)
        {
            var b = k * 16;
            Array.Clear(sortie, b, 16);
            sortie[b] = 1f; sortie[b + 5] = 1f; sortie[b + 10] = 1f; sortie[b + 15] = 1f;
        }
    }
}

/// <summary>L'angle horizontal ajouté par « tourner la camera de … », et les scènes 3d ouvertes.</summary>
public static class Camera3dHumalis
{
    public static double Angle;
    public static void Tourner(double degres) { if (double.IsFinite(degres)) Angle += degres; }
    internal static readonly HashSet<Scene3dHumalis> Scenes = new();
    /// <summary>Le son 3d (niveau 5G, Humalis/Son3D.cs) : chaque image, les formes et la caméra ; à la fin, la scène qui part.</summary>
    public static Action<object, List<Forme3dJeu>, double[], double[]>? SonPas;
    public static Action<object>? SonFin;
    /// <summary>« si la zone "village" est chargee : » (niveau 5E, phrase 48).</summary>
    internal static readonly ConcurrentDictionary<string, bool> ZonesChargees = new();
    public static bool ZoneChargee(string nom) => ZonesChargees.TryGetValue(nom, out var v) && v;
    /// <summary>« si l'utilisateur touche voiture » : un doigt posé sur une scène 3d, dont le rayon rencontre la fiche.</summary>
    public static bool ObjetTouche(object? f) => Boite3d.De(f) is Boite3d b && Scenes.Any(s => s.Touche(b));
    /// <summary>« hauteur du terrain "…" a x, z » : altitude bilinéaire exacte, 0.0 hors du terrain.</summary>
    public static double HauteurTerrain(string fichier, string ressource, double x, double z)
    {
        if (!double.IsFinite(x) || !double.IsFinite(z)) return 0d;
        foreach (var s in Scenes)
        {
            var h = s.HauteurTerrain(fichier, ressource, x, z);
            if (h is double v) return v;
        }
        return 0d;
    }
}

// @vent:debut
/// <summary>Les remplacements de la variante « vent » du HLSL de la scène (les mêmes que ceux vérifiés à la compilation de Humalis).</summary>
internal static class Vent3dHumalis
{
    private static readonly (string Avant, string Apres)[] Remplacements = { ${remplacementsVent('hlsl').map((r) => `(${JSON.stringify(r.avant)}, ${JSON.stringify(r.apres)})`).join(', ')} };
    public static string VersVent(string source) => Remplacements.Aggregate(source, (s, r) => s.Replace(r.Avant, r.Apres));
}
// @vent:fin
/// <summary>Une scène 3d : dessinée par Direct3D 11 hors écran, recopiée dans une image à chaque image.</summary>
public sealed class Scene3dHumalis : FrameworkElement
{
    private const double Duree = 1000.0 / 60.0;

    /// <summary>Pour le Narrateur : la scène est une image, nommée par sa description ; son image intérieure reste cachée.</summary>
    protected override AutomationPeer OnCreateAutomationPeer() => new PairScene(this);
    private sealed class PairScene : FrameworkElementAutomationPeer
    {
        public PairScene(FrameworkElement scene) : base(scene) { }
        protected override AutomationControlType GetAutomationControlTypeCore() => AutomationControlType.Image;
        protected override string GetClassNameCore() => "SceneHumalis";
        protected override bool IsControlElementCore() => true;
        protected override List<AutomationPeer>? GetChildrenCore() => null;
    }
    private readonly double largeur, hauteur;
    private readonly bool ciel, capturer;
    private readonly Func<string>? fond;
    private readonly Func<Dictionary<string, Materiau3dJeu>> materiaux;
    private readonly Func<List<Forme3dJeu>> formes;
    private readonly Image image = new() { Stretch = Stretch.Fill };
    private readonly Stopwatch horloge = Stopwatch.StartNew();
    private WriteableBitmap? bitmap;
    private ID3D11Device? appareil;
    private ID3D11DeviceContext? ctx;
    private ID3D11Texture2D? cible, copie, profondeur, ombreTex, ombreVideTex;
    private ID3D11RenderTargetView? vueCible;
    private ID3D11DepthStencilView? vueProfondeur;
    private ID3D11DepthStencilView[]? vuesOmbre;
    private ID3D11ShaderResourceView? ombreSrv, ombreVideSrv, cubeVideSrv;
    private ID3D11VertexShader? vs, vsPeau, vsInstances, vsCiel, vsOmbre, vsOmbrePeau, vsOmbreInstances;
    private ID3D11PixelShader? ps, psCiel, psCopie;
    /// <summary>Les vues de dessus : leur recopie, leurs textures par rang (couleur, profondeur), leur rythme.</summary>
    private ID3D11VertexShader? vsCopie;
    private readonly Dictionary<int, (ID3D11Texture2D Tex, ID3D11RenderTargetView Rtv, ID3D11ShaderResourceView Srv, ID3D11Texture2D Prof, ID3D11DepthStencilView Dsv, int L, int H, bool Pret)> vuesDessus = new();
    private readonly RythmeVueDessusHumalis rythmeDessus = new RythmeVueDessusHumalis();
    private double? derniereImageDessus;
    private ID3D11InputLayout? disposition, dispositionPeau, dispositionInstances;
    private ID3D11Buffer? cbObjet, cbLumieres, cbCiel, cbOs;
    private ID3D11Buffer? cbStudio; // @studio
    private ID3D11SamplerState? echantillon, echantillonOmbre;
    private ID3D11RasterizerState? raster, rasterOmbre, rasterTerrain, rasterOmbreTerrain, rasterDecoupe, rasterTerrainDecoupe;
    /// <summary>L'identifiant de la scène : il retrouve les cases de ses vues de dessus (CasesVueDessusHumalis).</summary>
    private readonly string idScene;
    private ID3D11DepthStencilState? avecProfondeur, sansProfondeur;
    private ID3D11ShaderResourceView? blanc, normaleNeutre;
    // La matière (palier R1) : ses nuanceurs ne sont compilés qu'au premier matériau qui en a besoin.
    private string profilNuanceurs = "5_0";
    private bool matiereEssayee;
    private ID3D11VertexShader? vsMatiere, vsMatierePeau, vsMatiereInstances, vsOmbreDecoupe, vsOmbreDecoupePeau, vsOmbreDecoupeInstances;
    private ID3D11PixelShader? psMatiere, psOmbreDecoupe;
    // @fines:debut
    // Les matières fines (palier R4) : le nuanceur « matière » choisi pour la scène, dans sa variante « fines ».
    private string? sourcePsMatiere;
    private ID3D11PixelShader? psMatiereFine;
    private ID3D11Buffer? cbMatiereFine;
    // La réfraction (palier R4c) : la copie de la scène opaque que lisent les verres.
    private ID3D11Texture2D? copieRefraction;
    private ID3D11ShaderResourceView? vueFondRefraction;
    // @fines:fin
    private ID3D11InputLayout? dispositionMatiere, dispositionMatierePeau, dispositionMatiereInstances;
    private ID3D11Buffer? cbMatiere;
    private ID3D11BlendState? melange;
    /// <summary>Les transparents testent la profondeur sans l'écrire, et éliminent le dos ou la face selon le passage.</summary>
    private ID3D11DepthStencilState? profondeurLecture;
    private ID3D11RasterizerState? rasterSansDos, rasterSansFace, rasterSansDosDecoupe, rasterSansFaceDecoupe;
    private readonly Dictionary<string, (ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer I, int Nombre)> tampons = new();
    private readonly Dictionary<string, (ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer J, ID3D11Buffer W, ID3D11Buffer I, int Nombre)> tamponsPeau = new();
    private readonly Dictionary<string, Modele3dHumalis.EtatAnimModele> anims = new();
    private readonly Dictionary<string, bool> lods = new();
    private sealed class TamponGpuInstancesD3d
    {
        public ID3D11Buffer? Buffer;
        public int Cap;
        public int Nb;
        public bool Statique = true;
        public float[] Copie = Array.Empty<float>();
        public void Liberer() { Buffer?.Dispose(); Buffer = null; Cap = 0; Nb = 0; }
    }
    private sealed class LotInstancesD3d
    {
        public int Cap;
        public int NbSource;
        public bool InitFait;
        public bool Statique = true;
        public float[] Champs = Array.Empty<float>();
        public float[] Matrices = Array.Empty<float>();
        public byte[] EtatLod = Array.Empty<byte>();
        public float[] BufP = Array.Empty<float>();
        public float[] BufL = Array.Empty<float>();
        public float[] BufOP = Array.Empty<float>();
        public float[] BufOL = Array.Empty<float>();
        public readonly double[] Oeil = new double[3];
        public readonly float[] Vp = new float[16];
        public double Portee = -1;
        public double Seuil = -1;
        public double POmb = -1;
        public readonly TamponGpuInstancesD3d GpuP = new();
        public readonly TamponGpuInstancesD3d GpuL = new();
        public readonly TamponGpuInstancesD3d GpuOP = new();
        public readonly TamponGpuInstancesD3d GpuOL = new();
        public void Liberer() { GpuP.Liberer(); GpuL.Liberer(); GpuOP.Liberer(); GpuOL.Liberer(); }
    }
    private readonly Dictionary<string, LotInstancesD3d> lotsInstances = new();
    private readonly float[] tamponOs = new float[${entierCs(OS_MAX)} * 16];
    private int dernierPasAnim = -1;
    private readonly Dictionary<string, Modele3dHumalis?> modeles = new();
    private readonly Dictionary<string, Terrain3dHumalis?> terrains = new();
    // Niveau 5E : chargement asynchrone (Task.Run), file de transferts D3D11 et libération sans fuite.
    private readonly ConcurrentDictionary<string, Hscene3dHumalis> morceauxPrets = new();
    private readonly ConcurrentDictionary<string, Modele3dHumalis> modelesPrets = new();
    private readonly ConcurrentDictionary<string, Terrain3dHumalis> terrainsPrets = new();
    private readonly ConcurrentDictionary<string, byte> chargementsEnCours = new();
    private readonly Dictionary<string, int> zonesEtat = new();
    private sealed record TacheEnvoiD3d(string Zone, int Octets, Action Executer);
    private readonly ConcurrentQueue<TacheEnvoiD3d> fileEnvoisGpu = new();
    private readonly Dictionary<string, HashSet<string>> ressourcesParZone = new();
    private readonly Dictionary<string, int> refsTampons = new();
    private readonly Dictionary<string, int> refsTamponsPeau = new();
    private readonly Dictionary<string, int> refsTextures = new();
    private readonly Dictionary<string, int> refsLots = new();
    private readonly Dictionary<string, int> refsTuiles = new();
    private readonly Dictionary<string, int> refsModeles = new();
    private readonly Dictionary<string, int> refsTerrains = new();
    private readonly Dictionary<string, int> refsMorceaux = new();
    private sealed record TuileGpu(double Cx, double Cy, double Cz, double Rayon, List<(ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer I, int Nombre, int NbSurface)> Niveaux);
    private readonly Dictionary<string, List<TuileGpu>> tuilesTerrains = new();
    private List<Forme3dJeu> dernieresFormes = new();
    private readonly Dictionary<string, ID3D11ShaderResourceView?> textures = new();
    private readonly Dictionary<string, long> taillesTextures = new(); // @mesures
    private long texturesOctets; // @mesures
    private readonly bool mesurer; // @mesures
    // @realiste:debut
    /// <summary>Le rendu réaliste (palier R2) : ses réglages, et la chaîne d'image, faite avec la carte graphique.</summary>
    private readonly ReglagesRealisteHumalis? realiste;
    private ChaineRealisteHumalis? chaine;
    // @realiste:fin
    /// <summary>La lumière indirecte (palier R3) : la ressource .hlum, et les sondes, faites avec la carte graphique.</summary> // @indirecte
    public string? Indirecte { get; init; } // @indirecte
    private SondesHumalis? sondes; // @indirecte
    public bool SuitSoleil { get; init; } // @suitsoleil
    public Sequence3dHumalis? Sequence { get; init; } // @sequence
    // @vent:debut
    /// <summary>Le vent (palier R4d, phrase 72) : direction x, z et force. Les modèles « avec feuillage » plient, leurs ombres
    /// aussi (C18), et les vagues le suivent (C16). Les nuanceurs de sommets « vent » sont tirés du HLSL de la scène ou de la
    /// matière au premier modèle qui en a besoin ; ceux des pixels ne changent pas.</summary>
    public float[]? Vent { get; init; }
    private float tempsVent;
    private string? sourceVsBase, sourceVsMatiere;
    private readonly Dictionary<string, ID3D11VertexShader?> vsVent = new();
    private ID3D11Buffer? cbVent;
    private readonly Dictionary<string, (ID3D11Buffer Tampon, ID3D11ShaderResourceView Vue)> plieVues = new();
    private readonly Dictionary<bool, (ID3D11VertexShader Vs, ID3D11PixelShader Ps, ID3D11InputLayout Disposition)> nuanceursEauVent = new(); // @eau
    // @vent:fin
    // @eau:debut
    private readonly Dictionary<bool, (ID3D11VertexShader Vs, ID3D11PixelShader Ps, ID3D11InputLayout Disposition)> nuanceursEau = new();
    private ID3D11Buffer? sommetsEau, indicesEau, cbEau;
    private int nombreIndicesEau;
    private ID3D11Texture2D? copieCouleurEau, copieProfondeurEau;
    private ID3D11ShaderResourceView? vueCopieCouleurEau, vueCopieProfondeurEau;
    // @eau:fin
    // @rayons:debut
    private readonly Dictionary<bool, (ID3D11VertexShader Vs, ID3D11PixelShader Ps, ID3D11PixelShader Compo)> nuanceursRayons = new();
    private ID3D11Texture2D? texRayons, profRayons;
    private ID3D11RenderTargetView? rtvRayons;
    private ID3D11ShaderResourceView? srvRayons, srvProfRayons;
    private ID3D11Buffer? cbRayons;
    private ID3D11BlendState? additifRayons;
    // @rayons:fin
    // @reflets:debut
    /// <summary>Les lieux de reflets (palier R3) : la scène en a ; leurs cartes cube, capturées depuis leur centre.</summary>
    public bool Lieux { get; init; }
    private readonly Dictionary<string, (ID3D11Texture2D Tex, ID3D11ShaderResourceView Srv, ID3D11RenderTargetView[] Rtvs, int Pas, double Heure)> cartesLieux = new();
    private ID3D11Texture2D? profondeurLieux;
    private ID3D11DepthStencilView? dsvLieux;
    private ID3D11Buffer? cbLieux;
    private List<(float[] C, float[] D, ID3D11ShaderResourceView Srv)> lieuxActifs = new();
    // @reflets:fin
    private readonly Dictionary<string, (ID3D11ShaderResourceView Fond, ID3D11ShaderResourceView Reflets, float[] Horizon, float[] Ambiante)?> ciels = new();
    private readonly Dictionary<string, Dessin3dHumalis?> dessins = new();
    private int pas;
    // @r3mesures:debut
    /// <summary>Palier R3 : le coût de l'eau, des rayons, de la lumière qui suit le soleil et de la capture d'un lieu de reflets.</summary>
    private readonly Dictionary<string, double> dureesR3 = new();
    private int imagesR3;
    private ID3D11Query? requeteR3;
    private double AttendreR3()
    {
        requeteR3 ??= appareil!.CreateQuery(new QueryDescription(QueryType.Event, QueryFlags.None));
        ctx!.End(requeteR3);
        ctx.Flush();
        while (ctx.GetData(requeteR3, IntPtr.Zero, 0, AsyncGetDataFlags.None).Code == 1) { }
        return horloge.Elapsed.TotalMilliseconds;
    }
    private void NoterR3(string cle, double debut, bool lisser = true)
    {
        var ms = AttendreR3() - debut;
        dureesR3[cle] = lisser && dureesR3.TryGetValue(cle, out var v) ? v * 0.7 + ms * 0.3 : ms;
    }
    /// <summary>« R3 · eau 0,6 · rayons 0,8 · indirecte 0,4 ms · capture 3,2 ms » (dessinés pendant la scène, d'où leur ligne).</summary>
    private string TexteR3()
    {
        var fr = System.Globalization.CultureInfo.GetCultureInfo("fr-FR");
        string D1(double v) => v.ToString("0.0", fr);
        var morceaux = new List<string>();
        foreach (var cle in new[] { "eau", "rayons", "indirecte" })
            if (dureesR3.TryGetValue(cle, out var v)) morceaux.Add($"{cle} {D1(v)}");
        var capture = dureesR3.TryGetValue("capture", out var vc) ? $"capture {D1(vc)} ms" : "";
        if (morceaux.Count == 0 && capture.Length == 0) return "";
        var lignes = new List<string> { "R3" };
        if (morceaux.Count > 0) lignes.Add(string.Join(" · ", morceaux) + " ms");
        if (capture.Length > 0) lignes.Add(capture);
        return string.Join(" · ", lignes);
    }
    // @r3mesures:fin
    private double dernier = -1, reste;
    private double[]? oeil, voulu;
    internal (double[] Oeil, double[] Cible)? Camera;
    private float[] vueProjection = M3.Identite;
    private readonly Dictionary<int, Point> poses = new();
    private Point? avant;
    private bool capturee, enPanne;

    /// <summary>La physique (niveau 4) : le monde de la scène, créé quand elle s'ouvre, et sa gravité.</summary>
    private readonly Func<MondePhysique3d>? physique;
    private readonly Func<double>? gravite;
    private MondePhysique3d? monde;

    public Scene3dHumalis(string id, double largeur, double hauteur, Func<string> description, Func<string>? fond, bool ciel, bool capturer, Func<Dictionary<string, Materiau3dJeu>> materiaux, Func<List<Forme3dJeu>> formes, Func<MondePhysique3d>? physique = null, Func<double>? gravite = null, bool mesurer = false) // @!realiste
    public Scene3dHumalis(string id, double largeur, double hauteur, Func<string> description, Func<string>? fond, bool ciel, bool capturer, Func<Dictionary<string, Materiau3dJeu>> materiaux, Func<List<Forme3dJeu>> formes, Func<MondePhysique3d>? physique = null, Func<double>? gravite = null, bool mesurer = false, ReglagesRealisteHumalis? realiste = null) // @realiste
    {
        this.mesurer = mesurer; // @mesures
        this.realiste = realiste; // @realiste
        this.physique = physique;
        this.gravite = gravite;
        idScene = id;
        this.largeur = largeur;
        this.hauteur = hauteur;
        this.fond = fond;
        this.ciel = ciel;
        this.capturer = capturer;
        this.materiaux = materiaux;
        this.formes = formes;
        AddVisualChild(image);
        AutomationProperties.SetAutomationId(this, id);
        _ = new Effet(() => AutomationProperties.SetName(this, description()));
        ClipToBounds = true;
        Focusable = true;
        EventHandler tour = (_, _) => Dessiner();
        Loaded += (_, _) =>
        {
            Camera3dHumalis.Scenes.Add(this);
            JeuHumalis.Ecouteur = Ecouter;
            monde ??= this.physique?.Invoke();
            CompositionTarget.Rendering += tour;
            fenetre = Window.GetWindow(this);
            fenetre?.AddHandler(UIElement.PreviewKeyDownEvent, new KeyEventHandler(Echap), true);
        };
        Unloaded += (_, _) =>
        {
            Camera3dHumalis.SonFin?.Invoke(this);
            Camera3dHumalis.Scenes.Remove(this);
            CompositionTarget.Rendering -= tour;
            fenetre?.RemoveHandler(UIElement.PreviewKeyDownEvent, new KeyEventHandler(Echap));
            fenetre = null;
            monde?.Fermer();
            monde = null;
            Liberer();
        };
        // La souris et les doigts : le toucher d'une fiche ; un clic capture la souris (Échap la libère).
        MouseLeftButtonDown += (_, e) =>
        {
            Focus();
            poses[-1] = Ecran(e.GetPosition(this));
            avant = e.GetPosition(this);
            CaptureMouse();
            if (this.capturer && !capturee) { capturee = true; Cursor = Cursors.None; }
        };
        MouseMove += (_, e) =>
        {
            var p = e.GetPosition(this);
            if (avant is Point a && (capturee || e.LeftButton == MouseButtonState.Pressed)) { JeuHumalis.SourisCumul.X += p.X - a.X; JeuHumalis.SourisCumul.Y += p.Y - a.Y; }
            avant = p;
            if (poses.ContainsKey(-1)) poses[-1] = Ecran(p);
        };
        MouseLeftButtonUp += (_, _) => { poses.Remove(-1); if (!capturee) ReleaseMouseCapture(); };
        // Échap s'écoute sur la fenêtre (la scène n'a pas le clavier) ; si Windows reprend la souris (Alt+Tab), elle est libérée aussi.
        LostMouseCapture += (_, _) => { if (capturee) { capturee = false; Cursor = null; } };
        TouchDown += (_, e) => { poses[e.TouchDevice.Id] = Ecran(e.GetTouchPoint(this).Position); e.Handled = true; };
        TouchMove += (_, e) => { poses[e.TouchDevice.Id] = Ecran(e.GetTouchPoint(this).Position); e.Handled = true; };
        TouchUp += (_, e) => { poses.Remove(e.TouchDevice.Id); e.Handled = true; };
    }

    private Window? fenetre;

    private void Echap(object? expediteur, KeyEventArgs e)
    {
        if (e.Key != Key.Escape || !capturee) return;
        capturee = false;
        Cursor = null;
        ReleaseMouseCapture();
        e.Handled = true;
    }

    private Point Ecran(Point p) => new(p.X * largeur / Math.Max(1, ActualWidth), p.Y * hauteur / Math.Max(1, ActualHeight));

    protected override int VisualChildrenCount => 1;
    protected override Visual GetVisualChild(int index) => image;
    protected override Size MeasureOverride(Size disponible)
    {
        var l = double.IsInfinity(disponible.Width) ? largeur : disponible.Width;
        image.Measure(new Size(l, l * hauteur / largeur));
        return new Size(l, l * hauteur / largeur);
    }
    protected override Size ArrangeOverride(Size finale)
    {
        var taille = new Size(finale.Width, finale.Width * hauteur / largeur);
        image.Arrange(new Rect(taille));
        return taille;
    }

    private void Preparer(int l, int h)
    {
        if (appareil is null)
        {
            // Une carte graphique, sinon WARP (le moteur de Direct3D sur le processeur, par exemple dans une machine virtuelle).
            var niveaux = new[] { FeatureLevel.Level_11_0, FeatureLevel.Level_10_1, FeatureLevel.Level_10_0 };
            if (D3D11.D3D11CreateDevice(null, DriverType.Hardware, DeviceCreationFlags.BgraSupport, niveaux, out appareil, out ctx).Failure)
                D3D11.D3D11CreateDevice(null, DriverType.Warp, DeviceCreationFlags.BgraSupport, niveaux, out appareil, out ctx).CheckError();
            var source = ${JSON.stringify(HLSL)}; // @!realiste
            var source = realiste is not null ? ${JSON.stringify(HLSL_HD)} : ${JSON.stringify(HLSL)}; // @realiste
            // Le profil des nuanceurs suit la carte : 5_0 sur une carte Direct3D 11 (et sur WARP), 4_1 ou 4_0 sur une
            // carte plus ancienne (les ombres en cascades, un tableau de textures comparé, demandent au moins 4_1).
            var profil = appareil!.FeatureLevel >= FeatureLevel.Level_11_0 ? "5_0" : appareil.FeatureLevel >= FeatureLevel.Level_10_1 ? "4_1" : "4_0";
            profilNuanceurs = profil;
            sourceVsBase = source; // @vent
            var codeVs = Compiler.Compile(source, "sommetsHumalis", "humalis", "vs_" + profil);
            var codeVsPeau = Compiler.Compile(source, "sommetsPeauHumalis", "humalis", "vs_" + profil);
            var codeVsInstances = Compiler.Compile(source, "sommetsInstancesHumalis", "humalis", "vs_" + profil);
            vs = appareil!.CreateVertexShader(codeVs.Span);
            vsPeau = appareil.CreateVertexShader(codeVsPeau.Span);
            vsInstances = appareil.CreateVertexShader(codeVsInstances.Span);
            ps = appareil.CreatePixelShader(Compiler.Compile(source, "pixelsHumalis", "humalis", "ps_" + profil).Span);
            // @indirecte:debut
            // La lumière indirecte (palier R3) : les sondes dans quatre textures 3D, et le nuanceur de pixels qui les lit.
            if (Indirecte is string nomSondes && Medias.Adresse(nomSondes) is Uri adresseSondes)
            {
                try
                {
                    sondes = SondesHumalis.Lire(File.ReadAllBytes(adresseSondes.LocalPath), appareil, ctx!); // @!suitsoleil
                    sondes = SondesHumalis.Lire(File.ReadAllBytes(adresseSondes.LocalPath), appareil, ctx!, SuitSoleil); // @suitsoleil
                    var sourceInd = ${JSON.stringify(versIndirecte(HLSL, 'hlsl'))}; // @!realiste
                    var sourceInd = realiste is not null ? ${JSON.stringify(versIndirecte(HLSL_HD, 'hlsl'))} : ${JSON.stringify(versIndirecte(HLSL, 'hlsl'))}; // @realiste
                    if (sondes is not null) { ps.Dispose(); ps = appareil.CreatePixelShader(Compiler.Compile(sourceInd, "pixelsHumalis", "humalis", "ps_" + profil).Span); }
                }
                catch (Exception e)
                {
                    sondes = null;
                    System.Diagnostics.Debug.WriteLine("Humalis : la lumière indirecte ne se charge pas : " + e.Message);
                }
            }
            // @indirecte:fin
            // @reflets:debut
            if (Lieux)
            {
                var sourceRefl = ${JSON.stringify(versReflets(HLSL, 'hlsl'))}; // @!indirecte // @!realiste
                var sourceRefl = realiste is not null ? ${JSON.stringify(versReflets(HLSL_HD, 'hlsl'))} : ${JSON.stringify(versReflets(HLSL, 'hlsl'))}; // @!indirecte // @realiste
                var sourceRefl = sondes is not null ? ${JSON.stringify(versReflets(versIndirecte(HLSL, 'hlsl'), 'hlsl'))} : ${JSON.stringify(versReflets(HLSL, 'hlsl'))}; // @indirecte // @!realiste
                var sourceRefl = sondes is not null ? (realiste is not null ? ${JSON.stringify(versReflets(versIndirecte(HLSL_HD, 'hlsl'), 'hlsl'))} : ${JSON.stringify(versReflets(versIndirecte(HLSL, 'hlsl'), 'hlsl'))}) : (realiste is not null ? ${JSON.stringify(versReflets(HLSL_HD, 'hlsl'))} : ${JSON.stringify(versReflets(HLSL, 'hlsl'))}); // @indirecte // @realiste
                // Avec le rendu réaliste (Windows est un ordinateur) : les reflets à l'écran, choix C4.
                if (realiste is not null) sourceRefl = ${JSON.stringify(versEcran(versReflets(HLSL_HD, 'hlsl'), 'hlsl'))}; // @!indirecte // @realiste
                if (realiste is not null) sourceRefl = sondes is not null ? ${JSON.stringify(versEcran(versReflets(versIndirecte(HLSL_HD, 'hlsl'), 'hlsl'), 'hlsl'))} : ${JSON.stringify(versEcran(versReflets(HLSL_HD, 'hlsl'), 'hlsl'))}; // @indirecte // @realiste
                ecranLieux = realiste is not null; // @realiste
                ps.Dispose();
                ps = appareil.CreatePixelShader(Compiler.Compile(sourceRefl, "pixelsHumalis", "humalis", "ps_" + profil).Span);
                cbLieux = appareil.CreateBuffer(new BufferDescription(16 * 4, BindFlags.ConstantBuffer));
            }
            // @reflets:fin
            vsCiel = appareil.CreateVertexShader(Compiler.Compile(source, "cielSommets", "humalis", "vs_" + profil).Span);
            psCiel = appareil.CreatePixelShader(Compiler.Compile(source, "cielPixels", "humalis", "ps_" + profil).Span);
            vsCopie = appareil.CreateVertexShader(Compiler.Compile(source, "copieSommets", "humalis", "vs_" + profil).Span);
            psCopie = appareil.CreatePixelShader(Compiler.Compile(source, "copiePixels", "humalis", "ps_" + profil).Span); // @!realiste
            psCopie = appareil.CreatePixelShader(Compiler.Compile(source, realiste is not null ? "copiePixelsHd" : "copiePixels", "humalis", "ps_" + profil).Span); // @realiste
            vsOmbre = appareil.CreateVertexShader(Compiler.Compile(source, "ombreSommets", "humalis", "vs_" + profil).Span);
            vsOmbrePeau = appareil.CreateVertexShader(Compiler.Compile(source, "ombreSommetsPeau", "humalis", "vs_" + profil).Span);
            vsOmbreInstances = appareil.CreateVertexShader(Compiler.Compile(source, "ombreSommetsInstances", "humalis", "vs_" + profil).Span);
            disposition = appareil.CreateInputLayout(new[]
            {
                new InputElementDescription("POSITION", 0, Format.R32G32B32_Float, 0, 0),
                new InputElementDescription("NORMAL", 0, Format.R32G32B32_Float, 0, 1),
                new InputElementDescription("TEXCOORD", 0, Format.R32G32_Float, 0, 2),
            }, codeVs.Span);
            dispositionPeau = appareil.CreateInputLayout(new[]
            {
                new InputElementDescription("POSITION", 0, Format.R32G32B32_Float, 0, 0),
                new InputElementDescription("NORMAL", 0, Format.R32G32B32_Float, 0, 1),
                new InputElementDescription("TEXCOORD", 0, Format.R32G32_Float, 0, 2),
                new InputElementDescription("BLENDINDICES", 0, Format.R32G32B32A32_Float, 0, 3),
                new InputElementDescription("BLENDWEIGHT", 0, Format.R32G32B32A32_Float, 0, 4),
            }, codeVsPeau.Span);
            dispositionInstances = appareil.CreateInputLayout(new[]
            {
                new InputElementDescription("POSITION", 0, Format.R32G32B32_Float, 0, 0),
                new InputElementDescription("NORMAL", 0, Format.R32G32B32_Float, 0, 1),
                new InputElementDescription("TEXCOORD", 0, Format.R32G32_Float, 0, 2),
                new InputElementDescription("TEXCOORD", 1, Format.R32G32B32A32_Float, 0, 3, InputClassification.PerInstanceData, 1),
                new InputElementDescription("TEXCOORD", 2, Format.R32G32B32A32_Float, 16, 3, InputClassification.PerInstanceData, 1),
                new InputElementDescription("TEXCOORD", 3, Format.R32G32B32A32_Float, 32, 3, InputClassification.PerInstanceData, 1),
                new InputElementDescription("TEXCOORD", 4, Format.R32G32B32A32_Float, 48, 3, InputClassification.PerInstanceData, 1),
            }, codeVsInstances.Span);
            cbObjet = appareil.CreateBuffer(new BufferDescription(3 * 64, BindFlags.ConstantBuffer));
            cbLumieres = appareil.CreateBuffer(new BufferDescription((13 + 2 * ${entierCs(LUMIERES_MAX)} + 4 * ${entierCs(CASCADES_OMBRES)}) * 16, BindFlags.ConstantBuffer));
            cbStudio = appareil.CreateBuffer(new BufferDescription((1 + 5 * ${entierCs(LUMIERES_STUDIO_MAX)}) * 16, BindFlags.ConstantBuffer)); // @studio
            cbCiel = appareil.CreateBuffer(new BufferDescription(7 * 16, BindFlags.ConstantBuffer));
            cbOs = appareil.CreateBuffer(new BufferDescription(${entierCs(OS_MAX)} * 64, BindFlags.ConstantBuffer));
            echantillon = appareil.CreateSamplerState(new SamplerDescription(Filter.Anisotropic, TextureAddressMode.Wrap, TextureAddressMode.Wrap, TextureAddressMode.Wrap, 0, 8));
            echantillonOmbre = appareil.CreateSamplerState(new SamplerDescription(Filter.ComparisonMinMagLinearMipPoint, TextureAddressMode.Clamp, TextureAddressMode.Clamp, TextureAddressMode.Clamp, 0, 1, ComparisonFunction.LessEqual));
            raster = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.None, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true });
            rasterOmbre = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.None, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, DepthBias = 2, SlopeScaledDepthBias = 4f });
            rasterTerrain = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.Back, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true });
            rasterOmbreTerrain = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.Back, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, DepthBias = 2, SlopeScaledDepthBias = 4f });
            // La vue de dessus (I3) : les mêmes, découpés au rectangle de sa case.
            rasterDecoupe = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.None, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, ScissorEnable = true });
            rasterTerrainDecoupe = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.Back, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, ScissorEnable = true });
            avecProfondeur = appareil.CreateDepthStencilState(new DepthStencilDescription(true, DepthWriteMask.All, ComparisonFunction.Less));
            sansProfondeur = appareil.CreateDepthStencilState(new DepthStencilDescription(false, DepthWriteMask.Zero, ComparisonFunction.Always));
            blanc = Texture(new byte[] { 255, 255, 255, 255 }, 1, 1, genererMips: false);
            // Normale neutre (0.5, 0.5, 1.0) en ordre BGRA : B=255, G=128, R=128, A=255.
            normaleNeutre = Texture(new byte[] { 255, 128, 128, 255 }, 1, 1, genererMips: false);
            ombreVideTex = appareil.CreateTexture2D(new Texture2DDescription(Format.R32_Typeless, 1, 1, ${CASCADES_OMBRES}, 1, BindFlags.ShaderResource | BindFlags.DepthStencil));
            ombreVideSrv = appareil.CreateShaderResourceView(ombreVideTex, new ShaderResourceViewDescription(ombreVideTex, ShaderResourceViewDimension.Texture2DArray, Format.R32_Float, 0, 1, 0, ${CASCADES_OMBRES}));
            cubeVideSrv = CreerCube(new[] { new byte[6 * 4] }, 1);
            if (realiste is not null) chaine = new ChaineRealisteHumalis(appareil, ctx!, profil, realiste); // @realiste
            if (ecranLieux) chaine?.ActiverEcran(); // @reflets // @realiste
            foreach (var (nom, g) in new[] { ("cube", Geometries.Cube()), ("sphere", Geometries.Sphere()), ("plan", Geometries.Plan()) }) tampons[nom] = Tampon(g.P, g.N, g.U, g.I, false);
        }
        if (cible is not null && cible.Description.Width == l && cible.Description.Height == h) return;
        vueCible?.Dispose(); vueProfondeur?.Dispose(); cible?.Dispose(); copie?.Dispose(); profondeur?.Dispose();
        cible = appareil!.CreateTexture2D(new Texture2DDescription(Format.B8G8R8A8_UNorm, (uint)l, (uint)h, 1, 1, BindFlags.RenderTarget));
        copie = appareil.CreateTexture2D(new Texture2DDescription(Format.B8G8R8A8_UNorm, (uint)l, (uint)h, 1, 1, BindFlags.None, ResourceUsage.Staging, CpuAccessFlags.Read));
        profondeur = appareil.CreateTexture2D(new Texture2DDescription(Format.D32_Float, (uint)l, (uint)h, 1, 1, BindFlags.DepthStencil));
        vueCible = appareil.CreateRenderTargetView(cible);
        vueProfondeur = appareil.CreateDepthStencilView(profondeur);
        bitmap = new WriteableBitmap(l, h, 96, 96, PixelFormats.Pbgra32, null);
        image.Source = bitmap;
    }

    private ID3D11ShaderResourceView Texture(byte[] pixels, int l, int h, Format fmt = Format.B8G8R8A8_UNorm, int pitch = 0, bool genererMips = true)
    {
        var poignee = GCHandle.Alloc(pixels, GCHandleType.Pinned);
        try
        {
            var ligne = pitch > 0 ? (uint)pitch : (uint)(l * 4);
            if (genererMips && (l > 1 || h > 1) && (fmt == Format.B8G8R8A8_UNorm || fmt == Format.R8G8B8A8_UNorm))
            {
                using var t = appareil!.CreateTexture2D(new Texture2DDescription(fmt, (uint)l, (uint)h, 1, 0, BindFlags.ShaderResource | BindFlags.RenderTarget, ResourceUsage.Default, CpuAccessFlags.None, 1, 0, ResourceOptionFlags.GenerateMips));
                ctx!.UpdateSubresource(t, 0, null, poignee.AddrOfPinnedObject(), ligne, 0);
                var srv = appareil.CreateShaderResourceView(t);
                ctx.GenerateMips(srv);
                return srv;
            }
            using var t1 = appareil!.CreateTexture2D(new Texture2DDescription(fmt, (uint)l, (uint)h, 1, 1, BindFlags.ShaderResource), new[] { new SubresourceData(poignee.AddrOfPinnedObject(), ligne) });
            return appareil.CreateShaderResourceView(t1);
        }
        finally { poignee.Free(); }
    }

    private ID3D11ShaderResourceView TextureNiveaux(byte[] donnees, int l, int h, Format fmt, (int W, int H, int Off, int Len)[] niveaux, bool compresse)
    {
        var poignee = GCHandle.Alloc(donnees, GCHandleType.Pinned);
        try
        {
            var basePtr = poignee.AddrOfPinnedObject();
            var sous = new SubresourceData[niveaux.Length];
            for (var mip = 0; mip < niveaux.Length; mip++)
            {
                var niv = niveaux[mip];
                var lw = Math.Max(1, niv.W);
                var ligne = (uint)(compresse ? ((lw + 3) / 4) * 16 : lw * 4);
                sous[mip] = new SubresourceData(basePtr + niv.Off, ligne);
            }
            using var t = appareil!.CreateTexture2D(new Texture2DDescription(fmt, (uint)l, (uint)h, 1, (uint)niveaux.Length, BindFlags.ShaderResource), sous);
            return appareil.CreateShaderResourceView(t);
        }
        finally { poignee.Free(); }
    }

    private static bool EstKtx2(byte[] b)
    {
        if (b.Length < 104) return false;
        ReadOnlySpan<byte> sig = stackalloc byte[] { 0xAB, 0x4B, 0x54, 0x58, 0x20, 0x32, 0x30, 0xBB, 0x0D, 0x0A, 0x1A, 0x0A };
        for (var i = 0; i < sig.Length; i++) if (b[i] != sig[i]) return false;
        return true;
    }

    private ID3D11ShaderResourceView? ChargerKtx2(byte[] b)
    {
        if (!EstKtx2(b)) return null;
        // Une texture de 8192 × 8192 (256 Mio) passe, avec ses niveaux ; 16384 est la limite de Direct3D 11.
        const long MaxOctetsTexture = 512L * 1024 * 1024;
        var vkFormat = BitConverter.ToUInt32(b, 12);
        var lu = BitConverter.ToUInt32(b, 20);
        var hu = BitConverter.ToUInt32(b, 24);
        if (lu == 0 || hu == 0 || lu > 16384 || hu > 16384) return null;
        int l = (int)lu, h = (int)hu;
        long attenduRgba = (long)l * h * 4L;
        var supercomp = BitConverter.ToUInt32(b, 44);
        var nivOff64 = BitConverter.ToUInt64(b, 80);
        var nivLen64 = BitConverter.ToUInt64(b, 88);
        if ((vkFormat == 37 || vkFormat == 43) && attenduRgba <= MaxOctetsTexture && nivOff64 <= (ulong)b.Length && nivLen64 <= (ulong)b.Length - nivOff64 && nivLen64 <= (ulong)MaxOctetsTexture)
        {
            int nivOff = (int)nivOff64, nivLen = (int)nivLen64;
            byte[] rgba;
            if (supercomp == 3)
            {
                using var entree = new MemoryStream(b, nivOff, nivLen);
                using var zlib = new System.IO.Compression.ZLibStream(entree, System.IO.Compression.CompressionMode.Decompress);
                using var sortie = new MemoryStream();
                var tampon = new byte[Math.Min(65536, (int)attenduRgba)];
                while (true)
                {
                    int n = zlib.Read(tampon, 0, tampon.Length);
                    if (n == 0) break;
                    sortie.Write(tampon, 0, (int)Math.Min(n, attenduRgba - sortie.Length));
                    // Le premier niveau suffit : le reste (d'autres faces, une bombe de décompression) n'est pas déplié.
                    if (sortie.Length == attenduRgba) break;
                }
                rgba = sortie.ToArray();
            }
            else
            {
                rgba = new byte[nivLen];
                Array.Copy(b, nivOff, rgba, 0, nivLen);
            }
            if (rgba.Length >= attenduRgba) return Texture(rgba, l, h, Format.R8G8B8A8_UNorm, l * 4, genererMips: true);
        }
        if (TranscodeurKtx2Humalis.Transcoder is { } trans)
        {
            // 2 = BC7 (Format.BC7_UNorm, 16 octets par bloc 4x4), 0 = RGBA8 repli.
            var res = trans(b, 2);
            if (res is var (tw, th, fmt, donnees, niveaux) && tw > 0 && th > 0 && tw <= 16384 && th <= 16384 && donnees.Length > 0 && donnees.Length <= MaxOctetsTexture)
            {
                var nivs = niveaux.Length > 0 ? niveaux : new[] { (tw, th, 0, donnees.Length) };
                if (fmt == 2) return TextureNiveaux(donnees, tw, th, Format.BC7_UNorm, nivs, compresse: true);
                if (nivs.Length > 1) return TextureNiveaux(donnees, tw, th, Format.R8G8B8A8_UNorm, nivs, compresse: false);
                return Texture(donnees, tw, th, Format.R8G8B8A8_UNorm, tw * 4, genererMips: true);
            }
        }
        return null;
    }

    private void AcquerirRessource(string zone, string genre, string cle)
    {
        var id = $"{genre}::{cle}";
        if (!ressourcesParZone.TryGetValue(zone, out var ens)) ressourcesParZone[zone] = ens = new HashSet<string>();
        if (!ens.Add(id)) return;
        var carte = genre switch
        {
            "tampon" => refsTampons,
            "tamponPeau" => refsTamponsPeau,
            "texture" => refsTextures,
            "lot" => refsLots,
            "tuile" => refsTuiles,
            "modele" => refsModeles,
            "terrain" => refsTerrains,
            _ => refsMorceaux,
        };
        carte[cle] = carte.TryGetValue(cle, out var n) ? n + 1 : 1;
    }

    /// <summary>Libère les tampons, textures, lots d'instances et caches exclusifs d'une zone déchargée (zéro fuite).</summary>
    public void LibererZone(string nomZone)
    {
        if (!ressourcesParZone.Remove(nomZone, out var ens)) return;
        foreach (var id in ens)
        {
            var sep = id.IndexOf("::", StringComparison.Ordinal);
            if (sep <= 0) continue;
            var genre = id[..sep];
            var cle = id[(sep + 2)..];
            var carte = genre switch
            {
                "tampon" => refsTampons,
                "tamponPeau" => refsTamponsPeau,
                "texture" => refsTextures,
                "lot" => refsLots,
                "tuile" => refsTuiles,
                "modele" => refsModeles,
                "terrain" => refsTerrains,
                _ => refsMorceaux,
            };
            var reste = (carte.TryGetValue(cle, out var n) ? n : 1) - 1;
            if (reste <= 0)
            {
                carte.Remove(cle);
                switch (genre)
                {
                    case "tampon":
                        if (tampons.Remove(cle, out var t)) { t.P.Dispose(); t.N.Dispose(); t.U.Dispose(); t.I.Dispose(); }
                        break;
                    case "tamponPeau":
                        if (tamponsPeau.Remove(cle, out var tp)) { tp.P.Dispose(); tp.N.Dispose(); tp.U.Dispose(); tp.J.Dispose(); tp.W.Dispose(); tp.I.Dispose(); }
                        break;
                    case "texture":
                        if (textures.Remove(cle, out var srv)) srv?.Dispose();
                        if (taillesTextures.Remove(cle, out var oTex)) texturesOctets = Math.Max(0, texturesOctets - oTex); // @mesures
                        break;
                    case "lot":
                        if (lotsInstances.Remove(cle, out var lot)) lot.Liberer();
                        break;
                    case "tuile":
                        if (tuilesTerrains.Remove(cle, out var lt))
                            foreach (var tuile in lt) foreach (var nv in tuile.Niveaux) { nv.P.Dispose(); nv.N.Dispose(); nv.U.Dispose(); nv.I.Dispose(); }
                        break;
                    case "modele":
                        modeles.Remove(cle); modelesPrets.TryRemove(cle, out _);
                        break;
                    case "terrain":
                        terrains.Remove(cle); terrainsPrets.TryRemove(cle, out _);
                        break;
                    case "morceau":
                        morceauxPrets.TryRemove(cle, out _);
                        break;
                }
            }
            else
            {
                carte[cle] = reste;
            }
        }
    }

    private void DrainerEnvoisGpu()
    {
        var debut = horloge.Elapsed.TotalMilliseconds;
        var traites = 0;
        var octets = 0;
        while (fileEnvoisGpu.TryPeek(out var tache))
        {
            if (traites > 0)
            {
                if (octets + tache.Octets > ${entierCs(BUDGET_ENVOI_GPU_OCTETS)}) break;
                if (horloge.Elapsed.TotalMilliseconds - debut >= ${doubleCs(BUDGET_ENVOI_GPU_MS)}) break;
            }
            if (!fileEnvoisGpu.TryDequeue(out var exec)) break;
            exec.Executer();
            traites++;
            octets += exec.Octets;
        }
    }

    private List<Forme3dJeu> EvaluerZones(List<Forme3dJeu> listeBrute)
    {
        // La carte navigable de la scène (niveau 5F) : chargée une fois (Humalis/Navigation3D.cs).
        foreach (var f in listeBrute) if (f.Genre == "nav" && f.Navigation is string carte) NavigationHumalis.Charger("", carte);
        var aZones = listeBrute.Any(f => f.Genre is "zone" or "morceau");
        if (!aZones)
        {
            monde?.ZonesNonChargees(Array.Empty<double>());
            return listeBrute;
        }
        var cam = listeBrute.LastOrDefault(f => f.Genre is "vue" or "suit");
        double[] ancre;
        if (cam is { Genre: "suit" } && Boite3d.De(cam.Suivi) is Boite3d bSuivi) ancre = bSuivi.C;
        else if (Camera is (double[] oCam, _)) ancre = oCam;
        else if (cam is { Genre: "vue" }) ancre = new[] { cam.X, cam.Y, cam.Z };
        else ancre = new[] { 0d, 2d, 8d };

        var actives = new List<Forme3dJeu>(listeBrute.Count);
        var spheresAttente = new List<double>();
        foreach (var f in listeBrute)
        {
            if (f.Genre is not ("zone" or "morceau"))
            {
                f.ProprietaireZone = "__global__";
                actives.Add(f);
                continue;
            }
            var nom = f.NomZone ?? "";
            // Un décor (6C) : toujours chargé, quelle que soit la distance ; tant qu'il se charge, il retient toute la scène.
            var rayon = f.Toujours ? ${doubleCs(RAYON_DECOR)} : Math.Max(0.001d, f.R);
            double dx = ancre[0] - f.X, dy = ancre[1] - f.Y, dz = ancre[2] - f.Z;
            var dist = f.Toujours ? 0.0 : Math.Sqrt(dx * dx + dy * dy + dz * dz);
            var seuilDech = rayon + rayon * ${doubleCs(MARGE_DECHARGEMENT_ZONE)};
            var etat = zonesEtat.TryGetValue(nom, out var eCour) ? eCour : 0;
            if (etat == 0)
            {
                if (dist <= rayon) etat = 1;
            }
            else if (dist > seuilDech)
            {
                etat = 0;
                LibererZone(nom);
                Camera3dHumalis.ZonesChargees[nom] = false;
                if (f.Navigation is not null) NavigationHumalis.Retirer(nom);
            }
            zonesEtat[nom] = etat;
            if (etat == 0)
            {
                spheresAttente.Add(f.X); spheresAttente.Add(f.Y); spheresAttente.Add(f.Z); spheresAttente.Add(rayon);
                continue;
            }
            List<Forme3dJeu> sousFormes;
            if (f.Genre == "morceau" && f.Morceau is string resMorceau)
            {
                AcquerirRessource(nom, "morceau", resMorceau);
                if (morceauxPrets.TryGetValue(resMorceau, out var morceauPret))
                {
                    sousFormes = morceauPret.Formes;
                }
                else
                {
                    if (chargementsEnCours.TryAdd($"morceau:{resMorceau}", 1))
                    {
                        var copieRes = resMorceau;
                        Task.Run(() =>
                        {
                            try
                            {
                                if (Medias.Adresse(copieRes) is Uri u)
                                {
                                    var lu = Hscene3dHumalis.Lire(File.ReadAllBytes(u.LocalPath));
                                    if (lu is not null) morceauxPrets[copieRes] = lu;
                                }
                            }
                            catch (Exception err) { Debug.WriteLine($"Humalis : le morceau « {copieRes} » ne se lit pas : {err.Message}"); }
                            finally { chargementsEnCours.TryRemove($"morceau:{copieRes}", out _); }
                        });
                    }
                    spheresAttente.Add(f.X); spheresAttente.Add(f.Y); spheresAttente.Add(f.Z); spheresAttente.Add(rayon);
                    continue;
                }
            }
            else
            {
                sousFormes = f.CorpsZone?.Invoke() ?? new List<Forme3dJeu>();
            }

            var toutPret = true;
            foreach (var sub in sousFormes)
            {
                if (sub.Genre is ("mod" or "veh" or "mods") && sub.Modele is string mNom)
                {
                    AcquerirRessource(nom, "modele", mNom);
                    if (!modeles.ContainsKey(mNom) && !modelesPrets.ContainsKey(mNom))
                    {
                        toutPret = false;
                        if (chargementsEnCours.TryAdd($"modele:{mNom}", 1))
                        {
                            var copieM = mNom;
                            Task.Run(() =>
                            {
                                try
                                {
                                    if (Medias.Adresse(copieM) is Uri u) modelesPrets[copieM] = new Modele3dHumalis(File.ReadAllBytes(u.LocalPath));
                                }
                                catch (Exception err) { Debug.WriteLine($"Humalis : le modèle « {copieM} » ne se lit pas : {err.Message}"); }
                                finally { chargementsEnCours.TryRemove($"modele:{copieM}", out _); }
                            });
                        }
                    }
                    if (sub.ModeleLointain is string mlNom)
                    {
                        AcquerirRessource(nom, "modele", mlNom);
                        if (!modeles.ContainsKey(mlNom) && !modelesPrets.ContainsKey(mlNom))
                        {
                            toutPret = false;
                            if (chargementsEnCours.TryAdd($"modele:{mlNom}", 1))
                            {
                                var copieMl = mlNom;
                                Task.Run(() =>
                                {
                                    try
                                    {
                                        if (Medias.Adresse(copieMl) is Uri u) modelesPrets[copieMl] = new Modele3dHumalis(File.ReadAllBytes(u.LocalPath));
                                    }
                                    catch (Exception err) { Debug.WriteLine($"Humalis : le modèle « {copieMl} » ne se lit pas : {err.Message}"); }
                                    finally { chargementsEnCours.TryRemove($"modele:{copieMl}", out _); }
                                });
                            }
                        }
                    }
                }
                else if (sub.Genre == "terrain" && sub.Terrain is string tNom)
                {
                    AcquerirRessource(nom, "terrain", tNom);
                    if (!terrains.ContainsKey(tNom) && !terrainsPrets.ContainsKey(tNom))
                    {
                        toutPret = false;
                        if (chargementsEnCours.TryAdd($"terrain:{tNom}", 1))
                        {
                            var copieT = tNom;
                            Task.Run(() =>
                            {
                                try
                                {
                                    if (Medias.Adresse(copieT) is Uri u && Terrain3dHumalis.Lire(File.ReadAllBytes(u.LocalPath)) is Terrain3dHumalis lu) terrainsPrets[copieT] = lu;
                                }
                                catch (Exception err) { Debug.WriteLine($"Humalis : le terrain « {copieT} » ne se lit pas : {err.Message}"); }
                                finally { chargementsEnCours.TryRemove($"terrain:{copieT}", out _); }
                            });
                        }
                    }
                }
            }
            if (!toutPret)
            {
                zonesEtat[nom] = 1;
                Camera3dHumalis.ZonesChargees[nom] = false;
                spheresAttente.Add(f.X); spheresAttente.Add(f.Y); spheresAttente.Add(f.Z); spheresAttente.Add(rayon);
                continue;
            }
            // Les tuiles de la carte navigable du morceau remplacent celles de la scène (niveau 5F).
            if ((!zonesEtat.TryGetValue(nom, out var avant) || avant != 2) && f.Navigation is string carteMorceau) NavigationHumalis.Charger(nom, carteMorceau);
            zonesEtat[nom] = 2;
            Camera3dHumalis.ZonesChargees[nom] = true;
            foreach (var sub in sousFormes)
            {
                sub.ProprietaireZone = nom;
                actives.Add(sub);
            }
        }
        monde?.ZonesNonChargees(spheresAttente.ToArray());
        return actives;
    }

    /// <summary>Une image (PNG, JPEG, WebP, KTX2) en texture : décodée hors fil rendu si lourde (> 256 Ko) puis envoyée via file GPU.</summary>
    private ID3D11ShaderResourceView? TextureDe(string cle, Func<byte[]?> octets, ID3D11ShaderResourceView? defaut = null, string zone = "__global__")
    {
        var repli = defaut ?? blanc;
        AcquerirRessource(zone, "texture", cle);
        if (textures.TryGetValue(cle, out var t)) return t ?? repli;
        ID3D11ShaderResourceView? r = null;
        try
        {
            if (octets() is byte[] b)
            {
                if (EstKtx2(b))
                {
                    if (b.Length > ${entierCs(SEUIL_TRANCHE_TEXTURE)})
                    {
                        textures[cle] = null;
                        fileEnvoisGpu.Enqueue(new TacheEnvoiD3d(zone, b.Length, () =>
                        {
                            var k = ChargerKtx2(b);
                            if (k is not null) { textures[cle] = k; taillesTextures[cle] = b.Length; texturesOctets += b.Length; } // @mesures
                            if (k is not null) textures[cle] = k;
                        }));
                        return repli;
                    }
                    r = ChargerKtx2(b);
                }
                else
                {
                    var image = new FormatConvertedBitmap(BitmapFrame.Create(new MemoryStream(b), BitmapCreateOptions.None, BitmapCacheOption.OnLoad), PixelFormats.Bgra32, null, 0);
                    var w = image.PixelWidth; var h = image.PixelHeight;
                    var pixels = new byte[w * h * 4];
                    image.CopyPixels(pixels, w * 4, 0);
                    if (pixels.Length > ${entierCs(SEUIL_TRANCHE_TEXTURE)})
                    {
                        textures[cle] = null;
                        fileEnvoisGpu.Enqueue(new TacheEnvoiD3d(zone, pixels.Length, () =>
                        {
                            textures[cle] = Texture(pixels, w, h);
                            var oTex = (long)w * h * 4 * 4 / 3; taillesTextures[cle] = oTex; texturesOctets += oTex; // @mesures
                        }));
                        return repli;
                    }
                    r = Texture(pixels, w, h);
                    if (r is not null) { var oTex = (long)w * h * 4 * 4 / 3; taillesTextures[cle] = oTex; texturesOctets += oTex; } // @mesures
                }
            }
        }
        catch (Exception erreur) { Debug.WriteLine($"Humalis : la texture « {cle} » ne se lit pas : {erreur.Message}"); }
        textures[cle] = r;
        return r ?? repli;
    }

    private Terrain3dHumalis? TerrainDe(string nom)
    {
        if (terrains.TryGetValue(nom, out var t)) return t;
        if (terrainsPrets.TryGetValue(nom, out var tp)) return terrains[nom] = tp;
        try { t = Medias.Adresse(nom) is Uri u ? Terrain3dHumalis.Lire(File.ReadAllBytes(u.LocalPath)) : null; }
        catch (Exception erreur) { Debug.WriteLine($"Humalis : le terrain « {nom} » ne se lit pas : {erreur.Message}"); t = null; }
        return terrains[nom] = t;
    }

    private List<TuileGpu>? TuilesTerrain(string nom, double l, double p, double h, string zone = "__global__")
    {
        var cle = $"{nom}#{l}#{p}#{h}";
        AcquerirRessource(zone, "tuile", cle);
        AcquerirRessource(zone, "terrain", nom);
        if (tuilesTerrains.TryGetValue(cle, out var exist)) return exist;
        if (TerrainDe(nom) is not Terrain3dHumalis t) return null;
        var liste = t.ConstruireTuiles((float)l, (float)p, (float)h).Select(tuile =>
            new TuileGpu(tuile.Cx, tuile.Cy, tuile.Cz, tuile.Rayon, tuile.Niveaux.Select(m =>
            {
                var g = Tampon(m.P, m.N, m.U, m.I, false);
                return (g.P, g.N, g.U, g.I, g.Nombre, m.NbIndicesSurface);
            }).ToList())
        ).ToList();
        tuilesTerrains[cle] = liste;
        return liste;
    }

    internal double? HauteurTerrain(string fichier, string ressource, double x, double z)
    {
        var f = dernieresFormes.FirstOrDefault(item => item.Genre == "terrain" && (item.TerrainFichier == fichier || item.Terrain == ressource));
        if (f is null) return null;
        var t = TerrainDe(f.Terrain ?? ressource);
        return t?.HauteurMonde(x, z, f.X, f.Y, f.Z, f.L, f.P, f.H) ?? 0d;
    }

    // @reflets:debut
    /// <summary>Les deux lieux les plus proches de la caméra (le plus petit d'abord), pour les pixels de la scène (t10, t15, b8).</summary>
    /// <summary>Vrai pendant la capture d'un lieu : sa carte, cible du dessin, ne doit pas être lue en même temps.</summary>
    private bool enCaptureLieux;
    /// <summary>Les reflets à l'écran (palier R3, rendu réaliste) : la scène écrit le terme et le poids de son reflet.</summary> // @realiste
    private bool ecranLieux; // @realiste
    private void LierLieux(ID3D11DeviceContext c, double[] o)
    {
        var proches = (enCaptureLieux ? new List<(float[] C, float[] D, ID3D11ShaderResourceView Srv)>() : lieuxActifs).OrderBy(a => Math.Sqrt(Math.Pow(a.C[0] - o[0], 2) + Math.Pow(a.C[1] - o[1], 2) + Math.Pow(a.C[2] - o[2], 2))).Take(2).OrderBy(a => a.D[0] * a.D[1] * a.D[2]).ToList();
        var v = new float[16];
        for (var k = 0; k < proches.Count; k++)
        {
            var a = proches[k];
            v[k * 8] = a.C[0]; v[k * 8 + 1] = a.C[1]; v[k * 8 + 2] = a.C[2]; v[k * 8 + 3] = 7;
            v[k * 8 + 4] = a.D[0]; v[k * 8 + 5] = a.D[1]; v[k * 8 + 6] = a.D[2];
            v[k * 8 + 7] = a.Srv.Description.Format == Format.R16G16B16A16_Float ? 0 : 1;
            c.PSSetShaderResource(k == 0 ? ${UNITES_LIEUX[0]}u : ${UNITES_LIEUX[1]}u, a.Srv);
        }
        for (var k = proches.Count; k < 2; k++) c.PSSetShaderResource(k == 0 ? ${UNITES_LIEUX[0]}u : ${UNITES_LIEUX[1]}u, cubeVideSrv!);
        c.UpdateSubresource<float>(v, cbLieux!);
        c.PSSetConstantBuffer(8, cbLieux);
    }

    // @reflets:fin
    // @rayons:debut
    /// <summary>
    /// Les rayons du soleil dans le brouillard (palier R3, phrase 70) : la profondeur liée est recopiée, une marche au
    /// quart de la résolution lit les ombres du soleil, puis un ajout additif à la cible liée.
    /// </summary>
    private void DessinerRayons(ID3D11DeviceContext c, float[] invVp, double[] o, float[] lum, int basePostOmbres, float[][] matrices, float[] coupes)
    {
        var rtvs = new ID3D11RenderTargetView[1];
        c.OMGetRenderTargets(1, rtvs, out var dsv);
        if (rtvs[0] is null || dsv is null || ombreSrv is null) { rtvs[0]?.Dispose(); dsv?.Dispose(); return; }
        try
        {
            using var ressourceCouleur = rtvs[0].Resource;
            using var ressourceProfondeur = dsv.Resource;
            using var texCouleur = ressourceCouleur.QueryInterface<ID3D11Texture2D>();
            using var texProfondeur = ressourceProfondeur.QueryInterface<ID3D11Texture2D>();
            var desc = texCouleur.Description;
            var hd = desc.Format == Format.R16G16B16A16_Float;
            uint ql = Math.Max(1u, (desc.Width + 3) / 4), qh = Math.Max(1u, (desc.Height + 3) / 4);
            if (profRayons is null || profRayons.Description.Width != desc.Width || profRayons.Description.Height != desc.Height)
            {
                foreach (var d in new IDisposable?[] { profRayons, srvProfRayons, texRayons, rtvRayons, srvRayons }) d?.Dispose();
                profRayons = appareil!.CreateTexture2D(new Texture2DDescription(Format.R32_Typeless, desc.Width, desc.Height, 1, 1, BindFlags.ShaderResource));
                srvProfRayons = appareil.CreateShaderResourceView(profRayons, new ShaderResourceViewDescription(profRayons, ShaderResourceViewDimension.Texture2D, Format.R32_Float));
                texRayons = appareil.CreateTexture2D(new Texture2DDescription(Format.R8G8B8A8_UNorm, ql, qh, 1, 1, BindFlags.RenderTarget | BindFlags.ShaderResource));
                rtvRayons = appareil.CreateRenderTargetView(texRayons);
                srvRayons = appareil.CreateShaderResourceView(texRayons);
            }
            c.CopyResource(profRayons, texProfondeur);
            if (!nuanceursRayons.TryGetValue(hd, out var n))
            {
                var source = hd ? ${JSON.stringify(hlslRayons(true))} : ${JSON.stringify(hlslRayons(false))};
                n = (appareil!.CreateVertexShader(Compiler.Compile(source, "rayonsSommets", "humalis", "vs_" + profilNuanceurs).Span),
                     appareil.CreatePixelShader(Compiler.Compile(source, "rayonsPixels", "humalis", "ps_" + profilNuanceurs).Span),
                     appareil.CreatePixelShader(Compiler.Compile(source, "rayonsComposition", "humalis", "ps_" + profilNuanceurs).Span));
                nuanceursRayons[hd] = n;
            }
            cbRayons ??= appareil!.CreateBuffer(new BufferDescription(96 * 4, BindFlags.ConstantBuffer));
            if (additifRayons is null)
            {
                var desc2 = new BlendDescription();
                desc2.RenderTarget[0] = new RenderTargetBlendDescription
                {
                    BlendEnable = true,
                    SourceBlend = Blend.One,
                    DestinationBlend = Blend.One,
                    BlendOperation = BlendOperation.Add,
                    SourceBlendAlpha = Blend.Zero,
                    DestinationBlendAlpha = Blend.One,
                    BlendOperationAlpha = BlendOperation.Add,
                    RenderTargetWriteMask = ColorWriteEnable.All,
                };
                additifRayons = appareil!.CreateBlendState(desc2);
            }
            var r = new float[96];
            Array.Copy(invVp, 0, r, 0, 16);
            for (var k = 0; k < 3 && k < matrices.Length; k++) Array.Copy(matrices[k], 0, r, 16 + k * 16, 16);
            Array.Copy(coupes, 0, r, 64, Math.Min(4, coupes.Length));
            r[68] = (float)o[0]; r[69] = (float)o[1]; r[70] = (float)o[2]; r[71] = pas % 64;
            r[72] = lum[12]; r[73] = lum[13]; r[74] = lum[14];
            r[76] = lum[16]; r[77] = lum[17]; r[78] = lum[18];
            r[80] = lum[basePostOmbres + 4]; r[81] = lum[basePostOmbres + 5];
            c.UpdateSubresource<float>(r, cbRayons);
            c.OMSetRenderTargets(rtvRayons!, null);
            c.RSSetViewport(new Vortice.Mathematics.Viewport(ql, qh));
            c.OMSetDepthStencilState(sansProfondeur);
            c.OMSetBlendState(null);
            c.IASetInputLayout(null);
            c.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
            c.VSSetShader(n.Vs);
            c.PSSetShader(n.Ps);
            c.PSSetConstantBuffer(7, cbRayons);
            c.PSSetShaderResource(22, srvProfRayons!);
            c.PSSetShaderResource(1, ombreSrv);
            c.PSSetSampler(0, echantillon);
            c.PSSetSampler(1, echantillonOmbre);
            c.Draw(3, 0);
            c.OMSetRenderTargets(rtvs[0], dsv);
            c.RSSetViewport(new Vortice.Mathematics.Viewport(desc.Width, desc.Height));
            c.PSSetShader(n.Compo);
            c.PSSetShaderResource(23, srvRayons!);
            c.OMSetBlendState(additifRayons);
            c.Draw(3, 0);
            c.OMSetBlendState(null);
            c.OMSetDepthStencilState(avecProfondeur);
            c.PSSetShaderResources(22, new ID3D11ShaderResourceView[] { null!, null! });
        }
        finally
        {
            rtvs[0].Dispose();
            dsv.Dispose();
        }
    }

    // @rayons:fin
    // @eau:debut
    /// <summary>
    /// L'eau (palier R3, phrase 69), après les opaques : la cible et la profondeur liées sont recopiées, puis chaque eau
    /// est dessinée en lisant ces copies (le fond, l'épaisseur d'eau).
    /// </summary>
    // @fines:debut
    /// <summary>La réfraction (palier R4c, choix C12) : la scène opaque recopiée pour les verres.</summary>
    private void CopierFondRefraction(ID3D11DeviceContext c)
    {
        var rtvs = new ID3D11RenderTargetView[1];
        c.OMGetRenderTargets(1, rtvs, out var dsv);
        dsv?.Dispose();
        if (rtvs[0] is null) return;
        try
        {
            using var ressource = rtvs[0].Resource;
            using var tex = ressource.QueryInterface<ID3D11Texture2D>();
            var desc = tex.Description;
            if (copieRefraction is null || copieRefraction.Description.Width != desc.Width || copieRefraction.Description.Height != desc.Height || copieRefraction.Description.Format != desc.Format)
            {
                foreach (var d in new IDisposable?[] { copieRefraction, vueFondRefraction }) d?.Dispose();
                copieRefraction = appareil!.CreateTexture2D(new Texture2DDescription(desc.Format, desc.Width, desc.Height, 1, 1, BindFlags.ShaderResource));
                vueFondRefraction = appareil.CreateShaderResourceView(copieRefraction);
            }
            c.CopyResource(copieRefraction, tex);
        }
        finally
        {
            rtvs[0]?.Dispose();
        }
    }
    // @fines:fin
    private void DessinerEaux(ID3D11DeviceContext c, List<Forme3dJeu> eaux, float[] vp, float[] lum, int basePostOmbres, float temps)
    {
        var rtvs = new ID3D11RenderTargetView[1];
        c.OMGetRenderTargets(1, rtvs, out var dsv);
        if (rtvs[0] is null || dsv is null) { rtvs[0]?.Dispose(); dsv?.Dispose(); return; }
        try
        {
            using var ressourceCouleur = rtvs[0].Resource;
            using var ressourceProfondeur = dsv.Resource;
            using var texCouleur = ressourceCouleur.QueryInterface<ID3D11Texture2D>();
            using var texProfondeur = ressourceProfondeur.QueryInterface<ID3D11Texture2D>();
            var desc = texCouleur.Description;
            var hd = desc.Format == Format.R16G16B16A16_Float;
            if (copieCouleurEau is null || copieCouleurEau.Description.Width != desc.Width || copieCouleurEau.Description.Height != desc.Height || copieCouleurEau.Description.Format != desc.Format)
            {
                foreach (var d in new IDisposable?[] { copieCouleurEau, copieProfondeurEau, vueCopieCouleurEau, vueCopieProfondeurEau }) d?.Dispose();
                copieCouleurEau = appareil!.CreateTexture2D(new Texture2DDescription(desc.Format, desc.Width, desc.Height, 1, 1, BindFlags.ShaderResource));
                vueCopieCouleurEau = appareil.CreateShaderResourceView(copieCouleurEau);
                copieProfondeurEau = appareil.CreateTexture2D(new Texture2DDescription(Format.R32_Typeless, desc.Width, desc.Height, 1, 1, BindFlags.ShaderResource));
                vueCopieProfondeurEau = appareil.CreateShaderResourceView(copieProfondeurEau, new ShaderResourceViewDescription(copieProfondeurEau, ShaderResourceViewDimension.Texture2D, Format.R32_Float));
            }
            c.CopyResource(copieCouleurEau, texCouleur);
            c.CopyResource(copieProfondeurEau!, texProfondeur);
            if (!nuanceursEau.TryGetValue(hd, out var n))
            {
                var source = hd ? ${JSON.stringify(hlslEau(true))} : ${JSON.stringify(hlslEau(false))};
                var codeVs = Compiler.Compile(source, "eauSommets", "humalis", "vs_" + profilNuanceurs);
                n = (appareil!.CreateVertexShader(codeVs.Span), appareil.CreatePixelShader(Compiler.Compile(source, "eauPixels", "humalis", "ps_" + profilNuanceurs).Span), appareil.CreateInputLayout(new[] { new InputElementDescription("POSITION", 0, Format.R32G32_Float, 0, 0) }, codeVs.Span));
                nuanceursEau[hd] = n;
            }
            // Le vent (palier R4d, choix C16) : les vagues suivent sa direction (case 15 des réglages), leur hauteur × (0,5 + force). // @vent
            if (Vent is not null) // @vent
            { // @vent
                if (!nuanceursEauVent.TryGetValue(hd, out var nv)) // @vent
                { // @vent
                    var sourceV = hd ? ${JSON.stringify(versVentEau(versVentEau(hlslEau(true), 'hlsl', 'sommets'), 'hlsl', 'pixels'))} : ${JSON.stringify(versVentEau(versVentEau(hlslEau(false), 'hlsl', 'sommets'), 'hlsl', 'pixels'))}; // @vent
                    var codeVsV = Compiler.Compile(sourceV, "eauSommets", "humalis", "vs_" + profilNuanceurs); // @vent
                    nv = (appareil!.CreateVertexShader(codeVsV.Span), appareil.CreatePixelShader(Compiler.Compile(sourceV, "eauPixels", "humalis", "ps_" + profilNuanceurs).Span), appareil.CreateInputLayout(new[] { new InputElementDescription("POSITION", 0, Format.R32G32_Float, 0, 0) }, codeVsV.Span)); // @vent
                    nuanceursEauVent[hd] = nv; // @vent
                } // @vent
                n = nv; // @vent
            } // @vent
            if (sommetsEau is null)
            {
                const int cases = ${CASES_EAU};
                var sommets = new float[(cases + 1) * (cases + 1) * 2];
                for (var j = 0; j <= cases; j++) for (var i = 0; i <= cases; i++) { sommets[(j * (cases + 1) + i) * 2] = i / (float)cases; sommets[(j * (cases + 1) + i) * 2 + 1] = j / (float)cases; }
                var indices = new uint[cases * cases * 6];
                var k = 0;
                for (var j = 0; j < cases; j++) for (var i = 0; i < cases; i++)
                {
                    var a = (uint)(j * (cases + 1) + i); var b = a + 1; var cc = a + cases + 1; var d = cc + 1;
                    indices[k++] = a; indices[k++] = cc; indices[k++] = b; indices[k++] = b; indices[k++] = cc; indices[k++] = d;
                }
                sommetsEau = appareil!.CreateBuffer(sommets, BindFlags.VertexBuffer);
                indicesEau = appareil.CreateBuffer(indices, BindFlags.IndexBuffer);
                nombreIndicesEau = indices.Length;
                cbEau = appareil.CreateBuffer(new BufferDescription(64 * 4, BindFlags.ConstantBuffer));
            }
            c.IASetInputLayout(n.Disposition);
            c.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
            c.IASetVertexBuffer(0, sommetsEau, 8);
            c.IASetIndexBuffer(indicesEau, Format.R32_UInt, 0);
            c.VSSetShader(n.Vs);
            c.PSSetShader(n.Ps);
            c.VSSetConstantBuffer(6, cbEau);
            c.PSSetConstantBuffer(6, cbEau);
            c.PSSetShaderResource(20, vueCopieCouleurEau!);
            c.PSSetShaderResource(21, vueCopieProfondeurEau!);
            c.RSSetState(raster);
            foreach (var e in eaux)
            {
                var coul = M3.Lineaire(e.Couleur, new float[] { 0.03f, 0.16f, 0.17f });
                var r = new float[64];
                Array.Copy(vp, 0, r, 0, 16);
                r[16] = lum[0]; r[17] = lum[1]; r[18] = lum[2]; r[19] = temps;
                r[20] = lum[12]; r[21] = lum[13]; r[22] = lum[14];
                r[24] = lum[16]; r[25] = lum[17]; r[26] = lum[18];
                r[28] = lum[20]; r[29] = lum[21]; r[30] = lum[22];
                r[32] = lum[basePostOmbres + 12]; r[33] = lum[basePostOmbres + 13]; r[34] = lum[basePostOmbres + 14]; r[35] = lum[basePostOmbres + 7];
                r[36] = lum[basePostOmbres + 4]; r[37] = lum[basePostOmbres + 5]; r[38] = lum[basePostOmbres + 6];
                r[40] = lum[basePostOmbres + 8]; r[41] = lum[basePostOmbres + 9]; r[42] = lum[basePostOmbres + 10];
                r[44] = desc.Width; r[45] = desc.Height;
                r[48] = (float)e.X; r[49] = (float)e.Y; r[50] = (float)e.Z; r[51] = (float)Math.Max(0, Math.Min(1, e.Vagues ?? 0.2));
                r[52] = (float)Math.Max(0.01, e.L); r[53] = (float)Math.Max(0.01, e.P);
                r[56] = coul[0]; r[57] = coul[1]; r[58] = coul[2];
                if (Vent is float[] vv) { var a = Math.Atan2(vv[1], vv[0]) - Math.Atan2(0.6, 0.8); r[51] *= 0.5f + vv[2]; r[60] = (float)Math.Cos(a); r[61] = (float)Math.Sin(a); } // @vent
                c.UpdateSubresource<float>(r, cbEau!);
                c.DrawIndexed((uint)nombreIndicesEau, 0, 0);
            }
            c.PSSetShaderResources(20, new ID3D11ShaderResourceView[] { null!, null! });
        }
        finally
        {
            rtvs[0].Dispose();
            dsv.Dispose();
        }
    }

    // @eau:fin
    // @vent:debut
    /// <summary>Le nuanceur de sommets « vent » (formes, lots et leurs ombres), tiré du HLSL de la scène ou de la matière au
    /// premier besoin ; null s'il ne se compile pas (le dessin garde alors celui d'avant, sans plier).</summary>
    private ID3D11VertexShader? VsVent(bool matiere, string nom)
    {
        var cle = (matiere ? "matiere:" : "base:") + nom;
        if (vsVent.TryGetValue(cle, out var fait)) return fait;
        ID3D11VertexShader? vsV = null;
        var source = matiere ? sourceVsMatiere : sourceVsBase;
        if (source is not null && appareil is not null)
        {
            try { vsV = appareil.CreateVertexShader(Compiler.Compile(Vent3dHumalis.VersVent(source), nom, "humalis", "vs_" + profilNuanceurs).Span); }
            catch (Exception e) { System.Diagnostics.Debug.WriteLine("Humalis : le nuanceur du vent ne se compile pas : " + e.Message); }
        }
        vsVent[cle] = vsV;
        return vsV;
    }
    /// <summary>Le vent d'un dessin de modèle « avec feuillage » (null sans vent ou sans feuillage) : direction et force ; temps,
    /// boîte et peinture ; place et échelle (une instance prend les siennes). La peinture de ce qui plie (le rouge des sommets,
    /// peint dans Blender) va dans un tampon lu par le numéro du sommet (t17) ; sans elle, rien n'y est lu.</summary>
    private (float[] Reglages, ID3D11ShaderResourceView? Plie)? VentDe(Forme3dJeu f, Modele3dHumalis modele, Modele3dHumalis.Primitive p, string cle, float[]? place, float echelle)
    {
        if (!f.Feuillage || Vent is not float[] v || appareil is null) return null;
        ID3D11ShaderResourceView? vue = null;
        if (p.PL is float[] pl && pl.Length > 0)
        {
            if (!plieVues.TryGetValue(cle, out var pv))
            {
                var tampon = appareil.CreateBuffer(pl, new BufferDescription((uint)(pl.Length * 4), BindFlags.ShaderResource));
                plieVues[cle] = pv = (tampon, appareil.CreateShaderResourceView(tampon, new ShaderResourceViewDescription(tampon, Format.R32_Float, 0, (uint)pl.Length)));
            }
            vue = pv.Vue;
        }
        return (new[] { v[0], v[1], v[2], 0f, tempsVent, modele.BoiteY[0], modele.BoiteY[1], vue is not null ? 1f : 0f, place?[0] ?? 0f, place?[1] ?? 0f, place?[2] ?? 0f, echelle }, vue);
    }
    /// <summary>Le vent d'un dessin : ses trois float4 (b10) et la peinture de ce qui plie (t17).</summary>
    private void LierVent(ID3D11DeviceContext c, (float[] Reglages, ID3D11ShaderResourceView? Plie) v)
    {
        cbVent ??= appareil!.CreateBuffer(new BufferDescription(12 * 4, BindFlags.ConstantBuffer));
        c.UpdateSubresource<float>(v.Reglages, cbVent);
        c.VSSetConstantBuffer(10, cbVent);
        c.VSSetShaderResource(17, v.Plie!);
    }
    // @vent:fin
    /// <summary>Les nuanceurs « matière » (palier R1), compilés une fois, au premier matériau qui en a besoin.</summary>
    private void PreparerMatiere()
    {
        if (matiereEssayee || appareil is null) return;
        matiereEssayee = true;
        try
        {
            var source = ${JSON.stringify(HLSL_MATIERE)}; // @!realiste
            var source = realiste is not null ? ${JSON.stringify(HLSL_MATIERE_HD)} : ${JSON.stringify(HLSL_MATIERE)}; // @realiste
            var profil = profilNuanceurs;
            sourceVsMatiere = source; // @vent
            var codeVs = Compiler.Compile(source, "sommetsHumalis", "humalis", "vs_" + profil);
            var codeVsPeau = Compiler.Compile(source, "sommetsPeauHumalis", "humalis", "vs_" + profil);
            var codeVsInstances = Compiler.Compile(source, "sommetsInstancesHumalis", "humalis", "vs_" + profil);
            vsMatiere = appareil.CreateVertexShader(codeVs.Span);
            vsMatierePeau = appareil.CreateVertexShader(codeVsPeau.Span);
            vsMatiereInstances = appareil.CreateVertexShader(codeVsInstances.Span);
            psMatiere = appareil.CreatePixelShader(Compiler.Compile(source, "pixelsHumalis", "humalis", "ps_" + profil).Span);
            sourcePsMatiere = source; // @fines
            // @indirecte:debut
            if (sondes is not null)
            {
                var sourceInd = ${JSON.stringify(versIndirecte(HLSL_MATIERE, 'hlsl'))}; // @!realiste
                var sourceInd = realiste is not null ? ${JSON.stringify(versIndirecte(HLSL_MATIERE_HD, 'hlsl'))} : ${JSON.stringify(versIndirecte(HLSL_MATIERE, 'hlsl'))}; // @realiste
                psMatiere.Dispose();
                psMatiere = appareil.CreatePixelShader(Compiler.Compile(sourceInd, "pixelsHumalis", "humalis", "ps_" + profil).Span);
                sourcePsMatiere = sourceInd; // @fines
            }
            // @indirecte:fin
            // @reflets:debut
            if (Lieux)
            {
                var sourceReflM = ${JSON.stringify(versReflets(HLSL_MATIERE, 'hlsl'))}; // @!indirecte // @!realiste
                var sourceReflM = realiste is not null ? ${JSON.stringify(versReflets(HLSL_MATIERE_HD, 'hlsl'))} : ${JSON.stringify(versReflets(HLSL_MATIERE, 'hlsl'))}; // @!indirecte // @realiste
                var sourceReflM = sondes is not null ? ${JSON.stringify(versReflets(versIndirecte(HLSL_MATIERE, 'hlsl'), 'hlsl'))} : ${JSON.stringify(versReflets(HLSL_MATIERE, 'hlsl'))}; // @indirecte // @!realiste
                var sourceReflM = sondes is not null ? (realiste is not null ? ${JSON.stringify(versReflets(versIndirecte(HLSL_MATIERE_HD, 'hlsl'), 'hlsl'))} : ${JSON.stringify(versReflets(versIndirecte(HLSL_MATIERE, 'hlsl'), 'hlsl'))}) : (realiste is not null ? ${JSON.stringify(versReflets(HLSL_MATIERE_HD, 'hlsl'))} : ${JSON.stringify(versReflets(HLSL_MATIERE, 'hlsl'))}); // @indirecte // @realiste
                if (realiste is not null) sourceReflM = ${JSON.stringify(versEcran(versReflets(HLSL_MATIERE_HD, 'hlsl'), 'hlsl'))}; // @!indirecte // @realiste
                if (realiste is not null) sourceReflM = sondes is not null ? ${JSON.stringify(versEcran(versReflets(versIndirecte(HLSL_MATIERE_HD, 'hlsl'), 'hlsl'), 'hlsl'))} : ${JSON.stringify(versEcran(versReflets(HLSL_MATIERE_HD, 'hlsl'), 'hlsl'))}; // @indirecte // @realiste
                psMatiere.Dispose();
                psMatiere = appareil.CreatePixelShader(Compiler.Compile(sourceReflM, "pixelsHumalis", "humalis", "ps_" + profil).Span);
                sourcePsMatiere = sourceReflM; // @fines
            }
            // @reflets:fin
            vsOmbreDecoupe = appareil.CreateVertexShader(Compiler.Compile(source, "ombreSommetsDecoupe", "humalis", "vs_" + profil).Span);
            vsOmbreDecoupePeau = appareil.CreateVertexShader(Compiler.Compile(source, "ombreSommetsPeauDecoupe", "humalis", "vs_" + profil).Span);
            vsOmbreDecoupeInstances = appareil.CreateVertexShader(Compiler.Compile(source, "ombreSommetsInstancesDecoupe", "humalis", "vs_" + profil).Span);
            psOmbreDecoupe = appareil.CreatePixelShader(Compiler.Compile(source, "ombrePixelsDecoupe", "humalis", "ps_" + profil).Span);
            // Le second jeu d'UV voyage dans la même attache que le premier : un float4.
            dispositionMatiere = appareil.CreateInputLayout(new[]
            {
                new InputElementDescription("POSITION", 0, Format.R32G32B32_Float, 0, 0),
                new InputElementDescription("NORMAL", 0, Format.R32G32B32_Float, 0, 1),
                new InputElementDescription("TEXCOORD", 0, Format.R32G32B32A32_Float, 0, 2),
            }, codeVs.Span);
            dispositionMatierePeau = appareil.CreateInputLayout(new[]
            {
                new InputElementDescription("POSITION", 0, Format.R32G32B32_Float, 0, 0),
                new InputElementDescription("NORMAL", 0, Format.R32G32B32_Float, 0, 1),
                new InputElementDescription("TEXCOORD", 0, Format.R32G32B32A32_Float, 0, 2),
                new InputElementDescription("BLENDINDICES", 0, Format.R32G32B32A32_Float, 0, 3),
                new InputElementDescription("BLENDWEIGHT", 0, Format.R32G32B32A32_Float, 0, 4),
            }, codeVsPeau.Span);
            dispositionMatiereInstances = appareil.CreateInputLayout(new[]
            {
                new InputElementDescription("POSITION", 0, Format.R32G32B32_Float, 0, 0),
                new InputElementDescription("NORMAL", 0, Format.R32G32B32_Float, 0, 1),
                new InputElementDescription("TEXCOORD", 0, Format.R32G32B32A32_Float, 0, 2),
                new InputElementDescription("TEXCOORD", 1, Format.R32G32B32A32_Float, 0, 3, InputClassification.PerInstanceData, 1),
                new InputElementDescription("TEXCOORD", 2, Format.R32G32B32A32_Float, 16, 3, InputClassification.PerInstanceData, 1),
                new InputElementDescription("TEXCOORD", 3, Format.R32G32B32A32_Float, 32, 3, InputClassification.PerInstanceData, 1),
                new InputElementDescription("TEXCOORD", 4, Format.R32G32B32A32_Float, 48, 3, InputClassification.PerInstanceData, 1),
            }, codeVsInstances.Span);
            cbMatiere = appareil.CreateBuffer(new BufferDescription(${TAILLE_MATIERE} * 16, BindFlags.ConstantBuffer));
            var descMelange = new BlendDescription();
            descMelange.RenderTarget[0] = new RenderTargetBlendDescription
            {
                BlendEnable = true,
                SourceBlend = Blend.SourceAlpha,
                DestinationBlend = Blend.InverseSourceAlpha,
                BlendOperation = BlendOperation.Add,
                SourceBlendAlpha = Blend.One,
                DestinationBlendAlpha = Blend.InverseSourceAlpha,
                BlendOperationAlpha = BlendOperation.Add,
                RenderTargetWriteMask = ColorWriteEnable.All,
            };
            melange = appareil.CreateBlendState(descMelange);
            profondeurLecture = appareil.CreateDepthStencilState(new DepthStencilDescription(true, DepthWriteMask.Zero, ComparisonFunction.Less));
            rasterSansDos = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.Back, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true });
            rasterSansFace = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.Front, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true });
            rasterSansDosDecoupe = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.Back, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, ScissorEnable = true });
            rasterSansFaceDecoupe = appareil.CreateRasterizerState(new RasterizerDescription(CullMode.Front, FillMode.Solid) { FrontCounterClockwise = true, DepthClipEnable = true, ScissorEnable = true });
        }
        catch (Exception erreur)
        {
            Console.Error.WriteLine("Humalis : le programme de matière 3d ne se compile pas : " + erreur.Message);
            vsMatiere = null;
        }
    }

    // @fines:debut
    /// <summary>Le nuanceur des matières fines (palier R4), tiré de celui de la matière choisi pour la scène, au premier besoin.</summary>
    private bool PreparerFines()
    {
        PreparerMatiere();
        if (psMatiereFine is not null) return true;
        if (vsMatiere is null || sourcePsMatiere is null || appareil is null) return false;
        try
        {
            psMatiereFine = appareil.CreatePixelShader(Compiler.Compile(Matiere3dHumalis.VersFines(sourcePsMatiere), "pixelsHumalis", "humalis", "ps_" + profilNuanceurs).Span);
            cbMatiereFine = appareil.CreateBuffer(new BufferDescription(${TAILLE_MATIERE_FINE} * 16, BindFlags.ConstantBuffer));
            return true;
        }
        catch (Exception erreur)
        {
            Console.Error.WriteLine("Humalis : le programme des matières fines ne se compile pas : " + erreur.Message);
            return false;
        }
    }
    // @fines:fin
    /// <summary>La matière d'un matériau écrit à la main (lueur, transparence, découpe) ; null s'il n'en a aucune.</summary>
    private Matiere3dHumalis? MatiereMain(Materiau3dJeu? mat, float[] couleur, string zone)
    {
        if (mat is null || (mat.Lueur is null && mat.Transparence is null && !mat.Decoupe)) return null; // @!fines
        var fine = mat is not null && (mat.Vernis is not null || mat.Velours is not null || mat.Translucidite is not null || mat.Refraction is not null); // @fines
        if (mat is null || (mat.Lueur is null && mat.Transparence is null && !mat.Decoupe && !fine)) return null; // @fines
        if (fine && !PreparerFines()) return null; // @fines
        PreparerMatiere();
        if (vsMatiere is null) return null;
        var force = (float)Math.Max(0, mat.Lueur ?? 0);
        var lumiere = mat.CouleurLueur is not null ? M3.Lineaire(mat.CouleurLueur, couleur) : couleur;
        var transparence = (float)Math.Max(0, Math.Min(1, mat.Transparence ?? 0));
        var mode = mat.Transparence is not null ? 2 : mat.Decoupe ? 1 : 0;
        var tex = mat.Texture is string nt ? TextureDe(nt, () => Medias.Adresse(nt) is Uri u ? File.ReadAllBytes(u.LocalPath) : null, null, zone) : null;
        var valeurs = Matiere3dHumalis.Remplir((float)Math.Max(0.0001, mat.Repetition), new Dictionary<string, float[]>(), new List<string>(), new[] { lumiere[0] * force, lumiere[1] * force, lumiere[2] * force }, false, 0, mode, mat.Decoupe ? 0.5f : 0, 1 - transparence);
        if (fine) valeurs = valeurs.Concat(Matiere3dHumalis.FinesDe((float)Math.Max(0, Math.Min(1, mat.Vernis ?? 0)), ${RUGOSITE_VERNIS}f, new[] { couleur[0] * (float)Math.Max(0, Math.Min(1, mat.Velours ?? 0)), couleur[1] * (float)Math.Max(0, Math.Min(1, mat.Velours ?? 0)), couleur[2] * (float)Math.Max(0, Math.Min(1, mat.Velours ?? 0)) }, (float)(mat.Rugosite ?? 0.5), (float)Math.Max(0, Math.Min(1, mat.Translucidite ?? 0)), 0.1f, (float)(mat.Refraction ?? 1.5))).Concat(new float[12]).ToArray(); // @fines
        return new Matiere3dHumalis(valeurs, mode, true, tex, null, null);
    }

    /// <summary>La matière d'un matériau de modèle (.hmod version 2) ; null s'il n'en a aucune.</summary>
    private Matiere3dHumalis? MatiereModele(Modele3dHumalis modele, string nom, int indice, string zone)
    {
        if (indice < 0 || indice >= modele.Matieres.Count || indice >= modele.Materiaux.Count || modele.Matieres[indice] is not Modele3dHumalis.MatiereModele mm) return null; // @!fines
        var fines = indice >= 0 && indice < modele.Fines.Count ? modele.Fines[indice] : null; // @fines
        var mm0 = indice >= 0 && indice < modele.Matieres.Count ? modele.Matieres[indice] : null; // @fines
        if (indice < 0 || indice >= modele.Materiaux.Count || (mm0 is null && fines is null)) return null; // @fines
        var mm = mm0 ?? new Modele3dHumalis.MatiereModele(null, 1, null, null, 1, null, 0.5f, false, new Dictionary<string, float[]>(), new List<string>()); // @fines
        if (fines is not null && !PreparerFines()) return null; // @fines
        PreparerMatiere();
        if (vsMatiere is null) return null;
        var base0 = modele.Materiaux[indice];
        ID3D11ShaderResourceView? Image(string genre, int? idx) => idx is int i ? TextureDe($"{nom}#{genre}{i}", () => i < modele.Images.Count ? modele.Images[i] : null, null, zone) : null;
        var mode = mm.Alpha == "melange" ? 2 : mm.Alpha == "decoupe" ? 1 : 0; // @!fines
        var mode = mm.Alpha == "melange" || (fines is not null && fines[10] > 0) ? 2 : mm.Alpha == "decoupe" ? 1 : 0; // @fines
        var l = mm.Lueur ?? new float[] { 0, 0, 0 };
        var aTexLueur = mm.Lueur is not null && mm.TextureLueur is not null;
        var valeurs = Matiere3dHumalis.Remplir(1, mm.Transformations, mm.Uv2, new[] { l[0] * mm.ForceLueur, l[1] * mm.ForceLueur, l[2] * mm.ForceLueur }, aTexLueur, mm.Occlusion is not null ? mm.ForceOcclusion : 0, mode, mode == 1 ? mm.Seuil : 0, base0.Couleur.Length > 3 ? base0.Couleur[3] : 1);
        if (fines is not null) { valeurs = valeurs.Concat(fines).Concat(new float[12]).ToArray(); valeurs[47] *= 1 - fines[10]; } // @fines
        return new Matiere3dHumalis(valeurs, mode, mm.DoubleFace, Image("image", base0.Texture), aTexLueur ? Image("lueur", mm.TextureLueur) : null, Image("occlusion", mm.Occlusion));
    }

    private (ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer I, int Nombre) Tampon(float[] P, float[] N, float[] U, uint[] I, bool dynamique)
    {
        ID3D11Buffer Sommets(float[] d) => appareil!.CreateBuffer(d.Length == 0 ? new float[] { 0 } : d, new BufferDescription((uint)(Math.Max(1, d.Length) * 4), BindFlags.VertexBuffer, dynamique ? ResourceUsage.Dynamic : ResourceUsage.Default, dynamique ? CpuAccessFlags.Write : CpuAccessFlags.None));
        return (Sommets(P), Sommets(N), Sommets(U.Length == 0 ? new float[P.Length / 3 * 2] : U), appareil!.CreateBuffer(I, new BufferDescription((uint)(I.Length * 4), BindFlags.IndexBuffer)), I.Length);
    }

    /// <summary>Un cube, une sphère ou un plan avec les deux jeux d'UV (nuanceurs « matière »).</summary>
    private (ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer I, int Nombre) TamponR1(string genre)
    {
        if (tampons.TryGetValue(genre + "#r1", out var t)) return t;
        var g = genre == "cube" ? Geometries.Cube() : genre == "sphere" ? Geometries.Sphere() : Geometries.Plan();
        return tampons[genre + "#r1"] = Tampon(g.P, g.N, Matiere3dHumalis.Uv4(g.U, null), g.I, false);
    }

    private (ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer J, ID3D11Buffer W, ID3D11Buffer I, int Nombre) TamponPeau(float[] P, float[] N, float[] U, float[] J, float[] W, uint[] I)
    {
        ID3D11Buffer Sommets(float[] d) => appareil!.CreateBuffer(d.Length == 0 ? new float[] { 0 } : d, new BufferDescription((uint)(Math.Max(1, d.Length) * 4), BindFlags.VertexBuffer, ResourceUsage.Default, CpuAccessFlags.None));
        return (Sommets(P), Sommets(N), Sommets(U.Length == 0 ? new float[P.Length / 3 * 2] : U), Sommets(J), Sommets(W), appareil!.CreateBuffer(I, new BufferDescription((uint)(I.Length * 4), BindFlags.IndexBuffer)), I.Length);
    }

    private Modele3dHumalis? ModeleDe(string nom)
    {
        if (modeles.TryGetValue(nom, out var m)) return m;
        if (modelesPrets.TryGetValue(nom, out var mp)) return modeles[nom] = mp;
        try { m = Medias.Adresse(nom) is Uri u ? new Modele3dHumalis(File.ReadAllBytes(u.LocalPath)) : null; }
        catch (Exception erreur) { Debug.WriteLine($"Humalis : le modèle « {nom} » ne se lit pas : {erreur.Message}"); m = null; }
        return modeles[nom] = m;
    }

    private ID3D11ShaderResourceView CreerCube(byte[][] niveaux, int tailleBase)
    {
        var desc = new Texture2DDescription(Format.R8G8B8A8_UNorm, (uint)tailleBase, (uint)tailleBase, 6, (uint)niveaux.Length, BindFlags.ShaderResource, ResourceUsage.Default, CpuAccessFlags.None, 1, 0, ResourceOptionFlags.TextureCube);
        var sous = new SubresourceData[6 * niveaux.Length];
        var poignees = new GCHandle[niveaux.Length];
        try
        {
            for (var mip = 0; mip < niveaux.Length; mip++)
            {
                poignees[mip] = GCHandle.Alloc(niveaux[mip], GCHandleType.Pinned);
                var ptr = poignees[mip].AddrOfPinnedObject();
                var sz = Math.Max(1, tailleBase >> mip);
                var pas = sz * sz * 4;
                for (var face = 0; face < 6; face++) sous[face * niveaux.Length + mip] = new SubresourceData(ptr + face * pas, (uint)(sz * 4), (uint)pas);
            }
            using var tex = appareil!.CreateTexture2D(desc, sous);
            return appareil.CreateShaderResourceView(tex, new ShaderResourceViewDescription(tex, ShaderResourceViewDimension.TextureCube, Format.R8G8B8A8_UNorm, 0, (uint)niveaux.Length));
        }
        finally { foreach (var g in poignees) if (g.IsAllocated) g.Free(); }
    }

    private (ID3D11ShaderResourceView Fond, ID3D11ShaderResourceView Reflets, float[] Horizon, float[] Ambiante)? CielDe(string nom)
    {
        if (ciels.TryGetValue(nom, out var res)) return res;
        try
        {
            if (Medias.Adresse(nom) is Uri u)
            {
                var octets = File.ReadAllBytes(u.LocalPath);
                if (octets.Length >= 12 && System.Text.Encoding.ASCII.GetString(octets, 0, 4) == "HCIE")
                {
                    var len = BitConverter.ToInt32(octets, 8);
                    if (len <= 0 || len > octets.Length - 12) throw new ErreurHumalis("en-tête HCIE tronqué.");
                    using var doc = JsonDocument.Parse(octets.AsMemory(12, len));
                    var r = doc.RootElement;
                    var debut = 12 + len;
                    var tf = r.GetProperty("tailleFond").GetInt32();
                    var tr = r.GetProperty("tailleReflets").GetInt32();
                    if (tf < 1 || tf > 4096 || tr < 1 || tr > 4096) throw new ErreurHumalis("dimension de ciel HCIE invalide.");
                    byte[] Slice(JsonElement el)
                    {
                        if (el.ValueKind != JsonValueKind.Array || el.GetArrayLength() < 2) throw new ErreurHumalis("tranche HCIE invalide.");
                        var o = el[0].GetInt32();
                        var n = el[1].GetInt32();
                        if (o < 0 || n < 0 || o > octets.Length - debut || n > octets.Length - debut - o) throw new ErreurHumalis("tranche HCIE hors limites.");
                        var buf = new byte[n];
                        Array.Copy(octets, debut + o, buf, 0, n);
                        return buf;
                    }
                    var fondData = Slice(r.GetProperty("fond"));
                    if ((long)fondData.Length < 6L * tf * tf * 4L) throw new ErreurHumalis("carte de ciel HCIE tronquée.");
                    var fondTex = CreerCube(new[] { fondData }, tf);
                    var refArr = r.GetProperty("reflets").EnumerateArray().Select(Slice).ToArray();
                    if (refArr.Length == 0 || refArr.Length > 16) throw new ErreurHumalis("reflets HCIE invalides.");
                    for (var mip = 0; mip < refArr.Length; mip++)
                    {
                        var tm = Math.Max(1, tr >> mip);
                        if ((long)refArr[mip].Length < 6L * tm * tm * 4L) throw new ErreurHumalis("mip de reflets HCIE tronqué.");
                    }
                    var refTex = CreerCube(refArr, tr);
                    var hor = r.GetProperty("horizon").EnumerateArray().Select(v => (float)v.GetDouble()).ToArray();
                    var amb = r.GetProperty("ambiante").EnumerateArray().Select(v => (float)v.GetDouble()).ToArray();
                    if (hor.Length < 3 || amb.Length < 3) throw new ErreurHumalis("couleurs HCIE invalides.");
                    res = (fondTex, refTex, hor, amb);
                }
            }
        }
        catch (Exception erreur) { Debug.WriteLine($"Humalis : le ciel « {nom} » ne se lit pas : {erreur.Message}"); res = null; }
        return ciels[nom] = res;
    }

    private void PreparerOmbres()
    {
        if (ombreTex is not null) return;
        ombreTex = appareil!.CreateTexture2D(new Texture2DDescription(Format.R32_Typeless, ${TAILLE_OMBRE}, ${TAILLE_OMBRE}, ${CASCADES_OMBRES}, 1, BindFlags.DepthStencil | BindFlags.ShaderResource));
        ombreSrv = appareil.CreateShaderResourceView(ombreTex, new ShaderResourceViewDescription(ombreTex, ShaderResourceViewDimension.Texture2DArray, Format.R32_Float, 0, 1, 0, ${CASCADES_OMBRES}));
        vuesOmbre = new ID3D11DepthStencilView[${CASCADES_OMBRES}];
        for (uint k = 0; k < ${CASCADES_OMBRES}; k++)
            vuesOmbre[k] = appareil.CreateDepthStencilView(ombreTex, new DepthStencilViewDescription(ombreTex, DepthStencilViewDimension.Texture2DArray, Format.D32_Float, 0, k, 1));
    }

    /// <summary>La caméra à ce pas : l'œil, ce qu'il regarde, le champ de vision.</summary>
    private (double[] Oeil, double[] Cible, double Champ) CameraDe(List<Forme3dJeu> liste)
    {
        var cam = liste.LastOrDefault(f => f.Genre is "vue" or "suit");
        var champ = Math.Max(10, Math.Min(170, cam?.Champ ?? 60)); // @!cinema
        var champ = cam?.Focale is double fc ? 2.0 * MathsExactes.ArcTangente(12.0 / Math.Clamp(fc, 10.0, 300.0)) * (180.0 / Math.PI) : Math.Max(10, Math.Min(170, cam?.Champ ?? 60)); // @cinema
        if (cam is { Genre: "suit" })
        {
            var b = Boite3d.De(cam.Suivi);
            var c = b?.C ?? new double[3];
            var d = Math.Max(0.1, cam.D);
            var a = ((b?.Rotation ?? 0) + Camera3dHumalis.Angle) * Math.PI / 180;
            voulu = new[] { c[0] - Math.Sin(a) * d, c[1] + d / 3, c[2] - Math.Cos(a) * d };
            // « sans traverser les murs » (niveau 4) : l'œil s'arrête devant le premier mur entre la cible et lui.
            var vise = new[] { c[0], c[1] + 1, c[2] };
            if (cam.St && monde is not null) voulu = monde.Camera(vise, voulu);
            oeil ??= voulu;
            return (cam.St && monde is not null ? monde.Camera(vise, oeil) : oeil, c, champ);
        }
        voulu = null;
        var o = cam is null ? new[] { 0.0, 2, 8 } : new[] { cam.X, cam.Y, cam.Z };
        var cible = cam is null ? new double[3] : new[] { cam.Cx, cam.Cy, cam.Cz };
        if (Camera3dHumalis.Angle != 0)
        {
            var v = new[] { cible[0] - o[0], cible[1] - o[1], cible[2] - o[2] };
            var a = -Camera3dHumalis.Angle * Math.PI / 180;
            cible = new[] { o[0] + v[0] * Math.Cos(a) - v[2] * Math.Sin(a), cible[1], o[2] + v[0] * Math.Sin(a) + v[2] * Math.Cos(a) };
        }
        return (o, cible, champ);
    }

    private void Dessiner()
    {
        if (enPanne || ActualWidth < 1) return;
        // L'horloge : 60 pas par seconde (les animations, le lissage de la caméra), 5 au plus par image.
        var maintenant = horloge.Elapsed.TotalMilliseconds;
        if (dernier >= 0) reste += Math.Min(maintenant - dernier, Duree * 5);
        dernier = maintenant;
        var n = 0;
        while (reste >= Duree - 0.001 && n < 5)
        {
            reste -= Duree; n++; pas++;
            Sequence?.Avancer(); // @sequence
            if (voulu is double[] v && oeil is double[] o) oeil = new[] { o[0] + (v[0] - o[0]) * 0.15, o[1] + (v[1] - o[1]) * 0.15, o[2] + (v[2] - o[2]) * 0.15 };
        }
        if (n == 5) reste = 0;
        try
        {
            var echelle = VisualTreeHelper.GetDpi(this).DpiScaleX;
            var l = Math.Max(1, (int)Math.Round(ActualWidth * echelle));
            var h = Math.Max(1, (int)Math.Round(l * hauteur / largeur));
            Preparer(l, h);
            DrainerEnvoisGpu();
            var listeBrute = Effet.SansSuivre(() => formes());
            var liste = EvaluerZones(listeBrute); // @!sequence
            var liste = Sequence is not null ? Sequence.Appliquer(EvaluerZones(listeBrute)) : EvaluerZones(listeBrute); // @sequence
            dernieresFormes = liste;
            // La physique (niveau 4/5E) : seules les formes actives (globales + zones chargées) ont un corps Jolt.
            monde?.Lire(liste, gravite?.Invoke() ?? 9.81, ModeleDe, TerrainDe);
            Rendre(l, h, liste, Effet.SansSuivre(() => materiaux()));
        }
        catch (Exception erreur)
        {
            // Une seule fois : la scène reste vide, la raison est dite.
            enPanne = true;
            Debug.WriteLine($"Humalis : la scène 3d ne se dessine pas : {erreur.Message}");
            UI.Lancer(() => throw new ErreurHumalis($"la scène 3d ne se dessine pas : {erreur.Message}"));
        }
    }

    private static bool ChoisirLodCs(double dist, double seuil, bool? etaitLointain)
    {
        if (!(seuil > 0d)) return false;
        if (etaitLointain is null) return dist > seuil;
        var marge = seuil * ${doubleCs(MARGE_LOD)};
        return etaitLointain.Value ? dist >= seuil - marge : dist > seuil + marge;
    }

    private static float[][] PlansFrustumD3d(float[] m)
    {
        float[] r0 = { m[0], m[4], m[8], m[12] };
        float[] r1 = { m[1], m[5], m[9], m[13] };
        float[] r2 = { m[2], m[6], m[10], m[14] };
        float[] r3 = { m[3], m[7], m[11], m[15] };
        static float[] Norm(float a, float b, float c, float d)
        {
            var l = (float)Math.Sqrt(a * a + b * b + c * c);
            return l > 0f ? new[] { a / l, b / l, c / l, d / l } : new[] { a, b, c, d };
        }
        return new[]
        {
            Norm(r3[0] + r0[0], r3[1] + r0[1], r3[2] + r0[2], r3[3] + r0[3]),
            Norm(r3[0] - r0[0], r3[1] - r0[1], r3[2] - r0[2], r3[3] - r0[3]),
            Norm(r3[0] + r1[0], r3[1] + r1[1], r3[2] + r1[2], r3[3] + r1[3]),
            Norm(r3[0] - r1[0], r3[1] - r1[1], r3[2] - r1[2], r3[3] - r1[3]),
            Norm(r2[0], r2[1], r2[2], r2[3]),
            Norm(r3[0] - r2[0], r3[1] - r2[1], r3[2] - r2[2], r3[3] - r2[3]),
        };
    }

    private static void EcrireMatriceInstanceCs(float[] cible, int off, float x, float y, float z, float rx, float ry, float rz, float e)
    {
        const double rad = Math.PI / 180d;
        var sx = (float)Math.Sin(rx * rad * 0.5d); var cx = (float)Math.Cos(rx * rad * 0.5d);
        var sy = (float)Math.Sin(ry * rad * 0.5d); var cy = (float)Math.Cos(ry * rad * 0.5d);
        var sz = (float)Math.Sin(rz * rad * 0.5d); var cz = (float)Math.Cos(rz * rad * 0.5d);
        var yx = cy * sx; var yy = sy * cx; var yz = -sy * sx; var yw = cy * cx;
        var qx = yx * cz + yy * sz; var qy = -yx * sz + yy * cz; var qz = yw * sz + yz * cz; var qw = yw * cz - yz * sz;
        cible[off] = (1f - 2f * (qy * qy + qz * qz)) * e;
        cible[off + 1] = 2f * (qx * qy + qz * qw) * e;
        cible[off + 2] = 2f * (qx * qz - qy * qw) * e;
        cible[off + 3] = 0f;
        cible[off + 4] = 2f * (qx * qy - qz * qw) * e;
        cible[off + 5] = (1f - 2f * (qx * qx + qz * qz)) * e;
        cible[off + 6] = 2f * (qy * qz + qx * qw) * e;
        cible[off + 7] = 0f;
        cible[off + 8] = 2f * (qx * qz + qy * qw) * e;
        cible[off + 9] = 2f * (qy * qz - qx * qw) * e;
        cible[off + 10] = (1f - 2f * (qx * qx + qy * qy)) * e;
        cible[off + 11] = 0f;
        cible[off + 12] = x; cible[off + 13] = y; cible[off + 14] = z; cible[off + 15] = 1f;
    }

    private void MajGpuInstances(TamponGpuInstancesD3d gpu, float[] nouveau, int nbNouveau, bool estStatique)
    {
        if (nbNouveau <= 0) { gpu.Nb = 0; return; }
        var aRedim = gpu.Buffer is null || nbNouveau > gpu.Cap || (!estStatique && gpu.Statique);
        if (aRedim)
        {
            var nCap = Math.Max(16, gpu.Cap);
            while (nCap < nbNouveau) nCap *= 2;
            gpu.Buffer?.Dispose();
            gpu.Copie = new float[nCap * 16];
            Array.Copy(nouveau, 0, gpu.Copie, 0, nbNouveau * 16);
            gpu.Cap = nCap;
            gpu.Statique = estStatique;
            gpu.Nb = nbNouveau;
            if (estStatique)
            {
                gpu.Buffer = appareil!.CreateBuffer(gpu.Copie, new BufferDescription((uint)(nCap * 64), BindFlags.VertexBuffer, ResourceUsage.Default, CpuAccessFlags.None));
            }
            else
            {
                gpu.Buffer = appareil!.CreateBuffer(new BufferDescription((uint)(nCap * 64), BindFlags.VertexBuffer, ResourceUsage.Dynamic, CpuAccessFlags.Write));
                var m = ctx!.Map(gpu.Buffer, 0, MapMode.WriteDiscard);
                try { Marshal.Copy(nouveau, 0, m.DataPointer, nbNouveau * 16); }
                finally { ctx.Unmap(gpu.Buffer, 0); }
            }
            return;
        }
        var identique = nbNouveau == gpu.Nb;
        if (identique)
        {
            for (var i = 0; i < nbNouveau * 16; i++)
            {
                if (nouveau[i] != gpu.Copie[i]) { identique = false; break; }
            }
        }
        if (identique) return;
        if (gpu.Statique)
        {
            gpu.Buffer?.Dispose();
            gpu.Statique = false;
            gpu.Buffer = appareil!.CreateBuffer(new BufferDescription((uint)(gpu.Cap * 64), BindFlags.VertexBuffer, ResourceUsage.Dynamic, CpuAccessFlags.Write));
        }
        var map = ctx!.Map(gpu.Buffer!, 0, MapMode.WriteDiscard);
        try { Marshal.Copy(nouveau, 0, map.DataPointer, nbNouveau * 16); }
        finally { ctx.Unmap(gpu.Buffer!, 0); }
        Array.Copy(nouveau, 0, gpu.Copie, 0, nbNouveau * 16);
        gpu.Nb = nbNouveau;
    }

    private void PreparerLotInstances(LotInstancesD3d lot, object? source, Modele3dHumalis modP, Modele3dHumalis? modL, Forme3dJeu f, double[] o, float[] vp, double porteeOmbres)
    {
        var fiches = source as System.Collections.IList;
        var n = fiches?.Count ?? 0;
        if (n > lot.Cap)
        {
            var nCap = Math.Max(16, lot.Cap);
            while (nCap < n) nCap *= 2;
            var nc = new float[nCap * 7]; var nm = new float[nCap * 16]; var nl = new byte[nCap];
            Array.Copy(lot.Champs, 0, nc, 0, lot.NbSource * 7);
            Array.Copy(lot.Matrices, 0, nm, 0, lot.NbSource * 16);
            Array.Copy(lot.EtatLod, 0, nl, 0, lot.NbSource);
            lot.Champs = nc; lot.Matrices = nm; lot.EtatLod = nl;
            lot.BufP = new float[nCap * 16]; lot.BufL = new float[nCap * 16];
            lot.BufOP = new float[nCap * 16]; lot.BufOL = new float[nCap * 16];
            lot.Cap = nCap;
        }
        var recalc = 0;
        var tailleChangee = n != lot.NbSource;
        for (var i = 0; i < n; i++)
        {
            var it = fiches![i];
            var x = (float)V.N(V.Champ(it, "x"));
            var y = (float)V.N(V.Champ(it, "y"));
            var z = (float)V.N(V.Champ(it, "z"));
            var rx = (float)V.N(V.Champ(it, "rx"));
            var ryBrut = V.Champ(it, "ry");
            var ry = (float)V.N(ryBrut ?? V.Champ(it, "rotation"));
            var rz = (float)V.N(V.Champ(it, "rz"));
            var eBrut = V.Champ(it, "echelle");
            var e = eBrut is null ? 1f : (float)V.N(eBrut);
            var b = i * 7;
            if (i >= lot.NbSource || lot.Champs[b] != x || lot.Champs[b + 1] != y || lot.Champs[b + 2] != z || lot.Champs[b + 3] != rx || lot.Champs[b + 4] != ry || lot.Champs[b + 5] != rz || lot.Champs[b + 6] != e)
            {
                lot.Champs[b] = x; lot.Champs[b + 1] = y; lot.Champs[b + 2] = z;
                lot.Champs[b + 3] = rx; lot.Champs[b + 4] = ry; lot.Champs[b + 5] = rz; lot.Champs[b + 6] = e;
                EcrireMatriceInstanceCs(lot.Matrices, i * 16, x, y, z, rx, ry, rz, e);
                if (i >= lot.NbSource) lot.EtatLod[i] = 0;
                recalc++;
            }
        }
        lot.NbSource = n;
        if (lot.InitFait && (tailleChangee || recalc > 0)) lot.Statique = false;
        var portee = Math.Max(0.1d, f.PorteeInstances);
        var seuil = modL is not null && f.DistanceLointain > 0d ? f.DistanceLointain : 0d;
        var pOmb = f.SansOmbre ? 0d : Math.Min(portee, porteeOmbres);
        var camChangee = !lot.InitFait || portee != lot.Portee || seuil != lot.Seuil || pOmb != lot.POmb;
        if (!camChangee) for (var k = 0; k < 3; k++) if (Math.Abs(lot.Oeil[k] - o[k]) > 0.000001d) { camChangee = true; break; }
        if (!camChangee) for (var k = 0; k < 16; k++) if (Math.Abs(lot.Vp[k] - vp[k]) > 0.000001f) { camChangee = true; break; }
        if (lot.InitFait && !tailleChangee && recalc == 0 && !camChangee) return;
        if (lot.InitFait && camChangee) lot.Statique = false;
        lot.InitFait = true;
        Array.Copy(o, 0, lot.Oeil, 0, 3);
        Array.Copy(vp, 0, lot.Vp, 0, 16);
        lot.Portee = portee; lot.Seuil = seuil; lot.POmb = pOmb;
        var plans = PlansFrustumD3d(vp);
        var cb = modP.CentreBoite; var rb = modP.RayonBoite;
        int nbP = 0, nbL = 0, nbOP = 0, nbOL = 0;
        for (var i = 0; i < n; i++)
        {
            var baseIdx = i * 16;
            var eVal = Math.Abs(lot.Champs[i * 7 + 6]);
            var cx = lot.Matrices[baseIdx] * cb[0] + lot.Matrices[baseIdx + 4] * cb[1] + lot.Matrices[baseIdx + 8] * cb[2] + lot.Matrices[baseIdx + 12];
            var cy = lot.Matrices[baseIdx + 1] * cb[0] + lot.Matrices[baseIdx + 5] * cb[1] + lot.Matrices[baseIdx + 9] * cb[2] + lot.Matrices[baseIdx + 13];
            var cz = lot.Matrices[baseIdx + 2] * cb[0] + lot.Matrices[baseIdx + 6] * cb[1] + lot.Matrices[baseIdx + 10] * cb[2] + lot.Matrices[baseIdx + 14];
            var rMonde = (double)(rb * eVal);
            double dx = cx - o[0], dy = cy - o[1], dz = cz - o[2];
            var dist = Math.Sqrt(dx * dx + dy * dy + dz * dz);
            if (dist - rMonde > portee) continue;
            var loin = false;
            if (seuil > 0d)
            {
                bool? prev = lot.EtatLod[i] == 0 ? (bool?)null : (lot.EtatLod[i] == 2);
                loin = ChoisirLodCs(dist, seuil, prev);
                lot.EtatLod[i] = loin ? (byte)2 : (byte)1;
            }
            if (pOmb > 0d && dist - rMonde <= pOmb)
            {
                if (loin) { Array.Copy(lot.Matrices, baseIdx, lot.BufOL, nbOL * 16, 16); nbOL++; }
                else { Array.Copy(lot.Matrices, baseIdx, lot.BufOP, nbOP * 16, 16); nbOP++; }
            }
            var dedans = true;
            var rF = (float)rMonde;
            foreach (var pl in plans)
            {
                if (pl[0] * cx + pl[1] * cy + pl[2] * cz + pl[3] < -rF) { dedans = false; break; }
            }
            if (!dedans) continue;
            if (loin) { Array.Copy(lot.Matrices, baseIdx, lot.BufL, nbL * 16, 16); nbL++; }
            else { Array.Copy(lot.Matrices, baseIdx, lot.BufP, nbP * 16, 16); nbP++; }
        }
        MajGpuInstances(lot.GpuP, lot.BufP, nbP, lot.Statique);
        MajGpuInstances(lot.GpuL, lot.BufL, nbL, lot.Statique);
        MajGpuInstances(lot.GpuOP, lot.BufOP, nbOP, lot.Statique);
        MajGpuInstances(lot.GpuOL, lot.BufOL, nbOL, lot.Statique);
    }

    private void Rendre(int l, int h, List<Forme3dJeu> liste, Dictionary<string, Materiau3dJeu> mats)
    {
        // @mesures:debut
        var tDessin = mesurer ? MesuresHumalis.MaintenantMs() : 0;
        var appelsMesures = 0;
        var trianglesMesures = 0;
        // @mesures:fin
        var mesurerR3 = mesurer && imagesR3++ % 30 == 29; // @r3mesures
        var c = ctx!;
        var (o, cibleCam, champ) = CameraDe(liste);
        Camera = (o, cibleCam);
        Camera3dHumalis.SonPas?.Invoke(this, liste, o, cibleCam);
        var vp = M3.Multiplier(M3.Perspective(champ, largeur / hauteur, 0.1, 1000), M3.Regarder(o, cibleCam));
        vueProjection = vp;
        var invVp = M3.Inverser(vp);

        var cielForme = liste.FirstOrDefault(f => f.Genre == "ciel");
        var brouillard = liste.FirstOrDefault(f => f.Genre == "brouillard");
        var soleil = liste.FirstOrDefault(f => f.Genre == "soleil");
        var lumieres = liste.Where(f => f.Genre == "lum").Take(${LUMIERES_MAX}).ToList();
        var studioTampon = Matiere3dHumalis.PreparerStudio(liste); // @studio
        var ambiante = liste.FirstOrDefault(f => f.Genre == "amb");

        sondes?.Heure(cielForme?.Heure ?? 12, ctx!); // @indirecte
        var eaux = liste.Where(f => f.Genre == "eau").ToList(); // @eau
        var cielPhys = cielForme?.Heure is double heure ? M3.EtatCielPhysique(heure) : ((double[] VersSoleil, double[] DirLumiere, float[] CouleurSoleil, float ForceSoleil, float[] Ambiante, float[] Horizon)?)null;
        var pano = cielForme?.CielImage is string ciNom ? CielDe(ciNom) : null;

        var dir = M3.Unite(soleil is not null ? new[] { soleil.Dx, soleil.Dy, soleil.Dz } : cielPhys is not null ? cielPhys.Value.DirLumiere : new[] { 1.0, -1, -0.5 });
        var force = (float)(soleil is not null ? Math.Max(0, soleil.I ?? 3) : cielPhys is not null ? cielPhys.Value.ForceSoleil : lumieres.Count == 0 ? 3 : 0); // @!studio
        var force = (float)(soleil is not null ? Math.Max(0, soleil.I ?? 3) : cielPhys is not null ? cielPhys.Value.ForceSoleil : (lumieres.Count == 0 && studioTampon[0] == 0) ? 3 : 0); // @studio
        var cs = soleil is not null ? M3.Lineaire(soleil.Couleur, new float[] { 1, 1, 1 }) : cielPhys is not null ? cielPhys.Value.CouleurSoleil : new float[] { 1, 1, 1 };
        float[] ca;
        if (ambiante is not null)
        {
            var fa = (float)Math.Max(0, Math.Min(1, ambiante.I ?? 0.2));
            var col = M3.Lineaire(ambiante.Couleur, new float[] { 1, 1, 1 });
            ca = new[] { col[0] * fa, col[1] * fa, col[2] * fa };
        }
        else ca = cielPhys is not null ? cielPhys.Value.Ambiante : pano is not null ? pano.Value.Ambiante : new[] { 0.15f, 0.15f, 0.15f };
        var tNoyau = mesurerR3 && cielForme?.Heure is not null && sondes?.SuitLeSoleil == true ? AttendreR3() : 0; // @r3mesures // @suitsoleil
        if (cielForme?.Heure is double hSuivi) sondes?.Suivre(ctx!, hSuivi, dir, new[] { cs[0] * force, cs[1] * force, cs[2] * force }, (float)Math.Max(0, Math.Min(1, cielForme.Nuages))); // @suitsoleil
        if (tNoyau > 0) NoterR3("indirecte", tNoyau); // @r3mesures // @suitsoleil

        var temps = pas / 60f;
        tempsVent = temps; // @vent
        // Évaluation des poses d'animation une seule fois par image (partagée entre ombres et couleur).
        var dtAnim = dernierPasAnim < 0 ? 0f : Math.Max(0f, (pas - dernierPasAnim) / 60f);
        dernierPasAnim = pas;
        var posesParForme = new Dictionary<int, (string Nom, Modele3dHumalis Modele, float[][] Mondes)>();
        var lotsParForme = new Dictionary<int, (LotInstancesD3d Lot, Modele3dHumalis ModP, string NomP, float[][] MondesP, Modele3dHumalis? ModL, string? NomL, float[][]? MondesL)>();
        var rangsModeles = new Dictionary<string, int>();
        var rangsLots = new Dictionary<string, int>();
        var porteeOmbres = soleil is { Ombres: true } ? Math.Max(5d, soleil.PorteeOmbres ?? 60d) : 0d;
        for (var idx = 0; idx < liste.Count; idx++)
        {
            var fm = liste[idx];
            if (fm.Genre is ("mod" or "veh") && fm.Modele is string nomMod)
            {
                var rang = rangsModeles.TryGetValue(nomMod, out var rg) ? rg : 0;
                rangsModeles[nomMod] = rang + 1;
                var nomChoisi = nomMod;
                if (fm.Genre == "mod" && fm.ModeleLointain is string nomLoin && fm.DistanceLointain > 0d)
                {
                    var cleLod = $"{nomMod}|{nomLoin}#{rang}";
                    double dx = fm.X - o[0], dy = fm.Y - o[1], dz = fm.Z - o[2];
                    var dist = Math.Sqrt(dx * dx + dy * dy + dz * dz);
                    var loin = ChoisirLodCs(dist, fm.DistanceLointain, lods.TryGetValue(cleLod, out var pv) ? (bool?)pv : null);
                    lods[cleLod] = loin;
                    if (loin && ModeleDe(nomLoin) is not null) nomChoisi = nomLoin;
                }
                if (ModeleDe(nomChoisi) is not Modele3dHumalis mod) continue;
                var cleAnim = $"{nomChoisi}#{rang}";
                if (!anims.TryGetValue(cleAnim, out var etatAnim)) anims[cleAnim] = etatAnim = new Modele3dHumalis.EtatAnimModele();
                posesParForme[idx] = (nomChoisi, mod, mod.Evaluer(fm, dtAnim, etatAnim));
            }
            else if (fm.Genre == "mods" && fm.Modele is string nomInst && ModeleDe(nomInst) is Modele3dHumalis modP)
            {
                var modL = fm.ModeleLointain is string nl ? ModeleDe(nl) : null;
                var rang = rangsLots.TryGetValue(nomInst, out var rg) ? rg : 0;
                rangsLots[nomInst] = rang + 1;
                var cleLot = $"{fm.ProprietaireZone}|{nomInst}|{fm.ModeleLointain ?? ""}#{rang}";
                if (!lotsInstances.TryGetValue(cleLot, out var lot)) lotsInstances[cleLot] = lot = new LotInstancesD3d();
                AcquerirRessource(fm.ProprietaireZone, "lot", cleLot);
                PreparerLotInstances(lot, fm.SourceInstances, modP, modL, fm, o, vp, porteeOmbres);
                lotsParForme[idx] = (lot, modP, nomInst, modP.Poses(null, 0), modL, fm.ModeleLointain, modL?.Poses(null, 0));
            }
        }

        // Passe profondeur des ombres (3 cascades) : exécutée uniquement si le soleil demande « ombres ».
        (float[][] Matrices, float[] Coupes)? cascades = null;
        if (soleil is { Ombres: true })
        {
            PreparerOmbres();
            cascades = M3.MatricesCascadesD3d(o, cibleCam, champ, largeur / hauteur, dir, soleil.PorteeOmbres ?? 60);
            c.PSSetShaderResource(1, null!);
            c.RSSetViewport(new Vortice.Mathematics.Viewport(${entierCs(TAILLE_OMBRE)}, ${entierCs(TAILLE_OMBRE)}));
            c.RSSetState(rasterOmbre);
            c.OMSetDepthStencilState(avecProfondeur);
            c.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
            c.PSSetShader(null);
            c.VSSetConstantBuffer(0, cbObjet);
            c.VSSetConstantBuffer(3, cbOs);
            for (var k = 0; k < ${entierCs(CASCADES_OMBRES)}; k++)
            {
                c.ClearDepthStencilView(vuesOmbre![k], DepthStencilClearFlags.Depth, 1, 0);
                c.OMSetRenderTargets(Array.Empty<ID3D11RenderTargetView>(), vuesOmbre[k]);
                var matL = cascades.Value.Matrices[k];
                var ombrePipe = 0;
                c.IASetInputLayout(disposition);
                c.VSSetShader(vsOmbre);
                c.PSSetShader(null);
                // Le nuanceur d'ombre d'un dessin (genre 0 formes, 1 peau, 2 instances) : un matériau découpé lit l'alpha de son image.
                void ActiverOmbre(Matiere3dHumalis? mt, int genre)
                {
                    var code = mt is not null && mt.Decoupe ? 10 + genre : genre;
                    if (ombrePipe != code)
                    {
                        ombrePipe = code;
                        c.IASetInputLayout(code switch { 1 => dispositionPeau, 2 => dispositionInstances, 10 => dispositionMatiere, 11 => dispositionMatierePeau, 12 => dispositionMatiereInstances, _ => disposition });
                        c.VSSetShader(code switch { 1 => vsOmbrePeau, 2 => vsOmbreInstances, 10 => vsOmbreDecoupe, 11 => vsOmbreDecoupePeau, 12 => vsOmbreDecoupeInstances, _ => vsOmbre });
                        c.PSSetShader(code >= 10 ? psOmbreDecoupe : null);
                    }
                    if (code >= 10 && mt is not null)
                    {
                        c.UpdateSubresource<float>(mt.Valeurs, cbMatiere!); // @!fines
                        c.UpdateSubresource<float>(mt.Fine ? mt.Valeurs[..${TAILLE_MATIERE * 4}] : mt.Valeurs, cbMatiere!); // @fines
                        c.PSSetConstantBuffer(4, cbMatiere);
                        c.PSSetShaderResource(0, (mt.Texture ?? blanc)!);
                        c.PSSetSampler(0, echantillon);
                    }
                }
                // @vent:debut
                // L'ombre d'un modèle avec feuillage (choix C18 : les ombres plient aussi) : le nuanceur d'ombre choisi, dans sa variante « vent ».
                void OmbreVent(Matiere3dHumalis? mt, bool instances, (float[] Reglages, ID3D11ShaderResourceView? Plie) v)
                {
                    var decoupe = mt is not null && mt.Decoupe;
                    if (VsVent(decoupe, decoupe ? (instances ? "ombreSommetsInstancesDecoupe" : "ombreSommetsDecoupe") : (instances ? "ombreSommetsInstances" : "ombreSommets")) is ID3D11VertexShader vsV) { c.VSSetShader(vsV); ombrePipe = -1; }
                    LierVent(c, v);
                }
                // @vent:fin
                for (var numero = 0; numero < liste.Count; numero++)
                {
                    var f = liste[numero];
                    if (f.SansOmbre) continue;
                    var position = new[] { (float)f.X, (float)f.Y, (float)f.Z };
                    var rotation = (f.Ph == 1 ? monde?.Orientation(numero) : null) ?? M3.Quaternion(f.Rx, f.Ry, f.Rz);
                    var e = (float)f.E;
                    if (f.Genre is "cube" or "sphere" or "plan")
                    {
                        // Un transparent ne projette pas d'ombre ; un matériau découpé la découpe comme son image.
                        var mt = MatiereMain(f.Materiau is string nmO && mats.TryGetValue(nmO, out var mmO) ? mmO : null, new[] { 1f, 1f, 1f }, f.ProprietaireZone);
                        if (mt?.Mode == 2) continue;
                        ActiverOmbre(mt, 0);
                        var taille = f.Genre == "sphere" ? new[] { (float)f.R, (float)f.R, (float)f.R } : new[] { (float)f.L, f.Genre == "plan" ? 1 : (float)f.H, (float)f.P };
                        var modeleMat = M3.TRS(position, rotation, taille.Select(t => t * e).ToArray());
                        c.UpdateSubresource<float>(modeleMat.Concat(matL).Concat(M3.Identite).ToArray(), cbObjet!);
                        var g = mt is not null ? TamponR1(f.Genre) : tampons[f.Genre];
                        c.IASetVertexBuffers(0, new[] { g.P, g.N, g.U }, new uint[] { 12, 12, mt is not null ? 16u : 8u }, new uint[] { 0, 0, 0 });
                        c.IASetIndexBuffer(g.I, Format.R32_UInt, 0);
                        c.DrawIndexed((uint)g.Nombre, 0, 0);
                        appelsMesures++; trianglesMesures += g.Nombre / 3; // @mesures
                    }
                    else if (f.Genre is "mod" or "veh" && posesParForme.TryGetValue(numero, out var info))
                    {
                        var (nom, modele, mondes) = info;
                        var racine = M3.TRS(position, rotation, new[] { e, e, e });
                        for (var i = 0; i < modele.Noeuds.Count; i++)
                        {
                            var noeud = modele.Noeuds[i];
                            if (noeud.Maillage is not int maillage || maillage >= modele.Primitives.Count) continue;
                            for (var kk = 0; kk < modele.Primitives[maillage].Count; kk++)
                            {
                                var p = modele.Primitives[maillage][kk];
                                var mt = MatiereModele(modele, nom, p.Materiau, f.ProprietaireZone);
                                if (mt?.Mode == 2) continue;
                                var r1 = mt is not null ? "#r1" : "";
                                var pasUv = mt is not null ? 16u : 8u;
                                if (noeud.Peau is int peau && p.J is not null && p.W is not null)
                                {
                                    var cleP = $"{nom}#{maillage}#{kk}#peau{r1}";
                                    if (!tamponsPeau.TryGetValue(cleP, out var tp)) tamponsPeau[cleP] = tp = TamponPeau(p.P, p.N, mt is not null ? Matiere3dHumalis.Uv4(p.U, p.U2) : p.U, p.J, p.W, p.I);
                                    ActiverOmbre(mt, 1);
                                    modele.MatricesOs(peau, mondes, tamponOs);
                                    c.UpdateSubresource<float>(tamponOs, cbOs!);
                                    c.UpdateSubresource<float>(racine.Concat(matL).Concat(M3.Identite).ToArray(), cbObjet!);
                                    c.IASetVertexBuffers(0, new[] { tp.P, tp.N, tp.U, tp.J, tp.W }, new uint[] { 12, 12, pasUv, 16, 16 }, new uint[] { 0, 0, 0, 0, 0 });
                                    c.IASetIndexBuffer(tp.I, Format.R32_UInt, 0);
                                    c.DrawIndexed((uint)tp.Nombre, 0, 0);
                                    appelsMesures++; trianglesMesures += tp.Nombre / 3; // @mesures
                                }
                                else
                                {
                                    var cle = $"{nom}#{maillage}#{kk}{r1}";
                                    if (!tampons.TryGetValue(cle, out var t)) tampons[cle] = t = Tampon(p.P, p.N, mt is not null ? Matiere3dHumalis.Uv4(p.U, p.U2) : p.U, p.I, false);
                                    ActiverOmbre(mt, 0);
                                    if (VentDe(f, modele, p, cle, position, e) is { } ventO) OmbreVent(mt, false, ventO); // @vent
                                    c.UpdateSubresource<float>(M3.Multiplier(racine, mondes[i]).Concat(matL).Concat(M3.Identite).ToArray(), cbObjet!);
                                    c.IASetVertexBuffers(0, new[] { t.P, t.N, t.U }, new uint[] { 12, 12, pasUv }, new uint[] { 0, 0, 0 });
                                    c.IASetIndexBuffer(t.I, Format.R32_UInt, 0);
                                    c.DrawIndexed((uint)t.Nombre, 0, 0);
                                    appelsMesures++; trianglesMesures += t.Nombre / 3; // @mesures
                                }
                            }
                        }
                    }
                    else if (f.Genre == "mods" && lotsParForme.TryGetValue(numero, out var infoLotO))
                    {
                        void TracerOmbreLot(Modele3dHumalis? mod, string? nomMod, float[][]? mondes, TamponGpuInstancesD3d gpu)
                        {
                            if (mod is null || nomMod is null || mondes is null || gpu.Buffer is null || gpu.Nb <= 0) return;
                            for (var i = 0; i < mod.Noeuds.Count; i++)
                            {
                                var noeud = mod.Noeuds[i];
                                if (noeud.Maillage is not int maillage || maillage >= mod.Primitives.Count) continue;
                                c.UpdateSubresource<float>(mondes[i].Concat(matL).Concat(M3.Identite).ToArray(), cbObjet!);
                                for (var kk = 0; kk < mod.Primitives[maillage].Count; kk++)
                                {
                                    var p = mod.Primitives[maillage][kk];
                                    var mt = MatiereModele(mod, nomMod, p.Materiau, f.ProprietaireZone);
                                    if (mt?.Mode == 2) continue;
                                    ActiverOmbre(mt, 2);
                                    var cle = $"{nomMod}#{maillage}#{kk}" + (mt is not null ? "#r1" : "");
                                    if (!tampons.TryGetValue(cle, out var t)) tampons[cle] = t = Tampon(p.P, p.N, mt is not null ? Matiere3dHumalis.Uv4(p.U, p.U2) : p.U, p.I, false);
                                    if (VentDe(f, mod, p, cle, null, 1f) is { } ventO) OmbreVent(mt, true, ventO); // @vent
                                    c.IASetVertexBuffers(0, new[] { t.P, t.N, t.U, gpu.Buffer }, new uint[] { 12, 12, mt is not null ? 16u : 8u, 64 }, new uint[] { 0, 0, 0, 0 });
                                    c.IASetIndexBuffer(t.I, Format.R32_UInt, 0);
                                    c.DrawIndexedInstanced((uint)t.Nombre, (uint)gpu.Nb, 0, 0, 0);
                                    appelsMesures++; trianglesMesures += (t.Nombre / 3) * gpu.Nb; // @mesures
                                }
                            }
                        }
                        TracerOmbreLot(infoLotO.ModP, infoLotO.NomP, infoLotO.MondesP, infoLotO.Lot.GpuOP);
                        TracerOmbreLot(infoLotO.ModL, infoLotO.NomL, infoLotO.MondesL, infoLotO.Lot.GpuOL);
                    }
                    else if (f.Genre == "terrain" && f.Terrain is string nomTerr && TuilesTerrain(nomTerr, f.L, f.P, f.H) is List<TuileGpu> tuilesO)
                    {
                        ActiverOmbre(null, 0);
                        var matT = M3.TRS(position, new[] { 0f, 0f, 0f, 1f }, new[] { 1f, 1f, 1f });
                        c.UpdateSubresource<float>(matT.Concat(matL).Concat(M3.Identite).ToArray(), cbObjet!);
                        var distMax = Math.Max(f.L, f.P);
                        c.RSSetState(rasterOmbreTerrain);
                        foreach (var tuile in tuilesO)
                        {
                            var d = Math.Sqrt((f.X + tuile.Cx - o[0]) * (f.X + tuile.Cx - o[0]) + (f.Y + tuile.Cy - o[1]) * (f.Y + tuile.Cy - o[1]) + (f.Z + tuile.Cz - o[2]) * (f.Z + tuile.Cz - o[2]));
                            var lod = d > distMax * 0.7d ? tuile.Niveaux.Count - 1 : d > distMax * 0.35d ? Math.Min(1, tuile.Niveaux.Count - 1) : 0;
                            var nv = tuile.Niveaux[lod];
                            c.IASetVertexBuffers(0, new[] { nv.P, nv.N, nv.U }, new uint[] { 12, 12, 8 }, new uint[] { 0, 0, 0 });
                            c.IASetIndexBuffer(nv.I, Format.R32_UInt, 0);
                            c.DrawIndexed((uint)nv.NbSurface, 0, 0);
                            appelsMesures++; trianglesMesures += nv.NbSurface / 3; // @mesures
                        }
                        c.RSSetState(rasterOmbre);
                    }
                }
            }
        }

        var fondTexte = fond?.Invoke();
        var fondRVB = fondTexte is null ? null : JeuHumalis.Pinceau(fondTexte) as SolidColorBrush;
        c.ClearRenderTargetView(vueCible!, fondRVB is null ? new Vortice.Mathematics.Color4(0, 0, 0, ciel || cielForme is not null ? 1 : 0) : new Vortice.Mathematics.Color4(fondRVB.Color.R / 255f, fondRVB.Color.G / 255f, fondRVB.Color.B / 255f, 1));
        c.ClearDepthStencilView(vueProfondeur!, DepthStencilClearFlags.Depth, 1, 0);
        c.OMSetRenderTargets(vueCible!, vueProfondeur);
        c.RSSetViewport(new Vortice.Mathematics.Viewport(l, h));
        // @realiste:debut
        // Le rendu réaliste : la scène est dessinée dans sa texture en haute dynamique (le fond en lumière linéaire).
        if (chaine is not null)
        {
            var fondLin = fondRVB is null ? new[] { 0f, 0f, 0f, ciel || cielForme is not null ? 1f : 0f } : new[] { (float)Math.Pow(fondRVB.Color.R / 255.0, 2.2), (float)Math.Pow(fondRVB.Color.G / 255.0, 2.2), (float)Math.Pow(fondRVB.Color.B / 255.0, 2.2), 1f };
            var mesurerChaine = mesurer; // @mesures
            var mesurerChaine = false; // @!mesures
            chaine.Commencer(l, h, fondLin, mesurerChaine);
        }
        // @realiste:fin
        c.RSSetState(raster);
        c.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
        var soleilVers = cielPhys is not null ? cielPhys.Value.VersSoleil : new[] { -dir[0], -dir[1], -dir[2] };
        var nuagesVal = (float)Math.Clamp(cielForme?.Nuages ?? 0, 0, 1);
        if (pano is not null || cielPhys is not null || ciel)
        {
            var cp = new float[28];
            Array.Copy(invVp, 0, cp, 0, 16);
            cp[16] = (float)o[0]; cp[17] = (float)o[1]; cp[18] = (float)o[2];
            cp[20] = (float)soleilVers[0]; cp[21] = (float)soleilVers[1]; cp[22] = (float)soleilVers[2];
            cp[24] = pano is not null ? 2f : cielPhys is not null ? 1f : 0f; cp[25] = nuagesVal;
            c.UpdateSubresource<float>(cp, cbCiel!);
            c.OMSetDepthStencilState(sansProfondeur);
            c.IASetInputLayout(null);
            c.VSSetShader(vsCiel);
            c.PSSetShader(psCiel);
            c.PSSetConstantBuffer(2, cbCiel);
            c.PSSetSampler(0, echantillon);
            c.PSSetShaderResource(2, (pano?.Fond ?? cubeVideSrv)!);
            c.Draw(3, 0);
            appelsMesures++; trianglesMesures += 1; // @mesures
        }
        var baseOmbres = (6 + 2 * ${entierCs(LUMIERES_MAX)}) * 4;
        var lum = new float[(13 + 2 * ${entierCs(LUMIERES_MAX)} + 4 * ${entierCs(CASCADES_OMBRES)}) * 4];
        lum[0] = (float)o[0]; lum[1] = (float)o[1]; lum[2] = (float)o[2];
        lum[12] = (float)dir[0]; lum[13] = (float)dir[1]; lum[14] = (float)dir[2];
        lum[16] = cs[0] * force; lum[17] = cs[1] * force; lum[18] = cs[2] * force;
        lum[20] = ca[0]; lum[21] = ca[1]; lum[22] = ca[2];
        if (sondes is not null && ambiante is null) { lum[20] = 0; lum[21] = 0; lum[22] = 0; } // @indirecte
        for (var k = 0; k < lumieres.Count; k++)
        {
            var li = lumieres[k];
            lum[24 + k * 4] = (float)li.X; lum[25 + k * 4] = (float)li.Y; lum[26 + k * 4] = (float)li.Z; lum[27 + k * 4] = (float)Math.Max(0.01, li.Portee);
            var cl = M3.Lineaire(li.Couleur, new float[] { 1, 1, 1 });
            var ki = (float)Math.Max(0, li.I ?? 10);
            lum[24 + ${entierCs(LUMIERES_MAX)} * 4 + k * 4] = cl[0] * ki; lum[25 + ${entierCs(LUMIERES_MAX)} * 4 + k * 4] = cl[1] * ki; lum[26 + ${entierCs(LUMIERES_MAX)} * 4 + k * 4] = cl[2] * ki;
        }
        var basePostOmbres = baseOmbres + ${entierCs(CASCADES_OMBRES)} * 16;
        if (cascades is not null)
        {
            for (var k = 0; k < ${entierCs(CASCADES_OMBRES)}; k++) Array.Copy(cascades.Value.Matrices[k], 0, lum, baseOmbres + k * 16, 16);
            Array.Copy(cascades.Value.Coupes, 0, lum, basePostOmbres, 4);
        }
        var horizonDefaut = pano?.Horizon ?? cielPhys?.Horizon ?? (ciel ? new[] { (float)Math.Pow(${doubleCs(CIEL.bas[0])}, 2.2d), (float)Math.Pow(${doubleCs(CIEL.bas[1])}, 2.2d), (float)Math.Pow(${doubleCs(CIEL.bas[2])}, 2.2d) } : new[] { 0.7f, 0.78f, 0.85f });
        var modeEnv = pano is not null ? 2f : cielPhys is not null ? 1f : 0f;
        if (brouillard is not null)
        {
            lum[basePostOmbres + 4] = (float)Math.Max(0, brouillard.Debut);
            lum[basePostOmbres + 5] = (float)Math.Max(0, brouillard.Fin);
            var bc = brouillard.Couleur is not null ? M3.Lineaire(brouillard.Couleur, horizonDefaut) : horizonDefaut;
            lum[basePostOmbres + 8] = bc[0]; lum[basePostOmbres + 9] = bc[1]; lum[basePostOmbres + 10] = bc[2];
        }
        else
        {
            lum[basePostOmbres + 8] = horizonDefaut[0]; lum[basePostOmbres + 9] = horizonDefaut[1]; lum[basePostOmbres + 10] = horizonDefaut[2];
        }
        lum[basePostOmbres + 6] = modeEnv;
        lum[basePostOmbres + 7] = nuagesVal;
        lum[basePostOmbres + 12] = (float)soleilVers[0]; lum[basePostOmbres + 13] = (float)soleilVers[1]; lum[basePostOmbres + 14] = (float)soleilVers[2];

        // La passe de couleur : la vue principale (avec ombres et brouillard), puis chaque vue de dessus dans sa case (I3).
        void PasseCouleur(float[] vp, double[] o, bool principale)
        {
            var pipeActif = 0;
            (float[] Reglages, ID3D11ShaderResourceView? Plie)? ventEnCours = null; // @vent
            if (principale && ecranLieux) chaine?.SortiesEcran(true); // @reflets // @realiste
            c.OMSetDepthStencilState(avecProfondeur);
            c.IASetInputLayout(disposition);
            c.VSSetShader(vs);
            c.PSSetShader(ps);
            c.VSSetConstantBuffer(0, cbObjet);
            c.VSSetConstantBuffer(3, cbOs);
            c.PSSetConstantBuffer(1, cbLumieres);
            if (cbStudio is not null) { c.UpdateSubresource<float>(studioTampon, cbStudio); c.PSSetConstantBuffer(9, cbStudio); } // @studio
            c.PSSetSampler(0, echantillon);
            c.PSSetSampler(1, echantillonOmbre);
            c.PSSetShaderResource(1, (cascades is not null ? ombreSrv : ombreVideSrv)!);
            c.PSSetShaderResource(2, (pano?.Reflets ?? cubeVideSrv)!);
            sondes?.Lier(c); // @indirecte
            if (Lieux) LierLieux(c, o); // @reflets
            c.RSSetState(principale ? raster : rasterDecoupe);
            lum[0] = (float)o[0]; lum[1] = (float)o[1]; lum[2] = (float)o[2];
            if (!principale) { lum[basePostOmbres + 4] = 0; lum[basePostOmbres + 5] = 0; }
            void RemplirMateriauRiche(
                float[] couleur, double metal, double rugosite, bool recoitOmbre,
                ID3D11ShaderResourceView? tex, ID3D11ShaderResourceView? relief, ID3D11ShaderResourceView? carteRug, double repetition,
                (float[] Couleur, double Metal, double Rugosite, ID3D11ShaderResourceView? Tex, ID3D11ShaderResourceView? Relief, ID3D11ShaderResourceView? CarteRug, double Repetition)? pente)
            {
                lum[4] = couleur[0]; lum[5] = couleur[1]; lum[6] = couleur[2]; lum[7] = 1;
                lum[8] = (float)Math.Max(0, Math.Min(1, metal)); lum[9] = (float)Math.Max(0, Math.Min(1, rugosite)); lum[10] = lumieres.Count; lum[11] = recoitOmbre && principale ? 1f : 0f;
                lum[basePostOmbres + 16] = (float)Math.Max(0.0001d, repetition);
                lum[basePostOmbres + 17] = relief is not null ? 1f : 0f;
                lum[basePostOmbres + 18] = pente is not null ? 1f : 0f;
                lum[basePostOmbres + 19] = pente?.Relief is not null ? 1f : 0f;
                if (pente is var (pc, pm, pr, pTex, pRel, pRug, pRep))
                {
                    lum[basePostOmbres + 20] = pc[0]; lum[basePostOmbres + 21] = pc[1]; lum[basePostOmbres + 22] = pc[2]; lum[basePostOmbres + 23] = 1f;
                    lum[basePostOmbres + 24] = (float)Math.Max(0, Math.Min(1, pm));
                    lum[basePostOmbres + 25] = (float)Math.Max(0, Math.Min(1, pr));
                    lum[basePostOmbres + 26] = (float)Math.Max(0.0001d, pRep);
                    lum[basePostOmbres + 27] = 0f;
                    c.PSSetShaderResource(5, (pTex ?? blanc)!);
                    c.PSSetShaderResource(6, (pRel ?? normaleNeutre)!);
                    c.PSSetShaderResource(7, (pRug ?? blanc)!);
                }
                else
                {
                    lum[basePostOmbres + 20] = 1f; lum[basePostOmbres + 21] = 1f; lum[basePostOmbres + 22] = 1f; lum[basePostOmbres + 23] = 1f;
                    lum[basePostOmbres + 24] = 0f; lum[basePostOmbres + 25] = 0.5f; lum[basePostOmbres + 26] = 1f; lum[basePostOmbres + 27] = 0f;
                    c.PSSetShaderResource(5, blanc!);
                    c.PSSetShaderResource(6, normaleNeutre!);
                    c.PSSetShaderResource(7, blanc!);
                }
                c.UpdateSubresource<float>(lum, cbLumieres!);
                c.PSSetShaderResource(0, (tex ?? blanc)!);
                c.PSSetShaderResource(3, (relief ?? normaleNeutre)!);
                c.PSSetShaderResource(4, (carteRug ?? blanc)!);
            }
            /// <summary>Les nuanceurs d'un dessin : ceux d'avant (0 formes, 1 peau, 2 instances), ou ceux de la matière (10 + genre), avec ses réglages et ses images.</summary>
            void Activer(int genre, Matiere3dHumalis? mt)
            {
                var code = mt is null ? genre : 10 + genre; // @!fines
                var code = mt is null ? genre : (mt.Fine ? 20 : 10) + genre; // @fines
                if (pipeActif != code)
                {
                    pipeActif = code;
                    c.IASetInputLayout(code switch { 1 => dispositionPeau, 2 => dispositionInstances, 10 => dispositionMatiere, 11 => dispositionMatierePeau, 12 => dispositionMatiereInstances, _ => disposition }); // @!fines
                    c.IASetInputLayout(code switch { 1 => dispositionPeau, 2 => dispositionInstances, 10 or 20 => dispositionMatiere, 11 or 21 => dispositionMatierePeau, 12 or 22 => dispositionMatiereInstances, _ => disposition }); // @fines
                    c.VSSetShader(code switch { 1 => vsPeau, 2 => vsInstances, 10 => vsMatiere, 11 => vsMatierePeau, 12 => vsMatiereInstances, _ => vs }); // @!fines
                    c.VSSetShader(code switch { 1 => vsPeau, 2 => vsInstances, 10 or 20 => vsMatiere, 11 or 21 => vsMatierePeau, 12 or 22 => vsMatiereInstances, _ => vs }); // @fines
                    c.PSSetShader(code >= 10 ? psMatiere : ps); // @!fines
                    c.PSSetShader(code >= 20 ? psMatiereFine : code >= 10 ? psMatiere : ps); // @fines
                }
                if (ventEnCours is not null && VsVent(code >= 10, code % 10 == 2 ? "sommetsInstancesHumalis" : "sommetsHumalis") is ID3D11VertexShader vsV) { c.VSSetShader(vsV); pipeActif = -1; } // @vent
                if (mt is not null)
                {
                    c.UpdateSubresource<float>(mt.Valeurs, cbMatiere!); // @!fines
                    c.PSSetConstantBuffer(4, cbMatiere); // @!fines
                    var cbM = mt.Fine ? cbMatiereFine : cbMatiere; // @fines
                    c.UpdateSubresource<float>(mt.Valeurs, cbM!); // @fines
                    c.PSSetConstantBuffer(4, cbM); // @fines
                    c.PSSetShaderResource(9, (mt.Lueur ?? blanc)!);
                    c.PSSetShaderResource(10, (mt.Occlusion ?? blanc)!);
                    // La réfraction (palier R4c) : la taille de la copie de la scène, son espace, et les axes de la caméra (tirés de la vue-projection). // @fines
                    if (mt.Refringent && copieRefraction is not null && vueFondRefraction is not null) { var dc = copieRefraction.Description; var lx = (float)Math.Sqrt(vp[0] * vp[0] + vp[4] * vp[4] + vp[8] * vp[8]); var ly = (float)Math.Sqrt(vp[1] * vp[1] + vp[5] * vp[5] + vp[9] * vp[9]); new[] { (float)dc.Width, (float)dc.Height, dc.Format == Format.R16G16B16A16_Float ? 1f : 0f, 1f, vp[0] / lx, vp[4] / lx, vp[8] / lx, 0f, vp[1] / ly, vp[5] / ly, vp[9] / ly, 0f }.CopyTo(mt.Valeurs, ${TAILLE_MATIERE * 4 + 16}); c.UpdateSubresource<float>(mt.Valeurs, cbMatiereFine!); c.PSSetShaderResource(16, vueFondRefraction); } // @fines
                }
            }
            void Tracer((ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer I, int Nombre) g, float[] modele, float[] couleur, double metal, double rugosite, ID3D11ShaderResourceView? tex, bool recoitOmbre, ID3D11ShaderResourceView? relief = null, ID3D11ShaderResourceView? carteRug = null, double repetition = 1.0, (float[] Couleur, double Metal, double Rugosite, ID3D11ShaderResourceView? Tex, ID3D11ShaderResourceView? Relief, ID3D11ShaderResourceView? CarteRug, double Repetition)? pente = null, Matiere3dHumalis? mt = null)
            {
                Activer(0, mt);
                if (ventEnCours is { } ventT) LierVent(c, ventT); // @vent
                c.UpdateSubresource<float>(modele.Concat(vp).Concat(M3.Normales(modele)).ToArray(), cbObjet!);
                RemplirMateriauRiche(couleur, metal, rugosite, recoitOmbre, tex, relief, carteRug, repetition, pente);
                c.IASetVertexBuffers(0, new[] { g.P, g.N, g.U }, new uint[] { 12, 12, mt is not null ? 16u : 8u }, new uint[] { 0, 0, 0 });
                c.IASetIndexBuffer(g.I, Format.R32_UInt, 0);
                c.DrawIndexed((uint)g.Nombre, 0, 0);
                appelsMesures++; trianglesMesures += g.Nombre / 3; // @mesures
            }
            void TracerPeau((ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer J, ID3D11Buffer W, ID3D11Buffer I, int Nombre) g, float[] modele, float[] couleur, double metal, double rugosite, ID3D11ShaderResourceView? tex, bool recoitOmbre, ID3D11ShaderResourceView? relief = null, ID3D11ShaderResourceView? carteRug = null, Matiere3dHumalis? mt = null)
            {
                Activer(1, mt);
                c.UpdateSubresource<float>(tamponOs, cbOs!);
                c.UpdateSubresource<float>(modele.Concat(vp).Concat(M3.Normales(modele)).ToArray(), cbObjet!);
                RemplirMateriauRiche(couleur, metal, rugosite, recoitOmbre, tex, relief, carteRug, 1.0, null);
                c.IASetVertexBuffers(0, new[] { g.P, g.N, g.U, g.J, g.W }, new uint[] { 12, 12, mt is not null ? 16u : 8u, 16, 16 }, new uint[] { 0, 0, 0, 0, 0 });
                c.IASetIndexBuffer(g.I, Format.R32_UInt, 0);
                c.DrawIndexed((uint)g.Nombre, 0, 0);
                appelsMesures++; trianglesMesures += g.Nombre / 3; // @mesures
            }
            void TracerInstances((ID3D11Buffer P, ID3D11Buffer N, ID3D11Buffer U, ID3D11Buffer I, int Nombre) g, float[] modele, ID3D11Buffer bufInst, int nbInst, float[] couleur, double metal, double rugosite, ID3D11ShaderResourceView? tex, bool recoitOmbre, ID3D11ShaderResourceView? relief = null, ID3D11ShaderResourceView? carteRug = null, Matiere3dHumalis? mt = null)
            {
                if (nbInst <= 0) return;
                Activer(2, mt);
                if (ventEnCours is { } ventT) LierVent(c, ventT); // @vent
                c.UpdateSubresource<float>(modele.Concat(vp).Concat(M3.Normales(modele)).ToArray(), cbObjet!);
                RemplirMateriauRiche(couleur, metal, rugosite, recoitOmbre, tex, relief, carteRug, 1.0, null);
                c.IASetVertexBuffers(0, new[] { g.P, g.N, g.U, bufInst }, new uint[] { 12, 12, mt is not null ? 16u : 8u, 64 }, new uint[] { 0, 0, 0, 0 });
                c.IASetIndexBuffer(g.I, Format.R32_UInt, 0);
                c.DrawIndexedInstanced((uint)g.Nombre, (uint)nbInst, 0, 0, 0);
                appelsMesures++; trianglesMesures += (g.Nombre / 3) * nbInst; // @mesures
            }
            ID3D11ShaderResourceView? TexRessource(string? nom, ID3D11ShaderResourceView? defaut = null, string zone = "__global__") =>
                nom is string nt ? TextureDe(nt, () => Medias.Adresse(nt) is Uri u ? File.ReadAllBytes(u.LocalPath) : null, defaut, zone) : null;
            // Les transparents de cette passe (palier R1) : dessinés après les opaques, triés ; vide sans transparence.
            var transparents = new List<(double Distance, bool DoubleFace, Action Dessiner)>();
            var refractionIci = false; // @fines
            double DistanceA(double[] p) => Math.Sqrt((p[0] - o[0]) * (p[0] - o[0]) + (p[1] - o[1]) * (p[1] - o[1]) + (p[2] - o[2]) * (p[2] - o[2]));
            for (var numero = 0; numero < liste.Count; numero++)
            {
                var f = liste[numero];
                var zProp = f.ProprietaireZone;
                var position = new[] { (float)f.X, (float)f.Y, (float)f.Z };
                // Un corps qui bouge (niveau 4) se dessine tourné comme lui.
                var rotation = (f.Ph == 1 ? monde?.Orientation(numero) : null) ?? M3.Quaternion(f.Rx, f.Ry, f.Rz);
                var e = (float)f.E;
                if (f.Genre is "cube" or "sphere" or "plan")
                {
                    var taille = f.Genre == "sphere" ? new[] { (float)f.R, (float)f.R, (float)f.R } : new[] { (float)f.L, f.Genre == "plan" ? 1 : (float)f.H, (float)f.P };
                    var mat = f.Materiau is string nm && mats.TryGetValue(nm, out var mm) ? mm : null;
                    var tex = TexRessource(mat?.Texture, null, zProp);
                    var relief = TexRessource(mat?.Relief, normaleNeutre, zProp);
                    var carteRug = TexRessource(mat?.CarteRugosite, null, zProp);
                    var rugVal = mat?.Rugosite ?? (mat?.CarteRugosite is not null ? 1.0 : 0.5);
                    var couleurF = M3.Lineaire(mat?.Couleur ?? f.Couleur, new[] { 0.8f, 0.8f, 0.8f });
                    var mt = MatiereMain(mat, couleurF, zProp);
                    var placement = M3.TRS(position, rotation, taille.Select(t => t * e).ToArray());
                    var g = mt is not null ? TamponR1(f.Genre) : tampons[f.Genre];
                    var recoit = !f.SansOmbre;
                    void DessinerForme() => Tracer(g, placement, couleurF, mat?.Metal ?? 0, rugVal, tex, recoit, relief, carteRug, mat?.Repetition ?? 1.0, null, mt);
                    if (mt?.Refringent == true) refractionIci = true; // @fines
                    if (mt?.Mode == 2) transparents.Add((DistanceA(new double[] { f.X, f.Y, f.Z }), true, DessinerForme));
                    else DessinerForme();
                }
                else if (f.Genre is "mod" or "veh" && posesParForme.TryGetValue(numero, out var info))
                {
                    var (nom, modele, mondes) = info;
                    AcquerirRessource(zProp, "modele", nom);
                    var racine = M3.TRS(position, rotation, new[] { e, e, e });
                    for (var i = 0; i < modele.Noeuds.Count; i++)
                    {
                        var noeud = modele.Noeuds[i];
                        if (noeud.Maillage is not int maillage || maillage >= modele.Primitives.Count) continue;
                        for (var k = 0; k < modele.Primitives[maillage].Count; k++)
                        {
                            var p = modele.Primitives[maillage][k];
                            var mat = p.Materiau >= 0 && p.Materiau < modele.Materiaux.Count ? modele.Materiaux[p.Materiau] : null;
                            var couleur = mat?.Couleur ?? new[] { 0.8f, 0.8f, 0.8f, 1 };
                            var tex = mat?.Texture is int idx ? TextureDe($"{nom}#image{idx}", () => idx < modele.Images.Count ? modele.Images[idx] : null, null, zProp) : null;
                            var relief = mat?.Relief is int idxR ? TextureDe($"{nom}#relief{idxR}", () => idxR < modele.Images.Count ? modele.Images[idxR] : null, normaleNeutre, zProp) : null;
                            var carteRug = mat?.CarteRugosite is int idxG ? TextureDe($"{nom}#rug{idxG}", () => idxG < modele.Images.Count ? modele.Images[idxG] : null, null, zProp) : null;
                            var mt = MatiereModele(modele, nom, p.Materiau, zProp);
                            var r1 = mt is not null ? "#r1" : "";
                            var recoit = !f.SansOmbre;
                            if (noeud.Peau is int peau && p.J is not null && p.W is not null)
                            {
                                var cleP = $"{nom}#{maillage}#{k}#peau{r1}";
                                if (!tamponsPeau.TryGetValue(cleP, out var tp)) tamponsPeau[cleP] = tp = TamponPeau(p.P, p.N, mt is not null ? Matiere3dHumalis.Uv4(p.U, p.U2) : p.U, p.J, p.W, p.I);
                                AcquerirRessource(zProp, "tamponPeau", cleP);
                                modele.MatricesOs(peau, mondes, tamponOs);
                                if (mt?.Mode == 2)
                                {
                                    // Les os sont recopiés : le tampon commun sert aux dessins suivants.
                                    var os = (float[])tamponOs.Clone();
                                    transparents.Add((DistanceA(Matiere3dHumalis.Centre(racine, p.P)), mt.DoubleFace, () => { Array.Copy(os, tamponOs, os.Length); TracerPeau(tp, racine, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, mt); }));
                                    if (mt?.Refringent == true) refractionIci = true; // @fines
                                }
                                else TracerPeau(tp, racine, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, mt);
                            }
                            else
                            {
                                var cle = $"{nom}#{maillage}#{k}{r1}";
                                if (!tampons.TryGetValue(cle, out var t)) tampons[cle] = t = Tampon(p.P, p.N, mt is not null ? Matiere3dHumalis.Uv4(p.U, p.U2) : p.U, p.I, false);
                                AcquerirRessource(zProp, "tampon", cle);
                                var placement = M3.Multiplier(racine, mondes[i]);
                                if (mt?.Refringent == true) refractionIci = true; // @fines
                                var vd = VentDe(f, modele, p, cle, position, e); // @vent
                                if (mt?.Mode == 2) transparents.Add((DistanceA(Matiere3dHumalis.Centre(placement, p.P)), mt.DoubleFace, () => Tracer(t, placement, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, 1.0, null, mt))); // @!vent
                                if (mt?.Mode == 2) transparents.Add((DistanceA(Matiere3dHumalis.Centre(placement, p.P)), mt.DoubleFace, () => { ventEnCours = vd; Tracer(t, placement, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, 1.0, null, mt); ventEnCours = null; })); // @vent
                                else Tracer(t, placement, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, 1.0, null, mt); // @!vent
                                else { ventEnCours = vd; Tracer(t, placement, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, 1.0, null, mt); ventEnCours = null; } // @vent
                            }
                        }
                    }
                }
                else if (f.Genre == "mods" && lotsParForme.TryGetValue(numero, out var infoLot))
                {
                    void TracerLot(Modele3dHumalis? mod, string? nomMod, float[][]? mondes, TamponGpuInstancesD3d gpu)
                    {
                        if (mod is null || nomMod is null || mondes is null || gpu.Buffer is null || gpu.Nb <= 0) return;
                        AcquerirRessource(zProp, "modele", nomMod);
                        for (var i = 0; i < mod.Noeuds.Count; i++)
                        {
                            var noeud = mod.Noeuds[i];
                            if (noeud.Maillage is not int maillage || maillage >= mod.Primitives.Count) continue;
                            for (var k = 0; k < mod.Primitives[maillage].Count; k++)
                            {
                                var p = mod.Primitives[maillage][k];
                                var mat = p.Materiau >= 0 && p.Materiau < mod.Materiaux.Count ? mod.Materiaux[p.Materiau] : null;
                                var couleur = mat?.Couleur ?? new[] { 0.8f, 0.8f, 0.8f, 1 };
                                var tex = mat?.Texture is int idx ? TextureDe($"{nomMod}#image{idx}", () => idx < mod.Images.Count ? mod.Images[idx] : null, null, zProp) : null;
                                var relief = mat?.Relief is int idxR ? TextureDe($"{nomMod}#relief{idxR}", () => idxR < mod.Images.Count ? mod.Images[idxR] : null, normaleNeutre, zProp) : null;
                                var carteRug = mat?.CarteRugosite is int idxG ? TextureDe($"{nomMod}#rug{idxG}", () => idxG < mod.Images.Count ? mod.Images[idxG] : null, null, zProp) : null;
                                var mt = MatiereModele(mod, nomMod, p.Materiau, zProp);
                                var cle = $"{nomMod}#{maillage}#{k}" + (mt is not null ? "#r1" : "");
                                if (!tampons.TryGetValue(cle, out var t)) tampons[cle] = t = Tampon(p.P, p.N, mt is not null ? Matiere3dHumalis.Uv4(p.U, p.U2) : p.U, p.I, false);
                                AcquerirRessource(zProp, "tampon", cle);
                                var monde = mondes[i];
                                var buf = gpu.Buffer;
                                var nb = gpu.Nb;
                                var recoit = !f.SansOmbre;
                                // Un lot transparent est trié d'un bloc, à la place de sa forme.
                                if (mt?.Refringent == true) refractionIci = true; // @fines
                                var vd = VentDe(f, mod, p, cle, null, 1f); // @vent
                                if (mt?.Mode == 2) transparents.Add((DistanceA(new double[] { f.X, f.Y, f.Z }), mt.DoubleFace, () => TracerInstances(t, monde, buf, nb, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, mt))); // @!vent
                                if (mt?.Mode == 2) transparents.Add((DistanceA(new double[] { f.X, f.Y, f.Z }), mt.DoubleFace, () => { ventEnCours = vd; TracerInstances(t, monde, buf, nb, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, mt); ventEnCours = null; })); // @vent
                                else TracerInstances(t, monde, buf, nb, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, mt); // @!vent
                                else { ventEnCours = vd; TracerInstances(t, monde, buf, nb, couleur, mat?.Metal ?? 0, mat?.Rugosite ?? 0.5, tex, recoit, relief, carteRug, mt); ventEnCours = null; } // @vent
                            }
                        }
                    }
                    TracerLot(infoLot.ModP, infoLot.NomP, infoLot.MondesP, infoLot.Lot.GpuP);
                    TracerLot(infoLot.ModL, infoLot.NomL, infoLot.MondesL, infoLot.Lot.GpuL);
                }
                else if (f.Genre == "terrain" && f.Terrain is string nomTerr && TuilesTerrain(nomTerr, f.L, f.P, f.H, zProp) is List<TuileGpu> tuiles)
                {
                    var mat = f.Materiau is string nm && mats.TryGetValue(nm, out var mm) ? mm : null;
                    var tex = TexRessource(mat?.Texture, null, zProp);
                    var relief = TexRessource(mat?.Relief, normaleNeutre, zProp);
                    var carteRug = TexRessource(mat?.CarteRugosite, null, zProp);
                    var rugVal = mat?.Rugosite ?? (mat?.CarteRugosite is not null ? 1.0 : 0.5);
                    var matP = f.MateriauPente is string nmp && mats.TryGetValue(nmp, out var mmp) ? mmp : null;
                    (float[] Couleur, double Metal, double Rugosite, ID3D11ShaderResourceView? Tex, ID3D11ShaderResourceView? Relief, ID3D11ShaderResourceView? CarteRug, double Repetition)? pente = null;
                    if (matP is not null)
                    {
                        var rugP = matP.Rugosite ?? (matP.CarteRugosite is not null ? 1.0 : 0.5);
                        pente = (M3.Lineaire(matP.Couleur, new[] { 0.8f, 0.8f, 0.8f }), matP.Metal, rugP, TexRessource(matP.Texture, null, zProp), TexRessource(matP.Relief, normaleNeutre, zProp), TexRessource(matP.CarteRugosite, null, zProp), matP.Repetition);
                    }
                    var matT = M3.TRS(position, new[] { 0f, 0f, 0f, 1f }, new[] { 1f, 1f, 1f });
                    var colBase = M3.Lineaire(mat?.Couleur ?? f.Couleur, new[] { 0.8f, 0.8f, 0.8f });
                    var distMax = Math.Max(f.L, f.P);
                    c.RSSetState(principale ? rasterTerrain : rasterTerrainDecoupe);
                    foreach (var tuile in tuiles)
                    {
                        var d = Math.Sqrt((f.X + tuile.Cx - o[0]) * (f.X + tuile.Cx - o[0]) + (f.Y + tuile.Cy - o[1]) * (f.Y + tuile.Cy - o[1]) + (f.Z + tuile.Cz - o[2]) * (f.Z + tuile.Cz - o[2]));
                        // La vue de dessus prend le niveau de détail le plus grossier.
                        var lod = !principale || d > distMax * 0.7d ? tuile.Niveaux.Count - 1 : d > distMax * 0.35d ? Math.Min(1, tuile.Niveaux.Count - 1) : 0;
                        var nv = tuile.Niveaux[lod];
                        Tracer((nv.P, nv.N, nv.U, nv.I, nv.Nombre), matT, colBase, mat?.Metal ?? 0, rugVal, tex, !f.SansOmbre, relief, carteRug, mat?.Repetition ?? 1.0, pente);
                    }
                    c.RSSetState(principale ? raster : rasterDecoupe);
                }
            }
            if (principale && ecranLieux) chaine?.SortiesEcran(false); // @reflets // @realiste
            // Les dessins écrits à la main : après les formes, dans la même passe.
            var rangs = new Dictionary<string, int>();
            foreach (var f in liste)
            {
                if (f.Genre != "natif" || f.Natif is not string nomNatif) continue;
                var rang = rangs.TryGetValue(nomNatif, out var r) ? r : 0;
                rangs[nomNatif] = rang + 1;
                var cle = $"{nomNatif}#{rang}";
                if (!dessins.TryGetValue(cle, out var d)) dessins[cle] = d = DessinsHumalis.Creer(nomNatif);
                if (d is null) continue;
                var e = (float)f.E;
                d.Dessiner(new Contexte3dHumalis(appareil!, c, vp, M3.TRS(new[] { (float)f.X, (float)f.Y, (float)f.Z }, M3.Quaternion(f.Rx, f.Ry, f.Rz), new[] { e, e, e }), new[] { (float)o[0], (float)o[1], (float)o[2] }, temps, f.Reglages)); // @!realiste
                d.Dessiner(new Contexte3dHumalis(appareil!, c, vp, M3.TRS(new[] { (float)f.X, (float)f.Y, (float)f.Z }, M3.Quaternion(f.Rx, f.Ry, f.Rz), new[] { e, e, e }), new[] { (float)o[0], (float)o[1], (float)o[2] }, temps, f.Reglages, chaine is not null)); // @realiste
            }
            var tEau = mesurerR3 && principale && eaux.Count > 0 ? AttendreR3() : 0; // @r3mesures // @eau
            if (principale && eaux.Count > 0) { DessinerEaux(c, eaux, vp, lum, basePostOmbres, temps); pipeActif = -1; } // @eau
            if (tEau > 0) NoterR3("eau", tEau); // @r3mesures // @eau
            // Les transparents (palier R1) : après les opaques et les dessins écrits à la main, du plus loin au plus
            // proche, mélangés, sans écrire la profondeur ; une face double dessine son dos avant sa face.
            if (transparents.Count > 0)
            {
                transparents.Sort((a, b) => b.Distance.CompareTo(a.Distance));
                // La réfraction (palier R4c) : la scène opaque est recopiée une fois, avant les verres qui la lisent. // @fines
                if (principale && refractionIci) CopierFondRefraction(c); // @fines
                pipeActif = -1;
                c.OMSetBlendState(melange);
                c.OMSetDepthStencilState(profondeurLecture);
                foreach (var t in transparents)
                {
                    if (t.DoubleFace)
                    {
                        c.RSSetState(principale ? rasterSansFace : rasterSansFaceDecoupe);
                        t.Dessiner();
                    }
                    c.RSSetState(principale ? rasterSansDos : rasterSansDosDecoupe);
                    t.Dessiner();
                }
                c.OMSetBlendState(null);
                c.OMSetDepthStencilState(avecProfondeur);
                c.RSSetState(principale ? raster : rasterDecoupe);
                if (refractionIci) c.PSSetShaderResource(16, null!); // @fines
            }
        }
        PasseCouleur(vp, o, true); // @!realiste
        PasseCouleur(chaine is not null ? chaine.Decaler(vp) : vp, o, true); // @realiste
        var tRayons = mesurerR3 && brouillard is not null && brouillard.Rayons && cascades is not null ? AttendreR3() : 0; // @r3mesures // @rayons
        if (brouillard is not null && brouillard.Rayons && cascades is not null) DessinerRayons(c, invVp, o, lum, basePostOmbres, cascades.Value.Matrices, cascades.Value.Coupes); // @rayons
        if (tRayons > 0) NoterR3("rayons", tRayons); // @r3mesures // @rayons
        // @reflets:debut
        // Les lieux de reflets (palier R3) : capturés après la passe (servis à l'image suivante), au début, après
        // l'arrivée des modèles et quand l'heure du ciel change d'un quart d'heure.
        if (Lieux && cbLieux is not null)
        {
            var rtvsAvant = new ID3D11RenderTargetView[1];
            c.OMGetRenderTargets(1, rtvsAvant, out var dsvAvant);
            var heureCiel = cielForme?.Heure ?? 12;
            var actifs = new List<(float[] C, float[] D, ID3D11ShaderResourceView Srv)>();
            var refait = false;
            var formatLieux = Format.B8G8R8A8_UNorm; // @!realiste
            var formatLieux = chaine is not null ? Format.R16G16B16A16_Float : Format.B8G8R8A8_UNorm; // @realiste
            foreach (var f in liste.Where(f => f.Genre == "reflets"))
            {
                var centre = new[] { (float)f.X, (float)f.Y, (float)f.Z };
                var demi = new[] { (float)Math.Max(0.05, f.L / 2), (float)Math.Max(0.05, f.H / 2), (float)Math.Max(0.05, f.P / 2) };
                var cle = string.Join(",", centre) + "|" + string.Join(",", demi);
                if (!cartesLieux.TryGetValue(cle, out var carte))
                {
                    var tex = appareil!.CreateTexture2D(new Texture2DDescription(formatLieux, 128, 128, 0, 6, BindFlags.RenderTarget | BindFlags.ShaderResource, ResourceUsage.Default, CpuAccessFlags.None, 1, 0, ResourceOptionFlags.TextureCube | ResourceOptionFlags.GenerateMips));
                    var srv = appareil.CreateShaderResourceView(tex);
                    var rtvsF = new ID3D11RenderTargetView[6];
                    for (var k = 0; k < 6; k++) rtvsF[k] = appareil.CreateRenderTargetView(tex, new RenderTargetViewDescription(tex, RenderTargetViewDimension.Texture2DArray, formatLieux, 0, (uint)k, 1));
                    carte = (tex, srv, rtvsF, -1, -1);
                    cartesLieux[cle] = carte;
                }
                var doit = carte.Pas < 0 || (carte.Pas < 30 && pas >= 30) || (carte.Pas < 120 && pas >= 120) || (carte.Heure >= 0 && Math.Abs(carte.Heure - heureCiel) > 0.25);
                if (doit && !refait)
                {
                    var tCapture = mesurer ? AttendreR3() : 0; // @r3mesures
                    if (profondeurLieux is null)
                    {
                        profondeurLieux = appareil!.CreateTexture2D(new Texture2DDescription(Format.D32_Float, 128, 128, 1, 1, BindFlags.DepthStencil));
                        dsvLieux = appareil.CreateDepthStencilView(profondeurLieux);
                    }
                    var proj = M3.Perspective(90, 1, 0.1, 1000);
                    var faces = new[] { (new[] { 1.0, 0, 0 }, new[] { 0.0, -1, 0 }), (new[] { -1.0, 0, 0 }, new[] { 0.0, -1, 0 }), (new[] { 0.0, 1, 0 }, new[] { 0.0, 0, 1 }), (new[] { 0.0, -1, 0 }, new[] { 0.0, 0, -1 }), (new[] { 0.0, 0, 1 }, new[] { 0.0, -1, 0 }), (new[] { 0.0, 0, -1 }, new[] { 0.0, -1, 0 }) };
                    var oeilLieu = new double[] { centre[0], centre[1], centre[2] };
                    for (var k = 0; k < 6; k++)
                    {
                        var cible = new[] { oeilLieu[0] + faces[k].Item1[0], oeilLieu[1] + faces[k].Item1[1], oeilLieu[2] + faces[k].Item1[2] };
                        var vueFace = M3.RegarderAvecHaut(oeilLieu, cible, faces[k].Item2);
                        var vpFace = M3.Multiplier(proj, vueFace);
                        c.OMSetRenderTargets(carte.Rtvs[k], dsvLieux);
                        c.RSSetViewport(new Vortice.Mathematics.Viewport(128, 128));
                        c.ClearRenderTargetView(carte.Rtvs[k], new Vortice.Mathematics.Color4(0, 0, 0, 1));
                        c.ClearDepthStencilView(dsvLieux!, DepthStencilClearFlags.Depth, 1, 0);
                        if (pano is not null || cielPhys is not null || ciel)
                        {
                            var cp = new float[28];
                            Array.Copy(M3.Inverser(vpFace), 0, cp, 0, 16);
                            cp[16] = centre[0]; cp[17] = centre[1]; cp[18] = centre[2];
                            cp[20] = (float)soleilVers[0]; cp[21] = (float)soleilVers[1]; cp[22] = (float)soleilVers[2];
                            cp[24] = pano is not null ? 2f : cielPhys is not null ? 1f : 0f; cp[25] = nuagesVal;
                            c.UpdateSubresource<float>(cp, cbCiel!);
                            c.OMSetDepthStencilState(sansProfondeur);
                            c.IASetInputLayout(null);
                            c.IASetPrimitiveTopology(PrimitiveTopology.TriangleList);
                            c.VSSetShader(vsCiel);
                            c.PSSetShader(psCiel);
                            c.PSSetConstantBuffer(2, cbCiel);
                            c.PSSetSampler(0, echantillon);
                            c.PSSetShaderResource(2, (pano?.Fond ?? cubeVideSrv)!);
                            c.Draw(3, 0);
                        }
                        enCaptureLieux = true;
                        PasseCouleur(vpFace, oeilLieu, false);
                        enCaptureLieux = false;
                    }
                    c.OMSetRenderTargets(Array.Empty<ID3D11RenderTargetView>(), null);
                    c.GenerateMips(carte.Srv);
                    carte.Pas = pas;
                    carte.Heure = heureCiel;
                    cartesLieux[cle] = carte;
                    refait = true;
                    if (mesurer) NoterR3("capture", tCapture, false); // @r3mesures
                }
                if (carte.Pas >= 0) actifs.Add((centre, demi, carte.Srv));
            }
            lieuxActifs = actifs;
            if (rtvsAvant[0] is not null) c.OMSetRenderTargets(rtvsAvant[0], dsvAvant);
            rtvsAvant[0]?.Dispose();
            dsvAvant?.Dispose();
        }
        // @reflets:fin
        // @realiste:debut
        // Les passes d'image, jusqu'à la cible de l'image : la mise au point suit sa fiche (ou sa distance) à chaque image.
        if (chaine is not null)
        {
            (double Nette, double Flou)? miseAuPoint = null;
            var map = liste.FirstOrDefault(f => f.Genre == "map");
            if (map is not null)
            {
                var nette = Boite3d.De(map.Suivi) is Boite3d bm ? Math.Sqrt(Math.Pow(bm.C[0] - o[0], 2) + Math.Pow(bm.C[1] - o[1], 2) + Math.Pow(bm.C[2] - o[2], 2)) : Math.Max(0.05, map.D);
                miseAuPoint = (nette, Math.Clamp(map.Flou ?? ${FLOU_DEFAUT}, 0, 1)); // @!cinema
                var ouvCam = liste.LastOrDefault(f => f.Genre is "vue" or "suit")?.Ouverture; // @cinema
                miseAuPoint = (nette, Math.Clamp(map.Flou ?? (ouvCam is double ou ? 1.4 / Math.Clamp(ou, 1.0, 22.0) : ${FLOU_DEFAUT}), 0, 1)); // @cinema
            }
            var proj = M3.Perspective(champ, largeur / hauteur, 0.1, 1000);
            chaine.Terminer(vueCible!, l, h, vp, invVp, proj, M3.Inverser(proj), miseAuPoint, idScene);
            c.OMSetRenderTargets(vueCible!, vueProfondeur);
            c.RSSetViewport(new Vortice.Mathematics.Viewport(l, h));
            c.RSSetState(raster);
        }
        // @realiste:fin
        // Les vues de dessus (« par-dessus la scene », I3) : chacune dans sa texture basse résolution, redessinée à chaque
        // image, ou une image sur deux si la scène est lourde (RythmeVueDessusHumalis), puis recopiée dans sa case par le
        // viewport et le rectangle de découpe, sans ombres ni brouillard.
        var instant = horloge.Elapsed.TotalMilliseconds;
        var redessiner = rythmeDessus.Avancer(derniereImageDessus is double avant ? instant - avant : 1000.0 / 60.0);
        derniereImageDessus = instant;
        var vuesListe = liste.Where(f => f.Genre == "dessus").ToList();
        if (vuesListe.Count > 0)
        {
            (double cx, double cz, double demi)? etendue = null;
            foreach (var f in vuesListe)
            {
                if (!CasesVueDessusHumalis.Cadre(idScene, f.K, out var n)) continue;
                var x = (int)Math.Clamp(Math.Round(n.X * l), 0, l - 1);
                var y = (int)Math.Clamp(Math.Round(n.Y * h), 0, h - 1);
                var lc = (int)Math.Clamp(Math.Round(n.L * l), 1, l - x);
                var hc = (int)Math.Clamp(Math.Round(n.H * h), 1, h - y);
                var (tl, th) = RythmeVueDessusHumalis.Taille(lc, hc);
                if (!vuesDessus.TryGetValue(f.K, out var v) || v.L != tl || v.H != th)
                {
                    if (vuesDessus.ContainsKey(f.K)) LibererVueDessus(v);
                    v = CreerVueDessus(tl, th);
                }
                if (redessiner || !v.Pret)
                {
                    var suivie = Boite3d.De(f.Suivi);
                    var hauteurEcrite = f.HauteurVue is double hv0 ? Math.Max(0.5, hv0) : (double?)null;
                    if (suivie is null || hauteurEcrite is null) etendue ??= VueDessusHumalis.Etendue(BoitesEtendue(liste));
                    var centre = suivie is Boite3d b ? b.C : new[] { etendue!.Value.cx, 0, etendue.Value.cz };
                    var hv = hauteurEcrite ?? VueDessusHumalis.Hauteur(etendue!.Value.demi);
                    var oeil = new[] { centre[0], centre[1] + hv, centre[2] };
                    var vp2 = M3.Multiplier(M3.Perspective(VueDessusHumalis.Champ, (double)tl / th, VueDessusHumalis.Proche, hv + VueDessusHumalis.Loin), VueDessusHumalis.Vue((float)oeil[0], (float)oeil[1], (float)oeil[2]));
                    var fondCase = fondRVB is not null ? new[] { fondRVB.Color.R / 255f, fondRVB.Color.G / 255f, fondRVB.Color.B / 255f } : VueDessusHumalis.Fond;
                    // Une vue de dessus en haute dynamique : le fond que Reinhard puis le gamma ramènent à la couleur écrite. // @realiste
                    if (chaine is not null) fondCase = fondCase.Select(k => { var lin = Math.Min(0.95, Math.Pow(k, 2.2)); return (float)(lin / (1 - lin)); }).ToArray(); // @realiste
                    c.OMSetRenderTargets(v.Rtv, v.Dsv);
                    c.RSSetViewport(new Vortice.Mathematics.Viewport(tl, th));
                    c.RSSetScissorRect(0, 0, tl, th);
                    c.ClearRenderTargetView(v.Rtv, new Vortice.Mathematics.Color4(fondCase[0], fondCase[1], fondCase[2], 1));
                    c.ClearDepthStencilView(v.Dsv, DepthStencilClearFlags.Depth, 1, 0);
                    PasseCouleur(vp2, oeil, false);
                    v.Pret = true;
                }
                vuesDessus[f.K] = v;
                // La recopie, à chaque image : la texture étirée dans la case.
                c.OMSetRenderTargets(vueCible!, vueProfondeur);
                c.RSSetViewport(new Vortice.Mathematics.Viewport(x, y, lc, hc));
                c.RSSetScissorRect(x, y, lc, hc);
                c.RSSetState(rasterDecoupe);
                c.OMSetDepthStencilState(sansProfondeur);
                c.IASetInputLayout(null);
                c.VSSetShader(vsCopie);
                c.PSSetShader(psCopie);
                c.PSSetSampler(0, echantillon);
                c.PSSetShaderResource(8, v.Srv);
                c.Draw(3, 0);
                // La texture redevient une cible à l'image suivante : elle ne reste pas liée en lecture.
                c.PSSetShaderResources(8, new ID3D11ShaderResourceView[] { null! });
            }
            c.RSSetViewport(new Vortice.Mathematics.Viewport(l, h));
            c.RSSetState(raster);
        }
        // La recopie dans l'image de la page.
        c.CopyResource(copie!, cible!);
        var vue = c.Map(copie!, 0, MapMode.Read);
        try
        {
            bitmap!.Lock();
            var ligne = new byte[l * 4];
            for (var y = 0; y < h; y++)
            {
                Marshal.Copy((nint)vue.DataPointer + y * (nint)vue.RowPitch, ligne, 0, ligne.Length);
                Marshal.Copy(ligne, 0, bitmap.BackBuffer + y * bitmap.BackBufferStride, ligne.Length);
            }
            bitmap.AddDirtyRect(new Int32Rect(0, 0, l, h));
        }
        finally
        {
            bitmap!.Unlock();
            c.Unmap(copie!, 0);
        }
        // @mesures:debut
        if (mesurer) MesuresHumalis.EnregistrerImage(idScene, MesuresHumalis.MaintenantMs() - tDessin, appelsMesures, trianglesMesures, texturesOctets);
        // @mesures:fin
        if (mesurerR3 && dureesR3.Count > 0) MesuresHumalis.NoterR3(idScene, TexteR3()); // @r3mesures
    }

    /// <summary>La texture d'une vue de dessus (couleur lue par la recopie, profondeur).</summary>
    private (ID3D11Texture2D Tex, ID3D11RenderTargetView Rtv, ID3D11ShaderResourceView Srv, ID3D11Texture2D Prof, ID3D11DepthStencilView Dsv, int L, int H, bool Pret) CreerVueDessus(int tl, int th)
    {
        var tex = appareil!.CreateTexture2D(new Texture2DDescription(Format.B8G8R8A8_UNorm, (uint)tl, (uint)th, 1, 1, BindFlags.RenderTarget | BindFlags.ShaderResource)); // @!realiste
        var tex = appareil!.CreateTexture2D(new Texture2DDescription(chaine is not null ? Format.R16G16B16A16_Float : Format.B8G8R8A8_UNorm, (uint)tl, (uint)th, 1, 1, BindFlags.RenderTarget | BindFlags.ShaderResource)); // @realiste
        var prof = appareil.CreateTexture2D(new Texture2DDescription(Format.D32_Float, (uint)tl, (uint)th, 1, 1, BindFlags.DepthStencil));
        return (tex, appareil.CreateRenderTargetView(tex), appareil.CreateShaderResourceView(tex), prof, appareil.CreateDepthStencilView(prof), tl, th, false);
    }

    private static void LibererVueDessus((ID3D11Texture2D Tex, ID3D11RenderTargetView Rtv, ID3D11ShaderResourceView Srv, ID3D11Texture2D Prof, ID3D11DepthStencilView Dsv, int L, int H, bool Pret) v)
    {
        v.Srv.Dispose(); v.Rtv.Dispose(); v.Dsv.Dispose(); v.Tex.Dispose(); v.Prof.Dispose();
    }

    /// <summary>Les boîtes posées qui font l'étendue de la scène (la vue de dessus sans « qui suit » ni hauteur) : x, z et demi-tailles.</summary>
    private static List<(double x, double z, double dx, double dz)> BoitesEtendue(List<Forme3dJeu> liste)
    {
        var boites = new List<(double x, double z, double dx, double dz)>();
        foreach (var f in liste)
        {
            switch (f.Genre)
            {
                case "cube" or "plan": boites.Add((f.X, f.Z, f.L * f.E / 2, f.P * f.E / 2)); break;
                case "sphere": boites.Add((f.X, f.Z, f.R * f.E, f.R * f.E)); break;
                case "mod" or "veh" or "perso": boites.Add((f.X, f.Z, f.E, f.E)); break;
                case "terrain": boites.Add((f.X, f.Z, f.L / 2, f.P / 2)); break;
                case "zone" or "morceau" when !f.Toujours: boites.Add((f.X, f.Z, f.R, f.R)); break;
            }
        }
        return boites;
    }

    /// <summary>Le toucher d'une fiche : le rayon de l'œil vers chaque doigt posé (coordonnées de la scène à l'écran).</summary>
    internal bool Touche(Boite3d b)
    {
        var inv = M3.Inverser(vueProjection);
        return poses.Values.Any(p =>
        {
            var ndc = new[] { p.X / largeur * 2 - 1, 1 - p.Y / hauteur * 2 };
            double[] Ouvrir(double z) { var v = new double[4]; for (var k = 0; k < 4; k++) v[k] = inv[k] * ndc[0] + inv[4 + k] * ndc[1] + inv[8 + k] * z + inv[12 + k]; return new[] { v[0] / v[3], v[1] / v[3], v[2] / v[3] }; }
            var a = Ouvrir(0);
            var fin = Ouvrir(1);
            var d = M3.Unite(new[] { fin[0] - a[0], fin[1] - a[1], fin[2] - a[2] });
            if (b.Rayon is double r)
            {
                var oc = new[] { a[0] - b.C[0], a[1] - b.C[1], a[2] - b.C[2] };
                var q = M3.Point(oc, d);
                var kk = M3.Point(oc, oc) - r * r;
                return q * q - kk >= 0 && -q + Math.Sqrt(Math.Max(0, q * q - kk)) >= 0;
            }
            double tmin = double.NegativeInfinity, tmax = double.PositiveInfinity;
            for (var k = 0; k < 3; k++)
            {
                if (Math.Abs(d[k]) < 1e-9) { if (a[k] < b.C[k] - b.E[k] || a[k] > b.C[k] + b.E[k]) return false; continue; }
                var t1 = (b.C[k] - b.E[k] - a[k]) / d[k];
                var t2 = (b.C[k] + b.E[k] - a[k]) / d[k];
                if (t1 > t2) (t1, t2) = (t2, t1);
                tmin = Math.Max(tmin, t1);
                tmax = Math.Min(tmax, t2);
            }
            return tmax >= Math.Max(tmin, 0);
        });
    }

    /// <summary>La balance et le volume d'un son venu de cette fiche, entendu depuis la caméra.</summary>
    private (double Balance, double Volume) Ecouter(object? f)
    {
        if (Camera is not (double[] o, double[] cib) || Boite3d.De(f) is not Boite3d b) return (0, 1);
        var avantCam = M3.Unite(new[] { cib[0] - o[0], cib[1] - o[1], cib[2] - o[2] });
        var droite = M3.Unite(M3.Croix(avantCam, new[] { 0.0, 1, 0 }));
        var v = new[] { b.C[0] - o[0], b.C[1] - o[1], b.C[2] - o[2] };
        var distance = Math.Sqrt(M3.Point(v, v));
        return (distance > 1e-6 ? M3.Point(M3.Unite(v), droite) : 0, 1 / Math.Max(1, distance / 2));
    }

    private void Liberer()
    {
        foreach (var t in tampons.Values) { t.P.Dispose(); t.N.Dispose(); t.U.Dispose(); t.I.Dispose(); }
        tampons.Clear();
        foreach (var tp in tamponsPeau.Values) { tp.P.Dispose(); tp.N.Dispose(); tp.U.Dispose(); tp.J.Dispose(); tp.W.Dispose(); tp.I.Dispose(); }
        tamponsPeau.Clear();
        foreach (var lot in lotsInstances.Values) lot.Liberer();
        lotsInstances.Clear();
        foreach (var lt in tuilesTerrains.Values) foreach (var tuile in lt) foreach (var nv in tuile.Niveaux) { nv.P.Dispose(); nv.N.Dispose(); nv.U.Dispose(); nv.I.Dispose(); }
        tuilesTerrains.Clear();
        foreach (var t in textures.Values) t?.Dispose();
        textures.Clear();
        taillesTextures.Clear(); texturesOctets = 0; // @mesures
        foreach (var ci in ciels.Values) { ci?.Fond.Dispose(); ci?.Reflets.Dispose(); }
        ciels.Clear();
        if (vuesOmbre is not null) foreach (var vo in vuesOmbre) vo?.Dispose();
        vuesOmbre = null;
        foreach (var vd in vuesDessus.Values) LibererVueDessus(vd);
        vuesDessus.Clear();
        foreach (var d in new IDisposable?[] { psMatiereFine, cbMatiereFine, vueFondRefraction, copieRefraction }) d?.Dispose(); // @fines
        foreach (var d in vsVent.Values) d?.Dispose(); foreach (var (t, v) in plieVues.Values) { v.Dispose(); t.Dispose(); } cbVent?.Dispose(); // @vent
        foreach (var n in nuanceursEauVent.Values) { n.Vs.Dispose(); n.Ps.Dispose(); n.Disposition.Dispose(); } // @vent // @eau
        foreach (var d in new IDisposable?[] { vueCible, vueProfondeur, cible, copie, profondeur, ombreSrv, ombreTex, ombreVideSrv, ombreVideTex, cubeVideSrv, vs, vsPeau, vsInstances, ps, vsCiel, psCiel, vsOmbre, vsOmbrePeau, vsOmbreInstances, disposition, dispositionPeau, dispositionInstances, cbObjet, cbLumieres, cbCiel, cbOs, echantillon, echantillonOmbre, raster, rasterOmbre, rasterTerrain, rasterOmbreTerrain, rasterDecoupe, rasterTerrainDecoupe, vsCopie, psCopie, avecProfondeur, sansProfondeur, vsMatiere, vsMatierePeau, vsMatiereInstances, vsOmbreDecoupe, vsOmbreDecoupePeau, vsOmbreDecoupeInstances, psMatiere, psOmbreDecoupe, dispositionMatiere, dispositionMatierePeau, dispositionMatiereInstances, cbMatiere, melange, profondeurLecture, rasterSansDos, rasterSansFace, rasterSansDosDecoupe, rasterSansFaceDecoupe, blanc, normaleNeutre, ctx, appareil }) d?.Dispose();
        chaine?.Dispose(); // @realiste
        sondes?.Dispose(); // @indirecte
        cbStudio?.Dispose(); // @studio
        foreach (var d in new IDisposable?[] { sommetsEau, indicesEau, cbEau, copieCouleurEau, copieProfondeurEau, vueCopieCouleurEau, vueCopieProfondeurEau }) d?.Dispose(); // @eau
        foreach (var n in nuanceursEau.Values) { n.Vs.Dispose(); n.Ps.Dispose(); n.Disposition.Dispose(); } // @eau
        foreach (var d in new IDisposable?[] { texRayons, profRayons, rtvRayons, srvRayons, srvProfRayons, cbRayons, additifRayons }) d?.Dispose(); // @rayons
        foreach (var carte in cartesLieux.Values) { foreach (var r in carte.Rtvs) r.Dispose(); carte.Srv.Dispose(); carte.Tex.Dispose(); } // @reflets
        cartesLieux.Clear(); dsvLieux?.Dispose(); profondeurLieux?.Dispose(); cbLieux?.Dispose(); dsvLieux = null; profondeurLieux = null; cbLieux = null; lieuxActifs = new(); // @reflets
        foreach (var n in nuanceursRayons.Values) { n.Vs.Dispose(); n.Ps.Dispose(); n.Compo.Dispose(); } // @rayons
        nuanceursRayons.Clear(); texRayons = null; profRayons = null; rtvRayons = null; srvRayons = null; srvProfRayons = null; cbRayons = null; additifRayons = null; // @rayons
        nuanceursEau.Clear(); sommetsEau = null; indicesEau = null; cbEau = null; copieCouleurEau = null; copieProfondeurEau = null; vueCopieCouleurEau = null; vueCopieProfondeurEau = null; // @eau
        sondes = null; // @indirecte
        chaine = null; // @realiste
        appareil = null;
        cible = null;
    }
}

/// <summary>Les géométries : cube, sphère et plan, de taille 1, centrés.</summary>
internal static class Geometries
{
    public static (float[] P, float[] N, float[] U, uint[] I) Cube()
    {
        var faces = new (float[] n, float[] x, float[] y)[] { (new float[] { 1, 0, 0 }, new float[] { 0, 0, -1 }, new float[] { 0, 1, 0 }), (new float[] { -1, 0, 0 }, new float[] { 0, 0, 1 }, new float[] { 0, 1, 0 }), (new float[] { 0, 1, 0 }, new float[] { 1, 0, 0 }, new float[] { 0, 0, -1 }), (new float[] { 0, -1, 0 }, new float[] { 1, 0, 0 }, new float[] { 0, 0, 1 }), (new float[] { 0, 0, 1 }, new float[] { 1, 0, 0 }, new float[] { 0, 1, 0 }), (new float[] { 0, 0, -1 }, new float[] { -1, 0, 0 }, new float[] { 0, 1, 0 }) };
        var P = new List<float>(); var N = new List<float>(); var U = new List<float>(); var I = new List<uint>();
        for (var f = 0; f < faces.Length; f++)
        {
            var (n, x, y) = faces[f];
            foreach (var (a, b) in new[] { (-1f, -1f), (1f, -1f), (1f, 1f), (-1f, 1f) })
            {
                for (var k = 0; k < 3; k++) P.Add((n[k] + a * x[k] + b * y[k]) / 2);
                N.AddRange(n);
                U.Add((a + 1) / 2); U.Add((1 - b) / 2);
            }
            var o = (uint)(f * 4);
            I.AddRange(new[] { o, o + 1, o + 2, o, o + 2, o + 3 });
        }
        return (P.ToArray(), N.ToArray(), U.ToArray(), I.ToArray());
    }
    public static (float[] P, float[] N, float[] U, uint[] I) Sphere()
    {
        var P = new List<float>(); var U = new List<float>(); var I = new List<uint>();
        const int L = 32, H = 16;
        for (var y = 0; y <= H; y++) for (var x = 0; x <= L; x++)
        {
            double t = (double)y / H * Math.PI, f = (double)x / L * Math.PI * 2;
            P.Add((float)(Math.Sin(t) * Math.Cos(f))); P.Add((float)Math.Cos(t)); P.Add((float)(-Math.Sin(t) * Math.Sin(f)));
            U.Add((float)x / L); U.Add((float)y / H);
        }
        for (var y = 0; y < H; y++) for (var x = 0; x < L; x++) { var a = (uint)(y * (L + 1) + x); var b = a + L + 1; I.AddRange(new[] { a, b, a + 1, a + 1, b, b + 1 }); }
        return (P.ToArray(), P.ToArray(), U.ToArray(), I.ToArray());
    }
    public static (float[] P, float[] N, float[] U, uint[] I) Plan() => (new[] { -0.5f, 0, 0.5f, 0.5f, 0, 0.5f, 0.5f, 0, -0.5f, -0.5f, 0, -0.5f }, new float[] { 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0 }, new float[] { 0, 1, 1, 1, 1, 0, 0, 0 }, new uint[] { 0, 1, 2, 0, 2, 3 });
}
`;

/** `Humalis/DessinsHumalis.cs` : crée chaque dessin 3d écrit à la main par son nom (les classes sont dans Natif/). */
export function dessins3dCs(dessins: { nom: string; windows?: string; contenus?: { windows?: string } }[] | undefined): string {
  const cas = (dessins ?? []).filter((d) => d.contenus?.windows !== undefined).map((d) => `        ${JSON.stringify(d.nom)} => new ${d.nom}(),`);
  return `// Produit par Humalis : les dessins 3d écrits à la main pour Windows.\nnamespace Humalis;\n\npublic static class DessinsHumalis\n{\n    public static Dessin3dHumalis? Creer(string nom) => nom switch\n    {\n${cas.join('\n')}${cas.length ? '\n' : ''}        _ => null,\n    };\n}\n`;
}
