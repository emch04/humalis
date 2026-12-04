import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServeur, type Releve } from './aide-essais.js';

/**
 * Revue de sécurité de la 4.0.0, zone 10 : les clés d'accès hybrides (ES256 et ML-DSA-65, extension « astratraPq »)
 * jouées au bout contre le serveur produit, avec un authentificateur simulé (z10-authentificateur.mjs). La première
 * vague n'avait joué que la demande d'options. Aucun défaut de sécurité trouvé : cet essai garde ce qui a été vérifié.
 */
describe('zone 10 : les clés d’accès hybrides, de l’enregistrement à la connexion', () => {
  let r: Releve;

  beforeAll(() => {
    r = jouer('./z10-cles-acces.mjs', [preparerServeur('./z10-terrain.humalis', 'z10-cles')]);
  }, 900_000);

  it('ajouter une clé redemande le mot de passe, et une session', () => {
    expect(r.optionsSansPreuve).toEqual([403, 403, 401]);
  });

  it('une seconde clé (ML-DSA-65) fausse est refusée à l’enregistrement, et rien n’est gardé', () => {
    expect(r.secondeCleFausse).toEqual({ signatureDUneAutre: 400, cleDUneAutre: 400, extensionVide: 400, algorithmeInconnu: 400 });
    expect(r.clesApresLesRefus).toBe(0);
  });

  it('les témoins : une clé hybride et une clé classique s’enregistrent et ouvrent la session de leur compte', () => {
    expect(r.enregistrements).toEqual([200, 200, 200]);
    expect(r.temoins).toEqual([[200, 'a@essai.test'], [200, 'b@essai.test'], [200, 'a@essai.test']]);
    expect(r.temoinFinal).toEqual([200, 'a@essai.test']);
  });

  it('un autre compte ne reprend pas l’identifiant d’une clé déjà enregistrée', () => {
    expect(r.memeIdentifiantParUnAutre).toBe(true);
    expect(r.cles).toEqual([2, 1]);
  });

  it('dix-neuf attaques (rejeu, signature classique seule pour une clé hybride, seconde signature fausse, échanges entre comptes, cérémonies) : toutes refusées, aucune session', () => {
    const refus = r.refus as Record<string, boolean>;
    expect(Object.keys(refus)).toHaveLength(19);
    for (const [attaque, refusee] of Object.entries(refus)) expect(refusee, attaque).toBe(true);
  });

  it('la même réponse envoyée dix fois en même temps n’ouvre qu’une session', () => {
    expect(r.dixEnMemeTemps).toBe(1);
  });

  it('on ne retire pas la clé d’un autre ; une application Android non déclarée est refusée ; une clé née pour un autre site aussi', () => {
    expect(r.retirerLaCleDUnAutre).toBe(404);
    expect(r.applicationAndroidInconnue).toBe(403);
    expect(r.cleDUnAutreSiteRefusee).toBe(true);
  });

  // R400-Z10-6. ATTEND @astratra/security (webauthn.js, verifyAuthentication et verifyRegistration) : un défi ou une
  // origine qui ne correspondent pas font lever une erreur sans statut par la bibliothèque WebAuthn, que le pack laisse
  // passer telle quelle ; le serveur répond 500, l'écrit au journal et envoie un rapport d'erreur, pour une requête
  // qu'un visiteur anonyme répète à volonté. « it.fails » : l'essai échoue tant que le pack n'en fait pas un refus
  // (401 à la connexion, 400 à l'enregistrement) ; quand la version épinglée le fera, vitest le signalera.
  it.fails('R400-Z10-6 : une réponse qui ne correspond pas au défi reçoit un refus, jamais une erreur 500 (attend le pack de sécurité)', () => {
    expect(r.defiDUneAutreCeremonie).toBe(401);
    expect(r.cleDUnAutreSite).toBe(400);
  });
});
