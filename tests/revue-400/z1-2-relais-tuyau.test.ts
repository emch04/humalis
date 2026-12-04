import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServices, type Releve } from './aide-essais.js';

/**
 * R400-Z1-2 (revue de sécurité de la 4.0.0, zone 1). Le relais « entree » passe une demande WebSocket au service par un
 * tuyau brut, sans attendre que le service réponde « 101 ». Un service sans websocket répond comme à une requête
 * ordinaire et garde la connexion : tout ce que le client écrit ensuite arrive au service tel quel, avec son propre
 * « X-Forwarded-For ». La limite des connexions par adresse ne compte plus (le défaut 1 de la revue 3.0.0, par un
 * autre chemin), et les adresses que le relais ne sert pas deviennent joignables.
 */
describe('R400-Z1-2 : une demande WebSocket ne fait pas du relais « entree » un tuyau brut vers le service', () => {
  let r: Releve;

  beforeAll(() => {
    const { racine } = preparerServices('../serveur-attaques-revue-300.humalis', 'z1-2');
    r = jouer('./z1-2-relais-tuyau.mjs', [racine]);
  }, 900_000);

  it('le témoin : par le chemin ordinaire, le quatrième essai de connexion est refusé', () => {
    expect(r.ordinaire).toEqual([401, 401, 401, 429, 429, 429]);
  });

  it('dans le tuyau, aucun mot de passe n’est plus essayé une fois la limite atteinte', () => {
    expect(r.tuyau).not.toContain(401);
  });

  it('une adresse que le relais ne sert pas n’arrive pas au service', () => {
    expect(r.parLeRelais).toBe(404);
    expect(r.adresseHorsTable).toBeNull();
  });

  it('le service n’a pas répondu « 101 » : sa réponse revient, puis le relais ferme la connexion', () => {
    expect(r.premiereReponse).toBe(200);
    expect(r.tuyau).toEqual([]);
    expect(r.fermeeParLeRelais).toBe(true);
  });

  it('les autres écritures de la demande (en-têtes, casse, autre route, autre service) n’ouvrent aucun tuyau non plus', () => {
    const variantes = r.variantes as Record<string, { premiereReponse: number | null; suite: number[]; fermeeParLeRelais: boolean }>;
    expect(Object.keys(variantes)).toHaveLength(5);
    for (const [nom, v] of Object.entries(variantes)) {
      expect(v.suite, nom).toEqual([]);
      expect(v.fermeeParLeRelais, nom).toBe(true);
    }
  });

  it('le relais sert toujours les requêtes ordinaires', () => {
    expect(r.lectureOrdinaire).toBe(200);
  });
});
