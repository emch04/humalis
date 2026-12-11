/**
 * L'analyse des robots et des mondes (Zone 5, S1) : chaque pièce a sa masse (décision 5 : pas de densité par
 * défaut), les moteurs, les codeurs et les capteurs nomment des pièces du robot, les liens vers le programme
 * nomment des broches des branchements dans le bon mode, et un capteur publie sur un sujet le type de message que
 * les nœuds y reçoivent. Les mêmes vérifications servent au lanceur (`humalis lancer … --monde …`) quand le robot,
 * le monde et les programmes sont dans des fichiers différents.
 */
import type { Expression, ModeBroche, Programme } from '../parser/ast.js';
import type { CapteurRobot, Monde, PieceRobot, Robot } from '../parser/ast-robots.js';
import { proposerNom } from './suggestions.js';

/** Ce que le programme d'un robot offre à ses liens : les broches de ses branchements et les sujets que ses nœuds reçoivent. */
export interface LiensDuProgramme {
  broches: ReadonlyMap<string, ModeBroche>;
  recus: ReadonlyMap<string, { message: string; noeud: string }>;
}

const texteEcrit = (e: Expression | undefined): string => (e?.type === 'Chaine' ? e.parties.map((p) => ('valeur' in p ? p.valeur : '')).join('') : '');

/** Les liens offerts par un programme : ses branchements et ce que reçoivent ses nœuds. */
export function liensDuProgramme(programme: Pick<Programme, 'micrologiciel'>): LiensDuProgramme {
  const m = programme.micrologiciel;
  const broches = new Map<string, ModeBroche>((m?.branchements ?? []).map((b) => [b.nom, b.mode]));
  const recus = new Map<string, { message: string; noeud: string }>();
  for (const e of m?.evenements ?? []) if (e.genre === 'message') recus.set(texteEcrit(e.sujet), { message: e.message, noeud: e.noeud });
  return { broches, recus };
}

/** Le message ROS que publie chaque capteur. */
export const MESSAGE_DU_CAPTEUR: Readonly<Record<Exclude<CapteurRobot['genre'], 'contact'>, string>> = {
  laser: 'LaserScan', camera: 'Image', centrale: 'Imu', distance: 'Range', articulations: 'JointState',
};

const MODES: Readonly<Record<ModeBroche, string>> = { sortie: 'en sortie', entree: 'en entree', modulation: 'en modulation', analogique: 'en analogique' };
const EXEMPLES_BROCHES: Readonly<Record<ModeBroche, string>> = {
  modulation: 'moteur_gauche sur la broche 4 en modulation a 20 kilohertz, entre 0 et 100 %',
  sortie: 'sens_gauche sur la broche 6 en sortie',
  entree: 'codeur_gauche sur la broche 15 en entree, tiree vers le haut',
  analogique: 'batterie_pont sur la broche 1 en analogique',
};

export type Signaler = (message: string, ligne: number) => void;

/**
 * Vérifie un robot : masses, pièces nommées, un moteur par pièce, puis ses liens vers les broches et les sujets du
 * programme (`liens` absent : le programme n'est pas connu ici, le lanceur vérifiera).
 */
export function verifierRobot(robot: Robot, liens: LiensDuProgramme | undefined, erreur: Signaler): void {
  const pieces = new Map(robot.pieces.map((p) => [p.nom, p]));
  const corps = robot.pieces[0]?.nom;
  // Un robot importé (URDF, MJCF) : ses pièces sont dans son fichier, lues par le lanceur.
  const connue = (piece: string, ligne: number, qui: string): boolean => {
    if (robot.depuis || pieces.has(piece)) return true;
    erreur(`${qui} nomme « ${piece} », qui n'est pas une pièce du robot « ${robot.nom} ». Pièces : ${[...pieces.keys()].join(', ')}.${proposerNom(piece, pieces.keys())}`, ligne);
    return false;
  };
  for (const piece of robot.pieces) {
    if (piece.masse === undefined) {
      erreur(`la pièce « ${piece.nom} » du robot « ${robot.nom} » n'a pas de masse : le simulateur en a besoin pour la faire bouger. Écrivez-la après sa forme (« …, 60 grammes, a 0, 9, -2 centimetres »).`, piece.ligne);
    }
  }
  const tournees = new Map<string, { nom: string; ligne: number }>();
  for (const moteur of robot.moteurs) {
    if (!connue(moteur.piece, moteur.ligne, `le moteur « ${moteur.nom} »`)) continue;
    if (moteur.piece === corps) {
      erreur(`le moteur « ${moteur.nom} » fait tourner « ${corps} », le corps du robot (sa première pièce) : un moteur fait tourner une autre pièce, une roue ou un bras.`, moteur.ligne);
      continue;
    }
    const deja = tournees.get(moteur.piece);
    if (deja) erreur(`« ${moteur.piece} » est déjà tournée par « ${deja.nom} » (ligne ${deja.ligne}) : une pièce, un moteur.`, moteur.ligne);
    else tournees.set(moteur.piece, { nom: moteur.nom, ligne: moteur.ligne });
  }
  verifierBaseParSujet(robot, erreur);
  for (const codeur of robot.codeurs) {
    if (!connue(codeur.piece, codeur.ligne, `le codeur « ${codeur.nom} »`)) continue;
    if (codeur.piece === corps) erreur(`le codeur « ${codeur.nom} » compte les tours de « ${corps} », le corps du robot (sa première pièce) : un codeur compte les tours d'une pièce qui tourne, une roue ou un bras.`, codeur.ligne);
  }
  for (const capteur of robot.capteurs) if ('piece' in capteur) connue(capteur.piece, capteur.ligne, `le capteur « ${capteur.nom} »`);
  if (liens) verifierLiens(robot, liens, erreur);
}

