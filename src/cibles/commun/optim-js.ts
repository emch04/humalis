/**
 * Optimisation mathématique (Zone 6, étape O1) pour la cible programme Node (--cible programme et `humalis lancer`) :
 * - génère le code JavaScript d'un bloc `optimiser :` et de `resoudre fichier modele "…"` ;
 * - exécute HiGHS (`highs` 1.16.0 WebAssembly, MIT) dans un `worker_threads` avec `Atomics.wait` et garde-fou de délai.
 */
import type { ConditionAffecterRI, ConditionOptimRI, ContrainteOptimRI, ExprLineaireRI, ValeurAffecterRI, ValeurEmploiDuTempsRI, ValeurFichierModeleRI, ValeurOptimRI, ValeurTourneesRI } from '../../ri/optim.js';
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

/** Traduit `planifier emploi du temps :` en appel JS synchrone. */
export function emploiDuTempsJs(valeur: ValeurEmploiDuTempsRI, x: (v: Valeur) => string): string {
  const tachesCode = x(valeur.taches);
  const chDur = chaine(camel(valeur.champDuree));
  const chRes = valeur.champRessource ? chaine(camel(valeur.champRessource)) : 'null';
  const chDeb = valeur.champDebutTot ? chaine(camel(valeur.champDebutTot)) : 'null';
  const chFin = valeur.champFinTard ? chaine(camel(valeur.champFinTard)) : 'null';
  const hor = `Number(${x(valeur.horizon)})`;
  const ordres = `[${valeur.ordres.map((o) => `[${x(o.avant)}, ${x(o.apres)}]`).join(', ')}]`;
  const ordresListes = `[${valeur.ordresListes.map((ol) => x(ol)).join(', ')}]`;
  const indispos = `[${valeur.indispos.map((i) => `{ ressource: ${x(i.ressource)}, debut: Number(${x(i.debut)}), fin: Number(${x(i.fin)}) }`).join(', ')}]`;
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : '30';
  return `planifierEmploiDuTempsHumalis({ taches: ${tachesCode}, champDuree: ${chDur}, champRessource: ${chRes}, champDebutTot: ${chDeb}, champFinTard: ${chFin}, horizon: ${hor}, ordres: ${ordres}, ordresListes: ${ordresListes}, indispos: ${indispos}, objectif: ${chaine(valeur.objectif)}, delai: ${delaiCode}, ligne: ${valeur.ligne} })`;
}

function condAffecterJs(cond: ConditionAffecterRI, x: (v: Valeur) => string): string {
  if (cond.genre === 'ou' || cond.genre === 'et') {
    return `{ genre: ${chaine(cond.genre)}, elements: [${condAffecterJs(cond.gauche, x)}, ${condAffecterJs(cond.droite, x)}] }`;
  }
  if (cond.genre === 'non') {
    return `{ genre: 'non', valeur: ${condAffecterJs(cond.valeur, x)} }`;
  }
  return `{ genre: 'paire', source: ${x(cond.source)}, cible: ${x(cond.cible)} }`;
}

