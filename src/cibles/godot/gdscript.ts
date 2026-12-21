/**
 * Le générateur GDScript de la logique Humalis (cible Godot) : valeurs, calculs, conditions, boucles,
 * fonctions, fiches, listes, dictionnaires, textes, dates, fichiers et erreurs avec leur ligne, depuis la
 * représentation intermédiaire, comme les générateurs JavaScript, Swift, Kotlin, C# et C.
 *
 * Le code produit appelle le moteur d'exécution `humalis.gd` (execution.ts), chargé une fois sous le nom `H`. Les
 * listes et les fiches sont des valeurs : une valeur lue dans une variable, une liste ou une fiche est copiée là où
 * elle est rangée ailleurs, et une fonction copie à l'entrée la liste qu'elle change sur place.
 *
 * GDScript n'a pas d'exceptions : après chaque instruction qui peut échouer, le code produit remonte (`if H.e:
 * return null`), sort de la boucle d'un « essayer » (`break`), ou garde la suite du bloc d'« essayer » sous
 * `if not H.e:`.
 *
 * Les tâches, les canaux et les suites sont des coroutines de GDScript : une fonction qui attend (un canal, une tâche,
 * une durée) est appelée avec `await`, et l'ordonnanceur de `humalis.gd` (taches.ts) reprend chaque tâche à son tour.
 * Une suite est une méthode (qui rend la suite) et sa coroutine (`_suite_…`, qui produit les valeurs).
 */
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Action, Application, FonctionRI, PartieVariable, Test, TypeValeur, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import { listesChangeesSurPlace } from '../../ri/actions.js';
import { ligneLocale } from '../../fichiers.js';
import { simplifier } from '../../analyse/elements.js';
import { camel } from '../web/noms.js';
import { lieuNote } from '../commun/noter.js';
import { EXECUTION_GD } from './execution.js';
import { VERSION_GODOT } from './version.js';

/** Les mots que GDScript réserve, ses fonctions globales et celles de tout objet : un nom Humalis ne les prend pas tels quels. */
const RESERVES_GD = new Set([
  'if', 'elif', 'else', 'for', 'while', 'match', 'when', 'break', 'continue', 'pass', 'return', 'class', 'class_name', 'extends', 'is', 'in', 'as',
  'self', 'super', 'signal', 'func', 'static', 'const', 'enum', 'var', 'breakpoint', 'preload', 'await', 'yield', 'assert', 'void', 'and', 'or', 'not',
  'true', 'false', 'null', 'abs', 'absf', 'absi', 'acos', 'acosh', 'asin', 'asinh', 'atan', 'atan2', 'atanh', 'ceil', 'ceilf', 'ceili', 'clamp',
  'clampf', 'clampi', 'cos', 'cosh', 'ease', 'error_string', 'exp', 'floor', 'floorf', 'floori', 'fmod', 'fposmod', 'hash', 'lerp', 'lerpf', 'log', 'max',
  'maxf', 'maxi', 'min', 'minf', 'mini', 'posmod', 'pow', 'print', 'printerr', 'printraw', 'prints', 'printt', 'push_error', 'push_warning', 'randf',
  'randi', 'randomize', 'round', 'roundf', 'roundi', 'seed', 'sign', 'signf', 'signi', 'sin', 'sinh', 'snapped', 'sqrt', 'str', 'tan', 'tanh', 'typeof',
  'weakref', 'wrap', 'wrapf', 'wrapi', 'char', 'convert', 'len', 'load', 'range', 'ord', 'is_nan', 'is_inf', 'is_finite', 'get', 'set', 'call', 'callv',
  'free', 'connect', 'disconnect', 'emit_signal', 'notification', 'get_class', 'is_class', 'has_method', 'get_script', 'set_script', 'to_string',
  'set_meta', 'get_meta', 'init', 'reference', 'unreference', 'h', 'programme_humalis',
  // Le script racine d'un jeu hérite de Node2D (ou Node3D) : ses propriétés et ses méthodes ne se cachent pas.
  'j', 'position', 'rotation', 'scale', 'skew', 'transform', 'visible', 'modulate', 'name', 'owner', 'material', 'texture', 'show', 'hide', 'draw',
  'ready', 'rotate', 'translate', 'duplicate', 'script', 'multiplayer', 'process_mode', 'top_level', 'basis', 'quaternion', 'cartes',
]);

/** Le nom GDScript d'une variable ou d'une fonction Humalis. */
export function nomGd(nom: string): string {
  let r = simplifier(nom) || 'valeur';
  if (/^[0-9]/.test(r)) r = `v${r}`;
  return RESERVES_GD.has(r) ? `${r}_` : r;
}

/** Une chaîne GDScript ou de fichier de réglages Godot entre guillemets, sur une seule ligne. */
export function chaineGd(texte: string): string {
  let r = '"';
  for (const c of texte) {
    const code = c.codePointAt(0)!;
    if (c === '\\') r += '\\\\';
    else if (c === '"') r += '\\"';
    else if (c === '\n') r += '\\n';
    else if (c === '\t') r += '\\t';
    else if (c === '\r') r += '\\r';
    else if (code < 0x20 || code === 0x7f || code === 0x85 || code === 0x2028 || code === 0x2029) {
      r += `\\u${code.toString(16).padStart(4, '0')}`;
    } else r += c;
  }
  return `${r}"`;
}

/** Le descripteur GDScript du schéma d'une variable fiche pour valider `charger la partie … dans etat`, ou undefined. */
function schemaTypePartie(type: TypeValeur | undefined, profondeur = 0): string | undefined {
  if (!type || profondeur > 16) return undefined;
  switch (type.genre) {
    case 'nombre': {
      const p = ['"g": "nombre"'];
      if (type.entier) p.push('"e": true');
      if (type.bornes) p.push(`"min": ${nombreGd(type.bornes.min)}`, `"max": ${nombreGd(type.bornes.max)}`);
      return `{${p.join(', ')}}`;
    }
    case 'texte':
      return '{"g": "texte"}';
    case 'booleen':
      return '{"g": "booleen"}';
    case 'liste': {
      const sous = schemaTypePartie(type.de, profondeur + 1);
      return sous ? `{"g": "liste", "de": ${sous}}` : '{"g": "liste"}';
    }
    case 'fiche': {
      if (type.recursif || type.formes || type.role) return undefined;
      const champs: string[] = [];
      for (const ch of type.champs) {
        const sc = schemaTypePartie(ch.type, profondeur + 1);
        if (sc) champs.push(`${chaineGd(camel(ch.nom))}: ${sc}`);
      }
      return `{"g": "fiche", "c": {${champs.join(', ')}}}`;
    }
    default:
      return undefined;
  }
}
/** Un texte inséré dans un commentaire d'une ligne (`#`, `##` ou `;`) : sans saut de ligne ni caractère de contrôle. */
export function commentaireGd(texte: string): string {
  return texte.replace(/[\x00-\x1f\x7f\u0085\u2028\u2029]+/g, ' ');
}

/**
 * Un nombre GDScript : toujours un flottant, comme les nombres de JavaScript, et lu par Godot exactement comme
 * JavaScript le lit. Godot n'arrondit pas toujours juste un nombre écrit avec beaucoup de chiffres
 * (« 0.016666666666666666 » y vaut un bit de moins que 1/60) : jusqu'à 12 chiffres significatifs (et pour un entier
 * jusqu'à 15 chiffres), l'écriture la plus courte est lue juste ; au-delà, le nombre est écrit sous une forme exacte,
 * une fraction (« (1.0 / 60.0) », « (PI / 180.0) ») ou, à défaut, un entier divisé par une puissance de deux.
 */
