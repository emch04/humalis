import { describe, it, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { compilerProjet } from '../src/fichiers.js';
import { assemblerMonde, simulerLeMonde, type FichierCompile } from '../src/robotique/lanceur.js';
import { coeurDuMonde } from '../src/robotique/monde-node.js';
import { dossierCacheHumalis } from '../src/cibles/commun/whisper-natif.js';
import { VERSION_OPENCV } from '../src/cibles/commun/vision-natif.js';
import { VERSION_MUJOCO } from '../src/robotique/mujoco.js';
import { dossierDEssai } from './aide-installation.js';

// Zone 5 : la caméra simulée. Le monde rend l'image de la caméra d'un robot (un rayon MuJoCo par point, la couleur
// de la forme touchée éclairée par le soleil) et la publie sur son sujet (message Image, rgb8). Puis, en vrai : le
// chercheur (vision OpenCV dans un nœud) voit la caisse rouge et tourne la base vers elle. Les essais sont sautés
// sans MuJoCo en WebAssembly (et sans OpenCV natif pour le chercheur) dans le cache : ils ne téléchargent rien.

const module = join(dossierCacheHumalis(), 'mujoco', `wasm-${VERSION_MUJOCO}`, 'package', 'mujoco.js');
const opencv = join(dossierCacheHumalis(), 'opencv', `natif-${VERSION_OPENCV}`, 'lib');
const avecMujoco = existsSync(module);
const avecOpencv = avecMujoco && spawnSync(process.env.CC || 'cc', ['--version']).status === 0 && (existsSync(join(opencv, 'libopencv_core.a')) || existsSync(join(opencv, 'libopencv_core.dylib')));
const racine = dossierDEssai('robotique-camera');
mkdirSync(racine, { recursive: true });
const lire = (chemin: string) => (existsSync(chemin) ? readFileSync(chemin, 'utf8') : undefined);
const compiler = (chemin: string, source = lire(chemin)!): FichierCompile => {
  const r = compilerProjet(chemin, lire, source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return { chemin, application: r.application! };
};
const exemple = (nom: string) => compiler(`exemples/robotique/${nom}.humalis`);

interface Image { largeur: number; hauteur: number; codage: string; pas: number; octets: number[] }

/** Les images publiées sur "/image" pendant `us` microsecondes, reçues par un programme qui ne fait que les garder. */
async function images(monde: FichierCompile, robot: FichierCompile, us: number): Promise<{ images: Image[]; journal: string[] }> {
  const assemble = assemblerMonde(monde, [robot]);
  expect(assemble.erreurs).toEqual([]);
  const mujoco = await (await import(pathToFileURL(module).href)).default();
  const { simulerMonde } = await coeurDuMonde();
  const recues: Image[] = [];
  const journal: string[] = [];
  let premier = true;
  const oeil = {
    nom: 'oeil', robots: ['base'],
    envoyer(texte: string) {
      for (const l of texte.split('\n')) {
        if (!l.startsWith('E /image recoit ')) continue;
        const nombre = (champ: string) => Number(new RegExp(`${champ} (\\d+)`).exec(l)![1]);
        recues.push({ largeur: nombre('largeur'), hauteur: nombre('hauteur'), codage: /codage "([^"]*)"/.exec(l)![1]!, pas: nombre('pas'),
          octets: l.slice(l.indexOf('[') + 1, l.lastIndexOf(']')).split('; ').map(Number) });
      }
    },
    async pas() { const lignes = premier ? ['R /image', 'F'] : ['F']; premier = false; return { lignes, fini: false, code: 0 }; },
  };
  const code = await simulerMonde({ mujoco, mjcf: assemble.mjcf, plan: assemble.plan, pendant: us, vitesse: 'max', modeles: [], programmes: [oeil], ecrire: (l: string) => journal.push(l), erreur: (m: string) => journal.push(m) });
  expect(code).toBe(0);
  return { images: recues, journal };
}

/** Les points rouges d'une image (rouge fort, vert et bleu faibles) : leur nombre et leur colonne moyenne. */
function rouges(image: Image) {
  let n = 0, colonnes = 0;
  for (let k = 0; k < image.largeur * image.hauteur; k++) {
    const [r, v, b] = image.octets.slice(3 * k, 3 * k + 3) as [number, number, number];
    if (r > 120 && v < 60 && b < 60) { n++; colonnes += k % image.largeur; }
  }
  return { n, colonne: n ? colonnes / n : NaN };
}

