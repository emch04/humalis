/**
 * L'analyse sémantique des séquences (Zone 8, P4 à P12, plan 2026-12-11-z8-unreal.md) :
 * - bornes de résolution (16 à 7680 × 4320, avertissement au-delà de 4K), cadence (12 à 120 i/s), durée (> 0) ;
 * - plans ordonnés et disjoints (chevauchement et désordre refusés avec la ligne du plan en conflit) ;
 * - fondus ≤ durée du plan ;
 * - cibles connues et de type point 3D `{ x, y, z }`, chemin = liste de points 3D (≥ 2 si littéral) ;
 * - focales (10 à 300 mm), ouvertures (1 à 22), heures (0 à 24), expositions (> 0), distances (> 0), rayons (> 0) ;
 * - « jouer la sequence "…" » dans un événement uniquement, visant une séquence déclarée dans la page.
 */
import type { Expression } from '../parser/ast.js';
import type { Scene } from '../parser/ast-jeux.js';
import type { ActionPlanSequence, CibleRegard, JouerSequence, Sequence } from '../parser/ast-sequences.js';
import type { Hote } from './interactions.js';
import { nombreEcrit } from './rendu-realiste.js';
import { decrireType, estConnu, type TypeValeur } from './types.js';
import { EXEMPLES_SEQUENCES } from '../parser/sequences.js';

/** Extensions audio acceptées par « musique "…" » dans une séquence (plan § 6.4 P6). */
export const EXTENSIONS_MUSIQUE_SEQUENCE = /\.(wav|mp3|m4a)$/i;

/** Bornes des résolutions et cadences d'une séquence (plan § 7.1). */
export const LARGEUR_MAX_SEQUENCE = 7680;
export const HAUTEUR_MAX_SEQUENCE = 4320;
export const LARGEUR_4K = 3840;
export const HAUTEUR_4K = 2160;
export const CADENCE_MIN = 12;
export const CADENCE_MAX = 120;

/** La scène 3D associée à chaque séquence acceptée (pour reprendre sa largeur/hauteur par défaut dans la RI). */
export const SCENE_DE_SEQUENCE = new WeakMap<Sequence, Scene>();

/** Nom canonique d'une fiche visée (« voiture », « partie.voiture ») ; undefined pour une autre expression. */
export function cheminFicheSequence(e: Expression): string | undefined {
  if (e.type === 'Reference') return e.nom;
  if (e.type === 'AccesChamp') {
    const parent = cheminFicheSequence(e.objet);
    return parent !== undefined ? `${parent}.${e.champ}` : undefined;
  }
  return undefined;
}

/** Outils fournis par JeuxDeLaPage à l'analyse des séquences. */
export interface OutilsSequence {
  nombre(e: Expression, message: string): void;
  point3d(e: Expression, exemple: string, quoi: string): void;
  scene3d(): Scene | undefined;
}

/** Vérifie qu'une expression est un nombre écrit dans [min, max] (ou > 0). */
function verifierNombreEcrit(
  hote: Hote,
  o: OutilsSequence,
  e: Expression,
  quoi: string,
  ligne: number,
  regle: { min?: number; max?: number; strictMin?: boolean; entier?: boolean; messageBornes: string },
): number | undefined {
  o.nombre(e, `${quoi} est un nombre`);
  const v = nombreEcrit(e);
  if (v === undefined) {
    hote.erreur(`${quoi} doit être un nombre écrit directement.`, ligne);
    return undefined;
  }
  if (regle.entier && !Number.isInteger(v)) {
    hote.erreur(`${quoi} doit être un nombre entier : ${v} n’en est pas un.`, ligne);
    return undefined;
  }
  if (regle.min !== undefined && (regle.strictMin ? v <= regle.min : v < regle.min)) {
    hote.erreur(regle.messageBornes.replace('{v}', String(v)), ligne);
    return undefined;
  }
  if (regle.max !== undefined && v > regle.max) {
    hote.erreur(regle.messageBornes.replace('{v}', String(v)), ligne);
    return undefined;
  }
  return v;
}

/** Vérifie qu'une cible de regard (point 3D ou fiche) a le bon type. */
function verifierRegard(o: OutilsSequence, regard: CibleRegard, exemple: string, quoi: string): void {
  if (regard.genre === 'point') {
    for (const c of regard.point) o.nombre(c, 'chaque coordonnée 3d est un nombre');
  } else {
    o.point3d(regard.fiche, exemple, quoi);
  }
}

