import { describe, expect, it } from 'vitest';
import { Duplex } from 'node:stream';
import type { IncomingMessage } from 'node:http';
import { accepterWebsocket, TAILLE_MAX_WEBSOCKET } from '../src/reseau/websocket.js';
import { hasard, muter } from './aide-fuzzing.js';

/**
 * Fuzzing court du côté serveur des WebSocket, écrit à la main (préparation de la revue de sécurité de la 4.0.0) : le
 * même fichier sert les salons de la machine et du serveur produit, ouvert à Internet. Un flux abîmé ne lève jamais
 * d'exception hors du gestionnaire (elle arrêterait le serveur), et un client lent ne coûte pas plus que ce qu'il envoie.
 */
const demande = { headers: { 'sec-websocket-key': 'dGhlIHNhbXBsZSBub25jZQ==' } } as unknown as IncomingMessage;
const fauxSocket = () => new Duplex({ read() {}, write(_morceau, _codage, suite) { suite(); } });

/** Une trame telle qu'un navigateur l'envoie : masquée. */
function trame(code: number, contenu: Buffer | string, finale = true): Buffer {
  const donnees = Buffer.from(contenu);
  const cle = Buffer.from([0x11, 0x22, 0x33, 0x44]);
  const n = donnees.length;
  const tete = n < 126 ? Buffer.from([(finale ? 0x80 : 0) | code, 0x80 | n])
    : n < 65536 ? Buffer.from([(finale ? 0x80 : 0) | code, 0x80 | 126, n >> 8, n & 255])
      : (() => {
          const b = Buffer.alloc(10);
          b[0] = (finale ? 0x80 : 0) | code;
          b[1] = 0x80 | 127;
          b.writeBigUInt64BE(BigInt(n), 2);
          return b;
        })();
  return Buffer.concat([tete, cle, Buffer.from(donnees.map((o, i) => o ^ cle[i & 3]!))]);
}

function ouvrir() {
  const socket = fauxSocket();
  const recus: string[] = [];
  let fin = false;
  accepterWebsocket(demande, socket, Buffer.alloc(0), { message: (texte) => recus.push(texte), fin: () => (fin = true) });
  return { socket, recus, fini: () => fin };
}

describe('le WebSocket des salons, face à un client hostile', () => {
  it('20 000 flux abîmés, coupés au hasard, ne lèvent jamais d’exception', () => {
    const exemple = new Uint8Array(Buffer.concat([trame(1, '{"a":1}'), trame(9, 'p'), trame(1, 'été', false), trame(0, ' et thé'), trame(8, Buffer.from([3, 232]))]));
    const tirer = hasard(21);
    for (let i = 0; i < 20_000; i++) {
      const { socket } = ouvrir();
      const entree = Buffer.from(muter(exemple, tirer));
      expect(() => {
        for (let p = 0; p < entree.length;) {
          const n = 1 + Math.floor(tirer() * 40);
          socket.emit('data', entree.subarray(p, p + n));
          p += n;
        }
      }).not.toThrow();
      socket.destroy();
    }
  }, 60_000);

  it('les messages arrivent entiers et dans l’ordre, quelle que soit la découpe du flux', () => {
    const messages = ['un', 'été '.repeat(5000), 'x'.repeat(TAILLE_MAX_WEBSOCKET - 1), 'fin'];
    const flux = Buffer.concat([trame(1, messages[0]!), trame(9, ''), trame(1, messages[1]!.slice(0, 7), false), trame(0, messages[1]!.slice(7)), trame(1, messages[2]!), trame(1, messages[3]!)]);
    const tirer = hasard(5);
    for (let essai = 0; essai < 20; essai++) {
      const { socket, recus } = ouvrir();
      for (let p = 0; p < flux.length;) {
        const n = 1 + Math.floor(tirer() * (essai % 2 ? 7 : 5000));
        socket.emit('data', flux.subarray(p, p + n));
        p += n;
      }
      expect(recus).toEqual(messages);
      socket.destroy();
    }
  });

  it('une trame de 64 Kio envoyée octet par octet ne coûte pas des secondes au serveur', () => {
    const { socket, recus } = ouvrir();
    const t = trame(1, 'x'.repeat(TAILLE_MAX_WEBSOCKET - 1));
    const debut = performance.now();
    for (let i = 0; i < t.length; i++) socket.emit('data', t.subarray(i, i + 1));
    expect(performance.now() - debut).toBeLessThan(500);
    expect(recus).toHaveLength(1);
    socket.destroy();
  });

  it('un message trop grand ou binaire ferme la connexion sans rien remettre', () => {
    const grand = ouvrir();
    grand.socket.emit('data', Buffer.concat([trame(1, 'a'.repeat(60_000), false), trame(0, 'b'.repeat(10_000)), trame(1, 'après la faute')]));
    expect(grand.recus).toEqual([]);
    const binaire = ouvrir();
    binaire.socket.emit('data', Buffer.concat([trame(2, Buffer.from([1, 2, 3])), trame(1, 'après')]));
    expect(binaire.recus).toEqual([]);
    grand.socket.destroy();
    binaire.socket.destroy();
  });
});
