import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { analyser } from '../src/lexer/lexer.js';
import { analyserSyntaxe } from '../src/parser/parser.js';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetDesktop } from '../src/cibles/desktop/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProjetServeur } from '../src/cibles/serveur/projet.js';
import { executerDansChromium } from '../src/outils/tests-web.js';
import { dossierDEssai, installerSiBesoin } from './aide-installation.js';

/**
 * L'exemple de la Zone 4 (exemples/zone-ia/). Une boutique avec un conseiller sur le serveur (lit le catalogue,
 * suit les commandes, rembourse pour un gérant après son accord), un veilleur qui résume chaque matin, les actions
 * offertes à un client MCP (OAuth), et un carnet hors ligne dont l'agent de l'appareil range les notes.
 * Les deux fichiers compilent pour chaque cible annoncée, leurs essais Humalis passent dans Chromium (IA simulée), et le
 * serveur produit de la boutique est construit (npm install, tsc) puis lancé contre un faux service d'IA.
 */

const BOUTIQUE = readFileSync('exemples/zone-ia/boutique.humalis', 'utf8');
const CARNET = readFileSync('exemples/zone-ia/carnet.humalis', 'utf8');
const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml' };

describe('l’exemple de la Zone 4 se compile pour chaque cible annoncée', () => {
  for (const [nom, source, cibles] of [['boutique', BOUTIQUE, ['web', 'desktop', 'apple', 'android', 'windows']], ['carnet', CARNET, ['web', 'desktop', 'apple', 'android', 'windows']]] as const) {
    it(`${nom} : ${cibles.join(', ')}${nom === 'boutique' ? ' et le serveur' : ''}`, () => {
      const { application, diagnostics } = compiler(source);
      expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
      for (const cible of cibles) {
        const app = pourLaCible(application!, cible);
        const options = { nom, source: `${nom}.humalis` } as never;
        const produit = cible === 'web' ? { diagnostics: [], fichiers: genererProjetMoteur(app, options) }
          : cible === 'desktop' ? { diagnostics: [], fichiers: genererProjetDesktop(app, options) }
          : cible === 'apple' ? genererProjetApple(app, options)
          : cible === 'android' ? genererProjetAndroid(app, options)
          : genererProjetWindows(app, options);
        expect(produit.diagnostics.filter((d: { gravite: string }) => d.gravite === 'erreur').map((d: { message: string }) => d.message), cible).toEqual([]);
        expect(produit.fichiers.size, cible).toBeGreaterThan(0);
      }
      if (nom === 'boutique') {
        const serveur = genererProjetServeur(application!.serveurs[0]!, { nom, source: `${nom}.humalis` });
        expect(serveur.get('src/humalis/agents.ts')).toContain('lireCompte');
        expect(serveur.get('src/humalis/mcp.ts')).toBeTruthy();
      }
    });
  }
});

const playwright = (process.env.NODE_PATH ?? '').split(':').some((d) => d && existsSync(join(d, 'playwright')));

