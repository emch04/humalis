import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  FICHIERS_VISION_WEB,
  FICHIERS_VISION_WEB_DNN,
  FICHIERS_VISION_WEB_NOYAU,
  dossierVisionWeb,
  lireVisionWeb,
} from '../src/cibles/commun/vision-natif.js';
import { imageReferenceCouleur, imageReferenceTaches, modeleReferenceOnnx } from './helpers/images-reference.js';

/**
 * Vision WebAssembly (noyau + module dnn séparé) :
 * - ressources/vision-web/ livre deux binaires construits depuis OpenCV 5.1.0 :
 *   1) noyau (vision-humalis.js + vision-humalis.wasm) : sans dnn ni protobuf ;
 *   2) complet (vision-humalis-dnn.js + vision-humalis-dnn.wasm) : noyau + dnn + protobuf.
 * - empreintes SHA-256 épinglées, licences à jour, aucun chemin de la machine de construction.
 */

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const sha = (donnees: Buffer) => createHash('sha256').update(donnees).digest('hex');

const NOMS_NOYAU = ['vision-humalis.js', 'vision-humalis.wasm', 'LICENSE', 'LICENCES-TIERCES.txt'];
const NOMS_DNN = ['vision-humalis-dnn.js', 'vision-humalis-dnn.wasm', 'LICENSE', 'LICENCES-TIERCES-DNN.txt'];
const NOMS_TOUS = [...new Set([...NOMS_NOYAU, ...NOMS_DNN])];

