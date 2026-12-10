import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ARCHIVES_MUJOCO, PAQUET_MUJOCO_WASM, VERSION_MUJOCO, archiveMujoco, preparerMujoco, preparerMujocoWasm, type ArchiveMujoco } from '../src/robotique/mujoco.js';
import { dossierDEssai } from './aide-installation.js';

// Zone 5, S0 : MuJoCo 4.1.0 (Apache 2), la bibliothèque C du lanceur de simulation, téléchargée une fois dans le
// cache de Humalis depuis la publication officielle, vérifiée par son empreinte SHA-256 épinglée.

const racine = dossierDEssai('robotique-mujoco');
mkdirSync(racine, { recursive: true });
const sha = (octets: Buffer) => createHash('sha256').update(octets).digest('hex');

/** Une archive Linux factice, au format de la publication (mujoco-4.1.0/include, lib), et sa description. */
function archiveFactice(dossier: string): { octets: Buffer; archive: ArchiveMujoco } {
  const source = join(dossier, 'source');
  mkdirSync(join(source, `mujoco-${VERSION_MUJOCO}`, 'include', 'mujoco'), { recursive: true });
  mkdirSync(join(source, `mujoco-${VERSION_MUJOCO}`, 'lib'), { recursive: true });
  writeFileSync(join(source, `mujoco-${VERSION_MUJOCO}`, 'include', 'mujoco', 'mujoco.h'), '/* factice */\n');
  writeFileSync(join(source, `mujoco-${VERSION_MUJOCO}`, 'lib', 'libmujoco.so'), 'factice');
  const fichier = join(dossier, 'factice.tar.gz');
  expect(spawnSync('tar', ['-czf', fichier, '-C', source, `mujoco-${VERSION_MUJOCO}`]).status).toBe(0);
  const octets = readFileSync(fichier);
  return { octets, archive: { nom: `mujoco-${VERSION_MUJOCO}-linux-x86_64.tar.gz`, sha256: sha(octets), taille: octets.length, systeme: 'linux' } };
}

