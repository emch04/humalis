/**
 * Le palier R4 du rendu réaliste, phrase 72 : le vent qui plie le feuillage (choix C16 à C18), écrit une fois ici dans
 * le sous-ensemble de WGSL des nuanceurs, traduit en GLSL ES 3.00, MSL et HLSL, vérifié en l'exécutant.
 *
 * `vent` : x, y la direction horizontale normée (x, z du monde), z la force (0 à 2), w la hauteur du modèle en mètres
 * (sa boîte, à son échelle). Ce qui plie : la peinture rouge des sommets du modèle (`plie`, de 0 à 1), sinon la hauteur
 * relative au carré (le pied ne bouge pas, la cime bouge le plus). Le balancement est lent, sa phase tirée de la place
 * du modèle (deux arbres voisins ne bougent pas ensemble), les rafales changent la force de ±30 %, et les feuilles
 * frémissent vite. La cime descend un peu quand elle s'écarte (le tronc garde sa longueur, à peu près).
 */
export const VENT = `
fn ventHumalis(position: vec3f, ancre: vec3f, hauteur: f32, plie: f32, temps: f32, vent: vec4f) -> vec3f {
  let force: f32 = clamp(vent.z, 0.0, 2.0);
  var souple: f32 = clamp(hauteur, 0.0, 1.0);
  souple = souple * souple;
  if (plie >= 0.0) {
    souple = clamp(plie, 0.0, 1.0);
  }
  let phase: f32 = ancre.x * 0.37 + ancre.z * 0.21;
  let rafale: f32 = 1.0 + 0.3 * sin(temps * 0.41 + phase * 0.5) * sin(temps * 0.23 + ancre.z * 0.13);
  let balancement: f32 = (0.65 + 0.35 * sin(temps * 1.3 + phase)) * rafale;
  let fremissement: f32 = sin(temps * 7.3 + position.x * 3.1 + position.y * 1.7 + position.z * 2.3) * 0.12;
  let ecart: f32 = vent.w * 0.06 * force * souple * (balancement + fremissement);
  let tombe: f32 = ecart * ecart / max(vent.w, 0.01);
  return vec3f(vent.x * ecart, 0.0 - 0.5 * tombe, vent.y * ecart);
}

fn normaleVentHumalis(n: vec3f, d: vec3f, taille: f32) -> vec3f {
  let pente: vec3f = vec3f(d.x, 0.0, d.z) / max(taille, 0.01);
  let m: vec3f = n + pente * 2.0;
  return m / max(length(m), 0.0001);
}
`;
