import { describe, expect, it } from 'vitest';
import type { IncomingMessage } from 'node:http';
import { origineAcceptee } from '../src/reseau/websocket.js';

/**
 * L'origine d'une demande de WebSocket (vérifications d'avant la revue de la 4.0.0, 3 décembre 2026). Derrière le relais
 * « entree », « Host » est l'adresse du service : une page servie par le relais lui-même était refusée. L'hôte demandé
 * par le visiteur arrive dans « X-Forwarded-Host », lu seulement derrière un relais déclaré (HUMALIS_RELAIS). L'essai
 * de bout en bout, sur de vrais services lancés en production, est dans serveur-temps-reel-production.test.ts.
 */
const demande = (entetes: Record<string, string | string[]>) => ({ headers: entetes }) as unknown as IncomingMessage;
const relais = { host: '127.0.0.1:3001', 'x-forwarded-host': 'jeu.exemple' };

describe('l’origine d’un websocket, derrière un relais', () => {
  it('une page servie à l’adresse demandée passe : directement, ou par le relais déclaré', () => {
    expect(origineAcceptee(demande({ host: 'jeu.exemple', origin: 'https://jeu.exemple' }))).toBe(true);
    expect(origineAcceptee(demande({ ...relais, origin: 'https://jeu.exemple' }), [], true)).toBe(true);
    // L'hôte du service reste accepté (une page servie par le service lui-même).
    expect(origineAcceptee(demande({ ...relais, origin: 'http://127.0.0.1:3001' }), [], true)).toBe(true);
  });

  it('sans relais déclaré, « X-Forwarded-Host » n’est jamais lu', () => {
    expect(origineAcceptee(demande({ ...relais, origin: 'https://jeu.exemple' }))).toBe(false);
    expect(origineAcceptee(demande({ host: 'jeu.exemple', 'x-forwarded-host': 'ailleurs.exemple', origin: 'https://ailleurs.exemple' }))).toBe(false);
  });

  it('une page d’un autre site reste refusée, quel que soit l’hôte transmis', () => {
    expect(origineAcceptee(demande({ ...relais, origin: 'https://ailleurs.exemple' }), [], true)).toBe(false);
    // Le relais le plus proche écrit la dernière valeur : une première valeur ajoutée par le client ne compte pas.
    expect(origineAcceptee(demande({ host: '127.0.0.1:3001', 'x-forwarded-host': 'ailleurs.exemple, jeu.exemple', origin: 'https://ailleurs.exemple' }), [], true)).toBe(false);
    expect(origineAcceptee(demande({ host: '127.0.0.1:3001', 'x-forwarded-host': 'jeu.exemple, ailleurs.exemple', origin: 'https://ailleurs.exemple' }), [], true)).toBe(true);
    // Un sous-domaine, un port différent, un hôte qui commence pareil : refusés.
    for (const origin of ['https://jeu.exemple.ailleurs.exemple', 'https://jeu.exemple:8443', 'https://evil-jeu.exemple', 'https://jeu.exemplex']) {
      expect(origineAcceptee(demande({ ...relais, origin }), [], true), origin).toBe(false);
    }
  });

  it('un hôte transmis vide, des espaces seules, ou une origine illisible : refusés', () => {
    expect(origineAcceptee(demande({ host: '127.0.0.1:3001', 'x-forwarded-host': '', origin: 'https://jeu.exemple' }), [], true)).toBe(false);
    expect(origineAcceptee(demande({ host: '127.0.0.1:3001', 'x-forwarded-host': ' , ', origin: 'https://jeu.exemple' }), [], true)).toBe(false);
    expect(origineAcceptee(demande({ ...relais, origin: 'null' }), [], true)).toBe(false);
    expect(origineAcceptee(demande({ ...relais, origin: 'pas une adresse' }), [], true)).toBe(false);
  });

  it('les origines permises (HUMALIS_WEBSOCKET_ORIGINES) passent toujours ; aucune autre', () => {
    expect(origineAcceptee(demande({ ...relais, origin: 'https://app.exemple' }), ['https://app.exemple'], true)).toBe(true);
    expect(origineAcceptee(demande({ ...relais, origin: 'https://app.exemple.ailleurs' }), ['https://app.exemple'], true)).toBe(false);
  });
});
