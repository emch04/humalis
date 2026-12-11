/**
 * Le cœur de la machine Humalis : compile un programme en mémoire (lexique, syntaxe, analyse,
 * représentation intermédiaire) puis produit, toujours en mémoire, les fichiers du moteur de rendu.
 * Aucun accès au disque ni à Node ici : ce qui est lu (autres fichiers du projet, styles, images)
 * passe par le Lecteur et les Ressources que l'appelant donne. La commande `humalis lancer` donne le
 * disque ; le bac à sable du site donne des fichiers déjà en mémoire.
 */
import { verifierTableauxPourLaCible } from '../cibles/tableaux-refus.js';
import { verifierOptimPourLaCible } from '../cibles/optim-refus.js';
import { verifierSymboliquePourLaCible } from '../cibles/symbolique-refus.js';
import { compilerProjet, situer, type Lecteur } from '../fichiers.js';
import type { Diagnostic } from '../analyse/erreurs.js';
import { COMPTES_INDEPENDANTS } from '../analyse/services.js';
import type { Application } from '../ri/types.js';
import { pourLaCible } from '../ri/plateforme.js';
import { lireDossiersMedias, mediasLocaux, type InfoMedia } from '../ri/medias.js';
import { dimensionsImage } from '../image/entete.js';
import { verifierFormesPourLaCible } from '../cibles/formes.js';
import { verifierAppareilPourLaCible } from '../cibles/appareil.js';
import { cheminsDesPages } from '../cibles/web/projet.js';
import { genererProjetMoteur, verifierPourLeMoteur } from '../cibles/moteur/projet.js';

/** Les fichiers à côté du programme (styles, images, polices, sons), lus par leur chemin relatif. */
export interface Ressources {
  texte(chemin: string): string | undefined;
  octets(chemin: string): Uint8Array | undefined;
  /** « utiliser dossier "./images" » : les fichiers du dossier, relatifs à lui ; undefined s'il n'existe pas. */
  liste?(dossier: string): string[] | undefined;
  /** Préparation des ressources 3d par le lanceur Node. */
  jeux3d?: {
    charger(application: Application, lire: Ressources['octets']): { medias: Map<string, InfoMedia>; erreurs: { message: string; ligne: number }[] };
    verifierTexture(octets: Uint8Array, chemin: string): void;
    completer(fichiers: Map<string, string>): void;
  };
}

export interface EntreeMachine {
  source: string;
  /** Le chemin du fichier principal (pour situer les autres fichiers du projet) ; absent pour un programme seul. */
  principal?: string;
  lire?: Lecteur;
  ressources?: Ressources;
  /** L'adresse où la machine sert l'application. */
  adresse: string;
  /** Option « --mesurer » : active le bandeau des mesures partout sans toucher au fichier. */
  mesurer?: boolean;
}

export interface Programme {
  application: Application;
  /** Les fichiers du moteur de rendu et les compléments servis par la machine, en mémoire. */
  fichiers: Map<string, string>;
  /** L'adresse de chaque page par son nom. */
  chemins: Map<string, string>;
  /** Les fichiers Humalis du projet, le principal d'abord. */
  fichiersProjet: string[];
  /** Les textes Humalis pour les descriptions des éléments de l’API. */
  textesSources?: readonly string[];
  /** Les fichiers lus à côté du programme (styles, images…), pour le rechargement. */
  ressourcesLues: string[];
  avertissements: Diagnostic[];
}

export type ResultatMachine =
  | { ok: true; programme: Programme }
  | { ok: false; diagnostics: Diagnostic[]; fichiersProjet: string[] };

const erreur = (message: string, ligne = 0): Diagnostic => ({ gravite: 'erreur', message, ligne });

const octetsEnBase64 = (octets: Uint8Array): string => {
  let texte = '';
  for (let i = 0; i < octets.length; i += 0x8000) texte += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(texte);
};

