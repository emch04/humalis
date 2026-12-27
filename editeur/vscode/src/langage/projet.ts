/**
 * Un document et les fichiers qu'il utilise (« utiliser fichier "…" »),
 * suivis comme le fait le compilateur : chemins depuis le fichier qui les
 * écrit, chaque fichier lu une seule fois. Le disque n'est jamais lu ici :
 * l'appelant donne un lecteur (l'éditeur lit d'abord ses documents ouverts).
 */
import { dirname, join, resolve } from 'node:path';
import { lireDocument, type DocumentLu } from './document.js';

/** Lit un fichier du projet ; undefined s'il n'existe pas. */
export type Lecteur = (chemin: string) => string | undefined;

export interface FichierProjet {
  /** Chemin absolu ; absent pour un document sans fichier (pas encore enregistré). */
  chemin?: string;
  doc: DocumentLu;
}

export interface Projet {
  /** Le document de l'éditeur d'abord, puis les fichiers qu'il utilise. */
  fichiers: FichierProjet[];
}

/** Le document ouvert, celui sur lequel portent les questions de l'éditeur. */
export const principal = (projet: Projet) => projet.fichiers[0];

/** Les fichiers d'un dossier ; aucun s'il est illisible. */
export type Lister = (dossier: string) => string[];

/**
 * Les fichiers qu'un document utilise. Quand trop de ses lignes ne se lisent pas (écrites pour une version plus récente de Humalis),
 * ses « utiliser fichier » se lisent quand même : sans eux, chaque page serait vérifiée seule et rien n'y serait connu.
 */
function utilisesPar(doc: DocumentLu): string[] {
  if (doc.programme) return doc.programme.fichiersHumalis.map((u) => u.chemin);
  return doc.lignes.flatMap((l) => /^utiliser fichier "([^"]+)"/.exec(l)?.[1] ?? []);
}

/** Ajoute à la liste les fichiers utilisés, de proche en proche, chacun une seule fois. */
function suivre(fichiers: FichierProjet[], vus: Set<string>, lire: Lecteur): void {
  for (let k = 0; k < fichiers.length; k++) {
    const { chemin: ici, doc } = fichiers[k];
    if (ici === undefined) continue;
    for (const utilise of utilisesPar(doc)) {
      const cible = resolve(dirname(ici), utilise);
      if (vus.has(cible)) continue;
      vus.add(cible);
      let texte: string | undefined;
      try {
        texte = lire(cible);
      } catch {
        texte = undefined;
      }
      if (texte !== undefined) fichiers.push({ chemin: cible, doc: lireDocument(texte) });
    }
  }
}

/**
 * Qui utilise quoi, le temps d'une recherche du fichier principal : chaque fichier n'y est lu et analysé qu'une fois,
 * et ce qu'il utilise de proche en proche n'est calculé qu'une fois. Sans elle, chaque niveau de la recherche relisait
 * toute la chaîne : un dépôt de quelques centaines de fichiers qui s'utilisent en chaîne bloquait l'éditeur à chaque
 * frappe.
 */
class Utilisations {
  private readonly directs = new Map<string, string[] | undefined>();
  private readonly fermetures = new Map<string, ReadonlySet<string>>();
  private readonly listes = new Map<string, string[]>();

  constructor(private readonly lire: Lecteur, private readonly lister: Lister) {}

  /** Les fichiers .humalis d'un dossier (sans les essais), dans l'ordre des noms. */
  candidats(dossier: string): string[] {
    const gardee = this.listes.get(dossier);
    if (gardee) return gardee;
    const liste = this.lister(dossier).filter((nom) => nom.endsWith('.humalis') && !nom.endsWith('.test.humalis')).sort();
    this.listes.set(dossier, liste);
    return liste;
  }

