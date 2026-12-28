/**
 * Les jeux sur le web et le bureau : le module `humalis/jeux.js` du
 * moteur (scène sur un canvas, boucle de 60 pas par seconde, clavier, manettes, doigt, sons) et
 * l'écriture des formes, des valeurs et des sons en JavaScript.
 *
 * La même règle de collision est écrite deux fois : en JavaScript pour la page (`JEUX_JS`), et en
 * TypeScript pour le HTML de départ (`collision`). tests/jeux.test.ts vérifie qu'elles s'accordent.
 */
import type { NoeudVue, Test, Valeur } from '../../ri/types.js';
import type { FormeRI, SceneRI, ValeurJeuRI, ActionSonRI, ActionPhysiqueRI } from '../../ri/jeux.js';
import { camel } from '../web/noms.js';
import { EPAISSEUR_LIGNE, repereNonLu } from '../../ri/jeux.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import { FORMULES_SON_JS } from './son3d.js';
import type { CarteTuilesRI } from '../../ri/tuiles.js';
import { ESPACE_PAR_DESSUS, MARGE_PAR_DESSUS } from './vue-dessus.js';
import { filtrerMesures } from './mesures-scene.js';

/** Les noms que le module exporte : une variable du programme ne peut pas les cacher. */
export const NOMS_JEUX = ['sceneHumalis', 'boucleDeJeu', 'jeuTouche', 'jeuBouton', 'jeuAxe', 'jeuSceneTouchee', 'jeuPoint', 'jeuCollision', 'jeuCollisions', 'jouerSon', 'jouerMusique', 'arreterMusique', 'jeuDoigts', 'jeuDeplacer', 'jeuRebondir', 'jeuVibrer', 'jeuSouris'];

/** L'indice de chaque bouton dans la disposition standard des manettes (W3C Gamepad, « standard »). */
export const BOUTONS_STANDARD: Record<string, number> = { a: 0, b: 1, x: 2, y: 3, 'epaule gauche': 4, 'epaule droite': 5, 'gachette gauche': 6, 'gachette droite': 7, menu: 9, haut: 12, bas: 13, gauche: 14, droite: 15 };

const chaine = (texte: string) => JSON.stringify(texte);

// ─── La collision, à la compilation ───────────────────────────────────────

type Forme = { x?: unknown; y?: unknown; largeur?: unknown; hauteur?: unknown; rayon?: unknown };

/** Vrai si deux formes (rectangle : x, y, largeur, hauteur ; cercle : x, y, rayon) se touchent, bords compris. */
export function collision(a: Forme, b: Forme): boolean {
  const n = (v: unknown) => (typeof v === 'number' ? v : Number.NaN);
  const cercle = (f: Forme) => typeof f.rayon === 'number';
  if (cercle(a) && cercle(b)) {
    const dx = n(a.x) - n(b.x);
    const dy = n(a.y) - n(b.y);
    const r = n(a.rayon) + n(b.rayon);
    return dx * dx + dy * dy <= r * r;
  }
  if (cercle(a) || cercle(b)) {
    const [c, r] = cercle(a) ? [a, b] : [b, a];
    const px = Math.max(n(r.x), Math.min(n(c.x), n(r.x) + n(r.largeur)));
    const py = Math.max(n(r.y), Math.min(n(c.y), n(r.y) + n(r.hauteur)));
    const dx = n(c.x) - px;
    const dy = n(c.y) - py;
    return dx * dx + dy * dy <= n(c.rayon) * n(c.rayon);
  }
  return n(a.x) <= n(b.x) + n(b.largeur) && n(b.x) <= n(a.x) + n(a.largeur) && n(a.y) <= n(b.y) + n(b.hauteur) && n(b.y) <= n(a.y) + n(a.hauteur);
}

// ─── Le module de la page ─────────────────────────────────────────────────

