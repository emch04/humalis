/**
 * Calcul symbolique exact (Zone 7, étape Y1) pour la cible programme Node (--cible programme et `humalis lancer`) :
 * - exécute notre module WebAssembly `humalis-symbolique.wasm` (SymEngine 0.15.0 boostmp + enveloppe MIT) ;
 * - initialisé une fois au démarrage de `programmeHumalis()` via `await initialiserSymboliqueHumalis()`,
 *   tous les calculs sur les formules sont ensuite synchrones, exacts et libérés automatiquement.
 */
import type { NoeudSymboliqueRI, ValeurSymboliqueRI } from '../../ri/symbolique.js';
import type { Valeur } from '../../ri/types.js';
import { chaine } from '../web/noms.js';
import { ERREUR_EVALUATION_BRUTE, ERREUR_EVALUATION_REELLE, VERSION_ENVELOPPE_SYMBOLIQUE, VERSION_SYMENGINE } from './symbolique-meta.js';

export const IMPORTS_SYMBOLIQUE_NODE = `import { fileURLToPath as cheminDeUrlSymHumalis, pathToFileURL as urlDeCheminSymHumalis } from 'node:url';
import { dirname as dossierSymHumalis, join as joindreSymHumalis } from 'node:path';
import { homedir as accueilSymHumalis, platform as plateformeSymHumalis } from 'node:os';
`;

export const NOMS_SYMBOLIQUE_JS = [
  'symSymboleHumalis',
  'symConstanteHumalis',
  'symDecimalHumalis',
  'symDepuisValeurHumalis',
  'symOpposeHumalis',
  'symBinaireHumalis',
  'symUnaireHumalis',
  'symLireFormuleHumalis',
  'symEnLatexHumalis',
  'symEnFonctionHumalis',
  'symDeriveeHumalis',
  'symGradientHumalis',
  'symDevelopperHumalis',
  'symSimplifierHumalis',
  'symFactoriserHumalis',
  'symSubstituerHumalis',
  'symEvaluerHumalis',
  'symValeurNumeriqueHumalis',
  'symEquivalenteHumalis',
  'symResoudreEquationHumalis',
  'symResoudreEquationsHumalis',
  'symPrimitiveHumalis',
  'symIntegraleHumalis',
  'symSerieHumalis',
  'symLimiteHumalis',
] as const;

