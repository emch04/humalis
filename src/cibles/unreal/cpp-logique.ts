/**
 * Le générateur C++ de la logique Humalis (cible Unreal) : valeurs, calculs, conditions, boucles,
 * fonctions, fiches, listes, dictionnaires, textes, JSON, fichiers, parties et succès, erreurs avec leur ligne, depuis
 * la représentation intermédiaire, comme les générateurs JavaScript, GDScript (src/cibles/godot/gdscript.ts) et C.
 *
 * Le code produit est du C++20 standard qui appelle le moteur d'exécution `HumalisValeur.h` (cpp-execution.ts), sous le
 * nom `hm`. Les variables Humalis sont des `hm::Valeur` (`v_<nom>`), les fonctions du fichier des méthodes (`f_<nom>`),
 * si bien qu'aucun nom Humalis ne heurte un mot du C++ ni un nom d'Unreal Engine. Une erreur est une exception
 * (`hm::Erreur`) : « essayer » devient `try` / `catch`, et la ligne Humalis est posée devant chaque instruction.
 *
 * Ce qui n'est pas encore traduit est refusé avant d'écrire quoi que ce soit, avec sa ligne (`diagnostics`) : les
 * tâches, les canaux et les suites (les jeux n'attendent jamais), les dates, le calcul sur la carte graphique, le
 * réseau, l'IA. Le jeu (cpp-jeu.ts) prolonge ce générateur pour les valeurs et les actions d'une partie.
 */
