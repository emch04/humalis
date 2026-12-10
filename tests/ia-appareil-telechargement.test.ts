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
 * Étape IA5 : essais du téléchargement vérifié par SHA-256 (fichier produit `src/humalis/ia-appareil.js`).
 * Vérifie :
 * - empreinte exacte acceptée et conservée dans le dossier de stockage ;
 * - fichier déjà rangé revérifié avant usage (altéré → refusé et effacé) ;
 * - empreinte fausse refusée et fichier partiel effacé ;
 * - téléchargement coupé (connexion interrompue avant Content-Length) refusé et effacé ;
 * - fichier géant refusé via Content-Length ET via compteur en flux ;
 * - adresse non https (http:// distante, file://, redirection vers http://) refusée ;
 * - empreinte absente ou mal formée refusée avant tout appel réseau ;
 * - validation stricte `ecartAuSchema` sur l'appareil (champ en trop, __proto__, type, bornes).
 */

interface StockageMemoire {
  fichiers: Map<string, Uint8Array>;
  lire(nom: string): Promise<Uint8Array | null>;
  ecrire(nom: string, octets: Uint8Array): Promise<void>;
  effacer(nom: string): Promise<void>;
}

function creerStockageMemoire(): StockageMemoire {
  const fichiers = new Map<string, Uint8Array>();
  return {
    fichiers,
    async lire(nom) {
      return fichiers.get(nom) ?? null;
    },
    async ecrire(nom, octets) {
      fichiers.set(nom, new Uint8Array(octets));
    },
    async effacer(nom) {
      fichiers.delete(nom);
    },
  };
}

const SOURCE = `ia "maison" sur l'appareil avec le modele "modeles/petit.gguf"

type demande :
    produit : texte
    quantite : nombre
    urgent : booleen

page "notes" :
    titre "Notes"
    variable resume = ""
    variable d = rien
    bouton "Go"
    quand l'utilisateur clique sur "Go" :
        demander a ia "maison" "Résume" dans resume
        demander a ia "maison" "Extrais" comme demande dans d
`;

const CONTENU_VALIDE = Buffer.from('GGUF\x03\x00\x00\x00faux-modele-humalis-ia5-contenu-stable');
const SHA_VALIDE = createHash('sha256').update(CONTENU_VALIDE).digest('hex');
const SHA_FAUX = '0'.repeat(64);

let serveur: Server;
let baseUrl: string;
let dossierTmp: string;
let mod: {
  telechargerModeleVerifie: (
    reglage: { chemin: string; adresse?: string; sha256?: string; tailleMaxOctets?: number; autoriserLocal?: boolean },
    options?: { stockage?: StockageMemoire },
  ) => Promise<Uint8Array>;
  ecartAuSchema: (valeur: unknown, schema: unknown, chemin?: string) => string | undefined;
};

beforeAll(async () => {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichiers = genererProjetMoteur(r.application!, { nom: 'notes', source: 'notes.humalis' });
  const iaJs = fichiers.get('src/humalis/ia-appareil.js');
  expect(iaJs).toBeDefined();

  dossierTmp = mkdtempSync(join(tmpdir(), 'humalis-ia5-dl-'));
  // Remplace les imports vers outils.js / serveur.js pour pouvoir charger le module directement dans Node
  writeFileSync(join(dossierTmp, 'outils.js'), 'export function afficherMessage() {}\n');
  writeFileSync(join(dossierTmp, 'serveur.js'), 'export const utilisateur = { demanderIa: async () => false, demanderIaAvec: async () => false };\n');
  writeFileSync(join(dossierTmp, 'ia-appareil.mjs'), iaJs!.replaceAll('./outils.js', './outils.js').replaceAll('./serveur.js', './serveur.js'));
  mod = (await import(pathToFileURL(join(dossierTmp, 'ia-appareil.mjs')).href)) as typeof mod;

  serveur = createServer((req, res) => {
    if (req.url === '/ok.gguf') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(CONTENU_VALIDE.length) });
      res.end(CONTENU_VALIDE);
      return;
    }
    if (req.url === '/coupe.gguf') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': '10000' });
      res.write(CONTENU_VALIDE.subarray(0, 12));
      setTimeout(() => req.socket.destroy(), 20);
      return;
    }
    if (req.url === '/geant-entete.gguf') {
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': String(50 * 1024 * 1024) });
      res.end(CONTENU_VALIDE);
      return;
    }
    if (req.url === '/geant-flux.gguf') {
      // Pas de Content-Length : envoie plus que tailleMaxOctets en flux
      res.writeHead(200, { 'content-type': 'application/octet-stream' });
      const bloc = Buffer.alloc(1024, 0x41);
      for (let i = 0; i < 16; i++) res.write(bloc);
      res.end();
      return;
    }
    if (req.url === '/redir-http.gguf') {
      res.writeHead(302, { location: 'http://exemple.fr/autre.gguf' });
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', () => ok()));
  const addr = serveur.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  if (serveur) await new Promise<void>((ok) => serveur.close(() => ok()));
  if (dossierTmp) rmSync(dossierTmp, { recursive: true, force: true });
});

