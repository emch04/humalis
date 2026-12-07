/**
 * L'éclairage du moteur de Humalis dans Godot (cible Godot, étape G7) : les nuanceurs qui donnent dans Godot la lumière
 * du web, des appareils et du bureau (décision du responsable : la même lumière partout, la lumière ambiante sur les
 * métaux comprise — la boule chromée du garage n'est plus noire).
 *
 * Le calcul n'est pas réécrit : c'est celui du moteur (src/cibles/commun/nuanceurs.ts, ECLAIRAGE, ATMOSPHERE,
 * MATERIAU_RICHE, MATIERE, et l'eau, le vent), traduit en GLSL par `traduireNuanceur`, que le langage des nuanceurs de
 * Godot lit tel quel. Seules les portes s'écrivent ici :
 * - la matière (couleur × image^2,2, métal et rugosité de la carte, relief par les dérivées de l'écran, matériau de
 *   pente, lueur, occlusion, découpe et mélange) est lue dans `fragment()`, comme le moteur la lit ;
 * - la lumière ambiante passe par Godot (sa couleur est celle du moteur, l'albédo est la couleur de base, le métal de
 *   Godot vaut 0) : Godot calcule alors exactement `ambiante × base`, comme le moteur, et l'occlusion la module ;
 * - le soleil est la `DirectionalLight3D` de la scène : `light()` applique la lumière du moteur (GGX, Smith, Schlick)
 *   à sa couleur (Godot multiplie déjà l'énergie par π : force / π × π) et à son ombre (`ATTENUATION`) ;
 * - les lampes (au plus 8, comme le moteur) sont calculées dans `fragment()` avec la décroissance du moteur
 *   (`attenuationHumalis`), d'après les variables globales de la scène ; les `OmniLight3D` restent dans la scène pour
 *   l'éditeur ;
 * - les reflets du ciel (`refletEnvironnementHumalis` : le ciel physique × 0,45, ou le ciel en image) et la lueur sont
 *   ajoutés comme une émission ;
 * - le brouillard est posé après la scène par un quadrilatère plein écran (`humalis_brouillard.gdshader`) : sans rendu
 *   réaliste, le moteur mêle le brouillard après la compression de Reinhard ; Godot comprime ensuite à son tour, si
 *   bien que le quadrilatère écrit la valeur qui, comprimée, donne le mélange du moteur.
 *
 * Ce qui tourne sur la carte graphique a les écarts normaux d'une carte à l'autre (arrondis, ombres filtrées par Godot) :
 * ils sont mesurés sur les captures (voir les essais de G7).
 */
import { ATMOSPHERE, ECLAIRAGE, MATERIAU_RICHE, MATIERE, traduireNuanceur } from '../commun/nuanceurs.js';
import { AMPLITUDE_VAGUES, EAU } from '../commun/eau.js';
import { VENT, VENT_MODELE } from '../commun/vent.js';
import { LUMIERES_MAX } from '../commun/nuanceurs.js';

/** Les fonctions du moteur, en GLSL : le langage des nuanceurs de Godot les lit telles quelles. */
const FONCTIONS = traduireNuanceur(ECLAIRAGE + ATMOSPHERE + MATERIAU_RICHE + MATIERE, 'glsl');

/** Les lampes de la scène, en variables globales de Godot (une variable globale n'est pas un tableau). */
const LAMPES = Array.from({ length: LUMIERES_MAX }, (_, i) => i);

/** Les variables globales des nuanceurs, déclarées dans project.godot : leur type et leur valeur de départ. */
export interface GlobalesShader {
  humalis_mode_env: number;
  humalis_soleil_ciel: number[];
  humalis_nuages: number;
  humalis_lumieres: number;
  lampes: { place: number[]; couleur: number[] }[];
  humalis_brouillard: number[];
  humalis_teinte: number[];
  humalis_vent: number[];
  humalis_temps: number;
  humalis_ambiante_metal: number[];
  humalis_ambiante_plus: number[];
}

