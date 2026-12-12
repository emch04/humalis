/**
 * La cible Gazebo (Zone 5, S5) : le monde et ses robots pour Gazebo Harmonic, avec les vrais nœuds ROS 2 Jazzy.
 *
 * Le dossier produit :
 * - `monde.sdf` (le monde, ses formes, sa lumière, ses robots posés), `modeles/<robot>/model.sdf` et `model.config`
 *   (chaque robot en SDF), `robots/<robot>.urdf` (le même robot en URDF, pour robot_state_publisher) ;
 * - `pont.yaml` (le pont ros_gz : les sujets des capteurs et de la base), `simulation.launch.py` (Gazebo sans fenêtre,
 *   le pont, robot_state_publisher) et `gazebo/Dockerfile` ;
 * - `noeuds/<fichier>/` : le paquet ROS 2 de chaque fichier de nœuds (`--cible ros2`), et `compose.yaml` qui lance tout.
 *
 * Les conventions sont celles du monde MuJoCo (mjcf.ts) : mètres, kilogrammes, radians, z vers le haut, un robot
 * regarde vers +x, sa gauche est +y. Un nœud d'une carte (l'ESP32) ne va pas dans Gazebo : sa base est jouée par la
 * base différentielle de Gazebo, sur le sujet où le nœud recevait ses consignes (Twist), et son odométrie vient de
 * Gazebo. Les broches (codeurs, contacts) n'ont pas de sens sans la carte : elles sont laissées.
 */
import type { CapteurRobot, FormeMonde, Monde, PieceRobot, Robot, Vecteur3 } from '../parser/ast-robots.js';
import type { Application } from '../ri/types.js';
import { genererMicrologiciel } from '../cibles/carte/projet.js';
import { basDeLaPiece, n, piecesQuiTournent, rgba, VITESSE_A_VIDE } from './mjcf.js';
import { modeleSur } from './lanceur.js';
import { dirname, resolve } from 'node:path';

/** Un fichier Humalis compilé, avec son chemin. */
export interface FichierGazebo {
  chemin: string;
  application: Application;
}

/** La place d'une image : la borne des données du message Image (comme dans le monde MuJoCo). */
const OCTETS_IMAGE = 65536;
/** Les périodes des capteurs, comme dans le monde MuJoCo : 10 balayages, 100 mesures, 5 images par seconde. */
const FREQUENCES = { laser: 10, centrale: 100, camera: 5, articulations: 50 } as const;
/** L'accélération d'une base différentielle (mètres par seconde au carré), en avant comme au freinage. */
const ACCELERATION = 1;
/** La version du système des conteneurs : ROS 2 Jazzy, Gazebo Harmonic. */
export const IMAGE_ROS = 'ros:jazzy-ros-base';

const echapper = (texte: string): string => texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nomSdf = (nom: string): string => nom.replace(/[^A-Za-z0-9_]/g, '_');
const nomFichier = (chemin: string): string => chemin.replace(/\\/g, '/').split('/').pop()!.replace(/\.humalis$/, '');
const ou = (chemin: string, ligne: number) => `${nomFichier(chemin)}.humalis, ligne ${ligne}`;
const pose = (x: number, y: number, z: number, r = 0, p = 0, w = 0) => `${n(x)} ${n(y)} ${n(z)} ${n(r)} ${n(p)} ${n(w)}`;
const couleurSdf = (rgbaTexte: string) => `<ambient>${rgbaTexte}</ambient><diffuse>${rgbaTexte}</diffuse>`;

/** La taille d'une image qui tient dans le message Image : la même réduction que dans le monde MuJoCo. */
export function tailleImage(largeur: number, hauteur: number): { largeur: number; hauteur: number } {
  if (largeur * hauteur * 3 <= OCTETS_IMAGE) return { largeur, hauteur };
  const k = Math.sqrt(OCTETS_IMAGE / (largeur * hauteur * 3));
  return { largeur: Math.max(1, Math.floor(largeur * k)), hauteur: Math.max(1, Math.floor(hauteur * k)) };
}

/** La géométrie SDF d'une pièce (un cylindre de roue est couché sur l'axe y du robot). */
/** Le dossier des modèles 3d d'un modèle Gazebo (copiés dans le dossier produit), par son adresse model://. */
const maillage = (modele: string, fichier: string) => `model://${modele}/meshes/${fichier.replace(/\\/g, '/')}`;
/** Le modèle Gazebo qui porte les modèles 3d des formes du monde. */
const MODELES_DU_MONDE = 'humalis_monde';

function geometrie(piece: PieceRobot, tourne: boolean, modele = ''): { geometrie: string; rotation: [number, number, number] } {
  const f = piece.forme;
  if (f.genre === 'boite') return { geometrie: `<box><size>${n(f.longueur)} ${n(f.largeur)} ${n(f.hauteur)}</size></box>`, rotation: [0, 0, 0] };
  if (f.genre === 'sphere') return { geometrie: `<sphere><radius>${n(f.rayon)}</radius></sphere>`, rotation: [0, 0, 0] };
  if (f.genre === 'cylindre') return { geometrie: `<cylinder><radius>${n(f.rayon)}</radius><length>${n(f.largeur)}</length></cylinder>`, rotation: tourne ? [Math.PI / 2, 0, 0] : [0, 0, 0] };
  return { geometrie: `<mesh><uri>${echapper(maillage(modele, f.fichier))}</uri></mesh>`, rotation: [0, 0, 0] };
}

