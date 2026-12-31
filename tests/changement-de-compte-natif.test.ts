/**
 * Une donnée locale par compte, sur iPhone, iPad, Mac, Android et Windows, quand le compte change : les mêmes règles que
 * sur le web (changement-de-compte-web.test.ts). Le code produit est compilé et lancé pour de vrai quand l'outil est là.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { pourLaCible } from '../src/ri/plateforme.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { avecSwift, jvm } from './aide-serveur-natif.js';
import { programme } from './analyse/aide.js';

const SOURCE = programme(
  'serveur "carnet" :',
  '>donnee note par compte :',
  '>>titre : texte',
  '>route "notes" :',
  '>>connecte peut lire et creer note',
  '>>connecte peut modifier et supprimer note',
  '',
  'donnee locale notes :',
  '>titre : texte',
  '>synchronisee avec "notes"',
  '',
  'page "accueil" :',
  '>pour chaque n dans notes :',
  '>>texte n.titre',
);
const application = (cible: 'apple' | 'android' | 'windows') => {
  const r = compiler(SOURCE);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return pourLaCible(r.application!, cible);
};
const options = { nom: 'Essai', source: 'a.humalis' };
const fichier = (fichiers: Map<string, string>, nom: string) => [...fichiers].find(([c]) => c.endsWith(`/${nom}`))![1];
const remplacer = (texte: string, avant: string | RegExp, apres: string) => {
  const sortie = texte.replace(avant, () => apres);
  if (sortie === texte) throw new Error(`le code produit a changé, mettre l'essai à jour : ${String(avant)}`);
  return sortie;
};
const dansUnDossier = (faire: (dossier: string) => string): string[] => {
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-compte-'));
  try { return faire(dossier).split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1)); } finally { rmSync(dossier, { recursive: true, force: true }); }
};
const reussir = (commande: string, args: string[], cwd: string, env = process.env) => {
  const r = spawnSync(commande, args, { cwd, encoding: 'utf8', timeout: 200_000, env });
  if (r.status !== 0) throw new Error(`${r.stdout.split('\n').filter((l) => l.includes('error')).slice(0, 12).join('\n')}\n${r.stderr.split('\n').slice(0, 40).join('\n')}`);
  return r.stdout;
};

/** Ce que chaque plateforme doit dire, dans l'ordre. */
const ATTENDU = [
  'Alice voit [secret d’Alice]',
  'sortie, tout de suite []',
  'visiteur []',
  'Alice revient [secret d’Alice]',
  'Bob voit [note de Bob], Alice vue chez Bob : 0',
  'base de Bob [note de Bob]',
  'pendant l’ouverture, envoyés []',
  'Bob ouvert, envoyés []',
  'Alice retrouve [non envoyée]',
  'base en retard []',
  'écriture finie après le départ []',
];

