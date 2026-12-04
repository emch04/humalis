// Scénario R400-Z10-1 : une action du serveur écrit-elle un champ hors des limites écrites dans la donnée ?
// node z10-1-limites-action.mjs <dossier du serveur produit>
import { ADMIN, baseNeuve, connecter, envEmails, fauxSmtp, inscrire, lancer, requete, toutArreter } from './aide.mjs';

const [dossier] = process.argv.slice(2);
const smtp = await fauxSmtp();
const base = await baseNeuve('sqlite', dossier);
const serveur = await lancer(dossier, { ...envEmails(smtp), ...base.env, ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'), WEBAUTHN_ALLOWED_ORIGINS: 'https://site.essai.test' });
const releve = {};
try {
  const admin = (await connecter(serveur.base, ADMIN)).entetes;
  const client = (await inscrire(serveur.base, smtp, 'client@essai.test')).entetes;
  const faire = async (route, action, id, corps = {}) => {
    const r = await requete(serveur.base, 'PATCH', `/api/${route}/faire/${action}/${id}`, client, corps);
    return r.s;
  };
  const lire = async (route, id) => (await requete(serveur.base, 'GET', `/api/${route}/${id}`, admin)).j;

  // Le bon : « valeur : nombre entre 0 et 500 ». Un montant négatif le fait monter au-dessus de son plafond.
  const bon = (await requete(serveur.base, 'POST', '/api/bons', admin, { code: 'B', restant: 3, valeur: 10 })).j;
  releve.depenserNegatif = await faire('bons', 'depenser', bon.id, { montant: -1000 });
  releve.valeurApresNegatif = (await lire('bons', bon.id)).valeur;
  // Le témoin : une dépense honnête passe toujours.
  releve.depenserHonnete = await faire('bons', 'depenser', bon.id, { montant: 4 });
  releve.valeurApresHonnete = (await lire('bons', bon.id)).valeur;

  // Le produit : « stock : nombre entier au moins 0 ». Une quantité à virgule laisse un stock à virgule.
  const produit = (await requete(serveur.base, 'POST', '/api/produits', admin, { nom: 'Un produit au nom plus long que dix caractères', prix: 3, stock: 5 })).j;
  releve.reserverVirgule = await faire('produits', 'reserver', produit.id, { quantite: 0.5 });
  releve.stockApresVirgule = (await lire('produits', produit.id)).stock;
  releve.reserverHonnete = await faire('produits', 'reserver', produit.id, { quantite: 2 });
  releve.stockApresHonnete = (await lire('produits', produit.id)).stock;

  // « creer etiquette avec nom produit.nom » : le nom d'une étiquette a dix caractères au plus, celui du produit en a 46.
  releve.etiqueter = await faire('produits', 'etiqueter', produit.id);
  releve.etiquettes = (await requete(serveur.base, 'GET', '/api/etiquettes', admin)).j.map((e) => e.nom.length);

  // Une note qu'une action allonge : sans rien écrire, un texte a 10 000 caractères au plus.
  const note = (await requete(serveur.base, 'POST', '/api/notes', client, { texte: 'a' })).j;
  releve.allonger = [];
  for (let i = 0; i < 3; i++) releve.allonger.push(await faire('notes', 'allonger', note.id, { ajout: 'x'.repeat(6000) }));
  releve.longueurDeLaNote = (await requete(serveur.base, 'GET', '/api/notes/' + note.id, client)).j.texte.length;
  // Tout ou rien : une action refusée pour une limite n'a rien écrit d'autre (le journal de « depenser »).
  releve.journaux = (await requete(serveur.base, 'GET', '/api/journaux', admin)).j.filter((j) => j.nom === 'depense').length;
} finally {
  toutArreter();
  smtp.fermer();
}
console.log(JSON.stringify(releve));
process.exit(0);