/** L'inertie d'une pièce pleine, dans le repère de son lien (un cylindre de roue tourne autour de y). */
function inertie(piece: PieceRobot, tourne: boolean): [number, number, number] {
  const m = piece.masse ?? 0;
  const f = piece.forme;
  if (f.genre === 'boite') return [m * (f.largeur ** 2 + f.hauteur ** 2) / 12, m * (f.longueur ** 2 + f.hauteur ** 2) / 12, m * (f.longueur ** 2 + f.largeur ** 2) / 12];
  if (f.genre === 'sphere') { const i = 2 * m * f.rayon ** 2 / 5; return [i, i, i]; }
  if (f.genre === 'cylindre') {
    const axe = m * f.rayon ** 2 / 2, travers = m * (3 * f.rayon ** 2 + f.largeur ** 2) / 12;
    return tourne ? [travers, axe, travers] : [travers, travers, axe];
  }
  const i = Math.max(m, 1e-6) * 0.01 ** 2;
  return [i, i, i];
}

/**
 * L'inertie d'un lien fait de plusieurs pièces (le corps et les pièces fixées dessus, comme la roulette) : la masse
 * totale, le centre de masse, et le tenseur ramené à ce centre (théorème de Steiner). MuJoCo fait cette somme seul ;
 * sans elle, Gazebo met le centre de masse du robot à deux roues pile sur l'axe, et le robot bascule.
 */
export function inertieComposee(pieces: { piece: PieceRobot; place: Vecteur3 }[]): { masse: number; centre: Vecteur3; tenseur: [number, number, number, number, number, number] } {
  const masse = pieces.reduce((t, x) => t + (x.piece.masse ?? 0), 0);
  const centre = { x: 0, y: 0, z: 0 };
  if (masse > 0) for (const x of pieces) { const m = x.piece.masse ?? 0; centre.x += m * x.place.x / masse; centre.y += m * x.place.y / masse; centre.z += m * x.place.z / masse; }
  let [ixx, iyy, izz, ixy, ixz, iyz] = [0, 0, 0, 0, 0, 0];
  for (const x of pieces) {
    const m = x.piece.masse ?? 0;
    const [a, b, c] = inertie(x.piece, false);
    const d = { x: x.place.x - centre.x, y: x.place.y - centre.y, z: x.place.z - centre.z };
    ixx += a + m * (d.y ** 2 + d.z ** 2); iyy += b + m * (d.x ** 2 + d.z ** 2); izz += c + m * (d.x ** 2 + d.y ** 2);
    ixy -= m * d.x * d.y; ixz -= m * d.x * d.z; iyz -= m * d.y * d.z;
  }
  return { masse, centre, tenseur: [ixx, iyy, izz, ixy, ixz, iyz] };
}

const inertial = (piece: PieceRobot, tourne: boolean, indent: string) => {
  const [ixx, iyy, izz] = inertie(piece, tourne);
  return `${indent}<inertial><mass>${n(piece.masse ?? 0)}</mass><inertia><ixx>${n(ixx)}</ixx><iyy>${n(iyy)}</iyy><izz>${n(izz)}</izz><ixy>0</ixy><ixz>0</ixz><iyz>0</iyz></inertia></inertial>`;
};

/** Les deux roues d'une base différentielle : la gauche (y > 0) et la droite, avec leur rayon et leur écart. */
export function roues(robot: Robot): { gauche: PieceRobot; droite: PieceRobot; rayon: number; entraxe: number } | undefined {
  const tournees = robot.moteurs.map((m) => robot.pieces.find((p) => p.nom === m.piece)).filter((p): p is PieceRobot => p !== undefined);
  if (robot.moteurs.length !== 2 || tournees.length !== 2) return undefined;
  const [a, b] = tournees as [PieceRobot, PieceRobot];
  if (a.forme.genre !== 'cylindre' || b.forme.genre !== 'cylindre' || Math.abs(a.forme.rayon - b.forme.rayon) > 1e-9) return undefined;
  if (Math.abs(a.place.x - b.place.x) > 1e-6 || Math.abs(a.place.z - b.place.z) > 1e-6 || Math.sign(a.place.y) * Math.sign(b.place.y) !== -1) return undefined;
  const [gauche, droite] = a.place.y > b.place.y ? [a, b] : [b, a];
  return { gauche, droite, rayon: a.forme.rayon, entraxe: gauche.place.y - droite.place.y };
}

/** Ce que Gazebo doit savoir d'un robot en plus de son bloc : le sujet de sa base et celui de son odométrie. */
export interface BaseGazebo {
  /** Le sujet des consignes (Twist) que la base différentielle suit. */
  commande: string;
  /** Le sujet où publier l'odométrie de la base (celui du nœud de la carte qu'elle remplace), s'il y en a un. */
  odometrie?: string;
}

