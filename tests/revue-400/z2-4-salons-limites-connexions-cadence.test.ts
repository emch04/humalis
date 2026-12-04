import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

/**
 * R400-Z2-4 : limites de connexions et de cadence des salons multijoueurs en production (« npm start ») :
 * 1) HUMALIS_WEBSOCKET_MAX plafonne aussi le nombre de connexions ouvertes vers /humalis/salons/<nom> (503 au-delà) ;
 * 2) la limite de cadence d'un joueur (30 événements/s, 6 × cadence états/s) suit le joueur (`j.id`) et non la seule
 *    connexion TCP : se reconnecter en boucle avec `reprise` ne permet pas d'envoyer 60 événements par seconde ni de
 *    répéter la reprise en rafale.
 */
const SOURCE = `serveur "arene" :
    donnee trace :
        texte : texte
    route "traces" :
        tout le monde peut lire trace
    websocket "echo" pour tous :
        quand un message arrive :
            envoyer message.texte au client
    salon "combat" jusqu'a 8 joueurs a 10 envois par seconde

page "accueil" :
    variable info = ""
    titre "Combat"
    texte "{info}"
    bouton "Entrer"
    quand l'utilisateur clique sur "Entrer" :
        rejoindre le salon "combat"
        envoyer evenement "coup" avec fiche avec force 1 au salon
    quand un evenement "coup" arrive :
        changer info par "{evenement.force}"
`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

function statutUpgrade(baseHttp: string, chemin: string): Promise<number> {
  return new Promise((ok) => {
    const req = request(baseHttp + chemin, {
      headers: {
        connection: 'Upgrade',
        upgrade: 'websocket',
        'sec-websocket-version': '13',
        'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==',
      },
    });
    req.on('upgrade', (_res, socket) => { socket.destroy(); ok(101); });
    req.on('response', (res) => { res.resume(); ok(res.statusCode ?? 0); });
    req.on('error', () => ok(0));
    req.end();
  });
}

