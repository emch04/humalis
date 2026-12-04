/**
 * Format et compilateur des morceaux de scène 3D (.hscene, niveau 5E, phrase 48).
 *
 * Un fichier source `.hscene` est un texte UTF-8 lisible et suivi par Git qui emploie exactement la
 * grammaire Humalis d'un bloc `scene 3d` (formes 3D et variables locales constantes pour `modeles … selon`).
 * À la compilation, Humalis le vérifie (syntaxe, matériaux, modèles, terrains, absence de caméra ou de
 * zone imbriquée) et le convertit dans un conteneur binaire/JSON compact (`HSCN`, version 1) sur le même
 * modèle que `.hmod` (`HMOD`), `.hciel` (`HCIE`) et `.hterr` (`HTER`) :
 *
 *   [0..3]   magique ASCII « HSCN » (0x48 0x53 0x43 0x4E)
 *   [4..7]   version uint32 petit-boutiste (1)
 *   [8..11]  longueur du JSON uint32 petit-boutiste (multiple de 4, complété d'espaces)
 *   [12..]   JSON UTF-8 : { version: 1, formes: FormeHscene[], modeles: string[], terrains: string[] }
 *
 * Module pur (sans import `node:*`) pour rester compatible avec le bundle navigateur (`dist/navigateur.js`).
 */
import { analyser } from '../lexer/lexer.js';
import { ErreurLexicale } from '../lexer/types.js';
import { analyserSyntaxe } from '../parser/parser.js';
import { ErreurSyntaxique } from '../parser/erreurs.js';
import type { Expression, Instruction } from '../parser/ast.js';
import type { FormeScene, Scene } from '../parser/ast-jeux.js';
import { nomZoneDeMorceau } from '../parser/zones.js';
import type { Application } from './types.js';
import type { InfoMedia } from './medias.js';
import { fichierDuDecor, nomDeLaCopie } from './medias.js';

export { nomZoneDeMorceau, fichierDuDecor };

/** Magique des fichiers .hscene compilés (4 octets ASCII). */
export const MAGIC_HSCENE = 'HSCN';
/** Version courante du format binaire .hscene compilé. */
export const VERSION_HSCENE = 1;

/** Forme 3D évaluée et prête au rendu/physique dans un .hscene compilé. */
export interface FormeHscene {
  g: 'cube' | 'sphere' | 'plan' | 'mod' | 'mods' | 'terrain' | 'lum' | 'natif';
  x?: number;
  y?: number;
  z?: number;
  l?: number;
  h?: number;
  p?: number;
  r?: number;
  e?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  c?: string;
  mat?: string;
  /** Copie logique du modèle converti (« sapin.glb.hmod »), résolue selon la cible au chargement. */
  m?: string;
  /** Copie logique du modèle lointain (« sapin-loin.glb.hmod »). */
  ml?: string;
  dl?: number;
  pt?: number;
  a?: string;
  fd?: number;
  m1?: string;
  m2?: string;
  mf?: number;
  sb?: true;
  va?: number;
  /** Instances évaluées : tuples [x, y, z, rx, ry, rz, echelle]. */
  src?: [number, number, number, number, number, number, number][];
  /** Copie logique du terrain converti (« colline.png.hterr ») et fichier source. */
  ht?: string;
  hf?: string;
  mp?: string;
  i?: number;
  so?: true;
  /** Rôle physique dans une scène avec physique (les formes d'un .hscene sont fixes et solides). */
  ph?: 'fixe';
  k?: number;
  rb?: number;
  fr?: number;
  n?: string;
  reg?: Record<string, number>;
}

/** Contenu relu d'un fichier .hscene compilé (HSCN v1). */
export interface ContenuHscene {
  version: number;
  formes: FormeHscene[];
  modeles: string[];
  terrains: string[];
}

export interface OptionsConversionHscene {
  /** Noms des matériaux déclarés sur la page (si fourni, vérifie chaque `avec materiau "…"`). */
  materiaux?: ReadonlySet<string>;
  /** Vrai si la scène parente utilise la physique (marque les formes solides `ph: 'fixe'`). */
  physique?: boolean;
  /** La place d'un décor (« decor "village.hscene" a 100, 0, -50 », phrase 53) : ajoutée à chaque forme et repère. */
  decalage?: readonly [number, number, number];
  /** Le nom du conteneur (un par place de décor) : la base des clés des corps physiques, propre à chaque place. */
  cle?: string;
}

