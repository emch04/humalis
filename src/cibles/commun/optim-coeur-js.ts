/**
 * Cœur JavaScript pur de l'optimisation mathématique (Zone 6, O5–O7), partagé entre :
 * - Programme Node (`src/cibles/commun/optim-js.ts`) ;
 * - Web et bureau Electron (`src/cibles/commun/optim-web.ts`) ;
 * - Serveur Node produit (`src/cibles/serveur/optim.ts`).
 *
 * Contient uniquement du code JavaScript pur sans dépendance Node ni DOM :
 * - `OPTIM_HIGHS_SOLVEUR_JS` : exécution d'une requête HiGHS (modèle LP/MILP ou texte/octets `.lp`/`.mps`) et extraction de résultat ;
 * - `OPTIM_COEUR_JS` : préparation/validation des modèles, contrôle strict des plafonds (variables, contraintes, arrêts,
 *   tâches, taille de fichier, chemin relatif), détection de cycle, et mise en forme des fiches résultats.
 */

/** Code exécuté dans un worker (Web Worker ou worker_threads) pour piloter HiGHS 1.16.0 WASM. */
export const OPTIM_HIGHS_SOLVEUR_JS = String.raw`
function extraireResultatHighsHumalis(highs, model, aObjectif, types, lireNoms, estMip) {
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
  } else if (
    ms === C.timeLimit || ms === C.iterationLimit || ms === C.solutionLimit ||
    ms === C.interrupt || ms === C.highsInterrupt || ms === C.objectiveBound || ms === C.objectiveTarget
  ) {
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

function executerModeleHighsHumalis(highs, req) {
  const limite = req.delai > 0 && Number.isFinite(req.delai) ? req.delai : 30;
  const opts = { output_flag: false, time_limit: limite };
  if (req.deterministe) opts.random_seed = 42;
  if (req.genre === 'fichier') {
    const format = req.format;
    const data = req.donnees;
    const estVide = !data || (typeof data === 'string' ? data.trim().length === 0 : data.byteLength === 0);
    if (estVide) {
      return { erreur: 'le fichier modèle est vide.' };
    }
    if (typeof data === 'string') {
      if (data.indexOf('\0') >= 0) return { erreur: 'le fichier modèle contient des octets nuls et n’est pas un fichier texte .lp/.mps valide.' };
    } else if (data instanceof Uint8Array || ArrayBuffer.isView(data)) {
      const octets = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      let blanc = true;
      for (let i = 0; i < octets.length; i++) {
        if (octets[i] === 0) return { erreur: 'le fichier modèle contient des octets nuls et n’est pas un fichier texte .lp/.mps valide.' };
        if (octets[i] > 32) blanc = false;
      }
      if (blanc) return { erreur: 'le fichier modèle est vide.' };
    }
    const maxVars = req.maxVars > 0 ? req.maxVars : 500000;
    const maxRows = req.maxRows > 0 ? req.maxRows : 1000000;
    return highs.withModel({ format, data }, (model) => {
      let nbCol = 0;
      let nbRow = 0;
      try {
        const dims = model.getDimensions();
        nbCol = Number(dims?.numCols ?? dims?.numCol ?? 0) || 0;
        nbRow = Number(dims?.numRows ?? dims?.numRow ?? 0) || 0;
      } catch {}
      if (nbCol > maxVars) {
        return { erreur: 'le fichier modèle dépasse le plafond autorisé de ' + maxVars + ' variables (' + nbCol + ').' };
      }
      if (nbRow > maxRows) {
        return { erreur: 'le fichier modèle dépasse le plafond autorisé de ' + maxRows + ' contraintes (' + nbRow + ').' };
      }
      model.options.set(opts);
      model.run();
      return extraireResultatHighsHumalis(highs, model, true, null, true, true);
    });
  }
  return highs.withModel((model) => {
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
    return extraireResultatHighsHumalis(highs, model, aObj, types, false, estMip);
  });
}
`;

