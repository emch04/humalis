/**
 * « contenu : texte cherchable par le sens » et « les 5 plus proches de "…" parmi article » (Zone 4, étape IA1, P7) :
 * le module produit `src/humalis/sens.ts`, la route `GET /api/<route>/proches`, et les réglages du .env.
 *
 * Les plongements se calculent à l'écriture de la fiche (après la transaction, jamais dedans) et se rangent par la
 * base : PostgreSQL avec pgvector (index HNSW), sinon un calcul sans index ; SQLite sans index ; la mémoire en
 * développement. Le service se choisit dans le .env (HUMALIS_PLONGEMENTS_…), rien par défaut.
 */
import type { ServeurRI } from '../../ri/types.js';
import { simplifier } from '../../analyse/elements.js';
import { camel } from '../web/noms.js';

/** Le serveur a au moins un champ « cherchable par le sens ». */
export const avecSens = (serveur: ServeurRI) => serveur.donnees.some((d) => d.champs.some((c) => c.sens));

/** Les données cherchables : leur nom dans le serveur produit, leurs champs cherchables, et la table de leurs plongements. */
export function donneesSens(serveur: ServeurRI): { nom: string; variable: string; champs: string[]; table: string }[] {
  return serveur.donnees
    .filter((d) => d.champs.some((c) => c.sens))
    .map((d) => ({ nom: d.nom, variable: camel(d.nom), champs: d.champs.filter((c) => c.sens).map((c) => camel(c.nom)), table: `humalis_sens_${simplifier(d.nom) || 'donnee'}` }));
}

/** Les lignes du .env.exemple. */
export function envSens(): string {
  return [
    '# La recherche par le sens (« texte cherchable par le sens ») : un service de plongements choisi par vous. Rien par défaut :',
    '# sans adresse ni modèle, les fiches s’écrivent, mais la recherche est refusée.',
    '# Le format : vide ou openai (POST …/v1/embeddings, que parlent aussi Ollama, LM Studio, vLLM et llama.cpp ; l’adresse',
    '# jusqu’à /v1) ; gemini (batchEmbedContents ; l’adresse jusqu’à /models, une clé obligatoire).',
    'HUMALIS_PLONGEMENTS_ADRESSE=',
    'HUMALIS_PLONGEMENTS_MODELE=',
    'HUMALIS_PLONGEMENTS_CLE=',
    'HUMALIS_PLONGEMENTS_FORMAT=',
    '# Le modèle doit connaître la langue des textes (multilingue pour du français) : sinon, des textes de même sens ne',
    '# se rapprochent pas. Changer de modèle (ou de dimension) recalcule tous les plongements, au démarrage.',
    '# Facultatif : le nombre de valeurs de chaque plongement, demandé au service et exigé.',
    'HUMALIS_PLONGEMENTS_DIMENSION=',
    '# Les recherches par compte et par heure, sur chaque exemplaire du serveur (120 par défaut).',
    'HUMALIS_PLONGEMENTS_PAR_HEURE=',
  ].join('\n') + '\n';
}

/** Le code de creerServeur : les stockages des données cherchables notent leurs écritures, le calcul suit. */
export function codeSens(serveur: ServeurRI, avecTransaction: boolean): string {
  const donnees = donneesSens(serveur).map((d) => `${JSON.stringify(d.variable)}: ${JSON.stringify(d.champs)}`).join(', ');
  return `  // La recherche par le sens : chaque écriture d'une fiche cherchable est notée ; son plongement se calcule après coup.
  const sens = creerSens({ stockages, magasin: magasinSens ?? magasinSensMemoire(), donnees: { ${donnees} }, env: process.env${avecTransaction ? ', refus: (message, statut) => new Refus(message, statut)' : ''} });
  stockages = sens.envelopper(stockages);
${avecTransaction ? '  const transactionSansSens = transaction;\n  transaction = ((faire: never) => transactionSansSens(((s: never) => (faire as (s: unknown) => unknown)(sens.envelopper(s as never))) as never)) as typeof transaction;\n' : ''}  const prochesHumalis = sens.proches;
  void prochesHumalis;
  sens.demarrer();
`;
}

/**
 * GET /api/<route>/proches?texte=…&nombre=5 : avec le droit de lecture de la route (et la séparation des groupes) ; les
 * fiches que la personne peut voir, classées par le sens, dans l'ordre.
 */
