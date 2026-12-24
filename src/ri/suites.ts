/**
 * Analyse statique d'une fonction suite (« rend suite de … ») sur la RI :
 * détermine si elle est sans effet visible (pas d'affichage, de note, d'écriture de fichier,
 * de réseau, d'attente, de tâche, de canal, de modification de variable partagée ni d'appel
 * à une fonction inconnue ou externe).
 *
 * Quand une suite est sans effet visible, les cibles C et Swift peuvent calculer un lot de
 * valeurs par passage de fil (en gardant les erreurs à leur rang exact), ce qui supprime
 * l'essentiel du coût de synchronisation tout en préservant la paresse visible.
 * Une suite avec effet visible conserve le pas-à-pas strict (lot de 1).
 */
import type { Action, Application, FonctionRI, Test, Valeur } from './types.js';
import { estCombine } from './types.js';

/** Vrai si la fonction suite et tout ce qu'elle appelle sont sans effet visible. */
export function suiteSansEffetVisible(fonction: FonctionRI, application: Application): boolean {
  const fonctions = new Map<string, FonctionRI>(application.fonctions.map((f) => [f.nom, f]));
  return fonctionPure(fonction, fonctions, new Set());
}

function fonctionPure(f: FonctionRI, fonctions: ReadonlyMap<string, FonctionRI>, visitees: Set<string>): boolean {
  if (visitees.has(f.nom)) return true;
  if (f.externe) return false;
  visitees.add(f.nom);
  const locales = new Set<string>(f.parametres.map((p) => p.nom));
  return blocPur(f.corps, locales, fonctions, visitees);
}

function blocPur(actions: readonly Action[], locales: Set<string>, fonctions: ReadonlyMap<string, FonctionRI>, visitees: Set<string>): boolean {
  const portee = new Set(locales);
  for (const a of actions) {
    if (!actionPure(a, portee, fonctions, visitees)) return false;
  }
  return true;
}

function actionPure(a: Action, locales: Set<string>, fonctions: ReadonlyMap<string, FonctionRI>, visitees: Set<string>): boolean {
  switch (a.type) {
    case 'locale':
      if (!valeurPure(a.valeur, fonctions, visitees)) return false;
      locales.add(a.nom);
      return true;
    case 'affectation':
      if (!locales.has(a.nom)) return false;
      if (!valeurPure(a.valeur, fonctions, visitees)) return false;
      if (a.position && !valeurPure(a.position, fonctions, visitees)) return false;
      if (a.cle && !valeurPure(a.cle, fonctions, visitees)) return false;
      return true;
    case 'ajout':
    case 'retrait':
      if (!locales.has(a.liste)) return false;
      return valeurPure(a.valeur, fonctions, visitees);
    case 'si':
      return testPur(a.test, fonctions, visitees)
        && blocPur(a.alors, locales, fonctions, visitees)
        && blocPur(a.sinon, locales, fonctions, visitees);
    case 'repetition': {
      if (a.canal) return false;
      if (!valeurPure(a.liste, fonctions, visitees)) return false;
      const sous = new Set(locales);
      sous.add(a.variable);
      return blocPur(a.corps, sous, fonctions, visitees);
    }
    case 'tantQue':
      return testPur(a.test, fonctions, visitees) && blocPur(a.corps, locales, fonctions, visitees);
    case 'repeter':
      return valeurPure(a.fois, fonctions, visitees) && blocPur(a.corps, locales, fonctions, visitees);
    case 'arreter':
    case 'passer':
      return true;
    case 'selon':
      if (!valeurPure(a.valeur, fonctions, visitees)) return false;
      for (const cas of a.cas) {
        if (!cas.valeurs.every((v) => valeurPure(v, fonctions, visitees))) return false;
        if (!blocPur(cas.corps, locales, fonctions, visitees)) return false;
      }
      return blocPur(a.sinon, locales, fonctions, visitees);
    case 'essayer': {
      if (!blocPur(a.corps, locales, fonctions, visitees)) return false;
      const sous = new Set(locales);
      sous.add('raison');
      return blocPur(a.siErreur, sous, fonctions, visitees);
    }
    case 'rendre':
    case 'produire':
      return valeurPure(a.valeur, fonctions, visitees);
    case 'refus':
      return valeurPure(a.message, fonctions, visitees);
    default:
      // afficher, afficherErreur, note, fichier, requete, attente, tache, canal, quitter, reseau, systeme, page...
      return false;
  }
}

