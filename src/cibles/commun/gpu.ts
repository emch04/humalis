/**
 * Le traducteur des noyaux de la carte graphique (plan 2026-12-01-jeux-et-gpu) : le corps d'une boucle
 * « pour chaque i de a a b sur la carte graphique », ou la fonction de « transformer … sur la carte
 * graphique », écrit dans la langue de chaque carte (WGSL pour WebGPU, Metal, GLSL ES 3.1 pour Android) et
 * dans celle de chaque cible pour le processeur (JavaScript, Kotlin, C#, C), toujours en précision simple.
 *
 * La disposition est la même partout :
 * - `p`, des nombres : p[0] le début de la boucle, p[1] le nombre de tours, puis la longueur de chaque
 *   liste (dans l'ordre de `noyau.listes`), puis chaque nombre lu d'avant la boucle (`noyau.scalaires`) ;
 * - une liste de nombres par liste lue ou écrite, dans l'ordre de `noyau.listes` ;
 * - le tour t (de 0 à p[1] - 1) donne i = p[0] + t ; une lecture hors de la liste vaut 0 (une carte ne
 *   s'arrête pas sur une erreur) ; l'écriture va dans la case t de la liste, si elle existe.
 *
 * `somme` et `produitMatrices` ont leurs noyaux écrits ici, les mêmes pour la carte et le processeur :
 * le même ordre d'addition donne le même résultat.
 */
import type { Action, FonctionRI, Test, TypeValeur, Valeur } from '../../ri/types.js';
import { estCombine } from '../../ri/types.js';
import type { NoyauRI } from '../../ri/gpu.js';

export type Dialecte = 'wgsl' | 'msl' | 'glsl' | 'js' | 'kotlin' | 'csharp' | 'c';

/** Le nombre de tours d'un groupe sur la carte, et la largeur d'une rangée de groupes (plafond de WebGPU). */
export const GROUPE = 64;
export const RANGEE = 65535;
/** Le nombre de sommes partielles de « somme de … sur la carte graphique ». */
export const PARTIELLES = 4096;

const estCarte = (d: Dialecte) => d === 'wgsl' || d === 'msl' || d === 'glsl';

interface Contexte {
  d: Dialecte;
  /** Les boucles ouvertes dans le tour : au premier niveau, « passer au suivant » finit le tour. */
  profondeur: number;
  noyau: NoyauRI;
  /** La variable de la boucle (absente dans une fonction). */
  variable?: string;
  /** Les locales et leur sorte, de la plus intérieure à la plus extérieure. */
  locales: Map<string, 'nombre' | 'booleen'>[];
  fonctions: Map<string, FonctionRI>;
  compteur: { n: number };
}

/**
 * Un nom sûr dans chaque langue : jamais de double souligné (interdit en GLSL), et deux noms distincts
 * (par exemple « été » et « ôté », ou « _i » et « i ») ne se confondent jamais. Les noms simples en ASCII
 * restent lisibles tels quels.
 */
const NOM_SIMPLE = /^[A-Za-z0-9]+(?:_[A-Za-z0-9]+)*$/;
function propre(n: string): string {
  if (NOM_SIMPLE.test(n) && !n.startsWith('u_')) return n;
  let r = 'u_';
  for (const c of n) r += /^[A-Za-wyz0-9]$/.test(c) ? c : `x${c.codePointAt(0)!.toString(16)}_`;
  return r;
}
const nomLocal = (n: string) => `v_${propre(n)}`;
const nomFonction = (n: string) => `f_${propre(n)}`;

function sorteDe(type: TypeValeur | undefined): 'nombre' | 'booleen' {
  return type?.genre === 'booleen' ? 'booleen' : 'nombre';
}

function typeCode(d: Dialecte, sorte: 'nombre' | 'booleen' | 'entier'): string {
  if (sorte === 'entier') return { wgsl: 'i32', msl: 'int', glsl: 'int', js: '', kotlin: 'Int', csharp: 'int', c: 'int' }[d];
  if (sorte === 'booleen') return { wgsl: 'bool', msl: 'bool', glsl: 'bool', js: '', kotlin: 'Boolean', csharp: 'bool', c: 'int' }[d];
  return { wgsl: 'f32', msl: 'float', glsl: 'float', js: '', kotlin: 'Float', csharp: 'float', c: 'float' }[d];
}

/** Un nombre écrit en précision simple, dans la langue. */
function nombre(d: Dialecte, n: number): string {
  if (!Number.isFinite(n)) return d === 'js' ? String(n) : '0.0';
  const f = Math.fround(n);
  const brut = String(f);
  const texte = Number.isInteger(f) && !brut.includes('e') ? `${brut}.0` : brut;
  if (d === 'js') return brut;
  if (d === 'msl' || d === 'kotlin' || d === 'csharp' || d === 'c') return `${texte}f`;
  return texte;
}

