import { realpathSync } from 'node:fs';
import { relative, sep } from 'node:path';

/**
 * « utiliser fichier "../source.humalis" » : un fichier Humalis commun, rangé au-dessus du programme. Rien d'autre du disque
 * ne se lit ainsi : ni un autre genre de fichier, ni un dossier caché, ni un lien qui mènerait ailleurs.
 */
export function humalisAuDessus(dossier: string, cible: string): boolean {
  const chemin = relative(dossier, cible);
  if (!cible.endsWith('.humalis') || chemin.split(sep).some((partie) => partie !== '..' && partie.startsWith('.'))) return false;
  try {
    return chemin === relative(realpathSync(dossier), realpathSync(cible));
  } catch {
    return false;
  }
}
