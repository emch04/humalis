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

/**
 * La condition, où chaque variable de bloc (« variable c = compte.profil ») est remplacée par sa valeur : l'événement du
 * formulaire ne la connaît pas. undefined : elle est lue au milieu d'un texte, où elle ne se remplace pas.
 */
function sansVariablesDeBloc(test: Test, blocs: Map<string, Valeur>): Test | undefined {
  let sure = true;
  const remplacer = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(remplacer);
    if (!x || typeof x !== 'object') return x;
    const o = x as { type?: unknown; nom?: unknown; variable?: unknown };
    if (o.type === 'variable' && typeof o.nom === 'string' && blocs.has(o.nom)) return blocs.get(o.nom);
    if (typeof o.variable === 'string' && blocs.has(o.variable.split('.')[0]!)) sure = false;
    return Object.fromEntries(Object.entries(o).map(([nom, v]) => [nom, remplacer(v)]));
  };
  const remplace = blocs.size === 0 ? test : (remplacer(test) as Test);
  return sure ? remplace : undefined;
}

/** Vrai si un champ est écrit dans ces éléments : dans une boucle, il a une valeur par ligne, et chaque ligne une identité. */
export function contientUnChamp(noeuds: unknown): boolean {
  if (Array.isArray(noeuds)) return noeuds.some(contientUnChamp);
  if (!noeuds || typeof noeuds !== 'object') return false;
  const n = noeuds as { type?: string; genre?: string };
  return (n.type === 'element' && n.genre === 'champ') || Object.values(n).some(contientUnChamp);
}

/** Pour chaque champ d'un formulaire : quand il est affiché. Le formulaire lui-même est à l'écran, puisqu'on l'envoie. */
export function champsAffiches(vue: NoeudVue[]): Map<string, Affichage> {
  const trouves = new Map<string, Affichage>();
  const autour = new Set<string>();
  const parcourir = (noeuds: NoeudVue[], dans: Affichage | undefined, boucles: Set<string>, avant: Map<string, Valeur>): void => {
    const ici = boucles;
    const blocs = new Map(avant);
    for (const n of noeuds) {
      if (n.type === 'locale') {
        const sure = sansVariablesDeBloc({ gauche: n.valeur, operateur: 'vrai' }, blocs);
        // Une valeur qu'on ne sait pas relire plus tard : ce qui la lit laisse le champ vérifié.
        if (sure && 'gauche' in sure && !estCombine(sure) && !lit(sure, ici)) blocs.set(n.nom, sure.gauche);
        else {
          blocs.delete(n.nom);
          ici.add(n.nom);
        }
      }
      // Les variables des boucles autour du formulaire arrivent avec son envoi ; celles de dedans, non.
      else if (n.type === 'formulaire') parcourir(n.corps, { blocs: [] }, new Set([...ici].filter((nom) => !autour.has(nom))), blocs);
      else if (n.type === 'element') {
        if (dans && n.genre === 'champ') trouves.set(n.id, { ...dans, blocs: [...dans.blocs, n.id] });
      } else if (n.type === 'condition') {
        // Une condition qu'on ne sait pas relire ici laisse le champ vérifié, comme s'il était affiché.
        const test = dans && !lit(n.test, ici) ? sansVariablesDeBloc(n.test, blocs) : undefined;
        parcourir(n.alors, dans && test ? { ...dans, test: et(dans.test, test) } : dans, new Set(ici), blocs);
        parcourir(n.sinon, dans && test ? { ...dans, test: et(dans.test, contraire(test)) } : dans, new Set(ici), blocs);
      } else if (n.type === 'repetition') {
        const noms = [n.variable, ...(n.rang ? [n.rang] : [])];
        if (!dans) for (const nom of noms) autour.add(nom);
        parcourir(n.corps, dans, new Set([...ici, ...noms]), blocs);
      }
      else if (n.type === 'fenetre') parcourir(n.corps, dans, new Set(ici), blocs);
      else if (n.type === 'bloc') parcourir(n.corps, dans && n.id !== undefined ? { ...dans, blocs: [...dans.blocs, n.id] } : dans, new Set(ici), blocs);
    }
  };
  parcourir(vue, undefined, new Set(), new Map());
  return trouves;
}
