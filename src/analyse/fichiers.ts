/**
 * Les vérifications du choix et de l'envoi d'un fichier.
 *
 * Règle d'honnêteté : Humalis ne « sécurise » jamais un fichier. Le type et
 * la taille choisis ici sont un confort (un message tout de suite, sans
 * attendre le réseau) ; la vérification qui compte est celle du serveur.
 */
import type { ChoixFichier, Element, EnvoiFichier, Instruction } from '../parser/ast.js';
import { NOMBRE, TEXTE, estConnu, decrireType, listeDe, type TypeValeur } from './types.js';
import { proposerNom } from './suggestions.js';
import { cheminSource, regleDeRoute, routeDeSource, verifierNomsDansLAdresse, type InfoSource } from './sources.js';
import { texteSimple, type Signaler } from './ecran.js';

/** Ce que « accepte … » permet : les types MIME écrits dans la page, et si on peut afficher un aperçu. */
export interface FamilleFichier {
  mime: string[];
  /** Un aperçu (`photo.apercu`) existe pour des images, des sons et des vidéos. */
  apercu: boolean;
  /** La phrase du refus : « Ce fichier n'est pas une image. » */
  refus: string;
}

/** La liste fermée de « accepte » : pas de types MIME à connaître. Le SVG n'est pas une « image » : il peut contenir du script. */
export const FAMILLES_FICHIER: Record<string, FamilleFichier> = {
  images: { mime: ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/avif'], apercu: true, refus: "n'est pas une image" },
  audio: { mime: ['audio/mpeg', 'audio/ogg', 'audio/wav', 'audio/mp4', 'audio/aac', 'audio/flac', 'audio/webm'], apercu: true, refus: "n'est pas un son" },
  videos: { mime: ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'], apercu: true, refus: "n'est pas une vidéo" },
  pdf: { mime: ['application/pdf'], apercu: false, refus: "n'est pas un PDF" },
  documents: {
    mime: [
      'text/plain',
      'text/csv',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.oasis.opendocument.text',
      'application/vnd.oasis.opendocument.spreadsheet',
    ],
    apercu: false,
    refus: "n'est pas un document",
  },
};

const SINGULIERS: Record<string, string> = { image: 'images', photo: 'images', photos: 'images', son: 'audio', video: 'videos', document: 'documents' };

/** Le nom de la famille (« image » donne « images »), ou undefined. */
export const familleDe = (mot: string): string | undefined => {
  const nom = SINGULIERS[mot] ?? mot;
  return nom in FAMILLES_FICHIER ? nom : undefined;
};

/** Le type d'un fichier choisi : une fiche de cinq champs, ou une liste avec « plusieurs ». */
export function typeFichierChoisi(plusieurs: boolean | undefined): TypeValeur {
  const fiche: TypeValeur = {
    genre: 'fiche',
    champs: [
      { nom: 'nom', type: TEXTE },
      { nom: 'taille', type: NOMBRE },
      { nom: 'type', type: TEXTE },
      { nom: 'apercu', type: TEXTE },
      // Le type exact (« image/png ») ; « type » n'est que la famille (« image »).
      { nom: 'mime', type: TEXTE },
    ],
  };
  return plusieurs ? listeDe(fiche) : fiche;
}

/** Un fichier choisi, pris ou enregistré dans la page : son contenu se lit (« en base64 de piece »). */
export const estFichierChoisi = (type: TypeValeur | undefined): boolean =>
  type?.genre === 'fiche' && type.modele === undefined && type.champs.length === 5 && ['nom', 'taille', 'type', 'apercu', 'mime'].every((nom) => type.champs.some((c) => c.nom === nom));

/** Un champ « fichier » d'une donnée du serveur, tel que la page le lit : la clé de rangement ne sort jamais. */
export const TYPE_FICHIER_DU_SERVEUR: TypeValeur = {
  genre: 'fiche',
  champs: [
    { nom: 'nom', type: TEXTE },
    { nom: 'type', type: TEXTE },
    { nom: 'taille', type: NOMBRE },
    // Les pages d'une archive d'images (CBZ, EPUB), servies une à une sous « adresse/pages/n » ; 0 pour un autre fichier.
    { nom: 'pages', type: NOMBRE },
    { nom: 'adresse', type: TEXTE },
  ],
};

/** « 8,2 Mo », « 340 Ko » : pour les messages du compilateur. */
export function ecrireTaille(octets: number): string {
  if (octets >= 1024 * 1024) return `${(octets / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
  if (octets >= 1024) return `${Math.round(octets / 1024).toLocaleString('fr-FR')} Ko`;
  return `${octets} octets`;
}

/** Les choix de fichier de la page, par variable. */
export type FichiersDeLaPage = Map<string, { choix: ChoixFichier; ligne: number }>;

/** « fichier "Choisir" dans photo … » : le libellé, les types acceptés et la taille. */
export function verifierChoixFichier(element: Element, s: Signaler): void {
  const choix = element.fichier!;
  const libelle = texteSimple(element.contenu);
  if (libelle !== undefined && libelle.trim() === '') {
    s.erreur('le libellé du choix de fichier est vide : écrivez ce que la personne lit sur le bouton, par exemple fichier "Choisir une photo" dans photo.', element.ligne);
  }
  verifierAccepte(choix, element.ligne, s);
  // Une pièce jointe d'une discussion : tout type, servi par le serveur en simple téléchargement.
  if (choix.accepte.length === 0 && !choix.extensions?.length && !/^hd_/.test(choix.variable)) {
    s.avertissement("sans « accepte », tout fichier peut être choisi : le serveur doit vérifier le type. Écrivez par exemple accepte images ou accepte pdf.", element.ligne);
  }
}

/**
 * « accepte images ou pdf », « accepte ".cbz" » et « maximum 5 Mo » : les mêmes règles pour le choix d'un fichier dans
 * une page et pour un champ « fichier » d'une donnée du serveur.
 */
export function verifierAccepte(choix: { accepte: string[]; extensions?: string[]; octets?: number }, ligne: number, s: Pick<Signaler, 'erreur'>): void {
  const connus = Object.keys(FAMILLES_FICHIER);
  for (const mot of choix.accepte) {
    if (mot === 'svg') {
      s.erreur("le SVG n'est pas accepté : un fichier SVG peut contenir du script, ce n'est pas une « image » pour « accepte ». Acceptez images (PNG, JPEG, WebP, GIF, AVIF).", ligne);
    } else if (!familleDe(mot)) {
      s.erreur(`« ${mot} » n'est pas un type de fichier connu. Types possibles : ${connus.join(', ')}.${proposerNom(mot, connus)}`, ligne);
    }
  }
  for (const ecrite of choix.extensions ?? []) {
    const extension = ecrite.trim().toLowerCase();
    if (!/^\.[a-z0-9]{1,10}$/.test(extension)) {
      s.erreur(`« ${ecrite} » n'est pas une extension : écrivez-la avec son point, par exemple ".cbz".`, ligne);
    } else if (EXTENSIONS_REFUSEES.has(extension)) {
      s.erreur(`l'extension « ${extension} » n'est pas acceptée : un tel fichier peut contenir du script.`, ligne);
    }
  }
  if (choix.octets !== undefined && choix.octets <= 0) s.erreur('la taille maximale est positive : maximum 5 Mo.', ligne);
}

