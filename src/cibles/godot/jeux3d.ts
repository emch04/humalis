/**
 * Les jeux 3D pour Godot (cible Godot, étape G4) : le script racine `jeu.gd` d'une scène 3d, et ce que la scène écrit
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
import { chaineGd, type Portee } from './gdscript.js';
import { nombreExact, sceneDuMorceau, texteSceneDuMorceau, valeurTscn } from './decors.js';
import { navigationTscn } from './chemins.js';
import { camel } from '../web/noms.js';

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
  miseAuPoint: '« mise au point » n’est pas encore traduite pour Godot (le rendu réaliste, étape G7)',
  eau: '« eau » n’est pas encore traduite pour Godot (le rendu réaliste, étape G7)',
  reflets: '« reflets » n’est pas encore traduit pour Godot (le rendu réaliste, étape G7)',
  dessus: '« vue de dessus » n’est pas encore traduite pour Godot (l’interface par-dessus la scène, étape G8)',
};

/** Les valeurs de jeu qui ne se traduisent pas encore : refusées avec leur ligne (le jeu en dépend). */
const VALEURS_REFUSEES: Partial<Record<ValeurJeuRI['operation'], string>> = {
  mesures: '« mesures de la scene » (étape G8)',
};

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
  modules: ('terrain' | 'chemins' | 'son3d' | 'apercu')[];
}

/** Le texte d'un StandardMaterial3D écrit en toutes lettres (comme _matiere de humalis_jeux3d.gd). */
export function lignesMatiereTscn(mat: Record<string, number | string | boolean> | null, couleur: unknown, sansOmbre: boolean): { texte: string; transparente: boolean } {
  const nombre = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
  const lin = lineaire(mat ? mat.couleur : couleur, [0.8, 0.8, 0.8]);
  const lignes = ['cull_mode = 2'];
  let alpha = 1;
  let transparente = false;
  if (mat) {
    lignes.push(`metallic = ${n32(nombre(mat.metal, 0))}`, `roughness = ${n32(mat.rugosite !== undefined ? nombre(mat.rugosite, 0.5) : 0.5)}`);
    const repetition = mat.repetition !== undefined ? nombre(mat.repetition, 1) : 1;
    if (repetition !== 1) lignes.push(`uv1_scale = ${vecteur([repetition, repetition, 1])}`);
    if (mat.lueur !== undefined) {
      lignes.push('emission_enabled = true', `emission = ${couleurTscn(couleurGodot(mat.couleurLueur !== undefined ? lineaire(mat.couleurLueur, lin) : lin))}`, `emission_energy_multiplier = ${n32(Math.max(0, nombre(mat.lueur, 0)))}`);
    }
    if (mat.transparence !== undefined) {
      alpha = 1 - Math.max(0, Math.min(1, nombre(mat.transparence, 0)));
      transparente = true;
      lignes.push('transparency = 1');
    } else if (mat.decoupe) lignes.push('transparency = 2', 'alpha_scissor_threshold = 0.5');
  } else lignes.push('roughness = 0.5');
  lignes.push(`albedo_color = ${couleurTscn(couleurGodot(lin, alpha))}`);
  if (sansOmbre) lignes.push('disable_receive_shadows = true');
  return { texte: lignes.join('\n'), transparente };
}

export class GenerateurJeu3d extends GenerateurJeu2d {
  protected override etape = 'étape G6 : la 3d, sa physique, le son 3d, les terrains, la navigation, les décors et les zones ; le rendu réaliste (G7), l’interface par-dessus la scène et le multijoueur (G8) viennent ensuite';
  private readonly ressources = new Map<string, string>();
  private readonly externes = new Map<string, string>();
  readonly copies = new Map<string, string>();
  /** Les fichiers convertis à la compilation, recopiés : leur place dans le projet → leur nom parmi les médias. */
  readonly copiesMedias = new Map<string, string>();
  /** Les scènes des décors et des morceaux : leur chemin → leur texte. */
  readonly scenes = new Map<string, string>();
  readonly modules = new Set<'terrain' | 'chemins' | 'son3d' | 'apercu'>();
  /** La caméra tourne (« tourner la camera ») : elle n'est pas écrite dans principale.tscn. */
  private readonly tourne: boolean;
  private readonly souris: boolean;

