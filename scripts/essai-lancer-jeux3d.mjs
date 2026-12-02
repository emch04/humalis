// Exécuter après « npm run build », avec Playwright et Chromium déjà installés.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const racine = join(import.meta.dirname, '..');
const cli = join(racine, 'dist', 'cli.js');
const { chromium } = createRequire(import.meta.url)('playwright');
const dossierTemporaire = join(racine, '.tmp-codex');

async function avecMachine(fichier, essayer) {
  const enfant = spawn(process.execPath, [cli, 'lancer', fichier, '--port', '0'], {
    cwd: dirname(fichier), stdio: ['ignore', 'ignore', 'pipe'],
  });
  const arret = new Promise((ok) => enfant.once('close', ok));
  let sortie = '';
  let minuteur;
  const adresse = new Promise((ok, echec) => {
    enfant.stderr.setEncoding('utf8').on('data', (texte) => {
      sortie += texte;
      const trouvee = /Humalis tourne sur (http:\/\/localhost:\d+)/.exec(sortie);
      if (trouvee) ok(trouvee[1]);
    });
    enfant.once('error', echec);
    enfant.once('close', (code) => echec(new Error(`La commande lancer s'est arrêtée (${code}).\n${sortie}`)));
    minuteur = setTimeout(() => echec(new Error(`La machine n'est pas prête.\n${sortie}`)), 15000);
  });
  try {
    await essayer(await adresse);
  } finally {
    clearTimeout(minuteur);
    enfant.kill('SIGTERM');
    await arret;
  }
}

async function verifierPage(navigateur, adresse, essayer, actifs) {
  const page = await navigateur.newPage();
  const erreurs = [];
  const charges = new Set();
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('response', (r) => {
    if (r.ok()) charges.add(new URL(r.url()).pathname);
  });
  try {
    await page.addInitScript(() => {
      const dessiner = WebGL2RenderingContext.prototype.drawElementsInstanced;
      globalThis.instancesDessinees = 0;
      WebGL2RenderingContext.prototype.drawElementsInstanced = function (...arguments_) {
        const resultat = dessiner.apply(this, arguments_);
        globalThis.instancesDessinees = Math.max(globalThis.instancesDessinees, arguments_[4]);
        return resultat;
      };
    });
    const reponse = await page.goto(adresse);
    assert.equal(reponse.status(), 200);
    await essayer(page);
    // Un modèle lointain n'est demandé qu'à la première bascule vers le lointain : on lui laisse quinze secondes.
    const limite = Date.now() + 15_000;
    while (actifs.some((actif) => !charges.has(actif)) && Date.now() < limite) await page.waitForTimeout(250);
    for (const actif of actifs) assert(charges.has(actif), `Ressource non chargée : ${actif}`);
    assert.deepEqual(erreurs, [], 'Erreurs dans la console du navigateur');
  } finally {
    await page.close();
  }
}

mkdirSync(dossierTemporaire, { recursive: true });
const travail = mkdtempSync(join(dossierTemporaire, 'essai-lancer-jeux3d-'));
let navigateur;
try {
  const terrain = join(racine, 'exemples', 'jeux', 'terrain');
  const foret = join(racine, 'exemples', 'jeux', 'foret', 'foret.humalis');
  const copieTerrain = join(travail, 'terrain');
  cpSync(terrain, copieTerrain, { recursive: true });
  const fichier = join(copieTerrain, 'terrain.humalis');
  const essais = [
    {
      nom: 'Terrain',
      fichier,
      actifs: ['/terrains/vallee.png.hterr', '/humalis/jolt-physics.wasm-compat.js'],
      async essayer(page) {
        await page.waitForFunction(() => {
          const y = /caisse à y =\s*([\d.,-]+)/.exec(document.body.innerText)?.[1];
          return y !== undefined && Number(y.replace(',', '.')) < 25;
        });
        const source = readFileSync(fichier, 'utf8');
        writeFileSync(fichier, source.replace('Vallée montagneuse"', 'Vallée actualisée"'));
        await page.getByRole('heading', { name: 'Vallée actualisée' }).waitFor();
      },
    },
    {
      nom: 'Forêt',
      fichier: foret,
      actifs: ['/terrains/vallee.png.hterr', '/modeles/sapin.glb.hmod', '/modeles/sapin-loin.glb.hmod', '/modeles/tour.glb.hmod', '/modeles/tour-loin.glb.hmod'],
      async essayer(page) {
        await page.waitForFunction(() => globalThis.instancesDessinees > 100 && /\d[\d\s\u202f\u00a0]{3,} sapins instanciés/.test(document.body.innerText));
      },
    },
  ];
  const echecs = [];
  for (const essai of essais) {
    try {
      await avecMachine(essai.fichier, async (adresse) => {
        navigateur ??= await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
        await verifierPage(navigateur, adresse, essai.essayer, essai.actifs);
      });
      console.log(`${essai.nom} vérifié dans Chromium, sans erreur de console.`);
    } catch (erreur) {
      echecs.push(new Error(`${essai.nom} — ${erreur.message}`, { cause: erreur }));
    }
  }
  if (echecs.length > 0) throw new AggregateError(echecs, 'Échec des parcours Chromium.');
} finally {
  await navigateur?.close();
  rmSync(travail, { recursive: true, force: true });
}