/** Les extensions qu'un navigateur exécuterait si le fichier était servi tel quel : jamais acceptées. */
const EXTENSIONS_REFUSEES = new Set(['.svg', '.svgz', '.html', '.htm', '.xhtml', '.xml', '.js', '.mjs']);

/** « accepte ".cbz", ".CBR" » : les extensions valables, en minuscules, sans doublon. */
export const extensionsAcceptees = (choix: ChoixFichier): string[] =>
  [...new Set((choix.extensions ?? []).map((e) => e.trim().toLowerCase()).filter((e) => /^\.[a-z0-9]{1,10}$/.test(e) && !EXTENSIONS_REFUSEES.has(e)))];

/** Les familles connues de « accepte », sans doublon. */
export const famillesAcceptees = (choix: ChoixFichier): string[] => [...new Set(choix.accepte.map(familleDe).filter((f): f is string => f !== undefined))];

/** Faux pour un choix dont on sait qu'il n'a pas d'aperçu (« un PDF n'a pas d'aperçu »). */
export function aUnApercu(choix: ChoixFichier): boolean {
  const familles = famillesAcceptees(choix);
  // Des extensions au choix (« .cbz ») : un fichier qu'on ne sait pas montrer.
  if (familles.length === 0) return extensionsAcceptees(choix).length === 0;
  return familles.some((f) => FAMILLES_FICHIER[f].apercu);
}

