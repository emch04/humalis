/**
 * L'analyse des tableaux de données (zone « données et analyse »). Chaque valeur qui rend un tableau reçoit son schéma
 * (le nom et le type de chaque colonne), connu à la compilation : par un type écrit (« (tableau de vente) »), sinon par
 * le fichier lu à la compilation (src/donnees/schema.ts). Les colonnes inconnues, les calculs qui ne se traduisent pas
 * et les jointures ambiguës sont refusés ici, avec la ligne et un message en français.
 */
import type { AccesChamp, Expression, TableauDonnees, Test } from '../parser/ast.js';
import type { CalculNomme, OperationTableau } from '../parser/tableaux.js';
import { BOOLEEN, DECIMAL, INCONNU, NOMBRE, NOMBRE_ENTIER, TEXTE, decrireType, estConnu, type TypeValeur } from './types.js';
import { MELANGE_DECIMAL, nombreEcritEnDecimal } from './decimaux-octets.js';

/**
 * Le type d'une colonne : un texte, un nombre (entier ou non), un décimal exact (« decimal » : chaque chiffre gardé,
 * DECIMAL dans DuckDB), un booléen, une date (AAAA-MM-JJ).
 */
export type TypeColonne = 'texte' | 'nombre' | 'entier' | 'decimal' | 'booleen' | 'date';

/** Une colonne : son nom en Humalis, son type, et son nom dans le fichier quand il diffère (« Prix TTC »). */
export interface ColonneTableau {
  nom: string;
  type: TypeColonne;
  source?: string;
}

/** Le schéma d'une valeur qui rend un tableau ; `dynamique` : un tableau croisé, dont les colonnes viennent des données. */
export interface SchemaTableau {
  colonnes: ColonneTableau[];
  dynamique?: true;
}

/** Ce que la compilation sait d'un fichier lu : son format, ses options et ses colonnes. */
export interface FichierTableau {
  format: 'csv' | 'json' | 'parquet';
  separateur?: string;
  virguleDecimale?: true;
  sansEntete?: true;
  colonnes: ColonneTableau[];
}

/** Une lecture d'un tableau qui rend autre chose qu'un tableau. */
export type LectureTableau =
  /** « nombre de t » : le nombre de lignes. */
  | { genre: 'nombre' }
  /** « t.prix » : la colonne, en liste. */
  | { genre: 'colonne'; colonne: ColonneTableau }
  /** « somme de t.prix », « mediane de t.prix » : un calcul sur la colonne, les manques ignorés. */
  | { genre: 'agregat'; operation: OperationAgregat; colonne: ColonneTableau }
  /** « resume de t : » sans « regroupe par » : sa seule ligne, lue comme une fiche. */
  | { genre: 'fiche' }
  /** « en liste de t » : les lignes, en liste de fiches. */
  | { genre: 'liste' }
  /** « nombre de manquants de t.c ». */
  | { genre: 'manquants'; colonne: ColonneTableau }
  /** « colonnes de t » : les colonnes, connues à la compilation. */
  | { genre: 'colonnes' };

export type OperationAgregat = 'somme' | 'moyenne' | 'minimum' | 'maximum' | 'mediane' | 'ecartType' | 'nombre';

/** Ce que l'analyse range pour la construction de la RI. */
export interface InfoTableaux {
  schemas: Map<Expression, SchemaTableau>;
  /** « pour chaque ligne dans t » : les colonnes du tableau parcouru. */
  boucles: Map<object, ColonneTableau[]>;
  lectures: Map<Expression, LectureTableau>;
  fichiers: Map<Expression, FichierTableau | undefined>;
}

export const infoTableauxVide = (): InfoTableaux => ({ schemas: new Map(), boucles: new Map(), lectures: new Map(), fichiers: new Map() });

/** Ce dont l'analyse des tableaux a besoin de l'analyseur. */
export interface HoteTableaux {
  erreur(message: string, ligne: number): void;
  typeDe(expression: Expression): TypeValeur;
  /** Le type d'une expression lue sur chaque ligne : les colonnes s'y lisent par leur nom. */
  typeDansLaLigne(expression: Expression, colonnes: ColonneTableau[]): TypeValeur;
  /** Une condition lue sur chaque ligne. */
  testDansLaLigne(test: Test, colonnes: ColonneTableau[]): void;
  /** Le type d'une variable visible, sans erreur si elle n'existe pas. */
  typeDuNom(nom: string): TypeValeur | undefined;
  /** Vrai pendant l'analyse d'une expression lue sur chaque ligne d'un tableau. */
  dansUneLigne(): boolean;
  /** Le type écrit de la case qui reçoit cette valeur (« variable ventes (tableau de vente) = … »). */
  attendu(expression: Expression): TypeValeur | undefined;
  info: InfoTableaux;
}

// ─── Les conversions entre colonnes et types ──────────────────────────────────

export function typeDeColonne(type: TypeColonne): TypeValeur {
  return type === 'entier' ? NOMBRE_ENTIER : type === 'nombre' ? NOMBRE : type === 'decimal' ? DECIMAL : type === 'booleen' ? BOOLEEN : TEXTE;
}

/** La fiche d'une ligne : un champ par colonne (une date est un texte marqué comme date). */
export function ficheDesColonnes(colonnes: ColonneTableau[]): TypeValeur {
  return { genre: 'fiche', champs: colonnes.map((c) => ({ nom: c.nom, type: typeDeColonne(c.type), ...(c.type === 'date' ? { date: true as const } : {}) })) };
}

export const typeTableau = (colonnes: ColonneTableau[]): TypeValeur => ({ genre: 'tableau', de: ficheDesColonnes(colonnes) });

