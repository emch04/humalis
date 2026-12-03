/**
 * La lumière indirecte d'un programme (palier R3, phrase 67), cuite à la compilation : une grille de sondes par scène
 * 3d qui a « lumiere indirecte » (`<scène>.hlum`, média de genre `lumiere`).
 *
 * La géométrie est celle que la carte navigable (5F) sait lire à la compilation (place et taille connues : nombres,
 * calculs, champs jamais changés, « pour chaque » sur une liste constante), plus les formes sans physique : toutes
 * les formes immobiles comptent (choix C7). Les autres reçoivent la lumière à l'affichage sans la changer ; un
 * avertissement les nomme. Les décors et les morceaux de la scène sont cuits dans la même grille.
 *
 * La lumière est celle de l'affichage : le soleil (écrit, ou celui de l'heure du ciel), les lumières ponctuelles
 * fixes, les lueurs des matériaux, et le ciel physique tel que le nuanceur le dessine (`cielPhysiqueHumalis`
 * exécutée en JavaScript), mis à l'échelle de l'ancienne lumière d'ambiance de la même heure : à découvert, la scène
 * garde sa clarté ; sous un toit, elle s'assombrit, et la lumière renvoyée par les murs s'ajoute.
 */
import { createHash } from 'node:crypto';
import type { Application } from '../types.js';
import type { InfoMedia } from '../medias.js';
import type { FormeRI, MateriauRI, SceneRI } from '../jeux.js';
import { lireHscene, type FormeHscene } from '../hscene.js';
import { lireHterr } from '../terrain.js';
import { decoderImagePanoramique } from '../ciels.js';
import { decoder64, encoder64, evaluer, formeEvaluee, formeDeMorceau, variablesModifiees, type Lecture } from '../navigation/index.js';
import { solideDe, type FormeNav } from '../navigation/geometrie.js';
import { construireArbre } from './bvh.js';
import { cuire, grilleAutomatique, type LumieresCuisson, type Vec3 } from './cuisson.js';
import { ecrireHlum, HEURES_CUITES, TRIANGLES_SUIT_MAX, type HeureCuite, type SuitHlum } from './hlum.js';
import { nuanceurEnJs } from '../../cibles/commun/nuanceur-js.js';
import { ATMOSPHERE, ECLAIRAGE } from '../../cibles/commun/nuanceurs.js';

export { lireHlum, melangerHeures, HEURES_CUITES } from './hlum.js';

export const extensionLumiere = '.hlum';
export { nomLumiereScene } from './hlum.js';
import { nomLumiereScene } from './hlum.js';

type Valeur = unknown;
const nombreOuRien = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Une couleur « #rrggbb » (ou « #rgb ») en lumière linéaire, comme `lineaire` des moteurs. */
export function couleurLineaire(c: unknown, defaut: Vec3): Vec3 {
  if (typeof c !== 'string' || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return defaut;
  let h = c.slice(1);
  if (h.length === 3) h = h.replace(/./g, (x) => x + x);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2)) as Vec3;
}

/** Une valeur lue à la compilation : nombre, booléen, texte écrit, fiche, liste ; undefined sinon. */
function lire(v: Valeur, l: Lecture): unknown {
  const o = v as { type?: string; parties?: { type?: string; texte?: string; valeur?: string }[] } | undefined;
  if (o?.type === 'texte' && o.parties?.every((p) => typeof p.texte === 'string' || (p.type === 'texte' && typeof p.valeur === 'string'))) return o.parties.map((p) => p.texte ?? p.valeur ?? '').join('');
  return evaluer(v, l);
}

/** Le ciel physique, exactement celui du nuanceur. */
let cielDuNuanceur: ((d: number[], s: number[], n: number) => number[]) | undefined;
function cielPhysique(): (d: number[], s: number[], n: number) => number[] {
  cielDuNuanceur ??= nuanceurEnJs<{ cielPhysiqueHumalis: (d: number[], s: number[], n: number) => number[] }>(ECLAIRAGE + ATMOSPHERE).cielPhysiqueHumalis;
  return cielDuNuanceur;
}

