/**
 * La parole sur le web et le bureau (IA7, P8 et P9) : le module `src/humalis/parole.js`.
 * - « transcrire note dans texte_dit » : whisper.cpp en WebAssembly (construit depuis ses sources officielles, épinglé
 *   par empreinte, dans un Web Worker : public/humalis/whisper/), avec le modèle déclaré dans
 *   `humalis.modeles.json` (« pour » : « transcrire »), téléchargé au premier usage et vérifié par son empreinte.
 *   La reconnaissance du navigateur n'est pas employée : dans Chrome, elle envoie la voix à un service par défaut,
 *   et son mode local n'écoute que le micro en direct, pas un fichier.
 * - « lire a voix haute texte_dit » : `speechSynthesis`, seulement avec une voix locale (`localService`) de la
 *   langue de la page : une voix distante enverrait le texte à un service.
 */
import type { Application } from '../../ri/types.js';
import { TAILLE_MAX_MO_DEFAUT, type TableModelesIa } from '../commun/ia-appareil.js';
import { DUREE_MAX_SECONDES, MESSAGES_PAROLE, TAUX_PAROLE, emploiDeLaParole, modeleDeTranscription } from '../commun/parole.js';
import { TELECHARGEMENT_MODELE_JS } from './ia-appareil.js';

export const NOMS_PAROLE = ['transcrireAudio', 'lireAVoixHaute'];

export const utiliseParole = (application: Application): boolean => {
  const emploi = emploiDeLaParole(application);
  return emploi.transcrire !== undefined || emploi.lire !== undefined;
};

/** Vrai si la page transcrit avec whisper.cpp : il faut le paquet, le modèle et l'isolation d'origine. */
export const transcritAvecWhisper = (application: Application, modeles: TableModelesIa | undefined): boolean =>
  emploiDeLaParole(application).transcrire !== undefined && modeleDeTranscription(modeles) !== undefined;

/** Le texte JavaScript d'un message, entre guillemets. */
const js = (texte: string): string => JSON.stringify(texte);

export function paroleJs(application: Application, modeles: TableModelesIa | undefined): string {
  const emploi = emploiDeLaParole(application);
  const modele = modeleDeTranscription(modeles);
  const avecTranscription = emploi.transcrire !== undefined;
  const avecWhisper = avecTranscription && modele !== undefined;
  return `// Produit par Humalis : la parole (« transcrire … dans … », « lire a voix haute … »).
// Rien ne quitte l'appareil : ${avecWhisper ? 'la reconnaissance tourne dans la page, et ' : ''}seules les voix locales lisent.
import { afficherMessage } from './outils.js';

const MESSAGES = {
  vide: ${js(MESSAGES_PAROLE.vide)},
  pasUnSon: ${js(MESSAGES_PAROLE.pasUnSon)},
  tropLong: ${js(MESSAGES_PAROLE.tropLong)},
  rienEntendu: ${js(MESSAGES_PAROLE.rienEntendu)},
  echec: ${js(MESSAGES_PAROLE.echec)},
  lectureEchec: ${js(MESSAGES_PAROLE.lectureEchec)},
};

/** La langue de la page (elle suit le bloc « langues ») : « fr » de « fr-FR ». */
function langueDeLaPage() {
  const langue = (typeof document !== 'undefined' && document.documentElement.lang) || 'fr';
  return String(langue).slice(0, 2).toLowerCase();
}

function refuser(message, dansUnEssai) {
  if (dansUnEssai) throw new Error(message);
  afficherMessage(message, 'erreur');
  return false;
}
${avecTranscription ? transcriptionJs(avecWhisper, modele) : ''}
// ─── Lire à voix haute : les voix du système, locales seulement ───────────

/** Les voix arrivent parfois après le chargement de la page (« voiceschanged »). */
function voixDisponibles() {
  const deja = speechSynthesis.getVoices();
  if (deja.length > 0) return Promise.resolve(deja);
  return new Promise((ok) => {
    const fini = () => { speechSynthesis.removeEventListener('voiceschanged', fini); clearTimeout(attente); ok(speechSynthesis.getVoices()); };
    const attente = setTimeout(fini, 1500);
    speechSynthesis.addEventListener('voiceschanged', fini);
  });
}

/** Une voix locale de la langue : la voix par défaut d'abord, sinon la première. */
export function choisirVoix(voix, langue) {
  const locales = voix.filter((v) => v.localService && String(v.lang).toLowerCase().replace('_', '-').split('-')[0] === langue);
  return locales.find((v) => v.default) ?? locales[0] ?? null;
}

/** « lire a voix haute texte » : la lecture démarre, la suite continue ; une nouvelle lecture remplace la précédente. */
export async function lireAVoixHaute(valeur) {
  const texte = String(valeur ?? '').trim();
  if (!texte) return true;
  if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined') {
    afficherMessage(MESSAGES.lectureEchec, 'erreur');
    return false;
  }
  const langue = langueDeLaPage();
  const voix = choisirVoix(await voixDisponibles(), langue);
  if (!voix) {
    afficherMessage(${js(MESSAGES_PAROLE.aucuneVoix('LANGUE'))}.replace('LANGUE', langue), 'erreur');
    return false;
  }
  speechSynthesis.cancel();
  const phrase = new SpeechSynthesisUtterance(texte);
  phrase.voice = voix;
  phrase.lang = voix.lang;
  phrase.onerror = (e) => {
    // « interrupted » et « canceled » : une autre lecture a pris la place, ce n'est pas une faute.
    if (e.error !== 'interrupted' && e.error !== 'canceled') afficherMessage(MESSAGES.lectureEchec, 'erreur');
  };
  window.dispatchEvent(new CustomEvent('humalis:lecture', { detail: { texte, voix: voix.name, langue: voix.lang } }));
  speechSynthesis.speak(phrase);
  return true;
}
`;
}

