/**
 * Le rendu réaliste, les reflets à l'écran (avec « rendu realiste », sur ordinateur).
 *
 * Pendant la passe de la scène, les programmes de pixels écrivent deux sorties de plus (seulement dans ces scènes) :
 * - le terme de reflet qu'ils viennent d'ajouter (lieu de reflets ou ciel, multiplié par Fresnel et la brillance,
 *   et par ce que le brouillard en laisse passer), et la rugosité ;
 * - le poids du reflet (la même chose pour une lumière blanche de 1).
 * Puis une passe de la chaîne haute dynamique, avant le lissage, marche le long du rayon réfléchi dans la profondeur (24 pas
 * qui s'allongent, puis 6 de recherche) ; là où elle touche une surface visible, elle remplace le terme de reflet par
 * la couleur trouvée × poids, avec un fondu aux bords de l'image, selon la rugosité et pour les rayons qui reviennent
 * vers la caméra ; là où elle ne trouve rien, le lieu ou le ciel restent. Ainsi une scène qui n'a pas de reflet à
 * trouver garde exactement son image.
 *
 * Les fonctions de calcul sont écrites une fois (sous-ensemble de WGSL) ; la marche, qui lit la profondeur à chaque
 * pas, s'écrit par langue (GLSL ES 3.00, MSL, HLSL) autour d'elles. Les programmes « écran » sont tirés des programmes
 * de pixels haute dynamique par des remplacements vérifiés.
 */
import { remplacerUnique, traduireNuanceur, type LangueNuanceur } from './nuanceurs.js';

export const PAS_ECRAN = 24;
export const RECHERCHE_ECRAN = 6;
/** Au-delà de cette rugosité, plus de reflet à l'écran (le lieu ou le ciel suffisent, flous). */
export const RUGOSITE_MAX_ECRAN = 0.6;

/** Les fonctions communes de la passe. */
export const ECRAN = `
fn fonduBordsEcranHumalis(uv: vec2f) -> f32 {
  let d: vec2f = min(uv, vec2f(1.0, 1.0) - uv);
  return clamp(min(d.x, d.y) / 0.08, 0.0, 1.0);
}

fn fonduRugositeEcranHumalis(rugosite: f32) -> f32 {
  return 1.0 - clamp((rugosite - 0.25) / (${RUGOSITE_MAX_ECRAN.toFixed(2)} - 0.25), 0.0, 1.0);
}

fn fonduDirectionEcranHumalis(r: vec3f) -> f32 {
  return 1.0 - clamp(r.z * 2.0, 0.0, 1.0);
}

fn longueurPasEcranHumalis(i: f32, profondeur: f32) -> f32 {
  return (0.05 + profondeur * 0.02) * pow(1.12, i);
}

fn epaisseurEcranHumalis(profondeur: f32) -> f32 {
  return 0.15 + profondeur * 0.03;
}

fn composerEcranHumalis(c: vec3f, terme: vec3f, poids: vec3f, trouve: vec3f, confiance: f32) -> vec3f {
  return c + (poids * trouve - terme) * confiance;
}
`;

/**
 * Un programme de pixels haute dynamique (base ou matière détaillée, avec ou sans lumière indirecte, avec ou sans lieux de
 * reflets) devenu programme « écran » : il écrit aussi le terme et le poids du reflet.
 */
