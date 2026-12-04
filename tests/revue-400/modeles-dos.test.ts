import { describe, expect, it } from 'vitest';
import { convertirModele } from '../../src/ri/modeles.js';

const enc = new TextEncoder();
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0, 0x1f, 0x15, 0xc4, 0x89]);

function triangleBase() {
  const tampon = Buffer.from(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
  return {
    asset: { version: '2.0' },
    buffers: [{ uri: `data:application/octet-stream;base64,${tampon.toString('base64')}`, byteLength: tampon.length }],
    bufferViews: [{ buffer: 0, byteLength: 36 }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
  };
}

describe('R400-Z3-7 — Durcissement glTF / .hmod (src/ri/modeles.ts)', () => {
  it('bloque en < 200 ms un DAG en diamant exponentiel (2^25 traversées sans cycle)', () => {
    const nodes = Array.from({ length: 26 }, (_, i) =>
      i < 25 ? { children: [i + 1, i + 1] } : { mesh: 0 },
    );
    const gltf = { ...triangleBase(), nodes, scenes: [{ nodes: [0] }] };
    const t0 = performance.now();
    let msg = 'accepté';
    try {
      convertirModele('dag.gltf', () => enc.encode(JSON.stringify(gltf)));
    } catch (e) {
      msg = (e as Error).message;
    }
    const ms = performance.now() - t0;
    expect(ms, `temps=${ms.toFixed(1)}ms msg=${msg}`).toBeLessThan(200);
    expect(msg).toMatch(/hiérarchie|boucle|nœuds|parent/i);
  });

  it('refuse explicitement un cycle dans les nœuds glTF sans erreur interne de pile', () => {
    const gltf = {
      ...triangleBase(),
      nodes: [{ mesh: 0, children: [0] }],
      scenes: [{ nodes: [0] }],
    };
    let msg = 'accepté';
    try {
      convertirModele('cycle.gltf', () => enc.encode(JSON.stringify(gltf)));
    } catch (e) {
      msg = (e as Error).message;
    }
    expect(msg).toMatch(/boucle|cyclique/i);
  });

  it('refuse un accesseur sans bufferView annonçant des millions de sommets (bombe mémoire JSON sans tampon)', () => {
    const gltf = {
      asset: { version: '2.0' },
      buffers: [],
      bufferViews: [],
      accessors: [{ componentType: 5126, count: 2_000_000, type: 'VEC3' }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
      nodes: [{ mesh: 0 }],
      scenes: [{ nodes: [0] }],
    };
    expect(() => convertirModele('bombe.gltf', () => enc.encode(JSON.stringify(gltf)))).toThrow(/accesseur|tampon|vue/i);
  });

  it('refuse un attribut COLOR_0 trop court (feuillage) qui produirait des flottants NaN', () => {
    const pos = Buffer.from(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
    const colCourt = Buffer.from(Float32Array.from([0.5]).buffer); // seulement 1 composante pour 3 sommets !
    const tout = Buffer.concat([pos, colCourt]);
    const gltf = {
      asset: { version: '2.0' },
      buffers: [{ uri: `data:application/octet-stream;base64,${tout.toString('base64')}`, byteLength: tout.length }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 4 }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' },
        { bufferView: 1, componentType: 5126, count: 1, type: 'SCALAR' },
      ],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 } }] }],
      nodes: [{ mesh: 0 }],
      scenes: [{ nodes: [0] }],
    };
    expect(() => convertirModele('feuille.gltf', () => enc.encode(JSON.stringify(gltf)), { feuillage: true })).toThrow(/couleur|sommet/i);
  });

  it('refuse une image dont le bufferView déborde du tampon ou data: sans virgule', () => {
    const gltfImgOob = {
      asset: { version: '2.0' },
      buffers: [{ uri: `data:application/octet-stream;base64,${Buffer.from(PNG).toString('base64')}`, byteLength: PNG.length }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 999999 }],
      images: [{ bufferView: 0, mimeType: 'image/png' }],
    };
    expect(() => convertirModele('img-oob.gltf', () => enc.encode(JSON.stringify(gltfImgOob)))).toThrow(/tampon|déborde|dépasse|limites/i);

    const gltfDataSansVirgule = {
      asset: { version: '2.0' },
      images: [{ uri: 'data:image/png;base64AAAA', mimeType: 'image/png' }],
    };
    expect(() => convertirModele('data-bad.gltf', () => enc.encode(JSON.stringify(gltfDataSansVirgule)))).toThrow(/mal formée|image/i);
  });

  it('contrôle positif : arbre de nœuds valide, feuillage VEC3 valide et .glb normal passent', () => {
    const pos = Buffer.from(Float32Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0]).buffer);
    const col = Buffer.from(Float32Array.from([1, 0, 0, 0, 1, 0, 0, 0, 1]).buffer);
    const tout = Buffer.concat([pos, col]);
    const gltfOk = {
      asset: { version: '2.0' },
      buffers: [{ uri: `data:application/octet-stream;base64,${tout.toString('base64')}`, byteLength: tout.length }],
      bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }, { buffer: 0, byteOffset: 36, byteLength: 36 }],
      accessors: [
        { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
        { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' },
      ],
      meshes: [{ primitives: [{ attributes: { POSITION: 0, COLOR_0: 1 } }] }],
      nodes: [{ children: [1] }, { mesh: 0 }],
      scenes: [{ nodes: [0] }],
    };
    const r = convertirModele('ok.gltf', () => enc.encode(JSON.stringify(gltfOk)), { feuillage: true });
    expect(r.sommets).toBe(3);
  });
});
