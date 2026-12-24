import { estCombine, type Valeur, type Test, type TestCombine, type TypeValeur, type PartieVariable } from '../../ri/types.js';
import { CODE_QR_VISION, IMAGE, LIGNE_VISION, MARQUEUR_VISION, MOUVEMENT_VISION, OBJET_VISION, PIXEL_VISION, TACHE_VISION } from '../../analyse/vision.js';
import { camel, chaine } from './noms.js';
import { positionSure } from '../../ri/positions.js';

/** Ce qu'il faut savoir pour traduire une valeur : les types et les champs visibles. */
export interface Contexte {
  types: Map<string, TypeValeur>;
  /** Pour chaque identifiant de champ : le nom de sa variable d'état. */
  champs: Map<string, string>;
  /** Les variables qui peuvent ne pas encore avoir de valeur (« = rien ») : on y lit un champ avec « ?. ». */
  facultatives?: Set<string>;
  /** Les champs nombre et les cases à cocher : leur valeur n'est pas un texte. */
  sortes?: Map<string, 'nombre' | 'case'>;
  /**
   * Dans un événement qui change plusieurs fois une variable d'état (ou dans
   * une boucle) : la copie locale à jour qu'il lit (« panier » → « panierMaj »).
   */
  renommes?: Map<string, string>;
  /** Les filtres d'adresse de la page (« ?recherche=… ») : absents de l'adresse, ils valent null. */
  filtresAdresse?: Set<string>;
}

