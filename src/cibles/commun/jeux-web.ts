/**
 * Les jeux sur le web et le bureau (plan 2026-12-01-jeux-et-gpu) : le module `humalis/jeux.js` du
 * moteur (scène sur un canvas, boucle de 60 pas par seconde, clavier, manettes, doigt, sons) et
 * l'écriture des formes, des valeurs et des sons en JavaScript.
 *
 * La même règle de collision est écrite deux fois : en JavaScript pour la page (`JEUX_JS`), et en
 * TypeScript pour le HTML de départ (`collision`). tests/jeux.test.ts vérifie qu'elles s'accordent.
 */
import type { NoeudVue, Test, Valeur } from '../../ri/types.js';
import type { FormeRI, SceneRI, ValeurJeuRI, ActionSonRI } from '../../ri/jeux.js';
import { EPAISSEUR_LIGNE, emploieLesJeux } from '../../ri/jeux.js';
import { nomDeLaCopie } from '../../ri/medias.js';

/** Les noms que le module exporte : une variable du programme ne peut pas les cacher. */
export const NOMS_JEUX = ['sceneHumalis', 'boucleDeJeu', 'jeuTouche', 'jeuBouton', 'jeuAxe', 'jeuSceneTouchee', 'jeuPoint', 'jeuCollision', 'jeuCollisions', 'jouerSon', 'jouerMusique', 'arreterMusique'];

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
export const JEUX_JS = String.raw`// Produit par Humalis : les scènes, « a chaque image », le clavier, les manettes, le doigt et les sons.
import { signal, effet, nettoyer, sansSuivi, signalerErreur } from './moteur.js';
import { imageDuSite } from './outils.js';

const PAS = 1000 / 60;
const tic = signal(0);

// ─── Le clavier ───
const tenues = new Set();
const NOMMEES = { ArrowLeft: 'gauche', ArrowRight: 'droite', ArrowUp: 'haut', ArrowDown: 'bas', ' ': 'espace', Spacebar: 'espace', Enter: 'entree', Escape: 'echap', Tab: 'tab', Delete: 'suppr', Backspace: 'retour', Home: 'debut', End: 'fin', '+': 'plus', '-': 'moins', Shift: 'maj', Control: 'controle', Alt: 'alt', Meta: 'controle' };
function nomDeTouche(e) {
  if (NOMMEES[e.key]) return NOMMEES[e.key];
  const k = e.key.length === 1 ? e.key.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase() : '';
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

// ─── Le doigt ───
const doigts = new Map();
const etatDuDoigt = (id) => {
  let d = doigts.get(id);
  if (!d) doigts.set(id, (d = { pose: false, x: 0, y: 0 }));
  return d;
};
export function jeuSceneTouchee(id) {
  return etatDuDoigt(id).pose;
}
export function jeuPoint(id) {
  const d = etatDuDoigt(id);
  return { x: d.x, y: d.y };
}

// ─── Les collisions ───
const nombre = (v) => (typeof v === 'number' ? v : NaN);
export function jeuCollision(a, b) {
  if (a == null || b == null) return false;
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
}
const volumeDe = (v) => (v === undefined ? 1 : Math.max(0, Math.min(1, Number(v) || 0)));
export function jouerSon(adresse, volume) {
  if (!geste || typeof window === 'undefined') return;
  sonDe(adresse).then((tampon) => {
    const source = contexte.createBufferSource();
    const gain = contexte.createGain();
    gain.gain.value = volumeDe(volume);
    source.buffer = tampon;
    source.connect(gain).connect(contexte.destination);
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
      try {
        options.pas();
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
function peindre(toile, options, formes, fond) {
  const ctx = toile.getContext('2d');
  if (!ctx) return;
  const echelle = toile.width / options.largeur;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, toile.width, toile.height);
  ctx.setTransform(echelle, 0, 0, echelle, 0, 0);
  if (fond) {
    ctx.fillStyle = fond;
    ctx.fillRect(0, 0, options.largeur, options.hauteur);
  }
  for (const f of formes) {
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
      const [cx, cy] = f.g === 'r' || f.g === 'i' ? [f.x + f.l / 2, f.y + f.h / 2] : f.g === 'l' ? [(f.x + f.x2) / 2, (f.y + f.y2) / 2] : [f.x, f.y];
      ctx.translate(cx, cy);
      ctx.rotate(f.a);
      ctx.translate(-cx, -cy);
    }
    if (f.g === 'r') {
      ctx.fillStyle = c;
      ctx.fillRect(f.x, f.y, Math.max(0, f.l), Math.max(0, f.h));
    } else if (f.g === 'c') {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(f.x, f.y, Math.max(0, f.r), 0, Math.PI * 2);
      ctx.fill();
    } else if (f.g === 'l') {
      ctx.strokeStyle = c;
      ctx.lineWidth = ${EPAISSEUR_LIGNE};
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x2, f.y2);
      ctx.stroke();
    } else if (f.g === 't') {
      ctx.fillStyle = c;
      ctx.font = f.p + 'px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(String(f.t ?? ''), f.x, f.y);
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
      }
    }
    ctx.restore();
  }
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
  const redessiner = () => {
    if (dessin) return;
    dessin = requestAnimationFrame(() => {
      dessin = 0;
      try {
        peindre(toile, options, formes, fond);
      } catch (erreur) {
        signalerErreur(erreur);
      }
    });
  };
  options.redessiner = redessiner;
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
  effet(() => {
    if (options.boucle) void tic.v;
    try {
      formes = options.dessiner();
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
  // Le doigt (ou la souris) : sa place dans les coordonnées de la scène.
  const doigt = etatDuDoigt(options.id);
  const placer = (e) => {
    const r = toile.getBoundingClientRect();
    doigt.x = ((e.clientX - r.left) * options.largeur) / (r.width || 1);
    doigt.y = ((e.clientY - r.top) * options.hauteur) / (r.height || 1);
  };
  const pose = (e) => {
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
  const leve = () => {
    doigt.pose = false;
  };
  toile.addEventListener('pointerdown', pose);
  toile.addEventListener('pointermove', bouge);
  toile.addEventListener('pointerup', leve);
  toile.addEventListener('pointercancel', leve);
  nettoyer(() => {
    suivi?.disconnect();
    if (dessin) cancelAnimationFrame(dessin);
    doigt.pose = false;
  });
}
`;