/** Arrondi en précision simple : seul JavaScript calcule en double, il arrondit chaque résultat. */
const simple = (d: Dialecte, code: string) => (d === 'js' ? `Math.fround(${code})` : code);

function math(d: Dialecte, nom: 'sqrt' | 'abs' | 'floor' | 'ceil' | 'sin' | 'cos' | 'tan' | 'exp' | 'log' | 'trunc', x: string): string {
  switch (d) {
    case 'js':
      return simple(d, `Math.${nom}(${x})`);
    case 'csharp':
      return `MathF.${{ sqrt: 'Sqrt', abs: 'Abs', floor: 'Floor', ceil: 'Ceiling', sin: 'Sin', cos: 'Cos', tan: 'Tan', exp: 'Exp', log: 'Log', trunc: 'Truncate' }[nom]}(${x})`;
    case 'kotlin':
      return `kotlin.math.${{ sqrt: 'sqrt', abs: 'abs', floor: 'floor', ceil: 'ceil', sin: 'sin', cos: 'cos', tan: 'tan', exp: 'exp', log: 'ln', trunc: 'truncate' }[nom]}(${x})`;
    case 'c':
      return `${{ sqrt: 'sqrtf', abs: 'fabsf', floor: 'floorf', ceil: 'ceilf', sin: 'sinf', cos: 'cosf', tan: 'tanf', exp: 'expf', log: 'logf', trunc: 'truncf' }[nom]}(${x})`;
    default:
      return `${nom}(${x})`;
  }
}

function puissance(d: Dialecte, a: string, b: string): string {
  switch (d) {
    case 'js':
      return simple(d, `Math.pow(${a}, ${b})`);
    case 'csharp':
      return `MathF.Pow(${a}, ${b})`;
    case 'kotlin':
      return `Math.pow((${a}).toDouble(), (${b}).toDouble()).toFloat()`;
    case 'c':
      return `powf(${a}, ${b})`;
    default:
      return `pow(${a}, ${b})`;
  }
}

/** Le tour t, en nombre à virgule. */
function tFlottant(d: Dialecte): string {
  return { wgsl: 'f32(tour)', msl: 'float(tour)', glsl: 'float(tour)', kotlin: 't.toFloat()', js: '$t', csharp: '(float)t', c: '(float)t' }[d];
}

/** Le tour : « t » ; « $t » en JavaScript et « tour » sur la carte (un « t » nu y est la traduction des pages du moteur). */
const T = (d: Dialecte) => (d === 'js' ? '$t' : estCarte(d) ? 'tour' : 't');

/** La liste k, telle que le noyau la voit. */
function liste(c: Contexte, k: number): string {
  return estCarte(c.d) ? `b${k}` : `b[${k}]`;
}

function longueur(c: Contexte, k: number): string {
  return `p[${2 + k}]`;
}

function param(c: Contexte, nom: string): string | undefined {
  const k = c.noyau.scalaires.findIndex((s) => s.nom === nom);
  if (k < 0) return undefined;
  const code = `p[${2 + c.noyau.listes.length + k}]`;
  if (c.noyau.scalaires[k]!.genre === 'booleen') return c.d === 'c' ? `(${code} != 0.0f)` : `(${code} != ${nombre(c.d, 0)})`;
  return code;
}

function sorteLocale(c: Contexte, nom: string): 'nombre' | 'booleen' | undefined {
  for (let i = c.locales.length - 1; i >= 0; i--) {
    const s = c.locales[i]!.get(nom);
    if (s) return s;
  }
  return undefined;
}