/** Compile en mémoire. Une faute dans le programme donne des diagnostics, jamais une exception. */
export function compilerPourLaMachine(entree: EntreeMachine): ResultatMachine {
  const resultat = compilerProjet(entree.principal, entree.lire ?? (() => undefined), entree.source);
  const fichiersProjet = resultat.fichiers ?? [];
  const situes = (liste: Diagnostic[]) => liste.map((d) => situer(d, fichiersProjet));
  const diagnostics = situes(resultat.diagnostics);
  if (!resultat.application || diagnostics.some((d) => d.gravite === 'erreur')) return { ok: false, diagnostics, fichiersProjet };
  const application = pourLaCible(resultat.application, 'web');

  // Ce que le moteur et le web refusent, plus ce que la machine ne sait pas faire : dit, avec sa ligne.
  const refus: Diagnostic[] = [...verifierPourLeMoteur(application), ...verifierFormesPourLaCible(application, 'web'), ...verifierAppareilPourLaCible(application, 'web'), ...verifierTableauxPourLaCible(application, 'web'), ...verifierOptimPourLaCible(application, 'web'), ...verifierSymboliquePourLaCible(application, 'web')];
  for (const c of application.composantsExternes) {
    // Une vue native seule est déjà refusée pour le web (verifierAppareilPourLaCible).
    if (c.chemin !== undefined) refus.push(erreur(`le module « ${c.nom} » vient d'un fichier JavaScript (npm) : la machine ne lance que du Humalis, sans installation. Utilisez « humalis developper » pour ce projet.`, c.ligne));
  }
  for (const f of application.fonctions) {
    if (f.externe?.web !== undefined) refus.push(erreur(`la fonction « ${f.nom} » vient de la bibliothèque web « ${f.externe.bibliotheque} » (${f.externe.web}) : la machine ne lance que du Humalis, sans installation. Utilisez « humalis developper » pour ce projet.`, f.ligne));
  }
  if (application.serveurs.length > 1 && !application.serveurs[0].projet) {
    // L'analyse laisse les pages de ces anciens projets compiler avec un avertissement.
    // Au lancement, il faut savoir quel serveur garde les comptes avant d'ouvrir les routes.
    return {
      ok: false,
      diagnostics: diagnostics.map((d) => d.message.includes(COMPTES_INDEPENDANTS) ? { ...d, gravite: 'erreur' } : d),
      fichiersProjet,
    };
  }
  if (application.ecrans.length === 0 && application.serveurs.length === 0) refus.push(erreur('le fichier ne contient ni page ni serveur : il n\'y a rien à lancer.'));
  const tous = [...diagnostics, ...situes(refus)];
  if (tous.some((d) => d.gravite === 'erreur')) return { ok: false, diagnostics: tous, fichiersProjet };

  // Les fichiers à côté du programme, comme le fait la commande de compilation.
  const lues: string[] = [];
  const manquants: Diagnostic[] = [];
  const ressources = entree.ressources;
  const fichiersStyle = new Map<string, string>();
  for (const style of application.fichiersStyle) {
    const texte = ressources?.texte(style.chemin);
    if (texte === undefined) manquants.push(erreur(`le fichier de style « ${style.chemin} » est introuvable (il est cherché à côté du programme).`, style.ligne));
    else { fichiersStyle.set(style.chemin, texte); lues.push(style.chemin); }
  }
  const medias = new Map<string, InfoMedia>();
  const jeux3d = ressources?.jeux3d;
  const conversions = jeux3d?.charger(application, (chemin) => {
    lues.push(chemin);
    return ressources?.octets(chemin);
  });
  for (const [chemin, info] of conversions?.medias ?? []) medias.set(chemin, info);
  for (const e of conversions?.erreurs ?? []) manquants.push(erreur(e.message, e.ligne));
  for (const media of mediasLocaux(application)) {
    const octets = ressources?.octets(media.chemin);
    const quoi = media.genre === 'audio' ? 'le son' : media.genre === 'video' ? 'la vidéo' : "l'image";
    if (octets === undefined) { manquants.push(erreur(`${quoi} « ${media.chemin} » est introuvable (elle est cherchée à côté du programme).`, media.ligne)); continue; }
    lues.push(media.chemin);
    if (media.genre === 'image' && /\.ktx2$/i.test(media.chemin)) {
      try { jeux3d?.verifierTexture(octets, media.chemin); }
      catch (cause) { manquants.push(erreur((cause as Error).message, media.ligne)); continue; }
    }
    const dimensions = media.genre === 'image' ? dimensionsImage(octets as Parameters<typeof dimensionsImage>[0]) : undefined;
    medias.set(media.chemin, { octets: octets.length, genre: media.genre, ...(dimensions ? { largeur: dimensions.largeur, hauteur: dimensions.hauteur } : {}), contenu: octetsEnBase64(octets) });
  }
  // « utiliser dossier "./images" » : tout le dossier, servi par la machine comme par le site produit.
  const dossiers = lireDossiersMedias(application, (d) => ressources?.liste?.(d), (c) => ressources?.octets(c));
  for (const e of dossiers.erreurs) manquants.push(erreur(e.message, e.ligne));
  for (const [chemin, info] of dossiers.medias) if (!medias.has(chemin)) medias.set(chemin, info);
  lues.push(...dossiers.lus);
  const images = new Map<string, string>();
  const site = application.site;
  for (const [role, fichier] of [['logo', site?.logo], ['image', site?.image]] as const) {
    if (!fichier || /^https?:\/\//.test(fichier)) continue;
    const octets = ressources?.octets(fichier);
    if (octets === undefined) manquants.push(erreur(`le fichier « ${fichier} » (${role} du bloc « site ») est introuvable (il est cherché à côté du programme).`, site?.ligne ?? 0));
    else { images.set(fichier, octetsEnBase64(octets)); lues.push(fichier); }
  }
  const polices = new Map<string, string>();
  for (const police of application.theme?.polices ?? []) {
    if (!police.fichier) continue;
    const octets = ressources?.octets(police.fichier);
    if (octets === undefined) manquants.push(erreur(`le fichier de police « ${police.fichier} » est introuvable (il est cherché à côté du programme).`));
    else { polices.set(police.fichier, octetsEnBase64(octets)); lues.push(police.fichier); }
  }
  if (manquants.length > 0) return { ok: false, diagnostics: [...tous, ...situes(manquants)], fichiersProjet };

  const nom = (entree.principal ?? 'programme.humalis').split('/').pop()!.replace(/\.humalis$/, '');
  const chemins = cheminsDesPages(application);
  const fichiers = application.ecrans.length === 0
    ? new Map<string, string>()
    : genererProjetMoteur(application, { nom, source: `${nom}.humalis`, fichiersStyle, polices, images, medias, externes: new Map(), adresse: entree.adresse, sources: fichiersProjet, ...(entree.mesurer ? { mesurer: true } : {}) });
  jeux3d?.completer(fichiers);
  return { ok: true, programme: { application, fichiers, chemins, fichiersProjet, textesSources: resultat.textesSources, ressourcesLues: lues, avertissements: tous.filter((d) => d.gravite === 'avertissement') } };
}
