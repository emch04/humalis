/**
 * Optimisation mathématique (Zone 6) pour la cible programme Node (--cible programme et `humalis lancer`)
 * et générateurs d'expressions partagés avec les cibles web, bureau et serveur :
 * - traduit `optimiser :`, `resoudre fichier modele`, `planifier tournees :`, `planifier emploi du temps :` et `affecter … a … :` ;
 * - en programme Node, exécute HiGHS (`highs` 1.16.0 WebAssembly, MIT) dans un `worker_threads` avec `Atomics.wait`
 *   et garde-fou de délai, et OR-Tools 9.15 par le binaire natif `humalis-ortools-cli` avec `SIGKILL` au délai.
 */
import type { ConditionAffecterRI, ConditionOptimRI, ContrainteOptimRI, ExprLineaireRI, ValeurAffecterRI, ValeurEmploiDuTempsRI, ValeurFichierModeleRI, ValeurOptimRI, ValeurTourneesRI } from '../../ri/optim.js';
import type { Valeur } from '../../ri/types.js';
import { camel, chaine } from '../web/noms.js';
import { nomJs } from '../statique/valeurs.js';
import { OPTIM_COEUR_JS, OPTIM_HIGHS_SOLVEUR_JS } from './optim-coeur-js.js';

export const IMPORTS_OPTIM = `import { statSync as statOptimHumalis, realpathSync as realpathOptimHumalis, readdirSync as listerDossierOptimHumalis } from 'node:fs';
import { Worker as WorkerOptimHumalis, MessageChannel as CanalOptimHumalis, receiveMessageOnPort as lirePortOptimHumalis } from 'node:worker_threads';
import { createRequire as requireOptimHumalis } from 'node:module';
import { fileURLToPath as cheminDeUrlOptimHumalis, pathToFileURL as urlDeCheminOptimHumalis } from 'node:url';
import { dirname as dossierOptimHumalis, join as joindreOptimHumalis, resolve as resoudreCheminOptimHumalis, sep as sepOptimHumalis } from 'node:path';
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
  avecLocales: <T>(noms: string[], f: () => T) => T,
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
      return exprAvecRangs(expr.valeur, `-(${echelleCode})`, termesVar, constVar, rangs, x, avecLocales);
    case 'somme': {
      const g = exprAvecRangs(expr.gauche, echelleCode, termesVar, constVar, rangs, x, avecLocales);
      const d = exprAvecRangs(expr.droite, expr.operateur === '+' ? echelleCode : `-(${echelleCode})`, termesVar, constVar, rangs, x, avecLocales);
      return `${g}\n${d}`;
    }
    case 'echelle': {
      const f = tmpJs('f');
      const corps = exprAvecRangs(expr.cible, f, termesVar, constVar, rangs, x, avecLocales);
      return `{ const ${f} = (${echelleCode}) * Number(${x(expr.facteur)}); if (${f} !== 0) { ${corps} } }`;
    }
    case 'division': {
      const div = tmpJs('div');
      const f = tmpJs('f');
      const corps = exprAvecRangs(expr.cible, f, termesVar, constVar, rangs, x, avecLocales);
      return `{ const ${div} = Number(${x(expr.diviseur)}); if (${div} === 0) throw new Error('division par zéro dans « optimiser : » (ligne ${expr.ligne}).'); const ${f} = (${echelleCode}) / ${div}; if (${f} !== 0) { ${corps} } }`;
    }
    case 'sommeBoucle': {
      const vJs = nomJs(expr.variable);
      if (expr.liste) {
        const lVar = tmpJs('l');
        const iVar = tmpJs('i');
        const listeCode = x(expr.liste);
        const sousRangs = new Map(rangs);
        sousRangs.set(expr.variable, { listeVar: lVar, idxVar: iVar });
        const corps = avecLocales([expr.variable], () => exprAvecRangs(expr.corps, echelleCode, termesVar, constVar, sousRangs, x, avecLocales));
        return `{ const ${lVar} = ${listeCode}; for (let ${iVar} = 0; ${iVar} < ${lVar}.length; ${iVar}++) { const ${vJs} = ${lVar}[${iVar}]; ${corps} } }`;
      }
      const deb = tmpJs('deb');
      const fin = tmpJs('fin');
      const debCode = x(expr.debut!);
      const finCode = x(expr.fin!);
      const sousRangs = new Map(rangs);
      sousRangs.delete(expr.variable);
      const corps = avecLocales([expr.variable], () => exprAvecRangs(expr.corps, echelleCode, termesVar, constVar, sousRangs, x, avecLocales));
      return `{ const ${deb} = Math.trunc(Number(${debCode})); const ${fin} = Math.trunc(Number(${finCode})); for (let ${vJs} = ${deb}; ${vJs} <= ${fin}; ${vJs}++) { ${corps} } }`;
    }
  }
}

function conditionJs(
  cond: ConditionOptimRI,
  rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
  x: (v: Valeur) => string,
  avecLocales: <T>(noms: string[], f: () => T) => T,
): string {
  switch (cond.genre) {
    case 'ou':
      return `{ genre: 'ou', elements: [${conditionJs(cond.gauche, rangs, x, avecLocales)}, ${conditionJs(cond.droite, rangs, x, avecLocales)}] }`;
    case 'et':
      return `{ genre: 'et', elements: [${conditionJs(cond.gauche, rangs, x, avecLocales)}, ${conditionJs(cond.droite, rangs, x, avecLocales)}] }`;
    case 'non':
      return `{ genre: 'non', valeur: ${conditionJs(cond.valeur, rangs, x, avecLocales)} }`;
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
      const g = exprAvecRangs(cond.gauche, '1', tVar, kVar, rangs, x, avecLocales);
      const d = exprAvecRangs(cond.droite, '-1', tVar, kVar, rangs, x, avecLocales);
      return `(() => { const ${tVar} = new Map(); let ${kVar} = 0; ${g} ${d} return __ctx.comparaison(${tVar}, ${chaine(cond.operateur)}, -${kVar}, ${cond.ligne}); })()`;
    }
  }
}

function contrainteJs(
  c: ContrainteOptimRI,
  rangs: ReadonlyMap<string, { listeVar: string; idxVar: string }>,
  x: (v: Valeur) => string,
  avecLocales: <T>(noms: string[], f: () => T) => T,
): string {
  if (c.genre === 'boucle') {
    const vJs = nomJs(c.variable);
    if (c.liste) {
      const lVar = tmpJs('cl');
      const iVar = tmpJs('ci');
      const listeCode = x(c.liste);
      const sousRangs = new Map(rangs);
      sousRangs.set(c.variable, { listeVar: lVar, idxVar: iVar });
      const corps = avecLocales([c.variable], () => c.corps.map((s) => contrainteJs(s, sousRangs, x, avecLocales)).join('\n'));
      return `{ const ${lVar} = ${listeCode}; for (let ${iVar} = 0; ${iVar} < ${lVar}.length; ${iVar}++) { const ${vJs} = ${lVar}[${iVar}]; ${corps} } }`;
    }
    const deb = tmpJs('cdeb');
    const fin = tmpJs('cfin');
    const debCode = x(c.debut!);
    const finCode = x(c.fin!);
    const sousRangs = new Map(rangs);
    sousRangs.delete(c.variable);
    const corps = avecLocales([c.variable], () => c.corps.map((s) => contrainteJs(s, sousRangs, x, avecLocales)).join('\n'));
    return `{ const ${deb} = Math.trunc(Number(${debCode})); const ${fin} = Math.trunc(Number(${finCode})); for (let ${vJs} = ${deb}; ${vJs} <= ${fin}; ${vJs}++) { ${corps} } }`;
  }
  if (c.genre === 'tousDifferents') {
    const arrVar = tmpJs('td');
    if (c.elements) {
      const items = c.elements.map((el) => {
        const tVar = tmpJs('t');
        const kVar = tmpJs('k');
        const body = exprAvecRangs(el, '1', tVar, kVar, rangs, x, avecLocales);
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
      const listeCode = x(c.liste);
      const sousRangs = new Map(rangs);
      sousRangs.set(c.variable!, { listeVar: lVar, idxVar: iVar });
      const body = avecLocales([c.variable!], () => exprAvecRangs(c.corps!, '1', tVar, kVar, sousRangs, x, avecLocales));
      return `{ const ${arrVar} = []; const ${lVar} = ${listeCode}; for (let ${iVar} = 0; ${iVar} < ${lVar}.length; ${iVar}++) { const ${vJs} = ${lVar}[${iVar}]; const ${tVar} = new Map(); let ${kVar} = 0; ${body} ${arrVar}.push(__ctx.exprAffine(${tVar}, ${kVar}, ${c.ligne})); } __ctx.tousDifferents(${arrVar}, ${c.ligne}); }`;
    }
    const deb = tmpJs('tddeb');
    const fin = tmpJs('tdfin');
    const debCode = x(c.debut!);
    const finCode = x(c.fin!);
    const sousRangs = new Map(rangs);
    sousRangs.delete(c.variable!);
    const body = avecLocales([c.variable!], () => exprAvecRangs(c.corps!, '1', tVar, kVar, sousRangs, x, avecLocales));
    return `{ const ${arrVar} = []; const ${deb} = Math.trunc(Number(${debCode})); const ${fin} = Math.trunc(Number(${finCode})); for (let ${vJs} = ${deb}; ${vJs} <= ${fin}; ${vJs}++) { const ${tVar} = new Map(); let ${kVar} = 0; ${body} ${arrVar}.push(__ctx.exprAffine(${tVar}, ${kVar}, ${c.ligne})); } __ctx.tousDifferents(${arrVar}, ${c.ligne}); }`;
  }
  if (c.genre === 'implication') {
    const condCode = conditionJs(c.condition, rangs, x, avecLocales);
    const conseqCode = conditionJs(c.consequence, rangs, x, avecLocales);
    return `__ctx.implication(${condCode}, ${conseqCode}, ${c.ligne});`;
  }
  if (c.genre === 'cardinalite') {
    const elems = c.elements.map((el) => conditionJs(el, rangs, x, avecLocales)).join(', ');
    return `__ctx.cardinalite(${chaine(c.mode)}, Number(${x(c.seuil)}), [${elems}], ${c.ligne});`;
  }
  const tVar = tmpJs('t');
  const kVar = tmpJs('k');
  const g = exprAvecRangs(c.gauche, '1', tVar, kVar, rangs, x, avecLocales);
  const d = exprAvecRangs(c.droite, '-1', tVar, kVar, rangs, x, avecLocales);
  return `{ const ${tVar} = new Map(); let ${kVar} = 0; ${g} ${d} __ctx.contrainte(${tVar}, ${chaine(c.operateur)}, -${kVar}, ${c.ligne}); }`;
}

export const NOMS_OPTIM_JS = [
  'optimiserHumalis',
  'resoudreFichierModeleHumalis',
  'planifierTourneesHumalis',
  'planifierEmploiDuTempsHumalis',
  'affecterHumalis',
] as const;

export interface OptionsOptimJs {
  /** Sur le web, le bureau et le serveur, les appels retournent une Promise (Web Worker / worker_threads). */
  async?: boolean;
  /** Délai maximal par défaut en secondes (30 en programme, 10 sur le serveur). */
  delaiDefaut?: number;
  /** Masque temporairement les variables locales de boucle pour qu'une page web ne les lise pas avec `.v`. */
  avecLocales?: <T>(noms: string[], f: () => T) => T;
}

const envelopperAppel = (appel: string, options?: OptionsOptimJs) => (options?.async ? `(await ${appel})` : appel);

/** Traduit un bloc `optimiser :` de la RI en appel JS (`optimiserHumalis(...)` ou `(await optimiserHumalis(...))`). */
export function optimiserJs(valeur: ValeurOptimRI, x: (v: Valeur) => string, options?: OptionsOptimJs): string {
  const avecLocales: <T>(noms: string[], f: () => T) => T = options?.avecLocales ?? ((_n, f) => f());
  const decisionsCode = valeur.decisions.map((d) => {
    const champSortie = camel(d.nom);
    if (d.index1 && d.index2) {
      const v1 = nomJs(d.index1.variable);
      const v2 = nomJs(d.index2.variable);
      const l1Code = x(d.index1.liste);
      const l2Code = x(d.index2.liste);
      const [minCode, maxCode] = avecLocales([d.index1.variable, d.index2.variable], () => [
        d.min ? `Number(${x(d.min)})` : 'null',
        d.max ? `Number(${x(d.max)})` : 'null',
      ]);
      return `{ nom: ${chaine(d.nom)}, champ: ${chaine(champSortie)}, arite: 2, sorte: ${chaine(d.sorte)}, liste1: ${l1Code}, liste2: ${l2Code}, bornes: (${v1}, ${v2}) => [${minCode}, ${maxCode}], ligne: ${d.ligne} }`;
    }
    if (d.index1) {
      const v1 = nomJs(d.index1.variable);
      const l1Code = x(d.index1.liste);
      const [minCode, maxCode] = avecLocales([d.index1.variable], () => [
        d.min ? `Number(${x(d.min)})` : 'null',
        d.max ? `Number(${x(d.max)})` : 'null',
      ]);
      return `{ nom: ${chaine(d.nom)}, champ: ${chaine(champSortie)}, arite: 1, sorte: ${chaine(d.sorte)}, liste1: ${l1Code}, bornes: (${v1}) => [${minCode}, ${maxCode}], ligne: ${d.ligne} }`;
    }
    const minCode = d.min ? `Number(${x(d.min)})` : 'null';
    const maxCode = d.max ? `Number(${x(d.max)})` : 'null';
    return `{ nom: ${chaine(d.nom)}, champ: ${chaine(champSortie)}, arite: 0, sorte: ${chaine(d.sorte)}, bornes: () => [${minCode}, ${maxCode}], ligne: ${d.ligne} }`;
  }).join(', ');

  const rangsVides = new Map<string, { listeVar: string; idxVar: string }>();
  const objectifCode = valeur.objectif
    ? `{ sens: ${chaine(valeur.objectif.sens)}, remplir: (__ctx) => { const __to = new Map(); let __ko = 0; ${exprAvecRangs(valeur.objectif.expression, '1', '__to', '__ko', rangsVides, x, avecLocales)} return { termes: __to, constante: __ko }; } }`
    : 'null';

  const contraintesCode = `(__ctx) => {\n${valeur.contraintes.map((c) => contrainteJs(c, rangsVides, x, avecLocales)).join('\n')}\n}`;
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : String(options?.delaiDefaut ?? 30);

  return envelopperAppel(
    `optimiserHumalis({ moteur: ${chaine(valeur.moteur)}, decisions: [${decisionsCode}], objectif: ${objectifCode}, contraintes: ${contraintesCode}, delai: ${delaiCode}, ligne: ${valeur.ligne} })`,
    options,
  );
}

/** Traduit `resoudre fichier modele "…"` en appel JS. */
export function fichierModeleJs(valeur: ValeurFichierModeleRI, x: (v: Valeur) => string, options?: OptionsOptimJs): string {
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : String(options?.delaiDefaut ?? 30);
  return envelopperAppel(`resoudreFichierModeleHumalis(${chaine(valeur.chemin)}, ${delaiCode}, ${valeur.ligne})`, options);
}

/** Traduit `planifier tournees :` en appel JS (`planifierTourneesHumalis(...)`). */
export function tourneesJs(valeur: ValeurTourneesRI, x: (v: Valeur) => string, options?: OptionsOptimJs): string {
  const depotCode = valeur.depot ? `Number(${x(valeur.depot)})` : '1';
  const arretsCode = valeur.arrets ? x(valeur.arrets) : 'null';
  const nbVehCode = valeur.nbVehicules ? `Number(${x(valeur.nbVehicules)})` : 'null';
  const capUniCode = valeur.capaciteUniforme ? `Number(${x(valeur.capaciteUniforme)})` : 'null';
  const capsListeCode = valeur.capacitesListe ? x(valeur.capacitesListe) : 'null';
  const distCode = x(valeur.distances);
  const durCode = valeur.durees ? x(valeur.durees) : 'null';
  const demCode = valeur.champDemande ? chaine(camel(valeur.champDemande)) : 'null';
  const demBrutCode = valeur.champDemande ? chaine(valeur.champDemande) : 'null';
  const fenDebCode = valeur.champFenetreDebut ? chaine(camel(valeur.champFenetreDebut)) : 'null';
  const fenDebBrutCode = valeur.champFenetreDebut ? chaine(valeur.champFenetreDebut) : 'null';
  const fenFinCode = valeur.champFenetreFin ? chaine(camel(valeur.champFenetreFin)) : 'null';
  const fenFinBrutCode = valeur.champFenetreFin ? chaine(valeur.champFenetreFin) : 'null';
  const serviceCode = valeur.dureeService ? `Number(${x(valeur.dureeService)})` : '0';
  const coutFixeCode = valeur.coutFixeVehicule ? `Number(${x(valeur.coutFixeVehicule)})` : '0';
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : String(options?.delaiDefaut ?? 30);
  return envelopperAppel(
    `planifierTourneesHumalis({ depot: ${depotCode}, arrets: ${arretsCode}, nbVehicules: ${nbVehCode}, capaciteUniforme: ${capUniCode}, capacitesListe: ${capsListeCode}, distances: ${distCode}, durees: ${durCode}, champDemande: ${demCode}, champDemandeBrut: ${demBrutCode}, champFenetreDebut: ${fenDebCode}, champFenetreDebutBrut: ${fenDebBrutCode}, champFenetreFin: ${fenFinCode}, champFenetreFinBrut: ${fenFinBrutCode}, dureeService: ${serviceCode}, sansRetour: ${valeur.sansRetourAuDepot}, coutFixe: ${coutFixeCode}, delai: ${delaiCode}, ligne: ${valeur.ligne} })`,
    options,
  );
}

/** Traduit `planifier emploi du temps :` en appel JS. */
export function emploiDuTempsJs(valeur: ValeurEmploiDuTempsRI, x: (v: Valeur) => string, options?: OptionsOptimJs): string {
  const tachesCode = x(valeur.taches);
  const chDur = chaine(camel(valeur.champDuree));
  const chDurBrut = chaine(valeur.champDuree);
  const chRes = valeur.champRessource ? chaine(camel(valeur.champRessource)) : 'null';
  const chResBrut = valeur.champRessource ? chaine(valeur.champRessource) : 'null';
  const chDeb = valeur.champDebutTot ? chaine(camel(valeur.champDebutTot)) : 'null';
  const chDebBrut = valeur.champDebutTot ? chaine(valeur.champDebutTot) : 'null';
  const chFin = valeur.champFinTard ? chaine(camel(valeur.champFinTard)) : 'null';
  const chFinBrut = valeur.champFinTard ? chaine(valeur.champFinTard) : 'null';
  const hor = `Number(${x(valeur.horizon)})`;
  const ordres = `[${valeur.ordres.map((o) => `[${x(o.avant)}, ${x(o.apres)}]`).join(', ')}]`;
  const ordresListes = `[${valeur.ordresListes.map((ol) => x(ol)).join(', ')}]`;
  const indispos = `[${valeur.indispos.map((i) => `{ ressource: ${x(i.ressource)}, debut: Number(${x(i.debut)}), fin: Number(${x(i.fin)}) }`).join(', ')}]`;
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : String(options?.delaiDefaut ?? 30);
  return envelopperAppel(
    `planifierEmploiDuTempsHumalis({ taches: ${tachesCode}, champDuree: ${chDur}, champDureeBrut: ${chDurBrut}, champRessource: ${chRes}, champRessourceBrut: ${chResBrut}, champDebutTot: ${chDeb}, champDebutTotBrut: ${chDebBrut}, champFinTard: ${chFin}, champFinTardBrut: ${chFinBrut}, horizon: ${hor}, ordres: ${ordres}, ordresListes: ${ordresListes}, indispos: ${indispos}, objectif: ${chaine(valeur.objectif)}, delai: ${delaiCode}, ligne: ${valeur.ligne} })`,
    options,
  );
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

/** Traduit `affecter … a … :` en appel JS. */
export function affecterJs(valeur: ValeurAffecterRI, x: (v: Valeur) => string, options?: OptionsOptimJs): string {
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
  const delaiCode = valeur.delai ? `Number(${x(valeur.delai)})` : String(options?.delaiDefaut ?? 30);
  return envelopperAppel(
    `affecterHumalis({ moteur: ${chaine(valeur.moteur)}, sources: ${x(valeur.sources)}, cibles: ${x(valeur.cibles)}, cout: ${coutCode}, regles: ${reglesCode}, interdits: ${interditsCode}, obliges: ${obligesCode}, logiques: ${logiquesCode}, objectif: ${objCode}, delai: ${delaiCode}, ligne: ${valeur.ligne} })`,
    options,
  );
}

const CODE_WORKER_NODE_HIGHS = `
import { workerData } from 'node:worker_threads';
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
${OPTIM_HIGHS_SOLVEUR_JS}
port.on('message', async (req) => {
  try {
    const highs = await obtenirHighs();
    repondre(executerModeleHighsHumalis(highs, req));
  } catch (erreur) {
    repondre({ erreur: String(erreur?.message ?? erreur) });
  }
});
`;

/**
 * Runtime Node d'optimisation (HiGHS 1.16.0 WASM dans un `worker_threads` avec `Atomics.wait` et garde-fou de délai,
 * et OR-Tools 9.15 via `humalis-ortools-cli` avec `SIGKILL` au dépassement de délai).
 */
export const OPTIM_NODE_JS = `
// ─── L'optimisation mathématique dans Node (HiGHS WASM en worker_threads, OR-Tools natif) ─
${OPTIM_COEUR_JS}

