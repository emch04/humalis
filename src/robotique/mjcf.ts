/**
 * L'écriture MJCF (le format de modèle de MuJoCo) d'un monde et de ses robots (Zone 5, S1).
 *
 * - Les longueurs en mètres, les masses en kilogrammes, les angles en radians ; z vers le haut ; un robot regarde
 *   vers +x, sa gauche est +y.
 * - Le sol est une dalle de la taille écrite, son dessus à z = 0 : un robot qui roule au-delà tombe.
 * - Une forme du monde sans masse est fixe ; avec une masse, elle bouge (on la pousse).
 * - La première pièce d'un robot est son corps, libre dans le monde ; une pièce tournée par un moteur, ou comptée
 *   par un codeur, tourne autour de l'axe latéral du robot (une roue) ; une sphère qui n'est ni l'un ni l'autre
 *   roule librement (une roulette) ; les autres pièces sont fixées au corps.
 * - Un moteur est un moteur à courant continu : le couple écrit est celui de l'arrêt, il baisse avec la vitesse et
 *   s'annule à la vitesse à vide (VITESSE_A_VIDE) ; la commande va de -1 à 1 (la modulation, signée par le sens).
 * - Un robot est posé par son point le plus bas, à la place écrite (un millimètre au-dessus).
 */
import type { CapteurRobot, FaceContact, FormeMonde, Monde, PieceRobot, Robot, Vecteur3 } from '../parser/ast-robots.js';
import { ecrireCorps, tousLesCorps, type CorpsMjcf, type Importe, type MondeImporte } from './import.js';

/** Le pas de la simulation, en secondes (1 ms par défaut, plan § 5.3). */
export const PAS_SIMULATION = 0.001;
/** La vitesse à vide des moteurs, en radians par seconde (environ 300 tours par minute). */
export const VITESSE_A_VIDE = 10 * Math.PI;
/** Le frottement d'une roue (caoutchouc) et des autres pièces, quand le monde n'en donne pas. */
const FROTTEMENT_PIECE = 1;

const echapper = (texte: string): string => texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Un nombre pour MJCF : court, sans exposant inutile, le même d'une fois à l'autre. */
export function n(x: number): string {
  if (Object.is(x, -0) || Math.abs(x) < 1e-12) return '0';
  const t = Number(x.toPrecision(10)).toString();
  return t;
}
const v3 = (v: Vecteur3): string => `${n(v.x)} ${n(v.y)} ${n(v.z)}`;

/** Le nom MuJoCo d'une pièce : « base/roue_gauche ». */
export const nomMujoco = (robot: string, nom: string): string => `${robot}/${nom.replace(/\s+/g, '_')}`;

