/**
 * Optimisation mathématique (Zone 6, étape O1) pour la cible programme Node (--cible programme et `humalis lancer`) :
 * - génère le code JavaScript d'un bloc `optimiser :` et de `resoudre fichier modele "…"` ;
 * - exécute HiGHS (`highs` 1.16.0 WebAssembly, MIT) dans un `worker_threads` avec `Atomics.wait` et garde-fou de délai.
 */
import type { ConditionOptimRI, ContrainteOptimRI, ExprLineaireRI, ValeurFichierModeleRI, ValeurOptimRI, ValeurTourneesRI } from '../../ri/optim.js';
import type { Valeur } from '../../ri/types.js';
import { camel, chaine } from '../web/noms.js';
import { nomJs } from '../statique/valeurs.js';

export const IMPORTS_OPTIM = `import { statSync as statOptimHumalis, readdirSync as listerDossierOptimHumalis } from 'node:fs';
import { Worker as WorkerOptimHumalis, MessageChannel as CanalOptimHumalis, receiveMessageOnPort as lirePortOptimHumalis } from 'node:worker_threads';
import { createRequire as requireOptimHumalis } from 'node:module';
import { fileURLToPath as cheminDeUrlOptimHumalis, pathToFileURL as urlDeCheminOptimHumalis } from 'node:url';
import { dirname as dossierOptimHumalis, join as joindreOptimHumalis } from 'node:path';
import { homedir as accueilOptimHumalis, platform as plateformeOptimHumalis, arch as archOptimHumalis } from 'node:os';
`;

let compteurOptimJs = 0;
const tmpJs = (prefixe: string) => `__ho_${prefixe}_${++compteurOptimJs}`;

function exprAvecRangs(
  expr: ExprLineaireRI,
  echelleCode: string,
  termesVar: string,
  constVar: string,
  rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
  x: (v: Valeur) => string,
): string {
  switch (expr.genre) {
    case 'constante':
      return `${constVar} += (${echelleCode}) * Number(${x(expr.valeur)});`;
    case 'decision': {
      const arg1 = expr.index1 ? x(expr.index1) : 'undefined';
      const arg2 = expr.index2 ? x(expr.index2) : 'undefined';
      const r1 = expr.index1?.type === 'variable' ? rangs.get(expr.index1.nom) : undefined;
      const r2 = expr.index2?.type === 'variable' ? rangs.get(expr.index2.nom) : undefined;
      const rang1 = r1 ? `{ liste: ${r1.listeVar}, rang: ${r1.idxVar} }` : 'null';
      const rang2 = r2 ? `{ liste: ${r2.listeVar}, rang: ${r2.idxVar} }` : 'null';
      return `__ctx.terme(${termesVar}, ${chaine(expr.nom)}, ${echelleCode}, ${arg1}, ${rang1}, ${arg2}, ${rang2}, ${expr.ligne});`;
    }
    case 'oppose':
      return exprAvecRangs(expr.valeur, `-(${echelleCode})`, termesVar, constVar, rangs, x);
    case 'somme': {
      const g = exprAvecRangs(expr.gauche, echelleCode, termesVar, constVar, rangs, x);
      const d = exprAvecRangs(expr.droite, expr.operateur === '+' ? echelleCode : `-(${echelleCode})`, termesVar, constVar, rangs, x);
      return `${g}\n${d}`;
    }
    case 'echelle': {
      const f = tmpJs('f');
      const corps = exprAvecRangs(expr.cible, f, termesVar, constVar, rangs, x);
      return `{ const ${f} = (${echelleCode}) * Number(${x(expr.facteur)}); if (${f} !== 0) { ${corps} } }`;
    }
    case 'division': {
      const div = tmpJs('div');
      const f = tmpJs('f');
      const corps = exprAvecRangs(expr.cible, f, termesVar, constVar, rangs, x);
      return `{ const ${div} = Number(${x(expr.diviseur)}); if (${div} === 0) throw new Error('division par zéro dans « optimiser : » (ligne ${expr.ligne}).'); const ${f} = (${echelleCode}) / ${div}; if (${f} !== 0) { ${corps} } }`;
    }
    case 'sommeBoucle': {
      const vJs = nomJs(expr.variable);
      if (expr.liste) {
        const lVar = tmpJs('l');
        const iVar = tmpJs('i');
        const sousRangs = new Map(rangs);
        sousRangs.set(expr.variable, { listeVar: lVar, idxVar: iVar });
        const corps = exprAvecRangs(expr.corps, echelleCode, termesVar, constVar, sousRangs, x);
        return `{ const ${lVar} = ${x(expr.liste)}; for (let ${iVar} = 0; ${iVar} < ${lVar}.length; ${iVar}++) { const ${vJs} = ${lVar}[${iVar}]; ${corps} } }`;
      }
      const deb = tmpJs('deb');
      const fin = tmpJs('fin');
      const sousRangs = new Map(rangs);
      sousRangs.delete(expr.variable);
      const corps = exprAvecRangs(expr.corps, echelleCode, termesVar, constVar, sousRangs, x);
      return `{ const ${deb} = Math.trunc(Number(${x(expr.debut!)})); const ${fin} = Math.trunc(Number(${x(expr.fin!)})); for (let ${vJs} = ${deb}; ${vJs} <= ${fin}; ${vJs}++) { ${corps} } }`;
    }
  }
}

function conditionJs(
  cond: ConditionOptimRI,
  rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
  x: (v: Valeur) => string,
): string {
  switch (cond.genre) {
    case 'ou':
      return `{ genre: 'ou', elements: [${conditionJs(cond.gauche, rangs, x)}, ${conditionJs(cond.droite, rangs, x)}] }`;
    case 'et':
      return `{ genre: 'et', elements: [${conditionJs(cond.gauche, rangs, x)}, ${conditionJs(cond.droite, rangs, x)}] }`;
    case 'non':
      return `{ genre: 'non', valeur: ${conditionJs(cond.valeur, rangs, x)} }`;
    case 'constanteBool':
      return `{ genre: 'constante', valeur: Boolean(${x(cond.valeur)}) }`;
    case 'decisionBool': {
      const arg1 = cond.index1 ? x(cond.index1) : 'undefined';
      const arg2 = cond.index2 ? x(cond.index2) : 'undefined';
      const r1 = cond.index1?.type === 'variable' ? rangs.get(cond.index1.nom) : undefined;
      const r2 = cond.index2?.type === 'variable' ? rangs.get(cond.index2.nom) : undefined;
      const rang1 = r1 ? `{ liste: ${r1.listeVar}, rang: ${r1.idxVar} }` : 'null';
      const rang2 = r2 ? `{ liste: ${r2.listeVar}, rang: ${r2.idxVar} }` : 'null';
      return `{ genre: 'varBool', var: __ctx.col(${chaine(cond.nom)}, ${arg1}, ${rang1}, ${arg2}, ${rang2}, ${cond.ligne}) }`;
    }
    case 'comparaison': {
      const tVar = tmpJs('ct');
      const kVar = tmpJs('ck');
      const g = exprAvecRangs(cond.gauche, '1', tVar, kVar, rangs, x);
      const d = exprAvecRangs(cond.droite, '-1', tVar, kVar, rangs, x);
      return `(() => { const ${tVar} = new Map(); let ${kVar} = 0; ${g} ${d} return __ctx.comparaison(${tVar}, ${chaine(cond.operateur)}, -${kVar}, ${cond.ligne}); })()`;
    }
  }
}

