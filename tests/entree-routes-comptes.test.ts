import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { compiler } from '../src/compilateur.js';
import { tableDesChemins } from '../src/cibles/serveur/entree.js';

/**
 * Le relais « entree » envoie au service des comptes les routes que celui-ci sert hors des données :
 * « connecte peut lire son compte » (route « moi ») et « seul admin peut lire comptes ».
 * Défaut relevé dans une vraie application : /api/moi n'était pas dans la table, la page Profil ne recevait rien.
 */
const SOURCE = [
  'serveur "comptes" :',
  '    roles lecteur',
  '    compte :',
  '        nom : texte',
  '    route "moi" :',
  '        connecte peut lire son compte',
  '    route "equipe" :',
  '        seul admin peut lire comptes',
  'serveur "catalogue" :',
  '    comptes du serveur "comptes"',
  '    donnee serie :',
  '        titre : texte',
  '    route "series" :',
  '        connecte peut lire serie',
  'page "accueil" :',
  '    titre "Accueil"',
  '',
].join('\n');

describe('le relais connaît les routes du service des comptes', () => {
  const resultat = compiler(SOURCE);
  it('compile', () => {
    expect(resultat.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  const table = tableDesChemins(resultat.application!.serveurs);
  it('« son compte » va au service des comptes', () => {
    expect(table).toContainEqual({ chemin: '/api/moi', service: 'comptes' });
  });
  it('la route des comptes (admin) va au service des comptes', () => {
    expect(table).toContainEqual({ chemin: '/api/equipe', service: 'comptes' });
  });
  it('les routes des données restent à leur service', () => {
    expect(table).toContainEqual({ chemin: '/api/series', service: 'catalogue' });
  });
});

/**
 * Le temps réel par le relais (vérifications d'avant la revue 4.0.0, 3 décembre 2026) : les routes du temps réel, les
 * salons et les websockets manquaient à la table ; par le relais, tout répondait 404, sauf les listes en direct.
 * L'essai de bout en bout est dans serveur-temps-reel-production.test.ts.
 */
describe('le relais connaît les adresses du temps réel', () => {
  const { application, diagnostics } = compiler(readFileSync(new URL('./serveur-temps-reel-production.humalis', import.meta.url), 'utf8'));
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  const table = tableDesChemins(application!.serveurs);
  /** Le service qui recevrait cette adresse, comme le relais la choisit (le plus précis d'abord). */
  const vers = (adresse: string) => table.find((l) => adresse === l.chemin || adresse.startsWith(l.chemin + '/') || adresse.startsWith(l.chemin + '?'))?.service;
  it('les discussions, la présence et les réunions vont au service des comptes', () => {
    for (const adresse of ['/api/discussions_equipe_messages', '/api/discussions_equipe_messages/direct', '/api/discussions_equipe_vue/moi', '/api/discussions_equipe_conversations', '/api/discussions_equipe_pieces/1/contenu', '/api/presence/direct', '/api/salles_jeton', '/api/salles_vue/conseil', '/api/salles_geste']) {
      expect(vers(adresse), adresse).toBe('comptes');
    }
  });
  it('un salon va au service qui le sert, un websocket aussi', () => {
    expect(vers('/humalis/salons/arene')).toBe('comptes');
    expect(vers('/ws/echo')).toBe('notes');
    expect(vers('/api/notes/direct')).toBe('notes');
  });
  it('un salon ou un websocket inconnus, et les messages entre services, ne vont à aucun service', () => {
    expect(vers('/humalis/salons/rien')).toBeUndefined();
    expect(vers('/ws/rien')).toBeUndefined();
    expect(vers('/humalis/salons/arene-bis')).toBeUndefined();
    expect(vers('/humalis/messages')).toBeUndefined();
  });
});
