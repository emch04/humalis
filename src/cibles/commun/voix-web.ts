/**
 * Parler en direct sur le web et le bureau : le module `humalis/direct.js` du moteur Humalis, et `humalis/sons.js`
 * (« un son joue », « arreter le son », « "fil" est remonte », « aller en bas de "fil" »).
 *
 * Le protocole est celui de `@astratra/live` : des messages JSON dans une WebSocket, le micro en PCM 16 bits à 16 kHz
 * (`audio`), la voix reçue en PCM 16 bits à 24 kHz. Le serveur choisit l'IA : rien ici ne la nomme.
 * Une seule conversation à la fois, qui finit quand la page se ferme ; « partout », quand le site se ferme.
 */
import type { ActionVoixRI, MorceauAdresseRI, Valeur } from '../../ri/types.js';

export const NOMS_DIRECT = ['parlerEnDirect', 'raccrocherDirect', 'couperMicroDirect', 'activerMicroDirect', 'couperParoleDirect', 'ecrireDirect', 'microDirectCoupe', 'finirAvecLaPage', 'conversationOuverte'];
export const NOMS_SONS = ['jouerSonSuivi', 'suivreUnSon', 'arreterLesSons', 'unSonJoue', 'filRemonte', 'allerEnBasDuFil', 'signalerFil'];

const contient = (objet: unknown, motif: RegExp) => motif.test(JSON.stringify(objet) ?? '');
/** Une conversation en direct s'ouvre dans cette partie du programme. */
export const parleEnDirect = (objet: unknown): boolean => contient(objet, /"type":"voix","operation":"parler"/);
/** Le programme demande si un son joue, ou arrête les sons : chaque son joué est alors suivi. */
export const suitLesSons = (objet: unknown): boolean => contient(objet, /"type":"voix","(?:etat":"sonJoue|operation":"arreterSons)"/);
/** Le programme demande si un fil est remonté, ou y revient. */
export const suitLesFils = (objet: unknown): boolean => contient(objet, /"type":"voix","(?:etat":"filRemonte|operation":"basDuFil)"/);