export function symboliqueJs(
  valeur: ValeurSymboliqueRI,
  x: (v: Valeur) => string,
  options?: { async?: boolean },
): string {
  const n: NoeudSymboliqueRI = valeur.noeud;
  const appel = (code: string) => (options?.async ? `(await ${code})` : code);
  switch (n.genre) {
    case 'symbole':
      return appel(`symSymboleHumalis(${chaine(n.nom)}, ${n.ligne})`);
    case 'constante':
      return appel(`symConstanteHumalis(${chaine(n.constante)}, ${n.ligne})`);
    case 'decimalExact':
      return appel(`symDecimalHumalis(${chaine(n.ecriture)}, ${n.ligne})`);
    case 'depuisNombre':
      return appel(`symDepuisValeurHumalis(${x(n.valeur)}, ${n.ligne})`);
    case 'oppose':
      return appel(`symOpposeHumalis(${x(n.valeur)}, ${n.ligne})`);
    case 'binaire':
      return appel(`symBinaireHumalis(${chaine(n.operateur)}, ${x(n.gauche)}, ${x(n.droite)}, ${n.ligne})`);
    case 'unaire':
      return appel(`symUnaireHumalis(${chaine(n.fonction)}, ${x(n.valeur)}, ${n.ligne})`);
    case 'lireFormule':
      return appel(`symLireFormuleHumalis(${x(n.texte)}, ${n.ligne})`);
    case 'enLatex':
      return appel(`symEnLatexHumalis(${x(n.formule)}, ${n.ligne})`);
    case 'enFonction': {
      const vars = n.variables.map((v) => x(v)).join(', ');
      return appel(`symEnFonctionHumalis([${vars}], ${x(n.formule)}, ${n.ligne})`);
    }
    case 'derivee':
      return appel(`symDeriveeHumalis(${x(n.formule)}, ${x(n.variable)}, ${n.ordre ? x(n.ordre) : '1'}, ${n.ligne})`);
    case 'gradient':
      return appel(`symGradientHumalis(${x(n.formule)}, ${x(n.variables)}, ${n.ligne})`);
    case 'developper':
      return appel(`symDevelopperHumalis(${x(n.formule)}, ${n.ligne})`);
    case 'simplifier':
      return appel(`symSimplifierHumalis(${x(n.formule)}, ${n.ligne})`);
    case 'factoriser':
      return appel(`symFactoriserHumalis(${x(n.formule)}, ${n.ligne})`);
    case 'substituer': {
      const paires = n.paires.map((p) => `[${x(p.cible)}, ${x(p.valeur)}]`).join(', ');
      return appel(`symSubstituerHumalis(${x(n.formule)}, [${paires}], ${n.ligne})`);
    }
    case 'evaluer': {
      const paires = n.paires.map((p) => `[${x(p.cible)}, ${x(p.valeur)}]`).join(', ');
      return appel(`symEvaluerHumalis(${x(n.formule)}, [${paires}], ${n.ligne})`);
    }
    case 'valeurNumerique':
      return appel(`symValeurNumeriqueHumalis(${x(n.formule)}, ${n.ligne})`);
    case 'equivalente':
      return appel(`symEquivalenteHumalis(${x(n.gauche)}, ${x(n.droite)}, ${n.ligne})`);
    case 'resoudreEquation':
      return appel(`symResoudreEquationHumalis(${x(n.gauche)}, ${x(n.droite)}, ${x(n.variable)}, ${n.complexes ? 'true' : 'false'}, ${n.ligne})`);
    case 'resoudreEquations': {
      const eqs = n.equations.map((eq) => `[${x(eq.gauche)}, ${x(eq.droite)}]`).join(', ');
      return appel(`symResoudreEquationsHumalis([${eqs}], ${x(n.variables)}, ${n.ligne})`);
    }
    case 'primitive':
      return appel(`symPrimitiveHumalis(${x(n.formule)}, ${x(n.variable)}, ${n.ligne})`);
    case 'integrale':
      return appel(`symIntegraleHumalis(${x(n.formule)}, ${x(n.variable)}, ${x(n.debut)}, ${x(n.fin)}, ${n.ligne})`);
    case 'serie':
      return appel(`symSerieHumalis(${x(n.formule)}, ${x(n.variable)}, ${n.centre ? x(n.centre) : '0'}, ${x(n.ordre)}, ${n.ligne})`);
    case 'limite': {
      const code = n.cote === 'droite' ? 1 : n.cote === 'gauche' ? -1 : 0;
      return appel(`symLimiteHumalis(${x(n.formule)}, ${x(n.variable)}, ${x(n.cible)}, ${code}, ${n.ligne})`);
    }
  }
}

