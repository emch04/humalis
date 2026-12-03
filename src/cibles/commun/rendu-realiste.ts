/**
 * Le palier R2 du rendu réaliste (phrases 63 à 66) : l'image de cinéma, ajoutée après la scène.
 *
 * Avec « rendu realiste », la scène est dessinée en haute dynamique (texture RGBA16F, lumière linéaire), puis des
 * passes d'image la finissent : ombre de contact, lissage temporel, exposition automatique, mise au point, halo,
 * puis la finition (exposition, rendu filmique AgX, étalonnage, tramage). Le calcul de chaque passe est écrit une
 * seule fois ici, dans le sous-ensemble de WGSL de `nuanceurs.ts`, et traduit en GLSL ES 3.00 (WebGL 2, OpenGL ES
 * 3.0), MSL (Metal) et HLSL (Direct3D 11) ; seules les portes (textures, entrées, sorties) s'écrivent par langue.
 *
 * Une scène sans « rendu realiste » garde exactement son rendu et son coût : tout ce qui sert ici est derrière les
 * points d'accroche `// @realiste`, retirés à l'écriture quand aucune scène de l'application ne l'emploie.
 */
import type { NoeudVue } from '../../ri/types.js';
import { scenesDe } from '../../ri/jeux.js';
import { GLSL_CIEL_PIXELS, GLSL_COPIE_PIXELS, GLSL_COPIE_SOMMETS, GLSL_PIXELS, GLSL_PIXELS_R1, traduireNuanceur, type LangueNuanceur } from './nuanceurs.js';

// ─── Les réglages communs ───

/** Les crans de la résolution du rendu (part de la taille de l'écran). */
export const CRANS_RESOLUTION = [1, 0.9, 0.8, 0.7] as const;
/** Au-dessus de cette durée moyenne (ms), les 60 images par seconde sont manquées de 10 % : un cran de moins. */
export const SEUIL_BAISSE_MS = 18.4;
/** Sous cette durée moyenne (ms), l'image tient 60 images par seconde (marge de l'horloge). */
export const SEUIL_TENUE_MS = 17.6;
/** La lenteur doit durer une demi-seconde avant de baisser ; la tenue, 3 s avant de remonter (doublée à chaque échec, 30 s au plus). */
export const DUREE_BAISSE_MS = 500;
export const ATTENTE_REMONTEE_MS = 3000;
export const ATTENTE_REMONTEE_MAX_MS = 30000;

/** Le halo : force par défaut (0 à 1) et part de l'image qu'il prend à force 1. */
export const HALO_DEFAUT = 0.4;
export const HALO_PART = 0.15;
/** L'ombre de contact : son rayon (m) et sa force dans l'image. */
export const RAYON_CONTACT = 0.5;
export const FORCE_CONTACT = 0.85;
/** Le flou de la mise au point quand il n'est pas écrit. */
export const FLOU_DEFAUT = 0.5;
/** Le lissage : la part de l'image courante dans l'historique. */
export const MELANGE_LISSAGE = 0.1;
/** La taille de la première réduction de la luminance (exposition automatique) : 64 → 16 → 4 → 1. */
export const TAILLE_LUMINANCE = 64;

/** Le décalage du lissage : 8 positions de la suite de Halton (bases 2 et 3), centrées, en pixels. */
export const DECALAGES_LISSAGE: readonly (readonly [number, number])[] = (() => {
  const halton = (i: number, base: number) => {
    let f = 1;
    let r = 0;
    while (i > 0) {
      f /= base;
      r += f * (i % base);
      i = Math.floor(i / base);
    }
    return r;
  };
  return Array.from({ length: 8 }, (_, k) => [halton(k + 1, 2) - 0.5, halton(k + 1, 3) - 0.5] as const);
})();