export function versEcran(source: string, langue: Exclude<LangueNuanceur, 'wgsl'>): string {
  let s = source;
  const L = {
    glsl: { v3: 'vec3', blanc: 'vec3(1.0)', zero: 'vec3(0.0)', si: '  if (uModeEnv > 0) {', fin: '  sortie = vec4(brouillardHumalis(c, distCam,', debut: 'uBrouillard.x', finB: 'uBrouillard.y' },
    msl: { v3: 'float3', blanc: 'float3(1.0f)', zero: 'float3(0.0f)', si: '  if (modeEnv > 0) {', fin: '  return float4(brouillardHumalis(c, distCam,', debut: 'l.brouillard.x', finB: 'l.brouillard.y' },
    hlsl: { v3: 'float3', blanc: 'float3(1.0, 1.0, 1.0)', zero: 'float3(0.0, 0.0, 0.0)', si: '  if (modeEnv > 0) {', fin: '  return float4(brouillardHumalis(c, distCam,', debut: 'uBrouillard.x', finB: 'uBrouillard.y' },
  }[langue];
  // Le terme et le poids du reflet, nuls si la scène n'a ni ciel ni lieu.
  s = remplacerUnique(s, L.si, `  ${L.v3} termeReflet = ${L.zero};\n  ${L.v3} poidsReflet = ${L.zero};\n${L.si}`);
  const appel = 'c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env)';
  const i = s.indexOf(appel);
  if (i < 0 || s.indexOf(appel, i + 1) >= 0) throw new Error(`reflets à l’écran : l’ajout du reflet est introuvable ou répété (${langue})`);
  const j = s.indexOf(';', i);
  const expression = s.slice(i + 'c += '.length, j);
  const poids = expression.replace('rugosite, env)', `rugosite, ${L.blanc})`);
  s = `${s.slice(0, i)}poidsReflet = ${poids};\n    termeReflet = ${expression};\n    c += termeReflet${s.slice(j)}`;
  // La part que laisse passer le brouillard (le reflet est sous le brouillard, comme tout le reste).
  const transmis = `  float transmisEcran = ${L.finB} > ${L.debut} ? 1.0 - clamp((distCam - ${L.debut}) / (${L.finB} - ${L.debut}), 0.0, 1.0) : 1.0;`;
  if (langue === 'glsl') {
    s = remplacerUnique(s, '\nout vec4 sortie;\n', '\nlayout(location = 0) out vec4 sortie;\nlayout(location = 1) out vec4 sortieTerme;\nlayout(location = 2) out vec4 sortiePoids;\n');
    const k = s.indexOf(L.fin);
    if (k < 0) throw new Error('reflets à l’écran : la sortie est introuvable (glsl)');
    const fin = s.indexOf('\n', k);
    s = `${s.slice(0, fin)}\n${transmis}\n  sortieTerme = vec4(termeReflet * transmisEcran, rugosite);\n  sortiePoids = vec4(poidsReflet * transmisEcran, 1.0);${s.slice(fin)}`;
  } else {
    // Metal et Direct3D : la fonction rend une structure de trois couleurs.
    const k = s.indexOf(L.fin);
    if (k < 0) throw new Error(`reflets à l’écran : la sortie est introuvable (${langue})`);
    const fin = s.indexOf(';', k);
    const retour = s.slice(k + '  return '.length, fin);
    s = `${s.slice(0, k)}${transmis}\n  SortieEcranHumalis sortieEcran;\n  sortieEcran.couleur = ${retour};\n  sortieEcran.terme = float4(termeReflet * transmisEcran, rugosite);\n  sortieEcran.poids = float4(poidsReflet * transmisEcran, 1.0);\n  return sortieEcran${s.slice(fin)}`;
    if (langue === 'msl') {
      s = remplacerUnique(s, 'fragment float4 pixelsHumalis(', 'struct SortieEcranHumalis { float4 couleur [[color(0)]]; float4 terme [[color(1)]]; float4 poids [[color(2)]]; };\nfragment SortieEcranHumalis pixelsHumalis(');
    } else {
      const m = /float4 (\w+)\(SortieHumalis e, bool devant : SV_IsFrontFace\) : SV_TARGET \{/.exec(s);
      if (!m) throw new Error('reflets à l’écran : la fonction de pixels est introuvable (hlsl)');
      s = s.replace(m[0], `struct SortieEcranHumalis { float4 couleur : SV_Target0; float4 terme : SV_Target1; float4 poids : SV_Target2; };\nSortieEcranHumalis ${m[1]}(SortieHumalis e, bool devant : SV_IsFrontFace) {`);
    }
  }
  return s;
}

/** Les fonctions communes traduites. */
export const fonctionsEcran = (langue: Exclude<LangueNuanceur, 'wgsl'>): string => traduireNuanceur(ECRAN, langue);

/**
 * La passe GLSL ES 3.00 (WebGL 2, OpenGL ES 3.0) : couleur de la scène, profondeur, terme et poids du reflet ; la
 * position dans l'espace de la vue est relue dans la profondeur (z de −1 à 1), la normale tirée de la profondeur.
 */
export function glslEcran(): string {
  return `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 sortie;
uniform sampler2D uCouleur;
uniform sampler2D uProfondeur;
uniform sampler2D uTerme;
uniform sampler2D uPoids;
uniform mat4 uInvProj;
uniform mat4 uProj;
uniform vec2 uTexel;
${fonctionsEcran('glsl')}
vec3 positionVue(vec2 uv) {
  float d = texture(uProfondeur, uv).r;
  vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
vec3 projeter(vec3 p) {
  vec4 c = uProj * vec4(p, 1.0);
  return vec3(c.xy / c.w * 0.5 + 0.5, c.w);
}
void main() {
  vec4 couleur = texture(uCouleur, vUv);
  vec4 terme = texture(uTerme, vUv);
  vec3 poids = texture(uPoids, vUv).rgb;
  float d = texture(uProfondeur, vUv).r;
  float force = fonduRugositeEcranHumalis(terme.a) * step(0.002, poids.r + poids.g + poids.b);
  if (d >= 1.0 || force <= 0.0) { sortie = couleur; return; }
  vec3 p = positionVue(vUv);
  vec3 dx = positionVue(vUv + vec2(uTexel.x, 0.0)) - positionVue(vUv - vec2(uTexel.x, 0.0));
  vec3 dy = positionVue(vUv + vec2(0.0, uTexel.y)) - positionVue(vUv - vec2(0.0, uTexel.y));
  vec3 n = normalize(cross(dx, dy));
  if (dot(n, p) > 0.0) n = -n;
  vec3 r = normalize(reflect(normalize(p), n));
  float profondeur = -p.z;
  vec3 q = p;
  vec3 avant = p;
  float trouve = 0.0;
  vec2 uvTrouve = vUv;
  for (int i = 0; i < ${PAS_ECRAN}; i++) {
    avant = q;
    q += r * longueurPasEcranHumalis(float(i), profondeur);
    vec3 e = projeter(q);
    if (e.x < 0.0 || e.y < 0.0 || e.x > 1.0 || e.y > 1.0 || q.z > -0.05) break;
    float zScene = positionVue(e.xy).z;
    float ecart = zScene - q.z;
    if (ecart > 0.0 && ecart < epaisseurEcranHumalis(-q.z)) {
      vec3 a = avant;
      vec3 b = q;
      for (int k = 0; k < ${RECHERCHE_ECRAN}; k++) {
        vec3 m = (a + b) * 0.5;
        vec3 em = projeter(m);
        if (positionVue(em.xy).z > m.z) b = m; else a = m;
      }
      uvTrouve = projeter(b).xy;
      trouve = 1.0;
      break;
    }
  }
  if (trouve < 0.5 || texture(uProfondeur, uvTrouve).r >= 1.0) { sortie = couleur; return; }
  float confiance = force * fonduBordsEcranHumalis(uvTrouve) * fonduDirectionEcranHumalis(r);
  sortie = vec4(composerEcranHumalis(couleur.rgb, terme.rgb, poids, texture(uCouleur, uvTrouve).rgb, confiance), couleur.a);
}
`;
}

/**
 * La passe HLSL (Direct3D 11), ajoutée à la source de la chaîne haute dynamique (mêmes registres : rM0 = inverse de la
 * projection, rM1 = projection, rA.xy = texel ; rT0 couleur, rT1 profondeur, rT2 terme, rT3 poids). Les uv de
 * Direct3D descendent : y de l'écran = 0,5 − y/2.
 */
export function hlslEcran(): string {
  return `${fonctionsEcran('hlsl')}
float3 projeterEcranRealiste(float3 p) {
  float4 c = mul(rM1, float4(p, 1.0));
  float2 n = c.xy / c.w;
  return float3(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5, c.w);
}
float4 ecranRealiste(SortieRealiste e) : SV_TARGET {
  float4 couleur = rT0.SampleLevel(rProche, e.uv, 0);
  float4 terme = rT2.SampleLevel(rProche, e.uv, 0);
  float3 poids = rT3.SampleLevel(rProche, e.uv, 0).rgb;
  float d = rT1.SampleLevel(rProche, e.uv, 0).r;
  float force = fonduRugositeEcranHumalis(terme.a) * step(0.002, poids.r + poids.g + poids.b);
  if (d >= 1.0 || force <= 0.0) return couleur;
  float2 texel = rA.xy;
  float3 p = positionVueRealiste(rT1, rM0, e.uv);
  float3 dx = positionVueRealiste(rT1, rM0, e.uv + float2(texel.x, 0.0)) - positionVueRealiste(rT1, rM0, e.uv - float2(texel.x, 0.0));
  float3 dy = positionVueRealiste(rT1, rM0, e.uv + float2(0.0, texel.y)) - positionVueRealiste(rT1, rM0, e.uv - float2(0.0, texel.y));
  float3 n = normalize(cross(dx, dy));
  if (dot(n, p) > 0.0) n = -n;
  float3 r = normalize(reflect(normalize(p), n));
  float profondeur = -p.z;
  float3 q = p;
  float3 avant = p;
  float trouve = 0.0;
  float2 uvTrouve = e.uv;
  [loop] for (int i = 0; i < ${PAS_ECRAN}; i++) {
    avant = q;
    q += r * longueurPasEcranHumalis((float)i, profondeur);
    float3 pe = projeterEcranRealiste(q);
    if (pe.x < 0.0 || pe.y < 0.0 || pe.x > 1.0 || pe.y > 1.0 || q.z > -0.05) break;
    float ecart = positionVueRealiste(rT1, rM0, pe.xy).z - q.z;
    if (ecart > 0.0 && ecart < epaisseurEcranHumalis(-q.z)) {
      float3 a = avant;
      float3 b = q;
      [unroll] for (int k = 0; k < ${RECHERCHE_ECRAN}; k++) {
        float3 m = (a + b) * 0.5;
        if (positionVueRealiste(rT1, rM0, projeterEcranRealiste(m).xy).z > m.z) b = m; else a = m;
      }
      uvTrouve = projeterEcranRealiste(b).xy;
      trouve = 1.0;
      break;
    }
  }
  if (trouve < 0.5 || rT1.SampleLevel(rProche, uvTrouve, 0).r >= 1.0) return couleur;
  float confiance = force * fonduBordsEcranHumalis(uvTrouve) * fonduDirectionEcranHumalis(r);
  return float4(composerEcranHumalis(couleur.rgb, terme.rgb, poids, rT0.SampleLevel(rProche, uvTrouve, 0).rgb, confiance), couleur.a);
}
`;
}

/**
 * La passe MSL (Metal, sur Mac), ajoutée à la source de la chaîne haute dynamique (mêmes conventions : m0 = inverse de la
 * projection, m1 = projection, a.xy = texel ; textures 0 couleur, 1 profondeur, 2 terme, 3 poids ; uv qui descendent).
 */
export function mslEcran(): string {
  return `${fonctionsEcran('msl')}
static float3 projeterEcranRealiste(float4x4 proj, float3 p) {
  float4 c = proj * float4(p, 1.0f);
  float2 n = c.xy / c.w;
  return float3(n.x * 0.5f + 0.5f, 0.5f - n.y * 0.5f, c.w);
}
fragment float4 ecranRealiste(SortieRealiste e [[stage_in]], constant PasseRealiste& r [[buffer(0)]], texture2d<float> couleurScene [[texture(0)]], depth2d<float> prof [[texture(1)]], texture2d<float> termeScene [[texture(2)]], texture2d<float> poidsScene [[texture(3)]]) {
  float4 couleur = couleurScene.sample(procheRealiste, e.uv);
  float4 terme = termeScene.sample(procheRealiste, e.uv);
  float3 poids = poidsScene.sample(procheRealiste, e.uv).rgb;
  float d = prof.sample(procheRealiste, e.uv);
  float force = fonduRugositeEcranHumalis(terme.a) * step(0.002f, poids.r + poids.g + poids.b);
  if (d >= 1.0f || force <= 0.0f) return couleur;
  float2 texel = r.a.xy;
  float3 p = positionVueRealiste(prof, r.m0, e.uv);
  float3 dx = positionVueRealiste(prof, r.m0, e.uv + float2(texel.x, 0.0f)) - positionVueRealiste(prof, r.m0, e.uv - float2(texel.x, 0.0f));
  float3 dy = positionVueRealiste(prof, r.m0, e.uv + float2(0.0f, texel.y)) - positionVueRealiste(prof, r.m0, e.uv - float2(0.0f, texel.y));
  float3 n = normalize(cross(dx, dy));
  if (dot(n, p) > 0.0f) n = -n;
  float3 rr = normalize(reflect(normalize(p), n));
  float profondeur = -p.z;
  float3 q = p;
  float3 avant = p;
  float trouve = 0.0f;
  float2 uvTrouve = e.uv;
  for (int i = 0; i < ${PAS_ECRAN}; i++) {
    avant = q;
    q += rr * longueurPasEcranHumalis(float(i), profondeur);
    float3 pe = projeterEcranRealiste(r.m1, q);
    if (pe.x < 0.0f || pe.y < 0.0f || pe.x > 1.0f || pe.y > 1.0f || q.z > -0.05f) break;
    float ecart = positionVueRealiste(prof, r.m0, pe.xy).z - q.z;
    if (ecart > 0.0f && ecart < epaisseurEcranHumalis(-q.z)) {
      float3 a = avant;
      float3 b = q;
      for (int k = 0; k < ${RECHERCHE_ECRAN}; k++) {
        float3 m = (a + b) * 0.5f;
        if (positionVueRealiste(prof, r.m0, projeterEcranRealiste(r.m1, m).xy).z > m.z) b = m; else a = m;
      }
      uvTrouve = projeterEcranRealiste(r.m1, b).xy;
      trouve = 1.0f;
      break;
    }
  }
  if (trouve < 0.5f || prof.sample(procheRealiste, uvTrouve) >= 1.0f) return couleur;
  float confiance = force * fonduBordsEcranHumalis(uvTrouve) * fonduDirectionEcranHumalis(rr);
  return float4(composerEcranHumalis(couleur.rgb, terme.rgb, poids, couleurScene.sample(procheRealiste, uvTrouve).rgb, confiance), couleur.a);
}
`;
}
