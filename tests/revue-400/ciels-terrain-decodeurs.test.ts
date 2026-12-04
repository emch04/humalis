import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decoderImagePanoramique } from '../../src/ri/ciels.js';
import { lireHterr } from '../../src/ri/terrain.js';

function blocPng(type: string, contenu: Buffer): Uint8Array {
  const out = Buffer.alloc(12 + contenu.length);
  out.writeUInt32BE(contenu.length, 0);
  out.write(type, 4, 'latin1');
  contenu.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
  return out;
}

function pngCrcValide(blocs: Uint8Array[]): Uint8Array {
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), ...blocs]);
}

function jpegAvecHuffman(largeur: number, hauteur: number, octetsFlux: number): Uint8Array {
  // En-tête JPEG baseline valide avec table Huffman 1 bit (code 0 => DC=0 / EOB=0) et flux piégé court.
  const seg = (marqueur: number, payload: number[]) => {
    const l = payload.length + 2;
    return [0xff, marqueur, (l >> 8) & 0xff, l & 0xff, ...payload];
  };
  const dqt = seg(0xdb, [0x00, ...new Array<number>(64).fill(1)]);
  // DHT DC id=0 : 1 code de longueur 1 (symbole 0)
  const dhtDc = seg(0xc4, [0x00, 1, ...new Array<number>(15).fill(0), 0x00]);
  // DHT AC id=0 : 1 code de longueur 1 (symbole EOB 0x00)
  const dhtAc = seg(0xc4, [0x10, 1, ...new Array<number>(15).fill(0), 0x00]);
  const sof0 = seg(0xc0, [
    8,
    (hauteur >> 8) & 0xff, hauteur & 0xff,
    (largeur >> 8) & 0xff, largeur & 0xff,
    3,
    1, 0x11, 0,
    2, 0x11, 0,
    3, 0x11, 0,
  ]);
  const sos = seg(0xda, [3, 1, 0x00, 2, 0x00, 3, 0x00, 0x00, 0x3f, 0x00]);
  const entete = [0xff, 0xd8, ...dqt, ...dhtDc, ...dhtAc, ...sof0, ...sos];
  const out = new Uint8Array(entete.length + octetsFlux);
  out.set(entete, 0); // Le flux de zéros décode 1 bloc par 2 bits jusqu'à EOF
  return out;
}

