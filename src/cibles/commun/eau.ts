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
