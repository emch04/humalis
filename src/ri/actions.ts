import { SIGNATURES_XML_ARCHIVES, estGzip } from '../analyse/xml-archives.js';
import { estOperationVision } from '../analyse/vision.js';
import type { OperationGeneralisteNom } from '../parser/ast.js';
import { estOperationPersistance } from '../analyse/persistance.js';
import type { Action, Valeur } from './types.js';

/**
 * Les suites d'actions contenues dans une action (les deux branches d'un
 * « si », le corps d'une boucle, les cas d'un « selon ») : pour parcourir
 * des actions sans oublier une sorte de bloc.
 */
export function sousActions(action: Action): Action[][] {
  switch (action.type) {
    case 'requete':
      return action.corps ? [action.corps] : action.suite ? [action.suite] : [];
    case 'optimiste':
    case 'enMemeTemps':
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
    case 'reseau':
      return action.corps ? [action.corps] : [];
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

/** Cherche les opérations locales dans le code effectivement produit, y compris les fonctions et la vue. */
export function utilisePersistance(objet: unknown): boolean {
  if (!objet || typeof objet !== 'object') return false;
  const noeud = objet as Record<string, unknown>;
  return (noeud.type === 'generaliste' && estOperationPersistance(String(noeud.operation))) ||
    Object.values(noeud).some(utilisePersistance);
}

/** Une valeur toute neuve, que personne d'autre ne tient : une liste écrite, « liste de n fois … », « trier … », « … dont … ». */
export function estListeNeuve(valeur: Valeur): boolean {
  if (valeur.type === 'generaliste') return ['decouper', 'cles', 'lireJson', 'dictionnaireVide'].includes(valeur.operation);
  return ['liste', 'listeRepetee', 'intervalle', 'tri', 'filtre', 'premiers', 'groupement', 'champs'].includes(valeur.type);
}

/**
 * Vrai si ces actions peuvent lever une erreur qui sort d'elles : « refuser » hors d'un « essayer », l'appel d'une
 * fonction passée comme valeur, l'appel d'une fonction qui lève elle-même (`leve`), ou un calcul qui peut échouer
 * (une position hors de la liste, une division par zéro…). Le corps d'un « essayer » est
 * rattrapé ; son « si erreur » ne l'est pas. Swift en a besoin : une fonction qui lève s'y déclare « throws ».
 */
export function actionsQuiLevent(actions: Action[], leve: (nom: string) => boolean): boolean {
  const dans = (objet: unknown): boolean => {
    if (Array.isArray(objet)) return objet.some(dans);
    if (!objet || typeof objet !== 'object') return false;
    const o = objet as Record<string, unknown> & { type?: unknown };
    switch (o.type) {
      case 'essayer':
        return dans(o.siErreur);
      case 'refus':
        return true;
      case 'appel':
        if (o.valeur === true || leve(String(o.nom))) return true;
        break;
      case 'listeAvecFonction': {
        const f = o.fonction as { type: string; nom?: string } | undefined;
        if (f?.type === 'variable' || (f?.type === 'fonctionNommee' && leve(String(f.nom)))) return true;
        break;
      }
      // Ce qui peut échouer en chemin : une position hors de la liste, une division par zéro, un texte qui n'est pas un
      // nombre, une valeur qui n'est pas un dictionnaire…
      case 'element':
      case 'listeRepetee':
      case 'operationNombre':
        return true;
      case 'generaliste':
        if (SIGNATURES_XML_ARCHIVES[o.operation as OperationGeneralisteNom]) return true;
        if (estOperationVision(String(o.operation)) || o.operation === 'plusGrandeDe') return true;
        if (['enregistrerPartie', 'lirePartie', 'versionPartie', 'supprimerPartie', 'debloquerSucces'].includes(String(o.operation))) return true;
        if (['caracteres', 'enNombre', 'lireJson', 'valeurDans', 'cles', 'aLaCle'].includes(String(o.operation))) return true;
        break;
      case 'enregistrerImage':
      case 'etalonnerCamera':
        return true;
      case 'affectation':
        if (o.position !== undefined || o.cle !== undefined) return true;
        break;
    }
    return Object.values(o).some(dans);
  };
  return dans(actions);
}

/**
 * Vrai si ces actions finissent toujours, par « rendre » ou « refuser », dans chaque branche (un « si » avec son
 * « sinon », un « selon » avec son « sinon »). Une fonction ainsi écrite n'a pas besoin d'un retour final : Swift et C#
 * le signaleraient comme jamais exécuté.
 */
export function finitToujours(actions: Action[]): boolean {
  const derniere = actions.at(-1);
  if (!derniere) return false;
  switch (derniere.type) {
    case 'rendre':
    case 'refus':
      return true;
    // L'événement s'arrête après un refus qu'il dit lui-même.
    case 'essayer':
      return derniere.implicite === true && finitToujours(derniere.corps);
    case 'si':
      return derniere.sinon.length > 0 && finitToujours(derniere.alors) && finitToujours(derniere.sinon);
    case 'selon':
      return derniere.sinon.length > 0 && derniere.cas.every((c) => finitToujours(c.corps)) && finitToujours(derniere.sinon);
    default:
      return false;
  }
}

/** Les opérations de vision : OpenCV natif ou WebAssembly. */
export function utiliseVision(objet: unknown): boolean {
  if (!objet || typeof objet !== 'object') return false;
  const noeud = objet as Record<string, unknown>;
  // Pas « genre === 'image' » : ce genre désigne aussi les images des pages et les formes des jeux.
  return noeud.type === 'enregistrerImage' ||
    noeud.type === 'etalonnerCamera' ||
    (noeud.type === 'generaliste' && estOperationVision(String(noeud.operation))) ||
    (noeud.genre === 'generaliste' && estOperationVision(String(noeud.operation))) ||
    Object.values(noeud).some(utiliseVision);
}

/** Les opérations de vision qui demandent le module DNN (détection d'objets par modèle ONNX). */
export function utiliseVisionDnn(objet: unknown): boolean {
  if (!objet || typeof objet !== 'object') return false;
  const noeud = objet as Record<string, unknown>;
  return ((noeud.type === 'generaliste' || noeud.genre === 'generaliste' || noeud.type === 'OperationGeneraliste') && noeud.operation === 'visionObjets') ||
    Object.values(noeud).some(utiliseVisionDnn);
}

/** Parties d'une application qui partent dans le projet web ou bureau (hors serveurs, programme CLI, carte, essais). */
export function partiesWebDe(application: {
  ecrans?: unknown;
  composants?: unknown;
  fonctions?: unknown;
  partages?: unknown;
  formes?: unknown;
  disposition?: unknown;
  ouverture?: unknown;
  agentsAppareil?: unknown;
}): unknown[] {
  return [
    application.ecrans,
    application.composants,
    application.fonctions,
    application.partages,
    application.formes,
    application.disposition,
    application.ouverture,
    application.agentsAppareil,
  ];
}

/** Les opérations qui appellent zlib ou manipulent des archives sur disque. */
export function utiliseArchives(objet: unknown): boolean {
  if (!objet || typeof objet !== 'object') return false;
  const noeud = objet as Record<string, unknown>;
  return noeud.type === 'archive' || noeud.type === 'generaliste' && ['compresserOctets', 'decompresserOctets'].includes(String(noeud.operation)) ||
    Object.values(noeud).some(utiliseArchives);
}

/** Les types et opérations qui demandent la bibliothèque XML de la cible. */
export function utiliseXml(objet: unknown): boolean {
  if (!objet || typeof objet !== 'object') return false;
  const noeud = objet as Record<string, unknown>;
  const operation = noeud.operation as OperationGeneralisteNom;
  return noeud.genre === 'elementXml' ||
    noeud.type === 'generaliste' && !!SIGNATURES_XML_ARCHIVES[operation] && !estGzip(operation) ||
    Object.values(noeud).some(utiliseXml);
}

const OPERATIONS_MATRICES = new Set([
  'matrice', 'produitMatrices', 'additionMatrices', 'soustractionMatrices',
  'echelleMatrice', 'transposee', 'determinant', 'inverseMatrice',
  'identite', 'produitScalaire', 'elementMatrice',
  'resoudreSysteme', 'valeursPropres', 'vecteursPropres',
  'decompositionLu', 'decompositionQr', 'decompositionCholesky', 'decompositionSvd',
]);

/** Les opérations de transformée de Fourier (accélérées par vDSP sur Apple). */
export function utiliseFourier(objet: unknown): boolean {
  if (!objet || typeof objet !== 'object') return false;
  const noeud = objet as Record<string, unknown>;
  return (noeud.type === 'generaliste' && (noeud.operation === 'transformeeFourier' || noeud.operation === 'spectre' || noeud.operation === 'transformeeInverseFourier')) ||
    Object.values(noeud).some(utiliseFourier);
}

/** Les opérations de matrices et de produit scalaire (accélérées par BLAS/LAPACK en C et Accelerate sur Apple). */
export function utiliseMatrices(objet: unknown): boolean {
  if (!objet || typeof objet !== 'object') return false;
  const noeud = objet as Record<string, unknown>;
  return (noeud.type === 'generaliste' && OPERATIONS_MATRICES.has(String(noeud.operation))) ||
    Object.values(noeud).some(utiliseMatrices);
}

/** Une valeur de l'action (hors de ses sous-actions) attend : « recevoir … depuis », ou l'appel d'une fonction qui attend. */
export function valeursQuiAttendent(action: Action): boolean {
  const sous = new Set<unknown>(sousActions(action));
  const parcourir = (noeud: unknown): boolean => {
    if (!noeud || typeof noeud !== 'object' || sous.has(noeud)) return false;
    if (Array.isArray(noeud)) return noeud.some(parcourir);
    const objet = noeud as { type?: string; attend?: unknown };
    if (
      objet.type === 'reception' ||
      objet.type === 'gpu' ||
      objet.type === 'optimiser' ||
      objet.type === 'fichierModele' ||
      objet.type === 'tournees' ||
      objet.type === 'emploiDuTemps' ||
      objet.type === 'affecter' ||
      objet.type === 'symbolique' ||
      (objet.type === 'appel' && objet.attend === true)
    ) return true;
    return Object.values(objet).some(parcourir);
  };
  return Object.entries(action).some(([, v]) => parcourir(v));
}

/** Les noms qu'une suite d'actions change (« changer », « ajouter », « retirer ») : un paramètre changé devient une variable. */
export function nomsChanges(actions: Action[], noms = new Set<string>()): Set<string> {
  for (const a of actions) {
    if (a.type === 'affectation') noms.add(a.nom);
    if (a.type === 'ajout' || a.type === 'retrait') noms.add(a.liste);
    for (const liste of sousActions(a)) nomsChanges(liste, noms);
  }
  return noms;
}

/** Un « essayer » dans ces actions (pas dans ce qui s'exécute plus tard, à part : une minuterie, le bouton d'un message). */
export function contientEssai(actions: Action[]): boolean {
  return actions.some((a) => a.type === 'essayer' || (a.type !== 'minuterie' && a.type !== 'message' && sousActions(a).some(contientEssai)));
}
