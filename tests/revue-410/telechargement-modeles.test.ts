import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { outilsJvm } from '../aide-kotlin-jvm.js';

/**
 * Revue 4.1.0 — Constat 3 (Attaquant 3 : téléchargement de modèles Apple et Android).
 * Exécute le vrai code produit (`TelechargementBorne.swift` + `Parole.swift` + `IaAppareil.swift`, et `Parole.kt`
 * sur JVM) :
 * - téléchargements concurrents sur le même modèle (pas d'écrasement ni d'effacement mutuel de .part / final) ;
 * - empreinte `sha256` non hexadécimale (`../piege`) refusée avant d'écrire hors du dossier ;
 * - redirection infinie (> 5 sauts) refusée ;
 * - tailleMax <= 0 ou URL initiale non sûre refusée dans TelechargementBorneHumalis ;
 * - `autoriserLocal = false` sur Android `ModeleTranscriptionHumalis` refusant `http://127.0.0.1` / `10.0.2.2` ;
 * - témoin sain : gros modèle légitime (12 Mo en flux, avec accents/crochets dans le chemin et redirection HTTPS/locale sûre).
 */

const SOURCE_PAROLE = `page "dictee" :
    titre "Dictée"
    variable note = rien
    variable texte_dit = ""
    bouton "Dicter"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans texte_dit
`;

const SOURCE_IA = `ia "maison" sur l'appareil

page "notes" :
    titre "Notes"
    variable resume = ""
    bouton "Go"
    quand l'utilisateur clique sur "Go" :
        demander a ia "maison" "Résume" dans resume
`;

const GROS_MODELE = Buffer.alloc(12 * 1024 * 1024, 0x5a);
const SHA_GROS = createHash('sha256').update(GROS_MODELE).digest('hex');

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const swiftDisponible = () => process.platform === 'darwin' && spawnSync(SWIFTC, ['--version']).status === 0;
const OUTILS_JVM = outilsJvm(true);
const raisonJvm = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

function lancerProcessus(cmd: string, args: string[], opts: { cwd?: string; env?: NodeJS.ProcessEnv; timeoutMs?: number } = {}) {
  return new Promise<{ status: number | null; stdout: string; stderr: string; timeout?: boolean }>((resolve) => {
    const p = spawn(cmd, args, { cwd: opts.cwd, env: opts.env });
    let stdout = '';
    let stderr = '';
    let expire = false;
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    const minuteur = setTimeout(() => { expire = true; p.kill('SIGKILL'); }, opts.timeoutMs ?? 20_000);
    p.on('close', (status) => { clearTimeout(minuteur); resolve({ status, stdout, stderr, timeout: expire }); });
  });
}

