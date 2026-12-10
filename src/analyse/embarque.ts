/**
 * L'analyse d'un micrologiciel (niveaux 1 et 4) : la carte, les broches, les tâches, les interruptions, les minuteries,
 * le chien de garde, les variables de la carte et la mémoire. Les règles vérifiées par le compilateur :
 *
 * - une broche existe sur la carte, n'est branchée qu'une fois, et s'emploie selon son mode ;
 * - une interruption ou une minuterie ne fait que ce qui est court et sûr : des nombres, des booléens, les broches,
 *   « envoyer … dans » un canal ; ni texte, ni liste, ni fiche, ni attente, ni fonction qui en fait ;
 * - dans une tâche, « ajouter » ne va qu'à une liste bornée (liste de nombres de 60 au plus) ;
 * - une variable de la carte est un nombre, un booléen, un canal (de nombres ou de booléens) ou une liste bornée ;
 * - la mémoire réservée (zones et piles) tient dans la carte.
 */
import type { ActionCarte, ActionBroche, ActionBus, AppareilCarte, AppelPilote, Branchement, BusCarte, DefinitionFonction, Expression, GenreBus, Instruction, Micrologiciel, Pilote, Programme, TypeAnnote, ValeurBroche } from '../parser/ast.js';
import type { InfoFonction } from './analyse.js';
import type { TypeValeur } from './types.js';
import { carteNommee, CARTES, MEMOIRE, type Carte } from '../embarque/cartes.js';
import { analyserRos } from './ros.js';
import { IMAGE, refusVisionPourCarte } from './vision.js';
import { mesureEcrite, decrireDimension } from './unites.js';

export interface OutilsCarte {
  erreur(message: string, ligne: number): void;
  /**
   * Analyse un corps avec les variables de la carte déclarées (leurs types sont mis à jour : un canal apprend ce qu'on
   * y envoie). `fonctions` : les fonctions du fichier, par nom.
   */
  corps(corps: Instruction[], ligne: number, variables: Map<string, { type: TypeValeur; ligne: number }>): void;
}

/** Ce que l'analyse retient d'un micrologiciel : la mémoire de chaque partie, pour le rapport de compilation. */
export interface InfoCarte {
  carte: Carte;
  /** Chaque partie qui réserve de la mémoire : nom, zone et pile, en octets. */
  memoire: { nom: string; zone: number; pile: number }[];
  total: number;
}

const POURCENT = mesureEcrite('pourcent').dimension;
const TEMPS = mesureEcrite('seconde').dimension;
const FREQUENCE = mesureEcrite('hertz').dimension;
const OCTETS = mesureEcrite('octet').dimension;
const memes = (a: readonly number[], b: readonly number[]) => a.every((x, i) => x === b[i]);

/** La valeur d'une mesure écrite telle quelle, dans l'unité de base ; undefined si ce n'en est pas une, ou pas de cette sorte. */
function mesureConstante(e: Expression | undefined, dimension: readonly number[]): number | undefined {
  if (!e || e.type !== 'Mesure') return undefined;
  const m = mesureEcrite(e.unite);
  return memes(m.dimension, dimension) ? e.valeur * m.facteur : undefined;
}

/** Une durée écrite avec son unité, en microsecondes ; sinon une erreur qui montre l'exemple. */
function duree(e: Expression | undefined, quoi: string, exemple: string, ligne: number, outils: OutilsCarte): number | undefined {
  const s = mesureConstante(e, TEMPS);
  if (s === undefined) {
    outils.erreur(`${quoi} est une durée écrite avec son unité : ${exemple}`, ligne);
    return undefined;
  }
  return Math.round(s * 1_000_000);
}

const ecrire = (us: number) => (us >= 1_000_000 && us % 1_000_000 === 0 ? `${us / 1_000_000} s` : us >= 1000 ? `${String(us / 1000).replace('.', ',')} ms` : `${us} µs`);
const ko = (octets: number) => `${String(Math.round((octets / 1024) * 10) / 10).replace('.', ',')} ko`;

/* ─── Les broches dans les blocs ──────────────────────────────────────── */

/** Le type de « bouton est appuye » (un booléen) ou de « tension de sonde » (des volts), avec ses vérifications. */
export function typeValeurBroche(v: ValeurBroche, erreur: (m: string, l: number) => void): TypeValeur {
  const b = v.branchement;
  if (v.lecture === 'tension') {
    if (b && b.mode !== 'analogique') erreur(`« tension de ${v.broche} » lit une broche en analogique ; « ${v.broche} » est ${decrireMode(b)}.`, v.ligne);
    return { genre: 'nombre', unite: mesureEcrite('volt').dimension };
  }
  if (b && v.lecture === 'appuye' && b.mode !== 'entree') erreur(`« ${v.broche} est appuye » lit une entrée ; « ${v.broche} » est ${decrireMode(b)}.`, v.ligne);
  if (b && (b.mode === 'analogique' || b.mode === 'modulation')) erreur(`« ${v.broche} est ${v.lecture} » lit une broche tout-ou-rien ; « ${v.broche} » est ${decrireMode(b)}${b.mode === 'analogique' ? ` : lisez « tension de ${v.broche} »` : ''}.`, v.ligne);
  return { genre: 'booleen' };
}

function decrireMode(b: Branchement): string {
  return { sortie: 'une sortie', entree: 'une entrée', modulation: 'une broche en modulation', analogique: 'une entrée analogique' }[b.mode];
}