/** Les colonnes d'une fiche (un type déclaré, une liste de fiches) ; undefined si un champ ne peut pas être une colonne. */
function colonnesDeFiche(type: TypeValeur, refus: (message: string) => void): ColonneTableau[] | undefined {
  if (type.genre !== 'fiche' || type.tuple || type.formes) {
    refus(`les lignes d'un tableau sont des fiches (un type avec des champs) ; ici, ${decrireType(type)}.`);
    return undefined;
  }
  const colonnes: ColonneTableau[] = [];
  for (const champ of type.champs) {
    const t = champ.type;
    const colonne = colonneDuType(t, champ.date === true);
    if (!colonne) {
      refus(`la colonne « ${champ.nom} » est ${decrireType(t)} : une colonne de tableau est un texte, un nombre, un nombre entier, un décimal, un booléen ou une date.`);
      return undefined;
    }
    colonnes.push({ nom: champ.nom, type: colonne });
  }
  return colonnes;
}

/** Le type d'une colonne déduit d'un type de valeur (le résultat d'un calcul), ou undefined. */
function colonneDuType(type: TypeValeur, date: boolean): TypeColonne | undefined {
  if (date) return 'date';
  if (type.genre === 'texte') return 'texte';
  if (type.genre === 'booleen') return 'booleen';
  if (type.genre === 'nombre') return type.entier ? 'entier' : 'nombre';
  if (type.genre === 'decimal') return 'decimal';
  return undefined;
}

const NOMS_TYPES: Record<TypeColonne, string> = { texte: 'texte', nombre: 'nombre', entier: 'nombre entier', decimal: 'decimal', booleen: 'booleen', date: 'date' };

/** Vrai pour une colonne de nombres : un nombre, un nombre entier ou un décimal. */
const estNumerique = (type: TypeColonne) => type === 'nombre' || type === 'entier' || type === 'decimal';

/** La médiane et l'écart type d'un décimal ne sont pas exacts : comme sur une liste de décimaux, on convertit d'abord. */
const refusDecimal = (operation: OperationAgregat, nom: string) =>
  `« ${operation === 'mediane' ? 'mediane de' : 'ecart type de'} » ne se calcule pas exactement : « ${nom} » est une colonne décimale. Convertissez-la d'abord (avec colonne ${nom}_nombre = en nombre de ${nom}).`;
export const nomDuType = (type: TypeColonne) => NOMS_TYPES[type];

// ─── L'analyse ────────────────────────────────────────────────────────────────

/** Le schéma d'un tableau déjà analysé, ou undefined (et une erreur) si la valeur n'en est pas un. */
function schemaDe(hote: HoteTableaux, expression: Expression, mot: string): SchemaTableau | undefined {
  const type = hote.typeDe(expression);
  if (type.genre !== 'tableau') {
    if (estConnu(type)) hote.erreur(`${mot} s'applique à un tableau de données ; ici, ${decrireType(type)}.`, expression.ligne);
    return undefined;
  }
  return schemaSource(hote, expression, type);
}

/** Le schéma d'un tableau lu comme source (une variable, un paramètre) : retenu pour la construction de la RI. */
function schemaSource(hote: HoteTableaux, expression: Expression, type: Extract<TypeValeur, { genre: 'tableau' }>): SchemaTableau | undefined {
  const schema = hote.info.schemas.get(expression) ?? schemaDuType(type);
  if (schema && !hote.info.schemas.has(expression)) hote.info.schemas.set(expression, schema);
  return schema;
}

/** Le schéma tiré du type (une variable, un paramètre « (tableau de vente) »). */
function schemaDuType(type: Extract<TypeValeur, { genre: 'tableau' }>): SchemaTableau | undefined {
  if (type.de.genre !== 'fiche') return undefined;
  const colonnes = colonnesDeFiche(type.de, () => undefined);
  // Un tableau croisé rangé dans une variable garde sa marque : ses colonnes viennent des données.
  return colonnes ? { colonnes, ...(type.croise ? { dynamique: true as const } : {}) } : undefined;
}

/** Un schéma connu pour une valeur d'un tableau (variable ou paramètre) : celui de sa valeur, sinon celui de son type. */
export function schemaConnu(info: InfoTableaux, expression: Expression, type: TypeValeur): SchemaTableau | undefined {
  return info.schemas.get(expression) ?? (type.genre === 'tableau' ? schemaDuType(type) : undefined);
}

function colonneDe(hote: HoteTableaux, schema: SchemaTableau, nom: string, ligne: number): ColonneTableau | undefined {
  const colonne = schema.colonnes.find((c) => c.nom === nom);
  if (!colonne) {
    const proches = schema.colonnes.map((c) => c.nom);
    hote.erreur(`le tableau n'a pas de colonne « ${nom} ». Colonnes : ${proches.join(', ')}.`, ligne);
  }
  return colonne;
}

function retenir(hote: HoteTableaux, expression: Expression, schema: SchemaTableau): TypeValeur {
  hote.info.schemas.set(expression, schema);
  return typeTableau(schema.colonnes);
}

function refuserSiCroise(hote: HoteTableaux, schema: SchemaTableau, mot: string, ligne: number): boolean {
  if (!schema.dynamique) return false;
  hote.erreur(`${mot} : les colonnes d'un tableau croisé viennent des données, elles ne sont pas connues à la compilation. Un tableau croisé se montre, s'écrit ou se trace.`, ligne);
  return true;
}

/** « dont », « trier … par … », « les n premiers de » sur un tableau : le même schéma. */
export function analyserListeDeTableau(
  hote: HoteTableaux,
  expression: Extract<Expression, { type: 'Filtre' | 'Tri' | 'Premiers' | 'Premier' | 'Groupement' }>,
  type: Extract<TypeValeur, { genre: 'tableau' }>,
): TypeValeur {
  const schema = schemaSource(hote, expression.liste, type);
  if (!schema) return type;
  const mot = { Filtre: '« dont »', Tri: '« trier »', Premiers: '« les … premiers de »', Premier: '« premier de »', Groupement: '« grouper »' }[expression.type];
  if (refuserSiCroise(hote, schema, mot, expression.ligne)) return INCONNU;
  switch (expression.type) {
    case 'Filtre':
      hote.testDansLaLigne(expression.test, schema.colonnes);
      verifierLigne(hote, expression.test, schema.colonnes, false);
      return retenir(hote, expression, schema);
    case 'Tri': {
      if (expression.champ === undefined) {
        hote.erreur('« trier » un tableau dit par quelle colonne : trier ventes par prix (puis par …).', expression.ligne);
        return type;
      }
      for (const cle of [expression.champ, ...(expression.puis ?? []).map((p) => p.champ)]) colonneDe(hote, schema, cle, expression.ligne);
      return retenir(hote, expression, schema);
    }
    // « les 10 premiers de » : la grammaire n'y accepte qu'un nombre écrit.
    case 'Premiers':
      return retenir(hote, expression, schema);
    case 'Premier':
      hote.erreur('« premier de » lit une liste ; pour un tableau, écrivez « les 1 premiers de t », ou « en liste de (les 1 premiers de t) ».', expression.ligne);
      return INCONNU;
    case 'Groupement':
      hote.erreur('pour regrouper un tableau, écrivez un résumé : resume de t : (puis calcul … = somme de … et regroupe par …).', expression.ligne);
      return INCONNU;
  }
}

