/**
 * Dans une page dessinée, un composant écrit en Humalis est dessiné à l'endroit où il est appelé,
 * comme sur le site, où son contenu est écrit à sa place : le CSS de la page (sélecteurs composés,
 * « @media ») le vise alors comme le reste. Chaque appel reçoit sa propre copie du contenu, pour que
 * le style résolu dépende de l'endroit, et la même copie sert au CSS et au code Swift.
 */
import type { ComposantHumalis, NoeudVue } from '../../ri/types.js';

const copies = new WeakMap<object, NoeudVue[]>();

const menus = new WeakMap<object, string>();

/** Les numéros des blocs d'un composant qui sont des menus, dans l'ordre où ils sont écrits ; lus une seule fois par composant. */
const menusParComposant = new WeakMap<ComposantHumalis, ReadonlySet<number>>();

/** Passe sur chaque bloc dans l'ordre. Rend le nombre de liens vers des pages ; une boucle n'en écrit qu'un, quel que soit le nombre de ses lignes. */
function parcourirLesBlocs(noeud: unknown, compte: { numero: number }, bloc: (noeud: object, numero: number, liens: number) => void): number {
  if (!noeud || typeof noeud !== 'object') return 0;
  const o = noeud as { type?: unknown; genre?: unknown; cible?: unknown };
  if (o.type === 'element') return o.genre === 'lien' && typeof o.cible === 'string' ? 1 : 0;
  // Une fenêtre n'est pas un menu fixe : ouverte sur une autre page, elle commence en haut, comme dans un navigateur.
  if (o.type === 'fenetre') { for (const x of Object.values(noeud)) parcourirLesBlocs(x, compte, (b, numero) => bloc(b, numero, 0)); return 0; }
  const numero = o.type === 'bloc' ? ++compte.numero : 0;
  let liens = 0;
  for (const x of Array.isArray(noeud) ? noeud : Object.values(noeud)) liens += parcourirLesBlocs(x, compte, bloc);
  if (numero) bloc(noeud, numero, liens);
  return liens;
}
function nommerLesMenus(copie: NoeudVue[], composant: ComposantHumalis): void {
  let siens = menusParComposant.get(composant);
  if (!siens) {
    const lus = new Set<number>();
    parcourirLesBlocs(composant.vue, { numero: 0 }, (_, numero, liens) => { if (liens >= 2) lus.add(numero); });
    menusParComposant.set(composant, (siens = lus));
  }
  if (siens.size) parcourirLesBlocs(copie, { numero: 0 }, (noeud, numero) => { if (siens.has(numero)) menus.set(noeud, `${composant.nom}/${numero}`); });
}

/**
 * Le menu d'un composant (un bloc avec au moins deux liens vers des pages) : s'il défile, il garde sa place d'une page à l'autre, comme
 * un menu fixe. La clé est la même partout où le composant est appelé. Rien pour une liste : elle repart du haut.
 */
export const menuGarde = (bloc: NoeudVue): string | undefined => menus.get(bloc);

const dessinables = new WeakMap<ComposantHumalis, boolean>();

/**
 * Un composant sans état, sans calcul ni événement : son contenu peut être écrit à sa place. Un calcul ou une constante du
 * haut du programme est recopié dans chaque composant : celui que sa vue ne lit pas n'y change rien.
 */
export function composantDessinable(c: ComposantHumalis): boolean {
  let lu = dessinables.get(c);
  if (lu === undefined) {
    const vue = JSON.stringify(c.vue);
    // Une fenêtre, un champ ou un formulaire gardent leur vue à part : la page ne les a pas recensés.
    lu = c.etat.length === 0 && c.gestionnaires.length === 0 && !c.calculs.some((x) => new RegExp(`\\b${x.nom}\\b`).test(vue)) && !/"type":"(fenetre|formulaire)"|"genre":"champ"/.test(vue);
    dessinables.set(c, lu);
  }
  return lu;
}

/** Le contenu du composant pour cet appel : toujours la même copie pour le même appel. */
export function contenuDeLAppel(appel: Extract<NoeudVue, { type: 'composant' }>, composant: ComposantHumalis): NoeudVue[] {
  let lu = copies.get(appel);
  if (!lu) {
    lu = structuredClone(composant.vue);
    copies.set(appel, lu);
    nommerLesMenus(lu, composant);
  }
  return lu;
}
