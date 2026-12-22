/**
 * Les médias dans la représentation intermédiaire : ce
 * qu'une image sait d'elle-même, et la liste des fichiers locaux qu'un
 * programme emploie (pour que la commande les lise et les recopie).
 */
import { contenuBinaire } from '../cibles/binaire.js';
import type { Element, Expression, Style } from '../parser/ast.js';
import { normaliser } from '../lexer/motsCles.js';
import { aUnApercu, extensionsAcceptees, famillesAcceptees, FAMILLES_FICHIER } from '../analyse/fichiers.js';
import type { ChoixFichier } from '../parser/ast.js';
import type { Application, ChoixFichierRI, ImageRI, NoeudVue, Valeur } from './types.js';
import { mediasDesJeux } from './jeux.js';

/** Les réglages d'une image qui ne sont pas des classes CSS. */
export const REGLAGES_IMAGE = new Set(['description', 'decoratif', 'prioritaire', 'proportions', 'zoom']);

const reglage = (styles: Style[], nom: string) => styles.find((s) => normaliser(s.propriete) === nom);

/** Un texte écrit entre guillemets, sans {variable} ; sinon undefined. */
function texteSimple(expression: Expression): string | undefined {
  return expression.type === 'Chaine' && expression.parties.every((p) => p.type === 'texte') ? expression.parties.map((p) => p.valeur).join('') : undefined;
}

/** Vrai pour un fichier écrit à côté du fichier Humalis : ni une adresse, ni un chemin absolu, ni des données. */
export const estFichierLocal = (chemin: string): boolean => !/^([a-z][a-z0-9+.-]*:|\/)/i.test(chemin.trim());

/** Ce qu'une image sait d'elle-même : description, fichier local, proportions, priorité. */
export function imageDe(element: Element, valeur: (e: Expression) => Valeur): ImageRI {
  const description = reglage(element.styles, 'description');
  const proportions = reglage(element.styles, 'proportions');
  const fichier = texteSimple(element.contenu);
  const image: ImageRI = {};
  if (description && !reglage(element.styles, 'decoratif')) {
    image.description = valeur(description.texte ?? { type: 'Chaine', parties: description.parties ?? [{ type: 'texte', valeur: description.valeur }], ligne: element.ligne });
  }
  if (fichier !== undefined && estFichierLocal(fichier)) image.locale = fichier;
  if (proportions) {
    const [largeur, hauteur] = proportions.valeur.split(':').map(Number);
    image.proportions = [largeur, hauteur];
  }
  if (reglage(element.styles, 'prioritaire')) image.prioritaire = true;
  if (reglage(element.styles, 'zoom')) image.zoom = true;
  return image;
}

/**
 * « image ("./clair.svg" si theme est clair sinon "./sombre.svg") » : une image par fichier écrit, sous la condition. Chacune est
 * alors une image comme les autres : recopiée dans le projet, à ses dimensions. Sans fichier écrit, la valeur reste telle quelle.
 */
export function imageAuChoix(noeud: Extract<NoeudVue, { type: 'element' }>): NoeudVue[] {
  const fichierDe = (v: Valeur): string | undefined => (v.type === 'texte' && v.parties.every((p) => 'texte' in p) ? v.parties.map((p) => ('texte' in p ? p.texte : '')).join('') : undefined);
  const enEcrit = (v: Valeur): boolean => {
    if (v.type === 'choix') return enEcrit(v.alors) || enEcrit(v.sinon);
    const fichier = fichierDe(v);
    return fichier !== undefined && estFichierLocal(fichier);
  };
  const deplier = (v: Valeur): NoeudVue => {
    if (v.type === 'choix') return { type: 'condition', test: v.test, alors: [deplier(v.alors)], sinon: [deplier(v.sinon)], ligne: noeud.ligne };
    const fichier = fichierDe(v);
    return { ...noeud, contenu: v, image: { ...noeud.image, ...(fichier !== undefined && estFichierLocal(fichier) ? { locale: fichier } : {}) } };
  };
  return noeud.contenu.type === 'choix' && enEcrit(noeud.contenu) ? [deplier(noeud.contenu)] : [noeud];
}

/** Un fichier local employé par le programme : une image ou un son. */
export interface MediaLocal {
  chemin: string;
  genre: 'image' | 'audio' | 'video';
  ligne: number;
}