/** Vrai si au moins une scène de l'application a « rendu realiste ». */
export function emploieLeRenduRealiste(application: { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  for (const e of [...application.ecrans, ...(application.composants ?? [])]) {
    for (const s of scenesDe(e.vue)) if (s.realiste) return true;
  }
  return false;
}

/**
 * Les points d'accroche du rendu réaliste dans les moteurs :
 * - `// @realiste:debut` … `// @realiste:fin` et les lignes finies par `// @realiste` : gardés seulement avec lui ;
 * - les lignes finies par `// @!realiste` : gardées seulement sans lui (la ligne d'avant, à l'identique).
 */
export function filtrerRealiste(source: string, actif: boolean): string {
  const sortie: string[] = [];
  let dansBloc = false;
  for (const ligne of source.split('\n')) {
    const net = ligne.trim();
    if (net === '// @realiste:debut') { dansBloc = true; continue; }
    if (net === '// @realiste:fin') { dansBloc = false; continue; }
    if (dansBloc) { if (actif) sortie.push(ligne); continue; }
    if (ligne.endsWith(' // @realiste')) { if (actif) sortie.push(ligne.slice(0, -' // @realiste'.length)); continue; }
    if (ligne.endsWith(' // @!realiste')) { if (!actif) sortie.push(ligne.slice(0, -' // @!realiste'.length)); continue; }
    sortie.push(ligne);
  }
  return sortie.join('\n');
}

/** Les durées de chaque passe (ms) et la résolution du rendu, pour la 4ᵉ ligne du bandeau des mesures. */
export interface DureesEffets {
  echelle: number;
  sceneMs: number;
  contactMs?: number;
  /** Les reflets à l'écran (palier R3, ordinateur). */
  ecranMs?: number;
  lissageMs?: number;
  expositionMs?: number;
  haloMs?: number;
  miseAuPointMs?: number;
  finitionMs?: number;
}

/** « Réaliste 90 % · scène 4,1 · contact 0,6 · … · finition 0,3 ms » (seulement les effets allumés). */
export function texteEffets(d: DureesEffets): string {
  const v = (n: number) => n.toFixed(1).replace('.', ',');
  const morceaux = [`Réaliste ${Math.round(d.echelle * 100)} %`, `scène ${v(d.sceneMs)}`];
  for (const [nom, ms] of [['contact', d.contactMs], ['reflets écran', d.ecranMs], ['lissage', d.lissageMs], ['exposition', d.expositionMs], ['halo', d.haloMs], ['mise au point', d.miseAuPointMs], ['finition', d.finitionMs]] as const) {
    if (ms !== undefined) morceaux.push(`${nom} ${v(ms)}`);
  }
  return `${morceaux.join(' · ')} ms`;
}

// ─── La scène en haute dynamique ───

/** La lumière linéaire, sans compression (le ciel en haute dynamique). */
const LINEAIRE = `
fn lineaireHumalis(c: vec3f) -> vec3f {
  return max(c, vec3f(0.0, 0.0, 0.0));
}
`;

function remplacerChaque(source: string, avant: string, apres: string): string {
  if (!source.includes(avant)) throw new Error(`nuanceur haute dynamique : passage introuvable : ${avant}`);
  return source.split(avant).join(apres);
}

/**
 * La variante « haute dynamique » d'un programme (GLSL, MSL ou HLSL), tirée de celui d'avant :
 * - `finirAtmosphereHumalis(c, …)` devient `brouillardHumalis(c, …)` (le brouillard reste, sans compression ni gamma) ;
 * - `(finirHumalis(` devient `(lineaireHumalis(` dans le ciel.
 * Un passage absent lève une erreur à la compilation de Humalis (le programme d'avant a changé sans sa variante).
 */
export function versHauteDynamique(source: string, quoi: 'pixels' | 'ciel' | 'tout'): string {
  let s = source;
  if (quoi !== 'ciel') s = remplacerChaque(s, 'finirAtmosphereHumalis(c,', 'brouillardHumalis(c,');
  if (quoi !== 'pixels') {
    s = remplacerChaque(s, '(finirHumalis(', '(lineaireHumalis(');
    const def = /\b(vec3|float3) decoderRgbmHumalis\(/.exec(s);
    if (!def) throw new Error('nuanceur haute dynamique : passage introuvable : decoderRgbmHumalis');
    const langue: LangueNuanceur = def[1] === 'vec3' ? 'glsl' : /\bfloat4x4\b[\s\S]*\bmul\(/.test(s) || /SV_TARGET|SV_Target/.test(s) ? 'hlsl' : 'msl';
    s = s.slice(0, def.index) + traduireNuanceur(LINEAIRE, langue).trimStart() + s.slice(def.index);
  }
  return s;
}

/** Les programmes de la scène en haute dynamique (WebGL 2 et OpenGL ES 3.0). */
export const GLSL_PIXELS_HD = versHauteDynamique(GLSL_PIXELS, 'pixels');
export const GLSL_PIXELS_R1_HD = versHauteDynamique(GLSL_PIXELS_R1, 'pixels');
export const GLSL_CIEL_PIXELS_HD = versHauteDynamique(GLSL_CIEL_PIXELS, 'ciel');

/** La recopie d'une vue de dessus dessinée en haute dynamique : Reinhard puis gamma, son image d'avant (sans brouillard). */
const FINIR = `
fn finirHumalis(c: vec3f) -> vec3f {
  let positif: vec3f = max(c, vec3f(0.0, 0.0, 0.0));
  let t: vec3f = positif / (positif + vec3f(1.0, 1.0, 1.0));
  return pow(t, vec3f(0.4545454, 0.4545454, 0.4545454));
}
`;
export const GLSL_COPIE_PIXELS_HD = (() => {
  let s = remplacerChaque(GLSL_COPIE_PIXELS, 'out vec4 sortie;', `out vec4 sortie;${traduireNuanceur(FINIR, 'glsl')}`);
  s = remplacerChaque(s, 'sortie = vec4(texture(uImage, vUv).rgb, 1.0);', 'sortie = vec4(finirHumalis(texture(uImage, vUv).rgb), 1.0);');
  return s;
})();
/** Le même calcul, pour les portes Metal et HLSL de la recopie. */
export const FINIR_COPIE = FINIR;

// ─── Le calcul des passes, écrit une fois ───

/**
 * Les fonctions des passes d'image (sous-ensemble de WGSL, traduit par `traduireNuanceur`). Les positions sont dans
 * l'espace de la vue (caméra à l'origine, regard vers −z, comme `regarder` sur les quatre cibles).
 */
export const REALISTE = `
fn luminanceHumalis(c: vec3f) -> f32 {
  return dot(c, vec3f(0.2126, 0.7152, 0.0722));
}

fn bruitHumalis(pixel: vec2f, image: f32) -> f32 {
  let p: vec2f = pixel + vec2f(image * 5.588238, image * 5.588238);
  return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715))));
}

fn spiraleHumalis(i: f32, nombre: f32, angle: f32) -> vec2f {
  let r: f32 = sqrt((i + 0.5) / nombre);
  let t: f32 = i * 2.39996323 + angle;
  return vec2f(cos(t) * r, sin(t) * r);
}

fn normaleProfondeurHumalis(p: vec3f, gauche: vec3f, droite: vec3f, bas: vec3f, haut: vec3f) -> vec3f {
  var dx: vec3f = droite - p;
  if (abs(p.z - gauche.z) < abs(droite.z - p.z)) {
    dx = p - gauche;
  }
  var dy: vec3f = haut - p;
  if (abs(p.z - bas.z) < abs(haut.z - p.z)) {
    dy = p - bas;
  }
  let c: vec3f = cross(dx, dy);
  let l: f32 = length(c);
  if (l < 0.0000001) {
    return vec3f(0.0, 0.0, 1.0);
  }
  var n: vec3f = c / l;
  if (dot(n, p) > 0.0) {
    n = n * -1.0;
  }
  return n;
}

fn contactEchantillonHumalis(p: vec3f, n: vec3f, q: vec3f, rayon: f32) -> f32 {
  let v: vec3f = q - p;
  let vv: f32 = dot(v, v);
  let vn: f32 = dot(v, n);
  let attenuation: f32 = clamp(1.0 - vv / (rayon * rayon * 4.0), 0.0, 1.0);
  return max(vn - 0.004 * abs(p.z), 0.0) / (vv + 0.01) * attenuation;
}

fn contactHumalis(somme: f32, nombre: f32, force: f32) -> f32 {
  return clamp(1.0 - force * somme / nombre, 0.0, 1.0);
}

fn compresserHumalis(c: vec3f) -> vec3f {
  return c / (1.0 + luminanceHumalis(c));
}

fn decompresserHumalis(c: vec3f) -> vec3f {
  return c / max(1.0 - luminanceHumalis(c), 0.0001);
}

fn versYcocgHumalis(c: vec3f) -> vec3f {
  return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25)));
}

fn depuisYcocgHumalis(c: vec3f) -> vec3f {
  return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z);
}

fn bornerHistoriqueHumalis(historique: vec3f, mini: vec3f, maxi: vec3f) -> vec3f {
  let centre: vec3f = (mini + maxi) * 0.5;
  let demi: vec3f = (maxi - mini) * 0.5 + vec3f(0.0001, 0.0001, 0.0001);
  let d: vec3f = historique - centre;
  let u: vec3f = abs(d / demi);
  let m: f32 = max(u.x, max(u.y, u.z));
  if (m > 1.0) {
    return centre + d / m;
  }
  return historique;
}

fn reprojeterHumalis(invVueProj: mat4x4f, vueProjPrec: mat4x4f, ndc: vec3f) -> vec2f {
  let h: vec4f = vec4f(ndc, 1.0);
  let monde: vec4f = mulMat4(invVueProj, h);
  let m: vec4f = monde / monde.w;
  let avant: vec4f = mulMat4(vueProjPrec, m);
  // Derrière la caméra d'avant (rotation rapide, changement de plan) : hors écran, donc l'historique est rejeté.
  if (avant.w <= 0.0001) {
    return vec2f(2.0, 2.0);
  }
  return avant.xy / avant.w;
}

fn expositionCibleHumalis(logMoyen: f32, compensation: f32) -> f32 {
  let l: f32 = clamp(logMoyen, -16.0, 16.0);
  var ecart: f32 = 0.0;
  if (l < -5.5) {
    ecart = (-5.5 - l) * 0.7;
  }
  if (l > -1.0) {
    ecart = (-1.0 - l) * 0.7;
  }
  return exp2(clamp(ecart, -3.0, 3.0)) * compensation;
}

fn poidsCentreHumalis(uv: vec2f) -> f32 {
  let d: vec2f = uv - vec2f(0.5, 0.5);
  return clamp(1.0 - dot(d, d) * 2.2, 0.15, 1.0);
}

fn adapterExpositionHumalis(avant: f32, cible: f32, dt: f32) -> f32 {
  var vitesse: f32 = 1.2;
  if (cible < avant) {
    vitesse = 3.0;
  }
  let a: f32 = log2(max(avant, 0.00001));
  let b: f32 = log2(max(cible, 0.00001));
  return exp2(a + (b - a) * (1.0 - exp2(-dt * vitesse * 1.442695)));
}

fn cercleConfusionHumalis(distance: f32, nette: f32, flou: f32) -> f32 {
  let ecart: f32 = abs(1.0 - nette / max(distance, 0.001));
  return clamp(ecart * (0.25 + 1.75 * flou), 0.0, 1.0);
}

fn poidsFlouHumalis(cocEchantillon: f32, cocCentre: f32, rayon: f32, devant: f32) -> f32 {
  var c: f32 = min(cocEchantillon, cocCentre);
  if (devant > 0.5) {
    c = cocEchantillon;
  }
  return clamp((c - rayon) * 6.0 + 0.5, 0.0, 1.0);
}

fn moyenneKarisHumalis(a: vec3f, b: vec3f, c: vec3f, d: vec3f) -> vec4f {
  let m: vec3f = (a + b + c + d) * 0.25;
  let w: f32 = 1.0 / (1.0 + luminanceHumalis(m));
  return vec4f(m * w, w);
}

fn descenteHaloHumalis(a: vec3f, b: vec3f, c: vec3f, d: vec3f, e: vec3f, f: vec3f, g: vec3f, h: vec3f, i: vec3f, j: vec3f, k: vec3f, l: vec3f, m: vec3f, premier: f32) -> vec3f {
  if (premier > 0.5) {
    let g0: vec4f = moyenneKarisHumalis(j, k, l, m) * 0.5;
    let g1: vec4f = moyenneKarisHumalis(a, b, d, e) * 0.125;
    let g2: vec4f = moyenneKarisHumalis(b, c, e, f) * 0.125;
    let g3: vec4f = moyenneKarisHumalis(d, e, g, h) * 0.125;
    let g4: vec4f = moyenneKarisHumalis(e, f, h, i) * 0.125;
    let s: vec4f = g0 + g1 + g2 + g3 + g4;
    return s.xyz / max(s.w, 0.0001);
  }
  return e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
}

fn remonteeHaloHumalis(a: vec3f, b: vec3f, c: vec3f, d: vec3f, e: vec3f, f: vec3f, g: vec3f, h: vec3f, i: vec3f) -> vec3f {
  return (e * 4.0 + (b + d + f + h) * 2.0 + (a + c + g + i)) * 0.0625;
}

fn agxContrasteHumalis(x: vec3f) -> vec3f {
  let x2: vec3f = x * x;
  let x4: vec3f = x2 * x2;
  return x4 * x2 * 15.5 - x4 * x * 40.14 + x4 * 31.96 - x2 * x * 6.868 + x2 * 0.4298 + x * 0.1191 - vec3f(0.00232, 0.00232, 0.00232);
}

fn agxHumalis(couleur: vec3f) -> vec3f {
  let c: vec3f = max(couleur, vec3f(0.0, 0.0, 0.0));
  let v: vec3f = vec3f(0.842479062253094, 0.0423282422610123, 0.0423756549057051) * c.x + vec3f(0.0784335999999992, 0.878468636469772, 0.0784336) * c.y + vec3f(0.0792237451477643, 0.0791661274605434, 0.879142973793104) * c.z;
  let l: vec3f = clamp(log2(max(v, vec3f(0.0000000001, 0.0000000001, 0.0000000001))), vec3f(-12.47393, -12.47393, -12.47393), vec3f(4.026069, 4.026069, 4.026069));
  let n: vec3f = (l + vec3f(12.47393, 12.47393, 12.47393)) / 16.499999;
  let k: vec3f = agxContrasteHumalis(n);
  let s: vec3f = vec3f(1.19687900512017, -0.0528968517574562, -0.0529716355144438) * k.x + vec3f(-0.0980208811401368, 1.15190312990417, -0.0980434501171241) * k.y + vec3f(-0.0990297440797205, -0.0989611768448433, 1.15107367264116) * k.z;
  return clamp(s, vec3f(0.0, 0.0, 0.0), vec3f(1.0, 1.0, 1.0));
}

fn coordEtalonnageHumalis(c: vec3f, taille: f32) -> vec3f {
  let echelle: f32 = (taille - 1.0) / taille;
  let decalage: f32 = 0.5 / taille;
  return c * echelle + vec3f(decalage, decalage, decalage);
}
`;

const FONCTIONS_GLSL = traduireNuanceur(REALISTE, 'glsl');

/** Le triangle plein écran des passes (le même que la recopie des vues de dessus). */
export const GLSL_PLEIN_ECRAN = GLSL_COPIE_SOMMETS;

const ENTETE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 sortie;
`;

/** La position dans l'espace de la vue, relue dans la profondeur (OpenGL : z de −1 à 1). */
const POSITION_VUE_GLSL = `
vec3 positionVue(vec2 uv) {
  float d = texture(uProfondeur, uv).r;
  vec4 v = uInvProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return v.xyz / v.w;
}
`;

/** Les portes GLSL ES 3.00 de chaque passe (WebGL 2 et OpenGL ES 3.0). */
export const GLSL_REALISTE = {
  /** L'ombre de contact : 8 échantillons dans un disque de RAYON_CONTACT mètres, tournés à chaque pixel et chaque image. */
  contact: `${ENTETE}uniform sampler2D uProfondeur;
uniform mat4 uInvProj;
uniform vec2 uTexelProf;
uniform float uEchelleRayon;
uniform float uImage;
${FONCTIONS_GLSL}${POSITION_VUE_GLSL}
void main() {
  float d = texture(uProfondeur, vUv).r;
  if (d >= 1.0) { sortie = vec4(1.0); return; }
  vec3 p = positionVue(vUv);
  vec3 n = normaleProfondeurHumalis(p, positionVue(vUv - vec2(uTexelProf.x, 0.0)), positionVue(vUv + vec2(uTexelProf.x, 0.0)), positionVue(vUv - vec2(0.0, uTexelProf.y)), positionVue(vUv + vec2(0.0, uTexelProf.y)));
  float rayonPx = min(${RAYON_CONTACT.toFixed(2)} * uEchelleRayon / max(-p.z, 0.1), 0.12 / uTexelProf.y);
  float angle = bruitHumalis(gl_FragCoord.xy, uImage) * 6.2831853;
  float somme = 0.0;
  for (int i = 0; i < 8; i++) {
    vec2 o = spiraleHumalis(float(i), 8.0, angle) * rayonPx * uTexelProf;
    somme += contactEchantillonHumalis(p, n, positionVue(vUv + o), ${RAYON_CONTACT.toFixed(2)});
  }
  sortie = vec4(vec3(contactHumalis(somme, 8.0, 1.6)), 1.0);
}
`,
  /** Le lissage : l'image courante (et son ombre de contact), l'historique reprojeté et borné par le voisinage. */
  lissage: `${ENTETE}uniform sampler2D uCouleur;
uniform sampler2D uContact;
uniform sampler2D uProfondeur;
uniform sampler2D uHistorique;
uniform mat4 uInvVueProj;
uniform mat4 uVueProjPrec;
uniform vec2 uTexel;
uniform float uMelange;
uniform float uForceContact;
${FONCTIONS_GLSL}
vec4 echantillon(vec2 uv) {
  vec4 c = texture(uCouleur, uv);
  return vec4(c.rgb * mix(1.0, texture(uContact, uv).r, uForceContact), c.a);
}
void main() {
  vec4 courant = echantillon(vUv);
  vec3 cc = versYcocgHumalis(compresserHumalis(courant.rgb));
  vec3 mini = cc;
  vec3 maxi = cc;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      if (x == 0 && y == 0) continue;
      vec3 v = versYcocgHumalis(compresserHumalis(echantillon(vUv + vec2(float(x), float(y)) * uTexel).rgb));
      mini = min(mini, v);
      maxi = max(maxi, v);
    }
  }
  float d = texture(uProfondeur, vUv).r;
  vec2 avant = reprojeterHumalis(uInvVueProj, uVueProjPrec, vec3(vUv * 2.0 - 1.0, d * 2.0 - 1.0)) * 0.5 + 0.5;
  float melange = uMelange;
  if (avant.x < 0.0 || avant.y < 0.0 || avant.x > 1.0 || avant.y > 1.0) melange = 1.0;
  vec4 h = texture(uHistorique, avant);
  // Une remise à zéro, ou un historique illisible (une texture neuve n'est pas forcément à zéro) : l'image courante.
  if (melange > 0.999 || isnan(h.r) || isnan(h.g) || isnan(h.b) || isnan(h.a)) { sortie = courant; return; }
  vec3 hc = bornerHistoriqueHumalis(versYcocgHumalis(compresserHumalis(h.rgb)), mini, maxi);
  vec3 resultat = mix(hc, cc, melange);
  sortie = vec4(decompresserHumalis(depuisYcocgHumalis(resultat)), mix(h.a, courant.a, melange));
}
`,
  /** La luminance (log₂) de l'image, réduite à 64 × 64. */
  luminance: `${ENTETE}uniform sampler2D uSource;
${FONCTIONS_GLSL}
void main() {
  float s = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(float(i & 1) - 0.5, float(i >> 1) - 0.5) * (0.5 / ${TAILLE_LUMINANCE.toFixed(1)});
    s += clamp(log2(max(luminanceHumalis(texture(uSource, vUv + o).rgb), 0.00001)), -16.0, 16.0);
  }
  float w = poidsCentreHumalis(vUv);
  sortie = vec4(s * 0.25 * w, w, 0.0, 1.0);
}
`,
  /** Une réduction par 4 (16 texels par 4 lectures filtrées) : 64 → 16 → 4 → 1. */
  reduction: `${ENTETE}uniform sampler2D uSource;
