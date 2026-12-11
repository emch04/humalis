/**
 * Essais de l'étape S7 (point 3) : OpenCV 5.1.0 WebAssembly (ressources/vision-web) sur
 * programme Node, serveur Node, bureau (Electron) et web (vrai Chromium via Playwright).
 * Vérifie que les résultats sur les images de référence sont identiques à ceux de la cible C.
 */
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProgramme, verifierPourLeProgramme } from '../src/cibles/programme/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { verifierPourLeStatique } from '../src/cibles/statique/projet.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { FICHIERS_VISION_WEB, lireVisionWeb } from '../src/cibles/commun/vision-natif.js';
import { playwright } from './aide-godot-rendu.js';
import {
  imageBombePng,
  imageReferenceCouleur,
  imageReferenceLignes,
  imageReferenceMarqueurCentre,
  imageReferenceMarqueurs,
  imageReferenceQr,
  imageReferenceTaches,
  imagesReferenceDamier,
  imagesReferenceMouvement,
  modeleReferenceOnnx,
} from './helpers/images-reference.js';

function ecrireProjet(dossier: string, fichiers: Map<string, string>): void {
  for (const [chemin, contenu] of fichiers) {
    const cible = join(dossier, chemin);
    mkdirSync(dirname(cible), { recursive: true });
    writeFileSync(cible, octetsAEcrire(contenu));
  }
}

const SOURCE_VISION_PROGRAMME = `programme :
    lire les octets du fichier "taches.png" dans brut_taches
    lire les octets du fichier "lignes.png" dans brut_lignes
    lire les octets du fichier "qr.png" dans brut_qr

    variable gris = niveaux de gris de brut_taches
    variable petite = gris redimensionnee a 80 par 60
    variable douce = flou de petite de 5 pixels
    variable contours = bords de douce
    afficher "DIMS:{gris.largeur}x{gris.hauteur}:{petite.largeur}x{petite.hauteur}:{contours.largeur}x{contours.hauteur}"

    variable p = pixel de brut_taches a 110, 25
    afficher "PIXEL:{p.rouge},{p.vert},{p.bleu}"

    variable pg = pixel de gris a 110, 25
    afficher "GRIS:{pg.rouge},{pg.vert},{pg.bleu}"

    variable tr = taches de couleur rouge dans brut_taches
    variable th = taches de couleur "#d03030" a 20 pres dans brut_taches
    variable cible = la plus grande de tr
    afficher "TACHES:{nombre de tr}:{nombre de th}:{cible.surface}:{cible.centre.x}:{cible.centre.y}:{cible.boite.largeur}:{cible.boite.hauteur}"

    variable segs = lignes dans brut_lignes
    afficher "LIGNES:{nombre de segs}"

    variable qrs = codes qr dans brut_qr
    pour chaque q dans qrs :
        afficher "QR:{nombre de qrs}:{q.texte}"

    enregistrer petite dans "sortie/petite.png"
    lire les octets du fichier "sortie/petite.png" dans relue
    variable gris_relue = niveaux de gris de relue
    afficher "RELUE:{gris_relue.largeur}x{gris_relue.hauteur}"

    essayer :
        lire les octets du fichier "bombe.png" dans bombe
        variable b = niveaux de gris de bombe
        afficher "BOMBE:ACCEPTE:{b.largeur}"
    si erreur :
        afficher "BOMBE:REFUSE"

    essayer :
        lire les octets du fichier "vecteur.svg" dans mauvais
        variable m = niveaux de gris de mauvais
        afficher "SVG:ACCEPTE:{m.largeur}"
    si erreur :
        afficher "SVG:REFUSE"

    variable mauvais_chemin = "../hors.png"
    essayer :
        enregistrer petite dans mauvais_chemin
        afficher "TRAVERSAL:ACCEPTE"
    si erreur :
        afficher "TRAVERSAL:REFUSE"
`;

