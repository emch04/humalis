/**
 * « journal scelle action par boutique … : » dans le serveur produit. La chaîne (empreintes, vérification) est celle du
 * paquet @astratra/security ; ce fichier n'écrit que le rangement, l'ordre des inscriptions et la lecture.
 */
import type { ServeurRI } from '../../ri/types.js';
import { camel } from '../web/noms.js';
import { gardeAction } from './separation.js';

type Scelle = NonNullable<ServeurRI['journauxScelles']>[number];
export const avecScelles = (serveur: ServeurRI): boolean => Boolean(serveur.journauxScelles?.length);
const chaine = (texte: string): string => JSON.stringify(texte);

/** La table que Humalis tient pour ce journal. */
export const tableScellee = (j: Scelle): string => `humalis_scelle_${j.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;

/** Dans serveur.ts : ce que chaque type donne à lire. */
export function constanteScelles(serveur: ServeurRI): string {
  if (!avecScelles(serveur)) return '';
  const lignes = serveur.journauxScelles!.map((j) => `  ${camel(j.nom)}: { ${j.par !== undefined ? `groupe: ${chaine(camel(j.par))}, ` : ''}textes: ${JSON.stringify(Object.fromEntries(j.textes.map((t) => [t.type, { fr: t.fr, ...(t.en !== undefined ? { en: t.en } : {}) }])))} },`);
  return `/** « journal scelle … » : ce que chaque type d'inscription donne à lire. */\nconst SCELLES: Record<string, JournalScelle> = {\n${lignes.join('\n')}\n};\n`;
}

/** GET : l'état de la chaîne et ses dernières inscriptions, aux seuls rôles que le programme nomme. */
export function codeRoutesScellees(serveur: ServeurRI): string {
  const lus = (serveur.journauxScelles ?? []).filter((j) => j.qui !== undefined);
  if (lus.length === 0) return '';
  return `      const routeScelles = express.Router();\n${lus.map((j) => `      // « journal scelle ${j.nom} » (ligne ${j.ligne}) : il se lit, et rien d'autre.
      routeScelles.get(${chaine(j.chemin)}, verifierMorceauxAdresse, lecturePrivee, ${gardeAction(j.qui!)}, async (req, res, next) => {
        try {
          res.json(await lireScelle(stockages.${camel(j.nom)}!, SCELLES.${camel(j.nom)}!, ${j.parametre !== undefined ? `String(req.params[${chaine(j.parametre)}] ?? '')` : "''"}, req));
        } catch (erreur) {
          next(erreur);
        }
      });
`).join('')}      app.use(routeScelles);\n`;
}

/** Dans demarrer.ts : où chaque journal est rangé ; `client` : dans la transaction de PostgreSQL. */
export function rangementsScelles(serveur: ServeurRI, client = false): string[] {
  return (serveur.journauxScelles ?? []).map((j) => {
    if (j.table) return `${camel(j.nom)}: creerScelleExistant(${client ? 'client' : 'pool!'}, SCELLES_EXISTANTS.${camel(j.nom)}!)`;
    const nom = chaine(tableScellee(j));
    return client
      ? `${camel(j.nom)}: creerScelleSql(client, ${nom})`
      : `${camel(j.nom)}: documents ? creerScelleDocuments(documents, ${nom}) : sql ? creerScelleSql(sql, ${nom}) : creerScelleMemoire()`;
  });
}

/** Avant l'écoute : les tables tenues par Humalis se créent, celles qui existent sont vérifiées. */
export function preparationScellee(serveur: ServeurRI): string {
  const tenues = (serveur.journauxScelles ?? []).filter((j) => !j.table).map((j) => chaine(tableScellee(j)));
  const existantes = (serveur.journauxScelles ?? []).filter((j) => j.table);
  const enBase = existantes.length ? `if (genreBase !== 'postgres') arreter(${chaine(`Ce serveur garde un journal scellé dans une table qui existe déjà (${existantes.map((j) => `« ${j.table!.nom} »`).join(', ')}) : DATABASE_URL doit donner sa base PostgreSQL (postgres://…).`)});\ntry {\n  await verifierScellesExistants(pool!, Object.values(SCELLES_EXISTANTS));\n} catch (erreur) {\n  arreter('Le serveur ne démarre pas : ' + (erreur instanceof Error ? erreur.message : String(erreur)));\n}\n` : '';
  return `${tenues.length ? `if (documents) await preparerScellesDocuments(documents, [${tenues.join(', ')}]);\nelse if (sql) await preparerScellesSql(sql, [${tenues.join(', ')}], pool ? 'postgres' : sqlite ? 'sqlite' : 'mysql');\n` : ''}${enBase}`;
}

/** Dans demarrer.ts : seulement ce qui sert à ces journaux. */
export function importScelles(serveur: ServeurRI): string {
  const journaux = serveur.journauxScelles ?? [];
  const noms = [
    ...(journaux.some((j) => !j.table) ? ['creerScelleDocuments', 'creerScelleMemoire', 'creerScelleSql', 'preparerScellesDocuments', 'preparerScellesSql'] : []),
    ...(journaux.some((j) => j.table) ? ['creerScelleExistant', 'type TableScellee', 'verifierScellesExistants'] : []),
  ];
  return noms.length ? `\nimport { ${noms.join(', ')} } from './humalis/journal-scelle.js';` : '';
}

export function constanteScellesExistants(serveur: ServeurRI): string {
  const existantes = (serveur.journauxScelles ?? []).filter((j) => j.table);
  if (existantes.length === 0) return '';
  return `const SCELLES_EXISTANTS: Record<string, TableScellee> = {\n${existantes.map((j) => `  ${camel(j.nom)}: ${JSON.stringify({ journal: j.nom, ligne: j.ligne, table: j.table!.nom, ...(j.table!.colonne !== undefined ? { colonne: j.table!.colonne } : {}) })},`).join('\n')}\n};\n`;
}

/** src/humalis/journal-scelle.ts */
export const JOURNAL_SCELLE = String.raw`import { createAuditChain, GENESIS_HASH, hashEvent, type AuditEntry } from '@astratra/security';
import type { Request } from 'express';
import type { BaseDocuments } from './documents.js';
import { choisirTexte, type TexteBilingue } from './refus.js';
import { journalMemoire } from './stockage.js';

