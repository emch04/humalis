/**
 * L'embarqué (niveaux 1 et 4, validés par le responsable le 1er décembre 2026) : le micrologiciel d'une carte.
 *
 *     branchements :
 *         led sur la broche 2 en sortie
 *         bouton sur la broche 0 en entree, tiree vers le haut
 *         ventilateur sur la broche 5 en modulation a 25 kilohertz, entre 0 et 80 %
 *         sonde sur la broche 4 en analogique
 *
 *     chien de garde 2 secondes
 *
 *     tache regulation toutes les 10 millisecondes, priorite haute, au plus 2 millisecondes :
 *         …
 *         si elle depasse :
 *             noter "régulation en retard"
 *
 *     quand bouton descend :
 *         envoyer 1 dans appuis
 *
 *     toutes les 500 millisecondes :
 *         basculer led
 *
 *     micrologiciel pour "esp32-s3" :
 *         allumer led
 *
 * Dans les blocs : « allumer led », « eteindre led », « basculer led », « regler ventilateur a 60 % » ; les valeurs
 * « bouton est appuye » (« est haut », « est bas ») et « tension de sonde » ; « liste de nombres de 60 au plus ».
 *
 * « la », « le », « les », « a », « au » et « de » sont des petits mots, déjà écartés par le lexer.
 */
import { ErreurSyntaxique } from './erreurs.js';
import type { FluxTokens } from './fluxTokens.js';
import type { Token } from '../lexer/types.js';
import type { ActionCarte, BluetoothCarte, ActionBroche, ActionBus, AppareilCarte, AppelPilote, Branchement, BusCarte, EvenementCarte, Expression, GenreBus, Instruction, ListeBornee, Micrologiciel, Pilote, TacheCarte, ValeurBroche } from './ast.js';
import { analyserBloc, analyserOperande, analyserExpression, analyserFonction, analyserTypeAnnote, chaqueLigne, estLeMot } from './parser.js';
import { commencerLectureRos, lireActionRos, lireHautRos, lireValeurRos, restaurerMessages, rosLu } from './ros.js';

const EXEMPLES = {
  branchement: 'led sur la broche 2 en sortie',
  entree: 'bouton sur la broche 0 en entree, tiree vers le haut',
  modulation: 'ventilateur sur la broche 5 en modulation a 25 kilohertz, entre 0 et 80 %',
  tache: 'tache mesure toutes les 1 seconde, priorite normale, au plus 50 millisecondes :',
  micrologiciel: 'micrologiciel pour "esp32-s3" :',
  quand: 'quand bouton descend :',
  chien: 'chien de garde 2 secondes',
  regler: 'regler ventilateur a 60 %',
  liste: 'liste de nombres de 60 au plus',
  busI2c: 'bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz',
  busSpi: 'bus spi ecran : horloge 12, donnees 11, retour 13, choix 10, a 20 megahertz',
  liaison: 'liaison serie gps : emission 17, reception 18, a 9600 bauds',
  appareil: 'meteo sur le bus capteurs en bme280',
  pilote: 'pilote bme280 sur i2c a l\'adresse 0x76 :',
  ecrire: 'ecrire [0xF4, 0x27] sur capteurs a 0x76',
  lire: 'lire 6 octets de capteurs a 0x76 au registre 0xF7 dans brut',
  ligne: 'lire une ligne de gps dans phrase',
  echanger: 'echanger donnees avec ecran dans retour',
  wifi: 'se connecter au wifi reseau avec cle_reseau',
  messagerie: 'messagerie "mqtts://…" :',
  abonnement: 'quand un message arrive sur "station/commandes" :',
  publier: 'publier mesure sur "station/mesures"',
  bluetooth: 'bluetooth "Station" :',
  service: 'service "181A" :',
  caracteristique: 'caracteristique temperature "2A6E" en lecture et en notification',
  miseAJour: 'mettre a jour depuis "https://…/station.bin" signee par cle_publique',
  dormir: 'dormir 10 minutes',
};

/* ─── Ce que la lecture du fichier a déjà vu ─────────────────────────────── */

/** Les broches nommées par « branchements : », avec leur mode : les phrases des blocs les reconnaissent. */
let broches = new Map<string, Branchement>();
/** Les bus (« bus i2c capteurs », « liaison serie gps ») et les appareils (« meteo sur le bus capteurs en bme280 »). */
let bus = new Map<string, BusCarte>();
let appareils = new Map<string, AppareilCarte>();
/** Les pilotes lus, et le genre de bus du pilote en cours de lecture (ses actions de bus sont implicites). */
let pilotes: Pilote[] = [];
let piloteEnCours: GenreBus | undefined;
let lu: Omit<Micrologiciel, 'carte' | 'corps' | 'ligne'> & Partial<Pick<Micrologiciel, 'carte' | 'corps' | 'ligne'>> & { lignesBranchements?: number } = nouveau();

function nouveau() {
  return { branchements: [], taches: [], evenements: [], bus: [], appareils: [] } as typeof lu;
}

/** Au début de la lecture d'un fichier. */
export function commencerLectureEmbarque(): void {
  broches = new Map();
  bus = new Map();
  appareils = new Map();
  pilotes = [];
  piloteEnCours = undefined;
  lu = nouveau();
  commencerLectureRos();
}

/**
 * Avant l'analyse d'un projet : les broches, les bus et les appareils de son micrologiciel redeviennent connus. Un texte
 * comme « {meteo.temperature()} » est relu pendant l'analyse, quand la lecture d'un paquet a pu effacer ce que le
 * fichier principal avait nommé.
 */
export function restaurerBranchements(m: Micrologiciel | undefined): void {
  if (!m) return;
  broches = new Map(m.branchements.map((b) => [b.nom, b]));
  bus = new Map(m.bus.map((b) => [b.nom, b]));
  appareils = new Map(m.appareils.map((a) => [a.nom, a]));
  restaurerMessages(m.ros?.noeuds, m.ros?.types);
}

/** Les pilotes lus dans ce fichier. */
export function pilotesLus(): Pilote[] {
  return pilotes;
}

/** Un nom de broche, de bus ou d'appareil, déjà pris dans les branchements. */
const nomPris = (nom: string) => broches.has(nom) || bus.has(nom) || appareils.has(nom);

