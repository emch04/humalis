/**
 * Produit par Humalis : le côté serveur d'un WebSocket (RFC 6455), sans paquet ajouté.
 *
 * Ce fichier sert deux fois : la machine de « humalis lancer » l'importe, et le serveur produit (--cible serveur) le
 * reçoit tel quel dans src/humalis/websocket.ts. Il ne dépend que de Node.
 *
 * - Seuls les messages texte sont acceptés (UTF-8 vérifié) ; un message binaire ferme la connexion (1003).
 * - Un message fait 64 Kio au plus, fragments compris (1009 au-delà) ; le client masque chaque trame (1002 sinon).
 * - Un « ping » part toutes les 30 secondes ; sans réponse au suivant, la connexion est coupée.
 * - Un client trop lent (plus d'1 Mio en attente d'envoi) est fermé plutôt que de gonfler la mémoire.
 */
import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

export const TAILLE_MAX_WEBSOCKET = 64 * 1024;
export const FRAGMENTS_MAX_WEBSOCKET = 128;
const EN_ATTENTE_MAX = 1024 * 1024;
const BATTEMENT = 30_000;
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

export interface ClientWebsocket {
  /** Un identifiant propre à cette connexion. */
  readonly id: string;
  envoyer(texte: string): void;
  fermer(code?: number, raison?: string): void;
}

export interface EcouteWebsocket {
  message(texte: string): void;
  fin(): void;
}

/** Répond à une demande de WebSocket refusée (un statut HTTP ordinaire), puis coupe. */
export function refuserWebsocket(socket: Duplex, statut: number, message: string): void {
  const corps = JSON.stringify({ erreur: message });
  const raisons: Record<number, string> = { 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 426: 'Upgrade Required', 503: 'Service Unavailable' };
  socket.end(`HTTP/1.1 ${statut} ${raisons[statut] ?? 'Error'}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: ${Buffer.byteLength(corps)}\r\nConnection: close\r\n\r\n${corps}`);
}

/** La demande est-elle un vrai WebSocket (GET, Upgrade, version 13, clé de 16 octets) ? */
export function estDemandeWebsocket(req: IncomingMessage): boolean {
  const cle = String(req.headers['sec-websocket-key'] ?? '');
  return req.method === 'GET'
    && String(req.headers.upgrade ?? '').toLowerCase() === 'websocket'
    && String(req.headers.connection ?? '').toLowerCase().split(/\s*,\s*/).includes('upgrade')
    && req.headers['sec-websocket-version'] === '13'
    && /^[A-Za-z0-9+/]{22}==$/.test(cle);
}

/**
 * L'origine d'une demande venue d'un navigateur : la même que l'adresse demandée, ou une des origines permises.
 * Un client hors navigateur n'envoie pas d'« Origin » : il passe (il n'a pas les cookies d'une autre page).
 *
 * `derriereUnRelais` (HUMALIS_RELAIS) : un relais comme « entree » réécrit « Host » (l'adresse du service) ; l'adresse
 * que le visiteur a demandée arrive alors dans « X-Forwarded-Host », écrit par le relais le plus proche (la dernière
 * valeur). Sans cela, une page servie par le relais lui-même était refusée. Un navigateur ne peut pas écrire cet
 * en-tête : une page d'un autre site reste refusée.
 */
export function origineAcceptee(req: IncomingMessage, permises: readonly string[] = [], derriereUnRelais = false): boolean {
  const origine = req.headers.origin;
  if (origine === undefined) return true;
  if (permises.includes(origine)) return true;
  const transmis = derriereUnRelais ? String(req.headers['x-forwarded-host'] ?? '').split(',').at(-1)!.trim() : '';
  const protoTransmis = derriereUnRelais ? String(req.headers['x-forwarded-proto'] ?? '').split(',').at(-1)!.trim().toLowerCase() : '';
  const enHttps = protoTransmis === 'https' || Boolean((req.socket as { encrypted?: boolean } | undefined)?.encrypted);
  try {
    const { protocol, host } = new URL(origine);
    if (protocol !== 'http:' && protocol !== 'https:') return false;
    if (enHttps && protocol !== 'https:') return false;
    return host === req.headers.host || (transmis !== '' && host === transmis);
  } catch {
    return false;
  }
}

