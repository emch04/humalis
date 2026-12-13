import { octetsAEcrire } from '../cibles/binaire.js';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

/** Préserve la date et l'identité des fichiers produits dont le contenu n'a pas changé. */
export function ecrireSiChange(fichier: string, contenu: string): boolean {
  // Une image produite (logo, image de partage) arrive en base 64 : on écrit ses octets.
  const donnees = octetsAEcrire(contenu);
  try {
    const actuel = readFileSync(fichier);
    if (typeof donnees === 'string' ? actuel.toString('utf8') === donnees : Buffer.compare(actuel, donnees) === 0) return false;
  } catch (erreur) {
    if ((erreur as NodeJS.ErrnoException).code !== 'ENOENT') throw erreur;
  }
  mkdirSync(dirname(fichier), { recursive: true });
  writeFileSync(fichier, donnees);
  return true;
}

/** La liste des fichiers produits, gardée dans le dossier : la compilation suivante retire ceux qui ne servent plus, et rien d'autre. */
const LISTE_PRODUITS = '.humalis-fichiers.json';

/** Un refus d'écrire dans le dossier de sortie : son message se dit tel quel. */
export class RefusDEcrire extends Error {}

/**
 * Le premier lien symbolique sur le chemin d'un fichier, sous le dossier de sortie. Le dossier de sortie lui-même peut en
 * être un (c'est le choix de qui lance la commande) ; ce qu'il contient vient parfois d'ailleurs : un dossier repris, ou
 * reçu déjà rempli avec un projet. Écrire ou retirer au travers d'un lien toucherait un fichier hors du dossier.
 */
export function lienSurLeChemin(sortie: string, relatif: string, connus = new Map<string, boolean>()): string | undefined {
  let chemin = resolve(sortie);
  const parties = relatif.split(/[\\/]/).filter((partie) => partie !== '' && partie !== '.');
  for (let i = 0; i < parties.length; i++) {
    chemin = join(chemin, parties[i]!);
    let lien = connus.get(chemin);
    if (lien === undefined) {
      lien = lstatSync(chemin, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;
      connus.set(chemin, lien);
    }
    if (lien) return parties.slice(0, i + 1).join('/');
  }
  return undefined;
}

/** Avant d'écrire : aucun des fichiers à produire ne passe par un lien symbolique du dossier de sortie (sinon rien n'est écrit). */
export function refuserLesLiens(sortie: string, relatifs: Iterable<string>, avecLaListe = true): void {
  const connus = new Map<string, boolean>();
  for (const relatif of avecLaListe ? [...relatifs, LISTE_PRODUITS] : relatifs) {
    const lien = lienSurLeChemin(sortie, relatif, connus);
    if (lien !== undefined) {
      throw new RefusDEcrire(`« ${join(sortie, lien)} » est un lien symbolique : rien n'a été écrit, pour ne toucher aucun fichier hors du dossier « ${sortie} ». Retirez ce lien, ou choisissez un dossier neuf.`);
    }
  }
}

/**
 * Les moteurs que la commande copie à côté des fichiers produits, toutes cibles confondues : ils s'écrivent sans passer par
 * la liste des fichiers produits, et leur ancienne copie est d'abord effacée. Un dossier nouveau s'ajoute ici (un essai le
 * vérifie).
 */
export const COPIES_DES_MOTEURS: readonly string[] = [
  'highs',
  'symbolique',
  'ortools',
  'optim/ortools',
  'natif/dll',
  'natif/onnx',
  'natif/whisper/whisper.cpp',
  'LlamaHumalis/llama.xcframework',
  'OnnxHumalis/onnxruntime.xcframework',
  'OptimHumalis/Highs.xcframework',
  'SymboliqueHumalis/HumalisSymbolique.xcframework',
  'WhisperHumalis/whisper.xcframework',
  'VisionHumalis/opencv2.xcframework',
  'VisionHumalis/LICENCES-TIERCES.txt',
  'app/src/main/jniLibs/arm64-v8a',
  'app/src/main/cpp/llama_include',
  'app/src/main/cpp/llama/llama_include',
  'app/src/main/cpp/optim/highs-prebuilt',
  'app/src/main/cpp/symbolique/boost-headers',
  'app/src/main/cpp/symbolique/symengine-prebuilt',
  'app/src/main/cpp/vision/OpenCV-android-sdk',
  'app/src/main/cpp/whisper/whisper.cpp',
];

/** Avant d'écrire : ni le dossier d'un moteur copié, ni ce qu'il contient directement, n'est un lien symbolique. */
export function refuserLesLiensDesMoteurs(sortie: string): void {
  refuserLesLiens(sortie, COPIES_DES_MOTEURS, false);
  for (const copie of COPIES_DES_MOTEURS) {
    const dossier = join(sortie, copie);
    if (!lstatSync(dossier, { throwIfNoEntry: false })?.isDirectory()) continue;
    refuserLesLiens(sortie, readdirSync(dossier).map((element) => `${copie}/${element}`), false);
  }
}

export function retirerAnciensProduits(sortie: string, fichiers: Map<string, string>): void {
  const liste = join(sortie, LISTE_PRODUITS);
  let anciens: unknown = [];
  try {
    anciens = JSON.parse(readFileSync(liste, 'utf8'));
  } catch {
    // Pas encore de liste : rien à retirer.
  }
  const racine = resolve(sortie);
  let retires = 0;
  for (const relatif of Array.isArray(anciens) ? anciens : []) {
    if (typeof relatif !== 'string' || fichiers.has(relatif)) continue;
    const fichier = resolve(racine, relatif);
    // Une liste modifiée à la main ne fait jamais sortir du dossier, ni tel quel ni par un lien symbolique.
    if (!fichier.startsWith(racine + sep) || !existsSync(fichier) || lienSurLeChemin(racine, relative(racine, fichier)) !== undefined) continue;
    rmSync(fichier);
    retires++;
    for (let dossier = dirname(fichier); dossier !== racine && readdirSync(dossier).length === 0; dossier = dirname(dossier)) rmdirSync(dossier);
  }
  writeFileSync(liste, `${JSON.stringify([...fichiers.keys()].sort(), null, 2)}\n`);
  if (retires > 0) console.error(`${retires} fichier${retires > 1 ? 's' : ''} qui ne servai${retires > 1 ? 'en' : ''}t plus retiré${retires > 1 ? 's' : ''} du dossier « ${sortie} ».`);
}
