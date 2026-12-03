import {
  texteDeFonction,
  codeLectureZip, debutDesDonneesZip, lireDonneesZip, lireRepertoireZip, MAX_ENTREE_ZIP,
  verifierDonneesZip, type PlageZip,
} from '../commun/archives-lecture.js';

/** Une page : où commence son en-tête local, sa taille compressée, sa taille, sa méthode (0 ou 8), son extension. */
export type PageArchive = [position: number, compresse: number, taille: number, methode: number, extension: string];
/** Les octets [debut, fin] (fin incluse) du fichier. */
export type LirePlage = (debut: number, fin: number) => Promise<Uint8Array>;
/** Des données deflate brutes décompressées ; échoue au-delà de « maximum » octets. */
export type Decompresser = (octets: Uint8Array, maximum: number) => Promise<Uint8Array>;
type IndexerArchive = (lire: LirePlage, taille: number, extension: string, decompresser: Decompresser) => Promise<PageArchive[]>;
type LecteurCommun = <T>(etapes: Generator<PlageZip, T, Uint8Array>, lire: LirePlage) => Promise<T>;
type FabriqueIndexeur = (
  lireRepertoire: typeof lireRepertoireZip,
  lireDonnees: typeof lireDonneesZip,
  verifierDonnees: typeof verifierDonneesZip,
  lireZip: LecteurCommun,
  maximum: number,
) => IndexerArchive;

/** Les extensions dont le serveur lit les pages. */
export const EXTENSIONS_ARCHIVES = ['.cbz', '.epub'];
/** Les types servis pour une page, par extension. */
export const TYPES_DES_PAGES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif', '.avif': 'image/avif' };

