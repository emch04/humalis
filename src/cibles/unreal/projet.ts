/**
 * La cible Unreal Engine 5 : un projet Unreal Engine 5.9 natif, en texte, sans C++ requis pour
 * la mise en scène statique (`.uproject`, `Config/*.ini` avec Lumen, Nanite et Virtual Shadow Maps, scripts Python
 * d'éditeur qui assemblent `/Game/Cartes/Principale.umap`, `construire.sh`, `construire.ps1`, `LISEZMOI.md` avec
 * la licence d'Epic Games).
 *
 * Le compilateur ne dépend pas d'Unreal Engine : il écrit des fichiers texte propres et sérialise toutes les données
 * de scène en JSON strict (`Scripts/donnees_scene.json`), sans aucune interpolation manuelle dans Python ni INI.
 *
 * Réservée aux scènes 3D : un fichier sans scène ou avec seulement une scène 2D est refusé clairement.
 */
import { posix } from 'node:path';
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Application, Ecran, NoeudVue, Valeur } from '../../ri/types.js';
import { scenesDe, type FormeRI, type MateriauRI, type SceneRI } from '../../ri/jeux.js';
import { mediasLocaux, nomDeLaCopie, type InfoMedia } from '../../ri/medias.js';
import { estExtensionAudioMedia, estExtensionImageMedia } from '../../ri/chemins-ressources.js';
import { fichiersDuGltf } from '../../ri/modeles.js';
import { lireHscene, type FormeHscene } from '../../ri/hscene.js';
import { contenuBinaire } from '../binaire.js';
import { refusAgentsAppareil } from '../commun/agents-appareil.js';
import { focaleEnChamp } from '../commun/camera-cinema.js';
import { refusVisionPourUnreal } from '../../analyse/vision.js';
import { configurationPeuDeMemoire, GARDE_CHEMIN_UNREAL_PS1, GARDE_CHEMIN_UNREAL_SH, OPTIONS_UNREAL_FERMEES_PS1, OPTIONS_UNREAL_FERMEES_SH } from './outils.js';
import { hlutVersLutPng256x16, hterrVersGlb } from './ressources.js';
import {
  extraireSequencesUnreal,
  SCRIPT_CONSTRUIRE_SEQUENCES_PY,
  SCRIPT_RENDRE_SEQUENCE_PY,
  scriptFilmerPs1,
  scriptFilmerSh,
} from './sequences.js';
import {
  couleurVersLineaire,
  echelleBoiteVersUnreal,
  echellePlanVersUnreal,
  echelleSphereVersUnreal,
  positionVersUnreal,
  rotateurDirectionVersUnreal,
  rotateurRegardVersUnreal,
  rotationVersUnreal,
  type CouleurLineaire,
  type RotateurUnreal,
  type Vecteur3,
} from './repere.js';
import { SCRIPT_CAPTURER_APERCU_PY, SCRIPT_CONSTRUIRE_PROJET_PY } from './scripts-python.js';
import { MARQUE_UNREAL, VERSION_UNREAL } from './version.js';
import { CARTES_A_CUIRE_INI, iconesDuSite, identifiantParDefaut, lisezmoiPublier, reglagesEmpaquetageIni, scriptPublierPs1, scriptPublierSh } from './publier.js';
import {
  DOSSIERS_DU_JEU_INI,
  compilerModulePs1,
  compilerModuleSh,
  estJeuInteractif,
  formeFixeUnreal,
  genererProjetJeuUnreal,
  lisezmoiDuJeu,
  modulesEtGreffonsDuJeu,
  reglagesMoteurDuJeu,
  scriptJouerSh,
} from './jeu-projet.js';

export { MARQUE_UNREAL, VERSION_UNREAL };

export interface OptionsUnreal {
  /** Le nom du projet (celui du fichier Humalis, sans « .humalis »). */
  nom: string;
  /** Le fichier Humalis, tel qu'on le cite dans les fichiers produits. */
  source: string;
  /** Les images et les sons lus par la commande (contenu en base 64). */
  medias?: Map<string, InfoMedia>;
  /** Les modèles glTF et ciels panoramiques lus par la commande (contenu en base 64). */
  fichiers3d?: Map<string, string>;
  /** L'identifiant du jeu (--identifiant org.exemple.jeu), local.humalis.<nom> sans lui. */
  identifiant?: string;
  /** Le logo et l'image du bloc « site » lus par la commande (base 64) : les icônes du jeu empaqueté. */
  images?: Map<string, string>;
  /** Le serveur Humalis des salons du multijoueur (--serveur), http://localhost:3000 sans lui. */
  serveur?: string;
}

/**
 * Ce qu'une scène peut poser à la compilation : Unreal reçoit chaque élément en toutes lettres (un acteur par forme, une
 * ligne par instance), et des boucles « pour chaque » imbriquées multiplient leurs listes. Un terrain, converti en modèle,
 * compte pour 2 000.
 */
export const ELEMENTS_MAX_SCENE_UNREAL = 500_000;
const POIDS_TERRAIN_UNREAL = 2_000;

/** La scène dépasse ELEMENTS_MAX_SCENE_UNREAL : le parcours s'arrête là. */
class SceneDemesuree extends Error {
  constructor(readonly ligne: number) {
    super('scène démesurée');
  }
}

/** Toutes les scènes du fichier, dans l'ordre des pages. */
function scenesDuFichier(application: Application): SceneRI[] {
  return application.ecrans.flatMap((ecran) => scenesDe(ecran.vue));
}

/**
 * Nom de projet Unreal valide (identifiant ASCII commençant par une lettre, PascalCase, sans espace ni ponctuation).
 */
export function nomProjetUnreal(nom: string): string {
  const sansAccents = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const morceaux = sansAccents.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const pascal = morceaux.map((m) => m[0]!.toUpperCase() + m.slice(1)).join('');
  if (pascal === '') return 'ProjetHumalis';
  return /^[A-Za-z]/.test(pascal) ? pascal : `Projet${pascal}`;
}

/** Nettoie une valeur écrite dans un fichier `.ini` Unreal (une seule ligne, aucun caractère de contrôle ni antislash final). */
function valeurIni(texte: string): string {
  return texte.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]+/g, ' ').replace(/\[/g, '(').replace(/\]/g, ')').replace(/[\\\s]+$/, '').trim();
}

/** Chemin confiné dans `Medias/<sous>/…` : refuse `..`, chemins absolus et dossiers cachés. */
/** La copie, dans le projet produit, de la musique d'une séquence (`humalis filmer` la mixe depuis là, et seulement là). */
export function copieDeLaMusique(fichier: string): string | undefined {
  return copieMedias('audio', nomDeLaCopie(fichier));
}

function copieMedias(sousDossier: string, chemin: string): string | undefined {
  const propre = posix.normalize(chemin.replace(/\\/g, '/')).replace(/^(\.\/)+/, '');
  if (propre === '' || propre === '.' || propre === '..' || propre.startsWith('../') || posix.isAbsolute(propre)) return undefined;
  if (propre.split('/').some((seg) => seg.startsWith('.'))) return undefined;
  return `Medias/${sousDossier}/${propre}`;
}

/**
 * Ce qui empêche de produire un projet Unreal Engine 5.9 : absence de scène 3D, scène 2D seulement, IA appareil ou vision.
 */
export function verifierPourUnreal(application: Application): Diagnostic[] {
  const refusSpeciaux: Diagnostic[] = [
    ...(application.iasAppareil ?? []).map((ia): Diagnostic => ({
      gravite: 'erreur',
      ligne: ia.ligne,
      message: `la cible unreal ne prend pas en charge « ia "${ia.nom}" sur l'appareil ».`,
    })),
    ...refusAgentsAppareil(application, 'dans un projet Unreal'),
    ...refusVisionPourUnreal(application),
  ];

  const scenes = scenesDuFichier(application);
  const autres = 'Pour une application, compilez avec --cible web, --cible apple, --cible android ou --cible windows.';

  if (scenes.length === 0) {
    if (application.ecrans.length === 0 && application.programme) {
      return [
        ...refusSpeciaux,
        {
          gravite: 'erreur',
          ligne: application.programme.ligne,
          message: `la cible unreal produit un projet Unreal Engine ${VERSION_UNREAL} pour une scène 3d, et ce fichier n'a qu'un bloc « programme : », sans scène 3d. Pour un programme en ligne de commande, compilez avec --cible programme ou --cible programme --natif. ${autres}`,
        },
      ];
    }
    const ligne = application.ecrans[0]?.ligne ?? 1;
    return [
      ...refusSpeciaux,
      {
        gravite: 'erreur',
        ligne,
        message: `la cible unreal produit un projet Unreal Engine ${VERSION_UNREAL} pour une scène 3d, et ce fichier n'a aucune scène 3d (« scene 3d "…" de 960 par 540 avec description "…" : » dans une page). ${autres}`,
      },
    ];
  }

  if (!scenes.some((s) => s.troisD)) {
    const premiere = scenes[0]!;
    return [
      ...refusSpeciaux,
      {
        gravite: 'erreur',
        ligne: premiere.ligne,
        message: `la cible unreal ne prend en charge que les scènes 3d (« scene 3d "…" »), pas la scène 2d « ${premiere.nom} » : compilez avec --cible godot ou --cible web.`,
      },
    ];
  }

  // Toutes les séquences de la page sont échantillonnées et sérialisées ensemble, y compris
  // lors d'une simple compilation. Compter aussi les pistes d'objets parcourues à chaque image.
  const page = application.ecrans.find(e => scenesDe(e.vue).some(s => s.troisD));
  let travail = 0;
  for (const seq of page?.sequences ?? []) {
    const objets = new Set<string>();
    for (const plan of seq.plans) {
      for (const mouvement of [...plan.deplacements, ...plan.rotations]) objets.add(mouvement.cibleNom);
    }
    const images = Math.max(1, Math.round(seq.duree * seq.cadence));
    travail += (images + 1) * (1 + objets.size);
    if (!Number.isFinite(seq.duree) || seq.duree <= 0 || !Number.isInteger(seq.cadence) ||
        seq.cadence < 12 || seq.cadence > 120 || !Number.isInteger(seq.largeur) || seq.largeur < 1 ||
        seq.largeur > 7680 || !Number.isInteger(seq.hauteur) || seq.hauteur < 1 || seq.hauteur > 4320) {
      refusSpeciaux.push({ gravite: 'erreur', ligne: seq.ligne, message: `la durée, la cadence ou les dimensions de « ${seq.nom} » sont invalides pour Unreal.` });
    } else if (travail > 1_000_000) {
      refusSpeciaux.push({ gravite: 'erreur', ligne: seq.ligne, message: `les séquences dépassent ensemble un million d’échantillons (un par image et par objet animé, plus la scène). Séparez le film en plusieurs fichiers.` });
      break;
    }
  }
  for (const media of mediasLocaux(application)) {
    if ((media.genre === 'image' && !estExtensionImageMedia(media.chemin)) ||
        (media.genre === 'audio' && !estExtensionAudioMedia(media.chemin))) {
      refusSpeciaux.push({ gravite: 'erreur', ligne: media.ligne, message: `le format de « ${media.chemin} » ne convient pas à ce média Unreal.` });
    }
  }

  return refusSpeciaux;
}

