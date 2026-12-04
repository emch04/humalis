import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-9 (revue de sécurité de la 4.0.0, zone 1). Le défaut 11 de la revue 3.0.0 (un index glissé dans une
 * sauvegarde), sur PostgreSQL cette fois : dans une base neuve, la restauration recrée les tables d'après la forme
 * écrite dans la sauvegarde, index compris. Un index unique sur une expression de son choix passait le filtre
 * (« CREATE UNIQUE INDEX … USING btree ((1)) ») : la table ne pouvait plus avoir deux fiches, et chaque création
 * répondait 500, jusqu'à ce que quelqu'un trouve l'index.
 *
 * Corrigé : un index ne porte que sur des colonnes de la table (jamais une expression), un type de colonne ne porte
 * aucune contrainte, et un « unique » n'est repris que s'il est de ceux que le serveur crée lui-même. De même sur
 * MySQL et MariaDB. Demande une vraie base : HUMALIS_ESSAI_POSTGRES, et HUMALIS_ESSAI_MYSQL ou _MARIADB pour elles.
 */
type Essai = { restauration: string; creations: number[] | null; produits: number };
const GENRES = [
  ['postgres', process.env.HUMALIS_ESSAI_POSTGRES, 8],
  ['mysql', process.env.HUMALIS_ESSAI_MYSQL, 4],
  ['mariadb', process.env.HUMALIS_ESSAI_MARIADB, 4],
] as const;

// Sans aucune base, le fichier reste un essai sauté (et non un fichier vide, que vitest compte comme un échec).
describe.skipIf(GENRES.some(([, adresse]) => adresse))('R400-Z1-9 : sans base réelle', () => {
  it.skip('demande HUMALIS_ESSAI_POSTGRES (ou _MYSQL, _MARIADB)', () => {});
});

describe.each(GENRES.filter(([, adresse]) => adresse))('R400-Z1-9 : une sauvegarde modifiée n’ajoute pas un index de son choix (%s)', (genre, _adresse, nombre) => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z1-9-restauration-index.mjs', [preparerServeur('./terrain.humalis', 'z1-9'), genre]);
  }, 900_000);

  it('le témoin : la sauvegarde telle quelle se restaure dans une base neuve, avec son produit, et le serveur repart', () => {
    expect(r.temoin).toEqual({ restauration: 'acceptée', creations: [201, 201], produits: 3 });
  });

  it.skipIf(genre !== 'postgres')('la sauvegarde modifiée (un index unique sur une constante) est refusée, ou n’empêche aucune création ensuite', () => {
    if (r.restauration === 'acceptée') expect(r.creations).toEqual([201, 201]);
    else expect(r.restauration).toBe('refusée');
  });

  it('les autres pièges (unique sur une colonne, sur le rôle des comptes, expression, clé, type, colonne inconnue) sont refusés, rien n’est écrit', () => {
    const variantes = r.variantes as Record<string, Essai>;
    expect(Object.keys(variantes)).toHaveLength(nombre);
    // Refusée : la base est restée neuve ; le serveur y démarre comme sur une base vide, et crée ses deux produits.
    for (const [nom, v] of Object.entries(variantes)) expect(v, nom).toEqual({ restauration: 'refusée', creations: [201, 201], produits: 2 });
  });
});
