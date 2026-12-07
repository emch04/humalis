/**
 * Le palier R3 du rendu réaliste : l'eau (phrase 69), « eau a 0, 0, -200 de 400 par 400 avec vagues 0,3 ».
 *
 * Écrite une fois ici, dans le sous-ensemble de WGSL des nuanceurs, puis traduite pour chaque carte :
 * - les vagues : une somme de six vagues de Gerstner (directions, longueurs et vitesses fixes), d'amplitude totale
 *   AMPLITUDE_VAGUES × force ; les sommets d'une grille se déplacent, la normale est calculée exactement (le produit
 *   des deux dérivées de la surface), par pixel ;
 * - Fresnel de l'eau (indice 1,33 : 2 % de reflet de face, tout en rasant) ;
 * - la couleur selon l'épaisseur d'eau traversée (Beer–Lambert : le fond près du bord, la couleur profonde au large) ;
 * - l'écume là où l'eau touche une forme, et sur les crêtes des vagues fortes.
 */
import { ATMOSPHERE, ECLAIRAGE, traduireNuanceur } from './nuanceurs.js';

/** La hauteur totale des vagues à force 1, en mètres (une mer agitée). */
export const AMPLITUDE_VAGUES = 0.6;

/** Les six vagues : direction (x, z), longueur d'onde (m), part de l'amplitude. */
export const VAGUES: readonly (readonly [number, number, number, number])[] = [
  [0.8, 0.6, 9.0, 0.3],
  [-0.4, 0.92, 6.3, 0.22],
  [0.97, -0.24, 4.1, 0.17],
  [-0.71, -0.71, 2.7, 0.13],
  [0.23, 0.97, 1.9, 0.1],
  [-0.94, 0.34, 1.3, 0.08],
];

const nombre = (n: number) => (Number.isInteger(n) ? `${n}.0` : String(n));

/** Le code d'une vague (déroulé : le sous-ensemble n'a pas de tableau constant). */
function vagues(corps: (dx: string, dz: string, k: string, a: string, i: number) => string): string {
  return VAGUES.map(([dx, dz, longueur, part], i) => {
    const l = Math.hypot(dx, dz);
    return corps(nombre(dx / l), nombre(dz / l), nombre((2 * Math.PI) / longueur), nombre(part), i);
  }).join('\n');
}

export const EAU = `
fn phaseVagueHumalis(p: vec2f, dx: f32, dz: f32, k: f32, temps: f32) -> f32 {
  let vitesse: f32 = sqrt(9.81 / k);
  return k * (dx * p.x + dz * p.y) - k * vitesse * temps;
}

fn deplacementVaguesHumalis(p: vec2f, temps: f32, force: f32) -> vec3f {
  let amplitude: f32 = ${nombre(AMPLITUDE_VAGUES)} * force;
  var d: vec3f = vec3f(0.0, 0.0, 0.0);
${vagues((dx, dz, k, a) => `  d = d + vec3f(${dx} * cos(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)) * 0.15 * force / ${k}, sin(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)) * amplitude * ${a}, ${dz} * cos(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)) * 0.15 * force / ${k});`)}
  return d;
}

fn normaleVaguesHumalis(p: vec2f, temps: f32, force: f32) -> vec3f {
  let amplitude: f32 = ${nombre(AMPLITUDE_VAGUES)} * force;
  var ux: vec3f = vec3f(1.0, 0.0, 0.0);
  var uz: vec3f = vec3f(0.0, 0.0, 1.0);
${vagues((dx, dz, k, a) => `  ux = ux + vec3f(-0.15 * force * ${dx} * ${dx} * sin(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)), amplitude * ${a} * ${k} * ${dx} * cos(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)), -0.15 * force * ${dx} * ${dz} * sin(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)));
  uz = uz + vec3f(-0.15 * force * ${dx} * ${dz} * sin(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)), amplitude * ${a} * ${k} * ${dz} * cos(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)), -0.15 * force * ${dz} * ${dz} * sin(phaseVagueHumalis(p, ${dx}, ${dz}, ${k}, temps)));`)}
  return normalize(cross(uz, ux));
}

fn fresnelEauHumalis(cosinus: f32) -> f32 {
  let m: f32 = clamp(1.0 - cosinus, 0.0, 1.0);
  let m2: f32 = m * m;
  return 0.02 + 0.98 * m2 * m2 * m;
}

fn couleurEauHumalis(fond: vec3f, profonde: vec3f, epaisseur: f32) -> vec3f {
  let t: f32 = exp(-max(epaisseur, 0.0) * 2.5);
  return mix(profonde, fond, vec3f(t, t, t));
}

fn ecumeHumalis(epaisseur: f32, crete: f32) -> f32 {
  let bord: f32 = clamp(1.0 - epaisseur / 0.25, 0.0, 1.0);
  return clamp(bord + clamp(crete, 0.0, 1.0) * 0.6, 0.0, 1.0);
}
`;

