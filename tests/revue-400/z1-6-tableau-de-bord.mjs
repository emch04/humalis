// R400-Z1-6 : n'importe quel compte lit le nombre de comptes du serveur, par rôle (une route du pack, jamais fermée).
//   node z1-6-tableau-de-bord.mjs <dossier du serveur produit>
import * as A from './aide.mjs';

const dossier = process.argv[2];
const r = {};
try {
  const smtp = await A.fauxSmtp();
  const S = await A.lancer(dossier, { ...A.envEmails(smtp), HUMALIS_BASE: 'donnees/z1-6-' + Date.now() + '.sqlite' });
  const admin = await A.connecter(S.base, A.ADMIN);
  await A.inviter(S.base, smtp, admin.entetes, 'gerant@essai.test', 'gerant', { boutique: 'A' });
  // Deux personnes s'inscrivent d'elles-mêmes ; la seconde supprime son compte.
  const client = await A.inscrire(S.base, smtp, 'client@essai.test');
  const parti = await A.inscrire(S.base, smtp, 'parti@essai.test');
  await A.requete(S.base, 'POST', '/auth/suppression-compte', parti.entetes, { motDePasse: A.MOT_DE_PASSE });
  // Le compte ordinaire lit le résumé des comptes.
  const lu = await A.requete(S.base, 'GET', '/dashboard/summary', client.entetes);
  r.statut = lu.s;
  r.lu = lu.s === 200 ? (lu.j?.data ?? null) : null;
  r.anonyme = (await A.requete(S.base, 'GET', '/dashboard/summary')).s;
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
