import { actionsQuiLevent, sousActions } from './actions.js';
import type { Action, Application, NoeudVue, Test, Valeur } from './types.js';

/**
 * Un « calcul » écrit dans un « si », une boucle ou un bloc vit dans l'affichage de ce bloc. Ce qui le lit ailleurs ne le
 * voit pas : la fonction d'un événement du même bloc, la valeur de départ d'un champ, posée avec la page.
 *
 * - Un événement lit l'expression du calcul à l'endroit où il s'en sert : jamais avant le « si » qui le protège, jamais
 *   figée dans ce qui s'exécute plus tard. C'est ce que fait un calcul de la page.
 * - Une valeur de départ reçoit l'expression du calcul à la place de son nom, gardée par les conditions du bloc.
 *
 * Les cibles n'ont rien à en savoir : ce sont des actions et des valeurs ordinaires.
 */
export type CalculDeBloc = Extract<NoeudVue, { type: 'locale' }>;

/** Ce qu'une partie de programme lit : des variables (« {fiche.nom} » compris) et des champs. */
interface Lectures { noms: Set<string>; champs: Set<string> }

function lire(x: unknown, dans: Lectures = { noms: new Set(), champs: new Set() }): Lectures {
  if (Array.isArray(x)) for (const v of x) lire(v, dans);
  else if (x && typeof x === 'object') {
    const o = x as Record<string, unknown>;
    if (o.type === 'variable' && typeof o.nom === 'string') dans.noms.add(o.nom);
    if (o.type === 'champ' && typeof o.id === 'string') dans.champs.add(o.id);
    // « {fiche.nom} » : le nom est écrit tel quel.
    if (typeof o.variable === 'string') dans.noms.add(o.variable.split('.')[0]!);
    if (typeof o.liste === 'string') dans.noms.add(o.liste);
    for (const v of Object.values(o)) if (v && typeof v === 'object') lire(v, dans);
  }
  return dans;
}

/** Les calculs de bloc visibles qui servent à `lectures`, et ceux qu'ils lisent eux-mêmes, dans l'ordre où ils sont écrits. */
function utiles(visibles: CalculDeBloc[], lectures: Lectures): CalculDeBloc[] {
  const voulus = new Set(lectures.noms);
  const gardes: CalculDeBloc[] = [];
  for (const c of [...visibles].reverse()) {
    if (!voulus.has(c.nom)) continue;
    for (const nom of lire(c.valeur).noms) voulus.add(nom);
    gardes.unshift(c);
  }
  return gardes;
}

/** Les noms qu'un événement déclare lui-même (« variable avant = … », la ligne d'une boucle) : ils cachent ceux du bloc. */
function declares(actions: Action[], dans = new Set<string>()): Set<string> {
  for (const a of actions) {
    if (a.type === 'locale') dans.add(a.nom);
    if (a.type === 'repetition') for (const [cle, v] of Object.entries(a)) if (['variable', 'nom', 'index'].includes(cle) && typeof v === 'string') dans.add(v);
    // « … et recevoir chaque evenement : » nomme ce qui arrive.
    if (a.type === 'requete' && a.recu) dans.add(a.recu.nom);
    for (const bloc of sousActions(a)) declares(bloc, dans);
  }
  return dans;
}

/** Les actions d'un événement, où chaque calcul de bloc se lit là où il sert. */
export function avecCalculsDeBloc(actions: Action[], calculs: CalculDeBloc[]): Action[] {
  if (calculs.length === 0) return actions;
  const caches = declares(actions);
  const visibles = calculs.filter((c) => !caches.has(c.nom));
  if (utiles(visibles, lire(actions)).length === 0) return actions;
  return deplier(actions, visibles);
}

/** La valeur où chaque calcul de bloc est remplacé par son expression (« f.nom », « {f.nom} » compris). */
function deplier<T>(x: T, visibles: CalculDeBloc[]): T {
  const valeurs = new Map<string, Valeur>();
  for (const c of visibles) valeurs.set(c.nom, passer(c.valeur) as Valeur);
  function passer(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(passer);
    if (!v || typeof v !== 'object') return v;
    const o = v as Record<string, unknown>;
    if (o.type === 'variable' && typeof o.nom === 'string' && valeurs.has(o.nom)) return valeurs.get(o.nom);
    const copie = Object.fromEntries(Object.entries(o).map(([nom, w]) => [nom, passer(w)]));
    // « {f.nom} » : la partie garde ce qui est écrit, et reçoit l'expression à lire.
    if (o.type === undefined && typeof o.variable === 'string' && o.expression === undefined) {
      const [tete, ...champs] = o.variable.split('.');
      const valeur = valeurs.get(tete!);
      if (valeur) copie.expression = champs.reduce<Valeur>((objet, champ) => ({ type: 'champDonnee', objet, champ }), valeur);
    }
    return copie;
  }
  return passer(x) as T;
}

/** Un test lu par la page elle-même (« a chaque image tant que … »), sans les calculs du bloc. */
export function testSansCalculsDeBloc(test: Test, visibles: CalculDeBloc[]): Test {
  return utiles(visibles, lire(test)).length === 0 ? test : deplier(test, visibles);
}

