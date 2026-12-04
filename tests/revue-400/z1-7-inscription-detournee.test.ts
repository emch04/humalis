import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * R400-Z1-7 (revue de sécurité de la 4.0.0, zone 1). L'inscription libre gardait, pour une adresse pas encore
 * confirmée, le mot de passe d'une demande, et le lien de confirmation ouvrait le compte avec lui. Quelqu'un inscrivait
 * l'adresse d'une autre personne avec son propre mot de passe ; la personne, qui venait elle aussi de s'inscrire,
 * ouvrait le lien reçu, et l'autre entrait dans un compte à son adresse confirmée. Dans les dix minutes (sa demande
 * ignorée sans le dire) comme après (le dernier lien reçu était celui de l'autre).
 *
 * Corrigé : une inscription redemandée avec un autre mot de passe avant sa confirmation est « disputée ». Sa
 * confirmation ne garde aucun mot de passe : avec « mot de passe oublie », le compte s'ouvre sans mot de passe et la
 * personne reçoit le lien pour choisir le sien ; sans, le lien est refusé et l'inscription repart de zéro.
 */
type Suite = { confirmation: number; aChoisir: boolean; attaquantEntre: number; personneEntre: number; choix: number; personneEntreEnsuite: number; attaquantEntreEnsuite: number; liens?: number };

describe('R400-Z1-7 : le lien de confirmation n’ouvre pas le compte avec le mot de passe d’un autre', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z1-7-inscription-detournee.mjs', [preparerServeur('./terrain.humalis', 'z1-7'), preparerServeur('./terrain-appareils.humalis', 'z1-7-sans-oubli')]);
  }, 900_000);

  it('le témoin : les deux inscriptions reçoivent la même réponse, et le lien confirme', () => {
    expect(r.inscriptionDeLAttaquant).toBe(200);
    expect(r.inscriptionDeLaPersonne).toEqual({ envoye: true });
    expect((r.attaquantDAbord as Suite).confirmation).toBe(200);
  });

  it('après la confirmation par la personne, le mot de passe de l’attaquant n’ouvre pas son compte', () => {
    expect(r.connexionDeLAttaquant).not.toBe(200);
    expect(r.compteLuParLAttaquant).toBeNull();
  });

  it('dans les deux ordres, dans les dix minutes ou après : aucun mot de passe n’est gardé, la personne choisit le sien par le lien reçu', () => {
    for (const cas of ['attaquantDAbord', 'personneDAbord', 'attaquantPuisPersonneApresDixMinutes', 'personnePuisAttaquantApresDixMinutes']) {
      const s = r[cas] as Suite;
      expect({ cas, ...s, liens: undefined }).toEqual({ cas, confirmation: 200, aChoisir: true, attaquantEntre: 401, personneEntre: 401, choix: 200, personneEntreEnsuite: 200, attaquantEntreEnsuite: 401, liens: undefined });
    }
    expect((r.attaquantPuisPersonneApresDixMinutes as Suite).liens).toBe(2);
  });

  it('la même personne qui s’inscrit deux fois avec le même mot de passe le garde', () => {
    expect(r.memePersonne).toEqual({ confirmation: 200, aChoisir: false, entre: 200 });
  });

  it('sur chaque vraie base de l’environnement : disputée, aucun mot de passe gardé ; la même personne garde le sien', () => {
    for (const [genre, b] of Object.entries(r.bases as Record<string, Record<string, unknown>>)) {
      expect(b.attaquantDAbord, genre).toEqual({ confirmation: 200, aChoisir: true, attaquantEntre: 401, personneEntre: 401 });
      expect(b.personneDAbord, genre).toEqual({ confirmation: 200, aChoisir: true, attaquantEntre: 401, personneEntre: 401 });
      expect(b.memePersonne, genre).toEqual({ confirmation: 200, aChoisir: false, attaquantEntre: 401, personneEntre: 200 });
    }
  });

  it('sans « mot de passe oublie » : le lien disputé est refusé, puis la personne se réinscrit tout de suite et entre seule', () => {
    expect(r.sansMotDePasseOublie).toEqual({ confirmation: 400, apres: [401, 401], liens: 2, seconde: 200, personneEntre: 200, attaquantEntre: 401 });
  });
});