/** Vérifie qu'une expression de chemin est une liste de fiches `{ x, y, z }` d'au moins 2 points si littérale. */
function verifierChemin(hote: Hote, chemin: Expression, ligne: number): void {
  const type: TypeValeur = hote.typeDe(chemin);
  if (estConnu(type)) {
    if (type.genre !== 'liste') {
      hote.erreur(`le chemin de la caméra attend une liste de points { x, y, z } ; ici, c’est ${decrireType(type)}. Par exemple : ${EXEMPLES_SEQUENCES.cameraChemin}`, ligne);
      return;
    }
    const elem = type.de;
    if (estConnu(elem)) {
      const ok =
        elem.genre === 'fiche' &&
        ['x', 'y', 'z'].every((c) => {
          const ch = elem.champs.find((x) => x.nom === c);
          return ch !== undefined && (!estConnu(ch.type) || ch.type.genre === 'nombre');
        });
      if (!ok) {
        hote.erreur(`chaque point du chemin doit être une fiche avec x, y et z en nombres ; ici, les éléments sont ${decrireType(elem)}.`, ligne);
      }
    }
  }
  if (chemin.type === 'Liste' && chemin.elements.length < 2) {
    hote.erreur(`un chemin de caméra doit contenir au moins 2 points (trouvé ${chemin.elements.length}).`, ligne);
  }
}

