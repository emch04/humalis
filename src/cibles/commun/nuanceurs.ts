/**
 * Les programmes de dessin de la 3D (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3, approche A) : le calcul
 * de la lumière est écrit une seule fois, ici, et traduit dans la langue de chaque carte graphique : GLSL ES 3.00
 * (WebGL 2 sur le web, OpenGL ES 3.0 sur Android), MSL (Metal sur Apple), HLSL (Direct3D 11 sur Windows) et WGSL
 * (WebGPU). Le même calcul donne la
 * même image partout ; seule l'entrée et la sortie de chaque programme (les « portes ») s'écrivent par langue.
 *
 * La source s'écrit dans un sous-ensemble de WGSL, toujours typé : `fn nom(a: f32, b: vec3f) -> vec3f { … }`,
 * `let x: f32 = …;`, `vec3f(…)`, et les fonctions communes aux trois langues (dot, normalize, max, min, clamp, mix,
 * pow, length, sqrt). La traduction est textuelle : elle change les types, les déclarations et les signatures.
 */

export type LangueNuanceur = 'wgsl' | 'glsl' | 'msl' | 'hlsl';

const TYPES: Record<LangueNuanceur, Record<string, string>> = {
  wgsl: {},
  glsl: { f32: 'float', i32: 'int', vec2f: 'vec2', vec3f: 'vec3', vec4f: 'vec4', mat3x3f: 'mat3', mat4x4f: 'mat4' },
  msl: { f32: 'float', i32: 'int', vec2f: 'float2', vec3f: 'float3', vec4f: 'float4', mat3x3f: 'float3x3', mat4x4f: 'float4x4' },
  hlsl: { f32: 'float', i32: 'int', vec2f: 'float2', vec3f: 'float3', vec4f: 'float4', mat3x3f: 'float3x3', mat4x4f: 'float4x4' },
};

/** Traduit une source écrite dans le sous-ensemble de WGSL dans la langue demandée. */
export function traduireNuanceur(source: string, langue: LangueNuanceur): string {
  if (langue === 'wgsl') return source;
  const types = TYPES[langue];
  const type = (t: string) => types[t.trim()] ?? t.trim();
  return source
    // « fn nom(a: f32, b: vec3f) -> vec3f { » devient « vec3 nom(float a, vec3 b) { ».
    .replace(/fn\s+(\w+)\s*\(([^)]*)\)\s*->\s*(\w+)\s*\{/g, (_, nom: string, params: string, retour: string) => {
      const liste = params.split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
        const [n, t] = p.split(':').map((x) => x.trim());
        return `${type(t!)} ${n}`;
      });
      return `${type(retour)} ${nom}(${liste.join(', ')}) {`;
    })
    // « let x: f32 = » et « var x: f32 = » deviennent « float x = ».
    .replace(/\b(?:let|var)\s+(\w+)\s*:\s*(\w+)\s*=/g, (_, nom: string, t: string) => `${type(t)} ${nom} =`)
    // Les constructeurs et les types restants.
    .replace(/\b(vec[234]f|mat[34]x[34]f|f32|i32)\b/g, (t) => type(t))
    // Metal : les nombres à virgule en précision simple (« 0.5f »), sans quoi ils seraient des doubles.
    .replace(/(?<![\w.])(\d+\.\d+)(?![\w.])/g, (n) => (langue === 'msl' ? `${n}f` : n))
    // HLSL (Direct3D) : « mix » s'appelle « lerp ».
    .replace(/\bmix\(/g, (m) => (langue === 'hlsl' ? 'lerp(' : m));
}

/**
 * La lumière d'une surface (modèle métal et rugosité, celui du glTF) : GGX pour les reflets, Smith pour l'ombrage
 * des micro-facettes, Schlick pour Fresnel. `l` va de la surface vers la lumière ; `couleur` est la lumière reçue.
 */
