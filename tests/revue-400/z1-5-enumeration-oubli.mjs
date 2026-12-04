// R400-Z1-5 : « mot de passe oublié » et l'inscription attendent le serveur d'envoi avant de répondre ; le temps de
// réponse dit donc si un e-mail est parti, c'est-à-dire si l'adresse a un compte.
//   node z1-5-enumeration-oubli.mjs <dossier du serveur produit>
import * as A from './aide.mjs';

const dossier = process.argv[2];
const r = {};
const mediane = (temps) => [...temps].sort((a, b) => a - b)[Math.floor(temps.length / 2)];
try {
  // Un serveur d'envoi lointain : il met 300 ms à prendre un e-mail.
  const smtp = await A.fauxSmtp(300);
  const S = await A.lancer(dossier, { ...A.envEmails(smtp), HUMALIS_BASE: 'donnees/z1-5-' + Date.now() + '.sqlite' });
  const visiteur = await A.visiteur();
  const admin = await A.connecter(S.base, A.ADMIN);
  // Cinq comptes ouverts (invités par l'admin, mot de passe choisi), et trois invitations jamais acceptées.
  for (let i = 0; i < 5; i++) await A.inviter(S.base, smtp, admin.entetes, 'membre' + i + '@essai.test', 'client');
  for (let i = 0; i < 3; i++) await A.requete(S.base, 'POST', '/auth/invitations', admin.entetes, { email: 'attente' + i + '@essai.test', role: 'client' });
  const chrono = async (chemin, corps) => {
    const debut = performance.now();
    const reponse = await A.requete(S.base, 'POST', chemin, visiteur, corps);
    return { ms: performance.now() - debut, statut: reponse.s, corps: reponse.texte.replace(/"timestamp":"[^"]*"/, '') };
  };
  // 1. Mot de passe oublié : une adresse qui a un compte, une adresse inconnue.
  const oubli = { existe: [], inconnu: [] };
  for (let i = 0; i < 5; i++) {
    oubli.existe.push(await chrono('/auth/forgot-password', { email: 'membre' + i + '@essai.test' }));
    oubli.inconnu.push(await chrono('/auth/forgot-password', { email: 'personne' + i + '@essai.test' }));
  }
  r.oubliReponsesIdentiques = new Set([...oubli.existe, ...oubli.inconnu].map((m) => m.statut + m.corps)).size === 1;
  r.oubliExiste = mediane(oubli.existe.map((m) => m.ms));
  r.oubliInconnu = mediane(oubli.inconnu.map((m) => m.ms));
  // 2. Inscription libre : une adresse neuve (un lien part), une adresse qui a une invitation en attente (rien ne part).
  const inscription = { neuve: [], invitee: [] };
  for (let i = 0; i < 3; i++) {
    inscription.neuve.push(await chrono('/auth/inscription', { email: 'neuve' + i + '@essai.test', motDePasse: A.MOT_DE_PASSE }));
    inscription.invitee.push(await chrono('/auth/inscription', { email: 'attente' + i + '@essai.test', motDePasse: A.MOT_DE_PASSE }));
  }
  r.inscriptionReponsesIdentiques = new Set([...inscription.neuve, ...inscription.invitee].map((m) => m.statut + m.corps)).size === 1;
  r.inscriptionNeuve = mediane(inscription.neuve.map((m) => m.ms));
  r.inscriptionInvitee = mediane(inscription.invitee.map((m) => m.ms));
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