/** Vérifie un bloc « sequence "nom" … : » (P4 à P11). */
export function analyserSequencePage(
  hote: Hote,
  seq: Sequence,
  o: OutilsSequence,
  contexte: { auPremierNiveau: boolean; existantes: Map<string, number>; listesVariables: ReadonlyMap<string, number> },
): void {
  if (!contexte.auPremierNiveau) {
    hote.erreur(`une séquence se déclare directement dans la page, au même niveau que « scene 3d » : ${EXEMPLES_SEQUENCES.sequence}`, seq.ligne);
    return;
  }
  const deja = contexte.existantes.get(seq.nom);
  if (deja !== undefined) {
    hote.erreur(`la séquence « ${seq.nom} » existe déjà dans cette page (ligne ${deja}).`, seq.ligne);
  } else {
    contexte.existantes.set(seq.nom, seq.ligne);
  }

  // Résolution (L × H) : positive, entière, ≤ 7680 × 4320 ; avertissement au-delà de 4K.
  let largeur: number | undefined;
  let hauteur: number | undefined;
  if (seq.largeur && seq.hauteur) {
    largeur = verifierNombreEcrit(hote, o, seq.largeur, 'la largeur de la séquence', seq.ligne, {
      min: 0,
      strictMin: true,
      max: LARGEUR_MAX_SEQUENCE,
      entier: true,
      messageBornes: `la largeur d’une séquence doit être positive et au plus ${LARGEUR_MAX_SEQUENCE} pixels : {v} n’est pas acceptée.`,
    });
    hauteur = verifierNombreEcrit(hote, o, seq.hauteur, 'la hauteur de la séquence', seq.ligne, {
      min: 0,
      strictMin: true,
      max: HAUTEUR_MAX_SEQUENCE,
      entier: true,
      messageBornes: `la hauteur d’une séquence doit être positive et au plus ${HAUTEUR_MAX_SEQUENCE} pixels : {v} n’est pas acceptée.`,
    });
    if (largeur !== undefined && hauteur !== undefined && (largeur > LARGEUR_4K || hauteur > HAUTEUR_4K)) {
      hote.avertissement(
        `la séquence « ${seq.nom} » dépasse la 4K (${largeur} × ${hauteur}, au-delà de ${LARGEUR_4K} × ${HAUTEUR_4K}) : le rendu vidéo demandera beaucoup de mémoire et de temps.`,
        seq.ligne,
      );
    }
  }

  // Cadence : 12 à 120 images par seconde (défaut 24).
  if (seq.cadence) {
    verifierNombreEcrit(hote, o, seq.cadence, 'la cadence de la séquence', seq.ligne, {
      min: CADENCE_MIN,
      max: CADENCE_MAX,
      entier: true,
      messageBornes: `la cadence d’une séquence va de ${CADENCE_MIN} à ${CADENCE_MAX} images par seconde : {v} n’en est pas une.`,
    });
  }

  // Durée explicite « pendant D secondes » : > 0.
  let dureeExplicite: number | undefined;
  if (seq.duree) {
    dureeExplicite = verifierNombreEcrit(hote, o, seq.duree, 'la durée de la séquence', seq.ligne, {
      min: 0,
      strictMin: true,
      messageBornes: 'la durée de la séquence doit être plus grande que 0 : {v} n’en est pas une.',
    });
  }

  // Plans : au moins un, noms distincts, intervalles valides, ordonnés et sans chevauchement.
  if (seq.plans.length === 0) {
    hote.erreur(`la séquence « ${seq.nom} » doit contenir au moins un plan : ${EXEMPLES_SEQUENCES.plan}`, seq.ligne);
  }

  const nomsPlans = new Map<string, number>();
  const intervalles: { nom: string; debut: number; fin: number; ligne: number }[] = [];
  let maxFin = 0;

  for (const plan of seq.plans) {
    const dejaPlan = nomsPlans.get(plan.nom);
    if (dejaPlan !== undefined) {
      hote.erreur(`le plan « ${plan.nom} » existe déjà dans la séquence « ${seq.nom} » (ligne ${dejaPlan}).`, plan.ligne);
    } else {
      nomsPlans.set(plan.nom, plan.ligne);
    }

    const debut = verifierNombreEcrit(hote, o, plan.debut, 'le début du plan', plan.ligne, {
      min: 0,
      messageBornes: 'le début d’un plan est positif ou nul (au moins 0 seconde) : {v} n’en est pas un.',
    });
    const fin = verifierNombreEcrit(hote, o, plan.fin, 'la fin du plan', plan.ligne, {
      min: 0,
      strictMin: true,
      messageBornes: 'la fin d’un plan doit être plus grande que 0 : {v} n’en est pas une.',
    });

    let dureePlan: number | undefined;
    if (debut !== undefined && fin !== undefined) {
      if (fin <= debut) {
        hote.erreur(`la fin du plan « ${plan.nom} » (${fin} s) doit être plus grande que son début (${debut} s).`, plan.ligne);
      } else {
        dureePlan = fin - debut;
        if (fin > maxFin) maxFin = fin;
        if (dureeExplicite !== undefined && fin > dureeExplicite) {
          hote.erreur(
            `le plan « ${plan.nom} » finit à ${fin} secondes et dépasse la durée de la séquence (pendant ${dureeExplicite} secondes).`,
            plan.ligne,
          );
        }
        // Vérifie chevauchement et ordre par rapport aux plans précédents.
        let chevauche = false;
        for (const prec of intervalles) {
          if (debut < prec.fin && fin > prec.debut) {
            hote.erreur(
              `le plan « ${plan.nom} » (${debut} à ${fin} s) chevauche le plan « ${prec.nom} » (${prec.debut} à ${prec.fin} s, ligne ${prec.ligne}).`,
              plan.ligne,
            );
            chevauche = true;
            break;
          }
        }
        if (!chevauche && intervalles.length > 0) {
          const dernier = intervalles[intervalles.length - 1]!;
          if (debut < dernier.fin) {
            hote.erreur(
              `le plan « ${plan.nom} » (${debut} à ${fin} s) arrive avant le plan « ${dernier.nom} » (${dernier.debut} à ${dernier.fin} s, ligne ${dernier.ligne}) : écrivez les plans dans l’ordre du temps.`,
              plan.ligne,
            );
          }
        }
        intervalles.push({ nom: plan.nom, debut, fin, ligne: plan.ligne });
      }
    }

    analyserActionsPlan(hote, o, plan.actions, {
      nomPlan: plan.nom,
      debut,
      fin,
      dureePlan,
      listesVariables: contexte.listesVariables,
    });
  }

  // Musique (P6) : extension, volume [0, 1], fondu ≥ 0 et ≤ durée de la séquence.
  const dureeTotale = dureeExplicite ?? maxFin;
  if (seq.musique) {
    const m = seq.musique;
    if (!EXTENSIONS_MUSIQUE_SEQUENCE.test(m.fichier)) {
      hote.erreur(`« ${m.fichier} » n’est pas un fichier audio accepté pour une séquence : utilisez .wav, .mp3 ou .m4a.`, m.ligne);
    }
    if (m.volume) {
      verifierNombreEcrit(hote, o, m.volume, 'le volume de la musique', m.ligne, {
        min: 0,
        max: 1,
        messageBornes: 'le volume de la musique va de 0 à 1 : {v} n’en est pas un.',
      });
    }
    if (m.fondu) {
      const f = verifierNombreEcrit(hote, o, m.fondu, 'le fondu de la musique', m.ligne, {
        min: 0,
        messageBornes: 'le fondu de la musique est positif ou nul : {v} n’en est pas un.',
      });
      if (f !== undefined && dureeTotale > 0 && f > dureeTotale) {
        hote.erreur(`le fondu de la musique (${f} s) dépasse la durée de la séquence (${dureeTotale} s).`, m.ligne);
      }
    }
  }
}

