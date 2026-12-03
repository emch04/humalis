/**
 * Les programmes de dessin de la 3D (niveaux 3 et 5A des jeux) : le calcul de la lumière, des ombres, du ciel
 * physique, des reflets et du brouillard est écrit une seule fois, ici, et traduit dans la langue de chaque carte
 * graphique : GLSL ES 3.00 (WebGL 2 sur le web, OpenGL ES 3.0 sur Android), MSL (Metal sur Apple), HLSL
 * (Direct3D 11 sur Windows) et WGSL (WebGPU). Le même calcul donne la même image partout ; seule l'entrée et la
 * sortie de chaque programme (les « portes ») s'écrivent par langue.
 *
 * La source s'écrit dans un sous-ensemble de WGSL, toujours typé : `fn nom(p: f32, q: vec3f) -> vec3f { … }`,
 * `let x: f32 = …;`, `vec3f(…)`, et les fonctions communes aux quatre langues (dot, normalize, max, min, clamp,
 * mix, pow, length, sqrt, sin, cos, floor, fract, abs, reflect). La traduction est textuelle : elle change les
 * types, les déclarations et les signatures.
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
  const avecMul = source.replace(/\bmulMat4\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)/g, (_, mat: string, vec: string) =>
    langue === 'hlsl' ? `mul(${mat}, ${vec})` : `(${mat} * ${vec})`,
  );
  if (langue === 'wgsl') return avecMul;
  const types = TYPES[langue];
  const type = (t: string) => types[t.trim()] ?? t.trim();
  return avecMul
    // « fn nom(p: f32, q: vec3f) -> vec3f { » devient « vec3 nom(float p, vec3 q) { ».
    .replace(/fn\s+(\w+)\s*\(([^)]*)\)\s*->\s*(\w+)\s*\{/g, (_, nom: string, params: string, retour: string) => {
      const liste = params.split(',').map((p) => p.trim()).filter(Boolean).map((p) => {
        const [n, t] = p.split(':').map((x) => x.trim());
        return `${type(t!)} ${n}`;
      });
      return `${type(retour)} ${nom}(${liste.join(', ')}) {`;
    })
    // « let x: f32 = » et « var x: f32 = » deviennent « float x = ».
    .replace(/\b(?:let|var)\s+(\w+)\s*:\s*(\w+)\s*=/g, (_, nom: string, t: string) => `${type(t)} ${nom} =`)
    // Un tableau local, « var pile: array<i32, 32>; », devient « int pile[32]; ».
    .replace(/\bvar\s+(\w+)\s*:\s*array<\s*(\w+)\s*,\s*(\d+)\s*>\s*;/g, (_, nom: string, t: string, n: string) => `${type(t)} ${nom}[${n}];`)
    // « loop { … } » (sortie par « break ») devient « while (true) { … } ».
    .replace(/\bloop\s*\{/g, 'while (true) {')
    // Les constructeurs et les types restants.
    .replace(/\b(vec[234]f|mat[34]x[34]f|f32|i32)\b/g, (t) => type(t))
    // Metal : les nombres à virgule en précision simple (« 0.5f »), sans quoi ils seraient des doubles.
    .replace(/(?<![\w.])(\d+\.\d+)(?![\w.])/g, (n) => (langue === 'msl' ? `${n}f` : n))
    // HLSL (Direct3D) : « mix » s'appelle « lerp », « fract » s'appelle « frac ».
    .replace(/\bmix\(/g, (m) => (langue === 'hlsl' ? 'lerp(' : m))
    .replace(/\bfract\(/g, (m) => (langue === 'hlsl' ? 'frac(' : m));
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

/**
 * L'atmosphère 3D (niveau 5A, phrases 42 à 44) : biais des ombres, brouillard linéaire (avant correction gamma),
 * décodage RGBM des ciels .hciel, reflets environnementaux et ciel physique avec nuages procéduraux.
 */