/**
 * Les fichiers 3D que la commande doit lire pour Unreal (`.glb`, `.gltf`, ciels `.hdr`, modèles lointains) avec leur ligne.
 */
export function fichiers3dPourUnreal(application: Application): { fichier: string; ligne: number }[] {
  const trouves = new Map<string, number>();
  const voir = (x: unknown, ligne: number): void => {
    if (Array.isArray(x)) {
      for (const e of x) voir(e, ligne);
      return;
    }
    if (!x || typeof x !== 'object') return;
    const o = x as Record<string, unknown>;
    const ici = typeof o.ligne === 'number' ? o.ligne : ligne;
    if (o.type === 'forme' && ['modele', 'vehicule', 'modeles', 'ciel'].includes(o.genre as string) && typeof o.fichier === 'string' && !trouves.has(o.fichier)) {
      trouves.set(o.fichier, ici);
    }
    if (o.type === 'forme' && typeof o.modeleLointain === 'string' && !trouves.has(o.modeleLointain)) {
      trouves.set(o.modeleLointain, ici);
    }
    for (const valeur of Object.values(o)) if (valeur && typeof valeur === 'object') voir(valeur, ici);
  };
  for (const scene3d of scenesDuFichier(application).filter((s) => s.troisD)) {
    voir(scene3d.corps, scene3d.ligne);
  }
  return [...trouves].map(([fichier, ligne]) => ({ fichier, ligne }));
}

// ─── Évaluation statique des valeurs de la scène ────────────────────

type ValeurStatique = number | string | boolean | null | ValeurStatique[] | { [cle: string]: ValeurStatique };

function evaluerValeur(v: Valeur | undefined, env: Map<string, ValeurStatique>): ValeurStatique | undefined {
  if (!v) return undefined;
  switch (v.type) {
    case 'nombre':
      return v.valeur;
    case 'booleen':
      return v.valeur;
    case 'rien':
      return null;
    case 'texte': {
      let out = '';
      for (const p of v.parties) {
        if ('texte' in p) out += p.texte;
        else if ('variable' in p) {
          const val = env.get(p.variable);
          if (val === undefined) return undefined;
          out += String(val);
        } else {
          return undefined;
        }
      }
      return out;
    }
    case 'variable':
      return env.get(v.nom);
    case 'liste': {
      const res: ValeurStatique[] = [];
      for (const el of v.elements) {
        const ev = evaluerValeur(el, env);
        if (ev === undefined) return undefined;
        res.push(ev);
      }
      return res;
    }
    case 'fiche': {
      const obj: Record<string, ValeurStatique> = {};
      for (const champ of v.champs) {
        const ev = evaluerValeur(champ.valeur, env);
        if (ev === undefined) return undefined;
        obj[champ.nom] = ev;
      }
      return obj;
    }
    case 'champDonnee': {
      const cible = evaluerValeur(v.objet, env);
      if (cible && typeof cible === 'object' && !Array.isArray(cible)) return cible[v.champ];
      return undefined;
    }
    case 'calcul': {
      const g = evaluerValeur(v.gauche, env);
      const d = evaluerValeur(v.droite, env);
      if (typeof g !== 'number' || typeof d !== 'number') return undefined;
      if (v.operateur === '+') return g + d;
      if (v.operateur === '-') return g - d;
      if (v.operateur === '*') return g * d;
      if (v.operateur === '/') return d === 0 ? undefined : g / d;
      return undefined;
    }
    default:
      return undefined;
  }
}

function nombreStatique(v: Valeur | undefined, env: Map<string, ValeurStatique>, defaut: number): number {
  const ev = evaluerValeur(v, env);
  return typeof ev === 'number' && Number.isFinite(ev) ? ev : defaut;
}

function texteStatique(v: Valeur | undefined, env: Map<string, ValeurStatique>): string | undefined {
  const ev = evaluerValeur(v, env);
  return typeof ev === 'string' ? ev : undefined;
}

function tripletStatique(v: [Valeur, Valeur, Valeur] | undefined, env: Map<string, ValeurStatique>, defaut: [number, number, number]): [number, number, number] {
  if (!v) return defaut;
  return [
    nombreStatique(v[0], env, defaut[0]),
    nombreStatique(v[1], env, defaut[1]),
    nombreStatique(v[2], env, defaut[2]),
  ];
}

// ─── Extraction de la scène en JSON strict pour Unreal ───────────────────

interface MateriauUnrealJson {
  couleur: CouleurLineaire;
  metal: number;
  rugosite: number;
  lueur?: number;
  couleurLueur?: CouleurLineaire;
  transparence?: number;
  decoupe?: boolean;
  texture?: string;
  relief?: string;
  carteRugosite?: string;
  repetition?: number;
  vernis?: number;
  refraction?: number;
  velours?: number;
  translucidite?: number;
}

interface FormeUnrealJson {
  genre: 'cube' | 'sphere' | 'plan' | 'eau' | 'modele';
  position: Vecteur3;
  rotation: RotateurUnreal;
  echelle: Vecteur3;
  materiau?: string;
  couleur?: CouleurLineaire;
  sansOmbre?: boolean;
  fichier?: string;
  feuillage?: boolean;
  modeleLointain?: string;
  distanceLointain?: number;
  ancre?: string;
}

interface LumiereUnrealJson {
  genre: 'soleil' | 'point' | 'ambiante' | 'projecteur' | 'panneau';
  position?: Vecteur3;
  rotation?: RotateurUnreal;
  intensite: number;
  couleur?: CouleurLineaire;
  portee?: number;
  ombres?: boolean;
  porteeOmbres?: number;
  angle?: number;
  largeur?: number;
  hauteur?: number;
}

interface ReglagesRealisteUnrealJson {
  exposition?: number;
  halo?: number;
  sansHalo?: boolean;
  sansContact?: boolean;
  etalonnage?: { image: string; force: number };
}

interface RefletsUnrealJson {
  position: Vecteur3;
  echelle: Vecteur3;
  largeur: number;
  hauteur: number;
  profondeur: number;
}

interface EauUnrealJson {
  position: Vecteur3;
  rotation: RotateurUnreal;
  echelle: Vecteur3;
  couleur: CouleurLineaire;
  vagues: number;
}

interface TerrainUnrealJson {
  fichier: string;
  position: Vecteur3;
  largeur: number;
  profondeur: number;
  hauteur: number;
  materiau?: string;
  materiauPente?: string;
  couleur?: CouleurLineaire;
}

interface InstanceUnrealJson {
  fichier: string;
  portee: number;
  modeleLointain?: string;
  distanceLointain?: number;
  feuillage?: boolean;
  sansOmbre?: boolean;
  transformations: Array<{
    position: Vecteur3;
    rotation: RotateurUnreal;
    echelle: Vecteur3;
  }>;
}

interface DonneesSceneUnreal {
  version: number;
  carte: string;
  scene: {
    nom: string;
    titre: string;
    description: string;
    largeur: number;
    hauteur: number;
    fond?: CouleurLineaire;
    realiste: boolean;
    reglagesRealiste?: ReglagesRealisteUnrealJson;
    lumiereIndirecte: boolean;
    lumiereIndirecteSuitSoleil?: boolean;
    vent?: { rotation: RotateurUnreal; force: number; x: number; z: number };
  };
  camera: {
    position: Vecteur3;
    rotation: RotateurUnreal;
    champ: number;
    miseAuPoint?: { distanceCm: number; flou: number };
    focale?: number;
    ouverture?: number;
  };
  materiaux: Record<string, MateriauUnrealJson>;
  formes: FormeUnrealJson[];
  lumieres: LumiereUnrealJson[];
  reflets: RefletsUnrealJson[];
  eaux: EauUnrealJson[];
  terrains: TerrainUnrealJson[];
  instances: InstanceUnrealJson[];
  ciel?: {
    heure?: number;
    nuages?: number;
    image?: string;
    soleilRotation?: RotateurUnreal;
    soleilIntensite?: number;
  };
  brouillard?: { debut: number; fin: number; couleur?: CouleurLineaire; rayons?: boolean };
}

function construireEnvironnementPage(ecran: Ecran): Map<string, ValeurStatique> {
  const env = new Map<string, ValeurStatique>();
  for (const etat of ecran.etat) {
    const val = evaluerValeur(etat.initiale, env);
    if (val !== undefined) env.set(etat.nom, val);
  }
  return env;
}

