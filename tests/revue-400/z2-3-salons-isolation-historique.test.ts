import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

/**
 * R400-Z2-3 : isolation et intégrité des salons multijoueurs sur un serveur produit lancé par « npm start » :
 * 1) un joueur qui rejoint un salon puis rejoue aussitôt son jeton avec `reprise: { jeton, recu: 0 }` ne doit jamais
 *    recevoir les événements de l'anneau antérieurs à son arrivée ;
 * 2) un événement intercepté par le serveur dans un salon (« match ») ne doit pas pouvoir être diffusé brut sans
 *    contrôle serveur entre clients d'un autre salon (« hall ») ;
 * 3) un client ne peut pas injecter un faux champ `compte` (ni `__proto__`) dans la fiche d'état `d` vue par les autres.
 */
const SOURCE = `serveur "stade" :
    donnee score :
        points : nombre
    route "scores" :
        tout le monde peut lire score
    salon "hall" jusqu'a 6 joueurs a 20 envois par seconde
    salon "match" jusqu'a 6 joueurs a 20 envois par seconde
    quand un evenement "but" arrive dans "match" :
        si evenement.points est superieur a 3 :
            refuser "points impossibles"
        creer score avec points = evenement.points
        envoyer evenement "but-valide" avec fiche avec points evenement.points au salon

page "accueil" :
    variable moi = fiche avec x 0 et y 0
    variable info = ""
    titre "Stade"
    texte "{info}"
    bouton "Hall"
    bouton "Match"
    quand l'utilisateur clique sur "Hall" :
        rejoindre le salon "hall"
        partager moi avec le salon
        envoyer evenement "salut" avec fiche avec message "bonjour" au salon
    quand l'utilisateur clique sur "Match" :
        rejoindre le salon "match"
        envoyer evenement "but" avec fiche avec points 2 au salon
    quand un evenement "salut" arrive :
        changer info par evenement.message
    quand un evenement "but-valide" arrive :
        changer info par "{evenement.points}"
`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface ClientSalon {
  ws: WebSocket;
  recus: Record<string, unknown>[];
  ferme: Promise<number>;
  envoyer(m: unknown): void;
  attendre(test: (m: Record<string, unknown>) => boolean, delai?: number): Promise<Record<string, unknown> | undefined>;
}

