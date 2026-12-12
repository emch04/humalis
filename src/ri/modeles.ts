/**
 * Les modèles 3d (niveau 3 des jeux, plan 2026-12-01-jeux-niveaux-2-3, phrases 23 et 24) : « modele "voiture.glb" ».
 *
 * La commande lit chaque modèle glTF 2.0 à la compilation (un .glb, ou un .gltf avec ses fichiers) et le convertit
 * dans un format simple, propre à Humalis, le même pour chaque cible (« .hmod ») : des listes de nombres à plat
 * (positions, normales, coordonnées de texture, indices, articulations et poids), les matériaux (couleur, métal,
 * rugosité, image de la couleur), les nœuds, les peaux et les animations. Chaque cible n'a ainsi qu'un lecteur
 * simple, au lieu d'un lecteur glTF complet ; les accesseurs entrelacés, normalisés ou clairsemés, les normales
 * absentes et les courbes cubiques sont réglés ici, une fois.
 *
 * Le format : « HMOD », la version (1, ou 2 quand un matériau porte un réglage du palier R1 : lueur, occlusion, alpha,
 * double face, textures déplacées ou second jeu d'UV ; 3 quand il porte un réglage du palier R4 : vernis, transmission,
 * velours, translucidité, ou ce qui plie au vent ; les lecteurs lisent les trois), la longueur du JSON, le JSON (complété d'espaces jusqu'à un multiple de
 * 4 octets), puis les données. Chaque liste est donnée par [début en octets dans les données, nombre d'éléments] ;
 * les nombres sont des flottants de 32 bits, les indices des entiers de 32 bits, tous en petit-boutiste.
 */
import { posix } from 'node:path';
import { cheminDeRessource, signatureImage } from './chemins-ressources.js';
import type { Application } from './types.js';
import type { InfoMedia } from './medias.js';
import { lireEnteteKtx2 } from '../medias/ktx2.js';

const TAILLES: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 };
const OCTETS: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const EXTENSIONS_PRISES = new Set(['KHR_texture_basisu', 'KHR_texture_transform', 'KHR_materials_emissive_strength']);
const NON_PRIS = ['KHR_draco_mesh_compression', 'EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp_LOSSY'];
/** Nombre maximal d'os par peau pris en charge sur la carte graphique (UBO de 8 Ko ≤ 16 Ko en OpenGL ES 3.0). */
export const OS_MAX_PEAU = 128;

type Json = Record<string, unknown>;
type Vec = number[];

/** Ce que la conversion rend : le fichier .hmod, et ce qu'il faut savoir du modèle à la compilation. */
export interface ModeleConverti {
  octets: Uint8Array;
  animations: string[];
  boite: { min: Vec; max: Vec };
  sommets: number;
  aDesPeaux: boolean;
}

// ─── Les matrices (4 × 4, par colonnes, comme glTF) ───

const IDENTITE: Vec = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function multiplier(a: Vec, b: Vec): Vec {
  const r = new Array(16).fill(0);
  for (let c = 0; c < 4; c++) for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) r[c * 4 + l] += a[k * 4 + l]! * b[c * 4 + k]!;
  return r;
}
function depuisTRS(t: Vec, q: Vec, s: Vec): Vec {
  const [x, y, z, w] = q as [number, number, number, number];
  const [sx, sy, sz] = s as [number, number, number];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    t[0]!, t[1]!, t[2]!, 1,
  ];
}
const appliquer = (m: Vec, p: Vec): Vec => [0, 1, 2].map((l) => m[l]! * p[0]! + m[4 + l]! * p[1]! + m[8 + l]! * p[2]! + m[12 + l]!);

/** Les champs d'un matériau qui demandent le .hmod version 2 (palier R1 du rendu réaliste). */
const CHAMPS_R1 = new Set(['lueur', 'forceLueur', 'textureLueur', 'occlusion', 'forceOcclusion', 'alpha', 'seuil', 'doubleFace', 'transformations', 'uv2']);
/** Les champs d'un matériau qui demandent le .hmod version 3 (palier R4 : les matières fines). */
const CHAMPS_R4 = new Set(['vernis', 'rugositeVernis', 'transparence', 'refraction', 'velours', 'couleurVelours', 'rugositeVelours', 'translucidite', 'epaisseur', 'teinteVolume']);

/** Ce que l'appelant sait du modèle : « avec feuillage » quelque part (palier R4, phrase 72). */
export interface OptionsConversion {
  feuillage?: boolean;
}

/**
 * Les matières fines d'un matériau glTF (palier R4) : chaque champ n'est écrit que s'il change quelque chose.
 * Le velours garde sa couleur (sheenColorFactor) et sa force (sa plus grande composante) ; la transmission prend
 * l'indice du glTF (1,5) quand KHR_materials_ior manque ; l'épaisseur et la teinte du volume ne servent qu'à une
 * matière qui laisse passer la lumière.
 */
function matieresFines(ext: Json): Json {
  const r4: Json = {};
  const vernis = ext.KHR_materials_clearcoat as Json | undefined;
  if (vernis && Number(vernis.clearcoatFactor ?? 0) > 0) {
    r4.vernis = Number(vernis.clearcoatFactor);
    if (vernis.clearcoatRoughnessFactor !== undefined) r4.rugositeVernis = Number(vernis.clearcoatRoughnessFactor);
  }
  const transmission = ext.KHR_materials_transmission as Json | undefined;
  if (transmission && Number(transmission.transmissionFactor ?? 0) > 0) {
    r4.transparence = Number(transmission.transmissionFactor);
    r4.refraction = Number((ext.KHR_materials_ior as Json | undefined)?.ior ?? 1.5);
  }
  const velours = ext.KHR_materials_sheen as Json | undefined;
  const couleurVelours = ((velours?.sheenColorFactor as number[] | undefined) ?? [0, 0, 0]).map(Number);
  if (Math.max(...couleurVelours) > 0) {
    r4.velours = Math.min(1, Math.max(...couleurVelours));
    r4.couleurVelours = couleurVelours;
    if (velours!.sheenRoughnessFactor !== undefined) r4.rugositeVelours = Number(velours!.sheenRoughnessFactor);
  }
  const diffuse = ext.KHR_materials_diffuse_transmission as Json | undefined;
  if (diffuse && Number(diffuse.diffuseTransmissionFactor ?? 0) > 0) r4.translucidite = Number(diffuse.diffuseTransmissionFactor);
  const volume = ext.KHR_materials_volume as Json | undefined;
  if (volume && (r4.transparence !== undefined || r4.translucidite !== undefined) && Number(volume.thicknessFactor ?? 0) > 0) {
    r4.epaisseur = Number(volume.thicknessFactor);
    const teinte = ((volume.attenuationColor as number[] | undefined) ?? [1, 1, 1]).map(Number);
    if (teinte.some((v) => v !== 1)) r4.teinteVolume = teinte;
  }
  return r4;
}

