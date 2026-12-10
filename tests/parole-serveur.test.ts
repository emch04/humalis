import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

/**
 * IA7, suite : « transcrire memo.audio dans dit » dans le serveur, sur un VRAI serveur produit, construit (npm install,
 * tsc) et lancé, sur de vraies bases (mémoire, SQLite, PostgreSQL avec HUMALIS_ESSAI_POSTGRES). Le son est envoyé par
 * la route (multipart), puis une action le transcrit par le service réglé dans le .env (HUMALIS_TRANSCRIPTION_ADRESSE) :
 * un faux service compatible /v1/audio/transcriptions, et le vrai whisper.cpp (whisper-server) quand
 * HUMALIS_ESSAI_WHISPER_SERVEUR (le programme) et HUMALIS_ESSAI_MODELE_WHISPER (le modèle ggml) sont donnés.
 */
const SOURCE = `serveur "carnet" :
    donnee memo par compte :
        audio : fichier accepte audio avec maximum 30 Mo
        texte : texte au depart ""
    route "memos" :
        connecte peut lire memo
        connecte peut creer memo
        connecte peut faire "transcrire" sur memo :
            transcrire memo.audio dans dit
            changer memo.texte par dit
`;

const SCENARIO = String.raw`
import { createServer } from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire, creerStockagePostgres } from './dist/src/humalis/stockage.js';
import { creerStockageSqlite, ouvrirSqlite, transactionSqlite } from './dist/src/humalis/sqlite.js';
import { transactionMemoire, transactionPostgres } from './dist/src/humalis/logique.js';
import { dureeWav, genreDuSon, reglageTranscription, texteNettoye } from './dist/src/humalis/transcription.js';

const BASE = process.env.BASE_ESSAI;
const r = { base: BASE };
process.env.HUMALIS_STOCKAGE = mkdtempSync(join(tmpdir(), 'humalis-ia7-fichiers-'));

// Un WAV : en-tête de 44 octets, puis les échantillons (octetsParSeconde octets par seconde).
const wav = (secondes, octetsParSeconde = 32000) => {
  const donnees = Math.round(secondes * octetsParSeconde);
  const b = Buffer.alloc(44 + donnees);
  b.write('RIFF', 0); b.writeUInt32LE(36 + donnees, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(octetsParSeconde / 2, 24); b.writeUInt32LE(octetsParSeconde, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(donnees, 40);
  for (let i = 44; i < b.length; i += 2) b.writeInt16LE(Math.round(Math.sin(i / 20) * 8000), i);
  return b;
};

// Le faux service de transcription : il garde ce qu'il reçoit et répond selon « etat.mode ».
const recues = [];
const etat = { mode: 'ok' };
const service = createServer((req, res) => {
  const morceaux = [];
  req.on('data', (d) => morceaux.push(d));
  req.on('end', () => {
    const corps = Buffer.concat(morceaux);
    recues.push({ chemin: req.url, methode: req.method, type: req.headers['content-type'], autorisation: req.headers.authorization, corps: corps.toString('latin1') });
    if (etat.mode === 'refus') { res.writeHead(400, { 'content-type': 'application/json' }); res.end(JSON.stringify({ error: { message: 'format\nnon pris en charge' } })); return; }
    if (etat.mode === 'illisible') { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('pas du json'); return; }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ text: ' Bonjour [Musique] tout le monde. ' }));
  });
});
await new Promise((ok) => service.listen(0, '127.0.0.1', ok));
const adresseService = 'http://127.0.0.1:' + service.address().port + '/v1/audio/transcriptions';

// La base.
let fin = async () => {};
let stockages;
let transaction;
if (BASE === 'sqlite') {
  const sql = ouvrirSqlite(':memory:');
  stockages = { memo: creerStockageSqlite(sql, 'humalis_memo') };
  transaction = transactionSqlite(sql, stockages);
} else if (BASE === 'postgres') {
  const pg = (await import('pg')).default;
  const admin = new pg.Pool({ connectionString: process.env.HUMALIS_ESSAI_POSTGRES, max: 1 });
  const nom = 'humalis_essai_ia7_' + process.pid + '_' + Date.now();
  await admin.query('CREATE DATABASE ' + nom);
  const adresse = new URL(process.env.HUMALIS_ESSAI_POSTGRES);
  adresse.pathname = '/' + nom;
  const sql = new pg.Pool({ connectionString: adresse.href });
  sql.on('error', () => {});
  admin.on('error', () => {});
  stockages = { memo: creerStockagePostgres(sql, 'humalis_memo') };
  transaction = transactionPostgres(sql, (client) => ({ memo: creerStockagePostgres(client, 'humalis_memo') }));
  fin = async () => { await sql.end(); await admin.query('DROP DATABASE IF EXISTS ' + nom + ' WITH (FORCE)'); await admin.end(); };
} else {
  stockages = { memo: creerStockageMemoire() };
  transaction = transactionMemoire(stockages);
}

const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'awa@essai.test', role: 'user', passwordHash });
await usersStore.create({ email: 'bilal@essai.test', role: 'user', passwordHash });
const ecoute = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages, transaction }).listen(0);
await new Promise((pret) => ecoute.once('listening', pret));
const base = 'http://127.0.0.1:' + ecoute.address().port;
const json = { 'content-type': 'application/json' };
const jeton = async (email) => (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password: secret }) })).json()).data.token;
const awa = 'Bearer ' + (await jeton('awa@essai.test'));
const bilal = 'Bearer ' + (await jeton('bilal@essai.test'));
const lire = async (rep) => { const brut = await rep.text(); try { return { statut: rep.status, corps: JSON.parse(brut) }; } catch { return { statut: rep.status, corps: brut }; } };
const envoyer = async (octets, nom, qui = awa) => {
  const f = new FormData();
  f.append('audio', new Blob([octets], { type: 'audio/wav' }), nom);
  return lire(await fetch(base + '/api/memos', { method: 'POST', headers: { authorization: qui }, body: f }));
};
const transcrire = async (id, qui = awa) => lire(await fetch(base + '/api/memos/faire/transcrire/' + id, { method: 'PATCH', headers: { ...json, authorization: qui }, body: '{}' }));
const memo = async (id) => (await lire(await fetch(base + '/api/memos/' + id, { headers: { authorization: awa } }))).corps;

const son = await envoyer(wav(2), 'note.wav');
r.envoi = son.statut;
const id = son.corps.id;

// Sans réglage : refus clair, la fiche ne change pas, rien n'est parti.
delete process.env.HUMALIS_TRANSCRIPTION_ADRESSE;
r.sansReglage = await transcrire(id);
r.recuesSansReglage = recues.length;

// Avec le réglage : le son part au service, le texte nettoyé est rangé dans la fiche.
process.env.HUMALIS_TRANSCRIPTION_ADRESSE = adresseService;
process.env.HUMALIS_TRANSCRIPTION_MODELE = 'whisper-essai';
process.env.HUMALIS_TRANSCRIPTION_CLE = 'cle-essai-123';
r.transcrit = await transcrire(id);
r.apres = (await memo(id)).texte;
const envoi = recues.at(-1);
r.envoi1 = { chemin: envoi.chemin, methode: envoi.methode, multipart: /^multipart\/form-data; boundary=/.test(envoi.type), autorisation: envoi.autorisation };
r.champs = {
  langue: /name="language"\r\n\r\nfr\r\n/.test(envoi.corps),
  format: /name="response_format"\r\n\r\njson\r\n/.test(envoi.corps),
  modele: /name="model"\r\n\r\nwhisper-essai\r\n/.test(envoi.corps),
  fichier: /name="file"; filename="note\.wav"\r\nContent-Type: audio\/wav\r\n\r\nRIFF/.test(envoi.corps),
  octets: envoi.corps.includes(wav(2).toString('latin1')),
  cleDansLeCorps: envoi.corps.includes('cle-essai-123'),
};

// Les refus du service : la fiche garde son texte.
etat.mode = 'refus';
r.refusService = await transcrire(id);
etat.mode = 'illisible';
r.illisible = await transcrire(id);
etat.mode = 'ok';
r.texteGarde = (await memo(id)).texte;

// Un autre compte ne transcrit pas la fiche d'Awa (séparation par compte).
const avantBilal = recues.length;
r.autreCompte = (await transcrire(id, bilal)).statut;
r.recuesAutreCompte = recues.length - avantBilal;

// Les sons refusés avant de partir.
const avantRefus = recues.length;
r.pasUnSon = await transcrire((await envoyer(Buffer.from('bonjour, ceci est un texte'), 'faux.wav')).corps.id);
r.vide = await transcrire((await envoyer(wav(0), 'vide.wav')).corps.id);
r.troisMinutes = (await transcrire((await envoyer(wav(180, 8000), 'long.wav')).corps.id)).statut;
r.onzeMinutes = await transcrire((await envoyer(wav(660, 8000), 'tres-long.wav')).corps.id);
r.trop = await transcrire((await envoyer(Buffer.concat([wav(1), Buffer.alloc(26 * 1024 * 1024)]), 'gros.wav')).corps.id);
r.partisDesRefus = recues.length - avantRefus;

// Le service ne répond plus.
service.close();
r.panne = await transcrire(id);

// Les outils du module, seuls.
r.reglages = {
  vide: 'manque' in reglageTranscription({}),
  pasUneAdresse: reglageTranscription({ HUMALIS_TRANSCRIPTION_ADRESSE: 'service' }),
  ftp: reglageTranscription({ HUMALIS_TRANSCRIPTION_ADRESSE: 'ftp://service.exemple/v1' }),
  cleEnHttp: reglageTranscription({ HUMALIS_TRANSCRIPTION_ADRESSE: 'http://service.exemple/v1/audio/transcriptions', HUMALIS_TRANSCRIPTION_CLE: 'k' }),
  cleEnHttpLocal: reglageTranscription({ HUMALIS_TRANSCRIPTION_ADRESSE: 'http://localhost:8080/v1/audio/transcriptions', HUMALIS_TRANSCRIPTION_CLE: 'k' }),
  motDePasse: reglageTranscription({ HUMALIS_TRANSCRIPTION_ADRESSE: 'https://moi:secret@service.exemple/v1' }),
};
r.genres = [wav(1), Buffer.from('fLaC0000'), Buffer.from('OggS0000'), Buffer.from('ID3\x04'), Buffer.from([0xff, 0xfb, 0x90, 0x00]), Buffer.from('\0\0\0\x20ftypM4A '), Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.from('%PDF-1.7')].map((o) => genreDuSon(o) ?? null);
r.duree = dureeWav(wav(3));
r.nettoye = texteNettoye(' [BLANK_AUDIO] Oui (rires) merci. ');

// Le vrai whisper.cpp, servi par whisper-server sur cette machine, avec une vraie phrase française.
const programme = process.env.HUMALIS_ESSAI_WHISPER_SERVEUR;
const modele = process.env.HUMALIS_ESSAI_MODELE_WHISPER;
if (BASE === 'memoire' && programme && modele) {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-ia7-phrase-'));
  const chemin = join(dossier, 'phrase.wav');
  execFileSync('say', ['-v', 'Thomas', '-o', chemin, '--data-format=LEI16@16000', 'Bonjour, je voudrais réserver une table pour deux personnes demain soir.']);
  const port = 20000 + (process.pid % 20000);
  const whisper = spawn(programme, ['-m', modele, '--host', '127.0.0.1', '--port', String(port), '--inference-path', '/v1/audio/transcriptions', '-t', '4'], { stdio: 'ignore' });
  try {
    let pret = false;
    for (let i = 0; i < 100 && !pret; i++) {
      try { pret = (await fetch('http://127.0.0.1:' + port + '/')).ok; } catch { await new Promise((ok) => setTimeout(ok, 200)); }
    }
    process.env.HUMALIS_TRANSCRIPTION_ADRESSE = 'http://127.0.0.1:' + port + '/v1/audio/transcriptions';
    delete process.env.HUMALIS_TRANSCRIPTION_MODELE;
    delete process.env.HUMALIS_TRANSCRIPTION_CLE;
    const phrase = await envoyer(readFileSync(chemin), 'phrase.wav');
    const debut = Date.now();
    r.reel = await transcrire(phrase.corps.id);
    r.reelDuree = Date.now() - debut;
  } finally {
    whisper.kill();
  }
}

ecoute.close();
await fin();
console.log(JSON.stringify(r));
`;