/** « nombre de t » ; « t.prix » ; « somme de t.prix » et les autres calculs sur une colonne. */
export function analyserLectureDeTableau(hote: HoteTableaux, expression: Expression, type: TypeValeur): TypeValeur | undefined {
  if (expression.type === 'Compte' && type.genre === 'tableau') {
    schemaSource(hote, expression.liste, type);
    hote.info.lectures.set(expression, { genre: 'nombre' });
    return NOMBRE_ENTIER;
  }
  return undefined;
}

/** « t.prix » sur un tableau : la colonne, en liste. */
export function analyserColonneDeTableau(hote: HoteTableaux, acces: AccesChamp, type: Extract<TypeValeur, { genre: 'tableau' }>): TypeValeur {
  const schema = schemaSource(hote, acces.objet, type);
  if (!schema) return { genre: 'liste', de: INCONNU };
  if (refuserSiCroise(hote, schema, `« .${acces.champ} »`, acces.ligne)) return INCONNU;
  const colonne = colonneDe(hote, schema, acces.champ, acces.ligne);
  if (!colonne) return { genre: 'liste', de: INCONNU };
  hote.info.lectures.set(acces, { genre: 'colonne', colonne });
  return { genre: 'liste', de: typeDeColonne(colonne.type) };
}

/** « somme de t.prix », « mediane de t.prix » : le calcul se fait sur la colonne, les manques ignorés. */
export function analyserAgregatDeColonne(hote: HoteTableaux, expression: Expression, operation: OperationAgregat, colonne: Expression): TypeValeur | undefined {
  const lecture = hote.info.lectures.get(colonne);
  if (lecture?.genre !== 'colonne') return undefined;
  const type = lecture.colonne.type;
  if (operation !== 'minimum' && operation !== 'maximum' && !estNumerique(type)) {
    hote.erreur(`ce calcul se fait sur une colonne de nombres ; « ${lecture.colonne.nom} » est une colonne de type ${nomDuType(type)}.`, expression.ligne);
    return NOMBRE;
  }
  if (type === 'decimal' && (operation === 'mediane' || operation === 'ecartType')) {
    hote.erreur(refusDecimal(operation, lecture.colonne.nom), expression.ligne);
    return NOMBRE;
  }
  hote.info.lectures.set(expression, { genre: 'agregat', operation, colonne: lecture.colonne });
  if (type === 'decimal') return DECIMAL;
  if ((operation === 'minimum' || operation === 'maximum') && type !== 'nombre' && type !== 'entier') return typeDeColonne(type);
  return (operation === 'somme' || operation === 'minimum' || operation === 'maximum') && type === 'entier' ? NOMBRE_ENTIER : NOMBRE;
}

