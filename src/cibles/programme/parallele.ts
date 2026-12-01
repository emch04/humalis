/**
 * Le calcul sur plusieurs cœurs dans un programme Node (« transformer … en parallele », « filtrer … en parallele »).
 *
 * Pour les listes assez grandes (>= 512 éléments) et sur une machine à plusieurs cœurs, le travail est découpé en
 * tranches envoyées à des fils de travail (`node:worker_threads`) exécutant le même fichier `programme.mjs`.
 * La synchronisation par `SharedArrayBuffer` + `Atomics.wait` et `receiveMessageOnPort` permet de rester synchrone
 * (sans transformer les fonctions appelantes en `async`) tout en garantissant exactement le même ordre qu'en séquentiel.
 * En dessous du seuil (ou sur un seul cœur), le calcul s'exécute directement en séquentiel.
 */
export const IMPORTS_PARALLELE = `import { Worker, isMainThread, workerData, MessageChannel, receiveMessageOnPort } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
`;

export const PARALLELE_JS = `
const SEUIL_PARALLELE_HUMALIS = 512;

function executerEnParalleleHumalis(operation, liste, fn, cle, captures) {
  if (!Array.isArray(liste)) {
    return operation === 'transformer' ? transformerHumalis(liste, fn) : filtrerHumalis(liste, fn);
  }
  const coeurs = isMainThread ? availableParallelism() : 1;
  if (liste.length < SEUIL_PARALLELE_HUMALIS || coeurs <= 1) {
    return operation === 'transformer' ? transformerHumalis(liste, fn) : filtrerHumalis(liste, fn);
  }
  const nbFils = Math.min(coeurs, Math.max(2, Math.ceil(liste.length / 256)));
  const sab = new SharedArrayBuffer(nbFils * 4);
  const verrous = new Int32Array(sab);
  const fils = [];
  const ports = [];
  const taille = Math.ceil(liste.length / nbFils);
  for (let i = 0; i < nbFils; i++) {
    const debut = i * taille;
    const fin = Math.min(liste.length, debut + taille);
    if (debut >= fin) {
      Atomics.store(verrous, i, 1);
      ports.push(null);
      fils.push(null);
      continue;
    }
    const { port1, port2 } = new MessageChannel();
    ports.push(port1);
    const worker = new Worker(new URL(import.meta.url), {
      workerData: {
        humalisParallele: true,
        operation,
        cle,
        captures,
        tranche: liste.slice(debut, fin),
        sab,
        index: i,
        port: port2,
      },
      transferList: [port2],
    });
    fils.push(worker);
  }
  let premiereErreur = null;
  const sortie = [];
  for (let i = 0; i < nbFils; i++) {
    while (Atomics.load(verrous, i) === 0) Atomics.wait(verrous, i, 0);
    const port = ports[i];
    if (!port) continue;
    const recu = receiveMessageOnPort(port);
    port.close();
    if (fils[i]) fils[i].terminate();
    const message = recu?.message;
    if (!message) {
      if (!premiereErreur) premiereErreur = new Error('un fil de travail parallèle s’est arrêté sans réponse.');
    } else if (message.erreur !== undefined) {
      if (!premiereErreur) premiereErreur = new Error(message.erreur);
    } else {
      for (const item of message.valeurs) sortie.push(item);
    }
  }
  if (premiereErreur) throw premiereErreur;
  return sortie;
}

function transformerParalleleHumalis(liste, fn, cle, captures) {
  return executerEnParalleleHumalis('transformer', liste, fn, cle, captures);
}

function filtrerParalleleHumalis(liste, fn, cle, captures) {
  return executerEnParalleleHumalis('filtrer', liste, fn, cle, captures);
}
`;

/** Génère la table des fonctions parallèles et le point d'entrée des fils de travail. */
export function blocParalleleProgramme(paralleles: { cle: string; fabrique: string }[]): string {
  const entrees = paralleles.map(({ cle, fabrique }) => `  ${JSON.stringify(cle)}: ${fabrique},`).join('\n');
  return `
// ─── Les fonctions parallèles (worker_threads) ───────────────────────────

const FONCTIONS_PARALLELES_HUMALIS = {
${entrees}
};

function executerTravailleurParalleleHumalis() {
  const { operation, cle, captures, tranche, sab, index, port } = workerData;
  const verrous = new Int32Array(sab);
  try {
    const fn = FONCTIONS_PARALLELES_HUMALIS[cle](captures);
    const valeurs = operation === 'transformer' ? transformerHumalis(tranche, fn) : filtrerHumalis(tranche, fn);
    port.postMessage({ valeurs });
  } catch (erreur) {
    port.postMessage({ erreur: raisonHumalis(erreur) });
  } finally {
    port.close();
    Atomics.store(verrous, index, 1);
    Atomics.notify(verrous, index);
  }
}
`;
}
