import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { encoderPngGris } from '../src/ri/terrain.js';
import { creerKtx2Rgba8 } from '../src/medias/ktx2.js';
import { ressourcesDuProjet } from '../src/machine/lancer.js';
import { Machine } from '../src/machine/machine.js';
import { empreinteNpm, joltWebDuCache } from '../src/machine/jolt-cache.js';

const basisJs = Buffer.from('var BASIS = () => Promise.resolve({});');
const basisWasm = Buffer.of(0, 97, 115, 109, 1, 0, 0, 0);
vi.mock('../src/cibles/commun/textures-web.js', () => ({
  transcodeurBasisWebSiPresent: () => new Map([
    ['public/humalis/basis_transcoder.js', basisJs],
    ['public/humalis/basis_transcoder.wasm', basisWasm],
  ]),
}));

const texture = creerKtx2Rgba8(2, 2, new Uint8Array(16).fill(180), { compresserZlib: true });
const machines: Machine[] = [];
afterEach(() => {
  for (const machine of machines.splice(0)) machine.arreter();
});

function preparer(nom: 'terrain' | 'foret' | 'monde' | 'cinema') {
  const dossier = join('exemples', 'jeux', nom);
  const principal = join(dossier, `${nom}.humalis`);
  const source = readFileSync(principal, 'utf8');
  const ressources = ressourcesDuProjet(dossier, () => {});
  const lectures = new Map<string, Uint8Array | undefined>();
  const machine = new Machine({
    principal,
    adresse: () => 'http://localhost:5173',
    ressources: { ...ressources, octets: (c) => lectures.has(c) ? lectures.get(c) : ressources.octets(c) },
  });
  machines.push(machine);
  const lire = (chemin: string) => machine.traiter({ methode: 'GET', chemin, requete: new URLSearchParams(), entetes: {} });
  return { machine, source, lire, lectures };
}

async function verifierBinaire(lire: ReturnType<typeof preparer>['lire'], chemin: string, type: string, signature: string) {
  const reponse = await lire(chemin);
  expect(reponse.statut, chemin).toBe(200);
  expect(reponse.entetes['content-type'], chemin).toBe(type);
  expect(reponse.corps).toBeInstanceOf(Uint8Array);
  expect(new TextDecoder().decode((reponse.corps as Uint8Array).subarray(0, signature.length))).toBe(signature);
}

