/**
 * Le relais « entree » d'un projet en services : une seule adresse publique
 * devant tous les services. Il envoie chaque chemin au service qui le sert (/api/produits au catalogue, /auth au
 * service des comptes…), avec les en-têtes d'un relais. Les pages, le web et les applications ne parlent qu'à lui :
 * une adresse, un cookie, pas de CORS.
 *
 * Un petit programme Node, sans aucune dépendance (node:http). Celui qui préfère son propre relais le peut : la table
 * des chemins est écrite dans le LISEZMOI.
 *
 * La documentation de l'API : chaque service garde la sienne
 * (/openapi.json, /documentation) ; le relais l'expose à /documentation/<service> et /openapi/<service>.json, et sert
 * à /documentation une page d'accueil, écrite à la compilation, qui liste les services documentés. Les adresses sont
 * vérifiées ici : une adresse mal formée ou inconnue répond 404 sans rien demander à un service, une autre méthode
 * que GET ou HEAD répond 405. Les droits (« pour admin ») restent ceux du service, qui reçoit le cookie.
 */
import type { ServeurRI } from '../../ri/types.js';
import { CSP_DOCUMENTATION, pageAccueilDocumentation, servicesDocumentes } from './openapi.js';
import { codeConnexionsDuRelais } from './exploitation.js';
import { variableDuService } from './services.js';

/** Chaque début de chemin et son service, du plus précis au moins précis. */
export function tableDesChemins(serveurs: ServeurRI[]): { chemin: string; service: string }[] {
  const comptes = serveurs[0]?.projet?.comptes ?? serveurs[0]!.nom;
  const lignes: { chemin: string; service: string }[] = [];
  for (const s of serveurs) {
    // Les routes du temps réel (« interne » : discussions, présence, appels, réunions) comprises : leur adresse est
    // celle que le service sert. Elles manquaient : par le relais, tout le temps réel répondait 404, sauf les listes
    // en direct.
    for (const r of s.routes) lignes.push({ chemin: r.chemin ?? '/api/' + r.adresse.replace(/^\/+|\/+$/g, ''), service: s.nom });
    for (const rl of s.requetesLibres ?? []) lignes.push({ chemin: rl.chemin, service: s.nom });
    for (const j of s.journauxScelles ?? []) lignes.push({ chemin: j.chemin, service: s.nom });
    for (const r of s.routesAgents ?? []) lignes.push({ chemin: '/api/' + r.adresse.replace(/^\/+|\/+$/g, ''), service: s.nom });
    for (const r of s.routesMcp ?? []) lignes.push({ chemin: '/api/' + r.adresse.replace(/^\/+|\/+$/g, ''), service: s.nom });
    if (s.routesMcp?.length) {
      lignes.push({ chemin: '/.well-known/oauth-protected-resource', service: s.nom });
      // Le serveur d'autorisation OAuth des agents extérieurs (RFC 8414, consentement, jetons, liste des autorisations).
      lignes.push({ chemin: '/.well-known/oauth-authorization-server', service: s.nom });
      lignes.push({ chemin: '/oauth', service: s.nom });
    }
    if (s.agents?.some((a) => a.outils.some((o) => o.genre === 'faire' && o.accord !== undefined)) || s.routesMcp?.some((r) => r.outils.some((o) => o.genre === 'faire' && o.accord !== undefined))) {
      lignes.push({ chemin: '/auth/agents/accords', service: s.nom });
    }
    // Les salons du multijoueur et les websockets nommés : des demandes « Upgrade » que le relais passe au service.
    for (const x of s.salons ?? []) lignes.push({ chemin: '/humalis/salons/' + x.nom, service: s.nom });
    for (const w of s.websockets ?? []) lignes.push({ chemin: '/ws/' + w.nom, service: s.nom });
    // Les routes servies hors des données : « son compte » (route « moi ») et la liste des comptes (admin).
    for (const r of [s.routeMonCompte, s.routeComptes]) if (r) lignes.push({ chemin: r.chemin ?? '/api/' + r.adresse.replace(/^\/+|\/+$/g, ''), service: s.nom });
    // Ce que l'analyse permet dans un seul service du projet.
    if (s.droitIa !== undefined) lignes.push({ chemin: '/auth/ia', service: s.nom });
    if (s.paiements) lignes.push({ chemin: '/paiements', service: s.nom });
    if (s.fidelite) lignes.push({ chemin: '/api/fidelite', service: s.nom });
    if (s.passerelles?.length) lignes.push({ chemin: '/api/passerelle', service: s.nom });
    if (s.relaisErreurs) lignes.push({ chemin: '/humalis/erreurs', service: s.nom });
  }
  lignes.push({ chemin: '/auth', service: comptes }, { chemin: '/users', service: comptes }, { chemin: '/settings', service: comptes });
  // Le plus long d'abord : /auth/ia passe avant /auth.
  return lignes.sort((a, b) => b.chemin.length - a.chemin.length);
}