// ─── Les programmes de l'eau en GLSL ES 3.00 (WebGL 2, OpenGL ES 3.0) ───


/** La grille de l'eau : (N + 1)² sommets entre 0 et 1 ; la place, la taille et les vagues viennent des réglages. */
export const CASES_EAU = 96;
/** La proche et la lointaine de la caméra (la même projection que les moteurs) : pour l'épaisseur d'eau. */
export const PRES_LOIN: readonly [number, number] = [0.1, 1000];

export const GLSL_EAU_SOMMETS = `#version 300 es
layout(location = 0) in vec2 aGrille;
uniform mat4 uVueProjection;
uniform vec3 uPlace;
uniform vec2 uTaille;
uniform float uTemps;
uniform float uForce;
out vec3 vMonde;
out vec2 vPlan;
out float vCrete;
${traduireNuanceur(EAU, 'glsl')}
void main() {
  vec3 p = uPlace + vec3((aGrille.x - 0.5) * uTaille.x, 0.0, (aGrille.y - 0.5) * uTaille.y);
  vec3 d = deplacementVaguesHumalis(p.xz, uTemps, uForce);
  vMonde = p + d;
  vPlan = p.xz;
  vCrete = uForce > 0.001 ? d.y / (${nombre(AMPLITUDE_VAGUES)} * uForce) : 0.0;
  gl_Position = uVueProjection * vec4(vMonde, 1.0);
}
`;