export function routeProches(variable: string, donnee: string, garde: string, portee: string, separee: boolean): string {
  return `      // « les N plus proches de … parmi ${donnee} » : les fiches que la personne peut lire, classées par le sens.
      ${variable}.get('/proches', ${garde}, async (req, res, next) => {
        try {
${portee}          res.set('Cache-Control', 'no-store');
          const fiches = ${separee ? `await listerDans(stockages.${camel(donnee)}, { egal: {} }, portee)` : `await stockages.${camel(donnee)}.lister({ egal: {} })`};
          const reponse = await sens.rechercher(${JSON.stringify(camel(donnee))}, req.query as Record<string, unknown>, fiches, req);
          res.status(reponse.statut).json(reponse.corps);
        } catch (erreur) {
          next(erreur);
        }
      });
`;
}

/** Le choix du magasin des plongements dans src/demarrer.ts, d'après la base. */
export function demarrerSens(serveur: ServeurRI): string {
  const tables = JSON.stringify(Object.fromEntries(donneesSens(serveur).map((d) => [d.variable, d.table])));
  return `, ...(pool ? { magasinSens: magasinSensBase(pool as never, ${tables}) } : sqlite ? { magasinSens: magasinSensBase(sqlite, ${tables}) } : {})`;
}

/** Une base qui ne range pas encore les plongements : le serveur s'arrête au démarrage, avec la raison. */
export const ARRET_SENS = `if (mysql || documents) {
  arreter('La recherche par le sens (« cherchable par le sens ») range ses plongements dans PostgreSQL ou SQLite : MySQL, MariaDB et les bases de documents ne la portent pas encore.');
}
`;