function extraireTitre(ecran: Ecran, env: Map<string, ValeurStatique>, repli: string): string {
  for (const n of ecran.vue) {
    if (n.type === 'element' && n.genre === 'titre') {
      const t = texteStatique(n.contenu, env);
      if (t) return t;
    }
  }
  return repli;
}

function extraireMateriaux(materiaux: MateriauRI[] | undefined, env: Map<string, ValeurStatique>): Record<string, MateriauUnrealJson> {
  const res: Record<string, MateriauUnrealJson> = {};
  for (const m of materiaux ?? []) {
    const couleurHex = texteStatique(m.couleur, env);
    const couleur = couleurVersLineaire(couleurHex);
    const entree: MateriauUnrealJson = {
      couleur,
      metal: Math.max(0, Math.min(1, nombreStatique(m.metal, env, 0))),
      rugosite: Math.max(0, Math.min(1, nombreStatique(m.rugosite, env, 0.5))),
    };
    const lueur = m.lueur ? Math.max(0, nombreStatique(m.lueur, env, 0)) : 0;
    if (lueur > 0) {
      entree.lueur = lueur;
      const clHex = texteStatique(m.couleurLueur, env);
      entree.couleurLueur = clHex ? couleurVersLineaire(clHex, couleur) : couleur;
    }
    if (m.transparence) {
      entree.transparence = Math.max(0, Math.min(1, nombreStatique(m.transparence, env, 0)));
    }
    if (m.decoupe) entree.decoupe = true;
    if (m.texture) {
      const copie = copieMedias('images', nomDeLaCopie(m.texture));
      if (copie) entree.texture = copie;
    }
    if (m.relief) {
      const copie = copieMedias('images', nomDeLaCopie(m.relief));
      if (copie) entree.relief = copie;
    }
    if (m.carteRugosite) {
      const copie = copieMedias('images', nomDeLaCopie(m.carteRugosite));
      if (copie) entree.carteRugosite = copie;
    }
    if (m.repetition) {
      const rep = nombreStatique(m.repetition, env, 1);
      if (rep > 0 && rep !== 1) entree.repetition = rep;
    }
    if (m.vernis) {
      const v = Math.max(0, Math.min(1, nombreStatique(m.vernis, env, 0)));
      if (v > 0) entree.vernis = v;
    }
    if (m.refraction) {
      const rf = Math.max(1, Math.min(3, nombreStatique(m.refraction, env, 1)));
      if (rf > 1) entree.refraction = rf;
    }
    if (m.velours) {
      const vl = Math.max(0, Math.min(1, nombreStatique(m.velours, env, 0)));
      if (vl > 0) entree.velours = vl;
    }
    if (m.translucidite) {
      const tl = Math.max(0, Math.min(1, nombreStatique(m.translucidite, env, 0)));
      if (tl > 0) entree.translucidite = tl;
    }
    res[m.nom] = entree;
  }
  return res;
}

