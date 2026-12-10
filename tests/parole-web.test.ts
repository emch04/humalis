import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { lireWhisperWeb } from '../src/cibles/commun/whisper-natif.js';
import { octetsAEcrire } from '../src/cibles/binaire.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';
import { playwright, SANS_NAVIGATEUR } from './revue-400/aide-z7.js';

/**
 * Étape IA7 — la parole dans un vrai Chromium (page construite par Vite) :
 * - « enregistrer audio » avec un micro simulé qui joue une phrase française (voix du Mac), puis « transcrire » :
 *   le son est décodé et ramené à 16 kHz par le navigateur, le modèle est téléchargé et vérifié pour de vrai, et le
 *   moteur de l'essai (à la place de whisper.cpp) reçoit les échantillons ;
 * - un son vide, un fichier qui n'est pas un son et un son de plus de dix minutes sont refusés, la variable ne change pas ;
 * - un modèle à l'empreinte fausse est refusé ;
 * - « lire a voix haute » choisit une voix locale de la langue et ne prend jamais une voix distante.
 */

const PROGRAMME = `page "dictee" :
    titre "Dictée"
    variable note = rien
    variable son = rien
    variable texte_dit = "rien encore"
    texte "Texte : {texte_dit}"
    fichier "Un son" dans son accepte audio
    bouton "Dicter"
    bouton "Transcrire le fichier"
    bouton "Écouter"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans texte_dit
    quand l'utilisateur clique sur "Transcrire le fichier" :
        transcrire son dans texte_dit
    quand l'utilisateur clique sur "Écouter" :
        lire a voix haute "Bonjour, ceci est une lecture."
`;

const MIME: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const MODELE = Buffer.from('lmgg-faux-modele-whisper-chromium-ia7');
const SHA = createHash('sha256').update(MODELE).digest('hex');

/** Un WAV PCM 16 bits mono : `secondes` de silence, ou d'un son de 440 Hz. */
function wav(secondes: number, taux = 8000, ton = false): Buffer {
  const n = Math.round(secondes * taux);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(taux, 24); b.writeUInt32LE(taux * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  if (ton) for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / taux)), 44 + i * 2);
  return b;
}