/** « repere "depart" a 12, 0, -30 avec rotation 90 degres » (phrase 53) : un point nommé du fichier, dans le monde. */
export interface RepereHscene {
  nom: string;
  x: number;
  y: number;
  z: number;
  /** Degrés, autour de la verticale. */
  rotation: number;
  ligne: number;
}

export interface ModeleDeHscene {
  fichier: string;
  ligne: number;
  instancie: boolean;
  animations: string[];
}

export interface TerrainDeHscene {
  fichier: string;
  ligne: number;
  largeur: number;
  profondeur: number;
  hauteur: number;
  origine: [number, number, number];
}

export interface HsceneConverti {
  octets: Uint8Array;
  contenu: ContenuHscene;
  modeles: string[];
  terrains: string[];
  detailsModeles: ModeleDeHscene[];
  detailsTerrains: TerrainDeHscene[];
  /** Les repères du fichier (avec le décalage), dans l'ordre du fichier. */
  reperes: RepereHscene[];
  /** La ligne du fichier de chaque forme de `contenu.formes` (même ordre). */
  lignes: number[];
}

const GENRES_AUTORISES = new Set(['cube', 'sphere', 'plan', 'modele', 'modeles', 'terrain', 'lumiere', 'natif']);
// Les repères (phrase 53) sont lus à part : ce ne sont pas des formes.
const SOLIDES_HSCENE = new Set(['cube', 'sphere', 'plan', 'modele', 'terrain']);
const EXTENSIONS_GLTF = /\.(glb|gltf)$/i;
const EXTENSION_PNG = /\.png$/i;

function normaliserSegmentsRelatifs(chemin: string): string[] {
  const pile: string[] = [];
  for (const p of chemin.split('/')) {
    if (!p || p === '.') continue;
    if (p === '..') {
      if (pile.length > 0 && pile[pile.length - 1] !== '..') pile.pop();
      else pile.push('..');
    } else {
      pile.push(p);
    }
  }
  return pile;
}

function joindreRelatif(fichierHscene: string, cheminCible: string): string {
  if (!cheminCible || /[\\\0]/.test(cheminCible) || /^([a-z][a-z0-9+.-]*:|\/)/i.test(cheminCible)) {
    throw new Error(`« ${fichierHscene} » désigne « ${cheminCible} » : seul un chemin relatif à la ressource, avec des « / », est accepté.`);
  }
  const propre = fichierHscene.replace(/\\/g, '/');
  const idx = propre.lastIndexOf('/');
  const dossier = idx > 0 ? propre.slice(0, idx) : '';
  const dossierSegs = dossier ? normaliserSegmentsRelatifs(dossier) : [];
  const resoluSegs = normaliserSegmentsRelatifs(dossier ? `${dossier}/${cheminCible}` : cheminCible);
  const resolu = resoluSegs.join('/');
  const sortProjet = resoluSegs[0] === '..';
  let commun = 0;
  while (commun < dossierSegs.length && commun < resoluSegs.length && dossierSegs[commun] === resoluSegs[commun]) commun++;
  const sortDossier = commun < dossierSegs.length;
  if (sortProjet && sortDossier) {
    throw new Error(`« ${fichierHscene} » désigne « ${cheminCible} », hors du dossier du programme et de son propre dossier : une ressource ne lit que les fichiers du programme.`);
  }
  if (resoluSegs.some((p) => p.startsWith('.') && p !== '.' && p !== '..')) {
    throw new Error(`« ${fichierHscene} » désigne « ${cheminCible} », un fichier ou un dossier caché : il ne part pas dans le jeu construit.`);
  }
  return resolu;
}

