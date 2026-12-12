/**
 * Analyse sémantique de l'optimisation mathématique (Zone 6, étape O1) :
 * - vérifie le bloc « optimiser : » (au moins une décision, noms uniques, au plus un objectif et un délai) ;
 * - vérifie la linéarité stricte des objectifs et des contraintes (refus clair des produits/divisions/fonctions non linéaires) ;
 * - vérifie l'homogénéité des unités de mesure dans les bornes, les objectifs et les contraintes, et les propage vers la fiche résultat ;
 * - vérifie « resoudre fichier modele "…" » (chemin littéral relatif uniquement, pas de « .. », extension .lp ou .mps) ;
 * - calcule le type de la fiche résultat ({ statut, objectif, ecart, duree, solution }).
 */
import type { Expression } from '../parser/ast.js';
import type { BlocAffecter, BlocEmploiDuTemps, BlocOptimiser, BlocTournees, ConditionAffecter, ConditionOptim, ContrainteOptim, DecisionOptim, OperationOptim } from '../parser/optim.js';
import type { ColonneTableau } from './tableaux.js';
import { BOOLEEN, INCONNU, NOMBRE, TEXTE, decrireType, listeDe, type TypeValeur } from './types.js';
import {
  SANS_UNITE,
  decrireDimension,
  diviserDimensions,
  memesDimensions,
  mesureEcrite,
  multiplierDimensions,
  sansDimension,
  type Dimension,
} from './unites.js';

export interface InfoDecisionOptim {
  unite?: Dimension;
}

export type MoteurOptim = 'highs' | 'cpsat';

export interface InfoBlocOptim {
  moteur: MoteurOptim;
  uniteObjectif?: Dimension;
  decisions: Map<string, InfoDecisionOptim>;
}

export interface InfoBlocAffecter {
  moteur: MoteurOptim;
}

export interface InfoOptim {
  blocs: Map<BlocOptimiser, InfoBlocOptim>;
  affectations: Map<BlocAffecter, InfoBlocAffecter>;
  fichiers: Map<OperationOptim, string>;
  collectionsTableaux: Map<Expression, ColonneTableau[]>;
}

export function infoOptimVide(): InfoOptim {
  return { blocs: new Map(), affectations: new Map(), fichiers: new Map(), collectionsTableaux: new Map() };
}

export interface HoteOptim {
  erreur: (message: string, ligne: number) => void;
  typeDe: (expression: Expression) => TypeValeur;
  dansPortee: <T>(variables: { nom: string; type: TypeValeur; ligne: number }[], fn: () => T) => T;
  colonnesTableau: (expression: Expression, type: TypeValeur) => ColonneTableau[] | undefined;
  info: InfoOptim;
}

const TEMPS_DIM = mesureEcrite('seconde').dimension;

interface InfoDecisionInterne {
  noeud: DecisionOptim;
  arite: 0 | 1 | 2;
  unite?: Dimension;
}

interface ResultatAffinite {
  lineaire: boolean;
  dimension?: Dimension;
  estZero?: boolean;
  erreur?: true;
}

function constanteNumerique(expr: Expression): number | undefined {
  if (expr.type === 'Nombre') return expr.valeur;
  if (expr.type === 'Mesure') return expr.valeur * mesureEcrite(expr.unite).facteur;
  if (expr.type === 'Calcul' && expr.operateur === '-' && expr.gauche.type === 'Nombre' && expr.gauche.valeur === 0) {
    const v = constanteNumerique(expr.droite);
    return v !== undefined ? -v : undefined;
  }
  return undefined;
}

function dimensionDeType(t: TypeValeur): Dimension | undefined {
  if (t.genre === 'nombre' && t.unite && !sansDimension(t.unite)) return t.unite;
  return undefined;
}

function dimNormalisee(d?: Dimension): Dimension | undefined {
  return d && !sansDimension(d) ? d : undefined;
}

function verifierDelai(hote: HoteOptim, delai: Expression): void {
  const t = hote.typeDe(delai);
  if (t.genre !== 'inconnu') {
    if (t.genre !== 'nombre') {
      hote.erreur(`« en au plus … secondes » attend un nombre de secondes ; ici c'est ${decrireType(t)}.`, delai.ligne);
      return;
    }
    const dim = dimNormalisee(t.unite);
    if (dim && !memesDimensions(dim, TEMPS_DIM)) {
      hote.erreur(`« en au plus … secondes » attend une durée en secondes, et non ${decrireDimension(dim)}.`, delai.ligne);
      return;
    }
  }
  const c = constanteNumerique(delai);
  if (c !== undefined && c <= 0) {
    hote.erreur('le délai de « en au plus … secondes » doit être strictement supérieur à 0.', delai.ligne);
  }
}

function verifierCollection(hote: HoteOptim, expr: Expression, contexte: string): TypeValeur {
  const t = hote.typeDe(expr);
  if (t.genre === 'liste') return t.de;
  if (t.genre === 'tableau') {
    const colonnes = hote.colonnesTableau(expr, t);
    if (colonnes) hote.info.collectionsTableaux.set(expr, colonnes);
    return t.de;
  }
  if (t.genre === 'inconnu') return INCONNU;
  hote.erreur(`${contexte} attend une liste ou un tableau de données ; ici c'est ${decrireType(t)}.`, expr.ligne);
  return INCONNU;
}

