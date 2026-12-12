/**
 * Calcul symbolique exact (Zone 7, étape Y6) pour les cibles web (`--cible web`) et bureau (`--cible linux`) :
 * - `SYMBOLIQUE_EVAL_AST_JS` : évaluateur d'AST mathématique pur JS (sans `eval` ni `new Function`, 100 % CSP-safe)
 *   utilisé par `en fonction de x de f` pour fournir une fonction synchrone `(x) => number` compatible avec
 *   `transformer ... avec`, `graphique` et `resoudre equation differentielle` (Z2).
 * - `SYMBOLIQUE_TRAVAILLEUR_CORPS_JS` : exécuteur de requêtes SymEngine WASM partagé entre le Web Worker navigateur
 *   et les `worker_threads` du serveur produit.
 * - `SYMBOLIQUE_WEB_JS` → `src/humalis/symbolique.js` : façade asynchrone (Web Worker dédié, délai borné 5 s par
 *   défaut, terminaison et redémarrage propre du Worker en cas de dépassement).
 * - `TRAVAILLEUR_SYMBOLIQUE_WEB_JS` → `public/humalis/symbolique/travailleur.js` : charge localement
 *   `./humalis-symbolique.mjs` et `./humalis-symbolique.wasm` (jamais un CDN).
 */
import { ERREUR_EVALUATION_BRUTE, ERREUR_EVALUATION_REELLE } from './symbolique-meta.js';

