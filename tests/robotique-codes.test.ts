import { describe, expect, it } from 'vitest';
import { CODES, CODES_RETIRES, PLAGES_RESERVEES } from '../catalogue/codes';
import { numeroter } from '../scripts/generer-codes.mjs';

// Une plage de codes réservée (HUM-3600 à HUM-3699 pour les robots en simulation, HUM-3800 à HUM-3899
// pour la vision) ; « --numeroter » ne la donne qu'aux entrées de la zone et la saute pour les autres.

describe('les plages de codes réservées', () => {
  it('réserve HUM-3600 à HUM-3699 aux robots en simulation et HUM-3800 à HUM-3899 à la vision', () => {
    expect(PLAGES_RESERVEES.map((p) => [p.debut, p.fin])).toEqual(expect.arrayContaining([[3600, 3699], [3800, 3899]]));
    expect(PLAGES_RESERVEES[0]!.prefixes).toEqual(['robot-', 'monde-', 'simulation-', 'gazebo-']);
    // Aucun code hors de la zone dans ses plages.
    for (const [id, code] of Object.entries(CODES)) {
      const n = Number(code.slice(4));
      const plage = PLAGES_RESERVEES.find((p) => n >= p.debut && n <= p.fin);
      if (plage) expect(plage.prefixes.some((prefixe) => id.startsWith(prefixe)), `${id} : ${code}`).toBe(true);
    }
  });

  it('une entrée de la zone prend le premier numéro libre de sa plage ; une autre saute les plages', () => {
    const sans = { ...CODES };
    delete sans['parole-dans-serveur'];
    delete sans['agent-appareil-euros'];
    const plusGrand = Math.max(...Object.values(sans).map((c) => Number(c.slice(4))).filter((n) => !PLAGES_RESERVEES.some((p) => n >= p.debut && n <= p.fin)));
    const plages = [{ zone: 'essai', debut: 3900, fin: 3999, prefixes: ['parole-'] }, ...PLAGES_RESERVEES, { zone: 'essai 2', debut: plusGrand + 1, fin: plusGrand + 1, prefixes: ['zzz-'] }];
    const numerotes = numeroter(sans, CODES_RETIRES, plages);
    expect(numerotes['parole-dans-serveur']).toBe('HUM-3900');
    // Le numéro suivant, après « zzz- », hors de toute plage réservée (elles peuvent commencer juste là).
    let suivant = plusGrand + 2;
    while (PLAGES_RESERVEES.some((p) => suivant >= p.debut && suivant <= p.fin)) suivant++;
    expect(numerotes['agent-appareil-euros']).toBe(`HUM-${String(suivant).padStart(4, '0')}`);
  });
});
