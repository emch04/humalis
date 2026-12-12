/**
 * Revue 4.1.0 — agents de l'appareil sur iPhone et Android : la décision d'un modèle est-elle lue comme par la boucle
 * JavaScript ? Le jeu commun (`decisions-agent.ts`, celui de l'essai Windows) est donné au vrai `AgentsAppareil.swift`
 * (swiftc) et au vrai `AgentsAppareil.kt` (JVM).
 *
 * Ces deux fichiers ne sont pas dans la zone relue : l'essai ne corrige rien. Les écarts trouvés sont écrits ici, un par
 * un, avec ce que fait chaque langage : aucun n'appelle un outil que JavaScript refuse.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { compiler } from '../../src/compilateur.js';
import { outilsJvm } from '../aide-kotlin-jvm.js';
import { SWIFT_PRET } from './aide-apple-ia.js';
import { cleTriee, DECISIONS, decisionsAttendues, DEMI_PAIRES, ILLISIBLE, SOURCE_COFFRE } from './decisions-agent.js';

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const OUTILS_JVM = outilsJvm(true);
const RAISON_JVM = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

interface Lue { g: string; o: string; t: string; a: string }
const enTexte = (d: Lue): string => (d.g === 'appel' ? `appel:${d.o}:${cleTriee(JSON.parse(d.a) as Record<string, unknown>)}` : d.g === 'refus' ? `refus:${d.o}:${d.t}` : `${d.g}:${d.t}`);

const BOUCHONS_SWIFT = `import Foundation
import Observation

enum ErreurHumalis: LocalizedError {
    case refus(String)
    var errorDescription: String? { if case .refus(let m) = self { return m }; return nil }
}
func raisonDe(_ e: Error) -> String { (e as? LocalizedError)?.errorDescription ?? "\\(e)" }
enum GenreMessage { case info, erreur }
@MainActor final class Messages { static let commun = Messages(); func afficher(_ t: String, _ g: GenreMessage) {} }
@MainActor @Observable final class Session { static let commun = Session(); var compteGarde: String? = nil; var quandSessionFermee: [@MainActor () -> Void] = [] }
final class IaAppareil: @unchecked Sendable {
    static let commun = IaAppareil()
    @MainActor func ouvrirConversationAgent(_ nom: String, systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis {
        throw ErreurHumalis.refus("aucun moteur dans l'essai")
    }
}
`;

const PRINCIPAL_SWIFT = `import Foundation

let brutes = try! JSONSerialization.jsonObject(with: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))) as! [String]
let def = AgentsAppareil.commun.agents["coffre"]!
let lues: [[String: String]] = brutes.map { brut in
    switch AgentsAppareil.decisionDe(brut, def) {
    case .reponse(let t): return ["g": "reponse", "o": "", "t": t, "a": ""]
    case .erreur(let m): return ["g": "erreur", "o": "", "t": m, "a": ""]
    case .refus(let o, let m): return ["g": "refus", "o": o ?? "", "t": m, "a": ""]
    case .appel(let o, let a): return ["g": "appel", "o": o, "t": "", "a": AgentsAppareil.json(a)]
    }
}
print(String(data: try! JSONSerialization.data(withJSONObject: lues), encoding: .utf8)!)
`;

const PRINCIPAL_KOTLIN = String.raw`
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

object Appli { val contexte: Contexte get() = error("contexte Android indisponible") }
class Contexte(val filesDir: File)
object Messages { fun afficher(texte: String, genre: String) {} }
object Session { val quandSessionFermee = mutableListOf<() -> Unit>(); val compteGarde: String? = null }
object IaAppareil {
    @Suppress("UNUSED_PARAMETER")
    suspend fun ouvrirConversationAgent(ia: String, systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String): ConversationAgentHumalis =
        error("aucun moteur de l'appareil en JVM")
}

fun main(args: Array<String>) {
    val brutes = JSONArray(File(args[0]).readText())
    val def = AgentsAppareil.agents["coffre"]!!
    val lues = JSONArray()
    for (i in 0 until brutes.length()) {
        val o = JSONObject()
        when (val d = try { AgentsAppareil.decisionDe(brutes.getString(i), def) } catch (e: Throwable) { null }) {
            is DecisionAgent.Reponse -> o.put("g", "reponse").put("o", "").put("t", d.texte).put("a", "")
            is DecisionAgent.Erreur -> o.put("g", "erreur").put("o", "").put("t", d.raison).put("a", "")
            is DecisionAgent.Refus -> o.put("g", "refus").put("o", d.outil ?: "").put("t", d.raison).put("a", "")
            is DecisionAgent.Appel -> o.put("g", "appel").put("o", d.outil).put("t", "").put("a", AgentsAppareil.json(d.arguments))
            null -> o.put("g", "PANNE").put("o", "").put("t", "").put("a", "")
        }
        lues.put(o)
    }
    println(lues.toString())
}
`;

/** Les écarts connus, notés sans corriger : la décision brute, et ce que le langage en fait. */
const NOMBRE_DEMESURE = '{"outil":"noter_code","arguments":{"code":"a","fois":1e400}}';
const ARRET = "erreur:L'agent a rendu une décision illisible : rien n'a été fait. (JavaScript : refus:noter_code:arguments refusés pour l'outil « noter_code » : le champ « fois » devait être un nombre.)";
const ECARTS_SWIFT: Record<string, string> = {
  // Un champ écrit deux fois : Swift garde la première valeur, JavaScript la dernière. Swift refuse un outil que JavaScript appelle.
  '{"outil":"inconnu","outil":"noter_code","arguments":{"code":"a","fois":1}}': "refus:inconnu:l'outil « inconnu » n'existe pas. Outils : noter_code. (JavaScript : appel:noter_code:{\"code\":\"a\",\"fois\":1})",
  '{"reponse":"a","reponse":"b"}': 'reponse:a (JavaScript : reponse:b)',
  // Un nombre trop grand pour un double : la boucle s'arrête, au lieu de laisser le modèle corriger.
  [NOMBRE_DEMESURE]: ARRET,
};
const ECARTS_KOTLIN: Record<string, string> = {
  [NOMBRE_DEMESURE]: ARRET,
  // Une marque d'ordre des octets en tête : la décision s'affiche telle quelle, au lieu de sa réponse.
  '\uFEFF{"reponse":"marque"}': 'reponse:\uFEFF{"reponse":"marque"} (JavaScript : reponse:marque)',
};