export const SYMBOLIQUE_NODE_JS = `
const marqueFormuleHumalis = Symbol('formule');
let __symModHumalis = null;
const __symRegistreHumalis = new FinalizationRegistry((ptr) => {
  if (__symModHumalis && ptr) __symModHumalis._hs_liberer(ptr);
});

function estFormuleHumalis(v) {
  return Boolean(v && typeof v === 'object' && v[marqueFormuleHumalis] === true);
}

function __symDossierCache() {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  const p = plateformeSymHumalis();
  if (p === 'darwin') return joindreSymHumalis(accueilSymHumalis(), 'Library', 'Caches', 'humalis');
  if (p === 'win32') return joindreSymHumalis(process.env.LOCALAPPDATA ?? joindreSymHumalis(accueilSymHumalis(), 'AppData', 'Local'), 'humalis');
  return joindreSymHumalis(process.env.XDG_CACHE_HOME ?? joindreSymHumalis(accueilSymHumalis(), '.cache'), 'humalis');
}

function __symTrouverModuleMjs() {
  const ici = dossierSymHumalis(cheminDeUrlSymHumalis(import.meta.url));
  const candidats = [
    joindreSymHumalis(ici, 'symbolique', 'humalis-symbolique.mjs'),
    ...(process.env.HUMALIS_SYMBOLIQUE_WASM ? [joindreSymHumalis(process.env.HUMALIS_SYMBOLIQUE_WASM, 'humalis-symbolique.mjs')] : []),
    joindreSymHumalis(__symDossierCache(), 'symbolique', 'wasm-${VERSION_SYMENGINE}-v${VERSION_ENVELOPPE_SYMBOLIQUE}', 'humalis-symbolique.mjs'),
  ];
  for (const c of candidats) {
    if (existsSync(c)) return c;
  }
  throw new Error('le module WebAssembly de calcul symbolique (humalis-symbolique.mjs / humalis-symbolique.wasm) est introuvable : recompilez le programme avec Humalis.');
}

async function initialiserSymboliqueHumalis() {
  if (__symModHumalis) return __symModHumalis;
  const mjs = __symTrouverModuleMjs();
  const charge = await import(urlDeCheminSymHumalis(mjs).href);
  const fabrique = charge.default ?? charge;
  __symModHumalis = await fabrique();
  return __symModHumalis;
}

function __symExigerMod(ligne) {
  if (!__symModHumalis) throw new Error('le moteur de calcul symbolique n’est pas initialisé (ligne ' + ligne + ').');
  return __symModHumalis;
}

function __symErreur(mod, ligne) {
  const message = mod.UTF8ToString(mod._hs_derniere_erreur());
  const brut = message === ${JSON.stringify(ERREUR_EVALUATION_BRUTE)} ? ${JSON.stringify(ERREUR_EVALUATION_REELLE)} : message;
  return new Error((brut || 'erreur de calcul symbolique.') + ' (ligne ' + ligne + ')');
}

function __symChaine(mod, s) {
  const str = String(s);
  if (str.includes('\\0')) throw new Error('la formule contient un caractère nul (U+0000) : elle est refusée, seul son début serait lu.');
  const len = mod.lengthBytesUTF8(str) + 1;
  const ptr = mod._malloc(len);
  mod.stringToUTF8(str, ptr, len);
  return ptr;
}

function __symEmballer(mod, ptr, ligne) {
  if (!ptr) throw __symErreur(mod, ligne);
  const obj = Object.freeze({
    [marqueFormuleHumalis]: true,
    ptr,
    toJSON() { return symEnTexteHumalis(obj, ligne); },
    toString() { return symEnTexteHumalis(obj, ligne); },
  });
  __symRegistreHumalis.register(obj, ptr);
  return obj;
}

function symEnTexteHumalis(f, ligne = 0) {
  const mod = __symExigerMod(ligne);
  const form = symDepuisValeurHumalis(f, ligne);
  const p = mod._hs_en_texte(form.ptr);
  if (!p) throw __symErreur(mod, ligne);
  const texte = mod.UTF8ToString(p);
  mod._hs_liberer_texte(p);
  return texte;
}

function symEnLatexHumalis(f, ligne) {
  const mod = __symExigerMod(ligne);
  const form = symDepuisValeurHumalis(f, ligne);
  const p = mod._hs_en_latex(form.ptr);
  if (!p) throw __symErreur(mod, ligne);
  const texte = mod.UTF8ToString(p);
  mod._hs_liberer_texte(p);
  return texte;
}

function symEnFonctionHumalis(variables, f, ligne) {
  const mod = __symExigerMod(ligne);
  const form = symDepuisValeurHumalis(f, ligne);
  const vars = variables.map((v) => symDepuisValeurHumalis(v, ligne));
  const n = vars.length;
  const pVars = mod._malloc(Math.max(1, n) * 4);
  try {
    for (let i = 0; i < n; i++) {
      mod.HEAP32[(pVars >> 2) + i] = vars[i].ptr;
    }
    const ok = mod._hs_verifier_parametres(form.ptr, n, pVars);
    if (!ok) throw __symErreur(mod, ligne);
  } finally {
    mod._free(pVars);
  }
  return function(...args) {
    if (args.length !== n) {
      throw new Error('la fonction numérique attend ' + n + (n > 1 ? ' nombres' : ' nombre') + ' (reçu ' + args.length + ', ligne ' + ligne + ').');
    }
    const paires = [];
    for (let i = 0; i < n; i++) {
      const v = Number(args[i]);
      if (!Number.isFinite(v)) {
        throw new Error('un argument numérique fini est attendu pour évaluer la fonction (ligne ' + ligne + ').');
      }
      paires.push([vars[i], v]);
    }
    return symEvaluerHumalis(form, paires, ligne);
  };
}

function symSymboleHumalis(nom, ligne) {
  const mod = __symExigerMod(ligne);
  const p = __symChaine(mod, nom);
  const r = mod._hs_symbole(p);
  mod._free(p);
  return __symEmballer(mod, r, ligne);
}

function symConstanteHumalis(genre, ligne) {
  const mod = __symExigerMod(ligne);
  const code = genre === 'pi' ? 1 : genre === 'e' ? 2 : genre === 'infini' ? 3 : 4;
  return __symEmballer(mod, mod._hs_constante(code), ligne);
}

function symDecimalHumalis(ecriture, ligne) {
  const mod = __symExigerMod(ligne);
  const p = __symChaine(mod, ecriture);
  const r = mod._hs_decimal_texte(p);
  mod._free(p);
  return __symEmballer(mod, r, ligne);
}

function symDepuisValeurHumalis(v, ligne) {
  if (estFormuleHumalis(v)) return v;
  const mod = __symExigerMod(ligne);
  if (typeof estDecimalHumalis === 'function' && estDecimalHumalis(v)) {
    return symDecimalHumalis(ecritDecimalHumalis(v.coefficient, v.echelle), ligne);
  }
  if (typeof v === 'number') {
    return __symEmballer(mod, mod._hs_nombre_double(v), ligne);
  }
  throw new Error('une formule attend un symbole, une formule ou un nombre (ligne ' + ligne + ').');
}

function symOpposeHumalis(v, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(v, ligne);
  return __symEmballer(mod, mod._hs_oppose(a.ptr), ligne);
}

function symBinaireHumalis(op, g, d, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(g, ligne);
  const b = symDepuisValeurHumalis(d, ligne);
  let r = 0;
  if (op === '+') r = mod._hs_ajouter(a.ptr, b.ptr);
  else if (op === '-') r = mod._hs_soustraire(a.ptr, b.ptr);
  else if (op === '*') r = mod._hs_multiplier(a.ptr, b.ptr);
  else if (op === '/') r = mod._hs_diviser(a.ptr, b.ptr);
  else if (op === '^') r = mod._hs_puissance(a.ptr, b.ptr);
  return __symEmballer(mod, r, ligne);
}

function symUnaireHumalis(fn, v, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(v, ligne);
  const codes = { sin: 1, cos: 2, tan: 3, exp: 4, ln: 5, sqrt: 6, abs: 7 };
  return __symEmballer(mod, mod._hs_fonction_unaire(codes[fn] ?? 0, a.ptr), ligne);
}

function symLireFormuleHumalis(texte, ligne) {
  const mod = __symExigerMod(ligne);
  if (typeof texte !== 'string') {
    throw new Error('« lire formule » attend un texte (ligne ' + ligne + ').');
  }
  const p = __symChaine(mod, texte);
  const r = mod._hs_lire_formule(p);
  mod._free(p);
  return __symEmballer(mod, r, ligne);
}

function symDeriveeHumalis(f, variable, ordre, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  const v = symDepuisValeurHumalis(variable, ligne);
  const n = Number(ordre);
  if (!Number.isInteger(n) || n < 1 || n > 20) {
    throw new Error('l’ordre d’une dérivée doit être un entier entre 1 et 20 (ligne ' + ligne + ').');
  }
  return __symEmballer(mod, mod._hs_derivee(a.ptr, v.ptr, n), ligne);
}

function symGradientHumalis(f, variables, ligne) {
  const mod = __symExigerMod(ligne);
  if (!Array.isArray(variables)) {
    throw new Error('« gradient de … par rapport a » attend une liste de symboles (ligne ' + ligne + ').');
  }
  const a = symDepuisValeurHumalis(f, ligne);
  const sortie = [];
  for (let i = 0; i < variables.length; i++) {
    const v = symDepuisValeurHumalis(variables[i], ligne);
    sortie.push(__symEmballer(mod, mod._hs_derivee(a.ptr, v.ptr, 1), ligne));
  }
  return sortie;
}

function symDevelopperHumalis(f, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  return __symEmballer(mod, mod._hs_developper(a.ptr), ligne);
}

function symSimplifierHumalis(f, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  return __symEmballer(mod, mod._hs_simplifier(a.ptr), ligne);
}

function symFactoriserHumalis(f, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  return __symEmballer(mod, mod._hs_factoriser(a.ptr), ligne);
}

function symSubstituerHumalis(f, paires, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  const n = paires.length;
  const pAnc = mod._malloc(Math.max(1, n) * 4);
  const pNouv = mod._malloc(Math.max(1, n) * 4);
  const gardes = [];
  try {
    for (let i = 0; i < n; i++) {
      const anc = symDepuisValeurHumalis(paires[i][0], ligne);
      const nouv = symDepuisValeurHumalis(paires[i][1], ligne);
      gardes.push(anc, nouv);
      mod.HEAP32[(pAnc >> 2) + i] = anc.ptr;
      mod.HEAP32[(pNouv >> 2) + i] = nouv.ptr;
    }
    return __symEmballer(mod, mod._hs_substituer(a.ptr, n, pAnc, pNouv), ligne);
  } finally {
    mod._free(pAnc);
    mod._free(pNouv);
  }
}

function symEvaluerHumalis(f, paires, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  const n = paires.length;
  const pAnc = mod._malloc(Math.max(1, n) * 4);
  const pNouv = mod._malloc(Math.max(1, n) * 4);
  const pOut = mod._malloc(8);
  const gardes = [];
  try {
    for (let i = 0; i < n; i++) {
      const anc = symDepuisValeurHumalis(paires[i][0], ligne);
      const nouv = symDepuisValeurHumalis(paires[i][1], ligne);
      gardes.push(anc, nouv);
      mod.HEAP32[(pAnc >> 2) + i] = anc.ptr;
      mod.HEAP32[(pNouv >> 2) + i] = nouv.ptr;
    }
    const ok = mod._hs_evaluer(a.ptr, n, pAnc, pNouv, pOut);
    if (!ok) throw __symErreur(mod, ligne);
    const val = mod.HEAPF64[pOut >> 3];
    return Object.is(val, -0) ? 0 : val;
  } finally {
    mod._free(pAnc);
    mod._free(pNouv);
    mod._free(pOut);
  }
}

function symValeurNumeriqueHumalis(f, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  const pOut = mod._malloc(8);
  try {
    const ok = mod._hs_valeur_numerique(a.ptr, pOut);
    if (!ok) throw __symErreur(mod, ligne);
    const val = mod.HEAPF64[pOut >> 3];
    return Object.is(val, -0) ? 0 : val;
  } finally {
    mod._free(pOut);
  }
}

function symEquivalenteHumalis(g, d, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(g, ligne);
  const b = symDepuisValeurHumalis(d, ligne);
  const r = mod._hs_est_equivalente(a.ptr, b.ptr);
  if (r < 0) throw __symErreur(mod, ligne);
  return r === 1;
}

function symResoudreEquationHumalis(gauche, droite, variable, complexes, ligne) {
  const mod = __symExigerMod(ligne);
  const g = symDepuisValeurHumalis(gauche, ligne);
  const d = symDepuisValeurHumalis(droite, ligne);
  const v = symDepuisValeurHumalis(variable, ligne);
  const pRacines = mod._malloc(4);
  const pNb = mod._malloc(4);
  try {
    const ok = mod._hs_resoudre_equation(g.ptr, d.ptr, v.ptr, complexes ? 1 : 0, pRacines, pNb);
    if (!ok) throw __symErreur(mod, ligne);
    const tabPtr = mod.HEAP32[pRacines >> 2];
    const nb = mod.HEAP32[pNb >> 2];
    const sortie = [];
    if (nb > 0 && tabPtr) {
      for (let i = 0; i < nb; i++) {
        const ptr = mod.HEAP32[(tabPtr >> 2) + i];
        sortie.push(__symEmballer(mod, ptr, ligne));
      }
      mod._free(tabPtr);
    }
    return sortie;
  } finally {
    mod._free(pRacines);
    mod._free(pNb);
  }
}

function symResoudreEquationsHumalis(equations, variables, ligne) {
  const mod = __symExigerMod(ligne);
  if (!Array.isArray(variables)) {
    throw new Error('« resoudre equations … pour » attend une liste de symboles (ligne ' + ligne + ').');
  }
  const nbEq = equations.length;
  const nbVars = variables.length;
  const pG = mod._malloc(Math.max(1, nbEq) * 4);
  const pD = mod._malloc(Math.max(1, nbEq) * 4);
  const pV = mod._malloc(Math.max(1, nbVars) * 4);
  const pVals = mod._malloc(4);
  const pStatut = mod._malloc(4);
  const gardes = [];
  const varsFormules = [];
  try {
    for (let i = 0; i < nbEq; i++) {
      const g = symDepuisValeurHumalis(equations[i][0], ligne);
      const d = symDepuisValeurHumalis(equations[i][1], ligne);
      gardes.push(g, d);
      mod.HEAP32[(pG >> 2) + i] = g.ptr;
      mod.HEAP32[(pD >> 2) + i] = d.ptr;
    }
    for (let i = 0; i < nbVars; i++) {
      const v = symDepuisValeurHumalis(variables[i], ligne);
      gardes.push(v);
      varsFormules.push(v);
      mod.HEAP32[(pV >> 2) + i] = v.ptr;
    }
    const ok = mod._hs_resoudre_systeme(nbEq, pG, pD, nbVars, pV, pVals, pStatut);
    if (!ok) throw __symErreur(mod, ligne);
    const statut = mod.HEAP32[pStatut >> 2];
    if (statut === 0) return null;
    const tabPtr = mod.HEAP32[pVals >> 2];
    const dico = {};
    if (tabPtr) {
      for (let i = 0; i < nbVars; i++) {
        const nom = symEnTexteHumalis(varsFormules[i], ligne);
        const ptr = mod.HEAP32[(tabPtr >> 2) + i];
        dico[nom] = __symEmballer(mod, ptr, ligne);
      }
      mod._free(tabPtr);
    }
    return dico;
  } finally {
    mod._free(pG);
    mod._free(pD);
    mod._free(pV);
    mod._free(pVals);
    mod._free(pStatut);
  }
}

function symPrimitiveHumalis(f, variable, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  const v = symDepuisValeurHumalis(variable, ligne);
  return __symEmballer(mod, mod._hs_primitive(a.ptr, v.ptr), ligne);
}

function symIntegraleHumalis(f, variable, debut, fin, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  const v = symDepuisValeurHumalis(variable, ligne);
  const d = symDepuisValeurHumalis(debut, ligne);
  const fi = symDepuisValeurHumalis(fin, ligne);
  return __symEmballer(mod, mod._hs_integrale(a.ptr, v.ptr, d.ptr, fi.ptr), ligne);
}

function symSerieHumalis(f, variable, centre, ordre, ligne) {
  const mod = __symExigerMod(ligne);
  const n = Number(ordre);
  if (!Number.isInteger(n) || n < 0 || n > 30) {
    throw new Error('l’ordre d’une série de Taylor doit être un entier entre 0 et 30 (ligne ' + ligne + ').');
  }
  const a = symDepuisValeurHumalis(f, ligne);
  const v = symDepuisValeurHumalis(variable, ligne);
  const c = symDepuisValeurHumalis(centre, ligne);
  return __symEmballer(mod, mod._hs_serie(a.ptr, v.ptr, c.ptr, n), ligne);
}

function symLimiteHumalis(f, variable, cible, cote, ligne) {
  const mod = __symExigerMod(ligne);
  const a = symDepuisValeurHumalis(f, ligne);
  const v = symDepuisValeurHumalis(variable, ligne);
  const c = symDepuisValeurHumalis(cible, ligne);
  return __symEmballer(mod, mod._hs_limite(a.ptr, v.ptr, c.ptr, cote), ligne);
}
`;
