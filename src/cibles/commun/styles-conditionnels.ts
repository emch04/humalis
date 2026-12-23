/**
 * « avec style "allume" si nuit » : une classe CSS qui suit une condition. Le navigateur l'applique telle quelle
 * (web, site statique, moteur, bureau). Les applications Apple et Android calculent le style de chaque cas et
 * choisissent selon la condition ; Windows repose le style de l'élément quand elle change.
 */
import { estCombine, type Test, type Valeur } from '../../ri/types.js';

export interface ClassesSi { classes: string[]; si: Test }

/** « mode est egal a "a" » et « mode est egal a "b" » : jamais vraies ensemble. */
export function seExcluent(x1: Test, x2: Test): boolean {
  // La condition qu'un composant reçoit de son appel (css-exact.ts) : celle que la page a écrite.
  const ecrite = (t: Test): Test => ((t as { type?: unknown }).type === 'duParent' ? (t as unknown as { si: Test }).si : t);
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

/** Vrai quand ces conditions donnent plus de seize styles pour un seul élément, sans compter les cas impossibles. */
export function tropDeStyles(si: Test[]): boolean {
  let reste = 16;
  const compter = (i: number, vraies: Test[]): void => {
    if (reste < 0) return;
    if (i === si.length) { reste--; return; }
    if (!vraies.some((v) => seExcluent(v, si[i]!))) compter(i + 1, [...vraies, si[i]!]);
    compter(i + 1, vraies);
  };
  compter(0, []);
  return reste < 0;
}

/** Trop de conditions libres : plus de seize styles, pour un seul élément. */
export const refusStyleConditionnel = (classes: string[]) =>
  `« avec style "${classes.join(' ')}" si … » : quatre conditions au plus sur un même élément (davantage si une seule peut être vraie : « mode est egal a "a" », « mode est egal a "b" »…). Écrivez deux éléments, l'un dans « si … : », l'autre dans « sinon : ».`;