export function typeDe(valeur: Valeur, contexte: Contexte): TypeValeur {
  switch (valeur.type) {
    case 'test':
      return { genre: 'booleen' };
    case 'choix':
      return typeDe(valeur.alors, contexte);
    case 'nomsDeLApi':
      return typeDe(valeur.valeur, contexte);
    case 'champ': {
      const sorte = contexte.sortes?.get(valeur.id);
      return sorte === 'nombre' ? { genre: 'nombre' } : sorte === 'case' ? { genre: 'booleen' } : { genre: 'texte' };
    }
    case 'texte':
      return { genre: 'texte' };
    case 'nombre':
    case 'calcul':
    case 'compte':
      return { genre: 'nombre' };
    case 'booleen':
    case 'utilisateur':
    case 'etatRequete':
    case 'mouvementReduit':
    case 'voix':
    case 'themeSombre':
    case 'themeAutomatique':
    case 'langueAutomatique':
    case 'horsLigne':
      return { genre: 'booleen' };
    case 'derniereLecture':
      return { genre: 'texte' };
    case 'experience':
      return { genre: 'texte' };
    case 'erreurRequete':
    case 'jetonVerification':
    case 'adresseSource':
      return { genre: 'texte' };
    case 'liste':
      return { genre: 'liste', de: valeur.elements[0] ? typeDe(valeur.elements[0], contexte) : { genre: 'inconnu' } };
    case 'intervalle':
      return { genre: 'liste', de: { genre: 'nombre' } };
    case 'variable':
      return contexte.types.get(valeur.nom) ?? { genre: 'inconnu' };
    case 'fiche':
      return { genre: 'fiche', champs: valeur.champs.map((c) => ({ nom: c.nom, type: typeDe(c.valeur, contexte) })) };
    case 'agregat':
    case 'arrondi':
    case 'hasard':
    case 'joursEntre':
      return { genre: 'nombre' };
    case 'dateDuJour':
    case 'dateDecalee':
      return { genre: 'texte' };
    case 'champs':
    case 'filtre':
    case 'tri':
    case 'premiers':
    case 'groupement':
      return { genre: 'liste', de: { genre: 'inconnu' } };
    case 'premier':
    case 'element':
      return { genre: 'inconnu' };
    case 'listeRepetee':
      return { genre: 'liste', de: typeDe(valeur.valeur, contexte) };
    case 'operationNombre':
      return { genre: 'nombre' };
    case 'fonctionNommee':
      return { genre: 'fonction', retour: { genre: 'inconnu' } };
    // L'embarqué (la cible carte se sert de ces types) : « tension de sonde » est un nombre, « bouton est appuye » un booléen.
    case 'lectureBroche':
      return valeur.lecture === 'tension' ? { genre: 'nombre' } : { genre: 'booleen' };
    // « etat » est un texte, « aucune commande depuis … » un booléen.
    case 'valeurRos':
      return valeur.lecture === 'etat' ? { genre: 'texte' } : { genre: 'booleen' };
    case 'listeBornee':
      return { genre: 'liste', de: valeur.de === 'booleen' ? { genre: 'booleen' } : { genre: 'nombre' } };
    case 'lectureBus':
      return valeur.operation === 'lireLigne' ? { genre: 'texte' } : { genre: 'liste', de: { genre: 'nombre' } };
    case 'appelPilote':
      return { genre: 'inconnu' };
    case 'canalVide':
      return { genre: 'canal', de: { genre: 'inconnu' } };
    case 'reception':
      return { genre: 'inconnu' };
    case 'tacheLancee':
      return { genre: 'tache' };
    case 'tableau':
      return { genre: 'tableau', de: { genre: 'fiche', champs: valeur.noeud.colonnes.map((c) => ({ nom: c.nom, type: c.type === 'entier' ? { genre: 'nombre', entier: true } : c.type === 'nombre' ? { genre: 'nombre' } : c.type === 'booleen' ? { genre: 'booleen' } : { genre: 'texte' } })) } };
    case 'lectureTableau':
      return valeur.lecture.genre === 'nombre' || valeur.lecture.genre === 'manquants' ? { genre: 'nombre', entier: true } : valeur.lecture.genre === 'colonne' ? { genre: 'liste', de: { genre: 'inconnu' } } : { genre: 'inconnu' };
    case 'optimiser':
    case 'fichierModele':
      return {
        genre: 'fiche',
        champs: [
          { nom: 'statut', type: { genre: 'texte' } },
          { nom: 'objectif', type: { genre: 'nombre' } },
          { nom: 'ecart', type: { genre: 'nombre' } },
          { nom: 'duree', type: { genre: 'nombre' } },
          { nom: 'solution', type: { genre: 'inconnu' } },
        ],
      };
    case 'tournees':
      return {
        genre: 'fiche',
        champs: [
          { nom: 'statut', type: { genre: 'texte' } },
          { nom: 'distance_totale', type: { genre: 'nombre' } },
          { nom: 'duree', type: { genre: 'nombre' } },
          { nom: 'tournees', type: { genre: 'liste', de: { genre: 'inconnu' } } },
        ],
      };
    case 'emploiDuTemps':
      return {
        genre: 'fiche',
        champs: [
          { nom: 'statut', type: { genre: 'texte' } },
          { nom: 'duree_totale', type: { genre: 'nombre', entier: true } },
          { nom: 'duree', type: { genre: 'nombre' } },
          { nom: 'etapes', type: { genre: 'liste', de: { genre: 'inconnu' } } },
        ],
      };
    case 'affecter':
      return {
        genre: 'fiche',
        champs: [
          { nom: 'statut', type: { genre: 'texte' } },
          { nom: 'cout_total', type: { genre: 'nombre' } },
          { nom: 'objectif', type: { genre: 'nombre' } },
          { nom: 'duree', type: { genre: 'nombre' } },
          { nom: 'affectations', type: { genre: 'liste', de: { genre: 'inconnu' } } },
        ],
      };
    case 'symbolique':
      if (valeur.noeud.genre === 'enLatex') return { genre: 'texte' };
      if (valeur.noeud.genre === 'enFonction') {
        return {
          genre: 'fonction',
          parametres: valeur.noeud.variables.map(() => ({ genre: 'nombre' as const })),
          retour: { genre: 'nombre' },
        };
      }
      if (valeur.noeud.genre === 'evaluer' || valeur.noeud.genre === 'valeurNumerique') return { genre: 'nombre' };
      if (valeur.noeud.genre === 'equivalente') return { genre: 'booleen' };
      if (valeur.noeud.genre === 'gradient' || valeur.noeud.genre === 'resoudreEquation') return { genre: 'liste', de: { genre: 'formule' } };
      if (valeur.noeud.genre === 'resoudreEquations') return { genre: 'inconnu' };
      return { genre: 'formule' };
    case 'gpu':
      // La carte graphique (src/ri/gpu.ts) : une somme, une matrice, une liste de nombres.
      return valeur.operation === 'somme' ? { genre: 'nombre' } : valeur.operation === 'produitMatrices' ? { genre: 'liste', de: { genre: 'liste', de: { genre: 'nombre' } } } : { genre: 'liste', de: { genre: 'nombre' } };
    case 'jeu':
      // Les valeurs d'une partie (src/ri/jeux.ts) : vrai ou faux, un nombre, un point, ou la liste filtrée.
      if (valeur.operation === 'axe') return { genre: 'nombre' };
      if (valeur.operation === 'point') return { genre: 'fiche', champs: [{ nom: 'x', type: { genre: 'nombre' } }, { nom: 'y', type: { genre: 'nombre' } }] };
      if (valeur.operation === 'collisions') return typeDe(valeur.gauche!, contexte);
      return { genre: 'booleen' };
    case 'systeme':
      return valeur.operation === 'fichiers' ? { genre: 'liste', de: { genre: 'texte' } } : valeur.operation === 'existe' ? { genre: 'booleen' } : { genre: 'texte' };
    case 'fonctionAnonyme':
      return { genre: 'fonction', parametres: valeur.parametres.map((p) => p.type), retour: valeur.retour };
    case 'listeAvecFonction':
      if (valeur.operation === 'transformer') return { genre: 'liste', de: valeur.rendu };
      if (valeur.operation === 'cumuler') return valeur.depart ? typeDe(valeur.depart, contexte) : valeur.rendu;
      return typeDe(valeur.liste, contexte);
    case 'localeChargee':
      return typeDe(valeur.depart, contexte);
    // Le multijoueur : la liste des autres joueurs (et ses champs), connecté, le code, l'événement reçu.
    case 'salon':
      return valeur.typeValeur ?? (valeur.operation === 'connecte' ? { genre: 'booleen' } : valeur.operation === 'evenement' ? { genre: 'inconnu' } : valeur.operation === 'joueurs' ? { genre: 'liste', de: { genre: 'inconnu' } } : { genre: 'texte' });
    case 'generaliste':
      switch (valeur.operation) {
        case 'trierDecimaux':
          return { genre: 'liste', de: { genre: 'decimal' } };
        case 'lireXml':
        case 'creerXml':
        case 'premierEnfantXml':
          return { genre: 'elementXml' };
        case 'visionGris':
        case 'visionRedimensionner':
        case 'visionFlou':
        case 'visionBords':
          return IMAGE;
        case 'visionLargeur':
        case 'visionHauteur':
          return { genre: 'nombre', entier: true };
        case 'visionTaches':
          return { genre: 'liste', de: TACHE_VISION };
        case 'visionLignes':
          return { genre: 'liste', de: LIGNE_VISION };
        case 'visionCodesQr':
          return { genre: 'liste', de: CODE_QR_VISION };
        case 'visionPixel':
          return PIXEL_VISION;
        case 'visionMarqueurs':
          return { genre: 'liste', de: MARQUEUR_VISION };
        case 'visionObjets':
          return { genre: 'liste', de: OBJET_VISION };
        case 'visionMouvement':
          return MOUVEMENT_VISION;
        case 'plusGrandeDe': {
          const t = typeDe(valeur.arguments[0]!, contexte);
          return t.genre === 'liste' ? t.de : { genre: 'inconnu' };
        }
        case 'enfantsXml':
        case 'enfantsXmlNom':
          return { genre: 'liste', de: { genre: 'elementXml' } };
        case 'nomXml':
        case 'attributXml':
        case 'texteXml':
        case 'enXml':
          return { genre: 'texte' };
        case 'aAttributXml':
          return { genre: 'booleen' };
        case 'agregatDecimal':
        case 'decimalDuServeur':
        case 'enDecimal':
        case 'additionDecimale':
        case 'soustractionDecimale':
        case 'produitDecimal':
        case 'divisionDecimale':
          return { genre: 'decimal' };
        case 'octetsDuServeur':
        case 'octetsDe':
          return { genre: 'octets' };
        case 'comparerDecimaux':
        case 'comparerOctets':
        case 'comparerDates':
        case 'compterOctets':
        case 'elementOctets':
          return { genre: 'nombre' };
        case 'texteDesOctets':
        case 'formaterDecimal':
          return { genre: 'texte' };
        case 'decouper':
        case 'cles':
          return { genre: 'liste', de: { genre: 'texte' } };
        case 'joindre':
        case 'caracteres':
        case 'sansEspaces':
        case 'enJson':
          return { genre: 'texte' };
        case 'place':
        case 'enNombre':
          return { genre: 'nombre' };
        case 'aLaCle':
          return { genre: 'booleen' };
        default:
          return { genre: 'inconnu' };
      }
    case 'operationTexte':
      return valeur.operation === 'longueur' ? { genre: 'nombre' } : { genre: 'texte' };
    case 'remplacement':
      return { genre: 'texte' };
    case 'appel':
    case 'champDonnee':
    case 'rien':
      return { genre: 'inconnu' };
  }
}

