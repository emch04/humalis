/**
 * Le palier R4 du rendu réaliste (phrase 71) : les matières fines, dans la même fonction de matière que R1 et R3
 * (plan R4 § 8, choix C11 : une seule variante « fines »). Écrites UNE fois ici, dans le sous-ensemble de WGSL des
 * nuanceurs, puis traduites en GLSL ES 3.00, MSL et HLSL ; vérifiées en les exécutant (`nuanceurEnJs`).
 *
 * Elles s'appuient sur les fonctions d'ECLAIRAGE (nuanceurs.ts : ggxHumalis, smithHumalis, lumiereHumalis).
 * Les réglages voyagent en quatre vec4 de plus dans la matière de R1 (16 au lieu de 12) :
 * - f0 : vernis — x force (0 à 1), y rugosité du vernis (0,03 sans réglage, choix C15) ;
 * - f1 : velours — rgb teinte (la couleur du matériau, ou sheenColorFactor), w rugosité (celle du matériau) ;
 * - f2 : translucidité — x force (0 à 1), y épaisseur en mètres ;
 * - f3 : réfraction (palier R4c) — x indice, y épaisseur.
 * Un réglage à 0 ne change rien : la matière est alors exactement celle de R1.
 */

/** La rugosité du vernis sans réglage (choix C15 : elle se règle dans Blender, clearcoatRoughnessFactor). */
export const RUGOSITE_VERNIS = 0.03;

/** Le nombre de vec4 de la matière « fine » (12 de R1, puis f0 à f3). */
export const TAILLE_MATIERE_FINE = 16;

export const MATIERES_FINES = `
fn fresnelVernisHumalis(nv: f32, vernis: f32) -> f32 {
  let m: f32 = clamp(1.0 - nv, 0.0, 1.0);
  let m2: f32 = m * m;
  return vernis * (0.04 + 0.96 * m2 * m2 * m);
}

fn vernisHumalis(n: vec3f, v: vec3f, l: vec3f, couleur: vec3f, vernis: f32, rugosite: f32) -> vec3f {
  if (vernis <= 0.0) {
    return vec3f(0.0, 0.0, 0.0);
  }
  let vl: vec3f = v + l;
  let h: vec3f = vl / max(length(vl), 0.0001);
  let nl: f32 = max(dot(n, l), 0.0);
  let nv: f32 = max(dot(n, v), 0.0001);
  let nh: f32 = max(dot(n, h), 0.0);
  let vh: f32 = clamp(dot(v, h), 0.0, 1.0);
  let r: f32 = max(rugosite, 0.03);
  let f: f32 = fresnelVernisHumalis(vh, vernis);
  let speculaire: f32 = f * ggxHumalis(nh, r * r) * smithHumalis(nv, nl, r) / max(4.0 * nv * nl, 0.0001);
  return couleur * (speculaire * nl);
}

fn charlieHumalis(nh: f32, rugosite: f32) -> f32 {
  let a: f32 = max(rugosite * rugosite, 0.0049);
  let inverse: f32 = 1.0 / a;
  let sin2: f32 = max(1.0 - nh * nh, 0.0);
  return (2.0 + inverse) * pow(sin2, inverse * 0.5) / 6.2831853;
}

fn neubeltHumalis(nv: f32, nl: f32) -> f32 {
  return clamp(1.0 / (4.0 * (nl + nv - nl * nv)), 0.0, 1.0);
}

fn veloursHumalis(n: vec3f, v: vec3f, l: vec3f, couleur: vec3f, teinte: vec3f, rugosite: f32) -> vec3f {
  let vl: vec3f = v + l;
  let h: vec3f = vl / max(length(vl), 0.0001);
  let nl: f32 = max(dot(n, l), 0.0);
  let nv: f32 = max(dot(n, v), 0.0001);
  let nh: f32 = clamp(dot(n, h), 0.0, 1.0);
  return teinte * couleur * (charlieHumalis(nh, rugosite) * neubeltHumalis(nv, nl) * nl);
}

fn translucideHumalis(n: vec3f, v: vec3f, l: vec3f, couleur: vec3f, base: vec3f, translucidite: f32, epaisseur: f32) -> vec3f {
  if (translucidite <= 0.0) {
    return vec3f(0.0, 0.0, 0.0);
  }
  let nl: f32 = dot(n, l);
  let enveloppe: f32 = max((nl + 0.5) / 1.5, 0.0) - max(nl, 0.0);
  let traverse: vec3f = normalize(l + n * 0.3);
  let dos: f32 = pow(clamp(dot(v, -traverse), 0.0, 1.0), 3.0) * exp(-4.0 * max(epaisseur, 0.0));
  return base * couleur * (translucidite * (max(enveloppe, 0.0) + dos) / 3.14159265);
}

fn lumiereFineHumalis(f0: vec4f, f1: vec4f, f2: vec4f, f3: vec4f, n: vec3f, v: vec3f, l: vec3f, couleur: vec3f, base: vec3f, metal: f32, rugosite: f32) -> vec3f {
  let nv: f32 = max(dot(n, v), 0.0001);
  let dessous: vec3f = lumiereHumalis(n, v, l, couleur, base, metal, rugosite) * (1.0 - fresnelVernisHumalis(nv, f0.x));
  return dessous + vernisHumalis(n, v, l, couleur, f0.x, f0.y) + veloursHumalis(n, v, l, couleur, f1.xyz, f1.w) + translucideHumalis(n, v, l, couleur, base, f2.x, f2.y);
}
`;