/** `humalis/jeux.js` : importe le moteur (signal, effet, nettoyer…) et imageDuSite. */
const JEUX_JS_SOURCE = String.raw`// Produit par Humalis : les scènes, « a chaque image », le clavier, les manettes, le doigt et les sons.
import { signal, effet, nettoyer, sansSuivi, signalerErreur } from './moteur.js';
import { imageDuSite, sinusExactHumalis, cosinusExactHumalis, puissanceExacteHumalis } from './outils.js';
import { CARTES } from './cartes.js';
import { noterTempsLogique, enregistrerImageMesures, attacherBandeauMesures } from './mesures.js'; // @mesures

const PAS = 1000 / 60;
/** Augmente à chaque image d'une partie : les scènes (2d et 3d) se redessinent. */
export const tic = signal(0);

// ─── Le clavier ───
const tenues = new Set();
const NOMMEES = { ArrowLeft: 'gauche', ArrowRight: 'droite', ArrowUp: 'haut', ArrowDown: 'bas', ' ': 'espace', Spacebar: 'espace', Enter: 'entree', Escape: 'echap', Tab: 'tab', Delete: 'suppr', Backspace: 'retour', Home: 'debut', End: 'fin', '+': 'plus', '-': 'moins', Shift: 'maj', Control: 'controle', Alt: 'alt', Meta: 'controle' };
function nomDeTouche(e) {
  if (NOMMEES[e.key]) return NOMMEES[e.key];
  const k = e.key?.length === 1 ? e.key.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() : '';
  return /^[a-z0-9]$/.test(k) ? k : undefined;
}
let boucles = 0;
const dansUnChamp = (e) => e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable="true"]');
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    const nom = nomDeTouche(e);
    if (nom === undefined || dansUnChamp(e)) return;
    tenues.add(nom);
    // Pendant une partie, les flèches et l'espace font jouer, pas défiler la page.
    if (boucles > 0 && ['gauche', 'droite', 'haut', 'bas', 'espace'].includes(nom)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    const nom = nomDeTouche(e);
    if (nom !== undefined) tenues.delete(nom);
    if (e.key === 'Meta') tenues.clear();
  });
  window.addEventListener('blur', () => tenues.clear());
}
export function jeuTouche(nom) {
  return tenues.has(nom);
}

// ─── Les manettes ───
const BOUTONS = ${JSON.stringify(BOUTONS_STANDARD)};
let manettes = [];
function lireManettes() {
  const lues = typeof navigator !== 'undefined' && navigator.getGamepads ? [...navigator.getGamepads()] : [];
  manettes = lues.filter((m) => m && m.connected);
}
const zoneMorte = (v) => (Math.abs(v) < 0.15 ? 0 : Math.max(-1, Math.min(1, v)));
export function jeuBouton(nom, numero = 1) {
  const m = manettes[numero - 1];
  const b = m?.buttons[BOUTONS[nom]];
  return Boolean(b && (b.pressed || b.value > 0.5));
}
export function jeuAxe(axe, numero = 1) {
  const m = manettes[numero - 1];
  if (!m) return 0;
  const v = zoneMorte(m.axes[axe === 'horizontal' ? 0 : 1] ?? 0);
  if (v !== 0) return v;
  const [moins, plus] = axe === 'horizontal' ? ['gauche', 'droite'] : ['haut', 'bas'];
  return (jeuBouton(plus, numero) ? 1 : 0) - (jeuBouton(moins, numero) ? 1 : 0);
}

// ─── La souris ───
// Le mouvement s'accumule entre deux pas ; le premier pas d'une image le prend, les pas de rattrapage n'ont rien.
// Il compte quand la souris est capturée (un clic dans une scène 3d), ou quand on glisse, bouton ou doigt enfoncé.
let sourisCumul = { x: 0, y: 0 };
let sourisPas = { x: 0, y: 0 };
if (typeof window !== 'undefined') {
  window.addEventListener('pointermove', (e) => {
    if (typeof document !== 'undefined' && document.pointerLockElement) {
      sourisCumul.x += e.movementX || 0;
      sourisCumul.y += e.movementY || 0;
    } else if (e.buttons) {
      sourisCumul.x += e.movementX || 0;
      sourisCumul.y += e.movementY || 0;
    }
  });
}
function prendreLaSouris() {
  sourisPas = sourisCumul;
  sourisCumul = { x: 0, y: 0 };
}
/** « axe horizontal de la souris » : le mouvement depuis le pas d'avant, à peu près en degrés (0,2 par pixel). */
export function jeuSouris(axe) {
  return (axe === 'horizontal' ? sourisPas.x : sourisPas.y) * 0.2;
}

// ─── Le doigt ───
// Les places sont gardées dans les coordonnées de la scène à l'écran ; la caméra les rend dans celles du monde.
const doigts = new Map();
const etatDuDoigt = (id) => {
  let d = doigts.get(id);
  if (!d) doigts.set(id, (d = { pose: false, x: 0, y: 0, poses: new Map(), camera: { x: 0, y: 0, z: 1 } }));
  return d;
};
const dansLeMonde = (d, x, y) => ({ x: d.camera.x + x / d.camera.z, y: d.camera.y + y / d.camera.z });
export function jeuSceneTouchee(id) {
  return etatDuDoigt(id).pose;
}
export function jeuPoint(id) {
  const d = etatDuDoigt(id);
  return dansLeMonde(d, d.x, d.y);
}
/** « pour chaque doigt sur "niveau" » : les doigts posés (la souris enfoncée compte pour un), dans l'ordre de la pose. */
export function jeuDoigts(id) {
  const d = etatDuDoigt(id);
  return [...d.poses.values()].map((p) => dansLeMonde(d, p.x, p.y));
}

// ─── Les collisions ───
const nombre = (v) => (typeof v === 'number' ? v : NaN);
/** En 3d (les deux fiches ont z) : des boîtes centrées (largeur, hauteur, profondeur) ou des sphères (rayon). */
function collision3d(a, b) {
  const sphere = (f) => typeof f.rayon === 'number';
  const c = (f) => [nombre(f.x), nombre(f.y), nombre(f.z)];
  const d = (f) => [nombre(f.largeur) / 2, nombre(f.hauteur) / 2, nombre(f.profondeur) / 2];
  if (sphere(a) && sphere(b)) {
    const [p, q] = [c(a), c(b)];
    const r = nombre(a.rayon) + nombre(b.rayon);
    return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 <= r * r;
  }
  if (sphere(a) || sphere(b)) {
    const [s, k] = sphere(a) ? [a, b] : [b, a];
    const [p, q, e] = [c(s), c(k), d(k)];
    let somme = 0;
    for (let i = 0; i < 3; i++) somme += (p[i] - Math.max(q[i] - e[i], Math.min(p[i], q[i] + e[i]))) ** 2;
    return somme <= nombre(s.rayon) ** 2;
  }
  const [p, q, ea, eb] = [c(a), c(b), d(a), d(b)];
  return [0, 1, 2].every((i) => Math.abs(p[i] - q[i]) <= ea[i] + eb[i]);
}
// La physique (physique.js) : « touche » devient un vrai contact quand les deux fiches sont des corps.
let contacts;
export function definirContacts(f) {
  contacts = f;
}
export function jeuCollision(a, b) {
  if (a == null || b == null) return false;
  if (typeof a.z === 'number' && typeof b.z === 'number') {
    const contact = contacts?.(a, b);
    return contact === undefined ? collision3d(a, b) : contact;
  }
  const cercle = (f) => typeof f.rayon === 'number';
  if (cercle(a) && cercle(b)) {
    const dx = nombre(a.x) - nombre(b.x), dy = nombre(a.y) - nombre(b.y), r = nombre(a.rayon) + nombre(b.rayon);
    return dx * dx + dy * dy <= r * r;
  }
  if (cercle(a) || cercle(b)) {
    const [c, r] = cercle(a) ? [a, b] : [b, a];
    const px = Math.max(nombre(r.x), Math.min(nombre(c.x), nombre(r.x) + nombre(r.largeur)));
    const py = Math.max(nombre(r.y), Math.min(nombre(c.y), nombre(r.y) + nombre(r.hauteur)));
    const dx = nombre(c.x) - px, dy = nombre(c.y) - py;
    return dx * dx + dy * dy <= nombre(c.rayon) * nombre(c.rayon);
  }
  return nombre(a.x) <= nombre(b.x) + nombre(b.largeur) && nombre(b.x) <= nombre(a.x) + nombre(a.largeur) && nombre(a.y) <= nombre(b.y) + nombre(b.hauteur) && nombre(b.y) <= nombre(a.y) + nombre(a.hauteur);
}
export function jeuCollisions(liste, autre, contraire) {
  return (liste ?? []).filter((f) => jeuCollision(f, autre) !== Boolean(contraire));
}

// ─── Déplacer, rebondir ───
/** La boîte d'une fiche : un rectangle (x, y, largeur, hauteur), ou le carré autour d'un cercle (x, y au centre). */
function boiteDe(f, phrase) {
  if (f == null || typeof f !== 'object') throw new Error('« ' + phrase + ' » attend une fiche avec x et y, et largeur et hauteur ou rayon.');
  if (typeof f.rayon === 'number') return { x: nombre(f.x) - f.rayon, y: nombre(f.y) - f.rayon, l: 2 * f.rayon, h: 2 * f.rayon, r: f.rayon };
  return { x: nombre(f.x), y: nombre(f.y), l: nombre(f.largeur), h: nombre(f.hauteur), r: undefined };
}
export { boiteDe };
const resultat = (b, vx, vy) => ({ x: b.r === undefined ? b.x : b.x + b.r, y: b.r === undefined ? b.y : b.y + b.r, vx, vy });
const grilles = new Map();
function grilleDe(fichier, couche) {
  const cle = fichier + '\u0000' + couche;
  let g = grilles.get(cle);
  if (!g) {
    const carte = CARTES[fichier];
    const c = carte?.couches.find((k) => k.nom === couche);
    if (!c) throw new Error('la carte « ' + fichier + ' » n’a pas de couche « ' + couche + ' ».');
    g = { carte, cases: Int32Array.from(c.donnees.split(','), Number) };
    grilles.set(cle, g);
  }
  return g;
}
const placesDesCartes = new Map();
/** « deplacer heros sans traverser la couche "murs" de "niveau1.tmj" » : avance en x, puis en y, sans entrer dans une case pleine. */
export function jeuDeplacer(f, fichier, couche) {
  const b = boiteDe(f, 'deplacer');
  let vx = nombre(f.vx), vy = nombre(f.vy);
  const { carte, cases } = grilleDe(fichier, couche);
  const place = placesDesCartes.get(fichier) ?? { x: 0, y: 0 };
  const tl = carte.largeurTuile, th = carte.hauteurTuile;
  const pleine = (c, r) => c >= 0 && r >= 0 && c < carte.colonnes && r < carte.lignes && cases[r * carte.colonnes + c] !== 0;
  const colonne = (x) => Math.floor((x - place.x) / tl);
  const rangee = (y) => Math.floor((y - place.y) / th);
  // Les cases couvertes par [a, b) : de la case de a à celle juste avant b.
  const derniereColonne = (x) => Math.ceil((x - place.x) / tl) - 1;
  const derniereRangee = (y) => Math.ceil((y - place.y) / th) - 1;
  const ecart = 1 / 60;
  if (vx !== 0) {
    const nx = b.x + vx * ecart;
    const r0 = rangee(b.y), r1 = derniereRangee(b.y + b.h);
    const pleineDans = (c) => { for (let r = r0; r <= r1; r++) if (pleine(c, r)) return true; return false; };
    let arret;
    if (vx > 0) {
      for (let c = derniereColonne(b.x + b.l) + 1; c <= derniereColonne(nx + b.l); c++) if (pleineDans(c)) { arret = c * tl + place.x - b.l; break; }
    } else {
      for (let c = colonne(b.x) - 1; c >= colonne(nx); c--) if (pleineDans(c)) { arret = (c + 1) * tl + place.x; break; }
    }
    if (arret === undefined) b.x = nx;
    else { b.x = arret; vx = 0; }
  }
  let sol = false;
  if (vy !== 0) {
    const ny = b.y + vy * ecart;
    const c0 = colonne(b.x), c1 = derniereColonne(b.x + b.l);
    const pleineDans = (r) => { for (let c = c0; c <= c1; c++) if (pleine(c, r)) return true; return false; };
    let arret;
    if (vy > 0) {
      for (let r = derniereRangee(b.y + b.h) + 1; r <= derniereRangee(ny + b.h); r++) if (pleineDans(r)) { arret = r * th + place.y - b.h; break; }
    } else {
      for (let r = rangee(b.y) - 1; r >= rangee(ny); r--) if (pleineDans(r)) { arret = (r + 1) * th + place.y; break; }
    }
    if (arret === undefined) b.y = ny;
    else { b.y = arret; sol = vy > 0; vy = 0; }
  }
  // « au_sol » s’écrit « auSol » en JavaScript, comme tout champ du programme.
  return { ...resultat(b, vx, vy), auSol: sol };
}
/** « rebondir balle sur raquette » : sortie par le côté le moins enfoncé, la vitesse change de signe sur cet axe. */
export function jeuRebondir(f, obstacle) {
  const a = boiteDe(f, 'rebondir'), o = boiteDe(obstacle, 'rebondir');
  let vx = nombre(f.vx), vy = nombre(f.vy);
  const ex = Math.min(a.x + a.l - o.x, o.x + o.l - a.x);
  const ey = Math.min(a.y + a.h - o.y, o.y + o.h - a.y);
  if (!(ex >= 0 && ey >= 0)) return resultat(a, vx, vy);
  if (ex < ey) {
    if (a.x + a.l / 2 < o.x + o.l / 2) { a.x = o.x - a.l; vx = -Math.abs(vx); }
    else { a.x = o.x + o.l; vx = Math.abs(vx); }
  } else if (a.y + a.h / 2 < o.y + o.h / 2) { a.y = o.y - a.h; vy = -Math.abs(vy); }
  else { a.y = o.y + o.h; vy = Math.abs(vy); }
  return resultat(a, vx, vy);
}

// ─── La vibration ───
export function jeuVibrer(duree, numero = 1) {
  const m = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads()[numero - 1] : undefined;
  const ms = Math.max(0, Math.min(5000, (Number(duree) || 0) * 1000));
  m?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: 0.8, weakMagnitude: 0.6 }).catch(() => {});
}

// ─── Les sons ───
let contexte;
let geste = false;
const tampons = new Map();
let musique;
function sonDe(adresse) {
  contexte ??= new (window.AudioContext || window.webkitAudioContext)();
  let t = tampons.get(adresse);
  if (!t) {
    t = fetch(adresse).then((r) => {
      if (!r.ok) throw new Error('le son « ' + adresse + ' » est introuvable.');
      return r.arrayBuffer();
    }).then((o) => contexte.decodeAudioData(o));
    t.catch(signalerErreur);
    tampons.set(adresse, t);
  }
  return t;
}
if (typeof window !== 'undefined') {
  // Rien ne sonne avant le premier geste de la personne (les navigateurs l'imposent ; Humalis le fait partout).
  const premier = () => {
    geste = true;
    contexte?.resume();
    if (musique && musique.paused && musique.voulue) musique.play().catch(() => {});
  };
  for (const type of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(type, premier, { capture: true, passive: true });
  // L'onglet caché : la partie s'arrête, les sons en boucle aussi.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) contexte?.suspend?.();
    else if (geste) contexte?.resume?.();
  });
}
const volumeDe = (v) => (v === undefined ? 1 : Math.max(0, Math.min(1, Number(v) || 0)));
/** L'écouteur d'une scène 3d : rend la place (x, y, z) d'une fiche d'où vient un son, ou undefined. */
let ecouteur;
export function definirEcouteur(f) {
  ecouteur = f;
}
export function jouerSon(adresse, volume, depuis) {
  if (!geste || typeof window === 'undefined') return;
  // « depuis voiture » : le son est placé dans la scène 3d, entendu depuis la caméra.
  const centre = depuis !== undefined && ecouteur ? ecouteur(depuis) : undefined;
  if (centre && auditeur3d) {
    jouerSon3d(adresse, volume, centre);
    return;
  }
  const place = { balance: 0, volume: 1 };
  sonDe(adresse).then((tampon) => {
    const source = contexte.createBufferSource();
    const gain = contexte.createGain();
    gain.gain.value = volumeDe(volume) * place.volume;
    source.buffer = tampon;
    let suite = source.connect(gain);
    if (place.balance && contexte.createStereoPanner) {
      const panneau = contexte.createStereoPanner();
      panneau.pan.value = Math.max(-1, Math.min(1, place.balance));
      suite = suite.connect(panneau);
    }
    suite.connect(contexte.destination);
    source.start();
  }, () => {});
}
export function jouerMusique(adresse, boucle, volume) {
  if (typeof window === 'undefined') return;
  if (!musique || musique.adresseHumalis !== adresse) {
    musique?.pause();
    musique = new Audio(adresse);
    musique.adresseHumalis = adresse;
  }
  musique.loop = Boolean(boucle);
  musique.volume = volumeDe(volume);
  musique.voulue = true;
  if (geste) musique.play().catch(() => {});
}
export function arreterMusique() {
  if (!musique) return;
  musique.voulue = false;
  musique.pause();
  musique.currentTime = 0;
}

// ─── Le son 3d : l'auditeur est la caméra ; chaque source a sa direction (HRTF), sa baisse avec la
// distance, son Doppler et son passe-bas (murs), calculés par les formules communes, les mêmes sur chaque plateforme.
${FORMULES_SON_JS}
const PAS_SON = 1 / 60;
/** Les sources des scènes 3d, par clé (scène, ligne, rang) ; la réverbération partagée ; le dernier auditeur. */
const sources3d = new Map();
let reverbe;
let humideScene = 0, dureeReverbe = 0;
let auditeur3d;
function reponseReverbe(duree) {
  // Un bruit qui décroît de 60 dB en « duree » secondes : la même suite de nombres à chaque fois.
  const n = Math.max(1, Math.round(contexte.sampleRate * Math.min(6, duree)));
  const tampon = contexte.createBuffer(2, n, contexte.sampleRate);
  let graine = 22222;
  for (let k = 0; k < 2; k++) {
    const d = tampon.getChannelData(k);
    for (let i = 0; i < n; i++) {
      graine = (Math.imul(graine, 1103515245) + 12345) >>> 0;
      d[i] = ((graine / 4294967296) * 2 - 1) * puissanceExacteHumalis(10, (-3 * i) / n);
    }
  }
  return tampon;
}
function busReverbe() {
  if (!reverbe) {
    reverbe = { entree: contexte.createGain(), convolution: contexte.createConvolver() };
    reverbe.entree.connect(reverbe.convolution);
    reverbe.convolution.connect(contexte.destination);
  }
  return reverbe;
}
const viser = (param, valeur, t, temps = 0.02) => {
  if (param.setTargetAtTime) param.setTargetAtTime(valeur, t, temps);
  else param.value = valeur;
};
function placerPanneau(panneau, p, t) {
  if (panneau.positionX) { viser(panneau.positionX, p[0], t); viser(panneau.positionY, p[1], t); viser(panneau.positionZ, p[2], t); }
  else panneau.setPosition(p[0], p[1], p[2]);
}
/** Une voix : la source → sa direction (HRTF) → son passe-bas → son gain → les haut-parleurs, et une part vers la réverbération. */
function voix3d(tampon, boucle) {
  const source = contexte.createBufferSource();
  source.buffer = tampon;
  source.loop = boucle;
  const panneau = contexte.createPanner();
  panneau.panningModel = 'HRTF';
  // La baisse du navigateur est coupée : Humalis applique la sienne (gainDistanceHumalis).
  panneau.distanceModel = 'linear';
  panneau.rolloffFactor = 0;
  panneau.refDistance = 1;
  panneau.maxDistance = 100000;
  const passeBas = contexte.createBiquadFilter();
  passeBas.type = 'lowpass';
  passeBas.frequency.value = COUPURE_LIBRE;
  passeBas.Q.value = Math.SQRT1_2;
  const gain = contexte.createGain();
  gain.gain.value = 0;
  const envoi = contexte.createGain();
  envoi.gain.value = humideScene;
  source.connect(panneau).connect(passeBas).connect(gain);
  gain.connect(contexte.destination);
  gain.connect(envoi);
  envoi.connect(busReverbe().entree);
  return { source, panneau, passeBas, gain, envoi };
}
function eteindre(v, t) {
  if (!v.voix) return;
  v.voix.gain.gain.cancelScheduledValues?.(t);
  viser(v.voix.gain.gain, 0, t, FONDU_ARRET_SON / 4);
  try { v.voix.source.stop(t + FONDU_ARRET_SON * 2); } catch {}
}
/**
 * Les sons d'une scène 3d, à chaque pas (60 par seconde) : la caméra (oeil, cible), les sources lues dans la scène
 * ({ cle, adresse, x, y, z, portee, volume }), son acoustique ({ ambiance, reverberation, murs }) et le rayon des murs.
 */
export function sonsScene3d(scene, etat) {
  if (typeof window === 'undefined') return;
  const vus = new Set();
  const prefixe = scene + ':';
  if (!etat && auditeur3d?.scene === scene) auditeur3d = undefined;
  // Après le premier geste, la scène ouvre elle-même le contexte : ses sons en boucle n'attendent pas un « jouer le son ».
  if (geste && etat) contexte ??= new (window.AudioContext || window.webkitAudioContext)();
  if (geste && contexte && etat) {
    const t = contexte.currentTime;
    const oeil = etat.oeil, cible = etat.cible;
    const ax = cible[0] - oeil[0], ay = cible[1] - oeil[1], az = cible[2] - oeil[2];
    const la = Math.hypot(ax, ay, az) || 1;
    const avant = auditeur3d?.scene === scene ? auditeur3d : undefined;
    const vitesseAuditeur = avant ? avant.vitesse.map((v, i) => v + ((oeil[i] - avant.oeil[i]) / PAS_SON - v) * LISSAGE_VITESSE) : [0, 0, 0];
    auditeur3d = { scene, oeil, vitesse: vitesseAuditeur, murs: Boolean(etat.acoustique?.murs), occulte: etat.occulte };
    const l = contexte.listener;
    if (l.positionX) {
      viser(l.positionX, oeil[0], t); viser(l.positionY, oeil[1], t); viser(l.positionZ, oeil[2], t);
      viser(l.forwardX, ax / la, t); viser(l.forwardY, ay / la, t); viser(l.forwardZ, az / la, t);
      viser(l.upX, 0, t); viser(l.upY, 1, t); viser(l.upZ, 0, t);
    } else {
      l.setPosition(oeil[0], oeil[1], oeil[2]);
      l.setOrientation(ax / la, ay / la, az / la, 0, 1, 0);
    }
    // L'acoustique du lieu : la traîne change aussitôt, sa force glisse en une seconde.
    const reglages = etat.acoustique ? reglagesAcoustiqueHumalis(etat.acoustique.ambiance, etat.acoustique.reverberation) : { duree: 0, humide: 0 };
    if (reglages.duree > 0 && reglages.duree !== dureeReverbe) {
      busReverbe().convolution.buffer = reponseReverbe(reglages.duree);
      dureeReverbe = reglages.duree;
    }
    const humideChange = reglages.humide !== humideScene;
    humideScene = reglages.humide;
    for (const s of etat.sources) {
      const cle = prefixe + s.cle;
      vus.add(cle);
      const p = [Number(s.x) || 0, Number(s.y) || 0, Number(s.z) || 0];
      let v = sources3d.get(cle);
      if (!v || v.adresse !== s.adresse) {
        if (v) eteindre(v, t);
        v = { adresse: s.adresse, place: p, vitesse: [0, 0, 0], occlusion: 0, rayon: 0, voix: undefined };
        sources3d.set(cle, v);
        const neuve = v;
        sonDe(s.adresse).then((tampon) => {
          if (sources3d.get(cle) !== neuve) return;
          neuve.voix = voix3d(tampon, true);
          placerPanneau(neuve.voix.panneau, neuve.place, contexte.currentTime);
          neuve.voix.source.start();
        }, () => {});
      }
      v.vitesse = v.vitesse.map((w, i) => w + ((p[i] - v.place[i]) / PAS_SON - w) * LISSAGE_VITESSE);
      v.place = p;
      const portee = Number(s.portee) > 0 ? Number(s.portee) : PORTEE_SON_DEFAUT;
      const volume = s.volume === undefined ? 1 : Math.max(0, Math.min(1, Number(s.volume) || 0));
      const distance = Math.hypot(p[0] - oeil[0], p[1] - oeil[1], p[2] - oeil[2]);
      // Les murs : un rayon caméra → source dix fois par seconde, et un glissement de 0,15 s.
      if (auditeur3d.murs && etat.occulte && distance < portee) {
        if (v.rayon-- <= 0) { v.rayon = 5; v.derriere = etat.occulte(oeil, p) ? 1 : 0; }
      } else v.derriere = 0;
      v.occlusion += ((v.derriere ?? 0) - v.occlusion) * Math.min(1, PAS_SON / LISSAGE_OCCLUSION);
      const gain = gainDistanceHumalis(distance, portee) * volume * (1 - (1 - GAIN_OCCLUSION) * v.occlusion);
      const coupure = COUPURE_LIBRE * puissanceExacteHumalis(COUPURE_OCCLUSION / COUPURE_LIBRE, v.occlusion);
      const hauteur = hauteurDopplerHumalis(p, v.vitesse, oeil, vitesseAuditeur);
      if (v.voix) {
        placerPanneau(v.voix.panneau, p, t);
        viser(v.voix.gain.gain, gain, t, 0.03);
        viser(v.voix.passeBas.frequency, coupure, t, 0.03);
        viser(v.voix.source.playbackRate, hauteur, t, 0.05);
        if (humideChange) viser(v.voix.envoi.gain, humideScene, t, TRANSITION_ACOUSTIQUE / 3);
      }
    }
  }
  // Une ligne disparue (un « si », une scène fermée) : un fondu de 50 ms, sans claquement.
  for (const [cle, v] of sources3d) {
    if (!cle.startsWith(prefixe) || vus.has(cle)) continue;
    if (contexte) eteindre(v, contexte.currentTime);
    sources3d.delete(cle);
  }
}
/** Un son ponctuel venu d'une fiche (« jouer le son "…" depuis caisse ») : placé, entendu depuis la caméra. */
function jouerSon3d(adresse, volume, place) {
  const a = auditeur3d;
  const distance = Math.hypot(place[0] - a.oeil[0], place[1] - a.oeil[1], place[2] - a.oeil[2]);
  const derriere = a.murs && a.occulte ? (a.occulte(a.oeil, place) ? 1 : 0) : 0;
  const gain = volumeDe(volume) * gainPonctuelHumalis(distance) * (derriere ? GAIN_OCCLUSION : 1);
  sonDe(adresse).then((tampon) => {
    const v = voix3d(tampon, false);
    const t = contexte.currentTime;
    placerPanneau(v.panneau, place, t);
    v.gain.gain.value = gain;
    v.passeBas.frequency.value = derriere ? COUPURE_OCCLUSION : COUPURE_LIBRE;
    v.source.start();
  }, () => {});
}

// ─── « a chaque image » ───
/** 60 pas par seconde : rattrape 5 pas au plus par image affichée, puis ralentit. En pause quand l'onglet est caché. */
export function boucleDeJeu(options) {
  let id;
  let dernier;
  let reste = 0;
  const arreter = () => {
    if (id === undefined) return;
    cancelAnimationFrame(id);
    id = undefined;
    boucles--;
  };
  const tour = (t) => {
    id = requestAnimationFrame(tour);
    if (dernier === undefined) {
      dernier = t;
      return;
    }
    reste += Math.min(t - dernier, PAS * 5);
    dernier = t;
    lireManettes();
    let pas = 0;
    while (reste >= PAS - 0.001 && pas < 5) {
      reste -= PAS;
      pas++;
      if (options.actif && !sansSuivi(options.actif)) break;
      if (pas === 1) prendreLaSouris();
      else sourisPas = { x: 0, y: 0 };
      try {
        // @mesures:debut
        const tPas = typeof performance !== 'undefined' ? performance.now() : Date.now();
        // @mesures:fin
        options.pas();
        // @mesures:debut
        noterTempsLogique((typeof performance !== 'undefined' ? performance.now() : Date.now()) - tPas);
        // @mesures:fin
      } catch (erreur) {
        // Une erreur à chaque image en ferait 60 par seconde : la partie s'arrête, l'erreur est dite une fois.
        arreter();
        signalerErreur(erreur);
        return;
      }
    }
    if (pas === 5) reste = 0;
    tic.v = tic.v + 1;
  };
  const cache = () => {
    dernier = undefined;
    reste = 0;
  };
  document.addEventListener('visibilitychange', cache);
  effet(() => {
    const voulue = options.actif ? options.actif() : true;
    if (voulue && id === undefined) {
      dernier = undefined;
      boucles++;
      id = requestAnimationFrame(tour);
    } else if (!voulue) arreter();
  });
  nettoyer(() => {
    arreter();
    document.removeEventListener('visibilitychange', cache);
  });
}

// ─── La scène ───
const COULEUR = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const couleursSignalees = new Set();
function couleur(c, defaut) {
  if (c === undefined || c === null) return defaut;
  if (!COULEUR.test(String(c))) throw new Error('« ' + c + ' » n’est pas une couleur : écrivez "#e63946" (ou "#e34").');
  return String(c);
}
const images = new Map();
function imageDe(adresse, redessiner) {
  let i = images.get(adresse);
  if (!i) {
    i = new Image();
    i.decoding = 'async';
    i.src = adresse;
    images.set(adresse, i);
  }
  if (!i.complete) i.addEventListener('load', redessiner, { once: true });
  return i;
}
// ─── La caméra, les tuiles, les particules ───
/** La caméra d'une scène : le coin du monde montré en haut à gauche, et le zoom. Sans caméra, le monde est la scène. */
function cameraDe(options, formes) {
  let cam;
  for (const f of formes) if (f.g === 'cam') cam = f;
  if (!cam) return { x: 0, y: 0, z: 1 };
  const z = cam.z === undefined ? 1 : Math.max(0.01, Number(cam.z) || 1);
  const vl = options.largeur / z, vh = options.hauteur / z;
  const b = boiteDe(cam.s, 'camera qui suit');
  const borne = (centre, vue, monde) => (monde <= vue ? (monde - vue) / 2 : Math.max(0, Math.min(monde - vue, centre - vue / 2)));
  return { x: borne(b.x + b.l / 2, vl, nombre(cam.ml)), y: borne(b.y + b.h / 2, vh, nombre(cam.mh)), z };
}
const casesDesCouches = new Map();
function casesDe(fichier, i, couche) {
  const cle = fichier + '\u0000' + i;
  let c = casesDesCouches.get(cle);
  if (!c) casesDesCouches.set(cle, (c = Int32Array.from(couche.donnees.split(','), Number)));
  return c;
}
/** Les tuiles visibles d'une carte de Tiled, couche après couche. */
function peindreTuiles(ctx, f, vue, options, pixel) {
  const carte = CARTES[f.m];
  if (!carte) return;
  const tl = carte.largeurTuile, th = carte.hauteurTuile;
  const px = nombre(f.x), py = nombre(f.y);
  const camera = vue, vl = vue.l, vh = vue.h;
  // Une tuile plus haute que sa case dépasse vers le haut : quelques rangées de plus en bas.
  const plusHaute = Math.max(0, ...carte.jeux.map((j) => Math.ceil(j.hauteurTuile / th) - 1));
  const c0 = Math.max(0, Math.floor((camera.x - px) / tl)), c1 = Math.min(carte.colonnes - 1, Math.floor((camera.x + vl - px) / tl));
  const r0 = Math.max(0, Math.floor((camera.y - py) / th)), r1 = Math.min(carte.lignes - 1, Math.floor((camera.y + vh - py) / th) + plusHaute);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  carte.couches.forEach((couche, i) => {
    if (!couche.visible || couche.opacite <= 0) return;
    const cases = casesDe(f.m, i, couche);
    ctx.globalAlpha = couche.opacite;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const n = cases[r * carte.colonnes + c];
        if (!n) continue;
        let jeu;
        for (const j of carte.jeux) if (j.premier <= n) jeu = j;
        if (!jeu) continue;
        const image = imageDe(jeu.adresse, options.redessiner);
        if (!image.complete || image.naturalWidth === 0) continue;
        const k = n - jeu.premier;
        const sx = jeu.marge + (k % jeu.colonnes) * (jeu.largeurTuile + jeu.espacement);
        const sy = jeu.marge + Math.floor(k / jeu.colonnes) * (jeu.hauteurTuile + jeu.espacement);
        // Un pixel d'écran de plus : pas de fine ligne entre deux tuiles voisines.
        ctx.drawImage(image, sx, sy, jeu.largeurTuile, jeu.hauteurTuile, px + c * tl, py + (r + 1) * th - jeu.hauteurTuile, jeu.largeurTuile + pixel, jeu.hauteurTuile + pixel);
        if (options._appels !== undefined) options._appels++; // @mesures
      }
    }
  });
  ctx.restore();
}
/** Le hasard des particules : le même sur chaque appareil (mulberry32), à part de celui du jeu. */
function hasardScene(etat) {
  etat.graine = (etat.graine + 0x6d2b79f5) | 0;
  let t = etat.graine;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const TAILLE_PARTICULE = 4;
/** Un pas de la scène (60 par seconde) : les animations avancent, les sources lancent leurs gerbes, les particules vivent. */
function avancerScene(etat, formes) {
  etat.pas++;
  const vues = new Set();
  const compte = new Map();
  for (const f of formes) {
    if (f.g !== 'pa') continue;
    const rang = compte.get(f.q) ?? 0;
    compte.set(f.q, rang + 1);
    const cle = f.q + ':' + rang;
    vues.add(cle);
    let source = etat.sources.get(cle);
    if (!source) etat.sources.set(cle, (source = { derniere: -Infinity, particules: [] }));
    const duree = f.d === undefined ? 0.5 : Math.max(1 / 60, nombre(f.d) || 0.5);
    if (etat.pas - source.derniere < duree * 60) continue;
    source.derniere = etat.pas;
    let c;
    try {
      c = couleur(f.c, '#ffffff');
    } catch (erreur) {
      if (!couleursSignalees.has(f.c)) {
        couleursSignalees.add(f.c);
        signalerErreur(erreur);
      }
      continue;
    }
    const n = f.n === undefined ? 20 : Math.max(0, Math.min(1000, Math.floor(nombre(f.n) || 0)));
    for (let i = 0; i < n; i++) {
      const angle = hasardScene(etat) * Math.PI * 2;
      const vitesse = 60 + hasardScene(etat) * 120;
      source.particules.push({ x: nombre(f.x), y: nombre(f.y), vx: cosinusExactHumalis(angle) * vitesse, vy: sinusExactHumalis(angle) * vitesse, age: 0, duree, c });
    }
  }
  // Une source disparue : ses particules finissent leur vie.
  for (const [cle, source] of etat.sources) {
    if (vues.has(cle)) continue;
    etat.orphelines.push(...source.particules);
    etat.sources.delete(cle);
  }
  const vivre = (liste) => {
    let j = 0;
    for (const p of liste) {
      p.x += p.vx / 60;
      p.y += p.vy / 60;
      p.age += 1 / 60;
      if (p.age < p.duree) liste[j++] = p;
    }
    liste.length = j;
  };
  for (const source of etat.sources.values()) vivre(source.particules);
  vivre(etat.orphelines);
}
function peindreParticules(ctx, liste) {
  for (const p of liste) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.duree);
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x - TAILLE_PARTICULE / 2, p.y - TAILLE_PARTICULE / 2, TAILLE_PARTICULE, TAILLE_PARTICULE);
  }
}

function peindre(toile, options, formes, fond, etat) {
  const ctx = toile.getContext('2d');
  if (!ctx) return;
  // @mesures:debut
  const tDessin = options.mesurer ? (typeof performance !== 'undefined' ? performance.now() : Date.now()) : 0;
  if (options.mesurer) options._appels = 0;
  // @mesures:fin
  const echelle = toile.width / options.largeur;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, toile.width, toile.height);
  ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
  if (fond) {
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, options.largeur, options.hauteur);
  }
  const camera = etat.camera;
  const k = echelle * camera.z;
  ctx.setTransform(k, 0, 0, k, -camera.x * k, -camera.y * k);
  peindreFormes(ctx, options, formes, etat, { x: camera.x, y: camera.y, l: options.largeur / camera.z, h: options.hauteur / camera.z }, 1 / Math.max(0.01, k));
  if (etat.orphelines.length) {
    ctx.save();
    peindreParticules(ctx, etat.orphelines);
    ctx.restore();
  }
  peindreVuesDessus(toile, ctx, options, formes, fond, etat);
  // @mesures:debut
  if (options.mesurer) {
    let texturesOctets = 0;
    for (const img of images.values()) if (img.complete && img.naturalWidth > 0) texturesOctets += img.naturalWidth * img.naturalHeight * 4;
    const dessinMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - tDessin;
    enregistrerImageMesures(options.id, { dessinMs, appels: options._appels || 0, triangles: 0, texturesOctets });
  }
  // @mesures:fin
}
/** Les formes, dans l'ordre du dessin, dans la transformation déjà posée ; « vue » : ce qui est visible (les tuiles). */
function peindreFormes(ctx, options, formes, etat, vue, pixel) {
  const rangs = new Map();
  for (const f of formes) {
    if (f.g === 'cam' || f.g === 'dessus') continue;
    if (f.g === 'tu') {
      peindreTuiles(ctx, f, vue, options, pixel);
      continue;
    }
    if (f.g === 'pa') {
      const rang = rangs.get(f.q) ?? 0;
      rangs.set(f.q, rang + 1);
      const source = etat.sources.get(f.q + ':' + rang);
      if (source) {
        ctx.save();
        peindreParticules(ctx, source.particules);
        ctx.restore();
      }
      continue;
    }
    let c;
    try {
      c = couleur(f.c, '#1d1d1f');
    } catch (erreur) {
      // Une couleur fausse : la forme est sautée, l'erreur dite une fois.
      if (!couleursSignalees.has(f.c)) {
        couleursSignalees.add(f.c);
        signalerErreur(erreur);
      }
      continue;
    }
    ctx.save();
    ctx.globalAlpha = f.o === undefined ? 1 : Math.max(0, Math.min(1, Number(f.o) || 0));
    // Le centre de la rotation : le milieu de la forme (le point écrit pour un texte et un cercle).
    if (f.a) {
      const [cx, cy] = f.g === 'r' || f.g === 'i' || f.g === 'an' ? [f.x + f.l / 2, f.y + f.h / 2] : f.g === 'l' ? [(f.x + f.x2) / 2, (f.y + f.y2) / 2] : [f.x, f.y];
      ctx.translate(cx, cy);
      ctx.rotate(f.a);
      ctx.translate(-cx, -cy);
    }
    if (f.g === 'r') {
      ctx.fillStyle = c;
      ctx.fillRect(f.x, f.y, Math.max(0, f.l), Math.max(0, f.h));
      if (options._appels !== undefined) options._appels++; // @mesures
    } else if (f.g === 'c') {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(f.x, f.y, Math.max(0, f.r), 0, Math.PI * 2);
      ctx.fill();
      if (options._appels !== undefined) options._appels++; // @mesures
    } else if (f.g === 'l') {
      ctx.strokeStyle = c;
      ctx.lineWidth = ${EPAISSEUR_LIGNE};
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x2, f.y2);
      ctx.stroke();
      if (options._appels !== undefined) options._appels++; // @mesures
    } else if (f.g === 't') {
      ctx.fillStyle = c;
      ctx.font = f.p + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(String(f.t ?? ''), f.x, f.y);
      if (options._appels !== undefined) options._appels++; // @mesures
    } else if (f.g === 'i' && f.s) {
      const image = imageDe(f.s, options.redessiner);
      if (image.complete && image.naturalWidth > 0) {
        if (f.n) {
          const cote = image.naturalWidth / f.n;
          const k = (((Math.floor(Number(f.k) || 1) - 1) % f.n) + f.n) % f.n;
          ctx.drawImage(image, k * cote, 0, cote, image.naturalHeight, f.x, f.y, f.l, f.h);
        } else {
          ctx.drawImage(image, f.x, f.y, f.l, f.h);
        }
        if (options._appels !== undefined) options._appels++; // @mesures
      }
    } else if (f.g === 'an' && f.s) {
      // Une bande d'images : chaque case a les proportions de la taille écrite.
      const image = imageDe(f.s, options.redessiner);
      if (image.complete && image.naturalWidth > 0 && f.h > 0 && f.l > 0) {
        const cote = (image.naturalHeight * f.l) / f.h;
        const total = Math.max(1, Math.floor(image.naturalWidth / cote + 1e-6));
        const a = Math.max(1, Math.floor(Number(f.ka) || 1));
        const b = Math.max(a, Math.floor(Number(f.kb) || a));
        const kk = Math.min(total, a + (Math.floor((etat.pas * Math.max(0, Number(f.v) || 0)) / 60) % (b - a + 1)));
        ctx.drawImage(image, (kk - 1) * cote, 0, cote, image.naturalHeight, f.x, f.y, f.l, f.h);
        if (options._appels !== undefined) options._appels++; // @mesures
      }
    }
    ctx.restore();
  }
}
/** La case d'une vue de dessus (« par-dessus la scene ») en pixels de la toile, ou undefined tant qu'elle n'est pas posée. */
export function caseVueDessus(toile, rang) {
  const cadre = toile.parentElement;
  const element = cadre ? cadre.querySelector('[data-humalis-dessus="' + rang + '"]') : null;
  if (!element) return undefined;
  const c = toile.getBoundingClientRect(), r = element.getBoundingClientRect();
  if (!c.width || !c.height || !r.width || !r.height) return undefined;
  const kx = toile.width / c.width, ky = toile.height / c.height;
  const x = Math.round((r.left - c.left) * kx), y = Math.round((r.top - c.top) * ky);
  return { x, y, l: Math.max(1, Math.round(r.width * kx)), h: Math.max(1, Math.round(r.height * ky)) };
}
/**
 * Les vues de dessus d'une scène 2d : toute la scène (ou le monde de la caméra qui suit) réduite dans sa case,
 * en gardant ses proportions, et un cadre blanc autour de ce que voit la caméra.
 */
function peindreVuesDessus(toile, ctx, options, formes, fond, etat) {
  let cam;
  for (const f of formes) if (f.g === 'cam') cam = f;
  const ml = cam ? Math.max(1, nombre(cam.ml) || options.largeur) : options.largeur;
  const mh = cam ? Math.max(1, nombre(cam.mh) || options.hauteur) : options.hauteur;
  const ratio = window.devicePixelRatio || 1;
  for (const f of formes) {
    if (f.g !== 'dessus') continue;
    const r = caseVueDessus(toile, f.k);
    if (!r) continue;
    const s = Math.min(r.l / ml, r.h / mh);
    const ox = r.x + (r.l - ml * s) / 2, oy = r.y + (r.h - mh * s) / 2;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.l, r.h);
    ctx.clip();
    ctx.fillStyle = fond ?? 'rgba(16, 20, 26, 0.72)';
    ctx.fillRect(r.x, r.y, r.l, r.h);
    ctx.setTransform(s, 0, 0, s, ox, oy);
    peindreFormes(ctx, options, formes, etat, { x: 0, y: 0, l: ml, h: mh }, 1 / Math.max(0.01, s));
    if (etat.orphelines.length) peindreParticules(ctx, etat.orphelines);
    // Ce que voit la caméra.
    const c = etat.camera;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = (2 * ratio) / s;
    ctx.strokeRect(c.x, c.y, options.largeur / c.z, options.hauteur / c.z);
    // Le bord de la case est celui de son élément (CSS) : il reste net à toute taille.
    ctx.restore();
  }
}
/**
 * Une scène sortie de l'écran (la page défile) ne se dessine plus : la partie continue, la carte graphique se repose. Elle
 * reprend un peu avant de revenir. Sans IntersectionObserver, une scène est toujours vue.
 */
export function vueDeLaScene(toile, redessiner) {
  const vue = { visible: true, fermer() {} };
  if (typeof IntersectionObserver === 'undefined') return vue;
  const observateur = new IntersectionObserver((entrees) => {
    const avant = vue.visible;
    vue.visible = entrees[entrees.length - 1].isIntersecting;
    if (vue.visible && !avant) redessiner();
  }, { rootMargin: '200px' });
  observateur.observe(toile);
  vue.fermer = () => observateur.disconnect();
  return vue;
}
/**
 * Une scène : le canvas garde les proportions écrites et suit la largeur de son bloc ; ses formes sont
 * relues quand ce qu'elles lisent change, et à chaque image d'une partie.
 */
export function sceneHumalis(toile, options) {
  toile.style.aspectRatio = options.largeur + ' / ' + options.hauteur;
  let dessin = 0;
  let formes = [];
  let fond;
  const doigt = etatDuDoigt(options.id);
  const etat = { camera: doigt.camera, pas: 0, graine: 1, sources: new Map(), orphelines: [] };
  const retirerBandeau = options.bandeauMesures ? attacherBandeauMesures(toile, options.id, options.placeMesures) : undefined; // @mesures
  const redessiner = () => {
    if (dessin) return;
    dessin = requestAnimationFrame(() => {
      dessin = 0;
      if (!vue.visible) return;
      try {
        peindre(toile, options, formes, fond, etat);
      } catch (erreur) {
        signalerErreur(erreur);
      }
    });
  };
  options.redessiner = redessiner;
  const vue = vueDeLaScene(toile, redessiner);
  const taille = () => {
    const largeur = Math.max(1, Math.round(toile.clientWidth * (window.devicePixelRatio || 1)));
    const hauteur = Math.max(1, Math.round((largeur * options.hauteur) / options.largeur));
    if (toile.width !== largeur || toile.height !== hauteur) {
      toile.width = largeur;
      toile.height = hauteur;
      redessiner();
    }
  };
  const suivi = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(taille) : undefined;
  suivi?.observe(toile);
  taille();
  // Les cases des vues de dessus (« par-dessus la scene ») : redessinées quand leur place change de taille.
  // (après la pose du canevas dans la page : son cadre et ses voisins sont alors en place).
  let cases;
  if (typeof ResizeObserver !== 'undefined') {
    requestAnimationFrame(() => {
      const cadre = toile.parentElement;
      if (!cadre || !cadre.classList.contains('humalis-scene-cadre')) return;
      cases = new ResizeObserver(() => redessiner());
      for (const c of cadre.querySelectorAll('.humalis-place')) cases.observe(c);
    });
  }
  effet(() => {
    if (options.boucle) void tic.v;
    try {
      formes = options.dessiner();
      etat.camera = doigt.camera = cameraDe(options, formes);
      for (const f of formes) if (f.g === 'tu') placesDesCartes.set(f.m, { x: nombre(f.x), y: nombre(f.y) });
    } catch (erreur) {
      signalerErreur(erreur);
      formes = [];
    }
    try {
      fond = options.fond ? couleur(options.fond(), undefined) : undefined;
    } catch (erreur) {
      fond = undefined;
      signalerErreur(erreur);
    }
    redessiner();
  });
  effet(() => {
    const description = options.description();
    toile.setAttribute('aria-label', description);
    toile.textContent = description;
  });
  // Les animations et les particules : la scène compte ses pas elle-même, 60 par seconde.
  let horloge;
  if (options.anime) {
    let dernier;
    let reste = 0;
    const tour = (t) => {
      horloge = requestAnimationFrame(tour);
      if (dernier === undefined) {
        dernier = t;
        return;
      }
      reste += Math.min(t - dernier, PAS * 5);
      dernier = t;
      let pas = 0;
      while (reste >= PAS - 0.001 && pas < 5) {
        reste -= PAS;
        pas++;
        avancerScene(etat, formes);
      }
      if (pas === 5) reste = 0;
      if (pas > 0) redessiner();
    };
    horloge = requestAnimationFrame(tour);
  }
  // Le doigt (ou la souris) : sa place dans les coordonnées de la scène à l'écran.
  const ecran = (e) => {
    const r = toile.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * options.largeur) / (r.width || 1), y: ((e.clientY - r.top) * options.hauteur) / (r.height || 1) };
  };
  const placer = (e) => {
    const p = ecran(e);
    doigt.x = p.x;
    doigt.y = p.y;
    if (doigt.poses.has(e.pointerId)) doigt.poses.set(e.pointerId, p);
  };
  const pose = (e) => {
    doigt.poses.set(e.pointerId, ecran(e));
    placer(e);
    doigt.pose = true;
    toile.setPointerCapture?.(e.pointerId);
    if (options.touche) {
      try {
        options.touche();
      } catch (erreur) {
        signalerErreur(erreur);
      }
    }
  };
  const bouge = (e) => {
    if (doigt.pose || e.pointerType === 'mouse') placer(e);
  };
  const leve = (e) => {
    doigt.poses.delete(e.pointerId);
    doigt.pose = doigt.poses.size > 0;
  };
  toile.addEventListener('pointerdown', pose);
  toile.addEventListener('pointermove', bouge);
  toile.addEventListener('pointerup', leve);
  toile.addEventListener('pointercancel', leve);
  nettoyer(() => {
    retirerBandeau?.(); // @mesures
    vue.fermer();
    suivi?.disconnect();
    cases?.disconnect();
    if (dessin) cancelAnimationFrame(dessin);
    if (horloge) cancelAnimationFrame(horloge);
    doigt.pose = false;
    doigt.poses.clear();
  });
}
`;