/** À la fin : le micrologiciel lu, s'il y en a un (ou ses morceaux sans le bloc, que l'analyse signale). */
export function micrologicielLu(): Micrologiciel | undefined {
  const ros = rosLu();
  const vu = lu.carte !== undefined || lu.branchements.length > 0 || lu.taches.length > 0 || lu.evenements.length > 0 || lu.chienDeGarde || lu.bus.length > 0 || ros.ros !== undefined;
  if (!vu) return undefined;
  // Des nœuds ROS 2 sans « micrologiciel pour … » : un programme pour Linux (--cible ros2), sur la « carte » ros2.
  const seulementRos = ros.ros !== undefined && lu.carte === undefined && lu.branchements.length === 0 && lu.taches.length === 0 && lu.evenements.length === 0 && lu.bus.length === 0;
  const premier = ros.ros?.noeuds[0]?.ligne ?? ros.ros?.superviseurs[0]?.ligne ?? 0;
  return {
    carte: lu.carte ?? (seulementRos ? 'ros2' : ''), corps: lu.corps ?? [], ligne: lu.ligne ?? (seulementRos ? premier : 0), branchements: lu.branchements, taches: [...lu.taches, ...ros.taches], evenements: [...lu.evenements, ...ros.evenements], bus: lu.bus, appareils: lu.appareils,
    ...(ros.ros ? { ros: ros.ros } : {}),
    ...(lu.chienDeGarde ? { chienDeGarde: lu.chienDeGarde } : {}),
    ...(lu.messagerie ? { messagerie: lu.messagerie } : {}),
    ...(lu.bluetooth ? { bluetooth: lu.bluetooth } : {}),
    ...(lu.sommeilLeger ? { sommeilLeger: lu.sommeilLeger } : {}),
  };
}

/** Chaque corps du micrologiciel lu (démarrage, tâches, dépassements, événements) : les constantes y sont ajoutées. */
export function corpsEmbarques(): Instruction[][] {
  const ros = rosLu();
  return [...ros.taches.map((t) => t.corps), ...ros.evenements.map((e) => e.corps), ...(lu.corps ? [lu.corps] : []), ...lu.taches.flatMap((t) => [t.corps, ...(t.depasse ? [t.depasse.corps] : [])]), ...lu.evenements.map((e) => e.corps), ...(lu.messagerie?.abonnements.map((a) => a.corps) ?? [])];
}

/* ─── Petits outils ───────────────────────────────────────────────────── */

const estPonctuation = (t: Token, v: string) => t.type === 'PONCTUATION' && t.valeur === v;
const estNomDeBroche = (t: Token) => (t.type === 'IDENTIFIANT' || t.type === 'MOT_CLE') && /^[a-z_][a-z0-9_]*$/u.test(t.valeur);
const motDe = (t: Token) => (t.original ?? t.valeur).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function mot(flux: FluxTokens, attendu: string, exemple: string): Token {
  if (!estLeMot(flux.actuel(), attendu)) throw new ErreurSyntaxique(`il manque « ${attendu} » : ${exemple}`, flux.actuel().ligne);
  return flux.avancer();
}

function deuxPoints(flux: FluxTokens, exemple: string): void {
  if (!estPonctuation(flux.actuel(), ':')) throw new ErreurSyntaxique(`il manque les deux-points à la fin de la ligne : ${exemple}`, flux.actuel().ligne);
  flux.avancer();
}

function nombre(flux: FluxTokens, description: string, exemple: string): number {
  const negatif = estPonctuation(flux.actuel(), '-');
  if (negatif) flux.avancer();
  const t = flux.actuel();
  if (t.type !== 'NOMBRE') throw new ErreurSyntaxique(`${description} est un nombre : ${exemple}`, t.ligne);
  flux.avancer();
  const n = Number(String(t.valeur).replace(',', '.'));
  return negatif ? -n : n;
}

const finDeLigne = (t: Token) => t.type === 'FIN_LIGNE' || t.type === 'FIN_FICHIER' || t.type === 'DEDENT' || t.type === 'INDENT';

/* ─── En haut du fichier ──────────────────────────────────────────────── */

/**
 * Lit une construction de l'embarqué en haut du fichier, si c'en est une : « branchements : », « chien de garde … »,
 * « tache … : », « quand bouton descend : », « toutes les … : », « micrologiciel pour "…" : ». Rend vrai si elle l'a lue.
 */