/**
 * KHR_texture_transform en matrice 3 × 2 (par lignes) : u' = a·u + b·v + c, v' = d·u + e·v + f. La spécification
 * compose translation × rotation × échelle ; la rotation tourne les UV dans le sens inverse des aiguilles d'une montre.
 */
function matriceUv(tt: Json): number[] {
  const [ox, oy] = ((tt.offset as number[] | undefined) ?? [0, 0]).map(Number) as [number, number];
  const [sx, sy] = ((tt.scale as number[] | undefined) ?? [1, 1]).map(Number) as [number, number];
  const r = Number(tt.rotation ?? 0);
  const c = Math.cos(r);
  const s = Math.sin(r);
  const net = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);
  return [net(c * sx), net(s * sy), ox, net(-s * sx), net(c * sy), oy];
}

// ─── La lecture du fichier ───

function decouper(
  fichier: string,
  octets: Uint8Array,
  lire: (chemin: string) => Uint8Array | undefined,
  verifierTaillesExternes = true,
): { json: Json; tampons: Uint8Array[]; dossier: string } {
  const dossier = posix.dirname(fichier.split('\\').join('/'));
  let json: Json;
  let bin: Uint8Array | undefined;
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  if (octets.byteLength >= 12 && vue.getUint32(0, true) === 0x46546c67) {
    if (vue.getUint32(4, true) !== 2) throw new Error(`« ${fichier} » est un glTF ${vue.getUint32(4, true)} : Humalis lit le glTF 2.0 (le format exporté par Blender aujourd'hui).`);
    const longueurTotale = vue.getUint32(8, true);
    if (longueurTotale < 12 || longueurTotale !== octets.byteLength) {
      throw new Error(`« ${fichier} » : taille .glb invalide ou fichier tronqué (${octets.byteLength} octets lus pour ${longueurTotale} annoncés).`);
    }
    let position = 12;
    let texte: string | undefined;
    while (position + 8 <= longueurTotale) {
      const longueur = vue.getUint32(position, true);
      if (longueur > longueurTotale - position - 8) throw new Error(`« ${fichier} » : morceau .glb tronqué.`);
      const genre = vue.getUint32(position + 4, true);
      const morceau = octets.subarray(position + 8, position + 8 + longueur);
      if (genre === 0x4e4f534a) texte = new TextDecoder().decode(morceau);
      else if (genre === 0x004e4942 && bin === undefined) bin = morceau;
      position += 8 + longueur;
    }
    if (position !== longueurTotale) throw new Error(`« ${fichier} » : en-tête de morceau .glb tronqué.`);
    if (texte === undefined) throw new Error(`« ${fichier} » n'a pas de partie JSON : ce n'est pas un .glb lisible.`);
    try {
      json = JSON.parse(texte) as Json;
    } catch {
      throw new Error(`« ${fichier} » : la partie JSON du .glb ne se lit pas.`);
    }
  } else {
    try {
      json = JSON.parse(new TextDecoder().decode(octets)) as Json;
    } catch {
      throw new Error(`« ${fichier} » n'est pas un modèle glTF lisible : exportez-le en .glb (Blender : Fichier › Exporter › glTF 2.0).`);
    }
  }
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Error(`« ${fichier} » n'est pas un modèle glTF lisible : son JSON n'est pas un objet.`);
  const version = String((json.asset as Json | undefined)?.version ?? '');
  if (!version.startsWith('2')) throw new Error(`« ${fichier} » est un glTF ${version || 'sans version'} : Humalis lit le glTF 2.0.`);
  const requises = (json.extensionsRequired as string[] | undefined) ?? [];
  const refusee = requises.find((e) => NON_PRIS.includes(e)) ?? requises.find((e) => !EXTENSIONS_PRISES.has(e));
  if (refusee) throw new Error(`« ${fichier} » demande l'extension « ${refusee} », que Humalis ne lit pas encore : exportez-le sans compression (Blender : décochez « Compression »).`);
  const tampons = ((json.buffers as Json[] | undefined) ?? []).map((b, i) => {
    const longueurAnnoncee = b.byteLength === undefined ? undefined : Number(b.byteLength);
    if (longueurAnnoncee !== undefined && (!Number.isSafeInteger(longueurAnnoncee) || longueurAnnoncee < 0)) {
      throw new Error(`le tampon ${i} de « ${fichier} » annonce une taille invalide (${JSON.stringify(b.byteLength)}).`);
    }
    const verifierTaille = (tampon: Uint8Array) => {
      if (longueurAnnoncee !== undefined && tampon.byteLength < longueurAnnoncee) {
        throw new Error(`le tampon ${i} de « ${fichier} » est tronqué (${tampon.byteLength} octets lus pour ${longueurAnnoncee} annoncés).`);
      }
      return tampon;
    };
    const uri = b.uri as string | undefined;
    if (uri === undefined) {
      if (i !== 0 || !bin) throw new Error(`le tampon ${i} de « ${fichier} » n'a pas de données.`);
      return verifierTaille(bin);
    }
    if (uri.startsWith('data:')) {
      const virgule = uri.indexOf(',');
      if (virgule < 0 || !uri.slice(0, virgule).includes(';base64')) {
        throw new Error(`le tampon ${i} de « ${fichier} » a une adresse data: mal formée.`);
      }
      return verifierTaille(Uint8Array.from(Buffer.from(uri.slice(virgule + 1), 'base64')));
    }
    const chemin = cheminDeRessource(dossier, uri, fichier, true);
    if (!/\.bin$/i.test(chemin)) {
      throw new Error(`le tampon « ${chemin} » de « ${fichier} » doit être un fichier binaire .bin.`);
    }
    const lu = lire(chemin);
    if (!lu) throw new Error(`le fichier « ${chemin} » de « ${fichier} » est introuvable.`);
    return verifierTaillesExternes ? verifierTaille(lu) : lu;
  });
  return { json, tampons, dossier };
}

/**
 * Les fichiers qu'un modèle glTF nomme à côté de lui (ses tampons .bin et ses images), chacun par son chemin depuis le
 * dossier du programme (comme le fichier du modèle) ; sans les données écrites dans le fichier (« data: ») ni celles
 * du morceau binaire d'un .glb. Pour les cibles qui recopient le modèle tel qu'il est écrit (Godot l'importe lui-même).
 */
