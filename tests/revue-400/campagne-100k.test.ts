import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import * as zlib from 'node:zlib';
import { fuzzer, hasard, resumerDefauts } from '../aide-fuzzing.js';
import { lireCube } from '../../src/ri/etalonnages.js';
import { decoderImagePanoramique } from '../../src/ri/ciels.js';
import { convertirHscene, lireHscene } from '../../src/ri/hscene.js';
import { convertirModele } from '../../src/ri/modeles.js';
import { convertirTerrain, decoderPngGris, lireHterr } from '../../src/ri/terrain.js';
import { lireCarteTuiles } from '../../src/ri/tuiles.js';
import { creerKtx2FacticeBasisu, creerKtx2Rgba8, dimensionsKtx2, lireEnteteKtx2 } from '../../src/medias/ktx2.js';
import { dimensionsImage } from '../../src/medias/entetes-image.js';
import { iconeWindows } from '../../src/cibles/windows/icone.js';
import { XML_JS } from '../../src/cibles/commun/xml-js.js';
import { LIMITES_ZIP, lireRepertoireZip, nomZip, refusZip, verifierDonneesZip } from '../../src/cibles/commun/archives-lecture.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

function blocPng(type: string, contenu: Buffer): Uint8Array {
  const out = Buffer.alloc(12 + contenu.length);
  out.writeUInt32BE(contenu.length, 0);
  out.write(type, 4, 'latin1');
  contenu.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + contenu.length)) >>> 0, 8 + contenu.length);
  return out;
}

function pngCrcValide(largeur: number, hauteur: number, couleur: number, prof: number, brut: Buffer): Uint8Array {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largeur, 0);
  ihdr.writeUInt32BE(hauteur, 4);
  ihdr[8] = prof; ihdr[9] = couleur;
  const plte = couleur === 3 ? [blocPng('PLTE', Buffer.from([255, 0, 0, 0, 255, 0]))] : [];
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), blocPng('IHDR', ihdr), ...plte, blocPng('IDAT', deflateSync(brut)), blocPng('IEND', Buffer.alloc(0))]);
}

function construireZipOctets(nom: string, contenu: Uint8Array): Uint8Array {
  const nomB = enc.encode(nom);
  const c = crc32(contenu) >>> 0;
  const local = Buffer.alloc(30 + nomB.length + contenu.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt32LE(c, 14);
  local.writeUInt32LE(contenu.length, 18);
  local.writeUInt32LE(contenu.length, 22);
  local.writeUInt16LE(nomB.length, 26);
  Buffer.from(nomB).copy(local, 30);
  Buffer.from(contenu).copy(local, 30 + nomB.length);
  const cd = Buffer.alloc(46 + nomB.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6);
  cd.writeUInt32LE(c, 16);
  cd.writeUInt32LE(contenu.length, 20); cd.writeUInt32LE(contenu.length, 24);
  cd.writeUInt16LE(nomB.length, 28);
  Buffer.from(nomB).copy(cd, 46);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8); eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(local.length, 16);
  return new Uint8Array(Buffer.concat([local, cd, eocd]));
}