export const ATMOSPHERE = `
fn biaisOmbreHumalis(normale: vec3f, versLumiere: vec3f, echelle: f32) -> f32 {
  let nl: f32 = clamp(dot(normale, versLumiere), 0.0, 1.0);
  return max(0.0007 * echelle, 0.0028 * (1.0 - nl) * echelle);
}

fn brouillardHumalis(couleur: vec3f, distance: f32, debut: f32, fin: f32, teinte: vec3f) -> vec3f {
  if (fin <= debut) {
    return couleur;
  }
  let facteur: f32 = clamp((distance - debut) / (fin - debut), 0.0, 1.0);
  return mix(couleur, teinte, vec3f(facteur, facteur, facteur));
}

fn finirAtmosphereHumalis(c: vec3f, distance: f32, debut: f32, fin: f32, teinte: vec3f) -> vec3f {
  let t: vec3f = c / (c + vec3f(1.0, 1.0, 1.0));
  let b: vec3f = brouillardHumalis(t, distance, debut, fin, teinte);
  return pow(max(b, vec3f(0.0, 0.0, 0.0)), vec3f(0.4545454, 0.4545454, 0.4545454));
}

fn decoderRgbmHumalis(echantillon: vec4f) -> vec3f {
  return echantillon.rgb * (echantillon.a * 16.0);
}

fn refletEnvironnementHumalis(normale: vec3f, vue: vec3f, base: vec3f, metal: f32, rugosite: f32, env: vec3f) -> vec3f {
  let nv: f32 = max(dot(normale, vue), 0.0001);
  let f0: vec3f = mix(vec3f(0.04, 0.04, 0.04), base, vec3f(metal, metal, metal));
  let invR: f32 = 1.0 - rugosite;
  let f: vec3f = f0 + (max(vec3f(invR, invR, invR), f0) - f0) * pow(1.0 - nv, 5.0);
  return env * f * (1.0 - rugosite * 0.6);
}

fn hachageCielHumalis(coord: vec2f) -> f32 {
  let valeur: f32 = sin(dot(coord, vec2f(127.1, 311.7))) * 43758.5453;
  return fract(valeur);
}

fn bruitCielHumalis(coord: vec2f) -> f32 {
  let entier: vec2f = floor(coord);
  let reste: vec2f = fract(coord);
  let lisse: vec2f = reste * reste * (vec2f(3.0, 3.0) - reste * 2.0);
  let c00: f32 = hachageCielHumalis(entier);
  let c10: f32 = hachageCielHumalis(entier + vec2f(1.0, 0.0));
  let c01: f32 = hachageCielHumalis(entier + vec2f(0.0, 1.0));
  let c11: f32 = hachageCielHumalis(entier + vec2f(1.0, 1.0));
  return mix(mix(c00, c10, lisse.x), mix(c01, c11, lisse.x), lisse.y);
}

fn nuagesHumalis(coord: vec2f) -> f32 {
  let n1: f32 = bruitCielHumalis(coord);
  let n2: f32 = bruitCielHumalis(coord * 2.07 + vec2f(11.3, 5.7));
  let n3: f32 = bruitCielHumalis(coord * 4.21 + vec2f(23.1, 17.9));
  return n1 * 0.56 + n2 * 0.29 + n3 * 0.15;
}

fn horizonCielPhysiqueHumalis(soleilHauteur: f32) -> vec3f {
  let jour: f32 = clamp((soleilHauteur + 0.05) / 0.35, 0.0, 1.0);
  let soir: f32 = clamp(1.0 - abs(soleilHauteur - 0.04) / 0.26, 0.0, 1.0);
  let nuit: vec3f = vec3f(0.02, 0.035, 0.075);
  let midi: vec3f = vec3f(0.76, 0.92, 1.12);
  let crepuscule: vec3f = vec3f(1.45, 0.58, 0.22);
  let base: vec3f = mix(nuit, midi, vec3f(jour, jour, jour));
  return mix(base, crepuscule, vec3f(soir * 0.78, soir * 0.78, soir * 0.78));
}

fn cielPhysiqueHumalis(dir: vec3f, soleilDir: vec3f, nuages: f32) -> vec3f {
  let d: vec3f = normalize(dir);
  let s: vec3f = normalize(soleilDir);
  let hauteur: f32 = clamp(d.y, 0.0, 1.0);
  let jour: f32 = clamp((s.y + 0.05) / 0.35, 0.0, 1.0);
  let soir: f32 = clamp(1.0 - abs(s.y - 0.04) / 0.26, 0.0, 1.0);
  let zenithNuit: vec3f = vec3f(0.006, 0.012, 0.035);
  let zenithJour: vec3f = vec3f(0.11, 0.32, 0.82);
  let zenithSoir: vec3f = vec3f(0.16, 0.19, 0.42);
  let zenith: vec3f = mix(mix(zenithNuit, zenithJour, vec3f(jour, jour, jour)), zenithSoir, vec3f(soir * 0.65, soir * 0.65, soir * 0.65));
  let horizon: vec3f = horizonCielPhysiqueHumalis(s.y);
  let courbe: f32 = pow(1.0 - hauteur, 2.4);
  let ciel: vec3f = mix(zenith, horizon, vec3f(courbe, courbe, courbe));

  let cosTheta: f32 = max(dot(d, s), 0.0);
  let halo: f32 = pow(cosTheta, 8.0) * (0.25 + 0.65 * soir) * clamp(s.y * 4.0 + 0.4, 0.0, 1.0);
  let disque: f32 = pow(cosTheta, 420.0) * 6.0 * clamp(s.y * 8.0 + 0.2, 0.0, 1.0);
  let teinteSoleil: vec3f = mix(vec3f(1.0, 0.48, 0.16), vec3f(1.0, 0.96, 0.88), vec3f(jour, jour, jour));
  let avecSoleil: vec3f = ciel + teinteSoleil * (halo + disque);

  let sousHorizon: vec3f = horizon * vec3f(0.28, 0.26, 0.24);
  let facteurSol: f32 = clamp(-d.y * 6.0, 0.0, 1.0);
  var resultat: vec3f = mix(avecSoleil, sousHorizon, vec3f(facteurSol, facteurSol, facteurSol));

  if (nuages > 0.001 && d.y > 0.01) {
    let planUv: vec2f = vec2f(d.x, d.z) / (d.y + 0.18) * 1.15;
    let densiteBrute: f32 = nuagesHumalis(planUv);
    let seuil: f32 = 1.0 - clamp(nuages, 0.0, 1.0) * 0.78;
    let masque: f32 = clamp((densiteBrute - seuil) / max(0.32, 1.0 - seuil), 0.0, 1.0);
    let fonduHorizon: f32 = clamp(d.y * 4.5, 0.0, 1.0);
    let poids: f32 = masque * fonduHorizon * clamp(nuages * 1.25, 0.0, 1.0);
    let eclatNuage: vec3f = mix(horizon * 0.45, teinteSoleil * 1.15 + horizon * 0.35, vec3f(jour * 0.75 + soir * 0.25, jour * 0.75 + soir * 0.25, jour * 0.75 + soir * 0.25));
    let nuanceNuage: vec3f = eclatNuage * (0.65 + 0.35 * (1.0 - masque));
    resultat = mix(resultat, nuanceNuage, vec3f(poids, poids, poids));
  }
  return resultat;
}
`;