export function fichiersDuGltf(fichier: string, octets: Uint8Array): string[] {
  const { json, dossier } = decouper(fichier, octets, () => new Uint8Array(0), false);
  const trouves: string[] = [];
  for (const element of (Array.isArray(json.buffers) ? json.buffers : []) as Json[]) {
    const uri = element?.uri;
    if (typeof uri !== 'string' || uri.startsWith('data:')) continue;
    const chemin = cheminDeRessource(dossier, uri, fichier, true);
    if (!/\.bin$/i.test(chemin)) throw new Error(`le tampon « ${chemin} » de « ${fichier} » doit être un fichier binaire .bin.`);
    if (!trouves.includes(chemin)) trouves.push(chemin);
  }
  for (const element of (Array.isArray(json.images) ? json.images : []) as Json[]) {
    const uri = element?.uri;
    if (typeof uri !== 'string' || uri.startsWith('data:')) continue;
    const chemin = cheminDeRessource(dossier, uri, fichier, true);
    if (!/\.(png|jpe?g|webp|ktx2)$/i.test(chemin)) {
      throw new Error(`l'image « ${chemin} » de « ${fichier} » n'est pas une image PNG, JPEG, WebP ou KTX2.`);
    }
    if (!trouves.includes(chemin)) trouves.push(chemin);
  }
  return trouves;
}

/** Les nombres d'un accesseur : `n` éléments de `taille` composantes, en nombres (les entiers normalisés ramenés à 0 … 1 ou -1 … 1). */
/** Les nombres qu'un accesseur peut annoncer (64 M : bien au-delà d'un modèle de jeu, bien en deçà de la mémoire). */
const MAX_VALEURS_ACCESSEUR = 64 * 1024 * 1024;
/** Sans tampon sous-jacent (accesseur virtuel nul ou clairsemé), limite stricte pour bloquer les bombes JSON. */
const MAX_VALEURS_SANS_TAMPON = 65_536;

function accesseur(json: Json, tampons: Uint8Array[], index: number, fichier: string): { valeurs: number[]; n: number; taille: number } {
  const a = ((json.accessors as Json[] | undefined) ?? [])[index];
  if (!a) throw new Error(`« ${fichier} » nomme un accesseur ${index} qui n'existe pas.`);
  const n = Number(a.count);
  const taille = TAILLES[String(a.type)];
  if (!taille) throw new Error(`« ${fichier} » : un accesseur a un type d’élément inconnu (${JSON.stringify(a.type ?? null)}).`);
  const genre = Number(a.componentType);
  const octets = OCTETS[genre];
  if (!octets) throw new Error(`« ${fichier} » : un accesseur a un type de nombres inconnu (${JSON.stringify(a.componentType ?? null)}).`);
  // Le nombre d'éléments est vérifié avant toute allocation : un accesseur qui annonce des centaines de millions de
  // matrices demandait des gigaoctets avant de découvrir que son tampon n'en a pas.
  const plafond = a.bufferView === undefined ? MAX_VALEURS_SANS_TAMPON : MAX_VALEURS_ACCESSEUR;
  if (!Number.isSafeInteger(n) || n < 0 || n * taille > plafond) {
    throw new Error(`« ${fichier} » : un accesseur annonce ${JSON.stringify(a.count ?? null)} éléments (un entier, au plus ${Math.floor(plafond / taille)} ${a.bufferView === undefined ? 'sans tampon' : 'pour ce type'}).`);
  }
  const normalise = a.normalized === true;
  /** La vue d'un tampon, vérifiée : « combien » éléments de « largeur » octets, au pas donné, tiennent dans la vue. */
  const plage = (bv: Json | undefined, debut: number, combien: number, largeur: number) => {
    const tampon = bv ? tampons[Number(bv.buffer)] : undefined;
    if (!bv || !tampon) throw new Error(`« ${fichier} » : un accesseur nomme une vue ou un tampon qui n'existe pas.`);
    const decalage = Number(bv.byteOffset ?? 0);
    const longueur = Number(bv.byteLength);
    const pas = Number(bv.byteStride) || largeur;
    const fin = combien === 0 ? 0 : debut + (combien - 1) * pas + largeur;
    if (![decalage, longueur, debut, pas].every((x) => Number.isSafeInteger(x) && x >= 0) || decalage + longueur > tampon.byteLength || fin > longueur) {
      throw new Error(`« ${fichier} » : un accesseur lit au-delà de son tampon.`);
    }
    return { vue: new DataView(tampon.buffer, tampon.byteOffset, tampon.byteLength), base: decalage + debut, pas };
  };
  const valeurs = new Array<number>(n * taille).fill(0);
  const lireDe = (bv: Json | undefined, debut: number, combien: number, cible: (i: number, v: number) => void, tailleElement: number) => {
    const { vue, base, pas } = plage(bv, debut, combien, tailleElement * octets);
    for (let i = 0; i < combien; i++) {
      for (let c = 0; c < tailleElement; c++) {
        const o = base + i * pas + c * octets;
        let v: number;
        switch (genre) {
          case 5120: v = vue.getInt8(o); if (normalise) v = Math.max(v / 127, -1); break;
          case 5121: v = vue.getUint8(o); if (normalise) v /= 255; break;
          case 5122: v = vue.getInt16(o, true); if (normalise) v = Math.max(v / 32767, -1); break;
          case 5123: v = vue.getUint16(o, true); if (normalise) v /= 65535; break;
          case 5125: v = vue.getUint32(o, true); break;
          default: v = vue.getFloat32(o, true);
        }
        cible(i * tailleElement + c, v);
      }
    }
  };
  const vues = (json.bufferViews as Json[] | undefined) ?? [];
  if (a.bufferView !== undefined) lireDe(vues[Number(a.bufferView)], Number(a.byteOffset) || 0, n, (i, v) => (valeurs[i] = v), taille);
  const clairseme = a.sparse as Json | undefined;
  if (clairseme) {
    const combien = Number(clairseme.count);
    const indices: number[] = [];
    const idx = (clairseme.indices as Json | undefined) ?? {};
    const genreIdx = Number(idx.componentType);
    const octetsIdx = OCTETS[genreIdx];
    if (!Number.isSafeInteger(combien) || combien < 0 || combien > n || !octetsIdx || ![5121, 5123, 5125].includes(genreIdx)) {
      throw new Error(`« ${fichier} » : un accesseur clairsemé est mal formé.`);
    }
    // Pas d'en-tête de pas pour les indices clairsemés : ils se suivent.
    const { vue: vI, base: baseI } = plage({ ...(vues[Number(idx.bufferView)] ?? {}), byteStride: octetsIdx }, Number(idx.byteOffset) || 0, combien, octetsIdx);
    for (let i = 0; i < combien; i++) {
      const o = baseI + i * octetsIdx;
      const indice = genreIdx === 5121 ? vI.getUint8(o) : genreIdx === 5123 ? vI.getUint16(o, true) : vI.getUint32(o, true);
      if (indice >= n) throw new Error(`« ${fichier} » : un accesseur clairsemé désigne l'élément ${indice}, au-delà de ses ${n} éléments.`);
      indices.push(indice);
    }
    const val = (clairseme.values as Json | undefined) ?? {};
    lireDe(vues[Number(val.bufferView)], Number(val.byteOffset) || 0, combien, (i, v) => (valeurs[indices[Math.floor(i / taille)]! * taille + (i % taille)] = v), taille);
  }
  return { valeurs, n, taille };
}