/** Les valeurs de départ (une scène sans lampe, sans ciel, sans brouillard). */
export function globalesParDefaut(): GlobalesShader {
  return { humalis_mode_env: 0, humalis_soleil_ciel: [0, 1, 0], humalis_nuages: 0, humalis_lumieres: 0, lampes: [], humalis_brouillard: [0, 0, 0, 0], humalis_teinte: [0.7, 0.78, 0.85], humalis_vent: [1, 0, 0, 0], humalis_temps: 0, humalis_ambiante_metal: [0, 0, 0], humalis_ambiante_plus: [0, 0, 0] };
}

const n = (v: number) => {
  const s = String(Math.fround(v));
  return /[.e]/.test(s) ? s : `${s}.0`;
};

/** La section [shader_globals] de project.godot. */
export function sectionGlobales(g: GlobalesShader): string {
  const entree = (nom: string, type: string, valeur: string) => `${nom}={\n"type": "${type}",\n"value": ${valeur}\n}`;
  const v3 = (v: number[]) => `Vector3(${v.slice(0, 3).map(n).join(', ')})`;
  const v4 = (v: number[]) => `Vector4(${v.slice(0, 4).map(n).join(', ')})`;
  const lignes = [
    '[shader_globals]',
    '',
    '; L\'éclairage du moteur de Humalis (humalis_eclairage.gdshaderinc) : réglé par le jeu à chaque image ; ces valeurs',
    '; de départ sont celles de la scène, pour que l\'éditeur la montre éclairée comme le jeu.',
    entree('humalis_mode_env', 'int', String(g.humalis_mode_env)),
    entree('humalis_soleil_ciel', 'vec3', v3(g.humalis_soleil_ciel)),
    entree('humalis_nuages', 'float', n(g.humalis_nuages)),
    entree('humalis_lumieres', 'int', String(g.humalis_lumieres)),
  ];
  for (const i of LAMPES) {
    const l = g.lampes[i];
    lignes.push(entree(`humalis_lampe_${i}`, 'vec4', v4(l ? l.place : [0, 0, 0, 1])), entree(`humalis_couleur_lampe_${i}`, 'vec3', v3(l ? l.couleur : [0, 0, 0])));
  }
  lignes.push(
    entree('humalis_brouillard', 'vec4', v4(g.humalis_brouillard)),
    entree('humalis_teinte', 'vec3', v3(g.humalis_teinte)),
    entree('humalis_vent', 'vec4', v4(g.humalis_vent)),
    entree('humalis_temps', 'float', n(g.humalis_temps)),
    entree('humalis_ambiante_metal', 'vec3', v3(g.humalis_ambiante_metal)),
    entree('humalis_ambiante_plus', 'vec3', v3(g.humalis_ambiante_plus)),
  );
  return lignes.join('\n');
}

/**
 * Le cœur commun des nuanceurs de matière (`humalis_eclairage.gdshaderinc`). `gi` : la scène a de la lumière indirecte
 * ou des lieux de reflets, que Godot calcule (SDFGI, sondes de reflets, reflets à l'écran) : son chemin de lumière
 * indirecte est alors gardé (métal et rugosité donnés à Godot), et le reflet du ciel du moteur laissé à Godot.
 */
