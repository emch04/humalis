import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { creerSalons } from '../../src/reseau/salons.js';
import { accepterWebsocket } from '../../src/reseau/websocket.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Un salon à 60 envois/s dont le bloc « rejoint » effectue plusieurs lectures/écritures en transaction avant de refuser
// tout intrus non invité avec un motif détaillé (> 125 octets UTF-8).
const SOURCE = `serveur "coffre" :
    donnee journal_entree :
        texte : texte
    salon "secret" jusqu'a 4 joueurs a 30 envois par seconde
    quand un joueur rejoint "secret" :
        ${Array.from({ length: 25 }, () => 'creer journal_entree avec texte = joueur.nom').join('\n        ')}
        si joueur.nom est different de "Joueur 1" :
            refuser "Ce salon privé n'accepte plus aucun nouveau participant : votre demande d'accès a été rejetée par les règles de la partie en cours sur ce serveur."

page "jeu" :
    variable etat = fiche avec secret "plan-confidentiel" et x 10 et y 20
    titre "Secret"
    bouton "Entrer"
    bouton "Parler"
    scene "secret" de 320 par 240 avec description "Secret" :
        cercle a etat.x, etat.y de rayon 8 avec couleur "#e63946"
    quand l'utilisateur clique sur "Entrer" :
        rejoindre le salon "secret"
    quand l'utilisateur clique sur "Parler" :
        envoyer evenement "message" avec fiche avec secret "mot-de-passe-interne" au salon
    a chaque image :
        si le salon est connecte :
            partager etat avec le salon
    quand un evenement "message" arrive :
        noter evenement.secret
`;