function extraireSceneUnreal(
  application: Application,
  ecran: Ecran,
  scene: SceneRI,
  nom: string,
  carte: string,
  options: OptionsUnreal,
  ressourcesGenerees: Map<string, string>,
  jeuInteractif = false,
): { donnees: DonneesSceneUnreal; copies3d: { fichier: string; vers: string }[]; diagnostics: Diagnostic[] } {
  const env = construireEnvironnementPage(ecran);
  const diagnostics: Diagnostic[] = [];
  const copies3d: { fichier: string; vers: string }[] = [];
  const copiesVues = new Set<string>();

  const enregistrerCopie3d = (fichier: string, sous: 'modeles' | 'ciels'): string | undefined => {
    const vers = copieMedias(sous, fichier);
    if (!vers) return undefined;
    if (!copiesVues.has(fichier)) {
      copiesVues.add(fichier);
      copies3d.push({ fichier, vers });
    }
    return vers;
  };

  const resoudreModeleHscene = (copieHmod: string | undefined): string | undefined => {
    if (!copieHmod) return undefined;
    const sansHmod = copieHmod.replace(/\.hmod$/i, '');
    if (options.fichiers3d?.has(sansHmod)) return sansHmod;
    for (const cle of options.fichiers3d?.keys() ?? []) {
      if (nomDeLaCopie(cle) === sansHmod || cle === sansHmod) return cle;
    }
    return sansHmod;
  };

  const titre = application.site?.nom ?? extraireTitre(ecran, env, nom);
  const description = texteStatique(scene.description, env) ?? scene.nom;
  const fondTexte = texteStatique(scene.fond, env);
  const fond = fondTexte && fondTexte !== 'ciel' ? couleurVersLineaire(fondTexte) : undefined;

  let cameraOeil: [number, number, number] = [0, 2, 8];
  let camera: DonneesSceneUnreal['camera'] = {
    position: positionVersUnreal(0, 2, 8),
    rotation: rotateurRegardVersUnreal([0, 2, 8], [0, 0, 0]),
    champ: 60,
  };
  let miseAuPointBrute: { suivi?: [number, number, number]; distance?: number; flou: number } | undefined;
  const formes: FormeUnrealJson[] = [];
  const lumieres: LumiereUnrealJson[] = [];
  const reflets: RefletsUnrealJson[] = [];
  const eaux: EauUnrealJson[] = [];
  const terrains: TerrainUnrealJson[] = [];
  const instances: InstanceUnrealJson[] = [];
  let ciel: DonneesSceneUnreal['ciel'];
  let brouillard: DonneesSceneUnreal['brouillard'];
  const genresAvertis = new Set<string>();

  // Le compte de ce que la scène pose, tenu pendant le parcours : il s'arrête avant que la mémoire ne manque.
  let poses = 0;
  let ligneCourante = scene.ligne;
  const compter = (combien = 1): void => {
    poses += combien;
    if (poses > ELEMENTS_MAX_SCENE_UNREAL) throw new SceneDemesuree(ligneCourante);
  };

  const ajouterTerrain = (
    fichier: string,
    ox: number,
    oy: number,
    oz: number,
    largeur: number,
    profondeur: number,
    hauteur: number,
    materiau?: string,
    materiauPente?: string,
    couleurHex?: string,
  ): void => {
    const info = options.medias?.get(fichier);
    if (!info || info.genre !== 'terrain' || info.contenu === undefined) return;
    compter(POIDS_TERRAIN_UNREAL);
    const octetsHterr = Uint8Array.from(Buffer.from(info.contenu, 'base64'));
    const glb = hterrVersGlb(octetsHterr, { ox, oy, oz, largeur, profondeur, hauteur });
    const nomGlb = `${nomDeLaCopie(fichier).replace(/\.[^.]+$/, '')}_${terrains.length}.glb`;
    const chemin = `Medias/terrains/${nomGlb}`;
    ressourcesGenerees.set(chemin, contenuBinaire(Buffer.from(glb).toString('base64')));
    terrains.push({
      fichier: chemin,
      position: positionVersUnreal(ox, oy, oz),
      largeur,
      profondeur,
      hauteur,
      ...(materiau ? { materiau } : {}),
      ...(materiauPente ? { materiauPente } : {}),
      ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
    });
  };

  const traiterFormeHscene = (fh: FormeHscene): void => {
    compter(1 + (fh.g === 'mods' ? fh.src?.length ?? 0 : 0));
    const x = fh.x ?? 0;
    const y = fh.y ?? 0;
    const z = fh.z ?? 0;
    const ec = fh.e ?? 1;
    const rot = rotationVersUnreal(fh.rx ?? 0, fh.ry ?? 0, fh.rz ?? 0);
    switch (fh.g) {
      case 'cube':
        formes.push({
          genre: 'cube',
          position: positionVersUnreal(x, y, z),
          rotation: rot,
          echelle: echelleBoiteVersUnreal((fh.l ?? 1) * ec, (fh.h ?? 1) * ec, (fh.p ?? 1) * ec),
          ...(fh.mat ? { materiau: fh.mat } : {}),
          ...(fh.c ? { couleur: couleurVersLineaire(fh.c) } : {}),
          ...(fh.so ? { sansOmbre: true } : {}),
        });
        return;
      case 'sphere':
        formes.push({
          genre: 'sphere',
          position: positionVersUnreal(x, y, z),
          rotation: rot,
          echelle: echelleSphereVersUnreal((fh.r ?? 0.5) * ec),
          ...(fh.mat ? { materiau: fh.mat } : {}),
          ...(fh.c ? { couleur: couleurVersLineaire(fh.c) } : {}),
          ...(fh.so ? { sansOmbre: true } : {}),
        });
        return;
      case 'plan':
        formes.push({
          genre: 'plan',
          position: positionVersUnreal(x, y, z),
          rotation: rot,
          echelle: echellePlanVersUnreal((fh.l ?? 10) * ec, (fh.p ?? fh.h ?? 10) * ec),
          ...(fh.mat ? { materiau: fh.mat } : {}),
          ...(fh.c ? { couleur: couleurVersLineaire(fh.c) } : {}),
          ...(fh.so ? { sansOmbre: true } : {}),
        });
        return;
      case 'mod': {
        const src = resoudreModeleHscene(fh.m);
        if (!src) return;
        const vers = enregistrerCopie3d(src, 'modeles');
        if (!vers) return;
        const lointainSrc = resoudreModeleHscene(fh.ml);
        const lointain = lointainSrc ? enregistrerCopie3d(lointainSrc, 'modeles') : undefined;
        formes.push({
          genre: 'modele',
          fichier: vers,
          position: positionVersUnreal(x, y, z),
          rotation: rot,
          echelle: { x: ec, y: ec, z: ec },
          ...(fh.so ? { sansOmbre: true } : {}),
          ...(lointain ? { modeleLointain: lointain, distanceLointain: fh.dl ?? 80 } : {}),
        });
        return;
      }
      case 'mods': {
        const src = resoudreModeleHscene(fh.m);
        if (!src) return;
        const vers = enregistrerCopie3d(src, 'modeles');
        if (!vers) return;
        const lointainSrc = resoudreModeleHscene(fh.ml);
        const lointain = lointainSrc ? enregistrerCopie3d(lointainSrc, 'modeles') : undefined;
        const transformations = (fh.src ?? []).map(([ix, iy, iz, irx, iry, irz, iec]) => ({
          position: positionVersUnreal(ix, iy, iz),
          rotation: rotationVersUnreal(irx, iry, irz),
          echelle: { x: iec, y: iec, z: iec },
        }));
        if (transformations.length > 0) {
          instances.push({
            fichier: vers,
            portee: fh.pt ?? 200,
            ...(lointain ? { modeleLointain: lointain, distanceLointain: fh.dl ?? 80 } : {}),
            ...(fh.so ? { sansOmbre: true } : {}),
            transformations,
          });
        }
        return;
      }
      case 'terrain': {
        if (fh.hf) {
          ajouterTerrain(fh.hf, x, y, z, fh.l ?? 100, fh.p ?? 100, fh.h ?? 20, fh.mat, fh.mp, fh.c);
        }
        return;
      }
      case 'lum':
        lumieres.push({
          genre: 'point',
          position: positionVersUnreal(x, y, z),
          intensite: fh.i ?? 1,
          portee: fh.p ?? 10,
          ...(fh.c ? { couleur: couleurVersLineaire(fh.c) } : {}),
        });
        return;
    }
  };

  const traiterForme = (f: FormeRI, envLocal: Map<string, ValeurStatique>): void => {
    if (typeof f.ligne === 'number') ligneCourante = f.ligne;
    compter();
    const x = nombreStatique(f.x, envLocal, 0);
    const y = nombreStatique(f.y, envLocal, 0);
    const z = nombreStatique(f.z, envLocal, 0);
    const rot3 = tripletStatique(f.rotation3, envLocal, [0, 0, 0]);
    const echelle = nombreStatique(f.echelle, envLocal, 1);
    const couleurHex = texteStatique(f.couleur, envLocal);

    switch (f.genre) {
      case 'vue': {
        const focale = f.focale ? nombreStatique(f.focale, envLocal, 35) : undefined;
        const ouverture = f.ouverture ? nombreStatique(f.ouverture, envLocal, 2.8) : undefined;
        const champ = focale !== undefined ? focaleEnChamp(focale) : nombreStatique(f.champ, envLocal, 60);
        const cible = tripletStatique(f.cible, envLocal, [0, 0, 0]);
        cameraOeil = [x, y, z];
        camera = {
          position: positionVersUnreal(x, y, z),
          rotation: rotateurRegardVersUnreal([x, y, z], cible),
          champ,
          ...(focale !== undefined ? { focale } : {}),
          ...(ouverture !== undefined ? { ouverture } : {}),
        };
        return;
      }
      case 'poursuite': {
        const focale = f.focale ? nombreStatique(f.focale, envLocal, 35) : undefined;
        const ouverture = f.ouverture ? nombreStatique(f.ouverture, envLocal, 2.8) : undefined;
        const champ = focale !== undefined ? focaleEnChamp(focale) : nombreStatique(f.champ, envLocal, 60);
        // Caméra qui suit une fiche : position initiale approchée derrière la fiche (logique dynamique en U6).
        const suivi = evaluerValeur(f.suivi, envLocal);
        const dist = nombreStatique(f.distance, envLocal, 6);
        const sx = suivi && typeof suivi === 'object' && !Array.isArray(suivi) && typeof suivi.x === 'number' ? suivi.x : 0;
        const pieds = suivi && typeof suivi === 'object' && !Array.isArray(suivi) && typeof suivi.y === 'number' ? suivi.y : 0;
        // Un personnage suivi : la caméra vise le haut de son corps.
        const sy = pieds + nombreStatique(f.cible?.[1], envLocal, 0);
        const sz = suivi && typeof suivi === 'object' && !Array.isArray(suivi) && typeof suivi.z === 'number' ? suivi.z : 0;
        const oeil: [number, number, number] = [sx, sy + dist / 3, sz + dist];
        cameraOeil = oeil;
        camera = {
          position: positionVersUnreal(oeil[0], oeil[1], oeil[2]),
          rotation: rotateurRegardVersUnreal(oeil, [sx, sy, sz]),
          champ,
          ...(focale !== undefined ? { focale } : {}),
          ...(ouverture !== undefined ? { ouverture } : {}),
        };
        return;
      }
      case 'miseAuPoint': {
        const flou = Math.max(0, Math.min(1, nombreStatique(f.flou, envLocal, 0.5)));
        if (f.suivi) {
          const suivi = evaluerValeur(f.suivi, envLocal);
          if (suivi && typeof suivi === 'object' && !Array.isArray(suivi)) {
            const sx = typeof suivi.x === 'number' ? suivi.x : 0;
            const sy = typeof suivi.y === 'number' ? suivi.y : 0;
            const sz = typeof suivi.z === 'number' ? suivi.z : 0;
            miseAuPointBrute = { suivi: [sx, sy, sz], flou };
          }
        } else if (f.distance) {
          miseAuPointBrute = { distance: Math.max(0.1, nombreStatique(f.distance, envLocal, 10)), flou };
        }
        return;
      }
      case 'cube': {
        const l = nombreStatique(f.largeur, envLocal, 1) * echelle;
        const h = nombreStatique(f.hauteur, envLocal, 1) * echelle;
        const p = nombreStatique(f.profondeur, envLocal, 1) * echelle;
        formes.push({
          genre: 'cube',
          position: positionVersUnreal(x, y, z),
          rotation: rotationVersUnreal(rot3[0], rot3[1], rot3[2]),
          echelle: echelleBoiteVersUnreal(l, h, p),
          ...(f.materiau ? { materiau: f.materiau } : {}),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
          ...(f.sansOmbre ? { sansOmbre: true } : {}),
          ...(f.ancre ? { ancre: f.ancre } : {}),
        });
        return;
      }
      case 'sphere': {
        const r = nombreStatique(f.rayon, envLocal, 0.5) * echelle;
        formes.push({
          genre: 'sphere',
          position: positionVersUnreal(x, y, z),
          rotation: rotationVersUnreal(rot3[0], rot3[1], rot3[2]),
          echelle: echelleSphereVersUnreal(r),
          ...(f.materiau ? { materiau: f.materiau } : {}),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
          ...(f.sansOmbre ? { sansOmbre: true } : {}),
          ...(f.ancre ? { ancre: f.ancre } : {}),
        });
        return;
      }
      case 'plan': {
        const l = nombreStatique(f.largeur, envLocal, 10) * echelle;
        const p = nombreStatique(f.profondeur ?? f.hauteur, envLocal, 10) * echelle;
        formes.push({
          genre: 'plan',
          position: positionVersUnreal(x, y, z),
          rotation: rotationVersUnreal(rot3[0], rot3[1], rot3[2]),
          echelle: echellePlanVersUnreal(l, p),
          ...(f.materiau ? { materiau: f.materiau } : {}),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
          ...(f.sansOmbre ? { sansOmbre: true } : {}),
          ...(f.ancre ? { ancre: f.ancre } : {}),
        });
        return;
      }
      case 'eau': {
        const l = nombreStatique(f.largeur, envLocal, 10) * echelle;
        const p = nombreStatique(f.profondeur ?? f.hauteur, envLocal, 10) * echelle;
        eaux.push({
          position: positionVersUnreal(x, y, z),
          rotation: rotationVersUnreal(rot3[0], rot3[1], rot3[2]),
          echelle: echellePlanVersUnreal(l, p),
          couleur: couleurVersLineaire(couleurHex ?? '#2f6f73'),
          vagues: Math.max(0, Math.min(1, nombreStatique(f.vagues, envLocal, 0.15))),
        });
        return;
      }
      case 'reflets': {
        const l = Math.max(0.5, nombreStatique(f.largeur, envLocal, 10));
        const h = Math.max(0.5, nombreStatique(f.hauteur, envLocal, 4));
        const p = Math.max(0.5, nombreStatique(f.profondeur, envLocal, 10));
        reflets.push({
          position: positionVersUnreal(x, y, z),
          echelle: echelleBoiteVersUnreal(l, h, p),
          largeur: l,
          hauteur: h,
          profondeur: p,
        });
        return;
      }
      case 'terrain': {
        if (!f.fichier) return;
        const l = Math.max(1, nombreStatique(f.largeur, envLocal, 100));
        const p = Math.max(1, nombreStatique(f.profondeur, envLocal, 100));
        const h = Math.max(0.1, nombreStatique(f.hauteur, envLocal, 20));
        ajouterTerrain(f.fichier, x, y, z, l, p, h, f.materiau, f.materiauPente, couleurHex);
        return;
      }
      case 'modele': {
        if (!f.fichier) return;
        const vers = enregistrerCopie3d(f.fichier, 'modeles');
        if (!vers) return;
        const lointain = f.modeleLointain ? enregistrerCopie3d(f.modeleLointain, 'modeles') : undefined;
        formes.push({
          genre: 'modele',
          fichier: vers,
          position: positionVersUnreal(x, y, z),
          rotation: rotationVersUnreal(rot3[0], rot3[1], rot3[2]),
          echelle: { x: echelle, y: echelle, z: echelle },
          ...(f.materiau ? { materiau: f.materiau } : {}),
          ...(f.sansOmbre ? { sansOmbre: true } : {}),
          ...(f.feuillage ? { feuillage: true } : {}),
          ...(lointain ? { modeleLointain: lointain, distanceLointain: nombreStatique(f.distanceLointain, envLocal, 80) } : {}),
          ...(f.ancre ? { ancre: f.ancre } : {}),
        });
        return;
      }
      case 'modeles': {
        if (!f.fichier) return;
        const vers = enregistrerCopie3d(f.fichier, 'modeles');
        if (!vers) return;
        const lointain = f.modeleLointain ? enregistrerCopie3d(f.modeleLointain, 'modeles') : undefined;
        const portee = Math.max(5, nombreStatique(f.portee, envLocal, 200));
        const source = evaluerValeur(f.sourceInstances, envLocal);
        const transformations: InstanceUnrealJson['transformations'] = [];
        if (Array.isArray(source)) {
          compter(source.length);
          for (const item of source) {
            if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
            const ix = typeof item.x === 'number' ? item.x : 0;
            const iy = typeof item.y === 'number' ? item.y : 0;
            const iz = typeof item.z === 'number' ? item.z : 0;
            const irx = typeof item.rx === 'number' ? item.rx : 0;
            const iry = typeof item.ry === 'number' ? item.ry : typeof item.rotation === 'number' ? item.rotation : 0;
            const irz = typeof item.rz === 'number' ? item.rz : 0;
            const iec = typeof item.echelle === 'number' ? item.echelle : 1;
            transformations.push({
              position: positionVersUnreal(ix, iy, iz),
              rotation: rotationVersUnreal(irx, iry, irz),
              echelle: { x: iec, y: iec, z: iec },
            });
          }
        }
        instances.push({
          fichier: vers,
          portee,
          ...(lointain ? { modeleLointain: lointain, distanceLointain: nombreStatique(f.distanceLointain, envLocal, 80) } : {}),
          ...(f.feuillage ? { feuillage: true } : {}),
          ...(f.sansOmbre ? { sansOmbre: true } : {}),
          transformations,
        });
        return;
      }
      case 'morceau': {
        if (!f.fichier) return;
        const info = options.medias?.get(f.fichier);
        if (!info || info.genre !== 'morceau' || info.contenu === undefined) return;
        try {
          const contenu = lireHscene(Uint8Array.from(Buffer.from(info.contenu, 'base64')), f.fichier);
          for (const fh of contenu.formes) traiterFormeHscene(fh);
        } catch {
          // Un morceau illisible est déjà signalé par la commande.
        }
        return;
      }
      case 'zone': {
        if (f.corps) parcourir(f.corps, envLocal);
        return;
      }
      case 'soleil': {
        const dir = tripletStatique(f.direction, envLocal, [0.5, -1, -0.5]);
        lumieres.push({
          genre: 'soleil',
          rotation: rotateurDirectionVersUnreal(dir),
          intensite: nombreStatique(f.intensite, envLocal, 3),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
          ombres: Boolean(f.ombres ?? true),
          ...(f.porteeOmbres ? { porteeOmbres: Math.max(5, nombreStatique(f.porteeOmbres, envLocal, 60)) } : {}),
        });
        return;
      }
      case 'lumiere': {
        lumieres.push({
          genre: 'point',
          position: positionVersUnreal(x, y, z),
          intensite: nombreStatique(f.intensite, envLocal, 1),
          portee: nombreStatique(f.portee, envLocal, 10),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
        });
        return;
      }
      case 'projecteur': {
        const cible = tripletStatique(f.cible, envLocal, [x, y - 1, z]);
        const angle = Math.max(5, Math.min(170, nombreStatique(f.angle, envLocal, 45)));
        lumieres.push({
          genre: 'projecteur',
          position: positionVersUnreal(x, y, z),
          rotation: rotateurRegardVersUnreal([x, y, z], cible),
          angle,
          intensite: Math.max(0, nombreStatique(f.intensite, envLocal, 10)),
          portee: Math.max(0.1, nombreStatique(f.portee, envLocal, 15)),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
          ombres: Boolean(f.ombres),
        });
        return;
      }
      case 'panneau': {
        const cible = tripletStatique(f.cible, envLocal, [x, y - 1, z]);
        lumieres.push({
          genre: 'panneau',
          position: positionVersUnreal(x, y, z),
          rotation: rotateurRegardVersUnreal([x, y, z], cible),
          largeur: Math.max(0.05, nombreStatique(f.largeur, envLocal, 2)),
          hauteur: Math.max(0.05, nombreStatique(f.hauteur, envLocal, 1)),
          intensite: Math.max(0, nombreStatique(f.intensite, envLocal, 8)),
          portee: Math.max(0.1, nombreStatique(f.portee, envLocal, 15)),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
          ombres: Boolean(f.ombres),
        });
        return;
      }
      case 'ambiante': {
        lumieres.push({
          genre: 'ambiante',
          intensite: nombreStatique(f.intensite, envLocal, 0.25),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
        });
        return;
      }
      case 'ciel': {
        const image = f.fichier ? enregistrerCopie3d(f.fichier, 'ciels') : undefined;
        const heure = f.heure ? nombreStatique(f.heure, envLocal, 12) : undefined;
        let soleilRotation: RotateurUnreal | undefined;
        let soleilIntensite: number | undefined;
        if (heure !== undefined) {
          const h = ((heure % 24) + 24) % 24;
          const a = ((h - 6) / 12) * Math.PI;
          const vx = Math.cos(a);
          const vy = Math.sin(a);
          const vz = -0.35;
          soleilRotation = rotateurDirectionVersUnreal([-vx, -vy, -vz]);
          const sh = vy / Math.hypot(vx, vy, vz);
          soleilIntensite = 3.2 * Math.max(0, Math.min(1, (sh + 0.03) / 0.25));
        }
        ciel = {
          ...(heure !== undefined ? { heure, soleilRotation, soleilIntensite } : {}),
          ...(f.nuages ? { nuages: nombreStatique(f.nuages, envLocal, 0) } : {}),
          ...(image ? { image } : {}),
        };
        return;
      }
      case 'brouillard': {
        brouillard = {
          debut: nombreStatique(f.debut, envLocal, 20),
          fin: nombreStatique(f.fin, envLocal, 150),
          ...(couleurHex ? { couleur: couleurVersLineaire(couleurHex) } : {}),
          ...(f.rayons ? { rayons: true } : {}),
        };
        return;
      }
      default: {
        if (!genresAvertis.has(f.genre)) {
          genresAvertis.add(f.genre);
          diagnostics.push({
            gravite: 'avertissement',
            ligne: f.ligne,
            message: `« ${f.genre} » n'est pas encore traduit pour Unreal : la scène est assemblée sans cet élément.`,
          });
        }
      }
    }
  };

  const parcourir = (noeuds: NoeudVue[], envLocal: Map<string, ValeurStatique>): void => {
    for (const n of noeuds) {
      // Un jeu : le niveau ne reçoit que ce qui est écrit en toutes lettres au premier niveau de la scène (et la caméra
      // de départ) ; le reste est placé par le module C++ du jeu, à chaque image.
      if (jeuInteractif && (n.type !== 'forme' || !(formeFixeUnreal(n as FormeRI) || ['vue', 'poursuite'].includes((n as FormeRI).genre)))) continue;
      if (n.type === 'forme') {
        traiterForme(n as FormeRI, envLocal);
      } else if (n.type === 'repetition') {
        const liste = evaluerValeur(n.liste, envLocal);
        if (Array.isArray(liste)) {
          if (typeof n.ligne === 'number') ligneCourante = n.ligne;
          for (const el of liste) {
            compter();
            const copie = new Map(envLocal);
            copie.set(n.variable, el);
            parcourir(n.corps, copie);
          }
        }
      } else if (n.type === 'condition') {
        parcourir(n.alors, envLocal);
      }
    }
  };

  try {
    parcourir(scene.corps, env);
  } catch (e) {
    if (!(e instanceof SceneDemesuree)) throw e;
    const milliers = new Intl.NumberFormat('fr-FR').format(ELEMENTS_MAX_SCENE_UNREAL);
    diagnostics.push({
      gravite: 'erreur',
      ligne: e.ligne,
      message: `la scène « ${scene.nom} » pose plus de ${milliers} éléments (formes, instances de modèles, tours de boucle ; un terrain compte pour ${POIDS_TERRAIN_UNREAL}) : Unreal reçoit chacun en toutes lettres. Raccourcissez les listes des boucles « pour chaque », ou partagez la scène en plusieurs fichiers.`,
    });
  }

  if (miseAuPointBrute) {
    const distMetres =
      miseAuPointBrute.distance !== undefined
        ? miseAuPointBrute.distance
        : miseAuPointBrute.suivi
          ? Math.max(
              0.1,
              Math.hypot(
                miseAuPointBrute.suivi[0] - cameraOeil[0],
                miseAuPointBrute.suivi[1] - cameraOeil[1],
                miseAuPointBrute.suivi[2] - cameraOeil[2],
              ),
            )
          : 10;
    camera.miseAuPoint = {
      distanceCm: Math.round(distMetres * 100 * 100) / 100,
      flou: miseAuPointBrute.flou,
    };
  }

  let reglagesRealiste: ReglagesRealisteUnrealJson | undefined;
  if (scene.realiste) {
    reglagesRealiste = {
      ...(scene.realiste.exposition !== undefined ? { exposition: scene.realiste.exposition } : {}),
      ...(scene.realiste.halo !== undefined ? { halo: scene.realiste.halo } : {}),
      ...(scene.realiste.sansHalo ? { sansHalo: true } : {}),
      ...(scene.realiste.sansContact ? { sansContact: true } : {}),
    };
    if (scene.realiste.etalonnage) {
      const infoLut = options.medias?.get(scene.realiste.etalonnage.fichier);
      if (infoLut && infoLut.genre === 'etalonnage' && infoLut.contenu !== undefined) {
        const octetsHlut = Uint8Array.from(Buffer.from(infoLut.contenu, 'base64'));
        const pngLut = hlutVersLutPng256x16(octetsHlut);
        const nomPng = `${nomDeLaCopie(scene.realiste.etalonnage.fichier).replace(/\.[^.]+$/, '')}.png`;
        const cheminLut = `Medias/etalonnages/${nomPng}`;
        ressourcesGenerees.set(cheminLut, contenuBinaire(Buffer.from(pngLut).toString('base64')));
        reglagesRealiste.etalonnage = { image: cheminLut, force: scene.realiste.etalonnage.force };
      }
    }
  }

  const vent = scene.vent
    ? {
        rotation: rotateurDirectionVersUnreal([scene.vent.x, 0, scene.vent.z]),
        force: scene.vent.force,
        x: scene.vent.x,
        z: scene.vent.z,
      }
    : undefined;

  return {
    donnees: {
      version: 2,
      carte,
      scene: {
        nom: scene.nom,
        titre,
        description,
        largeur: Math.round(scene.largeur),
        hauteur: Math.round(scene.hauteur),
        ...(fond ? { fond } : {}),
        realiste: Boolean(scene.realiste),
        ...(reglagesRealiste ? { reglagesRealiste } : {}),
        lumiereIndirecte: Boolean(scene.indirecte),
        ...(scene.indirecte?.suitLeSoleil ? { lumiereIndirecteSuitSoleil: true } : {}),
        ...(vent ? { vent } : {}),
      },
      camera,
      materiaux: extraireMateriaux(scene.materiaux, env),
      formes,
      lumieres,
      reflets,
      eaux,
      terrains,
      instances,
      ...(ciel ? { ciel } : {}),
      ...(brouillard ? { brouillard } : {}),
    },
    copies3d,
    diagnostics,
  };
}