export function fichiersEntree(serveurs: ServeurRI[]): Map<string, string> {
  const table = tableDesChemins(serveurs);
  const services = serveurs.map((s) => s.nom);
  const documentes = servicesDocumentes(serveurs);
  const fichiers = new Map<string, string>();
  fichiers.set(
    'package.json',
    JSON.stringify({ name: 'entree', version: '1.0.0', private: true, type: 'module', engines: { node: '>=22.9' }, scripts: { start: 'node --env-file-if-exists=.env entree.mjs' } }, null, 2) + '\n',
  );
  fichiers.set(
    'entree.mjs',
    String.raw`// Produit par Humalis : le relais « entree » du projet. Une adresse publique, et chaque chemin vers son service.
import { createServer, request } from 'node:http';
import { request as requeteChiffree } from 'node:https';

/** Chaque début de chemin et son service (le plus précis d'abord). */
const TABLE = ${JSON.stringify(table, null, 2)};

/** L'adresse de chaque service, lue dans le .env. */
const ADRESSES = {
${services.map((n) => `  ${JSON.stringify(n)}: process.env.${variableDuService(n)}?.trim(),`).join('\n')}
};
// Le reste (le site web, s'il est servi à part) : HUMALIS_ENTREE_SITE ; sans lui, 404.
const SITE = process.env.HUMALIS_ENTREE_SITE?.trim();
for (const [nom, adresse] of Object.entries(ADRESSES)) {
  if (!adresse) {
    console.error("L'adresse du serveur « " + nom + " » manque dans le .env (voir .env.exemple).");
    process.exit(1);
  }
}

// HUMALIS_RELAIS : le nombre de relais placés devant celui-ci (nginx, Caddy : 1) ; sans lui, aucun.
const RELAIS_DEVANT = Number.isInteger(Number(process.env.HUMALIS_RELAIS)) && Number(process.env.HUMALIS_RELAIS) > 0 ? Number(process.env.HUMALIS_RELAIS) : 0;
const DERRIERE_UN_RELAIS = RELAIS_DEVANT > 0;

/**
 * L'adresse du visiteur, que ce relais est seul à dire aux services. Sans relais devant lui : l'adresse de la connexion,
 * quoi que la requête écrive. Derrière des relais déclarés : chacun a ajouté à X-Forwarded-For l'adresse de celui qui
 * lui parlait ; le visiteur est celle qu'a écrite le plus lointain. Ce qui est écrit avant (par le visiteur lui-même)
 * ne compte jamais.
 */
const visiteur = (req) => {
  const chaine = String(req.headers['x-forwarded-for'] ?? '').split(',').map((a) => a.trim()).filter(Boolean);
  chaine.push(req.socket.remoteAddress ?? '');
  return chaine[Math.max(0, chaine.length - 1 - RELAIS_DEVANT)];
};

/** Les services documentés (« documentation de l'api ») : leur adresse ici, et leur nom. */
const DOCUMENTATION = ${JSON.stringify(documentes.map((d) => ({ adresse: d.adresse, service: d.nom })), null, 2)};
/** La page d'accueil de la documentation, écrite à la compilation, sans script. */
const PAGE_DOCUMENTATION = ${JSON.stringify(documentes.length ? pageAccueilDocumentation(documentes) : '')};
const CSP_DOCUMENTATION = ${JSON.stringify(CSP_DOCUMENTATION)};

/**
 * Le chemin décodé, en minuscules et sans doubles barres, comme le lit le routeur Express des services ;
 * null si l'adresse contient un encodage illisible, un caractère de contrôle ou « .. », même derrière une barre
 * encodée. Une barre encodée seule reste dans son morceau, encodée : c'est l'identifiant « a/b » d'une fiche.
 */
const normaliserChemin = (urlBrute) => {
  const brut = String(urlBrute ?? '/').split('?')[0] || '/';
  if (!brut.startsWith('/') || /(?:%00|%0d|%0a|\\|\0)/i.test(brut)) return null;
  const morceaux = [];
  for (const partie of brut.split('/')) {
    if (partie === '') continue;
    let lue;
    try {
      lue = decodeURIComponent(partie);
    } catch {
      return null;
    }
    if (/(?:^|[/\\])\.\.?(?:[/\\]|$)/.test(lue) || /[\x00-\x1f\x7f]/.test(lue)) return null;
    morceaux.push(lue.toLowerCase().replaceAll('/', '%2f').replaceAll('\\', '%5c'));
  }
  return '/' + morceaux.join('/');
};

/**
 * Une adresse de la documentation : l'accueil, la page ou le document d'un service (à demander au service, à ses
 * propres adresses), ou une adresse inconnue (404). Rien quand le chemin n'en est pas une, ou sans service documenté.
 */
const documentation = (chemin) => {
  if (DOCUMENTATION.length === 0) return null;
  const adresse = chemin === '/' ? '/' : chemin.replace(/\/$/, '').toLowerCase();
  if (adresse === '/documentation') return { accueil: true };
  if (adresse !== '/openapi.json' && !adresse.startsWith('/documentation/') && !adresse.startsWith('/openapi/')) return null;
  const page = /^\/documentation\/([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(adresse);
  const schema = /^\/openapi\/([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/.exec(adresse);
  const ligne = DOCUMENTATION.find((d) => d.adresse === (page ?? schema)?.[1]);
  if (!ligne) return { inconnue: true };
  return { service: ligne.service, chemin: schema ? '/openapi.json' : '/documentation' };
};

const destination = (chemin) => {
  const ligne = TABLE.find((l) => {
    const base = l.chemin.toLowerCase();
    return chemin === base || chemin.startsWith(base + '/');
  });
  if (ligne) return new URL(ADRESSES[ligne.service]);
  return SITE ? new URL(SITE) : null;
};

// Les en-têtes qui ne regardent qu'une connexion (ainsi que ceux nommés dans Connection) ne passent pas d'un côté à l'autre.
const PROPRES_A_LA_CONNEXION = new Set(['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'upgrade', 'te', 'trailer']);
const jetonsDeConnexion = (entete) =>
  new Set(
    String(entete ?? '')
      .split(',')
      .map((n) => n.trim().toLowerCase())
      .filter(Boolean),
  );
const entetes = (req, cible) => {
  const retires = jetonsDeConnexion(req.headers.connection);
  const sortie = {};
  for (const [nom, valeur] of Object.entries(req.headers)) {
    const cle = nom.toLowerCase();
    if (!PROPRES_A_LA_CONNEXION.has(cle) && !retires.has(cle)) sortie[nom] = valeur;
  }
  // Une seule adresse, celle du visiteur : chaque service (HUMALIS_RELAIS=1) la lit telle quelle. La chaîne entière
  // lui faisait prendre le relais placé devant celui-ci pour le visiteur : tous partageaient alors les mêmes limites,
  // et dix mots de passe faux d'un seul fermaient la connexion à tout le monde.
  sortie['x-forwarded-for'] = visiteur(req);
  // Le protocole et l'hôte d'origine : écrits par ce relais ; repris de la requête seulement derrière un relais
  // déclaré (HUMALIS_RELAIS), le seul à pouvoir les dire.
  sortie['x-forwarded-proto'] = (DERRIERE_UN_RELAIS && req.headers['x-forwarded-proto']) || (req.socket.encrypted ? 'https' : 'http');
  sortie['x-forwarded-host'] = (DERRIERE_UN_RELAIS && req.headers['x-forwarded-host']) || req.headers.host || '';
  sortie.host = cible.host;
  return sortie;
};

let sante = null;

const serveur = createServer((req, res) => {
  const chemin = normaliserChemin(req.url ?? '/');
  if (!chemin) {
    // Une adresse refusée répond comme une adresse qui n'existe pas : rien ne dit à un curieux qu'elle a été reconnue.
    res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ erreur: 'aucun service ne sert cette adresse' }));
    return;
  }
  // GET /sante : prêt quand chaque service répond prêt.
  if (chemin === '/sante' && req.method === 'GET') {
    // Une seule tournée des services par seconde, quel que soit le nombre d'appels.
    if (!sante || Date.now() - sante.quand > 1000) {
      sante = { quand: Date.now(), etat: Promise.all(Object.values(ADRESSES).map((a) => fetch(new URL('/sante', a), { signal: AbortSignal.timeout(2000) }).then((r) => r.ok, () => false))).then((etats) => etats.every(Boolean)) };
    }
    void sante.etat.then((pret) => {
      res.writeHead(pret ? 200 : 503, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ etat: pret ? 'pret' : 'indisponible' }));
    });
    return;
  }
  const lue = documentation(chemin);
  if (lue) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'content-type': 'application/json', allow: 'GET, HEAD' }).end(JSON.stringify({ erreur: "la documentation ne répond qu'aux lectures (GET, HEAD)" }));
      return;
    }
    if (lue.inconnue) {
      res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ erreur: 'aucun service documenté à cette adresse' }));
      return;
    }
    if (lue.accueil) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': CSP_DOCUMENTATION });
      res.end(req.method === 'HEAD' ? undefined : PAGE_DOCUMENTATION);
      return;
    }
    // Le service sert sa documentation à ses propres adresses, avec ses droits (il reçoit le cookie).
    transmettre(req, res, new URL(ADRESSES[lue.service]), lue.chemin);
    return;
  }
  const cible = destination(chemin);
  if (!cible) {
    res.writeHead(404, { 'content-type': 'application/json' }).end(JSON.stringify({ erreur: 'aucun service ne sert cette adresse' }));
    return;
  }
  transmettre(req, res, cible, req.url);
});

/** La requête passée au service, à l'adresse donnée ; la réponse revient sans les en-têtes propres à la liaison amont. */
function transmettre(req, res, cible, adresse) {
  const envoi = (cible.protocol === 'https:' ? requeteChiffree : request)(
    { protocol: cible.protocol, hostname: cible.hostname, port: cible.port || (cible.protocol === 'https:' ? 443 : 80), method: req.method, path: (cible.pathname.replace(/\/+$/, '') || '') + adresse, headers: entetes(req, cible) },
    (reponse) => {
      const retires = jetonsDeConnexion(reponse.headers.connection);
      const entetesReponse = {};
      for (const [nom, valeur] of Object.entries(reponse.headers)) {
        const cle = nom.toLowerCase();
        if (!PROPRES_A_LA_CONNEXION.has(cle) && !retires.has(cle)) entetesReponse[nom] = valeur;
      }
      res.writeHead(reponse.statusCode ?? 502, entetesReponse);
      // Une lecture « en direct » (text/event-stream) passe au fil de l'eau.
      reponse.pipe(res);
    },
  );
  envoi.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'application/json' }).end(JSON.stringify({ erreur: 'le service ne répond pas' }));
    else res.end();
  });
  req.pipe(envoi);
}

// Seul un vrai WebSocket (GET, « Upgrade: websocket ») passe au service, avec les en-têtes d'une requête ordinaire :
// l'adresse du visiteur ajoutée par ce relais. Une autre demande de changement de protocole recevait les en-têtes du
// client tels quels (une adresse d'origine inventée contournait les limites) : elle est refusée (426).
// Le tuyau entre le client et le service ne s'ouvre qu'une fois que le service a répondu « 101 ». Un service qui
// répond autrement (une route ordinaire, un refus) voit sa réponse rendue au client, puis la connexion se ferme :
// ce que le client écrit ensuite n'arrive jamais au service sans passer par ce relais (revue de sécurité de la
// 4.0.0 : ouvert sans attendre, le tuyau laissait passer des requêtes entières, avec leur propre X-Forwarded-For).
const SANS_SUITE = new Set(['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'content-length', 'upgrade', 'trailer']);
serveur.on('upgrade', (req, socket, tete) => {
  const chemin = normaliserChemin(req.url ?? '/');
  if (!chemin) {
    socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    socket.destroy();
    return;
  }
  const cible = destination(chemin);
  const websocket = req.method === 'GET' && String(req.headers.upgrade ?? '').toLowerCase() === 'websocket';
  if (!cible || !websocket) {
    socket.end('HTTP/1.1 ' + (cible ? '426 Upgrade Required' : '404 Not Found') + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    socket.destroy();
    return;
  }
  const envoi = (cible.protocol === 'https:' ? requeteChiffree : request)({
    protocol: cible.protocol,
    hostname: cible.hostname,
    port: cible.port || (cible.protocol === 'https:' ? 443 : 80),
    method: 'GET',
    path: (cible.pathname.replace(/\/+$/, '') || '') + req.url,
    headers: { ...entetes(req, cible), connection: 'Upgrade', upgrade: 'websocket' },
  });
  const premiereLigne = (reponse) => 'HTTP/1.1 ' + reponse.statusCode + ' ' + (reponse.statusMessage || '');
  // Le service a changé de protocole : sa réponse revient telle quelle, et le tuyau s'ouvre dans les deux sens.
  envoi.on('upgrade', (reponse, vers, reste) => {
    const lignes = [premiereLigne(reponse)];
    for (let i = 0; i + 1 < reponse.rawHeaders.length; i += 2) lignes.push(reponse.rawHeaders[i] + ': ' + reponse.rawHeaders[i + 1]);
    socket.write(lignes.join('\r\n') + '\r\n\r\n');
    if (reste?.length) socket.write(reste);
    if (tete?.length) vers.write(tete);
    vers.pipe(socket).pipe(vers);
    vers.on('error', () => socket.destroy());
    socket.on('error', () => vers.destroy());
  });
  // Le service n'a pas changé de protocole : sa réponse, puis la fin de la connexion. Aucun tuyau.
  envoi.on('response', (reponse) => {
    const lignes = [premiereLigne(reponse)];
    for (let i = 0; i + 1 < reponse.rawHeaders.length; i += 2) if (!SANS_SUITE.has(reponse.rawHeaders[i].toLowerCase())) lignes.push(reponse.rawHeaders[i] + ': ' + reponse.rawHeaders[i + 1]);
    lignes.push('Connection: close');
    socket.write(lignes.join('\r\n') + '\r\n\r\n');
    reponse.pipe(socket);
    reponse.on('error', () => socket.destroy());
  });
  envoi.on('error', () => socket.destroy());
  socket.on('error', () => envoi.destroy());
  envoi.end();
});

const port = Number(process.env.PORT ?? 8080);
const ecoute = process.env.HUMALIS_ECOUTE?.trim();
const pret = () => console.log('Relais « entree » prêt : http://localhost:' + port + ' (' + Object.keys(ADRESSES).length + ' services).');
${codeConnexionsDuRelais('serveur')}if (ecoute) serveur.listen(port, ecoute, pret);
else serveur.listen(port, pret);
// Un arrêt propre : les requêtes en cours finissent (HUMALIS_ARRET_SECONDES, 10 par défaut), puis le relais s'arrête,
// même si une connexion reste gardée ouverte ou si une lecture en direct ne finit jamais.
const delaiArret = (Number(process.env.HUMALIS_ARRET_SECONDES) > 0 ? Number(process.env.HUMALIS_ARRET_SECONDES) : 10) * 1000;
const arreter = () => {
  setTimeout(() => process.exit(0), delaiArret);
  setInterval(() => serveur.closeIdleConnections(), 200);
  serveur.close(() => process.exit(0));
};
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, arreter);
`,
  );
  fichiers.set(
    '.env.exemple',
    `# Copie ce fichier en .env et remplis-le.
# L'adresse de chaque service, sans / à la fin (par exemple http://127.0.0.1:3001).
${services.map((n) => `${variableDuService(n)}=`).join('\n')}
# Le site web, s'il est servi à part (sinon, tout chemin hors des services répond 404).
HUMALIS_ENTREE_SITE=
# Le port du relais (8080 par défaut), et l'adresse d'écoute (127.0.0.1 derrière un autre relais).
PORT=
HUMALIS_ECOUTE=
# À l'arrêt, le temps laissé aux requêtes en cours, en secondes (10 par défaut).
HUMALIS_ARRET_SECONDES=
# Le nombre de relais placés devant celui-ci (nginx ou Caddy pour le HTTPS : 1). Il lit alors dans leurs en-têtes
# l'adresse du visiteur, le protocole et l'hôte. Sans relais devant lui, laisse vide : rien de la requête n'est cru.
HUMALIS_RELAIS=
`,
  );
  fichiers.set(
    'LISEZMOI.md',
    `# Le relais « entree »

Produit par Humalis. Une seule adresse publique devant les services du projet : les pages, le web et les applications
ne parlent qu'à lui (une adresse, un cookie, pas de CORS). Aucune dépendance : \`node:http\`.

\`\`\`sh
cp .env.exemple .env      # puis l'adresse de chaque service
npm start                 # http://localhost:8080
\`\`\`

Derrière ce relais, règle \`HUMALIS_RELAIS=1\` dans chaque service : leurs limites comptent alors chaque visiteur, pas le relais. Et ferme les services au reste du monde (\`HUMALIS_ECOUTE=127.0.0.1\`, ou un réseau privé) : un service joignable directement croirait l'adresse d'origine écrite par n'importe qui. Si un autre relais (nginx, Caddy, pour le HTTPS) est placé devant celui-ci, règle aussi \`HUMALIS_RELAIS=1\` ici (le nombre de relais devant lui), et ferme-le de même (\`HUMALIS_ECOUTE=127.0.0.1\`) : il retrouve l'adresse du visiteur dans ce que ce relais a écrit, et la donne seule aux services, qui gardent \`HUMALIS_RELAIS=1\`. Ce réglage garde aussi les connexions plus longtemps que le relais de devant, qui répondrait sinon 502 de temps en temps.

À \`SIGTERM\` (un déploiement) ou Ctrl+C, les requêtes en cours finissent (\`HUMALIS_ARRET_SECONDES\`, 10 par défaut), puis il s'arrête.

## La table des chemins

Ton propre relais peut la reprendre telle quelle (le chemin le plus précis d'abord) :

| Chemin | Service |
| --- | --- |
${table.map((l) => `| \`${l.chemin}\` | ${l.service} |`).join('\n')}

\`/sante\` répond 200 quand chaque service répond prêt.
${documentes.length ? `
## La documentation de l'API

Chaque service documenté garde la sienne (\`/openapi.json\`, \`/documentation\`) ; le relais l'expose ici :

| Adresse | Service |
| --- | --- |
| \`/documentation\` | la page d'accueil, qui liste les services documentés |
${documentes.map((d) => `| \`/documentation/${d.adresse}\`, \`/openapi/${d.adresse}.json\` | ${d.nom}${d.pourAdmin ? ' (réservée aux admins)' : ''} |`).join('\n')}

Toute autre adresse sous \`/documentation/\` ou \`/openapi/\` répond 404 ; une autre méthode que GET ou HEAD, 405.
` : ''}`,
  );
  return fichiers;
}
