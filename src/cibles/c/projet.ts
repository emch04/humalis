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
import type { Action, Application, FonctionRI, PartieVariable, Test, TypeValeur, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import type { Diagnostic } from '../../analyse/erreurs.js';
import { typeDe } from '../web/valeurs.js';
import { camel } from '../web/noms.js';
import { simplifier } from '../../analyse/elements.js';
import { ligneLocale } from '../../fichiers.js';
import { HUMALIS_C, HUMALIS_H } from './execution.js';
import { lieuNote } from '../commun/noter.js';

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
  enMemeTemps: '« en meme temps »',
  minuterie: 'une minuterie',
  navigation: '« aller a »',
  confirmation: '« confirmer »',
  demandeIa: '« demander a ia »',
};

const NOMS_VALEURS: Partial<Record<Valeur['type'], string>> = {
  champ: 'un champ de page',
  utilisateur: '« utilisateur est connecte »',
  etatRequete: 'l’état d’une requête',
  erreurRequete: '« erreur de … »',
  mouvementReduit: '« mouvement est reduit »',
  themeSombre: '« theme est sombre »',
  themeAutomatique: '« theme est automatique »',
};

const NOMS_GENERALISTE_REFUSES: Record<string, string> = {
  lireCsv: '« lire csv »',
  enCsv: '« en csv de »',
  correspond: '« correspond au motif »',
  trouverMotif: '« trouver le motif »',
  remplacerMotif: '« remplacer le motif »',
};

/** Un texte C entre guillemets : les octets UTF-8 tels quels, les caractères de contrôle échappés. */
export function chaineC(texte: string): string {
  let r = '"';
  for (const c of texte) {
    if (c === '\\') r += '\\\\';
    else if (c === '"') r += '\\"';
    else if (c === '\n') r += '\\n';
    else if (c === '\t') r += '\\t';
    else if (c === '\r') r += '\\r';
    else if (c === '?' && r.endsWith('?')) r += '\\?';
    else if (c.codePointAt(0)! < 0x20 || c === '\x7f') r += `\\${c.codePointAt(0)!.toString(8).padStart(3, '0')}`;
    else r += c;
  }
  return `${r}"`;
}

/** « entre -90 et 90 » : la vérification C d'une valeur, avec les bornes écrites à la française. */
function contratC(bornes: { min: number; max: number }, ou: string): (valeur: string) => string {
  const ecrite = (n: number) => String(n).replace('.', ',');
  return (valeur) => `h_verifier_bornes(${valeur}, ${bornes.min}, ${bornes.max}, ${chaineC(ou)}, ${chaineC(`${ecrite(bornes.min)} et ${ecrite(bornes.max)}`)})`;
}

/** Un nombre écrit dans le programme : un entier tant qu'il l'est, sinon un double exact. */
function nombreC(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 2 ** 53) return `h_entier(${n})`;
  if (Number.isNaN(n)) return 'h_non_nombre()';
  if (!Number.isFinite(n)) return n > 0 ? 'h_infini(1)' : 'h_infini(-1)';
  const ecrit = String(n);
  return `h_nombre(${/[.e]/.test(ecrit) ? ecrit : `${ecrit}.0`})`;
}

/** Les noms d'une fonction C en cours d'écriture : ses variables (cases de la pile), ses essais, ses boucles. */
class Portee {
  /** Le nom Humalis → le nom C (un pointeur vers la case de la variable). */
  readonly niveaux: Map<string, string>[] = [new Map()];
  /** Les cases à déclarer en tête de la fonction, avec leur valeur de départ éventuelle. */
  readonly cases: { nom: string; depart?: string }[] = [];
  readonly pris = new Set<string>();
  readonly types = new Map<string, TypeValeur>();
  readonly facultatives = new Set<string>();
  /** Les essais ouverts (du plus ancien au plus récent). */
  readonly essais: string[] = [];
  /** Pour chaque boucle ouverte : le nombre d'essais ouverts à son entrée. */
  readonly boucles: number[] = [];
  /** Les champs d'un élément, dans la condition d'un « dont » : nom Humalis → expression C. */
  renommes = new Map<string, string>();

  constructor(readonly fonctions: ReadonlySet<string>) {}

