/**
 * Le palier R3 du rendu réaliste, côté affichage : la lumière indirecte cuite (phrase 67) lue par les nuanceurs.
 *
 * Les sondes arrivent dans quatre textures 3D : trois RGBA16F (rouge, vert, bleu : a, bx, by, bz, la lumière reçue
 * divisée par π valant max(0, a + b·n)) et une RGBA8 (part de ciel, vie). Le nuanceur lit la sonde au point décalé le
 * long de la normale (un tiers de pas, contre les fuites), avec le filtrage linéaire de la carte : quatre lectures
 * par pixel, rien d'autre. La lumière ainsi lue remplace l'ambiance automatique ; une « lumiere ambiante » écrite
 * reste ajoutée par-dessus (choix C6). La part de ciel atténue le reflet du ciel dans un lieu fermé.
 *
 * Les fonctions sont écrites une fois (sous-ensemble de WGSL) ; les programmes « indirecte » sont tirés des
 * programmes de pixels d'avant (base, matière R1, haute dynamique R2) par des remplacements vérifiés : un passage
 * absent ou répété lève une erreur à la compilation de Humalis.
 */
import type { NoeudVue } from '../../ri/types.js';
import { scenesDe } from '../../ri/jeux.js';
import { remplacerUnique, remplacerTout, traduireNuanceur, type LangueNuanceur } from './nuanceurs.js';

/** La lecture des sondes : la même formule que `lireSonde` de la cuisson (src/ri/lumiere/cuisson.ts). */
export const SONDES = `
fn coordSondesHumalis(p: vec3f, n: vec3f, origine: vec3f, pas: f32, taille: vec3f) -> vec3f {
  let q: vec3f = (p + n * (pas * 0.3) - origine) / pas;
  let f: vec3f = clamp(q, vec3f(0.0, 0.0, 0.0), taille - vec3f(1.0, 1.0, 1.0));
  return (f + vec3f(0.5, 0.5, 0.5)) / taille;
}

fn irradianceHumalis(r: vec4f, g: vec4f, b: vec4f, n: vec3f) -> vec3f {
  let e: vec3f = vec3f(r.x + dot(vec3f(r.y, r.z, r.w), n), g.x + dot(vec3f(g.y, g.z, g.w), n), b.x + dot(vec3f(b.y, b.z, b.w), n));
  return max(e, vec3f(0.0, 0.0, 0.0));
}
`;

/** Les unités de texture des sondes (web et Android : 11 à 14 ; Metal : texture(11) à (14) ; Direct3D : t11 à t14). */
export const UNITES_SONDES = [11, 12, 13, 14] as const;

/** Ce que chaque langue appelle la place, l'ambiance et l'échantillonnage. */
const LANGUES: Record<'glsl' | 'msl' | 'hlsl', { ambiance: string; place: string; lire: (t: string) => string; vec3: string; vec4: string; type: string }> = {
  glsl: { ambiance: 'uAmbiante', place: 'vPosition', lire: (t) => `texture(${t}, coordSondes)`, vec3: 'vec3', vec4: 'vec4', type: 'float' },
  msl: { ambiance: 'l.ambiante.rgb', place: 'e.monde', lire: (t) => `${t}.sample(s, coordSondes)`, vec3: 'float3', vec4: 'float4', type: 'float' },
  hlsl: { ambiance: 'uAmbiante.rgb', place: 'e.monde', lire: (t) => `${t}.Sample(uEchantillon, coordSondes)`, vec3: 'float3', vec4: 'float4', type: 'float' },
};

