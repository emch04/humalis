import { chaineC } from './noms.js';
import { enCommentaire } from '../commun/commentaire.js';
import { licencesTiercesDuckdb } from '../commun/licences-duckdb.js';
import { lectureTableauC, tableauC } from './tableaux-c.js';
import { C_OPTIM_COMMUN_AIDES, C_OPTIM_HIGHS_AIDES, C_OPTIM_ORTOOLS_AIDES, affecterC, emploiDuTempsC, fichierModeleC, optimiserC, tourneesC } from './optim-c.js';
import { C_SYMBOLIQUE_AIDES, symboliqueC } from './symbolique-c.js';
import { HUMALIS_OPTIM_C, HUMALIS_OPTIM_H, licencesTiercesHighs } from '../commun/optim-natif.js';
import { HUMALIS_ORTOOLS_CPP, HUMALIS_ORTOOLS_H, licencesTiercesOrTools } from '../commun/optim-ortools-natif.js';
import { HUMALIS_SYMBOLIQUE_CPP, HUMALIS_SYMBOLIQUE_H, licencesTiercesSymbolique } from '../commun/symbolique-natif.js';
import { utiliseHighs, utiliseOrTools } from '../../ri/optim.js';
import { utiliseSymbolique } from '../../ri/symbolique.js';
import { C_TABLEAUX, C_TABLEAUX_H } from './execution-tableaux.js';
import { C_VISION_C, C_VISION_H } from './execution-vision.js';
import { HUMALIS_VISION_CPP, HUMALIS_VISION_H } from '../commun/vision-natif.js';
import { utiliseTableaux } from '../commun/tableaux-js.js';
import { C_ARCHIVES, C_ARCHIVES_EN_TETE } from './execution-archives.js';
import { estGzip } from '../../analyse/xml-archives.js';
import { estOperationPersistance } from '../../analyse/persistance.js';
/**
 * La cible C : un programme en C lisible (programme.c), produit depuis le bloc « programme : » et les fonctions du
 * fichier, compilé ensuite par le compilateur C de la machine (cc, clang ou gcc). À côté : l'exécution (humalis.h,
 * humalis.c), un Makefile et un LISEZMOI.
 *
 * La sémantique est celle de la cible « programme » (Node) : même sortie, mêmes messages d'erreur. Sans ramasse-miettes :
 * les valeurs du tas sont comptées par références, une liste partagée est recopiée quand on la change (copie à
 * l'écriture), les valeurs intermédiaires d'une instruction vont dans une zone libérée d'un coup à sa fin.
 *
 * Ce qui n'est pas encore traduit est refusé avant d'écrire quoi que ce soit, avec sa ligne (verifierPourC).
 */