export function eclairageInclus(gi: boolean): string {
  return `// Produit par Humalis : l'éclairage du moteur de Humalis, pour que Godot montre la même lumière que le web.
// Les fonctions qui suivent sont celles du moteur (traduites en GLSL) ; ne les modifiez pas sans modifier le moteur.
${gi ? '#define HUMALIS_GI\n' : ''}
// ─── La matière ───
uniform vec4 matiere_couleur = vec4(0.8, 0.8, 0.8, 1.0);
uniform float matiere_metal = 0.0;
uniform float matiere_rugosite = 0.5;
uniform vec2 uv_echelle = vec2(1.0);
uniform vec2 uv_decalage = vec2(0.0);
// Le placement de chaque texture d'un modèle (KHR_texture_transform : u' = a.x·u + a.y·v + a.z, v' = b.x·u + b.y·v + b.z)
// et le jeu d'UV qu'elle lit, comme le moteur.
${['image', 'relief', 'carte', 'lueur', 'occlusion'].map((t) => `uniform vec3 uv_${t}_a = vec3(1.0, 0.0, 0.0);\nuniform vec3 uv_${t}_b = vec3(0.0, 1.0, 0.0);\nuniform bool uv2_${t} = false;`).join('\n')}
uniform sampler2D image : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D carte_rugosite : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D relief : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform bool relief_actif = false;
uniform vec3 matiere_lueur = vec3(0.0);
uniform sampler2D image_lueur : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform bool lueur_image = false;
uniform sampler2D occlusion : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform float force_occlusion = 0.0;
// 0 : opaque ; 1 : découpe (sous le seuil, le pixel n'est pas dessiné) ; 2 : mélange (humalis_eclairage_melange).
uniform int mode_alpha = 0;
uniform float seuil_decoupe = 0.0;
uniform bool recoit_ombre = true;
// Le matériau de pente d'un terrain (facteurPenteHumalis : de 35° à 45° d'inclinaison).
uniform bool pente_active = false;
uniform vec3 couleur_pente = vec3(0.8);
uniform float metal_pente = 0.0;
uniform float rugosite_pente = 0.5;
uniform float repetition_pente = 1.0;
uniform sampler2D image_pente : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D carte_rugosite_pente : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform sampler2D relief_pente : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform bool relief_actif_pente = false;
// Le feuillage qui plie au vent : la boîte du modèle (bas, haut, en y du modèle), et la place d'un maillage dans le modèle.
uniform bool feuillage = false;
uniform vec2 boite_feuillage = vec2(0.0, 1.0);
uniform mat4 place_dans_modele = mat4(1.0);

// ─── La scène (réglée par le jeu à chaque image) ───
global uniform int humalis_mode_env;
global uniform vec3 humalis_soleil_ciel;
global uniform float humalis_nuages;
global uniform int humalis_lumieres;
${LAMPES.map((i) => `global uniform vec4 humalis_lampe_${i};\nglobal uniform vec3 humalis_couleur_lampe_${i};`).join('\n')}
global uniform vec4 humalis_vent;
global uniform float humalis_temps;
#ifdef HUMALIS_GI
// Quand Godot calcule la lumière indirecte, le métal de Godot retire la lumière ambiante des métaux : elle est rendue
// (comme le moteur, ambiante × base), et une lumière ambiante écrite s'ajoute à celle de SDFGI.
global uniform vec3 humalis_ambiante_metal;
global uniform vec3 humalis_ambiante_plus;
#endif

varying vec3 v_position;
varying vec3 v_normale;
varying vec3 l_base;
varying float l_metal;
varying float l_rugosite;
varying vec3 l_normale;

${FONCTIONS}
${traduireNuanceur(VENT + VENT_MODELE, 'glsl')}
// Une lampe du moteur : sa place (xyz) et sa portée (w), sa couleur × sa force.
vec3 lampeHumalis(vec4 lampe, vec3 couleur_lampe, vec3 p, vec3 n, vec3 v, vec3 base, float m, float r) {
  vec3 d = lampe.xyz - p;
  float distance_lampe = max(length(d), 0.0001);
  return lumiereHumalis(n, v, d / distance_lampe, couleur_lampe * attenuationHumalis(distance_lampe, lampe.w), base, m, r);
}

vec3 lampesHumalis(vec3 p, vec3 n, vec3 v, vec3 base, float m, float r) {
  vec3 c = vec3(0.0);
${LAMPES.map((i) => `  if (humalis_lumieres > ${i}) c += lampeHumalis(humalis_lampe_${i}, humalis_couleur_lampe_${i}, p, n, v, base, m, r);`).join('\n')}
  return c;
}

// Une carte de relief importée par Godot comme carte de normales ne garde que x et y : z est recalculé (une normale
// a la longueur 1), comme celle que lit le moteur.
vec3 carteReliefHumalis(vec4 t) {
  vec2 xy = t.rg * 2.0 - 1.0;
  return vec3(t.rg, sqrt(max(1.0 - dot(xy, xy), 0.0)) * 0.5 + 0.5);
}

vec2 placerUvHumalis(vec2 uv0, vec2 uv1, vec3 a, vec3 b, bool deux) {
  vec2 uv = deux ? uv1 : uv0 * uv_echelle + uv_decalage;
  return vec2(a.x * uv.x + a.y * uv.y + a.z, b.x * uv.x + b.y * uv.y + b.z);
}

void vertex() {
  v_position = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
  v_normale = normalize((MODEL_MATRIX * vec4(NORMAL, 0.0)).xyz);
  if (feuillage && humalis_vent.z > 0.0) {
    // ventModeleHumalis du moteur : la hauteur relative dans la boîte du modèle, la place et l'échelle de l'instance.
    vec3 ancre = MODEL_MATRIX[3].xyz;
    float echelle = length(MODEL_MATRIX[1].xyz);
    float y_modele = (place_dans_modele * vec4(VERTEX, 1.0)).y;
    vec3 d = ventModeleHumalis(v_position, ancre, echelle, y_modele, -1.0, vec4(humalis_vent.x, humalis_vent.y, humalis_vent.z, 0.0), vec4(humalis_temps, boite_feuillage.x, boite_feuillage.y, 0.0));
    v_position += d;
    v_normale = normaleVentHumalis(v_normale, d, (boite_feuillage.y - boite_feuillage.x) * echelle);
    VERTEX += (inverse(MODEL_MATRIX) * vec4(d, 0.0)).xyz;
  }
}

void fragment() {
  vec2 uv1 = placerUvHumalis(UV, UV2, uv_image_a, uv_image_b, uv2_image);
  vec2 uvRelief = placerUvHumalis(UV, UV2, uv_relief_a, uv_relief_b, uv2_relief);
  vec4 t = texture(image, uv1);
  float alpha = matiere_couleur.a * t.a;
  vec3 base = matiere_couleur.rgb * pow(t.rgb, vec3(2.2));
  vec4 mr1 = texture(carte_rugosite, placerUvHumalis(UV, UV2, uv_carte_a, uv_carte_b, uv2_carte));
  float m = clamp(matiere_metal * mr1.b, 0.0, 1.0);
  float r = clamp(matiere_rugosite * mr1.g, 0.0, 1.0);
  vec3 nGeom = normalize(v_normale);
  if (!FRONT_FACING) nGeom = -nGeom;
  vec3 dp1 = dFdx(v_position);
  vec3 dp2 = dFdy(v_position);
  vec3 n = appliquerReliefHumalis(nGeom, dp1, dp2, dFdx(uvRelief), dFdy(uvRelief), carteReliefHumalis(texture(relief, uvRelief)), relief_actif ? 1.0 : 0.0);
  if (pente_active) {
    float poids = facteurPenteHumalis(nGeom);
    if (poids > 0.001) {
      vec2 uv2 = UV * max(repetition_pente, 0.0001);
      vec3 base2 = couleur_pente * pow(texture(image_pente, uv2).rgb, vec3(2.2));
      vec4 mr2 = texture(carte_rugosite_pente, uv2);
      float m2 = clamp(metal_pente * mr2.b, 0.0, 1.0);
      float r2 = clamp(rugosite_pente * mr2.g, 0.0, 1.0);
      vec3 n2 = appliquerReliefHumalis(nGeom, dp1, dp2, dFdx(uv2), dFdy(uv2), carteReliefHumalis(texture(relief_pente, uv2)), relief_actif_pente ? 1.0 : 0.0);
      base = melangerCouleurPenteHumalis(base, base2, poids);
      m = melangerScalairePenteHumalis(m, m2, poids);
      r = melangerScalairePenteHumalis(r, r2, poids);
      n = melangerNormalePenteHumalis(n, n2, poids);
    }
  }
  float ao = occlusionHumalis(texture(occlusion, placerUvHumalis(UV, UV2, uv_occlusion_a, uv_occlusion_b, uv2_occlusion)).r, force_occlusion);
  vec3 lu = lueur_image ? lueurHumalis(vec4(matiere_lueur, 1.0), texture(image_lueur, placerUvHumalis(UV, UV2, uv_lueur_a, uv_lueur_b, uv2_lueur)).rgb) : matiere_lueur;
  if (mode_alpha == 1 && alpha < seuil_decoupe) discard;
  vec3 versCam = CAMERA_POSITION_WORLD - v_position;
  float distCam = length(versCam);
  vec3 v = versCam / max(distCam, 0.0001);
  vec3 c = lampesHumalis(v_position, n, v, base, m, r);
#ifndef HUMALIS_GI
  if (humalis_mode_env == 1) {
    vec3 refDir = reflect(-v, n);
    c += refletEnvironnementHumalis(n, v, base, m, r, cielPhysiqueHumalis(refDir, humalis_soleil_ciel, humalis_nuages) * 0.45) * ao;
  }
#else
  c += (humalis_ambiante_metal * m + humalis_ambiante_plus) * base * ao;
#endif
  c += lu;
  // La lumière ambiante : Godot la calcule (couleur de l'environnement × ALBEDO × AO), le métal de Godot à 0.
  ALBEDO = base;
  AO = ao;
  AO_LIGHT_AFFECT = 0.0;
#ifdef HUMALIS_GI
  METALLIC = m;
  SPECULAR = 0.5;
#else
  METALLIC = 0.0;
  SPECULAR = 0.0;
#endif
  ROUGHNESS = max(r, 0.04);
  EMISSION = c;
  NORMAL = (VIEW_MATRIX * vec4(n, 0.0)).xyz;
#ifdef HUMALIS_MELANGE
  ALPHA = alphaSortieHumalis(alpha, 2.0);
#endif
  l_base = base;
  l_metal = m;
  l_rugosite = r;
  l_normale = NORMAL;
}

void light() {
  // Le soleil : la lumière du moteur, à la couleur de la DirectionalLight3D (× π par Godot, énergie = force / π) et à
  // son ombre. Les lampes sont dans fragment() (la décroissance du moteur).
  if (LIGHT_IS_DIRECTIONAL) {
    SPECULAR_LIGHT += lumiereHumalis(normalize(l_normale), VIEW, LIGHT, LIGHT_COLOR * (recoit_ombre ? ATTENUATION : 1.0), l_base, l_metal, l_rugosite);
  }
}
`;
}