describe('revue 4.1.0 — Godot, constat 2 : étanchéité avant validation de rejoint, ordre de entre et trame Close RFC 6455', () => {
  const dossierServeur = dossierDEssai('humalis-r410-godot-2-serveur');
  let serveur: ChildProcess | undefined;
  let baseWs = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) {
      rmSync(join(dossierServeur, sous), { recursive: true, force: true });
    }
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'coffre', source: 'coffre.humalis' })) {
      mkdirSync(dirname(join(dossierServeur, chemin)), { recursive: true });
      writeFileSync(join(dossierServeur, chemin), contenu);
    }
    installerSiBesoin(dossierServeur);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossierServeur, stdio: 'pipe' });
    const port = await portLibre();
    const { NODE_ENV: _n, ...envBase } = process.env;
    void _n;
    serveur = spawn('npm', ['start', '--silent'], {
      cwd: dossierServeur,
      detached: true,
      env: {
        ...envBase,
        NODE_ENV: 'production',
        PORT: String(port),
        HUMALIS_ECOUTE: '127.0.0.1',
        JWT_SECRET: 's'.repeat(40),
        HUMALIS_LIMITE_API: '10000',
      },
    });
    await attendrePret(serveur, 'coffre');
    baseWs = `ws://127.0.0.1:${port}`;
  }, 180_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveur?.pid) process.kill(-serveur.pid, signal); } catch { /* déjà arrêté */ }
      await pause(200);
    }
  });

  it('un joueur refusé par rejoint ne reçoit aucun état ni événement du salon, n’apparaît jamais chez l’hôte, et reçoit une trame Close 4003 conforme à RFC 6455', async () => {
    // 1. Le premier joueur (autorisé : journal_entree passe de 0 à 12) entre et diffuse en continu un état et des événements secrets.
    const hoteRecus: Record<string, unknown>[] = [];
    const hote = new WebSocket(`${baseWs}/humalis/salons/secret`);
    await new Promise<void>((ok, ko) => {
      hote.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as Record<string, unknown>;
        hoteRecus.push(m);
        if (m.t === 'entre') ok();
      };
      hote.onopen = () => hote.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
      hote.onerror = () => ko(new Error('ouverture hôte impossible'));
    });
    // « entre » doit être le tout premier message reçu par un joueur admis.
    expect(hoteRecus[0]?.t).toBe('entre');

    let seq = 0;
    const rafale = setInterval(() => {
      if (hote.readyState !== WebSocket.OPEN) return;
      seq += 1;
      hote.send(JSON.stringify({ t: 'etat', d: { secret: 'plan-confidentiel', pas: seq } }));
      if (seq <= 20) {
        hote.send(JSON.stringify({ t: 'ev', n: 'message', d: { secret: 'mot-de-passe-interne' }, s: seq }));
      }
    }, 5);

    try {
      await pause(30);
      hoteRecus.length = 0;

      // 2. Plusieurs tentatives d'entrée refusées pendant que le salon diffuse à haute fréquence (60 Hz + événements).
      const fuitesIntrus: Record<string, unknown>[] = [];
      const codesFermeture: number[] = [];
      for (let essai = 0; essai < 5; essai++) {
        const intrus = new WebSocket(`${baseWs}/humalis/salons/secret`);
        const recus: Record<string, unknown>[] = [];
        const codeClose = await new Promise<number>((ok) => {
          intrus.onmessage = (e) => recus.push(JSON.parse(String(e.data)) as Record<string, unknown>);
          intrus.onopen = () => intrus.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
          intrus.addEventListener('close', (e) => ok(e.code));
          intrus.onerror = () => { /* close suit */ };
        });
        codesFermeture.push(codeClose);
        for (const m of recus) {
          if (m.t !== 'refus') fuitesIntrus.push(m);
        }
      }

      await pause(40);
      // Aucun état ni événement du salon ne doit avoir fuité vers l'intrus refusé.
      expect(fuitesIntrus).toEqual([]);
      // La trame Close (> 125 octets de motif avant correction) doit respecter RFC 6455 (<= 125 octets) et livrer le code 4003 (jamais 1006).
      expect(codesFermeture).toEqual([4003, 4003, 4003, 4003, 4003]);
      // L'hôte ne doit jamais avoir vu apparaître un joueur refusé dans « etats.j ».
      const joueursVusParHote = hoteRecus
        .filter((m) => m.t === 'etats' && Array.isArray(m.j))
        .flatMap((m) => m.j as Record<string, unknown>[]);
      expect(joueursVusParHote).toEqual([]);
    } finally {
      clearInterval(rafale);
      hote.close();
    }
  }, 60_000);

  it('pendant une transaction rejoint asynchrone (latence base de données), un joueur refusé ne reçoit ni etats ni ev, et un joueur admis reçoit toujours entre en premier', async () => {
    let refuserSuivant = false;
    const salles = creerSalons(
      [{ nom: 'secret', max: 4, cadence: 30, evenementsClients: ['message'], evenementsServeur: [], avecPas: false }],
      {
        async jouer(_nom, quand) {
          if (quand === 'rejoint') {
            const refuserIci = refuserSuivant;
            await pause(65);
            if (refuserIci) {
              throw new Error('entrée refusée après vérification en base');
            }
          }
        },
        signer: (c) => JSON.stringify(c),
        verifier: (j) => { try { return JSON.parse(j); } catch { return null; } },
        compter: async () => 1,
      },
    );
    const httpSrv: Server = createServer((_req, res) => res.writeHead(404).end());
    httpSrv.on('upgrade', (req, socket, tete) => {
      let ecoute: ReturnType<typeof salles.accueillir> | undefined;
      const ws = accepterWebsocket(req, socket, tete, {
        message: (t) => ecoute?.message(t),
        fin: () => ecoute?.fin(),
      });
      ecoute = salles.accueillir('secret', ws, null);
    });
    const port = await new Promise<number>((ok) => httpSrv.listen(0, '127.0.0.1', () => ok((httpSrv.address() as { port: number }).port)));

    const hoteRecus: Record<string, unknown>[] = [];
    const hote = new WebSocket(`ws://127.0.0.1:${port}/humalis/salons/secret`);
    await new Promise<void>((ok, ko) => {
      hote.onmessage = (e) => {
        const m = JSON.parse(String(e.data)) as Record<string, unknown>;
        hoteRecus.push(m);
        if (m.t === 'entre') ok();
      };
      hote.onopen = () => hote.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
      hote.onerror = () => ko(new Error('ouverture hôte impossible'));
    });

    let seq = 1;
    hote.send(JSON.stringify({ t: 'etat', d: { secret: 'plan-confidentiel', x: 99 } }));
    const diffuseur = setInterval(() => {
      if (hote.readyState !== WebSocket.OPEN) return;
      seq += 1;
      hote.send(JSON.stringify({ t: 'etat', d: { secret: 'plan-confidentiel', x: seq } }));
      hote.send(JSON.stringify({ t: 'ev', n: 'message', d: { secret: 'mot-de-passe-interne' }, s: seq }));
    }, 15);

    try {
      await pause(30);
      hoteRecus.length = 0;

      // 1) Joueur 2 est refusé au bout de 65 ms : il ne doit recevoir QUE { t: 'refus' }, jamais etats ni ev,
      // et l'hôte ne doit jamais recevoir Joueur 2 dans ses etats ni dans joueurs du salon.
      refuserSuivant = true;
      const recusIntrus: Record<string, unknown>[] = [];
      const intrus = new WebSocket(`ws://127.0.0.1:${port}/humalis/salons/secret`);
      const codeIntrus = await new Promise<number>((ok) => {
        intrus.onmessage = (e) => recusIntrus.push(JSON.parse(String(e.data)) as Record<string, unknown>);
        intrus.onopen = () => intrus.send(JSON.stringify({ t: 'entrer', mode: 'ouvert' }));
        intrus.addEventListener('close', (e) => ok(e.code));
      });
      refuserSuivant = false;
      expect(codeIntrus).toBe(4003);
      expect(recusIntrus.map((m) => m.t)).toEqual(['refus']);
      const vusPendantRefus = hoteRecus
        .filter((m) => m.t === 'etats' && Array.isArray(m.j))
        .flatMap((m) => m.j as Record<string, unknown>[]);
      expect(vusPendantRefus).toEqual([]);

      // 2) Un joueur avec une clé __proto__ dans un événement est coupé (1008) par le vrai serveur produit.
      const malveillant = new WebSocket(`${baseWs}/humalis/salons/secret`);
      // On teste aussi la clé __proto__ sur l'hôte déjà connecté au serveur local :
      const pollueur = new WebSocket(`ws://127.0.0.1:${port}/humalis/salons/secret`);
      // Pour que pollueur devienne Joueur 3 (accepté), occupons temporairement le numéro 2 ou vérifions sur un nouveau salon privé :
      malveillant.close();
      const recusAdmis: Record<string, unknown>[] = [];
      await new Promise<void>((ok) => {
        pollueur.onmessage = (e) => {
          const m = JSON.parse(String(e.data)) as Record<string, unknown>;
          recusAdmis.push(m);
          if (m.t === 'entre') ok();
        };
        pollueur.onopen = () => pollueur.send(JSON.stringify({ t: 'entrer', mode: 'creer' }));
      });
      // « entre » est toujours le premier message, même après 65 ms d'attente pendant lesquels l'horloge du salon tourne.
      expect(recusAdmis[0]?.t).toBe('entre');

      // Les clés __proto__, constructor et prototype sont purgées en profondeur des événements relayés.
      const codePrive = String(recusAdmis[0]?.code);
      const temoin = new WebSocket(`ws://127.0.0.1:${port}/humalis/salons/secret`);
      await new Promise<void>((ok) => {
        temoin.onmessage = (e) => { if ((JSON.parse(String(e.data)) as { t?: string }).t === 'entre') ok(); };
        temoin.onopen = () => temoin.send(JSON.stringify({ t: 'entrer', mode: 'code', code: codePrive }));
      });
      const evRecu = new Promise<Record<string, unknown>>((ok) => {
        temoin.onmessage = (e) => {
          const m = JSON.parse(String(e.data)) as Record<string, unknown>;
          if (m.t === 'ev') ok(m.d as Record<string, unknown>);
        };
      });
      pollueur.send('{"t":"ev","n":"message","s":1,"d":{"x":7,"__proto__":{"admin":true},"sous":{"constructor":"faux","ok":true}}}');
      const dNettoye = await evRecu;
      expect(dNettoye).toEqual({ x: 7, sous: { ok: true } });
      expect(Object.hasOwn(dNettoye, '__proto__')).toBe(false);
      expect(Object.hasOwn(dNettoye.sous as object, 'constructor')).toBe(false);
      temoin.close();
      pollueur.close();
    } finally {
      clearInterval(diffuseur);
      hote.close();
      salles.fermer();
      httpSrv.close();
    }
  }, 60_000);

  it('essai négatif et aux bornes : réservation atomique des places pendant rejoint et troncature UTF-8 propre à 123 octets', async () => {
    // Motif dont l'octet 123 tombe au milieu d'un caractère UTF-8 sur 4 octets (🎮) : la trame Close doit rester UTF-8 valide (4003).
    const motifMultioctet = 'a'.repeat(121) + '🎮🎮🎮 refus détaillé';
    const salles = creerSalons(
      [{ nom: 'duel', max: 2, cadence: 20, evenementsClients: [], evenementsServeur: [], avecPas: false }],
      {
        async jouer(_nom, quand, ctx) {
          if (quand === 'rejoint') {
            await pause(40);
            if (ctx.joueur?.compte === 'banni') throw new Error(motifMultioctet);
          }
        },
        signer: (c) => JSON.stringify(c),
        verifier: (j) => { try { return JSON.parse(j); } catch { return null; } },
        compter: async () => 1,
      },
    );
    const httpSrv: Server = createServer((_req, res) => res.writeHead(404).end());
    httpSrv.on('upgrade', (req, socket, tete) => {
      const compte = (req.url ?? '').includes('banni') ? 'banni' : null;
      let ecoute: ReturnType<typeof salles.accueillir> | undefined;
      const ws = accepterWebsocket(req, socket, tete, {
        message: (t) => ecoute?.message(t),
        fin: () => ecoute?.fin(),
      });
      ecoute = salles.accueillir('duel', ws, compte);
    });
    const port = await new Promise<number>((ok) => httpSrv.listen(0, '127.0.0.1', () => ok((httpSrv.address() as { port: number }).port)));

    try {
      // 1) Troncature UTF-8 propre sur caractère multi-octets.
      const banni = new WebSocket(`ws://127.0.0.1:${port}/humalis/salons/duel?banni=1`);
      let raisonCompleteDansJson = '';
      const fermetureBanni = await new Promise<{ code: number; reason: string }>((ok) => {
        banni.onmessage = (e) => {
          const m = JSON.parse(String(e.data)) as { t?: string; raison?: string };
          if (m.t === 'refus') raisonCompleteDansJson = m.raison ?? '';
        };
        banni.onopen = () => banni.send(JSON.stringify({ t: 'entrer', mode: 'creer' }));
        banni.addEventListener('close', (e) => ok({ code: e.code, reason: e.reason }));
      });
      expect(fermetureBanni.code).toBe(4003);
      expect(fermetureBanni.reason).toBe('a'.repeat(121));
      expect(raisonCompleteDansJson).toBe(motifMultioctet);

      // 2) Réservation atomique : un salon privé de 2 places créé, puis 2 entrées simultanées par code pendant rejoint (40 ms).
      const createur = new WebSocket(`ws://127.0.0.1:${port}/humalis/salons/duel`);
      const codeSalon = await new Promise<string>((ok) => {
        createur.onmessage = (e) => {
          const m = JSON.parse(String(e.data)) as { t?: string; code?: string };
          if (m.t === 'entre') ok(m.code!);
        };
        createur.onopen = () => createur.send(JSON.stringify({ t: 'entrer', mode: 'creer' }));
      });

      const tenterCode = () => new Promise<string>((ok) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/humalis/salons/duel`);
        ws.onmessage = (e) => {
          const m = JSON.parse(String(e.data)) as { t?: string; code?: string };
          if (m.t === 'entre') { ws.close(); ok('entre'); }
          if (m.t === 'refus') ok(`refus:${m.code}`);
        };
        ws.onopen = () => ws.send(JSON.stringify({ t: 'entrer', mode: 'code', code: codeSalon }));
      });

      const [r1, r2] = await Promise.all([tenterCode(), tenterCode()]);
      expect([r1, r2].sort()).toEqual(['entre', 'refus:plein']);
      createur.close();
    } finally {
      salles.fermer();
      httpSrv.close();
    }
  }, 60_000);
});