uniform vec2 uTexelSource;
${FONCTIONS_GLSL}
void main() {
  vec2 s = texture(uSource, vUv + vec2(-1.0, -1.0) * uTexelSource).rg + texture(uSource, vUv + vec2(1.0, -1.0) * uTexelSource).rg + texture(uSource, vUv + vec2(-1.0, 1.0) * uTexelSource).rg + texture(uSource, vUv + vec2(1.0, 1.0) * uTexelSource).rg;
  sortie = vec4(s * 0.25, 0.0, 1.0);
}
`,
  /** L'exposition : la cible (clé 0,18) et l'adaptation de l'œil, sur la carte graphique (aucune relecture). */
  exposition: `${ENTETE}uniform sampler2D uLuminance;
uniform sampler2D uPrecedente;
uniform float uDt;
uniform float uReinit;
${FONCTIONS_GLSL}
void main() {
  vec2 l = texture(uLuminance, vec2(0.5)).rg;
  float cible = expositionCibleHumalis(l.r / max(l.g, 0.0001), 1.0);
  float e = uReinit > 0.5 ? cible : adapterExpositionHumalis(texture(uPrecedente, vec2(0.5)).r, cible, uDt);
  sortie = vec4(e, 0.0, 0.0, 1.0);
}
`,
  /** La mise au point : 16 échantillons en spirale, pondérés par le cercle de confusion ; alpha = cercle du centre. */
  miseAuPoint: `${ENTETE}uniform sampler2D uHistorique;
