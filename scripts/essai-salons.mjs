#!/usr/bin/env node
// Joue en vrai le multijoueur (exemples/jeux/salon) avec le vrai serveur produit par Humalis : trois fenêtres Chromium
// (moteur Humalis) dans le même salon. On lit le canevas de chaque fenêtre : les autres joueurs (ronds bleus) bougent
// sans saccade quand l'un se déplace ; « Faire signe » arrive aux autres ; une fenêtre coupée du réseau revient à sa
// place ; un départ est annoncé. Avec --garder, le serveur reste ouvert pour y brancher le simulateur et l'émulateur.
//
// Lancer : node scripts/essai-salons.mjs [dossier-de-travail] [--port 4993] [--garder] [--compilateur "npx tsx src/cli.ts"]
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { chargerPlaywright } from './outils-essai.mjs';

const args = process.argv.slice(2);
const garder = args.includes('--garder');
const valeur = (nom) => { const i = args.indexOf(nom); return i >= 0 ? args[i + 1] : undefined; };
const port = Number(valeur('--port') ?? 5700 + Math.floor(Math.random() * 90));
const compilateur = (valeur('--compilateur') ?? 'node dist/cli.js').split(' ');
const positionnels = args.filter((a, i) => !a.startsWith('--') && !['--port', '--compilateur'].includes(args[i - 1]));
const travail = resolve(positionnels[0] ?? join(tmpdir(), 'humalis-essai-salons'));
mkdirSync(travail, { recursive: true });
const { chromium } = chargerPlaywright();
const problemes = [];
const verifier = (ok, message) => {
  if (!ok) problemes.push(message);
  console.log(`${ok ? '✓' : '✗'} ${message}`);
};
const source = 'exemples/jeux/salon/salon.humalis';
const compiler = (cible, dossier, ...plus) => execFileSync(compilateur[0], [...compilateur.slice(1), 'compile', source, '--cible', cible, '--sortie', dossier, ...plus], { stdio: ['ignore', 'ignore', 'inherit'] });
const installer = (dossier) => execFileSync('npx', ['-y', 'npm@11', 'install', '--no-audit', '--no-fund', '--silent'], { cwd: dossier, stdio: 'inherit' });

const processus = [];
const lancer = (commande, argv, options, pret) => new Promise((ok) => {
  const p = spawn(commande, argv, options);
  processus.push(p);
  p.stderr.on('data', (m) => process.stderr.write(m));
  p.stdout.on('data', (m) => {
    const trouve = pret(String(m));
    if (trouve) ok(trouve);
  });
});

const serveur = join(travail, 'serveur');
compiler('serveur', serveur);
installer(serveur);
execFileSync('npm', ['run', 'build'], { cwd: serveur, stdio: 'ignore' });
const base = `http://127.0.0.1:${port}`;
await lancer('node', ['dist/src/demarrer.js'], { cwd: serveur, env: { ...process.env, JWT_SECRET: randomBytes(32).toString('hex'), HOST: '0.0.0.0', PORT: String(port) } }, (m) => m.includes('prêt') || m.includes('écoute'));
console.log(`Serveur : ${base}`);

const web = join(travail, 'web');
compiler('web', web);
installer(web);
execFileSync('npx', ['vite', 'build', '--logLevel', 'error'], { cwd: web, stdio: 'inherit' });
const adresse = await lancer(join(web, 'node_modules', '.bin', 'vite'), ['preview', '--port', '0', '--strictPort', 'false'], { cwd: web, env: { ...process.env, HUMALIS_SERVEUR: base } }, (m) => m.match(/http:\/\/localhost:\d+/)?.[0]);
console.log(`Pages : ${adresse}`);

/** Le centre des ronds bleus (#2a6f97) (les autres joueurs) dans le canevas, en unités de la scène ; null s'il n'y en a pas. */
const autres = (page) => page.evaluate(() => {
  const toile = document.querySelector('canvas');
  const ctx = toile.getContext('2d');
  const { width, height } = toile;
  const d = ctx.getImageData(0, 0, width, height).data;
  let n = 0, sx = 0, sy = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const i = (y * width + x) * 4;
      if (Math.abs(d[i] - 0x2a) < 12 && Math.abs(d[i + 1] - 0x6f) < 12 && Math.abs(d[i + 2] - 0x97) < 12) { n++; sx += x; sy += y; }
    }
  }
  return n < 20 ? null : { x: (sx / n) * 800 / width, y: (sy / n) * 600 / height, pixels: n };
});

