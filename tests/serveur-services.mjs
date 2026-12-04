// Trois services produits, lancés pour de vrai, qui se parlent : node serveur-services.mjs <dossier du projet produit> [port de départ].
// Sans port de départ, le système choisit des ports libres.
// ENTREE=1 : tout passe par le relais « entree », une seule adresse.
import { execFileSync, spawn } from 'node:child_process';
import { createPrivateKey, generateKeyPairSync, sign as signer } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import assert from 'node:assert/strict';
// L'identifiant d'une clé et l'entrée étiquetée : les mêmes que la signature entre services du code produit.
import { entreeSignee, idDeCle } from '../src/crypto/enveloppe.ts';
import { attendrePret, portsLibres } from './aide-ports.ts';
const racine = process.argv[2];
// COMPOSITE=1 : le projet est produit avec les packs de sécurité qui font les jetons composites (C4) ; la clé des jetons
// est un JWK ML-DSA-65-ES256, et le jeton reste côté serveur.
const COMPOSITE = process.env.COMPOSITE === '1';
const packSecurite = COMPOSITE ? (await import('node:module')).createRequire(racine + '/comptes/package.json')('@astratra/security') : null;
const clesComposites = COMPOSITE ? packSecurite.generateJwtKeyPair('ML-DSA-65-ES256') : null;
const jwk64 = (cle) => Buffer.from(JSON.stringify(cle)).toString('base64');
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const b64 = (t) => Buffer.from(t).toString('base64');
const b64u = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
const encodage = { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } };
// Hybride (PQ2) : chaque service a deux paires, ES256 et ML-DSA-65.
const paire = () => ({ ec: generateKeyPairSync('ec', { namedCurve: 'P-256', ...encodage }), ml: generateKeyPairSync('ml-dsa-65', encodage) });
const clesDesServices = { comptes: paire(), catalogue: paire(), commandes: paire() };
const privees = (c) => b64(c.ec.privateKey) + ',' + b64(c.ml.privateKey);
const publiques = (c) => b64(c.ec.publicKey) + ',' + b64(c.ml.publicKey);
// Le catalogue connaît trois jeux de clés de « commandes » : le nouveau (celui qui signe), l'ancien (rotation sans
// coupure) et une clé révoquée. Il est en transition, et ne connaît de « comptes » que la clé ES256 : pour lui,
// « comptes » n'est pas encore hybride (ses enveloppes classiques et son ancien format sont lus, jusqu'à la date).
// « comptes » est aussi en transition (il ne connaît pas la clé ML-DSA de « commandes ») ; « commandes » est en hybride,
// la politique par défaut d'un projet neuf.
const ancienneDeCommandes = paire();
const revoqueeDeCommandes = paire();
// Sans port de départ, le système choisit des ports libres (tests/aide-ports.ts) : services, relais, suivi, démarrages.
const libres = process.argv[3] ? Array.from({ length: 10 }, (_, i) => Number(process.argv[3]) + i) : await portsLibres(6);
const ports = { comptes: libres[0], catalogue: libres[1], commandes: libres[2] };
const portEntree = libres[3];
const portSuivi = libres[4];
const portDemarrages = process.argv[3] ? libres[9] : libres[5];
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
}).listen(portSuivi, '127.0.0.1');
const commun = {
  // Chaque service a sa paire de clés : sa clé privée dans son .env, sa clé publique chez les autres.
  ...Object.fromEntries(Object.entries(clesDesServices).map(([nom, cle]) => ['HUMALIS_SERVICE_' + nom.toUpperCase() + '_CLE', publiques(cle)])),
  HUMALIS_SERVICE_COMPTES: 'http://127.0.0.1:' + ports.comptes,
  HUMALIS_SERVICE_CATALOGUE: 'http://127.0.0.1:' + ports.catalogue,
  HUMALIS_SERVICE_COMMANDES: 'http://127.0.0.1:' + ports.commandes,
  HUMALIS_COMPTES_CLE_PUBLIQUE: COMPOSITE ? jwk64(clesComposites.publicJwk) : b64(publicKey),
};
const env = {
  comptes: {
    JWT_SECRET: 'j'.repeat(40), HUMALIS_COMPTES_CLE_PRIVEE: COMPOSITE ? jwk64(clesComposites.privateJwk) : b64(privateKey), HUMALIS_ADMIN_EMAIL: 'admin@essai.test', HUMALIS_ADMIN_MOT_DE_PASSE: 'Essai-Solide-2026!', ERREURS_ADRESSE: 'https://127.0.0.1:' + (portSuivi) + '/envoi', ERREURS_CLE: 'cle-de-suivi', NODE_EXTRA_CA_CERTS: tls + '/certificat.pem',
    // Avec les jetons composites, tout le projet est hybride (les sessions se lisent chez « comptes ») ; la transition
    // est éprouvée par le passage classique.
    ...(COMPOSITE ? {} : { HUMALIS_SERVICE_COMMANDES_CLE: b64(clesDesServices.commandes.ec.publicKey), HUMALIS_SECURITE_POLITIQUE: 'transition', HUMALIS_SECURITE_TRANSITION_JUSQUA: '2099-01-01' }),
  },
  catalogue: {
    HUMALIS_SERVICE_COMMANDES_CLE: [publiques(clesDesServices.commandes), publiques(ancienneDeCommandes), b64(revoqueeDeCommandes.ec.publicKey)].join(','),
    ...(COMPOSITE ? {} : { HUMALIS_SERVICE_COMPTES_CLE: b64(clesDesServices.comptes.ec.publicKey) }),
    HUMALIS_SECURITE_POLITIQUE: 'transition',
    HUMALIS_SECURITE_TRANSITION_JUSQUA: '2099-01-01',
    HUMALIS_SECURITE_CLES_REVOQUEES: idDeCle(revoqueeDeCommandes.ec.publicKey),
  },
  commandes: {},
};
const enfants = [];
const journaux = {};
/** Chaque processus lancé écrit « prêt » quand il écoute : un port pris l'arrête, et l'essai échoue aussitôt. */
const prets = [];
for (const nom of Object.keys(ports)) {
  const e = spawn('node', ['dist/src/demarrer.js'], { cwd: racine + '/' + nom, env: { ...process.env, ...commun, ...env[nom], HUMALIS_SERVICE_CLE_PRIVEE: privees(clesDesServices[nom]), PORT: String(ports[nom]), ...(process.env.BASE?.startsWith('/') ? { HUMALIS_BASE: process.env.BASE + '/' + nom + '.sqlite' } : process.env.BASE ? { DATABASE_URL: process.env.BASE.replace('{nom}', 'services_' + nom) } : {}) } });
  journaux[nom] = '';
  e.stdout.on('data', (d) => (journaux[nom] += d));
  e.stderr.on('data', (d) => (journaux[nom] += d));
  enfants.push(e);
  prets.push(attendrePret(e, nom));
}
if (process.env.ENTREE) {
  const e = spawn('node', ['entree.mjs'], { cwd: racine + '/entree', env: { ...process.env, ...commun, PORT: String(portEntree) } });
  journaux.entree = '';
  e.stdout.on('data', (d) => (journaux.entree += d));
  e.stderr.on('data', (d) => (journaux.entree += d));
  enfants.push(e);
  prets.push(attendrePret(e, 'le relais « entree »'));
}
const tousPrets = Promise.all(prets);
tousPrets.catch(() => undefined);
const url = (nom, chemin) => (process.env.ENTREE ? 'http://127.0.0.1:' + portEntree : 'http://127.0.0.1:' + ports[nom]) + chemin;
const attendre = async () => {
  await tousPrets;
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
  const reponseConnexion = await fetch(url('comptes', '/auth/login'), { method: 'POST', headers: json, body: JSON.stringify({ email: 'admin@essai.test', password: 'Essai-Solide-2026!' }) });
  const connexion = await reponseConnexion.json();
  const jeton = connexion.data.token;
  const A = { ...json, authorization: 'Bearer ' + jeton };
  const cookie = reponseConnexion.headers.getSetCookie().find((c) => c.startsWith('astratra_session=')) ?? '';
  console.log('Mesure : jeton rendu ' + jeton.length + ' octets ; en-tête Set-Cookie de la session ' + cookie.length + ' octets.');
  if (COMPOSITE) {
    // Le navigateur et l'application ne gardent qu'un identifiant de session ; le jeton composite reste côté serveur.
    assert.match(jeton, /^[0-9a-f]{64}$/);
    assert.equal(cookie.split(';')[0], 'astratra_session=' + jeton);
    assert.ok(cookie.length < 200, cookie);
    // Les autres services n'acceptent que le composite : un jeton ES256 fait avec l'ancienne clé est refusé.
    const ancien = (() => {
      const debut = b64u({ alg: 'ES256', typ: 'JWT' }) + '.' + b64u({ id: 'x', role: 'admin', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 600 });
      return debut + '.' + signer('sha256', Buffer.from(debut), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
    })();
    assert.equal((await fetch(url('catalogue', '/api/mouvements'), { headers: { authorization: 'Bearer ' + ancien } })).status, 401);
    assert.equal((await fetch(url('catalogue', '/api/mouvements'), { headers: { authorization: 'Bearer ' + 'a'.repeat(64) } })).status, 401);
    ok('connexion au service des comptes (jeton composite gardé côté serveur, identifiant de session seul chez le client)');
  } else {
    assert.match(JSON.parse(Buffer.from(jeton.split('.')[0], 'base64url')).alg, /ES256/);
    ok('connexion au service des comptes (jeton ES256)');
  }
  // Le jeton d'accès nomme sa clé (« kid ») : @astratra/saas-kit l'écrit à partir de sa version 2.2.0 ; avant, il l'ignore.
  if (!COMPOSITE) {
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
  assert.equal(commande.statut, 'ouverte', JSON.stringify(commande));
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
  // Signé comme « commandes » le fait : la charge dans une enveloppe hybride (usage « service », ES256 puis ML-DSA-65,
  // les deux signatures sur l'entrée étiquetée) ; « classique » : ES256 seul.
  const sceller = (cles, texte, { usage = 'service', classique = false } = {}) => {
    const algs = classique ? ['ES256'] : ['ES256', 'ML-DSA-65'];
    const entete = Buffer.from(JSON.stringify({ v: 1, u: usage, alg: algs, kid: algs.map((a) => idDeCle(a === 'ES256' ? cles.ec.publicKey : cles.ml.publicKey)) })).toString('base64url');
    const corps = Buffer.from(texte).toString('base64url');
    const entree = entreeSignee(usage, entete, corps);
    const signatures = algs.map((a) => (a === 'ES256' ? signer('sha256', entree, { key: cles.ec.privateKey, dsaEncoding: 'ieee-p1363' }) : signer(null, entree, cles.ml.privateKey)));
    return [entete, corps, ...signatures.map((o) => o.toString('base64url'))].join('.');
  };
  const charge = (methode, chemin, corps, de = 'commandes', vers = 'catalogue') => ({ de, vers, methode, chemin, ...(corps ? { corps } : {}), numero: String(Math.random()), quand: Date.now() });
  const signe = (methode, chemin, corps, cles = clesDesServices.commandes, vers = 'catalogue', options = {}, de = 'commandes') => ({
    'x-humalis-enveloppe': sceller(cles, JSON.stringify(charge(methode, chemin, corps, de, vers)), options),
    'content-type': 'application/json',
  });
  // L'ancien format (avant l'enveloppe) : la charge en base64url et sa signature ES256, sans algorithme ni clé nommés.
  const signeAncien = (methode, chemin, corps, cle = clesDesServices.commandes.ec.privateKey, de = 'commandes', vers = 'catalogue') => {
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
  // Agilité et hybride (PQ0, PQ2) : chaque attaque, une à une, sur le catalogue (en transition) et sur « commandes » (hybride).
  {
    const bol = await (await fetch(url('catalogue', '/api/produits'), { method: 'POST', headers: A, body: JSON.stringify({ nom: 'Bol', stock: 40 }) })).json();
    const reserver = '/api/produits/faire/reserver/' + bol.id;
    const envoyer = (service, chemin, entetes, methode = 'PATCH') => fetch(url(service, chemin), { method: methode, headers: entetes, body: methode === 'GET' ? undefined : '{}' }).then((r) => r.status);
    const stock = async () => (await (await fetch(url('catalogue', '/api/produits/' + bol.id))).json()).stock;
    const avant = await stock();
    let reserves = 0;
    const accepte = async (entetes) => {
      assert.equal(await envoyer('catalogue', reserver, entetes), 200);
      reserves += 1;
    };
    // « comptes », dont le catalogue n'a que la clé ES256 : son ancien format et son enveloppe classique sont lus en
    // transition. « commandes », déjà hybride pour le catalogue : ni son ancien format, ni une enveloppe classique, même
    // signée de sa vraie clé ES256 (aucune rétrogradation). « commandes » (hybride) ne lit rien de classique.
    const droitComptes = { ...signeAncien('PATCH', reserver, { quantite: 1 }, clesDesServices.comptes.ec.privateKey, 'comptes') };
    // « comptes » pas encore hybride pour le catalogue (passage classique) ; tout hybride avec les jetons composites.
    assert.equal(await envoyer('catalogue', reserver, droitComptes), COMPOSITE ? 401 : 403);
    assert.equal(await envoyer('catalogue', reserver, signe('PATCH', reserver, { quantite: 1 }, clesDesServices.comptes, 'catalogue', { classique: true }, 'comptes')), COMPOSITE ? 401 : 403);
    assert.equal(await envoyer('catalogue', reserver, signeAncien('PATCH', reserver, { quantite: 1 })), 401);
    assert.equal(await envoyer('catalogue', reserver, signe('PATCH', reserver, { quantite: 1 }, clesDesServices.commandes, 'catalogue', { classique: true })), 401);
    assert.equal(await envoyer('commandes', '/api/commandes', signeAncien('GET', '/api/commandes', undefined, clesDesServices.catalogue.ec.privateKey, 'catalogue', 'commandes'), 'GET'), 401);
    assert.equal(await envoyer('commandes', '/api/commandes', signe('GET', '/api/commandes', undefined, clesDesServices.catalogue, 'commandes', { classique: true }, 'catalogue'), 'GET'), 401);
    assert.notEqual(await envoyer('commandes', '/api/commandes', signe('GET', '/api/commandes', undefined, clesDesServices.catalogue, 'commandes', {}, 'catalogue'), 'GET'), 401);
    ok("hybride : l'ancien format et l'enveloppe classique lus en transition, seulement d'un service pas encore hybride");
    // Rotation sans coupure : l'ancien jeu de clés de « commandes » signe encore une enveloppe acceptée, à côté du nouveau.
    await accepte(signe('PATCH', reserver, { quantite: 1 }, ancienneDeCommandes));
    await accepte(signe('PATCH', reserver, { quantite: 1 }));
    ok('agilité : rotation de clé sans coupure (ancienne et nouvelle clé acceptées)');
    // Les attaques sur l'enveloppe hybride de « commandes ».
    const bonne = signe('PATCH', reserver, { quantite: 1 })['x-humalis-enveloppe'];
    const [entete, corps, signatureEc, signatureMl] = bonne.split('.');
    const lu = JSON.parse(Buffer.from(entete, 'base64url').toString());
    const reecrit = (plus) => Buffer.from(JSON.stringify({ ...lu, ...plus })).toString('base64url');
    const bit = (texte, rang) => {
      const o = Buffer.from(texte, 'base64url');
      o[rang] ^= 1;
      return o.toString('base64url');
    };
    const autre = paire();
    const attaques = {
      mlDsaRetiree: [entete, corps, signatureEc].join('.'),
      mlDsaRetireeEnteteClassique: [reecrit({ alg: ['ES256'], kid: [lu.kid[0]] }), corps, signer('sha256', entreeSignee('service', reecrit({ alg: ['ES256'], kid: [lu.kid[0]] }), corps), { key: clesDesServices.commandes.ec.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')].join('.'),
      ecdsaRetiree: [reecrit({ alg: ['ML-DSA-65'], kid: [lu.kid[1]] }), corps, signatureMl].join('.'),
      moitieFausseMl: [entete, corps, signatureEc, bit(signatureMl, 100)].join('.'),
      moitieFausseEc: [entete, corps, bit(signatureEc, 10), signatureMl].join('.'),
      mlDAutreCle: [reecrit({ kid: [lu.kid[0], idDeCle(autre.ml.publicKey)] }), corps, signatureEc, signer(null, entreeSignee('service', reecrit({ kid: [lu.kid[0], idDeCle(autre.ml.publicKey)] }), corps), autre.ml.privateKey).toString('base64url')].join('.'),
      mlDUnAutreService: [reecrit({ kid: [lu.kid[0], idDeCle(clesDesServices.comptes.ml.publicKey)] }), corps, signatureEc, signatureMl].join('.'),
      signaturesEchangees: [entete, corps, signatureMl, signatureEc].join('.'),
      algDansLAutreOrdre: [reecrit({ alg: ['ML-DSA-65', 'ES256'], kid: [lu.kid[1], lu.kid[0]] }), corps, signatureMl, signatureEc].join('.'),
      algChange: [reecrit({ alg: ['ES256', 'ML-DSA-87'] }), corps, signatureEc, signatureMl].join('.'),
      algNone: [reecrit({ alg: ['none'] }), corps].join('.'),
      kidInconnu: [reecrit({ kid: ['AAAAAAAAAAAAAAAA', lu.kid[1]] }), corps, signatureEc, signatureMl].join('.'),
      enteteTronque: [entete.slice(0, 12), corps, signatureEc, signatureMl].join('.'),
      versionAbaissee: [reecrit({ v: 0 }), corps, signatureEc, signatureMl].join('.'),
      cleRevoquee: sceller({ ec: revoqueeDeCommandes.ec, ml: clesDesServices.commandes.ml }, JSON.stringify(charge('PATCH', reserver, { quantite: 1 }))),
      autreUsage: sceller(clesDesServices.commandes, JSON.stringify(charge('PATCH', reserver, { quantite: 1 })), { usage: 'jeton' }),
      clesDesComptes: sceller(clesDesServices.comptes, JSON.stringify(charge('PATCH', reserver, { quantite: 1 }))),
      signatureDer: [entete, corps, signer('sha256', entreeSignee('service', entete, corps), { key: clesDesServices.commandes.ec.privateKey, dsaEncoding: 'der' }).toString('base64url'), signatureMl].join('.'),
    };
    const statuts = {};
    for (const [nom, enveloppe] of Object.entries(attaques)) statuts[nom] = await envoyer('catalogue', reserver, { 'x-humalis-enveloppe': enveloppe, 'content-type': 'application/json' });
    assert.deepEqual(statuts, Object.fromEntries(Object.keys(attaques).map((n) => [n, 401])));
    // Deux clés de deux services dans une enveloppe, chacune signée pour de vrai : celui qui aurait forgé la signature
    // ES256 d'un service (un ordinateur quantique) et tiendrait la clé ML-DSA d'un autre ne parle au nom d'aucun des deux.
    // « commandes » connaît les deux clés de chacun.
    const melange = (ec, ml, de) => {
      const entete = Buffer.from(JSON.stringify({ v: 1, u: 'service', alg: ['ES256', 'ML-DSA-65'], kid: [idDeCle(ec.publicKey), idDeCle(ml.publicKey)] })).toString('base64url');
      const corps = Buffer.from(JSON.stringify(charge('GET', '/api/commandes', undefined, de, 'commandes'))).toString('base64url');
      const entree = entreeSignee('service', entete, corps);
      return { 'x-humalis-enveloppe': [entete, corps, signer('sha256', entree, { key: ec.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url'), signer(null, entree, ml.privateKey).toString('base64url')].join('.') };
    };
    assert.equal(await envoyer('commandes', '/api/commandes', melange(clesDesServices.catalogue.ec, clesDesServices.comptes.ml, 'catalogue'), 'GET'), 401);
    assert.equal(await envoyer('commandes', '/api/commandes', melange(clesDesServices.comptes.ec, clesDesServices.catalogue.ml, 'comptes'), 'GET'), 401);
    assert.notEqual(await envoyer('commandes', '/api/commandes', melange(clesDesServices.catalogue.ec, clesDesServices.catalogue.ml, 'catalogue'), 'GET'), 401);
    // L'enveloppe hybride ratée, avec une enveloppe classique de « commandes » à côté : la classique ne vaut pas mieux.
    assert.equal(await envoyer('catalogue', reserver, { 'x-humalis-enveloppe': attaques.mlDsaRetiree, 'x-humalis-enveloppe-classique': signe('PATCH', reserver, { quantite: 1 }, clesDesServices.commandes, 'catalogue', { classique: true })['x-humalis-enveloppe'] }), 401);
    // Et l'ancien format à côté d'une enveloppe : l'enveloppe seule compte, et elle doit tenir.
    assert.equal(await envoyer('catalogue', reserver, { ...signeAncien('PATCH', reserver, { quantite: 1 }), 'x-humalis-enveloppe': attaques.kidInconnu }), 401);
    assert.equal(await stock(), avant - reserves);
    ok("hybride : signature ML-DSA retirée, composite à moitié faux, « alg » substitué, « kid » inconnu ou révoqué, en-tête tronqué, autre usage : refusés");
    // Un message de l'ancien format : lu par le catalogue (transition) de « comptes » seulement ; refusé par « commandes ».
    const ancienMessage = (de, vers, cle) => {
      const payload = Buffer.from(JSON.stringify({ de, vers, methode: 'POST', chemin: '/humalis/messages', id: String(Math.random()), message: 'inconnu-ici', corps: {}, quand: Date.now() })).toString('base64url');
      return JSON.stringify({ payload, signature: signer('sha256', Buffer.from(payload), { key: cle, dsaEncoding: 'ieee-p1363' }).toString('base64url') });
    };
    const direct = (nom) => 'http://127.0.0.1:' + ports[nom] + '/humalis/messages';
    assert.equal((await fetch(direct('catalogue'), { method: 'POST', headers: json, body: ancienMessage('comptes', 'catalogue', clesDesServices.comptes.ec.privateKey) })).status, COMPOSITE ? 401 : 409);
    assert.equal((await fetch(direct('catalogue'), { method: 'POST', headers: json, body: ancienMessage('commandes', 'catalogue', clesDesServices.commandes.ec.privateKey) })).status, 401);
    assert.equal((await fetch(direct('commandes'), { method: 'POST', headers: json, body: ancienMessage('catalogue', 'commandes', clesDesServices.catalogue.ec.privateKey) })).status, 401);
    ok("agilité : un message de l'ancien format lu en transition seulement, d'un service pas encore hybride");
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
  // la politique hybride (celle par défaut) sans la clé ML-DSA de ce service, une transition sans date de fin.
  // « attendu » : le service démarre normalement ; il est arrêté dès que cette ligne apparaît dans son journal.
  const demarrer = (plus, attendu) => new Promise((resoudre) => {
    const e = spawn('node', ['dist/src/demarrer.js'], { cwd: racine + '/commandes', env: { ...process.env, ...commun, HUMALIS_SERVICE_CLE_PRIVEE: privees(clesDesServices.commandes), PORT: String(portDemarrages), ...plus } });
    let sortie = '';
    const lire = (d) => {
      sortie += d;
      if (attendu && attendu.test(sortie)) e.kill('SIGTERM');
    };
    e.stdout.on('data', lire);
    e.stderr.on('data', lire);
    const minuteur = setTimeout(() => e.kill('SIGTERM'), 15_000);
    e.on('exit', (code) => {
      clearTimeout(minuteur);
      resoudre({ code, sortie });
    });
  });
  // Avec les jetons composites : la partie ES256 de la clé composite reprise comme clé de service (RFC 10073, 3.1).
  const cleDesJetonsEnService = COMPOSITE
    ? (() => {
        const pub = Buffer.from(clesComposites.privateJwk.pub, 'base64url').subarray(1952);
        const d = Buffer.from(clesComposites.privateJwk.priv, 'base64url').subarray(39, 71);
        return createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: d.toString('base64url'), x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') }, format: 'jwk' }).export({ type: 'pkcs8', format: 'pem' });
      })()
    : privateKey;
  const memeCle = await demarrer({ HUMALIS_SERVICE_CLE_PRIVEE: b64(cleDesJetonsEnService) + ',' + b64(clesDesServices.commandes.ml.privateKey), HUMALIS_SECURITE_POLITIQUE: 'transition', HUMALIS_SECURITE_TRANSITION_JUSQUA: '2099-01-01' });
  assert.notEqual(memeCle.code, 0);
  assert.match(memeCle.sortie, /jamais la même clé pour deux usages/);
  const hybride = await demarrer({ HUMALIS_SERVICE_CLE_PRIVEE: b64(clesDesServices.commandes.ec.privateKey) });
  assert.notEqual(hybride.code, 0);
  assert.match(hybride.sortie, /hybride demande la clé ML-DSA-65/);
  const sansFin = await demarrer({ HUMALIS_SECURITE_POLITIQUE: 'transition' });
  assert.notEqual(sansFin.code, 0);
  assert.match(sansFin.sortie, /HUMALIS_SECURITE_TRANSITION_JUSQUA/);
  ok('agilité : une clé pour deux usages, l’hybride sans clé ML-DSA ou une transition sans fin arrêtent le service');
  // Une transition dont toutes les clés sont doubles se comporte en hybride, et le dit.
  const doubles = await demarrer({ HUMALIS_SECURITE_POLITIQUE: 'transition', HUMALIS_SECURITE_TRANSITION_JUSQUA: '2099-01-01', HUMALIS_SERVICE_COMPTES_CLE: publiques(clesDesServices.comptes), HUMALIS_SERVICE_CATALOGUE_CLE: publiques(clesDesServices.catalogue), HUMALIS_SERVICE_COMMANDES: '' }, / prêt : http/);
  assert.match(doubles.sortie, /toutes les clés sont doubles/);
  ok('hybride : une transition dont toutes les clés sont doubles se comporte en hybride');
  console.log('Les services se parlent.');
} catch (erreur) {
  console.error(erreur);
  for (const [nom, j] of Object.entries(journaux)) console.error('--- ' + nom + '\n' + j.slice(-3000));
  process.exitCode = 1;
} finally {
  for (const e of enfants) e.kill('SIGTERM');
  suivi.close();
}