/** Hachage FNV-1a 32 bits déterministe pour créer des clés de corps physiques propres à chaque .hscene. */
function cleBaseHscene(fichier: string): number {
  let h = 2166136261;
  for (let i = 0; i < fichier.length; i++) {
    h ^= fichier.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  // Plage dédiée [500_000 .. 1_900_000] pour ne jamais entrer en collision avec les numéros de lignes Humalis.
  return 500_000 + ((h >>> 0) % 1_000_000) * 10;
}

type ValeurConst = number | string | boolean | ValeurConst[] | { [cle: string]: ValeurConst };

function evaluerConst(
  expr: Expression,
  env: ReadonlyMap<string, ValeurConst>,
  fichier: string,
): ValeurConst {
  switch (expr.type) {
    case 'Nombre':
      return expr.valeur;
    case 'Booleen':
      return expr.valeur;
    case 'Chaine':
      return expr.parties
        .map((p) => {
          if (p.type === 'variable') {
            if (!env.has(p.valeur)) {
              throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), la variable « ${p.valeur} » n’est pas définie dans ce fichier .hscene.`);
            }
            return String(env.get(p.valeur));
          }
          return p.valeur;
        })
        .join('');
    case 'Reference': {
      if (!env.has(expr.nom)) {
        throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), la variable « ${expr.nom} » n’est pas définie dans ce fichier .hscene : un morceau ne dépend que de valeurs constantes ou déclarées dans ce fichier.`);
      }
      return env.get(expr.nom)!;
    }
    case 'AccesChamp': {
      const obj = evaluerConst(expr.objet, env, fichier);
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), impossible de lire le champ « ${expr.champ} ».`);
      }
      const val = (obj as Record<string, ValeurConst>)[expr.champ];
      if (val === undefined) {
        throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), le champ « ${expr.champ} » n’existe pas.`);
      }
      return val;
    }
    case 'Liste':
      return expr.elements.map((e) => evaluerConst(e, env, fichier));
    case 'Fiche': {
      const fiche: Record<string, ValeurConst> = {};
      for (const c of expr.champs) fiche[c.nom] = evaluerConst(c.valeur, env, fichier);
      return fiche;
    }
    case 'Calcul': {
      const g = evaluerConst(expr.gauche, env, fichier);
      const d = evaluerConst(expr.droite, env, fichier);
      if (typeof g !== 'number' || typeof d !== 'number') {
        throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), un calcul attend des nombres.`);
      }
      if (expr.operateur === '+') return g + d;
      if (expr.operateur === '-') return g - d;
      if (expr.operateur === '*') return g * d;
      if (expr.operateur === '/') return d === 0 ? 0 : g / d;
      if (expr.operateur === '%') return d === 0 ? 0 : g % d;
      throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), opérateur « ${expr.operateur} » non pris en charge.`);
    }
    case 'Mesure':
      return expr.valeur;
    default:
      throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), cette expression (${expr.type}) n’est pas une valeur constante utilisable dans un .hscene.`);
  }
}

function nombreConst(expr: Expression, env: ReadonlyMap<string, ValeurConst>, fichier: string, quoi: string): number {
  const v = evaluerConst(expr, env, fichier);
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), ${quoi} doit être un nombre.`);
  }
  return v;
}

function texteConst(expr: Expression, env: ReadonlyMap<string, ValeurConst>, fichier: string, quoi: string): string {
  const v = evaluerConst(expr, env, fichier);
  if (typeof v !== 'string') {
    throw new Error(`dans le morceau « ${fichier} » (ligne ${expr.ligne}), ${quoi} doit être un texte.`);
  }
  return v;
}

function enBase64(octets: Uint8Array): string {
  let texte = '';
  for (let i = 0; i < octets.length; i += 0x8000) {
    texte += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  }
  return btoa(texte);
}

/**
 * Lit, vérifie et convertit un fichier texte `.hscene` (grammaire Humalis) en binaire `HSCN` v1.
 * Lève une `Error` explicite en français si le contenu est invalide.
 */
