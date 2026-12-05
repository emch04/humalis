// Revue de sécurité de la 4.0.0, zone 1 (le serveur produit) : ce que partagent les scénarios d'attaque.
// Un scénario lance le serveur produit comme « npm start » (la même commande, NODE_ENV=production), l'attaque par
// le réseau, et écrit un relevé JSON sur sa dernière ligne.
import { spawn } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { createServer as serveurHttp } from 'node:http';
import { createServer as serveurTcp, connect } from 'node:net';
import { join } from 'node:path';
import { attendrePret, portsLibres } from '../aide-ports.ts';

export const MOT_DE_PASSE = 'Essai-Solide-2026!';
export const ADMIN = 'admin@essai.test';
export const SECRET_PAIEMENT = 'secret-de-paiement-de-32-caracteres-au-moins';
export const json = { 'content-type': 'application/json' };
export const pause = (ms) => new Promise((fin) => setTimeout(fin, ms));

/**
 * Un faux serveur d'envoi, sur cette machine : il garde chaque e-mail reçu (destinataires et texte entier).
 * « delaiMs » : le temps qu'il met à prendre un e-mail, comme un serveur d'envoi lointain.
 */
export async function fauxSmtp(delaiMs = 0) {
  const messages = [];
  const serveur = serveurTcp((socket) => {
    let attente = '';
    let corps = null;
    let courant = { a: [], brut: '' };
    socket.write('220 essai ESMTP\r\n');
    socket.on('error', () => undefined);
    socket.on('data', (morceau) => {
      attente += morceau.toString('utf8');
      let fin;
      while ((fin = attente.indexOf('\r\n')) >= 0) {
        const ligne = attente.slice(0, fin);
        attente = attente.slice(fin + 2);
        if (corps !== null) {
          if (ligne === '.') {
            courant.brut = corps.join('\r\n');
            // Le texte décodé (« quoted-printable ») : les liens s'y lisent d'un seul tenant.
            courant.texte = courant.brut.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));
            messages.push(courant);
            courant = { a: [], brut: '' };
            corps = null;
            setTimeout(() => socket.write('250 pris\r\n'), delaiMs);
          } else corps.push(ligne);
          continue;
        }
        const mot = ligne.split(' ')[0].toUpperCase();
        if (mot === 'EHLO') socket.write('250 essai\r\n');
        else if (mot === 'RCPT') {
          courant.a.push(ligne.replace(/^RCPT TO:\s*<?/i, '').replace(/>.*$/, ''));
          socket.write('250 bien\r\n');
        } else if (mot === 'DATA') {
          corps = [];
          socket.write('354 allez-y\r\n');
        } else if (mot === 'QUIT') socket.end('221 au revoir\r\n');
        else socket.write('250 bien\r\n');
      }
    });
  });
  await new Promise((pret) => serveur.listen(0, '127.0.0.1', pret));
  return {
    port: serveur.address().port,
    messages,
    /** Attend le prochain e-mail pour cette adresse, et le rend. */
    async pour(adresse, depuis = 0) {
      for (let i = 0; i < 100; i++) {
        const trouve = messages.slice(depuis).find((m) => m.a.includes(adresse));
        if (trouve) return trouve;
        await pause(100);
      }
      throw new Error('aucun e-mail pour ' + adresse);
    },
    fermer: () => serveur.close(),
  };
}

/** Un faux relais de paiement : il note chaque demande, et répond par une page de paiement. */
export async function fauxRelais() {
  const demandes = [];
  const serveur = serveurHttp((req, res) => {
    let corps = '';
    req.on('data', (d) => (corps += d));
    req.on('end', () => {
      try {
        demandes.push(JSON.parse(corps));
      } catch {
        demandes.push({ brut: corps });
      }
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ url: 'https://paiement.essai.test/page' }));
    });
  });
  await new Promise((pret) => serveur.listen(0, '127.0.0.1', pret));
  return { port: serveur.address().port, demandes, fermer: () => serveur.close() };
}

/** L'en-tête signé d'un rappel de paiement, comme le relais l'écrit. */
export const signaturePaiement = (corps, secondes = Math.floor(Date.now() / 1000), secret = SECRET_PAIEMENT) =>
  `t=${secondes},v1=${createHmac('sha256', secret).update(`${secondes}.${corps}`).digest('hex')}`;

const enfants = [];
const groupes = [];

/**
 * Lance une commande dans son propre groupe de processus (« npm start » par exemple) : npm lance le serveur comme un
 * petit-enfant, que seul l'arrêt du groupe entier atteint. Le groupe est arrêté aussi par toutArreter.
 */
