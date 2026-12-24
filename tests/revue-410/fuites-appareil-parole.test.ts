import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { EXTRACTION_DONNEES, SAUVEGARDE } from '../../src/cibles/android/gradle.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { CAPTURES } from '../../src/cibles/apple/captures.js';
import { outilsJvm } from '../aide-kotlin-jvm.js';

/**
 * Revue 4.1.0 — Constat 4 (Attaquant 4 : fuites de parole/conversations en clair, sauvegardes Android, micro/caméra restés ouverts).
 * Exécute le vrai code produit (`Parole.swift`, `Captures.swift`, `Parole.kt` sur JVM) et contrôle les XML Android générés.
 */

const SOURCE_PAROLE = `page "dictee" :
    titre "Dictée"
    variable note = rien
    variable dit = ""
    bouton "Dicter"
    bouton "Dire"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans dit
    quand l'utilisateur clique sur "Dire" :
        lire a voix haute "Message privé [confidentiel]"
`;

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const swiftDisponible = () => process.platform === 'darwin' && spawnSync(SWIFTC, ['--version']).status === 0;
const OUTILS_JVM = outilsJvm(true);
const raisonJvm = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

function lancerProcessus(cmd: string, args: string[], opts: { cwd?: string; timeoutMs?: number } = {}) {
  return new Promise<{ status: number | null; stdout: string; stderr: string; timeout?: boolean }>((resolve) => {
    const p = spawn(cmd, args, { cwd: opts.cwd });
    let stdout = '';
    let stderr = '';
    let expire = false;
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    const minuteur = setTimeout(() => { expire = true; p.kill('SIGKILL'); }, opts.timeoutMs ?? 8000);
    p.on('close', (status) => { clearTimeout(minuteur); resolve({ status, stdout, stderr, timeout: expire }); });
  });
}

