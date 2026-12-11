/**
 * Le monde simulé dans Node (Zone 5, S2 à S4), avec MuJoCo 4.1.0 en WebAssembly (le paquet officiel
 * `@mujoco/mujoco`, téléchargé une fois et vérifié par son empreinte) : le moteur de `humalis lancer … --monde` et des
 * essais, le même sur macOS, Linux et Windows. Le cœur est celui des pages (monde-js.ts) ; ici, chaque programme est
 * un processus (sa carte simulée, liée : « micrologiciel --monde »), relié par son entrée et sa sortie standard.
 */
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { PlanDuModele } from './mjcf.js';
import { MONDE_JS } from './monde-js.js';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Un programme, pour le cœur du monde : ce qu'on lui envoie, et ce qu'il rend jusqu'à la fin de son pas. */
export interface AdaptateurProgramme {
  nom: string;
  robots: string[];
  envoyer(texte: string): void;
  pas(): Promise<{ lignes: string[]; fini: boolean; code: number }>;
  arreter?(): void;
  /** Arrêter un programme qui ne répond plus (il ne lit plus ce qu'on lui écrit). */
  tuer?(): void;
}

/** Un programme lancé comme processus (sa carte simulée, liée à un monde). */
export function programmeProcessus(nom: string, robots: string[], executable: string, scenario?: string): AdaptateurProgramme {
  const enfant = spawn(executable, ['--monde', ...(scenario ? [scenario] : [])], { stdio: ['pipe', 'pipe', 'inherit'] });
  let lignes: string[] = [];
  let reste = '';
  let ferme = false;
  let attente: (() => void) | undefined;
  const reveiller = () => { const a = attente; attente = undefined; a?.(); };
  enfant.stdout.setEncoding('utf8');
  enfant.stdout.on('data', (morceau: string) => {
    const coupees = (reste + morceau).split('\n');
    reste = coupees.pop()!;
    lignes.push(...coupees.map((l) => l.replace(/\r$/, '')));
    reveiller();
  });
  enfant.stdout.on('end', () => { ferme = true; reveiller(); });
  enfant.on('exit', reveiller);
  enfant.stdin.on('error', () => {});
  return {
    nom, robots,
    envoyer: (texte) => { enfant.stdin.write(texte); },
    async pas() {
      for (;;) {
        const f = lignes.indexOf('F');
        if (f >= 0) {
          const rendu = lignes.slice(0, f);
          lignes = lignes.slice(f + 1);
          return { lignes: rendu, fini: false, code: 0 };
        }
        if (ferme) {
          if (enfant.exitCode === null && enfant.signalCode === null) await new Promise((ok) => enfant.once('exit', ok));
          const rendu = lignes;
          lignes = [];
          return { lignes: rendu, fini: true, code: enfant.exitCode ?? 128 };
        }
        await new Promise<void>((ok) => { attente = ok; });
      }
    },
    arreter: () => { if (enfant.exitCode === null) enfant.stdin.end('Q\n'); },
    tuer: () => { if (enfant.exitCode === null) enfant.kill('SIGKILL'); },
  };
}

/** Le cœur du monde (le même que dans les pages), importé tel quel. */
let coeur: Promise<{ simulerMonde: (o: any) => Promise<number>; programmeWasm: (...a: any[]) => AdaptateurProgramme }> | undefined;
export const coeurDuMonde = () => (coeur ??= import(`data:text/javascript;base64,${Buffer.from(MONDE_JS).toString('base64')}`));

/** « 120 ms », « 0,5 ms » : le temps du journal de la carte simulée. */
export function tempsDuJournal(us: number): string {
  if (us % 1000 === 0) return `${us / 1000} ms`;
  return `${(us / 1000).toFixed(3).replace(/0+$/, '').replace('.', ',')} ms`;
}

export interface OptionsMondeNode {
  /** Le module MuJoCo (mujoco.js du paquet officiel). */
  module: string;
  mjcf: string;
  /** Les modèles 3d nommés par le MJCF : leur nom dans le MJCF et le fichier sur cette machine. */
  modeles: { nom: string; source: string }[];
  plan: PlanDuModele;
  /** Les programmes, dans l'ordre : leur nom, leur exécutable (carte simulée), les robots qu'ils commandent. */
  programmes: { nom: string; executable: string; robots: string[] }[];
  pendant: number;
  vitesse: number | 'max';
  scenario?: string;
  rapport?: string;
  points?: number[];
  /** Une ligne du journal. */
  ecrire: (ligne: string) => void;
}

/** Joue le monde ; rend le code de sortie (0 : la simulation est allée au bout). */
export async function simulerDansNode(o: OptionsMondeNode): Promise<number> {
  const mujoco = await ((await import(pathToFileURL(o.module).href)).default as () => Promise<any>)();
  const { simulerMonde } = await coeurDuMonde();
  if (o.rapport) writeFileSync(o.rapport, '');
  return simulerMonde({
    mujoco, mjcf: o.mjcf, plan: o.plan, pendant: o.pendant, vitesse: o.vitesse, ecrire: o.ecrire,
    modeles: o.modeles.map((m) => ({ nom: m.nom, octets: new Uint8Array(readFileSync(m.source)) })),
    programmes: o.programmes.map((p, i) => programmeProcessus(p.nom, p.robots, p.executable, i === 0 ? o.scenario : undefined)),
    ...(o.points ? { points: o.points } : {}),
    ...(o.rapport ? { rapport: (r: unknown) => appendFileSync(o.rapport!, `${JSON.stringify(r)}\n`) } : {}),
    erreur: (m: string) => process.stderr.write(`${m}\n`),
  });
}
