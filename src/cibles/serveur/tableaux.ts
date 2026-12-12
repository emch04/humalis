/**
 * Les tableaux de données dans le serveur produit (zone « données et analyse », D7) : src/humalis/tableaux.mjs, écrit
 * seulement si une tâche ou une action lit un tableau.
 *
 * Le même code que le programme Node pour le calcul (repli, SQL, décimaux : tableaux-js.ts), et, propre au serveur :
 * - les fichiers lus dans un seul dossier, HUMALIS_DOSSIER_TABLEAUX (par défaut donnees-tableaux/, où la compilation
 *   recopie ceux qu'elle a lus), jamais en dehors, liens symboliques compris ;
 * - DuckDB (@duckdb/node-api, dépendance facultative) appelé sans bloquer le serveur : une lecture qui attend sa réponse
 *   lève une attente, et attendreTableauHumalis relance le calcul quand elle arrive (chaque appel a sa propre réserve
 *   de réponses : deux requêtes en même temps ne se mêlent pas, et un fichier changé est relu) ;
 * - DuckDB fermé avant toute requête : ni extension, ni réseau, ni fichier hors du dossier, réglages verrouillés ;
 *   mémoire et fils par le .env (HUMALIS_DUCKDB_MEMOIRE, HUMALIS_DUCKDB_FILS).
 */
import { MACROS_SQL } from '../commun/tableaux-sql.js';
import { TABLEAUX_JS } from '../commun/tableaux-js.js';
import { DECIMAUX_OCTETS_JS } from '../web/decimaux-octets.js';
import { MATHS_EXACTES_JS } from '../commun/maths-exactes-js.js';

/** Ce que le code produit du serveur importe de tableaux.mjs. */
export const NOMS_TABLEAUX_SERVEUR = ['attendreTableauHumalis', 'tableauHumalis', 'agregerHumalis', 'calculLigneHumalis', 'compareLigneHumalis', 'decalerLigneHumalis', 'fonctionLigneHumalis', 'decimalHumalis', 'estDecimalHumalis'];

/** La version de @duckdb/node-api proposée au serveur (la même que les essais du programme Node). */
export const VERSION_DUCKDB_SERVEUR = '2.0.1-r.1';

