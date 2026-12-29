/**
 * L'optimisation mathématique dans le serveur produit : `src/humalis/optim.mjs`.
 * Écrit uniquement si une action ou une tâche planifiée du serveur emploie une phrase d'optimisation.
 *
 * Garanties d'exploitation et de sécurité :
 * - jamais sur le fil principal HTTP : HiGHS tourne en `worker_threads` asynchrone, OR-Tools par processus enfant
 *   asynchrone (`spawn`), tous deux sous une file de concurrence bornée (`HUMALIS_OPTIM_FILS`, 2 par défaut ;
 *   `HUMALIS_OPTIM_FILE_MAX`, 32 par défaut) ;
 * - temps toujours borné : 10 secondes par défaut, plafond configurable par `HUMALIS_OPTIM_DELAI_MAX` (30 s par
 *   défaut), avec annulation réelle (`worker.terminate()` / `child.kill('SIGKILL')`) si le solveur ne rend pas la main ;
 * - plafonds de taille avant d'appeler le moteur : 50 000 variables, 100 000 contraintes, 500 arrêts, 2 000 tâches ;
 * - fichiers `.lp`/`.mps` confinés à `HUMALIS_DOSSIER_MODELES` (`donnees-modeles/` par défaut), liens symboliques compris.
 */
import { OPTIM_COEUR_JS, OPTIM_HIGHS_SOLVEUR_JS } from '../commun/optim-coeur-js.js';

export const NOMS_OPTIM_SERVEUR = [
  'optimiserHumalis',
  'resoudreFichierModeleHumalis',
  'planifierTourneesHumalis',
  'planifierEmploiDuTempsHumalis',
  'affecterHumalis',
  'resteHumalis',
  'quotientHumalis',
  'racineHumalis',
] as const;

const CODE_WORKER_SERVEUR_HIGHS = `
import { parentPort, workerData } from 'node:worker_threads';
const { moduleUrl } = workerData;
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
parentPort.on('message', async (req) => {
  try {
    const highs = await obtenirHighs();
    parentPort.postMessage(executerModeleHighsHumalis(highs, req));
  } catch (erreur) {
    parentPort.postMessage({ erreur: String(erreur?.message ?? erreur) });
  }
});
`;

