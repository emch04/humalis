/**
 * Option locale `or-tools-wasm` 2.2.1 (licence Apache 2.0, basé sur Google OR-Tools 9.15) pour la cible web et bureau :
 * - Jamais téléchargé silencieusement depuis un CDN ni embarqué par défaut (modules ~7–15 Mo chacun).
 * - Fourni localement via la variable d'environnement `HUMALIS_ORTOOLS_WASM` (exactement comme
 *   `HUMALIS_DUCKDB_EXTENSIONS` en Z3) ; en son absence, la compilation web/bureau d'un bloc OR-Tools est refusée
 *   avec le code `HUM-4092` invitant à placer le calcul dans une action du serveur.
 * - Seuls les fichiers du ou des solveurs réellement utilisés (`cp-sat` et/ou `routing`) sont copiés dans
 *   `public/humalis/optim/ortools/`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const VERSION_ORTOOLS_WASM = '2.2.1';
export const ADRESSE_ORTOOLS_WASM = `https://registry.npmjs.org/or-tools-wasm/-/or-tools-wasm-${VERSION_ORTOOLS_WASM}.tgz`;
export const EMPREINTE_ORTOOLS_WASM = '5069300a230d3742be8665312b58df76cefe1c79b075c1f9b0a6b5025acca9e7';

export interface BesoinsOrToolsWasm {
  cpsat?: boolean;
  routing?: boolean;
}

const FICHIERS_COMMUNS = [
  'browser/browser_threading.js',
  'browser/runtime_loader.js',
  'browser/runtime_loader_core.js',
];

const FICHIERS_CPSAT = [
  'browser/cp-sat.js',
  'browser/runtime/cp_sat.js',
  'wasm/cp_sat_runtime.js',
  'wasm/cp_sat_runtime.wasm',
  'wasm/cp_sat_runtime_asyncify.js',
  'wasm/cp_sat_runtime_asyncify.wasm',
];

const FICHIERS_ROUTING = [
  'browser/routing.js',
  'browser/runtime/routing.js',
  'wasm/routing_runtime.js',
  'wasm/routing_runtime.wasm',
  'wasm/routing_runtime_asyncify.js',
  'wasm/routing_runtime_asyncify.wasm',
];

function trouverRacineJavascript(dossier: string): string | undefined {
  const candidats = [
    dossier,
    join(dossier, 'build', 'javascript'),
    join(dossier, 'package', 'build', 'javascript'),
    join(dossier, `npm-${VERSION_ORTOOLS_WASM}`, 'package', 'build', 'javascript'),
  ];
  for (const c of candidats) {
    if (existsSync(join(c, 'browser', 'runtime_loader.js'))) return c;
  }
  return undefined;
}

/**
 * Lit les fichiers locaux de `or-tools-wasm` depuis `dossier` (par défaut `process.env.HUMALIS_ORTOOLS_WASM`).
 * Retourne `{ fichiers }` (chemins relatifs sous `public/humalis/optim/ortools/`) ou `{ manque }`.
 */
export function lireOrToolsWasm(
  dossier = process.env.HUMALIS_ORTOOLS_WASM,
  besoins: BesoinsOrToolsWasm = { cpsat: true, routing: true },
): { fichiers?: Map<string, Buffer>; manque?: string } {
  if (!dossier || !dossier.trim()) {
    return { manque: 'HUMALIS_ORTOOLS_WASM n’est pas réglé' };
  }
  const racine = trouverRacineJavascript(dossier.trim());
  if (!racine) {
    return {
      manque: `aucun dossier or-tools-wasm valide trouvé dans « ${dossier} » (attendu : browser/runtime_loader.js et wasm/*_runtime.wasm)`,
    };
  }
  const requis = [
    ...FICHIERS_COMMUNS,
    ...(besoins.cpsat ? FICHIERS_CPSAT : []),
    ...(besoins.routing ? FICHIERS_ROUTING : []),
  ];
  const fichiers = new Map<string, Buffer>();
  for (const rel of requis) {
    const chemin = join(racine, rel);
    if (!existsSync(chemin)) {
      return { manque: `fichier « ${rel} » manquant dans or-tools-wasm (« ${racine} »)` };
    }
    fichiers.set(rel, readFileSync(chemin));
  }
  return { fichiers };
}

export function licencesTiercesOrToolsWasm(): string {
  return `## OR-Tools WebAssembly (option locale)

Ce site héberge localement \`or-tools-wasm\` ${VERSION_ORTOOLS_WASM} (portage WebAssembly de Google OR-Tools 9.15), distribué sous licence Apache 2.0 (https://www.apache.org/licenses/LICENSE-2.0).
`;
}
