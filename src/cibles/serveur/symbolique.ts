/**
 * Calcul symbolique exact dans le serveur produit (Zone 7, étape Y6) : `src/humalis/symbolique.mjs`.
 * Écrit uniquement si une action ou une tâche planifiée du serveur emploie une phrase symbolique.
 *
 * Garanties d'exploitation et de sécurité (§ 6 et § 8) :
 * - jamais sur le fil principal HTTP : chaque calcul s'exécute en `worker_threads` sous une file de
 *   concurrence bornée (`HUMALIS_SYMBOLIQUE_FILS`, 2 par défaut ; `HUMALIS_SYMBOLIQUE_FILE_MAX`, 32 par défaut) ;
 * - temps toujours borné : 5 secondes par défaut, configurable par `HUMALIS_SYMBOLIQUE_DELAI_MAX` (en secondes),
 *   avec arrêt réel (`worker.terminate()`) si le moteur ne rend pas la main ;
 * - zéro fuite mémoire : chaque handle SymEngine est libéré à la fin de la requête ;
 * - module WebAssembly local (`symbolique/humalis-symbolique.mjs` + `.wasm`), jamais de CDN.
 */
import { NOMS_SYMBOLIQUE_JS } from '../commun/symbolique-js.js';
import { VERSION_ENVELOPPE_SYMBOLIQUE, VERSION_SYMENGINE } from '../commun/symbolique-meta.js';
import { SYMBOLIQUE_FACADE_COMMUNE_JS, SYMBOLIQUE_TRAVAILLEUR_CORPS_JS } from '../commun/symbolique-web.js';

export const NOMS_SYMBOLIQUE_SERVEUR = NOMS_SYMBOLIQUE_JS;

const CODE_WORKER_SERVEUR_SYMBOLIQUE = `
import { parentPort, workerData } from 'node:worker_threads';
const { moduleUrl } = workerData;
let modPromise;
async function obtenirMod() {
  if (!modPromise) {
    modPromise = (async () => {
      const mod = await import(moduleUrl);
      const fabrique = mod.default ?? mod;
      return await fabrique();
    })();
  }
  return await modPromise;
}
${SYMBOLIQUE_TRAVAILLEUR_CORPS_JS}
parentPort.on('message', async (req) => {
  try {
    const mod = await obtenirMod();
    parentPort.postMessage({ resultat: executerRequeteSymboliqueHumalis(mod, req) });
  } catch (erreur) {
    parentPort.postMessage({ erreur: String(erreur?.message ?? erreur) });
  }
});
`;

