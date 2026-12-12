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
import { importerMjcfMonde, importerMjcfRobot, importerSdf, importerUrdf } from '../../src/robotique/import.js';
import { ecrireMjcf } from '../../src/robotique/mjcf.js';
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

  it('Constat 7 : injection XML via scale MJCF et valeurs NaN/Infinity/démesurées en MJCF, URDF et SDF', () => {
    // 1. MJCF <mesh scale="..."> non validé ni échappé -> injection XML dans <asset> lors de mondeEnMjcf.
    const mjcfScaleXml = `<mujoco><asset><mesh name="m" file="a.obj" scale="1 1 1&quot;/&gt;&lt;mesh name=&quot;evil&quot; file=&quot;/etc/passwd"/></asset><worldbody><body name="b"><geom type="mesh" mesh="m"/></body></worldbody></mujoco>`;
    expect(() => importerMjcfMonde(mjcfScaleXml, 'piege.xml')).toThrow(/échelle|nombre/i);
    // Vérifie aussi que ecrireMjcf échappe même si on passait un objet MondeImporte directement.
    const xmlDirect = ecrireMjcf(
      { type: 'Monde', nom: 'm', formes: [], robots: [], ligne: 1 },
      new Map(),
      {
        robots: new Map(),
        monde: {
          dossier: '.',
          donnees: {
            lignes: [],
            formes: [],
            maillages: [{ nom: 'm', fichier: 'a.obj', echelle: '1 1 1"/><mesh name="evil" file="/etc/passwd' }],
          },
        },
      },
    ).xml;
    expect(xmlDirect).not.toContain('file="/etc/passwd"');

    // 2. MJCF : NaN / Infinity / 1e308 dans pos, mass, size.
    const mjcfNan = `<mujoco><worldbody><body name="b" pos="NaN 0 0"><inertial pos="0 0 0" mass="1e308"/><geom type="box" size="Infinity 1 1"/></body></worldbody></mujoco>`;
    expect(() => importerMjcfRobot(mjcfNan, 'nan.xml', 'r')).toThrow(/nombre|taille|borne/i);

    // 3. URDF : Infinity dans mass/limit, NaN dans inertia (ixy), rayon négatif dans cylinder.
    const urdfInf = `<robot name="r"><link name="base"><inertial><mass value="Infinity"/><inertia ixx="1" iyy="1" izz="1" ixy="NaN" ixz="0" iyz="0"/></inertial><collision><geometry><cylinder radius="-1" length="1e308"/></geometry></collision></link></robot>`;
    expect(() => importerUrdf(urdfInf, 'piege.urdf', 'r')).toThrow(/nombre|positif|borne/i);

    // 4. SDF : taille infinie / masse démesurée.
    const sdfInf = `<sdf><world name="w"><model name="m"><link name="l"><inertial><mass>1e308</mass></inertial><collision><geometry><sphere><radius>Infinity</radius></sphere></geometry></collision></link></model></world></sdf>`;
    expect(() => importerSdf(sdfInf, 'piege.sdf')).toThrow(/nombre|positif|borne/i);

    // Cas sain voisin : URDF et MJCF valides restent acceptés.
    const urdfSain = `<robot name="r"><link name="base"><inertial><mass value="2"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial><collision><geometry><box size="0.3 0.2 0.1"/></geometry></collision></link></robot>`;
    expect(importerUrdf(urdfSain, 'sain.urdf', 'r').racine.nom).toBe('r/base');
    const mjcfSain = `<mujoco><asset><mesh name="m" file="a.stl" scale="0.5 0.5 0.5"/></asset><worldbody><body name="b" pos="0 0 0"><geom type="mesh" mesh="m"/></body></worldbody></mujoco>`;
    expect(importerMjcfMonde(mjcfSain, 'sain.xml').maillages[0]?.echelle).toBe('0.5 0.5 0.5');
  });
});
