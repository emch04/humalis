/**
 * Les jeux 3D pour Godot (cible Godot) : le script racine `jeu.gd` d'une scène 3d, et ce que la scène écrit
 * dans `principale.tscn`.
 *
 * Le modèle d'exécution est celui des jeux 2D (jeux2d.ts) : le script racine garde l'état, joue « a chaque image » 60
 * fois par seconde, puis `_formes` rend les formes et le moteur des jeux 3D (`humalis_jeux3d.gd`) accorde avec elles
 * des nœuds natifs de Godot. Ce qui est écrit en toutes lettres au premier niveau de la scène (un cube, une lumière, la
 * caméra, le soleil, la lumière ambiante et le brouillard) est écrit dans `principale.tscn` : on le voit et on le
 * déplace dans l'éditeur, et le jeu le laisse tel qu'il est.
 *
 * Les places, les rotations, les couleurs et les lumières sont calculées ici comme dans le moteur (même formule, en
 * nombres de 64 bits), puis rangées en 32 bits comme Godot les range.
 */
import { posix } from 'node:path';
import type { Action, Application, Ecran, NoeudVue, Valeur } from '../../ri/types.js';
import type { ActionSonRI, FormeRI, MateriauRI, SceneRI, ValeurJeuRI } from '../../ri/jeux.js';
import { estFichierLocal, nomDeLaCopie, type InfoMedia } from '../../ri/medias.js';
import { lireHscene, type ContenuHscene } from '../../ri/hscene.js';
import { repereNonLu } from '../../ri/jeux.js';
import { GenerateurJeu2d, cartesGd, constante, nombreTscn, type Jeu2dGodot } from './jeux2d.js';
import { chaineGd, nombreGd, type Portee } from './gdscript.js';
import { nombreExact, sceneDuMorceau, texteSceneDuMorceau, valeurTscn } from './decors.js';
import { navigationTscn } from './chemins.js';
import { camel } from '../web/noms.js';
import { contenuBinaire } from '../binaire.js';
import { FORCE_CONTACT, HALO_DEFAUT, HALO_PART, RAYON_CONTACT } from '../commun/rendu-realiste.js';
import { focaleEnChamp } from '../commun/camera-cinema.js';
import { sequencesGd } from './sequence.js';
import { globalesParDefaut, type GlobalesShader } from './eclairage.js';
import { placeDuFichierJoint } from './natifs.js';

// ─── Les calculs du moteur, en TypeScript (les mêmes que humalis_jeux3d.gd) ──

const RAD = Math.PI / 180;

/** Une rotation en degrés, appliquée en y, puis x, puis z : un quaternion [x, y, z, w] (quaternionDe du moteur). */
export function quaternionDe(rx: number, ry: number, rz: number): number[] {
  const q = (axe: number[], a: number) => {
    const s = Math.sin((a * RAD) / 2);
    return [axe[0]! * s, axe[1]! * s, axe[2]! * s, Math.cos((a * RAD) / 2)];
  };
  const m = (a: number[], b: number[]) => [
    a[3]! * b[0]! + a[0]! * b[3]! + a[1]! * b[2]! - a[2]! * b[1]!,
    a[3]! * b[1]! - a[0]! * b[2]! + a[1]! * b[3]! + a[2]! * b[0]!,
    a[3]! * b[2]! + a[0]! * b[1]! - a[1]! * b[0]! + a[2]! * b[3]!,
    a[3]! * b[3]! - a[0]! * b[0]! - a[1]! * b[1]! - a[2]! * b[2]!,
  ];
  return m(m(q([0, 1, 0], ry), q([1, 0, 0], rx)), q([0, 0, 1], rz));
}

/** Les colonnes x, y, z et la place d'une transformation (depuisTRS du moteur). */
export function trs(t: number[], q: number[], s: number[]): number[][] {
  const [x, y, z, w] = q as [number, number, number, number];
  return [
    [(1 - 2 * (y * y + z * z)) * s[0]!, 2 * (x * y + z * w) * s[0]!, 2 * (x * z - y * w) * s[0]!],
    [2 * (x * y - z * w) * s[1]!, (1 - 2 * (x * x + z * z)) * s[1]!, 2 * (y * z + x * w) * s[1]!],
    [2 * (x * z + y * w) * s[2]!, 2 * (y * z - x * w) * s[2]!, (1 - 2 * (x * x + y * y)) * s[2]!],
    [t[0]!, t[1]!, t[2]!],
  ];
}

const sous = (a: number[], b: number[]) => [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!];
const croix = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unite = (a: number[]) => {
  const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1;
  return [a[0]! / l, a[1]! / l, a[2]! / l];
};

/** Les axes x, y, z d'une vue de l'œil vers la cible (regarder du moteur) : z va de la cible vers l'œil. */
export function axesVue(oeil: number[], cible: number[]): number[][] {
  const z = unite(sous(oeil, cible));
  let x = croix([0, 1, 0], z);
  if (Math.hypot(x[0]!, x[1]!, x[2]!) < 1e-6) x = [1, 0, 0];
  x = unite(x);
  return [x, croix(z, x), z];
}

/** Les axes d'une lumière qui éclaire dans une direction (son axe -z la suit). */
export function axesLumiere(direction: number[]): number[][] {
  const d = unite(direction);
  const z = unite([-d[0]!, -d[1]!, -d[2]!]);
  let x = croix([0, 1, 0], z);
  if (Math.hypot(x[0]!, x[1]!, x[2]!) < 1e-6) x = [1, 0, 0];
  x = unite(x);
  return [x, croix(z, x), z];
}

/** "#rrggbb" en couleur linéaire, comme le moteur : chaque composante à la puissance 2,2. */
export function lineaire(c: unknown, defaut: number[]): number[] {
  if (typeof c !== 'string' || !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) return defaut;
  let h = c.slice(1);
  if (h.length === 3) h = h.replace(/./g, (x) => x + x);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.pow(v / 255, 2.2));
}

const srgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/** Une couleur linéaire telle que Godot l'attend (dans la courbe de l'écran), en nombres de 32 bits. */
export function couleurGodot(lin: number[], alpha = 1): number[] {
  return [...lin.map((v) => Math.fround(srgb(v))), Math.fround(alpha)];
}

/** Une couleur écrite pour l'écran (le fond), rendue linéaire puis dé-tonalisée (Reinhard) : voir avant_tonalite. */
export function avantTonalite(lin: number[]): number[] {
  return lin.map((v) => {
    const t = Math.min(v, 0.999);
    return t / (1 - t);
  });
}

/**
 * La table d'étalonnage de l'écran (256 points) : le moteur de Humalis finit l'image par une puissance 1/2,2, Godot par
 * la courbe sRGB, plus sombre dans les tons foncés ; la table (appliquée après la courbe de Godot) passe de l'une à
 * l'autre. Les mêmes nombres que `courbe_ecran()` de humalis_jeux3d.gd, rangés en 32 bits.
 */
export function tableEtalonnage(): { places: number[]; valeurs: number[] } {
  const places: number[] = [];
  const valeurs: number[] = [];
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    const lin = x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    places.push(Math.fround(x));
    valeurs.push(Math.fround(Math.pow(lin, 1 / 2.2)));
  }
  return { places, valeurs };
}

/**
 * La place d'un fichier glTF (un .gltf, ou un fichier qu'il nomme) dans le projet Godot : sous modeles/, au même
 * chemin que depuis le dossier du jeu, pour que les chemins relatifs écrits dans le .gltf restent justes. undefined
 * pour un chemin qui sort du dossier du jeu.
 */
export function copieGltf(chemin: string): string | undefined {
  const propre = posix.normalize(chemin.replace(/\\/g, '/')).replace(/^(\.\/)+/, '');
  if (propre === '..' || propre.startsWith('../') || posix.isAbsolute(propre)) return undefined;
  return `modeles/${propre}`;
}

const n32 = (n: number) => nombreTscn(n);
const couleurTscn = (c: number[]) => `Color(${c.map(n32).join(', ')})`;
const vecteur = (v: number[]) => `Vector3(${v.map(n32).join(', ')})`;
/** Une Transform3D comme Godot l'écrit : la base ligne par ligne, puis la place. */
function transformTscn(colonnes: number[][]): string {
  const [x, y, z, o] = colonnes as [number[], number[], number[], number[]];
  return `Transform3D(${[x[0]!, y[0]!, z[0]!, x[1]!, y[1]!, z[1]!, x[2]!, y[2]!, z[2]!, o[0]!, o[1]!, o[2]!].map(n32).join(', ')})`;
}

/** Le dégradé du ciel (« fond "ciel" ») : le même nuanceur que celui que crée humalis_jeux3d.gd. */
const DEGRADE_GDSHADER = 'shader_type sky;\n\nconst vec3 BAS = vec3(0.81, 0.91, 1.0);\nconst vec3 HAUT = vec3(0.29, 0.56, 0.85);\n\nvoid sky() {\n\tvec3 ecran = mix(BAS, HAUT, clamp((1.0 - SCREEN_UV.y) * 1.2 - 0.1, 0.0, 1.0));\n\tvec3 t = min(pow(ecran, vec3(2.2)), vec3(0.999));\n\tCOLOR = t / (vec3(1.0) - t);\n}\n';

// ─── Ce qui n'est pas encore traduit ────────────────────────────────────

/** Les formes 3d que Godot ne montre pas encore : le projet s'ouvre sans elles (avertissement avec la ligne). */
const FORMES_PLUS_TARD: Partial<Record<FormeRI['genre'], string>> = {
  repere: '« repere » se pose dans un fichier .hscene (un décor), pas dans la scène',
};

/** Les valeurs de jeu qui ne se traduisent pas encore : refusées avec leur ligne (le jeu en dépend). */
const VALEURS_REFUSEES: Partial<Record<ValeurJeuRI['operation'], string>> = {};

/** Les phrases de la physique : le nom de leur fonction dans humalis_jeux3d.gd (qui les passe au monde de la physique). */
const PHYSIQUE: Record<string, string> = { pousser: 'pousser', force: 'appliquer_force', conduire: 'conduire', deplacer: 'deplacer_personnage' };

/** Les champs qu'un corps réécrit dans sa fiche (champsDuCorps de l'analyse), par défaut. */
const CHAMPS_CORPS = ['x', 'y', 'z'];

// ─── Le générateur ───────────────────────────────────────────────────────