/** Les phrases propres aux tableaux. */
export function analyserOperationTableau(hote: HoteTableaux, e: OperationTableau): TypeValeur {
  const ligne = e.ligne;
  switch (e.operation) {
    case 'lire':
      return lireTableau(hote, e);
    case 'enTableau': {
      const type = hote.typeDe(e.source);
      if (!estConnu(type)) return INCONNU;
      if (type.genre !== 'liste' || !estConnu(type.de)) {
        hote.erreur(`« en tableau de » attend une liste de fiches ; ici, ${decrireType(type)}.`, ligne);
        return INCONNU;
      }
      const colonnes = colonnesDeFiche(type.de, (m) => hote.erreur(m, ligne));
      return colonnes ? retenir(hote, e, { colonnes }) : INCONNU;
    }
    case 'enListe': {
      const schema = schemaDe(hote, e.source, '« en liste de »');
      if (!schema) return INCONNU;
      if (refuserSiCroise(hote, schema, '« en liste de »', ligne)) return INCONNU;
      hote.info.lectures.set(e, { genre: 'liste' });
      return { genre: 'liste', de: ficheDesColonnes(schema.colonnes) };
    }
    case 'colonnesDe': {
      const schema = schemaDe(hote, e.source, '« colonnes de »');
      if (!schema) return INCONNU;
      if (refuserSiCroise(hote, schema, '« colonnes de »', ligne)) return INCONNU;
      hote.info.lectures.set(e, { genre: 'colonnes' });
      return { genre: 'liste', de: { genre: 'fiche', champs: [{ nom: 'nom', type: TEXTE }, { nom: 'type', type: TEXTE }] } };
    }
    case 'manquants': {
      const type = hote.typeDe(e.source);
      const lecture = hote.info.lectures.get(e.source);
      if (lecture?.genre !== 'colonne') {
        if (estConnu(type)) hote.erreur('« nombre de manquants de » lit une colonne d’un tableau : nombre de manquants de ventes.remise', ligne);
        return NOMBRE_ENTIER;
      }
      hote.info.lectures.set(e, { genre: 'manquants', colonne: lecture.colonne });
      return NOMBRE_ENTIER;
    }
    case 'colonnes':
    case 'sansColonnes': {
      const schema = schemaDe(hote, e.source, e.operation === 'colonnes' ? '« colonnes … de »' : '« sans la colonne »');
      if (!schema || refuserSiCroise(hote, schema, '« colonnes »', ligne)) return INCONNU;
      const noms = e.noms ?? [];
      const choisies = noms.map((n) => colonneDe(hote, schema, n, ligne)).filter((c): c is ColonneTableau => c !== undefined);
      if (choisies.length !== noms.length) return INCONNU;
      const colonnes = e.operation === 'colonnes' ? choisies : schema.colonnes.filter((c) => !noms.includes(c.nom));
      if (!colonnes.length) {
        hote.erreur('un tableau garde au moins une colonne.', ligne);
        return INCONNU;
      }
      return retenir(hote, e, { colonnes });
    }
    case 'renommer': {
      const schema = schemaDe(hote, e.source, '« a la place de »');
      if (!schema || refuserSiCroise(hote, schema, '« a la place de »', ligne)) return INCONNU;
      const [nouveau, ancien] = e.noms as [string, string];
      const colonne = colonneDe(hote, schema, ancien, ligne);
      if (!colonne) return INCONNU;
      if (schema.colonnes.some((c) => c.nom === nouveau)) {
        hote.erreur(`le tableau a déjà une colonne « ${nouveau} ».`, ligne);
        return INCONNU;
      }
      return retenir(hote, e, { colonnes: schema.colonnes.map((c) => (c.nom === ancien ? { nom: nouveau, type: c.type } : c)) });
    }
    case 'avecColonnes': {
      const schema = schemaDe(hote, e.source, '« avec colonne »');
      if (!schema || refuserSiCroise(hote, schema, '« avec colonne »', ligne)) return INCONNU;
      // Chaque colonne calculée se lit dans les suivantes (« avec colonne total = … et colonne net = total * 2 »).
      // Les lignes voisines (« cumul de », « rang par »…) ne se lisent que là.
      let colonnes = schema.colonnes;
      for (const calcul of e.calculs ?? []) {
        fenetresPermises++;
        let type: TypeColonne | undefined;
        try {
          type = colonneCalculee(hote, calcul, colonnes);
        } finally {
          fenetresPermises--;
        }
        if (!type) return INCONNU;
        colonnes = [...colonnes.filter((c) => c.nom !== calcul.nom), { nom: calcul.nom, type }];
      }
      return retenir(hote, e, { colonnes });
    }
    case 'sansManquants': {
      const schema = schemaDe(hote, e.source, '« sans manquants »');
      if (!schema || refuserSiCroise(hote, schema, '« sans manquants »', ligne)) return INCONNU;
      for (const nom of e.noms ?? []) colonneDe(hote, schema, nom, ligne);
      return retenir(hote, e, schema);
    }
    case 'remplir': {
      const schema = schemaDe(hote, e.source, '« en remplissant les manquants »');
      if (!schema || refuserSiCroise(hote, schema, '« en remplissant les manquants »', ligne)) return INCONNU;
      const colonne = colonneDe(hote, schema, e.noms![0]!, ligne);
      // « en remplissant les manquants de prix par 0 » : pour une colonne décimale, 0 est un décimal.
      const decimal = colonne?.type === 'decimal' ? nombreEcritEnDecimal(e.autre!) : undefined;
      if (decimal) e.autre = decimal;
      const type = hote.typeDe(e.autre!);
      if (colonne && estConnu(type)) {
        const voulu = typeDeColonne(colonne.type);
        const va = voulu.genre === type.genre;
        if (!va) hote.erreur(`la colonne « ${colonne.nom} » est de type ${nomDuType(colonne.type)} : ses manques se remplissent par une valeur de ce type, et non ${decrireType(type)}.`, ligne);
      }
      return retenir(hote, e, schema);
    }
    case 'resume':
      return resume(hote, e);
    case 'compter': {
      const schema = schemaDe(hote, e.source, '« compter … par »');
      if (!schema || refuserSiCroise(hote, schema, '« compter … par »', ligne)) return INCONNU;
      const colonne = colonneDe(hote, schema, e.noms![0]!, ligne);
      if (!colonne) return INCONNU;
      const nom = colonne.nom === 'combien' ? 'nombre' : 'combien';
      return retenir(hote, e, { colonnes: [{ nom: colonne.nom, type: colonne.type }, { nom, type: 'entier' }] });
    }
    case 'joindre':
      return joindre(hote, e);
    case 'statistiques': {
      const schema = schemaDe(hote, e.source, '« statistiques de »');
      if (!schema || refuserSiCroise(hote, schema, '« statistiques de »', ligne)) return INCONNU;
      if (!schema.colonnes.some((c) => estNumerique(c.type))) {
        hote.erreur('« statistiques de » résume les colonnes de nombres, et ce tableau n’en a pas.', ligne);
        return INCONNU;
      }
      return retenir(hote, e, { colonnes: [
        { nom: 'colonne', type: 'texte' }, { nom: 'nombre', type: 'entier' }, { nom: 'manquants', type: 'entier' },
        ...['minimum', 'maximum', 'moyenne', 'ecart_type', 'premier_quartile', 'mediane', 'troisieme_quartile'].map((nom) => ({ nom, type: 'nombre' as const })),
      ] });
    }
    case 'croise':
      return croise(hote, e);
    case 'fenetre':
      return fenetre(hote, e);
    case 'sql':
      return requeteSql(hote, e);
    case 'debutPeriode': {
      if (hote.dansUneLigne()) {
        const date = hote.typeDe(e.source);
        if (estConnu(date) && date.genre !== 'texte') hote.erreur(`« debut de … de » lit une date ; ici, ${decrireType(date)}.`, ligne);
        return TEXTE;
      }
      // Hors d'une ligne de tableau : pas encore (les autres cibles n'ont pas cette phrase).
      hote.erreur(`« debut de ${e.noms![0] === 'annee' ? "l'annee" : e.noms![0]} de » s'emploie pour l'instant dans un tableau : regroupe par debut de mois de date_vente, avec colonne mois = debut de mois de date_vente.`, ligne);
      return TEXTE;
    }
  }
}