export function lireHautEmbarque(flux: FluxTokens): boolean {
  if (lireHautRos(flux)) return true;
  const t = flux.actuel();
  if (estLeMot(t, 'branchements') && estPonctuation(flux.regarder(1), ':')) {
    lireBranchements(flux);
    return true;
  }
  if (estLeMot(t, 'chien') && estLeMot(flux.regarder(1), 'garde')) {
    const debut = flux.avancer();
    flux.avancer();
    if (lu.chienDeGarde) throw new ErreurSyntaxique(`un seul chien de garde par micrologiciel (le premier est ligne ${lu.chienDeGarde.ligne}).`, debut.ligne);
    if (finDeLigne(flux.actuel())) throw new ErreurSyntaxique(`le chien de garde attend sa durée : ${EXEMPLES.chien}`, debut.ligne);
    lu.chienDeGarde = { duree: analyserOperande(flux), ligne: debut.ligne };
    return true;
  }
  if (estLeMot(t, 'tache') && estNomDeBroche(flux.regarder(1)) && !estLeMot(flux.regarder(1), 'de')) {
    lu.taches.push(lireTache(flux));
    return true;
  }
  if (t.type === 'MOT_CLE' && t.valeur === 'quand' && broches.has(flux.regarder(1).valeur) && ['monte', 'descend', 'change'].some((f) => estLeMot(flux.regarder(2), f))) {
    const debut = flux.avancer();
    const broche = flux.avancer().valeur;
    const front = motDe(flux.avancer()) as 'monte' | 'descend' | 'change';
    deuxPoints(flux, EXEMPLES.quand);
    lu.evenements.push({ genre: 'interruption', broche, front, corps: analyserBloc(flux), ligne: debut.ligne });
    return true;
  }
  if (estLeMot(t, 'toutes') && flux.regarder(1).type === 'NOMBRE') {
    const debut = flux.avancer();
    const periode = analyserOperande(flux);
    deuxPoints(flux, 'toutes les 500 millisecondes :');
    const evenement: EvenementCarte = { genre: 'minuterie', periode, corps: analyserBloc(flux), ligne: debut.ligne };
    lu.evenements.push(evenement);
    return true;
  }
  // Le niveau 3 : « quand le wifi se coupe : », « messagerie "…" : », « bluetooth "…" : », « sommeil leger autorise ».
  if (t.type === 'MOT_CLE' && t.valeur === 'quand' && estLeMot(flux.regarder(1), 'wifi')) {
    const debut = flux.avancer();
    flux.avancer();
    const etat = estLeMot(flux.actuel(), 'coupe') ? 'coupe' : estLeMot(flux.actuel(), 'revient') ? 'revient' : undefined;
    if (!etat) throw new ErreurSyntaxique('le Wi-Fi « se coupe » ou « revient » : quand le wifi se coupe :', debut.ligne);
    flux.avancer();
    deuxPoints(flux, `quand le wifi ${etat === 'coupe' ? 'se coupe' : 'revient'} :`);
    lu.evenements.push({ genre: 'wifi', etat, corps: analyserBloc(flux), ligne: debut.ligne });
    return true;
  }
  if (estLeMot(t, 'messagerie') && !estPonctuation(flux.regarder(1), ':')) {
    const debut = flux.avancer();
    if (lu.messagerie) throw new ErreurSyntaxique(`un seul bloc « messagerie » par micrologiciel (le premier est ligne ${lu.messagerie.ligne}).`, debut.ligne);
    const adresse = analyserExpression(flux);
    deuxPoints(flux, EXEMPLES.messagerie);
    const m: NonNullable<Micrologiciel['messagerie']> = { adresse, abonnements: [], ligne: debut.ligne };
    chaqueLigne(flux, () => {
      const q = flux.actuel();
      if (!(q.type === 'MOT_CLE' && q.valeur === 'quand' && estLeMot(flux.regarder(1), 'message') && estLeMot(flux.regarder(2), 'arrive') && estLeMot(flux.regarder(3), 'sur'))) {
        throw new ErreurSyntaxique(`le bloc « messagerie » dit ce que fait chaque message reçu : ${EXEMPLES.abonnement}`, q.ligne);
      }
      for (let k = 0; k < 4; k++) flux.avancer();
      const sujet = analyserExpression(flux);
      deuxPoints(flux, EXEMPLES.abonnement);
      m.abonnements.push({ sujet, corps: analyserBloc(flux), ligne: q.ligne });
    });
    lu.messagerie = m;
    return true;
  }
  if (estLeMot(t, 'bluetooth') && flux.regarder(1).type === 'CHAINE') {
    lu.bluetooth = lireBluetooth(flux);
    return true;
  }
  if (estLeMot(t, 'sommeil') && estLeMot(flux.regarder(1), 'leger') && estLeMot(flux.regarder(2), 'autorise')) {
    const debut = flux.avancer();
    flux.avancer();
    flux.avancer();
    lu.sommeilLeger = { ligne: debut.ligne };
    return true;
  }
  if (estLeMot(t, 'pilote') && estLeMot(flux.regarder(2), 'sur')) {
    pilotes.push(lirePilote(flux));
    return true;
  }
  if (estLeMot(t, 'micrologiciel')) {
    const debut = flux.avancer();
    if (lu.ligne !== undefined) throw new ErreurSyntaxique(`un fichier n'a qu'un bloc « micrologiciel » (le premier est ligne ${lu.ligne}).`, debut.ligne);
    mot(flux, 'pour', EXEMPLES.micrologiciel);
    const carte = flux.attendre('CHAINE', undefined, `le nom de la carte entre guillemets : ${EXEMPLES.micrologiciel}`).valeur;
    deuxPoints(flux, EXEMPLES.micrologiciel);
    lu.carte = carte;
    lu.ligne = debut.ligne;
    lu.corps = analyserBloc(flux);
    return true;
  }
  return false;
}

function lireBranchements(flux: FluxTokens): void {
  const debut = flux.avancer();
  flux.avancer();
  if (lu.lignesBranchements !== undefined) throw new ErreurSyntaxique(`un seul bloc « branchements » par fichier (le premier est ligne ${lu.lignesBranchements}).`, debut.ligne);
  if (lu.taches.length || lu.evenements.length || lu.ligne !== undefined) throw new ErreurSyntaxique('le bloc « branchements » s\'écrit en haut du fichier, avant les tâches, les interruptions et le micrologiciel.', debut.ligne);
  lu.lignesBranchements = debut.ligne;
  chaqueLigne(flux, () => {
    const t = flux.actuel();
    if ((estLeMot(t, 'bus') && (estLeMot(flux.regarder(1), 'i2c') || estLeMot(flux.regarder(1), 'spi'))) || (estLeMot(t, 'liaison') && estLeMot(flux.regarder(1), 'serie'))) {
      const b = lireBus(flux);
      if (nomPris(b.nom)) throw new ErreurSyntaxique(`« ${b.nom} » est déjà branché plus haut : chaque broche, bus ou appareil a son propre nom.`, b.ligne);
      bus.set(b.nom, b);
      lu.bus.push(b);
      return;
    }
    if (estNomDeBroche(t) && estLeMot(flux.regarder(1), 'sur') && (estLeMot(flux.regarder(2), 'bus') || estLeMot(flux.regarder(2), 'liaison'))) {
      const a = lireAppareil(flux);
      if (nomPris(a.nom)) throw new ErreurSyntaxique(`« ${a.nom} » est déjà branché plus haut : chaque broche, bus ou appareil a son propre nom.`, a.ligne);
      appareils.set(a.nom, a);
      lu.appareils.push(a);
      return;
    }
    const b = lireBranchement(flux);
    if (nomPris(b.nom)) throw new ErreurSyntaxique(`« ${b.nom} » est déjà branché plus haut : chaque broche a son propre nom.`, b.ligne);
    broches.set(b.nom, b);
    lu.branchements.push(b);
  });
  if (lu.branchements.length === 0 && lu.bus.length === 0) throw new ErreurSyntaxique(`« branchements » attend au moins une broche en dessous, décalée : ${EXEMPLES.branchement}`, debut.ligne);
}

