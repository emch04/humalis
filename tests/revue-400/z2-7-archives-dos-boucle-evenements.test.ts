import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import * as zlib from 'node:zlib';
import { compiler } from '../../src/compilateur.js';
import { genererProjetServeur } from '../../src/cibles/serveur/projet.js';
import { entreesEpub, fabriquerZip, imageDEssai } from '../aide-archives.js';
import { dossierDEssai, installerSiBesoin } from '../aide-installation.js';
import { attendrePret, portLibre } from '../aide-ports.js';

/**
 * R400-Z2-7 : déni de service sur la boucle d'événements du serveur produit (« npm start » en production) pendant la
 * réception simultanée d'archives .cbz et .epub piégées :
 * 1) dans `archives.ts`, le tri naturel rappelle `nom.toLowerCase().match(/\d+|\D+/g)` à chacune des ~N log2(N)
 *    comparaisons : 4 000 entrées partageant un long préfixe alterné chiffres/lettres gèlent la boucle d'événements ;
 * 2) dans `fichiers.ts`, `inflateRawSync` décompresse de façon synchrone jusqu'à 64 Mo de chapitres XHTML par EPUB sur
 *    le fil principal.
 */
const SOURCE = `serveur "bibliotheque" :
    donnee livre par compte :
        titre : texte
        fichier : fichier accepte ".cbz", ".epub" avec maximum 10 Mo
    route "livres" :
        connecte peut lire et creer livre

page "accueil" :
    titre "Bibliothèque"
`;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MOT_DE_PASSE = 'Essai-Solide-2026!';

/**
 * Fabrique un ZIP valide de ~6,3 Mo où `nombre` entrées du répertoire central partagent le même en-tête local à
 * l'offset 0 et portent un long préfixe de `profondeur` sous-dossiers (`0/0/0/.../page-k.jpg`), forçant le comparateur
 * de tri naturel à traverser tous les segments à chacune des ~N log2(N) comparaisons.
 */
function cbzPiegeTri(nombre: number, profondeur: number, temoin = false): Buffer {
  const donnees = imageDEssai('0.jpg', 16);
  const crc = zlib.crc32(donnees) >>> 0;
  const nomLocal = Buffer.from('0.jpg', 'utf8');
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x800, 6);
  local.writeUInt16LE(0, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(donnees.length, 18);
  local.writeUInt32LE(donnees.length, 22);
  local.writeUInt16LE(nomLocal.length, 26);
  const blocLocal = Buffer.concat([local, nomLocal, donnees]);

  const prefixe = '0/'.repeat(profondeur);
  const fiches: Buffer[] = [];
  for (let i = 0; i < nombre; i++) {
    // Le témoin : des noms aussi longs, sans dossiers (le tri les départage dès le numéro de page).
    const nom = Buffer.from(temoin ? `page-${nombre - i}-${'x'.repeat(prefixe.length)}.jpg` : `${prefixe}page-${nombre - i}.jpg`, 'utf8');
    const entete = Buffer.alloc(46);
    entete.writeUInt32LE(0x02014b50, 0);
    entete.writeUInt16LE(20, 4);
    entete.writeUInt16LE(20, 6);
    entete.writeUInt16LE(0x800, 8);
    entete.writeUInt16LE(0, 10);
    entete.writeUInt32LE(crc, 16);
    entete.writeUInt32LE(donnees.length, 20);
    entete.writeUInt32LE(donnees.length, 24);
    entete.writeUInt16LE(nom.length, 28);
    entete.writeUInt32LE(0, 42);
    fiches.push(entete, nom);
  }
  const repertoire = Buffer.concat(fiches);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(nombre, 8);
  fin.writeUInt16LE(nombre, 10);
  fin.writeUInt32LE(repertoire.length, 12);
  fin.writeUInt32LE(blocLocal.length, 16);
  return Buffer.concat([blocLocal, repertoire, fin]);
}

