/**
 * Plusieurs exemplaires du même serveur, lancés ensemble (une mise en ligne derrière un répartiteur) : ils préparent la base l'un après
 * l'autre. Sans cela, deux « CREATE TABLE IF NOT EXISTS » au même instant s'arrêtent sur PostgreSQL, et chacun veut créer le premier
 * administrateur. Le tour est tenu par la base elle-même : un serveur qui tombe le rend en perdant sa connexion.
 */
export const ENSEMBLE_TS = String.raw`import type pg from 'pg';

/** Combien de temps un exemplaire attend son tour. Au-delà, il se prépare quand même : un serveur qui ne démarre pas serait pire. */
const ATTENTE_MS = 60_000;
const dodo = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

/**
 * Le tour de préparation dans PostgreSQL, sur une connexion à part (le serveur garde toutes les siennes). Il tient dans une transaction :
 * un relais de connexions la garde sur la même session du début à la fin, et le verrou part avec elle.
 */
export async function tourPostgres(client: pg.Client): Promise<() => Promise<void>> {
  client.on('error', () => undefined);
  await client.connect();
  const fin = Date.now() + ATTENTE_MS;
  for (;;) {
    await client.query('BEGIN');
    const { rows } = await client.query("SELECT pg_try_advisory_xact_lock(hashtextextended('humalis_demarrage', 0)) AS pris");
    if (rows[0]?.pris === true) break;
    await client.query('ROLLBACK');
    if (Date.now() > fin) {
      console.warn('Un autre exemplaire prépare la base depuis plus d\'une minute : celui-ci démarre sans l\'attendre.');
      break;
    }
    await dodo(100);
  }
  return async () => {
    await client.query('COMMIT').catch(() => undefined);
    await client.end().catch(() => undefined);
  };
}

const CREATION = /^\s*(CREATE\s|SELECT pg_advisory_xact_lock)/i;
/** Un nom déjà pris (la table, son type ou son index vient d'être créé par un autre), ou deux créations qui s'attendent. */
const CROISEMENT = new Set(['23505', '42P07', '42710', '40P01', 'XX000']);

/**
 * Les tables qui naissent à la première demande : quand deux exemplaires créent la même au même instant, PostgreSQL en refuse une,
 * alors qu'elle existe maintenant. La création est redemandée ; toutes portent « IF NOT EXISTS ».
 */
export function creationsReprises(pool: pg.Pool): void {
  const jouer = pool.query.bind(pool) as unknown as (...demande: unknown[]) => Promise<unknown>;
  const creer = async (demande: unknown[]): Promise<unknown> => {
    for (let essai = 1; ; essai += 1) {
      try {
        return await jouer(...demande);
      } catch (erreur) {
        if (essai === 5 || !CROISEMENT.has(String((erreur as { code?: string }).code))) throw erreur;
        await dodo(20 * essai + Math.random() * 50);
      }
    }
  };
  (pool as unknown as { query: unknown }).query = (...demande: unknown[]) => {
    const texte = demande[0];
    return typeof texte === 'string' && CREATION.test(texte) && /IF NOT EXISTS/i.test(texte) ? creer(demande) : jouer(...demande);
  };
}
`;
