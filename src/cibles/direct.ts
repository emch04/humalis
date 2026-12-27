/**
 * La traduction en direct (« --direct <fichier> ») : chaque fichier de code produit est annoncé au moment où il vient d'être écrit, avec
 * la ligne Humalis d'où vient chacune de ses lignes. Sans personne pour écouter, rien n'est calculé.
 */
import { lireReperes } from './lignes-humalis.js';

type Ecoute = (chemin: string, contenu: string) => void;
let ecoute: Ecoute | undefined;
let silences = 0;

export function suivreLaTraduction(faire: Ecoute | undefined): void { ecoute = faire; }

/** Un fichier de code vient d'être traduit. */
export function annoncer(chemin: string, contenu: string): void {
  if (ecoute && silences === 0) ecoute(chemin, contenu);
}

/** Un tour de recherche, dont les fichiers ne sont pas ceux du projet, ne s'annonce pas. */
export function sansAnnoncer<T>(faire: () => T): T {
  silences += 1;
  try { return faire(); } finally { silences -= 1; }
}

export interface FichierAnnonce {
  etape: 'fichier';
  fichier: string;
  code: string;
  /** Pour chaque ligne du code, sa ligne Humalis (le rang du fichier × 1 000 000 + la ligne), ou 0. */
  lignes: number[];
}

export function decrire(chemin: string, contenu: string): FichierAnnonce {
  const { code, segments } = lireReperes(contenu);
  return { etape: 'fichier', fichier: chemin, code, lignes: segments.map((s) => s.find((x) => x.ligne > 0)?.ligne ?? 0) };
}