export const JEUX_JS = filtrerMesures(JEUX_JS_SOURCE, false);
export const jeuxJs = (avecMesures = false, sonsSuivis = false): string => {
  const code = filtrerMesures(JEUX_JS_SOURCE, avecMesures);
  if (!sonsSuivis) return code;
  // « un son joue », « arreter le son » : chaque son d'un fichier est suivi par humalis/sons.js.
  const suivi = code
    .replace('    source.start();\n', '    source.onended = suivreUnSon(() => source.stop());\n    source.start();\n')
    .replace('    v.source.start();\n', '    v.source.onended = suivreUnSon(() => v.source.stop());\n    v.source.start();\n');
  return `import { suivreUnSon } from './sons.js';\n${suivi}`;
};

/**
 * « par-dessus la scene » : le cadre suit le canevas (sa largeur est l'unité cqw de la vue de dessus) ; les
 * neuf places sont une grille 3 × 3 au-dessus (les rangées du haut et du bas à la hauteur de leur contenu, celle du
 * milieu prend le reste ; la colonne du centre reste au centre), qui laisse passer le doigt sauf sur les éléments. La marge suit la zone
 * sûre de l'écran (encoche, coins arrondis). En haut, les éléments s'empilent du bord vers le bas ; en bas, le premier
 * écrit est au bord ; au milieu, de haut en bas.
 */