/** Le nombre de lumières ponctuelles d'une scène 3d (le soleil et la lumière ambiante en plus). */
export const LUMIERES_MAX = 8;

/**
 * Nombre maximal d'os par peau sur la carte graphique (niveau 5B, phrase 49) :
 * 128 × mat4 (64 octets en std140) = 8 192 octets = 8 Ko, soit la moitié du minimum garanti
 * de 16 Ko (`GL_MAX_UNIFORM_BLOCK_SIZE`) en OpenGL ES 3.0 et WebGL 2.
 */
export const OS_MAX = 128;

/**
 * Déformation des sommets par les os sur la carte graphique (niveau 5B, phrase 49) : écrit UNE fois ici,
 * traduit en GLSL ES 3.00 (WebGL 2 / OpenGL ES 3.0), MSL (Metal), HLSL (Direct3D 11) et WGSL.
 */
export const PEAU = `
fn appliquerMat4Humalis(m: mat4x4f, v: vec4f) -> vec4f {
  return mulMat4(m, v);
}

fn matricePeauHumalis(m0: mat4x4f, m1: mat4x4f, m2: mat4x4f, m3: mat4x4f, poids: vec4f) -> mat4x4f {
  let somme: f32 = poids.x + poids.y + poids.z + poids.w;
  if (somme < 0.0001) {
    return mat4x4f(
      vec4f(1.0, 0.0, 0.0, 0.0),
      vec4f(0.0, 1.0, 0.0, 0.0),
      vec4f(0.0, 0.0, 1.0, 0.0),
      vec4f(0.0, 0.0, 0.0, 1.0)
    );
  }
  let w: vec4f = poids / somme;
  return m0 * w.x + m1 * w.y + m2 * w.z + m3 * w.w;
}

fn deformerPositionHumalis(mPeau: mat4x4f, position: vec3f) -> vec3f {
  let p: vec4f = appliquerMat4Humalis(mPeau, vec4f(position, 1.0));
  return p.xyz;
}

fn deformerNormaleHumalis(mPeau: mat4x4f, normale: vec3f) -> vec3f {
  let n: vec4f = appliquerMat4Humalis(mPeau, vec4f(normale, 0.0));
  let l: f32 = length(n.xyz);
  return n.xyz / max(l, 0.0001);
}
`;

/**
 * Transformation des sommets et normales par matrice d'instance (niveau 5D, phrase 46) : écrit UNE fois ici,
 * traduit en GLSL ES 3.00 (WebGL 2 / OpenGL ES 3.0), MSL (Metal), HLSL (Direct3D 11) et WGSL.
 * Les quatre colonnes de la matrice d'instance sont passées explicitement pour éviter toute divergence
 * ligne/colonne entre GLSL/MSL et HLSL.
 */
export const INSTANCIATION = `
fn appliquerColonnesHumalis(c0: vec4f, c1: vec4f, c2: vec4f, c3: vec4f, v: vec4f) -> vec4f {
  return c0 * v.x + c1 * v.y + c2 * v.z + c3 * v.w;
}

fn normaleColonnesHumalis(c0: vec3f, c1: vec3f, c2: vec3f, normale: vec3f) -> vec3f {
  let cof0: vec3f = cross(c1, c2);
  let cof1: vec3f = cross(c2, c0);
  let cof2: vec3f = cross(c0, c1);
  let det: f32 = dot(c0, cof0);
  var signe: f32 = 1.0;
  if (det < 0.0) {
    signe = -1.0;
  }
  let n: vec3f = (cof0 * normale.x + cof1 * normale.y + cof2 * normale.z) * signe;
  let l: f32 = length(n);
  return n / max(l, 0.0001);
}
`;

/**
 * Matériaux riches et terrain (niveau 5C, phrases 45 et 47) :
 * - relief (normales en espace tangent par repère cotangent issu des dérivées d'écran, sans changer les sommets) ;
 * - mélange de pente au-delà de 35° (cos(35°) = 0.819152, transition douce jusqu'à 45° où cos(45°) = 0.707107).
 * Écrit UNE seule fois ici puis traduit en GLSL ES 3.00, MSL, HLSL et WGSL.
 */