uniform sampler2D uProfondeur;
uniform mat4 uInvProj;
uniform vec2 uTexel;
uniform float uNette;
uniform float uFlou;
uniform float uRayonMax;
${FONCTIONS_GLSL}${POSITION_VUE_GLSL}
void main() {
  float dC = -positionVue(vUv).z;
  float cocC = cercleConfusionHumalis(dC, uNette, uFlou);
  vec3 somme = texture(uHistorique, vUv).rgb;
  float poids = 1.0;
  for (int i = 0; i < 16; i++) {
    vec2 s = spiraleHumalis(float(i), 16.0, 0.0);
    vec2 uv = vUv + s * uRayonMax * uTexel;
    float dS = -positionVue(uv).z;
    float w = poidsFlouHumalis(cercleConfusionHumalis(dS, uNette, uFlou), cocC, length(s), dS < dC ? 1.0 : 0.0);
    somme += texture(uHistorique, uv).rgb * w;
    poids += w;
  }
  sortie = vec4(somme / poids, cocC);
}
`,
  /** La descente du halo : 13 lectures (moyenne « Karis » au premier niveau, contre les scintillements). */
  haloDescente: `${ENTETE}uniform sampler2D uSource;
uniform vec2 uTexelSource;
uniform float uPremier;
${FONCTIONS_GLSL}
vec3 l(float x, float y) { return texture(uSource, vUv + vec2(x, y) * uTexelSource).rgb; }
void main() {
  sortie = vec4(descenteHaloHumalis(l(-2.0, 2.0), l(0.0, 2.0), l(2.0, 2.0), l(-2.0, 0.0), l(0.0, 0.0), l(2.0, 0.0), l(-2.0, -2.0), l(0.0, -2.0), l(2.0, -2.0), l(-1.0, 1.0), l(1.0, 1.0), l(-1.0, -1.0), l(1.0, -1.0), uPremier), 1.0);
}
`,
  /** La remontée du halo : une tente 3 × 3, ajoutée au niveau plus fin (mélange additif). */
  haloRemontee: `${ENTETE}uniform sampler2D uSource;
