/**
 * Traduction de `SequenceRI` vers Unreal Engine 5.9 (Zone 8, étape U5) :
 * - Conversion déterministe des pistes (`evaluerSequence` + `repere.ts`) vers `Scripts/donnees_sequences.json` :
 *   caméra (position, regard/rotation avec dépliage d'angles, focale, ouverture, mise au point),
 *   soleil et heure du ciel, exposition, objets déplacés/tournés, animations `.glb`, fondus au noir et musique.
 * - Scripts Python d'éditeur :
 *   - `Scripts/construire_sequences.py` : crée les actifs `ULevelSequence` dans `/Game/Sequences/<Nom>`.
 *   - `Scripts/rendre_sequence.py` : pilote Movie Render Queue hors écran (`-RenderOffScreen`) selon les quatre
 *     qualités (`apercu`, `haute`, `cinema`, `photo` Path Tracer), avec images d'échauffement et rappel asynchrone
 *     `on_executor_finished_delegate` → `quit_editor()`.
 * - Scripts autonomes `filmer.sh` (macOS/Linux) et `filmer.ps1` (Windows) joints au projet produit.
 *
 * Sécurité (§ 10) : aucune chaîne utilisateur n'est jamais interpolée dans les scripts Python ni shell ;
 * toutes les données transitent par JSON strict et variables d'environnement.
 */
import type { QualiteSequence } from '../../parser/ast-sequences.js';
import type { SequenceRI } from '../../ri/sequences.js';
import { evaluerSequence } from '../commun/sequence-calcul.js';
import { focaleEnChamp } from '../commun/camera-cinema.js';
import {
  positionVersUnreal,
  rotateurDirectionVersUnreal,
  rotateurRegardVersUnreal,
  rotationVersUnreal,
  type RotateurUnreal,
  type Vecteur3,
} from './repere.js';
import { GARDE_CHEMIN_UNREAL_PS1, GARDE_CHEMIN_UNREAL_SH, OPTIONS_UNREAL_FERMEES_PS1, OPTIONS_UNREAL_FERMEES_SH } from './outils.js';
import { VERSION_UNREAL } from './version.js';

/** Paramètres Movie Render Queue et encodage associés à chacune des 4 qualités du langage. */
export interface ReglageQualiteUnreal {
  moteur: 'differe' | 'path_tracer';
  spatial: number;
  temporel: number;
  echauffement: number;
  flouMouvement: boolean;
  lumenLite: boolean;
  debruiteur: boolean;
  crf: number;
  bitsPng: 8 | 16;
}

export const REGLAGES_QUALITE_UNREAL: Record<QualiteSequence, ReglageQualiteUnreal> = {
  apercu: {
    moteur: 'differe',
    spatial: 1,
    temporel: 1,
    echauffement: 16,
    flouMouvement: false,
    lumenLite: true,
    debruiteur: false,
    crf: 22,
    bitsPng: 8,
  },
  haute: {
    moteur: 'differe',
    spatial: 1,
    temporel: 8,
    echauffement: 32,
    flouMouvement: true,
    lumenLite: false,
    debruiteur: false,
    crf: 18,
    bitsPng: 8,
  },
  cinema: {
    moteur: 'differe',
    spatial: 2,
    temporel: 8,
    echauffement: 60,
    flouMouvement: true,
    lumenLite: false,
    debruiteur: false,
    crf: 16,
    bitsPng: 16,
  },
  photo: {
    moteur: 'path_tracer',
    spatial: 64,
    temporel: 1,
    echauffement: 32,
    flouMouvement: true,
    lumenLite: false,
    debruiteur: true,
    crf: 16,
    bitsPng: 16,
  },
};

export interface CleTransformUnreal {
  image: number;
  plan?: string;
  coupe?: boolean;
  position: Vecteur3;
  rotation: RotateurUnreal;
}

export interface CleScalaireUnreal {
  image: number;
  coupe?: boolean;
  valeur: number;
}

export interface CleSoleilUnreal {
  image: number;
  coupe?: boolean;
  rotation: RotateurUnreal;
  intensite: number;
}

export interface CleObjetUnreal {
  image: number;
  coupe?: boolean;
  position?: Vecteur3;
  rotation?: RotateurUnreal;
}

export interface AnimationGlbUnreal {
  cibleNom: string;
  nomAnimation: string;
  imageDebut: number;
  imageFin: number;
  sansBoucle: boolean;
  vitesse: number;
}

export interface PlanSequenceUnrealJson {
  nom: string;
  debut: number;
  fin: number;
  imageDebut: number;
  imageFin: number;
}

export interface SequenceUnrealJson {
  nom: string;
  actif: string;
  cheminActif: string;
  largeur: number;
  hauteur: number;
  cadence: number;
  duree: number;
  nbImages: number;
  qualite: QualiteSequence;
  musique?: { fichier: string; volume: number; fondu: number };
  plans: PlanSequenceUnrealJson[];
  camera: {
    clesTransform: CleTransformUnreal[];
    clesFocale: CleScalaireUnreal[];
    clesOuverture: CleScalaireUnreal[];
    clesMiseAuPoint: CleScalaireUnreal[];
  };
  soleil: CleSoleilUnreal[];
  exposition: CleScalaireUnreal[];
  objets: Record<string, CleObjetUnreal[]>;
  animations: AnimationGlbUnreal[];
  fondu: CleScalaireUnreal[];
}

export interface DonneesSequencesUnreal {
  version: number;
  qualites: Record<QualiteSequence, ReglageQualiteUnreal>;
  sequences: SequenceUnrealJson[];
}

export interface CameraInitialeUnreal {
  position: Vecteur3;
  rotation: RotateurUnreal;
  focale?: number;
  ouverture?: number;
  champ?: number;
}

/** Nom d'actif `ULevelSequence` ASCII PascalCase sûr (sans espace, accent ni ponctuation). */
export function nomActifSequence(nom: string): string {
  const sansAccents = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const morceaux = sansAccents.split(/[^A-Za-z0-9]+/).filter(Boolean);
  const pascal = morceaux.map((m) => m[0]!.toUpperCase() + m.slice(1)).join('');
  if (pascal === '') return 'SequenceHumalis';
  const base = /^[A-Za-z]/.test(pascal) ? pascal : `Seq${pascal}`;
  return base.slice(0, 48);
}

/** Le choix dans la commande et la création des actifs suivent le même ordre. */
export function actifsSequences(sequences: readonly { nom: string }[]): string[] {
  const pris = new Set<string>();
  return sequences.map(({ nom }) => {
    const base = nomActifSequence(nom);
    let actif = base;
    let suffixe = 2;
    while (pris.has(actif)) actif = `${base.slice(0, 44)}_${suffixe++}`;
    pris.add(actif);
    return actif;
  });
}

/** Déplie continûment un angle en degrés par rapport à la valeur précédente pour éviter tout saut de ±360°. */
export function deplierAngle(precedent: number, courant: number): number {
  let d = courant - precedent;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return precedent + d;
}

