import { sousActions } from './actions.js';
import type { Action, NoeudVue, Test, Valeur } from './types.js';

/**
 * Un « calcul » écrit dans un « si », une boucle ou un bloc vit dans l'affichage de ce bloc. Ce qui le lit ailleurs ne le
 * voit pas : la fonction d'un événement du même bloc, la valeur de départ d'un champ, posée avec la page.
 *
 * - Un événement refait en tête les calculs de bloc qu'il lit, et les refait encore après avoir changé ce qu'ils lisent :
 *   il voit la même valeur qu'avec un calcul de la page.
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
    // « {fiche.nom} », « envoyer fichier photo » : le nom est écrit tel quel.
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

/** Ce qu'une action change elle-même (pas ses blocs) : des variables et des champs, par leur nom. */
function change(a: Action): Lectures {
  const o = a as Record<string, unknown>;
  const noms = new Set<string>();
  const champs = new Set<string>();
  if (a.type === 'affectation' || a.type === 'xml') noms.add(a.nom);
  else if (a.type === 'ajout' || a.type === 'retrait') noms.add(a.liste);
  else if (a.type === 'viderChamp' || a.type === 'remplirChamp') champs.add(a.id);
  else if (a.type !== 'repetition' && a.type !== 'locale') for (const cle of ['resultat', 'variable', 'suivi']) if (typeof o[cle] === 'string') noms.add(o[cle] as string);
  return { noms, champs };
}

const seCroisent = (a: Lectures, b: Lectures): boolean => [...a.noms].some((n) => b.noms.has(n)) || [...a.champs].some((c) => b.champs.has(c));

/**
 * Les actions d'un événement, avec les calculs de bloc qu'elles lisent. `calculsDeLaPage` : ceux de la page, qu'un calcul
 * de bloc peut lire à son tour (il change alors avec ce qu'ils lisent).
 */
export function avecCalculsDeBloc(actions: Action[], visibles: CalculDeBloc[], calculsDeLaPage: ReadonlyMap<string, Valeur>): Action[] {
  if (visibles.length === 0) return actions;
  const lus = utiles(visibles, lire(actions));
  if (lus.length === 0) return actions;

  // Tout ce dont chaque calcul dépend, à travers les calculs de la page et ceux du bloc.
  const sources = new Map<CalculDeBloc, Lectures>();
  for (const c of lus) {
    const tout = lire(c.valeur);
    for (const nom of tout.noms) {
      const valeur = calculsDeLaPage.get(nom) ?? visibles.find((v) => v.nom === nom && v !== c)?.valeur;
      if (valeur) lire(valeur, tout);
    }
    sources.set(c, tout);
  }

  /** `apres` : ce qui est encore lu une fois ces actions finies. */
  const refaire = (liste: Action[], apres: Lectures): Action[] => {
    const sortie: Action[] = [];
    let ensuite: Lectures = { noms: new Set(apres.noms), champs: new Set(apres.champs) };
    for (const a of [...liste].reverse()) {
      const boucle = a.type === 'repetition' || a.type === 'tantQue' || a.type === 'repeter' || a.type === 'minuterie';
      // Un tour de boucle est suivi du suivant, qui relit tout.
      const dedans = boucle ? lire(a, { noms: new Set(ensuite.noms), champs: new Set(ensuite.champs) }) : ensuite;
      const blocs = new Map(sousActions(a).map((bloc) => [bloc, refaire(bloc, dedans)] as const));
      const changees = change(a);
      const aRefaire = utiles(visibles, ensuite).filter((c) => seCroisent(sources.get(c) ?? lire(c.valeur), changees));
      sortie.unshift(blocs.size > 0 ? remplacer(a, blocs) : a, ...aRefaire.map((c): Action => ({ type: 'affectation', nom: c.nom, valeur: c.valeur })));
      ensuite = lire(a, ensuite);
    }
    return sortie;
  };
  return [...lus.map((c): Action => ({ type: 'locale', nom: c.nom, typeValeur: c.typeValeur, valeur: c.valeur, ligne: c.ligne })), ...refaire(actions, { noms: new Set(), champs: new Set() })];
}

/** L'action, avec d'autres blocs à la place des siens. */
function remplacer(a: Action, blocs: Map<Action[], Action[]>): Action {
  const passer = (x: unknown): unknown => {
    if (Array.isArray(x)) return blocs.get(x as Action[]) ?? x.map(passer);
    if (!x || typeof x !== 'object') return x;
    return Object.fromEntries(Object.entries(x).map(([nom, v]) => [nom, passer(v)]));
  };
  return passer(a) as Action;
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
