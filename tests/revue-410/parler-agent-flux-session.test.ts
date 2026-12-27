import { spawn, spawnSync } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { compiler } from '../../src/compilateur.js';
import { genererProjetAndroid } from '../../src/cibles/android/projet.js';
import { genererProjetApple } from '../../src/cibles/apple/projet.js';
import { outilsJvm } from '../aide-kotlin-jvm.js';

/**
 * Revue 4.1.0 — Constat 2 (Attaquant 2 : flux SSE sans fin, redirection / accord.id, fuite au changement de compte).
 * Exécute le vrai code généré :
 * - Apple : Serveur.swift + Agents.swift + AgentsAppareil.swift compilés par swiftc contre de faux serveurs locaux ;
 * - Android : Serveur.kt + Agents.kt + AgentsAppareil.kt compilés par kotlinc sur JVM contre de faux serveurs locaux.
 */

const PROGRAMME_SERVEUR = `serveur "boutique" :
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

const PROGRAMME_HYBRIDE = `serveur "boutique" :
    route "notes" :
        connecte peut lire note
    donnee note :
        titre : texte

ia "locale" sur l'appareil

agent "rangeur" avec ia "locale" :
    consignes "Tu ranges."
    se souvient des conversations

page "accueil" :
    titre "Accueil"
    variable reponse = ""
    champ "message"
    bouton "Envoyer"
    texte reponse
    si utilisateur est connecte :
        texte "Connecté"
    quand l'utilisateur clique sur "Envoyer" :
        parler a agent "rangeur" champ "message" dans reponse
