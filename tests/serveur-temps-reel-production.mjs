// Le temps réel d'un projet en services, de bout en bout, lancé comme en production :
//   node serveur-temps-reel-production.mjs <dossier du projet produit> [port de départ]
// Sans port de départ, le système choisit des ports libres (tests/aide-ports.ts).
// Chaque service est lancé par « npm start » avec NODE_ENV=production, derrière le relais « entree » (HUMALIS_RELAIS=1,
// écoute sur 127.0.0.1), et le relais par « npm start » aussi. Chaque geste du temps réel (liste en direct, websocket,
// discussion, jeton de réunion, salon) est joué deux fois : sur le service, puis par la seule adresse du relais.
// BASE=postgres://…/{nom} : une base PostgreSQL par service (les annonces passent alors par la base) ; sinon, en
// mémoire. La dernière ligne écrite est un relevé JSON.
import { spawn } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { request } from 'node:http';
import { attendrePret, portsLibres } from './aide-ports.ts';

const racine = process.argv[2];
const libres = process.argv[3] ? [0, 1, 2].map((i) => Number(process.argv[3]) + i) : await portsLibres(3);
const paire = () => generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const b64 = (t) => Buffer.from(t).toString('base64');
const jetons = paire();
// Les signatures entre services sont hybrides (politique par défaut) : chaque service a une clé ES256 et une ML-DSA-65.
const encodage = { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } };
const double = () => {
  const ec = paire();
  const ml = generateKeyPairSync('ml-dsa-65', encodage);
  return { privateKey: ec.privateKey + '\u0000' + ml.privateKey, publicKey: ec.publicKey + '\u0000' + ml.publicKey };
};
const deux = (pems) => pems.split('\u0000').map(b64).join(',');
const cles = { comptes: double(), notes: double() };
const ports = { comptes: libres[0], notes: libres[1], entree: libres[2] };
const MOT_DE_PASSE = 'Essai-Solide-2026!';
// Le serveur de réunions est celui que choisit celui qui déploie : ici, de simples valeurs d'essai (aucun service imposé).
const REUNIONS = { HUMALIS_REUNIONS_ADRESSE: 'wss://reunions.essai.test', HUMALIS_REUNIONS_CLE: 'cle-reunions-essai', HUMALIS_REUNIONS_SECRET: 'secret-reunions-essai-assez-long-pour-hs256' };
const commun = {
  NODE_ENV: 'production',
  HUMALIS_RELAIS: '1',
  HUMALIS_ECOUTE: '127.0.0.1',
  HUMALIS_LIMITE_API: '100000',
  HUMALIS_SERVICE_COMPTES: 'http://127.0.0.1:' + ports.comptes,
  HUMALIS_SERVICE_NOTES: 'http://127.0.0.1:' + ports.notes,
  HUMALIS_SERVICE_COMPTES_CLE: deux(cles.comptes.publicKey),
  HUMALIS_SERVICE_NOTES_CLE: deux(cles.notes.publicKey),
  HUMALIS_COMPTES_CLE_PUBLIQUE: b64(jetons.publicKey),
};
const env = {
  comptes: { ...REUNIONS, JWT_SECRET: 'j'.repeat(40), HUMALIS_COMPTES_CLE_PRIVEE: b64(jetons.privateKey), HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: MOT_DE_PASSE, HUMALIS_SERVICE_CLE_PRIVEE: deux(cles.comptes.privateKey) },
  notes: { JWT_SECRET: 'j'.repeat(40), HUMALIS_SERVICE_CLE_PRIVEE: deux(cles.notes.privateKey) },
  entree: {},
};
const baseDe = (nom) => (process.env.BASE && nom !== 'entree' ? { DATABASE_URL: process.env.BASE.replace('{nom}', 'tempsreel_' + nom + (process.env.SUFFIXE ?? '')) } : {});
// Comme celui qui déploie : NODE_ENV vient de l'environnement donné ici (vitest règle « test »).
const { NODE_ENV: _sansNodeEnv, ...environnement } = process.env;
const enfants = [];
const journaux = {};
/** Chaque processus lancé écrit « prêt » quand il écoute : un port pris l'arrête, et l'essai échoue aussitôt. */
const prets = [];
for (const nom of Object.keys(ports)) {
  // Le relais est la façade : aucun autre relais devant lui, donc pas de HUMALIS_RELAIS (il écrit lui-même l'adresse du visiteur).
  const { HUMALIS_RELAIS: _relais, ...communEntree } = commun;
  const e = spawn('npm', ['start', '--silent'], { cwd: racine + '/' + nom, detached: true, env: { ...environnement, ...(nom === 'entree' ? communEntree : commun), ...env[nom], ...baseDe(nom), PORT: String(ports[nom]) } });
  journaux[nom] = '';
  e.stdout.on('data', (d) => (journaux[nom] += d));
  e.stderr.on('data', (d) => (journaux[nom] += d));
  enfants.push(e);
  prets.push(attendrePret(e, nom));
}
const tousPrets = Promise.all(prets);
tousPrets.catch(() => undefined);
const adresse = (nom) => 'http://127.0.0.1:' + ports[nom];
const pause = (ms) => new Promise((p) => setTimeout(p, ms));
const json = { 'content-type': 'application/json' };
const r = {};

