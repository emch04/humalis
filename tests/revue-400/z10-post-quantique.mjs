// Scénario de la zone 10 : le post-quantique au bout, sur un projet en services lancé en production. Les jetons
// composites ML-DSA-65-ES256 présentés directement, les politiques « transition » et « classique », la date de fin,
// HUMALIS_SECURITE_CLES_REVOQUEES. node z10-post-quantique.mjs <dossier des services>
import { createDecipheriv, createHash, createHmac, createPrivateKey, createPublicKey, generateKeyPairSync, hkdfSync, randomUUID, sign } from 'node:crypto';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { ADMIN, baseNeuve, connecter, lancer, pause, requete, toutArreter } from './aide.mjs';
import { portsLibres } from '../aide-ports.ts';

const [racine] = process.argv.slice(2);
const NOMS = ['comptes', 'catalogue', 'commandes'];
const pack = createRequire(join(racine, 'comptes', 'package.json'))('@astratra/security');
const encodage = { privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } };
const b64 = (texte) => Buffer.from(texte).toString('base64');
const enc = (objet) => Buffer.from(JSON.stringify(objet)).toString('base64url');
const releve = {};

/** Les trois services. « sansMl » : ceux qui n'ont pas encore leur clé ML-DSA ; « tous », « env » : des réglages. */
async function projet({ sansMl = [], env = {}, tous = {}, jetons = pack.generateJwtKeyPair('ML-DSA-65-ES256'), cles } = {}) {
  cles ??= Object.fromEntries(NOMS.map((nom) => [nom, { classique: generateKeyPairSync('ec', { namedCurve: 'P-256', ...encodage }), pq: generateKeyPairSync('ml-dsa-65', encodage) }]));
  const ports = await portsLibres(NOMS.length);
  const adresses = Object.fromEntries(NOMS.map((nom, i) => ['HUMALIS_SERVICE_' + nom.toUpperCase(), 'http://127.0.0.1:' + ports[i]]));
  const publiques = Object.fromEntries(NOMS.map((nom) => ['HUMALIS_SERVICE_' + nom.toUpperCase() + '_CLE', b64(cles[nom].classique.publicKey) + (sansMl.includes(nom) ? '' : ',' + b64(cles[nom].pq.publicKey))]));
  const services = {};
  for (const [i, nom] of NOMS.entries()) {
    const base = await baseNeuve('sqlite', join(racine, nom));
    services[nom] = await lancer(join(racine, nom), {
      ...adresses,
      ...publiques,
      ...base.env,
      HUMALIS_SERVICE_CLE_PRIVEE: b64(cles[nom].classique.privateKey) + (sansMl.includes(nom) ? '' : ',' + b64(cles[nom].pq.privateKey)),
      HUMALIS_COMPTES_CLE_PUBLIQUE: b64(JSON.stringify(jetons.publicJwk)),
      ...(nom === 'comptes' ? { HUMALIS_COMPTES_CLE_PRIVEE: b64(JSON.stringify(jetons.privateJwk)) } : {}),
      HUMALIS_RELAIS: '1',
      HUMALIS_ECOUTE: '127.0.0.1',
      ...tous,
      ...(env[nom] ?? {}),
    }, ports[i]).catch((erreur) => ({ refusDeDemarrer: String(erreur.message ?? erreur) }));
    services[nom].fichier = join(racine, nom, base.env.HUMALIS_BASE);
  }
  const k = (nom) => ({ ES256: createPrivateKey(cles[nom].classique.privateKey), 'ML-DSA-65': createPrivateKey(cles[nom].pq.privateKey) });
  return {
    services,
    cles,
    jetons,
    k,
    hybride: (nom) => pack.createEnvelope({ usage: 'service', policy: 'hybride', algorithms: ['ES256', 'ML-DSA-65'], signingKeys: k(nom) }),
    classique: (nom) => pack.createEnvelope({ usage: 'service', policy: 'classique', algorithms: ['ES256'], signingKeys: { ES256: k(nom).ES256 } }),
  };
}