function lireBranchement(flux: FluxTokens): Branchement {
  const t = flux.actuel();
  if (!estNomDeBroche(t)) throw new ErreurSyntaxique(`chaque ligne de « branchements » commence par le nom de la broche : ${EXEMPLES.branchement}`, t.ligne);
  flux.avancer();
  const nom = t.valeur;
  mot(flux, 'sur', EXEMPLES.branchement);
  mot(flux, 'broche', EXEMPLES.branchement);
  const numero = nombre(flux, 'le numéro de la broche', EXEMPLES.branchement);
  if (!Number.isInteger(numero) || numero < 0) throw new ErreurSyntaxique(`le numéro d'une broche est un nombre entier : ${EXEMPLES.branchement}`, t.ligne);
  mot(flux, 'en', EXEMPLES.branchement);
  const m = flux.actuel();
  const mode = (['sortie', 'entree', 'modulation', 'analogique'] as const).find((x) => estLeMot(m, x));
  if (!mode) throw new ErreurSyntaxique(`une broche est « en sortie », « en entree », « en modulation » ou « en analogique » : ${EXEMPLES.branchement}`, m.ligne);
  flux.avancer();
  const b: Branchement = { nom, numero, mode, ligne: t.ligne };
  if (mode === 'modulation') {
    if (finDeLigne(flux.actuel()) || estPonctuation(flux.actuel(), ',')) throw new ErreurSyntaxique(`une modulation a sa fréquence : ${EXEMPLES.modulation}`, t.ligne);
    const f = analyserOperande(flux);
    if (f.type !== 'Mesure' && f.type !== 'Nombre') throw new ErreurSyntaxique(`la fréquence s'écrit avec son unité : ${EXEMPLES.modulation}`, t.ligne);
    b.frequence = f;
  }
  while (estPonctuation(flux.actuel(), ',')) {
    flux.avancer();
    if (estLeMot(flux.actuel(), 'tiree')) {
      if (mode !== 'entree') throw new ErreurSyntaxique(`« tiree vers … » s'écrit pour une entrée : ${EXEMPLES.entree}`, t.ligne);
      flux.avancer();
      mot(flux, 'vers', EXEMPLES.entree);
      const sens = estLeMot(flux.actuel(), 'haut') ? 'haut' : estLeMot(flux.actuel(), 'bas') ? 'bas' : undefined;
      if (!sens) throw new ErreurSyntaxique(`une entrée est tirée « vers le haut » ou « vers le bas » : ${EXEMPLES.entree}`, t.ligne);
      flux.avancer();
      b.tirage = sens;
      continue;
    }
    if (estLeMot(flux.actuel(), 'entre')) {
      if (mode !== 'modulation') throw new ErreurSyntaxique(`« entre … et … % » borne le rapport d'une modulation : ${EXEMPLES.modulation}`, t.ligne);
      flux.avancer();
      const min = nombre(flux, 'la borne basse', EXEMPLES.modulation);
      mot(flux, 'et', EXEMPLES.modulation);
      const max = nombre(flux, 'la borne haute', EXEMPLES.modulation);
      if (!estPonctuation(flux.actuel(), '%') && !estLeMot(flux.actuel(), 'pourcents')) throw new ErreurSyntaxique(`les bornes d'une modulation sont en pourcents : ${EXEMPLES.modulation}`, t.ligne);
      flux.avancer();
      if (min < 0 || max > 100 || min >= max) throw new ErreurSyntaxique(`les bornes d'une modulation vont de 0 à 100 %, la première plus petite que la seconde : ${EXEMPLES.modulation}`, t.ligne);
      b.bornes = { min, max };
      continue;
    }
    throw new ErreurSyntaxique(`après la virgule : « tiree vers le haut » (entrée) ou « entre 0 et 80 % » (modulation) : ${mode === 'entree' ? EXEMPLES.entree : EXEMPLES.modulation}`, flux.actuel().ligne);
  }
  if (!finDeLigne(flux.actuel())) throw new ErreurSyntaxique(`« ${flux.actuel().original ?? flux.actuel().valeur} » est de trop sur cette ligne : ${mode === 'entree' ? EXEMPLES.entree : mode === 'modulation' ? EXEMPLES.modulation : EXEMPLES.branchement}`, flux.actuel().ligne);
  return b;
}

/** « bus i2c capteurs : donnees 8, horloge 9, a 400 kilohertz », « liaison serie gps : emission 17, reception 18, a 9600 bauds ». */
function lireBus(flux: FluxTokens): BusCarte {
  const debut = flux.avancer();
  const genre: GenreBus = estLeMot(debut, 'liaison') ? 'serie' : estLeMot(flux.actuel(), 'i2c') ? 'i2c' : 'spi';
  flux.avancer();
  const exemple = genre === 'i2c' ? EXEMPLES.busI2c : genre === 'spi' ? EXEMPLES.busSpi : EXEMPLES.liaison;
  const t = flux.actuel();
  if (!estNomDeBroche(t)) throw new ErreurSyntaxique(`le bus a un nom : ${exemple}`, debut.ligne);
  flux.avancer();
  deuxPoints(flux, exemple);
  const b: BusCarte = { nom: t.valeur, genre, broches: [], ligne: debut.ligne };
  const roles = genre === 'i2c' ? ['donnees', 'horloge'] : genre === 'spi' ? ['horloge', 'donnees', 'retour', 'choix'] : ['emission', 'reception'];
  for (let premier = true; !finDeLigne(flux.actuel()); premier = false) {
    if (!premier) {
      if (!estPonctuation(flux.actuel(), ',')) throw new ErreurSyntaxique(`les broches et la fréquence d'un bus sont séparées par des virgules : ${exemple}`, debut.ligne);
      flux.avancer();
    }
    const r = flux.actuel();
    const role = roles.find((x) => estLeMot(r, x));
    if (role) {
      flux.avancer();
      if (b.broches.some((x) => x.role === role)) throw new ErreurSyntaxique(`la broche « ${role} » est donnée deux fois : ${exemple}`, debut.ligne);
      const numero = nombre(flux, `la broche « ${role} »`, exemple);
      if (!Number.isInteger(numero) || numero < 0) throw new ErreurSyntaxique(`le numéro d'une broche est un nombre entier : ${exemple}`, debut.ligne);
      b.broches.push({ role: role as BusCarte['broches'][number]['role'], numero, ligne: debut.ligne });
      continue;
    }
    if (r.type === 'NOMBRE') {
      const f = analyserOperande(flux);
      if (f.type !== 'Mesure' && f.type !== 'Nombre') throw new ErreurSyntaxique(`la ${genre === 'serie' ? 'vitesse' : 'fréquence'} s'écrit avec son unité : ${exemple}`, debut.ligne);
      b.frequence = f;
      continue;
    }
    throw new ErreurSyntaxique(`un bus ${genre === 'serie' ? 'série' : genre} se règle par ${roles.map((x) => `« ${x} »`).join(', ')} et sa ${genre === 'serie' ? 'vitesse' : 'fréquence'} : ${exemple}`, debut.ligne);
  }
  const manque = roles.filter((x) => !b.broches.some((y) => y.role === x));
  if (manque.length) throw new ErreurSyntaxique(`il manque ${manque.map((x) => `la broche « ${x} »`).join(' et ')} : ${exemple}`, debut.ligne);
  if (!b.frequence) throw new ErreurSyntaxique(`il manque la ${genre === 'serie' ? 'vitesse' : 'fréquence'} du bus : ${exemple}`, debut.ligne);
  return b;
}