/** « allumer led », « regler ventilateur a 60 % » : le mode de la broche, la sorte et les bornes du rapport. */
export function verifierActionBroche(a: ActionBroche, typeValeur: TypeValeur | undefined, erreur: (m: string, l: number) => void): void {
  const b = a.branchement;
  if (!b) return;
  if (a.operation !== 'regler') {
    if (b.mode !== 'sortie') erreur(`« ${a.operation} ${a.broche} » : « ${a.broche} » est ${decrireMode(b)}${b.mode === 'modulation' ? ` ; on la règle : regler ${a.broche} a 60 %` : b.mode === 'entree' ? ` ; on lit son état : ${a.broche} est appuye` : ''}.`, a.ligne);
    return;
  }
  if (b.mode !== 'modulation') {
    erreur(`« regler ${a.broche} a … % » est pour une broche en modulation ; « ${a.broche} » est ${decrireMode(b)}${b.mode === 'sortie' ? ' : allumer, eteindre ou basculer' : ''}.`, a.ligne);
    return;
  }
  if (typeValeur && typeValeur.genre === 'nombre' && !(typeValeur.unite && memes(typeValeur.unite, POURCENT))) {
    erreur(`« regler ${a.broche} » attend un rapport en pourcents (regler ${a.broche} a 60 %) ; la valeur est ${decrireDimension(typeValeur.unite)}.`, a.ligne);
    return;
  }
  const ecrit = mesureConstante(a.valeur, POURCENT);
  const bornes = b.bornes ?? { min: 0, max: 100 };
  if (ecrit !== undefined && (ecrit < bornes.min || ecrit > bornes.max)) {
    erreur(`« ${a.broche} » se règle entre ${bornes.min} et ${bornes.max} % (ligne ${b.ligne}) ; ${String(ecrit).replace('.', ',')} % n'y est pas.`, a.ligne);
  }
}

/* ─── Les pilotes et les appareils (niveau 2) ─────────────────────────── */

/** Un pilote analysé : ses fonctions (comme celles du fichier) et le type de ses champs. */
export interface PiloteConnu {
  pilote: Pilote;
  fonctions: Map<string, InfoFonction>;
  champs: Map<string, TypeValeur>;
}

export interface OutilsPilotes {
  erreur(message: string, ligne: number): void;
  resoudre(annote: TypeAnnote): TypeValeur;
  /** Analyse une fonction d'un pilote : ses champs sont visibles, ses actions de bus visent l'appareil. */
  fonction(info: InfoFonction, champs: Map<string, TypeValeur>): void;
}

let pilotesConnus = new Map<string, PiloteConnu>();
/** Les appareils des branchements, avec leur pilote : pour typer « meteo.temperature() ». */
let appareilsConnus = new Map<string, { appareil: AppareilCarte; pilote?: PiloteConnu }>();

/** Les pilotes du projet (fichier et paquets), analysés avant les fonctions et le micrologiciel. */
export function analyserPilotes(programme: Programme, outils: OutilsPilotes): Map<string, PiloteConnu> {
  pilotesConnus = new Map();
  appareilsConnus = new Map();
  for (const p of programme.pilotes ?? []) {
    const deja = pilotesConnus.get(p.nom);
    if (deja) {
      outils.erreur(`le pilote « ${p.nom} » existe déjà (ligne ${deja.pilote.ligne}).`, p.ligne);
      continue;
    }
    const champs = new Map<string, TypeValeur>();
    for (const c of p.champs) {
      const t = outils.resoudre(c.type);
      if (t.genre !== 'nombre' && t.genre !== 'booleen') outils.erreur(`un champ de pilote garde un nombre ou un booléen (lectures : nombre) : « ${c.nom} » n'en est pas un.`, c.ligne);
      if (champs.has(c.nom)) outils.erreur(`le champ « ${c.nom} » existe déjà dans le pilote « ${p.nom} ».`, c.ligne);
      champs.set(c.nom, t);
    }
    const fonctions = new Map<string, InfoFonction>();
    for (const f of p.fonctions) {
      if (fonctions.has(f.nom)) outils.erreur(`la fonction « ${f.nom} » existe déjà dans le pilote « ${p.nom} ».`, f.ligne);
      const info: InfoFonction = { definition: f, retour: { genre: 'inconnu' } as unknown as TypeValeur, appels: [] };
      if (f.parametres.some((q) => q.type)) info.types = f.parametres.map((q) => (q.type ? outils.resoudre(q.type) : undefined));
      if (f.retour) info.retourDeclare = outils.resoudre(f.retour);
      fonctions.set(f.nom, info);
    }
    pilotesConnus.set(p.nom, { pilote: p, fonctions, champs });
  }
  for (const a of programme.micrologiciel?.appareils ?? []) appareilsConnus.set(a.nom, { appareil: a, ...(pilotesConnus.get(a.pilote) ? { pilote: pilotesConnus.get(a.pilote)! } : {}) });
  for (const connu of pilotesConnus.values()) for (const info of connu.fonctions.values()) outils.fonction(info, connu.champs);
  return pilotesConnus;
}

/** « meteo.temperature() » : la fonction existe, reçoit ce qu'il faut ; son type est ce qu'elle rend. */
export function typeAppelPilote(appel: AppelPilote, types: TypeValeur[], erreur: (m: string, l: number) => void): TypeValeur {
  const inconnu = { genre: 'inconnu' } as unknown as TypeValeur;
  const a = appareilsConnus.get(appel.appareil);
  if (!a?.pilote) return inconnu;
  const info = a.pilote.fonctions.get(appel.fonction);
  if (!info) {
    erreur(`le pilote « ${a.pilote.pilote.nom} » n'a pas de fonction « ${appel.fonction} » ; ses fonctions : ${[...a.pilote.fonctions.keys()].join(', ')}.`, appel.ligne);
    return inconnu;
  }
  const attendus = info.definition.parametres.length;
  if (types.length !== attendus) erreur(`« ${appel.appareil}.${appel.fonction} » reçoit ${attendus} valeur${attendus > 1 ? 's' : ''} ; ${types.length} ${types.length > 1 ? 'sont données' : 'est donnée'}.`, appel.ligne);
  info.appels.push(types);
  return info.retourDeclare ?? info.retour;
}