/** Les positions vues par `page` à chaque image pendant `ms` millisecondes. */
const suivre = (page, ms) => page.evaluate(async (duree) => {
  const toile = document.querySelector('canvas');
  const ctx = toile.getContext('2d');
  const positions = [];
  const fin = performance.now() + duree;
  while (performance.now() < fin) {
    await new Promise((r) => requestAnimationFrame(r));
    const { width, height } = toile;
    const d = ctx.getImageData(0, 0, width, height).data;
    let n = 0, sx = 0;
    for (let y = 0; y < height; y += 3) for (let x = 0; x < width; x += 3) {
      const i = (y * width + x) * 4;
      if (Math.abs(d[i] - 0x2a) < 12 && Math.abs(d[i + 1] - 0x6f) < 12 && Math.abs(d[i + 2] - 0x97) < 12) { n++; sx += x; }
    }
    if (n > 10) positions.push((sx / n) * 800 / width);
  }
  return positions;
}, ms);

const voit = (page, texte, delai = 6000) => page.getByText(texte).first().waitFor({ timeout: delai }).then(() => true, () => false);

const navigateur = await chromium.launch();
try {
  const contextes = await Promise.all([0, 1, 2].map(() => navigateur.newContext({ viewport: { width: 1000, height: 900 } })));
  const [a, b, c] = await Promise.all(contextes.map((x) => x.newPage()));
  for (const p of [a, b, c]) {
    p.on('pageerror', (e) => problemes.push(`erreur dans la page : ${e.message}`));
    if (args.includes('--bavard')) {
      p.on('console', (m) => console.log('  console :', m.text()));
      p.on('websocket', (ws) => {
        console.log('  ws', ws.url());
        ws.on('framereceived', (f) => console.log('    <-', String(f.payload).slice(0, 100)));
        ws.on('framesent', (f) => console.log('    ->', String(f.payload).slice(0, 100)));
        ws.on('close', () => console.log('    fermée'));
        ws.on('socketerror', (e) => console.log('    erreur', e));
      });
    }
    await p.goto(adresse);
    await p.getByRole('heading', { name: 'Arène' }).waitFor();
    // Le titre est déjà dans le HTML prérendu : on attend que la scène soit dessinée (le rond rouge du joueur), signe
    // que le script de la page est branché.
    await p.waitForFunction(() => {
      const toile = document.querySelector('canvas');
      if (!toile || toile.width === 0) return false;
      const d = toile.getContext('2d').getImageData(0, 0, toile.width, toile.height).data;
      for (let i = 0; i < d.length; i += 16) if (d[i] === 0xe6 && d[i + 1] === 0x39 && d[i + 2] === 0x46) return true;
      return false;
    }, undefined, { timeout: 10000 });
  }

  // A crée un salon privé ; B et C le rejoignent par son code.
  await a.getByRole('button', { name: 'Créer un salon' }).click();
  // Le serveur annonce aussitôt l'arrivée (« Joueur 1 entre dans l'arène. ») : le code reste écrit sous l'arène.
  const codeVu = await voit(a, /Code du salon\s:\s[A-Z0-9]{6}/);
  if (!codeVu) console.log((await a.locator('body').innerText()).slice(0, 600));
  verifier(codeVu, 'A crée un salon et lit son code');
  const code = (await a.getByText(/Code du salon\s:\s[A-Z0-9]{6}/).first().textContent()).match(/[A-Z0-9]{6}/)[0];
  verifier(await voit(a, /Joueur 1 entre dans l.arène/), 'A lit sa propre arrivée, annoncée par le serveur');
  for (const [nom, p] of [['B', b], ['C', c]]) {
    await p.getByLabel('Code du salon').fill(code.toLowerCase());
    await p.getByRole('button', { name: 'Rejoindre' }).click();
    verifier(await voit(p, new RegExp(`Code du salon\\s:\\s${code}`, "i")), `${nom} rejoint le salon ${code}`);
  }
  verifier(await voit(a, /Joueur [23] entre dans l.arène/), 'A voit les arrivées annoncées par le serveur');
  await a.waitForTimeout(800);
  verifier((await autres(a))?.pixels > 0 && (await autres(b)) !== null && (await autres(c)) !== null, 'chacun voit les autres dans l\'arène');

  // A se déplace vers la droite : B le voit avancer à chaque image, sans saut.
  const avant = await autres(b);
  await a.bringToFront();
  await a.keyboard.down('ArrowRight');
  const vuesParB = suivre(b, 1200);
  await a.waitForTimeout(1300);
  await a.keyboard.up('ArrowRight');
  const positions = await vuesParB;
  await b.waitForTimeout(400);
  const apres = await autres(b);
  const pas = positions.slice(1).map((x, i) => x - positions[i]);
  const grandSaut = Math.max(0, ...pas.map(Math.abs));
  console.log(`  B a vu ${positions.length} images ; plus grand pas entre deux images : ${grandSaut.toFixed(1)} unités ; de ${avant?.x.toFixed(0)} à ${apres?.x.toFixed(0)}`);
  verifier(apres && avant && apres.x - avant.x > 50, 'B voit les joueurs bouger quand A se déplace');
  verifier(positions.length > 30 && grandSaut < 12, 'le mouvement vu par B est lissé (aucun saut entre deux images)');

  // Un événement : A fait signe ; B et C le lisent.
  await a.getByRole('button', { name: 'Faire signe' }).click();
  verifier(await voit(b, 'Joueur 1 fait signe !') && await voit(c, 'Joueur 1 fait signe !'), 'B et C reçoivent « Joueur 1 fait signe ! »');

  // C est coupé du réseau, puis revient : il reprend sa place et voit de nouveau A bouger.
  await contextes[2].setOffline(true);
  await c.waitForTimeout(2500);
  await contextes[2].setOffline(false);
  await c.waitForTimeout(3500);
  const avantC = await autres(c);
  await a.bringToFront();
  await a.keyboard.down('ArrowLeft');
  await a.waitForTimeout(800);
  await a.keyboard.up('ArrowLeft');
  await c.waitForTimeout(600);
  const apresC = await autres(c);
  verifier(avantC && apresC && Math.abs(apresC.x - avantC.x) > 20, 'après une coupure, C revient dans le salon et voit A bouger');
  verifier(!(await voit(a, /Joueur 3 quitte l.arène/, 500)), 'la coupure de C n\'est pas un départ pour les autres');

  // B quitte : A et C le voient partir.
  await b.getByRole('button', { name: 'Quitter le salon' }).click();
  verifier(await voit(a, /Joueur 2 quitte l.arène/), 'A voit le départ de B');
  verifier(await voit(b, 'Vous avez quitté le salon.'), 'B est sorti du salon');

  // Un code inconnu : l'erreur se rattrape et se lit.
  await b.getByLabel('Code du salon').fill('ZZZZZZ');
  await b.getByRole('button', { name: 'Rejoindre' }).click();
  verifier(await voit(b, /aucun salon n.a ce code/), 'un code inconnu donne « aucun salon n\'a ce code »');

  if (args.includes('--captures')) {
    for (const [nom, p] of [['a', a], ['c', c]]) await p.screenshot({ path: join(travail, `salon-${nom}.png`) });
    console.log(`Captures : ${travail}/salon-a.png, salon-c.png`);
  }
} finally {
  await navigateur.close();
  if (!garder) for (const p of processus) p.kill();
}
console.log(problemes.length ? `\n${problemes.length} problème(s) :\n- ${[...new Set(problemes)].join('\n- ')}` : '\nTout est vérifié.');
if (garder) console.log(`Le serveur reste ouvert sur le port ${port} (HOST 0.0.0.0).`);
else process.exit(problemes.length ? 1 : 0);