export function convertirHscene(
  fichier: string,
  source: string,
  options: OptionsConversionHscene = {},
): HsceneConverti {
  const lignesBrutes = source.replace(/\r\n/g, '\n').split('\n');
  const lignesUtiles = lignesBrutes.filter((l) => {
    const t = l.trim();
    return t.length > 0 && !t.startsWith('#');
  });
  if (lignesUtiles.length === 0) {
    throw new Error(`le morceau « ${fichier} » est vide : il ne contient aucune forme 3d.`);
  }

  // Enveloppe les lignes dans une scène 3d synthétique (décalage exact de 2 lignes pour les messages).
  const sourceEnveloppe =
    'page "__hscene__" :\n' +
    '    scene 3d "__hscene__" de 800 par 600 avec description "morceau" :\n' +
    lignesBrutes.map((l) => (l.trim().length > 0 ? `        ${l}` : '')).join('\n') +
    '\n';

  let corpsScene: Instruction[];
  try {
    const prog = analyserSyntaxe(analyser(sourceEnveloppe));
    const page = prog.pages[0];
    const scene = page?.corps.find((i): i is Scene => i.type === 'Scene');
    if (!scene) throw new Error(`le morceau « ${fichier} » ne peut pas être lu comme une scène 3d.`);
    corpsScene = scene.corps;
  } catch (err) {
    if (err instanceof ErreurLexicale || err instanceof ErreurSyntaxique) {
      const ligneReelle = Math.max(1, err.ligne - 2);
      const msg = err.message.replace(/^Ligne \d+ : /, '');
      throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}) : ${msg}`);
    }
    throw err;
  }

  const env = new Map<string, ValeurConst>();
  const formes: FormeHscene[] = [];
  const modelesVus = new Set<string>();
  const terrainsVus = new Set<string>();
  const detailsModeles: ModeleDeHscene[] = [];
  const detailsTerrains: TerrainDeHscene[] = [];
  const reperes: RepereHscene[] = [];
  const lignes: number[] = [];
  const [dx, dy, dz] = options.decalage ?? [0, 0, 0];
  const cleBase = cleBaseHscene(options.cle ?? fichier);
  let indexCle = 0;

  const verifierMateriau = (nom: string | undefined, ligne: number) => {
    if (nom !== undefined && options.materiaux && !options.materiaux.has(nom)) {
      throw new Error(`dans le morceau « ${fichier} » (ligne ${ligne}), le matériau « ${nom} » n’est pas déclaré sur la page.`);
    }
  };

  for (const instr of corpsScene) {
    const ligneReelle = Math.max(1, instr.ligne - 2);
    if (instr.type === 'Variable') {
      env.set(instr.nom, evaluerConst(instr.valeur, env, fichier));
      continue;
    }
    if (instr.type !== 'FormeScene') {
      throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), seules des formes 3d (cube, sphere, plan, modele, modeles, terrain, lumiere), des repères et des variables locales constantes sont acceptées.`);
    }
    const f: FormeScene = instr;
    if (f.genre === 'repere') {
      const nom = f.nomRepere ?? '';
      const deja = reperes.find((r) => r.nom === nom);
      if (deja) {
        throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), il y a déjà un repère « ${nom} » (ligne ${deja.ligne}) : donnez-lui un autre nom.`);
      }
      reperes.push({
        nom,
        x: nombreConst(f.x, env, fichier, 'x') + dx,
        y: nombreConst(f.y, env, fichier, 'y') + dy,
        z: (f.z ? nombreConst(f.z, env, fichier, 'z') : 0) + dz,
        rotation: f.angle ? nombreConst(f.angle, env, fichier, 'la rotation') : 0,
        ligne: ligneReelle,
      });
      continue;
    }
    if (!GENRES_AUTORISES.has(f.genre)) {
      const nom = f.genre === 'vue' || f.genre === 'poursuite' ? 'une caméra' : f.genre === 'zone' || f.genre === 'morceau' ? 'une zone ou un morceau' : `« ${f.genre} »`;
      throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), ${nom} ne se place pas dans un fichier .hscene : écrivez cette ligne dans la scène 3d principale.`);
    }

    const num = (e: Expression | undefined, quoi: string) => (e ? nombreConst(e, env, fichier, quoi) : undefined);
    const txt = (e: Expression | undefined, quoi: string) => (e ? texteConst(e, env, fichier, quoi) : undefined);

    verifierMateriau(f.materiau, ligneReelle);
    verifierMateriau(f.materiauPente, ligneReelle);

    const genreCourt = (
      { modele: 'mod', modeles: 'mods', lumiere: 'lum', cube: 'cube', sphere: 'sphere', plan: 'plan', terrain: 'terrain', natif: 'natif' } as const
    )[f.genre as 'modele' | 'modeles' | 'lumiere' | 'cube' | 'sphere' | 'plan' | 'terrain' | 'natif'];

    const out: FormeHscene = { g: genreCourt };
    if (f.genre !== 'modeles') {
      out.x = num(f.x, 'x')! + dx;
      out.y = num(f.y, 'y')! + dy;
      if (f.z) out.z = num(f.z, 'z')! + dz;
      else if (dz !== 0) out.z = dz;
    }
    if (f.largeur) {
      out.l = num(f.largeur, 'la largeur');
      if (out.l! <= 0) throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), la largeur doit être supérieure à 0.`);
    }
    if (f.hauteur) {
      out.h = num(f.hauteur, 'la hauteur');
      if (out.h! <= 0) throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), la hauteur doit être supérieure à 0.`);
    }
    if (f.profondeur) {
      out.p = num(f.profondeur, 'la profondeur');
      if (out.p! <= 0) throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), la profondeur doit être supérieure à 0.`);
    }
    if (f.genre === 'lumiere' && f.portee) {
      out.p = num(f.portee, 'la portée');
      if (out.p! <= 0) throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), la portée doit être supérieure à 0.`);
    }
    if (f.rayon) {
      out.r = num(f.rayon, 'le rayon');
      if (out.r! <= 0) throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), le rayon doit être supérieur à 0.`);
    }
    if (f.echelle) {
      out.e = num(f.echelle, 'l’échelle');
      if (out.e! <= 0) throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), l’échelle doit être supérieure à 0.`);
    }
    if (f.rotation3) {
      out.rx = num(f.rotation3[0], 'rx');
      out.ry = num(f.rotation3[1], 'ry');
      out.rz = num(f.rotation3[2], 'rz');
    }
    if (f.couleur) out.c = txt(f.couleur, 'la couleur');
    if (f.materiau !== undefined) out.mat = f.materiau;
    if (f.materiauPente !== undefined) out.mp = f.materiauPente;
    if (f.intensite) out.i = num(f.intensite, 'l’intensité');
    if (f.sansOmbre) out.so = true;
    if (f.rebond) out.rb = num(f.rebond, 'le rebond');
    if (f.frottement) out.fr = num(f.frottement, 'le frottement');

    if (f.genre === 'modele' || f.genre === 'modeles') {
      if (!f.fichier || !EXTENSIONS_GLTF.test(f.fichier)) {
        throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), « ${f.fichier ?? ''} » n’est pas un modèle glTF (.glb ou .gltf).`);
      }
      const cheminModele = joindreRelatif(fichier, f.fichier);
      out.m = `${nomDeLaCopie(cheminModele)}.hmod`;
      const anims: string[] = [];
      if (f.animationModele) {
        out.a = txt(f.animationModele, 'le nom de l’animation');
        anims.push(out.a!);
      }
      if (f.fonduAnimation) out.fd = num(f.fonduAnimation, 'le fondu');
      if (f.melangeAnimation) {
        out.m1 = txt(f.melangeAnimation.premiere, 'la première animation');
        out.m2 = txt(f.melangeAnimation.seconde, 'la seconde animation');
        out.mf = num(f.melangeAnimation.facteur, 'le facteur de mélange');
        anims.push(out.m1!, out.m2!);
      }
      if (f.sansBoucle) out.sb = true;
      if (f.vitesseAnimation) out.va = num(f.vitesseAnimation, 'la vitesse d’animation');

      modelesVus.add(cheminModele);
      detailsModeles.push({ fichier: cheminModele, ligne: ligneReelle, instancie: f.genre === 'modeles', animations: anims });

      if (f.modeleLointain !== undefined) {
        if (!EXTENSIONS_GLTF.test(f.modeleLointain)) {
          throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), « ${f.modeleLointain} » n’est pas un modèle glTF (.glb ou .gltf).`);
        }
        const cheminLoin = joindreRelatif(fichier, f.modeleLointain);
        out.ml = `${nomDeLaCopie(cheminLoin)}.hmod`;
        out.dl = num(f.distanceLointain, 'la distance du modèle lointain');
        modelesVus.add(cheminLoin);
        detailsModeles.push({ fichier: cheminLoin, ligne: ligneReelle, instancie: f.genre === 'modeles', animations: [] });
      }

      if (f.genre === 'modeles') {
        if (f.portee) out.pt = num(f.portee, 'la portée');
        const liste = f.sourceInstances ? evaluerConst(f.sourceInstances, env, fichier) : [];
        if (!Array.isArray(liste)) {
          throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), « selon » attend une liste de fiches.`);
        }
        out.src = liste.map((el, idx) => {
          if (!el || typeof el !== 'object' || Array.isArray(el)) {
            throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), l’élément ${idx + 1} de « modeles … selon » doit être une fiche avec x, y et z.`);
          }
          const rec = el as Record<string, ValeurConst>;
          const ix = typeof rec.x === 'number' ? rec.x : 0;
          const iy = typeof rec.y === 'number' ? rec.y : 0;
          const iz = typeof rec.z === 'number' ? rec.z : 0;
          const rx = typeof rec.rx === 'number' ? rec.rx : 0;
          const ry = typeof rec.ry === 'number' ? rec.ry : typeof rec.rotation === 'number' ? rec.rotation : 0;
          const rz = typeof rec.rz === 'number' ? rec.rz : 0;
          const sc = typeof rec.echelle === 'number' ? rec.echelle : 1;
          return [ix + dx, iy + dy, iz + dz, rx, ry, rz, sc];
        });
      }
    } else if (f.genre === 'terrain') {
      if (!f.fichier || !EXTENSION_PNG.test(f.fichier)) {
        throw new Error(`dans le morceau « ${fichier} » (ligne ${ligneReelle}), « ${f.fichier ?? ''} » n’est pas une image d’altitudes .png.`);
      }
      const cheminTerrain = joindreRelatif(fichier, f.fichier);
      out.ht = `${nomDeLaCopie(cheminTerrain)}.hterr`;
      out.hf = cheminTerrain;
      terrainsVus.add(cheminTerrain);
      detailsTerrains.push({
        fichier: cheminTerrain,
        ligne: ligneReelle,
        largeur: out.l ?? 100,
        profondeur: out.p ?? 100,
        hauteur: out.h ?? 20,
        origine: [out.x ?? 0, out.y ?? 0, out.z ?? 0],
      });
    } else if (f.genre === 'natif' && f.natif) {
      out.n = f.natif.nom;
      const reg: Record<string, number> = {};
      for (const r of f.natif.reglages) reg[r.nom] = nombreConst(r.valeur, env, fichier, `le réglage « ${r.nom} »`);
      out.reg = reg;
    }

    if (options.physique && SOLIDES_HSCENE.has(f.genre)) {
      out.ph = 'fixe';
      out.k = cleBase + indexCle++;
    }

    formes.push(out);
    lignes.push(ligneReelle);
  }

  if (formes.length === 0 && reperes.length === 0) {
    throw new Error(`le morceau « ${fichier} » est vide : il ne contient aucune forme 3d.`);
  }

  const contenu: ContenuHscene = {
    version: VERSION_HSCENE,
    formes,
    modeles: [...modelesVus].map((m) => `${nomDeLaCopie(m)}.hmod`),
    terrains: [...terrainsVus].map((t) => `${nomDeLaCopie(t)}.hterr`),
  };

  const encoder = new TextEncoder();
  let texteJson = JSON.stringify(contenu);
  let jsonOctets = encoder.encode(texteJson);
  while (jsonOctets.byteLength % 4 !== 0) {
    texteJson += ' ';
    jsonOctets = encoder.encode(texteJson);
  }

  const octets = new Uint8Array(12 + jsonOctets.byteLength);
  const vue = new DataView(octets.buffer);
  octets.set([0x48, 0x53, 0x43, 0x4e], 0); // « HSCN »
  vue.setUint32(4, VERSION_HSCENE, true);
  vue.setUint32(8, jsonOctets.byteLength, true);
  octets.set(jsonOctets, 12);

  return {
    octets,
    contenu,
    modeles: [...modelesVus],
    terrains: [...terrainsVus],
    detailsModeles,
    detailsTerrains,
    reperes,
    lignes,
  };
}

