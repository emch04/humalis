import { auTonFamilier, phrasePolie } from '../../i18n/ton-familier.js';

/** Un caractère à usage privé : il coupe, le temps de produire, une phrase du programme écrite comme une de Humalis. */
const COUPURE = '\uE0F1';
const COUPURE_ECRITE = /\uE0F1|%EE%83%B1/gi;

/** Les textes d'une valeur, avec les phrases du programme mises à l'abri. Le même objet donne toujours la même copie. */
function aLAbri<T>(valeur: T, vus = new Map<unknown, unknown>()): T {
  if (typeof valeur === 'string') return phrasePolie(valeur, (lue) => lue[0] + COUPURE + lue.slice(1)) as T;
  if (valeur === null || typeof valeur !== 'object') return valeur;
  if (vus.has(valeur)) return vus.get(valeur) as T;
  if (valeur instanceof Map) {
    const copie = new Map();
    vus.set(valeur, copie);
    for (const [cle, v] of valeur) copie.set(aLAbri(cle, vus), aLAbri(v, vus));
    return copie as T;
  }
  if (valeur instanceof Set) {
    const copie = new Set();
    vus.set(valeur, copie);
    for (const v of valeur) copie.add(aLAbri(v, vus));
    return copie as T;
  }
  if (Array.isArray(valeur)) {
    const copie: unknown[] = [];
    vus.set(valeur, copie);
    for (const v of valeur) copie.push(aLAbri(v, vus));
    return copie as T;
  }
  // Un contenu binaire, ou un objet d'une classe : tel quel.
  if (Object.getPrototypeOf(valeur) !== Object.prototype && Object.getPrototypeOf(valeur) !== null) return valeur;
  const copie: Record<string, unknown> = {};
  vus.set(valeur, copie);
  for (const [cle, v] of Object.entries(valeur)) copie[phrasePolie(cle, (lue) => lue[0] + COUPURE + lue.slice(1))] = aLAbri(v, vus);
  return copie as T;
}

let enCours = false;

/**
 * « ton familier » : le projet est produit comme d'habitude, puis les phrases de Humalis y passent au « tu ». Celles du
 * programme (ses textes, ses fichiers recopiés) ne changent jamais, même écrites mot pour mot comme une des siennes.
 */
export function avecTon<A, O, R extends Map<string, string> | { fichiers: Map<string, string> }>(ton: 'familier' | undefined, application: A, options: O, produire: (application: A, options: O) => R): R {
  // Un générateur qui en appelle un autre (le bureau, le moteur du web) : le premier s'en occupe.
  if (ton !== 'familier' || enCours) return produire(application, options);
  enCours = true;
  try {
    const resultat = produire(aLAbri(application), aLAbri(options));
    const fichiers = resultat instanceof Map ? resultat : resultat.fichiers;
    const ecrits = [...fichiers];
    fichiers.clear();
    for (const [chemin, contenu] of ecrits) {
      const lisible = typeof contenu === 'string';
      fichiers.set(chemin.replace(COUPURE_ECRITE, ''), lisible ? (/\.(md|txt)$/i.test(chemin) ? contenu : auTonFamilier(contenu)).replace(COUPURE_ECRITE, '') : contenu);
    }
    if (!(resultat instanceof Map) && 'diagnostics' in resultat) for (const d of resultat.diagnostics as { message: string }[]) d.message = d.message.replace(COUPURE_ECRITE, '');
    return resultat;
  } finally {
    enCours = false;
  }
}