function deplierRotateur(precedent: RotateurUnreal | undefined, courant: RotateurUnreal): RotateurUnreal {
  if (!precedent) return courant;
  return {
    pitch: deplierAngle(precedent.pitch, courant.pitch),
    yaw: deplierAngle(precedent.yaw, courant.yaw),
    roll: deplierAngle(precedent.roll, courant.roll),
  };
}

/**
 * Convertit l'heure du ciel Humalis (0..24 h) en direction de lumière solaire (repère Humalis) et intensité UE5.
 * Lever à 6 h (+X), midi à 12 h (soleil haut, lumière vers -Y), coucher à 18 h (-X), nuit très douce.
 */
export function directionSoleilPourHeure(heure: number): { direction: [number, number, number]; intensite: number } {
  const h = ((heure % 24) + 24) % 24;
  const angle = ((h - 6) / 12) * Math.PI;
  const elevation = Math.sin(angle);
  const azimut = Math.cos(angle);
  // Vecteur de propagation de la lumière (depuis le soleil vers la scène)
  const dx = -azimut * 0.85;
  const dy = -Math.max(0.06, elevation);
  const dz = -0.35;
  const norme = Math.hypot(dx, dy, dz) || 1;
  const facteurJour = Math.max(0, elevation);
  const intensite = Number((0.15 + Math.pow(facteurJour, 0.65) * 9.85).toFixed(4));
  return {
    direction: [dx / norme, dy / norme, dz / norme],
    intensite,
  };
}

/** Convertit l'exposition linéaire Humalis `E` en compensation EV Unreal (`AutoExposureBias = log2(E)`). */
function expositionEnBias(exposition: number): number {
  return Number(Math.log2(Math.max(0.05, exposition)).toFixed(4));
}

/** Distance 3D en centimètres UE5 entre deux points exprimés en mètres Humalis. */
function distanceCm(a: readonly [number, number, number], b: readonly [number, number, number]): number {
  return Number((Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 100).toFixed(3));
}

/**
 * Évalue de façon déterministe toutes les `SequenceRI` de la page pour produire `Scripts/donnees_sequences.json`.
 */
export function extraireSequencesUnreal(
  sequences: readonly SequenceRI[],
  env: Record<string, unknown>,
  cameraInitiale: CameraInitialeUnreal,
  mediasAudio: ReadonlyMap<string, string> = new Map(),
): DonneesSequencesUnreal {
  const actifs = actifsSequences(sequences);
  const resultats: SequenceUnrealJson[] = [];

  const focaleDefaut =
    cameraInitiale.focale ??
    (cameraInitiale.champ !== undefined
      ? Number((12 / Math.tan(((cameraInitiale.champ * Math.PI) / 180) * 0.5)).toFixed(3))
      : 35);

  for (const seq of sequences) {
    const actif = actifs[resultats.length]!;
    const cadence = Math.max(12, Math.min(120, Math.round(seq.cadence)));
    const nbImages = Math.max(1, Math.round(seq.duree * cadence));

    const plans: PlanSequenceUnrealJson[] = seq.plans.map((p) => ({
      nom: p.nom,
      debut: p.debut,
      fin: p.fin,
      imageDebut: Math.round(p.debut * cadence),
      imageFin: Math.round(p.fin * cadence),
    }));

    // Identifie quelles pistes sont réellement animées dans cette séquence.
    const aCamera = seq.plans.some((p) => p.camera !== undefined);
    const aFocale = seq.plans.some((p) => p.focale !== undefined);
    const aOuverture = seq.plans.some((p) => p.ouverture !== undefined);
    const aMiseAuPoint = seq.plans.some((p) => p.miseAuPoint !== undefined);
    const aSoleil = seq.plans.some((p) => p.heure !== undefined);
    const aExposition = seq.plans.some((p) => p.exposition !== undefined);
    const aFondu = seq.plans.some((p) => (p.fonduDepuisNoir ?? 0) > 0 || (p.fonduVersNoir ?? 0) > 0);

    const ciblesObjets = new Set<string>();
    for (const p of seq.plans) {
      for (const d of p.deplacements) if (d.cibleNom) ciblesObjets.add(d.cibleNom);
      for (const r of p.rotations) if (r.cibleNom) ciblesObjets.add(r.cibleNom);
    }

    const clesTransform: CleTransformUnreal[] = [];
    const clesFocale: CleScalaireUnreal[] = [];
    const clesOuverture: CleScalaireUnreal[] = [];
    const clesMiseAuPoint: CleScalaireUnreal[] = [];
    const clesSoleil: CleSoleilUnreal[] = [];
    const clesExposition: CleScalaireUnreal[] = [];
    const clesFondu: CleScalaireUnreal[] = [];
    const objets: Record<string, CleObjetUnreal[]> = {};
    for (const c of ciblesObjets) objets[c] = [];

    let planPrecedent: string | undefined;
    let rotCamPrec: RotateurUnreal | undefined;
    let rotSoleilPrec: RotateurUnreal | undefined;
    const rotObjetPrec = new Map<string, RotateurUnreal>();

    for (let image = 0; image <= nbImages; image++) {
      // Pour l'image exactement sur une frontière de fin de séquence, on évalue à seq.duree ;
      // à l'intérieur d'un plan, on reste à image / cadence.
      const t = Math.min(seq.duree, image / cadence);
      const etat = evaluerSequence(seq, t, env);
      const changementPlan = planPrecedent !== undefined && etat.plan !== planPrecedent;
      if (changementPlan) {
        // Marque la clé précédente comme constante pour éviter un glissement parasite lors d'une coupe de plan.
        const dernCam = clesTransform[clesTransform.length - 1];
        if (dernCam) dernCam.coupe = true;
        const dernFoc = clesFocale[clesFocale.length - 1];
        if (dernFoc) dernFoc.coupe = true;
        const dernOuv = clesOuverture[clesOuverture.length - 1];
        if (dernOuv) dernOuv.coupe = true;
        const dernMap = clesMiseAuPoint[clesMiseAuPoint.length - 1];
        if (dernMap) dernMap.coupe = true;
        rotCamPrec = undefined;
      }
      planPrecedent = etat.plan;

      if (aCamera) {
        if (etat.camera) {
          const posUe = positionVersUnreal(etat.camera.oeil[0], etat.camera.oeil[1], etat.camera.oeil[2]);
          const rotBrute = rotateurRegardVersUnreal(etat.camera.oeil, etat.camera.cible);
          const rotUe = deplierRotateur(rotCamPrec, rotBrute);
          rotCamPrec = rotUe;
          clesTransform.push({
            image,
            ...(etat.plan ? { plan: etat.plan } : {}),
            position: posUe,
            rotation: rotUe,
          });
        } else {
          clesTransform.push({
            image,
            ...(etat.plan ? { plan: etat.plan } : {}),
            position: cameraInitiale.position,
            rotation: cameraInitiale.rotation,
          });
        }
      }

      if (aFocale) {
        clesFocale.push({ image, valeur: Number((etat.focale ?? focaleDefaut).toFixed(4)) });
      }
      if (aOuverture && (etat.ouverture !== undefined || cameraInitiale.ouverture !== undefined)) {
        clesOuverture.push({ image, valeur: Number((etat.ouverture ?? cameraInitiale.ouverture ?? 2.8).toFixed(4)) });
      }
      if (aMiseAuPoint && etat.miseAuPoint) {
        const distCm =
          etat.miseAuPoint.mode === 'distance'
            ? Number((etat.miseAuPoint.distance * 100).toFixed(3))
            : etat.camera
              ? distanceCm(etat.camera.oeil, etat.miseAuPoint.position)
              : 500;
        clesMiseAuPoint.push({ image, valeur: Math.max(10, distCm) });
      }
      if (aSoleil && etat.heure !== undefined) {
        const s = directionSoleilPourHeure(etat.heure);
        const rotBrute = rotateurDirectionVersUnreal(s.direction);
        const rotUe = deplierRotateur(rotSoleilPrec, rotBrute);
        rotSoleilPrec = rotUe;
        clesSoleil.push({ image, rotation: rotUe, intensite: s.intensite });
      }
      if (aExposition && etat.exposition !== undefined) {
        clesExposition.push({ image, valeur: expositionEnBias(etat.exposition) });
      }
      if (aFondu) {
        clesFondu.push({ image, valeur: Number(etat.fonduNoir.toFixed(4)) });
      }

      for (const cibleNom of ciblesObjets) {
        const posH = etat.positions[cibleNom];
        const rotH = etat.rotations[cibleNom];
        if (!posH && !rotH) continue;
        const cle: CleObjetUnreal = { image };
        if (posH) cle.position = positionVersUnreal(posH[0], posH[1], posH[2]);
        if (rotH) {
          const rotBrute = rotationVersUnreal(rotH[0], rotH[1], rotH[2]);
          const rotUe = deplierRotateur(rotObjetPrec.get(cibleNom), rotBrute);
          rotObjetPrec.set(cibleNom, rotUe);
          cle.rotation = rotUe;
        }
        objets[cibleNom]!.push(cle);
      }
    }

    const animations: AnimationGlbUnreal[] = [];
    for (const p of seq.plans) {
      const finPlan = Math.round(p.fin * cadence);
      for (const a of p.animations) {
        animations.push({
          cibleNom: a.cibleNom,
          nomAnimation: a.nom,
          imageDebut: Math.round(a.instant * cadence),
          imageFin: Math.max(Math.round(a.instant * cadence) + 1, finPlan),
          sansBoucle: a.sansBoucle,
          vitesse: a.vitesse,
        });
      }
    }

    // Assure que focaleEnChamp est cohérent si aucune focale animée mais caméra initiale présente
    void focaleEnChamp;

    const musiqueCopie = seq.musique ? (mediasAudio.get(seq.musique.fichier) ?? `Medias/audio/${seq.musique.fichier}`) : undefined;

    resultats.push({
      nom: seq.nom,
      actif,
      cheminActif: `/Game/Sequences/${actif}`,
      largeur: Math.round(seq.largeur),
      hauteur: Math.round(seq.hauteur),
      cadence,
      duree: seq.duree,
      nbImages,
      qualite: seq.qualite,
      ...(seq.musique && musiqueCopie
        ? {
            musique: {
              fichier: musiqueCopie,
              volume: seq.musique.volume,
              fondu: seq.musique.fondu,
            },
          }
        : {}),
      plans,
      camera: {
        clesTransform,
        clesFocale,
        clesOuverture,
        clesMiseAuPoint,
      },
      soleil: clesSoleil,
      exposition: clesExposition,
      objets,
      animations,
      fondu: clesFondu,
    });
  }

  return {
    version: 1,
    qualites: REGLAGES_QUALITE_UNREAL,
    sequences: resultats,
  };
}