/** Le nuanceur des matières opaques (et découpées). */
export const ECLAIRAGE_GDSHADER = `// Produit par Humalis : la matière d'une forme, éclairée comme dans le moteur de Humalis.
shader_type spatial;
render_mode cull_disabled;

#include "res://humalis_eclairage.gdshaderinc"
`;

/** Le nuanceur des matières transparentes (« transparence ») : le même, mêlé à ce qui est derrière. */
export const ECLAIRAGE_MELANGE_GDSHADER = `// Produit par Humalis : la matière transparente d'une forme, éclairée comme dans le moteur de Humalis.
shader_type spatial;
render_mode cull_disabled, depth_draw_opaque;

#define HUMALIS_MELANGE
#include "res://humalis_eclairage.gdshaderinc"
`;

/**
 * Le brouillard du moteur, posé après la scène (`humalis_brouillard.gdshader`) par un quadrilatère plein écran : il lit
 * l'image de la scène (en lumière linéaire, avant la compression de Godot) et sa profondeur. Sans rendu réaliste, le
 * moteur comprime (Reinhard), mêle le brouillard, puis corrige le gamma : le quadrilatère comprime de même, mêle, et
 * rend la valeur que la compression de Godot ramènera au même endroit. Avec le rendu réaliste, il mêle en lumière
 * linéaire (`brouillardHumalis`), comme le moteur. Le ciel (au loin) n'est pas touché, comme dans le moteur.
 */
