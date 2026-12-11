/**
 * La 3D sur iPhone, iPad et Mac (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3) : `Humalis/Jeux3D.swift`,
 * le même moteur de rendu que le web (src/cibles/commun/jeux3d-web.ts), sur Metal. Le calcul de la lumière est
 * celui de src/cibles/commun/nuanceurs.ts, traduit en MSL ; les modèles sont les .hmod convertis à la compilation.
 * Metal range la profondeur de 0 à 1 (OpenGL de -1 à 1) : seule la projection change.
 */
import { traduireNuanceur, ECLAIRAGE, ATMOSPHERE, PEAU, INSTANCIATION, MATERIAU_RICHE, MATIERE, LUMIERES_MAX, OS_MAX, CIEL, CASCADES_OMBRES, TAILLE_MATIERE, TAILLE_OMBRE, remplacerUnique, remplacerTout } from '../commun/nuanceurs.js';
import { MARGE_LOD, PORTEE_INSTANCES_DEFAUT } from '../commun/instances3d.js';
import { FINIR_COPIE, FLOU_DEFAUT, versHauteDynamique } from '../commun/rendu-realiste.js';
import { UNITES_SONDES, versIndirecte } from '../commun/lumiere-indirecte.js';
import { mslSuitSoleil, BUDGET_SUIT, REGLAGES_SUIT, PONCTUELLES_SUIT, GROUPE_SUIT } from '../commun/suit-soleil.js';
import { versEcran } from '../commun/reflets-ecran.js';
import { RUGOSITE_VERNIS, remplacementsFines } from '../commun/matieres-fines.js';
import { LUMIERES_STUDIO_MAX, remplacementsStudio } from '../commun/lumieres-studio.js';
import { CASES_EAU, mslEau, versVentEau } from '../commun/eau.js';
import { remplacementsVent } from '../commun/vent.js';
import { mslRayons } from '../commun/rayons.js';
import { UNITES_LIEUX, versReflets } from '../commun/reflets.js';
import { BUDGET_ENVOI_GPU_MS, BUDGET_ENVOI_GPU_OCTETS, MARGE_DECHARGEMENT_ZONE, RAYON_DECOR, SEUIL_TRANCHE_TEXTURE } from '../commun/zones3d.js';

/** Un nombre en précision simple pour MSL : « 1.0f » (« 1f » n'est pas un nombre en MSL). */
const reelMsl = (v: number) => `${Number.isInteger(v) ? `${v}.0` : v}f`;
/** Un entier écrit pour MSL. */
const entierMsl = (v: number) => String(Math.trunc(v));
/** Un nombre écrit pour Swift, sans le suffixe f du langage des nuanceurs. */
const reelSwift = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(v));
/** Un entier écrit pour Swift. */
const entierSwift = (v: number) => String(Math.trunc(v));

/** Les programmes de dessin en MSL : les portes, la peau GPU, la lumière et l'atmosphère traduites. */
export const MSL = `#include <metal_stdlib>
using namespace metal;
struct SommetHumalis { float3 position [[attribute(0)]]; float3 normale [[attribute(1)]]; float2 uv [[attribute(2)]]; };
struct SommetPeauHumalis { float3 position [[attribute(0)]]; float3 normale [[attribute(1)]]; float2 uv [[attribute(2)]]; float4 articulations [[attribute(3)]]; float4 poids [[attribute(4)]]; };
struct SortieHumalis { float4 position [[position]]; float3 monde; float3 normale; float2 uv; };
struct ObjetHumalis { float4x4 modele; float4x4 vueProjection; float4 n0; float4 n1; float4 n2; };
struct OmbreObjetHumalis { float4x4 modele; float4x4 lumiereVP; };
struct OsHumalis { float4x4 os[${entierMsl(OS_MAX)}]; };
struct InstanceHumalis { float4 c0; float4 c1; float4 c2; float4 c3; };
${traduireNuanceur(PEAU, 'msl')}
${traduireNuanceur(INSTANCIATION, 'msl')}
vertex float4 ombreSommets(SommetHumalis s [[stage_in]], constant OmbreObjetHumalis& o [[buffer(3)]]) {
  return o.lumiereVP * o.modele * float4(s.position, 1.0f);
}
vertex float4 ombreSommetsInstances(SommetHumalis s [[stage_in]], constant OmbreObjetHumalis& o [[buffer(3)]], const device InstanceHumalis* instances [[buffer(4)]], uint id [[instance_id]]) {
  InstanceHumalis inst = instances[id];
  float4 pNoeud = o.modele * float4(s.position, 1.0f);
  float4 p = appliquerColonnesHumalis(inst.c0, inst.c1, inst.c2, inst.c3, pNoeud);
  return o.lumiereVP * p;
}
vertex float4 ombreSommetsPeau(SommetPeauHumalis s [[stage_in]], constant OmbreObjetHumalis& o [[buffer(5)]], constant OsHumalis& squelette [[buffer(6)]]) {
  int i0 = clamp(int(s.articulations.x + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i1 = clamp(int(s.articulations.y + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i2 = clamp(int(s.articulations.z + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i3 = clamp(int(s.articulations.w + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  float4x4 mPeau = matricePeauHumalis(squelette.os[i0], squelette.os[i1], squelette.os[i2], squelette.os[i3], s.poids);
  float3 posPeau = deformerPositionHumalis(mPeau, s.position);
  return o.lumiereVP * o.modele * float4(posPeau, 1.0f);
}
vertex SortieHumalis sommetsHumalis(SommetHumalis s [[stage_in]], constant ObjetHumalis& o [[buffer(3)]]) {
  SortieHumalis r;
  float4 p = o.modele * float4(s.position, 1.0f);
  r.monde = p.xyz;
  r.normale = float3x3(o.n0.xyz, o.n1.xyz, o.n2.xyz) * s.normale;
  r.uv = s.uv;
  r.position = o.vueProjection * p;
  return r;
}
vertex SortieHumalis sommetsPeauHumalis(SommetPeauHumalis s [[stage_in]], constant ObjetHumalis& o [[buffer(5)]], constant OsHumalis& squelette [[buffer(6)]]) {
  int i0 = clamp(int(s.articulations.x + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i1 = clamp(int(s.articulations.y + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i2 = clamp(int(s.articulations.z + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i3 = clamp(int(s.articulations.w + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  float4x4 mPeau = matricePeauHumalis(squelette.os[i0], squelette.os[i1], squelette.os[i2], squelette.os[i3], s.poids);
  float3 posPeau = deformerPositionHumalis(mPeau, s.position);
  float3 normPeau = deformerNormaleHumalis(mPeau, s.normale);
  SortieHumalis r;
  float4 p = o.modele * float4(posPeau, 1.0f);
  r.monde = p.xyz;
  r.normale = float3x3(o.n0.xyz, o.n1.xyz, o.n2.xyz) * normPeau;
  r.uv = s.uv;
  r.position = o.vueProjection * p;
  return r;
}
vertex SortieHumalis sommetsInstancesHumalis(SommetHumalis s [[stage_in]], constant ObjetHumalis& o [[buffer(3)]], const device InstanceHumalis* instances [[buffer(4)]], uint id [[instance_id]]) {
  InstanceHumalis inst = instances[id];
  float4 pNoeud = o.modele * float4(s.position, 1.0f);
  float4 p = appliquerColonnesHumalis(inst.c0, inst.c1, inst.c2, inst.c3, pNoeud);
  float3 nNoeud = float3x3(o.n0.xyz, o.n1.xyz, o.n2.xyz) * s.normale;
  SortieHumalis r;
  r.monde = p.xyz;
  r.normale = normaleColonnesHumalis(inst.c0.xyz, inst.c1.xyz, inst.c2.xyz, nNoeud);
  r.uv = s.uv;
  r.position = o.vueProjection * p;
  return r;
}
struct LumieresHumalis {
  float4 camera;
  float4 couleur;
  float4 reglages;
  float4 soleilDirection;
  float4 soleil;
  float4 ambiante;
  float4 positions[${entierMsl(LUMIERES_MAX)}];
  float4 couleurs[${entierMsl(LUMIERES_MAX)}];
  float4x4 matricesOmbres[${entierMsl(CASCADES_OMBRES)}];
  float4 coupesOmbres;
  float4 brouillard;
  float4 brouillardCouleur;
  float4 soleilCiel;
  float4 materiauRiche;
  float4 couleurPente;
  float4 reglagesPente;
};
${traduireNuanceur(ECLAIRAGE + ATMOSPHERE + MATERIAU_RICHE, 'msl')}
static float calculerOmbreMsl(float3 position, float3 n, float3 versSoleil, float distVue, constant LumieresHumalis& l, depth2d_array<float> ombres, sampler sOmbre) {
  if (l.coupesOmbres.w < 0.5f || l.reglages.w < 0.5f || distVue > l.coupesOmbres.z) return 1.0f;
  int tranche = distVue < l.coupesOmbres.x ? 0 : (distVue < l.coupesOmbres.y ? 1 : 2);
  float4 clip = l.matricesOmbres[tranche] * float4(position, 1.0f);
  float3 ndc = clip.xyz / max(clip.w, 0.0001f);
  float2 uv = float2(ndc.x * 0.5f + 0.5f, 1.0f - (ndc.y * 0.5f + 0.5f));
  float zRef = ndc.z;
  if (uv.x < 0.0f || uv.x > 1.0f || uv.y < 0.0f || uv.y > 1.0f || zRef < 0.0f || zRef > 1.0f) return 1.0f;
  float biais = biaisOmbreHumalis(n, versSoleil, float(tranche + 1));
  float pas = 1.0f / ${reelMsl(TAILLE_OMBRE)};
  float somme = 0.0f;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      somme += ombres.sample_compare(sOmbre, uv + float2(float(dx), float(dy)) * pas, uint(tranche), zRef - biais);
    }
  }
  float ombre = somme / 9.0f;
  float fondu = clamp((l.coupesOmbres.z - distVue) / max(l.coupesOmbres.z * 0.12f, 1.0f), 0.0f, 1.0f);
  return mix(1.0f, ombre, fondu);
}
fragment float4 pixelsHumalis(
  SortieHumalis e [[stage_in]],
  bool devant [[front_facing]],
  constant LumieresHumalis& l [[buffer(0)]],
  texture2d<float> tex [[texture(0)]],
  depth2d_array<float> ombres [[texture(1)]],
  texturecube<float> reflets [[texture(2)]],
  texture2d<float> reliefTex [[texture(3)]],
  texture2d<float> rugositeTex [[texture(4)]],
  texture2d<float> texPente [[texture(5)]],
  texture2d<float> reliefPenteTex [[texture(6)]],
  texture2d<float> rugositePenteTex [[texture(7)]],
  sampler s [[sampler(0)]],
  sampler sOmbre [[sampler(1)]]
) {
  float2 uv1 = e.uv * max(l.materiauRiche.x, 0.0001f);
  float4 t = tex.sample(s, uv1);
  float3 base = l.couleur.rgb * pow(t.rgb, float3(2.2f));
  float4 mr1 = rugositeTex.sample(s, uv1);
  float metal = clamp(l.reglages.x * mr1.b, 0.0f, 1.0f);
  float rugosite = clamp(l.reglages.y * mr1.g, 0.0f, 1.0f);
  float3 nGeom = normalize(e.normale);
  if (!devant) nGeom = -nGeom;
  float3 dp1 = dfdx(e.monde);
  float3 dp2 = -dfdy(e.monde);
  float3 n = appliquerReliefHumalis(nGeom, dp1, dp2, dfdx(uv1), -dfdy(uv1), reliefTex.sample(s, uv1).rgb, l.materiauRiche.y);
  if (l.materiauRiche.z > 0.5f) {
    float poids = facteurPenteHumalis(nGeom);
    if (poids > 0.001f) {
      float2 uv2 = e.uv * max(l.reglagesPente.z, 0.0001f);
      float3 base2 = l.couleurPente.rgb * pow(texPente.sample(s, uv2).rgb, float3(2.2f));
      float4 mr2 = rugositePenteTex.sample(s, uv2);
      float metal2 = clamp(l.reglagesPente.x * mr2.b, 0.0f, 1.0f);
      float rugosite2 = clamp(l.reglagesPente.y * mr2.g, 0.0f, 1.0f);
      float3 n2 = appliquerReliefHumalis(nGeom, dp1, dp2, dfdx(uv2), -dfdy(uv2), reliefPenteTex.sample(s, uv2).rgb, l.materiauRiche.w);
      base = melangerCouleurPenteHumalis(base, base2, poids);
      metal = melangerScalairePenteHumalis(metal, metal2, poids);
      rugosite = melangerScalairePenteHumalis(rugosite, rugosite2, poids);
      n = melangerNormalePenteHumalis(n, n2, poids);
    }
  }
  float3 versCam = l.camera.xyz - e.monde;
  float distCam = length(versCam);
  float3 v = versCam / max(distCam, 0.0001f);
  float3 c = l.ambiante.rgb * base;
  float facteurOmbre = calculerOmbreMsl(e.monde, n, -l.soleilDirection.xyz, distCam, l, ombres, sOmbre);
  c += lumiereHumalis(n, v, -l.soleilDirection.xyz, l.soleil.rgb, base, metal, rugosite) * facteurOmbre;
  int nombre = int(l.reglages.z);
  for (int i = 0; i < ${entierMsl(LUMIERES_MAX)}; i++) {
    if (i >= nombre) break;
    float3 d = l.positions[i].xyz - e.monde;
    float distance = max(length(d), 0.0001f);
    c += lumiereHumalis(n, v, d / distance, l.couleurs[i].rgb * attenuationHumalis(distance, l.positions[i].w), base, metal, rugosite);
  }
  int modeEnv = int(l.brouillard.z);
  if (modeEnv > 0) {
    float3 refDir = reflect(-v, n);
    float3 env = modeEnv == 2
      ? decoderRgbmHumalis(reflets.sample(s, refDir, level(clamp(rugosite, 0.0f, 1.0f) * 3.0f)))
      : cielPhysiqueHumalis(refDir, l.soleilCiel.xyz, l.brouillard.w) * 0.45f;
    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env);
  }
  return float4(finirAtmosphereHumalis(c, distCam, l.brouillard.x, l.brouillard.y, l.brouillardCouleur.rgb), 1.0f);
}
struct CielHumalis { float4 position [[position]]; float2 ecran; };
struct CielParamHumalis { float4x4 invVueProj; float4 camera; float4 soleil; float4 reglages; };
vertex CielHumalis cielSommets(uint id [[vertex_id]]) {
  float2 p = float2(float((id << 1) & 2), float(id & 2));
  CielHumalis r;
  r.ecran = p;
  r.position = float4(p * 2.0f - 1.0f, 0.0f, 1.0f);
  return r;
}
struct CopieHumalis { float4 position [[position]]; float2 uv; };
vertex CopieHumalis copieSommets(uint id [[vertex_id]]) {
  float2 p = float2(float((id << 1) & 2), float(id & 2));
  CopieHumalis r;
  r.uv = float2(p.x, 1.0f - p.y);
  r.position = float4(p * 2.0f - 1.0f, 0.0f, 1.0f);
  return r;
}
/// La recopie de la texture d'une vue de dessus dans sa case.
fragment float4 copiePixels(CopieHumalis e [[stage_in]], texture2d<float> image [[texture(0)]], sampler s [[sampler(0)]]) {
  return float4(image.sample(s, e.uv).rgb, 1.0f);
}
fragment float4 cielPixels(CielHumalis e [[stage_in]], constant CielParamHumalis& p [[buffer(0)]], texturecube<float> cielCube [[texture(0)]], sampler s [[sampler(0)]]) {
  int mode = int(p.reglages.x);
  if (mode == 0) {
    float3 haut = float3(${CIEL.haut.map(reelMsl).join(', ')});
    float3 bas = float3(${CIEL.bas.map(reelMsl).join(', ')});
    return float4(mix(bas, haut, clamp(e.ecran.y * 1.2f - 0.1f, 0.0f, 1.0f)), 1.0f);
  }
  float2 ndc = e.ecran * 2.0f - 1.0f;
  float4 loin = p.invVueProj * float4(ndc, 1.0f, 1.0f);
  float3 dir = normalize(loin.xyz / max(abs(loin.w), 0.0001f) * sign(loin.w) - p.camera.xyz);
  if (mode == 2) {
    return float4(finirHumalis(decoderRgbmHumalis(cielCube.sample(s, dir))), 1.0f);
  }
  return float4(finirHumalis(cielPhysiqueHumalis(dir, p.soleil.xyz, p.reglages.y)), 1.0f);
}
`;

/**
 * La bibliothèque Metal « matière » (palier R1 du rendu réaliste), tirée de celle d'avant : le second jeu d'UV dans
 * la même attache (float4), la lueur, l'occlusion cuite, la découpe et l'alpha de sortie, et la passe d'ombre d'un
 * matériau découpé. Elle n'est compilée qu'au premier matériau qui en a besoin.
 */
export const MSL_MATIERE = (() => {
  let s = remplacerUnique(MSL, 'struct SommetHumalis { float3 position [[attribute(0)]]; float3 normale [[attribute(1)]]; float2 uv [[attribute(2)]]; };', 'struct SommetHumalis { float3 position [[attribute(0)]]; float3 normale [[attribute(1)]]; float4 uv [[attribute(2)]]; };');
  s = remplacerUnique(s, 'struct SommetPeauHumalis { float3 position [[attribute(0)]]; float3 normale [[attribute(1)]]; float2 uv [[attribute(2)]];', 'struct SommetPeauHumalis { float3 position [[attribute(0)]]; float3 normale [[attribute(1)]]; float4 uv [[attribute(2)]];');
  s = remplacerUnique(s, 'struct SortieHumalis { float4 position [[position]]; float3 monde; float3 normale; float2 uv; };', 'struct SortieHumalis { float4 position [[position]]; float3 monde; float3 normale; float2 uv; float2 uv2; };');
  s = remplacerTout(s, '  r.uv = s.uv;', '  r.uv = s.uv.xy;\n  r.uv2 = s.uv.zw;');
  s = remplacerUnique(s, 'static float calculerOmbreMsl(', `${traduireNuanceur(MATIERE, 'msl')}
struct OmbreSortieHumalis { float4 position [[position]]; float2 uv; float2 uv2; };
vertex OmbreSortieHumalis ombreSommetsDecoupe(SommetHumalis s [[stage_in]], constant OmbreObjetHumalis& o [[buffer(3)]]) {
  OmbreSortieHumalis r;
  r.position = o.lumiereVP * o.modele * float4(s.position, 1.0f);
  r.uv = s.uv.xy;
  r.uv2 = s.uv.zw;
  return r;
}
vertex OmbreSortieHumalis ombreSommetsInstancesDecoupe(SommetHumalis s [[stage_in]], constant OmbreObjetHumalis& o [[buffer(3)]], const device InstanceHumalis* instances [[buffer(4)]], uint id [[instance_id]]) {
  InstanceHumalis inst = instances[id];
  float4 pNoeud = o.modele * float4(s.position, 1.0f);
  OmbreSortieHumalis r;
  r.position = o.lumiereVP * appliquerColonnesHumalis(inst.c0, inst.c1, inst.c2, inst.c3, pNoeud);
  r.uv = s.uv.xy;
  r.uv2 = s.uv.zw;
  return r;
}
vertex OmbreSortieHumalis ombreSommetsPeauDecoupe(SommetPeauHumalis s [[stage_in]], constant OmbreObjetHumalis& o [[buffer(5)]], constant OsHumalis& squelette [[buffer(6)]]) {
  int i0 = clamp(int(s.articulations.x + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i1 = clamp(int(s.articulations.y + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i2 = clamp(int(s.articulations.z + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  int i3 = clamp(int(s.articulations.w + 0.5f), 0, ${entierMsl(OS_MAX - 1)});
  float4x4 mPeau = matricePeauHumalis(squelette.os[i0], squelette.os[i1], squelette.os[i2], squelette.os[i3], s.poids);
  OmbreSortieHumalis r;
  r.position = o.lumiereVP * o.modele * float4(deformerPositionHumalis(mPeau, s.position), 1.0f);
  r.uv = s.uv.xy;
  r.uv2 = s.uv.zw;
  return r;
}
/// Un matériau découpé ne projette d'ombre que là où son image est pleine.
fragment void ombrePixelsDecoupe(OmbreSortieHumalis e [[stage_in]], constant float4* matiere [[buffer(1)]], texture2d<float> tex [[texture(0)]], sampler s [[sampler(0)]]) {
  float alpha = matiere[11].w * tex.sample(s, uvMatiereHumalis(e.uv, e.uv2, matiere[0], matiere[1])).a;
  if (alpha < matiere[11].z) discard_fragment();
}
static float calculerOmbreMsl(`);
  s = remplacerUnique(s, '  texture2d<float> rugositePenteTex [[texture(7)]],\n  sampler s [[sampler(0)]],', '  texture2d<float> rugositePenteTex [[texture(7)]],\n  texture2d<float> lueurTex [[texture(8)]],\n  texture2d<float> occlusionTex [[texture(9)]],\n  constant float4* matiere [[buffer(1)]],\n  sampler s [[sampler(0)]],');
  s = remplacerUnique(s, `  float2 uv1 = e.uv * max(l.materiauRiche.x, 0.0001f);
  float4 t = tex.sample(s, uv1);
  float3 base = l.couleur.rgb * pow(t.rgb, float3(2.2f));
  float4 mr1 = rugositeTex.sample(s, uv1);`, `  float2 uv1 = uvMatiereHumalis(e.uv, e.uv2, matiere[0], matiere[1]);
  float4 t = tex.sample(s, uv1);
  float alpha = matiere[11].w * t.a;
  float3 base = l.couleur.rgb * pow(t.rgb, float3(2.2f));
  float4 mr1 = rugositeTex.sample(s, uvMatiereHumalis(e.uv, e.uv2, matiere[4], matiere[5]));`);
  s = remplacerUnique(s, '  float3 n = appliquerReliefHumalis(nGeom, dp1, dp2, dfdx(uv1), -dfdy(uv1), reliefTex.sample(s, uv1).rgb, l.materiauRiche.y);', `  float2 uvRelief = uvMatiereHumalis(e.uv, e.uv2, matiere[2], matiere[3]);
  float3 n = appliquerReliefHumalis(nGeom, dp1, dp2, dfdx(uvRelief), -dfdy(uvRelief), reliefTex.sample(s, uvRelief).rgb, l.materiauRiche.y);
  float ao = occlusionHumalis(occlusionTex.sample(s, uvMatiereHumalis(e.uv, e.uv2, matiere[8], matiere[9])).r, matiere[11].x);
  float3 lueur = lueurHumalis(matiere[10], lueurTex.sample(s, uvMatiereHumalis(e.uv, e.uv2, matiere[6], matiere[7])).rgb);
  if (alpha < matiere[11].z) discard_fragment();`);
  s = remplacerUnique(s, '  float3 c = l.ambiante.rgb * base;', '  float3 c = l.ambiante.rgb * base * ao;');
  s = remplacerUnique(s, '    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env);', '    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env) * ao;');
  s = remplacerUnique(s, '  return float4(finirAtmosphereHumalis(c, distCam, l.brouillard.x, l.brouillard.y, l.brouillardCouleur.rgb), 1.0f);', '  c += lueur;\n  return float4(finirAtmosphereHumalis(c, distCam, l.brouillard.x, l.brouillard.y, l.brouillardCouleur.rgb), alphaSortieHumalis(alpha, matiere[11].y));');
  return s;
})();

/** Palier R2 : la bibliothèque de la scène en haute dynamique, et la recopie d'une vue de dessus qui la finit comme avant. */
export const MSL_HD = `${versHauteDynamique(MSL, 'tout')}
${traduireNuanceur(FINIR_COPIE, 'msl').replace('float3 finirHumalis(', 'static float3 finirCopieHumalis(')}
fragment float4 copiePixelsHd(CopieHumalis e [[stage_in]], texture2d<float> image [[texture(0)]], sampler s [[sampler(0)]]) {
  return float4(finirCopieHumalis(image.sample(s, e.uv).rgb), 1.0f);
}
`;
/** Palier R2 : la bibliothèque « matière » en haute dynamique. */
export const MSL_MATIERE_HD = versHauteDynamique(MSL_MATIERE, 'pixels');

/** Palier R3 : les bibliothèques « indirecte » (les sondes de la lumière indirecte lues par les pixels). */
export const MSL_IND = versIndirecte(MSL, 'msl');
export const MSL_MATIERE_IND = versIndirecte(MSL_MATIERE, 'msl');
export const MSL_HD_IND = versIndirecte(MSL_HD, 'msl');
export const MSL_MATIERE_HD_IND = versIndirecte(MSL_MATIERE_HD, 'msl');