/**
 * Accepte la demande (« 101 Switching Protocols ») et lit les trames. `ecoute.message` reçoit chaque message texte ;
 * `ecoute.fin` est appelé une seule fois, quand la connexion est finie (fermée, coupée ou en faute).
 */
export function accepterWebsocket(req: IncomingMessage, socket: Duplex, tete: Buffer, ecoute: EcouteWebsocket): ClientWebsocket {
  const accepte = createHash('sha1').update(String(req.headers['sec-websocket-key']) + GUID).digest('base64');
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accepte}\r\n\r\n`);
  const decodeur = new TextDecoder('utf-8', { fatal: true });
  let tampon: Buffer = tete.length > 0 ? Buffer.from(tete) : Buffer.alloc(0);
  // Les morceaux reçus attendent ici que la trame en cours soit entière (« besoin » octets) : recopier tout le tampon à
  // chaque morceau coûtait au carré (une trame de 64 Kio envoyée octet par octet : 3 secondes du serveur).
  let enAttente: Buffer[] = [];
  let octetsEnAttente = 0;
  let besoin = 2;
  let morceaux: Buffer[] = [];
  let taille = 0;
  let fragments = 0;
  let enCours = false;
  let fini = false;
  let fermeEnvoye = false;
  let vivant = true;

  const trame = (code: number, donnees: Buffer): Buffer => {
    const longueur = donnees.length;
    const entete = longueur < 126 ? Buffer.from([0x80 | code, longueur]) : longueur < 65536 ? Buffer.from([0x80 | code, 126, longueur >> 8, longueur & 255]) : Buffer.concat([Buffer.from([0x80 | code, 127]), (() => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(longueur)); return b; })()]);
    return Buffer.concat([entete, donnees]);
  };
  const ecrire = (code: number, donnees: Buffer) => {
    if (fini || fermeEnvoye || socket.destroyed || socket.writableEnded) return;
    if (socket.writableLength > EN_ATTENTE_MAX) {
      terminer();
      return;
    }
    socket.write(trame(code, donnees));
  };
  const terminer = () => {
    if (fini) return;
    fini = true;
    clearInterval(battement);
    socket.destroy();
    ecoute.fin();
  };
  const fermer = (code = 1000, raison = '') => {
    if (fini || fermeEnvoye) return;
    // RFC 6455 §5.5 : une trame de contrôle fait 125 octets au plus (2 octets de code + 123 octets UTF-8 valides).
    let octetsRaison: Buffer = Buffer.from(raison, 'utf8');
    if (octetsRaison.length > 123) {
      let fin = 123;
      while (fin > 0 && (octetsRaison[fin]! & 0xc0) === 0x80) fin--;
      octetsRaison = octetsRaison.subarray(0, fin);
    }
    const corps = Buffer.allocUnsafe(2 + octetsRaison.length);
    corps.writeUInt16BE(code, 0);
    octetsRaison.copy(corps, 2);
    ecrire(0x8, corps);
    fermeEnvoye = true;
    tampon = Buffer.alloc(0);
    enAttente = [];
    octetsEnAttente = 0;
    morceaux = [];
    taille = 0;
    fragments = 0;
    enCours = false;
    socket.end();
    // L'autre côté ne répond pas à la fermeture : coupée au bout de 5 secondes.
    setTimeout(terminer, 5000).unref();
  };

  const lire = () => {
    while (!fini && !fermeEnvoye) {
      if (tampon.length < 2) {
        besoin = 2;
        return;
      }
      const premier = tampon[0]!;
      const second = tampon[1]!;
      const finale = (premier & 0x80) !== 0;
      const code = premier & 0x0f;
      const masque = (second & 0x80) !== 0;
      let longueur = second & 0x7f;
      let debut = 2;
      if ((premier & 0x70) !== 0) return fermer(1002, 'bits réservés');
      if (!masque) return fermer(1002, 'trame non masquée');
      if (longueur === 126) {
        if (tampon.length < 4) {
          besoin = 4;
          return;
        }
        longueur = tampon.readUInt16BE(2);
        debut = 4;
      } else if (longueur === 127) {
        if (tampon.length < 10) {
          besoin = 10;
          return;
        }
        const grande = tampon.readBigUInt64BE(2);
        if (grande > BigInt(TAILLE_MAX_WEBSOCKET)) return fermer(1009, 'message trop grand');
        longueur = Number(grande);
        debut = 10;
      }
      if (longueur > TAILLE_MAX_WEBSOCKET) return fermer(1009, 'message trop grand');
      if (tampon.length < debut + 4 + longueur) {
        besoin = debut + 4 + longueur;
        return;
      }
      const cle = tampon.subarray(debut, debut + 4);
      const donnees = Buffer.from(tampon.subarray(debut + 4, debut + 4 + longueur));
      for (let i = 0; i < donnees.length; i++) donnees[i]! ^= cle[i & 3]!;
      tampon = tampon.subarray(debut + 4 + longueur);
      if (code >= 0x8) {
        // Les trames de contrôle : courtes, jamais fragmentées.
        if (!finale || longueur > 125) return fermer(1002, 'trame de contrôle invalide');
        if (code === 0x8) {
          if (!fermeEnvoye) {
            ecrire(0x8, donnees.length >= 2 ? donnees.subarray(0, 2) : Buffer.alloc(0));
            fermeEnvoye = true;
          }
          socket.end();
          return terminer();
        }
        if (code === 0x9) ecrire(0xa, donnees);
        else if (code === 0xa) vivant = true;
        else return fermer(1002, 'code inconnu');
        continue;
      }
      if (code === 0x2) return fermer(1003, 'seuls les messages texte sont acceptés');
      if (code === 0x1) {
        if (enCours) return fermer(1002, 'message commencé avant la fin du précédent');
        enCours = true;
        morceaux = [];
        taille = 0;
        fragments = 1;
      } else if (code === 0x0) {
        if (!enCours) return fermer(1002, 'suite sans début');
        if (++fragments > FRAGMENTS_MAX_WEBSOCKET) return fermer(1009, 'trop de fragments');
      } else return fermer(1002, 'code inconnu');
      taille += donnees.length;
      if (taille > TAILLE_MAX_WEBSOCKET) return fermer(1009, 'message trop grand');
      if (donnees.length > 0) morceaux.push(donnees);
      if (!finale) continue;
      enCours = false;
      fragments = 0;
      let texte: string;
      try {
        texte = decodeur.decode(Buffer.concat(morceaux));
      } catch {
        return fermer(1007, 'texte UTF-8 invalide');
      }
      ecoute.message(texte);
    }
  };

  socket.on('data', (morceau: Buffer) => {
    if (fini || fermeEnvoye) {
      octetsEnAttente += morceau.length;
      if (octetsEnAttente > 256) terminer();
      return;
    }
    enAttente.push(morceau);
    octetsEnAttente += morceau.length;
    if (tampon.length + octetsEnAttente > TAILLE_MAX_WEBSOCKET + 14 + EN_ATTENTE_MAX) return terminer();
    if (tampon.length + octetsEnAttente < besoin) return;
    tampon = tampon.length === 0 && enAttente.length === 1 ? morceau : Buffer.concat([tampon, ...enAttente]);
    enAttente = [];
    octetsEnAttente = 0;
    lire();
  });
  socket.on('close', terminer);
  socket.on('error', terminer);
  socket.on('end', () => socket.end());
  const battement = setInterval(() => {
    if (!vivant) return terminer();
    vivant = false;
    ecrire(0x9, Buffer.alloc(0));
  }, BATTEMENT);
  battement.unref();
  // Ce qui est arrivé avec la demande (« tete ») est lu tout de suite.
  queueMicrotask(lire);

  return {
    id: randomUUID(),
    envoyer: (texte: string) => ecrire(0x1, Buffer.from(texte, 'utf8')),
    fermer,
  };
}
