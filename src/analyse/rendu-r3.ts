/**
 * L'analyse du palier R3 du rendu réaliste (phrases 67 à 70) : la lumière indirecte, les lieux de reflets, l'eau et
 * les rayons du soleil. Choix validés par le responsable (plan R3, C1 à C10) : une heure du ciel qui change est
 * cuite à plusieurs heures (C1) ; « qui suit le soleil » suit l'heure du ciel ; les rayons demandent les ombres du
 * soleil (C3) ; un lieu de reflets est fixe (C8).
 */
import type { Expression, Instruction } from '../parser/ast.js';
import type { FormeScene, LumiereIndirecte, Scene } from '../parser/ast-jeux.js';
import type { Hote } from './interactions.js';
import { EXEMPLES_R3 } from '../parser/rendu-r3.js';

/** Le nombre de lieux de reflets d'une scène (choix C8). */
export const LIEUX_REFLETS_MAX = 8;

/** Une valeur connue à la compilation : un nombre écrit, ou un calcul de nombres écrits. */
export function constanteEcrite(e: Expression | undefined): boolean {
  if (!e) return true;
  if (e.type === 'Nombre') return true;
  if (e.type === 'Calcul') return constanteEcrite(e.gauche) && constanteEcrite(e.droite);
  return false;
}

/** La valeur d'une constante écrite (undefined pour une variable ou un calcul inconnu). */
export function valeurConstante(e: Expression | undefined): number | undefined {
  if (!e) return undefined;
  if (e.type === 'Nombre') return e.valeur;
  if (e.type !== 'Calcul') return undefined;
  const a = valeurConstante(e.gauche);
  const b = valeurConstante(e.droite);
  if (a === undefined || b === undefined) return undefined;
  switch (e.operateur as string) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return b === 0 ? undefined : a / b;
    default:
      return undefined;
  }
}

/** Les lignes « lumiere indirecte », les lieux de reflets et les rayons du soleil d'une scène. */
export function verifierR3(hote: Hote, scene: Scene): void {
  const lignes: LumiereIndirecte[] = [];
  const formes: FormeScene[] = [];
  const voir = (instructions: Instruction[], profond: boolean): void => {
    for (const i of instructions) {
      if (i.type === 'ParDessusScene') continue;
      if (i.type === 'LumiereIndirecte') {
        if (profond) hote.erreur('« lumiere indirecte » vaut pour toute la scène : écrivez-la à son premier niveau, hors des « si » et des « pour chaque ».', i.ligne);
        lignes.push(i);
        continue;
      }
      if (i.type === 'FormeScene') {
        formes.push(i);
        if (i.genre === 'reflets' && profond) hote.erreur(`un lieu de reflets est fixe : écrivez-le au premier niveau de la scène, hors des « si » et des « pour chaque ». ${EXEMPLES_R3.reflets}`, i.ligne);
      }
      const r = i as unknown as Record<string, unknown>;
      for (const champ of ['corps', 'alors', 'sinon']) if (Array.isArray(r[champ])) voir(r[champ] as Instruction[], true);
    }
  };
  voir(scene.corps, false);
  if (!scene.troisD) {
    for (const l of lignes) hote.erreur(`« lumiere indirecte » ne va que dans une scène 3d : scene 3d "${scene.nom}" de ${scene.largeur} par ${scene.hauteur} avec description "…" :`, l.ligne);
    return;
  }
  for (const second of lignes.slice(1)) hote.erreur(`une seule ligne « lumiere indirecte » par scène (déjà ligne ${lignes[0]!.ligne}).`, second.ligne);

  const soleil = formes.find((f) => f.genre === 'soleil');
  const ciel = formes.find((f) => f.genre === 'ciel');
  const cielAHeure = ciel !== undefined && ciel.heure !== undefined;
  const ligne = lignes[0];
  if (ligne) {
    if (ligne.suitLeSoleil && !cielAHeure) {
      hote.erreur(`« qui suit le soleil » suit l’heure du ciel : ajoutez un ciel à heure, par exemple ciel avec heure 17,5 et nuages 0,2`, ligne.ligne);
    }
    // Un soleil écrit dont la direction change ne peut être ni cuit à la compilation, ni suivi (seule l'heure l'est).
    if (soleil?.direction && !soleil.direction.every(constanteEcrite)) {
      hote.erreur(`la direction du soleil change pendant la partie : la lumière indirecte se calcule pour un soleil fixe, ou suit l’heure du ciel. Écrivez sa direction en nombres (lumiere du soleil venant de 1, -1, 0,5), ou retirez le soleil et donnez l’heure au ciel (ciel avec heure moment).`, ligne.ligne);
    }
  }

  const reflets = formes.filter((f) => f.genre === 'reflets');
  if (reflets.length > LIEUX_REFLETS_MAX) hote.erreur(`une scène a ${LIEUX_REFLETS_MAX} lieux de reflets au plus : chacun est une image capturée, gardée en mémoire.`, reflets[LIEUX_REFLETS_MAX]!.ligne);

  const brouillard = formes.find((f) => f.genre === 'brouillard' && f.rayons);
  if (brouillard) {
    if (!soleil) hote.erreur(`les rayons du soleil demandent un soleil dans la scène : lumiere du soleil venant de 1, -1, 0,5 avec intensite 3 et ombres`, brouillard.ligne);
    else if (!soleil.ombres) hote.erreur(`les rayons du soleil passent entre les ombres : ajoutez « et ombres » au soleil (ligne ${soleil.ligne}), par exemple lumiere du soleil venant de 1, -1, 0,5 avec intensite 3 et ombres`, brouillard.ligne);
  }
}

/** Un lieu de reflets (phrase 68) ou une eau (phrase 69) : leurs réglages écrits. */
export function formeR3(hote: Hote, forme: FormeScene, o: { nombre(e: Expression, message: string): void }): void {
  if (forme.genre === 'reflets') {
    const valeurs = [forme.x, forme.y, forme.z, forme.largeur, forme.hauteur, forme.profondeur];
    if (!valeurs.every(constanteEcrite)) hote.erreur(`un lieu de reflets est fixe : sa place et sa taille sont des nombres écrits (l’image du lieu est capturée une fois). ${EXEMPLES_R3.reflets}`, forme.ligne);
  }
  if (forme.genre === 'eau' && forme.vagues) {
    o.nombre(forme.vagues, 'la force des vagues est un nombre, de 0 à 1');
    const v = valeurConstante(forme.vagues);
    if (v !== undefined && (v < 0 || v > 1)) hote.erreur(`les vagues vont de 0 à 1 (0 : une eau calme, un miroir ; 1 : une mer agitée) : ${v} n’en est pas une force.`, forme.ligne);
  }
}

/** « lumiere indirecte » hors d'une scène. */
export function ligneIndirecteHorsScene(hote: Hote, ligne: number): void {
  hote.erreur(`« lumiere indirecte » s’écrit dans une scène 3d : scene 3d "patio" de 960 par 540 avec description "…" : puis ${EXEMPLES_R3.indirecte}`, ligne);
}
