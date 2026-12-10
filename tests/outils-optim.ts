/**
 * Outils communs aux essais d'optimisation (Zone 6, O0–O4) :
 * - découverte du Python muni de `highspy` et/ou `ortools` (via HUMALIS_PYTHON_OPTIM, le dossier voisin de
 *   HUMALIS_CACHE, ou python3) ; saute proprement si absent ;
 * - exécution des bancs de référence `highspy` et `ortools` (CP-SAT, Routing, Emploi du temps).
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface ModeleReferenceHighspy {
  sens: 'maximiser' | 'minimiser' | 'aucun';
  constante?: number;
  variables: {
    nom: string;
    basse: number | null;
    haute: number | null;
    cout: number;
    type: 'continu' | 'entier' | 'booleen';
  }[];
  contraintes: {
    termes: { indice: number; coeff: number }[];
    basse: number | null;
    haute: number | null;
  }[];
  delaiSecondes?: number;
}

export interface ResultatReferenceHighspy {
  statut: 'optimal' | 'realisable' | 'impossible' | 'non borne' | 'temps depasse';
  objectif: number | null;
  valeurs: number[] | null;
  version: string;
}

let pythonHighspyCache: string | null | undefined;

/** Retourne le chemin d'un interpréteur Python ayant `highspy`, ou `null` s'il manque. */
export function trouverPythonHighspy(): string | null {
  if (pythonHighspyCache !== undefined) return pythonHighspyCache;
  const candidats: string[] = [];
  if (process.env.HUMALIS_PYTHON_OPTIM) candidats.push(process.env.HUMALIS_PYTHON_OPTIM);
  if (process.env.HUMALIS_CACHE) {
    candidats.push(join(dirname(process.env.HUMALIS_CACHE), 'venv-z6', 'bin', 'python3'));
    candidats.push(join(process.env.HUMALIS_CACHE, 'venv-z6', 'bin', 'python3'));
  }
  candidats.push('python3');

  for (const py of candidats) {
    if (py !== 'python3' && !existsSync(py)) continue;
    try {
      execFileSync(py, ['-c', 'import highspy'], { stdio: 'ignore', timeout: 5000 });
      pythonHighspyCache = py;
      return py;
    } catch {
      // Candidat suivant.
    }
  }
  pythonHighspyCache = null;
  return null;
}

