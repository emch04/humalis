import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { compilerProjet } from '../src/fichiers.js';
import { assemblerMonde, simulerLeMonde, type FichierCompile } from '../src/robotique/lanceur.js';
import { dossierCacheHumalis } from '../src/cibles/commun/whisper-natif.js';
import { VERSION_MUJOCO } from '../src/robotique/mujoco.js';
import { dossierDEssai } from './aide-installation.js';

// Zone 5, S2 à S4 en vrai : le robot de l'exemple, avec le vrai C de ses programmes (cartes simulées), dans le monde
// simulé par MuJoCo 4.1.0 (le paquet officiel en WebAssembly, pris dans le cache de Humalis ; l'essai est sauté
// s'il n'y est pas : il ne télécharge rien).

const module = join(dossierCacheHumalis(), 'mujoco', `wasm-${VERSION_MUJOCO}`, 'package', 'mujoco.js');
const pret = existsSync(module) && spawnSync(process.env.CC || 'cc', ['--version']).status === 0;
const racine = dossierDEssai('robotique-simulation');
mkdirSync(racine, { recursive: true });
const lire = (chemin: string) => (existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined);
const compiler = (chemin: string): FichierCompile => {
  const r = compilerProjet(chemin, lire, lire(chemin)!);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return { chemin, application: r.application! };
};
const exemple = (nom: string) => compiler(`exemples/robotique/${nom}.humalis`);

/** Joue la salle avec ces programmes ; rend le journal et les rapports écrits aux temps donnés. */
async function jouer(programmes: FichierCompile[], secondes: number, options: { scenario?: string; points?: number[] } = {}) {
  const assemble = assemblerMonde(exemple('salle'), programmes);
  expect(assemble.erreurs).toEqual([]);
  const dossier = mkdtempSync(join(racine, 'monde-'));
  const journal: string[] = [];
  const rapport = join(dossier, 'rapport.jsonl');
  let scenario: string | undefined;
  if (options.scenario) writeFileSync(scenario = join(dossier, 'scenario.txt'), options.scenario);
  const fini = await simulerLeMonde(assemble, programmes, dossier, module, { pendant: secondes * 1e6, vitesse: 'max', rapport, ...(scenario ? { scenario } : {}), ...(options.points ? { points: options.points } : {}), ecrire: (l) => journal.push(l) });
  expect(fini).toEqual({ code: 0 });
  const rapports = readFileSync(rapport, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { journal: journal.join('\n'), rapports };
}

/** Des consignes à la base, toutes les 100 ms pendant `secondes`, comme le cerveau les publierait. */
const consignes = (secondes: number, champs: string) => Array.from({ length: secondes * 10 }, (_, k) => `${k * 100} ms : /cmd_vel recoit ${champs}`).join('\n') + '\n';

describe.skipIf(!pret)('le robot de l\'exemple dans le monde simulé', { timeout: 180_000 }, () => {
  it('la base roule droit : les modulations font tourner les roues, les codeurs comptent, l\'odométrie suit', async () => {
    const { journal, rapports } = await jouer([exemple('base-mobile')], 3, { scenario: consignes(3, 'lineaire.x 0,3') });
    const base = rapports[0].robots.base;
    expect(base.x).toBeGreaterThan(-2.5 + 0.6);
    expect(base.x).toBeLessThan(-2.5 + 1);
    expect(Math.abs(base.y)).toBeLessThan(0.02);
    expect(Math.abs(base.cap)).toBeLessThan(0.05);
    expect(journal).toMatch(/\[\d+ ms\] moteur_gauche : \d+(,\d+)? %/);
    // L'odométrie publiée par la base (ses codeurs) suit le déplacement réel à 5 cm près.
    const odometrie = [...journal.matchAll(/\[3000 ms\] \/odom : position\.x (\d+(?:,\d+)?)/g)].map((m) => Number(m[1]!.replace(',', '.')));
    expect(odometrie).toHaveLength(1);
    expect(Math.abs(odometrie[0]! - (base.x + 2.5))).toBeLessThan(0.05);
  });

  it('la base tourne sur place quand on le lui demande', async () => {
    const { rapports } = await jouer([exemple('base-mobile')], 2, { scenario: consignes(2, 'angulaire.z 0,8') });
    const base = rapports[0].robots.base;
    expect(base.cap).toBeGreaterThan(0.5);
    expect(Math.hypot(base.x + 2.5, base.y)).toBeLessThan(0.1);
  });

  it('la base s\'arrête au choc : le contact touche le mur, le pare-chocs descend, la supervision coupe les moteurs', async () => {
    const { journal, rapports } = await jouer([exemple('base-mobile')], 12, { scenario: consignes(12, 'lineaire.x 0,3') });
    expect(journal).toMatch(/\[(\d+) ms\] monde : base touche « mur »\n(?:.*\n)*?\[\d+ ms\] état : choc/);
    const base = rapports[0].robots.base;
    expect(base.x).toBeLessThan(-0.1);
    expect(Math.hypot(base.vx, base.vy)).toBeLessThan(0.02);
    expect(rapports[0].etats.base_mobile).toBe('choc');
    expect(rapports[0].contacts.map((c: [string, string, number]) => c.slice(0, 2))).toContainEqual(['base', 'mur']);
  });

  it('la base et le cerveau, ensemble : le cerveau voit le mur au laser, le contourne et atteint la cible', async () => {
    const { journal, rapports } = await jouer([exemple('base-mobile'), exemple('cerveau')], 25, { points: [5_000_000, 25_000_000] });
    expect(journal).toContain('] monde : /scan : distance devant');
    expect(journal).toMatch(/\] cerveau : \/cmd_vel : lineaire\.x 0,(4|39999)/);
    expect(journal).toMatch(/\] cerveau : état : arrivee/);
    expect(journal).not.toMatch(/touche « mur »/);
    const fin = rapports[1].robots.base;
    expect(Math.hypot(fin.x - 2.5, fin.y)).toBeLessThan(0.3);
    expect(rapports[1].etats).toEqual({ base_mobile: 'normal', cerveau: 'arrivee' });
    expect(rapports[1].contacts).toEqual([]);
  });

  it('la même simulation donne le même journal, à l\'octet près', async () => {
    const a = await jouer([exemple('base-mobile'), exemple('cerveau')], 8);
    const b = await jouer([exemple('base-mobile'), exemple('cerveau')], 8);
    expect(a.journal.length).toBeGreaterThan(1000);
    expect(b.journal).toBe(a.journal);
  });
});
