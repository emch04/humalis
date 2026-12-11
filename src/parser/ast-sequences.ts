/**
 * L'arbre syntaxique des séquences (Zone 8, P4 à P12, plan 2026-12-11-z8-unreal.md) :
 *
 *     sequence "presentation" de 1920 par 1080 a 24 images par seconde :
 *         qualite cinema
 *         musique "theme.wav" avec volume 0,7 et fondu de 1 seconde
 *         plan "arrivee" de 0 a 5 secondes :
 *             deplacer camera de 18, 4, 22 vers 6, 2,5, 10 regardant 0, 2, 0 avec courbe douce
 *             regler focale a 35 millimetres
 *             animer heure du ciel de 16,5 vers 18,5
 *             fondu depuis noir pendant 0,8 seconde
 *
 *     quand la page se charge :
 *         jouer la sequence "presentation"
 */
import type { Expression } from './ast.js';

/** Les quatre niveaux de rendu d'une séquence (P5). */
export const QUALITES_SEQUENCE = ['apercu', 'haute', 'cinema', 'photo'] as const;
export type QualiteSequence = (typeof QUALITES_SEQUENCE)[number];

/** Les deux interpolations d'un mouvement (P8, P10). */
export type CourbeSequence = 'douce' | 'lineaire';

/** Ce que la caméra regarde (ou autour de quoi elle tourne) : un point 3D ou une fiche `{ x, y, z }`. */
export type CibleRegard =
  | { genre: 'point'; point: [Expression, Expression, Expression] }
  | { genre: 'fiche'; fiche: Expression };

/** Une ligne à l'intérieur d'un « plan "…" de T1 a T2 secondes : » (P8 à P11). */
export type ActionPlanSequence =
  | {
      genre: 'cameraDeplacement';
      de: [Expression, Expression, Expression];
      vers: [Expression, Expression, Expression];
      regardant: CibleRegard;
      courbe: CourbeSequence;
      ligne: number;
    }
  | {
      genre: 'cameraChemin';
      chemin: Expression;
      regardant: CibleRegard;
      courbe: CourbeSequence;
      ligne: number;
    }
  | {
      genre: 'cameraOrbite';
      autour: CibleRegard;
      rayon: Expression;
      hauteur: Expression;
      angleDebut: Expression;
      angleFin: Expression;
      courbe: CourbeSequence;
      ligne: number;
    }
  | {
      genre: 'reglerFocale';
      focale: Expression;
      ouverture?: Expression;
      ligne: number;
    }
  | {
      genre: 'animerFocale';
      debut: Expression;
      fin: Expression;
      ligne: number;
    }
  | {
      genre: 'animerHeure';
      debut: Expression;
      fin: Expression;
      ligne: number;
    }
  | {
      genre: 'animerExposition';
      debut: Expression;
      fin: Expression;
      ligne: number;
    }
  | {
      genre: 'miseAuPointFiche';
      cible: Expression;
      ligne: number;
    }
  | {
      genre: 'animerMiseAuPoint';
      debut: Expression;
      fin: Expression;
      ligne: number;
    }
  | {
      genre: 'deplacerCible';
      cible: Expression;
      de: [Expression, Expression, Expression];
      vers: [Expression, Expression, Expression];
      courbe: CourbeSequence;
      ligne: number;
    }
  | {
      genre: 'tournerCible';
      cible: Expression;
      de: [Expression, Expression, Expression];
      vers: [Expression, Expression, Expression];
      courbe: CourbeSequence;
      ligne: number;
    }
  | {
      genre: 'jouerAnimation';
      nom: string;
      cible: Expression;
      instant?: Expression;
      sansBoucle?: true;
      vitesse?: Expression;
      ligne: number;
    }
  | {
      genre: 'fonduDepuisNoir';
      duree: Expression;
      ligne: number;
    }
  | {
      genre: 'fonduVersNoir';
      duree: Expression;
      ligne: number;
    };

/** Un plan d'une séquence (P7) : « plan "arrivee" de 0 a 5 secondes : ». */
export interface PlanSequence {
  nom: string;
  debut: Expression;
  fin: Expression;
  actions: ActionPlanSequence[];
  ligne: number;
}

/** La musique d'une séquence (P6) : « musique "theme.wav" [avec volume 0,7] [et fondu de 1 seconde] ». */
export interface MusiqueSequence {
  fichier: string;
  volume?: Expression;
  fondu?: Expression;
  ligne: number;
}

/** Le bloc « sequence "nom" [de L par H] [a N images par seconde] [pendant D secondes] : » (P4). */
export interface Sequence {
  type: 'Sequence';
  nom: string;
  largeur?: Expression;
  hauteur?: Expression;
  cadence?: Expression;
  duree?: Expression;
  qualite?: { valeur: QualiteSequence; ligne: number };
  musique?: MusiqueSequence;
  plans: PlanSequence[];
  ligne: number;
}

/** L'action « jouer la sequence "nom" » dans un événement (P12). */
export interface JouerSequence {
  type: 'JouerSequence';
  nom: string;
  ligne: number;
}