/** Relit un fichier .hscene compilé (`HSCN` v1) et vérifie son en-tête. */
export function lireHscene(octets: Uint8Array, adresse = '<morceau>'): ContenuHscene {
  if (octets.byteLength < 12) {
    throw new Error(`le morceau « ${adresse} » est trop court pour être un fichier HSCN valide.`);
  }
  const vue = new DataView(octets.buffer, octets.byteOffset, octets.byteLength);
  if (vue.getUint32(0, false) !== 0x4853434e) {
    throw new Error(`« ${adresse} » n’est pas un morceau de scène converti par Humalis (en-tête HSCN attendu).`);
  }
  const version = vue.getUint32(4, true);
  if (version !== VERSION_HSCENE) {
    throw new Error(`« ${adresse} » utilise la version HSCN ${version}, non prise en charge (version ${VERSION_HSCENE} attendue).`);
  }
  const longueur = vue.getUint32(8, true);
  if (12 + longueur > octets.byteLength) {
    throw new Error(`« ${adresse} » est tronqué (longueur JSON ${longueur} octets hors limites).`);
  }
  let json: ContenuHscene;
  try {
    json = JSON.parse(new TextDecoder().decode(octets.subarray(12, 12 + longueur))) as ContenuHscene;
  } catch {
    throw new Error(`« ${adresse} » : la partie JSON du morceau ne se lit pas.`);
  }
  if (!json || typeof json !== 'object' || !Array.isArray(json.formes)) {
    throw new Error(`« ${adresse} » ne contient pas de liste de formes valide.`);
  }
  return json;
}

