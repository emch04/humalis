/**
 * Le rendu réaliste : les matières fines, dans la même fonction de matière que la matière détaillée et la lumière indirecte
 * (une seule variante « fines »). Écrites UNE fois ici, dans le sous-ensemble de WGSL des
 * nuanceurs, puis traduites en GLSL ES 3.00, MSL et HLSL ; vérifiées en les exécutant (`nuanceurEnJs`).
 *
 * Elles s'appuient sur les fonctions d'ECLAIRAGE (nuanceurs.ts : ggxHumalis, smithHumalis, lumiereHumalis).
 * Les réglages voyagent en quatre vec4 de plus dans la matière détaillée (16 au lieu de 12) :
 * - f0 : vernis — x force (0 à 1), y rugosité du vernis (0,03 sans réglage) ;
 * - f1 : velours — rgb teinte (la couleur du matériau, ou sheenColorFactor), w rugosité (celle du matériau) ;
 * - f2 : translucidité — x force (0 à 1), y épaisseur en mètres ;
 * - f3 : réfraction — x indice, y épaisseur.
 * Un réglage à 0 ne change rien : la matière est alors exactement celle de la matière détaillée.
 */

import { TAILLE_MATIERE, traduireNuanceur } from './nuanceurs.js';

/** La rugosité du vernis sans réglage (elle se règle dans Blender, clearcoatRoughnessFactor). */
export const RUGOSITE_VERNIS = 0.03;

/**
 * Le nombre de vec4 de la matière « fine » : les 12 de la matière détaillée, f0 à f3, puis trois de la scène pour la réfraction (palier
 * R4c), remplis au dessin : 16 (taille de l'écran xy, fond déjà en lumière linéaire z, copie prête w), 17 (la droite de
 * la caméra), 18 (son haut).
 */
export const TAILLE_MATIERE_FINE = 19;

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

/**
 * Le reflet d'une matière fine : celui de la matière détaillée (ciel, carte du ciel ou lieu de reflets, déjà lu dans `env`), atténué par
 * ce que renvoie le vernis, plus le reflet du vernis lu à sa propre rugosité (`envVernis`). Sans vernis, c'est
 * exactement le reflet de la matière détaillée. Et la part de l'ambiance (lumière indirecte comprise) que reçoivent le velours et la
 * translucidité : `c` est la lumière ambiante déjà reçue par la surface (ambiance × base × occlusion).
 */
export const REFLET_FIN = `
fn refletFinHumalis(f0: vec4f, n: vec3f, v: vec3f, base: vec3f, metal: f32, rugosite: f32, envBase: vec3f, envVernis: vec3f) -> vec3f {
  let fv: f32 = fresnelVernisHumalis(max(dot(n, v), 0.0001), f0.x);
  return refletEnvironnementHumalis(n, v, base, metal, rugosite, envBase) * (1.0 - fv) + envVernis * fv;
}

fn ambianteFineHumalis(c: vec3f, f1: vec4f, f2: vec4f) -> vec3f {
  let velours: f32 = max(f1.x, max(f1.y, f1.z));
  return c * (f2.x * 0.5 + velours * 0.2);
}
`;

/**
 * La réfraction : un matériau transparent avec `refraction` lit le fond dans la copie de la scène
 * (celle de l'eau), décalé selon la normale et l'indice (à l'écran, épaisseur fixe), teinté de sa couleur ; Fresnel selon
 * l'indice partage la lumière entre ce fond et le reflet du ciel. Sans copie, le mélange de la matière détaillée reste.
 */
