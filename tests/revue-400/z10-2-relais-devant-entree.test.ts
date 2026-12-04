import { beforeAll, describe, expect, it } from 'vitest';
import { jouer, preparerServices, type Releve } from './aide-essais.js';

/**
 * R400-Z10-2 (revue de sécurité de la 4.0.0, zone 10). Le relais « entree » ne fait pas le HTTPS : en production, un
 * autre relais (Caddy, nginx) est devant lui, et son LISEZMOI dit de régler HUMALIS_RELAIS=1 dans « entree » et dans
 * chaque service. « entree » envoyait alors aux services toute la chaîne X-Forwarded-For : chaque service y lisait
 * l'adresse du relais de façade à la place de celle du visiteur. Tous les visiteurs partageaient les mêmes limites :
 * dix mots de passe faux d'un seul visiteur fermaient la connexion à tout le monde, un quart d'heure, et il
 * recommençait. Prouvé d'abord avec un vrai Caddy (TLS, HTTP/2) dans un conteneur ; ici, un relais de façade en
 * Node joue son rôle, et deux visiteurs arrivent de deux adresses (127.0.0.1 et ::1).
 */
describe('R400-Z10-2 : derrière un relais et « entree », les limites comptent chaque visiteur', () => {
  let r: Releve;

  beforeAll(() => {
    const { racine, noms } = preparerServices('../serveur-attaques-revue-300.humalis', 'z10-2');
    r = jouer('./z10-2-relais-devant-entree.mjs', [racine, noms.join(',')]);
  }, 900_000);

  it('le témoin : le visiteur est bien arrêté après dix mots de passe faux', () => {
    expect((r.remplace as { fausses: number; fermees: number }).fausses).toBe(10);
    expect((r.remplace as { fermees: number }).fermees).toBe(2);
  });

  it('un autre visiteur, à une autre adresse, se connecte toujours', () => {
    expect((r.remplace as { autreVisiteur: number }).autreVisiteur).toBe(200);
  });

  it('les services reçoivent une seule adresse : celle du visiteur, jamais celle du relais de façade ni une adresse inventée', () => {
    expect(r.derriereLaFacade).toBe('127.0.0.1');
    expect(r.derriereLaFacadeV6).toBe('::1');
  });

  it('devant un relais qui ajoute à la suite (nginx), une adresse inventée à chaque essai ne contourne pas la limite', () => {
    expect(r.ajouteAvecAdresseInventee).toBe('127.0.0.1');
    expect(r.ajoute).toEqual({ fausses: 10, fermees: 2, autreVisiteur: 200 });
  });

  it('sans relais devant « entree », rien de ce que la requête écrit n’est cru (adresse, protocole, hôte)', () => {
    expect(r.sansFacade).toEqual({ pour: '127.0.0.1', protocole: 'http', hote: true });
    expect(r.sansFacadeFermees).toBe(2);
  });
});