/**
 * Produit par Humalis : le journal scellé. Chaque inscription porte l'empreinte de la précédente (@astratra/security) :
 * une ligne changée, ajoutée ou retirée au milieu se voit à la lecture. Une inscription s'écrit dans la transaction de
 * l'action : l'une ne reste jamais sans l'autre.
 */
export interface JournalScelle {
  /** Le nom du groupe (« organisation »), gardé dans chaque inscription. */
  groupe?: string;
  textes: Record<string, TexteBilingue>;
}
type Ligne = AuditEntry & { seq: number };
export interface MagasinScelle {
  /** Dans la transaction en cours : les inscriptions d'un même journal passent l'une après l'autre. Rend le rang de la suivante. */
  retenir(groupe: string): Promise<number>;
  derniere(groupe: string): Promise<AuditEntry | null>;
  ajouter(groupe: string, rang: number, entree: AuditEntry): Promise<void>;
  /** Les inscriptions qui suivent ce rang, de la plus ancienne à la plus récente : au plus « limite ». */
  lister(groupe: string, apres: number, limite: number): Promise<Ligne[]>;
  /** Combien d'inscriptions ce journal a reçues, quand Humalis les compte à part : des dernières lignes retirées se voient. */
  recues?(groupe: string): Promise<number>;
}
export interface Inscription {
  type: string;
  /** L'identifiant du compte de la session, « serveur » pour une tâche, « visiteur » sans compte. */
  acteur: string;
  cible: string;
  niveau: string;
  details: Record<string, unknown>;
}

