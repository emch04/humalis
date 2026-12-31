import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { constructionApp, reglagesGradle } from '../../src/cibles/android/gradle.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { infoSupplementaire, projetXcode } from '../../src/cibles/apple/xcode.js';
import { outilsJvm } from '../aide-kotlin-jvm.js';

/**
 * Revue 4.1.0 — Constat 5 (Attaquant 5 : auteur d'un projet Humalis partagé — évasion de chaîne Swift, Kotlin, Gradle, Info.plist).
 * Exécute le vrai compilateur + swiftc + kotlinc + JVM sur des noms contenant #{...}, $', $&, \f, \0, guillemets et XML,
 * ainsi que sur des témoins normaux avec accents, espaces et crochets [...].
 */

const SOURCE_PIEGE = `serveur "boutique" :
    ia "rapide"
    donnee note :
        titre : texte
    route "notes" :
        connecte peut lire note
    agent "conseil client" avec ia "rapide" :
        consignes "Tu aides [éà]."
        peut lire note
    route "aide" :
        connecte peut parler a agent "conseil client"

ia "locale" sur l'appareil

agent "assistant local" avec ia "locale" :
    consignes "Consigne piege #1 $' $& [éà]."

page "dictee" :
    titre "Dictée"
    variable rep = ""
    variable repLoc = ""
    champ "msg"
    variable son = rien
    variable dit = ""
    bouton "Parler"
    bouton "Local"
    bouton "Transcrire"
    quand l'utilisateur clique sur "Parler" :
        parler a agent "conseil client" champ "msg" dans rep
    quand l'utilisateur clique sur "Local" :
        parler a agent "assistant local" champ "msg" dans repLoc
    quand l'utilisateur clique sur "Transcrire" :
        transcrire son dans dit
`;

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const swiftDisponible = () => process.platform === 'darwin' && spawnSync(SWIFTC, ['--version']).status === 0;
const OUTILS_JVM = outilsJvm(true);
const raisonJvm = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