/** Ce qu'un jeu 3D ajoute à un jeu 2D : les ressources de principale.tscn (maillages, matériaux, environnement). */
export interface Jeu3dGodot extends Jeu2dGodot {
  ressources: string[];
  /** Les ressources externes de principale.tscn (le script d'un terrain écrit dans la scène). */
  externes: string[];
  /** Les fichiers que le projet recopie : modèles (.glb) et ciels panoramiques, avec leur nom dans le projet. */
  copies: { fichier: string; vers: string }[];
  /** Les fichiers convertis à la compilation que le projet recopie (terrains .hterr, cartes navigables .hnav) : leur
   *  place dans le projet, et leur nom parmi les médias lus par la commande. */
  copiesMedias: { media: string; vers: string }[];
  /** Les scènes des décors et des morceaux (decors/….tscn), et leur texte. */
  scenes: { chemin: string; texte: string }[];
  /** Les modules du moteur dont le jeu a besoin en plus (humalis_terrain.gd, humalis_chemins.gd, humalis_son3d.gd,
   *  humalis_apercu.gd pour l'aperçu des décors dans l'éditeur). */
  modules: ('terrain' | 'chemins' | 'son3d' | 'apercu' | 'eau' | 'sequence')[];
  /** Les fichiers écrits en plus (la table d'étalonnage préparée pour Godot). */
  fichiers: { chemin: string; contenu: string }[];
  /** Les variables globales des nuanceurs (project.godot) : leurs valeurs de départ, celles de la scène. */
  globales: GlobalesShader;
  /** Godot calcule la lumière indirecte (SDFGI, sondes de reflets) : le nuanceur garde son chemin. */
  gi: boolean;
}

/**
 * Les ombres du soleil comme celles du moteur de Humalis : ses tranches autour de la caméra coupent la portée à
 * 15 % et 45 % (Godot en a une quatrième, de 75 % à la fin), et elles s'effacent sur les derniers 12 % de la portée.
 * Chaque tranche a 1 024 points de côté, comme dans le moteur (l'atlas de 2 048 du projet).
 */
const OMBRES_TSCN = ['directional_shadow_split_1 = 0.15', 'directional_shadow_split_2 = 0.45', 'directional_shadow_split_3 = 0.75', 'directional_shadow_fade_start = 0.88'];

/** Un vecteur de nombres de 32 bits, écrit comme Godot l'écrit (Vector2, Vector3, Vector4). */
const vecteurN = (v: number[]) => `Vector${v.length}(${v.map(n32).join(', ')})`;

/**
 * Les réglages d'une matière écrite en toutes lettres, sur le nuanceur de l'éclairage du moteur de Humalis (les mêmes
 * que `_matiere` de humalis_jeux3d.gd) : le texte de ses paramètres, et si elle est transparente (le nuanceur mêlé).
 */
export function lignesMatiereTscn(mat: Record<string, number | string | boolean> | null, couleur: unknown, sansOmbre: boolean): { texte: string; transparente: boolean } {
  const nombre = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const lin = lineaire(mat ? mat.couleur : couleur, [0.8, 0.8, 0.8]);
  let alpha = 1;
  let transparente = false;
  let metal = 0;
  let rugosite = 0.5;
  const autres: string[] = [];
  let uv = [1, 1];
  if (mat) {
    metal = nombre(mat.metal, 0);
    rugosite = mat.rugosite !== undefined ? nombre(mat.rugosite, 0.5) : 0.5;
    const repetition = mat.repetition !== undefined ? nombre(mat.repetition, 1) : 1;
    uv = [repetition, repetition];
    if (mat.lueur !== undefined) {
      const force = Math.max(0, nombre(mat.lueur, 0));
      const l = mat.couleurLueur !== undefined ? lineaire(mat.couleurLueur, lin) : lin;
      autres.push(`shader_parameter/matiere_lueur = ${vecteurN(l.map((v) => v * force))}`);
    }
    if (mat.transparence !== undefined) {
      alpha = 1 - Math.max(0, Math.min(1, nombre(mat.transparence, 0)));
      transparente = true;
      autres.push('shader_parameter/mode_alpha = 2');
    } else if (mat.decoupe) autres.push('shader_parameter/mode_alpha = 1', 'shader_parameter/seuil_decoupe = 0.5');
  }
  const lignes = [
    `shader_parameter/matiere_couleur = ${vecteurN([...lin, alpha])}`,
    `shader_parameter/matiere_metal = ${n32(Math.max(0, Math.min(1, metal)))}`,
    `shader_parameter/matiere_rugosite = ${n32(Math.max(0, Math.min(1, rugosite)))}`,
    `shader_parameter/uv_echelle = ${vecteurN(uv)}`,
    ...autres,
  ];
  if (sansOmbre) lignes.push('shader_parameter/recoit_ombre = false');
  return { texte: lignes.join('\n'), transparente };
}

/** Les nuanceurs de l'éclairage du moteur de Humalis, dans un fichier .tscn : opaque et mêlé. */
export const NUANCEURS_ECLAIRAGE = { opaque: 'res://humalis_eclairage.gdshader', melange: 'res://humalis_eclairage_melange.gdshader' } as const;

/** Le ciel physique à une heure (etatCielPhysique du moteur) : vers le soleil, et l'horizon comprimé (Reinhard). */
export function cielPhysique(heure: number): { versSoleil: number[]; horizonEcran: number[]; ambiante: number[] } {
  const h = ((heure % 24) + 24) % 24;
  const angle = ((h - 6) / 12) * Math.PI;
  const versSoleil = unite([Math.cos(angle), Math.sin(angle), -0.35]);
  const sh = versSoleil[1]!;
  const borne = (v: number) => Math.max(0, Math.min(1, v));
  const jour = borne((sh + 0.05) / 0.35);
  const soir = borne(1 - Math.abs(sh - 0.04) / 0.26);
  const mix = (u: number[], v: number[], t: number) => u.map((x, i) => x + (v[i]! - x) * t);
  const horizon = mix(mix([0.02, 0.035, 0.075], [0.76, 0.92, 1.12], jour), [1.45, 0.58, 0.22], soir * 0.78);
  const ambiante = mix(mix([0.04, 0.06, 0.12], [0.22, 0.28, 0.38], jour), [0.28, 0.18, 0.18], soir * 0.65);
  return { versSoleil, horizonEcran: horizon.map((x) => x / (x + 1)), ambiante };
}

export class GenerateurJeu3d extends GenerateurJeu2d {
  protected override etape = 'la 3d, sa physique, le son 3d, les terrains, la navigation, les décors, les zones, le rendu, l’interface, les parties et le multijoueur';
  private readonly ressources = new Map<string, string>();
  private readonly externes = new Map<string, string>();
  readonly copies = new Map<string, string>();
  /** Les fichiers convertis à la compilation, recopiés : leur place dans le projet → leur nom parmi les médias. */
  readonly copiesMedias = new Map<string, string>();
  /** Les scènes des décors et des morceaux : leur chemin → leur texte. */
  readonly scenes = new Map<string, string>();
  readonly modules = new Set<'terrain' | 'chemins' | 'son3d' | 'apercu' | 'eau' | 'sequence'>();
  /** Les fichiers que le jeu écrit en plus (la table d'étalonnage préparée pour Godot) : leur chemin → leur contenu. */
  readonly fichiers = new Map<string, string>();
  /** La caméra tourne (« tourner la camera ») : elle n'est pas écrite dans principale.tscn. */
  private readonly tourne: boolean;
  private readonly souris: boolean;
  private readonly aDesSequences: boolean;

  constructor(application: Application, source: string, ecran: Ecran, scene: SceneRI, private readonly medias?: Map<string, InfoMedia>) {
    super(application, source, ecran, scene);
    const texte = JSON.stringify(ecran.gestionnaires);
    this.tourne = /"operation":"tourner"/.test(texte);
    this.souris = /"operation":"souris"/.test(texte);
    this.aDesSequences = (ecran.sequences?.length ?? 0) > 0;
  }

  protected override get troisD(): boolean {
    return true;
  }

  private avertir(message: string, ligne = this.ligne): void {
    if (!this.diagnostics.some((d) => d.ligne === ligne && d.message === message)) this.diagnostics.push({ gravite: 'avertissement', ligne, message });
  }

  // ─── Les valeurs et les retours d'une partie ──────────────────────────

  protected override valeurJeu(v: ValeurJeuRI, p: Portee): string {
    switch (v.operation) {
      case 'objetTouche':
        return `_jeu.objet_touche(${this.valeur(v.gauche!, p)})`;
      case 'vitesse':
        return `_jeu.vitesse_de(${this.valeur(v.gauche!, p)})`;
      case 'corps': {
        // La fiche relue dans son corps, après le pas de la physique.
        const champs = `[${(v.champs ?? CHAMPS_CORPS).map((c) => chaineGd(camel(c))).join(', ')}]`;
        return `_jeu.relire${v.liste ? '_liste' : ''}(${this.valeur(v.gauche!, p)}, ${champs})`;
      }
      case 'rayon':
        return `_jeu.rayon(${this.valeur(v.gauche!, p)}, ${(v.vecteur ?? []).map((w) => this.valeur(w, p)).join(', ')}, ${v.distance ? this.valeur(v.distance, p) : '1.0'})`;
      case 'collision':
        return `_jeu.collision_3d(${this.valeur(v.gauche!, p)}, ${this.valeur(v.droite!, p)})`;
      case 'collisions':
        return `_jeu.collisions_3d(${this.valeur(v.gauche!, p)}, ${this.valeur(v.droite!, p)}${v.negation ? ', true' : ''})`;
      case 'hauteurTerrain': {
        // L'altitude du terrain posé (lu à la compilation en .hterr), 0 hors du terrain.
        const fichier = v.fichier ?? '';
        this.modules.add('terrain');
        const vers = `terrains/${nomDeLaCopie(fichier)}.hterr`;
        if (this.medias?.get(fichier)?.genre === 'terrain') this.copiesMedias.set(vers, fichier);
        return `_jeu.hauteur_terrain(${chaineGd(fichier)}, ${chaineGd(`res://${vers}`)}, ${this.valeur(v.gauche!, p)}, ${this.valeur(v.droite!, p)})`;
      }
      case 'zoneChargee':
        return `_jeu.zone_chargee(${chaineGd(v.zone ?? '')})`;
      case 'chemin': {
        this.modules.add('chemins');
        if (v.fichier === undefined) return `_jeu.chemin_entre(${this.valeur(v.gauche!, p)}, ${this.valeur(v.droite!, p)})`;
        const vers = `navigation/${v.fichier}`;
        if (this.medias?.has(v.fichier)) this.copiesMedias.set(vers, v.fichier);
        return `_jeu.chemin_entre(${this.valeur(v.gauche!, p)}, ${this.valeur(v.droite!, p)}, ${chaineGd(`res://${vers}`)})`;
      }
      case 'repere':
        // Lu à la compilation dans le .hscene (humalis compile) ; arrivé ici sans avoir été lu, il est refusé.
        return this.refuser(repereNonLu(v).message);
      default: {
        const refus = VALEURS_REFUSEES[v.operation];
        return refus ? this.refuser(refus) : super.valeurJeu(v, p);
      }
    }
  }