/** Les fichiers locaux de toutes les pages, composants, en-tête et pied, chacun une fois. */
export function mediasLocaux(application: Application): MediaLocal[] {
  const vus = new Map<string, MediaLocal>();
  const parcourir = (noeuds: NoeudVue[]) => {
    for (const n of noeuds) {
      if (n.type === 'element' && n.image?.locale !== undefined && !vus.has(n.image.locale)) vus.set(n.image.locale, { chemin: n.image.locale, genre: 'image', ligne: n.ligne });
      // Un son écrit entre guillemets, à côté du fichier Humalis : recopié lui aussi.
      if (n.type === 'widget' && (n.genre === 'audio' || n.genre === 'video') && n.contenu.type === 'texte' && n.contenu.parties.every((p) => 'texte' in p)) {
        const chemin = n.contenu.parties.map((p) => ('texte' in p ? p.texte : '')).join('');
        if (estFichierLocal(chemin) && !vus.has(chemin)) vus.set(chemin, { chemin, genre: n.genre, ligne: n.ligne });
      }
      if (n.type === 'condition') {
        parcourir(n.alors);
        parcourir(n.sinon);
      } else if (n.type === 'repetition' || n.type === 'bloc' || n.type === 'formulaire' || n.type === 'fenetre') {
        parcourir(n.corps);
      }
    }
  };
  for (const ecran of [...application.ecrans, ...application.composants]) parcourir(ecran.vue);
  for (const d of [application.disposition?.entete, application.disposition?.pied, application.disposition?.barre, application.ouverture]) if (d) parcourir(d.ecran.vue);
  // Les images des scènes et les sons des jeux (src/ri/jeux.ts).
  for (const m of mediasDesJeux([...application.ecrans, ...application.composants])) if (!vus.has(m.chemin)) vus.set(m.chemin, m);
  // Les images des jeux de tuiles des cartes de Tiled (src/ri/tuiles.ts), lues par la commande avant les médias.
  for (const carte of Object.values(application.cartesTuiles ?? {})) for (const j of carte.jeux) if (!vus.has(j.image)) vus.set(j.image, { chemin: j.image, genre: 'image', ligne: 0 });
  return [...vus.values()];
}

/**
 * Le chemin de la copie dans le projet produit, relatif au dossier des
 * images (« salle.jpg », « plats/moambe.jpg ») : le chemin écrit, sans « ./ » ni
 * « images/ » au début, car le dossier produit s'appelle déjà ainsi.
 * Un chemin qui remonte (« ../ ») garde seulement le nom du fichier.
 */
export function nomDeLaCopie(chemin: string): string {
  const propre = chemin.replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/^images\//, '');
  return propre.split('/').some((m) => m === '..' || m === '') ? propre.split('/').pop()! : propre;
}

/**
 * Le nom du conteneur d'un décor : le fichier lui-même sans décalage, sinon un nom à lui par place
 * (« village.hscene » posé à 100, 0, -50 → « village.decale_100_0_-50.hscene »), fait de lettres, chiffres, « . », « _ »
 * et « - » seulement (le nom d'une ressource sur Apple, Android et Windows).
 */
export function fichierDuDecor(fichier: string, decalage: readonly [number, number, number] | undefined): string {
  if (!decalage || decalage.every((n) => n === 0)) return fichier;
  const nombre = (n: number) => String(Math.round(n * 1000) / 1000);
  const base = fichier.replace(/\.hscene$/i, '');
  return `${base}.decale_${decalage.map(nombre).join('_')}.hscene`;
}

/** Ce que la commande a lu d'un fichier local : sa taille, et les dimensions d'une image quand elles se lisent. */
export interface InfoMedia {
  octets: number;
  largeur?: number;
  hauteur?: number;
  /** Le fichier lui-même, en base 64, quand la commande l'a lu : il est recopié dans le projet produit. */
  contenu?: string;
  /** Une image (par défaut) ou un son : chacun a son dossier dans le projet produit. */
  genre?: 'image' | 'audio' | 'video' | 'police' | 'modele' | 'ciel' | 'terrain' | 'morceau' | 'navigation' | 'etalonnage' | 'lumiere';
  /** Lu dans un « utiliser dossier "…" » : recopié au même chemin, qu'une page l'emploie ou non. */
  dossier?: true;
}

/** Ce que « utiliser dossier » recopie : les médias seulement, reconnus à leur extension. */
const MEDIAS_DU_DOSSIER: Record<string, 'image' | 'audio' | 'video' | 'police'> = {
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', avif: 'image', svg: 'image', ico: 'image', ktx2: 'image',
  mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', aac: 'audio', flac: 'audio', opus: 'audio',
  mp4: 'video', webm: 'video', mov: 'video', m4v: 'video',
  woff2: 'police', woff: 'police', ttf: 'police', otf: 'police',
};
/** Le plafond d'un dossier recopié : au-delà, le site et les applications deviennent lourds à livrer. */
export const PLAFOND_DOSSIER = { fichiers: 2000, octets: 200 * 1024 * 1024 };

/** « ./images/a.jpg » devient « images/a.jpg » : le chemin du fichier depuis le dossier du programme. */
export const cheminPropre = (chemin: string): string => chemin.replace(/\\/g, '/').replace(/^(\.\/)+/, '').replace(/\/{2,}/g, '/');

const enBase64 = (octets: Uint8Array): string => {
  let texte = '';
  for (let i = 0; i < octets.length; i += 0x8000) texte += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(texte);
};

