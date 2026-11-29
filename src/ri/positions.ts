import type { Action, FonctionRI, Valeur } from './types.js';

/**
 * Les positions qu'on sait justes dans une fonction : « element i de l » (et « changer element i de l par v »)
 * quand i vient de « pour chaque i de 1 a … » et que la fin de la boucle est la taille de l.
 *
 * Exemple : dans
 *
 *     variable n = nombre de u
 *     variable v = liste de n fois 0
 *     pour chaque i de 1 a n :
 *         changer element i de v par element i de u
 *
 * i est un entier de 1 à n, n est la taille de u et celle de v, et ni u, ni v, ni n, ni i ne changent ensuite :
 * les cibles JavaScript écrivent alors `u[i - 1]` au lieu de `elementHumalis(i, u)`, sans rien vérifier
 * (comme Rust avec ses itérateurs). Partout ailleurs, la position reste vérifiée, avec l'erreur qui dit pourquoi.
 *
 * Le doute écarte toujours la lecture directe : une variable déclarée deux fois, changée (« changer x par »,
 * « ajouter », « retirer »), recopiée telle quelle dans une autre (« variable b = a » : elles pourraient être la
 * même liste), ou une action inconnue dans la fonction.
 */

/** Les lectures et écritures par position reconnues sûres (l'objet de la valeur « element », ou l'action « affectation »). */
const SURES = new WeakSet<object>();

/** Vrai si cette position (« element … » ou « changer element … ») est dans la liste, sans vérification. */
export const positionSure = (noeud: object): boolean => SURES.has(noeud);

/** Les actions dont on connaît l'effet sur les variables ; une autre dans la fonction, et rien n'est marqué. */
const CONNUES = new Set<Action['type']>(['locale', 'affectation', 'ajout', 'retrait', 'si', 'tantQue', 'repeter', 'repetition', 'rendre', 'arreter', 'passer', 'selon']);

