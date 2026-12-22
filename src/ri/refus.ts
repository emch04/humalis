import type { Action, Application } from './types.js';

/**
 * Un « refuser » que rien ne rattrape, dans un événement : son message s'affiche et l'événement s'arrête, comme après un
 * envoi refusé par le serveur. L'événement entier devient alors un « essayer » écrit par Humalis (`implicite`) : les
 * envois y gardent leur propre message, et seul un refus y entre dans « si erreur ».
 */

/** Les fonctions dont un « refuser » peut sortir, directement ou par une fonction qu'elles appellent. */
function fonctionsQuiRefusent(application: Application): Set<string> {
  const refusent = new Set<string>();
  for (let taille = -1; taille !== refusent.size;) {
    taille = refusent.size;
    for (const f of application.fonctions) if (peutRefuser(f.corps, refusent)) refusent.add(f.nom);
  }
  return refusent;
}

/** Vrai si un « refuser » peut sortir de ces actions. Ce qui s'exécute plus tard (une minuterie, le bouton d'un message) est vu à part. */
function peutRefuser(objet: unknown, fonctions: ReadonlySet<string>): boolean {
  if (Array.isArray(objet)) return objet.some((o) => peutRefuser(o, fonctions));
  if (!objet || typeof objet !== 'object') return false;
  const o = objet as Record<string, unknown>;
  switch (o.type) {
    case 'refus':
      return true;
    case 'essayer':
      return o.implicite ? false : peutRefuser(o.siErreur, fonctions);
    case 'minuterie':
      return peutRefuser(o.millisecondes, fonctions);
    case 'message':
      return peutRefuser(o.texte, fonctions);
    // Une tâche a son propre fil : son erreur est dite par « attendre ».
    case 'lancementTache':
      return peutRefuser(o.arguments, fonctions);
    // Un outil d'agent rend son refus au modèle.
    case 'parlerAgent':
      return peutRefuser(o.message, fonctions);
    case 'appel':
      if (o.valeur === true || fonctions.has(String(o.nom))) return true;
      break;
    case 'fonctionNommee':
      if (fonctions.has(String(o.nom))) return true;
      break;
  }
  return Object.values(o).some((v) => peutRefuser(v, fonctions));
}

/** Les mêmes actions, dont un refus s'affiche. Les valeurs posées en tête (« point », « ecart ») restent devant. */
function dire(actions: Action[], fonctions: ReadonlySet<string>, muet: boolean): Action[] {
  if (!peutRefuser(actions, fonctions)) return actions;
  const debut = actions.findIndex((a) => a.type !== 'locale' || peutRefuser(a, fonctions));
  const corps = actions.slice(debut);
  const siErreur: Action[] = muet ? [] : [{ type: 'message', genre: 'erreur', texte: { type: 'variable', nom: 'raison' } }];
  return [...actions.slice(0, debut), { type: 'essayer', implicite: true, corps, siErreur, ...(corps[0]?.ligne !== undefined ? { ligne: corps[0].ligne } : {}) }];
}

/** L'application dont chaque événement dit ses refus. Sans « refuser », c'est la même. */
export function avecRefusDits(application: Application): Application {
  const fonctions = fonctionsQuiRefusent(application);
  const changer = (objet: unknown): unknown => {
    if (Array.isArray(objet)) {
      const neuf = objet.map(changer);
      return neuf.some((v, i) => v !== objet[i]) ? neuf : objet;
    }
    if (!objet || typeof objet !== 'object' || Object.getPrototypeOf(objet) !== Object.prototype) return objet;
    const o = objet as Record<string, unknown>;
    let neuf = o;
    for (const [cle, valeur] of Object.entries(o)) {
      let v = changer(valeur);
      // Un événement ; le bouton d'un message ; une minuterie.
      if (cle === 'actions' && Array.isArray(v)) v = dire(v as Action[], fonctions, o.declencheur === 'arrierePlan');
      else if (cle === 'corps' && o.type === 'minuterie') v = dire(v as Action[], fonctions, false);
      if (v !== valeur) neuf = { ...neuf, [cle]: v };
    }
    return neuf;
  };
  const suite = <T>(liste: T[]): T[] => changer(liste) as T[];
  const ecrans = suite(application.ecrans), composants = suite(application.composants), fonctionsDites = suite(application.fonctions), formes = changer(application.formes) as Application['formes'];
  if (ecrans === application.ecrans && composants === application.composants && fonctionsDites === application.fonctions && formes === application.formes) return application;
  return { ...application, ecrans, composants, fonctions: fonctionsDites, ...(formes ? { formes } : {}) };
}