/** « changer client.adresse.rue par v » : la fiche recopiée, le champ visé changé (`{ ...client, adresse: { ...client.adresse, rue: v } }`). */
export function ficheAvec(base: string, champs: string[], valeur: string): string {
  const [premier, ...reste] = champs;
  const nom = camel(premier);
  return `{ ...${base}, ${nom}: ${reste.length > 0 ? ficheAvec(`${base}.${nom}`, reste, valeur) : valeur} }`;
}

/**
 * « a et b », « a ou b » en JavaScript : un « ou » est toujours entre parenthèses
 * (il se lit d'un bloc, même devant « && ( »), un « et » seulement dans un « ou ».
 */
export function combiner(test: TestCombine, ecrire: (t: Test) => string): string {
  const partie = (t: Test): string => {
    if (!estCombine(t)) return ecrire(t);
    const code = combiner(t, ecrire);
    // Un « ou » dans un « ou » se lit sans parenthèses de plus.
    return t.operateur === 'ou' && test.operateur === 'ou' ? code.slice(1, -1) : t.operateur === 'et' && test.operateur === 'ou' ? `(${code})` : code;
  };
  return test.operateur === 'et' ? `${partie(test.gauche)} && ${partie(test.droite)}` : `(${partie(test.gauche)} || ${partie(test.droite)})`;
}

