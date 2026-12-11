import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { compilerProjet } from '../src/fichiers.js';
import { compiler } from '../src/compilateur.js';
import { genererGazebo, tailleImage, type FichierGazebo } from '../src/robotique/gazebo.js';
import { preparerGazebo } from '../src/robotique/gazebo-commande.js';
import { enfant, enfants, lireXml, type ElementXml } from '../src/robotique/xml.js';

// Zone 5, S5 : la cible gazebo. Le monde et ses robots en SDF (et en URDF), le pont ros_gz, le lancement, compose.yaml
// avec les paquets ROS 2 des nœuds. L'essai dans Docker (le robot qui bouge sous les vrais nœuds) est à part.

const lire = (chemin: string) => (existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined);
const exemple = (nom: string): FichierGazebo => {
  const chemin = `exemples/robotique/${nom}.humalis`;
  const r = compilerProjet(chemin, lire, lire(chemin)!);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return { chemin, application: r.application! };
};
const source = (chemin: string, texte: string): FichierGazebo => {
  const r = compiler(texte);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return { chemin, application: r.application! };
};
const attribut = (e: ElementXml | undefined, nom: string) => e?.attributs[nom];
const texte = (e: ElementXml | undefined, nom: string) => (e ? enfant(e, nom)?.texte?.trim() : undefined);

