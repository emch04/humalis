/**
 * Les pages d'une archive d'images (« fichier : fichier accepte ".cbz", ".epub" … ») : à la réception, l'index lu dans
 * le répertoire central du zip, sans tout décompresser ; puis chaque page servie seule, lue à sa place dans l'archive.
 *
 * Le serveur produit et la machine exécutent les mêmes fonctions : elles sont autonomes (rien d'importé, aucune
 * annotation dont dépendent leurs variables) et le serveur produit les reçoit par toString, avec leurs signatures.
 * Lire un morceau du fichier et décompresser un morceau sont donnés par l'appelant (node:zlib sur le serveur,
 * DecompressionStream dans la machine, qui tourne aussi dans un navigateur).
 *
 * Contre une archive piégée : 10 000 entrées au plus, une page de 50 Mo au plus une fois décompressée, un rapport de
 * compression de 200 pour 1 au plus, les méthodes « stockée » et « deflate » seulement, aucune entrée chiffrée. Le nom
 * d'une entrée ne sert qu'à trier : rien n'est jamais écrit sur le disque d'après lui. Une archive illisible ou
 * piégée n'a pas de pages (une liste vide), et le fichier reste téléchargeable.
 */

/** Une page : où commence son en-tête local, sa taille compressée, sa taille, sa méthode (0 ou 8), son extension. */
export type PageArchive = [position: number, compresse: number, taille: number, methode: number, extension: string];
/** Les octets [debut, fin] (fin incluse) du fichier. */
export type LirePlage = (debut: number, fin: number) => Promise<Uint8Array>;
/** Des données deflate brutes décompressées ; échoue au-delà de « maximum » octets. */
export type Decompresser = (octets: Uint8Array, maximum: number) => Promise<Uint8Array>;
type IndexerArchive = (lire: LirePlage, taille: number, extension: string, decompresser: Decompresser) => Promise<PageArchive[]>;
type DebutDesDonnees = (entete: Uint8Array, position: number) => number;

/** Les extensions dont le serveur lit les pages. */
export const EXTENSIONS_ARCHIVES = ['.cbz', '.epub'];
/** Les types servis pour une page, par extension. */
export const TYPES_DES_PAGES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' };