export const JEUX3D_SWIFT = String.raw`// Produit par Humalis : la 3D (modèles glTF convertis, formes, lumières, caméra), dessinée avec Metal.
import SwiftUI
import MetalKit
import simd

/// Une forme d'une scène 3d, dans les coordonnées du monde (en mètres ; les angles en degrés).
struct Forme3dJeu {
    var genre: String
    var x = 0.0
    var y = 0.0
    var z = 0.0
    var l = 1.0
    var h = 1.0
    var p = 1.0
    var r = 1.0
    var e = 1.0
    var rx = 0.0
    var ry = 0.0
    var rz = 0.0
    var couleur: String? = nil
    var materiau: String? = nil
    var modele: String? = nil
    var animation: String? = nil
    var suivi: BoiteJeu? = nil
    var d = 6.0
    var champ = 60.0
    var focale: Double? = nil // @cinema
    var ouverture: Double? = nil // @cinema
    var cx = 0.0
    var cy = 0.0
    var cz = 0.0
    var dx = 1.0
    var dy = -1.0
    var dz = -0.5
    var i: Double? = nil
    var portee = 10.0
    /// Un dessin écrit à la main (« utiliser dessin 3d "Ocean" sur apple "Ocean.swift" ») et ses réglages.
    var natif: String? = nil
    var reglages: [String: Double] = [:]
    /// La physique (niveau 4) : -1 pas solide, 0 immobile, 1 un corps qui bouge ; la ligne qui le reconnaît ; sa matière, ses roues.
    var ph = -1
    var k = 0
    var masse = 0.0
    var rebond = 0.0
    var frottement = 0.5
    var roues = 0
    var rayonRoues = 0.35
    var st = false
    /// Niveau 5A : ombres du soleil, sans ombre, ciel physique/panoramique et brouillard.
    var ombres = false
    var porteeOmbres: Double? = nil
    var sansOmbre = false
    /// Palier R4d : le modèle plie au vent (« avec feuillage »). // @vent
    var feuillage = false // @vent
    var heure: Double? = nil
    var nuages = 0.0
    var cielImage: String? = nil
    var debut = 0.0
    var fin = 0.0
    /// Niveau 5B : fondu, mélange d'animations, lecture sans boucle et vitesse.
    var fondu: Double? = nil
    var melange1: String? = nil
    var melange2: String? = nil
    var melangeFacteur = 0.0
    var sansBoucle = false
    var vitesseAnim: Double? = nil
    /// Niveau 5C : terrain (.hterr) et matériau de pente > 35°.
    var terrain: String? = nil
    var terrainFichier: String? = nil
    var materiauPente: String? = nil
    /// Niveau 5D : milliers d'objets instanciés et niveaux de détail (phrase 46).
    var modeleLointain: String? = nil
    var distanceLointain = 0.0
    var porteeInstances = ${reelSwift(PORTEE_INSTANCES_DEFAUT)}
    var nbInstances = 0
    var lireInstance: ((Int) -> Instance3dDonnee)? = nil
    /// Niveau 5G : le son 3d (une source en boucle, l'acoustique de la scène), joué par Humalis/Son3D.swift.
    var son: String? = nil
    var volume = 1.0
    var ambiance: String? = nil
    var reverberation: Double? = nil
    var murs = false
    /// Niveau 5E : monde par morceaux (zone et morceau .hscene, phrase 48).
    var nomZone: String? = nil
    var morceau: String? = nil
    /// Niveau 6C : un décor (« decor "village.hscene" ») est un morceau toujours chargé.
    var toujours = false
    var corpsZone: (() -> [Forme3dJeu])? = nil
    var proprietaireZone: String = "__global__"
    /// La vue de dessus (« par-dessus la scene », I3) : genre « dessus », son rang dans k, ce qu'elle suit, sa hauteur.
    var hauteurVue: Double? = nil
    /// Niveau 5F : la carte navigable (.hnav) de la scène, sur sa ligne « navigation », ou d'un morceau.
    var navigation: String? = nil
    /// Palier R2 : le flou de la mise au point (genre « map » ; la fiche nette dans suivi, la distance dans d). // @realiste
    var flou: Double? = nil // @realiste
    /// Palier R3 : la force des vagues de l'eau (genre « eau »), de 0 à 1. // @eau
    var vagues: Double? = nil // @eau
    /// Palier R3 : les rayons du soleil dans le brouillard (genre « brouillard »). // @eau
    var rayons = false // @eau
    /// Zone 8 (U4) : nom de la fiche qui ancre cette forme, pour « deplacer »/« tourner »/« jouer animation » dans une séquence. // @sequence
    var ancre: String? = nil // @sequence
}

/// Données de placement compactes (type valeur sur pile) d'une instance 3D.
struct Instance3dDonnee {
    var x: Float
    var y: Float
    var z: Float
    var rx: Float
    var ry: Float
    var rz: Float
    var e: Float
}

func instance3dDepuisValeur(_ v: ValeurHumalis) -> Instance3dDonnee {
    let x = Float(v["x"].enNombre)
    let y = Float(v["y"].enNombre)
    let z = Float(v["z"].enNombre)
    let rx = Float(v["rx"].enNombre)
    let ryVal = v["ry"]
    let ry = Float(ryVal == .rien ? v["rotation"].enNombre : ryVal.enNombre)
    let rz = Float(v["rz"].enNombre)
    let eVal = v["echelle"]
    let e: Float = eVal == .rien ? 1.0 : Float(eVal.enNombre)
    return Instance3dDonnee(x: x, y: y, z: z, rx: rx, ry: ry, rz: rz, e: e)
}

/// La physique d'une scène 3d (niveau 4) : fournie par Humalis/Physique.swift (Jolt) quand la page en a.
@MainActor protocol MondePhysique3d: AnyObject {
    /// Les formes de la scène, à cette lecture : chacune retrouve son corps, ou en crée un.
    func lire(_ liste: [Forme3dJeu], _ gravite: Double, _ modele: (String) -> Modele3dHumalis?, _ terrain: (String) -> Terrain3dHumalis?)
    /// La rotation (x, y, z, w) du corps de la forme numéro i, s'il bouge.
    func orientation(_ i: Int) -> [Float]?
    /// « sans traverser les murs » : l'œil ramené devant le premier mur entre la cible et lui.
    func camera(_ cible: SIMD3<Double>, _ oeil: SIMD3<Double>) -> SIMD3<Double>
    /// Sphères (x, y, z, rayon) des zones non encore chargées (niveau 5E) : suspend les corps mobiles qui y entrent.
    func zonesNonChargees(_ spheres: [Double])
    func fermer()
}

/// Ce que reçoit un dessin écrit à la main, à chaque image : de quoi dessiner dans la passe de la scène.
struct Contexte3dHumalis {
    let appareil: MTLDevice
    let vueProjection: simd_float4x4
    let modele: simd_float4x4
    let camera: SIMD3<Float>
    let temps: Double
    let reglages: [String: Double]
    let formatCouleur: MTLPixelFormat
    let formatProfondeur: MTLPixelFormat
}

/// Un dessin 3d écrit à la main : une classe du nom du dessin, créée une fois par place dans la scène.
@MainActor protocol Dessin3dHumalis: AnyObject {
    init()
    func dessiner(_ encodeur: MTLRenderCommandEncoder, _ contexte: Contexte3dHumalis)
}

/// Un matériau d'une page : couleur, métal, rugosité, textures (couleur, relief, carte de rugosité) et répétition ;
/// lueur (et sa couleur), transparence et découpe (palier R1 du rendu réaliste, phrases 61 et 62).
struct Materiau3dJeu {
    var couleur: String? = nil
    var metal = 0.0
    var rugosite: Double? = nil
    var texture: String? = nil
    var relief: String? = nil
    var carteRugosite: String? = nil
    var repetition = 1.0
    var lueur: Double? = nil
    var couleurLueur: String? = nil
    var transparence: Double? = nil
    var decoupe = false
    var vernis: Double? = nil // @fines
    var velours: Double? = nil // @fines
    var translucidite: Double? = nil // @fines
    var refraction: Double? = nil // @fines
}

// ─── Les matrices (par colonnes, comme le web) ───
private func multiplier(_ a: [Float], _ b: [Float]) -> [Float] {
    var r = [Float](repeating: 0, count: 16)
    for c in 0..<4 { for l in 0..<4 { for k in 0..<4 { r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k] } } }
    return r
}
private let identite: [Float] = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
private func depuisTRS(_ t: [Float], _ q: [Float], _ s: [Float]) -> [Float] {
    let (x, y, z, w) = (q[0], q[1], q[2], q[3])
    return [
        (1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
        2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
        2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0,
        t[0], t[1], t[2], 1,
    ]
}
private func quaternion(_ rx: Double, _ ry: Double, _ rz: Double) -> [Float] {
    func q(_ a: [Double], _ d: Double) -> [Double] { let s = sin(d * .pi / 360); return [a[0] * s, a[1] * s, a[2] * s, cos(d * .pi / 360)] }
    func m(_ a: [Double], _ b: [Double]) -> [Double] {
        [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
    }
    return m(m(q([0, 1, 0], ry), q([1, 0, 0], rx)), q([0, 0, 1], rz)).map { Float($0) }
}
private func versSimd(_ m: [Float]) -> simd_float4x4 {
    simd_float4x4(SIMD4(m[0], m[1], m[2], m[3]), SIMD4(m[4], m[5], m[6], m[7]), SIMD4(m[8], m[9], m[10], m[11]), SIMD4(m[12], m[13], m[14], m[15]))
}
private func unite(_ v: SIMD3<Double>) -> SIMD3<Double> { let l = simd_length(v); return l > 1e-12 ? v / l : SIMD3(0, 0, 0) }
private func regarder(_ oeil: SIMD3<Double>, _ cible: SIMD3<Double>) -> simd_double4x4 {
    let z = unite(oeil - cible)
    var x = simd_cross(SIMD3(0, 1, 0), z)
    if simd_length(x) < 1e-6 { x = SIMD3(1, 0, 0) }
    x = unite(x)
    let y = simd_cross(z, x)
    return simd_double4x4(SIMD4(x.x, y.x, z.x, 0), SIMD4(x.y, y.y, z.y, 0), SIMD4(x.z, y.z, z.z, 0), SIMD4(-simd_dot(x, oeil), -simd_dot(y, oeil), -simd_dot(z, oeil), 1))
}
/// La projection de Metal : la profondeur va de 0 à 1.
private func perspective(_ champ: Double, _ rapport: Double, _ pres: Double, _ loin: Double) -> simd_double4x4 {
    let f = 1 / tan(champ * .pi / 360)
    return simd_double4x4(SIMD4(f / rapport, 0, 0, 0), SIMD4(0, f, 0, 0), SIMD4(0, 0, loin / (pres - loin), -1), SIMD4(0, 0, loin * pres / (pres - loin), 0))
}
private func enFloat(_ m: simd_double4x4) -> [Float] { (0..<4).flatMap { c in (0..<4).map { Float(m[c][$0]) } } }

/// "#rrggbb" en couleur linéaire.
@MainActor private func lineaire(_ c: String?, _ defaut: SIMD3<Float>) -> SIMD3<Float> {
    guard let c, let couleur = JeuHumalis.couleurRVB(c) else { return defaut }
    return SIMD3(pow(couleur.0, 2.2), pow(couleur.1, 2.2), pow(couleur.2, 2.2))
}

// ─── Les modèles (.hmod) ───
final class Modele3dHumalis {
    struct Primitive { var P: [Float]; var N: [Float]; var U: [Float]; var I: [UInt32]; var J: [Float]?; var W: [Float]?; var materiau: Int; var U2: [Float]? = nil } // @!vent
    struct Primitive { var P: [Float]; var N: [Float]; var U: [Float]; var I: [UInt32]; var J: [Float]?; var W: [Float]?; var materiau: Int; var U2: [Float]? = nil; var PL: [Float]? = nil } // @vent
    /// Ce que le palier R1 lit en plus dans un matériau (.hmod version 2) : lueur, occlusion cuite, alpha, double face,
    /// textures déplacées et second jeu d'UV ; nil pour un matériau qui n'en a aucun (il garde le programme d'avant).
    struct MatiereModele { var lueur: [Float]?; var forceLueur: Float; var textureLueur: Int?; var occlusion: Int?; var forceOcclusion: Float; var alpha: String?; var seuil: Float; var doubleFace: Bool; var transformations: [String: [Float]]; var uv2: [String] }
    struct Noeud { var enfants: [Int]; var m: [Float]?; var t: [Float]; var r: [Float]; var s: [Float]; var maillage: Int?; var peau: Int? }
    struct Canal { var noeud: Int; var chemin: String; var T: [Float]; var V: [Float]; var marche: Bool }
    struct Piste { var nom: String; var duree: Float; var canaux: [Canal] }
    var primitives: [[Primitive]] = []
    var materiaux: [(couleur: [Float], metal: Float, rugosite: Float, texture: Int?, relief: Int?, carteRugosite: Int?)] = []
    var matieres: [MatiereModele?] = []
    var fines: [[SIMD4<Float>]?] = [] // @fines
    var images: [Data] = []
    var noeuds: [Noeud] = []
    var racines: [Int] = []
    var peaux: [(articulations: [Int], inverses: [Float])] = []
    var pistes: [Piste] = []
    var centreBoite: [Float] = [0.0, 0.0, 0.0]
    var rayonBoite: Float = 1.0
    var boiteY: [Float] = [0, 1] // @vent

    init?(_ octets: Data) {
        guard octets.count >= 12, octets.prefix(4) == Data("HMOD".utf8) else { return nil }
        let u32 = { (o: Int) -> Int in Int(octets.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: o, as: UInt32.self).littleEndian }) }
        let longueur = u32(8)
        guard longueur > 0, longueur <= octets.count - 12,
              let json = try? JSONSerialization.jsonObject(with: octets.subdata(in: 12..<(12 + longueur))) as? [String: Any] else { return nil }
        let debut = 12 + longueur
        var invalide = false
        func bornes(_ o: Int, _ nb: Int, _ tailleElt: Int) -> Bool {
            o >= 0 && nb >= 0 && o <= octets.count - debut && nb <= (octets.count - debut - o) / tailleElt
        }
        func f(_ a: Any?) -> [Float] {
            guard let a = a as? [Int], a.count == 2 else { if a != nil { invalide = true }; return [] }
            guard bornes(a[0], a[1], 4) else { invalide = true; return [] }
            return octets.withUnsafeBytes { b in (0..<a[1]).map { b.loadUnaligned(fromByteOffset: debut + a[0] + $0 * 4, as: Float.self) } }
        }
        func e(_ a: Any?) -> [UInt32] {
            guard let a = a as? [Int], a.count == 2 else { if a != nil { invalide = true }; return [] }
            guard bornes(a[0], a[1], 4) else { invalide = true; return [] }
            return octets.withUnsafeBytes { b in (0..<a[1]).map { b.loadUnaligned(fromByteOffset: debut + a[0] + $0 * 4, as: UInt32.self).littleEndian } }
        }
        primitives = (json["maillages"] as? [[[String: Any]]] ?? []).map { liste in
            liste.map { p in Primitive(P: f(p["positions"]), N: f(p["normales"]), U: f(p["uvs"]), I: e(p["indices"]), J: p["articulations"] == nil ? nil : f(p["articulations"]), W: p["poids"] == nil ? nil : f(p["poids"]), materiau: p["materiau"] as? Int ?? -1, U2: p["uvs2"] == nil ? nil : f(p["uvs2"])) } // @!vent
            liste.map { p in Primitive(P: f(p["positions"]), N: f(p["normales"]), U: f(p["uvs"]), I: e(p["indices"]), J: p["articulations"] == nil ? nil : f(p["articulations"]), W: p["poids"] == nil ? nil : f(p["poids"]), materiau: p["materiau"] as? Int ?? -1, U2: p["uvs2"] == nil ? nil : f(p["uvs2"]), PL: p["plie"] == nil ? nil : f(p["plie"])) } // @vent
        }
        materiaux = (json["materiaux"] as? [[String: Any]] ?? []).map { m in
            let coul = (m["couleur"] as? [Double] ?? [1, 1, 1, 1]).map { Float($0) }
            if coul.count < 4 { invalide = true }
            return (coul.count >= 4 ? coul : [1, 1, 1, 1], Float(m["metal"] as? Double ?? 1), Float(m["rugosite"] as? Double ?? 1), m["texture"] as? Int, m["relief"] as? Int, m["carteRugosite"] as? Int)
        }
        let champsMatiere = ["lueur", "textureLueur", "occlusion", "alpha", "doubleFace", "transformations", "uv2"]
        matieres = (json["materiaux"] as? [[String: Any]] ?? []).map { m in
            guard champsMatiere.contains(where: { m[$0] != nil }) else { return nil }
            let transformations = (m["transformations"] as? [String: [Double]] ?? [:]).mapValues { $0.map { Float($0) } }
            return MatiereModele(lueur: (m["lueur"] as? [Double])?.map { Float($0) }, forceLueur: Float(m["forceLueur"] as? Double ?? 1), textureLueur: m["textureLueur"] as? Int, occlusion: m["occlusion"] as? Int, forceOcclusion: Float(m["forceOcclusion"] as? Double ?? 1), alpha: m["alpha"] as? String, seuil: Float(m["seuil"] as? Double ?? 0.5), doubleFace: m["doubleFace"] as? Bool ?? false, transformations: transformations, uv2: m["uv2"] as? [String] ?? [])
        }
        // @fines:debut
        fines = (json["materiaux"] as? [[String: Any]] ?? []).map { m in
            guard m["vernis"] != nil || m["velours"] != nil || m["translucidite"] != nil || m["refraction"] != nil else { return nil }
            let n = { (cle: String, defaut: Double) -> Float in Float(m[cle] as? Double ?? defaut) }
            let teinte = (m["couleurVelours"] as? [Double] ?? [0, 0, 0]).map { Float($0) }
            guard teinte.count >= 3 else { invalide = true; return nil }
            // f2.z : la transmission du modèle (palier R4c), que le moteur lit pour en faire un transparent.
            var f = finesDe(vernis: n("vernis", 0), rugositeVernis: n("rugositeVernis", ${RUGOSITE_VERNIS}), teinte: SIMD3(teinte[0], teinte[1], teinte[2]), rugositeVelours: Float(m["rugositeVelours"] as? Double ?? m["rugosite"] as? Double ?? 0.5), translucidite: n("translucidite", 0), epaisseur: n("epaisseur", 0.1), refraction: n("refraction", 1.5))
            f[2].z = n("transparence", 0)
            return f
        }
        // @fines:fin
        images = (json["images"] as? [[String: Any]] ?? []).map { im in
            guard let d = im["debut"] as? Int, let l = im["longueur"] as? Int, bornes(d, l, 1) else { invalide = true; return Data() }
            let o = debut + d
            return octets.subdata(in: o..<(o + l))
        }
        noeuds = (json["noeuds"] as? [[String: Any]] ?? []).map { n in
            let mat = (n["m"] as? [Double])?.map { Float($0) }
            let t = (n["t"] as? [Double] ?? [0, 0, 0]).map { Float($0) }
            let r = (n["r"] as? [Double] ?? [0, 0, 0, 1]).map { Float($0) }
            let s = (n["s"] as? [Double] ?? [1, 1, 1]).map { Float($0) }
            if (mat != nil && mat!.count < 16) || t.count < 3 || r.count < 4 || s.count < 3 { invalide = true }
            return Noeud(enfants: n["enfants"] as? [Int] ?? [], m: mat, t: t.count >= 3 ? t : [0, 0, 0], r: r.count >= 4 ? r : [0, 0, 0, 1], s: s.count >= 3 ? s : [1, 1, 1], maillage: n["maillage"] as? Int, peau: n["peau"] as? Int)
        }
        racines = json["racines"] as? [Int] ?? []
        peaux = (json["peaux"] as? [[String: Any]] ?? []).map { ($0["articulations"] as? [Int] ?? [], f($0["inverses"])) }
        pistes = (json["animations"] as? [[String: Any]] ?? []).map { a in
            Piste(nom: a["nom"] as? String ?? "", duree: Float(a["duree"] as? Double ?? 0), canaux: (a["canaux"] as? [[String: Any]] ?? []).map { c in
                Canal(noeud: c["noeud"] as? Int ?? 0, chemin: c["chemin"] as? String ?? "t", T: f(c["temps"]), V: f(c["valeurs"]), marche: c["marche"] as? Bool ?? false)
            })
        }
        if invalide { return nil }
        // Refuser les indices de nœuds négatifs, hors limites ou cycliques avant tout parcours.
        var etatNoeud = [UInt8](repeating: 0, count: noeuds.count)
        var pile: [(Int, Bool)] = []
        for r in racines {
            guard r >= 0, r < noeuds.count else { return nil }
            if etatNoeud[r] == 0 { pile.append((r, false)) }
            while let (idx, sortie) = pile.popLast() {
                if sortie {
                    etatNoeud[idx] = 2
                } else if etatNoeud[idx] == 1 {
                    return nil
                } else if etatNoeud[idx] == 0 {
                    etatNoeud[idx] = 1
                    pile.append((idx, true))
                    for e in noeuds[idx].enfants {
                        guard e >= 0, e < noeuds.count else { return nil }
                        if etatNoeud[e] == 1 { return nil }
                        if etatNoeud[e] == 0 { pile.append((e, false)) }
                    }
                }
            }
        }
        if let boite = json["boite"] as? [String: Any],
           let mn = boite["min"] as? [Double], mn.count >= 3,
           let mx = boite["max"] as? [Double], mx.count >= 3 {
            centreBoite = [Float((mn[0] + mx[0]) * 0.5), Float((mn[1] + mx[1]) * 0.5), Float((mn[2] + mx[2]) * 0.5)]
            let dx = Float(mx[0] - mn[0]), dy = Float(mx[1] - mn[1]), dz = Float(mx[2] - mn[2])
            rayonBoite = max(0.25, sqrt(dx * dx + dy * dy + dz * dz) * 0.5)
            boiteY = [Float(mn[1]), Float(mx[1])] // @vent
        }
    }

    /// Les matrices des nœuds à ce moment de cette animation (en boucle).
    /// Les sommets et les triangles du modèle au repos, dans son repère (niveau 4 : sa forme solide).
    func geometrie() -> (points: [Float], indices: [UInt32]) {
        let mondes = poses(nil, 0)
        var points: [Float] = [], indices: [UInt32] = []
        for (i, noeud) in noeuds.enumerated() {
            guard let maillage = noeud.maillage, maillage >= 0, maillage < primitives.count else { continue }
            let m = noeud.peau != nil ? identite : mondes[i]
            guard m.count >= 16 else { continue }
            for p in primitives[maillage] {
                guard p.P.count >= 3 else { continue }
                let base = UInt32(points.count / 3)
                for v in stride(from: 0, to: p.P.count - 2, by: 3) {
                    let (x, y, z) = (p.P[v], p.P[v + 1], p.P[v + 2])
                    for l in 0..<3 { points.append(m[l] * x + m[4 + l] * y + m[8 + l] * z + m[12 + l]) }
                }
                indices.append(contentsOf: p.I.map { $0 + base })
            }
        }
        return (points, indices)
    }

    struct PoseLocale { var m: [Float]?; var t: [Float]; var r: [Float]; var s: [Float] }
    final class EtatAnimModele {
        var cle: String?
        var temps: Float = 0
        var fonduPose: [PoseLocale]?
        var fonduDuree: Float = 0
        var fonduEcoule: Float = 0
        var dernierePose: [PoseLocale]?
    }

    private static func slerpQuat(_ q1: [Float], _ q2: [Float], _ frac: Float) -> [Float] {
        var d = q1[0] * q2[0] + q1[1] * q2[1] + q1[2] * q2[2] + q1[3] * q2[3]
        var b0 = q2[0], b1 = q2[1], b2 = q2[2], b3 = q2[3]
        if d < 0 { b0 = -b0; b1 = -b1; b2 = -b2; b3 = -b3; d = -d }
        d = min(1, d)
        var w1 = 1 - frac, w2 = frac
        if d < 0.9995 {
            let o = acos(d), so = sin(o)
            w1 = sin((1 - frac) * o) / so
            w2 = sin(frac * o) / so
        }
        let qx = q1[0] * w1 + b0 * w2, qy = q1[1] * w1 + b1 * w2, qz = q1[2] * w1 + b2 * w2, qw = q1[3] * w1 + b3 * w2
        let len = sqrt(qx * qx + qy * qy + qz * qz + qw * qw)
        let inv: Float = len > 0 ? 1 / len : 1
        return [qx * inv, qy * inv, qz * inv, qw * inv]
    }

    func echantillonnerPose(_ animation: String?, _ tempsLocal: Float, _ boucle: Bool) -> [PoseLocale] {
        var locaux = noeuds.map { PoseLocale(m: $0.m, t: $0.t, r: $0.r, s: $0.s) }
        if let nom = animation, let piste = pistes.first(where: { $0.nom == nom }), piste.duree > 0 {
            let t: Float
            if boucle {
                let rem = tempsLocal.truncatingRemainder(dividingBy: piste.duree)
                t = rem < 0 ? rem + piste.duree : rem
            } else {
                t = min(piste.duree, max(0, tempsLocal))
            }
            for c in piste.canaux where c.noeud >= 0 && c.noeud < locaux.count && locaux[c.noeud].m == nil && !c.T.isEmpty {
                let k = c.chemin == "r" ? 4 : 3
                var i = 0
                var j = 0
                var frac: Float = 0
                if t <= c.T[0] {
                    i = 0; j = 0; frac = 0
                } else if t >= c.T[c.T.count - 1] {
                    i = c.T.count - 1; j = i; frac = 0
                } else {
                    while i < c.T.count - 1 && c.T[i + 1] <= t { i += 1 }
                    j = min(i + 1, c.T.count - 1)
                    frac = c.T[j] > c.T[i] && !c.marche ? min(1, max(0, (t - c.T[i]) / (c.T[j] - c.T[i]))) : 0
                }
                guard j * k + k <= c.V.count, i * k + k <= c.V.count else { continue }
                let vA = Array(c.V[(i * k)..<(i * k + k)])
                let vB = Array(c.V[(j * k)..<(j * k + k)])
                if k == 4 {
                    locaux[c.noeud].r = Self.slerpQuat(vA, vB, frac)
                } else {
                    let v = [vA[0] + (vB[0] - vA[0]) * frac, vA[1] + (vB[1] - vA[1]) * frac, vA[2] + (vB[2] - vA[2]) * frac]
                    if c.chemin == "t" { locaux[c.noeud].t = v } else { locaux[c.noeud].s = v }
                }
            }
        }
        return locaux
    }

    func melangerPoses(_ p1: [PoseLocale], _ p2: [PoseLocale], _ facteur: Float) -> [PoseLocale] {
        let f = min(1, max(0, facteur))
        return p1.enumerated().map { idx, l1 in
            guard idx < p2.count, l1.m == nil, p2[idx].m == nil else { return l1 }
            let l2 = p2[idx]
            return PoseLocale(
                m: nil,
                t: [l1.t[0] + (l2.t[0] - l1.t[0]) * f, l1.t[1] + (l2.t[1] - l1.t[1]) * f, l1.t[2] + (l2.t[2] - l1.t[2]) * f],
                r: Self.slerpQuat(l1.r, l2.r, f),
                s: [l1.s[0] + (l2.s[0] - l1.s[0]) * f, l1.s[1] + (l2.s[1] - l1.s[1]) * f, l1.s[2] + (l2.s[2] - l1.s[2]) * f]
            )
        }
    }

    func matricesMondes(_ locaux: [PoseLocale]) -> [[Float]] {
        var mondes = [[Float]](repeating: identite, count: noeuds.count)
        var visites = [Bool](repeating: false, count: noeuds.count)
        var pile: [(Int, [Float])] = []
        for r in racines where r >= 0 && r < noeuds.count { pile.append((r, identite)) }
        while let (i, parent) = pile.popLast() {
            if visites[i] { continue }
            visites[i] = true
            let l = locaux[i]
            let m = multiplier(parent, l.m ?? depuisTRS(l.t, l.r, l.s))
            mondes[i] = m
            for e in noeuds[i].enfants where e >= 0 && e < noeuds.count && !visites[e] {
                pile.append((e, m))
            }
        }
        return mondes
    }

    func poses(_ animation: String?, _ temps: Float) -> [[Float]] {
        matricesMondes(echantillonnerPose(animation, temps, true))
    }

    func evaluer(_ f: Forme3dJeu, _ dt: Float, _ etat: EtatAnimModele) -> [[Float]] {
        let boucle = !f.sansBoucle
        let vitesse = Float((f.vitesseAnim ?? 1.0) > 0 ? (f.vitesseAnim ?? 1.0) : 1.0)
        let dureeFondu = Float(max(0.0, f.fondu ?? 0.0))
        let estMelange = f.melange1 != nil && f.melange2 != nil
        let cleCible = estMelange ? "mel:\(f.melange1!)\0\(f.melange2!)" : "anim:\(f.animation ?? "")"
        let pasSec = max(0, dt)
        if etat.cle == nil {
            etat.cle = cleCible
            etat.temps = 0
            etat.fonduPose = nil
            etat.fonduDuree = 0
            etat.fonduEcoule = 0
        } else if cleCible != etat.cle {
            if dureeFondu > 0, let derniere = etat.dernierePose {
                etat.fonduPose = derniere
                etat.fonduDuree = dureeFondu
                etat.fonduEcoule = 0
            } else {
                etat.fonduPose = nil
                etat.fonduDuree = 0
                etat.fonduEcoule = 0
            }
            etat.cle = cleCible
            etat.temps = 0
        } else {
            etat.temps += pasSec * vitesse
            if etat.fonduPose != nil {
                etat.fonduEcoule += pasSec
                if etat.fonduEcoule >= etat.fonduDuree { etat.fonduPose = nil }
            }
        }
        var pose: [PoseLocale]
        if estMelange {
            let p1 = echantillonnerPose(f.melange1, etat.temps, boucle)
            let p2 = echantillonnerPose(f.melange2, etat.temps, boucle)
            pose = melangerPoses(p1, p2, Float(min(1.0, max(0.0, f.melangeFacteur))))
        } else {
            pose = echantillonnerPose(f.animation, etat.temps, boucle)
        }
        if let fp = etat.fonduPose {
            let alpha: Float = etat.fonduDuree > 0 ? min(1, max(0, etat.fonduEcoule / etat.fonduDuree)) : 1
            pose = melangerPoses(fp, pose, alpha)
        }
        etat.dernierePose = pose
        return matricesMondes(pose)
    }

    /// Matrices d'os à plat (${entierSwift(OS_MAX)} × 16 flottants) pour la déformation sur la carte graphique.
    func matricesOs(_ indice: Int, _ mondes: [[Float]]) -> [Float] {
        let s = peaux[indice]
        let compte = min(${entierSwift(OS_MAX)}, s.articulations.count)
        var sortie = [Float](repeating: 0, count: ${entierSwift(OS_MAX)} * 16)
        for k in 0..<compte {
            let n = s.articulations[k]
            let os = multiplier(mondes[n], Array(s.inverses[(k * 16)..<(k * 16 + 16)]))
            let base = k * 16
            for c in 0..<16 { sortie[base + c] = os[c] }
        }
        for k in compte..<${entierSwift(OS_MAX)} {
            let base = k * 16
            sortie[base] = 1; sortie[base + 5] = 1; sortie[base + 10] = 1; sortie[base + 15] = 1
        }
        return sortie
    }
}

// ─── Les géométries : cube, sphère et plan, de taille 1, centrés ───
private func geometrieCube() -> (P: [Float], N: [Float], U: [Float], I: [UInt32]) {
    let faces: [([Float], [Float], [Float])] = [([1, 0, 0], [0, 0, -1], [0, 1, 0]), ([-1, 0, 0], [0, 0, 1], [0, 1, 0]), ([0, 1, 0], [1, 0, 0], [0, 0, -1]), ([0, -1, 0], [1, 0, 0], [0, 0, 1]), ([0, 0, 1], [1, 0, 0], [0, 1, 0]), ([0, 0, -1], [-1, 0, 0], [0, 1, 0])]
    var P: [Float] = [], N: [Float] = [], U: [Float] = [], I: [UInt32] = []
    for (f, (n, x, y)) in faces.enumerated() {
        for (a, b) in [(Float(-1), Float(-1)), (1, -1), (1, 1), (-1, 1)] {
            P += (0..<3).map { (n[$0] + a * x[$0] + b * y[$0]) / 2 }
            N += n
            U += [(a + 1) / 2, (1 - b) / 2]
        }
        let o = UInt32(f * 4)
        I += [o, o + 1, o + 2, o, o + 2, o + 3]
    }
    return (P, N, U, I)
}
private func geometrieSphere() -> (P: [Float], N: [Float], U: [Float], I: [UInt32]) {
    var P: [Float] = [], N: [Float] = [], U: [Float] = [], I: [UInt32] = []
    let (L, H) = (32, 16)
    for y in 0...H { for x in 0...L {
        let t = Float(y) / Float(H) * .pi, f = Float(x) / Float(L) * .pi * 2
        let v: [Float] = [sin(t) * cos(f), cos(t), -sin(t) * sin(f)]
        P += v; N += v; U += [Float(x) / Float(L), Float(y) / Float(H)]
    } }
    for y in 0..<H { for x in 0..<L { let a = UInt32(y * (L + 1) + x), b = a + UInt32(L + 1); I += [a, b, a + 1, a + 1, b, b + 1] } }
    return (P, N, U, I)
}
private let geometriePlan: (P: [Float], N: [Float], U: [Float], I: [UInt32]) = ([-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5, -0.5, 0, -0.5], [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], [0, 1, 1, 1, 1, 0, 0, 0], [0, 1, 2, 0, 2, 3])

// ─── La matière (palier R1 du rendu réaliste) : lueur, occlusion cuite, découpe, mélange, UV déplacées ───
/// La matière d'un dessin : les 12 vec4 du programme « matière » (même ordre que nuanceurs.ts), son mode d'alpha
/// (0 opaque, 1 découpe, 2 mélange), ses faces et ses images.
struct Matiere3dHumalis {
    var valeurs: [SIMD4<Float>]
    var mode: Int
    var doubleFace: Bool
    var texture: MTLTexture?
    var lueur: MTLTexture?
    var occlusion: MTLTexture?
    var decoupe: Bool { valeurs[11].z > 0 }
    var fine: Bool { valeurs.count > ${TAILLE_MATIERE} } // @fines
    var refringent: Bool { mode == 2 && valeurs.count > ${TAILLE_MATIERE} && valeurs[15].x > 1 } // @fines
}
// @fines:debut
/// Les matières fines (palier R4) : les quatre vec4 de plus (12 à 15) — vernis (force, rugosité), velours (teinte,
/// rugosité), translucidité (force, épaisseur), réfraction (indice, épaisseur).
private func finesDe(vernis: Float, rugositeVernis: Float, teinte: SIMD3<Float>, rugositeVelours: Float, translucidite: Float, epaisseur: Float, refraction: Float) -> [SIMD4<Float>] {
    [SIMD4(vernis, rugositeVernis, 0, 0), SIMD4(teinte.x, teinte.y, teinte.z, rugositeVelours), SIMD4(translucidite, epaisseur, 0, 0), SIMD4(refraction, epaisseur, 0, 0)]
}
/// Les remplacements de la variante « fines » (les mêmes que ceux vérifiés à la compilation de Humalis).
private let finesMsl: [(String, String)] = [${remplacementsFines('msl').map((r) => `(${JSON.stringify(r.avant)}, ${JSON.stringify(r.apres)})`).join(', ')}]
private func versFinesMsl(_ source: String) -> String { finesMsl.reduce(source) { $0.replacingOccurrences(of: $1.0, with: $1.1) } }
// @fines:fin
// @vent:debut
/// Les remplacements de la variante « vent » d'une bibliothèque Metal (les mêmes que ceux vérifiés à la compilation de Humalis).
private let ventMsl: [(String, String)] = [${remplacementsVent('msl').map((r) => `(${JSON.stringify(r.avant)}, ${JSON.stringify(r.apres)})`).join(', ')}]
private func versVentMsl(_ source: String) -> String { ventMsl.reduce(source) { $0.replacingOccurrences(of: $1.0, with: $1.1) } }
/// Le vent d'un dessin : ses trois float4 (direction et force ; temps, boîte et peinture ; place et échelle) et la peinture de ce qui plie.
typealias VentDessinHumalis = (reglages: [SIMD4<Float>], plie: MTLBuffer)
// @vent:fin
// @studio:debut
private let studioMsl: [(String, String)] = [${remplacementsStudio('msl').map((r) => `(${JSON.stringify(r.avant)}, ${JSON.stringify(r.apres)})`).join(', ')}]
private func versStudioMsl(_ source: String) -> String {
    guard !source.contains("eclairementStudioHumalis") else { return source }
    return studioMsl.reduce(source) { $0.replacingOccurrences(of: $1.0, with: $1.1) }
}
private func bibStudioMsl(_ dev: MTLDevice, source: String, options: MTLCompileOptions?) throws -> MTLLibrary {
    let s = source.contains("fragment float4 pixelsHumalis(") ? versStudioMsl(source) : source
    return try dev.makeLibrary(source: s, options: options)
}
@MainActor private func preparerStudioMetal(_ liste: [Forme3dJeu]) -> [SIMD4<Float>] {
    var tampon = [SIMD4<Float>](repeating: .zero, count: 1 + ${LUMIERES_STUDIO_MAX} * 5)
    let studio = Array(liste.filter { $0.genre == "projecteur" || $0.genre == "panneau" }.prefix(${LUMIERES_STUDIO_MAX}))
    tampon[0] = SIMD4<Float>(Float(studio.count), 0, 0, 0)
    for (i, s) in studio.enumerated() {
        let p = SIMD3<Double>(s.x, s.y, s.z)
        let c = SIMD3<Double>(s.cx, s.cy, s.cz)
        let d = unite(c - p)
        let portee = Float(max(0.01, s.portee))
        let estPanneau = s.genre == "panneau"
        let intensite = Float(max(0.0, s.i ?? (estPanneau ? 8.0 : 10.0)))
        let col = lineaire(s.couleur, SIMD3<Float>(1, 1, 1)) * intensite
        let b = 1 + i * 5
        tampon[b] = SIMD4<Float>(Float(p.x), Float(p.y), Float(p.z), portee)
        if estPanneau {
            let ref = abs(d.y) > 0.99 ? SIMD3<Double>(0, 0, 1) : SIMD3<Double>(0, 1, 0)
            let u = unite(simd_cross(ref, d))
            let v = unite(simd_cross(d, u))
            tampon[b + 1] = SIMD4<Float>(Float(d.x), Float(d.y), Float(d.z), -2.0)
            tampon[b + 2] = SIMD4<Float>(col.x, col.y, col.z, 0.0)
            tampon[b + 3] = SIMD4<Float>(Float(u.x), Float(u.y), Float(u.z), Float(max(0.01, s.l) * 0.5))
            tampon[b + 4] = SIMD4<Float>(Float(v.x), Float(v.y), Float(v.z), Float(max(0.01, s.h) * 0.5))
        } else {
            let demi = Float(max(5.0, min(170.0, s.champ)) * 0.5 * Double.pi / 180.0)
            tampon[b + 1] = SIMD4<Float>(Float(d.x), Float(d.y), Float(d.z), cos(demi))
            tampon[b + 2] = SIMD4<Float>(col.x, col.y, col.z, cos(demi * 0.8))
        }
    }
    return tampon
}
// @studio:fin
private let texturesMatiere = ["texture", "relief", "carteRugosite", "textureLueur", "occlusion"]
private func remplirMatiere(rep: Float, transformations: [String: [Float]], uv2: [String], lueur: SIMD3<Float>, aTexLueur: Bool, forceOcclusion: Float, mode: Int, seuil: Float, alpha: Float) -> [SIMD4<Float>] {
    var v: [SIMD4<Float>] = []
    for nom in texturesMatiere {
        let t = transformations[nom].flatMap { $0.count == 6 ? $0 : nil } ?? [rep, 0, 0, 0, rep, 0]
        v.append(SIMD4(t[0], t[1], t[2], uv2.contains(nom) ? 1 : 0))
        v.append(SIMD4(t[3], t[4], t[5], 0))
    }
    v.append(SIMD4(lueur.x, lueur.y, lueur.z, aTexLueur ? 1 : 0))
    v.append(SIMD4(forceOcclusion, Float(mode), seuil, alpha))
    return v
}
/// Les UV des programmes « matière » : les deux jeux à la suite (u, v, u2, v2) ; le second reprend le premier s'il manque.
private func uv4De(_ U: [Float], _ U2: [Float]?) -> [Float] {
    let n = U.count / 2
    let second = U2.flatMap { $0.count == U.count ? $0 : nil } ?? U
    var r = [Float](repeating: 0, count: n * 4)
    for i in 0..<n {
        r[i * 4] = U[i * 2]; r[i * 4 + 1] = U[i * 2 + 1]
        r[i * 4 + 2] = second[i * 2]; r[i * 4 + 3] = second[i * 2 + 1]
    }
    return r
}
/// Le centre d'une primitive dans son repère (pour trier les transparents).
private func centreDe(_ P: [Float]) -> [Float] {
    guard P.count >= 3 else { return [0, 0, 0] }
    var mn: [Float] = [P[0], P[1], P[2]], mx: [Float] = [P[0], P[1], P[2]]
    for i in stride(from: 0, to: P.count - 2, by: 3) { for k in 0..<3 { mn[k] = min(mn[k], P[i + k]); mx[k] = max(mx[k], P[i + k]) } }
    return [(mn[0] + mx[0]) / 2, (mn[1] + mx[1]) / 2, (mn[2] + mx[2]) / 2]
}
private func placerPoint(_ m: [Float], _ p: [Float]) -> SIMD3<Double> {
    SIMD3(Double(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]), Double(m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]), Double(m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]))
}

/// Ce que la carte reçoit pour un objet et pour la lumière (les mêmes champs que les structures MSL).
private struct ObjetMetal { var modele: simd_float4x4; var vueProjection: simd_float4x4; var n0: SIMD4<Float>; var n1: SIMD4<Float>; var n2: SIMD4<Float> }
private struct OmbreObjetMetal { var modele: simd_float4x4; var lumiereVP: simd_float4x4 }

private final class TamponGpuInstancesMetal {
    var buffer: MTLBuffer? = nil
    var cap = 0
    var nb = 0
    var copie: [Float] = []
    func maj(_ appareil: MTLDevice, _ nouveau: [Float], _ nbNouveau: Int) {
        if nbNouveau <= 0 { nb = 0; return }
        if buffer == nil || nbNouveau > cap {
            var nCap = max(16, cap)
            while nCap < nbNouveau { nCap *= 2 }
            buffer = appareil.makeBuffer(length: nCap * 64, options: .storageModeShared)
            cap = nCap
            copie = [Float](repeating: 0.0, count: nCap * 16)
            if let buf = buffer {
                nouveau.withUnsafeBufferPointer { ptr in
                    if let base = ptr.baseAddress { memcpy(buf.contents(), base, nbNouveau * 64) }
                }
                for i in 0..<(nbNouveau * 16) { copie[i] = nouveau[i] }
            }
            nb = nbNouveau
            return
        }
        guard let buf = buffer else { nb = 0; return }
        if nbNouveau != nb {
            nouveau.withUnsafeBufferPointer { ptr in
                if let base = ptr.baseAddress { memcpy(buf.contents(), base, nbNouveau * 64) }
            }
            for i in 0..<(nbNouveau * 16) { copie[i] = nouveau[i] }
            nb = nbNouveau
            return
        }
        var debut = -1
        var fin = -1
        for i in 0..<nbNouveau {
            let base = i * 16
            var diff = false
            for k in 0..<16 { if nouveau[base + k] != copie[base + k] { diff = true; break } }
            if diff {
                if debut == -1 { debut = i }
                fin = i
            }
        }
        if debut == -1 { return }
        let compte = fin - debut + 1
        nouveau.withUnsafeBufferPointer { ptr in
            if let base = ptr.baseAddress {
                memcpy(buf.contents().advanced(by: debut * 64), base.advanced(by: debut * 16), compte * 64)
            }
        }
        for i in (debut * 16)..<((fin + 1) * 16) { copie[i] = nouveau[i] }
    }
}

private final class LotInstancesMetal {
    var cap = 0
    var nbSource = 0
    var initFait = false
    var champs: [Float] = []
    var matrices: [Float] = []
    var etatLod: [UInt8] = []
    var bufP: [Float] = []
    var bufL: [Float] = []
    var bufOP: [Float] = []
    var bufOL: [Float] = []
    var oeil = SIMD3<Double>(0.0, 0.0, 0.0)
    var vp = simd_float4x4(0)
    var portee = -1.0
    var seuil = -1.0
    var pOmb = -1.0
    let gpuP = TamponGpuInstancesMetal()
    let gpuL = TamponGpuInstancesMetal()
    let gpuOP = TamponGpuInstancesMetal()
    let gpuOL = TamponGpuInstancesMetal()
}

private func choisirLodSwift(_ dist: Double, _ seuil: Double, _ etaitLointain: Bool?) -> Bool {
    if !(seuil > 0.0) { return false }
    guard let prev = etaitLointain else { return dist > seuil }
    let marge = seuil * ${reelSwift(MARGE_LOD)}
    return prev ? dist >= seuil - marge : dist > seuil + marge
}

private func plansFrustumMetal(_ m: simd_float4x4) -> [SIMD4<Float>] {
    let r0 = SIMD4<Float>(m.columns.0.x, m.columns.1.x, m.columns.2.x, m.columns.3.x)
    let r1 = SIMD4<Float>(m.columns.0.y, m.columns.1.y, m.columns.2.y, m.columns.3.y)
    let r2 = SIMD4<Float>(m.columns.0.z, m.columns.1.z, m.columns.2.z, m.columns.3.z)
    let r3 = SIMD4<Float>(m.columns.0.w, m.columns.1.w, m.columns.2.w, m.columns.3.w)
    func norm(_ p: SIMD4<Float>) -> SIMD4<Float> {
        let l = sqrt(p.x * p.x + p.y * p.y + p.z * p.z)
        return l > 0.0 ? p / l : p
    }
    return [norm(r3 + r0), norm(r3 - r0), norm(r3 + r1), norm(r3 - r1), norm(r2), norm(r3 - r2)]
}

private func ecrireMatriceInstanceSwift(_ cible: inout [Float], _ off: Int, _ d: Instance3dDonnee) {
    let rad: Float = Float.pi / 180.0
    let sx = sin(d.rx * rad * 0.5), cx = cos(d.rx * rad * 0.5)
    let sy = sin(d.ry * rad * 0.5), cy = cos(d.ry * rad * 0.5)
    let sz = sin(d.rz * rad * 0.5), cz = cos(d.rz * rad * 0.5)
    let yx = cy * sx, yy = sy * cx, yz = -sy * sx, yw = cy * cx
    let qx = yx * cz + yy * sz, qy = -yx * sz + yy * cz, qz = yw * sz + yz * cz, qw = yw * cz - yz * sz
    let e = d.e
    cible[off] = (1.0 - 2.0 * (qy * qy + qz * qz)) * e
    cible[off + 1] = 2.0 * (qx * qy + qz * qw) * e
    cible[off + 2] = 2.0 * (qx * qz - qy * qw) * e
    cible[off + 3] = 0.0
    cible[off + 4] = 2.0 * (qx * qy - qz * qw) * e
    cible[off + 5] = (1.0 - 2.0 * (qx * qx + qz * qz)) * e
    cible[off + 6] = 2.0 * (qy * qz + qx * qw) * e
    cible[off + 7] = 0.0
    cible[off + 8] = 2.0 * (qx * qz + qy * qw) * e
    cible[off + 9] = 2.0 * (qy * qz - qx * qw) * e
    cible[off + 10] = (1.0 - 2.0 * (qx * qx + qy * qy)) * e
    cible[off + 11] = 0.0
    cible[off + 12] = d.x; cible[off + 13] = d.y; cible[off + 14] = d.z; cible[off + 15] = 1.0
}
private struct CielParamMetal { var invVueProj = simd_float4x4(1); var camera = SIMD4<Float>(0, 0, 0, 0); var soleil = SIMD4<Float>(0, 1, 0, 0); var reglages = SIMD4<Float>(0, 0, 0, 0) }
private struct LumieresMetal {
    var camera = SIMD4<Float>(0, 0, 0, 0)
    var couleur = SIMD4<Float>(1, 1, 1, 1)
    var reglages = SIMD4<Float>(0, 0.5, 0, 1)
    var soleilDirection = SIMD4<Float>(0, -1, 0, 0)
    var soleil = SIMD4<Float>(0, 0, 0, 0)
    var ambiante = SIMD4<Float>(0, 0, 0, 0)
    var positions: (SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>) = (.zero, .zero, .zero, .zero, .zero, .zero, .zero, .zero)
    var couleurs: (SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>, SIMD4<Float>) = (.zero, .zero, .zero, .zero, .zero, .zero, .zero, .zero)
    var matricesOmbres: (simd_float4x4, simd_float4x4, simd_float4x4) = (simd_float4x4(1), simd_float4x4(1), simd_float4x4(1))
    var coupesOmbres = SIMD4<Float>(0, 0, 0, 0)
    var brouillard = SIMD4<Float>(0, 0, 0, 0)
    var brouillardCouleur = SIMD4<Float>(0.7, 0.78, 0.85, 0)
    var soleilCiel = SIMD4<Float>(0, 1, 0, 0)
    var materiauRiche = SIMD4<Float>(1, 0, 0, 0)
    var couleurPente = SIMD4<Float>(1, 1, 1, 1)
    var reglagesPente = SIMD4<Float>(0, 0.5, 1, 0)
}

/// Projection orthographique Metal (profondeur 0..1).
private func orthoMetal(_ g: Double, _ d: Double, _ b: Double, _ h: Double, _ pres: Double, _ loin: Double) -> simd_double4x4 {
    simd_double4x4(
        SIMD4(2 / (d - g), 0, 0, 0),
        SIMD4(0, 2 / (h - b), 0, 0),
        SIMD4(0, 0, -1 / (loin - pres), 0),
        SIMD4(-(d + g) / (d - g), -(h + b) / (h - b), -pres / (loin - pres), 1)
    )
}
private func mix3(_ u: SIMD3<Float>, _ v: SIMD3<Float>, _ t: Float) -> SIMD3<Float> { u + (v - u) * t }
private func etatCielPhysique(_ heure: Double) -> (versSoleil: SIMD3<Double>, dirLumiere: SIMD3<Double>, couleurSoleil: SIMD3<Float>, forceSoleil: Float, ambiante: SIMD3<Float>, horizon: SIMD3<Float>) {
    let h = ((heure.truncatingRemainder(dividingBy: 24)) + 24).truncatingRemainder(dividingBy: 24)
    let angle = ((h - 6) / 12) * .pi
    let versSoleil = unite(SIMD3(cos(angle), sin(angle), -0.35))
    let dirLumiere = -versSoleil
    let sh = Float(versSoleil.y)
    let jour = max(0, min(1, (sh + 0.05) / 0.35))
    let soir = max(0, min(1, 1 - abs(sh - 0.04) / 0.26))
    let couleurSoleil = mix3(SIMD3(1.0, 0.48, 0.16), SIMD3(1.0, 0.96, 0.88), jour)
    let forceSoleil = 3.2 * max(0, min(1, (sh + 0.03) / 0.25))
    let ambiante = mix3(mix3(SIMD3(0.04, 0.06, 0.12), SIMD3(0.22, 0.28, 0.38), jour), SIMD3(0.28, 0.18, 0.18), soir * 0.65)
    let horBrut = mix3(mix3(SIMD3(0.02, 0.035, 0.075), SIMD3(0.76, 0.92, 1.12), jour), SIMD3(1.45, 0.58, 0.22), soir * 0.78)
    let horizon = SIMD3(horBrut.x / (horBrut.x + 1), horBrut.y / (horBrut.y + 1), horBrut.z / (horBrut.z + 1))
    return (versSoleil, dirLumiere, couleurSoleil, forceSoleil, ambiante, horizon)
}
private func matricesCascadesMetal(_ oeil: SIMD3<Double>, _ cible: SIMD3<Double>, _ champ: Double, _ rapport: Double, _ dirSoleil: SIMD3<Double>, _ portee: Double) -> (matrices: [simd_float4x4], coupes: SIMD4<Float>) {
    let p = max(5.0, portee)
    let coupes = [0.1, p * 0.15, p * 0.45, p]
    let avant = unite(cible - oeil)
    var droite = simd_cross(avant, SIMD3(0, 1, 0))
    if simd_length(droite) < 1e-6 { droite = SIMD3(1, 0, 0) }
    droite = unite(droite)
    let haut = simd_cross(droite, avant)
    let tanDemie = tan(champ * .pi / 360)
    var mats: [simd_float4x4] = []
    for k in 0..<${CASCADES_OMBRES} {
        let n = coupes[k], f = coupes[k + 1]
        let hn = n * tanDemie, wn = hn * rapport
        let hf = f * tanDemie, wf = hf * rapport
        let cn = oeil + avant * n, cf = oeil + avant * f
        var coins: [SIMD3<Double>] = []
        for (c, hh, ww) in [(cn, hn, wn), (cf, hf, wf)] {
            for sx in [-1.0, 1.0] { for sy in [-1.0, 1.0] { coins.append(c + droite * (sx * ww) + haut * (sy * hh)) } }
        }
        let centre = coins.reduce(SIMD3<Double>(0, 0, 0), +) / 8.0
        var rayon = 0.0
        for q in coins { rayon = max(rayon, simd_length(q - centre)) }
        rayon = ceil(rayon * 16) / 16
        let dist = rayon * 2.5 + 40
        let vueLum = regarder(centre - dirSoleil * dist, centre)
        let proj = orthoMetal(-rayon, rayon, -rayon, rayon, 0.5, dist + rayon * 2 + 40)
        var mat = proj * vueLum
        let pas = (2 * rayon) / Double(${TAILLE_OMBRE})
        let ox = (mat.columns.3.x * rayon) / pas, oy = (mat.columns.3.y * rayon) / pas
        mat.columns.3.x += ((round(ox) - ox) * pas) / rayon
        mat.columns.3.y += ((round(oy) - oy) * pas) / rayon
        mats.append(versSimd(enFloat(mat)))
    }
    return (mats, SIMD4<Float>(Float(coupes[1]), Float(coupes[2]), Float(coupes[3]), 1))
}

/// Un ciel panoramique converti à la compilation (.hciel) : carte cube de fond + carte cube de reflets préfiltrée.
private final class Ciel3dHumalis {
    let fond: MTLTexture
    let reflets: MTLTexture
    let horizon: SIMD3<Float>
    let ambiante: SIMD3<Float>
    init?(_ donnees: Data, appareil: MTLDevice) {
        guard donnees.count >= 12, String(data: donnees.subdata(in: 0..<4), encoding: .utf8) == "HCIE" else { return nil }
        let len = donnees.withUnsafeBytes { Int($0.loadUnaligned(fromByteOffset: 8, as: UInt32.self).littleEndian) }
        guard len > 0, len <= donnees.count - 12,
              let json = try? JSONSerialization.jsonObject(with: donnees.subdata(in: 12..<(12 + len))) as? [String: Any],
              let tailleFond = json["tailleFond"] as? Int, tailleFond >= 1, tailleFond <= 4096,
              let fondInfo = json["fond"] as? [Int], fondInfo.count >= 2,
              let tailleReflets = json["tailleReflets"] as? Int, tailleReflets >= 1, tailleReflets <= 4096,
              let refletsInfo = json["reflets"] as? [[Int]], !refletsInfo.isEmpty, refletsInfo.count <= 16 else { return nil }
        let debut = 12 + len
        func creerCube(_ niveaux: [[Int]], _ tailleBase: Int) -> MTLTexture? {
            let desc = MTLTextureDescriptor.textureCubeDescriptor(pixelFormat: .rgba8Unorm, size: tailleBase, mipmapped: niveaux.count > 1)
            desc.mipmapLevelCount = niveaux.count
            guard let tex = appareil.makeTexture(descriptor: desc) else { return nil }
            for (mip, info) in niveaux.enumerated() {
                guard info.count >= 2, info[0] >= 0, info[1] >= 0 else { return nil }
                let t = max(1, tailleBase >> mip)
                let pas = t * t * 4
                guard info[0] <= donnees.count - debut,
                      6 * pas <= donnees.count - debut - info[0],
                      info[1] <= donnees.count - debut - info[0] else { return nil }
                let base = debut + info[0]
                for face in 0..<6 {
                    donnees.withUnsafeBytes { ptr in
                        tex.replace(region: MTLRegionMake2D(0, 0, t, t), mipmapLevel: mip, slice: face, withBytes: ptr.baseAddress!.advanced(by: base + face * pas), bytesPerRow: t * 4, bytesPerImage: pas)
                    }
                }
            }
            return tex
        }
        guard let fTex = creerCube([fondInfo], tailleFond), let rTex = creerCube(refletsInfo, tailleReflets) else { return nil }
        self.fond = fTex
        self.reflets = rTex
        let h = (json["horizon"] as? [Double]) ?? [0.6, 0.7, 0.8]
        let amb = (json["ambiante"] as? [Double]) ?? [0.2, 0.22, 0.25]
        guard h.count >= 3, amb.count >= 3 else { return nil }
        self.horizon = SIMD3(Float(h[0]), Float(h[1]), Float(h[2]))
        self.ambiante = SIMD3(Float(amb[0]), Float(amb[1]), Float(amb[2]))
    }
}

/// Un terrain converti à la compilation (.hterr) : grille de hauteurs, normales précalculées, tuiles LOD avec jupes.
final class Terrain3dHumalis {
    struct Placement { var ressource: String; var ox: Double; var oy: Double; var oz: Double; var largeur: Double; var profondeur: Double; var hauteur: Double }
    struct Tuile { var centre: SIMD3<Double>; var lods: [(MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int, Int)] }
    let colonnes: Int
    let lignes: Int
    let largeurDefaut: Double
    let profondeurDefaut: Double
    let hauteurDefaut: Double
    let origineDefaut: [Double]
    let tailleTuile: Int
    let hauteurs: [Float]
    let normales: [Float]

    init?(_ octets: Data) {
        guard octets.count >= 12, octets.prefix(4) == Data("HTER".utf8) else { return nil }
        let u32 = { (o: Int) -> Int in Int(octets.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: o, as: UInt32.self).littleEndian }) }
        let longueur = u32(8)
        guard longueur > 0, longueur <= octets.count - 12,
              let json = try? JSONSerialization.jsonObject(with: octets.subdata(in: 12..<(12 + longueur))) as? [String: Any] else { return nil }
        let debut = 12 + longueur
        var invalide = false
        func f32(_ a: Any?) -> [Float] {
            guard let a = a as? [Int], a.count == 2,
                  a[0] >= 0, a[1] >= 0,
                  a[0] <= octets.count - debut,
                  a[1] <= (octets.count - debut - a[0]) / 4 else { invalide = true; return [] }
            return octets.withUnsafeBytes { b in (0..<a[1]).map { b.loadUnaligned(fromByteOffset: debut + a[0] + $0 * 4, as: Float.self) } }
        }
        self.colonnes = json["colonnes"] as? Int ?? 0
        self.lignes = json["lignes"] as? Int ?? 0
        self.largeurDefaut = json["largeurDefaut"] as? Double ?? 100.0
        self.profondeurDefaut = json["profondeurDefaut"] as? Double ?? 100.0
        self.hauteurDefaut = json["hauteurDefaut"] as? Double ?? 20.0
        let orig = json["origineDefaut"] as? [Double] ?? [0.0, 0.0, 0.0]
        self.origineDefaut = orig.count >= 3 ? orig : [0.0, 0.0, 0.0]
        self.tailleTuile = min(512, max(4, json["tailleTuile"] as? Int ?? 16))
        self.hauteurs = f32(json["hauteurs"])
        self.normales = f32(json["normales"])
        if invalide || colonnes < 2 || colonnes > 8192 || lignes < 2 || lignes > 8192 ||
           hauteurs.count < colonnes * lignes || normales.count < colonnes * lignes * 3 || orig.count < 3 { return nil }
    }

    func hauteurBilineaire(_ p: Placement, _ x: Double, _ z: Double) -> Double {
        if colonnes < 2 || lignes < 2 || p.largeur <= 0.0 || p.profondeur <= 0.0 { return 0.0 }
        let u = (x - (p.ox - p.largeur / 2.0)) / p.largeur
        let v = (z - (p.oz - p.profondeur / 2.0)) / p.profondeur
        if u < 0.0 || u > 1.0 || v < 0.0 || v > 1.0 { return 0.0 }
        let fx = u * Double(colonnes - 1)
        let fz = v * Double(lignes - 1)
        let x0 = min(colonnes - 1, max(0, Int(floor(fx))))
        let z0 = min(lignes - 1, max(0, Int(floor(fz))))
        let x1 = min(colonnes - 1, x0 + 1)
        let z1 = min(lignes - 1, z0 + 1)
        let tx = fx - Double(x0)
        let tz = fz - Double(z0)
        let h00 = Double(hauteurs[z0 * colonnes + x0])
        let h10 = Double(hauteurs[z0 * colonnes + x1])
        let h01 = Double(hauteurs[z1 * colonnes + x0])
        let h11 = Double(hauteurs[z1 * colonnes + x1])
        let h0 = h00 + (h10 - h00) * tx
        let h1 = h01 + (h11 - h01) * tx
        return p.oy + (h0 + (h1 - h0) * tz) * p.hauteur
    }

    func construireTuiles(_ appareil: MTLDevice, _ p: Placement) -> [Tuile] {
        let nbX = max(1, Int(ceil(Double(colonnes - 1) / Double(tailleTuile))))
        let nbZ = max(1, Int(ceil(Double(lignes - 1) / Double(tailleTuile))))
        let sx = Float(largeurDefaut / max(1e-6, p.largeur))
        let sy = Float(p.hauteur / max(1e-6, hauteurDefaut))
        let sz = Float(profondeurDefaut / max(1e-6, p.profondeur))
        func normaleA(_ ix: Int, _ iz: Int) -> (Float, Float, Float) {
            let o = (iz * colonnes + ix) * 3
            let nx = normales[o] * sx * sy, ny = normales[o + 1], nz = normales[o + 2] * sz * sy
            let len = max(Float(1e-6), sqrt(nx * nx + ny * ny + nz * nz))
            return (nx / len, ny / len, nz / len)
        }
        var resultat: [Tuile] = []
        for tz in 0..<nbZ {
            let z0 = tz * tailleTuile, z1 = min(lignes - 1, z0 + tailleTuile)
            for tx in 0..<nbX {
                let x0 = tx * tailleTuile, x1 = min(colonnes - 1, x0 + tailleTuile)
                var pasListe = [1]
                if x1 - x0 >= 2 && z1 - z0 >= 2 { pasListe.append(2) }
                if x1 - x0 >= 4 && z1 - z0 >= 4 { pasListe.append(4) }
                var hMin = Double.infinity, hMax = -Double.infinity
                for iz in z0...z1 {
                    for ix in x0...x1 {
                        let hy = p.oy + Double(hauteurs[iz * colonnes + ix]) * p.hauteur
                        if hy < hMin { hMin = hy }
                        if hy > hMax { hMax = hy }
                    }
                }
                let jupe = max(1.0, p.hauteur * 0.05, (hMax - hMin) * 0.5)
                var lods: [(MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int, Int)] = []
                for pas in pasListe {
                    var xs: [Int] = [], zs: [Int] = []
                    var ix = x0; while ix < x1 { xs.append(ix); ix += pas }; xs.append(x1)
                    var iz = z0; while iz < z1 { zs.append(iz); iz += pas }; zs.append(z1)
                    let nxC = xs.count, nzC = zs.count
                    var pos: [Float] = [], norm: [Float] = [], uv: [Float] = [], idx: [UInt32] = []
                    func pousser(_ gx: Int, _ gz: Int, _ dy: Double) {
                        let u = Double(gx) / Double(colonnes - 1)
                        let v = Double(gz) / Double(lignes - 1)
                        let nn = normaleA(gx, gz)
                        pos.append(contentsOf: [Float(p.ox - p.largeur / 2.0 + u * p.largeur), Float(p.oy + Double(hauteurs[gz * colonnes + gx]) * p.hauteur - dy), Float(p.oz - p.profondeur / 2.0 + v * p.profondeur)])
                        norm.append(contentsOf: [nn.0, nn.1, nn.2])
                        uv.append(contentsOf: [Float(u), Float(v)])
                    }
                    for j in 0..<nzC { for i in 0..<nxC { pousser(xs[i], zs[j], 0.0) } }
                    for j in 0..<(nzC - 1) {
                        for i in 0..<(nxC - 1) {
                            let a = UInt32(j * nxC + i), b = a + 1, c = a + UInt32(nxC), d = c + 1
                            idx.append(contentsOf: [a, c, b, b, c, d])
                        }
                    }
                    let nbSurface = idx.count
                    func bord(_ pts: [(Int, Int)]) {
                        let base = UInt32(pos.count / 3)
                        for pt in pts { pousser(xs[pt.0], zs[pt.1], jupe) }
                        for k in 0..<(pts.count - 1) {
                            let s0 = UInt32(pts[k].1 * nxC + pts[k].0), s1 = UInt32(pts[k + 1].1 * nxC + pts[k + 1].0)
                            let j0 = base + UInt32(k), j1 = j0 + 1
                            idx.append(contentsOf: [s0, s1, j0, s1, j1, j0])
                        }
                    }
                    bord((0..<nxC).map { ($0, 0) })
                    bord((0..<nxC).map { (nxC - 1 - $0, nzC - 1) })
                    bord((0..<nzC).map { (0, nzC - 1 - $0) })
                    bord((0..<nzC).map { (nxC - 1, $0) })
                    if let bp = appareil.makeBuffer(bytes: pos, length: max(4, pos.count * 4)),
                       let bn = appareil.makeBuffer(bytes: norm, length: max(4, norm.count * 4)),
                       let bu = appareil.makeBuffer(bytes: uv, length: max(4, uv.count * 4)),
                       let bi = appareil.makeBuffer(bytes: idx, length: max(4, idx.count * 4)) {
                        lods.append((bp, bn, bu, bi, idx.count, nbSurface))
                    }
                }
                let cx = p.ox - p.largeur / 2.0 + (Double(x0 + x1) * 0.5 / Double(colonnes - 1)) * p.largeur
                let cz = p.oz - p.profondeur / 2.0 + (Double(z0 + z1) * 0.5 / Double(lignes - 1)) * p.profondeur
                resultat.append(Tuile(centre: SIMD3(cx, (hMin + hMax) * 0.5, cz), lods: lods))
            }
        }
        return resultat
    }
}

/// Un niveau de mipmap décodé depuis un fichier .ktx2.
struct NiveauKtx2Humalis {
    let largeur: Int
    let hauteur: Int
    let decalage: Int
    let taille: Int
}

/// Résultat d'un transcodage .ktx2 natif (avec tous les niveaux de mipmap).
struct TextureKtx2Humalis {
    let largeur: Int
    let hauteur: Int
    let format: Int32
    let donnees: Data
    let niveaux: [NiveauKtx2Humalis]
}

/// Transcodeur KTX2 natif optionnel (Basis Universal, branché si le projet utilise des .ktx2).
@MainActor enum TranscodeurKtx2Humalis {
    static var transcoder: ((Data, Int32) -> TextureKtx2Humalis?)? = nil
}

/// L'angle horizontal ajouté par « tourner la camera de … », en degrés, pour chaque scène 3d.
@MainActor enum Camera3dHumalis {
    static var angle = 0.0
    static func tourner(_ degres: Double) { angle += degres.isFinite ? degres : 0 }
    static var moteurs: [ObjectIdentifier: Moteur3dHumalis] = [:]
    static var terrains: [String: Terrain3dHumalis?] = [:]
    static var placementsTerrains: [String: Terrain3dHumalis.Placement] = [:]
    static func terrain(_ ressource: String) -> Terrain3dHumalis? {
        if let deja = terrains[ressource] { return deja }
        let t = Bundle.main.url(forResource: ressource, withExtension: nil).flatMap { try? Data(contentsOf: $0) }.flatMap { Terrain3dHumalis($0) }
        terrains[ressource] = t
        return t
    }
    /// « hauteur du terrain "vallee.png" a x, z » : lecture bilinéaire exacte, 0 hors du terrain.
    static func hauteurTerrain(_ fichier: String, _ ressource: String, _ x: Double, _ z: Double) -> Double {
        let place = placementsTerrains[fichier]
        let res = place?.ressource ?? ressource
        guard let t = terrain(res) else { return 0.0 }
        let p = place ?? Terrain3dHumalis.Placement(ressource: res, ox: t.origineDefaut[0], oy: t.origineDefaut[1], oz: t.origineDefaut[2], largeur: t.largeurDefaut, profondeur: t.profondeurDefaut, hauteur: t.hauteurDefaut)
        return t.hauteurBilineaire(p, x, z)
    }
    /// « si l'utilisateur touche voiture » : un doigt posé sur une scène 3d, dont le rayon rencontre la fiche.
    static func objetTouche(_ b: BoiteJeu) -> Bool { moteurs.values.contains { $0.touche(b) } }
    /// « si la zone "village" est chargee : » (niveau 5E, phrase 48).
    static var zonesChargees: [String: Bool] = [:]
    static func zoneChargee(_ nom: String) -> Bool { zonesChargees[nom] == true }
}

/// Un morceau de scène converti à la compilation (.hscene, HSCN v1, src/ri/hscene.ts).
struct Hscene3dHumalis {
    let formes: [Forme3dJeu]

    private static func nomRessourcePlat(_ copie: String) -> String {
        String(copie.map { ch in
            let ok = (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || (ch >= "0" && ch <= "9") || ch == "." || ch == "_" || ch == "-"
            return ok ? ch : "_"
        })
    }

    init?(_ donnees: Data) {
        guard donnees.count >= 12 else { return nil }
        let magic = donnees.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: 0, as: UInt32.self).bigEndian }
        guard magic == 0x4853434E else { return nil } // "HSCN"
        let longueur = Int(donnees.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: 8, as: UInt32.self).littleEndian })
        guard longueur > 0, longueur <= donnees.count - 12 else { return nil }
        guard let root = try? JSONSerialization.jsonObject(with: donnees.subdata(in: 12..<(12 + longueur))) as? [String: Any],
              let tab = root["formes"] as? [[String: Any]] else { return nil }
        var resultat: [Forme3dJeu] = []
        resultat.reserveCapacity(tab.count)
        for item in tab {
            guard let g = item["g"] as? String else { continue }
            var f = Forme3dJeu(genre: g)
            if let v = item["x"] as? Double { f.x = v }
            if let v = item["y"] as? Double { f.y = v }
            if let v = item["z"] as? Double { f.z = v }
            if let v = item["l"] as? Double { f.l = v }
            if let v = item["h"] as? Double { f.h = v }
            if let v = item["p"] as? Double {
                if g == "lum" { f.portee = v } else { f.p = v }
            }
            if let v = item["r"] as? Double { f.r = v }
            if let v = item["e"] as? Double { f.e = v }
            if let v = item["rx"] as? Double { f.rx = v }
            if let v = item["ry"] as? Double { f.ry = v }
            if let v = item["rz"] as? Double { f.rz = v }
            if let v = item["c"] as? String { f.couleur = v }
            if let v = item["mat"] as? String { f.materiau = v }
            if let v = item["mp"] as? String { f.materiauPente = v }
            if let v = item["m"] as? String { f.modele = Self.nomRessourcePlat(v) }
            if let v = item["ml"] as? String { f.modeleLointain = Self.nomRessourcePlat(v) }
            if let v = item["dl"] as? Double { f.distanceLointain = v }
            if let v = item["pt"] as? Double { f.porteeInstances = v }
            if let v = item["a"] as? String { f.animation = v }
            if let v = item["fd"] as? Double { f.fondu = v }
            if let v = item["m1"] as? String { f.melange1 = v }
            if let v = item["m2"] as? String { f.melange2 = v }
            if let v = item["mf"] as? Double { f.melangeFacteur = v }
            if let v = item["sb"] as? Bool { f.sansBoucle = v }
            if let v = item["va"] as? Double { f.vitesseAnim = v }
            if let v = item["ht"] as? String { f.terrain = Self.nomRessourcePlat(v) }
            if let v = item["hf"] as? String { f.terrainFichier = v }
            if let v = item["i"] as? Double { f.i = v }
            if let v = item["so"] as? Bool { f.sansOmbre = v }
            if let v = item["ph"] as? String, v == "fixe" { f.ph = 0 }
            if let v = item["k"] as? Int { f.k = v }
            if let v = item["rb"] as? Double { f.rebond = v }
            if let v = item["fr"] as? Double { f.frottement = v }
            if let v = item["n"] as? String { f.natif = v }
            if g == "mods", let arr = item["src"] as? [[Double]] {
                let instances: [Instance3dDonnee] = arr.compactMap { t in
                    guard t.count >= 7 else { return nil }
                    return Instance3dDonnee(x: Float(t[0]), y: Float(t[1]), z: Float(t[2]), rx: Float(t[3]), ry: Float(t[4]), rz: Float(t[5]), e: Float(t[6]))
                }
                f.nbInstances = instances.count
                f.lireInstance = { idx in instances[idx] }
            }
            resultat.append(f)
        }
        self.formes = resultat
    }
}

/// Le moteur d'une scène : Metal, ses programmes, ses tampons, ses textures, et l'état d'une image à l'autre.
// @r3mesures:debut
/// Palier R3 : le coût de l'eau, des rayons, de la lumière qui suit le soleil et de la capture d'un lieu de reflets,
/// lu par la carte graphique (un tampon de commandes par effet, une image sur 30, et chaque capture).
final class DureesR3Humalis: @unchecked Sendable {
    private let verrou = NSLock()
    private var durees: [String: Double] = [:]
    func noter(_ cle: String, _ ms: Double, lisser: Bool = true) {
        verrou.lock()
        durees[cle] = lisser ? (durees[cle].map { $0 * 0.7 + ms * 0.3 } ?? ms) : ms
        verrou.unlock()
    }
    /// « R3 · eau 0,6 · rayons 0,8 · indirecte 0,4 ms · capture 3,2 ms » (dessinés pendant la scène, d'où leur ligne).
    func texte() -> String {
        verrou.lock()
        defer { verrou.unlock() }
        func d1(_ v: Double) -> String { String(format: "%.1f", v).replacingOccurrences(of: ".", with: ",") }
        let morceaux = ["eau", "rayons", "indirecte"].compactMap { cle in durees[cle].map { "\(cle) \(d1($0))" } }
        let capture = durees["capture"].map { "capture \(d1($0)) ms" }
        if morceaux.isEmpty && capture == nil { return "" }
        return (["R3"] + (morceaux.isEmpty ? [] : [morceaux.joined(separator: " · ") + " ms"]) + (capture.map { [$0] } ?? [])).joined(separator: " · ")
    }
}
// @r3mesures:fin
@MainActor final class Moteur3dHumalis: NSObject, MTKViewDelegate {
    /// Le son 3d (niveau 5G, Humalis/Son3D.swift) : chaque image, les formes et la caméra ; à la fin, la scène qui part.
    static var sonPas: ((ObjectIdentifier, [Forme3dJeu], SIMD3<Double>, SIMD3<Double>) -> Void)?
    static var sonFin: ((ObjectIdentifier) -> Void)?
    let appareil: MTLDevice
    let file: MTLCommandQueue
    var formes: () -> [Forme3dJeu] = { [] }
    var materiaux: () -> [String: Materiau3dJeu] = { [:] }
    var largeur = 800.0, hauteur = 600.0
    var ciel = false
    var fond: String? = nil
    /// L'identifiant de la scène : il retrouve les cases de ses vues de dessus (CasesVueDessusHumalis).
    var idScene = ""
    var mesurer = false // @mesures
    let dureesR3 = DureesR3Humalis() // @r3mesures
    private var imagesR3 = 0 // @r3mesures
    var chaine: ChaineRealisteHumalis? // @realiste
    var sondes: SondesHumalis? // @indirecte
    var suitSoleil = false // @suitsoleil
    // @eau:debut
    private var dessinsEau: [Bool: MTLRenderPipelineState] = [:]
    private var grilleEau: (sommets: MTLBuffer, indices: MTLBuffer, nombre: Int)?
    private var copieCouleurEau: MTLTexture?
    // @fines:debut
    // La réfraction (palier R4c) : la copie de la scène opaque que lisent les verres, refaite à chaque image qui en a.
    private var refractionVue = false
    private var fondRefraction: MTLTexture?
    // @fines:fin
    private var copieProfondeurEau: MTLTexture?
    // @eau:fin
    // @rayons:debut
    private var dessinRayons: MTLRenderPipelineState?
    private var compositionsRayons: [MTLPixelFormat: MTLRenderPipelineState] = [:]
    private var imageRayons: MTLTexture?
    private var profondeurRayons: MTLTexture?
    // @rayons:fin
    // @reflets:debut
    /// Les lieux de reflets (palier R3) : leurs cartes cube, capturées depuis leur centre.
    var lieuxReflets = false
    /// Vrai pendant la capture d'un lieu : sa carte, cible du dessin, ne doit pas être lue en même temps.
    private var enCaptureLieux = false
    /// Les reflets à l'écran (palier R3, rendu réaliste sur Mac) : pipelines des formes opaques à trois sorties. // @realiste
    private var dessinsEcran: [Int: MTLRenderPipelineState] = [:] // @realiste
    private var ecranEnCours = false // @realiste
    private var cartesLieux: [String: (tex: MTLTexture, pas: Int, heure: Double)] = [:]
    private var profondeurLieux: MTLTexture?
    private var lieuxActifs: [(c: SIMD3<Float>, d: SIMD3<Float>, tex: MTLTexture)] = []
    // @reflets:fin
    /// La physique (niveau 4) : le monde de la scène, et sa gravité relue à chaque image.
    var monde: MondePhysique3d?
    var gravite: () -> Double = { 9.81 }
    var sequence: Sequence3dHumalis? = nil // @sequence
    private var dessin: MTLRenderPipelineState?
    private var dessinPeau: MTLRenderPipelineState?
    private var dessinInstances: MTLRenderPipelineState?
    private var dessinCiel: MTLRenderPipelineState?
    /// La recopie des vues de dessus ; leurs textures (couleur et profondeur) par rang ; leur rythme.
    private var dessinCopie: MTLRenderPipelineState?
    private var vuesDessus: [Int: (couleur: MTLTexture, profondeur: MTLTexture, pret: Bool)] = [:]
    private let rythmeDessus = RythmeVueDessusHumalis()
    private var derniereImageDessus: CFTimeInterval?
    private var dessinOmbre: MTLRenderPipelineState?
    private var dessinOmbrePeau: MTLRenderPipelineState?
    private var dessinOmbreInstances: MTLRenderPipelineState?
    // La matière (palier R1) : sa bibliothèque et ses pipelines ne sont créés qu'au premier matériau qui en a besoin.
    private var matiereEssayee = false
    private var dessinMatiere: MTLRenderPipelineState?
    private var dessinMatierePeau: MTLRenderPipelineState?
    private var dessinMatiereInstances: MTLRenderPipelineState?
    private var dessinMelange: MTLRenderPipelineState?
    private var dessinMelangePeau: MTLRenderPipelineState?
    private var dessinMelangeInstances: MTLRenderPipelineState?
    private var dessinOmbreDecoupe: MTLRenderPipelineState?
    // @fines:debut
    // Les matières fines (palier R4) : la bibliothèque « matière » choisie pour la scène, dans sa variante « fines ».
    private var sourceMatiereChoisie: String?
    private var sourceEcranChoisie: String?
    private var finesEssayees = false
    private var dessinsFins: [Int: MTLRenderPipelineState] = [:]
    // @fines:fin
    // @vent:debut
    // Le vent (palier R4d, phrase 72) : la scène en a (direction x, z, force) ; les modèles « avec feuillage » plient,
    // leurs ombres aussi (C18), et les vagues le suivent (C16). Chaque pipeline de la scène est retenu à sa création avec
    // sa bibliothèque et son descripteur : sa variante « vent » en est tirée au premier modèle qui en a besoin.
    var vent: SIMD3<Float>?
    private var tempsVent: Float = 0
    private var pipelinesRetenus: [ObjectIdentifier: (etat: MTLRenderPipelineState, source: String, descripteur: MTLRenderPipelineDescriptor)] = [:]
    private var pipelinesVent: [ObjectIdentifier: MTLRenderPipelineState?] = [:]
    private var bibliothequesVent: [String: MTLLibrary] = [:]
    private var tamponsPlie: [String: MTLBuffer] = [:]
    private var plieVide: MTLBuffer?
    private var dessinsEauVent: [Bool: MTLRenderPipelineState] = [:] // @eau
    // @vent:fin
    private var dessinOmbreDecoupePeau: MTLRenderPipelineState?
    private var dessinOmbreDecoupeInstances: MTLRenderPipelineState?
    /// Les transparents testent la profondeur sans l'écrire.
    private var profondeurLecture: MTLDepthStencilState?
    private var geometriesR1: [String: (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int)] = [:]
    private var profondeur: MTLDepthStencilState?
    /// Sans test ni écriture de profondeur : le fond uni de la case d'une vue de dessus.
    private var sansProfondeur: MTLDepthStencilState?
    private var echantillon: MTLSamplerState?
    private var echantillonOmbre: MTLSamplerState?
    private var blanc: MTLTexture?
    private var normaleNeutre: MTLTexture?
    private var ombreVide: MTLTexture?
    private var ombreTex: MTLTexture?
    private var cubeVide: MTLTexture?
    private var ciels: [String: Ciel3dHumalis?] = [:]
    private var tuilesTerrains: [String: [Terrain3dHumalis.Tuile]] = [:]
    private var geometries: [String: (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int)] = [:]
    private var tampons: [String: (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int)] = [:]
    private var tamponsPeau: [String: (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int)] = [:]
    private var anims: [String: Modele3dHumalis.EtatAnimModele] = [:]
    private var lods: [String: Bool] = [:]
    private var lotsInstances: [String: LotInstancesMetal] = [:]
    private var dernierPasAnim: Int? = nil
    private var modeles: [String: Modele3dHumalis?] = [:]
    private var textures: [String: MTLTexture?] = [:]
    // Niveau 5E : chargement asynchrone (Task.detached), file d'envois GPU étalés et suivi par zone sans fuite.
    private var morceaux: [String: Hscene3dHumalis] = [:]
    private var chargementsEnCours = Set<String>()
    private var zonesEtat: [String: Int] = [:] // 0 = déchargée, 1 = chargement, 2 = chargée
    private var ressourcesParZone: [String: Set<String>] = [:]
    private var refsTampons: [String: Int] = [:]
    private var refsTamponsPeau: [String: Int] = [:]
    private var refsTextures: [String: Int] = [:]
    private var refsLots: [String: Int] = [:]
    private var refsTuiles: [String: Int] = [:]
    private var refsModeles: [String: Int] = [:]
    private var refsTerrains: [String: Int] = [:]
    private var refsMorceaux: [String: Int] = [:]
    private struct TacheEnvoiGpu {
        let zone: String
        let octets: Int
        let executer: () -> Void
    }
    private var fileEnvoisGpu: [TacheEnvoiGpu] = []
    // L'horloge (60 pas par seconde) et la caméra.
    private var pas = 0
    private var dernier: CFTimeInterval?
    private var reste = 0.0
    private var oeil: SIMD3<Double>?
    private var voulu: SIMD3<Double>?
    private(set) var camera: (oeil: SIMD3<Double>, cible: SIMD3<Double>)?
    private var vueProjection = simd_double4x4(1)
    var poses: [Int: CGPoint] = [:]
    private var dessins: [String: Dessin3dHumalis] = [:]
    private var signales = Set<String>()

    init?(_ appareil: MTLDevice?) {
        guard let appareil, let file = appareil.makeCommandQueue() else { return nil }
        self.appareil = appareil
        self.file = file
        super.init()
        do {
            let bibliotheque = try appareil.makeLibrary(source: ${JSON.stringify(MSL)}, options: nil) // @!vent
            let sourceBase = ${JSON.stringify(MSL)} // @vent
            let bibliotheque = try appareil.makeLibrary(source: sourceBase, options: nil) // @vent
            let sommets = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 2)] {
                sommets.attributes[i].format = taille == 3 ? .float3 : .float2
                sommets.attributes[i].bufferIndex = i
                sommets.layouts[i].stride = taille * 4
            }
            let sommetsPeau = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 2), (3, 4), (4, 4)] {
                sommetsPeau.attributes[i].format = taille == 4 ? .float4 : (taille == 3 ? .float3 : .float2)
                sommetsPeau.attributes[i].bufferIndex = i
                sommetsPeau.layouts[i].stride = taille * 4
            }
            let d = MTLRenderPipelineDescriptor()
            d.vertexFunction = bibliotheque.makeFunction(name: "sommetsHumalis")
            d.fragmentFunction = bibliotheque.makeFunction(name: "pixelsHumalis")
            d.vertexDescriptor = sommets
            d.colorAttachments[0].pixelFormat = .bgra8Unorm
            d.depthAttachmentPixelFormat = .depth32Float
            dessin = try appareil.makeRenderPipelineState(descriptor: d) // @!vent
            dessin = try pipelineRetenu(d, sourceBase) // @vent
            let dp = MTLRenderPipelineDescriptor()
            dp.vertexFunction = bibliotheque.makeFunction(name: "sommetsPeauHumalis")
            dp.fragmentFunction = bibliotheque.makeFunction(name: "pixelsHumalis")
            dp.vertexDescriptor = sommetsPeau
            dp.colorAttachments[0].pixelFormat = .bgra8Unorm
            dp.depthAttachmentPixelFormat = .depth32Float
            dessinPeau = try appareil.makeRenderPipelineState(descriptor: dp)
            let di = MTLRenderPipelineDescriptor()
            di.vertexFunction = bibliotheque.makeFunction(name: "sommetsInstancesHumalis")
            di.fragmentFunction = bibliotheque.makeFunction(name: "pixelsHumalis")
            di.vertexDescriptor = sommets
            di.colorAttachments[0].pixelFormat = .bgra8Unorm
            di.depthAttachmentPixelFormat = .depth32Float
            dessinInstances = try appareil.makeRenderPipelineState(descriptor: di) // @!vent
            dessinInstances = try pipelineRetenu(di, sourceBase) // @vent
            let c = MTLRenderPipelineDescriptor()
            c.vertexFunction = bibliotheque.makeFunction(name: "cielSommets")
            c.fragmentFunction = bibliotheque.makeFunction(name: "cielPixels")
            c.colorAttachments[0].pixelFormat = .bgra8Unorm
            c.depthAttachmentPixelFormat = .depth32Float
            dessinCiel = try appareil.makeRenderPipelineState(descriptor: c)
            let copie = MTLRenderPipelineDescriptor()
            copie.vertexFunction = bibliotheque.makeFunction(name: "copieSommets")
            copie.fragmentFunction = bibliotheque.makeFunction(name: "copiePixels")
            copie.colorAttachments[0].pixelFormat = .bgra8Unorm
            copie.depthAttachmentPixelFormat = .depth32Float
            dessinCopie = try appareil.makeRenderPipelineState(descriptor: copie)
            let omb = MTLRenderPipelineDescriptor()
            omb.vertexFunction = bibliotheque.makeFunction(name: "ombreSommets")
            omb.vertexDescriptor = sommets
            omb.colorAttachments[0].pixelFormat = .invalid
            omb.depthAttachmentPixelFormat = .depth32Float
            dessinOmbre = try appareil.makeRenderPipelineState(descriptor: omb) // @!vent
            dessinOmbre = try pipelineRetenu(omb, sourceBase) // @vent
            let ombP = MTLRenderPipelineDescriptor()
            ombP.vertexFunction = bibliotheque.makeFunction(name: "ombreSommetsPeau")
            ombP.vertexDescriptor = sommetsPeau
            ombP.colorAttachments[0].pixelFormat = .invalid
            ombP.depthAttachmentPixelFormat = .depth32Float
            dessinOmbrePeau = try appareil.makeRenderPipelineState(descriptor: ombP)
            let ombI = MTLRenderPipelineDescriptor()
            ombI.vertexFunction = bibliotheque.makeFunction(name: "ombreSommetsInstances")
            ombI.vertexDescriptor = sommets
            ombI.colorAttachments[0].pixelFormat = .invalid
            ombI.depthAttachmentPixelFormat = .depth32Float
            dessinOmbreInstances = try appareil.makeRenderPipelineState(descriptor: ombI) // @!vent
            dessinOmbreInstances = try pipelineRetenu(ombI, sourceBase) // @vent
        } catch {
            print("Humalis : le programme de dessin 3d ne se compile pas : \(error)")
            return nil
        }
        let p = MTLDepthStencilDescriptor()
        p.depthCompareFunction = .less
        p.isDepthWriteEnabled = true
        profondeur = appareil.makeDepthStencilState(descriptor: p)
        sansProfondeur = appareil.makeDepthStencilState(descriptor: MTLDepthStencilDescriptor())
        let s = MTLSamplerDescriptor()
        s.minFilter = .linear; s.magFilter = .linear; s.mipFilter = .linear
        s.maxAnisotropy = 8
        s.sAddressMode = .repeat; s.tAddressMode = .repeat
        echantillon = appareil.makeSamplerState(descriptor: s)
        let so = MTLSamplerDescriptor()
        so.minFilter = .linear; so.magFilter = .linear; so.compareFunction = .lessEqual
        so.sAddressMode = .clampToEdge; so.tAddressMode = .clampToEdge
        echantillonOmbre = appareil.makeSamplerState(descriptor: so)
        let t = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: 1, height: 1, mipmapped: false)
        blanc = appareil.makeTexture(descriptor: t)
        var b: [UInt8] = [255, 255, 255, 255]
        blanc?.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, withBytes: &b, bytesPerRow: 4)
        normaleNeutre = appareil.makeTexture(descriptor: t)
        var nn: [UInt8] = [128, 128, 255, 255]
        normaleNeutre?.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, withBytes: &nn, bytesPerRow: 4)
        let ov = MTLTextureDescriptor()
        ov.textureType = .type2DArray; ov.pixelFormat = .depth32Float; ov.width = 1; ov.height = 1; ov.arrayLength = ${CASCADES_OMBRES}; ov.storageMode = .private; ov.usage = [.renderTarget, .shaderRead]
        ombreVide = appareil.makeTexture(descriptor: ov)
        let cv = MTLTextureDescriptor.textureCubeDescriptor(pixelFormat: .rgba8Unorm, size: 1, mipmapped: false)
        cubeVide = appareil.makeTexture(descriptor: cv)
        var z0: [UInt8] = [0, 0, 0, 0]
        for face in 0..<6 { cubeVide?.replace(region: MTLRegionMake2D(0, 0, 1, 1), mipmapLevel: 0, slice: face, withBytes: &z0, bytesPerRow: 4, bytesPerImage: 4) }
        geometries["cube"] = tampon(geometrieCube())
        geometries["sphere"] = tampon(geometrieSphere())
        geometries["plan"] = tampon(geometriePlan)
        Camera3dHumalis.moteurs[ObjectIdentifier(self)] = self
        JeuHumalis.ecouteur = { [weak self] b in self?.ecouter(b) ?? (0, 1) }
    }

    // @rayons:debut
    /// Les rayons du soleil dans le brouillard (palier R3, phrase 70) : une marche au quart de la résolution, qui lit la
    /// profondeur de la scène et les ombres du soleil, puis un ajout à la couleur de la scène (mélange additif).
    private func dessinerRayons(_ commandes: MTLCommandBuffer, _ passe: MTLRenderPassDescriptor, _ invVp: simd_float4x4, _ matrices: [simd_float4x4], _ coupes: SIMD4<Float>, _ oeil: SIMD3<Double>, _ l: LumieresMetal) {
        guard let couleur = passe.colorAttachments[0].texture, let prof = passe.depthAttachment.texture, let ombres = ombreTex, matrices.count >= 3 else { return }
        let ql = max(1, (couleur.width + 3) / 4), qh = max(1, (couleur.height + 3) / 4)
        if imageRayons?.width != ql || imageRayons?.height != qh {
            let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: ql, height: qh, mipmapped: false)
            d.usage = [.renderTarget, .shaderRead]
            d.storageMode = .private
            imageRayons = appareil.makeTexture(descriptor: d)
        }
        let hd = couleur.pixelFormat == .rgba16Float
        if dessinRayons == nil || compositionsRayons[couleur.pixelFormat] == nil {
            do {
                let bib = try appareil.makeLibrary(source: hd ? ${JSON.stringify(mslRayons(true))} : ${JSON.stringify(mslRayons(false))}, options: nil)
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = bib.makeFunction(name: "rayonsSommets")
                d.fragmentFunction = bib.makeFunction(name: "rayonsPixels")
                d.colorAttachments[0].pixelFormat = .rgba8Unorm
                if dessinRayons == nil { dessinRayons = try appareil.makeRenderPipelineState(descriptor: d) }
                let c = MTLRenderPipelineDescriptor()
                c.vertexFunction = bib.makeFunction(name: "rayonsSommets")
                c.fragmentFunction = bib.makeFunction(name: "rayonsComposition")
                c.colorAttachments[0].pixelFormat = couleur.pixelFormat
                c.colorAttachments[0].isBlendingEnabled = true
                c.colorAttachments[0].sourceRGBBlendFactor = .one
                c.colorAttachments[0].destinationRGBBlendFactor = .one
                c.colorAttachments[0].sourceAlphaBlendFactor = .zero
                c.colorAttachments[0].destinationAlphaBlendFactor = .one
                c.depthAttachmentPixelFormat = prof.pixelFormat
                compositionsRayons[couleur.pixelFormat] = try appareil.makeRenderPipelineState(descriptor: c)
            } catch {
                print("Humalis : le programme des rayons du soleil ne se compile pas : \(error)")
                return
            }
        }
        // La profondeur de la vue ne se lit pas dans un nuanceur : elle est recopiée dans une texture lisible.
        if profondeurRayons?.width != prof.width || profondeurRayons?.height != prof.height {
            let d = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: prof.pixelFormat, width: prof.width, height: prof.height, mipmapped: false)
            d.usage = .shaderRead
            d.storageMode = .private
            profondeurRayons = appareil.makeTexture(descriptor: d)
        }
        guard let image = imageRayons, let dessin = dessinRayons, let compo = compositionsRayons[couleur.pixelFormat], let profLisible = profondeurRayons, let blit = commandes.makeBlitCommandEncoder() else { return }
        blit.copy(from: prof, to: profLisible)
        blit.endEncoding()
        var p: [SIMD4<Float>] = [invVp.columns.0, invVp.columns.1, invVp.columns.2, invVp.columns.3]
        for m in matrices.prefix(3) { p += [m.columns.0, m.columns.1, m.columns.2, m.columns.3] }
        p += [coupes, SIMD4(Float(oeil.x), Float(oeil.y), Float(oeil.z), Float(pas % 64)), l.soleilDirection, l.soleil, SIMD4(l.brouillard.x, l.brouillard.y, 0, 0)]
        let pr = MTLRenderPassDescriptor()
        pr.colorAttachments[0].texture = image
        pr.colorAttachments[0].loadAction = .dontCare
        pr.colorAttachments[0].storeAction = .store
        if let e = commandes.makeRenderCommandEncoder(descriptor: pr) {
            e.setRenderPipelineState(dessin)
            e.setFragmentBytes(&p, length: p.count * MemoryLayout<SIMD4<Float>>.stride, index: 0)
            e.setFragmentTexture(profLisible, index: 0)
            e.setFragmentTexture(ombres, index: 1)
            e.setFragmentSamplerState(echantillon, index: 0)
            e.setFragmentSamplerState(echantillonOmbre, index: 1)
            e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
            e.endEncoding()
        }
        let pc = passe.copy() as! MTLRenderPassDescriptor
        pc.colorAttachments[0].loadAction = .load
        pc.depthAttachment.loadAction = .load
        if let e = commandes.makeRenderCommandEncoder(descriptor: pc) {
            e.setRenderPipelineState(compo)
            e.setFragmentTexture(image, index: 0)
            e.setFragmentSamplerState(echantillon, index: 0)
            e.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
            e.endEncoding()
        }
    }

    // @rayons:fin
    // @reflets:debut
    /// Les lieux de reflets (palier R3, phrase 68) : les programmes de la scène passent en « reflets » (avec la lumière
    /// indirecte s'il y en a) ; ceux de la matière R1 sont refaits au prochain besoin.
    func activerLieux() {
        guard !lieuxReflets else { return }
        do {
            let ind = false // @!indirecte
            let ind = sondes != nil // @indirecte
            let hd = false // @!realiste
            let hd = chaine != nil // @realiste
            let source = ind ? (hd ? ${JSON.stringify(versReflets(MSL_HD_IND, 'msl'))} : ${JSON.stringify(versReflets(MSL_IND, 'msl'))}) : (hd ? ${JSON.stringify(versReflets(MSL_HD, 'msl'))} : ${JSON.stringify(versReflets(MSL, 'msl'))})
            let bibliotheque = try appareil.makeLibrary(source: source, options: nil)
            let sommets = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 2)] {
                sommets.attributes[i].format = taille == 3 ? .float3 : .float2
                sommets.attributes[i].bufferIndex = i
                sommets.layouts[i].stride = taille * 4
            }
            let sommetsPeau = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 2), (3, 4), (4, 4)] {
                sommetsPeau.attributes[i].format = taille == 4 ? .float4 : (taille == 3 ? .float3 : .float2)
                sommetsPeau.attributes[i].bufferIndex = i
                sommetsPeau.layouts[i].stride = taille * 4
            }
            func pipeline(_ sommet: String, _ descripteur: MTLVertexDescriptor) throws -> MTLRenderPipelineState {
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = bibliotheque.makeFunction(name: sommet)
                d.fragmentFunction = bibliotheque.makeFunction(name: "pixelsHumalis")
                d.vertexDescriptor = descripteur
                d.colorAttachments[0].pixelFormat = hd ? .rgba16Float : .bgra8Unorm
                d.depthAttachmentPixelFormat = .depth32Float
                return try appareil.makeRenderPipelineState(descriptor: d) // @!vent
                return try pipelineRetenu(d, source) // @vent
            }
            dessin = try pipeline("sommetsHumalis", sommets)
            dessinPeau = try pipeline("sommetsPeauHumalis", sommetsPeau)
            dessinInstances = try pipeline("sommetsInstancesHumalis", sommets)
            // @realiste:debut
            // Sur Mac, avec le rendu réaliste : les reflets à l'écran (choix C4) ; les formes opaques écrivent aussi le
            // terme et le poids de leur reflet (trois sorties).
            if hd, chaine?.activerEcran() == true {
                let bEcran = try appareil.makeLibrary(source: ind ? ${JSON.stringify(versEcran(versReflets(MSL_HD_IND, 'msl'), 'msl'))} : ${JSON.stringify(versEcran(versReflets(MSL_HD, 'msl'), 'msl'))}, options: nil) // @!vent
                let sourceEcranLieux = ind ? ${JSON.stringify(versEcran(versReflets(MSL_HD_IND, 'msl'), 'msl'))} : ${JSON.stringify(versEcran(versReflets(MSL_HD, 'msl'), 'msl'))} // @vent
                let bEcran = try appareil.makeLibrary(source: sourceEcranLieux, options: nil) // @vent
                func pipelineEcran(_ sommet: String, _ descripteur: MTLVertexDescriptor) throws -> MTLRenderPipelineState {
                    let d = MTLRenderPipelineDescriptor()
                    d.vertexFunction = bEcran.makeFunction(name: sommet)
                    d.fragmentFunction = bEcran.makeFunction(name: "pixelsHumalis")
                    d.vertexDescriptor = descripteur
                    for k in 0..<3 { d.colorAttachments[k].pixelFormat = .rgba16Float }
                    d.depthAttachmentPixelFormat = .depth32Float
                    return try appareil.makeRenderPipelineState(descriptor: d) // @!vent
                return try pipelineRetenu(d, sourceEcranLieux) // @vent
                }
                dessinsEcran[0] = try pipelineEcran("sommetsHumalis", sommets)
                dessinsEcran[1] = try pipelineEcran("sommetsPeauHumalis", sommetsPeau)
                dessinsEcran[2] = try pipelineEcran("sommetsInstancesHumalis", sommets)
            }
            // @realiste:fin
        } catch {
            print("Humalis : le programme de dessin 3d des reflets ne se compile pas : \(error)")
            return
        }
        matiereEssayee = false
        dessinMatiere = nil
        finesEssayees = false; dessinsFins = [:] // @fines
        lieuxReflets = true
    }

    /// Les deux lieux les plus proches de la caméra (le plus petit d'abord), pour les pixels de la scène.
    private func lierLieux(_ enc: MTLRenderCommandEncoder, _ oeil: SIMD3<Double>) {
        let o = SIMD3<Float>(Float(oeil.x), Float(oeil.y), Float(oeil.z))
        let proches = enCaptureLieux ? [] : Array(lieuxActifs.sorted { simd_length($0.c - o) < simd_length($1.c - o) }.prefix(2)).sorted { $0.d.x * $0.d.y * $0.d.z < $1.d.x * $1.d.y * $1.d.z }
        var v = [SIMD4<Float>](repeating: .zero, count: 4)
        for (k, a) in proches.enumerated() {
            v[k * 2] = SIMD4(a.c.x, a.c.y, a.c.z, 7)
            v[k * 2 + 1] = SIMD4(a.d.x, a.d.y, a.d.z, a.tex.pixelFormat == .rgba16Float ? 0 : 1)
            enc.setFragmentTexture(a.tex, index: k == 0 ? ${UNITES_LIEUX[0]} : ${UNITES_LIEUX[1]})
        }
        for k in proches.count..<2 { enc.setFragmentTexture(cubeVide, index: k == 0 ? ${UNITES_LIEUX[0]} : ${UNITES_LIEUX[1]}) }
        enc.setFragmentBytes(&v, length: 4 * MemoryLayout<SIMD4<Float>>.stride, index: 3)
    }

    // @reflets:fin
    // @eau:debut
    /// L'eau (palier R3, phrase 69), après les opaques : l'encodeur se ferme, la couleur et la profondeur de la scène
    /// sont recopiées, puis un nouvel encodeur reprend la passe (en chargeant ce qui est dessiné) et dessine chaque eau
    /// en lisant ces copies (le fond, l'épaisseur). Rend le nouvel encodeur, ou nil (rien n'a changé).
    // @fines:debut
    /// La réfraction (palier R4c, choix C12) : la scène opaque recopiée pour les verres ; un nouvel encodeur reprend la
    /// passe. La vue doit garder ses textures lisibles (framebufferOnly faux, comme pour l'eau).
    private func copierFondRefraction(_ enc: MTLRenderCommandEncoder, _ commandes: MTLCommandBuffer, _ passe: MTLRenderPassDescriptor) -> MTLRenderCommandEncoder? {
        guard let couleur = passe.colorAttachments[0].texture, !couleur.isFramebufferOnly, passe.depthAttachment.storeAction == .store else { return nil }
        if fondRefraction?.width != couleur.width || fondRefraction?.height != couleur.height || fondRefraction?.pixelFormat != couleur.pixelFormat {
            let dc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: couleur.pixelFormat, width: couleur.width, height: couleur.height, mipmapped: false)
            dc.usage = .shaderRead
            dc.storageMode = .private
            fondRefraction = appareil.makeTexture(descriptor: dc)
        }
        guard let copie = fondRefraction else { return nil }
        enc.endEncoding()
        if let blit = commandes.makeBlitCommandEncoder() {
            blit.copy(from: couleur, to: copie)
            blit.endEncoding()
        }
        let suite = passe.copy() as! MTLRenderPassDescriptor
        suite.colorAttachments[0].loadAction = .load
        suite.depthAttachment.loadAction = .load
        return commandes.makeRenderCommandEncoder(descriptor: suite)
    }
    // @fines:fin
    private func dessinerEaux(_ eaux: [Forme3dJeu], _ enc: MTLRenderCommandEncoder, _ commandes: MTLCommandBuffer, _ passe: MTLRenderPassDescriptor, _ vp: simd_float4x4, _ oeil: SIMD3<Double>, _ temps: Float, _ l: LumieresMetal, _ reflets: MTLTexture?) -> MTLRenderCommandEncoder? {
        guard let couleur = passe.colorAttachments[0].texture, let prof = passe.depthAttachment.texture, !couleur.isFramebufferOnly else { return nil }
        let w = couleur.width, h = couleur.height
        if copieCouleurEau?.width != w || copieCouleurEau?.height != h || copieCouleurEau?.pixelFormat != couleur.pixelFormat {
            let dc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: couleur.pixelFormat, width: w, height: h, mipmapped: false)
            dc.usage = .shaderRead
            dc.storageMode = .private
            copieCouleurEau = appareil.makeTexture(descriptor: dc)
            let dp = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: prof.pixelFormat, width: w, height: h, mipmapped: false)
            dp.usage = .shaderRead
            dp.storageMode = .private
            copieProfondeurEau = appareil.makeTexture(descriptor: dp)
        }
        guard let copieC = copieCouleurEau, let copieP = copieProfondeurEau else { return nil }
        let hd = couleur.pixelFormat == .rgba16Float
        if dessinsEau[hd] == nil {
            do {
                let bib = try appareil.makeLibrary(source: hd ? ${JSON.stringify(mslEau(true))} : ${JSON.stringify(mslEau(false))}, options: nil)
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = bib.makeFunction(name: "eauSommets")
                d.fragmentFunction = bib.makeFunction(name: "eauPixels")
                d.colorAttachments[0].pixelFormat = couleur.pixelFormat
                d.depthAttachmentPixelFormat = prof.pixelFormat
                dessinsEau[hd] = try appareil.makeRenderPipelineState(descriptor: d)
            } catch {
                print("Humalis : le programme de l’eau ne se compile pas : \(error)")
                return nil
            }
        }
        if grilleEau == nil {
            let n = ${CASES_EAU}
            var sommets = [SIMD2<Float>]()
            for j in 0...n { for i in 0...n { sommets.append(SIMD2(Float(i) / Float(n), Float(j) / Float(n))) } }
            var indices = [UInt32]()
            for j in 0..<n { for i in 0..<n {
                let a = UInt32(j * (n + 1) + i), b = a + 1, c = a + UInt32(n + 1), d = c + 1
                indices += [a, c, b, b, c, d]
            } }
            if let sb = appareil.makeBuffer(bytes: sommets, length: sommets.count * MemoryLayout<SIMD2<Float>>.stride), let ib = appareil.makeBuffer(bytes: indices, length: indices.count * 4) {
                grilleEau = (sb, ib, indices.count)
            }
        }
        // Le vent (palier R4d, choix C16) : les vagues suivent sa direction (case 15 des réglages), leur hauteur × (0,5 + force). // @vent
        if vent != nil, dessinsEauVent[hd] == nil { // @vent
            do { // @vent
                let bib = try appareil.makeLibrary(source: hd ? ${JSON.stringify(versVentEau(versVentEau(mslEau(true), 'msl', 'sommets'), 'msl', 'pixels'))} : ${JSON.stringify(versVentEau(versVentEau(mslEau(false), 'msl', 'sommets'), 'msl', 'pixels'))}, options: nil) // @vent
                let d = MTLRenderPipelineDescriptor() // @vent
                d.vertexFunction = bib.makeFunction(name: "eauSommets") // @vent
                d.fragmentFunction = bib.makeFunction(name: "eauPixels") // @vent
                d.colorAttachments[0].pixelFormat = couleur.pixelFormat // @vent
                d.depthAttachmentPixelFormat = prof.pixelFormat // @vent
                dessinsEauVent[hd] = try appareil.makeRenderPipelineState(descriptor: d) // @vent
            } catch { // @vent
                print("Humalis : le programme de l’eau au vent ne se compile pas : \(error)") // @vent
            } // @vent
        } // @vent
        guard let grille = grilleEau, let pipeline = dessinsEau[hd] else { return nil } // @!vent
        guard let grille = grilleEau, let pipeline = vent != nil ? (dessinsEauVent[hd] ?? dessinsEau[hd]) : dessinsEau[hd] else { return nil } // @vent
        let auVent = vent != nil && pipeline !== dessinsEau[hd] // @vent
        enc.endEncoding()
        if let blit = commandes.makeBlitCommandEncoder() {
            blit.copy(from: couleur, to: copieC)
            blit.copy(from: prof, to: copieP)
            blit.endEncoding()
        }
        let suite = passe.copy() as! MTLRenderPassDescriptor
        suite.colorAttachments[0].loadAction = .load
        suite.depthAttachment.loadAction = .load
        guard let e = commandes.makeRenderCommandEncoder(descriptor: suite) else { return nil }
        e.setRenderPipelineState(pipeline)
        e.setDepthStencilState(profondeur)
        e.setCullMode(.none)
        e.setVertexBuffer(grille.sommets, offset: 0, index: 0)
        e.setFragmentTexture(copieC, index: 0)
        e.setFragmentTexture(copieP, index: 1)
        e.setFragmentTexture(reflets, index: 2)
        e.setFragmentSamplerState(echantillon, index: 0)
        for f in eaux {
            let c = lineaire(f.couleur, SIMD3(0.03, 0.16, 0.17))
            var r: [SIMD4<Float>] = [
                vp.columns.0, vp.columns.1, vp.columns.2, vp.columns.3,
                SIMD4(Float(oeil.x), Float(oeil.y), Float(oeil.z), temps),
                l.soleilDirection, l.soleil, l.ambiante,
                SIMD4(l.soleilCiel.x, l.soleilCiel.y, l.soleilCiel.z, l.brouillard.w),
                l.brouillard, l.brouillardCouleur,
                SIMD4(Float(w), Float(h), 0, 0),
                SIMD4(Float(f.x), Float(f.y), Float(f.z), Float(max(0, min(1, f.vagues ?? 0.2)))),
                SIMD4(Float(max(0.01, f.l)), Float(max(0.01, f.p)), 0, 0),
                SIMD4(c.x, c.y, c.z, 0),
            ]
            if auVent, let v = vent { let a = atan2(Double(v.y), Double(v.x)) - atan2(0.6, 0.8); r[12].w *= 0.5 + v.z; r.append(SIMD4(Float(cos(a)), Float(sin(a)), 0, 0)) } // @vent
            e.setVertexBytes(&r, length: r.count * MemoryLayout<SIMD4<Float>>.stride, index: 1)
            e.setFragmentBytes(&r, length: r.count * MemoryLayout<SIMD4<Float>>.stride, index: 1)
            e.drawIndexedPrimitives(type: .triangle, indexCount: grille.nombre, indexType: .uint32, indexBuffer: grille.indices, indexBufferOffset: 0)
        }
        return e
    }

    // @eau:fin
    // @indirecte:debut
    /// La lumière indirecte (palier R3) : les sondes cuites (.hlum) dans quatre textures 3D, et les programmes de la
    /// scène qui les lisent (ceux de la matière R1 sont refaits au prochain besoin). Un fichier illisible ne change rien.
    func activerIndirecte(_ ressource: String) {
        guard sondes == nil else { return }
        guard let donnees = Bundle.main.url(forResource: ressource, withExtension: nil).flatMap({ try? Data(contentsOf: $0) }),
              let s = SondesHumalis(donnees, appareil: appareil) else { // @!suitsoleil
              let s = SondesHumalis(donnees, appareil: appareil, suit: suitSoleil) else { // @suitsoleil
            print("Humalis : la lumière indirecte « \(ressource) » est introuvable ou illisible ; la scène garde son ambiance.")
            return
        }
        do {
            let source = ${JSON.stringify(MSL_IND)} // @!realiste
            let source = chaine != nil ? ${JSON.stringify(MSL_HD_IND)} : ${JSON.stringify(MSL_IND)} // @realiste
            let format: MTLPixelFormat = .bgra8Unorm // @!realiste
            let format: MTLPixelFormat = chaine != nil ? .rgba16Float : .bgra8Unorm // @realiste
            let bibliotheque = try appareil.makeLibrary(source: source, options: nil)
            let sommets = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 2)] {
                sommets.attributes[i].format = taille == 3 ? .float3 : .float2
                sommets.attributes[i].bufferIndex = i
                sommets.layouts[i].stride = taille * 4
            }
            let sommetsPeau = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 2), (3, 4), (4, 4)] {
                sommetsPeau.attributes[i].format = taille == 4 ? .float4 : (taille == 3 ? .float3 : .float2)
                sommetsPeau.attributes[i].bufferIndex = i
                sommetsPeau.layouts[i].stride = taille * 4
            }
            func pipeline(_ sommet: String, _ descripteur: MTLVertexDescriptor) throws -> MTLRenderPipelineState {
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = bibliotheque.makeFunction(name: sommet)
                d.fragmentFunction = bibliotheque.makeFunction(name: "pixelsHumalis")
                d.vertexDescriptor = descripteur
                d.colorAttachments[0].pixelFormat = format
                d.depthAttachmentPixelFormat = .depth32Float
                return try appareil.makeRenderPipelineState(descriptor: d) // @!vent
                return try pipelineRetenu(d, source) // @vent
            }
            dessin = try pipeline("sommetsHumalis", sommets)
            dessinPeau = try pipeline("sommetsPeauHumalis", sommetsPeau)
            dessinInstances = try pipeline("sommetsInstancesHumalis", sommets)
        } catch {
            print("Humalis : le programme de dessin 3d de la lumière indirecte ne se compile pas : \(error)")
            return
        }
        matiereEssayee = false
        dessinMatiere = nil
        finesEssayees = false; dessinsFins = [:] // @fines
        sondes = s
    }

    // @indirecte:fin
    // @realiste:debut
    /// Le rendu réaliste (palier R2) : les programmes de la scène passent en haute dynamique (RGBA16F), la recopie des
    /// vues de dessus les finit comme avant, et la chaîne d'image est préparée. Sans Metal pour elle, rien ne change.
    func activerRealiste(_ r: ReglagesRealisteHumalis) {
        guard chaine == nil, let c = ChaineRealisteHumalis(appareil, file, r) else { return }
        do {
            let bibliotheque = try appareil.makeLibrary(source: ${JSON.stringify(MSL_HD)}, options: nil) // @!vent
            let sourceHd = ${JSON.stringify(MSL_HD)} // @vent
            let bibliotheque = try appareil.makeLibrary(source: sourceHd, options: nil) // @vent
            let sommets = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 2)] {
                sommets.attributes[i].format = taille == 3 ? .float3 : .float2
                sommets.attributes[i].bufferIndex = i
                sommets.layouts[i].stride = taille * 4
            }
            let sommetsPeau = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 2), (3, 4), (4, 4)] {
                sommetsPeau.attributes[i].format = taille == 4 ? .float4 : (taille == 3 ? .float3 : .float2)
                sommetsPeau.attributes[i].bufferIndex = i
                sommetsPeau.layouts[i].stride = taille * 4
            }
            func pipeline(_ sommet: String, _ pixels: String, _ descripteur: MTLVertexDescriptor?, _ format: MTLPixelFormat = .rgba16Float) throws -> MTLRenderPipelineState {
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = bibliotheque.makeFunction(name: sommet)
                d.fragmentFunction = bibliotheque.makeFunction(name: pixels)
                d.vertexDescriptor = descripteur
                d.colorAttachments[0].pixelFormat = format
                d.depthAttachmentPixelFormat = .depth32Float
                return try appareil.makeRenderPipelineState(descriptor: d) // @!vent
                return try pipelineRetenu(d, sourceHd) // @vent
            }
            dessin = try pipeline("sommetsHumalis", "pixelsHumalis", sommets)
            dessinPeau = try pipeline("sommetsPeauHumalis", "pixelsHumalis", sommetsPeau)
            dessinInstances = try pipeline("sommetsInstancesHumalis", "pixelsHumalis", sommets)
            dessinCiel = try pipeline("cielSommets", "cielPixels", nil)
            dessinCopie = try pipeline("copieSommets", "copiePixelsHd", nil, .bgra8Unorm)
        } catch {
            print("Humalis : le programme de dessin 3d en haute dynamique ne se compile pas : \(error)")
            return
        }
        // Les programmes « matière » (R1) déjà prêts sont refaits en haute dynamique au prochain besoin.
        matiereEssayee = false
        dessinMatiere = nil
        finesEssayees = false; dessinsFins = [:] // @fines
        vuesDessus = [:]
        chaine = c
    }

    // @realiste:fin
    /// La bibliothèque « matière » et ses pipelines (palier R1), créés une fois, au premier matériau qui en a besoin.
    private func preparerMatiere() -> Bool {
        if matiereEssayee { return dessinMatiere != nil }
        matiereEssayee = true
        do {
            let bibliothequeMatiere = try appareil.makeLibrary(source: ${JSON.stringify(MSL_MATIERE)}, options: nil) // @!sources // @!reflets // @!indirecte // @!realiste
            let sourceMatiere = ${JSON.stringify(MSL_MATIERE)} // @sources // @!reflets // @!indirecte // @!realiste
            let bibliothequeMatiere = try appareil.makeLibrary(source: chaine != nil ? ${JSON.stringify(MSL_MATIERE_HD)} : ${JSON.stringify(MSL_MATIERE)}, options: nil) // @!sources // @!reflets // @!indirecte // @realiste
            let sourceMatiere = chaine != nil ? ${JSON.stringify(MSL_MATIERE_HD)} : ${JSON.stringify(MSL_MATIERE)} // @sources // @!reflets // @!indirecte // @realiste
            let bibliothequeMatiere = try appareil.makeLibrary(source: sondes != nil ? ${JSON.stringify(MSL_MATIERE_IND)} : ${JSON.stringify(MSL_MATIERE)}, options: nil) // @!sources // @!reflets // @indirecte // @!realiste
            let sourceMatiere = sondes != nil ? ${JSON.stringify(MSL_MATIERE_IND)} : ${JSON.stringify(MSL_MATIERE)} // @sources // @!reflets // @indirecte // @!realiste
            let bibliothequeMatiere = try appareil.makeLibrary(source: sondes != nil ? (chaine != nil ? ${JSON.stringify(MSL_MATIERE_HD_IND)} : ${JSON.stringify(MSL_MATIERE_IND)}) : (chaine != nil ? ${JSON.stringify(MSL_MATIERE_HD)} : ${JSON.stringify(MSL_MATIERE)}), options: nil) // @!sources // @!reflets // @indirecte // @realiste
            let sourceMatiere = sondes != nil ? (chaine != nil ? ${JSON.stringify(MSL_MATIERE_HD_IND)} : ${JSON.stringify(MSL_MATIERE_IND)}) : (chaine != nil ? ${JSON.stringify(MSL_MATIERE_HD)} : ${JSON.stringify(MSL_MATIERE)}) // @sources // @!reflets // @indirecte // @realiste
            let bibliothequeMatiere = try appareil.makeLibrary(source: ${JSON.stringify(versReflets(MSL_MATIERE, 'msl'))}, options: nil) // @!sources // @reflets // @!indirecte // @!realiste
            let sourceMatiere = ${JSON.stringify(versReflets(MSL_MATIERE, 'msl'))} // @sources // @reflets // @!indirecte // @!realiste
            let bibliothequeMatiere = try appareil.makeLibrary(source: chaine != nil ? ${JSON.stringify(versReflets(MSL_MATIERE_HD, 'msl'))} : ${JSON.stringify(versReflets(MSL_MATIERE, 'msl'))}, options: nil) // @!sources // @reflets // @!indirecte // @realiste
            let sourceMatiere = chaine != nil ? ${JSON.stringify(versReflets(MSL_MATIERE_HD, 'msl'))} : ${JSON.stringify(versReflets(MSL_MATIERE, 'msl'))} // @sources // @reflets // @!indirecte // @realiste
            let bibliothequeMatiere = try appareil.makeLibrary(source: sondes != nil ? ${JSON.stringify(versReflets(MSL_MATIERE_IND, 'msl'))} : ${JSON.stringify(versReflets(MSL_MATIERE, 'msl'))}, options: nil) // @!sources // @reflets // @indirecte // @!realiste
            let sourceMatiere = sondes != nil ? ${JSON.stringify(versReflets(MSL_MATIERE_IND, 'msl'))} : ${JSON.stringify(versReflets(MSL_MATIERE, 'msl'))} // @sources // @reflets // @indirecte // @!realiste
            let bibliothequeMatiere = try appareil.makeLibrary(source: sondes != nil ? (chaine != nil ? ${JSON.stringify(versReflets(MSL_MATIERE_HD_IND, 'msl'))} : ${JSON.stringify(versReflets(MSL_MATIERE_IND, 'msl'))}) : (chaine != nil ? ${JSON.stringify(versReflets(MSL_MATIERE_HD, 'msl'))} : ${JSON.stringify(versReflets(MSL_MATIERE, 'msl'))}), options: nil) // @!sources // @reflets // @indirecte // @realiste
            let sourceMatiere = sondes != nil ? (chaine != nil ? ${JSON.stringify(versReflets(MSL_MATIERE_HD_IND, 'msl'))} : ${JSON.stringify(versReflets(MSL_MATIERE_IND, 'msl'))}) : (chaine != nil ? ${JSON.stringify(versReflets(MSL_MATIERE_HD, 'msl'))} : ${JSON.stringify(versReflets(MSL_MATIERE, 'msl'))}) // @sources // @reflets // @indirecte // @realiste
            sourceMatiereChoisie = sourceMatiere // @fines
            let bibliothequeMatiere = try appareil.makeLibrary(source: sourceMatiere, options: nil) // @sources
            // Le second jeu d'UV voyage dans la même attache que le premier : un float4.
            let sommets = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 4)] {
                sommets.attributes[i].format = taille == 4 ? .float4 : .float3
                sommets.attributes[i].bufferIndex = i
                sommets.layouts[i].stride = taille * 4
            }
            let sommetsPeau = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 4), (3, 4), (4, 4)] {
                sommetsPeau.attributes[i].format = taille == 4 ? .float4 : .float3
                sommetsPeau.attributes[i].bufferIndex = i
                sommetsPeau.layouts[i].stride = taille * 4
            }
            func pipeline(_ sommet: String, _ pixels: String?, _ descripteur: MTLVertexDescriptor, melange: Bool) throws -> MTLRenderPipelineState {
                let d = MTLRenderPipelineDescriptor()
                d.vertexFunction = bibliothequeMatiere.makeFunction(name: sommet)
                d.fragmentFunction = pixels.flatMap { bibliothequeMatiere.makeFunction(name: $0) }
                d.vertexDescriptor = descripteur
                d.colorAttachments[0].pixelFormat = pixels == "ombrePixelsDecoupe" ? .invalid : .bgra8Unorm // @!realiste
                d.colorAttachments[0].pixelFormat = pixels == "ombrePixelsDecoupe" ? .invalid : (chaine != nil ? .rgba16Float : .bgra8Unorm) // @realiste
                d.depthAttachmentPixelFormat = .depth32Float
                if melange {
                    d.colorAttachments[0].isBlendingEnabled = true
                    d.colorAttachments[0].sourceRGBBlendFactor = .sourceAlpha
                    d.colorAttachments[0].destinationRGBBlendFactor = .oneMinusSourceAlpha
                    d.colorAttachments[0].sourceAlphaBlendFactor = .one
                    d.colorAttachments[0].destinationAlphaBlendFactor = .oneMinusSourceAlpha
                }
                return try appareil.makeRenderPipelineState(descriptor: d) // @!vent
                return try pipelineRetenu(d, sourceMatiere) // @vent
            }
            dessinMatiere = try pipeline("sommetsHumalis", "pixelsHumalis", sommets, melange: false)
            dessinMatierePeau = try pipeline("sommetsPeauHumalis", "pixelsHumalis", sommetsPeau, melange: false)
            dessinMatiereInstances = try pipeline("sommetsInstancesHumalis", "pixelsHumalis", sommets, melange: false)
            dessinMelange = try pipeline("sommetsHumalis", "pixelsHumalis", sommets, melange: true)
            dessinMelangePeau = try pipeline("sommetsPeauHumalis", "pixelsHumalis", sommetsPeau, melange: true)
            dessinMelangeInstances = try pipeline("sommetsInstancesHumalis", "pixelsHumalis", sommets, melange: true)
            dessinOmbreDecoupe = try pipeline("ombreSommetsDecoupe", "ombrePixelsDecoupe", sommets, melange: false)
            dessinOmbreDecoupePeau = try pipeline("ombreSommetsPeauDecoupe", "ombrePixelsDecoupe", sommetsPeau, melange: false)
            dessinOmbreDecoupeInstances = try pipeline("ombreSommetsInstancesDecoupe", "ombrePixelsDecoupe", sommets, melange: false)
            // @reflets:debut
            // Les reflets à l'écran (rendu réaliste sur Mac) : la matière des formes opaques, à trois sorties aussi.
            if !dessinsEcran.isEmpty { // @realiste
                let bEcran = try appareil.makeLibrary(source: sondes != nil ? ${JSON.stringify(versEcran(versReflets(MSL_MATIERE_HD_IND, 'msl'), 'msl'))} : ${JSON.stringify(versEcran(versReflets(MSL_MATIERE_HD, 'msl'), 'msl'))}, options: nil) // @!sources // @indirecte // @realiste
                let sourceEcran = sondes != nil ? ${JSON.stringify(versEcran(versReflets(MSL_MATIERE_HD_IND, 'msl'), 'msl'))} : ${JSON.stringify(versEcran(versReflets(MSL_MATIERE_HD, 'msl'), 'msl'))} // @sources // @indirecte // @realiste
                let bEcran = try appareil.makeLibrary(source: ${JSON.stringify(versEcran(versReflets(MSL_MATIERE_HD, 'msl'), 'msl'))}, options: nil) // @!sources // @!indirecte // @realiste
                let sourceEcran = ${JSON.stringify(versEcran(versReflets(MSL_MATIERE_HD, 'msl'), 'msl'))} // @sources // @!indirecte // @realiste
                sourceEcranChoisie = sourceEcran // @fines // @realiste
                let bEcran = try appareil.makeLibrary(source: sourceEcran, options: nil) // @sources // @realiste
                for (code, sommet, descripteur) in [(10, "sommetsHumalis", sommets), (11, "sommetsPeauHumalis", sommetsPeau), (12, "sommetsInstancesHumalis", sommets)] { // @realiste
                    let d = MTLRenderPipelineDescriptor() // @realiste
                    d.vertexFunction = bEcran.makeFunction(name: sommet) // @realiste
                    d.fragmentFunction = bEcran.makeFunction(name: "pixelsHumalis") // @realiste
                    d.vertexDescriptor = descripteur // @realiste
                    for k in 0..<3 { d.colorAttachments[k].pixelFormat = .rgba16Float } // @realiste
                    d.depthAttachmentPixelFormat = .depth32Float // @realiste
                    dessinsEcran[code] = try appareil.makeRenderPipelineState(descriptor: d) // @!vent // @realiste
                    dessinsEcran[code] = try pipelineRetenu(d, sourceEcran) // @vent // @realiste
                } // @realiste
            } // @realiste
            // @reflets:fin
            let lecture = MTLDepthStencilDescriptor()
            lecture.depthCompareFunction = .less
            lecture.isDepthWriteEnabled = false
            profondeurLecture = appareil.makeDepthStencilState(descriptor: lecture)
            return true
        } catch {
            print("Humalis : le programme de matière 3d ne se compile pas : \(error)")
            dessinMatiere = nil
            return false
        }
    }

    // @fines:debut
    /// Les pipelines des matières fines (palier R4) : ceux de la matière, tirés de la bibliothèque choisie pour la scène
    /// (haute dynamique, lumière indirecte, lieux de reflets, reflets à l'écran) dans sa variante « fines ».
    private func preparerFines() -> Bool {
        guard preparerMatiere(), let sourceMatiereChoisie else { return false }
        if finesEssayees { return !dessinsFins.isEmpty }
        finesEssayees = true
        do {
            let bibliotheque = try appareil.makeLibrary(source: versFinesMsl(sourceMatiereChoisie), options: nil) // @!vent
            let sourceFines = versFinesMsl(sourceMatiereChoisie) // @vent
            let bibliotheque = try appareil.makeLibrary(source: sourceFines, options: nil) // @vent
            let sommets = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 4)] {
                sommets.attributes[i].format = taille == 4 ? .float4 : .float3
                sommets.attributes[i].bufferIndex = i
                sommets.layouts[i].stride = taille * 4
            }
            let sommetsPeau = MTLVertexDescriptor()
            for (i, taille) in [(0, 3), (1, 3), (2, 4), (3, 4), (4, 4)] {
                sommetsPeau.attributes[i].format = taille == 4 ? .float4 : .float3
                sommetsPeau.attributes[i].bufferIndex = i
                sommetsPeau.layouts[i].stride = taille * 4
            }
            for (code, sommet, descripteur) in [(0, "sommetsHumalis", sommets), (1, "sommetsPeauHumalis", sommetsPeau), (2, "sommetsInstancesHumalis", sommets)] {
                for melange in [false, true] {
                    let d = MTLRenderPipelineDescriptor()
                    d.vertexFunction = bibliotheque.makeFunction(name: sommet)
                    d.fragmentFunction = bibliotheque.makeFunction(name: "pixelsHumalis")
                    d.vertexDescriptor = descripteur
                    d.colorAttachments[0].pixelFormat = .bgra8Unorm // @!realiste
                    d.colorAttachments[0].pixelFormat = chaine != nil ? .rgba16Float : .bgra8Unorm // @realiste
                    d.depthAttachmentPixelFormat = .depth32Float
                    if melange {
                        d.colorAttachments[0].isBlendingEnabled = true
                        d.colorAttachments[0].sourceRGBBlendFactor = .sourceAlpha
                        d.colorAttachments[0].destinationRGBBlendFactor = .oneMinusSourceAlpha
                        d.colorAttachments[0].sourceAlphaBlendFactor = .one
                        d.colorAttachments[0].destinationAlphaBlendFactor = .oneMinusSourceAlpha
                    }
                    dessinsFins[(melange ? 40 : 30) + code] = try appareil.makeRenderPipelineState(descriptor: d) // @!vent
                    dessinsFins[(melange ? 40 : 30) + code] = try pipelineRetenu(d, sourceFines) // @vent
                }
            }
            // @reflets:debut
            // Les reflets à l'écran (rendu réaliste sur Mac) : les matières fines opaques écrivent aussi trois sorties.
            if !dessinsEcran.isEmpty, let sourceEcranChoisie { // @realiste
                let bEcran = try appareil.makeLibrary(source: versFinesMsl(sourceEcranChoisie), options: nil) // @!vent // @realiste
                let sourceFinesEcran = versFinesMsl(sourceEcranChoisie) // @vent // @realiste
                let bEcran = try appareil.makeLibrary(source: sourceFinesEcran, options: nil) // @vent // @realiste
                for (code, sommet, descripteur) in [(30, "sommetsHumalis", sommets), (31, "sommetsPeauHumalis", sommetsPeau), (32, "sommetsInstancesHumalis", sommets)] { // @realiste
                    let d = MTLRenderPipelineDescriptor() // @realiste
                    d.vertexFunction = bEcran.makeFunction(name: sommet) // @realiste
                    d.fragmentFunction = bEcran.makeFunction(name: "pixelsHumalis") // @realiste
                    d.vertexDescriptor = descripteur // @realiste
                    for k in 0..<3 { d.colorAttachments[k].pixelFormat = .rgba16Float } // @realiste
                    d.depthAttachmentPixelFormat = .depth32Float // @realiste
                    dessinsEcran[code] = try appareil.makeRenderPipelineState(descriptor: d) // @!vent // @realiste
                    dessinsEcran[code] = try pipelineRetenu(d, sourceFinesEcran) // @vent // @realiste
                } // @realiste
            } // @realiste
            // @reflets:fin
            return true
        } catch {
            print("Humalis : le programme des matières fines ne se compile pas : \(error)")
            dessinsFins = [:]
            return false
        }
    }
    // @fines:fin
    // @vent:debut
    /// Un pipeline de la scène, retenu avec sa bibliothèque et son descripteur pour en tirer la variante « vent ».
    private func pipelineRetenu(_ d: MTLRenderPipelineDescriptor, _ source: String) throws -> MTLRenderPipelineState {
        let etat = try appareil.makeRenderPipelineState(descriptor: d)
        pipelinesRetenus[ObjectIdentifier(etat)] = (etat, source, d.copy() as! MTLRenderPipelineDescriptor)
        return etat
    }
    /// La variante « vent » d'un pipeline : sa bibliothèque passée par les remplacements du vent, le même descripteur ;
    /// nil si elle ne se compile pas (le dessin garde alors le pipeline d'avant, sans plier).
    private func pipelineVent(_ etat: MTLRenderPipelineState) -> MTLRenderPipelineState? {
        let id = ObjectIdentifier(etat)
        if let fait = pipelinesVent[id] { return fait }
        var resultat: MTLRenderPipelineState? = nil
        if let retenu = pipelinesRetenus[id] {
            do {
                let bib = try bibliothequesVent[retenu.source] ?? appareil.makeLibrary(source: versVentMsl(retenu.source), options: nil)
                bibliothequesVent[retenu.source] = bib
                let d = retenu.descripteur.copy() as! MTLRenderPipelineDescriptor
                d.vertexFunction = retenu.descripteur.vertexFunction.flatMap { bib.makeFunction(name: $0.name) }
                d.fragmentFunction = retenu.descripteur.fragmentFunction.flatMap { bib.makeFunction(name: $0.name) }
                resultat = try appareil.makeRenderPipelineState(descriptor: d)
            } catch {
                print("Humalis : le programme du vent ne se compile pas : \(error)")
            }
        }
        pipelinesVent.updateValue(resultat, forKey: id)
        return resultat
    }
    /// Le vent d'un dessin de modèle « avec feuillage » (nil sans vent ou sans feuillage) : direction et force ; temps,
    /// boîte et peinture ; place et échelle (une instance prend les siennes). La peinture de ce qui plie (le rouge des
    /// sommets, peint dans Blender) va dans un tampon au premier besoin ; sans elle, un petit tampon que rien ne lit.
    private func ventDe(_ f: Forme3dJeu, _ modele: Modele3dHumalis, _ p: Modele3dHumalis.Primitive, _ cle: String, _ place: [Float]?, _ echelle: Float) -> VentDessinHumalis? {
        guard f.feuillage, let v = vent else { return nil }
        if let pl = p.PL, !pl.isEmpty, tamponsPlie[cle] == nil { tamponsPlie[cle] = appareil.makeBuffer(bytes: pl, length: pl.count * 4, options: .storageModeShared) }
        if plieVide == nil { plieVide = appareil.makeBuffer(length: 16, options: .storageModeShared) }
        let peint = p.PL != nil ? tamponsPlie[cle] : nil
        guard let plie = peint ?? plieVide else { return nil }
        return ([SIMD4(v.x, v.y, v.z, 0), SIMD4(tempsVent, modele.boiteY[0], modele.boiteY[1], peint != nil ? 1 : 0), SIMD4(place?[0] ?? 0, place?[1] ?? 0, place?[2] ?? 0, echelle)], plie)
    }
    /// Le vent d'un dessin, aux tampons 9 (la peinture) et 10 (les trois float4) des sommets.
    private func lierVent(_ enc: MTLRenderCommandEncoder, _ v: VentDessinHumalis) {
        var r = v.reglages
        enc.setVertexBuffer(v.plie, offset: 0, index: 9)
        enc.setVertexBytes(&r, length: r.count * MemoryLayout<SIMD4<Float>>.stride, index: 10)
    }
    // @vent:fin
    /// Un cube, une sphère ou un plan avec les deux jeux d'UV (programmes « matière »).
    private func geometrieR1(_ genre: String) -> (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int)? {
        if let g = geometriesR1[genre] { return g }
        let base = genre == "cube" ? geometrieCube() : (genre == "sphere" ? geometrieSphere() : geometriePlan)
        let g = tampon((base.P, base.N, uv4De(base.U, nil), base.I))
        geometriesR1[genre] = g
        return g
    }

    /// La matière d'un matériau écrit à la main (lueur, transparence, découpe) ; nil s'il n'en a aucune.
    private func matiereMain(_ mat: Materiau3dJeu?, _ couleur: SIMD3<Float>, _ zone: String) -> Matiere3dHumalis? {
        guard let mat, mat.lueur != nil || mat.transparence != nil || mat.decoupe, preparerMatiere() else { return nil } // @!fines
        guard let mat, mat.lueur != nil || mat.transparence != nil || mat.decoupe || mat.vernis != nil || mat.velours != nil || mat.translucidite != nil || mat.refraction != nil, preparerMatiere() else { return nil } // @fines
        let fine = mat.vernis != nil || mat.velours != nil || mat.translucidite != nil || mat.refraction != nil // @fines
        if fine && !preparerFines() { return nil } // @fines
        let force = Float(max(0, mat.lueur ?? 0))
        let lumiere = mat.couleurLueur != nil ? lineaire(mat.couleurLueur, couleur) : couleur
        let transparence = Float(max(0, min(1, mat.transparence ?? 0)))
        let mode = mat.transparence != nil ? 2 : (mat.decoupe ? 1 : 0)
        let tex = mat.texture.flatMap { nom in texture(nom, { Bundle.main.url(forResource: nom, withExtension: nil).flatMap { try? Data(contentsOf: $0) } }, nil, zone) }
        return Matiere3dHumalis(valeurs: remplirMatiere(rep: Float(max(0.0001, mat.repetition)), transformations: [:], uv2: [], lueur: lumiere * force, aTexLueur: false, forceOcclusion: 0, mode: mode, seuil: mat.decoupe ? 0.5 : 0, alpha: 1 - transparence), mode: mode, doubleFace: true, texture: tex, lueur: nil, occlusion: nil) // @!fines
        let fines = fine ? finesDe(vernis: Float(max(0, min(1, mat.vernis ?? 0))), rugositeVernis: ${RUGOSITE_VERNIS}, teinte: couleur * Float(max(0, min(1, mat.velours ?? 0))), rugositeVelours: Float(mat.rugosite ?? 0.5), translucidite: Float(max(0, min(1, mat.translucidite ?? 0))), epaisseur: 0.1, refraction: Float(mat.refraction ?? 1.5)) : [] // @fines
        return Matiere3dHumalis(valeurs: remplirMatiere(rep: Float(max(0.0001, mat.repetition)), transformations: [:], uv2: [], lueur: lumiere * force, aTexLueur: false, forceOcclusion: 0, mode: mode, seuil: mat.decoupe ? 0.5 : 0, alpha: 1 - transparence) + fines + (fine ? [SIMD4<Float>](repeating: .zero, count: 3) : []), mode: mode, doubleFace: true, texture: tex, lueur: nil, occlusion: nil) // @fines
    }

    /// La matière d'un matériau de modèle (.hmod version 2) ; nil s'il n'en a aucune.
    private func matiereModele(_ modele: Modele3dHumalis, _ nom: String, _ indice: Int, _ zone: String) -> Matiere3dHumalis? {
        guard indice >= 0, indice < modele.matieres.count, indice < modele.materiaux.count, let mm = modele.matieres[indice], preparerMatiere() else { return nil } // @!fines
        let fines = indice >= 0 && indice < modele.fines.count ? modele.fines[indice] : nil // @fines
        guard indice >= 0, indice < modele.matieres.count, indice < modele.materiaux.count, let mm = modele.matieres[indice] ?? (fines != nil ? Modele3dHumalis.MatiereModele(lueur: nil, forceLueur: 1, textureLueur: nil, occlusion: nil, forceOcclusion: 1, alpha: nil, seuil: 0.5, doubleFace: false, transformations: [:], uv2: []) : nil), preparerMatiere() else { return nil } // @fines
        if fines != nil && !preparerFines() { return nil } // @fines
        let base = modele.materiaux[indice]
        func image(_ idx: Int?) -> MTLTexture? { idx.flatMap { i in texture("\(nom)#image\(i)", { i < modele.images.count ? modele.images[i] : nil }, nil, zone) } }
        let mode = mm.alpha == "melange" ? 2 : (mm.alpha == "decoupe" ? 1 : 0) // @!fines
        let mode = mm.alpha == "melange" || (fines?[2].z ?? 0) > 0 ? 2 : (mm.alpha == "decoupe" ? 1 : 0) // @fines
        let l = mm.lueur ?? [0, 0, 0]
        let aTexLueur = mm.lueur != nil && mm.textureLueur != nil
        let valeurs = remplirMatiere(rep: 1, transformations: mm.transformations, uv2: mm.uv2, lueur: SIMD3(l[0], l[1], l[2]) * mm.forceLueur, aTexLueur: aTexLueur, forceOcclusion: mm.occlusion != nil ? mm.forceOcclusion : 0, mode: mode, seuil: mode == 1 ? mm.seuil : 0, alpha: base.couleur.count > 3 ? base.couleur[3] : 1) // @!fines
        let valeurs = remplirMatiere(rep: 1, transformations: mm.transformations, uv2: mm.uv2, lueur: SIMD3(l[0], l[1], l[2]) * mm.forceLueur, aTexLueur: aTexLueur, forceOcclusion: mm.occlusion != nil ? mm.forceOcclusion : 0, mode: mode, seuil: mode == 1 ? mm.seuil : 0, alpha: (base.couleur.count > 3 ? base.couleur[3] : 1) * (1 - (fines?[2].z ?? 0))) // @fines
        return Matiere3dHumalis(valeurs: valeurs, mode: mode, doubleFace: mm.doubleFace, texture: image(base.texture), lueur: aTexLueur ? image(mm.textureLueur) : nil, occlusion: image(mm.occlusion)) // @!fines
        return Matiere3dHumalis(valeurs: valeurs + (fines ?? []) + (fines != nil ? [SIMD4<Float>](repeating: .zero, count: 3) : []), mode: mode, doubleFace: mm.doubleFace, texture: image(base.texture), lueur: aTexLueur ? image(mm.textureLueur) : nil, occlusion: image(mm.occlusion)) // @fines
    }

    private func tampon(_ g: (P: [Float], N: [Float], U: [Float], I: [UInt32])) -> (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int)? {
        guard !g.I.isEmpty, let p = appareil.makeBuffer(bytes: g.P, length: max(4, g.P.count * 4)), let n = appareil.makeBuffer(bytes: g.N, length: max(4, g.N.count * 4)),
              let u = appareil.makeBuffer(bytes: g.U.isEmpty ? [0] : g.U, length: max(4, g.U.count * 4)), let i = appareil.makeBuffer(bytes: g.I, length: g.I.count * 4) else { return nil }
        return (p, n, u, i, g.I.count)
    }

    private func tamponPeau(_ g: (P: [Float], N: [Float], U: [Float], J: [Float], W: [Float], I: [UInt32])) -> (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int)? {
        guard !g.I.isEmpty,
              let p = appareil.makeBuffer(bytes: g.P, length: max(4, g.P.count * 4)),
              let n = appareil.makeBuffer(bytes: g.N, length: max(4, g.N.count * 4)),
              let u = appareil.makeBuffer(bytes: g.U.isEmpty ? [0] : g.U, length: max(4, g.U.count * 4)),
              let j = appareil.makeBuffer(bytes: g.J, length: max(4, g.J.count * 4)),
              let w = appareil.makeBuffer(bytes: g.W, length: max(4, g.W.count * 4)),
              let i = appareil.makeBuffer(bytes: g.I, length: g.I.count * 4) else { return nil }
        return (p, n, u, j, w, i, g.I.count)
    }

    private func modele(_ nom: String) -> Modele3dHumalis? {
        if let m = modeles[nom] { return m }
        let m = Bundle.main.url(forResource: nom, withExtension: nil).flatMap { try? Data(contentsOf: $0) }.flatMap { Modele3dHumalis($0) }
        if m == nil { print("Humalis : le modèle « \(nom) » est introuvable dans l'application.") }
        modeles[nom] = m
        return m
    }

    private func cielPanoramique(_ nom: String) -> Ciel3dHumalis? {
        if let c = ciels[nom] { return c }
        let c = Bundle.main.url(forResource: nom, withExtension: nil).flatMap { try? Data(contentsOf: $0) }.flatMap { Ciel3dHumalis($0, appareil: appareil) }
        ciels[nom] = c
        return c
    }

    private func preparerOmbres() -> MTLTexture? {
        if let t = ombreTex { return t }
        let desc = MTLTextureDescriptor()
        desc.textureType = .type2DArray; desc.pixelFormat = .depth32Float; desc.width = ${TAILLE_OMBRE}; desc.height = ${TAILLE_OMBRE}; desc.arrayLength = ${CASCADES_OMBRES}; desc.storageMode = .private; desc.usage = [.renderTarget, .shaderRead]
        ombreTex = appareil.makeTexture(descriptor: desc)
        return ombreTex
    }

    /// Génère les mipmaps d'une texture non compressée via un encodeur blit Metal.
    private func genererMipmapsMetal(_ tex: MTLTexture) {
        guard tex.mipmapLevelCount > 1, let cb = file.makeCommandBuffer(), let blit = cb.makeBlitCommandEncoder() else { return }
        blit.generateMipmaps(for: tex)
        blit.endEncoding()
        cb.commit()
    }

    /// Décode une texture .ktx2 : ASTC 4×4 (iOS / Apple Silicon), BC7 (Mac Intel), repli RGBA8, avec tous ses mipmaps.
    private func chargerKtx2(_ donnees: Data) -> MTLTexture? {
        let sig: [UInt8] = [0xab, 0x4b, 0x54, 0x58, 0x20, 0x32, 0x30, 0xbb, 0x0d, 0x0a, 0x1a, 0x0a]
        guard donnees.count >= 104, Array(donnees.prefix(12)) == sig else { return nil }
        let u32 = { (o: Int) -> Int in Int(donnees.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: o, as: UInt32.self).littleEndian }) }
        let vkFormat = u32(12)
        let w = u32(20), h = u32(24)
        let supercomp = u32(44)
        let nivOff = u32(80), nivLen = u32(88)
        guard w > 0 && h > 0 else { return nil }
        // KTX2 RGBA8 non compressé : chargement direct avec génération de mipmaps.
        if (vkFormat == 37 || vkFormat == 43) && supercomp == 0 && nivOff + nivLen <= donnees.count {
            let desc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .rgba8Unorm, width: w, height: h, mipmapped: w > 1 || h > 1)
            guard let tex = appareil.makeTexture(descriptor: desc) else { return nil }
            donnees.subdata(in: nivOff..<(nivOff + nivLen)).withUnsafeBytes { ptr in
                if let base = ptr.baseAddress { tex.replace(region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: base, bytesPerRow: w * 4) }
            }
            genererMipmapsMetal(tex)
            return tex
        }
        // Basis Universal (ETC1S / UASTC) : ASTC 4×4 sur iOS/Apple Silicon, BC7 sur Mac Intel, repli RGBA8.
        var formatCible: Int32 = 0
        #if os(macOS)
        if appareil.supportsFamily(.apple2) { formatCible = 1 } else { formatCible = 2 }
        #else
        if appareil.supportsFamily(.apple2) { formatCible = 1 }
        #endif
        guard let decode = TranscodeurKtx2Humalis.transcoder?(donnees, formatCible) else { return nil }
        var pixelFormat: MTLPixelFormat = .rgba8Unorm
        var compresse = false
        if decode.format == 1 {
            pixelFormat = .astc_4x4_ldr
            compresse = true
        } else if decode.format == 2 {
            #if os(macOS)
            pixelFormat = .bc7_rgbaUnorm
            compresse = true
            #endif
        }
        let niveaux = decode.niveaux.isEmpty ? [NiveauKtx2Humalis(largeur: decode.largeur, hauteur: decode.hauteur, decalage: 0, taille: decode.donnees.count)] : decode.niveaux
        let veutMips = compresse ? niveaux.count > 1 : (niveaux.count > 1 || decode.largeur > 1 || decode.hauteur > 1)
        let desc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: pixelFormat, width: decode.largeur, height: decode.hauteur, mipmapped: veutMips)
        if compresse || niveaux.count > 1 {
            desc.mipmapLevelCount = min(desc.mipmapLevelCount, max(1, niveaux.count))
        }
        guard let tex = appareil.makeTexture(descriptor: desc) else { return nil }
        let nbUpload = min(tex.mipmapLevelCount, niveaux.count)
        decode.donnees.withUnsafeBytes { ptr in
            guard let base = ptr.baseAddress else { return }
            for mip in 0..<nbUpload {
                let niv = niveaux[mip]
                let lw = max(1, niv.largeur), lh = max(1, niv.hauteur)
                let bytesPerRow = compresse ? ((lw + 3) / 4) * 16 : lw * 4
                if niv.decalage + niv.taille <= decode.donnees.count {
                    tex.replace(region: MTLRegionMake2D(0, 0, lw, lh), mipmapLevel: mip, withBytes: base.advanced(by: niv.decalage), bytesPerRow: bytesPerRow)
                }
            }
        }
        if !compresse && niveaux.count == 1 {
            genererMipmapsMetal(tex)
        }
        return tex
    }

    private func drainerEnvoisGpu() {
        let debut = CACurrentMediaTime()
        var traites = 0
        var octets = 0
        while !fileEnvoisGpu.isEmpty {
            let tache = fileEnvoisGpu[0]
            if traites > 0 {
                if octets + tache.octets > ${entierSwift(BUDGET_ENVOI_GPU_OCTETS)} { break }
                if (CACurrentMediaTime() - debut) * 1000.0 >= ${reelSwift(BUDGET_ENVOI_GPU_MS)} { break }
            }
            fileEnvoisGpu.removeFirst()
            tache.executer()
            traites += 1
            octets += tache.octets
        }
    }

    private func acquerirRessource(_ zone: String, _ genre: String, _ cle: String) {
        let id = "\(genre)::\(cle)"
        var ens = ressourcesParZone[zone] ?? Set<String>()
        if ens.contains(id) { return }
        ens.insert(id)
        ressourcesParZone[zone] = ens
        switch genre {
        case "tampon": refsTampons[cle, default: 0] += 1
        case "tamponPeau": refsTamponsPeau[cle, default: 0] += 1
        case "texture": refsTextures[cle, default: 0] += 1
        case "lot": refsLots[cle, default: 0] += 1
        case "tuile": refsTuiles[cle, default: 0] += 1
        case "modele": refsModeles[cle, default: 0] += 1
        case "terrain": refsTerrains[cle, default: 0] += 1
        case "morceau": refsMorceaux[cle, default: 0] += 1
        default: break
        }
    }

    /// Libère tous les MTLBuffer, MTLTexture, lots d'instances et caches exclusifs d'une zone déchargée (zéro fuite).
    func libererZone(_ nomZone: String) {
        fileEnvoisGpu.removeAll { $0.zone == nomZone }
        guard let ens = ressourcesParZone.removeValue(forKey: nomZone) else { return }
        for id in ens {
            guard let plage = id.range(of: "::") else { continue }
            let genre = String(id[..<plage.lowerBound]), cle = String(id[plage.upperBound...])
            switch genre {
            case "tampon":
                let r = (refsTampons[cle] ?? 1) - 1
                if r <= 0 { refsTampons.removeValue(forKey: cle); tampons.removeValue(forKey: cle) } else { refsTampons[cle] = r }
            case "tamponPeau":
                let r = (refsTamponsPeau[cle] ?? 1) - 1
                if r <= 0 { refsTamponsPeau.removeValue(forKey: cle); tamponsPeau.removeValue(forKey: cle) } else { refsTamponsPeau[cle] = r }
            case "texture":
                let r = (refsTextures[cle] ?? 1) - 1
                if r <= 0 { refsTextures.removeValue(forKey: cle); textures.removeValue(forKey: cle) } else { refsTextures[cle] = r }
            case "lot":
                let r = (refsLots[cle] ?? 1) - 1
                if r <= 0 {
                    refsLots.removeValue(forKey: cle)
                    if let lot = lotsInstances.removeValue(forKey: cle) {
                        lot.gpuP.buffer = nil; lot.gpuL.buffer = nil; lot.gpuOP.buffer = nil; lot.gpuOL.buffer = nil
                    }
                } else { refsLots[cle] = r }
            case "tuile":
                let r = (refsTuiles[cle] ?? 1) - 1
                if r <= 0 { refsTuiles.removeValue(forKey: cle); tuilesTerrains.removeValue(forKey: cle) } else { refsTuiles[cle] = r }
            case "modele":
                let r = (refsModeles[cle] ?? 1) - 1
                if r <= 0 { refsModeles.removeValue(forKey: cle); modeles.removeValue(forKey: cle) } else { refsModeles[cle] = r }
            case "terrain":
                let r = (refsTerrains[cle] ?? 1) - 1
                if r <= 0 { refsTerrains.removeValue(forKey: cle); Camera3dHumalis.terrains.removeValue(forKey: cle) } else { refsTerrains[cle] = r }
            case "morceau":
                let r = (refsMorceaux[cle] ?? 1) - 1
                if r <= 0 { refsMorceaux.removeValue(forKey: cle); morceaux.removeValue(forKey: cle) } else { refsMorceaux[cle] = r }
            default: break
            }
        }
    }

    private func chargerMorceauAsynchrone(_ res: String) {
        let cle = "morceau:\(res)"
        if morceaux[res] != nil || chargementsEnCours.contains(cle) { return }
        chargementsEnCours.insert(cle)
        Task.detached(priority: .utility) { [weak self] in
            let lu = Bundle.main.url(forResource: res, withExtension: nil).flatMap { try? Data(contentsOf: $0) }.flatMap { Hscene3dHumalis($0) }
            await MainActor.run {
                guard let self else { return }
                self.chargementsEnCours.remove(cle)
                if let lu { self.morceaux[res] = lu }
            }
        }
    }

    private func chargerModeleAsynchrone(_ res: String) {
        let cle = "modele:\(res)"
        if modeles[res] != nil || chargementsEnCours.contains(cle) { return }
        chargementsEnCours.insert(cle)
        Task.detached(priority: .utility) { [weak self] in
            let lu = Bundle.main.url(forResource: res, withExtension: nil).flatMap { try? Data(contentsOf: $0) }.flatMap { Modele3dHumalis($0) }
            await MainActor.run {
                guard let self else { return }
                self.chargementsEnCours.remove(cle)
                self.modeles[res] = lu
            }
        }
    }

    private func chargerTerrainAsynchrone(_ res: String) {
        let cle = "terrain:\(res)"
        if Camera3dHumalis.terrains[res] != nil || chargementsEnCours.contains(cle) { return }
        chargementsEnCours.insert(cle)
        Task.detached(priority: .utility) { [weak self] in
            let lu = Bundle.main.url(forResource: res, withExtension: nil).flatMap { try? Data(contentsOf: $0) }.flatMap { Terrain3dHumalis($0) }
            await MainActor.run {
                guard let self else { return }
                self.chargementsEnCours.remove(cle)
                Camera3dHumalis.terrains[res] = lu
            }
        }
    }

    private func evaluerZones(_ listeBrute: [Forme3dJeu]) -> [Forme3dJeu] {
        // La carte navigable de la scène (niveau 5F) : chargée une fois (Humalis/Navigation3D.swift).
        for f in listeBrute where f.genre == "nav" { if let r = f.navigation { NavigationHumalis.charger("", r) } }
        let aZones = listeBrute.contains { $0.genre == "zone" || $0.genre == "morceau" }
        if !aZones {
            monde?.zonesNonChargees([])
            return listeBrute
        }
        let cam = listeBrute.last { $0.genre == "vue" || $0.genre == "suit" }
        let ancre: SIMD3<Double>
        if let cam, cam.genre == "suit", let s = cam.suivi {
            ancre = SIMD3(s.x, s.y, s.z ?? 0.0)
        } else if let o = camera?.oeil {
            ancre = o
        } else if let cam, cam.genre == "vue" {
            ancre = SIMD3(cam.x, cam.y, cam.z)
        } else {
            ancre = SIMD3(0.0, 2.0, 8.0)
        }
        var actives: [Forme3dJeu] = []
        var spheresAttente: [Double] = []
        for var f in listeBrute {
            if f.genre != "zone" && f.genre != "morceau" {
                f.proprietaireZone = "__global__"
                actives.append(f)
                continue
            }
            let nom = f.nomZone ?? ""
            // Un décor (6C) : toujours chargé, quelle que soit la distance ; tant qu'il se charge, il retient toute la scène.
            let rayon = f.toujours ? ${reelSwift(RAYON_DECOR)} : max(0.001, f.r)
            let dist = f.toujours ? 0 : simd_length(ancre - SIMD3(f.x, f.y, f.z))
            let seuilDech = rayon + rayon * ${reelSwift(MARGE_DECHARGEMENT_ZONE)}
            var etat = zonesEtat[nom] ?? 0
            if etat == 0 {
                if dist <= rayon { etat = 1 }
            } else if dist > seuilDech {
                etat = 0
                libererZone(nom)
                Camera3dHumalis.zonesChargees[nom] = false
                if f.navigation != nil { NavigationHumalis.retirer(nom) }
            }
            zonesEtat[nom] = etat
            if etat == 0 {
                spheresAttente.append(contentsOf: [f.x, f.y, f.z, rayon])
                continue
            }
            let sousFormes: [Forme3dJeu]
            if f.genre == "morceau", let res = f.morceau {
                acquerirRessource(nom, "morceau", res)
                if let m = morceaux[res] {
                    sousFormes = m.formes
                } else {
                    chargerMorceauAsynchrone(res)
                    spheresAttente.append(contentsOf: [f.x, f.y, f.z, rayon])
                    continue
                }
            } else {
                sousFormes = f.corpsZone?() ?? []
            }
            var toutPret = true
            for sub in sousFormes {
                if (sub.genre == "mod" || sub.genre == "veh" || sub.genre == "mods"), let nomMod = sub.modele {
                    acquerirRessource(nom, "modele", nomMod)
                    if modeles[nomMod] == nil { chargerModeleAsynchrone(nomMod); toutPret = false }
                    if let nomLoin = sub.modeleLointain {
                        acquerirRessource(nom, "modele", nomLoin)
                        if modeles[nomLoin] == nil { chargerModeleAsynchrone(nomLoin); toutPret = false }
                    }
                } else if sub.genre == "terrain", let resT = sub.terrain {
                    acquerirRessource(nom, "terrain", resT)
                    if Camera3dHumalis.terrains[resT] == nil { chargerTerrainAsynchrone(resT); toutPret = false }
                }
            }
            if !toutPret {
                zonesEtat[nom] = 1
                Camera3dHumalis.zonesChargees[nom] = false
                spheresAttente.append(contentsOf: [f.x, f.y, f.z, rayon])
                continue
            }
            // Les tuiles de la carte navigable du morceau remplacent celles de la scène (niveau 5F).
            if zonesEtat[nom] != 2, let r = f.navigation { NavigationHumalis.charger(nom, r) }
            zonesEtat[nom] = 2
            Camera3dHumalis.zonesChargees[nom] = true
            for var sub in sousFormes {
                sub.proprietaireZone = nom
                actives.append(sub)
            }
        }
        monde?.zonesNonChargees(spheresAttente)
        return actives
    }

    private func texture(_ cle: String, _ donnees: () -> Data?, _ defaut: MTLTexture? = nil, _ zone: String = "__global__") -> MTLTexture? {
        let repli = defaut ?? blanc
        acquerirRessource(zone, "texture", cle)
        if let t = textures[cle] { return t ?? repli }
        let t: MTLTexture? = donnees().flatMap { octets in
            if cle.lowercased().hasSuffix(".ktx2") || (octets.count >= 12 && octets[0] == 0xab && octets[1] == 0x4b) {
                return chargerKtx2(octets)
            }
            if octets.count > ${entierSwift(SEUIL_TRANCHE_TEXTURE)} {
                // Grande texture : charge via MTKTextureLoader ou envoi étalé par tranches sur la file GPU.
                return try? MTKTextureLoader(device: appareil).newTexture(data: octets, options: [.SRGB: false, .generateMipmaps: true])
            }
            return try? MTKTextureLoader(device: appareil).newTexture(data: octets, options: [.SRGB: false, .generateMipmaps: true])
        }
        textures[cle] = t
        return t ?? repli
    }

    /// La caméra à ce pas : l'œil, ce qu'il regarde, le champ de vision.
    private func cameraDe(_ liste: [Forme3dJeu]) -> (oeil: SIMD3<Double>, cible: SIMD3<Double>, champ: Double) {
        let cam = liste.last { $0.genre == "vue" || $0.genre == "suit" }
        let champ = max(10, min(170, cam?.champ ?? 60)) // @!cinema
        let champ = cam?.focale.map { 2 * arcTangenteExactHumalis(12 / max(10, min(300, $0))) * (180 / .pi) } ?? max(10, min(170, cam?.champ ?? 60)) // @cinema
        if let cam, cam.genre == "suit" {
            let b = cam.suivi
            let cible = SIMD3(b?.x ?? 0, b?.y ?? 0, b?.z ?? 0)
            let d = max(0.1, cam.d)
            let a = ((b?.rotation ?? 0) + Camera3dHumalis.angle) * .pi / 180
            var v = SIMD3(cible.x - sin(a) * d, cible.y + d / 3, cible.z - cos(a) * d)
            // « sans traverser les murs » (niveau 4) : l'œil s'arrête devant le premier mur entre la cible et lui.
            let vise = SIMD3(cible.x, cible.y + 1, cible.z)
            if cam.st, let monde { v = monde.camera(vise, v) }
            voulu = v
            if oeil == nil { oeil = v }
            return (cam.st && monde != nil ? monde!.camera(vise, oeil!) : oeil!, cible, champ)
        }
        voulu = nil
        let o = cam.map { SIMD3($0.x, $0.y, $0.z) } ?? SIMD3(0, 2, 8)
        var cible = cam.map { SIMD3($0.cx, $0.cy, $0.cz) } ?? SIMD3(0, 0, 0)
        if Camera3dHumalis.angle != 0 {
            let v = cible - o, a = -Camera3dHumalis.angle * .pi / 180
            cible = SIMD3(o.x + v.x * cos(a) - v.z * sin(a), cible.y, o.z + v.x * sin(a) + v.z * cos(a))
        }
        return (o, cible, champ)
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

    func draw(in view: MTKView) { dessiner(view) }

    private func dessiner(_ vue: MTKView) {
        // @mesures:debut
        let tDessin = mesurer ? ProcessInfo.processInfo.systemUptime * 1000.0 : 0.0
        var appelsMesures = 0
        var trianglesMesures = 0
        // @mesures:fin
        // L'horloge : 60 pas par seconde (les animations, le lissage de la caméra), 5 au plus par image.
        let maintenant = CACurrentMediaTime()
        if let dernier { reste += min((maintenant - dernier) * 1000, 1000.0 / 60.0 * 5) }
        dernier = maintenant
        var n = 0
        while reste >= 1000.0 / 60.0 - 0.001 && n < 5 {
            reste -= 1000.0 / 60.0
            n += 1
            pas += 1
            sequence?.avancer() // @sequence
            if let v = voulu, let o = oeil { oeil = o + (v - o) * 0.15 }
        }
        if n == 5 { reste = 0 }
        drainerEnvoisGpu()
        let liste = evaluerZones(formes()) // @!sequence
        let liste = sequence?.appliquer(evaluerZones(formes())) ?? evaluerZones(formes()) // @sequence
        let mats = materiaux()
        var tuilesParTerrain: [Int: ([Terrain3dHumalis.Tuile], Terrain3dHumalis.Placement)] = [:]
        for (numero, f) in liste.enumerated() where f.genre == "terrain" {
            guard let res = f.terrain else { continue }
            let p = Terrain3dHumalis.Placement(ressource: res, ox: f.x, oy: f.y, oz: f.z, largeur: max(0.1, f.l), profondeur: max(0.1, f.p), hauteur: max(0.01, f.h))
            if let hf = f.terrainFichier { Camera3dHumalis.placementsTerrains[hf] = p }
            if let t = Camera3dHumalis.terrain(res) {
                let cleT = "\(res)|\(p.ox)|\(p.oy)|\(p.oz)|\(p.largeur)|\(p.profondeur)|\(p.hauteur)"
                let tuiles = tuilesTerrains[cleT] ?? { let c = t.construireTuiles(appareil, p); tuilesTerrains[cleT] = c; return c }()
                acquerirRessource(f.proprietaireZone, "tuile", cleT)
                tuilesParTerrain[numero] = (tuiles, p)
            }
        }
        monde?.lire(liste, gravite(), { [unowned self] nom in self.modele(nom) }, { res in Camera3dHumalis.terrain(res) })
        if mesurer && monde != nil { MesuresHumalis.commun.definirCorpsActifs(liste.filter { $0.ph == 1 }.count) } // @mesures
        guard let dessin, let dessinCiel, let passe = vue.currentRenderPassDescriptor, let drawable = vue.currentDrawable, let commandes = file.makeCommandBuffer() else { return } // @!r3mesures // @!realiste
        guard let dessin, let dessinCiel, let passe = vue.currentRenderPassDescriptor, let drawable = vue.currentDrawable, var commandes = file.makeCommandBuffer() else { return } // @r3mesures // @!realiste
        guard let dessin, let dessinCiel, let passe = vue.currentRenderPassDescriptor, let drawable = vue.currentDrawable, var commandes = file.makeCommandBuffer() else { return } // @realiste
        let mesurerR3 = mesurer && imagesR3 % 30 == 29 // @r3mesures
        imagesR3 += 1 // @r3mesures
        let cam = cameraDe(liste)
        camera = (cam.oeil, cam.cible)
        Self.sonPas?(ObjectIdentifier(self), liste, cam.oeil, cam.cible)
        vueProjection = perspective(cam.champ, largeur / hauteur, 0.1, 1000) * regarder(cam.oeil, cam.cible)
        let vp = versSimd(enFloat(vueProjection))
        let invVp = versSimd(enFloat(vueProjection.inverse))

        // Atmosphère (niveau 5A) : ciel physique ou panoramique, lumières, ombres en cascades, brouillard.
        let cielForme = liste.first { $0.genre == "ciel" }
        let brouillard = liste.first { $0.genre == "brouillard" }
        let soleil = liste.first { $0.genre == "soleil" }
        let lumieres = Array(liste.filter { $0.genre == "lum" }.prefix(${LUMIERES_MAX}))
        var tamponStudio = preparerStudioMetal(liste) // @studio
        let ambiante = liste.first { $0.genre == "amb" }

        let cielPhys = cielForme?.heure.map { etatCielPhysique($0) }
        sondes?.heure(cielForme?.heure ?? 12) // @indirecte
        let eaux = liste.filter { $0.genre == "eau" } // @eau
        if !eaux.isEmpty && vue.framebufferOnly { vue.framebufferOnly = false } // @eau
        let rayonsBrouillard = brouillard?.rayons == true && soleil?.ombres == true // @eau
        let pano = cielForme?.cielImage.flatMap { cielPanoramique($0) }

        let dir = unite(soleil.map { SIMD3($0.dx, $0.dy, $0.dz) } ?? cielPhys?.dirLumiere ?? SIMD3(1, -1, -0.5))
        let force = Float(soleil.map { max(0, $0.i ?? 3) } ?? cielPhys.map { Double($0.forceSoleil) } ?? (lumieres.isEmpty ? 3 : 0)) // @!studio
        let force = Float(soleil.map { max(0, $0.i ?? 3) } ?? cielPhys.map { Double($0.forceSoleil) } ?? (lumieres.isEmpty && tamponStudio[0].x == 0 ? 3 : 0)) // @studio
        let cs = (soleil != nil ? lineaire(soleil?.couleur, SIMD3(1, 1, 1)) : (cielPhys?.couleurSoleil ?? SIMD3(1, 1, 1))) * force
        let ca: SIMD3<Float> = ambiante != nil
            ? lineaire(ambiante?.couleur, SIMD3(1, 1, 1)) * Float(max(0, min(1, ambiante?.i ?? 0.2)))
            : (cielPhys?.ambiante ?? pano?.ambiante ?? SIMD3(0.15, 0.15, 0.15))
        if mesurerR3, cielForme?.heure != nil, sondes?.suitLeSoleil == true, let nouveau = file.makeCommandBuffer() { commandes.commit(); commandes = nouveau } // @r3mesures // @suitsoleil
        if let h = cielForme?.heure { sondes?.suivre(commandes, heure: h, dirSoleil: SIMD3<Float>(Float(dir.x), Float(dir.y), Float(dir.z)), couleurSoleil: cs, nuages: Float(max(0, min(1, cielForme?.nuages ?? 0)))) } // @suitsoleil
        if mesurerR3, cielForme?.heure != nil, sondes?.suitLeSoleil == true, let nouveau = file.makeCommandBuffer() { let d = dureesR3; commandes.addCompletedHandler { b in d.noter("indirecte", (b.gpuEndTime - b.gpuStartTime) * 1000) }; commandes.commit(); commandes = nouveau } // @r3mesures // @suitsoleil

        let temps = Float(pas) / 60
        tempsVent = temps // @vent
        // Évaluation des poses d'animation une fois par image (partagée entre ombres et couleur).
        let dtAnim: Float = dernierPasAnim == nil ? 0 : max(0, Float(pas - dernierPasAnim!) / 60)
        dernierPasAnim = pas
        var posesParForme: [Int: (String, Modele3dHumalis, [[Float]])] = [:]
        var lotsParForme: [Int: (LotInstancesMetal, Modele3dHumalis, String, [[Float]], Modele3dHumalis?, String?, [[Float]]?)] = [:]
        var rangsModeles: [String: Int] = [:]
        var rangsLots: [String: Int] = [:]
        let porteeOmbres = soleil?.ombres == true ? max(5.0, soleil?.porteeOmbres ?? 60.0) : 0.0
        for (numero, f) in liste.enumerated() {
            if (f.genre == "mod" || f.genre == "veh"), let nom = f.modele {
                let rang = rangsModeles[nom, default: 0]
                rangsModeles[nom] = rang + 1
                var nomChoisi = nom
                if f.genre == "mod", let nomLoin = f.modeleLointain, f.distanceLointain > 0.0 {
                    let cleLod = "\(nom)|\(nomLoin)#\(rang)"
                    let dx = f.x - cam.oeil.x, dy = f.y - cam.oeil.y, dz = f.z - cam.oeil.z
                    let dist = sqrt(dx * dx + dy * dy + dz * dz)
                    let loin = choisirLodSwift(dist, f.distanceLointain, lods[cleLod])
                    lods[cleLod] = loin
                    if loin, modele(nomLoin) != nil { nomChoisi = nomLoin }
                }
                guard let modele = modele(nomChoisi) else { continue }
                let cleAnim = "\(nomChoisi)#\(rang)"
                let etatAnim = anims[cleAnim] ?? { let e = Modele3dHumalis.EtatAnimModele(); anims[cleAnim] = e; return e }()
                posesParForme[numero] = (nomChoisi, modele, modele.evaluer(f, dtAnim, etatAnim))
            } else if f.genre == "mods", let nom = f.modele, let modP = modele(nom), let lecteur = f.lireInstance {
                let modL = f.modeleLointain.flatMap { modele($0) }
                let rang = rangsLots[nom, default: 0]
                rangsLots[nom] = rang + 1
                let cleLot = "\(f.proprietaireZone)|\(nom)|\(f.modeleLointain ?? "")#\(rang)"
                let lot = lotsInstances[cleLot] ?? { let l = LotInstancesMetal(); lotsInstances[cleLot] = l; return l }()
                acquerirRessource(f.proprietaireZone, "lot", cleLot)
                let n = max(0, f.nbInstances)
                if n > lot.cap {
                    var nCap = max(16, lot.cap)
                    while nCap < n { nCap *= 2 }
                    var nc = [Float](repeating: 0.0, count: nCap * 7)
                    var nm = [Float](repeating: 0.0, count: nCap * 16)
                    var nl = [UInt8](repeating: 0, count: nCap)
                    for i in 0..<(lot.nbSource * 7) { nc[i] = lot.champs[i] }
                    for i in 0..<(lot.nbSource * 16) { nm[i] = lot.matrices[i] }
                    for i in 0..<lot.nbSource { nl[i] = lot.etatLod[i] }
                    lot.champs = nc; lot.matrices = nm; lot.etatLod = nl
                    lot.bufP = [Float](repeating: 0.0, count: nCap * 16)
                    lot.bufL = [Float](repeating: 0.0, count: nCap * 16)
                    lot.bufOP = [Float](repeating: 0.0, count: nCap * 16)
                    lot.bufOL = [Float](repeating: 0.0, count: nCap * 16)
                    lot.cap = nCap
                }
                var recalc = 0
                let tailleChangee = n != lot.nbSource
                for i in 0..<n {
                    let d = lecteur(i)
                    let b = i * 7
                    if i >= lot.nbSource || lot.champs[b] != d.x || lot.champs[b + 1] != d.y || lot.champs[b + 2] != d.z || lot.champs[b + 3] != d.rx || lot.champs[b + 4] != d.ry || lot.champs[b + 5] != d.rz || lot.champs[b + 6] != d.e {
                        lot.champs[b] = d.x; lot.champs[b + 1] = d.y; lot.champs[b + 2] = d.z
                        lot.champs[b + 3] = d.rx; lot.champs[b + 4] = d.ry; lot.champs[b + 5] = d.rz; lot.champs[b + 6] = d.e
                        ecrireMatriceInstanceSwift(&lot.matrices, i * 16, d)
                        if i >= lot.nbSource { lot.etatLod[i] = 0 }
                        recalc += 1
                    }
                }
                lot.nbSource = n
                let portee = max(0.1, f.porteeInstances)
                let seuil = (modL != nil && f.distanceLointain > 0.0) ? f.distanceLointain : 0.0
                let pOmb = f.sansOmbre ? 0.0 : min(portee, porteeOmbres)
                var camChangee = !lot.initFait || portee != lot.portee || seuil != lot.seuil || pOmb != lot.pOmb || simd_length(lot.oeil - cam.oeil) > 0.000001
                if !camChangee {
                    for c in 0..<4 {
                        if simd_length(lot.vp[c] - vp[c]) > 0.000001 { camChangee = true; break }
                    }
                }
                if !lot.initFait || tailleChangee || recalc > 0 || camChangee {
                    lot.initFait = true; lot.oeil = cam.oeil; lot.vp = vp; lot.portee = portee; lot.seuil = seuil; lot.pOmb = pOmb
                    let plans = plansFrustumMetal(vp)
                    let cb = modP.centreBoite
                    let rb = modP.rayonBoite
                    var nbP = 0, nbL = 0, nbOP = 0, nbOL = 0
                    for i in 0..<n {
                        let base = i * 16
                        let eVal = abs(lot.champs[i * 7 + 6])
                        let cx = lot.matrices[base] * cb[0] + lot.matrices[base + 4] * cb[1] + lot.matrices[base + 8] * cb[2] + lot.matrices[base + 12]
                        let cy = lot.matrices[base + 1] * cb[0] + lot.matrices[base + 5] * cb[1] + lot.matrices[base + 9] * cb[2] + lot.matrices[base + 13]
                        let cz = lot.matrices[base + 2] * cb[0] + lot.matrices[base + 6] * cb[1] + lot.matrices[base + 10] * cb[2] + lot.matrices[base + 14]
                        let rMonde = Double(rb * eVal)
                        let dx = Double(cx) - cam.oeil.x, dy = Double(cy) - cam.oeil.y, dz = Double(cz) - cam.oeil.z
                        let dist = sqrt(dx * dx + dy * dy + dz * dz)
                        if dist - rMonde > portee { continue }
                        var loin = false
                        if seuil > 0.0 {
                            let prev: Bool? = lot.etatLod[i] == 0 ? nil : (lot.etatLod[i] == 2)
                            loin = choisirLodSwift(dist, seuil, prev)
                            lot.etatLod[i] = loin ? 2 : 1
                        }
                        if pOmb > 0.0 && dist - rMonde <= pOmb {
                            if loin {
                                for k in 0..<16 { lot.bufOL[nbOL * 16 + k] = lot.matrices[base + k] }
                                nbOL += 1
                            } else {
                                for k in 0..<16 { lot.bufOP[nbOP * 16 + k] = lot.matrices[base + k] }
                                nbOP += 1
                            }
                        }
                        var dedans = true
                        let rF = Float(rMonde)
                        for pl in plans {
                            if pl.x * cx + pl.y * cy + pl.z * cz + pl.w < -rF { dedans = false; break }
                        }
                        if !dedans { continue }
                        if loin {
                            for k in 0..<16 { lot.bufL[nbL * 16 + k] = lot.matrices[base + k] }
                            nbL += 1
                        } else {
                            for k in 0..<16 { lot.bufP[nbP * 16 + k] = lot.matrices[base + k] }
                            nbP += 1
                        }
                    }
                    lot.gpuP.maj(appareil, lot.bufP, nbP)
                    lot.gpuL.maj(appareil, lot.bufL, nbL)
                    lot.gpuOP.maj(appareil, lot.bufOP, nbOP)
                    lot.gpuOL.maj(appareil, lot.bufOL, nbOL)
                }
                lotsParForme[numero] = (lot, modP, nom, modP.poses(nil, 0), modL, f.modeleLointain, modL?.poses(nil, 0))
            }
        }

        // Passe profondeur des ombres (3 cascades) : exécutée uniquement si le soleil demande « ombres ».
        var cascades: (matrices: [simd_float4x4], coupes: SIMD4<Float>)? = nil
        if soleil?.ombres == true, let dessinOmbre, let oTex = preparerOmbres() {
            let calc = matricesCascadesMetal(cam.oeil, cam.cible, cam.champ, largeur / hauteur, dir, soleil?.porteeOmbres ?? 60)
            cascades = calc
            for k in 0..<${entierSwift(CASCADES_OMBRES)} {
                let dp = MTLRenderPassDescriptor()
                dp.depthAttachment.texture = oTex
                dp.depthAttachment.slice = k
                dp.depthAttachment.loadAction = .clear
                dp.depthAttachment.storeAction = .store
                dp.depthAttachment.clearDepth = 1.0
                guard let encO = commandes.makeRenderCommandEncoder(descriptor: dp) else { continue }
                var ombrePipe = 0
                encO.setRenderPipelineState(dessinOmbre)
                encO.setDepthStencilState(profondeur)
                encO.setDepthBias(2.0, slopeScale: 4.0, clamp: 0.0)
                encO.setFrontFacing(.counterClockwise)
                encO.setCullMode(.none)
                let matL = calc.matrices[k]
                /// Un matériau de la matière (R1) dans la passe d'ombre : découpé, il lit son image et son seuil ; sinon le pipeline d'avant.
                func lierOmbreDecoupe(_ mt: Matiere3dHumalis, _ code: Int) {
                    guard mt.decoupe else {
                        let base = code == 11 ? dessinOmbrePeau : (code == 12 ? dessinOmbreInstances : dessinOmbre)
                        if ombrePipe != code - 10, let base { encO.setRenderPipelineState(base); ombrePipe = code - 10 }
                        return
                    }
                    let etat = code == 11 ? dessinOmbreDecoupePeau : (code == 12 ? dessinOmbreDecoupeInstances : dessinOmbreDecoupe)
                    if ombrePipe != code, let etat { encO.setRenderPipelineState(etat); ombrePipe = code }
                    var valeurs = mt.valeurs
                    encO.setFragmentBytes(&valeurs, length: valeurs.count * MemoryLayout<SIMD4<Float>>.stride, index: 1)
                    encO.setFragmentTexture(mt.texture ?? blanc, index: 0)
                    encO.setFragmentSamplerState(echantillon, index: 0)
                }
                // @vent:debut
                /// L'ombre d'un modèle avec feuillage (choix C18 : les ombres plient aussi) : le pipeline d'ombre choisi, dans sa variante « vent ».
                func ombreVent(_ mt: Matiere3dHumalis?, _ instances: Bool, _ v: VentDessinHumalis) {
                    let base = mt?.decoupe == true ? (instances ? dessinOmbreDecoupeInstances : dessinOmbreDecoupe) : (instances ? dessinOmbreInstances : dessinOmbre)
                    if let base, let etat = pipelineVent(base) { encO.setRenderPipelineState(etat); ombrePipe = -1 }
                    lierVent(encO, v)
                }
                // @vent:fin
                for (numero, f) in liste.enumerated() where !f.sansOmbre {
                    let position: [Float] = [Float(f.x), Float(f.y), Float(f.z)]
                    let rotation = (f.ph == 1 ? monde?.orientation(numero) : nil) ?? quaternion(f.rx, f.ry, f.rz)
                    let e = Float(f.e)
                    if f.genre == "cube" || f.genre == "sphere" || f.genre == "plan", var g = geometries[f.genre] {
                        // Un transparent ne projette pas d'ombre ; un matériau découpé la découpe comme son image.
                        let mt = matiereMain(f.materiau.flatMap { mats[$0] }, SIMD3(1, 1, 1), f.proprietaireZone)
                        if mt?.mode == 2 { continue }
                        if let mt, let gR1 = geometrieR1(f.genre) { g = gR1; lierOmbreDecoupe(mt, 10) } else if ombrePipe != 0 { encO.setRenderPipelineState(dessinOmbre); ombrePipe = 0 }
                        let taille: [Float] = f.genre == "sphere" ? [Float(f.r), Float(f.r), Float(f.r)] : [Float(f.l), f.genre == "plan" ? 1 : Float(f.h), Float(f.p)]
                        var oo = OmbreObjetMetal(modele: versSimd(depuisTRS(position, rotation, taille.map { $0 * e })), lumiereVP: matL)
                        encO.setVertexBuffer(g.0, offset: 0, index: 0)
                        encO.setVertexBuffer(g.1, offset: 0, index: 1)
                        encO.setVertexBuffer(g.2, offset: 0, index: 2)
                        encO.setVertexBytes(&oo, length: MemoryLayout<OmbreObjetMetal>.stride, index: 3)
                        encO.drawIndexedPrimitives(type: .triangle, indexCount: g.4, indexType: .uint32, indexBuffer: g.3, indexBufferOffset: 0)
                        appelsMesures += 1; trianglesMesures += g.4 / 3 // @mesures
                    } else if f.genre == "terrain", let (tuiles, p) = tuilesParTerrain[numero] {
                        if ombrePipe != 0 { encO.setRenderPipelineState(dessinOmbre); ombrePipe = 0 }
                        var oo = OmbreObjetMetal(modele: simd_float4x4(1), lumiereVP: matL)
                        let distMax = max(p.largeur, p.profondeur)
                        encO.setCullMode(.back)
                        for tuile in tuiles {
                            let dCam = simd_length(tuile.centre - cam.oeil)
                            let lodIdx = dCam > distMax * 0.7 ? tuile.lods.count - 1 : (dCam > distMax * 0.35 ? min(1, tuile.lods.count - 1) : 0)
                            guard lodIdx >= 0 && lodIdx < tuile.lods.count else { continue }
                            let g = tuile.lods[lodIdx]
                            encO.setVertexBuffer(g.0, offset: 0, index: 0)
                            encO.setVertexBuffer(g.1, offset: 0, index: 1)
                            encO.setVertexBuffer(g.2, offset: 0, index: 2)
                            encO.setVertexBytes(&oo, length: MemoryLayout<OmbreObjetMetal>.stride, index: 3)
                            encO.drawIndexedPrimitives(type: .triangle, indexCount: g.5, indexType: .uint32, indexBuffer: g.3, indexBufferOffset: 0)
                            appelsMesures += 1; trianglesMesures += g.5 / 3 // @mesures
                        }
                        encO.setCullMode(.none)
                    } else if (f.genre == "mod" || f.genre == "veh"), let (nom, modele, mondes) = posesParForme[numero] {
                        let racine = depuisTRS(position, rotation, [e, e, e])
                        for (i, noeud) in modele.noeuds.enumerated() {
                            guard let maillage = noeud.maillage, maillage < modele.primitives.count else { continue }
                            for (kk, p) in modele.primitives[maillage].enumerated() {
                                let mt = matiereModele(modele, nom, p.materiau, f.proprietaireZone)
                                if mt?.mode == 2 { continue }
                                let r1 = mt != nil ? "#r1" : ""
                                if let peau = noeud.peau, let J = p.J, let W = p.W, let dessinOmbrePeau {
                                    let cleP = "\(nom)#\(maillage)#\(kk)#peau\(r1)"
                                    if tamponsPeau[cleP] == nil { tamponsPeau[cleP] = tamponPeau((p.P, p.N, mt != nil ? uv4De(p.U, p.U2) : p.U, J, W, p.I)) }
                                    guard let gp = tamponsPeau[cleP] else { continue }
                                    let osPlat = modele.matricesOs(peau, mondes)
                                    guard let bufOs = appareil.makeBuffer(bytes: osPlat, length: osPlat.count * 4, options: .storageModeShared) else { continue }
                                    if let mt { lierOmbreDecoupe(mt, 11) } else if ombrePipe != 1 { encO.setRenderPipelineState(dessinOmbrePeau); ombrePipe = 1 }
                                    var oo = OmbreObjetMetal(modele: versSimd(racine), lumiereVP: matL)
                                    encO.setVertexBuffer(gp.0, offset: 0, index: 0)
                                    encO.setVertexBuffer(gp.1, offset: 0, index: 1)
                                    encO.setVertexBuffer(gp.2, offset: 0, index: 2)
                                    encO.setVertexBuffer(gp.3, offset: 0, index: 3)
                                    encO.setVertexBuffer(gp.4, offset: 0, index: 4)
                                    encO.setVertexBytes(&oo, length: MemoryLayout<OmbreObjetMetal>.stride, index: 5)
                                    encO.setVertexBuffer(bufOs, offset: 0, index: 6)
                                    encO.drawIndexedPrimitives(type: .triangle, indexCount: gp.6, indexType: .uint32, indexBuffer: gp.5, indexBufferOffset: 0)
                                    appelsMesures += 1; trianglesMesures += gp.6 / 3 // @mesures
                                } else {
                                    let cle = "\(nom)#\(maillage)#\(kk)\(r1)"
                                    if tampons[cle] == nil { tampons[cle] = tampon((p.P, p.N, mt != nil ? uv4De(p.U, p.U2) : p.U, p.I)) }
                                    guard let g = tampons[cle] else { continue }
                                    if let mt { lierOmbreDecoupe(mt, 10) } else if ombrePipe != 0 { encO.setRenderPipelineState(dessinOmbre); ombrePipe = 0 }
                                    var oo = OmbreObjetMetal(modele: versSimd(multiplier(racine, mondes[i])), lumiereVP: matL)
                                    encO.setVertexBuffer(g.0, offset: 0, index: 0)
                                    encO.setVertexBuffer(g.1, offset: 0, index: 1)
                                    encO.setVertexBuffer(g.2, offset: 0, index: 2)
                                    encO.setVertexBytes(&oo, length: MemoryLayout<OmbreObjetMetal>.stride, index: 3)
                                    if let vd = ventDe(f, modele, p, cle, position, e) { ombreVent(mt, false, vd) } // @vent
                                    encO.drawIndexedPrimitives(type: .triangle, indexCount: g.4, indexType: .uint32, indexBuffer: g.3, indexBufferOffset: 0)
                        appelsMesures += 1; trianglesMesures += g.4 / 3 // @mesures
                                }
                            }
                        }
                    } else if f.genre == "mods", let dessinOmbreInstances, let info = lotsParForme[numero] {
                        func tracerOmbreLot(_ mod: Modele3dHumalis?, _ nomMod: String?, _ mondes: [[Float]]?, _ gpu: TamponGpuInstancesMetal) {
                            guard let mod, let nomMod, let mondes, let buf = gpu.buffer, gpu.nb > 0 else { return }
                            for (i, noeud) in mod.noeuds.enumerated() {
                                guard let maillage = noeud.maillage, maillage < mod.primitives.count else { continue }
                                var oo = OmbreObjetMetal(modele: versSimd(mondes[i]), lumiereVP: matL)
                                for (kk, p) in mod.primitives[maillage].enumerated() {
                                    let mt = matiereModele(mod, nomMod, p.materiau, f.proprietaireZone)
                                    if mt?.mode == 2 { continue }
                                    if let mt { lierOmbreDecoupe(mt, 12) } else if ombrePipe != 2 { encO.setRenderPipelineState(dessinOmbreInstances); ombrePipe = 2 }
                                    let cle = "\(nomMod)#\(maillage)#\(kk)\(mt != nil ? "#r1" : "")"
                                    if tampons[cle] == nil { tampons[cle] = tampon((p.P, p.N, mt != nil ? uv4De(p.U, p.U2) : p.U, p.I)) }
                                    guard let g = tampons[cle] else { continue }
                                    encO.setVertexBuffer(g.0, offset: 0, index: 0)
                                    encO.setVertexBuffer(g.1, offset: 0, index: 1)
                                    encO.setVertexBuffer(g.2, offset: 0, index: 2)
                                    encO.setVertexBytes(&oo, length: MemoryLayout<OmbreObjetMetal>.stride, index: 3)
                                    encO.setVertexBuffer(buf, offset: 0, index: 4)
                                    if let vd = ventDe(f, mod, p, cle, nil, 1) { ombreVent(mt, true, vd) } // @vent
                                    encO.drawIndexedPrimitives(type: .triangle, indexCount: g.4, indexType: .uint32, indexBuffer: g.3, indexBufferOffset: 0, instanceCount: gpu.nb)
                                    appelsMesures += 1; trianglesMesures += (g.4 / 3) * gpu.nb // @mesures
                                }
                            }
                        }
                        tracerOmbreLot(info.1, info.2, info.3, info.0.gpuOP)
                        tracerOmbreLot(info.4, info.5, info.6, info.0.gpuOL)
                    }
                }
                encO.endEncoding()
            }
        }

        let fondRVB = fond.flatMap { JeuHumalis.couleurRVB($0) }
        passe.colorAttachments[0].clearColor = MTLClearColor(red: Double(fondRVB?.0 ?? 0), green: Double(fondRVB?.1 ?? 0), blue: Double(fondRVB?.2 ?? 0), alpha: fondRVB != nil || ciel || cielForme != nil ? 1 : 0)
        if !eaux.isEmpty || rayonsBrouillard { passe.depthAttachment.storeAction = .store; passe.colorAttachments[0].storeAction = .store } // @!fines // @eau
        if !eaux.isEmpty || rayonsBrouillard || refractionVue { passe.depthAttachment.storeAction = .store; passe.colorAttachments[0].storeAction = .store } // @fines // @eau
        guard let enc = commandes.makeRenderCommandEncoder(descriptor: passe) else { return } // @!realiste
        // @realiste:debut
        // Le rendu réaliste : la scène est dessinée dans sa texture en haute dynamique (le fond en lumière linéaire).
        var passeScene = passe
        if let chaine, let ecran = passe.colorAttachments[0].texture {
            let fondLin = SIMD3<Double>(pow(Double(fondRVB?.0 ?? 0), 2.2), pow(Double(fondRVB?.1 ?? 0), 2.2), pow(Double(fondRVB?.2 ?? 0), 2.2))
            if let p = chaine.commencer(largeurEcran: ecran.width, hauteurEcran: ecran.height, fond: fondLin, opaque: fondRVB != nil || ciel || cielForme != nil) { passeScene = p }
        }
        guard let enc = commandes.makeRenderCommandEncoder(descriptor: passeScene) else { return }
        // @realiste:fin
        let passeEau = passe // @eau // @!realiste
        let passeEau = passeScene // @eau // @realiste
        let soleilVers = cielPhys?.versSoleil ?? -dir
        let nuagesVal = Float(max(0, min(1, cielForme?.nuages ?? 0)))
        if pano != nil || cielPhys != nil || ciel {
            enc.setRenderPipelineState(dessinCiel)
            var cp = CielParamMetal(
                invVueProj: invVp,
                camera: SIMD4(Float(cam.oeil.x), Float(cam.oeil.y), Float(cam.oeil.z), 0),
                soleil: SIMD4(Float(soleilVers.x), Float(soleilVers.y), Float(soleilVers.z), 0),
                reglages: SIMD4(pano != nil ? 2 : (cielPhys != nil ? 1 : 0), nuagesVal, 0, 0)
            )
            enc.setFragmentBytes(&cp, length: MemoryLayout<CielParamMetal>.stride, index: 0)
            enc.setFragmentTexture(pano?.fond ?? cubeVide, index: 0)
            enc.setFragmentSamplerState(echantillon, index: 0)
            enc.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
            appelsMesures += 1; trianglesMesures += 1 // @mesures
        }
        var l = LumieresMetal()
        l.camera = SIMD4(Float(cam.oeil.x), Float(cam.oeil.y), Float(cam.oeil.z), 0)
        l.soleilDirection = SIMD4(Float(dir.x), Float(dir.y), Float(dir.z), 0)
        l.soleil = SIMD4(cs.x, cs.y, cs.z, 0)
        l.ambiante = SIMD4(ca.x, ca.y, ca.z, 0)
        if sondes != nil { let ce: SIMD3<Float> = ambiante != nil ? ca : SIMD3(0, 0, 0); l.ambiante = SIMD4(ce.x, ce.y, ce.z, 0) } // @indirecte
        if let calc = cascades {
            l.matricesOmbres = (calc.matrices[0], calc.matrices[1], calc.matrices[2])
            l.coupesOmbres = calc.coupes
        }
        let horizonDefaut = pano?.horizon ?? cielPhys?.horizon ?? (ciel ? SIMD3<Float>(pow(${reelSwift(CIEL.bas[0])}, 2.2), pow(${reelSwift(CIEL.bas[1])}, 2.2), pow(${reelSwift(CIEL.bas[2])}, 2.2)) : SIMD3<Float>(0.7, 0.78, 0.85))
        let modeEnv: Float = pano != nil ? 2 : (cielPhys != nil ? 1 : 0)
        if let br = brouillard {
            l.brouillard = SIMD4(Float(max(0, br.debut)), Float(max(0, br.fin)), modeEnv, nuagesVal)
            let bc = br.couleur != nil ? lineaire(br.couleur, horizonDefaut) : horizonDefaut
            l.brouillardCouleur = SIMD4(bc.x, bc.y, bc.z, 0)
        } else {
            l.brouillard = SIMD4(0, 0, modeEnv, nuagesVal)
            l.brouillardCouleur = SIMD4(horizonDefaut.x, horizonDefaut.y, horizonDefaut.z, 0)
        }
        l.soleilCiel = SIMD4(Float(soleilVers.x), Float(soleilVers.y), Float(soleilVers.z), 0)
        withUnsafeMutableBytes(of: &l.positions) { p in
            for (k, lum) in lumieres.enumerated() { p.storeBytes(of: SIMD4<Float>(Float(lum.x), Float(lum.y), Float(lum.z), Float(max(0.01, lum.portee))), toByteOffset: k * 16, as: SIMD4<Float>.self) }
        }
        withUnsafeMutableBytes(of: &l.couleurs) { p in
            for (k, lum) in lumieres.enumerated() { let c = lineaire(lum.couleur, SIMD3(1, 1, 1)) * Float(max(0, lum.i ?? 10)); p.storeBytes(of: SIMD4<Float>(c.x, c.y, c.z, 0), toByteOffset: k * 16, as: SIMD4<Float>.self) }
        }
        // La passe des formes : la vue principale, puis chaque vue de dessus (I3) avec son encodeur et sa caméra.
        var encCourant: MTLRenderCommandEncoder = enc
        var vpCourant = vp
        if let chaine { vpCourant = chaine.decaler(vp) } // @realiste
        var oeilCourant = cam.oeil
        var principale = true
        var pipeActif = 0
        var ventEnCours: VentDessinHumalis? = nil // @vent
        struct MatResolu {
            var couleur: SIMD3<Float>; var metal: Double; var rugosite: Double; var rep: Double
            var tex: MTLTexture?; var relief: MTLTexture?; var carteRug: MTLTexture?
            /// La matière (palier R1), ou nil pour le programme d'avant.
            var mt: Matiere3dHumalis? = nil
        }
        func resoudre(_ mat: Materiau3dJeu?, _ couleurDefaut: String?, _ zone: String = "__global__") -> MatResolu {
            let couleur = lineaire(mat?.couleur ?? couleurDefaut, SIMD3(0.8, 0.8, 0.8))
            let metal = mat?.metal ?? 0.0
            let rug = mat?.rugosite ?? (mat?.carteRugosite != nil ? 1.0 : 0.5)
            let tex = mat?.texture.flatMap { nom in texture(nom, { Bundle.main.url(forResource: nom, withExtension: nil).flatMap { try? Data(contentsOf: $0) } }, nil, zone) }
            let rel = mat?.relief.flatMap { nom in texture(nom, { Bundle.main.url(forResource: nom, withExtension: nil).flatMap { try? Data(contentsOf: $0) } }, normaleNeutre, zone) }
            let rg = mat?.carteRugosite.flatMap { nom in texture(nom, { Bundle.main.url(forResource: nom, withExtension: nil).flatMap { try? Data(contentsOf: $0) } }, nil, zone) }
            return MatResolu(couleur: couleur, metal: metal, rugosite: rug, rep: mat?.repetition ?? 1.0, tex: tex, relief: rel, carteRug: rg, mt: matiereMain(mat, couleur, zone))
        }
        func lierMateriau(_ rm: MatResolu, _ pente: MatResolu?, _ recoitOmbre: Bool) {
            l.couleur = SIMD4(rm.couleur, 1)
            l.reglages = SIMD4(Float(max(0, min(1, rm.metal))), Float(max(0, min(1, rm.rugosite))), Float(lumieres.count), recoitOmbre && principale ? 1 : 0)
            l.materiauRiche = SIMD4(Float(max(0.0001, rm.rep)), rm.relief != nil ? 1 : 0, pente != nil ? 1 : 0, pente?.relief != nil ? 1 : 0)
            if let sp = pente {
                l.couleurPente = SIMD4(sp.couleur, 1)
                l.reglagesPente = SIMD4(Float(max(0, min(1, sp.metal))), Float(max(0, min(1, sp.rugosite))), Float(max(0.0001, sp.rep)), 0)
            }
            encCourant.setFragmentBytes(&l, length: MemoryLayout<LumieresMetal>.stride, index: 0)
            encCourant.setFragmentBytes(&tamponStudio, length: tamponStudio.count * MemoryLayout<SIMD4<Float>>.stride, index: 4) // @studio
            encCourant.setFragmentTexture(rm.tex ?? blanc, index: 0)
            encCourant.setFragmentTexture(rm.relief ?? normaleNeutre, index: 3)
            encCourant.setFragmentTexture(rm.carteRug ?? blanc, index: 4)
            encCourant.setFragmentTexture(pente?.tex ?? blanc, index: 5)
            encCourant.setFragmentTexture(pente?.relief ?? normaleNeutre, index: 6)
            encCourant.setFragmentTexture(pente?.carteRug ?? blanc, index: 7)
            sondes?.lier(encCourant) // @indirecte
            if lieuxReflets { lierLieux(encCourant, oeilCourant) } // @reflets
            if let mt = rm.mt {
                var valeurs = mt.valeurs
                // La réfraction (palier R4c) : la taille de la copie de la scène, son espace, et les axes de la caméra (tirés de la vue-projection). // @fines // @eau
                if mt.refringent, let fond = fondRefraction { let d = simd_normalize(SIMD3(vpCourant.columns.0.x, vpCourant.columns.1.x, vpCourant.columns.2.x)); let h = simd_normalize(SIMD3(vpCourant.columns.0.y, vpCourant.columns.1.y, vpCourant.columns.2.y)); valeurs[16] = SIMD4(Float(fond.width), Float(fond.height), fond.pixelFormat == .rgba16Float ? 1 : 0, 1); valeurs[17] = SIMD4(d, 0); valeurs[18] = SIMD4(h, 0); encCourant.setFragmentTexture(fond, index: 16) } // @fines // @eau
                encCourant.setFragmentBytes(&valeurs, length: valeurs.count * MemoryLayout<SIMD4<Float>>.stride, index: 1)
                encCourant.setFragmentTexture(mt.lueur ?? blanc, index: 8)
                encCourant.setFragmentTexture(mt.occlusion ?? blanc, index: 9)
            }
        }
        /// Le pipeline d'un dessin : celui d'avant (0 formes, 1 peau, 2 instances), ou celui de la matière (10 + genre),
        /// mélangé pour un transparent (20 + genre).
        func choisirPipeline(_ genre: Int, _ mt: Matiere3dHumalis?) {
            let code = mt == nil ? genre : (mt!.mode == 2 ? 20 + genre : 10 + genre) // @!fines
            let code = mt == nil ? genre : (mt!.mode == 2 ? 20 + genre : 10 + genre) + (mt!.fine ? 20 : 0) // @fines
            guard pipeActif != code else { return } // @!vent
            guard pipeActif != code + (ventEnCours != nil ? 1000 : 0) else { return } // @vent
            let etat: MTLRenderPipelineState?
            switch code {
            case 0: etat = dessin
            case 1: etat = dessinPeau
            case 2: etat = dessinInstances
            case 10: etat = dessinMatiere
            case 11: etat = dessinMatierePeau
            case 12: etat = dessinMatiereInstances
            case 20: etat = dessinMelange
            case 21: etat = dessinMelangePeau
            case 30...42: etat = dessinsFins[code] // @fines
            default: etat = dessinMelangeInstances
            }
            if ecranEnCours, let e = dessinsEcran[code] { encCourant.setRenderPipelineState(e); pipeActif = code; return } // @!vent // @reflets // @realiste
            if ecranEnCours, let e = dessinsEcran[code] { encCourant.setRenderPipelineState(ventEnCours != nil ? (pipelineVent(e) ?? e) : e); pipeActif = code + (ventEnCours != nil ? 1000 : 0); return } // @vent // @reflets // @realiste
            if let etat { encCourant.setRenderPipelineState(etat) } // @!vent
            if let etat { encCourant.setRenderPipelineState(ventEnCours != nil ? (pipelineVent(etat) ?? etat) : etat) } // @vent
            pipeActif = code // @!vent
            pipeActif = code + (ventEnCours != nil ? 1000 : 0) // @vent
        }
        func tracer(_ g: (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int), _ modele: [Float], _ rm: MatResolu, _ pente: MatResolu?, _ recoitOmbre: Bool) {
            choisirPipeline(0, rm.mt)
            let m = versSimd(modele)
            let nm = simd_transpose(simd_inverse(simd_float3x3(SIMD3(m.columns.0.x, m.columns.0.y, m.columns.0.z), SIMD3(m.columns.1.x, m.columns.1.y, m.columns.1.z), SIMD3(m.columns.2.x, m.columns.2.y, m.columns.2.z))))
            var o = ObjetMetal(modele: m, vueProjection: vpCourant, n0: SIMD4(nm.columns.0, 0), n1: SIMD4(nm.columns.1, 0), n2: SIMD4(nm.columns.2, 0))
            encCourant.setVertexBuffer(g.0, offset: 0, index: 0)
            encCourant.setVertexBuffer(g.1, offset: 0, index: 1)
            encCourant.setVertexBuffer(g.2, offset: 0, index: 2)
            encCourant.setVertexBytes(&o, length: MemoryLayout<ObjetMetal>.stride, index: 3)
            if let v = ventEnCours { lierVent(encCourant, v) } // @vent
            lierMateriau(rm, pente, recoitOmbre)
            encCourant.drawIndexedPrimitives(type: .triangle, indexCount: g.4, indexType: .uint32, indexBuffer: g.3, indexBufferOffset: 0)
            appelsMesures += 1; trianglesMesures += g.4 / 3 // @mesures
        }
        func tracerPeau(_ gp: (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int), _ modele: [Float], _ osPlat: [Float], _ rm: MatResolu, _ recoitOmbre: Bool) {
            guard dessinPeau != nil, let bufOs = appareil.makeBuffer(bytes: osPlat, length: osPlat.count * 4, options: .storageModeShared) else { return }
            choisirPipeline(1, rm.mt)
            let m = versSimd(modele)
            let nm = simd_transpose(simd_inverse(simd_float3x3(SIMD3(m.columns.0.x, m.columns.0.y, m.columns.0.z), SIMD3(m.columns.1.x, m.columns.1.y, m.columns.1.z), SIMD3(m.columns.2.x, m.columns.2.y, m.columns.2.z))))
            var o = ObjetMetal(modele: m, vueProjection: vpCourant, n0: SIMD4(nm.columns.0, 0), n1: SIMD4(nm.columns.1, 0), n2: SIMD4(nm.columns.2, 0))
            encCourant.setVertexBuffer(gp.0, offset: 0, index: 0)
            encCourant.setVertexBuffer(gp.1, offset: 0, index: 1)
            encCourant.setVertexBuffer(gp.2, offset: 0, index: 2)
            encCourant.setVertexBuffer(gp.3, offset: 0, index: 3)
            encCourant.setVertexBuffer(gp.4, offset: 0, index: 4)
            encCourant.setVertexBytes(&o, length: MemoryLayout<ObjetMetal>.stride, index: 5)
            encCourant.setVertexBuffer(bufOs, offset: 0, index: 6)
            lierMateriau(rm, nil, recoitOmbre)
            encCourant.drawIndexedPrimitives(type: .triangle, indexCount: gp.6, indexType: .uint32, indexBuffer: gp.5, indexBufferOffset: 0)
            appelsMesures += 1; trianglesMesures += gp.6 / 3 // @mesures
        }
        func tracerInstances(_ g: (MTLBuffer, MTLBuffer, MTLBuffer, MTLBuffer, Int), _ modele: [Float], _ bufInst: MTLBuffer, _ nbInst: Int, _ rm: MatResolu, _ recoitOmbre: Bool) {
            guard dessinInstances != nil, nbInst > 0 else { return }
            choisirPipeline(2, rm.mt)
            let m = versSimd(modele)
            let nm = simd_transpose(simd_inverse(simd_float3x3(SIMD3(m.columns.0.x, m.columns.0.y, m.columns.0.z), SIMD3(m.columns.1.x, m.columns.1.y, m.columns.1.z), SIMD3(m.columns.2.x, m.columns.2.y, m.columns.2.z))))
            var o = ObjetMetal(modele: m, vueProjection: vpCourant, n0: SIMD4(nm.columns.0, 0), n1: SIMD4(nm.columns.1, 0), n2: SIMD4(nm.columns.2, 0))
            encCourant.setVertexBuffer(g.0, offset: 0, index: 0)
            encCourant.setVertexBuffer(g.1, offset: 0, index: 1)
            encCourant.setVertexBuffer(g.2, offset: 0, index: 2)
            encCourant.setVertexBytes(&o, length: MemoryLayout<ObjetMetal>.stride, index: 3)
            encCourant.setVertexBuffer(bufInst, offset: 0, index: 4)
            if let v = ventEnCours { lierVent(encCourant, v) } // @vent
            lierMateriau(rm, nil, recoitOmbre)
            encCourant.drawIndexedPrimitives(type: .triangle, indexCount: g.4, indexType: .uint32, indexBuffer: g.3, indexBufferOffset: 0, instanceCount: nbInst)
            appelsMesures += 1; trianglesMesures += (g.4 / 3) * nbInst // @mesures
        }
        func passeFormes() {
            // @reflets:debut
            // Les reflets à l'écran (rendu réaliste sur Mac) : les formes opaques dans une passe à trois sorties.
            if principale, !dessinsEcran.isEmpty, let p = chaine?.passeOpaques() { // @realiste
                encCourant.endEncoding() // @realiste
                encCourant = commandes.makeRenderCommandEncoder(descriptor: p)! // @realiste
                ecranEnCours = true // @realiste
                encCourant.setFragmentSamplerState(echantillonOmbre, index: 1) // @realiste
                encCourant.setFragmentTexture(cascades != nil ? ombreTex : ombreVide, index: 1) // @realiste
                encCourant.setFragmentTexture(pano?.reflets ?? cubeVide, index: 2) // @realiste
            } // @realiste
            // @reflets:fin
            encCourant.setRenderPipelineState(dessin) // @!reflets
            encCourant.setRenderPipelineState(dessin) // @reflets // @!realiste
            if let e = ecranEnCours ? dessinsEcran[0] : dessin { encCourant.setRenderPipelineState(e) } // @reflets // @realiste
            pipeActif = 0
            // Les transparents de cette passe (palier R1) : dessinés après les opaques, triés ; vide sans transparence.
            var transparents: [(distance: Double, doubleFace: Bool, dessiner: () -> Void)] = []
            var refractionIci = false // @fines // @eau
            encCourant.setDepthStencilState(profondeur)
            encCourant.setFrontFacing(.counterClockwise)
            encCourant.setCullMode(.none)
            encCourant.setFragmentSamplerState(echantillon, index: 0)
            encCourant.setFragmentSamplerState(echantillonOmbre, index: 1)
            encCourant.setFragmentTexture(cascades != nil ? ombreTex : ombreVide, index: 1)
            encCourant.setFragmentTexture(pano?.reflets ?? cubeVide, index: 2)
            for (numero, f) in liste.enumerated() {
                let position: [Float] = [Float(f.x), Float(f.y), Float(f.z)]
                // Un corps qui bouge (niveau 4) se dessine tourné comme lui.
                let rotation = (f.ph == 1 ? monde?.orientation(numero) : nil) ?? quaternion(f.rx, f.ry, f.rz)
                let e = Float(f.e)
                if f.genre == "cube" || f.genre == "sphere" || f.genre == "plan", let g = geometries[f.genre] {
                    let taille: [Float] = f.genre == "sphere" ? [Float(f.r), Float(f.r), Float(f.r)] : [Float(f.l), f.genre == "plan" ? 1 : Float(f.h), Float(f.p)]
                    let rm = resoudre(f.materiau.flatMap { mats[$0] }, f.couleur, f.proprietaireZone)
                    let placement = depuisTRS(position, rotation, taille.map { $0 * e })
                    let gm = rm.mt != nil ? (geometrieR1(f.genre) ?? g) : g
                    let recoit = !f.sansOmbre
                    if rm.mt?.mode == 2 {
                        transparents.append((simd_length(SIMD3(f.x, f.y, f.z) - oeilCourant), true, { tracer(gm, placement, rm, nil, recoit) }))
                        if rm.mt?.refringent == true { refractionIci = true } // @fines // @eau
                    } else {
                        tracer(gm, placement, rm, nil, recoit)
                    }
                } else if f.genre == "terrain", let (tuiles, p) = tuilesParTerrain[numero] {
                    let rm = resoudre(f.materiau.flatMap { mats[$0] }, f.couleur, f.proprietaireZone)
                    let pente = f.materiauPente.flatMap { mats[$0] }.map { resoudre($0, nil, f.proprietaireZone) }
                    let distMax = max(p.largeur, p.profondeur)
                    encCourant.setCullMode(.back)
                    for tuile in tuiles {
                        let dCam = simd_length(tuile.centre - oeilCourant)
                        // La vue de dessus prend le niveau de détail le plus grossier.
                        let lodIdx = !principale || dCam > distMax * 0.7 ? tuile.lods.count - 1 : (dCam > distMax * 0.35 ? min(1, tuile.lods.count - 1) : 0)
                        guard lodIdx >= 0 && lodIdx < tuile.lods.count else { continue }
                        let g = tuile.lods[lodIdx]
                        tracer((g.0, g.1, g.2, g.3, g.4), identite, rm, pente, !f.sansOmbre)
                    }
                    encCourant.setCullMode(.none)
                } else if f.genre == "mod" || f.genre == "veh", let (nom, modele, mondes) = posesParForme[numero] {
                    let racine = depuisTRS(position, rotation, [e, e, e])
                    for (i, noeud) in modele.noeuds.enumerated() {
                        guard let maillage = noeud.maillage, maillage < modele.primitives.count else { continue }
                        for (k, p) in modele.primitives[maillage].enumerated() {
                            let mat = p.materiau >= 0 && p.materiau < modele.materiaux.count ? modele.materiaux[p.materiau] : nil
                            let c = mat?.couleur ?? [0.8, 0.8, 0.8, 1]
                            let tex = mat?.texture.flatMap { idx in texture("\(nom)#image\(idx)", { idx < modele.images.count ? modele.images[idx] : nil }, nil, f.proprietaireZone) }
                            let rel = mat?.relief.flatMap { idx in texture("\(nom)#image\(idx)", { idx < modele.images.count ? modele.images[idx] : nil }, normaleNeutre, f.proprietaireZone) }
                            let rg = mat?.carteRugosite.flatMap { idx in texture("\(nom)#image\(idx)", { idx < modele.images.count ? modele.images[idx] : nil }, nil, f.proprietaireZone) }
                            let mt = matiereModele(modele, nom, p.materiau, f.proprietaireZone)
                            let rm = MatResolu(couleur: SIMD3(c[0], c[1], c[2]), metal: Double(mat?.metal ?? 0), rugosite: Double(mat?.rugosite ?? 0.5), rep: 1.0, tex: tex, relief: rel, carteRug: rg, mt: mt)
                            let r1 = mt != nil ? "#r1" : ""
                            let recoit = !f.sansOmbre
                            if let peau = noeud.peau, let J = p.J, let W = p.W {
                                let cleP = "\(nom)#\(maillage)#\(k)#peau\(r1)"
                                if tamponsPeau[cleP] == nil { tamponsPeau[cleP] = tamponPeau((p.P, p.N, mt != nil ? uv4De(p.U, p.U2) : p.U, J, W, p.I)) }
                                acquerirRessource(f.proprietaireZone, "tamponPeau", cleP)
                                guard let gp = tamponsPeau[cleP] else { continue }
                                let osPlat = modele.matricesOs(peau, mondes)
                                if mt?.mode == 2 {
                                    transparents.append((simd_length(placerPoint(racine, centreDe(p.P)) - oeilCourant), mt!.doubleFace, { tracerPeau(gp, racine, osPlat, rm, recoit) }))
                                    if mt?.refringent == true { refractionIci = true } // @fines // @eau
                                } else {
                                    tracerPeau(gp, racine, osPlat, rm, recoit)
                                }
                            } else {
                                let cle = "\(nom)#\(maillage)#\(k)\(r1)"
                                if tampons[cle] == nil { tampons[cle] = tampon((p.P, p.N, mt != nil ? uv4De(p.U, p.U2) : p.U, p.I)) }
                                acquerirRessource(f.proprietaireZone, "tampon", cle)
                                guard let g = tampons[cle] else { continue }
                                let placement = multiplier(racine, mondes[i])
                                let vd = ventDe(f, modele, p, cle, position, e) // @vent
                                if mt?.mode == 2 {
                                    transparents.append((simd_length(placerPoint(placement, centreDe(p.P)) - oeilCourant), mt!.doubleFace, { tracer(g, placement, rm, nil, recoit) })) // @!vent
                                    transparents.append((simd_length(placerPoint(placement, centreDe(p.P)) - oeilCourant), mt!.doubleFace, { ventEnCours = vd; tracer(g, placement, rm, nil, recoit); ventEnCours = nil })) // @vent
                                    if mt?.refringent == true { refractionIci = true } // @fines // @eau
                                } else {
                                    tracer(g, placement, rm, nil, recoit) // @!vent
                                    ventEnCours = vd; tracer(g, placement, rm, nil, recoit); ventEnCours = nil // @vent
                                }
                            }
                        }
                    }
                } else if f.genre == "mods", let info = lotsParForme[numero] {
                    func tracerLot(_ mod: Modele3dHumalis?, _ nomMod: String?, _ mondes: [[Float]]?, _ gpu: TamponGpuInstancesMetal) {
                        guard let mod, let nomMod, let mondes, let buf = gpu.buffer, gpu.nb > 0 else { return }
                        for (i, noeud) in mod.noeuds.enumerated() {
                            guard let maillage = noeud.maillage, maillage < mod.primitives.count else { continue }
                            for (k, p) in mod.primitives[maillage].enumerated() {
                                let mat = p.materiau >= 0 && p.materiau < mod.materiaux.count ? mod.materiaux[p.materiau] : nil
                                let c = mat?.couleur ?? [0.8, 0.8, 0.8, 1]
                                let tex = mat?.texture.flatMap { idx in texture("\(nomMod)#image\(idx)", { idx < mod.images.count ? mod.images[idx] : nil }, nil, f.proprietaireZone) }
                                let rel = mat?.relief.flatMap { idx in texture("\(nomMod)#image\(idx)", { idx < mod.images.count ? mod.images[idx] : nil }, normaleNeutre, f.proprietaireZone) }
                                let rg = mat?.carteRugosite.flatMap { idx in texture("\(nomMod)#image\(idx)", { idx < mod.images.count ? mod.images[idx] : nil }, nil, f.proprietaireZone) }
                                let mt = matiereModele(mod, nomMod, p.materiau, f.proprietaireZone)
                                let rm = MatResolu(couleur: SIMD3(c[0], c[1], c[2]), metal: Double(mat?.metal ?? 0), rugosite: Double(mat?.rugosite ?? 0.5), rep: 1.0, tex: tex, relief: rel, carteRug: rg, mt: mt)
                                let cle = "\(nomMod)#\(maillage)#\(k)\(mt != nil ? "#r1" : "")"
                                if tampons[cle] == nil { tampons[cle] = tampon((p.P, p.N, mt != nil ? uv4De(p.U, p.U2) : p.U, p.I)) }
                                acquerirRessource(f.proprietaireZone, "tampon", cle)
                                guard let g = tampons[cle] else { continue }
                                let monde = mondes[i], nb = gpu.nb, recoit = !f.sansOmbre
                                let vd = ventDe(f, mod, p, cle, nil, 1) // @vent
                                // Un lot transparent est trié d'un bloc, à la place de sa forme.
                                if mt?.mode == 2 {
                                    transparents.append((simd_length(SIMD3(f.x, f.y, f.z) - oeilCourant), mt!.doubleFace, { tracerInstances(g, monde, buf, nb, rm, recoit) })) // @!vent
                                    transparents.append((simd_length(SIMD3(f.x, f.y, f.z) - oeilCourant), mt!.doubleFace, { ventEnCours = vd; tracerInstances(g, monde, buf, nb, rm, recoit); ventEnCours = nil })) // @vent
                                    if mt?.refringent == true { refractionIci = true } // @fines // @eau
                                } else {
                                    tracerInstances(g, monde, buf, nb, rm, recoit) // @!vent
                                    ventEnCours = vd; tracerInstances(g, monde, buf, nb, rm, recoit); ventEnCours = nil // @vent
                                }
                            }
                        }
                    }
                    tracerLot(info.1, info.2, info.3, info.0.gpuP)
                    tracerLot(info.4, info.5, info.6, info.0.gpuL)
                }
            }
            // @reflets:debut
            // Après les opaques : la couleur seule, reprise (dessins écrits à la main, eau, transparents).
            if ecranEnCours, let p = chaine?.passeReprise() { // @realiste
                encCourant.endEncoding() // @realiste
                encCourant = commandes.makeRenderCommandEncoder(descriptor: p)! // @realiste
                ecranEnCours = false // @realiste
                pipeActif = -1 // @realiste
                encCourant.setDepthStencilState(profondeur) // @realiste
                encCourant.setFrontFacing(.counterClockwise) // @realiste
                encCourant.setCullMode(.none) // @realiste
                encCourant.setFragmentSamplerState(echantillon, index: 0) // @realiste
                encCourant.setFragmentSamplerState(echantillonOmbre, index: 1) // @realiste
                encCourant.setFragmentTexture(cascades != nil ? ombreTex : ombreVide, index: 1) // @realiste
                encCourant.setFragmentTexture(pano?.reflets ?? cubeVide, index: 2) // @realiste
            } // @realiste
            // @reflets:fin
            // Les dessins écrits à la main : après les formes, dans la même passe.
            var rangs: [String: Int] = [:]
            for f in liste where f.genre == "natif" {
                guard let nom = f.natif else { continue }
                let rang = rangs[nom, default: 0]
                rangs[nom] = rang + 1
                let cle = "\(nom)#\(rang)"
                if dessins[cle] == nil, let d = DessinsHumalis.creer(nom) { dessins[cle] = d }
                guard let d = dessins[cle] else {
                    if signales.insert(nom).inserted { print("Humalis : le dessin « \(nom) » n’a pas de fichier pour Apple : ajoutez « sur apple \"./natif/\(nom).swift\" » à sa déclaration.") }
                    continue
                }
                let e = Float(f.e)
                let contexte = Contexte3dHumalis(appareil: appareil, vueProjection: vpCourant, modele: versSimd(depuisTRS([Float(f.x), Float(f.y), Float(f.z)], quaternion(f.rx, f.ry, f.rz), [e, e, e])), camera: SIMD3(Float(oeilCourant.x), Float(oeilCourant.y), Float(oeilCourant.z)), temps: Double(temps), reglages: f.reglages, formatCouleur: vue.colorPixelFormat, formatProfondeur: vue.depthStencilPixelFormat) // @!realiste
                let contexte = Contexte3dHumalis(appareil: appareil, vueProjection: vpCourant, modele: versSimd(depuisTRS([Float(f.x), Float(f.y), Float(f.z)], quaternion(f.rx, f.ry, f.rz), [e, e, e])), camera: SIMD3(Float(oeilCourant.x), Float(oeilCourant.y), Float(oeilCourant.z)), temps: Double(temps), reglages: f.reglages, formatCouleur: chaine != nil ? .rgba16Float : vue.colorPixelFormat, formatProfondeur: vue.depthStencilPixelFormat) // @realiste
                d.dessiner(enc, contexte) // @!reflets
                d.dessiner(encCourant, contexte) // @reflets
            }
            // @eau:debut
            // L'eau (palier R3) : après les opaques, avec un nouvel encodeur qui reprend la passe (la scène recopiée).
            // @r3mesures:debut
            // Une image mesurée : l'eau (copie de la scène comprise) dans son propre tampon de commandes.
            if mesurerR3 && principale && !eaux.isEmpty, let nouveau = file.makeCommandBuffer() {
                encCourant.endEncoding()
                commandes.commit()
                commandes = nouveau
                do {
                    let reprise = passeEau.copy() as! MTLRenderPassDescriptor
                    reprise.colorAttachments[0].loadAction = .load
                    reprise.depthAttachment.loadAction = .load
                    if let e = commandes.makeRenderCommandEncoder(descriptor: reprise) { encCourant = e }
                }
            }
            // @r3mesures:fin
            if principale && !eaux.isEmpty, let suite = dessinerEaux(eaux, encCourant, commandes, passeEau, vpCourant, oeilCourant, temps, l, pano?.reflets ?? cubeVide) {
                encCourant = suite
                // @r3mesures:debut
                if mesurerR3, let nouveau = file.makeCommandBuffer() {
                    encCourant.endEncoding()
                    let d = dureesR3
                    commandes.addCompletedHandler { b in d.noter("eau", (b.gpuEndTime - b.gpuStartTime) * 1000) }
                    commandes.commit()
                    commandes = nouveau
                    let reprise = passeEau.copy() as! MTLRenderPassDescriptor
                    reprise.colorAttachments[0].loadAction = .load
                    reprise.depthAttachment.loadAction = .load
                    if let e = commandes.makeRenderCommandEncoder(descriptor: reprise) { encCourant = e }
                }
                // @r3mesures:fin
                pipeActif = -1
                encCourant.setDepthStencilState(profondeur)
                encCourant.setFrontFacing(.counterClockwise)
                encCourant.setCullMode(.none)
                encCourant.setFragmentSamplerState(echantillon, index: 0)
                encCourant.setFragmentSamplerState(echantillonOmbre, index: 1)
                encCourant.setFragmentTexture(cascades != nil ? ombreTex : ombreVide, index: 1)
                encCourant.setFragmentTexture(pano?.reflets ?? cubeVide, index: 2)
            }
            // @eau:fin
            // Les transparents (palier R1) : après les opaques et les dessins écrits à la main, du plus loin au plus
            // proche, mélangés, sans écrire la profondeur ; une face double dessine son dos avant sa face.
            if !transparents.isEmpty {
                transparents.sort { $0.distance > $1.distance }
                // La réfraction (palier R4c) : la scène opaque est recopiée une fois, avant les verres qui la lisent. // @fines // @eau
                if refractionIci { refractionVue = true } // @fines // @eau
                if principale && refractionIci, let suite = copierFondRefraction(encCourant, commandes, passeEau) { encCourant = suite; encCourant.setFrontFacing(.counterClockwise); encCourant.setCullMode(.none); encCourant.setFragmentSamplerState(echantillon, index: 0); encCourant.setFragmentSamplerState(echantillonOmbre, index: 1); encCourant.setFragmentTexture(cascades != nil ? ombreTex : ombreVide, index: 1); encCourant.setFragmentTexture(pano?.reflets ?? cubeVide, index: 2) } // @fines // @eau
                pipeActif = -1
                encCourant.setDepthStencilState(profondeurLecture)
                for t in transparents {
                    if t.doubleFace {
                        encCourant.setCullMode(.front)
                        t.dessiner()
                    }
                    encCourant.setCullMode(.back)
                    t.dessiner()
                }
                encCourant.setCullMode(.none)
                encCourant.setDepthStencilState(profondeur)
            }
        }
        passeFormes()
        enc.endEncoding() // @!reflets // @!eau
        encCourant.endEncoding() // @eau
        encCourant.endEncoding() // @reflets // @!eau
        if mesurerR3 && rayonsBrouillard && cascades != nil, let nouveau = file.makeCommandBuffer() { commandes.commit(); commandes = nouveau } // @r3mesures // @rayons
        if rayonsBrouillard, let calc = cascades { dessinerRayons(commandes, passeEau, invVp, calc.matrices, l.coupesOmbres, cam.oeil, l) } // @rayons
        if mesurerR3 && rayonsBrouillard && cascades != nil, let nouveau = file.makeCommandBuffer() { let d = dureesR3; commandes.addCompletedHandler { b in d.noter("rayons", (b.gpuEndTime - b.gpuStartTime) * 1000) }; commandes.commit(); commandes = nouveau } // @r3mesures // @rayons
        // @reflets:debut
        // Les lieux de reflets (palier R3) : capturés après la passe (servis à l'image suivante), au début, après
        // l'arrivée des modèles et quand l'heure du ciel change d'un quart d'heure.
        if lieuxReflets {
            let heureCiel = cielForme?.heure ?? 12
            var actifs: [(c: SIMD3<Float>, d: SIMD3<Float>, tex: MTLTexture)] = []
            var refait = false
            let hd = false // @!realiste
            let hd = chaine != nil // @realiste
            for f in liste where f.genre == "reflets" {
                let c = SIMD3<Float>(Float(f.x), Float(f.y), Float(f.z))
                let d = SIMD3<Float>(Float(max(0.05, f.l / 2)), Float(max(0.05, f.h / 2)), Float(max(0.05, f.p / 2)))
                let cle = "\(c)|\(d)"
                if cartesLieux[cle] == nil {
                    let dc = MTLTextureDescriptor.textureCubeDescriptor(pixelFormat: hd ? .rgba16Float : .bgra8Unorm, size: 128, mipmapped: true)
                    dc.usage = [.renderTarget, .shaderRead]
                    dc.storageMode = .private
                    if let t = appareil.makeTexture(descriptor: dc) { cartesLieux[cle] = (t, -1, -1) }
                }
                guard var carte = cartesLieux[cle] else { continue }
                let doit = carte.pas < 0 || (carte.pas < 30 && pas >= 30) || (carte.pas < 120 && pas >= 120) || (carte.heure >= 0 && abs(carte.heure - heureCiel) > 0.25)
                if doit && !refait {
                    if mesurer, let nouveau = file.makeCommandBuffer() { commandes.commit(); commandes = nouveau } // @r3mesures
                    if profondeurLieux == nil {
                        let dp = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .depth32Float, width: 128, height: 128, mipmapped: false)
                        dp.usage = .renderTarget
                        dp.storageMode = .private
                        profondeurLieux = appareil.makeTexture(descriptor: dp)
                    }
                    let proj = versSimd(enFloat(perspective(90, 1, 0.1, 1000)))
                    let faces: [(SIMD3<Float>, SIMD3<Float>)] = [(SIMD3(1, 0, 0), SIMD3(0, -1, 0)), (SIMD3(-1, 0, 0), SIMD3(0, -1, 0)), (SIMD3(0, 1, 0), SIMD3(0, 0, 1)), (SIMD3(0, -1, 0), SIMD3(0, 0, -1)), (SIMD3(0, 0, 1), SIMD3(0, -1, 0)), (SIMD3(0, 0, -1), SIMD3(0, -1, 0))]
                    for (k, face) in faces.enumerated() {
                        let z = -face.0
                        let x = simd_normalize(simd_cross(face.1, z))
                        let y = simd_cross(z, x)
                        let vue = simd_float4x4(columns: (SIMD4(x.x, y.x, z.x, 0), SIMD4(x.y, y.y, z.y, 0), SIMD4(x.z, y.z, z.z, 0), SIMD4(-simd_dot(x, c), -simd_dot(y, c), -simd_dot(z, c), 1)))
                        let vpFace = proj * vue
                        let po = MTLRenderPassDescriptor()
                        po.colorAttachments[0].texture = carte.tex
                        po.colorAttachments[0].slice = k
                        po.colorAttachments[0].loadAction = .clear
                        po.colorAttachments[0].clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 1)
                        po.colorAttachments[0].storeAction = .store
                        po.depthAttachment.texture = profondeurLieux
                        po.depthAttachment.loadAction = .clear
                        po.depthAttachment.clearDepth = 1
                        po.depthAttachment.storeAction = .dontCare
                        guard let encF = commandes.makeRenderCommandEncoder(descriptor: po) else { continue }
                        if pano != nil || cielPhys != nil || ciel {
                            encF.setRenderPipelineState(dessinCiel)
                            var cp = CielParamMetal(
                                invVueProj: vpFace.inverse,
                                camera: SIMD4(c.x, c.y, c.z, 0),
                                soleil: SIMD4(Float(soleilVers.x), Float(soleilVers.y), Float(soleilVers.z), 0),
                                reglages: SIMD4(pano != nil ? 2 : (cielPhys != nil ? 1 : 0), nuagesVal, 0, 0)
                            )
                            encF.setFragmentBytes(&cp, length: MemoryLayout<CielParamMetal>.stride, index: 0)
                            encF.setFragmentTexture(pano?.fond ?? cubeVide, index: 0)
                            encF.setFragmentSamplerState(echantillon, index: 0)
                            encF.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
                        }
                        encCourant = encF
                        principale = false
                        vpCourant = vpFace
                        oeilCourant = SIMD3(Double(c.x), Double(c.y), Double(c.z))
                        l.camera = SIMD4(c.x, c.y, c.z, 0)
                        enCaptureLieux = true
                        passeFormes()
                        enCaptureLieux = false
                        encF.endEncoding()
                    }
                    if let blit = commandes.makeBlitCommandEncoder() {
                        blit.generateMipmaps(for: carte.tex)
                        blit.endEncoding()
                    }
                    carte.pas = pas
                    carte.heure = heureCiel
                    cartesLieux[cle] = carte
                    refait = true
                    if mesurer, let nouveau = file.makeCommandBuffer() { let dr = dureesR3; commandes.addCompletedHandler { b in dr.noter("capture", (b.gpuEndTime - b.gpuStartTime) * 1000, lisser: false) }; commandes.commit(); commandes = nouveau } // @r3mesures
                }
                if carte.pas >= 0 { actifs.append((c, d, carte.tex)) }
            }
            lieuxActifs = actifs
            principale = true
            vpCourant = vp
            oeilCourant = cam.oeil
            l.camera = SIMD4(Float(cam.oeil.x), Float(cam.oeil.y), Float(cam.oeil.z), 0)
        }
        // @reflets:fin
        // @realiste:debut
        // Les passes d'image, jusqu'à l'écran : la mise au point suit sa fiche (ou sa distance) à chaque image.
        if let chaine, let ecran = passe.colorAttachments[0].texture {
            var miseAuPoint: (nette: Double, flou: Double)? = nil
            if let map = liste.first(where: { $0.genre == "map" }) {
                let nette = map.suivi.map { simd_length(SIMD3($0.x, $0.y, $0.z ?? 0) - cam.oeil) } ?? max(0.05, map.d)
                miseAuPoint = (nette, max(0, min(1, map.flou ?? ${FLOU_DEFAUT}))) // @!cinema
                let ouvCam = liste.last { $0.genre == "vue" || $0.genre == "suit" }?.ouverture // @cinema
                miseAuPoint = (nette, max(0, min(1, map.flou ?? ouvCam.map { 1.4 / max(1, min(22, $0)) } ?? ${FLOU_DEFAUT}))) // @cinema
            }
            let proj = versSimd(enFloat(perspective(cam.champ, largeur / hauteur, 0.1, 1000)))
            let mesurerChaine = mesurer // @mesures
            let mesurerChaine = false // @!mesures
            commandes = chaine.terminer(commandes, ecran: ecran, vueProjection: vp, projection: proj, miseAuPoint: miseAuPoint, mesurer: mesurerChaine, id: idScene)
        }
        // @realiste:fin
        // Les vues de dessus (« par-dessus la scene », I3) : chacune dans sa texture basse résolution, redessinée à chaque
        // image, ou une image sur deux si la scène est lourde (RythmeVueDessusHumalis), puis recopiée dans sa case par une
        // seconde passe qui garde l'image (setViewport, setScissorRect).
        let vuesListe = liste.filter { $0.genre == "dessus" }
        let instant = CACurrentMediaTime()
        let redessiner = rythmeDessus.avancer(derniereImageDessus.map { (instant - $0) * 1000 } ?? 1000.0 / 60.0)
        derniereImageDessus = instant
        if !vuesListe.isEmpty, let couleur = passe.colorAttachments[0].texture, let dessinCopie {
            let lt = Double(couleur.width), ht = Double(couleur.height)
            var cases: [(MTLTexture, MTLViewport, MTLScissorRect)] = []
            var etendue: (cx: Double, cz: Double, demi: Double)? = nil
            let brouillardPrincipal = l.brouillard
            for f in vuesListe {
                guard let n = CasesVueDessusHumalis.partage.cadres["\(idScene)#\(f.k)"] else { continue }
                let x = max(0, min(lt - 1, (n.minX * lt).rounded())), y = max(0, min(ht - 1, (n.minY * ht).rounded()))
                let w = max(1, min(lt - x, (n.width * lt).rounded())), h = max(1, min(ht - y, (n.height * ht).rounded()))
                let (tl, th) = tailleTextureVueDessus(w, h)
                var vue = vuesDessus[f.k]
                if vue == nil || vue!.couleur.width != tl || vue!.couleur.height != th {
                    let dc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .bgra8Unorm, width: tl, height: th, mipmapped: false) // @!realiste
                    let dc = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: chaine != nil ? .rgba16Float : .bgra8Unorm, width: tl, height: th, mipmapped: false) // @realiste
                    dc.usage = [.renderTarget, .shaderRead]
                    dc.storageMode = .private
                    let dp = MTLTextureDescriptor.texture2DDescriptor(pixelFormat: .depth32Float, width: tl, height: th, mipmapped: false)
                    dp.usage = .renderTarget
                    dp.storageMode = .private
                    guard let tc = appareil.makeTexture(descriptor: dc), let tp = appareil.makeTexture(descriptor: dp) else { continue }
                    vue = (tc, tp, false)
                }
                guard var v = vue else { continue }
                if redessiner || !v.pret {
                    let po = MTLRenderPassDescriptor()
                    let fondCase = fondRVB.map { SIMD3<Double>(Double($0.0), Double($0.1), Double($0.2)) } ?? SIMD3<Double>(VueDessusHumalis.fond) // @!realiste
                    var fondCase = fondRVB.map { SIMD3<Double>(Double($0.0), Double($0.1), Double($0.2)) } ?? SIMD3<Double>(VueDessusHumalis.fond) // @realiste
                    // Une vue de dessus en haute dynamique : le fond que Reinhard puis le gamma ramènent à la couleur écrite. // @realiste
                    if chaine != nil { for k in 0..<3 { let lin = min(0.95, pow(fondCase[k], 2.2)); fondCase[k] = lin / (1 - lin) } } // @realiste
                    po.colorAttachments[0].texture = v.couleur
                    po.colorAttachments[0].loadAction = .clear
                    po.colorAttachments[0].clearColor = MTLClearColor(red: fondCase.x, green: fondCase.y, blue: fondCase.z, alpha: 1)
                    po.colorAttachments[0].storeAction = .store
                    po.depthAttachment.texture = v.profondeur
                    po.depthAttachment.loadAction = .clear
                    po.depthAttachment.clearDepth = 1
                    po.depthAttachment.storeAction = .dontCare
                    if let encO = commandes.makeRenderCommandEncoder(descriptor: po) {
                        let hauteurEcrite = f.hauteurVue.map { max(0.5, $0) }
                        if f.suivi == nil || hauteurEcrite == nil {
                            etendue = etendue ?? VueDessusHumalis.etendue(boitesEtendue(liste))
                        }
                        let centre = f.suivi.map { SIMD3($0.x, $0.y, $0.z ?? 0) } ?? SIMD3(etendue!.cx, 0, etendue!.cz)
                        let hv = hauteurEcrite ?? VueDessusHumalis.hauteur(etendue!.demi)
                        let o = SIMD3(centre.x, centre.y + hv, centre.z)
                        let proj = versSimd(enFloat(perspective(Double(VueDessusHumalis.champ), Double(tl) / Double(th), Double(VueDessusHumalis.proche), hv + Double(VueDessusHumalis.loin))))
                        encCourant = encO
                        principale = false
                        vpCourant = proj * VueDessusHumalis.vue(Float(o.x), Float(o.y), Float(o.z))
                        oeilCourant = o
                        l.camera = SIMD4(Float(o.x), Float(o.y), Float(o.z), 0)
                        l.brouillard = SIMD4(0, 0, brouillardPrincipal.z, brouillardPrincipal.w)
                        passeFormes()
                        encO.endEncoding()
                        v.pret = true
                    }
                }
                vuesDessus[f.k] = v
                cases.append((v.couleur, MTLViewport(originX: x, originY: y, width: w, height: h, znear: 0, zfar: 1), MTLScissorRect(x: Int(x), y: Int(y), width: Int(w), height: Int(h))))
            }
            if !cases.isEmpty {
                let p2 = MTLRenderPassDescriptor()
                p2.colorAttachments[0].texture = couleur
                p2.colorAttachments[0].loadAction = .load
                p2.colorAttachments[0].storeAction = .store
                p2.depthAttachment.texture = passe.depthAttachment.texture
                p2.depthAttachment.loadAction = .clear
                p2.depthAttachment.clearDepth = 1
                p2.depthAttachment.storeAction = .dontCare
                if let enc2 = commandes.makeRenderCommandEncoder(descriptor: p2) {
                    enc2.setRenderPipelineState(dessinCopie)
                    enc2.setDepthStencilState(sansProfondeur)
                    enc2.setFragmentSamplerState(echantillon, index: 0)
                    for (texture, viewport, decoupe) in cases {
                        enc2.setViewport(viewport)
                        enc2.setScissorRect(decoupe)
                        enc2.setFragmentTexture(texture, index: 0)
                        enc2.drawPrimitives(type: .triangle, vertexStart: 0, vertexCount: 3)
                    }
                    enc2.endEncoding()
                }
            }
        }
        if mesurerR3 { let d = dureesR3, id = idScene; commandes.addCompletedHandler { _ in let t = d.texte(); if !t.isEmpty { DispatchQueue.main.async { MesuresHumalis.commun.noterR3(id, t) } } } } // @r3mesures
        commandes.present(drawable)
        commandes.commit()
        // @mesures:debut
        if mesurer {
            var texOctets: Int64 = 0
            for t in textures.values { if let tex = t { texOctets += Int64(tex.allocatedSize) } }
            for c in ciels.values { if let ci = c { texOctets += Int64(ci.fond.allocatedSize) + Int64(ci.reflets.allocatedSize) } }
            MesuresHumalis.commun.enregistrerImage(id: idScene, dessinMs: ProcessInfo.processInfo.systemUptime * 1000.0 - tDessin, appels: appelsMesures, triangles: trianglesMesures, texturesOctets: texOctets)
        }
        // @mesures:fin
    }

    /// Les boîtes posées qui font l'étendue de la scène (la vue de dessus sans « qui suit » ni hauteur) : x, z et demi-tailles.
    private func boitesEtendue(_ liste: [Forme3dJeu]) -> [(Double, Double, Double, Double)] {
        var boites: [(Double, Double, Double, Double)] = []
        for f in liste {
            switch f.genre {
            case "cube", "plan": boites.append((f.x, f.z, f.l * f.e / 2, f.p * f.e / 2))
            case "sphere": boites.append((f.x, f.z, f.r * f.e, f.r * f.e))
            case "mod", "veh", "perso": boites.append((f.x, f.z, f.e, f.e))
            case "terrain": boites.append((f.x, f.z, f.l / 2, f.p / 2))
            case "zone", "morceau": if !f.toujours { boites.append((f.x, f.z, f.r, f.r)) }
            default: break
            }
        }
        return boites
    }

    /// Le rayon de l'œil vers un point touché (coordonnées de la scène à l'écran) : son départ et sa direction.
    private func rayon(_ p: CGPoint) -> (o: SIMD3<Double>, d: SIMD3<Double>) {
        let inv = vueProjection.inverse
        let ndc = SIMD2(p.x / largeur * 2 - 1, 1 - p.y / hauteur * 2)
        func ouvrir(_ z: Double) -> SIMD3<Double> { let v = inv * SIMD4(ndc.x, ndc.y, z, 1); return SIMD3(v.x, v.y, v.z) / v.w }
        let a = ouvrir(0), b = ouvrir(1)
        return (a, unite(b - a))
    }

    func touche(_ b: BoiteJeu) -> Bool {
        poses.values.contains { p in
            let r = rayon(p)
            let c = SIMD3(b.x, b.y, b.z ?? 0)
            if let rs = b.rayon {
                let oc = r.o - c, q = simd_dot(oc, r.d), k = simd_dot(oc, oc) - rs * rs
                return q * q - k >= 0 && -q + sqrt(max(0, q * q - k)) >= 0
            }
            let e = SIMD3(b.largeur / 2, b.hauteur / 2, b.profondeur / 2)
            var tmin = -Double.infinity, tmax = Double.infinity
            for k in 0..<3 {
                if abs(r.d[k]) < 1e-9 { if r.o[k] < c[k] - e[k] || r.o[k] > c[k] + e[k] { return false }; continue }
                var t1 = (c[k] - e[k] - r.o[k]) / r.d[k], t2 = (c[k] + e[k] - r.o[k]) / r.d[k]
                if t1 > t2 { swap(&t1, &t2) }
                tmin = max(tmin, t1); tmax = min(tmax, t2)
            }
            return tmax >= max(tmin, 0)
        }
    }

    /// La balance et le volume d'un son venu de cette fiche, entendu depuis la caméra.
    func ecouter(_ b: BoiteJeu) -> (balance: Double, volume: Double) {
        guard let camera else { return (0, 1) }
        let avant = unite(camera.cible - camera.oeil), droite = unite(simd_cross(avant, SIMD3(0, 1, 0)))
        let v = SIMD3(b.x, b.y, b.z ?? 0) - camera.oeil, distance = simd_length(v)
        return (distance > 1e-6 ? simd_dot(unite(v), droite) : 0, 1 / max(1, distance / 2))
    }
}

/// La vue Metal : elle dessine 60 fois par seconde, et suit les doigts et la souris.
final class VueMetalHumalis: MTKView {
    var poser: (Int, CGPoint) -> Void = { _, _ in }
    var lever: (Int) -> Void = { _ in }
    var capturer = false
    #if os(iOS)
    private func numero(_ t: UITouch) -> Int { ObjectIdentifier(t).hashValue }
    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) { for t in touches { poser(numero(t), t.location(in: self)) } }
    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        for t in touches {
            let a = t.previousLocation(in: self), b = t.location(in: self)
            MainActor.assumeIsolated { JeuHumalis.sourisCumul.x += b.x - a.x; JeuHumalis.sourisCumul.y += b.y - a.y }
            poser(numero(t), b)
        }
    }
    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { for t in touches { lever(numero(t)) } }
    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { for t in touches { lever(numero(t)) } }
    #else
    private var capturee = false
    override var acceptsFirstResponder: Bool { true }
    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        for z in trackingAreas { removeTrackingArea(z) }
        addTrackingArea(NSTrackingArea(rect: bounds, options: [.mouseMoved, .activeInKeyWindow, .inVisibleRect], owner: self))
    }
    private func ici(_ e: NSEvent) -> CGPoint { let p = convert(e.locationInWindow, from: nil); return CGPoint(x: p.x, y: bounds.height - p.y) }
    override func mouseDown(with e: NSEvent) {
        poser(0, ici(e))
        // Un clic capture la souris (Échap la libère) : elle tourne alors la caméra sans sortir de la fenêtre.
        if capturer && !capturee { capturee = true; CGAssociateMouseAndMouseCursorPosition(0); NSCursor.hide() }
    }
    override func mouseDragged(with e: NSEvent) { poser(0, ici(e)); bouger(e) }
    override func mouseMoved(with e: NSEvent) { if capturee { bouger(e) } }
    override func mouseUp(with e: NSEvent) { lever(0) }
    override func keyDown(with e: NSEvent) {
        if e.keyCode == 53, capturee { capturee = false; CGAssociateMouseAndMouseCursorPosition(1); NSCursor.unhide() } else { super.keyDown(with: e) }
    }
    private func bouger(_ e: NSEvent) { MainActor.assumeIsolated { JeuHumalis.sourisCumul.x += e.deltaX; JeuHumalis.sourisCumul.y += e.deltaY } }
    #endif
}

#if os(iOS)
private typealias VueRepresentee = UIViewRepresentable
#else
private typealias VueRepresentee = NSViewRepresentable
#endif

private struct VueMetal3d: VueRepresentee {
    let moteur: Moteur3dHumalis?
    let largeur: Double
    let hauteur: Double
    let capturer: Bool
    func fabriquer() -> MTKView {
        let v = VueMetalHumalis(frame: .zero, device: moteur?.appareil)
        v.colorPixelFormat = .bgra8Unorm
        v.depthStencilPixelFormat = .depth32Float
        v.preferredFramesPerSecond = 60
        v.framebufferOnly = false // @eau
        v.depthStencilStorageMode = .private // @eau
        v.delegate = moteur
        v.capturer = capturer
        #if os(iOS)
        v.isMultipleTouchEnabled = true
        v.isOpaque = false
        v.backgroundColor = .clear
        #else
        v.layer?.isOpaque = false
        #endif
        v.poser = { [weak v] numero, p in
            guard let v, let moteur else { return }
            MainActor.assumeIsolated { moteur.poses[numero] = CGPoint(x: p.x * largeur / max(1, v.bounds.width), y: p.y * hauteur / max(1, v.bounds.height)) }
        }
        v.lever = { numero in MainActor.assumeIsolated { moteur?.poses[numero] = nil } }
        return v
    }
    #if os(iOS)
    func makeUIView(context: Context) -> MTKView { fabriquer() }
    func updateUIView(_ v: MTKView, context: Context) { v.delegate = moteur }
    #else
    func makeNSView(context: Context) -> MTKView { fabriquer() }
    func updateNSView(_ v: MTKView, context: Context) { v.delegate = moteur }
    #endif
}

// @indirecte:debut
/// Un demi-flottant en nombre, et l'inverse (la lumière indirecte se range en demi-flottants).
private func depuisDemi(_ h: UInt16) -> Float {
    let s: Float = (h & 0x8000) != 0 ? -1 : 1
    let e = Int((h >> 10) & 0x1f)
    let f = Float(h & 0x3ff)
    if e == 0 { return s * f * 5.960464477539063e-8 }
    if e == 0x1f { return s * Float.infinity }
    return s * (1 + f / 1024) * Float(pow(2.0, Double(e - 15)))
}
private func versDemi(_ v: Float) -> UInt16 {
    let x = v.bitPattern
    let signe = UInt16((x >> 16) & 0x8000)
    let e = Int((x >> 23) & 0xff) - 112
    let m = x & 0x7fffff
    if e >= 0x1f { return signe | 0x7c00 }
    if e <= 0 { return e < -10 ? signe : signe | UInt16(truncatingIfNeeded: (((m | 0x800000) >> UInt32(1 - e)) + 0x1000) >> 13) }
    let d = signe | UInt16(e << 10) | UInt16(m >> 13)
    return (m & 0x1000) != 0 ? d &+ 1 : d
}

/// La lumière indirecte cuite (.hlum, palier R3) : la grille de sondes dans quatre textures 3D (rouge, vert, bleu en
/// demi-flottants, puis part de ciel et vie), et les heures cuites mêlées quand l'heure du ciel change.
final class SondesHumalis {
    let origine: SIMD3<Float>
    let pas: Float
    let taille: (Int, Int, Int)
    private let heures: [[UInt16]]
    private let textures: [MTLTexture]
    private var heureChargee: Double? = nil
    private var suivi: SuiviSoleilHumalis? // @suitsoleil
    var suitLeSoleil: Bool { suivi != nil } // @r3mesures // @suitsoleil

    init?(_ donnees: Data, appareil: MTLDevice) { // @!suitsoleil
    init?(_ donnees: Data, appareil: MTLDevice, suit: Bool) { // @suitsoleil
        let o = [UInt8](donnees)
        guard o.count > 12, o[0] == 0x48, o[1] == 0x4C, o[2] == 0x55, o[3] == 0x4D else { return nil }
        func u32(_ i: Int) -> Int { Int(o[i]) | Int(o[i + 1]) << 8 | Int(o[i + 2]) << 16 | Int(o[i + 3]) << 24 }
        let longueur = u32(8)
        guard o.count >= 12 + longueur,
              let json = try? JSONSerialization.jsonObject(with: Data(o[12..<(12 + longueur)])) as? [String: Any],
              let org = json["origine"] as? [Double], org.count == 3,
              let n = json["n"] as? [Int], n.count == 3,
              let pas = json["pas"] as? Double,
              let sondes = json["sondes"] as? Int,
              let lues = json["heures"] as? [Any], !lues.isEmpty else { return nil }
        var p = 12 + longueur
        guard o.count >= p + lues.count * sondes * 24 + sondes * 4 else { return nil }
        var heures: [[UInt16]] = []
        for _ in lues {
            var d = [UInt16](repeating: 0, count: sondes * 12)
            for k in 0..<(sondes * 12) { d[k] = UInt16(o[p + 2 * k]) | UInt16(o[p + 2 * k + 1]) << 8 }
            p += sondes * 24
            heures.append(d)
        }
        let cielVie = Array(o[p..<(p + sondes * 4)])
        self.origine = SIMD3(Float(org[0]), Float(org[1]), Float(org[2]))
        self.pas = Float(pas)
        self.taille = (n[0], n[1], n[2])
        self.heures = heures
        var textures: [MTLTexture] = []
        for k in 0..<4 {
            let t = MTLTextureDescriptor()
            t.textureType = .type3D
            t.pixelFormat = k < 3 ? .rgba16Float : .rgba8Unorm
            t.width = n[0]
            t.height = n[1]
            t.depth = n[2]
            t.usage = .shaderRead // @!suitsoleil
            t.usage = suit && k < 3 && json["suit"] != nil ? [.shaderRead, .shaderWrite] : .shaderRead // @suitsoleil
            guard let tex = appareil.makeTexture(descriptor: t) else { return nil }
            textures.append(tex)
        }
        self.textures = textures
        charger(heures[0])
        cielVie.withUnsafeBytes { b in
            textures[3].replace(region: MTLRegionMake3D(0, 0, 0, n[0], n[1], n[2]), mipmapLevel: 0, slice: 0, withBytes: b.baseAddress!, bytesPerRow: n[0] * 4, bytesPerImage: n[0] * n[1] * 4)
        }
        // @suitsoleil:debut
        // « qui suit le soleil » (R3d) : la géométrie suit les sondes dans le fichier ; la carte refait la grille.
        if suit, let lu = json["suit"] as? [String: Any], let nn = lu["noeuds"] as? Int, let nt = lu["triangles"] as? Int,
           let echelles = lu["echelles"] as? [Double], echelles.count == 24 {
            var q = p + sondes * 4
            if o.count >= q + nn * 32 + nt * 60 {
                let noeuds = Array(o[q..<(q + nn * 32)])
                q += nn * 32
                var geometrie = [Float](repeating: 0, count: nt * 15 + sondes)
                for k in 0..<(nt * 15) { geometrie[k] = Float(bitPattern: UInt32(o[q + 4 * k]) | UInt32(o[q + 4 * k + 1]) << 8 | UInt32(o[q + 4 * k + 2]) << 16 | UInt32(o[q + 4 * k + 3]) << 24) }
                for k in 0..<sondes { geometrie[nt * 15 + k] = cielVie[k * 4 + 1] > 127 ? 1 : 0 }
                var ponctuelles: [SIMD4<Float>] = []
                for l in ((lu["ponctuelles"] as? [[String: Any]]) ?? []).prefix(${PONCTUELLES_SUIT}) {
                    let c = (l["couleur"] as? [Double]) ?? [0, 0, 0]
                    ponctuelles.append(SIMD4(Float((l["x"] as? Double) ?? 0), Float((l["y"] as? Double) ?? 0), Float((l["z"] as? Double) ?? 0), Float((l["portee"] as? Double) ?? 1)))
                    ponctuelles.append(SIMD4(Float(c.count > 0 ? c[0] : 0), Float(c.count > 1 ? c[1] : 0), Float(c.count > 2 ? c[2] : 0), 0))
                }
                suivi = SuiviSoleilHumalis(appareil: appareil, noeuds: noeuds, geometrie: geometrie, triangles: nt, echelles: echelles.map { Float($0) }, ponctuelles: ponctuelles, textures: Array(textures[0..<3]), origine: self.origine, pas: self.pas, taille: (n[0], n[1], n[2]))
            }
        }
        // @suitsoleil:fin
    }

    /// Les trois textures de couleur depuis 12 demi-flottants par sonde (a, bx, by, bz en rouge, vert, bleu).
    private func charger(_ d: [UInt16]) {
        let (nx, ny, nz) = taille
        let nb = nx * ny * nz
        for c in 0..<3 {
            var canal = [UInt16](repeating: 0, count: nb * 4)
            for k in 0..<nb { for q in 0..<4 { canal[k * 4 + q] = d[k * 12 + c * 4 + q] } }
            canal.withUnsafeBytes { b in
                textures[c].replace(region: MTLRegionMake3D(0, 0, 0, nx, ny, nz), mipmapLevel: 0, slice: 0, withBytes: b.baseAddress!, bytesPerRow: nx * 8, bytesPerImage: nx * ny * 8)
            }
        }
    }

    /// Les sondes d'une heure : la plus proche des heures cuites, ou le mélange des deux qui l'encadrent.
    func melange(_ h: Double) -> [UInt16] {
        guard heures.count > 1 else { return heures[0] }
        let x = (h.truncatingRemainder(dividingBy: 24) + 24).truncatingRemainder(dividingBy: 24)
        let pas = 24.0 / Double(heures.count)
        let i = Int(x / pas) % heures.count
        let t = Float((x - Double(i) * pas) / pas)
        let a = heures[i], b = heures[(i + 1) % heures.count]
        if t == 0 { return a }
        var r = [UInt16](repeating: 0, count: a.count)
        for k in 0..<a.count { let va = depuisDemi(a[k]); r[k] = versDemi(va + (depuisDemi(b[k]) - va) * t) }
        return r
    }

    func heure(_ h: Double) {
        guard heures.count > 1 else { return }
        if suivi != nil { return } // @suitsoleil
        if let deja = heureChargee, abs(deja - h) < 1.0 / 60.0 { return }
        heureChargee = h
        charger(melange(h))
    }
    // @suitsoleil:debut

    /// Chaque image : la carte refait une tranche de sondes dans le tampon de commandes de l'image, avant le dessin.
    func suivre(_ commandes: MTLCommandBuffer, heure h: Double, dirSoleil: SIMD3<Float>, couleurSoleil: SIMD3<Float>, nuages: Float) {
        suivi?.pas(commandes, heure: h, dirSoleil: dirSoleil, couleurSoleil: couleurSoleil, nuages: nuages) { [unowned self] x in self.melange(x) }
    }
    // @suitsoleil:fin

    /// Les textures et la place de la grille, pour les pixels de la scène.
    func lier(_ enc: MTLRenderCommandEncoder) {
        for k in 0..<4 { enc.setFragmentTexture(textures[k], index: ${UNITES_SONDES[0]} + k) }
        var v = [SIMD4<Float>(origine.x, origine.y, origine.z, pas), SIMD4<Float>(Float(taille.0), Float(taille.1), Float(taille.2), 0)]
        enc.setFragmentBytes(&v, length: 2 * MemoryLayout<SIMD4<Float>>.stride, index: 2)
    }
}
// @suitsoleil:debut
/// « lumiere indirecte qui suit le soleil » (palier R3, R3d) : les noyaux de calcul (écrits une fois, traduits en MSL)
/// refont une tranche de sondes par image dans le tampon de la grille (un fil par rayon, puis un fil par sonde qui en
/// fait la somme), puis la recopient dans les textures 3D, dans le même tampon de commandes que l'image. Le départ, et chaque saut de plus d'une heure, reprennent les heures cuites
/// (choix C2) ; quand l'heure ne change plus et que la grille a fait ses tours, le noyau se tait.
final class SuiviSoleilHumalis {
    private let rayons: MTLComputePipelineState
    private let calcul: MTLComputePipelineState
    private let copie: MTLComputePipelineState
    private let appareil: MTLDevice
    private let noeuds: MTLBuffer
    private let geometrie: MTLBuffer
    private var etat: MTLBuffer
    private let textures: [MTLTexture]
    private let total: Int
    private let triangles: Int
    private let echelles: [Float]
    private let ponctuelles: [SIMD4<Float>]
    private let origine: SIMD3<Float>
    private let pasGrille: Float
    private let taille: (Int, Int, Int)
    private var heure: Double? = nil
    private var debut = 0
    private var restant = 0
    private var image = 0
    private var aRecopier = false
    #if os(macOS)
    private static let budget = (sondes: ${BUDGET_SUIT.ordinateur.sondes}, rayons: ${BUDGET_SUIT.ordinateur.rayons})
    #else
    private static let budget = (sondes: ${BUDGET_SUIT.telephone.sondes}, rayons: ${BUDGET_SUIT.telephone.rayons})
    #endif
    /// Les nombres du tampon de la grille : 12 par sonde, puis la zone de travail du noyau des rayons (3 par rayon).
    private static func nombres(_ total: Int) -> Int { total * 12 + budget.sondes * budget.rayons * 3 }

    init?(appareil: MTLDevice, noeuds: [UInt8], geometrie: [Float], triangles: Int, echelles: [Float], ponctuelles: [SIMD4<Float>], textures: [MTLTexture], origine: SIMD3<Float>, pas: Float, taille: (Int, Int, Int)) {
        do {
            let bibliotheque = try appareil.makeLibrary(source: ${JSON.stringify(mslSuitSoleil())}, options: nil)
            guard let f0 = bibliotheque.makeFunction(name: "rayonsSuitSoleilHumalis"), let f1 = bibliotheque.makeFunction(name: "suitSoleilHumalis"), let f2 = bibliotheque.makeFunction(name: "copieSondesHumalis") else { return nil }
            rayons = try appareil.makeComputePipelineState(function: f0)
            calcul = try appareil.makeComputePipelineState(function: f1)
            copie = try appareil.makeComputePipelineState(function: f2)
        } catch {
            print("Humalis : le noyau de la lumière qui suit le soleil ne se compile pas (\(error)) ; elle suit les heures cuites.")
            return nil
        }
        let total = taille.0 * taille.1 * taille.2
        guard let bn = noeuds.isEmpty ? appareil.makeBuffer(length: 32) : noeuds.withUnsafeBytes({ appareil.makeBuffer(bytes: $0.baseAddress!, length: noeuds.count) }),
              let bg = geometrie.withUnsafeBytes({ appareil.makeBuffer(bytes: $0.baseAddress!, length: max(16, geometrie.count * 4)) }),
              let be = appareil.makeBuffer(length: SuiviSoleilHumalis.nombres(total) * 4) else { return nil }
        self.appareil = appareil
        self.noeuds = bn
        self.geometrie = bg
        self.etat = be
        self.textures = textures
        self.total = total
        self.triangles = triangles
        self.echelles = echelles
        self.ponctuelles = ponctuelles
        self.origine = origine
        self.pasGrille = pas
        self.taille = taille
    }

    private func reglages(debut: Int, nombre: Int, heure: Double, dirSoleil: SIMD3<Float>, couleurSoleil: SIMD3<Float>, nuages: Float) -> [SIMD4<Float>] {
        // Le même rangement que reglagesSuitSoleil (src/cibles/commun/suit-soleil.ts).
        let x = (heure.truncatingRemainder(dividingBy: 24) + 24).truncatingRemainder(dividingBy: 24)
        let i = Int(x) % 24
        let t = Float(x - Double(Int(x)))
        let echelle = echelles[i] + (echelles[(i + 1) % 24] - echelles[i]) * t
        var v = [SIMD4<Float>](repeating: .zero, count: ${REGLAGES_SUIT})
        v[0] = SIMD4(origine.x, origine.y, origine.z, pasGrille)
        v[1] = SIMD4(Float(taille.0), Float(taille.1), Float(taille.2), Float(total))
        v[2] = SIMD4(-dirSoleil.x, -dirSoleil.y, -dirSoleil.z, nuages)
        v[3] = SIMD4(couleurSoleil.x, couleurSoleil.y, couleurSoleil.z, echelle)
        v[4] = SIMD4(Float(debut), Float(nombre), Float(Self.budget.rayons), Float(image % 4096))
        v[5] = SIMD4(${BUDGET_SUIT.garde}, Float(ponctuelles.count / 2), Float(triangles), 0)
        for (k, p) in ponctuelles.enumerated() { v[6 + k] = p }
        return v
    }

    private func lancer(_ enc: MTLComputeCommandEncoder, _ p: MTLComputePipelineState, _ nombre: Int) {
        enc.setComputePipelineState(p)
        enc.dispatchThreadgroups(MTLSize(width: (nombre + ${GROUPE_SUIT - 1}) / ${GROUPE_SUIT}, height: 1, depth: 1), threadsPerThreadgroup: MTLSize(width: ${GROUPE_SUIT}, height: 1, depth: 1))
    }

    func pas(_ commandes: MTLCommandBuffer, heure h: Double, dirSoleil: SIMD3<Float>, couleurSoleil: SIMD3<Float>, nuages: Float, melange: (Double) -> [UInt16]) {
        if heure == nil || abs(h - heure!) > 1 {
            // Les heures cuites dans un tampon neuf (l'ancien reste à l'image en vol), recopiées dans les textures.
            let d = melange(h)
            var f = [Float](repeating: 0, count: Self.nombres(total))
            for k in 0..<min(d.count, total * 12) { f[k] = depuisDemi(d[k]) }
            if let neuf = f.withUnsafeBytes({ appareil.makeBuffer(bytes: $0.baseAddress!, length: f.count * 4) }) { etat = neuf; aRecopier = true }
        }
        if heure == nil || abs(h - heure!) >= 1.0 / 60.0 {
            heure = h
            restant = ${BUDGET_SUIT.tours} * total
        }
        guard (restant > 0 || aRecopier), let enc = commandes.makeComputeCommandEncoder() else { return }
        enc.setBuffer(noeuds, offset: 0, index: 1)
        enc.setBuffer(geometrie, offset: 0, index: 2)
        enc.setBuffer(etat, offset: 0, index: 3)
        for k in 0..<3 { enc.setTexture(textures[k], index: k) }
        if aRecopier {
            var v = reglages(debut: 0, nombre: total, heure: h, dirSoleil: dirSoleil, couleurSoleil: couleurSoleil, nuages: nuages)
            enc.setBytes(&v, length: v.count * 16, index: 0)
            lancer(enc, copie, total)
            aRecopier = false
        }
        if restant > 0 {
            let nombre = min(Self.budget.sondes, total - debut)
            var v = reglages(debut: debut, nombre: nombre, heure: h, dirSoleil: dirSoleil, couleurSoleil: couleurSoleil, nuages: nuages)
            enc.setBytes(&v, length: v.count * 16, index: 0)
            // Un fil par rayon, puis un fil par sonde : l'encodeur (en série) attend la fin de chaque lancement.
            lancer(enc, rayons, nombre * Self.budget.rayons)
            lancer(enc, calcul, nombre)
            lancer(enc, copie, nombre)
            debut = (debut + nombre) % total
            restant -= nombre
            image += 1
        }
        enc.endEncoding()
    }
}
// @suitsoleil:fin
// @indirecte:fin
/// Une scène 3d : garde les proportions écrites et suit la largeur de la page ; dessinée par Metal 60 fois par seconde.
struct Scene3dHumalis: View {
    let id: String
    let largeur: Double
    let hauteur: Double
    let description: String
    var fond: String? = nil
    var ciel = false
    var capturer = false
    var mesurer = false // @mesures
    var realiste: ReglagesRealisteHumalis? = nil // @realiste
    var indirecte: String? = nil // @indirecte
    var suitSoleil = false // @suitsoleil
    var lieux = false // @reflets
    var vent: SIMD3<Float>? = nil // @vent
    var materiaux: () -> [String: Materiau3dJeu] = { [:] }
    /// La physique (niveau 4) : de quoi créer le monde de la scène, et sa gravité.
    var physique: (() -> MondePhysique3d)? = nil
    var gravite: () -> Double = { 9.81 }
    var sequence: Sequence3dHumalis? = nil // @sequence
    let formes: () -> [Forme3dJeu]
    @State private var moteur = Moteur3dHumalis(MTLCreateSystemDefaultDevice())

    var body: some View {
        // Un fond aux proportions écrites donne sa taille à la scène ; la vue Metal (sans taille propre) le couvre.
        Color.clear
            .aspectRatio(largeur / hauteur, contentMode: .fit)
            .overlay {
                if let moteur {
                    VueMetal3d(moteur: moteur, largeur: largeur, hauteur: hauteur, capturer: capturer)
                        .onAppear { regler(moteur) }
                        .onChange(of: description) { regler(moteur) }
                } else {
                    Text(verbatim: description)
                }
            }
        .frame(maxWidth: .infinity)
        .clipped()
        .accessibilityElement()
        .accessibilityLabel(description)
        .accessibilityAddTraits(.isImage)
        .accessibilityIdentifier(id)
        .onDisappear {
            if let moteur {
                Moteur3dHumalis.sonFin?(ObjectIdentifier(moteur))
                Camera3dHumalis.moteurs[ObjectIdentifier(moteur)] = nil
                moteur.monde?.fermer()
                moteur.monde = nil
            }
        }
        .task { if let moteur { regler(moteur) } }
    }

    private func regler(_ m: Moteur3dHumalis) {
        m.formes = formes
        m.materiaux = materiaux
        m.largeur = largeur
        m.hauteur = hauteur
        m.ciel = ciel
        m.idScene = id
        m.mesurer = mesurer // @mesures
        if let realiste { m.activerRealiste(realiste) } // @realiste
        m.suitSoleil = suitSoleil // @suitsoleil
        if let indirecte { m.activerIndirecte(indirecte) } // @indirecte
        if lieux { m.activerLieux() } // @reflets
        m.vent = vent // @vent
        m.fond = fond
        m.gravite = gravite
        if m.sequence == nil { m.sequence = sequence } // @sequence
        if m.monde == nil, let physique { m.monde = physique() }
        Camera3dHumalis.moteurs[ObjectIdentifier(m)] = m
    }
}
`;

/** `Humalis/Dessins3D.swift` : crée chaque dessin 3d écrit à la main par son nom (les classes sont dans Natif/). */
export function dessins3dSwift(dessins: { nom: string; apple?: string; contenus?: { apple?: string } }[] | undefined): string {
  const avec = (dessins ?? []).filter((d) => d.contenus?.apple !== undefined);
  const cas = avec.map((d) => `        case ${JSON.stringify(d.nom)}: return ${d.nom}()`).join('\n');
  return `// Produit par Humalis : les dessins 3d écrits à la main pour Apple.\nimport Foundation\n\n@MainActor enum DessinsHumalis {\n    static func creer(_ nom: String) -> Dessin3dHumalis? {\n        switch nom {\n${cas}${cas ? '\n' : ''}        default: return nil\n        }\n    }\n}\n`;
}
