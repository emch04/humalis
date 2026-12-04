// Scénario de la zone 10 : les clés d'accès hybrides (ES256 et ML-DSA-65, extension « astratraPq ») jouées au bout,
// de l'enregistrement à la connexion, contre le serveur produit lancé en production.
// node z10-cles-acces.mjs <dossier du serveur produit>
import { createHash } from 'node:crypto';
import { MOT_DE_PASSE, baseNeuve, envEmails, fauxSmtp, inscrire, lancer, requete, toutArreter } from './aide.mjs';
import { CONTEXTES, authentificateur, b64 } from './z10-authentificateur.mjs';

const [dossier] = process.argv.slice(2);
const sha256 = (d) => createHash('sha256').update(d).digest();
const smtp = await fauxSmtp();
const base = await baseNeuve('sqlite', dossier);
// Derrière un relais (HUMALIS_RELAIS=1) : chaque requête du scénario arrive d'une autre adresse, pour ne pas buter sur la
// limite des portes où l'on devine un secret (trente essais par adresse).
const serveur = await lancer(dossier, { ...envEmails(smtp), ...base.env, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), WEBAUTHN_ALLOWED_ORIGINS: 'https://site.essai.test', HUMALIS_RELAIS: '1' });
const releve = {};
let numero = 0;
const q = (methode, chemin, entetes, corps) => requete(serveur.base, methode, chemin, { origin: 'https://site.essai.test', 'x-forwarded-for': '10.1.' + ((++numero >> 8) & 255) + '.' + (numero & 255), ...entetes }, corps);
/** Les octets que signe l'authentificateur à la connexion. */
const signes = (r) => Buffer.concat([Buffer.from(r.response.authenticatorData, 'base64url'), sha256(Buffer.from(r.response.clientDataJSON, 'base64url'))]);

