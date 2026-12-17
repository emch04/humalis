// Les droits des routes à trou de la passerelle, contre une fausse API en HTTPS sur cette machine.
//   node passerelle-routes-attaques.mjs <dossier du serveur produit> <port de la fausse API> <certificat> <clé>
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import * as A from './revue-400/aide.mjs';

const [dossier, port, certificat, cle] = process.argv.slice(2);
const r = {};
try {
  const recus = [];
  const api = createServer({ cert: readFileSync(certificat), key: readFileSync(cle) }, (req, res) => {
    recus.push(req.url);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify([]));
  });
  await new Promise((pret) => api.listen(Number(port), '127.0.0.1', pret));
  const smtp = await A.fauxSmtp();
  const S = await A.lancer(dossier, { ...A.envEmails(smtp), NODE_EXTRA_CA_CERTS: certificat, DEPOT_CLE: 'cle-secrete-du-depot' });
  const admin = await A.connecter(S.base, A.ADMIN);
  const membre = await A.inscrire(S.base, smtp, 'membre@essai.test');
  // La requête est écrite à la main : un navigateur résoudrait « .. » avant de l'envoyer, pas un attaquant.
  const essai = async (chemin, qui, methode = 'GET') => {
    recus.length = 0;
    const reponse = await A.brut(S.port, `${methode} /api/passerelle/depot/${chemin} HTTP/1.1\r\nHost: x\r\n${qui ? `Authorization: ${qui.entetes.authorization}\r\n` : ''}x-humalis-mobile: 1\r\nConnection: close\r\n\r\n`, 3000);
    return { statut: Number(/^HTTP\/1\.1 (\d+)/.exec(reponse)?.[1] ?? 0), chemin: recus[0] ?? null };
  };
  r.publique = await essai('objets/abc');
  r.equipe = await essai('equipes/a%20b%3F/objets', membre);
  r.supprimerAdmin = await essai('equipes/bleue/objets/7', admin, 'DELETE');
  r.priveAdmin = await essai('objets/prives', admin);
  r.prive = await essai('objets/prives');
  r.priveMajuscules = await essai('objets/PRIVES');
  r.priveBarre = await essai('objets/prives/');
  r.priveEncode = await essai('objets/%70rives');
  r.equipeVisiteur = await essai('equipes/bleue/objets');
  r.supprimerConnecte = await essai('equipes/bleue/objets/7', membre, 'DELETE');
  r.livres = await essai('livres');
  r.livre = await essai('livres/3');
  r.deuxPoints = await essai('equipes/../objets', membre);
  r.deuxPointsEncodes = await essai('equipes/%2e%2e/objets', membre);
  r.barreEncodee = await essai('equipes/bleue%2Fprive/objets', membre);
  r.morceauVide = await essai('equipes//objets', membre);
  r.enTrop = await essai('equipes/bleue/prive/objets', membre);
  const fiche = (await A.requete(S.base, 'POST', '/api/fiches', admin.entetes, { nom: 'Objet' })).j;
  const chercher = async (equipe) => {
    recus.length = 0;
    const reponse = await A.requete(S.base, 'PATCH', '/api/fiches/faire/chercher/' + fiche.id, admin.entetes, { equipe });
    return { statut: reponse.s, chemin: recus[0] ?? null };
  };
  r.action = await chercher('a b?');
  r.actionBarre = await chercher('a/b');
  r.actionDeuxPoints = await chercher('..');
  r.actionVide = await chercher('');
  api.close();
  api.closeAllConnections();
} catch (erreur) {
  r.erreur = String(erreur?.stack ?? erreur);
} finally {
  A.toutArreter();
}
console.log(JSON.stringify(r));
process.exit(r.erreur ? 1 : 0);