/** L'état du ciel à une heure : les mêmes formules que `etatCielPhysique` des moteurs. */
export function etatCiel(heure: number): { versSoleil: Vec3; dirLumiere: Vec3; couleurSoleil: Vec3; forceSoleil: number; ambiante: Vec3 } {
  const h = ((heure % 24) + 24) % 24;
  const angle = ((h - 6) / 12) * Math.PI;
  const l = Math.hypot(Math.cos(angle), Math.sin(angle), -0.35);
  const versSoleil: Vec3 = [Math.cos(angle) / l, Math.sin(angle) / l, -0.35 / l];
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const mix = (a: number[], b: number[], t: number) => a.map((x, i) => x + (b[i]! - x) * t) as Vec3;
  const sh = versSoleil[1];
  const jour = clamp((sh + 0.05) / 0.35);
  const soir = clamp(1 - Math.abs(sh - 0.04) / 0.26);
  return {
    versSoleil,
    dirLumiere: [-versSoleil[0], -versSoleil[1], -versSoleil[2]],
    couleurSoleil: mix([1.0, 0.48, 0.16], [1.0, 0.96, 0.88], jour),
    forceSoleil: 3.2 * clamp((sh + 0.03) / 0.25),
    ambiante: mix(mix([0.04, 0.06, 0.12], [0.22, 0.28, 0.38], jour), [0.28, 0.18, 0.18], soir * 0.65),
  };
}

/**
 * Le ciel d'une heure en table (64 × 32 directions), à l'échelle de l'ambiance de la même heure ; `echelle` est ce
 * facteur (la carte graphique de « qui suit le soleil » le reçoit pour chaque heure).
 */
