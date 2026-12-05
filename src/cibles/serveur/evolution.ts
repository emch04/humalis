/**
 * Quand la donnée change dans le programme, les fiches déjà enregistrées restent telles qu'elles ont été
 * écrites. Le serveur produit fait le reste :
 *
 * - au démarrage, un champ renommé garde sa valeur et un champ ajouté reçoit sa valeur « au depart »
 *   (codeEvolutionEtDeparts, dans projet.ts) ;
 * - une lecture ne rend que les champs de la donnée d'aujourd'hui : un champ retiré du programme reste
 *   dans la base, il n'en sort plus (le troisième argument de creerStockagePostgres) ;
 * - « npm run verification » lit toutes les fiches et dit lesquelles ne suivent plus la donnée ;
 *   « --nettoyer » efface de la base les champs retirés.
 */
import type { ServeurRI } from '../../ri/types.js';
import { codeReglagesPostgres } from './connexion-postgres.js';

type Donnee = ServeurRI['donnees'][number];

/**
 * Les données que le programme sert par ses propres routes. Celles du temps réel (discussions, salles,
 * présence) sont écrites et relues par le serveur lui-même : elles ne passent pas par ici.
 */
export const donneesServies = (serveur: ServeurRI): Donnee[] => serveur.donnees.filter((d) => serveur.routes.some((r) => r.donnee === d.nom && !r.interne));

/** Les champs qu'une lecture rend, tels qu'ils sont écrits dans la base ; rien pour une donnée du temps réel. */
export function champsRendus(serveur: ServeurRI, donnee: Donnee, camel: (nom: string) => string): string[] | undefined {
  return donneesServies(serveur).includes(donnee) ? donnee.champs.map((c) => camel(c.nom)) : undefined;
}

/**
 * src/humalis/migrations.ts : les migrations calculées par le compilateur depuis les données (renommages « autrefois »,
 * valeurs de départ des champs ajoutés, schéma des tables), appliquées au démarrage dans l'ordre, une seule fois,
 * même avec plusieurs exemplaires du serveur.
 */
