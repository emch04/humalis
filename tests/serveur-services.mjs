// Trois services produits, lancés pour de vrai, qui se parlent : node serveur-services.mjs <dossier du projet produit> [port de départ].
// ENTREE=1 : tout passe par le relais « entree », une seule adresse.
import { execFileSync, spawn } from 'node:child_process';
import { generateKeyPairSync, sign as signer } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import assert from 'node:assert/strict';
// L'enveloppe du compilateur : le même format que la signature entre services du code produit.
import { creerEnveloppe, entreeSignee, idDeCle } from '../src/crypto/enveloppe.ts';
const racine = process.argv[2];
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const b64 = (t) => Buffer.from(t).toString('base64');
const paire = () => generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const clesDesServices = { comptes: paire(), catalogue: paire(), commandes: paire() };
// Agilité (PQ0) : le catalogue connaît trois clés de « commandes » : la nouvelle (celle qui signe), l'ancienne (rotation
// sans coupure) et une clé révoquée. Le catalogue est en transition (l'ancien format encore lu), les autres non.
const ancienneDeCommandes = paire();
const revoqueeDeCommandes = paire();
const depart = Number(process.argv[3] ?? 4611);
const ports = { comptes: depart, catalogue: depart + 1, commandes: depart + 2 };
const portEntree = depart + 3;
// Un faux système de suivi des erreurs, en HTTPS, avec un certificat fait pour l'essai (que le service des comptes accepte).
const tls = racine + '/tls';
mkdirSync(tls, { recursive: true });
execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', tls + '/cle.pem', '-out', tls + '/certificat.pem', '-days', '1', '-subj', '/CN=127.0.0.1', '-addext', 'subjectAltName=IP:127.0.0.1'], { stdio: 'pipe' });
const rapports = [];
const suivi = createServer({ key: readFileSync(tls + '/cle.pem'), cert: readFileSync(tls + '/certificat.pem') }, (req, res) => {
  let corps = '';
  req.on('data', (d) => (corps += d));
  req.on('end', () => {
    rapports.push({ chemin: req.url, entetes: req.headers, corps });
    res.end('{}');
  });
}).listen(depart + 4, '127.0.0.1');
const commun = {
  // Chaque service a sa paire de clés : sa clé privée dans son .env, sa clé publique chez les autres.
  ...Object.fromEntries(Object.entries(clesDesServices).map(([nom, cle]) => ['HUMALIS_SERVICE_' + nom.toUpperCase() + '_CLE', b64(cle.publicKey)])),
  HUMALIS_SERVICE_COMPTES: 'http://127.0.0.1:' + ports.comptes,
  HUMALIS_SERVICE_CATALOGUE: 'http://127.0.0.1:' + ports.catalogue,
  HUMALIS_SERVICE_COMMANDES: 'http://127.0.0.1:' + ports.commandes,
  HUMALIS_COMPTES_CLE_PUBLIQUE: b64(publicKey),
};
const env = {
  comptes: { JWT_SECRET: 'j'.repeat(40), HUMALIS_COMPTES_CLE_PRIVEE: b64(privateKey), HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: 'Essai-Solide-2026!', ERREURS_ADRESSE: 'https://127.0.0.1:' + (depart + 4) + '/envoi', ERREURS_CLE: 'cle-de-suivi', NODE_EXTRA_CA_CERTS: tls + '/certificat.pem' },
  catalogue: {
    HUMALIS_SERVICE_COMMANDES_CLE: [clesDesServices.commandes, ancienneDeCommandes, revoqueeDeCommandes].map((c) => b64(c.publicKey)).join(','),
    HUMALIS_SECURITE_POLITIQUE: 'transition',
    HUMALIS_SECURITE_TRANSITION_JUSQUA: '2099-01-01',
    HUMALIS_SECURITE_CLES_REVOQUEES: idDeCle(revoqueeDeCommandes.publicKey),
  },
  commandes: {},
};
const enfants = [];
const journaux = {};
for (const nom of Object.keys(ports)) {
  const e = spawn('node', ['dist/src/demarrer.js'], { cwd: racine + '/' + nom, env: { ...process.env, ...commun, ...env[nom], HUMALIS_SERVICE_CLE_PRIVEE: b64(clesDesServices[nom].privateKey), PORT: String(ports[nom]), ...(process.env.BASE?.startsWith('/') ? { HUMALIS_BASE: process.env.BASE + '/' + nom + '.sqlite' } : process.env.BASE ? { DATABASE_URL: process.env.BASE.replace('{nom}', 'services_' + nom) } : {}) } });
  journaux[nom] = '';
  e.stdout.on('data', (d) => (journaux[nom] += d));
  e.stderr.on('data', (d) => (journaux[nom] += d));
  enfants.push(e);
}
if (process.env.ENTREE) {
  const e = spawn('node', ['entree.mjs'], { cwd: racine + '/entree', env: { ...process.env, ...commun, PORT: String(portEntree) } });
  journaux.entree = '';
  e.stdout.on('data', (d) => (journaux.entree += d));
  e.stderr.on('data', (d) => (journaux.entree += d));
  enfants.push(e);
}
const url = (nom, chemin) => (process.env.ENTREE ? 'http://127.0.0.1:' + portEntree : 'http://127.0.0.1:' + ports[nom]) + chemin;
const attendre = async () => {
  for (const nom of Object.keys(ports)) {
    // Jusqu'à une minute : quand beaucoup d'essais tournent ensemble, un serveur met plus de temps à démarrer.
    for (let i = 0; i < 400; i++) {
      if (await fetch(url(nom, '/sante')).then((r) => r.ok, () => false)) break;
      await new Promise((p) => setTimeout(p, 150));
      if (i === 399) throw new Error(nom + ' ne démarre pas :\n' + journaux[nom]);
    }
  }
};
const ok = (t) => console.log('✓ ' + t);
try {
  await attendre();
  if (process.env.ENTREE) {
    for (let i = 0; i < 40 && !(await fetch('http://127.0.0.1:' + portEntree + '/sante').then((r) => r.ok, () => false)); i++) await new Promise((p) => setTimeout(p, 150));
    console.log('✓ le relais « entree » répond, et chaque service est prêt');
  }
  const json = { 'content-type': 'application/json' };
  const connexion = await (await fetch(url('comptes', '/auth/login'), { method: 'POST', headers: json, body: JSON.stringify({ email: 'admin@essai.test', password: 'Essai-Solide-2026!' }) })).json();
  const jeton = connexion.data.token;
  assert.match(JSON.parse(Buffer.from(jeton.split('.')[0], 'base64url')).alg, /ES256/);
  const A = { ...json, authorization: 'Bearer ' + jeton };
  ok('connexion au service des comptes (jeton ES256)');
  // Le jeton d'accès nomme sa clé (« kid ») : @astratra/saas-kit l'écrit à partir de sa version 2.2.0 ; avant, il l'ignore.
  {
    const version = JSON.parse(readFileSync(racine + '/comptes/node_modules/@astratra/saas-kit/package.json', 'utf8')).version.split('.').map(Number);
    const ecrit = version[0] > 2 || (version[0] === 2 && version[1] >= 2);
    const kid = JSON.parse(Buffer.from(jeton.split('.')[0], 'base64url')).kid;
    assert.equal(kid, ecrit ? idDeCle(publicKey) : undefined);
    ok(ecrit ? "agilité : le jeton d'accès nomme sa clé (kid)" : "agilité : le kid du jeton d'accès attend @astratra/saas-kit 2.2.0");
  }
  // Le jeton est reconnu par les autres services, qui n'ont que la clé publique.
  const tasse = await (await fetch(url('catalogue', '/api/produits'), { method: 'POST', headers: A, body: JSON.stringify({ nom: 'Tasse', stock: 5 }) })).json();
  assert.ok(tasse.id, JSON.stringify(tasse));
  assert.equal((await fetch('http://127.0.0.1:' + ports.catalogue + '/auth/login', { method: 'POST', headers: json, body: '{}' })).status, 404);
  ok('le catalogue reconnaît le jeton, et ne tient pas de comptes');
  const commande = await (await fetch(url('commandes', '/api/commandes'), { method: 'POST', headers: A, body: JSON.stringify({ produit: tasse.id, quantite: 3 }) })).json();
  assert.equal(commande.statut, 'ouverte');
  const validee = await fetch(url('commandes', '/api/commandes/faire/valider/' + commande.id), { method: 'PATCH', headers: A, body: '{}' });
  const corps = await validee.json();
  assert.equal(validee.status, 200, JSON.stringify(corps) + journaux.commandes + journaux.catalogue);
  assert.equal(corps.statut, 'validee');
  assert.equal((await (await fetch(url('catalogue', '/api/produits/' + tasse.id))).json()).stock, 2);
  ok('une action des commandes lit le produit au catalogue et y fait « reserver », au nom de la personne');
  // Le message : le catalogue écrit un mouvement.
  let mouvements = [];
  for (let i = 0; i < 40 && mouvements.length === 0; i++) {
    await new Promise((p) => setTimeout(p, 150));
    mouvements = await (await fetch(url('catalogue', '/api/mouvements'), { headers: A })).json();
  }
  assert.deepEqual(mouvements.map((m) => [m.produit, m.quantite]), [[tasse.id, 3]], JSON.stringify(mouvements) + journaux.catalogue + journaux.commandes);
  ok('le message « commande-validee » arrive au catalogue, qui écrit un mouvement');
  // Un refus de l'autre service revient à la personne, avec son message, et rien n'est écrit ici.
  const grosse = await (await fetch(url('commandes', '/api/commandes'), { method: 'POST', headers: A, body: JSON.stringify({ produit: tasse.id, quantite: 9 }) })).json();
  const refus = await fetch(url('commandes', '/api/commandes/faire/valider/' + grosse.id), { method: 'PATCH', headers: A, body: '{}' });
  assert.equal(refus.status, 400);
  assert.equal((await refus.json()).erreur, 'Plus assez de stock');
  assert.equal((await (await fetch(url('commandes', '/api/commandes'), { headers: A })).json()).find((c) => c.id === grosse.id).statut, 'ouverte');
  ok('un refus du catalogue revient tel quel, et la commande reste ouverte');
  // Une requête signée mal, ou rejouée, est refusée.
  const faux = await fetch(url('catalogue', '/api/produits/' + tasse.id), { headers: { 'x-humalis-charge': b64(JSON.stringify({ v: { de: 'commandes' }, t: Date.now() })), 'x-humalis-signature': 'faux' } });
  assert.equal(faux.status, 401);
  const fausseEnveloppe = await fetch(url('catalogue', '/api/produits/' + tasse.id), { headers: { 'x-humalis-enveloppe': 'pas.une.enveloppe' } });
  assert.equal(fausseEnveloppe.status, 401);
  ok('une signature de service fausse est refusée');
  // Sans personne, un service n'a que ses droits : « commandes » peut faire « reserver », pas créer un produit.
  // Signé comme « commandes » le fait : la charge dans une enveloppe (usage « service », ES256, sa clé privée).
  const enveloppeDe = (cle, usage = 'service') => creerEnveloppe({ usage, politique: 'classique', algorithmes: ['ES256'], clesDeSignature: { ES256: cle } });
  const charge = (methode, chemin, corps, de = 'commandes', vers = 'catalogue') => ({ de, vers, methode, chemin, ...(corps ? { corps } : {}), numero: String(Math.random()), quand: Date.now() });
  const signe = (methode, chemin, corps, cle = clesDesServices.commandes.privateKey, vers = 'catalogue') => ({
    'x-humalis-enveloppe': enveloppeDe(cle).sceller(JSON.stringify(charge(methode, chemin, corps, 'commandes', vers))),
    'content-type': 'application/json',
  });
  // L'ancien format (avant l'enveloppe) : la charge en base64url et sa signature ES256, sans algorithme ni clé nommés.
  const signeAncien = (methode, chemin, corps, cle = clesDesServices.commandes.privateKey, de = 'commandes', vers = 'catalogue') => {
    const payload = Buffer.from(JSON.stringify(charge(methode, chemin, corps, de, vers))).toString('base64url');
    return { 'x-humalis-charge': payload, 'x-humalis-signature': signer('sha256', Buffer.from(payload), { key: cle, dsaEncoding: 'ieee-p1363' }).toString('base64url'), 'content-type': 'application/json' };
  };
  assert.equal((await fetch(url('catalogue', '/api/produits'), { method: 'POST', headers: signe('POST', '/api/produits', { nom: 'x', stock: 1 }), body: '{}' })).status, 403);
  const reserve = await fetch(url('catalogue', '/api/produits/faire/reserver/' + tasse.id), { method: 'PATCH', headers: signe('PATCH', '/api/produits/faire/reserver/' + tasse.id, { quantite: 1 }), body: '{}' });
  assert.equal(reserve.status, 200, await reserve.clone().text());
  assert.equal((await reserve.json()).stock, 1);
  const entetes = signe('PATCH', '/api/produits/faire/reserver/' + tasse.id, { quantite: 1 });
  assert.equal((await fetch(url('catalogue', '/api/produits/faire/reserver/' + tasse.id), { method: 'PATCH', headers: entetes, body: '{}' })).status, 200);
  assert.equal((await fetch(url('catalogue', '/api/produits/faire/reserver/' + tasse.id), { method: 'PATCH', headers: entetes, body: '{}' })).status, 409);
  ok('sans personne, un service n’a que ses droits ; une requête rejouée est refusée');
  // Agilité (PQ0) : chaque attaque, une à une, sur le catalogue (en transition) et sur « commandes » (classique).
  {
    const bol = await (await fetch(url('catalogue', '/api/produits'), { method: 'POST', headers: A, body: JSON.stringify({ nom: 'Bol', stock: 20 }) })).json();
    const reserver = '/api/produits/faire/reserver/' + bol.id;
    const envoyer = (service, chemin, entetes, methode = 'PATCH') => fetch(url(service, chemin), { method: methode, headers: entetes, body: methode === 'GET' ? undefined : '{}' }).then((r) => r.status);
    const stock = async () => (await (await fetch(url('catalogue', '/api/produits/' + bol.id))).json()).stock;
    const avant = await stock();
    // L'ancien format est encore lu en transition (avec la nouvelle clé comme avec l'ancienne), refusé hors transition.
    assert.equal(await envoyer('catalogue', reserver, signeAncien('PATCH', reserver, { quantite: 1 })), 200);
    assert.equal(await envoyer('catalogue', reserver, signeAncien('PATCH', reserver, { quantite: 1 }, ancienneDeCommandes.privateKey)), 200);
    assert.equal(await envoyer('commandes', '/api/commandes', signeAncien('GET', '/api/commandes', undefined, clesDesServices.catalogue.privateKey, 'catalogue', 'commandes'), 'GET'), 401);
    assert.notEqual(await envoyer('commandes', '/api/commandes', { 'x-humalis-enveloppe': enveloppeDe(clesDesServices.catalogue.privateKey).sceller(JSON.stringify(charge('GET', '/api/commandes', undefined, 'catalogue', 'commandes'))) }, 'GET'), 401);
    ok("agilité : l'ancien format encore lu en transition, refusé hors transition");
    // Rotation sans coupure : l'ancienne clé de « commandes » signe encore une enveloppe acceptée, à côté de la nouvelle.
    assert.equal(await envoyer('catalogue', reserver, signe('PATCH', reserver, { quantite: 1 }, ancienneDeCommandes.privateKey)), 200);
    assert.equal(await envoyer('catalogue', reserver, signe('PATCH', reserver, { quantite: 1 })), 200);
    ok('agilité : rotation de clé sans coupure (ancienne et nouvelle clé acceptées)');
    // « alg » changé, « kid » inconnu ou révoqué, en-tête tronqué, signature retirée, autre usage, clé d'un autre service.
    const bonne = signe('PATCH', reserver, { quantite: 1 })['x-humalis-enveloppe'];
    const [entete, corps, signature] = bonne.split('.');
    const lu = JSON.parse(Buffer.from(entete, 'base64url').toString());
    const reecrit = (plus) => Buffer.from(JSON.stringify({ ...lu, ...plus })).toString('base64url');
    const attaques = {
      algChange: [reecrit({ alg: ['ES384'] }), corps, signature].join('.'),
      algNone: [reecrit({ alg: ['none'] }), corps].join('.'),
      kidInconnu: [reecrit({ kid: ['AAAAAAAAAAAAAAAA'] }), corps, signature].join('.'),
      enteteTronque: [entete.slice(0, 12), corps, signature].join('.'),
      signatureRetiree: [entete, corps].join('.'),
      versionAbaissee: [reecrit({ v: 0 }), corps, signature].join('.'),
      cleRevoquee: signe('PATCH', reserver, { quantite: 1 }, revoqueeDeCommandes.privateKey)['x-humalis-enveloppe'],
      autreUsage: enveloppeDe(clesDesServices.commandes.privateKey, 'jeton').sceller(JSON.stringify(charge('PATCH', reserver, { quantite: 1 }))),
      cleDesComptes: enveloppeDe(clesDesServices.comptes.privateKey).sceller(JSON.stringify(charge('PATCH', reserver, { quantite: 1 }))),
      signatureDer: [entete, corps, signer('sha256', entreeSignee('service', entete, corps), { key: clesDesServices.commandes.privateKey, dsaEncoding: 'der' }).toString('base64url')].join('.'),
    };
    const statuts = {};
    for (const [nom, enveloppe] of Object.entries(attaques)) statuts[nom] = await envoyer('catalogue', reserver, { 'x-humalis-enveloppe': enveloppe, 'content-type': 'application/json' });
    assert.deepEqual(statuts, Object.fromEntries(Object.keys(attaques).map((n) => [n, 401])));
    // Les deux formats ensemble : l'enveloppe seule compte, et elle doit tenir.
    assert.equal(await envoyer('catalogue', reserver, { ...signeAncien('PATCH', reserver, { quantite: 1 }), 'x-humalis-enveloppe': attaques.kidInconnu }), 401);
    assert.equal(await stock(), avant - 4);
    ok("agilité : « alg » changé, « kid » inconnu ou révoqué, en-tête tronqué, signature retirée, autre usage : refusés");
    // Un message de l'ancien format : lu par le catalogue (transition), refusé par « commandes » (classique).
    const ancienMessage = (de, vers, cle) => {
      const payload = Buffer.from(JSON.stringify({ de, vers, methode: 'POST', chemin: '/humalis/messages', id: String(Math.random()), message: 'inconnu-ici', corps: {}, quand: Date.now() })).toString('base64url');
      return JSON.stringify({ payload, signature: signer('sha256', Buffer.from(payload), { key: cle, dsaEncoding: 'ieee-p1363' }).toString('base64url') });
    };
    const direct = (nom) => 'http://127.0.0.1:' + ports[nom] + '/humalis/messages';
    assert.equal((await fetch(direct('catalogue'), { method: 'POST', headers: json, body: ancienMessage('commandes', 'catalogue', clesDesServices.commandes.privateKey) })).status, 409);
    assert.equal((await fetch(direct('commandes'), { method: 'POST', headers: json, body: ancienMessage('catalogue', 'commandes', clesDesServices.catalogue.privateKey) })).status, 401);
    ok("agilité : un message de l'ancien format lu en transition seulement");
  }
  // La déconnexion au service des comptes ferme le jeton dans les autres services.
  assert.equal((await fetch(url('catalogue', '/api/mouvements'), { headers: A })).status, 200);
  await fetch(url('comptes', '/auth/logout'), { method: 'POST', headers: A });
  let statut = 200;
  for (let i = 0; i < 40 && statut === 200; i++) {
    await new Promise((p) => setTimeout(p, 150));
    statut = (await fetch(url('catalogue', '/api/mouvements'), { headers: A })).status;
  }
  assert.equal(statut, 401);
  ok('une déconnexion ferme le jeton dans les autres services');
  // Le rapport d'erreur d'une page : le service des comptes ajoute la clé et l'adresse de son .env, et n'envoie que les champs écrits.
  const rapport = await fetch(url('comptes', '/humalis/erreurs'), { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ message: 'Panne de page', page: '/accueil', adresse: 'https://ailleurs.exemple.fr' }) });
  assert.equal(rapport.status, 204, await rapport.text() + journaux.comptes);
  for (let i = 0; i < 40 && rapports.length === 0; i++) await new Promise((p) => setTimeout(p, 100));
  assert.equal(rapports.length, 1, journaux.comptes);
  assert.equal(rapports[0].chemin, '/envoi');
  assert.equal(rapports[0].entetes['x-cle'], 'cle-de-suivi');
  assert.deepEqual(JSON.parse(rapports[0].corps), { message: 'Panne de page', page: '/accueil', origine: 'pages' });
  assert.equal((await fetch(url('comptes', '/humalis/erreurs'), { method: 'POST', body: 'pas du JSON' })).status, 400);
  assert.equal((await fetch('http://127.0.0.1:' + ports.catalogue + '/humalis/erreurs', { method: 'POST', body: '{"message":"x"}' })).status, 404);
  ok('un rapport d’erreur des pages part, avec la clé du .env, vers le système de suivi');
  // Une configuration dangereuse arrête le service au démarrage : la clé des jetons reprise pour signer entre services,
  // la politique hybride (pas encore d'algorithme post-quantique), une transition sans date de fin.
  const demarrer = (plus) => new Promise((resoudre) => {
    const e = spawn('node', ['dist/src/demarrer.js'], { cwd: racine + '/commandes', env: { ...process.env, ...commun, HUMALIS_SERVICE_CLE_PRIVEE: b64(clesDesServices.commandes.privateKey), PORT: String(depart + 9), ...plus } });
    let sortie = '';
    e.stdout.on('data', (d) => (sortie += d));
    e.stderr.on('data', (d) => (sortie += d));
    const minuteur = setTimeout(() => e.kill('SIGTERM'), 15_000);
    e.on('exit', (code) => {
      clearTimeout(minuteur);
      resoudre({ code, sortie });
    });
  });
  const memeCle = await demarrer({ HUMALIS_SERVICE_CLE_PRIVEE: b64(privateKey) });
  assert.notEqual(memeCle.code, 0);
  assert.match(memeCle.sortie, /jamais la même clé pour deux usages/);
  const hybride = await demarrer({ HUMALIS_SECURITE_POLITIQUE: 'hybride' });
  assert.notEqual(hybride.code, 0);
  assert.match(hybride.sortie, /hybride/);
  const sansFin = await demarrer({ HUMALIS_SECURITE_POLITIQUE: 'transition' });
  assert.notEqual(sansFin.code, 0);
  assert.match(sansFin.sortie, /HUMALIS_SECURITE_TRANSITION_JUSQUA/);
  ok('agilité : une clé pour deux usages, la politique hybride ou une transition sans fin arrêtent le service');
  console.log('Les services se parlent.');
} catch (erreur) {
  console.error(erreur);
  for (const [nom, j] of Object.entries(journaux)) console.error('--- ' + nom + '\n' + j.slice(-3000));
  process.exitCode = 1;
} finally {
  for (const e of enfants) e.kill('SIGTERM');
  suivi.close();
}
