/**
 * La parole (Zone 4, étape IA7, P8 et P9), commune à toutes les cibles :
 * - « transcrire note dans texte_dit » : le son d'un fichier en texte, sur l'appareil ;
 * - « lire a voix haute texte_dit » : le texte lu par les voix du système.
 *
 * Rien ne quitte l'appareil : la reconnaissance du système n'est employée qu'en mode local
 * (Apple : SpeechAnalyzer, ou SFSpeechRecognizer avec requiresOnDeviceRecognition ; Android :
 * createOnDeviceSpeechRecognizer), sinon whisper.cpp (MIT) avec un modèle déclaré dans
 * `humalis.modeles.json` (« pour » : « transcrire »), téléchargé et vérifié par son empreinte.
 * Les voix sont celles du système ; sur le web, seulement les voix locales (une voix distante
 * enverrait le texte à un service).
 */
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Application } from '../../ri/types.js';
import type { ReglageModeleIa, TableModelesIa } from './ia-appareil.js';

/** Au-delà, un son n'est pas transcrit : sur l'appareil, dix minutes prennent déjà du temps. */
export const DUREE_MAX_SECONDES = 600;
/** Le taux d'échantillonnage attendu par whisper.cpp et par la reconnaissance d'Android. */
export const TAUX_PAROLE = 16000;

/** Les messages lus par la personne, les mêmes sur toutes les cibles. */
export const MESSAGES_PAROLE = {
  vide: "L'enregistrement est vide : il n'y a rien à transcrire.",
  pasUnSon: "Ce fichier n'est pas un son : il ne peut pas être transcrit.",
  tropLong: `Ce son dure plus de ${DUREE_MAX_SECONDES / 60} minutes : il est trop long pour être transcrit sur l'appareil.`,
  rienEntendu: "Aucune parole n'a été reconnue dans ce son.",
  indisponible: "La reconnaissance de la parole sur l'appareil n'est pas disponible ici.",
  installation: "Le modèle de reconnaissance de la langue s'installe sur l'appareil : réessayez dans un moment.",
  refusee: "La reconnaissance de la parole est refusée : autorisez-la dans les réglages de l'appareil.",
  echec: "La transcription a échoué.",
  aucuneVoix: (langue: string) => `Aucune voix de l'appareil ne sait lire la langue « ${langue} ».`,
  lectureEchec: "La lecture à voix haute a échoué.",
} as const;

/** La langue de la parole : la première langue du bloc « langues », sinon le français. */
/**
 * Les sons qu'un champ « fichier » du serveur peut garder pour « transcrire » : la famille « audio », et .webm (ce
 * qu'enregistre un navigateur).
 */
export const EXTENSIONS_SONS = ['.mp3', '.ogg', '.oga', '.wav', '.m4a', '.aac', '.flac', '.weba', '.webm', '.opus'];

/** Vrai si un champ « fichier » accepte au moins un son. */
export function accepteUnSon(type: { accepte: string[]; extensions: string[] }): boolean {
  return type.accepte.includes('audio') || type.extensions.some((e) => EXTENSIONS_SONS.includes(e.toLowerCase()));
}

export function langueParole(application: Application): string {
  return application.langues?.[0]?.code ?? 'fr';
}

/** La première ligne de chaque phrase de la parole employée par l'application. */
export function emploiDeLaParole(application: Application): { transcrire?: number; lire?: number } {
  const trouve: { transcrire?: number; lire?: number } = {};
  const parcourir = (noeud: unknown): void => {
    if (Array.isArray(noeud)) {
      for (const n of noeud) parcourir(n);
      return;
    }
    if (!noeud || typeof noeud !== 'object') return;
    const o = noeud as Record<string, unknown>;
    if (typeof o.ligne === 'number') {
      if (o.type === 'transcription' && (trouve.transcrire === undefined || o.ligne < trouve.transcrire)) trouve.transcrire = o.ligne;
      if (o.type === 'lectureVoix' && (trouve.lire === undefined || o.ligne < trouve.lire)) trouve.lire = o.ligne;
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') parcourir(v);
  };
  parcourir([application.ecrans, application.composants, application.disposition, application.partages]);
  return trouve;
}

/** Le modèle déclaré pour transcrire dans `humalis.modeles.json`, s'il y en a un. */
export function modeleDeTranscription(table: TableModelesIa | undefined): { chemin: string; reglage: ReglageModeleIa } | undefined {
  for (const [chemin, reglage] of Object.entries(table ?? {})) if (reglage.pour === 'transcrire') return { chemin, reglage };
  return undefined;
}

/** Vérifie une entrée « pour » de `humalis.modeles.json` ; rend le message d'erreur, ou rien. */
export function refusModeleParole(chemin: string, pour: unknown, dejaDeclare: string | undefined): string | undefined {
  if (pour === undefined) return undefined;
  if (pour !== 'transcrire') return `humalis.modeles.json : « ${chemin} » a un « pour » inconnu : seul "transcrire" est permis.`;
  if (!chemin.toLowerCase().endsWith('.bin')) return `humalis.modeles.json : « ${chemin} » doit être un modèle whisper.cpp au format ggml (.bin) pour transcrire.`;
  if (dejaDeclare !== undefined) return `humalis.modeles.json : un seul modèle peut transcrire ; « ${dejaDeclare} » et « ${chemin} » le déclarent tous les deux.`;
  return undefined;
}

/**
 * Ce que la commande vérifie avant de produire une cible : sur le web et le bureau, la transcription
 * passe par whisper.cpp, donc un modèle doit être déclaré (la reconnaissance du navigateur envoie la voix
 * à un service, et son mode local n'écoute que le micro en direct).
 */
export function verifierParolePourCible(application: Application, cible: string, table: TableModelesIa | undefined): Diagnostic[] {
  const { transcrire } = emploiDeLaParole(application);
  if (transcrire === undefined || (cible !== 'web' && cible !== 'desktop') || modeleDeTranscription(table)) return [];
  return [{
    gravite: 'erreur',
    ligne: transcrire,
    message: '« transcrire » sur le web et le bureau demande un modèle whisper.cpp déclaré dans humalis.modeles.json avec "pour": "transcrire" : la reconnaissance du navigateur enverrait la voix à un service.',
  }];
}

/**
 * Apple et Android lient whisper.cpp quand la commande le fournit (XCFramework, sources). Sans lui (projet produit
 * hors de la commande, contrôle du magasin), un modèle déclaré ne sert pas : la commande le dit, sans refuser.
 */
export function avertissementModeleNatif(application: Application, table: TableModelesIa | undefined, cible: 'Apple' | 'Android' | 'Windows'): Diagnostic[] {
  const { transcrire } = emploiDeLaParole(application);
  const modele = modeleDeTranscription(table);
  if (transcrire === undefined || !modele) return [];
  return [{
    gravite: 'avertissement',
    ligne: transcrire,
    message: `sur la cible ${cible}, whisper.cpp n'est pas lié à ce projet : le modèle « ${modele.chemin} » ne sert pas, « transcrire » emploie seulement la reconnaissance du système sur l'appareil.`,
  }];
}