/** Des normales lisses, quand le modèle n'en a pas : la somme des normales des triangles voisins. */
function normalesDe(positions: number[], indices: number[]): number[] {
  const normales = new Array<number>(positions.length).fill(0);
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const [a, b, c] = [indices[i]!, indices[i + 1]!, indices[i + 2]!];
    const p = (k: number) => [positions[k * 3]!, positions[k * 3 + 1]!, positions[k * 3 + 2]!];
    const [pa, pb, pc] = [p(a), p(b), p(c)];
    const u = [pb[0]! - pa[0]!, pb[1]! - pa[1]!, pb[2]! - pa[2]!];
    const v = [pc[0]! - pa[0]!, pc[1]! - pa[1]!, pc[2]! - pa[2]!];
    const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
    for (const k of [a, b, c]) for (let j = 0; j < 3; j++) normales[k * 3 + j]! += n[j]!;
  }
  for (let k = 0; k < normales.length; k += 3) {
    const l = Math.hypot(normales[k]!, normales[k + 1]!, normales[k + 2]!) || 1;
    for (let j = 0; j < 3; j++) normales[k + j] = normales[k + j]! / l;
  }
  return normales;
}

/**
 * Convertit un modèle glTF 2.0 au format .hmod ; `lire` rend les octets d'un fichier relatif au fichier Humalis. Un
 * modèle vient souvent d'ailleurs : une partie absente ou du mauvais type (une erreur interne du moteur JavaScript)
 * devient un refus en français, jamais un message anglais ni une pile.
 */
export function convertirModele(fichier: string, lire: (chemin: string) => Uint8Array | undefined, options: OptionsConversion = {}): ModeleConverti {
  try {
    return convertirModeleSansFilet(fichier, lire, options);
  } catch (erreur) {
    if (erreur instanceof TypeError || erreur instanceof RangeError) {
      throw new Error(`« ${fichier} » est un modèle glTF mal formé : une partie attendue manque ou n’a pas le bon type.`, { cause: erreur });
    }
    throw erreur;
  }
}