describe.skipIf(!avecMujoco)('la caméra simulée', { timeout: 120_000 }, () => {
  it('publie une image toutes les 200 ms en rgb8, la caisse rouge à droite, le ciel en haut, le sol en bas', async () => {
    const { images: vues, journal } = await images(exemple('coin-rouge'), exemple('base-mobile'), 1_000_000);
    // À 200, 400, 600 et 800 ms (l'image d'1 s part avec le pas suivant, après la fin).
    expect(vues.length).toBe(4);
    const image = vues[0]!;
    expect(image).toMatchObject({ largeur: 160, hauteur: 120, codage: 'rgb8', pas: 480 });
    expect(image.octets.length).toBe(160 * 120 * 3);
    expect(image.octets.every((o) => Number.isInteger(o) && o >= 0 && o <= 255)).toBe(true);
    // La caisse est à 25,6° à droite : avec 75° de champ horizontal (60° vertical, 4 par 3), vers la colonne 130.
    const { n, colonne } = rouges(image);
    expect(n).toBeGreaterThan(40);
    expect(colonne).toBeGreaterThan(120);
    expect(colonne).toBeLessThan(140);
    // Le ciel en haut, bleu clair ; le sol gris en bas, éclairé par le soleil.
    expect(image.octets.slice(0, 3)).toEqual([158, 189, 219]);
    const bas = image.octets.slice(3 * 160 * 119, 3 * 160 * 119 + 3);
    expect(bas[0]).toBe(bas[1]);
    expect(bas[0]).toBeLessThan(158);
    // Le robot ne se voit pas : la caméra est dans son châssis.
    expect(journal.join('\n')).not.toContain('pas encore rendue');
  });

  it('ne voit pas une caisse cachée par le mur', async () => {
    // La salle, la caisse posée derrière le mur (2, -2), hors de vue de la base.
    const chemin = 'exemples/robotique/salle.humalis';
    const cachee = compiler(chemin, lire(chemin)!.replace('a 2, 1,6, 0,1 de', 'a 2, -2, 0,1 de'));
    const { images: vues } = await images(cachee, exemple('base-mobile'), 300_000);
    expect(vues.length).toBe(1);
    expect(rouges(vues[0]!).n).toBe(0);
    // Le mur gris, droit devant, au milieu de l'image.
    const milieu = 3 * (160 * 60 + 80);
    expect(vues[0]!.octets.slice(milieu, milieu + 3)).not.toEqual([158, 189, 219]);
  });

  it('rend plus petite une caméra trop fine pour le message Image (65 536 octets au plus), et le dit une fois', async () => {
    const chemin = 'exemples/robotique/base-mobile.humalis';
    const source = lire(chemin)!.replace('160 par 120', '640 par 480');
    expect(source).toContain('640 par 480');
    const { images: vues, journal } = await images(exemple('coin-rouge'), compiler(chemin, source), 500_000);
    expect(vues.map((v) => [v.largeur, v.hauteur])).toEqual([[170, 128], [170, 128]]);
    expect(vues[0]!.octets.length).toBeLessThanOrEqual(65536);
    expect(journal.filter((l) => l.includes('rendue en 170 par 128'))).toHaveLength(1);
  });
});

describe.skipIf(!avecOpencv)('le chercheur voit la caisse rouge par la caméra', { timeout: 180_000 }, () => {
  it('tourne la base vers la caisse (vision OpenCV dans le nœud, consigne sur /cmd_vel)', async () => {
    const programmes = [exemple('base-mobile'), exemple('chercheur')];
    const assemble = assemblerMonde(exemple('coin-rouge'), programmes);
    expect(assemble.erreurs).toEqual([]);
    const dossier = mkdtempSync(join(racine, 'chercheur-'));
    const rapport = join(dossier, 'rapport.jsonl');
    const journal: string[] = [];
    const fini = await simulerLeMonde(assemble, programmes, dossier, module, { pendant: 10e6, vitesse: 'max', rapport, points: [1e6, 10e6], ecrire: (l) => journal.push(l) });
    expect(fini).toEqual({ code: 0 });
    const rapports = readFileSync(rapport, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    const texte = journal.join('\n');
    expect(texte).not.toContain("n'a plus de mémoire");
    // Il voit la caisse à droite dès la première image et tourne à droite.
    expect(texte).toMatch(/chercheur : \/cmd_vel : angulaire\.z -0,[1-9]/);
    // La caisse est à atan2(-1,2 ; 2,5) = -25,6° de la base, qui tourne sur place.
    const cible = Math.atan2(-1.2, 2.5);
    const debut = rapports[0].robots.base, fin = rapports[1].robots.base;
    expect(debut.cap).toBeLessThan(-0.05);
    expect(Math.abs(fin.cap - cible)).toBeLessThan(5 * Math.PI / 180);
    expect(Math.hypot(fin.x + 2, fin.y)).toBeLessThan(0.05);
    expect(rapports[1].etats).toEqual({ base_mobile: 'normal', chercheur: 'normal' });
    writeFileSync(join(dossier, 'journal.txt'), texte);
  });
});