uniform vec2 uTexelSource;
${FONCTIONS_GLSL}
vec3 l(float x, float y) { return texture(uSource, vUv + vec2(x, y) * uTexelSource).rgb; }
void main() {
  sortie = vec4(remonteeHaloHumalis(l(-1.0, 1.0), l(0.0, 1.0), l(1.0, 1.0), l(-1.0, 0.0), l(0.0, 0.0), l(1.0, 0.0), l(-1.0, -1.0), l(0.0, -1.0), l(1.0, -1.0)), 1.0);
}
`,
  /** La finition : mise au point, halo, exposition, AgX, étalonnage, tramage. */
  finition: `${ENTETE}precision highp sampler3D;
uniform sampler2D uHistorique;
uniform sampler2D uFlou;
uniform sampler2D uHalo;
uniform sampler2D uExposition;
uniform sampler3D uEtalonnage;
uniform float uMiseAuPoint;
uniform float uForceHalo;
uniform float uNormeHalo;
uniform float uExpositionFixe;
uniform float uForceEtalonnage;
uniform float uTailleEtalonnage;
uniform float uImage;
${FONCTIONS_GLSL}
void main() {
  vec4 h = texture(uHistorique, vUv);
  vec3 c = h.rgb;
  if (uMiseAuPoint > 0.5) {
    vec4 f = texture(uFlou, vUv);
    c = mix(c, f.rgb, smoothstep(0.05, 0.5, f.a));
  }
  if (uForceHalo > 0.0) c = mix(c, texture(uHalo, vUv).rgb * uNormeHalo, uForceHalo);
  float e = uExpositionFixe > 0.0 ? uExpositionFixe : texture(uExposition, vec2(0.5)).r;
  vec3 v = agxHumalis(c * e);
  if (uForceEtalonnage > 0.0) v = mix(v, texture(uEtalonnage, coordEtalonnageHumalis(v, uTailleEtalonnage)).rgb, uForceEtalonnage);
  v += vec3((bruitHumalis(gl_FragCoord.xy, uImage) - 0.5) / 255.0);
  sortie = vec4(v, h.a);
}
`,
} as const;

/** Les noms des passes, dans l'ordre de la chaîne. */
export const PASSES_REALISTE = Object.keys(GLSL_REALISTE) as (keyof typeof GLSL_REALISTE)[];
