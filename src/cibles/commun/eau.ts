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
  let t: f32 = exp(-max(epaisseur, 0.0) * 0.4);
  return mix(profonde, fond, vec3f(t, t, t));
}

fn ecumeHumalis(epaisseur: f32, crete: f32) -> f32 {
  let bord: f32 = clamp(1.0 - epaisseur / 0.25, 0.0, 1.0);
  return clamp(bord + clamp(crete, 0.0, 1.0) * 0.6, 0.0, 1.0);
}
`;