function transcriptionJs(avecWhisper: boolean, modele: ReturnType<typeof modeleDeTranscription>): string {
  return `
// ─── Transcrire : un son en texte, sur l'appareil ─────────────────────────
const DUREE_MAX_SECONDES = ${DUREE_MAX_SECONDES};
const TAUX = ${TAUX_PAROLE};
/** Au-delà, le fichier ne peut pas être un son de dix minutes raisonnable : il n'est pas décodé. */
const OCTETS_MAX = 200 * 1024 * 1024;
${avecWhisper ? `const MODELE_TRANSCRIPTION = ${JSON.stringify({ chemin: modele!.chemin, ...modele!.reglage })};
const TAILLE_MAX_OCTETS_DEFAUT = ${TAILLE_MAX_MO_DEFAUT} * 1024 * 1024;
const REDIRECTIONS_MAX = 5;
${TELECHARGEMENT_MODELE_JS}` : ''}
class ErreurParole extends Error {}

/**
 * Le son du fichier, décodé par le navigateur puis ramené à 16 kHz mono (ce que whisper.cpp attend).
 * Refuse un fichier vide, un fichier qui n'est pas un son et un son de plus de dix minutes.
 */
export async function decoderSon(valeur) {
  // Un enregistrement est un File ; un fichier choisi est une fiche qui garde son File dans « brut ».
  const fichier = valeur?.brut ?? valeur;
  if (!fichier || typeof fichier.arrayBuffer !== 'function') throw new ErreurParole(MESSAGES.pasUnSon);
  if (fichier.size === 0) throw new ErreurParole(MESSAGES.vide);
  if (fichier.type && !/^(audio|video)\\//.test(fichier.type)) throw new ErreurParole(MESSAGES.pasUnSon);
  if (fichier.size > OCTETS_MAX) throw new ErreurParole(MESSAGES.tropLong);
  const Contexte = window.AudioContext ?? window.webkitAudioContext;
  const contexte = new Contexte();
  let tampon;
  try {
    tampon = await contexte.decodeAudioData(await fichier.arrayBuffer());
  } catch {
    throw new ErreurParole(MESSAGES.pasUnSon);
  } finally {
    contexte.close?.();
  }
  if (!tampon || tampon.length === 0) throw new ErreurParole(MESSAGES.vide);
  if (tampon.duration > DUREE_MAX_SECONDES) throw new ErreurParole(MESSAGES.tropLong);
  const horsLigne = new OfflineAudioContext(1, Math.max(1, Math.ceil(tampon.duration * TAUX)), TAUX);
  const source = horsLigne.createBufferSource();
  source.buffer = tampon;
  source.connect(horsLigne.destination);
  source.start();
  const echantillons = (await horsLigne.startRendering()).getChannelData(0);
  // Un silence complet : rien à entendre.
  let crete = 0;
  for (let i = 0; i < echantillons.length; i++) crete = Math.max(crete, Math.abs(echantillons[i]));
  if (crete < 1e-4) throw new ErreurParole(MESSAGES.vide);
  return echantillons;
}

${avecWhisper ? `
// whisper.cpp tourne dans un Web Worker (public/humalis/whisper/travailleur.js) : la page reste fluide.
let travailleur = null;
let modeleCharge = false;
let numero = 0;
const enAttente = new Map();

function demanderAuTravailleur(type, donnees, transferts = []) {
  if (!travailleur) {
    // whisper.cpp emploie plusieurs fils : la page doit être isolée (en-têtes COOP et COEP).
    if (typeof crossOriginIsolated !== 'undefined' && !crossOriginIsolated) {
      return Promise.reject(new ErreurParole("La page n'est pas isolée (en-têtes Cross-Origin-Opener-Policy et Cross-Origin-Embedder-Policy) : whisper.cpp ne peut pas tourner."));
    }
    travailleur = new Worker('/humalis/whisper/travailleur.js', { type: 'module', name: 'humalis-whisper' });
    travailleur.onmessage = (e) => {
      const attente = enAttente.get(e.data.id);
      if (!attente) return;
      enAttente.delete(e.data.id);
      if (e.data.ok) attente.ok(e.data);
      else attente.non(new ErreurParole(e.data.message || MESSAGES.echec));
    };
    travailleur.onerror = () => {
      for (const attente of enAttente.values()) attente.non(new ErreurParole(MESSAGES.echec));
      enAttente.clear();
      travailleur = null;
      modeleCharge = false;
    };
  }
  const id = ++numero;
  return new Promise((ok, non) => {
    // Charger le module et le modèle ne prend pas plus de deux minutes ; la transcription, elle, dure ce qu'elle dure.
    const delai = type === 'charger' ? setTimeout(() => {
      enAttente.delete(id);
      travailleur?.terminate();
      travailleur = null;
      non(new ErreurParole("whisper.cpp n'a pas pu démarrer dans cette page."));
    }, 120000) : undefined;
    enAttente.set(id, { ok: (r) => { clearTimeout(delai); ok(r); }, non: (e) => { clearTimeout(delai); non(e); } });
    travailleur.postMessage({ id, type, donnees }, transferts);
  });
}

async function transcrireAvecWhisper(echantillons, langue) {
  // Un essai peut remplacer whisper.cpp ; le modèle, lui, est téléchargé et vérifié pour de vrai.
  if (typeof globalThis.__humalisMoteurTranscription === 'function') {
    return globalThis.__humalisMoteurTranscription({ echantillons, langue, octets: await telechargerModeleVerifie(MODELE_TRANSCRIPTION) });
  }
  if (!modeleCharge) {
    // Le modèle est revérifié par son empreinte avant d'être chargé ; un fichier faux ou coupé est effacé.
    const octets = await telechargerModeleVerifie(MODELE_TRANSCRIPTION);
    await demanderAuTravailleur('charger', { octets }, [octets.buffer]);
    modeleCharge = true;
  }
  const fils = Math.max(1, Math.min(8, (navigator.hardwareConcurrency ?? 4) - 1));
  // Une copie : les échantillons d'un AudioBuffer ne se transfèrent pas.
  const copie = new Float32Array(echantillons);
  const { texte } = await demanderAuTravailleur('transcrire', { echantillons: copie, langue, fils }, [copie.buffer]);
  return texte;
}
` : ''}
/** « transcrire note dans texte_dit » : la variable reçoit le texte reconnu ; en cas d'échec, elle ne change pas. */
export async function transcrireAudio(fichier, recevoir, dansUnEssai = false) {
  let texte;
  try {
    const echantillons = await decoderSon(fichier);
    const langue = langueDeLaPage();
    ${avecWhisper ? 'const brut = await transcrireAvecWhisper(echantillons, langue);' : `const brut = typeof globalThis.__humalisMoteurTranscription === 'function' ? await globalThis.__humalisMoteurTranscription({ echantillons, langue }) : null;
    if (brut === null) throw new ErreurParole(${js(MESSAGES_PAROLE.indisponible)});`}
    texte = String(brut ?? '')
      // whisper.cpp marque les passages sans parole ([BLANK_AUDIO], (musique)…) : ce n'est pas du texte dit.
      .replace(/\\[[^\\]]*\\]|\\([^)]*\\)/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
  } catch (e) {
    return refuser(e instanceof ErreurParole ? e.message : (e?.message || MESSAGES.echec), dansUnEssai);
  }
  if (!texte) return refuser(MESSAGES.rienEntendu, dansUnEssai);
  recevoir(texte);
  return true;
}
`;
}