// ─── Fichiers de configuration, scripts et documentation ─────────────────

function fichierUproject(description: string, jeu?: { Modules: object[]; Plugins: { Name: string; Enabled: boolean }[] }): string {
  const contenu = {
    FileVersion: 3,
    EngineAssociation: VERSION_UNREAL,
    Category: '',
    Description: description,
    Modules: jeu?.Modules ?? [],
    Plugins: [
      ...(jeu?.Plugins ?? []),
      { Name: 'PythonScriptPlugin', Enabled: true, TargetAllowList: ['Editor'] },
      { Name: 'EditorScriptingUtilities', Enabled: true },
      { Name: 'Interchange', Enabled: true },
      { Name: 'InterchangeEditor', Enabled: true },
      { Name: 'LevelSequenceEditor', Enabled: true },
      { Name: 'SequencerScripting', Enabled: true },
      { Name: 'MovieRenderPipeline', Enabled: true },
    ],
  };
  return `${JSON.stringify(contenu, null, 2)}\n`;
}

function defaultEngineIni(scene: SceneRI, jeu?: { carte: string[]; sections: string[] }, empaquetage: string[] = []): string {
  return [
    `; Produit par Humalis : réglages du moteur Unreal Engine ${VERSION_UNREAL} (Lumen, Nanite, Virtual Shadow Maps, SM6).`,
    '',
    '[/Script/PythonScriptPlugin.PythonScriptPluginSettings]',
    'bRemoteExecution=False',
    'bDeveloperMode=False',
    'bIsolateInterpreterEnvironment=True',
    'bRunPipInstallOnStartup=False',
    'bOfflineOnly=True',
    '',
    // Le bus de messages de l'éditeur (UDP, réseau local) accepte des commandes de console : fermé pour ce projet.
    '[/Script/UdpMessaging.UdpMessagingSettings]',
    'EnableTransport=False',
    'EnableTunnel=False',
    '',
    '[/Script/EngineSettings.GameMapsSettings]',
    'GameDefaultMap=/Game/Cartes/Principale.Principale',
    'EditorStartupMap=/Game/Cartes/Principale.Principale',
    'ServerDefaultMap=/Game/Cartes/Principale.Principale',
    ...(jeu?.carte ?? []),
    '',
    ...(jeu?.sections ?? []),
    '[/Script/Engine.RendererSettings]',
    'r.AllowStaticLighting=False',
    'r.DynamicGlobalIlluminationMethod=1',
    'r.ReflectionMethod=1',
    'r.GenerateMeshDistanceFields=True',
    'r.Shadow.Virtual.Enable=1',
    'r.Nanite.ProjectEnabled=True',
    'r.SupportSkyAtmosphereAffectsHeightFog=True',
    ...(scene.realiste ? ['r.DefaultFeature.AutoExposure.ExtendDefaultLuminanceRange=True'] : []),
    '',
    '[/Script/MacTargetPlatform.MacTargetSettings]',
    '-TargetedRHIs=SF_METAL_SM5',
    '+TargetedRHIs=SF_METAL_SM6',
    '',
    '[/Script/WindowsTargetPlatform.WindowsTargetSettings]',
    'DefaultGraphicsRHI=DefaultGraphicsRHI_DX12',
    '-D3D12TargetedShaderFormats=PCD3D_SM5',
    '+D3D12TargetedShaderFormats=PCD3D_SM6',
    '',
    '[/Script/LinuxTargetPlatform.LinuxTargetSettings]',
    '-TargetedRHIs=SF_VULKAN_SM5',
    '+TargetedRHIs=SF_VULKAN_SM6',
    '',
    ...empaquetage,
  ].join('\n');
}

