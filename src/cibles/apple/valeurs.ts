import { origineChamp, origineChampLibre, Riens } from './riens.js';
import { contraireDe } from '../statique/valeurs.js';
import { affecterSwift, fichierModeleSwift, optimiserSwift } from './optim.js';
import { symboliqueSwift } from './symbolique.js';
import { defautsSwift } from './salons.js';
import { ELEMENT_XML } from '../../analyse/xml-archives.js';
import { estOperationPersistance, TYPE_EMPLACEMENTS, TYPE_SUCCES } from '../../analyse/persistance.js';
/**
 * Les valeurs et les conditions Humalis, en Swift typé. Chaque expression
 * produite connaît son type : les données du serveur et les fiches sont de
 * vrais types Swift ; seul ce que le compilateur ne peut pas connaître passe
 * par `ValeurHumalis`.
 */
import { ecrireNoyau, noyauTransformer } from '../commun/gpu.js';
import { typeTuple } from '../../analyse/types.js';
import { TYPE_FICHIER_DU_SERVEUR } from '../../analyse/fichiers.js';
import { CODE_QR_VISION, LIGNE_VISION, MARQUEUR_VISION, MOUVEMENT_VISION, OBJET_VISION, PIXEL_VISION, TACHE_VISION } from '../../analyse/vision.js';
import type { Application, PartieVariable, PartiesTexte, Test, TypeChamp, TypeValeur, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import type { NoeudTableau } from '../../ri/tableaux.js';
import { planStatique } from '../commun/tableaux-plan.js';
import { chaineSwift, cleJson, echapper, nomSwift, nomType } from './noms.js';
import { nomDeLaCopie } from '../../ri/medias.js';
import { repereNonLu } from '../../ri/jeux.js';

const TEXTE: TypeValeur = { genre: 'texte' };
const NOMBRE: TypeValeur = { genre: 'nombre' };
const DECIMAL: TypeValeur = { genre: 'decimal' };
const OCTETS: TypeValeur = { genre: 'octets' };
/** Une matrice : une liste de lignes de nombres. */
const MATRICE: TypeValeur = { genre: 'liste', de: { genre: 'liste', de: NOMBRE } };
const BOOLEEN: TypeValeur = { genre: 'booleen' };
const INCONNU: TypeValeur = { genre: 'inconnu' };

/** La marque d'une variable qui reçoit un fichier choisi : son type Swift est `FichierChoisi`. */
export const FICHIER_CHOISI = 'humalis:fichier-choisi';
const estFichierChoisi = (t: TypeValeur): boolean => t.genre === 'fiche' && t.fichier === FICHIER_CHOISI;

/** Une expression Swift : son code, son type, et si elle peut ne pas avoir de valeur (`T?`). */
export interface Expr {
  code: string;
  type: TypeValeur;
  opt: boolean;
  /**
   * Optionnelle seulement par un maillon d'avant (« ceTome?.fichier ») : le champ suivant se lit avec « . »
   * (« ceTome?.fichier.pages »). Swift refuse « ?. » sur un champ qui n'est pas optionnel lui-même.
   */
  chaine?: boolean;
  /** D'où vient cette valeur (riens.ts) : comparée à « rien », sa source devient facultative. */
  origine?: string;
}

export interface ChampStruct {
  /** Le nom écrit dans le programme. */
  nom: string;
  swift: string;
  cle: string;
  type: TypeValeur;
  opt: boolean;
}

export interface StructSwift {
  nom: string;
  champs: ChampStruct[];
  commentaire: string;
  /** Son « id » n'est écrit dans le JSON que s'il existe : une donnée locale, ou une donnée qui ne le déclare pas. */
  identifiee?: boolean;
}

/** Les types de données du programme : une donnée du serveur ou une fiche devient un `struct`. */
export class Types {
  readonly donnees = new Map<string, StructSwift>();
  private readonly fiches = new Map<string, StructSwift>();
  private readonly identifiees = new Set<string>();

  constructor(application: Application, donneesDesPages: (a: Application) => { nom: string; source: string; champs: { nom: string; type: TypeChamp }[] }[], readonly riens: Riens = new Riens()) {
    const liste = donneesDesPages(application);
    // Le nom d'abord : une donnée peut en citer une autre écrite plus bas.
    for (const d of liste) this.donnees.set(d.nom, { nom: nomType(d.nom), champs: [], commentaire: `La donnée « ${d.nom} » de « ${d.source} ».` });
    const dependances = new Map(liste.map((d) => [d.nom, d.champs.flatMap((c) => (c.type.genre === 'donnee' ? [c.type.nom] : []))]));
    // Une donnée qui se contient elle-même (sans liste) n'a pas de taille en Swift : ce champ reste souple.
    const contient = (depuis: string, cherche: string, vus: Set<string>): boolean =>
      depuis === cherche || (!vus.has(depuis) && (dependances.get(depuis) ?? []).some((d) => contient(d, cherche, new Set([...vus, depuis]))));
    for (const d of liste) {
      const champs: ChampStruct[] = d.champs.map((c) => {
        const type = c.type.genre === 'donnee' && contient(c.type.nom, d.nom, new Set()) ? INCONNU : this.typeDeChamp(c.type);
        // Comparé à « rien » dans sa donnée, ou sous ce nom dans une valeur souple (où la donnée peut avoir été rangée) : un « null »
        // reçu reste rien, au lieu de devenir un texte vide.
        return { nom: c.nom, swift: nomSwift(c.nom), cle: cleJson(c.nom), type, opt: this.riens.est(origineChamp(d.nom, cleJson(c.nom))) || this.riens.est(origineChampLibre(cleJson(c.nom))) };
      });
      // L'identifiant ajouté ici ne sert qu'à l'affichage : s'il n'a pas été reçu, il ne repart pas (`identifiee`).
      if (!champs.some((c) => c.cle === 'id')) {
        champs.unshift({ nom: 'id', swift: 'id', cle: 'id', type: TEXTE, opt: false });
        this.donnees.get(d.nom)!.identifiee = true;
      }
      this.donnees.get(d.nom)!.champs = champs;
    }
  }

  private typeDeChamp(t: TypeChamp): TypeValeur {
    switch (t.genre) {
      case 'liste':
        return { genre: 'liste', de: this.typeDeChamp(t.de) };
      case 'fiche':
        return typeTuple(t.champs.map((champ) => this.typeDeChamp(champ.type)));
      case 'donnee':
        return { genre: 'donnee', nom: t.nom };
      case 'nombre':
        return NOMBRE;
      case 'decimal':
        return DECIMAL;
      case 'octets':
        return OCTETS;
      case 'booleen':
        return BOOLEEN;
      case 'dictionnaire':
        return INCONNU;
      case 'fichier':
        // « fichier : fichier … » : la fiche lue a nom, type, taille, pages et adresse.
        return TYPE_FICHIER_DU_SERVEUR;
      default:
        return TEXTE;
    }
  }

  /**
   * La clé qui identifie une fiche : deux fiches de mêmes champs sont le même type. Un type déclaré qui se contient
   * (« enfants : liste de noeuds ») a pour clé son nom : le renvoi à lui-même et le type complet sont la même structure.
   */
  private cleFiche(type: Extract<TypeValeur, { genre: 'fiche' }>): string {
    // Un type générique à plusieurs formes : une structure par choix de ses sortes (« resultat de nombres », « resultat de textes »).
    const sortes = type.arguments?.length ? `<${type.arguments.map((a) => this.signature(a)).join(',')}>` : '';
    if (type.modele !== undefined && (type.recursif || type.formes !== undefined || this.seContient(type))) return `m:${type.modele}${sortes}`;
    return JSON.stringify(type.champs.map((c) => [c.nom, this.signature(c.type) + (c.rien ? '?' : '')]).sort());
  }

  /** Vrai si l'un des champs renvoie au type lui-même. */
  private seContient(type: Extract<TypeValeur, { genre: 'fiche' }>): boolean {
    const renvoie = (t: TypeValeur): boolean => (t.genre === 'liste' ? renvoie(t.de) : t.genre === 'fiche' && ((t.recursif === true && t.modele === type.modele) || (!t.recursif && t.champs.some((c) => renvoie(c.type)))));
    return type.champs.some((c) => renvoie(c.type));
  }

  private signature(t: TypeValeur): string {
    switch (t.genre) {
      case 'liste':
        return `[${this.signature(t.de)}]`;
      case 'donnee':
        return `d:${t.nom}`;
      case 'fiche':
        return this.cleFiche(t);
      default:
        return t.genre;
    }
  }

  /** Les fiches de cette forme portent un identifiant (celles d'une donnée locale) ; à appeler avant d'écrire les pages. */
  identifierFiche(type: TypeValeur): void {
    if (type.genre === 'fiche' && !estFichierChoisi(type)) this.identifiees.add(this.cleFiche(type));
  }

  private enregistrerSousFiches(t: TypeValeur): void {
    if (t.genre === 'fiche' && !estFichierChoisi(t)) {
      this.structFiche(t);
    } else if (t.genre === 'liste' || t.genre === 'suite' || t.genre === 'tableau') {
      this.enregistrerSousFiches(t.de);
    }
  }

  private structFiche(type: Extract<TypeValeur, { genre: 'fiche' }>): StructSwift {
    const cle = this.cleFiche(type);
    let fiche = this.fiches.get(cle);
    // Le renvoi à soi-même vu avant le type complet : la structure est réservée, ses champs viennent avec le type complet.
    if (fiche && fiche.champs.length === 0 && !type.recursif && type.champs.length > 0) {
      fiche.champs = type.champs.map((c) => ({ nom: c.nom, swift: nomSwift(c.nom), cle: cleJson(c.nom), type: c.type, opt: c.rien === true }));
      fiche.commentaire = `Une fiche : ${type.champs.map((c) => c.nom).join(', ')}.`;
      for (const c of fiche.champs) this.enregistrerSousFiches(c.type);
    }
    if (!fiche) {
      fiche = {
        nom: `Fiche${this.fiches.size + 1}`,
        champs: type.champs.map((c) => ({ nom: c.nom, swift: nomSwift(c.nom), cle: cleJson(c.nom), type: c.type, opt: c.rien === true })),
        commentaire: `Une fiche : ${type.champs.map((c) => c.nom).join(', ') || 'sans champ'}.`,
      };
      if (this.identifiees.has(cle) && !fiche.champs.some((c) => c.cle === 'id')) {
        fiche.champs.push({ nom: 'id', swift: 'id', cle: 'id', type: TEXTE, opt: false });
        fiche.identifiee = true;
      }
      this.fiches.set(cle, fiche);
      for (const c of fiche.champs) this.enregistrerSousFiches(c.type);
    }
    return fiche;
  }

  structDe(type: TypeValeur): StructSwift | undefined {
    if (type.genre === 'donnee') return this.donnees.get(type.nom);
    if (estFichierChoisi(type)) return undefined;
    if (type.genre === 'fiche') return this.structFiche(type);
    return undefined;
  }

  /** Le type Swift d'un type Humalis. */
  swift(type: TypeValeur, opt = false): string {
    const base = this.swiftSeul(type);
    return opt ? `${base}?` : base;
  }

  private swiftSeul(type: TypeValeur): string {
    switch (type.genre) {
      // Une suite : une séquence Swift paresseuse, parcourue à la demande.
      case 'suite':
        return `SuiteHumalis<${this.swiftSeul(type.de)}>`;
      // Un tableau de données : l'exécuteur de repli en Swift (Humalis/Tableaux.swift).
      case 'tableau':
        return 'DonneesTableauHumalis';
      case 'texte':
        return 'String';
      // « nombre entier » : un vrai Int ; les autres nombres sont des Double.
      case 'nombre':
        return type.entier ? 'Int' : 'Double';
      case 'decimal':
        return 'DecimalHumalis';
      case 'octets':
        return 'OctetsHumalis';
      case 'booleen':
        return 'Bool';
      case 'elementXml':
        return 'ElementXmlHumalis';
      case 'image':
        return 'ImageVisionHumalis';
      case 'formule':
        return 'ValeurHumalis';
      case 'liste':
        return `[${this.swiftSeul(type.de)}]`;
      case 'sorte':
        return 'ValeurHumalis';
      case 'donnee':
        return this.donnees.get(type.nom)?.nom ?? 'ValeurHumalis';
      case 'fiche':
        return estFichierChoisi(type) ? 'FichierChoisi' : this.structFiche(type).nom;
      case 'fonction':
        return 'FonctionHumalis';
      // Les tâches et les canaux (bibliotheque.swift).
      case 'canal':
        return 'CanalHumalis';
      case 'tache':
        return 'TacheHumalis';
      case 'inconnu':
        return 'ValeurHumalis';
    }
  }

  /** La valeur quand il n'y en a pas (un champ vide, une lecture sans réponse). */
  defaut(type: TypeValeur): string {
    switch (type.genre) {
      case 'texte':
        return '""';
      case 'nombre':
        return '0';
      case 'booleen':
        return 'false';
      case 'liste':
        return '[]';
      case 'inconnu':
      case 'sorte':
        return '.rien';
      case 'tache':
        return 'TacheHumalis.finie';
      case 'suite':
        return 'SuiteHumalis { _ in }';
      default:
        return `${this.swiftSeul(type)}()`;
    }
  }

  egaux(a: TypeValeur, b: TypeValeur): boolean {
    return this.swiftSeul(a) === this.swiftSeul(b);
  }

  /** Les champs lisibles d'un type, pour « p.prix ». */
  champ(type: TypeValeur, nom: string): ChampStruct | undefined {
    return this.structDe(type)?.champs.find((c) => c.cle === cleJson(nom));
  }

  /** Tous les types à écrire dans Donnees.swift (les fiches sont connues après les pages). */
  tous(): StructSwift[] {
    return [...this.donnees.values(), ...this.fiches.values()];
  }
}

/** Le plus précis de deux types : celui de la représentation intermédiaire, complété par celui trouvé ici. */
export function plusPrecis(ri: TypeValeur, trouve: TypeValeur): TypeValeur {
  if (ri.genre === 'inconnu') return trouve;
  if (ri.genre === 'liste' && trouve.genre === 'liste') return { genre: 'liste', de: plusPrecis(ri.de, trouve.de) };
  return ri;
}

export interface Lecture {
  code: string;
  type: TypeValeur;
  opt: boolean;
  /** Un calcul de la page : une propriété Swift recalculée à chaque lecture. */
  calcul?: boolean;
  /** D'où elle vient (riens.ts). */
  origine?: string;
}

/** Ce que la page sait au moment d'écrire une expression. */
export interface Portee {
  /** Les variables, calculs, paramètres et variables de boucle visibles. */
  variables: Map<string, Lecture>;
  /** Le champ de chaque identifiant : sa variable et sa sorte. */
  champs: Map<string, { variable: string; sorte?: 'nombre' | 'case' }>;
  /** Les fonctions écrites en haut du fichier ; `leve` : elle peut lever une erreur (« refuser »), elle est donc « throws ». */
  fonctions: Map<string, { parametres: { nom: string; type: TypeValeur; ouRien?: true }[]; retour: TypeValeur; opt: boolean; leve?: boolean; attend?: boolean }>;
  /** L'état de requête de chaque variable suivie. */
  etatsRequetes: Set<string>;
  /** Noté par le code qui lit l'environnement (« mouvement est reduit »). */
  besoins: Set<string>;
  /** Avec plusieurs langues : les textes passent par t(). */
  langues: boolean;
}

/** Ce qui se passe quand une construction n'existe pas encore ici. */
export type Refus = (quoi: string) => void;

/** Traduit les valeurs d'une page. */
export class Valeurs {
  /**
   * Vrai quand le code écrit peut lever une erreur : le corps d'une fonction « throws », ou le « do » d'un « essayer ».
   * Un appel qui peut échouer s'y écrit « try » ; ailleurs (une page, un calcul), « valeurOuVideHumalis({ try … }) » :
   * l'application continue avec une valeur vide, et le journal dit pourquoi.
   */
  peutLever = false;

  /** Dans une fonction qui attend : la tâche en cours (« tacheHumalis »), passée à chaque attente et à chaque appel qui attend. */
  tache: string | undefined;
  /** Le numéro des valeurs reçues par la dernière fonction écrite ici (« recues3 »). */
  private recues = 0;

  constructor(
    readonly types: Types,
    readonly portee: Portee,
    private readonly refuser: Refus,
  ) {}

  // ─── Conversions ─────────────────────────────────────────────────────────

  /** L'expression convertie vers ce type, toujours présente. */
  vers(e: Expr, cible: TypeValeur, ouEntier = 'ce nombre entier'): string {
    const present = e.opt ? `(${e.code} ?? ${this.defautPour(e.type, cible)})` : e.code;
    if (this.types.egaux(e.type, cible)) return present;
    // « nombre entier » (Int) et les autres nombres (Double) : Double(n) ; vers un entier, vérifié (une virgule est une erreur).
    if (cible.genre === 'nombre' && cible.entier) {
      // Un nombre entier écrit (« 1 », « -3 ») est déjà un Int.
      if (!e.opt && /^-?\d+$/.test(e.code.trim())) return e.code.trim();
      const nombre = e.type.genre === 'nombre' ? present : this.vers(e, NOMBRE);
      return this.outil('entierDeHumalis', `${nombre}, ${chaineSwift(ouEntier)}`);
    }
    if (e.type.genre === 'nombre' && e.type.entier) {
      if (cible.genre === 'nombre') return `Double(${present})`;
      return this.vers({ code: `Double(${present})`, type: NOMBRE, opt: false }, cible);
    }
    // Une fonction n'est pas une valeur souple en Swift : elle ne se range ni dans une liste mêlée, ni dans un dictionnaire.
    if (e.type.genre === 'fonction' || cible.genre === 'fonction') {
      this.refuser(cible.genre === 'fonction' ? 'une valeur de type inconnu employée comme une fonction (écrivez son type : avec f (fonction))' : 'une fonction rangée dans une valeur de type inconnu');
      return cible.genre === 'fonction' ? 'FonctionHumalis()' : '.rien';
    }
    // « [] » seul n'a pas de type en Swift : une liste vide de valeurs.
    // Une sorte libre (« quelque chose ») est une valeur souple en Swift.
    if (cible.genre === 'inconnu' || cible.genre === 'sorte') return e.code.trim() === '[]' ? '.liste([])' : `ValeurHumalis(${e.code})`;
    if (e.type.genre === 'inconnu' || e.type.genre === 'sorte') {
      const base = e.opt ? `(${e.code} ?? .rien)` : e.code;
      switch (cible.genre) {
        case 'texte':
          return `${base}.enTexte`;
        case 'nombre':
          return `${base}.enNombre`;
        case 'booleen':
          return `${base}.enBooleen`;
        default:
          return `${base}.converti(sinon: ${this.types.swift(cible)}${cible.genre === 'liste' ? '()' : '()'})`;
      }
    }
    if (cible.genre === 'texte') return `texteDe(${e.code})`;
    if (cible.genre === 'nombre' && e.type.genre === 'texte') return `nombreDe(${present})`;
    if (e.code === '[]') return '[]';
    return `convertirHumalis(${present}, sinon: ${this.types.swift(cible)}())`;
  }

  private defautPour(type: TypeValeur, cible: TypeValeur): string {
    return this.types.egaux(type, cible) ? this.types.defaut(cible) : this.types.defaut(type);
  }

  /** L'expression convertie, en gardant l'absence de valeur (`T?`). */
  versOpt(e: Expr, cible: TypeValeur): string {
    // Une valeur souple peut être « rien » sans le dire dans son type.
    if (!e.opt && e.type.genre === 'inconnu' && cible.genre !== 'inconnu') return `presenteHumalis(${e.code}).map { ${this.vers({ code: '$0', type: e.type, opt: false }, cible)} }`;
    if (!e.opt) return this.vers(e, cible);
    if (e.code === 'nil') return 'nil';
    if (this.types.egaux(e.type, cible)) return e.code;
    // « lot?.suivant.map » s'applique au texte, lettre par lettre ; « (lot?.suivant).map », à la valeur facultative.
    return `${e.code.includes('?.') ? `(${e.code})` : e.code}.map { ${this.vers({ code: '$0', type: e.type, opt: false }, cible)} }`;
  }

  /** Ce qui reçoit une valeur facultative : sa source l'est aussi, l'absence passe de l'une à l'autre. */
  versRien(e: Expr, cible: TypeValeur): string {
    this.types.riens.noter(e.origine);
    return this.versOpt(e, cible);
  }

  /** En texte, comme dans un « {…} » : un nombre au format français, une liste séparée par des virgules. */
  enTexte(v: Valeur): string {
    const e = this.expr(v);
    return e.type.genre === 'texte' && !e.opt ? e.code : `texteDe(${e.code})`;
  }

  nombre(v: Valeur): string {
    return this.vers(this.expr(v, NOMBRE), NOMBRE);
  }

  texte(v: Valeur): string {
    return this.vers(this.expr(v, TEXTE), TEXTE);
  }

  // ─── Expressions ─────────────────────────────────────────────────────────

  /** La valeur en Swift ; `attendu` donne sa forme à une liste vide ou à une fiche. */
  expr(valeur: Valeur, attendu?: TypeValeur): Expr {
    switch (valeur.type) {
      case 'test':
        return { code: `(${this.condition(valeur.test)})`, type: BOOLEEN, opt: false };
      case 'nomsDeLApi':
        return { code: `Sources.${nomSwift(valeur.source)}.noms.deLApi(${this.vers(this.expr(valeur.valeur), INCONNU)})`, type: INCONNU, opt: false };
      case 'choix': {
        const alors = this.expr(valeur.alors, attendu);
        const sinon = this.expr(valeur.sinon, attendu ?? alors.type);
        // Swift veut deux valeurs de la même sorte : une liste sans sorte connue et les fiches d'une API ne se mêlent pas toutes seules.
        const accorder = !this.types.egaux(sinon.type, alors.type) && ![alors.code, sinon.code].some((c) => ['nil', '[]'].includes(c.trim()));
        const autre = !accorder ? sinon.code : sinon.opt ? this.versOpt(sinon, alors.type) : this.vers(sinon, alors.type);
        return { code: `(${this.condition(valeur.test)} ? ${alors.code} : ${autre})`, type: alors.type, opt: alors.opt || sinon.opt };
      }
      case 'texte':
        return { code: this.texteLitteral(valeur), type: TEXTE, opt: false };
      case 'nombre':
        return { code: String(valeur.valeur), type: NOMBRE, opt: false };
      case 'booleen':
        return { code: String(valeur.valeur), type: BOOLEEN, opt: false };
      case 'liste':
        return this.liste(valeur, attendu);
      case 'intervalle':
        return { code: `intervalle(${this.nombre(valeur.debut)}, ${this.nombre(valeur.fin)})`, type: { genre: 'liste', de: NOMBRE }, opt: false };
      case 'variable':
        return this.variable(valeur.nom);
      case 'champ': {
        const champ = this.portee.champs.get(valeur.id);
        if (!champ) {
          this.refuser(`le champ « ${valeur.id} », introuvable dans cette page,`);
          return { code: '""', type: TEXTE, opt: false };
        }
        if (champ.sorte === 'nombre') return { code: `nombreDe(${champ.variable})`, type: NOMBRE, opt: false };
        return { code: champ.variable, type: champ.sorte === 'case' ? BOOLEEN : TEXTE, opt: false };
      }
      case 'calcul':
        return this.calcul(valeur);
      case 'compte': {
        const liste = this.expr(valeur.liste);
        if (liste.type.genre === 'inconnu') return { code: `${liste.opt ? `(${liste.code} ?? .rien)` : liste.code}.longueur`, type: NOMBRE, opt: false };
        return { code: liste.opt ? `Double((${liste.code})?.count ?? 0)` : `Double(${liste.code}.count)`, type: NOMBRE, opt: false };
      }
      case 'fiche':
        return this.fiche(valeur, attendu);
      case 'appel':
        return this.appel(valeur);
      case 'fonctionNommee':
        return this.fonctionNommee(valeur.nom);
      case 'systeme':
        this.refuser('« fichiers du dossier », « le fichier … existe » et « environnement », qui s\'écrivent dans un programme (--cible programme),');
        return { code: 'ValeurHumalis.rien', type: INCONNU, opt: false };
      // Les tâches et les canaux (bibliotheque.swift).
      case 'lectureBroche':
      case 'valeurRos':
      case 'listeBornee':
      case 'lectureBus':
      case 'appelPilote':
        throw new Error('les broches et les listes bornées s\'écrivent dans un micrologiciel (--cible carte)');
      case 'canalVide':
        return { code: 'CanalHumalis()', type: { genre: 'canal', de: INCONNU }, opt: false };
      case 'reception':
        return { code: this.leve(`await recevoirCanalHumalis(${this.canal(valeur.canal)}, ${this.tache ?? 'nil'})`), type: INCONNU, opt: false };
      case 'tacheLancee':
        return { code: this.tacheLancee(valeur), type: { genre: 'tache' }, opt: false };
      case 'fonctionAnonyme':
        return this.fonctionAnonyme(valeur);
      case 'listeAvecFonction':
        return this.listeAvecFonction(valeur);
      case 'agregat': {
        const liste = this.listeDeNombres(valeur.liste);
        return { code: `${valeur.operation}(${liste})`, type: NOMBRE, opt: false };
      }
      case 'arrondi':
        return { code: `arrondi(${this.nombre(valeur.valeur)}, chiffres: ${valeur.chiffres ?? 0})`, type: NOMBRE, opt: false };
      case 'hasard':
        return { code: `hasard(${this.nombre(valeur.minimum)}, ${this.nombre(valeur.maximum)})`, type: NOMBRE, opt: false };
      case 'dateDuJour':
        return { code: valeur.maintenant ? 'maintenant()' : 'dateDuJour()', type: TEXTE, opt: false };
      case 'dateDecalee':
        return { code: `decalerDate(${this.versOpt(this.expr(valeur.date), TEXTE)}, ${valeur.signe < 0 ? '-' : ''}(${this.nombre(valeur.nombre)}), .${valeur.unite})`, type: TEXTE, opt: false };
      case 'joursEntre':
        return { code: `joursEntre(${this.versOpt(this.expr(valeur.debut), TEXTE)}, ${this.versOpt(this.expr(valeur.fin), TEXTE)})`, type: NOMBRE, opt: false };
      case 'champs': {
        const liste = this.listePresente(valeur.liste);
        const de = this.elementDe(liste.type);
        const champ = this.lireChamp({ code: '$0', type: de, opt: false }, valeur.champ);
        return { code: `${liste.code}.map { ${champ.code} }`, type: { genre: 'liste', de: champ.type }, opt: false };
      }
      case 'filtre': {
        const liste = this.listePresente(valeur.liste);
        const test = this.testElement(valeur.test, valeur.champs, this.elementDe(liste.type));
        return { code: `${liste.code}.filter { ${this.captures(test)}${test} }`, type: liste.type, opt: false };
      }
      case 'tri': {
        const liste = this.listePresente(valeur.liste);
        const de = this.elementDe(liste.type);
        const lu = valeur.champ !== undefined ? this.lireChamp({ code: '$0', type: de, opt: false }, valeur.champ) : { code: '$0', type: de, opt: false };
        const cle = this.vers(lu, valeur.genre === 'texte' ? TEXTE : NOMBRE);
        return { code: `trier(${liste.code}, decroissant: ${valeur.decroissant}) { ${cle} }`, type: liste.type, opt: false };
      }
      case 'groupement': {
        const liste = this.listePresente(valeur.liste);
        const de = this.elementDe(liste.type);
        const groupe: TypeValeur = { genre: 'fiche', champs: [{ nom: 'nom', type: TEXTE }, { nom: 'elements', type: liste.type }] };
        const nom = this.types.swift(groupe);
        const cle = this.vers(this.lireChamp({ code: '$0', type: de, opt: false }, valeur.champ), TEXTE);
        return { code: `grouper(${liste.code}) { ${cle} }.map { ${nom}(nom: $0.nom, elements: $0.elements) }`, type: { genre: 'liste', de: groupe }, opt: false };
      }
      case 'premier': {
        if (valeur.liste.type === 'filtre') {
          const liste = this.listePresente(valeur.liste.liste);
          const de = this.elementDe(liste.type);
          const test = this.testElement(valeur.liste.test, valeur.liste.champs, de);
          return { code: `${liste.code}.first { ${this.captures(test)}${test} }`, type: de, opt: true };
        }
        const liste = this.listePresente(valeur.liste);
        return { code: `${liste.code}.first`, type: this.elementDe(liste.type), opt: true };
      }
      case 'premiers': {
        const liste = this.listePresente(valeur.liste);
        return { code: `Array(${liste.code}.prefix(Swift.max(0, Int(${this.nombre(valeur.nombre)}))))`, type: liste.type, opt: false };
      }
      // Hors de la liste, par zéro, une racine négative : l'application s'arrête en disant pourquoi (bibliotheque.swift).
      case 'element': {
        const liste = this.listePresente(valeur.liste);
        return { code: this.outil('elementHumalis', `${this.nombre(valeur.position)}, ${liste.code}`), type: this.elementDe(liste.type), opt: false };
      }
      case 'listeRepetee': {
        const de = attendu?.genre === 'liste' ? attendu.de : this.expr(valeur.valeur).type;
        return { code: this.outil('listeHumalis', `${this.nombre(valeur.nombre)}, ${this.vers(this.expr(valeur.valeur, de), de)}`), type: { genre: 'liste', de }, opt: false };
      }
      case 'generaliste':
        return this.generaliste(valeur, attendu);
      case 'operationNombre': {
        // « quotient » et « reste » entre deux nombres entiers : des Int exacts, comme en Kotlin et en C#.
        if (valeur.operation !== 'racine' && valeur.diviseur) {
          const a = this.expr(valeur.valeur);
          const b = this.expr(valeur.diviseur);
          const entier = (e: Expr) => !e.opt && ((e.type.genre === 'nombre' && e.type.entier === true) || /^-?\d+$/.test(e.code.trim()));
          const unVrai = (e: Expr) => e.type.genre === 'nombre' && e.type.entier === true;
          if (entier(a) && entier(b) && (unVrai(a) || unVrai(b))) return { code: this.outil(`${valeur.operation}EntierHumalis`, `${a.code}, ${b.code}`), type: { genre: 'nombre', entier: true }, opt: false };
        }
        return {
          code: valeur.operation === 'racine' ? this.outil('racineHumalis', this.nombre(valeur.valeur)) : this.outil(`${valeur.operation}Humalis`, `${this.nombre(valeur.valeur)}, ${this.nombre(valeur.diviseur!)}`),
          type: NOMBRE,
          opt: false,
        };
      }
      case 'operationTexte': {
        const texte = this.texte(valeur.valeur);
        // En caractères Unicode, comme les autres cibles et les limites « texte de … caracteres ».
        if (valeur.operation === 'longueur') return { code: `Double(${texte}.unicodeScalars.count)`, type: NOMBRE, opt: false };
        if (valeur.operation === 'initiales') return { code: `initialesDe(${texte})`, type: TEXTE, opt: false };
        return { code: `${texte}.${valeur.operation === 'majuscules' ? 'uppercased' : 'lowercased'}(with: Locale(identifier: "fr_FR"))`, type: TEXTE, opt: false };
      }
      case 'remplacement':
        return { code: `${this.texte(valeur.dans)}.replacingOccurrences(of: ${this.texte(valeur.cherche)}, with: ${this.texte(valeur.remplace)})`, type: TEXTE, opt: false };
      case 'champDonnee':
        return this.lireChamp(this.expr(valeur.objet), valeur.champ);
      case 'utilisateur':
        if (valeur.etat.startsWith('role:')) return { code: `Session.commun.aRole([${valeur.etat.slice(5).split(',').map(chaineSwift).join(', ')}])`, type: BOOLEEN, opt: false };
        return { code: `Session.commun.${valeur.etat === 'connecte' ? 'connecte' : 'admin'}`, type: BOOLEEN, opt: false };
      case 'etatRequete':
        return { code: `${this.etatRequete(valeur.variable)}.statut == .${valeur.etat}`, type: BOOLEEN, opt: false };
      case 'erreurRequete':
        return { code: `${this.etatRequete(valeur.variable)}.message`, type: TEXTE, opt: false };
      // « verification humaine » : refusée sur Apple avec sa ligne (le contrôle d'un site) ; un texte vide ici.
      case 'jetonVerification':
        return { code: '""', type: TEXTE, opt: false };
      // « adresse de la source "…" » : celle de la configuration de la source (Sources.swift).
      case 'adresseSource':
        return { code: `Sources.${nomSwift(valeur.source)}.adresse`, type: TEXTE, opt: false };
      case 'mouvementReduit':
        this.portee.besoins.add('mouvementReduit');
        return { code: 'mouvementReduit', type: BOOLEEN, opt: false };
      case 'jeu':
        return this.valeurJeu(valeur);
      case 'gpu':
        return this.valeurGpu(valeur);
      // Les tableaux de données (Humalis/Tableaux.swift) : construits dans une fermeture qui peut lever.
      case 'tableau':
        this.portee.besoins.add('tableaux');
        return { code: `tableauSurHumalis { ${this.tableauSwift(valeur.noeud)} }`, type: { genre: 'tableau', de: INCONNU }, opt: true };
      case 'lectureTableau': {
        this.portee.besoins.add('tableaux');
        const l = valeur.lecture;
        const args = [chaineSwift(l.genre), ...('colonne' in l ? [chaineSwift(l.colonne)] : []), ...(l.genre === 'agregat' ? [chaineSwift(l.operation)] : [])];
        return { code: `lectureTableauHumalis { try (${this.tableauSwift(valeur.tableau)}).lu(${args.join(', ')}) }`, type: INCONNU, opt: false };
      }
      case 'optimiser':
        return { code: this.leve(optimiserSwift(valeur, this.ctxOptim())), type: INCONNU, opt: false };
      case 'fichierModele':
        return { code: this.leve(fichierModeleSwift(valeur, this.ctxOptim())), type: INCONNU, opt: false };
      case 'affecter':
        return { code: this.leve(affecterSwift(valeur, this.ctxOptim())), type: INCONNU, opt: false };
      case 'tournees':
      case 'emploiDuTemps':
        return { code: 'nil', type: INCONNU, opt: true };
      case 'symbolique':
        return symboliqueSwift(valeur, {
          nombre: (v) => this.nombre(v),
          texte: (v) => this.texte(v),
          souple: (v) => this.vers(this.expr(v), INCONNU),
          leve: (code) => this.leve(code),
        });
      case 'themeSombre':
        this.portee.besoins.add('themeSombre');
        return { code: '(apparence == .dark)', type: BOOLEEN, opt: false };
      case 'themeAutomatique':
        // Le choix gardé par l'appareil (Apparence est observée : la vue suit).
        return { code: '(Apparence.commun.mode == .automatique)', type: BOOLEEN, opt: false };
      case 'horsLigne':
        return { code: 'HorsLigneHumalis.commun.oui', type: BOOLEEN, opt: false };
      case 'derniereLecture':
        return { code: 'HorsLigneHumalis.commun.derniereLecture', type: TEXTE, opt: true };
      case 'langueAutomatique':
        return { code: 'Langues.commun.automatique', type: BOOLEEN, opt: false };
      case 'experience':
        // La variante tirée pour cette personne (Humalis/Experiences.swift) ; la première lecture compte l'affichage.
        return { code: `ExperiencesHumalis.variante(${chaineSwift(valeur.nom)})`, type: TEXTE, opt: false };
      // Le multijoueur (Humalis/Salons.swift).
      case 'salon':
        return this.valeurSalon(valeur);
      // Une conversation, un son, un fil remonté (Humalis/Voix.swift).
      case 'voix':
        return { code: valeur.etat === 'microCoupe' ? 'ConversationHumalis.commune.microCoupe' : valeur.etat === 'sonJoue' ? 'SonsHumalis.communs.joue' : valeur.etat === 'enregistre' ? 'EnregistrementHumalis.commun.enCours' : valeur.etat === 'dicte' ? 'DicteeHumalis.commune.enCours' : valeur.etat === 'dicteePossible' ? 'dicteePossibleHumalis()' : `FilsHumalis.communs.fil(${chaineSwift(valeur.fil ?? '')}).remonte`, type: BOOLEEN, opt: false };
      case 'localeChargee': {
        const cache = this.expr(valeur.cache);
        const depart = this.expr(valeur.depart, attendu ?? cache.type);
        const type = attendu ?? cache.type;
        return { code: `(${cache.code} ?? ${this.vers(depart, type)})`, type, opt: false };
      }
      case 'rien':
        return { code: 'nil', type: attendu ?? INCONNU, opt: true };
    }
  }

  /** Le texte, le JSON et les dictionnaires (bibliotheque.swift) ; un dictionnaire ou du JSON lu est une valeur souple. */
  private generaliste(valeur: Extract<Valeur, { type: 'generaliste' }>, attendu?: TypeValeur): Expr {
    if (estOperationPersistance(valeur.operation)) {
      const [premier, second, troisieme] = valeur.arguments;
      const nom = valeur.operation;
      const code = (args = '') => `PartiesHumalis.${nom}(${args})`;
      const resultat = (code: string, type: TypeValeur = INCONNU): Expr => ({ code, type, opt: false });
      switch (nom) {
        case 'enregistrerPartie':
          return resultat(this.leve(code(`${this.vers(this.expr(premier), INCONNU)}, ${this.texte(second)}, ${this.nombre(troisieme)}`)));
        case 'declarerSucces':
          return resultat(code(valeur.arguments.map((argument) => this.texte(argument)).join(', ')));
        case 'debloquerSucces': case 'supprimerPartie':
          return resultat(this.leve(code(this.texte(premier))));
        case 'lirePartie': {
          const type = attendu ?? INCONNU;
          return resultat(this.leve(code(`${this.texte(premier)}, ${this.types.swift(type)}.self`)), type);
        }
        case 'versionPartie':
          return resultat(this.leve(code(this.texte(premier))), NOMBRE);
        case 'partieExiste': case 'succesEstDebloque':
          return resultat(code(this.texte(premier)), BOOLEEN);
        case 'partiesSauvegardees': case 'succesDebloques': {
          const type = nom === 'partiesSauvegardees' ? TYPE_EMPLACEMENTS : TYPE_SUCCES;
          return resultat(code(`${this.types.swift(type.de)}.self`), type);
        }
      }
    }
    const a = valeur.arguments;
    const souple = (v: Valeur) => this.vers(this.expr(v), INCONNU);
    const liste: TypeValeur = { genre: 'liste', de: TEXTE };
    const matrice = (v: Valeur) => this.vers(this.listePresente(v), MATRICE);
    const decimal = (v: Valeur) => this.vers(this.expr(v, DECIMAL), DECIMAL);
    const octets = (v: Valeur) => this.vers(this.expr(v, OCTETS), OCTETS);
    const ligneXml = () => this.vers(this.expr(a[a.length - 1]), { genre: 'nombre', entier: true });
    const element = (v: Valeur) => {
      const lu = this.expr(v, ELEMENT_XML);
      return lu.opt ? this.leve(`XmlHumalis.exiger(${this.versOpt(lu, ELEMENT_XML)}, ${ligneXml()})`) : this.vers(lu, ELEMENT_XML);
    };
    const appelXml = (nom: string, argumentsXml: string[], type: TypeValeur, opt = false, leve = false): Expr => {
      const code = `XmlHumalis.${nom}(${[...argumentsXml, ligneXml()].join(', ')})`;
      return { code: leve ? this.leve(code) : code, type, opt };
    };
    const typesEnfants: TypeValeur = { genre: 'liste', de: ELEMENT_XML };
    switch (valeur.operation) {
      case 'compresserOctets': case 'decompresserOctets':
        this.refuser('la compression gzip s’utilise dans un programme en ligne de commande');
        return { code: 'OctetsHumalis()', type: OCTETS, opt: false };
      case 'lireXml':
        return appelXml('lire', [this.texte(a[0])], ELEMENT_XML, false, true);
      case 'creerXml': {
        const paires: TypeValeur = { genre: 'liste', de: liste };
        return appelXml('creer', [
          this.texte(a[0]), this.versOpt(this.expr(a[1], TEXTE), TEXTE), this.vers(this.expr(a[2], paires), paires),
        ], ELEMENT_XML, false, true);
      }
      case 'nomXml':
        return appelXml('nom', [element(a[0])], TEXTE);
      case 'texteXml':
        return appelXml('texte', [element(a[0])], TEXTE);
      case 'enXml':
        return appelXml('ecrire', [element(a[0])], TEXTE, false, true);
      case 'enfantsXml':
        return appelXml('enfants', [element(a[0])], typesEnfants);
      case 'enfantsXmlNom':
        return appelXml('enfantsNom', [this.texte(a[0]), element(a[1])], typesEnfants);
      case 'premierEnfantXml':
        return appelXml('premierEnfant', [this.texte(a[0]), element(a[1])], ELEMENT_XML, true);
      case 'attributXml':
        return appelXml('attribut', [this.texte(a[0]), element(a[1])], TEXTE, true);
      case 'aAttributXml':
        return appelXml('aAttribut', [element(a[0]), this.texte(a[1])], BOOLEEN);
      case 'ajouterXml':
        return appelXml('ajouter', [element(a[0]), element(a[1])], ELEMENT_XML, false, true);
      case 'visionGris':
        return { code: this.leve(`VisionHumalis.gris(${this.expr(a[0]).code})`), type: { genre: 'image' }, opt: false };
      case 'visionRedimensionner':
        return { code: this.leve(`VisionHumalis.redimensionner(${this.expr(a[0]).code}, largeur: Int(${this.nombre(a[1])}), hauteur: Int(${this.nombre(a[2])}))`), type: { genre: 'image' }, opt: false };
      case 'visionFlou':
        return { code: this.leve(`VisionHumalis.flou(${this.expr(a[0]).code}, rayon: Int(${this.nombre(a[1])}))`), type: { genre: 'image' }, opt: false };
      case 'visionBords':
        return { code: this.leve(`VisionHumalis.bords(${this.expr(a[0]).code})`), type: { genre: 'image' }, opt: false };
      case 'visionTaches':
        return this.lue(this.leve(`VisionHumalis.taches(${this.expr(a[0]).code}, couleur: ${this.texte(a[1])}, tolerance: ${a[2] ? this.nombre(a[2]) : '-1'})`), { genre: 'liste', de: TACHE_VISION });
      case 'visionLignes':
        return this.lue(this.leve(`VisionHumalis.lignes(${this.expr(a[0]).code})`), { genre: 'liste', de: LIGNE_VISION });
      case 'visionCodesQr':
        return this.lue(this.leve(`VisionHumalis.codesQr(${this.expr(a[0]).code})`), { genre: 'liste', de: CODE_QR_VISION });
      case 'visionPixel':
        return this.lue(this.leve(`VisionHumalis.pixel(${this.expr(a[0]).code}, x: Int(${this.nombre(a[1])}), y: Int(${this.nombre(a[2])}))`), PIXEL_VISION);
      case 'visionLargeur':
        return { code: this.leve(`VisionHumalis.largeur(${this.expr(a[0]).code})`), type: { genre: 'nombre', entier: true }, opt: false };
      case 'visionHauteur':
        return { code: this.leve(`VisionHumalis.hauteur(${this.expr(a[0]).code})`), type: { genre: 'nombre', entier: true }, opt: false };
      case 'visionMarqueurs':
        return this.lue(this.leve(`VisionHumalis.marqueurs(${this.expr(a[0]).code})`), { genre: 'liste', de: MARQUEUR_VISION });
      case 'visionObjets':
        return this.lue(this.leve(`VisionHumalis.objets(${this.expr(a[0]).code}, modele: ${this.texte(a[1])})`), { genre: 'liste', de: OBJET_VISION });
      case 'visionMouvement':
        return this.lue(this.leve(`VisionHumalis.mouvement(${this.expr(a[0]).code}, ${this.expr(a[1]).code})`), MOUVEMENT_VISION);
      case 'plusGrandeDe':
        return { code: this.leve(`plusGrandeDeHumalis(${this.expr(a[0]).code})`), type: INCONNU, opt: false };
      case 'decouper':
        return { code: `decouperHumalis(${this.texte(a[0])}, ${this.texte(a[1])})`, type: liste, opt: false };
      case 'joindre':
        return { code: `joindreHumalis(${this.vers(this.listePresente(a[0]), { genre: 'liste', de: INCONNU })}, ${this.texte(a[1])})`, type: TEXTE, opt: false };
      case 'caracteres':
        return { code: this.outil('caracteresHumalis', `${this.texte(a[0])}, ${this.nombre(a[1])}${a[2] ? `, ${this.nombre(a[2])}` : ''}`), type: TEXTE, opt: false };
      case 'place':
        return { code: `placeHumalis(${this.texte(a[0])}, ${this.texte(a[1])})`, type: NOMBRE, opt: false };
      case 'sansEspaces':
        return { code: `sansEspacesHumalis(${this.texte(a[0])})`, type: TEXTE, opt: false };
      case 'enNombre':
        return { code: this.outil('enNombreHumalis', souple(a[0])), type: NOMBRE, opt: false };
      case 'decimalDuServeur':
        return a[1] ? { code: this.outil('enDecimalHumalis', souple(a[0])), type: DECIMAL, opt: false } : this.expr(a[0]);
      case 'octetsDuServeur':
        return a[1] ? { code: this.outil('octetsDeJsonHumalis', souple(a[0])), type: OCTETS, opt: false } : this.expr(a[0]);
      case 'enDecimal':
        return { code: this.outil('enDecimalHumalis', souple(a[0])), type: DECIMAL, opt: false };
      case 'additionDecimale':
      case 'soustractionDecimale':
      case 'produitDecimal':
      case 'divisionDecimale':
        return { code: this.outil(`${valeur.operation}Humalis`, `${decimal(a[0])}, ${decimal(a[1])}`), type: DECIMAL, opt: false };
      case 'comparerDecimaux':
        return { code: `comparerDecimauxHumalis(${decimal(a[0])}, ${decimal(a[1])})`, type: NOMBRE, opt: false };
      case 'trierDecimaux':
      case 'agregatDecimal': {
        const listeDecimaux: TypeValeur = { genre: 'liste', de: DECIMAL };
        const valeurs = this.vers(this.expr(a[0], listeDecimaux), listeDecimaux);
        if (valeur.operation === 'trierDecimaux') {
          return { code: `trierDecimauxHumalis(${valeurs}, ${this.vers(this.expr(a[1]), BOOLEEN)})`, type: listeDecimaux, opt: false };
        }
        return { code: this.outil('agregatDecimalHumalis', `${valeurs}, ${this.texte(a[1])}`), type: DECIMAL, opt: false };
      }
      case 'comparerOctets':
        return { code: `comparerOctetsHumalis(${octets(a[0])}, ${octets(a[1])})`, type: NOMBRE, opt: false };
      case 'comparerDates':
        return { code: `comparerDatesHumalis(${a.map((v) => this.versOpt(this.expr(v), TEXTE)).join(', ')})`, type: NOMBRE, opt: false };
      case 'formaterDecimal':
        return { code: `formaterDecimalHumalis(${decimal(a[0])}${a[1] ? `, ${this.texte(a[1])}` : ''})`, type: TEXTE, opt: false };
      case 'octetsDe':
        return { code: `octetsDeHumalis(${this.texte(a[0])})`, type: OCTETS, opt: false };
      case 'texteDesOctets':
        return { code: this.outil('texteDesOctetsHumalis', octets(a[0])), type: TEXTE, opt: false };
      case 'compterOctets':
        return { code: `compterOctetsHumalis(${octets(a[0])})`, type: NOMBRE, opt: false };
      case 'elementOctets':
        return { code: this.outil('elementOctetsHumalis', `${this.nombre(a[0])}, ${octets(a[1])}`), type: NOMBRE, opt: false };
      case 'lireJson':
        return { code: this.outil('lireJsonHumalis', this.texte(a[0])), type: INCONNU, opt: false };
      case 'enJson':
        return { code: `enJsonHumalis(${souple(a[0])})`, type: TEXTE, opt: false };
      case 'dictionnaireVide':
        return { code: 'dictionnaireHumalis()', type: INCONNU, opt: false };
      case 'valeurDans':
        return { code: this.outil('valeurDansHumalis', `${souple(a[0])}, ${souple(a[1])}`), type: INCONNU, opt: false };
      case 'cles':
        return { code: this.outil('clesHumalis', souple(a[0])), type: liste, opt: false };
      case 'aLaCle':
        return { code: this.outil('aLaCleHumalis', `${souple(a[0])}, ${souple(a[1])}`), type: BOOLEEN, opt: false };
      case 'puissance':
        return { code: `puissanceHumalis(${this.nombre(a[0])}, ${this.nombre(a[1])})`, type: NOMBRE, opt: false };
      case 'valeurAbsolue':
      case 'arrondiInferieur':
      case 'arrondiSuperieur':
      case 'sinus':
      case 'cosinus':
        return { code: `${valeur.operation}Humalis(${this.nombre(a[0])})`, type: NOMBRE, opt: false };
      case 'pi':
        return { code: 'Double.pi', type: NOMBRE, opt: false };
      // Les nombres du matériel, sur 32 bits sans signe.
      case 'etBinaire':
      case 'ouBinaire':
      case 'ouExclusif':
      case 'decalageGauche':
      case 'decalageDroite':
        return { code: `${valeur.operation}Humalis(${this.nombre(a[0])}, ${this.nombre(a[1])})`, type: NOMBRE, opt: false };
      case 'nonBinaire':
        return { code: `nonBinaireHumalis(${this.nombre(a[0])})`, type: NOMBRE, opt: false };
      case 'bit':
        return { code: `bitHumalis(${this.nombre(a[0])}, ${this.nombre(a[1])})`, type: BOOLEEN, opt: false };
      case 'entierDeOctets': {
        // De vrais octets (OctetsHumalis) : leurs nombres de 0 à 255 ; sinon une liste de nombres (une trame d'un bus).
        const lu = this.expr(a[0]);
        // De vrais octets : lus sur place (octets:), sans recopier tous les octets à chaque appel.
        const liste = lu.type.genre === 'octets' ? `octets: ${lu.code}.donnees` : this.vers(this.listePresente(a[0]), { genre: 'liste', de: NOMBRE });
        return { code: `entierDeOctetsHumalis(${liste}, ${this.nombre(a[1])}, ${this.nombre(a[2])}, ${this.expr(a[3]).code}, ${this.expr(a[4]).code})`, type: NOMBRE, opt: false };
      }
      case 'hasardGraine':
        return { code: `hasardGraineHumalis(${this.nombre(a[0])}, ${this.nombre(a[1])}, ${this.nombre(a[2])})`, type: NOMBRE, opt: false };
      case 'annee':
      case 'mois':
      case 'jourDuMois':
        return { code: this.outil(`${valeur.operation}Humalis`, this.texte(a[0])), type: NOMBRE, opt: false };
      case 'fuseauHoraire':
        return { code: 'fuseauHoraireHumalis()', type: TEXTE, opt: false };
      case 'heureLocale':
      case 'heureDansFuseau':
      case 'dateEtHeure':
        return { code: this.outil(`${valeur.operation}Humalis`, a.map((v) => this.texte(v)).join(', ')), type: TEXTE, opt: false };
      case 'jourDeLaSemaine':
        return { code: this.outil('jourDeLaSemaineHumalis', this.texte(a[0])), type: TEXTE, opt: false };
      case 'correspond':
        return { code: this.outil('correspondAuMotifHumalis', `${this.texte(a[0])}, ${this.texte(a[1])}`), type: BOOLEEN, opt: false };
      case 'trouverMotif':
        return { code: this.outil('trouverMotifHumalis', `${this.texte(a[0])}, ${this.texte(a[1])}`), type: liste, opt: false };
      case 'remplacerMotif':
        return { code: this.outil('remplacerMotifHumalis', `${this.texte(a[0])}, ${this.texte(a[1])}, ${this.texte(a[2])}`), type: TEXTE, opt: false };
      // Un ensemble (bibliotheque.swift) est une liste où chaque valeur n'est qu'une fois.
      case 'ensembleVide':
        return { code: '[ValeurHumalis]()', type: { genre: 'liste', de: INCONNU, ensemble: true }, opt: false };
      case 'ensembleDe':
      case 'sansDoublons': {
        const l = this.listePresente(a[0]);
        return { code: `ensembleDeHumalis(${l.code})`, type: { ...(l.type.genre === 'liste' ? l.type : { genre: 'liste' as const, de: INCONNU }), ensemble: true }, opt: false };
      }
      case 'union':
      case 'intersection':
      case 'difference': {
        const g = this.listePresente(a[0]);
        const typeListe = g.type.genre === 'liste' ? g.type : { genre: 'liste' as const, de: INCONNU };
        return { code: `${valeur.operation}Humalis(${g.code}, ${this.vers(this.listePresente(a[1]), typeListe)})`, type: { ...typeListe, ensemble: true }, opt: false };
      }
      case 'logarithme':
        return { code: this.outil('logarithmeHumalis', this.nombre(a[0])), type: NOMBRE, opt: false };
      case 'exponentielle':
      case 'tangente':
        return { code: `${valeur.operation}Humalis(${this.nombre(a[0])})`, type: NOMBRE, opt: false };
      case 'mediane':
      case 'ecartType':
      case 'variance':
      case 'ecartTypeEchantillon':
        return { code: this.outil(`${valeur.operation}Humalis`, this.vers(this.listePresente(a[0]), { genre: 'liste', de: NOMBRE })), type: NOMBRE, opt: false };
      case 'quantile':
        return { code: this.outil('quantileListeHumalis', `${this.nombre(a[0])}, ${this.vers(this.listePresente(a[1]), { genre: 'liste', de: NOMBRE })}`), type: NOMBRE, opt: false };
      case 'covariance':
      case 'correlation': {
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        return { code: this.outil(`${valeur.operation}Humalis`, `${this.vers(this.listePresente(a[0]), nombres)}, ${this.vers(this.listePresente(a[1]), nombres)}`), type: NOMBRE, opt: false };
      }
      case 'regressionLineaire': {
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        const type: TypeValeur = { genre: 'fiche', champs: [{ nom: 'ordonnee', type: NOMBRE }, { nom: 'pente', type: NOMBRE }, { nom: 'r2', type: NOMBRE }] };
        const nomT = this.types.swift(type);
        return { code: `({ r in ${nomT}(ordonnee: r.ordonnee, pente: r.pente, r2: r.r2) }(${this.outil('regressionLineaireHumalis', `${this.vers(this.listePresente(a[0]), nombres)}, ${this.vers(this.listePresente(a[1]), nombres)}`)}))`, type, opt: false };
      }
      case 'testStudent': {
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        const type: TypeValeur = { genre: 'fiche', champs: [{ nom: 'p', type: NOMBRE }, { nom: 't', type: NOMBRE }] };
        const nomT = this.types.swift(type);
        return { code: `({ r in ${nomT}(p: r.p, t: r.t) }(${this.outil('testStudentHumalis', `${this.vers(this.listePresente(a[0]), nombres)}, ${this.vers(this.listePresente(a[1]), nombres)}`)}))`, type, opt: false };
      }
      case 'transformeeFourier': {
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        const point: TypeValeur = { genre: 'fiche', champs: [{ nom: 'amplitude', type: NOMBRE }, { nom: 'imaginaire', type: NOMBRE }, { nom: 'phase', type: NOMBRE }, { nom: 'reelle', type: NOMBRE }] };
        const nomP = this.types.swift(point);
        return { code: `${this.outil('transformeeFourierHumalis', this.vers(this.listePresente(a[0]), nombres))}.map({ ${nomP}(amplitude: $0.amplitude, imaginaire: $0.imaginaire, phase: $0.phase, reelle: $0.reelle) })`, type: { genre: 'liste', de: point }, opt: false };
      }
      case 'spectre': {
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        return { code: this.outil('spectreHumalis', this.vers(this.listePresente(a[0]), nombres)), type: nombres, opt: false };
      }
      case 'transformeeInverseFourier': {
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        const l = this.listePresente(a[0]);
        return { code: this.outil('transformeeInverseFourierHumalis', `${l.code}.map({ (reelle: $0.reelle, imaginaire: $0.imaginaire) })`), type: nombres, opt: false };
      }
      case 'resoudreEdo': {
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        const f = a[0]!;
        const n = ++this.recues;
        let recues: { nom: string; code: string; type: TypeValeur }[];
        let corps: Valeur;
        if (f.type === 'fonctionAnonyme') {
          recues = f.parametres.map((p, i) => ({ nom: p.nom, code: nomSwift(p.nom), type: i === 0 ? NOMBRE : nombres }));
          corps = f.corps;
        } else if (f.type === 'fonctionNommee' || f.type === 'variable') {
          recues = [
            { nom: ` edoT_${n}`, code: `tHumalis${n}`, type: NOMBRE },
            { nom: ` edoY_${n}`, code: `yHumalis${n}`, type: nombres },
          ];
          const argsF: Valeur[] = recues.map((r) => ({ type: 'variable', nom: r.nom }));
          corps = { type: 'appel', nom: f.nom, arguments: argsF, ...(f.type === 'variable' ? { valeur: true as const } : {}) };
        } else {
          this.refuser('« resoudre equation differentielle » attend une fonction nommée, anonyme ou dans une variable,');
          return { code: '[]', type: INCONNU, opt: false };
        }
        const signature = recues.map((r) => `${r.code}: ${this.types.swift(r.type)}`).join(', ');
        const { corps: rendu } = this.dansUneFermeture(recues, () => this.expr(corps));
        const codeCorps = this.vers(rendu, nombres);
        const leve = /\btry\b(?!!)/.test(codeCorps);
        const fermeture = `{ ${this.captures(codeCorps, true)}(${signature})${leve ? ' throws' : ''} -> [Double] in ${codeCorps} }`;
        const point: TypeValeur = { genre: 'fiche', champs: [{ nom: 't', type: NOMBRE }, { nom: 'y', type: nombres }] };
        const nomP = this.types.swift(point);
        const raide = a[5]?.type === 'booleen' && a[5].valeur ? 'true' : 'false';
        const args = `${fermeture}, ${this.vers(this.listePresente(a[1]!), nombres)}, ${this.nombre(a[2]!)}, ${this.nombre(a[3]!)}, ${this.nombre(a[4]!)}, ${raide}`;
        return { code: `${this.outil('resoudreEdoHumalis', args)}.map({ ${nomP}(${nomSwift('t')}: $0.t, ${nomSwift('y')}: $0.y) })`, type: { genre: 'liste', de: point }, opt: false };
      }
      case 'inverse': {
        const e = this.expr(a[0]);
        if (e.type.genre === 'texte') return { code: `String(${this.vers(e, TEXTE)}.reversed())`, type: TEXTE, opt: false };
        const l = this.listePresente(a[0]);
        return { code: `Array(${l.code}.reversed())`, type: l.type, opt: false };
      }
      case 'tranche': {
        const l = this.listePresente(a[0]);
        return { code: this.outil('trancheHumalis', `${l.code}, ${this.nombre(a[1])}, ${this.nombre(a[2])}`), type: l.type.genre === 'liste' ? { genre: 'liste', de: l.type.de } : l.type, opt: false };
      }
      case 'empreinte':
      case 'enBase64':
      case 'enHexadecimal':
        return { code: `${valeur.operation}Humalis(${souple(a[0])})`, type: TEXTE, opt: false };
      case 'depuisBase64':
        return { code: this.outil('depuisBase64Humalis', this.texte(a[0])), type: TEXTE, opt: false };
      case 'identifiantUnique':
        return { code: 'identifiantUniqueHumalis()', type: TEXTE, opt: false };
      case 'lireCsv':
        return { code: `lireCsvHumalis(${this.texte(a[0])})`, type: INCONNU, opt: false };
      case 'enCsv':
        return { code: `enCsvHumalis(${souple(a[0])})`, type: TEXTE, opt: false };
      // Les matrices : [[Double]] ; une forme fausse est une erreur qui dit pourquoi (bibliotheque.swift).
      case 'matrice':
      case 'transposee':
      case 'inverseMatrice':
        return { code: this.outil(`${valeur.operation}Humalis`, matrice(a[0])), type: MATRICE, opt: false };
      case 'produitMatrices':
      case 'additionMatrices':
      case 'soustractionMatrices':
        return { code: this.outil(`${valeur.operation}Humalis`, `${matrice(a[0])}, ${matrice(a[1])}`), type: MATRICE, opt: false };
      case 'echelleMatrice':
        return { code: this.outil('echelleMatriceHumalis', `${this.nombre(a[0])}, ${matrice(a[1])}`), type: MATRICE, opt: false };
      case 'determinant':
        return { code: this.outil('determinantHumalis', matrice(a[0])), type: NOMBRE, opt: false };
      case 'identite':
        return { code: this.outil('identiteHumalis', this.nombre(a[0])), type: MATRICE, opt: false };
      case 'produitScalaire': {
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        return { code: this.outil('produitScalaireHumalis', `${this.vers(this.listePresente(a[0]), nombres)}, ${this.vers(this.listePresente(a[1]), nombres)}`), type: NOMBRE, opt: false };
      }
      case 'elementMatrice':
        return { code: this.outil('elementMatriceHumalis', `${matrice(a[0])}, ${this.nombre(a[1])}, ${this.nombre(a[2])}`), type: NOMBRE, opt: false };
      case 'resoudreSysteme': {
        const bExpr = this.expr(a[1]);
        if (bExpr.type.genre === 'liste' && bExpr.type.de.genre === 'liste') {
          return { code: this.outil('resoudreSystemeMatriceHumalis', `${matrice(a[0])}, ${matrice(a[1])}`), type: MATRICE, opt: false };
        }
        const nombres: TypeValeur = { genre: 'liste', de: NOMBRE };
        return { code: this.outil('resoudreSystemeHumalis', `${matrice(a[0])}, ${this.vers(this.listePresente(a[1]), nombres)}`), type: nombres, opt: false };
      }
      case 'valeursPropres': {
        const complexe: TypeValeur = { genre: 'fiche', champs: [{ nom: 'reelle', type: NOMBRE }, { nom: 'imaginaire', type: NOMBRE }] };
        const nomC = this.types.swift(complexe);
        return { code: `${this.outil('valeursPropresHumalis', matrice(a[0]))}.map({ ${nomC}(reelle: $0.reelle, imaginaire: $0.imaginaire) })`, type: { genre: 'liste', de: complexe }, opt: false };
      }
      case 'vecteursPropres': {
        const complexe: TypeValeur = { genre: 'fiche', champs: [{ nom: 'reelle', type: NOMBRE }, { nom: 'imaginaire', type: NOMBRE }] };
        const listeC: TypeValeur = { genre: 'liste', de: complexe };
        const type: TypeValeur = { genre: 'fiche', champs: [{ nom: 'valeurs', type: listeC }, { nom: 'vecteurs', type: MATRICE }] };
        const nomC = this.types.swift(complexe);
        const nomT = this.types.swift(type);
        return { code: `({ r in ${nomT}(valeurs: r.valeurs.map({ ${nomC}(reelle: $0.reelle, imaginaire: $0.imaginaire) }), vecteurs: r.vecteurs) }(${this.outil('vecteursPropresHumalis', matrice(a[0]))}))`, type, opt: false };
      }
      case 'decompositionLu': {
        const type: TypeValeur = { genre: 'fiche', champs: [{ nom: 'l', type: MATRICE }, { nom: 'u', type: MATRICE }, { nom: 'p', type: MATRICE }] };
        const nomT = this.types.swift(type);
        return { code: `({ r in ${nomT}(l: r.l, u: r.u, p: r.p) }(${this.outil('decompositionLuHumalis', matrice(a[0]))}))`, type, opt: false };
      }
      case 'decompositionQr': {
        const type: TypeValeur = { genre: 'fiche', champs: [{ nom: 'q', type: MATRICE }, { nom: 'r', type: MATRICE }] };
        const nomT = this.types.swift(type);
        return { code: `({ r in ${nomT}(q: r.q, r: r.r) }(${this.outil('decompositionQrHumalis', matrice(a[0]))}))`, type, opt: false };
      }
      case 'decompositionCholesky':
        return { code: this.outil('decompositionCholeskyHumalis', matrice(a[0])), type: MATRICE, opt: false };
      case 'decompositionSvd': {
        const type: TypeValeur = { genre: 'fiche', champs: [{ nom: 'u', type: MATRICE }, { nom: 'valeurs', type: { genre: 'liste', de: NOMBRE } }, { nom: 'vt', type: MATRICE }] };
        const nomT = this.types.swift(type);
        return { code: `({ r in ${nomT}(u: r.u, valeurs: r.valeurs, vt: r.vt) }(${this.outil('decompositionSvdHumalis', matrice(a[0]))}))`, type, opt: false };
      }
    }
  }

  /**
   * Le code Swift qui construit un tableau (dans une fermeture qui peut lever) : son plan en JSON, ses valeurs dans
   * l'ordre du descripteur JavaScript, ses entrées. Un tableau d'une variable de la page (« bilan », calculé à part)
   * est lu tel quel : RienAMontrerHumalis tant qu'il n'est pas prêt.
   */
  tableauSwift(noeud: NoeudTableau): string {
    if (noeud.op === 'source') {
      const e = this.expr(noeud.valeur);
      return e.opt ? `try tableauPresentHumalis(${e.code})` : e.code;
    }
    const souple = (v: Valeur) => this.vers(this.expr(v), INCONNU);
    const valeurs = noeud.valeurs.map(souple);
    if (noeud.op === 'lire') valeurs.unshift(`try cheminTableauHumalis(${souple(noeud.chemin)})`);
    else if (noeud.op === 'liste') valeurs.unshift(souple(noeud.liste));
    else if (noeud.op === 'premiers') valeurs.unshift(souple(noeud.nombre));
    const entrees = [
      ...('source' in noeud ? [`source: ${this.tableauSwift(noeud.source)}`] : []),
      ...(noeud.op === 'joindre' ? [`autre: ${this.tableauSwift(noeud.autre)}`] : []),
    ];
    return `DonneesTableauHumalis(json: ${chaineSwift(JSON.stringify(planStatique(noeud, cleJson)))}, valeurs: [${valeurs.join(', ')}]${entrees.map((x) => `, ${x}`).join('')})`;
  }

  private etatRequete(variable: string): string {
    // L'état d'une variable partagée est dans Partage, le même pour tous les composants.
    const partagee = this.portee.variables.get(variable)?.code.startsWith('Partage.commun.') ?? false;
    return `${partagee ? 'Partage.commun.' : ''}etat${nomSwift(variable).replace(/^./, (c) => c.toUpperCase())}`;
  }

  private variable(nom: string): Expr {
    const lue = this.portee.variables.get(nom);
    if (lue) return { ...lue };
    this.refuser(`la variable « ${nom} », inconnue ici,`);
    return { code: 'ValeurHumalis.rien', type: INCONNU, opt: false };
  }

  private texteLitteral(valeur: Extract<Valeur, { type: 'texte' }>): string {
    if (valeur.versions) {
      return `t([${valeur.versions.map((v) => `${chaineSwift(v.code)}: ${this.parties(v.parties, v.code)}`).join(', ')}])`;
    }
    return this.parties(valeur.parties);
  }

  /** Une chaîne Swift : le texte écrit et les valeurs « \(…) ». */
  parties(parties: PartiesTexte, langue?: string): string {
    return `"${parties.map((p) => ('texte' in p ? echapper(p.texte) : `\\(${this.partie(p, langue)})`)).join('')}"`;
  }

  private partie(p: PartieVariable, langue?: string): string {
    const valeur = p.expression ?? this.cheminVersValeur(p.variable);
    const e = this.expr(valeur);
    const en = langue !== undefined && langue !== 'fr' ? `, langue: ${chaineSwift(langue)}` : '';
    if (p.format === 'dateLongue' || p.format === 'lettres') {
      const lu = p.format === 'lettres' ? `formaterEnLettres(${this.versOpt(e, NOMBRE)}${en})` : `formaterDateLongue(${this.versOpt(e, TEXTE)}${en})`;
      return p.majuscule ? `avecMajuscule(${lu}${en})` : lu;
    }
    if (p.pluriel) return `accorder(${this.versOpt(e, NOMBRE)}, ${chaineSwift(p.pluriel)}${en})`;
    if (p.format === 'date') return `formaterDate(${this.versOpt(e, TEXTE)}${en})`;
    // Un nombre entier (Int) s'écrit chiffre à chiffre, même au-delà de 2⁵³.
    if (p.format === 'nombre') return `formaterNombre(${e.type.genre === 'nombre' && e.type.entier && !e.opt ? e.code : this.versOpt(e, NOMBRE)}${en})`;
    if (p.format === 'depuis') return `formaterDepuis(${this.versOpt(e, TEXTE)}${en})`;
    if (p.format === 'Ko' || p.format === 'Mo') return `formaterTaille(${this.versOpt(e, NOMBRE)}, ${chaineSwift(p.format)}${en})`;
    if (p.format) return `formaterArgent(${this.versOpt(e, NOMBRE)}, .${p.format}${en})`;
    return e.type.genre === 'texte' && !e.opt ? e.code : `texteDe(${e.code})`;
  }

  private cheminVersValeur(chemin: string): Valeur {
    const [premier, ...reste] = chemin.split('.');
    return reste.reduce<Valeur>((objet, champ) => ({ type: 'champDonnee', objet, champ }), { type: 'variable', nom: premier });
  }

  private liste(valeur: Extract<Valeur, { type: 'liste' }>, attendu?: TypeValeur): Expr {
    const deAttendu = attendu?.genre === 'liste' ? attendu.de : undefined;
    const premier = valeur.elements[0] ? this.expr(valeur.elements[0], deAttendu) : undefined;
    const de = deAttendu ?? premier?.type ?? INCONNU;
    return { code: `[${valeur.elements.map((e) => this.vers(this.expr(e, de), de)).join(', ')}]`, type: { genre: 'liste', de }, opt: false };
  }

  private fiche(valeur: Extract<Valeur, { type: 'fiche' }>, attendu?: TypeValeur): Expr {
    const type = attendu && this.types.structDe(attendu) ? attendu : ({ genre: 'fiche', champs: valeur.champs.map((c) => ({ nom: c.nom, type: this.expr(c.valeur).type })) } satisfies TypeValeur);
    const struct = this.types.structDe(type)!;
    // Les champs dans l'ordre de la déclaration : c'est l'ordre des arguments en Swift.
    const donnes = valeur.champs.flatMap((c) => {
      const champ = struct.champs.find((s) => s.cle === cleJson(c.nom));
      return champ ? [{ champ, valeur: c.valeur }] : [];
    });
    donnes.sort((a, b) => struct.champs.indexOf(a.champ) - struct.champs.indexOf(b.champ));
    return { code: `${struct.nom}(${donnes.map((d) => `${d.champ.swift}: ${d.champ.opt ? this.versRien(this.expr(d.valeur, d.champ.type), d.champ.type) : this.vers(this.expr(d.valeur, d.champ.type), d.champ.type)}`).join(', ')})`, type, opt: false };
  }

  /**
   * Un outil qui peut échouer (bibliotheque.swift) : sa variante « …Essai » qui lève l'erreur là où elle est rattrapée
   * ou transmise ; ailleurs, l'outil qui rend une valeur vide et le dit au journal.
   */
  outil(nom: string, args: string): string {
    return this.peutLever ? `(try ${nom}Essai(${args}))` : `${nom}(${args})`;
  }

  /** Une fermeture Swift qui ne peut pas lever (filter, sorted…) : les outils y arrêtent l'application. */
  private sansLever<T>(faire: () => T): T {
    const avant = this.peutLever;
    this.peutLever = false;
    try {
      return faire();
    } finally {
      this.peutLever = avant;
    }
  }

  /** Une réponse de moteur dont les champs sont connus : lue avec son type, pour qu'une boucle en voie les champs. */
  private lue(code: string, type: TypeValeur): Expr {
    return { code: this.vers({ code, type: INCONNU, opt: false }, type), type, opt: false };
  }

  /** Un appel qui peut lever une erreur : « try » là où elle est rattrapée ou transmise ; ailleurs, une valeur vide, dite au journal. */
  leve(code: string): string {
    return this.peutLever ? `(try ${code})` : /\bawait\b/.test(code) ? `(try! ${code})` : `valeurOuVideHumalis({ try ${code} })`;
  }

  /** « f(x) », f étant une valeur (FonctionHumalis) : ses valeurs lui arrivent souples, et ce qu'elle rend aussi. */
  private appelDeValeur(valeur: Extract<Valeur, { type: 'appel' }>): Expr {
    const f = this.variable(valeur.nom);
    if (f.type.genre !== 'fonction') {
      this.refuser(`« ${valeur.nom}(…) », dont le type n'est pas connu comme une fonction (écrivez-le : avec ${valeur.nom} (fonction)),`);
      return { code: 'ValeurHumalis.rien', type: INCONNU, opt: false };
    }
    const args = valeur.arguments.map((a) => `, ${this.vers(this.expr(a), INCONNU)}`).join('');
    return { code: this.leve(`${f.opt ? `(${f.code} ?? FonctionHumalis())` : f.code}.appeler(${chaineSwift(valeur.nom)}${args})`), type: INCONNU, opt: false };
  }

  /**
   * « double » passée comme valeur : une FonctionHumalis qui convertit les valeurs reçues vers les types de la
   * fonction, puis ce qu'elle rend en valeur souple.
   */
  private fonctionNommee(nom: string): Expr {
    const fonction = this.portee.fonctions.get(nom);
    if (!fonction) {
      this.refuser(`la fonction « ${nom} », inconnue ici,`);
      return { code: 'FonctionHumalis()', type: { genre: 'fonction', retour: INCONNU }, opt: false };
    }
    const recues = `recues${++this.recues}`;
    const args = fonction.parametres.map((p, i) => {
      const lue = this.vers({ code: `${recues}[${i}]`, type: INCONNU, opt: false }, p.type);
      return `${nomSwift(p.nom)}: ${p.ouRien && !['inconnu', 'sorte'].includes(p.type.genre) ? `${recues}[${i}].estRien ? nil : ${lue}` : lue}`;
    });
    const appel = `${fonction.leve ? 'try ' : ''}${nomSwift(nom)}(${args.join(', ')})`;
    const rendu = this.vers({ code: appel, type: fonction.retour, opt: fonction.opt }, INCONNU);
    return { code: `FonctionHumalis(nombre: ${fonction.parametres.length}) { ${recues} in ${rendu} }`, type: { genre: 'fonction', parametres: fonction.parametres.map((p) => p.type), retour: fonction.retour }, opt: false };
  }

  /** « (n donne n * 2) » : une FonctionHumalis ; chaque valeur reçue est convertie vers son type, puis le calcul. */
  private fonctionAnonyme(valeur: Extract<Valeur, { type: 'fonctionAnonyme' }>): Expr {
    const recues = `recues${++this.recues}`;
    const { corps, declarations } = this.dansUneFermeture(
      valeur.parametres.map((p, i) => ({ nom: p.nom, code: nomSwift(p.nom), type: p.type, depuis: this.vers({ code: `${recues}[${i}]`, type: INCONNU, opt: false }, p.type) })),
      () => this.vers(this.expr(valeur.corps), INCONNU),
    );
    return {
      code: `FonctionHumalis(nombre: ${valeur.parametres.length}) { ${recues} in ${declarations.map((d) => `${d}; `).join('')}return ${corps} }`,
      type: { genre: 'fonction', parametres: valeur.parametres.map((p) => p.type), retour: valeur.retour },
      opt: false,
    };
  }

  /**
   * Le corps d'une fermeture Swift : ses valeurs reçues visibles sous leur nom, et toute erreur transmise (« try »).
   * `declarations` : les « let n = … » des valeurs reçues que le corps lit.
   */
  private dansUneFermeture<T>(recues: { nom: string; code: string; type: TypeValeur; depuis?: string }[], ecrire: () => T): { corps: T; declarations: string[] } {
    const avant = new Map(this.portee.variables);
    const leveAvant = this.peutLever;
    for (const r of recues) this.portee.variables.set(r.nom, { code: r.code, type: r.type, opt: false });
    this.peutLever = true;
    try {
      const corps = ecrire();
      const texte = String(corps);
      const declarations = recues.filter((r) => r.depuis !== undefined && new RegExp(`(?<![\\w.])${r.code}(?![\\w])`).test(texte)).map((r) => `let ${r.code} = ${r.depuis}`);
      return { corps, declarations };
    } finally {
      this.peutLever = leveAvant;
      this.portee.variables.clear();
      for (const [nom, lecture] of avant) this.portee.variables.set(nom, lecture);
    }
  }

  /**
   * « transformer l avec f », « filtrer », « trier … avec », « cumuler … depuis » : une fermeture Swift typée sur les
   * éléments de la liste (map, filter, reduce). La fonction donnée par son nom ou par une variable y est appelée.
   */
  private listeAvecFonction(valeur: Extract<Valeur, { type: 'listeAvecFonction' }>): Expr {
    const liste = this.listePresente(valeur.liste);
    const element = plusPrecis(valeur.element, this.elementDe(liste.type));
    const depart = valeur.depart ? this.expr(valeur.depart) : undefined;
    const cumul = depart ? (depart.type.genre === 'inconnu' ? plusPrecis(INCONNU, valeur.rendu) : depart.type) : INCONNU;
    const n = ++this.recues;
    // Les valeurs reçues et le calcul de la fermeture, quelle que soit la façon de donner la fonction.
    let recues: { nom: string; code: string; type: TypeValeur }[];
    let corps: Valeur;
    const f = valeur.fonction;
    const types = valeur.operation === 'cumuler' ? [cumul, element] : [element];
    if (f.type === 'fonctionAnonyme') {
      recues = f.parametres.map((p, i) => ({ nom: p.nom, code: nomSwift(p.nom), type: types[i] ?? p.type }));
      corps = f.corps;
    } else if (f.type === 'fonctionNommee' || f.type === 'variable') {
      recues = types.map((type, i) => ({ nom: ` recue${n}_${i}`, code: `${i === 0 && valeur.operation === 'cumuler' ? 'cumul' : 'element'}Humalis${n}`, type }));
      const args: Valeur[] = recues.map((r) => ({ type: 'variable', nom: r.nom }));
      corps = { type: 'appel', nom: f.nom, arguments: args, ...(f.type === 'variable' ? { valeur: true as const } : {}) };
    } else {
      this.refuser(`« ${valeur.operation} … avec » une fonction qui n'est ni nommée, ni écrite sur place, ni dans une variable,`);
      return { code: '[]', type: liste.type, opt: false };
    }
    const signature = recues.map((r) => `${r.code}: ${this.types.swift(r.type)}`).join(', ');
    const { corps: rendu } = this.dansUneFermeture(recues, () => this.expr(corps));
    const fermeture = (retour: TypeValeur, code: string) => {
      const leve = /\btry\b(?!!)/.test(code);
      return { texte: `{ ${this.captures(code, true)}(${signature})${leve ? ' throws' : ''} -> ${this.types.swift(retour)} in ${code} }`, leve };
    };
    let resultat: { code: string; type: TypeValeur; leve: boolean };
    switch (valeur.operation) {
      case 'transformer': {
        const type = rendu.type;
        const { texte, leve } = fermeture(type, this.vers(rendu, type));
        resultat = valeur.parallele
          ? { code: `transformerEnParalleleHumalis(${liste.code}, ${texte})`, type: { genre: 'liste', de: type }, leve: true }
          : { code: `${liste.code}.map(${texte})`, type: { genre: 'liste', de: type }, leve };
        break;
      }
      case 'filtrer': {
        const { texte, leve } = fermeture(BOOLEEN, this.vers(rendu, BOOLEEN));
        resultat = valeur.parallele
          ? { code: `filtrerEnParalleleHumalis(${liste.code}, ${texte})`, type: liste.type, leve: true }
          : { code: `${liste.code}.filter(${texte})`, type: liste.type, leve };
        break;
      }
      case 'trier': {
        const cle = rendu.type.genre === 'nombre' || rendu.type.genre === 'texte' ? rendu.type : INCONNU;
        const { texte, leve } = fermeture(cle, this.vers(rendu, cle));
        resultat = { code: `trierAvecHumalis(${liste.code}, decroissant: ${valeur.decroissant === true}, par: ${texte})`, type: liste.type, leve };
        break;
      }
      case 'cumuler': {
        const { texte, leve } = fermeture(cumul, this.vers(rendu, cumul));
        resultat = { code: `${liste.code}.reduce(${this.vers(depart!, cumul)}, ${texte})`, type: cumul, leve };
        break;
      }
    }
    return { code: resultat.leve ? this.leve(resultat.code) : resultat.code, type: resultat.type, opt: false };
  }

  private appel(valeur: Extract<Valeur, { type: 'appel' }>): Expr {
    if (valeur.valeur) return this.appelDeValeur(valeur);
    const fonction = this.portee.fonctions.get(valeur.nom);
    if (!fonction) {
      this.refuser(`la fonction « ${valeur.nom} », inconnue ici,`);
      return { code: 'ValeurHumalis.rien', type: INCONNU, opt: false };
    }
    const args = valeur.arguments.map((a, i) => {
      const parametre = fonction.parametres[i];
      return parametre ? `${nomSwift(parametre.nom)}: ${this.donne(a, parametre, valeur.nom)}` : '';
    });
    // Une fonction qui attend : son appel est attendu, avec la tâche en cours en dernier.
    if (valeur.attend) args.push(this.tache ?? 'nil');
    const appel = `${nomSwift(valeur.nom)}(${args.filter(Boolean).join(', ')})`;
    const code = valeur.attend ? `await ${appel}` : appel;
    return { code: fonction.leve || valeur.attend ? this.leve(code) : code, type: fonction.retour, opt: fonction.opt };
  }

  /** La valeur donnée au paramètre d'une fonction ; s'il peut être rien, l'absence lui arrive telle quelle. */
  private donne(a: Valeur, parametre: { nom: string; type: TypeValeur; ouRien?: true }, fonction: string): string {
    const lue = this.expr(a, parametre.type);
    return parametre.ouRien ? this.versRien(lue, parametre.type) : this.vers(lue, parametre.type, `la fonction « ${fonction} » (${parametre.nom})`);
  }

  /** Un canal : la valeur, lue comme un CanalHumalis. */
  canal(valeur: Valeur): string {
    const e = this.expr(valeur);
    if (e.type.genre !== 'canal') this.refuser('un canal attendu à cet endroit, qui n\'en est pas un,');
    return e.opt ? `${e.code}!` : e.code;
  }

  /** « lancer tache f(x) dans t » : les valeurs sont calculées tout de suite ; f les reçoit, avec sa tâche. */
  tacheLancee(valeur: { fonction: string; arguments: Valeur[]; relances: number; ligne: number }): string {
    const fonction = this.portee.fonctions.get(valeur.fonction);
    if (!fonction) {
      this.refuser(`la fonction « ${valeur.fonction} », inconnue ici,`);
      return 'TacheHumalis.finie';
    }
    const calculees = valeur.arguments.map((a, i) => {
      const parametre = fonction.parametres[i];
      return parametre ? `let v${i}: ${this.types.swift(parametre.type, parametre.ouRien === true)} = ${this.donne(a, parametre, valeur.fonction)}` : '';
    });
    const args = [...fonction.parametres.map((p, i) => `${nomSwift(p.nom)}: v${i}`), ...(fonction.attend ? ['tache'] : [])];
    return `{ () -> TacheHumalis in ${calculees.filter(Boolean).join('; ')}${calculees.length ? '; ' : ''}return lancerTacheHumalis(${chaineSwift(valeur.fonction)}, ${valeur.ligne}, ${valeur.relances}) { tache in _ = try await ${nomSwift(valeur.fonction)}(${args.join(', ')}) } }()`;
  }

  private calcul(valeur: Extract<Valeur, { type: 'calcul' }>): Expr {
    const gauche = this.expr(valeur.gauche);
    const droite = this.expr(valeur.droite);
    // Deux nombres entiers (ou un entier et un entier écrit) : « + », « - », « * » restent des Int, exacts ;
    // un dépassement du plus grand Int est une erreur qui le dit (« / » donne un nombre à virgule).
    const entier = (e: Expr) => !e.opt && ((e.type.genre === 'nombre' && e.type.entier === true) || /^-?\d+$/.test(e.code.trim()));
    const unVrai = (e: Expr) => e.type.genre === 'nombre' && e.type.entier === true;
    if (valeur.operateur !== '/' && entier(gauche) && entier(droite) && (unVrai(gauche) || unVrai(droite))) {
      const outil = { '+': 'plusEntierHumalis', '-': 'moinsEntierHumalis', '*': 'foisEntierHumalis' }[valeur.operateur];
      return { code: this.outil(outil, `${gauche.code}, ${droite.code}`), type: { genre: 'nombre', entier: true }, opt: false };
    }
    if (valeur.operateur === '+' && (gauche.type.genre === 'texte' || droite.type.genre === 'texte')) {
      return { code: `(${this.vers(gauche, TEXTE)} + ${this.vers(droite, TEXTE)})`, type: TEXTE, opt: false };
    }
    return { code: `(${this.vers(gauche, NOMBRE)} ${valeur.operateur} ${this.vers(droite, NOMBRE)})`, type: NOMBRE, opt: false };
  }

  private listeDeNombres(valeur: Valeur): string {
    const liste = this.listePresente(valeur);
    const de = this.elementDe(liste.type);
    return de.genre === 'nombre' ? liste.code : `${liste.code}.map { ${this.vers({ code: '$0', type: de, opt: false }, NOMBRE)} }`;
  }

  /** Une liste toujours présente ; une valeur souple est lue comme une liste de valeurs souples. */
  listePresente(valeur: Valeur): Expr {
    const e = this.expr(valeur);
    if (e.type.genre === 'liste') return { code: e.opt ? `(${e.code} ?? [])` : this.listeDeDoubles(e), type: e.type, opt: false };
    if (e.type.genre === 'inconnu') return { code: `${e.opt ? `(${e.code} ?? .rien)` : e.code}.enListe`, type: { genre: 'liste', de: INCONNU }, opt: false };
    this.refuser('une liste attendue à cet endroit, qui n\'en est pas une,');
    return { code: '[ValeurHumalis]()', type: { genre: 'liste', de: INCONNU }, opt: false };
  }

  /** « [0, 3, 7] » écrit tel quel est une liste d'Int en Swift : « [0.0, 3, 7] » en fait les nombres que le reste du code attend. */
  private listeDeDoubles(e: Expr): string {
    let de = e.type;
    while (de.genre === 'liste') de = de.de;
    return de.genre === 'nombre' && !de.entier && /^\[[[\]\d\s,-]*\d[[\]\d\s,-]*\]$/.test(e.code) ? e.code.replace(/\d+/, '$&.0') : e.code;
  }

  elementDe(type: TypeValeur): TypeValeur {
    return type.genre === 'liste' || type.genre === 'suite' ? type.de : INCONNU;
  }

  // ─── La carte graphique (src/cibles/apple/gpu.ts) ────────────────────────

  /** « m fois n », « transformer … avec f », « somme de … » sur la carte graphique : Metal, attendu. */
  private ctxOptim() {
    return {
      expr: (v: Valeur, attendu?: TypeValeur) => this.expr(v, attendu),
      nombre: (v: Valeur) => this.nombre(v),
      texte: (v: Valeur) => this.texte(v),
      souple: (v: Valeur) => this.vers(this.expr(v), INCONNU),
      avecLocales: <T>(noms: { nom: string; code: string; type: TypeValeur }[], f: () => T): T =>
        this.dansUneFermeture(noms, f).corps,
    };
  }

  private valeurGpu(v: Extract<Valeur, { type: 'gpu' }>): Expr {
    switch (v.operation) {
      case 'somme':
        return { code: this.leve(`await CarteGraphiqueHumalis.somme(CarteGraphiqueHumalis.simple(${this.listePresente(v.liste!).code}))`), type: NOMBRE, opt: false };
      case 'produitMatrices': {
        const matrice: TypeValeur = { genre: 'liste', de: { genre: 'liste', de: NOMBRE } };
        return { code: this.leve(`await CarteGraphiqueHumalis.produit(${this.vers(this.expr(v.gauche!, matrice), matrice)}, ${this.vers(this.expr(v.droite!, matrice), matrice)})`), type: matrice, opt: false };
      }
      case 'transformer': {
        const k = noyauTransformer(v.fonction!, v.noyau.fonctions);
        const source = ecrireNoyau('msl', k.noyau, k.corps, k.variable, v.noyau.definitions ?? []).code;
        return { code: this.leve(`await CarteGraphiqueHumalis.transformer(CarteGraphiqueHumalis.simple(${this.listePresente(v.liste!).code}), ${chaineSwift(source)})`), type: { genre: 'liste', de: NOMBRE }, opt: false };
      }
    }
  }

  // ─── Les jeux (src/cibles/apple/jeux.ts) ─────────────────────────────────

  /** « joueurs du salon », « le salon est connecte », le code, l'événement reçu et son expéditeur (Humalis/Salons.swift). */
  private valeurSalon(v: Extract<Valeur, { type: 'salon' }>): Expr {
    switch (v.operation) {
      case 'joueurs': {
        const type: TypeValeur = v.typeValeur?.genre === 'liste' ? v.typeValeur : { genre: 'liste', de: INCONNU };
        const element = type.de;
        return { code: `SalonHumalis.partage.joueurs(${this.types.swift(element)}.self, defauts: ${defautsSwift(element)})`, type, opt: false };
      }
      case 'connecte':
        return { code: 'SalonHumalis.partage.connecte', type: BOOLEEN, opt: false };
      case 'code':
        return { code: 'SalonHumalis.partage.code', type: TEXTE, opt: false };
      case 'evenement':
        return { code: 'SalonHumalis.partage.evenement', type: INCONNU, opt: false };
      case 'expediteur':
        return { code: 'SalonHumalis.partage.expediteur', type: TEXTE, opt: false };
    }
  }

  /** Une valeur lue pendant une partie : touches, manette, doigt, collisions (JeuHumalis, Humalis/Jeux.swift). */
  private valeurJeu(v: Extract<Valeur, { type: 'jeu' }>): Expr {
    this.portee.besoins.add('jeux');
    switch (v.operation) {
      case 'touche':
        return { code: `JeuHumalis.touche(${chaineSwift(v.touche ?? '')})`, type: BOOLEEN, opt: false };
      case 'bouton':
        return { code: `JeuHumalis.bouton(${chaineSwift(v.bouton ?? 'a')}, ${v.manette ?? 1})`, type: BOOLEEN, opt: false };
      case 'axe':
        return { code: `JeuHumalis.axe(${chaineSwift(v.axe ?? 'horizontal')}, ${v.manette ?? 1})`, type: NOMBRE, opt: false };
      case 'sceneTouchee':
        return { code: `JeuHumalis.sceneTouchee(${chaineSwift(v.scene ?? '')})`, type: BOOLEEN, opt: false };
      case 'point': {
        const type: TypeValeur = { genre: 'fiche', champs: [{ nom: 'x', type: NOMBRE }, { nom: 'y', type: NOMBRE }] };
        const p = `JeuHumalis.point(${chaineSwift(v.scene ?? '')})`;
        return { code: `${this.types.swift(type)}(x: ${p}.x, y: ${p}.y)`, type, opt: false };
      }
      case 'collision':
        return { code: `JeuHumalis.collision(${this.boiteJeu(this.expr(v.gauche!))}, ${this.boiteJeu(this.expr(v.droite!))})`, type: BOOLEEN, opt: false };
      case 'collisions': {
        const liste = this.listePresente(v.gauche!);
        const autre = this.boiteJeu(this.expr(v.droite!));
        const element = this.boiteJeu({ code: '$0', type: this.elementDe(liste.type), opt: false });
        return { code: `${liste.code}.filter { JeuHumalis.collision(${element}, ${autre}) ${v.negation ? '!=' : '=='} true }`, type: liste.type, opt: false };
      }
      case 'doigts': {
        const point: TypeValeur = { genre: 'fiche', champs: [{ nom: 'x', type: NOMBRE }, { nom: 'y', type: NOMBRE }] };
        return { code: `JeuHumalis.doigtsPoses(${chaineSwift(v.scene ?? '')}).map({ ${this.types.swift(point)}(x: $0.x, y: $0.y) })`, type: { genre: 'liste', de: point }, opt: false };
      }
      case 'deplacer':
      case 'rebondir': {
        // La nouvelle place et la nouvelle vitesse, rangées dans une fiche { x, y, vx, vy[, au_sol] }.
        const fiche = this.expr(v.gauche!);
        const vitesse = (nom: string) => this.vers(this.lireChamp(fiche, nom), NOMBRE);
        const champs = v.operation === 'deplacer' ? ['x', 'y', 'vx', 'vy', 'au_sol'] : ['x', 'y', 'vx', 'vy'];
        const type: TypeValeur = { genre: 'fiche', champs: champs.map((nom) => ({ nom, type: nom === 'au_sol' ? BOOLEEN : NOMBRE })) };
        const champ = (nom: string) => this.types.champ(type, nom)?.swift ?? nom;
        const vers = `.vers({ ${this.types.swift(type)}(${champs.map((c) => `${champ(c)}: $0.${c === 'au_sol' ? 'sol' : c}`).join(', ')}) })`;
        const appel = v.operation === 'deplacer'
          ? `JeuHumalis.deplacer(${this.boiteJeu(fiche)}, vx: ${vitesse('vx')}, vy: ${vitesse('vy')}, carte: ${chaineSwift(v.fichier ?? '')}, couche: ${chaineSwift(v.couche ?? '')})`
          : `JeuHumalis.rebondir(${this.boiteJeu(fiche)}, vx: ${vitesse('vx')}, vy: ${vitesse('vy')}, sur: ${this.boiteJeu(this.expr(v.droite!))})`;
        return { code: `${appel}${vers}`, type, opt: false };
      }
      case 'souris':
        return { code: `JeuHumalis.souris(${chaineSwift(v.axe ?? 'horizontal')})`, type: NOMBRE, opt: false };
      case 'objetTouche':
        return { code: `Camera3dHumalis.objetTouche(${this.boiteJeu(this.expr(v.gauche!))})`, type: BOOLEEN, opt: false };
      // La physique (Humalis/Physique.swift, Jolt).
      case 'vitesse':
        return { code: `PhysiqueHumalis.vitesse(${this.place3d(this.expr(v.gauche!))})`, type: NOMBRE, opt: false };
      case 'rayon': {
        const type: TypeValeur = { genre: 'fiche', champs: ['touche', 'distance', 'x', 'y', 'z'].map((nom) => ({ nom, type: nom === 'touche' ? BOOLEEN : NOMBRE })) };
        const champ = (nom: string) => this.types.champ(type, nom)?.swift ?? nom;
        const appel = `PhysiqueHumalis.rayon(${this.place3d(this.expr(v.gauche!))}, ${(v.vecteur ?? []).map((c) => this.nombre(c)).join(', ')}, ${v.distance ? this.nombre(v.distance) : '1'})`;
        return { code: `{ let r = ${appel}; return ${this.types.swift(type)}(${['touche', 'distance', 'x', 'y', 'z'].map((c) => `${champ(c)}: r.${c}`).join(', ')}) }()`, type, opt: false };
      }
      case 'corps': {
        // La fiche (ou chaque fiche de la liste), relue dans son corps : seuls ses champs connus changent.
        const fiche = this.expr(v.gauche!);
        const type = v.liste && fiche.type.genre === 'liste' ? fiche.type.de : fiche.type;
        const rang: Record<string, number> = { x: 0, y: 1, z: 2, vitesse_x: 3, vitesse_y: 4, vitesse_z: 5, rotation: 6, au_sol: 7 };
        const ecrire = (v.champs ?? ['x', 'y', 'z']).filter((c) => rang[c] !== undefined).map((c) => {
          const nom = this.types.champ(type, c)?.swift ?? nomSwift(c);
          return c === 'au_sol' ? `f.${nom} = e[7] != 0` : `f.${nom} = e[${rang[c]}]`;
        }).join('; ');
        const relire = (code: string) => `PhysiqueHumalis.relire(${code}, ${this.place3d({ code, type, opt: false })}) { f, e in ${ecrire} }`;
        return { code: v.liste ? `${fiche.code}.map { ficheHumalis in ${relire('ficheHumalis')} }` : relire(fiche.code), type: fiche.type, opt: fiche.opt };
      }
      case 'hauteurTerrain': {
        const res = v.fichier !== undefined ? `${nomDeLaCopie(v.fichier)}.hterr`.replace(/[^A-Za-z0-9._-]/g, '_') : '';
        return { code: `Camera3dHumalis.hauteurTerrain(${chaineSwift(v.fichier ?? '')}, ${chaineSwift(res)}, ${this.nombre(v.gauche!)}, ${this.nombre(v.droite!)})`, type: NOMBRE, opt: false };
      }
      case 'zoneChargee':
        return { code: `Camera3dHumalis.zoneChargee(${chaineSwift(v.zone ?? '')})`, type: BOOLEEN, opt: false };
      case 'repere':
        throw repereNonLu(v);
      // La suite des jeux : les chemins (Humalis/Navigation3D.swift).
      case 'chemin': {
        const etape: TypeValeur = { genre: 'fiche', champs: ['x', 'y', 'z'].map((nom) => ({ nom, type: NOMBRE })) };
        const type: TypeValeur = { genre: 'liste', de: etape };
        const champ = (nom: string) => this.types.champ(etape, nom)?.swift ?? nom;
        const ressource = (v.fichier ?? '').replace(/[^A-Za-z0-9._-]/g, '_');
        const appel = `NavigationHumalis.chemin(${chaineSwift(ressource)}, ${this.place3d(this.expr(v.gauche!))}, ${this.place3d(this.expr(v.droite!))})`;
        return { code: `${appel}.map { ${this.types.swift(etape)}(${['x', 'y', 'z'].map((c) => `${champ(c)}: $0.${c}`).join(', ')}) }`, type, opt: false };
      }
      // Les mesures de la scène (Humalis/Mesures.swift).
      case 'mesures': {
        const champsMesures: [string, string][] = [
          ['images_par_seconde', 'imagesParSeconde'],
          ['duree_ms', 'dureeMs'],
          ['logique_ms', 'logiqueMs'],
          ['physique_ms', 'physiqueMs'],
          ['dessin_ms', 'dessinMs'],
          ['appels', 'appels'],
          ['triangles', 'triangles'],
          ['textures_mo', 'texturesMo'],
        ];
        const type: TypeValeur = { genre: 'fiche', champs: champsMesures.map(([nom]) => ({ nom, type: NOMBRE })) };
        const champ = (nom: string) => this.types.champ(type, nom)?.swift ?? nomSwift(nom);
        const appel = `MesuresHumalis.commun.lire(${chaineSwift(v.scene ?? '')})`;
        return { code: `{ let m = ${appel}; return ${this.types.swift(type)}(${champsMesures.map(([h, s]) => `${champ(h)}: m.${s}`).join(', ')}) }()`, type, opt: false };
      }
    }
  }

  /** La place (x, y, z) d'une fiche 3d, en trois nombres : un corps se retrouve par elle. */
  place3d(e: Expr): string {
    return ['x', 'y', 'z'].map((c) => this.vers(this.lireChamp(e, c), NOMBRE)).join(', ');
  }

  /** Ce qu'une collision regarde d'une valeur : un rectangle (largeur, hauteur) ou un cercle (rayon). */
  boiteJeu(e: Expr): string {
    if (e.type.genre !== 'fiche') return `BoiteJeu(${e.type.genre === 'inconnu' ? (e.opt ? `${e.code} ?? .rien` : e.code) : e.opt ? `(${e.code}).map { ValeurHumalis($0) } ?? .rien` : `ValeurHumalis(${e.code})`})`;
    const champ = (nom: string) => this.vers(this.lireChamp(e, nom), NOMBRE);
    const a = (nom: string) => e.type.genre === 'fiche' && e.type.champs.some((c) => c.nom === nom);
    const cercle = a('rayon');
    // En 3d : z, la profondeur, et la rotation pour la caméra qui suit (dans l'ordre de BoiteJeu).
    const z = a('z') ? `, z: ${champ('z')}` : '';
    const profondeur = a('z') && !cercle && a('profondeur') ? `, profondeur: ${champ('profondeur')}` : '';
    const rotation = a('z') && a('rotation') ? `, rotation: ${champ('rotation')}` : '';
    // Une fiche 3d sans largeur ni hauteur (le personnage suivi par la caméra) : 0, comme le lisent les autres cibles.
    const taille = (nom: string) => (a('z') && !a(nom) ? '0' : champ(nom));
    return cercle ? `BoiteJeu(x: ${champ('x')}, y: ${champ('y')}, rayon: ${champ('rayon')}${z}${rotation})` : `BoiteJeu(x: ${champ('x')}, y: ${champ('y')}, largeur: ${taille('largeur')}, hauteur: ${taille('hauteur')}${z}${profondeur}${rotation})`;
  }

  /** « p.prix » : un champ d'une donnée, d'une fiche ou d'une valeur souple. */
  lireChamp(objet: Expr, nom: string): Expr {
    const point = objet.opt && !objet.chaine ? '?.' : '.';
    if (objet.type.genre === 'inconnu') {
      return { code: `${objet.opt ? `(${objet.code} ?? .rien)` : objet.code}[${chaineSwift(cleJson(nom))}]`, type: INCONNU, opt: false, origine: origineChampLibre(cleJson(nom)) };
    }
    if (estFichierChoisi(objet.type)) {
      const type = objet.type.genre === 'fiche' ? (objet.type.champs.find((c) => c.nom === nom)?.type ?? TEXTE) : TEXTE;
      return { code: `${objet.code}${point}${cleJson(nom)}`, type, opt: objet.opt || nom === 'apercu', chaine: objet.opt && nom !== 'apercu' };
    }
    const champ = this.types.champ(objet.type, nom);
    if (!champ) {
      if (nom === 'id') return { code: `ValeurHumalis(${objet.code})["id"]`, type: INCONNU, opt: false };
      this.refuser(`le champ « ${nom} », inconnu sur cette valeur,`);
      return { code: 'ValeurHumalis.rien', type: INCONNU, opt: false };
    }
    // Un identifiant est toujours là ; une valeur souple sait déjà dire « rien ».
    const notable = objet.type.genre === 'donnee' && champ.cle !== 'id' && champ.type.genre !== 'inconnu' && champ.type.genre !== 'sorte';
    return { code: `${objet.code}${point}${champ.swift}`, type: champ.type, opt: objet.opt || champ.opt, chaine: objet.opt && !champ.opt, ...(notable ? { origine: origineChamp((objet.type as { nom: string }).nom, champ.cle) } : {}) };
  }

  // ─── Conditions ──────────────────────────────────────────────────────────

  /** Dans « produits dont prix est inferieur a 10 », chaque nom de champ est lu sur l'élément. */
  /**
   * Les calculs de la page lus dans le test d'un « dont » : capturés une fois avant le filtre (« [meilleur =
   * meilleur] in »). Sinon, la propriété Swift serait recalculée pour chaque élément de la liste.
   */
  private captures(test: string, signee = false): string {
    const lus = [...this.portee.variables.values()]
      .filter((l) => l.calcul && new RegExp(`(?<![\\w.$\`])${l.code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w(\`])`).test(test))
      .map((l) => `${l.code} = ${l.code}`);
    // Une fermeture signée (« (x: Double) -> Bool in ») prend sa capture devant sa signature : un seul « in ».
    return lus.length ? `[${[...new Set(lus)].join(', ')}] ${signee ? '' : 'in '}` : '';
  }

  private testElement(test: Test, champs: string[], de: TypeValeur): string {
    return this.sansLever(() => this.testElementSeul(test, champs, de));
  }

  private testElementSeul(test: Test, champs: string[], de: TypeValeur): string {
    const avant = new Map(this.portee.variables);
    for (const nom of champs) {
      // « dont club est egal a club » : à droite, le nom garde son sens dans la page.
      const champ = this.lireChamp({ code: '$0', type: de, opt: false }, nom);
      this.portee.variables.set(nom, champ);
    }
    const page = champs.filter((c) => avant.has(c));
    const code = this.condition(test, page.length > 0 ? avant : undefined);
    this.portee.variables.clear();
    for (const [nom, lecture] of avant) this.portee.variables.set(nom, lecture);
    return code;
  }

  /** Une condition Swift. `droitePage` : les variables de la page, pour la droite d'une comparaison dans « dont ». */
  condition(test: Test, droitePage?: Map<string, Lecture>): string {
    if (estCombine(test)) {
      const partie = (t: Test) => (estCombine(t) ? `(${this.condition(t, droitePage)})` : this.condition(t, droitePage));
      const code = `${partie(test.gauche)} ${test.operateur === 'et' ? '&&' : '||'} ${partie(test.droite)}`;
      // « && » et « || » reçoivent leur droite comme une fermeture : un « try » doit couvrir toute la combinaison.
      return this.peutLever && /\(try /.test(code) ? `(try ${code})` : code;
    }
    if (test.negation) return `!(${this.condition({ ...test, negation: false }, droitePage)})`;
    const gauche = this.expr(test.gauche);
    const lireDroite = (attendu?: TypeValeur): Expr => {
      if (!test.droite) return { code: 'nil', type: INCONNU, opt: true };
      if (!droitePage) return this.expr(test.droite, attendu);
      const ici = new Map(this.portee.variables);
      this.portee.variables.clear();
      for (const [n, l] of ici) if (!droitePage.has(n)) this.portee.variables.set(n, l);
      for (const [n, l] of droitePage) this.portee.variables.set(n, l);
      const e = this.expr(test.droite, attendu);
      this.portee.variables.clear();
      for (const [n, l] of ici) this.portee.variables.set(n, l);
      return e;
    };
    switch (test.operateur) {
      case 'dans': {
        const droite = lireDroite();
        if (droite.type.genre === 'texte') return `${this.vers(droite, TEXTE)}.contains(${this.vers(gauche, TEXTE)})`;
        const liste = droite.type.genre === 'liste' ? this.versListe(droite) : `${this.vers(droite, INCONNU)}.enListe`;
        const de = droite.type.genre === 'liste' ? droite.type.de : INCONNU;
        return `${liste}.contains(${this.vers(gauche, de)})`;
      }
      case 'vide':
        if (gauche.type.genre === 'inconnu') return `${gauche.opt ? `(${gauche.code} ?? .rien)` : gauche.code}.estVide`;
        if (gauche.type.genre === 'texte' || gauche.type.genre === 'liste') return gauche.opt ? `((${gauche.code})?.isEmpty ?? true)` : `${gauche.code}.isEmpty`;
        return gauche.opt ? `(${gauche.code} == nil)` : 'false';
      case 'vrai':
        return gauche.type.genre === 'booleen' && !gauche.opt ? gauche.code : `(${this.vers(gauche, BOOLEEN)} == true)`;
      case 'faux':
        return gauche.type.genre === 'booleen' && !gauche.opt ? contraireDe(gauche.code) : `(${this.vers(gauche, BOOLEEN)} == false)`;
      case 'rien':
        this.types.riens.noter(gauche.origine);
        if (gauche.type.genre === 'inconnu') return `${gauche.opt ? `(${gauche.code} ?? .rien)` : gauche.code}.estRien`;
        return gauche.opt ? `(${gauche.code} == nil)` : 'false';
      case 'contient': {
        if (gauche.type.genre === 'liste') {
          return `${this.versListe(gauche)}.contains(${this.vers(lireDroite(gauche.type.de), gauche.type.de)})`;
        }
        // Une recherche vide trouve tout, comme sur le web : Foundation répond non pour un texte vide.
        const cherche = this.vers(lireDroite(TEXTE), TEXTE);
        return `(${cherche}.isEmpty || ${this.vers(gauche, TEXTE)}.contains(${cherche}))`;
      }
      case 'commencePar':
        return `${this.vers(gauche, TEXTE)}.hasPrefix(${this.vers(lireDroite(TEXTE), TEXTE)})`;
      case 'finitPar':
        return `${this.vers(gauche, TEXTE)}.hasSuffix(${this.vers(lireDroite(TEXTE), TEXTE)})`;
      default:
        return this.comparaison(test.operateur, gauche, lireDroite(gauche.type));
    }
  }

  private versListe(e: Expr): string {
    return e.opt ? `(${e.code} ?? [])` : e.code;
  }

  private comparaison(operateur: string, gauche: Expr, droite: Expr): string {
    const symbole: Record<string, string> = { egal: '==', different: '!=', inferieur: '<', superieur: '>', inferieurOuEgal: '<=', superieurOuEgal: '>=' };
    // Deux valeurs dont le type n'est connu qu'à l'exécution : un « plus grand que » les compare comme des nombres.
    if (!['egal', 'different'].includes(operateur) && gauche.type.genre === 'inconnu' && droite.type.genre === 'inconnu') {
      return `(${gauche.opt ? `(${gauche.code} ?? .rien)` : gauche.code}).enNombre ${symbole[operateur]} (${droite.opt ? `(${droite.code} ?? .rien)` : droite.code}).enNombre`;
    }
    const op = symbole[operateur];
    // Comparer à « rien », ou deux valeurs qui peuvent manquer : l'absence compte.
    if (droite.code === 'nil') {
      this.types.riens.noter(gauche.origine);
      if (gauche.type.genre === 'inconnu') return `${gauche.opt ? `(${gauche.code} ?? .rien)` : gauche.code}${operateur === 'egal' ? '.estRien' : '.estPresent'}`;
      return gauche.opt ? `(${gauche.code} ${op} nil)` : operateur === 'egal' ? 'false' : 'true';
    }
    const type = gauche.type.genre === 'inconnu' ? droite.type : gauche.type;
    if (op === '==' || op === '!=') {
      if ((gauche.type.genre === 'inconnu' || droite.type.genre === 'inconnu') && !['inconnu', 'nombre', 'texte', 'booleen'].includes(type.genre)) {
        return `(${this.versOpt(gauche, INCONNU)} ${op} ${this.versOpt(droite, INCONNU)})`;
      }
      return `(${this.versOpt(gauche, type)} ${op} ${this.versOpt(droite, type)})`;
    }
    return `(${this.vers(gauche, type)} ${op} ${this.vers(droite, type)})`;
  }
}