import { ecrireNoyau, noyauTransformer } from '../commun/gpu.js';
import { C_CARTE_INCLURE } from './execution-carte.js';
import type { Action, Application, FonctionRI, PartieVariable, Test, TypeValeur, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import { sousActions, utiliseArchives, utiliseMatrices, utiliseVision } from '../../ri/actions.js';
import { suiteSansEffetVisible } from '../../ri/suites.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { typeDe } from '../web/valeurs.js';
import { camel } from '../web/noms.js';
import { simplifier } from '../../analyse/elements.js';
import { ligneLocale } from '../../fichiers.js';
import { repereLigne } from '../lignes-humalis.js';
import { executionC, HUMALIS_C, HUMALIS_H } from './execution.js';
import { FICHIERS_MATHS_C } from './maths-core-math.js';
import { aiguillage, fonctionsEntieres, versionEntiere } from './entiers-rapides.js';
import { analyserFormes, AUCUNE_FORME, PROGRAMME, type AnalyseFormes, type Forme } from './formes.js';
import { libelleSecretJournal, SECRET_MASQUE } from '../commun/journal.js';
import { lieuNote } from '../commun/noter.js';
import { nomMontre } from '../../outils/cibles.js';
import { refusAgentsAppareil } from '../commun/agents-appareil.js';

export { chaineC } from './noms.js';

/** Les noms que le C produit ne peut pas donner à une variable ou à une fonction. */
const RESERVES_C = new Set([
  'auto', 'break', 'case', 'char', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum', 'extern', 'float', 'for', 'goto', 'if',
  'inline', 'int', 'long', 'register', 'restrict', 'return', 'short', 'signed', 'sizeof', 'static', 'struct', 'switch', 'typedef', 'union',
  'unsigned', 'void', 'volatile', 'while', 'bool', 'true', 'false', 'main', 'cadre', 'captures', 'nombre', 'valeurs', 'element', 'setjmp',
  'longjmp', 'jmp_buf', 'size_t', 'ptrdiff_t', 'offsetof', 'wchar_t', 'NULL', 'alignas', 'alignof', 'noreturn', 'static_assert',
  'thread_local', 'asm', 'fortran', 'programme_humalis',
]);

/** Un refus : ce qui n'est pas encore traduit en C, avec sa ligne. */
interface Refus {
  ligne: number;
  message: string;
}

const NOMS_ACTIONS: Partial<Record<Action['type'], string>> = {
  requete: '« envoyer requete »',
  reussiteExperience: '« compter la reussite »',
  enMemeTemps: '« en meme temps »',
  minuterie: 'une minuterie',
  navigation: '« aller a »',
  confirmation: '« confirmer »',
  demandeIa: '« demander a ia »',
  parlerAgent: '« parler a agent »',
  classerIa: '« classer »',
  transcription: '« transcrire »',
  lectureVoix: '« lire a voix haute »',
};

const NOMS_VALEURS: Partial<Record<Valeur['type'], string>> = {
  champ: 'un champ de page',
  utilisateur: '« utilisateur est connecte »',
  etatRequete: 'l’état d’une requête',
  erreurRequete: '« erreur de … »',
  mouvementReduit: '« mouvement est reduit »',
  themeSombre: '« theme est sombre »',
  themeAutomatique: '« theme est automatique »',
  langueAutomatique: '« langue est automatique »',
  horsLigne: '« hors ligne »',
  derniereLecture: '« derniere lecture »',
  experience: '« l\'experience … » (la cible « programme » sans --natif la tire)',
};

const NOMS_GENERALISTE_REFUSES: Record<string, string> = {
  lireCsv: '« lire csv »',
  enCsv: '« en csv de »',
  correspond: '« correspond au motif »',
  trouverMotif: '« trouver le motif »',
  remplacerMotif: '« remplacer le motif »',
};

/** « entre -90 et 90 » : la vérification C d'une valeur, avec les bornes écrites à la française. */
function contratC(bornes: { min: number; max: number }, ou: string): (valeur: string) => string {
  const ecrite = (n: number) => String(n).replace('.', ',');
  return (valeur) => `h_verifier_bornes(${valeur}, ${bornes.min}, ${bornes.max}, ${chaineC(ou)}, ${chaineC(`${ecrite(bornes.min)} et ${ecrite(bornes.max)}`)})`;
}

/** La même vérification sur un double : la ligne Humalis n'est posée que si le nombre sort des bornes. */
function contratNatifC(bornes: { min: number; max: number }, ou: string): (valeur: string, ligne: number) => string {
  const ecrite = (n: number) => String(n).replace('.', ',');
  return (valeur, ligne) => `h_bornes_n(${valeur}, ${bornes.min}, ${bornes.max}, ${chaineC(ou)}, ${chaineC(`${ecrite(bornes.min)} et ${ecrite(bornes.max)}`)}, ${ligne})`;
}

/** Les outils qui ne lèvent jamais d'erreur (ou qui reçoivent la ligne) : une instruction qui n'appelle qu'eux ne pose pas h_ligne. */
const SANS_ERREUR = new Set(['h_nombre', 'h_booleen', 'h_entier', 'h_texte', 'h_verite', 'h_est_rien', 'h_est_vrai', 'h_est_faux', 'h_est_vide', 'h_egal', 'h_inferieur', 'h_superieur', 'h_inferieur_ou_egal', 'h_superieur_ou_egal', 'h_en_double', 'h_changer', 'h_vider', 'h_fermer', 'h_fermer_rien', 'h_compteur', 'h_dictionnaire_vide', 'h_canal', 'h_liste', 'h_fiche', 'h_fiche_cles', 'h_essai_sortir', 'h_non_nombre', 'h_infini', 'h_pi', 'h_en_texte', 'h_texte_calcul', 'h_assembler',
  // L'embarqué (hc_…) : les broches et la lecture d'une variable de la carte ne lèvent rien.
  'hc_allumer', 'hc_eteindre', 'hc_basculer', 'hc_lire', 'hc_niveau', 'hc_tension',
  // Les lectures par un compteur entier reçoivent la ligne, comme les outils en _n ; la borne ne lève rien.
  'h_element_k', 'h_element_vue', 'h_borne_k']);

/** Vrai si ce code C appelle un outil qui peut lever une erreur sans recevoir la ligne : h_ligne doit être posée avant. */
function peutLever(code: string): boolean {
  for (const m of code.matchAll(/\b(hc?_[a-z0-9_]+)\(/g)) {
    const nom = m[1]!;
    if (SANS_ERREUR.has(nom) || nom.endsWith('_n')) continue;
    return true;
  }
  return false;
}

/** Un nombre écrit dans le programme : un entier tant qu'il l'est, sinon un double exact. */
function nombreC(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 2 ** 53) return `h_entier(${n})`;
  if (Number.isNaN(n)) return 'h_non_nombre()';
  if (!Number.isFinite(n)) return n > 0 ? 'h_infini(1)' : 'h_infini(-1)';
  const ecrit = String(n);
  return `h_nombre(${/[.e]/.test(ecrit) ? ecrit : `${ecrit}.0`})`;
}

/** Le type C d'une valeur connue : un double (« n ») ou un bool (« b »). */
type Sorte = 'n' | 'b';

/**
 * Le nom C d'une variable Humalis, et sa nature : une case de la pile (HValeur *, lue par *c), un double ou un bool
 * (le type est connu), ou une valeur reçue en paramètre que la fonction ne change pas (HValeur, lue telle quelle).
 */
interface Lien {
  c: string;
  /** « carte » : une variable de la carte (micrologiciel), statique, lue et changée sous une section critique ;
   * « champ » : un champ du pilote de l'appareil en cours (`c` : sa place) ;
   * « forme » : une fiche à forme fixe (formes.ts), un HF_<forme> * reçu en paramètre, ou gardé dans une case (`enCase`). */
  genre: 'case' | Sorte | 'recu' | 'carte' | 'champ' | 'forme';
  /** Le numéro de la forme d'une fiche à forme fixe. */
  forme?: number;
  enCase?: boolean;
  /** Une variable de la carte qui est une liste bornée. */
  liste?: boolean;
  /** Une variable de la carte qui est un texte (« avec memorisee ») : un HTexteCarte. */
  texte?: boolean;
}

/** Pendant l'écriture d'un micrologiciel (cible « carte ») : ses variables (nom Humalis → lien) et ses broches (nom → place). */
let carteEnCours: {
  variables: Map<string, Lien>;
  broches: Map<string, number>;
  bus: Map<string, number>;
  /** L'appareil → sa place et son pilote ; le pilote d'une fonction (« bme280.temperature ») → la place de chaque champ. */
  appareils: Map<string, { place: number; pilote: string }>;
  champsDe: Map<string, Map<string, number>>;
  /** Les champs du pilote dont la fonction s'écrit en ce moment. */
  champs?: Map<string, number>;
  /** Les caractéristiques Bluetooth (variable → place) ; dans un abonnement, « message » est le texte reçu. */
  caracteristiques: Map<string, number>;
  message?: boolean;
  /** Chaque publication (« variable\0sujet » → place), chaque état, chaque message reçu (nom → place). */
  ros?: RosEnCours;
} | undefined;

/** Ce que l'écriture d'un nœud ROS 2 connaît : les places des publications, des états, des messages reçus. */
export interface RosEnCours {
  publications: Map<string, number>;
  etats: Map<string, number>;
  recevoirs: Map<string, number>;
  /** Chaque message (variable d'un nœud, message reçu) → le tableau C de ses champs. */
  messages: Map<string, string>;
  /** Les messages ROS de type Image (nom Humalis → préfixe C de ses champs). */
  images?: Map<string, string>;
}

/** Pendant `f` : « message » est le texte reçu par la messagerie (le corps d'un abonnement). */
export function messageVisible<T>(oui: boolean, f: () => T): T {
  if (!carteEnCours) return f();
  const avant = carteEnCours.message;
  carteEnCours.message = oui;
  try {
    return f();
  } finally {
    carteEnCours.message = avant;
  }
}

/** Écrit un micrologiciel : les variables de la carte sont visibles dans chaque fonction C, et les broches connues. */
export function avecCarte<T>(carte: { variables: Map<string, { c: string; liste?: boolean; texte?: boolean }>; broches: Map<string, number>; bus?: Map<string, number>; appareils?: Map<string, { place: number; pilote: string }>; champsDe?: Map<string, Map<string, number>>; caracteristiques?: Map<string, number>; ros?: RosEnCours }, f: () => T): T {
  const avant = carteEnCours;
  carteEnCours = { variables: new Map([...carte.variables].map(([n, v]) => [n, { c: v.c, genre: 'carte' as const, ...(v.liste ? { liste: true } : {}), ...(v.texte ? { texte: true } : {}) }])), broches: carte.broches, bus: carte.bus ?? new Map(), appareils: carte.appareils ?? new Map(), champsDe: carte.champsDe ?? new Map(), caracteristiques: carte.caracteristiques ?? new Map(), ...(carte.ros ? { ros: carte.ros } : {}) };
  try {
    return f();
  } finally {
    carteEnCours = avant;
  }
}

/** Les noms d'une fonction C en cours d'écriture : ses variables, ses essais, ses boucles. */
class Portee {
  /** Le nom Humalis → son lien C. */
  readonly niveaux: Map<string, Lien>[] = [new Map()];
  /** Les cases à déclarer en tête de la fonction, avec leur valeur de départ éventuelle. */
  readonly cases: { nom: string; depart?: string }[] = [];
  /** Les variables typées à déclarer en tête : double total = 0; bool fini = false; */
  readonly natifs: { nom: string; sorte: Sorte }[] = [];
  /** Les noms Humalis qui sont des double ou des bool dans cette fonction (décidé avant d'écrire). */
  natives = new Map<string, Sorte>();
  /** Les variables locales qui gardent une fiche à forme fixe (formes.ts) : leur forme. */
  formesLocales = new Map<string, number>();
  readonly pris = new Set<string>();
  readonly types = new Map<string, TypeValeur>();
  readonly facultatives = new Set<string>();
  /** Les essais ouverts (du plus ancien au plus récent). */
  readonly essais: string[] = [];
  /** Pour chaque boucle ouverte : le nombre d'essais ouverts à son entrée. */
  readonly boucles: number[] = [];
  /** Les suites parcourues par les boucles englobantes (fermées si « rendre » sort tôt). */
  readonly suites: string[] = [];
  /** Les champs d'un élément, dans la condition d'un « dont » : nom Humalis → expression C. */
  renommes = new Map<string, string>();
  /** « pour chaque i de 1 a n » compté par un entier machine : le nom C du double i → celui de son compteur int64_t. */
  readonly compteurs = new Map<string, string>();
  /** Les listes lues par une vue en doubles (h_vue_n) dans la boucle en cours : le nom C de la liste → ses valeurs et leur nombre. */
  readonly vues = new Map<string, { valeurs: string; nombre: string }>();

  constructor(readonly fonctions: ReadonlySet<string>) {}

  lien(nom: string): Lien | undefined {
    for (let i = this.niveaux.length - 1; i >= 0; i--) {
      const l = this.niveaux[i]!.get(nom);
      if (l !== undefined) return l;
    }
    const champ = carteEnCours?.champs?.get(nom);
    if (champ !== undefined) return { c: String(champ), genre: 'champ' };
    if (nom === 'message' && carteEnCours?.message) return { c: 'hc_message_recu()', genre: 'recu' };
    return carteEnCours?.variables.get(nom);
  }

  /** La case d'une variable (pour la changer) ; undefined pour une variable typée ou reçue. */
  trouver(nom: string): string | undefined {
    const l = this.lien(nom);
    return l?.genre === 'case' ? l.c : undefined;
  }

  /** Un nom C libre, lisible : celui de Humalis tant qu'il ne gêne pas. */
  nomLibre(nom: string): string {
    let base = simplifier(nom) || 'valeur';
    if (/^[0-9]/.test(base)) base = `v_${base}`;
    if (RESERVES_C.has(base) || /^h_/i.test(base) || this.fonctions.has(base)) base = `${base}_v`;
    let c = base;
    for (let i = 2; this.pris.has(c); i++) c = `${base}_${i}`;
    this.pris.add(c);
    return c;
  }

  /** Une variable déclarée ici : une case neuve (ou celle du même nom au même niveau). */
  declarer(nom: string, depart?: string): string {
    const ici = this.niveaux[this.niveaux.length - 1]!;
    const deja = ici.get(nom);
    if (deja?.genre === 'case') return deja.c;
    const c = this.nomLibre(nom);
    ici.set(nom, { c, genre: 'case' });
    this.cases.push({ nom: c, ...(depart !== undefined ? { depart } : {}) });
    return c;
  }

  /** Une variable de forme déclarée ici : une case (la valeur H_FORME ou rien), libérée avec le cadre, même par une erreur. */
  declarerForme(nom: string, forme: number): string {
    const ici = this.niveaux[this.niveaux.length - 1]!;
    const deja = ici.get(nom);
    if (deja?.genre === 'forme' && deja.forme === forme && deja.enCase) return deja.c;
    const c = this.nomLibre(nom);
    ici.set(nom, { c, genre: 'forme', forme, enCase: true });
    this.cases.push({ nom: c });
    return c;
  }

  /** Une variable typée déclarée ici : un double ou un bool, déclaré en tête de la fonction. */
  declarerNatif(nom: string, sorte: Sorte): string {
    const ici = this.niveaux[this.niveaux.length - 1]!;
    const deja = ici.get(nom);
    if (deja?.genre === sorte) return deja.c;
    const c = this.nomLibre(nom);
    ici.set(nom, { c, genre: sorte });
    this.natifs.push({ nom: c, sorte });
    return c;
  }

  /** Un lien au premier niveau (un paramètre, une capture). */
  lier(nom: string, lien: Lien): void {
    this.niveaux[0]!.set(nom, lien);
  }

  /** Une case cachée (la liste d'un « pour chaque ») : jamais visible en Humalis. */
  cache(base: string): string {
    const c = this.nomLibre(base);
    this.cases.push({ nom: c });
    return c;
  }

  dans<T>(faire: () => T): T {
    this.niveaux.push(new Map());
    try {
      return faire();
    } finally {
      this.niveaux.pop();
    }
  }
}

/** Les noms Humalis lus par une valeur (pour savoir ce qu'une fonction sans nom ou un « dont » emporte). */
function nomsLus(valeur: Valeur | undefined, sortie: Set<string>, exclus: ReadonlySet<string> = new Set()): void {
  if (!valeur) return;
  const lu = (nom: string) => {
    if (!exclus.has(nom)) sortie.add(nom);
  };
  const test = (t: Test, ex: ReadonlySet<string>) => {
    if (estCombine(t)) {
      test(t.gauche, ex);
      test(t.droite, ex);
      return;
    }
    nomsLus(t.gauche, sortie, ex);
    nomsLus(t.droite, sortie, new Set([...exclus]));
  };
  switch (valeur.type) {
    case 'variable':
      lu(valeur.nom);
      return;
    case 'texte':
      for (const p of valeur.parties) {
        if ('texte' in p) continue;
        if (p.expression) nomsLus(p.expression, sortie, exclus);
        else lu(p.variable.split('.')[0]!);
      }
      return;
    case 'appel':
      if (valeur.valeur) lu(valeur.nom);
      for (const a of valeur.arguments) nomsLus(a, sortie, exclus);
      return;
    case 'fonctionAnonyme':
      nomsLus(valeur.corps, sortie, new Set([...exclus, ...valeur.parametres.map((p) => p.nom)]));
      return;
    case 'filtre':
      nomsLus(valeur.liste, sortie, exclus);
      test(valeur.test, new Set([...exclus, ...valeur.champs]));
      return;
    case 'test':
      test(valeur.test, exclus);
      return;
    default:
      for (const enfant of Object.values(valeur)) {
        if (Array.isArray(enfant)) for (const e of enfant) if (e && typeof e === 'object' && 'type' in e) nomsLus(e as Valeur, sortie, exclus);
        if (enfant && typeof enfant === 'object' && !Array.isArray(enfant) && 'type' in enfant) nomsLus(enfant as Valeur, sortie, exclus);
        if (Array.isArray(enfant)) for (const e of enfant) if (e && typeof e === 'object' && 'valeur' in e && (e as { valeur: unknown }).valeur && typeof (e as { valeur: { type?: unknown } }).valeur === 'object') nomsLus((e as { valeur: Valeur }).valeur, sortie, exclus);
      }
  }
}

/** Vrai si ces actions finissent toujours par « rendre », « refuser » ou « quitter » (jamais en tombant au bout). */
function finitToujours(actions: Action[]): boolean {
  const derniere = actions[actions.length - 1];
  if (!derniere) return false;
  switch (derniere.type) {
    case 'rendre':
    case 'refus':
    case 'quitter':
      return true;
    case 'si':
      return finitToujours(derniere.alors) && finitToujours(derniere.sinon);
    case 'selon':
      return derniere.sinon.length > 0 && finitToujours(derniere.sinon) && derniere.cas.every((c) => finitToujours(c.corps));
    case 'essayer':
      return finitToujours(derniere.corps) && finitToujours(derniere.siErreur);
    default:
      return false;
  }
}

/** Chaque action, et celles de ses blocs. */
function parcourirActions(actions: Action[], faire: (a: Action) => void): void {
  for (const a of actions) {
    faire(a);
    for (const liste of sousActions(a)) parcourirActions(liste, faire);
  }
}

/** Les noms qu'une fonction change (une variable, une liste, un dictionnaire, une fiche, une variable remplie). */
function nomsChanges(actions: Action[]): Set<string> {
  const noms = new Set<string>();
  parcourirActions(actions, (a) => {
    if (a.type === 'affectation') noms.add(a.nom);
    else if (a.type === 'ajout' || a.type === 'retrait') noms.add(a.liste);
    else if ((a.type === 'fichier' || a.type === 'systeme' || a.type === 'etalonnerCamera') && a.variable !== undefined) noms.add(a.variable);
    else if (a.type === 'locale') noms.add(a.nom);
    else if (a.type === 'repetition') noms.add(a.variable);
    else if (a.type === 'essayer') noms.add('raison');
  });
  return noms;
}

/**
 * Une boucle dont le corps contient « essayer » relit son compteur après un retour d'erreur (longjmp) : « volatile » le garde en
 * mémoire. Les autres boucles gardent leur compteur rapide.
 */
function compteurGarde(l: string[], entete: number): void {
  if (l.slice(entete + 1).some((ligne) => ligne.includes('H_ESSAYER('))) l[entete] = l[entete]!.replace('for (', 'for (volatile ');
}

/** Vrai si le code C nomme `nom` en dehors de ses textes entre guillemets. */
function nomme(code: string, nom: string): boolean {
  return new RegExp(`\\b${nom}\\b`).test(code.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
}

/** Le générateur : une fonction C par fonction Humalis, plus celles qu'il tire des fonctions sans nom et des « dont ». */
export class GenerateurC {
  readonly refus: Refus[] = [];
  /** Les fonctions tirées des expressions (fonctions sans nom, « dont ») et les enveloppes des fonctions passées en valeur. */
  private readonly tirees: string[] = [];
  private readonly prototypes: string[] = [];
  /** Les tables statiques (les clés des fiches écrites). */
  private readonly statiques: string[] = [];
  private readonly enveloppes = new Set<string>();
  private compteur = 0;
  private ligne = 0;
  /** Le nom C de chaque fonction Humalis. */
  private readonly nomsFonctions = new Map<string, string>();
  private readonly fonctions = new Map<string, FonctionRI>();

  /** Les déclarations des fonctions C appelées (« utiliser bibliotheque ») : extern double cbrt(double); */
  private readonly externes = new Set<string>();

  /** Les enveloppes des fonctions lancées en tâche : HValeur f_tache(const HValeur *valeurs). */
  private readonly enveloppesTaches = new Set<string>();

  /**
   * La signature C de chaque fonction : un paramètre ou un retour dont le type est connu (nombre, booleen) est un
   * double ou un bool ; les autres sont des valeurs génériques (HValeur).
   */
  private readonly signatures = new Map<string, { params: (Sorte | undefined)[]; retour: Sorte | undefined }>();
  /** Les fonctions pures en nombres entiers : une voie rapide en entiers machine (entiers-rapides.ts). */
  private readonly rapides: Set<string>;
  /** Pendant l'écriture de la version en doubles d'une fonction rapide : ses appels rapides vont aux versions en doubles. */
  private versionDouble = false;
  /** Pendant l'écriture d'une fonction : sans cadre (ni cases ni zone à libérer), et ce que ses instructions font. */
  private sansCadre = false;
  private alloue = false;
  private alloueFonction = false;
  private ligneTouchee = false;
  /** Les fiches à forme fixe (formes.ts) : décidées avant d'écrire, comme la voie rapide des entiers. */
  readonly formes: AnalyseFormes;
  /** Le nom C des champs de chaque forme. */
  private readonly champsC = new Map<number, string[]>();
  /** Pendant l'écriture d'une fonction qui rend une forme : sa forme. */
  private retourForme: number | undefined;
  /** Les fonctions qui peuvent lever une erreur (leur nom C) : une fiche de forme neuve calculée avant l'une d'elles est gardée par la zone. */
  private readonly levent: RegExp | undefined;

  /** `formes` faux : aucune fiche à forme fixe (un micrologiciel garde ses fiches génériques). */
  constructor(private readonly application: Application, private readonly source: string, private readonly wasm = false, options: { formes?: boolean } = {}) {
    // Un nom de fonction C appelée ne peut pas nommer une fonction du programme (« fonction cbrt … depuis "cbrt" »).
    const pris = new Set<string>(application.fonctions.flatMap((f) => (f.externe ? [f.externe.symbole] : [])));
    for (const f of application.fonctions) {
      let base = simplifier(f.nom) || 'fonction';
      if (/^[0-9]/.test(base)) base = `f_${base}`;
      if (RESERVES_C.has(base) || /^h_/i.test(base)) base = `${base}_f`;
      let c = base;
      for (let i = 2; pris.has(c); i++) c = `${base}_${i}`;
      pris.add(c);
      this.nomsFonctions.set(f.nom, c);
      this.fonctions.set(f.nom, f);
      const sorteDe = (t: TypeValeur, ouRien?: true): Sorte | undefined => (ouRien ? undefined : t.genre === 'nombre' ? 'n' : t.genre === 'booleen' ? 'b' : undefined);
      this.signatures.set(f.nom, f.externe || f.suite
        ? { params: f.parametres.map(() => undefined), retour: undefined }
        : { params: f.parametres.map((q) => sorteDe(q.type, q.ouRien)), retour: finitToujours(f.corps) ? sorteDe(f.retour, f.retourOuRien) : undefined });
    }
    // Un retour typé seulement si chaque « rendre » a ce type (le type déduit vient du premier « rendre » connu).
    for (const f of application.fonctions) {
      const sig = this.signatures.get(f.nom)!;
      if (!sig.retour) continue;
      const p = new Portee(new Set(this.nomsFonctions.values()));
      f.parametres.forEach((q, i) => {
        p.types.set(q.nom, q.type);
        p.lier(q.nom, sig.params[i] ? { c: q.nom, genre: sig.params[i]! } : { c: q.nom, genre: 'case' });
      });
      parcourirActions(f.corps, (a) => {
        if (a.type === 'locale' && !p.lien(a.nom)) { p.types.set(a.nom, a.typeValeur); p.lier(a.nom, { c: a.nom, genre: 'case' }); }
        if (a.type === 'repetition' && !p.lien(a.variable)) { p.types.set(a.variable, a.typeVariable); p.lier(a.variable, { c: a.variable, genre: 'case' }); }
        if (a.type === 'essayer' && !p.lien('raison')) { p.types.set('raison', { genre: 'texte' }); p.lier('raison', { c: 'raison', genre: 'case' }); }
      });
      parcourirActions(f.corps, (a) => {
        if (a.type === 'rendre' && this.sorte(a.valeur, p) !== sig.retour) sig.retour = undefined;
      });
    }
    // La voie rapide garde la signature en doubles (l'aiguillage) : chaque paramètre et le retour sont des double.
    this.rapides = fonctionsEntieres(application, (f) => {
      const sig = this.signatures.get(f.nom)!;
      return sig.retour === 'n' && sig.params.every((s) => s === 'n');
    });
    this.formes = options.formes === false
      ? AUCUNE_FORME
      : analyserFormes(application, { signature: (nom) => this.signatures.get(nom), exclue: (f) => this.rapides.has(f.nom) || this.fonctionsDesNoyaux().has(f.nom) });
    for (const forme of this.formes.formes) {
      const pris = new Set(['tete']);
      this.champsC.set(forme.numero, forme.champs.map((c) => {
        let base = simplifier(c.nom) || 'champ';
        if (/^[0-9]/.test(base)) base = `c_${base}`;
        if (RESERVES_C.has(base) || /^h_/i.test(base)) base = `${base}_c`;
        let nom = base;
        for (let i = 2; pris.has(nom); i++) nom = `${base}_${i}`;
        pris.add(nom);
        return nom;
      }));
    }
    const levent = application.fonctions.filter((f) => !this.formes.sansErreur.has(f.nom)).map((f) => this.nomsFonctions.get(f.nom)!);
    this.levent = levent.length ? new RegExp(`\\b(?:${levent.join('|')})(?:_[de])?\\(`) : undefined;
  }

  // ─── Les fiches à forme fixe (formes.ts) ──────────────────────────────

  /** Un champ d'une forme : sa sorte et son nom C. */
  private champForme(forme: number, nom: string): (Forme['champs'][number] & { c: string }) | undefined {
    const champs = this.formes.formes[forme - 1]!.champs;
    const i = champs.findIndex((c) => c.nom === nom);
    return i < 0 ? undefined : { ...champs[i]!, c: this.champsC.get(forme)![i]! };
  }

  /**
   * La forme d'un lieu : une variable de forme, ou un champ de forme lu sur un lieu (« noeud.gauche »). Une variable
   * déclarée « rien » se lit en douceur (h_champ_facultatif) : elle n'est pas un lieu de forme.
   */
  private formeLieu(v: Valeur, p: Portee): number | undefined {
    if (v.type === 'variable') {
      if (p.renommes.has(v.nom)) return undefined;
      const l = p.lien(v.nom);
      return l?.genre === 'forme' ? l.forme : undefined;
    }
    if (v.type === 'champDonnee') {
      if (v.objet.type === 'variable' && p.facultatives.has(v.objet.nom)) return undefined;
      const k = this.formeLieu(v.objet, p);
      const c = k === undefined ? undefined : this.champForme(k, v.champ);
      return c?.sorte === 'forme' ? c.forme : undefined;
    }
    return undefined;
  }

  /** Le code C (un HF_k *, emprunté) d'un lieu de forme : lire un champ sur rien est l'erreur habituelle. */
  private lireLieu(v: Valeur, p: Portee): string {
    if (v.type === 'variable') {
      const l = p.lien(v.nom)!;
      return l.enCase ? `hf_case_${l.forme}(${l.c})` : l.c;
    }
    const o = v as Extract<Valeur, { type: 'champDonnee' }>;
    const k = this.formeLieu(o.objet, p)!;
    return `h_lire_f${k}(${this.lireLieu(o.objet, p)}, ${chaineC(camel(o.champ))})->${this.champForme(k, o.champ)!.c}`;
  }

  /** Vrai si ce code C peut lever une erreur : un outil qui la lève, ou l'appel d'une fonction qui le peut. */
  private peutLeverIci(code: string): boolean {
    return peutLever(code) || (this.levent?.test(code) ?? false);
  }

  /**
   * Une valeur attendue de la forme k : son code C (un HF_k *) et s'il est possédé (une fiche neuve, un appel : une
   * référence à rendre) ou emprunté (un lieu, rien). L'analyse a vérifié que la valeur a cette forme.
   */
  private codeForme(v: Valeur, p: Portee, k: number): { code: string; possede: boolean } {
    switch (v.type) {
      case 'rien':
        return { code: 'NULL', possede: false };
      case 'variable':
      case 'champDonnee':
        if (this.formeLieu(v, p) === k) return { code: this.lireLieu(v, p), possede: false };
        break;
      case 'appel': {
        if (v.valeur || this.formes.retours.get(v.nom) !== k) break;
        return { code: this.appel(v, p).code, possede: true };
      }
      case 'fiche': {
        const forme = this.formes.formeDeFiche(v.champs.map((c) => c.nom));
        if (forme?.numero !== k) break;
        const parties = forme.champs.map((c, i) => {
          const valeur = v.champs[i]!.valeur;
          if (c.sorte === 'forme') return this.codeForme(valeur, p, c.forme!);
          if (this.sorte(valeur, p) !== c.sorte) throw new Error(`cible C : le champ « ${c.nom} » de la forme ${k} attend un ${c.sorte === 'n' ? 'nombre' : 'booléen'}.`);
          return { code: this.natif(valeur, p, c.sorte), possede: false };
        });
        const args = parties.map((a, i) => {
          const c = forme.champs[i]!;
          if (c.sorte !== 'forme' || a.code === 'NULL') return a.code;
          if (!a.possede) return `hf_garder_${c.forme}(${a.code})`;
          // Une fiche neuve calculée avant une valeur qui peut lever une erreur : la zone la garde jusque-là.
          if (!parties.slice(i + 1).some((b) => this.peutLeverIci(b.code))) return a.code;
          this.alloue = true;
          return `hf_garder_${c.forme}(hf_zone_${c.forme}(${a.code}))`;
        });
        return { code: `hf_creer_${k}(${args.join(', ')})`, possede: true };
      }
      default:
        break;
    }
    throw new Error(`cible C : une valeur de la forme ${k} est attendue ici (${v.type}).`);
  }

  /** Une référence possédée (à rendre, à garder dans une case) : un lieu emprunté est gardé une fois de plus. */
  private possedee(r: { code: string; possede: boolean }, k: number): string {
    return r.possede || r.code === 'NULL' ? r.code : `hf_garder_${k}(${r.code})`;
  }

  private refuser(message: string): string {
    this.refus.push({ ligne: this.ligne, message });
    return 'H_RIEN_V';
  }

  private nouveauNom(base: string): string {
    return `${base}_${++this.compteur}`;
  }

  // ─── Les valeurs ──────────────────────────────────────────────────────

  private typeDe(v: Valeur, p: Portee): TypeValeur {
    return typeDe(v, { types: p.types, champs: new Map() } as Parameters<typeof typeDe>[1]);
  }

  /** « meteo.temperature() » : `(hc_appareil(k), appel)`, l'appel de la fonction du pilote (« bme280.temperature »). */
  private appelPilote(v: Extract<Valeur, { type: 'appelPilote' }>, p: Portee): string {
    const a = carteEnCours?.appareils.get(v.appareil);
    if (!a) return this.refuser(`l'appareil « ${v.appareil} » n'existe que dans un micrologiciel (--cible carte).`);
    const nom = `${a.pilote}.${v.fonction}`;
    if (!this.fonctions.has(nom)) return this.refuser(`le pilote « ${a.pilote} » n'a pas de fonction « ${v.fonction} ».`);
    const r = this.appel({ type: 'appel', nom, arguments: v.arguments }, p);
    const code = r.sorte === 'n' ? `h_nombre(${r.code})` : r.sorte === 'b' ? `h_booleen(${r.code})` : r.code;
    return `(hc_appareil(${a.place}), ${code})`;
  }

  /** « tension de sonde » (un double) ou « bouton est appuye » (un bool) ; `natif` faux : en valeur générique. */
  private lectureBroche(v: Extract<Valeur, { type: 'lectureBroche' }>, natif: boolean): string {
    const i = carteEnCours?.broches.get(v.broche);
    if (i === undefined) return this.refuser(`la broche « ${v.broche} » n'existe que dans un micrologiciel (--cible carte).`);
    const code = v.lecture === 'tension' ? `hc_tension(${i})` : `hc_niveau(${i}, ${{ appuye: 0, haut: 1, bas: 2 }[v.lecture]})`;
    if (natif) return code;
    return v.lecture === 'tension' ? `h_nombre(${code})` : `h_booleen(${code})`;
  }

  /** « etat » (un texte) ou « aucune commande depuis 500 millisecondes » (un bool) ; `natif` faux : en valeur générique. */
  private valeurRos(v: Extract<Valeur, { type: 'valeurRos' }>, natif: boolean): string {
    const ros = carteEnCours?.ros;
    if (!ros) return this.refuser('« etat » et « aucune … depuis » vont avec un nœud ROS 2 (--cible carte ou ros2).');
    if (v.lecture === 'etat') return 'hc_ros_etat_texte()';
    const r = ros.recevoirs.get(v.message!);
    if (r === undefined) return this.refuser(`« ${v.message} » n'est pas un message reçu.`);
    const code = `hc_ros_aucune(${r}, ${v.duree ?? 0})`;
    return natif ? code : `h_booleen(${code})`;
  }

  /** La valeur générique (HValeur) d'une variable, selon son lien. */
  private lire(l: Lien): string {
    if (l.genre === 'case') return `*${l.c}`;
    // Une fiche à forme fixe lue par du code générique : convertie en fiche (mêmes clés, même ordre).
    if (l.genre === 'forme') {
      this.alloue = true;
      return `hf_valeur_${l.forme}(${l.enCase ? `hf_case_${l.forme}(${l.c})` : l.c})`;
    }
    if (l.genre === 'carte') return l.liste ? `hc_lire_liste(&${l.c})` : l.texte ? `hc_lire_texte(&${l.c})` : `hc_lire(&${l.c})`;
    if (l.genre === 'champ') return `hc_champ(${l.c})`;
    if (l.genre === 'recu') return l.c;
    return l.genre === 'n' ? `h_nombre(${l.c})` : `h_booleen(${l.c})`;
  }

  /** La valeur d'une variable Humalis, en valeur générique. */
  private variable(nom: string, p: Portee): string {
    const renomme = p.renommes.get(nom);
    if (renomme !== undefined) return renomme;
    const imgPrefixe = carteEnCours?.ros?.images?.get(nom);
    if (imgPrefixe !== undefined) {
      this.alloue = true;
      return `h_vision_depuis_ros(hc_lire(&hcv_${imgPrefixe}_largeur), hc_lire(&hcv_${imgPrefixe}_hauteur), hc_lire_texte(&hct_${imgPrefixe}_codage), hc_lire(&hcv_${imgPrefixe}_pas), hc_lire_liste(&hcv_${imgPrefixe}_donnees))`;
    }
    const l = p.lien(nom);
    if (l !== undefined) return this.lire(l);
    if (this.fonctions.has(nom)) {
      this.alloue = true;
      return this.fonctionEnValeur(nom);
    }
    return this.refuser(`« ${nom} » n'est pas une variable que la cible C connaît ici.`);
  }

  /** Le type C connu d'une valeur (double, bool), ou undefined : elle reste une valeur générique. */
  private sorte(v: Valeur, p: Portee): Sorte | undefined {
    const n = (w: Valeur) => this.sorte(w, p) === 'n';
    if (v.type === 'champDonnee') {
      const k = this.formeLieu(v.objet, p);
      if (k !== undefined && !(v.objet.type === 'variable' && p.facultatives.has(v.objet.nom))) {
        const c = this.champForme(k, v.champ);
        return c && c.sorte !== 'forme' ? c.sorte : undefined;
      }
    }
    switch (v.type) {
      case 'nombre':
        return Number.isFinite(v.valeur) ? 'n' : undefined;
      case 'booleen':
      case 'test':
        return 'b';
      case 'lectureBroche':
        return v.lecture === 'tension' ? 'n' : 'b';
      case 'valeurRos':
        return v.lecture === 'aucune' ? 'b' : undefined;
      case 'variable': {
        if (p.renommes.has(v.nom) || p.facultatives.has(v.nom)) return undefined;
        const l = p.lien(v.nom);
        if (!l) return undefined;
        if (l.genre === 'n' || l.genre === 'b') return l.genre;
        const t = p.types.get(v.nom);
        return t?.genre === 'nombre' ? 'n' : t?.genre === 'booleen' ? 'b' : undefined;
      }
      case 'calcul':
        return n(v.gauche) && n(v.droite) ? 'n' : undefined;
      case 'compte':
        return 'n';
      case 'element': {
        const t = this.typeDe(v.liste, p);
        return t.genre === 'liste' && t.de.genre === 'nombre' ? 'n' : undefined;
      }
      case 'appel': {
        if (v.valeur) return undefined;
        const f = this.fonctions.get(v.nom);
        if (!f || f.retourOuRien) return undefined;
        return f.retour.genre === 'nombre' ? 'n' : f.retour.genre === 'booleen' ? 'b' : undefined;
      }
      case 'operationNombre':
        return n(v.valeur) && (!v.diviseur || n(v.diviseur)) ? 'n' : undefined;
      case 'arrondi':
        return n(v.valeur) ? 'n' : undefined;
      case 'generaliste':
        if (v.operation === 'pi') return 'n';
        if (v.operation === 'aLaCle' || v.operation === 'correspond') return 'b';
        if (['puissance', 'valeurAbsolue', 'arrondiInferieur', 'arrondiSuperieur', 'sinus', 'cosinus', 'tangente', 'exponentielle', 'logarithme'].includes(v.operation)) return v.arguments.every(n) ? 'n' : undefined;
        return undefined;
      default: {
        const t = this.typeDe(v, p);
        return t.genre === 'nombre' ? 'n' : t.genre === 'booleen' ? 'b' : undefined;
      }
    }
  }

  /** Le code C d'une valeur de type connu : un double ou un bool, sans valeur générique. */
  private natif(v: Valeur, p: Portee, sorte: Sorte): string {
    const ligne = ligneLocale(this.ligne);
    const n = (w: Valeur) => this.natif(w, p, 'n');
    if (this.sorte(v, p) !== sorte) return sorte === 'n' ? `h_en_double(${this.valeur(v, p)})` : `h_verite(${this.valeur(v, p)})`;
    if (v.type === 'champDonnee' && this.formeLieu(v.objet, p) !== undefined) {
      const k = this.formeLieu(v.objet, p)!;
      return `h_lire_f${k}(${this.lireLieu(v.objet, p)}, ${chaineC(camel(v.champ))})->${this.champForme(k, v.champ)!.c}`;
    }
    switch (v.type) {
      case 'nombre':
        return Number.isInteger(v.valeur) ? `${v.valeur}.0` : String(v.valeur);
      case 'booleen':
        return String(v.valeur);
      case 'test':
        return this.test(v.test, p);
      case 'lectureBroche':
        return this.lectureBroche(v, true);
      case 'valeurRos':
        return this.valeurRos(v, true);
      case 'variable': {
        const l = p.lien(v.nom)!;
        if (l.genre === 'n' || l.genre === 'b') return l.c;
        return sorte === 'n' ? `h_en_double(${this.lire(l)})` : `h_verite(${this.lire(l)})`;
      }
      case 'calcul':
        return `(${n(v.gauche)} ${v.operateur} ${n(v.droite)})`;
      case 'compte':
        return `h_nombre_de_n(${this.valeur(v.liste, p)}, ${ligne})`;
      case 'element': {
        // La position est le compteur entier d'une boucle : lue sans passer par un double.
        const lien = v.position.type === 'variable' && !p.renommes.has(v.position.nom) ? p.lien(v.position.nom) : undefined;
        const compteur = lien?.genre === 'n' ? p.compteurs.get(lien.c) : undefined;
        const vue = compteur && v.liste.type === 'variable' && !p.renommes.has(v.liste.nom) ? p.vues.get(p.lien(v.liste.nom)?.c ?? '') : undefined;
        if (compteur && vue) return `h_element_vue(${vue.valeurs}, ${vue.nombre}, ${compteur}, ${this.valeur(v.liste, p)}, ${ligne})`;
        if (compteur) return `h_element_k(${this.valeur(v.liste, p)}, ${compteur}, ${ligne})`;
        return `h_element_n(${this.valeur(v.liste, p)}, ${n(v.position)}, ${ligne})`;
      }
      case 'appel': {
        const r = this.appel(v, p);
        if (r.sorte === sorte) return r.code;
        return sorte === 'n' ? `h_en_double(${r.code})` : `h_verite(${r.code})`;
      }
      case 'operationNombre':
        if (v.operation === 'racine') return `h_racine_n(${n(v.valeur)}, ${ligne})`;
        return `h_${v.operation}_n(${n(v.valeur)}, ${n(v.diviseur!)}, ${ligne})`;
      case 'arrondi':
        return `h_arrondi_n(${n(v.valeur)}, ${v.chiffres ?? 0})`;
      case 'generaliste': {
        const a = v.arguments.map(n);
        const math: Record<string, [string, string]> = { valeurAbsolue: ['valeur absolue de', 'H_ABS'], arrondiInferieur: ['arrondi inferieur de', 'H_PLANCHER'], arrondiSuperieur: ['arrondi superieur de', 'H_PLAFOND'], sinus: ['sinus de', 'H_SINUS'], cosinus: ['cosinus de', 'H_COSINUS'], tangente: ['tangente de', 'H_TANGENTE'], exponentielle: ['exponentielle de', 'H_EXP'] };
        if (v.operation === 'pi') return '3.141592653589793';
        if (v.operation === 'aLaCle' && sorte === 'b') return `h_a_la_cle(${this.valeur(v.arguments[0]!, p)}, ${this.valeur(v.arguments[1]!, p)})`;
        if (v.operation === 'correspond' && sorte === 'b') return `h_correspond_motif(${this.valeur(v.arguments[0]!, p)}, ${this.valeur(v.arguments[1]!, p)})`;
        if (v.operation === 'puissance') return `h_puissance_n(${a[0]}, ${a[1]}, ${ligne})`;
        if (v.operation === 'logarithme') return `h_logarithme_n(${a[0]}, ${ligne})`;
        const m = math[v.operation];
        if (m) return `h_math_n(${chaineC(m[0])}, ${m[1]}, ${a[0]}, ${ligne})`;
        return `h_en_double(${this.valeur(v, p)})`;
      }
      default:
        return sorte === 'n' ? `h_en_double(${this.valeur(v, p)})` : `h_verite(${this.valeur(v, p)})`;
    }
  }

  /** L'appel d'une fonction du fichier : chaque valeur selon sa signature (double, bool ou valeur générique). */
  private appel(v: Extract<Valeur, { type: 'appel' }>, p: Portee): { code: string; sorte?: Sorte; forme?: number } {
    const f = this.fonctions.get(v.nom)!;
    const sig = this.signatures.get(v.nom)!;
    const formes = this.formes.parametres.get(v.nom);
    const forme = this.formes.retours.get(v.nom);
    const args = f.parametres.map((_, i) => {
      const a = v.arguments[i];
      const s = sig.params[i];
      // Un paramètre de forme reçoit un HF_k * emprunté : une fiche neuve est gardée par la zone jusqu'à la fin de l'instruction.
      const k = formes?.[i];
      if (k !== undefined) {
        if (!a) return 'NULL';
        const r = this.codeForme(a, p, k);
        if (!r.possede) return r.code;
        this.alloue = true;
        return `hf_zone_${k}(${r.code})`;
      }
      if (s) return a ? this.natif(a, p, s) : s === 'n' ? 'h_en_double(H_RIEN_V)' : 'false';
      return a ? this.valeur(a, p) : 'H_RIEN_V';
    });
    if (!sig.retour && forme === undefined) this.alloue = true;
    const nom = `${this.nomsFonctions.get(v.nom)}${this.versionDouble && this.rapides.has(v.nom) ? '_d' : ''}`;
    return { code: `${nom}(${args.join(', ')})`, ...(sig.retour ? { sorte: sig.retour } : {}), ...(forme !== undefined ? { forme } : {}) };
  }

  /** « lancer tache f(x) » : la tâche lancée (refusée en WebAssembly, qui n'a pas de fils d'exécution). */
  private lancement(fonction: string, arguments_: Valeur[], relances: number, ligne: number | undefined, p: Portee): string {
    if (this.wasm) return this.refuser('« lancer tache » n\'existe pas en WebAssembly, qui n\'a pas de fils d\'exécution : compilez sans --wasm.');
    const f = this.fonctions.get(fonction);
    if (!f || f.externe) return this.refuser(`« lancer tache » lance une fonction écrite dans le fichier ; « ${fonction} » n'en est pas une.`);
    const args = f.parametres.map((_, i) => (arguments_[i] ? this.valeur(arguments_[i]!, p) : 'H_RIEN_V'));
    return `h_lancer_tache(${chaineC(fonction)}, ${ligne ?? 0}, ${relances}, ${this.enveloppeTache(fonction)}, ${args.length}, ${this.tableau('HValeur', args)})`;
  }

  /** « lancer tache f(…) » : f appelée avec les valeurs gardées par la tâche. */
  private enveloppeTache(nom: string): string {
    const c = this.nomsFonctions.get(nom)!;
    if (!this.enveloppesTaches.has(nom)) {
      this.enveloppesTaches.add(nom);
      const f = this.fonctions.get(nom)!;
      this.prototypes.push(`static HValeur ${c}_tache(const HValeur *valeurs);`);
      this.tirees.push(`/* « lancer tache ${enCommentaire(nom)}(…) » : le corps de la tâche. */
static HValeur ${c}_tache(const HValeur *valeurs) {
  (void)valeurs;
  return ${this.appelEnValeur(nom, f.parametres.map((_, i) => `valeurs[${i}]`))};
}
`);
    }
    return `${c}_tache`;
  }

  /** L'appel d'une fonction avec des valeurs génériques, converties selon sa signature ; le résultat en valeur générique. */
  private appelEnValeur(nom: string, valeurs: string[]): string {
    if (this.formes.retours.has(nom) || this.formes.parametres.get(nom)?.some((k) => k !== undefined)) throw new Error(`cible C : « ${nom} » a une forme fixe, elle ne s'appelle pas en valeur.`);
    const sig = this.signatures.get(nom)!;
    const args = valeurs.map((v, i) => (sig.params[i] === 'n' ? `h_en_double(${v})` : sig.params[i] === 'b' ? `h_verite(${v})` : v));
    const appel = `${this.nomsFonctions.get(nom)}(${args.join(', ')})`;
    return sig.retour === 'n' ? `h_nombre(${appel})` : sig.retour === 'b' ? `h_booleen(${appel})` : appel;
  }

  private fonctionEnValeur(nom: string): string {
    const c = this.nomsFonctions.get(nom)!;
    if (!this.enveloppes.has(nom)) {
      this.enveloppes.add(nom);
      const f = this.fonctions.get(nom)!;
      const args = f.parametres.map((_, i) => `(nombre > ${i} ? valeurs[${i}] : H_RIEN_V)`);
      this.prototypes.push(`static HValeur ${c}_valeur(const HValeur *captures, int nombre, const HValeur *valeurs);`);
      this.tirees.push(`/* « ${enCommentaire(nom)} » passée comme valeur. */
static HValeur ${c}_valeur(const HValeur *captures, int nombre, const HValeur *valeurs) {
  (void)captures;
  (void)nombre;
  (void)valeurs;
  return ${this.appelEnValeur(nom, args)};
}
`);
    }
    return `h_fonction(${c}_valeur, ${chaineC(nom)}, 0, NULL)`;
  }

  private tableau(type: string, elements: string[]): string {
    return elements.length === 0 ? 'NULL' : `(${type}[]){${elements.join(', ')}}`;
  }

  /** Le texte d'un « {…} » sans format : comme le gabarit de JavaScript. */
  private partie(p: PartieVariable, p_: Portee): string {
    const habiller = (code: string): string | undefined => {
      let r: string | undefined;
      if (p.pluriel) r = `h_accorder(${code}, ${chaineC(p.pluriel)})`;
      else if (p.format === 'date') r = `h_formater_date(${code})`;
      else if (p.format === 'nombre') r = `h_formater_nombre(${code})`;
      else if (p.format === 'Ko' || p.format === 'Mo') r = `h_formater_taille(${code}, "${p.format}")`;
      else if (p.format === 'FC' || p.format === 'EUR' || p.format === 'USD') r = `h_formater_argent(${code}, "${p.format}")`;
      else if (p.format === 'depuis' || p.format === 'dateLongue' || p.format === 'lettres') {
        const mots = { depuis: '« depuis »', dateLongue: 'la date en toutes lettres', lettres: 'le nombre en lettres' };
        r = this.refuser(`${mots[p.format]} n'existe pas encore dans la cible C.`);
      }
      return r && p.majuscule ? `h_avec_majuscule(${r})` : r;
    };
    if (p.expression) {
      const code = this.valeur(p.expression, p_);
      return habiller(code) ?? `h_texte_calcul(${code})`;
    }
    const [premier, ...champs] = p.variable.split('.');
    const facultatif = champs.length > 0 && p_.facultatives.has(premier!);
    let code = this.variable(premier!, p_);
    for (const champ of champs) code = `${facultatif ? 'h_champ_facultatif' : 'h_champ'}(${code}, ${chaineC(camel(champ))})`;
    const habille = habiller(code);
    if (habille) return habille;
    if (facultatif) return `h_texte_calcul(${code})`;
    const type = p_.types.get(p.variable);
    if (type?.genre === 'booleen') return `h_texte_booleen(${code})`;
    if (type?.genre === 'liste') return `h_texte_liste(${code})`;
    return `h_en_texte(${code})`;
  }

  valeur(v: Valeur, p: Portee): string {
    const x = (w: Valeur) => this.valeur(w, p);
    // Ce qui ne met rien dans la zone : une variable, un nombre, une lecture (gardée par son conteneur), une comparaison.
    if (!['variable', 'nombre', 'booleen', 'rien', 'champDonnee', 'element', 'compte', 'test', 'appel', 'texte', 'calcul', 'operationNombre', 'arrondi', 'generaliste'].includes(v.type)) this.alloue = true;
    // Un calcul de type connu : écrit en double ou en bool, puis rendu en valeur générique.
    if (['calcul', 'operationNombre', 'arrondi', 'generaliste'].includes(v.type)) {
      const s = this.sorte(v, p);
      if (s) return s === 'n' ? `h_nombre(${this.natif(v, p, 'n')})` : `h_booleen(${this.natif(v, p, 'b')})`;
      this.alloue = true;
    }
    switch (v.type) {
      case 'texte': {
        const parties = v.parties;
        const litteral = (texte: string) => {
          const chaine = chaineC(texte);
          if (!texte.includes('\0')) return `h_texte(${chaine})`;
          this.alloue = true;
          return `h_texte_n(${chaine}, sizeof ${chaine} - 1)`;
        };
        if (parties.every((q) => 'texte' in q)) return litteral(parties.map((q) => q.texte).join(''));
        this.alloue = true;
        const morceaux = parties.map((q) => ('texte' in q ? litteral(q.texte) : this.partie(q, p)));
        return `h_assembler(${morceaux.length}, ${this.tableau('HValeur', morceaux)})`;
      }
      case 'nombre':
        return nombreC(v.valeur);
      case 'booleen':
        return `h_booleen(${v.valeur})`;
      case 'rien':
        return 'H_RIEN_V';
      case 'canalVide':
        return 'h_canal()';
      // L'embarqué : « tension de sonde », « bouton est appuye », « liste de nombres de 60 au plus ».
      case 'lectureBroche':
        return this.lectureBroche(v, false);
      case 'valeurRos':
        return this.valeurRos(v, false);
      case 'listeBornee':
        return `h_liste_bornee(${v.borne})`;
      // « meteo.temperature() » : l'appareil en cours, puis la fonction de son pilote.
      case 'appelPilote':
        return this.appelPilote(v, p);
      // « lire 6 octets de capteurs a 0x76 au registre 0xF7 », « lire une ligne de gps », « echanger … avec ecran ».
      case 'lectureBus': {
        const b = v.bus === undefined ? -1 : carteEnCours?.bus.get(v.bus);
        if (b === undefined) return this.refuser(`le bus « ${v.bus} » n'existe que dans un micrologiciel (--cible carte).`);
        if (v.operation === 'lireLigne') return `hc_bus_ligne(${b})`;
        if (v.operation === 'echanger') return `hc_bus_echanger(${b}, ${x(v.valeur!)})`;
        return `hc_bus_lire(${b}, ${v.adresse ? x(v.adresse) : 'H_RIEN_V'}, ${v.registre ? x(v.registre) : 'H_RIEN_V'}, ${x(v.nombre!)})`;
      }
      // « lancer tache f(x) dans t » : la tâche lancée est la valeur de t ; « recevoir v depuis m » : la valeur reçue.
      case 'tacheLancee':
        return this.lancement(v.fonction, v.arguments, v.relances, v.ligne, p);
      // « … sur la carte graphique » : sur le processeur, en précision simple (execution-carte.ts).
      case 'gpu':
        if (v.operation === 'somme') return `h_carte_somme(${x(v.liste!)})`;
        if (v.operation === 'produitMatrices') return `h_carte_produit(${x(v.gauche!)}, ${x(v.droite!)})`;
        return `h_carte_transformer(${x(v.liste!)}, ${this.noyauC(v)})`;
      case 'reception':
        return `h_recevoir(${x(v.canal)})`;
      case 'liste':
        return `h_liste(${v.elements.length}, ${this.tableau('HValeur', v.elements.map(x))})`;
      case 'variable':
        return this.variable(v.nom, p);
      case 'calcul': {
        const f = { '+': 'h_plus', '-': 'h_moins', '*': 'h_fois', '/': 'h_divise' }[v.operateur];
        return `${f}(${x(v.gauche)}, ${x(v.droite)})`;
      }
      case 'compte':
        return `h_nombre_de(${x(v.liste)})`;
      case 'fiche': {
        if (v.champs.length === 0) return 'h_fiche(0, NULL)';
        // Sur la carte, plusieurs tâches peuvent construire la même fiche en parallèle.
        // h_fiche résout les clés dans la table des textes, déjà protégée par un verrou.
        if (carteEnCours) {
          const champs = v.champs.map((c) => `{ .nom = ${chaineC(camel(c.nom))}, .valeur = ${x(c.valeur)} }`);
          return `h_fiche(${champs.length}, ${this.tableau('const HChamp', champs)})`;
        }
        // Les clés de la fiche, gardées dans une table à côté : trouvées une fois, au premier passage.
        const cles = `cles_${++this.compteur}`;
        this.statiques.push(`static HCle ${cles}[] = {${v.champs.map((c) => `{${chaineC(camel(c.nom))}, NULL}`).join(', ')}};`);
        return `h_fiche_cles(${v.champs.length}, ${cles}, ${this.tableau('HValeur', v.champs.map((c) => x(c.valeur)))})`;
      }
      case 'appel': {
        const args = v.valeur ? v.arguments.map(x) : [];
        if (v.valeur) {
          this.alloue = true;
          return `h_appeler(${chaineC(v.nom)}, ${this.variable(v.nom, p)}, ${args.length}, ${this.tableau('HValeur', args)})`;
        }
        if (!this.fonctions.has(v.nom)) return this.refuser(`la fonction « ${v.nom} » n'est pas dans ce fichier : la cible C ne traduit que les fonctions du fichier.`);
        const r = this.appel(v, p);
        // Une fiche à forme fixe rendue là où une valeur générique est attendue : convertie, puis rendue.
        if (r.forme !== undefined) {
          this.alloue = true;
          return `hf_rendue_${r.forme}(${r.code})`;
        }
        return r.sorte === 'n' ? `h_nombre(${r.code})` : r.sorte === 'b' ? `h_booleen(${r.code})` : r.code;
      }
      case 'fonctionNommee':
        if (!this.fonctions.has(v.nom)) return this.refuser(`la fonction « ${v.nom} » n'est pas dans ce fichier.`);
        return this.fonctionEnValeur(v.nom);
      case 'fonctionAnonyme':
        return this.fonctionSansNom(v, p);
      case 'systeme': {
        const f = { fichiers: 'h_fichiers_du_dossier', existe: 'h_fichier_existe', environnement: 'h_environnement', lignes: 'h_lignes_du_fichier' }[v.operation];
        return `${f}(${x(v.argument)})`;
      }
      case 'listeAvecFonction': {
        const l = x(v.liste);
        const f = x(v.fonction);
        if (v.operation === 'transformer') return v.parallele ? `h_transformer_parallele(${l}, ${f})` : `h_transformer(${l}, ${f})`;
        if (v.operation === 'filtrer') return v.parallele ? `h_filtrer_parallele(${l}, ${f})` : `h_filtrer(${l}, ${f})`;
        if (v.operation === 'trier') return `h_trier_avec(${l}, ${f}, ${Boolean(v.decroissant)})`;
        return `h_cumuler(${l}, ${f}, ${v.depart ? x(v.depart) : 'H_RIEN_V'})`;
      }
      case 'agregat':
        return `h_${v.operation}(${x(v.liste)})`;
      case 'arrondi':
        return `h_arrondi(${x(v.valeur)}, ${v.chiffres ?? 0})`;
      case 'hasard':
        return `h_hasard(${x(v.minimum)}, ${x(v.maximum)})`;
      case 'intervalle':
        return `h_intervalle(${x(v.debut)}, ${x(v.fin)})`;
      case 'dateDuJour':
        return v.maintenant ? 'h_maintenant()' : 'h_date_du_jour()';
      case 'dateDecalee':
        return `h_decaler_date(${x(v.date)}, ${x(v.nombre)}, ${v.signe}, "${v.unite}")`;
      case 'joursEntre':
        return `h_jours_entre(${x(v.debut)}, ${x(v.fin)})`;
      case 'champs':
        return `h_champs(${x(v.liste)}, ${chaineC(camel(v.champ))})`;
      case 'filtre': {
        const [test, captures] = this.dont(v.test, v.champs, p);
        return `h_filtrer_dont(${x(v.liste)}, ${test}, ${captures})`;
      }
      case 'premier':
        if (v.liste.type === 'filtre') {
          const [test, captures] = this.dont(v.liste.test, v.liste.champs, p);
          return `h_premier_dont(${x(v.liste.liste)}, ${test}, ${captures})`;
        }
        return `h_premier(${x(v.liste)})`;
      case 'test':
        return `h_booleen(${this.test(v.test, p)})`;
      case 'choix':
        return `(${this.test(v.test, p)} ? ${x(v.alors)} : ${x(v.sinon)})`;
      case 'tri':
        if (v.champ !== undefined) return `h_trier_par(${x(v.liste)}, ${chaineC(camel(v.champ))}, ${v.genre === 'texte'}, ${v.decroissant})`;
        return v.genre === 'nombre' ? `h_trier_nombres(${x(v.liste)}, ${v.decroissant})` : `h_trier_textes(${x(v.liste)}, ${v.decroissant})`;
      case 'groupement':
        return `h_grouper(${x(v.liste)}, ${chaineC(camel(v.champ))})`;
      case 'operationTexte':
        return `h_${v.operation}(${x(v.valeur)})`;
      case 'remplacement':
        return `h_remplacer(${x(v.cherche)}, ${x(v.remplace)}, ${x(v.dans)})`;
      case 'premiers':
        return `h_premiers(${x(v.nombre)}, ${x(v.liste)})`;
      case 'element':
        return `h_element(${x(v.position)}, ${x(v.liste)})`;
      case 'listeRepetee':
        return `h_liste_repetee(${x(v.nombre)}, ${x(v.valeur)})`;
      case 'operationNombre':
        if (v.operation === 'racine') return `h_racine(${x(v.valeur)})`;
        return `h_${v.operation}(${x(v.valeur)}, ${x(v.diviseur!)})`;
      case 'generaliste':
        return this.generaliste(v, p);
      case 'champDonnee': {
        const facultatif = v.objet.type === 'variable' && p.facultatives.has(v.objet.nom);
        const k = facultatif ? undefined : this.formeLieu(v.objet, p);
        const champ = k === undefined ? undefined : this.champForme(k, v.champ);
        if (k !== undefined && champ) {
          const code = `h_lire_f${k}(${this.lireLieu(v.objet, p)}, ${chaineC(camel(v.champ))})->${champ.c}`;
          if (champ.sorte === 'n') return `h_nombre(${code})`;
          if (champ.sorte === 'b') return `h_booleen(${code})`;
          this.alloue = true;
          return `hf_valeur_${champ.forme}(${code})`;
        }
        return `${facultatif ? 'h_champ_facultatif' : 'h_champ'}(${x(v.objet)}, ${chaineC(camel(v.champ))})`;
      }
      // Les tableaux de données : DuckDB, par humalis-tableaux.c (tableaux-c.ts).
      case 'tableau':
      case 'lectureTableau': {
        if (this.wasm || carteEnCours) return this.refuser('les tableaux de données demandent DuckDB, dans un programme natif : compilez avec --cible programme --natif, sans --wasm.');
        this.alloue = true;
        const outils = { x, statique: (d: string) => this.statiques.push(d), numero: () => ++this.compteur, tableau: (t: string, e: string[]) => this.tableau(t, e) };
        return v.type === 'tableau' ? tableauC(v.noeud, outils) : lectureTableauC(v.lecture, v.tableau, outils);
      }
      // L'optimisation mathématique : HiGHS (MIT) et OR-Tools (Apache 2.0) (optim-c.ts).
      case 'optimiser':
      case 'fichierModele':
      case 'tournees':
      case 'emploiDuTemps':
      case 'affecter': {
        if (this.wasm || carteEnCours) return this.refuser('l’optimisation demande un programme natif : compilez avec --cible programme --natif, sans --wasm.');
        this.alloue = true;
        if (v.type === 'fichierModele') return fichierModeleC(v, x);
        if (v.type === 'tournees') return tourneesC(v, x);
        let porteeCourante = p;
        const outilsOptim = {
          x: (val: Valeur) => this.valeur(val, porteeCourante),
          statique: (d: string) => this.statiques.push(d),
          numero: () => ++this.compteur,
          capturesDisponibles: () => [...new Set(p.niveaux.flatMap((m) => [...m.keys()]))],
          exprCapture: (nom: string) => this.valeur({ type: 'variable', nom }, p),
          avecPortee: <T>(noms: Map<string, string>, fn: () => T) => {
            const sauve = porteeCourante;
            const temp = new Portee(new Set(this.nomsFonctions.values()));
            for (const [nom, c] of noms) temp.lier(nom, { c, genre: 'recu' });
            porteeCourante = temp;
            try {
              return fn();
            } finally {
              porteeCourante = sauve;
            }
          },
        };
        if (v.type === 'emploiDuTemps') return emploiDuTempsC(v, outilsOptim);
        if (v.type === 'affecter') return affecterC(v, outilsOptim);
        return optimiserC(v, outilsOptim);
      }
      case 'symbolique': {
        if (this.wasm || carteEnCours) return this.refuser('le calcul symbolique demande un programme natif : compilez avec --cible programme --natif, sans --wasm.');
        return symboliqueC(v, (val) => this.valeur(val, p));
      }
      default:
        return this.refuser(`${NOMS_VALEURS[v.type] ?? `« ${v.type} »`} n'existe pas encore dans la cible C (il n'a de sens que dans une page ou une application).`);
    }
  }

  private generaliste(v: Extract<Valeur, { type: 'generaliste' }>, p: Portee): string {
    if (this.wasm && ['heureLocale', 'heureDansFuseau', 'dateEtHeure', 'fuseauHoraire'].includes(v.operation)) {
      return this.refuser('les fuseaux horaires demandent un système POSIX : compilez sans --wasm sur un système compatible.');
    }
    if ((this.wasm || carteEnCours) && estGzip(v.operation)) {
      return this.refuser('gzip demande zlib dans un programme natif : compilez avec --cible programme --natif, sans --wasm.');
    }
    if (this.wasm && estOperationPersistance(v.operation)) {
      return this.refuser('les parties et succès locaux en C demandent un programme natif : compilez sans --wasm.');
    }
    if (carteEnCours && estOperationPersistance(v.operation)) {
      return this.refuser('les sauvegardes de partie et les succès vont dans un dossier de sauvegardes, qu\'une carte n\'a pas : gardez l\'état dans une variable « avec memorisee ».');
    }
    const a = v.arguments.map((w) => this.valeur(w, p));
    if (estOperationPersistance(v.operation)) {
      const noms = {
        enregistrerPartie: 'enregistrer_partie', lirePartie: 'lire_partie', supprimerPartie: 'supprimer_partie',
        versionPartie: 'version_partie', partieExiste: 'partie_existe', partiesSauvegardees: 'parties_sauvegardees',
        declarerSucces: 'declarer_succes', debloquerSucces: 'debloquer_succes', succesEstDebloque: 'succes_est_debloque', succesDebloques: 'succes_debloques',
      };
      return `h_${noms[v.operation]}(${a.join(', ')})`;
    }
    const math = (mot: string, f: string) => `h_math(${chaineC(mot)}, ${f}, ${a[0]})`;
    switch (v.operation) {
      case 'decouper': return `h_decouper(${a[0]}, ${a[1]})`;
      case 'joindre': return `h_joindre(${a[0]}, ${a[1] ?? 'H_RIEN_V'})`;
      case 'caracteres': return `h_caracteres(${a[0]}, ${a[1]}, ${a[2] ?? 'H_RIEN_V'}, ${a.length < 3})`;
      case 'place': return `h_place(${a[0]}, ${a[1]})`;
      case 'sansEspaces': return `h_sans_espaces(${a[0]})`;
      case 'enDecimal': return `h_en_decimal(${a[0]})`;
      case 'decimalDuServeur': return `h_decimal_du_serveur(${a[0]}, h_verite(${a[1] ?? 'H_RIEN_V'}))`;
      case 'octetsDuServeur': return `h_octets_du_serveur(${a[0]}, h_verite(${a[1] ?? 'H_RIEN_V'}))`;
      case 'trierDecimaux': return `h_trier_decimaux(${a[0]}, h_verite(${a[1]}))`;
      case 'agregatDecimal': return `h_agregat_decimal(${a[0]}, ${a[1]})`;
      case 'comparerOctets': return `h_comparer_octets(${a[0]}, ${a[1]})`;
      case 'additionDecimale': return `h_addition_decimale(${a[0]}, ${a[1]})`;
      case 'soustractionDecimale': return `h_soustraction_decimale(${a[0]}, ${a[1]})`;
      case 'produitDecimal': return `h_produit_decimal(${a[0]}, ${a[1]})`;
      case 'divisionDecimale': return `h_division_decimale(${a[0]}, ${a[1]})`;
      case 'comparerDecimaux': return `h_comparer_decimaux(${a[0]}, ${a[1]})`;
      case 'formaterDecimal': return `h_formater_decimal(${a[0]}, ${a[1] ?? 'H_RIEN_V'})`;
      case 'octetsDe': return `h_octets_de(${a[0]})`;
      case 'texteDesOctets': return `h_texte_des_octets(${a[0]})`;
      case 'compterOctets': return `h_compter_octets(${a[0]})`;
      case 'elementOctets': return `h_element_octets(${a[0]}, ${a[1]})`;
      case 'enNombre': return `h_en_nombre(${a[0]})`;
      case 'lireXml': return `h_lire_xml(${a.join(', ')})`;
      case 'creerXml': return `h_creer_xml(${a.join(', ')})`;
      case 'nomXml': return `h_nom_xml(${a.join(', ')})`;
      case 'texteXml': return `h_texte_xml(${a.join(', ')})`;
      case 'enfantsXml': return `h_enfants_xml(${a.join(', ')})`;
      case 'enfantsXmlNom': return `h_enfants_xml_nom(${a.join(', ')})`;
      case 'premierEnfantXml': return `h_premier_enfant_xml(${a.join(', ')})`;
      case 'attributXml': return `h_attribut_xml(${a.join(', ')})`;
      case 'aAttributXml': return `h_a_attribut_xml(${a.join(', ')})`;
      case 'ajouterXml': return `h_ajouter_xml(${a.join(', ')})`;
      case 'enXml': return `h_en_xml(${a.join(', ')})`;
      case 'compresserOctets': return `h_compresser_octets(${a.join(', ')})`;
      case 'decompresserOctets': return `h_decompresser_octets(${a.join(', ')})`;
      case 'lireJson': return `h_lire_json(${a[0]})`;
      case 'enJson': return `h_en_json(${a[0]})`;
      case 'dictionnaireVide': return 'h_dictionnaire_vide()';
      case 'valeurDans': return `h_valeur_dans(${a[0]}, ${a[1]})`;
      case 'cles': return `h_cles(${a[0]})`;
      case 'aLaCle': return `h_booleen(h_a_la_cle(${a[0]}, ${a[1]}))`;
      case 'correspond': return `h_booleen(h_correspond_motif(${a[0]}, ${a[1]}))`;
      case 'trouverMotif': return `h_trouver_motif(${a[0]}, ${a[1]})`;
      case 'remplacerMotif': return `h_remplacer_motif(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'puissance': return `h_puissance(${a[0]}, ${a[1]})`;
      case 'valeurAbsolue': return math('valeur absolue de', 'H_ABS');
      case 'arrondiInferieur': return math('arrondi inferieur de', 'H_PLANCHER');
      case 'arrondiSuperieur': return math('arrondi superieur de', 'H_PLAFOND');
      case 'sinus': return math('sinus de', 'H_SINUS');
      case 'cosinus': return math('cosinus de', 'H_COSINUS');
      case 'tangente': return math('tangente de', 'H_TANGENTE');
      case 'exponentielle': return math('exponentielle de', 'H_EXP');
      case 'logarithme': return `h_logarithme(${a[0]})`;
      case 'pi': return 'h_pi()';
      case 'hasardGraine': return `h_hasard_graine(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'fuseauHoraire': return 'h_fuseau_horaire()';
      case 'heureLocale': return `h_heure_fuseau(${a[0]}, H_RIEN_V, false)`;
      case 'heureDansFuseau': return `h_heure_fuseau(${a[0]}, ${a[1]}, true)`;
      case 'dateEtHeure': return `h_date_et_heure(${a[0]}, ${a[1]})`;
      case 'annee': return `h_partie_date(${a[0]}, 0)`;
      case 'mois': return `h_partie_date(${a[0]}, 1)`;
      case 'jourDuMois': return `h_partie_date(${a[0]}, 2)`;
      case 'jourDeLaSemaine': return `h_jour_de_la_semaine(${a[0]})`;
      case 'ensembleVide': return 'h_liste(0, NULL)';
      case 'ensembleDe': return `h_ensemble_de(${a[0]}, "ensemble de")`;
      case 'sansDoublons': return `h_ensemble_de(${a[0]}, "sans doublons de")`;
      case 'union': return `h_union(${a[0]}, ${a[1]})`;
      case 'intersection': return `h_intersection(${a[0]}, ${a[1]})`;
      case 'difference': return `h_difference(${a[0]}, ${a[1]})`;
      case 'mediane': return `h_mediane(${a[0]})`;
      case 'ecartType': return `h_ecart_type(${a[0]})`;
      case 'variance': return `h_variance(${a[0]})`;
      case 'ecartTypeEchantillon': return `h_ecart_type_echantillon(${a[0]})`;
      case 'quantile': return `h_quantile(${a[0]}, ${a[1]})`;
      case 'covariance': return `h_covariance(${a[0]}, ${a[1]})`;
      case 'correlation': return `h_correlation(${a[0]}, ${a[1]})`;
      case 'regressionLineaire': return `h_regression_lineaire(${a[0]}, ${a[1]})`;
      case 'testStudent': return `h_test_student(${a[0]}, ${a[1]})`;
      case 'transformeeFourier': return `h_transformee_fourier(${a[0]})`;
      case 'spectre': return `h_spectre(${a[0]})`;
      case 'transformeeInverseFourier': return `h_transformee_inverse_fourier(${a[0]})`;
      case 'resoudreEdo': return `h_resoudre_edo(${a[0]}, ${a[1]}, ${a[2]}, ${a[3]}, ${a[4]}, ${a[5]})`;
      case 'inverse': return `h_inverse(${a[0]})`;
      case 'tranche': return `h_tranche(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'etBinaire': return `h_et_binaire(${a[0]}, ${a[1]})`;
      case 'ouBinaire': return `h_ou_binaire(${a[0]}, ${a[1]})`;
      case 'ouExclusif': return `h_ou_exclusif(${a[0]}, ${a[1]})`;
      case 'nonBinaire': return `h_non_binaire(${a[0]})`;
      case 'decalageGauche': return `h_decalage_gauche(${a[0]}, ${a[1]})`;
      case 'decalageDroite': return `h_decalage_droite(${a[0]}, ${a[1]})`;
      case 'bit': return `h_bit(${a[0]}, ${a[1]})`;
      case 'entierDeOctets': return `h_entier_de_octets(${a[0]}, ${a[1]}, ${a[2]}, ${a[3]}, ${a[4]})`;
      case 'empreinte': return `h_empreinte(${a[0]})`;
      case 'identifiantUnique': return 'h_identifiant_unique()';
      case 'enBase64': return `h_en_base64(${a[0]})`;
      case 'enHexadecimal': return `h_en_hexadecimal(${a[0]})`;
      case 'depuisBase64': return `h_depuis_base64(${a[0]})`;
      // Les matrices.
      case 'matrice': return `h_matrice(${a[0]})`;
      case 'produitMatrices': return `h_produit_matrices(${a[0]}, ${a[1]})`;
      case 'additionMatrices': return `h_addition_matrices(${a[0]}, ${a[1]})`;
      case 'soustractionMatrices': return `h_soustraction_matrices(${a[0]}, ${a[1]})`;
      case 'echelleMatrice': return `h_echelle_matrice(${a[0]}, ${a[1]})`;
      case 'transposee': return `h_transposee(${a[0]})`;
      case 'determinant': return `h_determinant(${a[0]})`;
      case 'inverseMatrice': return `h_inverse_matrice(${a[0]})`;
      case 'identite': return `h_identite(${a[0]})`;
      case 'produitScalaire': return `h_produit_scalaire(${a[0]}, ${a[1]})`;
      case 'elementMatrice': return `h_element_matrice(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'resoudreSysteme': return `h_resoudre_systeme(${a[0]}, ${a[1]})`;
      case 'valeursPropres': return `h_valeurs_propres(${a[0]})`;
      case 'vecteursPropres': return `h_vecteurs_propres(${a[0]})`;
      case 'decompositionLu': return `h_decomposition_lu(${a[0]})`;
      case 'decompositionQr': return `h_decomposition_qr(${a[0]})`;
      case 'decompositionCholesky': return `h_decomposition_cholesky(${a[0]})`;
      case 'decompositionSvd': return `h_decomposition_svd(${a[0]})`;
      // La vision : enveloppe C autour d'OpenCV 5.1.0.
      case 'visionGris': return `h_vision_gris(${a[0]})`;
      case 'visionRedimensionner': return `h_vision_redimensionner(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'visionFlou': return `h_vision_flou(${a[0]}, ${a[1]})`;
      case 'visionBords': return `h_vision_bords(${a[0]})`;
      case 'visionTaches': return `h_vision_taches(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'visionLignes': return `h_vision_lignes(${a[0]})`;
      case 'visionCodesQr': return `h_vision_codes_qr(${a[0]})`;
      case 'visionPixel': return `h_vision_pixel(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'visionLargeur': return `h_vision_largeur(${a[0]})`;
      case 'visionHauteur': return `h_vision_hauteur(${a[0]})`;
      case 'visionMarqueurs': return `h_vision_marqueurs(${a[0]})`;
      case 'visionObjets': return `h_vision_objets(${a[0]}, ${a[1]})`;
      case 'visionMouvement': return `h_vision_mouvement(${a[0]}, ${a[1]})`;
      case 'plusGrandeDe': return `h_plus_grande_de(${a[0]})`;
      default:
        return this.refuser(`${NOMS_GENERALISTE_REFUSES[v.operation] ?? `« ${v.operation} »`} n'existe pas encore dans la cible C.`);
    }
  }

  /** Les variables qu'une fonction tirée emporte : leurs valeurs, passées dans `captures`. */
  private captures(lus: Set<string>, p: Portee): { noms: string[]; valeurs: string[] } {
    const noms: string[] = [];
    const valeurs: string[] = [];
    for (const nom of lus) {
      if (p.renommes.has(nom)) continue;
      const l = p.lien(nom);
      if (l === undefined) continue;
      noms.push(nom);
      valeurs.push(this.lire(l));
    }
    return { noms, valeurs };
  }

  /** Une portée neuve pour une fonction tirée : ses captures, puis ses paramètres. */
  private porteeTiree(p: Portee, captures: string[]): { portee: Portee; tete: string[] } {
    const portee = new Portee(new Set(this.nomsFonctions.values()));
    for (const [k, t] of p.types) portee.types.set(k, t);
    for (const f of p.facultatives) portee.facultatives.add(f);
    const tete: string[] = [];
    captures.forEach((nom, i) => {
      const c = portee.nomLibre(nom);
      portee.lier(nom, { c, genre: 'case' });
      tete.push(`  const HValeur *${c} = &captures[${i}];`);
    });
    return { portee, tete };
  }

  /** « (n donne n * 2) » : une fonction C tirée de l'expression ; les variables lues y sont emportées par valeur. */
  private fonctionSansNom(v: Extract<Valeur, { type: 'fonctionAnonyme' }>, p: Portee): string {
    const lus = new Set<string>();
    nomsLus(v.corps, lus, new Set(v.parametres.map((q) => q.nom)));
    const { noms, valeurs } = this.captures(lus, p);
    const { portee, tete } = this.porteeTiree(p, noms);
    const nom = this.nouveauNom('sans_nom');
    v.parametres.forEach((q, i) => {
      const c = portee.nomLibre(q.nom);
      portee.lier(q.nom, { c, genre: 'case' });
      portee.types.set(q.nom, q.type);
      tete.push(`  const HValeur *${c} = nombre > ${i} ? &valeurs[${i}] : &H_RIEN_V;`);
    });
    const corps = this.valeur(v.corps, portee);
    const utiles = tete.filter((t) => nomme(corps, /const HValeur \*(\w+)/.exec(t)![1]!));
    tete.length = 0;
    tete.push(...utiles);
    this.prototypes.push(`static HValeur ${nom}(const HValeur *captures, int nombre, const HValeur *valeurs);`);
    this.tirees.push(`/* (${enCommentaire(v.parametres.map((q) => q.nom).join(' et '))} donne …), ligne ${ligneLocale(this.ligne)} */
static HValeur ${nom}(const HValeur *captures, int nombre, const HValeur *valeurs) {
  (void)captures;
  (void)nombre;
  (void)valeurs;
${tete.join('\n')}${tete.length ? '\n' : ''}  return ${corps};
}
`);
    return `h_fonction(${nom}, "", ${valeurs.length}, ${this.tableau('HValeur', valeurs)})`;
  }

  /** « produits dont prix est inferieur a 10 » : la condition, tirée en une fonction C lue sur chaque élément. */
  private dont(test: Test, champs: string[], p: Portee): [string, string] {
    const lus = new Set<string>();
    nomsLus({ type: 'test', test }, lus);
    // Un champ qui porte le nom d'une variable : à droite d'une comparaison, c'est la variable (comme en JavaScript).
    const { noms, valeurs } = this.captures(lus, p);
    const { portee, tete } = this.porteeTiree(p, noms);
    const nom = this.nouveauNom('dont');
    const ambigus = new Set(champs.filter((c) => p.lien(c) !== undefined));
    const tous = new Map(champs.map((c): [string, string] => [c, `h_champ(element, ${chaineC(camel(c))})`]));
    const condition = this.test(test, portee, tous, ambigus);
    this.prototypes.push(`static bool ${nom}(HValeur element, const HValeur *captures);`);
    this.tirees.push(`/* « dont … », ligne ${ligneLocale(this.ligne)} */
static bool ${nom}(HValeur element, const HValeur *captures) {
  (void)captures;
${tete.join('\n')}${tete.length ? '\n' : ''}  return ${condition};
}
`);
    return [nom, this.tableau('HValeur', valeurs)];
  }

  /** Une condition C (un bool). Dans un « dont », `champs` lit les champs de l'élément. */
  test(t: Test, p: Portee, champs?: Map<string, string>, ambigus?: Set<string>): string {
    if (estCombine(t)) return `(${this.test(t.gauche, p, champs, ambigus)} ${t.operateur === 'et' ? '&&' : '||'} ${this.test(t.droite, p, champs, ambigus)})`;
    if (t.negation) return `!(${this.test({ ...t, negation: false }, p, champs, ambigus)})`;
    const avec = <T,>(renommes: Map<string, string> | undefined, faire: () => T): T => {
      const avant = p.renommes;
      if (renommes) p.renommes = renommes;
      try {
        return faire();
      } finally {
        p.renommes = avant;
      }
    };
    const droiteChamps = champs && ambigus?.size ? new Map([...champs].filter(([nom]) => !ambigus.has(nom))) : champs;
    // « noeud.gauche est rien » sur une fiche à forme fixe : un pointeur nul.
    if (!champs && (t.operateur === 'rien' || ((t.operateur === 'egal' || t.operateur === 'different') && t.droite?.type === 'rien')) && this.formeLieu(t.gauche, p) !== undefined) {
      return `(${this.lireLieu(t.gauche, p)} ${t.operateur === 'different' ? '!=' : '=='} NULL)`;
    }
    // Deux nombres, deux booléens : une comparaison C, sans valeur générique.
    const operateursC: Partial<Record<string, string>> = { egal: '==', different: '!=', inferieur: '<', superieur: '>', inferieurOuEgal: '<=', superieurOuEgal: '>=' };
    const sg = avec(champs, () => this.sorte(t.gauche, p));
    const sd = t.droite ? avec(droiteChamps, () => this.sorte(t.droite!, p)) : undefined;
    const op = operateursC[t.operateur];
    if (op && sg && sg === sd && (sg === 'n' || t.operateur === 'egal' || t.operateur === 'different')) {
      return `(${avec(champs, () => this.natif(t.gauche, p, sg))} ${op} ${avec(droiteChamps, () => this.natif(t.droite!, p, sg))})`;
    }
    if ((t.operateur === 'vrai' || t.operateur === 'faux') && sg === 'b') return `${t.operateur === 'faux' ? '!' : ''}(${avec(champs, () => this.natif(t.gauche, p, 'b'))})`;
    if (['dans', 'contient', 'commencePar', 'finitPar'].includes(t.operateur)) this.alloue = true;
    const gauche = avec(champs, () => this.valeur(t.gauche, p));
    const droite = () => avec(droiteChamps, () => this.valeur(t.droite!, p));
    const booleen = avec(champs, () => this.typeDe(t.gauche, p)).genre === 'booleen';
    switch (t.operateur) {
      case 'dans': return `h_dans(${gauche}, ${droite()})`;
      case 'vide': return `h_est_vide(${gauche})`;
      case 'vrai': return booleen ? `h_verite(${gauche})` : `h_est_vrai(${gauche})`;
      case 'faux': return booleen ? `!h_verite(${gauche})` : `h_est_faux(${gauche})`;
      case 'rien': return `h_est_rien(${gauche})`;
      case 'contient': return `h_contient(${gauche}, ${droite()})`;
      case 'commencePar': return `h_commence_par(${gauche}, ${droite()})`;
      case 'finitPar': return `h_finit_par(${gauche}, ${droite()})`;
      case 'egal': return `h_egal(${gauche}, ${droite()})`;
      case 'different': return `!h_egal(${gauche}, ${droite()})`;
      case 'inferieur': return `h_inferieur(${gauche}, ${droite()})`;
      case 'superieur': return `h_superieur(${gauche}, ${droite()})`;
      case 'inferieurOuEgal': return `h_inferieur_ou_egal(${gauche}, ${droite()})`;
      case 'superieurOuEgal': return `h_superieur_ou_egal(${gauche}, ${droite()})`;
    }
  }

  // ─── Les actions ──────────────────────────────────────────────────────

  /** Une case pour la variable remplie par une action (« lire le fichier … dans contenu ») : celle qui existe, sinon une neuve. */
  private cible(nom: string, p: Portee): string {
    const c = p.trouver(nom);
    if (c !== undefined) return c;
    p.types.set(nom, { genre: 'texte' });
    return p.declarer(nom, 'h_texte("")');
  }

  /** Sortir des essais ouverts depuis `depuis` (avant « rendre », « arreter », « passer au suivant »). */
  private sortirDesEssais(p: Portee, depuis: number): string {
    return p.essais.slice(depuis).reverse().map((e) => `h_essai_sortir(&${e}); `).join('');
  }

  actions(actions: Action[], p: Portee, l: string[], retrait: string, retourEntier?: string): void {
    for (const a of actions) {
      const debut = l.length;
      this.action(a, p, l, retrait, retourEntier);
      // Le repère de la ligne Humalis (compile seulement) : il devient « #line » pour lldb et gdb (lignes-humalis.ts).
      const repere = repereLigne(a.ligne ?? this.ligne);
      if (repere && debut < l.length) l[debut] = l[debut]!.replace(/^(\s*)/, `$1${repere}`);
    }
  }

  /** « h_ligne = 12; » devant une instruction qui peut lever une erreur sans recevoir la ligne. */
  private poserLigne(code: string): string {
    if (!peutLever(code)) return '';
    this.ligneTouchee = true;
    return `h_ligne = ${ligneLocale(this.ligne)}; `;
  }

  /** Une condition : ses valeurs intermédiaires libérées si elle en a (H_TEST), sinon telle quelle. */
  private condition(calcul: () => string): string {
    this.alloue = false;
    const code = calcul();
    const alloue = this.alloue;
    this.alloueFonction ||= alloue;
    if (alloue && !this.sansCadre) return `(H_TEST(cadre, ${code}))`;
    // « (n == 0.0) » est déjà entre parenthèses : pas de deuxième paire (clang le signale).
    const nu = code.replace(/"(?:[^"\\]|\\.)*"/g, '""');
    let profondeur = 0;
    let enveloppe = nu.startsWith('(') && nu.endsWith(')');
    for (let i = 0; enveloppe && i < nu.length - 1; i++) {
      if (nu[i] === '(') profondeur++;
      else if (nu[i] === ')') profondeur--;
      if (profondeur === 0) enveloppe = false;
    }
    return enveloppe ? code : `(${code})`;
  }

  private action(a: Action, p: Portee, l: string[], r: string, retourEntier?: string): void {
    if (a.ligne !== undefined) this.ligne = a.ligne;
    const ligne = ligneLocale(this.ligne);
    const x = (v: Valeur) => this.valeur(v, p);
    // Ce que l'instruction met dans la zone : h_vider(cadre) la libère à sa fin.
    this.alloue = false;
    const vider = () => {
      const a_ = this.alloue;
      this.alloueFonction ||= a_;
      return a_ && !this.sansCadre ? ' h_vider(cadre);' : '';
    };
    const fin = this.sansCadre ? '' : ' h_vider(cadre);';
    // Les outils des instructions (afficher, ajouter, changer un élément…) gardent leurs valeurs dans la zone.
    if (a.type !== 'locale' && !(a.type === 'affectation' && !a.position && !a.cle && !a.champs?.length)) this.alloue = true;
    const instruction = (code: string) => l.push(`${r}${this.poserLigne(code)}${code}${vider()}`);
    const enTete = (code: string) => {
      const pose = this.poserLigne(code);
      if (pose) l.push(`${r}${pose.trim()}`);
    };
    const bloc = (actions: Action[]) => p.dans(() => this.actions(actions, p, l, `${r}  `, retourEntier));
    switch (a.type) {
      case 'xml':
      case 'persistance':
        instruction(`${x(a.valeur)};`);
        return;
      case 'locale': {
        // Une variable qui garde une fiche à forme fixe : sa case reçoit une référence possédée, l'ancienne est rendue.
        const forme = p.formesLocales.get(a.nom);
        if (forme !== undefined) {
          const valeur = this.possedee(this.codeForme(a.valeur, p, forme), forme);
          const c = p.declarerForme(a.nom, forme);
          p.types.set(a.nom, a.typeValeur);
          if (a.valeur.type === 'rien') p.facultatives.add(a.nom);
          else p.facultatives.delete(a.nom);
          instruction(`hf_poser_${forme}(${c}, ${valeur});`);
          return;
        }
        const sorte = p.natives.get(a.nom);
        if (sorte) {
          const valeur = this.natif(a.valeur, p, sorte);
          const c = p.declarerNatif(a.nom, sorte);
          p.types.set(a.nom, a.typeValeur);
          p.facultatives.delete(a.nom);
          instruction(`${c} = ${valeur};`);
          return;
        }
        const valeur = x(a.valeur);
        const c = p.declarer(a.nom);
        p.types.set(a.nom, a.typeValeur);
        if (a.valeur.type === 'rien') p.facultatives.add(a.nom);
        else p.facultatives.delete(a.nom);
        instruction(`h_changer(${c}, ${valeur});`);
        return;
      }
      case 'affectation': {
        const lien = p.lien(a.nom);
        if (lien?.genre === 'champ') {
          if (a.position || a.cle || a.champs?.length) return void this.refuser(`« ${a.nom} » est un champ du pilote : il garde un nombre ou un booléen.`);
          instruction(`hc_changer_champ(${lien.c}, ${x(a.valeur)}, ${chaineC(a.nom)});`);
          return;
        }
        if (lien?.genre === 'carte') {
          if (a.cle || a.champs?.length) return void this.refuser(`« ${a.nom} » est une variable de la carte : elle garde un nombre, un booléen ou une liste bornée.`);
          if (a.position) {
            if (!lien.liste) return void this.refuser(`« ${a.nom} » n'est pas une liste.`);
            instruction(`hc_changer_element_liste(&${lien.c}, ${x(a.position)}, ${x(a.valeur)}, ${chaineC(a.nom)});`);
          } else if (lien.liste) {
            return void this.refuser(`« ${a.nom} » est une liste de la carte : elle se change élément par élément (ajouter, retirer, changer element …).`);
          } else if (lien.texte) instruction(`hc_ecrire_texte(&${lien.c}, ${x(a.valeur)}, ${chaineC(a.nom)});`);
          else instruction(`hc_ecrire(&${lien.c}, ${x(a.valeur)}, ${chaineC(a.nom)});`);
          return;
        }
        if (lien?.genre === 'forme' && lien.enCase && !a.position && !a.cle && !a.champs?.length) {
          instruction(`hf_poser_${lien.forme}(${lien.c}, ${this.possedee(this.codeForme(a.valeur, p, lien.forme!), lien.forme!)});`);
          return;
        }
        if (lien && (lien.genre === 'n' || lien.genre === 'b') && !a.position && !a.cle && !a.champs?.length) {
          instruction(`${lien.c} = ${this.natif(a.valeur, p, lien.genre)};`);
          return;
        }
        const c = p.trouver(a.nom);
        if (c === undefined) {
          this.refuser(`« ${a.nom} » n'est pas une variable que la cible C connaît ici.`);
          return;
        }
        if (a.position) instruction(`h_changer_element(${c}, ${x(a.position)}, ${x(a.valeur)});`);
        else if (a.cle && a.retraitCle) instruction(`h_retirer_cle(${c}, ${x(a.cle)});`);
        else if (a.cle) instruction(`h_changer_cle(${c}, ${x(a.cle)}, ${x(a.valeur)});`);
        else if (a.champs?.length) instruction(`h_changer_champ(${c}, ${a.champs.length}, (const char *const[]){${a.champs.map((ch) => chaineC(camel(ch))).join(', ')}}, ${x(a.valeur)});`);
        else instruction(`h_changer(${c}, ${x(a.valeur)});`);
        return;
      }
      case 'ajout': {
        const carte = p.lien(a.liste);
        if (carte?.genre === 'carte' && carte.liste) {
          instruction(`hc_ajouter_liste(&${carte.c}, ${x(a.valeur)}, ${chaineC(a.liste)});`);
          return;
        }
        const c = p.trouver(a.liste);
        if (c === undefined) return void this.refuser(`« ${a.liste} » n'est pas une variable que la cible C connaît ici.`);
        instruction(`${a.unique ? 'h_ajouter_unique' : 'h_ajouter'}(${c}, ${x(a.valeur)});`);
        return;
      }
      case 'retrait': {
        const carte = p.lien(a.liste);
        if (carte?.genre === 'carte' && carte.liste) {
          instruction(`hc_retirer_liste(&${carte.c}, ${x(a.valeur)});`);
          return;
        }
        const c = p.trouver(a.liste);
        if (c === undefined) return void this.refuser(`« ${a.liste} » n'est pas une variable que la cible C connaît ici.`);
        instruction(`h_retirer(${c}, ${x(a.valeur)});`);
        return;
      }
      // « ecrire [0xF4, 0x27] sur capteurs a 0x76 » ; dans un pilote, vers son appareil.
      case 'bus': {
        const b = a.bus === undefined ? -1 : carteEnCours?.bus.get(a.bus);
        if (b === undefined) return void this.refuser(`le bus « ${a.bus} » n'existe que dans un micrologiciel (--cible carte).`);
        instruction(`hc_bus_ecrire(${b}, ${a.adresse ? x(a.adresse) : 'H_RIEN_V'}, ${x(a.valeur)});`);
        return;
      }
      // Wi-Fi, messagerie, Bluetooth, mise à jour, sommeil.
      case 'carte': {
        const v = a.valeurs.map(x);
        switch (a.operation) {
          case 'wifi': instruction(`hc_wifi(${v[0]}, ${v[1]});`); return;
          case 'publier': instruction(`hc_publier(${v[0]}, ${v[1]});`); return;
          case 'notifier': {
            const i = carteEnCours?.caracteristiques.get(a.nom!);
            if (i === undefined) return void this.refuser(`« ${a.nom} » n'est pas une caractéristique Bluetooth.`);
            instruction(`hc_notifier(${i});`);
            return;
          }
          case 'mettreAJour': {
            const adr = a.valeurs[0];
            if (adr?.type === 'texte' && adr.parties.every((p) => 'texte' in p)) {
              const texteAdr = adr.parties.map((p) => ('texte' in p ? p.texte : '')).join('');
              const httpsOk = /^https:\/\/[^/?#\s]+/.test(texteAdr);
              const localQemuOk = /^http:\/\/(?:localhost|127\.0\.0\.1|10\.0\.2\.2)(?::\d+)?(?:[/?#]|$)/.test(texteAdr);
              if (!httpsOk && !localQemuOk) {
                this.refuser("l'adresse d'une mise à jour doit commencer par « https:// ».");
                return;
              }
            }
            instruction(`hc_mettre_a_jour(${v[0]}, ${v[1]});`);
            return;
          }
          case 'valider': instruction('hc_valider_mise_a_jour();'); return;
          case 'dormir': {
            if (a.nom) {
              const i = carteEnCours?.broches.get(a.nom);
              if (i === undefined) return void this.refuser(`la broche « ${a.nom} » n'existe que dans un micrologiciel.`);
              instruction(`hc_dormir_jusqua(${i}, ${a.front === 'monte' ? 1 : -1});`);
            } else instruction(`hc_dormir_profond(h_fois(${v[0]}, h_entier(1000)));`);
            return;
          }
        }
        return;
      }
      // Les nœuds ROS 2 et leur supervision.
      case 'ros': {
        const ros = carteEnCours?.ros;
        if (!ros) return void this.refuser('les phrases des nœuds ROS 2 vont avec un nœud (--cible carte ou ros2).');
        switch (a.operation) {
          case 'publier': {
            const sujet = a.valeur?.type === 'texte' ? a.valeur.parties.map((q) => ('texte' in q ? q.texte : '')).join('') : '';
            const i = ros.publications.get(`${a.noms[0]}\0${sujet}`);
            if (i === undefined) return void this.refuser(`« ${a.noms[0]} » sur « ${sujet} » : publication inconnue.`);
            instruction(`hc_ros_publier(${i});`);
            return;
          }
          case 'etat': {
            const nom = a.valeur?.type === 'texte' ? a.valeur.parties.map((q) => ('texte' in q ? q.texte : '')).join('') : '';
            instruction(`hc_ros_passer(${ros.etats.get(nom) ?? 0});`);
            return;
          }
          case 'arreter': instruction('hc_ros_arreter();'); return;
          case 'rendre': instruction(`hc_ros_rendre(${x(a.valeur!)});`); return;
          case 'copier': {
            const vers = ros.messages.get(a.noms[0]!), de = ros.messages.get(a.noms[1]!);
            if (!vers || !de) return void this.refuser(`« ${a.noms[0]} » ou « ${a.noms[1]} » n'est pas un message.`);
            instruction(`hc_ros_copier(${vers}, ${de}, sizeof ${vers} / sizeof ${vers}[0]);`);
            return;
          }
        }
        return;
      }
      // « meteo.preparer() » seul sur une ligne.
      case 'appelPilote':
        instruction(`(void)${this.appelPilote(a, p)};`);
        return;
      // L'embarqué : « allumer led », « regler ventilateur a 60 % ».
      case 'broche': {
        const i = carteEnCours?.broches.get(a.broche);
        if (i === undefined) return void this.refuser(`la broche « ${a.broche} » n'existe que dans un micrologiciel (--cible carte).`);
        instruction(a.operation === 'regler' ? `hc_regler(${i}, ${x(a.valeur!)});` : `hc_${a.operation}(${i});`);
        return;
      }
      case 'message':
        if (a.action || a.duree) this.refuser('un message avec un bouton ou une durée n\'existe pas dans un programme en ligne de commande.');
        instruction(`h_afficher(${x(a.texte)}, ${a.genre === 'erreur'});`);
        return;
      case 'reglageJournal':
        instruction(`h_regler_journal(${a.seuil ? ['detail', 'information', 'avertissement', 'erreur'].indexOf(a.seuil) : -1}, ${Boolean(a.json)});`);
        return;
      case 'note': {
        if (a.niveau) {
          // Un libellé secret connu à la compilation écarte aussi l'évaluation de son expression.
          const libelles = a.valeurs.map((v) => chaineC(v.libelle));
          const valeurs = a.valeurs.map((v, i) => i > 0 && !v.titre && libelleSecretJournal(v.libelle)
            ? `h_texte(${chaineC(SECRET_MASQUE)})`
            : x(v.valeur));
          const titres = a.valeurs.map((v) => String(Boolean(v.titre)));
          const niveau = ['detail', 'information', 'avertissement', 'erreur'].indexOf(a.niveau);
          instruction(`h_journal(${niveau}, ${chaineC(lieuNote(this.ligne))}, ${a.valeurs.length}, (const char *const[]){${libelles.join(', ')}}, (HValeur[]){${valeurs.join(', ')}}, (const bool[]){${titres.join(', ')}});`);
          return;
        }
        const libelles = a.valeurs.map((v) => chaineC(v.libelle));
        const valeurs = a.valeurs.map((v) => x(v.valeur));
        const titres = a.valeurs.map((v) => String(Boolean(v.titre)));
        instruction(`h_noter(${chaineC(lieuNote(this.ligne))}, ${a.valeurs.length}, (const char *const[]){${libelles.join(', ')}}, (HValeur[]){${valeurs.join(', ')}}, (const bool[]){${titres.join(', ')}});`);
        return;
      }
      case 'archive': {
        if (this.wasm || carteEnCours) {
          this.refuser('ZIP demande zlib et des fichiers locaux : compilez avec --cible programme --natif, sans --wasm.');
          return;
        }
        const archive = x(a.archive);
        if (a.operation === 'lister') instruction(`h_changer(${this.cible(a.variable!, p)}, h_lire_archive(${archive}));`);
        else if (a.operation === 'lire' || a.operation === 'lireOctets') instruction(`h_changer(${this.cible(a.variable!, p)}, h_lire_fichier_archive(${x(a.autre!)}, ${archive}, ${a.operation === 'lireOctets'}));`);
        else if (a.operation === 'extraire') instruction(`h_extraire_archive(${archive}, ${x(a.autre!)});`);
        else instruction(`h_creer_archive(${archive}, ${x(a.autre!)}, ${a.operation === 'creerDossier'});`);
        return;
      }
      case 'fichier':
        if (a.operation === 'lire' || a.operation === 'lireOctets') {
          const chemin = x(a.chemin);
          instruction(`h_changer(${this.cible(a.variable!, p)}, h_lire_fichier(${chemin}, ${a.operation === 'lireOctets'}));`);
        } else instruction(`h_ecrire_fichier(${x(a.chemin)}, ${x(a.valeur!)}, ${a.operation === 'ajouter'});`);
        return;
      case 'enregistrerImage':
        instruction(`h_vision_enregistrer(${x(a.image)}, ${x(a.chemin)});`);
        return;
      case 'etalonnerCamera':
        instruction(`h_changer(${this.cible(a.variable, p)}, h_vision_etalonner(${x(a.images)}, ${x(a.colonnes)}, ${x(a.lignes)}, ${x(a.tailleCase)}));`);
        return;
      case 'systeme':
        if (a.operation === 'creerDossier') instruction(`h_creer_dossier(${x(a.chemin)});`);
        else if (a.operation === 'supprimerFichier') instruction(`h_supprimer_fichier(${x(a.chemin)});`);
        else this.refuser('« lancer la commande » n\'existe pas encore dans la cible C.');
        return;
      // Les tâches et les canaux.
      case 'lancementTache':
        instruction(`(void)${this.lancement(a.fonction, a.arguments, a.relances, a.ligne, p)};`);
        return;
      case 'finDeTache':
        instruction(`${a.operation === 'attendre' ? 'h_attendre_tache' : 'h_arreter_tache'}(${x(a.tache)});`);
        return;
      case 'canal':
        if (a.operation === 'envoyer') instruction(`h_envoyer(${x(a.canal)}, ${x(a.valeur!)});`);
        else instruction(`h_fermer_canal(${x(a.canal)});`);
        return;
      case 'quitter':
        instruction(`h_quitter(${x(a.code)});`);
        return;
      case 'refus':
        instruction(`h_refuser(${x(a.message)});`);
        return;
      case 'attente':
        instruction(`h_attendre(${a.millisecondes === 1 ? x(a.duree) : `h_fois(${x(a.duree)}, h_entier(${a.millisecondes}))`});`);
        return;
      case 'produire': {
        if (this.wasm) {
          this.refuser('« produire » (une suite) n\'existe pas en WebAssembly, qui n\'a pas de fils d\'exécution : compilez sans --wasm.');
          return;
        }
        instruction(`h_produire(${x(a.valeur)});`);
        return;
      }
      case 'rendre': {
        const sorties = this.sortirDesEssais(p, 0) + [...p.suites].reverse().map((s) => `h_suite_fermer(*${s}); `).join('');
        // Une fonction qui rend une fiche à forme fixe : une référence possédée, prise avant de fermer le cadre.
        if (this.retourForme !== undefined) {
          const valeur = this.possedee(this.codeForme(a.valeur, p, this.retourForme), this.retourForme);
          const fermer = this.sansCadre ? '/*@restaurer*/' : 'h_fermer_rien(cadre); ';
          l.push(`${r}${this.poserLigne(valeur)}{ HF_${this.retourForme} *rendue = ${valeur}; ${sorties}${fermer}return rendue; }`);
          return;
        }
        if (this.retourNatif) {
          let valeur = this.natif(a.valeur, p, this.retourNatif);
          if (retourEntier) valeur = `h_entier_n(${valeur}, ${chaineC(retourEntier)}, ${ligne})`;
          if (this.retourBornesNatif) valeur = this.retourBornesNatif(valeur, ligne);
          const fermer = this.sansCadre ? '/*@restaurer*/' : 'h_fermer_rien(cadre); ';
          l.push(`${r}${this.poserLigne(valeur)}{ ${this.retourNatif === 'n' ? 'double' : 'bool'} rendue = ${valeur}; ${sorties}${fermer}return rendue; }`);
          return;
        }
        let valeur = x(a.valeur);
        if (retourEntier) valeur = `h_verifier_entier(${valeur}, ${chaineC(retourEntier)})`;
        if (this.retourBornes) valeur = this.retourBornes(valeur);
        if (this.sansCadre) l.push(`${r}${this.poserLigne(valeur)}{ HValeur rendue = ${valeur}; /*@restaurer*/return rendue; }`);
        else if (sorties) l.push(`${r}h_ligne = ${ligne}; { HValeur rendue = ${valeur}; ${sorties}return h_fermer(cadre, rendue); }`);
        else l.push(`${r}${this.poserLigne(valeur)}return h_fermer(cadre, ${valeur});`);
        return;
      }
      case 'si': {
        const condition = this.condition(() => this.test(a.test, p));
        enTete(condition);
        l.push(`${r}if ${condition} {`);
        bloc(a.alors);
        if (a.sinon.length) {
          l.push(`${r}} else {`);
          bloc(a.sinon);
        }
        l.push(`${r}}`);
        return;
      }
      case 'selon': {
        const tests = a.cas.map((c) => this.condition(() => {
          const valeur = x(a.valeur);
          return c.valeurs.map((v) => `h_egal(${valeur}, ${x(v)})`).join(' || ');
        }));
        enTete(tests.join(' '));
        a.cas.forEach((c, i) => {
          l.push(`${r}${i ? '} else ' : ''}if ${tests[i]} {`);
          bloc(c.corps);
        });
        if (a.sinon.length) {
          l.push(a.cas.length ? `${r}} else {` : `${r}{`);
          bloc(a.sinon);
        }
        if (a.cas.length || a.sinon.length) l.push(`${r}}`);
        return;
      }
      case 'repetition': {
        p.boucles.push(p.essais.length);
        if (a.canal) {
          // « pour chaque v dans m » sur un canal : chaque valeur, jusqu'à ce qu'il soit fermé et vide.
          const source = p.cache(`${a.variable}_canal`);
          const i = p.nomLibre(`${a.variable}_i`);
          enTete('h_canal_suivant(');
          l.push(`${r}h_changer(${source}, ${x(a.liste)});${fin}`);
          p.dans(() => {
            const c = p.declarer(a.variable);
            p.types.set(a.variable, a.typeVariable);
            l.push(`${r}for (size_t ${i} = 0; ${this.sansCadre ? '' : 'H_TEST(cadre, '}h_canal_suivant(*${source}, &${i}, ${c})${this.sansCadre ? '' : ')'};) {`);
            this.actions(a.corps, p, l, `${r}  `, retourEntier);
          });
          l.push(`${r}}`);
          l.push(`${r}h_changer(${source}, H_RIEN_V);`);
        } else if (a.suite) {
          // « pour chaque n dans pairs(1000000) » : une suite paresseuse ; « arreter » la ferme aussitôt.
          const source = p.cache(`${a.variable}_suite`);
          enTete('h_suite_suivant(');
          l.push(`${r}h_changer(${source}, ${x(a.liste)});${fin}`);
          p.suites.push(source);
          p.dans(() => {
            const c = p.declarer(a.variable);
            p.types.set(a.variable, a.typeVariable);
            l.push(`${r}while (${this.sansCadre ? '' : 'H_TEST(cadre, '}h_suite_suivant(*${source}, ${c})${this.sansCadre ? '' : ')'}) {`);
            this.actions(a.corps, p, l, `${r}  `, retourEntier);
          });
          p.suites.pop();
          l.push(`${r}}`);
          l.push(`${r}h_suite_fermer(*${source});`);
          l.push(`${r}h_changer(${source}, H_RIEN_V);`);
        } else if (a.liste.type === 'intervalle' && p.natives.get(a.variable) === 'n') {
          // « pour chaque i de 1 a n » : i est un double, compteur de la boucle (comme le « let » de JavaScript).
          const intervalle = a.liste;
          this.alloue = false;
          const borne = (v: Valeur) => (v.type === 'nombre' && Number.isInteger(v.valeur) ? `${v.valeur}.0` : `h_plancher_n(${this.natif(v, p, 'n')})`);
          const debut = borne(intervalle.debut);
          const finBorne = borne(intervalle.fin);
          const alloueBornes = this.alloue;
          this.alloueFonction ||= alloueBornes;
          enTete(`${debut} ${finBorne}`);
          // Un début écrit en entier, et i que la boucle ne change pas : un compteur entier machine. Le compilateur C
          // connaît alors le nombre de tours (une borne entière, calculée une fois) ; i reçoit sa valeur en double à
          // chaque tour, la même que celle du compteur double d'avant.
          const debutEntier = intervalle.debut.type === 'nombre' && Number.isInteger(intervalle.debut.valeur) && Math.abs(intervalle.debut.valeur) < 2 ** 53;
          if (debutEntier && !nomsChanges(a.corps).has(a.variable)) {
            // Les listes lues par position dans cette boucle (ou ses boucles comptées) sans y être changées : une vue en
            // doubles, préparée une fois avant la boucle la plus extérieure.
            const vuesIci: { c: string; case_: string }[] = [];
            if (p.compteurs.size === 0 && !this.sansCadre) {
              const changes = nomsChanges(a.corps);
              const comptees = new Set([a.variable]);
              parcourirActions(a.corps, (b) => {
                if (b.type === 'repetition' && b.liste.type === 'intervalle' && b.liste.debut.type === 'nombre' && Number.isInteger(b.liste.debut.valeur)) comptees.add(b.variable);
              });
              const lues = new Set<string>();
              const chercher = (x: unknown): void => {
                if (Array.isArray(x)) return x.forEach(chercher);
                if (x === null || typeof x !== 'object') return;
                const o = x as { type?: unknown; liste?: { type?: string; nom?: string }; position?: { type?: string; nom?: string } };
                if (o.type === 'element' && o.liste?.type === 'variable' && o.position?.type === 'variable' && comptees.has(o.position.nom!)) lues.add(o.liste.nom!);
                for (const valeur of Object.values(o)) chercher(valeur);
              };
              chercher(a.corps);
              for (const nom of lues) {
                const lien = p.renommes.has(nom) || p.facultatives.has(nom) ? undefined : p.lien(nom);
                if (!lien || changes.has(nom) || comptees.has(nom) || (lien.genre !== 'case' && lien.genre !== 'recu')) continue;
                const case_ = p.cache(`vue_${lien.c}`);
                const valeurs = p.nomLibre(`${case_}_valeurs`);
                const nombre = p.nomLibre(`${case_}_nombre`);
                const valeursLues = p.nomLibre(`${case_}_v`);
                const nombreLu = p.nomLibre(`${case_}_n`);
                // Recopiées dans des constantes dont l'adresse n'est jamais prise : le compilateur les garde hors de la boucle.
                l.push(`${r}double *${valeursLues}; int64_t ${nombreLu};`);
                l.push(`${r}h_changer(${case_}, h_vue_n(${this.lire(lien)}, &${valeursLues}, &${nombreLu})); h_vider(cadre);`);
                l.push(`${r}const double *const ${valeurs} = ${valeursLues}; const int64_t ${nombre} = ${nombreLu};`);
                // Une boucle qui lit la liste autrement (un bloc « optimiser », par exemple) peut ne pas s'en servir.
                l.push(`${r}(void)${valeurs}; (void)${nombre};`);
                p.vues.set(lien.c, { valeurs, nombre });
                vuesIci.push({ c: lien.c, case_ });
                this.alloueFonction = true;
              }
            }
            p.dans(() => {
              const c = p.declarerNatif(a.variable, 'n');
              p.types.set(a.variable, a.typeVariable);
              const k = p.nomLibre(`${c}_k`);
              const finK = p.nomLibre(`${c}_kfin`);
              p.compteurs.set(c, k);
              l.push(`${r}{`);
              l.push(`${r}  int64_t ${k}, ${finK};`);
              l.push(`${r}  for (${k} = INT64_C(${(intervalle.debut as { valeur: number }).valeur}), ${finK} = h_borne_k(${finBorne})${alloueBornes && !this.sansCadre ? ', h_vider(cadre)' : ''}; ${k} <= ${finK}; ${k}++) {`);
              const place = l.length;
              l.push(`${r}    ${c} = (double)${k};`);
              this.actions(a.corps, p, l, `${r}    `, retourEntier);
              // i lu seulement par le compteur (ou pas du tout) : pas de double à tenir à jour.
              if (!l.slice(place + 1).some((ligne) => new RegExp(`\\b${c}\\b`).test(ligne))) l[place] = `${r}    (void)${c};`;
              l.push(`${r}  }`);
              l.push(`${r}}`);
              p.compteurs.delete(c);
            });
            // La vue est rendue dès la fin de la boucle (sinon avec le cadre, même par une erreur ou un « rendre »).
            for (const { c, case_ } of vuesIci) {
              l.push(`${r}h_changer(${case_}, H_RIEN_V);`);
              p.vues.delete(c);
            }
            return;
          }
          p.dans(() => {
            const c = p.declarerNatif(a.variable, 'n');
            p.types.set(a.variable, a.typeVariable);
            const finC = p.nomLibre(`${a.variable}_fin`);
            l.push(`${r}{`);
            l.push(`${r}  double ${finC};`);
            l.push(`${r}  for (${c} = ${debut}, ${finC} = ${finBorne}${alloueBornes && !this.sansCadre ? ', h_vider(cadre)' : ''}; ${c} <= ${finC}; ${c}++) {`);
            this.actions(a.corps, p, l, `${r}    `, retourEntier);
            l.push(`${r}  }`);
            l.push(`${r}}`);
          });
        } else if (a.liste.type === 'intervalle') {
          enTete('h_plancher(');
          const i = p.nomLibre(`${a.variable}_i`);
          const borne = (v: Valeur) => (v.type === 'nombre' && Number.isInteger(v.valeur) ? `${v.valeur}.0` : `h_plancher(${x(v)})`);
          const entete = l.length;
          l.push(`${r}for (double ${i} = ${borne(a.liste.debut)}, ${i}_fin = ${borne(a.liste.fin)}; ${i} <= ${i}_fin; ${i}++) {`);
          p.dans(() => {
            const c = p.declarer(a.variable);
            p.types.set(a.variable, a.typeVariable);
            l.push(`${r}  h_changer(${c}, h_compteur(${i}));${fin}`);
            this.actions(a.corps, p, l, `${r}  `, retourEntier);
          });
          l.push(`${r}}`);
          compteurGarde(l, entete);
        } else {
          const liste = p.cache(`${a.variable}_liste`);
          const i = p.nomLibre(`${a.variable}_i`);
          enTete('h_parcourir(');
          l.push(`${r}h_changer(${liste}, h_parcourir(${x(a.liste)}));${fin}`);
          const entete = l.length;
          l.push(`${r}for (size_t ${i} = 0; ${i} < h_taille(*${liste}); ${i}++) {`);
          p.dans(() => {
            const c = p.declarer(a.variable);
            p.types.set(a.variable, a.typeVariable);
            l.push(`${r}  h_changer(${c}, h_element_i(*${liste}, ${i}));${fin}`);
            this.actions(a.corps, p, l, `${r}  `, retourEntier);
          });
          l.push(`${r}}`);
          compteurGarde(l, entete);
          l.push(`${r}h_changer(${liste}, H_RIEN_V);`);
        }
        p.boucles.pop();
        return;
      }
      case 'tantQue': {
        p.boucles.push(p.essais.length);
        const condition = this.condition(() => this.test(a.test, p));
        enTete(condition);
        l.push(`${r}while ${condition} {`);
        bloc(a.corps);
        l.push(`${r}}`);
        p.boucles.pop();
        return;
      }
      case 'repeter': {
        const fois = p.nomLibre('fois');
        p.boucles.push(p.essais.length);
        const condition = this.condition(() => (this.sorte(a.fois, p) === 'n' ? `${fois} < ${this.natif(a.fois, p, 'n')}` : `h_moins_que(${fois}, ${x(a.fois)})`));
        enTete(condition);
        const entete = l.length;
        l.push(`${r}for (double ${fois} = 0; ${condition}; ${fois}++) {`);
        bloc(a.corps);
        l.push(`${r}}`);
        compteurGarde(l, entete);
        p.boucles.pop();
        return;
      }
      case 'arreter':
      case 'passer': {
        const depuis = p.boucles[p.boucles.length - 1] ?? 0;
        l.push(`${r}${this.sortirDesEssais(p, depuis)}${a.type === 'arreter' ? 'break;' : 'continue;'}`);
        return;
      }
      case 'essayer': {
        const essai = p.nomLibre('essai');
        l.push(`${r}h_ligne = ${ligne};`);
        l.push(`${r}HEssai ${essai};`);
        l.push(`${r}H_ESSAYER(${essai}) {`);
        p.essais.push(essai);
        bloc(a.corps);
        p.essais.pop();
        l.push(`${r}  h_essai_sortir(&${essai});`);
        l.push(`${r}} else {`);
        p.dans(() => {
          const raison = p.declarer('raison');
          p.types.set('raison', { genre: 'texte' });
          l.push(`${r}  h_changer(${raison}, ${essai}.raison);${fin}`);
          this.actions(a.siErreur, p, l, `${r}  `, retourEntier);
        });
        l.push(`${r}}`);
        return;
      }
      case 'parallele': {
        // « pour chaque i … sur la carte graphique » : le noyau sur le processeur, en précision simple (execution-carte.ts).
        const n = `h_noyau_${++this.compteur}`;
        this.inclureCarte();
        this.tirees.push(ecrireNoyau('c', a.noyau, a.corps, a.variable, a.noyau.definitions ?? [], n).code);
        l.push(`${r}{`);
        const listes = a.noyau.listes.map((liste, k) => `${n}_l${k}`);
        a.noyau.listes.forEach((liste, k) => l.push(`${r}  size_t ${n}_n${k}; float *${listes[k]} = h_carte_simple(${this.valeur({ type: 'variable', nom: liste.nom }, p)}, &${n}_n${k});`));
        l.push(`${r}  double ${n}_debut = trunc(${this.natif(a.debut, p, 'n')});`);
        l.push(`${r}  double ${n}_tours = fmax(0, trunc(${this.natif(a.fin, p, 'n')}) - ${n}_debut + 1);`);
        const scalaires = a.noyau.scalaires.map((s) => (s.genre === 'booleen' ? `(${this.natif({ type: 'variable', nom: s.nom }, p, 'b')} ? 1.0f : 0.0f)` : `(float)${this.natif({ type: 'variable', nom: s.nom }, p, 'n')}`));
        l.push(`${r}  float ${n}_p[] = { (float)${n}_debut, (float)${n}_tours${a.noyau.listes.map((_, k) => `, (float)${n}_n${k}`).join('')}${scalaires.map((s) => `, ${s}`).join('')} };`);
        l.push(`${r}  float *${n}_b[] = { ${listes.length ? listes.join(', ') : 'NULL'} };`);
        l.push(`${r}  ${n}(${n}_p, ${n}_b);`);
        a.noyau.listes.forEach((liste, k) => {
          if (!liste.ecrite) return;
          const c = p.trouver(liste.nom);
          if (c === undefined) this.refuser(`« ${liste.nom} » n'est pas une variable que la cible C connaît ici.`);
          else l.push(`${r}  h_changer(${c}, h_carte_liste(${listes[k]}, ${n}_n${k}));`);
        });
        for (const liste of listes) l.push(`${r}  free(${liste});`);
        l.push(`${r}}`);
        return;
      }
      default:
        this.refuser(`${NOMS_ACTIONS[a.type] ?? 'cette action'} n'existe pas encore dans la cible C (un programme C sait calculer, afficher, lire et écrire des fichiers, attendre et quitter).`);
    }
  }

  /** Les fonctions du fichier qu'un noyau de la carte graphique appelle. */
  private fonctionsDesNoyaux(): Set<string> {
    if (this.noyauxLus) return this.noyauxLus;
    const noms = new Set<string>();
    const voir = (x: unknown): void => {
      if (Array.isArray(x)) return x.forEach(voir);
      if (!x || typeof x !== 'object') return;
      const o = x as { type?: string; noyau?: { fonctions?: string[] } };
      if ((o.type === 'parallele' || o.type === 'gpu') && o.noyau?.fonctions) for (const n of o.noyau.fonctions) noms.add(n);
      for (const v of Object.values(o)) if (v && typeof v === 'object') voir(v);
    };
    voir([this.application.fonctions, this.application.programme]);
    return (this.noyauxLus = noms);
  }
  private noyauxLus?: Set<string>;

  /** Le noyau de « transformer … sur la carte graphique » : une fonction C tirée, rendue par son nom. */
  private noyauC(v: Extract<Valeur, { type: 'gpu' }>): string {
    const k = noyauTransformer(v.fonction!, v.noyau.fonctions);
    const n = `h_noyau_${++this.compteur}`;
    this.inclureCarte();
    this.tirees.push(ecrireNoyau('c', k.noyau, k.corps, k.variable, v.noyau.definitions ?? [], n).code);
    return n;
  }

  /** Avant le premier noyau : math.h et stdlib.h (seul un programme qui calcule sur la carte en a besoin ici). */
  private inclureCarte(): void {
    this.avecCarte = true;
  }
  private avecCarte = false;

  // ─── Les fonctions ────────────────────────────────────────────────────

  /** Le type C d'une sorte. */
  private static typeC(sorte: Sorte | undefined): string {
    return sorte === 'n' ? 'double' : sorte === 'b' ? 'bool' : 'HValeur';
  }

  /**
   * Les variables qui deviennent des double ou des bool dans ce corps : leur type déclaré est nombre ou booleen, et
   * chaque valeur qu'elles reçoivent a ce type (calculé jusqu'à ce que plus rien ne change). Un corps qui a un
   * « essayer » garde des valeurs génériques : setjmp ne garde pas les variables C changées après lui.
   */
  private choisirNatives(corps: Action[], liens: Map<string, Lien>, types: Map<string, TypeValeur>): Map<string, Sorte> {
    const candidats = new Map<string, Sorte>();
    const exclus = new Set<string>();
    let essayer = false;
    const exclure = (nom: string) => {
      exclus.add(nom);
      candidats.delete(nom);
    };
    const proposer = (nom: string, sorte: Sorte | undefined) => {
      if (liens.has(nom) || exclus.has(nom)) return;
      if (!sorte || (candidats.has(nom) && candidats.get(nom) !== sorte)) return exclure(nom);
      candidats.set(nom, sorte);
    };
    const sorteDe = (t: TypeValeur): Sorte | undefined => (t.genre === 'nombre' ? 'n' : t.genre === 'booleen' ? 'b' : undefined);
    parcourirActions(corps, (a) => {
      if (a.type === 'locale') {
        if (!types.has(a.nom)) types.set(a.nom, a.typeValeur);
        if (a.valeur.type === 'rien') exclure(a.nom);
        else proposer(a.nom, sorteDe(a.typeValeur));
      } else if (a.type === 'repetition') {
        if (!types.has(a.variable)) types.set(a.variable, a.typeVariable);
        if (a.canal || a.liste.type !== 'intervalle') exclure(a.variable);
        else proposer(a.variable, 'n');
      } else if (a.type === 'affectation' && (a.position || a.cle || a.champs?.length)) exclure(a.nom);
      else if (a.type === 'ajout' || a.type === 'retrait') exclure(a.liste);
      else if ((a.type === 'fichier' || a.type === 'systeme' || a.type === 'etalonnerCamera') && a.variable !== undefined) exclure(a.variable);
      else if (a.type === 'essayer') essayer = true;
    });
    if (essayer) return new Map();
    for (let change = true; change;) {
      change = false;
      const p = new Portee(new Set(this.nomsFonctions.values()));
      for (const [k, t] of types) p.types.set(k, t);
      for (const [nom, l] of liens) p.lier(nom, l);
      for (const nom of types.keys()) if (!liens.has(nom)) p.lier(nom, candidats.has(nom) ? { c: nom, genre: candidats.get(nom)! } : { c: nom, genre: 'case' });
      parcourirActions(corps, (a) => {
        const nom = a.type === 'locale' || (a.type === 'affectation' && !a.position && !a.cle && !a.champs?.length) ? a.nom : undefined;
        if (nom === undefined || !candidats.has(nom) || a.type === 'repetition') return;
        if (this.sorte((a as { valeur: Valeur }).valeur, p) !== candidats.get(nom)) {
          exclure(nom);
          change = true;
        }
      });
    }
    return candidats;
  }

  /**
   * Une fonction C. Ses paramètres de type connu sont des double ou des bool ; un paramètre qu'elle ne change pas est
   * lu tel quel ; les autres sont des cases de la pile. Sans case, sans « essayer », et sans valeur intermédiaire dans
   * une boucle, elle s'écrit sans cadre : ni h_ouvrir, ni h_fermer.
   */
  private corpsDeFonction(o: {
    nom: string;
    parametres: { nom: string; type: TypeValeur; sorte?: Sorte; forme?: number; verifie?: string; contrat?: { min: number; max: number; ou: string } }[];
    corps: Action[];
    ligneDebut: number;
    retour: Sorte | undefined;
    /** Une fonction qui rend une fiche à forme fixe (un HF_k *). */
    retourForme?: number;
    /** Ses variables qui gardent une fiche à forme fixe. */
    formesLocales?: Map<string, number>;
    retourEntier?: string;
    vide?: boolean;
    avecCadre?: boolean;
    commentaire: string;
    /** Le nom C, s'il diffère de celui de la fonction (la version en doubles d'une fonction rapide : `f_d`). */
    nomC?: string;
  }): { entete: string; texte: string } {
    const changes = nomsChanges(o.corps);
    let essayer = false;
    let boucle = false;
    parcourirActions(o.corps, (a) => {
      if (a.type === 'essayer') essayer = true;
      if (a.type === 'repetition' || a.type === 'tantQue' || a.type === 'repeter') boucle = true;
    });
    const ligneF = ligneLocale(o.ligneDebut);
    const tenter = (sansCadre: boolean) => {
      const p = new Portee(new Set(this.nomsFonctions.values()));
      this.sansCadre = sansCadre;
      this.alloueFonction = false;
      this.ligneTouchee = false;
      this.ligne = o.ligneDebut;
      this.retourNatif = o.retour;
      this.retourForme = o.retourForme;
      p.formesLocales = o.formesLocales ?? new Map();
      const signature: string[] = [];
      const entree: string[] = [];
      const casesParametres: string[] = [];
      const liens = new Map<string, Lien>();
      for (const q of o.parametres) {
        const c = p.nomLibre(q.nom);
        p.types.set(q.nom, q.type);
        // Un paramètre de forme : un HF_k * emprunté (l'appelant le garde le temps de l'appel), jamais changé.
        if (q.forme !== undefined) {
          signature.push(`HF_${q.forme} *${c}`);
          liens.set(q.nom, { c, genre: 'forme', forme: q.forme });
        } else if (q.sorte) {
          const enCase = essayer && changes.has(q.nom);
          const recu = enCase ? `${c}_recu` : c;
          signature.push(`${GenerateurC.typeC(q.sorte)} ${recu}`);
          if (q.contrat) entree.push(`${recu} = ${contratNatifC(q.contrat, q.contrat.ou)(recu, ligneF)};`);
          if (q.verifie) entree.push(`${recu} = h_entier_n(${recu}, ${chaineC(q.verifie)}, ${ligneF});`);
          if (enCase) {
            casesParametres.push(`  HValeur *${c} = h_parametre(${q.sorte === 'n' ? `h_nombre(${recu})` : `h_booleen(${recu})`});`);
            liens.set(q.nom, { c, genre: 'case' });
          } else liens.set(q.nom, { c, genre: q.sorte });
        } else if (changes.has(q.nom)) {
          signature.push(`HValeur ${c}_recu`);
          casesParametres.push(`  HValeur *${c} = h_parametre(${c}_recu);`);
          liens.set(q.nom, { c, genre: 'case' });
        } else {
          signature.push(`HValeur ${c}`);
          liens.set(q.nom, { c, genre: 'recu' });
        }
      }
      for (const [nom, l] of liens) p.lier(nom, l);
      p.natives = this.choisirNatives(o.corps, liens, new Map(p.types));
      const l: string[] = [];
      this.actions(o.corps, p, l, '  ', o.retourEntier);
      return { p, l, signature, entree, casesParametres };
    };
    const etat = { statiques: this.statiques.length, prototypes: this.prototypes.length, tirees: this.tirees.length, refus: this.refus.length, compteur: this.compteur, enveloppes: new Set(this.enveloppes), taches: new Set(this.enveloppesTaches) };
    let r = tenter(false);
    if (!o.avecCadre && r.p.cases.length === 0 && r.casesParametres.length === 0 && !essayer && (!this.alloueFonction || !boucle)) {
      this.prototypes.length = etat.prototypes;
      this.statiques.length = etat.statiques;
      this.tirees.length = etat.tirees;
      this.refus.length = etat.refus;
      this.compteur = etat.compteur;
      this.enveloppes.clear();
      for (const e of etat.enveloppes) this.enveloppes.add(e);
      this.enveloppesTaches.clear();
      for (const e of etat.taches) this.enveloppesTaches.add(e);
      r = tenter(true);
    }
    const sansCadre = this.sansCadre;
    const retourC = o.vide ? 'void ' : o.retourForme !== undefined ? `HF_${o.retourForme} *` : `${GenerateurC.typeC(o.retour)} `;
    const entete = `H_PEUT_SERVIR static ${retourC}${o.nomC ?? this.nomsFonctions.get(o.nom) ?? o.nom}(${r.signature.join(', ') || 'void'})`;
    const corps = r.l.join('\n');
    const tete: string[] = [];
    if (!sansCadre) tete.push('  HCadre cadre = h_ouvrir();');
    else if (this.ligneTouchee) tete.push('  int h_ligne_avant = h_ligne;');
    for (const e of r.entree) tete.push(`  ${e}`);
    tete.push(...r.casesParametres);
    for (const c of r.p.cases) tete.push(`  HValeur *${c.nom} = h_variable();${c.depart ? ` h_changer(${c.nom}, ${c.depart});` : ''}`);
    for (const n of r.p.natifs) tete.push(`  ${n.sorte === 'n' ? 'double' : 'bool'} ${n.nom} = ${n.sorte === 'n' ? '0' : 'false'};`);
    for (const q of r.signature) {
      const nom = q.split(' ').pop()!.replace(/^\*+/, '');
      if (!nomme(`${corps}\n${r.entree.join('\n')}\n${r.casesParametres.join('\n')}`, nom)) tete.push(`  (void)${nom};`);
    }
    const restaurer = sansCadre && this.ligneTouchee ? 'h_ligne = h_ligne_avant; ' : '';
    let finale: string;
    if (o.vide) finale = sansCadre ? `  ${restaurer}return;` : '  h_fermer(cadre, H_RIEN_V);';
    else if (o.retourForme !== undefined) finale = sansCadre ? `  ${restaurer}return NULL;` : '  h_fermer_rien(cadre);\n  return NULL;';
    else if (o.retour) finale = sansCadre ? '  return 0;' : '  h_fermer_rien(cadre);\n  return 0;';
    else finale = sansCadre ? `  ${restaurer}return H_RIEN_V;` : '  return h_fermer(cadre, H_RIEN_V);';
    this.sansCadre = false;
    this.retourNatif = undefined;
    this.retourForme = undefined;
    const texte = `${o.commentaire}\n${entete} {\n${tete.join('\n')}${tete.length ? '\n' : ''}${corps}${corps ? '\n' : ''}${finale}\n}\n`;
    return { entete, texte: texte.replaceAll('/*@restaurer*/', restaurer) };
  }

  /** « fonction racine_cubique avec x (nombre) rend nombre depuis "cbrt" » : la fonction C, et son enveloppe Humalis. */
  private fonctionExterne(f: FonctionRI): string {
    const externe = f.externe!;
    const c = this.nomsFonctions.get(f.nom)!;
    const typeC = (t: TypeValeur) => (t.genre === 'nombre' ? (t.entier ? 'int' : 'double') : t.genre === 'texte' ? 'const char *' : 'bool');
    const lire = (t: TypeValeur) => (t.genre === 'nombre' ? (t.entier ? 'h_c_int' : 'h_c_double') : t.genre === 'texte' ? 'h_c_texte' : 'h_c_booleen');
    const retour = externe.rendVide ? 'void' : typeC(f.retour);
    this.externes.add(`extern ${retour}${retour.endsWith('*') ? '' : ' '}${externe.symbole}(${f.parametres.map((q) => typeC(q.type)).join(', ') || 'void'});`);
    const recus = f.parametres.map((q, i) => `h_c_${i}`);
    const entete = `static HValeur ${c}(${recus.map((r) => `HValeur ${r}`).join(', ') || 'void'})`;
    this.prototypes.push(`${entete};`);
    // Une erreur de type montre la ligne de l'appel : h_ligne n'est pas changée ici.
    const lignes = [`  HCadre cadre = h_ouvrir();`];
    const noms = f.parametres.map((q, i) => {
      const nom = `${simplifier(q.nom) || 'valeur'}_c`;
      lignes.push(`  ${typeC(q.type)}${typeC(q.type).endsWith('*') ? '' : ' '}${nom} = ${lire(q.type)}(${recus[i]}, ${chaineC(`la fonction « ${f.nom} » (${q.nom})`)});`);
      return nom;
    });
    const appel = `${externe.symbole}(${noms.join(', ')})`;
    if (externe.rendVide) lignes.push(`  ${appel};`, '  return h_fermer(cadre, H_RIEN_V);');
    else {
      const t = f.retour;
      const valeur = t.genre === 'nombre' ? (t.entier ? `h_entier(${appel})` : `h_nombre(${appel})`) : t.genre === 'texte' ? `h_depuis_c_texte(${appel})` : `h_booleen(${appel})`;
      lignes.push(`  return h_fermer(cadre, ${valeur});`);
    }
    return `/* fonction ${enCommentaire(f.nom)} : « ${enCommentaire(externe.symbole)} » de ${externe.fichier ? `« ${enCommentaire(externe.fichier.chemin)} »` : `la bibliothèque C « ${enCommentaire(externe.bibliotheque)} »`} (${enCommentaire(this.source)}, ligne ${ligneLocale(f.ligne)}) */
${entete} {
${lignes.join('\n')}
}
`;
  }

  /** Dans une fonction qui « rend nombre entre … et … » : la vérification de chaque valeur rendue. */
  private retourBornes: ((valeur: string) => string) | undefined;
  private retourBornesNatif: ((valeur: string, ligne: number) => string) | undefined;
  /** Dans une fonction qui rend un double ou un bool. */
  private retourNatif: Sorte | undefined;

  fonction(f: FonctionRI): string {
    // Une fonction d'un pilote (« bme280.temperature ») : ses champs sont ceux de l'appareil en cours.
    if (carteEnCours) carteEnCours.champs = carteEnCours.champsDe.get(f.nom);
    this.retourBornes = undefined;
    this.retourBornesNatif = undefined;
    if (f.externe) return this.fonctionExterne(f);
    const sig = this.signatures.get(f.nom)!;
    const formes = this.formes.parametres.get(f.nom);
    const parametres = f.parametres.map((q, i) => ({
      nom: q.nom,
      type: q.type,
      ...(sig.params[i] ? { sorte: sig.params[i] } : {}),
      ...(formes?.[i] !== undefined ? { forme: formes[i] } : {}),
      ...(q.type.genre === 'nombre' && q.type.entier ? { verifie: `la fonction « ${f.nom} » (${q.nom})` } : {}),
      // « (nombre entre 0 et 20) » : le contrat, vérifié à l'entrée.
      ...(q.type.genre === 'nombre' && q.type.bornes ? { contrat: { ...q.type.bornes, ou: `la fonction « ${f.nom} » attend pour « ${q.nom} »` } } : {}),
    }));
    const retourEntier = f.retour.genre === 'nombre' && f.retour.entier ? `la fonction « ${f.nom} » (rend nombre entier)` : undefined;
    // « rend nombre entre 0 et 100 » : chaque « rendre » est vérifié.
    if (f.retour.genre === 'nombre' && f.retour.bornes) {
      this.retourBornes = contratC(f.retour.bornes, `la fonction « ${f.nom} » rend`);
      this.retourBornesNatif = contratNatifC(f.retour.bornes, `la fonction « ${f.nom} » rend`);
    }
    const signature = `fonction ${f.nom}${f.parametres.length ? ` avec ${f.parametres.map((q) => q.nom).join(' et ')}` : ''}`;
    if (f.suite) {
      const c = this.nomsFonctions.get(f.nom)!;
      const nomCorps = `${c}_suite_corps`;
      const nomFil = `${c}_suite_fil`;
      const r = this.corpsDeFonction({
        nom: nomCorps,
        parametres,
        corps: f.corps,
        ligneDebut: f.ligne,
        retour: undefined,
        vide: true,
        avecCadre: true,
        commentaire: `/* corps de la suite ${enCommentaire(signature)} (${enCommentaire(this.source)}, ligne ${ligneLocale(f.ligne)}) */`,
      });
      this.prototypes.push(`${r.entete};`);
      const appelsFil = f.parametres.map((_, i) => `h_v[${i}]`).join(', ');
      const filCode = `static HValeur ${nomFil}(const HValeur *h_v) {\n${f.parametres.length ? '' : '  (void)h_v;\n'}  ${nomCorps}(${appelsFil});\n  return H_RIEN_V;\n}\n`;
      const paramsPub = f.parametres.map((_, i) => `HValeur h_p${i}`).join(', ') || 'void';
      const entetePub = `H_PEUT_SERVIR static HValeur ${c}(${paramsPub})`;
      this.prototypes.push(`${entetePub};`);
      const lotMax = suiteSansEffetVisible(f, this.application) ? 512 : 1;
      const argsTableau = f.parametres.length
        ? `  HValeur h_args[] = { ${f.parametres.map((_, i) => `h_p${i}`).join(', ')} };\n  return h_suite_creer(${nomFil}, ${f.parametres.length}, h_args, ${lotMax});`
        : `  return h_suite_creer(${nomFil}, 0, NULL, ${lotMax});`;
      const pubCode = `/* ${enCommentaire(signature)} (${enCommentaire(this.source)}, ligne ${ligneLocale(f.ligne)}) */\n${entetePub} {\n${argsTableau}\n}\n`;
      return `${r.texte}\n${filCode}\n${pubCode}`;
    }
    const commentaire = `/* ${enCommentaire(signature)} (${enCommentaire(this.source)}, ligne ${ligneLocale(f.ligne)}) */`;
    if (this.rapides.has(f.nom)) {
      // Trois morceaux : la version en doubles (f_d), la voie rapide en entiers machine (f_e), l'aiguillage (f).
      const c = this.nomsFonctions.get(f.nom)!;
      this.versionDouble = true;
      let d: { entete: string; texte: string };
      try {
        d = this.corpsDeFonction({ nom: f.nom, nomC: `${c}_d`, parametres, corps: f.corps, ligneDebut: f.ligne, retour: sig.retour, ...(retourEntier ? { retourEntier } : {}), commentaire });
      } finally {
        this.versionDouble = false;
      }
      const noms = new Portee(new Set(this.nomsFonctions.values()));
      const paramsC = f.parametres.map((q) => noms.nomLibre(q.nom));
      const e = versionEntiere(f, c, this.nomsFonctions, paramsC);
      const a = aiguillage(f, c, paramsC);
      this.prototypes.push(`${d.entete};`, e.prototype, a.prototype);
      return `${d.texte}\n${e.texte}\n${a.texte}`;
    }
    const retourForme = this.formes.retours.get(f.nom);
    const formesLocales = this.formes.locales.get(f.nom);
    const r = this.corpsDeFonction({ nom: f.nom, parametres, corps: f.corps, ligneDebut: f.ligne, retour: sig.retour, ...(retourEntier ? { retourEntier } : {}), ...(retourForme !== undefined ? { retourForme } : {}), ...(formesLocales ? { formesLocales } : {}), commentaire });
    this.prototypes.push(`${r.entete};`);
    return r.texte;
  }

  programme(): string {
    this.retourBornes = undefined;
    this.retourBornesNatif = undefined;
    const prog = this.application.programme!;
    const formesLocales = this.formes.locales.get(PROGRAMME);
    const r = this.corpsDeFonction({ nom: 'programme_humalis', parametres: [{ nom: 'arguments', type: { genre: 'liste', de: { genre: 'texte' } } }], corps: prog.corps, ligneDebut: prog.ligne, retour: undefined, vide: true, ...(formesLocales ? { formesLocales } : {}), commentaire: `/* programme : (${enCommentaire(this.source)}, ligne ${ligneLocale(prog.ligne)}) */` });
    this.prototypePrincipal = `${r.entete};`;
    return r.texte;
  }

  private prototypePrincipal = 'static void programme_humalis(HValeur arguments);';

  /**
   * Les fiches à forme fixe du programme (formes.ts) : chaque forme est une structure C, avec ses outils. Elles vivent
   * dans les blocs de la réserve (humalis.h), se libèrent sans récursion (une pile), et sont converties en fiches
   * génériques là où le programme attend une valeur générique (hf_en_valeur), avec les mêmes clés dans le même ordre.
   */
  private codeFormes(): string {
    const formes = this.formes.formes;
    if (formes.length === 0) return '';
    const typeC = (c: Forme['champs'][number]) => (c.sorte === 'forme' ? `HF_${c.forme} *` : c.sorte === 'n' ? 'double ' : 'bool ');
    const decrire = (c: Forme['champs'][number]) => (c.sorte === 'forme' ? `une fiche de la forme ${c.forme} ou rien` : c.sorte === 'n' ? 'un nombre' : 'un booléen');
    const l: string[] = [];
    l.push('/* ─── Les fiches à forme fixe ──────────────────────────────────────── */');
    l.push('');
    l.push('/*');
    l.push(' * Une fiche écrite dont chaque champ garde toujours la même sorte est une structure C : sa tête (le compte de ses');
    l.push(' * références, et H_FORME avec le numéro de sa forme), puis ses champs. Là où le programme attend une valeur');
    l.push(' * générique (afficher, une liste…), elle est convertie en fiche, avec les mêmes clés dans le même ordre.');
    l.push(' */');
    for (const f of formes) l.push(`typedef struct HF_${f.numero} HF_${f.numero};`);
    for (const f of formes) {
      const noms = this.champsC.get(f.numero)!;
      l.push('');
      l.push(`/* La forme ${f.numero} : « fiche avec ${enCommentaire(f.champs.map((c) => `${c.nom} …`).join(' et '))} » ; ${enCommentaire(f.champs.map((c) => `${c.nom} : ${decrire(c)}`).join(', '))}. */`);
      l.push(`struct HF_${f.numero} {`, '  HObjet tete;', ...f.champs.map((c, i) => `  ${typeC(c)}${noms[i]};`), '};');
      l.push(`static HCle hf_cles_${f.numero}[] = {${f.champs.map((c) => `{${chaineC(camel(c.nom))}, NULL}`).join(', ')}};`);
    }
    l.push('', 'H_PEUT_SERVIR static void hf_liberer(HObjet *o);', 'H_PEUT_SERVIR static HValeur hf_en_valeur(HObjet *racine);');
    l.push(`
/* Rend une référence : à zéro, la fiche et celles qu'elle était seule à tenir partent (hf_liberer). */
H_PEUT_SERVIR static inline void hf_lacher(HObjet *o) {
  if (o && --o->references == 0) hf_liberer(o);
}

/* Une case de variable reçoit une fiche de forme (ou rien) : l'ancienne valeur est rendue. */
H_PEUT_SERVIR static inline void hf_poser(HValeur *c, HObjet *o) {
  HValeur ancienne = *c;
  if (o) {
    HValeur v = { H_FORME, { .o = o } };
    *c = v;
  } else *c = H_RIEN_V;
  if (ancienne.genre == H_FORME) hf_lacher(ancienne.v.o);
}

/* Une fiche neuve gardée par la zone jusqu'à la fin de l'instruction (même si une erreur remonte avant). */
H_PEUT_SERVIR static inline void hf_zone(HObjet *o) {
  if (o) {
    HValeur v = { H_FORME, { .o = o } };
    h_temporaire(v);
  }
}`);
    for (const f of formes) {
      const k = f.numero;
      const noms = this.champsC.get(k)!;
      // Les valeurs reçues portent un préfixe : un champ peut s'appeler « x » ou « f ».
      const params = f.champs.map((c, i) => `${typeC(c)}v_${noms[i]}`).join(', ');
      l.push(`
/* La forme ${k} : créer (une référence possédée), garder, lire un champ (sur rien : l'erreur habituelle), convertir. */
H_PEUT_SERVIR static inline HF_${k} *hf_creer_${k}(${params}) {
  HF_${k} *hf_x = h_bloc_prendre(sizeof *hf_x);
  H_FORME_NAISSANCE();
  hf_x->tete.references = 1;
  hf_x->tete.genre = H_FORME | (${k}u << 8);
${noms.map((n) => `  hf_x->${n} = v_${n};`).join('\n')}
  return hf_x;
}
H_PEUT_SERVIR static inline HF_${k} *hf_garder_${k}(HF_${k} *x) {
  if (x) x->tete.references++;
  return x;
}
H_PEUT_SERVIR static inline HF_${k} *h_lire_f${k}(HF_${k} *x, const char *champ) {
  if (!x) h_champ_rien(champ);
  return x;
}
H_PEUT_SERVIR static inline HF_${k} *hf_case_${k}(const HValeur *c) { return c->genre == H_FORME ? (HF_${k} *)c->v.o : NULL; }
H_PEUT_SERVIR static inline void hf_poser_${k}(HValeur *c, HF_${k} *x) { hf_poser(c, (HObjet *)x); }
H_PEUT_SERVIR static inline HF_${k} *hf_zone_${k}(HF_${k} *x) {
  hf_zone((HObjet *)x);
  return x;
}
H_PEUT_SERVIR static inline HValeur hf_valeur_${k}(HF_${k} *x) { return hf_en_valeur((HObjet *)x); }
H_PEUT_SERVIR static inline HValeur hf_rendue_${k}(HF_${k} *x) {
  HValeur v = hf_en_valeur((HObjet *)x);
  hf_lacher((HObjet *)x);
  return v;
}`);
    }
    const formesDe = (f: Forme) => f.champs.map((c, i) => ({ ...c, c: this.champsC.get(f.numero)![i]! })).filter((c) => c.sorte === 'forme');
    l.push(`
/* La pile des fiches à parcourir : sur la pile C d'abord, puis dans le tas si l'arbre est profond. */
H_PEUT_SERVIR static HObjet **hf_pile_agrandir(HObjet **pile, HObjet **locale, size_t *capacite) {
  HObjet **neuve = h_memoire_agrandir(pile == locale ? NULL : pile, *capacite * 2 * sizeof *neuve);
  if (pile == locale) for (size_t i = 0; i < *capacite; i++) neuve[i] = locale[i];
  *capacite *= 2;
  return neuve;
}
#define HF_POUSSER(y) do { HObjet *hf_y = (HObjet *)(y); if (hf_y && --hf_y->references == 0) { if (n == capacite) pile = hf_pile_agrandir(pile, locale, &capacite); pile[n++] = hf_y; } } while (0)

/* Une fiche de forme que plus rien ne tient : rendue à la réserve, puis celles qu'elle était seule à tenir, sans récursion. */
static void hf_liberer(HObjet *o) {
  HObjet *locale[64], **pile = locale;
  size_t n = 0, capacite = 64;
  (void)capacite;
  pile[n++] = o;
  while (n > 0) {
    HObjet *x = pile[--n];
    switch (x->genre >> 8) {
${formes.map((f) => {
  const enfants = formesDe(f);
  return `      case ${f.numero}: {
        HF_${f.numero} *f = (HF_${f.numero} *)x;
${enfants.map((c, i) => `        HObjet *e${i} = (HObjet *)f->${c.c};`).join('\n')}${enfants.length ? '\n' : ''}        h_bloc_rendre(f, sizeof *f);
        H_FORME_MORT();
${enfants.map((_, i) => `        HF_POUSSER(e${i});`).join('\n')}${enfants.length ? '\n' : ''}        break;
      }`;
}).join('\n')}
      default:
        break;
    }
  }
  if (pile != locale) h_memoire_rendre(pile);
}

/* La conversion en fiches génériques : chaque fiche de forme une fois (une fiche partagée le reste), sans récursion. */
typedef struct { HObjet *o; HValeur v; } HfVu;
H_PEUT_SERVIR static HValeur *hf_vu(HfVu *vus, size_t places, HObjet *o) {
  uint64_t h = ((uint64_t)(uintptr_t)o >> 4) * 0x9E3779B97F4A7C15ull;
  for (size_t i = (size_t)(h >> 32) & (places - 1);; i = (i + 1) & (places - 1)) {
    if (vus[i].o == o) return &vus[i].v;
    if (!vus[i].o) return NULL;
  }
}
H_PEUT_SERVIR static HValeur hf_lu(HfVu *vus, size_t places, HObjet *o) { return o ? *hf_vu(vus, places, o) : H_RIEN_V; }
H_PEUT_SERVIR static HfVu *hf_vus_neufs(size_t places) {
  HfVu *vus = h_memoire_agrandir(NULL, places * sizeof *vus);
  for (size_t i = 0; i < places; i++) vus[i].o = NULL;
  return vus;
}
#define HF_VOIR(y) do { HObjet *hf_y = (HObjet *)(y); if (hf_y && !hf_vu(vus, places, hf_y)) { if (n == capacite) pile = hf_pile_agrandir(pile, locale, &capacite); pile[n++] = hf_y; } } while (0)

static HValeur hf_en_valeur(HObjet *racine) {
  if (!racine) return H_RIEN_V;
  size_t places = 64, vus_nombre = 0, n = 0, capacite = 64;
  HfVu *vus = hf_vus_neufs(places);
  HObjet *locale[64], **pile = locale;
  (void)capacite;
  pile[n++] = racine;
  while (n > 0) {
    HObjet *x = pile[n - 1];
    if (hf_vu(vus, places, x)) {
      n--;
      continue;
    }
    /* Les champs de forme d'abord : la fiche se convertit quand ils le sont tous. */
    size_t avant = n;
    switch (x->genre >> 8) {
${formes.map((f) => `      case ${f.numero}: {${formesDe(f).length ? `
        HF_${f.numero} *f = (HF_${f.numero} *)x;
${formesDe(f).map((c) => `        HF_VOIR(f->${c.c});`).join('\n')}\n      ` : ' '}break;${formesDe(f).length ? '\n      ' : ' '}}`).join('\n')}
      default:
        break;
    }
    if (n != avant) continue;
    n--;
    HValeur v = H_RIEN_V;
    switch (x->genre >> 8) {
${formes.map((f) => {
  const noms = this.champsC.get(f.numero)!;
  const valeurs = f.champs.map((c, i) => (c.sorte === 'forme' ? `hf_lu(vus, places, (HObjet *)f->${noms[i]})` : c.sorte === 'n' ? `h_nombre(f->${noms[i]})` : `h_booleen(f->${noms[i]})`));
  return `      case ${f.numero}: {
        HF_${f.numero} *f = (HF_${f.numero} *)x;
        v = h_fiche_cles(${f.champs.length}, hf_cles_${f.numero}, (HValeur[]){${valeurs.join(', ')}});
        break;
      }`;
}).join('\n')}
      default:
        break;
    }
    if ((vus_nombre + 1) * 2 > places) {
      HfVu *anciens = vus;
      size_t anciennes = places;
      places *= 2;
      vus = hf_vus_neufs(places);
      for (size_t i = 0; i < anciennes; i++) {
        if (anciens[i].o) {
          size_t j = (size_t)((((uint64_t)(uintptr_t)anciens[i].o >> 4) * 0x9E3779B97F4A7C15ull) >> 32) & (places - 1);
          while (vus[j].o) j = (j + 1) & (places - 1);
          vus[j] = anciens[i];
        }
      }
      h_memoire_rendre(anciens);
    }
    uint64_t h = ((uint64_t)(uintptr_t)x >> 4) * 0x9E3779B97F4A7C15ull;
    size_t j = (size_t)(h >> 32) & (places - 1);
    while (vus[j].o) j = (j + 1) & (places - 1);
    vus[j].o = x;
    vus[j].v = v;
    vus_nombre++;
  }
  HValeur r = *hf_vu(vus, places, racine);
  h_memoire_rendre(vus);
  if (pile != locale) h_memoire_rendre(pile);
  return r;
}
#undef HF_POUSSER
#undef HF_VOIR
`);
    return `${l.join('\n')}
`;
  }

  /** Tout programme.c. */
  generer(): string {
    const fonctions = this.application.fonctions.map((f) => this.fonction(f));
    const principal = this.programme();
    return `/*
 * Produit par Humalis depuis ${enCommentaire(this.source)} : un programme en C.
 * Compilez-le avec : make   (la commande cc équivalente est dans LISEZMOI.md)
 *
 * Chaque valeur est un HValeur (voir humalis.h). Une variable Humalis est un pointeur vers sa case : *total lit la
 * valeur, h_changer(total, …) la change. h_vider(cadre) libère d'un coup les valeurs intermédiaires d'une instruction.
 */
#include "humalis.h"
#include <stddef.h>
${utiliseTableaux([this.application.programme, this.application.fonctions]) ? '#include "humalis-tableaux.h"\n' : ''}${(() => {
  const racines = [this.application.programme, this.application.fonctions];
  const h = utiliseHighs(racines);
  const o = utiliseOrTools(racines);
  if (!h && !o) return '';
  return C_OPTIM_COMMUN_AIDES + (h ? C_OPTIM_HIGHS_AIDES : '') + (o ? C_OPTIM_ORTOOLS_AIDES : '') + '\n';
})()}${utiliseSymbolique([this.application.programme, this.application.fonctions]) ? C_SYMBOLIQUE_AIDES + '\n' : ''}${utiliseVision([this.application.programme, this.application.fonctions]) ? '#include "humalis-vision-c.h"\n' : ''}${this.externes.size ? `\n/* ─── Les fonctions C appelées (« utiliser bibliotheque ») ──────────── */\n\n${[...this.externes].join('\n')}\n` : ''}${this.formes.formes.length ? `\n${this.codeFormes()}` : ''}
/* ─── Les déclarations ─────────────────────────────────────────────── */

${this.prototypes.join('\n')}
${this.prototypePrincipal}
${this.statiques.length ? `\n${this.statiques.join('\n')}\n` : ''}
${this.tirees.length ? `\n/* ─── Les fonctions sans nom et les conditions des « dont » ─────────── */\n\n${this.avecCarte ? `${C_CARTE_INCLURE}\n` : ''}${this.tirees.join('\n')}` : ''}
/* ─── Les fonctions du fichier ─────────────────────────────────────── */

${fonctions.join('\n')}
/* ─── Le programme ─────────────────────────────────────────────────── */

${principal}
int main(int argc, char **argv) {
${this.formes.formes.length ? '  h_formes_liberer = hf_liberer;\n' : ''}  return h_lancer(argc, argv, programme_humalis);
}
`;
  }

  /** Un corps d'un micrologiciel (le tour d'une tâche, une interruption, le démarrage) : une fonction C sans paramètre. */
  corpsCarte(nom: string, corps: Action[], ligne: number, commentaire: string): string {
    if (carteEnCours) carteEnCours.champs = undefined;
    this.retourBornes = undefined;
    this.retourBornesNatif = undefined;
    const r = this.corpsDeFonction({ nom, parametres: [], corps, ligneDebut: ligne, retour: undefined, vide: true, commentaire: `/* ${enCommentaire(commentaire)} (${enCommentaire(this.source)}, ligne ${ligneLocale(ligne)}) */` });
    this.prototypes.push(`${r.entete};`);
    return r.texte;
  }

  /**
   * Tout programme.c d'un micrologiciel : les variables de la carte, les fonctions du fichier, les corps de la carte
   * (écrits par `corps`, après les fonctions), puis la description de la carte (`description`, qui voit leur texte).
   */
  genererCarte(variables: string, corps: () => string[], description: (code: string) => string): string {
    const fonctions = this.application.fonctions.map((f) => this.fonction(f));
    const corpsCarte = corps();
    const code = `/*
 * Produit par Humalis depuis ${enCommentaire(this.source)} : le micrologiciel, en C.
 * Chaque tâche, chaque interruption et le démarrage sont une fonction C ; la description de la carte est à la fin.
 * Les valeurs sont des HValeur (voir humalis.h) ; sur la carte, chaque tâche a sa zone de mémoire (humalis-carte.h).
 */
#include "humalis.h"
#include <stddef.h>
${utiliseVision([this.application.micrologiciel, this.application.fonctions]) ? '#include "humalis-vision-c.h"\n' : ''}${this.externes.size ? `\n/* ─── Les fonctions C appelées (« utiliser bibliotheque ») ──────────── */\n\n${[...this.externes].join('\n')}\n` : ''}
/* ─── Les variables de la carte ────────────────────────────────────── */

${variables}
/* ─── Les déclarations ─────────────────────────────────────────────── */

${this.prototypes.join('\n')}
${this.statiques.length ? `\n${this.statiques.join('\n')}\n` : ''}
${this.tirees.length ? `\n/* ─── Les fonctions sans nom et les conditions des « dont » ─────────── */\n\n${this.tirees.join('\n')}` : ''}
/* ─── Les fonctions du fichier ─────────────────────────────────────── */

${fonctions.join('\n')}
/* ─── Le démarrage, les tâches, les interruptions et les minuteries ─── */

${corpsCarte.join('\n')}
`;
    return code + description(code);
  }
}

/** Les options du WebAssembly : setjmp/longjmp par les exceptions de wasm, et 8 Mo de pile (64 Ko par défaut). */
export const OPTIONS_WASM = ['-O2', '-std=c11', '-ffp-contract=off', '-mllvm', '-wasm-enable-sjlj', '-Wl,-z,stack-size=8388608'];

/** Lance programme.wasm avec Node (WASI) : les arguments, l'environnement, les fichiers et le code de sortie. */
export const LANCER_WASM = `// Produit par Humalis : lance programme.wasm avec Node (WASI), sans autre outil.
//   node lancer.mjs premier-argument deuxieme-argument
// WASI est encore marqué « expérimental » dans Node : son avertissement est tu.
process.removeAllListeners('warning');
const { readFile } = await import('node:fs/promises');
const { WASI } = await import('node:wasi');
const wasi = new WASI({
  version: 'preview1',
  args: ['programme', ...process.argv.slice(2)],
  // Le programme voit tout le disque, et part du dossier courant (PWD).
  env: { ...process.env, PWD: process.cwd() },
  preopens: { '/': '/' },
  returnOnExit: true,
});
const module = await WebAssembly.compile(await readFile(new URL('./programme.wasm', import.meta.url)));
const instance = await WebAssembly.instantiate(module, wasi.getImportObject());
process.exitCode = wasi.start(instance);
`;

/** Les bibliothèques nommées dans le programme, dans l'ordre de déclaration. */
export function bibliothequesDeclarees(application: Application): string[] {
  return [...new Set(application.fonctions.flatMap((f) => (f.externe?.web === undefined ? f.externe?.bibliotheque ?? [] : [])))];
}

/** Les bibliothèques C à lier (-lm, puis celles de « utiliser bibliotheque »). */
export function bibliothequesC(application: Application): string[] {
  return [...new Set(['m', ...(utiliseArchives([application.programme, application.fonctions]) ? ['z'] : []), ...bibliothequesDeclarees(application)])];
}

/** Les fichiers C écrits à la main, avec leur en-tête s'il a été fourni. */
export function fichiersC(application: Application): Map<string, string> {
  const fichiers = new Map<string, string>();
  for (const fonction of application.fonctions) {
    const fichier = fonction.externe?.fichier;
    if (!fichier?.sortie || fichier.contenu === undefined) continue;
    fichiers.set(fichier.sortie, fichier.contenu);
    if (fichier.entete !== undefined) fichiers.set(fichier.sortie.replace(/\.c$/, '.h'), fichier.entete);
  }
  return fichiers;
}

/** « utiliser bibliotheque » sur une autre cible que C : refusé, avec la ligne de chaque fonction C. */
export function verifierBibliothequesHorsC(application: Application, cible: string): Diagnostic[] {
  return application.fonctions
    .filter((f) => f.externe && f.externe.web === undefined)
    .map((f) => f.externe?.fichier
      ? { gravite: 'erreur' as const, ligne: f.ligne, message: `la fonction « ${f.nom} » vient de « utiliser code c » : compilez avec --cible programme --natif ou --cible carte. La cible ${nomMontre(cible)} ne sait pas appeler ce fichier C.` }
      : ({ gravite: 'erreur' as const, ligne: f.ligne, message: `la fonction « ${f.nom} » vient de la bibliothèque C « ${f.externe!.bibliotheque} » (${f.externe!.symbole}) : elle n'existe que dans un programme natif. La cible ${nomMontre(cible)} ne sait pas appeler du C ; compilez avec --cible programme --natif.` }));
}

/** Ce que la cible C ne sait pas encore faire : une erreur par endroit, avec sa ligne. Rien n'est écrit s'il y en a. */
export function verifierPourC(application: Application, source = 'programme.humalis', options: { wasm?: boolean } = {}): Diagnostic[] {
  if (!application.programme) {
    return [...refusAgentsAppareil(application, 'en C natif'), { gravite: 'erreur', ligne: 1, message: 'ce fichier n\'a pas de bloc « programme : » : la cible C produit un programme depuis ce bloc (programme : puis ses actions, décalées).' }];
  }
  if (application.iasAppareil?.length) {
    return [...refusAgentsAppareil(application, 'en C natif'), ...application.iasAppareil.map((ia) => ({
      gravite: 'erreur' as const,
      ligne: ia.ligne,
      message: `cible C : « ia "${ia.nom}" sur l'appareil » n'est pas encore disponible en C natif.`,
    }))];
  }
  // « utiliser bibliotheque … depuis web » : du JavaScript, chargé par une page ; un programme C ne le lie pas.
  const web = application.fonctions.filter((f) => f.externe?.web !== undefined);
  if (web.length > 0) {
    return web.map((f) => ({ gravite: 'erreur' as const, ligne: f.ligne, message: `cible C : la fonction « ${f.nom} » vient de la bibliothèque web « ${f.externe!.bibliotheque} » : une bibliothèque JavaScript ne se lie pas à un programme C. Écrivez « utiliser bibliotheque "…" : » sans « depuis web » pour une bibliothèque C.` }));
  }
  const g = new GenerateurC(application, source, Boolean(options.wasm));
  g.generer();
  const vus = new Set<string>();
  return g.refus
    .filter((r) => {
      const cle = `${r.ligne}:${r.message}`;
      if (vus.has(cle)) return false;
      vus.add(cle);
      return true;
    })
    .map((r) => ({ gravite: 'erreur' as const, ligne: r.ligne || application.programme!.ligne, message: `cible C : ${r.message}` }));
}

/** Vrai si le programme C utilise des matrices ou le produit scalaire (accélérés par BLAS/LAPACK). */
export function utiliseMatricesC(application: Application): boolean {
  return utiliseMatrices([application.programme, application.fonctions]);
}

/** Vrai si le code C produit appelle une des fonctions mathématiques arrondies exactement. */
export function codeUtiliseMathsExactes(code: string): boolean {
  return /\b(H_SINUS|H_COSINUS|H_TANGENTE|H_EXP|h_puissance(?:_n)?|h_logarithme(?:_n)?|h_test_student|h_transformee_fourier|h_spectre|h_transformee_inverse_fourier|h_resoudre_edo)\b/.test(code);
}

/** Les fichiers du programme C : programme.c, l'exécution (humalis.h, humalis.c), un Makefile et un LISEZMOI. */
export function genererProgrammeC(application: Application, options: { nom: string; source: string }): Map<string, string> {
  const g = new GenerateurC(application, options.source);
  const code = g.generer();
  const avecArchives = utiliseArchives([application.programme, application.fonctions]);
  const avecMatrices = utiliseMatricesC(application);
  const avecMaths = codeUtiliseMathsExactes(code);
  const natifs = fichiersC(application);
  if (avecMaths) {
    for (const [k, v] of Object.entries(FICHIERS_MATHS_C)) natifs.set(k, v);
  }
  // Les tableaux de données : humalis-tableaux.c, lié à la bibliothèque C de DuckDB (dossier DUCKDB_C).
  const avecTableaux = utiliseTableaux([application.programme, application.fonctions]);
  if (avecTableaux) {
    natifs.set('humalis-tableaux.h', C_TABLEAUX_H);
    natifs.set('humalis-tableaux.c', C_TABLEAUX);
  }
  // L'optimisation mathématique : HiGHS (humalis-optim.c) et/ou OR-Tools (humalis-ortools.cpp), uniquement si utilisés.
  const avecHighs = utiliseHighs([application.programme, application.fonctions]);
  const avecOrTools = utiliseOrTools([application.programme, application.fonctions]);
  if (avecHighs) {
    natifs.set('humalis-optim.h', HUMALIS_OPTIM_H);
    natifs.set('humalis-optim.c', HUMALIS_OPTIM_C);
  }
  if (avecOrTools) {
    natifs.set('humalis-ortools.h', HUMALIS_ORTOOLS_H);
    natifs.set('humalis-ortools.cpp', HUMALIS_ORTOOLS_CPP);
  }
  // La vision : enveloppe C autour d'OpenCV 5.1.0 (humalis-vision.h/.cpp + humalis-vision-c.h/.c).
  const avecVision = utiliseVision([application.programme, application.fonctions]);
  if (avecVision) {
    natifs.set('humalis-vision.h', HUMALIS_VISION_H);
    natifs.set('humalis-vision.cpp', HUMALIS_VISION_CPP);
    natifs.set('humalis-vision-c.h', C_VISION_H);
    natifs.set('humalis-vision-c.c', C_VISION_C);
  }
  const avecSymbolique = utiliseSymbolique([application.programme, application.fonctions]);
  if (avecSymbolique) {
    natifs.set('humalis-symbolique.h', HUMALIS_SYMBOLIQUE_H);
    natifs.set('humalis-symbolique.cpp', HUMALIS_SYMBOLIQUE_CPP);
  }
  const avecCpp = avecVision || avecOrTools || avecSymbolique;
  const avecNatifs = [...natifs.keys()].filter((f) => f.endsWith('.c')).map((f) => ' ' + f).join('');
  const prerequis = [...natifs.keys()].map((f) => ' ' + f).join('');
  const blocBlas = avecMatrices ? `
# Calcul matriciel accéléré par BLAS/LAPACK (Accelerate sur macOS, OpenBLAS ailleurs).
# Passez BLAS=0 (make BLAS=0) pour forcer le calcul en C pur sans bibliothèque externe.
BLAS ?= 1
ifeq ($(BLAS),1)
UNAME_S := $(shell uname -s)
ifeq ($(UNAME_S),Darwin)
BLAS_CFLAGS ?= -DH_BLAS_ACCELERATE -DACCELERATE_NEW_LAPACK
BLAS_LDLIBS ?= -framework Accelerate
else
OPENBLAS_LIBS := $(shell pkg-config --libs openblas 2>/dev/null)
ifneq ($(OPENBLAS_LIBS),)
BLAS_CFLAGS ?= -DH_BLAS_OPENBLAS
BLAS_LDLIBS ?= $(OPENBLAS_LIBS)
else
BLAS_CFLAGS ?= -DH_SANS_BLAS
BLAS_LDLIBS ?=
endif
endif
else
BLAS_CFLAGS ?= -DH_SANS_BLAS
BLAS_LDLIBS ?=
endif
` : '';
  const cflagsBlas = avecMatrices ? ' $(BLAS_CFLAGS)' : '';
  const ldlibsBlas = avecMatrices ? ' $(BLAS_LDLIBS)' : '';
  const blocCpp = avecCpp ? `
CXX ?= c++
CXXFLAGS ?= -O2 -std=c++17 -Wall
` : '';
  const blocVision = avecVision ? `
# Vision par ordinateur : enveloppe C++ autour d'OpenCV 5.1.0 (core, imgproc, objdetect, imgcodecs, calib, video, dnn).
# Indiquez OPENCV_PREFIX=/dossier/opencv-5.1.0 (sinon pkg-config opencv5/opencv4 est interrogé).
ifdef OPENCV_PREFIX
VISION_CXXFLAGS := -I$(OPENCV_PREFIX)/include/opencv5 -I$(OPENCV_PREFIX)/include/opencv4 -I$(OPENCV_PREFIX)/include
VISION_LIBDIR := $(OPENCV_PREFIX)/lib
VISION_3PDIR := $(OPENCV_PREFIX)/lib/opencv5/3rdparty
VISION_3PDIR4 := $(OPENCV_PREFIX)/lib/opencv4/3rdparty
VISION_LIBS_CANDIDATES := opencv_dnn opencv_calib opencv_video opencv_objdetect opencv_features opencv_geometry opencv_flann opencv_imgcodecs opencv_imgproc opencv_core
VISION_3P_ALL := $(wildcard $(VISION_3PDIR)/lib*.a $(VISION_3PDIR4)/lib*.a)
VISION_3P_ZLIB := $(filter %/libzlib.a,$(VISION_3P_ALL))
VISION_3P_RESTE := $(filter-out %/libzlib.a,$(VISION_3P_ALL))
VISION_LDLIBS := -L$(VISION_LIBDIR) -L$(VISION_3PDIR) -L$(VISION_3PDIR4) $(foreach l,$(VISION_LIBS_CANDIDATES),$(if $(wildcard $(VISION_LIBDIR)/lib$(l).*),-l$(l))) $(VISION_3P_RESTE) $(VISION_3P_ZLIB) -Wl,-rpath,$(abspath $(VISION_LIBDIR))
else
VISION_CXXFLAGS := $(shell pkg-config --cflags opencv5 2>/dev/null || pkg-config --cflags opencv4 2>/dev/null)
VISION_LDLIBS := $(shell pkg-config --libs opencv5 2>/dev/null || pkg-config --libs opencv4 2>/dev/null)
endif
` : '';
  const ldlibsVision = avecVision ? ' $(VISION_LDLIBS)' : '';
  const cSources = [...natifs.keys()].filter((f) => f.endsWith('.c'));
  const cppObjets = (suffixe: string) => [
    ...(avecVision ? [`humalis-vision${suffixe}.o`] : []),
    ...(avecOrTools ? [`humalis-ortools${suffixe}.o`] : []),
    ...(avecSymbolique ? [`humalis-symbolique${suffixe}.o`] : []),
  ];
  const cppEtapes = (optionsCpp: string, suffixe: string) => [
    ...(avecVision ? [`\t$(CXX) ${optionsCpp} $(VISION_CXXFLAGS) -c humalis-vision.cpp -o humalis-vision${suffixe}.o\n`] : []),
    ...(avecOrTools ? [`\t$(CXX) ${optionsCpp} $(ORTOOLS_CXXFLAGS) -c humalis-ortools.cpp -o humalis-ortools${suffixe}.o\n`] : []),
    ...(avecSymbolique ? [`\t$(CXX) ${optionsCpp} $(SYMENGINE_CXXFLAGS) -c humalis-symbolique.cpp -o humalis-symbolique${suffixe}.o\n`] : []),
  ].join('');
  const reglesCompilation = avecCpp
    ? `programme: programme.c humalis.c humalis.h${prerequis}
${cppEtapes('$(CXXFLAGS)', '')}\t$(CC) $(CPPFLAGS) $(CFLAGS)${cflagsBlas} -c programme.c -o programme.o
\t$(CC) $(CPPFLAGS) $(CFLAGS)${cflagsBlas} -c humalis.c -o humalis.o
${cSources.map((f) => `\t$(CC) $(CPPFLAGS) $(CFLAGS)${cflagsBlas} -c ${f} -o ${f.replace(/\.c$/, '.o')}\n`).join('')}\t$(CXX) -pthread -o programme programme.o humalis.o${cSources.map((f) => ' ' + f.replace(/\.c$/, '.o')).join('')} ${cppObjets('').join(' ')} $(LDLIBS)${ldlibsBlas}${ldlibsVision}

verifier: programme.c humalis.c humalis.h${prerequis}
${cppEtapes('-O1 -g -std=c++17 -fsanitize=address,undefined -fno-omit-frame-pointer', '-verif')}\t$(CC) $(CPPFLAGS) -O1 -g -std=c11 -ffp-contract=off -pthread -fsanitize=address,undefined -fno-omit-frame-pointer${cflagsBlas} -c programme.c -o programme-verif.o
\t$(CC) $(CPPFLAGS) -O1 -g -std=c11 -ffp-contract=off -pthread -fsanitize=address,undefined -fno-omit-frame-pointer${cflagsBlas} -c humalis.c -o humalis-verif.o
${cSources.map((f) => `\t$(CC) $(CPPFLAGS) -O1 -g -std=c11 -ffp-contract=off -pthread -fsanitize=address,undefined -fno-omit-frame-pointer${cflagsBlas} -c ${f} -o ${f.replace(/\.c$/, '-verif.o')}\n`).join('')}\t$(CXX) -pthread -fsanitize=address,undefined -o programme-verifie programme-verif.o humalis-verif.o${cSources.map((f) => ' ' + f.replace(/\.c$/, '-verif.o')).join('')} ${cppObjets('-verif').join(' ')} $(LDLIBS)${ldlibsBlas}${ldlibsVision}

deboguer: programme.c humalis.c humalis.h${prerequis}
${cppEtapes('-O0 -g -std=c++17', '-debog')}\t$(CC) $(CPPFLAGS) -O0 -g -std=c11 -ffp-contract=off -pthread${cflagsBlas} -c programme.c -o programme-debog.o
\t$(CC) $(CPPFLAGS) -O0 -g -std=c11 -ffp-contract=off -pthread${cflagsBlas} -c humalis.c -o humalis-debog.o
${cSources.map((f) => `\t$(CC) $(CPPFLAGS) -O0 -g -std=c11 -ffp-contract=off -pthread${cflagsBlas} -c ${f} -o ${f.replace(/\.c$/, '-debog.o')}\n`).join('')}\t$(CXX) -pthread -o programme-debogue programme-debog.o humalis-debog.o${cSources.map((f) => ' ' + f.replace(/\.c$/, '-debog.o')).join('')} ${cppObjets('-debog').join(' ')} $(LDLIBS)${ldlibsBlas}${ldlibsVision}`
    : `programme: programme.c humalis.c humalis.h${prerequis}
\t$(CC) $(CPPFLAGS) $(CFLAGS)${cflagsBlas} -o programme programme.c humalis.c${avecNatifs} $(LDLIBS)${ldlibsBlas}

verifier: programme.c humalis.c humalis.h${prerequis}
\t$(CC) $(CPPFLAGS) -O1 -g -std=c11 -ffp-contract=off -pthread -fsanitize=address,undefined -fno-omit-frame-pointer${cflagsBlas} -o programme-verifie programme.c humalis.c${avecNatifs} $(LDLIBS)${ldlibsBlas}

deboguer: programme.c humalis.c humalis.h${prerequis}
\t$(CC) $(CPPFLAGS) -O0 -g -std=c11 -ffp-contract=off -pthread${cflagsBlas} -o programme-debogue programme.c humalis.c${avecNatifs} $(LDLIBS)${ldlibsBlas}`;
  const makefile = `# Produit par Humalis depuis ${enCommentaire(options.source)}.
#   make            le programme (./programme)
#   make verifier   avec AddressSanitizer et LeakSanitizer (fuites et accès hors des bornes)
#   make deboguer   pour lldb ou gdb (./programme-debogue) : points d'arrêt sur les lignes de ${enCommentaire(options.source)}
#   make wasm       en WebAssembly (programme.wasm, lancé par : node lancer.mjs), avec wasi-sdk (WASI_SDK_PATH)
CC ?= cc
CFLAGS ?= -O2 -std=c11 -ffp-contract=off -Wall -pthread
LDLIBS = ${bibliothequesC(application).map((b) => `-l${b}`).join(' ')}${avecTableaux ? `
# Les tableaux de données : la bibliothèque C de DuckDB (duckdb.h et libduckdb), dans ce dossier.
DUCKDB_C ?= duckdb
CPPFLAGS += -I$(DUCKDB_C)
LDLIBS += -L$(DUCKDB_C) -lduckdb -Wl,-rpath,$(abspath $(DUCKDB_C))` : ''}${avecHighs ? `
# L'optimisation linéaire et entière : bibliothèque statique HiGHS 1.16.1 (variante MIT).
HIGHS_C ?= highs
CPPFLAGS += -I$(HIGHS_C)/include/highs
UNAME_OPTIM := $(shell uname -s)
ifeq ($(UNAME_OPTIM),Darwin)
LDLIBS += $(HIGHS_C)/lib/libhighs.a -lc++
else
LDLIBS += $(HIGHS_C)/lib/libhighs.a -lstdc++
endif` : ''}${avecOrTools ? `
# L'optimisation combinatoire, tournées et emplois du temps : Google OR-Tools 9.15 (Apache 2.0).
ORTOOLS_C ?= ortools
ORTOOLS_CXXFLAGS ?= -DOR_PROTO_DLL= -I. -I$(ORTOOLS_C)/include
LDLIBS += -L$(ORTOOLS_C)/lib -lortools -lprotobuf -labsl_log_internal_message -labsl_log_internal_check_op -labsl_raw_logging_internal -labsl_strings -labsl_time -Wl,-rpath,$(abspath $(ORTOOLS_C)/lib)` : ''}${avecSymbolique ? `
# Le calcul symbolique exact : SymEngine 0.15.0 (boostmp, MIT, sans GMP/FLINT/LGPL).
SYMENGINE_C ?= symengine
BOOST_INCLUDE ?= boost
SYMENGINE_CXXFLAGS ?= -I. -isystem $(SYMENGINE_C)/include -isystem $(BOOST_INCLUDE)
LDLIBS += $(SYMENGINE_C)/lib/libsymengine.a $(wildcard $(SYMENGINE_C)/lib/libteuchos.a)` : ''}
WASI_SDK_PATH ?= /opt/wasi-sdk
${blocBlas}${blocCpp}${blocVision}
${reglesCompilation}

wasm: programme.c humalis.c humalis.h${prerequis}
\t$(WASI_SDK_PATH)/bin/clang --target=wasm32-wasip1 ${OPTIONS_WASM.join(' ')} -o programme.wasm programme.c humalis.c${avecNatifs} $(LDLIBS) -lsetjmp

clean:
\trm -f programme programme-verifie programme-debogue programme.wasm${avecCpp ? ' *.o' : ''}

.PHONY: verifier deboguer clean
`;
  // La commande cc que lance « make » (les tableaux ajoutent l'en-tête et la bibliothèque de DuckDB).
  const duckdbC = '/dossier/de/duckdb';
  const commandeCc = ['cc -O2 -std=c11 -ffp-contract=off -pthread', ...(avecTableaux ? [`-I${duckdbC}`] : []), `-o programme programme.c humalis.c${avecNatifs}`,
    ...bibliothequesC(application).map((b) => '-l' + b), ...(avecTableaux ? [`-L${duckdbC} -lduckdb -Wl,-rpath,${duckdbC}`] : [])].join(' ');
  const lisezmoi = `# ${options.nom}

Un programme en C, produit par Humalis depuis \`${options.source}\`.

\`\`\`sh
make
./programme premier-argument deuxieme-argument
\`\`\`

${avecTableaux ? `Ses tableaux de données sont calculés par DuckDB : téléchargez sa bibliothèque C (\`libduckdb\` et \`duckdb.h\`,
sur duckdb.org), puis \`make DUCKDB_C=/dossier/de/duckdb\` (par défaut : le dossier \`duckdb\` à côté du programme).

` : ''}${avecArchives ? 'Les archives et gzip demandent zlib. ' : ''}${avecMatrices ? 'Les matrices utilisent Accelerate sur macOS ou OpenBLAS ailleurs (repli automatique en C pur si absent, ou \`make BLAS=0\`). ' : ''}Sans make, la même construction :

\`\`\`sh
${commandeCc}
\`\`\`

- \`programme.c\` : le programme, une fonction C par fonction Humalis ;
- \`humalis.h\`, \`humalis.c\` : l'exécution (les valeurs, les textes, les listes, les fichiers).

Sans ramasse-miettes : chaque valeur compte ses références et part dès qu'on ne la tient plus ; une liste partagée
est recopiée quand on la change (copie à l'écriture) ; les valeurs intermédiaires d'une instruction sont libérées
d'un coup à sa fin. \`make verifier\` construit le programme avec AddressSanitizer et LeakSanitizer.

\`make deboguer\` construit \`programme-debogue\` pour lldb ou gdb. Le C produit renvoie à \`${options.source}\` : un
point d'arrêt se pose sur sa ligne (\`lldb ./programme-debogue\`, puis \`b ${options.source}:7\` et \`run\`), le pas à pas va
d'une ligne Humalis à la suivante et les variables portent leur nom Humalis.

Le code de sortie est celui de \`quitter avec le code …\`, 0 quand le programme va jusqu'au bout, et 1 quand une
erreur l'arrête (le message, avec sa ligne dans \`${options.source}\`, est écrit sur la sortie d'erreur).
`;
  // Sans « lancer tache », suite productrice ni calcul « en parallele », le programme n'a qu'un fil : ses variables d'exécution sont de simples globales (plus rapides).
  const jsonProgramme = JSON.stringify([application.programme, application.fonctions]);
  const fils = application.fonctions.some((f) => f.suite) || /"type":"(lancementTache|tacheLancee)"/.test(jsonProgramme) || /"parallele":true/.test(jsonProgramme);
  const prefixeMaths = avecMaths ? '#ifndef H_MATHS_EXACTES\n#define H_MATHS_EXACTES 1\n#endif\n' : '';
  const entete = prefixeMaths + (fils ? HUMALIS_H : `/* Ce programme ne lance pas de tâche : un seul fil d'exécution. */\n#ifndef H_SANS_FILS\n#define H_SANS_FILS 1\n#endif\n${HUMALIS_H}`);
  const execution = nomme(code, 'h_trier_nombres') ? executionC(true) : HUMALIS_C;
  return new Map([
    ...natifs,
    ['programme.c', code],
    ['humalis.h', entete],
    ['humalis.c', avecArchives ? C_ARCHIVES_EN_TETE + execution + C_ARCHIVES : execution],
    ['Makefile', makefile],
    ['LISEZMOI.md', lisezmoi],
    // Lié à la bibliothèque C de DuckDB : ses licences et celles de ce qu'elle embarque.
    ...(utiliseTableaux([application.programme, application.fonctions]) ? [['LICENCES-TIERCES.md', licencesTiercesDuckdb('c')] as [string, string]] : []),
    ...(avecHighs || avecOrTools
      ? [['LICENCES-TIERCES-OPTIM.md', [avecHighs ? licencesTiercesHighs('c') : '', avecOrTools ? licencesTiercesOrTools() : ''].filter(Boolean).join('\n\n')] as [string, string]]
      : []),
    ...(avecSymbolique
      ? [['LICENCES-TIERCES-SYMBOLIQUE.md', licencesTiercesSymbolique('c')] as [string, string]]
      : []),
  ]);
}
