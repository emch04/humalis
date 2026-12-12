/**
 * Revue 4.1.0 — Cible Windows, Constat 1 (Attaquant 1 : DLL piégée) :
 * - Remplacement d'une DLL en cache entre `preparerDllWindows` et `installerDllWindows` (TOCTOU) ;
 * - Écriture au travers d'un lien symbolique `sortie/natif` ;
 * - URL `HUMALIS_DLL_WINDOWS` mal formée (espaces/contrôles) et redirection `http://` suivie par `curl` ;
 * - `fichier` contenant `..` dans une table d'empreintes.
 */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { afterAll, describe, expect, it } from 'vitest';
import {
  DLL_PAR_MOTEUR,
  MOTEURS_WINDOWS,
  installerDllWindows,
  preparerDllWindows,
  provenanceDllWindows,
  type EmpreintesDllWindows,
  type MoteurWindows,
} from '../../src/cibles/windows/dll-pretes.js';

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const racine = mkdtempSync(join(tmpdir(), 'humalis-r410-dll-'));
afterAll(() => rmSync(racine, { recursive: true, force: true }));

function hebergement(dossier: string): EmpreintesDllWindows {
  mkdirSync(dossier, { recursive: true });
  const table = {} as EmpreintesDllWindows;
  for (const moteur of MOTEURS_WINDOWS) {
    const parArch = { sources: '', x64: {}, arm64: {} } as unknown as EmpreintesDllWindows[MoteurWindows];
    for (const arch of ['x64', 'arm64'] as const) {
      for (const nom of DLL_PAR_MOTEUR[moteur]) {
        const dll = Buffer.from(`dll saine ${nom} ${arch} `.repeat(20));
        const gz = gzipSync(dll);
        const fichier = `${nom.slice(0, -4)}-win-${arch}.dll.gz`;
        writeFileSync(join(dossier, fichier), gz);
        parArch[arch][nom] = { fichier, taille: dll.length, sha256: sha(dll), tailleCompressee: gz.length, sha256Compresse: sha(gz) };
      }
    }
    const licences = Buffer.from(`licences ${moteur}`);
    writeFileSync(join(dossier, `${moteur}-LICENCES.txt`), licences);
    parArch.licences = { fichier: `${moteur}-LICENCES.txt`, taille: licences.length, sha256: sha(licences) };
    table[moteur] = parArch;
  }
  return table;
}