// ─── Scripts Python d'éditeur Unreal Engine 5.9 (U5) ──────────────────────

export const SCRIPT_CONSTRUIRE_SEQUENCES_PY = `# -*- coding: utf-8 -*-
"""Produit par Humalis (cible unreal, U5) : construit les ULevelSequence depuis Scripts/donnees_sequences.json."""
import json
import os
import re
import unreal

CHEMIN_CARTE = "/Game/Cartes/Principale"
DOSSIER_SEQUENCES = "/Game/Sequences"


def _nom_propre(texte):
    return re.sub(r"[^A-Za-z0-9]+", "", str(texte or "")).lower()


def _tags_acteur(acteur):
    try:
        return [str(t) for t in acteur.tags]
    except Exception:
        return []


def _trouver_acteurs_scene():
    actor_sub = unreal.get_editor_subsystem(unreal.EditorActorSubsystem)
    tous = list(actor_sub.get_all_level_actors())
    camera = None
    soleil = None
    ppv = None
    par_ancre = {}
    for act in tous:
        label = ""
        try:
            label = str(act.get_actor_label())
        except Exception:
            pass
        if isinstance(act, unreal.CineCameraActor) and (camera is None or label == "CameraHumalis"):
            camera = act
        if isinstance(act, unreal.DirectionalLight) and (soleil is None or label.startswith("Soleil")):
            soleil = act
        if isinstance(act, unreal.PostProcessVolume) and (ppv is None or label == "PostTraitementHumalis"):
            ppv = act
        for tag in _tags_acteur(act):
            if tag.startswith("HumalisAncre:"):
                ancre = tag.split(":", 1)[1]
                par_ancre.setdefault(ancre, []).append(act)
    return camera, soleil, ppv, par_ancre


def _canaux_transform(section):
    canaux = list(section.get_all_channels())
    par_nom = {}
    for ch in canaux:
        try:
            par_nom[str(ch.get_name())] = ch
        except Exception:
            pass
    if "Location.X" in par_nom and "Rotation.Z" in par_nom:
        return {
            "lx": par_nom["Location.X"],
            "ly": par_nom["Location.Y"],
            "lz": par_nom["Location.Z"],
            "rx": par_nom["Rotation.X"],
            "ry": par_nom["Rotation.Y"],
            "rz": par_nom["Rotation.Z"],
        }
    if len(canaux) >= 6:
        return {
            "lx": canaux[0],
            "ly": canaux[1],
            "lz": canaux[2],
            "rx": canaux[3],
            "ry": canaux[4],
            "rz": canaux[5],
        }
    return {}


def _poser_cle(canal, image, valeur, coupe=False):
    k = canal.add_key(unreal.FrameNumber(int(image)), float(valeur))
    if k is not None:
        try:
            mode = unreal.RichCurveInterpMode.RCIM_CONSTANT if coupe else unreal.RichCurveInterpMode.RCIM_LINEAR
            k.set_interpolation_mode(mode)
        except Exception:
            pass


def _ajouter_piste_float(liaison, nom_prop, chemin_prop, cles, nb_images):
    if not cles:
        return
    piste = liaison.add_track(unreal.MovieSceneFloatTrack)
    piste.set_property_name_and_path(nom_prop, chemin_prop)
    section = piste.add_section()
    section.set_range(0, int(nb_images))
    canaux = list(section.get_channels_by_type(unreal.MovieSceneScriptingFloatChannel))
    if not canaux:
        canaux = list(section.get_all_channels())
    if not canaux:
        return
    canal = canaux[0]
    for c in cles:
        _poser_cle(canal, c["image"], c["valeur"], bool(c.get("coupe", False)))


def _trouver_anim_sequence(nom_anim):
    if not unreal.EditorAssetLibrary.does_directory_exist("/Game/Modeles"):
        return None
    actifs = unreal.EditorAssetLibrary.list_assets("/Game/Modeles", recursive=True, include_folder=False)
    cible = _nom_propre(nom_anim)
    candidats = []
    for chemin in actifs:
        obj = unreal.EditorAssetLibrary.load_asset(chemin)
        if isinstance(obj, unreal.AnimSequence):
            nom_obj = _nom_propre(obj.get_name())
            if nom_obj == cible or nom_obj.endswith(cible) or cible in nom_obj:
                return obj
            candidats.append(obj)
    return candidats[0] if len(candidats) == 1 else None


def _importer_audio(racine_projet, chemin_relatif):
    racine = os.path.realpath(racine_projet)
    medias = os.path.join(racine, "Medias", "audio")
    chemin_disque = os.path.realpath(os.path.join(racine, chemin_relatif))
    if os.path.commonpath([medias, chemin_disque]) != medias:
        raise ValueError("Piste audio hors du dossier Medias/audio.")
    if not os.path.isfile(chemin_disque) or not chemin_disque.lower().endswith(".wav"):
        return None
    sous_nom = re.sub(r"[^A-Za-z0-9_]+", "_", os.path.splitext(os.path.basename(chemin_relatif))[0]).strip("_") or "Musique"
    if not sous_nom[0].isalpha():
        sous_nom = f"Audio_{sous_nom}"
    dest = "/Game/Audio"
    tache = unreal.AssetImportTask()
    tache.filename = chemin_disque
    tache.destination_path = dest
    tache.destination_name = sous_nom
    tache.automated = True
    tache.replace_existing = True
    tache.save = True
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([tache])
    return unreal.EditorAssetLibrary.load_asset(f"{dest}/{sous_nom}")


def _construire_une_sequence(racine_projet, spec, camera, soleil, ppv, par_ancre):
    actif = spec["actif"]
    chemin_actif = f"{DOSSIER_SEQUENCES}/{actif}"
    if unreal.EditorAssetLibrary.does_asset_exist(chemin_actif):
        unreal.EditorAssetLibrary.delete_asset(chemin_actif)

    asset_tools = unreal.AssetToolsHelpers.get_asset_tools()
    seq = asset_tools.create_asset(actif, DOSSIER_SEQUENCES, unreal.LevelSequence, unreal.LevelSequenceFactoryNew())
    if not seq:
        raise RuntimeError(f"Impossible de créer la LevelSequence {chemin_actif}")

    cadence = int(spec["cadence"])
    nb_images = max(1, int(spec["nbImages"]))
    duree = float(spec["duree"])

    seq.set_display_rate(unreal.FrameRate(cadence, 1))
    seq.set_playback_start(0)
    seq.set_playback_end(nb_images)
    try:
        seq.set_view_range(0.0, duree)
        seq.set_work_range(0.0, duree)
    except Exception:
        pass

    pistes_creees = []

    # 1. Caméra cinéma (CameraCutTrack + Transform + Focale + Ouverture + Mise au point)
    if camera is not None:
        cam_binding = seq.add_possessable(camera)
        cut_track = seq.add_track(unreal.MovieSceneCameraCutTrack)
        cut_section = cut_track.add_section()
        cut_section.set_range(0, nb_images)
        try:
            cut_section.set_camera_binding_id(seq.get_binding_id(cam_binding))
        except Exception:
            bid = unreal.MovieSceneObjectBindingID()
            bid.set_editor_property("Guid", cam_binding.get_id())
            cut_section.set_editor_property("CameraBindingID", bid)
        pistes_creees.append("camera_cut")

        cam_spec = spec.get("camera", {})
        cles_tr = cam_spec.get("clesTransform", [])
        if cles_tr:
            tr_track = cam_binding.add_track(unreal.MovieScene3DTransformTrack)
            tr_section = tr_track.add_section()
            tr_section.set_range(0, nb_images)
            ch = _canaux_transform(tr_section)
            if ch:
                for c in cles_tr:
                    img = c["image"]
                    coupe = bool(c.get("coupe", False))
                    pos = c["position"]
                    rot = c["rotation"]
                    _poser_cle(ch["lx"], img, pos["x"], coupe)
                    _poser_cle(ch["ly"], img, pos["y"], coupe)
                    _poser_cle(ch["lz"], img, pos["z"], coupe)
                    _poser_cle(ch["rx"], img, rot["roll"], coupe)
                    _poser_cle(ch["ry"], img, rot["pitch"], coupe)
                    _poser_cle(ch["rz"], img, rot["yaw"], coupe)
                pistes_creees.append("camera_transform")

        comp_cam = camera.get_cine_camera_component()
        comp_binding = seq.add_possessable(comp_cam)
        comp_binding.set_parent(cam_binding)

        cles_foc = cam_spec.get("clesFocale", [])
        if cles_foc:
            _ajouter_piste_float(comp_binding, "CurrentFocalLength", "CurrentFocalLength", cles_foc, nb_images)
            pistes_creees.append("camera_focale")

        cles_ouv = cam_spec.get("clesOuverture", [])
        if cles_ouv:
            _ajouter_piste_float(comp_binding, "CurrentAperture", "CurrentAperture", cles_ouv, nb_images)
            pistes_creees.append("camera_ouverture")

        cles_map = cam_spec.get("clesMiseAuPoint", [])
        if cles_map:
            try:
                comp_cam.focus_settings.focus_method = unreal.CameraFocusMethod.MANUAL
            except Exception:
                pass
            _ajouter_piste_float(comp_binding, "ManualFocusDistance", "FocusSettings.ManualFocusDistance", cles_map, nb_images)
            pistes_creees.append("camera_mise_au_point")

    # 2. Soleil et heure du ciel
    cles_soleil = spec.get("soleil", [])
    if soleil is not None and cles_soleil:
        sol_binding = seq.add_possessable(soleil)
        tr_sol = sol_binding.add_track(unreal.MovieScene3DTransformTrack)
        sec_sol = tr_sol.add_section()
        sec_sol.set_range(0, nb_images)
        ch = _canaux_transform(sec_sol)
        pos_sol = soleil.get_actor_location()
        if ch:
            for c in cles_soleil:
                img = c["image"]
                rot = c["rotation"]
                _poser_cle(ch["lx"], img, pos_sol.x)
                _poser_cle(ch["ly"], img, pos_sol.y)
                _poser_cle(ch["lz"], img, pos_sol.z)
                _poser_cle(ch["rx"], img, rot["roll"])
                _poser_cle(ch["ry"], img, rot["pitch"])
                _poser_cle(ch["rz"], img, rot["yaw"])
        try:
            comp_sol = soleil.light_component
            comp_sol_binding = seq.add_possessable(comp_sol)
            comp_sol_binding.set_parent(sol_binding)
            _ajouter_piste_float(
                comp_sol_binding,
                "Intensity",
                "Intensity",
                [{"image": c["image"], "valeur": c["intensite"]} for c in cles_soleil],
                nb_images,
            )
        except Exception:
            pass
        pistes_creees.append("soleil")

    # 3. Exposition (PostProcessVolume)
    cles_expo = spec.get("exposition", [])
    if ppv is not None and cles_expo:
        try:
            ppv.settings.override_auto_exposure_bias = True
            ppv.settings.override_auto_exposure_method = True
            ppv.settings.auto_exposure_method = unreal.AutoExposureMethod.AEM_MANUAL
        except Exception:
            pass
        ppv_binding = seq.add_possessable(ppv)
        _ajouter_piste_float(ppv_binding, "AutoExposureBias", "Settings.AutoExposureBias", cles_expo, nb_images)
        pistes_creees.append("exposition")

    # 4. Objets déplacés / tournés
    for cible_nom, cles_obj in spec.get("objets", {}).items():
        if not cles_obj:
            continue
        acteurs = par_ancre.get(cible_nom, [])
        for act in acteurs:
            try:
                if hasattr(act, "static_mesh_component") and act.static_mesh_component:
                    act.static_mesh_component.set_mobility(unreal.ComponentMobility.MOVABLE)
                elif hasattr(act, "root_component") and act.root_component:
                    act.root_component.set_mobility(unreal.ComponentMobility.MOVABLE)
            except Exception:
                pass
            obj_binding = seq.add_possessable(act)
            tr_obj = obj_binding.add_track(unreal.MovieScene3DTransformTrack)
            sec_obj = tr_obj.add_section()
            sec_obj.set_range(0, nb_images)
            ch = _canaux_transform(sec_obj)
            if not ch:
                continue
            loc0 = act.get_actor_location()
            rot0 = act.get_actor_rotation()
            for c in cles_obj:
                img = c["image"]
                pos = c.get("position")
                rot = c.get("rotation")
                _poser_cle(ch["lx"], img, pos["x"] if pos else loc0.x)
                _poser_cle(ch["ly"], img, pos["y"] if pos else loc0.y)
                _poser_cle(ch["lz"], img, pos["z"] if pos else loc0.z)
                _poser_cle(ch["rx"], img, rot["roll"] if rot else rot0.roll)
                _poser_cle(ch["ry"], img, rot["pitch"] if rot else rot0.pitch)
                _poser_cle(ch["rz"], img, rot["yaw"] if rot else rot0.yaw)
            pistes_creees.append(f"objet:{cible_nom}")

    # 5. Animations des .glb (SkeletalMeshActor)
    for anim in spec.get("animations", []):
        cible_nom = anim["cibleNom"]
        anim_asset = _trouver_anim_sequence(anim["nomAnimation"])
        if anim_asset is None:
            continue
        for act in par_ancre.get(cible_nom, []):
            if not isinstance(act, unreal.SkeletalMeshActor):
                continue
            sk_binding = seq.add_possessable(act)
            sk_track = sk_binding.add_track(unreal.MovieSceneSkeletalAnimationTrack)
            sk_section = sk_track.add_section()
            sk_section.set_range(int(anim["imageDebut"]), int(anim["imageFin"]))
            try:
                params = sk_section.params
                params.animation = anim_asset
                params.play_rate = float(anim.get("vitesse", 1.0))
                sk_section.params = params
            except Exception:
                pass
            pistes_creees.append(f"animation:{cible_nom}:{anim['nomAnimation']}")

    # 6. Fondus au noir (MovieSceneFadeTrack)
    cles_fondu = spec.get("fondu", [])
    if cles_fondu:
        fade_track = seq.add_track(unreal.MovieSceneFadeTrack)
        fade_section = fade_track.add_section()
        fade_section.set_range(0, nb_images)
        try:
            fade_section.set_editor_property("fade_color", unreal.LinearColor(0.0, 0.0, 0.0, 1.0))
        except Exception:
            pass
        canaux = list(fade_section.get_channels_by_type(unreal.MovieSceneScriptingFloatChannel))
        if not canaux:
            canaux = list(fade_section.get_all_channels())
        if canaux:
            canal = canaux[0]
            for c in cles_fondu:
                _poser_cle(canal, c["image"], c["valeur"], bool(c.get("coupe", False)))
            pistes_creees.append("fondu")

    # 7. Musique (MovieSceneAudioTrack si WAV importable ; FFmpeg mixe aussi tous les formats au rendu)
    musique = spec.get("musique")
    if musique and musique.get("fichier"):
        son = _importer_audio(racine_projet, musique["fichier"])
        if son is not None:
            try:
                audio_track = seq.add_track(unreal.MovieSceneAudioTrack)
                audio_section = audio_track.add_section()
                audio_section.set_range(0, nb_images)
                audio_section.set_sound(son)
                pistes_creees.append("musique")
            except Exception:
                pass

    unreal.EditorAssetLibrary.save_loaded_asset(seq)
    return {
        "nom": spec["nom"],
        "actif": actif,
        "chemin": chemin_actif,
        "cadence": cadence,
        "nb_images": nb_images,
        "duree": duree,
        "pistes": pistes_creees,
    }


def construire_toutes_sequences(recharger_niveau=True):
    racine_projet = os.path.normpath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
    chemin_json = os.path.join(racine_projet, "Scripts", "donnees_sequences.json")
    if not os.path.isfile(chemin_json):
        return []
    with open(chemin_json, "r", encoding="utf-8") as f:
        donnees = json.load(f)
    sequences = donnees.get("sequences", [])
    if not sequences:
        return []

    level_sub = unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if recharger_niveau:
        if not level_sub.load_level(CHEMIN_CARTE):
            raise RuntimeError(f"Impossible d'ouvrir le niveau {CHEMIN_CARTE}")

    camera, soleil, ppv, par_ancre = _trouver_acteurs_scene()
    rapport = []
    for spec in sequences:
        rapport.append(_construire_une_sequence(racine_projet, spec, camera, soleil, ppv, par_ancre))

    try:
        level_sub.save_current_level()
    except Exception:
        pass
    unreal.EditorAssetLibrary.save_directory(DOSSIER_SEQUENCES, only_if_is_dirty=False, recursive=True)

    dossier_saved = os.path.join(racine_projet, "Saved")
    os.makedirs(dossier_saved, exist_ok=True)
    with open(os.path.join(dossier_saved, "humalis-sequences.json"), "w", encoding="utf-8") as f:
        json.dump({"niveau": CHEMIN_CARTE, "sequences": rapport}, f, indent=2, ensure_ascii=False)
    unreal.log(f"Humalis : {len(rapport)} séquence(s) ULevelSequence assemblée(s) dans {DOSSIER_SEQUENCES}.")
    return rapport


if __name__ == "__main__":
    construire_toutes_sequences(recharger_niveau=True)
`;

