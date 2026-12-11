/**
 * Représentation intermédiaire des séquences (Zone 8, P4 à P12, plan 2026-12-11-z8-unreal.md).
 *
 * Consommée par le lecteur déterministe (web, bureau, Apple, Android, Windows, Godot) et par
 * la future génération Sequencer / Movie Render Queue d'Unreal Engine 5 (U5).
 */
import type { Expression } from '../parser/ast.js';
import type { FormeScene } from '../parser/ast-jeux.js';
import type { CibleRegard, CourbeSequence, JouerSequence, QualiteSequence, Sequence } from '../parser/ast-sequences.js';
import { nombreEcrit } from '../analyse/rendu-realiste.js';
import { cheminFicheSequence, SCENE_DE_SEQUENCE } from '../analyse/sequences.js';
import type { Valeur } from './types.js';

/** Cible du regard (ou centre d'orbite) dans la RI. */
export type CibleRegardRI =
  | { genre: 'point'; point: [Valeur, Valeur, Valeur] }
  | { genre: 'fiche'; fiche: Valeur; cibleNom?: string };

/** Mouvement de caméra d'un plan dans la RI (P8). */
export type CameraPlanRI =
  | {
      genre: 'deplacement';
      de: [Valeur, Valeur, Valeur];
      vers: [Valeur, Valeur, Valeur];
      regardant: CibleRegardRI;
      courbe: CourbeSequence;
    }
  | {
      genre: 'chemin';
      chemin: Valeur;
      regardant: CibleRegardRI;
      courbe: CourbeSequence;
    }
  | {
      genre: 'orbite';
      autour: CibleRegardRI;
      rayon: number;
      hauteur: Valeur;
      angleDebut: Valeur;
      angleFin: Valeur;
      courbe: CourbeSequence;
    };

/** Réglage ou animation de focale pendant un plan (P9). */
export type FocalePlanRI =
  | { mode: 'fixe'; valeur: number }
  | { mode: 'animee'; debut: number; fin: number };

/** Réglage ou animation de mise au point pendant un plan (P9). */
export type MiseAuPointPlanRI =
  | { mode: 'fiche'; cible: Valeur; cibleNom?: string }
  | { mode: 'distance'; debut: number; fin: number };

/** Déplacement d'un objet pendant un plan (P10). */
export interface DeplacementCibleRI {
  cibleNom: string;
  cible: Valeur;
  de: [Valeur, Valeur, Valeur];
  vers: [Valeur, Valeur, Valeur];
  courbe: CourbeSequence;
  ligne: number;
}

/** Rotation d'un objet pendant un plan (P10, degrés Y-X-Z). */
export interface RotationCibleRI {
  cibleNom: string;
  cible: Valeur;
  de: [Valeur, Valeur, Valeur];
  vers: [Valeur, Valeur, Valeur];
  courbe: CourbeSequence;
  ligne: number;
}

/** Déclenchement d'une animation glTF sur un objet pendant un plan (P10). */
export interface AnimationCibleRI {
  nom: string;
  cibleNom: string;
  cible: Valeur;
  instant: number;
  sansBoucle: boolean;
  vitesse: number;
  ligne: number;
}

/** Un plan de la séquence (P7 à P11). */
export interface PlanSequenceRI {
  nom: string;
  debut: number;
  fin: number;
  camera?: CameraPlanRI;
  focale?: FocalePlanRI;
  ouverture?: number;
  heure?: { debut: number; fin: number };
  exposition?: { debut: number; fin: number };
  miseAuPoint?: MiseAuPointPlanRI;
  deplacements: DeplacementCibleRI[];
  rotations: RotationCibleRI[];
  animations: AnimationCibleRI[];
  fonduDepuisNoir?: number;
  fonduVersNoir?: number;
  ligne: number;
}

/** La musique d'une séquence (P6). */
export interface MusiqueSequenceRI {
  fichier: string;
  volume: number;
  fondu: number;
  ligne: number;
}

/** Une séquence complète dans la RI (P4 à P11). */
export interface SequenceRI {
  nom: string;
  largeur: number;
  hauteur: number;
  cadence: number;
  duree: number;
  qualite: QualiteSequence;
  musique?: MusiqueSequenceRI;
  plans: PlanSequenceRI[];
  ligne: number;
}

/** Action « jouer la sequence "nom" » dans la RI (P12). */
export interface ActionJouerSequenceRI {
  type: 'jouerSequence';
  nom: string;
}

/** Détecte si une forme 3D est ancrée sur une fiche (ex. `voiture.x, voiture.y, voiture.z`) : rend `"voiture"`. */
export function ancreDeForme(forme: FormeScene): string | undefined {
  if (!forme.z) return undefined;
  if (forme.x.type !== 'AccesChamp' || forme.y.type !== 'AccesChamp' || forme.z.type !== 'AccesChamp') return undefined;
  if (forme.x.champ !== 'x' || forme.y.champ !== 'y' || forme.z.champ !== 'z') return undefined;
  const cx = cheminFicheSequence(forme.x.objet);
  const cy = cheminFicheSequence(forme.y.objet);
  const cz = cheminFicheSequence(forme.z.objet);
  if (cx !== undefined && cx === cy && cx === cz) return cx;
  return undefined;
}

/** Traduit une cible de regard AST en RI. */
function regardDe(r: CibleRegard, valeur: (e: Expression) => Valeur): CibleRegardRI {
  if (r.genre === 'point') {
    return { genre: 'point', point: r.point.map(valeur) as [Valeur, Valeur, Valeur] };
  }
  const cibleNom = cheminFicheSequence(r.fiche);
  return { genre: 'fiche', fiche: valeur(r.fiche), ...(cibleNom !== undefined ? { cibleNom } : {}) };
}

