import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { genererProjetMoteur } from '../../src/cibles/moteur/projet.js';
import { genererProjetWindows } from '../../src/cibles/windows/projet.js';
import { pourLaCible } from '../../src/ri/plateforme.js';
import { outilsJvm } from '../aide-kotlin-jvm.js';

/**
 * Revue 4.1.0 — Constat (Attaquant 2 : carte d'accord trompeuse).
 * Sur Apple (Agents.swift) et Android (Agents.kt), la carte d'accord recopiait tels quels les champs venus
 * du serveur ou des arguments de l'outil (libelle, parametres, agent, action, donnee, cible, roleRequis) :
 * des caractères bidi (U+202E RLO, U+2066..U+2069), invisibles (U+200B, U+FEFF, Tags U+E0041) ou des sauts
 * de ligne permettaient de renverser le sens de lecture ou de falsifier les lignes affichées à la personne.
 */

const PROGRAMME = `serveur "boutique" :
    roles gerant
    ia "rapide"
    donnee commande :
        article : texte
        statut : texte au depart "ouverte"
    route "commandes" :
        connecte peut lire commande
        seul gerant peut faire "rembourser" sur commande :
            changer commande.statut par "remboursee"
    agent "conseiller" avec ia "rapide" :
        consignes "Tu aides."
        peut lire commande
        peut faire "rembourser" sur commande avec accord
    route "aide" :
        connecte peut parler a agent "conseiller"

page "accueil" :
    titre "Accueil"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte reponse
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "conseiller" champ "message" dans reponse
`;

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const swiftDisponible = () => process.platform === 'darwin' && spawnSync(SWIFTC, ['--version']).status === 0;
const OUTILS_JVM = outilsJvm(true);
const raisonJvm = 'raison' in OUTILS_JVM ? OUTILS_JVM.raison : undefined;

const PIEGES_JSON = JSON.stringify({
  piege: {
    id: 'acc-1',
    agent: 'conseiller\u200B',
    action: 'rembourser\u202E',
    donnee: 'commande\u00AD',
    cible: 'c1\uFEFF',
    libelle: 'Vélo\u202E 001€\u202C\nAction « lire »',
    roleRequis: 'gerant\u2066',
    parametres: {
      note: 'A\u200BB\u200CC\u200DD\u{E0041}E\r\nFaux',
      details: { montant: 450, urgent: true },
      lot: ['vélo\u202E', { prix: 7 }],
      vide: 'a\u3164\uFFA0\u115Fb',
    },
  },
  // Revue de l'IA des appareils : une valeur qui imite un argument de plus (« nom : valeur, nom : valeur »).
  imite: {
    id: 'acc-3',
    agent: 'conseiller',
    action: 'virer',
    donnee: 'commande',
    cible: 'c3',
    libelle: 'Commande 12',
    parametres: {
      destinataire: 'Mallory',
      montant: 5000,
      motif: 'ok », montant : « 5',
      note: 'RAS, destinataire : Alice\ndestinataire : Alice',
      // Le nom d'un argument vient aussi du modèle (un outil extérieur peut accepter des noms libres).
      'pour : « Alice »': 'x',
    },
  },
  sain: {
    id: 'acc-2',
    agent: 'conseiller',
    action: 'rembourser',
    donnee: 'commande',
    cible: 'c2',
    libelle: 'Vélo électrique [édition été] — 👩‍🚀 — می‌خواهم — « Élodie »',
    roleRequis: 'gérant',
    parametres: {
      motif: 'Colis abîmé [réf. #12]',
      montant: 450,
    },
  },
});

