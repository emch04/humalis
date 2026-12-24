import { beforeAll, describe, expect, it } from 'vitest';
import { jouer } from './aide-serveur-produit.js';

/**
 * Un vrai serveur produit, attaqué avec des défauts trouvés dans des serveurs écrits à la main : un téléphone volé que « se déconnecter
 * partout » n'arrête pas, des noms que JavaScript connaît déjà (« constructor », « __proto__ ») à la place d'une valeur, un fichier d'un
 * type inventé, une IA muette qu'un seul compte occupe. Rien ne passe, et rien ne fait tomber le serveur (jamais de 5xx).
 */
const SOURCE = `serveur "carnet" :
    emails
    ia
    roles gerant
    double authentification par email
    appareils de confiance pendant 30 jours
    connecte peut demander a ia
    donnee note par compte :
        titre : texte
        etat : texte parmi "neuve", "usee"
    donnee piece par compte :
        fichier : fichier accepte pdf avec maximum 1 Mo
    route "notes" :
        connecte peut lire note
        connecte peut creer note
        connecte peut modifier note
        connecte peut supprimer note
    route "pieces" :
        connecte peut lire piece
        connecte peut creer piece

page "accueil" :
    titre "Notes"
`;

const SCENARIO = (stockages: string[]) => String.raw`
import { createServer } from 'node:http';
import { createMemoryUsersStore } from '@astratra/saas-kit';
import { hashPassword } from '@astratra/security';
import { creerServeur } from './dist/src/serveur.js';
import { creerStockageMemoire } from './dist/src/humalis/stockage.js';
const MDP = 'Motdepasse-2026!', r = {};
process.env.ENCRYPTION_KEY = Buffer.alloc(32, 7).toString('base64');
console.warn = () => {}; console.error = () => {};
// Une IA qui ne répond jamais à qui écrit « muette ».
const ia = createServer((q, s) => { let t = ''; q.on('data', (c) => (t += c)).on('end', () => { if (t.includes('muette')) return; s.writeHead(200, { 'content-type': 'text/event-stream' }); s.end('data: {"choices":[{"delta":{"content":"oui"},"finish_reason":null}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n'); }); });
await new Promise((ok) => ia.listen(0, '127.0.0.1', ok));
Object.assign(process.env, { HUMALIS_IA_ADRESSE: 'http://127.0.0.1:' + ia.address().port + '/v1', HUMALIS_IA_MODELE: 'essai' });
const courriels = [], emails = { pret: () => true, envoyer: async (m) => { courriels.push(m); return true; } };
const usersStore = createMemoryUsersStore();
for (const [email, role] of [['awa@exemple.cd', 'utilisateur'], ['ben@exemple.cd', 'utilisateur'], ['chef@exemple.cd', 'admin']]) await usersStore.create({ email, role, passwordHash: await hashPassword(MDP) });
const app = creerServeur({ jwtSecret: 'secret-de-test-assez-long-pour-les-sessions', usersStore, stockages: { ${stockages.map((s) => `${s}: creerStockageMemoire()`).join(', ')} }, emails });
const http = (app.listen ? app : app.app).listen(0, '127.0.0.1');
await new Promise((ok) => http.once('listening', ok));
const base = 'http://127.0.0.1:' + http.address().port, MOBILE = { 'x-humalis-mobile': '1' };
const q = async (m, chemin, corps, entetes = {}) => { const x = await fetch(base + chemin, { method: m, headers: { 'content-type': 'application/json', ...entetes }, body: corps === undefined ? undefined : typeof corps === 'string' ? corps : JSON.stringify(corps) }); return { statut: x.status, corps: await x.json().catch(() => ({})) }; };
const entrer = (email) => q('POST', '/auth/login', { email, password: MDP }, MOBILE);
const code = () => /\d{6}/.exec(courriels.at(-1).sujet)[0];

// ─── Le téléphone volé ───
const awa = { authorization: 'Bearer ' + (await entrer('awa@exemple.cd')).corps.data.token };
await q('POST', '/auth/double/moyen', { moyen: 'email', motDePasse: MDP }, awa);
await q('POST', '/auth/double/moyen/confirmer', { moyen: 'email', code: code() }, awa);
const etape = (await entrer('awa@exemple.cd')).corps.data;
r.etape = { statut: 0, corps: { etape: etape.etape } };
const telephone = (await q('POST', '/auth/double/verifier', { jeton: etape.jeton, code: code(), confiance: true, nomAppareil: 'Téléphone' }, MOBILE)).corps.data;
const temoin = await q('POST', '/auth/appareil/connexion', { appareil: telephone.appareil }, MOBILE);
r.temoin = { statut: temoin.statut, corps: {} };
r.partout = await q('POST', '/auth/logout-all', {}, { ...MOBILE, authorization: 'Bearer ' + temoin.corps.data.token });
r.sessionApres = await q('GET', '/api/notes', undefined, { authorization: 'Bearer ' + temoin.corps.data.token });
r.renouvellementApres = await q('POST', '/auth/refresh', { refreshToken: temoin.corps.data.refreshToken }, MOBILE);
const vol = await q('POST', '/auth/appareil/connexion', { appareil: temoin.corps.data.appareil }, MOBILE);
r.vol = { statut: vol.statut, corps: { session: Boolean(vol.corps.data?.token) } };
const encore = await entrer('awa@exemple.cd');
r.apres = { statut: encore.statut, corps: { etape: encore.corps.data?.etape ?? 'aucune' } };

// ─── L'étape ouverte, puis le mot de passe changé, ou le compte d'un autre ───
const ouverte = (await entrer('awa@exemple.cd')).corps.data.jeton, sonCode = code();
const autrui = await q('POST', '/auth/double/verifier', { jeton: ouverte, code: sonCode === '000000' ? '000001' : '000000' }, MOBILE);
const id = String((await usersStore.findByEmail('awa@exemple.cd')).id), avant = (await usersStore.findById(id)).passwordHash;
await usersStore.update(id, { passwordHash: await hashPassword('Autre-Solide-2026!') });
const tardive = await q('POST', '/auth/double/verifier', { jeton: ouverte, code: sonCode }, MOBILE);
const renvoi = await q('POST', '/auth/double/envoyer', { jeton: ouverte, moyen: 'email' }, MOBILE);
await usersStore.update(id, { passwordHash: avant });
const bonne = await q('POST', '/auth/double/verifier', { jeton: ouverte, code: sonCode }, MOBILE);
const rejouee = await q('POST', '/auth/double/verifier', { jeton: ouverte, code: sonCode }, MOBILE);
r.pendant = { statut: 0, corps: { statuts: [autrui, tardive, renvoi, bonne, rejouee].map((x) => x.statut + (x.corps?.data?.token ? ' ouverte' : '')) } };

// ─── Les noms que JavaScript connaît ───
const ben = { authorization: 'Bearer ' + (await entrer('ben@exemple.cd')).corps.data.token }, chef = { authorization: 'Bearer ' + (await entrer('chef@exemple.cd')).corps.data.token };
const note = (await q('POST', '/api/notes', { titre: 'a', etat: 'neuve' }, ben)).corps.id;
const statuts = {};
for (const nom of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'prototype']) {
  statuts[nom] = [
    (await q('POST', '/api/notes', { titre: 'a', etat: nom }, ben)).statut,
    (await q('PATCH', '/api/notes/' + note, { etat: nom }, ben)).statut,
    (await q('POST', '/api/notes', '{"titre":"a","etat":"neuve","' + nom + '":{"admin":true}}', ben)).statut,
    (await q('GET', '/api/notes/' + nom, undefined, ben)).statut,
    (await q('GET', '/api/notes?tri=' + nom + '&etat=' + nom + '&' + nom + '=1', undefined, ben)).statut,
    (await q('POST', '/auth/comptes/' + nom + '/role', { role: 'gerant' }, chef)).statut,
    (await q('POST', '/auth/invitations', { email: 'x@exemple.cd', role: nom }, chef)).statut,
    (await q('POST', '/auth/double/moyen', { moyen: nom, motDePasse: MDP }, ben)).statut,
    (await q('POST', '/auth/ia', { question: 'a', ia: nom }, ben)).statut,
    (await q('POST', '/' + nom, {}, ben)).statut,
  ];
}
r.noms = { statut: 0, corps: statuts };
r.pollue = { statut: 0, corps: { admin: ({}).admin ?? null } };
r.roleInvite = { statut: 0, corps: { role: (await usersStore.findByEmail('x@exemple.cd'))?.role ?? 'aucun' } };

// ─── Un fichier d'un type inventé ───
const fichiers = [];
for (const type of ['application/pdf', 'image/invente', 'nimporte', '../../x', 'constructor', 'text/html', '']) {
  const limite = 'zz', corps = '--zz\r\ncontent-disposition: form-data; name="fichier"; filename="a.pdf"\r\n' + (type ? 'content-type: ' + type + '\r\n' : '') + '\r\n<script>1</script>\r\n--zz--\r\n';
  const x = await fetch(base + '/api/pieces', { method: 'POST', headers: { ...ben, 'content-type': 'multipart/form-data; boundary=' + limite }, body: corps });
  const cree = await x.json().catch(() => ({}));
  const lu = await fetch(base + '/api/pieces/' + cree.id + '/fichier', { headers: ben });
  fichiers.push([x.status, lu.status, lu.headers.get('content-type'), lu.headers.get('x-content-type-options')].join(' '));
  await lu.arrayBuffer();
}
r.fichiers = { statut: 0, corps: { fichiers } };

// ─── Un seul compte occupe une IA muette ───
const attente = new AbortController();
const muettes = Array.from({ length: 12 }, () => fetch(base + '/auth/ia', { method: 'POST', signal: attente.signal, headers: { 'content-type': 'application/json', ...ben }, body: JSON.stringify({ question: 'muette' }) }).catch(() => {}));
await new Promise((ok) => setTimeout(ok, 400));
const debut = Date.now();
const autre = await fetch(base + '/auth/ia', { method: 'POST', signal: AbortSignal.timeout(8000), headers: { 'content-type': 'application/json', ...chef }, body: JSON.stringify({ question: 'bonjour' }) }).then(async (x) => ({ statut: x.status, texte: await x.text() })).catch((e) => ({ statut: -1, texte: String(e) }));
r.ia = { statut: autre.statut, corps: { oui: autre.texte.includes('oui'), vite: Date.now() - debut < 4000 } };
attente.abort(); await Promise.all(muettes);
r.debout = await q('GET', '/api/notes', undefined, ben).then((x) => ({ statut: x.statut, corps: {} }));
console.log(JSON.stringify(r));
process.exit(0);
`;