/** Une action de bus : les sortes des valeurs, ce que le bus sait faire, et la variable qui reçoit. */
export function verifierActionBus(a: ActionBus, outils: { typeDe(e: Expression): TypeValeur; recevoir(nom: string, type: TypeValeur): void; erreur(m: string, l: number): void }): void {
  const sur = a.bus ? `le bus « ${a.bus} »` : `ce pilote ${a.genre === 'serie' ? 'série' : a.genre}`;
  const nombre = (e: Expression | undefined, quoi: string) => {
    if (!e) return;
    const t = outils.typeDe(e);
    if (t.genre !== 'nombre' && (t.genre as string) !== 'inconnu') outils.erreur(`${quoi} est un nombre (0x76) ; c'est ici ${t.genre === 'texte' ? 'un texte' : t.genre === 'liste' ? 'une liste' : `un ${t.genre}`}.`, a.ligne);
  };
  nombre(a.adresse, 'l\'adresse');
  nombre(a.registre, 'le registre');
  nombre(a.nombre, 'le nombre d\'octets');
  const octets: TypeValeur = { genre: 'liste', de: { genre: 'nombre', entier: true } };
  if (a.operation === 'ecrire') {
    const t = outils.typeDe(a.valeur!);
    const permis = a.genre === 'serie' ? ['liste', 'texte'] : ['liste'];
    if (!permis.includes(t.genre) && (t.genre as string) !== 'inconnu') outils.erreur(`« ecrire » sur ${sur} envoie ${a.genre === 'serie' ? 'un texte ou une liste d\'octets' : 'une liste d\'octets ([0xF4, 0x27])'}.`, a.ligne);
    return;
  }
  if (a.operation === 'lireLigne') {
    if (a.genre !== 'serie') outils.erreur(`« lire une ligne » se fait sur une liaison série ; ${sur} n'en est pas une.`, a.ligne);
    outils.recevoir(a.variable!, { genre: 'texte' });
    return;
  }
  if (a.operation === 'echanger') {
    if (a.genre !== 'spi') outils.erreur(`« echanger » se fait sur un bus spi ; ${sur} n'en est pas un.`, a.ligne);
    const t = outils.typeDe(a.valeur!);
    if (t.genre !== 'liste' && (t.genre as string) !== 'inconnu') outils.erreur('« echanger » envoie une liste d\'octets, et reçoit autant d\'octets.', a.ligne);
    outils.recevoir(a.variable!, octets);
    return;
  }
  if (a.genre === 'spi') outils.erreur(`sur un bus spi, on lit en échangeant : ${'echanger donnees avec ecran dans retour'}.`, a.ligne);
  if (a.registre && a.genre !== 'i2c') outils.erreur(`un registre est celui d'un composant i2c ; ${sur} n'est pas un bus i2c.`, a.ligne);
  outils.recevoir(a.variable!, octets);
}

/** Les actions du niveau 3 : la sorte de chaque valeur. */
export function verifierActionCarte(a: ActionCarte, outils: { typeDe(e: Expression): TypeValeur; erreur(m: string, l: number): void }): void {
  const types = a.valeurs.map((v) => outils.typeDe(v));
  const texte = (i: number, quoi: string) => {
    const t = types[i];
    if (t && t.genre !== 'texte' && (t.genre as string) !== 'inconnu') outils.erreur(`${quoi} est un texte.`, a.ligne);
  };
  if (a.operation === 'wifi') {
    texte(0, 'le nom du réseau Wi-Fi');
    texte(1, 'la clé du réseau Wi-Fi');
  } else if (a.operation === 'publier') {
    texte(1, 'le sujet d\'un message');
    const t = types[0];
    if (t && !['texte', 'nombre', 'booleen'].includes(t.genre) && (t.genre as string) !== 'inconnu') outils.erreur('« publier » envoie un texte, un nombre ou un booléen ; pour une fiche, « en json de … ».', a.ligne);
  } else if (a.operation === 'mettreAJour') {
    texte(0, 'l\'adresse du micrologiciel');
    texte(1, 'la clé publique qui vérifie sa signature');
  } else if (a.operation === 'dormir' && !a.nom) {
    const t = types[0];
    if (t && !(t.genre === 'nombre' && t.unite && memes(t.unite, TEMPS))) outils.erreur(`« dormir » attend une durée écrite avec son unité : ${'dormir 10 minutes'}.`, a.ligne);
  }
}

/* ─── Le micrologiciel ────────────────────────────────────────────────── */

/** Les variables de la carte : celles écrites en haut du fichier. */
function variablesDeLaCarte(programme: Programme, outils: OutilsCarte): Map<string, { type: TypeValeur; ligne: number }> {
  const variables = new Map<string, { type: TypeValeur; ligne: number }>();
  for (const v of programme.partages) {
    const e = v.valeur;
    let type: TypeValeur | undefined;
    if (e.type === 'Nombre') type = { genre: 'nombre', ...(Number.isInteger(e.valeur) ? {} : {}) };
    else if (e.type === 'Mesure') type = { genre: 'nombre', unite: mesureEcrite(e.unite).dimension };
    else if (e.type === 'Booleen') type = { genre: 'booleen' };
    // « variable reseau = "" avec memorisee en secret » : un texte gardé dans la mémoire de la carte (NVS).
    else if (e.type === 'Chaine' && (v.options?.memorisee || v.champRos) && e.parties.every((p) => p.type === 'texte')) type = { genre: 'texte' };
    else if (e.type === 'CanalVide') type = { genre: 'canal', de: { genre: 'inconnu' } as unknown as TypeValeur };
    else if (e.type === 'ListeBornee') type = { genre: 'liste', de: e.de === 'booleen' ? { genre: 'booleen' } : e.de === 'texte' ? { genre: 'texte' } : { genre: 'nombre', ...(e.de === 'entier' ? { entier: true as const } : {}), ...(e.unite ? { unite: mesureEcrite(e.unite).dimension } : {}) } };
    else if (e.type === 'Calcul' && e.operateur === '-' && e.gauche.type === 'Nombre' && e.gauche.valeur === 0 && (e.droite.type === 'Nombre' || e.droite.type === 'Mesure')) type = e.droite.type === 'Mesure' ? { genre: 'nombre', unite: mesureEcrite(e.droite.unite).dimension } : { genre: 'nombre' };
    if (!type) {
      outils.erreur(`dans un micrologiciel, une variable de la carte est un nombre, un booléen, un canal ou une liste bornée (variable mesures = liste de nombres de 60 au plus) : « ${v.nom} » n'en est pas un. Un texte ou une fiche vit dans une tâche, ou passe par un canal.`, v.ligne);
      continue;
    }
    variables.set(v.nom, { type, ligne: v.ligne });
  }
  return variables;
}

/** Les lignes où commencent les morceaux d'un micrologiciel (pour dire où manque le bloc). */
function premiereLigne(m: Micrologiciel): number {
  return Math.min(...[...m.branchements, ...m.taches, ...m.evenements].map((x) => x.ligne), m.chienDeGarde?.ligne ?? Infinity);
}

