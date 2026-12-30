/**
 * « avec style "allume" si nuit » : une classe CSS qui suit une condition. Le navigateur l'applique telle quelle
 * (web, site statique, moteur, bureau). Les applications Apple et Android calculent le style de chaque cas et
 * choisissent selon la condition ; Windows repose le style de l'élément quand elle change.
 */
import { estCombine, type Test, type Valeur } from '../../ri/types.js';

export interface ClassesSi { classes: string[]; si: Test }

/** La condition qu'un composant reçoit de son appel (css-exact.ts) : celle que la page a écrite. */
const ecrite = (t: Test): Test => ((t as { type?: unknown }).type === 'duParent' ? (t as unknown as { si: Test }).si : t);

/** Le « si … sinon » dont chaque question vient : celle de sa branche « si », et sa négation pour le « sinon ». */
const branches = new WeakMap<object, { condition: object; cote: number }>();
export const estLaBranche = (si: Test, condition: object, cote: number): Test => { branches.set(si, { condition, cote }); return si; };
/** « si x » et le « sinon » du même « si » : l'une des deux est vraie, et une seule. */
export function seCompletent(x1: Test, x2: Test): boolean {
  const a = branches.get(ecrite(x1)), b = branches.get(ecrite(x2));
  return a !== undefined && b !== undefined && a.condition === b.condition && a.cote !== b.cote;
}

/** « mode est egal a "a" » et « mode est egal a "b" » : jamais vraies ensemble. */
export function seExcluent(x1: Test, x2: Test): boolean {
  if (seCompletent(x1, x2)) return true;
  const a = ecrite(x1), b = ecrite(x2);
  if (estCombine(a) || estCombine(b) || a.operateur !== 'egal' || b.operateur !== 'egal' || a.negation || b.negation) return false;
  const fixe = (v: Valeur | undefined): string | undefined => {
    if (v?.type === 'nombre') return `n${v.valeur}`;
    if (v?.type !== 'texte' || v.versions || v.parties.some((p) => !('texte' in p))) return undefined;
    return `t${v.parties.map((p) => ('texte' in p ? p.texte : '')).join('')}`;
  };
  const x = fixe(a.droite), y = fixe(b.droite);
  if (x === undefined || y === undefined || x[0] !== y[0] || x === y) return false;
  return JSON.stringify(a.gauche) === JSON.stringify(b.gauche);
}

/** Vrai quand ces conditions donnent plus de styles que « limite » pour un seul élément, sans compter les cas impossibles : seize, quatre conditions libres. */
export function tropDeStyles(si: Test[], limite = 16): boolean {
  let reste = limite;
  const compter = (i: number, vraies: Test[]): void => {
    if (reste < 0) return;
    if (i === si.length) { reste--; return; }
    // Ni le « si » ni son « sinon » : ce cas n'existe pas.
    const autre = si.findIndex((s, j) => j < i && seCompletent(s, si[i]!));
    if (autre >= 0) { compter(i + 1, vraies.includes(si[autre]!) ? vraies : [...vraies, si[i]!]); return; }
    if (!vraies.some((v) => seExcluent(v, si[i]!))) compter(i + 1, [...vraies, si[i]!]);
    compter(i + 1, vraies);
  };
  compter(0, []);
  return reste < 0;
}

/** Au-delà de quatre conditions libres, chaque propriété choisit à part, selon les seules conditions qui la changent ; huit au plus, pour deux cent cinquante-six cas à comparer. */
export const CAS_PAR_PROPRIETE = 256;
/** Une même propriété garde seize cas au plus : au-delà, elle suit trop de conditions à la fois. */
export const CHOIX_PAR_PROPRIETE = 15;

/** Trop de conditions libres sur un seul élément d'une page ordinaire (une page dessinée en accepte six). */
export const refusStyleConditionnel = (classes: string[]) =>
  `« avec style "${classes.join(' ')}" si … » : huit conditions au plus sur un même élément, et quatre sur une même propriété (davantage si une seule peut être vraie : « mode est egal a "a" », « mode est egal a "b" »…). Écrivez deux éléments, l'un dans « si … : », l'autre dans « sinon : ».`;
