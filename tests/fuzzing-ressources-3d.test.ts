import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { lireCube } from '../src/ri/etalonnages.js';
import { decoderImagePanoramique } from '../src/ri/ciels.js';
import { convertirHscene, lireHscene } from '../src/ri/hscene.js';
import { convertirModele } from '../src/ri/modeles.js';
import { convertirTerrain, decoderPngGris, lireHterr } from '../src/ri/terrain.js';
import { creerKtx2FacticeBasisu, creerKtx2Rgba8, dimensionsKtx2, lireEnteteKtx2 } from '../src/medias/ktx2.js';
import { dimensionsImage } from '../src/medias/entetes-image.js';
import { iconeWindows } from '../src/cibles/windows/icone.js';
import { fuzzer, resumerDefauts } from './aide-fuzzing.js';

/**
 * Fuzzing court des lecteurs de ressources des jeux, écrits à la main (préparation de la revue de sécurité de la 4.0.0) :
 * modèles glTF et .glb, images d'altitudes PNG, KTX2, panoramas PNG, JPEG et HDR, tables .cube, morceaux .hscene,
 * terrains .hterr. Ces fichiers arrivent souvent d'un pack téléchargé : un fichier abîmé ou hostile est refusé en
 * français, vite, sans erreur interne, sans boucle sans fin ni allocation démesurée.
 */
const exemple = (chemin: string) => new Uint8Array(readFileSync(join('exemples/jeux', chemin)));
const texte = new TextDecoder();
const encodeur = new TextEncoder();

const glb = [exemple('village/sapin.glb'), exemple('chemins/balise.glb')];
const png = [exemple('chemins/colline.png'), exemple('chemins/roche.png')];
const hterr = convertirTerrain('colline.png', () => exemple('chemins/colline.png')).octets;
const ktx2 = [creerKtx2Rgba8(2, 2, new Uint8Array(16)), creerKtx2FacticeBasisu(4, 4, 'etc1s'), creerKtx2FacticeBasisu(4, 4, 'uastc')];
const sourceHscene = readFileSync('exemples/jeux/village/bois.hscene', 'utf8');
const hscene = convertirHscene('bois.hscene', sourceHscene).octets;
const enteteHdr = encodeur.encode('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y 2 +X 2\n');
const hdr = Uint8Array.from([...enteteHdr, 128, 64, 32, 129, 1, 2, 3, 128, 9, 9, 9, 130, 200, 100, 50, 127]);

/**
 * Un JPEG de base sans aucune donnée d'image : ses tables de Huffman font du bit 0 un symbole valide (différence nulle,
 * fin de bloc). « echantillonnage » est l'octet des facteurs horizontal et vertical de la composante.
 */
function jpegSansDonnees(largeur: number, hauteur: number, echantillonnage = 0x11): Uint8Array {
  const segment = (marqueur: number, d: number[]) => [0xff, marqueur, (d.length + 2) >> 8, (d.length + 2) & 255, ...d];
  const comptes = (n: number[]) => [...n, ...new Array(16 - n.length).fill(0)];
  return Uint8Array.from([
    0xff, 0xd8,
    ...segment(0xdb, [0, ...new Array(64).fill(1)]),
    ...segment(0xc0, [8, hauteur >> 8, hauteur & 255, largeur >> 8, largeur & 255, 1, 1, echantillonnage, 0]),
    ...segment(0xc4, [0x00, ...comptes([1]), 0]),
    ...segment(0xc4, [0x10, ...comptes([1]), 0]),
    ...segment(0xda, [1, 1, 0x00, 0, 63, 0]),
  ]);
}
const jpeg = jpegSansDonnees(16, 16).slice();
// Une vraie petite image JPEG (16 × 16, un bloc par composante) : les données d'un bloc nul, puis la fin.
const jpegValide = Uint8Array.from([...jpegSansDonnees(8, 8), 0x00, 0xff, 0xd9]);