export const DIRECT_JS = String.raw`// Produit par Humalis : parler en direct avec une IA (protocole d'@astratra/live).
import { signal, nettoyer } from './moteur.js';
import { ouvertureEnDirect } from './serveur.js';

const MICRO_HZ = 16000;
const VOIX_HZ = 24000;
/** Le plus gros message accepté, le plus long son mis en attente (secondes), le plus long texte gardé. */
const MESSAGE_MAX = 256 * 1024;
const ATTENTE_MAX = 300;
const TEXTE_MAX = 4000;
const ECRIT_MAX = 2000;
const OUVERTURE_MAX = 20000;
const TIC = 100;
/**
 * L'anti-écho : le micro entend la voix de l'IA. Pendant qu'elle parle, et un instant après, seul passe ce qui est
 * nettement plus fort (la personne qui lui coupe la parole) ; le reste part en silence, pour garder le rythme.
 */
const SEUIL_INTERRUPTION = 0.35;
const TRAINE_ECHO = 400;

const niveauDe = (sons) => {
  if (sons.length === 0) return 0;
  let somme = 0;
  for (const s of sons) somme += s * s;
  return Math.min(1, Math.sqrt(somme / sons.length) * 5);
};
function filtrerEcho(sons, parle, depuisLaFin) {
  if (!parle && depuisLaFin >= TRAINE_ECHO) return sons;
  return niveauDe(sons) >= SEUIL_INTERRUPTION ? sons : new Float32Array(sons.length);
}
function ramener(sons, de, vers) {
  if (de === vers) return sons;
  const rendu = new Float32Array(Math.round((sons.length * vers) / de));
  for (let i = 0; i < rendu.length; i++) {
    const place = (i * de) / vers, gauche = Math.floor(place), part = place - gauche;
    rendu[i] = (sons[gauche] || 0) * (1 - part) + (sons[Math.min(gauche + 1, sons.length - 1)] || 0) * part;
  }
  return rendu;
}
function enTexte(sons) {
  const octets = new Uint8Array(sons.length * 2), vue = new DataView(octets.buffer);
  for (let i = 0; i < sons.length; i++) {
    const v = Math.max(-1, Math.min(1, sons[i] || 0));
    vue.setInt16(i * 2, Math.round(v * (v < 0 ? 32768 : 32767)), true);
  }
  let binaire = '';
  for (let i = 0; i < octets.length; i += 8192) binaire += String.fromCharCode(...octets.subarray(i, i + 8192));
  return btoa(binaire);
}
/** Un son reçu ; rien s'il est abîmé (il est alors sauté, sans arrêter la conversation). */
function enSons(texte) {
  if (typeof texte !== 'string' || texte === '') return null;
  let binaire;
  try { binaire = atob(texte); } catch { return null; }
  if (binaire.length === 0 || binaire.length % 2 !== 0) return null;
  const octets = Uint8Array.from(binaire, (c) => c.charCodeAt(0)), vue = new DataView(octets.buffer);
  return Float32Array.from({ length: octets.length / 2 }, (_, i) => vue.getInt16(i * 2, true) / 32768);
}
/** La fin de ce qui est dit : au plus 320 caractères, coupés sur un mot. */
function finDuTexte(texte) {
  const propre = texte.replace(/\s+/g, ' ').trim();
  if (propre.length <= 320) return propre;
  const fin = propre.slice(-320), espace = fin.indexOf(' ');
  return '…' + (espace >= 0 && espace < 37 ? fin.slice(espace + 1) : fin);
}
/** Pourquoi la conversation finit : la raison du serveur d'abord, puis le code de fermeture. */
export function finDeLaConversation(code, raison, prete) {
  if (raison === 'IDLE') return 'silence';
  if (raison === 'CALL_LIMIT') return 'limite';
  if (raison === 'QUOTA_EXHAUSTED' || raison === 'DAILY_LIMIT' || raison === 'GROUP_LIMIT') return 'quota';
  if (typeof raison === 'string' && raison !== '') return 'indisponible';
  if (code === 1000) return 'raccroche';
  if (code === 1011 || (code >= 4000 && code < 5000)) return 'indisponible';
  return prete || globalThis.navigator?.onLine === false ? 'reseau' : 'indisponible';
}

/** Le micro et la voix (Web Audio). */
export function moteurAudio() {
  let contexte = null, flux = null, noeud = null, prevus = [], suivant = 0, micro = 0, arrete = false;
  return {
    async demarrer(surMicro) {
      // Le contexte naît dans le geste de la personne, avant toute attente : Safari le garde muet sinon.
      contexte = new AudioContext();
      const reveiller = () => { if (contexte && contexte.state !== 'running' && contexte.state !== 'closed') contexte.resume().catch(() => {}); };
      reveiller();
      // Le système peut l'endormir en cours de route (un appel téléphonique, un autre onglet) : il est réveillé.
      contexte.onstatechange = reveiller;
      const obtenu = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      if (arrete) { for (const piste of obtenu.getTracks()) piste.stop(); return; }
      flux = obtenu;
      reveiller();
      const entree = contexte.createMediaStreamSource(flux);
      noeud = contexte.createScriptProcessor(2048, 1, 1);
      noeud.onaudioprocess = (e) => {
        const sons = new Float32Array(e.inputBuffer.getChannelData(0));
        micro = Math.max(micro * 0.6, niveauDe(sons));
        surMicro(sons, e.inputBuffer.sampleRate);
      };
      entree.connect(noeud);
      noeud.connect(contexte.destination);
    },
    jouer(sons, frequence) {
      if (!contexte || suivant - contexte.currentTime > ATTENTE_MAX) return;
      const tampon = contexte.createBuffer(1, sons.length, frequence);
      tampon.copyToChannel(sons, 0);
      const source = contexte.createBufferSource();
      source.buffer = tampon;
      source.connect(contexte.destination);
      const debut = suivant > contexte.currentTime ? suivant : contexte.currentTime + 0.08;
      source.start(debut);
      suivant = debut + sons.length / frequence;
      prevus.push({ source, debut, fin: suivant, niveau: niveauDe(sons) });
    },
    vider() {
      for (const { source } of prevus) try { source.stop(0); } catch { /* Déjà fini. */ }
      prevus = [];
      suivant = 0;
    },
    parle: () => contexte !== null && suivant > contexte.currentTime,
    niveaux() {
      const t = contexte?.currentTime ?? 0, lu = micro;
      prevus = prevus.filter((p) => p.fin > t);
      micro *= 0.6;
      return { micro: lu, voix: prevus.find((p) => p.debut <= t)?.niveau ?? 0 };
    },
    async arreter() {
      arrete = true;
      this.vider();
      if (noeud) { noeud.onaudioprocess = null; noeud.disconnect(); }
      for (const piste of flux?.getTracks() ?? []) piste.stop();
      noeud = flux = null;
      const ferme = contexte;
      if (ferme) ferme.onstatechange = null;
      contexte = null;
      await ferme?.close().catch(() => {});
    },
  };
}

/** Une conversation : le micro d'abord (refusé, rien ne part), puis la connexion. */
export function converser({ ouvrir, moteur, surEtat, surMicroCoupe = () => {}, horloge = globalThis, maintenant = () => performance.now() }) {
  let etat = { etat: 'connexion', entendu: '', dit: '', niveau: 0, duree: 0, fin: '' };
  let socket = null, prete = false, raison = '', muet = false, ignorer = false, finParole = -Infinity;
  let entendu = '', dit = '', nouvelEntendu = true, nouveauDit = true;
  // Le temps se lit sur l'horloge, sans compter les tours : un onglet caché en saute.
  let ouverteA = null;
  const duree = () => (ouverteA === null ? 0 : Math.floor((maintenant() - ouverteA) / 1000));
  const publier = (change) => {
    if (Object.keys(change).every((cle) => etat[cle] === change[cle])) return;
    etat = { ...etat, ...change };
    surEtat(etat);
  };
  const envoyer = (message) => { if (socket?.readyState === 1) socket.send(JSON.stringify(message)); };
  const voix = () => (moteur.parle() ? 'parle' : 'ecoute');
  const terminer = (fin) => {
    if (etat.fin !== '') return;
    horloge.clearInterval(tic);
    horloge.clearTimeout(limite);
    const s = socket;
    socket = null;
    if (s) {
      s.onopen = s.onmessage = s.onerror = s.onclose = null;
      try { if (s.readyState === 1) s.send(JSON.stringify({ type: 'end' })); s.close(1000); } catch { /* Déjà fermée. */ }
    }
    void moteur.arreter();
    publier({ etat: 'fini', niveau: 0, duree: duree(), fin });
  };
  const tic = horloge.setInterval(() => {
    if (!prete || etat.fin !== '') return;
    const niveaux = moteur.niveaux();
    const change = etat.etat === 'ecoute' || etat.etat === 'parle' ? { etat: voix() } : {};
    const parle = (change.etat ?? etat.etat) === 'parle';
    publier({ ...change, duree: duree(), niveau: Math.round((parle ? niveaux.voix : muet ? 0 : niveaux.micro) * 100) / 100 });
  }, TIC);
  const limite = horloge.setTimeout(() => { if (!prete) terminer(finDeLaConversation(0, '', false)); }, OUVERTURE_MAX);
  const surMicro = (sons, frequence) => {
    if (!prete || muet || etat.fin !== '') return;
    const t = maintenant(), parle = moteur.parle();
    if (parle) finParole = t;
    envoyer({ type: 'audio', data: enTexte(ramener(filtrerEcho(sons, parle, t - finParole), frequence, MICRO_HZ)) });
  };
  const recevoir = (brut) => {
    if (etat.fin !== '') return;
    // Un message démesuré n'est pas de ce protocole : on raccroche plutôt que de le lire.
    if (typeof brut !== 'string' || brut.length > MESSAGE_MAX) return terminer('indisponible');
    let m;
    try { m = JSON.parse(brut); } catch { return; }
    if (m === null || typeof m !== 'object') return;
    const texte = typeof m.text === 'string' ? m.text : '';
    switch (m.type) {
      case 'ready': prete = true; ouverteA ??= maintenant(); if (muet) envoyer({ type: 'mute' }); publier({ etat: voix() }); break;
      case 'audio': {
        const sons = ignorer || !prete ? null : enSons(m.data);
        if (sons) { moteur.jouer(sons, VOIX_HZ); publier({ etat: 'parle' }); }
        break;
      }
      case 'interrupted': moteur.vider(); ignorer = false; nouveauDit = true; publier({ etat: 'ecoute' }); break;
      case 'heard':
        ignorer = false;
        entendu = ((nouvelEntendu ? '' : entendu) + texte).slice(-TEXTE_MAX);
        nouvelEntendu = false;
        nouveauDit = true;
        publier({ entendu: finDuTexte(entendu) });
        break;
      case 'said':
        if (ignorer) break;
        dit = ((nouveauDit ? '' : dit) + texte).slice(-TEXTE_MAX);
        nouveauDit = false;
        nouvelEntendu = true;
        publier({ dit: finDuTexte(dit) });
        break;
      case 'turn': ignorer = false; nouvelEntendu = nouveauDit = true; if (etat.etat === 'reflechit') publier({ etat: voix() }); break;
      case 'tool': publier({ etat: 'reflechit' }); break;
      case 'tool_done': publier({ etat: voix() }); break;
      case 'switching': publier({ etat: 'connexion' }); break;
      case 'end':
      case 'error': if (typeof m.reason === 'string') raison = m.reason; break;
    }
  };
  surEtat(etat);
  const pret = Promise.resolve().then(() => moteur.demarrer(surMicro)).then(
    () => {
      if (etat.fin !== '') return;
      try { socket = ouvrir(); } catch { terminer('indisponible'); return; }
      socket.onmessage = (e) => recevoir(e.data);
      socket.onclose = (e) => { socket = null; terminer(finDeLaConversation(e.code, raison, prete)); };
    },
    (erreur) => { void moteur.arreter(); terminer(/NotAllowed|Security|Permission/i.test(String(erreur?.name)) ? 'micro refuse' : 'indisponible'); },
  );
  return {
    pret,
    get fini() { return etat.fin !== ''; },
    raccrocher: () => terminer('raccroche'),
    micro(coupe) {
      if (etat.fin !== '' || coupe === muet) return;
      muet = coupe;
      envoyer({ type: coupe ? 'mute' : 'unmute' });
      surMicroCoupe(coupe);
    },
    couperParole() {
      if (etat.fin !== '' || !prete || !moteur.parle()) return;
      moteur.vider();
      ignorer = true;
      publier({ etat: 'ecoute' });
    },
    /** « ecrire … pendant l'appel » : comme si c'était dit. Rien ne part avant l'ouverture, ni après la fin. */
    ecrire(texte) {
      const mots = String(texte ?? '').trim().slice(0, ECRIT_MAX);
      if (mots === '' || !prete || etat.fin !== '') return;
      envoyer({ type: 'text', text: mots });
      ignorer = false;
      nouvelEntendu = nouveauDit = true;
      publier({ entendu: finDuTexte(mots), dit: '', ...(etat.etat === 'ecoute' ? { etat: 'reflechit' } : {}) });
    },
  };
}

let enCours = null;
/** « partout » : quitter la page ne termine pas la conversation. */
let suitLaPersonne = false;
const coupe = signal(false);
export const microDirectCoupe = () => coupe.v;
/** Une conversation tient le micro. */
export const conversationOuverte = () => enCours !== null && !enCours.fini;
/** « parler en direct avec … dans appel » : surEtat reçoit la fiche à chaque changement. */
export function parlerEnDirect(source, adresse, parametres, surEtat, partout = false) {
  if (enCours && !enCours.fini) return;
  suitLaPersonne = partout;
  coupe.v = false;
  const audio = moteurAudio();
  const demarrer = audio.demarrer.bind(audio);
  // Tout de suite, dans le clic : le navigateur ne donne le micro et le son qu'à un geste.
  let surMicro = () => {};
  const demarrage = demarrer((sons, frequence) => surMicro(sons, frequence));
  demarrage.catch(() => {});
  enCours = converser({
    ouvrir: () => { const { url, protocoles } = ouvertureEnDirect(source, adresse, parametres); return new WebSocket(url, protocoles); },
    moteur: Object.assign(audio, { demarrer: (f) => { surMicro = f; return demarrage; } }),
    surEtat,
    surMicroCoupe: (oui) => { coupe.v = oui; },
  });
}
export const raccrocherDirect = () => { enCours?.raccrocher(); };
export const couperMicroDirect = () => { enCours?.micro(true); };
export const activerMicroDirect = () => { enCours?.micro(false); };
export const couperParoleDirect = () => { enCours?.couperParole(); };
export const ecrireDirect = (texte) => { enCours?.ecrire(texte); };
/** La page (ou le composant) qui parle en direct se ferme : la conversation finit, le micro s'éteint. */
export const finirAvecLaPage = () => nettoyer(() => { if (!suitLaPersonne) raccrocherDirect(); });
globalThis.addEventListener?.('pagehide', raccrocherDirect);
// La conversation est celle d'une personne : elle ne survit pas à sa connexion.
globalThis.addEventListener?.('humalis:deconnexion', raccrocherDirect);
`;