export function migrationsTs(serveur: ServeurRI, camel: (nom: string) => string, nomTable: (nom: string) => string): string {
  interface Etape {
    id: string;
    table: string;
    postgres: string[];
    sqlite: { sql: string; params: unknown[] }[];
    mysql: { sql: string; params: unknown[] }[];
    mongo: { filter: Record<string, unknown>; update: Record<string, unknown> }[];
  }
  const etapes: Etape[] = [];
  let numero = 1;
  const pad = (n: number) => String(n).padStart(4, '0');
  const cheminSqlite = (champ: string) => `'$."${champ.replace(/["'\\]/g, '')}"'`;

  for (const d of serveur.donnees) {
    const table = nomTable(d.nom);
    const renommes = d.champs.filter((c) => c.avant !== undefined).map((c) => [camel(c.nom), camel(c.avant!)] as const);
    for (const [nouveau, ancien] of renommes) {
      etapes.push({
        id: `${pad(numero++)}_renommer_${table}_${ancien}_${nouveau}`,
        table,
        postgres: [
          `CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY, data JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now())`,
          `UPDATE ${table} SET data = (data - '${ancien}') || jsonb_build_object('${nouveau}', data->'${ancien}') WHERE data ? '${ancien}' AND NOT data ? '${nouveau}'`,
        ],
        sqlite: [
          {
            sql: `UPDATE ${table} SET data = json_remove(json_set(data, ${cheminSqlite(nouveau)}, json(data -> ${cheminSqlite(ancien)})), ${cheminSqlite(ancien)}) WHERE json_type(data, ${cheminSqlite(ancien)}) IS NOT NULL AND json_type(data, ${cheminSqlite(nouveau)}) IS NULL`,
            params: [],
          },
        ],
        mysql: [
          {
            sql: `UPDATE ${table} SET data = JSON_REMOVE(JSON_SET(data, ?, JSON_EXTRACT(data, ?)), ?) WHERE JSON_CONTAINS_PATH(data, 'one', ?) AND NOT JSON_CONTAINS_PATH(data, 'one', ?)`,
            params: [`$."${nouveau}"`, `$."${ancien}"`, `$."${ancien}"`, `$."${ancien}"`, `$."${nouveau}"`],
          },
        ],
        mongo: [
          {
            filter: { [`data.${ancien}`]: { $exists: true }, [`data.${nouveau}`]: { $exists: false } },
            update: { $rename: { [`data.${ancien}`]: `data.${nouveau}` } },
          },
        ],
      });
    }
    const defauts = d.champs.flatMap((c) => ((c.regle?.genre === 'depart' || c.regle?.genre === 'defaut') && c.regle.valeur.genre === 'valeur' ? [[camel(c.nom), c.regle.valeur.valeur] as const] : []));
    for (const [champ, valeur] of defauts) {
      etapes.push({
        id: `${pad(numero++)}_defaut_${table}_${champ}`,
        table,
        postgres: [
          `CREATE TABLE IF NOT EXISTS ${table} (id TEXT PRIMARY KEY, data JSONB NOT NULL, cree_le TIMESTAMPTZ NOT NULL DEFAULT now())`,
          `UPDATE ${table} SET data = data || '${JSON.stringify({ [champ]: valeur }).replace(/'/g, "''")}'::jsonb WHERE NOT data ? '${champ}'`,
        ],
        sqlite: [
          {
            sql: `UPDATE ${table} SET data = json_set(data, ${cheminSqlite(champ)}, json($1)) WHERE json_type(data, ${cheminSqlite(champ)}) IS NULL`,
            params: [JSON.stringify(valeur)],
          },
        ],
        mysql: [
          {
            sql: `UPDATE ${table} SET data = JSON_SET(data, ?, JSON_EXTRACT(?, '$')) WHERE NOT JSON_CONTAINS_PATH(data, 'one', ?)`,
            params: [`$."${champ}"`, JSON.stringify(valeur), `$."${champ}"`],
          },
        ],
        mongo: [
          {
            filter: { [`data.${champ}`]: { $exists: false } },
            update: { $set: { [`data.${champ}`]: valeur } },
          },
        ],
      });
    }
  }

  return `// Produit par Humalis : migrations calculées depuis les données, appliquées au démarrage dans l'ordre, une seule fois.
import type pg from 'pg';
import { preparerTableSqlite, type BaseSqlite } from './sqlite.js';
import { preparerTableMysql, type BaseMysql } from './mysql.js';
import { enDouble, preparerCollection, type BaseDocuments } from './documents.js';

interface EtapeMigration {
  id: string;
  table: string;
  postgres: string[];
  sqlite: { sql: string; params: unknown[] }[];
  mysql: { sql: string; params: unknown[] }[];
  mongo: { filter: Record<string, unknown>; update: Record<string, unknown> }[];
}

const MIGRATIONS: EtapeMigration[] = ${JSON.stringify(etapes, null, 2)};

export async function appliquerMigrations(cible: {
  pool?: pg.Pool;
  sqlite?: BaseSqlite;
  mysql?: BaseMysql;
  documents?: BaseDocuments;
}): Promise<number> {
  if (MIGRATIONS.length === 0) return 0;
  const maintenant = Date.now();
  let appliquees = 0;

  if (cible.pool) {
    const client = await cible.pool.connect();
    try {
      await client.query('SELECT pg_advisory_lock(728391)');
      await client.query('CREATE TABLE IF NOT EXISTS humalis_migrations (id TEXT PRIMARY KEY, appliquee_le BIGINT NOT NULL)');
      for (const m of MIGRATIONS) {
        const res = await client.query('INSERT INTO humalis_migrations (id, appliquee_le) VALUES ($1, $2) ON CONFLICT (id) DO NOTHING RETURNING id', [m.id, maintenant]);
        if (res.rowCount && res.rowCount > 0) {
          for (const sql of m.postgres) await client.query(sql);
          appliquees++;
        }
      }
    } finally {
      await client.query('SELECT pg_advisory_unlock(728391)').catch(() => undefined);
      client.release();
    }
    return appliquees;
  }

  if (cible.sqlite) {
    const avecRetry = async <T>(fn: () => Promise<T>): Promise<T> => {
      for (let essai = 0; essai < 20; essai++) {
        try {
          return await fn();
        } catch (e) {
          if (String((e as { message?: unknown })?.message ?? '').includes('database is locked') && essai < 19) {
            await new Promise((r) => setTimeout(r, 15));
            continue;
          }
          throw e;
        }
      }
      return fn();
    };
    await avecRetry(() => cible.sqlite!.query('CREATE TABLE IF NOT EXISTS humalis_migrations (id TEXT PRIMARY KEY, appliquee_le INTEGER NOT NULL)'));
    for (const m of MIGRATIONS) {
      await avecRetry(() => preparerTableSqlite(cible.sqlite!, m.table));
      const res = await avecRetry(() => cible.sqlite!.query('INSERT OR IGNORE INTO humalis_migrations (id, appliquee_le) VALUES ($1, $2)', [m.id, maintenant]));
      if (res.rowCount > 0) {
        for (const op of m.sqlite) await avecRetry(() => cible.sqlite!.query(op.sql, op.params));
        appliquees++;
      }
    }
    return appliquees;
  }

  if (cible.mysql) {
    await cible.mysql.natif('CREATE TABLE IF NOT EXISTS humalis_migrations (id VARCHAR(191) PRIMARY KEY, appliquee_le BIGINT NOT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin');
    await cible.mysql.natif("SELECT GET_LOCK('humalis_migrations', 30)");
    try {
      for (const m of MIGRATIONS) {
        await preparerTableMysql(cible.mysql, m.table);
        const res = await cible.mysql.natif('INSERT IGNORE INTO humalis_migrations (id, appliquee_le) VALUES (?, ?)', [m.id, maintenant]);
        if (res.rowCount > 0) {
          for (const op of m.mysql) await cible.mysql.natif(op.sql, op.params);
          appliquees++;
        }
      }
    } finally {
      await cible.mysql.natif("SELECT RELEASE_LOCK('humalis_migrations')").catch(() => undefined);
    }
    return appliquees;
  }

  if (cible.documents) {
    const col = cible.documents.collection<{ _id: string; appliqueeLe: number }>('humalis_migrations');
    for (const m of MIGRATIONS) {
      try {
        await col.insertOne({ _id: m.id, appliqueeLe: maintenant });
      } catch (e) {
        if (enDouble(e)) continue;
        throw e;
      }
      await preparerCollection(cible.documents, m.table)();
      for (const op of m.mongo) await cible.documents.collection(m.table).updateMany(op.filter, op.update);
      appliquees++;
    }
    return appliquees;
  }

  return 0;
}
`;
}