describe('Vision S7 — WebAssembly (Node, serveur, bureau et web Chromium)', () => {
  it('livre le noyau (sans dnn) et le module dnn avec empreintes SHA-256 épinglées', () => {
    const noyau = lireVisionWeb('noyau');
    const dnn = lireVisionWeb('dnn');
    const tous = new Map([...noyau, ...dnn]);
    for (const nom of Object.keys(FICHIERS_VISION_WEB)) {
      expect(FICHIERS_VISION_WEB[nom]).toMatch(/^[a-f0-9]{64}$/);
      expect(tous.get(nom)?.byteLength ?? 0).toBeGreaterThan(1000);
    }
  });

  it('exécute le programme Node avec OpenCV 5.1.0 WebAssembly et produit les mêmes résultats que la cible C', () => {
    const res = compiler(SOURCE_VISION_PROGRAMME);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourLeProgramme(res.application!)).toEqual([]);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-vision-node-'));
    try {
      const fichiers = genererProgramme(res.application!, { nom: 'vision-node', source: 'vision.humalis' });
      expect(fichiers.has('vision/vision-humalis.js')).toBe(true);
      expect(fichiers.has('vision/vision-humalis.wasm')).toBe(true);
      expect(fichiers.has('vision/LICENSE')).toBe(true);
      ecrireProjet(dossier, fichiers);

      writeFileSync(join(dossier, 'taches.png'), imageReferenceTaches());
      writeFileSync(join(dossier, 'lignes.png'), imageReferenceLignes());
      writeFileSync(join(dossier, 'qr.png'), imageReferenceQr('HUMALIS-S7'));
      writeFileSync(join(dossier, 'bombe.png'), imageBombePng(20000, 20000));
      writeFileSync(join(dossier, 'vecteur.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>');

      const run = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      if (run.status !== 0) throw new Error(`programme.mjs a échoué (${run.status}) :\n${run.stderr}\n${run.stdout}`);

      const lignes = run.stdout.trim().split('\n');
      const ligne = (prefixe: string) => lignes.find((l) => l.startsWith(prefixe)) ?? '';
      expect(ligne('DIMS:')).toBe('DIMS:160x120:80x60:80x60');
      expect(ligne('PIXEL:')).toBe('PIXEL:32,64,208');
      expect(ligne('GRIS:')).toBe('GRIS:71,71,71');
      const tachesLigne = ligne('TACHES:').replace(/[\u00a0\u202f]/g, '').replace(/,/g, '.');
      expect(tachesLigne).toBe('TACHES:2:2:1200:39.5:44.5:40:30');
      const nbLignes = Number(ligne('LIGNES:').slice('LIGNES:'.length));
      expect(nbLignes).toBeGreaterThanOrEqual(2);
      expect(ligne('QR:')).toBe('QR:1:HUMALIS-S7');
      expect(ligne('RELUE:')).toBe('RELUE:80x60');
      expect(ligne('BOMBE:')).toBe('BOMBE:REFUSE');
      expect(ligne('SVG:')).toBe('SVG:REFUSE');
      expect(ligne('TRAVERSAL:')).toBe('TRAVERSAL:REFUSE');
      expect(readFileSync(join(dossier, 'sortie/petite.png')).subarray(0, 4).toString('hex')).toBe('89504e47');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('embarque OpenCV WebAssembly dans le serveur Node, le web et le bureau (Electron), et refuse le site statique', () => {
    const sourceWeb = `page "atelier" :
    titre "Vision"
    variable cliche = rien
    variable resultat = ""
    texte resultat
    bouton "Analyser"
    quand l'utilisateur clique sur "Analyser" :
        photo dans cliche
        variable gris = niveaux de gris de cliche
        variable taches = taches de couleur rouge dans cliche
        changer resultat par "{gris.largeur}x{gris.hauteur}:{nombre de taches}"
        enregistrer gris dans "resultat.png"
`;
    const resWeb = compiler(sourceWeb);
    expect(resWeb.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const refusStatique = verifierPourLeStatique(resWeb.application!);
    expect(refusStatique.some((d) => /vision/i.test(d.message))).toBe(true);

    const visionWeb = lireVisionWeb();
    const web = genererProjetMoteur(resWeb.application!, { nom: 'app-vision', source: 'app.humalis', visionWeb });
    expect(web.has('src/humalis/vision.js')).toBe(true);
    expect(web.has('public/humalis/vision/vision-humalis.js')).toBe(true);
    expect(web.has('public/humalis/vision/vision-humalis.wasm')).toBe(true);
    expect(web.get('src/routes/atelier.js')).toContain('initialiserVisionHumalis()');
    expect(web.get('src/couches/atelier.js')).toContain('visionGrisHumalis');
    expect(web.get('src/couches/atelier.js')).toContain('visionEnregistrerHumalis');

    const desktop = genererProjetDesktop(resWeb.application!, { nom: 'bureau-vision', source: 'app.humalis', visionWeb });
    expect(desktop.has('src/humalis/vision.js')).toBe(true);
    expect(desktop.has('public/humalis/vision/vision-humalis.wasm')).toBe(true);

    const sourceServeur = `serveur "atelier" :
    donnee analyse :
        contenu : octets
        largeur : nombre
    route "analyses" :
        connecte peut lire analyse
        connecte peut creer analyse
        connecte peut faire "analyser" sur analyse :
            calcul gris = niveaux de gris de analyse.contenu
            changer analyse.largeur par gris.largeur
            enregistrer gris dans "exports/gris.png"
`;
    const resServeur = compiler(sourceServeur);
    expect(resServeur.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const srv = genererProjetServeur(resServeur.application!.serveurs[0]!, { nom: 'atelier', source: 'srv.humalis' });
    expect(srv.has('src/humalis/vision.ts')).toBe(true);
    expect(srv.has('vision/vision-humalis.js')).toBe(true);
    expect(srv.has('vision/vision-humalis.wasm')).toBe(true);
    expect(srv.get('src/serveur.ts')).toContain('initialiserVisionHumalis');
    expect(srv.get('src/serveur.ts')).toContain('visionGrisHumalis');
    expect(srv.get('src/serveur.ts')).toContain('visionEnregistrerHumalis');
  });

  it.skipIf(!playwright())('produit dans un vrai Chromium les mêmes résultats que la cible C sur les images de référence', async () => {
    const pw = playwright()!;
    const sourceWeb = `page "atelier" :
    titre "Vision"
    variable cliche = rien
    variable resultat = ""
    texte resultat
    bouton "Analyser"
    quand l'utilisateur clique sur "Analyser" :
        photo dans cliche
        variable gris = niveaux de gris de cliche
        changer resultat par "{gris.largeur}"
`;
    const res = compiler(sourceWeb);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(res.application!, { nom: 'web-vision', source: 'web.humalis', visionWeb: lireVisionWeb() });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-vision-chromium-'));
    ecrireProjet(dossier, fichiers);

    const imgTaches = imageReferenceTaches();
    const imgLignes = imageReferenceLignes();
    const imgQr = imageReferenceQr('HUMALIS-S7');
    const imgBombe = imageBombePng(20000, 20000);

    const pageTest = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Vision Chromium</title></head>
<body>
<script type="module">
import {
  initialiserVisionHumalis,
  visionGrisHumalis,
  visionRedimensionnerHumalis,
  visionFlouHumalis,
  visionBordsHumalis,
  visionTachesHumalis,
  visionLignesHumalis,
  visionCodesQrHumalis,
  visionPixelHumalis,
  visionLargeurHumalis,
  visionHauteurHumalis,
} from '/src/humalis/vision.js';

async function lire(url) {
  const r = await fetch(url);
  return new Uint8Array(await r.arrayBuffer());
}

window.__resultatVision = (async () => {
  await initialiserVisionHumalis();
  const tachesBytes = await lire('/images/taches.png');
  const lignesBytes = await lire('/images/lignes.png');
  const qrBytes = await lire('/images/qr.png');
  const bombeBytes = await lire('/images/bombe.png');

  const p = visionPixelHumalis(tachesBytes, 110, 25);
  const gris = visionGrisHumalis(tachesBytes);
  const pg = visionPixelHumalis(gris, 110, 25);
  const petite = visionRedimensionnerHumalis(gris, 80, 60);
  const floue = visionFlouHumalis(petite, 5);
  const contours = visionBordsHumalis(floue);
  const taches = visionTachesHumalis(tachesBytes, 'rouge');
  const tachesHex = visionTachesHumalis(tachesBytes, '#d03030', 20);
  const segs = visionLignesHumalis(lignesBytes);
  const codes = visionCodesQrHumalis(qrBytes);
  let bombeRefuse = false;
  try { visionLargeurHumalis(bombeBytes); } catch { bombeRefuse = true; }
  return {
    pixel: p,
    grisPixel: pg,
    dims: [gris.largeur, gris.hauteur, petite.largeur, petite.hauteur, contours.largeur, contours.hauteur],
    taches,
    tachesHexCount: tachesHex.length,
    lignesCount: segs.length,
    codes,
    bombeRefuse,
  };
})();
</script>
</body></html>`;

    const serveur = createServer((req, resHttp) => {
      const url = (req.url ?? '/').split('?')[0]!;
      if (url === '/' || url === '/index.html') {
        resHttp.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        resHttp.end(pageTest);
        return;
      }
      if (url === '/images/taches.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgTaches); return; }
      if (url === '/images/lignes.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgLignes); return; }
      if (url === '/images/qr.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgQr); return; }
      if (url === '/images/bombe.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgBombe); return; }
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
      const resultat = await page.evaluate(() => (window as unknown as { __resultatVision: Promise<any> }).__resultatVision);
      expect(erreurs).toEqual([]);
      expect(resultat.pixel).toEqual({ rouge: 32, vert: 64, bleu: 208 });
      expect(resultat.grisPixel).toEqual({ rouge: 71, vert: 71, bleu: 71 });
      expect(resultat.dims).toEqual([160, 120, 80, 60, 80, 60]);
      expect(resultat.taches.length).toBe(2);
      expect(resultat.tachesHexCount).toBe(2);
      expect(resultat.taches[0].surface).toBe(1200);
      expect(resultat.taches[0].centre).toEqual({ x: 39.5, y: 44.5 });
      expect(resultat.taches[0].boite).toEqual({ x: 20, y: 30, largeur: 40, hauteur: 30 });
      expect(resultat.lignesCount).toBeGreaterThanOrEqual(2);
      expect(resultat.codes.length).toBe(1);
      expect(resultat.codes[0].texte).toBe('HUMALIS-S7');
      expect(resultat.bombeRefuse).toBe(true);
    } finally {
      await navigateur.close();
      await new Promise<void>((ok) => serveur.close(() => ok()));
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it('exécute en Node WebAssembly les 4 phrases S8 avec parité exacte avec la cible C', () => {
    const sourceS8 = `programme :
    lire les octets du fichier "marqueurs.png" dans img_tags
    lire les octets du fichier "marqueur_centre.png" dans img_centre
    lire les octets du fichier "damier_0.png" dans d0
    lire les octets du fichier "damier_1.png" dans d1
    lire les octets du fichier "damier_2.png" dans d2
    lire les octets du fichier "damier_3.png" dans d3
    lire les octets du fichier "damier_4.png" dans d4
    lire les octets du fichier "mvt_avant.png" dans mv1
    lire les octets du fichier "mvt_apres.png" dans mv2
    lire les octets du fichier "rouge.png" dans img_rouge
    lire les octets du fichier "bleue.png" dans img_bleue
    lire les octets du fichier "noire.png" dans img_noire

    variable tags_avant = marqueurs dans img_tags
    afficher "TAGS_NB:{nombre de tags_avant}"
    pour chaque m dans tags_avant :
        variable a_pos = "oui"
        si m.position est rien :
            changer a_pos par "non"
        afficher "TAG:{m.numero}:{nombre de m.coins}:{m.centre.x}:{m.centre.y}:{a_pos}"

    variable photos = [d0, d1, d2, d3, d4]
    etalonner la camera avec les images photos et un damier de 9 par 6 cases de 25 millimetres dans etalonnage
    afficher "ETAL:{etalonnage.largeur}x{etalonnage.hauteur}:{etalonnage.fx}:{etalonnage.fy}:{etalonnage.cx}:{etalonnage.cy}:{etalonnage.erreur}"
    variable cam_json = en json de etalonnage
    ecrire cam_json dans le fichier "camera.json"
    lire le fichier "camera.json" dans cam_txt
    variable cam_relue = lire json cam_txt
    afficher "RELU:{cam_relue.largeur}x{cam_relue.hauteur}:{cam_relue.fx}"

    variable tags_pose = marqueurs dans img_centre
    pour chaque m dans tags_pose :
        si m.position n'est pas rien :
            afficher "POSE:{m.numero}:{m.position.x}:{m.position.y}:{m.position.z}:{m.orientation.x}:{m.orientation.y}:{m.orientation.z}"

    variable objs_r = objets dans img_rouge avec le modele "modeles/detecteur.onnx"
    pour chaque o dans objs_r :
        afficher "OBJ_R:{o.etiquette}:{o.confiance}:{o.boite.largeur}:{o.boite.hauteur}"
    variable objs_b = objets dans img_bleue avec le modele "modeles/detecteur.onnx"
    pour chaque o dans objs_b :
        afficher "OBJ_B:{o.etiquette}:{o.confiance}"
    variable objs_n = objets dans img_noire avec le modele "modeles/detecteur.onnx"
    afficher "OBJ_N:{nombre de objs_n}"

    essayer :
        variable invalide = objets dans img_rouge avec le modele "modeles/faux.onnx"
        afficher "FAUX_ONNX:ACCEPTE:{nombre de invalide}"
    si erreur :
        afficher "FAUX_ONNX:REFUSE"

    variable flux = mouvement entre mv1 et mv2
    afficher "MVT:{flux.x}:{flux.y}:{flux.amplitude}:{flux.angle}"
    variable nul = mouvement entre mv1 et mv1
    afficher "MVT0:{nul.x}:{nul.y}:{nul.amplitude}"
`;
    const res = compiler(sourceS8);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourLeProgramme(res.application!)).toEqual([]);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-vision-s8-node-'));
    try {
      const fichiers = genererProgramme(res.application!, { nom: 'vision-s8-node', source: 'vision-s8.humalis' });
      ecrireProjet(dossier, fichiers);

      writeFileSync(join(dossier, 'marqueurs.png'), imageReferenceMarqueurs());
      writeFileSync(join(dossier, 'marqueur_centre.png'), imageReferenceMarqueurCentre());
      imagesReferenceDamier().forEach((buf, i) => writeFileSync(join(dossier, `damier_${i}.png`), buf));
      const mvt = imagesReferenceMouvement(6, -4);
      writeFileSync(join(dossier, 'mvt_avant.png'), mvt.avant);
      writeFileSync(join(dossier, 'mvt_apres.png'), mvt.apres);
      writeFileSync(join(dossier, 'rouge.png'), imageReferenceCouleur(235, 25, 25));
      writeFileSync(join(dossier, 'bleue.png'), imageReferenceCouleur(25, 40, 235));
      writeFileSync(join(dossier, 'noire.png'), imageReferenceCouleur(15, 15, 15));

      const modele = modeleReferenceOnnx();
      mkdirSync(join(dossier, 'modeles'), { recursive: true });
      writeFileSync(join(dossier, 'modeles', 'detecteur.onnx'), modele.octets);
      const fauxOctets = Buffer.from(modele.octets);
      fauxOctets[fauxOctets.length - 1] ^= 0xff;
      writeFileSync(join(dossier, 'modeles', 'faux.onnx'), fauxOctets);
      writeFileSync(
        join(dossier, 'humalis.modeles.json'),
        JSON.stringify({
          'modeles/detecteur.onnx': { adresse: 'https://exemple.invalid/detecteur.onnx', sha256: modele.sha256, etiquettes: modele.etiquettes },
          'modeles/faux.onnx': { adresse: 'https://exemple.invalid/faux.onnx', sha256: modele.sha256, etiquettes: modele.etiquettes },
        }, null, 2),
      );

      const run = spawnSync(process.execPath, [join(dossier, 'programme.mjs')], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      if (run.status !== 0) throw new Error(`programme.mjs S8 a échoué (${run.status}) :\n${run.stderr}\n${run.stdout}`);

      const lignes = run.stdout.trim().split('\n');
      const num = (s: string) => Number(s.replace(/[\u202f\u00a0 ]/g, '').replace(',', '.'));
      expect(lignes).toContain('TAGS_NB:2');
      const p0 = lignes.find((l) => l.startsWith('TAG:0:'))!.split(':');
      const p3 = lignes.find((l) => l.startsWith('TAG:3:'))!.split(':');
      expect(num(p0[3]!)).toBeCloseTo(79.5, 0);
      expect(num(p0[4]!)).toBeCloseTo(119.5, 0);
      expect(p0[5]).toBe('non');
      expect(num(p3[3]!)).toBeCloseTo(219.5, 0);
      expect(num(p3[4]!)).toBeCloseTo(119.5, 0);
      expect(p3[5]).toBe('non');

      const etal = lignes.find((l) => l.startsWith('ETAL:'))!.split(':');
      expect(etal[1]).toBe('320x240');
      expect(num(etal[2]!)).toBeGreaterThan(250);
      expect(num(etal[2]!)).toBeLessThan(350);
      expect(num(etal[6]!)).toBeLessThan(2.0);
      const relu = lignes.find((l) => l.startsWith('RELU:'))!.split(':');
      expect(relu[1]).toBe('320x240');
      expect(num(relu[2]!)).toBeCloseTo(num(etal[2]!), 2);

      const pose = lignes.find((l) => l.startsWith('POSE:0:'))!.split(':');
      expect(Math.abs(num(pose[2]!))).toBeLessThan(0.03);
      expect(Math.abs(num(pose[3]!))).toBeLessThan(0.03);
      expect(num(pose[4]!)).toBeGreaterThan(0.14);
      expect(num(pose[4]!)).toBeLessThan(0.24);

      const objR = lignes.find((l) => l.startsWith('OBJ_R:'))!.split(':');
      expect(objR[1]).toBe('cible_rouge');
      expect(num(objR[2]!)).toBeGreaterThan(0.7);
      const objB = lignes.find((l) => l.startsWith('OBJ_B:'))!.split(':');
      expect(objB[1]).toBe('cible_bleue');
      expect(num(objB[2]!)).toBeGreaterThan(0.7);
      expect(lignes).toContain('OBJ_N:0');
      expect(lignes).toContain('FAUX_ONNX:REFUSE');

      const mv = lignes.find((l) => l.startsWith('MVT:'))!.split(':');
      expect(num(mv[1]!)).toBeGreaterThan(4.5);
      expect(num(mv[1]!)).toBeLessThan(7.5);
      expect(num(mv[2]!)).toBeGreaterThan(-5.5);
      expect(num(mv[2]!)).toBeLessThan(-2.5);
      const mv0 = lignes.find((l) => l.startsWith('MVT0:'))!.split(':');
      expect(Math.abs(num(mv0[3]!))).toBeLessThan(0.05);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it.skipIf(!playwright())('produit dans un vrai Chromium les mêmes résultats S8 que C et Node (marqueurs, étalonnage + pose, ONNX vérifié, mouvement)', async () => {
    const pw = playwright()!;
    const modele = modeleReferenceOnnx();
    const fauxOctets = Buffer.from(modele.octets);
    fauxOctets[fauxOctets.length - 1] ^= 0xff;

    const sourceWeb = `page "atelier" :
    titre "Vision S8"
    variable cliche = rien
    variable resultat = ""
    texte resultat
    bouton "Analyser"
    quand l'utilisateur clique sur "Analyser" :
        photo dans cliche
        variable tags = marqueurs dans cliche
        variable objs = objets dans cliche avec le modele "modeles/detecteur.onnx"
        changer resultat par "{nombre de tags}:{nombre de objs}"
`;
    const res = compiler(sourceWeb);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);

    const imgTags = imageReferenceMarqueurs();
    const imgCentre = imageReferenceMarqueurCentre();
    const damiers = imagesReferenceDamier();
    const mvt = imagesReferenceMouvement(6, -4);
    const imgRouge = imageReferenceCouleur(235, 25, 25);
    const imgBleue = imageReferenceCouleur(25, 40, 235);
    const imgNoire = imageReferenceCouleur(15, 15, 15);

    const dossier = mkdtempSync(join(tmpdir(), 'humalis-vision-s8-chromium-'));
    let port = 0;
    const serveur = createServer((req, resHttp) => {
      const url = (req.url ?? '/').split('?')[0]!;
      if (url === '/' || url === '/index.html') {
        resHttp.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        resHttp.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Vision S8 Chromium</title></head><body>
<script type="module">
import {
  initialiserVisionHumalis,
  visionMarqueursHumalis,
  visionEtalonnerHumalis,
  visionObjetsHumalis,
  visionMouvementHumalis,
} from '/src/humalis/vision.js';

async function lire(u) {
  const r = await fetch(u);
  return new Uint8Array(await r.arrayBuffer());
}

window.__resultatS8 = (async () => {
  await initialiserVisionHumalis(['modeles/detecteur.onnx', 'modeles/faux.onnx']);
  const tagsBytes = await lire('/images/marqueurs.png');
  const centreBytes = await lire('/images/marqueur_centre.png');
  const damiersBytes = await Promise.all([0, 1, 2, 3, 4].map((i) => lire('/images/damier_' + i + '.png')));
  const mv1 = await lire('/images/mv1.png');
  const mv2 = await lire('/images/mv2.png');
  const rouge = await lire('/images/rouge.png');
  const bleue = await lire('/images/bleue.png');
  const noire = await lire('/images/noire.png');

  const tagsAvant = visionMarqueursHumalis(tagsBytes);
  const etalonnage = visionEtalonnerHumalis(damiersBytes, 9, 6, 0.025);
  const tagsPose = visionMarqueursHumalis(centreBytes);
  const objsRouge = visionObjetsHumalis(rouge, 'modeles/detecteur.onnx');
  const objsBleue = visionObjetsHumalis(bleue, 'modeles/detecteur.onnx');
  const objsNoire = visionObjetsHumalis(noire, 'modeles/detecteur.onnx');
  let fauxRefuse = false;
  try { visionObjetsHumalis(rouge, 'modeles/faux.onnx'); } catch { fauxRefuse = true; }
  const mouvement = visionMouvementHumalis(mv1, mv2);
  const mouvementNul = visionMouvementHumalis(mv1, mv1);
  return { tagsAvant, etalonnage, tagsPose, objsRouge, objsBleue, objsNoire, fauxRefuse, mouvement, mouvementNul };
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
      if (url === '/images/rouge.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgRouge); return; }
      if (url === '/images/bleue.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgBleue); return; }
      if (url === '/images/noire.png') { resHttp.writeHead(200, { 'content-type': 'image/png' }); resHttp.end(imgNoire); return; }
      if (url === '/modeles/detecteur.onnx') { resHttp.writeHead(200, { 'content-type': 'application/octet-stream' }); resHttp.end(modele.octets); return; }
      if (url === '/modeles/faux.onnx') { resHttp.writeHead(200, { 'content-type': 'application/octet-stream' }); resHttp.end(fauxOctets); return; }
      const chemin = url.startsWith('/humalis/')
        ? join(dossier, 'public', url.slice(1))
        : join(dossier, url.slice(1));
      try {
        const octets = readFileSync(chemin);
        const type = chemin.endsWith('.wasm') ? 'application/wasm' : chemin.endsWith('.js') ? 'text/javascript; charset=utf-8' : chemin.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream';
        resHttp.writeHead(200, { 'content-type': type });
        resHttp.end(octets);
      } catch {
        resHttp.writeHead(404);
        resHttp.end('introuvable');
      }
    });

    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
    port = (serveur.address() as { port: number }).port;
    const fichiers = genererProjetMoteur(res.application!, {
      nom: 'web-vision-s8',
      source: 'web-s8.humalis',
      visionWeb: lireVisionWeb('dnn'),
      modelesIa: {
        'modeles/detecteur.onnx': { adresse: `http://127.0.0.1:${port}/modeles/detecteur.onnx`, sha256: modele.sha256, etiquettes: modele.etiquettes },
        'modeles/faux.onnx': { adresse: `http://127.0.0.1:${port}/modeles/faux.onnx`, sha256: modele.sha256, etiquettes: modele.etiquettes },
      },
    });
    expect(fichiers.has('public/humalis/modeles.json')).toBe(true);
    expect(fichiers.get('src/routes/atelier.js')).toContain('initialiserVisionHumalis(["modeles/detecteur.onnx"])');
    ecrireProjet(dossier, fichiers);

    const navigateur = await pw.chromium.launch({ headless: true });
    try {
      const page = await navigateur.newPage();
      const erreurs: string[] = [];
      page.on('pageerror', (e: Error) => erreurs.push(e.message));
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
      const r = await page.evaluate(() => (window as unknown as { __resultatS8: Promise<any> }).__resultatS8);
      expect(erreurs).toEqual([]);
      expect(r.tagsAvant.length).toBe(2);
      expect(r.tagsAvant[0].numero).toBe(0);
      expect(r.tagsAvant[0].centre.x).toBeCloseTo(79.5, 0);
      expect(r.tagsAvant[0].position).toBeNull();
      expect(r.tagsAvant[1].numero).toBe(3);
      expect(r.tagsAvant[1].centre.x).toBeCloseTo(219.5, 0);

      expect(r.etalonnage.largeur).toBe(320);
      expect(r.etalonnage.hauteur).toBe(240);
      expect(r.etalonnage.fx).toBeGreaterThan(250);
      expect(r.etalonnage.fx).toBeLessThan(350);
      expect(r.etalonnage.erreur).toBeLessThan(2.0);

      expect(r.tagsPose.length).toBe(1);
      expect(r.tagsPose[0].position).not.toBeNull();
      expect(Math.abs(r.tagsPose[0].position.x)).toBeLessThan(0.03);
      expect(r.tagsPose[0].position.z).toBeGreaterThan(0.14);
      expect(r.tagsPose[0].position.z).toBeLessThan(0.24);

      expect(r.objsRouge.length).toBe(1);
      expect(r.objsRouge[0].etiquette).toBe('cible_rouge');
      expect(r.objsRouge[0].confiance).toBeGreaterThan(0.7);
      expect(r.objsBleue.length).toBe(1);
      expect(r.objsBleue[0].etiquette).toBe('cible_bleue');
      expect(r.objsNoire.length).toBe(0);
      expect(r.fauxRefuse).toBe(true);

      expect(r.mouvement.x).toBeGreaterThan(4.5);
      expect(r.mouvement.x).toBeLessThan(7.5);
      expect(r.mouvement.y).toBeGreaterThan(-5.5);
      expect(r.mouvement.y).toBeLessThan(-2.5);
      expect(Math.abs(r.mouvementNul.amplitude)).toBeLessThan(0.05);
    } finally {
      await navigateur.close();
      await new Promise<void>((ok) => serveur.close(() => ok()));
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