export function nombreGd(n: number): string {
  if (Number.isNaN(n)) return 'NAN';
  if (!Number.isFinite(n)) return n > 0 ? 'INF' : '-INF';
  if (Object.is(n, -0)) return '-0.0';
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return `${n}.0`;
  const ecrit = String(n);
  const chiffres = ecrit.replace(/^-/, '').replace(/e.*$/, '').replace('.', '').replace(/^0+/, '').replace(/0+$/, '').length;
  if (!Number.isInteger(n) && !ecrit.includes('e') && chiffres <= 12) return ecrit;
  return nombreExactGd(n);
}

/** Un nombre écrit sans passer par la lecture des nombres décimaux de Godot (voir nombreGd). */
function nombreExactGd(n: number): string {
  for (let q = 2; q <= 1000; q++) {
    const p = Math.round(n * q);
    if (Math.abs(p) < 1e12 && p / q === n) return `(${p}.0 / ${q}.0)`;
  }
  for (let q = 1; q <= 1000; q++) {
    const p = Math.round((n * q) / Math.PI);
    if (p !== 0 && Math.abs(p) < 1e6 && (Math.PI * p) / q === n) return p === 1 ? `(PI / ${q}.0)` : `(PI * ${p}.0 / ${q}.0)`;
  }
  // n = m × 2^e, m entier (au plus 53 bits) : chaque morceau est exact, la division par une puissance de deux aussi.
  let e = 0;
  let m = n;
  while (!Number.isInteger(m)) {
    m *= 2;
    e--;
  }
  while (Math.abs(m) > 2 ** 53) {
    m /= 2;
    e++;
  }
  if (e === 0) return `float(${m})`;
  if (e < 0 && e >= -62) return `(float(${m}) / ${2n ** BigInt(-e)})`;
  if (e > 0 && e <= 62) return `(float(${m}) * ${2n ** BigInt(e)})`;
  return `(float(${m}) * pow(2.0, ${e}.0))`;
}

/** Les valeurs qui viennent d'une variable, d'une liste ou d'une fiche : copiées là où elles sont rangées ailleurs. */
const LUES = new Set<Valeur['type']>(['variable', 'element', 'champDonnee', 'appel']);

/** Comment le code remonte après une erreur : sortir de la fonction, de la boucle, ou garder la suite sous « if not H.e ». */
export type Sortie = 'retour' | 'casser' | 'imbriquer';

/** Les noms d'une fonction en cours : les variables déclarées par bloc, leur type, les renommées, les compteurs. */
export class Portee {
  blocs: Set<string>[] = [new Set()];
  types = new Map<string, TypeValeur>();
  facultatives = new Set<string>();
  renommes = new Map<string, string>();
  compteur = { n: 0 };
  /** Les suites parcourues autour de l'instruction en cours : « rendre » les ferme d'abord. */
  suites: string[] = [];
  /**
   * `pris` : les noms des variables du script (celles de la page dans le script racine d'un jeu) ; une variable locale
   * ou un paramètre du même nom les cacherait (Godot le signale dans l'éditeur) : il est renommé.
   */
  constructor(readonly retour: string, readonly fonctions: Map<string, string>, readonly pris: ReadonlySet<string> = new Set()) {}

  /** Le nom GDScript d'une variable Humalis lue ici. */
  nom(nom: string): string {
    return this.renommes.get(nom) ?? nomGd(nom);
  }

  declaree(nom: string): boolean {
    const gd = this.nom(nom);
    return this.blocs.some((b) => b.has(gd));
  }

  /** « var x = … » la première fois dans la fonction ; « x = … » ensuite (GDScript refuse de redéclarer un nom). */
  declarer(nom: string): string {
    let gd = this.nom(nom);
    if (this.declaree(nom)) return gd;
    if (this.pris.has(gd)) {
      gd = `${gd}_locale`;
      this.renommes.set(nom, gd);
    }
    this.blocs[this.blocs.length - 1]!.add(gd);
    return `var ${gd}`;
  }

  temporaire(base = 'h'): string {
    const t = `_${base}${++this.compteur.n}`;
    this.blocs[this.blocs.length - 1]!.add(t);
    return t;
  }

  dans<T>(faire: () => T): T {
    this.blocs.push(new Set());
    try {
      return faire();
    } finally {
      this.blocs.pop();
    }
  }

  /** Une portée pour une fonction sans nom : elle lit les noms d'ici (GDScript les emporte). */
  enfant(): Portee {
    const p = new Portee(this.retour, this.fonctions, this.pris);
    p.blocs = [...this.blocs.map((b) => new Set(b)), new Set()];
    for (const [k, t] of this.types) p.types.set(k, t);
    for (const f of this.facultatives) p.facultatives.add(f);
    for (const [k, v] of this.renommes) p.renommes.set(k, v);
    p.compteur = this.compteur;
    return p;
  }
}

/** Les noms lisibles des valeurs et des actions que la cible Godot ne traduit pas encore. */
const NOMS_REFUSES: Partial<Record<string, string>> = {
  gpu: '« sur la carte graphique »', parallele: '« sur la carte graphique »', xml: 'le XML',
  archive: 'les archives ZIP', requete: '« envoyer requete »', reseau: 'le réseau', enMemeTemps: '« en meme temps »',
  demandeIa: '« demander a ia »', parlerAgent: '« parler a agent »', classerIa: '« classer »',
  transcription: '« transcrire »', lectureVoix: '« lire a voix haute »',
};

export class GenerateurGd {
  readonly diagnostics: Diagnostic[] = [];
  protected readonly fonctions = new Map<string, string>();
  private readonly fonctionsRI = new Map<string, FonctionRI>();
  protected ligne = 0;
  /** Les variables du script (voir Portee.pris) : aucune pour un programme. */
  protected nomsPris: ReadonlySet<string> = new Set();
  /** Ce que dit un refus : l'étape de la cible qui traduit (une sous-classe le précise). */
  protected etape = 'la logique, sans le calcul sur la carte graphique';
  /**
   * Les attentes (tâches, canaux, durées, suites) : permises dans un programme, où chaque fonction qui attend est une
   * coroutine. Le script d'un jeu les refuse tant que ses événements ne sont pas des tâches (une sous-classe le dit).
   */
  protected attentesPermises = true;
  /** Une fonction sans nom en cours d'écriture : une coroutine n'y est pas permise (elle rendrait son état). */
  private dansFonctionSansNom = 0;

  constructor(protected readonly application: Application, protected readonly source: string) {
    for (const f of application.fonctions) {
      this.fonctions.set(f.nom, nomGd(f.nom));
      this.fonctionsRI.set(f.nom, f);
    }
  }

  /** Une attente là où elle n'est pas permise : refusée (null) ; sinon le code donné. */
  protected attente(quoi: string, code: string): string {
    if (!this.attentesPermises) return this.refuser(quoi);
    if (this.dansFonctionSansNom > 0) return this.refuser(`${quoi} dans une fonction sans nom`);
    return code;
  }

  /** La fonction du fichier qui attend (un canal, une tâche, une durée) : ses appels sont des « await ». */
  protected attend(nom: string): boolean {
    return Boolean(this.fonctionsRI.get(nom)?.attend);
  }

  protected refuser(quoi: string): string {
    const message = `${quoi} : pas encore dans la cible godot (${this.etape}).`;
    if (!this.diagnostics.some((d) => d.ligne === this.ligne && d.message === message)) this.diagnostics.push({ gravite: 'erreur', ligne: this.ligne, message });
    return 'null';
  }

  // ─── Les valeurs ──────────────────────────────────────────────────────

  /** Une valeur rangée ailleurs : copiée si elle vient d'une variable, d'une liste ou d'une fiche. */
  private stocker(v: Valeur, p: Portee): string {
    const code = this.valeur(v, p);
    return LUES.has(v.type) ? `H.copie(${code})` : code;
  }

