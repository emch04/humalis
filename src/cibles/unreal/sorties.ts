/** Écriture des exports vidéo et Blender. On travaille sur le volume de destination. */
import { constants, copyFileSync, linkSync, lstatSync, mkdirSync, mkdtempSync, rmSync, unlinkSync } from 'node:fs';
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

/** Le dernier geste crée le nom sans remplacer un fichier apparu pendant la conversion. */
export function livrerFichier(source: string, destination: string): void {
  if (!lstatSync(source).isFile()) throw new Error('Un fichier ordinaire est attendu pour cet export.');
  try {
    linkSync(source, destination);
  } catch (e) {
    // Certains volumes amovibles ne prennent pas en charge les liens physiques.
    if (!['EPERM', 'ENOTSUP', 'ENOSYS', 'EXDEV'].includes((e as NodeJS.ErrnoException).code ?? '')) throw e;
    copyFileSync(source, destination, constants.COPYFILE_EXCL);
  }
}

/** Un modèle et ses voisins ou une suite PNG. Ne retire en cas d'échec que les copies encore identiques. */
export function livrerGroupe(dossier: string, destination: string, noms: readonly string[]): void {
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