const CSS_PAR_DESSUS = [
  '.humalis-scene-cadre { position: relative; container-type: inline-size; }',
  `.humalis-par-dessus { position: absolute; inset: 0; box-sizing: border-box; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto; gap: ${ESPACE_PAR_DESSUS}px; padding: max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-top)) max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-right)) max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-bottom)) max(${MARGE_PAR_DESSUS}px, env(safe-area-inset-left)); pointer-events: none; color: #fff; text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85), 0 0 8px rgba(0, 0, 0, 0.55); }`,
  '.humalis-par-dessus button, .humalis-par-dessus a { text-shadow: none; }',
  `.humalis-place { display: flex; flex-direction: column; gap: ${ESPACE_PAR_DESSUS}px; min-width: 0; min-height: 0; }`,
  '.humalis-place * { pointer-events: auto; }',
  '.humalis-place > * { margin: 0; max-width: 100%; }',
  '.humalis-place-haut-gauche, .humalis-place-gauche, .humalis-place-bas-gauche { grid-column: 1; align-items: flex-start; }',
  '.humalis-place-haut, .humalis-place-centre, .humalis-place-bas { grid-column: 2; align-items: center; text-align: center; }',
  '.humalis-place-haut-droite, .humalis-place-droite, .humalis-place-bas-droite { grid-column: 3; align-items: flex-end; text-align: right; }',
  '.humalis-place-haut-gauche, .humalis-place-haut, .humalis-place-haut-droite { grid-row: 1; justify-content: flex-start; }',
  '.humalis-place-gauche, .humalis-place-centre, .humalis-place-droite { grid-row: 2; justify-content: center; }',
  '.humalis-place-bas-gauche, .humalis-place-bas, .humalis-place-bas-droite { grid-row: 3; flex-direction: column-reverse; justify-content: flex-start; }',
  '.humalis-vue-dessus { flex: none; box-sizing: border-box; border: 2px solid rgba(255, 255, 255, 0.85); border-radius: 4px; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35); }',
].join('\n') + '\n';

