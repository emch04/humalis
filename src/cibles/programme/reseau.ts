/**
 * Le réseau d'un programme (cible « programme ») : TCP par node:net, UDP par node:dgram, le client WebSocket par le
 * WebSocket de Node (24 ou plus récent). Rien à installer.
 *
 * - Un message TCP est une ligne de texte : « envoyer » ajoute le retour à la ligne, « recevoir » lit jusqu'au suivant
 *   (une ligne d'un mégaoctet au plus). Un message WebSocket est un message texte. « recevoir » donne rien quand
 *   l'autre côté a fermé.
 * - Un bloc « ecouter en tcp » sert chaque client à part ; à la fin du bloc, la connexion se ferme. Une erreur dans le
 *   bloc est écrite avec sa ligne Humalis, et ne ferme que ce client ; le serveur continue.
 * - Le programme reste ouvert tant qu'un port écoute ; « arreter d'ecouter le port … » le libère, « quitter » ferme tout.
 */
import type { Action } from '../../ri/types.js';
import { sousActions } from '../../ri/actions.js';
import type { Ecrivain } from '../web/ecrivain.js';
import { nomJs } from '../statique/valeurs.js';

type ActionReseau = Extract<Action, { type: 'reseau' }>;

/** Le programme parle de réseau : ses outils sont ajoutés, avec leurs imports. */
export function avecReseau(listes: Action[][]): boolean {
  const voir = (actions: Action[]): boolean => actions.some((a) => a.type === 'reseau' || sousActions(a).some(voir));
  return listes.some(voir);
}

export const IMPORTS_RESEAU = `import { createServer as creerServeurTcp, connect as connecterTcp } from 'node:net';
import { createSocket as creerSocketUdp } from 'node:dgram';
import { lookup as chercherMachine } from 'node:dns/promises';
`;

