import {
  texteDeFonction,
  codeLectureZip, debutDesDonneesZip, lireDonneesZip, lireRepertoireZip, MAX_ENTREE_ZIP,
  verifierDonneesZip, type PlageZip,
} from '../commun/archives-lecture.js';

/** Une page : où commence son en-tête local, sa taille compressée, sa taille, sa méthode (0 ou 8), son extension, et la borne haute de son entrée. */
export type PageArchive = [position: number, compresse: number, taille: number, methode: number, extension: string, borne?: number];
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
    // Une image : ni dossier, ni __MACOSX, ni fichier caché ; une extension d'image connue (sans découper tout le chemin).
    const estImage = (nom = '') =>
      !nom.endsWith('/')
      && IMAGES.includes(extensionDe(nom))
      && !nom.startsWith('.')
      && !nom.includes('/.')
      && !nom.startsWith('__MACOSX/')
      && !nom.includes('/__MACOSX/');
    const images = entrees.filter((entree) => !entree.dossier && estImage(entree.nom));

    // L'ordre naturel : dossier par dossier, les nombres comme des nombres (2 avant 10), sans tenir compte de la casse.
    // Chaque segment de chemin n'est découpé qu'une seule fois (mis en cache) : des milliers d'entrées aux longs chemins
    // ne recalculent jamais d'expression régulière pendant le tri.
    const exempleJeton = [{ chiffre: true, brut: '', nu: '' }].slice(0, 0);
    const cacheParties = new Map([['', exempleJeton]]);
    cacheParties.clear();
    const decouperPartie = (partie = '') => {
      const deja = cacheParties.get(partie);
      if (deja) return deja;
      const morceaux = (partie.toLowerCase().match(/\d+|\D+/g) ?? []).map((u) => {
        const chiffre = u.charCodeAt(0) >= 48 && u.charCodeAt(0) <= 57;
        return { chiffre, brut: u, nu: chiffre ? u.replace(/^0+(?=\d)/, '') : '' };
      });
      cacheParties.set(partie, morceaux);
      return morceaux;
    };
    const comparerJetons = (x = exempleJeton, y = exempleJeton) => {
      const n = Math.min(x.length, y.length);
      for (let i = 0; i < n; i++) {
        const u = x[i]!;
        const v = y[i]!;
        if (u.brut === v.brut) continue;
        if (u.chiffre && v.chiffre) {
          if (u.nu.length !== v.nu.length) return u.nu.length - v.nu.length;
          if (u.nu !== v.nu) return u.nu < v.nu ? -1 : 1;
          if (u.brut.length !== v.brut.length) return v.brut.length - u.brut.length;
          continue;
        }
        return u.brut < v.brut ? -1 : 1;
      }
      return x.length - y.length;
    };
    const listeVide = [exempleJeton].slice(0, 0);
    const cacheDossiers = new Map([['', listeVide]]);
    cacheDossiers.clear();
    const decouperDossier = (dossier = '') => {
      if (dossier === '') return listeVide;
      const deja = cacheDossiers.get(dossier);
      if (deja) return deja;
      const parties = dossier.split('/').map((p) => decouperPartie(p));
      cacheDossiers.set(dossier, parties);
      return parties;
    };
    if (images.length >= 256) await new Promise((suite) => { setTimeout(suite, 0); });
    const preparees = images.map((entree) => {
      const nom = entree.nom;
      const barre = nom.lastIndexOf('/');
      const dossier = barre < 0 ? '' : nom.slice(0, barre);
      const fichier = barre < 0 ? nom : nom.slice(barre + 1);
      return {
        entree,
        nom,
        dossier,
        amont: decouperDossier(dossier),
        dernier: decouperPartie(fichier),
      };
    });
    let ordre = preparees.sort((a, b) => {
      if (a.dossier === b.dossier) {
        const o = comparerJetons(a.dernier, b.dernier);
        if (o !== 0) return o;
        return a.nom < b.nom ? -1 : a.nom > b.nom ? 1 : 0;
      }
      const na = a.amont.length + 1;
      const nb = b.amont.length + 1;
      const n = Math.min(na, nb);
      for (let i = 0; i < n; i++) {
        const pa = i < a.amont.length ? a.amont[i]! : a.dernier;
        const pb = i < b.amont.length ? b.amont[i]! : b.dernier;
        if (pa === pb) continue;
        const o = comparerJetons(pa, pb);
        if (o !== 0) return o;
      }
      if (na !== nb) return na - nb;
      return a.nom < b.nom ? -1 : a.nom > b.nom ? 1 : 0;
    }).map((x) => x.entree);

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
    const positions = [...new Set(entrees.map((e) => e.position))].sort((a, b) => a - b);
    const borneApres = new Map([[0, debut]]);
    borneApres.clear();
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i]!;
      const suivante = i + 1 < positions.length ? positions[i + 1]! : debut;
      borneApres.set(p, Math.min(debut, suivante));
    }
    return ordre.map((entree): PageArchive => [entree.position, entree.compresse, entree.taille, entree.methode, extensionDe(entree.nom), borneApres.get(entree.position) ?? debut]);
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
    if (longueur >= 65536) await new Promise((suite) => { setTimeout(suite, 0); });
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
export type PageArchive = [position: number, compresse: number, taille: number, methode: number, extension: string, borne?: number];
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