function defaultGameIni(titre: string, description: string, jeu = false): string {
  return [
    '; Produit par Humalis : identité du projet Unreal Engine.',
    '',
    '[/Script/EngineSettings.GeneralProjectSettings]',
    `ProjectName=${valeurIni(titre)}`,
    `Description=${valeurIni(description)}`,
    '',
    // L'empaquetage cuit toutes les cartes du projet ; un jeu, aussi ce qu'il charge par son nom.
    '[/Script/UnrealEd.ProjectPackagingSettings]',
    CARTES_A_CUIRE_INI,
    ...(jeu ? DOSSIERS_DU_JEU_INI.slice(1) : ['']),
  ].join('\n');
}

function defaultEditorIni(): string {
  return [
    '; Produit par Humalis : réglages de l\'éditeur (Python d\'éditeur activé).',
    '',
    '[/Script/PythonScriptPlugin.PythonScriptPluginSettings]',
    'bDeveloperMode=False',
    '',
  ].join('\n');
}

function scriptConstruireSh(nomProjet: string, jeu = false): string {
  return `#!/bin/sh
# Produit par Humalis (cible unreal) : assemble le niveau /Game/Cartes/Principale dans Unreal Engine ${VERSION_UNREAL}.
# Option --apercu : rend ensuite une image hors écran dans Rendus/apercu.png (sans fenêtre).
set -eu

ICI=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJET="$ICI/${nomProjet}.uproject"
${GARDE_CHEMIN_UNREAL_SH}

trouver_editeur() {
  if [ -n "\${HUMALIS_UNREAL:-}" ]; then
    if [ -f "$HUMALIS_UNREAL" ] && [ -x "$HUMALIS_UNREAL" ]; then
      printf '%s\n' "$HUMALIS_UNREAL"
      return 0
    fi
    for c in "$HUMALIS_UNREAL/Engine/Binaries/Mac/UnrealEditor-Cmd" "$HUMALIS_UNREAL/Engine/Binaries/Linux/UnrealEditor-Cmd"; do
      if [ -x "$c" ]; then
        printf '%s\n' "$c"
        return 0
      fi
    done
  fi
  if command -v UnrealEditor-Cmd >/dev/null 2>&1; then
    command -v UnrealEditor-Cmd
    return 0
  fi
  RACINE_COMPTES=$(dirname -- "$HOME")
  for c in \\
    "$RACINE_COMPTES/Shared/Epic Games/UE_${VERSION_UNREAL}/Engine/Binaries/Mac/UnrealEditor-Cmd" \\
    "/Applications/Epic Games/UE_${VERSION_UNREAL}/Engine/Binaries/Mac/UnrealEditor-Cmd" \\
    "/opt/UnrealEngine/UE_${VERSION_UNREAL}/Engine/Binaries/Linux/UnrealEditor-Cmd"; do
    if [ -x "$c" ]; then
      printf '%s\n' "$c"
      return 0
    fi
  done
  return 1
}

EDITEUR=$(trouver_editeur) || {
  echo "Unreal Engine ${VERSION_UNREAL} introuvable. Indiquez le chemin de UnrealEditor-Cmd dans HUMALIS_UNREAL." >&2
  exit 1
}

${jeu ? compilerModuleSh(nomProjet) : ''}"$EDITEUR" "$PROJET" -run=pythonscript -script="$ICI/Scripts/construire_projet.py" -Unattended -NoSplash ${OPTIONS_UNREAL_FERMEES_SH}
${jeu ? `"$EDITEUR" "$PROJET" -run=pythonscript -script="$ICI/Scripts/construire_jeu.py" -Unattended -NoSplash ${OPTIONS_UNREAL_FERMEES_SH}\n` : ''}
if [ "\${1:-}" = "--apercu" ]; then
  APERCU="\${HUMALIS_CAPTURE_SORTIE:-$ICI/Rendus/apercu.png}"
  rm -f -- "$APERCU"
  "$EDITEUR" "$PROJET" -Unattended -NoSplash ${OPTIONS_UNREAL_FERMEES_SH} -RenderOffScreen -ExecutePythonScript="$ICI/Scripts/capturer_apercu.py"
  if [ ! -s "$APERCU" ]; then
    echo "L'aperçu n'a pas pu être enregistré : le journal ci-dessus dit pourquoi." >&2
    exit 1
  fi
fi
`;
}

