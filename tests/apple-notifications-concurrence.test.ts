import { describe, it, expect } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';

/**
 * Le délégué des notifications est aussi celui de l'application (UIApplicationDelegate, isolé sur le
 * fil principal). Sa réponse « willPresent », demandée par UNUserNotificationCenterDelegate sans
 * isolation, doit être « nonisolated » : sinon Swift 6 refuse de compiler (Xcode 26).
 */
const SOURCE = [
  'serveur "api" :',
  '    donnee note :',
  '        texte : texte',
  '    route "notes" :',
  '        connecte peut lire note',
  '',
  'page "accueil" :',
  '    titre "Accueil"',
  '    bouton "Me prévenir"',
  '    quand l\'utilisateur clique sur "Me prévenir" :',
  '        activer notifications',
  '',
].join('\n');

describe('les notifications compilent avec Swift 6', () => {
  const { application, diagnostics } = compiler(SOURCE);
  it('compile', () => {
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  });
  it('« willPresent » est nonisolated', () => {
    const { fichiers } = genererProjetApple(application!, { nom: 'essai', source: 'essai.humalis' });
    const notifications = [...fichiers.entries()].find(([chemin]) => chemin.endsWith('Notifications.swift'))?.[1] ?? '';
    expect(notifications).toContain('final class DelegueNotifications');
    expect(notifications).toMatch(/nonisolated func userNotificationCenter\(_ centre: UNUserNotificationCenter, willPresent notification: UNNotification\) async/);
  });
});
