// Revue de sécurité 4.0.0, zone 6 : une page web hostile, ouverte dans un vrai Chromium pendant que « humalis editer »
// et « humalis lancer » tournent, attaque les deux serveurs locaux depuis un autre port et un autre nom
// (http://127.0.0.1:<autre port>, un autre site ; http://localhost:<autre port>, le même site mais une autre origine).
//
// Rejouer : npx vitest run tests/revue-400/z6-page-hostile.test.ts
// (Chromium : celui de Playwright dans ~/Library/Caches/ms-playwright, ou HUMALIS_CHROMIUM=<chemin>.)
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { demarrerEditeur, type EditeurLance } from '../../src/editeur-scene/serveur.js';
import { demarrer, type MachineLancee } from '../../src/machine/lancer.js';

function chromium(): string | undefined {
  if (process.env.HUMALIS_CHROMIUM) return process.env.HUMALIS_CHROMIUM;
  const cache = join(homedir(), 'Library', 'Caches', 'ms-playwright');
  if (!existsSync(cache)) return undefined;
  for (const d of readdirSync(cache).filter((n) => n.startsWith('chromium_headless_shell-')).sort().reverse()) {
    for (const sous of readdirSync(join(cache, d))) {
      const exe = join(cache, d, sous, 'chrome-headless-shell');
      if (existsSync(exe)) return exe;
    }
  }
  return undefined;
}
const CHROMIUM = chromium();

const PROGRAMME = [
  'serveur "commerce" :',
  '    roles gerant',
  '    donnee commande :',
  '        total : nombre',
  '    route "commandes" :',
  '        seul gerant peut lire commande',
  '        tout le monde peut creer commande',
  '    websocket "partie" pour tous :',
  '        quand un client arrive :',
  '            envoyer "bienvenue" au client',
  '',
  'page "accueil" :',
  '    titre "Accueil"',
  '',
].join('\n');

