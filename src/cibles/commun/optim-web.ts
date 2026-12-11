/**
 * Optimisation mathématique (Zone 6, étape O5) pour les cibles web (`--cible web`) et bureau (`--cible desktop`) :
 * - `OPTIM_WEB_JS` → `src/humalis/optim.js` : façade asynchrone (`Promise`) appelée par les pages, exécutant chaque
 *   résolution dans un Web Worker (`/humalis/optim/travailleur.js`) afin que l'interface reste toujours cliquable ;
 * - `TRAVAILLEUR_OPTIM_WEB_JS` → `public/humalis/optim/travailleur.js` : Web Worker ES module qui charge localement
 *   HiGHS 1.16.0 (`./highs/highs.mjs` + `highs.wasm`, MIT, jamais de CDN) et, uniquement s'ils ont été fournis
 *   localement via `HUMALIS_ORTOOLS_WASM`, les solveurs `or-tools-wasm` (`./ortools/browser/cp-sat.js`, `routing.js`).
 */
import { OPTIM_COEUR_JS, OPTIM_HIGHS_SOLVEUR_JS } from './optim-coeur-js.js';

export const OPTIM_WEB_JS = `// Produit par Humalis : l'optimisation mathématique dans la page (Web Worker, sans bloquer l'interface).
${OPTIM_COEUR_JS}

const LIMITES_OPTIM_WEB_HUMALIS = {
  maxVars: 50000,
  maxRows: 100000,
  maxArrets: 500,
  maxTaches: 2000,
  tailleMaxFichier: 10 * 1024 * 1024,
  delaiMax: 60,
};

let travailleurWebOptimHumalis = null;
let fileWebOptimHumalis = Promise.resolve();
let compteurRequeteWebOptim = 0;

function obtenirTravailleurWebOptimHumalis() {
  if (!travailleurWebOptimHumalis) {
    travailleurWebOptimHumalis = new Worker('/humalis/optim/travailleur.js', { type: 'module' });
  }
  return travailleurWebOptimHumalis;
}

function appelerTravailleurWebOptimHumalis(requete, delaiSec) {
  const executer = () => new Promise((resolve, reject) => {
    const worker = obtenirTravailleurWebOptimHumalis();
    const id = ++compteurRequeteWebOptim;
    const debut = performance.now();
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
      if (data.erreur) reject(new Error(data.erreur));
      else resolve(data.resultat);
    };

    const surErreur = (ev) => {
      if (termine) return;
      termine = true;
      nettoyer();
      travailleurWebOptimHumalis = null;
      try { worker.terminate(); } catch {}
      reject(new Error(ev?.message || "le moteur d'optimisation a rencontré une erreur dans le Web Worker."));
    };

    // Annulation réelle au dépassement de délai : termine le Web Worker si le solveur ne rend pas la main.
    const gardeFouMs = Math.max(2000, Math.ceil(delaiSec * 1000) + 3000);
    const minuteur = setTimeout(() => {
      if (termine) return;
      termine = true;
      nettoyer();
      travailleurWebOptimHumalis = null;
      try { worker.terminate(); } catch {}
      resolve({
        statut: 'temps depasse',
        objectif: null,
        ecart: 0,
        duree: (performance.now() - debut) / 1000,
        valeurs: null,
        noms: null,
        tournees: [],
        debuts: null,
        fins: null,
        distance_totale: 0,
        duree_totale: 0,
      });
    }, gardeFouMs);

    worker.addEventListener('message', surMessage);
    worker.addEventListener('error', surErreur);
    worker.postMessage({ id, requete });
  });

  const suivant = fileWebOptimHumalis.then(executer, executer);
  fileWebOptimHumalis = suivant.catch(() => {});
  return suivant;
}

export async function optimiserHumalis(spec) {
  const { delai, requete, infos } = preparerOptimiserHumalis(spec, LIMITES_OPTIM_WEB_HUMALIS);
  const rep = await appelerTravailleurWebOptimHumalis(requete, delai);
  return extraireOptimiserHumalis(spec, infos, rep);
}

export async function resoudreFichierModeleHumalis(chemin, delaiBrut, ligne) {
  const delai = bornerDelaiOptimHumalis(delaiBrut, LIMITES_OPTIM_WEB_HUMALIS, ligne);
  const { texte, ext } = validerCheminModeleHumalis(chemin, ligne);
  const rep = await appelerTravailleurWebOptimHumalis({
    genre: 'fichierUrl',
    chemin: texte,
    format: ext,
    tailleMax: LIMITES_OPTIM_WEB_HUMALIS.tailleMaxFichier,
    delai,
    deterministe: true,
  }, delai);
  return extraireFichierModeleHumalis(rep);
}

export async function planifierTourneesHumalis(spec) {
  const { req, delai, depot0, libelleNoeud } = preparerTourneesHumalis(spec, LIMITES_OPTIM_WEB_HUMALIS);
  const rep = await appelerTravailleurWebOptimHumalis(req, delai);
  return extraireTourneesHumalis(depot0, libelleNoeud, rep);
}

export async function planifierEmploiDuTempsHumalis(spec) {
  const { req, delai, n, noms, resNoms } = preparerEmploiDuTempsHumalis(spec, LIMITES_OPTIM_WEB_HUMALIS);
  const rep = await appelerTravailleurWebOptimHumalis(req, delai);
  return extraireEmploiDuTempsHumalis(n, noms, resNoms, rep);
}

export async function affecterHumalis(spec) {
  const prep = preparerAffecterHumalis(spec, LIMITES_OPTIM_WEB_HUMALIS);
  if (prep.impossibleDirect) {
    return { statut: 'impossible', coutTotal: null, cout_total: null, objectif: null, duree: 0, affectations: [] };
  }
  const rep = await appelerTravailleurWebOptimHumalis(prep.req, prep.delai);
  return extraireAffecterHumalis(prep.ns, prep.nc, prep.sources, prep.cibles, prep.couts, rep);
}
`;

