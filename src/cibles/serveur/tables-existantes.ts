/**
 * « donnee commande dans la table "orders" : » : le serveur produit range la donnée dans une table qui existe déjà.
 * Il ne la crée, ne la change et ne la supprime jamais ; au démarrage, il la compare à ce que dit le programme
 * (information_schema) et refuse de démarrer si elle ne convient pas. Il ne lit, ne renvoie et n'écrit que les
 * colonnes nommées par le programme. Noms de table et de colonne : fixés par le programme, vérifiés deux fois (à la
 * compilation et ici), toujours entre guillemets ; valeurs : toujours en paramètres.
 */
import type { ServeurRI, TypeChamp } from '../../ri/types.js';
import { camel } from '../web/noms.js';

type Donnee = ServeurRI['donnees'][number];

export const estEnTable = (serveur: ServeurRI, donnee: string): boolean => Boolean(serveur.donnees.find((d) => d.nom === donnee)?.table);
export const avecTablesExistantes = (serveur: ServeurRI): boolean => serveur.donnees.some((d) => d.table);

/** Ce que la colonne doit pouvoir garder. Un groupe, un auteur, une référence : l'identifiant d'une fiche. */
function genreDe(type: TypeChamp, regle: Donnee['champs'][number]['regle']): string {
  if (regle?.genre === 'groupe' || regle?.genre === 'auteur') return 'reference';
  if (type.genre === 'texte') return 'reference' in type && type.reference !== undefined ? 'reference' : 'texte';
  return type.genre;
}

/** La description écrite dans demarrer.ts : ce que le démarrage vérifie, ce que le stockage lit et écrit. */
export function descriptionTable(d: Donnee): Record<string, unknown> {
  const table = d.table!;
  const [schema, nom] = table.nom.includes('.') ? table.nom.split('.') : [undefined, table.nom];
  return {
    donnee: d.nom,
    ligne: table.ligne,
    ...(schema !== undefined ? { schema } : {}),
    table: nom,
    ecrite: table.nom,
    ...(table.identifiants ? { identifiants: table.identifiants } : { identifiant: table.identifiant ?? 'id' }),
    champs: d.champs.map((c) => ({ champ: camel(c.nom), nom: c.nom, colonne: c.colonne ?? c.nom, genre: genreDe(c.type, c.regle), ligne: c.ligne ?? table.ligne, ...(c.regle?.genre === 'depart' && c.regle.valeur.genre === 'maintenant' ? { creation: true } : {}) })),
  };
}

/** Dans demarrer.ts : `const TABLES_EXISTANTES = { … }`. */
export function constanteTables(serveur: ServeurRI): string {
  const lignes = serveur.donnees.filter((d) => d.table).map((d) => `  ${camel(d.nom)}: ${JSON.stringify(descriptionTable(d))},`);
  return `const TABLES_EXISTANTES: Record<string, DescriptionTable> = {\n${lignes.join('\n')}\n};\n`;
}

/** Dans demarrer.ts, avant les stockages : la base est PostgreSQL et chaque table convient, sinon le serveur s'arrête. */
export function codeDemarrageTables(serveur: ServeurRI): string {
  const noms = serveur.donnees.filter((d) => d.table).map((d) => `« ${d.table!.nom} »`).join(', ');
  return `// Les tables qui existent déjà (${noms.replace(/[`$\\]/g, '')}) : relues telles qu'elles sont, jamais créées ni changées.