const SWIFT = String.raw`
@MainActor final class Session {
    static let commun = Session()
    var compteGarde: String?
    var quandCompteSupprime: [@MainActor (String) async -> Void] = []
    func relireSiHorsLigne() async {}
    func attendre() async {}
}
@MainActor final class Messages {
    enum Genre { case erreur, avertissement, reussite }
    static let commun = Messages()
    func afficher(_ texte: String, _ genre: Genre) {}
}
enum Coffre {
    static func copier(_ n: String) -> (OSStatus, Data?) { (errSecItemNotFound, nil) }
    static func ajouter(_ n: String, _ d: Data) -> OSStatus { errSecSuccess }
    static func changer(_ n: String, _ d: Data) -> OSStatus { errSecSuccess }
    static func effacer(_ n: String) {}
}
@MainActor final class Serveur {
    static let commun = Serveur()
    var envoyes: [String] = []
    var coupe = false
    var lire: @MainActor () async -> [(String, String)] = { [] }
    func brut(_ chemin: String, methode: String = "GET", envoi: [String: ValeurHumalis]? = nil, filtres: [(String, String)] = []) async throws -> (statut: Int, corps: ValeurHumalis) {
        if methode == "POST" {
            let envois = (envoi?["envois"] ?? .liste([])).enListe
            envoyes += envois.map { $0["valeurs"]["titre"].enTexte }
            if coupe { throw URLError(.notConnectedToInternet) }
            return (200, .fiche(["resultats": .liste(envois.map { .fiche(["id": $0["id"], "operation": $0["operation"], "etat": .texte("applique")]) })]))
        }
        if coupe { throw URLError(.notConnectedToInternet) }
        let lues = await lire()
        return (200, .fiche(["changements": .liste(lues.map { .fiche(["id": .texte($0.0), "valeurs": .fiche(["titre": .texte($0.1)])]) }), "curseur": .nombre(1), "encore": .booleen(false)]))
    }
}
/** Une porte : une base dont le nom est retenu attend pour s'ouvrir, ou pour écrire. */
final class Portes: @unchecked Sendable {
    static let communes = Portes()
    private let verrou = NSLock()
    private var retenues = Set<String>()
    func retenir(_ n: String) { verrou.withLock { _ = retenues.insert(n) } }
    func ouvrir(_ n: String) { verrou.withLock { _ = retenues.remove(n) } }
    func attendre(_ quoi: String) { while verrou.withLock({ retenues.contains { quoi.hasSuffix($0) } }) { usleep(3000) } }
}
`;
const SWIFT_PRINCIPAL = String.raw`
@MainActor final class Essai {
    var liste: [ValeurHumalis] = []
    var vues: [String] = []
    var donnee: DonneeLocaleHumalis!
    init(_ nom: String) {
        donnee = DonneeLocaleHumalis(reglages: .init(cle: "carnet", nom: nom, chiffree: false, champs: ["titre"], route: "/api/notes", publique: false), lire: { self.liste }, ecrire: { self.liste = $0; self.vues.append(self.titres) }, normaliser: { .fiche($0) })
    }
    var titres: String { "[" + liste.map { $0["titre"].enTexte }.joined(separator: ", ") + "]" }
    func ajouter(_ t: String) { liste.append(.fiche(["titre": .texte(t)])); donnee.marquer() }
}
func pause(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
let s = Serveur.commun, portes = Portes.communes
do {
    let e = Essai("un")
    e.donnee.changerCompte("alice"); await pause(200)
    e.ajouter("secret d’Alice"); await pause(100)
    print("§Alice voit " + e.titres)
    e.donnee.changerCompte(nil)
    print("§sortie, tout de suite " + e.titres)
    await pause(200); print("§visiteur " + e.titres)
    e.donnee.changerCompte("alice"); await pause(200)
    print("§Alice revient " + e.titres)
    e.donnee.changerCompte(nil); await pause(100)
}
do {
    let e = Essai("deux")
    var libre = false
    s.lire = { while !libre { await pause(5) }; return [("a1", "secret d’Alice")] }
    e.donnee.changerCompte("alice"); await pause(200)
    s.lire = { [("b1", "note de Bob")] }
    e.donnee.changerCompte("bob"); await pause(200)
    libre = true; await pause(900)
    print("§Bob voit \(e.titres), Alice vue chez Bob : \(e.vues.filter { $0.contains("Alice") }.count)")
    let relue = Essai("deux"); s.coupe = true
    relue.donnee.changerCompte("bob"); await pause(200)
    print("§base de Bob " + relue.titres)
    e.donnee.changerCompte(nil); relue.donnee.changerCompte(nil); await pause(100)
    s.coupe = false; s.lire = { [] }
}
do {
    let e = Essai("trois")
    e.donnee.changerCompte("alice"); await pause(200)
    s.envoyes = []; s.coupe = true
    e.ajouter("non envoyée"); await pause(20)
    portes.retenir("trois:bob"); e.donnee.changerCompte("bob"); await pause(900)
    print("§pendant l’ouverture, envoyés [\(s.envoyes.joined(separator: ", "))]")
    portes.ouvrir("trois:bob"); await pause(300)
    print("§Bob ouvert, envoyés [\(s.envoyes.joined(separator: ", "))]")
    e.donnee.changerCompte("alice"); await pause(200)
    print("§Alice retrouve " + e.titres)
    s.coupe = false; e.donnee.changerCompte(nil); await pause(100)
}
do {
    let e = Essai("quatre")
    e.donnee.changerCompte("alice"); await pause(200)
    e.ajouter("secret d’Alice"); await pause(100)
    e.donnee.changerCompte(nil); await pause(200)
    e.vues = []
    portes.retenir("lire"); e.donnee.changerCompte("alice"); await pause(100)
    e.donnee.changerCompte("bob"); await pause(50)
    portes.ouvrir("lire"); await pause(300)
    print("§base en retard [\(e.vues.filter { $0.contains("Alice") }.joined())]")
    e.donnee.changerCompte(nil); await pause(100)
}
do {
    let e = Essai("cinq")
    e.donnee.changerCompte("alice"); await pause(200)
    s.lire = { portes.retenir("appliquer"); return [("a1", "secret d’Alice")] }
    e.ajouter("x"); await pause(700)
    e.vues = []; s.lire = { [] }
    e.donnee.changerCompte(nil); await pause(50)
    portes.ouvrir("appliquer"); await pause(300)
    print("§écriture finie après le départ [\(e.vues.filter { $0.contains("Alice") }.joined())]")
}
`;