export const MATERIAU_RICHE = `
fn appliquerReliefHumalis(n: vec3f, dp1: vec3f, dp2: vec3f, duv1: vec2f, duv2: vec2f, carteN: vec3f, actif: f32) -> vec3f {
  if (actif < 0.5) {
    return n;
  }
  let m: vec3f = carteN * 2.0 - vec3f(1.0, 1.0, 1.0);
  let dp2perp: vec3f = cross(dp2, n);
  let dp1perp: vec3f = cross(n, dp1);
  let tangente: vec3f = dp2perp * duv1.x + dp1perp * duv2.x;
  let bitangente: vec3f = dp2perp * duv1.y + dp1perp * duv2.y;
  let normeMax: f32 = max(dot(tangente, tangente), dot(bitangente, bitangente));
  if (normeMax < 0.00000001) {
    return n;
  }
  let invMax: f32 = 1.0 / sqrt(normeMax);
  let perturbee: vec3f = tangente * (invMax * m.x) + bitangente * (invMax * m.y) + n * m.z;
  let l: f32 = length(perturbee);
  return perturbee / max(l, 0.0001);
}

fn facteurPenteHumalis(normale: vec3f) -> f32 {
  let ny: f32 = clamp(normale.y, 0.0, 1.0);
  let t: f32 = clamp((0.819152 - ny) / 0.112045, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

fn melangerCouleurPenteHumalis(base1: vec3f, base2: vec3f, poids: f32) -> vec3f {
  return mix(base1, base2, vec3f(poids, poids, poids));
}

fn melangerScalairePenteHumalis(v1: f32, v2: f32, poids: f32) -> f32 {
  return mix(v1, v2, poids);
}

fn melangerNormalePenteHumalis(n1: vec3f, n2: vec3f, poids: f32) -> vec3f {
  let m: vec3f = mix(n1, n2, vec3f(poids, poids, poids));
  let l: f32 = length(m);
  return m / max(l, 0.0001);
}
`;

/** Les ombres en cascades du soleil : 3 tranches autour de la caméra, 1024 × 1024 chacune. */
export const CASCADES_OMBRES = 3;
export const TAILLE_OMBRE = 1024;

/** Les portes GLSL ES 3.00 (WebGL 2, OpenGL ES 3.0) : passe profondeur des ombres (statique et peau GPU). */
export const GLSL_OMBRE_SOMMETS = `#version 300 es
layout(location = 0) in vec3 aPosition;
uniform mat4 uModele;
uniform mat4 uLumiereVP;
void main() {
  gl_Position = uLumiereVP * uModele * vec4(aPosition, 1.0);
}
`;

export const GLSL_OMBRE_SOMMETS_PEAU = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 3) in vec4 aArticulations;
layout(location = 4) in vec4 aPoids;
layout(std140) uniform OsHumalis {
  mat4 uOs[${OS_MAX}];
};
uniform mat4 uModele;
uniform mat4 uLumiereVP;
${traduireNuanceur(PEAU, 'glsl')}
void main() {
  int i0 = clamp(int(aArticulations.x + 0.5), 0, ${OS_MAX - 1});
  int i1 = clamp(int(aArticulations.y + 0.5), 0, ${OS_MAX - 1});
  int i2 = clamp(int(aArticulations.z + 0.5), 0, ${OS_MAX - 1});
  int i3 = clamp(int(aArticulations.w + 0.5), 0, ${OS_MAX - 1});
  mat4 mPeau = matricePeauHumalis(uOs[i0], uOs[i1], uOs[i2], uOs[i3], aPoids);
  vec3 posPeau = deformerPositionHumalis(mPeau, aPosition);
  gl_Position = uLumiereVP * uModele * vec4(posPeau, 1.0);
}
`;

export const GLSL_OMBRE_SOMMETS_INSTANCES = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 5) in vec4 aInst0;
layout(location = 6) in vec4 aInst1;
layout(location = 7) in vec4 aInst2;
layout(location = 8) in vec4 aInst3;
uniform mat4 uModele;
uniform mat4 uLumiereVP;
${traduireNuanceur(INSTANCIATION, 'glsl')}
void main() {
  vec4 pNoeud = uModele * vec4(aPosition, 1.0);
  vec4 p = appliquerColonnesHumalis(aInst0, aInst1, aInst2, aInst3, pNoeud);
  gl_Position = uLumiereVP * p;
}
`;

export const GLSL_OMBRE_PIXELS = `#version 300 es
precision highp float;
void main() {}
`;

/** Les portes GLSL ES 3.00 (WebGL 2, OpenGL ES 3.0) : le programme des formes (statique et peau GPU), puis celui du ciel. */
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