export function lancerGroupe(commande, args, options) {
  const enfant = spawn(commande, args, { ...options, detached: true });
  groupes.push(enfant);
  return enfant;
}

/** Arrête tout le groupe d'un processus lancé par lancerGroupe (npm et le serveur qu'il a lancé), et attend sa fin. */
export async function arreterGroupe(enfant) {
  if (!enfant?.pid) return;
  const fini = enfant.exitCode !== null || enfant.signalCode !== null;
  try {
    process.kill(-enfant.pid, 'SIGKILL');
  } catch {
    // Le groupe n'existe plus.
  }
  if (!fini) await new Promise((fin) => (enfant.exitCode !== null || enfant.signalCode !== null ? fin() : enfant.once('exit', fin)));
}

/** Arrête tous les serveurs lancés par ce scénario, groupes compris. */
export const toutArreter = async () => {
  for (const e of enfants) e.kill('SIGKILL');
  await Promise.all(groupes.splice(0).map(arreterGroupe));
};

/**
 * Lance le serveur produit du dossier, comme « npm start » en production : la même commande que le script « start »
 * de son package.json, NODE_ENV=production, sans le .env du dossier (tout vient de « env »).
 */
export async function lancer(dossier, env = {}, port) {
  port ??= (await portsLibres(1))[0];
  const { NODE_ENV: _sans, ...environnement } = process.env;
  mkdirSync(join(dossier, 'donnees'), { recursive: true });
  const enfant = spawn('node', ['--enable-source-maps', 'dist/src/demarrer.js'], {
    cwd: dossier,
    env: {
      ...environnement,
      NODE_ENV: 'production',
      JWT_SECRET: 'j'.repeat(48),
      HUMALIS_ADMIN_EMAIL: ADMIN,
      HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE,
      HUMALIS_LIMITE_API: '1000000',
      HUMALIS_LIMITE_CONNEXION: '1000000',
      HUMALIS_ADRESSE_SITE: 'https://site.essai.test',
      DATABASE_URL: '',
      HUMALIS_BASE: '',
      ...env,
      PORT: String(port),
    },
  });
  const journal = { texte: '' };
  enfant.stdout.on('data', (d) => (journal.texte += d));
  enfant.stderr.on('data', (d) => (journal.texte += d));
  enfants.push(enfant);
  await attendrePret(enfant, 'le serveur du port ' + port);
  const base = 'http://127.0.0.1:' + port;
  for (let i = 0; i < 400; i++) {
    if (await fetch(base + '/sante').then((x) => x.ok, () => false)) break;
    await pause(100);
  }
  return { base, port, journal, enfant, arreter: () => enfant.kill('SIGKILL') };
}

/** Une requête ; rend le statut, le corps (JSON si possible) et les en-têtes. */
export async function requete(base, methode, chemin, entetes = {}, corps) {
  const r = await fetch(base + chemin, {
    method: methode,
    headers: { ...(corps !== undefined ? json : {}), ...entetes },
    body: corps === undefined ? undefined : typeof corps === 'string' ? corps : JSON.stringify(corps),
    redirect: 'manual',
  });
  const texte = await r.text();
  let lu;
  try {
    lu = JSON.parse(texte);
  } catch {
    lu = texte;
  }
  return { s: r.status, j: lu, h: r.headers, texte };
}

/** Connecte un compte ; rend ses en-têtes (jeton d'accès) et le cookie de renouvellement. */
export async function connecter(base, email, password = MOT_DE_PASSE) {
  const r = await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password }) });
  const lu = await r.json();
  if (r.status !== 200) throw new Error('connexion de ' + email + ' refusée (' + r.status + ') : ' + JSON.stringify(lu));
  const cookie = (r.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
  return { entetes: { authorization: 'Bearer ' + lu.data.token }, jeton: lu.data.token, cookie, id: String(lu.data.user?.id ?? '') };
}

/** Les en-têtes d'un visiteur anonyme qui écrit : un cookie CSRF, répété dans l'en-tête (le navigateur le reçoit à sa première lecture). */
export async function visiteur() {
  const jeton = 'c'.repeat(64);
  return { cookie: 'astratra_csrf=' + jeton, 'x-csrf-token': jeton };
}

/** Le jeton d'un lien reçu par e-mail (« …#jeton=… »). */
export const jetonDuLien = (message) => /#jeton=([0-9a-f]{64})/.exec(message.texte)?.[1];

