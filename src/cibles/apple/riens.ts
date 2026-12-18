/**
 * Ce qui peut être « rien » en Swift. Le langage le sait seulement là où on l'écrit (« = rien », « (client ou rien) ») ; or
 * une API laisse un champ vide, et un composant ou une fonction reçoit cette absence. Sans l'optionnel, « si phrase n'est pas
 * rien » devenait « if !(false) », et l'écran montrait une fiche vide au lieu d'attendre.
 *
 * Chaque valeur porte son origine : un champ d'une donnée, un paramètre, une variable. Comparée à « rien », ou donnée à ce qui
 * l'est, elle est notée ; le projet est écrit de nouveau jusqu'à ce que plus rien ne s'ajoute (une chaîne de composants compte
 * quelques tours). Ce que personne ne compare à « rien » garde sa valeur vide, comme avant.
 */
import type { Application, Ecran, Etat } from '../../ri/types.js';
import { simplifier } from '../../analyse/elements.js';

export class Riens {
  readonly connus = new Set<string>();
  /** Vrai si l'origine peut être rien. */
  est(origine: string): boolean {
    return this.connus.has(origine);
  }
  noter(origine: string | undefined): void {
    if (origine !== undefined) this.connus.add(origine);
  }
}

export const origineChamp = (donnee: string, cle: string): string => `champ:${donnee}.${cle}`;
/** « page.curseurSuivant » lu dans une valeur souple : le champ de ce nom, dans chaque donnée qui l'a, peut être rien. */
export const origineChampLibre = (cle: string): string => `champ-libre:${cle}`;
export const origineEtat = (ecran: string, nom: string): string => `etat:${ecran}.${simplifier(nom)}`;
export const originePartage = (nom: string): string => `partage:${simplifier(nom)}`;
export const origineParametre = (proprietaire: string, nom: string): string => `parametre:${proprietaire}.${simplifier(nom)}`;

/** La même application, où ce qui a été noté est marqué facultatif : variables, paramètres des fonctions et des composants. */
export function avecRiens(application: Application, riens: Riens): Application {
  // « variable accueil = rien avec partagee » : facultative dès le départ, comme dans une page.
  const etats = (liste: Etat[], origine: (nom: string) => string): Etat[] => liste.map((e) => (!e.facultatif && (e.initiale.type === 'rien' || riens.est(origine(e.nom))) ? { ...e, facultatif: true } : e));
  const ecran = <E extends Ecran>(e: E): E => ({ ...e, etat: etats(e.etat, (nom) => origineEtat(e.nom, nom)) });
  const parametres = <P extends { nom: string }>(liste: P[], nom: string): P[] => liste.map((p) => (riens.est(origineParametre(nom, p.nom)) ? { ...p, ouRien: true as const } : p));
  return {
    ...application,
    partages: etats(application.partages, originePartage),
    ecrans: application.ecrans.map(ecran),
    composants: application.composants.map((c) => ({ ...ecran(c), parametres: parametres(c.parametres, `composant ${c.nom}`) })),
    fonctions: application.fonctions.map((f) => ({ ...f, parametres: parametres(f.parametres, `fonction ${f.nom}`) })),
  };
}