export const BROUILLARD_GDSHADER = `// Produit par Humalis : le brouillard du moteur de Humalis, posé après la scène.
shader_type spatial;
render_mode unshaded, cull_disabled, depth_test_disabled, depth_draw_never, fog_disabled, shadows_disabled;

uniform sampler2D ecran : hint_screen_texture, filter_nearest, repeat_disable;
uniform sampler2D profondeur : hint_depth_texture, filter_nearest, repeat_disable;
// x : début, y : fin, z : 1 avec le rendu réaliste, w : 1 si la scène a un brouillard.
global uniform vec4 humalis_brouillard;
global uniform vec3 humalis_teinte;

${traduireNuanceur(ATMOSPHERE.slice(ATMOSPHERE.indexOf('fn brouillardHumalis'), ATMOSPHERE.indexOf('fn finirAtmosphereHumalis')), 'glsl')}
void vertex() {
  POSITION = vec4(VERTEX.xy * 2.0, 0.5, 1.0);
}

void fragment() {
  vec3 c = texture(ecran, SCREEN_UV).rgb;
  float d = texture(profondeur, SCREEN_UV).r;
  vec3 sortie = c;
  if (humalis_brouillard.w > 0.5 && d > 0.0) {
    vec4 vue = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, d, 1.0);
    float distCam = length(vue.xyz / vue.w);
    if (humalis_brouillard.z > 0.5) {
      sortie = brouillardHumalis(c, distCam, humalis_brouillard.x, humalis_brouillard.y, humalis_teinte);
    } else {
      vec3 p = max(c, vec3(0.0));
      vec3 t = brouillardHumalis(p / (p + vec3(1.0)), distCam, humalis_brouillard.x, humalis_brouillard.y, humalis_teinte);
      t = min(t, vec3(0.9999));
      sortie = t / (vec3(1.0) - t);
    }
  }
  ALBEDO = sortie;
}
`;