function entierPositifEnvOptimHumalis(nom, defaut) {
  const brut = process.env[nom];
  if (!brut) return defaut;
  const n = Number(brut);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : defaut;
}

function limitesOptimNodeHumalis() {
  return {
    maxVars: entierPositifEnvOptimHumalis('HUMALIS_OPTIM_MAX_VARS', 500000),
    maxRows: entierPositifEnvOptimHumalis('HUMALIS_OPTIM_MAX_ROWS', 1000000),
    maxArrets: entierPositifEnvOptimHumalis('HUMALIS_OPTIM_MAX_ARRETS', 5000),
    maxTaches: entierPositifEnvOptimHumalis('HUMALIS_OPTIM_MAX_TACHES', 20000),
    tailleMaxFichier: entierPositifEnvOptimHumalis('HUMALIS_OPTIM_TAILLE_MAX_FICHIER', 10 * 1024 * 1024),
    delaiMax: entierPositifEnvOptimHumalis('HUMALIS_OPTIM_DELAI_MAX', 3600),
  };
}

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

const CODE_TRAVAILLEUR_OPTIM_HUMALIS = ${JSON.stringify(CODE_WORKER_NODE_HIGHS)};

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

function optimiserHumalis(spec) {
  const { estCpSat, delai, requete, infos } = preparerOptimiserHumalis(spec, limitesOptimNodeHumalis());
  const rep = estCpSat ? appelerOrToolsHumalis(requete, delai) : appelerHighsHumalis(requete, delai);
  return extraireOptimiserHumalis(spec, infos, rep);
}

