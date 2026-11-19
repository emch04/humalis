/**
 * Les fichiers des données dans la machine (« humalis lancer ») : la même API que le serveur produit
 * (src/cibles/serveur/fichiers.ts), sans disque ni seau. Les fichiers restent en mémoire, avec une limite pour tous ;
 * ils disparaissent quand la machine s'arrête. Le formulaire multipart est lu ici, sans bibliothèque : la machine n'a
 * pas de dépendance, et le corps est déjà entier (la machine ne répond qu'à cet ordinateur). Dans l'aperçu du
 * navigateur (Service Worker), un formulaire n'arrive pas jusqu'ici : seul « humalis lancer » reçoit des fichiers.
 */
import { debutDesDonnees, EXTENSIONS_ARCHIVES, indexerArchive, TYPES_DES_PAGES, type PageArchive } from '../../cibles/serveur/archives.js';
import { TYPES_AFFICHES, TYPES_DES_EXTENSIONS } from '../../cibles/serveur/fichiers.js';
import { jetonAleatoire } from './comptes.js';

/** Tous les fichiers gardés en mémoire par la machine, ensemble : 256 Mo. */
export const LIMITE_FICHIERS_MACHINE = 256 * 1024 * 1024;

export interface FichierRange {
  nom: string;
  type: string;
  taille: number;
  cle: string;
  /** Les pages d'une archive d'images (CBZ, EPUB), lues à la réception ; les réponses n'en donnent que le nombre. */
  archive?: PageArchive[];
}

export interface Formulaire {
  champs: Record<string, string>;
  fichiers: { champ: string; nom: string; octets: Buffer }[];
}

/** Un formulaire multipart déjà lu en entier ; undefined s'il est mal formé. */
export function lireFormulaire(brut: Uint8Array, typeContenu: string): Formulaire | undefined {
  const limite = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(typeContenu);
  if (!limite) return undefined;
  const corps = Buffer.from(brut.buffer, brut.byteOffset, brut.byteLength);
  const separateur = Buffer.from(`--${limite[1] ?? limite[2]}`);
  const formulaire: Formulaire = { champs: Object.create(null) as Record<string, string>, fichiers: [] };
  let position = corps.indexOf(separateur);
  if (position < 0) return undefined;
  for (;;) {
    position += separateur.length;
    // « --limite-- » : la fin du formulaire.
    if (corps.subarray(position, position + 2).toString() === '--') return formulaire;
    const debutEntetes = position + 2;
    const finEntetes = corps.indexOf('\r\n\r\n', debutEntetes);
    if (finEntetes < 0) return undefined;
    const entetes = corps.subarray(debutEntetes, finEntetes).toString('utf8');
    const suivant = corps.indexOf(Buffer.concat([Buffer.from('\r\n'), separateur]), finEntetes + 4);
    if (suivant < 0) return undefined;
    const contenu = corps.subarray(finEntetes + 4, suivant);
    const nom = /name="([^"]*)"/i.exec(entetes)?.[1];
    const fichier = /filename="([^"]*)"/i.exec(entetes)?.[1];
    if (nom === undefined) return undefined;
    if (fichier !== undefined) formulaire.fichiers.push({ champ: nom, nom: fichier, octets: Buffer.from(contenu) });
    else formulaire.champs[nom] = contenu.toString('utf8');
    position = suivant + 2;
  }
}

export const extensionDe = (nom: string) => (/\.[^./\\]+$/.exec(nom)?.[0] ?? '').toLowerCase();
export const nomPropre = (nom: string) => (nom.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 200) || 'fichier';
export const typeDeLExtension = (extension: string) => TYPES_DES_EXTENSIONS[extension] ?? 'application/octet-stream';
/** Une clé tirée au hasard (Web Crypto : la machine tourne aussi dans le navigateur). */
export const nouvelleCle = () => jetonAleatoire(18);

/** Un champ du formulaire, relu selon le type du champ de la donnée (le même relevé que le serveur produit). */
export function lireChamp(type: unknown, texte: string): unknown {
  if (type === 'nombre' && /^-?\d+(?:[.,]\d+)?$/.test(texte.trim())) return Number(texte.trim().replace(',', '.'));
  if (type === 'booleen' && ['true', 'false', 'vrai', 'faux'].includes(texte)) return texte === 'true' || texte === 'vrai';
  if (type !== null && typeof type === 'object') {
    try {
      return JSON.parse(texte);
    } catch {
      return texte;
    }
  }
  return texte;
}