/** Un PNG en niveaux de gris de taille annoncée, dont les données brutes (filtre compris) sont données. */
function png16Gris(largeur: number, hauteur: number, brut: Uint8Array, typeCouleur = 0, profondeur = 16): Uint8Array {
  const crc = (b: Uint8Array) => {
    let c = 0xffffffff;
    for (const x of b) {
      c ^= x;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const bloc = (nom: string, d: Uint8Array) => {
    const o = new Uint8Array(12 + d.length);
    const v = new DataView(o.buffer);
    v.setUint32(0, d.length);
    for (let i = 0; i < 4; i++) o[4 + i] = nom.charCodeAt(i);
    o.set(d, 8);
    v.setUint32(8 + d.length, crc(o.subarray(4, 8 + d.length)));
    return o;
  };
  const ihdr = new Uint8Array(13);
  new DataView(ihdr.buffer).setUint32(0, largeur);
  new DataView(ihdr.buffer).setUint32(4, hauteur);
  ihdr[8] = profondeur;
  ihdr[9] = typeCouleur;
  const morceaux = [Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), bloc('IHDR', ihdr), bloc('IDAT', deflateSync(brut, { level: 9 })), bloc('IEND', new Uint8Array())];
  return Uint8Array.from(morceaux.flatMap((m) => [...m]));
}

const CAMPAGNES: [nom: string, lire: (octets: Uint8Array) => unknown, exemples: Uint8Array[], nombre: number][] = [
  ['un modèle .glb', (o) => convertirModele('m.glb', (c) => (c === 'm.glb' ? o : undefined)), glb, 1500],
  ['une image d’altitudes PNG', (o) => decoderPngGris(o, 't.png'), png, 600],
  ['un terrain .hterr', (o) => lireHterr(o, 't.hterr'), [hterr], 1500],
  ['l’en-tête d’une texture KTX2', (o) => lireEnteteKtx2(o, 't.ktx2'), ktx2, 1500],
  ['les dimensions d’une texture KTX2', (o) => dimensionsKtx2(o), ktx2, 1000],
  ['les dimensions d’une image', (o) => dimensionsImage(o), [...png, jpegValide], 1000],
  ['l’icône Windows', (o) => iconeWindows('i.png', Buffer.from(o)), png, 600],
  ['un panorama PNG', (o) => decoderImagePanoramique('c.png', o), png, 400],
  ['un panorama JPEG', (o) => decoderImagePanoramique('c.jpg', o), [jpeg, jpegValide], 1500],
  ['un panorama HDR', (o) => decoderImagePanoramique('c.hdr', o), [hdr], 1500],
  ['une table .cube', (o) => lireCube(texte.decode(o), 'c.cube'), [exemple('cinema/soir-dore.cube')], 200],
  ['un morceau .hscene converti', (o) => lireHscene(o, 'b.hscene'), [hscene], 1500],
  ['un morceau .hscene écrit', (o) => convertirHscene('b.hscene', texte.decode(o)), [encodeur.encode(sourceHscene)], 300],
];

describe('les lecteurs de ressources des jeux, face à des fichiers abîmés', () => {
  it.each(CAMPAGNES)('%s', async (_nom, lire, exemples, nombre) => {
    const bilan = await fuzzer(lire, exemples, { nombre, graine: 9, msParEntree: 500 });
    expect(resumerDefauts(bilan)).toBe('');
  }, 120_000);
});

describe('des ressources hostiles, fabriquées pour faire tomber le compilateur', () => {
  const issue = (faire: () => unknown) => {
    const debut = performance.now();
    try {
      faire();
      return { message: 'accepté', ms: performance.now() - debut };
    } catch (e) {
      expect(e).toBeInstanceOf(Error);
      expect(e).not.toBeInstanceOf(RangeError);
      return { message: (e as Error).message, ms: performance.now() - debut };
    }
  };

  it('un JPEG dont un facteur d’échantillonnage vaut 0 (la conversion bouclait sans fin)', () => {
    const { message, ms } = issue(() => decoderImagePanoramique('z.jpg', jpegSansDonnees(64, 64, 0x01)));
    expect(message).toMatch(/échantillonnage/);
    expect(ms).toBeLessThan(500);
  });

  it('un JPEG de 140 octets sans données qui annonce 4096 × 2048 pixels', () => {
    const { message, ms } = issue(() => decoderImagePanoramique('v.jpg', jpegSansDonnees(4096, 2048)));
    expect(message).toMatch(/tronquée/);
    expect(ms).toBeLessThan(500);
  });

  it('un JPEG qui annonce 65 535 × 65 535 pixels', () => {
    expect(issue(() => decoderImagePanoramique('g.jpg', jpegSansDonnees(65535, 65535))).message).toMatch(/16384/);
  });

  it('une petite image JPEG valide reste lue', () => {
    expect(issue(() => decoderImagePanoramique('p.jpg', jpegValide)).message).toBe('accepté');
  });

  it.each([
    ['une image d’altitudes', (o: Uint8Array) => decoderPngGris(o, 'b.png')],
    ['un panorama', (o: Uint8Array) => decoderImagePanoramique('b.png', o)],
  ])('une bombe de décompression PNG (64 Mo de zéros pour une image de 1 Mo) : %s', (_nom, lire) => {
    const bombe = png16Gris(1024, 1024, new Uint8Array(64 * 1024 * 1024), 0, 8);
    const { message, ms } = issue(() => lire(bombe));
    expect(message).toMatch(/dépassent/);
    expect(ms).toBeLessThan(1500);
  });

  it('un panorama PNG qui annonce 200 000 × 200 000 pixels', () => {
    expect(issue(() => decoderImagePanoramique('g.png', png16Gris(200_000, 200_000, new Uint8Array(1024), 6, 16))).message).toMatch(/16384/);
  });

  it('un panorama PNG aux données compressées abîmées', () => {
    const abime = png16Gris(4, 4, new Uint8Array(4 * 9));
    abime[abime.length - 20] ^= 0xff;
    expect(issue(() => decoderImagePanoramique('a.png', abime)).message).toMatch(/corrompues|tronquées|dépassent/);
  });

  it('une ligne .cube de 200 000 « # » suivie d’un retour chariot seul', () => {
    const { ms } = issue(() => lireCube('#'.repeat(200_000) + '\rx\nLUT_3D_SIZE 2\n', 'c.cube'));
    expect(ms).toBeLessThan(500);
  });

  it.each([
    ['1 000 positions dans un tampon de 4 octets', 1000, 'VEC3'],
    ['2³¹ matrices', 2 ** 31, 'MAT4'],
    ['un nombre d’éléments négatif', -1, 'VEC3'],
    ['un nombre d’éléments non entier', 1.5, 'VEC3'],
  ])('un accesseur glTF qui ment : %s', (_nom, count, type) => {
    const gltf = {
      asset: { version: '2.0' },
      buffers: [{ uri: 'data:application/octet-stream;base64,AAAAAA==', byteLength: 4 }],
      bufferViews: [{ buffer: 0, byteLength: 4 }],
      accessors: [{ bufferView: 0, componentType: 5126, count, type }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      nodes: [{ mesh: 0 }],
      scenes: [{ nodes: [0] }],
    };
    const { message, ms } = issue(() => convertirModele('m.gltf', () => encodeur.encode(JSON.stringify(gltf))));
    expect(message).toMatch(/accesseur/);
    expect(ms).toBeLessThan(500);
  });

  /** Un triangle (3 sommets) et ce qu'on veut y ajouter : des tampons en base 64, des accesseurs, une primitive. */
  function triangle(primitive: Record<string, unknown>, accesseurs: Record<string, unknown>[], octets: number[], skins?: unknown[]) {
    const tampon = Buffer.from(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
    const suite = Buffer.from(Uint32Array.from(octets).buffer);
    const tout = Buffer.concat([tampon, suite]);
    return {
      asset: { version: '2.0' },
      buffers: [{ uri: `data:application/octet-stream;base64,${tout.toString('base64')}`, byteLength: tout.length }],
      bufferViews: [{ buffer: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: suite.length }],
      accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }, ...accesseurs],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, ...primitive }] }],
      nodes: [{ mesh: 0 }],
      scenes: [{ nodes: [0] }],
      ...(skins ? { skins } : {}),
    };
  }
  it.each([
    ['un indice de triangle au-delà des sommets (le moteur physique natif lisait hors de son tableau)', triangle({ indices: 1 }, [{ bufferView: 1, componentType: 5125, count: 3, type: 'SCALAR' }], [0, 1, 0xffffffff]), /indice|sommets/],
    ['des indices qui ne font pas des triangles entiers', triangle({ indices: 1 }, [{ bufferView: 1, componentType: 5125, count: 2, type: 'SCALAR' }], [0, 1]), /triangles/],
    ['des coordonnées de texture moins nombreuses que les sommets', triangle({ attributes: { POSITION: 0, TEXCOORD_0: 1 } }, [{ bufferView: 1, componentType: 5126, count: 1, type: 'VEC2' }], [0, 0]), /sommets/],
    ['des normales moins nombreuses que les sommets', triangle({ attributes: { POSITION: 0, NORMAL: 1 } }, [{ bufferView: 1, componentType: 5126, count: 1, type: 'VEC3' }], [0, 0, 0]), /sommets/],
    ['une articulation au-delà des os de la peau', triangle({ attributes: { POSITION: 0, JOINTS_0: 1, WEIGHTS_0: 2 } }, [
      { bufferView: 1, componentType: 5121, count: 3, type: 'VEC4' },
      { bufferView: 1, componentType: 5121, count: 3, type: 'VEC4', normalized: true },
    ], [0x000000c8, 0, 0], [{ joints: [0] }]), /os/],
  ])('un maillage glTF incohérent : %s', (_nom, gltf, attendu) => {
    const { message } = issue(() => convertirModele('m.gltf', () => encodeur.encode(JSON.stringify(gltf))));
    expect(message).toMatch(attendu);
  });

  it('un triangle cohérent, avec ses indices, reste lu', () => {
    const gltf = triangle({ indices: 1 }, [{ bufferView: 1, componentType: 5125, count: 3, type: 'SCALAR' }], [0, 1, 2]);
    expect(issue(() => convertirModele('m.gltf', () => encodeur.encode(JSON.stringify(gltf)))).message).toBe('accepté');
  });
});