export function analyserMicrologiciel(programme: Programme, outils: OutilsCarte): InfoCarte | undefined {
  const m = programme.micrologiciel!;
  if (!m.carte && m.ligne === 0) {
    outils.erreur('les branchements, les tâches, les interruptions et le chien de garde vont avec un bloc « micrologiciel pour "esp32-s3" : » (ce que fait la carte au démarrage).', premiereLigne(m));
    return undefined;
  }
  if (programme.programme) outils.erreur(`un fichier est un programme ou un micrologiciel, pas les deux (le bloc « programme » est ligne ${programme.programme.ligne}).`, m.ligne);
  if (programme.pages.length) outils.erreur(`un micrologiciel n'a pas de page : la carte n'a pas d'écran à pages (la page « ${programme.pages[0]!.nom} » est ligne ${programme.pages[0]!.ligne}).`, m.ligne);
  if (programme.serveurs.length) outils.erreur('un micrologiciel n\'a pas de bloc « serveur » : il tourne sur la carte.', m.ligne);
  const carte = carteNommee(m.carte);
  if (!carte) {
    outils.erreur(`la carte « ${m.carte} » n'est pas encore connue ; cartes connues : ${[...CARTES.keys()].map((c) => `"${c}"`).join(', ')}.`, m.ligne);
    return undefined;
  }

  // Les broches.
  const prises = new Map<number, Branchement>();
  for (const b of m.branchements) {
    const deja = prises.get(b.numero);
    if (deja) outils.erreur(`la broche ${b.numero} est déjà prise par « ${deja.nom} » (ligne ${deja.ligne}).`, b.ligne);
    prises.set(b.numero, b);
    const reservee = carte.reservees.get(b.numero);
    if (reservee) outils.erreur(`la broche ${b.numero} de l'${carte.titre} ne se branche pas : ${reservee}.`, b.ligne);
    else if (!carte.broches.has(b.numero)) outils.erreur(`la broche ${b.numero} n'existe pas sur l'${carte.titre}.`, b.ligne);
    else if ((b.mode === 'sortie' || b.mode === 'modulation') && carte.entreeSeulement.has(b.numero)) outils.erreur(`la broche ${b.numero} de l'${carte.titre} est en entrée seulement : elle ne peut pas être ${b.mode === 'sortie' ? 'une sortie' : 'en modulation'}.`, b.ligne);
    if (b.mode === 'analogique' && carte.broches.has(b.numero) && !carte.analogiques.has(b.numero)) {
      outils.erreur(`la broche ${b.numero} de l'${carte.titre} n'est pas analogique ; broches analogiques (ADC1, le Wi-Fi garde l'ADC2) : ${[...carte.analogiques.keys()].sort((x, y) => x - y).join(', ')}.`, b.ligne);
    }
    if (b.mode === 'modulation' && b.frequence) {
      const f = b.frequence.type === 'Mesure' ? mesureConstante(b.frequence, FREQUENCE) : undefined;
      if (f === undefined) outils.erreur(`la fréquence d'une modulation s'écrit en hertz : ventilateur sur la broche 5 en modulation a 25 kilohertz.`, b.ligne);
      else if (f < 1 || f > carte.frequenceMax) outils.erreur(`la fréquence d'une modulation va de 1 hertz à ${carte.frequenceMax / 1_000_000} megahertz sur l'${carte.titre}.`, b.ligne);
    }
  }

  // Les bus (niveau 2) : leurs broches, leur fréquence, leur nombre sur la carte.
  const NOMS_GENRES: Record<GenreBus, string> = { i2c: 'i2c', spi: 'spi', serie: 'série' };
  const comptes: Record<GenreBus, number> = { i2c: 0, spi: 0, serie: 0 };
  for (const b of m.bus) {
    comptes[b.genre]++;
    for (const r of b.broches) {
      const deja = prises.get(r.numero);
      if (deja) outils.erreur(`la broche ${r.numero} est déjà prise par « ${deja.nom} » (ligne ${deja.ligne}).`, b.ligne);
      prises.set(r.numero, { nom: `${b.nom} (${r.role})`, ligne: b.ligne } as Branchement);
      const reservee = carte.reservees.get(r.numero);
      if (reservee) outils.erreur(`la broche ${r.numero} de l'${carte.titre} ne se branche pas : ${reservee}.`, b.ligne);
      else if (!carte.broches.has(r.numero)) outils.erreur(`la broche ${r.numero} n'existe pas sur l'${carte.titre}.`, b.ligne);
      else if (r.role !== 'retour' && r.role !== 'reception' && carte.entreeSeulement.has(r.numero)) outils.erreur(`la broche ${r.numero} de l'${carte.titre} est en entrée seulement : elle ne peut pas être « ${r.role} » du bus « ${b.nom} ».`, b.ligne);
    }
    const f = mesureConstante(b.frequence, FREQUENCE);
    const [min, max, unite] = b.genre === 'i2c' ? [1000, 1_000_000, 'de 1 kilohertz à 1 megahertz'] : b.genre === 'spi' ? [1000, 80_000_000, 'de 1 kilohertz à 80 megahertz'] : [300, 5_000_000, 'de 300 à 5000000 bauds'];
    if (f === undefined) outils.erreur(`la ${b.genre === 'serie' ? 'vitesse' : 'fréquence'} du bus « ${b.nom} » s'écrit en ${b.genre === 'serie' ? 'bauds (a 9600 bauds)' : 'hertz (a 400 kilohertz)'}.`, b.ligne);
    else if (f < min || f > max) outils.erreur(`la ${b.genre === 'serie' ? 'vitesse' : 'fréquence'} d'un bus ${NOMS_GENRES[b.genre]} va ${unite}.`, b.ligne);
  }
  for (const g of ['i2c', 'spi', 'serie'] as const) {
    if (comptes[g] > carte.nombreBus[g]) outils.erreur(`l'${carte.titre} a ${carte.nombreBus[g]} ${g === 'serie' ? 'liaisons série' : `bus ${g}`} pour le micrologiciel ; ce fichier en déclare ${comptes[g]}.`, m.bus.filter((b) => b.genre === g)[carte.nombreBus[g]]!.ligne);
  }

  // Les appareils : leur pilote, son genre de bus, leur adresse.
  const adresses = new Map<string, AppareilCarte>();
  for (const a of m.appareils) {
    const b = m.bus.find((x) => x.nom === a.bus)!;
    const connu = pilotesConnus.get(a.pilote);
    if (!connu) {
      outils.erreur(`le pilote « ${a.pilote} » n'existe pas : écrivez-le dans le fichier (pilote ${a.pilote} sur ${b.genre === 'serie' ? 'liaison serie' : b.genre} :), ou utilisez le paquet qui le contient (utiliser paquet "${a.pilote}").`, a.ligne);
      continue;
    }
    if (connu.pilote.genre !== b.genre) {
      outils.erreur(`« ${a.pilote} » est un pilote ${NOMS_GENRES[connu.pilote.genre]} : « ${a.bus} » est ${b.genre === 'serie' ? 'une liaison série' : `un bus ${b.genre}`}.`, a.ligne);
      continue;
    }
    if (b.genre === 'i2c') {
      const adresse = a.adresse ?? connu.pilote.adresse;
      if (adresse === undefined) outils.erreur(`« ${a.nom} » a besoin de son adresse sur le bus : ${a.nom} sur le bus ${a.bus} en ${a.pilote} a l'adresse 0x76.`, a.ligne);
      else if (adresse < 0x08 || adresse > 0x77) outils.erreur(`une adresse i2c va de 0x08 à 0x77 ; celle de « ${a.nom} » est 0x${adresse.toString(16).toUpperCase()}.`, a.ligne);
      else {
        const cle = `${a.bus}:${adresse}`;
        const autre = adresses.get(cle);
        if (autre) outils.erreur(`« ${a.nom} » et « ${autre.nom} » (ligne ${autre.ligne}) ont la même adresse sur le bus « ${a.bus} » : changez l'adresse de l'un (a l'adresse 0x77).`, a.ligne);
        adresses.set(cle, a);
      }
    } else {
      if (a.adresse !== undefined) outils.erreur(`une adresse est celle d'un composant i2c ; « ${a.bus} » est ${b.genre === 'serie' ? 'une liaison série' : 'un bus spi'}.`, a.ligne);
      const autre = m.appareils.find((x) => x !== a && x.bus === a.bus);
      if (autre && m.appareils.indexOf(autre) < m.appareils.indexOf(a)) outils.erreur(`${b.genre === 'serie' ? 'une liaison série' : 'un bus spi (une seule broche « choix »)'} porte un seul appareil : « ${autre.nom} » (ligne ${autre.ligne}) y est déjà.`, a.ligne);
    }
  }

  // Le chien de garde.
  if (m.chienDeGarde) {
    const chien = duree(m.chienDeGarde.duree, 'le chien de garde', 'chien de garde 2 secondes', m.chienDeGarde.ligne, outils);
    if (chien !== undefined && chien < 100_000) outils.erreur('le chien de garde attend au moins 100 millisecondes.', m.chienDeGarde.ligne);
  }

  // Les tâches.
  const noms = new Map<string, number>();
  const fonctions = new Map(programme.fonctions.map((f) => [f.nom, f]));
  const memoire: InfoCarte['memoire'] = [{ nom: 'le démarrage (micrologiciel)', zone: MEMOIRE.zoneDemarrage, pile: MEMOIRE.pileDemarrage }];
  for (const t of m.taches) {
    if (noms.has(t.nom)) outils.erreur(`la tâche « ${t.nom} » existe déjà (ligne ${noms.get(t.nom)}).`, t.ligne);
    if (fonctions.has(t.nom)) outils.erreur(`« ${t.nom} » est déjà le nom d'une fonction : une tâche a son propre nom.`, t.ligne);
    noms.set(t.nom, t.ligne);
    const periode = t.periode ? duree(t.periode, 'la période d\'une tâche', 'tache mesure toutes les 1 seconde :', t.ligne, outils) : undefined;
    if (periode !== undefined && periode < 1000) outils.erreur(`une tâche se réveille au plus souvent toutes les 1 milliseconde ; « ${t.nom} » demande ${ecrire(periode)}.`, t.ligne);
    if (t.echeance) {
      const echeance = duree(t.echeance, 'l\'échéance (au plus …)', 'tache regulation toutes les 10 millisecondes, au plus 2 millisecondes :', t.ligne, outils);
      if (echeance !== undefined && periode !== undefined && echeance > periode) outils.erreur(`l'échéance de « ${t.nom} » (${ecrire(echeance)}) dépasse sa période (${ecrire(periode)}) : un tour doit finir avant le suivant.`, t.ligne);
      if (echeance !== undefined && echeance <= 0) outils.erreur('l\'échéance d\'une tâche est une durée plus grande que 0.', t.ligne);
    }
    if (t.depasse && !t.echeance) outils.erreur(`« si elle depasse » va avec une échéance : tache ${t.nom} toutes les 10 millisecondes, au plus 2 millisecondes :`, t.depasse.ligne);
    if (t.coeur !== undefined && (!Number.isInteger(t.coeur) || t.coeur < 0 || t.coeur >= carte.coeurs)) outils.erreur(`l'${carte.titre} a ${carte.coeurs === 1 ? 'un seul cœur (le cœur 0)' : `${carte.coeurs} cœurs : 0 et 1`}.`, t.ligne);
    let zone = MEMOIRE.zoneTache;
    if (t.memoire) {
      const octets = mesureConstante(t.memoire, OCTETS);
      if (octets === undefined) outils.erreur('la mémoire d\'une tâche s\'écrit en kilooctets : memoire 16 kilooctets.', t.ligne);
      else if (octets < MEMOIRE.zoneMin || octets > MEMOIRE.zoneMax) outils.erreur(`la mémoire d'une tâche va de ${ko(MEMOIRE.zoneMin)} à ${ko(MEMOIRE.zoneMax)}.`, t.ligne);
      else zone = Math.round(octets);
    }
    memoire.push({ nom: `la tâche « ${t.nom} »`, zone, pile: MEMOIRE.pileTache });
  }
  if (m.evenements.length) memoire.push({ nom: 'les interruptions et les minuteries', zone: MEMOIRE.zoneEvenements, pile: MEMOIRE.pileEvenements });

  // Les interruptions et les minuteries.
  for (const e of m.evenements) {
    if (e.genre === 'interruption') {
      const b = m.branchements.find((x) => x.nom === e.broche)!;
      if (b.mode !== 'entree') outils.erreur(`« quand ${e.broche} ${e.front} » attend une entrée ; « ${e.broche} » est ${decrireMode(b)}.`, e.ligne);
    } else if (e.genre === 'minuterie') {
      const p = duree(e.periode, 'la période d\'une minuterie', 'toutes les 500 millisecondes :', e.ligne, outils);
      if (p !== undefined && p < 1000) outils.erreur(`une minuterie revient au plus souvent toutes les 1 milliseconde ; celle-ci demande ${ecrire(p)}.`, e.ligne);
    }
  }

  // Les variables de la carte, puis chaque corps (les envois d'abord : un canal apprend ce qu'on y envoie).
  const variables = variablesDeLaCarte(programme, outils);
  for (const v of programme.partages) {
    if (v.options?.partagee || v.options?.horsLigne || v.options?.locale) outils.erreur(`« ${v.nom} » : une variable de la carte n'est pas partagée entre des pages ; elle vit dans la mémoire de la carte (« avec memorisee » la garde dans sa mémoire flash).`, v.ligne);
    if (v.options?.gardee && !['Nombre', 'Mesure', 'Booleen'].includes(v.valeur.type)) outils.erreur(`« ${v.nom} » : une variable gardée pendant le sommeil est un nombre ou un booléen (elle vit dans la petite mémoire qui reste allumée).`, v.ligne);
  }
  // La messagerie : son adresse, et un abonnement par sujet écrit.
  if (m.messagerie) {
    const a = m.messagerie.adresse;
    const permise = (a.type === 'Chaine' && a.parties.every((p) => p.type === 'texte')) || (a.type === 'Reference' && variables.get(a.nom)?.type.genre === 'texte');
    if (!permise) outils.erreur('l\'adresse de la messagerie est un texte écrit ("mqtts://…"), ou une variable de la carte « avec memorisee en secret ».', m.messagerie.ligne);
    else if (a.type === 'Chaine' && !/^mqtts?:\/\/./.test((a.parties[0] as { valeur: string } | undefined)?.valeur ?? '')) outils.erreur('l\'adresse de la messagerie commence par mqtt:// ou mqtts:// (chiffrée).', m.messagerie.ligne);
    for (const ab of m.messagerie.abonnements) {
      if (ab.sujet.type !== 'Chaine' || !ab.sujet.parties.every((p) => p.type === 'texte')) outils.erreur('le sujet d\'un abonnement est un texte écrit : quand un message arrive sur "station/commandes" :', ab.ligne);
    }
  }
  // Le Bluetooth : chaque caractéristique est une variable de la carte, son identifiant est un UUID.
  if (m.bluetooth) {
    for (const sv of m.bluetooth.services) {
      if (!/^[0-9A-Fa-f]{4}$|^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$/.test(sv.uuid)) outils.erreur(`l'identifiant d'un service Bluetooth a 4 chiffres hexadécimaux ("181A") ou la forme d'un UUID ; « ${sv.uuid} » ne l'a pas.`, sv.ligne);
      for (const c of sv.caracteristiques) {
        if (!/^[0-9A-Fa-f]{4}$|^[0-9A-Fa-f]{8}(-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}$/.test(c.uuid)) outils.erreur(`l'identifiant d'une caractéristique a 4 chiffres hexadécimaux ("2A6E") ou la forme d'un UUID ; « ${c.uuid} » ne l'a pas.`, c.ligne);
        const v = variables.get(c.variable);
        if (!v) outils.erreur(`la caractéristique « ${c.variable} » montre une variable de la carte : déclarez-la en haut du fichier (variable ${c.variable} = 0).`, c.ligne);
        else if (!['nombre', 'booleen', 'texte'].includes(v.type.genre)) outils.erreur(`la caractéristique « ${c.variable} » montre un nombre, un booléen ou un texte mémorisé.`, c.ligne);
        // Le Bluetooth de la carte ne demande pas d'appairage : un secret s'y écrit (régler le Wi-Fi), il ne s'y lit pas.
        else if ((c.lecture || c.notification) && programme.partages.some((x) => x.nom === c.variable && x.options?.secret)) {
          outils.erreur(`« ${c.variable} » est « en secret » : le Bluetooth ne le montre pas (un téléphone à portée le lirait sans appairage). Écrivez « caracteristique ${c.variable} "${c.uuid}" en ecriture ».`, c.ligne);
        }
      }
    }
  }
  if (m.ros) {
    for (const n of m.ros.noeuds) {
      for (const msg of n.messages) {
        if (msg.message === 'Image') variables.set(msg.nom, { type: IMAGE, ligne: msg.ligne });
      }
    }
  }
  const sortes = new Map([...variables].map(([nom, v]) => [nom, v.type.genre === 'canal' ? 'canal' : v.type.genre === 'liste' ? 'liste' : 'simple'] as const));
  analyserRos(m, outils.erreur);
  let visionRefusee = false;
  if (carte.nom !== 'ros2') {
    for (const d of refusVisionPourCarte(m, carte.titre)) {
      outils.erreur(d.message, d.ligne);
      visionRefusee = true;
    }
  }
  for (const e of m.evenements) {
    if (e.genre === 'interruption' || e.genre === 'minuterie') {
      const ou = e.genre === 'interruption' ? `une interruption (quand ${e.broche} ${e.front})` : 'une minuterie (toutes les …)';
      verifierCourt(e.corps, ou, fonctions, sortes, outils.erreur, new Set());
    }
    outils.corps(e.corps, e.ligne, variables);
  }
  // Un abonnement de la messagerie : « message » est le texte reçu.
  for (const ab of m.messagerie?.abonnements ?? []) {
    const avant = variables.get('message');
    variables.set('message', { type: { genre: 'texte' }, ligne: ab.ligne });
    outils.corps(ab.corps, ab.ligne, variables);
    if (avant) variables.set('message', avant);
    else variables.delete('message');
  }
  for (const t of m.taches) {
    verifierBornees(t.corps, `la tâche « ${t.nom} »`, fonctions, sortes, outils.erreur, new Set(), new Set());
    verifierSansLancement(t.corps, outils.erreur);
    outils.corps(t.corps, t.ligne, variables);
    if (t.depasse) {
      verifierBornees(t.depasse.corps, `la tâche « ${t.nom} »`, fonctions, sortes, outils.erreur, new Set(), new Set());
      outils.corps(t.depasse.corps, t.depasse.ligne, variables);
    }
  }
  verifierSansLancement(m.corps, outils.erreur);
  outils.corps(m.corps, m.ligne, variables);

  // Les actions du niveau 3 : la messagerie, le Bluetooth et la broche du réveil existent.
  const caracteristiques = new Map((m.bluetooth?.services ?? []).flatMap((sv) => sv.caracteristiques.map((c) => [c.variable, c] as const)));
  const corpsDuMicrologiciel = [m.corps, ...m.taches.flatMap((t) => [t.corps, t.depasse?.corps ?? []]), ...m.evenements.map((e) => e.corps), ...(m.messagerie?.abonnements.map((a) => a.corps) ?? [])];
  for (const corps of corpsDuMicrologiciel) {
    parcourirAppels(corps, fonctions, new Set(), (n) => {
      if (n.type !== 'ActionCarte') return;
      const ligne = (n.ligne as number) ?? m.ligne;
      if (n.operation === 'publier' && !m.messagerie) outils.erreur('« publier » envoie à la messagerie : déclarez-la en haut du fichier (messagerie "mqtts://…" :).', ligne);
      if (n.operation === 'notifier') {
        const c = caracteristiques.get(n.nom as string);
        if (!c) outils.erreur(`« notifier ${n.nom} » prévient le téléphone qui écoute une caractéristique Bluetooth : « ${n.nom} » n'en est pas une.`, ligne);
        else if (!c.notification) outils.erreur(`la caractéristique « ${n.nom} » (ligne ${c.ligne}) n'est pas « en notification ».`, ligne);
      }
      if (n.operation === 'dormir' && n.nom) {
        const b = m.branchements.find((x) => x.nom === n.nom)!;
        if (b.mode !== 'entree') outils.erreur(`la carte se réveille par une entrée ; « ${b.nom} » est ${decrireMode(b)}.`, ligne);
        else if (!carte.reveil.has(b.numero)) outils.erreur(`la broche ${b.numero} ne réveille pas l'${carte.titre} (broches qui le peuvent : ${[...carte.reveil].sort((x, y) => x - y).join(', ')}).`, ligne);
      }
    });
  }

  // Un appareil, ou une liaison série, appartient à une seule tâche (le démarrage peut le préparer).
  const usages = new Map<string, Set<string>>();
  const noter = (cle: string, qui: string) => usages.set(cle, (usages.get(cle) ?? new Set()).add(qui));
  for (const t of m.taches) {
    for (const corps of [t.corps, t.depasse?.corps ?? []]) {
      parcourirAppels(corps, fonctions, new Set(), (n) => {
        if (n.type === 'AppelPilote') noter(n.appareil as string, `« ${t.nom} »`);
        if (n.type === 'ActionBus' && n.genre === 'serie' && n.bus) noter(n.bus as string, `« ${t.nom} »`);
      });
    }
  }
  for (const [nom, qui] of usages) {
    if (qui.size < 2) continue;
    const ligne = m.appareils.find((a) => a.nom === nom)?.ligne ?? m.bus.find((b) => b.nom === nom)?.ligne ?? m.ligne;
    outils.erreur(`« ${nom} » s'emploie dans les tâches ${[...qui].join(' et ')} : un appareil (et une liaison série) appartient à une seule tâche, le démarrage peut le préparer. Passez ses mesures aux autres par une variable de la carte ou un canal.`, ligne);
  }
  for (const [nom, v] of variables) {
    if (v.type.genre !== 'canal') continue;
    const de = v.type.de;
    if (de.genre !== 'nombre' && de.genre !== 'booleen' && (de.genre as string) !== 'inconnu') {
      outils.erreur(`le canal de la carte « ${nom} » passe d'une tâche à l'autre des nombres ou des booléens ; on y envoie ici un ${de.genre}.`, v.ligne);
    }
  }

  // La mémoire.
  const canaux = [...variables.values()].filter((v) => v.type.genre === 'canal').length;
  const listes = programme.partages.flatMap((v) => (v.valeur.type === 'ListeBornee' ? [v.valeur.borne * (v.valeur.de === 'texte' ? 144 : 16) + 64] : []));
  if (canaux || listes.length) memoire.push({ nom: 'les variables de la carte', zone: canaux * MEMOIRE.canal + listes.reduce((a, b) => a + b, 0), pile: 0 });
  const total = memoire.reduce((s, x) => s + x.zone + x.pile, 0);
  if (total > carte.memoire && !visionRefusee) {
    outils.erreur(`la mémoire réservée (${ko(total)} : ${memoire.map((x) => `${x.nom} ${ko(x.zone + x.pile)}`).join(', ')}) dépasse ce que l'${carte.titre} offre aux tâches (${ko(carte.memoire)}).`, m.ligne);
  }
  return { carte, memoire, total };
}

