/**
 * Le palier R3 du rendu réaliste : les reflets d'un lieu (phrase 68), « reflets a 0, 2, 0 dans 20 par 6 par 20 metres ».
 *
 * Une carte cube est capturée pour le lieu (la scène dessinée six fois depuis son centre) ; le reflet d'un pixel dans
 * la boîte est corrigé selon la boîte : le rayon réfléchi est prolongé jusqu'à la paroi, puis la carte est lue dans la
 * direction centre → point touché. Sur le dernier dixième de la boîte, le reflet du lieu se fond dans celui du ciel.
 * Écrit une fois ici, dans le sous-ensemble de WGSL, puis traduit.
 */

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
