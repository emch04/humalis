import type { Action, Valeur } from './types.js';

/**
 * Les suites d'actions contenues dans une action (les deux branches d'un
 * « si », le corps d'une boucle, les cas d'un « selon ») : pour parcourir
 * des actions sans oublier une sorte de bloc.
 */
export function sousActions(action: Action): Action[][] {
  switch (action.type) {
    case 'requete':
      return action.suite ? [action.suite] : [];
    case 'optimiste':
      return [action.corps];
    case 'essayer':
      return [action.corps, action.siErreur];
    case 'si':
      return [action.alors, action.sinon];
    case 'repetition':
    case 'tantQue':
    case 'repeter':
      return [action.corps];
    case 'selon':
      return [...action.cas.map((c) => c.corps), action.sinon];
    case 'minuterie':
      return [action.corps];
    case 'confirmation':
    case 'verificationIdentite':
      return [action.alors, action.sinon];
    case 'message':
      return action.action ? [action.action.actions] : [];
    default:
      return [];
  }
}

/**
 * Les listes qu'une fonction peut changer sur place, sans les recopier : ses paramètres et ses variables locales
 * qu'elle remplit (« ajouter … à l ») ou change par position (« changer element … de l par … »). Une variable de la
 * page n'en fait jamais partie : la page doit voir une nouvelle liste pour se redessiner.
 */
export function listesChangeesSurPlace(parametres: string[], corps: Action[]): Set<string> {
  const proprietaires = new Set(parametres);
  const changees = new Set<string>();
  const parcourir = (actions: Action[]) => {
    for (const a of actions) {
      if (a.type === 'locale') proprietaires.add(a.nom);
      if (a.type === 'ajout') changees.add(a.liste);
      if (a.type === 'affectation' && (a.position || a.cle)) changees.add(a.nom);
      for (const liste of sousActions(a)) parcourir(liste);
    }
  };
  parcourir(corps);
  return new Set([...changees].filter((nom) => proprietaires.has(nom)));
}

/** Une valeur toute neuve, que personne d'autre ne tient : une liste écrite, « liste de n fois … », « trier … », « … dont … ». */
export function estListeNeuve(valeur: Valeur): boolean {
  if (valeur.type === 'generaliste') return ['decouper', 'cles', 'lireJson', 'dictionnaireVide'].includes(valeur.operation);
  return ['liste', 'listeRepetee', 'intervalle', 'tri', 'filtre', 'premiers', 'groupement', 'champs'].includes(valeur.type);
}