/* ─── Les règles des interruptions et des tâches ──────────────────────── */

const INSTRUCTIONS_COURTES = new Set(['Variable', 'Affectation', 'Condition', 'Boucle', 'TantQue', 'Repeter', 'Arreter', 'Passer', 'ActionBroche', 'OperationCanal', 'Rendre', 'ActionRos']);
const EXPRESSIONS_COURTES = new Set(['Nombre', 'Mesure', 'Booleen', 'Reference', 'Calcul', 'Appel', 'OperationNombre', 'Arrondi', 'ValeurBroche', 'ValeurRos', 'TestValeur', 'Intervalle', 'Comparaison', 'Combinaison']);
const NOMS: Record<string, string> = {
  Chaine: 'un texte',
  Liste: 'une liste',
  Fiche: 'une fiche',
  ListeBornee: 'une liste',
  Attente: '« attendre »',
  Message: '« afficher »',
  Note: '« noter »',
  Refus: '« refuser »',
  Essayer: '« essayer »',
  ModificationListe: '« ajouter » ou « retirer »',
  LancementTache: '« lancer tache »',
  FinDeTache: '« attendre » une tâche',
  Requete: 'une requête',
};

type Sortes = ReadonlyMap<string, 'canal' | 'liste' | 'simple'>;

/** Les nœuds de l'arbre sous une instruction ou une expression (tout objet qui a un « type »). */
function enfants(noeud: object): { type: string; ligne?: number }[] {
  const r: { type: string; ligne?: number }[] = [];
  for (const [cle, v] of Object.entries(noeud)) {
    if (cle === 'branchement') continue;
    const vus = Array.isArray(v) ? v : [v];
    for (const x of vus) if (x && typeof x === 'object' && typeof (x as { type?: unknown }).type === 'string') r.push(x as { type: string; ligne?: number });
  }
  return r;
}