function valeur(c: Contexte, v: Valeur): string {
  const d = c.d;
  switch (v.type) {
    case 'nombre':
      return nombre(d, v.valeur);
    case 'booleen':
      return d === 'c' ? (v.valeur ? '1' : '0') : String(v.valeur);
    case 'variable': {
      if (sorteLocale(c, v.nom) || v.nom === c.variable) return nomLocal(v.nom);
      const p = param(c, v.nom);
      if (p) return p;
      throw new Error(`noyau : la valeur « ${v.nom} » n'est ni locale ni lue d'avant la boucle.`);
    }
    case 'calcul':
      return simple(d, `(${valeur(c, v.gauche)} ${v.operateur} ${valeur(c, v.droite)})`);
    case 'element': {
      const k = v.liste.type === 'variable' ? c.noyau.listes.findIndex((l) => l.nom === (v.liste as { nom: string }).nom) : -1;
      if (k < 0) throw new Error('noyau : « element … de » lit une liste nommée.');
      return `lire(${liste(c, k)}, ${longueur(c, k)}, ${valeur(c, v.position)})`;
    }
    case 'compte': {
      const k = v.liste.type === 'variable' ? c.noyau.listes.findIndex((l) => l.nom === (v.liste as { nom: string }).nom) : -1;
      if (k < 0) throw new Error('noyau : « nombre de » compte une liste nommée.');
      return longueur(c, k);
    }
    case 'operationNombre': {
      const a = valeur(c, v.valeur);
      if (v.operation === 'racine') return math(d, 'sqrt', a);
      const b = valeur(c, v.diviseur!);
      // Le reste suit le signe de a, le quotient s'arrondit vers zéro : comme partout en Humalis.
      const q = math(d, 'trunc', simple(d, `(${a} / ${b})`));
      return v.operation === 'quotient' ? q : simple(d, `(${a} - ${simple(d, `(${b} * ${q})`)})`);
    }
    case 'generaliste': {
      const a = v.arguments.map((x) => valeur(c, x));
      switch (v.operation) {
        case 'puissance':
          return puissance(d, a[0]!, a[1]!);
        case 'valeurAbsolue':
          return math(d, 'abs', a[0]!);
        case 'arrondiInferieur':
          return math(d, 'floor', a[0]!);
        case 'arrondiSuperieur':
          return math(d, 'ceil', a[0]!);
        case 'sinus':
          return math(d, 'sin', a[0]!);
        case 'cosinus':
          return math(d, 'cos', a[0]!);
        case 'tangente':
          return math(d, 'tan', a[0]!);
        case 'exponentielle':
          return math(d, 'exp', a[0]!);
        case 'logarithme':
          return math(d, 'log', a[0]!);
        case 'pi':
          return nombre(d, Math.PI);
        default:
          throw new Error(`noyau : « ${v.operation} » ne se calcule pas sur la carte.`);
      }
    }
    case 'test':
      return test(c, v.test);
    case 'appel':
      return `${nomFonction(v.nom)}(${v.arguments.map((a) => valeur(c, a)).join(', ')})`;
    default:
      throw new Error(`noyau : la valeur « ${v.type} » ne se calcule pas sur la carte.`);
  }
}

function test(c: Contexte, t: Test): string {
  if (estCombine(t)) return `(${test(c, t.gauche)} ${t.operateur === 'et' ? '&&' : '||'} ${test(c, t.droite)})`;
  const g = valeur(c, t.gauche);
  const ops: Record<string, string> = { egal: '==', different: '!=', inferieur: '<', superieur: '>', inferieurOuEgal: '<=', superieurOuEgal: '>=' };
  let code: string;
  if (t.operateur === 'vrai') code = `(${g})`;
  else if (t.operateur === 'faux') code = `!(${g})`;
  else code = `(${g} ${ops[t.operateur]} ${valeur(c, t.droite!)})`;
  return t.negation ? `!${code}` : code;
}

function declarer(c: Contexte, nom: string, sorte: 'nombre' | 'booleen', code: string): string {
  switch (c.d) {
    case 'wgsl':
      return `var ${nom}: ${typeCode(c.d, sorte)} = ${code};`;
    case 'js':
      return `let ${nom} = ${code};`;
    case 'kotlin':
      return `var ${nom}: ${typeCode(c.d, sorte)} = ${code}`;
    default:
      return `${typeCode(c.d, sorte)} ${nom} = ${code};`;
  }
}

const fin = (c: Contexte) => (c.d === 'kotlin' ? '' : ';');

/** Une boucle bornée : le compteur avance au début de chaque tour, « passer au suivant » ne le saute pas. */
function boucle(c: Contexte, nom: string, depart: string, condition: (k: string) => string, corps: () => string[]): string[] {
  const un = nombre(c.d, 1);
  const k = nom;
  const pas = simple(c.d, `(${k} + ${un})`);
  return [
    '{',
    `  ${declarer(c, k, 'nombre', simple(c.d, `(${depart} - ${un})`))}`,
    `  while (true) {`,
    `    ${k} = ${pas}${fin(c)}`,
    `    if (!(${condition(k)})) { break${fin(c)} }`,
    ...corps().map((l) => `    ${l}`),
    '  }',
    '}',
  ];
}

function actions(c: Contexte, liste_: Action[]): string[] {
  c.locales.push(new Map());
  const lignes = liste_.flatMap((a) => action(c, a));
  c.locales.pop();
  return lignes;
}