function lireTableau(hote: HoteTableaux, e: OperationTableau): TypeValeur {
  const chemin = hote.typeDe(e.source);
  // Un fichier choisi dans une page (« fichier "…" dans choisi ») se lit sur l'appareil, sans quitter la page.
  const choisi = estConnu(chemin) && chemin.genre === 'fiche' && ['nom', 'taille', 'type', 'apercu'].every((n) => chemin.champs.some((c) => c.nom === n));
  if (estConnu(chemin) && chemin.genre !== 'texte' && !choisi) {
    hote.erreur(`« lire tableau » attend le chemin du fichier (un texte) ; ici, ${decrireType(chemin)}.`, e.ligne);
    return INCONNU;
  }
  const attendu = hote.attendu(e);
  if (e.lu && 'illisible' in e.lu) {
    hote.erreur(e.lu.illisible, e.ligne);
    return INCONNU;
  }
  const lu = e.lu;
  hote.info.fichiers.set(e, lu);
  if (attendu?.genre === 'tableau' && estConnu(attendu.de)) {
    const colonnes = colonnesDeFiche(attendu.de, (m) => hote.erreur(m, e.ligne));
    if (!colonnes) return INCONNU;
    // Le fichier présent à la compilation donne le nom de chaque colonne dans le fichier ; sinon, le nom du champ.
    const avecSources = colonnes.map((c) => {
      const trouvee = lu?.colonnes.find((l) => l.nom === c.nom);
      return trouvee?.source ? { ...c, source: trouvee.source } : c;
    });
    if (lu) {
      const absentes = colonnes.filter((c) => !lu.colonnes.some((l) => l.nom === c.nom));
      if (absentes.length) hote.erreur(`le fichier n'a pas de colonne « ${absentes[0]!.nom} ». Colonnes du fichier : ${lu.colonnes.map((c) => c.nom).join(', ')}.`, e.ligne);
      hote.info.fichiers.set(e, { ...lu, colonnes: avecSources });
    }
    return retenir(hote, e, { colonnes: avecSources });
  }
  if (!lu) {
    if (e.source.type === 'Chaine') {
      hote.erreur('ce fichier n’a pas pu être lu à la compilation (il n’est pas à côté du fichier Humalis) : donnez la forme de ses lignes avec un type (type vente : … puis variable ventes (tableau de vente) = lire tableau "…").', e.ligne);
    } else {
      hote.erreur(choisi
        ? 'un fichier choisi n’est connu qu’à l’exécution : donnez la forme de ses lignes avec un type (calcul ventes (tableau de vente) = lire tableau choisi).'
        : 'le chemin de ce fichier n’est connu qu’à l’exécution : donnez la forme de ses lignes avec un type (variable ventes (tableau de vente) = lire tableau chemin).', e.ligne);
    }
    return INCONNU;
  }
  return retenir(hote, e, { colonnes: lu.colonnes });
}

/** Le nom d'une clé de regroupement : la colonne, ou le nom de la partie de date (« mois », « debut_de_mois »). */
export function nomDeCle(expression: Expression): string | undefined {
  if (expression.type === 'Reference') return expression.nom;
  if (expression.type === 'OperationGeneraliste') {
    return ({ annee: 'annee', mois: 'mois', jourDuMois: 'jour_du_mois', jourDeLaSemaine: 'jour_de_la_semaine' } as Record<string, string>)[expression.operation];
  }
  if (expression.type === 'OperationTableau' && expression.operation === 'debutPeriode') {
    return ({ semaine: 'debut_de_semaine', mois: 'debut_de_mois', annee: 'debut_d_annee' } as Record<string, string>)[expression.noms![0]!];
  }
  return undefined;
}

/** Une clé de regroupement : son nom et son type. */
function cle(hote: HoteTableaux, expression: Expression, colonnes: ColonneTableau[]): ColonneTableau | undefined {
  const nom = nomDeCle(expression);
  if (!nom) {
    hote.erreur('une clé de regroupement est une colonne, ou une partie de date (annee de d, mois de d, debut de mois de d…).', expression.ligne);
    return undefined;
  }
  const type = colonneCalculee(hote, { nom, valeur: expression, ligne: expression.ligne }, colonnes);
  return type ? { nom, type } : undefined;
}

function resume(hote: HoteTableaux, e: OperationTableau): TypeValeur {
  const schema = schemaDe(hote, e.source, '« resume de »');
  if (!schema || refuserSiCroise(hote, schema, '« resume de »', e.ligne)) return INCONNU;
  const sortie: ColonneTableau[] = [];
  for (const expression of e.cles ?? []) {
    const c = cle(hote, expression, schema.colonnes);
    if (!c) return INCONNU;
    if (sortie.some((s) => s.nom === c.nom)) {
      hote.erreur(`la clé « ${c.nom} » est écrite deux fois dans « regroupe par ».`, expression.ligne);
      return INCONNU;
    }
    sortie.push(c);
  }
  const nomSource = e.source.type === 'Reference' ? e.source.nom : undefined;
  for (const calcul of e.calculs ?? []) {
    if (sortie.some((s) => s.nom === calcul.nom)) {
      hote.erreur(`« ${calcul.nom} » nomme déjà une clé du résumé : choisissez un autre nom.`, calcul.ligne);
      return INCONNU;
    }
    const type = calculDeResume(hote, calcul.valeur, schema.colonnes, nomSource);
    if (!type) return INCONNU;
    sortie.push({ nom: calcul.nom, type });
  }
  hote.info.schemas.set(e, { colonnes: sortie });
  if (!e.cles?.length) {
    // Sans « regroupe par » : une seule ligne, lue comme une fiche (« total.chiffre »).
    hote.info.lectures.set(e, { genre: 'fiche' });
    return ficheDesColonnes(sortie);
  }
  return typeTableau(sortie);
}

