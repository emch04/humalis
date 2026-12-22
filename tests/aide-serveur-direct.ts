// Un faux serveur de conversation en direct (protocole d'@astratra/live) : une WebSocket écrite à la main, sans paquet.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { Socket } from 'node:net';

export interface Conversation { url: string; protocole: string; entetes: Record<string, unknown>; recus: any[]; envoyer: (m: unknown) => void; fermer: (code: number) => void; couper: () => void; close?: number }
export interface ServeurDirect { port: number; conversations: Conversation[]; arreter: () => Promise<void> }

function trame(code: number, corps: Buffer): Buffer {
  const n = corps.length;
  const tete = n < 126 ? Buffer.from([0x80 | code, n]) : n < 65536 ? Buffer.from([0x80 | code, 126, n >> 8, n & 255]) : Buffer.alloc(10);
  if (n >= 65536) { tete[0] = 0x80 | code; tete[1] = 127; tete.writeBigUInt64BE(BigInt(n), 2); }
  return Buffer.concat([tete, corps]);
}

/** `accueil` : ce que le serveur fait dès l'ouverture (dire « ready », refuser, ne rien faire). */
export function serveurDirect(accueil: (c: Conversation) => void, port = 0): Promise<ServeurDirect> {
  const conversations: Conversation[] = [];
  const prises = new Set<Socket>();
  const serveur = createServer((_q, r) => { r.writeHead(426); r.end(); });
  serveur.on('upgrade', (requete, prise: Socket) => {
    prises.add(prise);
    prise.on('close', () => prises.delete(prise));
    prise.on('error', () => {});
    const protocole = String(requete.headers['sec-websocket-protocol'] ?? '');
    const accepte = createHash('sha1').update(`${requete.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64');
    prise.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accepte}\r\n${protocole ? `Sec-WebSocket-Protocol: ${protocole.split(',')[0]!.trim()}\r\n` : ''}\r\n`);
    const c: Conversation = {
      url: requete.url ?? '', protocole, entetes: requete.headers, recus: [],
      envoyer: (m) => { prise.write(trame(1, Buffer.from(typeof m === 'string' ? m : JSON.stringify(m)))); },
      fermer: (code) => { const b = Buffer.alloc(2); b.writeUInt16BE(code); prise.write(trame(8, b)); },
      couper: () => prise.destroy(),
    };
    conversations.push(c);
    let reste = Buffer.alloc(0);
    prise.on('data', (d: Buffer) => {
      reste = Buffer.concat([reste, d]);
      for (;;) {
        if (reste.length < 2) return;
        let n = reste[1]! & 127, place = 2;
        if (n === 126) { if (reste.length < 4) return; n = reste.readUInt16BE(2); place = 4; }
        else if (n === 127) { if (reste.length < 10) return; n = Number(reste.readBigUInt64BE(2)); place = 10; }
        if (reste.length < place + 4 + n) return;
        const cle = reste.subarray(place, place + 4), corps = Buffer.from(reste.subarray(place + 4, place + 4 + n));
        for (let i = 0; i < n; i++) corps[i]! ^= cle[i % 4]!;
        const code = reste[0]! & 15;
        reste = reste.subarray(place + 4 + n);
        if (code === 1) c.recus.push(JSON.parse(corps.toString('utf8')));
        else if (code === 9) prise.write(trame(10, corps));
        else if (code === 8) { c.close = n >= 2 ? corps.readUInt16BE(0) : 1005; prise.end(trame(8, corps)); }
      }
    });
    accueil(c);
  });
  return new Promise((ok) => serveur.listen(port, '127.0.0.1', () => ok({
    port: (serveur.address() as { port: number }).port, conversations,
    arreter: () => new Promise((fini) => { for (const p of prises) p.destroy(); serveur.close(() => fini()); }),
  })));
}

/** Un son pur, en PCM 16 bits à 24 kHz (base64). */
export function sonPur(secondes: number): string {
  const b = Buffer.alloc(Math.round(24000 * secondes) * 2);
  for (let i = 0; i < b.length / 2; i++) b.writeInt16LE(Math.round(9000 * Math.sin((2 * Math.PI * 440 * i) / 24000)), i * 2);
  return b.toString('base64');
}