/** src/humalis/sens.ts */
export const SENS = String.raw`import { createHash } from 'node:crypto';

/**
 * Produit par Humalis : la recherche par le sens. Les textes des champs « cherchable par le sens » deviennent des
 * plongements (des vecteurs de nombres) par le service du .env ; deux textes de sens proche ont des vecteurs proches.
 * Le calcul se fait après l'écriture de la fiche, jamais dans sa transaction : une écriture ne dépend jamais du service.
 * Une fiche dont le plongement manque (service en panne, serveur arrêté) est rattrapée au démarrage et toutes les
 * 10 minutes. Un texte inchangé n'est pas recalculé (empreinte du texte et du modèle).
 *
 * À retirer quand le pack l'aura : @astratra/ai 2.1.0 n'a pas de client de plongements pour les formats des services
 * (compatible OpenAI, Gemini) ; ce module l'écrit, avec les mêmes règles que les IA (https avec une clé, sauf vers la
 * machine ; ni clé ni texte dans le journal).
 */

/** Ce que range la base : l'empreinte du texte et son vecteur, normé (longueur 1). */
export interface MagasinSens {
  /** Les empreintes rangées pour cette donnée (toutes, ou seulement ces fiches). */
  empreintes(donnee: string, ids?: string[]): Promise<Map<string, string>>;
  ecrire(donnee: string, id: string, empreinte: string, vecteur: Float32Array): Promise<void>;
  supprimer(donnee: string, id: string): Promise<void>;
  /** Les fiches parmi « ids » les plus proches du vecteur, la plus proche d'abord ; « score » : le cosinus. */
  proches(donnee: string, vecteur: Float32Array, nombre: number, ids: string[]): Promise<{ id: string; score: number }[]>;
}

interface Fiche { id?: unknown; [champ: string]: unknown }
interface StockageLu { trouver(id: string): Promise<Fiche | null>; lister(filtres?: { egal: Record<string, unknown> }): Promise<Fiche[]>; creer(v: Record<string, unknown>): Promise<Fiche>; modifier(id: string, v: Record<string, unknown>): Promise<Fiche | null>; supprimer(id: string): Promise<boolean> }

export class ErreurSens extends Error {
  constructor(message: string, readonly statut: number) {
    super(message);
    this.name = 'ErreurSens';
  }
}

const TEXTE_MAX = 20_000;
const DIMENSION_MAX = 16_384;
const LOT = 32;
const REPONSE_MAX = 64 * 1024 * 1024;
const DELAI = 30_000;
const RATTRAPAGE = 10 * 60_000;

/** L'adresse désigne cette machine : localhost (et ses sous-noms), 127.x.x.x ou ::1. */
function surLaMachine(adresse: string): boolean {
  try {
    const hote = new URL(adresse).hostname.toLowerCase();
    return hote === 'localhost' || hote.endsWith('.localhost') || /^127(\.\d{1,3}){3}$/.test(hote) || hote === '[::1]';
  } catch {
    return false;
  }
}

export interface ReglageSens { adresse: string; modele: string; cle: string; format: 'openai' | 'gemini'; dimension: number }

/** Le service de plongements du .env ; sinon, ce qui manque, dit exactement. */
export function reglageSens(env: Record<string, string | undefined> = process.env): ReglageSens | { manque: string } {
  const lire = (nom: string) => (env['HUMALIS_PLONGEMENTS_' + nom] ?? '').trim();
  const refus = "la recherche par le sens n'est pas réglée sur ce serveur : ";
  const adresse = lire('ADRESSE').replace(/\/+$/, '');
  const modele = lire('MODELE');
  const cle = lire('CLE');
  const manque = [!adresse && 'HUMALIS_PLONGEMENTS_ADRESSE', !modele && 'HUMALIS_PLONGEMENTS_MODELE'].filter(Boolean);
  if (manque.length) return { manque: refus + 'renseignez ' + manque.join(' et ') + ' dans le .env' };
  if (!/^https?:\/\/[^/\s]+/.test(adresse)) return { manque: refus + 'HUMALIS_PLONGEMENTS_ADRESSE doit commencer par https:// ou http://' };
  if (cle && /^http:/i.test(adresse) && !surLaMachine(adresse)) return { manque: refus + 'HUMALIS_PLONGEMENTS_ADRESSE doit commencer par https:// pour recevoir la clé (http:// seulement vers cette machine : localhost, 127.0.0.1)' };
  const format = (lire('FORMAT').toLowerCase() || 'openai') as ReglageSens['format'];
  if (format !== 'openai' && format !== 'gemini') return { manque: refus + 'HUMALIS_PLONGEMENTS_FORMAT vaut « ' + lire('FORMAT') + " », qui n'est pas un format connu (formats : openai, gemini)" };
  if (format === 'gemini' && !cle) return { manque: refus + 'le format gemini demande une clé, renseignez HUMALIS_PLONGEMENTS_CLE dans le .env' };
  const ecrite = lire('DIMENSION');
  const dimension = ecrite ? Number(ecrite) : 0;
  if (ecrite && (!Number.isInteger(dimension) || dimension < 1 || dimension > DIMENSION_MAX)) return { manque: refus + 'HUMALIS_PLONGEMENTS_DIMENSION doit être un nombre entier de 1 à ' + DIMENSION_MAX };
  return { adresse, modele, cle, format, dimension };
}

/** Le corps d'une réponse, lu jusqu'à une taille maximale. */
async function lireBorne(reponse: Response): Promise<string> {
  const lecteur = reponse.body?.getReader();
  if (!lecteur) return '';
  const morceaux: Uint8Array[] = [];
  let taille = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    taille += value.length;
    if (taille > REPONSE_MAX) {
      await lecteur.cancel();
      throw new Error('réponse trop grande');
    }
    morceaux.push(value);
  }
  return Buffer.concat(morceaux).toString('utf8');
}

/** Un vecteur rendu par le service, vérifié puis normé ; sinon, la raison du refus. */
function vecteurDe(valeur: unknown, attendue: number): Float32Array | string {
  if (!Array.isArray(valeur) || valeur.length === 0) return 'un plongement vide ou qui n’est pas une liste de nombres';
  if (valeur.length > DIMENSION_MAX) return 'un plongement de ' + valeur.length + ' nombres (au plus ' + DIMENSION_MAX + ')';
  if (attendue && valeur.length !== attendue) return 'un plongement de ' + valeur.length + ' nombres au lieu de ' + attendue;
  let norme = 0;
  for (const x of valeur) {
    if (typeof x !== 'number' || !Number.isFinite(x)) return 'un plongement qui contient autre chose que des nombres finis';
    norme += x * x;
  }
  if (!(norme > 0)) return 'un plongement nul';
  const n = Math.sqrt(norme);
  return Float32Array.from(valeur as number[], (x) => x / n);
}

/** Les plongements de quelques textes, par le service du .env, dans l'ordre des textes. */
export async function plonger(reglage: ReglageSens, textes: string[], signal?: AbortSignal): Promise<Float32Array[]> {
  const entrees = textes.map((t) => t.slice(0, TEXTE_MAX));
  const entetes: Record<string, string> = { 'content-type': 'application/json' };
  let adresse: string;
  let corps: unknown;
  if (reglage.format === 'gemini') {
    adresse = (reglage.adresse.endsWith('/models') ? reglage.adresse : reglage.adresse + '/models') + '/' + encodeURIComponent(reglage.modele) + ':batchEmbedContents';
    entetes['x-goog-api-key'] = reglage.cle;
    corps = { requests: entrees.map((t) => ({ model: 'models/' + reglage.modele, content: { parts: [{ text: t }] }, ...(reglage.dimension ? { outputDimensionality: reglage.dimension } : {}) })) };
  } else {
    adresse = reglage.adresse.endsWith('/embeddings') ? reglage.adresse : reglage.adresse + '/embeddings';
    if (reglage.cle) entetes.authorization = 'Bearer ' + reglage.cle;
    corps = { model: reglage.modele, input: entrees, encoding_format: 'float', ...(reglage.dimension ? { dimensions: reglage.dimension } : {}) };
  }
  const delai = AbortSignal.timeout(DELAI);
  let reponse: Response;
  try {
    reponse = await fetch(adresse, { method: 'POST', headers: entetes, body: JSON.stringify(corps), signal: signal ? AbortSignal.any([signal, delai]) : delai, redirect: 'error' });
  } catch (erreur) {
    throw new ErreurSens('le service de plongements ne répond pas : ' + (erreur instanceof Error ? erreur.message : String(erreur)), 503);
  }
  if (!reponse.ok) {
    await reponse.body?.cancel().catch(() => undefined);
    throw new ErreurSens('le service de plongements a répondu ' + reponse.status, reponse.status === 429 ? 429 : 503);
  }
  let lu: unknown;
  try {
    lu = JSON.parse(await lireBorne(reponse));
  } catch {
    throw new ErreurSens('la réponse du service de plongements est illisible', 502);
  }
  const brutes: unknown[] | undefined = reglage.format === 'gemini'
    ? (Array.isArray((lu as { embeddings?: unknown })?.embeddings) ? ((lu as { embeddings: { values?: unknown }[] }).embeddings).map((e) => e?.values) : undefined)
    : (Array.isArray((lu as { data?: unknown })?.data) ? [...((lu as { data: { embedding?: unknown; index?: unknown }[] }).data)].sort((a, b) => Number(a?.index ?? 0) - Number(b?.index ?? 0)).map((e) => e?.embedding) : undefined);
  if (!brutes || brutes.length !== textes.length) throw new ErreurSens('le service de plongements a rendu ' + (brutes?.length ?? 0) + ' plongement(s) pour ' + textes.length + ' texte(s)', 502);
  const vecteurs: Float32Array[] = [];
  for (const brute of brutes) {
    const v = vecteurDe(brute, reglage.dimension || (vecteurs[0]?.length ?? 0));
    if (typeof v === 'string') throw new ErreurSens('le service de plongements a rendu ' + v + ' : vérifiez HUMALIS_PLONGEMENTS_MODELE et HUMALIS_PLONGEMENTS_DIMENSION', 502);
    vecteurs.push(v);
  }
  return vecteurs;
}

/** Le cosinus de deux vecteurs normés ; 0 si leurs dimensions diffèrent (un plongement d'un autre modèle). */
function cosinus(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return Number.NEGATIVE_INFINITY;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

/** Les plus proches parmi des vecteurs lus : le calcul sans index (mémoire, SQLite, PostgreSQL sans pgvector). */
function classer(vecteurs: Iterable<[string, Float32Array]>, vecteur: Float32Array, nombre: number): { id: string; score: number }[] {
  const scores: { id: string; score: number }[] = [];
  for (const [id, v] of vecteurs) {
    const score = cosinus(v, vecteur);
    if (score > Number.NEGATIVE_INFINITY) scores.push({ id, score });
  }
  return scores.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, nombre);
}

/** En mémoire : développement et essais seulement (perdu à l'arrêt, comme les données). */
export function magasinSensMemoire(): MagasinSens {
  const tables = new Map<string, Map<string, { empreinte: string; vecteur: Float32Array }>>();
  const table = (d: string) => tables.get(d) ?? tables.set(d, new Map()).get(d)!;
  return {
    async empreintes(donnee, ids) {
      const t = table(donnee);
      return new Map([...t].filter(([id]) => !ids || ids.includes(id)).map(([id, l]) => [id, l.empreinte]));
    },
    async ecrire(donnee, id, empreinte, vecteur) {
      table(donnee).set(id, { empreinte, vecteur });
    },
    async supprimer(donnee, id) {
      table(donnee).delete(id);
    },
    async proches(donnee, vecteur, nombre, ids) {
      const t = table(donnee);
      return classer(ids.flatMap((id) => { const l = t.get(id); return l ? [[id, l.vecteur] as [string, Float32Array]] : []; }), vecteur, nombre);
    },
  };
}

/** Ce qu'attend le magasin d'une base : une requête à paramètres liés ($1, $2…), PostgreSQL ou SQLite. */
export interface BaseSens { query(texte: string, valeurs?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>; sqlite?: true }

const octetsDe = (v: Float32Array) => Buffer.from(v.buffer, v.byteOffset, v.byteLength);
const vecteurDesOctets = (o: unknown): Float32Array => {
  const b = o instanceof Uint8Array ? o : Buffer.from(String(o));
  const copie = new Uint8Array(b.byteLength);
  copie.set(b);
  return new Float32Array(copie.buffer, 0, Math.floor(copie.byteLength / 4));
};
const litteralVecteur = (v: Float32Array) => '[' + Array.from(v).join(',') + ']';

/**
 * PostgreSQL ou SQLite : une table par donnée (« tables » : donnée → nom de la table, fixé par le compilateur).
 * PostgreSQL avec l'extension « vector » (pgvector) : une colonne vector(N) et un index HNSW sur le cosinus ; la base
 * classe elle-même. Sans l'extension, et dans SQLite : les vecteurs en octets, classés ici (sans index).
 */
export function magasinSensBase(base: BaseSens, tables: Record<string, string>): MagasinSens & { avecIndex(): Promise<boolean> } {
  for (const t of Object.values(tables)) if (!/^[a-z_][a-z0-9_]*$/.test(t)) throw new Error('nom de table invalide : ' + t);
  const nomDe = (donnee: string) => {
    const t = tables[donnee];
    if (!t) throw new Error('donnée sans recherche par le sens : ' + donnee);
    return t;
  };
  let pgvector: Promise<boolean> | undefined;
  const avecIndex = () => (pgvector ??= (async () => {
    if (base.sqlite) return false;
    try {
      await base.query('CREATE EXTENSION IF NOT EXISTS vector');
      return true;
    } catch (erreur) {
      console.warn("PostgreSQL n'a pas l'extension « vector » (pgvector) : la recherche par le sens se fait sans index, plus lentement au-delà de quelques dizaines de milliers de fiches. (" + (erreur instanceof Error ? erreur.message : String(erreur)) + ')');
      return false;
    }
  })());
  const pretes = new Map<string, Promise<number>>();
  /** La table de la donnée, créée au besoin ; avec pgvector, à la dimension des vecteurs (recréée si elle change). */
  const preparer = (donnee: string, dimension?: number): Promise<number> => {
    const table = nomDe(donnee);
    const enCours = pretes.get(donnee);
    const faire = async (): Promise<number> => {
      const index = await avecIndex();
      if (!index) {
        await base.query('CREATE TABLE IF NOT EXISTS ' + table + ' (id TEXT PRIMARY KEY, empreinte TEXT NOT NULL, dimension INTEGER NOT NULL, vecteur ' + (base.sqlite ? 'BLOB' : 'BYTEA') + ' NOT NULL)');
        return 0;
      }
      await base.query('CREATE TABLE IF NOT EXISTS humalis_sens (donnee TEXT PRIMARY KEY, dimension INTEGER NOT NULL)');
      const { rows } = await base.query('SELECT dimension FROM humalis_sens WHERE donnee = $1', [table]);
      const actuelle = rows.length ? Number(rows[0]!.dimension) : 0;
      if (!dimension || dimension === actuelle) return actuelle;
      // Une autre dimension (un autre modèle) : la table repart de zéro, le rattrapage recalcule tout.
      await base.query('DROP TABLE IF EXISTS ' + table);
      await base.query('CREATE TABLE ' + table + ' (id TEXT PRIMARY KEY, empreinte TEXT NOT NULL, vecteur vector(' + dimension + ') NOT NULL)');
      await base.query('CREATE INDEX ' + table + '_hnsw ON ' + table + ' USING hnsw (vecteur vector_cosine_ops)');
      await base.query('INSERT INTO humalis_sens (donnee, dimension) VALUES ($1, $2) ON CONFLICT (donnee) DO UPDATE SET dimension = EXCLUDED.dimension', [table, dimension]);
      return dimension;
    };
    const suite = (enCours ?? Promise.resolve(0)).catch(() => 0).then(faire);
    pretes.set(donnee, suite);
    return suite;
  };
  return {
    avecIndex,
    async empreintes(donnee, ids) {
      const dimension = await preparer(donnee);
      if ((await avecIndex()) && !dimension) return new Map();
      const table = nomDe(donnee);
      const { rows } = ids
        ? await base.query('SELECT id, empreinte FROM ' + table + (base.sqlite ? ' WHERE id IN (SELECT value FROM json_each($1))' : ' WHERE id = ANY($1)'), [base.sqlite ? JSON.stringify(ids) : ids])
        : await base.query('SELECT id, empreinte FROM ' + table);
      return new Map(rows.map((r) => [String(r.id), String(r.empreinte)]));
    },
    async ecrire(donnee, id, empreinte, vecteur) {
      const table = nomDe(donnee);
      const dimension = await preparer(donnee, vecteur.length);
      if (await avecIndex()) {
        if (dimension !== vecteur.length) throw new ErreurSens('un plongement de ' + vecteur.length + ' nombres ne va pas dans une table de ' + dimension, 502);
        await base.query('INSERT INTO ' + table + ' (id, empreinte, vecteur) VALUES ($1, $2, $3::vector) ON CONFLICT (id) DO UPDATE SET empreinte = EXCLUDED.empreinte, vecteur = EXCLUDED.vecteur', [id, empreinte, litteralVecteur(vecteur)]);
        return;
      }
      await base.query('INSERT INTO ' + table + ' (id, empreinte, dimension, vecteur) VALUES ($1, $2, $3, $4) ON CONFLICT (id) DO UPDATE SET empreinte = EXCLUDED.empreinte, dimension = EXCLUDED.dimension, vecteur = EXCLUDED.vecteur', [id, empreinte, vecteur.length, octetsDe(vecteur)]);
    },
    async supprimer(donnee, id) {
      const dimension = await preparer(donnee);
      if ((await avecIndex()) && !dimension) return;
      await base.query('DELETE FROM ' + nomDe(donnee) + ' WHERE id = $1', [id]);
    },
    async proches(donnee, vecteur, nombre, ids) {
      if (!ids.length) return [];
      const table = nomDe(donnee);
      const dimension = await preparer(donnee);
      if (await avecIndex()) {
        if (!dimension || dimension !== vecteur.length) return [];
        // La base classe elle-même, parmi les fiches que la personne peut lire.
        const { rows } = await base.query('SELECT id, 1 - (vecteur <=> $1::vector) AS score FROM ' + table + ' WHERE id = ANY($2) ORDER BY vecteur <=> $1::vector, id LIMIT $3', [litteralVecteur(vecteur), ids, nombre]);
        return rows.map((r) => ({ id: String(r.id), score: Number(r.score) }));
      }
      const { rows } = await base.query('SELECT id, vecteur FROM ' + table + (base.sqlite ? ' WHERE id IN (SELECT value FROM json_each($1)) AND dimension = $2' : ' WHERE id = ANY($1) AND dimension = $2'), [base.sqlite ? JSON.stringify(ids) : ids, vecteur.length]);
      return classer(rows.map((r) => [String(r.id), vecteurDesOctets(r.vecteur)] as [string, Float32Array]), vecteur, nombre);
    },
  };
}

export interface OptionsSens<S> {
  stockages: S;
  magasin: MagasinSens;
  /** Chaque donnée cherchable (son nom dans « stockages ») et ses champs cherchables. */
  donnees: Record<string, string[]>;
  env?: Record<string, string | undefined>;
  refus?: (message: string, statut: number) => Error;
  /** Le délai avant le calcul des fiches notées (les écritures d'une même requête partent ensemble). */
  attenteMs?: number;
}

/** Le texte cherchable d'une fiche : ses champs cherchables, l'un sous l'autre. */
const texteDe = (fiche: Fiche, champs: string[]) => champs.map((c) => fiche[c]).filter((v): v is string => typeof v === 'string' && v.trim() !== '').join('\n');

export function creerSens<S extends Record<string, unknown>>(options: OptionsSens<S>) {
  const env = options.env ?? process.env;
  const base = options.stockages as unknown as Record<string, StockageLu>;
  const refus = options.refus ?? ((message: string, statut: number) => new ErreurSens(message, statut));
  const aFaire = new Map<string, Set<string>>();
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  let enCours: Promise<void> = Promise.resolve();
  let dernierAvis = 0;
  const vecteursDeRecherche = new Map<string, Float32Array>();
  const recherches = new Map<string, number>();

  /** Un échec du calcul, dit au plus une fois par minute, sans texte ni clé. */
  const avertir = (erreur: unknown) => {
    if (Date.now() - dernierAvis < 60_000) return;
    dernierAvis = Date.now();
    console.warn('Les plongements n’ont pas pu être calculés (ils seront rattrapés) : ' + (erreur instanceof Error ? erreur.message : String(erreur)));
  };

  const empreinteDe = (reglage: ReglageSens, texte: string) => createHash('sha256').update(reglage.format + '\0' + reglage.modele + '\0' + reglage.dimension + '\0' + texte).digest('hex');

  /** Calcule et range les plongements de ces fiches (déjà lues), en sautant celles dont le texte n'a pas changé. */
  async function calculer(donnee: string, fiches: Fiche[], reglage: ReglageSens): Promise<void> {
    const champs = options.donnees[donnee]!;
    const deja = await options.magasin.empreintes(donnee, fiches.map((f) => String(f.id)));
    const travail: { id: string; texte: string; empreinte: string }[] = [];
    for (const fiche of fiches) {
      const id = String(fiche.id);
      const texte = texteDe(fiche, champs);
      if (!texte) {
        if (deja.has(id)) await options.magasin.supprimer(donnee, id);
        continue;
      }
      const empreinte = empreinteDe(reglage, texte);
      if (deja.get(id) !== empreinte) travail.push({ id, texte, empreinte });
    }
    for (let i = 0; i < travail.length; i += LOT) {
      const lot = travail.slice(i, i + LOT);
      const vecteurs = await plonger(reglage, lot.map((t) => t.texte));
      for (let j = 0; j < lot.length; j++) await options.magasin.ecrire(donnee, lot[j]!.id, lot[j]!.empreinte, vecteurs[j]!);
    }
  }

  /** Les fiches notées : relues hors de toute transaction (une écriture annulée ne laisse rien), puis calculées. */
  async function travailler(): Promise<void> {
    const reglage = reglageSens(env);
    const lots = [...aFaire].map(([donnee, ids]) => [donnee, [...ids]] as const);
    aFaire.clear();
    if ('manque' in reglage) return;
    for (const [donnee, ids] of lots) {
      try {
        const fiches: Fiche[] = [];
        for (const id of ids) {
          const fiche = await base[donnee]!.trouver(id);
          if (fiche) fiches.push(fiche);
          else await options.magasin.supprimer(donnee, id);
        }
        await calculer(donnee, fiches, reglage);
      } catch (erreur) {
        avertir(erreur);
      }
    }
  }

  const planifier = () => {
    if (minuterie) return;
    minuterie = setTimeout(() => {
      minuterie = undefined;
      enCours = enCours.then(travailler, travailler);
    }, options.attenteMs ?? 20);
    minuterie.unref?.();
  };

  const noter = (donnee: string, id: unknown) => {
    if (id === undefined || id === null) return;
    (aFaire.get(donnee) ?? aFaire.set(donnee, new Set()).get(donnee)!).add(String(id));
    planifier();
  };

  /** Toutes les fiches des données cherchables : ce qui manque est calculé, ce qui n'existe plus est retiré. */
  async function rattraper(): Promise<void> {
    const reglage = reglageSens(env);
    if ('manque' in reglage) return;
    for (const donnee of Object.keys(options.donnees)) {
      try {
        const fiches = await base[donnee]!.lister({ egal: {} });
        const presentes = new Set(fiches.map((f) => String(f.id)));
        for (const id of (await options.magasin.empreintes(donnee)).keys()) if (!presentes.has(id)) await options.magasin.supprimer(donnee, id);
        await calculer(donnee, fiches, reglage);
      } catch (erreur) {
        avertir(erreur);
      }
    }
  }

  /** Le vecteur d'un texte cherché (les derniers sont gardés : une recherche refaite ne recoûte rien). */
  async function vecteurCherche(reglage: ReglageSens, texte: string): Promise<Float32Array> {
    const cle = empreinteDe(reglage, texte);
    const garde = vecteursDeRecherche.get(cle);
    if (garde) return garde;
    const [v] = await plonger(reglage, [texte]);
    vecteursDeRecherche.set(cle, v!);
    if (vecteursDeRecherche.size > 500) vecteursDeRecherche.delete(vecteursDeRecherche.keys().next().value!);
    return v!;
  }

  /** Les « nombre » fiches les plus proches du texte parmi celles données (déjà lisibles), dans l'ordre. */
  async function chercher(donnee: string, texte: string, nombre: number, fiches: Fiche[]): Promise<Fiche[]> {
    if (!Object.prototype.hasOwnProperty.call(options.donnees, donnee)) throw new ErreurSens('cette donnée ne se cherche pas par le sens', 400);
    const reglage = reglageSens(env);
    if ('manque' in reglage) throw new ErreurSens(reglage.manque, 503);
    const propre = texte.trim().slice(0, TEXTE_MAX);
    if (!propre || !fiches.length) return [];
    const vecteur = await vecteurCherche(reglage, propre);
    const parId = new Map(fiches.map((f) => [String(f.id), f]));
    const classement = await options.magasin.proches(donnee, vecteur, Math.max(1, Math.min(100, Math.floor(nombre))), [...parId.keys()]);
    return classement.flatMap(({ id }) => (parId.has(id) ? [parId.get(id)!] : []));
  }

  return {
    /** Les stockages dont les écritures des données cherchables sont notées. */
    envelopper<T>(stockages: T): T {
      const s = stockages as unknown as Record<string, StockageLu>;
      const sortie: Record<string, unknown> = { ...s };
      for (const donnee of Object.keys(options.donnees)) {
        const st = s[donnee];
        if (!st) continue;
        sortie[donnee] = Object.assign(Object.create(Object.getPrototypeOf(st)), st, {
          async creer(v: Record<string, unknown>) { const f = await st.creer(v); noter(donnee, f?.id); return f; },
          async modifier(id: string, v: Record<string, unknown>) { const f = await st.modifier(id, v); noter(donnee, id); return f; },
          async supprimer(id: string) { const fait = await st.supprimer(id); noter(donnee, id); return fait; },
        });
      }
      return sortie as unknown as T;
    },
    /** Le premier rattrapage peu après le démarrage, puis toutes les 10 minutes. */
    demarrer() {
      const premier = setTimeout(() => { enCours = enCours.then(rattraper, rattraper); }, 1000);
      premier.unref?.();
      const suivants = setInterval(() => { enCours = enCours.then(rattraper, rattraper); }, RATTRAPAGE);
      suivants.unref?.();
    },
    /** Attend la fin des calculs en cours et notés (essais, arrêt propre). */
    async calme(): Promise<void> {
      if (minuterie) {
        clearTimeout(minuterie);
        minuterie = undefined;
        enCours = enCours.then(travailler, travailler);
      }
      await enCours;
    },
    rattraper: () => (enCours = enCours.then(rattraper, rattraper)),
    /** « les N plus proches » dans une action ou une tâche : un échec est un refus. */
    async proches(donnee: string, texte: string, nombre: number, fiches: Fiche[]): Promise<Fiche[]> {
      try {
        return await chercher(donnee, texte, nombre, fiches);
      } catch (erreur) {
        if (erreur instanceof ErreurSens) throw refus(erreur.message, erreur.statut);
        throw erreur;
      }
    },
    /** La route des pages : « texte » et « nombre » (1 à 100) lus de la requête, le plafond par compte. */
    async rechercher(donnee: string, requete: Record<string, unknown>, fiches: Fiche[], req: unknown): Promise<{ statut: number; corps: unknown }> {
      const texte = requete.texte;
      const nombreEcrit = requete.nombre === undefined ? '5' : requete.nombre;
      const nombre = Number(nombreEcrit);
      if (typeof texte !== 'string' || texte.length > TEXTE_MAX) return { statut: 400, corps: { erreur: 'le texte cherché est absent ou trop long' } };
      if (typeof nombreEcrit !== 'string' || !/^\d{1,3}$/.test(nombreEcrit) || nombre < 1 || nombre > 100) return { statut: 400, corps: { erreur: 'le nombre de fiches va de 1 à 100' } };
      if (!texte.trim()) return { statut: 200, corps: [] };
      const r = req as { user?: { id?: unknown }; ip?: unknown };
      const compte = (r.user?.id !== undefined && r.user.id !== null ? String(r.user.id) : 'adresse:' + String(r.ip ?? '')) + '|' + new Date().toISOString().slice(0, 13);
      for (const ancienne of recherches.keys()) if (!ancienne.endsWith(compte.slice(compte.lastIndexOf('|')))) recherches.delete(ancienne);
      const n = (recherches.get(compte) ?? 0) + 1;
      recherches.set(compte, n);
      if (n > (Number(env.HUMALIS_PLONGEMENTS_PAR_HEURE) || 120)) return { statut: 429, corps: { erreur: "vous avez fait beaucoup de recherches : réessayez dans l'heure" } };
      try {
        return { statut: 200, corps: await chercher(donnee, texte, nombre, fiches) };
      } catch (erreur) {
        if (erreur instanceof ErreurSens) {
          if (erreur.statut >= 500) console.error('La recherche par le sens a échoué :', erreur.message);
          return { statut: erreur.statut, corps: { erreur: erreur.statut === 503 && /réglée/.test(erreur.message) ? erreur.message : erreur.statut === 429 ? 'le service de recherche est très demandé : réessayez dans un instant' : 'la recherche par le sens a échoué : réessayez dans un instant' } };
        }
        throw erreur;
      }
    },
  };
}
`;