/** Le pixel de l'eau ; `hd` : la scène est en haute dynamique (R2), l'eau sort en lumière linéaire. */
function pixelsEau(hd: boolean): string {
  return `#version 300 es
precision highp float;
in vec3 vMonde;
in vec2 vPlan;
in float vCrete;
uniform vec3 uCamera;
uniform vec3 uSoleilDirection;
uniform vec3 uSoleil;
uniform vec3 uAmbiante;
uniform int uModeEnv;
uniform samplerCube uReflets;
uniform vec3 uSoleilCiel;
uniform float uNuagesCiel;
uniform vec2 uBrouillard;
uniform vec3 uBrouillardCouleur;
uniform sampler2D uCouleurScene;
uniform sampler2D uProfondeurScene;
uniform vec2 uTailleEcran;
uniform vec3 uCouleurEau;
uniform float uTemps;
uniform float uForce;
out vec4 sortie;
${traduireNuanceur(ECLAIRAGE + ATMOSPHERE + EAU, 'glsl')}
float lineaireProfondeur(float d) {
  float z = d * 2.0 - 1.0;
  return 2.0 * ${nombre(PRES_LOIN[0])} * ${nombre(PRES_LOIN[1])} / (${nombre(PRES_LOIN[1] + PRES_LOIN[0])} - z * ${nombre(PRES_LOIN[1] - PRES_LOIN[0])});
}
vec3 fondLineaire(vec3 c) {
${hd ? '  return c;' : '  vec3 l = pow(clamp(c, 0.0, 0.999), vec3(2.2));\n  return l / (vec3(1.0) - l);'}
}
void main() {
  vec3 n = normaleVaguesHumalis(vPlan, uTemps, uForce);
  vec3 versCam = uCamera - vMonde;
  float distCam = length(versCam);
  vec3 v = versCam / max(distCam, 0.0001);
  vec2 uv = gl_FragCoord.xy / uTailleEcran;
  float profEau = lineaireProfondeur(gl_FragCoord.z);
  float epaisseur = max(lineaireProfondeur(texture(uProfondeurScene, uv).r) - profEau, 0.0);
  vec2 uvR = uv + n.xz * 0.04 * clamp(epaisseur, 0.0, 1.0);
  float epaisseurR = lineaireProfondeur(texture(uProfondeurScene, uvR).r) - profEau;
  if (epaisseurR < 0.0) { uvR = uv; epaisseurR = epaisseur; }
  vec3 fond = fondLineaire(texture(uCouleurScene, uvR).rgb);
  vec3 eau = couleurEauHumalis(fond, uCouleurEau * (uAmbiante + uSoleil * 0.25), epaisseurR);
  vec3 refDir = reflect(-v, n);
  vec3 env = uModeEnv == 2 ? decoderRgbmHumalis(texture(uReflets, refDir)) : (uModeEnv == 1 ? cielPhysiqueHumalis(refDir, uSoleilCiel, uNuagesCiel) : uBrouillardCouleur);
  float f = fresnelEauHumalis(max(dot(n, v), 0.0));
  vec3 c = mix(eau, env, f) + lumiereHumalis(n, v, -uSoleilDirection, uSoleil, vec3(0.0), 0.0, 0.06);
  float mousse = ecumeHumalis(epaisseur, vCrete - 0.6);
  c = mix(c, (uAmbiante + uSoleil * max(dot(n, -uSoleilDirection), 0.0)) * 0.85, mousse * 0.8);
${hd ? '  sortie = vec4(brouillardHumalis(c, distCam, uBrouillard.x, uBrouillard.y, uBrouillardCouleur), 1.0);' : '  sortie = vec4(finirAtmosphereHumalis(c, distCam, uBrouillard.x, uBrouillard.y, uBrouillardCouleur), 1.0);'}
}
`;
}

export const GLSL_EAU_PIXELS = pixelsEau(false);
export const GLSL_EAU_PIXELS_HD = pixelsEau(true);

// ─── Les programmes de l'eau en MSL (Metal) et en HLSL (Direct3D 11) ───

/**
 * Les réglages de l'eau, le même ordre en Metal et en HLSL (16 float4) :
 * 0..3 vue-projection ; 4 caméra (xyz) et temps (w) ; 5 direction du soleil ; 6 soleil (couleur × force) ;
 * 7 ambiance ; 8 soleil du ciel (xyz) et nuages (w) ; 9 brouillard (début, fin), mode du ciel (z) ; 10 couleur du
 * brouillard ; 11 taille de l'écran (xy) ; 12 place (xyz) et force (w) ; 13 taille (xy) ; 14 couleur de l'eau.
 */
export const TAILLE_REGLAGES_EAU = 16;