/** Les en-têtes et le morceau à servir (plages comprises), comme le serveur produit. */
export function servir(fichier: FichierRange, octets: Buffer, range: string | undefined): { statut: number; entetes: Record<string, string>; octets?: Buffer } {
  const type = fichier.type;
  const entetes: Record<string, string> = {
    'content-type': type,
    'content-disposition': `${TYPES_AFFICHES.includes(type) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(nomPropre(fichier.nom))}`,
    'accept-ranges': 'bytes',
    'cache-control': 'private, no-store',
  };
  const taille = octets.length;
  const plage = /^bytes=(\d*)-(\d*)$/.exec((range ?? '').trim());
  if (!plage || (plage[1] === '' && plage[2] === '')) return { statut: 200, entetes, octets };
  let debut = 0;
  let fin = taille - 1;
  if (plage[1] === '') debut = Math.max(0, taille - Number(plage[2]));
  else {
    debut = Number(plage[1]);
    if (plage[2] !== '') fin = Math.min(Number(plage[2]), taille - 1);
  }
  if (debut > fin || debut >= taille) return { statut: 416, entetes: { 'content-range': `bytes */${taille}` } };
  return { statut: 206, entetes: { ...entetes, 'content-range': `bytes ${debut}-${fin}/${taille}` }, octets: octets.subarray(debut, fin + 1) };
}

/** Une réponse de la route telle que la page la lit : { nom, type, taille, pages, adresse }, jamais la clé. */
export function presenter(valeur: unknown, base: string, champ: string, profondeur = 0): unknown {
  if (profondeur > 4 || valeur === null || typeof valeur !== 'object') return valeur;
  if (Array.isArray(valeur)) return valeur.map((v) => presenter(v, base, champ, profondeur + 1));
  const objet = valeur as Record<string, unknown>;
  const range = objet[champ] as Partial<FichierRange> | null | undefined;
  if (range && typeof range === 'object' && 'cle' in range && objet.id !== undefined) {
    const pages = Array.isArray(range.archive) ? range.archive.length : 0;
    return { ...objet, [champ]: { nom: range.nom, type: range.type, taille: range.taille, pages, adresse: `${base}/${encodeURIComponent(String(objet.id))}/${champ}` } };
  }
  return Object.fromEntries(Object.entries(objet).map(([cle, v]) => [cle, presenter(v, base, champ, profondeur + 1)]));
}

/**
 * Des données deflate brutes décompressées, sans dépasser « maximum » octets. DecompressionStream plutôt que node:zlib :
 * la machine tourne aussi dans un navigateur.
 */
async function decompresser(octets: Uint8Array, maximum: number): Promise<Uint8Array> {
  const lecteur = new Blob([new Uint8Array(octets)]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const morceaux: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lecteur.read();
    if (done) break;
    total += value.byteLength;
    if (total > maximum) {
      await lecteur.cancel().catch(() => undefined);
      throw new Error('plus grand que prévu');
    }
    morceaux.push(value);
  }
  const sortie = new Uint8Array(total);
  let position = 0;
  for (const morceau of morceaux) {
    sortie.set(morceau, position);
    position += morceau.byteLength;
  }
  return sortie;
}

/** L'index d'une archive d'images reçue (CBZ, EPUB), comme le serveur produit ; une liste vide pour un autre fichier. */
export async function indexer(octets: Buffer, extension: string): Promise<PageArchive[]> {
  if (!EXTENSIONS_ARCHIVES.includes(extension)) return [];
  const lire = async (debut: number, fin: number) => new Uint8Array(octets.subarray(Math.max(0, debut), Math.max(0, fin + 1)));
  return indexerArchive(lire, octets.length, extension, decompresser);
}

/** GET /:id/<champ>/pages/:numero : la page n de l'archive, ses en-têtes ; 404 hors limites, comme le serveur produit. */
export async function servirPage(fichier: FichierRange, octets: Buffer, numero: string): Promise<{ statut: number; entetes: Record<string, string>; octets?: Buffer; erreur?: string }> {
  const archive = Array.isArray(fichier.archive) ? fichier.archive : [];
  const n = /^[1-9]\d{0,5}$/.test(numero) ? Number(numero) : 0;
  const page = n >= 1 && n <= archive.length ? archive[n - 1] : undefined;
  const refus = (erreur: string) => ({ statut: 404, entetes: { 'cache-control': 'no-store' }, erreur });
  if (archive.length === 0) return refus("ce fichier n'a pas de pages : seules les archives d'images (CBZ, EPUB) en ont");
  if (!page) return refus(`cette page n'existe pas : le fichier a ${archive.length} page${archive.length > 1 ? 's' : ''}`);
  const [position, compresse, taille, methode, extension] = page;
  const type = Object.hasOwn(TYPES_DES_PAGES, extension) ? TYPES_DES_PAGES[extension] : undefined;
  const debut = debutDesDonnees(new Uint8Array(octets.subarray(position, position + 30)), position);
  if (!type || debut < 0 || debut + compresse > octets.length || (methode !== 0 && methode !== 8)) return refus('cette page ne se lit pas');
  const donnees = octets.subarray(debut, debut + compresse);
  let image: Buffer;
  try {
    image = methode === 8 ? Buffer.from(await decompresser(donnees, taille)) : Buffer.from(donnees);
  } catch {
    return refus('cette page ne se lit pas');
  }
  if (image.length !== taille) return refus('cette page ne se lit pas');
  return {
    statut: 200,
    entetes: { 'content-type': type, 'content-disposition': 'inline', 'cache-control': 'private, max-age=86400, immutable', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'" },
    octets: image,
  };
}