/** « meteo sur le bus capteurs en bme280 [a l'adresse 0x77] », « air sur la liaison gps en pms5003 ». */
function lireAppareil(flux: FluxTokens): AppareilCarte {
  const t = flux.avancer();
  flux.avancer();
  const surLiaison = estLeMot(flux.avancer(), 'liaison');
  const nomBus = flux.actuel();
  if (!estNomDeBroche(nomBus)) throw new ErreurSyntaxique(`un appareil se branche sur un bus nommé plus haut : ${EXEMPLES.appareil}`, t.ligne);
  flux.avancer();
  const b = bus.get(nomBus.valeur);
  if (!b) throw new ErreurSyntaxique(`« ${nomBus.valeur} » n'est pas un bus des branchements (écrit plus haut) : ${surLiaison ? EXEMPLES.liaison : EXEMPLES.busI2c}`, t.ligne);
  mot(flux, 'en', EXEMPLES.appareil);
  const pilote = flux.actuel();
  if (!estNomDeBroche(pilote)) throw new ErreurSyntaxique(`après « en » vient le pilote de l'appareil : ${EXEMPLES.appareil}`, t.ligne);
  flux.avancer();
  const a: AppareilCarte = { nom: t.valeur, bus: b.nom, pilote: pilote.valeur, ligne: t.ligne };
  if (estLeMot(flux.actuel(), 'adresse')) {
    flux.avancer();
    a.adresse = nombre(flux, 'l\'adresse', 'meteo sur le bus capteurs en bme280 a l\'adresse 0x77');
  }
  if (!finDeLigne(flux.actuel())) throw new ErreurSyntaxique(`« ${flux.actuel().original ?? flux.actuel().valeur} » est de trop sur cette ligne : ${EXEMPLES.appareil}`, t.ligne);
  return a;
}

/** « bluetooth "Station" : », puis « service "181A" : » et ses caractéristiques. */
function lireBluetooth(flux: FluxTokens): BluetoothCarte {
  const debut = flux.avancer();
  if (lu.bluetooth) throw new ErreurSyntaxique(`un seul bloc « bluetooth » par micrologiciel (le premier est ligne ${lu.bluetooth.ligne}).`, debut.ligne);
  const b: BluetoothCarte = { nom: flux.avancer().valeur, services: [], ligne: debut.ligne };
  deuxPoints(flux, EXEMPLES.bluetooth);
  chaqueLigne(flux, () => {
    const s = flux.actuel();
    if (!estLeMot(s, 'service') || flux.regarder(1).type !== 'CHAINE') throw new ErreurSyntaxique(`un bloc « bluetooth » a des services : ${EXEMPLES.service}`, s.ligne);
    flux.avancer();
    const service: BluetoothCarte['services'][number] = { uuid: flux.avancer().valeur, caracteristiques: [], ligne: s.ligne };
    deuxPoints(flux, EXEMPLES.service);
    chaqueLigne(flux, () => {
      const c = flux.actuel();
      if (!estLeMot(c, 'caracteristique') || !estNomDeBroche(flux.regarder(1)) || flux.regarder(2).type !== 'CHAINE') {
        throw new ErreurSyntaxique(`un service a des caractéristiques : ${EXEMPLES.caracteristique}`, c.ligne);
      }
      flux.avancer();
      const variable = flux.avancer().valeur;
      const uuid = flux.avancer().valeur;
      const car = { variable, uuid, lecture: false, ecriture: false, notification: false, ligne: c.ligne };
      for (let premier = true; !finDeLigne(flux.actuel()); premier = false) {
        if (!premier) mot(flux, 'et', EXEMPLES.caracteristique);
        mot(flux, 'en', EXEMPLES.caracteristique);
        const m = flux.actuel();
        if (estLeMot(m, 'lecture')) car.lecture = true;
        else if (estLeMot(m, 'ecriture')) car.ecriture = true;
        else if (estLeMot(m, 'notification')) car.notification = true;
        else throw new ErreurSyntaxique(`une caractéristique est « en lecture », « en ecriture » ou « en notification » : ${EXEMPLES.caracteristique}`, c.ligne);
        flux.avancer();
      }
      if (!car.lecture && !car.ecriture && !car.notification) throw new ErreurSyntaxique(`une caractéristique dit ce qu'on en fait : ${EXEMPLES.caracteristique}`, c.ligne);
      service.caracteristiques.push(car);
    });
    b.services.push(service);
  });
  return b;
}

/** « variable compteur = 0 gardee pendant le sommeil » : lit la fin de la ligne si c'est elle. */
export function gardeePendantLeSommeil(flux: FluxTokens): boolean {
  if (!estLeMot(flux.actuel(), 'gardee') || !estLeMot(flux.regarder(1), 'pendant') || !estLeMot(flux.regarder(2), 'sommeil')) return false;
  flux.avancer();
  flux.avancer();
  flux.avancer();
  return true;
}