function contientDecision(expr: Expression, decisions: ReadonlySet<string>, masque: ReadonlySet<string>): boolean {
  switch (expr.type) {
    case 'Reference':
      return !masque.has(expr.nom) && decisions.has(expr.nom);
    case 'AccesDecisionOptim':
      return true;
    case 'Nombre':
    case 'Mesure':
    case 'Booleen':
    case 'Rien':
    case 'DateDuJour':
    case 'Champ':
      return false;
    case 'Calcul':
      return contientDecision(expr.gauche, decisions, masque) || contientDecision(expr.droite, decisions, masque);
    case 'OperationNombre':
    case 'Arrondi':
      return contientDecision(expr.valeur, decisions, masque);
    case 'SommeOptim': {
      if (expr.liste && contientDecision(expr.liste, decisions, masque)) return true;
      if (expr.debut && contientDecision(expr.debut, decisions, masque)) return true;
      if (expr.fin && contientDecision(expr.fin, decisions, masque)) return true;
      const sous = new Set(masque);
      sous.add(expr.variable);
      return contientDecision(expr.corps, decisions, sous);
    }
    case 'AccesChamp':
      return contientDecision(expr.objet, decisions, masque);
    case 'ElementDe':
      return contientDecision(expr.position, decisions, masque) || contientDecision(expr.liste, decisions, masque);
    case 'Appel':
      return expr.arguments.some((a) => contientDecision(a, decisions, masque));
    case 'OperationGeneraliste':
      return expr.arguments.some((a) => contientDecision(a, decisions, masque));
    case 'Agregat':
      return contientDecision(expr.liste, decisions, masque);
    case 'Compte':
      return contientDecision(expr.liste, decisions, masque);
    case 'Liste':
      return expr.elements.some((el) => contientDecision(el, decisions, masque));
    case 'Fiche':
      return expr.champs.some((c) => contientDecision(c.valeur, decisions, masque));
    default:
      return false;
  }
}

export function analyserOperationOptim(hote: HoteOptim, expr: OperationOptim): TypeValeur {
  if (expr.operation === 'fichierModele') {
    return analyserFichierModele(hote, expr);
  }
  if (expr.operation === 'tournees') {
    return analyserBlocTournees(hote, expr);
  }
  if (expr.operation === 'emploiDuTemps') {
    return analyserBlocEmploiDuTemps(hote, expr);
  }
  if (expr.operation === 'affecter') {
    return analyserBlocAffecter(hote, expr);
  }
  return analyserBlocOptimiser(hote, expr);
}

function verifierChampNumeriqueFiche(hote: HoteOptim, typeElem: TypeValeur, champ: { nom: string; ligne: number }, contexte: string): void {
  if (typeElem.genre !== 'fiche') return;
  const trouve = typeElem.champs.find((c) => c.nom === champ.nom);
  if (!trouve) {
    hote.erreur(`le champ « ${champ.nom} » indiqué dans ${contexte} n’existe pas sur ces fiches.`, champ.ligne);
    return;
  }
  if (trouve.type.genre !== 'inconnu' && trouve.type.genre !== 'nombre') {
    hote.erreur(`le champ « ${champ.nom} » indiqué dans ${contexte} doit être un nombre ; ici c'est ${decrireType(trouve.type)}.`, champ.ligne);
  }
}

function verifierMatriceNombres(hote: HoteOptim, expr: Expression, libelle: string): void {
  const t = hote.typeDe(expr);
  if (t.genre === 'inconnu') return;
  if (t.genre !== 'liste' || (t.de.genre !== 'inconnu' && t.de.genre !== 'liste')) {
    hote.erreur(`${libelle} attend une matrice de nombres ; ici c'est ${decrireType(t)}.`, expr.ligne);
  }
}

function analyserBlocTournees(hote: HoteOptim, bloc: BlocTournees): TypeValeur {
  const resultat: TypeValeur = {
    genre: 'fiche',
    champs: [
      { nom: 'statut', type: TEXTE },
      { nom: 'distance_totale', type: NOMBRE },
      { nom: 'duree', type: NOMBRE },
      {
        nom: 'tournees',
        type: listeDe({
          genre: 'fiche',
          champs: [
            { nom: 'vehicule', type: { genre: 'nombre', entier: true } },
            { nom: 'etapes', type: listeDe(TEXTE) },
            { nom: 'indices', type: listeDe({ genre: 'nombre', entier: true }) },
            { nom: 'distance', type: NOMBRE },
            { nom: 'charge', type: NOMBRE },
            { nom: 'horaires', type: listeDe(NOMBRE) },
          ],
        }),
      },
    ],
  };

  if (bloc.delaiEnDouble !== undefined) {
    hote.erreur('un bloc « planifier tournees : » ne peut contenir qu’une seule ligne « en au plus … secondes ».', bloc.delaiEnDouble);
  }
  if (bloc.delai) verifierDelai(hote, bloc.delai);

  if (!bloc.distances) {
    hote.erreur('un bloc « planifier tournees : » doit indiquer la matrice des trajets avec « distances … ».', bloc.ligne);
  } else {
    verifierMatriceNombres(hote, bloc.distances, '« distances »');
  }

  if (bloc.durees) {
    verifierMatriceNombres(hote, bloc.durees, '« durees »');
  }

  if (!bloc.nbVehicules && !bloc.capacitesListe) {
    hote.erreur('un bloc « planifier tournees : » doit indiquer les véhicules avec « vehicules N » ou « vehicules avec capacites […] ».', bloc.ligne);
  }
  if (bloc.nbVehicules) {
    const tv = hote.typeDe(bloc.nbVehicules);
    if (tv.genre !== 'inconnu' && tv.genre !== 'nombre') {
      hote.erreur(`« vehicules » attend un nombre de véhicules ; ici c'est ${decrireType(tv)}.`, bloc.nbVehicules.ligne);
    }
    const cv = constanteNumerique(bloc.nbVehicules);
    if (cv !== undefined && cv < 1) {
      hote.erreur('le nombre de véhicules dans « planifier tournees : » doit être au moins 1.', bloc.nbVehicules.ligne);
    }
  }
  if (bloc.capaciteUniforme) {
    const tc = hote.typeDe(bloc.capaciteUniforme);
    if (tc.genre !== 'inconnu' && tc.genre !== 'nombre') {
      hote.erreur(`« avec capacite » attend un nombre ; ici c'est ${decrireType(tc)}.`, bloc.capaciteUniforme.ligne);
    }
  }
  if (bloc.capacitesListe) {
    const tl = hote.typeDe(bloc.capacitesListe);
    if (tl.genre !== 'inconnu' && tl.genre !== 'liste') {
      hote.erreur(`« vehicules avec capacites » attend une liste de nombres ; ici c'est ${decrireType(tl)}.`, bloc.capacitesListe.ligne);
    }
  }

  if (bloc.depot) {
    const td = hote.typeDe(bloc.depot);
    if (td.genre !== 'inconnu' && td.genre !== 'nombre') {
      hote.erreur(`« depot » attend un indice entier à partir de 1 ; ici c'est ${decrireType(td)}.`, bloc.depot.ligne);
    }
    const cd = constanteNumerique(bloc.depot);
    if (cd !== undefined && cd < 1) {
      hote.erreur('l’indice de « depot » commence à 1.', bloc.depot.ligne);
    }
  }

  let typeArret: TypeValeur = INCONNU;
  if (bloc.arrets) {
    typeArret = verifierCollection(hote, bloc.arrets, '« arrets »');
  } else if (bloc.champDemande || bloc.champFenetreDebut) {
    hote.erreur('« demande » et « fenetres » nécessitent une liste d’arrêts déclarée avec « arrets … ».', (bloc.champDemande ?? bloc.champFenetreDebut)!.ligne);
  }

  if (bloc.champDemande) {
    verifierChampNumeriqueFiche(hote, typeArret, bloc.champDemande, '« demande »');
  }
  if (bloc.champFenetreDebut && bloc.champFenetreFin) {
    verifierChampNumeriqueFiche(hote, typeArret, bloc.champFenetreDebut, '« fenetres »');
    verifierChampNumeriqueFiche(hote, typeArret, bloc.champFenetreFin, '« fenetres »');
  }

  if (bloc.dureeService) {
    const ts = hote.typeDe(bloc.dureeService);
    if (ts.genre !== 'inconnu' && ts.genre !== 'nombre') {
      hote.erreur(`« duree de service » attend un nombre ; ici c'est ${decrireType(ts)}.`, bloc.dureeService.ligne);
    }
  }
  if (bloc.coutFixeVehicule) {
    const tf = hote.typeDe(bloc.coutFixeVehicule);
    if (tf.genre !== 'inconnu' && tf.genre !== 'nombre') {
      hote.erreur(`« cout fixe … par vehicule » attend un nombre ; ici c'est ${decrireType(tf)}.`, bloc.coutFixeVehicule.ligne);
    }
  }

  return resultat;
}

