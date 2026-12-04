import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-9 (revue de sécurité de la 4.0.0, zone 1). Le défaut 11 de la revue 3.0.0 (un index glissé dans une
 * sauvegarde), sur PostgreSQL cette fois : dans une base neuve, la restauration recrée les tables d'après la forme
 * écrite dans la sauvegarde, index compris. Un index unique sur une expression de son choix passe le filtre
 * (« CREATE UNIQUE INDEX … USING btree ((1)) ») : la table ne peut plus avoir deux fiches, et chaque création répond
 * 500, jusqu'à ce que quelqu'un trouve l'index. Demande HUMALIS_ESSAI_POSTGRES (une vraie base).
 */
describe.skipIf(!process.env.HUMALIS_ESSAI_POSTGRES)('R400-Z1-9 : une sauvegarde modifiée n’ajoute pas un index de son choix (PostgreSQL)', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z1-9-restauration-index.mjs', [preparerServeur('./terrain.humalis', 'z1-9')]);
  }, 900_000);

  it('la sauvegarde modifiée est refusée, ou n’empêche aucune création ensuite', () => {
    if (r.restauration === 'acceptée') expect(r.creations).toEqual([201, 201]);
    else expect(r.restauration).toBe('refusée');
  });
});
