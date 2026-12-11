/**
 * Vérifie que la cible web, le bureau (Electron), le serveur Node et le programme Node
 * recopient uniquement le binaire WebAssembly nécessaire selon le programme :
 * - noyau sans dnn (`vision-humalis.{js,wasm}`) quand `objets dans … avec le modele …` n'est pas employé ;
 * - noyau + dnn (`vision-humalis-dnn.{js,wasm}`) seulement quand `objets dans … avec le modele …` est employé.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import {
  FICHIERS_VISION_WEB_DNN,
  FICHIERS_VISION_WEB_NOYAU,
  lireVisionWeb,
} from '../src/cibles/commun/vision-natif.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { playwright } from './aide-godot-rendu.js';
import {
  imageReferenceMarqueurCentre,
  imageReferenceMarqueurs,
  imagesReferenceDamier,
  imagesReferenceMouvement,
} from './helpers/images-reference.js';

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RACINE, 'dist', 'cli.js');
const sha = (donnees: Buffer) => createHash('sha256').update(donnees).digest('hex');

function ecrireProjet(dossier: string, fichiers: Map<string, string>): void {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, octetsAEcrire(contenu));
  }
}

function verifierUniquementNoyau(fichiers: Map<string, string>, prefixe: string): void {
  expect(fichiers.has(`${prefixe}vision-humalis.js`)).toBe(true);
  expect(fichiers.has(`${prefixe}vision-humalis.wasm`)).toBe(true);
  expect(fichiers.has(`${prefixe}LICENSE`)).toBe(true);
  expect(fichiers.has(`${prefixe}LICENCES-TIERCES.txt`)).toBe(true);
  expect(fichiers.has(`${prefixe}vision-humalis-dnn.js`)).toBe(false);
  expect(fichiers.has(`${prefixe}vision-humalis-dnn.wasm`)).toBe(false);
  expect(fichiers.has(`${prefixe}LICENCES-TIERCES-DNN.txt`)).toBe(false);
  for (const [nom, empreinteAttendue] of Object.entries(FICHIERS_VISION_WEB_NOYAU)) {
    expect(sha(octetsAEcrire(fichiers.get(`${prefixe}${nom}`)!)), nom).toBe(empreinteAttendue);
  }
}

function verifierUniquementDnn(fichiers: Map<string, string>, prefixe: string): void {
  expect(fichiers.has(`${prefixe}vision-humalis-dnn.js`)).toBe(true);
  expect(fichiers.has(`${prefixe}vision-humalis-dnn.wasm`)).toBe(true);
  expect(fichiers.has(`${prefixe}LICENSE`)).toBe(true);
  expect(fichiers.has(`${prefixe}LICENCES-TIERCES-DNN.txt`)).toBe(true);
  expect(fichiers.has(`${prefixe}vision-humalis.js`)).toBe(false);
  expect(fichiers.has(`${prefixe}vision-humalis.wasm`)).toBe(false);
  expect(fichiers.has(`${prefixe}LICENCES-TIERCES.txt`)).toBe(false);
  for (const [nom, empreinteAttendue] of Object.entries(FICHIERS_VISION_WEB_DNN)) {
    expect(sha(octetsAEcrire(fichiers.get(`${prefixe}${nom}`)!)), nom).toBe(empreinteAttendue);
  }
}

const PAGE_NOYAU = `page "atelier" :
    titre "Vision noyau"
    variable cliche = rien
    variable cliche2 = rien
    variable resume = ""
    texte resume
    fichier "Image" dans cliche accepte images
    bouton "Analyser"
    quand l'utilisateur clique sur "Analyser" :
        variable gris = niveaux de gris de cliche
        variable tags = marqueurs dans cliche
        variable flux = mouvement entre cliche et cliche2
        variable photos = [cliche]
        etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etal
        changer resume par "{gris.largeur}:{nombre de tags}:{flux.amplitude}:{etal.fx}"
`;

const PAGE_DNN = `page "atelier" :
    titre "Vision dnn"
    variable cliche = rien
    variable resume = ""
    texte resume
    fichier "Image" dans cliche accepte images
    bouton "Detecter"
    quand l'utilisateur clique sur "Detecter" :
        variable objs = objets dans cliche avec le modele "modeles/detecteur.onnx"
        changer resume par "{nombre de objs}"
`;

const PAGE_DNN_FONCTION = `fonction compter_objets avec source (image) rend nombre :
    variable objs = objets dans source avec le modele "modeles/detecteur.onnx"
    rendre nombre de objs

page "atelier" :
    titre "Vision dnn par fonction"
    variable cliche = rien
    variable resume = ""
    texte resume
    fichier "Image" dans cliche accepte images
    bouton "Detecter"
    quand l'utilisateur clique sur "Detecter" :
        variable nb = compter_objets(niveaux de gris de cliche)
        changer resume par "{nb}"
`;

const SERVEUR_NOYAU = `serveur "atelier" :
    donnee analyse :
        contenu : octets
        nb_tags : nombre
    route "analyses" :
        connecte peut lire analyse
        connecte peut creer analyse
        connecte peut faire "analyser" sur analyse :
            calcul tags = marqueurs dans analyse.contenu
            changer analyse.nb_tags par nombre de tags
`;

const SERVEUR_DNN = `serveur "atelier" :
    donnee analyse :
        contenu : octets
        nb_objets : nombre
    route "analyses" :
        connecte peut lire analyse
        connecte peut creer analyse
        connecte peut faire "detecter" sur analyse :
            calcul objs = objets dans analyse.contenu avec le modele "modeles/detecteur.onnx"
            changer analyse.nb_objets par nombre de objs
`;

const PROGRAMME_NOYAU_S8 = `programme :
    lire les octets du fichier "marqueurs.png" dans img_tags
    lire les octets du fichier "marqueur_centre.png" dans img_centre
    lire les octets du fichier "damier_0.png" dans d0
    lire les octets du fichier "damier_1.png" dans d1
    lire les octets du fichier "damier_2.png" dans d2
    lire les octets du fichier "damier_3.png" dans d3
    lire les octets du fichier "damier_4.png" dans d4
    lire les octets du fichier "mvt_avant.png" dans mv1
    lire les octets du fichier "mvt_apres.png" dans mv2

    variable tags = marqueurs dans img_tags
    afficher "TAGS:{nombre de tags}"

    variable photos = [d0, d1, d2, d3, d4]
    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etal
    afficher "ETAL:{etal.largeur}x{etal.hauteur}:{etal.fx}:{etal.erreur}"

    variable tags_pose = marqueurs dans img_centre
    pour chaque m dans tags_pose :
        si m.position n'est pas rien :
            afficher "POSE:{m.numero}:{m.position.z}"

    variable flux = mouvement entre mv1 et mv2
    afficher "MVT:{flux.x}:{flux.y}"
`;

const PROGRAMME_DNN = `programme :
    lire les octets du fichier "rouge.png" dans img
    variable objs = objets dans img avec le modele "modeles/detecteur.onnx"
    afficher "{nombre de objs}"
`;

// Ces essais compilent et lancent du C et du WebAssembly : seuls, 1,6 à 4,9 s chacun ; dans la suite complète, en
// parallèle, ils dépassaient le délai de 5 s par défaut (finitions du 11 déc.).
describe('Vision WebAssembly — choix du binaire (noyau vs dnn) selon le programme', { timeout: 60_000 }, () => {
  it('programme sans « objets dans » : web, bureau, serveur et programme Node recopient uniquement le noyau (jamais dnn)', () => {
    const resPage = compiler(PAGE_NOYAU);
    expect(resPage.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    // Même si un appelant passe toutes les variantes, le générateur filtre et exclut dnn.
    const toutesVariantes = new Map([...lireVisionWeb('noyau'), ...lireVisionWeb('dnn')]);
    const web = genererProjetMoteur(resPage.application!, { nom: 'web-noyau', source: 'app.humalis', visionWeb: toutesVariantes });
    verifierUniquementNoyau(web, 'public/humalis/vision/');
    expect(web.get('src/humalis/vision.js')).toContain('humalis/vision/vision-humalis.js');
    expect(web.get('src/humalis/vision.js')).not.toContain('vision-humalis-dnn');

    const bureau = genererProjetDesktop(resPage.application!, { nom: 'bureau-noyau', source: 'app.humalis', visionWeb: toutesVariantes });
    verifierUniquementNoyau(bureau, 'public/humalis/vision/');
    expect(bureau.get('src/humalis/vision.js')).not.toContain('vision-humalis-dnn');

    const resSrv = compiler(SERVEUR_NOYAU);
    expect(resSrv.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const srv = genererProjetServeur(resSrv.application!.serveurs[0]!, { nom: 'atelier', source: 'srv.humalis' });
    verifierUniquementNoyau(srv, 'vision/');
    expect(srv.get('src/humalis/vision.ts')).toContain('../../vision/vision-humalis.js');
    expect(srv.get('src/humalis/vision.ts')).not.toContain('vision-humalis-dnn');

    const resProg = compiler(PROGRAMME_NOYAU_S8);
    expect(resProg.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const prog = genererProgramme(resProg.application!, { nom: 'prog-noyau', source: 'prog.humalis' });
    verifierUniquementNoyau(prog, 'vision/');
    expect(prog.get('programme.mjs')).toContain('./vision/vision-humalis.js');
    expect(prog.get('programme.mjs')).not.toContain('vision-humalis-dnn');
  });

  it('programme avec « objets dans » (direct ou via une fonction) : web, bureau, serveur et programme Node recopient uniquement le module dnn', () => {
    for (const sourcePage of [PAGE_DNN, PAGE_DNN_FONCTION]) {
      const resPage = compiler(sourcePage);
      expect(resPage.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      const toutesVariantes = new Map([...lireVisionWeb('noyau'), ...lireVisionWeb('dnn')]);

      const web = genererProjetMoteur(resPage.application!, { nom: 'web-dnn', source: 'app.humalis', visionWeb: toutesVariantes });
      verifierUniquementDnn(web, 'public/humalis/vision/');
      expect(web.get('src/humalis/vision.js')).toContain('humalis/vision/vision-humalis-dnn.js');
      expect(web.get('src/humalis/vision.js')).toContain('humalis/vision/vision-humalis-dnn.wasm');

      const bureau = genererProjetDesktop(resPage.application!, { nom: 'bureau-dnn', source: 'app.humalis', visionWeb: toutesVariantes });
      verifierUniquementDnn(bureau, 'public/humalis/vision/');
      expect(bureau.get('src/humalis/vision.js')).toContain('humalis/vision/vision-humalis-dnn.js');
    }

    const resSrv = compiler(SERVEUR_DNN);
    expect(resSrv.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const srv = genererProjetServeur(resSrv.application!.serveurs[0]!, { nom: 'atelier', source: 'srv.humalis' });
    verifierUniquementDnn(srv, 'vision/');
    expect(srv.get('src/humalis/vision.ts')).toContain('../../vision/vision-humalis-dnn.js');

    const resProg = compiler(PROGRAMME_DNN);
    expect(resProg.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const prog = genererProgramme(resProg.application!, { nom: 'prog-dnn', source: 'prog.humalis' });
    verifierUniquementDnn(prog, 'vision/');
    expect(prog.get('programme.mjs')).toContain('./vision/vision-humalis-dnn.js');
  });

  it('programme sans vision : aucun fichier WebAssembly de vision n’est recopié', () => {
    const resPage = compiler('page "accueil" :\n    titre "Bonjour"\n');
    expect(resPage.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const web = genererProjetMoteur(resPage.application!, { nom: 'sans-vision', source: 'app.humalis', visionWeb: lireVisionWeb('noyau') });
    expect([...web.keys()].some((k) => k.includes('vision'))).toBe(false);

    const resProg = compiler('programme :\n    afficher "ok"\n');
    const prog = genererProgramme(resProg.application!, { nom: 'sans-vision', source: 'prog.humalis' });
    expect([...prog.keys()].some((k) => k.includes('vision'))).toBe(false);
  });

  it('exécute en Node les phrases S8 hors dnn (marqueurs, étalonnage, pose 3D, mouvement) sur le noyau seul', () => {
    const res = compiler(PROGRAMME_NOYAU_S8);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-vision-noyau-s8-'));
    try {
      const fichiers = genererProgramme(res.application!, { nom: 'noyau-s8', source: 'noyau-s8.humalis' });
      verifierUniquementNoyau(fichiers, 'vision/');
      ecrireProjet(dossier, fichiers);

      writeFileSync(join(dossier, 'marqueurs.png'), imageReferenceMarqueurs());
      writeFileSync(join(dossier, 'marqueur_centre.png'), imageReferenceMarqueurCentre());
      imagesReferenceDamier().forEach((buf, i) => writeFileSync(join(dossier, `damier_${i}.png`), buf));
      const mvt = imagesReferenceMouvement(6, -4);
      writeFileSync(join(dossier, 'mvt_avant.png'), mvt.avant);
      writeFileSync(join(dossier, 'mvt_apres.png'), mvt.apres);

      const run = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      if (run.status !== 0) throw new Error(`programme.mjs (noyau S8) a échoué :\n${run.stderr}\n${run.stdout}`);
      const lignes = run.stdout.trim().split('\n');
      const num = (s: string) => Number(s.replace(/[\u202f\u00a0 ]/g, '').replace(',', '.'));
      expect(lignes).toContain('TAGS:2');
      const etal = lignes.find((l) => l.startsWith('ETAL:'))!.split(':');
      expect(etal[1]).toBe('320x240');
      expect(num(etal[2]!)).toBeGreaterThan(250);
      expect(num(etal[2]!)).toBeLessThan(350);
      expect(num(etal[3]!)).toBeLessThan(2.0);
      const pose = lignes.find((l) => l.startsWith('POSE:0:'))!.split(':');
      expect(num(pose[2]!)).toBeGreaterThan(0.14);
      expect(num(pose[2]!)).toBeLessThan(0.24);
      const mv = lignes.find((l) => l.startsWith('MVT:'))!.split(':');
      expect(num(mv[1]!)).toBeGreaterThan(4.5);
      expect(num(mv[1]!)).toBeLessThan(7.5);
      expect(num(mv[2]!)).toBeGreaterThan(-5.5);
      expect(num(mv[2]!)).toBeLessThan(-2.5);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it.skipIf(!playwright())('exécute dans un vrai Chromium marqueurs, étalonnage, pose et mouvement sur le noyau seul (sans dnn)', async () => {
    const pw = playwright()!;
    const res = compiler(PAGE_NOYAU);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(res.application!, {
      nom: 'web-noyau-s8',
      source: 'web-noyau.humalis',
      visionWeb: lireVisionWeb('noyau'),
    });
    verifierUniquementNoyau(fichiers, 'public/humalis/vision/');

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-vision-noyau-chromium-'));
    ecrireProjet(dossier, fichiers);

    const imgTags = imageReferenceMarqueurs();
    const imgCentre = imageReferenceMarqueurCentre();
    const damiers = imagesReferenceDamier();
    const mvt = imagesReferenceMouvement(6, -4);
    const urlsDemandees: string[] = [];

    const serveur = createServer((req, resHttp) => {
      const url = (req.url ?? '/').split('?')[0]!;
      urlsDemandees.push(url);
      if (url === '/' || url === '/index.html') {
        resHttp.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        resHttp.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Noyau S8</title></head><body>
<script type="module">
import {
  initialiserVisionHumalis,
  visionMarqueursHumalis,
  visionEtalonnerHumalis,
  visionMouvementHumalis,
} from '/src/humalis/vision.js';

async function lire(u) {
  const r = await fetch(u);
  return new Uint8Array(await r.arrayBuffer());
}

window.__resultatNoyau = (async () => {
  const mod = await initialiserVisionHumalis();
  const tagsBytes = await lire('/images/marqueurs.png');
  const centreBytes = await lire('/images/marqueur_centre.png');
  const damiersBytes = await Promise.all([0, 1, 2, 3, 4].map((i) => lire('/images/damier_' + i + '.png')));
  const mv1 = await lire('/images/mv1.png');
  const mv2 = await lire('/images/mv2.png');

  const tagsAvant = visionMarqueursHumalis(tagsBytes);
  const etalonnage = visionEtalonnerHumalis(damiersBytes, 9, 6, 0.025);
  const tagsPose = visionMarqueursHumalis(centreBytes);
  const mouvement = visionMouvementHumalis(mv1, mv2);
  return { avecDnn: mod.avecDnn(), tagsAvant, etalonnage, tagsPose, mouvement };
})();
</script></body></html>`);
        return;
      }
      if (url === '/images/marqueurs.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgTags); return; }
      if (url === '/images/marqueur_centre.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgCentre); return; }
      const mDam = /^\/images\/damier_(\d)\.png$/.exec(url);
      if (mDam) { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(damiers[Number(mDam[1])]!); return; }
      if (url === '/images/mv1.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(mvt.avant); return; }
      if (url === '/images/mv2.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(mvt.apres); return; }
      const chemin = url.startsWith('/humalis/')
        ? join(dossier, 'public', url.slice(1))
        : join(dossier, url.slice(1));
      try {
        const octets = readFileSync(chemin);
        const type = chemin.endsWith('.wasm') ? 'application/wasm' : chemin.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'application/octet-stream';
        resHttp.writeHead(200, { 'content-type': type });
        resHttp.end(octets);
      } catch {
        resHttp.writeHead(404);
        resHttp.end('introuvable');
      }
    });

    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
    const { port } = serveur.address() as { port: number };
    const navigateur = await pw.chromium.launch({ headless: true });
    try {
      const page = await navigateur.newPage();
      const erreurs: string[] = [];
      page.on('pageerror', (e: Error) => erreurs.push(e.message));
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
      const r = await page.evaluate(() => (window as unknown as { __resultatNoyau: Promise<any> }).__resultatNoyau);
      expect(erreurs).toEqual([]);
      expect(r.avecDnn).toBe(false);
      expect(r.tagsAvant.length).toBe(2);
      expect(r.etalonnage.largeur).toBe(320);
      expect(r.etalonnage.erreur).toBeLessThan(2.0);
      expect(r.tagsPose[0].position.z).toBeGreaterThan(0.14);
      expect(r.tagsPose[0].position.z).toBeLessThan(0.24);
      expect(r.mouvement.x).toBeGreaterThan(4.5);
      expect(r.mouvement.x).toBeLessThan(7.5);
      expect(urlsDemandees).toContain('/humalis/vision/vision-humalis.wasm');
      expect(urlsDemandees.some((u) => u.includes('vision-humalis-dnn'))).toBe(false);
    } finally {
      await navigateur.close();
      await new Promise<void>((ok) => serveur.close(() => ok()));
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!existsSync(CLI))('« humalis compile » choisit le noyau ou dnn sur les 4 cibles (y compris en fichier mixte page+serveur)', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-vision-cli-choix-'));
    try {
      // Fichier mixte : la page n'emploie pas objets dans (noyau), le serveur emploie objets dans (dnn).
      writeFileSync(join(dossier, 'mixte.humalis'), `${PAGE_NOYAU}\n${SERVEUR_DNN}\n`);
      writeFileSync(join(dossier, 'page-dnn.humalis'), PAGE_DNN);
      writeFileSync(join(dossier, 'prog-noyau.humalis'), PROGRAMME_NOYAU_S8);
      writeFileSync(join(dossier, 'prog-dnn.humalis'), PROGRAMME_DNN);

      const lancer = (args: string[]) => {
        const r = spawnSync(process.execPath, [CLI, 'compile', ...args], {
          cwd: dossier,
          encoding: 'utf8',
          env: { ...process.env, HUMALIS_CACHE: join(dossier, 'cache-vide') },
        });
        expect(r.status, r.stderr + r.stdout).toBe(0);
      };

      // Web et bureau depuis mixte.humalis -> noyau seulement (jamais dnn)
      lancer(['mixte.humalis', '--cible', 'web', '--sortie', 'out-web-noyau']);
      expect(existsSync(join(dossier, 'out-web-noyau/public/humalis/vision/vision-humalis.wasm'))).toBe(true);
      expect(existsSync(join(dossier, 'out-web-noyau/public/humalis/vision/vision-humalis-dnn.wasm'))).toBe(false);
      expect(existsSync(join(dossier, 'out-web-noyau/public/humalis/vision/LICENCES-TIERCES.txt'))).toBe(true);
      expect(existsSync(join(dossier, 'out-web-noyau/public/humalis/vision/LICENCES-TIERCES-DNN.txt'))).toBe(false);

      lancer(['mixte.humalis', '--cible', 'linux', '--sortie', 'out-bureau-noyau']);
      expect(existsSync(join(dossier, 'out-bureau-noyau/public/humalis/vision/vision-humalis.wasm'))).toBe(true);
      expect(existsSync(join(dossier, 'out-bureau-noyau/public/humalis/vision/vision-humalis-dnn.wasm'))).toBe(false);

      // Serveur depuis mixte.humalis -> dnn seulement
      lancer(['mixte.humalis', '--cible', 'serveur', '--sortie', 'out-serveur-dnn']);
      expect(existsSync(join(dossier, 'out-serveur-dnn/vision/vision-humalis-dnn.wasm'))).toBe(true);
      expect(existsSync(join(dossier, 'out-serveur-dnn/vision/vision-humalis.wasm'))).toBe(false);
      expect(existsSync(join(dossier, 'out-serveur-dnn/vision/LICENCES-TIERCES-DNN.txt'))).toBe(true);

      // Web et bureau avec objets dans -> dnn seulement
      lancer(['page-dnn.humalis', '--cible', 'web', '--sortie', 'out-web-dnn']);
      expect(existsSync(join(dossier, 'out-web-dnn/public/humalis/vision/vision-humalis-dnn.wasm'))).toBe(true);
      expect(existsSync(join(dossier, 'out-web-dnn/public/humalis/vision/vision-humalis.wasm'))).toBe(false);

      lancer(['page-dnn.humalis', '--cible', 'linux', '--sortie', 'out-bureau-dnn']);
      expect(existsSync(join(dossier, 'out-bureau-dnn/public/humalis/vision/vision-humalis-dnn.wasm'))).toBe(true);
      expect(existsSync(join(dossier, 'out-bureau-dnn/public/humalis/vision/vision-humalis.wasm'))).toBe(false);

      // Programme Node : noyau vs dnn
      lancer(['prog-noyau.humalis', '--cible', 'programme', '--sortie', 'out-prog-noyau']);
      expect(existsSync(join(dossier, 'out-prog-noyau/vision/vision-humalis.wasm'))).toBe(true);
      expect(existsSync(join(dossier, 'out-prog-noyau/vision/vision-humalis-dnn.wasm'))).toBe(false);

      lancer(['prog-dnn.humalis', '--cible', 'programme', '--sortie', 'out-prog-dnn']);
      expect(existsSync(join(dossier, 'out-prog-dnn/vision/vision-humalis-dnn.wasm'))).toBe(true);
      expect(existsSync(join(dossier, 'out-prog-dnn/vision/vision-humalis.wasm'))).toBe(false);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