try {
  const A = await inscrire(serveur.base, smtp, 'a@essai.test');
  const B = await inscrire(serveur.base, smtp, 'b@essai.test');
  const cleA = authentificateur();
  const cleB = authentificateur();
  const classiqueA = authentificateur({ hybride: false });
  const autre = authentificateur();

  const enregistrer = async (qui, cle, options = {}, retouche = (x) => x) => {
    const o = await q('POST', '/auth/cle-acces/inscription/options', qui.entetes, { motDePasse: MOT_DE_PASSE });
    if (o.s !== 200) return o.s;
    return (await q('POST', '/auth/cle-acces/inscription/verifier', qui.entetes, { reponse: retouche(cle.enregistrer(o.j, options)), nom: 'Essai' })).s;
  };
  const connexion = async (cle, options = {}, retouche = (x) => x) => {
    const o = (await q('POST', '/auth/cle-acces/connexion/options', {}, {})).j;
    const reponse = retouche(cle.connecter(o.options, options));
    const v = await q('POST', '/auth/cle-acces/connexion/verifier', {}, { ceremonie: o.ceremonie, reponse });
    return { s: v.s, email: v.j?.data?.user?.email ?? null, ceremonie: o.ceremonie, reponse };
  };

  // ── L'enregistrement.
  releve.optionsSansPreuve = [(await q('POST', '/auth/cle-acces/inscription/options', A.entetes, {})).s, (await q('POST', '/auth/cle-acces/inscription/options', A.entetes, { motDePasse: 'faux' })).s, (await q('POST', '/auth/cle-acces/inscription/options', {}, { motDePasse: MOT_DE_PASSE })).s];
  releve.secondeCleFausse = {
    signatureDUneAutre: await enregistrer(A, authentificateur(), {}, (r) => ((r.clientExtensionResults.astratraPq.signature = b64(autre.signerPq(Buffer.from('x'), CONTEXTES.create))), r)),
    cleDUneAutre: await enregistrer(A, authentificateur(), {}, (r) => ((r.clientExtensionResults.astratraPq.publicKey = b64(autre.pqPublique)), r)),
    extensionVide: await enregistrer(A, authentificateur(), {}, (r) => ((r.clientExtensionResults.astratraPq = {}), r)),
    algorithmeInconnu: await enregistrer(A, authentificateur(), {}, (r) => ((r.clientExtensionResults.astratraPq.alg = 'ML-DSA-44'), r)),
  };
  releve.clesApresLesRefus = (await q('GET', '/auth/cle-acces', A.entetes)).j.length;
  releve.enregistrements = [await enregistrer(A, cleA), await enregistrer(B, cleB), await enregistrer(A, classiqueA)];
  // Un autre compte présente l'identifiant de la clé de A : il ne la remplace pas.
  const memeIdentifiant = await enregistrer(B, authentificateur(), { idImpose: cleA.id });
  releve.memeIdentifiantParUnAutre = memeIdentifiant >= 400;
  releve.cles = [(await q('GET', '/auth/cle-acces', A.entetes)).j.length, (await q('GET', '/auth/cle-acces', B.entetes)).j.length];

  // ── La connexion : les témoins.
  const temoin = await connexion(cleA, { compte: A.id });
  releve.temoins = [[temoin.s, temoin.email], Object.values(await connexion(cleB)).slice(0, 2), Object.values(await connexion(classiqueA)).slice(0, 2)];

  // ── Les attaques : chacune doit être refusée, et n'ouvrir aucune session.
  const refus = {};
  const noter = async (nom, essai) => {
    const r = await essai;
    refus[nom] = r.email === null && r.s >= 400 && r.s !== 429;
  };
  // Rejouer.
  await noter('la même réponse, la même cérémonie', q('POST', '/auth/cle-acces/connexion/verifier', {}, { ceremonie: temoin.ceremonie, reponse: temoin.reponse }).then((v) => ({ s: v.s, email: v.j?.data?.user?.email ?? null })));
  const neuve = (await q('POST', '/auth/cle-acces/connexion/options', {}, {})).j;
  await noter('la même réponse, une cérémonie neuve', q('POST', '/auth/cle-acces/connexion/verifier', {}, { ceremonie: neuve.ceremonie, reponse: temoin.reponse }).then((v) => ({ s: v.s, email: v.j?.data?.user?.email ?? null })));
  // La signature classique seule, pour une clé enregistrée hybride.
  await noter('la signature classique seule', connexion(cleA, { avecPq: false }));
  await noter('l’extension vide', connexion(cleA, {}, (r) => ((r.clientExtensionResults = { astratraPq: {} }), r)));
  await noter('l’extension nulle', connexion(cleA, {}, (r) => ((r.clientExtensionResults = { astratraPq: null }), r)));
  await noter('sans résultats d’extension', connexion(cleA, {}, (r) => (delete r.clientExtensionResults, r)));
  // La seconde signature fausse.
  await noter('la seconde signature d’un autre compte', connexion(cleA, {}, (r) => ((r.clientExtensionResults.astratraPq.signature = b64(cleB.signerPq(signes(r), CONTEXTES.get))), r)));
  await noter('la seconde signature dans le contexte de l’enregistrement', connexion(cleA, { contexte: CONTEXTES.create }));
  await noter('l’algorithme changé', connexion(cleA, {}, (r) => ((r.clientExtensionResults.astratraPq.alg = 'ES256'), r)));
  await noter('la seconde signature d’une connexion d’avant', connexion(cleA, {}, (r) => ((r.clientExtensionResults.astratraPq.signature = temoin.reponse.clientExtensionResults.astratraPq.signature), r)));
  await noter('une seconde clé fournie avec la réponse', connexion(cleA, {}, (r) => ((r.clientExtensionResults.astratraPq = { alg: 'ML-DSA-65', publicKey: b64(autre.pqPublique), signature: b64(autre.signerPq(signes(r), CONTEXTES.get)) }), r)));
  // Les échanges entre comptes.
  await noter('la réponse de A sous l’identifiant de la clé de B', connexion(cleA, {}, (r) => ((r.id = r.rawId = cleB.id), r)));
  await noter('la clé de A au nom du compte B', connexion(cleA, { compte: B.id }));
  await noter('la clé classique sous l’identifiant de la clé hybride', connexion(classiqueA, {}, (r) => ((r.id = r.rawId = cleA.id), r)));
  await noter('la clé hybride sous l’identifiant de la clé classique', connexion(cleA, {}, (r) => ((r.id = r.rawId = classiqueA.id), r)));
  // Les cérémonies.
  const [o1, o2] = [(await q('POST', '/auth/cle-acces/connexion/options', {}, {})).j, (await q('POST', '/auth/cle-acces/connexion/options', {}, {})).j];
  const verifier = (ceremonie, reponse) => q('POST', '/auth/cle-acces/connexion/verifier', {}, { ceremonie, reponse }).then((v) => ({ s: v.s, email: v.j?.data?.user?.email ?? null }));
  const defiDUneAutre = await verifier(o2.ceremonie, cleA.connecter(o1.options));
  releve.defiDUneAutreCeremonie = defiDUneAutre.s;
  refus['le défi d’une autre cérémonie'] = defiDUneAutre.email === null && defiDUneAutre.s >= 400;
  await noter('la cérémonie en tableau', verifier([o1.ceremonie], cleA.connecter(o1.options)));
  await noter('l’identifiant du compte à la place de la cérémonie', verifier(A.id, cleA.connecter(o1.options)));
  await noter('une cérémonie inventée', verifier('ceremonie:' + A.id, cleA.connecter(o1.options)));
  releve.refus = refus;

  // Dix fois la même réponse en même temps : une seule session.
  const o = (await q('POST', '/auth/cle-acces/connexion/options', {}, {})).j;
  const reponse = cleA.connecter(o.options);
  const lot = await Promise.all(Array.from({ length: 10 }, () => q('POST', '/auth/cle-acces/connexion/verifier', {}, { ceremonie: o.ceremonie, reponse })));
  releve.dixEnMemeTemps = lot.filter((x) => x.s === 200).length;
  // Retirer la clé d'un autre ; une application Android non déclarée ; une clé née pour un autre site.
  releve.retirerLaCleDUnAutre = (await q('DELETE', '/auth/cle-acces/' + cleA.id, B.entetes)).s;
  releve.applicationAndroidInconnue = (await q('POST', '/auth/cle-acces/connexion/options', { 'x-humalis-origine': 'android:apk-key-hash:AAAA' }, {})).s;
  const autreSite = await enregistrer(B, authentificateur({ origine: 'https://pirate.test' }));
  releve.cleDUnAutreSite = autreSite;
  releve.cleDUnAutreSiteRefusee = autreSite >= 400 && (await q('GET', '/auth/cle-acces', B.entetes)).j.length === 1;
  // À la fin, la clé hybride de A ouvre toujours sa session.
  releve.temoinFinal = Object.values(await connexion(cleA)).slice(0, 2);
} finally {
  toutArreter();
  smtp.fermer();
}
console.log(JSON.stringify(releve));
process.exit(0);
