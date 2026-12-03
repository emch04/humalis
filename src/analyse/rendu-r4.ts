/**
 * L'analyse du palier R4 du rendu réaliste (phrases 71 et 72) : les matières fines (vernis, réfraction, velours,
 * translucidité) et le vent. Choix validés par le responsable (plan R4, C11 à C20) : la réfraction demande la
 * transparence (C13) ; le vent plie les modèles « avec feuillage » et oriente les vagues de l'eau, rien d'autre (C16) ;
 * sa force est constante pendant la scène (C17).
 */
import type { Expression, Instruction } from '../parser/ast.js';
import type { FormeScene, Materiau, Scene, Vent } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import { EXEMPLES_R4 } from '../parser/rendu-r4.js';
import { constanteEcrite, valeurConstante } from './rendu-r3.js';

/** Un nombre écrit à la française (virgule décimale). */
const fr = (v: number): string => String(v).replace('.', ',');

/** La force du vent : de 0 (calme) à 2 (tempête). */
export const FORCE_VENT_MAX = 2;

/** Phrase 71 : les quatre réglages fins d'un matériau, chacun un nombre dans ses bornes. */
export function materiauR4(hote: Hote, m: Materiau): void {
  const pasNombre = (e: Expression | undefined): boolean => {
    if (!e) return false;
    const genre = hote.typeDe(e).genre;
    return genre !== 'nombre' && genre !== 'inconnu';
  };
  const hors = (e: Expression | undefined, min: number, max: number): number | undefined => {
    const v = valeurConstante(e);
    return v !== undefined && (v < min || v > max) ? v : undefined;
  };
  if (pasNombre(m.vernis)) hote.erreur('le vernis d’un matériau est un nombre, de 0 à 1 : et vernis 1', m.ligne);
  const vernis = hors(m.vernis, 0, 1);
  if (vernis !== undefined) hote.erreur(`le vernis va de 0 à 1 (0 : sans vernis ; 1 : une carrosserie neuve) : ${fr(vernis)} n’en est pas un réglage.`, m.ligne);
  if (pasNombre(m.velours)) hote.erreur('le velours d’un matériau est un nombre, de 0 à 1 : et velours 0,8', m.ligne);
  const velours = hors(m.velours, 0, 1);
  if (velours !== undefined) hote.erreur(`le velours va de 0 à 1 (0 : une étoffe lisse ; 1 : un velours épais) : ${fr(velours)} n’en est pas un réglage.`, m.ligne);
  if (pasNombre(m.translucidite)) hote.erreur('la translucidité d’un matériau est un nombre, de 0 à 1 : et translucidite 0,5', m.ligne);
  const translucidite = hors(m.translucidite, 0, 1);
  if (translucidite !== undefined) hote.erreur(`la translucidité va de 0 à 1 (0 : opaque ; 1 : une feuille au soleil) : ${fr(translucidite)} n’en est pas un réglage.`, m.ligne);
  if (pasNombre(m.refraction)) hote.erreur('la réfraction d’un matériau est un nombre, son indice : et refraction 1,5', m.ligne);
  const refraction = hors(m.refraction, 1, 3);
  if (refraction !== undefined) hote.erreur(`la réfraction est un indice, de 1 à 3 (eau 1,33 ; verre 1,5 ; diamant 2,4) : ${fr(refraction)} n’en est pas un.`, m.ligne);
  if (m.refraction && !m.transparence) {
    hote.erreur(`la réfraction tord ce qu’on voit au travers du matériau « ${m.nom} » : ajoutez « et transparence N », par exemple ${EXEMPLES_R4.verre}`, m.ligne);
  }
}

/** Vrai si le matériau porte un réglage du palier R4 (phrase 71). */
export const estMateriauR4 = (m: Materiau | undefined): boolean => !!m && (m.vernis !== undefined || m.refraction !== undefined || m.velours !== undefined || m.translucidite !== undefined);