/** Un programme de pixels d'avant (base, R1, R2) devenu programme « indirecte ». */
export function versIndirecte(source: string, langue: Exclude<LangueNuanceur, 'wgsl'>): string {
  const L = LANGUES[langue];
  const fonctions = traduireNuanceur(SONDES, langue);
  let s = source;
  if (langue === 'glsl') {
    s = remplacerUnique(s, 'precision highp float;\n', 'precision highp float;\nprecision highp sampler3D;\n');
    s = remplacerUnique(s, '\nout vec4 sortie;\n', `\nuniform sampler3D uSondes0;\nuniform sampler3D uSondes1;\nuniform sampler3D uSondes2;\nuniform sampler3D uSondesCiel;\nuniform vec3 uSondesOrigine;\nuniform float uSondesPas;\nuniform vec3 uSondesTaille;\nout vec4 sortie;\n${fonctions}`);
  } else if (langue === 'msl') {
    s = remplacerUnique(s, 'static float calculerOmbreMsl(', `${fonctions}\nstatic float calculerOmbreMsl(`);
    s = remplacerUnique(s, '  sampler sOmbre [[sampler(1)]]\n) {', `  sampler sOmbre [[sampler(1)]],\n  texture3d<float> sondes0 [[texture(${UNITES_SONDES[0]})]],\n  texture3d<float> sondes1 [[texture(${UNITES_SONDES[1]})]],\n  texture3d<float> sondes2 [[texture(${UNITES_SONDES[2]})]],\n  texture3d<float> sondesCiel [[texture(${UNITES_SONDES[3]})]],\n  constant float4* sondes [[buffer(2)]]\n) {`);
  } else {
    s = remplacerUnique(s, 'SamplerComparisonState uEchantillonOmbre : register(s1);\n', `SamplerComparisonState uEchantillonOmbre : register(s1);\nTexture3D uSondes0 : register(t${UNITES_SONDES[0]});\nTexture3D uSondes1 : register(t${UNITES_SONDES[1]});\nTexture3D uSondes2 : register(t${UNITES_SONDES[2]});\nTexture3D uSondesCiel : register(t${UNITES_SONDES[3]});\ncbuffer SondesHumalis : register(b5) { float4 uSondesOrigine; float4 uSondesTaille; };\n${fonctions}`);
  }
  const origine = langue === 'glsl' ? 'uSondesOrigine' : langue === 'msl' ? 'sondes[0].xyz' : 'uSondesOrigine.xyz';
  const pas = langue === 'glsl' ? 'uSondesPas' : langue === 'msl' ? 'sondes[0].w' : 'uSondesOrigine.w';
  const taille = langue === 'glsl' ? 'uSondesTaille' : langue === 'msl' ? 'sondes[1].xyz' : 'uSondesTaille.xyz';
  const noms = langue === 'glsl' ? ['uSondes0', 'uSondes1', 'uSondes2', 'uSondesCiel'] : langue === 'msl' ? ['sondes0', 'sondes1', 'sondes2', 'sondesCiel'] : ['uSondes0', 'uSondes1', 'uSondes2', 'uSondesCiel'];
  const lecture = [
    `  ${L.vec3} coordSondes = coordSondesHumalis(${L.place}, n, ${origine}, ${pas}, ${taille});`,
    `  ${L.vec3} irradianceSondes = irradianceHumalis(${L.lire(noms[0]!)}, ${L.lire(noms[1]!)}, ${L.lire(noms[2]!)}, n);`,
    `  ${L.type} cielSondes = ${L.lire(noms[3]!)}.r;`,
  ].join('\n');
  // La ligne de l'ambiance existe sous deux formes : « … * base; » ou, avec la matière R1, « … * base * ao; ».
  const avant = `  ${L.vec3} c = ${L.ambiance} * base`;
  if (!s.includes(avant)) throw new Error(`lumière indirecte : la ligne de l’ambiance est introuvable (${langue})`);
  s = remplacerUnique(s, avant, `${lecture}\n  ${L.vec3} c = (${L.ambiance} + irradianceSondes) * base`);
  s = remplacerTout(s, 'refletEnvironnementHumalis(n, v, base, metal, rugosite, env)', 'refletEnvironnementHumalis(n, v, base, metal, rugosite, env) * cielSondes');
  return s;
}

// ─── Les points d'accroche ───

/**
 * Les points d'accroche d'un effet du palier R3 dans les moteurs, comme ceux du rendu réaliste (R2) :
 * - `// @<nom>:debut` … `// @<nom>:fin` et les lignes finies par `// @<nom>` : gardés seulement avec l'effet ;
 * - les lignes finies par `// @!<nom>` : gardées seulement sans lui (la ligne d'avant, à l'identique).
 */
export function filtrerAccroche(source: string, nom: string, actif: boolean): string {
  const debut = `// @${nom}:debut`;
  const fin = `// @${nom}:fin`;
  const avec = ` // @${nom}`;
  const sans = ` // @!${nom}`;
  if (!source.includes(`@${nom}`) && !source.includes(`@!${nom}`)) return source;
  const sortie: string[] = [];
  let dansBloc = false;
  for (const ligne of source.split('\n')) {
    const net = ligne.trim();
    if (net === debut) { dansBloc = true; continue; }
    if (net === fin) { dansBloc = false; continue; }
    if (dansBloc) { if (actif) sortie.push(ligne); continue; }
    if (ligne.endsWith(avec)) { if (actif) sortie.push(ligne.slice(0, -avec.length)); continue; }
    if (ligne.endsWith(sans)) { if (!actif) sortie.push(ligne.slice(0, -sans.length)); continue; }
    sortie.push(ligne);
  }
  return sortie.join('\n');
}

/** Vrai si au moins une scène de l'application a « lumiere indirecte ». */
export function emploieLaLumiereIndirecte(application: { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  for (const e of [...application.ecrans, ...(application.composants ?? [])]) {
    for (const s of scenesDe(e.vue)) if (s.indirecte) return true;
  }
  return false;
}

/** Vrai si au moins une scène de l'application a « lumiere indirecte qui suit le soleil » (R3d). */
export function emploieLeSuiviDuSoleil(application: { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  for (const e of [...application.ecrans, ...(application.composants ?? [])]) {
    for (const s of scenesDe(e.vue)) if (s.indirecte?.suitLeSoleil) return true;
  }
  return false;
}

/** Vrai si au moins une scène de l'application dessine de l'eau (palier R3, phrase 69). */
export function emploieLEau(application: { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  return /"type":"forme","genre":"eau"/.test(JSON.stringify([application.ecrans.map((e) => e.vue), (application.composants ?? []).map((c) => c.vue)]));
}

/** Vrai si au moins une scène de l'application a des rayons du soleil dans son brouillard (palier R3, phrase 70). */
export function emploieLesRayons(application: { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  return /"rayons":true/.test(JSON.stringify([application.ecrans.map((e) => e.vue), (application.composants ?? []).map((c) => c.vue)]));
}

/** Vrai si l'application emploie au moins une phrase du palier R3 (lumière indirecte, lieu de reflets, eau, rayons). */
export function emploieLeR3(application: { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  return emploieLaLumiereIndirecte(application) || emploieLEau(application) || emploieLesRayons(application) || emploieLesReflets(application);
}

/** Vrai si au moins une scène de l'application a un lieu de reflets (palier R3, phrase 68). */
export function emploieLesReflets(application: { ecrans: { vue: NoeudVue[] }[]; composants?: { vue: NoeudVue[] }[] }): boolean {
  return /"type":"forme","genre":"reflets"/.test(JSON.stringify([application.ecrans.map((e) => e.vue), (application.composants ?? []).map((c) => c.vue)]));
}
