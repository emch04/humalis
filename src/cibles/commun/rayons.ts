/**
 * Le palier R3 du rendu réaliste : les rayons du soleil dans le brouillard (phrase 70),
 * « brouillard entre 20 et 160 metres avec rayons du soleil ».
 *
 * Une passe au quart de la résolution : pour chaque pixel, PAS_RAYONS pas le long du rayon de vue jusqu'à la scène
 * (ou la fin du brouillard), décalés par un tramage qui change à chaque image ; à chaque pas, la carte d'ombre du
 * soleil dit si le soleil éclaire ce point du brouillard ; la lumière diffusée vers l'œil suit la phase de
 * Henyey–Greenstein (g = ANISOTROPIE_RAYONS : les rayons se voient surtout face au soleil) et s'atténue avec la
 * distance. Les fonctions sont écrites une fois ici, dans le sous-ensemble de WGSL, puis traduites.
 */
import { CASCADES_OMBRES, traduireNuanceur } from './nuanceurs.js';

/** Le nombre de pas le long d'un rayon de vue. */
export const PAS_RAYONS = 24;
/** L'anisotropie de la diffusion (0 : égale dans tous les sens ; vers 1 : vers l'avant). */
export const ANISOTROPIE_RAYONS = 0.6;

export const RAYONS = `
fn phaseRayonsHumalis(cosTheta: f32, g: f32) -> f32 {
  let g2: f32 = g * g;
  let d: f32 = 1.0 + g2 - 2.0 * g * cosTheta;
  return (1.0 - g2) / (4.0 * 3.14159265 * pow(max(d, 0.000001), 1.5));
}

fn densiteBrouillardHumalis(debut: f32, fin: f32) -> f32 {
  if (fin <= debut) {
    return 0.0;
  }
  return 2.0 / (fin + debut);
}

fn diffusionPasHumalis(visible: f32, phase: f32, densite: f32, longueur: f32, transmission: f32) -> f32 {
  return visible * phase * densite * longueur * transmission;
}

fn tramageRayonsHumalis(x: f32, y: f32, image: f32) -> f32 {
  let p: vec2f = vec2f(x + image * 5.588238, y + image * 5.588238);
  return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715))));
}
`;

// ─── Les programmes des rayons en GLSL ES 3.00 (WebGL 2, OpenGL ES 3.0) ───


/** La marche des rayons, au quart de la résolution : la lumière du soleil diffusée par le brouillard vers l'œil. */
export const GLSL_RAYONS_PIXELS = `#version 300 es
precision highp float;
precision highp sampler2DArrayShadow;
in vec2 vUv;
uniform sampler2D uProfondeur;
uniform sampler2DArrayShadow uOmbres;
uniform mat4 uMatricesOmbres[${CASCADES_OMBRES}];
uniform vec4 uCoupesOmbres;
uniform mat4 uInvVueProj;
uniform vec3 uCamera;
uniform vec3 uSoleilDirection;
uniform vec3 uSoleil;
uniform vec2 uBrouillard;
uniform float uImage;
out vec4 sortie;
${traduireNuanceur(RAYONS, 'glsl')}
float visibleSoleil(vec3 p, float distVue) {
  if (distVue > uCoupesOmbres.z) return 1.0;
  int tranche = distVue < uCoupesOmbres.x ? 0 : (distVue < uCoupesOmbres.y ? 1 : 2);
  mat4 m = tranche == 0 ? uMatricesOmbres[0] : (tranche == 1 ? uMatricesOmbres[1] : uMatricesOmbres[2]);
  vec4 clip = m * vec4(p, 1.0);
  vec3 q = clip.xyz / max(clip.w, 0.0001) * 0.5 + 0.5;
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 || q.z > 1.0) return 1.0;
  return texture(uOmbres, vec4(q.xy, float(tranche), q.z - 0.002));
}
void main() {
  float d = texture(uProfondeur, vUv).r;
  vec4 loin = uInvVueProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec3 p = loin.xyz / loin.w;
  vec3 versP = p - uCamera;
  float distScene = length(versP);
  vec3 dir = versP / max(distScene, 0.0001);
  float longueur = min(distScene, uBrouillard.y);
  float densite = densiteBrouillardHumalis(uBrouillard.x, uBrouillard.y);
  float phase = phaseRayonsHumalis(dot(dir, -uSoleilDirection), ${ANISOTROPIE_RAYONS});
  float pas = longueur / ${PAS_RAYONS}.0;
  float t = pas * tramageRayonsHumalis(gl_FragCoord.x, gl_FragCoord.y, uImage);
  float somme = 0.0;
  for (int i = 0; i < ${PAS_RAYONS}; i++) {
    vec3 q = uCamera + dir * t;
    somme += diffusionPasHumalis(visibleSoleil(q, t), phase, densite, pas, exp(-densite * t));
    t += pas;
  }
  vec3 l = uSoleil * somme * 0.6;
  sortie = vec4(l / (vec3(1.0) + l), 1.0);
}
`;

/** L'ajout des rayons à la scène (mélange additif) ; la passe les range comprimés (l / (1 + l)), en haute dynamique ils sont rendus linéaires. */
export function glslRayonsComposition(hd: boolean): string {
  return `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uRayons;
out vec4 sortie;
void main() {
  vec3 c = texture(uRayons, vUv).rgb;
${hd ? '  sortie = vec4(c / max(vec3(1.0) - c, vec3(0.001)), 0.0);' : '  sortie = vec4(c, 0.0);'}
}
`;
}
