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
import type { ActionBroche, Branchement, DefinitionFonction, Expression, Instruction, Micrologiciel, Programme, ValeurBroche } from '../parser/ast.js';
import type { TypeValeur } from './types.js';
import { carteNommee, CARTES, MEMOIRE, type Carte } from '../embarque/cartes.js';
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
    else if (e.type === 'CanalVide') type = { genre: 'canal', de: { genre: 'inconnu' } as unknown as TypeValeur };
    else if (e.type === 'ListeBornee') type = { genre: 'liste', de: e.de === 'booleen' ? { genre: 'booleen' } : { genre: 'nombre', ...(e.de === 'entier' ? { entier: true as const } : {}) } };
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
    } else {
      const p = duree(e.periode, 'la période d\'une minuterie', 'toutes les 500 millisecondes :', e.ligne, outils);
      if (p !== undefined && p < 1000) outils.erreur(`une minuterie revient au plus souvent toutes les 1 milliseconde ; celle-ci demande ${ecrire(p)}.`, e.ligne);
    }
  }

  // Les variables de la carte, puis chaque corps (les envois d'abord : un canal apprend ce qu'on y envoie).
  const variables = variablesDeLaCarte(programme, outils);
  for (const v of programme.partages) {
    if (v.options && Object.keys(v.options).length) outils.erreur(`« ${v.nom} » : une variable de la carte n'est ni partagée entre des pages ni mémorisée ; elle vit dans la mémoire de la carte.`, v.ligne);
  }
  const sortes = new Map([...variables].map(([nom, v]) => [nom, v.type.genre === 'canal' ? 'canal' : v.type.genre === 'liste' ? 'liste' : 'simple'] as const));
  for (const e of m.evenements) {
    const ou = e.genre === 'interruption' ? `une interruption (quand ${e.broche} ${e.front})` : 'une minuterie (toutes les …)';
    verifierCourt(e.corps, ou, fonctions, sortes, outils.erreur, new Set());
    outils.corps(e.corps, e.ligne, variables);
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
  for (const [nom, v] of variables) {
    if (v.type.genre !== 'canal') continue;
    const de = v.type.de;
    if (de.genre !== 'nombre' && de.genre !== 'booleen' && (de.genre as string) !== 'inconnu') {
      outils.erreur(`le canal de la carte « ${nom} » passe d'une tâche à l'autre des nombres ou des booléens ; on y envoie ici un ${de.genre}.`, v.ligne);
    }
  }

  // La mémoire.
  const canaux = [...variables.values()].filter((v) => v.type.genre === 'canal').length;
  const listes = programme.partages.flatMap((v) => (v.valeur.type === 'ListeBornee' ? [v.valeur.borne * 16 + 64] : []));
  if (canaux || listes.length) memoire.push({ nom: 'les variables de la carte', zone: canaux * MEMOIRE.canal + listes.reduce((a, b) => a + b, 0), pile: 0 });
  const total = memoire.reduce((s, x) => s + x.zone + x.pile, 0);
  if (total > carte.memoire) {
    outils.erreur(`la mémoire réservée (${ko(total)} : ${memoire.map((x) => `${x.nom} ${ko(x.zone + x.pile)}`).join(', ')}) dépasse ce que l'${carte.titre} offre aux tâches (${ko(carte.memoire)}).`, m.ligne);
  }
  return { carte, memoire, total };
}

/* ─── Les règles des interruptions et des tâches ──────────────────────── */

const INSTRUCTIONS_COURTES = new Set(['Variable', 'Affectation', 'Condition', 'Boucle', 'TantQue', 'Repeter', 'Arreter', 'Passer', 'ActionBroche', 'OperationCanal', 'Rendre']);
const EXPRESSIONS_COURTES = new Set(['Nombre', 'Mesure', 'Booleen', 'Reference', 'Calcul', 'Appel', 'OperationNombre', 'Arrondi', 'ValeurBroche', 'TestValeur', 'Intervalle', 'Comparaison', 'Combinaison']);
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
        if (f.externe) return refuser(`la fonction C « ${f.nom} »`, l);
        verifierCourt(f.corps, ou, fonctions, sortes, (msg) => erreur(msg.replace(/ réserve de la mémoire/, ` (dans la fonction « ${f.nom} », ligne ${f.ligne}) réserve de la mémoire`), l), vues, l);
      }
    }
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

/** « lancer tache » dans un micrologiciel : refusé (la mémoire d'une tâche est réservée au démarrage). */
function verifierSansLancement(corps: readonly object[], erreur: (m: string, l: number) => void): void {
  const visiter = (n: { type: string; ligne?: number }) => {
    if (n.type === 'LancementTache') erreur('dans un micrologiciel, une tâche se déclare en haut du fichier (tache mesure toutes les 1 seconde :), pour que sa mémoire soit réservée au démarrage : « lancer tache » n\'y est pas permis.', n.ligne ?? 0);
    for (const e of enfants(n)) visiter(e);
  };
  for (const i of corps) visiter(i as { type: string });
}