/** Dans src/humalis/verifier.ts : ce qui ne va plus dans une fiche déjà enregistrée. */
export const DEFAUTS_TS = `/** Un défaut d'une fiche déjà enregistrée, au regard de la donnée d'aujourd'hui. */
export interface DefautFiche {
  champ: string;
  /** « retire » : le champ n'est plus dans la donnée ; « absent » : la fiche ne l'a pas ; « type » et « limite » : sa valeur ne serait plus acceptée. */
  genre: 'retire' | 'absent' | 'type' | 'limite';
  detail: string;
}

/**
 * Ce qui ne va plus dans une fiche déjà enregistrée : les mêmes vérifications qu'à une création, sans rien
 * changer. « npm run verification » s'en sert sur toutes les fiches.
 */
export function defautsDeLaFiche(
  schema: Schema,
  fiche: Record<string, unknown>,
  regles: { duSite?: string[]; nonVides?: string[]; bornes?: Record<string, Bornes> } = {},
): DefautFiche[] {
  const defauts: DefautFiche[] = [];
  for (const cle of Object.keys(fiche)) {
    if (cle !== 'id' && !Object.hasOwn(schema, cle)) defauts.push({ champ: cle, genre: 'retire', detail: "n'est plus dans la donnée" });
  }
  for (const champ of Object.keys(schema)) {
    const valeur = Object.hasOwn(fiche, champ) ? fiche[champ] : undefined;
    if (valeur === undefined) {
      defauts.push({ champ, genre: 'absent', detail: "n'a pas de valeur" });
      continue;
    }
    const chemin = schema[champ] === 'image' && regles.duSite?.includes(champ) === true && estDuSite(valeur);
    if (!chemin && !conforme(schema[champ], valeur)) {
      defauts.push({ champ, genre: 'type', detail: \`doit être \${decrire(schema[champ])}\` });
      continue;
    }
    if (regles.nonVides?.includes(champ) && (Array.isArray(valeur) ? valeur.length === 0 : typeof valeur === 'string' && valeur.trim() === '')) {
      defauts.push({ champ, genre: 'limite', detail: 'ne doit pas être vide' });
      continue;
    }
    const faute = chemin ? undefined : horsBornes(valeur, regles.bornes?.[champ]);
    if (faute) defauts.push({ champ, genre: 'limite', detail: faute });
  }
  return defauts;
}
`;