export const GLSL_SOMMETS_PEAU = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormale;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 aArticulations;
layout(location = 4) in vec4 aPoids;
layout(std140) uniform OsHumalis {
  mat4 uOs[${OS_MAX}];
};
uniform mat4 uModele;
uniform mat4 uVueProjection;
uniform mat3 uNormales;
out vec3 vPosition;
out vec3 vNormale;
out vec2 vUv;
${traduireNuanceur(PEAU, 'glsl')}
void main() {
  int i0 = clamp(int(aArticulations.x + 0.5), 0, ${OS_MAX - 1});
  int i1 = clamp(int(aArticulations.y + 0.5), 0, ${OS_MAX - 1});
  int i2 = clamp(int(aArticulations.z + 0.5), 0, ${OS_MAX - 1});
  int i3 = clamp(int(aArticulations.w + 0.5), 0, ${OS_MAX - 1});
  mat4 mPeau = matricePeauHumalis(uOs[i0], uOs[i1], uOs[i2], uOs[i3], aPoids);
  vec3 posPeau = deformerPositionHumalis(mPeau, aPosition);
  vec3 normPeau = deformerNormaleHumalis(mPeau, aNormale);
  vec4 p = uModele * vec4(posPeau, 1.0);
  vPosition = p.xyz;
  vNormale = uNormales * normPeau;
  vUv = aUv;
  gl_Position = uVueProjection * p;
}
`;

export const GLSL_SOMMETS_INSTANCES = `#version 300 es
layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormale;
layout(location = 2) in vec2 aUv;
layout(location = 5) in vec4 aInst0;
layout(location = 6) in vec4 aInst1;
layout(location = 7) in vec4 aInst2;
layout(location = 8) in vec4 aInst3;
uniform mat4 uModele;
uniform mat4 uVueProjection;
uniform mat3 uNormales;
out vec3 vPosition;
out vec3 vNormale;
out vec2 vUv;
${traduireNuanceur(INSTANCIATION, 'glsl')}
void main() {
  vec4 pNoeud = uModele * vec4(aPosition, 1.0);
  vec4 p = appliquerColonnesHumalis(aInst0, aInst1, aInst2, aInst3, pNoeud);
  vec3 nNoeud = uNormales * aNormale;
  vPosition = p.xyz;
  vNormale = normaleColonnesHumalis(aInst0.xyz, aInst1.xyz, aInst2.xyz, nNoeud);
  vUv = aUv;
  gl_Position = uVueProjection * p;
}
`;

export const GLSL_PIXELS = `#version 300 es
precision highp float;
precision highp sampler2DArrayShadow;
in vec3 vPosition;
in vec3 vNormale;
in vec2 vUv;
uniform vec3 uCamera;
uniform vec4 uCouleur;
uniform float uMetal;
uniform float uRugosite;
uniform sampler2D uTexture;
uniform sampler2D uRelief;
uniform sampler2D uCarteRugosite;
uniform float uRepetition;
uniform float uReliefActif;
uniform int uPenteActive;
uniform vec4 uCouleurPente;
uniform float uMetalPente;
uniform float uRugositePente;
uniform float uRepetitionPente;
uniform float uReliefPenteActif;
uniform sampler2D uTexturePente;
uniform sampler2D uReliefPente;
uniform sampler2D uCarteRugositePente;
uniform vec3 uSoleilDirection;
uniform vec3 uSoleil;
uniform vec3 uAmbiante;
uniform int uNombreLumieres;
uniform vec4 uLumieres[${LUMIERES_MAX}];
uniform vec3 uCouleursLumieres[${LUMIERES_MAX}];
uniform int uOmbresActives;
uniform float uRecoitOmbre;
uniform mat4 uMatricesOmbres[${CASCADES_OMBRES}];
uniform vec4 uCoupesOmbres;
uniform sampler2DArrayShadow uOmbres;
uniform int uModeEnv;
uniform vec3 uSoleilCiel;
uniform float uNuagesCiel;
uniform samplerCube uReflets;
uniform vec2 uBrouillard;
uniform vec3 uBrouillardCouleur;
out vec4 sortie;
${traduireNuanceur(ECLAIRAGE + ATMOSPHERE + MATERIAU_RICHE, 'glsl')}
float calculerOmbreGl(vec3 position, vec3 n, vec3 versSoleil, float distVue) {
  if (uOmbresActives == 0 || uRecoitOmbre < 0.5 || distVue > uCoupesOmbres.z) return 1.0;
  int tranche = distVue < uCoupesOmbres.x ? 0 : (distVue < uCoupesOmbres.y ? 1 : 2);
  mat4 matL = tranche == 0 ? uMatricesOmbres[0] : (tranche == 1 ? uMatricesOmbres[1] : uMatricesOmbres[2]);
  vec4 clip = matL * vec4(position, 1.0);
  vec3 proj = clip.xyz / max(clip.w, 0.0001) * 0.5 + 0.5;
  if (proj.x < 0.0 || proj.x > 1.0 || proj.y < 0.0 || proj.y > 1.0 || proj.z < 0.0 || proj.z > 1.0) return 1.0;
  float biais = biaisOmbreHumalis(n, versSoleil, float(tranche + 1));
  float pas = 1.0 / float(${TAILLE_OMBRE});
  float couche = float(tranche);
  float somme = 0.0;
  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      somme += texture(uOmbres, vec4(proj.xy + vec2(float(dx), float(dy)) * pas, couche, proj.z - biais));
    }
  }
  float ombre = somme / 9.0;
  float fondu = clamp((uCoupesOmbres.z - distVue) / max(uCoupesOmbres.z * 0.12, 1.0), 0.0, 1.0);
  return mix(1.0, ombre, fondu);
}
void main() {
  vec2 uv1 = vUv * max(uRepetition, 0.0001);
  vec4 t = texture(uTexture, uv1);
  vec3 base = uCouleur.rgb * pow(t.rgb, vec3(2.2));
  vec4 mr1 = texture(uCarteRugosite, uv1);
  float metal = clamp(uMetal * mr1.b, 0.0, 1.0);
  float rugosite = clamp(uRugosite * mr1.g, 0.0, 1.0);
  vec3 nGeom = normalize(vNormale);
  if (!gl_FrontFacing) nGeom = -nGeom;
  vec3 dp1 = dFdx(vPosition);
  vec3 dp2 = dFdy(vPosition);
  vec3 n = appliquerReliefHumalis(nGeom, dp1, dp2, dFdx(uv1), dFdy(uv1), texture(uRelief, uv1).rgb, uReliefActif);
  if (uPenteActive == 1) {
    float poids = facteurPenteHumalis(nGeom);
    if (poids > 0.001) {
      vec2 uv2 = vUv * max(uRepetitionPente, 0.0001);
      vec3 base2 = uCouleurPente.rgb * pow(texture(uTexturePente, uv2).rgb, vec3(2.2));
      vec4 mr2 = texture(uCarteRugositePente, uv2);
      float metal2 = clamp(uMetalPente * mr2.b, 0.0, 1.0);
      float rugosite2 = clamp(uRugositePente * mr2.g, 0.0, 1.0);
      vec3 n2 = appliquerReliefHumalis(nGeom, dp1, dp2, dFdx(uv2), dFdy(uv2), texture(uReliefPente, uv2).rgb, uReliefPenteActif);
      base = melangerCouleurPenteHumalis(base, base2, poids);
      metal = melangerScalairePenteHumalis(metal, metal2, poids);
      rugosite = melangerScalairePenteHumalis(rugosite, rugosite2, poids);
      n = melangerNormalePenteHumalis(n, n2, poids);
    }
  }
  vec3 versCam = uCamera - vPosition;
  float distCam = length(versCam);
  vec3 v = versCam / max(distCam, 0.0001);
  vec3 c = uAmbiante * base;
  float facteurOmbre = calculerOmbreGl(vPosition, n, -uSoleilDirection, distCam);
  c += lumiereHumalis(n, v, -uSoleilDirection, uSoleil, base, metal, rugosite) * facteurOmbre;
  for (int i = 0; i < ${LUMIERES_MAX}; i++) {
    if (i >= uNombreLumieres) break;
    vec3 d = uLumieres[i].xyz - vPosition;
    float distance = max(length(d), 0.0001);
    c += lumiereHumalis(n, v, d / distance, uCouleursLumieres[i] * attenuationHumalis(distance, uLumieres[i].w), base, metal, rugosite);
  }
  if (uModeEnv > 0) {
    vec3 refDir = reflect(-v, n);
    vec3 env = uModeEnv == 2
      ? decoderRgbmHumalis(textureLod(uReflets, refDir, clamp(rugosite, 0.0, 1.0) * 3.0))
      : cielPhysiqueHumalis(refDir, uSoleilCiel, uNuagesCiel) * 0.45;
    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env);
  }
  sortie = vec4(finirAtmosphereHumalis(c, distCam, uBrouillard.x, uBrouillard.y, uBrouillardCouleur), 1.0);
}
`;

/** Le ciel : un dégradé (mode 0), un ciel physique (mode 1) ou une carte cube .hciel (mode 2), derrière les formes. */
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
uniform int uModeCiel;
uniform vec3 uHaut;
uniform vec3 uBas;
uniform mat4 uInvVueProj;
uniform vec3 uCameraCiel;
uniform vec3 uSoleilCiel;
uniform float uNuages;
uniform samplerCube uCielCube;
out vec4 sortie;
${traduireNuanceur(ECLAIRAGE + ATMOSPHERE, 'glsl')}
void main() {
  if (uModeCiel == 0) {
    sortie = vec4(mix(uBas, uHaut, clamp(vEcran.y * 1.2 - 0.1, 0.0, 1.0)), 1.0);
    return;
  }
  vec2 ndc = vEcran * 2.0 - 1.0;
  vec4 loin = uInvVueProj * vec4(ndc, 1.0, 1.0);
  vec3 dir = normalize(loin.xyz / max(abs(loin.w), 0.0001) * sign(loin.w) - uCameraCiel);
  if (uModeCiel == 2) {
    vec3 c = decoderRgbmHumalis(texture(uCielCube, dir));
    sortie = vec4(finirHumalis(c), 1.0);
    return;
  }
  sortie = vec4(finirHumalis(cielPhysiqueHumalis(dir, uSoleilCiel, uNuages)), 1.0);
}
`;