/** Le robot en SDF : un modèle, un lien par pièce qui tourne, les capteurs, la base différentielle. */
export function robotEnSdf(robot: Robot, base: BaseGazebo | undefined): string {
  const tournent = piecesQuiTournent(robot);
  const [premiere, ...autres] = robot.pieces;
  if (!premiere) return '';
  const corps = nomSdf(premiere.nom);
  const l: string[] = [
    '<?xml version="1.0"?>',
    `<!-- Produit par Humalis : le robot « ${echapper(robot.nom)} » pour Gazebo Harmonic. -->`,
    '<sdf version="1.10">',
    `  <model name="${echapper(nomSdf(robot.nom))}">`,
    `    <link name="${corps}">`,
  ];
  // Le corps et ses pièces fixées : un seul lien, une seule inertie.
  const fixees = autres.filter((p) => !tournent.has(p.nom));
  const composee = inertieComposee([{ piece: premiere, place: { x: 0, y: 0, z: 0 } }, ...fixees.map((p) => ({ piece: p, place: p.place }))]);
  const t = composee.tenseur;
  l.push(`      <inertial><pose>${pose(composee.centre.x, composee.centre.y, composee.centre.z)}</pose><mass>${n(composee.masse)}</mass><inertia><ixx>${n(t[0])}</ixx><iyy>${n(t[1])}</iyy><izz>${n(t[2])}</izz><ixy>${n(t[3])}</ixy><ixz>${n(t[4])}</ixz><iyz>${n(t[5])}</iyz></inertia></inertial>`);
  const forme = (piece: PieceRobot, tourne: boolean, place: Vecteur3, indent: string, frottement?: number, couleur = '0.85 0.55 0.15 1') => {
    const g = geometrie(piece, tourne, nomSdf(robot.nom));
    const p = pose(place.x, place.y, place.z, ...g.rotation);
    const surface = frottement !== undefined ? `<surface><friction><ode><mu>${n(frottement)}</mu><mu2>${n(frottement)}</mu2></ode></friction></surface>` : '';
    return [
      `${indent}<collision name="${nomSdf(piece.nom)}_collision"><pose>${p}</pose><geometry>${g.geometrie}</geometry>${surface}</collision>`,
      `${indent}<visual name="${nomSdf(piece.nom)}_visual"><pose>${p}</pose><geometry>${g.geometrie}</geometry><material>${couleurSdf(couleur)}</material></visual>`,
    ];
  };
  l.push(...forme(premiere, false, { x: 0, y: 0, z: 0 }, '      '));
  // Les pièces fixées au corps, et la roulette (une sphère sans frottement, qui glisse comme une bille).
  for (const piece of autres) {
    if (tournent.has(piece.nom)) continue;
    const roulette = piece.forme.genre === 'sphere';
    l.push(...forme(piece, false, piece.place, '      ', roulette ? 0 : undefined, roulette ? '0.2 0.2 0.2 1' : '0.85 0.55 0.15 1'));
  }
  // Les capteurs posés sur le corps ou sur une pièce fixée.
  for (const capteur of robot.capteurs) {
    if (capteur.genre === 'contact' || capteur.genre === 'articulations') continue;
    const piece = robot.pieces.find((p) => p.nom === capteur.piece)!;
    const sur = piece === premiere ? capteur.place : { x: piece.place.x + capteur.place.x, y: piece.place.y + capteur.place.y, z: piece.place.z + capteur.place.z };
    l.push(...capteurSdf(robot, capteur, sur));
  }
  l.push('    </link>');
  // Les pièces qui tournent : un lien chacune, une charnière autour de l'axe latéral (y).
  for (const piece of autres) {
    if (!tournent.has(piece.nom)) continue;
    const nom = nomSdf(piece.nom);
    const moteur = robot.moteurs.find((m) => m.piece === piece.nom);
    l.push(
      `    <link name="${nom}">`,
      `      <pose relative_to="${corps}">${pose(piece.place.x, piece.place.y, piece.place.z)}</pose>`,
      inertial(piece, true, '      '),
      ...forme(piece, true, { x: 0, y: 0, z: 0 }, '      ', 1, '0.12 0.12 0.12 1'),
      '    </link>',
      `    <joint name="${nom}_articulation" type="revolute">`,
      `      <parent>${corps}</parent><child>${nom}</child>`,
      `      <axis><xyz>0 1 0</xyz><limit><lower>-1e16</lower><upper>1e16</upper>${moteur ? `<effort>${n(moteur.coupleMax)}</effort>` : ''}</limit><dynamics><damping>0.0002</damping></dynamics></axis>`,
      '    </joint>',
    );
  }
  const r = roues(robot);
  if (base && r) {
    l.push(
      '    <plugin filename="gz-sim-diff-drive-system" name="gz::sim::systems::DiffDrive">',
      `      <left_joint>${nomSdf(r.gauche.nom)}_articulation</left_joint>`,
      `      <right_joint>${nomSdf(r.droite.nom)}_articulation</right_joint>`,
      `      <wheel_separation>${n(r.entraxe)}</wheel_separation>`,
      `      <wheel_radius>${n(r.rayon)}</wheel_radius>`,
      `      <topic>${echapper(base.commande)}</topic>`,
      `      <odom_topic>${echapper(base.odometrie ?? `/model/${nomSdf(robot.nom)}/odometry`)}</odom_topic>`,
      `      <frame_id>odom</frame_id><child_frame_id>${echapper(`${robot.nom}/${premiere.nom}`)}</child_frame_id>`,
      // Le nom que lit Gazebo Harmonic (8.x) : odom_publish_frequency ; 10 Hz, comme l'odométrie de la base.
      '      <odom_publish_frequency>10</odom_publish_frequency>',
      // Des accélérations bornées, comme un vrai moteur : sans elles, la roue prend sa vitesse d'un coup et le robot
      // se cabre. La vitesse la plus haute : celle des roues à vide (le même moteur que dans le monde MuJoCo).
      `      <max_linear_acceleration>${n(ACCELERATION)}</max_linear_acceleration><min_linear_acceleration>${n(-ACCELERATION)}</min_linear_acceleration>`,
      `      <max_angular_acceleration>${n(2 * ACCELERATION / r.entraxe)}</max_angular_acceleration><min_angular_acceleration>${n(-2 * ACCELERATION / r.entraxe)}</min_angular_acceleration>`,
      `      <max_linear_velocity>${n(VITESSE_A_VIDE * r.rayon)}</max_linear_velocity><min_linear_velocity>${n(-VITESSE_A_VIDE * r.rayon)}</min_linear_velocity>`,
      '    </plugin>',
    );
  }
  const articulations = robot.capteurs.find((c) => c.genre === 'articulations');
  if (articulations) {
    l.push(
      '    <plugin filename="gz-sim-joint-state-publisher-system" name="gz::sim::systems::JointStatePublisher">',
      `      <topic>${echapper(articulations.sujet)}</topic>`,
      ...autres.filter((p) => tournent.has(p.nom)).map((p) => `      <joint_name>${nomSdf(p.nom)}_articulation</joint_name>`),
      '    </plugin>',
    );
  }
  l.push('  </model>', '</sdf>', '');
  return l.join('\n');
}