export const SYMBOLIQUE_EVAL_AST_JS = `
function compilerFonctionSymboliqueHumalis(source, parametres, ligne) {
  const indexParam = new Map();
  for (let i = 0; i < parametres.length; i++) indexParam.set(parametres[i], i);
  let pos = 0;
  let prof = 0;
  const sauter = () => { while (pos < source.length && /\\s/.test(source[pos])) pos++; };
  const cur = () => { sauter(); return pos < source.length ? source[pos] : ''; };
  const estDebId = (c) => c !== '' && (/[A-Za-z_]/.test(c) || c.charCodeAt(0) >= 0x80);
  const estSuiteId = (c) => c !== '' && (/[A-Za-z0-9_]/.test(c) || c.charCodeAt(0) >= 0x80);

  function parseExpr() {
    let g = parseTerme();
    for (;;) {
      const c = cur();
      if (c === '+' || c === '-') {
        pos++;
        const d = parseTerme();
        g = { k: 'bin', op: c, g, d };
      } else break;
    }
    return g;
  }

  function parseTerme() {
    let g = parseUnaire();
    for (;;) {
      const c = cur();
      if (c === '*' || c === '/') {
        pos++;
        const d = parseUnaire();
        g = { k: 'bin', op: c, g, d };
      } else break;
    }
    return g;
  }

  function parseUnaire() {
    const c = cur();
    if (c === '+') { pos++; return parseUnaire(); }
    if (c === '-') {
      pos++;
      if (++prof > 128) throw new Error('formule trop imbriquée dans « en fonction de » (ligne ' + ligne + ').');
      const a = parseUnaire();
      prof--;
      return { k: 'neg', a };
    }
    return parsePuiss();
  }

  function parsePuiss() {
    const b = parsePrim();
    if (cur() === '^') {
      pos++;
      if (++prof > 128) throw new Error('formule trop imbriquée dans « en fonction de » (ligne ' + ligne + ').');
      const e = parseUnaire();
      prof--;
      return { k: 'bin', op: '^', g: b, d: e };
    }
    return b;
  }

  function parsePrim() {
    sauter();
    const c = source[pos] || '';
    if (c === '(') {
      pos++;
      if (++prof > 128) throw new Error('formule trop imbriquée dans « en fonction de » (ligne ' + ligne + ').');
      const r = parseExpr();
      prof--;
      if (cur() !== ')') throw new Error('parenthèse fermante manquante dans « en fonction de » (ligne ' + ligne + ').');
      pos++;
      return r;
    }
    if (/[0-9.]/.test(c)) {
      const deb = pos;
      while (pos < source.length && /[0-9.]/.test(source[pos])) pos++;
      if (pos < source.length && (source[pos] === 'e' || source[pos] === 'E')) {
        const next = source[pos + 1] || '';
        if (/[0-9+-]/.test(next)) {
          pos++;
          if (source[pos] === '+' || source[pos] === '-') pos++;
          while (pos < source.length && /[0-9]/.test(source[pos])) pos++;
        }
      }
      const val = Number(source.slice(deb, pos));
      return { k: 'num', v: val };
    }
    if (estDebId(c)) {
      const deb = pos;
      while (pos < source.length && estSuiteId(source[pos])) pos++;
      const nom = source.slice(deb, pos);
      if (cur() === '(') {
        pos++;
        if (++prof > 128) throw new Error('formule trop imbriquée dans « en fonction de » (ligne ' + ligne + ').');
        const a = parseExpr();
        prof--;
        if (cur() !== ')') throw new Error('parenthèse fermante manquante dans « en fonction de » (ligne ' + ligne + ').');
        pos++;
        return { k: 'fn', nom, a };
      }
      if (nom === 'pi') return { k: 'num', v: Math.PI };
      if (nom === 'e' || nom === 'E') return { k: 'num', v: Math.E };
      if (nom === 'infini') return { k: 'num', v: Infinity };
      if (indexParam.has(nom)) return { k: 'param', i: indexParam.get(nom) };
      throw new Error('symbole inconnu « ' + nom + ' » dans « en fonction de » (ligne ' + ligne + ').');
    }
    throw new Error('caractère inattendu « ' + c + ' » dans « en fonction de » (ligne ' + ligne + ').');
  }

  const racine = parseExpr();

  function evalNoeud(n, args) {
    switch (n.k) {
      case 'num': return n.v;
      case 'param': return args[n.i];
      case 'neg': return -evalNoeud(n.a, args);
      case 'bin': {
        const a = evalNoeud(n.g, args);
        const b = evalNoeud(n.d, args);
        if (n.op === '+') return a + b;
        if (n.op === '-') return a - b;
        if (n.op === '*') return a * b;
        if (n.op === '/') {
          if (b === 0) throw new Error('division par zéro lors de l’évaluation numérique (ligne ' + ligne + ').');
          return a / b;
        }
        return Math.pow(a, b);
      }
      case 'fn': {
        const v = evalNoeud(n.a, args);
        switch (n.nom) {
          case 'sin': return Math.sin(v);
          case 'cos': return Math.cos(v);
          case 'tan': return Math.tan(v);
          case 'exp': return Math.exp(v);
          case 'ln':
          case 'log':
            if (v <= 0) throw new Error('logarithme hors du domaine réel (ligne ' + ligne + ').');
            return Math.log(v);
          case 'sqrt':
          case 'racine':
            if (v < 0) throw new Error('racine carrée d’un nombre négatif hors du domaine réel (ligne ' + ligne + ').');
            return Math.sqrt(v);
          case 'abs':
          case 'Abs':
            return Math.abs(v);
          case 'atan': return Math.atan(v);
          case 'asin':
            if (v < -1 || v > 1) throw new Error('arcsinus hors du domaine réel [-1, 1] (ligne ' + ligne + ').');
            return Math.asin(v);
          case 'acos':
            if (v < -1 || v > 1) throw new Error('arccosinus hors du domaine réel [-1, 1] (ligne ' + ligne + ').');
            return Math.acos(v);
          default:
            throw new Error('fonction inconnue « ' + n.nom + ' » dans « en fonction de » (ligne ' + ligne + ').');
        }
      }
    }
    return NaN;
  }

  const arite = parametres.length;
  return function(...args) {
    if (args.length !== arite) {
      throw new Error('la fonction numérique attend ' + arite + (arite > 1 ? ' nombres' : ' nombre') + ' (reçu ' + args.length + ', ligne ' + ligne + ').');
    }
    const nums = new Array(arite);
    for (let i = 0; i < arite; i++) {
      const v = Number(args[i]);
      if (!Number.isFinite(v)) {
        throw new Error('un argument numérique fini est attendu pour évaluer la fonction (ligne ' + ligne + ').');
      }
      nums[i] = v;
    }
    const res = evalNoeud(racine, nums);
    if (Number.isNaN(res)) {
      throw new Error('la formule n’a pas de valeur numérique réelle définie en ce point (ligne ' + ligne + ').');
    }
    return Object.is(res, -0) ? 0 : res;
  };
}
`;

