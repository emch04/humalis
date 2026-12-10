import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FICHIERS_WHISPER_WEB, dossierWhisperWeb, lireWhisperWeb } from '../src/cibles/commun/whisper-natif.js';

/**
 * IA7, suite : whisper.cpp en WebAssembly est livré dans le paquet de Humalis (ressources/whisper-web), licence comprise,
 * vérifié par ses empreintes. Personne n'a besoin d'emsdk pour transcrire sur le web ou le bureau.
 */

const RACINE = fileURLToPath(new URL('..', import.meta.url));
const sha = (donnees: Buffer) => createHash('sha256').update(donnees).digest('hex');
const NOMS = ['whisper-humalis.js', 'whisper-humalis.wasm', 'LICENSE'];

describe('IA7 — le WebAssembly de whisper.cpp livré avec Humalis', () => {
  it('les trois fichiers sont dans ressources/whisper-web, aux empreintes épinglées', () => {
    expect(dossierWhisperWeb()).toBe(join(RACINE, 'ressources', 'whisper-web') + '/');
    expect(Object.keys(FICHIERS_WHISPER_WEB).sort()).toEqual([...NOMS].sort());
    const fichiers = lireWhisperWeb();
    for (const nom of NOMS) expect(sha(fichiers.get(nom)!), nom).toBe(FICHIERS_WHISPER_WEB[nom]);
    // La licence MIT de whisper.cpp voyage avec le module.
    expect(fichiers.get('LICENSE')!.toString('utf8')).toContain('MIT License');
    expect(fichiers.get('LICENSE')!.toString('utf8')).toContain('The ggml authors');
    // Un vrai module WebAssembly, et le chargeur qui le démarre dans un Web Worker.
    expect([...fichiers.get('whisper-humalis.wasm')!.subarray(0, 4)]).toEqual([0x00, 0x61, 0x73, 0x6d]);
    expect(fichiers.get('whisper-humalis.js')!.toString('utf8')).toContain('whisper-humalis.wasm');
  });

  it('aucun chemin de l’ordinateur qui l’a construit ne reste dans les fichiers livrés', () => {
    for (const nom of NOMS) {
      const texte = readFileSync(join(dossierWhisperWeb(), nom)).toString('latin1');
      // « /home/web_user » est le dossier virtuel d'Emscripten, pas un dossier de l'ordinateur.
      expect(texte, nom).not.toMatch(/\/Users\/|\/Volumes\/|\/home\/(?!web_user\b)[a-z]|C:\\\\Users/);
    }
  });

  it('un fichier abîmé est refusé, un fichier manquant aussi, avec un message clair', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-ia7-paquet-'));
    try {
      cpSync(dossierWhisperWeb(), dossier, { recursive: true });
      const wasm = readFileSync(join(dossier, 'whisper-humalis.wasm'));
      wasm[wasm.length - 1] ^= 0xff;
      writeFileSync(join(dossier, 'whisper-humalis.wasm'), wasm);
      expect(() => lireWhisperWeb(dossier)).toThrow("« whisper-humalis.wasm » (whisper.cpp en WebAssembly) n'a pas l'empreinte attendue : le fichier est abîmé ou a été remplacé. Réinstallez Humalis.");
      rmSync(join(dossier, 'LICENSE'));
      cpSync(join(dossierWhisperWeb(), 'whisper-humalis.wasm'), join(dossier, 'whisper-humalis.wasm'));
      expect(() => lireWhisperWeb(dossier)).toThrow('« LICENSE » (whisper.cpp en WebAssembly) manque dans le paquet de Humalis (ressources/whisper-web) : réinstallez Humalis.');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it('le paquet npm contient les trois fichiers (npm pack)', () => {
    const paquet = JSON.parse(readFileSync(join(RACINE, 'package.json'), 'utf8')) as { files: string[] };
    expect(paquet.files).toContain('ressources/whisper-web');
    const r = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: RACINE, encoding: 'utf8', env: { ...process.env, npm_config_cache: process.env.npm_config_cache ?? join(tmpdir(), 'humalis-npm-cache') } });
    expect(r.status, r.stderr).toBe(0);
    const liste = (JSON.parse(r.stdout) as { files: { path: string; size: number }[] }[])[0]!.files;
    for (const nom of NOMS) {
      const trouve = liste.find((f) => f.path === `ressources/whisper-web/${nom}`);
      expect(trouve, nom).toBeDefined();
      expect(trouve!.size).toBe(readFileSync(join(dossierWhisperWeb(), nom)).length);
    }
  }, 60_000);

  const cli = join(RACINE, 'dist', 'cli.js');
  it.skipIf(!existsSync(cli))('« humalis compile » pour le web recopie les fichiers livrés dans le projet, sans emsdk', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-ia7-compile-'));
    try {
      writeFileSync(join(dossier, 'dictee.humalis'), [
        'page "dictee" :',
        '    titre "Dictée"',
        '    variable note = rien',
        '    variable texte_dit = ""',
        '    texte texte_dit',
        '    bouton "Dicter"',
        '    quand l\'utilisateur clique sur "Dicter" :',
        '        enregistrer audio dans note',
        '        transcrire note dans texte_dit',
      ].join('\n') + '\n');
      writeFileSync(join(dossier, 'humalis.modeles.json'), JSON.stringify({
        'modeles/ggml-base-q5_1.bin': {
          adresse: 'https://exemple.test/modeles/ggml-base-q5_1.bin',
          sha256: '422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898',
          tailleMaxMo: 100,
          pour: 'transcrire',
        },
      }));
      // Un cache vide : rien ne vient d'une construction faite auparavant sur cet ordinateur.
      const r = spawnSync(process.execPath, [cli, 'compile', 'dictee.humalis', '--cible', 'web', '--sortie', 'sortie'], { cwd: dossier, encoding: 'utf8', env: { ...process.env, HUMALIS_CACHE: join(dossier, 'cache-vide') } });
      expect(r.status, r.stderr + r.stdout).toBe(0);
      for (const nom of NOMS) {
        const copie = join(dossier, 'sortie', 'public', 'humalis', 'whisper', nom);
        expect(existsSync(copie), nom).toBe(true);
        expect(sha(readFileSync(copie)), nom).toBe(FICHIERS_WHISPER_WEB[nom]);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
