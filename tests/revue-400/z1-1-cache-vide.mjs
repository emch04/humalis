// R400-Z1-1 : un visiteur anonyme vide, pour tout le monde, une liste publique gardée « en cache ».
//   node z1-1-cache-vide.mjs <dossier du serveur produit> [adresse Redis]
import * as A from './aide.mjs';

const dossier = process.argv[2];
const redis = process.argv[3];
const r = {};
try {
  const S = await A.lancer(dossier, redis ? { HUMALIS_CACHE_ADRESSE: redis } : {});
  const q = (m, c, h, b) => A.requete(S.base, m, c, h, b);
  const admin = await A.connecter(S.base, A.ADMIN);
  for (const nom of ['Pomme', 'Poire']) await q('POST', '/api/produits', admin.entetes, { nom, prix: 3, stock: 5 });
  // Le témoin : la liste publique, lue par un visiteur (la création vient de vider le cache).
  r.temoin = (await q('GET', '/api/produits')).j.length;
  // Une écriture vide le cache ; l'attaquant, sans compte, fait la première lecture, avec un filtre donné deux fois.
  await q('POST', '/api/produits', admin.entetes, { nom: 'Kiwi', prix: 1, stock: 5 });
  const poison = await q('GET', '/api/produits?nom=a&nom=b');
  r.reponseDeLAttaquant = poison.j;
  // Un autre visiteur lit la liste, sans aucun filtre.
  const victime = await q('GET', '/api/produits');
  r.listeDuVisiteur = victime.j.length;
  r.venueDuCache = victime.h.get('x-humalis-cache') === 'garde';
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