  /** Les fichiers qu'il utilise directement, en chemins absolus ; undefined s'il ne se lit pas. */
  private utilises(chemin: string): string[] | undefined {
    if (this.directs.has(chemin)) return this.directs.get(chemin);
    let texte: string | undefined;
    try {
      texte = this.lire(chemin);
    } catch {
      texte = undefined;
    }
    const liste = texte === undefined ? undefined : utilisesPar(lireDocument(texte)).map((u) => resolve(dirname(chemin), u));
    this.directs.set(chemin, liste);
    return liste;
  }

  /** Vrai si le fichier se lit. */
  existe(chemin: string): boolean {
    return this.utilises(chemin) !== undefined;
  }

  /** Les fichiers lisibles qu'il utilise, de proche en proche (sans lui-même). */
  fermeture(depart: string): ReadonlySet<string> {
    const gardee = this.fermetures.get(depart);
    if (gardee) return gardee;
    const atteints = new Set<string>();
    const vus = new Set([depart]);
    const file = [depart];
    for (let k = 0; k < file.length; k++) {
      for (const cible of this.utilises(file[k]) ?? []) {
        if (vus.has(cible)) continue;
        vus.add(cible);
        if (!this.existe(cible)) continue;
        atteints.add(cible);
        file.push(cible);
      }
    }
    this.fermetures.set(depart, atteints);
    return atteints;
  }
}

/** Jusqu'où remonter pour trouver le fichier qui en utilise un autre (site/commun/entete → site). */
const NIVEAUX_AU_DESSUS = 4;

/**
 * Le fichier principal qui utilise ce document (« utiliser fichier "…" »,
 * même de loin), cherché dans son dossier puis dans les dossiers au-dessus ;
 * undefined si personne ne l'utilise : il est alors vérifié seul.
 */
export function principalQuiUtilise(chemin: string, lire: Lecteur, lister: Lister, vus: ReadonlySet<string> = new Set([chemin]), utilisations = new Utilisations(lire, lister)): string | undefined {
  let dossier = dirname(chemin);
  for (let niveau = 0; niveau <= NIVEAUX_AU_DESSUS; niveau++) {
    for (const nom of utilisations.candidats(dossier)) {
      const candidat = join(dossier, nom);
      // Deux fichiers qui s'utilisent l'un l'autre : on s'arrête au premier déjà vu (le compilateur signale le cycle).
      if (candidat === chemin || vus.has(candidat)) continue;
      if (!utilisations.existe(candidat)) continue;
      if (utilisations.fermeture(candidat).has(chemin)) return principalQuiUtilise(candidat, lire, lister, new Set([...vus, candidat]), utilisations) ?? candidat;
    }
    const parent = dirname(dossier);
    if (parent === dossier) break;
    dossier = parent;
  }
  return undefined;
}

/**
 * Le document, ce qu'il utilise, puis, s'il est lui-même utilisé par un fichier
 * principal, tout le reste de ce projet : ses composants, ses pages, ses routes
 * et ses variables partagées sont connus. `lister` : sans lui, seul le document et ce qu'il utilise.
 */
export function lireProjet(
  source: string,
  chemin?: string,
  lire: Lecteur = () => undefined,
  aVider: readonly number[] = [],
  lister: Lister = () => [],
): Projet {
  const fichiers: FichierProjet[] = [{ chemin, doc: lireDocument(source, aVider) }];
  const vus = new Set(chemin === undefined ? [] : [chemin]);
  suivre(fichiers, vus, lire);
  if (chemin === undefined) return { fichiers };
  const racine = principalQuiUtilise(chemin, lire, lister);
  const texte = racine === undefined ? undefined : lire(racine);
  if (racine === undefined || texte === undefined || vus.has(racine)) return { fichiers };
  vus.add(racine);
  const debut = fichiers.length;
  fichiers.push({ chemin: racine, doc: lireDocument(texte) });
  // Le document ouvert garde sa place en tête : ce sont ses questions.
  const autres = fichiers.slice(debut);
  suivre(autres, vus, lire);
  fichiers.length = debut;
  fichiers.push(...autres);
  return { fichiers };
}
