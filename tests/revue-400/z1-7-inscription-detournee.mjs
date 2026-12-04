// R400-Z1-7 : une inscription faite par un autre, puis la vraie personne s'inscrit dans les dix minutes : sa demande
// est ignorée sans le dire, et le seul lien qu'elle reçoit ouvre le compte avec le mot de passe de l'autre.
//   node z1-7-inscription-detournee.mjs <dossier du serveur produit>
import * as A from './aide.mjs';

const dossier = process.argv[2];
const r = {};
try {
  const smtp = await A.fauxSmtp();
  const S = await A.lancer(dossier, { ...A.envEmails(smtp), HUMALIS_BASE: 'donnees/z1-7-' + Date.now() + '.sqlite' });
  const q = (m, c, b) => A.requete(S.base, m, c, visiteur, b);
  const visiteur = await A.visiteur();
  const adresse = 'personne@essai.test';
  // 1. L'attaquant inscrit l'adresse de la personne, avec son mot de passe à lui. Il ne reçoit pas le lien.
  r.inscriptionDeLAttaquant = (await q('POST', '/auth/inscription', { email: adresse, motDePasse: 'Attaquant-2026!' })).s;
  const lien = A.jetonDuLien(await smtp.pour(adresse));
  // 2. La personne s'inscrit elle-même, quelques minutes après, avec son propre mot de passe : même réponse.
  r.inscriptionDeLaPersonne = (await q('POST', '/auth/inscription', { email: adresse, motDePasse: 'Personne-Vraie-2026!' })).j;
  await A.pause(400);
  r.liensRecus = smtp.messages.filter((m) => m.a.includes(adresse)).length;
  // 3. Elle ouvre le lien qu'elle a dans sa boîte : pour elle, c'est celui de son inscription.
  r.confirmation = (await q('POST', '/auth/confirmation', { jeton: lien })).s;
  // 4. Qui entre ?
  r.connexionDeLaPersonne = (await q('POST', '/auth/login', { email: adresse, password: 'Personne-Vraie-2026!' })).s;
  const attaquant = await q('POST', '/auth/login', { email: adresse, password: 'Attaquant-2026!' });
  r.connexionDeLAttaquant = attaquant.s;
  r.compteLuParLAttaquant = attaquant.s === 200 ? (await A.requete(S.base, 'GET', '/api/moi', { authorization: 'Bearer ' + attaquant.j.data.token })).j?.[0]?.email ?? null : null;
  // 5. Dans ces dix minutes, « mot de passe oublié » ne lui envoie rien non plus.
  const avant = smtp.messages.length;
  await q('POST', '/auth/forgot-password', { email: adresse });
  await A.pause(400);
  r.lienDOubliRecu = smtp.messages.length - avant;
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