  private texteDe(v: Extract<Valeur, { type: 'texte' }>, p: Portee): string {
    if (v.parties.every((q) => 'texte' in q)) return chaineGd(v.parties.map((q) => (q as { texte: string }).texte).join(''));
    const morceaux = v.parties.map((q) => ('texte' in q ? chaineGd(q.texte) : this.partie(q, p))).filter((m) => m !== '""');
    return morceaux.length === 1 ? morceaux[0]! : `(${morceaux.join(' + ')})`;
  }

  /** « {x} » dans un texte : au format français, accordé, ou tel que JavaScript l'écrit. */
  private partie(q: PartieVariable, p: Portee): string {
    const habiller = (code: string): string | undefined => {
      let r: string | undefined;
      if (q.pluriel) r = `H.accorder(${code}, ${chaineGd(q.pluriel)})`;
      else if (q.format === 'date') r = `H.formater_date(${code})`;
      else if (q.format === 'nombre') r = `H.formater_nombre(${code})`;
      else if (q.format === 'Ko' || q.format === 'Mo') r = `H.formater_taille(${code}, ${chaineGd(q.format)})`;
      else if (q.format === 'FC' || q.format === 'EUR' || q.format === 'USD') r = `H.formater_argent(${code}, ${chaineGd(q.format)})`;
      else if (q.format === 'depuis' || q.format === 'dateLongue' || q.format === 'lettres') {
        r = this.refuser({ depuis: '« depuis »', dateLongue: 'la date en toutes lettres', lettres: 'le nombre en lettres' }[q.format]);
      }
      return r && q.majuscule ? `H.avec_majuscule(${r})` : r;
    };
    if (q.expression) {
      const code = this.valeur(q.expression, p);
      return habiller(code) ?? `H.texte_calcul(${code})`;
    }
    const [premier, ...champs] = q.variable.split('.');
    const facultatif = champs.length > 0 && p.facultatives.has(premier!);
    let code = this.variable(premier!, p);
    for (const champ of champs) code = `${facultatif ? 'H.champ_facultatif' : 'H.champ'}(${code}, ${chaineGd(camel(champ))})`;
    const habille = habiller(code);
    if (habille) return habille;
    if (facultatif) return `H.texte_calcul(${code})`;
    const type = champs.length === 0 ? p.types.get(premier!) : undefined;
    if (q.booleen || type?.genre === 'booleen') return `H.texte_booleen(${code})`;
    if (type?.genre === 'liste') return `H.texte_liste(${code})`;
    return `H.en_texte(${code})`;
  }

  private variable(nom: string, p: Portee): string {
    if (!p.declaree(nom) && this.fonctions.has(nom)) return `Callable(self, ${chaineGd(this.fonctions.get(nom)!)})`;
    return p.nom(nom);
  }

  valeur(v: Valeur, p: Portee): string {
    const x = (w: Valeur) => this.valeur(w, p);
    switch (v.type) {
      case 'texte': return this.texteDe(v, p);
      case 'nombre': return nombreGd(v.valeur);
      case 'booleen': return v.valeur ? 'true' : 'false';
      case 'rien': return 'null';
      case 'liste': return `[${v.elements.map((e) => this.stocker(e, p)).join(', ')}]`;
      case 'variable': return this.variable(v.nom, p);
      case 'calcul': {
        const f = { '+': 'plus', '-': 'moins', '*': 'fois', '/': 'divise' }[v.operateur];
        return `H.${f}(${x(v.gauche)}, ${x(v.droite)})`;
      }
      case 'compte': return `H.nombre_de(${x(v.liste)})`;
      case 'fiche': return `{${v.champs.map((c) => `${chaineGd(camel(c.nom))}: ${this.stocker(c.valeur, p)}`).join(', ')}}`;
      case 'appel': {
        const args = v.arguments.map(x);
        if (v.valeur) return `H.appeler(${chaineGd(v.nom)}, ${this.variable(v.nom, p)}, [${args.join(', ')}])`;
        const gd = this.fonctions.get(v.nom);
        if (gd === undefined) return this.refuser(`la fonction « ${v.nom} » (qui n'est pas dans ce fichier)`);
        if (this.fonctionsRI.get(v.nom)?.externe) return this.refuser(`la fonction « ${v.nom} » d'une bibliothèque`);
        if (this.attend(v.nom)) return this.attente(`la fonction « ${v.nom} » qui attend`, `(await ${gd}(${args.join(', ')}))`);
        return `${gd}(${args.join(', ')})`;
      }
      case 'fonctionNommee': {
        const gd = this.fonctions.get(v.nom);
        return gd === undefined ? this.refuser(`la fonction « ${v.nom} » (qui n'est pas dans ce fichier)`) : `Callable(self, ${chaineGd(gd)})`;
      }
      case 'fonctionAnonyme': {
        const q = p.enfant();
        const noms = v.parametres.map((par) => {
          const gd = `${nomGd(par.nom)}_${++q.compteur.n}`;
          q.renommes.set(par.nom, gd);
          q.types.set(par.nom, par.type);
          q.facultatives.delete(par.nom);
          q.blocs[q.blocs.length - 1]!.add(gd);
          return gd;
        });
        this.dansFonctionSansNom++;
        try {
          return `(func(${noms.join(', ')}): return ${this.valeur(v.corps, q)})`;
        } finally {
          this.dansFonctionSansNom--;
        }
      }
      case 'systeme': {
        const f = { fichiers: 'fichiers_du_dossier', existe: 'fichier_existe', environnement: 'environnement', lignes: 'lignes_du_fichier' }[v.operation];
        return `H.${f}(${x(v.argument)})`;
      }
      case 'listeAvecFonction': {
        if (v.parallele) return this.refuser('« … en parallele »');
        const l = x(v.liste);
        const f = x(v.fonction);
        if (v.operation === 'transformer') return `H.transformer(${l}, ${f})`;
        if (v.operation === 'filtrer') return `H.filtrer(${l}, ${f})`;
        if (v.operation === 'trier') return `H.trier_avec(${l}, ${f}, ${Boolean(v.decroissant)})`;
        return `H.cumuler(${l}, ${f}, ${v.depart ? x(v.depart) : 'null'})`;
      }
      case 'agregat': return `H.${v.operation}(${x(v.liste)})`;
      case 'arrondi': return `H.arrondi(${x(v.valeur)}, ${v.chiffres ?? 0})`;
      case 'hasard': return `H.hasard(${x(v.minimum)}, ${x(v.maximum)})`;
      case 'intervalle': return `H.intervalle(${x(v.debut)}, ${x(v.fin)})`;
      case 'dateDuJour': return v.maintenant ? 'H.maintenant()' : 'H.date_du_jour()';
      case 'dateDecalee': return `H.decaler_date(${x(v.date)}, ${x(v.nombre)}, ${v.signe}, ${chaineGd(v.unite)})`;
      case 'joursEntre': return `H.jours_entre(${x(v.debut)}, ${x(v.fin)})`;
      case 'champs': return `H.champs(${x(v.liste)}, ${chaineGd(camel(v.champ))})`;
      case 'filtre': return `H.filtrer_dont(${x(v.liste)}, ${this.dont(v.test, v.champs, p)})`;
      case 'premier':
        if (v.liste.type === 'filtre') return `H.premier_dont(${x(v.liste.liste)}, ${this.dont(v.liste.test, v.liste.champs, p)})`;
        return `H.premier(${x(v.liste)})`;
      case 'test': return `(${this.test(v.test, p)})`;
      case 'choix': return `(${x(v.alors)} if ${this.test(v.test, p)} else ${x(v.sinon)})`;
      case 'tri':
        if (v.champ !== undefined) return `H.trier_par(${x(v.liste)}, ${chaineGd(camel(v.champ))}, ${v.genre === 'texte'}, ${v.decroissant})`;
        return v.genre === 'nombre' ? `H.trier_nombres(${x(v.liste)}, ${v.decroissant})` : `H.trier_textes(${x(v.liste)}, ${v.decroissant})`;
      case 'groupement': return `H.grouper(${x(v.liste)}, ${chaineGd(camel(v.champ))})`;
      case 'operationTexte': return `H.${v.operation}(${x(v.valeur)})`;
      case 'remplacement': return `H.remplacer(${x(v.cherche)}, ${x(v.remplace)}, ${x(v.dans)})`;
      case 'premiers': return `H.premiers(${x(v.nombre)}, ${x(v.liste)})`;
      case 'element': return `H.element(${x(v.position)}, ${x(v.liste)})`;
      case 'listeRepetee': return `H.liste_repetee(${x(v.nombre)}, ${x(v.valeur)})`;
      case 'operationNombre':
        if (v.operation === 'racine') return `H.racine(${x(v.valeur)})`;
        return `H.${v.operation}(${x(v.valeur)}, ${x(v.diviseur!)})`;
      case 'generaliste': return this.generaliste(v, p);
      case 'champDonnee': {
        const facultatif = v.objet.type === 'variable' && p.facultatives.has(v.objet.nom);
        return `${facultatif ? 'H.champ_facultatif' : 'H.champ'}(${x(v.objet)}, ${chaineGd(camel(v.champ))})`;
      }
      case 'jeu': return this.valeurJeu(v, p);
      case 'salon': return this.valeurInterface(v, p);
      case 'champ': return this.valeurInterface(v, p);
      case 'canalVide': return this.attente('« canal »', 'H.canal()');
      case 'tacheLancee': return this.lancement(v.fonction, v.arguments, v.relances, v.ligne, p);
      case 'reception': return this.attente('« recevoir … depuis »', `(await H.recevoir(${x(v.canal)}))`);
      default:
        return this.refuser(NOMS_REFUSES[v.type] ?? `« ${v.type} »`);
    }
  }

