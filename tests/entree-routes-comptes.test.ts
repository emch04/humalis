import { describe, it, expect } from 'vitest';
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