describe('Revue 4.1.0 — Constat 3 : téléchargement sûr et concurrent des modèles', () => {
  let serveur: Server;
  let base = '';
  let demandesGros = 0;

  beforeAll(async () => {
    serveur = createServer((req, res) => {
      const url = req.url ?? '';
      if (url.startsWith('/gros-lent')) {
        demandesGros += 1;
        res.writeHead(200, { 'content-length': String(GROS_MODELE.length), 'content-type': 'application/octet-stream' });
        const moitie = GROS_MODELE.subarray(0, GROS_MODELE.length / 2);
        const suite = GROS_MODELE.subarray(GROS_MODEFAIT());
        function GROS_MODEFAIT() { return GROS_MODELE.length / 2; }
        res.write(moitie);
        setTimeout(() => { res.end(suite); }, 120);
        return;
      }
      if (url.startsWith('/gros-redirige')) {
        res.writeHead(302, { location: '/gros-lent' });
        res.end();
        return;
      }
      if (url.startsWith('/boucle')) {
        const n = Number(url.split('n=')[1] ?? '0');
        res.writeHead(302, { location: `/boucle?n=${n + 1}` });
        res.end();
        return;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((ok) => serveur.listen(0, '127.0.0.1', ok));
    base = `http://127.0.0.1:${(serveur.address() as { port: number }).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((ok) => serveur.close(() => ok()));
  });

  it.skipIf(!swiftDisponible())('Apple : sérialise la concurrence, bloque sha256 traversal, boucle de redirection, tailleMax <= 0 et URL initiale non sûre ; passe gros modèle sain', async () => {
    const appParole = compiler(SOURCE_PAROLE).application!;
    const appIa = compiler(SOURCE_IA).application!;
    const modelesParoleOk = { 'modeles/ggml [fr].bin': { adresse: `${base}/gros-redirige`, sha256: SHA_GROS, tailleMaxMo: 20, pour: 'transcrire' as const } };
    const modelesParolePiege = { 'modeles/ggml.bin': { adresse: `${base}/gros-lent`, sha256: '../piege', tailleMaxMo: 20, pour: 'transcrire' as const } };
    const modelesIaOk = { 'modeles/gros [fr].gguf': { adresse: `${base}/gros-lent`, sha256: SHA_GROS, tailleMaxMo: 20 } };

    const genOk = genererProjetApple(appParole, { nom: 'parole', source: 'parole.humalis', modelesIa: modelesParoleOk, whisperApple: true } as never).fichiers;
    const genPiege = genererProjetApple(appParole, { nom: 'parole', source: 'parole.humalis', modelesIa: modelesParolePiege, whisperApple: true } as never).fichiers;
    const genIa = genererProjetApple(appIa, { nom: 'ia', source: 'ia.humalis', modelesIa: modelesIaOk } as never).fichiers;

    const lire = (m: Map<string, string | Uint8Array>, fin: string) => [...m.entries()].find(([k]) => k.endsWith('/' + fin))![1] as string;
    const telechargementSwift = lire(genOk, 'TelechargementBorne.swift');
    const paroleOk = lire(genOk, 'Parole.swift');
    const parolePiege = lire(genPiege, 'Parole.swift')
      .replace('enum ModeleTranscriptionHumalis', 'enum ModelePiegeHumalis')
      .replaceAll('ModeleTranscriptionHumalis.', 'ModelePiegeHumalis.');
    const iaSwift = lire(genIa, 'IaAppareil.swift');

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-dl-swift-'));
    const home = join(dossier, 'home');
    mkdirSync(home, { recursive: true });
    const appSupport = join(home, 'Library', 'Application Support', 'HumalisModeles');

    try {
      writeFileSync(join(dossier, 'Valeurs.swift'), lire(genOk, 'Valeurs.swift'));
      writeFileSync(join(dossier, 'Formats.swift'), lire(genOk, 'Formats.swift'));
      writeFileSync(join(dossier, 'Stubs.swift'), `import Foundation
struct FichierChoisi: Sendable { let nom: String; let taille: Double; let type: String; let apercu: String?; let mime: String; let url: URL }
enum GenreMessage { case info, erreur, avertissement, reussite }
@MainActor enum Messages { static let commun = MessagesImpl() }
@MainActor final class MessagesImpl { func afficher(_ t: String, _ g: GenreMessage) {} }
`);
      writeFileSync(join(dossier, 'TelechargementBorne.swift'), telechargementSwift);
      writeFileSync(join(dossier, 'Parole.swift'), paroleOk);
      writeFileSync(join(dossier, 'IaAppareil.swift'), iaSwift);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation

var out: [String: Any] = [:]

// 1. Téléchargement direct TelechargementBorneHumalis : tailleMax <= 0, URL initiale non sûre, >5 redirections
let destTmp = FileManager.default.temporaryDirectory.appendingPathComponent("dl-direct-\\(UUID().uuidString).part")
do {
    _ = try await TelechargementBorneHumalis.telecharger(URL(string: "${base}/gros-lent")!, vers: destTmp, tailleMax: 0, estSure: { _ in true })
    out["tailleZero"] = "ok"
} catch { out["tailleZero"] = "refuse" }

do {
    _ = try await TelechargementBorneHumalis.telecharger(URL(string: "${base}/gros-lent")!, vers: destTmp, tailleMax: 1024, estSure: { _ in false })
    out["urlInitialeNonSure"] = "ok"
} catch { out["urlInitialeNonSure"] = "refuse" }

do {
    _ = try await TelechargementBorneHumalis.telecharger(URL(string: "${base}/boucle?n=0")!, vers: destTmp, tailleMax: 1024, estSure: { _ in true })
    out["boucleRedir"] = "ok"
} catch { out["boucleRedir"] = "refuse" }

// 2. Traversée dans sha256 pour ModelePiegeHumalis
do {
    _ = try await ModelePiegeHumalis.cheminVerifie()
    out["shaTraversee"] = "ok"
} catch { out["shaTraversee"] = "refuse" }

// 3. Concurrence sur le gros modèle sain (12 Mo, 4 tâches en parallèle)
var cheminsBin: [String] = []
let resConc = await withTaskGroup(of: String?.self) { groupe in
    for _ in 0..<4 {
        groupe.addTask {
            do {
                let u = try await ModeleTranscriptionHumalis.cheminVerifie()
                return FileManager.default.fileExists(atPath: u.path) ? u.path : nil
            } catch {
                return nil
            }
        }
    }
    var n = 0
    for await chemin in groupe {
        if let chemin {
            n += 1
            cheminsBin.append(chemin)
        }
    }
    return n
}
out["concurrenceOk"] = resConc
out["cheminBin"] = cheminsBin.first ?? ""

// 4. Concurrence sur IaAppareil.telechargerModeleVerifie
var cheminsGguf: [String] = []
let resIaConc = await withTaskGroup(of: String?.self) { groupe in
    for _ in 0..<4 {
        groupe.addTask {
            do {
                let u = try await IaAppareil.commun.telechargerModeleVerifie(ReglageModeleIa(chemin: "modeles/gros [fr].gguf", adresse: "${base}/gros-lent", sha256: "${SHA_GROS}", tailleMaxOctets: 20 * 1024 * 1024))
                return FileManager.default.fileExists(atPath: u.path) ? u.path : nil
            } catch {
                return nil
            }
        }
    }
    var n = 0
    for await chemin in groupe {
        if let chemin {
            n += 1
            cheminsGguf.append(chemin)
        }
    }
    return n
}
out["iaConcurrenceOk"] = resIaConc
out["cheminGguf"] = cheminsGguf.first ?? ""

print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
`);

      // Simplifier ParolePiege.swift proprement en ne gardant que ModelePiegeHumalis
      const debutMod = parolePiege.indexOf('enum ModelePiegeHumalis');
      const finMod = parolePiege.indexOf('\nenum TranscriptionWhisperHumalis', debutMod);
      writeFileSync(join(dossier, 'ParolePiege.swift'), `import Foundation\nimport CryptoKit\n#if canImport(Speech) && !os(tvOS) && !os(watchOS)\n${parolePiege.slice(debutMod, finMod)}\n#endif\n`);

      const comp = spawnSync(SWIFTC, [
        '-swift-version', '6', '-o', join(dossier, 'essai'),
        join(dossier, 'Valeurs.swift'), join(dossier, 'Formats.swift'), join(dossier, 'Stubs.swift'), join(dossier, 'TelechargementBorne.swift'), join(dossier, 'Parole.swift'), join(dossier, 'ParolePiege.swift'), join(dossier, 'IaAppareil.swift'), join(dossier, 'main.swift'),
      ], { encoding: 'utf8' });
      expect(comp.status, comp.stderr).toBe(0);

      // Une application fermée pendant un téléchargement a laissé ses partiels : ils sont repris, jamais ajoutés.
      mkdirSync(appSupport, { recursive: true });
      for (const reste of [`${SHA_GROS}.bin.part`, `${SHA_GROS}.gguf.part`]) writeFileSync(join(appSupport, reste), 'coupé en route');
      demandesGros = 0;
      const exec = await lancerProcessus(join(dossier, 'essai'), [], { env: { ...process.env, HOME: home, CFFIXED_USER_HOME: home }, timeoutMs: 20_000 });
      expect(exec.timeout, exec.stderr).toBe(false);
      expect(exec.status, exec.stderr).toBe(0);
      const res = JSON.parse(exec.stdout) as Record<string, unknown>;
      expect(res.tailleZero).toBe('refuse');
      expect(res.urlInitialeNonSure).toBe('refuse');
      expect(res.boucleRedir).toBe('refuse');
      expect(res.shaTraversee).toBe('refuse');
      expect(existsSync(join(home, 'Library', 'Application Support', 'piege.bin'))).toBe(false);
      expect(res.concurrenceOk).toBe(4);
      expect(res.iaConcurrenceOk).toBe(4);
      // Rien n'est rangé dans le vrai dossier de la personne, et aucun partiel ne reste.
      expect(readdirSync(appSupport).sort()).toEqual([`${SHA_GROS}.bin`, `${SHA_GROS}.gguf`]);
      const cheminBin = String(res.cheminBin ?? '');
      const cheminGguf = String(res.cheminGguf ?? '');
      try {
        expect(existsSync(cheminBin)).toBe(true);
        expect(readFileSync(cheminBin).equals(GROS_MODELE)).toBe(true);
        expect(existsSync(cheminGguf)).toBe(true);
        expect(readFileSync(cheminGguf).equals(GROS_MODELE)).toBe(true);
      } finally {
        if (cheminBin) rmSync(cheminBin, { force: true });
        if (cheminGguf) rmSync(cheminGguf, { force: true });
      }
      // En plus de réussir, la sérialisation évite de retélécharger 4 fois le même modèle en parallèle.
      expect(demandesGros).toBeLessThanOrEqual(2);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(raisonJvm !== undefined)(`Android (JVM${raisonJvm ? ' — sauté : ' + raisonJvm : ''}) : refuse sha256 traversal, http local si autoriserLocal=false, et sérialise la concurrence sur gros modèle`, async () => {
    const appParole = compiler(SOURCE_PAROLE).application!;
    const modelesOk = { 'modeles/ggml [fr].bin': { adresse: `${base}/gros-redirige`, sha256: SHA_GROS, tailleMaxMo: 20, pour: 'transcrire' as const } };
    const modelesPiegeSha = { 'modeles/ggml.bin': { adresse: `${base}/gros-lent`, sha256: '../piege', tailleMaxMo: 20, pour: 'transcrire' as const } };
    const modelesDistantHttp = { 'modeles/ggml.bin': { adresse: `${base}/gros-lent`, sha256: SHA_GROS, tailleMaxMo: 20, pour: 'transcrire' as const } };

    const lireParole = (modelesIa: Record<string, unknown>) => {
      const f = genererProjetAndroid(appParole, { nom: 'parole', source: 'parole.humalis', modelesIa, whisperAndroid: true } as never).fichiers;
      return [...f.entries()].find(([k]) => k.endsWith('/Parole.kt'))![1] as string;
    };

    const paroleOk = lireParole(modelesOk).replace('http://10.0.2.2', 'http://127.0.0.1');
    const parolePiege = lireParole(modelesPiegeSha)
      .replace('object ModeleTranscriptionHumalis', 'object ModelePiegeSha')
      .replaceAll('ModeleTranscriptionHumalis.', 'ModelePiegeSha.');
    // Modèle local sans flag autoriserLocal (ex. redirection ou mauvaise config avec autoriserLocal = false)
    const paroleLocalInterdit = lireParole({ 'modeles/ggml.bin': { adresse: 'https://exemple.fr/modele.bin', sha256: SHA_GROS, tailleMaxMo: 20, pour: 'transcrire' as const } })
      .replace('https://exemple.fr/modele.bin', `${base}/gros-lent`)
      .replace('object ModeleTranscriptionHumalis', 'object ModeleLocalInterdit')
      .replaceAll('ModeleTranscriptionHumalis.', 'ModeleLocalInterdit.');

    const extraireModele = (code: string, nomObjet: string) => {
      const i = code.indexOf(`object ${nomObjet}`);
      const fin = code.indexOf('\nobject TranscriptionWhisperHumalis', i);
      return code.slice(i, fin);
    };

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-dl-kt-'));
    const filesDir = join(dossier, 'files');
    mkdirSync(join(filesDir, 'humalis_modeles'), { recursive: true });
    writeFileSync(join(filesDir, 'humalis_modeles', `${SHA_GROS}.bin.part`), 'coupé en route');
    try {
      const outils = OUTILS_JVM as Exclude<typeof OUTILS_JVM, { raison: string }>;
      writeFileSync(join(dossier, 'Essai.kt'), `package local.humalis.parole
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

object Appli { val contexte = Contexte(File(${JSON.stringify(filesDir)})) }
class Contexte(val filesDir: File)
class ErreurParoleHumalis(message: String) : Exception(message)

${extraireModele(paroleOk, 'ModeleTranscriptionHumalis')}
${extraireModele(parolePiege, 'ModelePiegeSha')}
${extraireModele(paroleLocalInterdit, 'ModeleLocalInterdit')}

fun main() {
    val shaTraversee = try { ModelePiegeSha.cheminVerifie(); "ok" } catch (_: Exception) { "refuse" }
    val localInterdit = try { ModeleLocalInterdit.cheminVerifie(); "ok" } catch (_: Exception) { "refuse" }

    val pool = Executors.newFixedThreadPool(4)
    val taches = (0 until 4).map {
        pool.submit<Boolean> {
            try { ModeleTranscriptionHumalis.cheminVerifie().exists() } catch (_: Exception) { false }
        }
    }
    pool.shutdown()
    pool.awaitTermination(20, TimeUnit.SECONDS)
    val concurrenceOk = taches.count { it.get() }
    println("{\\"shaTraversee\\":\\"$shaTraversee\\",\\"localInterdit\\":\\"$localInterdit\\",\\"concurrenceOk\\":$concurrenceOk}")
}
`);
      const comp = spawnSync(outils.commande, [...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(comp.status, comp.stderr).toBe(0);

      demandesGros = 0;
      const exec = await lancerProcessus(outils.java, ['-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.parole.EssaiKt'], { cwd: dossier, timeoutMs: 25_000 });
      expect(exec.timeout, exec.stderr).toBe(false);
      expect(exec.status, exec.stderr).toBe(0);
      const res = JSON.parse(exec.stdout) as Record<string, unknown>;
      expect(res.shaTraversee).toBe('refuse');
      expect(existsSync(join(filesDir, 'piege.bin'))).toBe(false);
      expect(res.localInterdit).toBe('refuse');
      expect(res.concurrenceOk).toBe(4);
      expect(readFileSync(join(filesDir, 'humalis_modeles', `${SHA_GROS}.bin`)).equals(GROS_MODELE)).toBe(true);
      expect(readdirSync(join(filesDir, 'humalis_modeles'))).toEqual([`${SHA_GROS}.bin`]);
      expect(demandesGros).toBeLessThanOrEqual(1);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});