function testPur(t: Test, fonctions: ReadonlyMap<string, FonctionRI>, visitees: Set<string>): boolean {
  if (estCombine(t)) return testPur(t.gauche, fonctions, visitees) && testPur(t.droite, fonctions, visitees);
  return valeurPure(t.gauche, fonctions, visitees) && (!t.droite || valeurPure(t.droite, fonctions, visitees));
}

function valeurPure(v: Valeur, fonctions: ReadonlyMap<string, FonctionRI>, visitees: Set<string>): boolean {
  switch (v.type) {
    case 'nombre':
    case 'booleen':
    case 'rien':
    case 'variable':
    case 'champ':
    case 'utilisateur':
    case 'etatRequete':
    case 'erreurRequete':
    case 'jetonVerification':
    case 'adresseSource':
    case 'mouvementReduit':
    case 'voix':
    case 'themeSombre':
    case 'themeAutomatique':
    case 'horsLigne':
    case 'derniereLecture':
    case 'langueAutomatique':
      return true;
    case 'texte': {
      const ok = (parties: typeof v.parties) => parties.every((p) => ('texte' in p) || !p.expression || valeurPure(p.expression, fonctions, visitees));
      return ok(v.parties) && (!v.versions || v.versions.every((ver) => ok(ver.parties)));
    }
    case 'liste':
      return v.elements.every((e) => valeurPure(e, fonctions, visitees));
    case 'intervalle':
      return valeurPure(v.debut, fonctions, visitees) && valeurPure(v.fin, fonctions, visitees);
    case 'calcul':
      return valeurPure(v.gauche, fonctions, visitees) && valeurPure(v.droite, fonctions, visitees);
    case 'compte':
    case 'premier':
    case 'agregat':
    case 'operationTexte':
      return valeurPure('liste' in v ? v.liste : v.valeur, fonctions, visitees);
    case 'fiche':
      return v.champs.every((c) => valeurPure(c.valeur, fonctions, visitees));
    case 'appel': {
      if (v.valeur) return false;
      const cible = fonctions.get(v.nom);
      if (!cible) return false;
      if (!v.arguments.every((a) => valeurPure(a, fonctions, visitees))) return false;
      return fonctionPure(cible, fonctions, visitees);
    }
    case 'fonctionNommee': {
      const cible = fonctions.get(v.nom);
      return cible !== undefined && fonctionPure(cible, fonctions, visitees);
    }
    case 'fonctionAnonyme':
      return valeurPure(v.corps, fonctions, visitees);
    case 'listeAvecFonction':
      return valeurPure(v.liste, fonctions, visitees)
        && valeurPure(v.fonction, fonctions, visitees)
        && (!v.depart || valeurPure(v.depart, fonctions, visitees));
    case 'arrondi':
      return valeurPure(v.valeur, fonctions, visitees);
    case 'dateDecalee':
      return valeurPure(v.date, fonctions, visitees) && valeurPure(v.nombre, fonctions, visitees);
    case 'joursEntre':
      return valeurPure(v.debut, fonctions, visitees) && valeurPure(v.fin, fonctions, visitees);
    case 'champs':
    case 'tri':
    case 'groupement':
      return valeurPure(v.liste, fonctions, visitees);
    case 'filtre':
      return valeurPure(v.liste, fonctions, visitees) && testPur(v.test, fonctions, visitees);
    case 'test':
      return testPur(v.test, fonctions, visitees);
    case 'premiers':
      return valeurPure(v.nombre, fonctions, visitees) && valeurPure(v.liste, fonctions, visitees);
    case 'element':
      return valeurPure(v.position, fonctions, visitees) && valeurPure(v.liste, fonctions, visitees);
    case 'listeRepetee':
      return valeurPure(v.nombre, fonctions, visitees) && valeurPure(v.valeur, fonctions, visitees);
    case 'operationNombre':
      return valeurPure(v.valeur, fonctions, visitees) && (!v.diviseur || valeurPure(v.diviseur, fonctions, visitees));
    case 'remplacement':
      return valeurPure(v.cherche, fonctions, visitees) && valeurPure(v.remplace, fonctions, visitees) && valeurPure(v.dans, fonctions, visitees);
    case 'champDonnee':
      return valeurPure(v.objet, fonctions, visitees);
    case 'generaliste':
      if (v.operation === 'hasardGraine' || v.operation === 'identifiantUnique' || v.operation === 'fuseauHoraire') return false;
      return v.arguments.every((a) => valeurPure(a, fonctions, visitees));
    default:
      // hasard, dateDuJour, lignesFichier, systeme, canalVide, reception, tacheLancee, ...
      return false;
  }
}