/** Une vraie phrase française, dite par une voix française du Mac (absente ailleurs : la partie est sautée). */
function phraseFrancaise(dossier: string, nette = false): string | undefined {
  try {
    const lignes = execFileSync('say', ['-v', '?'], { encoding: 'utf8' }).split('\n');
    const voix = (nette ? lignes.find((l) => /^Thomas\s/.test(l)) : undefined) ?? lignes.find((l) => /\bfr_FR\b/.test(l));
    if (!voix) return undefined;
    const nom = voix.split(/\s{2,}/)[0]?.replace(/\s*\(.*$/, '').trim();
    if (!nom) return undefined;
    mkdirSync(dossier, { recursive: true });
    const chemin = join(dossier, 'phrase.wav');
    execFileSync('say', ['-v', nom, '-o', chemin, '--data-format=LEI16@48000', 'Bonjour, je voudrais réserver une table pour deux personnes demain soir.']);
    return chemin;
  } catch {
    return undefined;
  }
}

const describeWeb = SANS_NAVIGATEUR ? describe.skip : describe;

describeWeb('IA7 — la parole dans Chromium', () => {
  let dossierWeb: string;
  let serveurHttp: Server;
  let baseUrl: string;
  let modeleFaux = false;
  let phrase: string | undefined;

  beforeAll(async () => {
    const r = compiler(PROGRAMME);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    serveurHttp = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/modeles/ggml-base-q5_1.bin') {
        const octets = modeleFaux ? Buffer.from('MODELE-CORROMPU') : MODELE;
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(octets.length) });
        res.end(octets);
        return;
      }
      let chemin = join(dossierWeb, 'dist', url.pathname === '/' ? 'index.html' : url.pathname);
      if (existsSync(chemin) && !extname(chemin)) chemin = join(chemin, 'index.html');
      if (!existsSync(chemin)) { res.writeHead(404); res.end(); return; }
      // Comme le fichier _headers en ligne : la page est isolée (whisper.cpp emploie plusieurs fils).
      res.writeHead(200, { 'content-type': MIME[extname(chemin)] ?? 'application/octet-stream', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless' });
      res.end(readFileSync(chemin));
    });
    await new Promise<void>((ok) => serveurHttp.listen(0, '127.0.0.1', () => ok()));
    baseUrl = `http://127.0.0.1:${(serveurHttp.address() as { port: number }).port}`;

    dossierWeb = dossierDEssai('ia7-parole-web');
    for (const d of ['src', 'public', 'dist']) rmSync(join(dossierWeb, d), { recursive: true, force: true });
    const fichiers = genererProjetMoteur(r.application!, { nom: 'dictee', source: 'dictee.humalis', modelesIa: { 'modeles/ggml-base-q5_1.bin': { adresse: `${baseUrl}/modeles/ggml-base-q5_1.bin`, sha256: SHA, tailleMaxMo: 1, pour: 'transcrire' } } });
    expect(fichiers.get('public/_headers')).toContain('Cross-Origin-Embedder-Policy: credentialless');
    for (const [chemin, contenu] of fichiers) {
      mkdirSync(join(dossierWeb, chemin, '..'), { recursive: true });
      writeFileSync(join(dossierWeb, chemin), contenu);
    }
    writeFileSync(join(dossierWeb, 'vide.wav'), Buffer.alloc(0));
    writeFileSync(join(dossierWeb, 'entete-seule.wav'), wav(0));
    writeFileSync(join(dossierWeb, 'silence.wav'), wav(2));
    writeFileSync(join(dossierWeb, 'long.wav'), wav(601, 8000, true));
    writeFileSync(join(dossierWeb, 'pas-un-son.wav'), 'ceci est du texte, pas un son');
    phrase = phraseFrancaise(dossierWeb);
    installerSiBesoin(dossierWeb);
    execFileSync('npx', ['vite', 'build'], { cwd: dossierWeb, stdio: 'pipe' });
  }, 180_000);

  afterAll(async () => {
    if (serveurHttp) await new Promise<void>((ok) => serveurHttp.close(() => ok()));
  });

  /** Le moteur de l'essai : il dit combien d'échantillons à 16 kHz il a reçus, et la taille du modèle vérifié. */
  const moteurEssai = () => {
    (globalThis as unknown as { __humalisMoteurTranscription: unknown }).__humalisMoteurTranscription = ({ echantillons, langue, octets }: { echantillons: Float32Array; langue: string; octets: Uint8Array }) => `[BLANK_AUDIO] reçu ${(echantillons.length / 16000).toFixed(1)} s en ${langue} avec un modèle de ${octets.length} o`;
  };

  it('enregistre une vraie phrase par le micro, la décode à 16 kHz et la transcrit avec le modèle vérifié', async (ctx) => {
    if (!phrase) return ctx.skip();
    const nav = await playwright()!.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${phrase}`] });
    try {
      const page = await (await nav.newContext({ permissions: ['microphone'] })).newPage();
      await page.addInitScript(moteurEssai);
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
      await page.getByRole('button', { name: 'Dicter' }).click();
      await page.getByRole('button', { name: 'Démarrer' }).click();
      await page.waitForTimeout(2500);
      await page.getByRole('button', { name: 'Arrêter' }).click();
      await page.getByRole('button', { name: 'Valider' }).click();
      const texte = page.getByText(/Texte\s*:\s*reçu \d+\.\d s en fr avec un modèle de \d+ o/);
      await texte.waitFor({ timeout: 10_000 }).catch(async (e) => { throw new Error(`${e.message}\nPage : ${(await page.textContent('body'))?.replace(/\s+/g, ' ')}`); });
      const secondes = Number(/reçu (\d+\.\d) s/.exec((await texte.textContent()) ?? '')?.[1]);
      expect(secondes).toBeGreaterThan(1.5);
      expect(secondes).toBeLessThan(4);
      // Le marqueur de whisper.cpp pour un passage sans parole est retiré du texte.
      expect(await texte.textContent()).not.toContain('BLANK_AUDIO');
    } finally {
      await nav.close();
    }
  }, 60_000);

  it('refuse un son vide, un silence, un fichier qui n’est pas un son et un son de plus de dix minutes', async () => {
    const nav = await playwright()!.chromium.launch();
    try {
      const page = await (await nav.newContext()).newPage();
      await page.addInitScript(moteurEssai);
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      const cas: [string, string, RegExp][] = [
        ['vide.wav', 'audio/wav', /L'enregistrement est vide/],
        ['entete-seule.wav', 'audio/wav', /n'est pas un son/],
        ['silence.wav', 'audio/wav', /L'enregistrement est vide/],
        ['pas-un-son.wav', 'audio/wav', /n'est pas un son/],
        ['long.wav', 'audio/wav', /plus de 10 minutes/],
      ];
      for (const [nom, mime, message] of cas) {
        await page.locator('input[type=file]').setInputFiles({ name: nom, mimeType: mime, buffer: readFileSync(join(dossierWeb, nom)) });
        await page.getByRole('button', { name: 'Transcrire le fichier' }).click();
        await page.getByText(message).first().waitFor({ timeout: 20_000 });
        await expect(page.getByText(/Texte\s*:\s*rien encore/).count()).resolves.toBe(1);
      }
    } finally {
      await nav.close();
    }
  }, 90_000);

  it('refuse un modèle à l’empreinte fausse', async () => {
    modeleFaux = true;
    const nav = await playwright()!.chromium.launch();
    try {
      const page = await (await nav.newContext()).newPage();
      await page.addInitScript(moteurEssai);
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.locator('input[type=file]').setInputFiles({ name: 'ton.wav', mimeType: 'audio/wav', buffer: wav(1, 8000, true) });
      await page.getByRole('button', { name: 'Transcrire le fichier' }).click();
      await page.getByText(/empreinte SHA-256 .* ne correspond pas/).waitFor({ timeout: 10_000 });
      await expect(page.getByText(/Texte\s*:\s*rien encore/).count()).resolves.toBe(1);
    } finally {
      modeleFaux = false;
      await nav.close();
    }
  }, 30_000);

  it('lit à voix haute avec une voix locale de la langue, jamais une voix distante', async () => {
    const nav = await playwright()!.chromium.launch();
    try {
      const page = await (await nav.newContext()).newPage();
      await page.addInitScript(() => {
        const dits: unknown[] = [];
        (window as unknown as { dits: unknown[] }).dits = dits;
        const voix = [
          { name: 'Voix distante', lang: 'fr-FR', localService: false, default: true },
          { name: 'Voix locale', lang: 'fr-FR', localService: true, default: false },
          { name: 'English', lang: 'en-US', localService: true, default: false },
        ];
        (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class { text: string; voice: unknown; lang = ''; onerror: unknown; constructor(t: string) { this.text = t; } };
        Object.defineProperty(window, 'speechSynthesis', { value: { getVoices: () => voix, cancel() {}, speak: (u: { text: string; voice: { name: string } }) => dits.push({ texte: u.text, voix: u.voice.name }), addEventListener() {}, removeEventListener() {} } });
      });
      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.getByRole('button', { name: 'Écouter' }).click();
      await page.waitForFunction(() => (window as unknown as { dits: unknown[] }).dits.length === 1);
      expect(await page.evaluate(() => (window as unknown as { dits: unknown[] }).dits)).toEqual([{ texte: 'Bonjour, ceci est une lecture.', voix: 'Voix locale' }]);

      // Sans voix locale de la langue : un message clair, rien n'est lu.
      await page.evaluate(() => { (window as unknown as { speechSynthesis: { getVoices: () => unknown[] } }).speechSynthesis.getVoices = () => [{ name: 'Voix distante', lang: 'fr-FR', localService: false, default: true }]; });
      await page.getByRole('button', { name: 'Écouter' }).click();
      await page.getByText(/Aucune voix de l'appareil ne sait lire la langue « fr »/).waitFor({ timeout: 5000 });
      expect(await page.evaluate(() => (window as unknown as { dits: unknown[] }).dits.length)).toBe(1);
    } finally {
      await nav.close();
    }
  }, 30_000);
});

/**
 * Le vrai whisper.cpp (WebAssembly livré dans ressources/whisper-web, empreintes vérifiées) avec un vrai modèle ggml :
 * HUMALIS_ESSAI_MODELE_WHISPER donne le chemin de ggml-base-q5_1.bin. Sans lui, l'essai est sauté.
 */
const MODELE_REEL = process.env.HUMALIS_ESSAI_MODELE_WHISPER;
const whisperReel = MODELE_REEL && existsSync(MODELE_REEL) ? lireWhisperWeb() : undefined;
const describeReel = SANS_NAVIGATEUR || !whisperReel ? describe.skip : describe;

describeReel('IA7 — le vrai whisper.cpp dans Chromium', () => {
  it('enregistre une vraie phrase française par le micro et la transcrit avec whisper.cpp, sur l’appareil', async (ctx) => {
    const dossier = dossierDEssai('ia7-whisper-reel');
    const phrase = phraseFrancaise(dossier, true);
    if (!phrase) return ctx.skip();
    const modele = readFileSync(MODELE_REEL!);
    const sha = createHash('sha256').update(modele).digest('hex');
    const serveur = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (url.pathname === '/modeles/ggml-base-q5_1.bin') {
        res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(modele.length) });
        res.end(modele);
        return;
      }
      let chemin = join(dossier, 'dist', url.pathname === '/' ? 'index.html' : url.pathname);
      if (existsSync(chemin) && !extname(chemin)) chemin = join(chemin, 'index.html');
      if (!existsSync(chemin)) { res.writeHead(404); res.end(); return; }
      const types: Record<string, string> = { ...MIME, '.wasm': 'application/wasm' };
      res.writeHead(200, { 'content-type': types[extname(chemin)] ?? 'application/octet-stream', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'credentialless' });
      res.end(readFileSync(chemin));
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
    const base = `http://127.0.0.1:${(serveur.address() as { port: number }).port}`;
    try {
      for (const d of ['src', 'public', 'dist']) rmSync(join(dossier, d), { recursive: true, force: true });
      const r = compiler(PROGRAMME);
      const fichiers = genererProjetMoteur(r.application!, { nom: 'dictee', source: 'dictee.humalis', whisperWeb: whisperReel!, modelesIa: { 'modeles/ggml-base-q5_1.bin': { adresse: `${base}/modeles/ggml-base-q5_1.bin`, sha256: sha, tailleMaxMo: 100, pour: 'transcrire' } } });
      for (const [chemin, contenu] of fichiers) {
        mkdirSync(join(dossier, chemin, '..'), { recursive: true });
        writeFileSync(join(dossier, chemin), octetsAEcrire(contenu));
      }
      installerSiBesoin(dossier);
      execFileSync('npx', ['vite', 'build'], { cwd: dossier, stdio: 'pipe' });
      const nav = await playwright()!.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${phrase}`] });
      try {
        const page = await (await nav.newContext({ permissions: ['microphone'] })).newPage();
        const consoleErreurs: string[] = [];
        // Le Chromium complet demande l'icône de l'onglet (/favicon.ico), que ce petit serveur n'a pas : seul ce 404-là est permis.
        page.on('console', (m) => { if (m.type() === 'error' && !m.location().url.endsWith('/favicon.ico')) consoleErreurs.push(`${m.text()} (${m.location().url})`); });
        await page.goto(base, { waitUntil: 'networkidle' });
        await page.getByRole('button', { name: 'Dicter' }).click();
        await page.getByRole('button', { name: 'Démarrer' }).click();
        await page.waitForTimeout(6000);
        await page.getByRole('button', { name: 'Arrêter' }).click();
        await page.getByRole('button', { name: 'Valider' }).click();
        const texte = page.getByText(/Texte\s*:.*réserver une table/i);
        await texte.waitFor({ timeout: 180_000 }).catch(async (e) => { throw new Error(`${e.message}\nPage : ${(await page.textContent('body'))?.replace(/\s+/g, ' ')}\nConsole : ${consoleErreurs.join(' | ')}`); });
        expect(await texte.textContent()).toMatch(/bonjour/i);
        expect(consoleErreurs).toEqual([]);
      } finally {
        await nav.close();
      }
    } finally {
      await new Promise<void>((ok) => serveur.close(() => ok()));
    }
  }, 300_000);
});
