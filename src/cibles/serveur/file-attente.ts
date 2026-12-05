import type { InstructionServeurRI, ServeurRI } from '../../ri/types.js';
import { employe } from './logique.js';

export const avecFileAttente = (serveur: ServeurRI): boolean =>
  employe(serveur, (i: InstructionServeurRI) => i.type === 'fileAttente');

/** src/humalis/file-attente.ts : file d'attente persistante en base (mémoire, SQLite, PostgreSQL, MySQL/MariaDB, MongoDB). */
export const FILE_ATTENTE_TS = String.raw`import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { BaseSqlite } from './sqlite.js';
import type { BaseMysql } from './mysql.js';
import type { BaseDocuments } from './documents.js';

export interface DonneeesFile {
  fiches: Record<string, Record<string, unknown>>;
  locaux: Record<string, unknown>;
}

export interface TacheFileAttente {
  id: string;
  nom: string;
  donnees: DonneeesFile;
  essais: number;
  maxEssais: number;
  prochaineFois: number;
}

export interface MagasinFileAttente {
  ajouter(tache: { nom: string; donnees: DonneeesFile; maxEssais: number }): Promise<string>;
  reclamer(maintenant: number): Promise<TacheFileAttente | null>;
  replanifier(id: string, essais: number, prochaineFois: number, erreur: string): Promise<void>;
  terminer(id: string): Promise<void>;
  echouer(id: string, erreur: string): Promise<void>;
}

const VERROU_MS = 5 * 60_000;

export function creerFileAttenteMemoire(): MagasinFileAttente {
  const taches = new Map<string, TacheFileAttente & { statut: 'attente' | 'en_cours' | 'echec'; verrouJusqua: number; erreur?: string }>();
  return {
    async ajouter({ nom, donnees, maxEssais }) {
      const id = randomUUID();
      taches.set(id, { id, nom, donnees: structuredClone(donnees), essais: 0, maxEssais, prochaineFois: Date.now(), statut: 'attente', verrouJusqua: 0 });
      return id;
    },
    async reclamer(maintenant) {
      let choisie: (TacheFileAttente & { statut: 'attente' | 'en_cours' | 'echec'; verrouJusqua: number }) | undefined;
      for (const t of taches.values()) {
        if ((t.statut === 'attente' || (t.statut === 'en_cours' && t.verrouJusqua < maintenant)) && t.prochaineFois <= maintenant) {
          if (!choisie || t.prochaineFois < choisie.prochaineFois) choisie = t;
        }
      }
      if (!choisie) return null;
      choisie.statut = 'en_cours';
      choisie.verrouJusqua = maintenant + VERROU_MS;
      return { id: choisie.id, nom: choisie.nom, donnees: structuredClone(choisie.donnees), essais: choisie.essais, maxEssais: choisie.maxEssais, prochaineFois: choisie.prochaineFois };
    },
    async replanifier(id, essais, prochaineFois, erreur) {
      const t = taches.get(id);
      if (!t) return;
      t.statut = 'attente';
      t.essais = essais;
      t.prochaineFois = prochaineFois;
      t.verrouJusqua = 0;
      t.erreur = erreur;
    },
    async terminer(id) {
      taches.delete(id);
    },
    async echouer(id, erreur) {
      const t = taches.get(id);
      if (!t) return;
      t.statut = 'echec';
      t.verrouJusqua = 0;
      t.erreur = erreur;
    },
  };
}

export function creerFileAttentePostgres(pool: pg.Pool): MagasinFileAttente {
  let prete: Promise<unknown> | undefined;
  const preparer = () => (prete ??= pool.query(
    'CREATE TABLE IF NOT EXISTS humalis_file_attente (id TEXT PRIMARY KEY, nom TEXT NOT NULL, donnees JSONB NOT NULL, essais INTEGER NOT NULL DEFAULT 0, max_essais INTEGER NOT NULL, statut TEXT NOT NULL DEFAULT \'attente\', prochaine_fois BIGINT NOT NULL, verrou_jusqua BIGINT NOT NULL DEFAULT 0, erreur TEXT, cree_le BIGINT NOT NULL)',
  ));
  return {
    async ajouter({ nom, donnees, maxEssais }) {
      await preparer();
      const id = randomUUID();
      const maintenant = Date.now();
      await pool.query(
        'INSERT INTO humalis_file_attente (id, nom, donnees, essais, max_essais, statut, prochaine_fois, verrou_jusqua, cree_le) VALUES ($1, $2, $3::jsonb, 0, $4, \'attente\', $5, 0, $5)',
        [id, nom, JSON.stringify(donnees), maxEssais, maintenant],
      );
      return id;
    },
    async reclamer(maintenant) {
      await preparer();
      const { rows } = await pool.query(
        [
          'UPDATE humalis_file_attente',
          "SET statut = 'en_cours', verrou_jusqua = $2",
          'WHERE id = (',
          '  SELECT id FROM humalis_file_attente',
          "  WHERE (statut = 'attente' OR (statut = 'en_cours' AND verrou_jusqua < $1)) AND prochaine_fois <= $1",
          '  ORDER BY prochaine_fois ASC',
          '  LIMIT 1',
          '  FOR UPDATE SKIP LOCKED',
          ')',
          'RETURNING id, nom, donnees, essais, max_essais, prochaine_fois',
        ].join(' '),
        [maintenant, maintenant + VERROU_MS],
      );
      const r = rows[0] as Record<string, unknown> | undefined;
      if (!r) return null;
      return {
        id: String(r.id),
        nom: String(r.nom),
        donnees: (typeof r.donnees === 'string' ? JSON.parse(r.donnees) : r.donnees) as DonneeesFile,
        essais: Number(r.essais),
        maxEssais: Number(r.max_essais),
        prochaineFois: Number(r.prochaine_fois),
      };
    },
    async replanifier(id, essais, prochaineFois, erreur) {
      await preparer();
      await pool.query('UPDATE humalis_file_attente SET statut = \'attente\', essais = $2, prochaine_fois = $3, verrou_jusqua = 0, erreur = $4 WHERE id = $1', [id, essais, prochaineFois, erreur]);
    },
    async terminer(id) {
      await preparer();
      await pool.query('DELETE FROM humalis_file_attente WHERE id = $1', [id]);
    },
    async echouer(id, erreur) {
      await preparer();
      await pool.query('UPDATE humalis_file_attente SET statut = \'echec\', verrou_jusqua = 0, erreur = $2 WHERE id = $1', [id, erreur]);
    },
  };
}

export function creerFileAttenteSqlite(base: BaseSqlite): MagasinFileAttente {
  let prete: Promise<unknown> | undefined;
  const preparer = () => (prete ??= base.query(
    'CREATE TABLE IF NOT EXISTS humalis_file_attente (id TEXT PRIMARY KEY, nom TEXT NOT NULL, donnees TEXT NOT NULL, essais INTEGER NOT NULL DEFAULT 0, max_essais INTEGER NOT NULL, statut TEXT NOT NULL DEFAULT \'attente\', prochaine_fois INTEGER NOT NULL, verrou_jusqua INTEGER NOT NULL DEFAULT 0, erreur TEXT, cree_le INTEGER NOT NULL)',
  ));
  return {
    async ajouter({ nom, donnees, maxEssais }) {
      await preparer();
      const id = randomUUID();
      const maintenant = Date.now();
      await base.query(
        'INSERT INTO humalis_file_attente (id, nom, donnees, essais, max_essais, statut, prochaine_fois, verrou_jusqua, cree_le) VALUES ($1, $2, $3, 0, $4, \'attente\', $5, 0, $5)',
        [id, nom, JSON.stringify(donnees), maxEssais, maintenant],
      );
      return id;
    },
    async reclamer(maintenant) {
      await preparer();
      const { rows } = await base.query(
        [
          'UPDATE humalis_file_attente',
          "SET statut = 'en_cours', verrou_jusqua = $2",
          'WHERE id = (',
          '  SELECT id FROM humalis_file_attente',
          "  WHERE (statut = 'attente' OR (statut = 'en_cours' AND verrou_jusqua < $1)) AND prochaine_fois <= $1",
          '  ORDER BY prochaine_fois ASC',
          '  LIMIT 1',
          ") AND (statut = 'attente' OR (statut = 'en_cours' AND verrou_jusqua < $1))",
          'RETURNING id, nom, donnees, essais, max_essais, prochaine_fois',
        ].join(' '),
        [maintenant, maintenant + VERROU_MS],
      );
      const r = rows[0];
      if (!r) return null;
      return {
        id: String(r.id),
        nom: String(r.nom),
        donnees: JSON.parse(String(r.donnees)) as DonneeesFile,
        essais: Number(r.essais),
        maxEssais: Number(r.max_essais),
        prochaineFois: Number(r.prochaine_fois),
      };
    },
    async replanifier(id, essais, prochaineFois, erreur) {
      await preparer();
      await base.query('UPDATE humalis_file_attente SET statut = \'attente\', essais = $2, prochaine_fois = $3, verrou_jusqua = 0, erreur = $4 WHERE id = $1', [id, essais, prochaineFois, erreur]);
    },
    async terminer(id) {
      await preparer();
      await base.query('DELETE FROM humalis_file_attente WHERE id = $1', [id]);
    },
    async echouer(id, erreur) {
      await preparer();
      await base.query('UPDATE humalis_file_attente SET statut = \'echec\', verrou_jusqua = 0, erreur = $2 WHERE id = $1', [id, erreur]);
    },
  };
}

export function creerFileAttenteMysql(base: BaseMysql): MagasinFileAttente {
  let prete: Promise<unknown> | undefined;
  const preparer = () => (prete ??= base.query(
    // Écrite comme pour PostgreSQL : la base MySQL traduit elle-même les types (TEXT, JSONB, BIGINT).
    'CREATE TABLE IF NOT EXISTS humalis_file_attente (id TEXT PRIMARY KEY, nom TEXT NOT NULL, donnees TEXT NOT NULL, essais INTEGER NOT NULL DEFAULT 0, max_essais INTEGER NOT NULL, statut TEXT NOT NULL DEFAULT \'attente\', prochaine_fois BIGINT NOT NULL, verrou_jusqua BIGINT NOT NULL DEFAULT 0, erreur TEXT, cree_le BIGINT NOT NULL)',
  ));
  return {
    async ajouter({ nom, donnees, maxEssais }) {
      await preparer();
      const id = randomUUID();
      const maintenant = Date.now();
      await base.query(
        'INSERT INTO humalis_file_attente (id, nom, donnees, essais, max_essais, statut, prochaine_fois, verrou_jusqua, cree_le) VALUES ($1, $2, $3, 0, $4, \'attente\', $5, 0, $5)',
        [id, nom, JSON.stringify(donnees), maxEssais, maintenant],
      );
      return id;
    },
    async reclamer(maintenant) {
      await preparer();
      const { rows } = await base.query(
        'SELECT id, nom, donnees, essais, max_essais, prochaine_fois FROM humalis_file_attente WHERE (statut = \'attente\' OR (statut = \'en_cours\' AND verrou_jusqua < $1)) AND prochaine_fois <= $1 ORDER BY prochaine_fois ASC LIMIT 1',
        [maintenant],
      );
      const r = rows[0];
      if (!r) return null;
      const maj = await base.query(
        'UPDATE humalis_file_attente SET statut = \'en_cours\', verrou_jusqua = $2 WHERE id = $1 AND (statut = \'attente\' OR (statut = \'en_cours\' AND verrou_jusqua < $3))',
        [String(r.id), maintenant + VERROU_MS, maintenant],
      );
      if (maj.rowCount === 0) return null;
      return {
        id: String(r.id),
        nom: String(r.nom),
        donnees: JSON.parse(String(r.donnees)) as DonneeesFile,
        essais: Number(r.essais),
        maxEssais: Number(r.max_essais),
        prochaineFois: Number(r.prochaine_fois),
      };
    },
    async replanifier(id, essais, prochaineFois, erreur) {
      await preparer();
      await base.query('UPDATE humalis_file_attente SET statut = \'attente\', essais = $2, prochaine_fois = $3, verrou_jusqua = 0, erreur = $4 WHERE id = $1', [id, essais, prochaineFois, erreur]);
    },
    async terminer(id) {
      await preparer();
      await base.query('DELETE FROM humalis_file_attente WHERE id = $1', [id]);
    },
    async echouer(id, erreur) {
      await preparer();
      await base.query('UPDATE humalis_file_attente SET statut = \'echec\', verrou_jusqua = 0, erreur = $2 WHERE id = $1', [id, erreur]);
    },
  };
}

export function creerFileAttenteDocuments(base: BaseDocuments): MagasinFileAttente {
  const collection = base.collection<{
    _id: string;
    nom: string;
    donnees: DonneeesFile;
    essais: number;
    maxEssais: number;
    statut: 'attente' | 'en_cours' | 'echec';
    prochaineFois: number;
    verrouJusqua: number;
    erreur?: string;
    creeLe: number;
  }>('humalis_file_attente');
  return {
    async ajouter({ nom, donnees, maxEssais }) {
      const id = randomUUID();
      const maintenant = Date.now();
      await collection.insertOne({ _id: id, nom, donnees, essais: 0, maxEssais, statut: 'attente', prochaineFois: maintenant, verrouJusqua: 0, creeLe: maintenant });
      return id;
    },
    async reclamer(maintenant) {
      const r = await collection.findOneAndUpdate(
        {
          prochaineFois: { $lte: maintenant },
          $or: [{ statut: 'attente' }, { statut: 'en_cours', verrouJusqua: { $lt: maintenant } }],
        },
        { $set: { statut: 'en_cours', verrouJusqua: maintenant + VERROU_MS } },
        { sort: { prochaineFois: 1 }, returnDocument: 'after' },
      );
      if (!r) return null;
      return { id: String(r._id), nom: r.nom, donnees: r.donnees, essais: r.essais, maxEssais: r.maxEssais, prochaineFois: r.prochaineFois };
    },
    async replanifier(id, essais, prochaineFois, erreur) {
      await collection.updateOne({ _id: id }, { $set: { statut: 'attente', essais, prochaineFois, verrouJusqua: 0, erreur } });
    },
    async terminer(id) {
      await collection.deleteOne({ _id: id });
    },
    async echouer(id, erreur) {
      await collection.updateOne({ _id: id }, { $set: { statut: 'echec', verrouJusqua: 0, erreur } });
    },
  };
}

export function demarrerFileAttente(options: {
  magasin: MagasinFileAttente;
  gestionnaires: Record<string, (donnees: DonneeesFile) => Promise<void>>;
  baseDelaiMs?: number;
  intervalleMs?: number;
  journal: (message: string) => void;
}): { reveiller: () => void; arreter: () => void } {
  const baseDelai = options.baseDelaiMs ?? 1000;
  let enCours = false;
  let arrete = false;

  const executer = async () => {
    if (enCours || arrete) return;
    enCours = true;
    try {
      while (!arrete) {
        const tache = await options.magasin.reclamer(Date.now());
        if (!tache) break;
        const gestionnaire = options.gestionnaires[tache.nom];
        if (!gestionnaire) {
          const msg = 'gestionnaire inconnu pour « ' + tache.nom + ' »';
          await options.magasin.echouer(tache.id, msg);
          options.journal("File d'attente : échec définitif de « " + tache.nom + ' » : ' + msg);
          continue;
        }
        try {
          await gestionnaire(tache.donnees);
          await options.magasin.terminer(tache.id);
        } catch (erreur) {
          const essais = tache.essais + 1;
          const msg = erreur instanceof Error ? erreur.message : String(erreur);
          if (essais < tache.maxEssais) {
            const delai = baseDelai * Math.pow(2, tache.essais);
            await options.magasin.replanifier(tache.id, essais, Date.now() + delai, msg);
          } else {
            await options.magasin.echouer(tache.id, msg);
            options.journal("File d'attente : échec définitif de « " + tache.nom + ' » après ' + tache.maxEssais + ' essais : ' + msg);
          }
        }
      }
    } catch (erreur) {
      // Une base injoignable un instant ne fait jamais tomber le serveur : la tâche reste en base, le tour suivant la reprend.
      options.journal("File d'attente : la base ne répond pas (" + (erreur instanceof Error ? erreur.message : String(erreur)) + ') ; nouvel essai au prochain tour.');
    } finally {
      enCours = false;
    }
  };

  // Chaque ajout réveille la file ; ce tour régulier ne sert qu'aux tâches replanifiées et aux autres exemplaires.
  const timer = setInterval(() => {
    void executer();
  }, options.intervalleMs ?? 1000);
  timer.unref();

  return {
    reveiller: () => { void executer(); },
    arreter: () => { arrete = true; clearInterval(timer); },
  };
}
`;