  trouver(nom: string): string | undefined {
    for (let i = this.niveaux.length - 1; i >= 0; i--) {
      const c = this.niveaux[i]!.get(nom);
      if (c !== undefined) return c;
    }
    return undefined;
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
    if (deja !== undefined) return deja;
    const c = this.nomLibre(nom);
    ici.set(nom, c);
    this.cases.push({ nom: c, ...(depart !== undefined ? { depart } : {}) });
    return c;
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

/** Vrai si le code C nomme `nom` en dehors de ses textes entre guillemets. */
function nomme(code: string, nom: string): boolean {
  return new RegExp(`\\b${nom}\\b`).test(code.replace(/"(?:[^"\\]|\\.)*"/g, '""'));
}

/** Le générateur : une fonction C par fonction Humalis, plus celles qu'il tire des fonctions sans nom et des « dont ». */
class GenerateurC {
  readonly refus: Refus[] = [];
  /** Les fonctions tirées des expressions (fonctions sans nom, « dont ») et les enveloppes des fonctions passées en valeur. */
  private readonly tirees: string[] = [];
  private readonly prototypes: string[] = [];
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

  constructor(private readonly application: Application, private readonly source: string, private readonly wasm = false) {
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
    }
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

  /** La valeur d'une variable Humalis (son nom C est un pointeur vers sa case). */
  private variable(nom: string, p: Portee): string {
    const renomme = p.renommes.get(nom);
    if (renomme !== undefined) return renomme;
    const c = p.trouver(nom);
    if (c !== undefined) return `*${c}`;
    if (this.fonctions.has(nom)) return this.fonctionEnValeur(nom);
    return this.refuser(`« ${nom} » n'est pas une variable que la cible C connaît ici.`);
  }

  /** « lancer tache f(…) » : f appelée avec les valeurs gardées par la tâche. */
  private enveloppeTache(nom: string): string {
    const c = this.nomsFonctions.get(nom)!;
    if (!this.enveloppesTaches.has(nom)) {
      this.enveloppesTaches.add(nom);
      const f = this.fonctions.get(nom)!;
      this.prototypes.push(`static HValeur ${c}_tache(const HValeur *valeurs);`);
      this.tirees.push(`/* « lancer tache ${nom}(…) » : le corps de la tâche. */
static HValeur ${c}_tache(const HValeur *valeurs) {
  (void)valeurs;
  return ${c}(${f.parametres.map((_, i) => `valeurs[${i}]`).join(', ')});
}
`);
    }
    return `${c}_tache`;
  }

  private fonctionEnValeur(nom: string): string {
    const c = this.nomsFonctions.get(nom)!;
    if (!this.enveloppes.has(nom)) {
      this.enveloppes.add(nom);
      const f = this.fonctions.get(nom)!;
      const args = f.parametres.map((_, i) => `nombre > ${i} ? valeurs[${i}] : H_RIEN_V`);
      this.prototypes.push(`static HValeur ${c}_valeur(const HValeur *captures, int nombre, const HValeur *valeurs);`);
      this.tirees.push(`/* « ${nom} » passée comme valeur. */
static HValeur ${c}_valeur(const HValeur *captures, int nombre, const HValeur *valeurs) {
  (void)captures;
  (void)nombre;
  (void)valeurs;
  return ${c}(${args.join(', ')});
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
    switch (v.type) {
      case 'texte': {
        const parties = v.parties;
        if (parties.every((q) => 'texte' in q)) return `h_texte(${chaineC(parties.map((q) => ('texte' in q ? q.texte : '')).join(''))})`;
        const morceaux = parties.map((q) => ('texte' in q ? `h_texte(${chaineC(q.texte)})` : this.partie(q, p)));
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
      case 'fiche':
        return `h_fiche(${v.champs.length}, ${this.tableau('HChamp', v.champs.map((c) => `{${chaineC(camel(c.nom))}, ${x(c.valeur)}}`))})`;
      case 'appel': {
        const args = v.arguments.map(x);
        if (v.valeur) return `h_appeler(${chaineC(v.nom)}, ${this.variable(v.nom, p)}, ${args.length}, ${this.tableau('HValeur', args)})`;
        const f = this.fonctions.get(v.nom);
        if (!f) return this.refuser(`la fonction « ${v.nom} » n'est pas dans ce fichier : la cible C ne traduit que les fonctions du fichier.`);
        const complets = f.parametres.map((_, i) => args[i] ?? 'H_RIEN_V');
        return `${this.nomsFonctions.get(v.nom)}(${complets.join(', ')})`;
      }
      case 'fonctionNommee':
        if (!this.fonctions.has(v.nom)) return this.refuser(`la fonction « ${v.nom} » n'est pas dans ce fichier.`);
        return this.fonctionEnValeur(v.nom);
      case 'fonctionAnonyme':
        return this.fonctionSansNom(v, p);
      case 'systeme': {
        const f = { fichiers: 'h_fichiers_du_dossier', existe: 'h_fichier_existe', environnement: 'h_environnement' }[v.operation];
        return `${f}(${x(v.argument)})`;
      }
      case 'listeAvecFonction': {
        const l = x(v.liste);
        const f = x(v.fonction);
        if (v.operation === 'transformer') return `h_transformer(${l}, ${f})`;
        if (v.operation === 'filtrer') return `h_filtrer(${l}, ${f})`;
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
        return `${facultatif ? 'h_champ_facultatif' : 'h_champ'}(${x(v.objet)}, ${chaineC(camel(v.champ))})`;
      }
      default:
        return this.refuser(`${NOMS_VALEURS[v.type] ?? `« ${v.type} »`} n'existe pas encore dans la cible C (il n'a de sens que dans une page ou une application).`);
    }
  }

  private generaliste(v: Extract<Valeur, { type: 'generaliste' }>, p: Portee): string {
    const a = v.arguments.map((w) => this.valeur(w, p));
    const math = (mot: string, f: string) => `h_math(${chaineC(mot)}, ${f}, ${a[0]})`;
    switch (v.operation) {
      case 'decouper': return `h_decouper(${a[0]}, ${a[1]})`;
      case 'joindre': return `h_joindre(${a[0]}, ${a[1] ?? 'H_RIEN_V'})`;
      case 'caracteres': return `h_caracteres(${a[0]}, ${a[1]}, ${a[2] ?? 'H_RIEN_V'}, ${a.length < 3})`;
      case 'place': return `h_place(${a[0]}, ${a[1]})`;
      case 'sansEspaces': return `h_sans_espaces(${a[0]})`;
      case 'enNombre': return `h_en_nombre(${a[0]})`;
      case 'lireJson': return `h_lire_json(${a[0]})`;
      case 'enJson': return `h_en_json(${a[0]})`;
      case 'dictionnaireVide': return 'h_dictionnaire_vide()';
      case 'valeurDans': return `h_valeur_dans(${a[0]}, ${a[1]})`;
      case 'cles': return `h_cles(${a[0]})`;
      case 'aLaCle': return `h_booleen(h_a_la_cle(${a[0]}, ${a[1]}))`;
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
      case 'inverse': return `h_inverse(${a[0]})`;
      case 'tranche': return `h_tranche(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'empreinte': return `h_empreinte(${a[0]})`;
      case 'identifiantUnique': return 'h_identifiant_unique()';
      case 'enBase64': return `h_en_base64(${a[0]})`;
      case 'depuisBase64': return `h_depuis_base64(${a[0]})`;
      // Les matrices (niveau 5).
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
      const c = p.trouver(nom);
      if (c === undefined) continue;
      noms.push(nom);
      valeurs.push(`*${c}`);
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
      portee.niveaux[0]!.set(nom, c);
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
      portee.niveaux[0]!.set(q.nom, c);
      portee.types.set(q.nom, q.type);
      tete.push(`  const HValeur *${c} = nombre > ${i} ? &valeurs[${i}] : &H_RIEN_V;`);
    });
    const corps = this.valeur(v.corps, portee);
    const utiles = tete.filter((t) => nomme(corps, /const HValeur \*(\w+)/.exec(t)![1]!));
    tete.length = 0;
    tete.push(...utiles);
    this.prototypes.push(`static HValeur ${nom}(const HValeur *captures, int nombre, const HValeur *valeurs);`);
    this.tirees.push(`/* (${v.parametres.map((q) => q.nom).join(' et ')} donne …), ligne ${ligneLocale(this.ligne)} */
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
    const ambigus = new Set(champs.filter((c) => p.trouver(c) !== undefined));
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
    const gauche = avec(champs, () => this.valeur(t.gauche, p));
    const droiteChamps = champs && ambigus?.size ? new Map([...champs].filter(([nom]) => !ambigus.has(nom))) : champs;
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
    for (const a of actions) this.action(a, p, l, retrait, retourEntier);
  }

  private action(a: Action, p: Portee, l: string[], r: string, retourEntier?: string): void {
    if (a.ligne !== undefined) this.ligne = a.ligne;
    const ligne = ligneLocale(this.ligne);
    const x = (v: Valeur) => this.valeur(v, p);
    const fin = ' h_vider(cadre);';
    const instruction = (code: string) => l.push(`${r}h_ligne = ${ligne}; ${code}${fin}`);
    const bloc = (actions: Action[]) => p.dans(() => this.actions(actions, p, l, `${r}  `, retourEntier));
    switch (a.type) {
      case 'locale': {
        const valeur = x(a.valeur);
        const c = p.declarer(a.nom);
        p.types.set(a.nom, a.typeValeur);
        if (a.valeur.type === 'rien') p.facultatives.add(a.nom);
        else p.facultatives.delete(a.nom);
        instruction(`h_changer(${c}, ${valeur});`);
        return;
      }
      case 'affectation': {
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
        const c = p.trouver(a.liste);
        if (c === undefined) return void this.refuser(`« ${a.liste} » n'est pas une variable que la cible C connaît ici.`);
        instruction(`${a.unique ? 'h_ajouter_unique' : 'h_ajouter'}(${c}, ${x(a.valeur)});`);
        return;
      }
      case 'retrait': {
        const c = p.trouver(a.liste);
        if (c === undefined) return void this.refuser(`« ${a.liste} » n'est pas une variable que la cible C connaît ici.`);
        instruction(`h_retirer(${c}, ${x(a.valeur)});`);
        return;
      }
      case 'message':
        if (a.action || a.duree) this.refuser('un message avec un bouton ou une durée n\'existe pas dans un programme en ligne de commande.');
        instruction(`h_afficher(${x(a.texte)}, ${a.genre === 'erreur'});`);
        return;
      case 'note': {
        const libelles = a.valeurs.map((v) => chaineC(v.libelle));
        const valeurs = a.valeurs.map((v) => x(v.valeur));
        const titres = a.valeurs.map((v) => String(Boolean(v.titre)));
        instruction(`h_noter(${chaineC(lieuNote(this.ligne))}, ${a.valeurs.length}, (const char *const[]){${libelles.join(', ')}}, (HValeur[]){${valeurs.join(', ')}}, (const bool[]){${titres.join(', ')}});`);
        return;
      }
      case 'fichier':
        if (a.operation === 'lire') {
          const chemin = x(a.chemin);
          instruction(`h_changer(${this.cible(a.variable!, p)}, h_lire_fichier(${chemin}));`);
        } else instruction(`h_ecrire_fichier(${x(a.chemin)}, ${x(a.valeur!)}, ${a.operation === 'ajouter'});`);
        return;
      case 'systeme':
        if (a.operation === 'creerDossier') instruction(`h_creer_dossier(${x(a.chemin)});`);
        else if (a.operation === 'supprimerFichier') instruction(`h_supprimer_fichier(${x(a.chemin)});`);
        else this.refuser('« lancer la commande » n\'existe pas encore dans la cible C.');
        return;
      // Les tâches et les canaux (niveau 5).
      case 'lancementTache': {
        if (this.wasm) {
          // La variable existe quand même : ses lectures plus bas ne font pas d'autre refus.
          if (a.variable !== undefined && p.trouver(a.variable) === undefined) p.declarer(a.variable);
          return void this.refuser('« lancer tache » n\'existe pas en WebAssembly, qui n\'a pas de fils d\'exécution : compilez sans --wasm.');
        }
        const f = this.fonctions.get(a.fonction);
        if (!f || f.externe) return void this.refuser(`« lancer tache » lance une fonction écrite dans le fichier ; « ${a.fonction} » n'en est pas une.`);
        const args = f.parametres.map((_, i) => (a.arguments[i] ? x(a.arguments[i]!) : 'H_RIEN_V'));
        const lancement = `h_lancer_tache(${chaineC(a.fonction)}, ${a.ligne ?? 0}, ${a.relances}, ${this.enveloppeTache(a.fonction)}, ${args.length}, ${this.tableau('HValeur', args)})`;
        if (a.variable !== undefined) instruction(`h_changer(${p.trouver(a.variable) ?? p.declarer(a.variable)}, ${lancement});`);
        else instruction(`(void)${lancement};`);
        return;
      }
      case 'finDeTache':
        instruction(`${a.operation === 'attendre' ? 'h_attendre_tache' : 'h_arreter_tache'}(${x(a.tache)});`);
        return;
      case 'canal':
        if (a.operation === 'envoyer') instruction(`h_envoyer(${x(a.canal)}, ${x(a.valeur!)});`);
        else if (a.operation === 'recevoir') {
          const canal = x(a.canal);
          instruction(`h_changer(${p.trouver(a.variable!) ?? p.declarer(a.variable!)}, h_recevoir(${canal}));`);
        } else instruction(`h_fermer_canal(${x(a.canal)});`);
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
      case 'rendre': {
        let valeur = x(a.valeur);
        if (retourEntier) valeur = `h_verifier_entier(${valeur}, ${chaineC(retourEntier)})`;
        if (this.retourBornes) valeur = this.retourBornes(valeur);
        const sorties = this.sortirDesEssais(p, 0);
        if (sorties) l.push(`${r}h_ligne = ${ligne}; { HValeur rendue = ${valeur}; ${sorties}return h_fermer(cadre, rendue); }`);
        else l.push(`${r}h_ligne = ${ligne}; return h_fermer(cadre, ${valeur});`);
        return;
      }
      case 'si': {
        l.push(`${r}h_ligne = ${ligne};`);
        l.push(`${r}if (H_TEST(cadre, ${this.test(a.test, p)})) {`);
        bloc(a.alors);
        if (a.sinon.length) {
          l.push(`${r}} else {`);
          bloc(a.sinon);
        }
        l.push(`${r}}`);
        return;
      }
      case 'selon': {
        l.push(`${r}h_ligne = ${ligne};`);
        const valeur = x(a.valeur);
        a.cas.forEach((c, i) => {
          const test = c.valeurs.map((v) => `h_egal(${valeur}, ${x(v)})`).join(' || ');
          l.push(`${r}${i ? '} else ' : ''}if (H_TEST(cadre, ${test})) {`);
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
        l.push(`${r}h_ligne = ${ligne};`);
        p.boucles.push(p.essais.length);
        if (a.canal) {
          // « pour chaque v dans m » sur un canal : chaque valeur, jusqu'à ce qu'il soit fermé et vide.
          const source = p.cache(`${a.variable}_canal`);
          const i = p.nomLibre(`${a.variable}_i`);
          l.push(`${r}h_changer(${source}, ${x(a.liste)});${fin}`);
          p.dans(() => {
            const c = p.declarer(a.variable);
            p.types.set(a.variable, a.typeVariable);
            l.push(`${r}for (size_t ${i} = 0; H_TEST(cadre, h_canal_suivant(*${source}, &${i}, ${c}));) {`);
            this.actions(a.corps, p, l, `${r}  `, retourEntier);
          });
          l.push(`${r}}`);
          l.push(`${r}h_changer(${source}, H_RIEN_V);`);
        } else if (a.liste.type === 'intervalle') {
          const i = p.nomLibre(`${a.variable}_i`);
          const borne = (v: Valeur) => (v.type === 'nombre' && Number.isInteger(v.valeur) ? `${v.valeur}.0` : `h_plancher(${x(v)})`);
          l.push(`${r}for (double ${i} = ${borne(a.liste.debut)}, ${i}_fin = ${borne(a.liste.fin)}; ${i} <= ${i}_fin; ${i}++) {`);
          p.dans(() => {
            const c = p.declarer(a.variable);
            p.types.set(a.variable, a.typeVariable);
            l.push(`${r}  h_changer(${c}, h_compteur(${i}));${fin}`);
            this.actions(a.corps, p, l, `${r}  `, retourEntier);
          });
          l.push(`${r}}`);
        } else {
          const liste = p.cache(`${a.variable}_liste`);
          const i = p.nomLibre(`${a.variable}_i`);
          l.push(`${r}h_changer(${liste}, h_parcourir(${x(a.liste)}));${fin}`);
          l.push(`${r}for (size_t ${i} = 0; ${i} < h_taille(*${liste}); ${i}++) {`);
          p.dans(() => {
            const c = p.declarer(a.variable);
            p.types.set(a.variable, a.typeVariable);
            l.push(`${r}  h_changer(${c}, h_element_i(*${liste}, ${i}));${fin}`);
            this.actions(a.corps, p, l, `${r}  `, retourEntier);
          });
          l.push(`${r}}`);
          l.push(`${r}h_changer(${liste}, H_RIEN_V);`);
        }
        p.boucles.pop();
        return;
      }
      case 'tantQue':
        l.push(`${r}h_ligne = ${ligne};`);
        p.boucles.push(p.essais.length);
        l.push(`${r}while (H_TEST(cadre, ${this.test(a.test, p)})) {`);
        bloc(a.corps);
        l.push(`${r}}`);
        p.boucles.pop();
        return;
      case 'repeter': {
        l.push(`${r}h_ligne = ${ligne};`);
        const fois = p.nomLibre('fois');
        p.boucles.push(p.essais.length);
        l.push(`${r}for (double ${fois} = 0; H_TEST(cadre, h_moins_que(${fois}, ${x(a.fois)})); ${fois}++) {`);
        bloc(a.corps);
        l.push(`${r}}`);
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
      default:
        this.refuser(`${NOMS_ACTIONS[a.type] ?? 'cette action'} n'existe pas encore dans la cible C (un programme C sait calculer, afficher, lire et écrire des fichiers, attendre et quitter).`);
    }
  }

  // ─── Les fonctions ────────────────────────────────────────────────────

  /** Une fonction C : ses cases en tête, puis son corps ; elle rend sa valeur par h_fermer. */
  private corpsDeFonction(entete: string, parametres: { nom: string; c: string; recu: string; verifie?: string; borne?: boolean; type: TypeValeur }[], corps: Action[], p: Portee, ligneDebut: number, retourEntier?: string, sansRetour = false): string {
    const l: string[] = [];
    this.ligne = ligneDebut;
    for (const q of parametres) {
      p.niveaux[0]!.set(q.nom, q.c);
      p.types.set(q.nom, q.type);
    }
    this.actions(corps, p, l, '  ', retourEntier);
    const tete = [`  HCadre cadre = h_ouvrir();`];
    if (parametres.some((q) => q.verifie || q.borne)) tete.push(`  h_ligne = ${ligneLocale(ligneDebut)};`);
    const corps_ = l.join('\n');
    for (const q of parametres) {
      const recu = q.verifie ? `h_verifier_entier(${q.recu}, ${chaineC(q.verifie)})` : q.recu;
      if (nomme(corps_, q.c)) tete.push(`  HValeur *${q.c} = h_parametre(${recu});`);
      else tete.push(q.verifie ? `  (void)${recu};` : `  (void)${q.recu};`);
    }
    for (const c of p.cases) tete.push(`  HValeur *${c.nom} = h_variable();${c.depart ? ` h_changer(${c.nom}, ${c.depart});` : ''}`);
    const finale = sansRetour ? '  h_fermer(cadre, H_RIEN_V);' : '  return h_fermer(cadre, H_RIEN_V);';
    return `${entete} {\n${tete.join('\n')}\n${l.join('\n')}${l.length ? '\n' : ''}${finale}\n}\n`;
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
    return `/* fonction ${f.nom} : « ${externe.symbole} » de la bibliothèque C « ${externe.bibliotheque} » (${this.source}, ligne ${ligneLocale(f.ligne)}) */
${entete} {
${lignes.join('\n')}
}
`;
  }

  /** Dans une fonction qui « rend nombre entre … et … » : la vérification de chaque valeur rendue. */
  private retourBornes: ((valeur: string) => string) | undefined;

  fonction(f: FonctionRI): string {
    this.retourBornes = undefined;
    if (f.externe) return this.fonctionExterne(f);
    const p = new Portee(new Set(this.nomsFonctions.values()));
    const c = this.nomsFonctions.get(f.nom)!;
    const parametres = f.parametres.map((q) => {
      const nom = p.nomLibre(q.nom);
      const verifie = q.type.genre === 'nombre' && q.type.entier ? `la fonction « ${f.nom} » (${q.nom})` : undefined;
      // « (nombre entre 0 et 20) » : le contrat, vérifié à l'entrée.
      const bornes = q.type.genre === 'nombre' && q.type.bornes ? contratC(q.type.bornes, `la fonction « ${f.nom} » attend pour « ${q.nom} »`) : undefined;
      return { nom: q.nom, c: nom, recu: bornes ? bornes(`${nom}_recu`) : `${nom}_recu`, type: q.type, ...(verifie ? { verifie } : {}), ...(bornes ? { borne: true } : {}) };
    });
    const recus = parametres.map((q) => (q.borne ? q.recu.match(/^h_verifier_bornes\((\w+)/)![1]! : q.recu));
    const entete = `static HValeur ${c}(${recus.map((r) => `HValeur ${r}`).join(', ') || 'void'})`;
    this.prototypes.push(`${entete};`);
    const retourEntier = f.retour.genre === 'nombre' && f.retour.entier ? `la fonction « ${f.nom} » (rend nombre entier)` : undefined;
    // « rend nombre entre 0 et 100 » : chaque « rendre » est vérifié.
    this.retourBornes = f.retour.genre === 'nombre' && f.retour.bornes ? contratC(f.retour.bornes, `la fonction « ${f.nom} » rend`) : undefined;
    const signature = `fonction ${f.nom}${f.parametres.length ? ` avec ${f.parametres.map((q) => q.nom).join(' et ')}` : ''}`;
    return `/* ${signature} (${this.source}, ligne ${ligneLocale(f.ligne)}) */\n${this.corpsDeFonction(entete, parametres, f.corps, p, f.ligne, retourEntier)}`;
  }

  programme(): string {
    this.retourBornes = undefined;
    const prog = this.application.programme!;
    const p = new Portee(new Set(this.nomsFonctions.values()));
    const arguments_ = { nom: 'arguments', c: p.nomLibre('arguments'), recu: 'arguments_recus', type: { genre: 'liste', de: { genre: 'texte' } } as TypeValeur };
    return `/* programme : (${this.source}, ligne ${ligneLocale(prog.ligne)}) */\n${this.corpsDeFonction('static void programme_humalis(HValeur arguments_recus)', [arguments_], prog.corps, p, prog.ligne, undefined, true)}`;
  }

  /** Tout programme.c. */
  generer(): string {
    const fonctions = this.application.fonctions.map((f) => this.fonction(f));
    const principal = this.programme();
    return `/*
 * Produit par Humalis depuis ${this.source} : un programme en C.
 * Compilez-le avec : make   (ou : cc -O2 -o programme programme.c humalis.c -lm)
 *
 * Chaque valeur est un HValeur (voir humalis.h). Une variable Humalis est un pointeur vers sa case : *total lit la
 * valeur, h_changer(total, …) la change. h_vider(cadre) libère d'un coup les valeurs intermédiaires d'une instruction.
 */
#include "humalis.h"
#include <stddef.h>
${this.externes.size ? `\n/* ─── Les fonctions C appelées (« utiliser bibliotheque ») ──────────── */\n\n${[...this.externes].join('\n')}\n` : ''}
/* ─── Les déclarations ─────────────────────────────────────────────── */

${this.prototypes.join('\n')}
static void programme_humalis(HValeur arguments_recus);
${this.tirees.length ? `\n/* ─── Les fonctions sans nom et les conditions des « dont » ─────────── */\n\n${this.tirees.join('\n')}` : ''}
/* ─── Les fonctions du fichier ─────────────────────────────────────── */

${fonctions.join('\n')}
/* ─── Le programme ─────────────────────────────────────────────────── */

${principal}
int main(int argc, char **argv) {
  return h_lancer(argc, argv, programme_humalis);
}
`;
  }
}

/** Les options du WebAssembly : setjmp/longjmp par les exceptions de wasm, et 8 Mo de pile (64 Ko par défaut). */
export const OPTIONS_WASM = ['-O2', '-std=c11', '-mllvm', '-wasm-enable-sjlj', '-Wl,-z,stack-size=8388608'];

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

/** Les bibliothèques C à lier (-lm, puis celles de « utiliser bibliotheque »). */
export function bibliothequesC(application: Application): string[] {
  return [...new Set(['m', ...application.fonctions.flatMap((f) => (f.externe ? [f.externe.bibliotheque] : []))])];
}

/** « utiliser bibliotheque » sur une autre cible que C : refusé, avec la ligne de chaque fonction C. */
export function verifierBibliothequesHorsC(application: Application, cible: string): Diagnostic[] {
  return application.fonctions
    .filter((f) => f.externe)
    .map((f) => ({ gravite: 'erreur' as const, ligne: f.ligne, message: `la fonction « ${f.nom} » vient de la bibliothèque C « ${f.externe!.bibliotheque} » (${f.externe!.symbole}) : elle n'existe que dans la cible C. La cible ${cible} ne sait pas appeler du C ; compilez avec --cible c.` }));
}

/** Ce que la cible C ne sait pas encore faire : une erreur par endroit, avec sa ligne. Rien n'est écrit s'il y en a. */
export function verifierPourC(application: Application, source = 'programme.humalis', options: { wasm?: boolean } = {}): Diagnostic[] {
  if (!application.programme) {
    return [{ gravite: 'erreur', ligne: 1, message: 'ce fichier n\'a pas de bloc « programme : » : la cible C produit un programme depuis ce bloc (programme : puis ses actions, décalées).' }];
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

/** Les fichiers du programme C : programme.c, l'exécution (humalis.h, humalis.c), un Makefile et un LISEZMOI. */
export function genererProgrammeC(application: Application, options: { nom: string; source: string }): Map<string, string> {
  const g = new GenerateurC(application, options.source);
  const code = g.generer();
  const makefile = `# Produit par Humalis depuis ${options.source}.
#   make            le programme (./programme)
#   make verifier   avec AddressSanitizer et LeakSanitizer (fuites et accès hors des bornes)
#   make wasm       en WebAssembly (programme.wasm, lancé par : node lancer.mjs), avec wasi-sdk (WASI_SDK_PATH)
CC ?= cc
CFLAGS ?= -O2 -std=c11 -Wall -pthread
LDLIBS = ${bibliothequesC(application).map((b) => `-l${b}`).join(' ')}
WASI_SDK_PATH ?= /opt/wasi-sdk

programme: programme.c humalis.c humalis.h
\t$(CC) $(CFLAGS) -o programme programme.c humalis.c $(LDLIBS)

verifier: programme.c humalis.c humalis.h
\t$(CC) -O1 -g -std=c11 -pthread -fsanitize=address,undefined -fno-omit-frame-pointer -o programme-verifie programme.c humalis.c $(LDLIBS)

wasm: programme.c humalis.c humalis.h
\t$(WASI_SDK_PATH)/bin/clang --target=wasm32-wasip1 ${OPTIONS_WASM.join(' ')} -o programme.wasm programme.c humalis.c $(LDLIBS) -lsetjmp

clean:
\trm -f programme programme-verifie programme.wasm

.PHONY: verifier clean
`;
  const lisezmoi = `# ${options.nom}

Un programme en C, produit par Humalis depuis \`${options.source}\`.

\`\`\`sh
make
./programme premier-argument deuxieme-argument
\`\`\`

Il ne dépend que de la bibliothèque C : \`cc -O2 -o programme programme.c humalis.c -lm\` suffit aussi.

- \`programme.c\` : le programme, une fonction C par fonction Humalis ;
- \`humalis.h\`, \`humalis.c\` : l'exécution (les valeurs, les textes, les listes, les fichiers).

Sans ramasse-miettes : chaque valeur compte ses références et part dès qu'on ne la tient plus ; une liste partagée
est recopiée quand on la change (copie à l'écriture) ; les valeurs intermédiaires d'une instruction sont libérées
d'un coup à sa fin. \`make verifier\` construit le programme avec AddressSanitizer et LeakSanitizer.

Le code de sortie est celui de \`quitter avec le code …\`, 0 quand le programme va jusqu'au bout, et 1 quand une
erreur l'arrête (le message, avec sa ligne dans \`${options.source}\`, est écrit sur la sortie d'erreur).
`;
  return new Map([
    ['programme.c', code],
    ['humalis.h', HUMALIS_H],
    ['humalis.c', HUMALIS_C],
    ['Makefile', makefile],
    ['LISEZMOI.md', lisezmoi],
  ]);
}
