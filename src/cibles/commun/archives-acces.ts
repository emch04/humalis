import type * as fs from 'node:fs';
import type * as zlib from 'node:zlib';
import type {
  EntreeArchiveZip, PlageZip, RepertoireZip,
  LIMITES_ZIP, lireDonneesZip, lireRepertoireZip, nomZip, refusZip, verifierDonneesZip,
} from './archives-lecture.js';

/** Même accès au disque pour le code Node produit et la machine en ligne de commande. */
export function creerAccesArchiveNode(
  lireRepertoire: typeof lireRepertoireZip,
  lireDonnees: typeof lireDonneesZip,
  verifierDonnees: typeof verifierDonneesZip,
  normaliserNom: typeof nomZip,
  refuser: typeof refusZip,
  limites: typeof LIMITES_ZIP,
  fsArchives: typeof fs,
  zlibArchives: typeof zlib,
) {
  // Les archives ZIP du programme : le répertoire est lu d'abord, puis les seules entrées demandées.
  function avecArchiveHumalis<T>(archive: unknown, ligne: number, utiliser: () => T): T {
    try {
      return utiliser();
    } catch (erreur) {
      const raisons = {
        ENOENT: 'fichier ou dossier introuvable', EACCES: 'accès refusé', EPERM: 'accès refusé',
        EEXIST: 'un fichier existe déjà', EISDIR: 'un fichier était attendu, pas un dossier',
        ENOTDIR: 'un dossier était attendu', ENOSPC: 'espace disque insuffisant', ELOOP: 'lien symbolique interdit',
      };
      const code = (erreur as NodeJS.ErrnoException)?.code;
      const message = code && Object.hasOwn(raisons, code) ? raisons[code as keyof typeof raisons] : (erreur instanceof Error ? erreur.message : String(erreur));
      throw new Error(`Ligne ${ligne}, « ${archive} » : ${message}.`, { cause: erreur });
    }
  }

  function lirePlageZipHumalis(descripteur: number, debut: number, longueur: number) {
    const octets = Buffer.allocUnsafe(longueur);
    let lus = 0;
    while (lus < longueur) {
      const n = fsArchives.readSync(descripteur, octets, lus, longueur - lus, debut + lus);
      if (!n) throw new Error('données ZIP incomplètes');
      lus += n;
    }
    return octets;
  }

  function executerLectureZipHumalis<T>(etapes: Generator<PlageZip, T, Uint8Array>, descripteur: number): T {
    let etape = etapes.next();
    while (!etape.done) {
      const [debut, longueur] = etape.value;
      etape = etapes.next(lirePlageZipHumalis(descripteur, debut, longueur));
    }
    return etape.value;
  }

  function ouvrirArchiveHumalis<T>(archive: unknown, ligne: number, utiliser: (descripteur: number, repertoire: RepertoireZip) => T): T {
    return avecArchiveHumalis(archive, ligne, () => {
      const descripteur = fsArchives.openSync(String(archive), fsArchives.constants.O_RDONLY | fsArchives.constants.O_NONBLOCK);
      try {
        const fichier = fsArchives.fstatSync(descripteur);
        if (!fichier.isFile()) throw new Error('l’archive doit être un fichier normal');
        const repertoire = executerLectureZipHumalis(lireRepertoire(fichier.size, limites), descripteur);
        return utiliser(descripteur, repertoire);
      } finally {
        fsArchives.closeSync(descripteur);
      }
    });
  }

  function octetsEntreeZipHumalis(entree: EntreeArchiveZip, repertoire: RepertoireZip, descripteur: number) {
    const donnees = executerLectureZipHumalis(lireDonnees(entree, repertoire.debut), descripteur);
    let octets: Uint8Array = donnees;
    if (entree.methode === 8) {
      try {
        const sortie = zlibArchives.inflateRawSync(donnees, { maxOutputLength: Math.max(1, entree.taille), info: true }) as unknown as { buffer: Buffer; engine: { bytesWritten: number } };
        if (sortie.engine.bytesWritten !== donnees.length) refuser(entree.nom, 'taille compressée réelle incohérente');
        octets = sortie.buffer;
      } catch (erreur) {
        if ((erreur as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') refuser(entree.nom, 'taille décompressée réelle incohérente');
        refuser(entree.nom, 'données deflate invalides ou de taille incohérente');
      }
    }
    return verifierDonnees(entree, octets);
  }

  function lireArchiveHumalis(archive: unknown, ligne: number) {
    return ouvrirArchiveHumalis(archive, ligne, (_descripteur, repertoire) => repertoire.entrees.map((entree) => ({
      nom: entree.nom,
      taille: entree.taille,
      tailleCompressee: entree.compresse,
      dossier: entree.dossier,
      modifieLe: entree.date,
    })));
  }

  function lireFichierArchiveHumalis(nom: unknown, archive: unknown, binaire: boolean, ligne: number) {
    return ouvrirArchiveHumalis(archive, ligne, (descripteur, repertoire) => {
      const nomNormalise = normaliserNom(String(nom));
      const entree = repertoire.entrees.find((candidate) => candidate.nom === nomNormalise);
      if (!entree || entree.dossier) refuser(String(nom), 'fichier introuvable dans l’archive');
      const donnees = octetsEntreeZipHumalis(entree, repertoire, descripteur);
      return binaire ? new Uint8Array(donnees) : new TextDecoder('utf-8', { ignoreBOM: true }).decode(donnees);
    });
  }
  return {
    avecArchiveHumalis, lirePlageZipHumalis, ouvrirArchiveHumalis, octetsEntreeZipHumalis,
    lireArchiveHumalis, lireFichierArchiveHumalis,
  };
}