function chaineConstante(expr: Expression): string | undefined {
  if (expr.type === 'Chaine' && expr.parties.every((p) => p.type === 'texte')) {
    return expr.parties.map((p) => (p.type === 'texte' ? p.valeur : '')).join('');
  }
  return undefined;
}

function detecterCyclePrecedences(aretes: { avant: string; apres: string; ligne: number }[]): { cycle: string[]; ligne: number } | undefined {
  const adj = new Map<string, { vers: string; ligne: number }[]>();
  for (const a of aretes) {
    if (a.avant === a.apres) return { cycle: [a.avant, a.apres], ligne: a.ligne };
    const liste = adj.get(a.avant) ?? [];
    liste.push({ vers: a.apres, ligne: a.ligne });
    adj.set(a.avant, liste);
  }
  const etat = new Map<string, 0 | 1 | 2>();
  const chemin: string[] = [];
  const dfs = (u: string): { cycle: string[]; ligne: number } | undefined => {
    etat.set(u, 1);
    chemin.push(u);
    for (const { vers, ligne } of adj.get(u) ?? []) {
      const st = etat.get(vers) ?? 0;
      if (st === 1) {
        const idx = chemin.indexOf(vers);
        return { cycle: [...chemin.slice(idx), vers], ligne };
      }
      if (st === 0) {
        const trouve = dfs(vers);
        if (trouve) return trouve;
      }
    }
    chemin.pop();
    etat.set(u, 2);
    return undefined;
  };
  for (const noeud of adj.keys()) {
    if ((etat.get(noeud) ?? 0) === 0) {
      const trouve = dfs(noeud);
      if (trouve) return trouve;
    }
  }
  return undefined;
}