export const REFRACTION = `
fn refractionHumalis(c: vec3f, alpha: f32, fond: vec3f, teinte: vec3f, env: vec3f, n: vec3f, v: vec3f, indice: f32) -> vec3f {
  let r0: f32 = (indice - 1.0) / (indice + 1.0);
  let f0: f32 = r0 * r0;
  let m: f32 = clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0);
  let m2: f32 = m * m;
  let f: f32 = f0 + (1.0 - f0) * m2 * m2 * m;
  return c * alpha + (fond * teinte * (1.0 - f) + env * f) * (1.0 - alpha);
}

fn decalageRefractionHumalis(n: vec3f, v: vec3f, indice: f32, droite: vec3f, haut: vec3f) -> vec2f {
  let eta: f32 = 1.0 / max(indice, 1.0);
  let ni: f32 = 0.0 - dot(n, v);
  let k: f32 = max(1.0 - eta * eta * (1.0 - ni * ni), 0.0);
  let r: vec3f = v * (0.0 - eta) - n * (eta * ni + sqrt(k));
  let d: vec3f = r + v;
  return vec2f(dot(d, droite), dot(d, haut)) * 0.25;
}

fn fondLineaireHumalis(c: vec3f, lineaire: f32) -> vec3f {
  if (lineaire > 0.5) {
    return c;
  }
  let l: vec3f = pow(clamp(c, vec3f(0.0, 0.0, 0.0), vec3f(0.999, 0.999, 0.999)), vec3f(2.2, 2.2, 2.2));
  return l / (vec3f(1.0, 1.0, 1.0) - l);
}
`;

type LangueFine = 'glsl' | 'msl' | 'hlsl';

/**
 * Un remplacement de la variante « fines » : `un` (une fois exactement), `deux` (deux fois), `peut-etre` (0 ou 1 fois),
 * `tous` (au moins une fois : chaque occurrence, comme l'en-tête des programmes de sommets d'une bibliothèque Metal).
 */
export interface RemplacementFin { avant: string; apres: string; fois: 'un' | 'deux' | 'peut-etre' | 'tous' }

/** Le nombre d'occurrences attendu d'un remplacement. */
export function nombreAttendu(fois: RemplacementFin['fois'], n: number): boolean {
  return fois === 'un' ? n === 1 : fois === 'deux' ? n === 2 : fois === 'tous' ? n >= 1 : n <= 1;
}

/**
 * Les remplacements qui font d'un programme « matière » (avec ou sans haute dynamique, lumière indirecte, lieux de
 * reflets, reflets à l'écran) sa variante « fines » : la matière passe à 16 vec4, les deux appels de la lumière
 * deviennent `lumiereFineHumalis`, le reflet `refletFinHumalis` (lu une seconde fois, à la rugosité du vernis), et
 * l'ambiance gagne la part du velours et de la translucidité. Les passages cherchés existent dans toutes ces variantes :
 * la même liste sert à la compilation (vérifiée, `versFines`) et aux moteurs, qui l'appliquent à l'exécution à la
 * source qu'ils ont choisie (`appliquerFines`), sans multiplier les programmes écrits d'avance.
 */