  protected override actionJeu(a: Extract<Action, { type: 'son' | 'physique' | 'jouerSequence' }>, p: Portee, l: string[], r: string): void {
    if (a.type === 'jouerSequence') {
      l.push(`${r}${this.poserLigne(a)}; _jeu.jouer_sequence(${chaineGd(a.nom)})`);
      return;
    }
    if (a.type === 'physique') {
      if (a.operation === 'avancer') {
        l.push(`${r}_jeu.avancer_physique()`);
        return;
      }
      const nom = PHYSIQUE[a.operation];
      if (!nom) return void this.refuser(`« ${a.operation} » (la physique)`);
      const x = (v: Valeur | undefined) => (v ? this.valeur(v, p) : '0.0');
      const valeurs = a.operation === 'conduire' ? [x(a.objet), x(a.acceleration), x(a.direction), x(a.frein)] : [x(a.objet), ...(a.vecteur ?? []).map((v) => x(v))];
      l.push(`${r}${this.poserLigne(a)}; _jeu.${nom}(${valeurs.join(', ')})`);
      return;
    }
    const s = a as ActionSonRI & { ligne?: number };
    if (s.operation === 'tourner') {
      l.push(`${r}${this.poserLigne(a)}; _jeu.tourner_camera(${this.valeur(s.angle!, p)})`);
      return;
    }
    if (s.depuis && s.operation === 'son') {
      // Un son court placé à la fiche, entendu depuis la caméra.
      const chemin = this.son(s.fichier);
      if (chemin) l.push(`${r}${this.poserLigne(a)}; _jeu.jouer_son_3d(${chemin}, ${s.volume ? this.valeur(s.volume, p) : 'null'}, ${this.valeur(s.depuis, p)})`);
      return;
    }
    super.actionJeu(a, p, l, r);
  }

  // ─── Les formes ───────────────────────────────────────────────────────

  /** Le chemin d'un modèle dans le projet (« res://modeles/voiture.glb »), recopié par la commande ; sinon un refus. */
  private modele(fichier: string | undefined): string | undefined {
    if (fichier === undefined || !estFichierLocal(fichier)) {
      this.refuser(`le modèle « ${fichier ?? ''} », qui n'est pas un fichier posé à côté du jeu`);
      return undefined;
    }
    let vers: string;
    if (/\.gltf$/i.test(fichier)) {
      // Un .gltf nomme ses fichiers (tampons, images) par leur chemin depuis lui : il est recopié avec eux, à la même
      // place relative, sous modeles/ (voir copieGltf).
      const chemin = copieGltf(fichier);
      if (chemin === undefined) {
        this.refuser(`le modèle « ${fichier} », qui sort du dossier du jeu : posez le .gltf et ses fichiers à côté du jeu`);
        return undefined;
      }
      vers = chemin;
    } else if (/\.glb$/i.test(fichier)) vers = `modeles/${nomDeLaCopie(fichier)}`;
    else {
      this.refuser(`le modèle « ${fichier} » : Godot lit les modèles glTF 2.0 (.glb, ou .gltf avec ses fichiers) ; exportez-le ainsi (Blender : Fichier › Exporter › glTF 2.0)`);
      return undefined;
    }
    this.copies.set(fichier, vers);
    return chaineGd(`res://${vers}`);
  }

  private texture(fichier: string): string | undefined {
    if (!estFichierLocal(fichier)) {
      this.refuser(`l'image « ${fichier} », qui n'est pas un fichier posé à côté du jeu`);
      return undefined;
    }
    return chaineGd(`res://images/${nomDeLaCopie(fichier)}`);
  }