/** Le style d'une scène : la largeur de son bloc, jamais plus que celle-ci, sans le geste de défilement du doigt. */
export const JEUX_CSS = '.humalis-scene { display: block; width: 100%; height: auto; touch-action: none; user-select: none; -webkit-user-select: none; }\n' + CSS_PAR_DESSUS;

// ─── Les formes, les valeurs et les sons en JavaScript ────────────────────

export interface TraduireJs {
  x(v: Valeur): string;
  condition(t: Test): string;
  nom(n: string): string;
}

/** Le chemin d'une image de scène : « /images/… » pour un fichier recopié, sinon lu depuis la racine du site. */
function imageJs(forme: FormeRI, t: TraduireJs, racine: '/' | ''): string {
  if (forme.locale !== undefined) return chaine(`${racine}images/${nomDeLaCopie(forme.locale)}`);
  return `imageDuSite(${forme.contenu ? t.x(forme.contenu) : "''"})`;
}

/** Le nom court de chaque forme dans le dessin (voir `peindre` dans JEUX_JS). */
const GENRES_JS: Partial<Record<FormeRI['genre'], string>> = { rectangle: 'r', cercle: 'c', ligne: 'l', image: 'i', texte: 't', camera: 'cam', tuiles: 'tu', animation: 'an', particules: 'pa' };