function contrainteJs(
  c: ContrainteOptimRI,
  rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
  x: (v: Valeur) => string,
): string {
  if (c.genre === 'boucle') {
    const vJs = nomJs(c.variable);
    if (c.liste) {
      const lVar = tmpJs('cl');
      const iVar = tmpJs('ci');
      const sousRangs = new Map(rangs);
      sousRangs.set(c.variable, { listeVar: lVar, idxVar: iVar });
      const corps = c.corps.map((s) => contrainteJs(s, sousRangs, x)).join('\n');
      return `{ const ${lVar} = ${x(c.liste)}; for (let ${iVar} = 0; ${iVar} < ${lVar}.length; ${iVar}++) { const ${vJs} = ${lVar}[${iVar}]; ${corps} } }`;
    }
    const deb = tmpJs('cdeb');
    const fin = tmpJs('cfin');
    const sousRangs = new Map(rangs);
    sousRangs.delete(c.variable);
    const corps = c.corps.map((s) => contrainteJs(s, sousRangs, x)).join('\n');
    return `{ const ${deb} = Math.trunc(Number(${x(c.debut!)})); const ${fin} = Math.trunc(Number(${x(c.fin!)})); for (let ${vJs} = ${deb}; ${vJs} <= ${fin}; ${vJs}++) { ${corps} } }`;
  }
  if (c.genre === 'tousDifferents') {
    const arrVar = tmpJs('td');
    if (c.elements) {
      const items = c.elements.map((el) => {
        const tVar = tmpJs('t');
        const kVar = tmpJs('k');
        const body = exprAvecRangs(el, '1', tVar, kVar, rangs, x);
        return `{ const ${tVar} = new Map(); let ${kVar} = 0; ${body} ${arrVar}.push(__ctx.exprAffine(${tVar}, ${kVar}, ${c.ligne})); }`;
      }).join('\n');
      return `{ const ${arrVar} = []; ${items} __ctx.tousDifferents(${arrVar}, ${c.ligne}); }`;
    }
    const vJs = nomJs(c.variable!);
    const tVar = tmpJs('t');
    const kVar = tmpJs('k');
    if (c.liste) {
      const lVar = tmpJs('tdl');
      const iVar = tmpJs('tdi');
      const sousRangs = new Map(rangs);
      sousRangs.set(c.variable!, { listeVar: lVar, idxVar: iVar });
      const body = exprAvecRangs(c.corps!, '1', tVar, kVar, sousRangs, x);
      return `{ const ${arrVar} = []; const ${lVar} = ${x(c.liste)}; for (let ${iVar} = 0; ${iVar} < ${lVar}.length; ${iVar}++) { const ${vJs} = ${lVar}[${iVar}]; const ${tVar} = new Map(); let ${kVar} = 0; ${body} ${arrVar}.push(__ctx.exprAffine(${tVar}, ${kVar}, ${c.ligne})); } __ctx.tousDifferents(${arrVar}, ${c.ligne}); }`;
    }
    const deb = tmpJs('tddeb');
    const fin = tmpJs('tdfin');
    const sousRangs = new Map(rangs);
    sousRangs.delete(c.variable!);
    const body = exprAvecRangs(c.corps!, '1', tVar, kVar, sousRangs, x);
    return `{ const ${arrVar} = []; const ${deb} = Math.trunc(Number(${x(c.debut!)})); const ${fin} = Math.trunc(Number(${x(c.fin!)})); for (let ${vJs} = ${deb}; ${vJs} <= ${fin}; ${vJs}++) { const ${tVar} = new Map(); let ${kVar} = 0; ${body} ${arrVar}.push(__ctx.exprAffine(${tVar}, ${kVar}, ${c.ligne})); } __ctx.tousDifferents(${arrVar}, ${c.ligne}); }`;
  }
  if (c.genre === 'implication') {
    const condCode = conditionJs(c.condition, rangs, x);
    const conseqCode = conditionJs(c.consequence, rangs, x);
    return `__ctx.implication(${condCode}, ${conseqCode}, ${c.ligne});`;
  }
  if (c.genre === 'cardinalite') {
    const elems = c.elements.map((el) => conditionJs(el, rangs, x)).join(', ');
    return `__ctx.cardinalite(${chaine(c.mode)}, Number(${x(c.seuil)}), [${elems}], ${c.ligne});`;
  }
  const tVar = tmpJs('t');
  const kVar = tmpJs('k');
  const g = exprAvecRangs(c.gauche, '1', tVar, kVar, rangs, x);
  const d = exprAvecRangs(c.droite, '-1', tVar, kVar, rangs, x);
  return `{ const ${tVar} = new Map(); let ${kVar} = 0; ${g} ${d} __ctx.contrainte(${tVar}, ${chaine(c.operateur)}, -${kVar}, ${c.ligne}); }`;
}