/** Dans une interruption ou une minuterie : seulement ce qui ne réserve pas de mémoire et n'attend pas. */
function verifierCourt(corps: readonly object[], ou: string, fonctions: Map<string, DefinitionFonction>, sortes: Sortes, erreur: (m: string, l: number) => void, vues: Set<string>, ligneAppel?: number): void {
  const refuser = (quoi: string, ligne: number) =>
    erreur(`dans ${ou}, seulement ce qui est court et sûr : des nombres, des booléens, les broches et « envoyer … dans » un canal. ${quoi} réserve de la mémoire ou attend : passez par un canal vers une tâche.`, ligneAppel ?? ligne);
  const visiter = (n: { type: string; ligne?: number; [cle: string]: unknown }, ligne: number) => {
    const l = n.ligne ?? ligne;
    if (n.type === 'OperationCanal') {
      if (n.operation !== 'envoyer') return refuser(`« ${n.operation} »`, l);
      const canal = n.canal as { type: string; nom?: string };
      if (canal.type !== 'Reference' || sortes.get(canal.nom!) !== 'canal') return refuser('un canal qui n\'est pas une variable de la carte', l);
      if (n.valeur) visiter(n.valeur as never, l);
      return;
    }
    if (n.type === 'Affectation' && (n.position || n.cle || (n.champs as unknown[] | undefined)?.length)) return refuser('changer un élément ou un champ', l);
    if (n.type === 'Boucle' && (n.liste as { type: string }).type !== 'Intervalle') return refuser('parcourir une liste', l);
    if (n.type === 'Reference') {
      const s = sortes.get(n.nom as string);
      if (s === 'liste' || s === 'canal') return refuser(`lire ${s === 'liste' ? 'la liste' : 'le canal'} « ${n.nom} »`, l);
      return;
    }
    if (n.type === 'Appel') {
      const f = fonctions.get(n.nom as string);
      if (f && !vues.has(f.nom)) {
        vues.add(f.nom);
        if (f.externe) return refuser(f.externe.web !== undefined ? `la fonction « ${f.nom} » de la bibliothèque web « ${f.externe.bibliotheque} »` : `la fonction C « ${f.nom} »`, l);
        verifierCourt(f.corps, ou, fonctions, sortes, (msg) => erreur(msg.replace(/ réserve de la mémoire/, ` (dans la fonction « ${f.nom} », ligne ${f.ligne}) réserve de la mémoire`), l), vues, l);
      }
    }
    // Niveau 5 : publier un message, changer d'état, arrêter les moteurs : des nombres copiés, rien de réservé.
    if (n.type === 'ActionRos') return;
    if (!INSTRUCTIONS_COURTES.has(n.type) && !EXPRESSIONS_COURTES.has(n.type)) return refuser(NOMS[n.type] ?? 'cette ligne', l);
    for (const e of enfants(n)) visiter(e as never, l);
  };
  for (const i of corps) visiter(i as never, (i as { ligne?: number }).ligne ?? 0);
}