/**
 * Le ciel physique du moteur (`humalis_ciel.gdshader`) : `cielPhysiqueHumalis`, nuages compris, pour chaque direction
 * du regard. Sans rendu réaliste, Godot le comprime comme le moteur (Reinhard puis gamma) ; avec, il est en lumière
 * linéaire, comme dans le moteur.
 */
export const CIEL_GDSHADER = `// Produit par Humalis : le ciel physique du moteur de Humalis (l'heure règle le soleil, les nuages se dessinent).
shader_type sky;

uniform vec3 soleil_ciel = vec3(0.0, 1.0, 0.0);
uniform float nuages_ciel = 0.0;

${traduireNuanceur(ECLAIRAGE + ATMOSPHERE, 'glsl')}
void sky() {
  COLOR = max(cielPhysiqueHumalis(EYEDIR, soleil_ciel, nuages_ciel), vec3(0.0));
}
`;

/**
 * L'eau du moteur (`humalis_eau.gdshader`, palier R3) : les six vagues de Gerstner (les sommets d'une grille se
 * déplacent), la normale exacte par pixel, Fresnel de l'eau, la couleur selon l'épaisseur traversée (le fond près du
 * bord), le reflet du ciel, l'écume. Les mêmes fonctions que le moteur ; l'image et la profondeur de la scène sont celles
 * de Godot (lues avant l'eau). Le brouillard est mêlé comme dans le moteur.
 */
