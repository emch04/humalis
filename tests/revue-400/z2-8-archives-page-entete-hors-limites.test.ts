import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import * as zlib from 'node:zlib';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { fabriquerZip, imageDEssai } from '../aide-archives.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portsLibres } from '../aide-ports.js';

/**
 * R400-Z2-8 : lecture d'une page d'archive (`GET /:id/<champ>/pages/:n`) dont l'en-tête local ZIP ment sur la longueur
 * du nom, du champ extra, des drapeaux ou de la méthode :
 * - si `debut + compresse` dépasse la fin de l'archive : sur S3 cela provoquait une erreur 500 (statut S3 416), et sur
 *   disque un 200 OK tronqué suivi d'une destruction brutale de la socket ;
 * - si `longueurExtra` décale `debut` dans une autre entrée ou dans le répertoire central du ZIP : le serveur lisait et
 *   servait les octets d'une autre entrée de l'archive !
 */
const SOURCE = `serveur "lecteur" :
    donnee album par compte :
        titre : texte
        fichier : fichier accepte ".cbz" avec maximum 2 Mo
    route "albums" :
        connecte peut lire et creer album

page "accueil" :
    titre "Albums"
`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MOT_DE_PASSE = 'Essai-Solide-2026!';

describe('R400-Z2-8 — servirPage refuse proprement (404) un en-tête local ZIP hors limites ou incohérent (disque et S3)', () => {
  const dossier = dossierDEssai('humalis-r400-z2-8');
  const enfants: ChildProcess[] = [];
  let fauxS3: Server | undefined;
  let dossierDisque = '';
  let baseDisque = '';
  let baseS3 = '';
  let jetonDisque = '';
  let jetonS3 = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'lecteur', source: 'lecteur.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossier, stdio: 'pipe' });

    dossierDisque = mkdtempSync(join(tmpdir(), 'humalis-z2-8-disque-'));
    const objets = new Map<string, Buffer>();
    fauxS3 = createServer((req, res) => {
      const morceaux: Buffer[] = [];
      req.on('data', (m: Buffer) => morceaux.push(m));
      req.on('end', () => {
        if (req.method === 'PUT') { objets.set(req.url ?? '', Buffer.concat(morceaux)); res.writeHead(200).end(); return; }
        if (req.method === 'DELETE') { objets.delete(req.url ?? ''); res.writeHead(204).end(); return; }
        const objet = objets.get(req.url ?? '');
        if (!objet) { res.writeHead(404).end(); return; }
        const plage = /^bytes=(\d+)-(\d+)$/.exec(String(req.headers.range ?? ''));
        if (plage) {
          const debut = Number(plage[1]);
          const fin = Number(plage[2]);
          if (debut >= objet.length || debut > fin) {
            res.writeHead(416, { 'content-range': `bytes */${objet.length}` }).end();
            return;
          }
          const tranche = objet.subarray(debut, Math.min(fin + 1, objet.length));
          res.writeHead(206, { 'content-length': tranche.length }).end(tranche);
          return;
        }
        res.writeHead(200, { 'content-length': objet.length }).end(objet);
      });
    });
    await new Promise<void>((ok) => fauxS3!.listen(0, '127.0.0.1', () => ok()));
    const portS3Mock = (fauxS3.address() as { port: number }).port;

    const [pDisque, pS3] = await portsLibres(2);
    const { NODE_ENV: _retire, ...envBase } = process.env;
    void _retire;
    const commun = {
      ...envBase,
      NODE_ENV: 'production',
      HUMALIS_ECOUTE: '127.0.0.1',
      JWT_SECRET: 's'.repeat(40),
      HUMALIS_ADMIN_EMAIL: 'admin@essai.test',
      HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
      HUMALIS_LIMITE_API: '100000',
    };
    const sDisque = spawn('npm', ['start', '--silent'], { cwd: dossier, detached: true, env: { ...commun, PORT: String(pDisque), HUMALIS_STOCKAGE: dossierDisque } });
    const sS3 = spawn('npm', ['start', '--silent'], {
      cwd: dossier,
      detached: true,
      env: { ...commun, PORT: String(pS3), HUMALIS_STOCKAGE: 's3://seau-essai', HUMALIS_S3_POINT: `http://127.0.0.1:${portS3Mock}`, HUMALIS_S3_CLE: 'cle', HUMALIS_S3_SECRET: 'secret' },
    });
    enfants.push(sDisque, sS3);
    await Promise.all([attendrePret(sDisque, 'disque'), attendrePret(sS3, 's3')]);
    baseDisque = `http://127.0.0.1:${pDisque}`;
    baseS3 = `http://127.0.0.1:${pS3}`;

    const connecter = async (base: string) =>
      ((await (await fetch(`${base}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'admin@essai.test', password: MOT_DE_PASSE }),
      })).json()) as { data: { token: string } }).data.token;
    jetonDisque = await connecter(baseDisque);
    jetonS3 = await connecter(baseS3);
  }, 150_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      for (const e of enfants) {
        try { if (e.pid) process.kill(-e.pid, signal); } catch { /* déjà arrêté */ }
      }
      await pause(250);
    }
    fauxS3?.close();
    if (dossierDisque) rmSync(dossierDisque, { recursive: true, force: true });
  });

  const deposer = async (base: string, jeton: string, octets: Buffer): Promise<string> => {
    const f = new FormData();
    f.append('titre', 'Essai');
    f.append('fichier', new Blob([octets]), 'piege.cbz');
    const r = await fetch(`${base}/api/albums`, { method: 'POST', headers: { authorization: `Bearer ${jeton}` }, body: f });
    expect(r.status).toBe(201);
    const corps = (await r.json()) as { fichier: { adresse: string; pages: number } };
    expect(corps.fichier.pages).toBe(1);
    return corps.fichier.adresse;
  };

  it('renvoie 404 (jamais 500 sur S3 ni 200 tronqué sur disque) quand longueurExtra pousse debut hors du fichier', async () => {
    const cbz = Buffer.from(fabriquerZip([{ nom: '1.png', octets: imageDEssai('1.png', 32), methode: 0 }], zlib));
    // Dans l'en-tête local à l'offset 0 : longueurNom = 65535, longueurExtra = 65535 → debut = 131100 > cbz.length.
    cbz.writeUInt16LE(0xffff, 26);
    cbz.writeUInt16LE(0xffff, 28);

    for (const [nom, base, jeton] of [['s3', baseS3, jetonS3], ['disque', baseDisque, jetonDisque]] as const) {
      const adresse = await deposer(base, jeton, cbz);
      const r = await fetch(`${base}${adresse}/pages/1`, { headers: { authorization: `Bearer ${jeton}` } });
      expect(r.status, nom).toBe(404);
    }
  });

  it('ne lit jamais les octets d’une autre entrée ou du répertoire central quand longueurExtra décale debut dans l’archive', async () => {
    const image = Buffer.alloc(24, 0x2b);
    const secret = Buffer.from('SECRET-INTERNE-ARCHIVE!!', 'utf8'); // 24 octets aussi
    const cbz = Buffer.from(fabriquerZip([
      { nom: '1.png', octets: image, methode: 0 },
      { nom: 'secret.txt', octets: secret, methode: 0 },
    ], zlib));
    // L'entrée 0 (« 1.png ») est à l'offset 0 : nom = 5 octets, extraLocal = 8 octets, données = 24 octets.
    // L'entrée 1 (« secret.txt ») commence à l'offset 30 + 5 + 8 + 24 = 67 ; ses données commencent à 67 + 30 + 10 + 8 = 115.
    // En réglant longueurExtra de l'entrée 0 à 115 - 30 - 5 = 80, `debut` de « 1.png » tombe pile sur les octets de `secret.txt` !
    cbz.writeUInt16LE(80, 28);

    for (const [nom, base, jeton] of [['disque', baseDisque, jetonDisque], ['s3', baseS3, jetonS3]] as const) {
      const adresse = await deposer(base, jeton, cbz);
      const r = await fetch(`${base}${adresse}/pages/1`, { headers: { authorization: `Bearer ${jeton}` } });
      const texte = Buffer.from(await r.arrayBuffer()).toString('utf8');
      expect(texte, nom).not.toContain('SECRET-INTERNE-ARCHIVE');
      expect(r.status, nom).toBe(404);
    }
  });

  it('refuse (404) un en-tête local dont les drapeaux ou la méthode contredisent le répertoire central', async () => {
    const cbzMethode = Buffer.from(fabriquerZip([{ nom: '1.png', octets: imageDEssai('1.png', 32), methode: 0 }], zlib));
    cbzMethode.writeUInt16LE(8, 8); // méthode locale = deflate alors que l'index annonce stockée (0)
    const cbzChiffre = Buffer.from(fabriquerZip([{ nom: '1.png', octets: imageDEssai('1.png', 32), methode: 0 }], zlib));
    cbzChiffre.writeUInt16LE(0x0001, 6); // drapeau local chiffré

    for (const [nom, base, jeton] of [['disque', baseDisque, jetonDisque], ['s3', baseS3, jetonS3]] as const) {
      for (const piege of [cbzMethode, cbzChiffre]) {
        const adresse = await deposer(base, jeton, piege);
        const r = await fetch(`${base}${adresse}/pages/1`, { headers: { authorization: `Bearer ${jeton}` } });
        expect(r.status, nom).toBe(404);
      }
    }
  });

  it('sert toujours normalement une page d’archive valide sur disque et sur S3 (témoin)', async () => {
    const octetsPage = imageDEssai('valide.png', 120);
    const cbz = fabriquerZip([{ nom: '1.png', octets: octetsPage }], zlib);
    for (const [nom, base, jeton] of [['disque', baseDisque, jetonDisque], ['s3', baseS3, jetonS3]] as const) {
      const adresse = await deposer(base, jeton, cbz);
      const r = await fetch(`${base}${adresse}/pages/1`, { headers: { authorization: `Bearer ${jeton}` } });
      expect(r.status, nom).toBe(200);
      expect(Buffer.from(await r.arrayBuffer()).equals(octetsPage), nom).toBe(true);
    }
  });
});