/** Le jeton gardé côté serveur pour un identifiant de session : lu dans la base du service des comptes, ouvert avec l'identifiant. */
async function jetonDeLaSession(fichier, id) {
  const { DatabaseSync } = await import('node:sqlite');
  const base = new DatabaseSync(fichier, { readOnly: true });
  const cle = createHash('sha256').update('astratra-server-session\0').update(id, 'utf8').digest('hex');
  // La table des sessions du service des comptes : la ligne de cette empreinte, et son jeton scellé.
  const ligne = base.prepare('SELECT data FROM humalis_sessions WHERE id = ?').get(cle);
  const scelle = JSON.parse(ligne.data).scelle;
  base.close();
  const octets = Buffer.from(scelle, 'base64url');
  const ouvre = createDecipheriv('aes-256-gcm', Buffer.from(hkdfSync('sha256', Buffer.from(id, 'hex'), Buffer.alloc(0), 'astratra-server-session-token', 32)), octets.subarray(0, 12), { authTagLength: 16 });
  ouvre.setAAD(Buffer.from(cle, 'utf8'));
  ouvre.setAuthTag(octets.subarray(12, 28));
  return Buffer.concat([ouvre.update(octets.subarray(28)), ouvre.final()]).toString('utf8');
}

const charge = (id, plus = {}) => Buffer.from(JSON.stringify({ de: 'commandes', vers: 'catalogue', quand: Date.now(), methode: 'PATCH', chemin: '/api/produits/faire/reserver/' + id, corps: { quantite: 1 }, numero: randomUUID(), ...plus }));
const ancienFormat = (p, nom, octets) => {
  const c0 = Buffer.from(octets).toString('base64url');
  return { 'x-humalis-charge': c0, 'x-humalis-signature': sign('sha256', Buffer.from(c0), { key: p.k(nom).ES256, dsaEncoding: 'ieee-p1363' }).toString('base64url') };
};
/** Un cas : les services lancés avec ces réglages, un produit créé par l'admin, puis les appels signés au catalogue. */
async function cas(options, faire) {
  const p = await projet(options);
  try {
    const refus = Object.fromEntries(Object.entries(p.services).filter(([, s]) => s.refusDeDemarrer).map(([nom, s]) => [nom, /HUMALIS_[A-Z_]+/.exec(s.refusDeDemarrer)?.[0] ?? 'refus']));
    if (!p.services.comptes.base || !p.services.catalogue.base) return { refusDeDemarrer: refus };
    const admin = await connecter(p.services.comptes.base, ADMIN);
    const cree = await requete(p.services.catalogue.base, 'POST', '/api/produits', admin.entetes, { nom: 'Tasse', stock: 500 });
    const id = cree.j?.id;
    const appel = async (entetes) => (await requete(p.services.catalogue.base, 'PATCH', '/api/produits/faire/reserver/' + id, entetes, { quantite: 1 })).s;
    return { ...(Object.keys(refus).length ? { refusDeDemarrer: refus } : {}), ...(await faire(p, id, appel, admin, cree.s)) };
  } finally {
    toutArreter();
    await pause(300);
  }
}