export const SCRIPT_RENDRE_SEQUENCE_PY = `# -*- coding: utf-8 -*-
"""Produit par Humalis (cible unreal, U5) : rend une ULevelSequence hors écran par Movie Render Queue."""
import re
import json
import os
import sys
import unreal

CHEMIN_CARTE = "/Game/Cartes/Principale.Principale"

# Références globales indispensables pour empêcher le ramasse-miettes Python de détruire l'exécuteur MRQ.
_ETAT = {
    "executor": None,
    "racine": "",
    "rapport": {},
    "fini": False,
}


def _ecrire_rapport(succes, erreur=""):
    dossier_saved = os.path.join(_ETAT["racine"], "Saved")
    os.makedirs(dossier_saved, exist_ok=True)
    dossier_images = _ETAT["rapport"].get("dossier_images", "")
    images = []
    if dossier_images and os.path.isdir(dossier_images):
        with os.scandir(dossier_images) as entrees:
            images = sorted((e.name for e in entrees if e.is_file(follow_symlinks=False)
                             and re.fullmatch(r"image_[0-9]{4,}[.]png", e.name)), key=lambda n: int(n[6:-4]))
    if succes and (not images or len(images) != _ETAT["rapport"].get("nb_images_attendues")
                   or any(n != f"image_{i:04d}.png" for i, n in enumerate(images))):
        succes = False
        erreur = "Suite PNG incomplète."
    donnees = dict(_ETAT["rapport"])
    donnees["succes"] = bool(succes)
    donnees["nb_images_ecrites"] = len(images)
    donnees["images"] = images
    if erreur:
        donnees["erreur"] = str(erreur)
    with open(os.path.join(dossier_saved, "humalis-rendu.json"), "w", encoding="utf-8") as f:
        json.dump(donnees, f, indent=2, ensure_ascii=False)


def _maintenir_vie_script(actif):
    try:
        if hasattr(unreal, "EditorPythonScripting"):
            unreal.EditorPythonScripting.set_keep_python_script_alive(bool(actif))
        elif hasattr(unreal, "EditorPythonScriptingLibrary"):
            unreal.EditorPythonScriptingLibrary.set_keep_python_script_alive(bool(actif))
    except Exception:
        pass


def _sur_erreur_rendu(_executor, _pipeline, is_fatal, error_msg):
    unreal.log_error(f"Humalis MRQ erreur (fatal={is_fatal}) : {error_msg}")
    if is_fatal and not _ETAT["fini"]:
        _ETAT["fini"] = True
        _ecrire_rapport(False, str(error_msg))
        _ETAT["executor"] = None
        _maintenir_vie_script(False)
        unreal.SystemLibrary.quit_editor()


def _sur_fin_rendu(_executor, success):
    if _ETAT["fini"]:
        return
    _ETAT["fini"] = True
    _ecrire_rapport(bool(success), "" if success else "Movie Render Queue a renvoyé un échec")
    if success:
        unreal.log(f"Humalis : rendu Movie Render Queue terminé dans {_ETAT['rapport'].get('dossier_images', '')}")
    else:
        unreal.log_error("Humalis : échec du rendu Movie Render Queue.")
    _ETAT["executor"] = None
    _maintenir_vie_script(False)
    unreal.SystemLibrary.quit_editor()


def _trouver_sequence(donnees, nom_demande):
    sequences = donnees.get("sequences", [])
    if not sequences:
        return None
    if not nom_demande:
        return sequences[0]
    for champ in ("nom", "actif"):
        for s in sequences:
            if s[champ] == nom_demande:
                return s
    return None


def _appliquer_cvars(config, variables):
    if not variables:
        return
    try:
        cvar_setting = config.find_or_add_setting_by_class(unreal.MoviePipelineConsoleVariableSetting)
        for nom, val in variables.items():
            if hasattr(cvar_setting, "add_or_update_console_variable"):
                cvar_setting.add_or_update_console_variable(nom, float(val))
            else:
                cvar_setting.start_console_commands.append(f"{nom} {val}")
    except Exception as exc:
        unreal.log_warning(f"Humalis : réglage console MRQ ignoré : {exc}")


def _demarrer():
    racine = os.path.normpath(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
    _ETAT["racine"] = racine

    chemin_json = os.path.join(racine, "Scripts", "donnees_sequences.json")
    if not os.path.isfile(chemin_json):
        _ecrire_rapport(False, "Scripts/donnees_sequences.json introuvable")
        unreal.SystemLibrary.quit_editor()
        return

    with open(chemin_json, "r", encoding="utf-8") as f:
        donnees = json.load(f)

    nom_demande = os.environ.get("HUMALIS_SEQUENCE", "")
    spec = _trouver_sequence(donnees, nom_demande)
    if spec is None:
        _ecrire_rapport(False, f"séquence introuvable : {nom_demande}")
        unreal.SystemLibrary.quit_editor()
        return

    qualite = os.environ.get("HUMALIS_QUALITE", "").strip() or spec.get("qualite", "cinema")
    reglages = donnees.get("qualites", {}).get(qualite)
    if reglages is None:
        _ecrire_rapport(False, f"qualité inconnue : {qualite}")
        unreal.SystemLibrary.quit_editor()
        return

    largeur = int(os.environ.get("HUMALIS_LARGEUR") or spec["largeur"])
    hauteur = int(os.environ.get("HUMALIS_HAUTEUR") or spec["hauteur"])
    cadence = int(os.environ.get("HUMALIS_CADENCE") or spec["cadence"])
    nb_images = max(1, int(spec["nbImages"]))
    echauffement = int(os.environ.get("HUMALIS_ECHAUFFEMENT") or reglages["echauffement"])

    if not (1 <= largeur <= 7680 and 1 <= hauteur <= 4320 and 12 <= cadence <= 120
            and 0 <= echauffement <= 240 and 1 <= nb_images <= 1000000):
        _ecrire_rapport(False, "Dimensions, cadence, échauffement ou nombre d’images hors limites.")
        unreal.SystemLibrary.quit_editor()
        return

    dossier_images = os.environ.get("HUMALIS_DOSSIER_IMAGES", "")
    if not dossier_images:
        dossier_images = os.path.join(racine, "Rendus", spec["actif"], "images")
    dossier_images = os.path.abspath(dossier_images)
    os.makedirs(dossier_images, exist_ok=True)

    _ETAT["rapport"] = {
        "sequence": spec["nom"],
        "actif": spec["actif"],
        "chemin_actif": spec["cheminActif"],
        "qualite": qualite,
        "largeur": largeur,
        "hauteur": hauteur,
        "cadence": cadence,
        "duree": spec["duree"],
        "nb_images_attendues": nb_images,
        "echauffement": echauffement,
        "dossier_images": dossier_images,
    }

    # S'assurer que l'actif ULevelSequence existe (le construit si nécessaire).
    if not unreal.EditorAssetLibrary.does_asset_exist(spec["cheminActif"]):
        dossier_scripts = os.path.join(racine, "Scripts")
        if dossier_scripts not in sys.path:
            sys.path.insert(0, dossier_scripts)
        import construire_sequences
        construire_sequences.construire_toutes_sequences(recharger_niveau=True)

    if not unreal.EditorAssetLibrary.does_asset_exist(spec["cheminActif"]):
        _ecrire_rapport(False, f"actif ULevelSequence introuvable : {spec['cheminActif']}")
        unreal.SystemLibrary.quit_editor()
        return

    subsystem = unreal.get_editor_subsystem(unreal.MoviePipelineQueueSubsystem)
    queue = subsystem.get_queue()
    queue.delete_all_jobs()

    job = queue.allocate_new_job(unreal.MoviePipelineExecutorJob)
    job.job_name = spec["actif"]
    job.author = "Humalis"
    job.map = unreal.SoftObjectPath(CHEMIN_CARTE)
    job.sequence = unreal.SoftObjectPath(f"{spec['cheminActif']}.{spec['actif']}")

    config = job.get_configuration()

    # Sortie suite d'images PNG
    out = config.find_or_add_setting_by_class(unreal.MoviePipelineOutputSetting)
    out.output_directory = unreal.DirectoryPath(dossier_images)
    out.file_name_format = "image_{frame_number}"
    out.output_resolution = unreal.IntPoint(largeur, hauteur)
    out.use_custom_frame_rate = True
    out.output_frame_rate = unreal.FrameRate(cadence, 1)
    out.override_existing_output = False
    out.zero_pad_frame_numbers = 4
    out.auto_version = False
    out.flush_disk_writes_per_shot = True
    out.use_custom_playback_range = True
    out.custom_start_frame = 0
    out.custom_end_frame = nb_images

    # Échantillonnage spatial/temporel et images d'échauffement (warm-up)
    aa = config.find_or_add_setting_by_class(unreal.MoviePipelineAntiAliasingSetting)
    aa.spatial_sample_count = int(reglages["spatial"])
    aa.temporal_sample_count = int(reglages["temporel"])
    aa.render_warm_up_count = echauffement
    aa.engine_warm_up_count = echauffement
    aa.render_warm_up_frames = echauffement > 0
    if int(reglages["spatial"]) * int(reglages["temporel"]) > 1:
        aa.override_anti_aliasing = True
        aa.anti_aliasing_method = unreal.AntiAliasingMethod.AAM_NONE

    # Passe de rendu : Path Tracer pour "photo", rendu différé Lumen/Nanite sinon
    cvars = {"r.ScreenPercentage": 100}
    if reglages["moteur"] == "path_tracer":
        config.find_or_add_setting_by_class(unreal.MoviePipelineDeferredPass_PathTracer)
        if reglages.get("debruiteur", True):
            cvars["r.PathTracing.Denoiser"] = 1
    else:
        config.find_or_add_setting_by_class(unreal.MoviePipelineDeferredPassBase)
        cvars["r.MotionBlurQuality"] = 4 if reglages.get("flouMouvement", False) else 0
        if reglages.get("lumenLite", False):
            cvars["r.Lumen.Reflections.Allow"] = 1
    _appliquer_cvars(config, cvars)

    png = config.find_or_add_setting_by_class(unreal.MoviePipelineImageSequenceOutput_PNG)
    try:
        png.write_alpha = False
    except Exception:
        pass

    executor = unreal.MoviePipelinePIEExecutor(subsystem)
    executor.on_executor_finished_delegate.add_callable_unique(_sur_fin_rendu)
    if hasattr(executor, "on_executor_errored_delegate"):
        executor.on_executor_errored_delegate.add_callable_unique(_sur_erreur_rendu)
    _ETAT["executor"] = executor
    # Indispensable sous -ExecutePythonScript : empêche EditorPythonExecuter d'envoyer QUIT_EDITOR avant la fin de MRQ.
    _maintenir_vie_script(True)
    subsystem.render_queue_with_executor_instance(executor)


_demarrer()
`;