export function remplacementsFines(langue: LangueFine): RemplacementFin[] {
  // Les fonctions, après celles du programme (ECLAIRAGE et ATMOSPHERE sont déjà là).
  const fonctions = traduireNuanceur(MATIERES_FINES + REFLET_FIN + REFRACTION, langue).replace(/^\n/, '');
  const M = (i: number) => (langue === 'msl' ? `matiere[${i}]` : `uMatiere[${i}]`);
  const r: RemplacementFin[] = [];
  // La copie de la scène pour la réfraction : l'unité 7 (celle d'une image de pente, qui ne sert qu'aux terrains, jamais
  // transparents) sur WebGL et OpenGL ES, dont les seize unités peuvent déjà servir ; la texture 16 sur Metal, t16 sur Direct3D.
  // Sur WebGL et OpenGL ES, elle prend aussi le nom de cette image : un programme de pixels n'y déclare pas plus de seize
  // images (MAX_TEXTURE_IMAGE_UNITS), et le plus chargé (rendu réaliste, lumière indirecte, lieux de reflets) en a déjà seize.
  if (langue === 'glsl') r.push({ avant: `uniform vec4 uMatiere[${TAILLE_MATIERE}];`, apres: `uniform vec4 uMatiere[${TAILLE_MATIERE_FINE}];\n#define uFondRefraction uCarteRugositePente`, fois: 'un' });
  if (langue === 'hlsl') {
    r.push({ avant: `float4 uMatiere[${TAILLE_MATIERE}];`, apres: `float4 uMatiere[${TAILLE_MATIERE_FINE}];`, fois: 'un' });
    r.push({ avant: 'Texture2D uTextureLueur : register(t9);', apres: 'Texture2D uFondRefraction : register(t16);\nTexture2D uTextureLueur : register(t9);', fois: 'un' });
  }
  if (langue === 'msl') r.push({ avant: '  constant float4* matiere [[buffer(1)]],\n', apres: '  constant float4* matiere [[buffer(1)]],\n  texture2d<float> fondRefraction [[texture(16)]],\n', fois: 'un' });
  const ombre = { glsl: 'float calculerOmbreGl(', msl: 'static float calculerOmbreMsl(', hlsl: 'float calculerOmbreHlsl(' }[langue];
  r.push({ avant: ombre, apres: `${fonctions}${ombre}`, fois: 'un' });
  r.push({ avant: '  float facteurOmbre = ', apres: `  c += ambianteFineHumalis(c, ${M(13)}, ${M(14)});\n  float facteurOmbre = `, fois: 'un' });
  r.push({ avant: 'c += lumiereHumalis(', apres: `c += lumiereFineHumalis(${M(12)}, ${M(13)}, ${M(14)}, ${M(15)}, `, fois: 'deux' });
  const env = {
    glsl: { avant: '    vec3 env = uModeEnv == 2\n', vernis: `    vec3 envVernis = uModeEnv == 2 ? decoderRgbmHumalis(textureLod(uReflets, refDir, ${M(12)}.y * 3.0)) : cielPhysiqueHumalis(refDir, uSoleilCiel, uNuagesCiel) * 0.45;\n`, lieux: 'env = refletsLieuxHumalis(env, vPosition, refDir, rugosite);', lieuxVernis: `envVernis = refletsLieuxHumalis(envVernis, vPosition, refDir, ${M(12)}.y);`, blanc: 'vec3(1.0)' },
    msl: { avant: '    float3 env = modeEnv == 2\n', vernis: `    float3 envVernis = modeEnv == 2 ? decoderRgbmHumalis(reflets.sample(s, refDir, level(${M(12)}.y * 3.0f))) : cielPhysiqueHumalis(refDir, l.soleilCiel.xyz, l.brouillard.w) * 0.45f;\n`, lieux: 'env = refletsLieuxHumalis(env, e.monde, refDir, rugosite, lieux, lieu0, lieu1, s);', lieuxVernis: `envVernis = refletsLieuxHumalis(envVernis, e.monde, refDir, ${M(12)}.y, lieux, lieu0, lieu1, s);`, blanc: 'float3(1.0f)' },
    hlsl: { avant: '    float3 env = modeEnv == 2\n', vernis: `    float3 envVernis = modeEnv == 2 ? decoderRgbmHumalis(uReflets.SampleLevel(uEchantillon, refDir, ${M(12)}.y * 3.0)) : cielPhysiqueHumalis(refDir, uSoleilCiel.xyz, uBrouillard.w) * 0.45;\n`, lieux: 'env = refletsLieuxHumalis(env, e.monde, refDir, rugosite);', lieuxVernis: `envVernis = refletsLieuxHumalis(envVernis, e.monde, refDir, ${M(12)}.y);`, blanc: 'float3(1.0, 1.0, 1.0)' },
  }[langue];
  r.push({ avant: env.avant, apres: `${env.vernis}${env.avant}`, fois: 'un' });
  r.push({ avant: env.lieux, apres: `${env.lieux}\n    ${env.lieuxVernis}`, fois: 'peut-etre' });
  r.push({ avant: 'refletEnvironnementHumalis(n, v, base, metal, rugosite, env)', apres: `refletFinHumalis(${M(12)}, n, v, base, metal, rugosite, env, envVernis)`, fois: 'un' });
  // Les reflets à l'écran : le poids du reflet (pour une lumière de 1) compte aussi le vernis.
  r.push({ avant: `refletEnvironnementHumalis(n, v, base, metal, rugosite, ${env.blanc})`, apres: `refletFinHumalis(${M(12)}, n, v, base, metal, rugosite, ${env.blanc}, ${env.blanc})`, fois: 'peut-etre' });
  // La réfraction, juste avant la lueur : le verre lit la copie de la scène et sort opaque (il a composé le fond lui-même).
  const R = {
    glsl: { env: 'uModeEnv == 2 ? decoderRgbmHumalis(textureLod(uReflets, refDirR, 0.0)) : (uModeEnv == 1 ? cielPhysiqueHumalis(refDirR, uSoleilCiel, uNuagesCiel) * 0.45 : uAmbiante)', place: 'gl_FragCoord.xy', sens: '', lire: 'texture(uFondRefraction, uvR)', un: '1.0', zero: '0.0', v3: 'vec3', v2: 'vec2' },
    msl: { env: 'modeEnv == 2 ? decoderRgbmHumalis(reflets.sample(s, refDirR, level(0.0f))) : (modeEnv == 1 ? cielPhysiqueHumalis(refDirR, l.soleilCiel.xyz, l.brouillard.w) * 0.45f : l.ambiante.rgb)', place: 'e.position.xy', sens: ' * float2(1.0f, -1.0f)', lire: 'fondRefraction.sample(s, uvR)', un: '1.0f', zero: '0.0f', v3: 'float3', v2: 'float2' },
    hlsl: { env: 'modeEnv == 2 ? decoderRgbmHumalis(uReflets.SampleLevel(uEchantillon, refDirR, 0.0)) : (modeEnv == 1 ? cielPhysiqueHumalis(refDirR, uSoleilCiel.xyz, uBrouillard.w) * 0.45 : uAmbiante.rgb)', place: 'e.position.xy', sens: ' * float2(1.0, -1.0)', lire: 'uFondRefraction.Sample(uEchantillon, uvR)', un: '1.0', zero: '0.0', v3: 'float3', v2: 'float2' },
  }[langue];
  r.push({ avant: '  c += lueur;\n', apres: `  if (${M(15)}.x > ${R.un} && ${M(16)}.w > 0.5) {
    ${R.v3} refDirR = reflect(-v, n);
    ${R.v3} envR = ${R.env};
    ${R.v2} uvR = clamp(${R.place} / ${M(16)}.xy + decalageRefractionHumalis(n, v, ${M(15)}.x, ${M(17)}.xyz, ${M(18)}.xyz)${R.sens}, ${R.zero}, ${R.un});
    ${R.v3} fondR = fondLineaireHumalis(${R.lire}.rgb, ${M(16)}.z);
    c = refractionHumalis(c, alpha, fondR, base, envR, n, v, ${M(15)}.x);
    alpha = ${R.un};
  }
  c += lueur;\n`, fois: 'un' });
  return r;
}

/** Applique les remplacements à chaque occurrence, sans rien vérifier : ce que font les moteurs à l'exécution. */
export function appliquerFines(source: string, remplacements: readonly RemplacementFin[]): string {
  return remplacements.reduce((s, { avant, apres }) => s.split(avant).join(apres), source);
}

/** La variante « fines » d'un programme « matière », vérifiée : un passage absent ou répété lève une erreur. */
export function versFines(source: string, langue: LangueFine): string {
  const remplacements = remplacementsFines(langue);
  for (const { avant, fois } of remplacements) {
    const n = source.split(avant).length - 1;
    if (!nombreAttendu(fois, n)) throw new Error(`nuanceur de matière fine (${langue}) : passage introuvable ou répété : ${avant.trim().slice(0, 60)}`);
  }
  return appliquerFines(source, remplacements);
}