describe.skipIf(!playwright)('les essais Humalis de l’exemple passent dans Chromium (IA simulée, sans réseau)', () => {
  for (const [nom, source, routes] of [['carnet', CARNET, []], ['boutique', BOUTIQUE, [{ adresse: '/api/aide', agent: 'conseiller' }]]] as const) {
    it(`${nom} : chaque essai du fichier`, async () => {
      const ast = analyserSyntaxe(analyser(source));
      const cas = ast.tests.map((t) => ({ fichier: `${nom}.humalis`, test: t as typeof t & { page: string } }));
      expect(cas.length).toBeGreaterThanOrEqual(2);
      const { application } = compiler(source);
      const dossier = dossierDEssai(`humalis-ia9-exemple-${nom}`);
      for (const d of ['src', 'dist', 'public']) rmSync(join(dossier, d), { recursive: true, force: true });
      for (const [chemin, contenu] of genererProjetMoteur(pourLaCible(application!, 'web'), { nom, source: `${nom}.humalis` })) {
        const complet = join(dossier, chemin);
        mkdirSync(dirname(complet), { recursive: true });
        writeFileSync(complet, contenu);
      }
      installerSiBesoin(dossier);
      execFileSync('npx', ['vite', 'build'], { cwd: dossier, stdio: 'pipe' });
      const srv = createServer((req, res) => {
        const dist = join(dossier, 'dist');
        const p = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
        const brut = join(dist, p === '/' ? 'index.html' : p);
        const f = existsSync(brut) && extname(brut) ? brut : existsSync(join(brut, 'index.html')) ? join(brut, 'index.html') : join(dist, 'index.html');
        res.writeHead(200, { 'content-type': MIME[extname(f)] ?? 'application/octet-stream' });
        res.end(readFileSync(f));
      });
      await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', () => ok()));
      try {
        const r = await executerDansChromium(dossier, `http://127.0.0.1:${(srv.address() as { port: number }).port}`, cas, true, [...routes]);
        expect(r.filter((x) => !x.succes).map((x) => `${x.test} : ${x.message}`)).toEqual([]);
        expect(new Set(r.map((x) => x.test)).size).toBe(cas.length);
      } finally {
        await new Promise<void>((ok) => srv.close(() => ok()));
      }
    }, 240_000);
  }
});

/**
 * Le scénario, lancé dans le dossier du serveur produit : le faux service d'IA (format compatible OpenAI) choisit sa
 * réponse d'après les consignes de l'agent et la question, et note ce qu'il reçoit.
 */