describe('MuJoCo : la publication épinglée', () => {
  it('épingle la version 4.1.0 et une archive par système, avec son empreinte publiée', () => {
    expect(VERSION_MUJOCO).toBe('4.1.0');
    expect(Object.keys(ARCHIVES_MUJOCO).sort()).toEqual(['darwin', 'linux-arm64', 'linux-x64', 'win32-x64']);
    for (const a of Object.values(ARCHIVES_MUJOCO)) {
      expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(a.nom).toContain('4.1.0');
    }
    expect(ARCHIVES_MUJOCO.darwin!.sha256).toBe('d32ee72dbb63a9a3e40947fabe89d8f16f19c8709c8a7e18ad43797b0ce4e699');
  });

  it('choisit l\'archive du système, et rien pour un système sans publication', () => {
    expect(archiveMujoco('darwin', 'arm64')?.nom).toBe('mujoco-4.1.0-macos-universal2.dmg');
    expect(archiveMujoco('darwin', 'x64')?.nom).toBe('mujoco-4.1.0-macos-universal2.dmg');
    expect(archiveMujoco('linux', 'arm64')?.nom).toBe('mujoco-4.1.0-linux-aarch64.tar.gz');
    expect(archiveMujoco('win32', 'x64')?.nom).toBe('mujoco-4.1.0-windows-x86_64.zip');
    expect(archiveMujoco('freebsd', 'x64')).toBeUndefined();
    expect(() => preparerMujoco({ plateforme: 'freebsd', architecture: 'x64', cache: racine })).toThrow(/MuJoCo 4\.1\.0 n'a pas de publication pour ce système/);
  });
});

describe('MuJoCo : le téléchargement vérifié', () => {
  it('télécharge une fois, vérifie l\'empreinte, extrait, puis se sert du cache sans réseau', () => {
    const dossier = mkdtempSync(join(racine, 'ok-'));
    const { octets, archive } = archiveFactice(dossier);
    let appels = 0;
    const telecharger = (adresse: string, destination: string) => {
      appels++;
      expect(adresse).toBe(`https://github.com/google-deepmind/mujoco/releases/download/4.1.0/${archive.nom}`);
      writeFileSync(destination, octets);
    };
    const cache = join(dossier, 'cache');
    const pret = preparerMujoco({ archive, cache, telecharger, plateforme: 'linux', architecture: 'x64' });
    expect(appels).toBe(1);
    expect(existsSync(join(pret.include, 'mujoco', 'mujoco.h'))).toBe(true);
    expect(pret.options).toContain(`-I${pret.include}`);
    expect(pret.options).toContain('-lmujoco');
    // Le cache suffit : plus aucun téléchargement, même hors ligne.
    const encore = preparerMujoco({ archive, cache, telecharger: () => { throw new Error('hors ligne'); }, plateforme: 'linux', architecture: 'x64' });
    expect(encore.include).toBe(pret.include);
    expect(appels).toBe(1);
  });

  it('refuse une archive dont l\'empreinte est fausse, et l\'écarte', () => {
    const dossier = mkdtempSync(join(racine, 'faux-'));
    const { archive } = archiveFactice(dossier);
    const cache = join(dossier, 'cache');
    expect(() => preparerMujoco({ archive, cache, telecharger: (_a, d) => writeFileSync(d, 'remplacée en chemin'), plateforme: 'linux', architecture: 'x64' }))
      .toThrow(/n'a pas l'empreinte SHA-256 attendue : elle a été écartée/);
    expect(existsSync(join(cache, 'mujoco', archive.nom))).toBe(false);
  });

  it('hors ligne et sans cache : un refus qui dit quoi faire', () => {
    const dossier = mkdtempSync(join(racine, 'horsligne-'));
    const { archive } = archiveFactice(dossier);
    expect(() => preparerMujoco({ archive, cache: join(dossier, 'cache'), telecharger: () => { throw new Error('curl: (6) Could not resolve host'); }, plateforme: 'linux', architecture: 'x64' }))
      .toThrow(/MuJoCo 4\.1\.0 n'est pas dans le cache de Humalis et n'a pas pu être téléchargé .*vérifiez la connexion/);
  });

  it('une archive déjà là mais abîmée est retéléchargée, pas utilisée', () => {
    const dossier = mkdtempSync(join(racine, 'abime-'));
    const { octets, archive } = archiveFactice(dossier);
    const cache = join(dossier, 'cache');
    mkdirSync(join(cache, 'mujoco'), { recursive: true });
    writeFileSync(join(cache, 'mujoco', archive.nom), 'abîmée');
    let appels = 0;
    const pret = preparerMujoco({ archive, cache, telecharger: (_a, d) => { appels++; writeFileSync(d, octets); }, plateforme: 'linux', architecture: 'x64' });
    expect(appels).toBe(1);
    expect(existsSync(join(pret.include, 'mujoco', 'mujoco.h'))).toBe(true);
  });
});

describe('MuJoCo en WebAssembly : le paquet officiel épinglé', () => {
  const paquetFactice = (dossier: string) => {
    mkdirSync(join(dossier, 'source', 'package'), { recursive: true });
    writeFileSync(join(dossier, 'source', 'package', 'mujoco.js'), 'export default async () => ({});\n');
    writeFileSync(join(dossier, 'source', 'package', 'mujoco.wasm'), 'factice');
    const fichier = join(dossier, 'paquet.tgz');
    expect(spawnSync('tar', ['-czf', fichier, '-C', join(dossier, 'source'), 'package']).status).toBe(0);
    const octets = readFileSync(fichier);
    return { octets, paquet: { adresse: 'https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-4.1.0.tgz', sha256: sha(octets), integrite: `sha512-${createHash('sha512').update(octets).digest('base64')}`, taille: octets.length } };
  };

  it('épingle le paquet 4.1.0 du registre npm : empreinte SHA-256 et intégrité SHA-512', () => {
    expect(PAQUET_MUJOCO_WASM.adresse).toBe('https://registry.npmjs.org/@mujoco/mujoco/-/mujoco-4.1.0.tgz');
    expect(PAQUET_MUJOCO_WASM.sha256).toBe('d312a6de29c529eb8a928f487e670346abee6e1dcd632bd3e9765b559eabc900');
    expect(PAQUET_MUJOCO_WASM.integrite).toBe('sha512-o24tXKVpfg/cxTam0mw5jijh8X76yz3HFaCWmrgdV+e1/7+Fd/09HD6QXlLssF0YHSg8JlEhcfUDDwjg5k3ZZA==');
  });

  it('télécharge une fois, vérifie, extrait ; refuse une empreinte fausse et le hors ligne sans cache', () => {
    const dossier = mkdtempSync(join(racine, 'wasm-'));
    const { octets, paquet } = paquetFactice(dossier);
    let appels = 0;
    const module = preparerMujocoWasm({ paquet, cache: join(dossier, 'cache'), telecharger: (_a, d) => { appels++; writeFileSync(d, octets); } });
    expect(module.endsWith(join('package', 'mujoco.js'))).toBe(true);
    expect(preparerMujocoWasm({ paquet, cache: join(dossier, 'cache'), telecharger: () => { throw new Error('hors ligne'); } })).toBe(module);
    expect(appels).toBe(1);
    expect(() => preparerMujocoWasm({ paquet, cache: join(dossier, 'autre'), telecharger: (_a, d) => writeFileSync(d, 'remplacé') })).toThrow(/n'a pas l'empreinte attendue : il a été écarté/);
    expect(() => preparerMujocoWasm({ paquet, cache: join(dossier, 'vide'), telecharger: () => { throw new Error('curl'); } })).toThrow(/n'est pas dans le cache de Humalis et n'a pas pu être téléchargé/);
  });
});