const BASES = ['memoire', 'sqlite', ...(process.env.HUMALIS_ESSAI_POSTGRES ? ['postgres'] : [])];
const REEL = Boolean(process.env.HUMALIS_ESSAI_WHISPER_SERVEUR && process.env.HUMALIS_ESSAI_MODELE_WHISPER && existsSync(process.env.HUMALIS_ESSAI_WHISPER_SERVEUR) && existsSync(process.env.HUMALIS_ESSAI_MODELE_WHISPER));

describe('IA7 — « transcrire » dans un vrai serveur produit', () => {
  const resultats: Record<string, Record<string, any>> = {};

  beforeAll(() => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-serveur-ia7');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'carnet', source: 'carnet.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'scenario.mjs'), SCENARIO);
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    for (const base of BASES) {
      resultats[base] = JSON.parse(execFileSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test', BASE_ESSAI: base } }).trim().split('\n').at(-1)!);
    }
  }, 900_000);

  describe.each(BASES)('base : %s', (base) => {
    const r = () => resultats[base]!;

    // Une action refusée répond 400 avec le message, comme pour les outils IA (409 seulement si la fiche a changé entre-temps).
    it('sans HUMALIS_TRANSCRIPTION_ADRESSE : refus clair, rien n’est parti, la fiche ne change pas', () => {
      expect(r().envoi).toBe(201);
      expect(r().sansReglage).toEqual({ statut: 400, corps: { erreur: "la transcription n'est pas réglée sur ce serveur : renseignez HUMALIS_TRANSCRIPTION_ADRESSE dans le .env (un service au format /v1/audio/transcriptions)." } });
      expect(r().recuesSansReglage).toBe(0);
    });

    it('avec le réglage : le son part en multipart (fichier, langue, modèle, json), la clé en en-tête, le texte nettoyé est rangé', () => {
      expect(r().transcrit.statut).toBe(200);
      expect(r().transcrit.corps.texte).toBe('Bonjour tout le monde.');
      expect(r().apres).toBe('Bonjour tout le monde.');
      expect(r().envoi1).toEqual({ chemin: '/v1/audio/transcriptions', methode: 'POST', multipart: true, autorisation: 'Bearer cle-essai-123' });
      expect(r().champs).toEqual({ langue: true, format: true, modele: true, fichier: true, octets: true, cleDansLeCorps: false });
    });

    it('un refus ou une réponse illisible du service est un refus ; la fiche garde son texte', () => {
      expect(r().refusService).toEqual({ statut: 400, corps: { erreur: 'le service de transcription a refusé ce son (statut 400 : format non pris en charge).' } });
      expect(r().illisible).toEqual({ statut: 400, corps: { erreur: 'la réponse du service de transcription est illisible.' } });
      expect(r().texteGarde).toBe('Bonjour tout le monde.');
    });

    it('un autre compte ne transcrit pas la fiche d’Awa, et rien ne part au service', () => {
      expect([403, 404]).toContain(r().autreCompte);
      expect(r().recuesAutreCompte).toBe(0);
    });

    it('les sons refusés avant de partir : pas un son, vide, plus de 10 minutes, plus de 25 Mo ; 3 minutes passent', () => {
      expect(r().pasUnSon).toEqual({ statut: 400, corps: { erreur: "ce fichier n'est pas un son : on transcrit un WAV, MP3, FLAC, Ogg, M4A ou WebM." } });
      expect(r().vide).toEqual({ statut: 400, corps: { erreur: 'le son à transcrire est vide.' } });
      expect(r().troisMinutes).toBe(200);
      expect(r().onzeMinutes).toEqual({ statut: 400, corps: { erreur: 'le son à transcrire dure plus de 10 minutes.' } });
      expect(r().trop).toEqual({ statut: 400, corps: { erreur: 'le son à transcrire dépasse 25 Mo.' } });
      expect(r().partisDesRefus).toBe(1);
    });

    it('le service ne répond plus : refus clair', () => {
      expect(r().panne).toEqual({ statut: 400, corps: { erreur: 'le service de transcription ne répond pas : réessayez plus tard.' } });
    });

    if (base === 'memoire') {
      it('le réglage et les outils du module : adresses fausses, clé en http hors de cette machine, sons reconnus', () => {
        expect(r().reglages.vide).toBe(true);
        expect(r().reglages.pasUneAdresse.faux).toContain('adresse complète');
        expect(r().reglages.ftp.faux).toContain('https:// ou http://');
        expect(r().reglages.cleEnHttp.faux).toContain('https:// pour recevoir la clé');
        expect(r().reglages.cleEnHttpLocal).toEqual({ adresse: 'http://localhost:8080/v1/audio/transcriptions', modele: '', cle: 'k' });
        expect(r().reglages.motDePasse.faux).toContain('ni de mot de passe');
        expect(r().genres).toEqual(['wav', 'flac', 'ogg', 'mp3', 'mp3', 'mp4', 'webm', null]);
        expect(r().duree).toBe(3);
        expect(r().nettoye).toBe('Oui merci.');
      });

      it.skipIf(!REEL)('le vrai whisper.cpp (whisper-server) transcrit une vraie phrase française envoyée au serveur', () => {
        expect(r().reel.statut).toBe(200);
        expect(r().reel.corps.texte).toMatch(/je voudrais réserver une table pour deux personnes/i);
      });
    }
  });
});

