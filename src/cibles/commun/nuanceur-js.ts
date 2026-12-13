/**
 * Le sous-ensemble de WGSL des nuanceurs (`nuanceurs.ts`), traduit en JavaScript : le même calcul que celui de la
 * carte graphique, exécuté sur le processeur. Il sert à la compilation (la lumière indirecte du rendu réaliste est cuite
 * avec le ciel tel que le nuanceur le dessine) et aux essais (une fonction écrite une fois est vérifiée en
 * l'exécutant).
 *
 * Ce qui est lu : `fn nom(p: f32, q: vec3f) -> vec3f { … }`, `let` et `var` typés, l'affectation (`=`, `+=`, `-=`,
 * `*=`, `/=`, aussi sur une composante : `v.x = …`), `if` / `else`, `for`, `while`, `loop`, `break`, `continue`,
 * `return`, les opérateurs (`+ - * / %`, comparaisons, `&& || !`), les constructeurs `vec2f`, `vec3f`, `vec4f`,
 * `mat4x4f`, les conversions `f32`, `i32`, `u32`, les composantes (`.x`, `.rgb`, `.xy`…), l'indice d'un tableau
 * (`t[i]`), et les fonctions communes. Un vecteur est un tableau de nombres, une matrice un tableau de colonnes ;
 * aucune valeur n'est modifiée en place (les vecteurs sont des valeurs, comme sur la carte).
 *
 * Module pur, sans dépendance.
 */

type Jeton = { t: 'nom' | 'nombre' | 'symbole'; v: string };

function decouper(source: string): Jeton[] {
  const jetons: Jeton[] = [];
  const s = source.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const symboles = ['->', '&&', '||', '==', '!=', '<=', '>=', '+=', '-=', '*=', '/=', '+', '-', '*', '/', '%', '<', '>', '=', '!', '(', ')', '{', '}', '[', ']', ',', ';', ':', '.'];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) { i++; continue; }
    if (/[A-Za-z_]/.test(c)) {
      let j = i + 1;
      while (j < s.length && /[A-Za-z0-9_]/.test(s[j]!)) j++;
      jetons.push({ t: 'nom', v: s.slice(i, j) });
      i = j;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(s[i + 1] ?? ''))) {
      const m = /^(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?[fiu]?/.exec(s.slice(i))!;
      jetons.push({ t: 'nombre', v: m[0] });
      i += m[0].length;
      continue;
    }
    const sym = symboles.find((x) => s.startsWith(x, i));
    if (!sym) throw new Error(`nuanceur en JavaScript : caractère inattendu « ${c} »`);
    jetons.push({ t: 'symbole', v: sym });
    i += sym.length;
  }
  return jetons;
}

/** Les fonctions communes, composante par composante pour un vecteur. */
const COMPOSANTE = ['abs', 'floor', 'ceil', 'fract', 'sqrt', 'sin', 'cos', 'tan', 'exp', 'exp2', 'log', 'log2', 'sign', 'round', 'trunc', 'asin', 'acos', 'atan', 'inverseSqrt', 'saturate', 'degrees', 'radians'];