export const EAU_GDSHADER = `// Produit par Humalis : l'eau du moteur de Humalis (vagues, reflets, fond, écume).
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_always, fog_disabled, shadows_disabled;

uniform sampler2D ecran : hint_screen_texture, filter_linear, repeat_disable;
uniform sampler2D profondeur : hint_depth_texture, filter_nearest, repeat_disable;
uniform vec3 couleur_eau = vec3(0.03, 0.16, 0.18);
uniform float force_vagues = 0.3;
uniform vec2 vent_eau = vec2(1.0, 0.0);
uniform vec3 soleil_direction = vec3(0.0, -1.0, 0.0);
uniform vec3 soleil_eau = vec3(3.0);
uniform vec3 ambiante_eau = vec3(0.15);
uniform bool realiste = false;
global uniform int humalis_mode_env;
global uniform vec3 humalis_soleil_ciel;
global uniform float humalis_nuages;
global uniform vec4 humalis_brouillard;
global uniform vec3 humalis_teinte;
global uniform float humalis_temps;

varying vec3 v_monde;
varying vec2 v_plan;
varying float v_crete;

${traduireNuanceur(ECLAIRAGE + ATMOSPHERE + EAU, 'glsl')}
vec2 tournerVentHumalis(vec2 p) {
  return vec2(vent_eau.x * p.x + vent_eau.y * p.y, -vent_eau.y * p.x + vent_eau.x * p.y);
}
vec3 retourVentHumalis(vec3 v) {
  return vec3(vent_eau.x * v.x - vent_eau.y * v.z, v.y, vent_eau.y * v.x + vent_eau.x * v.z);
}

void vertex() {
  vec3 p = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
  vec3 d = retourVentHumalis(deplacementVaguesHumalis(tournerVentHumalis(p.xz), humalis_temps, force_vagues));
  v_monde = p + d;
  v_plan = p.xz;
  v_crete = force_vagues > 0.001 ? d.y / (${n(AMPLITUDE_VAGUES)} * force_vagues) : 0.0;
  VERTEX = (inverse(MODEL_MATRIX) * vec4(v_monde, 1.0)).xyz;
}

float distanceVueHumalis(vec2 uv, float d, mat4 inv_proj) {
  vec4 v = inv_proj * vec4(uv * 2.0 - 1.0, d, 1.0);
  return -v.z / v.w;
}

void fragment() {
  vec3 n = normalize(retourVentHumalis(normaleVaguesHumalis(tournerVentHumalis(v_plan), humalis_temps, force_vagues)));
  vec3 versCam = CAMERA_POSITION_WORLD - v_monde;
  float distCam = length(versCam);
  vec3 v = versCam / max(distCam, 0.0001);
  float profEau = -VERTEX.z;
  float epaisseur = max(distanceVueHumalis(SCREEN_UV, texture(profondeur, SCREEN_UV).r, INV_PROJECTION_MATRIX) - profEau, 0.0);
  vec2 uvR = SCREEN_UV + n.xz * 0.04 * clamp(epaisseur, 0.0, 1.0);
  float epaisseurR = distanceVueHumalis(uvR, texture(profondeur, uvR).r, INV_PROJECTION_MATRIX) - profEau;
  if (epaisseurR < 0.0) { uvR = SCREEN_UV; epaisseurR = epaisseur; }
  vec3 fond = texture(ecran, uvR).rgb;
  vec3 eau = couleurEauHumalis(fond, couleur_eau * (ambiante_eau + soleil_eau * 0.25), epaisseurR);
  vec3 refDir = reflect(-v, n);
  vec3 env = humalis_mode_env == 1 ? cielPhysiqueHumalis(refDir, humalis_soleil_ciel, humalis_nuages) : humalis_teinte;
  float f = fresnelEauHumalis(max(dot(n, v), 0.0));
  vec3 c = mix(eau, env, f) + lumiereHumalis(n, v, -soleil_direction, soleil_eau, vec3(0.0), 0.0, 0.06);
  float mousse = ecumeHumalis(epaisseur, v_crete - 0.6);
  c = mix(c, (ambiante_eau + soleil_eau * max(dot(n, -soleil_direction), 0.0)) * 0.85, mousse * 0.8);
  if (humalis_brouillard.w > 0.5) {
    if (realiste) {
      c = brouillardHumalis(c, distCam, humalis_brouillard.x, humalis_brouillard.y, humalis_teinte);
    } else {
      vec3 p = max(c, vec3(0.0));
      vec3 t = min(brouillardHumalis(p / (p + vec3(1.0)), distCam, humalis_brouillard.x, humalis_brouillard.y, humalis_teinte), vec3(0.9999));
      c = t / (vec3(1.0) - t);
    }
  }
  ALBEDO = c;
}
`;