export const SYMBOLIQUE_TRAVAILLEUR_CORPS_JS = `
function __symErreurWorker(mod) {
  const message = mod.UTF8ToString(mod._hs_derniere_erreur());
  const brut = message === ${JSON.stringify(ERREUR_EVALUATION_BRUTE)} ? ${JSON.stringify(ERREUR_EVALUATION_REELLE)} : message;
  return new Error(brut || 'erreur de calcul symbolique.');
}

function __symAllocChaine(mod, s) {
  const str = String(s);
  if (str.includes('\\0')) throw new Error('la formule contient un caractère nul (U+0000) : elle est refusée, seul son début serait lu.');
  const len = mod.lengthBytesUTF8(str) + 1;
  const ptr = mod._malloc(len);
  mod.stringToUTF8(str, ptr, len);
  return ptr;
}

function __symLireTexteEtLiberer(mod, ptr) {
  if (!ptr) throw __symErreurWorker(mod);
  const texte = mod.UTF8ToString(ptr);
  mod._hs_liberer_texte(ptr);
  return texte;
}

function __symEnTextePtr(mod, ptr) {
  return __symLireTexteEtLiberer(mod, mod._hs_en_texte(ptr));
}

function executerRequeteSymboliqueHumalis(mod, req) {
  const alloues = [];
  const garder = (ptr) => {
    if (!ptr) throw __symErreurWorker(mod);
    alloues.push(ptr);
    return ptr;
  };

  const reconstruire = (arg) => {
    if (!arg || typeof arg !== 'object') {
      throw new Error('argument de formule invalide.');
    }
    if (arg.k === 'sym') {
      const p = __symAllocChaine(mod, arg.texte);
      const r = mod._hs_symbole(p);
      mod._free(p);
      return garder(r);
    }
    if (arg.k === 'dec') {
      const p = __symAllocChaine(mod, arg.texte);
      const r = mod._hs_decimal_texte(p);
      mod._free(p);
      return garder(r);
    }
    if (arg.k === 'num') {
      return garder(mod._hs_nombre_double(arg.valeur));
    }
    if (arg.k === 'const') {
      const code = arg.genre === 'pi' ? 1 : arg.genre === 'e' ? 2 : arg.genre === 'infini' ? 3 : 4;
      return garder(mod._hs_constante(code));
    }
    if (arg.k === 'form') {
      const p = __symAllocChaine(mod, arg.texte);
      const r = mod._hs_lire_formule(p);
      mod._free(p);
      return garder(r);
    }
    throw new Error('forme d’argument symbolique inconnue.');
  };

  mod._hs_fixer_delai_ms(req.delaiMs || 5000);
  try {
    switch (req.op) {
      case 'symbole': {
        const ptr = reconstruire({ k: 'sym', texte: req.nom });
        return { texte: __symEnTextePtr(mod, ptr), estSymbole: true };
      }
      case 'constante': {
        const ptr = reconstruire({ k: 'const', genre: req.genre });
        return { texte: __symEnTextePtr(mod, ptr) };
      }
      case 'decimal': {
        const ptr = reconstruire({ k: 'dec', texte: req.ecriture });
        return { texte: __symEnTextePtr(mod, ptr) };
      }
      case 'depuisValeur': {
        const ptr = reconstruire(req.valeur);
        return { texte: __symEnTextePtr(mod, ptr), estSymbole: req.valeur.k === 'sym' };
      }
      case 'oppose': {
        const a = reconstruire(req.a);
        const r = garder(mod._hs_oppose(a));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'binaire': {
        const a = reconstruire(req.g);
        const b = reconstruire(req.d);
        let r = 0;
        if (req.operateur === '+') r = mod._hs_ajouter(a, b);
        else if (req.operateur === '-') r = mod._hs_soustraire(a, b);
        else if (req.operateur === '*') r = mod._hs_multiplier(a, b);
        else if (req.operateur === '/') r = mod._hs_diviser(a, b);
        else if (req.operateur === '^') r = mod._hs_puissance(a, b);
        garder(r);
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'unaire': {
        const a = reconstruire(req.a);
        const codes = { sin: 1, cos: 2, tan: 3, exp: 4, ln: 5, sqrt: 6, abs: 7 };
        const r = garder(mod._hs_fonction_unaire(codes[req.fn] ?? 0, a));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'lireFormule': {
        const p = __symAllocChaine(mod, req.texte);
        const r = mod._hs_lire_formule(p);
        mod._free(p);
        garder(r);
        return { texte: __symEnTextePtr(mod, r), estSymbole: mod._hs_est_symbole(r) === 1 };
      }
      case 'enLatex': {
        const a = reconstruire(req.f);
        return { latex: __symLireTexteEtLiberer(mod, mod._hs_en_latex(a)) };
      }
      case 'enFonction': {
        const a = reconstruire(req.f);
        const n = req.variables.length;
        const pVars = mod._malloc(Math.max(1, n) * 4);
        const noms = [];
        try {
          for (let i = 0; i < n; i++) {
            const v = reconstruire(req.variables[i]);
            mod.HEAP32[(pVars >> 2) + i] = v;
            noms.push(__symEnTextePtr(mod, v));
          }
          const ok = mod._hs_verifier_parametres(a, n, pVars);
          if (!ok) throw __symErreurWorker(mod);
          return { texte: __symEnTextePtr(mod, a), parametres: noms };
        } finally {
          mod._free(pVars);
        }
      }
      case 'derivee': {
        const a = reconstruire(req.f);
        const v = reconstruire(req.variable);
        const r = garder(mod._hs_derivee(a, v, req.ordre));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'gradient': {
        const a = reconstruire(req.f);
        const liste = [];
        for (let i = 0; i < req.variables.length; i++) {
          const v = reconstruire(req.variables[i]);
          const r = garder(mod._hs_derivee(a, v, 1));
          liste.push(__symEnTextePtr(mod, r));
        }
        return { liste };
      }
      case 'developper': {
        const a = reconstruire(req.f);
        const r = garder(mod._hs_developper(a));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'simplifier': {
        const a = reconstruire(req.f);
        const r = garder(mod._hs_simplifier(a));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'factoriser': {
        const a = reconstruire(req.f);
        const r = garder(mod._hs_factoriser(a));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'substituer': {
        const a = reconstruire(req.f);
        const n = req.paires.length;
        const pAnc = mod._malloc(Math.max(1, n) * 4);
        const pNouv = mod._malloc(Math.max(1, n) * 4);
        try {
          for (let i = 0; i < n; i++) {
            mod.HEAP32[(pAnc >> 2) + i] = reconstruire(req.paires[i][0]);
            mod.HEAP32[(pNouv >> 2) + i] = reconstruire(req.paires[i][1]);
          }
          const r = garder(mod._hs_substituer(a, n, pAnc, pNouv));
          return { texte: __symEnTextePtr(mod, r) };
        } finally {
          mod._free(pAnc);
          mod._free(pNouv);
        }
      }
      case 'evaluer': {
        const a = reconstruire(req.f);
        const n = req.paires.length;
        const pAnc = mod._malloc(Math.max(1, n) * 4);
        const pNouv = mod._malloc(Math.max(1, n) * 4);
        const pOut = mod._malloc(8);
        try {
          for (let i = 0; i < n; i++) {
            mod.HEAP32[(pAnc >> 2) + i] = reconstruire(req.paires[i][0]);
            mod.HEAP32[(pNouv >> 2) + i] = reconstruire(req.paires[i][1]);
          }
          const ok = mod._hs_evaluer(a, n, pAnc, pNouv, pOut);
          if (!ok) throw __symErreurWorker(mod);
          const val = mod.HEAPF64[pOut >> 3];
          return { nombre: Object.is(val, -0) ? 0 : val };
        } finally {
          mod._free(pAnc);
          mod._free(pNouv);
          mod._free(pOut);
        }
      }
      case 'valeurNumerique': {
        const a = reconstruire(req.f);
        const pOut = mod._malloc(8);
        try {
          const ok = mod._hs_valeur_numerique(a, pOut);
          if (!ok) throw __symErreurWorker(mod);
          const val = mod.HEAPF64[pOut >> 3];
          return { nombre: Object.is(val, -0) ? 0 : val };
        } finally {
          mod._free(pOut);
        }
      }
      case 'equivalente': {
        const a = reconstruire(req.g);
        const b = reconstruire(req.d);
        const r = mod._hs_est_equivalente(a, b);
        if (r < 0) throw __symErreurWorker(mod);
        return { booleen: r === 1 };
      }
      case 'resoudreEquation': {
        const g = reconstruire(req.g);
        const d = reconstruire(req.d);
        const v = reconstruire(req.variable);
        const pRacines = mod._malloc(4);
        const pNb = mod._malloc(4);
        try {
          const ok = mod._hs_resoudre_equation(g, d, v, req.complexes ? 1 : 0, pRacines, pNb);
          if (!ok) throw __symErreurWorker(mod);
          const tabPtr = mod.HEAP32[pRacines >> 2];
          const nb = mod.HEAP32[pNb >> 2];
          const liste = [];
          if (nb > 0 && tabPtr) {
            for (let i = 0; i < nb; i++) {
              const ptr = garder(mod.HEAP32[(tabPtr >> 2) + i]);
              liste.push(__symEnTextePtr(mod, ptr));
            }
            mod._free(tabPtr);
          }
          return { liste };
        } finally {
          mod._free(pRacines);
          mod._free(pNb);
        }
      }
      case 'resoudreEquations': {
        const nbEq = req.equations.length;
        const nbVars = req.variables.length;
        const pG = mod._malloc(Math.max(1, nbEq) * 4);
        const pD = mod._malloc(Math.max(1, nbEq) * 4);
        const pV = mod._malloc(Math.max(1, nbVars) * 4);
        const pVals = mod._malloc(4);
        const pStatut = mod._malloc(4);
        const nomsVars = [];
        try {
          for (let i = 0; i < nbEq; i++) {
            mod.HEAP32[(pG >> 2) + i] = reconstruire(req.equations[i][0]);
            mod.HEAP32[(pD >> 2) + i] = reconstruire(req.equations[i][1]);
          }
          for (let i = 0; i < nbVars; i++) {
            const v = reconstruire(req.variables[i]);
            mod.HEAP32[(pV >> 2) + i] = v;
            nomsVars.push(__symEnTextePtr(mod, v));
          }
          const ok = mod._hs_resoudre_systeme(nbEq, pG, pD, nbVars, pV, pVals, pStatut);
          if (!ok) throw __symErreurWorker(mod);
          const statut = mod.HEAP32[pStatut >> 2];
          if (statut === 0) return { rien: true };
          const tabPtr = mod.HEAP32[pVals >> 2];
          const dico = {};
          if (tabPtr) {
            for (let i = 0; i < nbVars; i++) {
              const ptr = garder(mod.HEAP32[(tabPtr >> 2) + i]);
              dico[nomsVars[i]] = __symEnTextePtr(mod, ptr);
            }
            mod._free(tabPtr);
          }
          return { dico };
        } finally {
          mod._free(pG);
          mod._free(pD);
          mod._free(pV);
          mod._free(pVals);
          mod._free(pStatut);
        }
      }
      case 'primitive': {
        const a = reconstruire(req.f);
        const v = reconstruire(req.variable);
        const r = garder(mod._hs_primitive(a, v));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'integrale': {
        const a = reconstruire(req.f);
        const v = reconstruire(req.variable);
        const d = reconstruire(req.debut);
        const fi = reconstruire(req.fin);
        const r = garder(mod._hs_integrale(a, v, d, fi));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'serie': {
        const a = reconstruire(req.f);
        const v = reconstruire(req.variable);
        const c = reconstruire(req.centre);
        const r = garder(mod._hs_serie(a, v, c, req.ordre));
        return { texte: __symEnTextePtr(mod, r) };
      }
      case 'limite': {
        const a = reconstruire(req.f);
        const v = reconstruire(req.variable);
        const c = reconstruire(req.cible);
        const r = garder(mod._hs_limite(a, v, c, req.cote));
        return { texte: __symEnTextePtr(mod, r) };
      }
      default:
        throw new Error('opération symbolique inconnue : ' + String(req.op));
    }
  } finally {
    for (let i = alloues.length - 1; i >= 0; i--) {
      if (alloues[i]) mod._hs_liberer(alloues[i]);
    }
  }
}
`;