/** Les actions du niveau 3 : Wi-Fi, messagerie, Bluetooth, mise à jour, sommeil ; sinon undefined. */
function lireActionConnectee(flux: FluxTokens): ActionCarte | undefined {
  const t = flux.actuel();
  if (estLeMot(t, 'connecter') && flux.liaisonAvant()?.valeur === 'se' && estLeMot(flux.regarder(1), 'wifi')) {
    flux.avancer();
    flux.avancer();
    const reseau = analyserOperande(flux);
    mot(flux, 'avec', EXEMPLES.wifi);
    return { type: 'ActionCarte', operation: 'wifi', valeurs: [reseau, analyserExpression(flux)], ligne: t.ligne };
  }
  if (estLeMot(t, 'publier') && flux.regarder(1).ligne === t.ligne) {
    flux.avancer();
    const valeur = analyserExpression(flux);
    mot(flux, 'sur', EXEMPLES.publier);
    return { type: 'ActionCarte', operation: 'publier', valeurs: [valeur, analyserExpression(flux)], ligne: t.ligne };
  }
  if (estLeMot(t, 'notifier') && estNomDeBroche(flux.regarder(1)) && flux.regarder(1).ligne === t.ligne) {
    flux.avancer();
    return { type: 'ActionCarte', operation: 'notifier', valeurs: [], nom: flux.avancer().valeur, ligne: t.ligne };
  }
  if (estLeMot(t, 'mettre') && estLeMot(flux.regarder(1), 'jour') && estLeMot(flux.regarder(2), 'depuis')) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    const adresse = analyserOperande(flux);
    mot(flux, 'signee', EXEMPLES.miseAJour);
    mot(flux, 'par', EXEMPLES.miseAJour);
    return { type: 'ActionCarte', operation: 'mettreAJour', valeurs: [adresse, analyserExpression(flux)], ligne: t.ligne };
  }
  if (estLeMot(t, 'valider') && estLeMot(flux.regarder(1), 'mise') && estLeMot(flux.regarder(2), 'jour')) {
    flux.avancer();
    flux.avancer();
    flux.avancer();
    return { type: 'ActionCarte', operation: 'valider', valeurs: [], ligne: t.ligne };
  }
  if (estLeMot(t, 'dormir') && flux.regarder(1).ligne === t.ligne) {
    flux.avancer();
    // « dormir jusqu'a ce que bouton descende » : « jusqu » « ' », puis « ce que ».
    if (estLeMot(flux.actuel(), 'jusqu')) {
      flux.avancer();
      if (estPonctuation(flux.actuel(), '\'')) flux.avancer();
      mot(flux, 'ce', 'dormir jusqu\'a ce que bouton descende');
      mot(flux, 'que', 'dormir jusqu\'a ce que bouton descende');
      const b = flux.actuel();
      if (!broches.has(b.valeur)) throw new ErreurSyntaxique(`« ${b.original ?? b.valeur} » n'est pas une broche des branchements : dormir jusqu'a ce que bouton descende`, t.ligne);
      flux.avancer();
      const f = flux.actuel();
      const front = estLeMot(f, 'descende') ? 'descend' : estLeMot(f, 'monte') ? 'monte' : undefined;
      if (!front) throw new ErreurSyntaxique('la carte se réveille quand une broche « monte » ou « descende » : dormir jusqu\'a ce que bouton descende', t.ligne);
      flux.avancer();
      return { type: 'ActionCarte', operation: 'dormir', valeurs: [], nom: b.valeur, front, ligne: t.ligne };
    }
    return { type: 'ActionCarte', operation: 'dormir', valeurs: [analyserOperande(flux)], ligne: t.ligne };
  }
  return undefined;
}

/** « pilote bme280 sur i2c a l'adresse 0x76 : », puis ses champs (« t1 : nombre ») et ses fonctions. */
function lirePilote(flux: FluxTokens): Pilote {
  const debut = flux.avancer();
  const nom = flux.actuel();
  if (!estNomDeBroche(nom)) throw new ErreurSyntaxique(`un pilote a un nom : ${EXEMPLES.pilote}`, debut.ligne);
  flux.avancer();
  mot(flux, 'sur', EXEMPLES.pilote);
  const g = flux.actuel();
  const genre: GenreBus | undefined = estLeMot(g, 'i2c') ? 'i2c' : estLeMot(g, 'spi') ? 'spi' : estLeMot(g, 'liaison') && estLeMot(flux.regarder(1), 'serie') ? 'serie' : undefined;
  if (!genre) throw new ErreurSyntaxique(`un pilote parle « sur i2c », « sur spi » ou « sur liaison serie » : ${EXEMPLES.pilote}`, debut.ligne);
  flux.avancer();
  if (genre === 'serie') flux.avancer();
  const p: Pilote = { nom: nom.valeur, genre, champs: [], fonctions: [], ligne: debut.ligne };
  if (estLeMot(flux.actuel(), 'adresse')) {
    if (genre !== 'i2c') throw new ErreurSyntaxique(`une adresse est celle d'un composant i2c : ${EXEMPLES.pilote}`, debut.ligne);
    flux.avancer();
    p.adresse = nombre(flux, 'l\'adresse', EXEMPLES.pilote);
  }
  deuxPoints(flux, EXEMPLES.pilote);
  piloteEnCours = genre;
  try {
    chaqueLigne(flux, () => {
      if (estLeMot(flux.actuel(), 'fonction')) {
        p.fonctions.push(analyserFonction(flux));
        return;
      }
      const champ = flux.actuel();
      if (!estNomDeBroche(champ) || !estPonctuation(flux.regarder(1), ':')) throw new ErreurSyntaxique(`un pilote a des champs (« lectures : nombre ») et des fonctions (« fonction temperature rend degres celsius : ») : ${EXEMPLES.pilote}`, champ.ligne);
      flux.avancer();
      flux.avancer();
      p.champs.push({ nom: champ.valeur, type: analyserTypeAnnote(flux, 'le type du champ : lectures : nombre'), ligne: champ.ligne });
    });
  } finally {
    piloteEnCours = undefined;
  }
  if (p.fonctions.length === 0) throw new ErreurSyntaxique(`un pilote a au moins une fonction : ${EXEMPLES.pilote}`, debut.ligne);
  return p;
}