/** Le code JavaScript des aides, partagé par toutes les fonctions traduites. */
export const AIDES_NUANCEUR_JS = String.raw`
const _v = (a) => Array.isArray(a);
const _map2 = (a, b, f) => {
  if (_v(a) && _v(a[0])) return a.map((c, i) => _map2(c, _v(b) && _v(b[0]) ? b[i] : b, f));
  if (_v(b) && _v(b[0])) return b.map((c) => _map2(a, c, f));
  if (_v(a)) return _v(b) ? a.map((x, i) => f(x, b[i])) : a.map((x) => f(x, b));
  return _v(b) ? b.map((y) => f(a, y)) : f(a, b);
};
const _map1 = (a, f) => (_v(a) ? a.map((x) => _map1(x, f)) : f(a));
const _add = (a, b) => _map2(a, b, (x, y) => x + y);
const _sub = (a, b) => _map2(a, b, (x, y) => x - y);
const _mul = (a, b) => {
  // matrice × vecteur (colonnes), sinon composante par composante.
  if (_v(a) && _v(a[0]) && _v(b) && !_v(b[0])) return _mulMat(a, b);
  return _map2(a, b, (x, y) => x * y);
};
const _div = (a, b) => _map2(a, b, (x, y) => x / y);
const _divi = (a, b) => _map2(a, b, (x, y) => Math.trunc(x / y));
const _mod = (a, b) => _map2(a, b, (x, y) => x % y);
const _neg = (a) => _map1(a, (x) => -x);
const _mulMat = (m, v) => m[0].map((_, l) => m.reduce((s, col, c) => s + col[l] * v[c], 0));
const _vec = (n, args) => {
  const r = [];
  for (const a of args) { if (_v(a)) r.push(...a); else r.push(a); }
  if (r.length === 1) return new Array(n).fill(r[0]);
  return r.slice(0, n);
};
const _IDX = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 };
const _sw = (v, s) => (s.length === 1 ? v[_IDX[s]] : Array.from(s, (c) => v[_IDX[c]]));
const _avec = (v, s, val) => { const r = v.slice(); if (s.length === 1) r[_IDX[s]] = val; else Array.from(s).forEach((c, i) => { r[_IDX[c]] = _v(val) ? val[i] : val; }); return r; };
const _avecIdx = (t, i, val) => { const r = t.slice(); r[i] = val; return r; };
const _dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const _length = (a) => (_v(a) ? Math.sqrt(_dot(a, a)) : Math.abs(a));
const _clamp = (x, lo, hi) => _map2(_map2(x, lo, Math.max), hi, Math.min);
const _mix = (a, b, t) => _add(a, _mul(_sub(b, a), t));
const _F = {
  dot: _dot,
  length: _length,
  distance: (a, b) => _length(_sub(a, b)),
  normalize: (a) => { const l = _length(a); return a.map((x) => x / l); },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  reflect: (i, n) => _sub(i, _mul(n, 2 * _dot(n, i))),
  max: (a, b) => _map2(a, b, Math.max),
  min: (a, b) => _map2(a, b, Math.min),
  clamp: _clamp,
  mix: _mix,
  pow: (a, b) => _map2(a, b, Math.pow),
  step: (e, x) => _map2(e, x, (ee, xx) => (xx < ee ? 0 : 1)),
  smoothstep: (e0, e1, x) => _map2(_map2(x, e0, (xx, a) => [xx, a]), e1, (p, b) => { const t = Math.min(1, Math.max(0, (p[0] - p[1]) / (b - p[1]))); return t * t * (3 - 2 * t); }),
  atan2: (y, x) => _map2(y, x, Math.atan2),
  select: (f, t, c) => (c ? t : f),
  mulMat4: (m, v) => _mulMat(m, v),
  abs: (a) => _map1(a, Math.abs), floor: (a) => _map1(a, Math.floor), ceil: (a) => _map1(a, Math.ceil),
  fract: (a) => _map1(a, (x) => x - Math.floor(x)), sqrt: (a) => _map1(a, Math.sqrt), sin: (a) => _map1(a, Math.sin),
  cos: (a) => _map1(a, Math.cos), tan: (a) => _map1(a, Math.tan), exp: (a) => _map1(a, Math.exp),
  exp2: (a) => _map1(a, (x) => Math.pow(2, x)), log: (a) => _map1(a, Math.log), log2: (a) => _map1(a, Math.log2),
  sign: (a) => _map1(a, Math.sign), round: (a) => _map1(a, Math.round), trunc: (a) => _map1(a, Math.trunc),
  asin: (a) => _map1(a, Math.asin), acos: (a) => _map1(a, Math.acos), atan: (a) => _map1(a, Math.atan),
  inverseSqrt: (a) => _map1(a, (x) => 1 / Math.sqrt(x)), saturate: (a) => _clamp(a, 0, 1),
  degrees: (a) => _map1(a, (x) => (x * 180) / Math.PI), radians: (a) => _map1(a, (x) => (x * Math.PI) / 180),
};
`;

type Genre = 'f' | 'i' | 'v' | 'm' | 'b' | '?';

const genreDuType = (t: string): Genre => {
  if (t === 'f32') return 'f';
  if (t === 'i32' || t === 'u32') return 'i';
  if (t === 'bool') return 'b';
  if (/^vec[234]/.test(t)) return 'v';
  if (/^mat/.test(t)) return 'm';
  if (/^array/.test(t)) return '?';
  return '?';
};

interface Expr {
  code: string;
  genre: Genre;
}

class Traducteur {
  private i = 0;
  private portees: Map<string, Genre>[] = [];
  private retours = new Map<string, Genre>();
  constructor(private readonly j: Jeton[]) {}

