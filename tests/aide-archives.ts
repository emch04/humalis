/**
 * Des archives zip (CBZ, EPUB) fabriquées dans les tests, octet par octet : entrées stockées ou compressées (deflate),
 * descripteur de données, zip64, méthode ou taille annoncée trompeuses. La fonction est autonome (rien d'importé) :
 * les scénarios des serveurs produits la reprennent telle quelle (fabriquerZip.toString()), avec node:zlib.
 */
export interface EntreeZip {
  nom: string;
  octets: Uint8Array | string;
  /** 0 : stockée ; 8 : deflate (par défaut). */
  methode?: number;
  /** Les drapeaux de l'entrée (1 : chiffrée ; 8 : descripteur de données). */
  drapeaux?: number;
  /** Une taille décompressée annoncée qui ment (archive piégée). */
  tailleAnnoncee?: number;
  /** Une méthode annoncée qui ment (9, 12…), les octets restant ceux de « methode ». */
  methodeAnnoncee?: number;
}

export interface OutilsZip {
  crc32(octets: Uint8Array): number;
  deflateRawSync(octets: Uint8Array): Uint8Array;
}

export function fabriquerZip(entrees: EntreeZip[], zlib: OutilsZip, options: { zip64?: boolean } = {}): Buffer {
  const morceaux: Buffer[] = [];
  const central: Buffer[] = [];
  let position = 0;
  for (const entree of entrees) {
    const nom = Buffer.from(entree.nom, 'utf8');
    const brut = typeof entree.octets === 'string' ? Buffer.from(entree.octets, 'utf8') : Buffer.from(entree.octets);
    const methode = entree.methode ?? 8;
    const donnees = methode === 8 ? Buffer.from(zlib.deflateRawSync(brut)) : brut;
    const crc = zlib.crc32(brut) >>> 0;
    const drapeaux = (entree.drapeaux ?? 0) | 0x800;
    const descripteur = (drapeaux & 8) !== 0;
    const taille = entree.tailleAnnoncee ?? brut.length;
    const methodeEcrite = entree.methodeAnnoncee ?? methode;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(drapeaux, 6);
    local.writeUInt16LE(methodeEcrite, 8);
    local.writeUInt32LE(descripteur ? 0 : crc, 14);
    local.writeUInt32LE(descripteur ? 0 : donnees.length, 18);
    local.writeUInt32LE(descripteur ? 0 : taille, 22);
    local.writeUInt16LE(nom.length, 26);
    // Un champ « extra » local que le répertoire central n'a pas : le début des données se lit dans l'en-tête local.
    const extraLocal = Buffer.from([0xfe, 0xca, 4, 0, 1, 2, 3, 4]);
    local.writeUInt16LE(extraLocal.length, 28);
    const debut = position;
    morceaux.push(local, nom, extraLocal, donnees);
    position += local.length + nom.length + extraLocal.length + donnees.length;
    if (descripteur) {
      const fin = Buffer.alloc(16);
      fin.writeUInt32LE(0x08074b50, 0);
      fin.writeUInt32LE(crc, 4);
      fin.writeUInt32LE(donnees.length, 8);
      fin.writeUInt32LE(taille, 12);
      morceaux.push(fin);
      position += fin.length;
    }
    const entete = Buffer.alloc(46);
    entete.writeUInt32LE(0x02014b50, 0);
    entete.writeUInt16LE(options.zip64 ? 45 : 20, 4);
    entete.writeUInt16LE(options.zip64 ? 45 : 20, 6);
    entete.writeUInt16LE(drapeaux, 8);
    entete.writeUInt16LE(methodeEcrite, 10);
    entete.writeUInt32LE(crc, 16);
    let extra = Buffer.alloc(0);
    if (options.zip64) {
      entete.writeUInt32LE(0xffffffff, 20);
      entete.writeUInt32LE(0xffffffff, 24);
      entete.writeUInt32LE(0xffffffff, 42);
      extra = Buffer.alloc(4 + 24);
      extra.writeUInt16LE(1, 0);
      extra.writeUInt16LE(24, 2);
      extra.writeBigUInt64LE(BigInt(taille), 4);
      extra.writeBigUInt64LE(BigInt(donnees.length), 12);
      extra.writeBigUInt64LE(BigInt(debut), 20);
    } else {
      entete.writeUInt32LE(donnees.length, 20);
      entete.writeUInt32LE(taille, 24);
      entete.writeUInt32LE(debut, 42);
    }
    entete.writeUInt16LE(nom.length, 28);
    entete.writeUInt16LE(extra.length, 30);
    central.push(entete, nom, extra);
  }
  const repertoire = Buffer.concat(central);
  const debutRepertoire = position;
  const fin: Buffer[] = [repertoire];
  if (options.zip64) {
    const fin64 = Buffer.alloc(56);
    fin64.writeUInt32LE(0x06064b50, 0);
    fin64.writeBigUInt64LE(44n, 4);
    fin64.writeUInt16LE(45, 12);
    fin64.writeUInt16LE(45, 14);
    fin64.writeBigUInt64LE(BigInt(entrees.length), 24);
    fin64.writeBigUInt64LE(BigInt(entrees.length), 32);
    fin64.writeBigUInt64LE(BigInt(repertoire.length), 40);
    fin64.writeBigUInt64LE(BigInt(debutRepertoire), 48);
    const localisateur = Buffer.alloc(20);
    localisateur.writeUInt32LE(0x07064b50, 0);
    localisateur.writeBigUInt64LE(BigInt(debutRepertoire + repertoire.length), 8);
    localisateur.writeUInt32LE(1, 16);
    fin.push(fin64, localisateur);
  }
  const fin32 = Buffer.alloc(22);
  fin32.writeUInt32LE(0x06054b50, 0);
  fin32.writeUInt16LE(options.zip64 ? 0xffff : Math.min(entrees.length, 0xffff), 8);
  fin32.writeUInt16LE(options.zip64 ? 0xffff : Math.min(entrees.length, 0xffff), 10);
  fin32.writeUInt32LE(options.zip64 ? 0xffffffff : repertoire.length, 12);
  fin32.writeUInt32LE(options.zip64 ? 0xffffffff : debutRepertoire, 16);
  fin.push(fin32);
  return Buffer.concat([...morceaux, ...fin]);
}