/** La recopie de la texture d'une vue de dessus dans sa case (interface par-dessus une scène) : un triangle qui couvre le viewport. */
export const GLSL_COPIE_SOMMETS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

export const GLSL_COPIE_PIXELS = `#version 300 es
precision mediump float;
in vec2 vUv;
uniform sampler2D uImage;
out vec4 sortie;
void main() { sortie = vec4(texture(uImage, vUv).rgb, 1.0); }
`;

/** Les couleurs du ciel (« fond "ciel" ») : le zénith, puis l'horizon, déjà prêtes pour l'écran. */
export const CIEL = { haut: [0.29, 0.56, 0.85], bas: [0.81, 0.91, 1.0] } as const;

// ─── Le palier R1 du rendu réaliste : la matière (lueur, occlusion cuite, découpe, mélange, UV déplacées) ───

/**
 * La matière d'un dessin, en 12 vec4 (le même ordre sur les quatre cibles) :
 * - 0 à 9 : la transformation des UV de chaque texture (couleur, relief, carte de rugosité, lueur, occlusion), deux
 *   lignes (a, b) d'une matrice 3 × 2 : u' = a.x·u + a.y·v + a.z, v' = b.x·u + b.y·v + b.z ; a.w = 1 pour lire le
 *   second jeu d'UV (TEXCOORD_1) ;
 * - 10 : la lueur (couleur linéaire × force), w = 1 si une image de lueur la module ;
 * - 11 : x = force de l'occlusion cuite (0 : sans), y = mode d'alpha (0 opaque, 1 découpe, 2 mélange), z = seuil de
 *   découpe (0 : rien n'est découpé ; une transparence peut aussi se découper), w = alpha de la couleur
 *   (× 1 − transparence).
 */
