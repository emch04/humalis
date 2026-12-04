import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { connect } from 'node:net';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portsLibres } from '../aide-ports.js';

/**
 * R400-Z2-6 : envoi multipart interrompu en cours de transfert et sécurité du rangement objet compatible S3 :
 * 1) quand le client coupe la connexion TCP au milieu d'un envoi multipart/form-data (avant la frontière finale),
 *    ni un fichier `<cle>.partiel` sur le disque, ni un dossier temporaire `humalis-envoi-*` pour le stockage objet ne
 *    doit rester ouvert ou abandonné sur le disque ;
 * 2) `HUMALIS_S3_POINT` en `http://` non chiffré vers un hôte distant (hors localhost / 127.0.0.1) doit être refusé au
 *    démarrage pour ne jamais exposer les signatures et les fichiers en clair.
 */
const SOURCE = `serveur "archives" :
    donnee document par compte :
        titre : texte
        fichier : fichier accepte ".pdf", ".cbz" avec maximum 5 Mo
    route "documents" :
        connecte peut lire et creer document

page "accueil" :
    titre "Documents"
`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MOT_DE_PASSE = 'Essai-Solide-2026!';

/** Envoie le début d'un formulaire multipart contenant un fichier, puis détruit brutalement la connexion TCP. */
function envoyerPuisCouper(port: number, jeton: string): Promise<void> {
  return new Promise((ok, ko) => {
    const frontiere = '----HumalisEssaiInterruption';
    const debutCorps = Buffer.concat([
      Buffer.from(
        `--${frontiere}\r\nContent-Disposition: form-data; name="titre"\r\n\r\nInterruption\r\n` +
        `--${frontiere}\r\nContent-Disposition: form-data; name="fichier"; filename="essai.pdf"\r\nContent-Type: application/pdf\r\n\r\n`,
        'utf8',
      ),
      Buffer.alloc(24 * 1024, 0x41),
    ]);
    const enteteHttp =
      `POST /api/documents HTTP/1.1\r\n` +
      `Host: 127.0.0.1:${port}\r\n` +
      `Authorization: Bearer ${jeton}\r\n` +
      `Content-Type: multipart/form-data; boundary=${frontiere}\r\n` +
      `Content-Length: ${debutCorps.length + 500_000}\r\n\r\n`;

    const socket = connect(port, '127.0.0.1', () => {
      socket.write(enteteHttp);
      socket.write(debutCorps, () => {
        setTimeout(() => {
          socket.destroy();
          ok();
        }, 40);
      });
    });
    socket.on('error', ko);
  });
}