/** Des octets d'image d'essai, différents pour chaque page (le contenu n'est jamais décodé, seul l'ordre compte). */
export const imageDEssai = (nom: string, taille = 200): Buffer => Buffer.from(`${nom}:`.padEnd(taille, String.fromCharCode(65 + (nom.length % 26))));

/** Un EPUB d'images : le conteneur, le paquet (manifest et spine), une page XHTML par image, dans l'ordre donné. */
export function entreesEpub(ordre: string[]): EntreeZip[] {
  const pages = ordre.map((image, i) => ({ id: `p${i + 1}`, fichier: `pages/p${i + 1}.xhtml`, image }));
  return [
    { nom: 'mimetype', octets: 'application/epub+zip', methode: 0 },
    { nom: 'META-INF/container.xml', octets: '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/paquet.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
    {
      nom: 'OEBPS/paquet.opf',
      octets: `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><manifest>${pages.map((p) => `<item id="${p.id}" href="${p.fichier}" media-type="application/xhtml+xml"/>`).join('')}${ordre.map((image, i) => `<item id="i${i}" href="${image}" media-type="image/jpeg"/>`).join('')}</manifest><spine>${pages.map((p) => `<itemref idref="${p.id}"/>`).join('')}</spine></package>`,
    },
    // Les images rangées dans l'ordre des noms, pas dans celui de la lecture.
    ...[...ordre].sort().map((image) => ({ nom: `OEBPS/${image}`, octets: imageDEssai(image) })),
    ...pages.map((p, i) => ({
      nom: `OEBPS/${p.fichier}`,
      octets: i % 2 === 0 ? `<html xmlns="http://www.w3.org/1999/xhtml"><body><img src="../${p.image}" alt="Page"/></body></html>` : `<html xmlns="http://www.w3.org/1999/xhtml"><body><svg xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="../${p.image.replace(/ /g, '%20')}"/></svg></body></html>`,
    })),
  ];
}
