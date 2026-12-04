import { creerAccesArchiveNode } from './archives-acces.js';
import { codeLectureZip, texteDeFonction } from './archives-lecture.js';

export const IMPORTS_ARCHIVES_JS = `import * as fsArchives from 'node:fs';
import * as cheminsArchives from 'node:path';
import * as zlibArchives from 'node:zlib';
`;

const ECRITURES_ZIP_JS = `
// L’extraction prépare et vérifie les fichiers avant de les rendre visibles dans le dossier demandé.
function cheminExtractionZipHumalis(nom) {
  const parties = nom.replace(/\\/$/, '').split('/');
  if (process.platform === 'win32' && parties.some((partie) => /[<>"|?*]|[. ]$|^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:[. ]|$)/i.test(partie))) {
    refusZip(nom, 'chemin interdit sur ce système');
  }
  return parties;
}

function verifierSortieZipHumalis(racine, parties, entree) {
  let chemin = racine;
  for (let i = 0; i <= parties.length; i++) {
    if (i > 0) chemin = cheminsArchives.join(chemin, parties[i - 1]);
    const infos = fsArchives.lstatSync(chemin, { throwIfNoEntry: false });
    if (!infos) return;
    if (infos.isSymbolicLink()) refusZip(entree.nom, 'lien symbolique dans le chemin de sortie');
    if (i === parties.length && !entree.dossier) refusZip(entree.nom, 'un fichier existe déjà dans le dossier de sortie');
    if (!infos.isDirectory()) refusZip(entree.nom, 'un dossier était attendu dans le chemin de sortie');
  }
}

function verifierCheminDestinationSansLienHumalis(cheminAbsolu) {
  const racine = cheminsArchives.parse(cheminAbsolu).root;
  const segments = cheminAbsolu.slice(racine.length).split(cheminsArchives.sep).filter(Boolean);
  let courant = racine;
  for (let i = 0; i < segments.length; i++) {
    courant = cheminsArchives.join(courant, segments[i]);
    const info = fsArchives.lstatSync(courant, { throwIfNoEntry: false });
    if (!info) return;
    if (info.isSymbolicLink()) {
      if (process.platform === 'darwin' && i === 0 && (segments[0] === 'tmp' || segments[0] === 'var' || segments[0] === 'etc')) continue;
      throw new Error('le dossier de sortie doit être un dossier et non un lien symbolique ou un fichier');
    }
    if (!info.isDirectory()) throw new Error('le dossier de sortie doit être un dossier et non un lien symbolique ou un fichier');
  }
}

function extraireArchiveHumalis(archive, dossier, ligne) {
  ouvrirArchiveHumalis(archive, ligne, (descripteur, repertoire) => {
    const chemin = cheminsArchives.resolve(String(dossier));
    verifierCheminDestinationSansLienHumalis(chemin);
    let parent = cheminsArchives.dirname(chemin);
    while (!fsArchives.existsSync(parent)) parent = cheminsArchives.dirname(parent);
    const parentReel = fsArchives.realpathSync(parent);
    const racine = cheminsArchives.join(parentReel, cheminsArchives.relative(parent, chemin));
    const sortie = fsArchives.lstatSync(racine, { throwIfNoEntry: false });
    if (sortie && !sortie.isDirectory()) throw new Error('le dossier de sortie doit être un dossier et non un lien symbolique ou un fichier');
    const cibles = repertoire.entrees.map((entree) => ({ entree, parties: cheminExtractionZipHumalis(entree.nom) }));
    const vusNormalises = new Map();
    for (const { entree } of cibles) {
      const cle = entree.nom.replace(/\\/$/, '').normalize('NFC').toLowerCase();
      if (vusNormalises.has(cle)) refusZip(entree.nom, 'nom d’entrée en conflit (casse ou Unicode)');
      vusNormalises.set(cle, entree.dossier);
    }
    for (const { entree } of cibles) {
      const parts = entree.nom.replace(/\\/$/, '').normalize('NFC').toLowerCase().split('/');
      let prefixe = '';
      for (let k = 0; k + 1 < parts.length; k++) {
        prefixe = prefixe ? prefixe + '/' + parts[k] : parts[k];
        if (vusNormalises.get(prefixe) === false) refusZip(entree.nom, 'un dossier de l’entrée est déjà un fichier dans l’archive');
      }
    }
    for (const { entree, parties } of cibles) verifierSortieZipHumalis(racine, parties, entree);
    const preparation = fsArchives.mkdtempSync(cheminsArchives.join(parentReel, '.humalis-zip-'));
    const arbre = cheminsArchives.join(preparation, 'fichiers');
    fsArchives.mkdirSync(arbre);
    try {
      for (const { entree, parties } of cibles) {
        const cheminPrepare = cheminsArchives.join(arbre, ...parties);
        try {
          const octets = octetsEntreeZipHumalis(entree, repertoire, descripteur);
          if (entree.dossier) fsArchives.mkdirSync(cheminPrepare, { recursive: true });
          else {
            fsArchives.mkdirSync(cheminsArchives.dirname(cheminPrepare), { recursive: true });
            fsArchives.writeFileSync(cheminPrepare, octets, { flag: 'wx' });
          }
        } catch (erreur) {
          if (erreur.code) refusZip(entree.nom, 'le fichier ne peut pas être extrait (chemin en conflit ou écriture impossible)');
          throw erreur;
        }
      }
      if (!sortie) {
        fsArchives.mkdirSync(cheminsArchives.dirname(racine), { recursive: true });
        fsArchives.renameSync(arbre, racine);
        return;
      }
      for (const { entree, parties } of cibles) {
        verifierSortieZipHumalis(racine, parties, entree);
        const arrivee = cheminsArchives.join(racine, ...parties);
        if (entree.dossier) fsArchives.mkdirSync(arrivee, { recursive: true });
        else {
          fsArchives.mkdirSync(cheminsArchives.dirname(arrivee), { recursive: true });
          fsArchives.copyFileSync(cheminsArchives.join(arbre, ...parties), arrivee, fsArchives.constants.COPYFILE_EXCL);
        }
      }
    } finally {
      fsArchives.rmSync(preparation, { recursive: true, force: true });
    }
  });
}

function enumererSourcesZipHumalis(archive, sources, dossier) {
  const entrees = [];
  const noms = new Set();
  let total = 0;
  let tailleRepertoire = 0;
  const destination = cheminsArchives.resolve(archive);
  const aVoir = dossier
    ? fsArchives.readdirSync(sources).sort().map((nom) => [cheminsArchives.join(sources, nom), nom]).reverse()
    : sources.map((source) => [String(source), cheminsArchives.basename(String(source))]).reverse();
  while (aVoir.length) {
    const [chemin, nom] = aVoir.pop();
    if (dossier && cheminsArchives.resolve(chemin) === destination) continue;
    const infos = fsArchives.lstatSync(chemin);
    if (infos.isSymbolicLink()) continue;
    if (!infos.isFile() && !infos.isDirectory()) refusZip(nom, 'un fichier normal était attendu');
    if (!dossier && infos.isDirectory()) refusZip(nom, 'un fichier était attendu dans la liste');
    const repertoire = infos.isDirectory();
    const cheminZip = nomZip(repertoire ? nom + '/' : nom);
    const cle = cheminZip.replace(/\\/$/, '');
    if (noms.has(cle)) refusZip(nom, 'nom d’entrée en double');
    noms.add(cle);
    const nomOctets = Buffer.from(cheminZip, 'utf8');
    if (nomOctets.length > 0xffff) refusZip(nom, 'nom ZIP trop long');
    if (entrees.length >= LIMITES_ZIP.entrees) refusZip(nom, 'trop d’entrées dans l’archive ZIP');
    tailleRepertoire += 46 + nomOctets.length;
    if (tailleRepertoire > LIMITES_ZIP.repertoire) refusZip(nom, 'répertoire ZIP trop grand');
    total += repertoire ? 0 : infos.size;
    if (!repertoire && (infos.size > MAX_ENTREE_ZIP || total > LIMITES_ZIP.total)) refusZip(nom, 'taille à archiver trop grande');
    entrees.push({ nom, chemin, nomOctets, repertoire, date: infos.mtime, taille: infos.size });
    if (repertoire) {
      for (const enfant of fsArchives.readdirSync(chemin).sort().reverse()) {
        aVoir.push([cheminsArchives.join(chemin, enfant), cheminZip + enfant]);
      }
    }
  }
  return entrees;
}

function ecrireZipHumalis(descripteur, entrees) {
  const repertoire = [];
  let position = 0;
  const ecrire = (octets) => {
    let ecrits = 0;
    while (ecrits < octets.length) {
      const n = fsArchives.writeSync(descripteur, octets, ecrits, octets.length - ecrits);
      if (!n) throw new Error('écriture ZIP interrompue');
      ecrits += n;
    }
    position += octets.length;
  };
  let longueurRepertoire = 0;
  for (const entree of entrees) {
    let brut = Buffer.alloc(0);
    if (!entree.repertoire) {
      const source = fsArchives.openSync(entree.chemin, fsArchives.constants.O_RDONLY | fsArchives.constants.O_NOFOLLOW | fsArchives.constants.O_NONBLOCK);
      try {
        const infos = fsArchives.fstatSync(source);
        if (!infos.isFile() || infos.size !== entree.taille) refusZip(entree.nom, 'le fichier source a changé pendant la création de l’archive');
        brut = lirePlageZipHumalis(source, 0, infos.size);
      } finally {
        fsArchives.closeSync(source);
      }
    }
    const deflate = brut.length ? zlibArchives.deflateRawSync(brut) : brut;
    const compresser = deflate.length < brut.length && brut.length <= MAX_RAPPORT_ZIP * deflate.length;
    const donnees = compresser ? deflate : brut;
    const methode = compresser ? 8 : 0;
    const crc = zlibArchives.crc32(brut);
    const date = entree.date;
    const annee = Math.max(1980, Math.min(2107, date.getUTCFullYear()));
    const jour = ((annee - 1980) << 9) | ((date.getUTCMonth() + 1) << 5) | date.getUTCDate();
    const heure = (date.getUTCHours() << 11) | (date.getUTCMinutes() << 5) | (date.getUTCSeconds() >> 1);
    const grandePosition = position >= 0xffffffff;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(methode, 8);
    local.writeUInt16LE(heure, 10);
    local.writeUInt16LE(jour, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(donnees.length, 18);
    local.writeUInt32LE(brut.length, 22);
    local.writeUInt16LE(entree.nomOctets.length, 26);

    const central = Buffer.alloc(46 + entree.nomOctets.length + (grandePosition ? 12 : 0));
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | (grandePosition ? 45 : 20), 4);
    central.writeUInt16LE(grandePosition ? 45 : 20, 6);
    local.copy(central, 8, 6, 28);
    central.writeUInt16LE(grandePosition ? 12 : 0, 30);
    central.writeUInt32LE(entree.repertoire ? (0o040755 * 65536) | 16 : 0o100644 * 65536, 38);
    central.writeUInt32LE(grandePosition ? 0xffffffff : position, 42);
    entree.nomOctets.copy(central, 46);
    if (grandePosition) {
      const extra = 46 + entree.nomOctets.length;
      central.writeUInt16LE(1, extra);
      central.writeUInt16LE(8, extra + 2);
      central.writeBigUInt64LE(BigInt(position), extra + 4);
    }
    longueurRepertoire += central.length;
    if (longueurRepertoire > LIMITES_ZIP.repertoire) refusZip(entree.nom, 'répertoire ZIP trop grand');
    repertoire.push(central);
    ecrire(local);
    ecrire(entree.nomOctets);
    ecrire(donnees);
  }
  const positionRepertoire = position;
  for (const central of repertoire) ecrire(central);
  const zip64 = positionRepertoire >= 0xffffffff || longueurRepertoire >= 0xffffffff || entrees.length >= 0xffff;
  if (zip64) {
    const position64 = position;
    const fin64 = Buffer.alloc(56);
    fin64.writeUInt32LE(0x06064b50, 0);
    fin64.writeBigUInt64LE(44n, 4);
    fin64.writeUInt16LE(45, 12);
    fin64.writeUInt16LE(45, 14);
    fin64.writeBigUInt64LE(BigInt(entrees.length), 24);
    fin64.writeBigUInt64LE(BigInt(entrees.length), 32);
    fin64.writeBigUInt64LE(BigInt(longueurRepertoire), 40);
    fin64.writeBigUInt64LE(BigInt(positionRepertoire), 48);
    ecrire(fin64);
    const localisateur = Buffer.alloc(20);
    localisateur.writeUInt32LE(0x07064b50, 0);
    localisateur.writeBigUInt64LE(BigInt(position64), 8);
    localisateur.writeUInt32LE(1, 16);
    ecrire(localisateur);
  }
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(zip64 ? 0xffff : entrees.length, 8);
  fin.writeUInt16LE(zip64 ? 0xffff : entrees.length, 10);
  fin.writeUInt32LE(zip64 ? 0xffffffff : longueurRepertoire, 12);
  fin.writeUInt32LE(zip64 ? 0xffffffff : positionRepertoire, 16);
  ecrire(fin);
}

function creerArchiveHumalis(archive, sources, dossier, ligne) {
  avecArchiveHumalis(archive, ligne, () => {
    const destination = String(archive);
    if (dossier) {
      const infos = fsArchives.lstatSync(String(sources));
      if (!infos.isDirectory() || infos.isSymbolicLink()) refusZip(String(sources), 'un dossier normal était attendu');
    }
    const entrees = enumererSourcesZipHumalis(destination, dossier ? String(sources) : sources, dossier);
    const preparation = fsArchives.mkdtempSync(cheminsArchives.join(cheminsArchives.dirname(destination), '.humalis-zip-'));
    const temporaire = cheminsArchives.join(preparation, 'archive.zip');
    try {
      const descripteur = fsArchives.openSync(temporaire, 'wx');
      try {
        ecrireZipHumalis(descripteur, entrees);
        fsArchives.fsyncSync(descripteur);
      } finally {
        fsArchives.closeSync(descripteur);
      }
      fsArchives.renameSync(temporaire, destination);
    } finally {
      fsArchives.rmSync(preparation, { recursive: true, force: true });
    }
  });
}
`;

