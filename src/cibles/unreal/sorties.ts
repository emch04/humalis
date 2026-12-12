/** Écriture des exports vidéo et Blender. On travaille sur le volume de destination. */
import { constants, copyFileSync, linkSync, lstatSync, mkdirSync, mkdtempSync, renameSync, rmSync, unlinkSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function sortieOccupee(chemin: string): boolean {
  return lstatSync(chemin, { throwIfNoEntry: false }) !== undefined;
}

export function avecDossierExport<T>(sortie: string, produire: (dossier: string) => T): T {
  const parent = dirname(sortie);
  mkdirSync(parent, { recursive: true });
  const dossier = mkdtempSync(join(parent, 'humalis-export-'));
  try {
    return produire(dossier);
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

/**
 * Le dernier geste donne son nom au fichier fini. Avec « remplacer », l'ancien fichier cède la place d'un coup : il reste
 * intact si la conversion échoue. Sans lui, un fichier déjà là, même apparu pendant la conversion, n'est jamais remplacé.
 */
export function livrerFichier(source: string, destination: string, remplacer = false): void {
  if (!lstatSync(source).isFile()) throw new Error('Un fichier ordinaire est attendu pour cet export.');
  if (remplacer) {
    if (lstatSync(destination, { throwIfNoEntry: false })?.isDirectory()) throw new Error(`« ${destination} » est un dossier.`);
    renameSync(source, destination);
    return;
  }
  try {
    linkSync(source, destination);
  } catch (e) {
    // Certains volumes amovibles ne prennent pas en charge les liens physiques.
    if (!['EPERM', 'ENOTSUP', 'ENOSYS', 'EXDEV'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    copyFileSync(source, destination, constants.COPYFILE_EXCL);
  }
}

/** Un modèle et ses voisins ou une suite PNG. Ne retire en cas d'échec que les copies encore identiques. */
export function livrerGroupe(dossier: string, destination: string, noms: readonly string[], remplacer = false): void {
  if (remplacer) {
    for (const nom of noms) livrerFichier(join(dossier, nom), join(destination, nom), true);
    return;
  }
  for (const nom of noms) {
    if (sortieOccupee(join(destination, nom))) throw new Error(`Le fichier « ${nom} » existe déjà.`);
  }
  const copies = [];
  try {
    for (const nom of noms) {
      const cible = join(destination, nom);
      livrerFichier(join(dossier, nom), cible);
      const { dev, ino } = lstatSync(cible, { bigint: true });
      copies.push({ cible, dev, ino });
    }
  } catch (e) {
    for (const { cible, dev, ino } of copies) {
      const actuel = lstatSync(cible, { bigint: true, throwIfNoEntry: false });
      if (actuel?.dev === dev && actuel.ino === ino) unlinkSync(cible);
    }
    throw e;
  }
}
