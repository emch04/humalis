// Scénario R400-Z10-4 : deux applications (le même programme sur deux bases) partagent un Redis. Ce qui s'écrit dans
// l'une se voit-il dans l'autre (pages « en direct » prévenues, cache vidé) ?
// node z10-4-annonces-partagees.mjs <dossier du serveur produit> <adresse de Redis>
import { ADMIN, baseNeuve, connecter, lancer, pause, requete, toutArreter } from './aide.mjs';

const [dossier, redis] = process.argv.slice(2);
const releve = {};
const commun = { HUMALIS_CACHE_ADRESSE: redis };

/** Une page ouverte sur la liste « en direct » : compte les annonces « change » reçues. */
async function ecouter(base) {
  const controle = new AbortController();
  const compte = { changements: 0, fermer: () => controle.abort() };
  const reponse = await fetch(base + '/api/produits/direct', { signal: controle.signal });
  void (async () => {
    try {
      for await (const morceau of reponse.body) compte.changements += (Buffer.from(morceau).toString('utf8').match(/data: change/g) ?? []).length;
    } catch {
      // La page est fermée.
    }
  })();
  return compte;
}

try {
  const ici = await lancer(dossier, { ...commun, ...(await baseNeuve('sqlite', dossier)).env });
  const ailleurs = await lancer(dossier, { ...commun, ...(await baseNeuve('sqlite', dossier)).env });
  const adminIci = (await connecter(ici.base, ADMIN)).entetes;
  const adminAilleurs = (await connecter(ailleurs.base, ADMIN)).entetes;
  const produit = (await requete(ici.base, 'POST', '/api/produits', adminIci, { nom: 'Café', prix: 3 })).j;
  const autre = (await requete(ailleurs.base, 'POST', '/api/produits', adminAilleurs, { nom: 'Thé', prix: 1 })).j;
  await pause(600);
  const lire = async () => (await requete(ici.base, 'GET', '/api/produits')).h.get('x-humalis-cache') ?? 'base';
  await lire();
  releve.temoinCache = [await lire(), await lire()];
  // Chacune lit sa propre liste, jamais la copie de l'autre.
  const noms = async (base) => (await requete(base, 'GET', '/api/produits')).j.map((p) => p.nom);
  releve.listes = { ici: await noms(ici.base), ailleurs: await noms(ailleurs.base) };

  // Une page d'« ici » écoute ; l'autre application écrit trois fois.
  const page = await ecouter(ici.base);
  await pause(300);
  for (let i = 0; i < 3; i++) {
    await requete(ailleurs.base, 'PATCH', '/api/produits/' + autre.id, adminAilleurs, { prix: 2 + i });
    await pause(400);
  }
  releve.annoncesVenuesDAilleurs = page.changements;
  releve.cacheApresEcritureAilleurs = [await lire(), await lire()];

  // Le témoin : une écriture d'« ici » prévient bien la page d'« ici », et vide bien son cache.
  await requete(ici.base, 'PATCH', '/api/produits/' + produit.id, adminIci, { prix: 4 });
  await pause(600);
  releve.annoncesDIci = page.changements - releve.annoncesVenuesDAilleurs;
  releve.cacheApresEcritureIci = [await lire(), await lire()];
  page.fermer();
} finally {
  toutArreter();
}
console.log(JSON.stringify(releve));
process.exit(0);
