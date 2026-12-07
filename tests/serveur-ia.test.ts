import { beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

/**
 * Étape IA0, sur un VRAI serveur produit, construit et lancé : la route IA passe par @astratra/ai, contre un faux
 * service local au format compatible OpenAI. Les protections d'avant restent (session, droit, CSRF, plafond, https
 * avec une clé) ; les IA nommées répondent ; un nom inconnu et une IA nommée sans réglage sont refusés.
 */
const SOURCE = `serveur "boutique" :
    roles gerant
    ia
    ia "rapide"
    ia "vision"
    seul gerant peut demander a ia
    donnee resa :
        total : nombre
    route "resas" :
        seul gerant peut lire resa
        seul gerant peut modifier resa

page "accueil" :
    titre "Accueil"
`;

const SCENARIO = String.raw`
import { createServer } from 'node:http';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';

// Le faux service : /bon et /rapide répondent en flux ; chaque demande reçue est notée.
const recues = [];
const service = createServer((req, res) => {
  let corps = '';
  req.on('data', (d) => (corps += d));
  req.on('end', () => {
    recues.push({ chemin: req.url, autorisation: req.headers.authorization ?? null, corps: JSON.parse(corps || '{}') });
    const morceaux = req.url.startsWith('/rapide/') ? ['Vite ', 'fait'] : ['Bon', 'jour ', 'à vous'];
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    for (const t of morceaux) res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: t } }] }) + '\n\n');
    res.end('data: [DONE]\n\n');
  });
});
await new Promise((pret) => service.listen(0, '127.0.0.1', pret));
const ia = 'http://127.0.0.1:' + service.address().port;
process.env.HUMALIS_IA_ADRESSE = ia + '/bon/v1';
process.env.HUMALIS_IA_MODELE = 'grand';
process.env.HUMALIS_IA_CLE = 'cle-du-service-essai';
process.env.HUMALIS_IA_RAPIDE_ADRESSE = ia + '/rapide/v1';
process.env.HUMALIS_IA_RAPIDE_MODELE = 'petit';
process.env.HUMALIS_IA_PAR_HEURE = '5';

const secret = 'Essai-Solide-2026!';
const usersStore = createMemoryUsersStore();
const passwordHash = await hashPassword(secret);
await usersStore.create({ email: 'gerant@essai.test', role: 'gerant', passwordHash });
await usersStore.create({ email: 'awa@essai.test', role: 'user', passwordHash });
const stockages = { resa: creerStockageMemoire() };
const lancer = async () => {
  const ecoute = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages }).listen(0);
  await new Promise((pret) => ecoute.once('listening', pret));
  return { ecoute, base: 'http://127.0.0.1:' + ecoute.address().port };
};
const { ecoute, base } = await lancer();
const json = { 'content-type': 'application/json' };
const connexion = async (email, ou = base) => fetch(ou + '/auth/login', { method: 'POST', headers: json, body: JSON.stringify({ email, password: secret }) });
const jeton = async (email, ou = base) => (await (await connexion(email, ou)).json()).data.token;
const gerant = { ...json, authorization: 'Bearer ' + (await jeton('gerant@essai.test')) };
const awa = { ...json, authorization: 'Bearer ' + (await jeton('awa@essai.test')) };
// Ce que reçoit la page : le statut, le texte rassemblé des morceaux { t }, et l'erreur s'il y en a une.
const demander = async (entetes, corps, ou = base) => {
  const reponse = await fetch(ou + '/auth/ia', { method: 'POST', headers: entetes, body: JSON.stringify(corps) });
  const brut = await reponse.text();
  if (!(reponse.headers.get('content-type') ?? '').includes('text/event-stream')) return { statut: reponse.status, corps: (() => { try { return JSON.parse(brut); } catch { return brut; } })() };
  const messages = brut.split('\n\n').filter(Boolean).map((b) => JSON.parse(b.replace(/^data: /, '')));
  return { statut: reponse.status, texte: messages.map((m) => m.t ?? '').join(''), morceaux: messages.length, erreur: messages.find((m) => m.erreur)?.erreur ?? null };
};

// La session par cookie (comme la page web) : sans le jeton CSRF, refusée.
const ouverte = await connexion('gerant@essai.test');
const cookies = ouverte.headers.getSetCookie().map((c) => c.split(';')[0]);
const csrf = cookies.find((c) => c.startsWith('astratra_csrf='));
const cookie = cookies.join('; ');

const r = {
  sansSession: await demander(json, { question: 'Bonjour ?' }),
  sansDroit: await demander(awa, { question: 'Bonjour ?' }),
  sansNom: await demander(gerant, { question: 'Bonjour ?' }),
  serviceSansNom: recues.at(-1),
  rapide: await demander(gerant, { question: 'Vite ?', ia: 'rapide' }),
  serviceRapide: recues.at(-1),
  inconnue: await demander(gerant, { question: 'x', ia: 'autre' }),
  prototype: await demander(gerant, { question: 'x', ia: '__proto__' }),
  visionSansReglage: await demander(gerant, { question: 'x', ia: 'vision' }),
  cookieSansCsrf: await demander({ ...json, cookie }, { question: 'Bonjour ?' }),
  cookieAvecCsrf: await demander({ ...json, cookie, 'x-csrf-token': csrf?.split('=')[1] ?? '' }, { question: 'Bonjour ?' }),
};
r.quatrieme = await demander(gerant, { question: 'encore', ia: 'rapide' });
r.cinquieme = await demander(gerant, { question: 'encore' });
r.plafond = await demander(gerant, { question: 'encore' });
r.appelsAuService = recues.length;

// Une clé vers une adresse http extérieure : refusée sans rien envoyer, même pour une IA nommée.
process.env.HUMALIS_IA_RAPIDE_ADRESSE = 'http://ia.exemple.fr/v1';
process.env.HUMALIS_IA_RAPIDE_CLE = 'cle-du-service-essai';
const autre = await lancer();
r.cleEnClair = await demander({ ...json, authorization: 'Bearer ' + (await jeton('gerant@essai.test', autre.base)) }, { question: 'x', ia: 'rapide' }, autre.base);
r.appelsApres = recues.length;
autre.ecoute.close();
ecoute.close();
service.close();
console.log(JSON.stringify(r));
`;

describe('la route IA d’un vrai serveur produit, sur @astratra/ai', () => {
  let r: Record<string, any>;

  beforeAll(() => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const dossier = dossierDEssai('humalis-serveur-ia');
    rmSync(join(dossier, 'src'), { recursive: true, force: true });
    rmSync(join(dossier, 'dist'), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' })) {
      mkdirSync(dirname(join(dossier, chemin)), { recursive: true });
      writeFileSync(join(dossier, chemin), contenu);
    }
    writeFileSync(join(dossier, 'scenario.mjs'), SCENARIO);
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    r = JSON.parse(execFileSync('node', ['scenario.mjs'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, NODE_ENV: 'test' } }).trim().split('\n').at(-1)!);
  }, 600_000);

  it('sans session : 401 ; sans le droit « seul gerant peut demander a ia » : 403', () => {
    expect(r.sansSession.statut).toBe(401);
    expect(r.sansDroit.statut).toBe(403);
  });

  it('l’IA sans nom répond au fil de l’eau ; la clé part au service, jamais à la page', () => {
    expect(r.sansNom).toMatchObject({ statut: 200, texte: 'Bonjour à vous', erreur: null });
    expect(r.sansNom.morceaux).toBeGreaterThanOrEqual(2);
    expect(r.serviceSansNom).toMatchObject({ chemin: '/bon/v1/chat/completions', autorisation: 'Bearer cle-du-service-essai' });
    expect(r.serviceSansNom.corps).toEqual({ model: 'grand', messages: [{ role: 'user', content: 'Bonjour ?' }], stream: true });
    expect(JSON.stringify(r.sansNom)).not.toContain('cle-du-service-essai');
  });

  it('« ia "rapide" » répond avec ses propres réglages, sans la clé de l’autre', () => {
    expect(r.rapide).toMatchObject({ statut: 200, texte: 'Vite fait', erreur: null });
    expect(r.serviceRapide).toMatchObject({ chemin: '/rapide/v1/chat/completions', autorisation: null });
    expect(r.serviceRapide.corps.model).toBe('petit');
  });

  it('un nom d’IA inconnu : 400 ; une IA nommée sans réglage : 503, le message dit ses variables', () => {
    expect(r.inconnue).toEqual({ statut: 400, corps: { erreur: "cette IA n'existe pas sur ce serveur" } });
    expect(r.prototype).toEqual({ statut: 400, corps: { erreur: "cette IA n'existe pas sur ce serveur" } });
    expect(r.visionSansReglage).toEqual({ statut: 503, corps: { erreur: "l'IA « vision » n'est pas réglée sur ce serveur : renseignez HUMALIS_IA_VISION_ADRESSE et HUMALIS_IA_VISION_MODELE dans le .env" } });
  });

  it('la session par cookie sans jeton CSRF est refusée ; avec, elle passe', () => {
    expect(r.cookieSansCsrf.statut).toBe(403);
    expect(r.cookieAvecCsrf).toMatchObject({ statut: 200, texte: 'Bonjour à vous' });
  });

  it('le plafond par compte et par heure compte toutes les IA ; les refus avant le service ne comptent pas', () => {
    expect(r.quatrieme.statut).toBe(200);
    expect(r.cinquieme.statut).toBe(200);
    expect(r.plafond).toEqual({ statut: 429, corps: { erreur: "vous avez posé beaucoup de questions : réessayez dans l'heure" } });
    expect(r.appelsAuService).toBe(5);
  });

  it('une clé vers une adresse http extérieure : 503, et rien ne part', () => {
    expect(r.cleEnClair.statut).toBe(503);
    expect(r.cleEnClair.corps.erreur).toContain('HUMALIS_IA_RAPIDE_ADRESSE doit commencer par https:// pour recevoir la clé');
    expect(r.appelsApres).toBe(r.appelsAuService);
  });
});