  /** « lancer tache f(x) » : la tâche, prête (elle part quand la partie en cours attend). */
  private lancement(fonction: string, args: Valeur[], relances: number, ligne: number | undefined, p: Portee): string {
    const f = this.fonctionsRI.get(fonction);
    if (!f || f.externe) return this.refuser(`« lancer tache » lance une fonction écrite dans le fichier ; « ${fonction} »`);
    const valeurs = f.parametres.map((_, i) => (args[i] ? this.valeur(args[i]!, p) : 'null'));
    const code = `H.lancer_tache(${chaineGd(fonction)}, ${ligneLocale(ligne ?? this.ligne)}, ${relances}, Callable(self, ${chaineGd(this.fonctions.get(fonction)!)}), [${valeurs.join(', ')}])`;
    return this.attente('« lancer tache »', code);
  }

  /** Une valeur de l'interface d'un jeu (un champ, le salon) : traduite par la cible des jeux (jeux2d.ts). */
  protected valeurInterface(v: Extract<Valeur, { type: 'salon' | 'champ' }>, _p: Portee): string {
    return this.refuser(v.type === 'salon' ? '« … du salon » (le multijoueur, dans un jeu)' : '« champ … » (un champ de la page, dans un jeu)');
  }

  /** Une action de l'interface d'un jeu (le salon, un champ) : traduite par la cible des jeux (jeux2d.ts). */
  protected actionInterface(a: Extract<Action, { type: 'salon' | 'viderChamp' | 'remplirChamp' }>, _p: Portee, _l: string[], _r: string): void {
    this.refuser(a.type === 'salon' ? 'le salon (le multijoueur, dans un jeu)' : '« vider champ » ou « remplir champ » (dans un jeu)');
  }

  /** Une valeur lue pendant une partie (touches, collisions…) : traduite par la cible des jeux (jeux2d.ts). */
  protected valeurJeu(v: Extract<Valeur, { type: 'jeu' }>, _p: Portee): string {
    return this.refuser(`« ${v.operation} » (une valeur de jeu)`);
  }

  /** Un retour d'une partie (sons, vibration) ou la physique : traduits par la cible des jeux (jeux2d.ts). */
  protected actionJeu(a: Extract<Action, { type: 'son' | 'physique' | 'jouerSequence' }>, _p: Portee, _l: string[], _r: string): void {
    this.refuser(a.type === 'son' ? '« jouer le son »' : 'la physique');
  }

