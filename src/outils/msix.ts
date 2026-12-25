/**
 * Le paquet .msix du Microsoft Store, écrit à la main (le compilateur n'a aucune dépendance) et sur n'importe quel système.
 *
 * C'est une archive ZIP, avec trois fichiers à la fin :
 *   - AppxManifest.xml : ce qu'est l'application ;
 *   - AppxBlockMap.xml : l'empreinte SHA-256 de chaque bloc de 64 Kio de chaque fichier ;
 *   - [Content_Types].xml : le type de chaque extension.
 *
 * Rien n'est compressé : le .exe publié l'est déjà. Le paquet n'est pas signé : le magasin le signe après son contrôle.
 */
import { createHash } from 'node:crypto';
import { crc32 } from 'node:zlib';

const BLOC = 65536;
const MANIFESTE = 'AppxManifest.xml';
const CARTE = 'AppxBlockMap.xml';
const TYPES = '[Content_Types].xml';
/** Au-delà, le ZIP demande des champs plus larges ; le magasin admet 25 Gio, une application Humalis n'en approche pas. */
const TAILLE_MAX = 0xffffffff;

const TYPES_CONNUS: Record<string, string> = {
  exe: 'application/x-msdownload', dll: 'application/x-msdownload', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  json: 'application/json', txt: 'text/plain', csv: 'text/csv', html: 'text/html', xml: 'text/xml',
};
const TYPE_INCONNU = 'application/octet-stream';
const TYPE_MANIFESTE = 'application/vnd.ms-appx.manifest+xml';

export const echapperXml = (t: string): string => t.replace(/[\x00-\x1f\x7f]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Le nom dans l'archive : les espaces, les signes et les accents en « %XX », comme le font les outils de Microsoft. */
const nomArchive = (nom: string): string => encodeURI(nom).replace(/[!#$&'()+,;=@[\]^`{}]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

const RESERVES = new Set([MANIFESTE, CARTE, TYPES, 'AppxSignature.p7x'].map((n) => n.toLowerCase()));

function verifierNom(nom: string): void {
  const bas = nom.toLowerCase();
  if (RESERVES.has(bas) || bas.startsWith('appxmetadata/') || bas.startsWith('microsoft.system.package.metadata/')) throw new Error(`Le nom « ${nom} » est réservé au paquet lui-même : renommez ce fichier.`);
  const valable = nom.split('/').every((partie) => partie !== '' && !/[\x00-\x1f"*:<>?|\\]/.test(partie) && !/[. ]$/.test(partie) && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(partie));
  if (!valable) throw new Error(`Le nom « ${nom} » n'est pas un nom de fichier que Windows accepte : renommez ce fichier.`);
}

/** L'en-tête d'un fichier dans l'archive, et sa ligne dans le répertoire de fin. La date est fixe : même contenu, même paquet. */
function enTetes(nom: string, contenu: Uint8Array, position: number): { local: Buffer; central: Buffer } {
  const n = Buffer.from(nom, 'latin1');
  const commun = Buffer.alloc(26);
  commun.writeUInt16LE(20, 0); // version 2.0 pour lire
  commun.writeUInt16LE(0x5a21, 8); // 1er janvier 2025
  commun.writeUInt32LE(crc32(contenu) >>> 0, 10);
  commun.writeUInt32LE(contenu.length, 14);
  commun.writeUInt32LE(contenu.length, 18);
  commun.writeUInt16LE(n.length, 22);
  const fin = Buffer.alloc(14);
  fin.writeUInt32LE(position, 10);
  return {
    local: Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), commun, n]),
    central: Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 45, 0]), commun, fin, n]),
  };
}

