/**
 * Les cartes navigables d'un programme (niveau 5F des jeux, phrase 50), construites à la compilation :
 * - une par scène 3d qui a une ligne « navigation pour marcheur … » (`<scène>.hnav`) ;
 * - une par morceau `.hscene` de cette scène (`<morceau>.hnav`) : les tuiles que touchent ses formes, construites avec
 *   la géométrie de la scène et des morceaux qui touchent la même tuile ; elles remplacent celles de la scène quand le
 *   morceau se charge.
 *
 * La géométrie est celle que la physique voit comme immobile et solide : dans une scène qui a de la physique, les formes
 * de rôle « fixe » ; sinon les cubes, sphères, plans, modèles et terrains sans masse. Seules les formes dont la place et
 * la taille se connaissent à la compilation entrent (nombres écrits, calculs, champs d'une liste ou d'une fiche de la
 * page jamais changée, boucles « pour chaque » sur une telle liste) ; les autres sont dites dans un avertissement.
 *
 * Module pur (sans `node:*`).
 */
import type { Application } from '../types.js';
import type { InfoMedia } from '../medias.js';
import type { FormeRI, SceneRI } from '../jeux.js';
import { lireHterr } from '../terrain.js';
import { lireHscene, type FormeHscene } from '../hscene.js';
import { type FormeNav, type SolideNav, solideDe } from './geometrie.js';
import { type Marcheur, type Reglages, boiteDe, construireCarte, reglagesPour, solidesParTuile } from './construction.js';
import { ecrireHnav, type TuileNav } from './hnav.js';

export { lireHnav, ecrireHnav, type CarteNav, type TuileNav } from './hnav.js';

export const PENTE_DEFAUT = 45;
export const MARCHE_DEFAUT = 0.4;
export const extensionNavigation = '.hnav';

/** Le nom de la carte d'une scène (« vallee.hnav ») ou d'un morceau (« foret-nord.hscene.hnav »). */
export const nomCarteScene = (idScene: string): string => `${idScene}.hnav`;
export const nomCarteMorceau = (fichier: string): string => `${fichier}.hnav`;

type Valeur = unknown;
type Env = Map<string, unknown>;

export interface Lecture {
  env: Env;
  constantes: Map<string, Valeur>;
  modifiees: Set<string>;
  avertissements: { message: string; ligne: number }[];
}

const nombreOuRien = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

/** Évalue une valeur connue à la compilation ; undefined sinon. */
export function evaluer(v: Valeur, l: Lecture, profondeur = 0): unknown {
  if (!v || typeof v !== 'object' || profondeur > 40) return undefined;
  const o = v as Record<string, unknown>;
  switch (o.type) {
    case 'nombre':
      return o.valeur;
    case 'booleen':
      return o.valeur;
    case 'calcul': {
      const g = nombreOuRien(evaluer(o.gauche, l, profondeur + 1));
      const d = nombreOuRien(evaluer(o.droite, l, profondeur + 1));
      if (g === undefined || d === undefined) return undefined;
      if (o.operateur === '+') return g + d;
      if (o.operateur === '-') return g - d;
      if (o.operateur === '*') return g * d;
      if (o.operateur === '/') return d === 0 ? undefined : g / d;
      return undefined;
    }
    case 'variable': {
      const nom = String(o.nom);
      if (l.env.has(nom)) return l.env.get(nom);
      if (l.modifiees.has(nom) || !l.constantes.has(nom)) return undefined;
      return evaluer(l.constantes.get(nom), l, profondeur + 1);
    }
    case 'champDonnee': {
      const objet = evaluer(o.objet, l, profondeur + 1);
      return objet && typeof objet === 'object' && !Array.isArray(objet) ? (objet as Record<string, unknown>)[String(o.champ)] : undefined;
    }
    case 'fiche': {
      const fiche: Record<string, unknown> = {};
      for (const c of (o.champs as { nom: string; valeur: Valeur }[]) ?? []) fiche[c.nom] = evaluer(c.valeur, l, profondeur + 1);
      return fiche;
    }
    case 'liste':
      return ((o.elements as Valeur[]) ?? []).map((e) => evaluer(e, l, profondeur + 1));
    default:
      return undefined;
  }
}