export const RESEAU_JS = `
// ─── Le réseau : TCP, UDP, WebSocket ─────────────────────────────────────

/** Une ligne reçue d'un mégaoctet au plus ; un paquet UDP de 65 507 octets au plus. */
const LIGNE_MAX_HUMALIS = 1024 * 1024;
const UDP_MAX_HUMALIS = 65507;
/** Les messages d'avance qu'une connexion garde avant que « recevoir » les prenne : au-delà, l'autre côté patiente. */
const AVANCE_MAX_HUMALIS = 1000;
const POIDS_MAX_HUMALIS = 4 * 1024 * 1024;
/** Un WebSocket ne sait pas faire patienter l'autre côté : au-delà de 64 Mo non lus, la connexion se ferme. */
const POIDS_WEBSOCKET_HUMALIS = 64 * 1024 * 1024;
/** Les ports écoutés, et tout ce qui est ouvert : « quitter » ferme tout. */
const ecoutesHumalis = new Map();
const ouvertsHumalis = new Set();

/** Pourquoi le réseau refuse, en français. */
function raisonReseauHumalis(erreur, ou) {
  const raisons = {
    ECONNREFUSED: \`personne n'écoute sur \${ou}\`,
    ENOTFOUND: \`la machine de \${ou} est introuvable\`,
    EAI_AGAIN: \`la machine de \${ou} est introuvable pour l'instant (réseau ou DNS)\`,
    ETIMEDOUT: \`\${ou} ne répond pas\`,
    ECONNRESET: \`\${ou} a coupé la connexion\`,
    EPIPE: \`\${ou} a fermé la connexion\`,
    EADDRINUSE: \`le port est déjà pris par un autre programme\`,
    EACCES: \`ce port demande des droits d'administrateur (prenez un port au-dessus de 1023)\`,
    EADDRNOTAVAIL: \`cette adresse n'est pas celle de cette machine\`,
  };
  return raisons[erreur?.code] ?? (erreur instanceof Error ? erreur.message : String(erreur));
}

function portHumalis(port, quoi) {
  const n = Number(port);
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new Error(\`« \${quoi} » : le port \${port} n'existe pas (un port va de 1 à 65535).\`);
  return n;
}

/** Une erreur dans un bloc « ecouter » : écrite avec sa ligne Humalis ; « quitter » y arrête tout le programme. */
async function signalerReseauHumalis(erreur) {
  if (erreur instanceof QuitterHumalis) {
    fermerToutHumalis();
    process.exitCode = erreur.code;
    return;
  }
  const ligne = await ligneHumalis(erreur);
  console.error(\`Erreur\${ligne ? \`, ligne \${ligne}\` : ''} : \${raisonHumalis(erreur)}\`);
}

/** « quitter » : les ports se ferment, les connexions aussi ; le programme s'arrête quand tout est écrit. */
function fermerToutHumalis() {
  for (const ecoute of ecoutesHumalis.values()) ecoute.fermer();
  ecoutesHumalis.clear();
  for (const ouvert of ouvertsHumalis) ouvert.couper();
  ouvertsHumalis.clear();
}

/** Ce qui arrive, rangé en messages, et ceux qui les attendent (« recevoir »). */
class FileHumalis {
  constructor() {
    this.messages = [];
    this.attentes = [];
    this.finie = false;
    this.poids = 0;
  }
  get pleine() {
    return this.messages.length >= AVANCE_MAX_HUMALIS || this.poids >= POIDS_MAX_HUMALIS;
  }
  livrer(message) {
    const attente = this.attentes.shift();
    if (attente) attente(message);
    else {
      this.messages.push(message);
      this.poids += message.length;
    }
  }
  finir() {
    this.finie = true;
    for (const attente of this.attentes.splice(0)) attente(null);
  }
  prendre() {
    if (this.messages.length > 0) {
      const message = this.messages.shift();
      this.poids -= message.length;
      return Promise.resolve(message);
    }
    if (this.finie) return Promise.resolve(null);
    return new Promise((ok) => this.attentes.push(ok));
  }
}

/** Une connexion TCP : un message est une ligne. */
class ConnexionTcpHumalis {
  constructor(socket, adresse, port) {
    this.socket = socket;
    this.adresse = adresse ?? String(socket.remoteAddress ?? '').replace(/^::ffff:/, '');
    this.port = port ?? socket.remotePort ?? 0;
    this.file = new FileHumalis();
    this.tampon = '';
    ouvertsHumalis.add(this);
    socket.setEncoding('utf8');
    socket.on('data', (morceau) => {
      this.tampon += morceau;
      let fin;
      while ((fin = this.tampon.indexOf('\\n')) >= 0) {
        const ligne = this.tampon.slice(0, fin);
        this.tampon = this.tampon.slice(fin + 1);
        this.file.livrer(ligne.endsWith('\\r') ? ligne.slice(0, -1) : ligne);
      }
      // Une ligne sans fin, qui grossirait sans limite : la connexion est coupée.
      if (this.tampon.length > LIGNE_MAX_HUMALIS) {
        this.tampon = '';
        socket.destroy();
      }
      if (this.file.pleine) socket.pause();
    });
    socket.on('end', () => {
      if (this.tampon !== '') this.file.livrer(this.tampon);
      this.tampon = '';
      this.file.finir();
    });
    socket.on('close', () => {
      this.file.finir();
      ouvertsHumalis.delete(this);
    });
    socket.on('error', () => this.file.finir());
  }
  get lieu() {
    return \`\${this.adresse}:\${this.port}\`;
  }
  recevoir() {
    const message = this.file.prendre();
    if (!this.file.pleine && this.socket.isPaused()) this.socket.resume();
    return message;
  }
  envoyer(texte) {
    if (this.socket.destroyed || this.socket.writableEnded) return Promise.reject(new Error(\`« envoyer » : la connexion avec \${this.lieu} est fermée.\`));
    return new Promise((ok, ko) => this.socket.write(texteHumalis(texte) + '\\n', (erreur) => (erreur ? ko(new Error(\`« envoyer » : \${raisonReseauHumalis(erreur, this.lieu)}.\`)) : ok())));
  }
  fermer() {
    if (this.socket.destroyed) return Promise.resolve();
    return new Promise((ok) => {
      this.socket.once('close', () => ok());
      this.socket.end();
      // L'autre côté ne ferme pas : la connexion est coupée au bout de 5 secondes.
      setTimeout(() => this.socket.destroy(), 5000).unref();
    });
  }
  couper() {
    this.socket.destroy();
  }
}

/** Le texte envoyé : un nombre écrit en chiffres, rien devient un texte vide. */
function texteHumalis(valeur) {
  return valeur === null || valeur === undefined ? '' : String(valeur);
}

/** « se connecter en tcp a "localhost" port 7000 dans connexion » : 10 secondes pour répondre. */
function connecterTcpHumalis(hote, port) {
  const p = portHumalis(port, 'se connecter en tcp');
  const lieu = \`\${hote}:\${p}\`;
  return new Promise((ok, ko) => {
    const socket = connecterTcp({ host: String(hote), port: p });
    const delai = setTimeout(() => socket.destroy(Object.assign(new Error('délai'), { code: 'ETIMEDOUT' })), 10000);
    socket.once('connect', () => {
      clearTimeout(delai);
      socket.removeAllListeners('error');
      ok(new ConnexionTcpHumalis(socket, String(hote), p));
    });
    socket.once('error', (erreur) => {
      clearTimeout(delai);
      ko(new Error(\`« se connecter en tcp » : \${raisonReseauHumalis(erreur, lieu)}.\`));
    });
  });
}

/** « ecouter en tcp sur le port 7000 avec client : » : prêt quand le port est ouvert ; chaque client a son bloc. */
function ecouterTcpHumalis(port, traiter) {
  const p = portHumalis(port, 'ecouter en tcp');
  if (ecoutesHumalis.has(p)) return Promise.reject(new Error(\`« ecouter en tcp » : ce programme écoute déjà le port \${p}.\`));
  const serveur = creerServeurTcp((socket) => {
    const client = new ConnexionTcpHumalis(socket);
    Promise.resolve()
      .then(() => traiter(client))
      .catch(signalerReseauHumalis)
      .finally(() => client.fermer());
  });
  return new Promise((ok, ko) => {
    serveur.once('error', (erreur) => ko(new Error(\`« ecouter en tcp » sur le port \${p} : \${raisonReseauHumalis(erreur, \`le port \${p}\`)}.\`)));
    serveur.listen(p, () => {
      serveur.removeAllListeners('error');
      serveur.on('error', (erreur) => console.error(\`Erreur sur le port \${p} : \${raisonReseauHumalis(erreur, \`le port \${p}\`)}.\`));
      ecoutesHumalis.set(p, { fermer: () => serveur.close() });
      ok();
    });
  });
}

/** Un socket UDP pour cette machine : IPv6 si l'adresse en est une, sinon IPv4. */
async function socketUdpHumalis(hote) {
  let famille = 4;
  try {
    famille = (await chercherMachine(String(hote))).family;
  } catch (erreur) {
    throw new Error(\`« envoyer … en udp » : \${raisonReseauHumalis(erreur, String(hote))}.\`);
  }
  return creerSocketUdp(famille === 6 ? 'udp6' : 'udp4');
}

function paquetHumalis(texte) {
  const octets = Buffer.from(texteHumalis(texte), 'utf8');
  if (octets.length > UDP_MAX_HUMALIS) throw new Error(\`« envoyer … en udp » : le texte fait \${octets.length} octets ; un message UDP en porte 65 507 au plus.\`);
  return octets;
}

/** « envoyer "bonjour" en udp a "localhost" port 7001 [dans reponse] » : avec « dans », la réponse attendue 5 secondes, sinon rien. */
async function envoyerUdpHumalis(texte, hote, port, attendre) {
  const p = portHumalis(port, 'envoyer … en udp');
  const octets = paquetHumalis(texte);
  const socket = await socketUdpHumalis(hote);
  try {
    const reponse = attendre
      ? new Promise((ok) => {
          const delai = setTimeout(() => ok(null), 5000);
          socket.once('message', (recu) => {
            clearTimeout(delai);
            ok(recu.toString('utf8'));
          });
        })
      : null;
    await new Promise((ok, ko) => socket.send(octets, p, String(hote), (erreur) => (erreur ? ko(new Error(\`« envoyer … en udp » : \${raisonReseauHumalis(erreur, \`\${hote}:\${p}\`)}.\`)) : ok())));
    return await reponse;
  } finally {
    socket.close();
  }
}

/** « ecouter en udp sur le port 7001 avec message : » : chaque message a son bloc ; « repondre … a message » renvoie à son auteur. */
function ecouterUdpHumalis(port, traiter) {
  const p = portHumalis(port, 'ecouter en udp');
  if (ecoutesHumalis.has(p)) return Promise.reject(new Error(\`« ecouter en udp » : ce programme écoute déjà le port \${p}.\`));
  const ouvrir = (type) =>
    new Promise((ok, ko) => {
      const socket = creerSocketUdp(type === 'udp6' ? { type, ipv6Only: false } : type);
      socket.once('error', ko);
      socket.bind(p, () => {
        socket.removeAllListeners('error');
        ok(socket);
      });
    });
  return ouvrir('udp6')
    .catch((erreur) => (erreur?.code === 'EAFNOSUPPORT' || erreur?.code === 'EINVAL' ? ouvrir('udp4') : Promise.reject(erreur)))
    .then(
      (socket) => {
        socket.on('error', (erreur) => console.error(\`Erreur sur le port \${p} : \${raisonReseauHumalis(erreur, \`le port \${p}\`)}.\`));
        socket.on('message', (octets, origine) => {
          const message = {
            texte: octets.toString('utf8'),
            adresse: origine.address.replace(/^::ffff:/, ''),
            port: origine.port,
            repondre: (reponse) => new Promise((ok, ko) => socket.send(paquetHumalis(reponse), origine.port, origine.address, (erreur) => (erreur ? ko(new Error(\`« repondre » : \${raisonReseauHumalis(erreur, \`\${origine.address}:\${origine.port}\`)}.\`)) : ok()))),
          };
          Promise.resolve().then(() => traiter(message)).catch(signalerReseauHumalis);
        });
        ecoutesHumalis.set(p, { fermer: () => socket.close() });
      },
      (erreur) => {
        throw new Error(\`« ecouter en udp » sur le port \${p} : \${raisonReseauHumalis(erreur, \`le port \${p}\`)}.\`);
      },
    );
}

/** « repondre "bien reçu" a message » : seulement à un message reçu par « ecouter en udp ». */
function repondreHumalis(message, texte) {
  if (typeof message?.repondre !== 'function') throw new Error('« repondre » : ce n\\'est pas un message reçu par « ecouter en udp ».');
  return message.repondre(texte);
}

/** « arreter d'ecouter le port 7000 » : le port se libère ; les clients déjà là finissent leur bloc. */
function arreterEcouteHumalis(port) {
  const p = Number(port);
  const ecoute = ecoutesHumalis.get(p);
  if (!ecoute) throw new Error(\`« arreter d'ecouter » : ce programme n'écoute pas le port \${port}.\`);
  ecoute.fermer();
  ecoutesHumalis.delete(p);
}

/** Une connexion WebSocket : un message est un message texte. */
class ConnexionWebsocketHumalis {
  constructor(socket, adresse) {
    this.socket = socket;
    const url = new URL(adresse);
    this.adresse = url.hostname;
    this.port = Number(url.port || (url.protocol === 'wss:' ? 443 : 80));
    this.file = new FileHumalis();
    ouvertsHumalis.add(this);
    socket.addEventListener('message', (evenement) => {
      const donnees = evenement.data;
      this.file.livrer(typeof donnees === 'string' ? donnees : Buffer.from(donnees).toString('utf8'));
      if (this.file.poids > POIDS_WEBSOCKET_HUMALIS) socket.close();
    });
    socket.addEventListener('close', () => {
      this.file.finir();
      ouvertsHumalis.delete(this);
    });
  }
  recevoir() {
    return this.file.prendre();
  }
  envoyer(texte) {
    if (this.socket.readyState !== 1) return Promise.reject(new Error(\`« envoyer » : la connexion avec \${this.adresse}:\${this.port} est fermée.\`));
    this.socket.send(texteHumalis(texte));
    return Promise.resolve();
  }
  fermer() {
    if (this.socket.readyState === 3) return Promise.resolve();
    return new Promise((ok) => {
      this.socket.addEventListener('close', () => ok());
      this.socket.close(1000);
      setTimeout(ok, 5000).unref();
    });
  }
  couper() {
    this.socket.close();
  }
}

/** « se connecter en websocket a "ws://…" dans connexion » : 10 secondes pour répondre. */
function connecterWebsocketHumalis(adresse) {
  const texte = String(adresse);
  if (!/^wss?:\\/\\//.test(texte)) return Promise.reject(new Error(\`« se connecter en websocket » : l'adresse commence par ws:// ou wss:// ; « \${texte} » non.\`));
  return new Promise((ok, ko) => {
    let socket;
    try {
      socket = new WebSocket(texte);
    } catch (erreur) {
      ko(new Error(\`« se connecter en websocket » : « \${texte} » n'est pas une adresse valable (\${erreur?.message ?? erreur}).\`));
      return;
    }
    const delai = setTimeout(() => socket.close(), 10000);
    const echec = () => {
      clearTimeout(delai);
      ko(new Error(\`« se connecter en websocket » : « \${texte} » ne répond pas, ou refuse la connexion.\`));
    };
    socket.addEventListener('error', echec, { once: true });
    socket.addEventListener('open', () => {
      clearTimeout(delai);
      socket.removeEventListener('error', echec);
      ok(new ConnexionWebsocketHumalis(socket, texte));
    }, { once: true });
  });
}

/** « envoyer … a connexion », « recevoir de connexion », « fermer connexion » : sur une connexion seulement. */
function connexionHumalis(valeur, quoi) {
  if (!(valeur instanceof ConnexionTcpHumalis) && !(valeur instanceof ConnexionWebsocketHumalis)) throw new Error(\`« \${quoi} » : ce n'est pas une connexion (se connecter en tcp … dans connexion).\`);
  return valeur;
}
`;