/** La fin de l'archive, au format ZIP64 comme dans les paquets de Microsoft. */
function finArchive(nombre: number, debut: number, taille: number): Buffer {
  const b = Buffer.alloc(56 + 20 + 22);
  b.writeUInt32LE(0x06064b50, 0);
  b.writeBigUInt64LE(44n, 4);
  b.writeUInt16LE(45, 12);
  b.writeUInt16LE(45, 14);
  b.writeBigUInt64LE(BigInt(nombre), 24);
  b.writeBigUInt64LE(BigInt(nombre), 32);
  b.writeBigUInt64LE(BigInt(taille), 40);
  b.writeBigUInt64LE(BigInt(debut), 48);
  b.writeUInt32LE(0x07064b50, 56);
  b.writeBigUInt64LE(BigInt(debut + taille), 64);
  b.writeUInt32LE(1, 72);
  b.writeUInt32LE(0x06054b50, 76);
  b.fill(0xff, 84, 96);
  return b;
}

/** Le paquet complet : le manifeste rempli, et les fichiers de l'application par leur nom (« images/logo.png »). */
export function ecrireMsix(manifeste: string, fichiers: ReadonlyMap<string, Uint8Array>): Buffer {
  const vus = new Set<string>();
  for (const nom of fichiers.keys()) {
    verifierNom(nom);
    if (vus.has(nom.toLowerCase())) throw new Error(`Le fichier « ${nom} » est là deux fois : Windows ne distingue pas les majuscules.`);
    vus.add(nom.toLowerCase());
  }
  const morceaux: Uint8Array[] = [];
  const repertoire: Buffer[] = [];
  let position = 0;
  /** Range un fichier dans l'archive et rend la taille de son en-tête. */
  const ranger = (nom: string, contenu: Uint8Array): number => {
    if (position + contenu.length > TAILLE_MAX) throw new Error('Le paquet dépasse 4 Gio : allégez les images, les sons ou les modèles de l\'application.');
    const { local, central } = enTetes(nom, contenu, position);
    morceaux.push(local, contenu);
    repertoire.push(central);
    position += local.length + contenu.length;
    return local.length;
  };

  const carte: string[] = [];
  const types = new Map<string, string>([['xml', TYPE_MANIFESTE]]);
  const particuliers: string[] = [];
  for (const [nom, contenu] of [...fichiers, [MANIFESTE, Buffer.from(manifeste, 'utf8')] as const]) {
    const archive = nomArchive(nom);
    const entete = ranger(archive, contenu);
    let blocs = '';
    for (let i = 0; i < contenu.length; i += BLOC) blocs += `<Block Hash="${createHash('sha256').update(contenu.subarray(i, i + BLOC)).digest('base64')}"/>`;
    carte.push(`<File Name="${echapperXml(nom.replace(/\//g, '\\'))}" Size="${contenu.length}" LfhSize="${entete}"${blocs ? `>${blocs}</File>` : '/>'}`);
    const extension = /\.([^./]+)$/.exec(archive)?.[1]?.toLowerCase();
    const type = nom === MANIFESTE ? TYPE_MANIFESTE : TYPES_CONNUS[extension ?? ''] ?? TYPE_INCONNU;
    if (extension !== undefined && !types.has(extension)) types.set(extension, type);
    else if (extension === undefined || types.get(extension) !== type) particuliers.push(`<Override PartName="/${echapperXml(archive)}" ContentType="${type}"/>`);
  }
  const entete = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n';
  ranger(CARTE, Buffer.from(`${entete}<BlockMap xmlns="http://schemas.microsoft.com/appx/2010/blockmap" HashMethod="http://www.w3.org/2001/04/xmlenc#sha256">${carte.join('')}</BlockMap>`));
  particuliers.push(`<Override PartName="/${CARTE}" ContentType="application/vnd.ms-appx.blockmap+xml"/>`);
  ranger(TYPES, Buffer.from(`${entete}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${[...types].map(([e, t]) => `<Default Extension="${echapperXml(e)}" ContentType="${t}"/>`).join('')}${particuliers.join('')}</Types>`));

  const taille = repertoire.reduce((s, b) => s + b.length, 0);
  return Buffer.concat([...morceaux, ...repertoire, finArchive(repertoire.length, position, taille)]);
}