export function optimServeurMjs(): string {
  return `// Produit par Humalis : l'optimisation mathématique dans le serveur (worker_threads, file bornée, délais et plafonds).
import { existsSync, readFileSync, realpathSync, readdirSync, statSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { arch, homedir, platform } from 'node:os';
${OPTIM_COEUR_JS}

function entierPositifEnvOptimServeur(nom, defaut, max) {
  const brut = process.env[nom];
  if (brut === undefined || brut === '') return defaut;
  const n = Number(brut);
  if (!Number.isFinite(n) || n <= 0) return defaut;
  const entier = Math.floor(n);
  return max ? Math.min(entier, max) : entier;
}

function nombrePositifEnvOptimServeur(nom, defaut, max) {
  const brut = process.env[nom];
  if (brut === undefined || brut === '') return defaut;
  const n = Number(brut);
  if (!Number.isFinite(n) || n <= 0) return defaut;
  return max ? Math.min(n, max) : n;
}

function limitesOptimServeur() {
  return {
    maxVars: entierPositifEnvOptimServeur('HUMALIS_OPTIM_MAX_VARS', 50000, 500000),
    maxRows: entierPositifEnvOptimServeur('HUMALIS_OPTIM_MAX_ROWS', 100000, 1000000),
    maxArrets: entierPositifEnvOptimServeur('HUMALIS_OPTIM_MAX_ARRETS', 500, 5000),
    maxTaches: entierPositifEnvOptimServeur('HUMALIS_OPTIM_MAX_TACHES', 2000, 20000),
    tailleMaxFichier: entierPositifEnvOptimServeur('HUMALIS_OPTIM_TAILLE_MAX_FICHIER', 10 * 1024 * 1024, 50 * 1024 * 1024),
    delaiMax: nombrePositifEnvOptimServeur('HUMALIS_OPTIM_DELAI_MAX', 30, 3600),
  };
}

// ─── File bornée de calculs d'optimisation (HUMALIS_OPTIM_FILS / HUMALIS_OPTIM_FILE_MAX) ─

let optimActifsServeur = 0;
const fileAttenteOptimServeur = [];

function executerDansFileOptimServeur(tache) {
  const maxFils = entierPositifEnvOptimServeur('HUMALIS_OPTIM_FILS', 2, 32);
  const maxFile = entierPositifEnvOptimServeur('HUMALIS_OPTIM_FILE_MAX', 32, 1024);

  const lancer = (resolveFn, rejectFn) => {
    optimActifsServeur++;
    Promise.resolve()
      .then(tache)
      .then(resolveFn, rejectFn)
      .finally(() => {
        optimActifsServeur--;
        while (optimActifsServeur < maxFils && fileAttenteOptimServeur.length > 0) {
          const prochain = fileAttenteOptimServeur.shift();
          prochain();
        }
      });
  };

  return new Promise((resolveFn, rejectFn) => {
    if (optimActifsServeur < maxFils) {
      lancer(resolveFn, rejectFn);
    } else if (fileAttenteOptimServeur.length >= maxFile) {
      rejectFn(Object.assign(new Error("la file d'optimisation du serveur est saturée : réessayez dans quelques instants."), { statut: 503 }));
    } else {
      fileAttenteOptimServeur.push(() => lancer(resolveFn, rejectFn));
    }
  });
}

// ─── Localisation des moteurs HiGHS (WASM) et OR-Tools (natif) ────────────

function dossierCacheOptimServeur() {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'humalis');
}

function trouverModuleHighsServeur() {
  const ici = dirname(fileURLToPath(import.meta.url));
  const candidats = [
    join(ici, '..', '..', '..', 'optim', 'highs', 'highs.mjs'),
    join(ici, '..', '..', 'optim', 'highs', 'highs.mjs'),
    join(process.cwd(), 'optim', 'highs', 'highs.mjs'),
  ];
  if (process.env.HUMALIS_HIGHS_JS) candidats.push(process.env.HUMALIS_HIGHS_JS);
  candidats.push(join(dossierCacheOptimServeur(), 'highs', 'npm-1.16.0', 'package', 'build', 'highs.mjs'));
  for (const c of candidats) {
    if (existsSync(c)) return pathToFileURL(c).href;
  }
  for (const base of [ici + '/', process.cwd() + '/']) {
    try {
      return pathToFileURL(createRequire(base).resolve('highs')).href;
    } catch {}
  }
  throw new Error("le moteur HiGHS (optim/highs/highs.mjs) est introuvable sur le serveur.");
}

function trouverCliOrToolsServeur() {
  const exe = platform() === 'win32' ? 'humalis-ortools-cli.exe' : 'humalis-ortools-cli';
  const ici = dirname(fileURLToPath(import.meta.url));
  const candidats = [
    join(ici, '..', '..', '..', 'optim', 'ortools', platform() + '-' + arch(), exe),
    join(ici, '..', '..', 'optim', 'ortools', platform() + '-' + arch(), exe),
    join(process.cwd(), 'optim', 'ortools', platform() + '-' + arch(), exe),
  ];
  if (process.env.HUMALIS_ORTOOLS_CLI) candidats.push(process.env.HUMALIS_ORTOOLS_CLI);
  const dossierOr = join(dossierCacheOptimServeur(), 'ortools');
  const suffixe = '-' + platform() + '-' + arch();
  if (existsSync(dossierOr)) {
    try {
      const entrees = readdirSync(dossierOr)
        .filter((n) => n.startsWith('enveloppe-') && n.endsWith(suffixe))
        .map((n) => {
          const p = join(dossierOr, n, exe);
          return existsSync(p) ? { p, m: statSync(p).mtimeMs } : null;
        })
        .filter(Boolean)
        .sort((a, b) => b.m - a.m);
      for (const e of entrees) candidats.push(e.p);
    } catch {}
  }
  for (const c of candidats) {
    if (existsSync(c)) return c;
  }
  throw orToolsAbsent("le moteur OR-Tools (humalis-ortools-cli) est introuvable sur le serveur.");
}

/** Le moteur manque ou ne se lance pas ici : le serveur n'a pas planté, ce calcul est indisponible (503). */
function orToolsAbsent(message) {
  return Object.assign(new Error(message), { statut: 503 });
}

/** Au démarrage : null si OR-Tools répond sur cette machine, sinon ce qui manque et la commande qui l'installe. */
export async function verifierOrToolsServeur() {
  let cause;
  try {
    const cli = trouverCliOrToolsServeur();
    cause = await new Promise((fin) => {
      const enfant = spawn(cli, [], { stdio: ['pipe', 'pipe', 'pipe'], timeout: 30000, killSignal: 'SIGKILL' });
      let sortie = '';
      let plainte = '';
      enfant.stdout.on('data', (m) => { if (sortie.length < 10000) sortie += m; });
      enfant.stderr.on('data', (m) => { if (plainte.length < 10000) plainte += m; });
      enfant.on('error', (e) => fin(e.message));
      enfant.on('close', () => {
        try { JSON.parse(sortie); fin(null); } catch { fin(plainte.trim().slice(0, 300) || 'aucune réponse'); }
      });
      enfant.stdin.on('error', () => {});
      enfant.stdin.end('{}');
    });
  } catch (e) {
    cause = e.message;
  }
  if (cause === null) return null;
  return "OR-Tools ne répond pas sur cette machine (" + platform() + '-' + arch() + ') : ' + cause + " Les tournées, les emplois du temps et les contraintes logiques répondront 503. Pour l'installer ici, dans le dossier du serveur : npm run ortools";
}

const CODE_WORKER_HIGHS_SERVEUR = ${JSON.stringify(CODE_WORKER_SERVEUR_HIGHS)};

function appelerHighsServeur(requete, delaiSec) {
  return executerDansFileOptimServeur(() => new Promise((resolveFn, rejectFn) => {
    const moduleUrl = trouverModuleHighsServeur();
    const debut = performance.now();
    const worker = new Worker(CODE_WORKER_HIGHS_SERVEUR, {
      eval: true,
      type: 'module',
      workerData: { moduleUrl },
    });
    let fini = false;

    const terminer = () => {
      clearTimeout(minuteur);
      worker.removeAllListeners();
      worker.terminate().catch(() => {});
    };

    const gardeFouMs = Math.max(1500, Math.ceil(delaiSec * 1000) + 3000);
    const minuteur = setTimeout(() => {
      if (fini) return;
      fini = true;
      terminer();
      resolveFn({ statut: 'temps depasse', objectif: null, ecart: 0, duree: (performance.now() - debut) / 1000, valeurs: null, noms: null });
    }, gardeFouMs);

    worker.on('message', (msg) => {
      if (fini) return;
      fini = true;
      terminer();
      if (!msg) return rejectFn(new Error("le moteur d'optimisation HiGHS n'a renvoyé aucune réponse."));
      if (msg.erreur) return rejectFn(new Error(msg.erreur));
      resolveFn(msg);
    });

    worker.on('error', (err) => {
      if (fini) return;
      fini = true;
      terminer();
      rejectFn(err instanceof Error ? err : new Error(String(err)));
    });

    worker.on('exit', (code) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      rejectFn(new Error("le fil d'optimisation HiGHS s'est arrêté inopinément (code " + code + ').'));
    });

    worker.postMessage(requete);
  }));
}

export function appelerOrToolsServeur(requete, delaiSec) {
  return executerDansFileOptimServeur(() => new Promise((resolveFn, rejectFn) => {
    const cli = trouverCliOrToolsServeur();
    const debut = performance.now();
    const enfant = spawn(cli, [], { stdio: ['pipe', 'pipe', 'pipe'] });
    const morceaux = [];
    const erreurs = [];
    let tailleSortie = 0;
    let fini = false;

    const gardeFouMs = Math.max(2000, Math.ceil(delaiSec * 1000) + 3000);
    const minuteur = setTimeout(() => {
      if (fini) return;
      fini = true;
      try { enfant.kill('SIGKILL'); } catch {}
      resolveFn({
        statut: 'temps depasse',
        objectif: null,
        ecart: 0,
        duree: (performance.now() - debut) / 1000,
        valeurs: null,
        tournees: [],
        debuts: null,
        fins: null,
        distance_totale: 0,
        duree_totale: 0,
      });
    }, gardeFouMs);

    enfant.stdout.on('data', (chunk) => {
      tailleSortie += chunk.length;
      if (tailleSortie > 64 * 1024 * 1024) {
        if (!fini) {
          fini = true;
          clearTimeout(minuteur);
          try { enfant.kill('SIGKILL'); } catch {}
          rejectFn(new Error("la réponse du moteur OR-Tools dépasse la taille maximale autorisée."));
        }
        return;
      }
      morceaux.push(chunk);
    });

    enfant.stderr.on('data', (chunk) => {
      if (erreurs.length < 16) erreurs.push(chunk);
    });

    enfant.on('error', (err) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      rejectFn(orToolsAbsent("impossible de lancer le moteur OR-Tools : " + err.message));
    });

    enfant.on('close', (code) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      const brut = Buffer.concat(morceaux).toString('utf8').trim();
      if (!brut) {
        const errTxt = Buffer.concat(erreurs).toString('utf8').trim().slice(0, 200);
        const message = "le moteur OR-Tools n'a renvoyé aucune réponse" + (errTxt ? ' (' + errTxt + ')' : '') + '.';
        // 126 et 127 : le système n'a pas pu lancer le programme (autre machine, bibliothèque absente).
        return rejectFn(code === 126 || code === 127 ? orToolsAbsent(message) : new Error(message));
      }
      try {
        const rep = JSON.parse(brut);
        if (rep.erreur) return rejectFn(new Error(rep.erreur));
        resolveFn(rep);
      } catch (e) {
        rejectFn(new Error("réponse JSON invalide du moteur OR-Tools : " + String(e?.message ?? e)));
      }
    });

    enfant.stdin.on('error', () => {});
    enfant.stdin.end(JSON.stringify(requete));
  }));
}

// ─── Confinement des fichiers modèles .lp / .mps ──────────────────────────

function cheminModeleSurServeur(chemin, ligne) {
  const { texte, ext } = validerCheminModeleHumalis(chemin, ligne);
  const dossierBase = resolve(process.env.HUMALIS_DOSSIER_MODELES || 'donnees-modeles');
  if (isAbsolute(texte)) {
    throw new Error('« resoudre fichier modele » n’accepte qu’un chemin relatif au dossier des modèles (ligne ' + ligne + ').');
  }
  const complet = resolve(dossierBase, texte);
  let st;
  try {
    st = statSync(complet);
  } catch {
    throw new Error('fichier modèle introuvable : « ' + texte + ' » (ligne ' + ligne + ').');
  }
  const racine = realpathSync(dossierBase);
  const vrai = realpathSync(complet);
  if (vrai !== racine && !vrai.startsWith(racine + sep)) {
    throw new Error('« resoudre fichier modele » refuse tout fichier hors du dossier des modèles (ligne ' + ligne + ').');
  }
  if (!st.isFile()) {
    throw new Error('« ' + texte + ' » n’est pas un fichier ordinaire (ligne ' + ligne + ').');
  }
  return { vrai, ext, taille: st.size, texte };
}

export function resteHumalis(a, b) {
  const x = Number(a), y = Number(b);
  if (y === 0) throw new Error('division par zéro dans « reste de ». ');
  return x % y;
}

export function quotientHumalis(a, b) {
  const x = Number(a), y = Number(b);
  if (y === 0) throw new Error('division par zéro dans « quotient de ». ');
  return Math.trunc(x / y);
}

export function racineHumalis(a) {
  const x = Number(a);
  if (x < 0) throw new Error('un nombre négatif n’a pas de racine.');
  return Math.sqrt(x);
}

function erreurEntreeOptimServeur(fn) {
  try {
    return fn();
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    if (typeof e.statut !== 'number') e.statut = 400;
    throw e;
  }
}

export async function optimiserHumalis(spec) {
  const { estCpSat, delai, requete, infos } = erreurEntreeOptimServeur(() => preparerOptimiserHumalis(spec, limitesOptimServeur()));
  const rep = estCpSat ? await appelerOrToolsServeur(requete, delai) : await appelerHighsServeur(requete, delai);
  return extraireOptimiserHumalis(spec, infos, rep);
}

export async function resoudreFichierModeleHumalis(chemin, delaiBrut, ligne) {
  const { delai, ext, donnees, maxVars, maxRows } = erreurEntreeOptimServeur(() => {
    const limites = limitesOptimServeur();
    const delai = bornerDelaiOptimHumalis(delaiBrut, limites, ligne);
    const { vrai, ext, taille, texte } = cheminModeleSurServeur(chemin, ligne);
    if (taille <= 0) {
      throw new Error('le fichier modèle « ' + texte + ' » est vide (ligne ' + ligne + ').');
    }
    if (taille > limites.tailleMaxFichier) {
      throw new Error('le fichier modèle « ' + texte + ' » dépasse la taille maximale autorisée de ' + Math.round(limites.tailleMaxFichier / (1024 * 1024)) + ' Mo (ligne ' + ligne + ').');
    }
    const donnees = ext === 'lp' ? readFileSync(vrai, 'utf8') : new Uint8Array(readFileSync(vrai));
    return { delai, ext, donnees, maxVars: limites.maxVars, maxRows: limites.maxRows };
  });
  let rep;
  try {
    rep = await appelerHighsServeur({ genre: 'fichier', format: ext, donnees, delai, deterministe: true, maxVars, maxRows }, delai);
  } catch (err) {
    const e = err instanceof Error ? err : new Error(String(err));
    if (typeof e.statut !== 'number') e.statut = 400;
    throw e;
  }
  return extraireFichierModeleHumalis(rep);
}

export async function planifierTourneesHumalis(spec) {
  const { req, delai, depot0, libelleNoeud } = erreurEntreeOptimServeur(() => preparerTourneesHumalis(spec, limitesOptimServeur()));
  const rep = await appelerOrToolsServeur(req, delai);
  return extraireTourneesHumalis(depot0, libelleNoeud, rep);
}

export async function planifierEmploiDuTempsHumalis(spec) {
  const { req, delai, n, noms, resNoms } = erreurEntreeOptimServeur(() => preparerEmploiDuTempsHumalis(spec, limitesOptimServeur()));
  const rep = await appelerOrToolsServeur(req, delai);
  return extraireEmploiDuTempsHumalis(n, noms, resNoms, rep);
}

export async function affecterHumalis(spec) {
  const prep = erreurEntreeOptimServeur(() => preparerAffecterHumalis(spec, limitesOptimServeur()));
  if (prep.impossibleDirect) {
    return { statut: 'impossible', coutTotal: null, cout_total: null, objectif: null, duree: 0, affectations: [] };
  }
  const rep = prep.estCpSat ? await appelerOrToolsServeur(prep.req, prep.delai) : await appelerHighsServeur(prep.req, prep.delai);
  return extraireAffecterHumalis(prep.ns, prep.nc, prep.sources, prep.cibles, prep.couts, rep);
}
`;
}