if (genreBase !== 'postgres') {
  arreter(${JSON.stringify(`Ce serveur range des données dans des tables qui existent déjà (${noms}) : DATABASE_URL doit donner leur base PostgreSQL (postgres://…). SQLite, MySQL, une base de documents ou la mémoire ne conviennent pas.`)});
}
try {
  await verifierLesSessions(pool!);
  await lireTablesExistantes(pool!, Object.values(TABLES_EXISTANTES));
} catch (erreur) {
  arreter('Le serveur ne démarre pas : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
}
`;
}

/** src/humalis/tables.ts */
export const TABLES_TS = String.raw`import { randomUUID } from 'node:crypto';
import type { SaasUser, UsersStore } from '@astratra/saas-kit';
import type { Enregistrement, Filtres, Stockage } from './stockage.js';

/**
 * Produit par Humalis : les données rangées dans des tables qui existent déjà. Humalis ne les crée, ne les change
 * et ne les supprime jamais. Seules les colonnes que le programme nomme sont lues, renvoyées ou écrites ; une erreur
 * de la base ne sort jamais telle quelle (elle pourrait citer une autre colonne).
 */
export type GenreChamp = 'texte' | 'nombre' | 'decimal' | 'booleen' | 'date' | 'reference';
export interface ChampTable { champ: string; nom: string; colonne: string; genre: GenreChamp; ligne: number; creation?: true }
export interface DescriptionTable { donnee: string; ligne: number; schema?: string; table: string; ecrite: string; identifiant?: string; identifiants?: string[]; champs: ChampTable[] }

/** « ou total est superieur a 100 » : une comparaison faite par la base. */
export interface Condition { champ: string; operateur: 'egal' | 'different' | 'superieur' | 'inferieur' | 'contient' | 'commencePar' | 'finitPar'; valeur: unknown }
export interface FiltresTable extends Filtres { conditions?: Condition[] }
export interface CalculTable { nom: string; operation: string; champ?: string }

interface Requetes {
  query(texte: string, valeurs?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
}

/** Ce que la base dit d'une colonne nommée, lu au démarrage. */
interface ColonneLue { type: string; parDefaut: boolean }
interface TableLue { colonnes: Map<string, ColonneLue>; identifiant?: ColonneLue; identifiants?: ColonneLue[] }

const NOM = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
const guillemets = (nom: string): string => {
  if (!NOM.test(nom)) throw new Error('nom SQL refusé : ' + nom);
  return '"' + nom + '"';
};
const nomComplet = (d: DescriptionTable) => (d.schema !== undefined ? guillemets(d.schema) + '.' : '') + guillemets(d.table);

const ENTIERS = ['int2', 'int4', 'int8'];
const NOMBRES = [...ENTIERS, 'numeric', 'float4', 'float8'];
const TEXTES = ['text', 'varchar', 'bpchar', 'citext'];
const COMPATIBLES: Record<GenreChamp | 'identifiant', string[]> = {
  texte: [...TEXTES, 'uuid'],
  nombre: NOMBRES,
  decimal: ['numeric'],
  booleen: ['bool'],
  date: ['date', 'timestamp', 'timestamptz'],
  reference: ['uuid', ...ENTIERS, ...TEXTES],
  identifiant: ['uuid', ...ENTIERS, ...TEXTES],
};
const EN_CLAIR: Record<string, string> = { int2: 'smallint', int4: 'integer', int8: 'bigint', numeric: 'numeric', float4: 'real', float8: 'double precision', text: 'text', varchar: 'varchar', bpchar: 'char', citext: 'citext', uuid: 'uuid', bool: 'boolean', date: 'date', timestamp: 'timestamp', timestamptz: 'timestamptz' };
const enClair = (type: string) => EN_CLAIR[type] ?? type;
const GENRES_EN_CLAIR: Record<GenreChamp, string> = { texte: 'texte', nombre: 'nombre', decimal: 'decimal', booleen: 'booleen', date: 'date', reference: "identifiant d'une fiche" };

const lues = new Map<string, TableLue>();

/** HUMALIS_CHAMP_MOT_DE_PASSE : le champ où la base garde l'empreinte du mot de passe. Un nom impossible arrête le serveur. */
export function champDuMotDePasse(env: Record<string, string | undefined> = process.env): string {
  const champ = env.HUMALIS_CHAMP_MOT_DE_PASSE?.trim() || 'passwordHash';
  if (!NOM.test(champ)) throw new Error('HUMALIS_CHAMP_MOT_DE_PASSE : « ' + champ + ' » n\'est pas un nom de champ.');
  return champ;
}

/**
 * Les comptes d'une base qui existe déjà : l'empreinte du mot de passe se lit ET s'écrit dans le champ de la base. Partout ailleurs elle
 * s'appelle « passwordHash » : sans cette traduction à l'écriture, un mot de passe réinitialisé laisserait l'ancien ouvrir le compte.
 */
export function comptesExistants(magasin: UsersStore, champ = champDuMotDePasse()): UsersStore {
  if (champ === 'passwordHash') return magasin;
  const lire = <T extends SaasUser | null>(compte: T): T => {
    if (!compte) return compte;
    const { passwordHash: _autre, [champ]: empreinte, ...reste } = compte as Record<string, unknown>;
    return { ...reste, ...(typeof empreinte === 'string' && empreinte !== '' ? { passwordHash: empreinte } : {}) } as unknown as T;
  };
  const ecrire = <T extends object>(valeurs: T): T => {
    const { passwordHash, password, ...reste } = valeurs as Record<string, unknown>;
    const empreinte = passwordHash !== undefined ? passwordHash : password;
    return { ...reste, ...(empreinte !== undefined ? { [champ]: empreinte } : {}) } as unknown as T;
  };
  return {
    ...magasin,
    findByEmail: async (email) => lire(await magasin.findByEmail(email)),
    findById: async (id) => lire(await magasin.findById(id)),
    list: async (options) => (await magasin.list(options)).map(lire),
    create: async (valeurs) => lire(await magasin.create(ecrire(valeurs))),
    update: async (id, valeurs) => lire(await magasin.update(id, ecrire(valeurs))),
  };
}

/** Le nom d'une table de sessions, tel que le réglage le donne. Un nom impossible arrête le serveur : l'ignorer ferait accepter des jetons déjà fermés. */
export function tableDesSessions(reglage: string, defaut: string, env: Record<string, string | undefined> = process.env): string {
  const nom = env[reglage]?.trim() || defaut;
  if (!NOM.test(nom)) throw new Error(reglage + ' : « ' + nom + ' » n\'est pas un nom de table (sans schéma, sans tiret, sans accent).');
  return nom;
}

/** Au démarrage : une table de sessions que le réglage nomme existe, avec les colonnes que ce serveur sait lire. Rien n'est créé à sa place. */
export async function verifierLesSessions(base: Requetes, env: Record<string, string | undefined> = process.env): Promise<void> {
  champDuMotDePasse(env);
  const fautes: string[] = [];
  for (const [reglage, defaut, colonnes] of [
    ['HUMALIS_TABLE_RENOUVELLEMENTS', 'sessions_renouvellement', ['id', 'famille', 'compte_id ou utilisateur', 'empreinte', 'cree_le', 'expire_le', 'consomme_le', 'revoque_le']],
    ['HUMALIS_TABLE_JETONS_REVOQUES', 'jetons_fermes', ['jti', 'expire_le']],
    ['HUMALIS_TABLE_COMPTES_REVOQUES', 'comptes_fermes', ['compte_id ou utilisateur', 'avant_le ou avant']],
  ] as const) {
    const table = tableDesSessions(reglage, defaut, env);
    const { rows } = await base.query('SELECT column_name FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1', [table]);
    if (rows.length === 0) {
      if (env[reglage]?.trim()) fautes.push(reglage + ' : la table « ' + table + ' » n\'existe pas dans la base.');
      continue;
    }
    const la = new Set(rows.map((l) => String(l.column_name)));
    const manque = colonnes.filter((c) => !c.split(' ou ').some((nom) => la.has(nom)));
    if (manque.length > 0) fautes.push('la table des sessions « ' + table + ' » n\'a pas la colonne ' + manque.map((c) => '« ' + c + ' »').join(', ') + ' : ce serveur ne sait pas la lire (' + reglage + ').');
  }
  if (fautes.length > 0) throw new Error((fautes.length > 1 ? '\n  - ' : '') + fautes.join('\n  - '));
}

/**
 * Compare chaque table au programme : table absente, colonne absente, type incompatible, identifiant qui ne désigne
 * pas une seule ligne, colonne obligatoire que le programme ne remplit pas. Toutes les fautes sont dites d'un coup,
 * avec le nom exact et la ligne du programme. Rien n'est écrit dans la base.
 */
export async function lireTablesExistantes(base: Requetes, tables: DescriptionTable[]): Promise<void> {
  const fautes: string[] = [];
  for (const d of tables) {
    const { rows } = await base.query(
      'SELECT column_name, udt_name, is_nullable, column_default, is_identity, is_generated FROM information_schema.columns WHERE table_schema = COALESCE($1, current_schema()) AND table_name = $2',
      [d.schema ?? null, d.table],
    );
    if (rows.length === 0) {
      fautes.push('la table « ' + d.ecrite + ' » n\'existe pas dans la base (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
      continue;
    }
    const colonnes = new Map(rows.map((l) => [String(l.column_name), l]));
    const lue = (l: Record<string, unknown>): ColonneLue => ({ type: String(l.udt_name), parDefaut: l.column_default !== null || l.is_identity === 'YES' || l.is_generated !== 'NEVER' });
    const table: TableLue = { colonnes: new Map() };
    if (d.identifiants && d.identifiants.length > 0) {
      const idsLues: ColonneLue[] = [];
      let tousPresents = true;
      for (const col of d.identifiants) {
        const l = colonnes.get(col);
        if (!l) {
          tousPresents = false;
          fautes.push('la colonne d\'identifiant « ' + col + ' » n\'existe pas dans la table « ' + d.ecrite + ' » (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
          continue;
        }
        const c = lue(l);
        if (!COMPATIBLES.identifiant.includes(c.type)) {
          fautes.push('l\'identifiant « ' + col + ' » de la table « ' + d.ecrite + ' » est de type ' + enClair(c.type) + ' : il faut uuid, un entier ou un texte (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
        }
        if (l.is_nullable !== 'NO') {
          fautes.push('la colonne d\'identifiant « ' + col + ' » de la table « ' + d.ecrite + ' » peut être NULL : chaque colonne d\'une clé composée doit être NOT NULL (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
        }
        idsLues.push(c);
      }
      table.identifiants = idsLues;
      if (tousPresents) {
        const triees = [...d.identifiants].sort();
        const unique = await base.query(
          'SELECT 1 FROM pg_index i WHERE i.indrelid = to_regclass($1) AND i.indisunique AND i.indnatts = $2 AND i.indpred IS NULL AND (SELECT array_agg(a.attname::text ORDER BY a.attname) FROM unnest(i.indkey::int2[]) AS k(attnum) JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.attnum) = $3::text[] LIMIT 1',
          [nomComplet(d), d.identifiants.length, triees],
        );
        if (unique.rows.length === 0) fautes.push('les colonnes « ' + d.identifiants.join(', ') + ' » de la table « ' + d.ecrite + ' » ne sont ni sa clé primaire ni uniques ensemble : une fiche doit désigner une seule ligne (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
      }
    } else {
      const colId = d.identifiant ?? 'id';
      const id = colonnes.get(colId);
      if (!id) fautes.push('la colonne d\'identifiant « ' + colId + ' » n\'existe pas dans la table « ' + d.ecrite + ' » (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
      else {
        table.identifiant = lue(id);
        if (!COMPATIBLES.identifiant.includes(table.identifiant.type)) {
          fautes.push('l\'identifiant « ' + colId + ' » de la table « ' + d.ecrite + ' » est de type ' + enClair(table.identifiant.type) + ' : il faut uuid, un entier ou un texte (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
        } else if (ENTIERS.includes(table.identifiant.type) && !table.identifiant.parDefaut && !d.champs.some((c) => c.colonne === colId)) {
          fautes.push('l\'identifiant « ' + colId + ' » de la table « ' + d.ecrite + ' » est un entier sans valeur par défaut : Humalis ne choisit pas les numéros d\'une table existante ; donnez-lui une séquence (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
        }
        const unique = await base.query(
          'SELECT 1 FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0] WHERE i.indrelid = to_regclass($1) AND i.indisunique AND i.indnatts = 1 AND i.indpred IS NULL AND a.attname = $2 LIMIT 1',
          [nomComplet(d), colId],
        );
        if (unique.rows.length === 0) fautes.push('la colonne « ' + colId + ' » de la table « ' + d.ecrite + ' » n\'est ni sa clé primaire ni unique : une fiche doit désigner une seule ligne (donnee ' + d.donnee + ', ligne ' + d.ligne + ').');
      }
    }
    for (const c of d.champs) {
      const l = colonnes.get(c.colonne);
      if (!l) {
        fautes.push('la colonne « ' + c.colonne + ' » n\'existe pas dans la table « ' + d.ecrite + ' » (champ ' + c.nom + ' de ' + d.donnee + ', ligne ' + c.ligne + ').');
        continue;
      }
      const colonne = lue(l);
      if (!COMPATIBLES[c.genre].includes(colonne.type)) {
        fautes.push('la colonne « ' + c.colonne + ' » de la table « ' + d.ecrite + ' » est de type ' + enClair(colonne.type) + ' : le champ ' + c.nom + ' (' + GENRES_EN_CLAIR[c.genre] + ', ligne ' + c.ligne + ') attend ' + COMPATIBLES[c.genre].map(enClair).join(', ') + '.');
      }
      table.colonnes.set(c.colonne, colonne);
    }
    const nommees = new Set([...(d.identifiants ?? [d.identifiant ?? 'id']), ...d.champs.map((c) => c.colonne)]);
    for (const [nom, l] of colonnes) {
      if (nommees.has(nom) || l.is_nullable !== 'NO' || lue(l).parDefaut) continue;
      fautes.push('la colonne « ' + nom + ' » de la table « ' + d.ecrite + ' » est obligatoire (NOT NULL, sans valeur par défaut) et le programme ne la remplit pas : nommez-la dans la donnée ' + d.donnee + ' (ligne ' + d.ligne + '), ou donnez-lui une valeur par défaut dans la base.');
    }
    lues.set(d.donnee, table);
  }
  if (fautes.length > 0) throw new Error((fautes.length > 1 ? '\n  - ' : '') + fautes.join('\n  - '));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMITES_ENTIERS: Record<string, bigint> = { int2: 32767n, int4: 2147483647n, int8: 9223372036854775807n };
const IMPOSSIBLE = Symbol('impossible');

/** La valeur telle que la colonne peut la recevoir, ou IMPOSSIBLE : jamais une requête que la base refuserait. */
function pourLaColonne(type: string, valeur: unknown): unknown {
  if (valeur === null || valeur === undefined) return null;
  if (type === 'uuid') return typeof valeur === 'string' && UUID.test(valeur) ? valeur : IMPOSSIBLE;
  if (type in LIMITES_ENTIERS) {
    const texte = typeof valeur === 'number' ? (Number.isInteger(valeur) ? String(valeur) : '') : typeof valeur === 'string' ? valeur : '';
    // « 1 » précédé d'une espace, ou « 01 », n'est pas l'identifiant 1.
    if (!/^(0|-?[1-9][0-9]{0,18})$/.test(texte)) return IMPOSSIBLE;
    const n = BigInt(texte);
    return n <= LIMITES_ENTIERS[type]! && n >= -LIMITES_ENTIERS[type]! - 1n ? texte : IMPOSSIBLE;
  }
  if (type === 'numeric' || type === 'float4' || type === 'float8') {
    if (typeof valeur === 'number') return Number.isFinite(valeur) ? valeur : IMPOSSIBLE;
    return typeof valeur === 'string' && /^-?[0-9]{1,40}(\.[0-9]{1,40})?$/.test(valeur.trim()) ? valeur.trim() : IMPOSSIBLE;
  }
  if (type === 'bool') return typeof valeur === 'boolean' ? valeur : IMPOSSIBLE;
  if (type === 'date' || type === 'timestamp' || type === 'timestamptz') return typeof valeur === 'string' && !Number.isNaN(Date.parse(valeur)) ? valeur : IMPOSSIBLE;
  if (typeof valeur === 'string' && valeur.includes('\0')) return IMPOSSIBLE;
  return typeof valeur === 'string' || typeof valeur === 'number' || typeof valeur === 'boolean' ? String(valeur) : IMPOSSIBLE;
}

const deux = (n: number) => String(n).padStart(2, '0');

/** Une valeur lue, dans la forme qu'ont les fiches du serveur. */
function lireValeur(genre: GenreChamp | 'identifiant', type: string, valeur: unknown): unknown {
  if (valeur instanceof Date) return type === 'date' ? valeur.getFullYear() + '-' + deux(valeur.getMonth() + 1) + '-' + deux(valeur.getDate()) : valeur.toISOString();
  if (genre === 'nombre') return Number(valeur);
  if (genre === 'booleen') return valeur;
  return String(valeur);
}

/** Une erreur de la base, dite sans rien de ce qu'elle cite : ni colonne, ni contrainte, ni valeur. */
function erreurPropre(e: unknown): unknown {
  const code = (e as { code?: string } | null)?.code ?? '';
  if (code === '23505') return Object.assign(new Error('cette valeur existe déjà'), { statusCode: 409 });
  if (code === '23503') return Object.assign(new Error('cette fiche est liée à une autre fiche, absente ou encore là'), { statusCode: 409 });
  if (code.startsWith('23') || code.startsWith('22')) return Object.assign(new Error('la base refuse cette fiche'), { statusCode: 400 });
  // Une autre erreur répond 500 sans son message (seul le journal du serveur le garde).
  return e;
}

const MARQUE = Symbol.for('humalis.table-existante');
export interface StockageTable extends Stockage {
  [MARQUE]: true;
  listerAvec(filtres: FiltresTable): Promise<Enregistrement[]>;
  calculer(operation: string, champ: string | undefined, filtres: FiltresTable): Promise<number>;
  resumer(calculs: CalculTable[], regroupePar: string | undefined, filtres: FiltresTable): Promise<unknown>;
}
/** « calcul recette = somme de … » : fait par la base ; un stockage d'essai, en mémoire, garde le calcul du serveur. */
export async function calculerDansLaBase(stockage: Stockage, operation: string, champ: string | undefined, filtres: FiltresTable, sinon: () => Promise<number>): Promise<number> {
  return estTable(stockage) ? stockage.calculer(operation, champ, filtres) : sinon();
}
export const estTable = (stockage: Stockage): stockage is StockageTable => MARQUE in stockage;

const AGREGATS: Record<string, string> = { somme: 'sum', moyenne: 'avg', minimum: 'min', maximum: 'max' };

export function creerStockageTable(base: Requetes, d: DescriptionTable): StockageTable {
  const parChamp = new Map(d.champs.map((c) => [c.champ, c]));
  const nomTable = nomComplet(d);
  const composee = d.identifiants !== undefined && d.identifiants.length > 0;
  const colonnesId = composee ? d.identifiants! : [d.identifiant ?? 'id'];
  const colonnesIdSql = colonnesId.map(guillemets);
  const colonneId = colonnesIdSql[0]!;
  const choix = [...new Set([...colonnesIdSql, ...d.champs.map((c) => guillemets(c.colonne))])].join(', ');
  // Dans l'ordre de création quand le programme nomme l'instant de création (« au depart maintenant »), comme les autres données.
  const ordre = [...new Set([...d.champs.filter((c) => c.creation).map((c) => guillemets(c.colonne)), ...colonnesIdSql])].join(', ');
  const lue = (): TableLue => {
    const table = lues.get(d.donnee);
    if (!table) throw new Error('la table « ' + d.ecrite + ' » n\'a pas été relue au démarrage');
    return table;
  };
  const typeDe = (c: ChampTable) => lue().colonnes.get(c.colonne)!.type;
  const lire = (ligne: Record<string, unknown>): Enregistrement => {
    const id = composee
      ? colonnesId.map((col, i) => encodeURIComponent(String(lireValeur('identifiant', lue().identifiants![i]!.type, ligne[col])))).join('|')
      : String(ligne[colonnesId[0]!]);
    const fiche: Enregistrement = { id };
    for (const c of d.champs) {
      const v = ligne[c.colonne];
      if (v !== null && v !== undefined) fiche[c.champ] = lireValeur(c.genre, typeDe(c), v);
    }
    return fiche;
  };
  const sql = async (texte: string, valeurs: unknown[]) => {
    try {
      return await base.query(texte, valeurs);
    } catch (e) {
      throw erreurPropre(e);
    }
  };
  /** La colonne d'un champ du programme ; « id » est l'identifiant (simple). Un autre nom n'atteint jamais la base. */
  const colonneDe = (champ: string): { sql: string; type: string } => {
    if (champ === 'id' && !composee) return { sql: colonneId, type: lue().identifiant!.type };
    const c = parChamp.get(champ);
    if (!c) throw new Error('« ' + champ + ' » n\'est pas un champ de ' + d.donnee);
    return { sql: guillemets(c.colonne), type: typeDe(c) };
  };
  const idPour = (id: string): unknown[] | typeof IMPOSSIBLE => {
    if (!composee) {
      const v = pourLaColonne(lue().identifiant!.type, id);
      return v === IMPOSSIBLE || v === null ? IMPOSSIBLE : [v];
    }
    const morceaux = id.split('|');
    if (morceaux.length !== colonnesId.length) return IMPOSSIBLE;
    const vals: unknown[] = [];
    const types = lue().identifiants!;
    for (let i = 0; i < morceaux.length; i++) {
      let decode: string;
      try {
        decode = decodeURIComponent(morceaux[i]!);
      } catch {
        return IMPOSSIBLE;
      }
      const v = pourLaColonne(types[i]!.type, decode);
      if (v === IMPOSSIBLE || v === null) return IMPOSSIBLE;
      vals.push(v);
    }
    return vals;
  };
  const clauseId = (vals: unknown[], depart: number) =>
    colonnesIdSql.map((col, i) => col + ' = $' + (depart + i)).join(' AND ');
  /** WHERE … : null quand aucune ligne ne peut convenir (une valeur que la colonne ne peut pas contenir). */
  const ou = (filtres: FiltresTable | undefined, valeurs: unknown[]): string | null => {
    const morceaux: string[] = [];
    const param = (v: unknown) => '$' + valeurs.push(v);
    for (const [champ, brut] of Object.entries(filtres?.egal ?? {})) {
      if (champ === 'id' && composee) {
        if (typeof brut !== 'string') return null;
        const ids = idPour(brut);
        if (ids === IMPOSSIBLE) return null;
        morceaux.push(colonnesIdSql.map((col, i) => col + ' = ' + param(ids[i])).join(' AND '));
        continue;
      }
      const { sql: col, type } = colonneDe(champ);
      const v = pourLaColonne(type, brut);
      if (v === IMPOSSIBLE) return null;
      morceaux.push(v === null ? col + ' IS NULL' : col + ' = ' + param(v));
    }
    if (filtres?.numero) {
      const { sql: col } = colonneDe(filtres.numero.champ);
      morceaux.push('regexp_replace(' + col + "::text, '[[:space:]\\u00a0\\u2000-\\u200a\\u202f\\u205f\\u3000+-]', '', 'g') = " + param(filtres.numero.valeur));
    }
    for (const condition of filtres?.conditions ?? []) {
      if (condition.champ === 'id' && composee) {
        const ids = typeof condition.valeur === 'string' ? idPour(condition.valeur) : IMPOSSIBLE;
        if (condition.operateur === 'different') {
          if (ids !== IMPOSSIBLE) morceaux.push('NOT (' + colonnesIdSql.map((col, i) => col + ' = ' + param(ids[i])).join(' AND ') + ')');
          continue;
        }
        if (condition.operateur !== 'egal' || ids === IMPOSSIBLE) return null;
        morceaux.push(colonnesIdSql.map((col, i) => col + ' = ' + param(ids[i])).join(' AND '));
        continue;
      }
      const { sql: col, type } = colonneDe(condition.champ);
      if (condition.operateur === 'contient' || condition.operateur === 'commencePar' || condition.operateur === 'finitPar') {
        const p = param(condition.valeur === null || condition.valeur === undefined ? '' : String(condition.valeur));
        morceaux.push(condition.operateur === 'contient' ? 'strpos(' + col + '::text, ' + p + ') > 0' : (condition.operateur === 'commencePar' ? 'left(' : 'right(') + col + '::text, char_length(' + p + ')) = ' + p);
        continue;
      }
      const v = pourLaColonne(type, condition.valeur);
      if (condition.operateur === 'different') {
        if (v !== IMPOSSIBLE) morceaux.push(col + ' IS DISTINCT FROM ' + param(v));
        continue;
      }
      if (v === IMPOSSIBLE) return null;
      if (v === null) {
        if (condition.operateur !== 'egal') return null;
        morceaux.push(col + ' IS NULL');
        continue;
      }
      morceaux.push(col + ' ' + (condition.operateur === 'egal' ? '=' : condition.operateur === 'superieur' ? '>' : '<') + ' ' + param(v));
    }
    return morceaux.length ? ' WHERE ' + morceaux.join(' AND ') : '';
  };
  const ecrites = (valeurs: Record<string, unknown>) => {
    const colonnes: string[] = [];
    const parametres: unknown[] = [];
    for (const [cle, brut] of Object.entries(valeurs)) {
      const c = parChamp.get(cle);
      if (!c || brut === undefined) continue;
      const v = pourLaColonne(typeDe(c), brut);
      if (v === IMPOSSIBLE) throw Object.assign(new Error('« ' + c.nom + ' » : cette valeur ne convient pas'), { statusCode: 400 });
      colonnes.push(guillemets(c.colonne));
      parametres.push(v);
    }
    return { colonnes, parametres };
  };
  /** Un champ rangé dans une colonne de l'identifiant ne se change pas : la fiche deviendrait celle d'un autre. */
  const sansIdentifiant = (vals: unknown[], valeurs: Record<string, unknown>): Record<string, unknown> => {
    const restent = { ...valeurs };
    for (const c of d.champs) {
      const place = colonnesId.indexOf(c.colonne);
      if (place < 0 || restent[c.champ] === undefined) continue;
      if (String(pourLaColonne(typeDe(c), restent[c.champ])).toLowerCase() !== String(vals[place]).toLowerCase()) {
        throw Object.assign(new Error('« ' + c.nom + ' » fait partie de l\'identifiant de cette fiche : il ne se change pas'), { statusCode: 400 });
      }
      delete restent[c.champ];
    }
    return restent;
  };
  const stockage: StockageTable = {
    [MARQUE]: true,
    async listerAvec(filtres) {
      const valeurs: unknown[] = [];
      const condition = ou(filtres, valeurs);
      if (condition === null) return [];
      let texte = 'SELECT ' + choix + ' FROM ' + nomTable + condition + ' ORDER BY ' + ordre;
      if (filtres.limite !== undefined) texte += ' LIMIT $' + valeurs.push(filtres.limite);
      if (filtres.depuis !== undefined) texte += ' OFFSET $' + valeurs.push(filtres.depuis);
      if (filtres.retenir) texte += ' FOR UPDATE';
      return (await sql(texte, valeurs)).rows.map(lire);
    },
    lister(filtres) {
      return stockage.listerAvec(filtres ?? { egal: {} });
    },
    async trouver(id, pourEcrire) {
      const vals = idPour(id);
      if (vals === IMPOSSIBLE) return null;
      const { rows } = await sql('SELECT ' + choix + ' FROM ' + nomTable + ' WHERE ' + clauseId(vals, 1) + (pourEcrire ? ' FOR UPDATE' : ''), vals);
      return rows[0] ? lire(rows[0]) : null;
    },
    async creer(valeurs) {
      const { colonnes, parametres } = ecrites(valeurs);
      if (!composee) {
        const identifiant = lue().identifiant!;
        if (!identifiant.parDefaut && !colonnes.includes(colonneId)) {
          colonnes.unshift(colonneId);
          parametres.unshift(randomUUID());
        }
      }
      const texte = colonnes.length
        ? 'INSERT INTO ' + nomTable + ' (' + colonnes.join(', ') + ') VALUES (' + colonnes.map((_, i) => '$' + (i + 1)).join(', ') + ') RETURNING ' + choix
        : 'INSERT INTO ' + nomTable + ' DEFAULT VALUES RETURNING ' + choix;
      return lire((await sql(texte, parametres)).rows[0]!);
    },
    async modifier(id, valeurs) {
      const vals = idPour(id);
      if (vals === IMPOSSIBLE) return null;
      const { colonnes, parametres } = ecrites(sansIdentifiant(vals, valeurs));
      if (colonnes.length === 0) return stockage.trouver(id);
      const texte = 'UPDATE ' + nomTable + ' SET ' + colonnes.map((c, i) => c + ' = $' + (i + 1)).join(', ') + ' WHERE ' + clauseId(vals, colonnes.length + 1) + ' RETURNING ' + choix;
      const { rows } = await sql(texte, [...parametres, ...vals]);
      return rows[0] ? lire(rows[0]) : null;
    },
    async supprimer(id) {
      const vals = idPour(id);
      if (vals === IMPOSSIBLE) return false;
      return ((await sql('DELETE FROM ' + nomTable + ' WHERE ' + clauseId(vals, 1), vals)).rowCount ?? 0) > 0;
    },
    async calculer(operation, champ, filtres) {
      const valeurs: unknown[] = [];
      const condition = ou(filtres, valeurs);
      if (condition === null) return 0;
      const agregat = operation === 'nombre' ? 'count(*)' : AGREGATS[operation] + '(' + colonneDe(String(champ)).sql + ')';
      const { rows } = await sql('SELECT ' + agregat + ' AS n FROM ' + nomTable + condition, valeurs);
      const n = Number(rows[0]?.n ?? 0);
      return Number.isFinite(n) ? n : 0;
    },
    async resumer(calculs, regroupePar, filtres) {
      const valeurs: unknown[] = [];
      const condition = ou(filtres, valeurs);
      if (condition === null) return regroupePar === undefined ? Object.fromEntries(calculs.map((c) => [c.nom, 0])) : [];
      const agregats = calculs.map((c, i) => 'COALESCE(' + (c.operation === 'nombre' ? 'count(*)' : AGREGATS[c.operation] + '(' + colonneDe(String(c.champ)).sql + ')') + ', 0) AS c' + i);
      const groupe = regroupePar === undefined ? undefined : colonneDe(regroupePar);
      const texte = 'SELECT ' + [...(groupe ? [groupe.sql + ' AS g'] : []), ...agregats].join(', ') + ' FROM ' + nomTable + condition + (groupe ? ' GROUP BY ' + groupe.sql + ' ORDER BY ' + groupe.sql : '');
      const { rows } = await sql(texte, valeurs);
      const ligne = (l: Record<string, unknown>) => Object.fromEntries(calculs.map((c, i) => [c.nom, Number(l['c' + i])]));
      if (!groupe) return ligne(rows[0] ?? {});
      const champGroupe = regroupePar === 'id' ? undefined : parChamp.get(regroupePar!);
      return rows.map((l) => ({ [regroupePar!]: l.g === null ? null : lireValeur(champGroupe?.genre ?? 'identifiant', groupe.type, l.g), ...ligne(l) }));
    },
  };
  return stockage;
}
`;
