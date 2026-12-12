/**
 * Essais d'attaque de la zone « robotique, ROS 2 et Gazebo » (revue 4.1.0).
 * Chaque bloc prouve un défaut avant correction, puis la fermeture de la classe de défauts et les cas sains voisins.
 */
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { compilerProjet } from '../../src/fichiers.js';
import { composeYaml, genererGazebo, pontEnYaml } from '../../src/robotique/gazebo.js';
import { fichiersPaquetRos } from '../../src/cibles/carte/ros2.js';
import type { Robot } from '../../src/parser/ast-robots.js';

function dansDossierTemporaire(fn: (racine: string) => void): void {
  const racine = mkdtempSync(join(tmpdir(), 'humalis-revue-robot-'));
  try {
    fn(racine);
  } finally {
    rmSync(racine, { recursive: true, force: true });
  }
}

describe('Revue 4.1.0 — Robotique, ROS 2 et Gazebo : attaques', () => {
  it('Constat 6 : injection YAML/chemin/XML dans compose.yaml, pont.yaml, genererGazebo et paquet ROS 2', () => {
    // 1. composeYaml : un nom de fichier avec saut de ligne injecte des clés Docker Compose (ex. privileged: true).
    const compose = composeYaml('monde', ['noeud\n    privileged: true\n  piege']);
    expect(compose).not.toMatch(/^\s*privileged\s*:/m);

    // 2. pontEnYaml : un nom de sujet avec guillemet et saut de ligne casse la chaîne YAML et injecte des clés.
    const robotPiege: Robot = {
      type: 'Robot',
      nom: 'r1',
      pieces: [],
      moteurs: [],
      capteurs: [{ nom: 'lidar', genre: 'laser', piece: 'corps', sujet: '/scan"\n- ros_topic_name: "/pwn', periodeMs: 100, ligne: 1 }],
      ligne: 1,
    };
    const pont = pontEnYaml([{ robot: robotPiege }]);
    expect(pont).not.toMatch(/^- ros_topic_name: "\/pwn"/m);

    // 3. genererGazebo : un fichier nommé « ...humalis » (nomFichier == "..") ne doit pas écrire hors de noeuds/.
    dansDossierTemporaire((dossier) => {
      const sourceNoeud = `noeud "n" :\n    variable ordre (Twist)\n    publier ordre sur "/cmd_vel" toutes les 100 millisecondes\n`;
      const sourceRobot = `robot "bot" :\n    corps : boite de 30 par 20 par 10 centimetres, 2 kilogrammes\n\nmonde "salle" :\n    sol de 10 par 10 metres\n    robot "bot" a 0, 0, 0 metres regardant vers 1, 0, 0\n`;
      const rNoeud = compilerProjet(join(dossier, '...humalis'), () => undefined, sourceNoeud);
      const rRobot = compilerProjet(join(dossier, 'monde.humalis'), () => undefined, sourceRobot);
      expect(rNoeud.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(rRobot.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const gz = genererGazebo(
        { chemin: join(dossier, 'monde.humalis'), application: rRobot.application! },
        [{ chemin: join(dossier, '...humalis'), application: rNoeud.application! }],
      );
      expect(gz.erreurs).toEqual([]);
      const cheminsNoeuds = [...gz.fichiers.keys()].filter((k) => k.includes('Dockerfile') && k !== 'Dockerfile');
      expect(cheminsNoeuds.length).toBe(1);
      expect(cheminsNoeuds[0]).not.toContain('..');
    });

    // 4. fichiersPaquetRos : source avec saut de ligne ou balises XML ne doit pas casser package.xml ni injecter dans CMake/Dockerfile.
    const paquets = new Map(fichiersPaquetRos('mon_noeud', 'a</description><evil/>\nRUN id #'));
    expect(paquets.get('package.xml')).not.toContain('<evil/>');
    expect(paquets.get('CMakeLists.txt')).not.toMatch(/^RUN id/m);
    expect(paquets.get('Dockerfile')).not.toMatch(/^RUN id/m);

    // Cas sain voisin : un monde et un nœud propres restent lisibles.
    const composeSain = composeYaml('salle', ['cerveau']);
    expect(composeSain).toContain('  cerveau:');
    expect(composeSain).toContain('    build: noeuds/cerveau');
  });
});