const CORPS_PIXEL_EAU = (lire: (t: string, uv: string) => string, hd: boolean, sortie: (c: string) => string) => `
  float3 n = normaleVaguesHumalis(e.plan, r.camera.w, r.place.w);
  float3 versCam = r.camera.xyz - e.monde;
  float distCam = length(versCam);
  float3 v = versCam / max(distCam, 0.0001);
  float2 uv = e.ecran;
  float profEau = lineaireProfondeurEau(e.profondeur);
  float epaisseur = max(lineaireProfondeurEau(${lire('profondeurScene', 'uv')}.r) - profEau, 0.0);
  float2 uvR = uv + n.xz * 0.04 * clamp(epaisseur, 0.0, 1.0);
  float epaisseurR = lineaireProfondeurEau(${lire('profondeurScene', 'uvR')}.r) - profEau;
  if (epaisseurR < 0.0) { uvR = uv; epaisseurR = epaisseur; }
  float3 fond = fondLineaireEau(${lire('couleurScene', 'uvR')}.rgb);
  float3 eau = couleurEauHumalis(fond, r.couleurEau.rgb * (r.ambiante.rgb + r.soleil.rgb * 0.25), epaisseurR);
  float3 refDir = reflect(-v, n);
  int mode = int(r.brouillard.z);
  float3 env = mode == 2 ? decoderRgbmHumalis(${lire('reflets', 'refDir')}) : (mode == 1 ? cielPhysiqueHumalis(refDir, r.soleilCiel.xyz, r.soleilCiel.w) : r.brouillardCouleur.rgb);
  float f = fresnelEauHumalis(max(dot(n, v), 0.0));
  float3 c = ${hd ? 'lerpEau' : 'lerpEau'}(eau, env, f) + lumiereHumalis(n, v, -r.soleilDirection.xyz, r.soleil.rgb, float3(0.0, 0.0, 0.0), 0.0, 0.06);
  float mousse = ecumeHumalis(epaisseur, e.crete - 0.6);
  c = lerpEau(c, (r.ambiante.rgb + r.soleil.rgb * max(dot(n, -r.soleilDirection.xyz), 0.0)) * 0.85, mousse * 0.8);
  ${sortie(hd ? 'brouillardHumalis(c, distCam, r.brouillard.x, r.brouillard.y, r.brouillardCouleur.rgb)' : 'finirAtmosphereHumalis(c, distCam, r.brouillard.x, r.brouillard.y, r.brouillardCouleur.rgb)')}`;

const OUTILS_EAU = (langue: 'msl' | 'hlsl', hd: boolean) => {
  const f = langue === 'msl' ? 'f' : '';
  return `static float lineaireProfondeurEau(float d) {
  return ${nombre(PRES_LOIN[0])}${f} * ${nombre(PRES_LOIN[1])}${f} / (${nombre(PRES_LOIN[1])}${f} - d * ${nombre(PRES_LOIN[1] - PRES_LOIN[0])}${f});
}
static float3 fondLineaireEau(float3 c) {
${hd ? '  return c;' : `  float3 l = pow(clamp(c, 0.0${f}, 0.999${f}), float3(2.2${f}, 2.2${f}, 2.2${f}));\n  return l / (float3(1.0${f}, 1.0${f}, 1.0${f}) - l);`}
}
static float3 lerpEau(float3 a, float3 b, float t) { return a + (b - a) * t; }`;
};

/** La bibliothèque Metal de l'eau (sommets « eauSommets », pixels « eauPixels ») ; `hd` : sortie linéaire (R2). */
export function mslEau(hd: boolean): string {
  return `#include <metal_stdlib>
using namespace metal;
struct ReglagesEau { float4x4 vueProjection; float4 camera; float4 soleilDirection; float4 soleil; float4 ambiante; float4 soleilCiel; float4 brouillard; float4 brouillardCouleur; float4 ecran; float4 place; float4 taille; float4 couleurEau; };
struct SortieEau { float4 position [[position]]; float3 monde; float2 plan; float crete; };
${traduireNuanceur(ECLAIRAGE + ATMOSPHERE + EAU, 'msl')}
${OUTILS_EAU('msl', hd)}
vertex SortieEau eauSommets(uint id [[vertex_id]], const device float2* grille [[buffer(0)]], constant ReglagesEau& r [[buffer(1)]]) {
  float2 g = grille[id];
  float3 p = r.place.xyz + float3((g.x - 0.5f) * r.taille.x, 0.0f, (g.y - 0.5f) * r.taille.y);
  float3 d = deplacementVaguesHumalis(p.xz, r.camera.w, r.place.w);
  SortieEau s;
  s.monde = p + d;
  s.plan = p.xz;
  s.crete = r.place.w > 0.001f ? d.y / (${nombre(AMPLITUDE_VAGUES)}f * r.place.w) : 0.0f;
  s.position = r.vueProjection * float4(s.monde, 1.0f);
  return s;
}
struct EntreeEau { float4 position [[position]]; float3 monde; float2 plan; float crete; };
fragment float4 eauPixels(EntreeEau entree [[stage_in]], constant ReglagesEau& r [[buffer(1)]], texture2d<float> couleurScene [[texture(0)]], depth2d<float> profondeurScene [[texture(1)]], texturecube<float> reflets [[texture(2)]], sampler s [[sampler(0)]]) {
  struct { float3 monde; float2 plan; float crete; float2 ecran; float profondeur; } e;
  e.monde = entree.monde; e.plan = entree.plan; e.crete = entree.crete;
  e.ecran = entree.position.xy / r.ecran.xy;
  e.profondeur = entree.position.z;
${CORPS_PIXEL_EAU((t, uv) => (t === 'profondeurScene' ? `float4(${t}.sample(s, ${uv}))` : `${t}.sample(s, ${uv})`), hd, (c) => `return float4(${c}, 1.0f);`).replace(/(?<![\w.])(\d+\.\d+)(?![\w.f])/g, '$1f')}
}
`;
}

