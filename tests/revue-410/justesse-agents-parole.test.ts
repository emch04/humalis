import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { outilsJvm } from '../aide-kotlin-jvm.js';

/**
 * Revue 4.1.0 — Constat 6 (Attaquants 1 et 6 : parité JS/Swift/Kotlin et son mal formé / démesuré).
 * Vérifie sur le vrai code produit (Node, swiftc + AVFoundation, kotlinc + JVM) :
 * - bornes des entiers sûrs (|n| <= 9_007_199_254_740_991) : refuse 1e20 (évite le crash Swift Int(1e20)), accepte ±9007199254740991 ;
 * - JSON strict en Kotlin (refuse texte après `}`, clés sans guillemets) et bloc ```JSON en majuscules ;
 * - garde audio mal formé sur Apple et Android (taux/canaux manquants ou nuls, boucle infinie MediaCodec, WAV tronqué/trop long) ;
 * - témoins d'usage normal : longue note (25 000 car. avec accents, espaces, crochets), long enregistrement légitime (20 s / 590 s simulé).
 */

const PROGRAMME_ENTIER = `ia "locale" sur l'appareil

fonction noter_entier avec n (nombre entier) et note (texte) :
    afficher note

agent "garde" avec ia "locale" :
    consignes "Tu vérifies les entiers."
    peut utiliser noter_entier

page "accueil" :
    titre "Accueil"
    variable reponse = ""
    champ "message"
    bouton "Go"
    quand l'utilisateur clique sur "Go" :
        parler a agent "garde" champ "message" dans reponse
`;

const SOURCE_PAROLE = `page "dictee" :
    titre "Dictée"
    variable note = rien
    variable dit = ""
    bouton "Dicter"
    quand l'utilisateur clique sur "Dicter" :
        enregistrer audio dans note
        transcrire note dans dit
`;

const LONGUE_NOTE = ('Note légitime [réf. #42] avec accents éàüç et espaces. '.repeat(140)).trim();
const LONGUE_REPONSE = ('Réponse légitime [réf. #99] avec accents éàüç et espaces. '.repeat(450)).trim();

const CAS_DECISIONS = [
  {
    nom: 'entier hors borne sûre (1e20)',
    sorties: ['{"outil":"noter_entier","arguments":{"n":1e20,"note":"test"}}', '{"reponse":"refusé"}'],
    attenduOk: true,
    attenduAppels: 0,
    attenduReponse: 'refusé',
  },
  {
    nom: 'entier sûr maximal (9007199254740991) et longue note légitime',
    sorties: [JSON.stringify({ outil: 'noter_entier', arguments: { n: 9007199254740991, note: LONGUE_NOTE } }), '{"reponse":"noté"}'],
    attenduOk: true,
    attenduAppels: 1,
    attenduReponse: 'noté',
  },
  {
    nom: 'JSON suivi de texte parasite',
    sorties: ['{"reponse":"ok"} texte_en_trop'],
    attenduOk: false,
    attenduAppels: 0,
  },
  {
    nom: 'JSON à clés sans guillemets',
    sorties: ['{outil:"noter_entier", arguments:{n:1, note:"x"}}'],
    attenduOk: false,
    attenduAppels: 0,
  },
  {
    nom: 'bloc ```JSON en majuscules',
    sorties: ['```JSON\n{"reponse":"ok [éà]"}\n```'],
    attenduOk: true,
    attenduAppels: 0,
    attenduReponse: 'ok [éà]',
  },
  {
    nom: 'longue réponse légitime (> 25 000 car.)',
    sorties: [JSON.stringify({ reponse: LONGUE_REPONSE })],
    attenduOk: true,
    attenduAppels: 0,
    attenduReponse: LONGUE_REPONSE,
  },
];

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const swiftDisponible = () => process.platform === 'darwin' && spawnSync(SWIFTC, ['--version']).status === 0;
const OUTILS_JVM = outilsJvm(true);
const raisonJvm = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

