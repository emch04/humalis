/**
 * Les colonnes d'un fichier de données, lues à la compilation (« lire tableau "ventes.csv" ») : le compilateur décide
 * ici le format, le séparateur, la virgule décimale, le nom et le type de chaque colonne. Le programme produit reçoit ces
 * choix tels quels : DuckDB et l'exécuteur de repli lisent donc le fichier de la même façon.
 *
 * - CSV : les 20 000 premières lignes (au plus 4 Mo) ; le séparateur le plus fréquent de l'en-tête (« ; », « , »,
 *   tabulation) ; avec « ; », les nombres à virgule (12,5) sont des nombres (Excel en français).
 * - JSON : un tableau d'objets, ou un objet par ligne (.jsonl, .ndjson).
 * - Parquet : le schéma rangé à la fin du fichier (métadonnées Thrift compactes), lu sans bibliothèque.
 */
import type { ColonneTableau, FichierTableau, TypeColonne } from '../analyse/tableaux.js';

/** Combien d'octets lire au début d'un CSV ou d'un JSON pour en déduire les colonnes. */
export const OCTETS_ECHANTILLON = 4 * 1024 * 1024;
const LIGNES_ECHANTILLON = 20_000;

export interface OptionsLecture {
  separateur?: string;
  virguleDecimale?: true;
  sansEntete?: true;
}

/** Le format d'un fichier, d'après son extension ; undefined s'il n'est pas reconnu. */
export function formatDuChemin(chemin: string): FichierTableau['format'] | undefined {
  const bas = chemin.toLowerCase();
  if (bas.endsWith('.csv') || bas.endsWith('.tsv') || bas.endsWith('.txt')) return 'csv';
  if (bas.endsWith('.parquet')) return 'parquet';
  if (bas.endsWith('.json') || bas.endsWith('.jsonl') || bas.endsWith('.ndjson')) return 'json';
  return undefined;
}

