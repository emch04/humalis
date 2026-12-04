import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { Duplex } from 'node:stream';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

/**
 * R400-Z2-2 : bombe de fragments WebSocket de continuation (opcode 0x0) vides ou minuscules. La limite de 64 Kio ne
 * compte que les octets utiles (`taille += donnees.length`) : des milliers de trames de continuation de 0 octet (6 octets
 * chacune) laissent `taille === 0` tout en empilant des milliers de Buffer dans `morceaux[]` sans déclencher aucune limite.
 */
const SOURCE = `serveur "jeu" :
    donnee note :
        texte : texte
    route "notes" :
        tout le monde peut lire note
    websocket "echo" pour tous :
        quand un message arrive :
            envoyer "lu:{message.texte}" au client
    salon "arene" jusqu'a 4 joueurs a 20 envois par seconde

page "accueil" :
    titre "Accueil"
`;

function trameClient(code: number, contenu: Buffer | string, finale = true): Buffer {
  const donnees = Buffer.isBuffer(contenu) ? contenu : Buffer.from(contenu, 'utf8');
  const cle = Buffer.from([0xaa, 0xbb, 0xcc, 0xdd]);
  const n = donnees.length;
  const entete = n < 126
    ? Buffer.from([(finale ? 0x80 : 0) | code, 0x80 | n])
    : Buffer.from([(finale ? 0x80 : 0) | code, 0x80 | 126, (n >> 8) & 0xff, n & 0xff]);
  const masquees = Buffer.alloc(n);
  for (let i = 0; i < n; i++) masquees[i] = donnees[i]! ^ cle[i & 3]!;
  return Buffer.concat([entete, cle, masquees]);
}

function ouvrirBrut(baseHttp: string, chemin: string): Promise<{ socket: Duplex; recus: Buffer[] }> {
  return new Promise((ok, echec) => {
    const req = request(baseHttp + chemin, {
      headers: {
        connection: 'Upgrade',
        upgrade: 'websocket',
        'sec-websocket-version': '13',
        'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==',
      },
    });
    req.on('upgrade', (_res, socket, tete) => {
      const recus: Buffer[] = tete.length ? [Buffer.from(tete)] : [];
      socket.on('data', (m: Buffer) => recus.push(Buffer.from(m)));
      socket.on('error', () => undefined);
      ok({ socket, recus });
    });
    req.on('error', echec);
    req.end();
  });
}

function tramesServeur(morceaux: Buffer[]): { code: number; donnees: Buffer }[] {
  const tout = Buffer.concat(morceaux);
  const liste: { code: number; donnees: Buffer }[] = [];
  let p = 0;
  while (p + 2 <= tout.length) {
    const code = tout[p]! & 0x0f;
    let n = tout[p + 1]! & 0x7f;
    let d = p + 2;
    if (n === 126) {
      if (p + 4 > tout.length) break;
      n = tout.readUInt16BE(p + 2);
      d = p + 4;
    }
    if (d + n > tout.length) break;
    liste.push({ code, donnees: tout.subarray(d, d + n) });
    p = d + n;
  }
  return liste;
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('R400-Z2-2 — refus des rafales de fragments WebSocket vides ou excessifs (production)', () => {
  const dossier = dossierDEssai('humalis-r400-z2-2');
  let serveur: ChildProcess | undefined;
  let base = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'jeu', source: 'jeu.humalis' })) {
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
    await attendrePret(serveur, 'jeu');
    base = `http://127.0.0.1:${port}`;
  }, 120_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveur?.pid) process.kill(-serveur.pid, signal); } catch { /* déjà arrêté */ }
      await pause(250);
    }
  });

  it('coupe une connexion qui empile des milliers de trames de continuation vides (0 octet) sur un salon ou un websocket', async () => {
    for (const [chemin, chargeFinale] of [
      ['/humalis/salons/arene', JSON.stringify({ t: 'entrer', mode: 'creer' })],
      ['/ws/echo', 'bonjour'],
    ] as const) {
      const { socket, recus } = await ouvrirBrut(base, chemin);
      const debut = trameClient(0x1, '', false);
      const vide = trameClient(0x0, '', false);
      const fin = trameClient(0x0, chargeFinale, true);
      socket.write(Buffer.concat([debut, ...Array.from({ length: 2000 }, () => vide), fin]));
      await pause(150);
      socket.destroy();

      const trames = tramesServeur(recus);
      const fermeture = trames.find((t) => t.code === 0x8);
      expect(fermeture, `fermeture attendue sur ${chemin}`).toBeDefined();
      const codeFermeture = fermeture && fermeture.donnees.length >= 2 ? fermeture.donnees.readUInt16BE(0) : 0;
      expect([1002, 1009]).toContain(codeFermeture);
      // Aucun message applicatif (« entre » ni « lu:bonjour ») ne doit avoir été accepté.
      expect(trames.filter((t) => t.code === 0x1)).toEqual([]);
    }
  });

  it('coupe aussi un message découpé en des milliers de fragments d’un seul octet', async () => {
    const { socket, recus } = await ouvrirBrut(base, '/ws/echo');
    const unOctet = trameClient(0x0, 'a', false);
    socket.write(Buffer.concat([trameClient(0x1, 'a', false), ...Array.from({ length: 1500 }, () => unOctet), trameClient(0x0, 'z', true)]));
    await pause(150);
    socket.destroy();

    const trames = tramesServeur(recus);
    expect(trames.some((t) => t.code === 0x8)).toBe(true);
    expect(trames.filter((t) => t.code === 0x1)).toEqual([]);
  });

  it('accepte toujours un message légitime découpé en quelques fragments UTF-8', async () => {
    const { socket, recus } = await ouvrirBrut(base, '/ws/echo');
    const mot = Buffer.from('été-humalis', 'utf8');
    socket.write(Buffer.concat([
      trameClient(0x1, mot.subarray(0, 3), false),
      trameClient(0x0, mot.subarray(3, 7), false),
      trameClient(0x0, mot.subarray(7), true),
    ]));
    await pause(100);
    socket.destroy();

    const textes = tramesServeur(recus).filter((t) => t.code === 0x1).map((t) => t.donnees.toString('utf8'));
    expect(textes).toEqual(['lu:été-humalis']);
  });

  it('accepte 128 fragments exactement et coupe dès le 129e fragment', async () => {
    const ok = await ouvrirBrut(base, '/ws/echo');
    ok.socket.write(Buffer.concat([
      trameClient(0x1, 'd', false),
      ...Array.from({ length: 126 }, () => trameClient(0x0, 'x', false)),
      trameClient(0x0, 'f', true),
    ]));
    await pause(100);
    ok.socket.destroy();
    expect(tramesServeur(ok.recus).filter((t) => t.code === 0x1).map((t) => t.donnees.toString('utf8'))).toEqual([`lu:d${'x'.repeat(126)}f`]);

    const trop = await ouvrirBrut(base, '/ws/echo');
    trop.socket.write(Buffer.concat([
      trameClient(0x1, 'd', false),
      ...Array.from({ length: 127 }, () => trameClient(0x0, 'x', false)),
      trameClient(0x0, 'f', true),
    ]));
    await pause(100);
    trop.socket.destroy();
    const fermeture = tramesServeur(trop.recus).find((t) => t.code === 0x8);
    expect(fermeture?.donnees.readUInt16BE(0)).toBe(1009);
  });
});
