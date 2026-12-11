import { describe, expect, it } from 'vitest';
import { SERVEUR_SWIFT } from '../src/cibles/apple/systeme.js';
import { SERVEUR_KT } from '../src/cibles/android/bibliotheque.js';

/**
 * Reste de l'essai du 4 déc. : sur le web, une liste servie « max-age=30 » était resservie après une action (corrigé,
 * b4d253b6). Sur Apple, URLSession suit aussi Cache-Control ; la question restait ouverte. Les lectures et les envois des
 * applications natives passent par une session sans cache HTTP : une lecture après une action repart toujours au serveur.
 */
describe('applications natives : aucune liste resservie par un cache HTTP après une action', () => {
  it('Apple : la session du serveur n’a pas de cache et ignore celui du système', () => {
    const serveur = SERVEUR_SWIFT.slice(SERVEUR_SWIFT.indexOf('@MainActor final class Serveur {'));
    const session = serveur.slice(0, serveur.indexOf('return URLSession(configuration: reglages)'));
    expect(session).toContain('reglages.urlCache = nil');
    expect(session).toContain('reglages.requestCachePolicy = .reloadIgnoringLocalCacheData');
  });

  it('Android : chaque appel au serveur coupe le cache de la connexion, et aucun cache HTTP n’est installé', () => {
    const lancer = SERVEUR_KT.slice(SERVEUR_KT.indexOf('private suspend fun lancer(adresse: String'));
    expect(lancer.slice(0, lancer.indexOf('connexion.connectTimeout'))).toContain('connexion.useCaches = false');
    expect(SERVEUR_KT).not.toContain('HttpResponseCache');
  });
});
