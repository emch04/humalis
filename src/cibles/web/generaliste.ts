/**
 * Le texte, le JSON et les dictionnaires (Humalis généraliste), en JavaScript : la même traduction pour le moteur,
 * le site statique, React et le programme en ligne de commande, et les mêmes règles pour le HTML de départ.
 *
 * Un dictionnaire est un objet JavaScript ordinaire (il s'écrit tel quel en JSON). Ses clés sont des textes ; une
 * clé est écrite avec `Object.defineProperty`, pour qu'une clé « __proto__ » reste une clé comme une autre.
 */
import type { Valeur } from '../../ri/types.js';

type Generaliste = Extract<Valeur, { type: 'generaliste' }>;

/** Le nom de l'outil de chaque opération (humalis.js, humalis/outils, programme.mjs). */
const OUTILS = {
  decouper: 'decouperHumalis',
  joindre: 'joindreHumalis',
  caracteres: 'caracteresHumalis',
  place: 'placeHumalis',
  sansEspaces: 'sansEspacesHumalis',
  enNombre: 'enNombreHumalis',
  lireJson: 'lireJsonHumalis',
  enJson: 'enJsonHumalis',
  dictionnaireVide: 'dictionnaireHumalis',
  valeurDans: 'valeurDansHumalis',
  cles: 'clesHumalis',
  aLaCle: 'aLaCleHumalis',
} as const satisfies Record<Generaliste['operation'], string>;

/** Les outils des dictionnaires changés : une copie (dans une page) ou sur place (dans une fonction, une liste à elle). */
export const NOMS_GENERALISTE = [...Object.values(OUTILS), 'avecValeurHumalis', 'changerValeurHumalis', 'attendreHumalis', 'appelerHumalis', 'transformerHumalis', 'filtrerHumalis', 'trierAvecHumalis', 'cumulerHumalis'];

type ListeAvecFonction = Extract<Valeur, { type: 'listeAvecFonction' }>;

/** « transformer l avec f », « filtrer … », « trier … avec f decroissant », « cumuler … depuis v » : l'appel de leur outil. */
export function listeAvecFonctionJs(valeur: ListeAvecFonction, x: (v: Valeur) => string, liste: (v: Valeur) => string = x): string {
  const l = liste(valeur.liste);
  const f = x(valeur.fonction);
  switch (valeur.operation) {
    case 'transformer':
      return `transformerHumalis(${l}, ${f})`;
    case 'filtrer':
      return `filtrerHumalis(${l}, ${f})`;
    case 'trier':
      return `trierAvecHumalis(${l}, ${f}${valeur.decroissant ? ', true' : ''})`;
    case 'cumuler':
      return `cumulerHumalis(${l}, ${f}, ${x(valeur.depart!)})`;
  }
}

/** « f(x) », f étant une valeur : son appel, avec une erreur en français si f n'est pas une fonction. */
export function appelDeValeurJs(nom: string, f: string, args: string[]): string {
  return `appelerHumalis(${JSON.stringify(nom)}, ${f}${args.map((a) => `, ${a}`).join('')})`;
}

/** « (n donne n * 2) » : une fonction fléchée. */
export function fonctionAnonymeJs(parametres: string[], corps: string): string {
  return `((${parametres.join(', ')}) => ${corps.startsWith('{') ? `(${corps})` : corps})`;
}

/** Les mêmes listes, calculées tout de suite (le serveur en mémoire de « humalis lancer ») : une erreur est levée. */
export function appliquerListeAvecFonction(operation: ListeAvecFonction['operation'], liste: unknown, f: unknown, depart: unknown, decroissant: boolean): unknown {
  const outils = OUTILS_EVALUES() as Record<string, (...a: unknown[]) => unknown>;
  if (operation === 'cumuler') return outils.cumulerHumalis!(liste, f, depart);
  if (operation === 'trier') return outils.trierAvecHumalis!(liste, f, decroissant);
  return outils[`${operation}Humalis`]!(liste, f);
}

/**
 * Les mêmes listes, calculées à la compilation (le HTML de départ). `undefined` quand le script dira une erreur ou
 * quand la fonction n'est pas connue à la compilation.
 */
export function evaluerListeAvecFonction(operation: ListeAvecFonction['operation'], liste: unknown, f: unknown, depart: unknown, decroissant: boolean): unknown {
  if (typeof f !== 'function') return undefined;
  const outils = OUTILS_EVALUES();
  try {
    if (operation === 'transformer') return (outils.transformerHumalis as (...a: unknown[]) => unknown)(liste, f);
    if (operation === 'filtrer') return (outils.filtrerHumalis as (...a: unknown[]) => unknown)(liste, f);
    if (operation === 'trier') return (outils.trierAvecHumalis as (...a: unknown[]) => unknown)(liste, f, decroissant);
    return (outils.cumulerHumalis as (...a: unknown[]) => unknown)(liste, f, depart);
  } catch {
    return undefined;
  }
}