/** Une forme en objet court : { g, x, y, … } (voir `peindre` dans JEUX_JS). */
export function formeJs(forme: FormeRI, t: TraduireJs, racine: '/' | '' = '/'): string {
  if (forme.genre === 'camera') {
    return `{ g: 'cam', s: ${t.x(forme.suivi!)}, ml: ${t.x(forme.mondeLargeur!)}, mh: ${t.x(forme.mondeHauteur!)}${forme.zoom ? `, z: ${t.x(forme.zoom)}` : ''} }`;
  }
  if (forme.genre === 'tuiles') return `{ g: 'tu', m: ${chaine(forme.fichier ?? '')}, x: ${t.x(forme.x)}, y: ${t.x(forme.y)} }`;
  // La vue de dessus : sa case est dans « par-dessus la scene » ; son rang la retrouve.
  if (forme.genre === 'dessus') return `{ g: 'dessus', k: ${forme.cle ?? 0} }`;
  const champs: string[] = [`g: ${chaine(GENRES_JS[forme.genre] ?? forme.genre)}`, `x: ${t.x(forme.x)}`, `y: ${t.x(forme.y)}`];
  if (forme.largeur) champs.push(`l: ${t.x(forme.largeur)}`);
  if (forme.hauteur) champs.push(`h: ${t.x(forme.hauteur)}`);
  if (forme.rayon) champs.push(`r: ${t.x(forme.rayon)}`);
  if (forme.x2) champs.push(`x2: ${t.x(forme.x2)}`);
  if (forme.y2) champs.push(`y2: ${t.x(forme.y2)}`);
  if (forme.genre === 'texte' && forme.contenu) champs.push(`t: ${t.x(forme.contenu)}`, `p: ${forme.taille ?? 20}`);
  if (forme.genre === 'image' || forme.genre === 'animation') champs.push(`s: ${imageJs(forme, t, racine)}`);
  if (forme.cases) champs.push(`ka: ${t.x(forme.cases.debut)}`, `kb: ${t.x(forme.cases.fin)}`, `v: ${t.x(forme.cases.vitesse)}`);
  if (forme.nombre) champs.push(`n: ${t.x(forme.nombre)}`);
  if (forme.duree) champs.push(`d: ${t.x(forme.duree)}`);
  if (forme.source !== undefined) champs.push(`q: ${forme.source}`);
  if (forme.couleur) champs.push(`c: ${t.x(forme.couleur)}`);
  if (forme.rotation) champs.push(`a: ${t.x(forme.rotation)}`);
  if (forme.opacite) champs.push(`o: ${t.x(forme.opacite)}`);
  if (forme.case) champs.push(`k: ${t.x(forme.case.numero)}`, `n: ${forme.case.total}`);
  return `{ ${champs.join(', ')} }`;
}