function convertirModeleSansFilet(fichier: string, lire: (chemin: string) => Uint8Array | undefined, options: OptionsConversion): ModeleConverti {
  const octets = lire(fichier);
  if (!octets) throw new Error(`le modèle « ${fichier} » est introuvable (il est cherché à côté du fichier Humalis).`);
  const { json, tampons, dossier } = decouper(fichier, octets, lire);
  const donnees: Uint8Array[] = [];
  let taille = 0;
  const ajouter = (morceau: Uint8Array): number => {
    const debut = taille;
    donnees.push(morceau);
    taille += morceau.byteLength;
    const reste = (4 - (taille % 4)) % 4;
    if (reste) {
      donnees.push(new Uint8Array(reste));
      taille += reste;
    }
    return debut;
  };
  const flottants = (v: number[]): [number, number] => [ajouter(new Uint8Array(Float32Array.from(v).buffer)), v.length];
  const entiers = (v: number[]): [number, number] => [ajouter(new Uint8Array(Uint32Array.from(v).buffer)), v.length];
  const acc = (i: number) => accesseur(json, tampons, i, fichier);

  // Les images (PNG, JPEG, WebP), dans le fichier ou à côté.
  const images = ((json.images as Json[] | undefined) ?? []).map((im) => {
    let morceau: Uint8Array;
    let type = String(im.mimeType ?? '');
    if (im.bufferView !== undefined) {
      const vues = (json.bufferViews as Json[] | undefined) ?? [];
      const bv = vues[Number(im.bufferView)];
      const t = bv ? tampons[Number(bv.buffer)] : undefined;
      if (!bv || !t) throw new Error(`« ${fichier} » : une image nomme une vue ou un tampon qui n'existe pas.`);
      const off = Number(bv.byteOffset ?? 0);
      const len = Number(bv.byteLength);
      if (!Number.isSafeInteger(off) || !Number.isSafeInteger(len) || off < 0 || len <= 0 || off + len > t.byteLength) {
        throw new Error(`« ${fichier} » : une image déborde de son tampon.`);
      }
      morceau = t.subarray(off, off + len);
    } else {
      const uri = String(im.uri ?? '');
      if (uri.startsWith('data:')) {
        const virgule = uri.indexOf(',');
        const entete = virgule >= 0 ? uri.slice(5, virgule) : '';
        if (virgule < 0 || !entete.includes(';base64')) {
          throw new Error(`une image de « ${fichier} » a une adresse data: mal formée.`);
        }
        type ||= entete.slice(0, entete.indexOf(';'));
        morceau = Uint8Array.from(Buffer.from(uri.slice(virgule + 1), 'base64'));
      } else {
        const chemin = cheminDeRessource(dossier, uri, fichier, true);
        if (!/\.(png|jpe?g|webp|ktx2)$/i.test(chemin)) {
          throw new Error(`l'image « ${chemin} » de « ${fichier} » n'est pas une image PNG, JPEG, WebP ou KTX2.`);
        }
        const lu = lire(chemin);
        if (!lu) throw new Error(`l'image « ${chemin} » de « ${fichier} » est introuvable.`);
        morceau = lu;
        type ||= /\.ktx2$/i.test(uri) ? 'image/ktx2' : /\.png$/i.test(uri) ? 'image/png' : /\.webp$/i.test(uri) ? 'image/webp' : 'image/jpeg';
      }
    }
    if (!/^image\/(png|jpeg|webp|ktx2)$/.test(type)) throw new Error(`une image de « ${fichier} » est au format « ${type || 'inconnu'} » : Humalis lit les images PNG, JPEG, WebP et KTX2.`);
    // Le format se lit dans les octets, jamais dans le nom : un fichier quelconque déguisé en image n'entre pas dans le
    // modèle converti (il part avec le jeu publié).
    const vrai = signatureImage(morceau);
    if (!vrai) throw new Error(`une image de « ${fichier} » n'est pas une image PNG, JPEG, WebP ou KTX2 : ses premiers octets ne sont pas ceux d'une image.`);
    type = vrai;
    if (type === 'image/ktx2') lireEnteteKtx2(morceau, fichier);
    return { debut: ajouter(morceau), longueur: morceau.byteLength, type };
  });
  const textures = (json.textures as Json[] | undefined) ?? [];
  const sourceDeTexture = (ref: Json | undefined): number | undefined => {
    if (!ref || ref.index === undefined) return undefined;
    const tex = textures[Number(ref.index)];
    if (!tex) return undefined;
    const basisu = (tex.extensions as Json | undefined)?.KHR_texture_basisu as Json | undefined;
    if (basisu && basisu.source !== undefined) return Number(basisu.source);
    return tex.source !== undefined ? Number(tex.source) : undefined;
  };
  // Le palier R1 du rendu réaliste : ce que Blender exporte en plus (lueur, occlusion cuite, alpha, double face,
  // textures déplacées). Chaque champ n'est écrit que s'il change quelque chose : un modèle qui n'en a aucun garde
  // exactement le .hmod d'avant (version 1).
  const materiaux = ((json.materials as Json[] | undefined) ?? []).map((m) => {
    const pbr = (m.pbrMetallicRoughness as Json | undefined) ?? {};
    const refs: [string, Json | undefined][] = [
      ['texture', pbr.baseColorTexture as Json | undefined],
      ['relief', m.normalTexture as Json | undefined],
      ['carteRugosite', pbr.metallicRoughnessTexture as Json | undefined],
    ];
    const source = sourceDeTexture(refs[0]![1]);
    const relief = sourceDeTexture(refs[1]![1]);
    const carteRugosite = sourceDeTexture(refs[2]![1]);
    const r1: Json = {};
    const ext = (m.extensions as Json | undefined) ?? {};
    const emission = ((m.emissiveFactor as number[] | undefined) ?? [0, 0, 0]).map(Number);
    if (emission.some((v) => v > 0)) {
      r1.lueur = emission;
      const force = (ext.KHR_materials_emissive_strength as Json | undefined)?.emissiveStrength;
      if (force !== undefined && Number(force) !== 1) r1.forceLueur = Number(force);
      const textureLueur = sourceDeTexture(m.emissiveTexture as Json | undefined);
      if (textureLueur !== undefined) {
        r1.textureLueur = textureLueur;
        refs.push(['textureLueur', m.emissiveTexture as Json]);
      }
    }
    const occ = m.occlusionTexture as Json | undefined;
    const occlusion = sourceDeTexture(occ);
    if (occlusion !== undefined && Number(occ!.strength ?? 1) > 0) {
      r1.occlusion = occlusion;
      if (occ!.strength !== undefined && Number(occ!.strength) !== 1) r1.forceOcclusion = Math.min(1, Number(occ!.strength));
      refs.push(['occlusion', occ]);
    }
    if (m.alphaMode === 'MASK') {
      r1.alpha = 'decoupe';
      r1.seuil = m.alphaCutoff === undefined ? 0.5 : Number(m.alphaCutoff);
    } else if (m.alphaMode === 'BLEND') r1.alpha = 'melange';
    if (m.doubleSided === true) r1.doubleFace = true;
    // Les textures placées comme dans Blender (KHR_texture_transform), en matrice 3 × 2, et celles qui lisent le
    // second jeu d'UV (TEXCOORD_1).
    const transformations: Json = {};
    const uv2: string[] = [];
    for (const [nom, ref] of refs) {
      if (!ref || sourceDeTexture(ref) === undefined) continue;
      const tt = (ref.extensions as Json | undefined)?.KHR_texture_transform as Json | undefined;
      const jeu = Number(tt?.texCoord ?? ref.texCoord ?? 0);
      if (jeu === 1) uv2.push(nom);
      if (tt) {
        const matrice = matriceUv(tt);
        if (matrice.some((v, i) => Math.abs(v - [1, 0, 0, 0, 1, 0][i]!) > 1e-9)) transformations[nom] = matrice;
      }
    }
    if (Object.keys(transformations).length) r1.transformations = transformations;
    if (uv2.length) r1.uv2 = uv2;
    return {
      couleur: (pbr.baseColorFactor as number[] | undefined) ?? [1, 1, 1, 1],
      metal: pbr.metallicFactor === undefined ? 1 : Number(pbr.metallicFactor),
      rugosite: pbr.roughnessFactor === undefined ? 1 : Number(pbr.roughnessFactor),
      ...(source !== undefined ? { texture: source } : {}),
      ...(relief !== undefined ? { relief } : {}),
      ...(carteRugosite !== undefined ? { carteRugosite } : {}),
      ...r1,
      ...matieresFines(ext),
    };
  });
  const materiauxR1 = materiaux.map((m) => Object.keys(m).some((k) => CHAMPS_R1.has(k)));
  const materiauxR4 = materiaux.map((m) => Object.keys(m).some((k) => CHAMPS_R4.has(k)));
  let plie = false;
  const veulentUv2 = materiaux.map((m) => (m as Json).uv2 !== undefined);

  let sommets = 0;
  // Le .hmod part tel quel vers les cibles natives : le moteur physique (C++) et les tampons de sommets lisent sans
  // borne. Chaque maillage est donc vérifié ici : des triangles entiers, des indices dans les sommets, autant de
  // normales, d'UV et d'articulations que de sommets, des articulations parmi les os de la peau.
  const osDesPeaux = Math.max(0, ...((json.skins as Json[] | undefined) ?? []).map((sk) => (Array.isArray(sk.joints) ? sk.joints.length : 0)));
  const maillages = ((json.meshes as Json[] | undefined) ?? []).map((mesh) =>
    ((mesh.primitives as Json[] | undefined) ?? []).flatMap((p) => {
      if ((p.mode ?? 4) !== 4) return []; // Des lignes ou des points : la 3D de Humalis dessine des triangles.
      const attributs = p.attributes as Record<string, number>;
      if (attributs.POSITION === undefined) return [];
      const positions = acc(attributs.POSITION).valeurs;
      if (positions.length % 3 !== 0) throw new Error(`« ${fichier} » : les positions d'un maillage ne sont pas des points en 3D.`);
      const n = positions.length / 3;
      sommets += n;
      const indices = p.indices !== undefined ? acc(Number(p.indices)).valeurs : Array.from({ length: n }, (_, i) => i);
      if (indices.length % 3 !== 0) throw new Error(`« ${fichier} » : les indices d'un maillage ne forment pas des triangles entiers (${indices.length} indices).`);
      const horsSommets = indices.find((k) => !Number.isInteger(k) || k < 0 || k >= n);
      if (horsSommets !== undefined) throw new Error(`« ${fichier} » : un triangle désigne l'indice ${horsSommets}, alors que son maillage a ${n} sommets.`);
      const parSommet = (quoi: string, valeurs: number[], largeur: number) => {
        if (valeurs.length !== n * largeur) throw new Error(`« ${fichier} » : ${quoi} d'un maillage ne correspondent pas à ses ${n} sommets (${valeurs.length / largeur}).`);
        return valeurs;
      };
      const normales = attributs.NORMAL !== undefined ? parSommet('les normales', acc(attributs.NORMAL).valeurs, 3) : normalesDe(positions, indices);
      const uvs = attributs.TEXCOORD_0 !== undefined ? parSommet('les coordonnées de texture', acc(attributs.TEXCOORD_0).valeurs, 2) : new Array<number>(n * 2).fill(0);
      const indiceMateriau = p.material === undefined ? -1 : Number(p.material);
      const primitive: Json = { positions: flottants(positions), normales: flottants(normales), uvs: flottants(uvs), indices: entiers(indices), materiau: indiceMateriau };
      // Le second jeu d'UV, seulement si une texture de son matériau le lit.
      if (attributs.TEXCOORD_1 !== undefined && veulentUv2[indiceMateriau]) primitive.uvs2 = flottants(parSommet('les secondes coordonnées de texture', acc(attributs.TEXCOORD_1).valeurs, 2));
      if (attributs.JOINTS_0 !== undefined && attributs.WEIGHTS_0 !== undefined) {
        const articulations = parSommet('les articulations', acc(attributs.JOINTS_0).valeurs, 4);
        const os = Math.min(OS_MAX_PEAU, osDesPeaux || OS_MAX_PEAU);
        const horsOs = articulations.find((k) => !Number.isInteger(k) || k < 0 || k >= os);
        if (horsOs !== undefined) throw new Error(`« ${fichier} » : un sommet suit l'os ${horsOs}, alors que la peau a ${os} os.`);
        primitive.articulations = flottants(articulations);
        primitive.poids = flottants(parSommet('les poids des articulations', acc(attributs.WEIGHTS_0).valeurs, 4));
      }
      // Palier R4 : ce qui plie au vent, le rouge des couleurs de sommet peintes dans Blender, seulement pour un
      // modèle « avec feuillage ».
      if (options.feuillage && attributs.COLOR_0 !== undefined) {
        const couleurs = acc(attributs.COLOR_0).valeurs;
        const largeur = Math.round(couleurs.length / n);
        if ((largeur !== 3 && largeur !== 4) || couleurs.length !== n * largeur) {
          throw new Error(`« ${fichier} » : les couleurs de sommet (COLOR_0) ne correspondent pas aux ${n} sommets.`);
        }
        primitive.plie = flottants(Array.from({ length: n }, (_, i) => couleurs[i * largeur]!));
        plie = true;
      }
      return [primitive];
    }),
  );

  const noeudsGltf = (json.nodes as Json[] | undefined) ?? [];
  const nbPeaux = ((json.skins as Json[] | undefined) ?? []).length;
  const noeuds = noeudsGltf.map((nd, i) => {
    const enfants = (nd.children as number[] | undefined) ?? [];
    for (const e of enfants) {
      if (!Number.isInteger(e) || e < 0 || e >= noeudsGltf.length) {
        throw new Error(`« ${fichier} » : le nœud ${i} désigne un enfant ${String(e)} hors limites.`);
      }
    }
    if (nd.mesh !== undefined) {
      const m = Number(nd.mesh);
      if (!Number.isInteger(m) || m < 0 || m >= maillages.length) {
        throw new Error(`« ${fichier} » : le nœud ${i} désigne un maillage ${String(nd.mesh)} hors limites.`);
      }
    }
    if (nd.skin !== undefined) {
      const s = Number(nd.skin);
      if (!Number.isInteger(s) || s < 0 || s >= nbPeaux) {
        throw new Error(`« ${fichier} » : le nœud ${i} désigne une peau ${String(nd.skin)} hors limites.`);
      }
    }
    return {
      nom: String(nd.name ?? `nœud ${i + 1}`),
      enfants,
      ...(nd.matrix ? { m: nd.matrix as number[] } : { t: (nd.translation as number[] | undefined) ?? [0, 0, 0], r: (nd.rotation as number[] | undefined) ?? [0, 0, 0, 1], s: (nd.scale as number[] | undefined) ?? [1, 1, 1] }),
      ...(nd.mesh !== undefined ? { maillage: Number(nd.mesh) } : {}),
      ...(nd.skin !== undefined ? { peau: Number(nd.skin) } : {}),
    };
  });
  const scenes = (json.scenes as Json[] | undefined) ?? [];
  const racines = (scenes[Number(json.scene ?? 0)]?.nodes as number[] | undefined) ?? noeudsGltf.map((_, i) => i).filter((i) => !noeudsGltf.some((nd) => ((nd.children as number[] | undefined) ?? []).includes(i)));
  for (const r of racines) {
    if (!Number.isInteger(r) || r < 0 || r >= noeuds.length) {
      throw new Error(`« ${fichier} » : une racine de scène désigne un nœud ${String(r)} hors limites.`);
    }
  }
  const peaux = ((json.skins as Json[] | undefined) ?? []).map((sk) => {
    const articulations = (sk.joints as number[]) ?? [];
    if (articulations.length > OS_MAX_PEAU) {
      throw new Error(`une peau de « ${fichier} » a ${articulations.length} os : Humalis en accepte jusqu’à ${OS_MAX_PEAU} par peau.`);
    }
    for (const a of articulations) {
      if (!Number.isInteger(a) || a < 0 || a >= noeuds.length) {
        throw new Error(`une peau de « ${fichier} » nomme un nœud d’articulation ${String(a)} hors limites.`);
      }
    }
    const inverses = sk.inverseBindMatrices !== undefined ? acc(Number(sk.inverseBindMatrices)).valeurs : articulations.flatMap(() => IDENTITE);
    if (inverses.length !== articulations.length * 16) {
      throw new Error(`« ${fichier} » : les matrices inverses d'une peau ne correspondent pas à ses ${articulations.length} articulations.`);
    }
    return { articulations, inverses: flottants(inverses) };
  });
  const animations = ((json.animations as Json[] | undefined) ?? []).map((an, ia) => {
    const echantillons = (an.samplers as Json[]) ?? [];
    let duree = 0;
    const canaux = ((an.channels as Json[]) ?? []).flatMap((c) => {
      const cible = c.target as Json;
      const chemin = { translation: 't', rotation: 'r', scale: 's' }[String(cible.path)];
      if (!chemin || cible.node === undefined) return []; // Les poids des formes clés viendront plus tard.
      const noeudCible = Number(cible.node);
      if (!Number.isInteger(noeudCible) || noeudCible < 0 || noeudCible >= noeuds.length) {
        throw new Error(`« ${fichier} » : une animation cible le nœud ${String(cible.node)} hors limites.`);
      }
      const e = echantillons[Number(c.sampler)];
      if (!e) throw new Error(`« ${fichier} » : une animation nomme un échantillonneur inexistant.`);
      const temps = acc(Number(e.input)).valeurs;
      let valeurs = acc(Number(e.output)).valeurs;
      const largeur = chemin === 'r' ? 4 : 3;
      // Une courbe cubique : la valeur du milieu de chaque triplet (tangente, valeur, tangente), puis une ligne droite.
      if (e.interpolation === 'CUBICSPLINE') {
        if (valeurs.length !== temps.length * 3 * largeur) {
          throw new Error(`« ${fichier} » : une courbe d'animation cubique a une taille incohérente.`);
        }
        valeurs = temps.flatMap((_, k) => valeurs.slice((k * 3 + 1) * largeur, (k * 3 + 2) * largeur));
      } else if (valeurs.length !== temps.length * largeur) {
        throw new Error(`« ${fichier} » : les valeurs d'une animation ne correspondent pas au nombre de clés.`);
      }
      duree = Math.max(duree, temps[temps.length - 1] ?? 0);
      return [{ noeud: noeudCible, chemin, temps: flottants(temps), valeurs: flottants(valeurs), ...(e.interpolation === 'STEP' ? { marche: true } : {}) }];
    });
    return { nom: String(an.name ?? `animation ${ia + 1}`), duree, canaux };
  });

  // La boîte du modèle au repos : parcours itératif avec détection des cycles et des nœuds partagés (DAG).
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  const etatNoeud = new Uint8Array(noeuds.length);
  const pileNoeuds: ({ idx: number; parent: Vec; sortie: false } | { idx: number; sortie: true })[] = [];
  for (const r of racines) {
    if (etatNoeud[r] !== 0) {
      throw new Error(`« ${fichier} » : la hiérarchie des nœuds forme un graphe non arborescent (racine ${r} répétée).`);
    }
    pileNoeuds.push({ idx: r, parent: IDENTITE, sortie: false });
    while (pileNoeuds.length > 0) {
      const courant = pileNoeuds.pop()!;
      if (courant.sortie) {
        etatNoeud[courant.idx] = 2;
        continue;
      }
      if (etatNoeud[courant.idx] === 1) {
        throw new Error(`« ${fichier} » : la hiérarchie des nœuds forme une boucle.`);
      }
      if (etatNoeud[courant.idx] === 2) {
        throw new Error(`« ${fichier} » : la hiérarchie des nœuds forme un graphe non arborescent (un nœud a plusieurs parents).`);
      }
      etatNoeud[courant.idx] = 1;
      pileNoeuds.push({ idx: courant.idx, sortie: true });
      const nd = noeuds[courant.idx]!;
      const local = 'm' in nd ? nd.m : depuisTRS(nd.t, nd.r, nd.s);
      const monde = multiplier(courant.parent, local);
      if (nd.maillage !== undefined) {
        const mesh = ((json.meshes as Json[])[nd.maillage]!.primitives as Json[]) ?? [];
        for (const p of mesh) {
          const a = (p.attributes as Record<string, number>).POSITION;
          if (a === undefined) continue;
          const acs = ((json.accessors as Json[]) ?? [])[a]!;
          const amin = acs.min as number[] | undefined;
          const amax = acs.max as number[] | undefined;
          const coins = amin && amax ? [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [k & 1 ? amax[0]! : amin[0]!, k & 2 ? amax[1]! : amin[1]!, k & 4 ? amax[2]! : amin[2]!]) : [];
          for (const coin of coins) {
            const q = appliquer(monde, coin);
            for (let j = 0; j < 3; j++) {
              min[j] = Math.min(min[j]!, q[j]!);
              max[j] = Math.max(max[j]!, q[j]!);
            }
          }
        }
      }
      for (const e of nd.enfants) {
        if (etatNoeud[e] === 1) throw new Error(`« ${fichier} » : la hiérarchie des nœuds forme une boucle.`);
        if (etatNoeud[e] === 2) throw new Error(`« ${fichier} » : la hiérarchie des nœuds forme un graphe non arborescent (un nœud a plusieurs parents).`);
        pileNoeuds.push({ idx: e, parent: monde, sortie: false });
      }
    }
  }
  const boite = Number.isFinite(min[0]) ? { min, max } : { min: [0, 0, 0], max: [0, 0, 0] };

  const version = materiauxR4.some(Boolean) || plie ? 3 : materiauxR1.some(Boolean) ? 2 : 1;
  const description = { version, maillages, materiaux, images, noeuds, racines, peaux, animations, boite };
  let texte = JSON.stringify(description);
  while (Buffer.byteLength(texte) % 4) texte += ' ';
  const json8 = new TextEncoder().encode(texte);
  const sortie = new Uint8Array(12 + json8.byteLength + taille);
  const vue = new DataView(sortie.buffer);
  sortie.set([0x48, 0x4d, 0x4f, 0x44], 0); // « HMOD »
  vue.setUint32(4, version, true);
  vue.setUint32(8, json8.byteLength, true);
  sortie.set(json8, 12);
  let position = 12 + json8.byteLength;
  for (const d of donnees) {
    sortie.set(d, position);
    position += d.byteLength;
  }
  return { octets: sortie, animations: animations.map((a) => a.nom), boite, sommets, aDesPeaux: peaux.length > 0 };
}