/** « champ "Nom" avec valeur f.nom » : la valeur de départ se lit avec la page ; hors des conditions du bloc, rien. */
export function departSansCalculsDeBloc(valeur: Valeur, visibles: CalculDeBloc[], conditions: { test: Test; vrai: boolean }[]): Valeur {
  if (utiles(visibles, lire(valeur)).length === 0) return valeur;
  return [...conditions].reverse().reduce<Valeur>((v, c) => {
    const test = deplier(c.test, visibles);
    return c.vrai ? { type: 'choix', test, alors: v, sinon: { type: 'rien' } } : { type: 'choix', test, alors: { type: 'rien' }, sinon: v };
  }, deplier(valeur, visibles));
}

/**
 * Un calcul que l'affichage du bloc ne lit pas (seul un événement s'en sert) n'y est pas évalué : « element 1 de lignes »
 * d'une liste vide arrêterait l'affichage pour rien. Au moindre doute (le nom figure quelque part), il reste.
 */
export function sansCalculsMuets<T extends { type: string }>(noeuds: T[]): T[] {
  const mots = new Set<string>();
  const relever = (x: unknown): void => {
    if (typeof x === 'string') for (const mot of x.split(/[^\p{L}\p{N}_]+/u)) mots.add(mot);
    else if (Array.isArray(x)) x.forEach(relever);
    else if (x && typeof x === 'object') Object.values(x).forEach(relever);
  };
  // De bas en haut : un calcul que seul un calcul retiré lisait part aussi.
  return noeuds.reduceRight<T[]>((gardes, noeud) => {
    if (noeud.type === 'locale' && !mots.has((noeud as unknown as { nom: string }).nom)) return gardes;
    relever(noeud);
    gardes.unshift(noeud);
    return gardes;
  }, []);
}

/** Vrai pour un calcul qui peut s'arrêter en chemin : une position hors de la liste, une division par zéro, une fonction. */
export const calculFragile = (valeur: Valeur): boolean => actionsQuiLevent([{ type: 'locale', nom: '', typeValeur: { genre: 'inconnu' }, valeur }], () => true);

/** Les suites de nœuds qu'un nœud n'affiche pas toujours, ou affiche dans un autre cadre. */
const BRANCHES = new Set(['alors', 'sinon', 'corps', 'vue']);

/** Vrai si `nom` est lu quoi qu'il arrive : ni dans une branche d'un « si », ni dans une boucle ou une fenêtre. */
function luSansCondition(nom: string, noeuds: readonly unknown[]): boolean {
  const lu = (x: unknown): boolean => {
    if (Array.isArray(x)) return x.some(lu);
    if (!x || typeof x !== 'object') return false;
    const o = x as Record<string, unknown>;
    if ((o.type === 'variable' && o.nom === nom) || (typeof o.variable === 'string' && o.variable.split('.')[0] === nom)) return true;
    return Object.entries(o).some(([cle, v]) => {
      if (cle === 'gestionnaires' || cle === 'alors' || cle === 'sinon') return false;
      if (cle === 'corps') return o.type !== 'repetition' && o.type !== 'fenetre' && Array.isArray(v) && luSansCondition(nom, v);
      return lu(v);
    });
  };
  return noeuds.some((n, i) => {
    const calcul = n as CalculDeBloc | null;
    return calcul?.type === 'locale' ? lire(calcul.valeur).noms.has(nom) && luSansCondition(calcul.nom, noeuds.slice(i + 1)) : lu(n);
  });
}

/**
 * L'affichage d'une cible qui évalue les calculs d'un bloc en l'ouvrant. Un calcul qui peut échouer et qui n'est lu que sous
 * condition descend au début de la branche qui le lit, derrière le « si » qui le protège : il s'y fait une fois. Les autres
 * restent où ils sont écrits. Le moteur du web n'en a pas besoin : il ne calcule que ce qui est lu.
 */
export function sansCalculsFragiles(application: Application): Application {
  const { ecrans, composants, disposition } = application;
  if (!JSON.stringify([ecrans, composants, disposition]).includes('"fragile":true')) return application;
  const descendre = (x: unknown, attente: CalculDeBloc[]): unknown => {
    if (Array.isArray(x)) return x.map((v) => descendre(v, attente));
    if (!x || typeof x !== 'object') return x;
    return Object.fromEntries(Object.entries(x).map(([cle, v]) => {
      if (cle === 'gestionnaires') return [cle, v];
      if (BRANCHES.has(cle) && Array.isArray(v)) return [cle, passer([...utiles(attente, lire(v)), ...(v as { type: string }[])])];
      // Une valeur au choix, un nom de fichier… : l'expression se lit sur place.
      return [cle, /"(?:corps|alors|vue)":\[/.test(JSON.stringify(v) ?? '') ? descendre(v, attente) : attente.length ? deplier(v, attente) : v];
    }));
  };
  const passer = (noeuds: { type: string }[]): unknown[] => {
    const attente: CalculDeBloc[] = [];
    return noeuds.flatMap((n, i) => {
      if (n.type !== 'locale') return [descendre(n, attente)];
      const calcul = n as CalculDeBloc;
      const suit = calcul.fragile || utiles(attente, lire(calcul.valeur)).length > 0;
      if (!suit || luSansCondition(calcul.nom, noeuds.slice(i + 1))) return [calcul];
      attente.push(calcul);
      return [];
    });
  };
  return { ...application, ...(descendre({ ecrans, composants, disposition }, []) as Pick<Application, 'ecrans' | 'composants' | 'disposition'>) };
}