const SCENARIO = String.raw`
import { createServer } from 'node:http';
import { randomBytes } from 'node:crypto';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { buildAuthorizationUrl, createMcpClient, createPkceChallenge, createStreamableHttpClientTransport, discoverAuthorizationServerMetadata, discoverProtectedResourceMetadata, validateAuthorizationResponse } from '@astratra/mcp';
import { createMemoryApprovalStore } from '@astratra/agent';
import { creerServeur } from './dist/src/serveur.js';
import { ouvrirCoffre } from './dist/src/humalis/coffre.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
import { transactionMemoire } from './dist/src/humalis/logique.js';
import { magasinConversationsMemoire } from './dist/src/humalis/agents.js';

const r = {};
const etat = { cible: '', recus: [] };
const texteDe = (m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? ''));
const ia = createServer((req, res) => {
  let brut = '';
  req.on('data', (d) => (brut += d));
  req.on('end', () => {
    const c = JSON.parse(brut || '{}');
    etat.recus.push(c);
    const systeme = c.messages.filter((m) => m.role === 'system').map(texteDe).join(' ');
    const question = [...c.messages].reverse().find((m) => m.role === 'user');
    const q = question ? texteDe(question) : '';
    const aOutil = c.messages.some((m) => m.role === 'tool');
    const outil = (name, args) => res.write('data: ' + JSON.stringify({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'c' + etat.recus.length, function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: 'tool_calls' }] }) + '\n\n');
    const texte = (t) => res.write('data: ' + JSON.stringify({ choices: [{ delta: { content: t }, finish_reason: 'stop' }] }) + '\n\n');
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    if (systeme.includes('résumes en quelques lignes')) {
      if (!aOutil) outil('lire_commande', {}); else texte('Une commande est encore ouverte : le Casque bleu.');
    } else if (q.includes('Note du serveur')) {
      texte('Le remboursement est fait.');
    } else if (q.includes('vélo')) {
      if (!aOutil) outil('lire_produit', {}); else texte('Je vous conseille le Vélo rouge, à 450 €.');
    } else if (q.includes('Rembourse')) {
      if (!aOutil) outil('faire_rembourser_commande', { id: etat.cible }); else texte('Votre demande est notée.');
    } else if (q.includes('ma commande')) {
      if (!aOutil) outil('lire_commande', {}); else texte('Votre commande est en cours.');
    } else texte('Bonjour.');
    res.end('data: [DONE]\n\n');
  });
});
await new Promise((ok) => ia.listen(0, '127.0.0.1', ok));
process.env.HUMALIS_IA_RAPIDE_ADRESSE = 'http://127.0.0.1:' + ia.address().port + '/v1';
process.env.HUMALIS_IA_RAPIDE_MODELE = 'modele-essai';
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
const CLIENT = 'https://agent.exemple.test/client.json';
const RETOUR = 'http://127.0.0.1:9/retour';
process.env.HUMALIS_MCP_CLIENTS = JSON.stringify([{ client_id: CLIENT, redirect_uris: [RETOUR], client_name: 'Assistant' }]);
process.env.HUMALIS_MCP_CLIENTS_CONNUS_SEULEMENT = 'oui';
process.env.HUMALIS_LIMITE_OAUTH = '1000';

const stockages = { produit: creerStockageMemoire(), commande: creerStockageMemoire() };
const usersStore = createMemoryUsersStore();
const mdp = await hashPassword('MotDePasse!12345');
await usersStore.create({ email: 'admin@exemple.fr', passwordHash: mdp, role: 'admin' });
await usersStore.create({ email: 'gerante@exemple.fr', passwordHash: mdp, role: 'gerant' });
await usersStore.create({ email: 'alice@exemple.fr', passwordHash: mdp, role: 'membre' });
const emails = [];
let tacheFinie;
const tache = new Promise((ok) => { tacheFinie = ok; });
let prise = false;
const app = creerServeur({
  jwtSecret: 'secret-de-test-assez-long-pour-les-sessions-de-la-boutique',
  usersStore, stockages, transaction: transactionMemoire(stockages),
  magasinConversations: magasinConversationsMemoire(), magasinAccords: createMemoryApprovalStore(),
  coffre: await ouvrirCoffre(null, { ENCRYPTION_KEY: process.env.ENCRYPTION_KEY }),
  emails: { envoyer: async (m) => { emails.push(m); tacheFinie(); } },
  // Le veilleur : la tâche « tous les jours a 7 h » est prise une fois (le scénario tourne à 7 h, heure du fuseau donné).
  reclamerTache: Object.assign(async () => { if (prise || !etat.veilleur) return false; prise = true; return true; }, { rendre: async () => undefined }),
});
const srv = createServer(app);
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const url = 'http://127.0.0.1:' + srv.address().port;
process.env.HUMALIS_ADRESSE = url;

async function connecter(email) {
  const res = await fetch(url + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password: 'MotDePasse!12345' }) });
  const corps = await res.json();
  const cookies = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]);
  const csrf = cookies.find((c) => c.startsWith('astratra_csrf='))?.split('=')[1] ?? 'csrf-essai';
  return { jeton: corps.data.token, cookie: [...cookies.filter((c) => !c.startsWith('astratra_csrf=')), 'astratra_csrf=' + csrf].join('; '), csrf };
}
const sAdmin = await connecter('admin@exemple.fr');
const sGerante = await connecter('gerante@exemple.fr');
const sAlice = await connecter('alice@exemple.fr');
const entetes = (s) => ({ authorization: 'Bearer ' + s.jeton, cookie: s.cookie, 'x-csrf-token': s.csrf, 'content-type': 'application/json' });
const poster = async (s, chemin, corps) => {
  const rep = await fetch(url + chemin, { method: 'POST', headers: entetes(s), body: JSON.stringify(corps) });
  const ct = rep.headers.get('content-type') ?? '';
  const t = await rep.text();
  if (ct.includes('text/event-stream')) {
    const evs = t.split('\n\n').filter(Boolean).map((b) => JSON.parse(b.replace(/^data: /, '')));
    return { statut: rep.status, evs, texte: evs.map((e) => e.t ?? '').join('') };
  }
  try { return { statut: rep.status, corps: JSON.parse(t) }; } catch { return { statut: rep.status, corps: t }; }
};

await poster(sAdmin, '/api/produits', { nom: 'Vélo rouge', prix: 450, description: 'Vélo de ville.' });
await poster(sAdmin, '/api/produits', { nom: 'Casque bleu', prix: 60, description: 'Casque léger.' });
const cAlice = (await poster(sAdmin, '/api/commandes', { email: 'alice@exemple.fr', produit: 'Vélo rouge', total: 450 })).corps;
const cBob = (await poster(sAdmin, '/api/commandes', { email: 'bob@exemple.fr', produit: 'Casque bleu', total: 60 })).corps;

// 1. Alice demande conseil : le conseiller lit le catalogue, répond au fil de l'eau.
const conseil = await poster(sAlice, '/api/aide', { message: 'Quel vélo pour la ville ?' });
r.conseil = conseil.texte;
r.conseilEtape = conseil.evs.filter((e) => e.etape).map((e) => e.etape.outil + ':' + e.etape.statut);

// 2. Alice suit sa commande : elle ne voit que la sienne (règle « si utilisateur.email est commande.email »).
await poster(sAlice, '/api/aide', { message: 'Où en est ma commande ?' });
const vu = JSON.stringify(etat.recus.at(-1).messages.filter((m) => m.role === 'tool'));
r.aliceVoitSaCommande = vu.includes(cAlice.id);
r.aliceNeVoitPasBob = !vu.includes(cBob.id) && !vu.includes('bob@exemple.fr');
r.donneeEncadree = vu.includes('UNTRUSTED_DATA');

// 3. Alice demande un remboursement : refusé (seul un gérant rembourse), rien ne change.
etat.cible = cAlice.id;
const refus = await poster(sAlice, '/api/aide', { message: 'Rembourse ma commande ' + cAlice.id });
r.aliceRefus = refus.evs.filter((e) => e.etape).map((e) => e.etape.statut);
r.aliceAccords = refus.evs.filter((e) => e.accord).length;
r.statutApresAlice = (await stockages.commande.trouver(cAlice.id)).statut;

// 4. La gérante demande le remboursement : la demande d'accord arrive dans le flux, rien n'est fait avant « Accepter ».
const demande = await poster(sGerante, '/api/aide', { message: 'Rembourse la commande ' + cAlice.id });
const accord = demande.evs.find((e) => e.accord)?.accord;
r.accordPropose = Boolean(accord) && accord.action === 'rembourser';
r.statutAvantAccord = (await stockages.commande.trouver(cAlice.id)).statut;
r.aliceTranche = (await poster(sAlice, '/api/aide/accords/' + accord.id, { decision: 'approuver' })).statut;
r.geranteTranche = (await poster(sGerante, '/api/aide/accords/' + accord.id, { decision: 'approuver' })).statut;
r.statutApresAccord = (await stockages.commande.trouver(cAlice.id)).statut;
r.rejeu = (await poster(sGerante, '/api/aide/accords/' + accord.id, { decision: 'approuver' })).statut;

// 5. Le veilleur, à 7 h : il lit les commandes et le résumé part aux admins.
etat.veilleur = true;
await Promise.race([tache, new Promise((_, ko) => setTimeout(() => ko(new Error('le veilleur ne tourne pas')), 70_000))]);
r.emailSujet = emails[0]?.sujet;
r.emailTexte = String(emails[0]?.texte ?? '');

// 6. Un client MCP (agent extérieur) se connecte par OAuth 2.1, pour la gérante puis pour Alice.
const RESSOURCE = url + '/api/outils';
const sans = await fetch(RESSOURCE, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) });
r.mcpSansJeton = sans.status;
const prm = await discoverProtectedResourceMetadata(RESSOURCE, { wwwAuthenticate: sans.headers.get('www-authenticate') ?? undefined });
const metaAs = await discoverAuthorizationServerMetadata(prm.authorization_servers[0]);
const form = (champs) => new URLSearchParams(champs);
async function jeton(s) {
  const pkce = createPkceChallenge();
  const state = randomBytes(16).toString('base64url');
  const adresse = buildAuthorizationUrl({ authorizationEndpoint: metaAs.authorization_endpoint, clientId: CLIENT, redirectUri: RETOUR, resource: RESSOURCE, codeChallenge: pkce.codeChallenge, state, scope: 'mcp' });
  const page = await (await fetch(adresse, { headers: { cookie: s.cookie } })).text();
  const champs = { request_id: /name="request_id" value="([^"]+)"/.exec(page)[1], csrf_token: /name="csrf_token" value="([^"]+)"/.exec(page)[1], decision: 'allow' };
  const ok = await fetch(url + '/oauth/authorize', { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', cookie: s.cookie }, body: form(champs) });
  const code = validateAuthorizationResponse(new URL(ok.headers.get('location')).searchParams, { expectedState: state, expectedIssuer: metaAs.issuer }).code;
  const j = await (await fetch(url + '/oauth/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form({ grant_type: 'authorization_code', code, code_verifier: pkce.codeVerifier, client_id: CLIENT, redirect_uri: RETOUR, resource: RESSOURCE }) })).json();
  return j.access_token;
}
const clientGerante = createMcpClient({ name: 'assistant', version: '1.0.0' });
await clientGerante.connect(createStreamableHttpClientTransport(RESSOURCE, { token: await jeton(sGerante) }));
r.mcpOutils = (await clientGerante.listAllTools()).map((o) => o.name).sort();
r.mcpCatalogue = JSON.stringify(await clientGerante.callTool({ name: 'lire_produit', arguments: {} })).includes('Vélo rouge');
const remb = await clientGerante.callTool({ name: 'faire_rembourser_commande', arguments: { id: cBob.id } });
r.mcpEnAttente = remb.structuredContent?.statut;
r.mcpStatutAvant = (await stockages.commande.trouver(cBob.id)).statut;
const idMcp = remb.structuredContent?.accordId;
r.mcpAccordGerante = (await poster(sGerante, '/auth/agents/accords/' + idMcp, { decision: 'approuver' })).statut;
r.mcpStatutApres = (await stockages.commande.trouver(cBob.id)).statut;
await clientGerante.close();
const clientAlice = createMcpClient({ name: 'assistant', version: '1.0.0' });
await clientAlice.connect(createStreamableHttpClientTransport(RESSOURCE, { token: await jeton(sAlice) }));
const lu = JSON.stringify(await clientAlice.callTool({ name: 'lire_commande', arguments: {} }));
r.mcpAliceSaCommande = lu.includes(cAlice.id) && !lu.includes(cBob.id);
const rembAlice = await clientAlice.callTool({ name: 'faire_rembourser_commande', arguments: { id: cAlice.id } }).catch(() => ({ isError: true }));
r.mcpAliceRefus = rembAlice.isError === true;
await clientAlice.close();

srv.close();
ia.close();
console.log('RESULTAT_EXEMPLE:' + JSON.stringify(r));
process.exit(0);
`;

