/**
 * Ce que demandent les composants React recopiés dans le projet : leurs
 * paquets (three, gsap…), lus dans leurs imports, et le chargement différé
 * de ceux qui tirent une bibliothèque 3D, trop lourde pour partir avec la page.
 */

/**
 * Versions essayées ensemble. Le package.json écrit à côté du module (ou plus haut, jusqu'au dossier du fichier
 * Humalis) passe avant elles ; un paquet que ni l'un ni l'autre ne fixe part en `latest`, et la commande le dit.
 */
export const VERSIONS_PAQUETS_REACT: Record<string, string> = {
  three: '0.187.0',
  '@react-three/fiber': '9.8.2',
  '@react-three/drei': '10.7.9',
  '@react-three/postprocessing': '3.2.2',
  postprocessing: '6.39.6',
  gsap: '3.15.0',
  lenis: '1.3.27',
};
const VERSION_TYPES_THREE = '0.187.0';

/** Déjà fournis par le projet produit, ou propres à Node. */
const DEJA_LA = new Set(['react', 'react-dom', 'react-router']);

/** `three`, `@react-three/fiber/x` → le nom du paquet ; undefined pour un chemin relatif ou un module de Node. */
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
      if (nom && !DEJA_LA.has(nom)) trouves.add(nom);
    }
  }
  return [...trouves].sort();
}

/** Ce qu'il faut ajouter au package.json pour ces composants ; `versions` : celles des package.json des modules. */
export function dependancesDesComposantsReact(codes: string[], versions: Record<string, string> = {}): { dependances: Record<string, string>; dependancesDev: Record<string, string> } {
  const dependances: Record<string, string> = {};
  const dependancesDev: Record<string, string> = {};
  for (const nom of codes.flatMap(paquetsImportes)) dependances[nom] = versions[nom] ?? VERSIONS_PAQUETS_REACT[nom] ?? 'latest';
  // @react-three/* attend three en pair : sans lui, npm en prendrait une version non essayée.
  if (Object.keys(dependances).some((nom) => nom.startsWith('@react-three/'))) dependances.three ??= VERSIONS_PAQUETS_REACT.three;
  if (dependances.three) dependancesDev['@types/three'] = VERSION_TYPES_THREE;
  return { dependances, dependancesDev };
}

/** Les paquets importés dont aucune version n'est fixée (ni par un package.json, ni par Humalis) : ils partiraient en `latest`. */
export function paquetsSansVersion(codes: string[], versions: Record<string, string> = {}): string[] {
  return [...new Set(codes.flatMap(paquetsImportes))].filter((nom) => versions[nom] === undefined && VERSIONS_PAQUETS_REACT[nom] === undefined).sort();
}

/** Les versions des modules lus, réunies (le premier module qui fixe un paquet l'emporte). */
export function versionsDesModules(fichiers: Iterable<{ versions?: Record<string, string> }>): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const f of fichiers) for (const [nom, version] of Object.entries(f.versions ?? {})) versions[nom] ??= version;
  return versions;
}

export const utiliseLa3D = (code: string): boolean => paquetsImportes(code).some((p) => p === 'three' || p.startsWith('@react-three/'));

/** Un composant qui charge le vrai à part : le texte de la page s'affiche sans attendre la 3D. */
export function enveloppeDifferee(module: string): string {
  return `// Produit par Humalis : ce composant utilise une bibliothèque 3D, chargée à part.
import { lazy, Suspense, type ComponentType } from 'react';

type Proprietes = Record<string, unknown>;
const Composant = lazy(() => import('./${module}') as unknown as Promise<{ default: ComponentType<Proprietes> }>);

export default function ComposantDiffere(props: Proprietes) {
  return (
    <Suspense fallback={null}>
      <Composant {...props} />
    </Suspense>
  );
}
`;
}

/**
 * L'enveloppe d'un « utiliser module » : le contrat est `(element, proprietes) => retour`, sans framework.
 * Le retour est une fonction de nettoyage, ou `{ mettreAJour(proprietes), detruire() }` ; sans `mettreAJour`,
 * le module est relancé quand ses propriétés changent. Le fichier est chargé à part.
 */
export function enveloppeModule(module: string): string {
  return `// Produit par Humalis : relie un module JavaScript à la page. Le module ne dépend d'aucun framework.
import { useEffect, useRef, useState } from 'react';

type Proprietes = Record<string, unknown>;
type Instance = void | (() => void) | { mettreAJour?: (proprietes: Proprietes) => void; detruire?: () => void };
type Module = (element: HTMLElement, proprietes: Proprietes) => Instance | Promise<Instance>;

const charger = () => import('./${module}') as unknown as Promise<{ default: Module }>;
const fermer = (instance: Instance) => {
  if (typeof instance === 'function') instance();
  else instance?.detruire?.();
};

export default function ModuleHumalis(props: Proprietes) {
  const cadre = useRef<HTMLDivElement>(null);
  const proprietes = useRef(props);
  proprietes.current = props;
  const instance = useRef<Instance>(undefined);
  const premiere = useRef(true);
  const [relance, relancer] = useState(0);
  const cle = JSON.stringify(props);

  useEffect(() => {
    let fini = false;
    const element = cadre.current!;
    charger()
      .then((m) => m.default(element, proprietes.current))
      .then((i) => {
        if (fini) fermer(i);
        else instance.current = i;
      })
      .catch((erreur) => console.error(erreur));
    return () => {
      fini = true;
      fermer(instance.current);
      instance.current = undefined;
      element.replaceChildren();
    };
  }, [relance]);

  useEffect(() => {
    if (premiere.current) {
      premiere.current = false;
      return;
    }
    const i = instance.current;
    if (i && typeof i === 'object' && i.mettreAJour) i.mettreAJour(proprietes.current);
    else relancer((n) => n + 1);
  }, [cle]);

  return <div ref={cadre} />;
}
`;
}