interface Noms {
  camel(nom: string): string;
  table(donnee: string): string;
  schema(donnee: string): string;
}

/** Les règles d'une donnée, comme le serveur les applique à une création (limites, champs non vides, images du site). */
function reglesDe(donnee: Donnee, camel: (nom: string) => string): { duSite?: string[]; nonVides?: string[]; bornes?: Record<string, unknown> } {
  const duSite = donnee.champs.filter((c) => c.regle?.genre === 'site').map((c) => camel(c.nom));
  const nonVides = donnee.champs.filter((c) => c.nonVide).map((c) => camel(c.nom));
  const bornes = Object.fromEntries(donnee.champs.filter((c) => c.bornes !== undefined).map((c) => [camel(c.nom), c.bornes]));
  return { ...(duSite.length ? { duSite } : {}), ...(nonVides.length ? { nonVides } : {}), ...(Object.keys(bornes).length ? { bornes } : {}) };
}

/** scripts/verifier-donnees.mjs : « npm run verification ». */
export function verifierDonneesMjs(serveur: ServeurRI, noms: Noms): string {
  const donnees = donneesServies(serveur).map((d) => ({
    nom: d.nom,
    table: noms.table(d.nom),
    schema: noms.schema(d.nom),
    regles: reglesDe(d, noms.camel),
    // « telephone : texte (avant "tel") » : l'ancien nom n'est pas un champ retiré, le serveur le reprend à son démarrage.
    anciens: d.champs.flatMap((c) => (c.avant !== undefined ? [noms.camel(c.avant)] : [])),
  }));
  return `// Produit par Humalis : vérifie que les fiches déjà enregistrées suivent la donnée d'aujourd'hui (serveur « ${serveur.nom.replace(/[\\`$]/g, '')} »).
//
//   npm run verification                 → ce qui ne va plus, donnée par donnée ; rien n'est changé
//   npm run verification -- --detail     → avec l'identifiant des fiches (20 au plus par ligne)
//   npm run verification -- --nettoyer   → efface des fiches les champs retirés du programme (sauvegarde d'abord)
//
// À lancer après « npm run build », quand le programme a changé ses données : avant de démarrer le nouveau
// serveur, puis après. Une lecture ne rend déjà que les champs de la donnée d'aujourd'hui : un champ retiré
// ne sort plus du serveur, mais il reste dans la base tant que « --nettoyer » ne l'a pas effacé.
// Le script rend 1 quand une valeur n'est plus du bon type ou sort de ses limites, 0 sinon.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

${codeReglagesPostgres(false)}

const DONNEES = ${JSON.stringify(donnees)};