function capteurSdf(robot: Robot, c: Exclude<CapteurRobot, { genre: 'contact' | 'articulations' }>, sur: Vecteur3): string[] {
  const entete = (type: string, frequence: number) => [
    `      <sensor name="${nomSdf(c.nom)}" type="${type}">`,
    `        <pose>${pose(sur.x, sur.y, sur.z)}</pose>`,
    `        <always_on>true</always_on><update_rate>${frequence}</update_rate>`,
    `        <topic>${echapper(c.sujet)}</topic>`,
    `        <gz_frame_id>${echapper(`${nomSdf(robot.nom)}/${nomSdf(c.nom)}`)}</gz_frame_id>`,
  ];
  if (c.genre === 'laser') {
    // Comme dans le monde MuJoCo : de -π, un rayon tous les 2π / n.
    const pas = 2 * Math.PI / c.rayons;
    return [...entete('gpu_lidar', FREQUENCES.laser),
      '        <lidar>',
      `          <scan><horizontal><samples>${c.rayons}</samples><resolution>1</resolution><min_angle>${n(-Math.PI)}</min_angle><max_angle>${n(-Math.PI + pas * (c.rayons - 1))}</max_angle></horizontal></scan>`,
      `          <range><min>${n(c.minimum)}</min><max>${n(c.maximum)}</max><resolution>0.001</resolution></range>`,
      '        </lidar>',
      '      </sensor>'];
  }
  // L'orientation par rapport au monde (est, nord, haut), comme celle de la centrale du monde MuJoCo : sans ce repère,
  // Gazebo en donne une retournée, et le cap lu par le nœud est faux.
  if (c.genre === 'centrale') return [...entete('imu', FREQUENCES.centrale), '        <imu><orientation_reference_frame><localization>ENU</localization></orientation_reference_frame></imu>', '      </sensor>'];
  if (c.genre === 'camera') {
    // Le champ écrit est vertical (comme dans MuJoCo) ; Gazebo demande l'horizontal. L'image tient dans le message.
    const t = tailleImage(c.largeur, c.hauteur);
    const horizontal = 2 * Math.atan(Math.tan(c.champ / 2) * t.largeur / t.hauteur);
    return [...entete('camera', FREQUENCES.camera),
      '        <camera>',
      `          <horizontal_fov>${n(horizontal)}</horizontal_fov>`,
      `          <image><width>${t.largeur}</width><height>${t.hauteur}</height><format>R8G8B8</format></image>`,
      '          <clip><near>0.02</near><far>50</far></clip>',
      '        </camera>',
      '      </sensor>'];
  }
  return [];
}

/** Le robot en URDF (les mêmes pièces), pour robot_state_publisher et les outils de ROS. */
export function robotEnUrdf(robot: Robot): string {
  const tournent = piecesQuiTournent(robot);
  const [premiere, ...autres] = robot.pieces;
  if (!premiere) return '';
  const geometrieUrdf = (p: PieceRobot): string => {
    const f = p.forme;
    if (f.genre === 'boite') return `<box size="${n(f.longueur)} ${n(f.largeur)} ${n(f.hauteur)}"/>`;
    if (f.genre === 'sphere') return `<sphere radius="${n(f.rayon)}"/>`;
    if (f.genre === 'cylindre') return `<cylinder radius="${n(f.rayon)}" length="${n(f.largeur)}"/>`;
    return `<mesh filename="${echapper(f.fichier)}"/>`;
  };
  const lien = (p: PieceRobot, tourne: boolean, place: Vecteur3) => {
    const rpy = tourne ? `${n(Math.PI / 2)} 0 0` : '0 0 0';
    const [ixx, iyy, izz] = inertie(p, tourne);
    return [
      `  <link name="${nomSdf(p.nom)}">`,
      `    <inertial><origin xyz="${n(place.x)} ${n(place.y)} ${n(place.z)}"/><mass value="${n(p.masse ?? 0)}"/><inertia ixx="${n(ixx)}" iyy="${n(iyy)}" izz="${n(izz)}" ixy="0" ixz="0" iyz="0"/></inertial>`,
      `    <visual><origin xyz="${n(place.x)} ${n(place.y)} ${n(place.z)}" rpy="${rpy}"/><geometry>${geometrieUrdf(p)}</geometry></visual>`,
      `    <collision><origin xyz="${n(place.x)} ${n(place.y)} ${n(place.z)}" rpy="${rpy}"/><geometry>${geometrieUrdf(p)}</geometry></collision>`,
      '  </link>',
    ];
  };
  // La racine, sans inertie (KDL n'en veut pas), et le corps fixé dessus.
  const l = ['<?xml version="1.0"?>', `<!-- Produit par Humalis : le robot « ${echapper(robot.nom)} » en URDF. -->`, `<robot name="${echapper(nomSdf(robot.nom))}">`,
    '  <link name="racine"/>', ...lien(premiere, false, { x: 0, y: 0, z: 0 }),
    `  <joint name="${nomSdf(premiere.nom)}_racine" type="fixed"><parent link="racine"/><child link="${nomSdf(premiere.nom)}"/></joint>`];
  for (const p of autres) {
    const tourne = tournent.has(p.nom);
    l.push(...lien(p, tourne, { x: 0, y: 0, z: 0 }));
    l.push(
      `  <joint name="${nomSdf(p.nom)}_articulation" type="${tourne ? 'continuous' : 'fixed'}">`,
      `    <parent link="${nomSdf(premiere.nom)}"/><child link="${nomSdf(p.nom)}"/>`,
      `    <origin xyz="${n(p.place.x)} ${n(p.place.y)} ${n(p.place.z)}"/>${tourne ? '<axis xyz="0 1 0"/>' : ''}`,
      '  </joint>',
    );
  }
  l.push('</robot>', '');
  return l.join('\n');
}