/** L'inscription libre, jusqu'au bout : le compte est créé, confirmé par le lien de son e-mail, puis connecté. */
export async function inscrire(base, smtp, email, motDePasse = MOT_DE_PASSE, champs = {}, entetes = {}) {
  const depuis = smtp.messages.length;
  entetes = { ...(await visiteur(base)), ...entetes };
  const r = await requete(base, 'POST', '/auth/inscription', entetes, { email, motDePasse, champs });
  if (r.s !== 200) throw new Error('inscription de ' + email + ' refusée (' + r.s + ') : ' + r.texte);
  const jeton = jetonDuLien(await smtp.pour(email, depuis));
  const c = await requete(base, 'POST', '/auth/confirmation', entetes, { jeton });
  if (c.s !== 200) throw new Error('confirmation de ' + email + ' refusée (' + c.s + ') : ' + c.texte);
  return connecter(base, email, motDePasse);
}

/** Une invitation par un admin (ou un gérant), acceptée par son lien : le compte choisit son mot de passe et se connecte. */
export async function inviter(base, smtp, qui, email, role, groupes = {}, motDePasse = MOT_DE_PASSE) {
  const depuis = smtp.messages.length;
  const r = await requete(base, 'POST', '/auth/invitations', qui, { email, role, groupes });
  if (r.s !== 200) throw new Error('invitation de ' + email + ' refusée (' + r.s + ') : ' + r.texte);
  const jeton = jetonDuLien(await smtp.pour(email, depuis));
  const c = await requete(base, 'POST', '/auth/reset-password', await visiteur(base), { token: jeton, password: motDePasse });
  if (c.s !== 200) throw new Error('acceptation de ' + email + ' refusée (' + c.s + ') : ' + c.texte);
  // Choisir son mot de passe ferme les jetons émis jusqu'à cette seconde : la connexion vient à la seconde suivante.
  await pause(1100);
  return connecter(base, email, motDePasse);
}

/** Une requête HTTP écrite à la main, octet par octet ; rend tout ce que le serveur a répondu avant de fermer (ou le délai). */
export function brut(port, octets, delaiMs = 1500) {
  return new Promise((fin) => {
    let recu = '';
    const socket = connect(port, '127.0.0.1', () => socket.write(octets));
    socket.on('data', (d) => (recu += d.toString('latin1')));
    socket.on('error', () => fin(recu));
    socket.on('close', () => fin(recu));
    setTimeout(() => {
      socket.destroy();
      fin(recu);
    }, delaiMs);
  });
}

/** Les réglages du serveur pour que ses e-mails partent vers le faux serveur d'envoi. */
export const envEmails = (smtp) => ({ HUMALIS_EMAILS_HOTE: '127.0.0.1', HUMALIS_EMAILS_PORT: String(smtp.port), HUMALIS_EMAILS_EXPEDITEUR: 'envoi@essai.test', HUMALIS_EMAILS_PAR_HEURE: '100000' });

/**
 * Les services d'un projet « en services » et leur relais « entree », lancés comme en production : chaque service a
 * ses deux clés (ES256 et ML-DSA-65, la politique hybride par défaut), n'écoute que cette machine, et se sait derrière
 * un relais (HUMALIS_RELAIS=1). « comptes » garde les comptes ; « env » ajoute des réglages par service.
 */
export async function lancerServices(racine, noms, env = {}) {
  const { generateKeyPairSync } = await import('node:crypto');
  const { createRequire } = await import('node:module');
  const { generateJwtKeyPair } = createRequire(join(racine, noms[0], 'package.json'))('@astratra/security');
  const encodage = { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } };
  const b64 = (t) => Buffer.from(t).toString('base64');
  const cles = Object.fromEntries(noms.map((nom) => [nom, { classique: generateKeyPairSync('ec', { namedCurve: 'P-256', ...encodage }), pq: generateKeyPairSync('ml-dsa-65', encodage) }]));
  const jetons = generateJwtKeyPair('ML-DSA-65-ES256');
  const ports = await portsLibres(noms.length + 1);
  const adresses = Object.fromEntries(noms.map((nom, i) => ['HUMALIS_SERVICE_' + nom.toUpperCase(), 'http://127.0.0.1:' + ports[i]]));
  const publiques = Object.fromEntries(noms.map((nom) => ['HUMALIS_SERVICE_' + nom.toUpperCase() + '_CLE', b64(cles[nom].classique.publicKey) + ',' + b64(cles[nom].pq.publicKey)]));
  const services = {};
  for (const [i, nom] of noms.entries()) {
    services[nom] = await lancer(join(racine, nom), {
      ...adresses,
      ...publiques,
      HUMALIS_SERVICE_CLE_PRIVEE: b64(cles[nom].classique.privateKey) + ',' + b64(cles[nom].pq.privateKey),
      HUMALIS_COMPTES_CLE_PUBLIQUE: b64(JSON.stringify(jetons.publicJwk)),
      ...(nom === 'comptes' ? { HUMALIS_COMPTES_CLE_PRIVEE: b64(JSON.stringify(jetons.privateJwk)) } : {}),
      HUMALIS_RELAIS: '1',
      HUMALIS_ECOUTE: '127.0.0.1',
      ...(env[nom] ?? {}),
    }, ports[i]);
  }
  const { NODE_ENV: _sans, ...environnement } = process.env;
  const portEntree = ports[noms.length];
  const entree = spawn('node', ['entree.mjs'], { cwd: join(racine, 'entree'), env: { ...environnement, NODE_ENV: 'production', ...adresses, ...(env.entree ?? {}), PORT: String(portEntree) } });
  enfants.push(entree);
  await attendrePret(entree, 'le relais « entree »');
  return { services, cles, jetons, entree: { base: 'http://127.0.0.1:' + portEntree, port: portEntree } };
}