/** Le nom de la copie d'un modèle converti, dans chaque projet produit. */
export const extensionModele = '.hmod';

/**
 * Lit les modèles nommés par le programme, les convertit et vérifie les animations écrites en toutes lettres.
 * Rend les erreurs (vide si tout va bien) et les modèles convertis, à recopier avec les autres médias.
 */
export function chargerModeles3d(
  application: Application,
  lire: (chemin: string) => Uint8Array | undefined,
  supplementaires: { fichier: string; ligne: number; instancie?: boolean; animations?: string[] }[] = [],
): { erreurs: { message: string; ligne: number }[]; medias: Map<string, InfoMedia> } {
  const erreurs: { message: string; ligne: number }[] = [];
  const medias = new Map<string, InfoMedia>();
  const modeles = new Map<string, { ligne: number; animations: Map<string, number>; ligneInstancie?: number; feuillage?: boolean }>();
  const enregistrer = (fichier: string, ligne: number, instancie = false) => {
    const m = modeles.get(fichier) ?? { ligne, animations: new Map<string, number>() };
    if (instancie && m.ligneInstancie === undefined) m.ligneInstancie = ligne;
    modeles.set(fichier, m);
    return m;
  };
  const voir = (x: unknown, ligne: number): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e, ligne);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    if (o.type === 'forme' && (o.genre === 'modele' || o.genre === 'vehicule' || o.genre === 'modeles') && typeof o.fichier === 'string') {
      const estInstancie = o.genre === 'modeles';
      const m = enregistrer(o.fichier, ici, estInstancie);
      if (o.feuillage === true) m.feuillage = true;
      if (typeof o.modeleLointain === 'string') {
        const loin = enregistrer(o.modeleLointain, ici, estInstancie);
        if (o.feuillage === true) loin.feuillage = true;
      }
      const enregistrerNom = (valeur: unknown) => {
        const txt = valeur as { type?: string; parties?: { texte?: string }[] } | undefined;
        if (txt?.type === 'texte' && txt.parties?.every((p) => typeof p.texte === 'string')) {
          m.animations.set(txt.parties.map((p) => p.texte).join(''), ici);
        }
      };
      enregistrerNom(o.animationModele);
      const mel = o.melangeAnimation as { premiere?: unknown; seconde?: unknown } | undefined;
      if (mel) {
        enregistrerNom(mel.premiere);
        enregistrerNom(mel.seconde);
      }
    }
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur, ici);
  };
  for (const e of [...application.ecrans, ...application.composants]) voir(e.vue, 0);
  // Zone 8 (P10) : vérifie que chaque « jouer animation "nom" sur cible » vise une animation présente dans le .glb ancré sur cible.
  for (const e of application.ecrans) {
    if (!e.sequences?.length) continue;
    const modelesParAncre = new Map<string, string[]>();
    const collecterAncres = (x: unknown): void => {
      if (Array.isArray(x)) { for (const el of x) collecterAncres(el); return; }
      if (!x || typeof x !== 'object') return;
      const o = x as Record<string, unknown>;
      if (o.type === 'forme' && (o.genre === 'modele' || o.genre === 'vehicule') && typeof o.fichier === 'string' && typeof o.ancre === 'string') {
        const liste = modelesParAncre.get(o.ancre) ?? [];
        liste.push(o.fichier);
        modelesParAncre.set(o.ancre, liste);
      }
      for (const val of Object.values(o)) if (val && typeof val === 'object') collecterAncres(val);
    };
    collecterAncres(e.vue);
    for (const seq of e.sequences) {
      for (const plan of seq.plans) {
        for (const anim of plan.animations) {
          for (const fichier of modelesParAncre.get(anim.cibleNom) ?? []) {
            const m = modeles.get(fichier);
            if (m) m.animations.set(anim.nom, anim.ligne);
          }
        }
      }
    }
  }
  for (const s of supplementaires) {
    const m = enregistrer(s.fichier, s.ligne, s.instancie === true);
    for (const anim of s.animations ?? []) m.animations.set(anim, s.ligne);
  }
  for (const [fichier, { ligne, animations, ligneInstancie, feuillage }] of modeles) {
    try {
      const m = convertirModele(fichier, lire, { feuillage: feuillage === true });
      if (ligneInstancie !== undefined && m.aDesPeaux) {
        erreurs.push({
          message: `le modèle « ${fichier} » a un squelette (peau) : « modeles … selon » instancie des modèles rigides sans squelette. Utilisez « modele "${fichier}" a … » pour un personnage animé.`,
          ligne: ligneInstancie,
        });
      }
      medias.set(fichier, { octets: m.octets.byteLength, genre: 'modele', contenu: Buffer.from(m.octets).toString('base64') });
      for (const [nom, ligneAnimation] of animations) {
        if (!m.animations.includes(nom)) erreurs.push({ message: `le modèle « ${fichier} » n'a pas d'animation « ${nom} ». ${m.animations.length ? `Animations : ${m.animations.join(', ')}.` : 'Il n’a aucune animation.'}`, ligne: ligneAnimation });
      }
    } catch (e) {
      erreurs.push({ message: (e as Error).message, ligne });
    }
  }
  return { erreurs, medias };
}

