import { crc32, deflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { iconeWindows } from '../../src/cibles/windows/icone.js';

function blocPng(type: string, contenu: Buffer): Buffer {
  const out = Buffer.alloc(12 + contenu.length);
  out.writeUInt32BE(contenu.length, 0);
  out.write(type, 4, 'latin1');
  contenu.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
  return out;
}

function pngCrcValide(blocs: Buffer[]): Buffer {
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), ...blocs]);
}

describe('R400-Z3-6 — Décodeur PNG Windows icone.ts (CRC valides, IHDR court, dimensions géantes, bombe zlib)', () => {
  it('refuse proprement (undefined, jamais RangeError) un PNG à IHDR tronqué (< 13 octets)', () => {
    const pngIhdrCourt = pngCrcValide([
      blocPng('IHDR', Buffer.from([0, 0, 1, 0])), // seulement 4 octets
      blocPng('IDAT', deflateSync(Buffer.alloc(16))),
      blocPng('IEND', Buffer.alloc(0)),
    ]);
    // Doit retourner undefined (et non lever RangeError: Attempt to access memory outside buffer bounds)
    expect(() => iconeWindows('logo.png', pngIhdrCourt)).not.toThrow();
    expect(iconeWindows('logo.png', pngIhdrCourt)).toBeUndefined();
  });

  it('refuse proprement (undefined, jamais RangeError / OOM) un PNG aux dimensions démesurées', () => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(1_000_000, 0);
    ihdr.writeUInt32BE(1_000_000, 4);
    ihdr[8] = 8; ihdr[9] = 6;
    const pngGeant = pngCrcValide([
      blocPng('IHDR', ihdr),
      blocPng('IDAT', deflateSync(Buffer.alloc(16))),
      blocPng('IEND', Buffer.alloc(0)),
    ]);
    expect(() => iconeWindows('logo.png', pngGeant)).not.toThrow();
    expect(iconeWindows('logo.png', pngGeant)).toBeUndefined();
  });

  it('bloque une bombe zlib décompressant 64 Mo sous un IHDR 512×512 (valid CRC)', () => {
    // Un logo 512×512 RGBA n'a besoin que de 512 * (1 + 512*4) = 1 049 088 octets décompressés.
    // On lui fait décompresser 64 Mo de zéros via deflate (quelques dizaines de Ko compressés).
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(512, 0);
    ihdr.writeUInt32BE(512, 4);
    ihdr[8] = 8; ihdr[9] = 6;
    const idatBombe = deflateSync(Buffer.alloc(64 * 1024 * 1024), { level: 9 });
    const pngBombe = pngCrcValide([
      blocPng('IHDR', ihdr),
      blocPng('IDAT', idatBombe),
      blocPng('IEND', Buffer.alloc(0)),
    ]);
    const t0 = performance.now();
    const res = iconeWindows('logo.png', pngBombe);
    const ms = performance.now() - t0;
    expect(res).toBeUndefined();
    expect(ms).toBeLessThan(100);
  });

  it('rejette aussi un morceau PNG tronqué ou de longueur impossible', () => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(256, 0);
    ihdr.writeUInt32BE(256, 4);
    ihdr[8] = 8; ihdr[9] = 6;
    const fauxBloc = Buffer.alloc(16);
    fauxBloc.writeUInt32BE(0x7fffffff, 0);
    fauxBloc.write('IDAT', 4, 'latin1');
    const bad = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), blocPng('IHDR', ihdr), fauxBloc]);
    expect(() => iconeWindows('logo.png', bad)).not.toThrow();
    expect(iconeWindows('logo.png', bad)).toBeUndefined();

    // Contrôle positif : un PNG RGBA 512×512 valide reste réduit à 256×256 en .ico
    const ihdrOk = Buffer.alloc(13);
    ihdrOk.writeUInt32BE(512, 0);
    ihdrOk.writeUInt32BE(512, 4);
    ihdrOk[8] = 8; ihdrOk[9] = 6;
    const lignes = Buffer.alloc(512 * (1 + 512 * 4));
    const okPng = pngCrcValide([
      blocPng('IHDR', ihdrOk),
      blocPng('IDAT', deflateSync(lignes)),
      blocPng('IEND', Buffer.alloc(0)),
    ]);
    const ico = iconeWindows('logo.png', okPng);
    expect(ico).toBeDefined();
    expect(ico!.readUInt16LE(4)).toBe(1);
  });
});