/** Traduit un bloc `optimiser :` de la RI en appel JS synchrone (`optimiserHumalis(...)`). */
export function optimiserJs(valeur: ValeurOptimRI, x: (v: Valeur) => string): string {
  const decisionsCode = valeur.decisions.map((d) => {
    const champSortie = camel(d.nom);
    const minCode = d.min ? `Number(${x(d.min)})` : 'null';
    const maxCode = d.max ? `Number(${x(d.max)})` : 'null';
    if (d.index1 && d.index2) {
      const v1 = nomJs(d.index1.variable);
      const v2 = nomJs(d.index2.variable);
      return `{ nom: ${chaine(d.nom)}, champ: ${chaine(champSortie)}, arite: 2, sorte: ${chaine(d.sorte)}, liste1: ${x(d.index1.liste)}, liste2: ${x(d.index2.liste)}, bornes: (${v1}, ${v2}) => [${minCode}, ${maxCode}], ligne: ${d.ligne} }`;
    }
    if (d.index1) {
      const v1 = nomJs(d.index1.variable);
      return `{ nom: ${chaine(d.nom)}, champ: ${chaine(champSortie)}, arite: 1, sorte: ${chaine(d.sorte)}, liste1: ${x(d.index1.liste)}, bornes: (${v1}) => [${minCode}, ${maxCode}], ligne: ${d.ligne} }`;
    }
    return `{ nom: ${chaine(d.nom)}, champ: ${chaine(champSortie)}, arite: 0, sorte: ${chaine(d.sorte)}, bornes: () => [${minCode}, ${maxCode}], ligne: ${d.ligne} }`;
  }).join(', ');

  const rangsVides = new Map<string, { listeVar: string; idxVar: string }>();
  const objectifCode = valeur.objectif
    ? `{ sens: ${chaine(valeur.objectif.sens)}, remplir: (__ctx) => { const __to = new Map(); let __ko = 0; ${exprAvecRangs(valeur.objectif.expression, '1', '__to', '__ko', rangsVides, x)} return { termes: __to, constante: __ko }; } }`
    : 'null';

  const contraintesCode = `(__ctx) => {\n${valeur.contraintes.map((c) => contrainteJs(c, rangsVides, x)).join('\n')}\n}`;
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : '30';

  return `optimiserHumalis({ moteur: ${chaine(valeur.moteur)}, decisions: [${decisionsCode}], objectif: ${objectifCode}, contraintes: ${contraintesCode}, delai: ${delaiCode}, ligne: ${valeur.ligne} })`;
}

/** Traduit `resoudre fichier modele "…"` en appel JS synchrone. */
export function fichierModeleJs(valeur: ValeurFichierModeleRI, x: (v: Valeur) => string): string {
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : '30';
  return `resoudreFichierModeleHumalis(${chaine(valeur.chemin)}, ${delaiCode}, ${valeur.ligne})`;
}

/** Traduit `planifier tournees :` en appel JS synchrone (`planifierTourneesHumalis(...)`). */
export function tourneesJs(valeur: ValeurTourneesRI, x: (v: Valeur) => string): string {
  const depotCode = valeur.depot ? `Number(${x(valeur.depot)})` : '1';
  const arretsCode = valeur.arrets ? x(valeur.arrets) : 'null';
  const nbVehCode = valeur.nbVehicules ? `Number(${x(valeur.nbVehicules)})` : 'null';
  const capUniCode = valeur.capaciteUniforme ? `Number(${x(valeur.capaciteUniforme)})` : 'null';
  const capsListeCode = valeur.capacitesListe ? x(valeur.capacitesListe) : 'null';
  const distCode = x(valeur.distances);
  const durCode = valeur.durees ? x(valeur.durees) : 'null';
  const demCode = valeur.champDemande ? chaine(camel(valeur.champDemande)) : 'null';
  const fenDebCode = valeur.champFenetreDebut ? chaine(camel(valeur.champFenetreDebut)) : 'null';
  const fenFinCode = valeur.champFenetreFin ? chaine(camel(valeur.champFenetreFin)) : 'null';
  const serviceCode = valeur.dureeService ? `Number(${x(valeur.dureeService)})` : '0';
  const coutFixeCode = valeur.coutFixeVehicule ? `Number(${x(valeur.coutFixeVehicule)})` : '0';
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : '30';
  return `planifierTourneesHumalis({ depot: ${depotCode}, arrets: ${arretsCode}, nbVehicules: ${nbVehCode}, capaciteUniforme: ${capUniCode}, capacitesListe: ${capsListeCode}, distances: ${distCode}, durees: ${durCode}, champDemande: ${demCode}, champFenetreDebut: ${fenDebCode}, champFenetreFin: ${fenFinCode}, dureeService: ${serviceCode}, sansRetour: ${valeur.sansRetourAuDepot}, coutFixe: ${coutFixeCode}, delai: ${delaiCode}, ligne: ${valeur.ligne} })`;
}

/**
 * Runtime Node d'optimisation (HiGHS 1.16.0 WASM dans un `worker_threads` avec `Atomics.wait` et garde-fou de délai).
 * Inclus uniquement quand le programme emploie `optimiser :` ou `resoudre fichier modele`.
 */