/** Fonctions pures de préparation des requêtes, contrôle des plafonds et extraction des résultats. */
export const OPTIM_COEUR_JS = String.raw`
function egauxOptimHumalis(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (!egauxOptimHumalis(a[i], b[i])) return false;
    return true;
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!Object.prototype.hasOwnProperty.call(b, k) || !egauxOptimHumalis(a[k], b[k])) return false;
  return true;
}

function lireChampOptimHumalis(obj, champCamel, champBrut) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (champCamel !== null && champCamel !== undefined && Object.prototype.hasOwnProperty.call(obj, champCamel)) return obj[champCamel];
  if (champBrut !== null && champBrut !== undefined && Object.prototype.hasOwnProperty.call(obj, champBrut)) return obj[champBrut];
  return undefined;
}

function bornerDelaiOptimHumalis(delai, limites, ligne) {
  const v = Number(delai);
  if (!Number.isFinite(v) || v <= 0) {
    throw new Error('le délai de « en au plus … secondes » doit être strictement supérieur à 0 (ligne ' + ligne + ').');
  }
  if (limites && Number.isFinite(limites.delaiMax) && limites.delaiMax > 0 && v > limites.delaiMax) {
    return limites.delaiMax;
  }
  return v;
}

function validerCheminModeleHumalis(chemin, ligne) {
  const texte = String(chemin);
  if (
    !texte ||
    texte.includes('\0') ||
    texte.startsWith('/') ||
    texte.startsWith('\\') ||
    /^[A-Za-z]:/.test(texte) ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(texte) ||
    texte.split(/[\\/]/).includes('..')
  ) {
    throw new Error('« resoudre fichier modele » n’accepte qu’un chemin relatif au projet sans « .. » (ligne ' + ligne + ').');
  }
  const bas = texte.toLowerCase();
  const ext = bas.endsWith('.lp') ? 'lp' : bas.endsWith('.mps') ? 'mps' : null;
  if (!ext) {
    throw new Error('« resoudre fichier modele » n’accepte que les fichiers .lp ou .mps (ligne ' + ligne + ').');
  }
  return { texte, ext };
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

function preparerOptimiserHumalis(spec, limites) {
  const delai = bornerDelaiOptimHumalis(spec.delai, limites, spec.ligne);
  const estCpSat = spec.moteur === 'cpsat';
  const variables = [];
  const infos = new Map();
  for (const d of spec.decisions) {
    const debut = variables.length;
    const ajouterUne = (min, max) => {
      if (variables.length >= limites.maxVars) {
        throw new Error('le modèle dépasse le plafond de ' + limites.maxVars + ' variables autorisé (ligne ' + d.ligne + ').');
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
      if (variables.length + l1.length > limites.maxVars) {
        throw new Error('le modèle dépasse le plafond de ' + limites.maxVars + ' variables autorisé (ligne ' + d.ligne + ').');
      }
      for (let i = 0; i < l1.length; i++) {
        const [mn, mx] = d.bornes(l1[i]);
        ajouterUne(mn, mx);
      }
      infos.set(d.nom, { ...d, debut, n1: l1.length, n2: 1 });
    } else {
      const l1 = d.liste1;
      const l2 = d.liste2;
      if (!Array.isArray(l1) || !Array.isArray(l2)) throw new Error('« choisir ' + d.nom + ' » attend deux listes (ligne ' + d.ligne + ').');
      if (variables.length + l1.length * l2.length > limites.maxVars) {
        throw new Error('le modèle dépasse le plafond de ' + limites.maxVars + ' variables autorisé (ligne ' + d.ligne + ').');
      }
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
      if (egauxOptimHumalis(liste[i], valeur)) return i;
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
  const verifierPlafondContraintes = (ligne) => {
    if (contraintes.length + contraintesCp.length >= limites.maxRows) {
      throw new Error('le modèle dépasse le plafond de ' + limites.maxRows + ' contraintes autorisé (ligne ' + ligne + ').');
    }
  };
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
      verifierPlafondContraintes(ligne);
      contraintesCp.push({ genre: 'tousDifferents', expressions });
    },
    implication(condition, consequence, ligne) {
      verifierPlafondContraintes(ligne);
      contraintesCp.push({ genre: 'implication', condition, consequence });
    },
    cardinalite(mode, seuil, elements, ligne) {
      verifierPlafondContraintes(ligne);
      if (!Number.isFinite(seuil)) throw new Error('seuil invalide dans une contrainte de cardinalité (ligne ' + ligne + ').');
      const k = Math.round(seuil);
      const basse = mode === 'auPlus' ? 0 : k;
      const haute = mode === 'auMoins' ? elements.length : k;
      contraintesCp.push({ genre: 'cardinalite', elements, basse, haute });
    },
    contrainte(termes, op, rhs, ligne) {
      verifierPlafondContraintes(ligne);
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

  const requete = estCpSat
    ? {
        genre: 'cpsat',
        variables: variables.map((v) => ({ basse: v.basse, haute: v.haute, booleen: v.booleen })),
        contraintes: contraintesCp,
        objectif: objCp,
        delai,
        deterministe: true,
      }
    : {
        genre: 'modele',
        sens,
        constante: constanteObj,
        variables,
        contraintes,
        delai,
        deterministe: true,
      };
  return { estCpSat, delai, requete, infos };
}

function extraireOptimiserHumalis(spec, infos, rep) {
  const solution = {};
  for (const d of spec.decisions) {
    const info = infos.get(d.nom);
    const convertir = (v) => (d.sorte === 'booleen' ? v >= 0.5 : v);
    let valeur;
    if (!rep.valeurs) {
      valeur = d.arite === 0 ? null : [];
    } else if (d.arite === 0) {
      valeur = convertir(rep.valeurs[info.debut]);
    } else if (d.arite === 1) {
      const arr = new Array(info.n1);
      for (let i = 0; i < info.n1; i++) arr[i] = convertir(rep.valeurs[info.debut + i]);
      valeur = arr;
    } else {
      const mat = new Array(info.n1);
      for (let i = 0; i < info.n1; i++) {
        const ligneMat = new Array(info.n2);
        for (let j = 0; j < info.n2; j++) ligneMat[j] = convertir(rep.valeurs[info.debut + i * info.n2 + j]);
        mat[i] = ligneMat;
      }
      valeur = mat;
    }
    solution[d.champ] = valeur;
    if (d.nom !== d.champ) solution[d.nom] = valeur;
  }
  return {
    statut: rep.statut,
    objectif: rep.objectif,
    ecart: rep.ecart,
    duree: rep.duree,
    solution,
  };
}

function extraireFichierModeleHumalis(rep) {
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

function preparerTourneesHumalis(spec, limites) {
  const delai = bornerDelaiOptimHumalis(spec.delai, limites, spec.ligne);
  const matDist = spec.distances;
  if (!Array.isArray(matDist) || matDist.length === 0 || !Array.isArray(matDist[0])) {
    throw new Error('« distances » doit être une matrice carrée non vide (ligne ' + spec.ligne + ').');
  }
  const n = matDist.length;
  if (n > limites.maxArrets) {
    throw new Error('la tournée dépasse le plafond de ' + limites.maxArrets + ' arrêts autorisé (ligne ' + spec.ligne + ').');
  }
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
    if (nbVehicules > limites.maxArrets) {
      throw new Error('le nombre de véhicules dépasse le plafond autorisé (ligne ' + spec.ligne + ').');
    }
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
    if (nbVehicules > limites.maxArrets) {
      throw new Error('le nombre de véhicules dépasse le plafond autorisé (ligne ' + spec.ligne + ').');
    }
    if (spec.capaciteUniforme !== null) {
      const cap = Number(spec.capaciteUniforme);
      if (!Number.isFinite(cap) || cap < 0) throw new Error('capacité de véhicule invalide (ligne ' + spec.ligne + ').');
      capacites = new Array(nbVehicules).fill(Math.round(cap));
    }
  }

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
      const v = Number(lireChampOptimHumalis(f, spec.champDemande, spec.champDemandeBrut));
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
      const d0 = Number(lireChampOptimHumalis(f, spec.champFenetreDebut, spec.champFenetreDebutBrut));
      const d1 = Number(lireChampOptimHumalis(f, spec.champFenetreFin, spec.champFenetreFinBrut));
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
  return { req, delai, depot0, libelleNoeud };
}

function extraireTourneesHumalis(depot0, libelleNoeud, rep) {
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
  const distTot = rep.distance_totale ?? 0;
  return {
    statut: rep.statut,
    distanceTotale: distTot,
    distance_totale: distTot,
    duree: rep.duree ?? 0,
    tournees,
  };
}

function preparerEmploiDuTempsHumalis(spec, limites) {
  const delai = bornerDelaiOptimHumalis(spec.delai, limites, spec.ligne);
  const taches = spec.taches;
  if (!Array.isArray(taches)) throw new Error('« taches » attend une liste (ligne ' + spec.ligne + ').');
  const horizon = Math.round(spec.horizon);
  if (!Number.isFinite(horizon) || horizon <= 0) {
    throw new Error('l’horizon de « planifier emploi du temps : » doit être strictement positif (ligne ' + spec.ligne + ').');
  }
  const n = taches.length;
  if (n > limites.maxTaches) {
    throw new Error('l’emploi du temps dépasse le plafond de ' + limites.maxTaches + ' tâches autorisé (ligne ' + spec.ligne + ').');
  }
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
    const d = Math.round(Number(lireChampOptimHumalis(t, spec.champDuree, spec.champDureeBrut)));
    if (!Number.isFinite(d) || d < 0) throw new Error('durée invalide pour la tâche « ' + nom + ' » (ligne ' + spec.ligne + ').');
    durees[i] = d;
    if (spec.champRessource) {
      const rNom = String(lireChampOptimHumalis(t, spec.champRessource, spec.champRessourceBrut) ?? '');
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
      const dm = Math.round(Number(lireChampOptimHumalis(t, spec.champDebutTot, spec.champDebutTotBrut) ?? 0));
      if (!Number.isFinite(dm)) throw new Error('début au plus tôt invalide pour « ' + nom + ' » (ligne ' + spec.ligne + ').');
      debutMin[i] = dm;
    }
    if (finMax) {
      const fm = Math.round(Number(lireChampOptimHumalis(t, spec.champFinTard, spec.champFinTardBrut) ?? horizon));
      if (!Number.isFinite(fm)) throw new Error('fin au plus tard invalide pour « ' + nom + ' » (ligne ' + spec.ligne + ').');
      finMax[i] = fm;
    }
  }

  const trouverTache = (ref) => {
    if (typeof ref === 'string' && nomsIndex.has(ref)) return nomsIndex.get(ref);
    if (typeof ref === 'number' && Number.isInteger(ref) && ref >= 1 && ref <= n) return ref - 1;
    for (let i = 0; i < n; i++) if (egauxOptimHumalis(taches[i], ref)) return i;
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
  return { req, delai, n, noms, resNoms };
}

function extraireEmploiDuTempsHumalis(n, noms, resNoms, rep) {
  const etapes = [];
  if (rep.debuts && rep.fins) {
    for (let i = 0; i < n; i++) {
      etapes.push({ nom: noms[i], ressource: resNoms[i], debut: rep.debuts[i], fin: rep.fins[i], _i: i });
    }
    etapes.sort((a, b) => a.debut - b.debut || a.fin - b.fin || a._i - b._i);
    for (const e of etapes) delete e._i;
  }
  const durTot = rep.duree_totale ?? 0;
  return {
    statut: rep.statut,
    dureeTotale: durTot,
    duree_totale: durTot,
    duree: rep.duree ?? 0,
    etapes,
  };
}

function preparerAffecterHumalis(spec, limites) {
  const delai = bornerDelaiOptimHumalis(spec.delai, limites, spec.ligne);
  const sources = spec.sources;
  const cibles = spec.cibles;
  if (!Array.isArray(sources) || !Array.isArray(cibles)) {
    throw new Error('« affecter … a … : » attend deux listes (ligne ' + spec.ligne + ').');
  }
  const ns = sources.length;
  const nc = cibles.length;
  const nVars = ns * nc;
  if (nVars > limites.maxVars) {
    throw new Error('l’affectation dépasse le plafond de ' + limites.maxVars + ' variables autorisé (ligne ' + spec.ligne + ').');
  }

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
    for (let i = 0; i < liste.length; i++) if (egauxOptimHumalis(liste[i], val)) return i;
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
    return { impossibleDirect: true, delai, ns, nc, sources, cibles, couts };
  }

  const contraintesLin = [];
  for (const r of spec.regles) {
    let estSources;
    if (r.cote === 'sources') estSources = true;
    else if (r.cote === 'cibles') estSources = false;
    else if (r.liste === sources) estSources = true;
    else if (r.liste === cibles) estSources = false;
    else if (egauxOptimHumalis(r.liste, sources)) estSources = true;
    else if (egauxOptimHumalis(r.liste, cibles)) estSources = false;
    else throw new Error('la liste de « chaque element de … recoit » doit être l’une des deux listes de « affecter … a … : » (ligne ' + r.ligne + ').');

    const rMin = r.min === null ? null : Math.round(r.min);
    const rMax = r.max === null ? null : Math.round(r.max);
    if (estSources) {
      for (let i = 0; i < ns; i++) {
        if (contraintesLin.length >= limites.maxRows) {
          throw new Error('l’affectation dépasse le plafond de ' + limites.maxRows + ' contraintes autorisé (ligne ' + r.ligne + ').');
        }
        const indices = [];
        for (let j = 0; j < nc; j++) indices.push(i * nc + j);
        contraintesLin.push({ indices, basse: rMin, haute: rMax });
      }
    } else {
      for (let j = 0; j < nc; j++) {
        if (contraintesLin.length >= limites.maxRows) {
          throw new Error('l’affectation dépasse le plafond de ' + limites.maxRows + ' contraintes autorisé (ligne ' + r.ligne + ').');
        }
        const indices = [];
        for (let i = 0; i < ns; i++) indices.push(i * nc + j);
        contraintesLin.push({ indices, basse: rMin, haute: rMax });
      }
    }
  }

  let req;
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
      if (contraintesCp.length >= limites.maxRows) {
        throw new Error('l’affectation dépasse le plafond de ' + limites.maxRows + ' contraintes autorisé (ligne ' + spec.ligne + ').');
      }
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
    req = {
      genre: 'cpsat',
      variables: lb.map((b, idx) => ({ basse: b, haute: ub[idx], booleen: false })),
      contraintes: contraintesCp,
      objectif: objCp,
      delai,
      deterministe: true,
    };
  } else {
    const sens = spec.objectif ?? 'aucun';
    req = {
      genre: 'modele',
      sens,
      constante: 0,
      variables: lb.map((b, idx) => ({ basse: b, haute: ub[idx], cout: couts[idx], type: 'booleen' })),
      contraintes: contraintesLin.map((c) => ({ indices: c.indices, valeurs: c.indices.map(() => 1), basse: c.basse, haute: c.haute })),
      delai,
      deterministe: true,
    };
  }
  return { impossibleDirect: false, estCpSat: spec.moteur === 'cpsat', req, delai, ns, nc, sources, cibles, couts };
}

function extraireAffecterHumalis(ns, nc, sources, cibles, couts, rep) {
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
    cout_total: coutTotal,
    objectif: coutTotal,
    duree: rep.duree ?? 0,
    affectations,
  };
}
`;