describe('Revue 4.1.0 — Constat 4 : pas de fuite journaux, sauvegardes ou micro/caméra ouverts', () => {
  it('Android (sauvegarde.xml et extraction_donnees.xml) : exclut humalis_agents et humalis_modeles des sauvegardes', () => {
    const app = compiler(SOURCE_PAROLE).application!;
    const { fichiers } = genererProjetAndroid(app, { nom: 'parole', source: 'parole.humalis' });
    const sauvegarde = fichiers.get('app/src/main/res/xml/sauvegarde.xml') ?? SAUVEGARDE;
    const extraction = fichiers.get('app/src/main/res/xml/extraction_donnees.xml') ?? EXTRACTION_DONNEES;

    expect(sauvegarde).toContain('path="humalis.coffre.xml"');
    expect(sauvegarde).toContain('domain="file" path="humalis_agents"');
    expect(sauvegarde).toContain('domain="file" path="humalis_modeles"');

    const cloud = extraction.slice(extraction.indexOf('<cloud-backup>'), extraction.indexOf('</cloud-backup>'));
    const transfer = extraction.slice(extraction.indexOf('<device-transfer>'), extraction.indexOf('</device-transfer>'));
    for (const section of [cloud, transfer]) {
      expect(section).toContain('path="humalis.coffre.xml"');
      expect(section).toContain('domain="file" path="humalis_agents"');
      expect(section).toContain('domain="file" path="humalis_modeles"');
    }
  });

  it.skipIf(!swiftDisponible())('Apple (Parole.swift et Captures.swift compilés) : aucun texte dit dans NSLog, fermeture caméra/micro propre', async () => {
    const app = compiler(SOURCE_PAROLE).application!;
    const { fichiers } = genererProjetApple(app, { nom: 'parole', source: 'parole.humalis' });
    const paroleSwift = [...fichiers.entries()].find(([k]) => k.endsWith('/Parole.swift'))![1] as string;
    expect(paroleSwift).not.toMatch(/NSLog\([^)]*transcrire\s*:\s*\\\(texte\)/);
    expect(paroleSwift).not.toMatch(/NSLog\([^)]*lire a voix haute[^)]*\\\(propre\)/);

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-fuites-swift-'));
    try {
      // 1. Exécuter Parole.swift et Captures.swift compilés avec swiftc -swift-version 6
      const capturesTestable = CAPTURES
        .replace('@MainActor private final class Enregistreur:', '@MainActor final class Enregistreur:')
        .replace('    private func bougerSession(', '    func bougerSession(')
        .replace('    init(video: Bool) {\n        self.video = video\n        super.init()\n    }', '    init(video: Bool, session: AVCaptureSession = AVCaptureSession()) {\n        self.video = video\n        self.session = session\n        super.init()\n    }')
        .replace('    let session = AVCaptureSession()', '    let session: AVCaptureSession');
      expect(capturesTestable).toContain('.onDisappear');

      writeFileSync(join(dossier, 'Stubs.swift'), `import SwiftUI
struct FichierChoisi: Sendable { let nom: String; let taille: Double; let type: String; let apercu: String?; let mime: String; let url: URL }
enum GenreMessage { case info, erreur, avertissement, reussite }
@MainActor enum Messages { static let commun = MessagesImpl() }
@MainActor final class MessagesImpl { func afficher(_ t: String, _ g: GenreMessage) {} }
func prendrePhoto(camera: Bool) async -> FichierChoisi? { nil }
enum DossierDePassage { static var ouvert: URL { FileManager.default.temporaryDirectory } }
`);
      writeFileSync(join(dossier, 'Parole.swift'), paroleSwift);
      writeFileSync(join(dossier, 'Captures.swift'), capturesTestable);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
@preconcurrency import AVFoundation

final class FausseSession: AVCaptureSession, @unchecked Sendable {
    var actif = false
    let groupe = DispatchGroup()
    override func startRunning() {
        Thread.sleep(forTimeInterval: 0.08)
        actif = true
    }
    override func stopRunning() {
        actif = false
    }
    override var isRunning: Bool { actif }
}

// 1. Lire à voix haute un secret : NSLog (stderr) ne doit rien contenir du texte.
LecteurVoixHumalis.commun.lire("SECRET-VOCAL-CONFIDENTIEL-410")

// 2. Annulation pendant la préparation de la session : la caméra/le micro ne restent pas ouverts.
let session = FausseSession()
let enr = Enregistreur(video: true, session: session)
let tache = Task { @MainActor in
    await enr.bougerSession(demarrer: true)
}
try? await Task.sleep(for: .milliseconds(20))
_ = enr.conclure(garder: false)
await tache.value
try? await Task.sleep(for: .milliseconds(120))
print(session.actif ? "OUVERT" : "FERME")
`);

      const comp = spawnSync(SWIFTC, [
        '-swift-version', '6', '-o', join(dossier, 'essai'),
        join(dossier, 'Stubs.swift'), join(dossier, 'Parole.swift'), join(dossier, 'Captures.swift'), join(dossier, 'main.swift'),
      ], { encoding: 'utf8' });
      expect(comp.status, comp.stderr).toBe(0);

      const exec = await lancerProcessus(join(dossier, 'essai'), [], { timeoutMs: 8000 });
      expect(exec.timeout).toBe(false);
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stderr).not.toContain('SECRET-VOCAL-CONFIDENTIEL-410');
      expect(exec.stdout.trim()).toBe('FERME');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(raisonJvm !== undefined)(`Android (Parole.kt sur JVM${raisonJvm ? ' — sauté : ' + raisonJvm : ''}) : aucun texte dit ou transcrit dans Log`, async () => {
    const app = compiler(SOURCE_PAROLE).application!;
    const { fichiers } = genererProjetAndroid(app, { nom: 'parole', source: 'parole.humalis' });
    const paroleKt = [...fichiers.entries()].find(([k]) => k.endsWith('/Parole.kt'))![1] as string;
    expect(paroleKt).not.toMatch(/Log\.i\([^)]*\$\{it\}/);
    expect(paroleKt).not.toMatch(/Log\.i\([^)]*\$\{propre\}/);

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-fuites-kt-'));
    try {
      const outils = OUTILS_JVM as Exclude<typeof OUTILS_JVM, { raison: string }>;
      // Extraire LecteurVoixHumalis et tester lire("SECRET-VOCAL-ANDROID-410") avec stubs android.util.Log + android.speech.tts.TextToSpeech
      writeFileSync(join(dossier, 'StubsLog.kt'), `package android.util
object Log {
    val journaux = mutableListOf<String>()
    @JvmStatic fun i(tag: String, msg: String): Int { journaux.add(msg); return 0 }
    @JvmStatic fun w(tag: String, msg: String, tr: Throwable? = null): Int { journaux.add(msg); return 0 }
}
`);
      writeFileSync(join(dossier, 'StubsTts.kt'), `package android.speech.tts
import java.util.Locale
class Voice(val name: String, val locale: Locale, val isNetworkConnectionRequired: Boolean, val quality: Int, val features: Set<String>?)
class TextToSpeech(ctx: Any, cb: (Int) -> Unit) {
    init { cb(SUCCESS) }
    val voices: Set<Voice> = setOf(Voice("fr-local", Locale.FRANCE, false, 400, emptySet()))
    var voice: Voice? = null
    fun setLanguage(l: Locale): Int = 0
    fun speak(t: CharSequence, q: Int, p: Any?, id: String): Int = SUCCESS
    fun shutdown() {}
    companion object {
        const val SUCCESS = 0
        const val LANG_MISSING_DATA = -1
        const val LANG_NOT_SUPPORTED = -2
        const val QUEUE_FLUSH = 0
    }
    object Engine { const val KEY_FEATURE_NOT_INSTALLED = "notInstalled" }
}
`);
      // Garder ParoleHumalis + LecteurVoixHumalis + lireAVoixHaute sans SpeechRecognizer Android
      const sansAndroid = paroleKt
        .replace(/^import android\.(?!speech\.tts\.|util\.Log).*$/gm, '')
        .replace(/^import androidx\..*$/gm, '')
        .replace(/\/\/ ─── Transcrire[\s\S]*$/m, '');
      writeFileSync(join(dossier, 'Parole.kt'), sansAndroid);
      writeFileSync(join(dossier, 'Essai.kt'), `package local.humalis.parole
import kotlinx.coroutines.runBlocking
object Appli { val contexte = Any() }
object Messages { fun afficher(t: String, g: String) {} }
fun main() = runBlocking {
    lireAVoixHaute("SECRET-VOCAL-ANDROID-410")
    val fuite = android.util.Log.journaux.any { it.contains("SECRET-VOCAL-ANDROID-410") }
    println(if (fuite) "FUITE" else "PROPRE")
}
`);
      const comp = spawnSync(outils.commande, [
        ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar',
        'StubsLog.kt', 'StubsTts.kt', 'Parole.kt', 'Essai.kt',
      ], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(comp.status, comp.stderr).toBe(0);

      const exec = await lancerProcessus(outils.java, ['-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.parole.EssaiKt'], { cwd: dossier, timeoutMs: 10_000 });
      expect(exec.timeout).toBe(false);
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim()).toBe('PROPRE');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});