/** Une valeur JSON, la même avant et après un passage par la base : sinon l'empreinte changerait à la relecture. */
const net = (texte: string): string => Buffer.from(texte, 'utf8').toString('utf8').replaceAll(String.fromCharCode(0), '');
const propre = (valeur: Record<string, unknown>): Record<string, unknown> => JSON.parse(JSON.stringify(valeur), (_cle, v: unknown) => (typeof v === 'string' ? net(v) : v)) as Record<string, unknown>;
const remplir = (modele: string, details: Record<string, unknown>) => modele.replace(/\{([^}]*)\}/g, (_tout, nom: string) => { const v = Object.hasOwn(details, nom.trim()) ? details[nom.trim()] : undefined; return v === null || v === undefined ? '' : String(v); });

/** Écrit une inscription, dans la transaction de l'action. Un échec annule toute l'action. */
export async function inscrire(magasin: MagasinScelle, journal: JournalScelle, groupe: string, i: Inscription): Promise<void> {
  const rang = await magasin.retenir(groupe);
  const details = propre(i.details);
  let cause: unknown;
  const chaine = createAuditChain({
    store: { last: () => magasin.derniere(groupe), append: async (entree) => { await magasin.ajouter(groupe, rang, entree); return entree; } },
    // Le paquet n'arrête jamais l'action pour une trace perdue ; ici, l'action et sa trace vont ensemble.
    onRecordFailed: (erreur) => { cause = erreur; },
  });
  const ecrite = await chaine.record({ type: i.type, actor: net(i.acteur), target: net(i.cible), level: i.niveau, message: remplir(journal.textes[i.type]?.fr ?? i.type, details), meta: details, context: journal.groupe === undefined ? {} : { [journal.groupe]: groupe } });
  if (!ecrite) throw cause ?? new Error("le journal scellé n'a pas pu garder « " + i.type + ' »');
}

const MONTREES = 50;
/** Une chaîne se lit par lots : un journal de plusieurs centaines de milliers de lignes ne remplit pas la mémoire et n'arrête pas le serveur. */
const LOT = 2000;
interface Bilan { rupture: { raison: 'altered' | 'broken'; position: number } | null; verifiees: number; dernieres: Ligne[] }

async function verifierChaine(magasin: MagasinScelle, journal: JournalScelle, groupe: string): Promise<Bilan> {
  // Comptées avant la lecture : une inscription écrite pendant qu'on lit ne fait pas croire à une perte.
  const recues = await magasin.recues?.(groupe);
  const nom = journal.groupe;
  let rupture: Bilan['rupture'] = null, precedent = GENESIS_HASH, position = 0, apres = -1, dernieres: Ligne[] = [];
  for (;;) {
    const lot = await magasin.lister(groupe, apres, LOT);
    for (const l of lot) {
      if (rupture === null) {
        const { seq, ...entree } = l;
        // Une chaîne entière recopiée d'un autre groupe se tient encore : son groupe, gardé sous l'empreinte, la trahit.
        if (l.previousHash !== precedent || (recues !== undefined && seq !== position + 1)) rupture = { raison: 'broken', position };
        else if (l.hash !== hashEvent({ ...entree }) || (nom !== undefined && l.context?.[nom] !== undefined && String(l.context[nom]) !== groupe)) rupture = { raison: 'altered', position };
        else precedent = l.hash!;
        if (rupture === null) position += 1;
      }
      apres = l.seq;
    }
    dernieres = [...dernieres, ...lot].slice(-MONTREES);
    if (lot.length < LOT) break;
  }
  if (rupture === null && recues !== undefined && position < recues) rupture = { raison: 'broken', position };
  return { rupture, verifiees: position, dernieres };
}

