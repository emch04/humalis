/** Description des champs visibles dans Humalis et de leur représentation ROS. */
export interface ChampMessageRos {
  nom: string;
  ros: string;
  type: string;
  unite?: string;
  liste?: number;
  fixe?: true;
  conversion?: 'cap' | 'roulis' | 'tangage' | 'pourcentage';
  ligne?: number;
}

export interface MessageRos {
  nom: string;
  ros: string;
  champs: ChampMessageRos[];
  ligne?: number;
  personnel?: true;
  externe?: true;
  historique?: true;
}

const champ = (nom: string, type = 'float64', unite?: string, ros = nom, liste?: number, fixe?: true): ChampMessageRos =>
  ({ nom, ros, type, unite, liste, fixe });
const point = (unite?: string) => ['x', 'y', 'z'].map((axe) => champ(axe, 'float64', unite));
const entete = [
  champ('repere', 'string', undefined, 'header.frame_id'),
  champ('secondes', 'int32', 'seconde', 'header.stamp.sec'),
  champ('nanosecondes', 'uint32', undefined, 'header.stamp.nanosec'),
];
const dimensions = [champ('hauteur', 'uint32', undefined, 'height'), champ('largeur', 'uint32', undefined, 'width')];
const twist = [...point('metre par seconde').map((c) => ({ ...c, nom: `lineaire.${c.nom}`, ros: `linear.${c.ros}` })),
  ...point('radian par seconde').map((c) => ({ ...c, nom: `angulaire.${c.nom}`, ros: `angular.${c.ros}` }))];
const historiques = [
  { nom: 'Twist', ros: 'geometry_msgs/msg/Twist', champs: twist },
  { nom: 'Odometry', ros: 'nav_msgs/msg/Odometry', champs: [
    ...point('metre').map((c) => ({ ...c, nom: `position.${c.nom}`, ros: `pose.pose.position.${c.ros}` })),
    { ...champ('cap', 'float64', 'radian', 'pose.pose.orientation'), conversion: 'cap' },
    ...twist.map((c) => ({ ...c, nom: `vitesse.${c.nom}`, ros: `twist.twist.${c.ros}` })),
  ] },
  { nom: 'Imu', ros: 'sensor_msgs/msg/Imu', champs: [
    ...point('metre par seconde par seconde').map((c) => ({ ...c, nom: `acceleration.${c.nom}`, ros: `linear_acceleration.${c.ros}` })),
    ...point('radian par seconde').map((c) => ({ ...c, nom: `rotation.${c.nom}`, ros: `angular_velocity.${c.ros}` })),
    ...(['roulis', 'tangage', 'cap'] as const).map((nom) => ({ ...champ(nom, 'float64', 'radian', 'orientation'), conversion: nom })),
  ] },
  { nom: 'BatteryState', ros: 'sensor_msgs/msg/BatteryState', champs: [
    champ('tension', 'float32', 'volt', 'voltage'), champ('courant', 'float32', 'ampere', 'current'),
    { ...champ('charge', 'float32', 'pourcent', 'percentage'), conversion: 'pourcentage' },
  ] },
  { nom: 'LaserScan', ros: 'sensor_msgs/msg/LaserScan', champs: [
    champ('angle_min', 'float32', 'radian'), champ('angle_max', 'float32', 'radian'), champ('pas', 'float32', 'radian', 'angle_increment'),
    champ('distances', 'float32', 'metre', 'ranges', 720),
  ] },
] satisfies MessageRos[];

const standard = (paquet: string, nom: string, champs: ChampMessageRos[]): MessageRos => ({ nom, ros: `${paquet}/msg/${nom}`, champs });
const geometrie = (nom: string, champs: ChampMessageRos[]) => standard('geometry_msgs', nom, champs);
const capteur = (nom: string, champs: ChampMessageRos[]) => standard('sensor_msgs', nom, champs);