/** Le type d'un calcul de résumé (« somme de quantite * prix », « (somme de a) / (nombre de t) »). */
function calculDeResume(hote: HoteTableaux, expression: Expression, colonnes: ColonneTableau[], nomSource: string | undefined): TypeColonne | undefined {
  const ligne = expression.ligne;
  const agregat = (operation: OperationAgregat, argument: Expression): TypeColonne | undefined => {
    if (operation === 'nombre') {
      // « nombre de ventes » : les lignes du groupe ; « nombre de remise » : les valeurs présentes de la colonne.
      if (argument.type === 'Reference') return 'entier';
      hote.erreur(`« nombre de » compte les lignes du groupe (nombre de ${nomSource ?? 'ventes'}) ou les valeurs présentes d'une colonne (nombre de remise).`, ligne);
      return undefined;
    }
    const type = colonneCalculee(hote, { nom: operation, valeur: argument, ligne }, colonnes);
    if (!type) return undefined;
    if (operation === 'minimum' || operation === 'maximum') return type;
    if (!estNumerique(type)) {
      hote.erreur(`ce calcul se fait sur des nombres ; ici, des valeurs de type ${nomDuType(type)}.`, ligne);
      return undefined;
    }
    if (type === 'decimal') {
      if (operation === 'mediane' || operation === 'ecartType') {
        hote.erreur(refusDecimal(operation, argument.type === 'Reference' ? argument.nom : 'la valeur'), ligne);
        return undefined;
      }
      return 'decimal';
    }
    return operation === 'somme' && type === 'entier' ? 'entier' : 'nombre';
  };
  switch (expression.type) {
    case 'Agregat':
      return agregat(expression.operation, expression.liste);
    case 'Compte':
      return agregat('nombre', expression.liste);
    case 'OperationGeneraliste':
      if (expression.operation === 'mediane' || expression.operation === 'ecartType') return agregat(expression.operation, expression.arguments[0]!);
      break;
    case 'Calcul': {
      // Comme partout : un nombre écrit à côté d'un décimal devient un décimal ; sinon, on ne mélange pas.
      const decimalA = (cote: 'gauche' | 'droite') => {
        const decimal = nombreEcritEnDecimal(expression[cote]);
        if (decimal) expression[cote] = decimal;
      };
      let gauche = calculDeResume(hote, expression.gauche, colonnes, nomSource);
      let droite = calculDeResume(hote, expression.droite, colonnes, nomSource);
      if (!gauche || !droite) return undefined;
      if (gauche === 'decimal' && expression.droite.type === 'Nombre') {
        decimalA('droite');
        droite = 'decimal';
      } else if (droite === 'decimal' && expression.gauche.type === 'Nombre') {
        decimalA('gauche');
        gauche = 'decimal';
      }
      if (gauche === 'decimal' || droite === 'decimal') {
        if (gauche !== droite) {
          hote.erreur(MELANGE_DECIMAL, ligne);
          return undefined;
        }
        return 'decimal';
      }
      return expression.operateur !== '/' && gauche === 'entier' && droite === 'entier' ? 'entier' : 'nombre';
    }
    case 'Nombre':
      return Number.isInteger(expression.valeur) ? 'entier' : 'nombre';
    // « arrondi de (somme de total) a 2 chiffres » : un calcul de résumé, arrondi.
    case 'Arrondi': {
      const type = calculDeResume(hote, expression.valeur, colonnes, nomSource);
      if (!type) return undefined;
      if (type !== 'nombre' && type !== 'entier') {
        hote.erreur(`« arrondi de » arrondit un nombre ; ici, des valeurs de type ${nomDuType(type)}${type === 'decimal' ? ' (convertissez avec en nombre de)' : ''}.`, ligne);
        return undefined;
      }
      return 'nombre';
    }
    default:
      break;
  }
  if (contientColonne(expression, colonnes)) {
    hote.erreur('dans un résumé, une colonne se lit dans un calcul : somme de prix, moyenne de prix, minimum de date_vente, nombre de ventes…', ligne);
    return undefined;
  }
  // Une valeur du programme, la même pour chaque groupe.
  const type = hote.typeDe(expression);
  return colonneDuType(type, false) ?? 'nombre';
}

/** Le type d'une colonne calculée (« avec colonne total = quantite * prix »), ou undefined avec une erreur. */
function colonneCalculee(hote: HoteTableaux, calcul: CalculNomme, colonnes: ColonneTableau[]): TypeColonne | undefined {
  if (!verifierLigne(hote, calcul.valeur, colonnes, true)) return undefined;
  const type = hote.typeDansLaLigne(calcul.valeur, colonnes);
  const date = estDate(calcul.valeur, colonnes);
  const colonne = colonneDuType(type, date);
  if (!colonne) {
    if (estConnu(type)) hote.erreur(`la colonne « ${calcul.nom} » serait ${decrireType(type)} : une colonne est un texte, un nombre, un booléen ou une date.`, calcul.ligne);
    else hote.erreur(`le type de la colonne « ${calcul.nom} » n'a pas pu être déduit de son calcul.`, calcul.ligne);
    return undefined;
  }
  return colonne;
}

/**
 * « requete sql : » : le compilateur ne lit pas le SQL ; le type écrit donne les colonnes du résultat, les tableaux du
 * programme nommés dans le SQL y sont visibles, et chaque « {…} » est une valeur du programme.
 */
function requeteSql(hote: HoteTableaux, e: OperationTableau): TypeValeur {
  for (const p of e.parametres ?? []) {
    const type = hote.typeDe(p);
    if (estConnu(type) && type.genre !== 'texte' && type.genre !== 'nombre' && type.genre !== 'decimal' && type.genre !== 'booleen') {
      hote.erreur(`une valeur passée à une requête SQL est un texte, un nombre, un décimal ou un booléen ; ici, ${decrireType(type)}.`, e.ligne);
      return INCONNU;
    }
  }
  // Les tableaux du programme que le SQL nomme : chacun devient une table de la requête.
  const tables: Expression[] = [];
  for (const nom of e.noms ?? []) {
    const type = hote.typeDuNom(nom);
    if (type?.genre !== 'tableau') continue;
    const reference: Expression = { type: 'Reference', nom, ligne: e.ligne };
    hote.typeDe(reference);
    if (!schemaSource(hote, reference, type)) continue;
    tables.push(reference);
  }
  e.tables = tables;
  const attendu = hote.attendu(e);
  if (attendu?.genre !== 'tableau' || !estConnu(attendu.de)) {
    hote.erreur('le compilateur ne lit pas le SQL : donnez la forme des lignes du résultat avec un type (variable bilan (tableau de bilan_region) = requete sql :).', e.ligne);
    return INCONNU;
  }
  const colonnes = colonnesDeFiche(attendu.de, (m) => hote.erreur(m, e.ligne));
  return colonnes ? retenir(hote, e, { colonnes }) : INCONNU;
}