  private voir(n = 0): Jeton | undefined {
    return this.j[this.i + n];
  }
  private est(v: string, n = 0): boolean {
    return this.voir(n)?.v === v;
  }
  private prendre(v?: string): Jeton {
    const t = this.j[this.i];
    if (!t || (v !== undefined && t.v !== v)) throw new Error(`nuanceur en JavaScript : « ${v} » attendu, « ${t?.v ?? 'fin'} » trouvé`);
    this.i++;
    return t;
  }
  private type(): string {
    let t = this.prendre().v;
    if (this.est('<')) {
      // array<i32, 32>, vec3<f32>
      let profondeur = 0;
      do {
        const x = this.prendre().v;
        if (x === '<') profondeur++;
        if (x === '>') profondeur--;
        t += x;
      } while (profondeur > 0);
    }
    return t;
  }
  private genreDe(nom: string): Genre {
    for (let k = this.portees.length - 1; k >= 0; k--) {
      const g = this.portees[k]!.get(nom);
      if (g) return g;
    }
    return '?';
  }

  module(): string {
    const fonctions: string[] = [];
    const noms: string[] = [];
    while (this.i < this.j.length) {
      this.prendre('fn');
      const nom = this.prendre().v;
      this.prendre('(');
      const params: string[] = [];
      const portee = new Map<string, Genre>();
      while (!this.est(')')) {
        const p = this.prendre().v;
        this.prendre(':');
        portee.set(p, genreDuType(this.type()));
        params.push(p);
        if (this.est(',')) this.prendre(',');
      }
      this.prendre(')');
      let retour: Genre = '?';
      if (this.est('->')) {
        this.prendre('->');
        retour = genreDuType(this.type());
      }
      this.retours.set(nom, retour);
      this.portees = [portee];
      const corps = this.bloc();
      fonctions.push(`function ${nom}(${params.join(', ')}) ${corps}`);
      noms.push(nom);
    }
    return `${fonctions.join('\n')}\nreturn { ${noms.join(', ')} };`;
  }

  private bloc(): string {
    this.prendre('{');
    this.portees.push(new Map());
    const lignes: string[] = [];
    while (!this.est('}')) lignes.push(this.instruction());
    this.prendre('}');
    this.portees.pop();
    return `{\n${lignes.join('\n')}\n}`;
  }

  private instruction(): string {
    const t = this.voir()!;
    if (t.v === '{') return this.bloc();
    if (t.v === 'let' || t.v === 'var' || t.v === 'const') {
      this.prendre();
      const nom = this.prendre().v;
      let genre: Genre = '?';
      if (this.est(':')) {
        this.prendre(':');
        const type = this.type();
        genre = genreDuType(type);
        const tableau = /^array<\w+,(\d+)>$/.exec(type);
        if (tableau && !this.est('=')) {
          this.prendre(';');
          this.portees[this.portees.length - 1]!.set(nom, '?');
          return `let ${nom} = new Array(${tableau[1]}).fill(0);`;
        }
      }
      if (!this.est('=')) {
        this.prendre(';');
        this.portees[this.portees.length - 1]!.set(nom, genre);
        return `let ${nom} = ${genre === 'v' ? '[0, 0, 0, 0]' : '0'};`;
      }
      this.prendre('=');
      const e = this.expression();
      this.prendre(';');
      this.portees[this.portees.length - 1]!.set(nom, genre === '?' ? e.genre : genre);
      return `let ${nom} = ${e.code};`;
    }
    if (t.v === 'return') {
      this.prendre();
      if (this.est(';')) { this.prendre(';'); return 'return;'; }
      const e = this.expression();
      this.prendre(';');
      return `return ${e.code};`;
    }
    if (t.v === 'if') {
      this.prendre();
      const c = this.expression();
      let code = `if (${c.code}) ${this.bloc()}`;
      if (this.est('else')) {
        this.prendre();
        code += this.est('if') ? ` else ${this.instruction()}` : ` else ${this.bloc()}`;
      }
      return code;
    }
    if (t.v === 'while') {
      this.prendre();
      const c = this.expression();
      return `while (${c.code}) ${this.bloc()}`;
    }
    if (t.v === 'loop') {
      this.prendre();
      return `for (;;) ${this.bloc()}`;
    }
    if (t.v === 'break' || t.v === 'continue') {
      this.prendre();
      this.prendre(';');
      return `${t.v};`;
    }
    if (t.v === 'for') {
      this.prendre();
      this.prendre('(');
      this.portees.push(new Map());
      const init = this.instruction().replace(/;$/, '');
      const cond = this.expression();
      this.prendre(';');
      const pas = this.affectation(')');
      this.prendre(')');
      const corps = this.bloc();
      this.portees.pop();
      return `for (${init}; ${cond.code}; ${pas}) ${corps}`;
    }
    const code = this.affectation(';');
    this.prendre(';');
    return `${code};`;
  }