/** Ce que l'analyse de la page donne à l'envoi pour juger. */
export interface ContexteEnvoi {
  fichiers: FichiersDeLaPage;
  /** Les variables remplies par une capture (« photo dans », « enregistrer audio dans »…) : ce sont aussi des fichiers. */
  captures: Set<string>;
  sources: Map<string, InfoSource>;
  /** Le type d'une variable de la page (undefined : elle n'existe pas). */
  typeDe(nom: string, ligne: number): TypeValeur | undefined;
  /** Le fichier a un serveur avec des routes : un envoi sans source vise l'une d'elles. */
  serveurDuProjet?: boolean;
}

/** Les phrases d'un refus qui reviennent (aussi dans le catalogue d'erreurs du site). */
export const SANS_PACK_DE_TELEVERSEMENT =
  'ce fichier n’a pas de serveur pour recevoir l’envoi : déclarez un serveur dont une donnée a un champ fichier (fichier : fichier accepte pdf avec maximum 20 Mo) et sa route, ou envoyez le fichier à une source déclarée : envoyer fichier … vers "…" de la source "…".';

/** « envoyer fichier photo vers "route" de la source "x" … », ou vers une route du serveur du projet. */
/**
 * Rend la méthode de l'envoi quand ce n'est pas POST : la route d'une source dit « modifier … » (PATCH) ou « modifier … par
 * remplacement » (PUT). Une route qui dit « creer … » reçoit le fichier en POST.
 */