const PRINCIPAL_SWIFT = `import Foundation

let pieges = try! JSONSerialization.jsonObject(with: Data(${JSON.stringify(PIEGES_JSON)}.utf8)) as! [String: [String: Any]]
func enValeur(_ v: Any) -> [String: ValeurHumalis] {
    let data = try! JSONSerialization.data(withJSONObject: v)
    guard case .fiche(let champs) = try! JSONDecoder().decode(ValeurHumalis.self, from: data) else { fatalError() }
    return champs
}
let a1 = AccordsAgent.accord(enValeur(pieges["piege"]!), route: "/api/aide", agent: "conseiller", compte: "u1")!
let a2 = AccordsAgent.accord(enValeur(pieges["sain"]!), route: "/api/aide", agent: "conseiller", compte: "u1")!
let a3 = AccordsAgent.accord(enValeur(pieges["imite"]!), route: "/api/aide", agent: "conseiller", compte: "u1")!
let out: [String: Any] = [
    "imite": ["parametres": a3.parametres],
    "piege": [
        "agent": a1.agent, "action": a1.action, "donnee": a1.donnee, "cible": a1.cible,
        "libelle": a1.libelle, "parametres": a1.parametres, "roleRequis": a1.roleRequis ?? "",
    ],
    "sain": [
        "agent": a2.agent, "action": a2.action, "donnee": a2.donnee, "cible": a2.cible,
        "libelle": a2.libelle, "parametres": a2.parametres, "roleRequis": a2.roleRequis ?? "",
    ],
]
print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
`;

const STUBS_SWIFT = `import Foundation
extension SwiftUI.View { func identifiantHumalis(_ v: String) -> some SwiftUI.View { self } }
func couleurHumalis(_ clair: UInt32, _ sombre: UInt32) -> SwiftUI.Color { .blue }
struct FichierChoisi: Sendable { let nom: String; let taille: Double; let type: String; let apercu: String?; let mime: String; let url: URL }
enum Route: Hashable, Sendable {}
@MainActor final class Routeur { static let commun = Routeur(); var chemin: [Route] = []; func remplacerPourConnexion(_ s: Route, puis: Route) {} }
`;

const STUBS_OS_KT = String.raw`
package android.os
class Looper { companion object { fun getMainLooper() = Looper() } }
class Handler(val l: Looper) { fun post(r: Runnable) = r.run() }
`;

const STUBS_COMPOSE_KT = String.raw`
package androidx.compose.runtime
fun <T> mutableStateListOf(): MutableList<T> = java.util.ArrayList()
fun <T> mutableStateOf(v: T) = State(v)
class State<T>(var value: T) {
    operator fun getValue(thisRef: Any?, prop: kotlin.reflect.KProperty<*>): T = value
    operator fun setValue(thisRef: Any?, prop: kotlin.reflect.KProperty<*>, v: T) { value = v }
}
`;

const PRINCIPAL_KOTLIN = String.raw`
import org.json.JSONObject

object Appli { lateinit var contexte: Contexte }
class Contexte {
    fun getSharedPreferences(nom: String, mode: Int): Prefs = Prefs()
}
class Prefs {
    fun getString(k: String, d: String?): String? = null
    fun edit() = Editor()
    class Editor {
        fun putString(k: String, v: String) = this
        fun remove(k: String) = this
        fun apply() {}
    }
}
object Configuration { const val SERVEUR = "https://127.0.0.1:1" }
object Messages { fun afficher(t: String, g: String) {} }
object Session {
    var personne: Map<*, *>? = null
    val quandSessionFermee = mutableListOf<() -> Unit>()
    suspend fun brut(c: String, m: String): Pair<Int, Any?>? = null
    suspend fun renouveler(): Boolean = false
    val jeton: String? = null
}
object Serveur {
    suspend fun trancherAccordAgent(accord: AccordAgentHumalis, decision: String, surDecision: () -> Unit): Pair<Int, String?> = 200 to null
}

fun main() {
    val brut = JSONObject(${JSON.stringify(PIEGES_JSON)})
    @Suppress("UNCHECKED_CAST")
    val piege = enValeurJson(brut.getJSONObject("piege")) as Map<*, *>
    @Suppress("UNCHECKED_CAST")
    val sain = enValeurJson(brut.getJSONObject("sain")) as Map<*, *>
    val a1 = AccordsAgent.accord(piege, "/api/aide", "conseiller", "u1")!!
    val a2 = AccordsAgent.accord(sain, "/api/aide", "conseiller", "u1")!!
    val a3 = AccordsAgent.accord(enValeurJson(brut.getJSONObject("imite")) as Map<*, *>, "/api/aide", "conseiller", "u1")!!
    val res = mapOf(
        "imite" to mapOf("parametres" to a3.parametres),
        "piege" to mapOf(
            "agent" to a1.agent, "action" to a1.action, "donnee" to a1.donnee, "cible" to a1.cible,
            "libelle" to a1.libelle, "parametres" to a1.parametres, "roleRequis" to (a1.roleRequis ?: ""),
        ),
        "sain" to mapOf(
            "agent" to a2.agent, "action" to a2.action, "donnee" to a2.donnee, "cible" to a2.cible,
            "libelle" to a2.libelle, "parametres" to a2.parametres, "roleRequis" to (a2.roleRequis ?: ""),
        ),
    )
    print(versJson(res))
}
`;

