// L'éditeur de scène (6C), vraiment utilisé dans Chromium : ouvrir, poser un modèle, le déplacer à la souris,
// enregistrer, recharger la page, et le fichier .hscene relu est identique au texte de l'éditeur ; puis le jeu, servi
// à côté, se recharge avec le décor neuf. Exécuter après « npm run build », avec Playwright et Chromium installés.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const racine = join(import.meta.dirname, '..');
const cli = join(racine, 'dist', 'cli.js');
const { chromium } = createRequire(import.meta.url)('playwright');
const temporaire = join(racine, '.tmp-codex');
mkdirSync(temporaire, { recursive: true });
const travail = mkdtempSync(join(temporaire, 'essai-editeur-scene-'));
const dossier = join(travail, 'village');
cpSync(join(racine, 'exemples', 'jeux', 'village'), dossier, { recursive: true });
const decor = join(dossier, 'village.hscene');
const original = readFileSync(decor, 'utf8');
const capture = process.env.HUMALIS_CAPTURE_EDITEUR;

const enfant = spawn(process.execPath, [cli, 'editer', 'village.humalis', '--port', '0', '--sans-ouvrir'], { cwd: dossier, stdio: ['ignore', 'ignore', 'pipe'] });
const arret = new Promise((ok) => enfant.once('close', ok));
let sortie = '';
const adresse = await new Promise((ok, echec) => {
  const minuteur = setTimeout(() => echec(new Error(`L'éditeur n'est pas prêt.\n${sortie}`)), 20_000);
  enfant.stderr.setEncoding('utf8').on('data', (texte) => {
    sortie += texte;
    const trouvee = /L’éditeur de scène est ouvert sur (http:\/\/localhost:\d+\/__editeur)/.exec(sortie);
    if (trouvee) { clearTimeout(minuteur); ok(trouvee[1]); }
  });
  enfant.once('close', (code) => echec(new Error(`humalis editer s'est arrêté (${code}).\n${sortie}`)));
});