const url = process.env.DATABASE_URL;
const fichierSqlite = process.env.HUMALIS_BASE?.trim();
if (!url && !fichierSqlite) {
  console.error('Ni DATABASE_URL ni HUMALIS_BASE : les données sont en mémoire et il n\\'y a rien à vérifier.');
  process.exit(1);
}
if (!existsSync(fileURLToPath(new URL('../dist/src/humalis/verifier.js', import.meta.url)))) {
  console.error('Le serveur n\\'est pas construit : lance d\\'abord « npm run build ».');
  process.exit(1);
}
const { defautsDeLaFiche } = await import('../dist/src/humalis/verifier.js');
const schemas = await import('../dist/src/donnees.js');
const nettoyer = process.argv.includes('--nettoyer');
const detail = process.argv.includes('--detail');

const TITRES = { type: 'du mauvais type', limite: 'hors de ses limites', absent: 'sans valeur', retire: 'retiré du programme, encore dans la base', renomme: 'renommé, repris au prochain démarrage du serveur' };
const pluriel = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');
let fautes = 0;
/** Les champs retirés trouvés dans chaque table. */
const retires = new Map();

/** Une donnée, fiche après fiche : ce qui ne suit plus la donnée d'aujourd'hui. */
function ouvrirCompte(donnee) {
  const compte = { total: 0, saines: 0, trouves: new Map() };
  return {
    voir(id, data) {
      compte.total++;
      const defauts = defautsDeLaFiche(schemas[donnee.schema], data ?? {}, donnee.regles);
      if (defauts.length === 0) compte.saines++;
      for (const defaut of defauts) {
        const genre = defaut.genre === 'retire' && donnee.anciens.includes(defaut.champ) ? 'renomme' : defaut.genre;
        const cle = JSON.stringify([genre, defaut.champ, genre === 'type' || genre === 'limite' ? defaut.detail : '']);
        const entree = compte.trouves.get(cle) ?? { nombre: 0, ids: [] };
        entree.nombre++;
        if (entree.ids.length < 20) entree.ids.push(String(id));
        compte.trouves.set(cle, entree);
        if (genre === 'type' || genre === 'limite') fautes++;
        if (genre === 'retire') retires.set(donnee.table, (retires.get(donnee.table) ?? new Set()).add(defaut.champ));
      }
    },
    dire() {
      const { total, saines, trouves } = compte;
      console.log('« ' + donnee.nom + ' » : ' + pluriel(total, 'fiche') + ', ' + (saines === total ? 'toutes suivent la donnée.' : saines === 0 ? 'aucune ne suit la donnée.' : saines + (saines > 1 ? ' suivent' : ' suit') + ' la donnée.'));
      for (const genre of ['type', 'limite', 'absent', 'renomme', 'retire']) {
        for (const [cle, entree] of trouves) {
          const [g, champ, precision] = JSON.parse(cle);
          if (g !== genre) continue;
          console.log('  - « ' + champ + ' » ' + TITRES[g] + (precision ? ' (' + precision + ')' : '') + ' : ' + pluriel(entree.nombre, 'fiche'));
          if (detail) console.log('      ' + entree.ids.join(', ') + (entree.nombre > entree.ids.length ? ', …' : ''));
        }
      }
    },
  };
}
const pasDeTable = (donnee) => console.log('« ' + donnee.nom + ' » : pas encore de table (le serveur la crée à son premier démarrage).');
const direEfface = (table, noms, combien) => console.log('\\n' + table + ' : ' + noms.map((n) => '« ' + n + ' »').join(', ') + ' effacé' + (noms.length > 1 ? 's' : '') + ' de ' + pluriel(combien, 'fiche') + '.');
const conclure = () => {
  if (retires.size > 0 && !nettoyer) console.log('\\nLes champs retirés ne sortent plus du serveur. Pour les effacer de la base : npm run sauvegarde, puis npm run verification -- --nettoyer');
  if (nettoyer && retires.size === 0) console.log('\\nAucun champ retiré à effacer.');
  if (fautes > 0) console.log('\\n' + pluriel(fautes, 'valeur') + " ne " + (fautes > 1 ? 'seraient' : 'serait') + ' plus acceptée' + (fautes > 1 ? 's' : '') + " aujourd'hui : corrige " + (fautes > 1 ? 'ces fiches' : 'cette fiche') + " (une modification par un admin), ou élargis la limite dans le programme.");
};

if (fichierSqlite) {
  // SQLite : le fichier est lu sans être changé ; « --nettoyer » le rouvre pour écrire, dans une seule transaction.
  const { DatabaseSync } = await import('node:sqlite');
  if (!existsSync(fichierSqlite)) {
    console.error('La base SQLite « ' + fichierSqlite + ' » n\\'existe pas encore : le serveur la crée à son premier démarrage.');
    process.exit(1);
  }
  try {
    const base = new DatabaseSync(fichierSqlite, { readOnly: true });
    for (const donnee of DONNEES) {
      if (!base.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(donnee.table)) {
        pasDeTable(donnee);
        continue;
      }
      const compte = ouvrirCompte(donnee);
      for (const ligne of base.prepare('SELECT id, data FROM ' + donnee.table + ' ORDER BY ordre').iterate()) compte.voir(ligne.id, JSON.parse(String(ligne.data)));
      compte.dire();
    }
    base.close();
    if (nettoyer && retires.size > 0) {
      const ecriture = new DatabaseSync(fichierSqlite);
      ecriture.exec('PRAGMA busy_timeout = 5000; BEGIN IMMEDIATE');
      try {
        for (const [table, champs] of retires) {
          const noms = [...champs];
          const changer = ecriture.prepare('UPDATE ' + table + ' SET data = ? WHERE id = ?');
          let combien = 0;
          for (const ligne of ecriture.prepare('SELECT id, data FROM ' + table).all()) {
            const fiche = JSON.parse(String(ligne.data));
            if (!noms.some((n) => Object.hasOwn(fiche, n))) continue;
            for (const n of noms) delete fiche[n];
            changer.run(JSON.stringify(fiche), ligne.id);
            combien++;
          }
          direEfface(table, noms, combien);
        }
        ecriture.exec('COMMIT');
      } catch (erreur) {
        ecriture.exec('ROLLBACK');
        throw erreur;
      } finally {
        ecriture.close();
      }
    }
    conclure();
  } catch (erreur) {
    console.error('La vérification a échoué : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
    process.exit(1);
  }
  process.exit(fautes > 0 ? 1 : 0);
}

// MySQL, MariaDB ou une base de documents : la même lecture, par le module de cette base.
if (/^(mysql|mariadb|mongodb(\\+srv)?):\\/\\//i.test(url)) {
  const { verifier } = await import(/^mongodb/i.test(url) ? './bases/documents.mjs' : './bases/mysql.mjs');
  try {
    await verifier({ url, donnees: DONNEES, ouvrirCompte, pasDeTable, direEfface, retires, nettoyer });
    conclure();
  } catch (erreur) {
    console.error('La vérification a échoué : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
    process.exit(1);
  }
  process.exit(fautes > 0 ? 1 : 0);
}

const client = nouveauClientPostgres(url, pg);
await client.connect();
try {
  // Toutes les tables au même instant, en lecture seule : le serveur peut continuer de tourner.
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  for (const donnee of DONNEES) {
    const existe = (await client.query('SELECT to_regclass($1) AS t', [donnee.table])).rows[0].t !== null;
    if (!existe) {
      pasDeTable(donnee);
      continue;
    }
    const curseur = 'verification_' + donnee.table;
    await client.query('DECLARE ' + curseur + ' NO SCROLL CURSOR FOR SELECT id, data FROM ' + donnee.table + ' ORDER BY cree_le, id');
    const compte = ouvrirCompte(donnee);
    for (;;) {
      const { rows } = await client.query('FETCH 500 FROM ' + curseur);
      if (rows.length === 0) break;
      for (const ligne of rows) compte.voir(ligne.id, ligne.data);
    }
    await client.query('CLOSE ' + curseur);
    compte.dire();
  }
  await client.query('COMMIT');

  if (nettoyer && retires.size > 0) {
    // Tout ou rien : une table qui échoue, et aucune n'est changée.
    await client.query('BEGIN');
    try {
      for (const [table, champs] of retires) {
        const noms = [...champs];
        const resultat = await client.query('UPDATE ' + table + ' SET data = data - $1::text[] WHERE data ?| $1::text[]', [noms]);
        direEfface(table, noms, resultat.rowCount ?? 0);
      }
      await client.query('COMMIT');
    } catch (erreur) {
      await client.query('ROLLBACK');
      throw erreur;
    }
  }
  conclure();
} catch (erreur) {
  console.error('La vérification a échoué : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
  process.exitCode = 1;
} finally {
  await client.end();
}
if (fautes > 0) process.exitCode = 1;
process.exit(process.exitCode ?? 0);
`;
}

/** Dans le LISEZMOI du serveur produit, à la suite de « En production ». */
export const LISEZMOI_EVOLUTION = `- **Changer les données** : une lecture ne rend que les champs de la donnée d'aujourd'hui ; un champ retiré du programme reste dans la base mais n'en sort plus. \`npm run verification\` (après \`npm run build\`) lit toutes les fiches et dit lesquelles ne suivent plus la donnée : champ retiré, champ sans valeur, mauvais type, valeur hors de ses limites ; \`-- --detail\` donne les identifiants. Rien n'est changé. \`npm run verification -- --nettoyer\` efface de la base les champs retirés : fais une sauvegarde avant, c'est sans retour.
`;