/** Une valeur qui demande des parenthèses dans un calcul (« x / moyenne de notes »). */
export function aParentheser(v: Valeur): boolean {
  return v.type === 'calcul' || v.type === 'hasard' || (v.type === 'agregat' && v.operation === 'moyenne');
}

/**
 * Les calculs sur les nombres et les listes, en JavaScript lisible (le même
 * texte pour le web et le site statique).
 */
export function calculDeListe(
  valeur: Extract<Valeur, { type: 'agregat' | 'arrondi' | 'hasard' | 'champs' }>,
  x: (v: Valeur) => string,
): string {
  const membre = (v: Valeur) => (aParentheser(v) ? `(${x(v)})` : x(v));
  switch (valeur.type) {
    case 'champs':
      return `${membre(valeur.liste)}.map((element) => element.${camel(valeur.champ)})`;
    case 'agregat': {
      const liste = membre(valeur.liste);
      switch (valeur.operation) {
        case 'somme':
          return `${liste}.reduce((somme, n) => somme + n, 0)`;
        // Une liste vide vaut 0, comme sur Apple, Android et Windows (pas « NaN » ni « ∞ »).
        case 'moyenne':
          return `((l) => (l.length ? l.reduce((somme, n) => somme + n, 0) / l.length : 0))(${x(valeur.liste)})`;
        case 'minimum':
          return `((l) => (l.length ? Math.min(...l) : 0))(${x(valeur.liste)})`;
        case 'maximum':
          return `((l) => (l.length ? Math.max(...l) : 0))(${x(valeur.liste)})`;
      }
      break;
    }
    case 'arrondi':
      return `arrondirNombreHumalis(${x(valeur.valeur)}, ${valeur.chiffres ?? 0})`;
    case 'hasard': {
      const min = membre(valeur.minimum);
      return `${min} + Math.floor(Math.random() * (${membre(valeur.maximum)} - ${min} + 1))`;
    }
  }
  return '';
}

