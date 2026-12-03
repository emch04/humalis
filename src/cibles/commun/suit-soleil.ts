/**
 * Le palier R3 du rendu réaliste, « lumiere indirecte qui suit le soleil » (phrase 67, sous-étape R3d) : la grille de
 * sondes se refait petit à petit sur la carte graphique quand l'heure du ciel change, une tranche de sondes par image.
 *
 * Le noyau est écrit une fois, dans le sous-ensemble de WGSL des nuanceurs, et traduit en WGSL (WebGPU), MSL (Metal),
 * GLSL ES 3.10 (OpenGL ES 3.1) et HLSL `cs_5_0` (Direct3D 11) ; il s'exécute aussi en JavaScript pour les essais. Il
 * refait le calcul de la cuisson (src/ri/lumiere/cuisson.ts) pour une sonde : des rayons dans toutes les directions,
 * l'arbre de boîtes parcouru avec une pile de 32 entiers, le ciel physique (celui que la carte dessine) là où le rayon
 * s'échappe, la lumière de la surface là où il touche (lueur + couleur × (soleil et lumières avec leurs ombres +
 * lumière indirecte de la grille d'avant : les rebonds s'accumulent d'une image à l'autre)), projetés en harmoniques
 * d'ordre 1, puis mêlés à l'ancienne valeur (la part `garde` est gardée : la grille converge sans scintiller).
 *
 * Les directions : la spirale de Fibonacci de la cuisson, tournée pour chaque sonde et chaque passage par une suite à
 * faible écart (R2 de Roberts) : d'un passage à l'autre, une sonde voit d'autres directions, et la moyenne s'affine.
 *
 * Une tranche se refait en deux temps (allègement décidé par le responsable) : le noyau des rayons lance un fil par
 * rayon de la tranche (`rayonSondeHumalis`) et écrit la lumière qu'il rapporte dans une zone de travail, derrière la
 * grille dans le même tampon, rangée sonde par sonde (le fil `rang` suit le rayon `rang % rayons` de la sonde
 * `rang / rayons` de la tranche : des fils voisins partent de la même sonde et parcourent l'arbre de la même façon,
 * ce qui compte plus, mesuré, que des lectures voisines) ; puis le noyau des sondes (`mettreAJourSondeHumalis`, un fil par sonde) en fait la
 * somme, dans l'ordre des rayons, et la mêle à l'ancienne valeur. C'est le calcul d'avant, au même ordre près : la
 * valeur des sondes ne change pas. Mais un fil qui suivait 64 rayons de suite laissait la carte presque vide (256 fils),
 * à attendre la mémoire à chaque nœud de l'arbre : 12 à 15 ms par tranche dans le navigateur ; un fil par rayon la
 * remplit.
 *
 * Un second noyau recopie la tranche refaite dans les trois textures 3D des sondes (Metal, OpenGL ES, Direct3D) ;
 * sur le web, le dessin reste en WebGL 2 et la tranche est relue depuis l'appareil WebGPU, puis envoyée dans ses
 * textures.
 *
 * Les accès aux tampons sont des « portes », écrites par langue :
 * - `reglageHumalis(k)` : le k-ième des `REGLAGES_SUIT` vec4 (voir `reglagesSuitSoleil`) ;
 * - `noeudBasHumalis(i)`, `noeudHautHumalis(i)`, `noeudEntierHumalis(i, 0|1)` : un nœud de l'arbre (bvh.ts) ;
 * - `geometrieHumalis(k)` : un nombre du tampon de géométrie : 9 par triangle (sommets), puis 6 par triangle
 *   (couleur, lueur), puis 1 par sonde (vie : 1, ou 0 dans un mur) ;
 * - `etatHumalis(k)` et `ecrireEtatHumalis(k, v)` : la grille, 12 nombres par sonde (a, bx, by, bz en rouge, vert,
 *   bleu), comme le .hlum, puis la zone de travail : 3 nombres (rouge, vert, bleu) par rayon de la tranche, le rayon r
 *   de la k-ième sonde de la tranche au rang k × rayons + r (`tailleEtatSuit`).
 */
import { ATMOSPHERE, ECLAIRAGE, traduireNuanceur } from './nuanceurs.js';

/** Le nombre de vec4 des réglages du noyau. */
export const REGLAGES_SUIT = 24;
/** Les lumières ponctuelles fixes lues par le noyau (comme la cuisson : 8 au plus). */
export const PONCTUELLES_SUIT = 8;
/** La profondeur de la pile du parcours de l'arbre. */
export const PILE_SUIT = 32;
/** Le nombre de fils par groupe. */
export const GROUPE_SUIT = 64;

/**
 * Le budget par image et la part gardée de l'ancienne valeur : ordinateur 128 sondes × 64 rayons, téléphone 64 sondes
 * × 32 rayons (autant de fils dans le noyau des rayons). Le plan R3 (section 3.2) mettait 256 sondes sur ordinateur ;
 * l'allègement en garde 128, pour rester sous 1 à 2 ms par image : 1,2 à 1,3 ms mesurées dans le navigateur (puce M4,
 * horodatages WebGPU), contre 2 ms pour 256. Le nombre de rayons par sonde, lui, ne change pas : l'image une fois
 * stable est la même, le tour de la grille prend deux fois plus d'images. Après 12 tours complets de la grille sans
 * changement d'heure, le noyau se tait.
 */
