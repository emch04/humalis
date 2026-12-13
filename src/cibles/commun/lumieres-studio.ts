/**
 * Les lumières de studio et d'architecture (`projecteur` et `panneau lumineux`) :
 * - calcul PBR écrit UNE fois dans le sous-ensemble WGSL des nuanceurs (`traduireNuanceur`), puis traduit
 *   en GLSL ES 3.00 (WebGL 2 / OpenGL ES 3.0), MSL (Metal) et HLSL (Direct3D 11) ;
 * - injecté uniquement lorsqu'au moins une scène emploie `projecteur` ou `panneau` (`// @studio`),
 *   afin qu'une scène sans projecteur ni panneau produise exactement le même code octet pour octet.
 */
import type { NoeudVue } from '../../ri/types.js';
import { LUMIERES_MAX, traduireNuanceur } from './nuanceurs.js';
import { nombreAttendu, type RemplacementFin } from './matieres-fines.js';

/** Nombre maximal de projecteurs et panneaux lumineux combinés par scène dans le moteur Humalis. */
export const LUMIERES_STUDIO_MAX = 8;

/**
 * Éclairage PBR d'un projecteur (`dir.w > -1.5`, cône doux entre `cosExt = dir.w` et `cosInt = col.w`)
 * ou d'un panneau lumineux (`dir.w <= -1.5`, point représentatif sur le rectangle `(axeU.xyz, ±axeU.w)` × `(axeV.xyz, ±axeV.w)`).
 */
export const LUMIERES_STUDIO = `
fn eclairementStudioHumalis(
  p: vec3f,
  n: vec3f,
  v: vec3f,
  base: vec3f,
  metal: f32,
  rugosite: f32,
  pos: vec4f,
  dir: vec4f,
  col: vec4f,
  axeU: vec4f,
  axeV: vec4f
) -> vec3f {
  if (dir.w > -1.5) {
    let d: vec3f = pos.xyz - p;
    let dist: f32 = max(length(d), 0.0001);
    let l: vec3f = d / dist;
    let align: f32 = dot(-l, dir.xyz);
    let cosExt: f32 = dir.w;
    let cosInt: f32 = col.w;
    let t: f32 = clamp((align - cosExt) / max(cosInt - cosExt, 0.0001), 0.0, 1.0);
    let cone: f32 = t * t * (3.0 - 2.0 * t);
    if (cone <= 0.0) {
      return vec3f(0.0, 0.0, 0.0);
    }
    return lumiereHumalis(n, v, l, col.rgb * (attenuationHumalis(dist, pos.w) * cone), base, metal, rugosite);
  }
  let rel: vec3f = p - pos.xyz;
  let cote: f32 = dot(rel, dir.xyz);
  if (cote <= 0.0) {
    return vec3f(0.0, 0.0, 0.0);
  }
  let r: vec3f = reflect(-v, n);
  let rd: f32 = dot(r, dir.xyz);
  var q: vec3f = p;
  if (rd < -0.001) {
    let tPlan: f32 = dot(pos.xyz - p, dir.xyz) / rd;
    if (tPlan > 0.0) {
      q = p + r * tPlan;
    }
  }
  let qRel: vec3f = q - pos.xyz;
  let uCoord: f32 = clamp(dot(qRel, axeU.xyz), -axeU.w, axeU.w);
  let vCoord: f32 = clamp(dot(qRel, axeV.xyz), -axeV.w, axeV.w);
  let pointRect: vec3f = pos.xyz + axeU.xyz * uCoord + axeV.xyz * vCoord;
  let dRect: vec3f = pointRect - p;
  let distRect: f32 = max(length(dRect), 0.0001);
  let lRect: vec3f = dRect / distRect;
  let face: f32 = clamp(dot(-lRect, dir.xyz), 0.0, 1.0);
  return lumiereHumalis(n, v, lRect, col.rgb * (attenuationHumalis(distRect, pos.w) * face), base, metal, rugosite);
}
`;