function lireTache(flux: FluxTokens): TacheCarte {
  const debut = flux.avancer();
  const nom = flux.avancer().valeur;
  const tache: TacheCarte = { nom, corps: [], ligne: debut.ligne };
  // « tache boutons, priorite haute : » : une virgule peut suivre le nom.
  let premier = !estPonctuation(flux.actuel(), ',');
  while (!estPonctuation(flux.actuel(), ':')) {
    if (!premier) {
      if (!estPonctuation(flux.actuel(), ',')) throw new ErreurSyntaxique(`les réglages d'une tâche sont séparés par des virgules : ${EXEMPLES.tache}`, flux.actuel().ligne);
      flux.avancer();
    }
    premier = false;
    const t = flux.actuel();
    if (estLeMot(t, 'toutes')) {
      flux.avancer();
      tache.periode = analyserOperande(flux);
    } else if (estLeMot(t, 'priorite')) {
      flux.avancer();
      const p = (['haute', 'normale', 'basse'] as const).find((x) => estLeMot(flux.actuel(), x));
      if (!p) throw new ErreurSyntaxique(`la priorité est « haute », « normale » ou « basse » : ${EXEMPLES.tache}`, t.ligne);
      flux.avancer();
      tache.priorite = p;
    } else if (estLeMot(t, 'plus') && flux.liaisonAvant()?.valeur === 'au') {
      flux.avancer();
      tache.echeance = analyserOperande(flux);
    } else if (estLeMot(t, 'memoire')) {
      flux.avancer();
      tache.memoire = analyserOperande(flux);
    } else if (estLeMot(t, 'sur')) {
      flux.avancer();
      mot(flux, 'coeur', 'sur le coeur 1');
      tache.coeur = nombre(flux, 'le numéro du cœur', 'sur le coeur 1');
    } else if (finDeLigne(t)) {
      throw new ErreurSyntaxique(`il manque les deux-points à la fin de la ligne : ${EXEMPLES.tache}`, t.ligne);
    } else {
      throw new ErreurSyntaxique(`une tâche se règle par « toutes les … », « priorite … », « au plus … », « memoire … » ou « sur le coeur … » : ${EXEMPLES.tache}`, t.ligne);
    }
  }
  flux.avancer();
  // « si elle depasse : » : le traitement du dépassement de l'échéance, lu à part.
  tache.corps = analyserBloc(flux, (f) => {
    if (!(f.actuel().type === 'MOT_CLE' && f.actuel().valeur === 'si' && estLeMot(f.regarder(1), 'elle') && estLeMot(f.regarder(2), 'depasse'))) return false;
    const si = f.avancer();
    f.avancer();
    f.avancer();
    deuxPoints(f, 'si elle depasse :');
    if (tache.depasse) throw new ErreurSyntaxique(`une tâche n'a qu'un « si elle depasse » (le premier est ligne ${tache.depasse.ligne}).`, si.ligne);
    tache.depasse = { corps: analyserBloc(f), ligne: si.ligne };
    return true;
  });
  return tache;
}

/* ─── Dans les blocs ──────────────────────────────────────────────────── */

/** Un nom de bus écrit plus loin sur la ligne, après « sur », « de » (écarté) ou « avec » : le bus visé, s'il y en a un. */
function busSurLaLigne(flux: FluxTokens): BusCarte | undefined {
  const ligne = flux.actuel().ligne;
  for (let k = 1; flux.regarder(k).ligne === ligne && !finDeLigne(flux.regarder(k)); k++) {
    const x = flux.regarder(k);
    if (bus.has(x.valeur) && (estLeMot(flux.regarder(k - 1), 'sur') || estLeMot(flux.regarder(k - 1), 'avec') || estLeMot(flux.regarder(k - 1), 'octets') || estLeMot(flux.regarder(k - 1), 'ligne'))) return bus.get(x.valeur);
  }
  return undefined;
}

/** « 6 octets » : le nombre d'octets (lu comme une mesure en octets, ou une valeur suivie du mot « octets »). */
function nombreDOctets(flux: FluxTokens, ligne: number): Expression {
  const n = analyserOperande(flux);
  if (n.type === 'Mesure' && n.unite === 'octet') return { type: 'Nombre', valeur: n.valeur, ligne: n.ligne };
  if (!estLeMot(flux.actuel(), 'octets') && !estLeMot(flux.actuel(), 'octet')) throw new ErreurSyntaxique(`il manque « octets » après le nombre : ${EXEMPLES.lire}`, ligne);
  flux.avancer();
  return n;
}

function variableDans(flux: FluxTokens, exemple: string, ligne: number): string {
  if (!estLeMot(flux.actuel(), 'dans')) throw new ErreurSyntaxique(`il manque « dans » et la variable qui reçoit : ${exemple}`, ligne);
  flux.avancer();
  const v = flux.actuel();
  if (!estNomDeBroche(v)) throw new ErreurSyntaxique(`après « dans » vient le nom de la variable qui reçoit : ${exemple}`, ligne);
  flux.avancer();
  return v.valeur;
}

/**
 * Les actions de bus : « ecrire [..] sur capteurs a 0x76 », « lire 6 octets de capteurs a 0x76 au registre 0xF7 dans
 * brut », « lire une ligne de gps dans phrase », « echanger donnees avec ecran dans retour » ; dans un pilote, sans le bus
 * ni l'adresse. Sinon undefined.
 */
function lireActionBus(flux: FluxTokens): ActionBus | undefined {
  const t = flux.actuel();
  const ecrire = estLeMot(t, 'ecrire');
  const lire = estLeMot(t, 'lire') && (estLeMot(flux.regarder(1), 'ligne') || flux.regarder(1).type === 'NOMBRE' || estLeMot(flux.regarder(2), 'octets') || estLeMot(flux.regarder(2), 'octet'));
  const echanger = estLeMot(t, 'echanger');
  if (!ecrire && !lire && !echanger) return undefined;
  const cible = busSurLaLigne(flux);
  // Dans un pilote : « ecrire [..] » seul (sans « dans » ni « sur ») vise l'appareil.
  const implicite = !cible && piloteEnCours !== undefined;
  if (!cible && !implicite) {
    if (ecrire) return undefined; // « ecrire … dans le fichier … » : une autre phrase.
    if (echanger || lire) return undefined;
  }
  const genre = cible?.genre ?? piloteEnCours!;
  flux.avancer();
  const action: ActionBus = { type: 'ActionBus', operation: 'ecrire', genre, ...(cible ? { bus: cible.nom } : {}), ligne: t.ligne };
  const adresse = () => {
    if (genre === 'i2c' && cible && !finDeLigne(flux.actuel()) && !estLeMot(flux.actuel(), 'registre') && !estLeMot(flux.actuel(), 'dans')) action.adresse = analyserOperande(flux);
  };
  if (ecrire) {
    action.valeur = analyserExpression(flux);
    if (cible) {
      mot(flux, 'sur', EXEMPLES.ecrire);
      flux.avancer();
      adresse();
      if (genre === 'i2c' && !action.adresse) throw new ErreurSyntaxique(`sur un bus i2c, on écrit à une adresse : ${EXEMPLES.ecrire}`, t.ligne);
    }
    return action;
  }
  if (echanger) {
    action.operation = 'echanger';
    action.valeur = analyserExpression(flux);
    if (cible) {
      mot(flux, 'avec', EXEMPLES.echanger);
      flux.avancer();
    }
    action.variable = variableDans(flux, EXEMPLES.echanger, t.ligne);
    return action;
  }
  if (estLeMot(flux.actuel(), 'ligne')) {
    flux.avancer();
    action.operation = 'lireLigne';
    if (cible) flux.avancer();
    action.variable = variableDans(flux, EXEMPLES.ligne, t.ligne);
    return action;
  }
  action.operation = 'lire';
  action.nombre = nombreDOctets(flux, t.ligne);
  if (cible) {
    flux.avancer();
    adresse();
    if (genre === 'i2c' && !action.adresse) throw new ErreurSyntaxique(`sur un bus i2c, on lit à une adresse : ${EXEMPLES.lire}`, t.ligne);
  }
  if (estLeMot(flux.actuel(), 'registre')) {
    flux.avancer();
    action.registre = analyserOperande(flux);
  }
  action.variable = variableDans(flux, EXEMPLES.lire, t.ligne);
  return action;
}