export const BUDGET_SUIT = {
  ordinateur: { sondes: 128, rayons: 64 },
  telephone: { sondes: 64, rayons: 32 },
  garde: 0.7,
  tours: 12,
} as const;

/**
 * Le nombre de nombres (32 bits) du tampon de la grille : 12 par sonde, puis la zone de travail du noyau des rayons,
 * 3 par rayon d'une tranche de `sondes` × `rayons`.
 */
export function tailleEtatSuit(total: number, sondes: number, rayons: number): number {
  return total * 12 + sondes * rayons * 3;
}

/** Les nombres des réglages (24 vec4), dans l'ordre que lit le noyau. */
export interface ReglagesSuit {
  origine: number[];
  pas: number;
  taille: number[];
  versSoleil: number[];
  nuages: number;
  couleurSoleil: number[];
  echelleCiel: number;
  debut: number;
  nombre: number;
  rayons: number;
  image: number;
  garde: number;
  triangles: number;
  ponctuelles: { x: number; y: number; z: number; portee: number; couleur: number[] }[];
}

/** Les réglages rangés en 24 × 4 nombres (le même rangement est écrit dans chaque moteur). */
export function reglagesSuitSoleil(r: ReglagesSuit): Float32Array {
  const v = new Float32Array(REGLAGES_SUIT * 4);
  const total = r.taille[0]! * r.taille[1]! * r.taille[2]!;
  v.set([r.origine[0]!, r.origine[1]!, r.origine[2]!, r.pas], 0);
  v.set([r.taille[0]!, r.taille[1]!, r.taille[2]!, total], 4);
  v.set([r.versSoleil[0]!, r.versSoleil[1]!, r.versSoleil[2]!, r.nuages], 8);
  v.set([r.couleurSoleil[0]!, r.couleurSoleil[1]!, r.couleurSoleil[2]!, r.echelleCiel], 12);
  v.set([r.debut, r.nombre, r.rayons, r.image % 4096], 16);
  const ponctuelles = r.ponctuelles.slice(0, PONCTUELLES_SUIT);
  v.set([r.garde, ponctuelles.length, r.triangles, 0], 20);
  ponctuelles.forEach((l, i) => {
    v.set([l.x, l.y, l.z, l.portee], 24 + i * 8);
    v.set([l.couleur[0]!, l.couleur[1]!, l.couleur[2]!, 0], 28 + i * 8);
  });
  return v;
}

