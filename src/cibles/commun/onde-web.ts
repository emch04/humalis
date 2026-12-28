/**
 * « audio … avec onde » et « onde du micro » sur le web et le bureau : le module `humalis/onde.js`.
 *
 * Le lecteur dessine le son lui-même : l'onde vient de ses octets, jamais d'un dessin inventé. Un son que le navigateur ne laisse
 * pas lire (un autre site) garde une ligne plate, qui avance pareil. « jouer le son x » d'un son montré ainsi passe par son lecteur.
 * L'onde du micro suit la voix pendant un enregistrement sans fenêtre ou une dictée ; hors de là, elle ne prend aucune place.
 */
export const NOMS_ONDE = ['lecteurOnde', 'ondeDuMicro'];

/** Le programme montre un son avec son onde. */
export const montreUneOnde = (objet: unknown): boolean => JSON.stringify(objet)?.includes('"onde":true') ?? false;

export const ONDE_JS = String.raw`// Produit par Humalis : l'onde d'un son, et celle de la voix.
import { nettoyer } from './moteur.js';

const TEXTES = {
  fr: { lire: 'Lire', pause: 'Mettre en pause', place: 'Position', vitesse: 'Vitesse', voix: 'Votre voix', muet: 'Ce son ne peut pas être lu.' },
  en: { lire: 'Play', pause: 'Pause', place: 'Position', vitesse: 'Speed', voix: 'Your voice', muet: 'This sound can’t be played.' },
  es: { lire: 'Reproducir', pause: 'Pausar', place: 'Posición', vitesse: 'Velocidad', voix: 'Tu voz', muet: 'Este sonido no se puede reproducir.' },
  pt: { lire: 'Reproduzir', pause: 'Pausar', place: 'Posição', vitesse: 'Velocidade', voix: 'A sua voz', muet: 'Este som não pode ser reproduzido.' },
};
const mot = (nom) => (TEXTES[document.documentElement.lang.slice(0, 2)] ?? TEXTES.fr)[nom];
const temps = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s) % 60).padStart(2, '0');
const element = (nom, classe, attributs = {}) => {
  const e = document.createElement(nom);
  if (classe) e.className = classe;
  for (const [cle, valeur] of Object.entries(attributs)) e.setAttribute(cle, valeur);
  return e;
};
const dessin = (chemin) => '<svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">' + chemin + '</svg>';
const LIRE = dessin('<path d="M4.2 2.3v11.4a.6.6 0 0 0 .92.5l8.9-5.7a.6.6 0 0 0 0-1l-8.9-5.7a.6.6 0 0 0-.92.5z"/>');
const PAUSE = dessin('<rect x="3" y="2" width="3.6" height="12" rx="1.2"/><rect x="9.4" y="2" width="3.6" height="12" rx="1.2"/>');

const BARRES = 48, VITESSES = [1, 1.25, 1.5, 2], TROP = 30 * 1024 * 1024;
/** Les lecteurs montrés, par adresse : « jouer le son x » s'en sert (sons.js). */
const lecteurs = (globalThis.humalisOndes ??= new Map());
let enLecture = null;

/** La hauteur de chaque barre, de 0 à 1, lue dans le son. Rien si le navigateur ne laisse pas le lire. */
async function hauteurs(adresse) {
  const Contexte = globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext;
  if (!Contexte) return null;
  try {
    // Un son reçu par la page est déjà là (serveur.js) : le relire demanderait une permission de plus au site.
    const recu = globalThis.humalisMedias?.get(adresse)?.octets;
    let octets;
    if (recu) octets = recu.slice().buffer;
    else {
      const reponse = await fetch(adresse);
      if (!reponse.ok || Number(reponse.headers.get('content-length')) > TROP) return null;
      octets = await reponse.arrayBuffer();
    }
    if (octets.byteLength > TROP) return null;
    const son = (await new Contexte(1, 1, 22050).decodeAudioData(octets)).getChannelData(0);
    const pas = son.length / BARRES, lues = [];
    for (let b = 0; b < BARRES; b++) {
      let somme = 0, n = 0;
      const saut = Math.max(1, Math.floor(pas / 400));
      for (let i = Math.floor(b * pas); i < (b + 1) * pas && i < son.length; i += saut) { somme += son[i] * son[i]; n++; }
      lues.push(Math.sqrt(somme / Math.max(1, n)));
    }
    const haut = Math.max(...lues);
    return haut > 0.0005 ? lues.map((v) => Math.sqrt(v / haut)) : null;
  } catch { return null; }
}

export function lecteurOnde(adresse, description, boucle = false) {
  const zone = element('span', 'humalis-lecteur-onde', { role: 'group', 'aria-label': description ?? '' });
  if (!adresse) { zone.hidden = true; return zone; }
  const audio = new Audio();
  audio.preload = 'metadata'; audio.src = String(adresse); audio.loop = boucle;
  const bouton = element('button', 'humalis-lecteur-onde-bouton', { type: 'button' });
  const piste = element('span', 'humalis-lecteur-onde-piste', { role: 'slider', tabindex: '0', 'aria-label': mot('place'), 'aria-valuemin': '0' });
  const heure = element('span', 'humalis-lecteur-onde-temps', { 'aria-hidden': 'true' });
  const rapide = element('button', 'humalis-lecteur-onde-vitesse', { type: 'button' });
  const barres = Array.from({ length: BARRES }, () => piste.appendChild(element('i')));
  zone.append(bouton, piste, heure, rapide);

  // Certains formats n'annoncent leur durée qu'une fois lus en entier.
  const duree = () => (Number.isFinite(audio.duration) ? audio.duration : 0);
  let image = 0, vitesse = 0;
  const montrer = () => {
    const total = duree(), part = total > 0 ? Math.min(1, audio.currentTime / total) : 0;
    barres.forEach((b, i) => b.toggleAttribute('data-lue', part > 0 && i < Math.round(part * BARRES)));
    heure.textContent = temps(audio.currentTime > 0 || total === 0 ? audio.currentTime : total);
    piste.setAttribute('aria-valuemax', String(Math.round(total)));
    piste.setAttribute('aria-valuenow', String(Math.round(audio.currentTime)));
    piste.setAttribute('aria-valuetext', temps(audio.currentTime) + ' / ' + temps(total));
  };
  const suivre = () => { montrer(); if (!audio.paused) image = requestAnimationFrame(suivre); };
  const etat = () => {
    const joue = !audio.paused;
    bouton.innerHTML = joue ? PAUSE : LIRE;
    bouton.setAttribute('aria-label', joue ? mot('pause') : mot('lire'));
    cancelAnimationFrame(image);
    suivre();
  };
  const lire = () => {
    if (enLecture && enLecture !== audio) enLecture.pause();
    enLecture = audio;
    return audio.play().catch(() => { etat(); });
  };
  const aller = (secondes) => { if (duree() > 0) { audio.currentTime = Math.max(0, Math.min(duree(), secondes)); montrer(); } };
  const auDoigt = (e) => { const cadre = piste.getBoundingClientRect(); aller(((e.clientX - cadre.left) / cadre.width) * duree()); };

  bouton.addEventListener('click', () => { if (audio.paused) void lire(); else audio.pause(); });
  rapide.addEventListener('click', () => { vitesse = (vitesse + 1) % VITESSES.length; regler(); });
  const regler = () => {
    audio.playbackRate = VITESSES[vitesse];
    const dit = String(VITESSES[vitesse]).replace('.', document.documentElement.lang.startsWith('en') ? '.' : ',') + '×';
    rapide.textContent = dit;
    rapide.setAttribute('aria-label', mot('vitesse') + ' ' + dit);
  };
  piste.addEventListener('pointerdown', (e) => { if (e.button === 0) { piste.setPointerCapture(e.pointerId); auDoigt(e); } });
  piste.addEventListener('pointermove', (e) => { if (piste.hasPointerCapture(e.pointerId)) auDoigt(e); });
  piste.addEventListener('keydown', (e) => {
    const pas = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key];
    if (pas === undefined && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    aller(e.key === 'Home' ? 0 : e.key === 'End' ? duree() : audio.currentTime + pas);
  });
  // « data-fini » : lu jusqu'au bout, sans avoir été mis en pause. Un style peut alors retirer le lecteur.
  let suivi = false;
  audio.addEventListener('play', () => { suivi = true; delete zone.dataset.fini; });
  audio.addEventListener('pause', () => { if (!audio.ended) suivi = false; });
  for (const nom of ['play', 'pause', 'ended']) audio.addEventListener(nom, etat);
  for (const nom of ['loadedmetadata', 'durationchange', 'seeked']) audio.addEventListener(nom, montrer);
  audio.addEventListener('ended', () => { if (!audio.loop) { audio.currentTime = 0; montrer(); if (suivi) zone.dataset.fini = ''; suivi = false; } });
  audio.addEventListener('error', () => { zone.dataset.muet = ''; bouton.disabled = true; heure.textContent = ''; zone.title = mot('muet'); });
  regler();
  etat();
  zone.dataset.lecture = '';
  void hauteurs(audio.src).then((lues) => {
    delete zone.dataset.lecture;
    if (lues) lues.forEach((h, i) => barres[i].style.setProperty('--h', h.toFixed(3)));
    else zone.dataset.plate = '';
  });
  const moi = { jouer: (volume) => { if (volume !== undefined) audio.volume = Math.max(0, Math.min(1, Number(volume) || 0)); return lire(); }, arreter: () => audio.pause(), audio };
  lecteurs.set(String(adresse), moi);
  nettoyer(() => {
    cancelAnimationFrame(image);
    audio.pause(); audio.removeAttribute('src'); audio.load();
    if (enLecture === audio) enLecture = null;
    if (lecteurs.get(String(adresse)) === moi) lecteurs.delete(String(adresse));
  });
  return zone;
}

// ─── La voix ──────────────────────────────────────────────────────────────
/** Ce que le micro fait en ce moment : enregistrement.js donne son flux, dictee.js dit qu'elle se prépare, puis qu'elle écoute. */
let micro = null;
const quiEcoute = new Set();
globalThis.humalisMicro = (etat) => { micro = etat; for (const f of quiEcoute) f(); };

const TOUS_LES = 50, LARGE = 3, ENTRE = 3;
/** Une voix posée remplit l'onde, un murmure la fait vivre, un silence reste un point. */
const hauteurDeVoix = (niveau) => Math.min(1, Math.max(0, (Math.sqrt(niveau) - 0.06) * 2.1));

export function ondeDuMicro() {
  const zone = element('span', 'humalis-onde-micro', { role: 'img', 'aria-label': mot('voix') });
  const toile = zone.appendChild(element('canvas'));
  const heure = zone.appendChild(element('span', 'humalis-onde-micro-temps', { 'aria-hidden': 'true' }));
  let contexte = null, prete = null, image = 0, debut = 0, dernier = 0, tour = 0;
  let niveaux = [];

  const eteindre = () => {
    tour++;
    cancelAnimationFrame(image);
    if (prete) for (const piste of prete.getTracks()) piste.stop();
    prete = null;
    void contexte?.close?.().catch(() => {});
    contexte = null;
    zone.hidden = true;
  };
  const allumer = async () => {
    eteindre();
    if (!micro) return;
    const mien = tour, attente = micro.attente === true;
    niveaux = []; debut = performance.now(); dernier = debut;
    zone.hidden = false;
    let mesurer = () => 0;
    const dessiner = (maintenant) => {
      if (mien !== tour) return;
      // Pas encore ouvert : une ligne au repos, sans temps qui passe.
      if (attente) debut = dernier = maintenant;
      while (maintenant - dernier >= TOUS_LES) { dernier += TOUS_LES; niveaux.push(hauteurDeVoix(mesurer())); }
      const large = toile.clientWidth, haut = toile.clientHeight, echelle = devicePixelRatio || 1;
      if (toile.width !== Math.round(large * echelle) || toile.height !== Math.round(haut * echelle)) { toile.width = Math.round(large * echelle); toile.height = Math.round(haut * echelle); }
      const c = toile.getContext('2d'), pas = LARGE + ENTRE, places = Math.ceil(large / pas) + 1, glisse = ((maintenant - dernier) / TOUS_LES) * pas;
      if (niveaux.length > places) niveaux.splice(0, niveaux.length - places);
      c.setTransform(echelle, 0, 0, echelle, 0, 0);
      c.clearRect(0, 0, large, haut);
      c.fillStyle = getComputedStyle(zone).color;
      for (let k = 0; k < places; k++) {
        const niveau = niveaux[niveaux.length - 1 - k], h = niveau === undefined ? LARGE : Math.max(LARGE, niveau * haut), x = large - (k + 1) * pas - glisse + ENTRE;
        c.globalAlpha = niveau === undefined ? 0.28 : 1;
        c.beginPath();
        c.roundRect(x, (haut - h) / 2, LARGE, h, LARGE / 2);
        c.fill();
      }
      heure.textContent = attente ? '' : temps((maintenant - debut) / 1000);
      image = requestAnimationFrame(dessiner);
    };
    image = requestAnimationFrame(dessiner);
    if (attente) return;
    try {
      // La dictée garde son écoute pour elle : l'onde ouvre la sienne, et la rend avec elle.
      const flux = micro.flux ?? (prete = await navigator.mediaDevices.getUserMedia({ audio: true }));
      if (mien !== tour) { if (flux !== micro?.flux) for (const piste of flux.getTracks()) piste.stop(); return; }
      contexte = new (globalThis.AudioContext ?? globalThis.webkitAudioContext)();
      void contexte.resume?.().catch(() => {});
      const analyse = contexte.createAnalyser(), sons = new Float32Array(1024);
      analyse.fftSize = 1024;
      contexte.createMediaStreamSource(flux).connect(analyse);
      mesurer = () => { analyse.getFloatTimeDomainData(sons); let somme = 0; for (const s of sons) somme += s * s; return Math.sqrt(somme / sons.length); };
    } catch { /* Sans micro à elle, l'onde reste au repos : l'enregistrement ou la dictée continue. */ }
  };
  const suivre = () => { void allumer(); };
  quiEcoute.add(suivre);
  suivre();
  nettoyer(() => { quiEcoute.delete(suivre); eteindre(); });
  return zone;
}
`;