export const TRAVAILLEUR_OPTIM_WEB_JS = `// Produit par Humalis : Web Worker d'optimisation (HiGHS WASM local, et or-tools-wasm local optionnel).
${OPTIM_HIGHS_SOLVEUR_JS}

let highsPromise = null;
async function obtenirHighs() {
  if (!highsPromise) {
    highsPromise = (async () => {
      const mod = await import('./highs/highs.mjs');
      const loadHighs = mod.default ?? mod;
      return await loadHighs({
        locateFile: (file) => new URL('./highs/' + file, import.meta.url).href,
      });
    })();
  }
  return await highsPromise;
}

let cpSatModPromise = null;
async function obtenirCpSat() {
  if (!cpSatModPromise) {
    cpSatModPromise = import('./ortools/browser/cp-sat.js').catch(() => {
      throw new Error("le module local or-tools-wasm (CP-SAT) n'est pas embarqué dans ce site : placez ce calcul dans une action du serveur ou compilez avec HUMALIS_ORTOOLS_WASM.");
    });
  }
  return await cpSatModPromise;
}

let routingModPromise = null;
async function obtenirRouting() {
  if (!routingModPromise) {
    routingModPromise = import('./ortools/browser/routing.js').catch(() => {
      throw new Error("le module local or-tools-wasm (Routing) n'est pas embarqué dans ce site : placez ce calcul dans une action du serveur ou compilez avec HUMALIS_ORTOOLS_WASM.");
    });
  }
  return await routingModPromise;
}

function construireExprCpSat(cp, vars, indices, coeffs, constante) {
  const termes = [];
  for (let i = 0; i < indices.length; i++) {
    const c = coeffs[i];
    if (c !== 0) termes.push(cp.term(vars[indices[i]], c));
  }
  let expr = termes.length === 0 ? cp.LinearExpr.constant(0) : termes.length === 1 ? termes[0] : cp.LinearExpr.sum(termes);
  if (constante && constante !== 0) {
    expr = cp.LinearExpr.from(expr).plus(constante);
  }
  return expr;
}

function statutCpSat(statusName) {
  const s = String(statusName || '').toUpperCase();
  if (s === 'OPTIMAL' || s === '4') return 'optimal';
  if (s === 'FEASIBLE' || s === '2') return 'realisable';
  if (s === 'INFEASIBLE' || s === '3') return 'impossible';
  return 'temps depasse';
}

async function resoudreCpSatWasm(req) {
  const cp = await obtenirCpSat();
  if (typeof cp.setSingleThreadWarningEnabled === 'function') cp.setSingleThreadWarningEnabled(false);
  const model = new cp.CpModel();
  const vars = req.variables.map((v, i) =>
    v.booleen ? model.newBoolVar('b' + i) : model.newIntVar(v.basse, v.haute, 'x' + i),
  );
  let auxIdx = 0;

  const ajouterComparaison = (expr, op, rhs, siLit) => {
    const ajouter = (borne) => {
      const ct = model.add(borne);
      if (siLit !== null && siLit !== undefined) ct.onlyEnforceIf(siLit);
    };
    const e = cp.LinearExpr.from(expr);
    if (op === '<=') ajouter(e.le(rhs));
    else if (op === '<') ajouter(e.lt(rhs));
    else if (op === '>=') ajouter(e.ge(rhs));
    else if (op === '>') ajouter(e.gt(rhs));
    else if (op === '=') ajouter(e.eq(rhs));
    else if (op === '!=') ajouter(e.ne(rhs));
  };

  const reifier = (cond) => {
    if (cond.genre === 'varBool') return vars[cond.var];
    if (cond.genre === 'constante') {
      const b = model.newBoolVar('k' + (++auxIdx));
      model.add(b.eq(cond.valeur ? 1 : 0));
      return b;
    }
    if (cond.genre === 'non') {
      return reifier(cond.valeur).not();
    }
    if (cond.genre === 'et') {
      const lits = cond.elements.map(reifier);
      const b = model.newBoolVar('et' + (++auxIdx));
      for (const l of lits) model.addImplication(b, l);
      model.addBoolOr([b, ...lits.map((l) => l.not())]);
      return b;
    }
    if (cond.genre === 'ou') {
      const lits = cond.elements.map(reifier);
      const b = model.newBoolVar('ou' + (++auxIdx));
      model.addBoolOr([b.not(), ...lits]);
      for (const l of lits) model.addImplication(l, b);
      return b;
    }
    if (cond.genre === 'comparaison') {
      const expr = construireExprCpSat(cp, vars, cond.indices, cond.coeffs, 0);
      const b = model.newBoolVar('cmp' + (++auxIdx));
      const inv = { '<=': '>', '<': '>=', '>=': '<', '>': '<=', '=': '!=', '!=': '=' }[cond.op];
      ajouterComparaison(expr, cond.op, cond.rhs, b);
      ajouterComparaison(expr, inv, cond.rhs, b.not());
      return b;
    }
    throw new Error('condition CP-SAT inconnue : ' + cond.genre);
  };

  for (const c of req.contraintes) {
    if (c.genre === 'lineaire') {
      const expr = construireExprCpSat(cp, vars, c.indices, c.coeffs, 0);
      const e = cp.LinearExpr.from(expr);
      if (c.basse !== null && c.haute !== null && c.basse === c.haute) model.add(e.eq(c.basse));
      else {
        if (c.basse !== null) model.add(e.ge(c.basse));
        if (c.haute !== null) model.add(e.le(c.haute));
      }
    } else if (c.genre === 'tousDifferents') {
      const exprs = c.expressions.map((ex) => construireExprCpSat(cp, vars, ex.indices, ex.coeffs, ex.constante));
      model.addAllDifferent(exprs);
    } else if (c.genre === 'implication') {
      const l1 = reifier(c.condition);
      const l2 = reifier(c.consequence);
      model.addImplication(l1, l2);
    } else if (c.genre === 'cardinalite') {
      const lits = c.elements.map(reifier);
      const somme = lits.length === 0 ? cp.LinearExpr.constant(0) : cp.LinearExpr.sum(lits);
      const e = cp.LinearExpr.from(somme);
      if (c.basse !== null) model.add(e.ge(c.basse));
      if (c.haute !== null) model.add(e.le(c.haute));
    }
  }

  let echelle = 1;
  let aObj = false;
  if (req.objectif) {
    aObj = true;
    echelle = req.objectif.echelle || 1;
    const objExpr = construireExprCpSat(cp, vars, req.objectif.indices, req.objectif.coeffs, req.objectif.constante);
    if (req.objectif.sens === 'maximiser') model.maximize(objExpr);
    else model.minimize(objExpr);
  }

  const debut = performance.now();
  const res = await cp.CpSat.solve(model, {
    executor: 'direct',
    maxTimeInSeconds: req.delai > 0 ? req.delai : 30,
    numWorkers: 1,
    ...(req.deterministe ? { randomSeed: 42 } : {}),
  });
  const duree = res.wallTime || (performance.now() - debut) / 1000;
  const statut = statutCpSat(res.statusName ? res.statusName() : res.status);
  if (!res.hasSolution) {
    return { statut, objectif: null, ecart: 0, duree, valeurs: null, noms: null };
  }
  const valeurs = vars.map((v) => Number(res.value(v)));
  const objectif = aObj && res.objectiveValue !== null ? Number(res.objectiveValue) / echelle : null;
  let ecart = 0;
  if (aObj && statut === 'realisable' && res.objectiveValue !== null && res.bestObjectiveBound !== null) {
    const denom = Math.max(1e-9, Math.abs(Number(res.objectiveValue)));
    ecart = Math.abs(Number(res.objectiveValue) - Number(res.bestObjectiveBound)) / denom;
  }
  return { statut, objectif, ecart, duree, valeurs, noms: null };
}

async function resoudreEdtWasm(req) {
  const cp = await obtenirCpSat();
  if (typeof cp.setSingleThreadWarningEnabled === 'function') cp.setSingleThreadWarningEnabled(false);
  const model = new cp.CpModel();
  const n = req.nbTaches;
  const horizon = req.horizon;
  const starts = [];
  const ends = [];
  const parRessource = Array.from({ length: req.nbRessources }, () => []);

  for (let i = 0; i < n; i++) {
    const dur = req.durees[i];
    const debMin = req.debutMin ? Math.max(0, req.debutMin[i]) : 0;
    const finMax = req.finMax && req.objectif !== 'retards' ? Math.min(horizon, req.finMax[i]) : horizon;
    if (debMin + dur > finMax) {
      return { statut: 'impossible', duree_totale: 0, duree: 0, debuts: null, fins: null };
    }
    const s = model.newIntVar(debMin, Math.max(debMin, finMax - dur), 's' + i);
    const e = model.newIntVar(debMin + dur, finMax, 'e' + i);
    const iv = model.newIntervalVar(s, dur, e, 'iv' + i);
    starts.push(s);
    ends.push(e);
    const r = req.ressources[i];
    if (r >= 0 && r < parRessource.length) parRessource[r].push(iv);
  }

  for (const ind of req.indispos || []) {
    if (ind.ressource >= 0 && ind.ressource < parRessource.length && ind.fin > ind.debut) {
      parRessource[ind.ressource].push(model.newFixedSizeIntervalVar(ind.debut, ind.fin - ind.debut, 'ind'));
    }
  }
  for (const liste of parRessource) {
    if (liste.length > 1) model.addNoOverlap(liste);
  }
  for (const o of req.ordres || []) {
    model.add(ends[o.avant].le(starts[o.apres]));
  }

  const makespan = model.newIntVar(0, horizon, 'makespan');
  if (ends.length > 0) model.addMaxEquality(makespan, ends);
  else model.add(makespan.eq(0));

  if (req.objectif === 'duree') {
    model.minimize(makespan);
  } else if (req.objectif === 'retards' && req.finMax) {
    const retards = [];
    for (let i = 0; i < n; i++) {
      const rVar = model.newIntVar(0, horizon, 'ret' + i);
      model.add(cp.LinearExpr.from(rVar).ge(cp.LinearExpr.from(ends[i]).minus(req.finMax[i])));
      retards.push(rVar);
    }
    if (retards.length > 0) model.minimize(cp.LinearExpr.sum(retards));
  }

  const debut = performance.now();
  const res = await cp.CpSat.solve(model, {
    executor: 'direct',
    maxTimeInSeconds: req.delai > 0 ? req.delai : 30,
    numWorkers: 1,
    ...(req.deterministe ? { randomSeed: 42 } : {}),
  });
  const duree = res.wallTime || (performance.now() - debut) / 1000;
  const statut = statutCpSat(res.statusName ? res.statusName() : res.status);
  if (!res.hasSolution) {
    return { statut, duree_totale: 0, duree, debuts: null, fins: null };
  }
  const debuts = starts.map((s) => Number(res.value(s)));
  const fins = ends.map((e) => Number(res.value(e)));
  const dureeTotale = Number(res.value(makespan));
  return { statut, duree_totale: dureeTotale, duree, debuts, fins };
}

async function resoudreTourneesWasm(req) {
  const rt = await obtenirRouting();
  if (typeof rt.setSingleThreadWarningEnabled === 'function') rt.setSingleThreadWarningEnabled(false);
  const n = req.nbNoeuds;
  const nbV = req.nbVehicules;
  const depot = req.depot;
  const echDist = req.echelleDistance || 1;
  const echDur = req.echelleDuree || 1;

  const manager = new rt.RoutingIndexManager(n, nbV, depot);
  const model = new rt.RoutingModel(manager);

  const distAt = (u, v) => {
    if (req.sansRetour && v === depot && u !== depot) return 0;
    return req.distances[u * n + v];
  };
  const distCb = model.registerTransitCallback((fromIndex, toIndex) => {
    const u = manager.indexToNode(fromIndex);
    const v = manager.indexToNode(toIndex);
    return distAt(u, v);
  });
  model.setArcCostEvaluatorOfAllVehicles(distCb);

  if (req.coutFixe && req.coutFixe > 0) {
    model.setFixedCostOfAllVehicles(req.coutFixe);
  }

  if (req.demandes && req.capacites) {
    const demCb = model.registerUnaryTransitCallback((fromIndex) => {
      const u = manager.indexToNode(fromIndex);
      return req.demandes[u] || 0;
    });
    model.addDimensionWithVehicleCapacity(demCb, 0, req.capacites, true, 'Capacity');
  }

  let hasTime = false;
  if (req.fenetresDebut && req.fenetresFin) {
    hasTime = true;
    const durMat = req.durees || req.distances;
    const service = req.dureeService || 0;
    const durCb = model.registerTransitCallback((fromIndex, toIndex) => {
      const u = manager.indexToNode(fromIndex);
      const v = manager.indexToNode(toIndex);
      if (req.sansRetour && v === depot && u !== depot) return 0;
      const srv = u === depot ? 0 : service;
      return durMat[u * n + v] + srv;
    });
    let horizon = 0;
    for (let i = 0; i < n; i++) horizon = Math.max(horizon, req.fenetresFin[i] || 0);
    if (horizon <= 0) horizon = 1000000;
    model.addDimension(durCb, horizon, horizon, false, 'Time');
    const timeDim = model.getDimensionOrDie('Time');
    for (let i = 0; i < n; i++) {
      if (i === depot) continue;
      const idx = manager.nodeToIndex(i);
      timeDim.cumulVar(idx).setRange(req.fenetresDebut[i], req.fenetresFin[i]);
    }
    const depotMin = req.fenetresDebut[depot] || 0;
    const depotMax = req.fenetresFin[depot] > 0 ? req.fenetresFin[depot] : horizon;
    for (let v = 0; v < nbV; v++) {
      timeDim.cumulVar(model.start(v)).setRange(depotMin, depotMax);
      timeDim.cumulVar(model.end(v)).setRange(depotMin, depotMax);
    }
  }

  const debut = performance.now();
  const delaiMs = Math.max(100, Math.round((req.delai > 0 ? req.delai : 30) * 1000));
  const res = await model.solve({
    executor: 'direct',
    firstSolutionStrategy: rt.FirstSolutionStrategy.PATH_CHEAPEST_ARC,
    localSearchMetaheuristic: rt.LocalSearchMetaheuristic.GUIDED_LOCAL_SEARCH,
    timeLimit: { seconds: Math.floor(delaiMs / 1000), nanos: (delaiMs % 1000) * 1000000 },
  });
  const duree = (performance.now() - debut) / 1000;
  if (!res.hasSolution || !res.assignment) {
    const st = res.status === rt.RoutingSearchStatus.ROUTING_FAIL_TIMEOUT ? 'temps depasse' : 'impossible';
    return { statut: st, distance_totale: 0, duree, tournees: [] };
  }

  const sol = res.assignment;
  const timeDim = hasTime ? model.getDimensionOrDie('Time') : null;
  const tournees = [];
  let distanceTotale = 0;
  for (let v = 0; v < nbV; v++) {
    const indices = [];
    const horaires = [];
    let dist = 0;
    let charge = 0;
    let idx = model.start(v);
    while (!model.isEnd(idx)) {
      const node = manager.indexToNode(idx);
      indices.push(node);
      if (req.demandes && node !== depot) charge += req.demandes[node];
      if (timeDim) horaires.push(Number(sol.value(timeDim.cumulVar(idx))) / echDur);
      const nextIdx = Number(sol.value(model.nextVar(idx)));
      const nextNode = manager.indexToNode(nextIdx);
      dist += distAt(node, nextNode);
      idx = nextIdx;
    }
    if (!req.sansRetour) {
      indices.push(manager.indexToNode(idx));
      if (timeDim) horaires.push(Number(sol.value(timeDim.cumulVar(idx))) / echDur);
    }
    const distReelle = dist / echDist;
    distanceTotale += distReelle;
    tournees.push({ vehicule: v + 1, indices, distance: distReelle, charge, horaires });
  }
  return { statut: 'trouve', distance_totale: distanceTotale, duree, tournees };
}

self.addEventListener('message', async (ev) => {
  const { id, requete } = ev.data || {};
  try {
    let resultat;
    if (requete.genre === 'modele') {
      const highs = await obtenirHighs();
      resultat = executerModeleHighsHumalis(highs, requete);
    } else if (requete.genre === 'fichierUrl') {
      const highs = await obtenirHighs();
      const url = new URL('./modeles/' + requete.chemin.replace(/^\\.?\\//, ''), import.meta.url);
      const rep = await fetch(url);
      if (!rep.ok) throw new Error('fichier modèle introuvable : « ' + requete.chemin + ' » (statut ' + rep.status + ').');
      const buf = new Uint8Array(await rep.arrayBuffer());
      if (buf.byteLength > (requete.tailleMax || 10 * 1024 * 1024)) {
        throw new Error('le fichier modèle « ' + requete.chemin + ' » dépasse la taille maximale autorisée de 10 Mo.');
      }
      const donnees = requete.format === 'lp' ? new TextDecoder('utf-8').decode(buf) : buf;
      resultat = executerModeleHighsHumalis(highs, { genre: 'fichier', format: requete.format, donnees, delai: requete.delai, deterministe: requete.deterministe, maxVars: 50000, maxRows: 100000 });
    } else if (requete.genre === 'cpsat') {
      resultat = await resoudreCpSatWasm(requete);
    } else if (requete.genre === 'edt') {
      resultat = await resoudreEdtWasm(requete);
    } else if (requete.genre === 'tournees') {
      resultat = await resoudreTourneesWasm(requete);
    } else {
      throw new Error("requête d'optimisation inconnue : " + String(requete.genre));
    }
    self.postMessage({ id, resultat });
  } catch (erreur) {
    self.postMessage({ id, erreur: String(erreur?.message ?? erreur) });
  }
});
`;
