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
import { imageBombePng, imageReferenceLignes, imageReferenceQr, imageReferenceTaches } from './helpers/images-reference.js';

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
  it('livre vision-humalis.js, vision-humalis.wasm et LICENSE avec empreintes SHA-256 épinglées', () => {
    const fichiers = lireVisionWeb();
    for (const nom of Object.keys(FICHIERS_VISION_WEB)) {
      expect(FICHIERS_VISION_WEB[nom]).toMatch(/^[a-f0-9]{64}$/);
      expect(fichiers.get(nom)?.byteLength ?? 0).toBeGreaterThan(1000);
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
});