/** Le Web Worker de la page : il charge le module construit et répond aux demandes de parole.js. */
export const TRAVAILLEUR_WHISPER_JS = `// Produit par Humalis : whisper.cpp hors du fil de la page.
import creerWhisperHumalis from './whisper-humalis.js';

let module = null;

self.onmessage = async (evenement) => {
  const { id, type, donnees } = evenement.data;
  try {
    // Un module qui ne démarre pas (fichier abîmé, mémoire) s'arrête par onAbort : la page le dit au lieu d'attendre.
    module ??= await new Promise((ok, non) => {
      creerWhisperHumalis({
        onAbort: (raison) => {
          console.error('whisper.cpp :', raison);
          non(new Error("La transcription n'a pas pu démarrer sur cet appareil."));
        },
      }).then(ok, non);
    }).catch((erreur) => { module = null; throw erreur; });
    if (type === 'charger') {
      if (!module.charger(donnees.octets)) throw new Error('Le modèle de transcription ne peut pas être chargé.');
      self.postMessage({ id, ok: true });
      return;
    }
    if (type === 'transcrire') {
      const resultat = module.transcrire(donnees.echantillons, donnees.langue, donnees.fils);
      if (!resultat.ok) throw new Error('La transcription a échoué (' + resultat.message + ').');
      self.postMessage({ id, ok: true, texte: resultat.texte });
      return;
    }
    throw new Error('demande inconnue : ' + type);
  } catch (erreur) {
    self.postMessage({ id, ok: false, message: String(erreur?.message ?? erreur) });
  }
};
`;