/** « meteo.temperature() », « meteo.regler(3) » : une fonction du pilote d'un appareil ; sinon undefined. */
function lireAppelPilote(flux: FluxTokens): AppelPilote | undefined {
  const t = flux.actuel();
  if (!appareils.has(t.valeur) || !estPonctuation(flux.regarder(1), '.') || !estPonctuation(flux.regarder(3), '(')) return undefined;
  flux.avancer();
  flux.avancer();
  const fonction = flux.avancer().valeur;
  flux.avancer();
  const arguments_: Expression[] = [];
  if (!estPonctuation(flux.actuel(), ')')) {
    do arguments_.push(analyserExpression(flux));
    while (estPonctuation(flux.actuel(), ',') && flux.avancer());
  }
  if (!estPonctuation(flux.actuel(), ')')) throw new ErreurSyntaxique(`il manque la parenthèse fermante : ${t.valeur}.${fonction}()`, t.ligne);
  flux.avancer();
  return { type: 'AppelPilote', appareil: t.valeur, fonction, arguments: arguments_, ligne: t.ligne };
}

/** « allumer led », « eteindre led », « basculer led », « regler ventilateur a 60 % », une action de bus, « meteo.preparer() » ; sinon undefined. */
export function lireActionBroche(flux: FluxTokens): Instruction | undefined {
  const ros = lireActionRos(flux);
  if (ros) return ros;
  const busOuAppel = lireActionBus(flux) ?? lireAppelPilote(flux) ?? lireActionConnectee(flux);
  if (busOuAppel) return busOuAppel;
  const t = flux.actuel();
  const operation = (['allumer', 'eteindre', 'basculer', 'regler'] as const).find((o) => estLeMot(t, o));
  if (!operation) return undefined;
  const cible = flux.regarder(1);
  if (!broches.has(cible.valeur)) {
    // Hors d'un micrologiciel (aucune broche), ou « basculer theme » : ce n'est pas une broche.
    if (broches.size === 0 || operation === 'regler' || estLeMot(cible, 'theme') || !estNomDeBroche(cible) || cible.ligne !== t.ligne) return undefined;
    throw new ErreurSyntaxique(`« ${operation} ${cible.valeur} » : « ${cible.valeur} » n'est pas une broche nommée dans « branchements : » (${EXEMPLES.branchement}).`, t.ligne);
  }
  flux.avancer();
  flux.avancer();
  const branchement = broches.get(cible.valeur)!;
  if (operation !== 'regler') return { type: 'ActionBroche', operation, broche: cible.valeur, branchement, ligne: t.ligne };
  if (finDeLigne(flux.actuel())) throw new ErreurSyntaxique(`« regler » attend le rapport, en pourcents : ${EXEMPLES.regler}`, t.ligne);
  return { type: 'ActionBroche', operation, broche: cible.valeur, branchement, valeur: analyserExpression(flux), ligne: t.ligne };
}

/** « bouton est appuye », « tension de sonde », « liste de nombres de 60 au plus » ; sinon undefined. */
export function lireValeurEmbarque(flux: FluxTokens): Expression | undefined {
  const ros = lireValeurRos(flux);
  if (ros) return ros;
  const appel = lireAppelPilote(flux);
  if (appel) return appel;
  const t = flux.actuel();
  if (broches.has(t.valeur) && estLeMot(flux.regarder(1), 'est')) {
    const lecture = (['appuye', 'haut', 'bas'] as const).find((l) => estLeMot(flux.regarder(2), l));
    if (lecture) {
      flux.avancer();
      flux.avancer();
      flux.avancer();
      return { type: 'ValeurBroche', lecture, broche: t.valeur, branchement: broches.get(t.valeur)!, ligne: t.ligne };
    }
  }
  if (estLeMot(t, 'tension') && broches.has(flux.regarder(1).valeur) && flux.regarder(1).ligne === t.ligne) {
    flux.avancer();
    const broche = flux.avancer().valeur;
    return { type: 'ValeurBroche', lecture: 'tension', broche, branchement: broches.get(broche)!, ligne: t.ligne };
  }
  // « liste de nombres de 60 au plus » (« elements » permis : « liste de nombres de 60 elements au plus »).
  const sorte = flux.regarder(1);
  const de = estLeMot(sorte, 'nombres') ? 'nombre' : estLeMot(sorte, 'entiers') ? 'entier' : estLeMot(sorte, 'booleens') ? 'booleen' : undefined;
  if (estLeMot(t, 'liste') && de && flux.regarder(2).type === 'NOMBRE') {
    const apres = estLeMot(flux.regarder(3), 'elements') ? 4 : 3;
    if (!estLeMot(flux.regarder(apres), 'plus')) return undefined;
    flux.avancer();
    flux.avancer();
    const borne = nombre(flux, 'la borne', EXEMPLES.liste);
    if (apres === 4) flux.avancer();
    flux.avancer();
    if (!Number.isInteger(borne) || borne < 1) throw new ErreurSyntaxique(`la borne d'une liste est un nombre entier, au moins 1 : ${EXEMPLES.liste}`, t.ligne);
    return { type: 'ListeBornee', de, borne, ligne: t.ligne };
  }
  return undefined;
}

/** Pour l'analyse : la carte écrite, et ce qui sert d'exemple dans les messages. */
export const EXEMPLES_EMBARQUE = EXEMPLES;
export type { Expression };
