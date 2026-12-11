/**
 * Calcul symbolique exact (Zone 7, étape Y1) pour la cible programme Node (--cible programme et `humalis lancer`) :
 * - exécute notre module WebAssembly `humalis-symbolique.wasm` (SymEngine 0.15.0 boostmp + enveloppe MIT) ;
 * - initialisé une fois au démarrage de `programmeHumalis()` via `await initialiserSymboliqueHumalis()`,
 *   tous les calculs sur les formules sont ensuite synchrones, exacts et libérés automatiquement.
 */
import type { NoeudSymboliqueRI, ValeurSymboliqueRI } from '../../ri/symbolique.js';
import type { Valeur } from '../../ri/types.js';
import { chaine } from '../web/noms.js';
import { VERSION_ENVELOPPE_SYMBOLIQUE, VERSION_SYMENGINE } from './symbolique-natif.js';

export const IMPORTS_SYMBOLIQUE_NODE = `import { fileURLToPath as cheminDeUrlSymHumalis, pathToFileURL as urlDeCheminSymHumalis } from 'node:url';
import { dirname as dossierSymHumalis, join as joindreSymHumalis } from 'node:path';
import { homedir as accueilSymHumalis, platform as plateformeSymHumalis } from 'node:os';
`;

export function symboliqueJs(valeur: ValeurSymboliqueRI, x: (v: Valeur) => string): string {
  const n: NoeudSymboliqueRI = valeur.noeud;
  switch (n.genre) {
    case 'symbole':
      return `symSymboleHumalis(${chaine(n.nom)}, ${n.ligne})`;
    case 'constante':
      return `symConstanteHumalis(${chaine(n.constante)}, ${n.ligne})`;
    case 'decimalExact':
      return `symDecimalHumalis(${chaine(n.ecriture)}, ${n.ligne})`;
    case 'depuisNombre':
      return `symDepuisValeurHumalis(${x(n.valeur)}, ${n.ligne})`;
    case 'oppose':
      return `symOpposeHumalis(${x(n.valeur)}, ${n.ligne})`;
    case 'binaire':
      return `symBinaireHumalis(${chaine(n.operateur)}, ${x(n.gauche)}, ${x(n.droite)}, ${n.ligne})`;
    case 'unaire':
      return `symUnaireHumalis(${chaine(n.fonction)}, ${x(n.valeur)}, ${n.ligne})`;
    case 'lireFormule':
      return `symLireFormuleHumalis(${x(n.texte)}, ${n.ligne})`;
    case 'enLatex':
      return `symEnLatexHumalis(${x(n.formule)}, ${n.ligne})`;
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
  const brut = mod.UTF8ToString(mod._hs_derniere_erreur());
  return new Error((brut || 'erreur de calcul symbolique.') + ' (ligne ' + ligne + ')');
}

function __symChaine(mod, s) {
  const str = String(s);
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
`;
