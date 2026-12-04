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
  const cles = [];
  const api = createServer({ cert: readFileSync(certificat), key: readFileSync(cle) }, (req, res) => {
    recus.push(req.url);
    cles.push(req.headers['x-cle'] ?? null);
    res.setHeader('content-type', 'application/json');
    // /v1/objets/<clé>/detail : la fiche publique d'un objet ; /v1/detail : autre chose, que le programme n'appelle jamais.
    res.end(JSON.stringify({ valeur: /^\/v1\/objets\/[^/]+\/detail$/.test(req.url) ? 'fiche publique' : 'AUTRE ADRESSE : ' + req.url }));
  });
  await new Promise((pret) => api.listen(Number(port), '127.0.0.1', pret));
  const S = await A.lancer(dossier, { NODE_EXTRA_CA_CERTS: certificat, DEPOT_CLE: 'cle-secrete-du-depot' });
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
  // Les autres écritures de la même valeur.
  r.autres = {};
  for (const [nom, valeur] of Object.entries({ encodee: '%2e%2e', encodeeUnPoint: '%2E', deuxPointsBarre: '../', barreDeuxPoints: '/..', vide: '', espaces: ' .. ' })) r.autres[nom] = await completer(valeur);
  // La passerelle d'une source à clé secrète : l'identifiant de l'adresse part dans le chemin de l'API, avec la clé.
  // La requête est écrite à la main : un navigateur résoudrait « .. » avant de l'envoyer, pas un attaquant.
  const passerelle = async (chemin) => {
    recus.length = 0;
    cles.length = 0;
    const reponse = await A.brut(S.port, 'GET ' + chemin + ' HTTP/1.1\r\nHost: x\r\nAuthorization: ' + admin.entetes.authorization + '\r\nConnection: close\r\n\r\n', 3000);
    return { statut: Number(/^HTTP\/1\.1 (\d+)/.exec(reponse)?.[1] ?? 0), cheminRecu: recus[0] ?? null, cleRecue: cles[0] === 'cle-secrete-du-depot' };
  };
  r.passerelle = {
    temoin: await passerelle('/api/passerelle/depot/objets/abc'),
    deuxPoints: await passerelle('/api/passerelle/depot/objets/..'),
    unPoint: await passerelle('/api/passerelle/depot/objets/.'),
    encodee: await passerelle('/api/passerelle/depot/objets/%2e%2e'),
    encodeeAMoitie: await passerelle('/api/passerelle/depot/objets/.%2E'),
    barreEncodee: await passerelle('/api/passerelle/depot/objets/..%2f..%2fprive'),
  };
  api.close();
  api.closeAllConnections();
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
