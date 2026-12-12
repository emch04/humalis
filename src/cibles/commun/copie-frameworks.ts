import { cpSync, existsSync, lstatSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Recopie un framework ou un XCFramework d'Apple. Un framework de Mac contient des liens relatifs (Versions/Current,
 * Headers, le binaire) : sans « verbatimSymlinks », Node les réécrit en chemins absolus vers la source, et ils se cassent
 * dès que la source est effacée ou que le projet change de machine.
 */
export function copierFramework(source: string, destination: string): void {
  rmSync(destination, { recursive: true, force: true });
  cpSync(source, destination, { recursive: true, verbatimSymlinks: true });
}

/** Vrai si un lien de ce framework (ou d'une tranche de ce XCFramework) ne mène nulle part : il faut l'extraire de nouveau. */
export function frameworkAbime(dossier: string): boolean {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    const etat = lstatSync(chemin);
    if (etat.isSymbolicLink()) {
      if (!existsSync(chemin)) return true;
    } else if (etat.isDirectory() && frameworkAbime(chemin)) return true;
  }
  return false;
}