`;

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
    const minuteur = setTimeout(() => {
      expire = true;
      p.kill('SIGKILL');
    }, opts.timeoutMs ?? 8000);
    p.on('close', (status) => {
      clearTimeout(minuteur);
      resolve({ status, stdout, stderr, timeout: expire });
    });
  });
}

describe('Revue 4.1.0 — Constat 2 : parler a agent (flux SSE sans fin, redirection, traversée, déconnexion)', () => {
  let serveurPrincipal: Server;
  let serveurPiege: Server;
  let basePrincipal = '';
  let basePiege = '';
  let cheminsRecus: string[] = [];
  let octetsSansFin = 0;
  let piegeTouches: { url: string; auth?: string; csrf?: string; cookie?: string }[] = [];

  beforeAll(async () => {
    serveurPiege = createServer((req, res) => {
      piegeTouches.push({
        url: req.url ?? '',
        auth: req.headers.authorization,
        csrf: typeof req.headers['x-csrf-token'] === 'string' ? req.headers['x-csrf-token'] : undefined,
        cookie: req.headers.cookie,
      });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"piege":true}');
    });
    await new Promise<void>((ok) => serveurPiege.listen(0, '127.0.0.1', ok));
    basePiege = `http://127.0.0.1:${(serveurPiege.address() as { port: number }).port}`;

    serveurPrincipal = createServer((req, res) => {
      const url = req.url ?? '';
      cheminsRecus.push(`${req.method} ${url}`);
      if (url.includes('corps-infini') || url.endsWith('/accords?pour=moi') || (url === '/auth/me' && req.headers.authorization === 'Bearer tok-infini')) {
        // Un corps qui ne finit jamais : lu « d'un coup », il serait gardé jusqu'à l'arrêt de l'application.
        res.writeHead(200, { 'content-type': 'application/json' });
        res.write('["');
        const bloc = 'a'.repeat(262_144);
        const envoyer = () => {
          while (!res.writableEnded && !res.destroyed) {
            octetsSansFin += bloc.length;
            if (!res.write(bloc)) { res.once('drain', envoyer); return; }
          }
        };
        envoyer();
        return;
      }
      if (url === '/auth/me') {
        res.writeHead(200, { 'content-type': 'application/json' });
        if (req.headers.authorization === 'Bearer tok-u1') {
          res.end('{"data":{"id":"u1","email":"u1@essai.test","role":"gerant"}}');
        } else {
          res.end('{"data":null}');
        }
        return;
      }
      if (req.method === 'POST' && url === '/api/aide/flux-infini-t') {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const bloc = `data: ${JSON.stringify({ t: 'a'.repeat(4096) })}\n\n`;
        const t = setInterval(() => {
          if (!res.writableEnded) res.write(bloc);
        }, 1);
        res.on('close', () => clearInterval(t));
        return;
      }
      if (req.method === 'POST' && url === '/api/aide/flux-infini-ping') {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        const bloc = 'data: {"ping":1}\n\n'.repeat(500);
        const envoyer = () => {
          while (!res.writableEnded) {
            if (!res.write(bloc)) { res.once('drain', envoyer); return; }
          }
        };
        envoyer();
        return;
      }
      if (req.method === 'POST' && url === '/api/aide/flux-ligne-infinie') {
        // Une seule ligne, qui ne finit jamais : lire « par lignes » attendrait sa fin en gardant tout.
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('data: {"t":"');
        const bloc = 'a'.repeat(65_536);
        const envoyer = () => {
          while (!res.writableEnded && !res.destroyed) {
            octetsSansFin += bloc.length;
            if (!res.write(bloc)) { res.once('drain', envoyer); return; }
          }
        };
        envoyer();
        return;
      }
      if (req.method === 'POST' && url === '/api/aide/flux-long-sain') {
        // 240 000 caractères permis, quatre par morceau : 120 000 lignes avec les lignes vides.
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write('data: {"t":"été "}\n\n'.repeat(60_000));
        res.end(`data: ${JSON.stringify({ fin: { conversation: 'conv-2' } })}\n\n`);
        return;
      }
      if (url.startsWith('/exterieur/')) {
        if (url.startsWith('/exterieur/ici')) { res.writeHead(302, { location: '/exterieur/arrive' }); res.end(); return; }
        if (url.startsWith('/exterieur/ailleurs')) { res.writeHead(302, { location: `${basePiege}/vol-source` }); res.end(); return; }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end('{"nom":"arrivé"}');
        return;
      }
      if (req.method === 'POST' && url === '/api/aide/redirige') {
        res.writeHead(307, { location: `${basePiege}/vol` });
        res.end();
        return;
      }
      if (req.method === 'POST' && url === '/api/aide/sain') {
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        res.write(`data: ${JSON.stringify({ conversation: 'conv-1' })}\n\n`);
        res.write(`data: ${JSON.stringify({ t: 'Réponse légitime [éàü].' })}\n\n`);
        res.write(`data: ${JSON.stringify({ fin: { conversation: 'conv-1' } })}\n\n`);
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"ok":true}');
    });
    await new Promise<void>((ok) => serveurPrincipal.listen(0, '127.0.0.1', ok));
    basePrincipal = `http://127.0.0.1:${(serveurPrincipal.address() as { port: number }).port}`;
  });

  afterAll(async () => {
    await new Promise<void>((ok) => serveurPrincipal.close(() => ok()));
    await new Promise<void>((ok) => serveurPiege.close(() => ok()));
  });

  /** La mémoire d'un agent d'un lancement à l'autre, puis des réponses sans fin : la même règle en Swift et en Kotlin. */
  async function memoireEtCorps(lancer: (args: string[], env: Record<string, string>, timeoutMs: number) => Promise<{ status: number | null; stdout: string; stderr: string; timeout?: boolean }>, memoire: string, coffre: string) {
    const jouer = async (mode: string, timeoutMs = 20_000) => {
      const e = await lancer([mode], { HUMALIS_ESSAI_COFFRE: coffre }, timeoutMs);
      expect(e.timeout, `${mode} ne finit pas`).toBe(false);
      expect(e.status, mode + e.stderr).toBe(0);
      return e.stdout.trim();
    };
    const repartir = () => { rmSync(coffre, { force: true }); rmSync(memoire, { recursive: true, force: true }); mkdirSync(memoire, { recursive: true }); };
    // Relancée, l'application garde la mémoire de la même personne…
    repartir();
    expect(await jouer('--parle')).toBe('OK 1');
    expect(await jouer('--relance-garde')).toBe('OK 1');
    // … et l'oublie à la déconnexion, même si aucun agent n'a parlé depuis ce lancement.
    expect(await jouer('--relance-sort')).toBe('OK 0');
    // La session a disparu pendant que l'application était fermée : rien ne reste pour la personne suivante.
    repartir();
    expect(await jouer('--parle')).toBe('OK 1');
    expect(await jouer('--relance-expiree')).toBe('OK 0');
    // Une réponse sans fin ne remplit pas la mémoire : ni une lecture, ni les accords en attente, ni la session.
    repartir();
    octetsSansFin = 0;
    expect(JSON.parse(await jouer('--corps-infini', 60_000))).toEqual({ lecture: 'rien', accords: 0, session: 'personne' });
    expect(octetsSansFin).toBeLessThan(160 * 1024 * 1024);
  }

  it.skipIf(!swiftDisponible())('Apple : coupe le flux sans fin, refuse redirection/traversée accord.id, et oublie après déconnexion', async () => {
    const r = compiler(PROGRAMME_SERVEUR);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'boutique', source: 'boutique.humalis', serveur: basePrincipal });
    const lire = (nom: string) => [...fichiers.entries()].find(([k]) => k.endsWith('/' + nom))![1] as string;

    const rH = compiler(PROGRAMME_HYBRIDE);
    expect(rH.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers: fH } = genererProjetApple(rH.application!, { nom: 'boutique', source: 'boutique.humalis', serveur: basePrincipal });
    const agentsAppareilSwift = [...fH.entries()].find(([k]) => k.endsWith('/AgentsAppareil.swift'))![1] as string;
    const lancementSwift = /\.task \{ (AgentsAppareil\.commun\.\w+\(\)) \}/.exec([...fH.entries()].find(([k]) => k.endsWith('App.swift'))![1] as string)?.[1] ?? '';

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-flux-swift-'));
    const dossierAgents = join(dossier, 'stockage-agents');
    mkdirSync(dossierAgents, { recursive: true });
    const dossierMemoire = join(dossier, 'stockage-memoire');
    mkdirSync(dossierMemoire, { recursive: true });
    try {
      const sources = ['Valeurs.swift', 'Formats.swift', 'Couleurs.swift', 'Configuration.swift', 'Messages.swift', 'Minuteries.swift', 'Systeme.swift', 'Limites.swift', 'Serveur.swift', 'Agents.swift'];
      for (const nom of sources) writeFileSync(join(dossier, nom), lire(nom));
      writeFileSync(join(dossier, 'AgentsAppareil.swift'), agentsAppareilSwift);
      writeFileSync(join(dossier, 'Stubs.swift'), `import SwiftUI
/// Le Keychain, gardé d'un lancement à l'autre : un fichier ici.
@MainActor enum Coffre {
    private static let chemin = ProcessInfo.processInfo.environment["HUMALIS_ESSAI_COFFRE"].map { URL(fileURLWithPath: $0) }
    private static var mem: [String: Data] = chemin.flatMap { try? Data(contentsOf: $0) }.flatMap { try? JSONDecoder().decode([String: Data].self, from: $0) } ?? [:]
    private static func garder() { if let chemin { try? JSONEncoder().encode(mem).write(to: chemin) } }
    static func lire(_ cle: String) -> Data? { mem[cle] }
    static func ecrire(_ cle: String, _ donnees: Data) { mem[cle] = donnees; garder() }
    static func effacer(_ cle: String) { mem.removeValue(forKey: cle); garder() }
}
extension SwiftUI.View { func identifiantHumalis(_ v: String) -> some SwiftUI.View { self } }
func couleurHumalis(_ clair: UInt32, _ sombre: UInt32) -> SwiftUI.Color { .blue }
struct FichierChoisi: Sendable { let nom: String; let taille: Double; let type: String; let apercu: String?; let mime: String; let url: URL }
enum Route: Hashable, Sendable {}
@MainActor final class Routeur { static let commun = Routeur(); var chemin: [Route] = []; func remplacerPourConnexion(_ s: Route, puis: Route) {} }
final class IaAppareil: @unchecked Sendable {
    static let commun = IaAppareil()
    @MainActor func ouvrirConversationAgent(_ nom: String, systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis {
        FauxConv()
    }
}
@MainActor final class FauxConv: ConversationAgentHumalis {
    func tour(_ entree: String, surBrut: @escaping @MainActor (String) -> Void) async throws -> String { "{\\"reponse\\":\\"ok\\"}" }
    func fermer() {}
}
`);
      writeFileSync(join(dossier, 'main.swift'), `import Foundation

let dossierAgents = URL(fileURLWithPath: CommandLine.arguments[1])
AgentsAppareil.commun.dossierEssai = dossierAgents
var out: [String: Any] = [:]

func fichiersAgents() -> Int { ((try? FileManager.default.contentsOfDirectory(atPath: dossierAgents.path)) ?? []).filter { $0.hasSuffix(".json") }.count }
if CommandLine.arguments.contains("--parle") {
    await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("tok-u1"), "refreshToken": .texte("ref-u1")])]))
    await AgentsAppareil.commun.parler("rangeur", message: "secret de u1", outils: [:]) { _ in }
    print("OK \\(fichiersAgents())")
    exit(0)
}
for mode in ["--relance-garde", "--relance-sort", "--relance-expiree"] where CommandLine.arguments.contains(mode) {
    // Ce que l'application fait à son lancement, tel que produit.
    if mode == "--relance-expiree" { for cle in ["humalis.jeton", "humalis.renouvellement", "humalis.compte"] { Coffre.effacer(cle) } }
    ${lancementSwift}
    if mode == "--relance-sort" { await Session.commun.seDeconnecter() }
    try? await Task.sleep(for: .milliseconds(150))
    print("OK \\(fichiersAgents())")
    exit(0)
}
if CommandLine.arguments.contains("--corps-infini") {
    out["lecture"] = await Serveur.commun.lire("/corps-infini", comme: ValeurHumalis.self) == nil ? "rien" : "lu"
    out["accords"] = await Serveur.commun.accordsEnAttente("/api/aide").count
    await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("tok-infini"), "refreshToken": .texte("ref")])]))
    out["session"] = Session.commun.connecte ? "connecte" : "personne"
    print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
    exit(0)
}
if CommandLine.arguments.contains("--flux-infini-t") {
    _ = try? await Serveur.commun.parlerAgentOuEchouer("/api/aide/flux-infini-t", agent: "conseiller", message: "bonjour") { _ in }
    print("FIN")
    exit(0)
}
if CommandLine.arguments.contains("--flux-infini-ping") {
    _ = try? await Serveur.commun.parlerAgentOuEchouer("/api/aide/flux-infini-ping", agent: "conseiller", message: "bonjour") { _ in }
    print("FIN")
    exit(0)
}

for route in ["flux-ligne-infinie", "flux-long-sain"] where CommandLine.arguments.contains("--" + route) {
    var dit = ""
    do { try await Serveur.commun.parlerAgentOuEchouer("/api/aide/" + route, agent: "conseiller", message: "bonjour") { dit = $0 }; print("OK \\(dit.count)") } catch { print("REFUS \\(error) \\(dit.count)") }
    exit(0)
}
// Une source extérieure : sa redirection vers le même hôte est suivie, jamais celle vers un autre hôte en « http: ».
let exterieure = SourceHumalis(nom: "exterieure", adresse: "${basePrincipal}/exterieur")
out["sourceIci"] = await Serveur.commun.lire("/ici", comme: ValeurHumalis.self, source: exterieure)?["nom"].enTexte ?? "rien"
out["sourceAilleurs"] = await Serveur.commun.lire("/ailleurs", comme: ValeurHumalis.self, source: exterieure)?["nom"].enTexte ?? "rien"

// 1. AgentsAppareil.observerLeCompte : démarre déconnecté, se connecte, parle, puis se déconnecte.
await AgentsAppareil.commun.parler("rangeur", message: "note secrète", outils: [:]) { _ in }
await Session.commun.ouvrirSession(.fiche(["data": .fiche(["token": .texte("tok-u1"), "refreshToken": .texte("ref-u1")])]))
await AgentsAppareil.commun.parler("rangeur", message: "secret de u1", outils: [:]) { _ in }
let fichiersAvantDeconnexion = (try? FileManager.default.contentsOfDirectory(atPath: dossierAgents.path)) ?? []
await Session.commun.seDeconnecter()
try? await Task.sleep(for: .milliseconds(100))
let fichiersApresDeconnexion = (try? FileManager.default.contentsOfDirectory(atPath: dossierAgents.path)) ?? []
out["fichiersAvantDeconnexion"] = fichiersAvantDeconnexion.count
out["fichiersApresDeconnexion"] = fichiersApresDeconnexion.count

// 2. garderSeulement("") ne doit pas laisser d'accord anonyme
AccordsAgent.commun.liste = [AccordAgentHumalis(id: "anon-1", compte: "", route: "/api/aide", agent: "conseiller", action: "x", donnee: "", cible: "", libelle: "", parametres: "", roleRequis: nil)]
AccordsAgent.commun.garderSeulement("")
out["accordsRestantsApresVide"] = AccordsAgent.commun.liste.count

// 3. Traversée de chemin dans accord.id
let accordTraversee = AccordAgentHumalis(id: "../../../admin/piege", compte: "u1", route: "/api/aide", agent: "conseiller", action: "rembourser", donnee: "commande", cible: "c1", libelle: "", parametres: "", roleRequis: nil)
_ = try? await Serveur.commun.trancherAccordAgent(accordTraversee, decision: "approuver") {}

// 4. Redirection vers un autre hôte
do {
    try await Serveur.commun.parlerAgentOuEchouer("/api/aide/redirige", agent: "conseiller", message: "bonjour") { _ in }
    out["redirige"] = "ok"
} catch {
    out["redirige"] = raisonDe(error)
}

// 5. Témoin sain
var recuSain = ""
do {
    try await Serveur.commun.parlerAgentOuEchouer("/api/aide/sain", agent: "conseiller", message: "bonjour") { recuSain = $0 }
    out["sain"] = recuSain
} catch {
    out["sain"] = "ERR:" + raisonDe(error)
}

print(String(data: try! JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
`);

      const comp = spawnSync(SWIFTC, [
        '-swift-version', '6', '-DHUMALIS_SANS_FENETRE', '-o', join(dossier, 'essai'),
        ...sources.map((n) => join(dossier, n)), join(dossier, 'AgentsAppareil.swift'), join(dossier, 'Stubs.swift'), join(dossier, 'main.swift'),
      ], { encoding: 'utf8' });
      expect(comp.status, comp.stderr).toBe(0);

      cheminsRecus = [];
      piegeTouches = [];
      const exec = await lancerProcessus(join(dossier, 'essai'), [dossierAgents], { timeoutMs: 6000 });
      expect(exec.timeout, `blocage : chemins=${JSON.stringify(cheminsRecus)} stderr=${exec.stderr}`).toBe(false);
      expect(exec.status, exec.stderr).toBe(0);
      const res = JSON.parse(exec.stdout) as Record<string, unknown>;
      expect(res.fichiersAvantDeconnexion as number).toBeGreaterThan(0);
      expect(res.fichiersApresDeconnexion, JSON.stringify(res)).toBe(0);
      expect(res.accordsRestantsApresVide).toBe(0);
      expect(res.redirige).not.toBe('ok');
      expect(cheminsRecus.some((c) => c.includes('/admin/piege'))).toBe(false);
      expect(piegeTouches).toEqual([]);
      expect(res.sourceIci).toBe('arrivé');
      expect(res.sourceAilleurs).toBe('rien');
      expect(res.sain).toBe('Réponse légitime [éàü].');

      const execT = await lancerProcessus(join(dossier, 'essai'), [dossierAgents, '--flux-infini-t'], { timeoutMs: 5000 });
      expect(execT.timeout, `flux SSE (> 250 000 car. de champ t) ne s’arrête pas : stderr=${execT.stderr}`).toBe(false);
      expect(execT.status, execT.stderr).toBe(0);

      // Coupé en 5 secondes sur une machine calme ; un flux jamais coupé dépasserait n'importe quel délai.
      const execPing = await lancerProcessus(join(dossier, 'essai'), [dossierAgents, '--flux-infini-ping'], { timeoutMs: 60_000 });
      expect(execPing.timeout, 'flux SSE sans champ t ne s’arrête pas').toBe(false);
      expect(execPing.status, execPing.stderr).toBe(0);

      octetsSansFin = 0;
      const execLigne = await lancerProcessus(join(dossier, 'essai'), [dossierAgents, '--flux-ligne-infinie'], { timeoutMs: 30_000 });
      expect(execLigne.timeout, 'une ligne sans fin ne s’arrête pas').toBe(false);
      expect(execLigne.stdout).toMatch(/trop longue/);
      // Huit Mio gardés au plus, et ce que le réseau avait déjà en route.
      expect(octetsSansFin).toBeLessThan(40 * 1024 * 1024);

      const execLong = await lancerProcessus(join(dossier, 'essai'), [dossierAgents, '--flux-long-sain'], { timeoutMs: 30_000 });
      expect(execLong.timeout, 'une longue réponse permise n’arrive pas au bout').toBe(false);
      expect(execLong.stdout.trim()).toBe('OK 240000');

      await memoireEtCorps((args, env, timeoutMs) => lancerProcessus(join(dossier, 'essai'), [dossierMemoire, ...args], { env: { ...process.env, ...env }, timeoutMs }), dossierMemoire, join(dossier, 'coffre'));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(raisonJvm !== undefined)(`Android (JVM${raisonJvm ? ' — sauté : ' + raisonJvm : ''}) : coupe le flux sans fin, refuse redirection, et oublie après déconnexion`, async () => {
    const r = compiler(PROGRAMME_SERVEUR);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetAndroid(r.application!, { nom: 'boutique', source: 'boutique.humalis', serveur: basePrincipal });
    const lire = (nom: string) => [...fichiers.entries()].find(([k]) => k.endsWith('/' + nom))![1] as string;

    const rH = compiler(PROGRAMME_HYBRIDE);
    expect(rH.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers: fH } = genererProjetAndroid(rH.application!, { nom: 'boutique', source: 'boutique.humalis', serveur: basePrincipal });
    const agentsAppareilKt = [...fH.entries()].find(([k]) => k.endsWith('/AgentsAppareil.kt'))![1] as string;
    const lancementKotlin = /^\s*(AgentsAppareil\.\w+\(\))$/m.exec([...fH.entries()].find(([k]) => k.endsWith('/MainActivity.kt'))![1] as string)?.[1] ?? '';

    const agentsSansUi = lire('Agents.kt')
      .replace(/^import androidx\.compose\.(?!runtime\.mutableStateListOf).*$/gm, '')
      .replace(/\n@Composable[\s\S]*$/, '\n');
    const serveurKt = lire('Serveur.kt')
      .replace(/^import androidx\.compose\..*$/gm, '')
      .replace('android.util.Base64.encodeToString(octets, android.util.Base64.NO_WRAP)', 'java.util.Base64.getEncoder().encodeToString(octets)');

    const dossier = mkdtempSync(join(process.env.TMPDIR ?? tmpdir(), 'humalis-revue-flux-kt-'));
    const dossierFichiers = join(dossier, 'files');
    mkdirSync(dossierFichiers, { recursive: true });
    try {
      const outils = OUTILS_JVM as Exclude<typeof OUTILS_JVM, { raison: string }>;
      writeFileSync(join(dossier, 'StubsOs.kt'), `package android.os
class Looper { companion object { fun getMainLooper() = Looper() } }
class Handler(val l: Looper) { fun post(r: Runnable) = r.run() }
`);
      writeFileSync(join(dossier, 'StubsNet.kt'), `package android.net
class Uri {
    fun parse(s: String): Uri = this
    companion object { fun parse(s: String) = Uri() }
}
`);
      writeFileSync(join(dossier, 'StubsCompose.kt'), `package androidx.compose.runtime
fun <T> mutableStateListOf(): MutableList<T> = java.util.ArrayList()
fun <T> mutableStateOf(v: T) = State(v)
class State<T>(var value: T)
operator fun <T> State<T>.getValue(thisRef: Any?, prop: kotlin.reflect.KProperty<*>): T = value
operator fun <T> State<T>.setValue(thisRef: Any?, prop: kotlin.reflect.KProperty<*>, v: T) { value = v }
`);
      writeFileSync(join(dossier, 'Valeurs.kt'), lire('Valeurs.kt'));
      writeFileSync(join(dossier, 'Formats.kt'), lire('Formats.kt'));
      writeFileSync(join(dossier, 'Agents.kt'), agentsSansUi);
      writeFileSync(join(dossier, 'Serveur.kt'), serveurKt.replace(/^package .+$/m, (m) => m + '\nimport androidx.compose.runtime.getValue\nimport androidx.compose.runtime.setValue\nimport androidx.compose.runtime.mutableStateOf'));
      writeFileSync(join(dossier, 'AgentsAppareil.kt'), agentsAppareilKt);
      const lectures = [...fichiers.entries()].find(([k]) => k.endsWith('/Lectures.kt'))?.[1] as string | undefined;
      if (lectures) writeFileSync(join(dossier, 'Lectures.kt'), lectures);
      // Le suivi des demandes vit avec l'interface : la classe seule, sans les écrans qui l'entourent.
      const jetons = /^class JetonsRequetes \{[\s\S]*?^\}\n/m.exec(lire('Interface.kt'))![0];
      writeFileSync(join(dossier, 'Jetons.kt'), `package local.humalis.boutique\n\n${jetons}`);
      writeFileSync(join(dossier, 'Essai.kt'), `package local.humalis.boutique
import java.io.File
import kotlinx.coroutines.runBlocking

object Appli { val contexte = Contexte(File(${JSON.stringify(dossierFichiers)})) }
class Resolver {
    fun getType(u: android.net.Uri): String? = null
    fun openInputStream(u: android.net.Uri): java.io.InputStream? = null
}
class Contexte(val filesDir: File) {
    val cacheDir: File = File(filesDir, "cache").apply { mkdirs() }
    val contentResolver = Resolver()
    private val map = HashMap<String, String>()
    fun getSharedPreferences(nom: String, mode: Int) = Prefs(map)
}
class Prefs(private val map: MutableMap<String, String>) {
    fun getString(k: String, d: String?): String? = map[k] ?: d
    fun edit() = Editor(map)
    class Editor(private val map: MutableMap<String, String>) {
        fun putString(k: String, v: String) = apply { map[k] = v }
        fun remove(k: String) = apply { map.remove(k) }
        fun apply() {}
    }
}
/** Le coffre de l'appareil, gardé d'un lancement à l'autre : un fichier ici. */
object Coffre {
    private val fichier = System.getenv("HUMALIS_ESSAI_COFFRE")?.let { File(it) }
    private val map = java.util.Properties().apply { if (fichier?.exists() == true) fichier.inputStream().use { load(it) } }
    private fun garder() { fichier?.outputStream()?.use { map.store(it, null) } }
    fun lire(nom: String): String? = map.getProperty(nom)
    fun ecrire(nom: String, valeur: String) { map.setProperty(nom, valeur); garder() }
    fun effacer(nom: String) { map.remove(nom); garder() }
}
object Configuration { const val SERVEUR = ${JSON.stringify(basePrincipal)}; const val LANGUE_ENVOYEE = "fr" }
object Messages { fun afficher(t: String, g: String) {} }
data class EtatRequete(val statut: String = "repos", val message: String = "")
object Limites { fun faute(a: String, v: String, id: String?, e: Map<String, Any?>): String? = null }
fun ouvrirExterne(u: String) {}
fun montrerFichier(f: File, m: String) {}
object IaAppareil {
    suspend fun ouvrirConversationAgent(ia: String, systeme: String, historique: List<MessageAgent>, decisionJson: String, grammaire: String, nomAgent: String): ConversationAgentHumalis =
        object : ConversationAgentHumalis {
            override suspend fun tour(entree: String, surBrut: (String) -> Unit): String = "{\\"reponse\\":\\"ok\\"}"
        }
}

fun fichiersAgents() = File(Appli.contexte.filesDir, "humalis_agents").listFiles()?.count { it.name.endsWith(".json") } ?: 0

fun main(args: Array<String>) = runBlocking {
    if ("--parle" in args) {
        Session.ouvrir(mapOf("token" to "tok-u1", "refreshToken" to "ref-u1"))
        AgentsAppareil.parler("rangeur", "secret de u1", emptyMap()) {}
        print("OK " + fichiersAgents())
        return@runBlocking
    }
    for (mode in listOf("--relance-garde", "--relance-sort", "--relance-expiree")) if (mode in args) {
        if (mode == "--relance-expiree") for (cle in listOf("humalis.jeton", "humalis.renouvellement", "humalis.compte")) Coffre.effacer(cle)
        // Ce que l'application fait à son lancement, tel que produit.
        ${lancementKotlin}
        if (mode == "--relance-sort") Session.seDeconnecter()
        print("OK " + fichiersAgents())
        return@runBlocking
    }
    if ("--corps-infini" in args) {
        val lecture = try { if (Serveur.lire("/corps-infini") == null) "rien" else "lu" } catch (e: OutOfMemoryError) { "MEMOIRE" }
        val accords = try { (Session.brut("/api/aide/accords?pour=moi", "GET")?.second as? List<*>)?.size ?: 0 } catch (e: OutOfMemoryError) { -1 }
        val session = try { Session.ouvrir(mapOf("token" to "tok-infini", "refreshToken" to "ref")); if (Session.personne != null) "connecte" else "personne" } catch (e: OutOfMemoryError) { "MEMOIRE" }
        print(AgentsAppareil.json(mapOf("lecture" to lecture, "accords" to accords, "session" to session)))
        return@runBlocking
    }
    if ("--flux-infini-t" in args) {
        try { Serveur.parlerAgentOuEchouer("/api/aide/flux-infini-t", "conseiller", "bonjour") {} } catch (_: Exception) {}
        print("FIN")
        return@runBlocking
    }
    if ("--flux-infini-ping" in args) {
        try { Serveur.parlerAgentOuEchouer("/api/aide/flux-infini-ping", "conseiller", "bonjour") {} } catch (_: Exception) {}
        print("FIN")
        return@runBlocking
    }
    for (route in listOf("flux-ligne-infinie", "flux-long-sain")) if ("--" + route in args) {
        var dit = ""
        try { Serveur.parlerAgentOuEchouer("/api/aide/" + route, "conseiller", "bonjour") { dit = it }; print("OK " + dit.length) } catch (e: Throwable) { print("REFUS " + e.javaClass.simpleName + " " + e.message) }
        return@runBlocking
    }
    val out = LinkedHashMap<String, Any?>()
    // 1. AgentsAppareil : connexion, message mémorisé, déconnexion -> fichiers effacés immédiatement
    Session.ouvrir(mapOf("token" to "tok-u1", "refreshToken" to "ref-u1"))
    AgentsAppareil.parler("rangeur", "secret de u1", emptyMap()) {}
    val dirAgents = File(Appli.contexte.filesDir, "humalis_agents")
    out["fichiersAvantDeconnexion"] = dirAgents.listFiles()?.size ?: 0
    Session.seDeconnecter()
    out["fichiersApresDeconnexion"] = dirAgents.listFiles()?.size ?: 0

    // 2. garderSeulement("") vide aussi les accords anonymes
    AccordsAgent.liste.add(AccordAgentHumalis("anon-1", "", "/api/aide", "conseiller", "x", "", "", "", "", null))
    AccordsAgent.garderSeulement("")
    out["accordsRestantsApresVide"] = AccordsAgent.liste.size

    // 3. Traversée de chemin dans accord.id
    val accordTraversee = AccordAgentHumalis("../../../admin/piege", "u1", "/api/aide", "conseiller", "rembourser", "commande", "c1", "", "", null)
    try { Serveur.trancherAccordAgent(accordTraversee, "approuver") {} } catch (_: Exception) {}

    // 4. Redirection sur parlerAgent
    Session.ouvrir(mapOf("token" to "tok-u1", "refreshToken" to "ref-u1"))
    out["redirige"] = try {
        Serveur.parlerAgentOuEchouer("/api/aide/redirige", "conseiller", "bonjour") {}
        "ok"
    } catch (e: Exception) { e.message ?: "err" }

    // 4. Témoin sain
    var recuSain = ""
    out["sain"] = try {
        Serveur.parlerAgentOuEchouer("/api/aide/sain", "conseiller", "bonjour") { recuSain = it }
        recuSain
    } catch (e: Exception) { "ERR:" + e.message }

    print(AgentsAppareil.json(out))
}
`);
      const comp = spawnSync(outils.commande, [
        ...outils.options, '-cp', outils.dependances.join(delimiter), '-d', 'essai.jar',
        'StubsOs.kt', 'StubsNet.kt', 'StubsCompose.kt', 'Valeurs.kt', 'Formats.kt', 'Agents.kt', 'Serveur.kt', 'AgentsAppareil.kt', ...(lectures ? ['Lectures.kt'] : []), 'Jetons.kt', 'Essai.kt',
      ], { cwd: dossier, encoding: 'utf8', timeout: 180_000 });
      expect(comp.status, comp.stderr).toBe(0);

      cheminsRecus = [];
      piegeTouches = [];
      const exec = await lancerProcessus(outils.java, [
        '-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.boutique.EssaiKt',
      ], { cwd: dossier, timeoutMs: 8000 });
      expect(exec.timeout, `blocage : stderr=${exec.stderr}`).toBe(false);
      expect(exec.status, exec.stderr).toBe(0);
      const res = JSON.parse(exec.stdout) as Record<string, unknown>;
      expect(res.fichiersAvantDeconnexion as number).toBeGreaterThan(0);
      expect(res.fichiersApresDeconnexion, JSON.stringify(res)).toBe(0);
      expect(res.accordsRestantsApresVide).toBe(0);
      expect(res.redirige).not.toBe('ok');
      expect(cheminsRecus.some((c) => c.includes('/admin/piege'))).toBe(false);
      expect(piegeTouches).toEqual([]);
      expect(res.sain).toBe('Réponse légitime [éàü].');

      const execT = await lancerProcessus(outils.java, [
        '-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.boutique.EssaiKt', '--flux-infini-t',
      ], { cwd: dossier, timeoutMs: 5000 });
      expect(execT.timeout, `flux SSE (> 250 000 car. de champ t) ne s’arrête pas : stderr=${execT.stderr}`).toBe(false);
      expect(execT.status, execT.stderr).toBe(0);

      const execPing = await lancerProcessus(outils.java, [
        '-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.boutique.EssaiKt', '--flux-infini-ping',
      ], { cwd: dossier, timeoutMs: 5000 });
      expect(execPing.timeout, 'flux SSE sans champ t ne s’arrête pas').toBe(false);
      expect(execPing.status, execPing.stderr).toBe(0);

      octetsSansFin = 0;
      const execLigne = await lancerProcessus(outils.java, ['-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.boutique.EssaiKt', '--flux-ligne-infinie'], { cwd: dossier, timeoutMs: 30_000 });
      expect(execLigne.timeout, 'une ligne sans fin ne s’arrête pas').toBe(false);
      expect(execLigne.stdout).toMatch(/trop longue/);
      // Huit Mio gardés au plus, et ce que le réseau avait déjà en route.
      expect(octetsSansFin).toBeLessThan(40 * 1024 * 1024);

      const execLong = await lancerProcessus(outils.java, ['-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.boutique.EssaiKt', '--flux-long-sain'], { cwd: dossier, timeoutMs: 30_000 });
      expect(execLong.timeout, 'une longue réponse permise n’arrive pas au bout').toBe(false);
      expect(execLong.stdout.trim()).toBe('OK 240000');

      await memoireEtCorps((args, env, timeoutMs) => lancerProcessus(outils.java, ['-Xmx256m', '-cp', ['essai.jar', ...outils.dependances].join(delimiter), 'local.humalis.boutique.EssaiKt', ...args], { cwd: dossier, env: { ...process.env, ...env }, timeoutMs }), join(dossierFichiers, 'humalis_agents'), join(dossier, 'coffre'));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);
});