describe('un vrai serveur produit, attaqué avec les défauts d’autres serveurs', () => {
  let r: Record<string, { statut: number; corps: Record<string, any> }>;
  beforeAll(() => { r = jouer(SOURCE, 'attaques-partout', SCENARIO, 'memoire') as never; }, 240_000);

  it('« se déconnecter partout » oublie aussi les appareils de confiance : le téléphone volé ne rouvre rien', () => {
    expect([r.etape!.corps.etape, r.temoin!.statut, r.partout!.statut]).toEqual(['code', 200, 200]);
    expect([r.sessionApres!.statut, r.renouvellementApres!.statut]).toEqual([401, 401]);
    expect(r.vol).toEqual({ statut: 401, corps: { session: false } });
    expect(r.apres!.corps.etape).toBe('code');
  });
  it('une étape ouverte avant un changement de mot de passe ne finit plus ; finie, elle ne se rejoue pas', () => {
    expect(r.pendant!.corps.statuts).toEqual(['401', '401', '401', '200 ouverte', '401']);
  });
  it('« constructor » et « __proto__ » ne sont ni une valeur permise, ni un champ, ni un rôle, et ne font jamais une erreur du serveur', () => {
    for (const [nom, statuts] of Object.entries(r.noms!.corps as Record<string, number[]>)) {
      expect(statuts.filter((s) => s >= 500), nom).toEqual([]);
      expect(statuts.slice(0, 3), nom).toEqual([400, 400, 400]);
    }
    expect(r.pollue!.corps.admin).toBeNull();
    expect(['user', 'aucun']).toContain(r.roleInvite!.corps.role);
  });
  it('le type annoncé par l’envoi ne compte pas : le fichier se relit en PDF, jamais en page web', () => {
    expect([...new Set(r.fichiers!.corps.fichiers as string[])]).toEqual(['201 200 application/pdf nosniff']);
  });
  it('un compte qui occupe une IA muette ne bloque pas les autres', () => {
    expect(r.ia).toEqual({ statut: 200, corps: { oui: true, vite: true } });
    expect(r.debout!.statut).toBe(200);
  });
});