/** Vérifie toutes les lignes (P8 à P11) d'un plan. */
function analyserActionsPlan(
  hote: Hote,
  o: OutilsSequence,
  actions: ActionPlanSequence[],
  ctx: { nomPlan: string; debut?: number; fin?: number; dureePlan?: number; listesVariables: ReadonlyMap<string, number> },
): void {
  let ligneCamera: number | undefined;
  let ligneFocale: number | undefined;
  let ligneHeure: number | undefined;
  let ligneExposition: number | undefined;
  let ligneMap: number | undefined;
  let ligneFonduDepuis: number | undefined;
  let ligneFonduVers: number | undefined;
  const deplacements = new Map<string, number>();
  const rotations = new Map<string, number>();

  for (const a of actions) {
    switch (a.genre) {
      case 'cameraDeplacement': {
        if (ligneCamera !== undefined) {
          hote.erreur(`un plan n’accepte qu’un seul mouvement de caméra (déjà ligne ${ligneCamera}).`, a.ligne);
        } else ligneCamera = a.ligne;
        for (const c of [...a.de, ...a.vers]) o.nombre(c, 'chaque coordonnée de la caméra est un nombre');
        verifierRegard(o, a.regardant, EXEMPLES_SEQUENCES.cameraDeplacement, 'la caméra regarde');
        break;
      }
      case 'cameraChemin': {
        if (ligneCamera !== undefined) {
          hote.erreur(`un plan n’accepte qu’un seul mouvement de caméra (déjà ligne ${ligneCamera}).`, a.ligne);
        } else ligneCamera = a.ligne;
        verifierChemin(hote, a.chemin, a.ligne);
        if (a.chemin.type === 'Reference') {
          const nb = ctx.listesVariables.get(a.chemin.nom);
          if (nb !== undefined && nb < 2) {
            hote.erreur(`le chemin « ${a.chemin.nom} » doit contenir au moins 2 points (trouvé ${nb}).`, a.ligne);
          }
        }
        verifierRegard(o, a.regardant, EXEMPLES_SEQUENCES.cameraChemin, 'la caméra regarde');
        break;
      }
      case 'cameraOrbite': {
        if (ligneCamera !== undefined) {
          hote.erreur(`un plan n’accepte qu’un seul mouvement de caméra (déjà ligne ${ligneCamera}).`, a.ligne);
        } else ligneCamera = a.ligne;
        verifierRegard(o, a.autour, EXEMPLES_SEQUENCES.cameraOrbite, 'la caméra tourne autour de');
        verifierNombreEcrit(hote, o, a.rayon, 'le rayon de l’orbite', a.ligne, {
          min: 0,
          strictMin: true,
          messageBornes: 'le rayon de l’orbite doit être plus grand que 0 : {v} n’en est pas un.',
        });
        o.nombre(a.hauteur, 'la hauteur de la caméra est un nombre');
        o.nombre(a.angleDebut, 'l’angle de départ de l’orbite est un nombre');
        o.nombre(a.angleFin, 'l’angle d’arrivée de l’orbite est un nombre');
        break;
      }
      case 'reglerFocale': {
        if (ligneFocale !== undefined) {
          hote.erreur(`la focale est déjà réglée ou animée dans ce plan (ligne ${ligneFocale}).`, a.ligne);
        } else ligneFocale = a.ligne;
        verifierNombreEcrit(hote, o, a.focale, 'la focale', a.ligne, {
          min: 10,
          max: 300,
          messageBornes: 'la focale va de 10 à 300 millimètres : {v} n’en est pas une.',
        });
        if (a.ouverture) {
          verifierNombreEcrit(hote, o, a.ouverture, 'l’ouverture', a.ligne, {
            min: 1,
            max: 22,
            messageBornes: 'l’ouverture va de 1 à 22 (par exemple 2,8) : {v} n’en est pas une.',
          });
        }
        break;
      }
      case 'animerFocale': {
        if (ligneFocale !== undefined) {
          hote.erreur(`la focale est déjà réglée ou animée dans ce plan (ligne ${ligneFocale}).`, a.ligne);
        } else ligneFocale = a.ligne;
        verifierNombreEcrit(hote, o, a.debut, 'la focale de départ', a.ligne, {
          min: 10,
          max: 300,
          messageBornes: 'la focale va de 10 à 300 millimètres : {v} n’en est pas une.',
        });
        verifierNombreEcrit(hote, o, a.fin, 'la focale d’arrivée', a.ligne, {
          min: 10,
          max: 300,
          messageBornes: 'la focale va de 10 à 300 millimètres : {v} n’en est pas une.',
        });
        break;
      }
      case 'animerHeure': {
        if (ligneHeure !== undefined) {
          hote.erreur(`l’heure du ciel est déjà animée dans ce plan (ligne ${ligneHeure}).`, a.ligne);
        } else ligneHeure = a.ligne;
        verifierNombreEcrit(hote, o, a.debut, 'l’heure de départ du ciel', a.ligne, {
          min: 0,
          max: 24,
          messageBornes: 'l’heure du ciel va de 0 à 24 : {v} n’en est pas une.',
        });
        verifierNombreEcrit(hote, o, a.fin, 'l’heure d’arrivée du ciel', a.ligne, {
          min: 0,
          max: 24,
          messageBornes: 'l’heure du ciel va de 0 à 24 : {v} n’en est pas une.',
        });
        break;
      }
      case 'animerExposition': {
        if (ligneExposition !== undefined) {
          hote.erreur(`l’exposition est déjà animée dans ce plan (ligne ${ligneExposition}).`, a.ligne);
        } else ligneExposition = a.ligne;
        verifierNombreEcrit(hote, o, a.debut, 'l’exposition de départ', a.ligne, {
          min: 0,
          strictMin: true,
          messageBornes: 'l’exposition est plus grande que 0 (1 : l’image telle quelle, 2 : deux fois plus claire) : {v} n’en est pas une.',
        });
        verifierNombreEcrit(hote, o, a.fin, 'l’exposition d’arrivée', a.ligne, {
          min: 0,
          strictMin: true,
          messageBornes: 'l’exposition est plus grande que 0 (1 : l’image telle quelle, 2 : deux fois plus claire) : {v} n’en est pas une.',
        });
        break;
      }
      case 'miseAuPointFiche': {
        if (ligneMap !== undefined) {
          hote.erreur(`la mise au point est déjà réglée dans ce plan (ligne ${ligneMap}).`, a.ligne);
        } else ligneMap = a.ligne;
        o.point3d(a.cible, EXEMPLES_SEQUENCES.miseAuPointFiche, 'la mise au point vise');
        break;
      }
      case 'animerMiseAuPoint': {
        if (ligneMap !== undefined) {
          hote.erreur(`la mise au point est déjà réglée dans ce plan (ligne ${ligneMap}).`, a.ligne);
        } else ligneMap = a.ligne;
        verifierNombreEcrit(hote, o, a.debut, 'la distance de mise au point de départ', a.ligne, {
          min: 0,
          strictMin: true,
          messageBornes: 'la distance de la mise au point est plus grande que 0 : {v} n’en est pas une.',
        });
        verifierNombreEcrit(hote, o, a.fin, 'la distance de mise au point d’arrivée', a.ligne, {
          min: 0,
          strictMin: true,
          messageBornes: 'la distance de la mise au point est plus grande que 0 : {v} n’en est pas une.',
        });
        break;
      }
      case 'deplacerCible': {
        o.point3d(a.cible, EXEMPLES_SEQUENCES.deplacerCible, 'deplacer vise');
        const cle = cheminFicheSequence(a.cible);
        if (cle !== undefined) {
          const prec = deplacements.get(cle);
          if (prec !== undefined) hote.erreur(`« ${cle} » est déjà déplacée dans ce plan (ligne ${prec}).`, a.ligne);
          else deplacements.set(cle, a.ligne);
        }
        for (const c of [...a.de, ...a.vers]) o.nombre(c, 'chaque coordonnée de déplacement est un nombre');
        break;
      }
      case 'tournerCible': {
        o.point3d(a.cible, EXEMPLES_SEQUENCES.tournerCible, 'tourner vise');
        const cle = cheminFicheSequence(a.cible);
        if (cle !== undefined) {
          const prec = rotations.get(cle);
          if (prec !== undefined) hote.erreur(`« ${cle} » est déjà tournée dans ce plan (ligne ${prec}).`, a.ligne);
          else rotations.set(cle, a.ligne);
        }
        for (const c of [...a.de, ...a.vers]) o.nombre(c, 'chaque angle de rotation est un nombre');
        break;
      }
      case 'jouerAnimation': {
        o.point3d(a.cible, EXEMPLES_SEQUENCES.jouerAnimation, 'jouer animation vise');
        if (a.nom.trim() === '') {
          hote.erreur(`le nom de l’animation ne peut pas être vide : ${EXEMPLES_SEQUENCES.jouerAnimation}`, a.ligne);
        }
        if (a.instant) {
          const t = verifierNombreEcrit(hote, o, a.instant, 'l’instant de l’animation', a.ligne, {
            min: 0,
            messageBornes: 'l’instant d’une animation est positif ou nul : {v} n’en est pas un.',
          });
          if (t !== undefined && ctx.debut !== undefined && ctx.fin !== undefined && (t < ctx.debut || t > ctx.fin)) {
            hote.erreur(
              `l’animation « ${a.nom} » démarre à ${t} secondes, hors du plan « ${ctx.nomPlan} » (entre ${ctx.debut} et ${ctx.fin} secondes).`,
              a.ligne,
            );
          }
        }
        if (a.vitesse) {
          verifierNombreEcrit(hote, o, a.vitesse, 'la vitesse de l’animation', a.ligne, {
            min: 0,
            strictMin: true,
            messageBornes: 'la vitesse d’une animation est plus grande que 0 : {v} n’en est pas une.',
          });
        }
        break;
      }
      case 'fonduDepuisNoir':
      case 'fonduVersNoir': {
        const estDepuis = a.genre === 'fonduDepuisNoir';
        if (estDepuis) {
          if (ligneFonduDepuis !== undefined) hote.erreur(`« fondu depuis noir » est déjà écrit dans ce plan (ligne ${ligneFonduDepuis}).`, a.ligne);
          else ligneFonduDepuis = a.ligne;
        } else {
          if (ligneFonduVers !== undefined) hote.erreur(`« fondu vers noir » est déjà écrit dans ce plan (ligne ${ligneFonduVers}).`, a.ligne);
          else ligneFonduVers = a.ligne;
        }
        const duree = verifierNombreEcrit(hote, o, a.duree, 'la durée du fondu', a.ligne, {
          min: 0,
          strictMin: true,
          messageBornes: 'la durée du fondu est plus grande que 0 : {v} n’en est pas une.',
        });
        if (duree !== undefined && ctx.dureePlan !== undefined && duree > ctx.dureePlan) {
          hote.erreur(
            `le fondu (${duree} s) est plus long que le plan « ${ctx.nomPlan} » (${ctx.dureePlan} s).`,
            a.ligne,
          );
        }
        break;
      }
    }
  }
}

/** Vérifications en fin de page : scène 3D obligatoire pour les séquences, et existence des séquences jouées (P12). */
export function verifierFinSequencesPage(
  hote: Hote,
  sequences: Sequence[],
  appels: JouerSequence[],
  scene3d: Scene | undefined,
): void {
  const noms = new Set(sequences.map((s) => s.nom));
  for (const seq of sequences) {
    if (!scene3d) {
      hote.erreur(
        `la séquence « ${seq.nom} » demande une « scene 3d » dans la même page : scene 3d "ma_scene" de 1280 par 720 avec description "…" :`,
        seq.ligne,
      );
    } else {
      SCENE_DE_SEQUENCE.set(seq, scene3d);
    }
  }
  for (const appel of appels) {
    if (!noms.has(appel.nom)) {
      const connues = [...noms];
      hote.erreur(
        connues.length > 0
          ? `la séquence « ${appel.nom} » n’existe pas dans cette page. Séquences de la page : ${connues.join(', ')}.`
          : `la séquence « ${appel.nom} » n’existe pas dans cette page : déclarez-la avec ${EXEMPLES_SEQUENCES.sequence}`,
        appel.ligne,
      );
    }
  }
}
