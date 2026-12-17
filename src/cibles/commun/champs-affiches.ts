/**
 * Un formulaire ne vérifie que les champs qu'on voit : un champ écrit dans un « si » dont la condition est fausse, ou dans un
 * bloc que « cacher » a retiré, vaut vide et ne bloque pas l'envoi. S'il réapparaît, il est de nouveau vérifié.
 */
import { estCombine, type NoeudVue, type Test, type Valeur } from '../../ri/types.js';

export interface Affichage {
  /** Ce qui doit être vrai pour que le champ soit à l'écran ; absent : aucune condition. */
  test?: Test;
  /** Le champ et les blocs qui le tiennent : chacun peut être montré ou caché. */
  blocs: string[];
}

const et = (a: Test | undefined, b: Test): Test => (a ? { operateur: 'et', gauche: a, droite: b } : b);
const contraire = (t: Test): Test => (estCombine(t) ? { gauche: { type: 'test', test: t }, operateur: 'faux' } : { ...t, negation: !t.negation });

/** Les noms qu'une condition lit : une variable de boucle ou de bloc n'existe pas dans l'événement du formulaire. */
function lit(x: unknown, noms: Set<string>): boolean {
  if (Array.isArray(x)) return x.some((v) => lit(v, noms));
  if (!x || typeof x !== 'object') return false;
  const o = x as Valeur & { nom?: unknown; variable?: unknown };
  if ((o.type === 'variable' && typeof o.nom === 'string' && noms.has(o.nom)) || (typeof o.variable === 'string' && noms.has(o.variable.split('.')[0]!))) return true;
  return Object.values(o).some((v) => lit(v, noms));
}

/** Pour chaque champ d'un formulaire : quand il est affiché. Le formulaire lui-même est à l'écran, puisqu'on l'envoie. */
export function champsAffiches(vue: NoeudVue[]): Map<string, Affichage> {
  const trouves = new Map<string, Affichage>();
  const parcourir = (noeuds: NoeudVue[], dans: Affichage | undefined, locales: Set<string>): void => {
    const ici = new Set(locales);
    for (const n of noeuds) {
      if (n.type === 'locale') ici.add(n.nom);
      else if (n.type === 'formulaire') parcourir(n.corps, { blocs: [] }, new Set());
      else if (n.type === 'element') {
        if (dans && n.genre === 'champ') trouves.set(n.id, { ...dans, blocs: [...dans.blocs, n.id] });
      } else if (n.type === 'condition') {
        // Une condition qu'on ne sait pas relire ici laisse le champ vérifié, comme s'il était affiché.
        const connue = dans && !lit(n.test, ici);
        parcourir(n.alors, connue ? { ...dans, test: et(dans.test, n.test) } : dans, ici);
        parcourir(n.sinon, connue ? { ...dans, test: et(dans.test, contraire(n.test)) } : dans, ici);
      } else if (n.type === 'repetition') parcourir(n.corps, dans, new Set([...ici, n.variable, ...(n.rang ? [n.rang] : [])]));
      else if (n.type === 'fenetre') parcourir(n.corps, dans, ici);
      else if (n.type === 'bloc') parcourir(n.corps, dans && n.id !== undefined ? { ...dans, blocs: [...dans.blocs, n.id] } : dans, ici);
    }
  };
  parcourir(vue, undefined, new Set());
  return trouves;
}