/** Le style d'une scène : la largeur de son bloc, jamais plus que celle-ci, sans le geste de défilement du doigt. */
export const JEUX_CSS = '.humalis-scene { display: block; width: 100%; height: auto; touch-action: none; user-select: none; -webkit-user-select: none; }\n';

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

/** Une forme en objet court : { g, x, y, … } (voir `peindre` dans JEUX_JS). */
export function formeJs(forme: FormeRI, t: TraduireJs, racine: '/' | '' = '/'): string {
  const champs: string[] = [`g: ${chaine({ rectangle: 'r', cercle: 'c', ligne: 'l', image: 'i', texte: 't' }[forme.genre])}`, `x: ${t.x(forme.x)}`, `y: ${t.x(forme.y)}`];
  if (forme.largeur) champs.push(`l: ${t.x(forme.largeur)}`);
  if (forme.hauteur) champs.push(`h: ${t.x(forme.hauteur)}`);
  if (forme.rayon) champs.push(`r: ${t.x(forme.rayon)}`);
  if (forme.x2) champs.push(`x2: ${t.x(forme.x2)}`);
  if (forme.y2) champs.push(`y2: ${t.x(forme.y2)}`);
  if (forme.genre === 'texte' && forme.contenu) champs.push(`t: ${t.x(forme.contenu)}`, `p: ${forme.taille ?? 20}`);
  if (forme.genre === 'image') champs.push(`s: ${imageJs(forme, t, racine)}`);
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
  const fichier = action.fichier ?? '';
  const adresse = /^([a-z][a-z0-9+.-]*:|\/)/i.test(fichier) ? chaine(fichier) : chaine(`${racine}audio/${nomDeLaCopie(fichier)}`);
  const volume = action.volume ? x(action.volume) : 'undefined';
  return action.operation === 'son' ? `jouerSon(${adresse}, ${volume});` : `jouerMusique(${adresse}, ${action.boucle ? 'true' : 'false'}, ${volume});`;
}

/** La scène en appel de `sceneHumalis` : les réglages, puis les formes relues à chaque changement. */
export function reglagesSceneJs(scene: SceneRI, t: TraduireJs, extra: { touche?: string; boucle: boolean; description: string }, racine: '/' | '' = '/'): string {
  return [
    `id: ${chaine(scene.id)}`,
    `largeur: ${scene.largeur}`,
    `hauteur: ${scene.hauteur}`,
    `description: () => ${extra.description}`,
    ...(scene.fond ? [`fond: () => ${t.x(scene.fond)}`] : []),
    ...(extra.touche ? [`touche: ${extra.touche}`] : []),
    ...(extra.boucle ? ['boucle: true'] : []),
    `dessiner: () => ${formesJs(scene.corps, t, racine)}`,
  ].join(', ');
}

/** Vrai si une page ou un composant emploie une phrase des jeux. */
export function utiliseLesJeux(application: { ecrans: { vue: NoeudVue[]; gestionnaires: import('../../ri/types.js').Gestionnaire[] }[]; composants: { vue: NoeudVue[]; gestionnaires: import('../../ri/types.js').Gestionnaire[] }[]; fonctions?: unknown[] }): boolean {
  // Les jeux et la carte graphique (src/ri/gpu.ts) : tous deux produits par le moteur Humalis.
  return [...application.ecrans, ...application.composants].some((e) => emploieLesJeux(e)) || /"type":"(parallele|gpu)"/.test(JSON.stringify([application.ecrans, application.composants, application.fonctions ?? []]));
}

/** Les jeux demandent le moteur Humalis (ou une application native) : ni React, ni le site statique. */
export const REFUS_JEUX_REACT = 'les jeux (scène, « a chaque image », sons) et la carte graphique sont produits par le moteur Humalis : retirez « --moteur react » (ou « "moteur": "react" » de humalis.projet.json), ou compilez pour Apple, Android ou Windows.';