/** Traduit un nœud AST `Sequence` en `SequenceRI`. */
export function sequenceDe(seq: Sequence, valeur: (e: Expression) => Valeur): SequenceRI {
  const scene = SCENE_DE_SEQUENCE.get(seq);
  const largeur = nombreEcrit(seq.largeur) ?? scene?.largeur ?? 1920;
  const hauteur = nombreEcrit(seq.hauteur) ?? scene?.hauteur ?? 1080;
  const cadence = nombreEcrit(seq.cadence) ?? 24;
  const qualite: QualiteSequence = seq.qualite?.valeur ?? 'cinema';

  const plans: PlanSequenceRI[] = seq.plans.map((plan) => {
    const debut = nombreEcrit(plan.debut) ?? 0;
    const fin = nombreEcrit(plan.fin) ?? debut;
    const out: PlanSequenceRI = {
      nom: plan.nom,
      debut,
      fin,
      deplacements: [],
      rotations: [],
      animations: [],
      ligne: plan.ligne,
    };
    for (const a of plan.actions) {
      switch (a.genre) {
        case 'cameraDeplacement':
          out.camera = {
            genre: 'deplacement',
            de: a.de.map(valeur) as [Valeur, Valeur, Valeur],
            vers: a.vers.map(valeur) as [Valeur, Valeur, Valeur],
            regardant: regardDe(a.regardant, valeur),
            courbe: a.courbe,
          };
          break;
        case 'cameraChemin':
          out.camera = {
            genre: 'chemin',
            chemin: valeur(a.chemin),
            regardant: regardDe(a.regardant, valeur),
            courbe: a.courbe,
          };
          break;
        case 'cameraOrbite':
          out.camera = {
            genre: 'orbite',
            autour: regardDe(a.autour, valeur),
            rayon: nombreEcrit(a.rayon) ?? 5,
            hauteur: valeur(a.hauteur),
            angleDebut: valeur(a.angleDebut),
            angleFin: valeur(a.angleFin),
            courbe: a.courbe,
          };
          break;
        case 'reglerFocale':
          out.focale = { mode: 'fixe', valeur: nombreEcrit(a.focale) ?? 50 };
          if (a.ouverture) out.ouverture = nombreEcrit(a.ouverture) ?? 2.8;
          break;
        case 'animerFocale':
          out.focale = { mode: 'animee', debut: nombreEcrit(a.debut) ?? 35, fin: nombreEcrit(a.fin) ?? 50 };
          break;
        case 'animerHeure':
          out.heure = { debut: nombreEcrit(a.debut) ?? 12, fin: nombreEcrit(a.fin) ?? 12 };
          break;
        case 'animerExposition':
          out.exposition = { debut: nombreEcrit(a.debut) ?? 1, fin: nombreEcrit(a.fin) ?? 1 };
          break;
        case 'miseAuPointFiche': {
          const cibleNom = cheminFicheSequence(a.cible);
          out.miseAuPoint = { mode: 'fiche', cible: valeur(a.cible), ...(cibleNom !== undefined ? { cibleNom } : {}) };
          break;
        }
        case 'animerMiseAuPoint':
          out.miseAuPoint = { mode: 'distance', debut: nombreEcrit(a.debut) ?? 5, fin: nombreEcrit(a.fin) ?? 10 };
          break;
        case 'deplacerCible':
          out.deplacements.push({
            cibleNom: cheminFicheSequence(a.cible) ?? '',
            cible: valeur(a.cible),
            de: a.de.map(valeur) as [Valeur, Valeur, Valeur],
            vers: a.vers.map(valeur) as [Valeur, Valeur, Valeur],
            courbe: a.courbe,
            ligne: a.ligne,
          });
          break;
        case 'tournerCible':
          out.rotations.push({
            cibleNom: cheminFicheSequence(a.cible) ?? '',
            cible: valeur(a.cible),
            de: a.de.map(valeur) as [Valeur, Valeur, Valeur],
            vers: a.vers.map(valeur) as [Valeur, Valeur, Valeur],
            courbe: a.courbe,
            ligne: a.ligne,
          });
          break;
        case 'jouerAnimation':
          out.animations.push({
            nom: a.nom,
            cibleNom: cheminFicheSequence(a.cible) ?? '',
            cible: valeur(a.cible),
            instant: nombreEcrit(a.instant) ?? debut,
            sansBoucle: a.sansBoucle === true,
            vitesse: nombreEcrit(a.vitesse) ?? 1,
            ligne: a.ligne,
          });
          break;
        case 'fonduDepuisNoir':
          out.fonduDepuisNoir = nombreEcrit(a.duree) ?? 0.5;
          break;
        case 'fonduVersNoir':
          out.fonduVersNoir = nombreEcrit(a.duree) ?? 0.5;
          break;
      }
    }
    return out;
  });

  const maxFin = plans.reduce((acc, p) => Math.max(acc, p.fin), 0);
  const duree = nombreEcrit(seq.duree) ?? maxFin;

  return {
    nom: seq.nom,
    largeur,
    hauteur,
    cadence,
    duree,
    qualite,
    ...(seq.musique
      ? {
          musique: {
            fichier: seq.musique.fichier,
            volume: nombreEcrit(seq.musique.volume) ?? 1,
            fondu: nombreEcrit(seq.musique.fondu) ?? 0,
            ligne: seq.musique.ligne,
          },
        }
      : {}),
    plans,
    ligne: seq.ligne,
  };
}

/** Traduit « jouer la sequence "nom" » en action RI. */
export function jouerSequenceDe(j: JouerSequence): ActionJouerSequenceRI {
  return { type: 'jouerSequence', nom: j.nom };
}