/** Plus que zéro pendant l'analyse d'une colonne calculée, où les lignes voisines se lisent. */
let fenetresPermises = 0;

const NOMS_FENETRES: Record<string, string> = { cumul: '« cumul de »', rang: '« rang par »', precedent: '« precedent de »', suivant: '« suivant de »', moyenneGlissante: '« moyenne glissante de »' };

/** « cumul de prix », « rang par prix decroissant », « precedent de prix »… : sur la ligne et ses voisines. */
function fenetre(hote: HoteTableaux, e: OperationTableau): TypeValeur {
  const sorte = e.noms![0]!;
  const mot = NOMS_FENETRES[sorte]!;
  if (!hote.dansUneLigne() || fenetresPermises === 0) {
    hote.erreur(`${mot} lit les lignes voisines : il s'emploie dans une colonne calculée (avec colonne cumul = cumul de prix), après un tri.`, e.ligne);
    return NOMBRE;
  }
  const type = hote.typeDe(e.source);
  for (const cle of e.cles ?? []) hote.typeDe(cle);
  if ((sorte === 'cumul' || sorte === 'moyenneGlissante') && estConnu(type) && type.genre !== 'nombre' && type.genre !== 'decimal') {
    hote.erreur(`${mot} se calcule sur des nombres ; ici, ${decrireType(type)}.`, e.ligne);
    return NOMBRE;
  }
  if (sorte === 'moyenneGlissante') {
    const n = e.autre!.type === 'Nombre' ? e.autre!.valeur : 0;
    if (!Number.isInteger(n) || n < 1) {
      hote.erreur('une moyenne glissante se calcule sur un nombre entier de lignes, au moins 1 : sur 7 lignes.', e.ligne);
      return NOMBRE;
    }
    return type.genre === 'decimal' ? DECIMAL : NOMBRE;
  }
  if (sorte === 'rang') return NOMBRE_ENTIER;
  // « cumul de » garde le type : un cumul d'entiers est un entier, un cumul de décimaux un décimal.
  return type;
}

/** Vrai si l'expression rend une date (une colonne date, un début de période). */
function estDate(expression: Expression, colonnes: ColonneTableau[]): boolean {
  if (expression.type === 'Reference') return colonnes.find((c) => c.nom === expression.nom)?.type === 'date';
  if (expression.type === 'OperationTableau' && expression.operation === 'debutPeriode') return true;
  if (expression.type === 'OperationTableau' && expression.operation === 'fenetre' && (expression.noms![0] === 'precedent' || expression.noms![0] === 'suivant')) return estDate(expression.source, colonnes);
  if (expression.type === 'DateDecalee') return estDate(expression.date, colonnes) || expression.date.type === 'DateDuJour';
  return false;
}

/** Vrai si l'expression lit une colonne (un nom de colonne, sans guillemets). */
export function contientColonne(expression: Expression | Test | undefined, colonnes: ColonneTableau[]): boolean {
  let trouve = false;
  parcourir(expression, (e) => {
    if (e.type === 'Reference' && colonnes.some((c) => c.nom === e.nom)) trouve = true;
  });
  return trouve;
}

/** Les expressions d'une expression ou d'une condition, en profondeur. */
function parcourir(racine: unknown, voir: (e: Expression) => void): void {
  const vus = new Set<unknown>();
  const visiter = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) {
      noeud.forEach(visiter);
      return;
    }
    const objet = noeud as Record<string, unknown>;
    if (typeof objet.type === 'string') voir(objet as unknown as Expression);
    for (const [cle, valeur] of Object.entries(objet)) if (cle !== 'ligne') visiter(valeur);
  };
  visiter(racine);
}

/** Les calculs qui se traduisent sur une ligne de tableau (SQL et exécuteur de repli). */
const GENERALISTES_PERMIS = new Set(['annee', 'mois', 'jourDuMois', 'jourDeLaSemaine', 'valeurAbsolue', 'arrondiInferieur', 'arrondiSuperieur', 'puissance', 'enDecimal', 'enNombre']);

/**
 * Vrai si chaque partie d'une expression de ligne qui lit une colonne se traduit (calculs, comparaisons, parties de
 * date, arrondis, majuscules…). Une partie sans colonne est une valeur du programme, passée telle quelle.
 */