/** Marque les positions sûres d'une fonction (à appeler avant d'écrire son corps ; sans effet sur les autres cibles). */
export function marquerPositionsSures(f: FonctionRI): void {
  const declarations = new Map<string, { fois: number; valeur?: Valeur }>();
  const declarer = (nom: string, valeur?: Valeur) => {
    const d = declarations.get(nom);
    declarations.set(nom, { fois: (d?.fois ?? 0) + 1, valeur });
  };
  for (const p of f.parametres) declarer(p.nom);
  const changees = new Set<string>();
  const variablesDeBoucle = new Set<string>();
  let inconnue = false;

  const relever = (actions: Action[]): void => {
    for (const a of actions) {
      if (!CONNUES.has(a.type)) inconnue = true;
      if (a.type === 'locale') declarer(a.nom, a.valeur);
      // Changer une position ne change ni la taille ni la liste tenue par la variable ; le reste, si.
      if (a.type === 'affectation' && (a.position === undefined || a.champs !== undefined)) changees.add(a.nom);
      if (a.type === 'ajout' || a.type === 'retrait') changees.add(a.liste);
      if (a.type === 'repetition') variablesDeBoucle.add(a.variable);
      // « variable b = a » : b et a peuvent être la même liste ; aucune des deux n'est sûre.
      // (« changer element i de v par w » range w dans v : la taille de v ne change pas.)
      if ((a.type === 'locale' || (a.type === 'affectation' && a.position === undefined)) && a.valeur.type === 'variable') {
        changees.add(a.nom);
        changees.add(a.valeur.nom);
      }
      if (a.type === 'repetition' || a.type === 'si' || a.type === 'tantQue' || a.type === 'repeter' || a.type === 'selon') {
        relever(a.type === 'si' ? [...a.alors, ...a.sinon] : a.type === 'selon' ? [...a.cas.flatMap((c) => c.corps), ...a.sinon] : a.corps);
      }
    }
  };
  relever(f.corps);
  if (inconnue) return;

  /** Une variable qui garde la même valeur du début à la fin : déclarée une fois, jamais changée, pas une variable de boucle. */
  const stable = (nom: string) => declarations.get(nom)?.fois === 1 && !changees.has(nom) && !variablesDeBoucle.has(nom);

  /** Des noms pour des valeurs égales : « taille:u » (la taille de u), « nombre:n » (la valeur de n). */
  const egauxA = (v: Valeur, profondeur = 0): Set<string> => {
    const noms = new Set<string>();
    if (profondeur > 8) return noms;
    if (v.type === 'compte' && v.liste.type === 'variable' && stable(v.liste.nom)) {
      for (const n of tailleDe(v.liste.nom, profondeur + 1)) noms.add(n);
    }
    if (v.type === 'variable' && stable(v.nom)) {
      noms.add(`nombre:${v.nom}`);
      const valeur = declarations.get(v.nom)?.valeur;
      if (valeur?.type === 'compte') for (const n of egauxA(valeur, profondeur + 1)) noms.add(n);
    }
    return noms;
  };
  /** Les noms de la taille d'une liste stable ; « liste de n fois … » a la taille n (sinon elle ne se crée pas). */
  const tailleDe = (liste: string, profondeur: number): Set<string> => {
    const noms = new Set([`taille:${liste}`]);
    const valeur = declarations.get(liste)?.valeur;
    if (valeur?.type === 'listeRepetee') for (const n of egauxA(valeur.nombre, profondeur + 1)) noms.add(n);
    return noms;
  };

  /** Les boucles ouvertes autour d'un endroit : leur variable et les noms de leur fin. */
  type Boucle = { variable: string; fin: Set<string> };
  const sure = (position: Valeur, liste: string, boucles: Boucle[]): boolean => {
    if (position.type !== 'variable' || !stable(liste)) return false;
    // La boucle la plus proche qui porte ce nom : une boucle intérieure du même nom cache celle du dehors.
    let boucle: Boucle | undefined;
    for (const b of boucles) if (b.variable === position.nom) boucle = b;
    if (!boucle) return false;
    const taille = tailleDe(liste, 0);
    return [...boucle.fin].some((n) => taille.has(n));
  };

  /** Parcourt tout (actions, valeurs, conditions), en suivant les boucles ouvertes. */
  const parcourir = (noeud: unknown, boucles: Boucle[]): void => {
    if (Array.isArray(noeud)) {
      for (const n of noeud) parcourir(n, boucles);
      return;
    }
    if (noeud === null || typeof noeud !== 'object') return;
    const o = noeud as Record<string, unknown>;
    if (o.type === 'repetition' && Array.isArray(o.corps)) {
      const a = o as unknown as Extract<Action, { type: 'repetition' }>;
      parcourir(a.liste, boucles);
      const l = a.liste;
      // Une vraie boucle d'entiers de « debut » (un entier, 1 ou plus) à « fin », dont la variable ne change jamais.
      const juste = l.type === 'intervalle' && l.debut.type === 'nombre' && Number.isInteger(l.debut.valeur) && l.debut.valeur >= 1
        && !changees.has(a.variable) && !declarations.has(a.variable);
      parcourir(a.corps, juste ? [...boucles, { variable: a.variable, fin: egauxA(l.fin) }] : [...boucles, { variable: a.variable, fin: new Set() }]);
      return;
    }
    if (o.type === 'element' && 'position' in o && 'liste' in o) {
      const v = o as unknown as Extract<Valeur, { type: 'element' }>;
      if (v.liste.type === 'variable' && sure(v.position, v.liste.nom, boucles)) SURES.add(o);
    }
    if (o.type === 'affectation' && o.position !== undefined && o.champs === undefined) {
      const a = o as unknown as Extract<Action, { type: 'affectation' }>;
      if (sure(a.position!, a.nom, boucles)) SURES.add(o);
    }
    for (const valeur of Object.values(o)) if (valeur !== null && typeof valeur === 'object') parcourir(valeur, boucles);
  };
  parcourir(f.corps, []);
}
