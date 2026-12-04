import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererMicrologiciel } from '../../src/cibles/carte/projet.js';
import { programme } from '../analyse/aide.js';
import { racine } from './aide-carte-z5.js';

// Revue 4.0.0, zone E, R400-Z5-4 : un flot de messages sur un sujet écouté fait perdre l'appel du service d'arrêt
// d'urgence. Chaque message reçu ajoutait un événement à la file de la carte (16 places) ; pleine, l'appel du service
// n'y entrait plus, sans un mot, et le service répondait « échec » au bout de 5 s : le robot ne passait pas en
// « urgence ». Joué pour de vrai dans ROS 2 Jazzy (Docker), le nœud du guide (§ 41).
//
//   HUMALIS_ESSAI_DOCKER=1 npx vitest run tests/revue-400/carte-z5-ros-flot.test.ts

const NOEUD = programme(
  'noeud "base_mobile" :',
  '>parametre vitesse_max = 0,5 metres par seconde',
  '>variable odometrie (Odometry)',
  '',
  '>recevoir commande (Twist) sur "/cmd_vel" :',
  '>>variable v = commande.lineaire.x',
  '>>si v est superieur a vitesse_max :',
  '>>>changer v par vitesse_max',
  '>>changer odometrie.vitesse.lineaire.x par v',
  '',
  '>publier odometrie sur "/odom" toutes les 100 millisecondes',
  '',
  '>service "arret_urgence" :',
  '>>passer en etat "urgence"',
  '>>rendre "arrêt demandé"',
);

const docker = spawnSync('docker', ['image', 'inspect', 'ros:jazzy-ros-base'], { encoding: 'utf8' }).status === 0;
describe.skipIf(!docker || !process.env.HUMALIS_ESSAI_DOCKER)('R400-Z5-4 : l’arrêt d’urgence sous un flot de messages (ROS 2, Docker)', () => {
  it('quatre éditeurs inondent /cmd_vel : l’appel de /arret_urgence passe et le robot est en « urgence »', () => {
    const r = compiler(NOEUD);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(racine, 'ros2-flot-'));
    for (const [chemin, contenu] of genererMicrologiciel(r.application!, { nom: 'base_mobile', source: 'base_mobile.humalis', simulee: false })) {
      mkdirSync(join(dossier, chemin, '..'), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    const image = 'humalis-essai-revue-z5-flot';
    const construit = spawnSync('docker', ['build', '-t', image, '.'], { cwd: dossier, encoding: 'utf8', timeout: 900_000 });
    expect(construit.status, construit.stdout.slice(-3000) + construit.stderr.slice(-3000)).toBe(0);
    const nom = `${image}-${process.pid}`;
    // Un domaine ROS à part : deux essais lancés ensemble ne se parlent pas (DDS passe d'un conteneur à l'autre).
    spawnSync('docker', ['run', '-d', '-e', 'ROS_DOMAIN_ID=42', '--name', nom, image], { encoding: 'utf8' });
    try {
      const essai = [
        '. /ws/install/setup.sh',
        'sleep 3',
        'for i in 1 2 3 4; do ros2 topic pub -r 500 /cmd_vel geometry_msgs/msg/Twist "{linear: {x: 0.1}}" >/dev/null 2>&1 & done',
        'sleep 8',
        'echo "flot: $(timeout 30 ros2 service call /arret_urgence std_srvs/srv/Trigger 2>&1 | grep -o "success=[A-Za-z]*, message=.[^)]*")"',
        'kill %1 %2 %3 %4 2>/dev/null; wait 2>/dev/null',
        // Témoin, après le flot : l'appel passe.
        'echo "calme: $(timeout 30 ros2 service call /arret_urgence std_srvs/srv/Trigger 2>&1 | grep -o "success=[A-Za-z]*, message=.[^)]*")"',
      ].join('\n');
      const fini = spawnSync('docker', ['exec', '-e', 'ROS_DOMAIN_ID=42', nom, 'bash', '-c', essai], { encoding: 'utf8', timeout: 180_000 });
      const journal = spawnSync('docker', ['logs', nom], { encoding: 'utf8' });
      writeFileSync(join(racine, 'ros2-flot.txt'), fini.stdout + '\n---\n' + journal.stdout + journal.stderr);
      // Avant la correction : « flot: success=False, message="le service n'a pas répondu en 5 secondes" », et le
      // journal du nœud : « Minuterie : la file des événements est pleine, un tour est sauté. »
      expect(fini.stdout).toContain("flot: success=True, message='arrêt demandé'");
      expect(fini.stdout).toContain("calme: success=True, message='arrêt demandé'");
      expect(journal.stdout + journal.stderr).not.toContain('la file des événements est pleine');
    } finally {
      spawnSync('docker', ['rm', '-f', nom], { encoding: 'utf8' });
    }
  }, 900_000);
});