/** Une forme du monde en SDF : un modèle statique, ou qui bouge quand elle a une masse. */
function formeEnSdf(forme: FormeMonde, i: number): string {
  const nom = nomSdf(forme.nom ?? `${forme.genre}_${i + 1}`);
  const couleur = rgba(forme.couleur, forme.genre === 'sol' ? '0.75 0.75 0.72 1' : '0.55 0.6 0.68 1');
  const frottement = forme.frottement !== undefined ? `<surface><friction><ode><mu>${n(forme.frottement)}</mu><mu2>${n(forme.frottement)}</mu2></ode></friction>${forme.rebond ? `<bounce><restitution_coefficient>${n(forme.rebond)}</restitution_coefficient></bounce>` : ''}</surface>` : '';
  let geometrie: string;
  let place = forme.place;
  if (forme.genre === 'sol') {
    geometrie = `<box><size>${n(forme.taille!.x)} ${n(forme.taille!.y)} 0.1</size></box>`;
    place = { x: 0, y: 0, z: -0.05 };
  } else if (forme.genre === 'cube') geometrie = `<box><size>${n(forme.taille!.x)} ${n(forme.taille!.y)} ${n(forme.taille!.z)}</size></box>`;
  else if (forme.genre === 'sphere') geometrie = `<sphere><radius>${n(forme.rayon!)}</radius></sphere>`;
  else if (forme.genre === 'cylindre') geometrie = `<cylinder><radius>${n(forme.rayon!)}</radius><length>${n(forme.hauteur ?? 1)}</length></cylinder>`;
  else geometrie = `<mesh><uri>${echapper(maillage(MODELES_DU_MONDE, forme.fichier!))}</uri></mesh>`;
  const masse = forme.masse;
  let inertieTexte = '';
  if (masse !== undefined) {
    const t = forme.taille ?? { x: 2 * (forme.rayon ?? 0.1), y: 2 * (forme.rayon ?? 0.1), z: 2 * (forme.rayon ?? 0.1) };
    const [ixx, iyy, izz] = forme.genre === 'sphere' ? [2, 2, 2].map(() => 2 * masse * forme.rayon! ** 2 / 5) : [masse * (t.y ** 2 + t.z ** 2) / 12, masse * (t.x ** 2 + t.z ** 2) / 12, masse * (t.x ** 2 + t.y ** 2) / 12];
    inertieTexte = `<inertial><mass>${n(masse)}</mass><inertia><ixx>${n(ixx!)}</ixx><iyy>${n(iyy!)}</iyy><izz>${n(izz!)}</izz><ixy>0</ixy><ixz>0</ixz><iyz>0</iyz></inertia></inertial>`;
  }
  return [
    `    <model name="${nom}">`,
    `      <static>${masse === undefined ? 'true' : 'false'}</static>`,
    `      <pose>${pose(place.x, place.y, place.z)}</pose>`,
    `      <link name="${nom}">${inertieTexte}`,
    `        <collision name="${nom}_collision"><geometry>${geometrie}</geometry>${frottement}</collision>`,
    `        <visual name="${nom}_visual"><geometry>${geometrie}</geometry><material>${couleurSdf(couleur)}</material></visual>`,
    '      </link>',
    '    </model>',
  ].join('\n');
}

/** Le monde en SDF : les systèmes de Gazebo, la lumière, les formes, les robots posés (par leur modèle). */
export function mondeEnSdf(monde: Monde, robots: ReadonlyMap<string, Robot>): string {
  const soleil = monde.soleil ?? { x: 1, y: -1, z: -2 };
  const systeme = (fichier: string, nom: string, dedans = '') => `    <plugin filename="${fichier}" name="${nom}">${dedans}</plugin>`;
  const l = [
    '<?xml version="1.0"?>',
    `<!-- Produit par Humalis : le monde « ${echapper(monde.nom)} » pour Gazebo Harmonic. -->`,
    '<sdf version="1.10">',
    `  <world name="${echapper(nomSdf(monde.nom))}">`,
    '    <physics name="1ms" type="ignored"><max_step_size>0.001</max_step_size><real_time_factor>1</real_time_factor></physics>',
    '    <gravity>0 0 -9.81</gravity>',
    systeme('gz-sim-physics-system', 'gz::sim::systems::Physics'),
    systeme('gz-sim-user-commands-system', 'gz::sim::systems::UserCommands'),
    systeme('gz-sim-scene-broadcaster-system', 'gz::sim::systems::SceneBroadcaster'),
    systeme('gz-sim-sensors-system', 'gz::sim::systems::Sensors', '<render_engine>ogre2</render_engine>'),
    systeme('gz-sim-imu-system', 'gz::sim::systems::Imu'),
    '    <scene><ambient>0.4 0.4 0.4 1</ambient><background>0.62 0.74 0.86 1</background></scene>',
    `    <light type="directional" name="soleil"><cast_shadows>true</cast_shadows><pose>0 0 10 0 0 0</pose><diffuse>0.8 0.8 0.8 1</diffuse><specular>0.2 0.2 0.2 1</specular><direction>${n(soleil.x)} ${n(soleil.y)} ${n(soleil.z)}</direction></light>`,
    ...monde.formes.map(formeEnSdf),
  ];
  for (const p of monde.robots) {
    const robot = robots.get(p.nom);
    if (!robot) continue;
    const tournent = piecesQuiTournent(robot);
    const bas = Math.min(...robot.pieces.map((x) => basDeLaPiece(x, tournent.has(x.nom))));
    const cap = Math.atan2(p.regard.y, p.regard.x);
    l.push(
      '    <include>',
      `      <uri>model://${nomSdf(robot.nom)}</uri>`,
      `      <name>${echapper(nomSdf(robot.nom))}</name>`,
      `      <pose>${pose(p.place.x, p.place.y, p.place.z - bas + 0.001, 0, 0, cap)}</pose>`,
      '    </include>',
    );
  }
  l.push('  </world>', '</sdf>', '');
  return l.join('\n');
}