/** Plusieurs lectures du même journal en même temps n'en font qu'une. */
const enCours = new WeakMap<MagasinScelle, Map<string, Promise<Bilan>>>();
function bilanDe(magasin: MagasinScelle, journal: JournalScelle, groupe: string): Promise<Bilan> {
  const siens = enCours.get(magasin) ?? new Map<string, Promise<Bilan>>();
  enCours.set(magasin, siens);
  const deja = siens.get(groupe);
  if (deja) return deja;
  const suite = verifierChaine(magasin, journal, groupe).finally(() => siens.delete(groupe));
  siens.set(groupe, suite);
  return suite;
}

/** La chaîne vérifiée en entier, et ses dernières inscriptions, la plus récente d'abord, dans la langue de la personne. */
export async function lireScelle(magasin: MagasinScelle, journal: JournalScelle, groupe: string, req: Request): Promise<Record<string, unknown>> {
  const { rupture, verifiees, dernieres } = await bilanDe(magasin, journal, groupe);
  return {
    intact: rupture === null,
    verifiees,
    rupture,
    entrees: [...dernieres].reverse().map((l) => {
      const texte = l.type !== undefined && Object.hasOwn(journal.textes, l.type) ? journal.textes[l.type] : undefined;
      return { seq: l.seq, type: l.type, acteur: l.actor, cible: l.target, niveau: l.level, message: texte ? remplir(choisirTexte(req, texte), l.meta ?? {}) : l.message, meta: l.meta, le: l.recordedAt, hash: l.hash };
    }),
  };
}

/** Sans base : développement et essais. */
export function creerScelleMemoire(): MagasinScelle {
  const lignes = new Map<string, Ligne[]>();
  const de = (groupe: string) => lignes.get(groupe) ?? [];
  return {
    async retenir(groupe) { return de(groupe).length + 1; },
    async derniere(groupe) { return de(groupe).at(-1) ?? null; },
    async ajouter(groupe, rang, entree) {
      const ligne = { ...entree, seq: rang };
      lignes.set(groupe, [...de(groupe), ligne]);
      journalMemoire.getStore()?.push(() => lignes.set(groupe, de(groupe).filter((l) => l !== ligne)));
    },
    async lister(groupe, apres, limite) { return structuredClone(de(groupe).filter((l) => l.seq > apres).slice(0, limite)); },
  };
}