/**
 * Lit et convertit tous les fichiers `.hscene` référencés par les `morceau` et les `decor` d'une application.
 * Retourne les erreurs, les médias `genre: 'morceau'` prêts à être copiés (un par place de décor), et la liste des
 * modèles/terrains découverts dans les `.hscene` afin que `chargerModeles3d` et `chargerTerrains3d` les embarquent aussi.
 * Remplace aussi chaque « repere "…" dans "….hscene" » (phrase 53) par la fiche x, y, z, rotation du repère : sa place
 * dans le monde, avec le décalage du décor qui pose ce fichier (sa place dans le fichier s'il n'est posé par aucun décor).
 */
export function chargerMorceaux3d(
  application: Application,
  lireTexte: (chemin: string) => string | undefined,
): {
  erreurs: { message: string; ligne: number }[];
  medias: Map<string, InfoMedia>;
  modelesSupplementaires: ModeleDeHscene[];
  terrainsSupplementaires: TerrainDeHscene[];
} {
  const erreurs: { message: string; ligne: number }[] = [];
  const medias = new Map<string, InfoMedia>();
  const modelesSupplementaires: ModeleDeHscene[] = [];
  const terrainsSupplementaires: TerrainDeHscene[] = [];
  /** Par conteneur : le fichier lu, son décalage, la première ligne qui le pose, les matériaux et la physique de sa scène. */
  const demandes = new Map<string, { source: string; decalage?: [number, number, number]; ligne: number; materiaux: Set<string>; physique: boolean }>();
  /** Les places des décors, par fichier lu. */
  const placesDecors = new Map<string, Map<string, [number, number, number]>>();

  const visiter = (x: unknown, ligne: number, materiaux: Set<string>, physique: boolean): void => {
    if (Array.isArray(x)) {
      for (const e of x) visiter(e, ligne, materiaux, physique);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    if (o.type === 'scene' && o.troisD === true) {
      const mats = new Set<string>(
        Array.isArray(o.materiaux) ? (o.materiaux as { nom?: string }[]).map((m) => m.nom ?? '').filter(Boolean) : [],
      );
      visiter(o.corps, ici, mats, o.physique === true);
      return;
    }
    if (o.type === 'forme' && o.genre === 'morceau' && typeof o.fichier === 'string') {
      const source = typeof o.fichierSource === 'string' ? o.fichierSource : o.fichier;
      const decalage = Array.isArray(o.decalage) ? (o.decalage as [number, number, number]) : undefined;
      if (o.toujours === true) {
        const places = placesDecors.get(source) ?? placesDecors.set(source, new Map()).get(source)!;
        const d = decalage ?? [0, 0, 0];
        places.set(d.join(','), d);
      }
      const existant = demandes.get(o.fichier);
      if (existant) {
        for (const m of materiaux) existant.materiaux.add(m);
        if (physique) existant.physique = true;
      } else {
        demandes.set(o.fichier, { source, ...(decalage ? { decalage } : {}), ligne: ici, materiaux: new Set(materiaux), physique });
      }
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') visiter(v, ici, materiaux, physique);
  };

  for (const e of [...application.ecrans, ...application.composants]) visiter(e.vue, 0, new Set(), false);

  for (const [cle, info] of demandes) {
    const texte = lireTexte(info.source);
    if (texte === undefined) {
      erreurs.push({
        message: `le morceau « ${info.source} » est introuvable (il est cherché à côté du fichier Humalis).`,
        ligne: info.ligne,
      });
      continue;
    }
    try {
      const converti = convertirHscene(info.source, texte, {
        materiaux: info.materiaux,
        physique: info.physique,
        ...(info.decalage ? { decalage: info.decalage } : {}),
        cle,
      });
      medias.set(cle, {
        octets: converti.octets.byteLength,
        genre: 'morceau',
        contenu: enBase64(converti.octets),
      });
      modelesSupplementaires.push(...converti.detailsModeles);
      terrainsSupplementaires.push(...converti.detailsTerrains);
    } catch (err) {
      erreurs.push({ message: (err as Error).message, ligne: info.ligne });
    }
  }

  resoudreReperes(application, lireTexte, placesDecors, erreurs);
  return { erreurs, medias, modelesSupplementaires, terrainsSupplementaires };
}

/** Remplace chaque « repere "…" dans "…" » de l'application par la fiche du repère (voir chargerMorceaux3d). */
function resoudreReperes(
  application: Application,
  lireTexte: (chemin: string) => string | undefined,
  placesDecors: ReadonlyMap<string, ReadonlyMap<string, [number, number, number]>>,
  erreurs: { message: string; ligne: number }[],
): void {
  const lus = new Map<string, RepereHscene[] | Error>();
  const reperesDe = (fichier: string): RepereHscene[] | Error => {
    let lu = lus.get(fichier);
    if (lu === undefined) {
      const texte = lireTexte(fichier);
      if (texte === undefined) lu = new Error(`le morceau « ${fichier} » est introuvable (il est cherché à côté du fichier Humalis).`);
      else {
        try {
          lu = convertirHscene(fichier, texte).reperes;
        } catch (err) {
          lu = err as Error;
        }
      }
      lus.set(fichier, lu);
    }
    return lu;
  };
  const vus = new WeakSet<object>();
  const visiter = (x: unknown): void => {
    if (!x || typeof x !== 'object' || vus.has(x)) return;
    vus.add(x);
    if (Array.isArray(x)) {
      for (const e of x) visiter(e);
      return;
    }
    const o = x as Record<string, unknown>;
    if (o.type === 'jeu' && o.operation === 'repere') {
      const nom = String(o.repere ?? '');
      const fichier = String(o.fichier ?? '');
      const ligne = typeof o.ligne === 'number' ? o.ligne : 0;
      const reperes = reperesDe(fichier);
      if (reperes instanceof Error) {
        erreurs.push({ message: reperes.message, ligne });
        return;
      }
      const repere = reperes.find((r) => r.nom === nom);
      if (!repere) {
        const noms = reperes.map((r) => r.nom);
        erreurs.push({
          message: noms.length
            ? `le repère « ${nom} » n’existe pas dans « ${fichier} ». Repères : ${noms.join(', ')}.`
            : `le repère « ${nom} » n’existe pas dans « ${fichier} », qui n’a aucun repère : repere "${nom}" a 0, 0, 0 avec rotation 90 degres`,
          ligne,
        });
        return;
      }
      const places = [...(placesDecors.get(fichier)?.values() ?? [])];
      if (places.length > 1) {
        erreurs.push({
          message: `« ${fichier} » est posé à deux places par decor : on ne sait pas de quelle place lire le repère « ${nom} ». Posez ce décor une seule fois, ou mettez ce repère dans un fichier à part.`,
          ligne,
        });
        return;
      }
      const [dx, dy, dz] = places[0] ?? [0, 0, 0];
      const n = (valeur: number) => ({ type: 'nombre' as const, valeur: Math.round(valeur * 1e9) / 1e9 });
      for (const cle of Object.keys(o)) delete o[cle];
      Object.assign(o, {
        type: 'fiche',
        champs: [
          { nom: 'x', valeur: n(repere.x + dx) },
          { nom: 'y', valeur: n(repere.y + dy) },
          { nom: 'z', valeur: n(repere.z + dz) },
          { nom: 'rotation', valeur: n(repere.rotation) },
        ],
      });
      return;
    }
    for (const v of Object.values(o)) visiter(v);
  };
  visiter(application);
}
