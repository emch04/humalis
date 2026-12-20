/**
 * Les expériences dans le serveur produit : `src/humalis/experiences.ts`.
 *
 * - `POST /api/experiences/mesures` reçoit les affichages et les réussites des pages et des applications (une ligne
 *   au plus par personne et par événement). Le serveur ne croit pas la variante annoncée : il la recalcule avec
 *   `@astratra/flags` et les règles du programme. La route est ouverte à tout le monde (on voit une page de connexion
 *   avant d'avoir un compte) et passe par le limiteur d'API du pack ; une mesure anonyme peut être faussée par
 *   quelqu'un qui invente des clés : le limiteur freine, il n'empêche pas.
 * - `GET /api/experiences/resultats`, pour un admin : par variante, les personnes qui l'ont vue, celles qui ont
 *   réussi après l'avoir vue, le taux et l'intervalle de Wilson à 95 %.
 *
 * Les mesures se rangent en mémoire, dans PostgreSQL, SQLite ou MySQL (les mêmes requêtes, traduites par la base), ou
 * dans MongoDB.
 */
import type { ExperienceRI } from '../../ri/types.js';
import { reglesDesExperiences } from '../../ri/experiences.js';

export function experiencesServeurTs(experiences: ExperienceRI[]): string {
  const description = Object.fromEntries(experiences.map((e) => [e.nom, { variantes: e.variantes.map((v) => v.nom), defaut: e.variantes[0]?.nom ?? '', ...(e.gagnante !== undefined ? { gagnante: e.gagnante } : {}) }]));
  return String.raw`// Produit par Humalis : les mesures et les résultats des expériences.
import express, { type RequestHandler } from 'express';
import type pg from 'pg';
import { createFlagProvider, createMemorySource } from '@astratra/flags';
import { enDouble, type BaseDocuments } from './documents.js';

type Evenement = 'affichage' | 'reussite';
export interface MesureExperience {
  experience: string;
  cle: string;
  evenement: Evenement;
  variante: string;
  quand: number;
}
/** Par variante : les personnes qui l'ont vue, et celles qui ont réussi après l'avoir vue. */
export interface CompteExperience {
  variante: string;
  personnes: number;
  reussites: number;
}
export interface MagasinExperiences {
  /** Une ligne par personne et par événement : la seconde fois ne change rien. */
  noter(mesure: MesureExperience): Promise<void>;
  compter(experience: string): Promise<CompteExperience[]>;
}

const EXPERIENCES: Record<string, { variantes: string[]; defaut: string; gagnante?: string }> = ${JSON.stringify(description)};
const fournisseur = createFlagProvider({ source: createMemorySource(${JSON.stringify(reglesDesExperiences(experiences))}) });
const CLE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const EVENEMENTS: readonly Evenement[] = ['affichage', 'reussite'];
const id = (experience: string, cle: string, evenement: Evenement) => experience + ':' + cle + ':' + evenement;

/** Les mesures en mémoire : un serveur seul, sans base (elles disparaissent à l'arrêt). */
export function creerExperiencesMemoire(): MagasinExperiences {
  const lignes = new Map<string, MesureExperience>();
  return {
    async noter(mesure) {
      const cle = id(mesure.experience, mesure.cle, mesure.evenement);
      if (!lignes.has(cle)) lignes.set(cle, mesure);
    },
    async compter(experience) {
      const comptes = new Map<string, CompteExperience>();
      for (const l of lignes.values()) {
        if (l.experience !== experience || l.evenement !== 'affichage') continue;
        const c = comptes.get(l.variante) ?? { variante: l.variante, personnes: 0, reussites: 0 };
        c.personnes++;
        if (lignes.has(id(experience, l.cle, 'reussite'))) c.reussites++;
        comptes.set(l.variante, c);
      }
      return [...comptes.values()];
    },
  };
}

/**
 * PostgreSQL, SQLite et MySQL : la même table. « vu » porte l'identifiant de l'affichage de la personne : une
 * réussite se rattache à la variante qu'elle a vue par la clé primaire, sans parcourir la table deux fois.
 */
export function creerExperiencesSql(pool: pg.Pool): MagasinExperiences {
  let prete: Promise<unknown> | undefined;
  const preparer = () =>
    (prete ??= pool
      .query('CREATE TABLE IF NOT EXISTS humalis_experiences (id TEXT PRIMARY KEY, experience TEXT NOT NULL, cle TEXT NOT NULL, evenement TEXT NOT NULL, variante TEXT NOT NULL, vu TEXT NOT NULL, quand BIGINT NOT NULL)')
      .catch((erreur: unknown) => {
        prete = undefined;
        throw erreur;
      }));
  return {
    async noter(mesure) {
      await preparer();
      await pool.query(
        'INSERT INTO humalis_experiences (id, experience, cle, evenement, variante, vu, quand) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING',
        [id(mesure.experience, mesure.cle, mesure.evenement), mesure.experience, mesure.cle, mesure.evenement, mesure.variante, id(mesure.experience, mesure.cle, 'affichage'), mesure.quand],
      );
    },
    async compter(experience) {
      await preparer();
      const vues = await pool.query("SELECT variante, COUNT(*) AS n FROM humalis_experiences WHERE experience = $1 AND evenement = 'affichage' GROUP BY variante", [experience]);
      const reussies = await pool.query("SELECT a.variante AS variante, COUNT(*) AS n FROM humalis_experiences r JOIN humalis_experiences a ON a.id = r.vu WHERE r.experience = $1 AND r.evenement = 'reussite' GROUP BY a.variante", [experience]);
      const reussites = new Map(reussies.rows.map((l: Record<string, unknown>) => [String(l.variante), Number(l.n)]));
      return vues.rows.map((l: Record<string, unknown>) => ({ variante: String(l.variante), personnes: Number(l.n), reussites: reussites.get(String(l.variante)) ?? 0 }));
    },
  };
}

/** MongoDB : une collection, une fiche par personne et par événement (_id unique). */
export function creerExperiencesDocuments(base: BaseDocuments): MagasinExperiences {
  const collection = base.collection<{ _id: string; experience: string; cle: string; evenement: Evenement; variante: string; vu: string; quand: number }>('humalis_experiences');
  let prete: Promise<unknown> | undefined;
  const preparer = () =>
    (prete ??= collection.createIndex({ experience: 1, evenement: 1 }).catch((erreur: unknown) => {
      prete = undefined;
      throw erreur;
    }));
  return {
    async noter(mesure) {
      await preparer();
      try {
        await collection.insertOne({ _id: id(mesure.experience, mesure.cle, mesure.evenement), ...mesure, vu: id(mesure.experience, mesure.cle, 'affichage') });
      } catch (erreur) {
        // La même personne, le même événement : déjà compté.
        if (!enDouble(erreur)) throw erreur;
      }
    },
    async compter(experience) {
      await preparer();
      const vues = await collection.aggregate<{ _id: string; n: number }>([{ $match: { experience, evenement: 'affichage' } }, { $group: { _id: '$variante', n: { $sum: 1 } } }]).toArray();
      const reussies = await collection
        .aggregate<{ _id: string; n: number }>([
          { $match: { experience, evenement: 'reussite' } },
          { $lookup: { from: 'humalis_experiences', localField: 'vu', foreignField: '_id', as: 'a' } },
          { $unwind: '$a' },
          { $group: { _id: '$a.variante', n: { $sum: 1 } } },
        ])
        .toArray();
      const reussites = new Map(reussies.map((l) => [l._id, l.n]));
      return vues.map((l) => ({ variante: l._id, personnes: l.n, reussites: reussites.get(l._id) ?? 0 }));
    },
  };
}

/** L'intervalle de Wilson à 95 %, en pourcentage arrondi au dixième ; rien tant que personne n'a vu la variante. */
function wilson(reussites: number, personnes: number): { taux: number | null; bas: number | null; haut: number | null } {
  if (personnes === 0) return { taux: null, bas: null, haut: null };
  const z = 1.959963984540054;
  const p = reussites / personnes;
  const z2n = (z * z) / personnes;
  const centre = (p + z2n / 2) / (1 + z2n);
  const marge = (z * Math.sqrt((p * (1 - p)) / personnes + z2n / (4 * personnes))) / (1 + z2n);
  const pourcent = (x: number) => Math.round(Math.min(1, Math.max(0, x)) * 1000) / 10;
  return { taux: pourcent(p), bas: pourcent(centre - marge), haut: pourcent(centre + marge) };
}

/** Les routes, montées sur /api/experiences. */
export function routesExperiences(magasin: MagasinExperiences, acces: { toutLeMonde: RequestHandler[]; seulAdmin: RequestHandler[] }): express.Router {
  const routeur = express.Router();
  routeur.post('/mesures', ...acces.toutLeMonde, async (req, res, next) => {
    try {
      const corps = (req.body ?? {}) as Record<string, unknown>;
      const nom = corps.experience;
      if (typeof nom !== 'string' || !Object.hasOwn(EXPERIENCES, nom)) {
        res.status(400).json({ erreur: "cette expérience n'existe pas sur ce serveur" });
        return;
      }
      if (typeof corps.cle !== 'string' || !CLE.test(corps.cle)) {
        res.status(400).json({ erreur: 'la clé de la personne est mal formée' });
        return;
      }
      if (typeof corps.evenement !== 'string' || !EVENEMENTS.includes(corps.evenement as Evenement)) {
        res.status(400).json({ erreur: "l'événement est « affichage » ou « reussite »" });
        return;
      }
      const experience = EXPERIENCES[nom]!;
      // Le test est fini (« gagnante ») : plus rien n'est compté.
      if (experience.gagnante === undefined) {
        // La variante annoncée par l'appareil n'est jamais crue : le serveur la recalcule.
        const tiree = await fournisseur.resolveString(nom, experience.defaut, { targetingKey: corps.cle });
        const variante = experience.variantes.includes(tiree.value) ? tiree.value : experience.defaut;
        await magasin.noter({ experience: nom, cle: corps.cle, evenement: corps.evenement as Evenement, variante, quand: Date.now() });
      }
      res.status(204).end();
    } catch (erreur) {
      next(erreur);
    }
  });
  routeur.get('/resultats', ...acces.seulAdmin, async (_req, res, next) => {
    try {
      res.set('Cache-Control', 'private, no-store');
      const experiences = [];
      for (const [nom, experience] of Object.entries(EXPERIENCES)) {
        const comptes = new Map((await magasin.compter(nom)).map((c) => [c.variante, c]));
        const variantes = experience.variantes.map((variante) => {
          const c = comptes.get(variante) ?? { variante, personnes: 0, reussites: 0 };
          return { variante, personnes: c.personnes, reussites: c.reussites, ...wilson(c.reussites, c.personnes) };
        });
        experiences.push({ nom, ...(experience.gagnante !== undefined ? { gagnante: experience.gagnante } : {}), variantes });
      }
      res.json({ experiences });
    } catch (erreur) {
      next(erreur);
    }
  });
  return routeur;
}
`;
}