function verifierLigne(hote: HoteTableaux, racine: Expression | Test, colonnes: ColonneTableau[], valeur: boolean): boolean {
  let bon = true;
  const refuser = (quoi: string, ligne: number) => {
    if (bon) hote.erreur(`${quoi} ne se calcule pas encore sur une ligne de tableau. Sur une ligne, on écrit des calculs (+ - * /), des comparaisons, arrondi de, valeur absolue de, majuscules de, minuscules de, longueur de, annee de, mois de, debut de mois de…`, ligne);
    bon = false;
  };
  const voir = (e: Expression | Test): void => {
    if (!bon) return;
    if ('type' in e && (e.type === 'Comparaison' || e.type === 'Combinaison')) {
      const t = e as Test & Record<string, unknown>;
      for (const cote of ['gauche', 'droite'] as const) if (t[cote]) voir(t[cote] as Expression);
      return;
    }
    const expression = e as Expression;
    if (!contientColonne(expression, colonnes)) return;
    switch (expression.type) {
      case 'Reference':
      case 'Nombre':
      case 'Booleen':
        return;
      case 'Calcul':
        voir(expression.gauche);
        voir(expression.droite);
        return;
      case 'Arrondi':
        voir(expression.valeur);
        return;
      case 'OperationTexte':
        if (expression.operation === 'initiales') return refuser('« initiales de »', expression.ligne);
        voir(expression.valeur);
        return;
      case 'OperationNombre':
        voir(expression.valeur);
        if (expression.diviseur) voir(expression.diviseur);
        return;
      case 'OperationGeneraliste': {
        if (!GENERALISTES_PERMIS.has(expression.operation)) return refuser('ce calcul', expression.ligne);
        // « en decimal de quantite » : exact pour un nombre entier ; un nombre à virgule n'a pas de chiffres exacts.
        const conversion = expression.operation === 'enDecimal' || expression.operation === 'enNombre' ? hote.typeDansLaLigne(expression.arguments[0]!, colonnes) : undefined;
        if (expression.operation === 'enDecimal' && conversion && estConnu(conversion) && conversion.genre !== 'decimal' && !(conversion.genre === 'nombre' && conversion.entier)) {
          hote.erreur(`sur une ligne de tableau, « en decimal de » convertit un nombre entier ; ${decrireType(conversion)} n'a pas de chiffres exacts. Lisez plutôt la colonne en décimal (prix : decimal dans le type des lignes).`, expression.ligne);
          bon = false;
          return;
        }
        if (expression.operation === 'enNombre' && conversion && estConnu(conversion) && conversion.genre !== 'decimal' && conversion.genre !== 'nombre') return refuser('« en nombre de » sur un texte', expression.ligne);
        expression.arguments.forEach(voir);
        return;
      }
      case 'OperationTableau':
        if (expression.operation !== 'debutPeriode' && expression.operation !== 'fenetre') return refuser('cette phrase', expression.ligne);
        voir(expression.source);
        for (const cle of expression.cles ?? []) voir(cle);
        return;
      case 'TestValeur':
        voir(expression.test as Test);
        return;
      case 'DateDecalee':
        if (expression.unite === 'heures' || expression.unite === 'minutes') return refuser('un décalage en heures ou en minutes', expression.ligne);
        voir(expression.date);
        voir(expression.nombre);
        return;
      default:
        return refuser(valeur ? 'ce calcul' : 'cette condition', expression.ligne);
    }
  };
  voir(racine);
  return bon;
}

function joindre(hote: HoteTableaux, e: OperationTableau): TypeValeur {
  const gauche = schemaDe(hote, e.source, '« joindre »');
  const droite = schemaDe(hote, e.autre!, '« joindre »');
  if (!gauche || !droite) return INCONNU;
  if (refuserSiCroise(hote, gauche, '« joindre »', e.ligne) || refuserSiCroise(hote, droite, '« joindre »', e.ligne)) return INCONNU;
  const paires: [ColonneTableau, ColonneTableau][] = [];
  if (e.relie) {
    const a = colonneDe(hote, gauche, e.relie[0], e.ligne);
    const b = colonneDe(hote, droite, e.relie[1], e.ligne);
    if (!a || !b) return INCONNU;
    paires.push([a, b]);
  } else {
    for (const nom of e.noms ?? []) {
      const a = gauche.colonnes.find((c) => c.nom === nom);
      const b = droite.colonnes.find((c) => c.nom === nom);
      if (!a || !b) {
        hote.erreur(`pour joindre par « ${nom} », les deux tableaux ont une colonne de ce nom (${!a ? 'le premier' : 'le second'} n'en a pas). Sinon : en reliant a.x avec b.y.`, e.ligne);
        return INCONNU;
      }
      paires.push([a, b]);
    }
  }
  for (const [a, b] of paires) {
    const famille = (t: TypeColonne) => (t === 'entier' ? 'nombre' : t);
    if (famille(a.type) !== famille(b.type)) {
      hote.erreur(`« ${a.nom} » (${nomDuType(a.type)}) et « ${b.nom} » (${nomDuType(b.type)}) ne sont pas du même type : on ne relie que des valeurs comparables.`, e.ligne);
      return INCONNU;
    }
  }
  // « par » : la clé ne paraît qu'une fois ; « en reliant » : les deux colonnes restent.
  const clesDroite = e.relie ? new Set<string>() : new Set(paires.map(([, b]) => b.nom));
  const restes = droite.colonnes.filter((c) => !clesDroite.has(c.nom));
  const doublon = restes.find((c) => gauche.colonnes.some((g) => g.nom === c.nom));
  if (doublon) {
    hote.erreur(`les deux tableaux ont une colonne « ${doublon.nom} » : renommez l'une d'elles avant de joindre (avec la colonne ${doublon.nom}_2 a la place de ${doublon.nom}), ou retirez-la (sans la colonne ${doublon.nom}).`, e.ligne);
    return INCONNU;
  }
  const colonnes = [...gauche.colonnes.map((c) => ({ nom: c.nom, type: c.type })), ...restes.map((c) => ({ nom: c.nom, type: c.type }))];
  return retenir(hote, e, { colonnes });
}

function croise(hote: HoteTableaux, e: OperationTableau): TypeValeur {
  const schema = schemaDe(hote, e.source, '« tableau croise de »');
  if (!schema || refuserSiCroise(hote, schema, '« tableau croise de »', e.ligne)) return INCONNU;
  const lignes = cle(hote, e.cles![0]!, schema.colonnes);
  const colonnes = cle(hote, e.cles![1]!, schema.colonnes);
  if (!lignes || !colonnes) return INCONNU;
  const nomSource = e.source.type === 'Reference' ? e.source.nom : undefined;
  const type = calculDeResume(hote, e.calcul!, schema.colonnes, nomSource);
  if (!type) return INCONNU;
  hote.info.schemas.set(e, { colonnes: [lignes, colonnes, { nom: 'valeur', type }], dynamique: true });
  return { genre: 'tableau', de: ficheDesColonnes([lignes]), croise: true };
}

/** « tableau bilan par 50 » : la valeur montrée est un tableau de données (un tableau croisé aussi : il se montre). */
export function analyserTableauMontre(hote: HoteTableaux, element: TableauDonnees, dansEvenement: boolean): void {
  if (dansEvenement) {
    hote.erreur('« tableau … » montre les lignes d’un tableau dans la page ; dans un événement, rangez le tableau dans une variable de la page, puis montrez-la.', element.ligne);
    return;
  }
  schemaDe(hote, element.valeur, '« tableau … par »');
}