export const SYMBOLIQUE_FACADE_COMMUNE_JS = `
const marqueFormuleHumalis = Symbol.for('humalis.formule');

function estFormuleSymHumalis(v) {
  return Boolean(v && typeof v === 'object' && v[marqueFormuleHumalis] === true);
}

function creerFormuleSymHumalis(texte, estSymbole = false) {
  const s = String(texte);
  return Object.freeze({
    [marqueFormuleHumalis]: true,
    texte: s,
    estSymbole: Boolean(estSymbole),
    toString() { return s; },
    toJSON() { return s; },
  });
}

function emballerArgSymHumalis(v, ligne) {
  if (estFormuleSymHumalis(v)) {
    return { k: v.estSymbole ? 'sym' : 'form', texte: v.texte };
  }
  if (v && typeof v === 'object' && typeof v.coefficient === 'bigint' && typeof v.echelle === 'number') {
    const neg = v.coefficient < 0n;
    const abs = neg ? -v.coefficient : v.coefficient;
    const s = abs.toString();
    let txt;
    if (v.echelle <= 0) txt = s + '0'.repeat(-v.echelle);
    else if (s.length <= v.echelle) txt = '0.' + '0'.repeat(v.echelle - s.length) + s;
    else txt = s.slice(0, s.length - v.echelle) + '.' + s.slice(s.length - v.echelle);
    return { k: 'dec', texte: (neg ? '-' : '') + txt };
  }
  if (typeof v === 'number') {
    if (Number.isNaN(v)) throw new Error('un nombre NaN ne peut pas entrer dans une formule (ligne ' + ligne + ').');
    return { k: 'num', valeur: v };
  }
  throw new Error('une formule attend un symbole, une formule ou un nombre (ligne ' + ligne + ').');
}

${SYMBOLIQUE_EVAL_AST_JS}

export async function symSymboleHumalis(nom, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'symbole', nom }, ligne);
  return creerFormuleSymHumalis(rep.texte, true);
}

export async function symConstanteHumalis(genre, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'constante', genre }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symDecimalHumalis(ecriture, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'decimal', ecriture }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symDepuisValeurHumalis(v, ligne) {
  if (estFormuleSymHumalis(v)) return v;
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'depuisValeur', valeur: emballerArgSymHumalis(v, ligne) }, ligne);
  return creerFormuleSymHumalis(rep.texte, Boolean(rep.estSymbole));
}

export async function symOpposeHumalis(v, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'oppose', a: emballerArgSymHumalis(v, ligne) }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symBinaireHumalis(operateur, g, d, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'binaire',
    operateur,
    g: emballerArgSymHumalis(g, ligne),
    d: emballerArgSymHumalis(d, ligne),
  }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symUnaireHumalis(fn, v, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'unaire', fn, a: emballerArgSymHumalis(v, ligne) }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symLireFormuleHumalis(texte, ligne) {
  if (typeof texte !== 'string') {
    throw new Error('« lire formule » attend un texte (ligne ' + ligne + ').');
  }
  if (texte.length > 4096) {
    throw new Error('la formule dépasse la longueur maximale autorisée (4 096 caractères) (ligne ' + ligne + ').');
  }
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'lireFormule', texte }, ligne);
  return creerFormuleSymHumalis(rep.texte, Boolean(rep.estSymbole));
}

export async function symEnLatexHumalis(f, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'enLatex', f: emballerArgSymHumalis(f, ligne) }, ligne);
  return rep.latex;
}

export async function symEnFonctionHumalis(variables, f, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'enFonction',
    f: emballerArgSymHumalis(f, ligne),
    variables: variables.map((v) => emballerArgSymHumalis(v, ligne)),
  }, ligne);
  return compilerFonctionSymboliqueHumalis(rep.texte, rep.parametres, ligne);
}

export async function symDeriveeHumalis(f, variable, ordre, ligne) {
  const n = Number(ordre);
  if (!Number.isInteger(n) || n < 1 || n > 20) {
    throw new Error('l’ordre d’une dérivée doit être un entier entre 1 et 20 (ligne ' + ligne + ').');
  }
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'derivee',
    f: emballerArgSymHumalis(f, ligne),
    variable: emballerArgSymHumalis(variable, ligne),
    ordre: n,
  }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symGradientHumalis(f, variables, ligne) {
  if (!Array.isArray(variables)) {
    throw new Error('« gradient de … par rapport a » attend une liste de symboles (ligne ' + ligne + ').');
  }
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'gradient',
    f: emballerArgSymHumalis(f, ligne),
    variables: variables.map((v) => emballerArgSymHumalis(v, ligne)),
  }, ligne);
  return rep.liste.map((t) => creerFormuleSymHumalis(t, false));
}

export async function symDevelopperHumalis(f, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'developper', f: emballerArgSymHumalis(f, ligne) }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symSimplifierHumalis(f, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'simplifier', f: emballerArgSymHumalis(f, ligne) }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symFactoriserHumalis(f, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'factoriser', f: emballerArgSymHumalis(f, ligne) }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symSubstituerHumalis(f, paires, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'substituer',
    f: emballerArgSymHumalis(f, ligne),
    paires: paires.map(([c, v]) => [emballerArgSymHumalis(c, ligne), emballerArgSymHumalis(v, ligne)]),
  }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symEvaluerHumalis(f, paires, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'evaluer',
    f: emballerArgSymHumalis(f, ligne),
    paires: paires.map(([c, v]) => [emballerArgSymHumalis(c, ligne), emballerArgSymHumalis(v, ligne)]),
  }, ligne);
  return rep.nombre;
}

export async function symValeurNumeriqueHumalis(f, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({ op: 'valeurNumerique', f: emballerArgSymHumalis(f, ligne) }, ligne);
  return rep.nombre;
}

export async function symEquivalenteHumalis(g, d, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'equivalente',
    g: emballerArgSymHumalis(g, ligne),
    d: emballerArgSymHumalis(d, ligne),
  }, ligne);
  return Boolean(rep.booleen);
}

export async function symResoudreEquationHumalis(gauche, droite, variable, complexes, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'resoudreEquation',
    g: emballerArgSymHumalis(gauche, ligne),
    d: emballerArgSymHumalis(droite, ligne),
    variable: emballerArgSymHumalis(variable, ligne),
    complexes: Boolean(complexes),
  }, ligne);
  return rep.liste.map((t) => creerFormuleSymHumalis(t, false));
}

export async function symResoudreEquationsHumalis(equations, variables, ligne) {
  if (!Array.isArray(variables)) {
    throw new Error('« resoudre equations … pour » attend une liste de symboles (ligne ' + ligne + ').');
  }
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'resoudreEquations',
    equations: equations.map(([g, d]) => [emballerArgSymHumalis(g, ligne), emballerArgSymHumalis(d, ligne)]),
    variables: variables.map((v) => emballerArgSymHumalis(v, ligne)),
  }, ligne);
  if (rep.rien) return null;
  const dico = {};
  for (const [cle, val] of Object.entries(rep.dico)) {
    dico[cle] = creerFormuleSymHumalis(val, false);
  }
  return dico;
}

export async function symPrimitiveHumalis(f, variable, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'primitive',
    f: emballerArgSymHumalis(f, ligne),
    variable: emballerArgSymHumalis(variable, ligne),
  }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symIntegraleHumalis(f, variable, debut, fin, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'integrale',
    f: emballerArgSymHumalis(f, ligne),
    variable: emballerArgSymHumalis(variable, ligne),
    debut: emballerArgSymHumalis(debut, ligne),
    fin: emballerArgSymHumalis(fin, ligne),
  }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symSerieHumalis(f, variable, centre, ordre, ligne) {
  const n = Number(ordre);
  if (!Number.isInteger(n) || n < 0 || n > 30) {
    throw new Error('l’ordre d’une série de Taylor doit être un entier entre 0 et 30 (ligne ' + ligne + ').');
  }
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'serie',
    f: emballerArgSymHumalis(f, ligne),
    variable: emballerArgSymHumalis(variable, ligne),
    centre: emballerArgSymHumalis(centre, ligne),
    ordre: n,
  }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}

export async function symLimiteHumalis(f, variable, cible, cote, ligne) {
  const rep = await appelerMoteurSymboliqueHumalis({
    op: 'limite',
    f: emballerArgSymHumalis(f, ligne),
    variable: emballerArgSymHumalis(variable, ligne),
    cible: emballerArgSymHumalis(cible, ligne),
    cote,
  }, ligne);
  return creerFormuleSymHumalis(rep.texte, false);
}
`;