function cielEnTable(heure: number, nuages: number): ((dx: number, dy: number, dz: number) => number[]) & { echelle: number } {
  const etat = etatCiel(heure);
  const f = cielPhysique();
  const L = 64, H = 32;
  const table = new Float32Array(L * H * 3);
  let somme = 0;
  let poids = 0;
  for (let j = 0; j < H; j++) {
    const theta = ((j + 0.5) / H) * Math.PI;
    for (let i = 0; i < L; i++) {
      const phi = ((i + 0.5) / L) * 2 * Math.PI;
      const d = [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
      const c = f(d, etat.versSoleil, nuages);
      table.set(c, (j * L + i) * 3);
      // L'éclairement d'une surface tournée vers le haut (divisé par π) : moyenne de L·cosθ sur l'hémisphère × 2.
      if (d[1]! > 0) {
        const lum = 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
        const w = Math.sin(theta);
        somme += lum * d[1]! * w;
        poids += w;
      }
    }
  }
  const eclairement = poids > 0 ? (2 * somme) / poids : 1;
  const cible = 0.2126 * etat.ambiante[0] + 0.7152 * etat.ambiante[1] + 0.0722 * etat.ambiante[2];
  const echelle = eclairement > 1e-6 ? cible / eclairement : 0;
  for (let k = 0; k < table.length; k++) table[k] = table[k]! * echelle;
  return Object.assign((dx: number, dy: number, dz: number) => {
    const theta = Math.acos(Math.max(-1, Math.min(1, dy)));
    let phi = Math.atan2(dz, dx);
    if (phi < 0) phi += 2 * Math.PI;
    const j = Math.min(H - 1, Math.floor((theta / Math.PI) * H));
    const i = Math.min(L - 1, Math.floor((phi / (2 * Math.PI)) * L));
    const o = (j * L + i) * 3;
    return [table[o]!, table[o + 1]!, table[o + 2]!];
  }, { echelle });
}

/** Une scène à cuire, lue dans la représentation intermédiaire. */
interface SceneLumiere {
  scene: SceneRI;
  lecture: Lecture;
  formes: { forme: FormeNav & { fichier?: string }; albedo: Vec3; lueur: Vec3; materiauModele?: true; ligne: number }[];
  morceaux: { fichier: string; ligne: number }[];
}

const GEOMETRIES = new Set(['cube', 'sphere', 'plan', 'modele', 'terrain']);

/** Les scènes 3d qui ont « lumiere indirecte ». */
function scenesAvecLumiere(application: Application, avertir: (message: string, ligne: number) => void): SceneLumiere[] {
  const sorties: SceneLumiere[] = [];
  for (const ecran of [...application.ecrans, ...application.composants] as { vue: unknown[]; etat?: { nom: string; initiale?: Valeur }[]; gestionnaires?: unknown[] }[]) {
    const scenes: SceneRI[] = [];
    const chercher = (x: unknown): void => {
      if (Array.isArray(x)) { for (const e of x) chercher(e); return; }
      if (!x || typeof x !== 'object') return;
      const o = x as Record<string, unknown>;
      if (o.type === 'scene' && o.troisD) { scenes.push(o as unknown as SceneRI); return; }
      for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') chercher(valeur);
    };
    chercher(ecran.vue);
    for (const scene of scenes) {
      if (!scene.indirecte) continue;
      const lecture: Lecture = {
        env: new Map(),
        constantes: new Map((ecran.etat ?? []).filter((e) => e.initiale !== undefined).map((e) => [e.nom, e.initiale])),
        modifiees: variablesModifiees([ecran.gestionnaires ?? [], ecran.vue]),
        avertissements: [],
      };
      const materiaux = new Map((scene.materiaux ?? []).map((m) => [m.nom, m]));
      const sortie: SceneLumiere = { scene, lecture, formes: [], morceaux: [] };
      const physique = scene.physique === true;
      const parcourir = (noeuds: unknown[], dansCondition: boolean): void => {
        for (const x of noeuds) {
          if (!x || typeof x !== 'object') continue;
          const o = x as Record<string, unknown>;
          if (o.type === 'forme') {
            const f = o as unknown as FormeRI;
            if (f.genre === 'zone') { parcourir(f.corps ?? [], dansCondition); continue; }
            if ((f.genre === 'morceau' || f.toujours) && f.fichier) { sortie.morceaux.push({ fichier: f.fichier, ligne: f.ligne }); continue; }
            if (!GEOMETRIES.has(f.genre)) continue;
            if (physique ? f.physique === 'mobile' : f.masse !== undefined) continue;
            const materiau = f.materiau !== undefined ? materiaux.get(f.materiau) : undefined;
            if (materiau && materiau.transparence !== undefined) continue;
            if (dansCondition) { avertir('cette forme est dans un « si » : la lumière indirecte, calculée à la compilation, ne la compte pas (elle la reçoit).', f.ligne); continue; }
            const evaluee = formeEvaluee(f, lecture);
            if (!evaluee) { avertir('la place ou la taille de cette forme change pendant la partie : la lumière indirecte, calculée à la compilation, ne la compte pas (elle la reçoit).', f.ligne); continue; }
            const { albedo, lueur } = matiereDe(f, materiau, lecture);
            sortie.formes.push({ forme: evaluee as FormeNav & { fichier?: string }, albedo, lueur, ...(f.genre === 'modele' && !materiau && f.couleur === undefined ? { materiauModele: true as const } : {}), ligne: f.ligne });
            continue;
          }
          if (o.type === 'repetition') {
            const liste = evaluer(o.liste, lecture);
            const variable = String(o.variable);
            if (!Array.isArray(liste)) {
              if (/"type":"forme","genre":"(cube|sphere|plan|modele|terrain)"/.test(JSON.stringify(o.corps ?? []))) avertir('la liste parcourue change pendant la partie : la lumière indirecte, calculée à la compilation, ne compte pas les formes de cette boucle.', Number(o.ligne ?? 0));
              continue;
            }
            const avant = lecture.env.get(variable);
            for (const element of liste) {
              lecture.env.set(variable, element);
              parcourir((o.corps as unknown[]) ?? [], dansCondition);
            }
            if (avant === undefined) lecture.env.delete(variable);
            else lecture.env.set(variable, avant);
            continue;
          }
          for (const cle of ['alors', 'sinon', 'corps']) if (Array.isArray(o[cle])) parcourir(o[cle] as unknown[], true);
        }
      };
      parcourir(scene.corps, false);
      sorties.push(sortie);
    }
  }
  return sorties;
}

/** La couleur et la lueur d'une forme : sa couleur écrite, ou son matériau (couleur × moyenne de sa texture plus tard). */
function matiereDe(f: FormeRI, m: MateriauRI | undefined, l: Lecture): { albedo: Vec3; lueur: Vec3 } {
  const albedo = couleurLineaire(lire(m?.couleur ?? f.couleur, l), [0.8, 0.8, 0.8]);
  const force = m?.lueur !== undefined ? nombreOuRien(lire(m.lueur, l)) ?? 0 : 0;
  const teinte = m?.couleurLueur !== undefined ? couleurLineaire(lire(m.couleurLueur, l), albedo) : albedo;
  return { albedo, lueur: teinte.map((c) => c * force) as Vec3 };
}

/** Les sommets, triangles et la matière de chaque triangle d'un modèle converti (.hmod), au repos. */
function modeleAvecMatiere(octets: Uint8Array, nom: string): { points: Float32Array; indices: Uint32Array; albedo: Float32Array; lueur: Float32Array; ignores: Uint8Array } {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const longueur = vue.getUint32(8, true);
  const json = JSON.parse(new TextDecoder().decode(octets.subarray(12, 12 + longueur))) as {
    maillages: { positions: [number, number]; indices: [number, number]; materiau?: number }[][];
    materiaux: { couleur?: number[]; texture?: number; lueur?: number[]; forceLueur?: number; alpha?: string }[];
    images: { debut: number; longueur: number; type: string }[];
    noeuds: { enfants: number[]; m?: number[]; t?: number[]; r?: number[]; s?: number[]; maillage?: number; peau?: number }[];
    racines: number[];
  };
  const debut = 12 + longueur;
  const moyennes = new Map<number, Vec3>();
  const moyenneImage = (i: number): Vec3 => {
    if (!moyennes.has(i)) {
      const im = json.images[i];
      let m: Vec3 = [1, 1, 1];
      if (im && /png|jpeg/.test(im.type)) {
        try {
          const lu = decoderImagePanoramique(im.type.includes('png') ? 'x.png' : 'x.jpg', octets.subarray(debut + im.debut, debut + im.debut + im.longueur));
          const s = [0, 0, 0];
          const n = lu.largeur * lu.hauteur;
          for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) s[c]! += lu.pixels[p * 3 + c]!;
          m = s.map((v) => v / Math.max(1, n)) as Vec3;
        } catch {
          // une image illisible : la couleur seule
        }
      }
      moyennes.set(i, m);
    }
    return moyennes.get(i)!;
  };
  const matiere = json.materiaux.map((m) => {
    const t = m.texture !== undefined ? moyenneImage(m.texture) : [1, 1, 1];
    const c = m.couleur ?? [1, 1, 1, 1];
    const f = m.forceLueur ?? 1;
    return { albedo: [0, 1, 2].map((k) => c[k]! * t[k]!) as Vec3, lueur: [0, 1, 2].map((k) => (m.lueur?.[k] ?? 0) * f) as Vec3, ignore: m.alpha === 'melange' };
  });
  const f32 = ([o, n]: [number, number]) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = vue.getFloat32(debut + o + i * 4, true); return a; };
  const u32 = ([o, n]: [number, number]) => { const a = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = vue.getUint32(debut + o + i * 4, true); return a; };
  const multiplier = (a: number[], b: number[]) => {
    const r = new Array<number>(16).fill(0);
    for (let c = 0; c < 4; c++) for (let li = 0; li < 4; li++) for (let k = 0; k < 4; k++) r[c * 4 + li]! += a[k * 4 + li]! * b[c * 4 + k]!;
    return r;
  };
  const trs = (t: number[], q: number[], s: number[]) => {
    const [x, y, z, w] = q as [number, number, number, number];
    return [
      (1 - 2 * (y * y + z * z)) * s[0]!, 2 * (x * y + z * w) * s[0]!, 2 * (x * z - y * w) * s[0]!, 0,
      2 * (x * y - z * w) * s[1]!, (1 - 2 * (x * x + z * z)) * s[1]!, 2 * (y * z + x * w) * s[1]!, 0,
      2 * (x * z + y * w) * s[2]!, 2 * (y * z - x * w) * s[2]!, (1 - 2 * (x * x + y * y)) * s[2]!, 0,
      t[0]!, t[1]!, t[2]!, 1,
    ];
  };
  const identite = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const points: number[] = [];
  const indices: number[] = [];
  const albedo: number[] = [];
  const lueur: number[] = [];
  const ignores: number[] = [];
  const visiter = (i: number, parent: number[]) => {
    const nd = json.noeuds[i]!;
    const monde = multiplier(parent, nd.m ?? trs(nd.t ?? [0, 0, 0], nd.r ?? [0, 0, 0, 1], nd.s ?? [1, 1, 1]));
    if (nd.maillage !== undefined) {
      const mat = nd.peau !== undefined ? identite : monde;
      for (const p of json.maillages[nd.maillage] ?? []) {
        const base = points.length / 3;
        const pos = f32(p.positions);
        for (let k = 0; k < pos.length; k += 3) for (let li = 0; li < 3; li++) points.push(mat[li]! * pos[k]! + mat[4 + li]! * pos[k + 1]! + mat[8 + li]! * pos[k + 2]! + mat[12 + li]!);
        const ind = u32(p.indices);
        const m = matiere[p.materiau ?? -1] ?? { albedo: [0.8, 0.8, 0.8] as Vec3, lueur: [0, 0, 0] as Vec3, ignore: false };
        for (const k of ind) indices.push(base + k);
        for (let t = 0; t < ind.length / 3; t++) {
          albedo.push(...m.albedo);
          lueur.push(...m.lueur);
          ignores.push(m.ignore ? 1 : 0);
        }
      }
    }
    for (const e of nd.enfants ?? []) visiter(e, monde);
  };
  try {
    for (const r of json.racines) visiter(r, identite);
  } catch (e) {
    throw new Error(`le modèle « ${nom} » n’a pas pu être lu pour la lumière indirecte : ${(e as Error).message}`);
  }
  return { points: new Float32Array(points), indices: new Uint32Array(indices), albedo: new Float32Array(albedo), lueur: new Float32Array(lueur), ignores: new Uint8Array(ignores) };
}