function analyserBlocEmploiDuTemps(hote: HoteOptim, bloc: BlocEmploiDuTemps): TypeValeur {
  const resultat: TypeValeur = {
    genre: 'fiche',
    champs: [
      { nom: 'statut', type: TEXTE },
      { nom: 'duree_totale', type: { genre: 'nombre', entier: true } },
      { nom: 'duree', type: NOMBRE },
      {
        nom: 'etapes',
        type: listeDe({
          genre: 'fiche',
          champs: [
            { nom: 'nom', type: TEXTE },
            { nom: 'ressource', type: TEXTE },
            { nom: 'debut', type: { genre: 'nombre', entier: true } },
            { nom: 'fin', type: { genre: 'nombre', entier: true } },
          ],
        }),
      },
    ],
  };

  if (bloc.objectifEnDouble !== undefined) {
    hote.erreur('un bloc « planifier emploi du temps : » ne peut contenir qu’un seul « minimiser ».', bloc.objectifEnDouble);
  }
  if (bloc.delaiEnDouble !== undefined) {
    hote.erreur('un bloc « planifier emploi du temps : » ne peut contenir qu’une seule ligne « en au plus … secondes ».', bloc.delaiEnDouble);
  }
  if (bloc.delai) verifierDelai(hote, bloc.delai);

  let typeTache: TypeValeur = INCONNU;
  if (!bloc.taches) {
    hote.erreur('un bloc « planifier emploi du temps : » doit indiquer les tâches avec « taches … avec duree … ».', bloc.ligne);
  } else {
    typeTache = verifierCollection(hote, bloc.taches, '« taches »');
  }
  if (bloc.taches && !bloc.champDuree) {
    hote.erreur('la ligne « taches … avec … » doit préciser le champ de durée (« avec duree <champ> »).', bloc.taches.ligne);
  }
  if (bloc.champDuree) verifierChampNumeriqueFiche(hote, typeTache, bloc.champDuree, '« taches … avec duree »');
  if (bloc.champRessource && typeTache.genre === 'fiche') {
    if (!typeTache.champs.some((c) => c.nom === bloc.champRessource!.nom)) {
      hote.erreur(`le champ « ${bloc.champRessource.nom} » indiqué dans « et ressource » n’existe pas sur ces fiches.`, bloc.champRessource.ligne);
    }
  }
  if (bloc.champDebutTot) verifierChampNumeriqueFiche(hote, typeTache, bloc.champDebutTot, '« debut au plus tot »');
  if (bloc.champFinTard) verifierChampNumeriqueFiche(hote, typeTache, bloc.champFinTard, '« fin au plus tard »');

  if (!bloc.horizon) {
    hote.erreur('un bloc « planifier emploi du temps : » doit indiquer son horizon avec « horizon <duree> ».', bloc.ligne);
  } else {
    const th = hote.typeDe(bloc.horizon);
    if (th.genre !== 'inconnu' && th.genre !== 'nombre') {
      hote.erreur(`« horizon » attend un nombre entier positif ; ici c'est ${decrireType(th)}.`, bloc.horizon.ligne);
    }
    const ch = constanteNumerique(bloc.horizon);
    if (ch !== undefined && ch <= 0) {
      hote.erreur('l’horizon de « planifier emploi du temps : » doit être strictement supérieur à 0.', bloc.horizon.ligne);
    }
  }

  const aretesStatiques: { avant: string; apres: string; ligne: number }[] = [];
  for (const o of bloc.ordres) {
    hote.typeDe(o.avant);
    hote.typeDe(o.apres);
    const av = chaineConstante(o.avant);
    const ap = chaineConstante(o.apres);
    if (av !== undefined && ap !== undefined) {
      aretesStatiques.push({ avant: av, apres: ap, ligne: o.ligne });
    }
  }
  for (const ol of bloc.ordresListes) {
    const tl = hote.typeDe(ol);
    if (tl.genre !== 'inconnu' && tl.genre !== 'liste') {
      hote.erreur(`« ordres » attend une liste de paires [avant, apres] ; ici c'est ${decrireType(tl)}.`, ol.ligne);
    }
    if (ol.type === 'Liste') {
      for (const el of ol.elements) {
        if (el.type === 'Liste' && el.elements.length === 2) {
          const av = chaineConstante(el.elements[0]!);
          const ap = chaineConstante(el.elements[1]!);
          if (av !== undefined && ap !== undefined) {
            aretesStatiques.push({ avant: av, apres: ap, ligne: el.ligne });
          }
        }
      }
    }
  }

  const cycle = detecterCyclePrecedences(aretesStatiques);
  if (cycle) {
    hote.erreur(
      `cycle de précédences détecté dans « planifier emploi du temps : » (${cycle.cycle.map((s) => `« ${s} »`).join(' → ')}).`,
      cycle.ligne,
    );
  }

  for (const ind of bloc.indispos) {
    hote.typeDe(ind.ressource);
    const td = hote.typeDe(ind.debut);
    const tf = hote.typeDe(ind.fin);
    if (td.genre !== 'inconnu' && td.genre !== 'nombre') {
      hote.erreur(`le début de « indisponible … de … a … » doit être un nombre ; ici c'est ${decrireType(td)}.`, ind.debut.ligne);
    }
    if (tf.genre !== 'inconnu' && tf.genre !== 'nombre') {
      hote.erreur(`la fin de « indisponible … de … a … » doit être un nombre ; ici c'est ${decrireType(tf)}.`, ind.fin.ligne);
    }
    const cd = constanteNumerique(ind.debut);
    const cf = constanteNumerique(ind.fin);
    if (cd !== undefined && cf !== undefined && cd > cf) {
      hote.erreur(`plage d’indisponibilité inversée (${cd} > ${cf}) dans « planifier emploi du temps : ».`, ind.ligne);
    }
  }

  return resultat;
}

function analyserBlocAffecter(hote: HoteOptim, bloc: BlocAffecter): TypeValeur {
  const typeSource = verifierCollection(hote, bloc.sources, '« affecter <sources> »');
  const typeCible = verifierCollection(hote, bloc.cibles, '« affecter … a <cibles> »');

  const resultat: TypeValeur = {
    genre: 'fiche',
    champs: [
      { nom: 'statut', type: TEXTE },
      { nom: 'cout_total', type: NOMBRE, rien: true },
      { nom: 'objectif', type: NOMBRE, rien: true },
      { nom: 'duree', type: NOMBRE },
      {
        nom: 'affectations',
        type: listeDe({
          genre: 'fiche',
          champs: [
            { nom: 'source', type: typeSource },
            { nom: 'cible', type: typeCible },
            { nom: 'cout', type: NOMBRE },
          ],
        }),
      },
    ],
  };

  if (bloc.delaiEnDouble !== undefined) {
    hote.erreur('un bloc « affecter … a … : » ne peut contenir qu’une seule ligne « en au plus … secondes ».', bloc.delaiEnDouble);
  }
  if (bloc.delai) verifierDelai(hote, bloc.delai);

  if (bloc.cout) {
    verifierMatriceNombres(hote, bloc.cout, '« cout »');
  } else if (bloc.objectif) {
    hote.erreur('« minimiser cout total » ou « maximiser cout total » demande une matrice « cout … ».', bloc.ligne);
  }

  for (const r of bloc.regles) {
    verifierCollection(hote, r.liste, '« chaque element de … recoit »');
    if (r.min) {
      const t = hote.typeDe(r.min);
      if (t.genre !== 'inconnu' && t.genre !== 'nombre') {
        hote.erreur(`la borne de « recoit » doit être un nombre ; ici c'est ${decrireType(t)}.`, r.min.ligne);
      }
    }
    if (r.max && r.max !== r.min) {
      const t = hote.typeDe(r.max);
      if (t.genre !== 'inconnu' && t.genre !== 'nombre') {
        hote.erreur(`la borne de « recoit » doit être un nombre ; ici c'est ${decrireType(t)}.`, r.max.ligne);
      }
    }
    if (r.min && r.max) {
      const cMin = constanteNumerique(r.min);
      const cMax = constanteNumerique(r.max);
      if (cMin !== undefined && cMax !== undefined && cMin > cMax) {
        hote.erreur(`les bornes de « recoit entre … et … » sont inversées (${cMin} > ${cMax}).`, r.ligne);
      }
    }
  }

  for (const p of [...bloc.interdits, ...bloc.obliges]) {
    hote.typeDe(p.source);
    hote.typeDe(p.cible);
  }

  const analyserCondAff = (cond: ConditionAffecter): void => {
    if (cond.genre === 'ou' || cond.genre === 'et') {
      analyserCondAff(cond.gauche);
      analyserCondAff(cond.droite);
      return;
    }
    if (cond.genre === 'non') {
      analyserCondAff(cond.valeur);
      return;
    }
    hote.typeDe(cond.source);
    hote.typeDe(cond.cible);
  };

  for (const cl of bloc.contraintesLogiques) {
    if (cl.genre === 'implication') {
      analyserCondAff(cl.condition);
      analyserCondAff(cl.consequence);
    } else {
      const ts = hote.typeDe(cl.seuil);
      if (ts.genre !== 'inconnu' && ts.genre !== 'nombre') {
        hote.erreur(`le seuil de « au moins / au plus / exactement … parmi » doit être un nombre entier ; ici c'est ${decrireType(ts)}.`, cl.seuil.ligne);
      }
      for (const el of cl.elements) analyserCondAff(el);
    }
  }

  // Routage automatique : HiGHS si seules bornes + coût linéaire, CP-SAT s'il y a des contraintes logiques.
  const moteur: MoteurOptim = bloc.contraintesLogiques.length > 0 ? 'cpsat' : 'highs';
  hote.info.affectations.set(bloc, { moteur });

  return resultat;
}