// Exemples compacts pour tenir 100 000 tours par lecteur rapidement tout en couvrant chaque format.
const glbExemple = new Uint8Array(readFileSync(join('exemples/jeux', 'chemins/balise.glb')));
const pngGrisExemple = pngCrcValide(4, 4, 0, 8, Buffer.alloc(4 * 5));
const pngRgba256Exemple = pngCrcValide(256, 256, 6, 8, Buffer.alloc(256 * (1 + 256 * 4)));
const pngRgbExemple = pngCrcValide(4, 4, 2, 8, Buffer.alloc(4 * (1 + 12)));
const hterrExemple = convertirTerrain('g.png', () => pngGrisExemple).octets;
const ktx2Exemples = [creerKtx2Rgba8(2, 2, new Uint8Array(16)), creerKtx2FacticeBasisu(4, 4, 'etc1s')];
const sourceHscene = readFileSync('exemples/jeux/village/bois.hscene', 'utf8');
const hsceneExemple = convertirHscene('bois.hscene', sourceHscene).octets;
const hdrExemple = Uint8Array.from([...enc.encode('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 2\n'), 128, 64, 32, 129, 1, 2, 3, 128, 9, 9, 9, 130, 200, 100, 50, 127]);
const jpegExemple = (() => {
  const seg = (m: number, d: number[]) => [0xff, m, (d.length + 2) >> 8, (d.length + 2) & 255, ...d];
  const comptes = (n: number[]) => [...n, ...new Array(16 - n.length).fill(0)];
  return Uint8Array.from([
    0xff, 0xd8,
    ...seg(0xdb, [0, ...new Array(64).fill(1)]),
    ...seg(0xc0, [8, 0, 8, 0, 8, 1, 1, 0x11, 0]),
    ...seg(0xc4, [0x00, ...comptes([1]), 0]),
    ...seg(0xc4, [0x10, ...comptes([1]), 0]),
    ...seg(0xda, [1, 1, 0x00, 0, 63, 0]),
    0x00, 0xff, 0xd9,
  ]);
})();
const cubeExemple = new Uint8Array(readFileSync('exemples/jeux/cinema/soir-dore.cube'));
const tmjExemple = enc.encode(JSON.stringify({
  type: 'map', orientation: 'orthogonal', infinite: false, width: 2, height: 2, tilewidth: 16, tileheight: 16,
  layers: [{ type: 'tilelayer', name: 'sol', data: [1, 0, 0, 1] }],
  tilesets: [{ firstgid: 1, columns: 1, tilecount: 1, tilewidth: 16, tileheight: 16, image: 'tuiles.png' }],
}));
const xmlExemple = enc.encode('<?xml version="1.0" encoding="UTF-8"?><racine a="1" b="&amp;"><fils>texte<![CDATA[c]]></fils></racine>');
const zipExemple = construireZipOctets('notes.txt', enc.encode('bonjour humalis'));

const lireXmlJs = new Function(`${XML_JS}\nreturn (s) => lireXmlHumalis(s, 1);`)() as (s: string) => unknown;

function verifierZipEnMemoire(octets: Uint8Array): void {
  if (octets.byteLength < 22) throw new Error('archive zip invalide');
  const gen = lireRepertoireZip(octets.byteLength, LIMITES_ZIP);
  let etat = gen.next();
  while (!etat.done) {
    const [debut, longueur] = etat.value;
    if (debut < 0 || longueur < 0 || debut + longueur > octets.byteLength) throw new Error('plage zip hors limites');
    etat = gen.next(Buffer.from(octets.subarray(debut, debut + longueur)));
  }
  const rep = etat.value;
  for (const e of rep.entrees) {
    if (e.tailleCompressee === 0) continue;
    if (e.deplacement < 0 || e.deplacement + 30 > octets.byteLength) throw new Error('entree zip hors limites');
    const loc = octets.subarray(e.deplacement, Math.min(octets.byteLength, e.deplacement + 30 + e.tailleNom + 64));
    const debutDonnees = e.deplacement + 30 + e.tailleNom + (loc.length >= 30 ? (loc[28]! | (loc[29]! << 8)) : 0);
    if (debutDonnees + e.tailleCompressee > octets.byteLength) throw new Error('donnees zip hors limites');
    const brutComp = octets.subarray(debutDonnees, debutDonnees + e.tailleCompressee);
    const decomp = e.methode === 0 ? Buffer.from(brutComp) : zlib.inflateRawSync(brutComp, { maxOutputLength: LIMITES_ZIP.parEntree });
    verifierDonneesZip(e, decomp);
  }
}

