import { createHash } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';

/**
 * Étape IA7 : le modèle whisper.cpp de « transcrire » (src/humalis/parole.js), chargé dans Node contre un faux serveur.
 * - empreinte exacte : accepté, rangé sous un nom tiré de l'empreinte (.bin) ;
 * - empreinte fausse : refusé, fichier partiel et fichier final effacés ;
 * - fichier rangé puis altéré : refusé et effacé avant usage ;
 * - adresse http:// distante : refusée avant tout réseau.
 */

const SOURCE = `page "dictee" :
    titre "Dictée"
    variable note = rien
    variable texte_dit = ""
    bouton "Dicter"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans texte_dit
`;

const MODELE = Buffer.from('lmgg\x01\x00\x00\x00faux-modele-whisper-ia7');
const SHA = createHash('sha256').update(MODELE).digest('hex');

function stockageMemoire() {
  const fichiers = new Map<string, Uint8Array>();
  return {
    fichiers,
    async lire(nom: string) { return fichiers.get(nom) ?? null; },
    async ecrire(nom: string, octets: Uint8Array) { fichiers.set(nom, new Uint8Array(octets)); },
    async effacer(nom: string) { fichiers.delete(nom); },
  };
}

let serveur: Server;
let base: string;
let dossier: string;
let mod: { telechargerModeleVerifie: (reglage: Record<string, unknown>, options?: { stockage?: ReturnType<typeof stockageMemoire> }) => Promise<Uint8Array> };

beforeAll(async () => {
  serveur = createServer((req, res) => {
    if (req.url === '/ggml-base-q5_1.bin') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(MODELE.length) });
      res.end(MODELE);
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
  base = `http://127.0.0.1:${(serveur.address() as { port: number }).port}`;
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichiers = genererProjetMoteur(r.application!, { nom: 'dictee', source: 'dictee.humalis', modelesIa: { 'modeles/ggml-base-q5_1.bin': { adresse: `${base}/ggml-base-q5_1.bin`, sha256: SHA, tailleMaxMo: 1, pour: 'transcrire' } } });
  dossier = mkdtempSync(join(tmpdir(), 'humalis-ia7-'));
  writeFileSync(join(dossier, 'outils.js'), 'export function afficherMessage() {}\n');
  writeFileSync(join(dossier, 'parole.mjs'), fichiers.get('src/humalis/parole.js')!);
  mod = await import(pathToFileURL(join(dossier, 'parole.mjs')).href);
});

afterAll(async () => {
  await new Promise<void>((ok) => serveur.close(() => ok()));
  rmSync(dossier, { recursive: true, force: true });
});

describe('IA7 — le modèle de transcription, vérifié par son empreinte', () => {
  it('accepte le modèle exact et le range sous son empreinte (.bin)', async () => {
    const stockage = stockageMemoire();
    const octets = await mod.telechargerModeleVerifie({ chemin: 'modeles/ggml-base-q5_1.bin', adresse: `${base}/ggml-base-q5_1.bin`, sha256: SHA, autoriserLocal: true }, { stockage });
    expect(Buffer.from(octets).equals(MODELE)).toBe(true);
    expect([...stockage.fichiers.keys()]).toEqual([`${SHA}.bin`]);
  });

  it('refuse un modèle à l’empreinte fausse et efface tout ce qui a été écrit', async () => {
    const stockage = stockageMemoire();
    await expect(mod.telechargerModeleVerifie({ chemin: 'modeles/ggml-base-q5_1.bin', adresse: `${base}/ggml-base-q5_1.bin`, sha256: 'f'.repeat(64), autoriserLocal: true }, { stockage })).rejects.toThrow(/empreinte SHA-256 .* ne correspond pas : fichier refusé et effacé/);
    expect(stockage.fichiers.size).toBe(0);
  });

  it('refuse et efface un modèle déjà rangé puis altéré, puis le télécharge de nouveau', async () => {
    const stockage = stockageMemoire();
    stockage.fichiers.set(`${SHA}.bin`, new Uint8Array([1, 2, 3]));
    const octets = await mod.telechargerModeleVerifie({ chemin: 'modeles/ggml-base-q5_1.bin', adresse: `${base}/ggml-base-q5_1.bin`, sha256: SHA, autoriserLocal: true }, { stockage });
    expect(Buffer.from(octets).equals(MODELE)).toBe(true);
    expect(Buffer.from(stockage.fichiers.get(`${SHA}.bin`)!).equals(MODELE)).toBe(true);
  });

  it('refuse une adresse http:// distante avant tout réseau', async () => {
    await expect(mod.telechargerModeleVerifie({ chemin: 'modeles/ggml-base-q5_1.bin', adresse: 'http://exemple.fr/ggml.bin', sha256: SHA }, { stockage: stockageMemoire() })).rejects.toThrow(/https/);
  });
});
