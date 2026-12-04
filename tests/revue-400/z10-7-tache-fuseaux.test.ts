import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z10-7 (revue de sécurité de la 4.0.0, zone 10). « Même avec plusieurs serveurs, une seule exécution a lieu » :
 * la base donne chaque période d'une tâche à un seul exemplaire. Mais elle la donnait à quiconque présentait une
 * période DIFFÉRENTE de celle gardée, pas seulement plus récente. Deux exemplaires qui ne sont pas d'accord sur
 * l'heure (deux fuseaux, ou deux horloges qui diffèrent de quelques secondes au changement d'heure) se reprenaient
 * donc la tâche « toutes les heures » à tour de rôle : elle tournait à chaque minute, sur l'un puis sur l'autre, avec
 * ses e-mails, ses notifications et ses écritures. Une période plus ancienne ne reprend plus jamais la main.
 * HUMALIS_ESSAI_POSTGRES rejoue l'essai avec deux exemplaires lancés ensemble (deux minutes d'attente).
 */
describe('R400-Z10-7 : une tâche planifiée ne tourne qu’une fois, même si les exemplaires ne sont pas d’accord sur l’heure', () => {
  let r: Releve;
  let postgres: Releve | undefined;

  beforeAll(() => {
    const dossier = preparerServeur('./z10-terrain.humalis', 'z10-7');
    r = jouer('./z10-7-tache-fuseaux.mjs', [dossier]);
    if (process.env.HUMALIS_ESSAI_POSTGRES) postgres = jouer('./z10-7-tache-fuseaux.mjs', [dossier, 'postgres']);
  }, 900_000);

  it('quatre démarrages de suite sur deux fuseaux : la tâche de l’heure tourne une fois, pas à chaque démarrage', () => {
    expect((r.demarrages as number[])[0]).toBe(1);
    expect(r.demarrages).toEqual([1, 1, 1, 1]);
  });

  it.skipIf(!process.env.HUMALIS_ESSAI_POSTGRES)('PostgreSQL, deux exemplaires ensemble sur deux fuseaux : une exécution, et toujours une deux minutes plus tard', () => {
    expect(postgres).toEqual({ apresLesDeuxDemarrages: 1, uneMinutePlusTard: 1, deuxMinutesPlusTard: 1, periodes: 1 });
  });
});
