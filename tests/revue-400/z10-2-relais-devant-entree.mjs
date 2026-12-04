// Scénario R400-Z10-2 : un relais (celui qui fait le HTTPS) devant le relais « entree », comme le dit son LISEZMOI :
// HUMALIS_RELAIS=1 dans « entree » et dans chaque service. Les limites comptent-elles chaque visiteur, ou le relais ?
// node z10-2-relais-devant-entree.mjs <dossier des services> <noms séparés par des virgules>
import { createServer, request } from 'node:http';
import { ADMIN, MOT_DE_PASSE, lancerServices, pause, toutArreter } from './aide.mjs';
import { portsLibres } from '../aide-ports.ts';

const [racine, noms] = process.argv.slice(2);
const releve = {};

/** Un témoin à la place du site : il rend ce que le relais « entree » envoie à ce qui est derrière lui. */
const temoin = createServer((req, res) => res.setHeader('content-type', 'application/json').end(JSON.stringify(req.headers)));
await new Promise((pret) => temoin.listen(0, '127.0.0.1', pret));

/**
 * Le relais de façade, à la place de Caddy ou de nginx. « remplace » (Caddy) : il écrit dans X-Forwarded-For l'adresse
 * de celui qui lui parle, à la place de ce que la requête disait. « ajoute » (nginx, proxy_add_x_forwarded_for) : il
 * l'ajoute à la suite. Il écoute en IPv4 et en IPv6 : deux visiteurs de cette machine ont deux adresses (127.0.0.1, ::1).
 */
async function facade(portEntree, maniere) {
  const serveur = createServer((req, res) => {
    const adresse = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    const recu = req.headers['x-forwarded-for'];
    const envoi = request({ host: '127.0.0.1', port: portEntree, method: req.method, path: req.url, headers: { ...req.headers, 'x-forwarded-for': maniere === 'ajoute' && recu ? recu + ', ' + adresse : adresse, 'x-forwarded-proto': 'https', 'x-forwarded-host': 'site.essai.test' } }, (reponse) => {
      res.writeHead(reponse.statusCode ?? 502, reponse.headers);
      reponse.pipe(res);
    });
    envoi.on('error', () => res.writeHead(502).end());
    req.pipe(envoi);
  });
  const [port] = await portsLibres(1);
  await new Promise((pret) => serveur.listen(port, '::', pret));
  return { port, fermer: () => serveur.close() };
}

/** Une requête d'un visiteur : « v4 » arrive de 127.0.0.1, « v6 » de ::1. */
function visiteur(port, famille, methode, chemin, corps, entetes = {}) {
  return new Promise((fin, echec) => {
    const texte = corps === undefined ? undefined : JSON.stringify(corps);
    const envoi = request({ host: famille === 'v6' ? '::1' : '127.0.0.1', port, method: methode, path: chemin, headers: { ...(texte ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(texte) } : {}), ...entetes } }, (reponse) => {
      let recu = '';
      reponse.on('data', (d) => (recu += d));
      reponse.on('end', () => {
        let lu;
        try {
          lu = JSON.parse(recu);
        } catch {
          lu = recu;
        }
        fin({ s: reponse.statusCode, j: lu });
      });
    });
    envoi.on('error', echec);
    envoi.end(texte);
  });
}

/** Les services et « entree », lancés comme en production ; les limites de connexion sont celles par défaut (dix). */
async function projet(relaisDevant) {
  const limites = { HUMALIS_LIMITE_CONNEXION: '', HUMALIS_LIMITE_API: '' };
  return lancerServices(racine, noms.split(','), {
    ...Object.fromEntries(noms.split(',').map((nom) => [nom, limites])),
    entree: { HUMALIS_ENTREE_SITE: 'http://127.0.0.1:' + temoin.address().port, HUMALIS_ECOUTE: '127.0.0.1', ...(relaisDevant ? { HUMALIS_RELAIS: '1' } : {}) },
  });
}

/** Un visiteur se trompe douze fois de mot de passe ; puis un autre visiteur, à une autre adresse, donne le bon. */
async function attaque(port, entetes = () => ({})) {
  const fausses = [];
  for (let i = 0; i < 12; i++) fausses.push((await visiteur(port, 'v4', 'POST', '/auth/login', { email: ADMIN, password: 'faux-' + i }, entetes(i))).s);
  const autre = (await visiteur(port, 'v6', 'POST', '/auth/login', { email: ADMIN, password: MOT_DE_PASSE })).s;
  return { fausses: fausses.filter((s) => s === 401).length, fermees: fausses.filter((s) => s === 429).length, autreVisiteur: autre };
}

try {
  // 1. Le déploiement du LISEZMOI : un relais devant « entree », qui remplace X-Forwarded-For (Caddy).
  {
    const p = await projet(true);
    const f = await facade(p.entree.port, 'remplace');
    releve.derriereLaFacade = (await visiteur(f.port, 'v4', 'GET', '/temoin', undefined, { 'x-forwarded-for': '6.6.6.6' })).j['x-forwarded-for'];
    releve.derriereLaFacadeV6 = (await visiteur(f.port, 'v6', 'GET', '/temoin')).j['x-forwarded-for'];
    releve.remplace = await attaque(f.port);
    f.fermer();
    toutArreter();
    await pause(300);
  }
  // 2. Le même, avec un relais qui ajoute à la suite (nginx), et un visiteur qui invente une adresse à chaque essai.
  {
    const p = await projet(true);
    const f = await facade(p.entree.port, 'ajoute');
    releve.ajouteAvecAdresseInventee = (await visiteur(f.port, 'v4', 'GET', '/temoin', undefined, { 'x-forwarded-for': '6.6.6.6, 7.7.7.7' })).j['x-forwarded-for'];
    releve.ajoute = await attaque(f.port, (i) => ({ 'x-forwarded-for': '9.9.9.' + i }));
    f.fermer();
    toutArreter();
    await pause(300);
  }
  // 3. Sans relais devant « entree » : rien de ce que la requête écrit n'est cru.
  {
    const p = await projet(false);
    releve.sansFacade = (await visiteur(p.entree.port, 'v4', 'GET', '/temoin', undefined, { 'x-forwarded-for': '6.6.6.6', 'x-forwarded-proto': 'https', 'x-forwarded-host': 'pirate.test' })).j;
    releve.sansFacade = { pour: releve.sansFacade['x-forwarded-for'], protocole: releve.sansFacade['x-forwarded-proto'], hote: /^127\.0\.0\.1:\d+$/.test(releve.sansFacade['x-forwarded-host']) };
    const fausses = [];
    for (let i = 0; i < 12; i++) fausses.push((await visiteur(p.entree.port, 'v4', 'POST', '/auth/login', { email: ADMIN, password: 'faux-' + i }, { 'x-forwarded-for': '9.9.9.' + i })).s);
    releve.sansFacadeFermees = fausses.filter((s) => s === 429).length;
  }
} finally {
  toutArreter();
  temoin.close();
}
console.log(JSON.stringify(releve));
process.exit(0);