  protected override descripteur(f: FormeRI, cle: string, p: Portee): string | undefined {
    const x = (v: Valeur) => this.valeur(v, p);
    const champs: string[] = [`"cle": ${cle}`, `"forme": ${chaineGd(f.genre)}`];
    if (f.ancre !== undefined) champs.push(`"ancre": ${chaineGd(f.ancre)}`);
    const ajouter = (nom: string, v: Valeur | undefined) => {
      if (v) champs.push(`${chaineGd(nom)}: ${x(v)}`);
    };
    const drapeau = (nom: string, oui: boolean | undefined) => {
      if (oui) champs.push(`${chaineGd(nom)}: true`);
    };
    const place = () => {
      ajouter('x', f.x);
      ajouter('y', f.y);
      ajouter('z', f.z);
      ajouter('rx', f.rotation3?.[0]);
      ajouter('ry', f.rotation3?.[1]);
      ajouter('rz', f.rotation3?.[2]);
      ajouter('echelle', f.echelle);
    };
    const plusTard = FORMES_PLUS_TARD[f.genre];
    if (plusTard) {
      this.avertir(`${plusTard} : le projet s’ouvre sans cette ligne.`);
      return undefined;
    }
    // La physique : le rôle du corps, sa clé (la ligne de la forme), sa masse, sa matière, ses roues.
    const physique = () => {
      if (!f.physique) return;
      champs.push(`"ph": ${chaineGd(f.physique)}`, `"k": ${chaineGd(String(f.cle ?? f.ligne))}`);
      ajouter('masse', f.masse);
      ajouter('rebond', f.rebond);
      ajouter('frottement', f.frottement);
      if (f.roues) champs.push(`"roues": ${f.roues.nombre}`);
      ajouter('rayon_roues', f.roues?.rayon);
    };
    switch (f.genre) {
      case 'vue':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('cx', f.cible?.[0]);
        ajouter('cy', f.cible?.[1]);
        ajouter('cz', f.cible?.[2]);
        ajouter('champ', f.champ);
        ajouter('focale', f.focale);
        ajouter('ouverture', f.ouverture);
        break;
      case 'poursuite':
        ajouter('suit', f.suivi);
        ajouter('distance', f.distance);
        // Un personnage suivi : la hauteur visée au-dessus de ses pieds.
        ajouter('cy', f.cible?.[1]);
        ajouter('champ', f.champ);
        ajouter('focale', f.focale);
        ajouter('ouverture', f.ouverture);
        drapeau('sans_traverser', f.sansTraverser);
        break;
      case 'cube':
      case 'sphere':
      case 'plan':
        place();
        ajouter('largeur', f.largeur);
        ajouter('hauteur', f.hauteur);
        ajouter('profondeur', f.profondeur);
        ajouter('rayon', f.rayon);
        if (f.materiau !== undefined) champs.push(`"materiau": ${chaineGd(f.materiau)}`);
        ajouter('couleur', f.couleur);
        drapeau('sans_ombre', f.sansOmbre);
        physique();
        break;
      case 'personnage':
        // Un personnage : un corps qui bouge, sans dessin (le programme dessine son modèle à sa place).
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('hauteur', f.hauteur);
        physique();
        break;
      case 'modele':
      case 'vehicule': {
        const chemin = this.modele(f.fichier);
        if (!chemin) return undefined;
        champs.push(`"modele": ${chemin}`);
        place();
        ajouter('largeur', f.largeur);
        ajouter('hauteur', f.hauteur);
        ajouter('profondeur', f.profondeur);
        physique();
        ajouter('animation', f.animationModele);
        ajouter('fondu', f.fonduAnimation);
        ajouter('vitesse', f.vitesseAnimation);
        drapeau('sans_boucle', f.sansBoucle);
        drapeau('sans_ombre', f.sansOmbre);
        drapeau('feuillage', f.feuillage);
        this.lointain(f, champs, ajouter);
        if (f.melangeAnimation) this.avertir('le mélange de deux animations n’est pas encore traduit pour Godot : le modèle est montré au repos.');
        break;
      }
      case 'modeles': {
        const chemin = this.modele(f.fichier);
        if (!chemin) return undefined;
        champs.push(`"modele": ${chemin}`);
        ajouter('selon', f.sourceInstances);
        drapeau('sans_ombre', f.sansOmbre);
        drapeau('feuillage', f.feuillage);
        ajouter('portee', f.portee);
        this.lointain(f, champs, ajouter);
        break;
      }
      case 'soleil':
        ajouter('dx', f.direction?.[0]);
        ajouter('dy', f.direction?.[1]);
        ajouter('dz', f.direction?.[2]);
        ajouter('intensite', f.intensite);
        ajouter('couleur', f.couleur);
        drapeau('ombres', f.ombres);
        ajouter('portee_ombres', f.porteeOmbres);
        break;
      case 'lumiere':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('couleur', f.couleur);
        ajouter('intensite', f.intensite);
        ajouter('portee', f.portee);
        break;
      case 'projecteur':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('cx', f.cible?.[0]);
        ajouter('cy', f.cible?.[1]);
        ajouter('cz', f.cible?.[2]);
        ajouter('angle', f.angle);
        ajouter('couleur', f.couleur);
        ajouter('intensite', f.intensite);
        ajouter('portee', f.portee);
        drapeau('ombres', f.ombres);
        break;
      case 'panneau':
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('largeur', f.largeur);
        ajouter('hauteur', f.hauteur);
        ajouter('cx', f.cible?.[0]);
        ajouter('cy', f.cible?.[1]);
        ajouter('cz', f.cible?.[2]);
        ajouter('couleur', f.couleur);
        ajouter('intensite', f.intensite);
        ajouter('portee', f.portee);
        drapeau('ombres', f.ombres);
        break;
      case 'ambiante':
        ajouter('couleur', f.couleur);
        ajouter('intensite', f.intensite);
        break;
      case 'ciel':
        ajouter('heure', f.heure);
        ajouter('nuages', f.nuages);
        if (f.fichier !== undefined) {
          if (!estFichierLocal(f.fichier)) return void this.refuser(`le ciel « ${f.fichier} », qui n'est pas un fichier posé à côté du jeu`);
          const vers = `ciels/${nomDeLaCopie(f.fichier)}`;
          this.copies.set(f.fichier, vers);
          champs.push(`"panorama": ${chaineGd(`res://${vers}`)}`);
        }
        break;
      case 'brouillard':
        ajouter('couleur', f.couleur);
        ajouter('debut', f.debut);
        ajouter('fin', f.fin);
        if (f.rayons) this.avertir('les rayons du soleil dans le brouillard ne sont pas encore traduits pour Godot : le brouillard est dessiné sans eux.');
        break;
      case 'eau':
        // L'eau du moteur (humalis_eau.gdshader) : sa place, sa taille, ses vagues, sa couleur.
        place();
        ajouter('largeur', f.largeur);
        ajouter('profondeur', f.profondeur);
        ajouter('vagues', f.vagues);
        ajouter('couleur', f.couleur);
        this.modules.add('eau');
        break;
      case 'reflets':
        // Un lieu de reflets : une ReflectionProbe de Godot (sa boîte).
        place();
        ajouter('largeur', f.largeur);
        ajouter('hauteur', f.hauteur);
        ajouter('profondeur', f.profondeur);
        break;
      case 'miseAuPoint':
        // La mise au point du rendu réaliste : la fiche suivie (ou une distance) et le flou.
        ajouter('suit', f.suivi);
        ajouter('distance', f.distance);
        ajouter('flou', f.flou);
        break;
      case 'natif': {
        // La porte de sortie : le script ou la scène Godot joints (natif/…), créés par le moteur à leur place.
        const joint = this.fichierGodot(f);
        if (joint === undefined) return undefined;
        champs.push(`"natif": ${chaineGd(`res://${joint}`)}`, `"nom": ${chaineGd(f.natif!.nom)}`);
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        champs.push(`"reglages": ${this.reglagesNatif(f, p)}`);
        break;
      }
      case 'terrain': {
        // Le terrain converti à la compilation (.hterr), recopié sous terrains/ ; son nom d'image pour « hauteur du terrain ».
        if (f.fichier === undefined) return void this.refuser('un terrain sans image d’altitudes');
        champs.push(`"terrain": ${chaineGd(`res://${this.terrain(f.fichier)}`)}`, `"fichier": ${chaineGd(f.fichier)}`);
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('largeur', f.largeur);
        ajouter('profondeur', f.profondeur);
        ajouter('hauteur', f.hauteur);
        if (f.materiau !== undefined) champs.push(`"materiau": ${chaineGd(f.materiau)}`);
        if (f.materiauPente !== undefined) champs.push(`"materiau_pente": ${chaineGd(f.materiauPente)}`);
        ajouter('couleur', f.couleur);
        drapeau('sans_ombre', f.sansOmbre);
        physique();
        break;
      }
      case 'navigation':
        // La carte navigable, construite à la compilation (.hnav), recopiée sous navigation/ : le jeu la charge au départ.
        this.modules.add('chemins');
        if (f.carteNavigation !== undefined) champs.push(`"carte": ${chaineGd(`res://${this.carte(f.carteNavigation)}`)}`);
        break;
      case 'son': {
        // Une source de la scène : sa place (ou la fiche qu'elle suit), sa portée, son volume ; reconnue par sa ligne.
        const chemin = this.son(f.fichier);
        if (!chemin) return undefined;
        this.modules.add('son3d');
        champs.push(`"son": ${chemin}`, `"k": ${chaineGd(String(f.ligne))}`);
        if (f.suivi) ajouter('suit', f.suivi);
        else {
          ajouter('x', f.x);
          ajouter('y', f.y);
          ajouter('z', f.z);
        }
        ajouter('portee', f.portee);
        ajouter('volume', f.volume);
        break;
      }
      case 'acoustique':
        this.modules.add('son3d');
        if (f.ambiance !== undefined) champs.push(`"ambiance": ${chaineGd(f.ambiance)}`);
        ajouter('reverberation', f.reverberation);
        drapeau('murs', f.mursEtouffent);
        break;
      case 'zone':
        // Une zone : son nom, son centre et son rayon ; ses formes suivent (formesDeLaForme), puis la marque de sa fin.
        champs.push(`"nom": ${chaineGd(f.nomZone ?? '')}`);
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('rayon', f.rayon);
        break;
      case 'morceau': {
        // Un morceau (ou un décor, toujours chargé) : la scène Godot faite de son .hscene converti, chargée à la demande.
        const scene = f.fichier === undefined ? undefined : this.sceneDeMorceau(f.fichier, f.fichierSource ?? f.fichier);
        if (scene === undefined) return undefined;
        champs.push(`"nom": ${chaineGd(f.nomZone ?? '')}`, `"scene": ${chaineGd(`res://${scene}`)}`);
        ajouter('x', f.x);
        ajouter('y', f.y);
        ajouter('z', f.z);
        ajouter('rayon', f.rayon);
        drapeau('toujours', f.toujours);
        if (f.carteNavigation !== undefined && this.medias?.has(f.carteNavigation)) champs.push(`"carte": ${chaineGd(`res://${this.carte(f.carteNavigation)}`)}`);
        break;
      }
      case 'dessus':
        // La vue de dessus (la mini-carte de l'interface) : ce qu'elle suit et sa hauteur, lus par humalis_interface.gd.
        champs.push(`"rang": ${f.cle ?? 0}`);
        ajouter('suit', f.suivi);
        ajouter('distance', f.distance);
        break;
      default:
        this.refuser(`la forme « ${f.genre} » dans une scène 3d`);
        return undefined;
    }
    return `{${champs.join(', ')}}`;
  }

  /**
   * Le fichier Godot d'un composant posé dans la scène (« utiliser composant "Ocean" … sur godot "./ocean.gd" »), à sa
   * place dans le projet (natif/ocean.gd) ; sans lui, un avertissement avec la phrase à écrire.
   */
  private fichierGodot(f: FormeRI): string | undefined {
    const nom = f.natif?.nom ?? '';
    const dessin = this.application.dessins3d?.find((d) => d.nom === nom);
    if (dessin?.godot === undefined) {
      this.avertir(`le dessin écrit à la main « ${nom} » n’a pas de fichier pour Godot : déclarez-le avec utiliser dessin 3d "${nom}" sur web "…" et sur godot "./natif/${nom.toLowerCase()}.gd" ; le projet s’ouvre sans lui.`);
      return undefined;
    }
    return placeDuFichierJoint(dessin.godot);
  }

  /** Les réglages d'un composant posé dans la scène, par leur nom (hauteurVagues) : un dictionnaire GDScript. */
  private reglagesNatif(f: FormeRI, p: Portee): string {
    return `{${(f.natif?.reglages ?? []).map((r) => `${chaineGd(r.nom)}: ${this.valeur(r.valeur, p)}`).join(', ')}}`;
  }

  /** Godot calcule la lumière indirecte : « lumiere indirecte » (SDFGI) ou des lieux de reflets (sondes, reflets à l'écran). */
  private get gi(): boolean {
    return Boolean(this.scene.indirecte) || /"genre":"reflets"/.test(JSON.stringify(this.scene.corps));
  }

  /**
   * La table d'étalonnage du rendu réaliste, préparée pour Godot (« etalonnage/soir-dore.cube.hlut ») : déjà mêlée à sa
   * force (le moteur mêle v et table(v) ; mêler la table à l'identité revient au même, l'identité s'interpolant
   * exactement), et rééchantillonnée au centre de ses cases, car Godot lit sa texture 3D sans le demi-texel que le
   * moteur ajoute. undefined sans étalonnage (ou si la table n'a pas été lue).
   */
  private etalonnage(): string | undefined {
    const e = this.scene.realiste?.etalonnage;
    const contenu = e ? this.medias?.get(e.fichier)?.contenu : undefined;
    if (!e || contenu === undefined) return undefined;
    const source = Uint8Array.from(Buffer.from(contenu, 'base64'));
    if (source.byteLength < 12) return undefined;
    const vue = new DataView(source.buffer, source.byteOffset, source.byteLength);
    if (vue.getUint32(0, true) !== 0x54554c48 || vue.getUint32(4, true) !== 1) return undefined;
    const n = vue.getUint32(8, true);
    if (n < 2 || n > 128 || source.byteLength < 12 + n * n * n * 4) return undefined;
    const m = Math.max(n, 33);
    const lire = (r: number, g: number, b: number, c: number) => source[12 + ((b * n + g) * n + r) * 4 + c]! / 255;
    const sortie = new Uint8Array(12 + m * m * m * 4);
    sortie.set(source.subarray(0, 8), 0);
    new DataView(sortie.buffer).setUint32(8, m, true);
    for (let b = 0; b < m; b++) for (let g = 0; g < m; g++) for (let r = 0; r < m; r++) {
      const u = [(r + 0.5) / m, (g + 0.5) / m, (b + 0.5) / m];
      const x = u.map((v) => v * (n - 1));
      const i0 = x.map((v) => Math.min(n - 1, Math.floor(v)));
      const i1 = i0.map((v) => Math.min(n - 1, v + 1));
      const t = x.map((v, k) => v - i0[k]!);
      for (let c = 0; c < 3; c++) {
        let v = 0;
        for (let k = 0; k < 8; k++) {
          const ir = k & 1 ? i1[0]! : i0[0]!;
          const ig = k & 2 ? i1[1]! : i0[1]!;
          const ib = k & 4 ? i1[2]! : i0[2]!;
          const w = (k & 1 ? t[0]! : 1 - t[0]!) * (k & 2 ? t[1]! : 1 - t[1]!) * (k & 4 ? t[2]! : 1 - t[2]!);
          v += w * lire(ir, ig, ib, c);
        }
        const melange = u[c]! + (v - u[c]!) * e.force;
        sortie[12 + ((b * m + g) * m + r) * 4 + c] = Math.round(Math.min(1, Math.max(0, melange)) * 255);
      }
      sortie[12 + ((b * m + g) * m + r) * 4 + 3] = 255;
    }
    const chemin = `etalonnage/${nomDeLaCopie(e.fichier)}.hlut`;
    this.fichiers.set(chemin, contenuBinaire(Buffer.from(sortie).toString('base64')));
    return chemin;
  }

  /** Le modèle lointain d'un modèle (« modele lointain "sapin-loin.glb" apres 75 metres ») : son chemin et sa distance. */
  private lointain(f: FormeRI, champs: string[], ajouter: (nom: string, v: Valeur | undefined) => void): void {
    if (f.modeleLointain === undefined) return;
    const chemin = this.modele(f.modeleLointain);
    if (!chemin) return;
    champs.push(`"lointain": ${chemin}`);
    ajouter('apres', f.distanceLointain);
  }

  protected override formesDeLaForme(f: FormeRI): NoeudVue[] | undefined {
    return f.genre === 'zone' ? (f.corps ?? []) : undefined;
  }

  // ─── Les fichiers convertis à la compilation ──────────────────────────

  /** La copie d'un terrain converti (« terrains/colline.png.hterr »), recopiée depuis les médias lus par la commande. */
  private terrain(fichier: string): string {
    this.modules.add('terrain');
    const vers = `terrains/${nomDeLaCopie(fichier)}.hterr`;
    if (this.medias?.get(fichier)?.genre === 'terrain') this.copiesMedias.set(vers, fichier);
    else this.refuser(`le terrain « ${fichier} », qui n’a pas été converti à la compilation (humalis compile lit l’image d’altitudes à côté du jeu)`);
    return vers;
  }

  /** La copie d'une carte navigable (« navigation/scene-chemins.hnav »). */
  private carte(nom: string): string {
    this.modules.add('chemins');
    const vers = `navigation/${nom}`;
    if (this.medias?.has(nom)) this.copiesMedias.set(vers, nom);
    else this.refuser(`la carte navigable « ${nom} », qui n’a pas été construite à la compilation (humalis compile la construit)`);
    return vers;
  }

  /** Le morceau converti à la compilation (le .hscene lu par la commande), ou undefined. */
  private contenuDuMorceau(conteneur: string): ContenuHscene | undefined {
    const info = this.medias?.get(conteneur);
    if (info?.genre !== 'morceau' || info.contenu === undefined) return undefined;
    try {
      return lireHscene(Uint8Array.from(Buffer.from(info.contenu, 'base64')), conteneur);
    } catch {
      return undefined;
    }
  }

  /** La scène Godot d'un morceau posé (decors/….tscn), écrite une fois ; undefined (et refusé) s'il n'a pas été lu. */
  private sceneDeMorceau(conteneur: string, source: string): string | undefined {
    const chemin = sceneDuMorceau(conteneur);
    if (this.scenes.has(chemin)) return chemin;
    const contenu = this.contenuDuMorceau(conteneur);
    if (!contenu) {
      this.refuser(`le morceau « ${source} », qui n’a pas été lu à la compilation (humalis compile le lit à côté du jeu)`);
      return undefined;
    }
    const ligne = this.ligne;
    const texte = texteSceneDuMorceau(conteneur, contenu, {
      matiere: (nom, couleur, sansOmbre) => {
        const mat = this.materiauFixe(nom);
        return mat === undefined ? undefined : lignesMatiereTscn(mat, couleur, sansOmbre);
      },
      reglagesTerrain: (nom) => this.reglagesTerrainFixes(nom),
      modele: (fichier) => this.modele(fichier)?.replace(/^"|"$/g, ''),
      terrain: (fichier) => `res://${this.terrain(fichier)}`,
      avertir: (message) => this.avertir(message, ligne),
      quaternion: quaternionDe,
      transformation: (t, q, e) => transformTscn(trs(t, q, e)),
      couleur: (c, defaut) => couleurTscn(couleurGodot(lineaire(c, defaut))),
    });
    this.scenes.set(chemin, texte);
    return chemin;
  }

  /** Les réglages d'un matériau de la page pour un terrain, quand ils sont tous écrits en toutes lettres (images comprises). */
  private reglagesTerrainFixes(nom: string | undefined): Record<string, unknown> | undefined {
    if (nom === undefined) return undefined;
    const m = this.scene.materiaux?.find((x) => x.nom === nom);
    if (!m) return undefined;
    const r: Record<string, unknown> = {};
    for (const [c, cle] of [['couleur', 'couleur'], ['metal', 'metal'], ['rugosite', 'rugosite'], ['repetition', 'repetition']] as const) {
      const v = m[c];
      if (v === undefined) continue;
      const k = constante(v);
      if (k === undefined) return undefined;
      r[cle] = k;
    }
    const image = (fichier: string | undefined) => (fichier !== undefined && estFichierLocal(fichier) ? `res://images/${nomDeLaCopie(fichier)}` : undefined);
    if (image(m.texture)) r.texture = image(m.texture);
    if (image(m.relief)) r.relief = image(m.relief);
    if (image(m.carteRugosite)) r.carte_rugosite = image(m.carteRugosite);
    return r;
  }

  // ─── Ce qui est écrit dans principale.tscn ────────────────────────────

  private ressource(id: string, texte: string): string {
    this.ressources.set(id, texte);
    return `SubResource("${id}")`;
  }

  /** Les champs d'une forme, tous écrits en toutes lettres ; undefined dès qu'un champ est calculé. */
  private constantes(f: FormeRI, champs: (keyof FormeRI)[]): Record<string, number | string> | undefined {
    const lus: Record<string, number | string> = {};
    for (const c of champs) {
      const v = f[c] as Valeur | undefined;
      if (v === undefined) continue;
      const k = constante(v);
      if (k === undefined) return undefined;
      lus[c] = k;
    }
    return lus;
  }

  /** Un matériau de la page dont tous les réglages sont écrits en toutes lettres et sans image : ses réglages. */
  private materiauFixe(nom: string | undefined): Record<string, number | string | boolean> | undefined | null {
    if (nom === undefined) return null;
    const m = this.scene.materiaux?.find((x) => x.nom === nom);
    if (!m) return null;
    if (m.texture !== undefined || m.relief !== undefined || m.carteRugosite !== undefined) return undefined;
    const lus: Record<string, number | string | boolean> = {};
    for (const c of ['couleur', 'metal', 'rugosite', 'repetition', 'lueur', 'couleurLueur', 'transparence'] as const) {
      const v = m[c];
      if (v === undefined) continue;
      const k = constante(v);
      if (k === undefined) return undefined;
      lus[c] = k;
    }
    if (m.decoupe) lus.decoupe = true;
    return lus;
  }

  /** La matière d'une forme écrite en toutes lettres, sur le nuanceur du moteur (comme _matiere de humalis_jeux3d.gd). */
  private matiereTscn(mat: Record<string, number | string | boolean> | null, couleur: unknown, sansOmbre: boolean): { id: string; transparente: boolean } {
    const { texte, transparente } = lignesMatiereTscn(mat, couleur, sansOmbre);
    const nuanceur = this.nuanceurTscn(transparente);
    const corps = `shader = ExtResource("${nuanceur}")\n${texte}`;
    const existant = [...this.ressources].find(([id, t]) => id.startsWith('ShaderMaterial_') && t === `[sub_resource type="ShaderMaterial" id="${id}"]\n${corps}`);
    if (existant) return { id: existant[0], transparente };
    const id = `ShaderMaterial_${mat ? 'materiau' : 'couleur'}${[...this.ressources.keys()].filter((k) => k.startsWith('ShaderMaterial_') && !k.endsWith('_degrade') && !k.endsWith('_ciel')).length + 1}`;
    this.ressources.set(id, `[sub_resource type="ShaderMaterial" id="${id}"]\n${corps}`);
    return { id, transparente };
  }

  /** La ressource externe d'un nuanceur de l'éclairage dans principale.tscn (opaque ou mêlé). */
  private nuanceurTscn(melange: boolean): string {
    const id = melange ? '5_melange' : '4_eclairage';
    this.externes.set(id, `[ext_resource type="Shader" path="${melange ? NUANCEURS_ECLAIRAGE.melange : NUANCEURS_ECLAIRAGE.opaque}" id="${id}"]`);
    return id;
  }

  private maillageTscn(genre: string): string {
    if (genre === 'cube') return this.ressource('BoxMesh_cube', '[sub_resource type="BoxMesh" id="BoxMesh_cube"]');
    if (genre === 'sphere') return this.ressource('SphereMesh_sphere', '[sub_resource type="SphereMesh" id="SphereMesh_sphere"]\nradius = 1.0\nheight = 2.0');
    return this.ressource('PlaneMesh_plan', '[sub_resource type="PlaneMesh" id="PlaneMesh_plan"]\nsize = Vector2(1, 1)');
  }

  protected override formeFixe(f: FormeRI, cle: string): string | undefined {
    const nombre = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const meta = (genre: string) => [`metadata/forme = "${genre}"`, `metadata/cle = "${cle}"`];
    switch (f.genre) {
      case 'cube':
      case 'sphere':
      case 'plan': {
        if (f.physique === 'mobile') return undefined;
        const k = this.constantes(f, ['x', 'y', 'z', 'largeur', 'hauteur', 'profondeur', 'rayon', 'echelle', 'couleur']);
        const r = f.rotation3 ? f.rotation3.map((v) => constante(v)) : [0, 0, 0];
        if (!k || r.some((v) => typeof v !== 'number')) return undefined;
        const mat = this.materiauFixe(f.materiau);
        if (mat === undefined) return undefined;
        const e = nombre(k.echelle, 1);
        const taille = f.genre === 'sphere' ? [nombre(k.rayon, 1), nombre(k.rayon, 1), nombre(k.rayon, 1)] : [nombre(k.largeur, 1), f.genre === 'plan' ? 1 : nombre(k.hauteur, 1), nombre(k.profondeur, 1)];
        const t = trs([nombre(k.x, 0), nombre(k.y, 0), nombre(k.z, 0)], quaternionDe(nombre(r[0], 0), nombre(r[1], 0), nombre(r[2], 0)), taille.map((v) => v * e));
        const matiere = this.matiereTscn(mat, k.couleur, Boolean(f.sansOmbre));
        const nom = { cube: 'Cube', sphere: 'Sphere', plan: 'Plan' }[f.genre];
        return [
          `[node name="${nom}_${cle}" type="MeshInstance3D" parent="Formes"]`,
          `transform = ${transformTscn(t)}`,
          ...(f.sansOmbre || matiere.transparente ? ['cast_shadow = 0'] : []),
          `material_override = SubResource("${matiere.id}")`,
          `mesh = ${this.maillageTscn(f.genre)}`,
          ...meta(f.genre),
        ].join('\n');
      }
      case 'lumiere': {
        const k = this.constantes(f, ['x', 'y', 'z', 'couleur', 'intensite', 'portee']);
        if (!k) return undefined;
        return [
          `[node name="Lumiere_${cle}" type="OmniLight3D" parent="Formes"]`,
          `transform = ${transformTscn([[1, 0, 0], [0, 1, 0], [0, 0, 1], [nombre(k.x, 0), nombre(k.y, 0), nombre(k.z, 0)]])}`,
          `light_color = ${couleurTscn(couleurGodot(lineaire(k.couleur, [1, 1, 1])))}`,
          `light_energy = ${n32(Math.max(0, nombre(k.intensite, 10)) / Math.PI)}`,
          `omni_range = ${n32(Math.max(0.01, nombre(k.portee, 10)))}`,
          'omni_attenuation = 2.0',
          ...meta('lumiere'),
        ].join('\n');
      }
      case 'projecteur': {
        const k = this.constantes(f, ['x', 'y', 'z', 'angle', 'couleur', 'intensite', 'portee']);
        const c = f.cible?.map((v) => constante(v));
        if (!k || !c || c.some((v) => typeof v !== 'number')) return undefined;
        const pos = [nombre(k.x, 0), nombre(k.y, 0), nombre(k.z, 0)];
        const [ax, ay, az] = axesVue(pos, c.map((v) => nombre(v, 0)));
        const angle = Math.max(5, Math.min(170, nombre(k.angle, 45)));
        return [
          `[node name="Projecteur_${cle}" type="SpotLight3D" parent="Formes"]`,
          `transform = ${transformTscn([ax!, ay!, az!, pos])}`,
          `light_color = ${couleurTscn(couleurGodot(lineaire(k.couleur, [1, 1, 1])))}`,
          `light_energy = ${n32(Math.max(0, nombre(k.intensite, 10)) / Math.PI)}`,
          `spot_range = ${n32(Math.max(0.01, nombre(k.portee, 15)))}`,
          `spot_angle = ${n32(angle * 0.5)}`,
          'spot_attenuation = 2.0',
          'spot_angle_attenuation = 1.0',
          ...(f.ombres ? ['shadow_enabled = true'] : []),
          ...meta('projecteur'),
        ].join('\n');
      }
      case 'panneau': {
        const k = this.constantes(f, ['x', 'y', 'z', 'largeur', 'hauteur', 'couleur', 'intensite', 'portee']);
        const c = f.cible?.map((v) => constante(v));
        if (!k || !c || c.some((v) => typeof v !== 'number')) return undefined;
        const pos = [nombre(k.x, 0), nombre(k.y, 0), nombre(k.z, 0)];
        const [ax, ay, az] = axesVue(pos, c.map((v) => nombre(v, 0)));
        const tailleDouce = Math.max(0.05, Math.min(nombre(k.largeur, 2), nombre(k.hauteur, 1)) * 0.5);
        return [
          `[node name="Panneau_${cle}" type="SpotLight3D" parent="Formes"]`,
          `transform = ${transformTscn([ax!, ay!, az!, pos])}`,
          `light_color = ${couleurTscn(couleurGodot(lineaire(k.couleur, [1, 1, 1])))}`,
          `light_energy = ${n32(Math.max(0, nombre(k.intensite, 8)) / Math.PI)}`,
          `spot_range = ${n32(Math.max(0.01, nombre(k.portee, 15)))}`,
          'spot_angle = 80.0',
          'spot_attenuation = 2.0',
          'spot_angle_attenuation = 0.5',
          `light_size = ${n32(tailleDouce)}`,
          ...(f.ombres ? ['shadow_enabled = true'] : []),
          ...meta('panneau'),
        ].join('\n');
      }
      case 'vue': {
        if (this.tourne || this.aDesSequences) return undefined;
        const k = this.constantes(f, ['x', 'y', 'z', 'champ', 'focale']);
        const c = f.cible?.map((v) => constante(v)) ?? [0, 0, 0];
        if (!k || c.some((v) => typeof v !== 'number')) return undefined;
        const oeil = [nombre(k.x, 0), nombre(k.y, 2), nombre(k.z, 8)];
        const [ax, ay, az] = axesVue(oeil, c.map((v) => nombre(v, 0)));
        const champFixe = f.focale ? focaleEnChamp(nombre(k.focale, 50)) : f.champ ? Math.max(10, Math.min(170, nombre(k.champ, 60))) : 60;
        return [
          '[node name="Camera" type="Camera3D" parent="."]',
          `transform = ${transformTscn([ax!, ay!, az!, oeil])}`,
          'current = true',
          `fov = ${n32(champFixe)}`,
          'near = 0.1',
          'far = 1000.0',
          'metadata/forme = "vue"',
          'metadata/fixe = true',
        ].join('\n');
      }
      case 'terrain': {
        // Un terrain dont la place et la taille sont écrites en toutes lettres : il se construit aussi dans l'éditeur.
        const k = this.constantes(f, ['x', 'y', 'z', 'largeur', 'profondeur', 'hauteur']);
        if (!k || f.fichier === undefined || this.medias?.get(f.fichier)?.genre !== 'terrain') return undefined;
        const chemin = `res://${this.terrain(f.fichier)}`;
        this.externes.set('2_terrain', '[ext_resource type="Script" path="res://humalis_terrain.gd" id="2_terrain"]');
        const reglages: Record<string, unknown> = {};
        const mat = this.reglagesTerrainFixes(f.materiau);
        if (mat) reglages.materiau = mat;
        else if (typeof constante(f.couleur) === 'string') reglages.couleur = constante(f.couleur);
        const pente = this.reglagesTerrainFixes(f.materiauPente);
        if (pente) reglages.pente = pente;
        if (f.sansOmbre) reglages.sans_ombre = true;
        return [
          `[node name="Terrain_${cle}" type="MeshInstance3D" parent="Formes"]`,
          'script = ExtResource("2_terrain")',
          `fichier = ${valeurTscn(chemin)}`,
          `origine = Vector3(${[nombre(k.x, 0), nombre(k.y, 0), nombre(k.z, 0)].map(n32).join(', ')})`,
          `largeur = ${nombreExact(Math.max(0.1, nombre(k.largeur, 100)))}`,
          `profondeur = ${nombreExact(Math.max(0.1, nombre(k.profondeur, 100)))}`,
          `hauteur = ${nombreExact(Math.max(0.01, nombre(k.hauteur, 20)))}`,
          `reglages = ${valeurTscn(reglages)}`,
          ...meta('terrain'),
        ].join('\n');
      }
      case 'soleil': {
        const k = this.constantes(f, ['intensite', 'couleur', 'porteeOmbres']);
        const d = f.direction?.map((v) => constante(v)) ?? [0, -1, 0];
        if (!k || d.some((v) => typeof v !== 'number')) return undefined;
        return this.soleilTscn([nombre(d[0], 0), nombre(d[1], -1), nombre(d[2], 0)], Math.max(0, nombre(k.intensite, 3)), lineaire(k.couleur, [1, 1, 1]), f.ombres ? Math.max(5, nombre(k.porteeOmbres, 60)) : undefined);
      }
      case 'natif': {
        // Une scène Godot jointe, posée à une place écrite en toutes lettres : instanciée dans principale.tscn, on la voit
        // et on la déplace dans l'éditeur ; ses réglages sont donnés par le moteur au premier pas.
        const nom = f.natif?.nom ?? '';
        const dessin = this.application.dessins3d?.find((d) => d.nom === nom);
        if (!dessin?.godot || !/\.tscn$/i.test(dessin.godot)) return undefined;
        const k = this.constantes(f, ['x', 'y', 'z']);
        if (!k || (f.natif?.reglages ?? []).some((r) => constante(r.valeur) === undefined)) return undefined;
        const id = `3_natif_${nom}`;
        this.externes.set(id, `[ext_resource type="PackedScene" path=${valeurTscn(`res://${placeDuFichierJoint(dessin.godot)}`)} id=${valeurTscn(id)}]`);
        return [
          `[node name="${nom}_${cle}" parent="Formes" instance=ExtResource("${id}")]`,
          `transform = ${transformTscn([[1, 0, 0], [0, 1, 0], [0, 0, 1], [nombre(k.x, 0), nombre(k.y, 0), nombre(k.z, 0)]])}`,
          ...meta('natif'),
        ].join('\n');
      }
      default:
        return undefined;
    }
  }

  private soleilTscn(direction: number[], force: number, couleur: number[], ombres: number | undefined): string {
    const [ax, ay, az] = axesLumiere(direction);
    return [
      '[node name="Soleil" type="DirectionalLight3D" parent="."]',
      `transform = ${transformTscn([ax!, ay!, az!, [0, 0, 0]])}`,
      `light_color = ${couleurTscn(couleurGodot(couleur))}`,
      `light_energy = ${n32(force / Math.PI)}`,
      ...(ombres !== undefined ? ['shadow_enabled = true', `directional_shadow_max_distance = ${n32(ombres)}`, ...OMBRES_TSCN] : []),
      'metadata/forme = "soleil"',
      'metadata/fixe = true',
    ].join('\n');
  }

  /**
   * La caméra fixe garde ses valeurs dans `_formes` : le rayon du doigt part d'elle. Une forme solide de la physique
   * (le sol, un mur) aussi : son corps est fait de sa taille et de sa place.
   */
  protected override descripteurFixe(f: FormeRI, cle: string, p: Portee): string {
    // La lumière d'une lampe ou du soleil écrits dans principale.tscn : le nuanceur de l'éclairage la lit.
    if (f.genre === 'vue' || f.physique || f.genre === 'terrain' || f.genre === 'lumiere' || f.genre === 'projecteur' || f.genre === 'panneau' || f.genre === 'soleil') return this.descripteur(f, chaineGd(cle), p)!.replace(/}$/, ', "fixe": true}');
    // Une scène jointe écrite dans principale.tscn : le moteur lui donne ses réglages.
    if (f.genre === 'natif') return `{"cle": ${chaineGd(cle)}, "forme": "natif", "reglages": ${this.reglagesNatif(f, p)}, "fixe": true}`;
    return super.descripteurFixe(f, cle, p);
  }

  // ─── Le script racine ─────────────────────────────────────────────────

  protected override reglagesDuMoteur(): string[] {
    const r: string[] = [];
    // Le rendu réaliste, la lumière indirecte (ou des lieux de reflets), le vent, l'étalonnage.
    if (this.scene.realiste) r.push('\t_jeu.realiste = true');
    if (this.gi) r.push('\t_jeu.indirecte = true');
    if (this.scene.indirecte) r.push('\t_jeu.sdfgi = true');
    if (this.scene.vent) r.push(`\t_jeu.vent = {"x": ${nombreGd(this.scene.vent.x)}, "z": ${nombreGd(this.scene.vent.z)}, "force": ${nombreGd(this.scene.vent.force)}}`);
    const table = this.etalonnage();
    if (table) r.push(`\t_jeu.etalonnage = ${chaineGd(`res://${table}`)}`);
    if (this.scene.ciel) r.push('\t_jeu.ciel_degrade = true');
    const fond = this.scene.fond ? constante(this.scene.fond) : undefined;
    if (typeof fond === 'string') r.push(`\t_jeu.fond(${chaineGd(fond)})`);
    if (this.souris) r.push('\t# La page lit la souris : un clic dans la scène la prend (Échap la rend).', '\t_jeu.capturer = true');
    if (this.scene.physique) {
      // La physique (Jolt) : sa gravité, relue à chaque pas.
      const gravite = this.scene.gravite ? this.valeur(this.scene.gravite, this.portee()) : '9.81';
      r.push(`\t_jeu.allumer_physique(func(): return ${gravite})`);
    }
    if (this.ecran.sequences?.length) {
      this.modules.add('sequence');
      const aJouer = /"type":"jouerSequence"/.test(JSON.stringify(this.ecran.gestionnaires));
      const tableau = sequencesGd(this.ecran.sequences, (v) => this.valeur(v, this.portee()));
      r.push(`\t_jeu.configurer_sequences(load("res://humalis_sequence.gd").new(${tableau}, ${!aJouer ? 'true' : 'false'}))`);
    }
    return r;
  }

  /**
   * Le monde de Godot avance entre deux images ; le moteur de Humalis, en tête de « a chaque image ». La première
   * image attend donc le premier pas de la physique : la n-ième image voit n pas, comme dans le moteur de Humalis.
   */
  protected override debutDuPas(): string[] {
    return this.scene.physique ? ['\tif _jeu.attendre_premier_pas():', '\t\treturn'] : [];
  }

  protected override avantLeDessin(): string[] {
    return this.scene.materiaux?.length ? ['\t_jeu.materiaux = _materiaux()', '\tif H.e:', '\t\t_jeu.dire_erreur()'] : [];
  }

  protected override fonctionsEnPlus(): string[] {
    const materiaux = this.scene.materiaux ?? [];
    if (!materiaux.length) return [];
    const p = this.portee();
    this.ligne = this.scene.ligne;
    const l = ['## Les matériaux de la page, relus après chaque événement (nom → réglages).', 'func _materiaux() -> Dictionary:', '\tvar m := {}'];
    for (const m of materiaux) l.push(`\tm[${chaineGd(m.nom)}] = ${this.reglages(m, p)}`);
    l.push('\treturn m');
    return [l.join('\n')];
  }

  private reglages(m: MateriauRI, p: Portee): string {
    const champs: string[] = [];
    const ajouter = (nom: string, v: Valeur | undefined) => {
      if (v) champs.push(`${chaineGd(nom)}: ${this.valeur(v, p)}`);
    };
    const image = (nom: string, fichier: string | undefined) => {
      if (fichier === undefined) return;
      const chemin = this.texture(fichier);
      if (chemin) champs.push(`${chaineGd(nom)}: ${chemin}`);
    };
    ajouter('couleur', m.couleur);
    ajouter('metal', m.metal);
    ajouter('rugosite', m.rugosite);
    image('texture', m.texture);
    image('relief', m.relief);
    image('carte_rugosite', m.carteRugosite);
    ajouter('repetition', m.repetition);
    ajouter('lueur', m.lueur);
    ajouter('couleur_lueur', m.couleurLueur);
    ajouter('transparence', m.transparence);
    if (m.decoupe) champs.push('"decoupe": true');
    const r4 = [m.vernis && 'vernis', m.refraction && 'refraction', m.velours && 'velours', m.translucidite && 'translucidite'].filter(Boolean);
    if (r4.length) {
      const noms = r4.map((r) => `« ${r} »`);
      const liste = noms.length > 1 ? `${noms.slice(0, -1).join(', ')} et ${noms.at(-1)}` : noms[0]!;
      this.avertir(`le matériau « ${m.nom} » : ${liste} ${noms.length > 1 ? 'ne sont pas encore traduits' : 'n’est pas encore traduit'} pour Godot (le matériau est dessiné sans ${noms.length > 1 ? 'eux' : 'lui'}).`, this.scene.ligne);
    }
    return `{${champs.join(', ')}}`;
  }

  // ─── L'environnement, le soleil par défaut ────────────────────────────

  /**
   * Le soleil par défaut et l'environnement (fond, lumière ambiante, brouillard), écrits dans principale.tscn quand
   * tout ce qui les règle est écrit en toutes lettres au premier niveau de la scène.
   */
  noeudsDeLaScene(): string[] {
    const noeuds: string[] = [];
    const tout: FormeRI[] = [];
    const premiers = new Set<FormeRI>();
    const parcourir = (liste: NoeudVue[], premier: boolean) => {
      for (const n of liste) {
        if (n.type === 'forme') {
          tout.push(n as FormeRI);
          if (premier) premiers.add(n as FormeRI);
        } else if (n.type === 'condition') {
          parcourir(n.alors, false);
          parcourir(n.sinon, false);
        } else if (n.type === 'repetition') parcourir(n.corps, false);
      }
    };
    parcourir(this.scene.corps, true);
    const de = (genre: string) => tout.filter((f) => f.genre === genre);
    // Le soleil par défaut : sans soleil ni ciel physique ; sa force dépend des lumières (aucune : 3, sinon 0).
    if (!de('soleil').length && !de('ciel').length && de('lumiere').every((f) => premiers.has(f))) {
      noeuds.push(this.soleilTscn([1, -1, -0.5], de('lumiere').length ? 0 : 3, [1, 1, 1], undefined));
    }
    noeuds.push(this.environnementTscn(tout, premiers));
    // La carte navigable de la scène, éteinte, pour la voir dans l'éditeur (les chemins restent ceux de Humalis).
    const carte = tout.find((f) => f.genre === 'navigation')?.carteNavigation;
    const octets = carte === undefined ? undefined : this.medias?.get(carte)?.contenu;
    const region = octets === undefined ? undefined : navigationTscn(Uint8Array.from(Buffer.from(octets, 'base64')), carte!);
    if (region) {
      this.ressources.set('NavigationMesh_scene', region.ressource);
      noeuds.push(region.noeud);
    }
    // Les décors et les morceaux, montrés dans l'éditeur (le jeu les charge lui-même).
    if (this.scenes.size) {
      this.modules.add('apercu');
      this.externes.set('3_apercu', '[ext_resource type="Script" path="res://humalis_apercu.gd" id="3_apercu"]');
      noeuds.push(['[node name="ApercuDecors" type="Node3D" parent="."]', 'script = ExtResource("3_apercu")', `scenes = PackedStringArray(${[...this.scenes.keys()].map((c) => valeurTscn(`res://${c}`)).join(', ')})`].join('\n'));
    }
    return noeuds;
  }

  /**
   * La table d'étalonnage (ressources Gradient et GradientTexture1D de principale.tscn) : l'éditeur montre la scène dans
   * les tons du moteur de Humalis. Rend les lignes de l'environnement qui la posent.
   */
  private etalonnageTscn(): string[] {
    const { places, valeurs } = tableEtalonnage();
    this.ressources.set('Gradient_etalonnage', [
      '[sub_resource type="Gradient" id="Gradient_etalonnage"]',
      `offsets = PackedFloat32Array(${places.map(n32).join(', ')})`,
      `colors = PackedColorArray(${valeurs.map((v) => `${n32(v)}, ${n32(v)}, ${n32(v)}, 1`).join(', ')})`,
    ].join('\n'));
    this.ressources.set('GradientTexture1D_etalonnage', '[sub_resource type="GradientTexture1D" id="GradientTexture1D_etalonnage"]\ngradient = SubResource("Gradient_etalonnage")');
    return ['adjustment_enabled = true', 'adjustment_color_correction = SubResource("GradientTexture1D_etalonnage")'];
  }

  /**
   * L'environnement de la scène, toujours écrit dans principale.tscn avec la tonalité et la table d'étalonnage. Quand
   * tout ce qui le règle est écrit en toutes lettres au premier niveau, il est complet et le jeu le laisse (« fixe ») ;
   * sinon (un ciel, une valeur calculée), le jeu le règle à chaque image.
   */
  private environnementTscn(tout: FormeRI[], premiers: Set<FormeRI>): string {
    const realiste = this.scene.realiste;
    // Sans rendu réaliste : la compression de Reinhard et la table qui donne le gamma du moteur. Avec : la chaîne d'image
    // de Godot (AgX, exposition, halo, ombre de contact), que la scène règle ici (des nombres écrits).
    const fin = realiste ? this.realisteTscn() : ['tonemap_mode = 1', 'tonemap_white = 100.0', ...this.etalonnageTscn()];
    if (this.gi && this.scene.indirecte) fin.push('sdfgi_enabled = true', 'sdfgi_use_occlusion = true');
    const attributs = realiste ? ['camera_attributes = SubResource("CameraAttributesPractical_scene")'] : [];
    const ecrire = (lignes: string[], fixe: boolean) => {
      this.ressources.set('Environment_scene', [...lignes, ...fin].join('\n'));
      return ['[node name="Environnement" type="WorldEnvironment" parent="."]', 'environment = SubResource("Environment_scene")', ...attributs, ...(fixe ? ['metadata/fixe = true'] : [])].join('\n');
    };
    const calcule = () => ecrire(['[sub_resource type="Environment" id="Environment_scene"]'], false);
    const ciels = tout.filter((f) => f.genre === 'ciel');
    if (ciels.length) {
      // Un ciel physique à une heure écrite en toutes lettres : il est aussi dans principale.tscn (le nuanceur du ciel,
      // la lumière ambiante de cette heure), pour que l'éditeur montre la scène éclairée ; le jeu le règle ensuite.
      const k = premiers.has(ciels[0]!) && ciels[0]!.fichier === undefined ? this.constantes(ciels[0]!, ['heure', 'nuages']) : undefined;
      if (!k || typeof k.heure !== 'number' || tout.some((f) => f.genre === 'ambiante')) return calcule();
      const p = cielPhysique(k.heure);
      this.externes.set('6_ciel', '[ext_resource type="Shader" path="res://humalis_ciel.gdshader" id="6_ciel"]');
      this.ressources.set('ShaderMaterial_ciel', ['[sub_resource type="ShaderMaterial" id="ShaderMaterial_ciel"]', 'shader = ExtResource("6_ciel")', `shader_parameter/soleil_ciel = ${vecteurN(p.versSoleil)}`, `shader_parameter/nuages_ciel = ${n32(Math.max(0, Math.min(1, typeof k.nuages === 'number' ? k.nuages : 0)))}`].join('\n'));
      this.ressources.set('Sky_ciel', '[sub_resource type="Sky" id="Sky_ciel"]\nsky_material = SubResource("ShaderMaterial_ciel")\nradiance_size = 1');
      return ecrire(['[sub_resource type="Environment" id="Environment_scene"]', 'background_mode = 2', 'sky = SubResource("Sky_ciel")', 'ambient_light_source = 2', `ambient_light_color = ${couleurTscn(couleurGodot(p.ambiante))}`, `reflected_light_source = ${this.gi ? 2 : 1}`], false);
    }
    const ambiantes = tout.filter((f) => f.genre === 'ambiante');
    const brouillards = tout.filter((f) => f.genre === 'brouillard');
    if (![...ambiantes, ...brouillards].every((f) => premiers.has(f))) return calcule();
    const ambiante = ambiantes[0] ? this.constantes(ambiantes[0], ['couleur', 'intensite']) : {};
    const brouillard = brouillards[0] ? this.constantes(brouillards[0], ['couleur', 'debut', 'fin']) : {};
    const fond = this.scene.fond ? constante(this.scene.fond) : undefined;
    if (!ambiante || !brouillard || (this.scene.fond && typeof fond !== 'string')) return calcule();
    if (typeof fond === 'string' && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(fond)) return calcule();
    const nombre = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const lignes = ['[sub_resource type="Environment" id="Environment_scene"]'];
    if (this.scene.ciel) {
      this.ressources.set('Shader_degrade', `[sub_resource type="Shader" id="Shader_degrade"]\ncode = ${chaineGd(DEGRADE_GDSHADER)}`);
      this.ressources.set('ShaderMaterial_degrade', '[sub_resource type="ShaderMaterial" id="ShaderMaterial_degrade"]\nshader = SubResource("Shader_degrade")');
      this.ressources.set('Sky_degrade', '[sub_resource type="Sky" id="Sky_degrade"]\nsky_material = SubResource("ShaderMaterial_degrade")');
      lignes.push('background_mode = 2', 'sky = SubResource("Sky_degrade")');
    } else if (typeof fond === 'string') {
      // Le fond, en lumière linéaire avec le rendu réaliste (comme le moteur) ; sinon dé-comprimé (voir avant_tonalite).
      const lin = lineaire(fond, [0, 0, 0]);
      lignes.push('background_mode = 1', `background_color = ${couleurTscn(couleurGodot(realiste ? lin : avantTonalite(lin)))}`);
    }
    let linAmbiante = [0.15, 0.15, 0.15];
    if (ambiantes[0]) {
      const i = Math.max(0, Math.min(1, nombre(ambiante.intensite, 0.2)));
      linAmbiante = lineaire(ambiante.couleur, [1, 1, 1]).map((v) => v * i);
    }
    // Le brouillard n'est pas celui de Godot : le moteur le mêle après la compression (humalis_brouillard.gdshader).
    lignes.push('ambient_light_source = 2', `ambient_light_color = ${couleurTscn(couleurGodot(linAmbiante))}`, `reflected_light_source = ${this.gi ? 2 : 1}`);
    return ecrire(lignes, true);
  }

  /**
   * Le rendu réaliste dans l'environnement de Godot : AgX ; le halo (glow mêlé, de la force du moteur : 0,4 × 15 % sans
   * réglage) ; l'ombre de contact (SSAO de 0,5 m, qui touche aussi la lumière directe, comme dans le moteur) ;
   * l'exposition (fixe, ou automatique) dans les attributs de la caméra ; les reflets à l'écran avec des lieux de reflets.
   */
  private realisteTscn(): string[] {
    const r = this.scene.realiste!;
    const halo = r.sansHalo ? 0 : (r.halo ?? HALO_DEFAUT) * HALO_PART;
    const lignes = ['tonemap_mode = 4'];
    if (halo > 0) lignes.push('glow_enabled = true', 'glow_normalized = true', 'glow_blend_mode = 4', `glow_mix = ${n32(halo)}`, 'glow_hdr_threshold = 0.0', 'glow_bloom = 0.0', 'glow_levels/1 = 1.0', 'glow_levels/2 = 1.0', 'glow_levels/3 = 1.0', 'glow_levels/4 = 1.0', 'glow_levels/5 = 1.0', 'glow_levels/6 = 0.0', 'glow_levels/7 = 0.0');
    if (!r.sansContact) lignes.push('ssao_enabled = true', `ssao_radius = ${n32(RAYON_CONTACT)}`, 'ssao_intensity = 2.0', `ssao_light_affect = ${n32(FORCE_CONTACT)}`, `ssao_ao_channel_affect = ${n32(FORCE_CONTACT)}`);
    if (/"genre":"reflets"/.test(JSON.stringify(this.scene.corps))) lignes.push('ssr_enabled = true');
    const attributs = ['[sub_resource type="CameraAttributesPractical" id="CameraAttributesPractical_scene"]'];
    if (r.exposition !== undefined) attributs.push(`exposure_multiplier = ${n32(r.exposition)}`);
    // L'exposition automatique de Godot n'a pas la zone neutre du moteur (une scène ordinaire garde son exposition) : sa
    // clé (0,23) est réglée pour donner les tons du moteur sur l'atelier du cinéma.
    else attributs.push('auto_exposure_enabled = true', 'auto_exposure_speed = 1.2', 'auto_exposure_scale = 0.23');
    this.ressources.set('CameraAttributesPractical_scene', attributs.join('\n'));
    return lignes;
  }

  /** Les valeurs de départ des variables globales des nuanceurs : celles de ce qui est écrit en toutes lettres. */
  private globales(): GlobalesShader {
    const g = globalesParDefaut();
    const premiers = this.scene.corps.filter((n): n is FormeRI => n.type === 'forme');
    const nombre = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const lampes = premiers.filter((f) => f.genre === 'lumiere').slice(0, 8).map((f) => this.constantes(f, ['x', 'y', 'z', 'couleur', 'intensite', 'portee']));
    if (lampes.every((l) => l)) {
      g.lampes = lampes.map((l) => ({ place: [nombre(l!.x, 0), nombre(l!.y, 0), nombre(l!.z, 0), Math.max(0.01, nombre(l!.portee, 10))], couleur: lineaire(l!.couleur, [1, 1, 1]).map((v) => v * Math.max(0, nombre(l!.intensite, 10))) }));
      g.humalis_lumieres = g.lampes.length;
    }
    let horizon = this.scene.ciel ? [Math.pow(0.81, 2.2), Math.pow(0.91, 2.2), 1] : [0.7, 0.78, 0.85];
    const ciel = premiers.find((f) => f.genre === 'ciel');
    const c = ciel ? this.constantes(ciel, ['heure', 'nuages']) : undefined;
    if (ciel && c && c.heure !== undefined && ciel.fichier === undefined) {
      const p = cielPhysique(nombre(c.heure, 12));
      g.humalis_mode_env = 1;
      g.humalis_soleil_ciel = p.versSoleil;
      g.humalis_nuages = Math.max(0, Math.min(1, nombre(c.nuages, 0)));
      horizon = p.horizonEcran;
    }
    const b = premiers.find((f) => f.genre === 'brouillard');
    const k = b ? this.constantes(b, ['couleur', 'debut', 'fin']) : undefined;
    if (k) {
      g.humalis_brouillard = [Math.max(0, nombre(k.debut, 40)), Math.max(0, nombre(k.fin, 220)), this.scene.realiste ? 1 : 0, 1];
      g.humalis_teinte = k.couleur !== undefined ? lineaire(k.couleur, horizon) : horizon;
    }
    if (this.scene.vent) g.humalis_vent = [this.scene.vent.x, this.scene.vent.z, this.scene.vent.force, 0];
    return g;
  }

  genererJeu3d(): Jeu3dGodot {
    const scene = this.scene;
    // Ce que la scène porte et qui vient plus tard : dit une fois, avec la ligne de la scène.
    const cartes = cartesGd(this.application);
    const jeu = this.genererJeu(cartes ? { cartes } : {});
    const [orphelines, ...reste] = jeu.noeuds.slice(this.noeuds.length);
    const noeuds = [...this.noeuds, orphelines!, ...this.noeudsDeLaScene(), ...reste];
    return {
      ...jeu,
      noeuds,
      ressources: [...(jeu.ressources ?? []), ...this.ressources.values()],
      externes: [...this.externes.values()],
      copies: [...this.copies].map(([fichier, vers]) => ({ fichier, vers })),
      copiesMedias: [...this.copiesMedias].map(([vers, media]) => ({ media, vers })),
      scenes: [...this.scenes].map(([chemin, texte]) => ({ chemin, texte })),
      modules: [...this.modules],
      fichiers: [...this.fichiers].map(([chemin, contenu]) => ({ chemin, contenu })),
      globales: this.globales(),
      gi: this.gi,
    };
  }
}

/** Le jeu 3D d'une scène : son script racine, ses nœuds et ressources de principale.tscn, et ce que la compilation doit dire. */
export function genererJeu3d(application: Application, ecran: Ecran, scene: SceneRI, source: string, medias?: Map<string, InfoMedia>): Jeu3dGodot {
  return new GenerateurJeu3d(application, source, ecran, scene, medias).genererJeu3d();
}