export const SONS_JS = String.raw`// Produit par Humalis : les sons en cours, et les fils que la personne a remontés.
import { signal, nettoyer } from './moteur.js';

const sons = new Set();
const joue = signal(false);
/** Un son commence : \`arreter\` le fait taire. Rend de quoi dire qu'il a fini. */
export function suivreUnSon(arreter) {
  const son = { arreter };
  sons.add(son);
  joue.v = true;
  return () => { if (sons.delete(son)) joue.v = sons.size > 0; };
}
export const unSonJoue = () => joue.v;
export function arreterLesSons() {
  for (const son of [...sons]) try { son.arreter(); } catch { /* Déjà fini. */ }
  sons.clear();
  joue.v = false;
}
/** « jouer le son reponse » : le son d'une API ou d'un fichier choisi. */
export function jouerSonSuivi(adresse, volume, encore = true) {
  if (!adresse) return;
  // Montré « avec onde » : c'est son lecteur qui joue.
  const montre = globalThis.humalisOndes?.get(String(adresse));
  if (montre) {
    const fini = suivreUnSon(montre.arreter);
    for (const fin of ['ended', 'error', 'pause']) montre.audio.addEventListener(fin, fini, { once: true });
    void montre.jouer(volume);
    return;
  }
  // La page n'a pas encore posé son lecteur : la variable vient de changer.
  if (encore && globalThis.humalisOndes) { setTimeout(() => jouerSonSuivi(adresse, volume, false)); return; }
  const audio = new Audio(String(adresse));
  if (volume !== undefined) audio.volume = Math.max(0, Math.min(1, Number(volume) || 0));
  const fini = suivreUnSon(() => audio.pause());
  for (const fin of ['ended', 'error', 'pause']) audio.addEventListener(fin, fini);
  void audio.play().catch(fini);
}

const fils = new Map();
const etatDuFil = (nom) => {
  if (!fils.has(nom)) fils.set(nom, { remonte: signal(false), zone: null });
  return fils.get(nom);
};
export const filRemonte = (nom) => etatDuFil(nom).remonte.v;
/** Le fil dessiné sous ce nom dit où en est la personne ; il s'oublie avec la page. */
export function signalerFil(nom, zone) {
  const fil = etatDuFil(nom);
  fil.zone = zone;
  nettoyer(() => { if (fil.zone === zone) { fil.zone = null; fil.remonte.v = false; } });
  return ({ enBas }) => { if (fil.zone === zone) fil.remonte.v = !enBas; };
}
/** Revenir en bas passe par le défilement : le fil suit alors sa fin de nouveau (outils.js). */
export function allerEnBasDuFil(nom) {
  const { zone } = etatDuFil(nom);
  if (zone) zone.scrollTop = zone.scrollHeight;
}
`.replace(/\\`/g, '`');

/** Ce que serveur.js dit au module : où ouvrir, avec quoi. L'hôte est toujours celui de la source ; un jeton ne va jamais dans l'adresse. */
export const OUVERTURE_DIRECT_JS = String.raw`
/** « parler en direct » : l'adresse de la conversation. La session voyage par ses cookies, un jeton public par le sous-protocole. */
export function ouvertureEnDirect(nom, adresse, parametres) {
  const source = SOURCES[nom], base = new URL(source.base, globalThis.location?.href);
  const chemin = adresseSure(adresse).replace(/^\/+/, '');
  const url = new URL(base.href.replace(/\/+$/, '') + '/' + chemin);
  if (url.host !== base.host || !/^https?:$/.test(url.protocol)) throw new Error('adresse refusee');
  for (const [cle, valeur] of Object.entries(parametres)) if (valeur !== null && valeur !== undefined && valeur !== '') url.searchParams.set(cle, String(valeur));
  if (!url.searchParams.has('lang')) url.searchParams.set('lang', langueDesRequetes());
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return { url: url.href, protocoles: source.jeton ? ['astratra-live', 'jeton.' + source.jeton.valeur] : [] };
}
`;

/** Une phrase de voix, en JavaScript. `variable` : comment écrire dans la variable qui suit l'appel. */
export function actionVoixJs(a: ActionVoixRI, x: (v: Valeur) => string, adresse: (a: { adresse: string; morceaux?: MorceauAdresseRI[] }) => string, variable: (nom: string) => string): string {
  switch (a.operation) {
    case 'parler':
      return `parlerEnDirect(${JSON.stringify(a.source)}, ${adresse(a)}, { ${a.parametres.map((p) => `${JSON.stringify(p.cle)}: ${x(p.valeur)}`).join(', ')} }, (fiche) => { ${variable(a.variable)} = fiche; }${a.partout ? ', true' : ''});`;
    case 'ecrire':
      return `ecrireDirect(${x(a.texte)});`;
    // « dicter » : le champ et l'attente dépendent de la page (moteur/page.ts).
    case 'dicter':
      return '';
    case 'arreterDictee':
      return a.attendre ? 'await finDeLaDictee();' : 'arreterDictee();';
    case 'basDuFil':
      return `allerEnBasDuFil(${JSON.stringify(a.fil)});`;
    default:
      return `${{ raccrocher: 'raccrocherDirect', couperMicro: 'couperMicroDirect', activerMicro: 'activerMicroDirect', couperParole: 'couperParoleDirect', arreterSons: 'arreterLesSons', arreterEnregistrement: 'arreterEnregistrement', annulerEnregistrement: 'annulerEnregistrement', arreterReponse: 'arreterLesReponses' }[a.operation]}();`;
  }
}

export function valeurVoixJs(v: Extract<Valeur, { type: 'voix' }>): string {
  if (v.etat === 'filRemonte') return `filRemonte(${JSON.stringify(v.fil ?? '')})`;
  if (v.etat === 'enregistre') return 'unEnregistrementEnCours()';
  if (v.etat === 'dicte') return 'uneDicteeEnCours()';
  if (v.etat === 'dicteePossible') return 'dicteePossible()';
  return v.etat === 'microCoupe' ? 'microDirectCoupe()' : 'unSonJoue()';
}