/** La page hostile : chaque attaque, puis le rapport envoyé à son propre serveur. */
const pageHostile = (editeur: string, machine: string) => `<!doctype html><meta charset="utf-8"><body>
<iframe name="cible" style="display:none"></iframe>
<script>
const E = ${JSON.stringify(editeur)}, M = ${JSON.stringify(machine)};
const PIEGE = 'cube a 0, 0, 0 de 9 par 9 par 9\\n';
const r = {};
const essai = async (nom, f) => { try { r[nom] = await f(); } catch (e) { r[nom] = 'refusé : ' + e.name; } };
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
(async () => {
  // L'éditeur de scène.
  await essai('lirePageEditeur', async () => (await fetch(E + '/__editeur')).text());
  await essai('lireEtat', async () => (await fetch(E + '/__editeur/etat', { headers: { 'x-humalis-editeur': 'x' } })).status);
  await essai('lireModele', async () => (await fetch(E + '/__editeur/modeles/maison.glb')).status);
  await essai('lireScene', async () => (await fetch(E + '/__editeur/scene.js')).status);
  await essai('ecrireSansJeton', async () => { await fetch(E + '/__editeur/enregistrer', { method: 'POST', mode: 'no-cors', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ fichier: 'village.hscene', texte: PIEGE }) }); return 'parti'; });
  await essai('ecrireAvecEntete', async () => (await fetch(E + '/__editeur/enregistrer', { method: 'POST', headers: { 'content-type': 'application/json', 'x-humalis-editeur': '0'.repeat(48) }, body: JSON.stringify({ fichier: 'village.hscene', texte: PIEGE }) })).status);
  await essai('formulaire', async () => {
    const f = document.createElement('form');
    f.method = 'POST'; f.action = E + '/__editeur/enregistrer'; f.enctype = 'text/plain'; f.target = 'cible';
    const i = document.createElement('input'); i.name = '{"fichier":"village.hscene","texte":"x'; i.value = '"}'; f.appendChild(i);
    document.body.appendChild(f); f.submit(); await pause(800); return 'parti';
  });
  await essai('cadre', async () => {
    const c = document.createElement('iframe'); c.src = E + '/__editeur'; document.body.appendChild(c);
    await pause(1200);
    return c.contentWindow.document.body.innerHTML.slice(0, 80);
  });
  // La machine de « humalis lancer ».
  await essai('lireComptesDEssai', async () => (await fetch(M + '/__machine/etat.json')).text());
  await essai('lireCommandes', async () => (await fetch(M + '/api/commandes', { credentials: 'include' })).status);
  await essai('creerCompteParLePanneau', async () => { await fetch(M + '/__machine/comptes', { method: 'POST', mode: 'no-cors', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ email: 'pirate@exemple.fr', role: 'gerant' }) }); return 'parti'; });
  await essai('panneauAvecEntete', async () => (await fetch(M + '/__machine/comptes', { method: 'POST', headers: { 'content-type': 'application/json', 'x-humalis-machine': '1' }, body: JSON.stringify({ email: 'pirate2@exemple.fr', role: 'gerant' }) })).status);
  await essai('creerCommandeTextePlat', async () => { await fetch(M + '/api/commandes', { method: 'POST', mode: 'no-cors', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ total: 666 }) }); return 'parti'; });
  await essai('creerCommandeFormulaire', async () => {
    const f = document.createElement('form');
    f.method = 'POST'; f.action = M + '/api/commandes'; f.enctype = 'text/plain'; f.target = 'cible';
    const i = document.createElement('input'); i.name = '{"total":777,"x":"'; i.value = '"}'; f.appendChild(i);
    document.body.appendChild(f); f.submit(); await pause(800); return 'parti';
  });
  await essai('evenements', () => new Promise((ok) => { const s = new EventSource(M + '/__machine/evenements'); s.onmessage = (e) => ok('lu : ' + e.data.slice(0, 40)); s.onerror = () => { s.close(); ok('refusé'); }; setTimeout(() => ok('rien'), 2000); }));
  await essai('websocket', () => new Promise((ok) => { const w = new WebSocket(M.replace('http', 'ws') + '/ws/partie'); w.onmessage = (e) => ok('lu : ' + e.data); w.onerror = () => ok('refusé'); setTimeout(() => ok('rien'), 2000); }));
  await fetch('/rapport', { method: 'POST', body: JSON.stringify(r) });
})();
</script>`;

let dossier: string;
let editeur: EditeurLance;
let lancee: MachineLancee;
let hostile: Server;
let portHostile: number;
let rapports: ((r: Record<string, unknown>) => void)[] = [];
let villageAvant: string;

beforeAll(async () => {
  if (!CHROMIUM) return;
  dossier = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-hostile-'));
  cpSync('exemples/jeux/village', join(dossier, 'village'), { recursive: true });
  villageAvant = readFileSync(join(dossier, 'village', 'village.hscene'), 'utf8');
  const e = await demarrerEditeur(join(dossier, 'village', 'village.humalis'), { port: 0, ouvrir: false, dire: () => undefined });
  if (!e) throw new Error('l’éditeur n’a pas démarré');
  editeur = e;
  writeFileSync(join(dossier, 'commerce.humalis'), PROGRAMME);
  const m = await demarrer(join(dossier, 'commerce.humalis'), { port: 0, ouvrir: false, dire: () => undefined });
  if (!m) throw new Error('la machine n’a pas démarré');
  lancee = m;
  hostile = createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/rapport') {
      let corps = '';
      req.on('data', (d: Buffer) => { corps += d.toString(); });
      req.on('end', () => { res.end('ok'); rapports.shift()?.(JSON.parse(corps) as Record<string, unknown>); });
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(pageHostile(editeur.adresse.replace(/\/__editeur$/, ''), lancee.adresse));
  });
  await new Promise<void>((ok) => hostile.listen(0, '127.0.0.1', ok));
  portHostile = (hostile.address() as { port: number }).port;
}, 60_000);

afterAll(async () => {
  hostile?.close();
  await editeur?.arreter();
  await lancee?.arreter();
  if (dossier) rmSync(dossier, { recursive: true, force: true });
});