describe('R400-Z2-6 — nettoyage des envois multipart interrompus et refus de S3 en clair hors localhost (production)', () => {
  const dossier = dossierDEssai('humalis-r400-z2-6');
  const enfants: ChildProcess[] = [];
  let fauxStockageObjet: Server | undefined;
  let stockageDisque = '';
  let tmpStockageObjet = '';
  let portDisque = 0;
  let portObjet = 0;
  let jetonDisque = '';
  let jetonObjet = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'archives', source: 'archives.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossier, stdio: 'pipe' });

    stockageDisque = mkdtempSync(join(tmpdir(), 'humalis-z2-6-disque-'));
    tmpStockageObjet = mkdtempSync(join(tmpdir(), 'humalis-z2-6-tmp-s3-'));

    const objets = new Map<string, Buffer>();
    fauxStockageObjet = createServer((req, res) => {
      const morceaux: Buffer[] = [];
      req.on('data', (m: Buffer) => morceaux.push(m));
      req.on('end', () => {
        if (req.method === 'PUT') { objets.set(req.url ?? '', Buffer.concat(morceaux)); res.writeHead(200).end(); return; }
        if (req.method === 'DELETE') { objets.delete(req.url ?? ''); res.writeHead(204).end(); return; }
        if (req.method === 'GET') {
          const o = objets.get(req.url ?? '');
          if (!o) { res.writeHead(404).end(); return; }
          res.writeHead(200, { 'content-length': o.length }).end(o);
          return;
        }
        res.writeHead(404).end();
      });
    });
    await new Promise<void>((ok) => fauxStockageObjet!.listen(0, '127.0.0.1', () => ok()));
    const portMockS3 = (fauxStockageObjet.address() as { port: number }).port;

    const libres = await portsLibres(2);
    portDisque = libres[0]!;
    portObjet = libres[1]!;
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

    const sDisque = spawn('npm', ['start', '--silent'], {
      cwd: dossier,
      detached: true,
      env: { ...commun, PORT: String(portDisque), HUMALIS_STOCKAGE: stockageDisque },
    });
    const sObjet = spawn('npm', ['start', '--silent'], {
      cwd: dossier,
      detached: true,
      env: {
        ...commun,
        PORT: String(portObjet),
        TMPDIR: tmpStockageObjet,
        HUMALIS_STOCKAGE: 's3://seau-essai',
        HUMALIS_S3_POINT: `http://127.0.0.1:${portMockS3}`,
        HUMALIS_S3_CLE: 'cle-essai',
        HUMALIS_S3_SECRET: 'secret-essai',
      },
    });
    enfants.push(sDisque, sObjet);
    await Promise.all([attendrePret(sDisque, 'disque'), attendrePret(sObjet, 'objet')]);

    const connecter = async (port: number) =>
      ((await (await fetch(`http://127.0.0.1:${port}/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'admin@essai.test', password: MOT_DE_PASSE }),
      })).json()) as { data: { token: string } }).data.token;

    jetonDisque = await connecter(portDisque);
    jetonObjet = await connecter(portObjet);
  }, 150_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      for (const e of enfants) {
        try { if (e.pid) process.kill(-e.pid, signal); } catch { /* déjà arrêté */ }
      }
      await pause(250);
    }
    fauxStockageObjet?.close();
    if (stockageDisque) rmSync(stockageDisque, { recursive: true, force: true });
    if (tmpStockageObjet) rmSync(tmpStockageObjet, { recursive: true, force: true });
  });

  it('ne laisse aucun fichier .partiel sur le disque après 5 envois multipart coupés en plein flux', async () => {
    await Promise.all(Array.from({ length: 5 }, () => envoyerPuisCouper(portDisque, jetonDisque)));
    await pause(300);
    expect(readdirSync(stockageDisque)).toEqual([]);
  });

  it('ne laisse aucun dossier temporaire humalis-envoi-* après 5 envois vers stockage objet coupés en plein flux', async () => {
    await Promise.all(Array.from({ length: 5 }, () => envoyerPuisCouper(portObjet, jetonObjet)));
    await pause(300);
    const restes = readdirSync(tmpStockageObjet).filter((nom) => nom.startsWith('humalis-envoi-'));
    expect(restes).toEqual([]);
  });

  it('refuse au démarrage un point S3 en http:// hors de localhost / 127.0.0.1', async () => {
    const port = (await portsLibres(1))[0]!;
    const { NODE_ENV: _retire, ...envBase } = process.env;
    void _retire;
    const sortie = spawnSync(process.execPath, ['dist/src/demarrer.js'], {
      cwd: dossier,
      encoding: 'utf8',
      timeout: 10_000,
      env: {
        ...envBase,
        NODE_ENV: 'production',
        PORT: String(port),
        HUMALIS_ECOUTE: '127.0.0.1',
        JWT_SECRET: 's'.repeat(40),
        HUMALIS_STOCKAGE: 's3://seau-essai',
        HUMALIS_S3_POINT: 'http://stockage.distant.exemple:9000',
        HUMALIS_S3_CLE: 'cle-essai',
        HUMALIS_S3_SECRET: 'secret-essai',
      },
    });
    expect(sortie.status).not.toBe(0);
    expect(sortie.status).not.toBeNull();
    expect(sortie.stderr + sortie.stdout).toMatch(/https:\/\//);
  });

  it('continue d’accepter et de servir un envoi complet sur disque comme sur stockage objet (témoin)', async () => {
    for (const [port, jeton] of [[portDisque, jetonDisque], [portObjet, jetonObjet]] as const) {
      const f = new FormData();
      f.append('titre', 'Valide');
      f.append('fichier', new Blob([Buffer.from('%PDF-1.4 essai complet')]), 'rapport.pdf');
      const r = await fetch(`http://127.0.0.1:${port}/api/documents`, {
        method: 'POST',
        headers: { authorization: `Bearer ${jeton}` },
        body: f,
      });
      expect(r.status).toBe(201);
      const corps = (await r.json()) as { fichier: { adresse: string } };
      const lu = await fetch(`http://127.0.0.1:${port}${corps.fichier.adresse}`, { headers: { authorization: `Bearer ${jeton}` } });
      expect(lu.status).toBe(200);
      expect(await lu.text()).toBe('%PDF-1.4 essai complet');
    }
  });
});