  /** `x = e`, `x.y += e`, `t[i] = e`, ou un appel seul. */
  private affectation(fin: string): string {
    const debut = this.i;
    const nom = this.prendre().v;
    let cible: { genre: 'simple' } | { genre: 'composante'; s: string } | { genre: 'indice'; i: string } = { genre: 'simple' };
    if (this.est('.')) {
      this.prendre('.');
      cible = { genre: 'composante', s: this.prendre().v };
    } else if (this.est('[')) {
      this.prendre('[');
      const i = this.expression();
      this.prendre(']');
      cible = { genre: 'indice', i: i.code };
    }
    const op = this.voir()?.v;
    if (op !== '=' && op !== '+=' && op !== '-=' && op !== '*=' && op !== '/=') {
      this.i = debut;
      const e = this.expression();
      if (this.voir()?.v !== fin) throw new Error('nuanceur en JavaScript : instruction inattendue');
      return e.code;
    }
    this.prendre();
    const e = this.expression();
    const actuel = cible.genre === 'simple' ? nom : cible.genre === 'composante' ? `_sw(${nom}, '${cible.s}')` : `${nom}[${cible.i}]`;
    const g = this.genreDe(nom);
    const valeur =
      op === '=' ? e.code
      : op === '+=' ? `_add(${actuel}, ${e.code})`
      : op === '-=' ? `_sub(${actuel}, ${e.code})`
      : op === '*=' ? `_mul(${actuel}, ${e.code})`
      : g === 'i' && e.genre === 'i' ? `_divi(${actuel}, ${e.code})` : `_div(${actuel}, ${e.code})`;
    if (cible.genre === 'simple') return `${nom} = ${valeur}`;
    if (cible.genre === 'composante') return `${nom} = _avec(${nom}, '${cible.s}', ${valeur})`;
    return `${nom} = _avecIdx(${nom}, ${cible.i}, ${valeur})`;
  }

