/**
 * « humalis compile base-mobile.humalis cerveau.humalis --monde salle.humalis --cible gazebo --sortie salle-gz »
 * (Zone 5, S5), comme « humalis lancer » : les fichiers donnés (leurs robots, et leurs nœuds ROS 2 qui ne sont pas
 * ceux d'une carte) et le monde. Sans --monde, un fichier donné qui décrit un monde en tient lieu ; sinon, les robots
 * sont posés seuls sur un sol.
 */
import { genererGazebo, type FichierGazebo, type ProjetGazebo } from './gazebo.js';

const nomCourt = (chemin: string) => chemin.replace(/\\/g, '/').split('/').pop()!;

/** Réunit les fichiers et le monde, et écrit le dossier ; ou un refus. */
export function preparerGazebo(fichiers: FichierGazebo[], monde: FichierGazebo | undefined): ProjetGazebo | string {
  let leMonde = monde;
  let programmes = fichiers;
  if (!leMonde) {
    const avecMonde = fichiers.filter((f) => (f.application.mondes ?? []).length > 0);
    if (avecMonde.length > 1) return `plusieurs fichiers donnés décrivent un monde (${avecMonde.map((f) => nomCourt(f.chemin)).join(', ')}) : donnez celui à jouer avec --monde.`;
    if (avecMonde.length === 1) {
      leMonde = avecMonde[0];
      programmes = fichiers.filter((f) => f !== leMonde);
    }
  }
  for (const f of [...(leMonde ? [leMonde] : [])]) {
    const mondes = f.application.mondes ?? [];
    if (mondes.length > 1) return `${nomCourt(f.chemin)} décrit plusieurs mondes (${mondes.map((m) => m.nom).join(', ')}) : la cible gazebo en écrit un ; gardez-en un par fichier.`;
  }
  const robots = [...programmes, ...(leMonde ? [leMonde] : [])].flatMap((f) => f.application.robots ?? []);
  if (robots.length === 0) {
    return `aucun fichier donné ne décrit de robot : la cible gazebo pose des robots (« robot "base" : ») dans un monde (--monde salle.humalis) ; un fichier de nœuds seul se compile avec --cible ros2, ou s'ajoute au fichier de son robot (humalis compile base-mobile.humalis cerveau.humalis --monde salle.humalis --cible gazebo).`;
  }
  return genererGazebo(leMonde, programmes);
}
