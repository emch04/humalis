/**
 * Les outils IA : ce que les pages et le serveur partagent.
 * - « comme demande » : le schéma JSON tiré d'une donnée du serveur ou d'un type du programme. Il part au service
 *   pour contraindre la réponse, puis le serveur produit vérifie la réponse contre lui (le pack ne valide pas).
 * - « classer … parmi […] » : les listes d'étiquettes, rangées dans le serveur ; une page envoie le numéro de la
 *   sienne, jamais les étiquettes.
 * - « cherchable par le sens » : les champs dont le serveur range les plongements.
 */
import type { DeclarationType, Donnee, Programme, TypeAnnote, TypeChamp } from '../parser/ast.js';
import { simplifier } from './elements.js';

/** Le sous-ensemble de JSON Schema que Humalis écrit, et que le serveur produit sait vérifier. */
export type SchemaIa =
  | { type: 'string'; minLength?: number; maxLength?: number; format?: 'date' | 'email' | 'uri'; enum?: string[] }
  | { type: 'number' | 'integer'; minimum?: number; maximum?: number }
  | { type: 'boolean' }
  | { type: 'null' }
  | { type: 'array'; items: SchemaIa; minItems?: number; maxItems?: number }
  | { type: 'object'; properties: Record<string, SchemaIa>; required: string[]; additionalProperties: false }
  | { anyOf: SchemaIa[] };

/** Les étiquettes d'un « classer » : au plus 50, chacune de 1 à 100 caractères. */
export const ETIQUETTES_MAX = 50;
/** « les N plus proches » : N va de 1 à 100. */
export const PROCHES_MAX = 100;

const PHRASE_CHAMPS = 'Une IA remplit des textes, des nombres, des booléens, des dates, des choix et des listes.';

/** Le nom d'un genre de champ, pour un message. */
function genreLisible(type: TypeChamp): string {
  if (type.genre === 'texte' && type.image) return 'image';
  if (type.genre === 'donnee') return `fiche de ${type.nom}`;
  if (type.genre === 'fiche') return 'tuple';
  return type.genre;
}

/** Le schéma d'un champ de donnée ; sinon, la raison du refus. */
function schemaDuChamp(champ: Donnee['champs'][number], type: TypeChamp = champ.type): SchemaIa | string {
  const b = champ.bornes;
  switch (type.genre) {
    case 'texte': {
      if (type.image) return genreLisible(type);
      const s: Extract<SchemaIa, { type: 'string' }> = { type: 'string' };
      if (b?.parmi?.length) s.enum = [...b.parmi];
      const min = Math.max(b?.longueurMin ?? 0, champ.nonVide ? 1 : 0);
      if (min > 0) s.minLength = min;
      if (b?.longueurMax !== undefined) s.maxLength = b.longueurMax;
      if (b?.format === 'email') s.format = 'email';
      if (b?.format === 'adresse_web') s.format = 'uri';
      return s;
    }
    case 'nombre': {
      const s: Extract<SchemaIa, { type: 'number' | 'integer' }> = { type: b?.entier ? 'integer' : 'number' };
      if (b?.min !== undefined) s.minimum = b.min;
      if (b?.max !== undefined) s.maximum = b.max;
      return s;
    }
    case 'booleen':
      return { type: 'boolean' };
    case 'date':
      return { type: 'string', format: 'date' };
    case 'liste': {
      const items = schemaDuChamp({ ...champ, bornes: undefined, nonVide: false }, type.de);
      if (typeof items === 'string') return `liste de ${items}`;
      const s: Extract<SchemaIa, { type: 'array' }> = { type: 'array', items };
      if (champ.nonVide) s.minItems = 1;
      if (b?.elementsMax !== undefined) s.maxItems = b.elementsMax;
      return s;
    }
    default:
      return genreLisible(type);
  }
}

/** Les champs qu'écrit le serveur lui-même : la réponse de l'IA ne les porte pas. */
const ecritParLeServeur = (champ: Donnee['champs'][number]) => champ.regle?.genre === 'groupe' || champ.regle?.genre === 'nombreDe' || champ.regle?.genre === 'somme';

/** Le schéma d'une donnée du serveur. */
export function schemaDeDonnee(donnee: Donnee): { schema: SchemaIa } | { erreur: string } {
  const properties: Record<string, SchemaIa> = {};
  for (const champ of donnee.champs.filter((c) => !ecritParLeServeur(c))) {
    const s = schemaDuChamp(champ);
    if (typeof s === 'string') return { erreur: `« comme ${donnee.nom} » : le champ « ${champ.nom} » (${s}) ne peut pas être rempli par une IA. ${PHRASE_CHAMPS}` };
    properties[champ.nom] = s;
  }
  return { schema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } };
}