/** Les formes d'une scène, en tableau JavaScript : les boucles et les conditions s'y déplient. */
export function formesJs(corps: NoeudVue[], t: TraduireJs, racine: '/' | '' = '/'): string {
  const morceaux: string[] = [];
  for (let i = 0; i < corps.length; i++) {
    const n = corps[i]!;
    if (n.type === 'forme') morceaux.push(formeJs(n, t, racine));
    else if (n.type === 'condition') morceaux.push(`...(${t.condition(n.test)} ? ${formesJs(n.alors, t, racine)} : ${formesJs(n.sinon, t, racine)})`);
    else if (n.type === 'repetition') morceaux.push(`...(${t.x(n.liste)} ?? []).flatMap((${t.nom(n.variable)}) => ${formesJs(n.corps, t, racine)})`);
    else if (n.type === 'locale') {
      // Une variable de la scène : le reste des formes la voit.
      morceaux.push(`...(() => { const ${t.nom(n.nom)} = ${t.x(n.valeur)}; return ${formesJs(corps.slice(i + 1), t, racine)}; })()`);
      break;
    }
  }
  return `[${morceaux.join(', ')}]`;
}

/** Les noms que les formes d'une scène déclarent (boucles, variables) : de vraies variables JavaScript, pas des boîtes. */
export function variablesDesFormes(corps: NoeudVue[]): string[] {
  return corps.flatMap((n) => (n.type === 'repetition' ? [n.variable, ...variablesDesFormes(n.corps)] : n.type === 'condition' ? [...variablesDesFormes(n.alors), ...variablesDesFormes(n.sinon)] : n.type === 'locale' ? [n.nom] : []));
}