/**
 * Les opérations sur les listes (tâche 2), en JavaScript lisible : la
 * liste d'origine n'est jamais changée (`[...liste].sort`).
 */
export function operationDeListe(
  valeur: Extract<Valeur, { type: 'filtre' | 'tri' | 'premier' | 'premiers' }>,
  x: (v: Valeur) => string,
  conditionDe: (test: Test, champs: string[]) => string,
): string {
  const membre = (v: Valeur) => (aParentheser(v) ? `(${x(v)})` : x(v));
  switch (valeur.type) {
    case 'filtre':
      return `${membre(valeur.liste)}.filter((element) => ${conditionDe(valeur.test, valeur.champs)})`;
    case 'premier':
      // « premier de … dont … » : le premier qui vérifie la condition.
      return valeur.liste.type === 'filtre'
        ? `${membre(valeur.liste.liste)}.find((element) => ${conditionDe(valeur.liste.test, valeur.liste.champs)}) ?? null`
        : `${membre(valeur.liste)}[0] ?? null`;
    case 'premiers':
      return `${membre(valeur.liste)}.slice(0, ${x(valeur.nombre)})`;
    case 'tri': {
      // Des nombres sans champ : triés en natif par un tableau typé quand c'est possible (le même résultat).
      if (valeur.genre === 'nombre' && valeur.champ === undefined) return `trierNombresHumalis(${x(valeur.liste)}${valeur.decroissant ? ', true' : ''})`;
      const lu = (nom: string) => (valeur.champ !== undefined ? `${nom}.${camel(valeur.champ)}` : nom);
      const [a, b] = valeur.decroissant ? ['y', 'x'] : ['x', 'y'];
      const comparer = valeur.genre === 'texte' ? `${lu(a)}.localeCompare(${lu(b)}, 'fr')` : `${lu(a)} - ${lu(b)}`;
      return `[...${membre(valeur.liste)}].sort((x, y) => ${comparer})`;
    }
  }
}

/**
 * « trier » une liste de nombres, comme trierNombresHumalis des sites (pour le HTML calculé à la compilation) :
 * un tableau typé trie en natif ; un élément qui n'est pas un nombre, NaN ou -0, et c'est le tri d'avant.
 */
export function trierNombres(liste: unknown[], decroissant: boolean): unknown[] {
  const copie = [...liste];
  const n = copie.length;
  let entiers = true;
  for (let i = 0; i < n; i++) {
    const x = copie[i];
    if (typeof x !== 'number' || x !== x || (x === 0 && 1 / x < 0)) return copie.sort(decroissant ? (x, y) => (y as number) - (x as number) : (x, y) => (x as number) - (y as number));
    if (entiers && (x | 0) !== x) entiers = false;
  }
  const triee = entiers ? new Int32Array(copie as number[]).sort() : new Float64Array(copie as number[]).sort();
  if (decroissant) triee.reverse();
  for (let i = 0; i < n; i++) copie[i] = triee[i];
  return copie;
}

/**
 * « element 3 de nombres », « liste de 10 fois 0 », « racine de x », « reste de a par b », « quotient de a par b »,
 * en JavaScript lisible : les outils elementHumalis, listeHumalis, racineHumalis… de humalis.js (ou humalis/outils).
 * Ils disent l'erreur (hors de la liste, division par zéro) au lieu de rendre « undefined » ou « NaN ».
 */
