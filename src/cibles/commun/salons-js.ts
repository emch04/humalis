/**
 * Le multijoueur sur le web et le bureau (étape 6D) : le module `humalis/salons.js` du moteur Humalis.
 *
 * Une seule connexion à la fois (un salon par application), gardée d'une page à l'autre ; les gestionnaires
 * « quand un evenement "…" arrive » de chaque page s'y inscrivent et s'en retirent quand la page se ferme.
 * Le lissage des autres joueurs suit src/cibles/commun/salons-interpolation.ts (tests/salons-interpolation.test.ts
 * compare les deux).
 */

/** Les noms que le module exporte : une variable du programme ne peut pas les cacher. */
export const NOMS_SALONS = ['salonRejoindre', 'salonCreer', 'salonQuitter', 'salonPartager', 'salonEnvoyer', 'salonJoueurs', 'salonConnecte', 'salonCode', 'salonEvenement', 'salonExpediteur', 'salonEcouter'];

/** Vrai si l'application emploie une phrase de salon (le module est alors écrit). */
export function emploieLesSalons(objet: unknown): boolean {
  return /"type":"salon"|"declencheur":"evenementSalon"/.test(JSON.stringify(objet));
}

export const SALONS_JS = String.raw`// Produit par Humalis : les salons du multijoueur, servis par le serveur Humalis (/humalis/salons/<nom>).
import { signal, nettoyer, signalerErreur } from './moteur.js';

const BASE = import.meta.env.VITE_HUMALIS_SERVEUR ?? '';
/** On montre les autres 100 ms en arrière : il y a presque toujours deux états autour de l'instant montré. */
const RETARD = 100;
const REMONTEE = 0.5;
const TAILLE_ETAT = 4 * 1024;
const TAILLE_EVENEMENT = 16 * 1024;
const RELANCES = [500, 1000, 2000];
const DEFINITIFS = new Set([1008, 1009, 4001, 4002, 4003, 4004, 4005]);

const connecte = signal(false);
const joueurs = signal([]);
const s = {
  ws: null, nom: null, jeton: null, code: '', cadence: 20, refus: null, attente: null, fini: true,
  recu: 0, numero: 0, file: [], partage: undefined, partageTexte: '', dernierEnvoi: 0, essais: 0,
  decalage: Infinity, affiche: -Infinity, tampons: new Map(), infos: new Map(), vus: '',
  courant: null, envoi: null, relance: null, image: null,
};
const ecoutes = new Map();

/** Entre deux états : x, y, z au prorata du temps, rotation par le plus court chemin ; le reste, l'état d'avant. */
export function interpolerSalon(echantillons, t) {
  if (echantillons.length === 0) return {};
  let i = echantillons.length - 1;
  while (i >= 0 && echantillons[i].h > t) i--;
  if (i < 0) return { ...echantillons[0].d };
  const a = echantillons[i];
  const b = echantillons[i + 1];
  if (!b || b.h <= a.h) return { ...a.d };
  const f = (t - a.h) / (b.h - a.h);
  const r = { ...a.d };
  for (const cle of ['x', 'y', 'z']) {
    const va = a.d[cle];
    const vb = b.d[cle];
    if (typeof va === 'number' && typeof vb === 'number') r[cle] = va + (vb - va) * f;
  }
  const ra = a.d.rotation;
  const rb = b.d.rotation;
  if (typeof ra === 'number' && typeof rb === 'number') {
    const ecart = ((((rb - ra) % 360) + 540) % 360) - 180;
    r.rotation = ra + ecart * f;
  }
  return r;
}

function adresse(nom) {
  const racine = BASE ? BASE.replace(/^http/, 'ws') : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host;
  return racine.replace(/\/$/, '') + '/humalis/salons/' + encodeURIComponent(nom);
}

function envoyerTexte(objet) {
  if (s.ws && s.ws.readyState === 1 && s.jeton) s.ws.send(JSON.stringify(objet));
}

function remettre() {
  clearInterval(s.envoi);
  clearTimeout(s.relance);
  cancelAnimationFrame(s.image);
  Object.assign(s, { ws: null, jeton: null, code: '', refus: null, recu: 0, numero: 0, file: [], partage: undefined, partageTexte: '', essais: 0, decalage: Infinity, affiche: -Infinity, envoi: null, relance: null, image: null, vus: '' });
  s.tampons.clear();
  s.infos.clear();
  connecte.v = false;
  joueurs.v = [];
}

function ouvrir(demande) {
  const ws = new WebSocket(adresse(s.nom));
  s.ws = ws;
  ws.onopen = () => ws.send(JSON.stringify({ t: 'entrer', ...demande }));
  ws.onmessage = (e) => {
    if (ws !== s.ws) return;
    try { recevoir(JSON.parse(e.data)); } catch (erreur) { signalerErreur(erreur); }
  };
  ws.onclose = (e) => fermeture(ws, e);
}

function accuser(a) {
  if (typeof a === 'number') s.file = s.file.filter((m) => m.s > a);
}

function recevoir(m) {
  switch (m.t) {
    case 'entre':
      s.jeton = m.jeton;
      s.code = m.code;
      s.cadence = m.cadence;
      s.essais = 0;
      if (s.recu === 0) s.recu = m.s ?? 0;
      accuser(m.a);
      for (const ev of s.file) s.ws.send(JSON.stringify(ev));
      connecte.v = true;
      clearInterval(s.envoi);
      s.envoi = setInterval(envoyerEtat, Math.round(1000 / s.cadence));
      if (s.attente) { s.attente.ok(); s.attente = null; }
      if (!s.image) s.image = requestAnimationFrame(image);
      return;
    case 'etats': {
      const local = Date.now();
      const ecart = local - m.h;
      s.decalage = ecart < s.decalage ? ecart : Math.min(ecart, s.decalage + REMONTEE);
      const presents = new Set();
      for (const j of m.j) {
        presents.add(j.id);
        const tampon = s.tampons.get(j.id) ?? [];
        tampon.push({ h: m.h, d: j.d });
        if (tampon.length > 64) tampon.splice(0, tampon.length - 64);
        s.tampons.set(j.id, tampon);
        s.infos.set(j.id, { id: j.id, nom: j.nom, latence: j.latence, connecte: j.connecte });
      }
      for (const id of [...s.infos.keys()]) if (!presents.has(id)) { s.infos.delete(id); s.tampons.delete(id); }
      accuser(m.a);
      return;
    }
    case 'ev':
      if (m.s <= s.recu) return;
      s.recu = m.s;
      for (const f of [...(ecoutes.get(m.n) ?? [])]) {
        const avant = s.courant;
        s.courant = m;
        try {
          const rendu = f();
          if (rendu && typeof rendu.catch === 'function') rendu.catch(signalerErreur);
        } catch (erreur) {
          signalerErreur(erreur);
        } finally {
          s.courant = avant;
        }
      }
      return;
    case 'ping':
      envoyerTexte({ t: 'pong', h: m.h });
      return;
    case 'refus':
      s.refus = m;
      return;
  }
}

function fermeture(ws, e) {
  if (ws !== s.ws) return;
  s.ws = null;
  connecte.v = false;
  const definitif = s.fini || s.refus || DEFINITIFS.has(e.code) || !s.jeton;
  if (definitif) {
    const raison = s.refus?.raison ?? (s.jeton ? (e.reason || 'le salon a fermé la connexion') : 'le serveur des salons ne répond pas');
    const attente = s.attente;
    s.attente = null;
    remettre();
    s.nom = null;
    s.fini = true;
    if (attente) attente.ko(new Error(raison));
    return;
  }
  // Une coupure : on revient avec le jeton, 0,5 s puis 1 s, 2 s, puis toutes les 5 s (le serveur garde la place 15 s).
  const delai = RELANCES[s.essais] ?? 5000;
  s.essais++;
  s.relance = setTimeout(() => ouvrir({ reprise: { jeton: s.jeton, recu: s.recu } }), delai);
}

function envoyerEtat() {
  if (s.partage === undefined) return;
  const texte = JSON.stringify(s.partage);
  const maintenant = Date.now();
  if (texte === s.partageTexte && maintenant - s.dernierEnvoi < 1000) return;
  s.partageTexte = texte;
  s.dernierEnvoi = maintenant;
  envoyerTexte({ t: 'etat', d: s.partage });
}

/** À chaque image tant qu'on est dans un salon : les autres, lissés. La liste ne change que si quelque chose a bougé. */
function image() {
  s.image = requestAnimationFrame(image);
  if (!Number.isFinite(s.decalage)) return;
  s.affiche = Math.max(s.affiche, Date.now() - s.decalage - RETARD);
  const t = s.affiche;
  const liste = [];
  for (const [id, info] of s.infos) {
    const tampon = s.tampons.get(id) ?? [];
    while (tampon.length > 2 && tampon[1].h <= t - 1000) tampon.shift();
    liste.push({ ...interpolerSalon(tampon, t), ...info });
  }
  const texte = JSON.stringify(liste);
  if (texte !== s.vus) {
    s.vus = texte;
    joueurs.v = liste;
  }
}

function entrer(nom, demande) {
  if (s.nom !== null) salonQuitter();
  s.nom = nom;
  s.fini = false;
  return new Promise((ok, ko) => {
    s.attente = { ok, ko };
    ouvrir(demande);
  });
}

/** « rejoindre le salon "circuit" » (le premier salon ouvert qui a de la place), « … avec code c ». */
export function salonRejoindre(nom, code) {
  return entrer(nom, code === undefined ? { mode: 'ouvert' } : { mode: 'code', code: String(code) });
}

/** « creer un salon "circuit" dans c » : un salon privé ; son code se lit ensuite par salonCode(). */
export function salonCreer(nom) {
  return entrer(nom, { mode: 'creer' });
}

export function salonQuitter() {
  if (s.nom === null) return;
  s.fini = true;
  const ws = s.ws;
  if (ws && ws.readyState === 1) ws.send('{"t":"quitter"}');
  remettre();
  s.nom = null;
  try { ws?.close(1000); } catch { /* déjà fermée */ }
}

function dansUnSalon(phrase) {
  if (s.nom === null) throw new Error('« ' + phrase + ' » : rejoignez un salon d\'abord.');
}

/** « partager v avec le salon » : la dernière fiche part à la cadence du salon. */
export function salonPartager(valeur) {
  dansUnSalon('partager … avec le salon');
  if (typeof valeur !== 'object' || valeur === null || Array.isArray(valeur)) throw new Error('« partager … avec le salon » attend une fiche.');
  if (new TextEncoder().encode(JSON.stringify(valeur)).length > TAILLE_ETAT) throw new Error('la fiche partagée dépasse 4 Kio : partagez seulement ce que les autres doivent voir.');
  s.partage = JSON.parse(JSON.stringify(valeur));
}

/** « envoyer evenement "x" avec v au salon » : fiable et dans l'ordre (gardé jusqu'à l'accusé du serveur). */
export function salonEnvoyer(nom, valeur) {
  dansUnSalon('envoyer evenement … au salon');
  const ev = { t: 'ev', n: nom, d: valeur === undefined ? {} : JSON.parse(JSON.stringify(valeur)), s: ++s.numero };
  if (new TextEncoder().encode(JSON.stringify(ev)).length > TAILLE_EVENEMENT) throw new Error('l\'événement « ' + nom + ' » dépasse 16 Kio.');
  s.file.push(ev);
  if (s.ws && s.ws.readyState === 1 && s.jeton) s.ws.send(JSON.stringify(ev));
}

export function salonJoueurs() {
  return joueurs.v;
}

export function salonConnecte() {
  return connecte.v;
}

export function salonCode() {
  return s.code;
}

/** Dans « quand un evenement … arrive » : la fiche reçue et son expéditeur (lus avant toute attente). */
export function salonEvenement() {
  return s.courant?.d ?? {};
}

export function salonExpediteur() {
  return s.courant?.de ?? '';
}

/** Un gestionnaire de la page, retiré quand la page se ferme. */
export function salonEcouter(nom, f) {
  const liste = ecoutes.get(nom) ?? new Set();
  ecoutes.set(nom, liste);
  liste.add(f);
  nettoyer(() => liste.delete(f));
}
`;