/** Le noyau, écrit une fois (sous-ensemble de WGSL). `mettreAJourSondeHumalis(s)` refait la sonde `s`. */
export const NOYAU_SUIT = `
fn nonNulHumalis(x: f32) -> f32 {
  if (abs(x) < 0.00000001) {
    return 0.00000001;
  }
  return x;
}

fn sommetHumalis(t: i32, k: i32) -> vec3f {
  let o: i32 = t * 9 + k * 3;
  return vec3f(geometrieHumalis(o), geometrieHumalis(o + 1), geometrieHumalis(o + 2));
}

fn rayonTriangleHumalis(t: i32, o: vec3f, d: vec3f) -> f32 {
  let a: vec3f = sommetHumalis(t, 0);
  let e1: vec3f = sommetHumalis(t, 1) - a;
  let e2: vec3f = sommetHumalis(t, 2) - a;
  let p: vec3f = cross(d, e2);
  let det: f32 = dot(e1, p);
  if (abs(det) < 0.000000001) {
    return -1.0;
  }
  let inv: f32 = 1.0 / det;
  let s: vec3f = o - a;
  let u: f32 = dot(s, p) * inv;
  if (u < 0.0 || u > 1.0) {
    return -1.0;
  }
  let q: vec3f = cross(s, e1);
  let v: f32 = dot(d, q) * inv;
  if (v < 0.0 || u + v > 1.0) {
    return -1.0;
  }
  return dot(e2, q) * inv;
}

fn entreeBoiteHumalis(i: i32, o: vec3f, inv: vec3f, tmax: f32) -> f32 {
  let t1: vec3f = (noeudBasHumalis(i) - o) * inv;
  let t2: vec3f = (noeudHautHumalis(i) - o) * inv;
  let tn: vec3f = min(t1, t2);
  let tf: vec3f = max(t1, t2);
  let entree: f32 = max(max(tn.x, tn.y), tn.z);
  let sortie: f32 = min(min(tf.x, tf.y), tf.z);
  if (sortie >= max(entree, 0.0) && entree < tmax) {
    return max(entree, 0.0);
  }
  return 100000000.0;
}

fn rayonProcheHumalis(o: vec3f, d: vec3f, tmax: f32) -> vec2f {
  let inv: vec3f = vec3f(1.0 / nonNulHumalis(d.x), 1.0 / nonNulHumalis(d.y), 1.0 / nonNulHumalis(d.z));
  var pile: array<i32, ${PILE_SUIT}>;
  pile[0] = 0;
  var haut: i32 = 1;
  var loin: f32 = tmax;
  var meilleur: f32 = -1.0;
  loop {
    if (haut <= 0) {
      break;
    }
    haut -= 1;
    let i: i32 = pile[haut];
    if (entreeBoiteHumalis(i, o, inv, loin) > 99999999.0) {
      continue;
    }
    let a: i32 = noeudEntierHumalis(i, 0);
    let b: i32 = noeudEntierHumalis(i, 1);
    if (b > 0) {
      for (var t: i32 = a; t < a + b; t += 1) {
        let dt: f32 = rayonTriangleHumalis(t, o, d);
        if (dt > 0.0001 && dt < loin) {
          loin = dt;
          meilleur = f32(t);
        }
      }
    } else {
      let g: i32 = i + 1;
      let dg: f32 = entreeBoiteHumalis(g, o, inv, loin);
      let dd: f32 = entreeBoiteHumalis(a, o, inv, loin);
      if (dg < dd) {
        if (dd < 99999999.0 && haut < ${PILE_SUIT}) {
          pile[haut] = a;
          haut += 1;
        }
        if (haut < ${PILE_SUIT}) {
          pile[haut] = g;
          haut += 1;
        }
      } else {
        if (dg < 99999999.0 && haut < ${PILE_SUIT}) {
          pile[haut] = g;
          haut += 1;
        }
        if (dd < 99999999.0 && haut < ${PILE_SUIT}) {
          pile[haut] = a;
          haut += 1;
        }
      }
    }
  }
  return vec2f(loin, meilleur);
}

fn rayonCacheHumalis(o: vec3f, d: vec3f, tmax: f32) -> f32 {
  let inv: vec3f = vec3f(1.0 / nonNulHumalis(d.x), 1.0 / nonNulHumalis(d.y), 1.0 / nonNulHumalis(d.z));
  var pile: array<i32, ${PILE_SUIT}>;
  pile[0] = 0;
  var haut: i32 = 1;
  loop {
    if (haut <= 0) {
      break;
    }
    haut -= 1;
    let i: i32 = pile[haut];
    if (entreeBoiteHumalis(i, o, inv, tmax) > 99999999.0) {
      continue;
    }
    let a: i32 = noeudEntierHumalis(i, 0);
    let b: i32 = noeudEntierHumalis(i, 1);
    if (b > 0) {
      for (var t: i32 = a; t < a + b; t += 1) {
        let dt: f32 = rayonTriangleHumalis(t, o, d);
        if (dt > 0.0001 && dt < tmax) {
          return 1.0;
        }
      }
    } else {
      if (haut < ${PILE_SUIT}) {
        pile[haut] = a;
        haut += 1;
      }
      if (haut < ${PILE_SUIT}) {
        pile[haut] = i + 1;
        haut += 1;
      }
    }
  }
  return 0.0;
}

fn irradianceEtatHumalis(p: vec3f, n: vec3f) -> vec3f {
  let r0: vec4f = reglageHumalis(0);
  let taille: vec3f = reglageHumalis(1).xyz;
  let q: vec3f = (p + n * (r0.w * 0.3) - r0.xyz) / r0.w;
  let f: vec3f = clamp(q, vec3f(0.0, 0.0, 0.0), taille - vec3f(1.0, 1.0, 1.0));
  let b: vec3f = min(floor(f), max(taille - vec3f(2.0, 2.0, 2.0), vec3f(0.0, 0.0, 0.0)));
  let t: vec3f = f - b;
  let nx: i32 = i32(taille.x);
  let ny: i32 = i32(taille.y);
  var cr: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  var cg: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  var cb: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  for (var c: i32 = 0; c < 8; c += 1) {
    let h: vec3f = vec3f(f32(c % 2), f32((c / 2) % 2), f32(c / 4));
    let w: vec3f = mix(vec3f(1.0, 1.0, 1.0) - t, t, h);
    let poids: f32 = w.x * w.y * w.z;
    let idx: vec3f = min(taille - vec3f(1.0, 1.0, 1.0), b + h);
    let s: i32 = (i32(idx.z) * ny + i32(idx.y)) * nx + i32(idx.x);
    let o: i32 = s * 12;
    cr += vec4f(etatHumalis(o), etatHumalis(o + 1), etatHumalis(o + 2), etatHumalis(o + 3)) * poids;
    cg += vec4f(etatHumalis(o + 4), etatHumalis(o + 5), etatHumalis(o + 6), etatHumalis(o + 7)) * poids;
    cb += vec4f(etatHumalis(o + 8), etatHumalis(o + 9), etatHumalis(o + 10), etatHumalis(o + 11)) * poids;
  }
  let e: vec3f = vec3f(cr.x + dot(cr.yzw, n), cg.x + dot(cg.yzw, n), cb.x + dot(cb.yzw, n));
  return max(e, vec3f(0.0, 0.0, 0.0));
}

fn directeHumalis(h: vec3f, n: vec3f) -> vec3f {
  let biais: f32 = max(0.001, reglageHumalis(0).w * 0.001);
  let o: vec3f = h + n * biais;
  var e: vec3f = vec3f(0.0, 0.0, 0.0);
  let vs: vec3f = reglageHumalis(2).xyz;
  let cs: vec3f = reglageHumalis(3).xyz;
  let nl: f32 = dot(n, vs);
  if (nl > 0.0 && cs.x + cs.y + cs.z > 0.0) {
    if (rayonCacheHumalis(o, vs, 100000000.0) < 0.5) {
      e += cs * nl;
    }
  }
  let nb: i32 = i32(reglageHumalis(5).y);
  for (var l: i32 = 0; l < nb; l += 1) {
    let place: vec4f = reglageHumalis(6 + l * 2);
    let couleur: vec4f = reglageHumalis(7 + l * 2);
    let vers: vec3f = place.xyz - h;
    let distance: f32 = max(length(vers), 0.0001);
    let dir: vec3f = vers / distance;
    let nl2: f32 = dot(n, dir);
    if (nl2 > 0.0) {
      let att: f32 = attenuationHumalis(distance, max(place.w, 0.0001));
      if (att > 0.0) {
        if (rayonCacheHumalis(o, dir, distance - 0.001) < 0.5) {
          e += couleur.xyz * (att * nl2);
        }
      }
    }
  }
  return e;
}

fn directionSpiraleHumalis(i: i32, n: i32) -> vec3f {
  let y: f32 = 1.0 - (f32(i) + 0.5) / f32(n) * 2.0;
  let r: f32 = sqrt(max(0.0, 1.0 - y * y));
  let a: f32 = f32(i) * 2.399963229728653;
  return vec3f(cos(a) * r, y, sin(a) * r);
}

fn rotationSondeHumalis(s: i32, image: f32) -> vec4f {
  let u: vec3f = fract(vec3f(0.5, 0.5, 0.5) + vec3f(0.7548776662, 0.5698402910, 0.4142135624) * f32(s) + vec3f(0.3247179572, 0.6180339887, 0.2360679775) * image);
  let a: f32 = sqrt(1.0 - u.x);
  let b: f32 = sqrt(u.x);
  return vec4f(a * sin(6.283185307 * u.y), a * cos(6.283185307 * u.y), b * sin(6.283185307 * u.z), b * cos(6.283185307 * u.z));
}

fn tournerHumalis(v: vec3f, q: vec4f) -> vec3f {
  let t: vec3f = cross(q.xyz, v) * 2.0;
  return v + t * q.w + cross(q.xyz, t);
}

fn lumiereRayonHumalis(p: vec3f, d: vec3f) -> vec3f {
  let nbTriangles: i32 = i32(reglageHumalis(5).z);
  var touche: vec2f = vec2f(-1.0, -1.0);
  if (nbTriangles > 0) {
    touche = rayonProcheHumalis(p, d, 100000000.0);
  }
  if (touche.y < 0.0) {
    return cielPhysiqueHumalis(d, reglageHumalis(2).xyz, reglageHumalis(2).w) * reglageHumalis(3).w;
  }
  let t: i32 = i32(touche.y);
  let a: vec3f = sommetHumalis(t, 0);
  var n: vec3f = normalize(cross(sommetHumalis(t, 1) - a, sommetHumalis(t, 2) - a));
  if (dot(n, d) > 0.0) {
    n = -n;
  }
  let h: vec3f = p + d * touche.x;
  let m: i32 = nbTriangles * 9 + t * 6;
  let albedo: vec3f = vec3f(geometrieHumalis(m), geometrieHumalis(m + 1), geometrieHumalis(m + 2));
  let lueur: vec3f = vec3f(geometrieHumalis(m + 3), geometrieHumalis(m + 4), geometrieHumalis(m + 5));
  return lueur + albedo * (directeHumalis(h, n) / 3.14159265 + irradianceEtatHumalis(h, n));
}

fn ecrireSondeHumalis(s: i32, r: vec4f, g: vec4f, b: vec4f) -> f32 {
  let o: i32 = s * 12;
  ecrireEtatHumalis(o, r.x);
  ecrireEtatHumalis(o + 1, r.y);
  ecrireEtatHumalis(o + 2, r.z);
  ecrireEtatHumalis(o + 3, r.w);
  ecrireEtatHumalis(o + 4, g.x);
  ecrireEtatHumalis(o + 5, g.y);
  ecrireEtatHumalis(o + 6, g.z);
  ecrireEtatHumalis(o + 7, g.w);
  ecrireEtatHumalis(o + 8, b.x);
  ecrireEtatHumalis(o + 9, b.y);
  ecrireEtatHumalis(o + 10, b.z);
  ecrireEtatHumalis(o + 11, b.w);
  return 0.0;
}

fn sondeVoisineHumalis(s: i32, q: i32) -> vec4f {
  let o: i32 = s * 12 + q * 4;
  return vec4f(etatHumalis(o), etatHumalis(o + 1), etatHumalis(o + 2), etatHumalis(o + 3));
}

fn remplirMorteHumalis(s: i32, i: i32, j: i32, k: i32) -> f32 {
  let taille: vec4f = reglageHumalis(1);
  let nx: i32 = i32(taille.x);
  let ny: i32 = i32(taille.y);
  let nz: i32 = i32(taille.z);
  let vies: i32 = i32(reglageHumalis(5).z) * 15;
  var r: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  var g: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  var b: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  var compte: f32 = 0.0;
  for (var v: i32 = 0; v < 6; v += 1) {
    var a: i32 = i;
    var bb: i32 = j;
    var c: i32 = k;
    if (v == 0) {
      a = i + 1;
    } else if (v == 1) {
      a = i - 1;
    } else if (v == 2) {
      bb = j + 1;
    } else if (v == 3) {
      bb = j - 1;
    } else if (v == 4) {
      c = k + 1;
    } else {
      c = k - 1;
    }
    if (a >= 0 && bb >= 0 && c >= 0 && a < nx && bb < ny && c < nz) {
      let w: i32 = (c * ny + bb) * nx + a;
      if (geometrieHumalis(vies + w) > 0.5) {
        r += sondeVoisineHumalis(w, 0);
        g += sondeVoisineHumalis(w, 1);
        b += sondeVoisineHumalis(w, 2);
        compte += 1.0;
      }
    }
  }
  if (compte < 0.5) {
    return 0.0;
  }
  return ecrireSondeHumalis(s, r / compte, g / compte, b / compte);
}

fn positionSondeHumalis(s: i32) -> vec3f {
  let r0: vec4f = reglageHumalis(0);
  let taille: vec4f = reglageHumalis(1);
  let nx: i32 = i32(taille.x);
  let ny: i32 = i32(taille.y);
  return r0.xyz + vec3f(f32(s % nx), f32((s / nx) % ny), f32(s / (nx * ny))) * r0.w;
}

fn rayonSondeHumalis(rang: i32) -> f32 {
  let r4: vec4f = reglageHumalis(4);
  let total: i32 = i32(reglageHumalis(1).w);
  let nr: i32 = i32(r4.z);
  let k: i32 = rang / nr;
  let r: i32 = rang % nr;
  let s: i32 = (i32(r4.x) + k) % total;
  if (geometrieHumalis(i32(reglageHumalis(5).z) * 15 + s) < 0.5) {
    return 0.0;
  }
  let d: vec3f = tournerHumalis(directionSpiraleHumalis(r, nr), rotationSondeHumalis(s, r4.w));
  let li: vec3f = lumiereRayonHumalis(positionSondeHumalis(s), d);
  let o: i32 = total * 12 + rang * 3;
  ecrireEtatHumalis(o, li.x);
  ecrireEtatHumalis(o + 1, li.y);
  ecrireEtatHumalis(o + 2, li.z);
  return 0.0;
}

fn mettreAJourSondeHumalis(s: i32, k: i32) -> f32 {
  let taille: vec4f = reglageHumalis(1);
  let r4: vec4f = reglageHumalis(4);
  let r5: vec4f = reglageHumalis(5);
  let nx: i32 = i32(taille.x);
  let ny: i32 = i32(taille.y);
  if (geometrieHumalis(i32(r5.z) * 15 + s) < 0.5) {
    return remplirMorteHumalis(s, s % nx, (s / nx) % ny, s / (nx * ny));
  }
  let nr: i32 = i32(r4.z);
  let q: vec4f = rotationSondeHumalis(s, r4.w);
  let base: i32 = i32(taille.w) * 12 + k * nr * 3;
  var ar: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  var ag: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  var ab: vec4f = vec4f(0.0, 0.0, 0.0, 0.0);
  for (var r: i32 = 0; r < nr; r += 1) {
    let d: vec3f = tournerHumalis(directionSpiraleHumalis(r, nr), q);
    let o: i32 = base + r * 3;
    let li: vec3f = vec3f(etatHumalis(o), etatHumalis(o + 1), etatHumalis(o + 2));
    ar += vec4f(1.0, d.x, d.y, d.z) * li.x;
    ag += vec4f(1.0, d.x, d.y, d.z) * li.y;
    ab += vec4f(1.0, d.x, d.y, d.z) * li.z;
  }
  let inv: f32 = 1.0 / f32(nr);
  let echelle: vec4f = vec4f(inv, 2.0 * inv, 2.0 * inv, 2.0 * inv);
  let garde: f32 = r5.x;
  let vr: vec4f = mix(ar * echelle, sondeVoisineHumalis(s, 0), vec4f(garde, garde, garde, garde));
  let vg: vec4f = mix(ag * echelle, sondeVoisineHumalis(s, 1), vec4f(garde, garde, garde, garde));
  let vb: vec4f = mix(ab * echelle, sondeVoisineHumalis(s, 2), vec4f(garde, garde, garde, garde));
  return ecrireSondeHumalis(s, vr, vg, vb);
}
`;

