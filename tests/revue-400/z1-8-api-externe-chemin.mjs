// R400-Z1-8 : une valeur « .. » ou « . » placée dans le chemin d'une API externe change l'adresse appelée.
//   node z1-8-api-externe-chemin.mjs <dossier du serveur produit> <port de la fausse API> <certificat> <clé>
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import * as A from './aide.mjs';

const [dossier, port, certificat, cle] = process.argv.slice(2);
const r = {};
try {
  // La fausse API, en HTTPS sur cette machine : elle note chaque chemin reçu, et répond selon lui.
  const recus = [];
  const api = createServer({ cert: readFileSync(certificat), key: readFileSync(cle) }, (req, res) => {
    recus.push(req.url);
    res.setHeader('content-type', 'application/json');
    // /v1/objets/<clé>/detail : la fiche publique d'un objet ; /v1/detail : autre chose, que le programme n'appelle jamais.
    res.end(JSON.stringify({ valeur: /^\/v1\/objets\/[^/]+\/detail$/.test(req.url) ? 'fiche publique' : 'AUTRE ADRESSE : ' + req.url }));
  });
  await new Promise((pret) => api.listen(Number(port), '127.0.0.1', pret));
  const S = await A.lancer(dossier, { NODE_EXTRA_CA_CERTS: certificat });
  const admin = await A.connecter(S.base, A.ADMIN);
  const fiche = (await A.requete(S.base, 'POST', '/api/fiches', admin.entetes, { nom: 'Objet', externe: '' })).j;
  const completer = async (valeur) => {
    recus.length = 0;
    const reponse = await A.requete(S.base, 'PATCH', '/api/fiches/faire/completer/' + fiche.id, admin.entetes, { cle: valeur });
    return { statut: reponse.s, cheminRecu: recus[0] ?? null, externe: reponse.j?.externe ?? null };
  };
  r.temoin = await completer('abc');
  r.deuxPoints = await completer('..');
  r.unPoint = await completer('.');
  r.barre = await completer('../prive');
  api.close();
  api.closeAllConnections();
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