function analyserFichierModele(hote: HoteOptim, expr: Extract<OperationOptim, { operation: 'fichierModele' }>): TypeValeur {
  const resultat: TypeValeur = {
    genre: 'fiche',
    champs: [
      { nom: 'statut', type: TEXTE },
      { nom: 'objectif', type: NOMBRE, rien: true },
      { nom: 'ecart', type: NOMBRE },
      { nom: 'duree', type: NOMBRE },
      { nom: 'solution', type: INCONNU },
    ],
  };

  if (expr.delai) verifierDelai(hote, expr.delai);

  if (expr.chemin.type !== 'Chaine' || expr.chemin.parties.some((p) => p.type !== 'texte')) {
    hote.erreur('« resoudre fichier modele » n’accepte qu’un chemin écrit entre guillemets (jamais une variable ni un texte calculé).', expr.chemin.ligne);
    return resultat;
  }
  const chemin = expr.chemin.parties.map((p) => (p.type === 'texte' ? p.valeur : '')).join('');
  if (chemin.trim() === '' || chemin.startsWith('/') || chemin.startsWith('\\') || /^[A-Za-z]:/.test(chemin) || chemin.split(/[\\/]/).includes('..')) {
    hote.erreur(`« resoudre fichier modele » n’accepte qu’un chemin relatif au projet, sans « .. » ni chemin absolu (reçu "${chemin}").`, expr.chemin.ligne);
    return resultat;
  }
  if (!/\.(lp|mps)$/i.test(chemin)) {
    hote.erreur(`« resoudre fichier modele » n’accepte que les fichiers .lp ou .mps (reçu "${chemin}").`, expr.chemin.ligne);
    return resultat;
  }

  hote.info.fichiers.set(expr, chemin);
  return resultat;
}

