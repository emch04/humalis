/**
 * Ce que la commande donne au site web quand ses pages lisent des tableaux de données : les fichiers lus
 * (« lire tableau "ventes.csv" », recopiés sous public/humalis/donnees/), et les extensions de DuckDB-WASM (icu,
 * parquet, json), que le site héberge lui-même quand on les lui fournit (HUMALIS_DUCKDB_EXTENSIONS).
 */
import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { EXTENSIONS_DUCKDB_WASM, VERSION_DUCKDB_WASM } from '../cibles/moteur/tableaux.js';

/** Les chemins écrits dans « lire tableau "…" » (un texte écrit tel quel), dans l'ordre où on les trouve. */
export function cheminsDesTableauxLus(racine: unknown): { chemin: string; ligne: number }[] {
  const trouves: { chemin: string; ligne: number }[] = [];
  const vus = new Set<unknown>();
  const visiter = (noeud: unknown): void => {
    if (!noeud || typeof noeud !== 'object' || vus.has(noeud)) return;
    vus.add(noeud);
    if (Array.isArray(noeud)) return noeud.forEach(visiter);
    const objet = noeud as Record<string, unknown>;
    if (objet.op === 'lire' && objet.chemin && typeof objet.chemin === 'object') {
      const chemin = objet.chemin as { type?: string; parties?: { texte?: string }[] };
      if (chemin.type === 'texte' && chemin.parties?.length === 1 && typeof chemin.parties[0]!.texte === 'string') {
        trouves.push({ chemin: chemin.parties[0]!.texte, ligne: Number(objet.ligne ?? 0) });
      }
    }
    for (const valeur of Object.values(objet)) visiter(valeur);
  };
  visiter(racine);
  return trouves;
}

/**
 * Les fichiers de données lus par les pages, à côté du fichier Humalis : leur chemin écrit et leur contenu. Un chemin
 * absolu ou qui sort du dossier est refusé (le site ne recopie que ce qui est à lui).
 */
export function donneesDesTableaux(racine: unknown, dossier: string): { fichiers: Map<string, Buffer>; erreurs: { ligne: number; message: string }[] } {
  const fichiers = new Map<string, Buffer>();
  const erreurs: { ligne: number; message: string }[] = [];
  let racineReelle: string | undefined;
  try { racineReelle = realpathSync(dossier); } catch { racineReelle = undefined; }
  for (const { chemin, ligne } of cheminsDesTableauxLus(racine)) {
    const remplace = chemin.replace(/\\/g, '/');
    const propre = posix.normalize(remplace).replace(/^\.\//, '');
    if (
      !propre || propre === '.' || propre === '..' || propre.startsWith('../') ||
      propre.startsWith('/') || isAbsolute(chemin) || /^[a-z]+:/i.test(chemin)
    ) {
      erreurs.push({ ligne, message: `« ${chemin} » : une page lit un fichier de données placé à côté du fichier Humalis (le site le recopie), ou un fichier choisi par la personne.` });
      continue;
    }
    const complet = resolve(dossier, propre);
    if (!existsSync(complet) || lstatSync(complet).isSymbolicLink() || !statSync(complet).isFile()) {
      erreurs.push({ ligne, message: `le fichier « ${chemin} » n'est pas à côté du fichier Humalis : le site ne pourrait pas le lire.` });
      continue;
    }
    if (racineReelle) {
      let relReel = '';
      try { relReel = relative(racineReelle, realpathSync(complet)); } catch { relReel = '..'; }
      if (!relReel || relReel === '..' || relReel.startsWith('..' + sep) || isAbsolute(relReel)) {
        erreurs.push({ ligne, message: `« ${chemin} » : lien symbolique hors du dossier du projet.` });
        continue;
      }
    }
    fichiers.set(propre, readFileSync(complet));
  }
  return { fichiers, erreurs };
}

/**
 * Les extensions de DuckDB-WASM, dans le dossier donné par HUMALIS_DUCKDB_EXTENSIONS (tel quel, ou sous
 * v1.5.4/wasm_eh/) : toutes les trois, sinon aucune (le site calcule alors en mémoire, sans Parquet ni SQL).
 */
export function extensionsDuckdbWasm(dossier = process.env.HUMALIS_DUCKDB_EXTENSIONS): { fichiers?: Map<string, Buffer>; manque?: string } {
  if (!dossier) return { manque: 'HUMALIS_DUCKDB_EXTENSIONS n’est pas réglé' };
  const fichiers = new Map<string, Buffer>();
  for (const extension of EXTENSIONS_DUCKDB_WASM) {
    const nom = `${extension}.duckdb_extension.wasm`;
    const chemin = [join(dossier, VERSION_DUCKDB_WASM, 'wasm_eh', nom), join(dossier, nom)].find((c) => existsSync(c));
    if (!chemin) return { manque: `${nom} manque dans « ${dossier} »` };
    fichiers.set(nom, readFileSync(chemin));
  }
  return { fichiers };
}