function connecterSalon(wsBase: string, nom: string): Promise<ClientSalon> {
  return new Promise((ok, ko) => {
    const ws = new WebSocket(`${wsBase}/humalis/salons/${nom}`);
    const recus: Record<string, unknown>[] = [];
    const ferme = new Promise<number>((r) => ws.addEventListener('close', (e) => r(e.code)));
    const client: ClientSalon = {
      ws,
      recus,
      ferme,
      envoyer: (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
      attendre: async (test, delai = 2500) => {
        const fin = Date.now() + delai;
        while (Date.now() < fin) {
          const trouve = recus.find(test);
          if (trouve) return trouve;
          await pause(15);
        }
        return undefined;
      },
    };
    ws.onmessage = (e) => recus.push(JSON.parse(String(e.data)));
    ws.onopen = () => ok(client);
    ws.onerror = () => ko(new Error('connexion refusée'));
  });
}

describe('R400-Z2-3 — isolation de l’historique, des événements serveur et de l’état dans les salons (production)', () => {
  const dossier = dossierDEssai('humalis-r400-z2-3');
  let serveur: ChildProcess | undefined;
  let wsBase = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'stade', source: 'stade.humalis' })) {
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
      env: { ...envBase, NODE_ENV: 'production', PORT: String(port), HUMALIS_ECOUTE: '127.0.0.1', JWT_SECRET: 's'.repeat(40), HUMALIS_LIMITE_API: '100000' },
    });
    await attendrePret(serveur, 'stade');
    wsBase = `ws://127.0.0.1:${port}`;
  }, 120_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveur?.pid) process.kill(-serveur.pid, signal); } catch { /* déjà arrêté */ }
      await pause(250);
    }
  });

  it('une reprise avec recu: 0 (ou négatif) ne livre jamais les événements envoyés avant l’arrivée du joueur', async () => {
    const a = await connecterSalon(wsBase, 'hall');
    a.envoyer({ t: 'entrer', mode: 'creer' });
    const entreeA = (await a.attendre((m) => m.t === 'entre'))!;
    const b = await connecterSalon(wsBase, 'hall');
    b.envoyer({ t: 'entrer', mode: 'code', code: entreeA.code });
    await b.attendre((m) => m.t === 'entre');

    // A et B échangent un secret avant que C ne rejoigne le salon.
    a.envoyer({ t: 'ev', n: 'salut', d: { message: 'secret-avant-entree-de-c' }, s: 1 });
    expect(await b.attendre((m) => m.t === 'ev' && (m.d as { message?: string })?.message === 'secret-avant-entree-de-c')).toBeDefined();

    // C rejoint ensuite : il ne doit pas pouvoir lire ce qui a précédé son entrée, même en rejouant reprise avec recu: 0 ou -100.
    const c = await connecterSalon(wsBase, 'hall');
    c.envoyer({ t: 'entrer', mode: 'code', code: entreeA.code });
    const entreeC = (await c.attendre((m) => m.t === 'entre'))!;
    c.ws.close();
    await pause(50);

    for (const recuChoisi of [0, -100]) {
      const cReprise = await connecterSalon(wsBase, 'hall');
      cReprise.envoyer({ t: 'entrer', reprise: { jeton: entreeC.jeton, recu: recuChoisi } });
      await cReprise.attendre((m) => m.t === 'entre');
      // Un événement envoyé APRÈS l'entrée de C doit en revanche être rattrapé normalement.
      a.envoyer({ t: 'ev', n: 'salut', d: { message: `apres-c-${recuChoisi}` }, s: recuChoisi === 0 ? 2 : 3 });
      expect(await cReprise.attendre((m) => m.t === 'ev' && (m.d as { message?: string })?.message === `apres-c-${recuChoisi}`)).toBeDefined();
      const secretsLus = cReprise.recus.filter((m) => m.t === 'ev' && (m.d as { message?: string })?.message === 'secret-avant-entree-de-c');
      expect(secretsLus).toEqual([]);
      cReprise.ws.close();
      await pause(40);
    }

    a.ws.close();
    b.ws.close();
  });

  it('un événement validé par le serveur dans « match » est refusé (jamais diffusé brut) dans « hall »', async () => {
    const x = await connecterSalon(wsBase, 'hall');
    x.envoyer({ t: 'entrer', mode: 'creer' });
    const entreeX = (await x.attendre((m) => m.t === 'entre'))!;
    const y = await connecterSalon(wsBase, 'hall');
    y.envoyer({ t: 'entrer', mode: 'code', code: entreeX.code });
    await y.attendre((m) => m.t === 'entre');

    x.envoyer({ t: 'ev', n: 'but', d: { points: 9999 }, s: 1 });
    const codeX = await Promise.race([x.ferme, pause(2000).then(() => 0)]);
    expect(codeX).toBe(1008);
    await pause(100);
    expect(y.recus.filter((m) => m.t === 'ev' && m.n === 'but')).toEqual([]);
    y.ws.close();

    // Témoin dans « match » : un but valide (points <= 3) passe par le bloc serveur et émet « but-valide ».
    const m1 = await connecterSalon(wsBase, 'match');
    m1.envoyer({ t: 'entrer', mode: 'creer' });
    const entreeM1 = (await m1.attendre((m) => m.t === 'entre'))!;
    const m2 = await connecterSalon(wsBase, 'match');
    m2.envoyer({ t: 'entrer', mode: 'code', code: entreeM1.code });
    await m2.attendre((m) => m.t === 'entre');
    m1.envoyer({ t: 'ev', n: 'but', d: { points: 2 }, s: 1 });
    expect(await m2.attendre((m) => m.t === 'ev' && m.n === 'but-valide')).toBeDefined();
    m1.ws.close();
    m2.ws.close();
  });

  it('un joueur ne peut pas injecter « compte » ni « __proto__ » dans l’état partagé reçu par les autres joueurs', async () => {
    const a = await connecterSalon(wsBase, 'hall');
    a.envoyer({ t: 'entrer', mode: 'creer' });
    const entreeA = (await a.attendre((m) => m.t === 'entre'))!;
    const b = await connecterSalon(wsBase, 'hall');
    b.envoyer({ t: 'entrer', mode: 'code', code: entreeA.code });
    await b.attendre((m) => m.t === 'entre');

    a.envoyer('{"t":"etat","d":{"x":12,"y":34,"compte":"compte-admin-usurpe","id":"faux-id","__proto__":{"pollue":true},"constructor":"faux"}}');
    const etats = await b.attendre((m) => m.t === 'etats' && ((m.j as { d?: { x?: number } }[]) ?? []).some((j) => j.d?.x === 12));
    expect(etats).toBeDefined();
    const ficheA = (etats!.j as { id: string; d: Record<string, unknown> }[]).find((j) => j.id === entreeA.id)!;
    expect(ficheA.d).toEqual({ x: 12, y: 34 });
    expect(Object.hasOwn(ficheA.d, 'compte')).toBe(false);
    expect(Object.hasOwn(ficheA.d, '__proto__')).toBe(false);
    expect(Object.hasOwn(ficheA.d, 'constructor')).toBe(false);

    a.ws.close();
    b.ws.close();
  });
});