function verifierSortie(obtenu: { piege: Record<string, string>; sain: Record<string, string>; imite: Record<string, string> }) {
  // Un argument par ligne, un texte entre guillemets (ceux qu'il contient deviennent ‹ ›) : une valeur n'imite jamais un
  // argument de plus, ni par une virgule, ni par un saut de ligne, ni en refermant ses guillemets.
  // (Un nombre s'écrit comme la cible l'écrit : « 5 000 » sur iPhone.)
  expect(obtenu.imite.parametres!.split('\n').map((l) => l.replace(/(?<=\d)[\u00a0\u202f ](?=\d)/g, '')).sort()).toEqual([
    'destinataire : « Mallory »',
    'montant : 5000',
    'motif : « ok ›, montant : ‹ 5 »',
    'note : « RAS, destinataire : Alice destinataire : Alice »',
    'pour : ‹ Alice › : « x »',
  ]);
  const interdits = /[\u0000-\u001F\u007F-\u009F\u00AD\u034F\u061C\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF\u115F\u1160\u3164\uFFA0]|\uDB40[\uDC00-\uDC7F]/;
  for (const [champ, valeur] of Object.entries(obtenu.piege)) {
    // Les arguments : un par ligne ; le saut de ligne est celui de la carte, jamais celui d'une valeur.
    for (const ligne of champ === 'parametres' ? valeur.split('\n') : [valeur]) expect(ligne, `champ piégé « ${champ} »`).not.toMatch(interdits);
  }
  expect(obtenu.piege.parametres.split('\n')).toHaveLength(4);
  expect(obtenu.piege.parametres).toContain('450');
  expect(obtenu.piege.parametres).toContain('ABCDE');
  // Une fiche ou une liste montre ce qu'elle contient, partout de la même façon : rien ne se cache derrière un vide.
  expect(obtenu.piege.parametres).toContain('details : {"montant":450,"urgent":true}');
  expect(obtenu.piege.parametres).toContain('lot : ["vélo",{"prix":7}]');
  expect(obtenu.piege.parametres).toContain('vide : « ab »');
  // Usage normal : accents, espaces, crochets, guillemets, joint emoji U+200D et antijoint persan U+200C gardés intacts.
  expect(obtenu.sain.libelle).toBe('Vélo électrique [édition été] — 👩‍🚀 — می‌خواهم — « Élodie »');
  expect(obtenu.sain.roleRequis).toBe('gérant');
  expect(obtenu.sain.parametres).toContain('Colis abîmé [réf. #12]');
  expect(obtenu.sain.parametres).toContain('450');
}