/** L'index d'une archive : ses pages dans l'ordre de lecture ; une liste vide si elle est illisible ou piégée. */
export const indexerArchive: IndexerArchive = async (lire, taille, extension, decompresser) => {
  const IMAGES = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];
  const MAX_ENTREES = 10_000;
  const MAX_PAGE = 50 * 1024 * 1024;
  const MAX_RAPPORT = 200;
  const MAX_REPERTOIRE = 16 * 1024 * 1024;
  const MAX_TEXTE = 4 * 1024 * 1024;
  const MAX_TEXTES = 64 * 1024 * 1024;
  if (extension !== '.cbz' && extension !== '.epub') return [];
  if (!Number.isSafeInteger(taille) || taille < 22) return [];
  // Un nombre de 64 bits (zip64), lu en deux moitiés : au-delà de 2^53, l'archive est refusée.
  const grand = (bas = 0, haut = 0) => {
    const nombre = bas + haut * 0x1_0000_0000;
    if (!Number.isSafeInteger(nombre)) throw new Error('nombre trop grand');
    return nombre;
  };
  const extensionDe = (nom = '') => {
    const dernier = nom.slice(nom.lastIndexOf('/') + 1);
    const point = dernier.lastIndexOf('.');
    return point > 0 ? dernier.slice(point).toLowerCase() : '';
  };
  try {
    // La fin du répertoire central : dans les 22 derniers octets, ou avant un commentaire de 64 Ko au plus.
    const finLue = Math.min(taille, 22 + 0xffff);
    const queue = await lire(taille - finLue, taille - 1);
    const q = new DataView(queue.buffer, queue.byteOffset, queue.byteLength);
    let fin = -1;
    for (let i = queue.length - 22; i >= 0; i--) {
      if (q.getUint32(i, true) === 0x06054b50 && i + 22 + q.getUint16(i + 20, true) <= queue.length) {
        fin = i;
        break;
      }
    }
    if (fin < 0) return [];
    let nombre = q.getUint16(fin + 10, true);
    let tailleRepertoire = q.getUint32(fin + 12, true);
    let debutRepertoire = q.getUint32(fin + 16, true);
    if (nombre === 0xffff || tailleRepertoire === 0xffffffff || debutRepertoire === 0xffffffff) {
      // zip64 : le localisateur juste avant, puis la fin zip64 du répertoire.
      if (fin < 20 || q.getUint32(fin - 20, true) !== 0x07064b50) return [];
      const position64 = grand(q.getUint32(fin - 12, true), q.getUint32(fin - 8, true));
      if (position64 + 56 > taille) return [];
      const octets64 = await lire(position64, position64 + 55);
      const fin64 = new DataView(octets64.buffer, octets64.byteOffset, octets64.byteLength);
      if (fin64.getUint32(0, true) !== 0x06064b50) return [];
      nombre = grand(fin64.getUint32(32, true), fin64.getUint32(36, true));
      tailleRepertoire = grand(fin64.getUint32(40, true), fin64.getUint32(44, true));
      debutRepertoire = grand(fin64.getUint32(48, true), fin64.getUint32(52, true));
    }
    if (nombre === 0 || nombre > MAX_ENTREES || tailleRepertoire > MAX_REPERTOIRE || tailleRepertoire < 46 * nombre || debutRepertoire + tailleRepertoire > taille) return [];
    const repertoire = await lire(debutRepertoire, debutRepertoire + tailleRepertoire - 1);
    const r = new DataView(repertoire.buffer, repertoire.byteOffset, repertoire.byteLength);
    const texte = new TextDecoder('utf-8');
    const entrees = [{ nom: '', drapeaux: 0, methode: 0, compresse: 0, taille: 0, position: 0 }].slice(1);
    let p = 0;
    for (let k = 0; k < nombre; k++) {
      if (p + 46 > repertoire.length || r.getUint32(p, true) !== 0x02014b50) return [];
      const longueurNom = r.getUint16(p + 28, true);
      const longueurExtra = r.getUint16(p + 30, true);
      const longueurCommentaire = r.getUint16(p + 32, true);
      if (p + 46 + longueurNom + longueurExtra > repertoire.length) return [];
      const entree = {
        nom: texte.decode(repertoire.subarray(p + 46, p + 46 + longueurNom)).replaceAll('\\', '/'),
        drapeaux: r.getUint16(p + 8, true),
        methode: r.getUint16(p + 10, true),
        compresse: r.getUint32(p + 20, true),
        taille: r.getUint32(p + 24, true),
        position: r.getUint32(p + 42, true),
      };
      // zip64 : les tailles et la position qui débordent sont dans le champ extra 0x0001, dans cet ordre.
      if (entree.taille === 0xffffffff || entree.compresse === 0xffffffff || entree.position === 0xffffffff) {
        let e = p + 46 + longueurNom;
        const finExtra = e + longueurExtra;
        while (e + 4 <= finExtra && r.getUint16(e, true) !== 1) e += 4 + r.getUint16(e + 2, true);
        if (e + 4 > finExtra) return [];
        let champ = e + 4;
        const finChamp = champ + r.getUint16(e + 2, true);
        if (finChamp > finExtra) return [];
        const suivant = () => {
          if (champ + 8 > finChamp) throw new Error('champ zip64 trop court');
          champ += 8;
          return grand(r.getUint32(champ - 8, true), r.getUint32(champ - 4, true));
        };
        if (entree.taille === 0xffffffff) entree.taille = suivant();
        if (entree.compresse === 0xffffffff) entree.compresse = suivant();
        if (entree.position === 0xffffffff) entree.position = suivant();
      }
      entrees.push(entree);
      p += 46 + longueurNom + longueurExtra + longueurCommentaire;
    }

    // Une image : ni dossier, ni __MACOSX, ni fichier caché ; une extension d'image connue.
    const estImage = (nom = '') => !nom.endsWith('/') && nom.split('/').every((partie) => partie !== '__MACOSX' && !partie.startsWith('.')) && IMAGES.includes(extensionDe(nom));
    // Une entrée qu'on accepte de lire : sinon toute l'archive est refusée (piégée, ou faite d'une façon qu'on ne lit pas).
    const verifier = (entree = entrees[0]!, maximum = 0) => {
      if ((entree.drapeaux & 1) !== 0) throw new Error('entrée chiffrée');
      if (entree.methode !== 0 && entree.methode !== 8) throw new Error('méthode de compression inconnue');
      if (entree.taille > maximum) throw new Error('entrée trop grande');
      if (entree.methode === 0 && entree.compresse !== entree.taille) throw new Error('taille stockée incohérente');
      if (entree.methode === 8 && entree.taille > MAX_RAPPORT * Math.max(entree.compresse, 1)) throw new Error('rapport de compression trop grand');
      if (entree.position + 30 + entree.compresse > debutRepertoire) throw new Error('entrée hors de l’archive');
    };
    const images = entrees.filter((entree) => estImage(entree.nom));
    for (const image of images) verifier(image, MAX_PAGE);

    // L'ordre naturel : dossier par dossier, les nombres comme des nombres (2 avant 10), sans tenir compte de la casse.
    const morceaux = (nom = '') => nom.toLowerCase().match(/\d+|\D+/g) ?? [];
    const comparerParties = (a = '', b = '') => {
      const x = morceaux(a);
      const y = morceaux(b);
      for (let i = 0; i < Math.min(x.length, y.length); i++) {
        const u = x[i]!;
        const v = y[i]!;
        if (u === v) continue;
        if (/^\d/.test(u) && /^\d/.test(v)) {
          const nu = u.replace(/^0+(?=\d)/, '');
          const nv = v.replace(/^0+(?=\d)/, '');
          if (nu.length !== nv.length) return nu.length - nv.length;
          if (nu !== nv) return nu < nv ? -1 : 1;
          if (u.length !== v.length) return v.length - u.length;
          continue;
        }
        return u < v ? -1 : 1;
      }
      return x.length - y.length;
    };
    const comparer = (a = '', b = '') => {
      const x = a.split('/');
      const y = b.split('/');
      for (let i = 0; i < Math.min(x.length, y.length); i++) {
        // Un fichier et un dossier au même niveau : le dossier d'abord n'est pas sûr, on compare les noms.
        const ordre = comparerParties(x[i], y[i]);
        if (ordre !== 0) return ordre;
      }
      if (x.length !== y.length) return x.length - y.length;
      return a < b ? -1 : a > b ? 1 : 0;
    };
    let ordre = [...images].sort((a, b) => comparer(a.nom, b.nom));

    if (extension === '.epub') {
      // L'ordre de lecture d'un EPUB : le conteneur donne le paquet, le paquet donne la « spine », chaque page XHTML
      // donne ses images. Si quelque chose manque, l'ordre naturel reste.
      try {
        const parNom = new Map(entrees.map((entree) => [entree.nom, entree]));
        let lus = 0;
        const lireTexte = async (nom = '') => {
          const entree = parNom.get(nom);
          if (!entree) return undefined;
          verifier(entree, MAX_TEXTE);
          lus += entree.taille;
          if (lus > MAX_TEXTES) throw new Error('trop de pages à lire');
          const entete = await lire(entree.position, entree.position + 29);
          const e = new DataView(entete.buffer, entete.byteOffset, entete.byteLength);
          if (entete.length < 30 || e.getUint32(0, true) !== 0x04034b50) throw new Error('en-tête local absent');
          const debut = entree.position + 30 + e.getUint16(26, true) + e.getUint16(28, true);
          if (debut + entree.compresse > debutRepertoire) throw new Error('entrée hors de l’archive');
          const donnees = entree.compresse === 0 ? new Uint8Array(0) : await lire(debut, debut + entree.compresse - 1);
          const octets = entree.methode === 8 ? await decompresser(donnees, entree.taille) : donnees;
          if (octets.length !== entree.taille) throw new Error('taille incohérente');
          return texte.decode(octets);
        };
        const attribut = (balise = '', nom = '') => {
          const trouve = new RegExp('\\s' + nom.replace(':', '\\:') + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(balise);
          if (!trouve) return undefined;
          return (trouve[1] ?? trouve[2] ?? '').replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_tout, code: string) => {
            const nommes = new Map([['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"]]);
            if (code[0] !== '#') return nommes.get(code.toLowerCase()) ?? '';
            const point = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
            return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : '';
          });
        };
        // Une adresse relative (« ../images/1.jpg », « page%201.jpg ») devient le nom d'une entrée.
        const resoudre = (dossier = '', adresse = '') => {
          let chemin = adresse.replace(/[#?].*$/, '');
          try {
            chemin = decodeURIComponent(chemin);
          } catch {
            // Laissée telle quelle.
          }
          if (/^[a-z][a-z0-9+.-]*:/i.test(chemin)) return undefined;
          const parties = (chemin.startsWith('/') ? '' : dossier).split('/').filter(Boolean);
          for (const partie of chemin.split('/')) {
            if (partie === '..') parties.pop();
            else if (partie !== '.' && partie !== '') parties.push(partie);
          }
          return parties.join('/');
        };
        const dossierDe = (nom = '') => nom.slice(0, nom.lastIndexOf('/') + 1);
        const conteneur = await lireTexte('META-INF/container.xml');
        const balisePaquet = conteneur?.match(/<(?:\w+:)?rootfile\b[^>]*>/i)?.[0];
        const cheminPaquet = balisePaquet ? attribut(balisePaquet, 'full-path') : undefined;
        const nomPaquet = cheminPaquet ? resoudre('', cheminPaquet) : undefined;
        const paquet = nomPaquet ? await lireTexte(nomPaquet) : undefined;
        if (paquet && nomPaquet) {
          const manifeste = new Map<string, { nom: string; type: string }>();
          for (const balise of paquet.match(/<(?:\w+:)?item\b[^>]*>/gi) ?? []) {
            const id = attribut(balise, 'id');
            const adresse = attribut(balise, 'href');
            const nom = adresse ? resoudre(dossierDe(nomPaquet), adresse) : undefined;
            if (id && nom) manifeste.set(id, { nom, type: (attribut(balise, 'media-type') ?? '').toLowerCase() });
          }
          const lecture = [{ nom: '', drapeaux: 0, methode: 0, compresse: 0, taille: 0, position: 0 }].slice(1);
          const vues = new Set<string>();
          const ajouter = (nom = '') => {
            const entree = parNom.get(nom);
            if (entree && !vues.has(nom) && estImage(nom)) {
              vues.add(nom);
              lecture.push(entree);
            }
          };
          for (const balise of paquet.match(/<(?:\w+:)?itemref\b[^>]*>/gi) ?? []) {
            const element = manifeste.get(attribut(balise, 'idref') ?? '');
            if (!element) continue;
            if (estImage(element.nom)) {
              ajouter(element.nom);
              continue;
            }
            if (!element.type.includes('html') && !/\.x?html?$/i.test(element.nom)) continue;
            const page = await lireTexte(element.nom);
            for (const image of page?.match(/<(?:\w+:)?(?:img|image)\b[^>]*>/gi) ?? []) {
              const adresse = attribut(image, 'src') ?? attribut(image, 'xlink:href') ?? attribut(image, 'href');
              const nom = adresse ? resoudre(dossierDe(element.nom), adresse) : undefined;
              if (nom) ajouter(nom);
            }
          }
          if (lecture.length > 0) ordre = lecture;
        }
      } catch {
        // Le paquet ou une page ne se lit pas : l'ordre naturel reste.
      }
    }
    return ordre.map((entree): PageArchive => [entree.position, entree.compresse, entree.taille, entree.methode, extensionDe(entree.nom)]);
  } catch {
    return [];
  }
};

/** Où commencent les données d'une page, d'après ses 30 octets d'en-tête local ; -1 si l'en-tête n'y est pas. */
export const debutDesDonnees: DebutDesDonnees = (entete, position) => {
  if (entete.length < 30) return -1;
  const vue = new DataView(entete.buffer, entete.byteOffset, entete.byteLength);
  if (vue.getUint32(0, true) !== 0x04034b50) return -1;
  return position + 30 + vue.getUint16(26, true) + vue.getUint16(28, true);
};

/** src/humalis/archives.ts du serveur produit : les mêmes fonctions, avec leurs signatures, sans import du compilateur. */
export function codeArchives(): string {
  return `// Produit par Humalis : les pages d'une archive d'images (CBZ, EPUB), lues sans tout décompresser.
// Contre une archive piégée : 10 000 entrées au plus, 50 Mo au plus par page décompressée, un rapport de compression de
// 200 pour 1 au plus, les méthodes « stockée » et « deflate » seulement. Le nom d'une entrée ne sert qu'à trier.

/** Une page : où commence son en-tête local, sa taille compressée, sa taille, sa méthode (0 ou 8), son extension. */
export type PageArchive = [position: number, compresse: number, taille: number, methode: number, extension: string];
/** Les octets [debut, fin] (fin incluse) du fichier. */
export type LirePlage = (debut: number, fin: number) => Promise<Uint8Array>;
/** Des données deflate brutes décompressées ; échoue au-delà de « maximum » octets. */
export type Decompresser = (octets: Uint8Array, maximum: number) => Promise<Uint8Array>;
type IndexerArchive = (lire: LirePlage, taille: number, extension: string, decompresser: Decompresser) => Promise<PageArchive[]>;
type DebutDesDonnees = (entete: Uint8Array, position: number) => number;

/** Les extensions dont le serveur lit les pages. */
export const EXTENSIONS_ARCHIVES = ${JSON.stringify(EXTENSIONS_ARCHIVES)};
/** Les types servis pour une page, par extension. */
export const TYPES_DES_PAGES: Record<string, string> = ${JSON.stringify(TYPES_DES_PAGES)};

/** L'index d'une archive : ses pages dans l'ordre de lecture ; une liste vide si elle est illisible ou piégée. */
export const indexerArchive: IndexerArchive = ${indexerArchive.toString()};

/** Où commencent les données d'une page, d'après ses 30 octets d'en-tête local ; -1 si l'en-tête n'y est pas. */
export const debutDesDonnees: DebutDesDonnees = ${debutDesDonnees.toString()};
`;
}