/** Dans une tâche (et les fonctions qu'elle appelle) : « ajouter » seulement à une liste bornée. */
function verifierBornees(corps: readonly object[], ou: string, fonctions: Map<string, DefinitionFonction>, sortes: Sortes, erreur: (m: string, l: number) => void, vues: Set<string>, bornees: Set<string>): void {
  const visiter = (n: { type: string; ligne?: number; [cle: string]: unknown }) => {
    if (n.type === 'Variable' && (n.valeur as { type: string }).type === 'ListeBornee') bornees.add(n.nom as string);
    if (n.type === 'ModificationListe' && n.operation === 'ajouter') {
      const liste = n.liste as string;
      if (!bornees.has(liste) && sortes.get(liste) !== 'liste') {
        erreur(`dans ${ou}, « ajouter » va à une liste bornée, pour que la mémoire de la tâche ne grandisse jamais sans fin : variable ${liste} = liste de nombres de 60 au plus.`, n.ligne ?? 0);
      }
    }
    if (n.type === 'Appel') {
      const f = fonctions.get(n.nom as string);
      if (f && !vues.has(f.nom)) {
        vues.add(f.nom);
        verifierBornees(f.corps, `${ou} (par la fonction « ${f.nom} »)`, fonctions, sortes, erreur, vues, new Set());
      }
    }
    for (const e of enfants(n)) visiter(e as never);
  };
  for (const i of corps) visiter(i as never);
}