/** Toute la source commune du noyau : l'éclairage (atténuation), l'atmosphère (ciel physique), puis le noyau. */
export const SOURCE_SUIT = ECLAIRAGE + ATMOSPHERE + NOYAU_SUIT;

/** Les fonctions du noyau qui touchent aux tampons (Metal les reçoit en paramètre : voir `versMetal`). */
const PORTES = ['reglageHumalis', 'noeudBasHumalis', 'noeudHautHumalis', 'noeudEntierHumalis', 'geometrieHumalis', 'etatHumalis', 'ecrireEtatHumalis'];

/**
 * Metal n'a pas de tampon global : chaque fonction du noyau reçoit les ressources en premier paramètre (`R`), et
 * chaque appel à une fonction du noyau ou à une porte le lui passe.
 */
function versMetal(source: string): string {
  const fonctions = [...source.matchAll(/fn\s+(\w+)\s*\(/g)].map((m) => m[1]!);
  const noms = new Set([...fonctions, ...PORTES]);
  const avecDefinitions = source.replace(/fn\s+(\w+)\s*\(/g, (_, nom: string) => `fn ${nom}(R: RessourcesRefHumalis, `);
  const appels = avecDefinitions.replace(/(?<!fn\s)\b(\w+)\(/g, (tout, nom: string) => (noms.has(nom) ? `${nom}(R, ` : tout));
  return traduireNuanceur(appels, 'msl').replace(/RessourcesRefHumalis R/g, 'thread const RessourcesHumalis& R');
}

/**
 * Le noyau WGSL complet (WebGPU) : quatre liaisons (réglages, nœuds, géométrie, grille), points d'entrée `rayons` (un
 * fil par rayon de la tranche : `nombre` × `rayons` fils) et `principal` (un fil par sonde, lancé après).
 */
export function wgslSuitSoleil(): string {
  return `struct NoeudHumalis { bas: vec3f, a: i32, haut: vec3f, b: i32 };
@group(0) @binding(0) var<uniform> reglages: array<vec4f, ${REGLAGES_SUIT}>;
@group(0) @binding(1) var<storage, read> noeuds: array<NoeudHumalis>;
@group(0) @binding(2) var<storage, read> geometrie: array<f32>;
@group(0) @binding(3) var<storage, read_write> etat: array<f32>;
fn reglageHumalis(k: i32) -> vec4f { return reglages[k]; }
fn noeudBasHumalis(i: i32) -> vec3f { return noeuds[i].bas; }
fn noeudHautHumalis(i: i32) -> vec3f { return noeuds[i].haut; }
fn noeudEntierHumalis(i: i32, k: i32) -> i32 { if (k == 0) { return noeuds[i].a; } return noeuds[i].b; }
fn geometrieHumalis(k: i32) -> f32 { return geometrie[k]; }
fn etatHumalis(k: i32) -> f32 { return etat[k]; }
fn ecrireEtatHumalis(k: i32, v: f32) { etat[k] = v; }
${traduireNuanceur(SOURCE_SUIT, 'wgsl')}
@compute @workgroup_size(${GROUPE_SUIT})
fn rayons(@builtin(global_invocation_id) id: vec3u) {
  let rang: i32 = i32(id.x);
  if (rang >= i32(reglages[4].y) * i32(reglages[4].z)) {
    return;
  }
  let fait: f32 = rayonSondeHumalis(rang);
}
@compute @workgroup_size(${GROUPE_SUIT})
fn principal(@builtin(global_invocation_id) id: vec3u) {
  let rang: i32 = i32(id.x);
  if (rang >= i32(reglages[4].y)) {
    return;
  }
  let s: i32 = (i32(reglages[4].x) + rang) % i32(reglages[1].w);
  let fait: f32 = mettreAJourSondeHumalis(s, rang);
}
`;
}

/** La source GLSL ES 3.10 du noyau, avec le corps de `main` donné (un programme par point d'entrée). */
function glslNoyau(principal: string): string {
  return `#version 310 es
precision highp float;
precision highp int;
layout(local_size_x = ${GROUPE_SUIT}) in;
struct NoeudHumalis { vec3 bas; int a; vec3 haut; int b; };
layout(std140, binding = 2) uniform ReglagesSuitHumalis { vec4 reglages[${REGLAGES_SUIT}]; };
layout(std430, binding = 1) readonly buffer NoeudsHumalis { NoeudHumalis noeuds[]; };
layout(std430, binding = 2) readonly buffer GeometrieHumalis { float geometrie[]; };
layout(std430, binding = 3) buffer EtatHumalis { float etat[]; };
vec4 reglageHumalis(int k) { return reglages[k]; }
vec3 noeudBasHumalis(int i) { return noeuds[i].bas; }
vec3 noeudHautHumalis(int i) { return noeuds[i].haut; }
int noeudEntierHumalis(int i, int k) { return k == 0 ? noeuds[i].a : noeuds[i].b; }
float geometrieHumalis(int k) { return geometrie[k]; }
float etatHumalis(int k) { return etat[k]; }
void ecrireEtatHumalis(int k, float v) { etat[k] = v; }
${traduireNuanceur(SOURCE_SUIT, 'glsl')}
void main() {
${principal}
}
`;
}

/**
 * Le noyau des sondes en GLSL ES 3.10 (OpenGL ES 3.1, Android), un fil par sonde : réglages en bloc std140 (liaison 2 :
 * la 0 est celle des os), nœuds, géométrie et grille en tampons std430 (liaisons 1, 2, 3 : trois tampons, sous le
 * minimum de quatre garanti par OpenGL ES 3.1).
 */
export function glslSuitSoleil(): string {
  return glslNoyau(`  int rang = int(gl_GlobalInvocationID.x);
  if (rang >= int(reglages[4].y)) return;
  int s = (int(reglages[4].x) + rang) % int(reglages[1].w);
  float fait = mettreAJourSondeHumalis(s, rang);`);
}

/** Le noyau des rayons en GLSL ES 3.10, un fil par rayon de la tranche (mêmes liaisons), lancé avant celui des sondes. */
export function glslRayonsSuitSoleil(): string {
  return glslNoyau(`  int rang = int(gl_GlobalInvocationID.x);
  if (rang >= int(reglages[4].y) * int(reglages[4].z)) return;
  float fait = rayonSondeHumalis(rang);`);
}

/**
 * La recopie de la tranche refaite dans les trois textures 3D des sondes (GLSL ES 3.10) : images rgba16f aux liaisons
 * 0, 1, 2 (les textures sont créées par glTexStorage3D, seule forme qu'une image accepte).
 */
export function glslCopieSondes(): string {
  return `#version 310 es
precision highp float;
precision highp int;
precision highp image3D;
layout(local_size_x = ${GROUPE_SUIT}) in;
layout(std140, binding = 2) uniform ReglagesSuitHumalis { vec4 reglages[${REGLAGES_SUIT}]; };
layout(std430, binding = 3) readonly buffer EtatHumalis { float etat[]; };
layout(rgba16f, binding = 0) writeonly uniform highp image3D sondes0;
layout(rgba16f, binding = 1) writeonly uniform highp image3D sondes1;
layout(rgba16f, binding = 2) writeonly uniform highp image3D sondes2;
void main() {
  int rang = int(gl_GlobalInvocationID.x);
  if (rang >= int(reglages[4].y)) return;
  int total = int(reglages[1].w);
  int s = (int(reglages[4].x) + rang) % total;
  int nx = int(reglages[1].x);
  int ny = int(reglages[1].y);
  ivec3 p = ivec3(s % nx, (s / nx) % ny, s / (nx * ny));
  int o = s * 12;
  imageStore(sondes0, p, vec4(etat[o], etat[o + 1], etat[o + 2], etat[o + 3]));
  imageStore(sondes1, p, vec4(etat[o + 4], etat[o + 5], etat[o + 6], etat[o + 7]));
  imageStore(sondes2, p, vec4(etat[o + 8], etat[o + 9], etat[o + 10], etat[o + 11]));
}
`;
}

/**
 * Les noyaux et la recopie en MSL (Metal) : tampons 0 (réglages), 1 (nœuds), 2 (géométrie), 3 (grille) ; la recopie
 * écrit les textures 0, 1, 2. Points d'entrée `rayonsSuitSoleilHumalis` (un fil par rayon de la tranche),
 * `suitSoleilHumalis` (un fil par sonde) et `copieSondesHumalis`.
 */
export function mslSuitSoleil(): string {
  return `#include <metal_stdlib>
using namespace metal;
struct NoeudHumalis { packed_float3 bas; int a; packed_float3 haut; int b; };
struct RessourcesHumalis {
  constant float4* reglages;
  device const NoeudHumalis* noeuds;
  device const float* geometrie;
  device float* etat;
};
static float4 reglageHumalis(thread const RessourcesHumalis& R, int k) { return R.reglages[k]; }
static float3 noeudBasHumalis(thread const RessourcesHumalis& R, int i) { return float3(R.noeuds[i].bas); }
static float3 noeudHautHumalis(thread const RessourcesHumalis& R, int i) { return float3(R.noeuds[i].haut); }
static int noeudEntierHumalis(thread const RessourcesHumalis& R, int i, int k) { return k == 0 ? R.noeuds[i].a : R.noeuds[i].b; }
static float geometrieHumalis(thread const RessourcesHumalis& R, int k) { return R.geometrie[k]; }
static float etatHumalis(thread const RessourcesHumalis& R, int k) { return R.etat[k]; }
static void ecrireEtatHumalis(thread const RessourcesHumalis& R, int k, float v) { R.etat[k] = v; }
${traduireNuanceur(ECLAIRAGE + ATMOSPHERE, 'msl')}
${versMetal(NOYAU_SUIT)}
kernel void rayonsSuitSoleilHumalis(
  constant float4* reglages [[buffer(0)]],
  device const NoeudHumalis* noeuds [[buffer(1)]],
  device const float* geometrie [[buffer(2)]],
  device float* etat [[buffer(3)]],
  uint id [[thread_position_in_grid]]
) {
  int rang = int(id);
  if (rang >= int(reglages[4].y) * int(reglages[4].z)) return;
  RessourcesHumalis R = { reglages, noeuds, geometrie, etat };
  float fait = rayonSondeHumalis(R, rang);
  (void)fait;
}
kernel void suitSoleilHumalis(
  constant float4* reglages [[buffer(0)]],
  device const NoeudHumalis* noeuds [[buffer(1)]],
  device const float* geometrie [[buffer(2)]],
  device float* etat [[buffer(3)]],
  uint id [[thread_position_in_grid]]
) {
  int rang = int(id);
  if (rang >= int(reglages[4].y)) return;
  int s = (int(reglages[4].x) + rang) % int(reglages[1].w);
  RessourcesHumalis R = { reglages, noeuds, geometrie, etat };
  float fait = mettreAJourSondeHumalis(R, s, rang);
  (void)fait;
}
kernel void copieSondesHumalis(
  constant float4* reglages [[buffer(0)]],
  device const float* etat [[buffer(3)]],
  texture3d<float, access::write> sondes0 [[texture(0)]],
  texture3d<float, access::write> sondes1 [[texture(1)]],
  texture3d<float, access::write> sondes2 [[texture(2)]],
  uint id [[thread_position_in_grid]]
) {
  int rang = int(id);
  if (rang >= int(reglages[4].y)) return;
  int s = (int(reglages[4].x) + rang) % int(reglages[1].w);
  int nx = int(reglages[1].x);
  int ny = int(reglages[1].y);
  uint3 p = uint3(uint(s % nx), uint((s / nx) % ny), uint(s / (nx * ny)));
  int o = s * 12;
  sondes0.write(float4(etat[o], etat[o + 1], etat[o + 2], etat[o + 3]), p);
  sondes1.write(float4(etat[o + 4], etat[o + 5], etat[o + 6], etat[o + 7]), p);
  sondes2.write(float4(etat[o + 8], etat[o + 9], etat[o + 10], etat[o + 11]), p);
}
`;
}

/**
 * Les noyaux et la recopie en HLSL `cs_5_0` (Direct3D 11, niveau 11_0) : réglages en b0, nœuds en t0, géométrie en t1,
 * grille en u0 ; la recopie écrit les textures u1, u2, u3 (R16G16B16A16_FLOAT). Points d'entrée `rayonsSuit` (un fil
 * par rayon de la tranche), `suitSoleil` (un fil par sonde) et `copieSondes`.
 */
export function hlslSuitSoleil(): string {
  return `struct NoeudHumalis { float3 bas; int a; float3 haut; int b; };
cbuffer ReglagesSuitHumalis : register(b0) { float4 reglages[${REGLAGES_SUIT}]; };
StructuredBuffer<NoeudHumalis> noeuds : register(t0);
StructuredBuffer<float> geometrie : register(t1);
RWStructuredBuffer<float> etat : register(u0);
RWTexture3D<float4> sondes0 : register(u1);
RWTexture3D<float4> sondes1 : register(u2);
RWTexture3D<float4> sondes2 : register(u3);
float4 reglageHumalis(int k) { return reglages[k]; }
float3 noeudBasHumalis(int i) { return noeuds[i].bas; }
float3 noeudHautHumalis(int i) { return noeuds[i].haut; }
int noeudEntierHumalis(int i, int k) { return k == 0 ? noeuds[i].a : noeuds[i].b; }
float geometrieHumalis(int k) { return geometrie[k]; }
float etatHumalis(int k) { return etat[k]; }
void ecrireEtatHumalis(int k, float v) { etat[k] = v; }
${traduireNuanceur(SOURCE_SUIT, 'hlsl')}
[numthreads(${GROUPE_SUIT}, 1, 1)]
void rayonsSuit(uint3 id : SV_DispatchThreadID) {
  int rang = int(id.x);
  if (rang >= int(reglages[4].y) * int(reglages[4].z)) return;
  float fait = rayonSondeHumalis(rang);
}
[numthreads(${GROUPE_SUIT}, 1, 1)]
void suitSoleil(uint3 id : SV_DispatchThreadID) {
  int rang = int(id.x);
  if (rang >= int(reglages[4].y)) return;
  int s = (int(reglages[4].x) + rang) % int(reglages[1].w);
  float fait = mettreAJourSondeHumalis(s, rang);
}
[numthreads(${GROUPE_SUIT}, 1, 1)]
void copieSondes(uint3 id : SV_DispatchThreadID) {
  int rang = int(id.x);
  if (rang >= int(reglages[4].y)) return;
  int s = (int(reglages[4].x) + rang) % int(reglages[1].w);
  int nx = int(reglages[1].x);
  int ny = int(reglages[1].y);
  uint3 p = uint3(uint(s % nx), uint((s / nx) % ny), uint(s / (nx * ny)));
  int o = s * 12;
  sondes0[p] = float4(etat[o], etat[o + 1], etat[o + 2], etat[o + 3]);
  sondes1[p] = float4(etat[o + 4], etat[o + 5], etat[o + 6], etat[o + 7]);
  sondes2[p] = float4(etat[o + 8], etat[o + 9], etat[o + 10], etat[o + 11]);
}
`;
}