const SCRIPT_HIGHSPY = `
import json, math, sys
import highspy

req = json.loads(sys.stdin.read())
h = highspy.Highs()
h.setOptionValue("output_flag", False)
h.setOptionValue("threads", 1)
h.setOptionValue("random_seed", 42)
delai = req.get("delaiSecondes", 30.0)
if delai and delai > 0:
    h.setOptionValue("time_limit", float(delai))

inf = highspy.kHighsInf

if "fichier" in req:
    st = h.readModel(req["fichier"])
    if st == highspy.HighsStatus.kError:
        print(json.dumps({"erreur": "lecture impossible"}))
        sys.exit(0)
    a_objectif = True
    types = []
else:
    sens = req["sens"]
    if sens == "maximiser":
        h.changeObjectiveSense(highspy.ObjSense.kMaximize)
    else:
        h.changeObjectiveSense(highspy.ObjSense.kMinimize)
    a_objectif = (sens != "aucun")
    if a_objectif and req.get("constante"):
        h.changeObjectiveOffset(float(req["constante"]))
    types = []
    for i, v in enumerate(req["variables"]):
        lb = -inf if v["basse"] is None else float(v["basse"])
        ub = inf if v["haute"] is None else float(v["haute"])
        if v["type"] == "booleen":
            lb = max(0.0, lb)
            ub = min(1.0, ub)
        h.addVar(lb, ub)
        if a_objectif and v["cout"] != 0:
            h.changeColCost(i, float(v["cout"]))
        if v["type"] in ("entier", "booleen"):
            h.changeColIntegrality(i, highspy.HighsVarType.kInteger)
        types.append(v["type"])
    for c in req["contraintes"]:
        lb = -inf if c["basse"] is None else float(c["basse"])
        ub = inf if c["haute"] is None else float(c["haute"])
        agg = {}
        for t in c["termes"]:
            agg[t["indice"]] = agg.get(t["indice"], 0.0) + float(t["coeff"])
        idx = [k for k, val in agg.items() if val != 0.0]
        vals = [agg[k] for k in idx]
        h.addRow(lb, ub, len(idx), idx, vals)

h.run()
ms = h.getModelStatus()
if ms == highspy.HighsModelStatus.kUnboundedOrInfeasible:
    h.setOptionValue("presolve", "off")
    h.run()
    ms = h.getModelStatus()

info = h.getInfo()
a_sol = (info.primal_solution_status == highspy.SolutionStatus.kSolutionStatusFeasible)

if ms == highspy.HighsModelStatus.kOptimal:
    statut = "optimal"
elif ms == highspy.HighsModelStatus.kInfeasible:
    statut = "impossible"
elif ms == highspy.HighsModelStatus.kUnbounded:
    statut = "non borne"
elif ms == highspy.HighsModelStatus.kUnboundedOrInfeasible:
    statut = "impossible"
elif ms in (highspy.HighsModelStatus.kTimeLimit, highspy.HighsModelStatus.kIterationLimit, highspy.HighsModelStatus.kSolutionLimit):
    statut = "realisable" if a_sol else "temps depasse"
else:
    statut = "impossible"

valeurs = None
objectif = None
if statut in ("optimal", "realisable"):
    sol = h.getSolution()
    valeurs = []
    for i, val in enumerate(sol.col_value):
        if i < len(types) and types[i] in ("entier", "booleen"):
            val = round(val)
        if val == 0.0:
            val = 0.0
        valeurs.append(float(val))
    if a_objectif:
        obj = float(h.getObjectiveValue())
        objectif = 0.0 if obj == 0.0 else obj

print(json.dumps({
    "statut": statut,
    "objectif": objectif,
    "valeurs": valeurs,
    "version": h.version(),
}))
`;

/** Résout un modèle structuré avec `highspy` (Python). */
export function resoudreAvecHighspy(modele: ModeleReferenceHighspy): ResultatReferenceHighspy | null {
  const py = trouverPythonHighspy();
  if (!py) return null;
  const out = execFileSync(py, ['-c', SCRIPT_HIGHSPY], {
    input: JSON.stringify(modele),
    encoding: 'utf8',
    timeout: 30000,
  });
  return JSON.parse(out) as ResultatReferenceHighspy;
}

/** Résout un fichier .lp ou .mps avec `highspy` (Python). */
export function resoudreFichierAvecHighspy(chemin: string, delaiSecondes = 30): ResultatReferenceHighspy | null {
  const py = trouverPythonHighspy();
  if (!py) return null;
  const out = execFileSync(py, ['-c', SCRIPT_HIGHSPY], {
    input: JSON.stringify({ fichier: chemin, delaiSecondes }),
    encoding: 'utf8',
    timeout: 30000,
  });
  return JSON.parse(out) as ResultatReferenceHighspy;
}

// ─── Banc de référence Python `ortools` (O2–O4) ──────────────────────────

let pythonOrtoolsCache: string | null | undefined;

/** Retourne le chemin d'un interpréteur Python ayant `ortools`, ou `null` s'il manque. */
export function trouverPythonOrtools(): string | null {
  if (pythonOrtoolsCache !== undefined) return pythonOrtoolsCache;
  const candidats: string[] = [];
  if (process.env.HUMALIS_PYTHON_OPTIM) candidats.push(process.env.HUMALIS_PYTHON_OPTIM);
  if (process.env.HUMALIS_CACHE) {
    candidats.push(join(dirname(process.env.HUMALIS_CACHE), 'venv-z6', 'bin', 'python3'));
    candidats.push(join(process.env.HUMALIS_CACHE, 'venv-z6', 'bin', 'python3'));
  }
  candidats.push('python3');

  for (const py of candidats) {
    if (py !== 'python3' && !existsSync(py)) continue;
    try {
      execFileSync(py, ['-c', 'import ortools'], { stdio: 'ignore', timeout: 5000 });
      pythonOrtoolsCache = py;
      return py;
    } catch {
      // Candidat suivant.
    }
  }
  pythonOrtoolsCache = null;
  return null;
}