/** Traduit `affecter … a … :` en appel JS synchrone. */
export function affecterJs(valeur: ValeurAffecterRI, x: (v: Valeur) => string): string {
  const coutCode = valeur.cout ? x(valeur.cout) : 'null';
  const reglesCode = `[${valeur.regles.map((r) => `{ liste: ${x(r.liste)}, cote: ${chaine(r.cote)}, min: ${r.min ? `Number(${x(r.min)})` : 'null'}, max: ${r.max ? `Number(${x(r.max)})` : 'null'}, ligne: ${r.ligne} }`).join(', ')}]`;
  const interditsCode = `[${valeur.interdits.map((p) => `[${x(p.source)}, ${x(p.cible)}]`).join(', ')}]`;
  const obligesCode = `[${valeur.obliges.map((p) => `[${x(p.source)}, ${x(p.cible)}]`).join(', ')}]`;
  const logiquesCode = `[${valeur.contraintesLogiques.map((cl) =>
    cl.genre === 'implication'
      ? `{ genre: 'implication', condition: ${condAffecterJs(cl.condition, x)}, consequence: ${condAffecterJs(cl.consequence, x)} }`
      : `{ genre: 'cardinalite', mode: ${chaine(cl.mode)}, seuil: Number(${x(cl.seuil)}), elements: [${cl.elements.map((e) => condAffecterJs(e, x)).join(', ')}] }`,
  ).join(', ')}]`;
  const objCode = valeur.objectif ? chaine(valeur.objectif) : 'null';
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : '30';
  return `affecterHumalis({ moteur: ${chaine(valeur.moteur)}, sources: ${x(valeur.sources)}, cibles: ${x(valeur.cibles)}, cout: ${coutCode}, regles: ${reglesCode}, interdits: ${interditsCode}, obliges: ${obligesCode}, logiques: ${logiquesCode}, objectif: ${objCode}, delai: ${delaiCode}, ligne: ${valeur.ligne} })`;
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

function planifierEmploiDuTempsHumalis(spec) {
  const delai = spec.delai;
  if (!Number.isFinite(delai) || delai <= 0) {
    throw new Error('le délai de « en au plus … secondes » doit être strictement supérieur à 0 (ligne ' + spec.ligne + ').');
  }
  const taches = spec.taches;
  if (!Array.isArray(taches)) throw new Error('« taches » attend une liste (ligne ' + spec.ligne + ').');
  const horizon = Math.round(spec.horizon);
  if (!Number.isFinite(horizon) || horizon <= 0) {
    throw new Error('l’horizon de « planifier emploi du temps : » doit être strictement positif (ligne ' + spec.ligne + ').');
  }
  const n = taches.length;
  const noms = new Array(n);
  const nomsIndex = new Map();
  const durees = new Array(n);
  const resMap = new Map();
  const resNoms = new Array(n);
  const ressources = new Array(n);
  const debutMin = spec.champDebutTot ? new Array(n) : null;
  const finMax = spec.champFinTard ? new Array(n) : null;

  for (let i = 0; i < n; i++) {
    const t = taches[i];
    const nom = (t && typeof t === 'object' && typeof t.nom === 'string' && t.nom.length > 0) ? t.nom : ('Tâche ' + (i + 1));
    noms[i] = nom;
    if (!nomsIndex.has(nom)) nomsIndex.set(nom, i);
    const d = Math.round(Number(t?.[spec.champDuree]));
    if (!Number.isFinite(d) || d < 0) throw new Error('durée invalide pour la tâche « ' + nom + ' » (ligne ' + spec.ligne + ').');
    durees[i] = d;
    if (spec.champRessource) {
      const rNom = String(t?.[spec.champRessource] ?? '');
      resNoms[i] = rNom;
      if (rNom.length > 0) {
        if (!resMap.has(rNom)) resMap.set(rNom, resMap.size);
        ressources[i] = resMap.get(rNom);
      } else {
        ressources[i] = -1;
      }
    } else {
      resNoms[i] = '';
      ressources[i] = -1;
    }
    if (debutMin) {
      const dm = Math.round(Number(t?.[spec.champDebutTot] ?? 0));
      if (!Number.isFinite(dm)) throw new Error('début au plus tôt invalide pour « ' + nom + ' » (ligne ' + spec.ligne + ').');
      debutMin[i] = dm;
    }
    if (finMax) {
      const fm = Math.round(Number(t?.[spec.champFinTard] ?? horizon));
      if (!Number.isFinite(fm)) throw new Error('fin au plus tard invalide pour « ' + nom + ' » (ligne ' + spec.ligne + ').');
      finMax[i] = fm;
    }
  }

  const trouverTache = (ref) => {
    if (typeof ref === 'string' && nomsIndex.has(ref)) return nomsIndex.get(ref);
    if (typeof ref === 'number' && Number.isInteger(ref) && ref >= 1 && ref <= n) return ref - 1;
    for (let i = 0; i < n; i++) if (egauxHumalis(taches[i], ref)) return i;
    throw new Error('tâche inconnue « ' + String(ref) + ' » dans « ordre … avant … » (ligne ' + spec.ligne + ').');
  };

  const ordres = [];
  for (const [av, ap] of spec.ordres) {
    ordres.push({ avant: trouverTache(av), apres: trouverTache(ap) });
  }
  for (const liste of spec.ordresListes) {
    if (!Array.isArray(liste)) throw new Error('« ordres » attend une liste de paires (ligne ' + spec.ligne + ').');
    for (const paire of liste) {
      if (Array.isArray(paire) && paire.length === 2) {
        ordres.push({ avant: trouverTache(paire[0]), apres: trouverTache(paire[1]) });
      } else if (paire && typeof paire === 'object' && 'avant' in paire && 'apres' in paire) {
        ordres.push({ avant: trouverTache(paire.avant), apres: trouverTache(paire.apres) });
      } else {
        throw new Error('chaque élément de « ordres » doit être une paire [avant, apres] (ligne ' + spec.ligne + ').');
      }
    }
  }

  // Vérification de cycle à l'exécution (si ordres dynamiques).
  {
    const adj = Array.from({ length: n }, () => []);
    for (const o of ordres) adj[o.avant].push(o.apres);
    const etat = new Int8Array(n);
    const dfs = (u) => {
      etat[u] = 1;
      for (const v of adj[u]) {
        if (etat[v] === 1) throw new Error('cycle de précédences détecté dans « planifier emploi du temps : » (ligne ' + spec.ligne + ').');
        if (etat[v] === 0) dfs(v);
      }
      etat[u] = 2;
    };
    for (let i = 0; i < n; i++) if (etat[i] === 0) dfs(i);
  }

  const indispos = [];
  for (const ind of spec.indispos) {
    const rNom = String(ind.ressource ?? '');
    if (!resMap.has(rNom)) continue;
    const deb = Math.round(ind.debut);
    const fin = Math.round(ind.fin);
    if (!Number.isFinite(deb) || !Number.isFinite(fin) || deb > fin) {
      throw new Error('plage d’indisponibilité invalide pour « ' + rNom + ' » (ligne ' + spec.ligne + ').');
    }
    indispos.push({ ressource: resMap.get(rNom), debut: deb, fin });
  }

  const req = {
    genre: 'edt',
    nbTaches: n,
    horizon,
    nbRessources: resMap.size,
    durees,
    ressources,
    ordres,
    indispos,
    objectif: spec.objectif,
    delai,
    deterministe: true,
  };
  if (debutMin) req.debutMin = debutMin;
  if (finMax) req.finMax = finMax;

  const rep = appelerOrToolsHumalis(req, delai);
  const etapes = [];
  if (rep.debuts && rep.fins) {
    for (let i = 0; i < n; i++) {
      etapes.push({ nom: noms[i], ressource: resNoms[i], debut: rep.debuts[i], fin: rep.fins[i], _i: i });
    }
    etapes.sort((a, b) => a.debut - b.debut || a.fin - b.fin || a._i - b._i);
    for (const e of etapes) delete e._i;
  }
  return {
    statut: rep.statut,
    dureeTotale: rep.duree_totale ?? 0,
    duree: rep.duree ?? 0,
    etapes,
  };
}

function affecterHumalis(spec) {
  const delai = spec.delai;
  if (!Number.isFinite(delai) || delai <= 0) {
    throw new Error('le délai de « en au plus … secondes » doit être strictement supérieur à 0 (ligne ' + spec.ligne + ').');
  }
  const sources = spec.sources;
  const cibles = spec.cibles;
  if (!Array.isArray(sources) || !Array.isArray(cibles)) {
    throw new Error('« affecter … a … : » attend deux listes (ligne ' + spec.ligne + ').');
  }
  const ns = sources.length;
  const nc = cibles.length;
  const nVars = ns * nc;

  const couts = new Array(nVars).fill(0);
  if (spec.cout !== null) {
    if (!Array.isArray(spec.cout) || spec.cout.length !== ns) {
      throw new Error('la matrice « cout » doit avoir ' + ns + ' lignes et ' + nc + ' colonnes (ligne ' + spec.ligne + ').');
    }
    for (let i = 0; i < ns; i++) {
      if (!Array.isArray(spec.cout[i]) || spec.cout[i].length !== nc) {
        throw new Error('la matrice « cout » doit avoir ' + ns + ' lignes et ' + nc + ' colonnes (ligne ' + spec.ligne + ').');
      }
      for (let j = 0; j < nc; j++) {
        const v = Number(spec.cout[i][j]);
        if (!Number.isFinite(v)) throw new Error('coût invalide dans la matrice « cout » (ligne ' + spec.ligne + ').');
        couts[i * nc + j] = v;
      }
    }
  }

  const trouverElem = (liste, val, quoi, ligne) => {
    const direct = liste.indexOf(val);
    if (direct >= 0) return direct;
    for (let i = 0; i < liste.length; i++) if (egauxHumalis(liste[i], val)) return i;
    throw new Error('élément « ' + String(val) + ' » introuvable dans ' + quoi + ' (ligne ' + ligne + ').');
  };

  const lb = new Array(nVars).fill(0);
  const ub = new Array(nVars).fill(1);
  let impossibleDirect = false;

  for (const [s, c] of spec.interdits) {
    const i = trouverElem(sources, s, 'la liste des sources', spec.ligne);
    const j = trouverElem(cibles, c, 'la liste des cibles', spec.ligne);
    ub[i * nc + j] = 0;
  }
  for (const [s, c] of spec.obliges) {
    const i = trouverElem(sources, s, 'la liste des sources', spec.ligne);
    const j = trouverElem(cibles, c, 'la liste des cibles', spec.ligne);
    lb[i * nc + j] = 1;
    if (lb[i * nc + j] > ub[i * nc + j]) impossibleDirect = true;
  }
  if (impossibleDirect) {
    return { statut: 'impossible', coutTotal: null, objectif: null, duree: 0, affectations: [] };
  }

  const contraintesLin = [];
  for (const r of spec.regles) {
    let estSources;
    if (r.cote === 'sources') estSources = true;
    else if (r.cote === 'cibles') estSources = false;
    else if (r.liste === sources) estSources = true;
    else if (r.liste === cibles) estSources = false;
    else if (egauxHumalis(r.liste, sources)) estSources = true;
    else if (egauxHumalis(r.liste, cibles)) estSources = false;
    else throw new Error('la liste de « chaque element de … recoit » doit être l’une des deux listes de « affecter … a … : » (ligne ' + r.ligne + ').');

    const rMin = r.min === null ? null : Math.round(r.min);
    const rMax = r.max === null ? null : Math.round(r.max);
    if (estSources) {
      for (let i = 0; i < ns; i++) {
        const indices = [];
        for (let j = 0; j < nc; j++) indices.push(i * nc + j);
        contraintesLin.push({ indices, basse: rMin, haute: rMax });
      }
    } else {
      for (let j = 0; j < nc; j++) {
        const indices = [];
        for (let i = 0; i < ns; i++) indices.push(i * nc + j);
        contraintesLin.push({ indices, basse: rMin, haute: rMax });
      }
    }
  }

  let rep;
  if (spec.moteur === 'cpsat') {
    const traduireCond = (cond) => {
      if (cond.genre === 'ou' || cond.genre === 'et') {
        return { genre: cond.genre, elements: cond.elements.map(traduireCond) };
      }
      if (cond.genre === 'non') {
        return { genre: 'non', valeur: traduireCond(cond.valeur) };
      }
      const i = trouverElem(sources, cond.source, 'la liste des sources', spec.ligne);
      const j = trouverElem(cibles, cond.cible, 'la liste des cibles', spec.ligne);
      return { genre: 'varBool', var: i * nc + j };
    };
    const contraintesCp = contraintesLin.map((c) => ({
      genre: 'lineaire',
      indices: c.indices,
      coeffs: c.indices.map(() => 1),
      basse: c.basse,
      haute: c.haute,
    }));
    for (const cl of spec.logiques) {
      if (cl.genre === 'implication') {
        contraintesCp.push({ genre: 'implication', condition: traduireCond(cl.condition), consequence: traduireCond(cl.consequence) });
      } else {
        const k = Math.round(cl.seuil);
        const elems = cl.elements.map(traduireCond);
        contraintesCp.push({
          genre: 'cardinalite',
          elements: elems,
          basse: cl.mode === 'auPlus' ? 0 : k,
          haute: cl.mode === 'auMoins' ? elems.length : k,
        });
      }
    }
    let objCp = null;
    if (spec.objectif) {
      const ech = echelleEntiereHumalis(couts);
      const indices = [];
      const coeffs = [];
      for (let idx = 0; idx < nVars; idx++) {
        if (couts[idx] !== 0) { indices.push(idx); coeffs.push(Math.round(couts[idx] * ech)); }
      }
      objCp = { sens: spec.objectif, indices, coeffs, constante: 0, echelle: ech };
    }
    rep = appelerOrToolsHumalis({
      genre: 'cpsat',
      variables: lb.map((b, idx) => ({ basse: b, haute: ub[idx], booleen: false })),
      contraintes: contraintesCp,
      objectif: objCp,
      delai,
      deterministe: true,
    }, delai);
  } else {
    const sens = spec.objectif ?? 'aucun';
    rep = appelerHighsHumalis({
      genre: 'modele',
      sens,
      constante: 0,
      variables: lb.map((b, idx) => ({ basse: b, haute: ub[idx], cout: couts[idx], type: 'booleen' })),
      contraintes: contraintesLin.map((c) => ({ indices: c.indices, valeurs: c.indices.map(() => 1), basse: c.basse, haute: c.haute })),
      delai,
      deterministe: true,
    }, delai);
  }

  const affectations = [];
  let sommeCout = 0;
  if (rep.valeurs) {
    for (let i = 0; i < ns; i++) {
      for (let j = 0; j < nc; j++) {
        if (rep.valeurs[i * nc + j] >= 0.5) {
          const c = couts[i * nc + j];
          sommeCout += c;
          affectations.push({ source: sources[i], cible: cibles[j], cout: c });
        }
      }
    }
  }
  const coutTotal = rep.valeurs ? (Object.is(sommeCout, -0) ? 0 : sommeCout) : null;
  return {
    statut: rep.statut,
    coutTotal,
    objectif: coutTotal,
    duree: rep.duree ?? 0,
    affectations,
  };
}
`;