const PRIMITIVES = String.raw`
// ─── Les tableaux dans le serveur ────────────────────────────────────────

const CONSEIL_DUCKDB_HUMALIS = ' Installez-le dans le serveur : npm install @duckdb/node-api';

/** Le seul dossier où les tableaux du serveur lisent leurs fichiers. */
const DOSSIER_TABLEAUX_HUMALIS = resolveTableauxHumalis(process.env.HUMALIS_DOSSIER_TABLEAUX || 'donnees-tableaux');

/** Le chemin d'un fichier du dossier des tableaux : refusé s'il en sort (« .. », chemin absolu, lien symbolique). */
function cheminSurHumalis(source) {
  const chemin = String(source);
  const refus = () => new Error('« ' + chemin + ' » : un tableau du serveur lit seulement les fichiers du dossier des tableaux (' + DOSSIER_TABLEAUX_HUMALIS + ').');
  if (isAbsolute(chemin) || /^[a-z]+:/i.test(chemin) || chemin.split(/[\\/]/).includes('..')) throw refus();
  const complet = resolveTableauxHumalis(DOSSIER_TABLEAUX_HUMALIS, chemin);
  if (!existsSync(complet)) return complet;
  const racine = realpathSync(DOSSIER_TABLEAUX_HUMALIS);
  const vrai = realpathSync(complet);
  if (vrai !== racine && !vrai.startsWith(racine + sepTableauxHumalis)) throw refus();
  return vrai;
}

const texteDeSourceHumalis = (source) => readFileSync(cheminSurHumalis(source), 'utf8');
const existeSourceHumalis = (source) => {
  const chemin = cheminSurHumalis(source);
  return existsSync(chemin) && statSync(chemin).isFile();
};
const cheminPourDuckdbHumalis = (source) => cheminExactHumalis(cheminSurHumalis(source));

/** La première ligne d'un fichier (sans le lire en entier). */
function premiereLigneHumalis(source) {
  const descripteur = openSync(cheminSurHumalis(source), 'r');
  try {
    const octets = new Uint8Array(65536);
    const n = readSync(descripteur, octets, 0, octets.length, 0);
    return new TextDecoder().decode(octets.subarray(0, n)).replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? '';
  } finally {
    closeSync(descripteur);
  }
}

/** Le serveur n'écrit pas de tableau dans un fichier : ses données vont dans sa base. */
function ecrireTableauHumalis() {
  throw new Error('« ecrire … dans le fichier » s’écrit dans un programme : le serveur range ses données dans sa base (creer …).');
}

/** Le calcul attend une réponse de DuckDB : attendreTableauHumalis le relance quand elle arrive. */
class AttenteTableauHumalis extends Error {
  constructor(promesse) {
    super('Le tableau se calcule.');
    this.promesse = promesse;
  }
}

/** Chaque appel a sa réserve de réponses (AsyncLocalStorage) ; DuckDB lui-même est gardé pour tout le serveur. */
const reservesTableauxHumalis = new AsyncLocalStorageTableauxHumalis();
const reserveCommuneTableauxHumalis = new Map();

function attenduHumalis(cle, lancer, commune = false) {
  const reserve = commune ? reserveCommuneTableauxHumalis : reservesTableauxHumalis.getStore() ?? new Map();
  let entree = reserve.get(cle);
  if (!entree) {
    entree = { etat: 'attente' };
    entree.promesse = Promise.resolve().then(lancer).then(
      (valeur) => { entree.etat = 'pret'; entree.valeur = valeur; },
      (erreur) => { entree.etat = 'erreur'; entree.erreur = erreur; },
    );
    reserve.set(cle, entree);
  }
  if (entree.etat === 'pret') return entree.valeur;
  if (entree.etat === 'erreur') throw entree.erreur;
  throw new AttenteTableauHumalis(entree.promesse);
}

/**
 * Calcule f (qui lit des tableaux) sans bloquer le serveur : chaque attente de DuckDB est attendue, puis f est relancée,
 * jusqu'à son résultat. Le repli (sans DuckDB) calcule en une fois.
 */
async function attendreTableauHumalis(f) {
  echellesDecimalesHumalis.clear();
  return reservesTableauxHumalis.run(new Map(), async () => {
    for (;;) {
      try {
        return f();
      } catch (erreur) {
        if (!(erreur instanceof AttenteTableauHumalis)) throw erreur;
        await erreur.promesse;
      }
    }
  });
}

/** Un réglage du .env : un entier positif, sinon rien (DuckDB garde le sien). */
function reglageEntierHumalis(nom) {
  const texte = process.env[nom];
  if (texte === undefined || texte === '') return undefined;
  if (!/^[1-9][0-9]{0,6}$/.test(texte)) throw new Error(nom + ' doit être un nombre entier positif (ici « ' + texte + ' »).');
  return Number(texte);
}

/**
 * DuckDB, une fois pour le serveur : les macros de Humalis, puis la connexion fermée (documentation « Securing DuckDB ») :
 * ni installation ni chargement d'extension, seulement le dossier des tableaux, aucun accès extérieur, la mémoire et les
 * fils du .env, puis les réglages verrouillés.
 */
async function demarrerDuckdbHumalis() {
  const { DuckDBInstance, DOUBLE } = await import('@duckdb/node-api');
  const instance = await DuckDBInstance.create(':memory:');
  const connexion = await instance.connect();
  for (const macro of ${JSON.stringify(MACROS_SQL)}) await connexion.run(macro);
  const memoire = reglageEntierHumalis('HUMALIS_DUCKDB_MEMOIRE');
  const fils = reglageEntierHumalis('HUMALIS_DUCKDB_FILS');
  const dossier = existsSync(DOSSIER_TABLEAUX_HUMALIS) ? realpathSync(DOSSIER_TABLEAUX_HUMALIS) : DOSSIER_TABLEAUX_HUMALIS;
  const reglages = [
    'SET autoinstall_known_extensions = false',
    'SET autoload_known_extensions = false',
    ...(memoire ? ['SET memory_limit = ' + "'" + memoire + "MB'"] : []),
    ...(fils ? ['SET threads = ' + fils] : []),
    'SET allowed_directories = [' + "'" + (dossier + sepTableauxHumalis).replace(/'/g, "''") + "'" + ']',
    'SET enable_external_access = false',
    'SET lock_configuration = true',
  ];
  for (const reglage of reglages) await connexion.run(reglage);
  return { connexion, DOUBLE };
}

/** Une case rendue par DuckDB : un entier sûr, un décimal par ses chiffres, une date en texte. */
function caseDeDuckdbHumalis(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'bigint') {
    if (v > 9007199254740991n || v < -9007199254740991n) throw new RangeError('un nombre entier dépasse 9 007 199 254 740 991 : il ne tient pas dans un nombre Humalis.');
    return Number(v);
  }
  if (typeof v === 'object') return v.constructor?.name === 'DuckDBDecimalValue' ? decimalDeDuckdbHumalis(String(v)) : String(v);
  return v;
}

let duckdbAbsentHumalis = false;

/** DuckDB s'il est installé (HUMALIS_DONNEES=repli l'écarte), sinon null : l'exécuteur de repli prend le relais. */
function moteurTableauxHumalis() {
  if (process.env.HUMALIS_DONNEES === 'repli' || duckdbAbsentHumalis) return null;
  try {
    attenduHumalis('duckdb', demarrerDuckdbHumalis, true);
  } catch (erreur) {
    if (erreur instanceof AttenteTableauHumalis) throw erreur;
    duckdbAbsentHumalis = true;
    if (erreur?.code !== 'ERR_MODULE_NOT_FOUND') console.error('DuckDB n’a pas démarré : les tableaux se calculent en mémoire.', erreur);
    return null;
  }
  etatDuckdbHumalis ??= {
    requete(sql, valeurs) {
      return attenduHumalis('q' + sql + '\u0000' + JSON.stringify(valeurs, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? { hNum: String(v) } : typeof v === 'bigint' ? { hBig: String(v) } : v)), async () => {
        const { connexion, DOUBLE } = attenduHumalis('duckdb', demarrerDuckdbHumalis, true);
        // Un nombre entier au-delà de 2⁵³ est un nombre à virgule : lié en DOUBLE, et non en BIGINT (qui déborderait).
        const types = valeurs.map((v) => (typeof v === 'number' && Number.isInteger(v) && !Number.isSafeInteger(v) ? DOUBLE : undefined));
        try {
          const lecteur = await connexion.runAndReadAll(sql, valeurs, types);
          const noms = lecteur.columnNames();
          return lecteur.getRows().map((ligne) => Object.fromEntries(ligne.map((v, i) => [noms[i], caseDeDuckdbHumalis(v)])));
        } catch (erreur) {
          throw new Error(messageDuckdbHumalis(String(erreur?.message ?? erreur)));
        }
      });
    },
  };
  return etatDuckdbHumalis;
}

export { attendreTableauHumalis, tableauHumalis, agregerHumalis, calculLigneHumalis, compareLigneHumalis, decalerLigneHumalis, fonctionLigneHumalis, decimalHumalis, estDecimalHumalis };
`;

/** Le module des tableaux du serveur (src/humalis/tableaux.mjs). */
export function tableauxServeurMjs(): string {
  return `// Produit par Humalis : les tableaux de données des tâches et des actions du serveur.
import { readFileSync, appendFileSync, existsSync, statSync, realpathSync, openSync, readSync, closeSync } from 'node:fs';
import { resolve as resolveTableauxHumalis, isAbsolute, sep as sepTableauxHumalis } from 'node:path';
import { AsyncLocalStorage as AsyncLocalStorageTableauxHumalis } from 'node:async_hooks';
${MATHS_EXACTES_JS}
${DECIMAUX_OCTETS_JS}
${TABLEAUX_JS}
${PRIMITIVES}`;
}