const SCRIPT_ORTOOLS_PY = `
import json, sys
import ortools
from ortools.sat.python import cp_model
from ortools.constraint_solver import pywrapcp, routing_enums_pb2

req = json.loads(sys.stdin.read())
genre = req["genre"]

if genre == "cpsat":
    m = cp_model.CpModel()
    vs = []
    for i, v in enumerate(req["variables"]):
        if v.get("booleen"):
            vs.append(m.new_bool_var(f"b{i}"))
        else:
            vs.append(m.new_int_var(int(v["basse"]), int(v["haute"]), f"x{i}"))

    def mk_expr(indices, coeffs, constante=0):
        e = int(constante)
        for idx, c in zip(indices, coeffs):
            e = e + int(c) * vs[int(idx)]
        return e

    def mk_lit(cond):
        g = cond["genre"]
        if g == "varBool":
            return vs[int(cond["var"])]
        if g == "constante":
            return m.new_constant(1 if cond["valeur"] else 0)
        if g == "non":
            return mk_lit(cond["valeur"]).Not()
        if g in ("et", "ou"):
            lits = [mk_lit(a) for a in cond["elements"]]
            b = m.new_bool_var("comb")
            if g == "et":
                m.add_bool_and(lits).only_enforce_if(b)
                m.add_bool_or([l.Not() for l in lits]).only_enforce_if(b.Not())
            else:
                m.add_bool_or(lits).only_enforce_if(b)
                m.add_bool_and([l.Not() for l in lits]).only_enforce_if(b.Not())
            return b
        if g == "comparaison":
            e = mk_expr(cond["indices"], cond["coeffs"], 0)
            rhs = int(cond["rhs"])
            op = cond["op"]
            b = m.new_bool_var("cmp")
            if op == "<=":
                m.add(e <= rhs).only_enforce_if(b)
                m.add(e >= rhs + 1).only_enforce_if(b.Not())
            elif op == "<":
                m.add(e <= rhs - 1).only_enforce_if(b)
                m.add(e >= rhs).only_enforce_if(b.Not())
            elif op == ">=":
                m.add(e >= rhs).only_enforce_if(b)
                m.add(e <= rhs - 1).only_enforce_if(b.Not())
            elif op == ">":
                m.add(e >= rhs + 1).only_enforce_if(b)
                m.add(e <= rhs).only_enforce_if(b.Not())
            elif op == "=":
                m.add(e == rhs).only_enforce_if(b)
                m.add(e != rhs).only_enforce_if(b.Not())
            elif op == "!=":
                m.add(e != rhs).only_enforce_if(b)
                m.add(e == rhs).only_enforce_if(b.Not())
            return b
        raise ValueError(f"cond inconnue: {g}")

    for c in req.get("contraintes", []):
        g = c["genre"]
        if g == "lineaire":
            e = mk_expr(c["indices"], c["coeffs"], 0)
            if c.get("basse") is not None:
                m.add(e >= int(c["basse"]))
            if c.get("haute") is not None:
                m.add(e <= int(c["haute"]))
        elif g == "tousDifferents":
            exprs = [mk_expr(e["indices"], e["coeffs"], e.get("constante", 0)) for e in c["expressions"]]
            m.add_all_different(exprs)
        elif g == "implication":
            m.add_implication(mk_lit(c["condition"]), mk_lit(c["consequence"]))
        elif g == "cardinalite":
            lits = [mk_lit(el) for el in c["elements"]]
            s = sum(lits)
            if c.get("basse") is not None:
                m.add(s >= int(c["basse"]))
            if c.get("haute") is not None:
                m.add(s <= int(c["haute"]))

    obj = req.get("objectif")
    if obj:
        e = mk_expr(obj["indices"], obj["coeffs"], obj.get("constante", 0))
        if obj["sens"] == "maximiser":
            m.maximize(e)
        else:
            m.minimize(e)

    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(req.get("delai", 30.0))
    solver.parameters.num_search_workers = 1
    solver.parameters.random_seed = 42
    st = solver.solve(m)
    if st == cp_model.OPTIMAL:
        statut = "optimal"
    elif st == cp_model.FEASIBLE:
        statut = "optimal" if not obj else "realisable"
    elif st == cp_model.INFEASIBLE:
        statut = "impossible"
    else:
        statut = "temps depasse"
    valeurs = [int(solver.value(v)) for v in vs] if st in (cp_model.OPTIMAL, cp_model.FEASIBLE) else None
    objectif = (float(solver.objective_value) / float(obj.get("echelle", 1.0))) if (obj and valeurs is not None) else None
    print(json.dumps({"statut": statut, "objectif": objectif, "valeurs": valeurs, "version": ortools.__version__}))

elif genre == "tournees":
    n = int(req["nbNoeuds"])
    nv = int(req["nbVehicules"])
    depot = int(req["depot"])
    dist = req["distances"]
    dur = req.get("durees") or dist
    ouvert = bool(req.get("sansRetour", False))
    n_int = n + 1 if ouvert else n
    fin = n if ouvert else depot
    mgr = pywrapcp.RoutingIndexManager(n_int, nv, [depot]*nv, [fin]*nv)
    routing = pywrapcp.RoutingModel(mgr)

    def dist_cb(fi, ti):
        f, t = mgr.IndexToNode(fi), mgr.IndexToNode(ti)
        if f >= n or t >= n: return 0
        return int(dist[f * n + t])
    dc = routing.RegisterTransitCallback(dist_cb)
    routing.SetArcCostEvaluatorOfAllVehicles(dc)
    if req.get("coutFixe"):
        routing.SetFixedCostOfAllVehicles(int(req["coutFixe"]))
    if req.get("demandes") and req.get("capacites"):
        dems = req["demandes"]
        def dem_cb(fi):
            f = mgr.IndexToNode(fi)
            return 0 if (f >= n or f == depot) else int(dems[f])
        dmc = routing.RegisterUnaryTransitCallback(dem_cb)
        routing.AddDimensionWithVehicleCapacity(dmc, 0, [int(c) for c in req["capacites"]], True, "Cap")
    if req.get("fenetresDebut") or req.get("durees") or req.get("dureeService"):
        service = int(req.get("dureeService", 0))
        def t_cb(fi, ti):
            f, t = mgr.IndexToNode(fi), mgr.IndexToNode(ti)
            if f >= n or t >= n: return 0
            return (0 if f == depot else service) + int(dur[f * n + t])
        tc = routing.RegisterTransitCallback(t_cb)
        hor = max(req.get("fenetresFin", [0]) + [1000000]) + 10000
        routing.AddDimension(tc, hor, hor, False, "Temps")
        td = routing.GetDimensionOrDie("Temps")
        if req.get("fenetresDebut"):
            for i in range(n):
                if i == depot: continue
                idx = mgr.NodeToIndex(i)
                td.CumulVar(idx).SetRange(int(req["fenetresDebut"][i]), int(req["fenetresFin"][i]))
            d0 = int(req["fenetresDebut"][depot])
            d1 = int(req["fenetresFin"][depot]) if int(req["fenetresFin"][depot]) > 0 else hor
            for v in range(nv):
                td.CumulVar(routing.Start(v)).SetRange(d0, d1)
                if not ouvert:
                    td.CumulVar(routing.End(v)).SetRange(d0, d1)
    p = pywrapcp.DefaultRoutingSearchParameters()
    p.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    p.local_search_metaheuristic = routing_enums_pb2.LocalSearchMetaheuristic.AUTOMATIC
    p.time_limit.seconds = max(1, int(req.get("delai", 10)))
    sol = routing.SolveWithParameters(p)
    if not sol:
        print(json.dumps({"statut": "impossible", "distance_totale": 0, "tournees": [], "version": ortools.__version__}))
    else:
        total = 0
        routes = []
        for v in range(nv):
            idx = routing.Start(v)
            nodes = []
            dv = 0
            while not routing.IsEnd(idx):
                u = mgr.IndexToNode(idx)
                nxt = sol.Value(routing.NextVar(idx))
                w = mgr.IndexToNode(nxt)
                if u < n:
                    nodes.append(u)
                    if w < n: dv += int(dist[u * n + w])
                idx = nxt
            if not ouvert:
                en = mgr.IndexToNode(idx)
                if en < n: nodes.append(en)
            total += dv
            routes.append({"vehicule": v + 1, "indices": nodes, "distance": dv})
        print(json.dumps({"statut": "trouve", "distance_totale": total, "tournees": routes, "version": ortools.__version__}))

elif genre == "edt":
    m = cp_model.CpModel()
    n = int(req["nbTaches"])
    H = int(req["horizon"])
    durees = [int(d) for d in req["durees"]]
    ressources = [int(r) for r in req["ressources"]]
    dmin = [int(x) for x in req["debutMin"]] if req.get("debutMin") else [0]*n
    fmax = [int(x) for x in req["finMax"]] if req.get("finMax") else [H]*n
    obj = req.get("objectif", "duree")
    starts, ends = [], []
    par_res = {}
    for i in range(n):
        hi = H if obj == "retards" else min(H, fmax[i])
        s = m.new_int_var(dmin[i], hi - durees[i], f"s{i}")
        e = m.new_int_var(dmin[i] + durees[i], hi, f"e{i}")
        iv = m.new_interval_var(s, durees[i], e, f"iv{i}")
        starts.append(s)
        ends.append(e)
        if ressources[i] >= 0:
            par_res.setdefault(ressources[i], []).append(iv)
    for ind in req.get("indispos", []):
        r, deb, fin = int(ind["ressource"]), int(ind["debut"]), int(ind["fin"])
        if fin > deb:
            par_res.setdefault(r, []).append(m.new_fixed_size_interval_var(deb, fin - deb, "ind"))
    for ivs in par_res.values():
        if len(ivs) > 1:
            m.add_no_overlap(ivs)
    for o in req.get("ordres", []):
        m.add(ends[int(o["avant"])] <= starts[int(o["apres"])])
    ms = m.new_int_var(0, H, "ms")
    m.add_max_equality(ms, ends)
    if obj == "duree":
        m.minimize(ms)
    elif obj == "retards":
        rets = []
        for i in range(n):
            r = m.new_int_var(0, max(0, H - fmax[i]), f"r{i}")
            m.add(r >= ends[i] - fmax[i])
            rets.append(r)
        m.minimize(sum(rets))
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = float(req.get("delai", 30.0))
    solver.parameters.num_search_workers = 1
    solver.parameters.random_seed = 42
    st = solver.solve(m)
    if st in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        debuts = [int(solver.value(s)) for s in starts]
        fins = [int(solver.value(e)) for e in ends]
        statut = "optimal" if st == cp_model.OPTIMAL else "realisable"
        print(json.dumps({"statut": statut, "duree_totale": max(fins) if fins else 0, "debuts": debuts, "fins": fins, "version": ortools.__version__}))
    else:
        print(json.dumps({"statut": "impossible" if st == cp_model.INFEASIBLE else "temps depasse", "duree_totale": 0, "debuts": None, "fins": None, "version": ortools.__version__}))
`;

export function resoudreAvecOrtoolsPython(requete: Record<string, unknown>): Record<string, unknown> | null {
  const py = trouverPythonOrtools();
  if (!py) return null;
  const out = execFileSync(py, ['-c', SCRIPT_ORTOOLS_PY], {
    input: JSON.stringify(requete),
    encoding: 'utf8',
    timeout: 30000,
  });
  return JSON.parse(out) as Record<string, unknown>;
}
