/**
 * Avant de lancer Unreal sur un dossier de projet : ce qu'il contient et qu'Unreal exécuterait sans que Humalis l'ait écrit.
 *
 * L'éditeur lance de lui-même `Content/Python/init_unreal.py`, les greffons du projet, les scripts de démarrage nommés dans
 * ses réglages et les outils d'éditeur marqués « au démarrage ». Un dossier reçu déjà rempli (un projet partagé, une
 * archive) est donc du code. Humalis ne peut pas trier ce qui est sain : il le dit, avant de lancer Unreal.
 *
 * On regarde le dossier une fois le projet écrit : les fichiers produits ont repris leur contenu, et un fichier que la liste
 * des produits nommait à tort a été retiré. Ce qui reste n'est pas de Humalis. Limite : les binaires d'un jeu déjà compilé
 * (`Binaries/`) ne se distinguent pas de ceux qu'Unreal vient d'y construire.
 */
import { closeSync, lstatSync, openSync, readdirSync, readSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/** Les dossiers dont tout fichier est du code : ce qu'ils portent en plus des fichiers produits est signalé. */
const DOSSIERS_DE_CODE: readonly (readonly [dossier: string, genre: string])[] = [
  ['Content/Python', 'Python lancé au démarrage de l\'éditeur'],
  // Le dossier d'un script lancé passe avant les modules de Python : « Scripts/json.py » y remplacerait « json ».
  ['Scripts', 'à côté des scripts lancés par Humalis'],
  ['Plugins', 'greffon d\'Unreal'],
  ['Mods', 'greffon d\'Unreal'],
  ['Source', 'source compilée avec le jeu'],
];

/** Les réglages qui font lancer du code au démarrage (Python, outils d'éditeur) ou en acceptent du réseau. */
const REGLAGES_QUI_LANCENT = /^[ \t]*[+.]?(StartupScripts|AdditionalPaths|StartupObjects|bRemoteExecution[ \t]*=[ \t]*(?:true|1|yes|on)\b)/im;

/** Un outil d'éditeur (Blueprint) lancé à l'ouverture du projet porte ce nom de propriété dans son fichier. */
const OUTIL_AU_DEMARRAGE = Buffer.from('bRunEditorUtilityOnStartup');

/** Au plus 16 Mio lus par fichier : réglages et outils d'éditeur tiennent bien en dessous. */
const LU_AU_PLUS = 16 * 1024 * 1024;
/** Un dossier démesuré n'arrête pas la commande : au-delà, le parcours s'arrête et le dit. */
const FICHIERS_AU_PLUS = 50_000;

export interface CodeRecu {
  /** Le chemin dans le projet, avec des « / ». */
  fichier: string;
  genre: string;
}

function debutDuFichier(chemin: string, taille: number): Buffer {
  const octets = Buffer.alloc(Math.min(taille, LU_AU_PLUS));
  const fd = openSync(chemin, 'r');
  try {
    return octets.subarray(0, readSync(fd, octets, 0, octets.length, 0));
  } finally {
    closeSync(fd);
  }
}

/** Ce que le dossier du projet contient d'exécutable pour Unreal, en dehors des fichiers produits (noms avec des « / »). */
export function codeRecuDansLeProjet(projet: string, produits: ReadonlySet<string>): CodeRecu[] {
  const trouves: CodeRecu[] = [];
  let reste = FICHIERS_AU_PLUS;

  /** Les fichiers d'un dossier, sans suivre aucun lien symbolique (un lien est rendu tel quel). */
  function* fichiersDe(dossier: string): Generator<{ relatif: string; lien: boolean; taille: number }> {
    const etat = lstatSync(join(projet, dossier), { throwIfNoEntry: false });
    if (etat === undefined) return;
    if (!etat.isDirectory()) {
      yield { relatif: dossier, lien: etat.isSymbolicLink(), taille: etat.size };
      return;
    }
    for (const nom of readdirSync(join(projet, dossier)).sort()) {
      // Ce que le Finder et l'Explorateur posent d'eux-mêmes.
      if (nom === '.DS_Store' || nom === 'Thumbs.db' || nom === 'desktop.ini') continue;
      if (reste-- <= 0) return;
      yield* fichiersDe(`${dossier}/${nom}`);
    }
  }

  for (const [dossier, genre] of DOSSIERS_DE_CODE) {
    for (const { relatif } of fichiersDe(dossier)) {
      if (!produits.has(relatif)) trouves.push({ fichier: relatif, genre });
    }
  }
  for (const dossier of ['Config', 'Saved/Config']) {
    for (const { relatif, lien, taille } of fichiersDe(dossier)) {
      if (produits.has(relatif) || (!lien && !/\.ini$/i.test(relatif))) continue;
      // Unreal lit aussi des réglages en UTF-16 : les octets nuls partent avant de chercher.
      if (lien || REGLAGES_QUI_LANCENT.test(debutDuFichier(join(projet, relatif), taille).toString('latin1').replace(/\0/g, ''))) {
        trouves.push({ fichier: relatif, genre: 'réglage qui lance du code' });
      }
    }
  }
  for (const { relatif, lien, taille } of fichiersDe('Content')) {
    if (produits.has(relatif) || /^Content\/Python(\/|$)/i.test(relatif)) continue;
    if (lien || (/\.(uasset|umap)$/i.test(relatif) && debutDuFichier(join(projet, relatif), taille).includes(OUTIL_AU_DEMARRAGE))) {
      trouves.push({ fichier: relatif, genre: lien ? 'lien vers un autre dossier' : 'outil lancé au démarrage de l\'éditeur' });
    }
  }
  if (reste <= 0) trouves.push({ fichier: '…', genre: `plus de ${FICHIERS_AU_PLUS} fichiers : le reste n'a pas été regardé` });
  return trouves;
}

/**
 * Retire le cache que Python garde des scripts de Humalis (`Scripts/__pycache__`) : il le refait à chaque lancement, et le
 * lirait à la place des scripts s'il avait été préparé ailleurs. (Un lien à cet endroit est retiré, pas suivi.)
 */
export function retirerCachePython(projet: string): void {
  rmSync(join(projet, 'Scripts', '__pycache__'), { recursive: true, force: true });
}

/** L'avertissement à dire avant de lancer Unreal, ou rien si le dossier ne porte que des fichiers de Humalis et d'Unreal. */
export function avertissementCodeRecu(projet: string, produits: ReadonlySet<string>): string | undefined {
  let trouves: CodeRecu[];
  try {
    trouves = codeRecuDansLeProjet(projet, produits);
  } catch (e) {
    return `Attention : le dossier « ${projet} » n'a pas pu être regardé en entier (${(e as Error).message}) : il peut contenir du code que Humalis n'a pas écrit, et qu'Unreal Engine exécuterait.`;
  }
  if (trouves.length === 0) return undefined;
  // Un nom de fichier reçu ne commande pas le terminal.
  const propre = (nom: string) => nom.replace(/[\x00-\x1f\x7f-\x9f]/g, '?');
  const liste = trouves.slice(0, 8).map(({ fichier, genre }) => `\n  ${propre(fichier)} (${genre})`).join('');
  const suite = trouves.length > 8 ? `\n  … et ${trouves.length - 8} de plus` : '';
  return `Attention : le dossier « ${projet} » contient du code que Humalis n'a pas écrit, et qu'Unreal Engine peut exécuter avec les droits de votre compte :${liste}${suite}\nSi ce dossier vient de quelqu'un d'autre, arrêtez la commande (Ctrl+C) et recommencez dans un dossier neuf. S'il est à vous, rien à faire.`;
}