function scriptConstruirePs1(nomProjet: string, jeu = false): string {
  return `# Produit par Humalis (cible unreal) : assemble le niveau /Game/Cartes/Principale dans Unreal Engine ${VERSION_UNREAL}.
# Option -Apercu : rend ensuite une image hors écran dans Rendus\\apercu.png (sans fenêtre).
param(
  [switch]$Apercu
)
$ErrorActionPreference = 'Stop'
$Ici = Split-Path -Parent $MyInvocation.MyCommand.Path
$Projet = Join-Path $Ici '${nomProjet}.uproject'
${GARDE_CHEMIN_UNREAL_PS1}

function Trouver-Editeur {
  if ($env:HUMALIS_UNREAL) {
    if (Test-Path -LiteralPath $env:HUMALIS_UNREAL -PathType Leaf) { return $env:HUMALIS_UNREAL }
    $cand = Join-Path $env:HUMALIS_UNREAL 'Engine\\Binaries\\Win64\\UnrealEditor-Cmd.exe'
    if (Test-Path -LiteralPath $cand -PathType Leaf) { return $cand }
  }
  $cmd = Get-Command 'UnrealEditor-Cmd.exe' -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $std = Join-Path $env:ProgramFiles 'Epic Games\\UE_${VERSION_UNREAL}\\Engine\\Binaries\\Win64\\UnrealEditor-Cmd.exe'
  if (Test-Path -LiteralPath $std -PathType Leaf) { return $std }
  throw 'Unreal Engine ${VERSION_UNREAL} introuvable. Indiquez le chemin dans HUMALIS_UNREAL.'
}

$Editeur = Trouver-Editeur
${jeu ? compilerModulePs1(nomProjet) : ''}$Script = Join-Path $Ici 'Scripts\\construire_projet.py'
& $Editeur $Projet '-run=pythonscript' "-script=$Script" '-Unattended' '-NoSplash' ${OPTIONS_UNREAL_FERMEES_PS1}
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
${jeu ? "$ScriptJeu = Join-Path $Ici 'Scripts\\\\construire_jeu.py'\n& $Editeur $Projet '-run=pythonscript' \"-script=$ScriptJeu\" '-Unattended' '-NoSplash' " + OPTIONS_UNREAL_FERMEES_PS1 + "\nif ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }\n" : ''}
if ($Apercu) {
  $ScriptCapture = Join-Path $Ici 'Scripts\\capturer_apercu.py'
  $Image = if ($env:HUMALIS_CAPTURE_SORTIE) { $env:HUMALIS_CAPTURE_SORTIE } else { Join-Path $Ici 'Rendus\\apercu.png' }
  if (Test-Path -LiteralPath $Image -PathType Leaf) { Remove-Item -LiteralPath $Image -Force }
  & $Editeur $Projet '-Unattended' '-NoSplash' ${OPTIONS_UNREAL_FERMEES_PS1} '-RenderOffScreen' "-ExecutePythonScript=$ScriptCapture"
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
  if (-not (Test-Path -LiteralPath $Image -PathType Leaf)) { throw "L'aperçu n'a pas pu être enregistré : le journal ci-dessus dit pourquoi." }
}
`;
}

function lisezmoi(options: OptionsUnreal, nomProjet: string, scene: SceneRI): string {
  return `# ${nomProjet} — projet Unreal Engine ${VERSION_UNREAL}

Produit par Humalis depuis \`${options.source}\` (\`humalis compile ${options.source} --cible unreal --sortie …\`).

## Ouvrir et assembler le niveau

Il faut **Unreal Engine ${VERSION_UNREAL}** ou plus récent (aucun code C++ ni compilateur Xcode/Visual Studio n'est nécessaire pour ce projet de mise en scène).

- **Assembler le niveau en ligne de commande (sans fenêtre)** :
  - macOS / Linux : \`sh construire.sh\` (ou \`sh construire.sh --apercu\` pour enregistrer aussi un rendu hors écran dans \`Rendus/apercu.png\`).
  - Windows : \`.\\construire.ps1\` (ou \`.\\construire.ps1 -Apercu\`).
  - Si Unreal n'est pas à son emplacement standard, indiquez son dossier ou \`UnrealEditor-Cmd\` dans la variable d'environnement \`HUMALIS_UNREAL\`.
- **Ouvrir dans l'éditeur** : double-cliquez sur \`${nomProjet}.uproject\` (ou ouvrez-le depuis Epic Games Launcher). Le niveau principal est \`/Game/Cartes/Principale\`.

## Ce que contient le projet

- \`${nomProjet}.uproject\` : descripteur Unreal Engine ${VERSION_UNREAL}, sans module C++, avec les plugins \`PythonScriptPlugin\`, \`EditorScriptingUtilities\` et \`Interchange\`.
- \`Config/DefaultEngine.ini\` : éclairage global et reflets **Lumen**, géométrie virtualisée **Nanite**, ombres **Virtual Shadow Maps**, Shader Model 6 (Metal SM6 sur macOS, DirectX 12 SM6 sur Windows, Vulkan SM6 sur Linux).
- \`Config/BuildConfiguration.xml\` : réglage facultatif pour un ordinateur qui a peu de mémoire (deux fichiers C++ à la fois) ; pour l'employer aussi depuis l'éditeur, copiez-le dans \`~/.config/Unreal Engine/UnrealBuildTool/\`, ou \`%APPDATA%\\Unreal Engine\\UnrealBuildTool\\\` sous Windows.
- \`Scripts/donnees_scene.json\` : scène « ${scene.nom} » (${Math.round(scene.largeur)} × ${Math.round(scene.hauteur)}) déjà convertie dans le repère d'Unreal Engine (centimètres, Z vers le haut, main gauche).
- \`Scripts/construire_projet.py\` : script Python d'éditeur qui importe les modèles glTF via Interchange, crée les matériaux de base et assemble \`/Game/Cartes/Principale.umap\`.
- \`Scripts/capturer_apercu.py\` : capture hors écran (\`-RenderOffScreen\`) de la caméra de la scène vers \`Rendus/apercu.png\`.
- \`Scripts/construire_sequences.py\` et \`Scripts/rendre_sequence.py\` (si le fichier contient un bloc \`sequence\`) : assemblent les actifs \`ULevelSequence\` dans \`/Game/Sequences/\` et pilotent Movie Render Queue hors écran (\`apercu\`, \`haute\`, \`cinema\`, \`photo\` Path Tracer).
- \`filmer.sh\` et \`filmer.ps1\` (si le fichier contient un bloc \`sequence\`) : rendent la séquence hors écran puis encodent en \`.mp4\` (H.264) ou \`.mov\` (ProRes) via FFmpeg (ou gardent les PNG avec \`images\`).
- \`Medias/\` : modèles \`.glb\`/\`.gltf\`, textures et musiques recopiés depuis le projet Humalis.

## Licence d'Unreal Engine (Epic Games)

Unreal Engine n'est **pas** un logiciel libre (contrairement à Godot, sous licence MIT) : il est distribué sous la **licence propriétaire d'Epic Games (CLUF Unreal Engine)** — voir \`unrealengine.com/license\` :

- **Gratuit** en dessous d'**1 million de dollars** de recettes brutes.
- **Jeux et applications interactives** : **5 % de redevance** au-delà d'1 M$ de recettes brutes par produit (exemptions possibles sur l'Epic Games Store).
- **Usages hors jeu (film, vidéo linéaire, architecture, automobile, diffusion)** : **1 850 $/poste/an** uniquement si le chiffre d'affaires annuel brut de l'entreprise (et de son groupe) dépasse **1 M$** ; **gratuit en dessous**, sans redevance sur les vidéos.

Unreal Engine n'est jamais imposé par Humalis : le même fichier \`${options.source}\` reste compilable vers \`--cible web\`, \`--cible godot\`, \`--cible apple\`, \`--cible android\` et \`--cible windows\`.

## Ce que la cible traduit

Les niveaux 3d (primitives, modèles glTF par Interchange avec Nanite automatique, matériaux PBR complets y compris vernis, translucidité et verre, caméra et mise au point, projecteurs \`ASpotLight\` et panneaux lumineux \`ARectLight\`, ciel physique ou HDR, brouillard, rendu réaliste Lumen, exposition, halo et table de couleurs, lumière indirecte, reflets, eau, vent, terrain, décors \`.hscene\` et instances HISM), les séquences vidéo, les jeux interactifs (module C++) et l'empaquetage.
`;
}

function estServeurClairDistant(adresse: string): boolean {
  try {
    const u = new URL(adresse);
    if (u.protocol !== 'http:' && u.protocol !== 'ws:') return false;
    const h = u.hostname.toLowerCase();
    return h !== 'localhost' && h !== '127.0.0.1' && h !== '[::1]' && h !== '::1';
  } catch {
    return /^(http|ws):\/\//i.test(adresse) && !/^(http|ws):\/\/(localhost|127\.0\.0\.1|\[::1\])([:/]|$)/i.test(adresse);
  }
}