/** La couleur « #c62828 » en rgba MJCF. */
export function rgba(couleur: string | undefined, defaut: string): string {
  if (!couleur) return defaut;
  const h = couleur.length === 4 ? [...couleur.slice(1)].map((c) => c + c).join('') : couleur.slice(1);
  return [0, 2, 4].map((i) => n(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ') + ' 1';
}

/** Les pièces qui tournent (une articulation à charnière autour de l'axe latéral). */
export function piecesQuiTournent(robot: Robot): Set<string> {
  return new Set([...robot.moteurs.map((m) => m.piece), ...robot.codeurs.map((c) => c.piece)]);
}

/** Le point le plus bas d'une pièce, par rapport au centre du corps. */
export function basDeLaPiece(piece: PieceRobot, tourne: boolean): number {
  const f = piece.forme;
  if (f.genre === 'boite') return piece.place.z - f.hauteur / 2;
  if (f.genre === 'sphere') return piece.place.z - f.rayon;
  if (f.genre === 'cylindre') return piece.place.z - (tourne ? f.rayon : f.largeur / 2);
  return piece.place.z;
}

/** Ce que le lanceur doit savoir du modèle écrit : les noms MuJoCo de chaque partie reliée au programme. */
export interface PlanDuModele {
  robots: {
    nom: string;
    /** Le nom MuJoCo du corps du robot (sa première pièce). */
    corps: string;
    /** Une roue d'une base commandée par un sujet porte ce sujet, son rayon et son écart au milieu (y, en mètres). */
    moteurs: { nom: string; articulation: string; actionneur: string; coupleMax: number; modulation?: string; sens?: string; sujet?: string; rayon?: number; y?: number }[];
    codeurs: { nom: string; articulation: string; fentes: number; entree: string }[];
    contacts: { nom: string; geom: string; entree: string }[];
    capteurs: (Exclude<CapteurRobot, { genre: 'contact' }> & { site?: string; corpsMujoco?: string })[];
    articulations: string[];
  }[];
  /** Les formes nommées du monde (pour les contacts des essais), et le nom MuJoCo de leur corps ou de leur géométrie. */
  formes: { nom: string; geom: string; corps?: string }[];
  /** Le nom MuJoCo du sol (ses contacts avec les robots ne comptent pas). */
  sol: string;
}

function geomPiece(robot: Robot, piece: PieceRobot, tourne: boolean, roulette: boolean): string {
  const f = piece.forme;
  const nom = echapper(nomMujoco(robot.nom, piece.nom));
  const commun = `name="${nom}" mass="${n(piece.masse ?? 0)}" friction="${n(FROTTEMENT_PIECE)} 0.005 0.0001" rgba="${roulette ? '0.2 0.2 0.2 1' : tourne ? '0.12 0.12 0.12 1' : '0.85 0.55 0.15 1'}" group="1"`;
  if (f.genre === 'boite') return `<geom type="box" size="${n(f.longueur / 2)} ${n(f.largeur / 2)} ${n(f.hauteur / 2)}" ${commun}/>`;
  if (f.genre === 'sphere') return `<geom type="sphere" size="${n(f.rayon)}" ${commun}/>`;
  if (f.genre === 'cylindre') return `<geom type="cylinder" size="${n(f.rayon)} ${n(f.largeur / 2)}"${tourne ? ' zaxis="0 1 0"' : ''} ${commun}/>`;
  return `<geom type="mesh" mesh="${nom}" ${commun}/>`;
}

/** La géométrie sans masse qui couvre une face d'une pièce : elle signale le contact. */
function geomContact(robot: Robot, nom: string, piece: PieceRobot, face: FaceContact): string {
  const f = piece.forme;
  const [lx, ly, lz] = f.genre === 'boite' ? [f.longueur, f.largeur, f.hauteur] : f.genre === 'sphere' ? [2 * f.rayon, 2 * f.rayon, 2 * f.rayon] : f.genre === 'cylindre' ? [2 * f.rayon, f.largeur, 2 * f.rayon] : [0.02, 0.02, 0.02];
  const e = 0.002;
  const p = { ...piece.place };
  let taille: [number, number, number];
  if (face === 'avant' || face === 'arriere') { p.x += (face === 'avant' ? 1 : -1) * (lx / 2 + e); taille = [e, ly / 2, lz / 2]; }
  else if (face === 'gauche' || face === 'droite') { p.y += (face === 'gauche' ? 1 : -1) * (ly / 2 + e); taille = [lx / 2, e, lz / 2]; }
  else { p.z += (face === 'dessus' ? 1 : -1) * (lz / 2 + e); taille = [lx / 2, ly / 2, e]; }
  return `<geom name="${echapper(nomMujoco(robot.nom, nom))}" type="box" pos="${v3(p)}" size="${taille.map(n).join(' ')}" mass="0" rgba="0.9 0.2 0.2 0.6" group="1"/>`;
}

function formeDuMonde(forme: FormeMonde, i: number, plan: PlanDuModele): string {
  const nom = echapper(forme.nom ?? `${forme.genre}-${i + 1}`);
  const friction = forme.frottement !== undefined ? ` friction="${n(forme.frottement)} 0.005 0.0001" priority="1"` : '';
  const rebond = forme.rebond !== undefined && forme.rebond > 0 ? ` solref="${n(-20000 * (1 - forme.rebond) - 100)} ${n(-50 * (1 - forme.rebond))}"` : '';
  const couleur = ` rgba="${rgba(forme.couleur, forme.genre === 'sol' ? '0.75 0.75 0.72 1' : '0.55 0.6 0.68 1')}"`;
  let geom: string;
  if (forme.genre === 'sol') {
    plan.sol = forme.nom ?? `${forme.genre}-${i + 1}`;
    return `    <geom name="${nom}" type="box" pos="0 0 -0.05" size="${n(forme.taille!.x / 2)} ${n(forme.taille!.y / 2)} 0.05"${friction}${rebond}${couleur}/>`;
  }
  if (forme.genre === 'cube') geom = `type="box" size="${n(forme.taille!.x / 2)} ${n(forme.taille!.y / 2)} ${n(forme.taille!.z / 2)}"`;
  else if (forme.genre === 'sphere') geom = `type="sphere" size="${n(forme.rayon!)}"`;
  else geom = `type="mesh" mesh="${nom}"`;
  if (forme.nom) plan.formes.push({ nom: forme.nom, geom: forme.nom, ...(forme.masse !== undefined ? { corps: forme.nom } : {}) });
  if (forme.masse === undefined) return `    <geom name="${nom}" ${geom} pos="${v3(forme.place)}"${friction}${rebond}${couleur}/>`;
  return [
    `    <body name="${nom}" pos="${v3(forme.place)}">`,
    '      <freejoint/>',
    `      <geom name="${nom}" ${geom} mass="${n(forme.masse)}"${friction}${rebond}${couleur}/>`,
    '    </body>',
  ].join('\n');
}

/** Le quaternion d'un robot qui regarde vers `regard` (seule la direction horizontale compte). */
function quaternionDuRegard(regard: Vecteur3): string {
  const cap = Math.atan2(regard.y, regard.x);
  return `${n(Math.cos(cap / 2))} 0 0 ${n(Math.sin(cap / 2))}`;
}

/**
 * Le MJCF d'un monde, avec ses robots (déjà trouvés par leur nom). `fichiers` : les modèles 3d (OBJ, STL) nommés par
 * le monde et les robots, qui seront copiés à côté du MJCF.
 */
export function ecrireMjcf(monde: Monde, robots: ReadonlyMap<string, Robot>, importes: ImportsDuMonde = { robots: new Map() }): { xml: string; plan: PlanDuModele; fichiers: string[]; erreurs: string[] } {
  const erreurs: string[] = [];
  const plan: PlanDuModele = { robots: [], formes: [], sol: '' };
  const capteursMujoco: string[] = [];
  const fichiers: string[] = [];
  const maillages: string[] = [];
  const corps: string[] = [];
  const actionneurs: string[] = [];
  monde.formes.forEach((forme, i) => {
    if (forme.genre === 'modele') {
      fichiers.push(forme.fichier!);
      maillages.push(`    <mesh name="${echapper(forme.nom ?? `modele-${i + 1}`)}" file="${echapper(forme.fichier!)}"/>`);
    }
    corps.push(formeDuMonde(forme, i, plan));
  });
  // « monde "entrepot" depuis "entrepot.sdf" » : ses géométries et ses corps, avant les lignes écrites en Humalis.
  if (importes.monde) {
    const m = importes.monde;
    corps.unshift(...m.donnees.lignes);
    for (const x of m.donnees.maillages) {
      const chemin = joindreRelatif(m.dossier, x.fichier);
      fichiers.push(chemin);
      maillages.push(`    <mesh name="${echapper(x.nom)}" file="${echapper(chemin)}"${x.echelle ? ` scale="${echapper(x.echelle)}"` : ''}/>`);
    }
    plan.formes.push(...m.donnees.formes);
    if (!plan.sol && m.donnees.sol) plan.sol = m.donnees.sol;
  }
  for (const pose of monde.robots) {
    const robot = robots.get(pose.nom)!;
    const importe = importes.robots.get(pose.nom);
    if (robot.depuis && importe) {
      ecrireRobotImporte(robot, importe, pose, { corps, actionneurs, maillages, fichiers, capteursMujoco, plan, erreurs });
      continue;
    }
    const tournent = piecesQuiTournent(robot);
    const [premiere, ...autres] = robot.pieces;
    if (!premiere) continue;
    const bas = Math.min(...robot.pieces.map((p) => basDeLaPiece(p, tournent.has(p.nom))));
    const place = { x: pose.place.x, y: pose.place.y, z: pose.place.z - bas + 0.001 };
    const nomCorps = nomMujoco(robot.nom, premiere.nom);
    const entree: PlanDuModele['robots'][number] = { nom: robot.nom, corps: nomCorps, moteurs: [], codeurs: [], contacts: [], capteurs: [], articulations: [] };
    const lignes: string[] = [
      `    <body name="${echapper(nomCorps)}" pos="${v3(place)}" quat="${quaternionDuRegard(pose.regard)}">`,
      `      <freejoint name="${echapper(robot.nom)}"/>`,
      `      ${geomPiece(robot, premiere, false, false)}`,
    ];
    for (const piece of robot.pieces) if (piece.forme.genre === 'modele') {
      fichiers.push(piece.forme.fichier);
      maillages.push(`    <mesh name="${echapper(nomMujoco(robot.nom, piece.nom))}" file="${echapper(piece.forme.fichier)}"/>`);
    }
    // Les capteurs : un site à leur place, sur leur pièce.
    for (const capteur of robot.capteurs) {
      if (capteur.genre === 'contact') {
        const piece = robot.pieces.find((p) => p.nom === capteur.piece)!;
        const geom = nomMujoco(robot.nom, capteur.nom);
        // Une géométrie du corps, collée à la face de la pièce (une roue qui porte un contact le porte fixe).
        lignes.push(`      ${geomContact(robot, capteur.nom, { ...piece, place: piece === premiere ? { x: 0, y: 0, z: 0 } : piece.place }, capteur.face)}`);
        entree.contacts.push({ nom: capteur.nom, geom, entree: capteur.entree });
        continue;
      }
      if (capteur.genre === 'articulations') {
        entree.capteurs.push(capteur);
        continue;
      }
      const site = nomMujoco(robot.nom, capteur.nom);
      const piece = robot.pieces.find((p) => p.nom === capteur.piece)!;
      const sur = piece === premiere ? capteur.place : { x: piece.place.x + capteur.place.x, y: piece.place.y + capteur.place.y, z: piece.place.z + capteur.place.z };
      lignes.push(`      <site name="${echapper(site)}" pos="${v3(sur)}" size="0.005" rgba="0.1 0.6 0.9 1"/>`);
      if (capteur.genre === 'camera') {
        lignes.push(`      <camera name="${echapper(site)}" pos="${v3(sur)}" xyaxes="0 -1 0 0 0 1" fovy="${n(capteur.champ * 180 / Math.PI)}" resolution="${capteur.largeur} ${capteur.hauteur}"/>`);
      }
      if (capteur.genre === 'centrale') {
        capteursMujoco.push(`    <accelerometer name="${echapper(site)}/accelerometre" site="${echapper(site)}"/>`, `    <gyro name="${echapper(site)}/gyroscope" site="${echapper(site)}"/>`);
      }
      entree.capteurs.push({ ...capteur, site, corpsMujoco: nomCorps });
    }
    for (const piece of autres) {
      const tourne = tournent.has(piece.nom);
      const roulette = !tourne && piece.forme.genre === 'sphere';
      const nom = nomMujoco(robot.nom, piece.nom);
      if (!tourne && !roulette) {
        // Fixée au corps : une géométrie du corps, à sa place.
        lignes.push(`      ${geomPiece(robot, piece, false, false).replace('<geom ', `<geom pos="${v3(piece.place)}" `)}`);
        continue;
      }
      lignes.push(`      <body name="${echapper(nom)}" pos="${v3(piece.place)}">`);
      if (tourne) {
        const moteur = robot.moteurs.find((m) => m.piece === piece.nom);
        // Le moteur à courant continu : son frein électrique (la force contre-électromotrice) est un amortissement.
        const amortissement = moteur ? moteur.coupleMax / VITESSE_A_VIDE : 0.0002;
        lignes.push(`        <joint name="${echapper(nom)}" type="hinge" axis="0 1 0" damping="${n(amortissement)}" armature="0.00002"/>`);
        entree.articulations.push(nom);
      } else {
        lignes.push(`        <joint name="${echapper(nom)}" type="ball" damping="0.00002"/>`);
      }
      lignes.push(`        ${geomPiece(robot, piece, tourne, roulette)}`, '      </body>');
    }
    lignes.push('    </body>');
    corps.push(lignes.join('\n'));
    for (const moteur of robot.moteurs) {
      const articulation = nomMujoco(robot.nom, moteur.piece);
      const actionneur = nomMujoco(robot.nom, moteur.nom);
      actionneurs.push(`    <motor name="${echapper(actionneur)}" joint="${echapper(articulation)}" gear="${n(moteur.coupleMax)}" ctrlrange="-1 1"/>`);
      const roue = robot.pieces.find((p) => p.nom === moteur.piece);
      const base = moteur.sujet && roue?.forme.genre === 'cylindre' ? { sujet: moteur.sujet, rayon: roue.forme.rayon, y: roue.place.y } : {};
      entree.moteurs.push({ nom: moteur.nom, articulation, actionneur, coupleMax: moteur.coupleMax, ...(moteur.modulation ? { modulation: moteur.modulation } : {}), ...(moteur.sens ? { sens: moteur.sens } : {}), ...base });
    }
    for (const codeur of robot.codeurs) entree.codeurs.push({ nom: codeur.nom, articulation: nomMujoco(robot.nom, codeur.piece), fentes: codeur.fentes, entree: codeur.entree });
    plan.robots.push(entree);
  }
  const soleil = monde.soleil ?? { x: 1, y: -1, z: -2 };
  const xml = [
    `<mujoco model="${echapper(monde.nom)}">`,
    '  <!-- Produit par Humalis : le monde et ses robots, pour MuJoCo. -->',
    '  <compiler angle="radian" autolimits="true"/>',
    `  <option timestep="${n(PAS_SIMULATION)}" integrator="implicitfast" gravity="0 0 -9.81"/>`,
    '  <visual>',
    '    <headlight ambient="0.35 0.35 0.35" diffuse="0.5 0.5 0.5"/>',
    '    <global offwidth="1280" offheight="720"/>',
    '  </visual>',
    ...(maillages.length ? ['  <asset>', ...maillages, '  </asset>'] : []),
    '  <worldbody>',
    `    <light name="soleil" directional="true" dir="${v3(soleil)}" pos="0 0 5" diffuse="0.8 0.8 0.8"/>`,
    ...corps,
    '  </worldbody>',
    ...(actionneurs.length ? ['  <actuator>', ...actionneurs, '  </actuator>'] : []),
    ...(capteursMujoco.length ? ['  <sensor>', ...capteursMujoco, '  </sensor>'] : []),
    '</mujoco>',
    '',
  ].join('\n');
  return { xml, plan, fichiers: [...new Set(fichiers)], erreurs };
}

/** Les fichiers importés d'un monde : ses robots (par nom) et le monde lui-même, avec le dossier relatif de chacun. */
export interface ImportsDuMonde {
  robots: ReadonlyMap<string, Importe & { dossier: string; fichier: string }>;
  monde?: { donnees: MondeImporte; dossier: string };
}

/** « dossier/fichier », sans « ./ » ni dossier vide. */
function joindreRelatif(dossier: string, fichier: string): string {
  return [...dossier.split('/'), ...fichier.split('/')].filter((x) => x && x !== '.').join('/');
}

interface Sorties {
  corps: string[];
  actionneurs: string[];
  maillages: string[];
  fichiers: string[];
  capteursMujoco: string[];
  plan: PlanDuModele;
  erreurs: string[];
}

/** Un robot importé (URDF, MJCF) : son arbre, posé ; ses moteurs, codeurs et capteurs nomment ses articulations et ses liens. */
function ecrireRobotImporte(robot: Robot, importe: Importe & { dossier: string; fichier: string }, pose: { place: Vecteur3; regard: Vecteur3; ligne: number }, s: Sorties): void {
  const racine = importe.racine;
  const corpsListe = tousLesCorps(racine);
  // Le point le plus bas : les places des corps s'ajoutent (sans leurs rotations), plus le bas de leurs géométries.
  let bas = Infinity;
  const parcourir = (c: CorpsMjcf, z: number) => {
    const zc = z + (c === racine ? 0 : c.pos[2]);
    if (c.bas !== undefined) bas = Math.min(bas, zc + c.bas);
    for (const e of c.enfants) parcourir(e, zc);
  };
  parcourir(racine, 0);
  if (!Number.isFinite(bas)) bas = 0;
  racine.pos = [pose.place.x, pose.place.y, pose.place.z - bas + 0.001];
  const cap = Math.atan2(pose.regard.y, pose.regard.x);
  racine.quat = [Math.cos(cap / 2), 0, 0, Math.sin(cap / 2)];
  racine.articulation = { nom: robot.nom, genre: 'free', axe: [0, 0, 1] };
  const entree: PlanDuModele['robots'][number] = { nom: robot.nom, corps: racine.nom, moteurs: [], codeurs: [], contacts: [], capteurs: [], articulations: [] };
  const texte = corpsListe.flatMap((c) => c.geoms).join('\n');
  const articulationsMjcf = [...texte.matchAll(/<joint\b[^>]*\bname="([^"]+)"/g)].map((m) => m[1]!);
  const articulations = [...corpsListe.flatMap((c) => (c.articulation && c.articulation.genre !== 'free' && c !== racine ? [c.articulation.nom] : [])), ...articulationsMjcf];
  entree.articulations.push(...articulations);
  const ou = `${importe.fichier}`;
  /** « epaule » : une articulation de ce nom, ou la pièce (le lien, le corps) qu'une articulation fait tourner. */
  const articulationDe = (piece: string, qui: string, ligne: number): string | undefined => {
    const nom = nomMujoco(robot.nom, piece);
    if (articulations.includes(nom)) return nom;
    const c = corpsListe.find((x) => x.nom === nom);
    if (c?.articulation && c !== racine) return c.articulation.nom;
    s.erreurs.push(`ligne ${ligne} : ${qui} nomme « ${piece} », qui n'est ni une articulation ni une pièce articulée de ${ou}. Articulations : ${articulations.map((a) => a.split('/').slice(1).join('/')).join(', ') || 'aucune'}.`);
    return undefined;
  };
  const corpsDe = (piece: string, qui: string, ligne: number): CorpsMjcf | undefined => {
    const c = corpsListe.find((x) => x.nom === nomMujoco(robot.nom, piece));
    if (!c) s.erreurs.push(`ligne ${ligne} : ${qui} est posé sur « ${piece} », qui n'est pas une pièce de ${ou}. Pièces : ${corpsListe.map((x) => x.nom.split('/').slice(1).join('/')).join(', ')}.`);
    return c;
  };
  for (const moteur of robot.moteurs) {
    const articulation = articulationDe(moteur.piece, `le moteur « ${moteur.nom} »`, moteur.ligne);
    if (!articulation) continue;
    const actionneur = nomMujoco(robot.nom, moteur.nom);
    s.actionneurs.push(`    <motor name="${echapper(actionneur)}" joint="${echapper(articulation)}" gear="${n(moteur.coupleMax)}" ctrlrange="-1 1"/>`);
    entree.moteurs.push({ nom: moteur.nom, articulation, actionneur, coupleMax: moteur.coupleMax, ...(moteur.modulation ? { modulation: moteur.modulation } : {}), ...(moteur.sens ? { sens: moteur.sens } : {}) });
  }
  for (const codeur of robot.codeurs) {
    const articulation = articulationDe(codeur.piece, `le codeur « ${codeur.nom} »`, codeur.ligne);
    if (articulation) entree.codeurs.push({ nom: codeur.nom, articulation, fentes: codeur.fentes, entree: codeur.entree });
  }
  for (const capteur of robot.capteurs) {
    if (capteur.genre === 'articulations') { entree.capteurs.push(capteur); continue; }
    const c = corpsDe(capteur.piece, `le capteur « ${capteur.nom} »`, capteur.ligne);
    if (!c) continue;
    const nom = nomMujoco(robot.nom, capteur.nom);
    if (capteur.genre === 'contact') {
      const boite = c.boites[0];
      if (!boite) { s.erreurs.push(`ligne ${capteur.ligne} : le contact « ${capteur.nom} » est sur « ${capteur.piece} », qui n'a pas de boîte de collision dans ${ou} : un contact se pose sur la face d'une boîte.`); continue; }
      const piece: PieceRobot = { nom: capteur.piece, forme: { genre: 'boite', longueur: boite.taille[0], largeur: boite.taille[1], hauteur: boite.taille[2] }, place: { x: boite.pos[0], y: boite.pos[1], z: boite.pos[2] }, ligne: capteur.ligne };
      c.ajouts.push(geomContact(robot, capteur.nom, piece, capteur.face));
      entree.contacts.push({ nom: capteur.nom, geom: nom, entree: capteur.entree });
      continue;
    }
    c.ajouts.push(`<site name="${echapper(nom)}" pos="${v3(capteur.place)}" size="0.005" rgba="0.1 0.6 0.9 1"/>`);
    if (capteur.genre === 'camera') c.ajouts.push(`<camera name="${echapper(nom)}" pos="${v3(capteur.place)}" xyaxes="0 -1 0 0 0 1" fovy="${n(capteur.champ * 180 / Math.PI)}" resolution="${capteur.largeur} ${capteur.hauteur}"/>`);
    if (capteur.genre === 'centrale') s.capteursMujoco.push(`    <accelerometer name="${echapper(nom)}/accelerometre" site="${echapper(nom)}"/>`, `    <gyro name="${echapper(nom)}/gyroscope" site="${echapper(nom)}"/>`);
    entree.capteurs.push({ ...capteur, site: nom, corpsMujoco: racine.nom });
  }
  for (const m of importe.maillages) {
    const chemin = joindreRelatif(importe.dossier, m.fichier);
    s.fichiers.push(chemin);
    s.maillages.push(`    <mesh name="${echapper(m.nom)}" file="${echapper(chemin)}"${m.echelle ? ` scale="${echapper(m.echelle)}"` : ''}/>`);
  }
  s.corps.push(ecrireCorps(racine, '    ').join('\n'));
  s.plan.robots.push(entree);
}
