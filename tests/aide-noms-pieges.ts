/**
 * Un nom (de page, de scène…) sur plusieurs lignes est refusé dès l'analyse. Les essais d'attaque des générateurs
 * écrivent donc REPERE_SAUT dans le nom, puis le changent en vrai saut de ligne dans l'application déjà analysée :
 * chaque générateur reste éprouvé seul, comme si l'analyse n'avait rien vu.
 */
export const REPERE_SAUT = '\u{F0000}';

export function poserSautsDeLigne<T>(racine: T): T {
  const vus = new WeakSet<object>();
  const changer = (valeur: unknown): unknown => {
    if (typeof valeur === 'string') return valeur.replaceAll(REPERE_SAUT, '\n');
    if (typeof valeur !== 'object' || valeur === null || vus.has(valeur)) return valeur;
    vus.add(valeur);
    if (valeur instanceof Map) {
      const paires = [...valeur].map(([cle, v]) => [changer(cle), changer(v)] as const);
      valeur.clear();
      for (const [cle, v] of paires) valeur.set(cle, v);
    } else if (valeur instanceof Set) {
      const membres = [...valeur].map(changer);
      valeur.clear();
      for (const m of membres) valeur.add(m);
    } else {
      for (const cle of Object.keys(valeur)) {
        const objet = valeur as Record<string, unknown>;
        const avant = objet[cle];
        const apres = changer(avant);
        const nouvelleCle = cle.replaceAll(REPERE_SAUT, '\n');
        if (nouvelleCle !== cle) delete objet[cle];
        if (nouvelleCle !== cle || apres !== avant) objet[nouvelleCle] = apres;
      }
    }
    return valeur;
  };
  return changer(racine) as T;
}
