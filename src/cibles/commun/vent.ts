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
import { traduireNuanceur, type LangueNuanceur } from './nuanceurs.js';
import type { RemplacementFin } from './matieres-fines.js';
import { appliquerFines, nombreAttendu } from './matieres-fines.js';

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
  let ecart: f32 = vent.w * 0.1 * force * souple * (balancement + fremissement);
  let tombe: f32 = ecart * ecart / max(vent.w, 0.01);
  return vec3f(vent.x * ecart, 0.0 - 0.5 * tombe, vent.y * ecart);
}

fn normaleVentHumalis(n: vec3f, d: vec3f, taille: f32) -> vec3f {
  let pente: vec3f = vec3f(d.x, 0.0, d.z) / max(taille, 0.01);
  let m: vec3f = n + pente * 2.0;
  return m / max(length(m), 0.0001);
}
`;

/**
 * Le vent d'un modèle : la hauteur relative vient de sa boîte (`boite` : x temps, y bas de la boîte, z haut de la boîte,
 * w = 1 si le modèle a la peinture de ce qui plie), l'écart de sa hauteur réelle (boîte × échelle).
 */
export const VENT_MODELE = `
fn ventModeleHumalis(p: vec3f, ancre: vec3f, echelle: f32, yModele: f32, plie: f32, vent: vec4f, boite: vec4f) -> vec3f {
  let haut: f32 = max(boite.z - boite.y, 0.0001);
  var souple: f32 = 0.0 - 1.0;
  if (boite.w > 0.5) {
    souple = plie;
  }
  return ventHumalis(p, ancre, (yModele - boite.y) / haut, souple, boite.x, vec4f(vent.x, vent.y, vent.z, haut * echelle));
}
`;


/**
 * Les remplacements qui font d'un programme de sommets (formes ou instances, matière R1 comprise, et ceux de l'ombre)
 * sa variante « vent ». Appliqués par les moteurs à l'exécution, comme la variante « fines ».
 * - GLSL (un programme) : uniformes `uVent` (direction x, z, force), `uVent2` (temps, bas et haut de la boîte,
 *   peinture), `uVent3` (place du modèle, échelle ; une instance prend les siennes), attribut `aPlie` (location 9).
 * - MSL (une bibliothèque entière) : chaque programme de sommets des formes et des lots reçoit `plieVent` (tampon 9,
 *   lu par le numéro du sommet ; un petit tampon quand le modèle n'a pas de peinture) et `reglagesVent` (tampon 10 :
 *   les trois mêmes float4). La peau ne plie pas (ses programmes gardent leur en-tête).
 * - HLSL (une source entière) : `cbuffer VentHumalis` (b10, les trois mêmes float4) et `Buffer<float> uPlie` (t17, lu
 *   par `SV_VertexID` ; Direct3D niveau 10 n'a pas de StructuredBuffer, et une lecture hors du tampon rend 0).
 */
export function remplacementsVent(langue: Exclude<LangueNuanceur, 'wgsl'>): RemplacementFin[] {
  const fonctions = traduireNuanceur(VENT + VENT_MODELE, langue).replace(/^\n/, '');
  if (langue === 'glsl') {
    const statique = 'ventModeleHumalis(p.xyz, uVent3.xyz, uVent3.w, (p.y - uVent3.y) / max(uVent3.w, 0.0001), aPlie, uVent, uVent2)';
    const instance = 'ventModeleHumalis(p.xyz, aInst3.xyz, length(aInst1.xyz), pNoeud.y, aPlie, uVent, uVent2)';
    return [
      { avant: 'uniform mat4 uModele;\n', apres: 'uniform mat4 uModele;\nuniform vec4 uVent;\nuniform vec4 uVent2;\nuniform vec4 uVent3;\nlayout(location = 9) in float aPlie;\n', fois: 'un' },
      { avant: 'void main() {', apres: `${fonctions}void main() {`, fois: 'un' },
      { avant: '  vec4 p = uModele * vec4(aPosition, 1.0);\n', apres: `  vec4 p = uModele * vec4(aPosition, 1.0);\n  vec3 dVent = ${statique};\n  p.xyz += dVent;\n`, fois: 'peut-etre' },
      { avant: '  vNormale = uNormales * aNormale;', apres: '  vNormale = normaleVentHumalis(uNormales * aNormale, dVent, (uVent2.z - uVent2.y) * uVent3.w);', fois: 'peut-etre' },
      { avant: '  vec4 p = appliquerColonnesHumalis(aInst0, aInst1, aInst2, aInst3, pNoeud);\n', apres: `  vec4 p = appliquerColonnesHumalis(aInst0, aInst1, aInst2, aInst3, pNoeud);\n  vec3 dVent = ${instance};\n  p.xyz += dVent;\n`, fois: 'peut-etre' },
      { avant: '  vNormale = normaleColonnesHumalis(aInst0.xyz, aInst1.xyz, aInst2.xyz, nNoeud);', apres: '  vNormale = normaleVentHumalis(normaleColonnesHumalis(aInst0.xyz, aInst1.xyz, aInst2.xyz, nNoeud), dVent, (uVent2.z - uVent2.y) * length(aInst1.xyz));', fois: 'peut-etre' },
      { avant: '  gl_Position = uLumiereVP * uModele * vec4(aPosition, 1.0);', apres: `  vec4 p = uModele * vec4(aPosition, 1.0);\n  p.xyz += ${statique};\n  gl_Position = uLumiereVP * p;`, fois: 'peut-etre' },
    ];
  }
  if (langue === 'msl') {
    const plie = '(reglagesVent[1].w > 0.5f ? plieVent[vidVent] : -1.0f)';
    const statique = `ventModeleHumalis(p.xyz, reglagesVent[2].xyz, reglagesVent[2].w, (p.y - reglagesVent[2].y) / max(reglagesVent[2].w, 0.0001f), ${plie}, reglagesVent[0], reglagesVent[1])`;
    const instance = `ventModeleHumalis(p.xyz, inst.c3.xyz, length(inst.c1.xyz), pNoeud.y, ${plie}, reglagesVent[0], reglagesVent[1])`;
    const entrees = 'const device float* plieVent [[buffer(9)]], constant float4* reglagesVent [[buffer(10)]], uint vidVent [[vertex_id]]';
    return [
      { avant: 'struct InstanceHumalis { float4 c0; float4 c1; float4 c2; float4 c3; };\n', apres: `struct InstanceHumalis { float4 c0; float4 c1; float4 c2; float4 c3; };\n${fonctions}`, fois: 'un' },
      { avant: ' [[buffer(3)]]) {', apres: ` [[buffer(3)]], ${entrees}) {`, fois: 'tous' },
      { avant: 'uint id [[instance_id]]) {', apres: `uint id [[instance_id]], ${entrees}) {`, fois: 'tous' },
      { avant: '  float4 p = o.modele * float4(s.position, 1.0f);\n', apres: `  float4 p = o.modele * float4(s.position, 1.0f);\n  float3 dVent = ${statique};\n  p.xyz += dVent;\n`, fois: 'un' },
      { avant: '  r.normale = float3x3(o.n0.xyz, o.n1.xyz, o.n2.xyz) * s.normale;', apres: '  r.normale = normaleVentHumalis(float3x3(o.n0.xyz, o.n1.xyz, o.n2.xyz) * s.normale, dVent, (reglagesVent[1].z - reglagesVent[1].y) * reglagesVent[2].w);', fois: 'un' },
      { avant: '  float4 p = appliquerColonnesHumalis(inst.c0, inst.c1, inst.c2, inst.c3, pNoeud);\n', apres: `  float4 p = appliquerColonnesHumalis(inst.c0, inst.c1, inst.c2, inst.c3, pNoeud);\n  float3 dVent = ${instance};\n  p.xyz += dVent;\n`, fois: 'deux' },
      { avant: '  r.normale = normaleColonnesHumalis(inst.c0.xyz, inst.c1.xyz, inst.c2.xyz, nNoeud);', apres: '  r.normale = normaleVentHumalis(normaleColonnesHumalis(inst.c0.xyz, inst.c1.xyz, inst.c2.xyz, nNoeud), dVent, (reglagesVent[1].z - reglagesVent[1].y) * length(inst.c1.xyz));', fois: 'un' },
      { avant: '  return o.lumiereVP * o.modele * float4(s.position, 1.0f);', apres: `  float4 p = o.modele * float4(s.position, 1.0f);\n  p.xyz += ${statique};\n  return o.lumiereVP * p;`, fois: 'un' },
      { avant: '  r.position = o.lumiereVP * o.modele * float4(s.position, 1.0f);', apres: `  float4 p = o.modele * float4(s.position, 1.0f);\n  p.xyz += ${statique};\n  r.position = o.lumiereVP * p;`, fois: 'peut-etre' },
      { avant: '  r.position = o.lumiereVP * appliquerColonnesHumalis(inst.c0, inst.c1, inst.c2, inst.c3, pNoeud);', apres: `  float4 p = appliquerColonnesHumalis(inst.c0, inst.c1, inst.c2, inst.c3, pNoeud);\n  p.xyz += ${instance};\n  r.position = o.lumiereVP * p;`, fois: 'peut-etre' },
    ];
  }
  const plie = '(uVent2.w > 0.5 ? uPlie.Load(vidVent) : -1.0)';
  const statique = `ventModeleHumalis(p.xyz, uVent3.xyz, uVent3.w, (p.y - uVent3.y) / max(uVent3.w, 0.0001), ${plie}, uVent, uVent2)`;
  const instance = `ventModeleHumalis(p.xyz, e.inst3.xyz, length(e.inst1.xyz), pNoeud.y, ${plie}, uVent, uVent2)`;
  return [
    { avant: 'Texture2D uTexture : register(t0);\n', apres: 'cbuffer VentHumalis : register(b10) { float4 uVent; float4 uVent2; float4 uVent3; };\nBuffer<float> uPlie : register(t17);\nTexture2D uTexture : register(t0);\n', fois: 'un' },
    { avant: 'float4 ombreSommets(EntreeHumalis e)', apres: `${fonctions}float4 ombreSommets(EntreeHumalis e)`, fois: 'un' },
    { avant: '(EntreeHumalis e)', apres: '(EntreeHumalis e, uint vidVent : SV_VertexID)', fois: 'tous' },
    { avant: '(EntreeInstanceHumalis e)', apres: '(EntreeInstanceHumalis e, uint vidVent : SV_VertexID)', fois: 'tous' },
    { avant: '  float4 p = mul(uModele, float4(e.position, 1.0));\n', apres: `  float4 p = mul(uModele, float4(e.position, 1.0));\n  float3 dVent = ${statique};\n  p.xyz += dVent;\n`, fois: 'un' },
    { avant: '  s.normale = mul((float3x3)uNormales, e.normale);', apres: '  s.normale = normaleVentHumalis(mul((float3x3)uNormales, e.normale), dVent, (uVent2.z - uVent2.y) * uVent3.w);', fois: 'un' },
    { avant: '  float4 p = appliquerColonnesHumalis(e.inst0, e.inst1, e.inst2, e.inst3, pNoeud);\n', apres: `  float4 p = appliquerColonnesHumalis(e.inst0, e.inst1, e.inst2, e.inst3, pNoeud);\n  float3 dVent = ${instance};\n  p.xyz += dVent;\n`, fois: 'deux' },
    { avant: '  s.normale = normaleColonnesHumalis(e.inst0.xyz, e.inst1.xyz, e.inst2.xyz, nNoeud);', apres: '  s.normale = normaleVentHumalis(normaleColonnesHumalis(e.inst0.xyz, e.inst1.xyz, e.inst2.xyz, nNoeud), dVent, (uVent2.z - uVent2.y) * length(e.inst1.xyz));', fois: 'un' },
    { avant: '  return mul(uVueProjection, mul(uModele, float4(e.position, 1.0)));', apres: `  float4 p = mul(uModele, float4(e.position, 1.0));\n  p.xyz += ${statique};\n  return mul(uVueProjection, p);`, fois: 'un' },
    { avant: '  s.position = mul(uVueProjection, mul(uModele, float4(e.position, 1.0)));', apres: `  float4 p = mul(uModele, float4(e.position, 1.0));\n  p.xyz += ${statique};\n  s.position = mul(uVueProjection, p);`, fois: 'peut-etre' },
    { avant: '  s.position = mul(uVueProjection, appliquerColonnesHumalis(e.inst0, e.inst1, e.inst2, e.inst3, pNoeud));', apres: `  float4 p = appliquerColonnesHumalis(e.inst0, e.inst1, e.inst2, e.inst3, pNoeud);\n  p.xyz += ${instance};\n  s.position = mul(uVueProjection, p);`, fois: 'peut-etre' },
  ];
}

/** La variante « vent » d'un programme de sommets (GLSL) ou d'une bibliothèque (MSL, HLSL), vérifiée : il doit avoir une place à plier. */
export function versVent(source: string, langue: Exclude<LangueNuanceur, 'wgsl'>): string {
  const remplacements = remplacementsVent(langue);
  for (const { avant, fois } of remplacements) {
    const n = source.split(avant).length - 1;
    if (!nombreAttendu(fois, n)) throw new Error(`nuanceur du vent (${langue}) : passage introuvable ou répété : ${avant.trim().slice(0, 60)}`);
  }
  const s = appliquerFines(source, remplacements);
  if (!s.includes('p.xyz += ')) throw new Error(`nuanceur du vent (${langue}) : aucune place à plier dans ce programme`);
  return s;
}
