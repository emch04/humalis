import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { REGLE_ETAT_JS } from '../src/cibles/commun/etat-serveur-js.js';

/** Quand l'application est hors ligne, quand elle repose la question, ce qu'elle affiche : les quatre moteurs jouent ces mêmes cas. */
const CAS = JSON.parse(readFileSync(new URL('./donnees/etat-serveur.json', import.meta.url), 'utf8')) as { nom: string; pas: { t: number; fait: string; horsLigne: boolean; affiche: boolean; prochaine: number | null }[] }[];
const { EtatServeur } = new Function(`${REGLE_ETAT_JS}\nreturn { EtatServeur };`)() as { EtatServeur: new () => any };

describe('l’état du serveur', () => {
  it.each(CAS)('$nom', ({ pas }) => {
    const etat = new EtatServeur();
    const lus = pas.map(({ t, fait }) => {
      if (fait === 'question') { etat.poser(); etat.echec(t, true); }
      else if (fait === 'absent' || fait === 'present') etat.reseau(fait === 'present', t);
      else if (fait === 'rien') etat.montrer(t);
      else etat[fait](t);
      return { t, fait, horsLigne: etat.horsLigne, affiche: etat.affiche, prochaine: etat.prochaine };
    });
    expect(lus).toEqual(pas);
  });
  it('pendant une question, un autre échec ne la relance pas', () => {
    const etat = new EtatServeur();
    etat.echec(0); etat.poser(); etat.echec(1200);
    expect(etat.prochaine).toBeNull();
    etat.echec(2300, true);
    expect(etat.horsLigne).toBe(true);
  });
});