const CAMPAGNES_100K: [string, (o: Uint8Array) => unknown, Uint8Array[], number][] = [
  ['un modèle .glb (100k)', (o) => convertirModele('m.glb', (c) => (c === 'm.glb' ? o : undefined)), [glbExemple], 100_000],
  ['une image d’altitudes PNG (100k)', (o) => decoderPngGris(o, 't.png'), [pngGrisExemple], 100_000],
  ['un terrain .hterr (100k)', (o) => lireHterr(o, 't.hterr'), [hterrExemple], 100_000],
  ['l’en-tête d’une texture KTX2 (100k)', (o) => lireEnteteKtx2(o, 't.ktx2'), ktx2Exemples, 100_000],
  ['les dimensions d’une texture KTX2 (100k)', (o) => dimensionsKtx2(o), ktx2Exemples, 100_000],
  ['les dimensions d’une image (100k)', (o) => dimensionsImage(o), [pngGrisExemple, jpegExemple, ktx2Exemples[0]!], 100_000],
  ['l’icône Windows (100k)', (o) => iconeWindows('i.png', Buffer.from(o)), [pngGrisExemple, pngRgba256Exemple], 100_000],
  ['un panorama PNG (100k)', (o) => decoderImagePanoramique('c.png', o), [pngGrisExemple, pngRgbExemple], 100_000],
  ['un panorama JPEG (100k)', (o) => decoderImagePanoramique('c.jpg', o), [jpegExemple], 100_000],
  ['un panorama HDR (100k)', (o) => decoderImagePanoramique('c.hdr', o), [hdrExemple], 100_000],
  ['une table .cube (100k)', (o) => lireCube(dec.decode(o), 'c.cube'), [cubeExemple], 100_000],
  ['un morceau .hscene converti (100k)', (o) => lireHscene(o, 'b.hscene'), [hsceneExemple], 100_000],
  ['un morceau .hscene écrit (100k)', (o) => convertirHscene('b.hscene', dec.decode(o)), [enc.encode(sourceHscene)], 100_000],
  ['une carte Tiled .tmj (100k)', (o) => lireCarteTuiles('n.tmj', () => dec.decode(o)), [tmjExemple], 100_000],
  ['XML JS commun (100k)', (o) => lireXmlJs(dec.decode(o)), [xmlExemple], 100_000],
  ['répertoire et lecture ZIP JS (100k)', (o) => verifierZipEnMemoire(o), [zipExemple], 100_000],
];