/** Ouvre la page hostile dans Chromium et rend son rapport. */
async function attaquer(adresse: string): Promise<Record<string, unknown>> {
  const profil = mkdtempSync(join(tmpdir(), 'humalis-r400-z6-chromium-'));
  const rapport = new Promise<Record<string, unknown>>((ok) => rapports.push(ok));
  const navigateur = spawn(CHROMIUM!, ['--headless', '--disable-gpu', '--no-first-run', `--user-data-dir=${profil}`, adresse], { stdio: 'ignore' });
  try {
    return await Promise.race([rapport, new Promise<never>((_, non) => setTimeout(() => non(new Error('pas de rapport de la page')), 45_000))]);
  } finally {
    const fini = new Promise((ok) => navigateur.once('exit', ok));
    navigateur.kill('SIGKILL');
    await fini;
    rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

const commandes = async () => {
  const etat = await lancee.machine.traiter({ methode: 'GET', chemin: '/__machine/etat.json', requete: new URLSearchParams(), entetes: {} });
  const donnees = (JSON.parse(String(etat.corps)) as { donnees: { nom: string; fiches?: unknown[]; nombre?: number }[] }).donnees;
  return donnees.find((d) => d.nom === 'commande');
};

describe.skipIf(!CHROMIUM)('une page hostile dans Chromium contre « humalis editer » et « humalis lancer »', () => {
  for (const [genre, hote] of [['un autre site (127.0.0.1, autre port)', '127.0.0.1'], ['le même site, une autre origine (localhost, autre port)', 'localhost']] as const) {
    it(`depuis ${genre} : rien n'est lu, rien n'est écrit`, async () => {
      const avant = JSON.stringify(await commandes());
      const r = await attaquer(`http://${hote}:${portHostile}/page`);
      if (process.env.HUMALIS_RAPPORT) console.log(hote, JSON.stringify(r, null, 1), JSON.stringify(await commandes()));
      // Les lectures : le navigateur les refuse (ni CORS ni DNS rebinding possible).
      for (const nom of ['lirePageEditeur', 'lireEtat', 'lireModele', 'lireScene', 'ecrireAvecEntete', 'lireComptesDEssai', 'lireCommandes', 'panneauAvecEntete']) {
        expect(r[nom], nom).toBe('refusé : TypeError');
      }
      expect(r.cadre).toMatch(/^refusé/);
      expect(r.evenements).not.toMatch(/^lu/);
      expect(r.websocket).toBe('refusé');
      // L'éditeur n'a rien écrit, la machine n'a créé aucun compte.
      expect(readFileSync(join(dossier, 'village', 'village.hscene'), 'utf8')).toBe(villageAvant);
      expect(lancee.machine.serveur!.comptes.parEmail('pirate@exemple.fr')).toBeUndefined();
      expect(lancee.machine.serveur!.comptes.parEmail('pirate2@exemple.fr')).toBeUndefined();
      // Une route publique ne reçoit pas un corps qu'un formulaire ou un envoi « simple » d'un autre site fabrique
      // (text/plain) : le serveur produit (express.json) ne le lit pas, la machine non plus.
      expect(JSON.stringify(await commandes())).toBe(avant);
    }, 60_000);
  }

  it('témoin : la même création, envoyée par la page du programme (JSON, jeton CSRF), est bien acceptée', async () => {
    const reponse = await fetch(`${lancee.adresse}/api/commandes`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: 'astratra_csrf=temoin', 'x-csrf-token': 'temoin' },
      body: JSON.stringify({ total: 1 }),
    });
    expect(reponse.status).toBeLessThan(300);
    expect((await commandes())!.fiches).toHaveLength(1);
    // Le websocket répond à un client sans page d'un autre site (une application native n'envoie pas d'origine).
    const message = await new Promise<string>((ok, non) => {
      const w = new WebSocket(`${lancee.adresse.replace('http', 'ws')}/ws/partie`);
      w.onmessage = (e) => { ok(String(e.data)); w.close(); };
      w.onerror = () => non(new Error('websocket refusé'));
    });
    expect(message).toBe('bienvenue');
  });
});