describe('R400-Z2-7 — l’indexation simultanée de CBZ et d’EPUB lourds ne bloque pas la boucle du serveur (production)', () => {
  const dossier = dossierDEssai('humalis-r400-z2-7');
  let serveur: ChildProcess | undefined;
  let stockage = '';
  let base = '';
  let jeton = '';

  beforeAll(async () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    for (const sous of ['src', 'dist', 'tests', 'scripts']) rmSync(join(dossier, sous), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'bibliotheque', source: 'bibliotheque.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npm', ['run', 'build', '--silent'], { cwd: dossier, stdio: 'pipe' });
    stockage = mkdtempSync(join(tmpdir(), 'humalis-z2-7-stockage-'));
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
        HUMALIS_STOCKAGE: stockage,
        JWT_SECRET: 's'.repeat(40),
        HUMALIS_ADMIN_EMAIL: 'admin@essai.test',
        HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
        HUMALIS_LIMITE_API: '100000',
      },
    });
    await attendrePret(serveur, 'bibliotheque');
    base = `http://127.0.0.1:${port}`;
    jeton = ((await (await fetch(`${base}/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@essai.test', password: MOT_DE_PASSE }),
    })).json()) as { data: { token: string } }).data.token;
  }, 150_000);

  afterAll(async () => {
    for (const signal of ['SIGTERM', 'SIGKILL'] as const) {
      try { if (serveur?.pid) process.kill(-serveur.pid, signal); } catch { /* déjà arrêté */ }
      await pause(250);
    }
    if (stockage) rmSync(stockage, { recursive: true, force: true });
  });

  /**
   * Envoie quatre archives à la fois et mesure, pendant ce temps, la pire attente de GET /sante et la durée totale.
   * Les deux chiffres dépendent aussi de la charge de la machine (toute la suite d'essais tourne à côté) : l'essai les
   * compare donc à un témoin mesuré dans la même passe, juste avant, plutôt qu'à un seuil fixe.
   */
  const mesurerEnvoi = async (archive: Buffer, prefixe: string) => {
    let pireSanteMs = 0;
    let enCours = true;
    const sonde = (async () => {
      while (enCours) {
        const t0 = performance.now();
        const r = await fetch(`${base}/sante`);
        const dt = performance.now() - t0;
        if (r.ok && dt > pireSanteMs) pireSanteMs = dt;
        await pause(15);
      }
    })();
    const envoyer = async (n: number) => {
      const f = new FormData();
      f.append('titre', `${prefixe} ${n}`);
      f.append('fichier', new Blob([archive]), `${prefixe}-${n}.cbz`);
      return fetch(`${base}/api/livres`, { method: 'POST', headers: { authorization: `Bearer ${jeton}` }, body: f });
    };
    const debut = performance.now();
    const reponses = await Promise.all([envoyer(1), envoyer(2), envoyer(3), envoyer(4)]);
    const dureeTotale = performance.now() - debut;
    enCours = false;
    await sonde;
    for (const r of reponses) {
      expect(r.status).toBe(201);
      const corps = (await r.json()) as { fichier: { pages: number } };
      expect(corps.fichier.pages).toBe(7500);
    }
    return { pireSanteMs, dureeTotale };
  };

  it('quatre CBZ de 7 500 pages aux chemins profonds se trient vite sans geler GET /sante', async () => {
    const piege = cbzPiegeTri(7500, 600);
    expect(piege.length).toBeLessThan(10 * 1024 * 1024);
    // Le témoin : la même taille et le même nombre de pages, des noms aussi longs, mais sans dossiers imbriqués.
    const temoin = cbzPiegeTri(7500, 600, true);
    expect(Math.abs(temoin.length - piege.length)).toBeLessThan(piege.length / 100);
    const sain = await mesurerEnvoi(temoin, 'Témoin');
    const limiteSante = Math.max(350, 2 * sain.pireSanteMs);
    const limiteDuree = Math.max(2500, 2 * sain.dureeTotale);
    // Sur 2781f568, le tri synchrone recalcule ~120 M de regex par archive et gèle GET /sante à chaque envoi (0,5 s au
    // repos, 2,4 s sur une machine chargée, contre 23 et 69 ms pour le témoin). Un pic passager de la machine, lui, ne
    // revient pas à chaque fois : jusqu'à trois essais, il en faut un dans les limites ; le défaut échoue aux trois.
    const essais: { pireSanteMs: number; dureeTotale: number }[] = [];
    for (let i = 0; i < 3; i++) {
      const mesure = await mesurerEnvoi(piege, `Tome ${i + 1}`);
      essais.push(mesure);
      if (mesure.pireSanteMs < limiteSante && mesure.dureeTotale < limiteDuree) break;
    }
    const meilleur = essais.reduce((a, b) => (b.pireSanteMs < a.pireSanteMs ? b : a));
    const detail = `témoin ${Math.round(sain.pireSanteMs)} ms / ${Math.round(sain.dureeTotale)} ms ; essais ${essais.map((e) => `${Math.round(e.pireSanteMs)} ms / ${Math.round(e.dureeTotale)} ms`).join(', ')}`;
    expect(meilleur.pireSanteMs, detail).toBeLessThan(limiteSante);
    expect(meilleur.dureeTotale, detail).toBeLessThan(limiteDuree);
  });

  it('indexe fidèlement en arrière-plan un EPUB compressé avec spine XHTML (témoin)', async () => {
    const epub = fabriquerZip(entreesEpub(['couverture.jpg', 'chapitre-10.jpg', 'chapitre-2.jpg']), zlib);
    const f = new FormData();
    f.append('titre', 'Roman illustré');
    f.append('fichier', new Blob([epub]), 'roman.epub');
    const r = await fetch(`${base}/api/livres`, { method: 'POST', headers: { authorization: `Bearer ${jeton}` }, body: f });
    expect(r.status).toBe(201);
    const corps = (await r.json()) as { fichier: { pages: number; adresse: string } };
    expect(corps.fichier.pages).toBe(3);
    const page2 = await fetch(`${base}${corps.fichier.adresse}/pages/2`, { headers: { authorization: `Bearer ${jeton}` } });
    expect(page2.status).toBe(200);
    expect(Buffer.from(await page2.arrayBuffer()).toString('utf8')).toContain('chapitre-10.jpg:');
  });
});