type ValeurSalonRI = { operation: 'joueurs' | 'connecte' | 'code' | 'evenement' | 'expediteur' };
type ActionSalonRI = { operation: 'creer' | 'rejoindre' | 'quitter' | 'partager' | 'evenement'; salon?: string; code?: unknown; valeur?: unknown; evenement?: string };

/** Une valeur de salon, en JavaScript. */
export function valeurSalonJs(v: ValeurSalonRI): string {
  return { joueurs: 'salonJoueurs()', connecte: 'salonConnecte()', code: 'salonCode()', evenement: 'salonEvenement()', expediteur: 'salonExpediteur()' }[v.operation];
}

/** La valeur au HTML de départ : personne n'est encore dans le salon. */
export function valeurSalonInitiale(v: ValeurSalonRI): unknown {
  return { joueurs: [], connecte: false, code: '', evenement: {}, expediteur: '' }[v.operation];
}

/** Une phrase de salon, en JavaScript (entrer attend la réponse du serveur ; une erreur se rattrape par « essayer »). */
export function actionSalonJs<V>(a: ActionSalonRI & { code?: V; valeur?: V }, x: (v: V) => string): string {
  const nom = JSON.stringify(a.salon ?? '');
  switch (a.operation) {
    case 'creer':
      return `await salonCreer(${nom});`;
    case 'rejoindre':
      return `await salonRejoindre(${nom}${a.code !== undefined ? `, ${x(a.code)}` : ''});`;
    case 'quitter':
      return 'salonQuitter();';
    case 'partager':
      return `salonPartager(${x(a.valeur as V)});`;
    case 'evenement':
      return `salonEnvoyer(${JSON.stringify(a.evenement ?? '')}${a.valeur !== undefined ? `, ${x(a.valeur)}` : ''});`;
  }
}