/**
 * « commande par "/cmd_vel" » : une base différentielle. Deux moteurs, commandés par le même sujet, font tourner deux
 * roues de même rayon (des cylindres), l'une à gauche (y > 0), l'autre à droite (y < 0), sur le même axe.
 */
export function verifierBaseParSujet(robot: Robot, erreur: Signaler): void {
  const roues = robot.moteurs.filter((m) => m.sujet);
  if (roues.length === 0) return;
  const exemple = 'moteur gauche : fait tourner roue gauche, 0,3 newtons metres au plus, commande par "/cmd_vel"';
  const sujets = [...new Set(roues.map((m) => m.sujet))];
  if (roues.length !== 2 || sujets.length !== 1) {
    erreur(`une base commandée par un sujet a deux moteurs, un par roue, commandés par le même sujet (${exemple}) : ici, ${roues.length} moteur${roues.length > 1 ? 's' : ''} sur ${sujets.map((s) => `« ${s} »`).join(', ')}.`, roues[roues.length > 2 ? 2 : 0]!.ligne);
    return;
  }
  if (robot.depuis) return;
  const pieces = roues.map((m) => robot.pieces.find((p) => p.nom === m.piece));
  if (pieces.some((p) => !p)) return;
  const [a, b] = pieces as [PieceRobot, PieceRobot];
  const fa = a.forme, fb = b.forme;
  const memeAxe = Math.abs(a.place.x - b.place.x) < 1e-6 && Math.abs(a.place.z - b.place.z) < 1e-6;
  if (fa.genre !== 'cylindre' || fb.genre !== 'cylindre' || Math.abs(fa.rayon - fb.rayon) > 1e-9 || !memeAxe || Math.sign(a.place.y) * Math.sign(b.place.y) !== -1) {
    erreur(`les roues d'une base commandée par « ${sujets[0]} » sont deux cylindres de même rayon, sur le même axe (même x, même z), l'une à gauche (y plus grand que 0), l'autre à droite (y plus petit que 0) : « ${a.nom} » et « ${b.nom} » ne le sont pas.`, roues[1]!.ligne);
  }
}

/** Les liens d'un robot vers les broches des branchements et vers les sujets des nœuds. */
export function verifierLiens(robot: Robot, liens: LiensDuProgramme, erreur: Signaler): void {
  const broche = (nom: string, mode: ModeBroche, role: string, ligne: number) => {
    const lu = liens.broches.get(nom);
    if (lu === undefined) {
      const connues = [...liens.broches.keys()];
      erreur(`« ${nom} » (${role}) manque dans les branchements. Broches : ${connues.join(', ') || 'aucune'}.${proposerNom(nom, connues)}`, ligne);
    } else if (lu !== mode) {
      erreur(`« ${nom} » est ${MODES[lu]} : ${role} demande une broche ${MODES[mode]} (${EXEMPLES_BROCHES[mode]}).`, ligne);
    }
  };
  for (const moteur of robot.moteurs) {
    if (moteur.modulation) broche(moteur.modulation, 'modulation', `la force du moteur « ${moteur.nom} »`, moteur.ligne);
    if (moteur.sens) broche(moteur.sens, 'sortie', `le sens du moteur « ${moteur.nom} »`, moteur.ligne);
  }
  for (const codeur of robot.codeurs) broche(codeur.entree, 'entree', `les impulsions du codeur « ${codeur.nom} »`, codeur.ligne);
  for (const capteur of robot.capteurs) {
    if (capteur.genre === 'contact') {
      broche(capteur.entree, 'entree', `le contact « ${capteur.nom} »`, capteur.ligne);
      continue;
    }
    const recu = liens.recus.get(capteur.sujet);
    const message = MESSAGE_DU_CAPTEUR[capteur.genre];
    if (recu && recu.message !== message) {
      erreur(`le capteur « ${capteur.nom} » publie des ${message} sur « ${capteur.sujet} », mais le nœud « ${recu.noeud} » y reçoit des ${recu.message}.`, capteur.ligne);
    }
  }
}

/** Un monde se tient : un sol (sinon le robot tomberait sans fin), sauf s'il vient d'un fichier. */
export function verifierMonde(monde: Monde, erreur: Signaler): void {
  if (!monde.depuis && !monde.formes.some((f) => f.genre === 'sol')) {
    erreur(`le monde « ${monde.nom} » n'a pas de sol : ses robots tomberaient sans fin. Ajoutez en dessous : sol de 6 par 6 metres.`, monde.ligne);
  }
}

/** Les robots et les mondes d'un programme, avec les liens de son micrologiciel quand il en a un. */
export function analyserRobots(programme: Programme, erreur: Signaler): void {
  const liens = programme.micrologiciel && programme.micrologiciel.branchements.length + (programme.micrologiciel.ros?.noeuds.length ?? 0) > 0 ? liensDuProgramme(programme) : undefined;
  for (const robot of programme.robots ?? []) verifierRobot(robot, liens, erreur);
  for (const monde of programme.mondes ?? []) verifierMonde(monde, erreur);
}