try {
  // ── 1. Politique hybride (celle d'un projet neuf) : les jetons composites présentés directement à deux services.
  releve.jetons = await cas({}, async (p, _id, _appel, admin) => {
    const jeton = await jetonDeLaSession(p.services.comptes.fichier, admin.jeton);
    const [e, c, s] = jeton.split('.');
    const entete = JSON.parse(Buffer.from(e, 'base64url'));
    const contenu = JSON.parse(Buffer.from(c, 'base64url'));
    const signature = Buffer.from(s, 'base64url');
    const essayer = async (j) => [(await requete(p.services.comptes.base, 'GET', '/auth/me', { authorization: 'Bearer ' + j })).s, (await requete(p.services.catalogue.base, 'POST', '/api/produits', { authorization: 'Bearer ' + j }, { nom: 'x', stock: 1 })).s];
    const forges = {};
    const ajouter = async (nom, j) => (forges[nom] = (await essayer(j)).every((statut) => statut === 401));
    const ml = signature.subarray(0, 3309).toString('base64url');
    const ec = signature.subarray(3309).toString('base64url');
    await ajouter('la moitié ML-DSA seule', [e, c, ml].join('.'));
    await ajouter('la moitié ECDSA seule', [e, c, ec].join('.'));
    await ajouter('sans signature', [e, c, ''].join('.'));
    const change = Buffer.from(signature);
    change[change.length - 1] ^= 1;
    await ajouter('un octet changé', [e, c, change.toString('base64url')].join('.'));
    await ajouter('la charge changée (le rôle)', [e, enc({ ...contenu, role: 'admin', id: 'x' }), s].join('.'));
    for (const alg of ['ES256', 'ML-DSA-65', 'HS256', 'none']) {
      await ajouter('algorithme ' + alg + ', signature entière', [enc({ ...entete, alg }), c, s].join('.'));
      await ajouter('algorithme ' + alg + ', moitié ECDSA', [enc({ ...entete, alg }), c, ec].join('.'));
      await ajouter('algorithme ' + alg + ', moitié ML-DSA', [enc({ ...entete, alg }), c, ml].join('.'));
    }
    // HS256 signé avec la clé publique comme secret (la confusion classique).
    for (const [nom, secret] of [['le JSON de la clé publique', JSON.stringify(p.jetons.publicJwk)], ['ses octets', Buffer.from(p.jetons.publicJwk.pub, 'base64url')]]) {
      const e2 = enc({ alg: 'HS256', typ: 'JWT', kid: entete.kid });
      const c2 = enc({ ...contenu, role: 'admin' });
      await ajouter('HS256 avec ' + nom, [e2, c2, createHmac('sha256', secret).update(e2 + '.' + c2).digest('base64url')].join('.'));
    }
    // La clé d'un attaquant, sous son identifiant puis sous celui de la vraie clé.
    const pirate = pack.generateJwtKeyPair('ML-DSA-65-ES256');
    await ajouter('la clé d’un attaquant', pack.signJwt({ ...contenu, role: 'admin' }, pirate.privateJwk, { algorithm: 'ML-DSA-65-ES256' }));
    await ajouter('la clé d’un attaquant sous le vrai identifiant', pack.signJwt({ ...contenu, role: 'admin' }, { ...pirate.privateJwk, kid: entete.kid }, { algorithm: 'ML-DSA-65-ES256' }));
    // La clé d'un service (celle qui signe entre services) présentée comme clé des jetons.
    for (const nom of NOMS) {
      const e2 = enc({ alg: 'ES256', typ: 'JWT', kid: entete.kid });
      const c2 = enc({ ...contenu, role: 'admin' });
      await ajouter('ES256 par la clé du service ' + nom, [e2, c2, sign('sha256', Buffer.from(e2 + '.' + c2), { key: p.k(nom).ES256, dsaEncoding: 'ieee-p1363' }).toString('base64url')].join('.'));
    }
    await ajouter('la révision du format changée', [enc({ ...entete, pqrev: 'autre' }), c, s].join('.'));
    await ajouter('sans identifiant de clé', [enc(Object.fromEntries(Object.entries(entete).filter(([nom]) => nom !== 'kid'))), c, s].join('.'));
    const temoin = await essayer(admin.jeton);
    await requete(p.services.comptes.base, 'POST', '/auth/logout', admin.entetes, {});
    await pause(700);
    return { algorithme: entete.alg, identifiantDeSession: admin.jeton.length, temoin, forges, apresLaDeconnexion: [await essayer(admin.jeton), await essayer(jeton)] };
  });

  // ── 2. Transition : « commandes » n'a pas encore sa clé ML-DSA ; la date de fin tombe dans quelques secondes.
  const fin = new Date(Date.now() + 14000).toISOString();
  releve.transition = await cas({ sansMl: ['commandes'], tous: { HUMALIS_SECURITE_POLITIQUE: 'transition', HUMALIS_SECURITE_TRANSITION_JUSQUA: fin } }, async (p, id, appel) => {
    const r = {};
    // Ce que la transition permet : la signature classique, et l'ancien format, d'un service pas encore hybride.
    r.permis = [await appel({ 'x-humalis-enveloppe': p.classique('commandes').seal(charge(id)) }), await appel(ancienFormat(p, 'commandes', charge(id)))];
    const rejouee = ancienFormat(p, 'commandes', charge(id));
    r.ancienFormatRejoue = [await appel(rejouee), await appel(rejouee)];
    // Un service déjà hybride (« comptes ») : sa signature hybride est lue (403 : il n'a pas ce droit), jamais sa signature classique seule (401).
    r.hybrideDUnServiceHybride = await appel({ 'x-humalis-enveloppe': p.hybride('comptes').seal(charge(id, { de: 'comptes' })) });
    r.refuses = {
      'la signature classique d’un service déjà hybride': await appel({ 'x-humalis-enveloppe': p.classique('comptes').seal(charge(id, { de: 'comptes' })) }),
      'l’ancien format d’un service déjà hybride': await appel(ancienFormat(p, 'comptes', charge(id, { de: 'comptes' }))),
      'un service hybride qui signe au nom de celui qui ne l’est pas (classique)': await appel({ 'x-humalis-enveloppe': p.classique('comptes').seal(charge(id)) }),
      'le même, en ancien format': await appel(ancienFormat(p, 'comptes', charge(id))),
      'une clé ML-DSA inventée pour le service pas encore hybride': await appel({ 'x-humalis-enveloppe': p.hybride('commandes').seal(charge(id)) }),
      'l’ancien format vieux de six minutes': await appel(ancienFormat(p, 'commandes', charge(id, { quand: Date.now() - 6 * 60000 }))),
      'l’ancien format pour un autre service': await appel(ancienFormat(p, 'commandes', charge(id, { vers: 'comptes' }))),
      'l’ancien format pour une autre action': await appel(ancienFormat(p, 'commandes', charge(id, { chemin: '/api/produits/faire/solder/' + id }))),
    };
    // Après la date, sans redémarrer : plus rien de classique ne passe.
    await pause(Math.max(0, Date.parse(fin) - Date.now() + 1500));
    r.apresLaDate = [await appel({ 'x-humalis-enveloppe': p.classique('commandes').seal(charge(id)) }), await appel(ancienFormat(p, 'commandes', charge(id)))];
    return r;
  });
  // Une transition sans date, ou avec une date illisible : le service refuse de démarrer.
  releve.transitionSansDate = (await cas({ sansMl: ['commandes'], tous: { HUMALIS_SECURITE_POLITIQUE: 'transition' } }, async () => ({}))).refusDeDemarrer;
  releve.transitionDateIllisible = (await cas({ sansMl: ['commandes'], tous: { HUMALIS_SECURITE_POLITIQUE: 'transition', HUMALIS_SECURITE_TRANSITION_JUSQUA: 'demain' } }, async () => ({}))).refusDeDemarrer;

  // ── 3. Classique partout : ES256 seul ; l'ancien format n'est plus lu.
  releve.classique = await cas({ tous: { HUMALIS_SECURITE_POLITIQUE: 'classique' } }, async (p, id, appel) => {
    const meme = { 'x-humalis-enveloppe': p.classique('commandes').seal(charge(id)) };
    return { rejeu: [await appel(meme), await appel(meme)], ancienFormat: await appel(ancienFormat(p, 'commandes', charge(id))), parUnAutreService: await appel({ 'x-humalis-enveloppe': p.classique('comptes').seal(charge(id)) }) };
  });

  // ── 4. HUMALIS_SECURITE_CLES_REVOQUEES, au catalogue : chaque moitié de la clé d'un service, puis la clé des jetons.
  const modele = await projet();
  toutArreter();
  await pause(300);
  const idDe = (pem) => pack.envelopeKeyIdOf(createPublicKey(pem));
  const revoquer = (liste) => cas({ cles: modele.cles, jetons: modele.jetons, env: { catalogue: { HUMALIS_SECURITE_CLES_REVOQUEES: liste } } }, async (p, id, appel, _admin, cree) => ({ sessionAuCatalogue: cree, appelSigne: await appel({ 'x-humalis-enveloppe': p.hybride('commandes').seal(charge(id)) }) }));
  releve.revoquees = {
    temoin: await revoquer(''),
    moitieES256: await revoquer(idDe(modele.cles.commandes.classique.publicKey)),
    moitieMlDsa: await revoquer(idDe(modele.cles.commandes.pq.publicKey)),
    cleDesJetons: await revoquer(modele.jetons.publicJwk.kid),
  };
  // Un service dont la propre clé est révoquée refuse de démarrer.
  releve.saPropreCle = (await cas({ cles: modele.cles, jetons: modele.jetons, env: { commandes: { HUMALIS_SECURITE_CLES_REVOQUEES: idDe(modele.cles.commandes.pq.publicKey) } } }, async () => ({}))).refusDeDemarrer;
} finally {
  toutArreter();
}
console.log(JSON.stringify(releve));
process.exit(0);