export function symboliqueServeurMjs(): string {
  return `// Produit par Humalis : calcul symbolique exact dans le serveur (worker_threads, file bornée, délai strict).
import { existsSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { homedir, platform } from 'node:os';

function entierPositifEnvSymServeur(nom, defaut, max) {
  const brut = process.env[nom];
  if (brut === undefined || brut === '') return defaut;
  const n = Number(brut);
  if (!Number.isFinite(n) || n <= 0) return defaut;
  const entier = Math.floor(n);
  return max ? Math.min(entier, max) : entier;
}

function nombrePositifEnvSymServeur(nom, defaut, max) {
  const brut = process.env[nom];
  if (brut === undefined || brut === '') return defaut;
  const n = Number(brut);
  if (!Number.isFinite(n) || n <= 0) return defaut;
  return max ? Math.min(n, max) : n;
}

function dossierCacheSymServeur() {
  if (process.env.HUMALIS_CACHE) return process.env.HUMALIS_CACHE;
  if (platform() === 'darwin') return join(homedir(), 'Library', 'Caches', 'humalis');
  if (platform() === 'win32') return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), 'humalis');
  return join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'humalis');
}

function trouverModuleSymServeur() {
  const ici = dirname(fileURLToPath(import.meta.url));
  const candidats = [
    join(ici, '..', '..', '..', 'symbolique', 'humalis-symbolique.mjs'),
    join(ici, '..', '..', 'symbolique', 'humalis-symbolique.mjs'),
    join(process.cwd(), 'symbolique', 'humalis-symbolique.mjs'),
  ];
  if (process.env.HUMALIS_SYMBOLIQUE_WASM) {
    candidats.push(join(process.env.HUMALIS_SYMBOLIQUE_WASM, 'humalis-symbolique.mjs'));
  }
  candidats.push(join(dossierCacheSymServeur(), 'symbolique', 'wasm-${VERSION_SYMENGINE}-v${VERSION_ENVELOPPE_SYMBOLIQUE}', 'humalis-symbolique.mjs'));
  for (const c of candidats) {
    if (existsSync(c)) return pathToFileURL(c).href;
  }
  throw new Error('le moteur de calcul symbolique (symbolique/humalis-symbolique.mjs) est introuvable sur le serveur.');
}

const CODE_WORKER_SYM_SERVEUR = ${JSON.stringify(CODE_WORKER_SERVEUR_SYMBOLIQUE)};

let symActifsServeur = 0;
const fileAttenteSymServeur = [];

function executerDansFileSymServeur(tache) {
  const maxFils = entierPositifEnvSymServeur('HUMALIS_SYMBOLIQUE_FILS', 2, 32);
  const maxFile = entierPositifEnvSymServeur('HUMALIS_SYMBOLIQUE_FILE_MAX', 32, 1024);

  const lancer = (resolveFn, rejectFn) => {
    symActifsServeur++;
    Promise.resolve()
      .then(tache)
      .then(resolveFn, rejectFn)
      .finally(() => {
        symActifsServeur--;
        while (symActifsServeur < maxFils && fileAttenteSymServeur.length > 0) {
          const prochain = fileAttenteSymServeur.shift();
          prochain();
        }
      });
  };

  return new Promise((resolveFn, rejectFn) => {
    if (symActifsServeur < maxFils) {
      lancer(resolveFn, rejectFn);
    } else if (fileAttenteSymServeur.length >= maxFile) {
      rejectFn(Object.assign(new Error('la file de calcul symbolique du serveur est saturée : réessayez dans quelques instants.'), { statut: 503 }));
    } else {
      fileAttenteSymServeur.push(() => lancer(resolveFn, rejectFn));
    }
  });
}

function appelerMoteurSymboliqueHumalis(requete, ligne) {
  const delaiSec = nombrePositifEnvSymServeur('HUMALIS_SYMBOLIQUE_DELAI_MAX', 5, 120);
  const delaiMs = Math.max(50, Math.round(delaiSec * 1000));
  return executerDansFileSymServeur(() => new Promise((resolveFn, rejectFn) => {
    const moduleUrl = trouverModuleSymServeur();
    const worker = new Worker(CODE_WORKER_SYM_SERVEUR, {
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

    const minuteur = setTimeout(() => {
      if (fini) return;
      fini = true;
      terminer();
      rejectFn(Object.assign(new Error('le calcul symbolique a dépassé le délai maximal autorisé (' + delaiSec + ' s) (ligne ' + ligne + ').'), { statut: 408 }));
    }, delaiMs + 500);

    worker.on('message', (msg) => {
      if (fini) return;
      fini = true;
      terminer();
      if (!msg) return rejectFn(Object.assign(new Error('le moteur de calcul symbolique n’a renvoyé aucune réponse (ligne ' + ligne + ').'), { statut: 500 }));
      if (msg.erreur) return rejectFn(Object.assign(new Error(msg.erreur + ' (ligne ' + ligne + ')'), { statut: 400 }));
      resolveFn(msg.resultat);
    });

    worker.on('error', (err) => {
      if (fini) return;
      fini = true;
      terminer();
      rejectFn(Object.assign(err instanceof Error ? err : new Error(String(err)), { statut: 500 }));
    });

    worker.on('exit', (code) => {
      if (fini) return;
      fini = true;
      clearTimeout(minuteur);
      rejectFn(Object.assign(new Error('le fil de calcul symbolique s’est arrêté inopinément (code ' + code + ') (ligne ' + ligne + ').'), { statut: 500 }));
    });

    worker.postMessage({ ...requete, delaiMs });
  }));
}

${SYMBOLIQUE_FACADE_COMMUNE_JS}
`;
}