describe('Revue 4.1.0 — agents de l’appareil : la décision lue en Swift et en Kotlin comme en JavaScript', () => {
  let dossier = '';
  let attendu: string[] = [];

  beforeAll(async () => {
    dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-r410-decisions-'));
    attendu = await decisionsAttendues(join(dossier, 'js'));
    writeFileSync(join(dossier, 'decisions.json'), JSON.stringify([...DECISIONS, ...DEMI_PAIRES]));
  });

  afterAll(() => { if (dossier) rmSync(dossier, { recursive: true, force: true }); });

  const comparer = (lues: Lue[], connus: Record<string, string>) => {
    const obtenu = lues.map(enTexte);
    const ecarts: Record<string, string> = {};
    for (const [i, brut] of DECISIONS.entries()) if (obtenu[i] !== attendu[i]) ecarts[brut] = `${obtenu[i]} (JavaScript : ${attendu[i]})`;
    expect(ecarts).toEqual(connus);
    // Aucun outil appelé là où JavaScript refuse ou répond.
    for (const [i] of DECISIONS.entries()) if (!attendu[i]!.startsWith('appel:')) expect(obtenu[i]!.startsWith('appel:'), DECISIONS[i]).toBe(false);
    // Une demi-paire seule : JavaScript la garde (et appelle l'outil) ; ici, une décision lue ou illisible, jamais une panne.
    for (const [i, brut] of DEMI_PAIRES.entries()) expect(obtenu[DECISIONS.length + i], brut).toMatch(/^(reponse|refus|erreur|appel):/);
    void ILLISIBLE;
  };

  it.skipIf(!SWIFT_PRET)('iPhone, iPad et Mac (AgentsAppareil.swift)', () => {
    const { fichiers } = genererProjetApple(compiler(SOURCE_COFFRE).application!, { nom: 'coffre', source: 'coffre.humalis' });
    const agents = [...fichiers.entries()].find(([k]) => k.endsWith('AgentsAppareil.swift'))![1] as string;
    const ici = join(dossier, 'swift');
    spawnSync('mkdir', ['-p', ici]);
    writeFileSync(join(ici, 'Bouchons.swift'), BOUCHONS_SWIFT);
    writeFileSync(join(ici, 'AgentsAppareil.swift'), agents);
    writeFileSync(join(ici, 'main.swift'), PRINCIPAL_SWIFT);
    const comp = spawnSync(SWIFTC, ['-swift-version', '6', '-o', join(ici, 'essai'), join(ici, 'Bouchons.swift'), join(ici, 'AgentsAppareil.swift'), join(ici, 'main.swift')], { encoding: 'utf8', timeout: 300_000 });
    expect(comp.status, comp.stderr).toBe(0);
    const exec = spawnSync(join(ici, 'essai'), [join(dossier, 'decisions.json')], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, CFFIXED_USER_HOME: ici, HOME: ici } });
    expect(exec.status, exec.stderr).toBe(0);
    comparer(JSON.parse(exec.stdout) as Lue[], ECARTS_SWIFT);
  }, 300_000);

  it.skipIf(RAISON_JVM !== undefined)(`Android (AgentsAppareil.kt${RAISON_JVM ? ' — sauté : ' + RAISON_JVM : ''})`, () => {
    const outils = OUTILS_JVM as Exclude<typeof OUTILS_JVM, { raison: string }>;
    const projet = genererProjetAndroid(compiler(SOURCE_COFFRE).application!, { nom: 'coffre', source: 'coffre.humalis' });
    const lire = (fin: string) => [...projet.fichiers.entries()].find(([k]) => k.endsWith('/' + fin))![1] as string;
    const agents = lire('AgentsAppareil.kt');
    const paquet = /^package (.+)$/m.exec(agents)![1]!;
    const ici = join(dossier, 'kotlin');
    spawnSync('mkdir', ['-p', ici]);
    writeFileSync(join(ici, 'AgentsAppareil.kt'), agents);
    writeFileSync(join(ici, 'Valeurs.kt'), lire('Valeurs.kt'));
    writeFileSync(join(ici, 'Formats.kt'), lire('Formats.kt'));
    writeFileSync(join(ici, 'Essai.kt'), `package ${paquet}\n${PRINCIPAL_KOTLIN}`);
    const comp = spawnSync(outils.commande, [...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar', 'AgentsAppareil.kt', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { cwd: ici, encoding: 'utf8', timeout: 240_000 });
    expect(comp.status, comp.stderr).toBe(0);
    const exec = spawnSync(outils.java, ['-cp', ['essai.jar', ...outils.dependances].join(delimiter), `${paquet}.EssaiKt`, join(dossier, 'decisions.json')], { cwd: ici, encoding: 'utf8', timeout: 60_000 });
    expect(exec.status, exec.stderr).toBe(0);
    comparer(JSON.parse(exec.stdout) as Lue[], ECARTS_KOTLIN);
  }, 300_000);
});
