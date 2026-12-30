import type { Application, NoeudVue } from '../../ri/types.js';
import { elementsDessines, type Dessinateur } from './elements-dessines.js';

type Bloc = Extract<NoeudVue, { type: 'bloc' }>;

/** La balise que le site donne aux parties d'un tableau : le CSS du projet les vise par elle. */
export type BaliseDeTableau = 'table' | 'caption' | 'thead' | 'tbody' | 'tr' | 'th' | 'td' | 'span';

/** « tableau "Les commandes" : » dans une page dessinée : les mêmes boîtes que sur le site, une par rangée et par cellule. */
function enBlocs(n: Extract<NoeudVue, { type: 'tableauDocumentation' }>): Bloc {
  const bloc = (balise: BaliseDeTableau | undefined, corps: NoeudVue[], classes: string[] = []): Bloc => ({ type: 'bloc', genre: 'bloc', options: [], classes, corps, ligne: n.ligne, ...(balise ? { balise } : { balise: 'div' }) });
  let rang = 0;
  const cellule = (balise: BaliseDeTableau, contenu: (typeof n.colonnes)[number]): Bloc =>
    bloc(balise, [{ type: 'element', id: `tableau-${n.ligne}-${++rang}`, genre: 'texte', contenu, options: [], classes: [], balise: 'span', ligne: n.ligne }]);
  // La légende est hors du cadre du tableau, comme dans un navigateur : son <table> à elle n'a pas de boîte.
  return bloc(undefined, [bloc('table', [cellule('caption', n.legende)], ['humalis-legende-de-tableau']), bloc('table', [
    bloc('thead', [bloc('tr', n.colonnes.map((c) => cellule('th', c)))]),
    bloc('tbody', n.rangees.map((r) => bloc('tr', r.map((c) => cellule('td', c))))),
  ])], ['humalis-tableau-conteneur']);
}

function remplacer<T>(v: T): T {
  if (Array.isArray(v)) {
    let change = false;
    const lus = v.map((x) => { const y = remplacer(x); if (y !== x) change = true; return y; });
    return change ? (lus as T) : v;
  }
  if (!v || typeof v !== 'object' || Object.getPrototypeOf(v) !== Object.prototype) return v;
  if ((v as { type?: unknown }).type === 'tableauDocumentation') return enBlocs(v as never) as T;
  let copie: Record<string, unknown> | undefined;
  for (const [cle, x] of Object.entries(v)) {
    const y = remplacer(x);
    if (y !== x) { copie ??= { ...v } as Record<string, unknown>; copie[cle] = y; }
  }
  return (copie as T | undefined) ?? v;
}

/**
 * Une page dessinée montre ses tableaux, ses listes, ses onglets et ses déroulants avec le CSS du projet. Un composant les dessine aussi quand toutes les pages sont dessinées ;
 * posé dans une page ordinaire, il garde ceux du système. Rien ne change pour une application qui n'en a pas.
 */
export function enBoitesDuSite(application: Application, ou: Dessinateur): Application {
  if (!application.ecrans.some((e) => e.dessin)) return application;
  const dessiner = <E extends Application['ecrans'][number]>(e: E): E => { const vue = remplacer(e.vue); return elementsDessines(vue === e.vue ? e : { ...e, vue }, ou); };
  const ecrans = application.ecrans.map((e) => (e.dessin ? dessiner(e) : e));
  const composants = application.ecrans.every((e) => e.dessin) ? application.composants.map(dessiner) : application.composants;
  if (ecrans.every((e, i) => e === application.ecrans[i]) && composants.every((c, i) => c === application.composants[i])) return application;
  return { ...application, ecrans, composants };
}
