/** Le fil à part qui vérifie : le compilateur y travaille sans retenir les suggestions ni les aides de l'éditeur. */
import { parentPort } from 'node:worker_threads';
import { lireSurLeDisque, listerSurLeDisque, verifierAvec, versDiagnostics } from './diagnostics.js';
import type { DemandeDeVerification, ReponseDeVerification } from './verification-a-part.js';

let ouverts = new Map<string, string>();
let racines: readonly string[] = [];
const verifier = verifierAvec(lireSurLeDisque, listerSurLeDisque, {
  lireOuvert: (chemin) => ouverts.get(chemin),
  racinesEspace: () => racines,
});

parentPort?.on('message', (demande: DemandeDeVerification) => {
  ouverts = demande.ouverts;
  racines = demande.racinesEspace ?? [];
  parentPort!.postMessage({ numero: demande.numero, diagnostics: versDiagnostics(demande.source, verifier, demande.chemin) } satisfies ReponseDeVerification);
});