export const ECLAIRAGE = `
fn ggxHumalis(nh: f32, a: f32) -> f32 {
  let a2: f32 = a * a;
  let d: f32 = nh * nh * (a2 - 1.0) + 1.0;
  return a2 / (3.14159265 * d * d);
}

fn smithHumalis(nv: f32, nl: f32, rugosite: f32) -> f32 {
  let k: f32 = (rugosite + 1.0) * (rugosite + 1.0) / 8.0;
  return (nv / (nv * (1.0 - k) + k)) * (nl / (nl * (1.0 - k) + k));
}

fn fresnelHumalis(vh: f32, f0: vec3f) -> vec3f {
  let m: f32 = clamp(1.0 - vh, 0.0, 1.0);
  let m2: f32 = m * m;
  return f0 + (vec3f(1.0, 1.0, 1.0) - f0) * (m2 * m2 * m);
}

fn lumiereHumalis(n: vec3f, v: vec3f, l: vec3f, couleur: vec3f, base: vec3f, metal: f32, rugosite: f32) -> vec3f {
  let vl: vec3f = v + l;
  let hl: f32 = length(vl);
  let h: vec3f = vl / max(hl, 0.0001);
  let nl: f32 = max(dot(n, l), 0.0);
  let nv: f32 = max(dot(n, v), 0.0001);
  let nh: f32 = max(dot(n, h), 0.0);
  let vh: f32 = clamp(dot(v, h), 0.0, 1.0);
  let r: f32 = max(rugosite, 0.04);
  let f0: vec3f = mix(vec3f(0.04, 0.04, 0.04), base, vec3f(metal, metal, metal));
  let f: vec3f = fresnelHumalis(vh, f0);
  let speculaire: vec3f = f * (ggxHumalis(nh, r * r) * smithHumalis(nv, nl, r) / max(4.0 * nv * nl, 0.0001));
  let diffuse: vec3f = (vec3f(1.0, 1.0, 1.0) - f) * ((1.0 - metal) / 3.14159265) * base;
  return (diffuse + speculaire) * couleur * nl;
}

fn attenuationHumalis(distance: f32, portee: f32) -> f32 {
  let r: f32 = distance / max(portee, 0.0001);
  let r2: f32 = r * r;
  let q: f32 = clamp(1.0 - r2 * r2, 0.0, 1.0);
  return q * q / (distance * distance + 1.0);
}

fn finirHumalis(c: vec3f) -> vec3f {
  let positif: vec3f = max(c, vec3f(0.0, 0.0, 0.0));
  let t: vec3f = positif / (positif + vec3f(1.0, 1.0, 1.0));
  return pow(t, vec3f(0.4545454, 0.4545454, 0.4545454));
}
`;

/** Le nombre de lumières ponctuelles d'une scène 3d (le soleil et la lumière ambiante en plus). */
export const LUMIERES_MAX = 8;

/** Les portes GLSL ES 3.00 (WebGL 2, OpenGL ES 3.0) : le programme des formes, puis celui du ciel. */
export const GLSL_SOMMETS = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormale;
layout(location = 2) in vec2 aUv;
uniform mat4 uModele;
uniform mat4 uVueProjection;
uniform mat3 uNormales;
out vec3 vPosition;
out vec3 vNormale;
out vec2 vUv;
void main() {
  vec4 p = uModele * vec4(aPosition, 1.0);
  vPosition = p.xyz;
  vNormale = uNormales * aNormale;
  vUv = aUv;
  gl_Position = uVueProjection * p;
}
`;

export const GLSL_PIXELS = `#version 300 es
precision highp float;
in vec3 vPosition;
in vec3 vNormale;
in vec2 vUv;
uniform vec3 uCamera;
uniform vec4 uCouleur;
uniform float uMetal;
uniform float uRugosite;
uniform sampler2D uTexture;
uniform vec3 uSoleilDirection;
uniform vec3 uSoleil;
uniform vec3 uAmbiante;
uniform int uNombreLumieres;
uniform vec4 uLumieres[${LUMIERES_MAX}];
uniform vec3 uCouleursLumieres[${LUMIERES_MAX}];
out vec4 sortie;
${traduireNuanceur(ECLAIRAGE, 'glsl')}
void main() {
  vec4 t = texture(uTexture, vUv);
  vec3 base = uCouleur.rgb * pow(t.rgb, vec3(2.2));
  vec3 n = normalize(vNormale);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(uCamera - vPosition);
  vec3 c = uAmbiante * base;
  c += lumiereHumalis(n, v, -uSoleilDirection, uSoleil, base, uMetal, uRugosite);
  for (int i = 0; i < ${LUMIERES_MAX}; i++) {
    if (i >= uNombreLumieres) break;
    vec3 d = uLumieres[i].xyz - vPosition;
    float distance = max(length(d), 0.0001);
    c += lumiereHumalis(n, v, d / distance, uCouleursLumieres[i] * attenuationHumalis(distance, uLumieres[i].w), base, uMetal, uRugosite);
  }
  sortie = vec4(finirHumalis(c), 1.0);
}
`;

/** Le ciel : un dégradé du zénith à l'horizon, sur tout l'écran, derrière les formes. */
export const GLSL_CIEL_SOMMETS = `#version 300 es
out vec2 vEcran;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vEcran = p;
  gl_Position = vec4(p * 2.0 - 1.0, 1.0, 1.0);
}
`;

export const GLSL_CIEL_PIXELS = `#version 300 es
precision highp float;
in vec2 vEcran;
uniform vec3 uHaut;
uniform vec3 uBas;
out vec4 sortie;
void main() {
  sortie = vec4(mix(uBas, uHaut, clamp(vEcran.y * 1.2 - 0.1, 0.0, 1.0)), 1.0);
}
`;

/** Les couleurs du ciel (« fond "ciel" ») : le zénith, puis l'horizon, déjà prêtes pour l'écran. */
export const CIEL = { haut: [0.29, 0.56, 0.85], bas: [0.81, 0.91, 1.0] } as const;
