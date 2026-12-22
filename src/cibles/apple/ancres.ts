/**
 * SwiftUI n'affiche pas un groupe vide, et ce qui y est attaché ne part jamais : un composant qui ne fait que « quand la page se
 * charge : », ou dont tout le contenu est dans un « si » faux, ne lisait jamais ses données. Une ancre invisible, toujours là,
 * porte alors ses chargements et ses minuteries (AncreHumalis, dans bibliotheque.ts).
 */
import type { Application, ComposantHumalis, NoeudVue } from '../../ri/types.js';

/** Vrai si ces éléments montrent toujours quelque chose, quoi que valent les données. Dans le doute : faux, l'ancre ne se voit pas. */
export function montreToujours(noeuds: NoeudVue[], visible: (id: string) => boolean): boolean {
  return noeuds.some((n) => {
    if (n.type === 'element' || n.type === 'widget' || n.type === 'formulaire') return visible(n.id);
    if (n.type === 'bloc') return n.plateforme === undefined && n.natif === undefined && n.genre !== 'appareil' && (n.id === undefined || visible(n.id));
    return n.type === 'fenetre' || n.type === 'graphique' || n.type === 'tableauDonnees';
  });
}

/** Les composants qui peuvent n'avoir rien à montrer alors qu'ils ont à faire. */
export function composantsAncres(application: Application): Set<string> {
  const ancre = (c: ComposantHumalis) => (c.gestionnaires.length > 0 || (c.recherchesSens?.length ?? 0) > 0) && !montreToujours(c.vue, () => !JSON.stringify(c.gestionnaires).includes('"type":"visibilite"'));
  return new Set(application.composants.filter(ancre).map((c) => c.nom));
}

/** Ces composants, et tous ceux qui les montrent : une pile qui en contient un doit dire son écart. */
export function porteursAncres(application: Application, ancres: ReadonlySet<string>): Set<string> {
  const porteurs = new Set(ancres);
  for (let avant = -1; avant !== porteurs.size; ) {
    avant = porteurs.size;
    for (const c of application.composants) if (!porteurs.has(c.nom) && cite(c.vue, porteurs)) porteurs.add(c.nom);
  }
  return porteurs;
}

/** Vrai si l'un de ces composants est montré quelque part ici. */
export function cite(noeuds: NoeudVue[], noms: ReadonlySet<string>): boolean {
  if (noms.size === 0) return false;
  let places = composantsMontres.get(noeuds);
  if (!places) {
    const vus = new Set<string>();
    const lire = (x: unknown): void => {
      if (!x || typeof x !== 'object') return;
      const o = x as { type?: unknown; nom?: unknown };
      if (o.type === 'composant' && typeof o.nom === 'string') vus.add(o.nom);
      for (const v of Array.isArray(x) ? x : Object.values(x)) lire(v);
    };
    lire(noeuds);
    composantsMontres.set(noeuds, (places = vus));
  }
  for (const nom of places) if (noms.has(nom)) return true;
  return false;
}
/** Les composants montrés dans une suite d'éléments, lus une seule fois. */
const composantsMontres = new WeakMap<NoeudVue[], Set<string>>();

/** Vrai si l'un de ces éléments, sans bloc autour, est un composant ancré : une pile paresseuse ne le ferait pas vivre hors de l'écran. */
export const contientAncre = (noeuds: NoeudVue[], ancres: ReadonlySet<string>): boolean =>
  noeuds.some((n) => (n.type === 'composant' && ancres.has(n.nom)) || (n.type === 'condition' && (contientAncre(n.alors, ancres) || contientAncre(n.sinon, ancres))) || (n.type === 'repetition' && contientAncre(n.corps, ancres)));
