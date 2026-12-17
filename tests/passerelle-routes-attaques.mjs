// Les droits des routes à trou de la passerelle, contre une fausse API en HTTPS sur cette machine.
//   node passerelle-routes-attaques.mjs <dossier du serveur produit> <port de la fausse API> <certificat> <clé>
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import * as A from './revue-400/aide.mjs';

const [dossier, port, certificat, cle] = process.argv.slice(2);
const r = {};
try {
  const recus = [];
  const corpsRecus = [];
  const api = createServer({ cert: readFileSync(certificat), key: readFileSync(cle) }, (req, res) => {
    recus.push(req.url);
    let corps = '';
    req.on('data', (d) => (corps += d)).on('end', () => {
      corpsRecus.push([req.method, req.headers['content-type'] ?? null, corps]);
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify([]));
    });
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
  // Une suppression avec confirmation : son corps passe, celui d'une autre méthode ou d'un autre droit, non.
  const supprimer = async (qui, corps, type = 'application/json') => {
    corpsRecus.length = 0;
    const reponse = await fetch(`${S.base}/api/passerelle/depot/equipes/bleue/objets/7`, { method: 'DELETE', headers: { ...(qui?.entetes ?? {}), 'x-humalis-mobile': '1', ...(corps === undefined ? {} : { 'content-type': type }) }, body: corps });
    return { statut: reponse.status, recu: corpsRecus[0] ?? null };
  };
  r.confirme = await supprimer(admin, JSON.stringify({ confirmation: 'Atelier', creeLe: 'x' }));
  r.sansCorps = await supprimer(admin);
  r.corpsVide = await supprimer(admin, '{}');
  r.confirmeMembre = await supprimer(membre, JSON.stringify({ confirmation: 'Atelier' }));
  r.confirmeVisiteur = await supprimer(undefined, JSON.stringify({ confirmation: 'Atelier' }));
  r.malForme = await supprimer(admin, '{"confirmation":');
  r.enorme = await supprimer(admin, JSON.stringify({ confirmation: 'a'.repeat(20_000_000) })).catch(() => ({ statut: 413, recu: corpsRecus[0] ?? null }));
  r.priveAdmin = await essai('objets/prives', admin);
  r.prive = await essai('objets/prives');
  r.priveMajuscules = await essai('objets/PRIVES');
  r.priveBarre = await essai('objets/prives/');
  r.priveEncode = await essai('objets/%70rives');
  r.equipeVisiteur = await essai('equipes/bleue/objets');
  r.supprimerConnecte = await essai('equipes/bleue/objets/7', membre, 'DELETE');
  r.livres = await essai('livres');
  r.livre = await essai('livres/3');
  r.reglage = await essai('reglage');
  r.clients = await essai('clients');
  r.client = await essai('clients/3');
  r.deuxPoints = await essai('equipes/../objets', membre);
  r.deuxPointsEncodes = await essai('equipes/%2e%2e/objets', membre);
  r.barreEncodee = await essai('equipes/bleue%2Fprive/objets', membre);
  r.morceauVide = await essai('equipes//objets', membre);
  r.enTrop = await essai('equipes/bleue/prive/objets', membre);
  // Toutes les écritures de la route réservée « objets/prives » qu'un visiteur peut essayer, lues par Express ou par l'API.
  const ECRITURES = {
    diese: 'objets/%70rives#x', dieseSeul: 'objets/prives#x', dieseFin: 'objets/%50rives#', dieseAvant: '#/../objets/%70rives', dieseRequete: 'objets/%70rives?x=1#y',
    inverse: 'objets\\%70rives#x', inverseSeul: 'objets\\%70rives', deuxQuestions: 'objets/%70rives??', barre: 'objets/%70rives/', barres: 'objets/%70rives//', barresAvant: 'objets//%70rives',
    pointVirgule: 'objets/%70rives;a=1', pointVirguleEncode: 'objets/%70rives%3Ba=1', espace: 'objets/%70rives%20', espaceAvant: 'objets/%20%70rives', tabulation: 'objets/%70rives%09', insecable: 'objets/%70rives%C2%A0', insecableBrut: 'objets/%70rives\u00a0',
    nul: 'objets/%70rives%00', nulSuivi: 'objets/%70rives%00.json', retour: 'objets/%70rives%0d%0a', double: 'objets/%2570rives', doubleBoiteux: 'objets/%2570rives%253Ba%25', doubleIllisible: 'objets/%2570rives%253B%25ff', triple: 'objets/%252570rives', plus: 'objets/%70rives+', point: 'objets/%70rives.', largeur: 'objets/%EF%BD%90rives', majuscules: 'objets/%50RIVES',
    remonteDouble: 'objets/%252e%252e', barreDouble: 'objets/x%252f..%252fprives',
  };
  r.ecritures = {};
  for (const [nom, chemin] of Object.entries(ECRITURES)) r.ecritures[nom] = await essai(chemin);
  for (const methode of ['HEAD', 'OPTIONS', 'POST', 'PUT', 'PATCH', 'DELETE']) r.ecritures['methode' + methode] = await essai('objets/%70rives#x', undefined, methode);
  r.ecritures.tete = await essai('objets/prives', undefined, 'HEAD');
  recus.length = 0;
  const absolue = await A.brut(S.port, 'GET http://x/api/passerelle/depot/objets/%70rives HTTP/1.1\r\nHost: x\r\nx-humalis-mobile: 1\r\nConnection: close\r\n\r\n', 3000);
  r.ecritures.absolue = { statut: Number(/^HTTP\/1\.1 (\d+)/.exec(absolue)?.[1] ?? 0), chemin: recus[0] ?? null };
  // Les valeurs ordinaires d'une personne : elles passent, comme elles sont écrites.
  r.valeurs = {};
  for (const valeur of ['été 2026', '100%', 'a;b', 'c#4', 'R&D', 'prives-2', 'mes prives', '%70', 'a+b', 'v1.2', 'x:y', '日本']) r.valeurs[valeur] = await essai('objets/' + encodeURIComponent(valeur));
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