describe('jeux 3d lancés par la machine', () => {
  it('sert le terrain converti du programme et ses textures PNG', async () => {
    const { machine, source, lire } = preparer('terrain');
    expect((await machine.charger(source)).ok).toBe(true);
    await verifierBinaire(lire, '/terrains/vallee.png.hterr', 'application/octet-stream', 'HTER');
    await verifierBinaire(lire, '/images/herbe.png', 'image/png', '\ufffdPNG');
    expect(machine.fichiersLus().ressources).toContain('vallee.png');
  });

  it('sert l’étalonnage .cube converti en .hlut (palier R2)', async () => {
    // Défaut vu le 3 déc. : sous « humalis lancer », la table de l'exemple cinema répondait 404 (seul le site construit
    // la convertissait) et la scène réaliste restait sans étalonnage.
    const { machine, source, lire } = preparer('cinema');
    expect((await machine.charger(source)).ok).toBe(true);
    await verifierBinaire(lire, '/etalonnages/soir-dore.cube.hlut', 'application/octet-stream', 'HLUT');
    expect(machine.fichiersLus().ressources).toContain('soir-dore.cube');
  });

  it('sert le morceau .hscene du monde et les modèles qu\'il pose (5E)', async () => {
    const { machine, source, lire } = preparer('monde');
    expect((await machine.charger(source)).ok).toBe(true);
    await verifierBinaire(lire, '/morceaux/foret-nord.hscene', 'application/octet-stream', 'HSCN');
    // Les modèles du morceau ne sont écrits que dans le .hscene : ils doivent être convertis quand même.
    for (const fichier of ['tour.glb', 'tour-loin.glb', 'sapin.glb', 'sapin-loin.glb', 'moulin.glb']) {
      await verifierBinaire(lire, `/modeles/${fichier}.hmod`, 'application/octet-stream', 'HMOD');
    }
    // Le morceau est surveillé : le modifier recharge la page.
    expect(machine.fichiersLus().ressources).toContain('foret-nord.hscene');
  });

  it('sert les modèles proches et lointains de la forêt', async () => {
    const { machine, source, lire } = preparer('foret');
    expect((await machine.charger(source)).ok).toBe(true);
    for (const nom of ['sapin', 'sapin-loin', 'tour', 'tour-loin']) {
      const fichier = `${nom}.glb`;
      await verifierBinaire(lire, `/modeles/${fichier}.hmod`, 'application/octet-stream', 'HMOD');
      expect(machine.fichiersLus().ressources).toContain(fichier);
    }
    expect((await lire('/humalis/jolt-physics.wasm-compat.js')).statut).toBe(404);
  });

  it('résout le vrai module Jolt en JavaScript sur la même origine', async () => {
    const { machine, source, lire } = preparer('terrain');
    expect((await machine.charger(source)).ok).toBe(true);
    const physique = await lire('/src/humalis/physique.js');
    expect(physique.statut).toBe(200);
    expect(physique.corps).toContain("import('/humalis/jolt-physics.wasm-compat.js')");
    const jolt = await lire('/humalis/jolt-physics.wasm-compat.js');
    expect(jolt.statut).toBe(200);
    expect(jolt.entetes['content-type']).toMatch(/^text\/javascript/);
    expect(jolt.corps).toBeInstanceOf(Uint8Array);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-jolt-'));
    try {
      const fichier = join(dossier, 'jolt.mjs');
      writeFileSync(fichier, jolt.corps as Uint8Array);
      const module = await import(pathToFileURL(fichier).href);
      const moteur = await module.default();
      expect(typeof moteur.JoltInterface).toBe('function');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
    expect((await lire('/humalis/jolt-physics.debug.wasm-compat.js')).statut).toBe(404);
  }, 30_000);

  it('sert une texture KTX2 complète avec son type et prévient si elle est invalide', async () => {
    const { machine, source, lire, lectures } = preparer('terrain');
    const avecTexture = source.replace('herbe.png', 'herbe.ktx2');
    lectures.set('herbe.ktx2', texture);
    expect((await machine.charger(avecTexture)).ok).toBe(true);
    const reponse = await lire('/images/herbe.ktx2');
    expect(reponse.statut).toBe(200);
    expect(reponse.entetes['content-type']).toBe('image/ktx2');
    expect(reponse.corps).toEqual(texture);
    expect((await lire('/src/humalis/textures-ktx2.js')).statut).toBe(200);

    const js = await lire('/humalis/basis_transcoder.js');
    expect(js.statut).toBe(200);
    expect(js.entetes['content-type']).toMatch(/^text\/javascript/);
    expect(js.corps).toEqual(new Uint8Array(basisJs));
    await verifierBinaire(lire, '/humalis/basis_transcoder.wasm', 'application/wasm', '\0asm');
    const wasm = await lire('/humalis/basis_transcoder.wasm');
    expect(wasm.corps).toEqual(new Uint8Array(basisWasm));

    lectures.set('herbe.ktx2', Uint8Array.of(0));
    const invalide = await machine.charger(avecTexture);
    expect(invalide.ok).toBe(false);
    expect(invalide.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({ message: expect.stringMatching(/herbe\.ktx2.*trop court/), ligne: 11 })]));
  });

  it('donne un diagnostic pour un modèle absent et conserve le site chargé', async () => {
    const { machine, source, lire, lectures } = preparer('foret');
    expect((await machine.charger(source)).ok).toBe(true);
    lectures.set('sapin-loin.glb', undefined);
    const resultat = await machine.charger(source);
    expect(resultat.ok).toBe(false);
    expect(resultat.diagnostics).toEqual(expect.arrayContaining([expect.objectContaining({ message: expect.stringMatching(/sapin-loin\.glb.*introuvable/), ligne: 23 })]));
    await verifierBinaire(lire, '/modeles/sapin-loin.glb.hmod', 'application/octet-stream', 'HMOD');
  });

  it('recharge la page et remplace les octets du terrain quand sa source change', async () => {
    const { machine, source, lire, lectures } = preparer('terrain');
    expect((await machine.charger(source)).ok).toBe(true);
    const avant = (await lire('/terrains/vallee.png.hterr')).corps;
    // Une carte d'altitudes plate remplace la vallée sans toucher au fichier de l'exemple.
    lectures.set('vallee.png', encoderPngGris(4, 4, new Float32Array(16).fill(0.5)));
    const evenements: string[] = [];
    machine.abonner((evenement) => evenements.push(evenement.type));
    expect((await machine.charger(source)).recharge).toBe(true);
    expect(evenements).toEqual(['ok', 'recharger']);
    await verifierBinaire(lire, '/terrains/vallee.png.hterr', 'application/octet-stream', 'HTER');
    expect((await lire('/terrains/vallee.png.hterr')).corps).not.toEqual(avant);
  });
});

describe('Jolt en WebAssembly vient du cache, pas des dépendances du compilateur', () => {
  it('le paquet humalis ne dépend d’aucun paquet à l’exécution', () => {
    const paquet = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(paquet.dependencies ?? {}).toEqual({});
  });

  it('l’archive du cache a l’empreinte publiée par npm, et une version sans empreinte est refusée', () => {
    const { module, licence } = joltWebDuCache();
    expect(module.byteLength).toBeGreaterThan(1_000_000);
    expect(licence).toMatch(/MIT/);
    const archive = join(process.env.HUMALIS_CACHE ?? '', 'jolt-physics', 'jolt-physics-1.1.2.tgz');
    if (process.env.HUMALIS_CACHE) expect(empreinteNpm(archive)).toBe('sha512-rkwIYyagu1O7Kl4LbeUcfoYDKAHXcBl6KuJEXjGLcPWTrWO81sCB5IOMnMkiIjpgr+HnVqcAySAKnYlVW5mKXg==');
    expect(() => joltWebDuCache(() => {}, '0.0.1')).toThrow(/n'a pas d'empreinte connue/);
  }, 30_000);
});