export const TAILLE_MATIERE = 12;

/**
 * Les fonctions de la matière, écrites UNE fois ici puis traduites en GLSL ES 3.00, MSL, HLSL et WGSL. Elles ne
 * servent qu'aux programmes « matière », compilés au premier matériau qui en a besoin : une scène sans lueur,
 * occlusion, découpe, transparence ni texture déplacée garde ses programmes d'avant, donc son rendu et son coût.
 */
export const MATIERE = `
fn uvMatiereHumalis(uv0: vec2f, uv1: vec2f, a: vec4f, b: vec4f) -> vec2f {
  let uv: vec2f = mix(uv0, uv1, vec2f(a.w, a.w));
  return vec2f(a.x * uv.x + a.y * uv.y + a.z, b.x * uv.x + b.y * uv.y + b.z);
}

fn occlusionHumalis(echantillon: f32, force: f32) -> f32 {
  return 1.0 + force * (echantillon - 1.0);
}

fn lueurHumalis(lueur: vec4f, echantillon: vec3f) -> vec3f {
  if (lueur.w < 0.5) {
    return lueur.xyz;
  }
  return lueur.xyz * pow(echantillon, vec3f(2.2, 2.2, 2.2));
}

fn alphaSortieHumalis(alpha: f32, mode: f32) -> f32 {
  if (mode > 1.5) {
    return clamp(alpha, 0.0, 1.0);
  }
  return 1.0;
}
`;

/** Remplace un passage qui doit exister (sinon la traduction d'un programme vers sa variante « matière » échoue tout de suite). */
export function remplacerUnique(source: string, avant: string, apres: string): string {
  const i = source.indexOf(avant);
  if (i < 0 || source.indexOf(avant, i + 1) >= 0) throw new Error(`nuanceur matière : passage introuvable ou répété : ${avant.slice(0, 60)}`);
  return source.slice(0, i) + apres + source.slice(i + avant.length);
}
/** Remplace chaque occurrence (au moins une). */
export function remplacerTout(source: string, avant: string, apres: string): string {
  if (!source.includes(avant)) throw new Error(`nuanceur matière : passage introuvable : ${avant.slice(0, 60)}`);
  return source.split(avant).join(apres);
}

/** Les sommets « matière » en GLSL : le second jeu d'UV voyage dans la même attache que le premier (un vec4). */
function sommetsGlslMatiere(source: string): string {
  let s = remplacerUnique(source, 'layout(location = 2) in vec2 aUv;', 'layout(location = 2) in vec4 aUv;');
  s = remplacerUnique(s, 'out vec2 vUv;', 'out vec2 vUv;\nout vec2 vUv2;');
  return remplacerUnique(s, '  vUv = aUv;', '  vUv = aUv.xy;\n  vUv2 = aUv.zw;');
}
/** Les sommets de la passe d'ombre d'un matériau découpé : ils passent les UV pour lire l'alpha de l'image. */
function sommetsOmbreGlslDecoupe(source: string): string {
  let s = remplacerUnique(source, 'layout(location = 0) in vec3 aPosition;', 'layout(location = 0) in vec3 aPosition;\nlayout(location = 2) in vec4 aUv;\nout vec2 vUv;\nout vec2 vUv2;');
  s = remplacerUnique(s, 'void main() {', 'void main() {\n  vUv = aUv.xy;\n  vUv2 = aUv.zw;');
  return s;
}