/**
 * « utiliser dossier "./images" » : les médias du dossier (et de ses sous-dossiers), lus par la commande ou par
 * la machine. `lister` donne les fichiers du dossier, relatifs à lui (undefined : il n'existe pas) ; `lire`, les
 * octets d'un fichier relatif au programme. Les autres fichiers (texte, fichiers cachés) ne sont pas recopiés.
 */
export function lireDossiersMedias(
  application: Application,
  lister: (dossier: string) => string[] | undefined,
  lire: (chemin: string) => Uint8Array | undefined,
): { medias: Map<string, InfoMedia>; erreurs: { ligne: number; message: string }[]; lus: string[] } {
  const medias = new Map<string, InfoMedia>();
  const erreurs: { ligne: number; message: string }[] = [];
  const lus: string[] = [];
  for (const { chemin, ligne } of application.dossiersMedias ?? []) {
    const fichiers = lister(chemin);
    if (fichiers === undefined) {
      erreurs.push({ ligne, message: `le dossier « ${chemin} » est introuvable (il est cherché à côté du programme).` });
      continue;
    }
    const base = cheminPropre(chemin).replace(/\/$/, '');
    let nombre = 0;
    let total = 0;
    for (const relatif of [...fichiers].sort()) {
      const morceaux = cheminPropre(relatif).split('/');
      if (morceaux.some((m) => m.startsWith('.') || m === '')) continue;
      const genre = MEDIAS_DU_DOSSIER[(/\.([a-z0-9]+)$/i.exec(relatif)?.[1] ?? '').toLowerCase()];
      if (!genre) continue;
      const complet = base === '' ? morceaux.join('/') : `${base}/${morceaux.join('/')}`;
      const octets = lire(complet);
      if (octets === undefined) continue;
      nombre++;
      total += octets.length;
      if (nombre > PLAFOND_DOSSIER.fichiers || total > PLAFOND_DOSSIER.octets) {
        erreurs.push({ ligne, message: `le dossier « ${chemin} » a plus de ${PLAFOND_DOSSIER.fichiers} médias ou plus de ${PLAFOND_DOSSIER.octets / (1024 * 1024)} Mo : c'est trop lourd à livrer avec le site et les applications. Gardez dans ce dossier les fichiers que les pages montrent, et servez les autres depuis un serveur.` });
        break;
      }
      lus.push(complet);
      if (!medias.has(complet)) medias.set(complet, { octets: octets.length, genre, dossier: true, contenu: enBase64(octets) });
    }
  }
  return { medias, erreurs, lus };
}

/** Les copies des fichiers lus dans un « utiliser dossier » : au même chemin, sous `prefixe` (« public/ » ou rien). */
export function copiesDesDossiers(medias: Map<string, InfoMedia> | undefined, prefixe: string): Map<string, string> {
  const copies = new Map<string, string>();
  for (const [chemin, info] of medias ?? []) if (info.dossier && info.contenu !== undefined) copies.set(`${prefixe}${cheminPropre(chemin)}`, contenuBinaire(info.contenu));
  return copies;
}

/** Les copies des images locales dans le projet produit, dans `dossier` (« public/images/ », « images/ », « assets/images/ »). */
export function copiesDesMedias(medias: Map<string, InfoMedia> | undefined, dossier: string, genre: 'image' | 'audio' | 'video' | 'modele' | 'ciel' | 'terrain' | 'morceau' | 'navigation' | 'etalonnage' | 'lumiere' = 'image'): Map<string, string> {
  const copies = new Map<string, string>();
  const suffixe = genre === 'modele' ? '.hmod' : genre === 'ciel' ? '.hciel' : genre === 'terrain' ? '.hterr' : genre === 'etalonnage' ? '.hlut' : '';
  // Un modèle 3d (.hmod), un ciel panoramique (.hciel), un terrain (.hterr), un morceau (.hscene) ou une carte navigable
  // (.hnav, déjà nommée ainsi) est converti à la compilation.
  for (const [chemin, info] of medias ?? []) if (info.contenu !== undefined && !info.dossier && (info.genre ?? 'image') === genre) copies.set(`${dossier}${nomDeLaCopie(chemin)}${suffixe}`, contenuBinaire(info.contenu));
  return copies;
}

/** Le choix d'un fichier tel que les cibles l'écrivent : les types MIME de chaque famille demandée. */
export function choixFichierDe(choix: ChoixFichier): ChoixFichierRI {
  return {
    variable: choix.variable,
    familles: [
      ...famillesAcceptees(choix).map((nom) => ({ nom, mime: FAMILLES_FICHIER[nom].mime })),
      // « accepte ".cbz", ".cbr" » : une famille de plus, reconnue au nom du fichier.
      ...(extensionsAcceptees(choix).length > 0 ? [{ nom: 'extensions', mime: [], extensions: extensionsAcceptees(choix) }] : []),
    ],
    ...(choix.octets !== undefined ? { octets: choix.octets } : {}),
    plusieurs: choix.plusieurs === true,
    apercu: aUnApercu(choix),
  };
}
