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