/** Une valeur lue pendant une partie, en JavaScript. */
export function valeurJeuJs(v: ValeurJeuRI, x: (v: Valeur) => string): string {
  switch (v.operation) {
    case 'touche':
      return `jeuTouche(${chaine(v.touche ?? '')})`;
    case 'bouton':
      return `jeuBouton(${chaine(v.bouton ?? 'a')}, ${v.manette ?? 1})`;
    case 'axe':
      return `jeuAxe(${chaine(v.axe ?? 'horizontal')}, ${v.manette ?? 1})`;
    case 'sceneTouchee':
      return `jeuSceneTouchee(${chaine(v.scene ?? '')})`;
    case 'point':
      return `jeuPoint(${chaine(v.scene ?? '')})`;
    case 'collision':
      return `jeuCollision(${x(v.gauche!)}, ${x(v.droite!)})`;
    case 'collisions':
      return `jeuCollisions(${x(v.gauche!)}, ${x(v.droite!)}${v.negation ? ', true' : ''})`;
    case 'doigts':
      return `jeuDoigts(${chaine(v.scene ?? '')})`;
    case 'deplacer':
      return `jeuDeplacer(${x(v.gauche!)}, ${chaine(v.fichier ?? '')}, ${chaine(v.couche ?? '')})`;
    case 'rebondir':
      return `jeuRebondir(${x(v.gauche!)}, ${x(v.droite!)})`;
    case 'souris':
      return `jeuSouris(${chaine(v.axe ?? 'horizontal')})`;
    case 'objetTouche':
      return `jeuObjetTouche(${x(v.gauche!)})`;
    // La physique (physique.js).
    case 'vitesse':
      return `jeuVitesse(${x(v.gauche!)})`;
    case 'rayon':
      return `jeuRayon(${x(v.gauche!)}, ${(v.vecteur ?? []).map(x).join(', ')}, ${v.distance ? x(v.distance) : '1'})`;
    case 'corps':
      return `${v.liste ? 'jeuCorpsListe' : 'jeuCorps'}(${x(v.gauche!)}, ${JSON.stringify((v.champs ?? ['x', 'y', 'z']).map(camel))})`;
    case 'hauteurTerrain':
      return `jeuHauteurTerrain(${chaine(v.fichier ?? '')}, ${x(v.gauche!)}, ${x(v.droite!)})`;
    case 'zoneChargee':
      return `jeuZoneChargee(${chaine(v.zone ?? '')})`;
    case 'repere':
      throw repereNonLu(v);
    // La suite des jeux (chemins.js).
    case 'chemin':
      return `jeuChemin(${x(v.gauche!)}, ${x(v.droite!)}${v.fichier ? `, ${chaine(`/navigation/${v.fichier}`)}` : ''})`;
    // Les mesures (mesures.js).
    case 'mesures':
      return `jeuMesures(${chaine(v.scene ?? '')})`;
  }
}

/** La physique : pousser, appliquer une force, conduire, deplacer un personnage, et le pas (« avancer »). */
export function physiqueJs(a: ActionPhysiqueRI, x: (v: Valeur) => string): string {
  const v = (a.vecteur ?? []).map(x).join(', ');
  switch (a.operation) {
    case 'avancer':
      return 'jeuAvancer();';
    case 'pousser':
      return `jeuPousser(${x(a.objet!)}, ${v});`;
    case 'force':
      return `jeuForce(${x(a.objet!)}, ${v});`;
    case 'conduire':
      return `jeuConduire(${x(a.objet!)}, ${a.acceleration ? x(a.acceleration) : '0'}, ${a.direction ? x(a.direction) : '0'}, ${a.frein ? x(a.frein) : '0'});`;
    case 'deplacer':
      return `jeuDeplacerPersonnage(${x(a.objet!)}, ${v});`;
  }
}

/** La valeur au HTML de départ : rien n'est tenu, rien ne touche ; les collisions se calculent déjà. */
export function valeurJeuInitiale(v: ValeurJeuRI, evaluer: (v: Valeur) => unknown): unknown {
  switch (v.operation) {
    case 'touche':
    case 'bouton':
    case 'sceneTouchee':
      return false;
    case 'axe':
      return 0;
    case 'point':
      return { x: 0, y: 0 };
    case 'doigts':
      return [];
    case 'souris':
      return 0;
    case 'objetTouche':
      return false;
    case 'vitesse':
      return 0;
    case 'rayon':
      return { touche: false, distance: 0, x: 0, y: 0, z: 0 };
    case 'corps':
      return evaluer(v.gauche!);
    case 'hauteurTerrain':
      return 0;
    case 'zoneChargee':
      return false;
    case 'repere':
      throw repereNonLu(v);
    case 'chemin':
      return [];
    case 'mesures':
      return { imagesParSeconde: 0, dureeMs: 0, logiqueMs: 0, physiqueMs: 0, dessinMs: 0, appels: 0, triangles: 0, texturesMo: 0 };
    case 'deplacer':
    case 'rebondir': {
      // Écrits seulement dans un événement : jamais lus pour le HTML de départ.
      const f = evaluer(v.gauche!) as Record<string, unknown> | undefined;
      return { x: f?.x ?? 0, y: f?.y ?? 0, vx: f?.vx ?? 0, vy: f?.vy ?? 0, ...(v.operation === 'deplacer' ? { auSol: false } : {}) };
    }
    case 'collision': {
      const [a, b] = [evaluer(v.gauche!), evaluer(v.droite!)];
      return a != null && b != null && typeof a === 'object' && typeof b === 'object' ? collision(a as Forme, b as Forme) : false;
    }
    case 'collisions': {
      const liste = evaluer(v.gauche!);
      const autre = evaluer(v.droite!);
      if (!Array.isArray(liste) || autre == null || typeof autre !== 'object') return [];
      return liste.filter((f) => f != null && typeof f === 'object' && collision(f as Forme, autre as Forme) !== Boolean(v.negation));
    }
  }
}

/** « jouer le son "…" » : le chemin d'un son recopié (« /audio/… ») ou lu depuis la racine du site. */
export function sonJs(action: ActionSonRI, x: (v: Valeur) => string, racine: '/' | '' = '/'): string {
  if (action.operation === 'arreterMusique') return 'arreterMusique();';
  if (action.operation === 'vibrer') return `jeuVibrer(${action.duree ? x(action.duree) : '0.2'}, ${action.manette ?? 1});`;
  if (action.operation === 'tourner') return `jeuTournerCamera(${action.angle ? x(action.angle) : '0'});`;
  const fichier = action.fichier ?? '';
  const adresse = /^([a-z][a-z0-9+.-]*:|\/)/i.test(fichier) ? chaine(fichier) : chaine(`${racine}audio/${nomDeLaCopie(fichier)}`);
  const volume = action.volume ? x(action.volume) : 'undefined';
  if (action.operation === 'son' && action.depuis) return `jouerSon(${adresse}, ${volume}, ${x(action.depuis)});`;
  return action.operation === 'son' ? `jouerSon(${adresse}, ${volume});` : `jouerMusique(${adresse}, ${action.boucle ? 'true' : 'false'}, ${volume});`;
}

/** La scène en appel de `sceneHumalis` : les réglages, puis les formes relues à chaque changement. */
export function reglagesSceneJs(scene: SceneRI, t: TraduireJs, extra: { touche?: string; boucle: boolean; description: string; mesurer?: boolean; bandeauMesures?: boolean; placeMesures?: string }, racine: '/' | '' = '/'): string {
  return [
    `id: ${chaine(scene.id)}`,
    `largeur: ${scene.largeur}`,
    `hauteur: ${scene.hauteur}`,
    `description: () => ${extra.description}`,
    ...(scene.fond ? [`fond: () => ${t.x(scene.fond)}`] : []),
    ...(extra.touche ? [`touche: ${extra.touche}`] : []),
    ...(extra.boucle ? ['boucle: true'] : []),
    ...(sceneAnimee(scene) ? ['anime: true'] : []),
    ...(extra.mesurer ? ['mesurer: true'] : []),
    ...(extra.bandeauMesures ? ['bandeauMesures: true', `placeMesures: ${chaine(extra.placeMesures ?? 'haut-droite')}`] : []),
    `dessiner: () => ${formesJs(scene.corps, t, racine)}`,
  ].join(', ');
}

/** Vrai si la scène a des animations ou des particules : elle compte ses pas elle-même, 60 par seconde. */
export function sceneAnimee(scene: SceneRI): boolean {
  return /"genre":"(animation|particules)"/.test(JSON.stringify(scene.corps));
}

/**
 * `humalis/cartes.js` : les cartes de Tiled du programme (src/ri/tuiles.ts), avec l'adresse des images de
 * leurs jeux de tuiles (recopiées dans « images/ »).
 */
export function cartesJs(cartes: Record<string, CarteTuilesRI> | undefined, racine: '/' | '' = '/'): string {
  const avecAdresses = Object.fromEntries(Object.entries(cartes ?? {}).map(([fichier, carte]) => [fichier, { ...carte, jeux: carte.jeux.map((j) => ({ ...j, adresse: `${racine}images/${nomDeLaCopie(j.image)}` })) }]));
  return `// Produit par Humalis : les cartes de Tiled des jeux, lues à la compilation.\nexport const CARTES = ${JSON.stringify(avecAdresses)};\n`;
}