interface BaseSql { query(texte: string, valeurs?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }
const COLONNES = 'type, actor, target, level, message, meta, context, previous_hash, recorded_at, hash';
const objet = (valeur: unknown) => (typeof valeur === 'string' ? JSON.parse(valeur) : valeur) as Record<string, unknown>;
const lire = (l: Record<string, unknown>, rang: string): Ligne => ({
  seq: Number(l[rang]), type: String(l.type), actor: String(l.actor), target: String(l.target), level: String(l.level), message: String(l.message),
  meta: objet(l.meta), context: objet(l.context), previousHash: String(l.previous_hash), recordedAt: String(l.recorded_at), hash: String(l.hash),
});
const valeursDe = (e: AuditEntry) => [e.type, e.actor, e.target, e.level, e.message, JSON.stringify(e.meta), JSON.stringify(e.context), e.previousHash, e.recordedAt, e.hash];

/** PostgreSQL, SQLite et MySQL : la table tenue par Humalis. Dans PostgreSQL et SQLite, la base refuse de changer ou d'effacer une ligne. */
export function creerScelleSql(base: BaseSql, table: string): MagasinScelle {
  return {
    async retenir(groupe) {
      const cle = table + ':' + groupe;
      await base.query('INSERT INTO humalis_scelles_rangs (cle, rang) VALUES ($1, 1) ON CONFLICT (cle) DO UPDATE SET rang = humalis_scelles_rangs.rang + 1', [cle]);
      return Number((await base.query('SELECT rang FROM humalis_scelles_rangs WHERE cle = $1', [cle])).rows[0]!.rang);
    },
    async derniere(groupe) {
      const { rows } = await base.query('SELECT rang, ' + COLONNES + ' FROM ' + table + ' WHERE groupe = $1 ORDER BY rang DESC LIMIT 1', [groupe]);
      return rows[0] ? lire(rows[0], 'rang') : null;
    },
    async ajouter(groupe, rang, entree) {
      await base.query('INSERT INTO ' + table + ' (groupe, rang, ' + COLONNES + ') VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)', [groupe, rang, ...valeursDe(entree)]);
    },
    async lister(groupe, apres, limite) {
      return (await base.query('SELECT rang, ' + COLONNES + ' FROM ' + table + ' WHERE groupe = $1 AND rang > $2 ORDER BY rang LIMIT ' + limite, [groupe, apres])).rows.map((l) => lire(l, 'rang'));
    },
    async recues(groupe) {
      return Number((await base.query('SELECT rang FROM humalis_scelles_rangs WHERE cle = $1', [table + ':' + groupe])).rows[0]?.rang ?? 0);
    },
  };
}

/** Au démarrage : les tables, et ce qui les protège dans la base. */
export async function preparerScellesSql(base: BaseSql, tables: string[], genre: 'postgres' | 'sqlite' | 'mysql'): Promise<void> {
  const rangs = 'CREATE TABLE IF NOT EXISTS humalis_scelles_rangs (cle TEXT PRIMARY KEY, rang BIGINT NOT NULL)';
  const formes = tables.map((t) => 'CREATE TABLE IF NOT EXISTS ' + t + ' (groupe TEXT NOT NULL, rang BIGINT NOT NULL, type TEXT NOT NULL, actor TEXT NOT NULL, target TEXT NOT NULL, level TEXT NOT NULL, message TEXT NOT NULL, meta TEXT NOT NULL, context TEXT NOT NULL, previous_hash TEXT NOT NULL, recorded_at TEXT NOT NULL, hash TEXT NOT NULL, PRIMARY KEY (groupe, rang), UNIQUE (groupe, previous_hash))');
  if (genre === 'postgres') {
    const refus = ' EXECUTE FUNCTION humalis_scelle_refus()';
    const parLigne = ' FOR EACH ROW', parGeste = ' FOR EACH STATEMENT';
    // Vider la table d'un coup ne passe pas par ses lignes, et le compte des inscriptions reçues ne s'efface ni ne recule.
    const gardes: [table: string, nom: string, quand: string][] = [
      ...tables.map((t): [string, string, string] => [t, t + '_garde', 'BEFORE UPDATE OR DELETE ON ' + t + parLigne + refus]),
      ...[...tables, 'humalis_scelles_rangs'].map((t): [string, string, string] => [t, t + '_vider', 'BEFORE TRUNCATE ON ' + t + parGeste + refus]),
      ['humalis_scelles_rangs', 'humalis_scelles_rangs_garde', 'BEFORE DELETE ON humalis_scelles_rangs' + parLigne + refus],
      ['humalis_scelles_rangs', 'humalis_scelles_rangs_recul', 'BEFORE UPDATE ON humalis_scelles_rangs' + parLigne + ' WHEN (NEW.rang <= OLD.rang OR NEW.cle <> OLD.cle)' + refus],
    ];
    // Tout est déjà en place : rien à verrouiller. Un exemplaire qui démarre ne gêne pas celui qui inscrit en ce moment.
    const { rows } = await base.query("SELECT count(*) AS n FROM unnest($1::text[], $2::text[]) AS g(t, nom) JOIN pg_trigger d ON d.tgrelid = to_regclass(quote_ident(current_schema()) || '.' || g.t) AND d.tgname = g.nom AND d.tgenabled <> 'D'", [gardes.map(([t]) => t), gardes.map(([, nom]) => nom)]);
    if (Number(rows[0]?.n) === gardes.length) return;
    // Deux exemplaires qui démarrent ensemble passent l'un après l'autre. Les tables se retiennent dans l'ordre d'une inscription : le compte, puis le journal.
    await base.query(["SELECT pg_advisory_xact_lock(hashtextextended('humalis_tables', 0))", rangs, ...formes,
      'LOCK TABLE ' + ['humalis_scelles_rangs', ...tables].join(', ') + ' IN ACCESS EXCLUSIVE MODE',
      "CREATE OR REPLACE FUNCTION humalis_scelle_refus() RETURNS trigger LANGUAGE plpgsql AS 'BEGIN RAISE EXCEPTION ''journal scellé : une inscription ne se change pas et ne s''''efface pas''; END'",
      ...gardes.flatMap(([t, nom, quand]) => ['DROP TRIGGER IF EXISTS ' + nom + ' ON ' + t, 'CREATE TRIGGER ' + nom + ' ' + quand]),
    ].join('; '));
    return;
  }
  for (const forme of [rangs, ...formes]) await base.query(forme);
  if (genre === 'sqlite') {
    await base.query("CREATE TRIGGER IF NOT EXISTS humalis_scelles_rangs_delete BEFORE DELETE ON humalis_scelles_rangs BEGIN SELECT RAISE(ABORT, 'journal scellé : le compte des inscriptions ne s''efface pas'); END");
    for (const t of tables) for (const geste of ['UPDATE', 'DELETE']) {
      await base.query('CREATE TRIGGER IF NOT EXISTS ' + t + '_' + geste.toLowerCase() + ' BEFORE ' + geste + ' ON ' + t + " BEGIN SELECT RAISE(ABORT, 'journal scellé : une inscription ne se change pas'); END");
    }
  }
}

/** Une table qui existe déjà (PostgreSQL) : Humalis ne la crée ni ne la change. */
export interface TableScellee { journal: string; ligne: number; table: string; colonne?: string }
const cite = (nom: string) => nom.split('.').map((n) => '"' + n + '"').join('.');

export function creerScelleExistant(base: BaseSql, t: TableScellee): MagasinScelle {
  const table = cite(t.table);
  const ou = t.colonne === undefined ? '' : ' WHERE ' + cite(t.colonne) + ' = $1';
  const qui = (groupe: string) => (t.colonne === undefined ? [] : [groupe]);
  return {
    async retenir(groupe) {
      await base.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', ['humalis_scelle:' + t.table + ':' + groupe]);
      return 0;
    },
    async derniere(groupe) {
      const { rows } = await base.query('SELECT seq, ' + COLONNES + ' FROM ' + table + ou + ' ORDER BY seq DESC LIMIT 1', qui(groupe));
      return rows[0] ? lire(rows[0], 'seq') : null;
    },
    async ajouter(groupe, _rang, entree) {
      const avec = t.colonne === undefined ? '' : cite(t.colonne) + ', ';
      const valeurs = [...qui(groupe), ...valeursDe(entree)];
      await base.query('INSERT INTO ' + table + ' (' + avec + COLONNES + ') VALUES (' + valeurs.map((_, i) => '$' + (i + 1)).join(', ') + ')', valeurs).catch((erreur: { code?: unknown }) => {
        // Un autre programme, qui ne partage pas ce verrou, vient de suivre la même inscription : l'action recommence après la sienne.
        throw erreur.code === '23505' ? Object.assign(erreur, { rejouable: true }) : erreur;
      });
    },
    async lister(groupe, apres, limite) {
      const suite = [...qui(groupe), apres];
      return (await base.query('SELECT seq, ' + COLONNES + ' FROM ' + table + (ou ? ou + ' AND' : ' WHERE') + ' seq > $' + suite.length + ' ORDER BY seq LIMIT ' + limite, suite)).rows.map((l) => lire(l, 'seq'));
    },
  };
}

/** Au démarrage : la table a les colonnes du journal chaîné d'Astratra. Sinon, le serveur ne démarre pas et dit tout. */
export async function verifierScellesExistants(base: BaseSql, tables: TableScellee[]): Promise<void> {
  const fautes: string[] = [];
  for (const t of tables) {
    const ici = ' (journal scelle ' + t.journal + ', ligne ' + t.ligne + ').';
    const { rows } = await base.query('SELECT a.attname AS nom, format_type(a.atttypid, NULL) AS type, a.atthasdef OR a.attidentity <> $2 AS rempli, a.attnotnull AS obligatoire FROM pg_attribute a WHERE a.attrelid = to_regclass($1) AND a.attnum > 0 AND NOT a.attisdropped', [cite(t.table), '']);
    if (rows.length === 0) { fautes.push('la table « ' + t.table + " » n'existe pas" + ici); continue; }
    const colonnes = new Map(rows.map((l) => [String(l.nom), l]));
    const veut = (nom: string, types: string[]) => {
      const c = colonnes.get(nom);
      if (!c) fautes.push('la colonne « ' + nom + ' » manque dans la table « ' + t.table + ' »' + ici);
      else if (types.length && !types.includes(String(c.type))) fautes.push('la colonne « ' + nom + ' » de la table « ' + t.table + ' » est de type ' + String(c.type) + ' : il faut ' + types.join(' ou ') + ici);
    };
    // « recorded_at » en texte : une date réécrite par la base changerait l'empreinte.
    for (const nom of ['type', 'actor', 'target', 'level', 'message', 'previous_hash', 'recorded_at', 'hash']) veut(nom, ['text', 'character varying']);
    for (const nom of ['meta', 'context']) veut(nom, ['jsonb', 'json', 'text']);
    veut('seq', ['bigint', 'integer']);
    if (colonnes.get('seq') && !colonnes.get('seq')!.rempli) fautes.push('la colonne « seq » de la table « ' + t.table + ' » doit se numéroter seule' + ici);
    if (t.colonne !== undefined) veut(t.colonne, []);
    const ecrites = new Set([...COLONNES.split(', '), 'seq', ...(t.colonne === undefined ? [] : [t.colonne])]);
    for (const c of rows) if (c.obligatoire && !c.rempli && !ecrites.has(String(c.nom))) fautes.push('la colonne « ' + String(c.nom) + ' » de la table « ' + t.table + ' » est obligatoire, et un journal scellé ne la remplit pas' + ici);
  }
  if (fautes.length) throw new Error('La base ne convient pas au journal scellé :\n- ' + fautes.join('\n- '));
}

/** Une base de documents : une collection par journal. */
export function creerScelleDocuments(base: BaseDocuments, nom: string): MagasinScelle {
  type Document = { _id: string; groupe: string; rang: number; entree: AuditEntry };
  const collection = () => base.collection<Document>(nom);
  const rangs = () => base.collection<{ _id: string; rang: number }>('humalis_scelles_rangs');
  return {
    async retenir(groupe) {
      const cle = nom + ':' + groupe;
      await rangs().updateOne({ _id: cle }, { $inc: { rang: 1 } }, base.o({ upsert: true }));
      return (await rangs().findOne({ _id: cle }, base.o()))!.rang;
    },
    async derniere(groupe) { return (await collection().find({ groupe }, base.o()).sort({ rang: -1 }).limit(1).toArray())[0]?.entree ?? null; },
    async ajouter(groupe, rang, entree) { await collection().insertOne({ _id: groupe + '|' + rang, groupe, rang, entree }, base.o()); },
    async lister(groupe, apres, limite) { return (await collection().find({ groupe, rang: { $gt: apres } }, base.o()).sort({ rang: 1 }).limit(limite).toArray()).map((d) => ({ ...d.entree, seq: d.rang })); },
    async recues(groupe) { return (await rangs().findOne({ _id: nom + ':' + groupe }, base.o()))?.rang ?? 0; },
  };
}

export async function preparerScellesDocuments(base: BaseDocuments, noms: string[]): Promise<void> {
  for (const nom of ['humalis_scelles_rangs', ...noms]) {
    // Un autre exemplaire l'a peut-être créée en même temps.
    await base.db.createCollection(nom).catch((erreur: unknown) => { if ((erreur as { code?: number }).code !== 48) throw erreur; });
    if (nom !== 'humalis_scelles_rangs') await base.collection(nom).createIndex({ groupe: 1, rang: 1 });
  }
}
`;
