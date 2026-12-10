/**
 * Outils communs aux essais d'optimisation (Zone 6, O0 et O1) :
 * - découverte du Python muni de `highspy` (via HUMALIS_PYTHON_OPTIM, le dossier voisin de HUMALIS_CACHE, ou python3) ;
 *   saute proprement si absent ;
 * - exécution du banc de référence `highspy` pour comparer statut, objectif et solution.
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
