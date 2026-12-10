import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { NOM_TELECHARGEMENT_SWIFT, TELECHARGEMENT_BORNE_SWIFT } from '../src/cibles/apple/telechargement.js';

/**
 * IA9 (défaut D5) : sur Apple, le modèle d'une IA de l'appareil (IA5) et celui de la transcription (IA7) se téléchargent
 * en flux, bornés. Le Swift produit est compilé par swiftc et lancé contre un faux serveur local : un modèle juste, un
 * serveur qui n'annonce pas sa taille et envoie sans fin, une taille annoncée trop grande, un transfert coupé, une
 * redirection vers une adresse qui n'est pas sûre, un refus du serveur.
 */

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const swiftDisponible = () => process.platform === 'darwin' && spawnSync(SWIFTC, ['--version']).status === 0;

const PRINCIPAL = `import Foundation

let args = CommandLine.arguments
let url = URL(string: args[1])!
let destination = URL(fileURLWithPath: args[2])
let tailleMax = Int64(args[3])!
let sure: @Sendable (URL) -> Bool = { u in
    let schema = (u.scheme ?? "").lowercased()
    if schema == "https" { return true }
    return schema == "http" && (u.host == "127.0.0.1" || u.host == "localhost")
}
var sortie: [String: Any] = [:]
do {
    let r = try await TelechargementBorneHumalis.telecharger(url, vers: destination, tailleMax: tailleMax, estSure: sure)
    sortie = ["ok": true, "empreinte": r.empreinte, "octets": r.octets]
} catch let refus as RefusTelechargementHumalis {
    sortie = ["ok": false, "refus": "\\(refus)"]
} catch {
    sortie = ["ok": false, "refus": "autre"]
}
sortie["existe"] = FileManager.default.fileExists(atPath: destination.path)
print(String(data: try JSONSerialization.data(withJSONObject: sortie), encoding: .utf8)!)
`;