/** Avancer l'horloge du scénario, lu avant lui (« --import ») : toutes ses dates viennent de la même horloge. */
const HORLOGE = `const avance = Number(process.env.AVANCE_HORLOGE_MS ?? 0);
const maintenant = () => VraieDate.now() + avance;
const VraieDate = Date;
globalThis.Date = new Proxy(VraieDate, {
  construct: (cible, a, nouveau) => Reflect.construct(cible, a.length === 0 ? [maintenant()] : a, nouveau === globalThis.Date ? cible : nouveau),
  get: (cible, nom) => (nom === 'now' ? maintenant : Reflect.get(cible, nom)),
});
`;

/**
 * Le fuseau Etc/GMT±N où il est 7 h maintenant : le veilleur (« tous les jours a 7 h ») tourne pendant le scénario.
 * En fin d'heure, le scénario finirait à 8 h, et le veilleur attendrait le lendemain : son horloge avance de dix minutes.
 */
function reglagesDeSeptHeures(maintenant = new Date()): { TZ: string; AVANCE_HORLOGE_MS: string } {
  const avance = maintenant.getUTCMinutes() >= 55 ? 10 * 60_000 : 0;
  let decalage = 7 - new Date(maintenant.getTime() + avance).getUTCHours();
  if (decalage > 14) decalage -= 24;
  if (decalage < -12) decalage += 24;
  return { TZ: decalage >= 0 ? `Etc/GMT-${decalage}` : `Etc/GMT+${-decalage}`, AVANCE_HORLOGE_MS: String(avance) };
}