/** Le schéma d'un type déclaré en haut du fichier (« type commande_lue : »). */
export function schemaDeType(declaration: DeclarationType, types: ReadonlyMap<string, DeclarationType>, vus = new Set<string>()): { schema: SchemaIa } | { erreur: string } {
  if (declaration.formes?.length || declaration.sortes?.length) return { erreur: `« comme ${declaration.nom} » : un type à plusieurs formes, ou pour toutes les sortes, ne peut pas être rempli par une IA. ${PHRASE_CHAMPS}` };
  const suivis = new Set([...vus, declaration.nom]);
  const annote = (t: TypeAnnote): SchemaIa | string => {
    let s: SchemaIa | string;
    switch (t.genre) {
      case 'texte':
        s = { type: 'string' };
        break;
      case 'nombre': {
        const n: Extract<SchemaIa, { type: 'number' | 'integer' }> = { type: t.entier ? 'integer' : 'number' };
        if (t.bornes) {
          n.minimum = t.bornes.min;
          n.maximum = t.bornes.max;
        }
        s = n;
        break;
      }
      case 'booleen':
        s = { type: 'boolean' };
        break;
      case 'date':
        s = { type: 'string', format: 'date' };
        break;
      case 'liste': {
        const items = annote(t.de);
        s = typeof items === 'string' ? `liste de ${items}` : { type: 'array', items };
        break;
      }
      case 'nomme': {
        const autre = types.get(t.nom);
        if (!autre || t.arguments?.length) {
          s = t.nom;
          break;
        }
        if (suivis.has(autre.nom)) {
          s = `${autre.nom}, qui se contient lui-même`;
          break;
        }
        const imbrique = schemaDeType(autre, types, suivis);
        if ('erreur' in imbrique) return imbrique.erreur;
        s = imbrique.schema;
        break;
      }
      default:
        s = t.genre;
    }
    if (typeof s !== 'string' && t.ouRien) s = { anyOf: [s, { type: 'null' }] };
    return s;
  };
  const properties: Record<string, SchemaIa> = {};
  for (const champ of declaration.champs) {
    const s = annote(champ.type);
    // Un message déjà complet, venu d'un type imbriqué.
    if (typeof s === 'string' && s.startsWith('« comme ')) return { erreur: s };
    if (typeof s === 'string') return { erreur: `« comme ${declaration.nom} » : le champ « ${champ.nom} » (${s}) ne peut pas être rempli par une IA. ${PHRASE_CHAMPS}` };
    properties[champ.nom] = s;
  }
  return { schema: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false } };
}

/**
 * « comme X » : le schéma de la donnée X (du serveur qui a l'IA) ou du type X ; sinon, le message de refus (avec les
 * données connues et une proposition, que l'appelant ajoute).
 */
export function formeIa(nom: string, donnees: readonly Donnee[], types: readonly DeclarationType[]): { schema: SchemaIa; genre: 'donnee' | 'type' } | { erreur: string } | undefined {
  const donnee = donnees.find((d) => d.nom === nom && !d.comptes && !d.reponseSeule);
  if (donnee) {
    const r = schemaDeDonnee(donnee);
    return 'erreur' in r ? r : { schema: r.schema, genre: 'donnee' };
  }
  const declaration = types.find((t) => t.nom === nom);
  if (declaration) {
    const r = schemaDeType(declaration, new Map(types.map((t) => [t.nom, t])));
    return 'erreur' in r ? r : { schema: r.schema, genre: 'type' };
  }
  return undefined;
}

/** Les étiquettes d'un « classer » : un message si la liste ne convient pas. */
export function refusEtiquettes(etiquettes: readonly string[]): string | undefined {
  if (etiquettes.length < 2) return '« classer … parmi » attend au moins deux étiquettes : classer avis.texte parmi ["content", "neutre", "mecontent"] dans humeur';
  if (etiquettes.length > ETIQUETTES_MAX) return `« classer … parmi » : au plus ${ETIQUETTES_MAX} étiquettes (ici ${etiquettes.length}).`;
  if (etiquettes.some((e) => e.trim() === '')) return '« classer … parmi » : une étiquette ne peut pas être vide.';
  const longue = etiquettes.find((e) => e.length > 100);
  if (longue !== undefined) return `« classer … parmi » : une étiquette tient en 100 caractères au plus (« ${longue.slice(0, 20)}… »).`;
  const vues = new Set<string>();
  for (const e of etiquettes) {
    if (vues.has(e)) return `« classer … parmi » : l’étiquette « ${e} » est écrite deux fois.`;
    vues.add(e);
  }
  return undefined;
}