/** Une ligne du pont ros_gz. */
interface Pont { sujet: string; ros: string; gz: string; sens: 'GZ_TO_ROS' | 'ROS_TO_GZ'; gzSujet?: string }

const yamlTexte = (texte: string): string => (/[\x00-\x1f"\\]/.test(texte) ? JSON.stringify(texte) : `"${texte}"`);
const nomDossierNoeud = (nom: string): string => {
  const propre = nom.replace(/[^A-Za-z0-9_-]/g, '_');
  return propre && propre !== '.' && propre !== '..' ? propre : 'noeud';
};

/** Le pont ros_gz : l'horloge, les capteurs de chaque robot, les consignes et l'odométrie de chaque base. */
export function pontEnYaml(robots: { robot: Robot; base?: BaseGazebo }[]): string {
  const ponts: Pont[] = [{ sujet: '/clock', ros: 'rosgraph_msgs/msg/Clock', gz: 'gz.msgs.Clock', sens: 'GZ_TO_ROS', gzSujet: '/clock' }];
  const ajouter = (p: Pont) => { if (!ponts.some((x) => x.sujet === p.sujet && x.sens === p.sens)) ponts.push(p); };
  for (const { robot, base } of robots) {
    for (const c of robot.capteurs) {
      if (c.genre === 'laser') ajouter({ sujet: c.sujet, ros: 'sensor_msgs/msg/LaserScan', gz: 'gz.msgs.LaserScan', sens: 'GZ_TO_ROS' });
      else if (c.genre === 'centrale') ajouter({ sujet: c.sujet, ros: 'sensor_msgs/msg/Imu', gz: 'gz.msgs.IMU', sens: 'GZ_TO_ROS' });
      else if (c.genre === 'camera') ajouter({ sujet: c.sujet, ros: 'sensor_msgs/msg/Image', gz: 'gz.msgs.Image', sens: 'GZ_TO_ROS' });
      else if (c.genre === 'articulations') ajouter({ sujet: c.sujet, ros: 'sensor_msgs/msg/JointState', gz: 'gz.msgs.Model', sens: 'GZ_TO_ROS' });
    }
    if (base) {
      ajouter({ sujet: base.commande, ros: 'geometry_msgs/msg/Twist', gz: 'gz.msgs.Twist', sens: 'ROS_TO_GZ' });
      if (base.odometrie) ajouter({ sujet: base.odometrie, ros: 'nav_msgs/msg/Odometry', gz: 'gz.msgs.Odometry', sens: 'GZ_TO_ROS' });
    }
  }
  return ['# Produit par Humalis : le pont ros_gz entre Gazebo et ROS 2 (un sujet par ligne).',
    ...ponts.flatMap((p) => [
      `- ros_topic_name: ${yamlTexte(p.sujet)}`,
      `  gz_topic_name: ${yamlTexte(p.gzSujet ?? p.sujet)}`,
      `  ros_type_name: ${yamlTexte(p.ros)}`,
      `  gz_type_name: ${yamlTexte(p.gz)}`,
      `  direction: ${p.sens}`,
    ]), ''].join('\n');
}

/** Le lancement ROS 2 : Gazebo sans fenêtre (rendu des capteurs par EGL), le pont, robot_state_publisher par robot. */
export function lancementPy(monde: string, robots: string[]): string {
  return [
    '# Produit par Humalis : Gazebo Harmonic, le pont ros_gz et la description de chaque robot.',
    'import os',
    'from launch import LaunchDescription',
    'from launch.actions import ExecuteProcess',
    'from launch_ros.actions import Node',
    '',
    "ICI = os.path.dirname(os.path.abspath(__file__))",
    '',
    '',
    'def generate_launch_description():',
    "    environnement = {'GZ_SIM_RESOURCE_PATH': os.path.join(ICI, 'modeles')}",
    "    # Sans fenêtre (-s), en temps réel (-r) ; les capteurs sont rendus sans écran (EGL).",
    "    gazebo = ExecuteProcess(cmd=['gz', 'sim', '-s', '-r', '-v', '2', '--headless-rendering', os.path.join(ICI, " + JSON.stringify(monde) + ")],",
    "                            additional_env=environnement, output='screen')",
    "    pont = Node(package='ros_gz_bridge', executable='parameter_bridge', output='screen',",
    "                parameters=[{'config_file': os.path.join(ICI, 'pont.yaml')}])",
    '    descriptions = []',
    `    for robot in ${JSON.stringify(robots)}:`,
    "        with open(os.path.join(ICI, 'robots', robot + '.urdf')) as f:",
    "            descriptions.append(Node(package='robot_state_publisher', executable='robot_state_publisher', namespace=robot,",
    "                                     parameters=[{'robot_description': f.read()}], output='screen'))",
    '    return LaunchDescription([gazebo, pont, *descriptions])',
    '',
  ].join('\n');
}

/** Le Dockerfile de Gazebo : ROS 2 Jazzy, ros_gz (Gazebo Harmonic) et le rendu sans écran. */
export function dockerfileGazebo(): string {
  return [
    '# Produit par Humalis : Gazebo Harmonic et le pont ros_gz, dans ROS 2 Jazzy.',
    `FROM ${IMAGE_ROS}`,
    'RUN apt-get update && apt-get install -y --no-install-recommends ros-jazzy-ros-gz ros-jazzy-robot-state-publisher libegl1 libegl-mesa0 libgl1-mesa-dri && rm -rf /var/lib/apt/lists/*',
    'WORKDIR /simulation',
    'COPY . /simulation/',
    'CMD ["bash", "-c", ". /opt/ros/jazzy/setup.sh && exec ros2 launch /simulation/simulation.launch.py"]',
    '',
  ].join('\n');
}

/**
 * compose.yaml : Gazebo et un service par fichier de nœuds, sur le réseau privé du projet (ROS 2 s'y trouve par DDS).
 * Aucun port n'est ouvert sur la machine, ni son réseau ni sa mémoire partagée prêtés aux conteneurs.
 */
export function composeYaml(nom: string, noeuds: string[]): string {
  const service = (x: string) => nomSdf(x).toLowerCase().replace(/_/g, '-').replace(/^-+|-+$/g, '') || 'noeud';
  return [
    `# Produit par Humalis : le monde dans Gazebo et les nœuds ROS 2 (docker compose up).`,
    '# Gazebo et les nœuds se parlent sur le réseau privé du projet ; aucun port n\'est ouvert sur la machine.',
    `name: ${service(nom)}`,
    'services:',
    '  gazebo:',
    '    build: .',
    ...noeuds.flatMap((x) => [
      `  ${service(x)}:`,
      `    build: noeuds/${nomDossierNoeud(x)}`,
      '    depends_on: [gazebo]',
    ]),
    '',
  ].join('\n');
}

/** Le dossier produit, ou les refus. */
export interface ProjetGazebo {
  fichiers: Map<string, string>;
  erreurs: string[];
  /** Ce que la commande dit en plus : un nœud de carte remplacé par la base de Gazebo. */
  notes: string[];
  noeuds: string[];
  /** Les modèles 3d à copier dans le dossier produit : leur chemin sur cette machine, et leur place dans le dossier. */
  copies: { source: string; cible: string }[];
}

/**
 * Réunit le monde (son fichier, ou aucun : un sol de 10 m et les robots côte à côte), les robots et les fichiers de
 * nœuds, et écrit le dossier pour Gazebo.
 */
export function genererGazebo(monde: FichierGazebo | undefined, programmes: FichierGazebo[]): ProjetGazebo {
  const erreurs: string[] = [];
  const notes: string[] = [];
  const fichiers = new Map<string, string>();
  const robots = new Map<string, { robot: Robot; fichier: FichierGazebo }>();
  for (const p of [...programmes, ...(monde ? [monde] : [])]) {
    for (const robot of p.application.robots ?? []) {
      const deja = robots.get(robot.nom);
      if (deja && deja.fichier !== p) erreurs.push(`${ou(p.chemin, robot.ligne)} : le robot « ${robot.nom} » est déjà décrit dans ${ou(deja.fichier.chemin, deja.robot.ligne)}.`);
      else if (!deja) robots.set(robot.nom, { robot, fichier: p });
    }
  }
  let leMonde: Monde;
  if (monde) {
    const m = monde.application.mondes?.[0];
    if (!m) return { fichiers, erreurs: [`${nomFichier(monde.chemin)}.humalis ne décrit aucun monde : il lui faut un bloc « monde "salle" : » (un sol, des formes, les robots posés).`], notes, noeuds: [], copies: [] };
    if (m.depuis) erreurs.push(`${ou(monde.chemin, m.ligne)} : le monde « ${m.nom} » vient de « ${m.depuis} » : la cible gazebo écrit les mondes décrits en Humalis ; un monde importé se joue avec « humalis lancer ».`);
    leMonde = m;
    for (const p of m.robots) if (!robots.has(p.nom)) erreurs.push(`${ou(monde.chemin, p.ligne)} : le monde « ${m.nom} » pose le robot « ${p.nom} », qui n'est décrit ni dans le fichier du monde ni dans les fichiers donnés. Robots : ${[...robots.keys()].join(', ') || 'aucun'}.`);
  } else {
    // Sans monde : un sol, et chaque robot posé à l'origine, à un mètre l'un de l'autre.
    leMonde = { type: 'Monde', nom: 'sol', formes: [{ genre: 'sol', place: { x: 0, y: 0, z: 0 }, taille: { x: 10, y: 10, z: 0 }, ligne: 0 } as FormeMonde], robots: [...robots.values()].map(({ robot }, i) => ({ nom: robot.nom, place: { x: 0, y: i, z: 0 }, regard: { x: 1, y: 0, z: 0 }, ligne: robot.ligne })), ligne: 0 };
  }
  const poses = leMonde.robots.map((p) => robots.get(p.nom)).filter((x): x is { robot: Robot; fichier: FichierGazebo } => x !== undefined);
  if (poses.length === 0 && !erreurs.length) erreurs.push('aucun robot à poser dans Gazebo : donnez le fichier qui décrit un robot (« robot "base" : »).');
  // Chaque robot : sa base différentielle (par un sujet, ou à la place du nœud de sa carte) et ce que Gazebo ne joue pas.
  const avecBase: { robot: Robot; base?: BaseGazebo }[] = [];
  for (const { robot, fichier } of poses) {
    const ici = (ligne: number) => ou(fichier.chemin, ligne);
    if (robot.depuis) { erreurs.push(`${ici(robot.ligne)} : le robot « ${robot.nom} » vient de « ${robot.depuis} » : la cible gazebo écrit les robots décrits en Humalis ; un robot importé se joue avec « humalis lancer ».`); continue; }
    for (const c of robot.capteurs) if (c.genre === 'distance') erreurs.push(`${ici(c.ligne)} : le capteur de distance « ${c.nom} » n'a pas d'équivalent dans Gazebo (Range) : utilisez un laser, ou jouez le robot avec « humalis lancer ».`);
    let base: BaseGazebo | undefined;
    const parSujet = robot.moteurs.find((m) => m.sujet);
    const parBroches = robot.moteurs.some((m) => m.modulation);
    const micro = fichier.application.micrologiciel;
    if (parSujet) base = { commande: parSujet.sujet! };
    else if (parBroches) {
      // Les moteurs de la carte : la base de Gazebo prend les consignes du nœud de la carte, et publie son odométrie.
      if (!roues(robot)) {
        erreurs.push(`${ici(robot.ligne)} : les moteurs du robot « ${robot.nom} » se commandent par les broches de sa carte, qui ne va pas dans Gazebo ; Gazebo la remplace par une base différentielle, qui demande deux moteurs sur deux roues (deux cylindres de même rayon, sur le même axe, l'une à gauche, l'autre à droite).`);
        continue;
      }
      const ros = micro?.ros;
      const commande = ros?.recevoirs.find((r) => r.message === 'Twist')?.sujet ?? '/cmd_vel';
      const odometrie = ros?.publications.find((p) => p.message === 'Odometry')?.sujet;
      base = { commande, ...(odometrie ? { odometrie } : {}) };
      notes.push(`${nomFichier(fichier.chemin)}.humalis tourne sur sa carte (${micro?.carte ?? 'carte'}), qui ne va pas dans Gazebo : la base « ${robot.nom} » y est jouée par une base différentielle, qui suit les consignes de « ${commande} »${odometrie ? ` et publie son odométrie sur « ${odometrie} »` : ''}.`);
    }
    avecBase.push({ robot, ...(base ? { base } : {}) });
    fichiers.set(`modeles/${nomSdf(robot.nom)}/model.sdf`, robotEnSdf(robot, base));
    fichiers.set(`modeles/${nomSdf(robot.nom)}/model.config`, [
      '<?xml version="1.0"?>',
      '<model>',
      `  <name>${echapper(nomSdf(robot.nom))}</name>`,
      '  <version>1.0</version>',
      '  <sdf version="1.10">model.sdf</sdf>',
      '  <description>Produit par Humalis.</description>',
      '</model>',
      '',
    ].join('\n'));
    fichiers.set(`robots/${nomSdf(robot.nom)}.urdf`, robotEnUrdf(robot));
  }
  // Les nœuds : les fichiers de nœuds sans carte vont dans Gazebo (leur paquet ROS 2) ; ceux d'une carte n'y vont pas.
  const noeuds: string[] = [];
  const prisNoeuds = new Set<string>();
  for (const p of programmes) {
    const micro = p.application.micrologiciel;
    if (!micro?.ros || micro.carte !== 'ros2') continue;
    const base = nomDossierNoeud(nomFichier(p.chemin));
    let nom = base;
    for (let k = 2; prisNoeuds.has(nom); k++) nom = `${base}_${k}`;
    prisNoeuds.add(nom);
    for (const [chemin, contenu] of genererMicrologiciel(p.application, { nom, source: `${nom}.humalis`, simulee: false })) fichiers.set(`noeuds/${nom}/${chemin}`, contenu);
    noeuds.push(nom);
  }
  // Les modèles 3d : relatifs au fichier qui les nomme, sans lien qui en sorte, 64 Mo au plus ; copiés à côté du modèle.
  const copies: ProjetGazebo['copies'] = [];
  const copier = (fichierHumalis: string, fichier: string, modele: string, ligne: number) => {
    const source = modeleSur(dirname(resolve(fichierHumalis)), fichier);
    if (!source) erreurs.push(`${ou(fichierHumalis, ligne)} : le modèle « ${fichier} » est introuvable à côté de ${nomFichier(fichierHumalis)}.humalis (ou il sort de son dossier, ou il dépasse 64 Mo).`);
    else copies.push({ source, cible: `modeles/${modele}/meshes/${fichier.replace(/\\/g, '/')}` });
  };
  for (const { robot, fichier } of poses) for (const p of robot.pieces) if (p.forme.genre === 'modele') copier(fichier.chemin, p.forme.fichier, nomSdf(robot.nom), p.ligne);
  if (monde) for (const f of leMonde.formes) if (f.genre === 'modele') copier(monde.chemin, f.fichier!, MODELES_DU_MONDE, f.ligne);
  if (erreurs.length) return { fichiers: new Map(), erreurs, notes, noeuds, copies: [] };
  const nomMonde = nomSdf(leMonde.nom);
  fichiers.set('monde.sdf', mondeEnSdf(leMonde, new Map(poses.map(({ robot }) => [robot.nom, robot]))));
  fichiers.set('pont.yaml', pontEnYaml(avecBase));
  fichiers.set('simulation.launch.py', lancementPy('monde.sdf', avecBase.map(({ robot }) => nomSdf(robot.nom))));
  fichiers.set('Dockerfile', dockerfileGazebo());
  fichiers.set('.dockerignore', 'noeuds\n');
  fichiers.set('compose.yaml', composeYaml(nomMonde, noeuds));
  return { fichiers, erreurs, notes, noeuds, copies };
}
