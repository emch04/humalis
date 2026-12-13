/**
 * Le rendu réaliste : les reflets d'un lieu, « reflets a 0, 2, 0 dans 20 par 6 par 20 metres ».
 *
 * Une carte cube est capturée pour le lieu (la scène dessinée six fois depuis son centre) ; le reflet d'un pixel dans
 * la boîte est corrigé selon la boîte : le rayon réfléchi est prolongé jusqu'à la paroi, puis la carte est lue dans la
 * direction centre → point touché. Sur le dernier dixième de la boîte, le reflet du lieu se fond dans celui du ciel.
 * Écrit une fois ici, dans le sous-ensemble de WGSL, puis traduit.
 */
import { remplacerUnique, traduireNuanceur, type LangueNuanceur } from './nuanceurs.js';

export const REFLETS = `
fn directionBoiteHumalis(p: vec3f, r: vec3f, centre: vec3f, demi: vec3f) -> vec3f {
  let mini: vec3f = centre - demi;
  let maxi: vec3f = centre + demi;
  let inv: vec3f = vec3f(1.0, 1.0, 1.0) / r;
  let a: vec3f = (maxi - p) * inv;
  let b: vec3f = (mini - p) * inv;
  let loin: vec3f = max(a, b);
  let t: f32 = min(min(loin.x, loin.y), loin.z);
  let touche: vec3f = p + r * t;
  return normalize(touche - centre);
}

fn poidsBoiteHumalis(p: vec3f, centre: vec3f, demi: vec3f) -> f32 {
  let q: vec3f = abs(p - centre) / max(demi, vec3f(0.0001, 0.0001, 0.0001));
  let m: f32 = max(q.x, max(q.y, q.z));
  return clamp((1.0 - m) / 0.1, 0.0, 1.0);
}
`;

// ─── Les programmes « reflets » : le reflet du ciel remplacé, dans un lieu, par celui de sa carte cube ───


/** Les unités des deux lieux lus par pixel (web et Android : 10 et 15 ; Metal : texture(10) et (15) ; Direct3D : t10 et t15). */
export const UNITES_LIEUX = [10, 15] as const;

/**
 * Les deux lieux les plus proches de la caméra (le plus petit d'abord : il passe devant). Par lieu : centre (xyz) et
 * nombre de niveaux de la carte (w ; 0 : pas de lieu), demi-taille (xyz) et capture finie (w = 1 : la carte est
 * dans les couleurs de l'écran, à rendre linéaire ; 0 : en haute dynamique).
 */
