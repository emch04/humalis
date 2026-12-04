/**
 * Ce que demandent les modules JavaScript recopiés dans le projet (« utiliser module ») : leurs paquets (three,
 * gsap…), lus dans leurs imports, avec les versions essayées.
 */

/**
 * Versions essayées ensemble. Le package.json écrit à côté du module (ou plus haut, jusqu'au dossier du fichier
 * Humalis) passe avant elles ; un paquet que ni l'un ni l'autre ne fixe part en `latest`, et la commande le dit.
 */
export const VERSIONS_PAQUETS: Record<string, string> = {
  three: '0.187.0',
  postprocessing: '6.39.6',
  gsap: '3.15.0',
  lenis: '1.3.27',
};
const VERSION_TYPES_THREE = '0.187.0';

/** `three`, `three/addons/x`, `@scope/paquet/x` → le nom du paquet ; undefined pour un chemin relatif ou un module de Node. */
function nomDuPaquet(specificateur: string): string | undefined {
  if (specificateur.startsWith('.') || specificateur.startsWith('/') || specificateur.startsWith('node:')) return undefined;
  const parties = specificateur.split('/');
  return specificateur.startsWith('@') ? parties.slice(0, 2).join('/') : parties[0];
}

/** Les paquets importés par un fichier JavaScript ou TypeScript. */
export function paquetsImportes(code: string): string[] {
  const motifs = [
    /^\s*(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]/gm,
    /^\s*import\s*['"]([^'"]+)['"]/gm,
    /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  const trouves = new Set<string>();
  for (const motif of motifs) {
    for (const m of code.matchAll(motif)) {
      const nom = nomDuPaquet(m[1]);
      if (nom) trouves.add(nom);
    }
  }
  return [...trouves].sort();
}

/** Ce qu'il faut ajouter au package.json pour ces modules ; `versions` : celles des package.json des modules. */
export function dependancesDesModules(codes: string[], versions: Record<string, string> = {}): { dependances: Record<string, string>; dependancesDev: Record<string, string> } {
  const dependances: Record<string, string> = {};
  const dependancesDev: Record<string, string> = {};
  for (const nom of codes.flatMap(paquetsImportes)) dependances[nom] = versions[nom] ?? VERSIONS_PAQUETS[nom] ?? 'latest';
  if (dependances.three) dependancesDev['@types/three'] = VERSION_TYPES_THREE;
  return { dependances, dependancesDev };
}

/** Les paquets importés dont aucune version n'est fixée (ni par un package.json, ni par Humalis) : ils partiraient en `latest`. */
export function paquetsSansVersion(codes: string[], versions: Record<string, string> = {}): string[] {
  return [...new Set(codes.flatMap(paquetsImportes))].filter((nom) => versions[nom] === undefined && VERSIONS_PAQUETS[nom] === undefined).sort();
}

/** Les versions des modules lus, réunies (le premier module qui fixe un paquet l'emporte). */
export function versionsDesModules(fichiers: Iterable<{ versions?: Record<string, string> }>): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const f of fichiers) for (const [nom, version] of Object.entries(f.versions ?? {})) versions[nom] ??= version;
  return versions;
}