function creerWav(dureeSec: number, taux = 16000, amp = 4000): Buffer {
  const n = Math.floor(dureeSec * taux);
  const donnees = n * 2;
  const buf = Buffer.alloc(44 + donnees);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + donnees, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(taux, 24);
  buf.writeUInt32LE(taux * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(donnees, 40);
  for (let i = 0; i < n; i++) {
    const v = Math.round(amp * Math.sin((2 * Math.PI * 440 * i) / taux));
    buf.writeInt16LE(v, 44 + i * 2);
  }
  return buf;
}

function lancerProcessus(cmd: string, args: string[], opts: { cwd?: string; timeoutMs?: number } = {}) {
  return new Promise<{ status: number | null; stdout: string; stderr: string; timeout?: boolean }>((resolve) => {
    const p = spawn(cmd, args, { cwd: opts.cwd });
    let stdout = '';
    let stderr = '';
    let expire = false;
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    const minuteur = setTimeout(() => { expire = true; p.kill('SIGKILL'); }, opts.timeoutMs ?? 10_000);
    p.on('close', (status) => { clearTimeout(minuteur); resolve({ status, stdout, stderr, timeout: expire }); });
  });
}

describe('Revue 4.1.0 — Constat 6 : justesse JS / Swift / Kotlin et parole mal formée', () => {
  it('JavaScript : entiers sûrs, JSON strict, ```JSON et longue note légitime', async () => {
    const r = compiler(PROGRAMME_ENTIER);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(r.application!, { nom: 'garde', source: 'garde.humalis' });
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-justesse-js-'));
    try {
      writeFileSync(join(dossier, 'outils.js'), 'export function afficherMessage() {}\n');
      writeFileSync(join(dossier, 'serveur.js'), 'export const utilisateur = { demanderIa: async () => false, demanderIaAvec: async () => false };\n');
      writeFileSync(join(dossier, 'ia-appareil.js'), fichiers.get('src/humalis/ia-appareil.js')!);
      writeFileSync(join(dossier, 'agents-appareil.js'), fichiers.get('src/humalis/agents-appareil.js')!);
      const mod = await import(pathToFileURL(join(dossier, 'agents-appareil.js')).href);

      for (const cas of CAS_DECISIONS) {
        let appels = 0;
        let noteRecue = '';
        let i = 0;
        const moteur = {
          ouvrir: async () => ({
            tour: async () => cas.sorties[Math.min(i++, cas.sorties.length - 1)]!,
          }),
        };
        const res = await mod.executerBoucleAgent({
          agent: 'garde',
          message: 'bonjour',
          moteur,
          outils: {
            noter_entier: async (args: { n: number; note: string }) => {
              appels += 1;
              noteRecue = args.note;
              return 'ok';
            },
          },
          surTexte: () => {},
        });
        expect(res.ok, cas.nom).toBe(cas.attenduOk);
        expect(appels, cas.nom).toBe(cas.attenduAppels);
        if (cas.attenduReponse !== undefined) expect(res.reponse, cas.nom).toBe(cas.attenduReponse);
        if (cas.attenduAppels === 1) expect(noteRecue).toBe(LONGUE_NOTE);
      }
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });

  it.skipIf(!swiftDisponible())('Apple (AgentsAppareil.swift et Parole.swift) : parité entiers/```JSON sans crash Int(1e20), WAV sain vs corrompu', async () => {
    const r = compiler(PROGRAMME_ENTIER);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'garde', source: 'garde.humalis' });
    const agentsSwift = [...fichiers.entries()].find(([k]) => k.endsWith('/AgentsAppareil.swift'))![1] as string;

    const rP = compiler(SOURCE_PAROLE);
    const sha = 'a'.repeat(64);
    const { fichiers: fP } = genererProjetApple(rP.application!, {
      nom: 'parole',
      source: 'parole.humalis',
      modelesIa: { 'modeles/ggml.bin': { adresse: 'https://exemple.fr/m.bin', sha256: sha, pour: 'transcrire' } },
      whisperApple: true,
    } as never);
    const lireP = (fin: string) => [...fP.entries()].find(([k]) => k.endsWith('/' + fin))![1] as string;

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-justesse-swift-'));
    try {
      const wavSain = join(dossier, 'sain20s.wav');
      const wavTropLong = join(dossier, 'troplong601s.wav');
      const wavCorrompu = join(dossier, 'corrompu.wav');
      writeFileSync(wavSain, creerWav(20));
      writeFileSync(wavTropLong, creerWav(601, 8000, 100));
      writeFileSync(wavCorrompu, Buffer.from('RIFF\x00\x00\x00\x00WAVEfmt \x00\x00\x00\x00'));

      writeFileSync(join(dossier, 'Stubs.swift'), `import Foundation
import Observation
enum ErreurHumalis: LocalizedError {
    case refus(String)
    var errorDescription: String? { if case .refus(let m) = self { return m }; return nil }
}
func raisonDe(_ e: Error) -> String { (e as? LocalizedError)?.errorDescription ?? "\\(e)" }
enum GenreMessage { case info, erreur, avertissement, reussite }
@MainActor final class Messages { static let commun = Messages(); func afficher(_ t: String, _ g: GenreMessage) {} }
@MainActor @Observable final class Session { static let commun = Session(); var compteGarde: String? = nil }
struct FichierChoisi: Sendable { let nom: String; let taille: Double; let type: String; let apercu: String?; let mime: String; let url: URL }
enum ValeurHumalis: Sendable { case texte(String), rien; var enTexte: String { if case .texte(let s) = self { return s }; return "" } }
final class IaAppareil: @unchecked Sendable {
    static let commun = IaAppareil()
    @MainActor func ouvrirConversationAgent(_ nom: String, systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis {
        throw ErreurHumalis.refus("non")
    }
}
`);
      writeFileSync(join(dossier, 'AgentsAppareil.swift'), agentsSwift);
      writeFileSync(join(dossier, 'TelechargementBorne.swift'), lireP('TelechargementBorne.swift'));
      writeFileSync(join(dossier, 'Parole.swift'), lireP('Parole.swift'));
      writeFileSync(join(dossier, 'main.swift'), `import Foundation

@MainActor final class FausseConv: ConversationAgentHumalis {
    let sorties: [String]
    var i = 0
    init(_ s: [String]) { sorties = s }
    func tour(_ entree: String, surBrut: @escaping @MainActor (String) -> Void) async throws -> String {
        let s = sorties[min(i, sorties.count - 1)]
        i += 1
        return s
    }
    func fermer() {}
}
@MainActor final class FauxMoteur: MoteurAgentHumalis {
    let conv: FausseConv
    init(_ s: [String]) { conv = FausseConv(s) }
    func ouvrir(systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis { conv }
}

let dossierTmp = URL(fileURLWithPath: ${JSON.stringify(dossier)})
AgentsAppareil.commun.dossierEssai = dossierTmp
let cas = try! JSONSerialization.jsonObject(with: Data(${JSON.stringify(JSON.stringify(CAS_DECISIONS))}.utf8)) as! [[String: Any]]
var resCas: [[String: Any]] = []
for c in cas {
    let sorties = c["sorties"] as! [String]
    var appels = 0
    var noteRecue = ""
    let r = try! await AgentsAppareil.commun.executerBoucle(agent: "garde", message: "bonjour", moteur: FauxMoteur(sorties), outils: [
        "noter_entier": { args in
            appels += 1
            noteRecue = AgentsAppareil.texte(args["note"])
            // Même conversion que actions.ts : si 1e20 passait ecartAuSchema, Int(...) ferait crasher le processus.
            let _ = Int(AgentsAppareil.nombre(args["n"]))
            return "ok"
        }
    ], surTexte: { _ in })
    resCas.append(["ok": r.ok, "appels": appels, "reponse": r.reponse ?? "", "noteOk": noteRecue == ${JSON.stringify(LONGUE_NOTE)}])
}

// Parole.swift : WAV 20s légitime vs 601s vs corrompu
var sainOk = false
if let e = try? TranscriptionWhisperHumalis.echantillons16k(URL(fileURLWithPath: ${JSON.stringify(wavSain)})) {
    sainOk = e.count >= 310_000
}
var tropLongOk = false
do {
    _ = try TranscriptionWhisperHumalis.echantillons16k(URL(fileURLWithPath: ${JSON.stringify(wavTropLong)}))
} catch let err as ErreurParoleHumalis {
    tropLongOk = err.message == ErreurParoleHumalis.tropLong.message
} catch {}

var corrompuOk = false
do {
    _ = try TranscriptionWhisperHumalis.echantillons16k(URL(fileURLWithPath: ${JSON.stringify(wavCorrompu)}))
} catch is ErreurParoleHumalis {
    corrompuOk = true
} catch {}

print(String(data: try! JSONSerialization.data(withJSONObject: ["cas": resCas, "sainOk": sainOk, "tropLongOk": tropLongOk, "corrompuOk": corrompuOk]), encoding: .utf8)!)
`);

      const comp = spawnSync(SWIFTC, [
        '-swift-version', '6', '-o', join(dossier, 'essai'),
        join(dossier, 'Stubs.swift'), join(dossier, 'AgentsAppareil.swift'), join(dossier, 'TelechargementBorne.swift'), join(dossier, 'Parole.swift'), join(dossier, 'main.swift'),
      ], { encoding: 'utf8' });
      expect(comp.status, comp.stderr).toBe(0);

      const exec = await lancerProcessus(join(dossier, 'essai'), [], { timeoutMs: 15_000 });
      expect(exec.timeout).toBe(false);
      expect(exec.status, exec.stderr).toBe(0);
      const out = JSON.parse(exec.stdout) as { cas: { ok: boolean; appels: number; reponse: string; noteOk: boolean }[]; sainOk: boolean; tropLongOk: boolean; corrompuOk: boolean };
      CAS_DECISIONS.forEach((c, idx) => {
        expect(out.cas[idx]!.ok, c.nom).toBe(c.attenduOk);
        expect(out.cas[idx]!.appels, c.nom).toBe(c.attenduAppels);
        if (c.attenduReponse !== undefined) expect(out.cas[idx]!.reponse, c.nom).toBe(c.attenduReponse);
        if (c.attenduAppels === 1) expect(out.cas[idx]!.noteOk, c.nom).toBe(true);
      });
      expect(out.sainOk).toBe(true);
      expect(out.tropLongOk).toBe(true);
      expect(out.corrompuOk).toBe(true);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(raisonJvm !== undefined)(`Android (AgentsAppareil.kt et Parole.kt sur JVM${raisonJvm ? ' — sauté : ' + raisonJvm : ''}) : parité JSON/entiers, et pcm16k résistant aux flux corrompus`, async () => {
    const r = compiler(PROGRAMME_ENTIER);
    const { fichiers } = genererProjetAndroid(r.application!, { nom: 'garde', source: 'garde.humalis' });
    const agentsKt = [...fichiers.entries()].find(([k]) => k.endsWith('/AgentsAppareil.kt'))![1] as string;

    const rP = compiler(SOURCE_PAROLE);
    const { fichiers: fP } = genererProjetAndroid(rP.application!, { nom: 'parole', source: 'parole.humalis' });
    const lireK = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith('/' + fin))![1] as string;
    const brutParole = [...fP.entries()].find(([k]) => k.endsWith('/Parole.kt'))![1] as string;
    const debutTrans = brutParole.indexOf('class ErreurParoleHumalis');
    const finPcm = brutParole.indexOf('    private fun intention', debutTrans);
    const paroleKt = [
      'package local.humalis.garde',
      'import android.media.MediaCodec',
      'import android.media.MediaExtractor',
      'import android.media.MediaFormat',
      'import java.io.ByteArrayOutputStream',
      'import java.io.File',
      'import java.nio.ByteBuffer',
      'import java.nio.ByteOrder',
      brutParole.slice(debutTrans, finPcm)
        .replace('private fun pcm16k(fichier: File): ShortArray', 'fun pcm16k(fichier: File): ShortArray')
        .replace(/suspend fun transcrire[\s\S]*?fun pcm16k/, 'fun pcm16k'),
      '}',
    ].join('\n');

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-justesse-kt-'));
    try {
      const outils = OUTILS_JVM as Exclude<typeof OUTILS_JVM, { raison: string }>;
      // Stubs MediaExtractor / MediaCodec pour tester les cas corrompus + sain de pcm16k sur JVM
      writeFileSync(join(dossier, 'StubsMedia.kt'), `package android.media
import java.nio.ByteBuffer
import java.nio.ByteOrder

object ScenarioMedia {
    @JvmField var mode = "sain"
    @JvmField var appels = 0
}
class MediaFormat {
    private val map = HashMap<String, Any>()
    fun put(k: String, v: Any) { map[k] = v }
    fun containsKey(k: String) = map.containsKey(k)
    fun getString(k: String): String? = map[k] as? String
    fun getInteger(k: String): Int = map[k] as Int
    fun getLong(k: String): Long = (map[k] as Number).toLong()
    companion object {
        const val KEY_MIME = "mime"
        const val KEY_DURATION = "durationUs"
        const val KEY_SAMPLE_RATE = "sample-rate"
        const val KEY_CHANNEL_COUNT = "channel-count"
    }
}
class MediaExtractor {
    val trackCount = 1
    fun setDataSource(p: String) {}
    fun getTrackFormat(i: Int): MediaFormat = MediaFormat().apply {
        put(MediaFormat.KEY_MIME, "audio/raw")
        if (ScenarioMedia.mode != "sans_cles") {
            val taux = if (ScenarioMedia.mode == "taux_zero") 0 else 16000
            val canaux = if (ScenarioMedia.mode == "taux_zero") 0 else 1
            put(MediaFormat.KEY_SAMPLE_RATE, taux)
            put(MediaFormat.KEY_CHANNEL_COUNT, canaux)
        }
    }
    fun selectTrack(i: Int) {}
    fun readSampleData(b: ByteBuffer, o: Int): Int = -1
    fun advance(): Boolean = false
    val sampleTime: Long = 0L
    fun release() {}
}
class MediaCodec private constructor() {
    class BufferInfo {
        @JvmField var offset = 0
        @JvmField var size = 0
        @JvmField var flags = 0
    }
    val outputFormat = MediaFormat().apply { put(MediaFormat.KEY_SAMPLE_RATE, 16000); put(MediaFormat.KEY_CHANNEL_COUNT, 1) }
    fun configure(f: MediaFormat, s: Any?, c: Any?, fl: Int) {}
    fun start() {}
    fun dequeueInputBuffer(t: Long): Int = -1
    fun getInputBuffer(i: Int): ByteBuffer? = ByteBuffer.allocate(64)
    fun queueInputBuffer(i: Int, o: Int, s: Int, t: Long, f: Int) {}
    fun dequeueOutputBuffer(info: BufferInfo, t: Long): Int {
        ScenarioMedia.appels += 1
        if (ScenarioMedia.mode == "boucle") return -1
        if (ScenarioMedia.appels == 1) {
            info.offset = 0
            info.size = 3200
            info.flags = BUFFER_FLAG_END_OF_STREAM
            return 0
        }
        return -1
    }
    fun getOutputBuffer(i: Int): ByteBuffer? {
        val b = ByteBuffer.allocate(3200).order(ByteOrder.LITTLE_ENDIAN)
        for (k in 0 until 1600) b.putShort(2000)
        b.flip()
        return b
    }
    fun releaseOutputBuffer(i: Int, r: Boolean) {}
    fun stop() {}
    fun release() {}
    companion object {
        const val INFO_OUTPUT_FORMAT_CHANGED = -2
        const val BUFFER_FLAG_END_OF_STREAM = 4
        fun createDecoderByType(m: String) = MediaCodec()
    }
}
`);
      writeFileSync(join(dossier, 'StubsAndroid.kt'), `package android.os
class Bundle
class ParcelFileDescriptor { fun close() {} }
`);
      writeFileSync(join(dossier, 'StubsSpeech.kt'), `package android.speech
class RecognizerIntent { companion object { const val ACTION_RECOGNIZE_SPEECH = ""; const val EXTRA_LANGUAGE_MODEL = ""; const val LANGUAGE_MODEL_FREE_FORM = ""; const val EXTRA_LANGUAGE = ""; const val EXTRA_PREFER_OFFLINE = ""; const val EXTRA_AUDIO_SOURCE = ""; const val EXTRA_AUDIO_SOURCE_ENCODING = ""; const val EXTRA_AUDIO_SOURCE_CHANNEL_COUNT = ""; const val EXTRA_AUDIO_SOURCE_SAMPLING_RATE = ""; const val EXTRA_SEGMENTED_SESSION = "" } }
interface RecognitionListener
interface ModelDownloadListener
interface RecognitionSupport
interface RecognitionSupportCallback
class SpeechRecognizer { companion object { fun isOnDeviceRecognitionAvailable(c: Any) = false } }
`);
      writeFileSync(join(dossier, 'StubsLog.kt'), `package android.util
object Log {
    @JvmStatic fun i(t: String, m: String) = 0
    @JvmStatic fun w(t: String, m: String, e: Throwable? = null) = 0
}
`);
      writeFileSync(join(dossier, 'StubsIntent.kt'), `package android.content
class Intent(a: String) { fun putExtra(k: String, v: Any?): Intent = this }
`);
      writeFileSync(join(dossier, 'Valeurs.kt'), lireK('Valeurs.kt'));
      writeFileSync(join(dossier, 'Formats.kt'), lireK('Formats.kt'));
      writeFileSync(join(dossier, 'AgentsAppareil.kt'), agentsKt);
      writeFileSync(join(dossier, 'Parole.kt'), paroleKt);
      writeFileSync(join(dossier, 'Essai.kt'), `package local.humalis.garde
import android.media.ScenarioMedia
import java.io.File
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject

object Appli { val contexte = Contexte(File(${JSON.stringify(dossier)})) }
class Contexte(val filesDir: File)
object Messages { fun afficher(t: String, g: String) {} }
object IaAppareil {
    suspend fun ouvrirConversationAgent(ia: String, systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String): ConversationAgentHumalis =
        error("non")
}
class FausseConv(private val sorties: JSONArray) : ConversationAgentHumalis {
    var i = 0
    override suspend fun tour(entree: String, surBrut: (String) -> Unit): String {
        val s = sorties.getString(minOf(i, sorties.length() - 1))
        i++
        return s
    }
}
class FauxMoteur(private val sorties: JSONArray) : MoteurAgentHumalis {
    override suspend fun ouvrir(systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String) = FausseConv(sorties)
}

fun testerAudio(mode: String, f: File): String {
    ScenarioMedia.mode = mode
    ScenarioMedia.appels = 0
    return try {
        val pcm = TranscriptionHumalis.pcm16k(f)
        if (pcm.isNotEmpty()) "ok" else "vide"
    } catch (e: ErreurParoleHumalis) {
        "parole:" + (e.message ?: "")
    } catch (e: Exception) {
        "crash:" + e.javaClass.simpleName
    }
}

fun main() = runBlocking {
    AgentsAppareil.dossierEssai = File(${JSON.stringify(dossier)})
    val cas = JSONArray(${JSON.stringify(JSON.stringify(CAS_DECISIONS))})
    val resCas = mutableListOf<Map<String, Any?>>()
    for (idx in 0 until cas.length()) {
        val c = cas.getJSONObject(idx)
        var appels = 0
        var noteRecue = ""
        val r = AgentsAppareil.executerBoucle("garde", "bonjour", FauxMoteur(c.getJSONArray("sorties")), mapOf(
            "noter_entier" to { args ->
                appels++
                noteRecue = AgentsAppareil.texte(args["note"])
                "ok"
            }
        ), {})
        resCas.add(mapOf("ok" to r.ok, "appels" to appels, "reponse" to (r.reponse ?: ""), "noteOk" to (noteRecue == ${JSON.stringify(LONGUE_NOTE)})))
    }

    val f = File(${JSON.stringify(join(dossier, 'dummy.m4a'))}).apply { writeBytes(ByteArray(64)) }
    val resAudio = mapOf(
        "sain" to testerAudio("sain", f),
        "sansCles" to testerAudio("sans_cles", f),
        "tauxZero" to testerAudio("taux_zero", f),
        "boucle" to testerAudio("boucle", f),
    )
    print(AgentsAppareil.json(mapOf("cas" to resCas, "audio" to resAudio)))
}
`);

      const comp = spawnSync(outils.commande, [
        ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar',
        'StubsMedia.kt', 'Valeurs.kt', 'Formats.kt', 'AgentsAppareil.kt', 'Parole.kt', 'Essai.kt',
      ], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(comp.status, comp.stderr).toBe(0);

      const exec = await lancerProcessus(outils.java, [
        '-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.garde.EssaiKt',
      ], { cwd: dossier, timeoutMs: 10_000 });
      expect(exec.timeout, 'boucle infinie MediaCodec non coupée').toBe(false);
      expect(exec.status, exec.stderr).toBe(0);
      const out = JSON.parse(exec.stdout) as { cas: { ok: boolean; appels: number; reponse: string; noteOk: boolean }[]; audio: Record<string, string> };
      CAS_DECISIONS.forEach((c, idx) => {
        expect(out.cas[idx]!.ok, c.nom).toBe(c.attenduOk);
        expect(out.cas[idx]!.appels, c.nom).toBe(c.attenduAppels);
        if (c.attenduReponse !== undefined) expect(out.cas[idx]!.reponse, c.nom).toBe(c.attenduReponse);
        if (c.attenduAppels === 1) expect(out.cas[idx]!.noteOk, c.nom).toBe(true);
      });
      expect(out.audio.sain).toBe('ok');
      expect(out.audio.sansCles).toMatch(/^parole:/);
      expect(out.audio.tauxZero).toMatch(/^parole:/);
      expect(out.audio.boucle).toMatch(/^parole:/);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});