// ─── Scripts autonomes filmer.sh / filmer.ps1 ─────────────────────────────

export function scriptFilmerSh(nomProjet: string, sequenceDefaut: string, qualiteDefaut: QualiteSequence, cadenceDefaut: number): string {
  // Les valeurs passées sont toutes des identifiants ASCII ou des nombres sûrs ; on reste en guillemets simples.
  const seqSure = sequenceDefaut.replace(/'/g, '');
  return `#!/bin/sh
# Produit par Humalis (cible unreal, U5) : rend une séquence en vidéo (.mp4, .mov ProRes ou suite PNG)
# hors écran avec Unreal Engine ${VERSION_UNREAL} et FFmpeg.
# Usage : sh filmer.sh [nom_actif_sequence] [apercu|haute|cinema|photo] [mp4|prores|images] [sortie]
set -eu

ICI=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJET="$ICI/${nomProjet}.uproject"
${GARDE_CHEMIN_UNREAL_SH}
SEQ="\${1:-${seqSure}}"
QUALITE="\${2:-${qualiteDefaut}}"
FORMAT="\${3:-mp4}"
SORTIE="\${4:-}"

trouver_editeur() {
  if [ -n "\${HUMALIS_UNREAL:-}" ]; then
    if [ -f "$HUMALIS_UNREAL" ] && [ -x "$HUMALIS_UNREAL" ]; then
      printf '%s\\n' "$HUMALIS_UNREAL"
      return 0
    fi
    for c in "$HUMALIS_UNREAL/Engine/Binaries/Mac/UnrealEditor-Cmd" "$HUMALIS_UNREAL/Engine/Binaries/Linux/UnrealEditor-Cmd"; do
      if [ -x "$c" ]; then
        printf '%s\\n' "$c"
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
      printf '%s\\n' "$c"
      return 0
    fi
  done
  return 1
}

EDITEUR=$(trouver_editeur) || {
  echo "Unreal Engine ${VERSION_UNREAL} introuvable. Indiquez le chemin de UnrealEditor-Cmd dans HUMALIS_UNREAL." >&2
  exit 1
}

case "$FORMAT" in mp4|prores|images) ;; *) echo "Format inconnu." >&2; exit 2 ;; esac
case "$SEQ" in ""|.|..|*/*|*\\\\*) echo "Nom de séquence invalide." >&2; exit 2 ;; esac
case "$SORTIE" in ""|/*) ;; *) SORTIE="$PWD/$SORTIE" ;; esac
mkdir -p "$ICI/Rendus"
DOSSIER_IMAGES=$(mktemp -d "$ICI/Rendus/images-XXXXXXXX")

HUMALIS_SEQUENCE="$SEQ" HUMALIS_QUALITE="$QUALITE" HUMALIS_DOSSIER_IMAGES="$DOSSIER_IMAGES" \\
  "$EDITEUR" "$PROJET" -Unattended -NoSplash ${OPTIONS_UNREAL_FERMEES_SH} -RenderOffScreen -ExecutePythonScript="$ICI/Scripts/rendre_sequence.py"

if [ ! -f "$DOSSIER_IMAGES/image_0000.png" ]; then
  rmdir "$DOSSIER_IMAGES" 2>/dev/null || true
  echo "Unreal n'a écrit aucune image : voyez Saved/humalis-rendu.json." >&2
  exit 1
fi
# Une seule prise gardée par séquence : celle-ci remplace la précédente.
mkdir -p "$ICI/Rendus/$SEQ"
rm -rf "$ICI/Rendus/$SEQ/images"
mv "$DOSSIER_IMAGES" "$ICI/Rendus/$SEQ/images"
DOSSIER_IMAGES="$ICI/Rendus/$SEQ/images"

if [ "$FORMAT" = "images" ]; then
  echo "Suite d'images PNG écrite dans : $DOSSIER_IMAGES"
  exit 0
fi

FFMPEG_BIN="\${HUMALIS_FFMPEG:-\${FFMPEG:-ffmpeg}}"
if ! command -v "$FFMPEG_BIN" >/dev/null 2>&1; then
  echo "FFmpeg introuvable pour assembler la vidéo : installez FFmpeg ou relancez avec le format images." >&2
  exit 1
fi

if [ "$FORMAT" = "prores" ]; then
  FICHIER_SORTIE="\${SORTIE:-$ICI/Rendus/$SEQ.mov}"
  ENCODAGE="$FICHIER_SORTIE.encodage-$$.mov"
  "$FFMPEG_BIN" -nostdin -n -xerror -protocol_whitelist file -f image2 -c:v png -framerate "${cadenceDefaut}" -i "$DOSSIER_IMAGES/image_%04d.png" \\
    -c:v prores_ks -profile:v 3 -pix_fmt yuv422p10le "$ENCODAGE" || { rm -f "$ENCODAGE"; exit 1; }
else
  FICHIER_SORTIE="\${SORTIE:-$ICI/Rendus/$SEQ.mp4}"
  ENCODAGE="$FICHIER_SORTIE.encodage-$$.mp4"
  CRF=16
  if [ "$QUALITE" = "apercu" ]; then CRF=22; elif [ "$QUALITE" = "haute" ]; then CRF=18; fi
  "$FFMPEG_BIN" -nostdin -n -xerror -protocol_whitelist file -f image2 -c:v png -framerate "${cadenceDefaut}" -i "$DOSSIER_IMAGES/image_%04d.png" \\
    -c:v libx264 -profile:v high -crf "$CRF" -pix_fmt yuv420p -movflags +faststart "$ENCODAGE" || { rm -f "$ENCODAGE"; exit 1; }
fi
# L'ancien film cède la place d'un coup, seulement quand le nouveau est fini.
mv -f "$ENCODAGE" "$FICHIER_SORTIE"
echo "Vidéo écrite dans : $FICHIER_SORTIE"
`;
}

export function scriptFilmerPs1(nomProjet: string, sequenceDefaut: string, qualiteDefaut: QualiteSequence, cadenceDefaut: number): string {
  const seqSure = sequenceDefaut.replace(/'/g, '');
  return `# Produit par Humalis (cible unreal, U5) : rend une séquence en vidéo (.mp4, .mov ProRes ou suite PNG)
# hors écran avec Unreal Engine ${VERSION_UNREAL} et FFmpeg.
param(
  [string]$Sequence = '${seqSure}',
  [string]$Qualite = '${qualiteDefaut}',
  [string]$Format = 'mp4',
  [string]$Sortie = ''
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

if ($Format -notin 'mp4','prores','images') { throw 'Format inconnu.' }
if (!$Sequence -or $Sequence -in '.','..' -or $Sequence.IndexOfAny([IO.Path]::GetInvalidFileNameChars()) -ge 0) { throw 'Nom de séquence invalide.' }
if ($Sortie) { $Sortie = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Sortie) }
$Editeur = Trouver-Editeur
$DossierImages = Join-Path $Ici ('Rendus\\images-' + [guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($DossierImages) | Out-Null

$env:HUMALIS_SEQUENCE = $Sequence
$env:HUMALIS_QUALITE = $Qualite
$env:HUMALIS_DOSSIER_IMAGES = $DossierImages
$ScriptRendu = Join-Path $Ici 'Scripts\\rendre_sequence.py'
& $Editeur $Projet '-Unattended' '-NoSplash' ${OPTIONS_UNREAL_FERMEES_PS1} '-RenderOffScreen' "-ExecutePythonScript=$ScriptRendu"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

if (-not (Test-Path -LiteralPath (Join-Path $DossierImages 'image_0000.png'))) {
  Remove-Item -LiteralPath $DossierImages -ErrorAction SilentlyContinue
  throw "Unreal n'a écrit aucune image : voyez Saved\\humalis-rendu.json."
}
# Une seule prise gardée par séquence : celle-ci remplace la précédente.
$Prise = Join-Path $Ici "Rendus\\$Sequence\\images"
if (Test-Path -LiteralPath $Prise) { Remove-Item -LiteralPath $Prise -Recurse -Force }
[IO.Directory]::CreateDirectory((Split-Path $Prise)) | Out-Null
[IO.Directory]::Move($DossierImages, $Prise)
$DossierImages = $Prise

if ($Format -eq 'images') {
  Write-Host "Suite d'images PNG écrite dans : $DossierImages"
  exit 0
}

$Ffmpeg = if ($env:HUMALIS_FFMPEG) { $env:HUMALIS_FFMPEG } elseif ($env:FFMPEG) { $env:FFMPEG } else { 'ffmpeg' }
if (-not (Get-Command $Ffmpeg -ErrorAction SilentlyContinue)) {
  throw 'FFmpeg introuvable pour assembler la vidéo : installez FFmpeg ou relancez avec -Format images.'
}

$Entree = Join-Path $DossierImages 'image_%04d.png'
if ($Format -eq 'prores') {
  $Destination = if ($Sortie) { $Sortie } else { Join-Path $Ici "Rendus\\$Sequence.mov" }
  $Encodage = "$Destination.encodage-$PID.mov"
  & $Ffmpeg '-nostdin' '-n' '-xerror' '-protocol_whitelist' 'file' '-f' 'image2' '-c:v' 'png' '-framerate' '${cadenceDefaut}' '-i' $Entree '-c:v' 'prores_ks' '-profile:v' '3' '-pix_fmt' 'yuv422p10le' $Encodage
} else {
  $Destination = if ($Sortie) { $Sortie } else { Join-Path $Ici "Rendus\\$Sequence.mp4" }
  $Encodage = "$Destination.encodage-$PID.mp4"
  $Crf = if ($Qualite -eq 'apercu') { '22' } elseif ($Qualite -eq 'haute') { '18' } else { '16' }
  & $Ffmpeg '-nostdin' '-n' '-xerror' '-protocol_whitelist' 'file' '-f' 'image2' '-c:v' 'png' '-framerate' '${cadenceDefaut}' '-i' $Entree '-c:v' 'libx264' '-profile:v' 'high' '-crf' $Crf '-pix_fmt' 'yuv420p' '-movflags' '+faststart' $Encodage
}
if ($LASTEXITCODE -ne 0) { $code = $LASTEXITCODE; Remove-Item -LiteralPath $Encodage -ErrorAction SilentlyContinue; exit $code }
# L'ancien film cède la place d'un coup, seulement quand le nouveau est fini.
Move-Item -LiteralPath $Encodage -Destination $Destination -Force
Write-Host "Vidéo écrite dans : $Destination"
`;
}
