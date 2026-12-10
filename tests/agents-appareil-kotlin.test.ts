import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, globSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { compiler } from '../src/compilateur.js';
import { CARNET, SCENARIOS_BOUCLE } from './agents-appareil-scenarios.js';

function executable(nom: string): string | undefined {
  const candidats = nom.includes('/') ? [nom] : (process.env.PATH ?? '').split(delimiter).map(d => resolve(d, nom));
  return candidats.find(c => {
    try {
      accessSync(c, constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

function outilsJvm() {
  const cache = process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle');
  const bibliotheques = join(cache, 'caches', 'modules-2', 'files-2.1');
  const recents = (motif: string) => globSync(motif).sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
  const kotlinc = executable(process.env.HUMALIS_KOTLINC ?? 'kotlinc');
  const gradle = executable('gradle');
  const distributions = [
    ...(gradle ? [dirname(dirname(realpathSync(gradle)))] : []),
    ...recents(join(cache, 'wrapper', 'dists', 'gradle-*-bin', '*', 'gradle-*')),
    ...recents(join(cache, 'wrapper', 'dists', 'gradle-*-all', '*', 'gradle-*')),
  ];
  const distribution = distributions.find(d =>
    existsSync(join(d, 'bin', 'gradle')) && globSync(join(d, 'lib', 'kotlin-compiler-embeddable-*.jar')).length > 0);
  const java = (process.env.JAVA_HOME && executable(join(process.env.JAVA_HOME, 'bin', 'java'))) || executable('java');
  const json = process.env.HUMALIS_JSON_JAR ?? recents(join(bibliotheques, 'org.json', 'json', '*', '*', 'json-[0-9]*.jar'))
    .find(j => !j.endsWith('-sources.jar') && !j.endsWith('-javadoc.jar'));
  const coroutines = [
    ...(kotlinc ? [join(dirname(dirname(realpathSync(kotlinc))), 'lib', 'kotlinx-coroutines-core-jvm.jar')] : []),
    ...(distribution ? recents(join(distribution, 'lib', 'kotlinx-coroutines-core-jvm-*.jar')) : []),
    ...recents(join(bibliotheques, 'org.jetbrains.kotlinx', 'kotlinx-coroutines-core-jvm', '*', '*', '*.jar')),
  ].find(j => existsSync(j) && !j.endsWith('-sources.jar') && !j.endsWith('-javadoc.jar'));
  if (!kotlinc && !distribution) return { raison: 'kotlinc et distribution Gradle avec compilateur Kotlin absents' } as const;
  if (!java) return { raison: 'Java absent' } as const;
  if (!json || !existsSync(json)) return { raison: 'org.json absent du cache Gradle (ou de HUMALIS_JSON_JAR)' } as const;
  if (!coroutines) return { raison: 'kotlinx-coroutines-core-jvm absent' } as const;

  const dependances = [json, coroutines];
  if (kotlinc) return { java, commande: kotlinc, options: ['-include-runtime'], dependances } as const;

  // Gradle fournit déjà le compilateur de ses scripts. L’appeler depuis la distribution en cache
  // permet de rester hors ligne, sans résolution de modules, démon ni SDK Android.
  const lib = join(distribution!, 'lib');
  const stdlib = globSync(join(lib, 'kotlin-stdlib-*.jar')).find(j => /kotlin-stdlib-[\d.]+\.jar$/.test(j));
  if (!stdlib) return { raison: 'kotlin-stdlib absent de la distribution Gradle' } as const;
  return {
    java,
    commande: java,
    options: ['-cp', join(lib, '*'), 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect'],
    dependances: [stdlib, ...dependances],
  } as const;
}

const OUTILS_JVM = outilsJvm();

const PRINCIPAL = String.raw`
import java.io.File
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject

// Les accès Android lèvent une erreur en JVM. L'essai passe par les points d'injection de la boucle.
object Appli { val contexte: Contexte get() = error("contexte Android indisponible") }
class Contexte(val filesDir: File)
class ErreurHumalis(val raison: String) : Exception(raison)
object Messages {
    fun afficher(texte: String, genre: String): Unit = error(genre + " : " + texte)
}
object IaAppareil {
    @Suppress("UNUSED_PARAMETER")
    suspend fun ouvrirConversationAgent(ia: String, systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String): ConversationAgentHumalis =
        error("aucun moteur de l'appareil en JVM")
}

class ConversationSimulee(private val sorties: JSONArray) : ConversationAgentHumalis {
    val entrees = mutableListOf<String>()
    var fermee = false

    override suspend fun tour(entree: String, surBrut: (String) -> Unit): String {
        entrees.add(entree)
        val brut = sorties.getString(minOf(entrees.lastIndex, sorties.length() - 1))
        surBrut(brut)
        return brut
    }

    override fun fermer() { fermee = true }
}

class MoteurSimule(sorties: JSONArray) : MoteurAgentHumalis {
    val conversation = ConversationSimulee(sorties)
    lateinit var consigne: String

    override suspend fun ouvrir(systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String): ConversationAgentHumalis {
        consigne = systeme
        return conversation
    }
}

suspend fun rejouer(s: JSONObject, dossier: File): Map<String, Any?> {
    AgentsAppareil.dossierEssai = dossier
    val appels = mutableListOf<String>()
    val seances = mutableListOf<Map<String, Any?>>()
    val textes = mutableListOf<String>()
    var premiers: Map<String, Any?>? = null
    val outils: Map<String, OutilAgentHumalis> = mapOf(
        "ajouter_seance" to { args ->
            if (s.has("outilEchoue")) throw ErreurHumalis(s.getString("outilEchoue"))
            appels.add("ajouter_seance")
            if (appels.size == 1) premiers = args
            seances.add(mapOf("sport" to args["sport"], "minutes" to args["minutes"]))
            null
        },
        "seances_de_la_semaine" to { args ->
            appels.add("seances_de_la_semaine")
            if (appels.size == 1) premiers = args
            if (s.has("resultatOutilJson")) s.getString("resultatOutilJson") else AgentsAppareil.json(seances)
        }
    )
    val moteur = MoteurSimule(s.getJSONArray("sorties"))
    val r = AgentsAppareil.executerBoucle("coach", s.getString("message"), moteur, outils, { textes.add(it) })
    return mapOf(
        "ok" to r.ok, "reponse" to r.reponse, "affichage" to textes.lastOrNull(), "erreur" to r.erreur,
        "etapes" to r.etapes, "appels" to appels, "arguments" to premiers, "entrees" to moteur.conversation.entrees,
        "systeme" to moteur.consigne, "fermee" to moteur.conversation.fermee, "journal" to AgentsAppareil.journal()
    )
}

fun main() = runBlocking {
    val scenarios = JSONArray(File("scenarios.json").readText())
    val resultats = (0 until scenarios.length()).map { i ->
        rejouer(scenarios.getJSONObject(i), File("stockage", i.toString()))
    }
    print(AgentsAppareil.json(resultats))
}
`;

interface Resultat {
  ok: boolean;
  reponse: string | null;
  affichage: string | null;
  erreur: string | null;
  etapes: number;
  appels: string[];
  arguments: Record<string, unknown> | null;
  entrees: string[];
  systeme: string;
  fermee: boolean;
  journal: Record<string, string>[];
}

function rejouer(outils: Exclude<typeof OUTILS_JVM, { raison: string }>): Resultat[] {
  const r = compiler(CARNET);
  expect(r.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  const projet = genererProjetAndroid(r.application!, { nom: 'carnet', source: 'carnet.humalis' });
  expect(projet.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  const agents = projet.fichiers.get('app/src/main/java/local/humalis/carnet/AgentsAppareil.kt');
  expect(agents).toBeDefined();

  const dossier = mkdtempSync(join(tmpdir(), 'humalis-ia6-kotlin-'));
  try {
    writeFileSync(join(dossier, 'AgentsAppareil.kt'), agents!);
    writeFileSync(join(dossier, 'Essai.kt'), 'package local.humalis.carnet\n' + PRINCIPAL);
    // L’outil Android rend du JSON déjà sérialisé. Garder l’ordre des champs du scénario,
    // que l’implémentation JVM de JSONObject ne préserve pas à la lecture.
    writeFileSync(join(dossier, 'scenarios.json'), JSON.stringify(SCENARIOS_BOUCLE.map(
      ({ attendu, resultatOutil, ...s }) => ({ ...s, resultatOutilJson: JSON.stringify(resultatOutil) }),
    )));
    const commun = { cwd: dossier, encoding: 'utf8' as const, timeout: 180_000, maxBuffer: 8 * 1024 * 1024 };
    const compilerJvm = spawnSync(outils.commande, [
      ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar', 'AgentsAppareil.kt', 'Essai.kt',
    ], commun);
    expect(compilerJvm.status, compilerJvm.error?.message ?? compilerJvm.stderr).toBe(0);
    const execution = spawnSync(outils.java, [
      '-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.carnet.EssaiKt',
    ], { ...commun, timeout: 30_000 });
    expect(execution.status, execution.error?.message ?? execution.stderr).toBe(0);
    return JSON.parse(execution.stdout) as Resultat[];
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

const raison = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;
describe.skipIf(raison !== undefined)(`IA6 — boucle d’agent Kotlin sur la JVM${raison ? ' (sauté : ' + raison + ')' : ''}`, () => {
  let resultats: Resultat[];

  beforeAll(() => {
    if ('raison' in OUTILS_JVM) return;
    resultats = rejouer(OUTILS_JVM);
    expect(resultats).toHaveLength(SCENARIOS_BOUCLE.length);
  }, 240_000);

  for (const [i, s] of SCENARIOS_BOUCLE.entries()) {
    it(s.nom, () => {
      const obtenu = resultats[i]!;
      const a = s.attendu;
      expect(obtenu.ok).toBe(a.ok);
      if (a.reponse !== undefined) expect(obtenu.reponse).toBe(a.reponse);
      if (a.reponseCommencePar !== undefined) expect(obtenu.reponse?.slice(0, a.reponseCommencePar.length)).toBe(a.reponseCommencePar);
      if (a.longueurMax !== undefined) expect(obtenu.reponse?.length).toBeLessThanOrEqual(a.longueurMax);
      if (a.erreurContient !== undefined) expect(obtenu.erreur).toContain(a.erreurContient);
      expect(obtenu.affichage).toBe(obtenu.reponse);
      expect(obtenu.appels).toEqual(a.appels);
      if (a.arguments) expect(obtenu.arguments).toEqual(a.arguments);
      for (const [tour, fragment] of a.entreeContient ?? []) expect(obtenu.entrees[tour]).toContain(fragment);
      for (const [tour, fragment] of a.entreeNeContientPas ?? []) expect(obtenu.entrees[tour]).not.toContain(fragment);
      if (a.etapes !== undefined) expect(obtenu.etapes).toBe(a.etapes);
      const nonce = obtenu.systeme.match(/<DONNEE_([0-9a-f]{12})>/)?.[1];
      expect(nonce).toBeDefined();
      expect(obtenu.fermee).toBe(true);

      expect(obtenu.journal).toHaveLength(obtenu.etapes + (a.ok ? 0 : 1));
      expect(obtenu.journal.filter(e => e.statut === 'ok').map(e => e.outil)).toEqual(a.appels);
      const etapes = obtenu.journal.slice(0, obtenu.etapes);
      expect(etapes.map(e => e.etape)).toEqual(
        Array.from({ length: obtenu.etapes }, (_, j) => String(j + 1)),
      );
      const erreursOutil = s.outilEchoue ? 1 : 0;
      const refus = obtenu.etapes - a.appels.length - erreursOutil;
      expect(etapes.filter(e => e.statut === 'refus')).toHaveLength(refus);
      if (!a.ok) expect(obtenu.journal.at(-1)?.statut).toBe('erreur');
      if (s.outilEchoue) expect(obtenu.journal[0]).toMatchObject({ statut: 'erreur', detail: s.outilEchoue });
      if (a.arguments) expect(JSON.parse(obtenu.journal[0]!.arguments!)).toEqual(a.arguments);
      for (const [j, e] of etapes.entries()) {
        if (e.statut === 'refus') continue;
        expect(obtenu.entrees[j + 1]).toContain(`<DONNEE_${nonce}>`);
        expect(obtenu.entrees[j + 1]?.endsWith(`</DONNEE_${nonce}>`)).toBe(true);
      }
    });
  }
});
