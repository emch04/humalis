import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { BASES, surBase } from './aide-bases.js';
import { installerSiBesoin } from './aide-installation.js';

/**
 * Les fichiers des données sur un VRAI serveur produit (plan du 19 novembre 2026) : un tome envoyé en formulaire
 * multipart, rangé sur le disque sous un nom tiré au hasard, lu par son seul propriétaire (« par compte »), servi avec
 * les plages, effacé avec sa fiche. Les mêmes promesses en mémoire et dans SQLite.
 */
const SOURCE = `serveur "medias" :
    donnee tome par compte :
        serie : texte
        numero : nombre
        fichier : fichier accepte ".cbz", ".pdf", ".epub" avec maximum 4 Ko
        a la suppression du compte : effacer
    route "tomes" :
        connecte peut lire tome
        connecte peut creer tome
        connecte peut supprimer tome
    route "moi" :
        connecte peut supprimer son compte

page "accueil" :
    titre "Accueil"
`;

const SCENARIO = `
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

const dossier = mkdtempSync(join(tmpdir(), 'humalis-fichiers-'));
process.env.HUMALIS_STOCKAGE = dossier;
const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'awa@essai.test', role: 'membre', passwordHash });
await usersStore.create({ email: 'bob@essai.test', role: 'membre', passwordHash });
const stockages = { tome: creerStockageMemoire() };
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages });
const ecoute = app.listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const qui = async (email) => ({ authorization: 'Bearer ' + (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password: secret }) })).json()).data.token });
const [awa, bob] = await Promise.all(['awa', 'bob'].map((n) => qui(n + '@essai.test')));
const lire = async (reponse) => ({ statut: reponse.status, corps: await reponse.json().catch(() => null) });
const contenu = Buffer.from(Array.from({ length: 3000 }, (_, i) => i % 256));
const formulaire = (champs, nom = 'tome-1.cbz', octets = contenu) => {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.append(cle, valeur);
  if (nom) f.append('fichier', new Blob([octets]), nom);
  return f;
};
const envoyer = (entetes, corps) => fetch(base + '/api/tomes', { method: 'POST', headers: entetes, body: corps }).then(lire);
const ranges = () => readdirSync(dossier).length;
const r = {};
r.cree = await envoyer(awa, formulaire({ serie: 'Frieren', numero: '1' }));
r.apresCreation = { statut: 0, corps: { ranges: ranges() } };
r.visiteur = await envoyer({}, formulaire({ serie: 'Frieren', numero: '2' }));
r.extension = await envoyer(awa, formulaire({ serie: 'Frieren', numero: '2' }, 'virus.exe'));
r.tropGros = await envoyer(awa, formulaire({ serie: 'Frieren', numero: '2' }, 'gros.cbz', Buffer.alloc(9000, 1)));
r.enJson = await envoyer({ ...awa, ...json }, JSON.stringify({ serie: 'Frieren', numero: 2 }));
r.sansFichier = await envoyer(awa, formulaire({ serie: 'Frieren', numero: '2' }, ''));
r.champManquant = await envoyer(awa, formulaire({ serie: 'Frieren' }));
r.numeroTexte = await envoyer(awa, formulaire({ serie: 'Frieren', numero: 'un' }));
r.apresRefus = { statut: 0, corps: { ranges: ranges() } };
const id = String(r.cree.corps?.id ?? '');
r.listeAwa = await lire(await fetch(base + '/api/tomes', { headers: awa }));
r.listeBob = await lire(await fetch(base + '/api/tomes', { headers: bob }));
const adresse = String(r.cree.corps?.fichier?.adresse ?? '');
const telecharge = await fetch(base + adresse, { headers: awa });
const octets = Buffer.from(await telecharge.arrayBuffer());
r.fichier = { statut: telecharge.status, corps: { egal: octets.equals(contenu), type: telecharge.headers.get('content-type'), disposition: telecharge.headers.get('content-disposition'), plages: telecharge.headers.get('accept-ranges') } };
const plage = await fetch(base + adresse, { headers: { ...awa, range: 'bytes=10-19' } });
const morceau = Buffer.from(await plage.arrayBuffer());
r.plage = { statut: plage.status, corps: { egal: morceau.equals(contenu.subarray(10, 20)), etendue: plage.headers.get('content-range') } };
r.horsPlage = { statut: (await fetch(base + adresse, { headers: { ...awa, range: 'bytes=5000-' } })).status, corps: {} };
r.fichierBob = await lire(await fetch(base + adresse, { headers: bob }));
r.fichierVisiteur = { statut: (await fetch(base + adresse)).status, corps: {} };
r.supprimeBob = { statut: (await fetch(base + '/api/tomes/' + id, { method: 'DELETE', headers: bob })).status, corps: { ranges: ranges() } };
r.supprime = { statut: (await fetch(base + '/api/tomes/' + id, { method: 'DELETE', headers: awa })).status, corps: { ranges: ranges() } };
r.apresSuppression = { statut: (await fetch(base + adresse, { headers: awa })).status, corps: {} };
r.creeBob = await envoyer(bob, formulaire({ serie: 'Bob', numero: '1' }));
const avantCompte = ranges();
r.compteBob = { statut: (await fetch(base + '/auth/suppression-compte', { method: 'POST', headers: { ...bob, ...json }, body: JSON.stringify({ motDePasse: secret }) })).status, corps: { avant: avantCompte, apres: ranges() } };
ecoute.close();
ecoute.closeAllConnections();
rmSync(dossier, { recursive: true, force: true });
console.log(JSON.stringify(r));
`;