/** Le HLSL de l'eau (sommets « eauSommets », pixels « eauPixels ») ; `hd` : sortie linéaire (R2). */
export function hlslEau(hd: boolean): string {
  return `cbuffer ReglagesEau : register(b6) { float4x4 vueProjectionEau; float4 cameraEau; float4 soleilDirectionEau; float4 soleilEau; float4 ambianteEau; float4 soleilCielEau; float4 brouillardEau; float4 brouillardCouleurEau; float4 ecranEau; float4 placeEau; float4 tailleEau; float4 couleurEauEau; };
Texture2D couleurSceneEau : register(t20);
Texture2D<float> profondeurSceneEau : register(t21);
TextureCube refletsEau : register(t2);
SamplerState echantillonEau : register(s0);
${traduireNuanceur(ECLAIRAGE + ATMOSPHERE + EAU, 'hlsl')}
${OUTILS_EAU('hlsl', hd)}
struct SortieEau { float4 position : SV_Position; float3 monde : TEXCOORD0; float2 plan : TEXCOORD1; float crete : TEXCOORD2; };
SortieEau eauSommets(float2 g : POSITION) {
  float3 p = placeEau.xyz + float3((g.x - 0.5) * tailleEau.x, 0.0, (g.y - 0.5) * tailleEau.y);
  float3 d = deplacementVaguesHumalis(p.xz, cameraEau.w, placeEau.w);
  SortieEau s;
  s.monde = p + d;
  s.plan = p.xz;
  s.crete = placeEau.w > 0.001 ? d.y / (${nombre(AMPLITUDE_VAGUES)} * placeEau.w) : 0.0;
  s.position = mul(vueProjectionEau, float4(s.monde, 1.0));
  return s;
}
float4 eauPixels(SortieEau entree) : SV_Target {
  struct { float4 camera; float4 soleilDirection; float4 soleil; float4 ambiante; float4 soleilCiel; float4 brouillard; float4 brouillardCouleur; float4 place; float4 couleurEau; } r;
  r.camera = cameraEau; r.soleilDirection = soleilDirectionEau; r.soleil = soleilEau; r.ambiante = ambianteEau; r.soleilCiel = soleilCielEau; r.brouillard = brouillardEau; r.brouillardCouleur = brouillardCouleurEau; r.place = placeEau; r.couleurEau = couleurEauEau;
  struct { float3 monde; float2 plan; float crete; float2 ecran; float profondeur; } e;
  e.monde = entree.monde; e.plan = entree.plan; e.crete = entree.crete;
  e.ecran = entree.position.xy / ecranEau.xy;
  e.profondeur = entree.position.z;
${CORPS_PIXEL_EAU((t, uv) => (t === 'profondeurScene' ? `float4(profondeurSceneEau.Sample(echantillonEau, ${uv}), 0.0, 0.0, 0.0)` : t === 'reflets' ? `refletsEau.Sample(echantillonEau, ${uv})` : `couleurSceneEau.Sample(echantillonEau, ${uv})`), hd, (c) => `return float4(${c}, 1.0);`)}
}
`;
}

// ─── Les vagues au vent (palier R4d, choix C16) ───

