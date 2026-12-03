/**
 * L'analyse du palier R2 du rendu réaliste (phrases 63 à 66) : « rendu realiste » et ses réglages, la mise au point,
 * l'étalonnage. Les réglages de la ligne « rendu realiste » et la force de l'étalonnage sont des nombres écrits : la
 * chaîne d'image se prépare au début de la scène. La mise au point est une forme, réévaluée à chaque image.
 */
import type { Expression, Instruction } from '../parser/ast.js';
import type { Etalonnage, FormeScene, RenduRealiste, Scene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import { EXEMPLES_REALISTE } from '../parser/rendu-realiste.js';

/** Les scènes qui ont « rendu realiste » (lues par la représentation intermédiaire). */
export const SCENES_REALISTES = new WeakSet<Scene>();

/** Un nombre écrit (« 1,2 », « -2 ») ; undefined pour un calcul ou une variable. */
export function nombreEcrit(e: Expression | undefined): number | undefined {
  if (!e) return undefined;
  if (e.type === 'Nombre') return e.valeur;
  const r = e as unknown as { type: string; operateur?: string; operande?: Expression; valeur?: Expression };
  if ((r.type === 'Negation' || r.type === 'Unaire' || r.type === 'Moins') && r.operande?.type === 'Nombre') return -r.operande.valeur;
  return undefined;
}

/** Ce que l'analyse d'une scène prête à celle du rendu réaliste. */
export interface OutilsRealiste {
  nombre(e: Expression, message: string): void;
}

/** Les lignes « rendu realiste » et « etalonnage », et les mises au point, d'une scène (2d ou 3d). */
export function verifierRenduRealiste(hote: Hote, scene: Scene, o: OutilsRealiste): void {
  const rendus: RenduRealiste[] = [];
  const etalonnages: Etalonnage[] = [];
  const misesAuPoint: FormeScene[] = [];
  const voir = (instructions: Instruction[], profond: boolean): void => {
    for (const i of instructions) {
      if (i.type === 'ParDessusScene') continue;
      if (i.type === 'RenduRealiste' || i.type === 'Etalonnage') {
        if (profond) hote.erreur(`« ${i.type === 'RenduRealiste' ? 'rendu realiste' : 'etalonnage'} » vaut pour toute la scène : écrivez-le à son premier niveau, hors des « si » et des « pour chaque ».`, i.ligne);
        if (i.type === 'RenduRealiste') rendus.push(i);
        else etalonnages.push(i);
        continue;
      }
      if (i.type === 'FormeScene' && i.genre === 'miseAuPoint') misesAuPoint.push(i);
      const r = i as unknown as Record<string, unknown>;
      for (const champ of ['corps', 'alors', 'sinon']) if (Array.isArray(r[champ])) voir(r[champ] as Instruction[], true);
    }
  };
  voir(scene.corps, false);
  if (rendus.length === 0 && etalonnages.length === 0 && misesAuPoint.length === 0) return;
  if (!scene.troisD) {
    for (const r of rendus) hote.erreur(`« rendu realiste » ne va que dans une scène 3d : scene 3d "${scene.nom}" de ${scene.largeur} par ${scene.hauteur} avec description "…" :`, r.ligne);
    for (const e of etalonnages) hote.erreur(`« etalonnage » ne va que dans une scène 3d, avec « rendu realiste ».`, e.ligne);
    return;
  }
  for (const second of rendus.slice(1)) hote.erreur(`une seule ligne « rendu realiste » par scène (déjà ligne ${rendus[0]!.ligne}) : mettez tous ses réglages sur la même ligne, ${EXEMPLES_REALISTE.rendu}`, second.ligne);
  for (const second of etalonnages.slice(1)) hote.erreur(`un seul « etalonnage » par scène (déjà ligne ${etalonnages[0]!.ligne}).`, second.ligne);
  for (const second of misesAuPoint.slice(1)) hote.erreur(`une seule « mise au point » par scène (déjà ligne ${misesAuPoint[0]!.ligne}).`, second.ligne);
  const rendu = rendus[0];
  if (rendu) {
    SCENES_REALISTES.add(scene);
    if (rendu.exposition) {
      o.nombre(rendu.exposition, 'l’exposition du rendu réaliste est un nombre');
      const v = nombreEcrit(rendu.exposition);
      if (v === undefined) hote.erreur(`l’exposition du rendu réaliste est un nombre écrit (la chaîne d’image se prépare au début de la scène) : ${EXEMPLES_REALISTE.rendu}`, rendu.ligne);
      else if (v <= 0) hote.erreur(`l’exposition est plus grande que 0 (1 : l’image telle quelle, 2 : deux fois plus claire) : ${v} n’en est pas une.`, rendu.ligne);
    }
    if (rendu.halo) {
      o.nombre(rendu.halo, 'le halo du rendu réaliste est un nombre');
      const v = nombreEcrit(rendu.halo);
      if (v === undefined) hote.erreur(`le halo du rendu réaliste est un nombre écrit, de 0 à 1 : ${EXEMPLES_REALISTE.rendu}`, rendu.ligne);
      else if (v < 0 || v > 1) hote.erreur(`le halo va de 0 à 1 : ${v} n’en est pas un.`, rendu.ligne);
      if (rendu.sansHalo) hote.erreur('le halo est à la fois réglé et retiré : gardez « halo N » ou « sans halo ».', rendu.ligne);
    }
  } else {
    for (const m of misesAuPoint) hote.erreur(`« mise au point » demande « rendu realiste » dans la même scène : rendu realiste, puis ${EXEMPLES_REALISTE.miseAuPointFiche}`, m.ligne);
    for (const e of etalonnages) hote.erreur(`« etalonnage » demande « rendu realiste » dans la même scène : rendu realiste, puis ${EXEMPLES_REALISTE.etalonnage}`, e.ligne);
  }
  for (const e of etalonnages) {
    if (!/\.cube$/i.test(e.fichier)) hote.erreur(`« ${e.fichier} » n’est pas une table d’étalonnage .cube : exportez-la en .cube (Blender, DaVinci Resolve et les logiciels photo savent le faire).`, e.ligne);
    if (e.force) {
      o.nombre(e.force, 'la force de l’étalonnage est un nombre, en pour cent');
      const v = nombreEcrit(e.force);
      if (v === undefined) hote.erreur(`la force de l’étalonnage est un nombre écrit, en pour cent : ${EXEMPLES_REALISTE.etalonnage}`, e.ligne);
      else if (v < 0 || v > 100) hote.erreur(`la force de l’étalonnage va de 0 à 100 % : ${v} n’en est pas une.`, e.ligne);
    }
  }
}

/** Une mise au point (phrase 65) : sa fiche a x, y et z, sa distance est positive, son flou va de 0 à 1. */
export function formeMiseAuPoint(hote: Hote, forme: FormeScene, o: { nombre(e: Expression, message: string): void; point3d(e: Expression, exemple: string, quoi: string): void }): void {
  if (forme.suivi) o.point3d(forme.suivi, EXEMPLES_REALISTE.miseAuPointFiche, 'suit');
  if (forme.distance) {
    o.nombre(forme.distance, 'la distance de la mise au point est un nombre, en mètres');
    const v = nombreEcrit(forme.distance);
    if (v !== undefined && v <= 0) hote.erreur(`la distance de la mise au point est plus grande que 0 : ${v} n’en est pas une.`, forme.ligne);
  }
  if (forme.flou) {
    o.nombre(forme.flou, 'le flou de la mise au point est un nombre, de 0 à 1');
    const v = nombreEcrit(forme.flou);
    if (v !== undefined && (v < 0 || v > 1)) hote.erreur(`le flou va de 0 à 1 : ${v} n’en est pas un.`, forme.ligne);
  }
}