/** Les variables remplies par le réseau dans ces actions (sans entrer dans les blocs « ecouter », qui ont les leurs). */
export function variablesDuReseau(actions: Action[], lues = new Set<string>()): Set<string> {
  for (const a of actions) {
    if (a.type === 'reseau') {
      if (a.variable !== undefined) lues.add(a.variable);
      if (a.operation === 'ecouter') continue;
    }
    for (const liste of sousActions(a)) variablesDuReseau(liste, lues);
  }
  return lues;
}

/** Le code d'une action réseau ; `corps` écrit les actions d'un bloc « ecouter ». */
export function ecrireActionReseau(e: Ecrivain, a: ActionReseau, x: (v: NonNullable<ActionReseau['valeur']>) => string, corps: (actions: Action[]) => void): void {
  const nom = (n: string | undefined) => nomJs(n!);
  switch (a.operation) {
    case 'ecouter': {
      const outil = a.protocole === 'udp' ? 'ecouterUdpHumalis' : 'ecouterTcpHumalis';
      // Chaque client (chaque message) a ses propres variables : celles que le réseau remplit sont déclarées ici.
      const propres = [...variablesDuReseau(a.corps ?? [])];
      e.bloc(`await ${outil}(${x(a.port!)}, async (${nom(a.nom)}) => {`, () => {
        for (const v of propres) e.ligne(`let ${nomJs(v)} = null;`);
        corps(a.corps ?? []);
      }, '});');
      return;
    }
    case 'connecter':
      e.ligne(a.protocole === 'websocket'
        ? `${nom(a.variable)} = await connecterWebsocketHumalis(${x(a.adresse!)});`
        : `${nom(a.variable)} = await connecterTcpHumalis(${x(a.adresse!)}, ${x(a.port!)});`);
      return;
    case 'envoyer':
      e.ligne(`await connexionHumalis(${nom(a.nom)}, 'envoyer').envoyer(${x(a.valeur!)});`);
      return;
    case 'recevoir':
      e.ligne(`${nom(a.variable)} = await connexionHumalis(${nom(a.nom)}, 'recevoir').recevoir();`);
      return;
    case 'fermer':
      e.ligne(`await connexionHumalis(${nom(a.nom)}, 'fermer').fermer();`);
      return;
    case 'envoyerUdp': {
      const appel = `await envoyerUdpHumalis(${x(a.valeur!)}, ${x(a.adresse!)}, ${x(a.port!)}, ${a.variable !== undefined})`;
      e.ligne(a.variable !== undefined ? `${nom(a.variable)} = ${appel};` : `${appel};`);
      return;
    }
    case 'repondre':
      e.ligne(`await repondreHumalis(${nom(a.nom)}, ${x(a.valeur!)});`);
      return;
    case 'arreter':
      e.ligne(`arreterEcouteHumalis(${x(a.port!)});`);
      return;
  }
}