describe.skipIf(!swiftDisponible())('D5 — téléchargement borné des modèles sur Apple (Swift compilé)', () => {
  let dossier = '';
  let binaire = '';
  let serveur: Server;
  let base = '';
  const MODELE = Buffer.alloc(100_000, 7);
  let envoyesFleuve = 0;

  beforeAll(async () => {
    dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-telechargement-swift-'));
    writeFileSync(join(dossier, 'TelechargementBorne.swift'), TELECHARGEMENT_BORNE_SWIFT);
    writeFileSync(join(dossier, 'main.swift'), PRINCIPAL);
    binaire = join(dossier, 'essai');
    const r = spawnSync(SWIFTC, ['-swift-version', '6', join(dossier, 'TelechargementBorne.swift'), join(dossier, 'main.swift'), '-o', binaire], { encoding: 'utf8' });
    expect(r.status, r.stderr).toBe(0);
    serveur = createServer((req, res) => {
      if (req.url === '/exact') { res.writeHead(200, { 'content-length': MODELE.length }); res.end(MODELE); return; }
      if (req.url === '/fleuve') {
        // Aucune taille annoncée, des morceaux sans fin (jusqu'à 200 Mo) : le client doit couper.
        res.writeHead(200, { 'content-type': 'application/octet-stream' });
        const morceau = Buffer.alloc(64 * 1024, 1);
        const envoyer = () => {
          while (envoyesFleuve < 200 * 1024 * 1024) {
            envoyesFleuve += morceau.length;
            if (!res.write(morceau)) { res.once('drain', envoyer); return; }
          }
          res.end();
        };
        res.on('close', () => { envoyesFleuve = -envoyesFleuve; });
        envoyer();
        return;
      }
      if (req.url === '/annonce') { res.writeHead(200, { 'content-length': 50 * 1024 * 1024 }); res.write(Buffer.alloc(1024)); return; }
      if (req.url === '/coupe') { res.writeHead(200, { 'content-length': MODELE.length }); res.write(MODELE.subarray(0, 40_000)); setTimeout(() => res.socket?.destroy(), 50); return; }
      if (req.url === '/redirige') { res.writeHead(302, { location: 'http://10.255.255.1/modele.gguf' }); res.end(); return; }
      if (req.url === '/redirige-sure') { res.writeHead(302, { location: '/exact' }); res.end(); return; }
      res.writeHead(404); res.end();
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${(serveur.address() as { port: number }).port}`;
  }, 300_000);

  afterAll(async () => {
    await new Promise<void>((ok) => (serveur ? serveur.close(() => ok()) : ok()));
    if (dossier) rmSync(dossier, { recursive: true, force: true });
  });

  /** Lance le binaire (sans bloquer le faux serveur, qui tourne dans ce processus). */
  const telecharger = (chemin: string, tailleMax: number) =>
    new Promise<{ ok: boolean; empreinte?: string; octets?: number; refus?: string; existe: boolean }>((ok, ko) => {
      const destination = join(dossier, chemin.replace(/\W/g, '') + '.part');
      const p = spawn(binaire, [base + chemin, destination, String(tailleMax)]);
      let sortie = '';
      p.stdout.on('data', (d) => { sortie += d; });
      p.on('error', ko);
      p.on('close', () => { try { ok(JSON.parse(sortie)); } catch { ko(new Error('sortie illisible : ' + sortie)); } });
    });

  it('un modèle juste : empreinte calculée en flux, fichier gardé', async () => {
    const r = await telecharger('/exact', 1024 * 1024);
    expect(r).toMatchObject({ ok: true, octets: MODELE.length, existe: true, empreinte: createHash('sha256').update(MODELE).digest('hex') });
    expect(statSync(join(dossier, 'exact.part')).size).toBe(MODELE.length);
  }, 60_000);

  it('un serveur qui n’annonce pas sa taille et envoie sans fin : coupé au-delà de la taille maximale, rien ne reste', async () => {
    const r = await telecharger('/fleuve', 1024 * 1024);
    expect(r).toMatchObject({ ok: false, refus: 'tropGrand', existe: false });
    // Le serveur a été coupé bien avant ses 200 Mo (le client n'a pas tout écrit sur le disque).
    expect(envoyesFleuve).toBeLessThan(0);
    expect(-envoyesFleuve).toBeLessThan(64 * 1024 * 1024);
  }, 60_000);

  it('une taille annoncée trop grande est refusée avant de rien écrire', async () => {
    expect(await telecharger('/annonce', 1024 * 1024)).toMatchObject({ ok: false, refus: 'tropGrand', existe: false });
  }, 60_000);

  it('un transfert coupé avant la fin est refusé et effacé', async () => {
    const r = await telecharger('/coupe', 1024 * 1024);
    expect(r.ok).toBe(false);
    expect(['interrompu', 'reseau']).toContain(r.refus);
    expect(r.existe).toBe(false);
  }, 60_000);

  it('une redirection vers une adresse qui n’est pas sûre est refusée ; vers une adresse sûre, suivie', async () => {
    expect(await telecharger('/redirige', 1024 * 1024)).toMatchObject({ ok: false, refus: 'redirection', existe: false });
    expect(await telecharger('/redirige-sure', 1024 * 1024)).toMatchObject({ ok: true, octets: MODELE.length });
  }, 60_000);

  it('un refus du serveur garde son statut', async () => {
    expect(await telecharger('/absent', 1024 * 1024)).toMatchObject({ ok: false, refus: 'statut(404)', existe: false });
  }, 60_000);
});

describe('D5 — les deux téléchargements Apple passent par le téléchargement borné', () => {
  it('IaAppareil.swift (IA5) et Parole.swift (IA7) l’appellent, et le fichier est produit avec eux', () => {
    const source = `ia "locale" sur l'appareil avec le modele "modeles/petit.gguf"

page "notes" :
    titre "Notes"
    variable note = rien
    variable dit = ""
    variable resume = ""
    texte dit
    bouton "Dicter"
    bouton "Résumer"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans dit
    quand l'utilisateur clique sur "Résumer" :
        demander a ia "locale" "Résume : {dit}" dans resume
`;
    const { application, diagnostics } = compiler(source);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const sha = 'a'.repeat(64);
    const modelesIa = {
      'modeles/petit.gguf': { adresse: 'https://exemple.fr/petit.gguf', sha256: sha, tailleMaxMo: 10 },
      'modeles/ggml-base-q5_1.bin': { adresse: 'https://exemple.fr/ggml.bin', sha256: sha, tailleMaxMo: 10, pour: 'transcrire' },
    };
    const { fichiers } = genererProjetApple(application!, { nom: 'notes', source: 'notes.humalis', modelesIa, whisperApple: true } as never);
    const lire = (fin: string) => [...fichiers.entries()].find(([chemin]) => chemin.endsWith('/' + fin))?.[1] as string | undefined;
    const ia = lire('Humalis/IaAppareil.swift')!;
    const parole = lire('Humalis/Parole.swift')!;
    expect(lire(NOM_TELECHARGEMENT_SWIFT)).toBe(TELECHARGEMENT_BORNE_SWIFT);
    for (const code of [ia, parole]) {
      expect(code).toContain('TelechargementBorneHumalis.telecharger(');
      expect(code).not.toContain('session.download(from:');
    }
  });
});

// Garde-fou : l'aide ne doit pas exister sans raison dans un projet sans modèle.
describe('D5 — pas de fichier de téléchargement sans modèle', () => {
  it('une application sans IA de l’appareil ni transcription ne reçoit pas TelechargementBorne.swift', () => {
    const { application } = compiler('page "a" :\n    titre "A"\n');
    const { fichiers } = genererProjetApple(application!, { nom: 'a', source: 'a.humalis' } as never);
    expect([...fichiers.keys()].some((chemin) => chemin.endsWith('/' + NOM_TELECHARGEMENT_SWIFT))).toBe(false);
  });
});