/** Produit le projet Unreal Engine 5.9 complet : fichiers (chemin → contenu) et diagnostics. */
export function genererProjetUnreal(application: Application, options: OptionsUnreal): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  const refus = verifierPourUnreal(application);
  if (refus.length > 0) return { fichiers: new Map(), diagnostics: refus };

  const scenes = scenesDuFichier(application);
  const scenes3d = scenes.filter((s) => s.troisD);
  const scene = scenes3d[0]!;
  const ecran = application.ecrans.find((e) => scenesDe(e.vue).includes(scene)) as Ecran;
  const nomProjet = nomProjetUnreal(options.nom);

  const ressourcesGenerees = new Map<string, string>();
  const copies3dGlobal: { fichier: string; vers: string }[] = [];
  const copiesVuesGlobal = new Set<string>();
  const diagnostics: Diagnostic[] = [];
  const donneesScenes: DonneesSceneUnreal[] = [];
  const nomsCartesUtilises = new Set<string>();
  // Un programme interactif (a chaque image, événements, physique, interface) reçoit un module C++ ; une scène et sa
  // vidéo restent sans C++. Le jeu joue la scène principale : seule sa carte est filtrée.
  const interactif = estJeuInteractif(application, ecran, scene);

  for (let idx = 0; idx < scenes3d.length; idx++) {
    const sc = scenes3d[idx]!;
    const ec = application.ecrans.find((e) => scenesDe(e.vue).includes(sc)) as Ecran;
    let nomCarte = idx === 0 ? 'Principale' : nomProjetUnreal(sc.nom);
    if (nomsCartesUtilises.has(nomCarte)) nomCarte = `${nomCarte}_${idx}`;
    nomsCartesUtilises.add(nomCarte);
    const extrait = extraireSceneUnreal(application, ec, sc, options.nom, `/Game/Cartes/${nomCarte}`, options, ressourcesGenerees, idx === 0 && interactif);
    donneesScenes.push(extrait.donnees);
    diagnostics.push(...extrait.diagnostics);
    for (const c of extrait.copies3d) {
      if (!copiesVuesGlobal.has(c.fichier)) {
        copiesVuesGlobal.add(c.fichier);
        copies3dGlobal.push(c);
      }
    }
  }
  if (diagnostics.some((d) => d.gravite === 'erreur')) return { fichiers: new Map(), diagnostics };
  const projetJeu = interactif ? genererProjetJeuUnreal(application, ecran, scene, nomProjet, options.source, options.serveur) : undefined;
  if (projetJeu) {
    diagnostics.push(...projetJeu.diagnostics);
    if (projetJeu.diagnostics.some((d) => d.gravite === 'erreur')) return { fichiers: new Map(), diagnostics };
    const adresseSalons = options.serveur ?? 'http://localhost:3000';
    if (projetJeu.jeu.salons && estServeurClairDistant(adresseSalons)) {
      diagnostics.push({
        gravite: 'avertissement',
        ligne: scene.ligne,
        message: `la connexion au serveur « ${adresseSalons} » n'est pas chiffrée (http:// / ws://) : utilisez https:// pour publier le jeu.`,
      });
    }
  }

  for (const autre of scenes) {
    if (autre.troisD) continue;
    diagnostics.push({
      gravite: 'avertissement',
      ligne: autre.ligne,
      message: `la scène « ${autre.nom} » n'est pas encore traduite pour Unreal : le projet ne contient que les scènes 3d du fichier (« ${scene.nom} »).`,
    });
  }

  const donneesPrincipale = donneesScenes[0]!;
  const donneesJson = {
    ...donneesPrincipale,
    scenes: donneesScenes,
  };

  const chaqueImage = projetJeu ? undefined : ecran.gestionnaires.find((g) => g.declencheur === 'image');
  if (chaqueImage) {
    diagnostics.push({
      gravite: 'avertissement',
      ligne: chaqueImage.ligne ?? scene.ligne,
      message: `la boucle « a chaque image » et la logique interactive ne sont pas traduites ici : seul le niveau statique est assemblé.`,
    });
  }

  const fichiers = new Map<string, string>([
    [MARQUE_UNREAL, `Ce dossier a été produit par Humalis (cible unreal) depuis « ${options.source} » : une nouvelle compilation le remplace.\n`],
    ['.gitignore', '# Fichiers générés par Unreal Engine\nBinaries/\nDerivedDataCache/\nIntermediate/\nSaved/\nRendus/\n*.VC.db\n*.sln\n'],
    [`${nomProjet}.uproject`, fichierUproject(donneesPrincipale.scene.description, projetJeu ? modulesEtGreffonsDuJeu(nomProjet, projetJeu.jeu) : undefined)],
    ['Config/DefaultEngine.ini', defaultEngineIni(scene, projetJeu ? reglagesMoteurDuJeu(nomProjet) : undefined, reglagesEmpaquetageIni(options.identifiant ?? identifiantParDefaut(nomProjet)))],
    ['Config/DefaultGame.ini', defaultGameIni(donneesPrincipale.scene.titre, donneesPrincipale.scene.description, Boolean(projetJeu))],
    ['Config/DefaultEditor.ini', defaultEditorIni()],
    ['Config/BuildConfiguration.xml', configurationPeuDeMemoire(2)],
    ['Scripts/donnees_scene.json', `${JSON.stringify(donneesJson, null, 2)}\n`],
    ['Scripts/construire_projet.py', SCRIPT_CONSTRUIRE_PROJET_PY],
    ['Scripts/capturer_apercu.py', SCRIPT_CAPTURER_APERCU_PY],
    ['construire.sh', scriptConstruireSh(nomProjet, Boolean(projetJeu))],
    ['construire.ps1', scriptConstruirePs1(nomProjet, Boolean(projetJeu))],
    ['publier.sh', scriptPublierSh(nomProjet, Boolean(projetJeu))],
    ['publier.ps1', scriptPublierPs1(nomProjet, Boolean(projetJeu))],
    ['LISEZMOI.md', (projetJeu ? lisezmoi(options, nomProjet, scene).replace("(aucun code C++ ni compilateur Xcode/Visual Studio n'est nécessaire pour ce projet de mise en scène)", '(ce projet est un jeu : son module C++ se compile avec Xcode, Visual Studio ou Clang, voir « Le jeu » plus bas)') + lisezmoiDuJeu(nomProjet, projetJeu.jeu, options.serveur) : lisezmoi(options, nomProjet, scene)) + lisezmoiPublier(nomProjet)],
  ]);

  for (const [chemin, contenu] of ressourcesGenerees) {
    fichiers.set(chemin, contenu);
  }

  // Les icônes du jeu empaqueté, tirées du logo du bloc « site » (le fond de la scène pour un logo transparent).
  const fondLineaire = donneesPrincipale.scene.fond;
  const fondIcone: [number, number, number] = fondLineaire ? [fondLineaire.r, fondLineaire.g, fondLineaire.b].map((c) => Math.round(Math.pow(Math.max(0, Math.min(1, c)), 1 / 2.2) * 255)) as [number, number, number] : [29, 53, 87];
  const icones = iconesDuSite(application, options.images, fondIcone);
  diagnostics.push(...icones.diagnostics);
  // Les catalogues d'icônes (Contents.json) sont du texte ; les images, du binaire.
  for (const [chemin, contenu] of icones.fichiers) fichiers.set(chemin, chemin.endsWith('.json') ? Buffer.from(contenu, 'base64').toString('utf8') : contenuBinaire(contenu));

  if (projetJeu) {
    for (const [chemin, contenu] of projetJeu.fichiers) fichiers.set(chemin, contenu);
    fichiers.set('jouer.sh', scriptJouerSh(nomProjet));
    // Les modèles et les sons que le jeu place lui-même : recopiés sous Medias/, importés par Scripts/construire_jeu.py.
    for (const modele of projetJeu.jeu.modeles) {
      const place = copieMedias('modeles', modele);
      if (place !== undefined && !copiesVuesGlobal.has(modele)) {
        copiesVuesGlobal.add(modele);
        copies3dGlobal.push({ fichier: modele, vers: place });
      }
    }
    for (const son of projetJeu.jeu.sons) {
      const contenu = options.medias?.get(son)?.contenu;
      const place = copieMedias('sons', son);
      if (contenu !== undefined && place !== undefined) fichiers.set(place, contenuBinaire(contenu));
    }
  }

  // Recopie des modèles glTF (.glb, .gltf + dépendances) et ciels panoramiques
  for (const { fichier, vers } of copies3dGlobal) {
    const ciel = vers.startsWith('Medias/ciels/');
    if (!(ciel ? /[.](hdr|png|jpe?g)$/i : /[.](glb|gltf)$/i).test(fichier)) {
      diagnostics.push({ gravite: 'erreur', ligne: scene.ligne, message: `format de ressource 3D invalide pour « ${fichier} ».` });
      continue;
    }
    const contenu = options.fichiers3d?.get(fichier);
    if (contenu === undefined) continue;
    fichiers.set(vers, contenuBinaire(contenu));
    if (!ciel) {
      try {
        for (const dep of fichiersDuGltf(fichier, Buffer.from(contenu, 'base64'))) {
          const lu = options.fichiers3d?.get(dep);
          const place = copieMedias('modeles', dep);
          if (lu !== undefined && place !== undefined) fichiers.set(place, contenuBinaire(lu));
        }
      } catch (e) {
        diagnostics.push({ gravite: 'erreur', ligne: scene.ligne, message: (e as Error).message });
      }
    }
  }

  // Recopie des images/textures et pistes audio locales (musiques de séquences)
  const mediasAudio = new Map<string, string>();
  for (const media of mediasLocaux(application)) {
    if (media.genre !== 'image' && media.genre !== 'audio') continue;
    const contenu = options.medias?.get(media.chemin)?.contenu;
    const sous = media.genre === 'audio' ? 'audio' : 'images';
    const place = copieMedias(sous, nomDeLaCopie(media.chemin));
    if (place !== undefined && media.genre === 'audio') mediasAudio.set(media.chemin, place);
    if (contenu !== undefined && place !== undefined) fichiers.set(place, contenuBinaire(contenu));
  }

  // Séquences cinématographiques ULevelSequence et Movie Render Queue
  if (ecran.sequences && ecran.sequences.length > 0) {
    const envPage = construireEnvironnementPage(ecran);
    const envObj: Record<string, unknown> = Object.fromEntries(envPage);
    const donneesSeq = extraireSequencesUnreal(ecran.sequences, envObj, donneesPrincipale.camera, mediasAudio);
    const premiere = donneesSeq.sequences[0]!;
    fichiers.set('Scripts/donnees_sequences.json', `${JSON.stringify(donneesSeq, null, 2)}\n`);
    fichiers.set('Scripts/construire_sequences.py', SCRIPT_CONSTRUIRE_SEQUENCES_PY);
    fichiers.set('Scripts/rendre_sequence.py', SCRIPT_RENDRE_SEQUENCE_PY);
    fichiers.set('filmer.sh', scriptFilmerSh(nomProjet, premiere.actif, premiere.qualite, premiere.cadence));
    fichiers.set('filmer.ps1', scriptFilmerPs1(nomProjet, premiere.actif, premiere.qualite, premiere.cadence));
  }

  return { fichiers, diagnostics };
}