  private expression(): Expr {
    return this.ou();
  }
  private binaire(suivant: () => Expr, ops: string[], faire: (op: string, a: Expr, b: Expr) => Expr): Expr {
    let a = suivant();
    while (this.voir()?.t === 'symbole' && ops.includes(this.voir()!.v)) {
      const op = this.prendre().v;
      const b = suivant();
      a = faire(op, a, b);
    }
    return a;
  }
  private ou(): Expr {
    return this.binaire(() => this.et(), ['||'], (op, a, b) => ({ code: `(${a.code} || ${b.code})`, genre: 'b' }));
  }
  private et(): Expr {
    return this.binaire(() => this.comparaison(), ['&&'], (op, a, b) => ({ code: `(${a.code} && ${b.code})`, genre: 'b' }));
  }
  private comparaison(): Expr {
    return this.binaire(() => this.somme(), ['==', '!=', '<', '>', '<=', '>='], (op, a, b) => ({ code: `(${a.code} ${op === '==' ? '===' : op === '!=' ? '!==' : op} ${b.code})`, genre: 'b' }));
  }
  private somme(): Expr {
    return this.binaire(() => this.produit(), ['+', '-'], (op, a, b) => ({ code: `${op === '+' ? '_add' : '_sub'}(${a.code}, ${b.code})`, genre: fusion(a.genre, b.genre) }));
  }
  private produit(): Expr {
    return this.binaire(() => this.unaire(), ['*', '/', '%'], (op, a, b) => {
      const genre = op === '*' && a.genre === 'm' && b.genre === 'v' ? 'v' : fusion(a.genre, b.genre);
      if (op === '*') return { code: `_mul(${a.code}, ${b.code})`, genre };
      if (op === '%') return { code: `_mod(${a.code}, ${b.code})`, genre };
      return { code: a.genre === 'i' && b.genre === 'i' ? `_divi(${a.code}, ${b.code})` : `_div(${a.code}, ${b.code})`, genre };
    });
  }
  private unaire(): Expr {
    if (this.est('-')) {
      this.prendre();
      const e = this.unaire();
      return { code: `_neg(${e.code})`, genre: e.genre };
    }
    if (this.est('!')) {
      this.prendre();
      const e = this.unaire();
      return { code: `(!${e.code})`, genre: 'b' };
    }
    return this.suffixe();
  }
  private suffixe(): Expr {
    let e = this.premier();
    for (;;) {
      if (this.est('.')) {
        this.prendre('.');
        const s = this.prendre().v;
        e = { code: `_sw(${e.code}, '${s}')`, genre: s.length === 1 ? 'f' : 'v' };
      } else if (this.est('[')) {
        this.prendre('[');
        const i = this.expression();
        this.prendre(']');
        e = { code: `${e.code}[${i.code}]`, genre: e.genre === 'm' ? 'v' : e.genre === 'v' ? 'f' : '?' };
      } else return e;
    }
  }
  private premier(): Expr {
    const t = this.prendre();
    if (t.t === 'nombre') {
      const brut = t.v.replace(/[fiu]$/, '');
      const entier = !/[.eE]/.test(brut) && !t.v.endsWith('f');
      return { code: String(Number(brut)), genre: entier ? 'i' : 'f' };
    }
    if (t.v === '(') {
      const e = this.expression();
      this.prendre(')');
      return { code: `(${e.code})`, genre: e.genre };
    }
    if (t.v === 'true' || t.v === 'false') return { code: t.v, genre: 'b' };
    if (t.t !== 'nom') throw new Error(`nuanceur en JavaScript : « ${t.v} » inattendu`);
    let nom = t.v;
    if (this.est('<') && /^(vec[234]|mat\dx\d)$/.test(nom)) {
      // vec3<f32>(…)
      this.prendre('<');
      nom += `<${this.prendre().v}>`;
      this.prendre('>');
    }
    if (!this.est('(')) return { code: nom, genre: this.genreDe(nom) };
    this.prendre('(');
    const args: Expr[] = [];
    while (!this.est(')')) {
      args.push(this.expression());
      if (this.est(',')) this.prendre(',');
    }
    this.prendre(')');
    const liste = args.map((a) => a.code).join(', ');
    const vec = /^vec([234])(?:f|i|u|<\w+>)?$/.exec(nom);
    if (vec) return { code: `_vec(${vec[1]}, [${liste}])`, genre: 'v' };
    if (/^mat4x4/.test(nom)) return { code: args.length === 4 ? `[${liste}]` : `[[${liste}]]`, genre: 'm' };
    if (nom === 'f32') return { code: `(+${args[0]!.code})`, genre: 'f' };
    if (nom === 'i32' || nom === 'u32') return { code: `Math.trunc(${args[0]!.code})`, genre: 'i' };
    if (this.retours.has(nom)) return { code: `${nom}(${liste})`, genre: this.retours.get(nom)! };
    if (nom === 'dot' || nom === 'length' || nom === 'distance') return { code: `_F.${nom}(${liste})`, genre: 'f' };
    if (COMPOSANTE.includes(nom) || nom in FONCTIONS_CONNUES) return { code: `_F.${nom}(${liste})`, genre: args[0]?.genre === 'i' ? 'f' : args[0]?.genre ?? '?' };
    // Une fonction définie plus bas dans la source.
    return { code: `${nom}(${liste})`, genre: '?' };
  }
}

const FONCTIONS_CONNUES: Record<string, true> = { normalize: true, cross: true, reflect: true, max: true, min: true, clamp: true, mix: true, pow: true, step: true, smoothstep: true, atan2: true, select: true, mulMat4: true };

function fusion(a: Genre, b: Genre): Genre {
  if (a === 'm' || b === 'm') return 'm';
  if (a === 'v' || b === 'v') return 'v';
  if (a === 'f' || b === 'f') return 'f';
  if (a === 'i' && b === 'i') return 'i';
  return '?';
}

/** Le corps JavaScript d'un module qui rend l'objet des fonctions de `source` (les aides comprises). */
export function codeNuanceurJs(source: string): string {
  return `${AIDES_NUANCEUR_JS}\n${new Traducteur(decouper(source)).module()}`;
}

/** Les fonctions de `source`, prêtes à appeler (un vecteur est un tableau de nombres). */
export function nuanceurEnJs<T = Record<string, (...args: unknown[]) => unknown>>(source: string, portes: Record<string, (...args: never[]) => unknown> = {}): T {
  // Les « portes » : les fonctions que la source appelle sans les définir (accès aux tampons), écrites en JavaScript.
  const noms = Object.keys(portes).filter((n) => /^[A-Za-z_]\w*$/.test(n));
  return new Function('_P', `const { ${noms.join(', ')} } = _P;\n${codeNuanceurJs(source)}`)(portes) as T;
}
