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
  const BOUTONS = `${SOURCE}\nquand l'utilisateur touche "Accepter" dans une notification :\n    afficher "Accepté"\n`;
  for (const [quoi, source, fichier, classe] of [['sans bouton', SOURCE, 'Notifications.swift', 'DelegueNotifications'], ['avec des boutons', BOUTONS, 'Formes.swift', 'DelegueFormesHumalis']] as const) {
    // UIKit refuse que la fin d'une réponse vienne d'un autre fil que le principal : une méthode « async » la dit de là où elle finit,
    // et l'application touchée en arrière-plan se ferme.
    it(`${quoi} : la réponse se termine sur le fil principal`, () => {
      const lu = compiler(source);
      expect(lu.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      const { fichiers } = genererProjetApple(lu.application!, { nom: 'essai', source: 'essai.humalis' });
      const code = String([...fichiers].find(([c]) => c.endsWith(fichier))?.[1] ?? '');
      expect(code).toContain(`final class ${classe}`);
      expect(code).toMatch(/nonisolated func userNotificationCenter\(_ centre: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler repondre: /);
      expect(code).toMatch(/nonisolated func userNotificationCenter\(_ centre: UNUserNotificationCenter, didReceive reponse: UNNotificationResponse, withCompletionHandler finir: [\s\S]{0,400}?Task \{ @MainActor in[\s\S]{0,300}?fin\.dire\(\)\n {8}\}/);
      expect(code).not.toMatch(/userNotificationCenter\([^\n]*\) async/);
    });
  }
});