/** « les N plus proches » : un message si N n'est pas un entier de 1 à 100. */
export function refusNombreProches(nombre: number): string | undefined {
  return Number.isInteger(nombre) && nombre >= 1 && nombre <= PROCHES_MAX ? undefined : `« les ${nombre} plus proches » : le nombre va de 1 à ${PROCHES_MAX}.`;
}

/** « … parmi article » : un message si la donnée n'existe pas ou n'a pas de champ cherchable. */
export function refusDonneeProches(nombre: number, nom: string, donnees: readonly Donnee[]): string | undefined {
  const donnee = donnees.find((d) => d.nom === nom && !d.comptes);
  if (!donnee) return `« les ${nombre} plus proches … parmi ${nom} » : la donnée « ${nom} » n’existe pas. Données : ${donnees.filter((d) => !d.comptes && !d.reponseSeule).map((d) => d.nom).join(', ') || 'aucune'}.`;
  if (!donnee.champs.some((c) => c.sens)) return `« les ${nombre} plus proches … parmi ${nom} » : la donnée « ${nom} » n’a pas de champ « texte cherchable par le sens ».`;
  return undefined;
}

/** « cherchable par le sens » sur un champ qui n'est pas un texte. */
export function refusChampSens(champ: Donnee['champs'][number]): string | undefined {
  if (!champ.sens) return undefined;
  if (champ.type.genre === 'texte' && !champ.type.image) return undefined;
  const genre = champ.type.genre === 'texte' ? 'une image' : `un ${genreLisible(champ.type)}`;
  return `« cherchable par le sens » se met sur un champ texte : « ${champ.nom} » est ${genre}.`;
}

/** Les champs cherchables d'une donnée. */
export const champsSens = (donnee: Donnee): string[] => donnee.champs.filter((c) => c.sens).map((c) => c.nom);

/** Les outils IA du programme, dans l'ordre de lecture : les formes demandées et les listes d'étiquettes (sans doublon). */
export function outilsIaDuProgramme(programme: Pick<Programme, 'pages' | 'serveurs' | 'composants'>): { formes: string[]; etiquettes: string[][]; imagesPages: boolean } {
  const formes: string[] = [];
  let imagesPages = false;
  let dansLesPages = false;
  const etiquettes: string[][] = [];
  const cles = new Set<string>();
  const vus = new Set<object>();
  const visiter = (objet: unknown): void => {
    if (!objet || typeof objet !== 'object' || vus.has(objet)) return;
    vus.add(objet);
    const o = objet as { type?: string; comme?: string; etiquettes?: string[] };
    if (o.type === 'DemandeIa' && typeof o.comme === 'string' && !formes.includes(o.comme)) formes.push(o.comme);
    if (o.type === 'DemandeIa' && dansLesPages && (o as { image?: unknown }).image !== undefined) imagesPages = true;
    if (o.type === 'ClassementIa' && Array.isArray(o.etiquettes)) {
      const cle = JSON.stringify(o.etiquettes);
      if (!cles.has(cle)) {
        cles.add(cle);
        etiquettes.push([...o.etiquettes]);
      }
    }
    for (const v of Object.values(objet)) visiter(v);
  };
  visiter(programme.serveurs);
  dansLesPages = true;
  visiter(programme.pages);
  visiter(programme.composants);
  return { formes, etiquettes, imagesPages };
}

/** Le numéro d'une liste d'étiquettes parmi celles du programme. */
export const numeroEtiquettes = (toutes: readonly string[][], etiquettes: readonly string[]): number => toutes.findIndex((e) => JSON.stringify(e) === JSON.stringify(etiquettes));

/** La route qui liste une donnée (la première qui a « … peut lire donnee »), pour « les N plus proches » d'une page. */
export function routeQuiLit(serveur: { routes: { adresse: string; chemin?: string; regles: { donnee: string; actions: string[]; parIdentifiant?: boolean }[] }[] }, donnee: string): string | undefined {
  // « … peut lire article par identifiant » ne permet pas de lister : la recherche ne passe pas par elle.
  const route = serveur.routes.find((r) => r.regles.some((x) => simplifier(x.donnee) === simplifier(donnee) && x.actions.includes('lire') && !x.parIdentifiant));
  return route ? (route.chemin ?? route.adresse) : undefined;
}