describe('IA5 — Téléchargement vérifié par empreinte SHA-256', () => {
  it('télécharge un modèle valide, vérifie son SHA-256, le range et le réutilise', async () => {
    const stockage = creerStockageMemoire();
    const octets = await mod.telechargerModeleVerifie(
      { chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/ok.gguf`, sha256: SHA_VALIDE, tailleMaxOctets: 1024 * 1024, autoriserLocal: true },
      { stockage },
    );
    expect(Buffer.from(octets).equals(CONTENU_VALIDE)).toBe(true);
    expect(stockage.fichiers.size).toBe(1);
    const cle = [...stockage.fichiers.keys()][0]!;
    expect(cle).toContain(SHA_VALIDE);

    // Second appel : utilise le fichier rangé même si l'URL n'existe plus
    const relu = await mod.telechargerModeleVerifie(
      { chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/inexistant.gguf`, sha256: SHA_VALIDE, tailleMaxOctets: 1024 * 1024, autoriserLocal: true },
      { stockage },
    );
    expect(Buffer.from(relu).equals(CONTENU_VALIDE)).toBe(true);
  });

  it('refuse et efface un fichier déjà rangé dont le contenu a été altéré sur disque', async () => {
    const stockage = creerStockageMemoire();
    await mod.telechargerModeleVerifie(
      { chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/ok.gguf`, sha256: SHA_VALIDE, tailleMaxOctets: 1024 * 1024, autoriserLocal: true },
      { stockage },
    );
    const cle = [...stockage.fichiers.keys()][0]!;
    // Altération sur disque
    stockage.fichiers.set(cle, Buffer.from('corrompu'));
    // Avec une adresse en 404, doit détecter la corruption, effacer le fichier corrompu et échouer
    await expect(
      mod.telechargerModeleVerifie(
        { chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/inexistant.gguf`, sha256: SHA_VALIDE, tailleMaxOctets: 1024 * 1024, autoriserLocal: true },
        { stockage },
      ),
    ).rejects.toThrow();
    expect(stockage.fichiers.has(cle)).toBe(false);
  });

  it('refuse un fichier dont l’empreinte SHA-256 ne correspond pas et n’en laisse aucune trace', async () => {
    const stockage = creerStockageMemoire();
    await expect(
      mod.telechargerModeleVerifie(
        { chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/ok.gguf`, sha256: SHA_FAUX, tailleMaxOctets: 1024 * 1024, autoriserLocal: true },
        { stockage },
      ),
    ).rejects.toThrow(/empreinte/i);
    expect(stockage.fichiers.size).toBe(0);
  });

  it('refuse un téléchargement coupé avant la fin et efface le fichier temporaire', async () => {
    const stockage = creerStockageMemoire();
    await expect(
      mod.telechargerModeleVerifie(
        { chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/coupe.gguf`, sha256: SHA_VALIDE, tailleMaxOctets: 1024 * 1024, autoriserLocal: true },
        { stockage },
      ),
    ).rejects.toThrow();
    expect(stockage.fichiers.size).toBe(0);
  });

  it('refuse un fichier géant (Content-Length trop grand ET dépassement en cours de flux)', async () => {
    const stockage = creerStockageMemoire();
    await expect(
      mod.telechargerModeleVerifie(
        { chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/geant-entete.gguf`, sha256: SHA_VALIDE, tailleMaxOctets: 4096, autoriserLocal: true },
        { stockage },
      ),
    ).rejects.toThrow(/taille|volumineux|dépasse/i);
    expect(stockage.fichiers.size).toBe(0);

    await expect(
      mod.telechargerModeleVerifie(
        { chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/geant-flux.gguf`, sha256: SHA_VALIDE, tailleMaxOctets: 4096, autoriserLocal: true },
        { stockage },
      ),
    ).rejects.toThrow(/taille|volumineux|dépasse/i);
    expect(stockage.fichiers.size).toBe(0);
  });

  it('refuse toute adresse non https (http:// distante, file://, redirection vers http://) et toute empreinte invalide', async () => {
    const stockage = creerStockageMemoire();
    await expect(
      mod.telechargerModeleVerifie({ chemin: 'modeles/petit.gguf', adresse: 'http://exemple.fr/petit.gguf', sha256: SHA_VALIDE }, { stockage }),
    ).rejects.toThrow(/https/i);
    await expect(
      mod.telechargerModeleVerifie({ chemin: 'modeles/petit.gguf', adresse: 'file:///etc/passwd', sha256: SHA_VALIDE }, { stockage }),
    ).rejects.toThrow(/https/i);
    await expect(
      mod.telechargerModeleVerifie({ chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/redir-http.gguf`, sha256: SHA_VALIDE, autoriserLocal: true }, { stockage }),
    ).rejects.toThrow(/https|redirection/i);
    await expect(
      mod.telechargerModeleVerifie({ chemin: 'modeles/petit.gguf', adresse: 'https://exemple.fr/petit.gguf', sha256: 'pas-un-sha' }, { stockage }),
    ).rejects.toThrow(/empreinte/i);
    await expect(
      mod.telechargerModeleVerifie({ chemin: 'modeles/petit.gguf', adresse: 'https://exemple.fr/petit.gguf' }, { stockage }),
    ).rejects.toThrow(/empreinte/i);
  });

  it('valide strictement la réponse structurée « comme » sur l’appareil', () => {
    const schema = {
      type: 'object',
      properties: {
        produit: { type: 'string', minLength: 1 },
        quantite: { type: 'integer', minimum: 1, maximum: 10 },
        urgent: { type: 'boolean' },
      },
      required: ['produit', 'quantite', 'urgent'],
      additionalProperties: false,
    };
    expect(mod.ecartAuSchema({ produit: 'vélo', quantite: 3, urgent: true }, schema)).toBeUndefined();
    expect(mod.ecartAuSchema({ produit: 'vélo', quantite: 3, urgent: true, role: 'admin' }, schema)).toMatch(/en trop/);
    expect(mod.ecartAuSchema(JSON.parse('{"produit":"v","quantite":1,"urgent":false,"__proto__":{"a":1}}'), schema)).toMatch(/en trop/);
    expect(mod.ecartAuSchema({ produit: 'vélo', quantite: 2.5, urgent: true }, schema)).toMatch(/entier/);
    expect(mod.ecartAuSchema({ produit: 'vélo', quantite: 12, urgent: true }, schema)).toMatch(/10/);
    expect(mod.ecartAuSchema({ produit: '', quantite: 1, urgent: false }, schema)).toMatch(/caractère|vide|court/);
  });
});

/** Un stockage en flux (comme l'OPFS du navigateur) avec un quota : une écriture qui le dépasse est refusée. */
function stockageFlux(quota: number, avecRenommer: boolean) {
  const fichiers = new Map<string, Uint8Array>();
  const total = () => [...fichiers.values()].reduce((n, f) => n + f.length, 0);
  let maximum = 0;
  const s = {
    fichiers,
    get maximum() { return maximum; },
    ouvertures: 0,
    async lireFichier(nom: string) { const f = fichiers.get(nom); return f ? new Blob([f]) : null; },
    async ouvrirEcriture(nom: string) {
      s.ouvertures++;
      fichiers.set(nom, new Uint8Array(0));
      return {
        ecrire: async (m: Uint8Array) => {
          if (total() + m.byteLength > quota) throw Object.assign(new Error('quota dépassé'), { name: 'QuotaExceededError' });
          const avant = fichiers.get(nom)!;
          const n = new Uint8Array(avant.length + m.byteLength);
          n.set(avant);
          n.set(m, avant.length);
          fichiers.set(nom, n);
          maximum = Math.max(maximum, total());
        },
        fermer: async () => {},
        abandonner: async () => { fichiers.delete(nom); },
      };
    },
    async lire(nom: string) { return fichiers.get(nom) ?? null; },
    async ecrire(nom: string, octets: Uint8Array) { fichiers.set(nom, new Uint8Array(octets)); },
    async effacer(nom: string) { fichiers.delete(nom); },
    ...(avecRenommer ? { async renommer(de: string, vers: string) { const f = fichiers.get(de); if (!f) throw new Error('absent'); fichiers.delete(vers); fichiers.set(vers, f); fichiers.delete(de); return true; } } : {}),
  };
  return s;
}

describe('IA9 (D7) — le modèle vérifié est renommé, pas copié : il ne prend jamais deux fois sa taille', () => {
  it('avec un quota d’une fois et demie la taille du modèle, le téléchargement réussit et le fichier final est seul', async () => {
    const stockage = stockageFlux(Math.floor(CONTENU_VALIDE.length * 1.5), true);
    const r = await (mod.telechargerModeleVerifie as any)({ chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/ok.gguf`, sha256: SHA_VALIDE, autoriserLocal: true }, { stockage, retournerBlob: true });
    expect(r.size).toBe(CONTENU_VALIDE.length);
    expect([...stockage.fichiers.keys()]).toEqual([`${SHA_VALIDE}.gguf`]);
    expect(stockage.maximum).toBe(CONTENU_VALIDE.length);
    expect(stockage.ouvertures).toBe(1);
  });

  it('sans renommage (navigateur plus ancien), la copie reste possible quand la place suffit', async () => {
    const stockage = stockageFlux(CONTENU_VALIDE.length * 3, false);
    const r = await (mod.telechargerModeleVerifie as any)({ chemin: 'modeles/petit.gguf', adresse: `${baseUrl}/ok.gguf`, sha256: SHA_VALIDE, autoriserLocal: true }, { stockage, retournerBlob: true });
    expect(r.size).toBe(CONTENU_VALIDE.length);
    expect([...stockage.fichiers.keys()]).toEqual([`${SHA_VALIDE}.gguf`]);
  });
});