function action(c: Contexte, a: Action): string[] {
  const d = c.d;
  switch (a.type) {
    case 'locale': {
      const sorte = sorteDe(a.typeValeur);
      const code = valeur(c, a.valeur);
      c.locales[c.locales.length - 1]!.set(a.nom, sorte);
      return [declarer(c, nomLocal(a.nom), sorte, code)];
    }
    case 'affectation': {
      if (a.position) {
        const k = c.noyau.listes.findIndex((l) => l.nom === a.nom);
        if (k < 0) throw new Error(`noyau : la liste « ${a.nom} » n'est pas connue.`);
        // La case du tour : t, si la liste l'a.
        const borne = `${tFlottant(d)} < ${longueur(c, k)}`;
        return [`if (${borne}) { ${liste(c, k)}[${T(d)}] = ${valeur(c, a.valeur)}${fin(c)} }`];
      }
      return [`${nomLocal(a.nom)} = ${valeur(c, a.valeur)}${fin(c)}`];
    }
    case 'si': {
      const lignes = [`if (${test(c, a.test)}) {`, ...actions(c, a.alors).map((l) => `  ${l}`)];
      if (a.sinon.length) lignes.push('} else {', ...actions(c, a.sinon).map((l) => `  ${l}`));
      lignes.push('}');
      return lignes;
    }
    case 'repetition': {
      if (a.liste.type !== 'intervalle') throw new Error('noyau : une boucle dans la boucle va « de … a … ».');
      const k = nomLocal(a.variable);
      const finCode = valeur(c, a.liste.fin);
      const debutCode = valeur(c, a.liste.debut);
      c.locales.push(new Map([[a.variable, 'nombre']]));
      c.profondeur++;
      const lignes = boucle(c, k, debutCode, (x) => `${x} <= ${finCode}`, () => actions(c, a.corps));
      c.profondeur--;
      c.locales.pop();
      return lignes;
    }
    case 'repeter': {
      const k = `r${c.compteur.n++}`;
      const fois = valeur(c, a.fois);
      c.profondeur++;
      const lignes = boucle(c, k, nombre(d, 1), (x) => `${x} <= ${fois}`, () => actions(c, a.corps));
      c.profondeur--;
      return lignes;
    }
    case 'arreter':
      return [`break${fin(c)}`];
    case 'passer':
      // Au premier niveau du tour : le tour est fini (sur la carte, le fil s'arrête).
      if (c.profondeur === 0 && c.variable !== undefined) return [estCarte(d) ? 'return;' : `continue${fin(c)}`];
      return [`continue${fin(c)}`];
    case 'rendre':
      return [`return ${valeur(c, a.valeur)}${fin(c)}`];
    default:
      throw new Error(`noyau : l'action « ${a.type} » ne se fait pas sur la carte.`);
  }
}