/**
 * Les textures placées de chaque matériau d'un modèle glTF (KHR_texture_transform en matrice 3 × 2, et celles qui lisent
 * le second jeu d'UV), par nom de matériau : les mêmes que celles du .hmod (cible Godot, étape G7 : l'importation de
 * Godot ne garde ni la rotation des textures ni le jeu d'UV de chacune). Un matériau sans rien de placé n'y est pas.
 */
export function placementsDesTextures(fichier: string, octets: Uint8Array, lire: (chemin: string) => Uint8Array | undefined = () => undefined): Record<string, { transformations?: Record<string, number[]>; uv2?: string[] }> {
  const { json } = decouper(fichier, octets, (c) => (c === fichier ? octets : lire(c)));
  const resultat: Record<string, { transformations?: Record<string, number[]>; uv2?: string[] }> = {};
  ((json.materials as Json[] | undefined) ?? []).forEach((m, i) => {
    const pbr = (m.pbrMetallicRoughness as Json | undefined) ?? {};
    const refs: [string, Json | undefined][] = [
      ['texture', pbr.baseColorTexture as Json | undefined],
      ['relief', m.normalTexture as Json | undefined],
      ['carteRugosite', pbr.metallicRoughnessTexture as Json | undefined],
      ['textureLueur', m.emissiveTexture as Json | undefined],
      ['occlusion', m.occlusionTexture as Json | undefined],
    ];
    const transformations: Record<string, number[]> = {};
    const uv2: string[] = [];
    for (const [nom, ref] of refs) {
      if (!ref || ref.index === undefined) continue;
      const tt = (ref.extensions as Json | undefined)?.KHR_texture_transform as Json | undefined;
      if (Number(tt?.texCoord ?? ref.texCoord ?? 0) === 1) uv2.push(nom);
      if (tt) {
        const matrice = matriceUv(tt);
        if (matrice.some((v, k) => Math.abs(v - [1, 0, 0, 0, 1, 0][k]!) > 1e-9)) transformations[nom] = matrice;
      }
    }
    if (!Object.keys(transformations).length && !uv2.length) return;
    resultat[typeof m.name === 'string' ? m.name : `materiau_${i}`] = { ...(Object.keys(transformations).length ? { transformations } : {}), ...(uv2.length ? { uv2 } : {}) };
  });
  return resultat;
}