/** Chaque nœud d'un corps, et des fonctions du fichier qu'il appelle. */
function parcourirAppels(corps: readonly object[], fonctions: Map<string, DefinitionFonction>, vues: Set<string>, voir: (n: { type: string; [cle: string]: unknown }) => void): void {
  const visiter = (n: { type: string; [cle: string]: unknown }) => {
    voir(n);
    if (n.type === 'Appel') {
      const f = fonctions.get(n.nom as string);
      if (f && !vues.has(f.nom)) {
        vues.add(f.nom);
        parcourirAppels(f.corps, fonctions, vues, voir);
      }
    }
    for (const e of enfants(n)) visiter(e as never);
  };
  for (const i of corps) visiter(i as never);
}

/** « lancer tache » dans un micrologiciel : refusé (la mémoire d'une tâche est réservée au démarrage). */
function verifierSansLancement(corps: readonly object[], erreur: (m: string, l: number) => void): void {
  const visiter = (n: { type: string; ligne?: number }) => {
    if (n.type === 'LancementTache') erreur('dans un micrologiciel, une tâche se déclare en haut du fichier (tache mesure toutes les 1 seconde :), pour que sa mémoire soit réservée au démarrage : « lancer tache » n\'y est pas permis.', n.ligne ?? 0);
    for (const e of enfants(n)) visiter(e);
  };
  for (const i of corps) visiter(i as { type: string });
}
