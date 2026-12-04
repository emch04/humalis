// R400-Z1-4 : le temps de réponse de la connexion dit si une adresse a un compte ouvert.
//   node z1-4-enumeration-connexion.mjs <dossier du serveur produit>
import * as A from './aide.mjs';

const dossier = process.argv[2];
const r = {};
const mediane = (temps) => [...temps].sort((a, b) => a - b)[Math.floor(temps.length / 2)];
try {
  const smtp = await A.fauxSmtp();
  const S = await A.lancer(dossier, { ...A.envEmails(smtp), HUMALIS_BASE: 'donnees/z1-4-' + Date.now() + '.sqlite' });
  const visiteur = await A.visiteur();
  // Six comptes ouverts (inscription libre, adresse confirmée), et une invitation jamais acceptée.
  for (let i = 0; i < 6; i++) await A.inscrire(S.base, smtp, 'client' + i + '@essai.test');
  const admin = await A.connecter(S.base, A.ADMIN);
  await A.requete(S.base, 'POST', '/auth/invitations', admin.entetes, { email: 'attente@essai.test', role: 'client' });
  // L'attaquant ne connaît aucun mot de passe : il mesure seulement le temps d'un refus.
  const essai = async (email) => {
    const debut = performance.now();
    const reponse = await A.requete(S.base, 'POST', '/auth/login', visiteur, { email, password: 'Mauvais-Mot-2026!' });
    return { ms: performance.now() - debut, statut: reponse.s, corps: reponse.texte.replace(/"timestamp":"[^"]*"/, '') };
  };
  const mesures = { ouvert: [], inconnu: [], attente: [] };
  for (let tour = 0; tour < 2; tour++) {
    for (let i = 0; i < 6; i++) {
      mesures.ouvert.push(await essai('client' + i + '@essai.test'));
      mesures.inconnu.push(await essai('personne' + tour + i + '@essai.test'));
      mesures.attente.push(await essai('attente@essai.test'));
    }
  }
  // Les réponses sont les mêmes au caractère près : seul le temps diffère.
  r.reponsesIdentiques = new Set(Object.values(mesures).flat().map((m) => m.statut + m.corps)).size === 1;
  r.ouvert = mediane(mesures.ouvert.map((m) => m.ms));
  r.inconnu = mediane(mesures.inconnu.map((m) => m.ms));
  r.attente = mediane(mesures.attente.map((m) => m.ms));
  // Ce que l'attaquant en tire : au-dessus du seuil (à mi-chemin), l'adresse a un compte ouvert.
  const seuil = (r.ouvert + r.inconnu) / 2;
  r.devinees = mesures.ouvert.filter((m) => m.ms > seuil).length + mesures.inconnu.filter((m) => m.ms <= seuil).length;
  r.essais = mesures.ouvert.length + mesures.inconnu.length;
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