describe.skipIf(!avecSwift)('sur iPhone, iPad et Mac', () => {
  it('le compte change : rien d’un compte n’arrive chez un autre', () => {
    const { fichiers } = genererProjetApple(application('apple'), options);
    let locales = fichier(fichiers, 'DonneesLocales.swift');
    // L'ouverture, la lecture et l'écriture d'une base attendent quand l'essai retient leur porte.
    locales = remplacer(locales, 'Task.detached { try ouvrirBaseHumalis(', 'Task.detached { Portes.communes.attendre(nom); return try ouvrirBaseHumalis(');
    locales = remplacer(locales, /    func lire\(\) throws -> ContenuBaseHumalis \{\n/, '    func lire() throws -> ContenuBaseHumalis {\n        Portes.communes.attendre("lire")\n');
    locales = remplacer(locales, /    func appliquer\(_ e: EcrituresBaseHumalis\) throws \{\n/, '    func appliquer(_ e: EcrituresBaseHumalis) throws {\n        Portes.communes.attendre("appliquer")\n');
    const lignes = dansUnDossier((dossier) => {
      const noms = ['Valeurs.swift', 'Formats.swift'];
      for (const nom of noms) writeFileSync(join(dossier, nom), fichier(fichiers, nom));
      writeFileSync(join(dossier, 'DonneesLocales.swift'), locales);
      writeFileSync(join(dossier, 'Bouchons.swift'), `import Foundation\nimport Security\n${SWIFT}`);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation\nsetbuf(stdout, nil)\n${SWIFT_PRINCIPAL}\nexit(0)\n`);
      const env = { ...process.env, HOME: dossier, CFFIXED_USER_HOME: dossier };
      reussir('swiftc', ['-swift-version', '5', '-module-cache-path', join(dossier, 'cache'), '-o', 'essai', ...noms, 'DonneesLocales.swift', 'Bouchons.swift', 'main.swift'], dossier, env);
      return reussir(join(dossier, 'essai'), [], dossier, env);
    });
    expect(lignes).toEqual(ATTENDU);
  }, 240_000);
});

const KOTLIN_BOUCHONS = String.raw`
val FIL = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
interface MutableState<T> { var value: T; operator fun component1(): T; operator fun component2(): (T) -> Unit }
class Etat<T>(var value: T)
fun <T> mutableStateOf(v: T) = Etat(v)
class Looper { companion object { private val seul = Looper(); fun getMainLooper() = seul; fun myLooper() = seul } }
class Handler(l: Looper) { fun post(r: () -> Unit) = r() }
object Log { fun e(j: String, m: String, e: Throwable) { System.err.println(m + " " + e) } }
object Appli { val contexte = Any() }
object Messages { fun afficher(t: String, g: String) {} }
object DonneesLocales { fun confierAuSysteme() {}; fun reseauPresent() = true }
fun effacerBaseLocale(c: Any, nom: String, chiffree: Boolean) {}
/** Une porte : une base dont le nom est retenu attend pour s'ouvrir, lire ou écrire. */
object Portes {
    private val retenues = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
    fun retenir(n: String) { retenues.add(n) }
    fun ouvrir(n: String) { retenues.remove(n) }
    fun attendre(quoi: String) { while (retenues.any { quoi.endsWith(it) }) Thread.sleep(3) }
}
class Contenu { val fiches = LinkedHashMap<String, FicheBase>(); val file = LinkedHashMap<String, LigneFile>(); var curseur = 0L }
val DISQUE = java.util.concurrent.ConcurrentHashMap<String, Contenu>()
open class BaseSqlite(c: Any?, nom: String, chiffree: Boolean) : BaseLocale {
    private val contenu: Contenu
    init { Portes.attendre(nom); contenu = DISQUE.getOrPut(nom) { Contenu() } }
    override fun lire(): LuDeBase { Portes.attendre("lire"); return LuDeBase(contenu.fiches.values.toList(), contenu.file.values.toList(), contenu.curseur) }
    override fun appliquer(e: Ecritures) {
        Portes.attendre("appliquer")
        for (f in e.fiches) contenu.fiches[f.id] = f
        for (id in e.retirees) contenu.fiches.remove(id)
        for (id in e.envoyees) contenu.file.remove(id)
        for (l in e.file) contenu.file[l.id] = l
        e.curseur?.let { contenu.curseur = it }
    }
    override fun fermer() {}
}
class BaseEnMemoire : BaseSqlite(null, "memoire", false)
object TransportServeur : TransportSynchro {
    val envoyes = mutableListOf<String>()
    var coupe = false
    var lire: suspend () -> List<Pair<String, String>> = { emptyList() }
    override suspend fun envoyer(chemin: String, corps: Map<String, Any?>): ReponseSynchro {
        val envois = liste(corps["envois"])
        for (e in envois) envoyes.add(texte(champ(champ(e, "valeurs"), "titre")))
        if (coupe) throw IOException("hors ligne")
        return ReponseSynchro(200, mapOf("resultats" to envois.map { mapOf("id" to champ(it, "id"), "operation" to champ(it, "operation"), "etat" to "applique") }))
    }
    override suspend fun lire(chemin: String): ReponseSynchro {
        if (coupe) throw IOException("hors ligne")
        val lues = lire()
        return ReponseSynchro(200, mapOf("changements" to lues.map { mapOf("id" to it.first, "valeurs" to mapOf("titre" to it.second)) }, "curseur" to 1.0, "encore" to false))
    }
}
`;
const KOTLIN_PRINCIPAL = String.raw`
class Essai(nom: String) {
    val donnee = DonneeLocale(ReglagesLocale(nom, false, listOf("titre"), "/api/notes", false), emptyList<Any?>())
    val titres get() = "[" + liste(donnee.value).joinToString(", ") { texte(champ(it, "titre")) } + "]"
    fun ajouter(t: String) { donnee.value = liste(donnee.value) + mapOf("titre" to t) }
}
fun dire(t: String) = println("§" + t)
fun main() {
    System.setOut(java.io.PrintStream(System.out, true, "UTF-8"))
    kotlinx.coroutines.runBlocking(FIL) {
        val s = TransportServeur
        run {
            val e = Essai("un")
            e.donnee.changerCompte("alice"); delay(150)
            e.ajouter("secret d’Alice"); delay(50)
            dire("Alice voit " + e.titres)
            e.donnee.changerCompte(null)
            dire("sortie, tout de suite " + e.titres)
            delay(150); dire("visiteur " + e.titres)
            e.donnee.changerCompte("alice"); delay(150)
            dire("Alice revient " + e.titres)
            e.donnee.changerCompte(null); delay(50)
        }
        run {
            val e = Essai("deux"); var libre = false
            s.lire = { while (!libre) delay(5); listOf("a1" to "secret d’Alice") }
            e.donnee.changerCompte("alice"); delay(200)
            s.lire = { listOf("b1" to "note de Bob") }
            e.donnee.changerCompte("bob"); delay(150)
            libre = true
            var vues = 0
            repeat(180) { if (e.titres.contains("Alice")) vues++; delay(5) }
            dire("Bob voit " + e.titres + ", Alice vue chez Bob : " + vues)
            dire("base de Bob [" + DISQUE["deux:bob"]!!.fiches.values.joinToString(", ") { texte(it.valeurs["titre"]) } + "]")
            s.lire = { emptyList() }
            e.donnee.changerCompte(null); delay(50)
        }
        run {
            val e = Essai("trois")
            e.donnee.changerCompte("alice"); delay(150)
            s.envoyes.clear(); s.coupe = true
            e.ajouter("non envoyée"); delay(20)
            Portes.retenir("trois:bob"); e.donnee.changerCompte("bob"); delay(900)
            dire("pendant l’ouverture, envoyés " + s.envoyes)
            Portes.ouvrir("trois:bob"); delay(200)
            dire("Bob ouvert, envoyés " + s.envoyes)
            e.donnee.changerCompte("alice"); delay(150)
            dire("Alice retrouve " + e.titres)
            s.coupe = false; e.donnee.changerCompte(null); delay(50)
        }
        run {
            val e = Essai("quatre")
            e.donnee.changerCompte("alice"); delay(150)
            e.ajouter("secret d’Alice"); delay(50)
            e.donnee.changerCompte(null); delay(150)
            Portes.retenir("lire"); e.donnee.changerCompte("alice"); delay(100)
            e.donnee.changerCompte("bob"); delay(50)
            Portes.ouvrir("lire")
            var vues = ""
            repeat(100) { if (e.titres.contains("Alice")) vues = e.titres; delay(2) }
            dire("base en retard [" + vues + "]")
            e.donnee.changerCompte(null); delay(50)
        }
        run {
            val e = Essai("cinq")
            e.donnee.changerCompte("alice"); delay(150)
            s.lire = { Portes.retenir("appliquer"); listOf("a1" to "secret d’Alice") }
            e.ajouter("x"); delay(700)
            s.lire = { emptyList() }
            e.donnee.changerCompte(null); delay(50)
            Portes.ouvrir("appliquer")
            var vues = ""
            repeat(100) { if (e.titres.contains("Alice")) vues = e.titres; delay(2) }
            dire("écriture finie après le départ [" + vues + "]")
        }
    }
    System.out.flush()
    Runtime.getRuntime().halt(0)
}
`;

describe.skipIf('raison' in jvm)('sur Android', () => {
  it('le compte change : rien d’un compte n’arrive chez un autre', () => {
    if ('raison' in jvm) return;
    const { fichiers } = genererProjetAndroid(application('android'), options as never);
    const locales = fichier(fichiers, 'DonneesLocales.kt');
    const entre = (debut: string, fin: string) => {
      const [i, j] = [locales.indexOf(debut), locales.indexOf(fin)];
      if (i < 0 || j <= i) throw new Error(`le code produit a changé, mettre l'essai à jour : ${debut}`);
      return locales.slice(i, j);
    };
    // Le cœur et la donnée locale tels quels ; la base SQLite, le réseau et l'écran sont ceux de l'essai.
    const paquet = locales.match(/^package (.+)$/m)![1]!;
    const imports = locales.split('\n').filter((l) => /^import (java|kotlinx)/.test(l)).join('\n');
    const code = `${entre('private const val LOT', '// ─── La base')}\n${entre('/**\n * Une donnée locale : pour les pages', '/** Toutes les données locales de l\'application')}`.replaceAll('Dispatchers.Main', 'FIL');
    const lignes = dansUnDossier((dossier) => {
      const noms = ['Valeurs.kt', 'Formats.kt'];
      for (const nom of noms) writeFileSync(join(dossier, nom), fichier(fichiers, nom));
      writeFileSync(join(dossier, 'Essai.kt'), `package ${paquet}\n${imports}\n${code}\n${KOTLIN_BOUCHONS}\n${KOTLIN_PRINCIPAL}`);
      reussir(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', ...noms, 'Essai.kt'], dossier);
      return reussir(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), `${paquet}.EssaiKt`], dossier);
    });
    expect(lignes).toEqual(ATTENDU);
  }, 240_000);
});

const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
const CSPROJ = `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><OutputType>Exe</OutputType><TargetFramework>net10.0</TargetFramework><Nullable>enable</Nullable><ImplicitUsings>disable</ImplicitUsings><LangVersion>latest</LangVersion><UseAppHost>false</UseAppHost></PropertyGroup></Project>`;
const CS_PRINCIPAL = String.raw`
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Humalis;

public sealed class Reseau : ITransportLocal
{
    public List<string> Envoyes = new();
    public bool Coupe;
    public Func<Task<(string, string)[]>> Lues = () => Task.FromResult(Array.Empty<(string, string)>());
    public Task<ReponseLocale> Envoyer(string chemin, Fiche corps)
    {
        var envois = V.L(V.Champ(corps, "envois"));
        foreach (var e in envois) Envoyes.Add(V.T(V.Champ(V.Champ(e, "valeurs"), "titre")));
        if (Coupe) throw new InvalidOperationException("hors ligne");
        return Task.FromResult(new ReponseLocale(200, V.FicheDe(("resultats", new Liste(envois.Select(e => (object?)V.FicheDe(("id", V.Champ(e, "id")), ("operation", V.Champ(e, "operation")), ("etat", "applique"))))))));
    }
    public async Task<ReponseLocale> Lire(string chemin)
    {
        if (Coupe) throw new InvalidOperationException("hors ligne");
        var lues = await Lues();
        return new ReponseLocale(200, V.FicheDe(("changements", new Liste(lues.Select(l => (object?)V.FicheDe(("id", l.Item1), ("valeurs", V.FicheDe(("titre", l.Item2))))))), ("curseur", 1.0), ("encore", false)));
    }
}

/// <summary>Une base qui attend sa porte pour lire ou écrire.</summary>
public sealed class BaseLente : IBaseLocale
{
    private readonly BaseEnMemoire vraie = new();
    public Task Lecture = Task.CompletedTask, Ecriture = Task.CompletedTask;
    public async Task<LectureLocale> Lire() { await Lecture; return await vraie.Lire(); }
    public async Task Appliquer(EcrituresLocales e) { await Ecriture; await vraie.Appliquer(e); }
    public string Titres => "[" + string.Join(", ", vraie.Lire().Result.Fiches.Select(f => V.T(V.Champ(f.Valeurs, "titre")))) + "]";
    public void Dispose() { }
}

public sealed class Essai
{
    public Reseau Reseau = new();
    public Liste Liste = new();
    public List<string> Vues = new();
    public CoeurLocal Coeur;
    public Essai() { Coeur = new CoeurLocal(new OptionsCoeur { Champs = new[] { "titre" }, Route = "/api/notes", Transport = Reseau, Lire = () => Liste, Ecrire = l => { Liste = l; Vues.Add(Titres); Coeur!.Observer(l); } }); }
    public string Titres => "[" + string.Join(", ", Liste.Select(f => V.T(V.Champ(f, "titre")))) + "]";
    public async Task Ajouter(string t) { Liste = new Liste(Liste) { V.FicheDe(("titre", t)) }; Coeur.Observer(Liste); await Coeur.Fini(); }
    /// <summary>Le changement de compte de DonneeLocale : suspendre, puis ouvrir.</summary>
    public Task Changer(BaseLente b) { Coeur.Suspendre(); return Coeur.Ouvrir(b); }
}

public static class Programme
{
    static void Dire(string t) => Console.WriteLine("§" + t);
    public static async Task Main()
    {
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        {
            var e = new Essai(); BaseLente alice = new(), visiteur = new();
            await e.Coeur.Ouvrir(alice); await e.Ajouter("secret d’Alice");
            Dire("Alice voit " + e.Titres);
            e.Coeur.Suspendre();
            Dire("sortie, tout de suite " + e.Titres);
            await e.Coeur.Ouvrir(visiteur); Dire("visiteur " + e.Titres);
            await e.Changer(alice); Dire("Alice revient " + e.Titres);
        }
        {
            var e = new Essai(); BaseLente alice = new(), bob = new(); var porte = new TaskCompletionSource();
            await e.Coeur.Ouvrir(alice);
            e.Reseau.Lues = async () => { await porte.Task; return new[] { ("a1", "secret d’Alice") }; };
            var synchro = e.Coeur.Synchroniser(); await Task.Delay(30);
            e.Reseau.Lues = () => Task.FromResult(new[] { ("b1", "note de Bob") });
            await e.Changer(bob); porte.SetResult(); await synchro; await e.Coeur.Synchroniser();
            Dire("Bob voit " + e.Titres + ", Alice vue chez Bob : " + e.Vues.Count(v => v.Contains("Alice")));
            Dire("base de Bob " + bob.Titres);
        }
        {
            var e = new Essai(); BaseLente alice = new(), bob = new(); var porte = new TaskCompletionSource();
            await e.Coeur.Ouvrir(alice); e.Reseau.Coupe = true; await e.Ajouter("non envoyée");
            bob.Lecture = porte.Task; var ouverture = e.Changer(bob);
            await e.Coeur.Synchroniser(); Dire("pendant l’ouverture, envoyés [" + string.Join(", ", e.Reseau.Envoyes) + "]");
            porte.SetResult(); await ouverture; e.Reseau.Coupe = false;
            await e.Coeur.Synchroniser(); Dire("Bob ouvert, envoyés [" + string.Join(", ", e.Reseau.Envoyes) + "]");
            await e.Changer(alice); Dire("Alice retrouve " + e.Titres);
        }
        {
            var e = new Essai(); BaseLente alice = new(), bob = new(); var porte = new TaskCompletionSource();
            await e.Coeur.Ouvrir(alice); await e.Ajouter("secret d’Alice"); await e.Changer(new BaseLente());
            e.Vues.Clear(); alice.Lecture = porte.Task;
            var retard = e.Changer(alice); await Task.Delay(30); var suite = e.Changer(bob);
            porte.SetResult(); await retard; await suite;
            Dire("base en retard [" + string.Concat(e.Vues.Where(v => v.Contains("Alice"))) + "]");
        }
        {
            var e = new Essai(); BaseLente alice = new(), bob = new(); var porte = new TaskCompletionSource();
            await e.Coeur.Ouvrir(alice);
            e.Reseau.Lues = () => { alice.Ecriture = porte.Task; return Task.FromResult(new[] { ("a1", "secret d’Alice") }); };
            var synchro = e.Coeur.Synchroniser(); await Task.Delay(50);
            e.Vues.Clear(); var suite = e.Changer(bob);
            porte.SetResult(); await synchro; await suite;
            Dire("écriture finie après le départ [" + string.Concat(e.Vues.Where(v => v.Contains("Alice"))) + "]");
        }
    }
}
`;

describe('sur Windows', () => {
  const projet = () => genererProjetWindows(application('windows'), options).fichiers;

  it.skipIf(spawnSync(DOTNET, ['--version']).status !== 0)('le compte change : rien d’un compte n’arrive chez un autre', () => {
    const fichiers = projet();
    const coeur = fichier(fichiers, 'CoeurLocal.cs');
    const [sqlite, memoire] = [coeur.indexOf('/// <summary>Scelle la clé d\'une base'), coeur.indexOf('public sealed class BaseEnMemoire')];
    expect(sqlite).toBeGreaterThan(0);
    expect(memoire).toBeGreaterThan(sqlite);
    const lignes = dansUnDossier((dossier) => {
      writeFileSync(join(dossier, 'Essai.csproj'), CSPROJ);
      writeFileSync(join(dossier, 'Valeurs.cs'), fichier(fichiers, 'Valeurs.cs'));
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      // Le cœur et la base en mémoire, tels quels ; SQLite et sa bibliothèque n'entrent pas dans cet essai.
      writeFileSync(join(dossier, 'CoeurLocal.cs'), coeur.slice(0, sqlite).replace('using Microsoft.Data.Sqlite;\n', '') + coeur.slice(memoire));
      writeFileSync(join(dossier, 'Program.cs'), CS_PRINCIPAL);
      reussir(DOTNET, ['build', 'Essai.csproj', '-c', 'Release', '-o', 'sortie', '-p:UseSharedCompilation=false', '-nologo', '-v', 'q'], dossier);
      return reussir(DOTNET, [join('sortie', 'Essai.dll')], dossier);
    });
    expect(lignes).toEqual(ATTENDU);
  }, 240_000);

  it('la donnée locale suspend le cœur quand un compte était déjà connu, jamais à la toute première ouverture', () => {
    expect(fichier(projet(), 'DonneeLocale.cs')).toContain('if (compteConnu) coeur.Suspendre();\n        compteConnu = true;');
  });
});