  constructor(application: Application, source: string, ecran: Ecran, scene: SceneRI, private readonly medias?: Map<string, InfoMedia>) {
    super(application, source, ecran, scene);
    const texte = JSON.stringify(ecran.gestionnaires);
    this.tourne = /"operation":"tourner"/.test(texte);
    this.souris = /"operation":"souris"/.test(texte);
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

  protected override actionJeu(a: Extract<Action, { type: 'son' | 'physique' }>, p: Portee, l: string[], r: string): void {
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
      // Un son court placé à la fiche, entendu depuis la caméra (niveau 5G).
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
        break;
      case 'poursuite':
        ajouter('suit', f.suivi);
        ajouter('distance', f.distance);
        ajouter('champ', f.champ);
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
        if (f.melangeAnimation) this.avertir('le mélange de deux animations n’est pas encore traduit pour Godot : le modèle est montré au repos.');
        if (f.modeleLointain !== undefined) this.avertir('le modèle lointain n’est pas encore traduit pour Godot : le modèle proche est montré à toute distance.');
        if (f.feuillage) this.avertir('le feuillage qui plie au vent vient avec le rendu réaliste (étape G7) : dans Godot, il ne bouge pas.');
        break;
      }
      case 'modeles': {
        const chemin = this.modele(f.fichier);
        if (!chemin) return undefined;
        champs.push(`"modele": ${chemin}`);
        ajouter('selon', f.sourceInstances);
        drapeau('sans_ombre', f.sansOmbre);
        if (f.portee) this.avertir('la portée des modèles placés en nombre n’est pas encore traduite pour Godot : ils sont tous dessinés.');
        if (f.modeleLointain !== undefined) this.avertir('le modèle lointain n’est pas encore traduit pour Godot : le modèle proche est montré à toute distance.');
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
      case 'ambiante':
        ajouter('couleur', f.couleur);
        ajouter('intensite', f.intensite);
        break;
      case 'ciel':
        ajouter('heure', f.heure);
        if (f.nuages) this.avertir('les nuages du ciel viennent avec le rendu réaliste (étape G7) : dans Godot, le ciel est sans nuages.');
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
        if (f.rayons) this.avertir('les rayons du soleil dans le brouillard viennent avec le rendu réaliste (étape G7).');
        break;
      case 'natif':
        this.avertir(`le dessin écrit à la main « ${f.natif?.nom ?? ''} » n’a pas encore de version pour Godot (la phrase « sur godot "…" » est à valider) : le projet s’ouvre sans lui.`);
        return undefined;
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
      default:
        this.refuser(`la forme « ${f.genre} » dans une scène 3d`);
        return undefined;
    }
    return `{${champs.join(', ')}}`;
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

  /** Le StandardMaterial3D d'une forme écrite en toutes lettres (comme _matiere de humalis_jeux3d.gd). */
  private matiereTscn(mat: Record<string, number | string | boolean> | null, couleur: unknown, sansOmbre: boolean): { id: string; transparente: boolean } {
    const { texte, transparente } = lignesMatiereTscn(mat, couleur, sansOmbre);
    const existant = [...this.ressources].find(([id, t]) => id.startsWith('StandardMaterial3D_') && t === `[sub_resource type="StandardMaterial3D" id="${id}"]\n${texte}`);
    if (existant) return { id: existant[0], transparente };
    const id = `StandardMaterial3D_${mat ? 'materiau' : 'couleur'}${[...this.ressources.keys()].filter((k) => k.startsWith('StandardMaterial3D_')).length + 1}`;
    this.ressources.set(id, `[sub_resource type="StandardMaterial3D" id="${id}"]\n${texte}`);
    return { id, transparente };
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
      case 'vue': {
        if (this.tourne) return undefined;
        const k = this.constantes(f, ['x', 'y', 'z', 'champ']);
        const c = f.cible?.map((v) => constante(v)) ?? [0, 0, 0];
        if (!k || c.some((v) => typeof v !== 'number')) return undefined;
        const oeil = [nombre(k.x, 0), nombre(k.y, 2), nombre(k.z, 8)];
        const [ax, ay, az] = axesVue(oeil, c.map((v) => nombre(v, 0)));
        return [
          '[node name="Camera" type="Camera3D" parent="."]',
          `transform = ${transformTscn([ax!, ay!, az!, oeil])}`,
          'current = true',
          `fov = ${n32(f.champ ? Math.max(10, Math.min(170, nombre(k.champ, 60))) : 60)}`,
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
      ...(ombres !== undefined ? ['shadow_enabled = true', `directional_shadow_max_distance = ${n32(ombres)}`] : []),
      'metadata/forme = "soleil"',
      'metadata/fixe = true',
    ].join('\n');
  }

  /**
   * La caméra fixe garde ses valeurs dans `_formes` : le rayon du doigt part d'elle. Une forme solide de la physique
   * (le sol, un mur) aussi : son corps est fait de sa taille et de sa place.
   */
  protected override descripteurFixe(f: FormeRI, cle: string, p: Portee): string {
    if (f.genre === 'vue' || f.physique || f.genre === 'terrain') return this.descripteur(f, chaineGd(cle), p)!.replace(/}$/, ', "fixe": true}');
    return super.descripteurFixe(f, cle, p);
  }

  // ─── Le script racine ─────────────────────────────────────────────────

  protected override reglagesDuMoteur(): string[] {
    const r: string[] = [];
    if (this.scene.ciel) r.push('\t_jeu.ciel_degrade = true');
    const fond = this.scene.fond ? constante(this.scene.fond) : undefined;
    if (typeof fond === 'string') r.push(`\t_jeu.fond(${chaineGd(fond)})`);
    if (this.souris) r.push('\t# La page lit la souris : un clic dans la scène la prend (Échap la rend).', '\t_jeu.capturer = true');
    if (this.scene.physique) {
      // La physique (Jolt) : sa gravité, relue à chaque pas.
      const gravite = this.scene.gravite ? this.valeur(this.scene.gravite, this.portee()) : '9.81';
      r.push(`\t_jeu.allumer_physique(func(): return ${gravite})`);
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
    if (r4.length) this.avertir(`le matériau « ${m.nom} » : ${r4.join(', ')} viennent avec le rendu réaliste (étape G7), pas encore traduit pour Godot.`, this.scene.ligne);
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
    const etalonnage = this.etalonnageTscn();
    const ecrire = (lignes: string[], fixe: boolean) => {
      this.ressources.set('Environment_scene', [...lignes, 'tonemap_mode = 1', 'tonemap_white = 100.0', ...etalonnage].join('\n'));
      return ['[node name="Environnement" type="WorldEnvironment" parent="."]', 'environment = SubResource("Environment_scene")', ...(fixe ? ['metadata/fixe = true'] : [])].join('\n');
    };
    const calcule = () => ecrire(['[sub_resource type="Environment" id="Environment_scene"]'], false);
    if (tout.some((f) => f.genre === 'ciel')) return calcule();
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
      lignes.push('background_mode = 1', `background_color = ${couleurTscn(couleurGodot(avantTonalite(lineaire(fond, [0, 0, 0]))))}`);
    }
    let linAmbiante = [0.15, 0.15, 0.15];
    if (ambiantes[0]) {
      const i = Math.max(0, Math.min(1, nombre(ambiante.intensite, 0.2)));
      linAmbiante = lineaire(ambiante.couleur, [1, 1, 1]).map((v) => v * i);
    }
    lignes.push('ambient_light_source = 2', `ambient_light_color = ${couleurTscn(couleurGodot(linAmbiante))}`, 'reflected_light_source = 1');
    if (brouillards[0]) {
      const horizon = this.scene.ciel ? [Math.pow(0.81, 2.2), Math.pow(0.91, 2.2), 1] : [0.7, 0.78, 0.85];
      lignes.push(
        'fog_enabled = true', 'fog_mode = 1', `fog_light_color = ${couleurTscn(couleurGodot(brouillard.couleur !== undefined ? lineaire(brouillard.couleur, horizon) : horizon))}`,
        'fog_density = 1.0', 'fog_sky_affect = 0.0', 'fog_depth_curve = 1.0',
        `fog_depth_begin = ${n32(Math.max(0, nombre(brouillard.debut, 40)))}`, `fog_depth_end = ${n32(Math.max(0, nombre(brouillard.fin, 220)))}`,
      );
    }
    return ecrire(lignes, true);
  }

  genererJeu3d(): Jeu3dGodot {
    const scene = this.scene;
    // Ce que la scène porte et qui vient plus tard : dit une fois, avec la ligne de la scène.
    if (scene.realiste) this.avertir('« rendu realiste » vient à l’étape G7 : dans Godot, la scène est rendue sans lui.', scene.ligne);
    if (scene.indirecte) this.avertir('« lumiere indirecte » vient à l’étape G7 : dans Godot, la scène est éclairée sans elle.', scene.ligne);
    if (scene.vent) this.avertir('« vent » vient à l’étape G7 : dans Godot, rien ne bouge au vent.', scene.ligne);
    if (scene.parDessus?.length) this.avertir('« par-dessus la scene » vient à l’étape G8 (l’interface) : le projet s’ouvre sans lui.', scene.ligne);
    if (scene.bandeauMesures) this.avertir('« montrer les mesures de la scene » vient à l’étape G8 : le projet s’ouvre sans le bandeau.', scene.ligne);
    const cartes = cartesGd(this.application);
    const jeu = this.genererJeu(cartes ? { cartes } : {});
    const [orphelines, ...reste] = jeu.noeuds.slice(this.noeuds.length);
    const noeuds = [...this.noeuds, orphelines!, ...this.noeudsDeLaScene(), ...reste];
    return {
      ...jeu,
      noeuds,
      ressources: [...this.ressources.values()],
      externes: [...this.externes.values()],
      copies: [...this.copies].map(([fichier, vers]) => ({ fichier, vers })),
      copiesMedias: [...this.copiesMedias].map(([vers, media]) => ({ media, vers })),
      scenes: [...this.scenes].map(([chemin, texte]) => ({ chemin, texte })),
      modules: [...this.modules],
    };
  }
}

/** Le jeu 3D d'une scène : son script racine, ses nœuds et ressources de principale.tscn, et ce que la compilation doit dire. */
export function genererJeu3d(application: Application, ecran: Ecran, scene: SceneRI, source: string, medias?: Map<string, InfoMedia>): Jeu3dGodot {
  return new GenerateurJeu3d(application, source, ecran, scene, medias).genererJeu3d();
}