/** L’index d’un CBZ ou d’un EPUB reprend le lecteur commun. Un ZIP illisible n’a pas de pages. */
const creerIndexeur: FabriqueIndexeur = (lireRepertoire, lireDonnees, verifierDonnees, lireZip, maximum) => async (lire, taille, extension, decompresser) => {
  const IMAGES = ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif'];
  const MAX_TEXTE = 4 * 1024 * 1024;
  const MAX_TEXTES = 64 * 1024 * 1024;
  if (extension !== '.cbz' && extension !== '.epub') return [];
  const extensionDe = (nom = '') => {
    const dernier = nom.slice(nom.lastIndexOf('/') + 1);
    const point = dernier.lastIndexOf('.');
    return point > 0 ? dernier.slice(point).toLowerCase() : '';
  };
  try {
    const { entrees, debut } = await lireZip(lireRepertoire(taille, {
      entrees: 10_000, repertoire: 16 * 1024 * 1024, parEntree: maximum, total: Infinity,
    }), lire);
    const texte = new TextDecoder('utf-8');
    // Une image : ni dossier, ni __MACOSX, ni fichier caché ; une extension d'image connue.
    const estImage = (nom = '') => !nom.endsWith('/') && nom.split('/').every((partie) => partie !== '__MACOSX' && !partie.startsWith('.')) && IMAGES.includes(extensionDe(nom));
    const images = entrees.filter((entree) => !entree.dossier && estImage(entree.nom));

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
          if (entree.dossier || entree.taille > MAX_TEXTE) throw new Error('page EPUB trop grande ou absente');
          lus += entree.taille;
          if (lus > MAX_TEXTES) throw new Error('trop de pages à lire');
          const donnees = await lireZip(lireDonnees(entree, debut), lire);
          const octets = entree.methode === 8 ? await decompresser(donnees, entree.taille) : donnees;
          return texte.decode(verifierDonnees(entree, octets));
        };
        // Les balises « <nom …> » d'un texte XML ou XHTML, préfixe permis (« opf:item »), lues d'un seul passage. Une
        // expression régulière comme « <item\b[^>]*> » revient en arrière : des milliers de balises jamais fermées
        // la faisaient tourner des minutes, pendant la réception de l'envoi.
        const balises = (texte = '', noms = ['']) => {
          const trouvees = noms.slice(0, 0);
          let fin = -1;
          for (let place = texte.indexOf('<'); place >= 0; place = texte.indexOf('<', place + 1)) {
            if (place > fin) {
              fin = texte.indexOf('>', place);
              if (fin < 0) break;
            }
            let bout = place + 1;
            while (bout < fin && /[\w:.-]/.test(texte.charAt(bout))) bout++;
            const nom = texte.slice(place + 1, bout).toLowerCase();
            if (!noms.includes(nom.slice(nom.lastIndexOf(':') + 1)) || !/[\s/>]/.test(texte.charAt(bout))) continue;
            trouvees.push(texte.slice(place, fin + 1));
            place = fin;
          }
          return trouvees;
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
          // Sans expression qui revient en arrière : la partie avant le premier « # » ou « ? ».
          const coupe = adresse.search(/[#?]/);
          let chemin = coupe < 0 ? adresse : adresse.slice(0, coupe);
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
        const balisePaquet = balises(conteneur, ['rootfile'])[0];
        const cheminPaquet = balisePaquet ? attribut(balisePaquet, 'full-path') : undefined;
        const nomPaquet = cheminPaquet ? resoudre('', cheminPaquet) : undefined;
        const paquet = nomPaquet ? await lireTexte(nomPaquet) : undefined;
        if (paquet && nomPaquet) {
          const manifeste = new Map<string, { nom: string; type: string }>();
          for (const balise of balises(paquet, ['item'])) {
            const id = attribut(balise, 'id');
            const adresse = attribut(balise, 'href');
            const nom = adresse ? resoudre(dossierDe(nomPaquet), adresse) : undefined;
            if (id && nom) manifeste.set(id, { nom, type: (attribut(balise, 'media-type') ?? '').toLowerCase() });
          }
          const lecture = entrees.slice(0, 0);
          const vues = new Set<string>();
          const ajouter = (nom = '') => {
            const entree = parNom.get(nom);
            if (entree && !entree.dossier && !vues.has(nom) && estImage(nom)) {
              vues.add(nom);
              lecture.push(entree);
            }
          };
          for (const balise of balises(paquet, ['itemref'])) {
            const element = manifeste.get(attribut(balise, 'idref') ?? '');
            if (!element) continue;
            if (estImage(element.nom)) {
              ajouter(element.nom);
              continue;
            }
            if (!element.type.includes('html') && !/\.x?html?$/i.test(element.nom)) continue;
            const page = await lireTexte(element.nom);
            for (const image of balises(page, ['img', 'image'])) {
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

const lireZipAsync: LecteurCommun = async (etapes, lire) => {
  let etape = etapes.next();
  while (!etape.done) {
    const [debut, longueur] = etape.value;
    const octets = longueur ? await lire(debut, debut + longueur - 1) : new Uint8Array();
    if (octets.length !== longueur) throw new Error('plage ZIP incomplète');
    etape = etapes.next(octets);
  }
  return etape.value;
};

export const indexerArchive = creerIndexeur(lireRepertoireZip, lireDonneesZip, verifierDonneesZip, lireZipAsync, MAX_ENTREE_ZIP);
export const debutDesDonnees = debutDesDonneesZip;

/** Le serveur produit reçoit le même lecteur, avec les signatures TypeScript du raccord EPUB. */
export function codeArchives(): string {
  return `// Produit par Humalis : les pages d’un CBZ ou d’un EPUB, lues par plages d’octets.
${codeLectureZip(true)}
export type PageArchive = [position: number, compresse: number, taille: number, methode: number, extension: string];
export type LirePlage = (debut: number, fin: number) => Promise<Uint8Array>;
export type Decompresser = (octets: Uint8Array, maximum: number) => Promise<Uint8Array>;
type IndexerArchive = (lire: LirePlage, taille: number, extension: string, decompresser: Decompresser) => Promise<PageArchive[]>;
type LecteurCommun = <T>(etapes: Generator<PlageZip, T, Uint8Array>, lire: LirePlage) => Promise<T>;
type FabriqueIndexeur = (lireRepertoire: LireRepertoireZip, lireDonnees: LireDonneesZip, verifierDonnees: VerifierDonneesZip, lireZip: LecteurCommun, maximum: number) => IndexerArchive;
type DebutDesDonnees = DebutDesDonneesZip;

export const EXTENSIONS_ARCHIVES = ${JSON.stringify(EXTENSIONS_ARCHIVES)};
export const TYPES_DES_PAGES: Record<string, string> = ${JSON.stringify(TYPES_DES_PAGES)};
const lireZipAsync: LecteurCommun = ${texteDeFonction(lireZipAsync as never, true)};
const creerIndexeur: FabriqueIndexeur = ${texteDeFonction(creerIndexeur as never, true)};
export const indexerArchive: IndexerArchive = creerIndexeur(lireRepertoireZip, lireDonneesZip, verifierDonneesZip, lireZipAsync, MAX_ENTREE_ZIP);
export const debutDesDonnees: DebutDesDonnees = debutDesDonneesZip;
`;
}
