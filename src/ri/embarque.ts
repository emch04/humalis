/**
 * La RI d'un micrologiciel : les durées et les fréquences écrites deviennent des nombres (microsecondes, hertz), les
 * variables de la carte gardent leur sorte, chaque corps devient une suite d'actions.
 */
import type { Expression, Instruction, Programme } from '../parser/ast.js';
import type { ResultatAnalyse } from '../analyse/analyse.js';
import type { Action, MicrologicielRI, VariableCarteRI } from './types.js';
import { mesureEcrite } from '../analyse/unites.js';
import { MEMOIRE } from '../embarque/cartes.js';

/** Une mesure écrite, dans l'unité de base (secondes, hertz, octets) ; 0 si elle n'en est pas une (l'analyse l'a dit). */
const base = (e: Expression | undefined): number => (e?.type === 'Mesure' ? e.valeur * mesureEcrite(e.unite).facteur : 0);
const microsecondes = (e: Expression | undefined): number => Math.round(base(e) * 1_000_000);

export function construireMicrologiciel(programme: Programme, analyse: ResultatAnalyse, actionsDe: (corps: Instruction[], ligne: number) => Action[]): MicrologicielRI {
  const m = programme.micrologiciel!;
  const variables: VariableCarteRI[] = programme.partages.flatMap((v): VariableCarteRI[] => {
    const e = v.valeur;
    const typeValeur = analyse.types.get(v) ?? { genre: 'nombre' as const };
    const negatif = e.type === 'Calcul' && e.operateur === '-' && e.gauche.type === 'Nombre' && e.gauche.valeur === 0;
    const nombre = negatif ? -base(e.droite.type === 'Mesure' ? e.droite : undefined) || -(e.droite.type === 'Nombre' ? e.droite.valeur : 0) : e.type === 'Mesure' ? base(e) : e.type === 'Nombre' ? e.valeur : undefined;
    if (e.type === 'Booleen') return [{ nom: v.nom, sorte: 'booleen', depart: e.valeur, typeValeur, ligne: v.ligne }];
    if (e.type === 'CanalVide') return [{ nom: v.nom, sorte: 'canal', typeValeur, ligne: v.ligne }];
    if (e.type === 'ListeBornee') return [{ nom: v.nom, sorte: 'liste', de: e.de, borne: e.borne, typeValeur, ligne: v.ligne }];
    if (nombre !== undefined) return [{ nom: v.nom, sorte: 'nombre', depart: Number(nombre.toPrecision(15)), typeValeur, ligne: v.ligne }];
    return [];
  });
  return {
    carte: m.carte,
    ligne: m.ligne,
    corps: actionsDe(m.corps, m.ligne),
    broches: m.branchements.map((b) => ({
      nom: b.nom,
      numero: b.numero,
      mode: b.mode,
      ...(b.tirage ? { tirage: b.tirage } : {}),
      ...(b.frequence ? { frequence: base(b.frequence) } : {}),
      ...(b.bornes ? { bornes: b.bornes } : {}),
      ligne: b.ligne,
    })),
    taches: m.taches.map((t) => ({
      nom: t.nom,
      ...(t.periode ? { periode: microsecondes(t.periode) } : {}),
      priorite: t.priorite ?? 'normale',
      ...(t.echeance ? { echeance: microsecondes(t.echeance) } : {}),
      memoire: t.memoire ? Math.round(base(t.memoire)) : MEMOIRE.zoneTache,
      ...(t.coeur !== undefined ? { coeur: t.coeur } : {}),
      corps: actionsDe(t.corps, t.ligne),
      ...(t.depasse ? { depasse: actionsDe(t.depasse.corps, t.depasse.ligne) } : {}),
      ligne: t.ligne,
    })),
    evenements: m.evenements.map((e) =>
      e.genre === 'interruption'
        ? { genre: 'interruption' as const, broche: e.broche, front: e.front, corps: actionsDe(e.corps, e.ligne), ligne: e.ligne }
        : { genre: 'minuterie' as const, periode: microsecondes(e.periode), corps: actionsDe(e.corps, e.ligne), ligne: e.ligne },
    ),
    ...(m.chienDeGarde ? { chienDeGarde: microsecondes(m.chienDeGarde.duree) } : {}),
    variables,
  };
}