/** Le nom de l'outil d'une opération. */
export const outilGeneraliste = (operation: Generaliste['operation']): string => OUTILS[operation];

/** L'expression JavaScript d'une opération : un appel de son outil. */
export function operationGeneraliste(valeur: Generaliste, x: (v: Valeur) => string): string {
  return `${OUTILS[valeur.operation]}(${valeur.arguments.map(x).join(', ')})`;
}

/** « changer valeur de cle dans d par v » : sur place pour un dictionnaire de la fonction, sinon un nouveau dictionnaire. */
export function changementDeCle(surPlace: boolean, lu: string, cle: string, valeur: string): string {
  return surPlace ? `changerValeurHumalis(${lu}, ${cle}, ${valeur});` : `${lu} = avecValeurHumalis(${lu}, ${cle}, ${valeur});`;
}

/**
 * Les outils, en JavaScript (indentés comme ceux de humalis.js). Chacun dit l'erreur, en français, au lieu de
 * rendre « undefined » ou « NaN ».
 */
export const GENERALISTE_JS = `  // ─── Le texte, le JSON et les dictionnaires ──────────────────────────────

  /** Un texte pour un message d'erreur : coupé s'il est long. */
  function extraitHumalis(valeur) {
    const texte = typeof valeur === 'string' ? valeur : JSON.stringify(valeur) ?? String(valeur);
    return texte.length > 40 ? texte.slice(0, 39) + '…' : texte;
  }

  /** « decouper t par "," » : les morceaux du texte ; par "" : chaque caractère. */
  function decouperHumalis(texte, separateur) {
    const t = texte === null || texte === undefined ? '' : String(texte);
    const s = String(separateur ?? '');
    return s === '' ? Array.from(t) : t.split(s);
  }

  /** « joindre l avec ", " » : les éléments, mis bout à bout (une fiche s'écrit en JSON). */
  function joindreHumalis(liste, separateur) {
    if (!Array.isArray(liste)) throw new TypeError(\`« joindre … avec » joint une liste ; \${extraitHumalis(liste)} n'en est pas une.\`);
    return liste.map((v) => (v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v))).join(String(separateur ?? ''));
  }

  /** « caractere 3 de t », « caracteres 2 a 5 de t » : les positions vont de 1 à la longueur du texte. */
  function caracteresHumalis(texte, debut, fin) {
    const lettres = Array.from(texte === null || texte === undefined ? '' : String(texte));
    const mot = fin === undefined ? \`caractere \${debut}\` : \`caracteres \${debut} a \${fin}\`;
    for (const position of fin === undefined ? [debut] : [debut, fin]) {
      if (!Number.isInteger(position) || position < 1 || position > lettres.length) {
        const taille = lettres.length === 0 ? 'le texte est vide' : \`le texte a \${lettres.length} caractère\${lettres.length > 1 ? 's' : ''}, de la position 1 à \${lettres.length}\`;
        throw new RangeError(\`« \${mot} de … » : \${Number.isInteger(position) ? taille : 'la position est un nombre entier'}.\`);
      }
    }
    return fin === undefined ? lettres[debut - 1] : lettres.slice(debut - 1, Math.max(debut - 1, fin)).join('');
  }

  /** « place de "x" dans t » : la position du premier « x », comptée en caractères à partir de 1 ; 0 s'il n'y est pas. */
  function placeHumalis(cherche, texte) {
    const t = texte === null || texte === undefined ? '' : String(texte);
    const ici = t.indexOf(String(cherche ?? ''));
    return ici < 0 ? 0 : Array.from(t.slice(0, ici)).length + 1;
  }

  /** « sans espaces de t » : sans les espaces (et retours à la ligne) du début et de la fin. */
  function sansEspacesHumalis(texte) {
    return (texte === null || texte === undefined ? '' : String(texte)).trim();
  }

  /** « en nombre de "4,5" » : le nombre écrit ; la virgule ou le point, et les espaces des milliers, sont acceptés. */
  function enNombreHumalis(texte) {
    if (typeof texte === 'number') return texte;
    const ecrit = String(texte ?? '').trim().replace(/[\\s\\u00a0\\u202f]/g, '').replace(',', '.');
    const nombre = ecrit === '' ? NaN : Number(ecrit);
    if (!Number.isFinite(nombre)) throw new RangeError(\`« en nombre de » : « \${extraitHumalis(texte)} » n'est pas un nombre.\`);
    return nombre;
  }

  /** « lire json t » : la valeur écrite en JSON (liste, fiche, texte, nombre, vrai ou faux, rien). */
  function lireJsonHumalis(texte) {
    try {
      return JSON.parse(String(texte ?? ''));
    } catch (erreur) {
      throw new SyntaxError(\`« lire json » : ce texte n'est pas du JSON valide (\${erreur instanceof Error ? erreur.message : erreur}).\`);
    }
  }

  /** Une copie de la valeur dont chaque fiche a ses clés dans l'ordre alphabétique. */
  function trierClesHumalis(valeur) {
    if (Array.isArray(valeur)) return valeur.map(trierClesHumalis);
    if (valeur === null || typeof valeur !== 'object') return valeur;
    const copie = {};
    for (const cle of Object.keys(valeur).sort()) Object.defineProperty(copie, cle, { value: trierClesHumalis(valeur[cle]), enumerable: true, writable: true, configurable: true });
    return copie;
  }

  /** « en json de v » : la valeur écrite en JSON, les clés dans l'ordre alphabétique (le même texte sur toutes les cibles). */
  function enJsonHumalis(valeur) {
    return JSON.stringify(valeur === undefined ? null : trierClesHumalis(valeur));
  }

  /** « dictionnaire vide » : des clés (des textes) qui donnent des valeurs. */
  function dictionnaireHumalis() {
    return {};
  }

  /** Un dictionnaire, sinon une erreur qui dit comment en créer un. */
  function dictionnaireLuHumalis(dictionnaire, mot) {
    if (dictionnaire === null || typeof dictionnaire !== 'object' || Array.isArray(dictionnaire)) {
      throw new TypeError(\`« \${mot} » lit un dictionnaire ; \${extraitHumalis(dictionnaire)} n'en est pas un (variable compte = dictionnaire vide).\`);
    }
    return dictionnaire;
  }

  /** « valeur de cle dans d » : la valeur de cette clé, ou rien si elle n'y est pas. */
  function valeurDansHumalis(cle, dictionnaire) {
    const d = dictionnaireLuHumalis(dictionnaire, 'valeur de … dans');
    const k = String(cle);
    return Object.hasOwn(d, k) ? d[k] : null;
  }

  /** « cles de d » : les clés, dans l'ordre alphabétique (le même sur toutes les cibles). */
  function clesHumalis(dictionnaire) {
    return Object.keys(dictionnaireLuHumalis(dictionnaire, 'cles de')).sort();
  }

  /** « d a la cle k ». */
  function aLaCleHumalis(cle, dictionnaire) {
    return Object.hasOwn(dictionnaireLuHumalis(dictionnaire, 'a la cle'), String(cle));
  }

  /** « changer valeur de cle dans d par v » dans une page : un nouveau dictionnaire, pour que la page voie le changement. */
  function avecValeurHumalis(dictionnaire, cle, valeur) {
    const copie = { ...dictionnaireLuHumalis(dictionnaire, 'changer valeur de … dans') };
    Object.defineProperty(copie, String(cle), { value: valeur, enumerable: true, writable: true, configurable: true });
    return copie;
  }

  /** « changer valeur de cle dans d par v » dans une fonction : son propre dictionnaire change sur place. */
  function changerValeurHumalis(dictionnaire, cle, valeur) {
    Object.defineProperty(dictionnaireLuHumalis(dictionnaire, 'changer valeur de … dans'), String(cle), { value: valeur, enumerable: true, writable: true, configurable: true });
  }

  /** « attendre 2 secondes » : la suite reprend après cette durée (en millisecondes). */
  function attendreHumalis(duree) {
    const ms = Number(duree);
    if (!Number.isFinite(ms) || ms < 0) throw new RangeError(\`« attendre » : la durée est un nombre positif ; \${extraitHumalis(duree)} n'en est pas un.\`);
    return new Promise((fini) => setTimeout(fini, ms));
  }

  // ─── Les fonctions passées comme valeurs ─────────────────────────────────

  /** « f(x) », f étant une valeur reçue : elle doit être une fonction. */
  function appelerHumalis(nom, fonction, ...valeurs) {
    if (typeof fonction !== 'function') throw new TypeError(\`« \${nom}(…) » : « \${nom} » n'est pas une fonction (\${extraitHumalis(fonction)}).\`);
    return fonction(...valeurs);
  }

  /** La liste et la fonction de « transformer », « filtrer », « trier … avec », « cumuler ». */
  function parcoursHumalis(mot, liste, fonction) {
    if (!Array.isArray(liste)) throw new TypeError(\`« \${mot} … avec » parcourt une liste ; \${extraitHumalis(liste)} n'en est pas une.\`);
    if (typeof fonction !== 'function') throw new TypeError(\`« \${mot} … avec » attend une fonction ; \${extraitHumalis(fonction)} n'en est pas une.\`);
  }

  /** « transformer l avec f » : la valeur que f rend pour chaque élément, dans l'ordre. */
  function transformerHumalis(liste, fonction) {
    parcoursHumalis('transformer', liste, fonction);
    const resultat = new Array(liste.length);
    for (let i = 0; i < liste.length; i++) resultat[i] = fonction(liste[i]);
    return resultat;
  }

  /** « filtrer l avec f » : les éléments pour lesquels f rend vrai, dans l'ordre. */
  function filtrerHumalis(liste, fonction) {
    parcoursHumalis('filtrer', liste, fonction);
    const resultat = [];
    for (const element of liste) {
      const garde = fonction(element);
      if (typeof garde !== 'boolean') throw new TypeError(\`« filtrer … avec » garde les éléments pour lesquels la fonction rend vrai ou faux ; elle a rendu \${extraitHumalis(garde)}.\`);
      if (garde) resultat.push(element);
    }
    return resultat;
  }

  /**
   * « trier l avec f » : selon la valeur que f rend pour chaque élément (calculée une fois), des nombres du plus petit
   * au plus grand ou des textes dans l'ordre du français ; deux éléments égaux gardent leur ordre.
   */
  function trierAvecHumalis(liste, fonction, decroissant) {
    parcoursHumalis('trier', liste, fonction);
    const cles = new Array(liste.length);
    for (let i = 0; i < liste.length; i++) cles[i] = fonction(liste[i]);
    const nombres = cles.every((c) => typeof c === 'number');
    if (!nombres && !cles.every((c) => typeof c === 'string')) {
      const autre = cles.find((c) => typeof c !== 'number' && typeof c !== 'string');
      throw new TypeError(\`« trier … avec » trie selon des nombres ou des textes, tous du même genre ; la fonction a rendu \${autre === undefined ? 'des nombres et des textes mêlés' : extraitHumalis(autre)}.\`);
    }
    const signe = decroissant ? -1 : 1;
    const ordre = cles.map((_, i) => i);
    ordre.sort((a, b) => signe * (nombres ? cles[a] - cles[b] : cles[a].localeCompare(cles[b], 'fr')) || a - b);
    return ordre.map((i) => liste[i]);
  }

  /** « cumuler l avec f depuis v » : f reçoit le cumul et l'élément, et rend le nouveau cumul. */
  function cumulerHumalis(liste, fonction, depart) {
    parcoursHumalis('cumuler', liste, fonction);
    let cumul = depart;
    for (const element of liste) cumul = fonction(cumul, element);
    return cumul;
  }

`;

