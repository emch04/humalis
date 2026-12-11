/**
 * La simulation dans une page (Zone 5, S6) : ce que la commande vérifie avant de produire une cible. MuJoCo et les
 * programmes tournent en WebAssembly dans la page : la cible web seulement (l'application de bureau et les autres
 * cibles le refusent, avec la ligne).
 */
import type { Application } from '../ri/types.js';
import type { Diagnostic } from '../analyse/erreurs.js';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { assemblerMonde, construireProgrammeWasm, type FichierCompile } from './lanceur.js';
import { echapper, fichiersDuProjet } from './essais.js';

export interface SimulationDeLaPage {
  monde: string;
  avec: string[];
  largeur: number;
  hauteur: number;
  ligne: number;
}

/** Les éléments « simulation » des pages, et les mondes nommés par « recommencer la simulation ». */
export function simulationsDeLApplication(application: Application): { simulations: SimulationDeLaPage[]; recommencees: { monde: string; ligne: number }[] } {
  const simulations: SimulationDeLaPage[] = [];
  const recommencees: { monde: string; ligne: number }[] = [];
  const vus = new Set<unknown>();
  const parcourir = (x: unknown): void => {
    if (x === null || typeof x !== 'object' || vus.has(x)) return;
    vus.add(x);
    if (Array.isArray(x)) { for (const e of x) parcourir(e); return; }
    const o = x as Record<string, unknown>;
    if (o.type === 'simulation' && typeof o.monde === 'string') simulations.push({ monde: o.monde, avec: o.avec as string[], largeur: o.largeur as number, hauteur: o.hauteur as number, ligne: o.ligne as number });
    else if (o.type === 'recommencerSimulation' && typeof o.monde === 'string') recommencees.push({ monde: o.monde, ligne: (o.ligne as number | undefined) ?? 0 });
    for (const v of Object.values(o)) parcourir(v);
  };
  parcourir(application.ecrans);
  return { simulations, recommencees };
}

/** Les refus de la cible : une simulation hors du web, un « recommencer » sans simulation de ce nom. */
export function verifierSimulationPourLaCible(application: Application, cible: string): Diagnostic[] {
  const { simulations, recommencees } = simulationsDeLApplication(application);
  const refus: Diagnostic[] = [];
  if (cible !== 'web') {
    for (const s of simulations) refus.push({ gravite: 'erreur', ligne: s.ligne, message: `« simulation "${s.monde}" » tourne dans une page web (MuJoCo et les programmes en WebAssembly) : compilez avec --cible web ; les autres cibles ne la montrent pas encore.` });
    return refus;
  }
  const noms = new Set(simulations.map((s) => s.monde));
  for (const r of recommencees) {
    if (!noms.has(r.monde)) refus.push({ gravite: 'erreur', ligne: r.ligne, message: `« recommencer la simulation "${r.monde}" » : aucune page ne montre ce monde (simulation "${r.monde}" avec … de 800 par 450).` });
  }
  return refus;
}

/**
 * Les fichiers des simulations d'une application web, sous public/humalis/ : MuJoCo (le paquet officiel), et pour
 * chaque monde, monde.json (le MJCF, le plan, les programmes), les programmes compilés par Emscripten et les modèles
 * 3d. Le monde et les nœuds sont cherchés dans les fichiers du projet (le dossier du fichier principal). Rend les
 * fichiers, ou un refus en français.
 */
export function preparerSimulationsDeLaPage(application: Application, chemin: string, outils: {
  compiler: (chemin: string) => FichierCompile | string;
  emsdk: string | undefined;
  cacheEmscripten: string;
  travail: string;
  mujocoWasm: () => string;
}): Map<string, Buffer | string> | string {
  const { simulations } = simulationsDeLApplication(application);
  const fichiers = new Map<string, Buffer | string>();
  if (!simulations.length) return fichiers;
  if (!outils.emsdk) return 'une simulation dans une page compile ses programmes en WebAssembly avec Emscripten : installez emsdk et donnez son dossier dans la variable EMSDK.';
  const projet = dirname(resolve(chemin));
  const candidats = fichiersDuProjet(projet);
  const sources = new Map(candidats.map((f) => [f, readFileSync(f, 'utf8')]));
  const trouver = (motif: RegExp) => candidats.filter((f) => motif.test(sources.get(f)!));
  const module = outils.mujocoWasm();
  fichiers.set('mujoco/mujoco.js', readFileSync(module));
  fichiers.set('mujoco/mujoco.wasm', readFileSync(join(dirname(module), 'mujoco.wasm')));
  for (const s of simulations) {
    if (fichiers.has(`simulation/${s.monde}/monde.json`)) continue;
    const ici = `ligne ${s.ligne}`;
    const fichiersMonde = trouver(new RegExp(`^monde\\s+"${echapper(s.monde)}"`, 'm'));
    if (fichiersMonde.length !== 1) return `${ici} : ${fichiersMonde.length === 0 ? `le monde « ${s.monde} » n'est décrit dans aucun fichier du projet` : `le monde « ${s.monde} » est décrit dans plusieurs fichiers du projet`}.`;
    const programmes: string[] = [];
    for (const noeud of s.avec) {
      const lesFichiers = trouver(new RegExp(`^noeud\\s+"${echapper(noeud)}"`, 'm'));
      if (lesFichiers.length !== 1) return `${ici} : ${lesFichiers.length === 0 ? `le nœud « ${noeud} » n'est décrit dans aucun fichier du projet` : `le nœud « ${noeud} » est décrit dans plusieurs fichiers du projet`}.`;
      if (!programmes.includes(lesFichiers[0]!)) programmes.push(lesFichiers[0]!);
    }
    const lus: FichierCompile[] = [];
    for (const f of [...programmes, fichiersMonde[0]!]) {
      const r = outils.compiler(f);
      if (typeof r === 'string') return r;
      lus.push(r);
    }
    const monde = lus.pop()!;
    const assemble = assemblerMonde(monde, lus, s.monde);
    if (assemble.erreurs.length) return assemble.erreurs.join('\n');
    const decrits: { nom: string; robots: string[]; module: string }[] = [];
    for (const [k, p] of lus.entries()) {
      const fait = construireProgrammeWasm(p, join(outils.travail, s.monde, `programme-${k + 1}`), outils.emsdk, outils.cacheEmscripten);
      if (fait.erreur) return fait.erreur;
      const nom = assemble.noms[k]!;
      fichiers.set(`simulation/${s.monde}/${nom}.mjs`, readFileSync(fait.module!));
      fichiers.set(`simulation/${s.monde}/${nom}.wasm`, readFileSync(fait.module!.replace(/\.mjs$/, '.wasm')));
      decrits.push({ nom, robots: (p.application.robots ?? []).map((r) => r.nom), module: `${nom}.mjs` });
    }
    for (const m of assemble.modeles) fichiers.set(`simulation/${s.monde}/${m.nom}`, readFileSync(m.source));
    fichiers.set(`simulation/${s.monde}/monde.json`, `${JSON.stringify({ mjcf: assemble.mjcf, plan: assemble.plan, modeles: assemble.modeles.map((m) => m.nom), programmes: decrits })}\n`);
  }
  return fichiers;
}