describe('Vision WebAssembly — paquet, empreintes, licences et séparation noyau/dnn', () => {
  it('les fichiers du noyau et du module dnn sont dans ressources/vision-web, aux empreintes épinglées', () => {
    expect(dossierVisionWeb()).toBe(join(RACINE, 'ressources', 'vision-web') + '/');
    expect(Object.keys(FICHIERS_VISION_WEB_NOYAU).sort()).toEqual([...NOMS_NOYAU].sort());
    expect(Object.keys(FICHIERS_VISION_WEB_DNN).sort()).toEqual([...NOMS_DNN].sort());
    expect(Object.keys(FICHIERS_VISION_WEB).sort()).toEqual([...NOMS_TOUS].sort());

    const noyau = lireVisionWeb('noyau');
    for (const nom of NOMS_NOYAU) {
      expect(FICHIERS_VISION_WEB_NOYAU[nom], nom).toMatch(/^[a-f0-9]{64}$/);
      expect(sha(noyau.get(nom)!), nom).toBe(FICHIERS_VISION_WEB_NOYAU[nom]);
    }
    const dnn = lireVisionWeb('dnn');
    for (const nom of NOMS_DNN) {
      expect(FICHIERS_VISION_WEB_DNN[nom], nom).toMatch(/^[a-f0-9]{64}$/);
      expect(sha(dnn.get(nom)!), nom).toBe(FICHIERS_VISION_WEB_DNN[nom]);
    }

    // Licences : OpenCV (Apache 2.0) + tierces du noyau, et protobuf uniquement dans le module dnn.
    expect(noyau.get('LICENSE')!.toString('utf8')).toContain('Apache License');
    expect(noyau.get('LICENSE')!.toString('utf8')).toContain('Version 2.0');
    const licencesNoyau = noyau.get('LICENCES-TIERCES.txt')!.toString('utf8');
    expect(licencesNoyau).toContain('libjpeg-turbo');
    expect(licencesNoyau).toContain('PNG Reference Library');
    expect(licencesNoyau).toContain('libwebp');
    expect(licencesNoyau).toContain('zlib');
    expect(licencesNoyau).toContain('SoftFloat');
    expect(licencesNoyau).not.toContain('Protocol Buffer');

    const licencesDnn = dnn.get('LICENCES-TIERCES-DNN.txt')!.toString('utf8');
    expect(licencesDnn).toContain('libjpeg-turbo');
    expect(licencesDnn).toContain('Protocol Buffer');

    // En-têtes WebAssembly valides, chargeurs cohérents, et noyau nettement plus léger que dnn.
    const wasmNoyau = noyau.get('vision-humalis.wasm')!;
    const wasmDnn = dnn.get('vision-humalis-dnn.wasm')!;
    expect([...wasmNoyau.subarray(0, 4)]).toEqual([0x00, 0x61, 0x73, 0x6d]);
    expect([...wasmDnn.subarray(0, 4)]).toEqual([0x00, 0x61, 0x73, 0x6d]);
    expect(noyau.get('vision-humalis.js')!.toString('utf8')).toContain('vision-humalis.wasm');
    expect(dnn.get('vision-humalis-dnn.js')!.toString('utf8')).toContain('vision-humalis-dnn.wasm');
    expect(wasmNoyau.byteLength).toBeLessThan(wasmDnn.byteLength * 0.6);
    expect(wasmNoyau.toString('latin1')).not.toContain('readNetFromONNX');
  });

  it('aucun chemin de l’ordinateur qui les a construits ne reste dans les fichiers livrés', () => {
    for (const nom of NOMS_TOUS) {
      const texte = readFileSync(join(dossierVisionWeb(), nom)).toString('latin1');
      // « /home/web_user » est le dossier virtuel d'Emscripten, pas un dossier de l'ordinateur.
      expect(texte, nom).not.toMatch(/\/Users\/|\/Volumes\/|\/home\/(?!web_user\b)[a-z]|C:\\\\Users/);
    }
  });

  it('un fichier abîmé ou manquant est refusé pour le noyau comme pour dnn, avec un message clair', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-vision-paquet-'));
    try {
      cpSync(dossierVisionWeb(), dossier, { recursive: true });
      const wasm = readFileSync(join(dossier, 'vision-humalis.wasm'));
      wasm[wasm.length - 1] ^= 0xff;
      writeFileSync(join(dossier, 'vision-humalis.wasm'), wasm);
      expect(() => lireVisionWeb('noyau', dossier)).toThrow("« vision-humalis.wasm » (OpenCV en WebAssembly) n'a pas l'empreinte attendue");

      const wasmDnn = readFileSync(join(dossier, 'vision-humalis-dnn.wasm'));
      wasmDnn[wasmDnn.length - 1] ^= 0xff;
      writeFileSync(join(dossier, 'vision-humalis-dnn.wasm'), wasmDnn);
      expect(() => lireVisionWeb('dnn', dossier)).toThrow("« vision-humalis-dnn.wasm » (OpenCV en WebAssembly) n'a pas l'empreinte attendue");

      rmSync(join(dossier, 'LICENCES-TIERCES.txt'));
      cpSync(join(dossierVisionWeb(), 'vision-humalis.wasm'), join(dossier, 'vision-humalis.wasm'));
      expect(() => lireVisionWeb('noyau', dossier)).toThrow('« LICENCES-TIERCES.txt » (OpenCV en WebAssembly) manque dans le paquet de Humalis');

      rmSync(join(dossier, 'LICENCES-TIERCES-DNN.txt'));
      cpSync(join(dossierVisionWeb(), 'vision-humalis-dnn.wasm'), join(dossier, 'vision-humalis-dnn.wasm'));
      expect(() => lireVisionWeb('dnn', dossier)).toThrow('« LICENCES-TIERCES-DNN.txt » (OpenCV en WebAssembly) manque dans le paquet de Humalis');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('le paquet npm contient tous les fichiers de ressources/vision-web (npm pack)', () => {
    const paquet = JSON.parse(readFileSync(join(RACINE, 'package.json'), 'utf8')) as { files: string[] };
    expect(paquet.files).toContain('ressources/vision-web');
    const r = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
      cwd: RACINE,
      encoding: 'utf8',
      env: { ...process.env, npm_config_cache: process.env.npm_config_cache ?? join(tmpdir(), 'humalis-npm-cache') },
    });
    expect(r.status, r.stderr).toBe(0);
    const liste = (JSON.parse(r.stdout) as { files: { path: string; size: number }[] }[])[0]!.files;
    for (const nom of NOMS_TOUS) {
      const trouve = liste.find((f) => f.path === `ressources/vision-web/${nom}`);
      expect(trouve, nom).toBeDefined();
      expect(trouve!.size).toBe(readFileSync(join(dossierVisionWeb(), nom)).length);
    }
  }, 60_000);

  it('exécute directement le noyau (sans dnn) et le module dnn en Node', async () => {
    const taches = new Uint8Array(imageReferenceTaches());
    const rouge = new Uint8Array(imageReferenceCouleur(235, 25, 25));
    const modele = modeleReferenceOnnx();

    const { default: creerNoyau } = await import(pathToFileURL(join(dossierVisionWeb(), 'vision-humalis.js')).href);
    const modNoyau = await creerNoyau({ wasmBinary: readFileSync(join(dossierVisionWeb(), 'vision-humalis.wasm')) });
    expect(modNoyau.avecDnn()).toBe(false);
    const rGris = modNoyau.gris(taches);
    expect(rGris.ok).toBe(true);
    expect(rGris.largeur).toBe(160);
    const rObjRefuse = modNoyau.objets(rouge, new Uint8Array(modele.octets), modele.sha256, modele.etiquettes.join('\n'));
    expect(rObjRefuse.ok).toBe(false);
    expect(rObjRefuse.erreur).toMatch(/dnn/i);

    const { default: creerDnn } = await import(pathToFileURL(join(dossierVisionWeb(), 'vision-humalis-dnn.js')).href);
    const modDnn = await creerDnn({ wasmBinary: readFileSync(join(dossierVisionWeb(), 'vision-humalis-dnn.wasm')) });
    expect(modDnn.avecDnn()).toBe(true);
    const rObj = modDnn.objets(rouge, new Uint8Array(modele.octets), modele.sha256, modele.etiquettes.join('\n'));
    expect(rObj.ok).toBe(true);
    expect(rObj.objets.length).toBe(1);
    expect(rObj.objets[0].etiquette).toBe('cible_rouge');
  }, 60_000);
});