export function verifierEnvoiFichier(envoi: EnvoiFichier, contexte: ContexteEnvoi, s: Signaler): 'PATCH' | 'PUT' | undefined {
  let methode: 'PATCH' | 'PUT' | undefined;
  const { ligne } = envoi;
  const choisi = contexte.fichiers.get(envoi.variable);
  if (!choisi && !contexte.captures.has(envoi.variable)) {
    const noms = [...contexte.fichiers.keys()];
    s.erreur(
      noms.length === 0
        ? `« ${envoi.variable} » n'est pas un fichier choisi : la page n'a aucun choix de fichier. Écrivez fichier "Choisir une photo" dans ${envoi.variable}, puis envoyer fichier ${envoi.variable} vers …`
        : `« ${envoi.variable} » n'est pas un fichier choisi. Fichiers choisis dans cette page : ${noms.join(', ')}.${proposerNom(envoi.variable, noms)}`,
      ligne,
    );
  }

  if (envoi.source === undefined && /^api\/discussions_[a-z0-9_]+_pieces$/.test(envoi.adresse)) return;
  if (envoi.source === undefined) {
    // Une route du serveur du projet : l'analyse de la page vérifie la route, son champ fichier et les champs envoyés.
    if (!contexte.serveurDuProjet) s.erreur(SANS_PACK_DE_TELEVERSEMENT, ligne);
  } else {
    const info = contexte.sources.get(envoi.source);
    if (!info) {
      s.erreur(`aucune source « ${envoi.source} ». Sources : ${[...contexte.sources.keys()].join(', ') || 'aucune'}.${proposerNom(envoi.source, contexte.sources.keys())}`, ligne);
    } else {
      if (info.source.jeton?.genre === 'secret') {
        s.erreur(
          `la source « ${info.source.nom} » a un jeton secret : un fichier ne peut pas passer par la passerelle du serveur pour l'instant (corps binaire, taille), et le secret ne doit jamais partir dans le navigateur. Envoyez le fichier à une source à session ou à jeton public.`,
          ligne,
        );
      }
      if (!verifierNomsDansLAdresse(envoi.adresse, false, ligne, s.erreur)) return;
      if (info.source.routes.length === 0) {
        s.avertissement(`la source « ${info.source.nom} » ne décrit pas ses routes : « ${cheminSource(envoi.adresse)} » n'est pas vérifiée.`, ligne);
      } else {
        const route = routeDeSource(info.source, envoi.adresse, envoi.morceaux);
        if (!route) {
          s.erreur(`aucune route « ${envoi.adresse} » dans la source « ${info.source.nom} ». Routes : ${info.source.routes.map((r) => r.adresse).join(', ')}.`, ligne);
        } else {
          const creer = regleDeRoute(route, 'creer'), modifier = regleDeRoute(route, 'modifier');
          if (creer && modifier) {
            s.erreur(`la route « ${route.adresse} » de la source « ${info.source.nom} » dit à la fois « creer » et « modifier » : l'envoi du fichier ne sait pas s'il crée (POST) ou modifie (PATCH). Gardez une seule des deux pour cette route.`, ligne);
          } else if (modifier) methode = modifier.remplacement ? 'PUT' : 'PATCH';
          else if (!creer) s.erreur(`la route « ${route.adresse} » de la source « ${info.source.nom} » ne dit ni « creer … » ni « modifier … » : l'envoi d'un fichier n'est pas permis.`, ligne);
        }
      }
    }
  }

  if (envoi.suivi !== undefined) {
    const type = contexte.typeDe(envoi.suivi, ligne);
    if (type && estConnu(type) && type.genre !== 'nombre') {
      s.erreur(`« suivi dans ${envoi.suivi} » : la progression est un nombre de 0 à 100, mais « ${envoi.suivi} » est ${decrireType(type)}. Déclarez variable ${envoi.suivi} = 0.`, ligne);
    }
  }
  if (envoi.resultat !== undefined) contexte.typeDe(envoi.resultat, ligne);
  return methode;
}

/** Les variables qu'une capture remplit, où qu'elle soit écrite dans la page. */
export function recenserCaptures(valeur: unknown, trouves: Set<string> = new Set()): Set<string> {
  if (Array.isArray(valeur)) for (const v of valeur) recenserCaptures(v, trouves);
  else if (valeur && typeof valeur === 'object') {
    const noeud = valeur as Record<string, unknown>;
    if (typeof noeud.variable === 'string' && (noeud.type === 'PrisePhoto' || noeud.type === 'FichierColle' || noeud.type === 'EnregistrementMedia' || noeud.type === 'ScanDocument')) trouves.add(noeud.variable);
    for (const v of Object.values(noeud)) recenserCaptures(v, trouves);
  }
  return trouves;
}

/** Les choix de fichier d'un bloc de la vue (conditions, boucles, blocs, formulaires et fenêtres compris). */
export function recenserFichiers(instructions: Instruction[], trouves: FichiersDeLaPage = new Map()): FichiersDeLaPage {
  for (const i of instructions) {
    if (i.type === 'Element' && i.element === 'fichier' && i.fichier) trouves.set(i.fichier.variable, { choix: i.fichier, ligne: i.ligne });
    else if (i.type === 'Condition') {
      recenserFichiers(i.alors, trouves);
      recenserFichiers(i.sinon, trouves);
    } else if (i.type === 'Boucle' || i.type === 'Bloc' || i.type === 'Formulaire' || i.type === 'Fenetre') recenserFichiers(i.corps, trouves);
  }
  return trouves;
}