export const GLSL_SOMMETS_R1 = sommetsGlslMatiere(GLSL_SOMMETS);
export const GLSL_SOMMETS_PEAU_R1 = sommetsGlslMatiere(GLSL_SOMMETS_PEAU);
export const GLSL_SOMMETS_INSTANCES_R1 = sommetsGlslMatiere(GLSL_SOMMETS_INSTANCES);
export const GLSL_OMBRE_SOMMETS_DECOUPE = sommetsOmbreGlslDecoupe(GLSL_OMBRE_SOMMETS);
export const GLSL_OMBRE_SOMMETS_PEAU_DECOUPE = sommetsOmbreGlslDecoupe(GLSL_OMBRE_SOMMETS_PEAU);
export const GLSL_OMBRE_SOMMETS_INSTANCES_DECOUPE = sommetsOmbreGlslDecoupe(GLSL_OMBRE_SOMMETS_INSTANCES);

/** La passe d'ombre d'un matériau découpé : les pixels sous le seuil ne projettent pas d'ombre. */
export const GLSL_OMBRE_PIXELS_DECOUPE = `#version 300 es
precision highp float;
in vec2 vUv;
in vec2 vUv2;
uniform vec4 uMatiere[${TAILLE_MATIERE}];
uniform sampler2D uTexture;
${traduireNuanceur(MATIERE, 'glsl')}
void main() {
  float alpha = uMatiere[11].w * texture(uTexture, uvMatiereHumalis(vUv, vUv2, uMatiere[0], uMatiere[1])).a;
  if (alpha < uMatiere[11].z) discard;
}
`;

/**
 * Les pixels « matière » en GLSL, tirés du programme d'avant : les UV de chaque texture transformées, l'alpha (découpe
 * ou mélange), l'occlusion cuite sur la lumière ambiante et les reflets du ciel seulement, la lueur ajoutée après la
 * lumière (les ombres ne la touchent pas). Toutes les textures sont lues avant la découpe (dérivées d'écran sûres).
 */
function pixelsGlslMatiere(source: string): string {
  let s = remplacerUnique(source, 'in vec2 vUv;', 'in vec2 vUv;\nin vec2 vUv2;');
  s = remplacerUnique(s, 'uniform vec3 uBrouillardCouleur;', `uniform vec3 uBrouillardCouleur;\nuniform vec4 uMatiere[${TAILLE_MATIERE}];\nuniform sampler2D uTextureLueur;\nuniform sampler2D uOcclusion;`);
  s = remplacerUnique(s, 'float calculerOmbreGl(', `${traduireNuanceur(MATIERE, 'glsl')}float calculerOmbreGl(`);
  s = remplacerUnique(s, `  vec2 uv1 = vUv * max(uRepetition, 0.0001);
  vec4 t = texture(uTexture, uv1);
  vec3 base = uCouleur.rgb * pow(t.rgb, vec3(2.2));
  vec4 mr1 = texture(uCarteRugosite, uv1);`, `  vec2 uv1 = uvMatiereHumalis(vUv, vUv2, uMatiere[0], uMatiere[1]);
  vec4 t = texture(uTexture, uv1);
  float alpha = uMatiere[11].w * t.a;
  vec3 base = uCouleur.rgb * pow(t.rgb, vec3(2.2));
  vec4 mr1 = texture(uCarteRugosite, uvMatiereHumalis(vUv, vUv2, uMatiere[4], uMatiere[5]));`);
  s = remplacerUnique(s, `  vec3 n = appliquerReliefHumalis(nGeom, dp1, dp2, dFdx(uv1), dFdy(uv1), texture(uRelief, uv1).rgb, uReliefActif);`, `  vec2 uvRelief = uvMatiereHumalis(vUv, vUv2, uMatiere[2], uMatiere[3]);
  vec3 n = appliquerReliefHumalis(nGeom, dp1, dp2, dFdx(uvRelief), dFdy(uvRelief), texture(uRelief, uvRelief).rgb, uReliefActif);
  float ao = occlusionHumalis(texture(uOcclusion, uvMatiereHumalis(vUv, vUv2, uMatiere[8], uMatiere[9])).r, uMatiere[11].x);
  vec3 lueur = lueurHumalis(uMatiere[10], texture(uTextureLueur, uvMatiereHumalis(vUv, vUv2, uMatiere[6], uMatiere[7])).rgb);
  if (alpha < uMatiere[11].z) discard;`);
  s = remplacerUnique(s, '  vec3 c = uAmbiante * base;', '  vec3 c = uAmbiante * base * ao;');
  s = remplacerUnique(s, '    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env);', '    c += refletEnvironnementHumalis(n, v, base, metal, rugosite, env) * ao;');
  s = remplacerUnique(s, '  sortie = vec4(finirAtmosphereHumalis(c, distCam, uBrouillard.x, uBrouillard.y, uBrouillardCouleur), 1.0);', '  c += lueur;\n  sortie = vec4(finirAtmosphereHumalis(c, distCam, uBrouillard.x, uBrouillard.y, uBrouillardCouleur), alphaSortieHumalis(alpha, uMatiere[11].y));');
  return s;
}

export const GLSL_PIXELS_R1 = pixelsGlslMatiere(GLSL_PIXELS);
