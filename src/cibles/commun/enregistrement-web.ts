/**
 * « enregistrer audio dans note sans fenetre » sur le web et le bureau : le module `humalis/enregistrement.js`.
 *
 * Le bouton de la page suffit : il commence, puis « arreter l'enregistrement » finit, et la suite de l'événement
 * reçoit le fichier. Un seul enregistrement à la fois ; quitter la page le jette et éteint le micro.
 */
export const NOMS_ENREGISTREMENT = ['enregistrerSansFenetre', 'arreterEnregistrement', 'annulerEnregistrement', 'unEnregistrementEnCours', 'jeterAvecLaPage'];

/** Cette partie du programme commence un enregistrement sans fenêtre. */
export const enregistreSansFenetre = (objet: unknown): boolean => JSON.stringify(objet)?.includes('"sansFenetre":true') ?? false;

export const ENREGISTREMENT_JS = String.raw`// Produit par Humalis : la voix enregistrée sans fenêtre.
import { signal, nettoyer } from './moteur.js';

/** Un enregistrement oublié s'arrête seul, et son fichier est rendu. */
const DUREE_MAX = 10 * 60 * 1000;
/** Le premier format que le navigateur sait écrire (WebM ou Ogg, MP4 sur Safari). */
const FORMATS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
const enCours = signal(false);
let finir = null;

const dire = (texte) => window.dispatchEvent(new CustomEvent('humalis:message', { detail: { texte, genre: 'erreur' } }));

export const unEnregistrementEnCours = () => enCours.v;
/** « arreter l'enregistrement » : le fichier est rendu à la phrase qui l'a commencé. */
export const arreterEnregistrement = () => { finir?.(true); };
/** « annuler l'enregistrement », et la page (ou le composant) qui se ferme : rien n'est gardé, le micro s'éteint. */
export const annulerEnregistrement = () => { finir?.(false); };
const jeter = annulerEnregistrement;
/** L'onde du micro (onde.js), s'il y en a une dans la page : au repos pendant la demande du navigateur, puis elle dessine ce flux. */
const montrerLeMicro = (etat) => { globalThis.humalisMicro?.(etat); };
export const jeterAvecLaPage = () => nettoyer(jeter);
globalThis.addEventListener?.('pagehide', jeter);

/**
 * Un fichier pris par l'appareil se lit comme un fichier choisi : « note.nom », « note.taille », « note.apercu »,
 * et il s'envoie comme lui (l'envoi lit « brut »). C'est toujours le même fichier, avec ces lectures en plus.
 */
function commeUnFichierChoisi(fichier) {
  if (!(fichier instanceof Blob) || 'brut' in fichier) return fichier;
  let apercu;
  return Object.defineProperties(fichier, {
    nom: { value: fichier.name || 'fichier' },
    taille: { value: fichier.size },
    mime: { value: fichier.type || 'application/octet-stream' },
    brut: { value: fichier },
    apercu: { get: () => (apercu ??= URL.createObjectURL(fichier)) },
  });
}

export async function enregistrerSansFenetre() {
  if (enCours.v) return null;
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) {
    dire('Cet appareil ne permet pas cet enregistrement.');
    return null;
  }
  enCours.v = true;
  // « Arrêter » peut arriver pendant que la personne répond à la demande du navigateur.
  let voulu = true;
  finir = () => { voulu = false; };
  let flux = null;
  montrerLeMicro({ attente: true });
  const eteindre = () => {
    for (const piste of flux?.getTracks() ?? []) piste.stop();
    montrerLeMicro(null);
    finir = null;
    enCours.v = false;
  };
  try {
    flux = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
  } catch {
    if (voulu) dire("L'accès au micro est refusé sur cet appareil.");
    eteindre();
    return null;
  }
  if (!voulu) { eteindre(); return null; }
  return new Promise((rendre) => {
    const morceaux = [];
    let garder = true, enregistreur, minuterie;
    const terminer = (fichier) => { clearTimeout(minuterie); eteindre(); rendre(fichier); };
    try {
      const format = FORMATS.find((f) => MediaRecorder.isTypeSupported?.(f));
      enregistreur = new MediaRecorder(flux, format ? { mimeType: format, audioBitsPerSecond: 32000 } : undefined);
    } catch { dire('Le format demandé ne peut pas être enregistré.'); terminer(null); return; }
    enregistreur.ondataavailable = (e) => { if (e.data?.size) morceaux.push(e.data); };
    enregistreur.onerror = () => { dire("L'enregistrement a échoué."); terminer(null); };
    enregistreur.onstop = () => {
      const type = String(enregistreur.mimeType || morceaux[0]?.type || 'audio/webm').split(';')[0];
      if (!garder || morceaux.length === 0) { terminer(null); return; }
      terminer(commeUnFichierChoisi(new File(morceaux, 'audio.' + (type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'), { type })));
    };
    finir = (gardee) => {
      garder = gardee;
      if (enregistreur.state === 'inactive') return;
      enregistreur.stop();
    };
    enregistreur.start();
    montrerLeMicro({ flux });
    minuterie = setTimeout(() => finir?.(true), DUREE_MAX);
  });
}
`;
