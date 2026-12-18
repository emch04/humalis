/**
 * Les pages « entrées » d'une application : celles où mène, sans argument, un lien d'une navigation qui revient sur plusieurs pages
 * (un composant appelé par au moins deux pages, l'en-tête, le pied, la barre, un bloc « menu »). Sur un appareil, aller vers une
 * entrée par un lien sans argument remplace la page ouverte au lieu de l'empiler : passer d'Accueil à Problèmes puis à Santé par la
 * barre du bas ne fait pas grandir la pile, et aucune flèche de retour n'apparaît. Un lien avec des arguments (le détail d'un
 * élément) empile toujours. Le site garde son historique : rien n'y change.
 */
import { lireCible } from '../../analyse/navigation.js';
import type { Application, NoeudVue } from '../../ri/types.js';

const memoire = new WeakMap<Application, Set<string>>();

export function entreesDuMenu(application: Application): Set<string> {
  const lue = memoire.get(application);
  if (lue) return lue;
  const composants = new Map(application.composants.map((c) => [c.nom, c]));
  // Les composants que chaque page appelle, à toute profondeur.
  const appelles = (vue: unknown, trouves = new Set<string>()): Set<string> => {
    const visiter = (x: unknown): void => {
      if (Array.isArray(x)) return x.forEach(visiter);
      if (!x || typeof x !== 'object') return;
      const o = x as { type?: unknown; nom?: unknown };
      if (o.type === 'composant' && typeof o.nom === 'string' && !trouves.has(o.nom)) {
        trouves.add(o.nom);
        const c = composants.get(o.nom);
        if (c) visiter(c.vue);
      }
      Object.values(o).forEach(visiter);
    };
    visiter(vue);
    return trouves;
  };
  const pagesDe = new Map<string, number>();
  for (const e of application.ecrans) for (const nom of appelles(e.vue)) pagesDe.set(nom, (pagesDe.get(nom) ?? 0) + 1);
  const navigations: unknown[] = [...application.composants.filter((c) => (pagesDe.get(c.nom) ?? 0) >= 2).map((c) => c.vue)];
  const d = application.disposition;
  for (const x of [d?.entete, d?.pied, d?.barre]) if (x) navigations.push(x.ecran.vue);
  const entrees = new Set<string>();
  const liens = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(liens);
    if (!x || typeof x !== 'object') return;
    const n = x as NoeudVue;
    if (n.type === 'element' && n.genre === 'lien' && n.cible !== undefined && !n.arguments && n.versAncre === undefined) {
      const cible = lireCible(n.cible);
      if (cible.page && cible.ancre === undefined) entrees.add(cible.page);
    }
    Object.values(x).forEach(liens);
  };
  liens(navigations);
  // Un bloc « menu », où qu'il soit.
  const menus = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(menus);
    if (!x || typeof x !== 'object') return;
    const n = x as NoeudVue;
    if (n.type === 'bloc' && n.genre === 'menu') return liens(n.corps);
    Object.values(x).forEach(menus);
  };
  menus([application.ecrans, application.composants]);
  memoire.set(application, entrees);
  return entrees;
}

/** Vrai si ce lien mène à une entrée sans argument : la page ouverte est remplacée, pas empilée. */
export function versUneEntree(entrees: Set<string>, noeud: { cible?: string; arguments?: unknown; versAncre?: string }): boolean {
  if (noeud.cible === undefined || noeud.arguments || noeud.versAncre !== undefined) return false;
  const cible = lireCible(noeud.cible);
  return !!cible.page && cible.ancre === undefined && entrees.has(cible.page);
}