const SOLIDES = new Set(['cube', 'sphere', 'plan', 'modele', 'terrain']);

/** Les variables qu'une page change (« changer », « ajouter … a », « retirer … de », un corps relu…). */
export function variablesModifiees(racines: unknown[]): Set<string> {
  const noms = new Set<string>();
  const voir = (x: unknown): void => {
    if (Array.isArray(x)) { for (const e of x) voir(e); return; }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    if (o.type === 'affectation' && typeof o.nom === 'string') noms.add(o.nom);
    else if ((o.type === 'ajout' || o.type === 'retrait') && typeof o.liste === 'string') noms.add(o.liste);
    else if (o.type !== 'variable' && o.type !== 'repetition' && typeof o.variable === 'string') noms.add(o.variable);
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur);
  };
  voir(racines);
  return noms;
}

/** Ce qu'une scène avec navigation demande : son marcheur, ses formes solides évaluées, ses morceaux. */
export interface SceneNav {
  id: string;
  ligne: number;
  marcheur: Marcheur;
  formes: FormeNav[];
  morceaux: { fichier: string; ligne: number }[];
  avertissements: { message: string; ligne: number }[];
}

/** Les scènes 3d qui ont une navigation, lues dans la représentation intermédiaire. */
export function scenesAvecNavigation(application: Application): SceneNav[] {
  const sorties: SceneNav[] = [];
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
      const nav = scene.corps.find((f): f is FormeRI => (f as FormeRI).type === 'forme' && (f as FormeRI).genre === 'navigation');
      if (!nav) continue;
      const lecture: Lecture = {
        env: new Map(),
        constantes: new Map((ecran.etat ?? []).filter((e) => e.initiale !== undefined).map((e) => [e.nom, e.initiale])),
        modifiees: variablesModifiees([ecran.gestionnaires ?? [], ecran.vue]),
        avertissements: [],
      };
      const n = (v: Valeur, defaut: number) => nombreOuRien(evaluer(v, lecture)) ?? defaut;
      const marcheur: Marcheur = {
        hauteur: n(nav.hauteur, 1.8),
        rayon: n(nav.rayon, 0.4),
        pente: n(nav.penteMaximale, PENTE_DEFAUT),
        marche: n(nav.hauteurMarche, MARCHE_DEFAUT),
      };
      const formes: FormeNav[] = [];
      const morceaux: { fichier: string; ligne: number }[] = [];
      const physique = scene.physique === true;
      const parcourir = (noeuds: unknown[], dansCondition: boolean): void => {
        for (const x of noeuds) {
          if (!x || typeof x !== 'object') continue;
          const o = x as Record<string, unknown>;
          if (o.type === 'forme') {
            const f = o as unknown as FormeRI;
            if (f.genre === 'zone') { parcourir(f.corps ?? [], dansCondition); continue; }
            if (f.genre === 'morceau' && f.fichier) { morceaux.push({ fichier: f.fichier, ligne: f.ligne }); continue; }
            if (!SOLIDES.has(f.genre)) continue;
            if (physique ? f.physique !== 'fixe' : f.masse !== undefined) continue;
            if (dansCondition) {
              lecture.avertissements.push({ message: `cette forme est dans un « si » : la carte navigable, construite à la compilation, ne la compte pas.`, ligne: f.ligne });
              continue;
            }
            const evaluee = formeEvaluee(f, lecture);
            if (evaluee) formes.push(evaluee);
            else lecture.avertissements.push({ message: `la place ou la taille de cette forme change pendant la partie : la carte navigable, construite à la compilation, ne la compte pas.`, ligne: f.ligne });
            continue;
          }
          if (o.type === 'repetition') {
            const liste = evaluer(o.liste, lecture);
            const variable = String(o.variable);
            if (!Array.isArray(liste)) {
              if (contientSolide(o.corps)) lecture.avertissements.push({ message: `la liste parcourue change pendant la partie : la carte navigable, construite à la compilation, ne compte pas les formes de cette boucle.`, ligne: Number(o.ligne ?? 0) });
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
      sorties.push({ id: scene.id, ligne: nav.ligne, marcheur, formes, morceaux, avertissements: lecture.avertissements });
    }
  }
  return sorties;
}

function contientSolide(x: unknown): boolean {
  return /"type":"forme","genre":"(cube|sphere|plan|modele|terrain)"/.test(JSON.stringify(x ?? []));
}

/** Une forme solide évaluée (le modèle et le terrain restent à joindre) ; undefined si une valeur change. */
export function formeEvaluee(f: FormeRI, l: Lecture): FormeNav | undefined {
  const n = (v: Valeur | undefined) => (v === undefined ? undefined : nombreOuRien(evaluer(v, l)));
  const x = n(f.x), y = n(f.y), z = n(f.z ?? { type: 'nombre', valeur: 0 });
  if (x === undefined || y === undefined || z === undefined) return undefined;
  const g = f.genre === 'modele' ? 'mod' : (f.genre as FormeNav['g']);
  const champs: [keyof FormeNav, Valeur | undefined][] = [['l', f.largeur], ['h', f.hauteur], ['p', f.profondeur], ['r', f.rayon], ['e', f.echelle]];
  const forme: FormeNav = { g, x, y, z, origine: `ligne ${f.ligne}` };
  for (const [cle, v] of champs) {
    if (v === undefined) continue;
    const valeur = n(v);
    if (valeur === undefined) return undefined;
    (forme as unknown as Record<string, number>)[cle] = valeur;
  }
  if (f.rotation3) {
    const [rx, ry, rz] = f.rotation3.map((v) => n(v));
    if (rx === undefined || ry === undefined || rz === undefined) return undefined;
    Object.assign(forme, { rx, ry, rz });
  }
  if (g === 'mod' || g === 'terrain') (forme as FormeNav & { fichier?: string }).fichier = f.fichier ?? (f.contenu as { parties?: { valeur?: string }[] } | undefined)?.parties?.map((p) => p.valeur ?? '').join('');
  return forme;
}

/** Les sommets et triangles d'un modèle converti (.hmod) au repos : nœuds placés, peaux au repos. */
export function geometrieHmod(octets: Uint8Array): { points: Float32Array; indices: Uint32Array } {
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  const longueur = vue.getUint32(8, true);
  const json = JSON.parse(new TextDecoder().decode(octets.subarray(12, 12 + longueur))) as {
    maillages: { positions: [number, number]; indices: [number, number] }[][];
    noeuds: { enfants: number[]; m?: number[]; t?: number[]; r?: number[]; s?: number[]; maillage?: number; peau?: number }[];
    racines: number[];
  };
  const debut = 12 + longueur;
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
  const visiter = (i: number, parent: number[]) => {
    const nd = json.noeuds[i]!;
    const monde = multiplier(parent, nd.m ?? trs(nd.t ?? [0, 0, 0], nd.r ?? [0, 0, 0, 1], nd.s ?? [1, 1, 1]));
    if (nd.maillage !== undefined) {
      const mat = nd.peau !== undefined ? identite : monde;
      for (const p of json.maillages[nd.maillage] ?? []) {
        const base = points.length / 3;
        const pos = f32(p.positions);
        for (let k = 0; k < pos.length; k += 3) for (let li = 0; li < 3; li++) points.push(mat[li]! * pos[k]! + mat[4 + li]! * pos[k + 1]! + mat[8 + li]! * pos[k + 2]! + mat[12 + li]!);
        for (const k of u32(p.indices)) indices.push(base + k);
      }
    }
    for (const e of nd.enfants ?? []) visiter(e, monde);
  };
  for (const r of json.racines) visiter(r, identite);
  return { points: new Float32Array(points), indices: new Uint32Array(indices) };
}

export const decoder64 = (texte: string): Uint8Array => {
  const binaire = atob(texte);
  const octets = new Uint8Array(binaire.length);
  for (let i = 0; i < binaire.length; i++) octets[i] = binaire.charCodeAt(i);
  return octets;
};
export const encoder64 = (octets: Uint8Array): string => {
  let texte = '';
  for (let i = 0; i < octets.length; i += 0x8000) texte += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(texte);
};

/** Une forme d'un morceau (.hscene compilé) en forme de navigation ; undefined si elle n'est pas solide. */
export function formeDeMorceau(f: FormeHscene, origine: string): (FormeNav & { fichier?: string }) | undefined {
  if (f.ph !== 'fixe' && f.ph !== undefined) return undefined;
  if (!['cube', 'sphere', 'plan', 'mod', 'terrain'].includes(f.g)) return undefined;
  if (f.x === undefined || f.y === undefined) return undefined;
  const forme: FormeNav & { fichier?: string } = { g: f.g as FormeNav['g'], x: f.x, y: f.y, z: f.z ?? 0, origine };
  for (const cle of ['l', 'h', 'p', 'r', 'e', 'rx', 'ry', 'rz'] as const) if (typeof f[cle] === 'number') (forme as unknown as Record<string, number>)[cle] = f[cle]!;
  if (f.g === 'mod') forme.fichier = f.m?.replace(/\.hmod$/, '');
  if (f.g === 'terrain') forme.fichier = f.hf ?? f.ht?.replace(/\.hterr$/, '');
  return forme;
}

/** Ce que garde `humalis lancer` d'une compilation à l'autre : les tuiles déjà construites. */
export type MemoireNavigation = Map<string, TuileNav | null>;

/**
 * Construit les cartes navigables du programme ; rend les médias (`genre: 'navigation'`) à recopier, les erreurs et
 * les avertissements. `medias` : les modèles, terrains et morceaux déjà convertis.
 */
export function chargerNavigation3d(
  application: Application,
  medias: Map<string, InfoMedia>,
  memoire?: MemoireNavigation,
): { medias: Map<string, InfoMedia>; erreurs: { message: string; ligne: number }[]; avertissements: { message: string; ligne: number }[] } {
  const sortie = new Map<string, InfoMedia>();
  const erreurs: { message: string; ligne: number }[] = [];
  const avertissements: { message: string; ligne: number }[] = [];
  const geometries = new Map<string, { points: Float32Array; indices: Uint32Array } | null>();
  const modele = (fichier: string | undefined) => {
    if (!fichier) return undefined;
    if (!geometries.has(fichier)) {
      const info = [...medias].find(([c, i]) => i.genre === 'modele' && (c === fichier || c.endsWith(`/${fichier}`) || fichier.endsWith(c)))?.[1];
      geometries.set(fichier, info?.contenu ? geometrieHmod(decoder64(info.contenu)) : null);
    }
    return geometries.get(fichier) ?? undefined;
  };
  const terrain = (fichier: string | undefined) => {
    if (!fichier) return undefined;
    const info = [...medias].find(([c, i]) => i.genre === 'terrain' && (c === fichier || fichier.endsWith(c)))?.[1];
    if (!info?.contenu) return undefined;
    const t = lireHterr(decoder64(info.contenu), fichier);
    return { colonnes: t.colonnes, lignes: t.lignes, hauteurs: t.hauteurs, defauts: t };
  };
  const solidesDe = (formes: (FormeNav & { fichier?: string })[], ligne: number): SolideNav[] => {
    const solides: SolideNav[] = [];
    for (const f of formes) {
      if (f.g === 'mod') {
        const g = modele(f.fichier);
        if (!g) { avertissements.push({ message: `le modèle « ${f.fichier ?? '?'} » n’a pas pu être lu : la carte navigable ne le compte pas.`, ligne }); continue; }
        f.modele = g;
      }
      if (f.g === 'terrain') {
        const t = terrain(f.fichier);
        if (!t) { avertissements.push({ message: `le terrain « ${f.fichier ?? '?'} » n’a pas pu être lu : la carte navigable ne le compte pas.`, ligne }); continue; }
        f.terrain = t;
        f.l ??= t.defauts.largeurDefaut;
        f.p ??= t.defauts.profondeurDefaut;
        f.h ??= t.defauts.hauteurDefaut;
      }
      const s = solideDe(f);
      if (s) solides.push(s);
    }
    return solides;
  };
  const empreinte = (s: SolideNav) => `${s.origine ?? ''}:${s.sommets.length}:${s.sommets[0]},${s.sommets[1]},${s.sommets[2]}:${s.sommets[s.sommets.length - 1]}`;

  for (const scene of scenesAvecNavigation(application)) {
    avertissements.push(...scene.avertissements);
    const solidesScene = solidesDe(scene.formes as (FormeNav & { fichier?: string })[], scene.ligne);
    const morceaux: { fichier: string; ligne: number; solides: SolideNav[] }[] = [];
    for (const m of scene.morceaux) {
      const info = medias.get(m.fichier);
      if (!info?.contenu) continue;
      try {
        const contenu = lireHscene(decoder64(info.contenu), m.fichier);
        const formes = contenu.formes.map((f) => formeDeMorceau(f, m.fichier)).filter((f): f is FormeNav & { fichier?: string } => f !== undefined);
        morceaux.push({ fichier: m.fichier, ligne: m.ligne, solides: solidesDe(formes, m.ligne) });
      } catch (e) {
        erreurs.push({ message: (e as Error).message, ligne: m.ligne });
      }
    }
    const tous = [...solidesScene, ...morceaux.flatMap((m) => m.solides)];
    const boite = boiteDe(tous);
    if (!boite) {
      avertissements.push({ message: `la scène n’a aucune forme immobile sur laquelle marcher : la carte navigable est vide et « chemin » rendra une liste vide.`, ligne: scene.ligne });
      sortie.set(nomCarteScene(scene.id), infoDe(ecrireHnav({ cs: 0.2, hauteur: scene.marcheur.hauteur, rayon: scene.marcheur.rayon, montee: scene.marcheur.marche, tailleTuile: 25.6, tuiles: [] })));
      continue;
    }
    const reglages: Reglages = reglagesPour(scene.marcheur, boite);
    const carte = construireCarte(scene.marcheur, solidesScene, reglages, undefined, memoire, empreinte);
    if (carte.tuiles.length === 0) avertissements.push({ message: `rien n’est praticable pour ce marcheur (pente, hauteur, rayon) : « chemin » rendra une liste vide.`, ligne: scene.ligne });
    sortie.set(nomCarteScene(scene.id), infoDe(ecrireHnav(carte)));
    // Les morceaux : leurs tuiles, construites avec la scène et les morceaux qui touchent les mêmes tuiles.
    const parMorceau = morceaux.map((m) => new Set(solidesParTuile(m.solides, reglages).keys()));
    morceaux.forEach((m, k) => {
      const seules = parMorceau[k]!;
      const voisins = morceaux.filter((_, j) => j !== k && [...parMorceau[j]!].some((c) => seules.has(c))).flatMap((x) => x.solides);
      const carteMorceau = construireCarte(scene.marcheur, [...solidesScene, ...m.solides, ...voisins], reglages, seules, memoire, empreinte);
      sortie.set(nomCarteMorceau(m.fichier), infoDe(ecrireHnav(carteMorceau)));
    });
  }
  return { medias: sortie, erreurs, avertissements };
}

function infoDe(octets: Uint8Array): InfoMedia {
  return { octets: octets.byteLength, genre: 'navigation', contenu: encoder64(octets) };
}