  private generaliste(v: Extract<Valeur, { type: 'generaliste' }>, p: Portee): string {
    const a = v.arguments.map((w) => this.valeur(w, p));
    const math = (mot: string, f: string) => `H.math(${chaineGd(mot)}, ${chaineGd(f)}, ${a[0]})`;
    switch (v.operation) {
      case 'decouper': return `H.decouper(${a[0]}, ${a[1]})`;
      case 'joindre': return `H.joindre(${a[0]}, ${a[1] ?? 'null'})`;
      case 'caracteres': return `H.caracteres(${a[0]}, ${a[1]}, ${a[2] ?? 'null'}, ${a.length < 3})`;
      case 'place': return `H.place(${a[0]}, ${a[1]})`;
      case 'sansEspaces': return `H.sans_espaces(${a[0]})`;
      case 'enNombre': return `H.en_nombre(${a[0]})`;
      case 'lireJson': return `H.lire_json(${a[0]})`;
      case 'enJson': return `H.en_json(${a[0]})`;
      case 'dictionnaireVide': return 'H.dictionnaire_vide()';
      case 'valeurDans': return `H.valeur_dans(${a[0]}, ${a[1]})`;
      case 'cles': return `H.cles(${a[0]})`;
      case 'aLaCle': return `H.a_la_cle(${a[0]}, ${a[1]})`;
      case 'puissance': return `H.puissance(${a[0]}, ${a[1]})`;
      case 'valeurAbsolue': return math('valeur absolue de', 'abs');
      case 'arrondiInferieur': return math('arrondi inferieur de', 'plancher');
      case 'arrondiSuperieur': return math('arrondi superieur de', 'plafond');
      case 'sinus': return math('sinus de', 'sinus');
      case 'cosinus': return math('cosinus de', 'cosinus');
      case 'tangente': return math('tangente de', 'tangente');
      case 'exponentielle': return math('exponentielle de', 'exp');
      case 'logarithme': return `H.logarithme(${a[0]})`;
      case 'pi': return 'PI';
      case 'hasardGraine': return `H.hasard_graine(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'annee': return `H.partie_date(${a[0]}, 0)`;
      case 'mois': return `H.partie_date(${a[0]}, 1)`;
      case 'jourDuMois': return `H.partie_date(${a[0]}, 2)`;
      case 'jourDeLaSemaine': return `H.jour_de_la_semaine(${a[0]})`;
      case 'ensembleVide': return '[]';
      case 'ensembleDe': return `H.ensemble_de(${a[0]}, "ensemble de")`;
      case 'sansDoublons': return `H.ensemble_de(${a[0]}, "sans doublons de")`;
      case 'union': return `H.union(${a[0]}, ${a[1]})`;
      case 'intersection': return `H.intersection(${a[0]}, ${a[1]})`;
      case 'difference': return `H.difference(${a[0]}, ${a[1]})`;
      case 'mediane': return `H.mediane(${a[0]})`;
      case 'ecartType': return `H.ecart_type(${a[0]})`;
      case 'variance': return `H.variance(${a[0]})`;
      case 'ecartTypeEchantillon': return `H.ecart_type_echantillon(${a[0]})`;
      case 'quantile': return `H.quantile(${a[0]}, ${a[1]})`;
      case 'covariance': return `H.covariance(${a[0]}, ${a[1]})`;
      case 'correlation': return `H.correlation(${a[0]}, ${a[1]})`;
      case 'regressionLineaire': return `H.regression_lineaire(${a[0]}, ${a[1]})`;
      case 'testStudent': return `H.test_student(${a[0]}, ${a[1]})`;
      case 'transformeeFourier': return `H.transformee_fourier(${a[0]})`;
      case 'spectre': return `H.spectre(${a[0]})`;
      case 'transformeeInverseFourier': return `H.transformee_inverse_fourier(${a[0]})`;
      case 'resoudreEdo': return `H.resoudre_edo(${a[0]}, ${a[1]}, ${a[2]}, ${a[3]}, ${a[4]}, ${a[5]})`;
      case 'inverse': return `H.inverse(${a[0]})`;
      case 'tranche': return `H.tranche(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'empreinte': return `H.empreinte(${a[0]})`;
      case 'identifiantUnique': return 'H.identifiant_unique()';
      case 'enBase64': return `H.en_base64(${a[0]})`;
      case 'enHexadecimal': return `H.en_hexadecimal(${a[0]})`;
      case 'depuisBase64': return `H.depuis_base64(${a[0]})`;
      case 'matrice': return `H.matrice(${a[0]})`;
      case 'produitMatrices': return `H.produit_matrices(${a[0]}, ${a[1]})`;
      case 'additionMatrices': return `H.addition_matrices(${a[0]}, ${a[1]})`;
      case 'soustractionMatrices': return `H.soustraction_matrices(${a[0]}, ${a[1]})`;
      case 'echelleMatrice': return `H.echelle_matrice(${a[0]}, ${a[1]})`;
      case 'transposee': return `H.transposee(${a[0]})`;
      case 'determinant': return `H.determinant(${a[0]})`;
      case 'inverseMatrice': return `H.inverse_matrice(${a[0]})`;
      case 'identite': return `H.identite(${a[0]})`;
      case 'produitScalaire': return `H.produit_scalaire(${a[0]}, ${a[1]})`;
      case 'elementMatrice': return `H.element_matrice(${a[0]}, ${a[1]}, ${a[2]})`;
      case 'resoudreSysteme': return `H.resoudre_systeme(${a[0]}, ${a[1]})`;
      case 'valeursPropres': return `H.valeurs_propres(${a[0]})`;
      case 'vecteursPropres': return `H.vecteurs_propres(${a[0]})`;
      case 'decompositionLu': return `H.decomposition_lu(${a[0]})`;
      case 'decompositionQr': return `H.decomposition_qr(${a[0]})`;
      case 'decompositionCholesky': return `H.decomposition_cholesky(${a[0]})`;
      case 'decompositionSvd': return `H.decomposition_svd(${a[0]})`;
      // Les parties et les succès : dans user://sauvegardes pour un jeu, à côté du projet pour un programme.
      case 'enregistrerPartie': return `H.enregistrer_partie(${a[0]}, ${a[1]}, ${a[2] ?? '1.0'})`;
      case 'lirePartie': return `H.lire_partie(${a[0]})`;
      case 'supprimerPartie': return `H.supprimer_partie(${a[0]})`;
      case 'versionPartie': return `H.version_partie(${a[0]})`;
      case 'partieExiste': return `H.partie_existe(${a[0]})`;
      case 'partiesSauvegardees': return 'H.parties_sauvegardees()';
      case 'declarerSucces': return `H.declarer_succes(${a[0]}, ${a[1]}, ${a[2] ?? '""'})`;
      case 'debloquerSucces': return `H.debloquer_succes(${a[0]})`;
      case 'succesEstDebloque': return `H.succes_est_debloque(${a[0]})`;
      case 'succesDebloques': return 'H.succes_debloques()';
      default:
        return this.refuser(`« ${v.operation} »`);
    }
  }

  /** « produits dont prix est inferieur a 10 » : une fonction sans nom, lue sur chaque élément. */
  private dont(test: Test, champs: string[], p: Portee): string {
    const q = p.enfant();
    const element = q.temporaire('element');
    // Un champ qui porte le nom d'une variable : à droite d'une comparaison, c'est la variable (comme en JavaScript).
    const ambigus = new Set(champs.filter((c) => p.declaree(c)));
    const tous = new Map(champs.map((c): [string, string] => [c, `H.champ(${element}, ${chaineGd(camel(c))})`]));
    this.dansFonctionSansNom++;
    try {
      return `(func(${element}): return ${this.test(test, q, tous, ambigus)})`;
    } finally {
      this.dansFonctionSansNom--;
    }
  }

  /** Une condition GDScript (un bool). Dans un « dont », `champs` lit les champs de l'élément. */
  test(t: Test, p: Portee, champs?: Map<string, string>, ambigus?: Set<string>): string {
    if (estCombine(t)) return `(${this.test(t.gauche, p, champs, ambigus)} ${t.operateur === 'et' ? 'and' : 'or'} ${this.test(t.droite, p, champs, ambigus)})`;
    if (t.negation) return `not ${this.test({ ...t, negation: false }, p, champs, ambigus)}`;
    const lire = (v: Valeur, avec?: Map<string, string>) => {
      if (avec && v.type === 'variable' && avec.has(v.nom)) return avec.get(v.nom)!;
      if (!avec) return this.valeur(v, p);
      // Les champs lus plus profond (« prix * 2 ») : chaque variable qui est un champ devient la lecture du champ.
      const q = p.enfant();
      for (const [nom, code] of avec) q.renommes.set(nom, code);
      return this.valeur(v, q);
    };
    const droiteChamps = champs && ambigus?.size ? new Map([...champs].filter(([nom]) => !ambigus.has(nom))) : champs;
    const gauche = lire(t.gauche, champs);
    const droite = () => lire(t.droite!, droiteChamps);
    const booleen = t.gauche.type === 'variable' && p.types.get(t.gauche.nom)?.genre === 'booleen';
    switch (t.operateur) {
      case 'dans': return `H.dans(${gauche}, ${droite()})`;
      case 'vide': return `H.est_vide(${gauche})`;
      case 'vrai': return booleen ? `H.verite(${gauche})` : `H.est_vrai(${gauche})`;
      case 'faux': return booleen ? `not H.verite(${gauche})` : `H.est_faux(${gauche})`;
      case 'rien': return `H.est_rien(${gauche})`;
      case 'contient': return `H.contient(${gauche}, ${droite()})`;
      case 'commencePar': return `H.commence_par(${gauche}, ${droite()})`;
      case 'finitPar': return `H.finit_par(${gauche}, ${droite()})`;
      case 'egal': return `H.egal(${gauche}, ${droite()})`;
      case 'different': return `not H.egal(${gauche}, ${droite()})`;
      case 'inferieur': return `H.inferieur(${gauche}, ${droite()})`;
      case 'superieur': return `H.superieur(${gauche}, ${droite()})`;
      case 'inferieurOuEgal': return `H.inferieur_ou_egal(${gauche}, ${droite()})`;
      case 'superieurOuEgal': return `H.superieur_ou_egal(${gauche}, ${droite()})`;
    }
    return 'false';
  }

  // ─── Les actions ──────────────────────────────────────────────────────

  /** Vrai si l'action peut lever une erreur (le code produit vérifie alors H.e après elle). */
  protected peutEchouer(a: Action): boolean {
    const sure = (v: Valeur): boolean => ['nombre', 'booleen', 'rien', 'variable', 'fonctionAnonyme', 'fonctionNommee'].includes(v.type)
      || (v.type === 'texte' && v.parties.every((q) => 'texte' in q))
      || (v.type === 'liste' && v.elements.every(sure))
      || (v.type === 'fiche' && v.champs.every((c) => sure(c.valeur)))
      || (v.type === 'generaliste' && (v.operation === 'dictionnaireVide' || v.operation === 'ensembleVide'));
    if (a.type === 'locale') return !sure(a.valeur);
    if (a.type === 'affectation') return Boolean(a.position || a.cle || a.champs?.length) || !sure(a.valeur);
    if (a.type === 'rendre') return this.essais > 0;
    return !['arreter', 'passer'].includes(a.type);
  }

  /** La ligne Humalis, posée devant une instruction qui peut lever une erreur. */
  protected poserLigne(_a: Action): string {
    return `H.ligne = ${ligneLocale(this.ligne)}`;
  }

  /** Une suite d'actions, avec la remontée des erreurs selon `sortie`. `fin` : le bloc finit la fonction. */
  actions(actions: Action[], p: Portee, l: string[], r: string, sortie: Sortie, fin = false): void {
    if (actions.length === 0) {
      l.push(`${r}pass`);
      return;
    }
    for (let i = 0; i < actions.length; i++) {
      const a = actions[i]!;
      this.action(a, p, l, r, sortie);
      const derniere = i === actions.length - 1;
      if (!this.peutEchouer(a) || (derniere && (sortie === 'imbriquer' || fin))) continue;
      if (sortie === 'retour') l.push(`${r}if H.e: return${p.retour}`);
      else if (sortie === 'casser') l.push(`${r}if H.e: break`);
      else if (!derniere) {
        l.push(`${r}if not H.e:`);
        r += '\t';
      }
    }
  }

  /** Un bloc ; `fin` : l'instruction qui le contient vérifie déjà l'erreur après lui (les branches d'un « si »). */
  private bloc(actions: Action[], p: Portee, l: string[], r: string, sortie: Sortie, fin = false): void {
    p.dans(() => this.actions(actions, p, l, r, sortie, fin));
  }

  /** Dans une boucle, une erreur sort de la boucle si l'on est dans un « essayer » ; sinon, de la fonction. */
  private sortieBoucle(sortie: Sortie): Sortie {
    return sortie === 'retour' ? 'retour' : 'casser';
  }

  protected action(a: Action, p: Portee, l: string[], r: string, sortie: Sortie): void {
    if (a.ligne !== undefined) this.ligne = a.ligne;
    const x = (v: Valeur) => this.valeur(v, p);
    const instruction = (code: string) => l.push(this.peutEchouer(a) ? `${r}${this.poserLigne(a)}; ${code}` : `${r}${code}`);
    const enTete = () => l.push(`${r}${this.poserLigne(a)}`);
    switch (a.type) {
      case 'locale': {
        const valeur = this.stocker(a.valeur, p);
        const declaration = p.declarer(a.nom);
        p.types.set(a.nom, a.typeValeur);
        if (a.valeur.type === 'rien') p.facultatives.add(a.nom);
        else p.facultatives.delete(a.nom);
        instruction(`${declaration} = ${valeur}`);
        return;
      }
      case 'affectation': {
        if (!p.declaree(a.nom)) {
          this.refuser(`« ${a.nom} » (une variable qui n'est pas dans cette fonction)`);
          return;
        }
        const c = p.nom(a.nom);
        const estLirePartie = a.valeur.type === 'generaliste' && a.valeur.operation === 'lirePartie';
        if (a.position) instruction(`H.changer_element(${c}, ${x(a.position)}, ${x(a.valeur)})`);
        else if (a.cle && a.retraitCle) instruction(`H.retirer_cle(${c}, ${x(a.cle)})`);
        else if (a.cle) instruction(`H.changer_cle(${c}, ${x(a.cle)}, ${x(a.valeur)})`);
        else if (a.champs?.length) instruction(`H.changer_champ(${c}, [${a.champs.map((ch) => chaineGd(camel(ch))).join(', ')}], ${x(a.valeur)})`);
        else if (estLirePartie || (this.essais > 0 && this.peutEchouer(a))) {
          // Une erreur en calculant ou en vérifiant la valeur laisse la variable intacte (« charger la partie »).
          p.facultatives.delete(a.nom);
          const t = p.temporaire('valeur');
          instruction(`var ${t} = ${this.stocker(a.valeur, p)}`);
          const schema = estLirePartie ? schemaTypePartie(p.types.get(a.nom)) : undefined;
          l.push(`${r}if not H.e${schema ? ` and H.valider_partie_chargee(${t}, ${schema})` : ''}: ${c} = ${t}`);
        } else {
          p.facultatives.delete(a.nom);
          instruction(`${c} = ${this.stocker(a.valeur, p)}`);
        }
        return;
      }
      case 'ajout':
        if (!p.declaree(a.liste)) return void this.refuser(`« ${a.liste} » (une variable qui n'est pas dans cette fonction)`);
        instruction(`H.${a.unique ? 'ajouter_unique' : 'ajouter'}(${p.nom(a.liste)}, ${x(a.valeur)})`);
        return;
      case 'retrait':
        if (!p.declaree(a.liste)) return void this.refuser(`« ${a.liste} » (une variable qui n'est pas dans cette fonction)`);
        instruction(`H.retirer(${p.nom(a.liste)}, ${x(a.valeur)})`);
        return;
      case 'message':
        if (a.action || a.duree) this.refuser('un message avec un bouton ou une durée');
        instruction(`H.afficher(${x(a.texte)}${a.genre === 'erreur' ? ', true' : ''})`);
        return;
      case 'note': {
        if (a.niveau) return void this.refuser('« journal »');
        const libelles = a.valeurs.map((v) => chaineGd(v.libelle)).join(', ');
        const valeurs = a.valeurs.map((v) => x(v.valeur)).join(', ');
        const titres = a.valeurs.map((v) => String(Boolean(v.titre))).join(', ');
        instruction(`H.noter(${chaineGd(lieuNote(this.ligne))}, [${libelles}], [${valeurs}], [${titres}])`);
        return;
      }
      case 'fichier':
        if (a.operation === 'lireOctets') return void this.refuser('« lire les octets du fichier »');
        if (a.operation === 'lire') {
          const lu = `H.lire_fichier(${x(a.chemin)})`;
          const declaration = p.declarer(a.variable!);
          p.types.set(a.variable!, { genre: 'texte' });
          instruction(`${declaration} = ${lu}`);
        } else instruction(`H.ecrire_fichier(${x(a.chemin)}, ${x(a.valeur!)}, ${a.operation === 'ajouter'})`);
        return;
      case 'systeme':
        if (a.operation === 'creerDossier') instruction(`H.creer_dossier(${x(a.chemin)})`);
        else if (a.operation === 'supprimerFichier') instruction(`H.supprimer_fichier(${x(a.chemin)})`);
        else this.refuser('« lancer la commande »');
        return;
      case 'quitter':
        instruction(`H.quitter(${x(a.code)})`);
        return;
      case 'refus':
        instruction(`H.refuser(${x(a.message)})`);
        return;
      case 'attente': {
        const duree = a.millisecondes === 1 ? x(a.duree) : `H.fois(${x(a.duree)}, ${nombreGd(a.millisecondes)})`;
        const code = this.attente('« attendre »', `await H.attendre(${duree})`);
        if (code !== 'null') instruction(code);
        return;
      }
      case 'lancementTache': {
        const code = this.lancement(a.fonction, a.arguments, a.relances, a.ligne, p);
        if (code !== 'null') instruction(code);
        return;
      }
      case 'finDeTache': {
        const code = a.operation === 'attendre'
          ? this.attente('« attendre » une tâche', `await H.attendre_tache(${x(a.tache)})`)
          : this.attente('« arreter » une tâche', `H.arreter_tache(${x(a.tache)})`);
        if (code !== 'null') instruction(code);
        return;
      }
      case 'canal': {
        const code = a.operation === 'envoyer'
          ? this.attente('« envoyer … dans » un canal', `H.envoyer(${x(a.canal)}, ${x(a.valeur!)})`)
          : this.attente('« fermer » un canal', `H.fermer_canal(${x(a.canal)})`);
        if (code !== 'null') instruction(code);
        return;
      }
      case 'produire': {
        const code = this.attente('« produire » (une suite)', `await H.produire(${x(a.valeur)})`);
        if (code !== 'null') instruction(code);
        return;
      }
      case 'rendre': {
        let valeur = x(a.valeur);
        const f = this.fonctionEnCours;
        if (f && f.retour.genre === 'nombre' && f.retour.entier) valeur = `H.verifier_entier(${valeur}, ${chaineGd(`la fonction « ${f.nom} » (rend nombre entier)`)})`;
        if (f && f.retour.genre === 'nombre' && f.retour.bornes) valeur = this.bornes(valeur, f.retour.bornes, `la fonction « ${f.nom} » rend`);
        // Les suites parcourues autour : fermées avant de rendre (leur coroutine remonte sans rien faire de plus).
        const fermer = [...p.suites].reverse().map((s) => `H.suite_fermer(${s})`);
        if (p.retour === '') l.push(...fermer.map((f) => `${r}${f}`), `${r}return`);
        else if (this.essais > 0) {
          // Dans un « essayer » : la valeur d'abord ; une erreur en la calculant va au « si erreur », sans rendre.
          const t = p.temporaire('rendue');
          l.push(`${r}${this.poserLigne(a)}; var ${t} = ${valeur}`);
          if (fermer.length) l.push(`${r}if not H.e:`, ...fermer.map((f) => `${r}\t${f}`), `${r}\treturn ${t}`);
          else l.push(`${r}if not H.e: return ${t}`);
        } else if (fermer.length) {
          const t = p.temporaire('rendue');
          l.push(`${r}${this.poserLigne(a)}; var ${t} = ${valeur}`, ...fermer.map((f) => `${r}${f}`), `${r}return ${t}`);
        } else l.push(`${r}${this.poserLigne(a)}; return ${valeur}`);
        return;
      }
      case 'si':
        enTete();
        l.push(`${r}if ${this.test(a.test, p)}:`);
        this.bloc(a.alors, p, l, `${r}\t`, sortie, true);
        if (a.sinon.length) {
          l.push(`${r}else:`);
          this.bloc(a.sinon, p, l, `${r}\t`, sortie, true);
        }
        return;
      case 'selon': {
        enTete();
        const t = p.temporaire('selon');
        l.push(`${r}var ${t} = ${x(a.valeur)}`);
        a.cas.forEach((c, i) => {
          l.push(`${r}${i ? 'elif' : 'if'} ${c.valeurs.map((v) => `H.egal(${t}, ${x(v)})`).join(' or ')}:`);
          this.bloc(c.corps, p, l, `${r}\t`, sortie, true);
        });
        if (a.sinon.length) {
          if (a.cas.length) {
            l.push(`${r}else:`);
            this.bloc(a.sinon, p, l, `${r}\t`, sortie, true);
          } else this.bloc(a.sinon, p, l, r, sortie, true);
        }
        return;
      }
      case 'repetition': {
        enTete();
        const dedans = this.sortieBoucle(sortie);
        // Une suite : la boucle la parcourt à la demande. L'analyse ne le sait pas toujours d'une fonction écrite plus
        // bas dans le fichier ; la fonction appelée le dit.
        const suite = a.suite || (a.liste.type === 'appel' && !a.liste.valeur && Boolean(this.fonctionsRI.get(a.liste.nom)?.suite));
        if (a.canal || suite) {
          const source = p.temporaire(a.canal ? 'canal' : 'suite');
          const position = a.canal ? p.temporaire('position') : '';
          const condition = a.canal
            ? this.attente('« pour chaque » sur un canal', `await H.canal_suivant(${source}, ${position})`)
            : this.attente('« pour chaque » sur une suite', `H.suite_suivant(${source})`);
          if (condition === 'null') return;
          l.push(`${r}var ${source} = ${a.canal ? x(a.liste) : `H.suite_de(${x(a.liste)})`}`);
          if (a.canal) l.push(`${r}var ${position} = [0]`);
          l.push(`${r}while ${condition}:`);
          p.dans(() => {
            l.push(`${r}\t${p.declarer(a.variable)} = H.recu`);
            p.types.set(a.variable, a.typeVariable);
            p.facultatives.delete(a.variable);
            if (!a.canal) p.suites.push(source);
            try {
              this.actions(a.corps, p, l, `${r}\t`, dedans);
            } finally {
              if (!a.canal) p.suites.pop();
            }
          });
          // La boucle a fini, s'est arrêtée ou a remonté une erreur : la coroutine de la suite est fermée.
          if (!a.canal) l.push(`${r}H.suite_fermer(${source})`);
          return;
        }
        if (a.liste.type === 'intervalle') {
          // « pour chaque i de 1 a n » : i est compté par la boucle, et le corps peut le changer (comme le « let » de JavaScript).
          const borne = (v: Valeur) => (v.type === 'nombre' && Number.isInteger(v.valeur) ? nombreGd(v.valeur) : `floorf(H.en_double(${x(v)}))`);
          const debut = borne(a.liste.debut);
          const finB = borne(a.liste.fin);
          const fin = p.temporaire('fin');
          const declaration = p.declarer(a.variable);
          const i = p.nom(a.variable);
          p.types.set(a.variable, a.typeVariable);
          p.facultatives.delete(a.variable);
          const avant = a.liste.debut.type === 'nombre' && Number.isInteger(a.liste.debut.valeur) ? nombreGd(a.liste.debut.valeur - 1) : `${debut} - 1.0`;
          l.push(`${r}${declaration} = ${avant}`);
          l.push(`${r}var ${fin} = ${finB}`);
          l.push(`${r}while not H.e:`);
          l.push(`${r}\t${i} += 1.0`);
          l.push(`${r}\tif ${i} > ${fin}: break`);
          this.bloc(a.corps, p, l, `${r}\t`, dedans);
          return;
        }
        const liste = `H.parcourir(${x(a.liste)})`;
        p.dans(() => {
          if (p.declaree(a.variable)) {
            const t = p.temporaire(nomGd(a.variable));
            l.push(`${r}for ${t} in ${liste}:`);
            l.push(`${r}\t${p.nom(a.variable)} = ${t}`);
          } else {
            const declaration = p.declarer(a.variable).replace(/^var /, '');
            l.push(`${r}for ${declaration} in ${liste}:`);
          }
          p.types.set(a.variable, a.typeVariable);
          p.facultatives.delete(a.variable);
          this.actions(a.corps, p, l, `${r}\t`, dedans);
        });
        return;
      }
      case 'tantQue':
        enTete();
        l.push(`${r}while ${this.test(a.test, p)}:`);
        this.bloc(a.corps, p, l, `${r}\t`, this.sortieBoucle(sortie));
        return;
      case 'repeter': {
        enTete();
        const fois = p.temporaire('fois');
        l.push(`${r}var ${fois} = 0.0`);
        l.push(`${r}while not H.e and ${fois} < H.en_double(${x(a.fois)}):`);
        l.push(`${r}\t${fois} += 1.0`);
        this.bloc(a.corps, p, l, `${r}\t`, this.sortieBoucle(sortie));
        return;
      }
      case 'arreter':
        l.push(`${r}break`);
        return;
      case 'passer':
        l.push(`${r}continue`);
        return;
      case 'essayer': {
        l.push(`${r}# essayer (ligne ${ligneLocale(this.ligne)})`);
        this.essais++;
        try {
          this.bloc(a.corps, p, l, r, 'imbriquer');
        } finally {
          this.essais--;
        }
        l.push(`${r}if H.rattrapable():`);
        p.dans(() => {
          const declaration = p.declarer('raison');
          p.types.set('raison', { genre: 'texte' });
          p.facultatives.delete('raison');
          l.push(`${r}\t${declaration} = H.rattraper()`);
          this.actions(a.siErreur, p, l, `${r}\t`, sortie, true);
        });
        return;
      }
      case 'son':
      case 'physique':
      case 'jouerSequence':
        this.actionJeu(a, p, l, r);
        return;
      case 'persistance':
        instruction(x(a.valeur));
        return;
      case 'salon':
      case 'viderChamp':
      case 'remplirChamp':
        this.actionInterface(a, p, l, r);
        return;
      default:
        this.refuser(NOMS_REFUSES[a.type] ?? `l'action « ${a.type} »`);
    }
  }

  private bornes(valeur: string, bornes: { min: number; max: number }, ou: string): string {
    const ecrite = (n: number) => String(n).replace('.', ',');
    return `H.verifier_bornes(${valeur}, ${nombreGd(bornes.min)}, ${nombreGd(bornes.max)}, ${chaineGd(ou)}, ${chaineGd(`${ecrite(bornes.min)} et ${ecrite(bornes.max)}`)})`;
  }

  private fonctionEnCours: FonctionRI | undefined;
  /** Le nombre d'« essayer » ouverts autour de l'action en cours. */
  private essais = 0;

  /** Une fonction Humalis : une méthode GDScript ; ses contrats vérifiés à l'entrée, ses listes changées copiées. */
  fonction(f: FonctionRI): string {
    this.ligne = f.ligne;
    if (f.suite && f.attend) this.refuser(`la suite « ${f.nom} » qui attend (un canal, une tâche, une durée)`);
    else if (f.suite) this.attente(`la suite « ${f.nom} »`, '');
    else if (f.attend) this.attente(`la fonction « ${f.nom} » qui attend`, '');
    if (f.externe) this.refuser(`la fonction « ${f.nom} » d'une bibliothèque`);
    const p = new Portee(' null', this.fonctions, this.nomsPris);
    const params = f.parametres.map((q) => {
      let gd = nomGd(q.nom);
      if (this.nomsPris.has(gd)) {
        gd = `${gd}_locale`;
        p.renommes.set(q.nom, gd);
      }
      p.blocs[0]!.add(gd);
      p.types.set(q.nom, q.type);
      if (q.ouRien) p.facultatives.add(q.nom);
      return gd;
    });
    const l: string[] = [];
    const signature = commentaireGd(`fonction ${f.nom}${f.parametres.length ? ` avec ${f.parametres.map((q) => q.nom).join(' et ')}` : ''}`);
    const sourcePropre = commentaireGd(this.source);
    const nomPropre = commentaireGd(f.nom);
    const gd = this.fonctions.get(f.nom)!;
    if (f.suite) {
      // La méthode rend la suite ; sa coroutine (qui produit les valeurs) ne part qu'à la première demande.
      l.push(`## ${signature} (${sourcePropre}, ligne ${ligneLocale(f.ligne)}) : rend une suite, produite par _suite_${gd}`);
      l.push(`func ${gd}(${params.join(', ')}):`, '\tif H.e: return null', `\treturn H.suite_creer(Callable(self, ${chaineGd(`_suite_${gd}`)}), [${params.join(', ')}])`, '', '');
      l.push(`## la suite « ${nomPropre} » : chaque « produire » donne une valeur à la boucle qui la parcourt`);
      l.push(`func _suite_${gd}(${params.join(', ')}):`);
    } else {
      l.push(`## ${signature} (${sourcePropre}, ligne ${ligneLocale(f.ligne)})`);
      l.push(`func ${gd}(${params.join(', ')}):`);
    }
    l.push('\tif H.e: return null');
    const entree: string[] = [];
    f.parametres.forEach((q, i) => {
      if (q.type.genre === 'nombre' && q.type.entier) entree.push(`\t${params[i]} = H.verifier_entier(${params[i]}, ${chaineGd(`la fonction « ${f.nom} » (${q.nom})`)})`);
      if (q.type.genre === 'nombre' && q.type.bornes) entree.push(`\t${params[i]} = ${this.bornes(params[i]!, q.type.bornes, `la fonction « ${f.nom} » attend pour « ${q.nom} »`)}`);
    });
    if (entree.length) l.push(`\tH.ligne = ${ligneLocale(f.ligne)}`, ...entree, '\tif H.e: return null');
    for (const nom of listesChangeesSurPlace(f.parametres.map((q) => q.nom), f.corps)) {
      if (f.parametres.some((q) => q.nom === nom)) l.push(`\t${p.nom(nom)} = H.copie(${p.nom(nom)})`);
    }
    this.fonctionEnCours = f;
    try {
      this.actions(f.corps, p, l, '\t', 'retour', true);
    } finally {
      this.fonctionEnCours = undefined;
    }
    return l.join('\n');
  }

  /** « programme : » : la méthode programme_humalis, qui reçoit les arguments de la ligne de commande. */
  programme(): string {
    const prog = this.application.programme!;
    this.ligne = prog.ligne;
    const p = new Portee('', this.fonctions);
    p.blocs[0]!.add('arguments');
    p.types.set('arguments', { genre: 'liste', de: { genre: 'texte' } });
    const l = [`## programme : (${commentaireGd(this.source)}, ligne ${ligneLocale(prog.ligne)})`, 'func programme_humalis(arguments):'];
    this.actions(prog.corps, p, l, '\t', 'retour', true);
    return l.join('\n');
  }

  /** programme.gd : les fonctions du fichier, puis « programme : ». */
  generer(): string {
    const morceaux = [
      'extends RefCounted',
      `## Produit par Humalis depuis « ${commentaireGd(this.source)} » : la logique du programme, en GDScript.`,
      '',
      'const H = preload("res://humalis.gd")',
      '',
    ];
    for (const f of this.application.fonctions) morceaux.push('', this.fonction(f), '');
    if (this.application.programme) morceaux.push('', this.programme(), '');
    return morceaux.join('\n').replace(/\n{4,}/g, '\n\n\n') + '\n';
  }
}

/** Ce que la cible Godot ne sait pas encore faire de la logique : une erreur par ligne. */
export function verifierLogiqueGodot(application: Application, source = 'programme.humalis'): Diagnostic[] {
  const g = new GenerateurGd(application, source);
  g.generer();
  return g.diagnostics;
}

/**
 * Le projet Godot d'un programme (« programme : » et les fonctions du fichier) : la logique en GDScript, lancée sans
 * fenêtre par `godot --headless --path dossier -- arguments…`. Il sert à vérifier la logique produite pour Godot
 * contre la cible « programme » ; les jeux, eux, passent par genererProjetGodot.
 */
export function genererProgrammeGodot(application: Application, options: { nom: string; source: string }): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  const g = new GenerateurGd(application, options.source);
  const programme = g.generer();
  const fichiers = new Map<string, string>([
    ['project.godot', [
      `; Produit par Humalis depuis « ${commentaireGd(options.source)} » : un programme lancé par Godot ${VERSION_GODOT}, sans fenêtre.`,
      '',
      'config_version=5',
      '',
      '[application]',
      '',
      `config/name=${chaineGd(options.nom)}`,
      'run/main_scene="res://principale.tscn"',
      `config/features=PackedStringArray("${VERSION_GODOT}")`,
      'run/flush_stdout_on_print=true',
      '',
    ].join('\n')],
    ['principale.tscn', ['[gd_scene load_steps=2 format=3]', '', '[ext_resource type="Script" path="res://lanceur.gd" id="1_lanceur"]', '', '[node name="Programme" type="Node"]', 'script = ExtResource("1_lanceur")', ''].join('\n')],
    ['lanceur.gd', [
      'extends Node',
      '## Produit par Humalis : lance « programme : » (programme.gd), puis quitte avec son code de sortie.',
      '',
      'const H = preload("res://humalis.gd")',
      'const Programme = preload("res://programme.gd")',
      '',
      '',
      'func _ready() -> void:',
      '\t# Si le programme s\'arrête sur une erreur de Godot lui-même, la fenêtre se ferme quand même, avec le code 1.',
      '\tget_tree().quit(1)',
      '\tget_tree().quit(H.lancer(Programme.new()))',
      '',
    ].join('\n')],
    ['programme.gd', programme],
    ['humalis.gd', EXECUTION_GD],
  ]);
  return { fichiers, diagnostics: g.diagnostics };
}