const AIDE_LIEUX: Record<'glsl' | 'msl' | 'hlsl', string> = {
  glsl: `uniform samplerCube uLieu0;
uniform samplerCube uLieu1;
uniform vec4 uLieuCentre[2];
uniform vec4 uLieuDemi[2];
vec3 decoderLieu(vec3 c, float fini) {
  if (fini < 0.5) return c;
  vec3 l = pow(clamp(c, 0.0, 0.999), vec3(2.2));
  return l / (vec3(1.0) - l);
}
vec3 refletsLieuxHumalis(vec3 env, vec3 p, vec3 r, float rugosite) {
  vec3 e = env;
  if (uLieuCentre[1].w > 0.0) {
    vec3 d = directionBoiteHumalis(p, r, uLieuCentre[1].xyz, uLieuDemi[1].xyz);
    e = mix(e, decoderLieu(textureLod(uLieu1, d, rugosite * uLieuCentre[1].w).rgb, uLieuDemi[1].w), poidsBoiteHumalis(p, uLieuCentre[1].xyz, uLieuDemi[1].xyz));
  }
  if (uLieuCentre[0].w > 0.0) {
    vec3 d = directionBoiteHumalis(p, r, uLieuCentre[0].xyz, uLieuDemi[0].xyz);
    e = mix(e, decoderLieu(textureLod(uLieu0, d, rugosite * uLieuCentre[0].w).rgb, uLieuDemi[0].w), poidsBoiteHumalis(p, uLieuCentre[0].xyz, uLieuDemi[0].xyz));
  }
  return e;
}
`,
  msl: `static float3 decoderLieu(float3 c, float fini) {
  if (fini < 0.5f) return c;
  float3 l = pow(clamp(c, 0.0f, 0.999f), float3(2.2f));
  return l / (float3(1.0f) - l);
}
static float3 refletsLieuxHumalis(float3 env, float3 p, float3 r, float rugosite, constant float4* lieux, texturecube<float> lieu0, texturecube<float> lieu1, sampler s) {
  float3 e = env;
  if (lieux[2].w > 0.0f) {
    float3 d = directionBoiteHumalis(p, r, lieux[2].xyz, lieux[3].xyz);
    e = mix(e, decoderLieu(lieu1.sample(s, d, level(rugosite * lieux[2].w)).rgb, lieux[3].w), poidsBoiteHumalis(p, lieux[2].xyz, lieux[3].xyz));
  }
  if (lieux[0].w > 0.0f) {
    float3 d = directionBoiteHumalis(p, r, lieux[0].xyz, lieux[1].xyz);
    e = mix(e, decoderLieu(lieu0.sample(s, d, level(rugosite * lieux[0].w)).rgb, lieux[1].w), poidsBoiteHumalis(p, lieux[0].xyz, lieux[1].xyz));
  }
  return e;
}
`,
  hlsl: `TextureCube uLieu0 : register(t${UNITES_LIEUX[0]});
TextureCube uLieu1 : register(t${UNITES_LIEUX[1]});
cbuffer LieuxHumalis : register(b8) { float4 uLieuCentre0; float4 uLieuDemi0; float4 uLieuCentre1; float4 uLieuDemi1; };
float3 decoderLieu(float3 c, float fini) {
  if (fini < 0.5) return c;
  float3 l = pow(clamp(c, 0.0, 0.999), float3(2.2, 2.2, 2.2));
  return l / (float3(1.0, 1.0, 1.0) - l);
}
float3 refletsLieuxHumalis(float3 env, float3 p, float3 r, float rugosite) {
  float3 e = env;
  if (uLieuCentre1.w > 0.0) {
    float3 d = directionBoiteHumalis(p, r, uLieuCentre1.xyz, uLieuDemi1.xyz);
    e = lerp(e, decoderLieu(uLieu1.SampleLevel(uEchantillon, d, rugosite * uLieuCentre1.w).rgb, uLieuDemi1.w), poidsBoiteHumalis(p, uLieuCentre1.xyz, uLieuDemi1.xyz));
  }
  if (uLieuCentre0.w > 0.0) {
    float3 d = directionBoiteHumalis(p, r, uLieuCentre0.xyz, uLieuDemi0.xyz);
    e = lerp(e, decoderLieu(uLieu0.SampleLevel(uEchantillon, d, rugosite * uLieuCentre0.w).rgb, uLieuDemi0.w), poidsBoiteHumalis(p, uLieuCentre0.xyz, uLieuDemi0.xyz));
  }
  return e;
}
`,
};

/** Un programme de pixels (base, matière détaillée, haute dynamique, lumière indirecte) devenu programme « reflets ». */
export function versReflets(source: string, langue: Exclude<LangueNuanceur, 'wgsl'>): string {
  const fonctions = traduireNuanceur(REFLETS, langue);
  let s = source;
  if (langue === 'glsl') {
    s = remplacerUnique(s, '\nout vec4 sortie;\n', `\nout vec4 sortie;\n${fonctions}${AIDE_LIEUX.glsl}`);
    s = remplacerUnique(s, ': cielPhysiqueHumalis(refDir, uSoleilCiel, uNuagesCiel) * 0.45;', ': cielPhysiqueHumalis(refDir, uSoleilCiel, uNuagesCiel) * 0.45;\n    env = refletsLieuxHumalis(env, vPosition, refDir, rugosite);');
  } else if (langue === 'msl') {
    s = remplacerUnique(s, 'static float calculerOmbreMsl(', `${fonctions}\n${AIDE_LIEUX.msl}static float calculerOmbreMsl(`);
    s = remplacerUnique(s, '  sampler sOmbre [[sampler(1)]]', `  sampler sOmbre [[sampler(1)]],\n  texturecube<float> lieu0 [[texture(${UNITES_LIEUX[0]})]],\n  texturecube<float> lieu1 [[texture(${UNITES_LIEUX[1]})]],\n  constant float4* lieux [[buffer(3)]]`);
    s = remplacerUnique(s, ': cielPhysiqueHumalis(refDir, l.soleilCiel.xyz, l.brouillard.w) * 0.45f;', ': cielPhysiqueHumalis(refDir, l.soleilCiel.xyz, l.brouillard.w) * 0.45f;\n    env = refletsLieuxHumalis(env, e.monde, refDir, rugosite, lieux, lieu0, lieu1, s);');
  } else {
    s = remplacerUnique(s, 'SamplerComparisonState uEchantillonOmbre : register(s1);\n', `SamplerComparisonState uEchantillonOmbre : register(s1);\n${fonctions}${AIDE_LIEUX.hlsl}`);
    s = remplacerUnique(s, ': cielPhysiqueHumalis(refDir, uSoleilCiel.xyz, uBrouillard.w) * 0.45;', ': cielPhysiqueHumalis(refDir, uSoleilCiel.xyz, uBrouillard.w) * 0.45;\n    env = refletsLieuxHumalis(env, e.monde, refDir, rugosite);');
  }
  return s;
}
