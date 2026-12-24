import type { Application } from '../../ri/types.js';

/** Les nœuds dont le nom est celui d'une variable : la lire, la changer, y ranger ce qui est lu. */
const DONT_LE_NOM_EST_UNE_VARIABLE = new Set(['variable', 'affectation', 'xml', 'lectureFichier']);
/** Les propriétés d'une action ou d'une lecture qui nomment une variable (« envoyer … dans solde », « {solde} »). */
const NOMMENT_UNE_VARIABLE = ['variable', 'cible', 'resultat', 'liste', 'dans', 'etat'];

/**
 * Les variables partagées qu'une forme lit hors de l'application (un widget, une activité, une tuile, une commande vocale), directement
 * ou par les fonctions et les composants qu'elle appelle. Les autres restent dans l'application : ce que l'extension lit est rangé à
 * part, sans chiffrement. Le même mot ailleurs (le champ d'une fiche, un texte, un type) ne compte pas.
 */
export function valeursLuesDehors(application: Application): Set<string> {
  const f = application.formes;
  const partages = new Set(application.partages.map((p) => p.nom));
  const fonctions = new Map(application.fonctions.map((x) => [x.nom, x])), composants = new Map(application.composants.map((x) => [x.nom, x]));
  const lues = new Set<string>(), suivis = new Set<unknown>();
  // Chaque composant porte tous les calculs communs, même ceux qu'il n'emploie pas : un calcul n'est suivi que si quelque chose le lit.
  const calculs = new Map<string, unknown[]>(), calculsLus = new Set<string>();
  const lire = (nom: string): void => {
    if (partages.has(nom)) lues.add(nom);
    calculsLus.add(nom);
    calculs.get(nom)?.forEach(suivre);
  };
  const suivre = (noeud: unknown): void => {
    if (Array.isArray(noeud)) return noeud.forEach(suivre);
    if (!noeud || typeof noeud !== 'object' || suivis.has(noeud)) return;
    suivis.add(noeud);
    const n = noeud as Record<string, unknown>;
    const nom = typeof n.nom === 'string' ? n.nom : undefined;
    if (nom !== undefined && DONT_LE_NOM_EST_UNE_VARIABLE.has(String(n.type))) lire(nom);
    if (nom !== undefined && n.type === 'composant') suivre(composants.get(nom));
    if (nom !== undefined && (n.type === 'appel' || n.type === 'fonctionNommee')) suivre(fonctions.get(nom));
    for (const cle of NOMMENT_UNE_VARIABLE) if (typeof n[cle] === 'string') lire(n[cle]);
    for (const [cle, valeur] of Object.entries(n)) {
      if (cle !== 'calculs' || !Array.isArray(valeur)) { suivre(valeur); continue; }
      for (const calcul of valeur as { nom: string }[]) {
        calculs.set(calcul.nom, [...(calculs.get(calcul.nom) ?? []), calcul]);
        if (calculsLus.has(calcul.nom)) suivre(calcul);
      }
    }
  };
  suivre([f?.widgets, f?.activites, f?.tuiles, f?.commandesVocales]);
  return lues;
}