/** Les vraies bases où rejouer un scénario, selon l'environnement (les mêmes variables que tests/aide-bases.ts). */
export const BASES_REELLES = [
  ['postgres', process.env.HUMALIS_ESSAI_POSTGRES],
  ['mysql', process.env.HUMALIS_ESSAI_MYSQL],
  ['mariadb', process.env.HUMALIS_ESSAI_MARIADB],
  ['documents', process.env.HUMALIS_ESSAI_DOCUMENTS],
].filter(([, adresse]) => adresse);

/**
 * Une base neuve pour un scénario : « sqlite » (un fichier du dossier), ou une vraie base créée sur le serveur de
 * l'environnement. Rend les réglages à donner au serveur produit, et de quoi effacer la base à la fin.
 */
export async function baseNeuve(genre, dossier) {
  const nom = 'revue400_' + process.pid + '_' + Date.now() + '_' + Math.floor(Math.random() * 1e6);
  if (genre === 'memoire') return { env: {}, effacer: async () => undefined };
  if (genre === 'sqlite') return { env: { HUMALIS_BASE: 'donnees/' + nom + '.sqlite' }, effacer: async () => undefined };
  const { createRequire } = await import('node:module');
  const paquet = createRequire(join(dossier, 'package.json'));
  const admin = BASES_REELLES.find(([g]) => g === genre)?.[1];
  if (!admin) throw new Error('aucune base « ' + genre + ' » dans l’environnement');
  const adresse = new URL(admin);
  adresse.pathname = '/' + nom;
  if (genre === 'postgres') {
    const pg = paquet('pg');
    const lancerSql = async (sql) => {
      const c = new pg.Client({ connectionString: admin });
      await c.connect();
      await c.query(sql);
      await c.end();
    };
    await lancerSql('CREATE DATABASE ' + nom);
    return { env: { DATABASE_URL: adresse.href }, effacer: () => lancerSql('DROP DATABASE IF EXISTS ' + nom + ' WITH (FORCE)').catch(() => undefined) };
  }
  if (genre === 'mysql' || genre === 'mariadb') {
    const mysql = paquet('mysql2/promise');
    const lancerSql = async (sql) => {
      const c = await mysql.createConnection(admin.replace(/^mariadb:/, 'mysql:'));
      await c.query(sql);
      await c.end();
    };
    await lancerSql('CREATE DATABASE ' + nom);
    return { env: { DATABASE_URL: adresse.href }, effacer: () => lancerSql('DROP DATABASE IF EXISTS ' + nom).catch(() => undefined) };
  }
  const { MongoClient } = paquet('mongodb');
  return {
    env: { DATABASE_URL: adresse.href },
    effacer: async () => {
      const c = new MongoClient(adresse.href);
      await c.db().dropDatabase().catch(() => undefined);
      await c.close();
    },
  };
}

/** Le code à six chiffres d'une application d'authentification (TOTP, SHA-1, 30 secondes), pour le secret en base 32. */
export function codeTotp(secret, quand = Date.now()) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/=+$/, '')) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const cle = Buffer.from(bits.match(/.{8}/g).map((o) => parseInt(o, 2)));
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(Math.floor(quand / 30000)));
  const h = createHmac('sha1', cle).update(compteur).digest();
  const debut = h[19] & 15;
  return String((h.readUInt32BE(debut) & 0x7fffffff) % 1e6).padStart(6, '0');
}