/** Une demande de WebSocket écrite à la main : le statut de la réponse (101 si elle est acceptée). */
const statutWs = (base, chemin, entetes = {}) => new Promise((ok) => {
  const q = request(base + chemin, { headers: { connection: 'Upgrade', upgrade: 'websocket', 'sec-websocket-version': '13', 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==', ...entetes } });
  q.on('upgrade', (_res, socket) => { socket.destroy(); ok(101); });
  q.on('response', (res) => { res.resume(); ok(res.statusCode); });
  q.on('error', () => ok(0));
  q.setTimeout(5000, () => { q.destroy(); ok(-1); });
  q.end();
});

/** Un client WebSocket : ce qu'il reçoit, et ce qu'il envoie. */
const client = (url, entetes = {}) => new Promise((ok) => {
  const ws = new WebSocket(url, { headers: entetes });
  const c = { ws, recus: [] };
  c.envoyer = (m) => ws.send(typeof m === 'string' ? m : JSON.stringify(m));
  c.attendre = async (choisir, delai = 4000) => {
    const fin = Date.now() + delai;
    while (Date.now() < fin) {
      const trouve = c.recus.find(choisir);
      if (trouve !== undefined) return trouve;
      await pause(10);
    }
    return undefined;
  };
  ws.onmessage = (e) => c.recus.push(e.data);
  ws.onopen = () => ok(c);
  ws.onerror = () => ok(null);
  setTimeout(() => ok(null), 5000);
});

/** Une écoute « en direct » (text/event-stream) : elle dit si une annonce « change » arrive. */
const ecoute = async (url, entetes = {}) => {
  const controle = new AbortController();
  const reponse = await fetch(url, { headers: entetes, signal: controle.signal }).catch(() => null);
  const e = { statut: reponse?.status ?? 0, texte: '' };
  if (reponse?.ok && reponse.body) {
    void (async () => {
      const lecteur = reponse.body.getReader();
      const decodeur = new TextDecoder();
      try {
        for (;;) {
          const { value, done } = await lecteur.read();
          if (done) break;
          e.texte += decodeur.decode(value, { stream: true });
        }
      } catch {
        // Fermée à la fin de l'essai.
      }
    })();
  }
  e.change = async (delai = 4000) => {
    const fin = Date.now() + delai;
    while (Date.now() < fin && !e.texte.includes('data: change')) await pause(20);
    return e.texte.includes('data: change');
  };
  e.fermer = () => controle.abort();
  return e;
};

/** La vérification d'un jeton HS256 (celui que reçoit le serveur de réunions), sans dépendance. */
async function jetonValable(jeton, secret) {
  const { createHmac } = await import('node:crypto');
  const [entete, corps, signature] = String(jeton).split('.');
  const attendue = createHmac('sha256', secret).update(entete + '.' + corps).digest('base64url');
  return attendue === signature ? JSON.parse(Buffer.from(corps, 'base64url').toString('utf8')) : null;
}

/** Les gestes du temps réel, joués à une adresse : celle d'un service, ou celle du relais. */
async function jouer(nom, base, baseNotes) {
  const s = {};
  const jeton = (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: 'admin@essai.test', password: MOT_DE_PASSE }) })).json().catch(() => ({})))?.data?.token;
  s.connexion = typeof jeton === 'string';
  const auth = { authorization: 'Bearer ' + jeton };

  // Une liste lue en direct, chez le service des notes.
  const notes = await ecoute(baseNotes + '/api/notes/direct');
  s.notesEcoute = notes.statut;
  await pause(300);
  s.noteCreee = (await fetch(baseNotes + '/api/notes', { method: 'POST', headers: { ...json, ...auth }, body: JSON.stringify({ texte: 'note ' + nom }) })).status;
  s.noteAnnoncee = await notes.change();
  notes.fermer();

  // Le websocket « echo » du service des notes.
  const echo = await client(baseNotes.replace('http', 'ws') + '/ws/echo');
  s.echoOuvert = echo !== null;
  if (echo) {
    echo.envoyer('bonjour');
    s.echo = (await echo.attendre((m) => String(m).includes('bonjour'))) ?? null;
    echo.ws.close();
  }

  // La discussion de groupe : deux sessions écoutent, l'une écrit, l'autre est prévenue.
  const autre = (await (await fetch(base + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email: 'admin@essai.test', password: MOT_DE_PASSE }) })).json().catch(() => ({})))?.data?.token;
  const discussion = await ecoute(base + '/api/discussions_equipe_messages/direct', { authorization: 'Bearer ' + autre });
  s.discussionEcoute = discussion.statut;
  await pause(300);
  const envoi = await fetch(base + '/api/discussions_equipe_messages', { method: 'POST', headers: { ...json, ...auth }, body: JSON.stringify({ conversation: 'moi', texte: 'bonjour ' + nom }) });
  s.messageEnvoye = envoi.status;
  s.messageAnnonce = await discussion.change();
  discussion.fermer();
  const conversations = await fetch(base + '/api/discussions_equipe_conversations', { headers: auth });
  s.conversations = conversations.status;
  // La seconde session lit la conversation (le même compte admin : « dernier » écarte ses propres messages).
  const lu = await fetch(base + '/api/discussions_equipe_vue/moi', { headers: { authorization: 'Bearer ' + autre } });
  s.dernierMessage = lu.ok ? ((await lu.json()).messages ?? []).at(-1)?.texte : lu.status;

  // Le jeton de réunion : signé avec la clé et le secret du serveur de réunions choisi, pour la seule salle demandée.
  const salle = await fetch(base + '/api/salles_jeton', { method: 'POST', headers: { ...json, ...auth }, body: JSON.stringify({ salle: 'conseil' }) });
  s.salleJeton = salle.status;
  if (salle.ok) {
    const corps = await salle.json();
    const lue = await jetonValable(corps.jeton, REUNIONS.HUMALIS_REUNIONS_SECRET);
    s.reunion = { adresse: corps.adresse, signe: lue !== null, cle: lue?.iss, salle: lue?.video?.room, rejoindre: lue?.video?.roomJoin, duree: lue ? lue.exp - lue.nbf : null };
  }
  s.salleSansSession = (await fetch(base + '/api/salles_jeton', { method: 'POST', headers: json, body: JSON.stringify({ salle: 'conseil' }) })).status;

  // Le salon du multijoueur : deux joueurs, la bienvenue, l'état partagé, un troisième refusé (salon plein).
  const wsBase = base.replace('http', 'ws');
  s.salonGardes = {
    sansOrigine: await statutWs(base, '/humalis/salons/arene'),
    // Une page servie à l'adresse que le visiteur a demandée (le relais, ou le service seul) : même origine.
    memeOrigine: await statutWs(base, '/humalis/salons/arene', { origin: base }),
    autreSite: await statutWs(base, '/humalis/salons/arene', { origin: 'https://ailleurs.exemple' }),
    inconnu: await statutWs(base, '/humalis/salons/rien'),
  };
  // Un client qui écrit lui-même l'hôte transmis (seul le relais compte : un navigateur ne peut pas l'écrire, et le
  // relais le remplace par l'hôte que le client a demandé).
  s.salonHoteInvente = await statutWs(base, '/humalis/salons/arene', { origin: 'https://ailleurs.exemple', 'x-forwarded-host': 'ailleurs.exemple' });
  s.salonHoteInventeAutre = await statutWs(base, '/humalis/salons/arene', { origin: 'https://ailleurs.exemple', 'x-forwarded-host': base.replace(/^http:\/\//, '') + ', ailleurs.exemple' });
  const a = await client(wsBase + '/humalis/salons/arene');
  s.salonOuvert = a !== null;
  if (a) {
    a.envoyer({ t: 'entrer', mode: 'creer' });
    const entreeA = JSON.parse((await a.attendre((m) => JSON.parse(m).t === 'entre')) ?? '{}');
    const b = await client(wsBase + '/humalis/salons/arene');
    b.envoyer({ t: 'entrer', mode: 'code', code: entreeA.code });
    const entreeB = JSON.parse((await b.attendre((m) => JSON.parse(m).t === 'entre')) ?? '{}');
    s.salonMemeCode = entreeB.code === entreeA.code && typeof entreeA.code === 'string';
    s.bienvenue = (await a.attendre((m) => JSON.parse(m).t === 'ev' && JSON.parse(m).n === 'bienvenue')) !== undefined;
    a.envoyer({ t: 'etat', d: { x: 5, y: 7 } });
    const vu = await b.attendre((m) => JSON.parse(m).t === 'etats' && (JSON.parse(m).j ?? []).some((x) => x.id === entreeA.id && x.d?.x === 5));
    s.etatVuParB = vu !== undefined;
    const c = await client(wsBase + '/humalis/salons/arene');
    c.envoyer({ t: 'entrer', mode: 'code', code: entreeA.code });
    s.salonPlein = JSON.parse((await c.attendre((m) => JSON.parse(m).t === 'refus')) ?? '{}').code ?? null;
    for (const x of [a, b, c]) x.ws.close();
  }
  return s;
}

try {
  // Chacun à l'écoute sur son port, puis prêt : /sante du relais répond 200 quand tous les services répondent prêt.
  await tousPrets;
  let pret = false;
  for (let i = 0; i < 300 && !pret; i++) {
    pret = await fetch(adresse('entree') + '/sante').then((x) => x.ok, () => false);
    if (!pret) await pause(200);
  }
  if (!pret) throw new Error('les services ne démarrent pas');
  // En production, derrière le relais, chaque service n'écoute que la machine.
  r.production = { comptes: /prêt|écoute/.test(journaux.comptes), notes: /prêt|écoute/.test(journaux.notes) };
  r.service = await jouer('service', adresse('comptes'), adresse('notes'));
  r.relais = await jouer('relais', adresse('entree'), adresse('entree'));
  console.log(JSON.stringify(r));
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur) + '\n' + JSON.stringify(journaux).slice(-4000);
  console.log(JSON.stringify(r));
  process.exitCode = 1;
} finally {
  // « npm start » lance node : tout le groupe de processus s'arrête.
  // Un arrêt propre attend la fin des requêtes en cours ; ce qui reste ensuite est arrêté de force.
  for (const signal of ['SIGTERM', 'SIGKILL']) {
    for (const e of enfants) {
      try {
        process.kill(-e.pid, signal);
      } catch {
        // Déjà arrêté.
      }
    }
    await pause(500);
  }
  process.exit();
}