function resoudreFichierModeleHumalis(chemin, delaiBrut, ligne) {
  const limites = limitesOptimNodeHumalis();
  const delai = bornerDelaiOptimHumalis(delaiBrut, limites, ligne);
  const { texte, ext } = validerCheminModeleHumalis(chemin, ligne);
  const racine = realpathOptimHumalis(process.cwd());
  const complet = resoudreCheminOptimHumalis(racine, texte);
  let st;
  try {
    st = statOptimHumalis(complet);
  } catch {
    throw new Error('fichier modèle introuvable : « ' + texte + ' » (ligne ' + ligne + ').');
  }
  const vrai = realpathOptimHumalis(complet);
  if (vrai !== racine && !vrai.startsWith(racine + sepOptimHumalis)) {
    throw new Error('« resoudre fichier modele » refuse les liens symboliques qui sortent du projet (ligne ' + ligne + ').');
  }
  if (!st.isFile()) {
    throw new Error('« ' + texte + ' » n’est pas un fichier ordinaire (ligne ' + ligne + ').');
  }
  if (st.size > limites.tailleMaxFichier) {
    throw new Error('le fichier modèle « ' + texte + ' » dépasse la taille maximale autorisée de ' + Math.round(limites.tailleMaxFichier / (1024 * 1024)) + ' Mo (ligne ' + ligne + ').');
  }
  const donnees = ext === 'lp' ? readFileSync(vrai, 'utf8') : new Uint8Array(readFileSync(vrai));
  const rep = appelerHighsHumalis({ genre: 'fichier', format: ext, donnees, delai, deterministe: true, maxVars: limites.maxVars, maxRows: limites.maxRows }, delai);
  return extraireFichierModeleHumalis(rep);
}

function planifierTourneesHumalis(spec) {
  const { req, delai, depot0, libelleNoeud } = preparerTourneesHumalis(spec, limitesOptimNodeHumalis());
  const rep = appelerOrToolsHumalis(req, delai);
  return extraireTourneesHumalis(depot0, libelleNoeud, rep);
}

function planifierEmploiDuTempsHumalis(spec) {
  const { req, delai, n, noms, resNoms } = preparerEmploiDuTempsHumalis(spec, limitesOptimNodeHumalis());
  const rep = appelerOrToolsHumalis(req, delai);
  return extraireEmploiDuTempsHumalis(n, noms, resNoms, rep);
}

function affecterHumalis(spec) {
  const prep = preparerAffecterHumalis(spec, limitesOptimNodeHumalis());
  if (prep.impossibleDirect) {
    return { statut: 'impossible', coutTotal: null, cout_total: null, objectif: null, duree: 0, affectations: [] };
  }
  const rep = prep.estCpSat ? appelerOrToolsHumalis(prep.req, prep.delai) : appelerHighsHumalis(prep.req, prep.delai);
  return extraireAffecterHumalis(prep.ns, prep.nc, prep.sources, prep.cibles, prep.couts, rep);
}
`;