export const OPTIM_NODE_JS = String.raw`
// ─── L'optimisation mathématique dans Node (HiGHS WASM en worker_threads) ─

const OPTIM_MAX_VARS_HUMALIS = 500000;
const OPTIM_MAX_ROWS_HUMALIS = 1000000;
const OPTIM_TAILLE_MAX_FICHIER_HUMALIS = 10 * 1024 * 1024;

let travailleurOptimHumalis = null;

function trouverModuleHighsHumalis() {
  const candidats = [];
  const ici = dossierOptimHumalis(cheminDeUrlOptimHumalis(import.meta.url));
  candidats.push(joindreOptimHumalis(ici, 'highs', 'highs.mjs'));
  if (process.env.HUMALIS_HIGHS_JS) candidats.push(process.env.HUMALIS_HIGHS_JS);
  const cache = process.env.HUMALIS_CACHE
    || (plateformeOptimHumalis() === 'darwin'
      ? joindreOptimHumalis(accueilOptimHumalis(), 'Library', 'Caches', 'humalis')
      : plateformeOptimHumalis() === 'win32'
        ? joindreOptimHumalis(process.env.LOCALAPPDATA || joindreOptimHumalis(accueilOptimHumalis(), 'AppData', 'Local'), 'humalis')
        : joindreOptimHumalis(process.env.XDG_CACHE_HOME || joindreOptimHumalis(accueilOptimHumalis(), '.cache'), 'humalis'));
  candidats.push(joindreOptimHumalis(cache, 'highs', 'npm-1.16.0', 'package', 'build', 'highs.mjs'));
  for (const c of candidats) {
    if (existsSync(c)) return urlDeCheminOptimHumalis(c).href;
  }
  for (const base of [ici + '/', process.cwd() + '/']) {
    try {
      return urlDeCheminOptimHumalis(requireOptimHumalis(base).resolve('highs')).href;
    } catch {
      // Suivant.
    }
  }
  throw new Error("le moteur d'optimisation HiGHS (paquet « highs » 1.16.0) est introuvable : compilez avec « humalis compile --cible programme » ou placez le dossier « highs » à côté du programme.");
}

const CODE_TRAVAILLEUR_OPTIM_HUMALIS = ${'`'}
import { workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
const { port, signal, moduleUrl } = workerData;
const repondre = (rep) => {
  port.postMessage(rep);
  Atomics.store(signal, 0, 1);
  Atomics.notify(signal, 0);
};
let highsPromise;
async function obtenirHighs() {
  if (!highsPromise) {
    highsPromise = (async () => {
      const mod = await import(moduleUrl);
      const loadHighs = mod.default ?? mod;
      return await loadHighs();
    })();
  }
  return await highsPromise;
}
function extraireResultat(highs, model, aObjectif, types, lireNoms, estMip) {
  let ms = model.getModelStatus();
  const C = highs.constants.modelStatus;
  if (ms === C.unboundedOrInfeasible) {
    model.options.set({ presolve: 'off' });
    model.run();
    ms = model.getModelStatus();
  }
  let duree = 0;
  try { duree = Number(model.getRunTime()) || 0; } catch {}
  if (!Number.isFinite(duree) || duree < 0) duree = 0;
  let primalStatus = 0;
  try { primalStatus = Number(model.info.get('primal_solution_status')) || 0; } catch {}
  const aSol = primalStatus === highs.constants.solutionStatus.feasible;

  let statut;
  let ecart = 0;
  if (ms === C.optimal || ms === C.modelEmpty) {
    statut = 'optimal';
    ecart = 0;
  } else if (ms === C.infeasible) {
    return { statut: 'impossible', objectif: null, ecart: 0, duree, valeurs: null, noms: null };
  } else if (ms === C.unbounded) {
    return { statut: 'non borne', objectif: null, ecart: 0, duree, valeurs: null, noms: null };
  } else if (ms === C.unboundedOrInfeasible) {
    return { statut: 'impossible', objectif: null, ecart: 0, duree, valeurs: null, noms: null };
  } else if (ms === C.timeLimit || ms === C.iterationLimit || ms === C.solutionLimit || ms === C.interrupt || ms === C.highsInterrupt || ms === C.objectiveBound || ms === C.objectiveTarget) {
    if (!aSol) {
      return { statut: 'temps depasse', objectif: null, ecart: 0, duree, valeurs: null, noms: null };
    }
    statut = 'realisable';
    if (estMip) {
      try {
        const g = Number(model.info.get('mip_gap'));
        if (Number.isFinite(g) && g >= 0) ecart = g;
      } catch {}
    }
  } else {
    return { erreur: 'le solveur HiGHS s’est arrêté avec le statut ' + String(ms) + '.' };
  }

  let objectif = null;
  if (aObjectif) {
    const o = Number(model.getObjectiveValue());
    objectif = Object.is(o, -0) ? 0 : o;
  }
  const sol = model.getSolution();
  const colVal = sol.colValue;
  const n = colVal.length;
  const valeurs = new Array(n);
  for (let i = 0; i < n; i++) {
    let v = Number(colVal[i]);
    if (types && (types[i] === 'entier' || types[i] === 'booleen')) v = Math.round(v);
    valeurs[i] = Object.is(v, -0) ? 0 : v;
  }
  let noms = null;
  if (lireNoms) {
    noms = new Array(n);
    for (let i = 0; i < n; i++) {
      let nom = '';
      try { nom = String(model.getColName(i) || ''); } catch {}
      noms[i] = nom || ('x' + (i + 1));
    }
  }
  return { statut, objectif, ecart, duree, valeurs, noms };
}

port.on('message', async (req) => {
  try {
    const highs = await obtenirHighs();
    const limite = req.delai > 0 && Number.isFinite(req.delai) ? req.delai : 30;
    const opts = { output_flag: false, time_limit: limite };
    if (req.deterministe) opts.random_seed = 42;
    if (req.genre === 'fichier') {
      const format = req.format;
      const data = format === 'lp' ? readFileSync(req.chemin, 'utf8') : new Uint8Array(readFileSync(req.chemin));
      const rep = highs.withModel({ format, data }, (model) => {
        model.options.set(opts);
        model.run();
        return extraireResultat(highs, model, true, null, true, true);
      });
      return repondre(rep);
    }
    const rep = highs.withModel((model) => {
      model.options.set(opts);
      const aObj = req.sens !== 'aucun';
      model.changeObjectiveSense(req.sens === 'maximiser' ? highs.constants.objectiveSense.maximize : highs.constants.objectiveSense.minimize);
      if (aObj && req.constante) model.changeObjectiveOffset(req.constante);
      const inf = highs.infinity;
      let estMip = false;
      for (let i = 0; i < req.variables.length; i++) {
        const v = req.variables[i];
        const lb = v.basse === null ? -inf : v.basse;
        const ub = v.haute === null ? inf : v.haute;
        model.addVar(lb, ub);
        if (aObj && v.cout !== 0) model.changeColCost(i, v.cout);
        if (v.type === 'entier' || v.type === 'booleen') {
          model.changeColIntegrality(i, highs.constants.variableType.integer);
          estMip = true;
        }
      }
      for (const c of req.contraintes) {
        const lb = c.basse === null ? -inf : c.basse;
        const ub = c.haute === null ? inf : c.haute;
        model.addRow(lb, ub, { indices: c.indices, values: c.valeurs });
      }
      model.run();
      const types = req.variables.map((v) => v.type);
      return extraireResultat(highs, model, aObj, types, false, estMip);
    });
    repondre(rep);
  } catch (erreur) {
    repondre({ erreur: String(erreur?.message ?? erreur) });
  }
});
${'`'};

function obtenirTravailleurOptimHumalis() {
  if (travailleurOptimHumalis) return travailleurOptimHumalis;
  const moduleUrl = trouverModuleHighsHumalis();
  const signal = new Int32Array(new SharedArrayBuffer(8));
  const { port1, port2 } = new CanalOptimHumalis();
  const worker = new WorkerOptimHumalis(CODE_TRAVAILLEUR_OPTIM_HUMALIS, {
    eval: true,
    type: 'module',
    workerData: { port: port2, signal, moduleUrl },
    transferList: [port2],
  });
  worker.unref();
  port1.unref();
  travailleurOptimHumalis = { worker, port1, signal };
  return travailleurOptimHumalis;
}

function appelerHighsHumalis(requete, delaiSec) {
  const { worker, port1, signal } = obtenirTravailleurOptimHumalis();
  const debut = performance.now();
  Atomics.store(signal, 0, 0);
  port1.postMessage(requete);
  // Garde-fou côté fil principal : délai solveur + marge de démarrage WASM.
  const gardeFouMs = Math.max(2000, Math.ceil(delaiSec * 1000) + 5000);
  const attente = Atomics.wait(signal, 0, 0, gardeFouMs);
  if (attente === 'timed-out') {
    travailleurOptimHumalis = null;
    try { worker.terminate(); } catch {}
    try { port1.close(); } catch {}
    return { statut: 'temps depasse', objectif: null, ecart: 0, duree: (performance.now() - debut) / 1000, valeurs: null, noms: null };
  }
  const msg = lirePortOptimHumalis(port1)?.message;
  if (!msg) throw new Error("le moteur d'optimisation n'a renvoyé aucune réponse.");
  if (msg.erreur) throw new Error(msg.erreur);
  return msg;
}

function trouverCliOrToolsHumalis() {
  const exe = plateformeOptimHumalis() === 'win32' ? 'humalis-ortools-cli.exe' : 'humalis-ortools-cli';
  const ici = dossierOptimHumalis(cheminDeUrlOptimHumalis(import.meta.url));
  const candidats = [joindreOptimHumalis(ici, 'ortools', exe)];
  if (process.env.HUMALIS_ORTOOLS_CLI) candidats.push(process.env.HUMALIS_ORTOOLS_CLI);
  const cache = process.env.HUMALIS_CACHE
    || (plateformeOptimHumalis() === 'darwin'
      ? joindreOptimHumalis(accueilOptimHumalis(), 'Library', 'Caches', 'humalis')
      : plateformeOptimHumalis() === 'win32'
        ? joindreOptimHumalis(process.env.LOCALAPPDATA || joindreOptimHumalis(accueilOptimHumalis(), 'AppData', 'Local'), 'humalis')
        : joindreOptimHumalis(process.env.XDG_CACHE_HOME || joindreOptimHumalis(accueilOptimHumalis(), '.cache'), 'humalis'));
  const dossierOr = joindreOptimHumalis(cache, 'ortools');
  const suffixe = '-' + plateformeOptimHumalis() + '-' + archOptimHumalis();
  if (existsSync(dossierOr)) {
    try {
      const entrees = listerDossierOptimHumalis(dossierOr)
        .filter((n) => n.startsWith('enveloppe-') && n.endsWith(suffixe))
        .map((n) => {
          const p = joindreOptimHumalis(dossierOr, n, exe);
          return existsSync(p) ? { p, m: statOptimHumalis(p).mtimeMs } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.m - a.m);
      for (const e of entrees) candidats.push(e.p);
    } catch {}
  }
  for (const c of candidats) {
    if (existsSync(c)) return c;
  }
  throw new Error("le moteur d'optimisation OR-Tools (humalis-ortools-cli) est introuvable : compilez avec « humalis compile --cible programme » ou placez le dossier « ortools » à côté du programme.");
}

function appelerOrToolsHumalis(requete, delaiSec) {
  const cli = trouverCliOrToolsHumalis();
  const debut = performance.now();
  const gardeFouMs = Math.max(3000, Math.ceil(delaiSec * 1000) + 5000);
  const fini = spawnSync(cli, [], {
    input: JSON.stringify(requete),
    encoding: 'utf8',
    timeout: gardeFouMs,
    killSignal: 'SIGKILL',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (fini.error) {
    if (fini.error.code === 'ETIMEDOUT') {
      return { statut: 'temps depasse', objectif: null, ecart: 0, duree: (performance.now() - debut) / 1000, valeurs: null, tournees: [], debuts: null, fins: null };
    }
    throw new Error("impossible de lancer le moteur OR-Tools : " + fini.error.message);
  }
  const brut = (fini.stdout || '').trim();
  if (!brut) {
    throw new Error("le moteur OR-Tools n'a renvoyé aucune réponse" + (fini.stderr ? ' (' + fini.stderr.trim().slice(0, 200) + ')' : '') + '.');
  }
  const rep = JSON.parse(brut);
  if (rep.erreur) throw new Error(rep.erreur);
  return rep;
}

function echelleEntiereHumalis(nombres) {
  let echelle = 1;
  for (let k = 0; k <= 6; k++) {
    let ok = true;
    for (const v of nombres) {
      if (!Number.isFinite(v)) continue;
      const prod = v * echelle;
      if (Math.abs(prod - Math.round(prod)) > 1e-6) { ok = false; break; }
    }
    if (ok) return echelle;
    echelle *= 10;
  }
  return 1000000;
}

function optimiserHumalis(spec) {
  const delai = spec.delai;
  if (!Number.isFinite(delai) || delai <= 0) {
    throw new Error('le délai de « en au plus … secondes » doit être strictement supérieur à 0 (ligne ' + spec.ligne + ').');
  }
  const estCpSat = spec.moteur === 'cpsat';
  const variables = [];
  const infos = new Map();
  for (const d of spec.decisions) {
    const debut = variables.length;
    const ajouterUne = (min, max) => {
      if (variables.length >= OPTIM_MAX_VARS_HUMALIS) {
        throw new Error('le modèle dépasse le plafond de variables autorisé (ligne ' + d.ligne + ').');
      }
      let lb = min === null ? null : Number(min);
      let ub = max === null ? null : Number(max);
      if (d.sorte === 'booleen') { lb = 0; ub = 1; }
      if ((lb !== null && !Number.isFinite(lb)) || (ub !== null && !Number.isFinite(ub))) {
        throw new Error('borne invalide pour la décision « ' + d.nom + ' » (ligne ' + d.ligne + ').');
      }
      if (estCpSat) {
        if (lb === null || ub === null) {
          throw new Error('la décision « ' + d.nom + ' » doit avoir une borne basse et une borne haute pour une résolution combinatoire (ligne ' + d.ligne + ').');
        }
        lb = Math.ceil(lb - 1e-9);
        ub = Math.floor(ub + 1e-9);
      }
      if (lb !== null && ub !== null && lb > ub) {
        throw new Error('les bornes de la décision « ' + d.nom + ' » sont inversées (' + lb + ' > ' + ub + ', ligne ' + d.ligne + ').');
      }
      variables.push({ basse: lb, haute: ub, cout: 0, type: d.sorte === 'nombre' ? 'continu' : d.sorte, booleen: d.sorte === 'booleen' });
    };
    if (d.arite === 0) {
      const [mn, mx] = d.bornes();
      ajouterUne(mn, mx);
      infos.set(d.nom, { ...d, debut, n1: 1, n2: 1 });
    } else if (d.arite === 1) {
      const l1 = d.liste1;
      if (!Array.isArray(l1)) throw new Error('« choisir ' + d.nom + ' » attend une liste (ligne ' + d.ligne + ').');
      for (let i = 0; i < l1.length; i++) {
        const [mn, mx] = d.bornes(l1[i]);
        ajouterUne(mn, mx);
      }
      infos.set(d.nom, { ...d, debut, n1: l1.length, n2: 1 });
    } else {
      const l1 = d.liste1;
      const l2 = d.liste2;
      if (!Array.isArray(l1) || !Array.isArray(l2)) throw new Error('« choisir ' + d.nom + ' » attend deux listes (ligne ' + d.ligne + ').');
      for (let i = 0; i < l1.length; i++) {
        for (let j = 0; j < l2.length; j++) {
          const [mn, mx] = d.bornes(l1[i], l2[j]);
          ajouterUne(mn, mx);
        }
      }
      infos.set(d.nom, { ...d, debut, n1: l1.length, n2: l2.length });
    }
  }

  const trouverIndice = (liste, valeur, rangInfo, nom, ligne) => {
    if (rangInfo && rangInfo.liste === liste && rangInfo.rang >= 0 && rangInfo.rang < liste.length) return rangInfo.rang;
    const direct = liste.indexOf(valeur);
    if (direct >= 0) return direct;
    for (let i = 0; i < liste.length; i++) {
      if (egauxHumalis(liste[i], valeur)) return i;
    }
    throw new Error('élément introuvable dans l’index de la décision « ' + nom + ' » (ligne ' + ligne + ').');
  };

  const resoudreCol = (nom, idx1, rang1, idx2, rang2, ligne) => {
    const info = infos.get(nom);
    if (!info) throw new Error('décision inconnue « ' + nom + ' » (ligne ' + ligne + ').');
    if (info.arite === 0) return info.debut;
    if (info.arite === 1) return info.debut + trouverIndice(info.liste1, idx1, rang1, nom, ligne);
    const i = trouverIndice(info.liste1, idx1, rang1, nom, ligne);
    const j = trouverIndice(info.liste2, idx2, rang2, nom, ligne);
    return info.debut + i * info.n2 + j;
  };

  const contraintes = [];
  const contraintesCp = [];
  const ctx = {
    col: resoudreCol,
    terme(termes, nom, coeff, idx1, rang1, idx2, rang2, ligne) {
      if (coeff === 0) return;
      if (!Number.isFinite(coeff)) throw new Error('coefficient invalide dans « optimiser : » (ligne ' + ligne + ').');
      const col = resoudreCol(nom, idx1, rang1, idx2, rang2, ligne);
      termes.set(col, (termes.get(col) ?? 0) + coeff);
    },
    exprAffine(termes, constante, ligne) {
      if (!Number.isFinite(constante)) throw new Error('constante invalide dans « optimiser : » (ligne ' + ligne + ').');
      const indices = [];
      const bruts = [];
      for (const [k, v] of termes) { if (v !== 0) { indices.push(k); bruts.push(v); } }
      const ech = echelleEntiereHumalis([...bruts, constante]);
      return { indices, coeffs: bruts.map((v) => Math.round(v * ech)), constante: Math.round(constante * ech) };
    },
    comparaison(termes, op, rhs, ligne) {
      if (!Number.isFinite(rhs)) throw new Error('constante invalide dans une condition (ligne ' + ligne + ').');
      const indices = [];
      const bruts = [];
      for (const [k, v] of termes) { if (v !== 0) { indices.push(k); bruts.push(v); } }
      const ech = echelleEntiereHumalis([...bruts, rhs]);
      return { genre: 'comparaison', indices, coeffs: bruts.map((v) => Math.round(v * ech)), rhs: Math.round(rhs * ech), op };
    },
    tousDifferents(expressions, ligne) {
      if (contraintesCp.length >= OPTIM_MAX_ROWS_HUMALIS) throw new Error('le modèle dépasse le plafond de contraintes autorisé (ligne ' + ligne + ').');
      contraintesCp.push({ genre: 'tousDifferents', expressions });
    },
    implication(condition, consequence, ligne) {
      if (contraintesCp.length >= OPTIM_MAX_ROWS_HUMALIS) throw new Error('le modèle dépasse le plafond de contraintes autorisé (ligne ' + ligne + ').');
      contraintesCp.push({ genre: 'implication', condition, consequence });
    },
    cardinalite(mode, seuil, elements, ligne) {
      if (!Number.isFinite(seuil)) throw new Error('seuil invalide dans une contrainte de cardinalité (ligne ' + ligne + ').');
      const k = Math.round(seuil);
      const basse = mode === 'auPlus' ? 0 : k;
      const haute = mode === 'auMoins' ? elements.length : k;
      contraintesCp.push({ genre: 'cardinalite', elements, basse, haute });
    },
    contrainte(termes, op, rhs, ligne) {
      if (contraintes.length + contraintesCp.length >= OPTIM_MAX_ROWS_HUMALIS) {
        throw new Error('le modèle dépasse le plafond de contraintes autorisé (ligne ' + ligne + ').');
      }
      if (!Number.isFinite(rhs)) throw new Error('constante invalide dans une contrainte (ligne ' + ligne + ').');
      const indices = [];
      const valeurs = [];
      for (const [k, v] of termes) {
        if (v !== 0) { indices.push(k); valeurs.push(v); }
      }
      if (estCpSat) {
        const ech = echelleEntiereHumalis([...valeurs, rhs]);
        const coeffs = valeurs.map((v) => Math.round(v * ech));
        const r = Math.round(rhs * ech);
        contraintesCp.push({
          genre: 'lineaire',
          indices,
          coeffs,
          basse: op === '<=' ? null : r,
          haute: op === '>=' ? null : r,
        });
      } else {
        const basse = op === '<=' ? null : rhs;
        const haute = op === '>=' ? null : rhs;
        contraintes.push({ indices, valeurs, basse, haute });
      }
    },
  };

  let sens = 'aucun';
  let constanteObj = 0;
  let objCp = null;
  if (spec.objectif) {
    sens = spec.objectif.sens;
    const obj = spec.objectif.remplir(ctx);
    constanteObj = obj.constante;
    if (estCpSat) {
      const indices = [];
      const bruts = [];
      for (const [col, coeff] of obj.termes) {
        if (coeff !== 0) { indices.push(col); bruts.push(coeff); }
      }
      const ech = echelleEntiereHumalis([...bruts, constanteObj]);
      objCp = {
        sens,
        indices,
        coeffs: bruts.map((v) => Math.round(v * ech)),
        constante: Math.round(constanteObj * ech),
        echelle: ech,
      };
    } else {
      for (const [col, coeff] of obj.termes) {
        variables[col].cout = coeff;
      }
    }
  }
  spec.contraintes(ctx);

  const rep = estCpSat
    ? appelerOrToolsHumalis({
        genre: 'cpsat',
        variables: variables.map((v) => ({ basse: v.basse, haute: v.haute, booleen: v.booleen })),
        contraintes: contraintesCp,
        objectif: objCp,
        delai,
        deterministe: true,
      }, delai)
    : appelerHighsHumalis({
        genre: 'modele',
        sens,
        constante: constanteObj,
        variables,
        contraintes,
        delai,
        deterministe: true,
      }, delai);

  const solution = {};
  for (const d of spec.decisions) {
    const info = infos.get(d.nom);
    const convertir = (v) => (d.sorte === 'booleen' ? v >= 0.5 : v);
    if (!rep.valeurs) {
      solution[d.champ] = d.arite === 0 ? null : [];
    } else if (d.arite === 0) {
      solution[d.champ] = convertir(rep.valeurs[info.debut]);
    } else if (d.arite === 1) {
      const arr = new Array(info.n1);
      for (let i = 0; i < info.n1; i++) arr[i] = convertir(rep.valeurs[info.debut + i]);
      solution[d.champ] = arr;
    } else {
      const mat = new Array(info.n1);
      for (let i = 0; i < info.n1; i++) {
        const ligneMat = new Array(info.n2);
        for (let j = 0; j < info.n2; j++) ligneMat[j] = convertir(rep.valeurs[info.debut + i * info.n2 + j]);
        mat[i] = ligneMat;
      }
      solution[d.champ] = mat;
    }
  }

  return {
    statut: rep.statut,
    objectif: rep.objectif,
    ecart: rep.ecart,
    duree: rep.duree,
    solution,
  };
}

function resoudreFichierModeleHumalis(chemin, delai, ligne) {
  if (!Number.isFinite(delai) || delai <= 0) {
    throw new Error('le délai de « en au plus … secondes » doit être strictement supérieur à 0 (ligne ' + ligne + ').');
  }
  const texte = String(chemin);
  if (!texte || texte.startsWith('/') || texte.startsWith('\\') || /^[A-Za-z]:/.test(texte) || texte.split(/[\\/]/).includes('..')) {
    throw new Error('« resoudre fichier modele » n’accepte qu’un chemin relatif au projet sans « .. » (ligne ' + ligne + ').');
  }
  const ext = texte.toLowerCase().endsWith('.lp') ? 'lp' : texte.toLowerCase().endsWith('.mps') ? 'mps' : null;
  if (!ext) {
    throw new Error('« resoudre fichier modele » n’accepte que les fichiers .lp ou .mps (ligne ' + ligne + ').');
  }
  let st;
  try {
    st = statOptimHumalis(texte);
  } catch {
    throw new Error('fichier modèle introuvable : « ' + texte + ' » (ligne ' + ligne + ').');
  }
  if (!st.isFile()) {
    throw new Error('« ' + texte + ' » n’est pas un fichier ordinaire (ligne ' + ligne + ').');
  }
  if (st.size > OPTIM_TAILLE_MAX_FICHIER_HUMALIS) {
    throw new Error('le fichier modèle « ' + texte + ' » dépasse la taille maximale autorisée de 10 Mo (ligne ' + ligne + ').');
  }
  const rep = appelerHighsHumalis({
    genre: 'fichier',
    chemin: texte,
    format: ext,
    delai,
    deterministe: true,
  }, delai);
  const solution = {};
  if (rep.valeurs && rep.noms) {
    for (let i = 0; i < rep.valeurs.length; i++) solution[rep.noms[i]] = rep.valeurs[i];
  }
  return {
    statut: rep.statut,
    objectif: rep.objectif,
    ecart: rep.ecart,
    duree: rep.duree,
    solution,
  };
}

function planifierTourneesHumalis(spec) {
  const delai = spec.delai;
  if (!Number.isFinite(delai) || delai <= 0) {
    throw new Error('le délai de « en au plus … secondes » doit être strictement supérieur à 0 (ligne ' + spec.ligne + ').');
  }
  const matDist = spec.distances;
  if (!Array.isArray(matDist) || matDist.length === 0 || !Array.isArray(matDist[0])) {
    throw new Error('« distances » doit être une matrice carrée non vide (ligne ' + spec.ligne + ').');
  }
  const n = matDist.length;
  const distBrut = new Array(n * n);
  for (let i = 0; i < n; i++) {
    if (!Array.isArray(matDist[i]) || matDist[i].length !== n) {
      throw new Error('la matrice « distances » doit être carrée (' + n + ' × ' + n + ', ligne ' + spec.ligne + ').');
    }
    for (let j = 0; j < n; j++) {
      const v = Number(matDist[i][j]);
      if (!Number.isFinite(v) || v < 0) throw new Error('distance invalide dans « distances » (ligne ' + spec.ligne + ').');
      distBrut[i * n + j] = v;
    }
  }

  let durBrut = null;
  if (spec.durees !== null) {
    const matDur = spec.durees;
    if (!Array.isArray(matDur) || matDur.length !== n) {
      throw new Error('la matrice « durees » doit avoir la même taille que « distances » (' + n + ' × ' + n + ', ligne ' + spec.ligne + ').');
    }
    durBrut = new Array(n * n);
    for (let i = 0; i < n; i++) {
      if (!Array.isArray(matDur[i]) || matDur[i].length !== n) {
        throw new Error('la matrice « durees » doit être carrée (' + n + ' × ' + n + ', ligne ' + spec.ligne + ').');
      }
      for (let j = 0; j < n; j++) {
        const v = Number(matDur[i][j]);
        if (!Number.isFinite(v) || v < 0) throw new Error('durée invalide dans « durees » (ligne ' + spec.ligne + ').');
        durBrut[i * n + j] = v;
      }
    }
  }

  const depot0 = Math.trunc(spec.depot) - 1;
  if (!Number.isFinite(depot0) || depot0 < 0 || depot0 >= n) {
    throw new Error('l’indice de « depot » doit être compris entre 1 et ' + n + ' (ligne ' + spec.ligne + ').');
  }

  let nbVehicules;
  let capacites = null;
  if (spec.capacitesListe !== null) {
    if (!Array.isArray(spec.capacitesListe) || spec.capacitesListe.length === 0) {
      throw new Error('« vehicules avec capacites » attend une liste non vide de capacités (ligne ' + spec.ligne + ').');
    }
    nbVehicules = spec.capacitesListe.length;
    capacites = spec.capacitesListe.map((c) => {
      const v = Number(c);
      if (!Number.isFinite(v) || v < 0) throw new Error('capacité invalide dans « vehicules avec capacites » (ligne ' + spec.ligne + ').');
      return Math.round(v);
    });
  } else {
    nbVehicules = Math.trunc(spec.nbVehicules);
    if (!Number.isFinite(nbVehicules) || nbVehicules < 1) {
      throw new Error('le nombre de véhicules doit être au moins 1 (ligne ' + spec.ligne + ').');
    }
    if (spec.capaciteUniforme !== null) {
      const cap = Number(spec.capaciteUniforme);
      if (!Number.isFinite(cap) || cap < 0) throw new Error('capacité de véhicule invalide (ligne ' + spec.ligne + ').');
      capacites = new Array(nbVehicules).fill(Math.round(cap));
    }
  }

  // Association des fiches d'arrêts aux nœuds 0..n-1.
  const fiches = new Array(n).fill(null);
  if (spec.arrets !== null) {
    if (!Array.isArray(spec.arrets)) throw new Error('« arrets » attend une liste (ligne ' + spec.ligne + ').');
    if (spec.arrets.length === n) {
      for (let i = 0; i < n; i++) fiches[i] = spec.arrets[i];
    } else if (spec.arrets.length === n - 1) {
      let k = 0;
      for (let i = 0; i < n; i++) {
        if (i === depot0) continue;
        fiches[i] = spec.arrets[k++];
      }
    } else {
      throw new Error('le nombre d’arrêts (' + spec.arrets.length + ') ne correspond pas à la matrice « distances » (' + n + ' × ' + n + ', ligne ' + spec.ligne + ').');
    }
  }

  const libelleNoeud = (i) => {
    const f = fiches[i];
    if (f && typeof f === 'object' && typeof f.nom === 'string' && f.nom.length > 0) return f.nom;
    if (typeof f === 'string' && f.length > 0) return f;
    if (i === depot0) return 'Dépôt';
    return 'Arrêt ' + (i + 1);
  };

  let demandes = null;
  if (spec.champDemande !== null) {
    demandes = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      if (i === depot0) continue;
      const f = fiches[i];
      const v = Number(f?.[spec.champDemande]);
      if (!Number.isFinite(v) || v < 0) throw new Error('demande invalide sur l’arrêt ' + (i + 1) + ' (ligne ' + spec.ligne + ').');
      demandes[i] = Math.round(v);
    }
  }

  const echDist = echelleEntiereHumalis([...distBrut, spec.coutFixe]);
  const distances = distBrut.map((v) => Math.round(v * echDist));
  const coutFixe = Math.round(spec.coutFixe * echDist);

  let fenetresDebutBrut = null;
  let fenetresFinBrut = null;
  if (spec.champFenetreDebut !== null && spec.champFenetreFin !== null) {
    fenetresDebutBrut = new Array(n).fill(0);
    fenetresFinBrut = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const f = fiches[i];
      if (!f && i === depot0) continue;
      const d0 = Number(f?.[spec.champFenetreDebut]);
      const d1 = Number(f?.[spec.champFenetreFin]);
      if (!Number.isFinite(d0) || !Number.isFinite(d1)) throw new Error('fenêtre horaire invalide sur l’arrêt ' + (i + 1) + ' (ligne ' + spec.ligne + ').');
      fenetresDebutBrut[i] = d0;
      fenetresFinBrut[i] = d1;
    }
  }

  const baseDur = durBrut ?? distBrut;
  const echDur = echelleEntiereHumalis([
    ...baseDur,
    spec.dureeService,
    ...(fenetresDebutBrut ?? []),
    ...(fenetresFinBrut ?? []),
  ]);
  const durees = durBrut ? durBrut.map((v) => Math.round(v * echDur)) : (echDur !== echDist ? distBrut.map((v) => Math.round(v * echDur)) : null);
  const fenetresDebut = fenetresDebutBrut ? fenetresDebutBrut.map((v) => Math.round(v * echDur)) : null;
  const fenetresFin = fenetresFinBrut ? fenetresFinBrut.map((v) => Math.round(v * echDur)) : null;
  const dureeService = Math.round(spec.dureeService * echDur);

  const req = {
    genre: 'tournees',
    nbNoeuds: n,
    depot: depot0,
    nbVehicules,
    distances,
    echelleDistance: echDist,
    echelleDuree: echDur,
    dureeService,
    sansRetour: Boolean(spec.sansRetour),
    coutFixe,
    delai,
    deterministe: true,
  };
  if (durees) req.durees = durees;
  if (demandes && capacites) { req.demandes = demandes; req.capacites = capacites; }
  if (fenetresDebut && fenetresFin) { req.fenetresDebut = fenetresDebut; req.fenetresFin = fenetresFin; }

  const rep = appelerOrToolsHumalis(req, delai);
  const tournees = [];
  for (const t of (rep.tournees || [])) {
    if (!t.indices.some((idx) => idx !== depot0)) continue;
    tournees.push({
      vehicule: t.vehicule,
      etapes: t.indices.map(libelleNoeud),
      indices: t.indices.map((idx) => idx + 1),
      distance: t.distance,
      charge: t.charge,
      horaires: t.horaires || [],
    });
  }
  return {
    statut: rep.statut,
    distanceTotale: rep.distance_totale ?? 0,
    duree: rep.duree ?? 0,
    tournees,
  };
}
`;