/** Un terrain est un grand sol : ni vernis, ni velours (phrase 71). */
export function terrainR4(hote: Hote, forme: FormeScene, materiaux: ReadonlyMap<string, Materiau>): void {
  if (forme.genre !== 'terrain') return;
  for (const nom of [forme.materiau, forme.materiauPente]) {
    const m = nom === undefined ? undefined : materiaux.get(nom);
    if (m && (m.vernis !== undefined || m.velours !== undefined)) {
      hote.erreur(`un terrain ne prend pas le vernis ni le velours du matériau « ${nom} » : ils vont aux formes et aux modèles. Donnez au terrain un matériau sans eux.`, forme.ligne);
    }
  }
}

/** Phrase 72 : le vent d'une scène (une ligne, au premier niveau, fixe) ; un vent qui ne plie rien est signalé. */
export function verifierVent(hote: Hote, scene: Scene): void {
  const vents: Vent[] = [];
  let pliable = false;
  const voir = (instructions: Instruction[], profond: boolean): void => {
    for (const i of instructions) {
      if (i.type === 'ParDessusScene') continue;
      if (i.type === 'Vent') {
        if (profond) hote.erreur('le vent souffle sur toute la scène : écrivez-le à son premier niveau, hors des « si » et des « pour chaque ».', i.ligne);
        vents.push(i);
        continue;
      }
      if (i.type === 'FormeScene' && ((i.feuillage && (i.genre === 'modele' || i.genre === 'modeles')) || i.genre === 'eau')) pliable = true;
      const r = i as unknown as Record<string, unknown>;
      for (const champ of ['corps', 'alors', 'sinon']) if (Array.isArray(r[champ])) voir(r[champ] as Instruction[], true);
    }
  };
  voir(scene.corps, false);
  if (!vents.length) return;
  if (!scene.troisD) {
    for (const v of vents) hote.erreur(`le vent ne souffle que dans une scène 3d : scene 3d "${scene.nom}" de ${scene.largeur} par ${scene.hauteur} avec description "…" :`, v.ligne);
    return;
  }
  for (const second of vents.slice(1)) hote.erreur(`un seul vent par scène (déjà ligne ${vents[0]!.ligne}).`, second.ligne);
  const vent = vents[0]!;
  if (![...vent.direction, vent.force].every(constanteEcrite)) {
    hote.erreur(`le vent est fixe : sa direction et sa force sont des nombres écrits (il plie le feuillage pendant toute la scène). ${EXEMPLES_R4.vent}`, vent.ligne);
  } else {
    const [x, , z] = vent.direction.map((e) => valeurConstante(e) ?? 0) as [number, number, number];
    if (Math.hypot(x, z) < 1e-6) hote.erreur(`le vent souffle à l’horizontale : sa direction ne peut être ni nulle, ni droit vers le haut ou le bas. ${EXEMPLES_R4.vent}`, vent.ligne);
    const force = valeurConstante(vent.force);
    if (force !== undefined && (force < 0 || force > FORCE_VENT_MAX)) hote.erreur(`la force du vent va de 0 (calme) à ${FORCE_VENT_MAX} (tempête) : ${fr(force)} n’en est pas une.`, vent.ligne);
  }
  if (!pliable) hote.avertissement(`le vent ne plie rien : ajoutez « avec feuillage » à un modèle (${EXEMPLES_R4.feuillage}), ou de l’eau, dont il oriente les vagues.`, vent.ligne);
}

/** « vent » hors d'une scène. */
export function ventHorsScene(hote: Hote, ligne: number): void {
  hote.erreur(`« vent » s’écrit dans une scène 3d : scene 3d "vitrine" de 960 par 540 avec description "…" : puis ${EXEMPLES_R4.vent}`, ligne);
}

/** Le vent d'une scène pour la RI : direction horizontale normée (x, z) et force ; undefined sans vent valable. */
export function ventDe(vent: Vent | undefined): { x: number; z: number; force: number } | undefined {
  if (!vent) return undefined;
  const [x, , z] = vent.direction.map((e) => valeurConstante(e) ?? 0) as [number, number, number];
  const n = Math.hypot(x, z);
  const force = valeurConstante(vent.force);
  if (n < 1e-6 || force === undefined) return undefined;
  return { x: x / n, z: z / n, force: Math.max(0, Math.min(FORCE_VENT_MAX, force)) };
}