/**
 * Le même scénario avec HUMALIS_STOCKAGE=s3://… : un faux service S3, en mémoire, qui vérifie que chaque requête est
 * signée (AWS4-HMAC-SHA256) et que l'empreinte annoncée d'un dépôt est bien celle du corps reçu ; il sert les plages.
 * La signature elle-même n'est pas recalculée ici : un vrai seau R2 ou S3 reste à essayer.
 */
const FAUX_S3 = `
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
const objets = new Map();
const refus = [];
const s3 = createServer((req, res) => {
  const morceaux = [];
  req.on('data', (m) => morceaux.push(m));
  req.on('end', () => {
    const corps = Buffer.concat(morceaux);
    if (!/^AWS4-HMAC-SHA256 Credential=cle-essai\\//.test(String(req.headers.authorization ?? ''))) { refus.push('signature'); res.writeHead(403).end(); return; }
    if (!req.url.startsWith('/seau-essai/')) { refus.push('seau'); res.writeHead(404).end(); return; }
    if (req.method === 'PUT') {
      if (createHash('sha256').update(corps).digest('hex') !== req.headers['x-amz-content-sha256'] || Number(req.headers['content-length']) !== corps.length) { refus.push('empreinte'); res.writeHead(400).end(); return; }
      objets.set(req.url, corps); res.writeHead(200).end(); return;
    }
    const objet = objets.get(req.url);
    if (req.method === 'DELETE') { objets.delete(req.url); res.writeHead(204).end(); return; }
    if (!objet) { res.writeHead(404).end(); return; }
    const plage = /^bytes=(\\d+)-(\\d+)$/.exec(String(req.headers.range ?? ''));
    if (plage) { res.writeHead(206, { 'content-length': Number(plage[2]) - Number(plage[1]) + 1 }).end(objet.subarray(Number(plage[1]), Number(plage[2]) + 1)); return; }
    res.writeHead(200, { 'content-length': objet.length }).end(objet);
  });
});
await new Promise((pret) => s3.listen(0, '127.0.0.1', pret));
process.env.HUMALIS_S3_POINT = 'http://127.0.0.1:' + s3.address().port;
process.env.HUMALIS_S3_CLE = 'cle-essai';
process.env.HUMALIS_S3_SECRET = 'secret-essai';
`;
const SCENARIO_S3 = SCENARIO.replace("process.env.HUMALIS_STOCKAGE = dossier;", `${FAUX_S3}process.env.HUMALIS_STOCKAGE = 's3://seau-essai';`)
  .replace('const ranges = () => readdirSync(dossier).length;', 'const ranges = () => objets.size;')
  .replace('console.log(JSON.stringify(r));', "s3.close();\nr.refusS3 = { statut: 0, corps: { refus } };\nr.disque = { statut: 0, corps: { ranges: readdirSync(dossier).length } };\nconsole.log(JSON.stringify(r));")
  .replace('rmSync(dossier, { recursive: true, force: true });\n', '');

type Reponse = { statut: number; corps: Record<string, unknown> };
let r: Record<string, Reponse>;