import type { Diagnostic } from '../../analyse/erreurs.js';
import type { Action, Application, FonctionRI, PartieVariable, Test, TypeValeur, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import { ligneLocale } from '../../fichiers.js';
import { simplifier } from '../../analyse/elements.js';
import { camel } from '../web/noms.js';
import { lieuNote } from '../commun/noter.js';
import { FICHIERS_MATHS_C } from '../c/maths-core-math.js';
import { EXECUTION_CPP, VALEUR_H } from './cpp-execution.js';

/** Le nom C++ d'une variable Humalis (préfixé : aucun mot du C++ ni d'Unreal ne le prend). */
export function nomVariableCpp(nom: string): string {
  return `v_${simplifier(nom) || 'valeur'}`;
}

/** Le nom C++ d'une fonction Humalis. */
export function nomFonctionCpp(nom: string): string {
  return `f_${simplifier(nom) || 'fonction'}`;
}

/** Une chaîne C++ entre guillemets (UTF-8 tel quel ; les caractères de contrôle en octal, sans suite possible). */
export function chaineCpp(texte: string): string {
  let r = '"';
  for (const c of texte) {
    const code = c.codePointAt(0)!;
    if (c === '\\') r += '\\\\';
    else if (c === '"') r += '\\"';
    else if (c === '\n') r += '\\n';
    else if (c === '\t') r += '\\t';
    else if (c === '\r') r += '\\r';
    else if (c === '?') r += '\\?';
    else if (code < 0x20 || code === 0x7f) r += `\\${code.toString(8).padStart(3, '0')}`;
    else r += c;
  }
  return `${r}"`;
}

/**
 * Le texte d'un commentaire `//` : un nom écrit par l'auteur (une page, une scène, un fichier) ne doit jamais en sortir.
 * Un retour à la ligne y commencerait du code ; un antislash en fin de ligne y avalerait la ligne suivante.
 */
export function commentaireCpp(texte: string): string {
  return texte.replace(/[\u0000-\u001f\u007f\u0085\u2028\u2029]/g, ' ').replace(/[\\\s]+$/, (m) => m.replace(/\\/g, ''));
}

/** Un nombre C++ de 64 bits, relu exactement (l'écriture la plus courte de JavaScript, que le C++ relit au plus proche). */
export function nombreCpp(n: number): string {
  if (Number.isNaN(n)) return 'std::numeric_limits<double>::quiet_NaN()';
  if (!Number.isFinite(n)) return n > 0 ? 'std::numeric_limits<double>::infinity()' : '(-std::numeric_limits<double>::infinity())';
  if (Object.is(n, -0)) return '(-0.0)';
  const ecrit = String(n);
  const c = /[.e]/.test(ecrit) ? ecrit : `${ecrit}.0`;
  return n < 0 ? `(${c})` : c;
}

function schemaTypePartieCpp(type: TypeValeur | undefined, profondeur = 0): string | undefined {
  if (!type || profondeur > 16) return undefined;
  switch (type.genre) {
    case 'nombre': {
      const p = ['{"g", hm::Valeur("nombre")}'];
      if (type.entier) p.push('{"e", hm::Valeur(true)}');
      if (type.bornes) p.push(`{"min", hm::Valeur(${nombreCpp(type.bornes.min)})}`, `{"max", hm::Valeur(${nombreCpp(type.bornes.max)})}`);
      return `hm::Valeur(hm::Fiche{${p.join(', ')}})`;
    }
    case 'texte':
      return 'hm::Valeur(hm::Fiche{{"g", hm::Valeur("texte")}})';
    case 'booleen':
      return 'hm::Valeur(hm::Fiche{{"g", hm::Valeur("booleen")}})';
    case 'liste': {
      const sous = schemaTypePartieCpp(type.de, profondeur + 1);
      return sous
        ? `hm::Valeur(hm::Fiche{{"g", hm::Valeur("liste")}, {"de", ${sous}}})`
        : 'hm::Valeur(hm::Fiche{{"g", hm::Valeur("liste")}})';
    }
    case 'fiche': {
      if (type.recursif || type.formes || type.role) return undefined;
      const champs: string[] = [];
      for (const ch of type.champs) {
        const sc = schemaTypePartieCpp(ch.type, profondeur + 1);
        if (sc) champs.push(`{${chaineCpp(camel(ch.nom))}, ${sc}}`);
      }
      return `hm::Valeur(hm::Fiche{{"g", hm::Valeur("fiche")}, {"c", hm::Valeur(hm::Fiche{${champs.join(', ')}})}})`;
    }
    default:
      return undefined;
  }
}

/** Les noms d'une fonction en cours : les variables déclarées par bloc, leur type, les renommées, les compteurs. */
export class PorteeCpp {
  blocs: Set<string>[] = [new Set()];
  types = new Map<string, TypeValeur>();
  facultatives = new Set<string>();
  renommes = new Map<string, string>();
  compteur = { n: 0 };
  /** `pris` : les variables de la page (membres de la classe) ; une locale du même nom est renommée. */
  constructor(readonly retourneValeur: boolean, readonly pris: ReadonlySet<string> = new Set()) {}

  nom(nom: string): string {
    return this.renommes.get(nom) ?? nomVariableCpp(nom);
  }

  declaree(nom: string): boolean {
    const c = this.nom(nom);
    return this.blocs.some((b) => b.has(c));
  }

  /** « hm::Valeur x » la première fois dans la portée ; « x » ensuite. */
  declarer(nom: string): string {
    let c = this.nom(nom);
    if (this.declaree(nom)) return c;
    if (this.pris.has(c)) {
      c = `${c}_locale`;
      this.renommes.set(nom, c);
    }
    this.blocs[this.blocs.length - 1]!.add(c);
    return `hm::Valeur ${c}`;
  }

  temporaire(base = 't'): string {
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

  /** Une portée pour une fonction sans nom : elle lit les noms d'ici (le C++ les emporte par copie). */
  enfant(): PorteeCpp {
    const p = new PorteeCpp(true, this.pris);
    p.blocs = [...this.blocs.map((b) => new Set(b)), new Set()];
    for (const [k, t] of this.types) p.types.set(k, t);
    for (const f of this.facultatives) p.facultatives.add(f);
    for (const [k, v] of this.renommes) p.renommes.set(k, v);
    p.compteur = this.compteur;
    return p;
  }
}

/** Les noms lisibles des valeurs et des actions que la cible Unreal ne traduit pas. */
const NOMS_REFUSES: Partial<Record<string, string>> = {
  gpu: '« sur la carte graphique »', parallele: '« sur la carte graphique »', xml: 'le XML', archive: 'les archives ZIP',
  requete: '« envoyer requete »', reseau: 'le réseau', enMemeTemps: '« en meme temps »', demandeIa: '« demander a ia »',
  parlerAgent: '« parler a agent »', classerIa: '« classer »', transcription: '« transcrire »', lectureVoix: '« lire a voix haute »',
  canalVide: '« canal »', tacheLancee: '« lancer tache »', reception: '« recevoir … depuis »', lancementTache: '« lancer tache »',
  finDeTache: '« attendre » une tâche', canal: 'un canal', produire: '« produire » (une suite)', attente: '« attendre »',
  dateDuJour: 'les dates', dateDecalee: 'les dates', joursEntre: 'les dates', tableau: 'les tableaux de données',
  lectureTableau: 'les tableaux de données', matrice: 'les matrices',
};

/** Les opérations « generaliste » traduites telles quelles : `hm::<nom>(arguments)`, et ce que rend l'outil. */
const GENERALISTES: Record<string, { f: string; rend: 'valeur' | 'nombre' | 'texte' | 'booleen' | 'liste'; arite?: number }> = {
  joindre: { f: 'joindre', rend: 'valeur', arite: 2 },
  place: { f: 'place', rend: 'nombre', arite: 2 },
  sansEspaces: { f: 'sans_espaces', rend: 'texte', arite: 1 },
  enNombre: { f: 'en_nombre', rend: 'valeur', arite: 1 },
  lireJson: { f: 'lire_json', rend: 'valeur', arite: 1 },
  enJson: { f: 'en_json', rend: 'texte', arite: 1 },
  valeurDans: { f: 'valeur_dans', rend: 'valeur', arite: 2 },
  cles: { f: 'cles', rend: 'valeur', arite: 1 },
  aLaCle: { f: 'a_la_cle', rend: 'booleen', arite: 2 },
  puissance: { f: 'puissance', rend: 'nombre', arite: 2 },
  logarithme: { f: 'logarithme', rend: 'valeur', arite: 1 },
  hasardGraine: { f: 'hasard_graine', rend: 'nombre', arite: 3 },
  union: { f: 'union_', rend: 'valeur', arite: 2 },
  intersection: { f: 'intersection', rend: 'valeur', arite: 2 },
  difference: { f: 'difference', rend: 'valeur', arite: 2 },
  mediane: { f: 'mediane', rend: 'valeur', arite: 1 },
  ecartType: { f: 'ecart_type', rend: 'valeur', arite: 1 },
  inverse: { f: 'inverse', rend: 'valeur', arite: 1 },
  tranche: { f: 'tranche', rend: 'valeur', arite: 3 },
  empreinte: { f: 'empreinte', rend: 'texte', arite: 1 },
  enBase64: { f: 'en_base64', rend: 'texte', arite: 1 },
  enHexadecimal: { f: 'en_hexadecimal', rend: 'texte', arite: 1 },
  depuisBase64: { f: 'depuis_base64', rend: 'texte', arite: 1 },
  lirePartie: { f: 'lire_partie', rend: 'valeur', arite: 1 },
  supprimerPartie: { f: 'supprimer_partie', rend: 'valeur', arite: 1 },
  versionPartie: { f: 'version_partie', rend: 'valeur', arite: 1 },
  partieExiste: { f: 'partie_existe', rend: 'booleen', arite: 1 },
  debloquerSucces: { f: 'debloquer_succes', rend: 'valeur', arite: 1 },
  succesEstDebloque: { f: 'succes_est_debloque', rend: 'booleen', arite: 1 },
};

/** Les opérations « generaliste » qui ne rendent rien (des actions) : écrites comme une instruction. */
const GENERALISTES_SANS_VALEUR = new Set(['supprimer_partie', 'debloquer_succes']);

export class GenerateurCpp {
  readonly diagnostics: Diagnostic[] = [];
  protected readonly fonctionsRI = new Map<string, FonctionRI>();
  protected ligne = 0;
  /** Les variables de la page (membres de la classe) : aucune pour un programme. */
  protected nomsPris: ReadonlySet<string> = new Set();
  /** Ce que dit un refus : l'étape de la cible qui traduit (une sous-classe le précise). */
  protected etape = 'la logique des jeux en C++';
  private fonctionEnCours: FonctionRI | undefined;

  constructor(protected readonly application: Application, protected readonly source: string) {
    for (const f of application.fonctions) this.fonctionsRI.set(f.nom, f);
  }

  protected refuser(quoi: string): string {
    const message = `${quoi} : pas encore dans la cible unreal (${this.etape}).`;
    if (!this.diagnostics.some((d) => d.ligne === this.ligne && d.message === message)) this.diagnostics.push({ gravite: 'erreur', ligne: this.ligne, message });
    return 'hm::Valeur()';
  }

  // ─── Les valeurs ──────────────────────────────────────────────────────

  private texteDe(v: Extract<Valeur, { type: 'texte' }>, p: PorteeCpp): string {
    const lit = (t: string) => (t.includes('\0') ? `std::string(${chaineCpp(t)}, ${Buffer.byteLength(t, 'utf8')})` : null);
    if (v.parties.every((q) => 'texte' in q)) {
      const complet = v.parties.map((q) => (q as { texte: string }).texte).join('');
      return `hm::Valeur(${lit(complet) ?? chaineCpp(complet)})`;
    }
    const morceaux = v.parties
      .map((q) => ('texte' in q ? (lit(q.texte) ?? `std::string(${chaineCpp(q.texte)})`) : this.partie(q, p)))
      .filter((m) => m !== 'std::string("")');
    return `hm::Valeur(${morceaux.length === 1 ? morceaux[0] : morceaux.join(' + ')})`;
  }

  /** « {x} » dans un texte : au format français, accordé, ou tel que JavaScript l'écrit (un std::string). */
  private partie(q: PartieVariable, p: PorteeCpp): string {
    const habiller = (code: string): string | undefined => {
      let r: string | undefined;
      if (q.pluriel) r = `hm::accorder(${code}, ${chaineCpp(q.pluriel)})`;
      else if (q.format === 'nombre') r = `hm::formater_nombre(${code})`;
      else if (q.format === 'Ko' || q.format === 'Mo') r = `hm::formater_taille(${code}, ${chaineCpp(q.format)})`;
      else if (q.format === 'FC' || q.format === 'EUR' || q.format === 'USD') r = `hm::formater_argent(${code}, ${chaineCpp(q.format)})`;
      else if (q.format) {
        this.refuser({ date: 'les dates', depuis: '« depuis »', dateLongue: 'la date en toutes lettres', lettres: 'le nombre en lettres' }[q.format as string] ?? `le format « ${q.format} »`);
        r = 'std::string()';
      }
      return r && q.majuscule ? `hm::avec_majuscule(hm::Valeur(${r}))` : r;
    };
    if (q.expression) {
      const code = this.valeur(q.expression, p);
      return habiller(code) ?? `hm::texte_calcul(${code})`;
    }
    const [premier, ...champs] = q.variable.split('.');
    const facultatif = champs.length > 0 && p.facultatives.has(premier!);
    let code = this.variable(premier!, p);
    for (const champ of champs) code = `${facultatif ? 'hm::champ_facultatif' : 'hm::champ'}(${code}, ${chaineCpp(camel(champ))})`;
    const habille = habiller(code);
    if (habille) return habille;
    if (facultatif) return `hm::texte_calcul(${code})`;
    const type = champs.length === 0 ? p.types.get(premier!) : undefined;
    if (q.booleen || type?.genre === 'booleen') return `hm::texte_booleen(${code})`;
    if (type?.genre === 'liste') return `hm::texte_liste(${code})`;
    return `hm::en_texte(${code})`;
  }

  /** Une fonction du fichier passée comme valeur. */
  private fonctionValeur(nom: string): string {
    const f = this.fonctionsRI.get(nom)!;
    const args = f.parametres.map((_, i) => `_a[${i}]`).join(', ');
    return `hm::Valeur::fonction(${chaineCpp(nom)}, ${f.parametres.length}, [this](const hm::Liste& _a) { return ${nomFonctionCpp(nom)}(${args}); })`;
  }

  protected variable(nom: string, p: PorteeCpp): string {
    if (!p.declaree(nom) && this.fonctionsRI.has(nom)) return this.fonctionValeur(nom);
    if (!p.declaree(nom)) {
      this.refuser(`« ${nom} » (une variable qui n'est pas dans cette fonction)`);
      return 'hm::Valeur()';
    }
    return p.nom(nom);
  }

  valeur(v: Valeur, p: PorteeCpp): string {
    const x = (w: Valeur) => this.valeur(w, p);
    const V = (code: string) => `hm::Valeur(${code})`;
    switch (v.type) {
      case 'texte': return this.texteDe(v, p);
      case 'nombre': return V(nombreCpp(v.valeur));
      case 'booleen': return V(v.valeur ? 'true' : 'false');
      case 'rien': return 'hm::Valeur()';
      case 'liste': return `hm::Valeur(hm::Liste{${v.elements.map(x).join(', ')}})`;
      case 'variable': return this.variable(v.nom, p);
      case 'calcul': {
        if (v.operateur === '+') return `hm::plus(${x(v.gauche)}, ${x(v.droite)})`;
        const f = { '-': 'moins', '*': 'fois', '/': 'divise' }[v.operateur];
        return V(`hm::${f}(${x(v.gauche)}, ${x(v.droite)})`);
      }
      case 'compte': return `hm::nombre_de(${x(v.liste)})`;
      case 'fiche': return `hm::Valeur(hm::Fiche{${v.champs.map((c) => `{${chaineCpp(camel(c.nom))}, ${x(c.valeur)}}`).join(', ')}})`;
      case 'appel': {
        const args = v.arguments.map(x);
        if (v.valeur) return `hm::appeler(${chaineCpp(v.nom)}, ${this.variable(v.nom, p)}, hm::Liste{${args.join(', ')}})`;
        const f = this.fonctionsRI.get(v.nom);
        if (!f) return this.refuser(`la fonction « ${v.nom} » (qui n'est pas dans ce fichier)`);
        if (f.externe) return this.refuser(`la fonction « ${v.nom} » d'une bibliothèque`);
        if (f.attend || f.suite) return this.refuser(`la fonction « ${v.nom} » qui attend (un canal, une tâche, une durée)`);
        while (args.length < f.parametres.length) args.push('hm::Valeur()');
        return `${nomFonctionCpp(v.nom)}(${args.slice(0, f.parametres.length).join(', ')})`;
      }
      case 'fonctionNommee':
        return this.fonctionsRI.has(v.nom) ? this.fonctionValeur(v.nom) : this.refuser(`la fonction « ${v.nom} » (qui n'est pas dans ce fichier)`);
      case 'fonctionAnonyme': {
        const q = p.enfant();
        const entree = v.parametres.map((par, i) => {
          const c = `${nomVariableCpp(par.nom)}_${++q.compteur.n}`;
          q.renommes.set(par.nom, c);
          q.types.set(par.nom, par.type);
          q.facultatives.delete(par.nom);
          q.blocs[q.blocs.length - 1]!.add(c);
          return `hm::Valeur ${c} = _a[${i}];`;
        });
        const corps = this.valeur(v.corps, q);
        return `hm::Valeur::fonction("", ${v.parametres.length}, ${this.capture(corps)}(const hm::Liste& _a) -> hm::Valeur { ${entree.join(' ')} return ${corps}; }, true)`;
      }
      case 'systeme':
        if (v.operation === 'existe') return V(`hm::fichier_existe(${x(v.argument)})`);
        if (v.operation === 'lignes') return `hm::Valeur(hm::decouper(hm::Valeur(hm::lire_fichier(${x(v.argument)})), hm::Valeur("\\n")))`;
        if (v.operation === 'fichiers') return `hm::fichiers_du_dossier(${x(v.argument)})`;
        return `hm::environnement(${x(v.argument)})`;
      case 'listeAvecFonction': {
        if (v.parallele) return this.refuser('« … en parallele »');
        const l = x(v.liste);
        const f = x(v.fonction);
        if (v.operation === 'transformer') return `hm::transformer(${l}, ${f})`;
        if (v.operation === 'filtrer') return `hm::filtrer(${l}, ${f})`;
        if (v.operation === 'trier') return `hm::trier_avec(${l}, ${f}, ${Boolean(v.decroissant)})`;
        return `hm::cumuler(${l}, ${f}, ${v.depart ? x(v.depart) : 'hm::Valeur()'})`;
      }
      case 'agregat': return `hm::${v.operation}(${x(v.liste)})`;
      case 'arrondi': return V(`hm::arrondi(${x(v.valeur)}, ${v.chiffres ?? 0})`);
      case 'hasard': return V(`hm::hasard(${x(v.minimum)}, ${x(v.maximum)})`);
      case 'intervalle': return V(`hm::intervalle(${x(v.debut)}, ${x(v.fin)})`);
      case 'champs': return `hm::champs(${x(v.liste)}, ${chaineCpp(camel(v.champ))})`;
      case 'filtre': return `hm::filtrer_dont(${x(v.liste)}, ${this.dont(v.test, v.champs, p)})`;
      case 'premier':
        if (v.liste.type === 'filtre') return `hm::premier_dont(${x(v.liste.liste)}, ${this.dont(v.liste.test, v.liste.champs, p)})`;
        return `hm::premier(${x(v.liste)})`;
      case 'test': return V(`(${this.test(v.test, p)})`);
      case 'choix': return `(${this.test(v.test, p)} ? ${x(v.alors)} : ${x(v.sinon)})`;
      case 'tri':
        if (v.champ !== undefined) return `hm::trier_par(${x(v.liste)}, ${chaineCpp(camel(v.champ))}, ${v.genre === 'texte'}, ${v.decroissant})`;
        return v.genre === 'nombre' ? `hm::trier_nombres(${x(v.liste)}, ${v.decroissant})` : `hm::trier_textes(${x(v.liste)}, ${v.decroissant})`;
      case 'groupement': return `hm::grouper(${x(v.liste)}, ${chaineCpp(camel(v.champ))})`;
      case 'operationTexte':
        if (v.operation === 'longueur') return V(`hm::longueur(${x(v.valeur)})`);
        return V(`hm::${v.operation}(${x(v.valeur)})`);
      case 'remplacement': return `hm::remplacer(${x(v.cherche)}, ${x(v.remplace)}, ${x(v.dans)})`;
      case 'premiers': return `hm::premiers(${x(v.nombre)}, ${x(v.liste)})`;
      case 'element': return `hm::element(${x(v.position)}, ${x(v.liste)})`;
      case 'listeRepetee': return `hm::liste_repetee(${x(v.nombre)}, ${x(v.valeur)})`;
      case 'operationNombre':
        if (v.operation === 'racine') return `hm::racine(${x(v.valeur)})`;
        return `hm::${v.operation}(${x(v.valeur)}, ${x(v.diviseur!)})`;
      case 'generaliste': return this.generaliste(v, p);
      case 'champDonnee': {
        const facultatif = v.objet.type === 'variable' && p.facultatives.has(v.objet.nom);
        return `${facultatif ? 'hm::champ_facultatif' : 'hm::champ'}(${x(v.objet)}, ${chaineCpp(camel(v.champ))})`;
      }
      case 'jeu': return this.valeurJeu(v, p);
      case 'salon':
      case 'champ': return this.valeurInterface(v, p);
      default:
        return this.refuser(NOMS_REFUSES[v.type] ?? `« ${v.type} »`);
    }
  }

  /** Une valeur de l'interface d'un jeu (un champ, le salon) : traduite par le jeu (cpp-jeu.ts). */
  protected valeurInterface(v: Extract<Valeur, { type: 'salon' | 'champ' }>, _p: PorteeCpp): string {
    return this.refuser(v.type === 'salon' ? '« … du salon » (le multijoueur, dans un jeu)' : '« champ … » (un champ de la page, dans un jeu)');
  }

  /** Une action de l'interface d'un jeu (le salon, un champ) : traduite par le jeu. */
  protected actionInterface(a: Extract<Action, { type: 'salon' | 'viderChamp' | 'remplirChamp' }>, _p: PorteeCpp, _l: string[], _r: string): void {
    this.refuser(a.type === 'salon' ? 'le salon (le multijoueur, dans un jeu)' : '« vider champ » ou « remplir champ » (dans un jeu)');
  }

  /** Une valeur lue pendant une partie (touches, collisions…) : traduite par le jeu. */
  protected valeurJeu(v: Extract<Valeur, { type: 'jeu' }>, _p: PorteeCpp): string {
    return this.refuser(`« ${v.operation} » (une valeur de jeu)`);
  }

  /** Un retour d'une partie (sons, vibration), la physique, une séquence : traduits par le jeu. */
  protected actionJeu(a: Extract<Action, { type: 'son' | 'physique' | 'jouerSequence' }>, _p: PorteeCpp, _l: string[], _r: string): void {
    this.refuser(a.type === 'son' ? '« jouer le son »' : a.type === 'physique' ? 'la physique' : '« jouer la sequence »');
  }

  private generaliste(v: Extract<Valeur, { type: 'generaliste' }>, p: PorteeCpp): string {
    const a = v.arguments.map((w) => this.valeur(w, p));
    const V = (code: string) => `hm::Valeur(${code})`;
    const math = (mot: string, f: string) => V(`hm::math(${chaineCpp(mot)}, ${chaineCpp(f)}, ${a[0]})`);
    const connu = GENERALISTES[v.operation];
    if (connu) {
      const appel = `hm::${connu.f}(${a.slice(0, connu.arite ?? a.length).join(', ')})`;
      if (GENERALISTES_SANS_VALEUR.has(connu.f)) return `(${appel}, hm::Valeur())`;
      return connu.rend === 'valeur' ? appel : V(appel);
    }
    switch (v.operation) {
      case 'decouper': return V(`hm::decouper(${a[0]}, ${a[1]})`);
      case 'caracteres': return `hm::caracteres(${a[0]}, ${a[1]}, ${a[2] ?? 'hm::Valeur()'}, ${a.length < 3})`;
      case 'dictionnaireVide': return 'hm::dictionnaire_vide()';
      case 'valeurAbsolue': return math('valeur absolue de', 'abs');
      case 'arrondiInferieur': return math('arrondi inferieur de', 'plancher');
      case 'arrondiSuperieur': return math('arrondi superieur de', 'plafond');
      case 'sinus': return math('sinus de', 'sinus');
      case 'cosinus': return math('cosinus de', 'cosinus');
      case 'tangente': return math('tangente de', 'tangente');
      case 'exponentielle': return math('exponentielle de', 'exp');
      case 'pi': return V('hm::pi()');
      case 'ensembleVide': return 'hm::Valeur(hm::Liste{})';
      case 'ensembleDe': return `hm::ensemble_de(${a[0]}, "ensemble de")`;
      case 'sansDoublons': return `hm::ensemble_de(${a[0]}, "sans doublons de")`;
      case 'identifiantUnique': return V('hm::identifiant_unique()');
      case 'enregistrerPartie': return `(hm::enregistrer_partie(${a[0]}, ${a[1]}, ${a[2] ?? 'hm::Valeur(1.0)'}), hm::Valeur())`;
      case 'partiesSauvegardees': return 'hm::parties_sauvegardees()';
      case 'declarerSucces': return `(hm::declarer_succes(${a[0]}, ${a[1]}, ${a[2] ?? 'hm::Valeur("")'}), hm::Valeur())`;
      case 'succesDebloques': return 'hm::succes_debloques()';
      default:
        return this.refuser(`« ${v.operation} »`);
    }
  }

  /** « produits dont prix est inferieur a 10 » : une fonction C++ sans nom, lue sur chaque élément. */
  private dont(test: Test, champs: string[], p: PorteeCpp): string {
    const q = p.enfant();
    const element = q.temporaire('element');
    // Un champ qui porte le nom d'une variable : à droite d'une comparaison, c'est la variable (comme en JavaScript).
    const ambigus = new Set(champs.filter((c) => p.declaree(c)));
    const tous = new Map(champs.map((c): [string, string] => [c, `hm::champ(${element}, ${chaineCpp(camel(c))})`]));
    const corps = this.test(test, q, tous, ambigus);
    return `${this.capture(corps)}(const hm::Valeur& ${element}) -> bool { return ${corps}; }`;
  }

  /** Ce qu'une fonction C++ sans nom emporte : les valeurs d'ici par copie, et l'objet quand elle lit ses membres. */
  protected capture(corps: string): string {
    const membres = /\b(f_\w+|jeu_)\b|\bthis\b/.test(corps) || [...this.nomsPris].some((n) => new RegExp(`\\b${n}\\b`).test(corps));
    return membres ? '[=, this]' : '[=]';
  }

  /** Une condition C++ (un bool). Dans un « dont », `champs` lit les champs de l'élément. */
  test(t: Test, p: PorteeCpp, champs?: Map<string, string>, ambigus?: Set<string>): string {
    if (estCombine(t)) return `(${this.test(t.gauche, p, champs, ambigus)} ${t.operateur === 'et' ? '&&' : '||'} ${this.test(t.droite, p, champs, ambigus)})`;
    if (t.negation) return `!(${this.test({ ...t, negation: false }, p, champs, ambigus)})`;
    const lire = (v: Valeur, avec?: Map<string, string>) => {
      if (avec && v.type === 'variable' && avec.has(v.nom)) return avec.get(v.nom)!;
      if (!avec) return this.valeur(v, p);
      const q = p.enfant();
      for (const [nom, code] of avec) {
        q.renommes.set(nom, code);
        q.blocs[q.blocs.length - 1]!.add(code);
      }
      return this.valeur(v, q);
    };
    const droiteChamps = champs && ambigus?.size ? new Map([...champs].filter(([nom]) => !ambigus.has(nom))) : champs;
    const gauche = lire(t.gauche, champs);
    const droite = () => lire(t.droite!, droiteChamps);
    const booleen = t.gauche.type === 'variable' && p.types.get(t.gauche.nom)?.genre === 'booleen';
    switch (t.operateur) {
      case 'dans': return `hm::dans(${gauche}, ${droite()})`;
      case 'vide': return `hm::est_vide(${gauche})`;
      case 'vrai': return booleen ? `hm::verite(${gauche})` : `hm::est_vrai(${gauche})`;
      case 'faux': return booleen ? `!hm::verite(${gauche})` : `hm::est_faux(${gauche})`;
      case 'rien': return `hm::est_rien(${gauche})`;
      case 'contient': return `hm::contient(${gauche}, ${droite()})`;
      case 'commencePar': return `hm::commence_par(${gauche}, ${droite()})`;
      case 'finitPar': return `hm::finit_par(${gauche}, ${droite()})`;
      case 'egal': return `hm::egal(${gauche}, ${droite()})`;
      case 'different': return `!hm::egal(${gauche}, ${droite()})`;
      case 'inferieur': return `hm::inferieur(${gauche}, ${droite()})`;
      case 'superieur': return `hm::superieur(${gauche}, ${droite()})`;
      case 'inferieurOuEgal': return `hm::inferieur_ou_egal(${gauche}, ${droite()})`;
      case 'superieurOuEgal': return `hm::superieur_ou_egal(${gauche}, ${droite()})`;
    }
    return 'false';
  }

  // ─── Les actions ──────────────────────────────────────────────────────

  /** La ligne Humalis, posée devant chaque instruction. */
  protected poserLigne(): string {
    return `hm::ligne = ${ligneLocale(this.ligne)};`;
  }

  /** Une suite d'actions, dans le bloc en cours. */
  actions(actions: Action[], p: PorteeCpp, l: string[], r: string): void {
    for (const a of actions) this.action(a, p, l, r);
  }

  private bloc(actions: Action[], p: PorteeCpp, l: string[], r: string): void {
    p.dans(() => this.actions(actions, p, l, r));
  }

  protected action(a: Action, p: PorteeCpp, l: string[], r: string): void {
    if (a.ligne !== undefined) this.ligne = a.ligne;
    const x = (v: Valeur) => this.valeur(v, p);
    const instruction = (code: string) => l.push(`${r}${this.poserLigne()} ${code};`);
    switch (a.type) {
      case 'locale': {
        const valeur = x(a.valeur);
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
        if (a.position) instruction(`hm::changer_element(${c}, ${x(a.position)}, ${x(a.valeur)})`);
        else if (a.cle && a.retraitCle) instruction(`hm::retirer_cle(${c}, ${x(a.cle)})`);
        else if (a.cle) instruction(`hm::changer_cle(${c}, ${x(a.cle)}, ${x(a.valeur)})`);
        else if (a.champs?.length) instruction(`hm::changer_champ(${c}, {${a.champs.map((ch) => chaineCpp(camel(ch))).join(', ')}}, ${x(a.valeur)})`);
        else if (estLirePartie) {
          p.facultatives.delete(a.nom);
          const schema = schemaTypePartieCpp(p.types.get(a.nom));
          if (schema) {
            const t = p.temporaire('partie');
            instruction(`hm::Valeur ${t} = ${x(a.valeur)}`);
            l.push(`${r}hm::valider_partie_chargee(${t}, ${schema});`);
            l.push(`${r}${c} = ${t};`);
          } else {
            instruction(`${c} = ${x(a.valeur)}`);
          }
        } else {
          p.facultatives.delete(a.nom);
          instruction(`${c} = ${x(a.valeur)}`);
        }
        return;
      }
      case 'ajout':
        if (!p.declaree(a.liste)) return void this.refuser(`« ${a.liste} » (une variable qui n'est pas dans cette fonction)`);
        instruction(`hm::${a.unique ? 'ajouter_unique' : 'ajouter'}(${p.nom(a.liste)}, ${x(a.valeur)})`);
        return;
      case 'retrait':
        if (!p.declaree(a.liste)) return void this.refuser(`« ${a.liste} » (une variable qui n'est pas dans cette fonction)`);
        instruction(`hm::retirer(${p.nom(a.liste)}, ${x(a.valeur)})`);
        return;
      case 'message':
        if (a.action || a.duree) this.refuser('un message avec un bouton ou une durée');
        instruction(`hm::afficher(${x(a.texte)}${a.genre === 'erreur' ? ', true' : ''})`);
        return;
      case 'note': {
        if (a.niveau) return void this.refuser('« journal »');
        const libelles = a.valeurs.map((v) => chaineCpp(v.libelle)).join(', ');
        const valeurs = a.valeurs.map((v) => x(v.valeur)).join(', ');
        const titres = a.valeurs.map((v) => String(Boolean(v.titre))).join(', ');
        instruction(`hm::noter(${chaineCpp(lieuNote(this.ligne))}, {${libelles}}, hm::Liste{${valeurs}}, {${titres}})`);
        return;
      }
      case 'fichier':
        if (a.operation === 'lireOctets') return void this.refuser('« lire les octets du fichier »');
        if (a.operation === 'lire') {
          const lu = `hm::Valeur(hm::lire_fichier(${x(a.chemin)}))`;
          const declaration = p.declarer(a.variable!);
          p.types.set(a.variable!, { genre: 'texte' });
          instruction(`${declaration} = ${lu}`);
        } else instruction(`hm::ecrire_fichier(${x(a.chemin)}, ${x(a.valeur!)}, ${a.operation === 'ajouter'})`);
        return;
      case 'quitter':
        instruction(`hm::quitter(${x(a.code)})`);
        return;
      case 'refus':
        instruction(`hm::refuser(${x(a.message)})`);
        return;
      case 'rendre': {
        let valeur = x(a.valeur);
        const f = this.fonctionEnCours;
        if (f && f.retour.genre === 'nombre' && f.retour.entier) valeur = `hm::verifier_entier(${valeur}, ${chaineCpp(`la fonction « ${f.nom} » (rend nombre entier)`)})`;
        if (f && f.retour.genre === 'nombre' && f.retour.bornes) valeur = this.bornes(valeur, f.retour.bornes, `la fonction « ${f.nom} » rend`);
        if (!p.retourneValeur) l.push(`${r}return;`);
        else instruction(`return ${valeur}`);
        return;
      }
      case 'si':
        l.push(`${r}${this.poserLigne()}`, `${r}if (${this.test(a.test, p)}) {`);
        this.bloc(a.alors, p, l, `${r}\t`);
        if (a.sinon.length) {
          l.push(`${r}} else {`);
          this.bloc(a.sinon, p, l, `${r}\t`);
        }
        l.push(`${r}}`);
        return;
      case 'selon': {
        const t = p.temporaire('selon');
        l.push(`${r}{`, `${r}\t${this.poserLigne()} hm::Valeur ${t} = ${x(a.valeur)};`);
        a.cas.forEach((c, i) => {
          l.push(`${r}\t${i ? '} else if' : 'if'} (${c.valeurs.map((v) => `hm::egal(${t}, ${x(v)})`).join(' || ')}) {`);
          this.bloc(c.corps, p, l, `${r}\t\t`);
        });
        if (a.sinon.length) {
          if (a.cas.length) {
            l.push(`${r}\t} else {`);
            this.bloc(a.sinon, p, l, `${r}\t\t`);
            l.push(`${r}\t}`);
          } else this.bloc(a.sinon, p, l, `${r}\t`);
        } else if (a.cas.length) l.push(`${r}\t}`);
        l.push(`${r}}`);
        return;
      }
      case 'repetition': {
        if (a.canal || a.suite) return void this.refuser(a.canal ? '« pour chaque » sur un canal' : '« pour chaque » sur une suite');
        if (a.liste.type === 'appel' && !a.liste.valeur && this.fonctionsRI.get(a.liste.nom)?.suite) return void this.refuser('« pour chaque » sur une suite');
        if (a.liste.type === 'intervalle') {
          // « pour chaque i de 1 a n » : i est compté par la boucle, et le corps peut le changer (comme le « let » de JavaScript).
          const borne = (v: Valeur) => (v.type === 'nombre' && Number.isInteger(v.valeur) ? nombreCpp(v.valeur) : `std::floor(hm::en_double(${x(v)}))`);
          const debut = borne(a.liste.debut);
          const finB = borne(a.liste.fin);
          l.push(`${r}{`);
          p.dans(() => {
            const fin = p.temporaire('fin');
            l.push(`${r}\t${this.poserLigne()} hm::Valeur _depart = hm::Valeur(${debut} - 1.0); const double ${fin} = ${finB};`);
            const declaration = p.declarer(a.variable);
            const i = p.nom(a.variable);
            p.types.set(a.variable, a.typeVariable);
            p.facultatives.delete(a.variable);
            l.push(`${r}\t${declaration} = _depart;`);
            l.push(`${r}\twhile (true) {`);
            l.push(`${r}\t\t${i} = hm::Valeur(hm::en_double(${i}) + 1.0);`);
            l.push(`${r}\t\tif (hm::en_double(${i}) > ${fin}) break;`);
            this.bloc(a.corps, p, l, `${r}\t\t`);
            l.push(`${r}\t}`);
          });
          l.push(`${r}}`);
          return;
        }
        const t = p.temporaire('element');
        l.push(`${r}${this.poserLigne()}`, `${r}for (const hm::Valeur& ${t} : hm::parcourir(${x(a.liste)})) {`);
        p.dans(() => {
          const declaration = p.declarer(a.variable);
          l.push(`${r}\t${declaration} = ${t};`);
          p.types.set(a.variable, a.typeVariable);
          p.facultatives.delete(a.variable);
          this.actions(a.corps, p, l, `${r}\t`);
        });
        l.push(`${r}}`);
        return;
      }
      case 'tantQue':
        l.push(`${r}${this.poserLigne()}`, `${r}while (${this.test(a.test, p)}) {`);
        this.bloc(a.corps, p, l, `${r}\t`);
        l.push(`${r}}`);
        return;
      case 'repeter': {
        const fois = p.temporaire('fois');
        l.push(`${r}${this.poserLigne()}`, `${r}for (double ${fois} = 0.0; ${fois} < hm::en_double(${x(a.fois)}); ${fois} += 1.0) {`);
        this.bloc(a.corps, p, l, `${r}\t`);
        l.push(`${r}}`);
        return;
      }
      case 'arreter':
        l.push(`${r}break;`);
        return;
      case 'passer':
        l.push(`${r}continue;`);
        return;
      case 'essayer': {
        const e = p.temporaire('erreur');
        l.push(`${r}try {`);
        this.bloc(a.corps, p, l, `${r}\t`);
        l.push(`${r}} catch (const hm::Erreur& ${e}) {`);
        p.dans(() => {
          const declaration = p.declarer('raison');
          p.types.set('raison', { genre: 'texte' });
          p.facultatives.delete('raison');
          l.push(`${r}\t${declaration} = hm::Valeur(${e}.raison);`);
          this.actions(a.siErreur, p, l, `${r}\t`);
        });
        l.push(`${r}}`);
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
      case 'systeme':
        if (a.operation === 'creerDossier') instruction(`hm::creer_dossier(${x(a.chemin)})`);
        else if (a.operation === 'supprimerFichier') instruction(`hm::supprimer_fichier(${x(a.chemin)})`);
        else this.refuser('« lancer la commande »');
        return;
      default:
        this.refuser(NOMS_REFUSES[a.type] ?? `l'action « ${a.type} »`);
    }
  }

  private bornes(valeur: string, bornes: { min: number; max: number }, ou: string): string {
    const ecrite = (n: number) => String(n).replace('.', ',');
    return `hm::verifier_bornes(${valeur}, ${nombreCpp(bornes.min)}, ${nombreCpp(bornes.max)}, ${chaineCpp(ou)}, ${chaineCpp(`${ecrite(bornes.min)} et ${ecrite(bornes.max)}`)})`;
  }

  /** La déclaration d'une fonction du fichier (dans la classe). */
  declarationFonction(f: FonctionRI): string {
    return `hm::Valeur ${nomFonctionCpp(f.nom)}(${f.parametres.map((q) => `hm::Valeur ${this.parametre(q.nom)}`).join(', ')});`;
  }

  private parametre(nom: string): string {
    const c = nomVariableCpp(nom);
    return this.nomsPris.has(c) ? `${c}_locale` : c;
  }

  /** Une fonction Humalis : une méthode C++ de la classe `classe` ; ses contrats vérifiés à l'entrée. */
  fonction(f: FonctionRI, classe: string): string {
    this.ligne = f.ligne;
    if (f.suite || f.attend) this.refuser(`la fonction « ${f.nom} » qui attend (un canal, une tâche, une durée)`);
    if (f.externe) this.refuser(`la fonction « ${f.nom} » d'une bibliothèque`);
    const p = new PorteeCpp(true, this.nomsPris);
    for (const q of f.parametres) {
      const c = this.parametre(q.nom);
      if (c !== nomVariableCpp(q.nom)) p.renommes.set(q.nom, c);
      p.blocs[0]!.add(c);
      p.types.set(q.nom, q.type);
      if (q.ouRien) p.facultatives.add(q.nom);
    }
    for (const nom of this.nomsPris) p.blocs[0]!.add(nom);
    const signature = `fonction ${f.nom}${f.parametres.length ? ` avec ${f.parametres.map((q) => q.nom).join(' et ')}` : ''}`;
    const l = [
      `// ${commentaireCpp(`${signature} (${this.source}, ligne ${ligneLocale(f.ligne)})`)}`,
      `hm::Valeur ${classe}::${nomFonctionCpp(f.nom)}(${f.parametres.map((q) => `hm::Valeur ${this.parametre(q.nom)}`).join(', ')}) {`,
    ];
    const entree: string[] = [];
    for (const q of f.parametres) {
      const c = p.nom(q.nom);
      if (q.type.genre === 'nombre' && q.type.entier) entree.push(`\t${c} = hm::verifier_entier(${c}, ${chaineCpp(`la fonction « ${f.nom} » (${q.nom})`)});`);
      if (q.type.genre === 'nombre' && q.type.bornes) entree.push(`\t${c} = ${this.bornes(c, q.type.bornes, `la fonction « ${f.nom} » attend pour « ${q.nom} »`)};`);
    }
    if (entree.length) l.push(`\t${this.poserLigne()}`, ...entree);
    this.fonctionEnCours = f;
    try {
      this.actions(f.corps, p, l, '\t');
    } finally {
      this.fonctionEnCours = undefined;
    }
    l.push('\treturn hm::Valeur();', '}');
    return l.join('\n');
  }

  /** « programme : » : la méthode `programme`, qui reçoit les arguments de la ligne de commande. */
  programme(classe: string): string {
    const prog = this.application.programme!;
    this.ligne = prog.ligne;
    const p = new PorteeCpp(false);
    p.blocs[0]!.add('v_arguments');
    p.types.set('arguments', { genre: 'liste', de: { genre: 'texte' } });
    const l = [`// ${commentaireCpp(`programme : (${this.source}, ligne ${ligneLocale(prog.ligne)})`)}`, `void ${classe}::programme(hm::Valeur v_arguments) {`];
    this.actions(prog.corps, p, l, '\t');
    l.push('}');
    return l.join('\n');
  }
}

/** En tête de chaque fichier C++ produit : les calculs sans contraction (le même nombre de 64 bits que Node). */
export const SANS_CONTRACTION = '#if defined(__clang__)\n#pragma clang fp contract(off)\n#endif';

/** Les fichiers C des mathématiques exactes (CORE-MATH), recopiés tels quels sous `dossier`. */
export function fichiersMathsCpp(dossier: string): Map<string, string> {
  const r = new Map<string, string>();
  for (const [chemin, contenu] of Object.entries(FICHIERS_MATHS_C)) r.set(`${dossier}/${chemin.replace(/^maths\//, '')}`, contenu);
  return r;
}

/**
 * Le programme C++ d'un fichier (« programme : » et les fonctions du fichier) : la logique produite pour Unreal, lancée
 * sans Unreal par le compilateur C++ de la machine. Il sert à vérifier cette logique contre la cible « programme »
 * (tests/cibles/unreal-logique.test.ts) ; les jeux, eux, passent par genererProjetUnreal.
 */
export function genererProgrammeCpp(application: Application, options: { nom: string; source: string }): { fichiers: Map<string, string>; diagnostics: Diagnostic[] } {
  const g = new GenerateurCpp(application, options.source);
  const classe = 'Programme';
  const corps: string[] = [];
  for (const f of application.fonctions) corps.push(g.fonction(f, classe));
  if (application.programme) corps.push(g.programme(classe));
  const programme = [
    `// Produit par Humalis depuis « ${commentaireCpp(options.source)} » : la logique du programme, en C++ (celle de la cible unreal).`,
    SANS_CONTRACTION,
    '',
    '#include "HumalisValeur.h"',
    '',
    '#include <cmath>',
    '#include <filesystem>',
    '#include <limits>',
    '',
    `class ${classe} {`,
    'public:',
    ...application.fonctions.map((f) => `\t${g.declarationFonction(f)}`),
    '\tvoid programme(hm::Valeur v_arguments);',
    '};',
    '',
    ...corps.flatMap((c) => [c, '']),
    'int main(int argc, char** argv) {',
    `\thm::source = ${chaineCpp(options.source)};`,
    `\t${classe} p;`,
    '\treturn hm::lancer([&](const hm::Valeur& a) { p.programme(a); }, argc, argv);',
    '}',
    '',
  ].join('\n');
  const fichiers = new Map<string, string>([
    ['HumalisValeur.h', VALEUR_H],
    ['HumalisExecution.cpp', EXECUTION_CPP],
    ['Programme.cpp', programme],
    ...fichiersMathsCpp('maths'),
  ]);
  return { fichiers, diagnostics: g.diagnostics };
}