describe('Revue 4.1.0 — Constat 5 : évasion de chaîne dans Swift, Kotlin, Gradle et Info.plist', () => {
  it('Gradle et Info.plist : échappent guillemets, $, retours ligne et XML', () => {
    const settings = reglagesGradle('app"\ninclude(":evil") // $');
    expect(settings).not.toMatch(/rootProject\.name\s*=\s*"app"\s*\n/);

    const gradle = constructionApp('dev.exemple.app', 'Mon App"\n} evil(" $foo [éà]');
    expect(gradle).not.toContain('Mon App"\n');
    // « $foo » nu serait lu comme une variable par Kotlin : il sort toujours précédé d'une barre.
    expect(gradle).toContain('\\$foo');
    expect(gradle).not.toMatch(/(?<!\\)\$foo/);
    expect(gradle).toContain('[éà]');

    const pbx = projetXcode({
      nom: 'Essai',
      nomAffiche: 'Mon App "\nEvil = 1;',
      identifiant: 'dev.exemple.app',
      infos: { CFBundleHelpBookName: 'Guide "\nInject' },
    });
    expect(pbx).not.toMatch(/INFOPLIST_KEY_CFBundleDisplayName = "Mon App "\n/);

    const plist = infoSupplementaire(false, { reconnaissance: 'Pour & <script> "test"' });
    expect(plist).toContain('&amp; &lt;script&gt; &quot;test&quot;');
  });

  it.skipIf(!swiftDisponible())('Apple (Agents.swift et Parole.swift compilés par swiftc) : garde $& / $\' / \\f / \\0 sans casser Swift', () => {
    const r = compiler(SOURCE_PIEGE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = r.application!;
    const sha = 'a'.repeat(64);
    const modelesIa = {
      'modeles/test\f\0 #{1+1} [fr éà].bin': { adresse: 'https://exemple.fr/m.bin', sha256: sha, tailleMaxMo: 10, pour: 'transcrire' as const },
    };
    const { fichiers } = genererProjetApple(app, { nom: 'essai', source: 'essai.humalis', modelesIa, whisperApple: true } as never);
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith('/' + fin))![1] as string;

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-escape-swift-'));
    try {
      const sources = ['Valeurs.swift', 'Formats.swift', 'Couleurs.swift', 'Configuration.swift', 'Messages.swift', 'Minuteries.swift', 'Systeme.swift', 'Limites.swift', 'Serveur.swift', 'Agents.swift', 'TelechargementBorne.swift', 'Parole.swift', 'AgentsAppareil.swift'];
      for (const n of sources) writeFileSync(join(dossier, n), lire(n));
      writeFileSync(join(dossier, 'Stubs.swift'), `import SwiftUI
import Observation
@MainActor enum Coffre {
    static func lire(_ c: String) -> Data? { nil }
    static func ecrire(_ c: String, _ d: Data) {}
    static func effacer(_ c: String) {}
}
extension SwiftUI.View { func identifiantHumalis(_ v: String) -> some SwiftUI.View { self } }
func couleurHumalis(_ clair: UInt32, _ sombre: UInt32) -> SwiftUI.Color { .blue }
struct FichierChoisi: Sendable { let nom: String; let taille: Double; let type: String; let apercu: String?; let mime: String; let url: URL }
enum Route: Hashable, Sendable {}
@MainActor final class Routeur { static let commun = Routeur(); var chemin: [Route] = []; func remplacerPourConnexion(_ s: Route, puis: Route) {} }
final class IaAppareil: @unchecked Sendable {
    static let commun = IaAppareil()
    @MainActor func ouvrirConversationAgent(_ nom: String, systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis {
        throw ErreurHumalis.refus("non")
    }
}
`);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation
let routes = AccordsAgent.routes
let attenduChemin = "modeles/test\\u{0c}\\u{0} #{1+1} [fr éà].bin"
assert(routes.first?.agent == "conseil client", "agent: \\(String(describing: routes.first?.agent))")
assert(ModeleTranscriptionHumalis.chemin == attenduChemin, "chemin: \\(ModeleTranscriptionHumalis.chemin)")
let sys = AgentsAppareil.commun.agents["assistant local"]?.systeme ?? ""
assert(sys.contains("[éà]."), "sys: \\(sys)")
print("OK")
`);
      const comp = spawnSync(SWIFTC, [
        '-swift-version', '6', '-DHUMALIS_SANS_FENETRE', '-o', join(dossier, 'essai'),
        ...sources.map((n) => join(dossier, n)), join(dossier, 'Stubs.swift'), join(dossier, 'main.swift'),
      ], { encoding: 'utf8' });
      expect(comp.status, comp.stderr).toBe(0);

      const exec = spawnSync(join(dossier, 'essai'), [], { encoding: 'utf8' });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim()).toBe('OK');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(raisonJvm !== undefined)(`Android (Agents.kt et Parole.kt compilés sur JVM${raisonJvm ? ' — sauté : ' + raisonJvm : ''}) : neutralise #{...}, $', $& et \\0`, () => {
    const r = compiler(SOURCE_PIEGE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const app = r.application!;
    const sha = 'a'.repeat(64);
    const modelesIa = {
      'modeles/test #{1+1} [fr éà].bin': { adresse: 'https://exemple.fr/m.bin', sha256: sha, tailleMaxMo: 10, pour: 'transcrire' as const },
    };
    const { fichiers } = genererProjetAndroid(app, { nom: 'essai', source: 'essai.humalis', modelesIa, whisperAndroid: true } as never);
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith('/' + fin))![1] as string;

    const agentsSansUi = lire('Agents.kt')
      .replace(/^import androidx\.compose\.(?!runtime\.mutableStateListOf).*$/gm, '')
      .replace(/\n@Composable[\s\S]*$/, '\n');
    const paroleModele = (() => {
      const kt = lire('Parole.kt');
      const i = kt.indexOf('object ModeleTranscriptionHumalis');
      const fin = kt.indexOf('\nobject TranscriptionWhisperHumalis', i);
      return kt.slice(i, fin);
    })();

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-escape-kt-'));
    try {
      const outils = OUTILS_JVM as Exclude<typeof OUTILS_JVM, { raison: string }>;
      writeFileSync(join(dossier, 'StubsOs.kt'), `package android.os
class Looper { companion object { fun getMainLooper() = Looper() } }
class Handler(val l: Looper) { fun post(r: Runnable) = r.run() }
`);
      writeFileSync(join(dossier, 'StubsCompose.kt'), `package androidx.compose.runtime
fun <T> mutableStateListOf(): MutableList<T> = java.util.ArrayList()
`);
      writeFileSync(join(dossier, 'Valeurs.kt'), lire('Valeurs.kt'));
      writeFileSync(join(dossier, 'Formats.kt'), lire('Formats.kt'));
      writeFileSync(join(dossier, 'Agents.kt'), agentsSansUi);
      writeFileSync(join(dossier, 'Essai.kt'), `package local.humalis.essai
import java.io.File
object Appli { val contexte = Contexte(File(".")) }
class Contexte(val filesDir: File)
class ErreurParoleHumalis(message: String) : Exception(message)
object Messages { fun afficher(t: String, g: String) {} }
object Session {
    val personne: Map<String, Any?>? = null
    val quandSessionFermee = mutableListOf<() -> Unit>()
    suspend fun brut(c: String, m: String): Pair<Int, Any?>? = null
}
object Serveur {
    suspend fun trancherAccordAgent(a: AccordAgentHumalis, d: String, s: () -> Unit): Pair<Int, String?> = 200 to null
    suspend fun accordsEnAttente(r: String): List<Any?> = emptyList()
}
${paroleModele}
fun main() {
    val a = AccordsAgent.routes.firstOrNull()?.second
    check(a == "conseil client") { "agent: $a" }
    check(ModeleTranscriptionHumalis.CHEMIN == "modeles/test #" + "{1+1} [fr éà].bin") { "chemin: " + ModeleTranscriptionHumalis.CHEMIN }
    println("OK")
}
`);
      const comp = spawnSync(outils.commande, [
        ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar',
        'StubsOs.kt', 'StubsCompose.kt', 'Valeurs.kt', 'Formats.kt', 'Agents.kt', 'Essai.kt',
      ], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(comp.status, comp.stderr).toBe(0);

      const exec = spawnSync(outils.java, ['-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.essai.EssaiKt'], { cwd: dossier, encoding: 'utf8' });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stdout.trim()).toBe('OK');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});