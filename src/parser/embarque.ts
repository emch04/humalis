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
import type { ActionBroche, Branchement, EvenementCarte, Expression, Instruction, ListeBornee, Micrologiciel, TacheCarte, ValeurBroche } from './ast.js';
import { analyserBloc, analyserOperande, analyserExpression, chaqueLigne, estLeMot } from './parser.js';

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
};

/* ─── Ce que la lecture du fichier a déjà vu ─────────────────────────────── */

/** Les broches nommées par « branchements : », avec leur mode : les phrases des blocs les reconnaissent. */
let broches = new Map<string, Branchement>();
let lu: Omit<Micrologiciel, 'carte' | 'corps' | 'ligne'> & Partial<Pick<Micrologiciel, 'carte' | 'corps' | 'ligne'>> & { lignesBranchements?: number } = nouveau();

function nouveau() {
  return { branchements: [], taches: [], evenements: [] } as typeof lu;
}

/** Au début de la lecture d'un fichier. */
export function commencerLectureEmbarque(): void {
  broches = new Map();
  lu = nouveau();
}

/** À la fin : le micrologiciel lu, s'il y en a un (ou ses morceaux sans le bloc, que l'analyse signale). */
export function micrologicielLu(): Micrologiciel | undefined {
  const vu = lu.carte !== undefined || lu.branchements.length > 0 || lu.taches.length > 0 || lu.evenements.length > 0 || lu.chienDeGarde;
  if (!vu) return undefined;
  return { carte: lu.carte ?? '', corps: lu.corps ?? [], ligne: lu.ligne ?? 0, branchements: lu.branchements, taches: lu.taches, evenements: lu.evenements, ...(lu.chienDeGarde ? { chienDeGarde: lu.chienDeGarde } : {}) };
}

/** Chaque corps du micrologiciel lu (démarrage, tâches, dépassements, événements) : les constantes y sont ajoutées. */
export function corpsEmbarques(): Instruction[][] {
  return [...(lu.corps ? [lu.corps] : []), ...lu.taches.flatMap((t) => [t.corps, ...(t.depasse ? [t.depasse.corps] : [])]), ...lu.evenements.map((e) => e.corps)];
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
    const b = lireBranchement(flux);
    if (broches.has(b.nom)) throw new ErreurSyntaxique(`« ${b.nom} » est déjà branché plus haut : chaque broche a son propre nom.`, b.ligne);
    broches.set(b.nom, b);
    lu.branchements.push(b);
  });
  if (lu.branchements.length === 0) throw new ErreurSyntaxique(`« branchements » attend au moins une broche en dessous, décalée : ${EXEMPLES.branchement}`, debut.ligne);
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

/** « allumer led », « eteindre led », « basculer led », « regler ventilateur a 60 % » ; sinon undefined. */
export function lireActionBroche(flux: FluxTokens): ActionBroche | undefined {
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
export function lireValeurEmbarque(flux: FluxTokens): ValeurBroche | ListeBornee | undefined {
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