describe('R400-Z3-8 — Décodeurs ciels (PNG/JPEG) et lecteur .hterr', () => {
  it('decoderPng refuse un filtre PNG inconnu (ex: 99) et un IHDR < 13 octets', () => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4);
    ihdr[8] = 8; ihdr[9] = 2; // RGB 8 bits
    // 2 lignes de 2 pixels RGB = 2 * (1 + 6) = 14 octets, filtre ligne 0 = 99
    const scan = Buffer.alloc(14);
    scan[0] = 99;
    const pngFiltre = pngCrcValide([
      blocPng('IHDR', ihdr),
      blocPng('IDAT', deflateSync(scan)),
      blocPng('IEND', Buffer.alloc(0)),
    ]);
    expect(() => decoderImagePanoramique('filtre.png', pngFiltre)).toThrow(/filtre/i);

    const pngIhdrCourt = pngCrcValide([
      blocPng('IHDR', Buffer.from([0, 0, 0, 2])),
      blocPng('IDAT', deflateSync(Buffer.alloc(16))),
      blocPng('IEND', Buffer.alloc(0)),
    ]);
    expect(() => decoderImagePanoramique('court.png', pngIhdrCourt)).toThrow(/IHDR|invalide/i);
  });

  it('decoderJpeg refuse immédiatement (sans allouer 100 Mo ni exécuter 100k IDCT) un JPEG Huffman 1-bit sous-dimensionné', () => {
    // 4096×2048 avec 3 composantes nécessite 393 216 blocs (au moins 98 304 octets).
    // Avec 48 Ko de zéros, l'ancien décodeur alloue ~100 Mo et exécute ~196k idct8x8 (~1-3 s) avant EOF.
    const piege = jpegAvecHuffman(4096, 2048, 48_000);
    const t0 = performance.now();
    expect(() => decoderImagePanoramique('piege.jpg', piege)).toThrow(/tronquée|insuffisantes|invalide/i);
    const ms = performance.now() - t0;
    expect(ms, `temps=${ms.toFixed(1)}ms`).toBeLessThan(30);
  });

  it('decoderJpeg refuse un marqueur de longueur invalide (< 2) sans boucler ni lire faux', () => {
    const bad = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x00, 0xff, 0xd9]);
    expect(() => decoderImagePanoramique('len0.jpg', bad)).toThrow(/marqueur|invalide|incomplète/i);
  });

  it('lireHterr refuse un .hterr aux dimensions nulles ou dont hauteurs/normales ne couvrent pas colonnes×lignes', () => {
    const enc = new TextEncoder();
    const mk = (json: unknown, bodyLen = 32) => {
      let txt = JSON.stringify(json);
      while (enc.encode(txt).length % 4 !== 0) txt += ' ';
      const jb = enc.encode(txt);
      const out = new Uint8Array(12 + jb.length + bodyLen);
      out.set([0x48, 0x54, 0x45, 0x52], 0);
      const v = new DataView(out.buffer);
      v.setUint32(4, 1, true);
      v.setUint32(8, jb.length, true);
      out.set(jb, 12);
      return out;
    };
    const dimsNulles = mk({
      colonnes: 0, lignes: 0, profondeurSource: 8, largeurDefaut: 10, profondeurDefaut: 10,
      hauteurDefaut: 5, origineDefaut: [0, 0, 0], tailleTuile: 16, hauteurs: [0, 0], normales: [0, 0],
    });
    expect(() => lireHterr(dimsNulles, 'nul.hterr')).toThrow(/dimensions|invalide/i);

    const normCourtes = mk({
      colonnes: 4, lignes: 4, profondeurSource: 8, largeurDefaut: 10, profondeurDefaut: 10,
      hauteurDefaut: 5, origineDefaut: [0, 0, 0], tailleTuile: 16, hauteurs: [0, 1], normales: [0, 1],
    }, 64);
    expect(() => lireHterr(normCourtes, 'court.hterr')).toThrow(/hauteurs|normales|grille/i);

    // Contrôles positifs : PNG 2×2 valide, JPEG 8×8 valide et .hterr 2×2 valide restent lus
    const ihdrOk = Buffer.alloc(13);
    ihdrOk.writeUInt32BE(2, 0); ihdrOk.writeUInt32BE(2, 4);
    ihdrOk[8] = 8; ihdrOk[9] = 2;
    const pngOk = pngCrcValide([
      blocPng('IHDR', ihdrOk),
      blocPng('IDAT', deflateSync(Buffer.alloc(2 * (1 + 6)))),
      blocPng('IEND', Buffer.alloc(0)),
    ]);
    expect(decoderImagePanoramique('ok.png', pngOk).largeur).toBe(2);

    const jpgOk = jpegAvecHuffman(8, 8, 8);
    expect(decoderImagePanoramique('ok.jpg', jpgOk).largeur).toBe(8);

    const jpgGeant = jpegAvecHuffman(16384, 8192, 1024);
    expect(() => decoderImagePanoramique('geant.jpg', jpgGeant)).toThrow(/tronquée/i);

    const hterrOk = mk({
      colonnes: 2, lignes: 2, profondeurSource: 8, largeurDefaut: 10, profondeurDefaut: 10,
      hauteurDefaut: 5, origineDefaut: [0, 0, 0], tailleTuile: 16, hauteurs: [0, 4], normales: [16, 12],
    }, 64);
    expect(lireHterr(hterrOk, 'ok.hterr').colonnes).toBe(2);
  });
});
