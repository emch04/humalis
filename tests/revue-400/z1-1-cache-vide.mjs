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
  // Les autres écritures de la même attaque : chacune après une écriture (cache vide), puis la lecture d'un visiteur.
  r.variantes = {};
  for (const [nom, requete] of Object.entries({
    prixDeuxFois: '?prix=1&prix=2',
    stockEtNom: '?stock=5&nom=a&nom=b',
    limiteDeuxFois: '?limite=1&limite=1',
    depuisDeuxFois: '?depuis=2&depuis=2',
    troisFois: '?nom=a&nom=b&nom=c',
  })) {
    const cree = await q('POST', '/api/produits', admin.entetes, { nom: 'Variante', prix: 2, stock: 5 });
    await q('GET', '/api/produits' + requete);
    r.variantes[nom] = (await q('GET', '/api/produits')).j.length;
    await q('DELETE', '/api/produits/' + cree.j.id, admin.entetes);
  }
  // Le cache sert toujours : la liste, puis un filtre ordinaire, relus, viennent du cache, chacun avec sa réponse.
  await q('GET', '/api/produits');
  const relue = await q('GET', '/api/produits');
  await q('GET', '/api/produits?nom=Pomme');
  const filtree = await q('GET', '/api/produits?nom=Pomme');
  r.cacheToujoursLa = { liste: [relue.j.length, relue.h.get('x-humalis-cache')], filtre: [filtree.j.length, filtree.h.get('x-humalis-cache')] };
  // Une lecture en cache qui dépend de la personne (les factures) : le gérant lit les siennes après l'essai d'un autre gérant.
  const smtp = await A.fauxSmtp();
  r.parPersonne = null;
  if (!redis) {
    const S2 = await A.lancer(dossier, { ...A.envEmails(smtp) });
    const a2 = await A.connecter(S2.base, A.ADMIN);
    const g1 = await A.inviter(S2.base, smtp, a2.entetes, 'g1@essai.test', 'gerant', { boutique: 'A' });
    const g2 = await A.inviter(S2.base, smtp, a2.entetes, 'g2@essai.test', 'gerant', { boutique: 'A' });
    await A.requete(S2.base, 'POST', '/api/factures', g1.entetes, { montant: 10, clients: [] });
    await A.requete(S2.base, 'GET', '/api/factures?montant=1&montant=2', g2.entetes);
    await A.requete(S2.base, 'GET', '/api/factures?montant=1&montant=2', g1.entetes);
    r.parPersonne = [(await A.requete(S2.base, 'GET', '/api/factures', g1.entetes)).j.length, (await A.requete(S2.base, 'GET', '/api/factures', g2.entetes)).j.length];
  }
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