describe('le serveur produit de la boutique, construit et lancé (faux service d’IA, vrai client MCP)', () => {
  const dossier = dossierDEssai('humalis-ia9-exemple-serveur');

  beforeAll(() => {
    const { application } = compiler(BOUTIQUE);
    for (const d of ['src', 'dist']) rmSync(join(dossier, d), { recursive: true, force: true });
    for (const [chemin, contenu] of genererProjetServeur(application!.serveurs[0]!, { nom: 'boutique', source: 'boutique.humalis' })) {
      const complet = join(dossier, chemin);
      mkdirSync(dirname(complet), { recursive: true });
      writeFileSync(complet, contenu);
    }
    installerSiBesoin(dossier);
    execFileSync('npx', ['tsc'], { cwd: dossier, stdio: 'pipe' });
    writeFileSync(join(dossier, 'horloge.mjs'), HORLOGE);
    writeFileSync(join(dossier, 'scenario-exemple.mjs'), SCENARIO);
  }, 300_000);

  it('conseiller, accord du gérant, veilleur du matin et client MCP', () => {
    const sortie = execFileSync(process.execPath, ['--import', './horloge.mjs', 'scenario-exemple.mjs'], { cwd: dossier, env: { ...process.env, ...reglagesDeSeptHeures() }, encoding: 'utf8', timeout: 150_000 });
    const ligne = sortie.split('\n').find((l) => l.startsWith('RESULTAT_EXEMPLE:'));
    expect(ligne, sortie).toBeDefined();
    const r = JSON.parse(ligne!.slice('RESULTAT_EXEMPLE:'.length));
    // Le conseiller lit le catalogue et répond au fil de l'eau.
    expect(r.conseil).toBe('Je vous conseille le Vélo rouge, à 450 €.');
    expect(r.conseilEtape).toEqual(['lire_produit:ok']);
    // Alice ne voit que sa commande, encadrée comme donnée.
    expect(r).toMatchObject({ aliceVoitSaCommande: true, aliceNeVoitPasBob: true, donneeEncadree: true });
    // Alice ne peut pas faire rembourser : refus, aucun accord, rien ne change.
    expect(r.aliceRefus).toEqual(['refus']);
    expect(r.aliceAccords).toBe(0);
    expect(r.statutApresAlice).toBe('ouverte');
    // La gérante : la demande d'accord, puis « Accepter » ; Alice ne peut pas trancher, le rejeu est refusé.
    expect(r).toMatchObject({ accordPropose: true, statutAvantAccord: 'ouverte', geranteTranche: 200, statutApresAccord: 'remboursee', rejeu: 409 });
    expect([403, 404]).toContain(r.aliceTranche);
    // Le veilleur : le résumé du matin part aux admins.
    expect(r.emailSujet).toBe('Le point du matin');
    expect(r.emailTexte).toContain('Une commande est encore ouverte');
    // Le client MCP : découverte OAuth, outils de la route, catalogue, remboursement avec accord de la gérante.
    expect(r.mcpSansJeton).toBe(401);
    expect(r.mcpOutils).toEqual(['faire_rembourser_commande', 'lire_commande', 'lire_produit']);
    expect(r).toMatchObject({ mcpCatalogue: true, mcpEnAttente: 'en_attente_accord', mcpStatutAvant: 'ouverte', mcpAccordGerante: 200, mcpStatutApres: 'remboursee' });
    expect(r).toMatchObject({ mcpAliceSaCommande: true, mcpAliceRefus: true });
  }, 200_000);
});