/**
 * La variante « vent » d'un programme de l'eau (GLSL, MSL ou HLSL) : les vagues tournent pour que la principale suive
 * le vent (`ventEau` = cos, sin de l'angle) ; le déplacement et la normale sont tournés en retour. La hauteur, × (0,5 +
 * force), est réglée par le moteur. Écrite d'avance : une scène sans vent garde le programme d'avant.
 */
export function versVentEau(source: string, langue: 'glsl' | 'msl' | 'hlsl', partie: 'sommets' | 'pixels'): string {
  const L = {
    glsl: { decl: ['uniform float uForce;\n', 'uniform float uForce;\nuniform vec2 uVentEau;\n'], c: 'uVentEau.x', s: 'uVentEau.y', v2: 'vec2', v3: 'vec3', temps: 'uTemps', force: 'uForce', p: 'p.xz', plan: 'vPlan' },
    msl: { decl: ['float4 couleurEau; };', 'float4 couleurEau; float4 ventEau; };'], c: 'r.ventEau.x', s: 'r.ventEau.y', v2: 'float2', v3: 'float3', temps: 'r.camera.w', force: 'r.place.w', p: 'p.xz', plan: 'e.plan' },
    hlsl: { decl: ['float4 couleurEauEau; };', 'float4 couleurEauEau; float4 uVentEau; };'], c: 'uVentEau.x', s: 'uVentEau.y', v2: 'float2', v3: 'float3', temps: 'uCamera.w', force: 'uPlace.w', p: 'p.xz', plan: 'e.plan' },
  }[langue];
  const tourner = (v: string) => `${L.v2}(${L.c} * ${v}.x + ${L.s} * ${v}.y, -${L.s} * ${v}.x + ${L.c} * ${v}.y)`;
  const retour = (v: string) => `${L.v3}(${L.c} * ${v}.x - ${L.s} * ${v}.z, ${v}.y, ${L.s} * ${v}.x + ${L.c} * ${v}.z)`;
  let s = source;
  // La déclaration (une fois : en MSL et en HLSL, les sommets et les pixels sont dans la même source ; la case 15 des
  // réglages de l'eau, libre, porte le vent).
  if (!s.includes(L.decl[1]!)) s = s.split(L.decl[0]!).join(L.decl[1]!);
  if (partie === 'sommets') {
    const m = /( +)(?:vec3|float3) d = deplacementVaguesHumalis\(([^,]+), ([^,]+), ([^)]+)\);/.exec(s);
    if (!m) throw new Error(`eau au vent (${langue}) : le déplacement des vagues est introuvable`);
    s = s.replace(m[0], `${m[1]}${L.v2} qVent = ${tourner(m[2]!)};\n${m[1]}${L.v3} d0 = deplacementVaguesHumalis(qVent, ${m[3]}, ${m[4]});\n${m[1]}${L.v3} d = ${retour('d0')};`);
  } else {
    const m = /( +)(?:vec3|float3) n = normaleVaguesHumalis\(([^,]+), ([^,]+), ([^)]+)\);/.exec(s);
    if (!m) throw new Error(`eau au vent (${langue}) : la normale des vagues est introuvable`);
    s = s.replace(m[0], `${m[1]}${L.v3} n0 = normaleVaguesHumalis(${tourner(m[2]!)}, ${m[3]}, ${m[4]});\n${m[1]}${L.v3} n = normalize(${retour('n0')});`);
  }
  return s;
}

import { sinus, cosinus, arcTangente2 } from './maths-exactes.js';

/** Le cos et le sin qui tournent la vague principale (0,8 ; 0,6) dans le sens du vent (x, z). */
export function angleVentEau(x: number, z: number): [number, number] {
  const a = arcTangente2(z, x) - arcTangente2(0.6, 0.8);
  return [cosinus(a), sinus(a)];
}

export const GLSL_EAU_SOMMETS_VENT = versVentEau(GLSL_EAU_SOMMETS, 'glsl', 'sommets');
export const GLSL_EAU_PIXELS_VENT = versVentEau(GLSL_EAU_PIXELS, 'glsl', 'pixels');
export const GLSL_EAU_PIXELS_HD_VENT = versVentEau(GLSL_EAU_PIXELS_HD, 'glsl', 'pixels');