const ESSAIS: (readonly [string, Parameters<typeof surBase>[1], string])[] = [...BASES.map(([nom, base]) => [nom, base, SCENARIO] as const), ['dans un seau S3 (faux service local)', 'memoire', SCENARIO_S3]];

describe.each(ESSAIS)('les fichiers des données sur un vrai serveur produit, %s', (_nom, base, scenario) => {
  beforeAll(() => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = join(tmpdir(), 'humalis-serveur-fichiers');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'medias', source: 'medias.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'scenario.mjs'), surBase(scenario, base));
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    r = JSON.parse(execFileSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8' }).trim().split('\n').at(-1)!);
  }, 300_000);

  it('un tome envoyé en formulaire est créé ; la réponse montre le fichier sans sa clé', () => {
    expect(r.cree!.statut).toBe(201);
    expect(r.cree!.corps).toMatchObject({ serie: 'Frieren', numero: 1 });
    const fichier = r.cree!.corps.fichier as Record<string, unknown>;
    expect(fichier).toEqual({ nom: 'tome-1.cbz', type: 'application/vnd.comicbook+zip', taille: 3000, adresse: `/api/tomes/${String(r.cree!.corps.id)}/fichier` });
    expect(r.apresCreation!.corps.ranges).toBe(1);
  });

  it('refuse un visiteur, une extension, un fichier trop gros, du JSON, un envoi sans fichier ou incomplet', () => {
    expect(r.visiteur!.statut).toBe(401);
    expect(r.extension!.statut).toBe(415);
    expect(r.extension!.corps.erreur).toContain('« virus.exe » n\'est pas accepté');
    expect(r.tropGros!.statut).toBe(413);
    expect(r.tropGros!.corps.erreur).toBe('ce fichier dépasse 4 Ko');
    expect(r.enJson!.statut).toBe(400);
    expect(r.enJson!.corps.erreur).toContain('multipart/form-data');
    expect(r.sansFichier!.statut).toBe(400);
    expect(r.champManquant!.statut).toBe(400);
    expect(r.champManquant!.corps.erreur).toContain('« numero » manque');
    expect(r.numeroTexte!.statut).toBe(400);
  });

  it('un envoi refusé ne laisse aucun fichier sur le disque', () => {
    expect(r.apresRefus!.corps.ranges).toBe(1);
  });

  it('chaque compte ne voit que ses tomes ; la liste ne montre jamais la clé', () => {
    const liste = r.listeAwa!.corps as unknown as Record<string, unknown>[];
    expect(liste).toHaveLength(1);
    expect(JSON.stringify(liste)).not.toContain('"cle"');
    expect(r.listeBob!.corps).toEqual([]);
  });

  it('le fichier est servi à son propriétaire, avec son type et en téléchargement', () => {
    expect(r.fichier!.statut).toBe(200);
    expect(r.fichier!.corps).toEqual({ egal: true, type: 'application/vnd.comicbook+zip', disposition: "attachment; filename*=UTF-8''tome-1.cbz", plages: 'bytes' });
  });

  it('les plages (Range) servent un morceau ; une plage hors du fichier répond 416', () => {
    expect(r.plage!.statut).toBe(206);
    expect(r.plage!.corps).toEqual({ egal: true, etendue: 'bytes 10-19/3000' });
    expect(r.horsPlage!.statut).toBe(416);
  });

  it('un autre compte ne lit ni ne supprime le fichier ; un visiteur non plus', () => {
    expect(r.fichierBob!.statut).toBe(404);
    expect(r.fichierVisiteur!.statut).toBe(401);
    expect(r.supprimeBob!.statut).toBe(404);
    expect(r.supprimeBob!.corps.ranges).toBe(1);
  });

  it('supprimer son compte efface ses fiches et leurs fichiers', () => {
    expect(r.creeBob!.statut).toBe(201);
    expect(r.compteBob!.statut).toBe(200);
    expect(r.compteBob!.corps).toEqual({ avant: 1, apres: 0 });
  });

  it('dans un seau, chaque requête est signée et rien ne passe par le disque', () => {
    if (scenario !== SCENARIO_S3) return;
    expect(r.refusS3!.corps.refus).toEqual([]);
    expect(r.disque!.corps.ranges).toBe(0);
  });

  it('supprimer la fiche efface son fichier', () => {
    expect(r.supprime!.statut).toBe(204);
    expect(r.supprime!.corps.ranges).toBe(0);
    expect(r.apresSuppression!.statut).toBe(404);
  });
});
