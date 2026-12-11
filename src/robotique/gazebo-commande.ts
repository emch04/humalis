/**
 * « humalis compile robot.humalis --cible gazebo --sortie robot-gz » (Zone 5, S5) : ce que la commande réunit autour
 * du fichier donné, dans le projet (le dossier du fichier, comme « humalis tester ») :
 * - le fichier d'un robot : le monde qui le pose (un seul dans le projet ; aucun : un sol) ;
 * - le fichier d'un monde : les fichiers des robots qu'il pose ;
 * - les nœuds ROS 2 du fichier donné (et des fichiers de ses robots) vont dans compose.yaml.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { echapper, fichiersDuProjet } from './essais.js';
import { genererGazebo, type FichierGazebo, type ProjetGazebo } from './gazebo.js';

const nomCourt = (chemin: string) => chemin.replace(/\\/g, '/').split('/').pop()!;

/** Réunit le monde, les robots et les nœuds autour de `principal`, et écrit le dossier ; ou un refus. */
export function preparerGazebo(principal: FichierGazebo, compiler: (chemin: string) => FichierGazebo | string): ProjetGazebo | string {
  const projet = fichiersDuProjet(dirname(resolve(principal.chemin))).filter((f) => resolve(f) !== resolve(principal.chemin));
  const trouver = (motif: RegExp) => projet.filter((f) => { try { return motif.test(readFileSync(f, 'utf8')); } catch { return false; } });
  const mondes = principal.application.mondes ?? [];
  const robots = principal.application.robots ?? [];
  if (mondes.length > 1) return `${nomCourt(principal.chemin)} décrit plusieurs mondes (${mondes.map((m) => m.nom).join(', ')}) : la cible gazebo en écrit un ; gardez-en un par fichier.`;
  if (mondes.length === 1) {
    // Le fichier d'un monde : chaque robot posé est décrit ici, ou dans un seul fichier du projet.
    const programmes: FichierGazebo[] = [principal];
    for (const pose of mondes[0]!.robots) {
      if (robots.some((r) => r.nom === pose.nom) || programmes.some((p) => p.application.robots?.some((r) => r.nom === pose.nom))) continue;
      const fichiers = trouver(new RegExp(`^robot\\s+"${echapper(pose.nom)}"`, 'm'));
      if (fichiers.length !== 1) return `ligne ${pose.ligne} : ${fichiers.length === 0 ? `le robot « ${pose.nom} » n'est décrit dans aucun fichier du projet` : `le robot « ${pose.nom} » est décrit dans plusieurs fichiers du projet (${fichiers.map(nomCourt).join(', ')})`}.`;
      const lu = compiler(fichiers[0]!);
      if (typeof lu === 'string') return lu;
      programmes.push(lu);
    }
    return genererGazebo(principal, programmes);
  }
  if (robots.length === 0) {
    return principal.application.micrologiciel?.ros
      ? `${nomCourt(principal.chemin)} n'a que des nœuds : la cible gazebo part d'un robot ou d'un monde (« robot "base" : », « monde "salle" : ») ; un fichier de nœuds seul se compile avec --cible ros2.`
      : `${nomCourt(principal.chemin)} ne décrit ni robot ni monde : la cible gazebo part d'un robot (« robot "base" : ») ou d'un monde (« monde "salle" : »).`;
  }
  // Le fichier d'un robot : le monde du projet qui le pose (un seul) ; aucun, un sol.
  const poses = projet.filter((f) => robots.some((r) => new RegExp(`^\\s+robot\\s+"${echapper(r.nom)}"\\s+a\\b`, 'm').test(readFileSync(f, 'utf8'))) && /^monde\s+"/m.test(readFileSync(f, 'utf8')));
  if (poses.length > 1) return `plusieurs mondes du projet posent ${robots.map((r) => `« ${r.nom} »`).join(', ')} (${poses.map(nomCourt).join(', ')}) : compilez le fichier du monde à jouer (humalis compile ${nomCourt(poses[0]!)} --cible gazebo).`;
  if (poses.length === 0) return genererGazebo(undefined, [principal]);
  const monde = compiler(poses[0]!);
  if (typeof monde === 'string') return monde;
  return genererGazebo(monde, [principal]);
}