export function operationDeNombres(valeur: Extract<Valeur, { type: 'element' | 'listeRepetee' | 'operationNombre' }>, x: (v: Valeur) => string): string {
  switch (valeur.type) {
    case 'element':
      // Une position qu'on sait dans la liste (« pour chaque i de 1 a nombre de l », voir ri/positions.ts) : lue directement.
      return positionSure(valeur) ? `${x(valeur.liste)}[${x(valeur.position)} - 1]` : `elementHumalis(${x(valeur.position)}, ${x(valeur.liste)})`;
    case 'listeRepetee':
      return `listeHumalis(${x(valeur.nombre)}, ${x(valeur.valeur)})`;
    case 'operationNombre':
      return valeur.operation === 'racine' ? `racineHumalis(${x(valeur.valeur)})` : `${valeur.operation}Humalis(${x(valeur.valeur)}, ${x(valeur.diviseur!)})`;
  }
}

/**
 * Comment écrire un « {…} » en français : la fonction
 * qui l'habille (`formaterNombre(x)`, `formaterArgent(x, 'FC')`, `accorder(x, 'article')`), ou rien.
 */
export function habillage(p: PartieVariable, langue?: string): ((x: string) => string) | undefined {
  const base = habillageSeul(p, langue);
  const en = langue !== undefined && langue !== 'fr' ? `, '${langue}'` : '';
  return base && p.majuscule ? (x) => `avecMajuscule(${base(x)}${en})` : base;
}

function habillageSeul(p: PartieVariable, langue?: string): ((x: string) => string) | undefined {
  // La langue d'une version (« en ») : le français reste la langue par défaut des fonctions.
  const en = langue !== undefined && langue !== 'fr' ? `, '${langue}'` : '';
  if (p.pluriel) return (x) => `accorder(${x}, ${chaine(p.pluriel!)}${en})`;
  if (p.format === 'date') return (x) => `formaterDate(${x}${en})`;
  if (p.format === 'nombre') return (x) => `formaterNombre(${x}${en})`;
  if (p.format === 'depuis') return (x) => `formaterDepuis(${x}${en})`;
  if (p.format === 'dateLongue') return (x) => `formaterDateLongue(${x}${en})`;
  if (p.format === 'lettres') return (x) => `formaterEnLettres(${x}${en})`;
  if (p.format === 'Ko' || p.format === 'Mo') return (x) => `formaterTaille(${x}, '${p.format}'${en})`;
  if (p.format) return (x) => `formaterArgent(${x}, '${p.format}'${en})`;
  return undefined;
}

/** Les dates (tâche 2), en JavaScript lisible : les outils de humalis/outils.ts ou de humalis.js. */
export function dateEnCode(valeur: Extract<Valeur, { type: 'dateDuJour' | 'dateDecalee' | 'joursEntre' }>, X: (v: Valeur) => string): string {
  if (valeur.type === 'dateDuJour') return valeur.maintenant ? 'maintenant()' : 'dateDuJour()';
  if (valeur.type === 'joursEntre') return `joursEntre(${X(valeur.debut)}, ${X(valeur.fin)})`;
  return `decalerDate(${X(valeur.date)}, ${valeur.signe < 0 ? (/^[\w.]+$/.test(X(valeur.nombre)) ? `-${X(valeur.nombre)}` : `-(${X(valeur.nombre)})`) : X(valeur.nombre)}, '${valeur.unite}')`;
}

/** Le texte (tâche 2), en JavaScript lisible : majuscules, minuscules et longueur, remplacement. */
export function operationDeTexte(
  valeur: Extract<Valeur, { type: 'operationTexte' | 'remplacement' }>,
  x: (v: Valeur) => string,
): string {
  const membre = (v: Valeur) => (aParentheser(v) ? `(${x(v)})` : x(v));
  if (valeur.type === 'remplacement') return `${membre(valeur.dans)}.replaceAll(${x(valeur.cherche)}, ${x(valeur.remplace)})`;
  switch (valeur.operation) {
    case 'majuscules':
      return `${membre(valeur.valeur)}.toLocaleUpperCase('fr')`;
    case 'minuscules':
      return `${membre(valeur.valeur)}.toLocaleLowerCase('fr')`;
    // En caractères Unicode, comme les limites « texte de 2 a 80 caracteres » et toutes les cibles : « 😀 » vaut 1.
    case 'longueur':
      return `Array.from(${x(valeur.valeur)}).length`;
    case 'initiales':
      return `initialesDe(${x(valeur.valeur)})`;
  }
}