/** La même opération, calculée tout de suite (le serveur en mémoire de « humalis lancer ») : une erreur est levée. */
export function appliquerGeneraliste(operation: Generaliste['operation'], args: unknown[]): unknown {
  return (OUTILS_EVALUES()[OUTILS[operation]] as (...a: unknown[]) => unknown)(...args);
}

/**
 * La même opération, calculée à la compilation (le HTML de départ). `undefined` quand le script dira une erreur :
 * le HTML de départ n'en montre rien.
 */
export function evaluerGeneraliste(operation: Generaliste['operation'], args: unknown[]): unknown {
  const outils = OUTILS_EVALUES();
  try {
    return (outils[OUTILS[operation]] as (...a: unknown[]) => unknown)(...args);
  } catch {
    return undefined;
  }
}

let outilsEvalues: Record<string, unknown> | undefined;

/** Les outils de GENERALISTE_JS, évalués une fois : le HTML de départ suit exactement les règles du script. */
function OUTILS_EVALUES(): Record<string, unknown> {
  outilsEvalues ??= new Function(`${GENERALISTE_JS}\nreturn { ${NOMS_GENERALISTE.join(', ')} };`)() as Record<string, unknown>;
  return outilsEvalues;
}

/** Les mêmes outils, en TypeScript, pour la cible React (src/humalis/outils.ts) : écrits seulement s'ils servent. */
export function generalisteTs(): string {
  return `${GENERALISTE_JS.replace(/^ {2}/gm, '')
    .replace(/^function /gm, 'export function ')
    .replace(/^export function (extraitHumalis|dictionnaireLuHumalis|trierClesHumalis)\(/gm, 'function $1(')
    .replace(/^export function (parcoursHumalis)\(/m, 'function $1(')
    .replace(/function (\w+)\(([^)]*)\)/g, (_, nom: string, params: string) => `function ${nom}(${params.split(',').map((p) => p.trim()).filter(Boolean).map((p) => (p.startsWith('...') ? `${p}: any[]` : `${p}?: any`)).join(', ')}): any`)}`;
}