describe('R400-Z2-4 — plafond de connexions WebSocket et limite de cadence par joueur sur les salons (production)', () => {
  const dossier = dossierDEssai('humalis-r400-z2-4');
  let serveur: ChildProcess | undefined;
  let baseHttp = '';
  let baseWs = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'arene', source: 'arene.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossier, stdio: 'pipe' });
    const port = await portLibre();
    const { NODE_ENV: _retire, ...envBase } = process.env;
    void _retire;
    serveur = spawn('npm', ['start', '--silent'], {
      cwd: dossier,
      detached: true,
      env: {
        ...envBase,
        NODE_ENV: 'production',
        PORT: String(port),
        HUMALIS_ECOUTE: '127.0.0.1',
        JWT_SECRET: 's'.repeat(40),
        HUMALIS_LIMITE_API: '100000',
        HUMALIS_WEBSOCKET_MAX: '4',
      },
    });
    await attendrePret(serveur, 'arene');
    baseHttp = `http://127.0.0.1:${port}`;
    baseWs = `ws://127.0.0.1:${port}`;
  }, 120_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveur?.pid) process.kill(-serveur.pid, signal); } catch { /* déjà arrêté */ }
      await pause(250);
    }
  });

  it('HUMALIS_WEBSOCKET_MAX plafonne aussi les connexions ouvertes aux salons (503 au-delà)', async () => {
    const ouvertes: WebSocket[] = [];
    for (let i = 0; i < 4; i++) {
      const ws = new WebSocket(`${baseWs}/humalis/salons/combat`);
      await new Promise<void>((ok, ko) => { ws.onopen = () => ok(); ws.onerror = () => ko(new Error('refus inattendu')); });
      ouvertes.push(ws);
    }
    // La 5e connexion simultanée au salon doit être refusée avec 503, comme sur /ws/echo.
    expect(await statutUpgrade(baseHttp, '/humalis/salons/combat')).toBe(503);
    for (const ws of ouvertes) ws.close();
    await pause(120);
    expect(await statutUpgrade(baseHttp, '/humalis/salons/combat')).toBe(101);
  });

  it('reprendre sa place sur une nouvelle connexion ne réinitialise pas le compteur de 30 événements par seconde', async () => {
    const ouvrir = () => new Promise<{ ws: WebSocket; recus: Record<string, unknown>[]; ferme: Promise<number> }>((ok, ko) => {
      const ws = new WebSocket(`${baseWs}/humalis/salons/combat`);
      const recus: Record<string, unknown>[] = [];
      const ferme = new Promise<number>((r) => ws.addEventListener('close', (e) => r(e.code)));
      ws.onmessage = (e) => recus.push(JSON.parse(String(e.data)));
      ws.onopen = () => ok({ ws, recus, ferme });
      ws.onerror = () => ko(new Error('ouverture impossible'));
    });

    const a1 = await ouvrir();
    a1.ws.send(JSON.stringify({ t: 'entrer', mode: 'creer' }));
    while (!a1.recus.some((m) => m.t === 'entre')) await pause(10);
    const entreeA = a1.recus.find((m) => m.t === 'entre') as { code: string; jeton: string };

    const b = await ouvrir();
    b.ws.send(JSON.stringify({ t: 'entrer', mode: 'code', code: entreeA.code }));
    while (!b.recus.some((m) => m.t === 'entre')) await pause(10);

    // 25 événements sur la première connexion, puis reprise immédiate et 15 de plus dans la même seconde (total 40 > 30).
    for (let s = 1; s <= 25; s++) {
      a1.ws.send(JSON.stringify({ t: 'ev', n: 'coup', d: { remplissage: 'x'.repeat(2000) }, s }));
    }
    await pause(40);
    a1.ws.close();

    const a2 = await ouvrir();
    a2.ws.send(JSON.stringify({ t: 'entrer', reprise: { jeton: entreeA.jeton, recu: 0 } }));
    while (!a2.recus.some((m) => m.t === 'entre')) await pause(10);
    for (let s = 26; s <= 40; s++) {
      a2.ws.send(JSON.stringify({ t: 'ev', n: 'coup', d: { remplissage: 'x'.repeat(2000) }, s }));
    }
    const codeFermeture = await Promise.race([a2.ferme, pause(1500).then(() => 0)]);
    expect(codeFermeture).toBe(1008);
    expect(b.recus.filter((m) => m.t === 'ev' && m.n === 'coup').length).toBeLessThanOrEqual(30);

    a2.ws.close();
    b.ws.close();
  });

  it('coupe (1008) un joueur qui répète la reprise plus de 5 fois dans la même seconde', async () => {
    await pause(200);
    const ouvrir = () => new Promise<{ ws: WebSocket; recus: Record<string, unknown>[]; ferme: Promise<number> }>((ok, ko) => {
      const ws = new WebSocket(`${baseWs}/humalis/salons/combat`);
      const recus: Record<string, unknown>[] = [];
      const ferme = new Promise<number>((r) => ws.addEventListener('close', (e) => r(e.code)));
      ws.onmessage = (e) => recus.push(JSON.parse(String(e.data)));
      ws.onopen = () => ok({ ws, recus, ferme });
      ws.onerror = () => ko(new Error('ouverture impossible'));
    });

    const initial = await ouvrir();
    initial.ws.send(JSON.stringify({ t: 'entrer', mode: 'creer' }));
    while (!initial.recus.some((m) => m.t === 'entre')) await pause(10);
    const { jeton } = initial.recus.find((m) => m.t === 'entre') as { jeton: string };
    initial.ws.close();
    await pause(30);

    let dernierCode = 0;
    for (let i = 0; i < 6; i++) {
      const c = await ouvrir();
      c.ws.send(JSON.stringify({ t: 'entrer', reprise: { jeton, recu: 0 } }));
      if (i < 5) {
        while (!c.recus.some((m) => m.t === 'entre')) await pause(5);
        c.ws.close();
        await pause(15);
      } else {
        dernierCode = await Promise.race([c.ferme, pause(1500).then(() => 0)]);
        c.ws.close();
      }
    }
    expect(dernierCode).toBe(1008);
  });
});
