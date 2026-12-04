// Scénario R400-Z10-5 : un compte inscrit-il autant d'appareils qu'il veut, et une seule notification fait-elle ouvrir au
// serveur autant de connexions sortantes, toutes en même temps ?
// node z10-5-appareils-sans-plafond.mjs <dossier du serveur produit>
import { generateKeyPairSync } from 'node:crypto';
import { createServer } from 'node:http';
import { baseNeuve, envEmails, fauxSmtp, inscrire, lancer, pause, requete, toutArreter } from './aide.mjs';

const [dossier] = process.argv.slice(2);
const releve = {};

/** Un faux service de notifications (Firebase) : il note chaque message, et combien arrivent en même temps. */
const recus = [];
let ensemble = 0;
let maximum = 0;
const firebase = createServer((req, res) => {
  let corps = '';
  req.on('data', (d) => (corps += d));
  req.on('end', () => {
    res.setHeader('content-type', 'application/json');
    if (req.url === '/jeton') return res.end(JSON.stringify({ access_token: 'acces-d-essai', expires_in: 3600 }));
    ensemble++;
    maximum = Math.max(maximum, ensemble);
    recus.push(JSON.parse(corps).message.token);
    setTimeout(() => {
      ensemble--;
      res.end('{}');
    }, 200);
  });
});
await new Promise((pret) => firebase.listen(0, '127.0.0.1', pret));
const adresse = 'http://127.0.0.1:' + firebase.address().port;
const compteDeService = { client_email: 'essai@essai.test', project_id: 'essai', token_uri: adresse + '/jeton', private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) };

const smtp = await fauxSmtp();
const base = await baseNeuve('sqlite', dossier);
const serveur = await lancer(dossier, { ...envEmails(smtp), ...base.env, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), WEBAUTHN_ALLOWED_ORIGINS: 'https://site.essai.test', HUMALIS_FCM_COMPTE: JSON.stringify(compteDeService), HUMALIS_FCM_ADRESSE: adresse });
try {
  const attaquant = (await inscrire(serveur.base, smtp, 'attaquant@essai.test')).entetes;
  const voisin = (await inscrire(serveur.base, smtp, 'voisin@essai.test')).entetes;
  const jeton = (qui, i) => `appareil-${qui}-${String(i).padStart(4, '0')}-xxxxxxxxxxxx`;
  const inscrireAppareil = async (entetes, android) => (await requete(serveur.base, 'POST', '/auth/appareils', entetes, { android })).s;

  // Le voisin : deux appareils, comme tout le monde.
  releve.voisinInscrit = [await inscrireAppareil(voisin, jeton('voisin', 1)), await inscrireAppareil(voisin, jeton('voisin', 2))];
  // L'attaquant : trois cents appareils, l'un après l'autre.
  const statuts = new Set();
  for (let i = 0; i < 300; i++) statuts.add(await inscrireAppareil(attaquant, jeton('attaquant', i)));
  releve.inscriptions = [...statuts];
  // Le même appareil inscrit deux fois ne compte qu'une fois.
  await inscrireAppareil(attaquant, jeton('attaquant', 299));

  // Une commande de l'attaquant : le serveur le prévient sur ses appareils (« envoyer notification a commande.compte »).
  recus.length = 0;
  maximum = 0;
  await requete(serveur.base, 'POST', '/api/commandes', attaquant, { nom: 'x', telephone: '+33612345678', total: 1 });
  for (let i = 0; i < 100 && (ensemble > 0 || recus.length === 0); i++) await pause(100);
  await pause(400);
  releve.notificationsPourUneCommande = recus.length;
  releve.envoisEnMemeTemps = maximum;
  // Ceux qui restent sont les derniers inscrits.
  releve.lesDerniersInscrits = recus.every((t) => Number(/attaquant-(\d+)/.exec(t)?.[1]) >= 300 - recus.length);

  // Le témoin : le voisin reçoit toujours les siennes, sur ses deux appareils.
  recus.length = 0;
  await requete(serveur.base, 'POST', '/api/commandes', voisin, { nom: 'y', telephone: '+33612345679', total: 1 });
  for (let i = 0; i < 50 && recus.length < 2; i++) await pause(100);
  await pause(300);
  releve.voisinRecoit = [...recus].sort();
  releve.attendusDuVoisin = [jeton('voisin', 1), jeton('voisin', 2)];
} finally {
  toutArreter();
  smtp.fermer();
  firebase.close();
}
console.log(JSON.stringify(releve));
process.exit(0);