describe('Revue 4.1.0 — Windows Constat 1 : intégrité cache-installation et provenance DLL', () => {
  it('refuse une DLL remplacée dans le cache entre preparerDllWindows et installerDllWindows', () => {
    const dossier = join(racine, 'heb-toctou');
    const cache = join(racine, 'cache-toctou');
    const sortie = join(racine, 'sortie-toctou');
    const empreintes = hebergement(dossier);

    const preparees = preparerDllWindows(['optim'], { provenance: dossier, cache, empreintes });
    // Un autre processus ou acteur remplace le fichier du cache juste avant l'installation dans le projet.
    const cibleX64 = preparees.dll.find((d) => d.architecture === 'x64')!;
    writeFileSync(cibleX64.chemin, 'DLL PIEGEE');

    expect(() => installerDllWindows(sortie, preparees)).toThrow(/empreinte|SHA-256|abîm|remplac/i);
    expect(existsSync(join(sortie, 'natif', 'dll', 'win-x64', 'humalis-optim.dll'))).toBe(false);
  });

  it('refuse d’écrire les DLL au travers d’un lien symbolique sortie/natif', () => {
    const dossier = join(racine, 'heb-sym');
    const cache = join(racine, 'cache-sym');
    const sortie = join(racine, 'sortie-sym');
    const ailleurs = join(racine, 'ailleurs-sym');
    mkdirSync(sortie, { recursive: true });
    mkdirSync(ailleurs, { recursive: true });
    symlinkSync(ailleurs, join(sortie, 'natif'));
    const empreintes = hebergement(dossier);

    const preparees = preparerDllWindows(['optim'], { provenance: dossier, cache, empreintes });
    expect(() => installerDllWindows(sortie, preparees)).toThrow(/lien symbolique/i);
    expect(existsSync(join(ailleurs, 'dll'))).toBe(false);
  });

  it('refuse une URL https contenant des espaces, caractères de contrôle ou identifiants', () => {
    expect(() => provenanceDllWindows('https://exemple.fr/un chemin')).toThrow(/HUMALIS_DLL_WINDOWS/);
    expect(() => provenanceDllWindows('https://exemple.fr/ok\n--option')).toThrow(/HUMALIS_DLL_WINDOWS/);
    expect(() => provenanceDllWindows('https://utilisateur:secret@exemple.fr/dll')).toThrow(/HUMALIS_DLL_WINDOWS/);
  });

  it('refuse une redirection HTTP en clair lors du téléchargement depuis un serveur local', async () => {
    const dossier = join(racine, 'heb-redir');
    const cache = join(racine, 'cache-redir');
    const empreintes = hebergement(dossier);
    let hitsRedir = 0;
    let hitsCible = 0;
    const cible: Server = createServer((q, r) => {
      hitsCible++;
      const f = join(dossier, q.url!.slice(1));
      if (!existsSync(f)) { r.writeHead(404).end(); return; }
      r.end(readFileSync(f));
    });
    await new Promise<void>((ok) => cible.listen(0, '127.0.0.1', ok));
    const portCible = (cible.address() as AddressInfo).port;
    const redirecteur: Server = createServer((q, r) => {
      hitsRedir++;
      r.writeHead(302, { Location: `http://127.0.0.1:${portCible}${q.url}` }).end();
    });
    await new Promise<void>((ok) => redirecteur.listen(0, '127.0.0.1', ok));
    const portRedir = (redirecteur.address() as AddressInfo).port;
    const script = join(racine, 'test-redir.mjs');
    const tableJson = join(racine, 'table-redir.json');
    writeFileSync(tableJson, JSON.stringify(empreintes));
    writeFileSync(script, `import { readFileSync } from 'node:fs';
import { preparerDllWindows } from ${JSON.stringify(new URL('../../src/cibles/windows/dll-pretes.ts', import.meta.url).href)};
preparerDllWindows(['symbolique'], { provenance: process.argv[2], cache: ${JSON.stringify(cache)}, empreintes: JSON.parse(readFileSync(${JSON.stringify(tableJson)}, 'utf8')) });
`);
    try {
      await expect(
        promisify(execFile)(process.execPath, [
          '--no-warnings',
          '--experimental-loader',
          new URL('../../scripts/charger-typescript.mjs', import.meta.url).href,
          script,
          `http://127.0.0.1:${portRedir}`,
        ]),
      ).rejects.toThrow(/n'a pas pu être téléchargée/);
      expect(hitsRedir).toBeGreaterThan(0);
      expect(hitsCible).toBe(0);
    } finally {
      redirecteur.close();
      cible.close();
    }
  });

  it('accepte les chemins légitimes avec accents, espaces et crochets pour cache et dossier local (et fichier normal)', () => {
    const heb = join(racine, 'dépôt [2026] été');
    const cache = join(racine, 'cache [2026] été');
    const sortie = join(racine, 'projet [2026] été');
    const empreintes = hebergement(heb);

    const preparees = preparerDllWindows(['optim'], { provenance: heb, cache, empreintes });
    installerDllWindows(sortie, preparees);
    expect(readFileSync(join(sortie, 'natif', 'dll', 'win-x64', 'humalis-optim.dll'), 'utf8')).toContain('dll saine');
    expect(provenanceDllWindows('https://github.com/emch04/humalis/releases/download/dll-windows-1')).toEqual({
      genre: 'adresse',
      adresse: 'https://github.com/emch04/humalis/releases/download/dll-windows-1',
    });
  });
});