/** Ce que la commande prête à la cuisson : un cache (sous HUMALIS_CACHE) et le nombre de rayons. */
export interface OptionsLumiere {
  rayons?: number;
  passages?: number;
  cache?: { lire(cle: string): Uint8Array | undefined; ecrire(cle: string, octets: Uint8Array): void };
}

/**
 * Cuit la lumière indirecte du programme ; rend les médias (`genre: 'lumiere'`) à recopier, les erreurs et les
 * avertissements. `medias` : les modèles, terrains et morceaux déjà convertis.
 */
export function chargerLumiere3d(application: Application, medias: Map<string, InfoMedia>, options: OptionsLumiere = {}): { medias: Map<string, InfoMedia>; erreurs: { message: string; ligne: number }[]; avertissements: { message: string; ligne: number }[] } {
  const sortie = new Map<string, InfoMedia>();
  const erreurs: { message: string; ligne: number }[] = [];
  const avertissements: { message: string; ligne: number }[] = [];
  const modeles = new Map<string, ReturnType<typeof modeleAvecMatiere> | null>();
  const modele = (fichier: string | undefined, ligne: number) => {
    if (!fichier) return undefined;
    if (!modeles.has(fichier)) {
      const info = [...medias].find(([c, i]) => i.genre === 'modele' && (c === fichier || c.endsWith(`/${fichier}`) || fichier.endsWith(c)))?.[1];
      try {
        modeles.set(fichier, info?.contenu ? modeleAvecMatiere(decoder64(info.contenu), fichier) : null);
      } catch (e) {
        erreurs.push({ message: (e as Error).message, ligne });
        modeles.set(fichier, null);
      }
    }
    return modeles.get(fichier) ?? undefined;
  };
  const terrain = (fichier: string | undefined) => {
    if (!fichier) return undefined;
    const info = [...medias].find(([c, i]) => i.genre === 'terrain' && (c === fichier || fichier.endsWith(c)))?.[1];
    if (!info?.contenu) return undefined;
    const t = lireHterr(decoder64(info.contenu), fichier);
    return { colonnes: t.colonnes, lignes: t.lignes, hauteurs: t.hauteurs, defauts: t };
  };

  for (const s of scenesAvecLumiere(application, (message, ligne) => avertissements.push({ message, ligne }))) {
    const triangles: number[] = [];
    const albedos: number[] = [];
    const lueurs: number[] = [];
    const ajouter = (forme: FormeNav & { fichier?: string }, albedo: Vec3, lueur: Vec3, depuisModele: boolean, ligne: number) => {
      let matiere: ReturnType<typeof modeleAvecMatiere> | undefined;
      if (forme.g === 'mod') {
        matiere = modele(forme.fichier, ligne);
        if (!matiere) { avertissements.push({ message: `le modèle « ${forme.fichier ?? '?'} » n’a pas pu être lu : la lumière indirecte ne le compte pas.`, ligne }); return; }
        forme.modele = { points: matiere.points, indices: matiere.indices };
      }
      if (forme.g === 'terrain') {
        const t = terrain(forme.fichier);
        if (!t) { avertissements.push({ message: `le terrain « ${forme.fichier ?? '?'} » n’a pas pu être lu : la lumière indirecte ne le compte pas.`, ligne }); return; }
        forme.terrain = t;
        forme.l ??= t.defauts.largeurDefaut;
        forme.p ??= t.defauts.profondeurDefaut;
        forme.h ??= t.defauts.hauteurDefaut;
      }
      const solide = solideDe(forme);
      if (!solide) return;
      const n = solide.indices.length / 3;
      for (let t = 0; t < n; t++) {
        if (matiere && matiere.ignores[t]) continue;
        for (let k = 0; k < 3; k++) {
          const v = solide.indices[t * 3 + k]!;
          triangles.push(solide.sommets[v * 3]!, solide.sommets[v * 3 + 1]!, solide.sommets[v * 3 + 2]!);
        }
        if (matiere && depuisModele) {
          albedos.push(matiere.albedo[t * 3]!, matiere.albedo[t * 3 + 1]!, matiere.albedo[t * 3 + 2]!);
          lueurs.push(matiere.lueur[t * 3]!, matiere.lueur[t * 3 + 1]!, matiere.lueur[t * 3 + 2]!);
        } else {
          albedos.push(...albedo);
          lueurs.push(...lueur);
        }
      }
    };
    for (const f of s.formes) ajouter(f.forme, f.albedo, f.lueur, f.materiauModele === true, f.ligne);
    // Les décors et morceaux : leurs formes, cuites dans la même grille.
    for (const m of s.morceaux) {
      const info = medias.get(m.fichier);
      if (!info?.contenu) continue;
      try {
        const contenu = lireHscene(decoder64(info.contenu), m.fichier);
        for (const fh of contenu.formes) {
          const forme = formeDeMorceau(fh as FormeHscene, m.fichier);
          if (!forme) continue;
          const albedo = couleurLineaire(fh.c, [0.8, 0.8, 0.8]);
          ajouter(forme, albedo, [0, 0, 0], fh.g === 'mod' && fh.c === undefined && fh.mat === undefined, m.ligne);
        }
      } catch (e) {
        erreurs.push({ message: (e as Error).message, ligne: m.ligne });
      }
    }

    const scene = s.scene;
    if (triangles.length === 0) {
      avertissements.push({ message: 'la scène n’a aucune forme immobile : la lumière indirecte n’a rien sur quoi rebondir, seul le ciel éclaire.', ligne: scene.ligne });
    }
    const tri = new Float32Array(triangles);
    const boite = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) { boite.min[k] = Math.min(boite.min[k]!, tri[i + k]!); boite.max[k] = Math.max(boite.max[k]!, tri[i + k]!); }
    if (tri.length === 0) { boite.min = [-1, 0, -1]; boite.max = [1, 2, 1]; }
    const grille = grilleAutomatique(boite);
    const arbre = construireArbre(tri);
    const albedo = new Float32Array(arbre.ordre.length * 3);
    const lueur = new Float32Array(arbre.ordre.length * 3);
    arbre.ordre.forEach((o, i) => {
      albedo.set(albedos.slice(o * 3, o * 3 + 3), i * 3);
      lueur.set(lueurs.slice(o * 3, o * 3 + 3), i * 3);
    });

    // La lumière : soleil, lumières ponctuelles fixes, ciel (physique à une ou douze heures, panoramique ou uniforme).
    const corps = scene.corps.filter((n): n is FormeRI => (n as FormeRI).type === 'forme');
    const n = (v: Valeur | undefined, defaut: number) => (v === undefined ? defaut : nombreOuRien(lire(v, s.lecture)) ?? NaN);
    const soleilForme = corps.find((f) => f.genre === 'soleil');
    const cielForme = corps.find((f) => f.genre === 'ciel');
    const ponctuelles: LumieresCuisson['ponctuelles'] = [];
    for (const f of corps.filter((c) => c.genre === 'lumiere').slice(0, 8)) {
      const x = n(f.x, 0), y = n(f.y, 0), z = n(f.z, 0), i = n(f.intensite, 10), p = n(f.portee, 10);
      if ([x, y, z, i, p].some((v) => Number.isNaN(v))) { avertissements.push({ message: 'cette lumière change pendant la partie : la lumière indirecte, calculée à la compilation, ne compte pas ce qu’elle renvoie sur les murs (sa lumière directe reste).', ligne: f.ligne }); continue; }
      ponctuelles.push({ x, y, z, portee: Math.max(0.01, p), couleur: couleurLineaire(lire(f.couleur, s.lecture), [1, 1, 1]).map((c) => c * Math.max(0, i)) });
    }
    const heureEcrite = cielForme?.heure !== undefined ? nombreOuRien(lire(cielForme.heure, s.lecture)) : undefined;
    const nuages = cielForme?.nuages !== undefined ? Math.max(0, Math.min(1, nombreOuRien(lire(cielForme.nuages, s.lecture)) ?? 0)) : 0;
    const aHeure = cielForme?.heure !== undefined;
    const heures: number[] = aHeure ? (scene.indirecte?.suitLeSoleil || heureEcrite === undefined ? [...HEURES_CUITES] : [heureEcrite]) : [NaN];
    const soleilEcrit = soleilForme?.direction
      ? { direction: soleilForme.direction.map((v) => n(v, 0)) as Vec3, couleur: couleurLineaire(lire(soleilForme.couleur, s.lecture), [1, 1, 1]).map((c) => c * Math.max(0, n(soleilForme.intensite, 3))) as Vec3 }
      : undefined;
    if (soleilEcrit && soleilEcrit.direction.some((v) => Number.isNaN(v))) {
      erreurs.push({ message: 'la direction du soleil change pendant la partie : la lumière indirecte se calcule pour un soleil fixe, ou suit l’heure du ciel.', ligne: soleilForme!.ligne });
      continue;
    }
    const ambianteParDefaut: Vec3 = [0.15, 0.15, 0.15];
    const cielPanoramique = cielForme?.fichier !== undefined ? [...medias].find(([c, i]) => i.genre === 'ciel' && (c === cielForme.fichier || c.endsWith(cielForme.fichier!)))?.[1] : undefined;
    const ambiantePano = cielPanoramique?.contenu ? ambianteHciel(decoder64(cielPanoramique.contenu)) : undefined;

    const cuites: HeureCuite[] = [];
    let ciel: Float32Array = new Float32Array(0);
    let vie: Uint8Array = new Uint8Array(0);
    for (const heure of heures) {
      const etat = Number.isFinite(heure) ? etatCiel(heure) : undefined;
      const lumieres: LumieresCuisson = {
        ciel: etat ? cielEnTable(heure, nuages) : (() => { const c = ambiantePano ?? ambianteParDefaut; return () => c; })(),
        ponctuelles,
        ...(soleilEcrit ? { soleil: soleilEcrit } : etat ? { soleil: { direction: etat.dirLumiere, couleur: etat.couleurSoleil.map((c) => c * etat.forceSoleil) as Vec3 } } : ponctuelles.length ? {} : { soleil: { direction: [1 / 1.5, -1 / 1.5, -0.5 / 1.5] as Vec3, couleur: [3, 3, 3] as Vec3 } }),
      };
      const cle = createHash('sha256').update(JSON.stringify({ v: 1, h: createHash('sha256').update(Buffer.from(tri.buffer)).update(Buffer.from(albedo.buffer)).update(Buffer.from(lueur.buffer)).digest('hex'), grille, heure, nuages, soleilEcrit, ponctuelles, ambiantePano, rayons: options.rayons ?? 256, passages: options.passages ?? 3 })).digest('hex');
      const garde = options.cache?.lire(cle);
      if (garde && garde.byteLength === grille.n[0] * grille.n[1] * grille.n[2] * (48 + 5)) {
        const nb = grille.n[0] * grille.n[1] * grille.n[2];
        cuites.push({ heure, sh: new Float32Array(garde.slice(0, nb * 48).buffer) });
        ciel = new Float32Array(garde.slice(nb * 48, nb * 52).buffer);
        vie = garde.slice(nb * 52, nb * 53);
        continue;
      }
      const r = cuire({ arbre, albedo, lueur }, lumieres, grille, { rayons: options.rayons ?? 256, passages: options.passages ?? 3 });
      cuites.push({ heure, sh: r.sh });
      ciel = r.ciel;
      vie = r.vie;
      if (options.cache) {
        const nb = r.vie.length;
        const garde2 = new Uint8Array(nb * 53);
        garde2.set(new Uint8Array(r.sh.buffer, r.sh.byteOffset, nb * 48), 0);
        garde2.set(new Uint8Array(r.ciel.buffer, r.ciel.byteOffset, nb * 4), nb * 48);
        garde2.set(r.vie, nb * 52);
        options.cache.ecrire(cle, garde2);
      }
    }
    // « qui suit le soleil » (R3d) : la géométrie part sur la carte graphique, qui refait la grille quand l'heure change.
    let suit: SuitHlum | undefined;
    if (scene.indirecte?.suitLeSoleil && aHeure) {
      const nt = arbre.ordre.length;
      if (nt > TRIANGLES_SUIT_MAX) {
        avertissements.push({ message: `la scène a ${nt} triangles immobiles, plus que les ${TRIANGLES_SUIT_MAX} que la carte graphique recalcule : la lumière indirecte suit le soleil par les douze heures cuites.`, ligne: scene.ligne });
      } else {
        const matieres = new Float32Array(nt * 6);
        for (let t = 0; t < nt; t++) {
          matieres.set(albedo.subarray(t * 3, t * 3 + 3), t * 6);
          matieres.set(lueur.subarray(t * 3, t * 3 + 3), t * 6 + 3);
        }
        const echelles = Array.from({ length: 24 }, (_, h) => Math.fround(cielEnTable(h, nuages).echelle));
        suit = { noeuds: arbre.noeuds.buffer.slice(arbre.noeuds.byteOffset, arbre.noeuds.byteOffset + arbre.noeuds.byteLength) as ArrayBuffer, triangles: arbre.triangles, matieres, echelles, ponctuelles };
      }
    }
    const octets = ecrireHlum({ grille, heures: cuites, ciel, vie, ...(suit ? { suit } : {}) });
    sortie.set(nomLumiereScene(scene.id), { octets: octets.byteLength, genre: 'lumiere', contenu: encoder64(octets) });
  }
  return { medias: sortie, erreurs, avertissements };
}

/** L'ambiance d'un ciel panoramique converti (.hciel). */
function ambianteHciel(octets: Uint8Array): Vec3 | undefined {
  try {
    const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
    const longueur = vue.getUint32(8, true);
    const json = JSON.parse(new TextDecoder().decode(octets.subarray(12, 12 + longueur))) as { ambiante?: Vec3 };
    return json.ambiante;
  } catch {
    return undefined;
  }
}