export const SYMBOLIQUE_WEB_JS = `// Produit par Humalis : calcul symbolique exact dans la page (SymEngine WASM en Web Worker, sans bloquer l'interface).
const DELAI_MAX_SYM_WEB_MS = 5000;
let travailleurWebSymHumalis = null;
let fileWebSymHumalis = Promise.resolve();
let compteurRequeteWebSym = 0;

function obtenirTravailleurWebSymHumalis() {
  if (!travailleurWebSymHumalis) {
    travailleurWebSymHumalis = new Worker('/humalis/symbolique/travailleur.js', { type: 'module' });
  }
  return travailleurWebSymHumalis;
}

function appelerMoteurSymboliqueHumalis(requete, ligne) {
  const executer = () => new Promise((resolve, reject) => {
    const worker = obtenirTravailleurWebSymHumalis();
    const id = ++compteurRequeteWebSym;
    let termine = false;

    const nettoyer = () => {
      worker.removeEventListener('message', surMessage);
      worker.removeEventListener('error', surErreur);
      clearTimeout(minuteur);
    };

    const surMessage = (ev) => {
      const data = ev.data;
      if (!data || data.id !== id) return;
      if (termine) return;
      termine = true;
      nettoyer();
      if (data.erreur) reject(new Error(data.erreur + ' (ligne ' + ligne + ')'));
      else resolve(data.resultat);
    };

    const surErreur = (ev) => {
      if (termine) return;
      termine = true;
      nettoyer();
      travailleurWebSymHumalis = null;
      try { worker.terminate(); } catch {}
      reject(new Error((ev?.message || 'le moteur de calcul symbolique a rencontré une erreur dans le Web Worker.') + ' (ligne ' + ligne + ')'));
    };

    const minuteur = setTimeout(() => {
      if (termine) return;
      termine = true;
      nettoyer();
      travailleurWebSymHumalis = null;
      try { worker.terminate(); } catch {}
      reject(new Error('le calcul symbolique a dépassé le délai maximal autorisé (5 s) (ligne ' + ligne + ').'));
    }, DELAI_MAX_SYM_WEB_MS + 1000);

    worker.addEventListener('message', surMessage);
    worker.addEventListener('error', surErreur);
    worker.postMessage({ id, requete: { ...requete, delaiMs: DELAI_MAX_SYM_WEB_MS } });
  });

  const suivant = fileWebSymHumalis.then(executer, executer);
  fileWebSymHumalis = suivant.catch(() => {});
  return suivant;
}

${SYMBOLIQUE_FACADE_COMMUNE_JS}
`;

export const TRAVAILLEUR_SYMBOLIQUE_WEB_JS = `// Produit par Humalis : Web Worker de calcul symbolique exact (SymEngine WASM local, zéro CDN).
let modSymPromise = null;
async function obtenirModSym() {
  if (!modSymPromise) {
    modSymPromise = (async () => {
      const mod = await import('./humalis-symbolique.mjs');
      const fabrique = mod.default ?? mod;
      return await fabrique({
        locateFile: (file) => new URL('./' + file, import.meta.url).href,
      });
    })();
  }
  return await modSymPromise;
}

${SYMBOLIQUE_TRAVAILLEUR_CORPS_JS}

self.addEventListener('message', async (ev) => {
  const { id, requete } = ev.data || {};
  try {
    const mod = await obtenirModSym();
    const resultat = executerRequeteSymboliqueHumalis(mod, requete);
    self.postMessage({ id, resultat });
  } catch (erreur) {
    self.postMessage({ id, erreur: String(erreur?.message ?? erreur) });
  }
});
`;