const GZIP_JS = `
// Les octets de gzip sont indépendants du format ZIP et peuvent être échangés avec d’autres outils.
function compresserHumalis(octets, ligne) {
  return avecArchiveHumalis('gzip', ligne, () => {
    if (!(octets instanceof Uint8Array)) throw new Error('des octets étaient attendus');
    if (octets.length > MAX_ENTREE_ZIP) throw new Error('trop d’octets à compresser');
    const donnees = zlibArchives.gzipSync(octets);
    const sortie = octets.length > MAX_RAPPORT_ZIP * donnees.length ? zlibArchives.gzipSync(octets, { level: 0 }) : donnees;
    return new Uint8Array(sortie);
  });
}

function decompresserHumalis(octets, ligne) {
  return avecArchiveHumalis('gzip', ligne, () => {
    if (!(octets instanceof Uint8Array)) throw new Error('des octets étaient attendus');
    if (octets.length > MAX_ENTREE_ZIP + 64 * 1024) throw new Error('trop d’octets gzip');
    const limite = Math.max(1, Math.min(MAX_ENTREE_ZIP, MAX_RAPPORT_ZIP * octets.length));
    try {
      const resultat = zlibArchives.gunzipSync(octets, { maxOutputLength: limite, info: true });
      if (resultat.buffer.length > MAX_RAPPORT_ZIP * resultat.engine.bytesWritten) {
        throw new Error('rapport de compression trop grand');
      }
      return new Uint8Array(resultat.buffer);
    } catch (erreur) {
      if (erreur.code === 'ERR_BUFFER_TOO_LARGE') {
        throw new Error(limite === MAX_ENTREE_ZIP ? 'taille décompressée trop grande' : 'rapport de compression trop grand');
      }
      if (erreur.code) throw new Error('données gzip invalides ou incomplètes');
      throw erreur;
    }
  });
}
`;

/** Moteur JavaScript Node du programme, ou seules lectures ZIP pour le serveur. */
export function archivesProgrammeJs(lectureSeule = false): string {
  return codeLectureZip(false) + `
const creerAccesArchiveNode = ${texteDeFonction(creerAccesArchiveNode as never)};
const {
  avecArchiveHumalis, lirePlageZipHumalis, ouvrirArchiveHumalis, octetsEntreeZipHumalis,
  lireArchiveHumalis, lireFichierArchiveHumalis,
} = creerAccesArchiveNode(lireRepertoireZip, lireDonneesZip, verifierDonneesZip, nomZip, refusZip, LIMITES_ZIP, fsArchives, zlibArchives);
` + (lectureSeule ? '' : ECRITURES_ZIP_JS + GZIP_JS);
}