let navigateur;
const verifications = [];
const ok = (texte) => { verifications.push(texte); console.log(`  ✓ ${texte}`); };
try {
  navigateur = await chromium.launch();
  const page = await navigateur.newPage({ viewport: { width: 1400, height: 860 } });
  const erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push(e.message));
  const etatPret = () => page.waitForFunction(() => window.editeurScene && window.editeurScene.etat.fichiers.length > 0);
  const texteDansLaPage = () => page.evaluate(() => window.editeurScene.etat.fichiers.find((f) => f.fichier === 'village.hscene').texte);
  const objets = () => page.evaluate(() => window.editeurScene.etat.fichiers.find((f) => f.fichier === 'village.hscene').objets);

  // Ouvrir.
  await page.goto(adresse);
  await etatPret();
  assert.equal(await texteDansLaPage(), original);
  await page.waitForResponse((r) => r.url().endsWith('/__editeur/modeles/maison.glb') && r.ok(), { timeout: 10_000 }).catch(() => undefined);
  assert.ok(await page.locator('#objets li').count() >= 10);
  ok('ouvrir : le décor du jeu, lu à l’identique, ses objets dans la liste, dessinés par le moteur');

  // Poser : la fenêtre « Ajouter », un modèle du dossier.
  const avant = (await objets()).length;
  await page.getByRole('button', { name: 'Ajouter un objet' }).click();
  await page.getByRole('dialog', { name: 'Ajouter au décor' }).getByRole('button', { name: 'moulin.glb' }).click();
  await page.waitForFunction((n) => window.editeurScene.etat.fichiers[0].objets.length === n + 1, avant);
  const pose = (await objets()).at(-1);
  assert.equal(pose.genre, 'modele');
  assert.equal(pose.fichier, 'moulin.glb');
  assert.equal(await page.evaluate(() => window.editeurScene.etat.selection), pose.id);
  ok(`poser : « ${(await texteDansLaPage()).trimEnd().split('\n').at(-1)} »`);

  // Déplacer à la souris : prendre le moulin par le milieu de sa boîte, et le glisser.
  const centre = await page.evaluate((id) => {
    const e = window.editeurScene;
    const f = e.etat.fichiers[0];
    const o = f.objets.find((x) => x.id === id);
    const k = e.coins(f, o);
    const milieu = [0, 1, 2].map((i) => k.reduce((s, c) => s + c[i], 0) / k.length);
    const sol = [o.place[0], o.place[1] + 0.5, o.place[2]];
    return { milieu: e.ecran(milieu), sol: e.ecran(sol), rect: document.getElementById('toile').getBoundingClientRect().toJSON() };
  }, pose.id);
  const depart = { x: centre.rect.x + centre.sol[0], y: centre.rect.y + centre.sol[1] };
  await page.mouse.move(depart.x, depart.y);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(depart.x + i * 12, depart.y + i * 6);
  await page.mouse.up();
  await page.evaluate(() => window.editeurScene.attendre());
  const deplace = (await objets()).find((o) => o.id === pose.id);
  assert.notDeepEqual(deplace.place, pose.place, 'le moulin n’a pas bougé');
  assert.equal(deplace.place[1], pose.place[1]);
  const ligneDeplacee = (await texteDansLaPage()).trimEnd().split('\n').at(-1);
  assert.match(ligneDeplacee, /^modele "moulin\.glb" a -?\d+(,\d+)?, 0, -?\d+(,\d+)?$/);
  ok(`déplacer à la souris : « ${ligneDeplacee} »`);
  if (capture) await page.screenshot({ path: capture });

  // Enregistrer (Ctrl+S) : le fichier sur le disque est le texte de l'éditeur, à l'octet près.
  const attendu = await texteDansLaPage();
  await page.locator('#toile').focus();
  await page.keyboard.press('Control+s');
  await page.waitForFunction(() => /est enregistré/.test(document.getElementById('message').textContent));
  assert.equal(readFileSync(decor, 'utf8'), attendu);
  const changees = original.split('\n').filter((l, i) => attendu.split('\n')[i] !== l);
  assert.deepEqual(changees, [''], 'seule la fin du fichier change (la ligne ajoutée)');
  ok('enregistrer : le fichier sur le disque est le texte de l’éditeur, et seule la ligne neuve s’y ajoute');

  // Recharger : le fichier relu est identique, le moulin est à sa place.
  await page.reload();
  await etatPret();
  assert.equal(await texteDansLaPage(), readFileSync(decor, 'utf8'));
  assert.deepEqual((await objets()).find((o) => o.genre === 'modele' && o.fichier === 'moulin.glb' && o.ligne === pose.ligne).place, deplace.place);
  assert.equal(await page.evaluate(() => document.getElementById('etat-fichier').textContent), 'village.hscene : enregistré');
  ok('recharger : le fichier relu est identique au texte enregistré, le moulin est à sa place');

  // Le jeu, servi à côté, s'est recompilé avec le décor neuf.
  const jeu = await navigateur.newPage();
  jeu.on('pageerror', (e) => erreurs.push(`jeu : ${e.message}`));
  const decorCharge = jeu.waitForResponse((r) => r.url().endsWith('/morceaux/village.hscene') && r.ok(), { timeout: 15_000 });
  const moulinCharge = jeu.waitForResponse((r) => r.url().endsWith('/modeles/moulin.glb.hmod') && r.ok(), { timeout: 15_000 });
  await jeu.goto(adresse.replace('/__editeur', '/'));
  await decorCharge;
  await moulinCharge;
  await jeu.waitForTimeout(1000);
  await jeu.close();
  ok('le jeu, servi à côté, charge le décor enregistré');

  assert.deepEqual(erreurs, [], 'Erreurs dans la console');
  ok('aucune erreur dans la console');
  console.log(`\nÉditeur de scène : ${verifications.length} vérifications passées dans Chromium.`);
} finally {
  await navigateur?.close();
  enfant.kill('SIGTERM');
  await arret;
  rmSync(travail, { recursive: true, force: true });
}