export const MESSAGES_ROS: Readonly<Record<string, MessageRos>> = Object.fromEntries([
  ...historiques.map((m): MessageRos => ({ ...m, historique: true })),
  geometrie('Point', point('metre')),
  geometrie('Vector3', point()),
  geometrie('Quaternion', [...point(), champ('w')]),
  geometrie('Pose', [champ('position', 'Point'), champ('orientation', 'Quaternion')]),
  geometrie('PoseStamped', [...entete, champ('pose', 'Pose')]),
  capteur('Image', [...entete, ...dimensions, champ('codage', 'string', undefined, 'encoding'),
    champ('poids_fort', 'uint8', undefined, 'is_bigendian'), champ('pas', 'uint32', 'octet', 'step'),
    champ('donnees', 'uint8', undefined, 'data', 65536)]),
  capteur('CameraInfo', [...entete, ...dimensions, champ('modele_distorsion', 'string', undefined, 'distortion_model'),
    champ('distorsion', 'float64', undefined, 'd', 32), champ('intrinseque', 'float64', undefined, 'k', 9, true),
    champ('rectification', 'float64', undefined, 'r', 9, true), champ('projection', 'float64', undefined, 'p', 12, true),
    champ('groupement_x', 'uint32', undefined, 'binning_x'), champ('groupement_y', 'uint32', undefined, 'binning_y'),
    champ('zone.x', 'uint32', undefined, 'roi.x_offset'), champ('zone.y', 'uint32', undefined, 'roi.y_offset'),
    champ('zone.largeur', 'uint32', undefined, 'roi.width'), champ('zone.hauteur', 'uint32', undefined, 'roi.height'),
    champ('zone.rectifier', 'bool', undefined, 'roi.do_rectify')]),
  capteur('PointCloud2', [...entete, ...dimensions, champ('poids_fort', 'bool', undefined, 'is_bigendian'),
    champ('pas_point', 'uint32', 'octet', 'point_step'), champ('pas_ligne', 'uint32', 'octet', 'row_step'),
    champ('donnees', 'uint8', undefined, 'data', 65536), champ('dense', 'bool', undefined, 'is_dense')]),
  capteur('JointState', [...entete, champ('noms', 'string', undefined, 'name', 32), champ('positions', 'float64', 'radian', 'position', 128),
    champ('vitesses', 'float64', 'radian par seconde', 'velocity', 128), champ('efforts', 'float64', undefined, 'effort', 128)]),
  capteur('Range', [...entete, champ('rayonnement', 'uint8', undefined, 'radiation_type'),
    champ('champ_de_vue', 'float32', 'radian', 'field_of_view'), champ('minimum', 'float32', 'metre', 'min_range'),
    champ('maximum', 'float32', 'metre', 'max_range'), champ('distance', 'float32', 'metre', 'range')]),
  capteur('Temperature', [...entete, champ('temperature', 'float64', 'degre celsius'), champ('variance')]),
].map((m) => [m.nom, m]));

export interface FeuilleRos extends ChampMessageRos {
  chemin: string;
  twist?: true;
}

export const TYPES_CHAMP_ROS = new Set(['float64', 'float32', 'bool', 'string', 'int32', 'uint32', 'uint8']);

/** Déplie les deux chemins, côté Humalis et côté ROS, jusqu'aux valeurs contenues dans le message. */
export function feuillesDe(message: string, types: Readonly<Record<string, MessageRos>> = MESSAGES_ROS): FeuilleRos[] {
  const joindre = (avant: string, apres: string) => avant ? `${avant}.${apres}` : apres;
  const parcourir = (champs: ChampMessageRos[], avant: string, cheminRos: string, dansTwist: boolean): FeuilleRos[] =>
    champs.flatMap((c) => {
      const chemin = joindre(avant, c.nom);
      const ros = joindre(cheminRos, c.ros);
      const twist = dansTwist || c.type === 'Twist';
      return TYPES_CHAMP_ROS.has(c.type) ? [{ ...c, chemin, ros, ...(twist ? { twist: true as const } : {}) }] : parcourir(types[c.type]!.champs, chemin, ros, twist);
    });
  return parcourir(types[message]!.champs, '', '', message === 'Twist');
}