/** Les fonctions du fichier que le noyau appelle, dans la langue (une fonction avant celles qui l'appellent). */
function fonctions(c: Contexte): string[] {
  const ordre: FonctionRI[] = [];
  const vues = new Set<string>();
  const visiter = (nom: string) => {
    if (vues.has(nom)) return;
    vues.add(nom);
    const f = c.fonctions.get(nom);
    if (!f) return;
    for (const appele of JSON.stringify(f.corps).match(/"type":"appel","nom":"[^"]+"/g) ?? []) visiter(appele.slice(22, -1));
    ordre.push(f);
  };
  for (const nom of c.noyau.fonctions) visiter(nom);
  return ordre.flatMap((f) => {
    const sous: Contexte = { ...c, profondeur: 0, variable: undefined, locales: [new Map(f.parametres.map((p) => [p.nom, sorteDe(p.type)]))] };
    const retour = sorteDe(f.retour);
    const params = f.parametres.map((p) => ({ nom: nomLocal(p.nom), arg: `a_${propre(p.nom)}`, sorte: sorteDe(p.type) }));
    // Les paramètres se recopient : le corps peut les changer.
    const copies = params.map((p) => declarer(sous, p.nom, p.sorte, p.arg));
    // Un « return » de secours, si le corps ne finit pas par « rendre » (WGSL veut un retour sur chaque chemin).
    const finit = f.corps[f.corps.length - 1]?.type === 'rendre';
    const corps = [...copies, ...actions(sous, f.corps), ...(finit ? [] : [`return ${retour === 'booleen' ? (c.d === 'c' ? '0' : 'false') : nombre(c.d, 0)}${fin(sous)}`])];
    const entete = {
      wgsl: `fn ${nomFonction(f.nom)}(${params.map((p) => `${p.arg}: ${typeCode('wgsl', p.sorte)}`).join(', ')}) -> ${typeCode('wgsl', retour)} {`,
      js: `function ${nomFonction(f.nom)}(${params.map((p) => p.arg).join(', ')}) {`,
      kotlin: `fun ${nomFonction(f.nom)}(${params.map((p) => `${p.arg}: ${typeCode('kotlin', p.sorte)}`).join(', ')}): ${typeCode('kotlin', retour)} {`,
    }[c.d as 'wgsl' | 'js' | 'kotlin'] ?? `${c.d === 'csharp' ? 'static ' : c.d === 'c' ? 'static ' : ''}${typeCode(c.d, retour)} ${nomFonction(f.nom)}(${params.map((p) => `${typeCode(c.d, p.sorte)} ${p.arg}`).join(', ')}) {`;
    return [entete, ...corps.map((l) => `  ${l}`), '}'];
  });
}

/** La lecture d'une liste par position : hors de la liste, 0. */
function lecture(d: Dialecte): string[] {
  switch (d) {
    case 'wgsl':
      return [];
    case 'msl':
      return ['static float lire(device const float* b, float n, float pos) { int k = int(pos) - 1; return (k < 0 || float(k) >= n) ? 0.0f : b[k]; }'];
    case 'glsl':
      return [];
    case 'js':
      return ['const lire = (b, n, pos) => { const k = Math.trunc(pos) - 1; return k < 0 || k >= n ? 0 : b[k]; };'];
    case 'kotlin':
      return ['fun lire(b: FloatArray, n: Float, pos: Float): Float { val k = pos.toInt() - 1; return if (k < 0 || k.toFloat() >= n) 0f else b[k] }'];
    case 'csharp':
      return ['static float lire(float[] b, float n, float pos) { int k = (int)pos - 1; return k < 0 || k >= n ? 0f : b[k]; }'];
    case 'c':
      return ['static float lire(const float* b, float n, float pos) { int k = (int)pos - 1; return (k < 0 || (float)k >= n) ? 0.0f : b[k]; }'];
  }
}

/** Le corps d'un tour : i, puis les actions. */
function tour(c: Contexte, corps: Action[]): string[] {
  const i = c.variable ? [declarer(c, nomLocal(c.variable), 'nombre', simple(c.d, `(p[0] + ${tFlottant(c.d)})`))] : [];
  return [...i, ...actions(c, corps)];
}

export interface NoyauEcrit {
  /** Le code entier (shader, ou fonctions du processeur). */
  code: string;
  /** Le point d'entrée : « principal » sur la carte ; la fonction du processeur. */
  entree: string;
}

/**
 * Le noyau d'une boucle (ou d'une fonction pour « transformer »), dans la langue. `nom` nomme la fonction
 * du processeur (unique dans le fichier produit).
 */
export function ecrireNoyau(d: Dialecte, noyau: NoyauRI, corps: Action[], variable: string | undefined, toutes: FonctionRI[], nom = 'noyau'): NoyauEcrit {
  const c: Contexte = { d, profondeur: 0, noyau, variable, locales: [new Map()], fonctions: new Map(toutes.map((f) => [f.nom, f])), compteur: { n: 0 } };
  const lignesFonctions = fonctions(c);
  const corpsTour = tour(c, corps).map((l) => `    ${l}`);
  const n = noyau.listes.length;
  switch (d) {
    case 'wgsl': {
      const tampons = noyau.listes.map((l, k) => `@group(0) @binding(${k + 1}) var<storage, read_write> b${k}: array<f32>;`);
      const lire = noyau.listes.map((_, k) => `fn lire${k}(n: f32, pos: f32) -> f32 { let k = i32(pos) - 1; if (k < 0 || f32(k) >= n) { return 0.0; } return b${k}[k]; }`);
      // WGSL ne passe pas un tableau en paramètre : une lecture par liste.
      const corpsWgsl = corpsTour.map((l) => l.replace(/lire\(b(\d+), /g, 'lire$1('));
      const fonctionsWgsl = lignesFonctions.map((l) => l.replace(/lire\(b(\d+), /g, 'lire$1('));
      return {
        entree: 'principal',
        code: [
          '@group(0) @binding(0) var<storage, read> p: array<f32>;',
          ...tampons,
          ...lire,
          ...fonctionsWgsl,
          `@compute @workgroup_size(${GROUPE})`,
          'fn principal(@builtin(global_invocation_id) id: vec3<u32>) {',
          `  let tour = id.x + id.y * ${RANGEE * GROUPE}u;`,
          '  if (f32(tour) >= p[1]) { return; }',
          ...corpsWgsl.map((l) => l.replace(/^ {2}/, '')),
          '}',
          '',
        ].join('\n'),
      };
    }
    case 'msl': {
      const tampons = noyau.listes.map((_, k) => `device float* b${k} [[buffer(${k + 1})]]`);
      return {
        entree: 'principal',
        code: [
          '#include <metal_stdlib>',
          'using namespace metal;',
          ...lecture(d),
          ...lignesFonctions,
          `kernel void principal(device const float* p [[buffer(0)]]${tampons.map((t) => `, ${t}`).join('')}, uint tour [[thread_position_in_grid]]) {`,
          '  if (float(tour) >= p[1]) return;',
          ...corpsTour.map((l) => l.replace(/^ {2}/, '')),
          '}',
          '',
        ].join('\n'),
      };
    }
    case 'glsl': {
      const tampons = noyau.listes.map((_, k) => `layout(std430, binding = ${k + 1}) buffer B${k} { float b${k}[]; };`);
      const lire = noyau.listes.map((_, k) => `float lire${k}(float n, float pos) { int k = int(pos) - 1; return (k < 0 || float(k) >= n) ? 0.0 : b${k}[k]; }`);
      return {
        entree: 'main',
        code: [
          '#version 310 es',
          'precision highp float;',
          `layout(local_size_x = ${GROUPE}) in;`,
          'layout(std430, binding = 0) readonly buffer P { float p[]; };',
          ...tampons,
          ...lire,
          ...lignesFonctions.map((l) => l.replace(/lire\(b(\d+), /g, 'lire$1(')),
          'void main() {',
          `  uint tour = gl_GlobalInvocationID.x + gl_GlobalInvocationID.y * ${RANGEE * GROUPE}u;`,
          '  if (float(tour) >= p[1]) return;',
          ...corpsTour.map((l) => l.replace(/^ {2}/, '').replace(/lire\(b(\d+), /g, 'lire$1(')),
          '}',
          '',
        ].join('\n'),
      };
    }
    case 'js':
      return {
        entree: nom,
        code: [`function ${nom}(p, b) {`, ...lecture(d).map((l) => `  ${l}`), ...lignesFonctions.map((l) => `  ${l}`), '  for (let $t = 0; $t < p[1]; $t++) {', ...corpsTour, '  }', '}'].join('\n'),
      };
    case 'kotlin':
      return {
        entree: nom,
        // Le tour avance au début : « passer au suivant » (continue) ne le saute pas.
        code: [`fun ${nom}(p: FloatArray, b: Array<FloatArray>) {`, ...lecture(d).map((l) => `  ${l}`), ...lignesFonctions.map((l) => `  ${l}`), '  var t = -1', '  while (true) {', '    t++', '    if (t.toFloat() >= p[1]) break', ...corpsTour, '  }', '}'].join('\n'),
      };
    case 'csharp':
      return {
        entree: nom,
        // Une fonction locale de la méthode qui l'emploie ; ses fonctions à elle sont imbriquées.
        code: [`void ${nom}(float[] p, float[][] b)`, '{', ...lecture(d).map((l) => `  ${l.replace(/^static /, '')}`), ...lignesFonctions.map((l) => `  ${l.replace(/^static /, '')}`), '  for (int t = 0; t < p[1]; t++)', '  {', ...corpsTour, '  }', '}'].join('\n'),
      };
    case 'c': {
      // Le C n'a pas de fonctions imbriquées : celles du noyau portent son nom, pour ne pas croiser un autre noyau.
      const propre = (l: string) => l.replace(/\blire\(/g, `${nom}_lire(`).replace(/\bf_(\w+)\(/g, `${nom}_f_$1(`);
      return {
        entree: nom,
        code: [...lecture(d), ...lignesFonctions, `static void ${nom}(const float* p, float** b) {`, '  for (int t = 0; (float)t < p[1]; t++) {', ...corpsTour, '  }', '}'].map(propre).join('\n'),
      };
    }
  }
}

/** Le corps d'un tour de « transformer liste avec f » : sortie[t] = f(entree[t]). */
export function noyauTransformer(fonction: Valeur, fonctions: string[]): { noyau: NoyauRI; corps: Action[]; variable: string } {
  const i: Valeur = { type: 'variable', nom: '$i' };
  const lu: Valeur = { type: 'element', position: i, liste: { type: 'variable', nom: 'entree' } };
  const noyau: NoyauRI = { listes: [{ nom: 'entree', ecrite: false }, { nom: 'sortie', ecrite: true }], scalaires: [], fonctions };
  if (fonction.type === 'fonctionAnonyme') {
    const p = fonction.parametres[0]!;
    return { noyau, variable: '$i', corps: [{ type: 'locale', nom: p.nom, typeValeur: { genre: 'nombre' }, valeur: lu }, { type: 'affectation', nom: 'sortie', position: i, valeur: fonction.corps }] };
  }
  const nomF = fonction.type === 'fonctionNommee' ? fonction.nom : fonction.type === 'variable' ? fonction.nom : '';
  return { noyau: { ...noyau, fonctions: [...new Set([...fonctions, nomF])] }, variable: '$i', corps: [{ type: 'affectation', nom: 'sortie', position: i, valeur: { type: 'appel', nom: nomF, arguments: [lu] } }] };
}

// ─── Les noyaux écrits d'avance : somme et produit de matrices ────────────

/**
 * « somme de l sur la carte graphique » : PARTIELLES sommes, chacune des éléments t, t + PARTIELLES, … ;
 * l'appelant additionne les sommes partielles dans l'ordre, en précision simple. p = [n] ; b0 la liste ; b1 les sommes.
 */
export function noyauSomme(d: Dialecte, nom = 'noyauSomme'): NoyauEcrit {
  const P = PARTIELLES;
  switch (d) {
    case 'wgsl':
      return { entree: 'principal', code: `@group(0) @binding(0) var<storage, read> p: array<f32>;\n@group(0) @binding(1) var<storage, read_write> b0: array<f32>;\n@group(0) @binding(2) var<storage, read_write> b1: array<f32>;\n@compute @workgroup_size(${GROUPE})\nfn principal(@builtin(global_invocation_id) id: vec3<u32>) {\n  let t = id.x;\n  if (t >= ${P}u) { return; }\n  var s: f32 = 0.0;\n  var k = t;\n  loop {\n    if (f32(k) >= p[0]) { break; }\n    s = s + b0[k];\n    k = k + ${P}u;\n  }\n  b1[t] = s;\n}\n` };
    case 'msl':
      return { entree: 'principal', code: `#include <metal_stdlib>\nusing namespace metal;\nkernel void principal(device const float* p [[buffer(0)]], device float* b0 [[buffer(1)]], device float* b1 [[buffer(2)]], uint t [[thread_position_in_grid]]) {\n  if (t >= ${P}u) return;\n  float s = 0.0f;\n  for (uint k = t; float(k) < p[0]; k += ${P}u) s = s + b0[k];\n  b1[t] = s;\n}\n` };
    case 'glsl':
      return { entree: 'main', code: `#version 310 es\nprecision highp float;\nlayout(local_size_x = ${GROUPE}) in;\nlayout(std430, binding = 0) readonly buffer P { float p[]; };\nlayout(std430, binding = 1) buffer B0 { float b0[]; };\nlayout(std430, binding = 2) buffer B1 { float b1[]; };\nvoid main() {\n  uint t = gl_GlobalInvocationID.x;\n  if (t >= ${P}u) return;\n  float s = 0.0;\n  for (uint k = t; float(k) < p[0]; k += ${P}u) s = s + b0[k];\n  b1[t] = s;\n}\n` };
    case 'js':
      return { entree: nom, code: `function ${nom}(p, b) {\n  for (let $t = 0; $t < ${P}; $t++) {\n    let s = 0;\n    for (let k = $t; k < p[0]; k += ${P}) s = Math.fround(s + b[0][k]);\n    b[1][$t] = s;\n  }\n}` };
    case 'kotlin':
      return { entree: nom, code: `fun ${nom}(p: FloatArray, b: Array<FloatArray>) {\n  for (t in 0 until ${P}) {\n    var s = 0f\n    var k = t\n    while (k.toFloat() < p[0]) { s += b[0][k]; k += ${P} }\n    b[1][t] = s\n  }\n}` };
    case 'csharp':
      return { entree: nom, code: `static void ${nom}(float[] p, float[][] b)\n{\n  for (int t = 0; t < ${P}; t++)\n  {\n    float s = 0f;\n    for (int k = t; k < p[0]; k += ${P}) s += b[0][k];\n    b[1][t] = s;\n  }\n}` };
    case 'c':
      return { entree: nom, code: `static void ${nom}(const float* p, float** b) {\n  for (int t = 0; t < ${P}; t++) {\n    float s = 0.0f;\n    for (int k = t; (float)k < p[0]; k += ${P}) s += b[0][k];\n    b[1][t] = s;\n  }\n}` };
  }
}

/**
 * « m fois n sur la carte graphique » : un tour par case du résultat. p = [lignes, colonnes, communs] ;
 * b0 = m à plat, b1 = n à plat, b2 = le résultat à plat (lignes × colonnes).
 */
export function noyauProduitMatrices(d: Dialecte, nom = 'noyauProduit'): NoyauEcrit {
  switch (d) {
    case 'wgsl':
      return { entree: 'principal', code: `@group(0) @binding(0) var<storage, read> p: array<f32>;\n@group(0) @binding(1) var<storage, read_write> b0: array<f32>;\n@group(0) @binding(2) var<storage, read_write> b1: array<f32>;\n@group(0) @binding(3) var<storage, read_write> b2: array<f32>;\n@compute @workgroup_size(${GROUPE})\nfn principal(@builtin(global_invocation_id) id: vec3<u32>) {\n  let t = id.x + id.y * ${RANGEE * GROUPE}u;\n  let lignes = u32(p[0]);\n  let colonnes = u32(p[1]);\n  let communs = u32(p[2]);\n  if (t >= lignes * colonnes) { return; }\n  let l = t / colonnes;\n  let c = t % colonnes;\n  var s: f32 = 0.0;\n  for (var k = 0u; k < communs; k = k + 1u) { s = s + b0[l * communs + k] * b1[k * colonnes + c]; }\n  b2[t] = s;\n}\n` };
    case 'msl':
      return { entree: 'principal', code: `#include <metal_stdlib>\nusing namespace metal;\nkernel void principal(device const float* p [[buffer(0)]], device float* b0 [[buffer(1)]], device float* b1 [[buffer(2)]], device float* b2 [[buffer(3)]], uint t [[thread_position_in_grid]]) {\n  uint lignes = uint(p[0]), colonnes = uint(p[1]), communs = uint(p[2]);\n  if (t >= lignes * colonnes) return;\n  uint l = t / colonnes, c = t % colonnes;\n  float s = 0.0f;\n  for (uint k = 0; k < communs; k++) s = s + b0[l * communs + k] * b1[k * colonnes + c];\n  b2[t] = s;\n}\n` };
    case 'glsl':
      return { entree: 'main', code: `#version 310 es\nprecision highp float;\nlayout(local_size_x = ${GROUPE}) in;\nlayout(std430, binding = 0) readonly buffer P { float p[]; };\nlayout(std430, binding = 1) buffer B0 { float b0[]; };\nlayout(std430, binding = 2) buffer B1 { float b1[]; };\nlayout(std430, binding = 3) buffer B2 { float b2[]; };\nvoid main() {\n  uint t = gl_GlobalInvocationID.x + gl_GlobalInvocationID.y * ${RANGEE * GROUPE}u;\n  uint lignes = uint(p[0]), colonnes = uint(p[1]), communs = uint(p[2]);\n  if (t >= lignes * colonnes) return;\n  uint l = t / colonnes, c = t % colonnes;\n  float s = 0.0;\n  for (uint k = 0u; k < communs; k++) s = s + b0[l * communs + k] * b1[k * colonnes + c];\n  b2[t] = s;\n}\n` };
    case 'js':
      return { entree: nom, code: `function ${nom}(p, b) {\n  const [lignes, colonnes, communs] = p;\n  for (let $t = 0; $t < lignes * colonnes; $t++) {\n    const l = Math.floor($t / colonnes), c = $t % colonnes;\n    let s = 0;\n    for (let k = 0; k < communs; k++) s = Math.fround(s + Math.fround(b[0][l * communs + k] * b[1][k * colonnes + c]));\n    b[2][$t] = s;\n  }\n}` };
    case 'kotlin':
      return { entree: nom, code: `fun ${nom}(p: FloatArray, b: Array<FloatArray>) {\n  val lignes = p[0].toInt(); val colonnes = p[1].toInt(); val communs = p[2].toInt()\n  for (t in 0 until lignes * colonnes) {\n    val l = t / colonnes; val c = t % colonnes\n    var s = 0f\n    for (k in 0 until communs) s += b[0][l * communs + k] * b[1][k * colonnes + c]\n    b[2][t] = s\n  }\n}` };
    case 'csharp':
      return { entree: nom, code: `static void ${nom}(float[] p, float[][] b)\n{\n  int lignes = (int)p[0], colonnes = (int)p[1], communs = (int)p[2];\n  for (int t = 0; t < lignes * colonnes; t++)\n  {\n    int l = t / colonnes, c = t % colonnes;\n    float s = 0f;\n    for (int k = 0; k < communs; k++) s += b[0][l * communs + k] * b[1][k * colonnes + c];\n    b[2][t] = s;\n  }\n}` };
    case 'c':
      return { entree: nom, code: `static void ${nom}(const float* p, float** b) {\n  int lignes = (int)p[0], colonnes = (int)p[1], communs = (int)p[2];\n  for (int t = 0; t < lignes * colonnes; t++) {\n    int l = t / colonnes, c = t % colonnes;\n    float s = 0.0f;\n    for (int k = 0; k < communs; k++) s += b[0][l * communs + k] * b[1][k * colonnes + c];\n    b[2][t] = s;\n  }\n}` };
  }
}