describe('IA7 — « transcrire » dans le serveur : le projet produit', () => {
  it('le module, le .env.exemple et la vérification au démarrage ne sont écrits que si le serveur transcrit', () => {
    const avec = genererProjetServeur(compiler(SOURCE).application!.serveurs[0]!, { nom: 'carnet', source: 'carnet.humalis' });
    expect(avec.has('src/humalis/transcription.ts')).toBe(true);
    expect(avec.get('.env.exemple')).toContain('HUMALIS_TRANSCRIPTION_ADRESSE=');
    expect(avec.get('src/demarrer.ts')).toContain('reglageTranscription(process.env)');
    expect(avec.get('src/serveur.ts')).toContain('await transcrireHumalis(');
    // La transcription sort de la transaction, comme un appel à l'IA (règle 6).
    expect(avec.get('src/serveur.ts')).toContain('la fiche a été modifiée pendant la transcription : réessayez.');
    const sans = genererProjetServeur(compiler(SOURCE.replace(/        connecte peut faire[\s\S]*$/, '')).application!.serveurs[0]!, { nom: 'carnet', source: 'carnet.humalis' });
    expect(sans.has('src/humalis/transcription.ts')).toBe(false);
    expect(sans.get('.env.exemple')).not.toContain('HUMALIS_TRANSCRIPTION');
    expect(sans.get('src/demarrer.ts')).not.toContain('reglageTranscription');
  });

  it('dans une tâche planifiée ou « quand … est cree », la même phrase est permise', () => {
    const base = SOURCE.replace(/        connecte peut faire[\s\S]*$/, '');
    const creation = `${base}        quand memo est cree :
            transcrire memo.audio dans dit
            changer memo.texte par dit
`;
    const tache = `${base}    tous les jours a 7 h :
        pour chaque m dans memo ou texte est "" :
            transcrire m.audio dans dit
            changer m.texte par dit
`;
    for (const source of [creation, tache]) {
      const { application, diagnostics } = compiler(source);
      expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
      expect(genererProjetServeur(application!.serveurs[0]!, { nom: 'carnet', source: 'carnet.humalis' }).get('src/serveur.ts')).toContain('await transcrireHumalis(');
    }
  });
});