/** Vrai si au moins une scène de l'application emploie `projecteur` ou `panneau lumineux`. */
export function emploieLesLumieresStudio(application: { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  const texte = JSON.stringify([application.ecrans.map((e) => e.vue), (application.composants ?? []).map((c) => c.vue)]);
  return /"type":"forme","genre":"(projecteur|panneau)"/.test(texte);
}

/**
 * Remplacements injectant les lumières de studio dans n'importe quelle variante de nuanceur de pixels
 * (base, matière détaillée, haute dynamique, lumière indirecte, reflets, matières fines), dans les trois langues GPU.
 */
export function remplacementsStudio(langue: 'glsl' | 'msl' | 'hlsl'): RemplacementFin[] {
  const fonctions = traduireNuanceur(LUMIERES_STUDIO, langue).replace(/^\n/, '');
  const r: RemplacementFin[] = [];

  if (langue === 'glsl') {
    r.push({
      avant: `uniform vec3 uCouleursLumieres[${LUMIERES_MAX}];\n`,
      apres: `uniform vec3 uCouleursLumieres[${LUMIERES_MAX}];\nuniform int uNombreStudio;\nuniform vec4 uStudioPos[${LUMIERES_STUDIO_MAX}];\nuniform vec4 uStudioDir[${LUMIERES_STUDIO_MAX}];\nuniform vec4 uStudioCol[${LUMIERES_STUDIO_MAX}];\nuniform vec4 uStudioU[${LUMIERES_STUDIO_MAX}];\nuniform vec4 uStudioV[${LUMIERES_STUDIO_MAX}];\n`,
      fois: 'un',
    });
    r.push({
      avant: 'float calculerOmbreGl(',
      apres: `${fonctions}float calculerOmbreGl(`,
      fois: 'un',
    });
    r.push({
      avant: '  if (uModeEnv > 0) {',
      apres: `  for (int i = 0; i < ${LUMIERES_STUDIO_MAX}; i++) {\n    if (i >= uNombreStudio) break;\n    c += eclairementStudioHumalis(vPosition, n, v, base, metal, rugosite, uStudioPos[i], uStudioDir[i], uStudioCol[i], uStudioU[i], uStudioV[i]);\n  }\n  if (uModeEnv > 0) {`,
      fois: 'un',
    });
  } else if (langue === 'msl') {
    r.push({
      avant: '  constant LumieresHumalis& l [[buffer(0)]],\n',
      apres: '  constant LumieresHumalis& l [[buffer(0)]],\n  constant float4* studio [[buffer(4)]],\n',
      fois: 'un',
    });
    r.push({
      avant: 'static float calculerOmbreMsl(',
      apres: `${fonctions}static float calculerOmbreMsl(`,
      fois: 'un',
    });
    r.push({
      avant: '  int modeEnv = int(l.brouillard.z);',
      apres: `  int nbStudio = int(studio[0].x);\n  for (int i = 0; i < ${LUMIERES_STUDIO_MAX}; i++) {\n    if (i >= nbStudio) break;\n    int b = 1 + i * 5;\n    c += eclairementStudioHumalis(e.monde, n, v, base, metal, rugosite, studio[b], studio[b + 1], studio[b + 2], studio[b + 3], studio[b + 4]);\n  }\n  int modeEnv = int(l.brouillard.z);`,
      fois: 'un',
    });
  } else {
    r.push({
      avant: 'SamplerComparisonState uEchantillonOmbre : register(s1);\n',
      apres: `SamplerComparisonState uEchantillonOmbre : register(s1);\ncbuffer StudioHumalis : register(b9) { float4 uStudioMeta; float4 uStudioPos[${LUMIERES_STUDIO_MAX}]; float4 uStudioDir[${LUMIERES_STUDIO_MAX}]; float4 uStudioCol[${LUMIERES_STUDIO_MAX}]; float4 uStudioU[${LUMIERES_STUDIO_MAX}]; float4 uStudioV[${LUMIERES_STUDIO_MAX}]; };\n`,
      fois: 'un',
    });
    r.push({
      avant: 'float calculerOmbreHlsl(',
      apres: `${fonctions}float calculerOmbreHlsl(`,
      fois: 'un',
    });
    r.push({
      avant: '  int modeEnv = (int)uBrouillard.z;',
      apres: `  int nbStudio = (int)uStudioMeta.x;\n  for (int i = 0; i < ${LUMIERES_STUDIO_MAX}; i++) {\n    if (i >= nbStudio) break;\n    c += eclairementStudioHumalis(e.monde, n, v, base, metal, rugosite, uStudioPos[i], uStudioDir[i], uStudioCol[i], uStudioU[i], uStudioV[i]);\n  }\n  int modeEnv = (int)uBrouillard.z;`,
      fois: 'un',
    });
  }

  return r;
}

/** Applique les remplacements studio sur un nuanceur et vérifie chaque occurrence (pour les tests). */
export function versStudio(source: string, langue: 'glsl' | 'msl' | 'hlsl'): string {
  let s = source;
  for (const r of remplacementsStudio(langue)) {
    const nb = s.split(r.avant).length - 1;
    if (!nombreAttendu(r.fois, nb)) {
      throw new Error(`lumières studio (${langue}) : passage attendu (${r.fois}), trouvé ${nb} fois : ${r.avant.slice(0, 60)}`);
    }
    if (nb > 0) s = s.split(r.avant).join(r.apres);
  }
  return s;
}