describe('Campagnes de fuzzing intensif (100 000 entrées par lecteur)', () => {
  it.each(CAMPAGNES_100K)('%s', async (nom, lire, exemples, nombre) => {
    const bilan = await fuzzer(lire, exemples, { nombre, graine: 20261204, msParEntree: 300 });
    expect(bilan.defauts, `${nom} : ${bilan.defauts.length} défaut(s)\n${resumerDefauts(bilan)}`).toEqual([]);
  }, 300_000); // près d’une minute seul ; plus du double quand toute la suite tourne en même temps

  it('fichiers structurés : PNG CRC valides, glTF JSON incohérents, JPEG Huffman choisis', () => {
    const t = hasard(999);
    const ent = (m: number) => Math.floor(t() * m);

    // 1. 2 000 PNG aux CRC valides avec paramètres extrêmes ou incohérents
    for (let i = 0; i < 2000; i++) {
      const w = [0, 1, 2, 4, 256, 4096, 16384, 65535][ent(8)]!;
      const h = [0, 1, 2, 4, 256, 4096, 16384, 65535][ent(8)]!;
      const col = [0, 2, 3, 4, 6, 99][ent(6)]!;
      const prof = [1, 4, 8, 16, 32][ent(5)]!;
      const filtre = [0, 1, 2, 3, 4, 5, 99][ent(7)]!;
      const brut = Buffer.alloc(1 + Math.min(256, w * 4));
      brut[0] = filtre;
      const png = pngCrcValide(w, h, col, prof, brut);
      for (const fn of [() => decoderImagePanoramique('p.png', png), () => decoderPngGris(png, 'p.png'), () => iconeWindows('p.png', Buffer.from(png))]) {
        try { fn(); } catch (e) {
          expect(e).toBeInstanceOf(Error);
          expect(e).not.toBeInstanceOf(RangeError);
          expect(e).not.toBeInstanceOf(TypeError);
        }
      }
    }

    // 2. 2 000 glTF JSON valides mais sémantiquement incohérents
    const valeurs = [null, undefined, -1, 0, 1, 3, 999999, 'x', [], {}, [0, 1], [true]];
    for (let i = 0; i < 2000; i++) {
      const v = () => valeurs[ent(valeurs.length)];
      const gltf = {
        asset: { version: '2.0' },
        buffers: [{ uri: 'data:application/octet-stream;base64,AAAA', byteLength: 3 }],
        bufferViews: [{ buffer: ent(3), byteOffset: v(), byteLength: v(), byteStride: v() }],
        accessors: [{ bufferView: t() < 0.3 ? undefined : ent(3), componentType: [5120, 5121, 5123, 5125, 5126, 999][ent(6)], count: v(), type: ['SCALAR', 'VEC2', 'VEC3', 'VEC4', 'BAD'][ent(5)] }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: v(), TEXCOORD_0: v(), COLOR_0: v(), JOINTS_0: v(), WEIGHTS_0: v() }, indices: v() }] }],
        images: [{ bufferView: v(), mimeType: v() }],
        nodes: [{ children: [v()], mesh: v(), skin: v() }],
        skins: [{ joints: [v()], inverseBindMatrices: v() }],
        animations: [{ samplers: [{ input: v(), output: v(), interpolation: ['LINEAR', 'STEP', 'CUBICSPLINE'][ent(3)] }], channels: [{ sampler: 0, target: { node: v(), path: ['translation', 'rotation', 'scale'][ent(3)] } }] }],
        scenes: [{ nodes: [v()] }],
      };
      try {
        convertirModele('s.gltf', () => enc.encode(JSON.stringify(gltf)), { feuillage: i % 2 === 0 });
      } catch (e) {
        expect(e).toBeInstanceOf(Error);
        expect(e).not.toBeInstanceOf(TypeError);
        expect(e).not.toBeInstanceOf(RangeError);
      }
    }

    // 3. 2 000 JPEG aux tables Huffman et facteurs d'échantillonnage choisis
    for (let i = 0; i < 2000; i++) {
      const seg = (m: number, d: number[]) => [0xff, m, (d.length + 2) >> 8, (d.length + 2) & 255, ...d];
      const w = [0, 8, 64, 16384, 30000][ent(5)]!;
      const h = [0, 8, 64, 8192, 30000][ent(5)]!;
      const e0 = [0x00, 0x11, 0x22, 0x31, 0x44, 0xff][ent(6)]!;
      const c16 = Array.from({ length: 16 }, () => ent(4));
      const sum = c16.reduce((a, b) => a + b, 0);
      const jpeg = Uint8Array.from([
        0xff, 0xd8,
        ...seg(0xdb, [ent(4), ...new Array(64).fill(1)]),
        ...seg(0xc0, [8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, e0, 0]),
        ...seg(0xc4, [0x00, ...c16, ...new Array(sum).fill(ent(12))]),
        ...seg(0xc4, [0x10, ...c16, ...new Array(sum).fill(0)]),
        ...seg(0xda, [1, 1, ent(4), 0, 63, 0]),
        ent(256), ent(256), 0xff, 0xd9,
      ]);
      try {
        decoderImagePanoramique('h.jpg', jpeg);
      } catch (e) {
        expect(e).toBeInstanceOf(Error);
        expect(e).not.toBeInstanceOf(TypeError);
        expect(e).not.toBeInstanceOf(RangeError);
      }
    }
  }, 60_000);
});