function analyserBlocOptimiser(hote: HoteOptim, bloc: BlocOptimiser): TypeValeur {
  if (bloc.decisions.length === 0) {
    hote.erreur('un bloc « optimiser : » doit déclarer au moins une décision avec « choisir … ».', bloc.ligne);
  }
  if (bloc.objectifEnDouble !== undefined) {
    hote.erreur('un bloc « optimiser : » ne peut contenir qu’un seul « maximiser » ou « minimiser ».', bloc.objectifEnDouble);
  }
  if (bloc.delaiEnDouble !== undefined) {
    hote.erreur('un bloc « optimiser : » ne peut contenir qu’une seule ligne « en au plus … secondes ».', bloc.delaiEnDouble);
  }
  if (bloc.delai) verifierDelai(hote, bloc.delai);

  const nomsDecisions = new Set(bloc.decisions.map((d) => d.nom));
  const decisions = new Map<string, InfoDecisionInterne>();
  const infosDecisions = new Map<string, InfoDecisionOptim>();

  // 1. Analyse des déclarations « choisir ».
  for (const d of bloc.decisions) {
    if (decisions.has(d.nom)) {
      hote.erreur(`la décision « ${d.nom} » est déjà déclarée dans ce bloc « optimiser : ».`, d.ligne);
      continue;
    }
    const arite: 0 | 1 | 2 = d.index2 ? 2 : d.index1 ? 1 : 0;
    const varsLocales: { nom: string; type: TypeValeur; ligne: number }[] = [];
    if (d.index1) {
      const elem1 = verifierCollection(hote, d.index1.liste, `« choisir ${d.nom} pour chaque ${d.index1.variable} dans … »`);
      varsLocales.push({ nom: d.index1.variable, type: elem1, ligne: d.ligne });
    }
    if (d.index2) {
      const elem2 = verifierCollection(hote, d.index2.liste, `« et chaque ${d.index2.variable} dans … »`);
      varsLocales.push({ nom: d.index2.variable, type: elem2, ligne: d.ligne });
    }

    const masqueBornes = new Set<string>([
      ...(d.index1 ? [d.index1.variable] : []),
      ...(d.index2 ? [d.index2.variable] : []),
    ]);
    const minDepDecision = Boolean(d.min && contientDecision(d.min, nomsDecisions, masqueBornes));
    const maxDepDecision = Boolean(d.max && contientDecision(d.max, nomsDecisions, masqueBornes));
    if (minDepDecision) {
      hote.erreur(`les bornes de « ${d.nom} » ne peuvent pas dépendre d'une décision de « optimiser : ».`, d.min!.ligne);
    }
    if (maxDepDecision) {
      hote.erreur(`les bornes de « ${d.nom} » ne peuvent pas dépendre d'une décision de « optimiser : ».`, d.max!.ligne);
    }

    let uniteDecision: Dimension | undefined;
    hote.dansPortee(varsLocales, () => {
      const typeMin = d.min && !minDepDecision ? hote.typeDe(d.min) : undefined;
      const typeMax = d.max && !maxDepDecision ? hote.typeDe(d.max) : undefined;

      if (d.min && typeMin && typeMin.genre !== 'inconnu' && typeMin.genre !== 'nombre') {
        hote.erreur(`les bornes de la décision « ${d.nom} » doivent être des nombres ; ici c'est ${decrireType(typeMin)}.`, d.min.ligne);
      }
      if (d.max && typeMax && typeMax.genre !== 'inconnu' && typeMax.genre !== 'nombre') {
        hote.erreur(`les bornes de la décision « ${d.nom} » doivent être des nombres ; ici c'est ${decrireType(typeMax)}.`, d.max.ligne);
      }

      const dimMin = typeMin ? dimensionDeType(typeMin) : undefined;
      const dimMax = typeMax ? dimensionDeType(typeMax) : undefined;
      const zeroMin = d.min ? constanteNumerique(d.min) === 0 : false;
      const zeroMax = d.max ? constanteNumerique(d.max) === 0 : false;

      if (dimMin && dimMax) {
        if (!memesDimensions(dimMin, dimMax)) {
          hote.erreur(`les bornes de la décision « ${d.nom} » n'ont pas la même unité (${decrireDimension(dimMin)} et ${decrireDimension(dimMax)}).`, d.ligne);
        } else {
          uniteDecision = dimMin;
        }
      } else if ((dimMin && d.max && !maxDepDecision && typeMax?.genre === 'nombre' && !zeroMax) || (dimMax && d.min && !minDepDecision && typeMin?.genre === 'nombre' && !zeroMin)) {
        hote.erreur(`les bornes de la décision « ${d.nom} » mélangent une unité de mesure (${decrireDimension((dimMin ?? dimMax)!)}) et un nombre sans unité.`, d.ligne);
      } else {
        uniteDecision = dimMin ?? dimMax;
      }

      if (d.min && d.max && !minDepDecision && !maxDepDecision) {
        const cMin = constanteNumerique(d.min);
        const cMax = constanteNumerique(d.max);
        if (cMin !== undefined && cMax !== undefined && cMin > cMax) {
          hote.erreur(`les bornes de « ${d.nom} » sont inversées : la borne basse (${cMin}) dépasse la borne haute (${cMax}).`, d.ligne);
        }
      }
    });

    decisions.set(d.nom, { noeud: d, arite, unite: uniteDecision });
    infosDecisions.set(d.nom, { ...(uniteDecision ? { unite: uniteDecision } : {}) });
  }

  // 2. Analyse affine + homogénéité d'unités pour objectif et contraintes.
  const verifierHomogeneite = (g: ResultatAffinite, d: ResultatAffinite, ligne: number): { dimension?: Dimension; erreur?: true } => {
    if (g.erreur || d.erreur) return { erreur: true };
    const dg = dimNormalisee(g.dimension);
    const dd = dimNormalisee(d.dimension);
    if (dg && dd) {
      if (!memesDimensions(dg, dd)) {
        hote.erreur(`dans « optimiser : » : impossible de combiner des unités incompatibles (${decrireDimension(dg)} et ${decrireDimension(dd)}).`, ligne);
        return { erreur: true };
      }
      return { dimension: dg };
    }
    if (dg && !dd) {
      if (d.estZero) return { dimension: dg };
      hote.erreur(`dans « optimiser : » : impossible de combiner une unité de mesure (${decrireDimension(dg)}) et un nombre sans unité.`, ligne);
      return { dimension: dg, erreur: true };
    }
    if (!dg && dd) {
      if (g.estZero) return { dimension: dd };
      hote.erreur(`dans « optimiser : » : impossible de combiner une unité de mesure (${decrireDimension(dd)}) et un nombre sans unité.`, ligne);
      return { dimension: dd, erreur: true };
    }
    return {};
  };

  const analyserAffinite = (expr: Expression, masque: ReadonlySet<string>): ResultatAffinite => {
    switch (expr.type) {
      case 'Nombre':
        return { lineaire: false, estZero: expr.valeur === 0 };

      case 'Mesure':
        return { lineaire: false, dimension: mesureEcrite(expr.unite).dimension, estZero: expr.valeur === 0 };

      case 'Reference': {
        if (!masque.has(expr.nom) && decisions.has(expr.nom)) {
          const dec = decisions.get(expr.nom)!;
          if (dec.arite !== 0) {
            const exemple = dec.arite === 1 ? `${dec.noeud.nom} de ${dec.noeud.index1!.variable}` : `${dec.noeud.nom} de ${dec.noeud.index1!.variable}, ${dec.noeud.index2!.variable}`;
            hote.erreur(`la décision indexée « ${dec.noeud.nom} » doit être lue avec son indice : ${exemple}.`, expr.ligne);
          }
          return { lineaire: true, dimension: dec.unite };
        }
        const t = hote.typeDe(expr);
        return { lineaire: false, dimension: dimensionDeType(t) };
      }

      case 'AccesDecisionOptim': {
        const dec = decisions.get(expr.nom);
        if (!dec) {
          hote.erreur(`« ${expr.nom} » n’est pas une décision déclarée dans ce bloc « optimiser : ».`, expr.ligne);
          return { lineaire: true };
        }
        const ariteLue = expr.index2 ? 2 : 1;
        if (dec.arite !== ariteLue) {
          const exemple = dec.arite === 0 ? dec.noeud.nom : dec.arite === 1 ? `${dec.noeud.nom} de ${dec.noeud.index1!.variable}` : `${dec.noeud.nom} de ${dec.noeud.index1!.variable}, ${dec.noeud.index2!.variable}`;
          hote.erreur(`la décision « ${dec.noeud.nom} » attend ${dec.arite} indice(s), par exemple : ${exemple}.`, expr.ligne);
        }
        if (contientDecision(expr.index1, nomsDecisions, masque) || (expr.index2 && contientDecision(expr.index2, nomsDecisions, masque))) {
          hote.erreur(`l’indice d’une décision (« ${expr.nom} de … ») ne peut pas dépendre d’une décision.`, expr.ligne);
        } else {
          hote.typeDe(expr.index1);
          if (expr.index2) hote.typeDe(expr.index2);
        }
        return { lineaire: true, dimension: dec.unite };
      }

      case 'Calcul': {
        const g = analyserAffinite(expr.gauche, masque);
        const d = analyserAffinite(expr.droite, masque);
        if (expr.operateur === '+' || expr.operateur === '-') {
          const hom = verifierHomogeneite(g, d, expr.ligne);
          return { lineaire: g.lineaire || d.lineaire, ...(hom.dimension ? { dimension: hom.dimension } : {}), ...(hom.erreur ? { erreur: true as const } : {}), estZero: Boolean(g.estZero && d.estZero) };
        }
        if (expr.operateur === '*') {
          if (g.lineaire && d.lineaire) {
            hote.erreur('une expression de « optimiser : » doit être linéaire : on ne peut pas multiplier deux décisions entre elles.', expr.ligne);
            return { lineaire: true };
          }
          const dg = g.dimension ?? SANS_UNITE;
          const dd = d.dimension ?? SANS_UNITE;
          const prod = dimNormalisee(multiplierDimensions(dg, dd));
          return { lineaire: g.lineaire || d.lineaire, dimension: prod, estZero: Boolean(g.estZero || d.estZero) };
        }
        // Division « / »
        if (d.lineaire) {
          hote.erreur('une expression de « optimiser : » doit être linéaire : on ne peut pas diviser par une décision.', expr.ligne);
          return { lineaire: true };
        }
        const dg = g.dimension ?? SANS_UNITE;
        const dd = d.dimension ?? SANS_UNITE;
        const quot = dimNormalisee(diviserDimensions(dg, dd));
        return { lineaire: g.lineaire, dimension: quot, estZero: Boolean(g.estZero) };
      }

      case 'SommeOptim': {
        if (
          (expr.liste && contientDecision(expr.liste, nomsDecisions, masque))
          || (expr.debut && contientDecision(expr.debut, nomsDecisions, masque))
          || (expr.fin && contientDecision(expr.fin, nomsDecisions, masque))
        ) {
          hote.erreur('la liste ou les bornes d’une « somme pour chaque » ne peuvent pas dépendre d’une décision.', expr.ligne);
          return { lineaire: true };
        }
        const elemType = expr.liste
          ? verifierCollection(hote, expr.liste, `« somme pour chaque ${expr.variable} dans … »`)
          : ({ genre: 'nombre', entier: true } as TypeValeur);
        if (expr.debut) hote.typeDe(expr.debut);
        if (expr.fin) hote.typeDe(expr.fin);
        const sousMasque = new Set(masque);
        sousMasque.add(expr.variable);
        return hote.dansPortee([{ nom: expr.variable, type: elemType, ligne: expr.ligne }], () => analyserAffinite(expr.corps, sousMasque));
      }

      default: {
        if (contientDecision(expr, nomsDecisions, masque)) {
          hote.erreur('une expression de « optimiser : » doit être linéaire : cette opération ne peut pas s’appliquer à une décision.', expr.ligne);
          return { lineaire: true, erreur: true };
        }
        const t = hote.typeDe(expr);
        return { lineaire: false, dimension: dimensionDeType(t) };
      }
    }
  };

  let aContrainteCombinatoire = false;

  const analyserCondition = (cond: ConditionOptim, masque: ReadonlySet<string>): void => {
    switch (cond.genre) {
      case 'ou':
      case 'et':
        analyserCondition(cond.gauche, masque);
        analyserCondition(cond.droite, masque);
        return;
      case 'non':
        analyserCondition(cond.valeur, masque);
        return;
      case 'comparaison': {
        const g = analyserAffinite(cond.gauche, masque);
        const d = analyserAffinite(cond.droite, masque);
        verifierHomogeneite(g, d, cond.ligne);
        return;
      }
      case 'booleen': {
        const expr = cond.valeur;
        if (expr.type === 'Reference' && !masque.has(expr.nom) && decisions.has(expr.nom)) {
          const dec = decisions.get(expr.nom)!;
          if (dec.arite !== 0) {
            const exemple = dec.arite === 1 ? `${dec.noeud.nom} de ${dec.noeud.index1!.variable}` : `${dec.noeud.nom} de ${dec.noeud.index1!.variable}, ${dec.noeud.index2!.variable}`;
            hote.erreur(`la décision indexée « ${dec.noeud.nom} » doit être lue avec son indice : ${exemple}.`, expr.ligne);
          } else if (dec.noeud.sorte !== 'booleen') {
            hote.erreur(`dans une condition logique de « optimiser : », « ${dec.noeud.nom} » n’est pas un booléen : écrivez une comparaison (par exemple « ${dec.noeud.nom} est egal a 1 »).`, expr.ligne);
          }
          return;
        }
        if (expr.type === 'AccesDecisionOptim') {
          const dec = decisions.get(expr.nom);
          if (!dec) {
            hote.erreur(`« ${expr.nom} » n’est pas une décision déclarée dans ce bloc « optimiser : ».`, expr.ligne);
            return;
          }
          const ariteLue = expr.index2 ? 2 : 1;
          if (dec.arite !== ariteLue) {
            const exemple = dec.arite === 0 ? dec.noeud.nom : dec.arite === 1 ? `${dec.noeud.nom} de ${dec.noeud.index1!.variable}` : `${dec.noeud.nom} de ${dec.noeud.index1!.variable}, ${dec.noeud.index2!.variable}`;
            hote.erreur(`la décision « ${dec.noeud.nom} » attend ${dec.arite} indice(s), par exemple : ${exemple}.`, expr.ligne);
          }
          if (contientDecision(expr.index1, nomsDecisions, masque) || (expr.index2 && contientDecision(expr.index2, nomsDecisions, masque))) {
            hote.erreur(`l’indice d’une décision (« ${expr.nom} de … ») ne peut pas dépendre d’une décision.`, expr.ligne);
          } else {
            hote.typeDe(expr.index1);
            if (expr.index2) hote.typeDe(expr.index2);
          }
          if (dec.noeud.sorte !== 'booleen') {
            hote.erreur(`dans une condition logique de « optimiser : », « ${dec.noeud.nom} » n’est pas un booléen : écrivez une comparaison (par exemple « ${dec.noeud.nom} de … est egal a 1 »).`, expr.ligne);
          }
          return;
        }
        if (contientDecision(expr, nomsDecisions, masque)) {
          hote.erreur('une condition logique attend une décision booléenne ou une comparaison entre expressions linéaires.', expr.ligne);
          return;
        }
        const t = hote.typeDe(expr);
        if (t.genre !== 'inconnu' && t.genre !== 'booleen') {
          hote.erreur(`une condition logique de « optimiser : » attend vrai/faux ou une comparaison ; ici c'est ${decrireType(t)}.`, expr.ligne);
        }
        return;
      }
    }
  };

  const analyserContrainte = (c: ContrainteOptim, masque: ReadonlySet<string>): void => {
    if (c.genre === 'boucle') {
      if (
        (c.liste && contientDecision(c.liste, nomsDecisions, masque))
        || (c.debut && contientDecision(c.debut, nomsDecisions, masque))
        || (c.fin && contientDecision(c.fin, nomsDecisions, masque))
      ) {
        hote.erreur('la liste ou les bornes de « pour chaque » dans « optimiser : » ne peuvent pas dépendre d’une décision.', c.ligne);
        return;
      }
      const elemType = c.liste
        ? verifierCollection(hote, c.liste, `« pour chaque ${c.variable} dans … »`)
        : ({ genre: 'nombre', entier: true } as TypeValeur);
      if (c.debut) hote.typeDe(c.debut);
      if (c.fin) hote.typeDe(c.fin);
      const sousMasque = new Set(masque);
      sousMasque.add(c.variable);
      hote.dansPortee([{ nom: c.variable, type: elemType, ligne: c.ligne }], () => {
        for (const sous of c.corps) analyserContrainte(sous, sousMasque);
      });
      return;
    }

    if (c.genre === 'tousDifferents') {
      aContrainteCombinatoire = true;
      if (c.elements) {
        for (const el of c.elements) analyserAffinite(el, masque);
        return;
      }
      if (
        (c.liste && contientDecision(c.liste, nomsDecisions, masque))
        || (c.debut && contientDecision(c.debut, nomsDecisions, masque))
        || (c.fin && contientDecision(c.fin, nomsDecisions, masque))
      ) {
        hote.erreur('la liste ou les bornes de « tous differents pour chaque » ne peuvent pas dépendre d’une décision.', c.ligne);
        return;
      }
      const elemType = c.liste
        ? verifierCollection(hote, c.liste, `« tous differents pour chaque ${c.variable!} dans … »`)
        : ({ genre: 'nombre', entier: true } as TypeValeur);
      if (c.debut) hote.typeDe(c.debut);
      if (c.fin) hote.typeDe(c.fin);
      const sousMasque = new Set(masque);
      sousMasque.add(c.variable!);
      hote.dansPortee([{ nom: c.variable!, type: elemType, ligne: c.ligne }], () => {
        analyserAffinite(c.corps!, sousMasque);
      });
      return;
    }

    if (c.genre === 'implication') {
      aContrainteCombinatoire = true;
      analyserCondition(c.condition, masque);
      analyserCondition(c.consequence, masque);
      return;
    }

    if (c.genre === 'cardinalite') {
      aContrainteCombinatoire = true;
      if (contientDecision(c.seuil, nomsDecisions, masque)) {
        hote.erreur('le nombre dans « au moins / au plus / exactement … parmi » ne peut pas dépendre d’une décision.', c.seuil.ligne);
      } else {
        const ts = hote.typeDe(c.seuil);
        if (ts.genre !== 'inconnu' && ts.genre !== 'nombre') {
          hote.erreur(`le seuil de « au moins / au plus / exactement … parmi » doit être un nombre entier ; ici c'est ${decrireType(ts)}.`, c.seuil.ligne);
        }
      }
      for (const el of c.elements) analyserCondition(el, masque);
      return;
    }

    if (c.operateur === '<' || c.operateur === '>') {
      hote.erreur('une contrainte de « optimiser : » utilise « est inferieur ou egal a », « est superieur ou egal a » ou « est egal a » (pas une comparaison stricte).', c.ligne);
    }
    const g = analyserAffinite(c.gauche, masque);
    const d = analyserAffinite(c.droite, masque);
    verifierHomogeneite(g, d, c.ligne);
  };

  let uniteObjectif: Dimension | undefined;
  const masqueVide = new Set<string>();
  if (bloc.objectif) {
    const aff = analyserAffinite(bloc.objectif.expression, masqueVide);
    uniteObjectif = dimNormalisee(aff.dimension);
  }
  for (const c of bloc.contraintes) {
    analyserContrainte(c, masqueVide);
  }

  // Routage automatique HiGHS vs OR-Tools CP-SAT et vérification des domaines entiers bornés.
  let moteur: MoteurOptim = 'highs';
  if (aContrainteCombinatoire) {
    moteur = 'cpsat';
    for (const d of bloc.decisions) {
      if (d.sorte === 'nombre') {
        hote.erreur(`les contraintes combinatoires (« tous differents », « si … alors », « … parmi ») exigent des décisions entières ou booléennes : « ${d.nom} » est un nombre continu.`, d.ligne);
      } else if (d.sorte === 'entier' && (!d.min || !d.max)) {
        hote.erreur(`pour une résolution combinatoire, la décision entière « ${d.nom} » doit indiquer une borne basse et une borne haute (entre … et …).`, d.ligne);
      }
    }
  } else if (
    !bloc.objectif
    && bloc.decisions.length > 0
    && bloc.decisions.every((d) => d.sorte === 'booleen' || (d.sorte === 'entier' && Boolean(d.min) && Boolean(d.max)))
    && [...infosDecisions.values()].every((info) => !info.unite)
  ) {
    moteur = 'cpsat';
  }

  hote.info.blocs.set(bloc, {
    moteur,
    ...(uniteObjectif ? { uniteObjectif } : {}),
    decisions: infosDecisions,
  });

  // 3. Construction du type de la fiche résultat.
  const champsSolution = bloc.decisions.map((d) => {
    const infoD = infosDecisions.get(d.nom);
    const base: TypeValeur = d.sorte === 'booleen'
      ? BOOLEEN
      : {
          genre: 'nombre',
          ...(d.sorte === 'entier' ? { entier: true as const } : {}),
          ...(infoD?.unite ? { unite: infoD.unite } : {}),
        };
    const type: TypeValeur = d.index2 ? listeDe(listeDe(base)) : d.index1 ? listeDe(base) : base;
    // Sans solution, une décision seule n'a pas de valeur ; une décision indexée rend une liste vide.
    return { nom: d.nom, type, ...(d.index1 ? {} : { rien: true as const }) };
  });

  const typeObjectif: TypeValeur = bloc.objectif
    ? (uniteObjectif ? { genre: 'nombre', unite: uniteObjectif } : NOMBRE)
    : INCONNU;

  return {
    genre: 'fiche',
    champs: [
      { nom: 'statut', type: TEXTE },
      { nom: 'objectif', type: typeObjectif, ...(bloc.objectif ? { rien: true as const } : {}) },
      { nom: 'ecart', type: NOMBRE },
      { nom: 'duree', type: NOMBRE },
      { nom: 'solution', type: { genre: 'fiche', champs: champsSolution } },
    ],
  };
}