describe('--cible gazebo : le dossier produit', () => {
  const projet = genererGazebo(exemple('salle'), [exemple('base-mobile'), exemple('cerveau')]);

  it('écrit le monde, le robot en SDF et en URDF, le pont, le lancement, le Dockerfile, compose.yaml et le paquet du cerveau', () => {
    expect(projet.erreurs).toEqual([]);
    const noms = [...projet.fichiers.keys()];
    for (const f of ['monde.sdf', 'modeles/base/model.sdf', 'modeles/base/model.config', 'robots/base.urdf', 'pont.yaml', 'simulation.launch.py', 'Dockerfile', 'compose.yaml']) expect(noms).toContain(f);
    expect(noms).toContain('noeuds/cerveau/Dockerfile');
    expect(noms).toContain('noeuds/cerveau/src/programme.c');
    // Le nœud de la carte (l'ESP32) ne va pas dans Gazebo : sa base y est jouée par la base différentielle.
    expect(noms.some((n) => n.startsWith('noeuds/base-mobile'))).toBe(false);
    expect(projet.noeuds).toEqual(['cerveau']);
    expect(projet.notes).toEqual(['base-mobile.humalis tourne sur sa carte (esp32-s3), qui ne va pas dans Gazebo : la base « base » y est jouée par une base différentielle, qui suit les consignes de « /cmd_vel » et publie son odométrie sur « /odom ».']);
  });

  it('le monde : les systèmes de Gazebo, le soleil, le sol, le mur fixe, la caisse qui bouge, la base posée par son point le plus bas', () => {
    const sdf = lireXml(projet.fichiers.get('monde.sdf')!, 'monde.sdf');
    const monde = enfant(sdf, 'world')!;
    expect(attribut(monde, 'name')).toBe('salle');
    expect(enfants(monde, 'plugin').map((p) => attribut(p, 'filename'))).toEqual(['gz-sim-physics-system', 'gz-sim-user-commands-system', 'gz-sim-scene-broadcaster-system', 'gz-sim-sensors-system', 'gz-sim-imu-system']);
    expect(texte(enfant(monde, 'light'), 'direction')).toBe('1 -2 -1');
    const modeles = new Map(enfants(monde, 'model').map((m) => [attribut(m, 'name'), m]));
    expect([...modeles.keys()]).toEqual(['sol_1', 'mur', 'caisse']);
    expect(texte(modeles.get('mur'), 'static')).toBe('true');
    expect(texte(modeles.get('caisse'), 'static')).toBe('false');
    expect(texte(modeles.get('caisse'), 'pose')).toBe('2 1.6 0.1 0 0 0');
    const inclus = enfant(monde, 'include')!;
    expect(texte(inclus, 'uri')).toBe('model://base');
    // Les roues de 3,5 cm sous le châssis (à -2 cm) : le bas est à 5,5 cm sous le centre, plus 1 mm.
    expect(texte(inclus, 'pose')).toBe('-2.5 0 0.056 0 0 0');
  });

  it('le robot : un lien par roue, une charnière sur y, les capteurs, la base différentielle sur /cmd_vel avec l\'odométrie sur /odom', () => {
    const modele = enfant(lireXml(projet.fichiers.get('modeles/base/model.sdf')!, 'model.sdf'), 'model')!;
    expect(enfants(modele, 'link').map((l) => attribut(l, 'name'))).toEqual(['chassis', 'roue_gauche', 'roue_droite']);
    // Le corps porte la masse de la roulette fixée devant : 2,01 kg, le centre de masse en avant de l'axe des roues.
    const inertielle = enfant(enfant(modele, 'link')!, 'inertial')!;
    expect(texte(inertielle, 'mass')).toBe('2.01');
    expect(Number(texte(inertielle, 'pose')!.split(' ')[0])).toBeCloseTo(0.12 * 0.01 / 2.01, 9);
    expect(enfants(modele, 'joint').map((j) => [attribut(j, 'name'), attribut(j, 'type'), texte(enfant(j, 'axis'), 'xyz')])).toEqual([['roue_gauche_articulation', 'revolute', '0 1 0'], ['roue_droite_articulation', 'revolute', '0 1 0']]);
    const capteurs = enfants(enfant(modele, 'link')!, 'sensor');
    expect(capteurs.map((c) => [attribut(c, 'type'), texte(c, 'topic'), texte(c, 'update_rate')])).toEqual([['gpu_lidar', '/scan', '10'], ['imu', '/imu', '100'], ['camera', '/image', '5']]);
    expect(capteurs.map((c) => texte(c, 'gz_frame_id'))).toEqual(['base/laser', 'base/centrale_inertielle', 'base/camera']);
    expect(texte(enfant(enfant(capteurs[1]!, 'imu')!, 'orientation_reference_frame'), 'localization')).toBe('ENU');
    const camera = enfant(capteurs[2]!, 'camera')!;
    // 60° de champ vertical, 4 par 3 : 75,2° d'horizontal.
    expect(Number(texte(camera, 'horizontal_fov')) * 180 / Math.PI).toBeCloseTo(75.18, 1);
    const roues = enfant(modele, 'plugin')!;
    expect(attribut(roues, 'filename')).toBe('gz-sim-diff-drive-system');
    expect(['left_joint', 'right_joint', 'wheel_separation', 'wheel_radius', 'topic', 'odom_topic'].map((x) => texte(roues, x))).toEqual(['roue_gauche_articulation', 'roue_droite_articulation', '0.16', '0.035', '/cmd_vel', '/odom']);
    // Des accélérations bornées (sinon le robot se cabre), la vitesse des roues à vide au plus.
    // Le nom que lit Gazebo Harmonic (et non odom_publisher_frequency) : 10 Hz, comme l'odométrie du nœud remplacé.
    expect(texte(roues, 'odom_publish_frequency')).toBe('10');
    expect(['max_linear_acceleration', 'min_linear_acceleration', 'max_angular_acceleration', 'max_linear_velocity'].map((x) => texte(roues, x))).toEqual(['1', '-1', '12.5', '1.099557429']);
  });

  it('l\'URDF : les mêmes pièces, les roues sur des articulations continues', () => {
    const urdf = lireXml(projet.fichiers.get('robots/base.urdf')!, 'base.urdf');
    expect(enfants(urdf, 'link').map((l) => attribut(l, 'name'))).toEqual(['racine', 'chassis', 'roue_gauche', 'roue_droite', 'roulette']);
    expect(enfants(urdf, 'joint').map((j) => [attribut(j, 'name'), attribut(j, 'type')])).toEqual([['chassis_racine', 'fixed'], ['roue_gauche_articulation', 'continuous'], ['roue_droite_articulation', 'continuous'], ['roulette_articulation', 'fixed']]);
  });

  it('le pont ros_gz, le lancement et compose.yaml', () => {
    const pont = projet.fichiers.get('pont.yaml')!;
    for (const [sujet, ros, sens] of [['/clock', 'rosgraph_msgs/msg/Clock', 'GZ_TO_ROS'], ['/scan', 'sensor_msgs/msg/LaserScan', 'GZ_TO_ROS'], ['/imu', 'sensor_msgs/msg/Imu', 'GZ_TO_ROS'], ['/image', 'sensor_msgs/msg/Image', 'GZ_TO_ROS'], ['/cmd_vel', 'geometry_msgs/msg/Twist', 'ROS_TO_GZ'], ['/odom', 'nav_msgs/msg/Odometry', 'GZ_TO_ROS']]) {
      expect(pont).toContain(`- ros_topic_name: "${sujet}"\n  gz_topic_name: "${sujet}"\n  ros_type_name: "${ros}"`);
      expect(pont.split(`ros_topic_name: "${sujet}"`)[1]!.split('\n- ')[0]).toContain(`direction: ${sens}`);
    }
    const lancement = projet.fichiers.get('simulation.launch.py')!;
    expect(lancement).toContain("'gz', 'sim', '-s', '-r'");
    expect(lancement).toContain("package='ros_gz_bridge', executable='parameter_bridge'");
    expect(lancement).toContain('for robot in ["base"]:');
    expect(projet.fichiers.get('Dockerfile')).toContain('FROM ros:jazzy-ros-base');
    expect(projet.fichiers.get('Dockerfile')).toContain('ros-jazzy-ros-gz');
    // Le réseau privé du projet : ni port ouvert, ni réseau ni mémoire partagée de la machine.
    expect(projet.fichiers.get('compose.yaml')).toBe([
      '# Produit par Humalis : le monde dans Gazebo et les nœuds ROS 2 (docker compose up).',
      '# Gazebo et les nœuds se parlent sur le réseau privé du projet ; aucun port n\'est ouvert sur la machine.',
      'name: salle', 'services:', '  gazebo:', '    build: .',
      '  cerveau:', '    build: noeuds/cerveau', '    depends_on: [gazebo]', '',
    ].join('\n'));
    expect(projet.fichiers.get('compose.yaml')).not.toMatch(/ports:|network_mode|ipc:|privileged|volumes:/);
  });

  it('une base commandée par un sujet, sans carte : la base différentielle suit ce sujet, sans odométrie', () => {
    const robot = source('robot.humalis', `robot "base" :
    chassis : boite de 30 par 14 par 8 centimetres, 2 kilogrammes
    roue gauche : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a 0, 8, -2 centimetres
    roue droite : cylindre de 3,5 centimetres de rayon et 2 centimetres de large, 60 grammes, a 0, -8, -2 centimetres
    moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par "/roues"
    moteur droit : fait tourner roue droite, 0,3 newtons metres au plus, commande par "/roues"
    articulations : publie sur "/articulations"
`);
    const p = genererGazebo(undefined, [robot]);
    expect(p.erreurs).toEqual([]);
    expect(p.notes).toEqual([]);
    const modele = projet.fichiers.get('modeles/base/model.sdf') && enfant(lireXml(p.fichiers.get('modeles/base/model.sdf')!, 'm'), 'model')!;
    const [roues, etats] = enfants(modele!, 'plugin');
    expect(texte(roues, 'topic')).toBe('/roues');
    expect(texte(roues, 'odom_topic')).toBe('/model/base/odometry');
    expect(attribut(etats, 'filename')).toBe('gz-sim-joint-state-publisher-system');
    expect(texte(etats, 'topic')).toBe('/articulations');
    expect(p.fichiers.get('pont.yaml')).toContain('ros_topic_name: "/articulations"');
    expect(p.fichiers.get('pont.yaml')).not.toContain('Odometry');
    // Sans monde : un sol de 10 m et le robot à l'origine.
    expect(p.fichiers.get('monde.sdf')).toContain('<box><size>10 10 0.1</size></box>');
  });

  it('une image trop fine pour le message Image est rendue plus petite, comme dans le monde MuJoCo', () => {
    expect(tailleImage(160, 120)).toEqual({ largeur: 160, hauteur: 120 });
    expect(tailleImage(640, 480)).toEqual({ largeur: 170, hauteur: 128 });
  });

  it('refuse ce que Gazebo ne joue pas : un capteur de distance, un robot importé, des moteurs de carte qui ne font pas une base', () => {
    const avec = (lignes: string) => source('robot.humalis', `robot "bras" :
    socle : boite de 10 par 10 par 4 centimetres, 1 kilogramme
${lignes}`);
    expect(genererGazebo(undefined, [avec('    distance : sur le socle a 5, 0, 0 centimetres, de 0,02 a 2 metres, publie sur "/distance"\n')]).erreurs[0])
      .toBe('robot.humalis, ligne 3 : le capteur de distance « distance » n\'a pas d\'équivalent dans Gazebo (Range) : utilisez un laser, ou jouez le robot avec « humalis lancer ».');
    const importe = source('robot.humalis', 'robot "bras" depuis "bras.urdf" :\n');
    expect(genererGazebo(undefined, [importe]).erreurs[0]).toContain('vient de « bras.urdf » : la cible gazebo écrit les robots décrits en Humalis');
    const bras = compiler(`branchements :
    moteur_epaule sur la broche 4 en modulation a 20 kilohertz, entre 0 et 100 %

robot "bras" :
    socle : boite de 10 par 10 par 4 centimetres, 1 kilogramme
    epaule : cylindre de 2 centimetres de rayon et 2 centimetres de large, 50 grammes, a 0, 0, 4 centimetres
    moteur epaule : fait tourner epaule, 0,2 newtons metres au plus, commande par moteur_epaule

micrologiciel pour "esp32-s3" :
    afficher "prêt"
`);
    expect(bras.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(genererGazebo(undefined, [{ chemin: 'bras.humalis', application: bras.application! }]).erreurs[0]).toContain('Gazebo la remplace par une base différentielle, qui demande deux moteurs sur deux roues');
  });
});

describe('humalis compile … --cible gazebo : les fichiers donnés et --monde, comme « humalis lancer »', () => {
  it('le robot, le cerveau et le monde : le cerveau (sans carte) va dans compose.yaml, la base de la carte non', () => {
    const p = preparerGazebo([exemple('base-mobile'), exemple('cerveau')], exemple('salle'));
    expect(typeof p).not.toBe('string');
    const projet = p as Exclude<typeof p, string>;
    expect(projet.erreurs).toEqual([]);
    expect(projet.noeuds).toEqual(['cerveau']);
    expect(projet.fichiers.get('monde.sdf')).toContain('<world name="salle">');
    expect(projet.notes[0]).toContain('base-mobile.humalis tourne sur sa carte (esp32-s3)');
  });

  it('sans --monde : le fichier donné qui décrit un monde en tient lieu ; sinon, le robot seul sur un sol', () => {
    const avecMonde = preparerGazebo([exemple('salle'), exemple('base-mobile')], undefined) as Exclude<ReturnType<typeof preparerGazebo>, string>;
    expect(avecMonde.fichiers.get('monde.sdf')).toContain('<world name="salle">');
    const seul = preparerGazebo([exemple('base-mobile')], undefined) as Exclude<ReturnType<typeof preparerGazebo>, string>;
    expect(seul.erreurs).toEqual([]);
    expect(seul.fichiers.get('monde.sdf')).toContain('<world name="sol">');
    expect(seul.fichiers.get('monde.sdf')).toContain('<box><size>10 10 0.1</size></box>');
  });

  it('refuse deux mondes sans --monde, et des fichiers sans robot', () => {
    expect(preparerGazebo([exemple('salle'), exemple('coin-rouge'), exemple('base-mobile')], undefined)).toBe('plusieurs fichiers donnés décrivent un monde (salle.humalis, coin-rouge.humalis) : donnez celui à jouer avec --monde.');
    expect(preparerGazebo([exemple('cerveau')], exemple('salle'))).toBe('aucun fichier donné ne décrit de robot : la cible gazebo pose des robots (« robot "base" : ») dans un monde (--monde salle.humalis) ; un fichier de nœuds seul se compile avec --cible ros2, ou s\'ajoute au fichier de son robot (humalis compile base-mobile.humalis cerveau.humalis --monde salle.humalis --cible gazebo).');
  });
});