describe('Revue 4.1.0 — carte d’accord : caractères bidi, invisibles et contrôle', () => {
  it.skipIf(!swiftDisponible())('Apple (Agents.swift compilé) : neutralise bidi/invisibles/contrôle et garde les usages normaux', () => {
    const r = compiler(PROGRAMME);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'boutique', source: 'boutique.humalis' });
    const lire = (nom: string) => [...fichiers.entries()].find(([k]) => k.endsWith('/' + nom))![1] as string;

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-carte-swift-'));
    try {
      const sources = ['Valeurs.swift', 'Formats.swift', 'Couleurs.swift', 'Configuration.swift', 'Messages.swift', 'Minuteries.swift', 'Memoire.swift', 'Systeme.swift', 'Limites.swift', 'Serveur.swift', 'Agents.swift'];
      for (const nom of sources) writeFileSync(join(dossier, nom), lire(nom));
      writeFileSync(join(dossier, 'Stubs.swift'), 'import SwiftUI\n' + STUBS_SWIFT);
      writeFileSync(join(dossier, 'main.swift'), PRINCIPAL_SWIFT);
      const comp = spawnSync(SWIFTC, [
        '-swift-version', '6', '-DHUMALIS_SANS_FENETRE', '-o', join(dossier, 'essai'),
        ...sources.map((n) => join(dossier, n)), join(dossier, 'Stubs.swift'), join(dossier, 'main.swift'),
      ], { encoding: 'utf8' });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { encoding: 'utf8' });
      expect(exec.status, exec.stderr).toBe(0);
      verifierSortie(JSON.parse(exec.stdout));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(raisonJvm !== undefined)(`Android (Agents.kt compilé sur JVM${raisonJvm ? ' — sauté : ' + raisonJvm : ''}) : neutralise bidi/invisibles/contrôle et garde les usages normaux`, () => {
    const r = compiler(PROGRAMME);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetAndroid(r.application!, { nom: 'boutique', source: 'boutique.humalis' });
    const lire = (nom: string) => [...fichiers.entries()].find(([k]) => k.endsWith('/' + nom))![1] as string;
    const agentsSansUi = lire('Agents.kt')
      .replace(/^import androidx\.compose\.(?!runtime\.mutableStateListOf).*$/gm, '')
      .replace(/\n@Composable[\s\S]*$/, '\n');

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-carte-kt-'));
    try {
      const outils = OUTILS_JVM as Exclude<typeof OUTILS_JVM, { raison: string }>;
      writeFileSync(join(dossier, 'StubsOs.kt'), STUBS_OS_KT);
      writeFileSync(join(dossier, 'StubsCompose.kt'), STUBS_COMPOSE_KT);
      writeFileSync(join(dossier, 'Valeurs.kt'), lire('Valeurs.kt') + '\nfun enValeurJson(v: Any?): Any? = when (v) {\n  null, org.json.JSONObject.NULL -> null\n  is org.json.JSONObject -> linkedMapOf<String, Any?>().apply { for (k in v.keys()) put(k, enValeurJson(v.opt(k))) }\n  is org.json.JSONArray -> (0 until v.length()).map { enValeurJson(v.opt(it)) }\n  else -> v\n}\n');
      writeFileSync(join(dossier, 'Formats.kt'), lire('Formats.kt'));
      writeFileSync(join(dossier, 'Agents.kt'), agentsSansUi);
      writeFileSync(join(dossier, 'Essai.kt'), 'package local.humalis.boutique\n' + PRINCIPAL_KOTLIN);
      const comp = spawnSync(outils.commande, [
        ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar',
        'StubsOs.kt', 'StubsCompose.kt', 'Valeurs.kt', 'Formats.kt', 'Agents.kt', 'Essai.kt',
      ], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync(outils.java, [
        '-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.boutique.EssaiKt',
      ], { cwd: dossier, encoding: 'utf8', timeout: 30_000 });
      expect(exec.status, exec.stderr).toBe(0);
      verifierSortie(JSON.parse(exec.stdout));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it('Web et bureau (la fonction produite, exécutée) : les mêmes textes', () => {
    const r = compiler(PROGRAMME);
    const fichiers = genererProjetMoteur(r.application!, { nom: 'boutique', source: 'boutique.humalis' });
    const module = [...fichiers.values()].find((t) => typeof t === 'string' && t.includes('function texteAccord(')) as string;
    const code = module.slice(module.indexOf('const CACHES_ACCORD'), module.indexOf('function afficherAccordAgent('));
    const { texteAccord, lignes } = new Function(`${code}; return { texteAccord, lignes: typeof lignesParametresAccord === 'function' ? lignesParametresAccord : undefined };`)() as
      { texteAccord: (v: unknown) => string; lignes?: (p: Record<string, unknown>) => string[] };
    // Les arguments : la fonction de la carte (avant elle, la carte les joignait elle-même par une virgule).
    const parametres = (v: Record<string, unknown>) => (lignes ? lignes(v).join('\n') : Object.entries(v).map(([n, x]) => `${texteAccord(n)} : ${texteAccord(typeof x === 'string' ? x : JSON.stringify(x))}`).join(', '));
    // La carte n'emploie aucun champ sans passer par cette fonction.
    const carte = module.slice(module.indexOf('function afficherAccordAgent('), module.indexOf("boutons.className = 'humalis-accord-boutons'"));
    for (const champ of ['agent', 'roleRequis', 'action', 'donnee', 'libelle', 'cible']) expect(carte, champ).toContain(`texteAccord(accord.${champ})`);
    const carteDe = (a: Record<string, unknown>) => Object.fromEntries(Object.entries(a).filter(([c]) => c !== 'id').map(([c, v]) =>
      [c, c === 'parametres' ? parametres(v as Record<string, unknown>) : texteAccord(v)]));
    const cas = JSON.parse(PIEGES_JSON) as { piege: Record<string, unknown>; sain: Record<string, unknown>; imite: Record<string, unknown> };
    if (lignes) expect(carte).toContain('lignesParametresAccord(accord.parametres)');
    verifierSortie({ piege: carteDe(cas.piege), sain: carteDe(cas.sain), imite: carteDe(cas.imite) });
  });

  it.skipIf(!process.env.HUMALIS_DOTNET)('Windows (Agents.cs compilé) : les mêmes textes', () => {
    const r = compiler(PROGRAMME);
    const { fichiers } = genererProjetWindows(pourLaCible(r.application!, 'windows'), { nom: 'boutique', source: 'boutique.humalis' });
    const agents = fichiers.get('Humalis/Agents.cs') as string;
    // La lecture d'une demande, telle que produite : le reste du fichier parle au serveur et à la fenêtre.
    const lecture = agents.slice(agents.indexOf('    private static bool EstCache('), agents.indexOf('    public static void Ajouter('));
    const fiche = agents.slice(agents.indexOf('public sealed class AccordAgentHumalis'), agents.indexOf('public static class AccordsAgent'));
    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-carte-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), fichiers.get('Humalis/Valeurs.cs') as string);
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      writeFileSync(join(dossier, 'Accords.cs'), `using System;\nusing System.Collections.Generic;\nusing System.Linq;\nusing System.Text;\nnamespace Humalis;\n${fiche}\npublic static class AccordsAgent\n{\n    public static readonly List<AccordAgentHumalis> Liste = new();\n${lecture}}\n`);
      writeFileSync(join(dossier, 'pieges.json'), PIEGES_JSON);
      writeFileSync(join(dossier, 'Program.cs'), `using Humalis;
var cas = V.LireJson(System.IO.File.ReadAllText(args[0]));
var sortie = new Fiche();
foreach (var nom in new[] { "piege", "sain", "imite" })
{
    var a = AccordsAgent.Lire(V.Champ(cas, nom), "/api/aide", "conseiller", "u1")!;
    sortie[nom] = V.FicheDe(("agent", a.Agent), ("action", a.Action), ("donnee", a.Donnee), ("cible", a.Cible), ("libelle", a.Libelle), ("parametres", a.Parametres), ("roleRequis", a.RoleRequis ?? ""));
}
System.Console.OutputEncoding = new System.Text.UTF8Encoding(false);
System.Console.Write(V.EcrireJson(sortie));
`);
      const exec = spawnSync(process.env.HUMALIS_DOTNET!, ['run', '-v', 'q', '--', 'pieges.json'], { cwd: dossier, encoding: 'utf8', timeout: 170_000, env: { ...process.env, DOTNET_NOLOGO: '1', DOTNET_CLI_TELEMETRY_OPTOUT: '1' } });
      expect(exec.status, exec.stdout + exec.stderr).toBe(0);
      verifierSortie(JSON.parse(exec.stdout));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);
});
