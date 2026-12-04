import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServices, type Releve } from './aide-essais.js';

/**
 * Revue de sécurité de la 4.0.0, zone 10 : le post-quantique au bout, sur un projet en services lancé en production.
 * La première vague n'avait attaqué que la politique hybride, et jamais un jeton composite présenté directement à un
 * service. Aucun défaut trouvé : cet essai garde ce qui a été vérifié (vingt-six jetons forgés, huit signatures
 * refusées en transition, la date de fin, les clés révoquées).
 */
describe('zone 10 : jetons composites, politiques « transition » et « classique », clés révoquées', () => {
  let r: Record<string, Releve>;

  beforeAll(() => {
    const { racine } = preparerServices('../serveur-attaques-revue-300.humalis', 'z10-pq');
    r = jouer('./z10-post-quantique.mjs', [racine]) as Record<string, Releve>;
  }, 900_000);

  it('le témoin : la session (64 caractères) ouvre les deux services ; le jeton gardé côté serveur est composite', () => {
    expect(r.jetons!.algorithme).toBe('ML-DSA-65-ES256');
    expect(r.jetons!.identifiantDeSession).toBe(64);
    expect(r.jetons!.temoin).toEqual([200, 201]);
  });

  it('vingt-six jetons forgés (une moitié de signature retirée, algorithme changé, HS256 avec la clé publique, clé d’un attaquant, clé d’un service) : tous refusés par les deux services', () => {
    const forges = r.jetons!.forges as Record<string, boolean>;
    expect(Object.keys(forges)).toHaveLength(26);
    for (const [nom, refuse] of Object.entries(forges)) expect(refuse, nom).toBe(true);
  });

  it('après la déconnexion, ni la session ni le jeton lui-même n’ouvrent plus rien', () => {
    expect(r.jetons!.apresLaDeconnexion).toEqual([[401, 401], [401, 401]]);
  });

  it('en transition, un service pas encore hybride est lu en classique et en ancien format, une seule fois chacun', () => {
    expect(r.transition!.permis).toEqual([200, 200]);
    expect(r.transition!.ancienFormatRejoue).toEqual([200, 409]);
  });

  it('en transition, jamais la signature classique d’un service déjà hybride, ni un ancien format détourné', () => {
    // 403 : la signature hybride du service est lue (il n'a simplement pas ce droit) ; 401 : la signature est refusée.
    expect(r.transition!.hybrideDUnServiceHybride).toBe(403);
    const refuses = r.transition!.refuses as Record<string, number>;
    expect(Object.keys(refuses)).toHaveLength(8);
    for (const [nom, statut] of Object.entries(refuses)) expect(statut, nom).toBe(401);
  });

  it('après la date de fin, sans redémarrer, le classique et l’ancien format sont refusés', () => {
    expect(r.transition!.apresLaDate).toEqual([401, 401]);
  });

  it('une transition sans date, ou avec une date illisible, refuse de démarrer', () => {
    expect(Object.keys(r.transitionSansDate!).sort()).toEqual(['catalogue', 'commandes', 'comptes']);
    expect(Object.keys(r.transitionDateIllisible!).sort()).toEqual(['catalogue', 'commandes', 'comptes']);
  });

  it('en politique classique : pas de rejeu, pas d’ancien format, pas la clé d’un autre service', () => {
    expect(r.classique).toEqual({ rejeu: [200, 409], ancienFormat: 401, parUnAutreService: 401 });
  });

  it('une clé révoquée est refusée tout de suite : chaque moitié de la clé d’un service, et la clé des jetons', () => {
    expect(r.revoquees!.temoin).toEqual({ sessionAuCatalogue: 201, appelSigne: 200 });
    expect((r.revoquees!.moitieES256 as { appelSigne: number }).appelSigne).toBe(401);
    expect((r.revoquees!.moitieMlDsa as { appelSigne: number }).appelSigne).toBe(401);
    expect((r.revoquees!.cleDesJetons as { sessionAuCatalogue: number }).sessionAuCatalogue).toBe(401);
  });

  it('un service dont la propre clé est révoquée refuse de démarrer', () => {
    expect(r.saPropreCle).toEqual({ commandes: 'HUMALIS_SERVICE_CLE_PRIVEE' });
  });
});