/** Un nom de colonne en nom Humalis : minuscules, sans accent, des « _ » à la place du reste (« Prix TTC (€) » → prix_ttc). */
export function nomDeColonne(brut: string, rang: number, pris: Set<string>): string {
  let nom = brut.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae')
    .replace(/[^a-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
  if (!nom) nom = `colonne_${rang}`;
  if (/^[0-9]/.test(nom)) nom = `c_${nom}`;
  let unique = nom;
  for (let n = 2; pris.has(unique); n++) unique = `${nom}_${n}`;
  pris.add(unique);
  return unique;
}

// ─── CSV ──────────────────────────────────────────────────────────────────────

/** Le séparateur d'un CSV : le plus fréquent de la première ligne, hors guillemets (« ; » d'abord à égalité). */
export function devinerSeparateur(premiereLigne: string): string {
  const comptes = new Map<string, number>([[';', 0], [',', 0], ['\t', 0], ['|', 0]]);
  let dansGuillemets = false;
  for (const c of premiereLigne) {
    if (c === '"') dansGuillemets = !dansGuillemets;
    else if (!dansGuillemets && comptes.has(c)) comptes.set(c, comptes.get(c)! + 1);
  }
  let meilleur = ';';
  for (const [c, n] of comptes) if (n > comptes.get(meilleur)!) meilleur = c;
  return comptes.get(meilleur)! > 0 ? meilleur : ',';
}

/** Les cases d'un CSV, ligne par ligne (guillemets doublés, retours à la ligne dans les guillemets) ; au plus `maximum` lignes. */
export function decouperCsv(texte: string, separateur: string, maximum = Infinity): string[][] {
  const lignes: string[][] = [];
  let ligne: string[] = [];
  let caseLue = '';
  let dansGuillemets = false;
  let i = texte.charCodeAt(0) === 0xfeff ? 1 : 0;
  for (; i < texte.length && lignes.length < maximum; i++) {
    const c = texte[i]!;
    if (dansGuillemets) {
      if (c === '"' && texte[i + 1] === '"') { caseLue += '"'; i++; }
      else if (c === '"') dansGuillemets = false;
      else caseLue += c;
    } else if (c === '"' && caseLue === '') dansGuillemets = true;
    else if (c === separateur) { ligne.push(caseLue); caseLue = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(caseLue);
      caseLue = '';
      if (!(ligne.length === 1 && ligne[0] === '')) lignes.push(ligne);
      ligne = [];
    } else caseLue += c;
  }
  if (lignes.length < maximum && (caseLue !== '' || ligne.length)) {
    ligne.push(caseLue);
    lignes.push(ligne);
  }
  return lignes;
}

const ENTIER = /^[+-]?[0-9]+$/;
const DATE = /^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const BOOLEENS = new Set(['true', 'false']);

/** Une vraie date AAAA-MM-JJ (le 30 février n'en est pas une : DuckDB la refuserait). */
function estUneDate(texte: string): boolean {
  if (!DATE.test(texte)) return false;
  const date = new Date(Date.UTC(Number(texte.slice(0, 4)), Number(texte.slice(5, 7)) - 1, Number(texte.slice(8, 10))));
  return date.toISOString().slice(0, 10) === texte;
}

/** Le type d'une colonne d'après ses cases (les cases vides sont des manques et ne comptent pas). */
export function typeDesCases(cases: string[], virguleDecimale: boolean): TypeColonne {
  const nombre = virguleDecimale ? /^[+-]?[0-9]+(,[0-9]+)?([eE][+-]?[0-9]+)?$/ : /^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?$/;
  let entier = true;
  let estNombre = true;
  let date = true;
  let booleen = true;
  let vues = 0;
  for (const brute of cases) {
    const c = brute.trim();
    if (c === '') continue;
    vues++;
    if (entier && !(ENTIER.test(c) && Number.isSafeInteger(Number(c)))) entier = false;
    if (estNombre && !nombre.test(c)) estNombre = false;
    if (date && !estUneDate(c)) date = false;
    if (booleen && !BOOLEENS.has(c.toLowerCase())) booleen = false;
    if (!entier && !estNombre && !date && !booleen) return 'texte';
  }
  if (!vues) return 'texte';
  return entier ? 'entier' : estNombre ? 'nombre' : date ? 'date' : booleen ? 'booleen' : 'texte';
}

/** Les colonnes d'un CSV, d'après son début. */
export function schemaCsv(debut: string, options: OptionsLecture, complet: boolean): FichierTableau {
  // Sans le fichier entier, la dernière ligne est peut-être coupée : on l'écarte.
  const texte = complet ? debut : debut.slice(0, Math.max(debut.lastIndexOf('\n'), 0));
  const premiere = texte.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  const separateur = options.separateur ?? devinerSeparateur(premiere);
  const virguleDecimale = options.virguleDecimale === true || separateur === ';';
  const lignes = decouperCsv(texte, separateur, LIGNES_ECHANTILLON + 1);
  if (!lignes.length) throw new Error('le fichier est vide : il lui faut au moins une ligne d’en-tête.');
  const entete = options.sansEntete ? lignes[0]!.map((_, i) => `colonne_${i + 1}`) : lignes[0]!;
  const donnees = options.sansEntete ? lignes : lignes.slice(1);
  const pris = new Set<string>();
  const colonnes: ColonneTableau[] = entete.map((brut, i) => {
    const nom = nomDeColonne(brut, i + 1, pris);
    const type = typeDesCases(donnees.map((l) => l[i] ?? ''), virguleDecimale);
    return { nom, type, ...(nom !== brut ? { source: brut } : {}) };
  });
  return {
    format: 'csv',
    separateur,
    ...(virguleDecimale ? { virguleDecimale: true as const } : {}),
    ...(options.sansEntete ? { sansEntete: true as const } : {}),
    colonnes,
  };
}

// ─── JSON ─────────────────────────────────────────────────────────────────────

/** Les colonnes d'un JSON : un tableau d'objets, ou un objet par ligne. */
export function schemaJson(texte: string, parLignes: boolean, complet: boolean): FichierTableau {
  let objets: unknown[];
  if (parLignes) {
    const lignes = texte.split(/\r?\n/).filter((l) => l.trim());
    if (!complet) lignes.pop();
    objets = lignes.slice(0, LIGNES_ECHANTILLON).map((l) => JSON.parse(l));
  } else {
    if (!complet) throw new Error('le fichier JSON dépasse 4 Mo : écrivez-le avec un objet par ligne (.jsonl), ou donnez la forme de ses lignes avec un type.');
    const valeur = JSON.parse(texte.replace(/^﻿/, ''));
    if (!Array.isArray(valeur)) throw new Error('un fichier JSON de tableau est une liste d’objets : [{"nom": "…", "prix": 12}, …].');
    objets = valeur.slice(0, LIGNES_ECHANTILLON);
  }
  const types = new Map<string, Set<string>>();
  for (const objet of objets) {
    if (objet === null || typeof objet !== 'object' || Array.isArray(objet)) throw new Error('chaque ligne d’un tableau JSON est un objet : {"nom": "…", "prix": 12}.');
    for (const [cle, valeur] of Object.entries(objet)) {
      if (!types.has(cle)) types.set(cle, new Set());
      if (valeur === null) continue;
      if (typeof valeur === 'object') throw new Error(`la colonne « ${cle} » contient des valeurs imbriquées (listes ou objets) : un tableau lit pour l’instant des textes, des nombres, des booléens et des dates.`);
      types.get(cle)!.add(typeof valeur === 'number' ? (Number.isInteger(valeur) ? 'entier' : 'nombre') : typeof valeur === 'boolean' ? 'booleen' : estUneDate(valeur as string) ? 'date' : 'texte');
    }
  }
  const pris = new Set<string>();
  const colonnes: ColonneTableau[] = [...types].map(([cle, vus], i) => {
    const nom = nomDeColonne(cle, i + 1, pris);
    const type: TypeColonne = vus.size === 0 ? 'texte' : vus.size === 1 ? ([...vus][0] as TypeColonne) : [...vus].every((v) => v === 'entier' || v === 'nombre') ? 'nombre' : 'texte';
    return { nom, type, ...(nom !== cle ? { source: cle } : {}) };
  });
  if (!colonnes.length) throw new Error('le fichier JSON ne contient aucune ligne : impossible d’en déduire les colonnes (donnez la forme des lignes avec un type).');
  return { format: 'json', colonnes };
}

// ─── Parquet ──────────────────────────────────────────────────────────────────

const LIMITE_METADONNEES_PARQUET = 16 * 1024 * 1024;
const LIMITE_PROFONDEUR_THRIFT = 64;

/**
 * Les colonnes d'un Parquet, d'après sa fin : « …métadonnées, longueur (4 octets), PAR1 ». Les métadonnées sont une
 * structure Thrift compacte (FileMetaData) dont seul le schéma (champ 2) est lu.
 */
export function schemaParquet(fin: Uint8Array): FichierTableau | { manque: number } {
  const n = fin.length;
  if (n < 12 || String.fromCharCode(...fin.subarray(n - 4)) !== 'PAR1') throw new Error('ce n’est pas un fichier Parquet (il ne finit pas par « PAR1 »).');
  const longueur = (fin[n - 8]! | (fin[n - 7]! << 8) | (fin[n - 6]! << 16) | (fin[n - 5]! << 24)) >>> 0;
  if (longueur < 1 || longueur > LIMITE_METADONNEES_PARQUET) throw new Error('la taille des métadonnées du fichier Parquet est invalide.');
  if (longueur + 8 > n) return { manque: longueur + 8 };
  const lecteur = new LecteurThrift(fin.subarray(n - 8 - longueur, n - 8));
  const elements = lecteur.schema();
  if (!elements.length) throw new Error('le schéma du fichier Parquet est vide.');
  // Le premier élément est la racine ; on lit ses enfants directs, sans structure imbriquée.
  const racine = elements[0]!;
  const enfants = elements.slice(1);
  if (racine.enfants !== enfants.length || enfants.some((e) => e.enfants)) throw new Error('ce fichier Parquet a des colonnes imbriquées (listes ou structures) : un tableau lit pour l’instant des colonnes simples.');
  const pris = new Set<string>();
  const colonnes = enfants.map((e, i) => {
    const nom = nomDeColonne(e.nom, i + 1, pris);
    return { nom, type: typeParquet(e), ...(nom !== e.nom ? { source: e.nom } : {}) };
  });
  return { format: 'parquet', colonnes };
}

interface ElementSchema {
  nom: string;
  type?: number;
  enfants?: number;
  converti?: number;
  logique?: number;
}

/** Les types physiques (0 BOOLEAN, 1 INT32, 2 INT64, 3 INT96, 4 FLOAT, 5 DOUBLE, 6 BYTE_ARRAY, 7 FIXED_LEN_BYTE_ARRAY). */
function typeParquet(e: ElementSchema): TypeColonne {
  // Types logiques (champ 10, union) : 1 STRING, 6 DATE, 5 DECIMAL ; types convertis : 0 UTF8, 6 DATE, 5 DECIMAL.
  if (e.logique === 6 || e.converti === 6) return 'date';
  if (e.logique === 1 || e.converti === 0) return 'texte';
  // Un DECIMAL(p, s) (l'export d'une base de données, d'un tableur) : une colonne décimale, chaque chiffre gardé.
  if (e.logique === 5 || e.converti === 5) return 'decimal';
  switch (e.type) {
    case 0: return 'booleen';
    case 1:
    case 2: return 'entier';
    case 4:
    case 5: return 'nombre';
    case 6: return 'texte';
    default:
      throw new Error(`la colonne « ${e.nom} » a un type Parquet que les tableaux ne lisent pas encore (horodatage, octets fixes…).`);
  }
}

/** Un lecteur du protocole Thrift compact, juste ce qu'il faut pour le schéma de FileMetaData. */
class LecteurThrift {
  private position = 0;
  private profondeur = 0;
  private etapes = 0;
  constructor(private readonly octets: Uint8Array) {}

  private compterEtape(): void {
    if (++this.etapes > this.octets.length * 4 + 1024) throw new Error('les métadonnées du fichier Parquet sont trop complexes.');
  }

  private octet(): number {
    if (this.position >= this.octets.length) throw new Error('les métadonnées du fichier Parquet sont coupées.');
    return this.octets[this.position++]!;
  }

  private varint(): number {
    let resultat = 0;
    let decalage = 0;
    for (;;) {
      const b = this.octet();
      resultat += (b & 0x7f) * 2 ** decalage;
      if (!(b & 0x80)) return resultat;
      decalage += 7;
      if (decalage > 63) throw new Error('un entier des métadonnées Parquet est mal formé.');
    }
  }

  private zigzag(): number {
    const n = this.varint();
    return n % 2 ? -(n + 1) / 2 : n / 2;
  }

  private binaire(): Uint8Array {
    const n = this.varint();
    if (n < 0 || n > this.octets.length - this.position) throw new Error('les métadonnées du fichier Parquet sont coupées.');
    const debut = this.position;
    this.position += n;
    return this.octets.subarray(debut, this.position);
  }

  /** Les champs d'une structure : pour chacun, `lire` reçoit son numéro et son type compact ; il le lit ou le saute. */
  private structure(lire: (champ: number, type: number) => boolean): void {
    if (this.profondeur >= LIMITE_PROFONDEUR_THRIFT) throw new Error('les métadonnées du fichier Parquet sont trop imbriquées.');
    this.profondeur++;
    try {
      let dernier = 0;
      for (;;) {
        this.compterEtape();
        const entete = this.octet();
        if (entete === 0) return;
        const type = entete & 0x0f;
        const delta = entete >> 4;
        const champ = delta ? dernier + delta : this.zigzag();
        dernier = champ;
        if (!lire(champ, type)) this.sauter(type);
      }
    } finally {
      this.profondeur--;
    }
  }

  private sauter(type: number): void {
    if (this.profondeur >= LIMITE_PROFONDEUR_THRIFT) throw new Error('les métadonnées du fichier Parquet sont trop imbriquées.');
    this.profondeur++;
    try {
      switch (type) {
        case 1: case 2: return; // booléens vrai et faux
        case 3: this.octet(); return;
        case 4: case 5: case 6: this.varint(); return;
        case 7:
          if (8 > this.octets.length - this.position) throw new Error('les métadonnées du fichier Parquet sont coupées.');
          this.position += 8;
          return;
        case 8: this.binaire(); return;
        case 9: case 10: {
          const entete = this.octet();
          let n = entete >> 4;
          if (n === 15) n = this.varint();
          const sorte = entete & 0x0f;
          if (n < 0 || (sorte >= 3 && n > this.octets.length - this.position)) throw new Error('les métadonnées du fichier Parquet sont coupées.');
          for (let i = 0; i < n; i++) {
            this.compterEtape();
            this.sauter(sorte);
          }
          return;
        }
        case 11: {
          const n = this.varint();
          if (!n) return;
          const sortes = this.octet();
          if (n < 0 || n > this.octets.length - this.position) throw new Error('les métadonnées du fichier Parquet sont coupées.');
          for (let i = 0; i < n; i++) {
            this.compterEtape();
            this.sauter(sortes >> 4);
            this.sauter(sortes & 0x0f);
          }
          return;
        }
        case 12: this.structure(() => false); return;
        default: throw new Error(`un champ des métadonnées Parquet a un type inconnu (${type}).`);
      }
    } finally {
      this.profondeur--;
    }
  }

  /** FileMetaData.schema (champ 2) : la liste des SchemaElement. */
  schema(): ElementSchema[] {
    const elements: ElementSchema[] = [];
    this.structure((champ, type) => {
      if (champ !== 2 || type !== 9) return false;
      const entete = this.octet();
      let n = entete >> 4;
      if (n === 15) n = this.varint();
      if (n < 0 || n > this.octets.length - this.position) throw new Error('les métadonnées du fichier Parquet sont coupées.');
      for (let i = 0; i < n; i++) {
        const element: ElementSchema = { nom: '' };
        this.structure((c, t) => {
          if (c === 1 && t === 5) element.type = this.zigzag();
          else if (c === 4 && t === 8) element.nom = new TextDecoder().decode(this.binaire());
          else if (c === 5 && t === 5) element.enfants = this.zigzag();
          else if (c === 6 && t === 5) element.converti = this.zigzag();
          else if (c === 10 && t === 12) {
            // LogicalType : une union, dont le numéro du seul champ présent dit la sorte.
            this.structure((sorte) => {
              element.logique = sorte;
              return false;
            });
          } else return false;
          return true;
        });
        elements.push(element);
      }
      return true;
    });
    return elements;
  }
}
