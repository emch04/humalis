import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { CARNET, SCENARIOS_BOUCLE } from './agents-appareil-scenarios.js';

/**
 * Étape IA6 : la boucle d'agent portée en Swift (AgentsAppareil.swift produit), compilée par swiftc sur le Mac et
 * rejouée sur les scénarios communs : elle doit faire exactement ce que fait la boucle JavaScript.
 */

const SWIFTC = process.env.HUMALIS_SWIFTC ?? 'swiftc';
const swiftDisponible = () => process.platform === 'darwin' && spawnSync(SWIFTC, ['--version']).status === 0;

const BOUCHONS = `import Foundation
import Observation

enum ErreurHumalis: LocalizedError {
    case refus(String)
    var errorDescription: String? { if case .refus(let m) = self { return m }; return nil }
}
func raisonDe(_ e: Error) -> String { (e as? LocalizedError)?.errorDescription ?? "\\(e)" }
enum GenreMessage { case info, erreur }
@MainActor final class Messages { static let commun = Messages(); func afficher(_ t: String, _ g: GenreMessage) {} }
@MainActor @Observable final class Session { static let commun = Session(); var compteGarde: String? = nil }
final class IaAppareil: @unchecked Sendable {
    static let commun = IaAppareil()
    @MainActor func ouvrirConversationAgent(_ nom: String, systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis {
        throw ErreurHumalis.refus("aucun moteur dans l'essai")
    }
}
`;

const PRINCIPAL = (scenarios: string) => `import Foundation

@MainActor final class FausseConversation: ConversationAgentHumalis {
    let sorties: [String]
    var i = 0
    var entrees: [String] = []
    init(_ s: [String]) { sorties = s }
    func tour(_ entree: String, surBrut: @escaping @MainActor (String) -> Void) async throws -> String {
        entrees.append(entree)
        let brut = sorties[min(i, sorties.count - 1)]
        i += 1
        surBrut(brut)
        return brut
    }
    func fermer() {}
}

@MainActor final class FauxMoteur: MoteurAgentHumalis {
    let conversation: FausseConversation
    var systeme = ""
    init(_ s: [String]) { conversation = FausseConversation(s) }
    func ouvrir(systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis {
        self.systeme = systeme
        return conversation
    }
}

let dossier = URL(fileURLWithPath: CommandLine.arguments[1])
AgentsAppareil.commun.dossierEssai = dossier
let scenarios = try! JSONSerialization.jsonObject(with: Data(${JSON.stringify(scenarios)}.utf8)) as! [[String: Any]]
var resultats: [[String: Any]] = []
for s in scenarios {
    var appels: [String] = []
    var premiers: Any = NSNull()
    var seances: [[String: Any]] = []
    var outils: [String: OutilAgentHumalis] = [
        "ajouter_seance": { args in
            appels.append("ajouter_seance")
            if appels.count == 1 { premiers = args }
            seances.append(["sport": args["sport"] ?? "", "minutes": args["minutes"] ?? 0])
            return nil
        },
        "seances_de_la_semaine": { args in
            appels.append("seances_de_la_semaine")
            if appels.count == 1 { premiers = args }
            if let r = s["resultatOutil"] { return AgentsAppareil.json(r) }
            return AgentsAppareil.json(seances)
        },
    ]
    if let echec = s["outilEchoue"] as? String {
        outils["ajouter_seance"] = { _ in throw ErreurHumalis.refus(echec) }
    }
    let moteur = FauxMoteur(s["sorties"] as! [String])
    var textes: [String] = []
    let r = try! await AgentsAppareil.commun.executerBoucle(agent: "coach", message: s["message"] as! String, moteur: moteur, outils: outils, surTexte: { textes.append($0) })
    resultats.append([
        "nom": s["nom"] as! String,
        "ok": r.ok,
        "reponse": textes.last ?? NSNull(),
        "erreur": r.erreur ?? NSNull(),
        "etapes": r.etapes,
        "appels": appels,
        "arguments": premiers,
        "entrees": moteur.conversation.entrees,
        "systeme": moteur.systeme,
    ])
}
// Un morceau arrivé après la fin du tour ne remplace jamais la réponse complète.
@MainActor final class ConversationTardive: ConversationAgentHumalis {
    var rappel: (@MainActor (String) -> Void)?
    func tour(_ entree: String, surBrut: @escaping @MainActor (String) -> Void) async throws -> String {
        rappel = surBrut
        return "{\\"reponse\\":\\"Réponse complète.\\"}"
    }
    func fermer() {}
}
@MainActor final class MoteurTardif: MoteurAgentHumalis {
    let conversation = ConversationTardive()
    func ouvrir(systeme: String, historique: [MessageAgent], decisionJson: String, grammaire: String, nomAgent: String) async throws -> ConversationAgentHumalis { conversation }
}
var textesTardifs: [String] = []
let tardif = MoteurTardif()
_ = try! await AgentsAppareil.commun.executerBoucle(agent: "coach", message: "x", moteur: tardif, outils: [:], surTexte: { textesTardifs.append($0) })
tardif.conversation.rappel?("{\\"reponse\\":\\"Rép")
// Les garde-fous isolés, comparés à la boucle JavaScript.
let extras: [String: Any] = [
    "tardifs": textesTardifs,
    "partielle1": AgentsAppareil.reponsePartielle("{\\"reponse\\":\\"Bon") ?? NSNull(),
    "partielle2": AgentsAppareil.reponsePartielle("{\\"reponse\\":\\"a\\\\\\"b\\\\u00e9") ?? NSNull(),
    "partielle3": AgentsAppareil.reponsePartielle("{\\"outil\\":\\"x\\"") ?? NSNull(),
    "journal": AgentsAppareil.commun.journal().count,
]
let sortie = try! JSONSerialization.data(withJSONObject: ["resultats": resultats, "extras": extras])
FileHandle.standardOutput.write(sortie)
`;

describe('IA6 — la boucle d’agent en Swift (swiftc sur le Mac)', () => {
  it.skipIf(!swiftDisponible())('rejoue les scénarios communs exactement comme la boucle JavaScript', () => {
    const r = compiler(CARNET);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'carnet', source: 'carnet.humalis' });
    const agents = [...fichiers.entries()].find(([k]) => k.endsWith('AgentsAppareil.swift'))![1] as string;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-ia6-swift-'));
    try {
      writeFileSync(join(dossier, 'Bouchons.swift'), BOUCHONS);
      writeFileSync(join(dossier, 'AgentsAppareil.swift'), agents);
      writeFileSync(join(dossier, 'main.swift'), PRINCIPAL(JSON.stringify(SCENARIOS_BOUCLE)));
      const compilation = spawnSync(SWIFTC, ['-swift-version', '6', '-O', '-o', join(dossier, 'boucle'), join(dossier, 'Bouchons.swift'), join(dossier, 'AgentsAppareil.swift'), join(dossier, 'main.swift')], { encoding: 'utf8' });
      expect(compilation.status, compilation.stderr).toBe(0);
      const stockage = join(dossier, 'stockage');
      spawnSync('mkdir', ['-p', stockage]);
      const execution = spawnSync(join(dossier, 'boucle'), [stockage], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      expect(execution.status, execution.stderr).toBe(0);
      const { resultats, extras } = JSON.parse(execution.stdout) as { resultats: Record<string, any>[]; extras: Record<string, unknown> };
      expect(resultats).toHaveLength(SCENARIOS_BOUCLE.length);
      for (const [n, s] of SCENARIOS_BOUCLE.entries()) {
        const obtenu = resultats[n]!;
        const msg = `« ${s.nom} » : ${JSON.stringify({ ...obtenu, entrees: obtenu.entrees.map((e: string) => e.slice(0, 200)), reponse: String(obtenu.reponse ?? '').slice(0, 80), systeme: undefined })}`;
        expect(obtenu.ok, msg).toBe(s.attendu.ok);
        if (s.attendu.reponse !== undefined) expect(obtenu.reponse, msg).toBe(s.attendu.reponse);
        if (s.attendu.reponseCommencePar !== undefined) expect(String(obtenu.reponse).startsWith(s.attendu.reponseCommencePar), msg).toBe(true);
        if (s.attendu.longueurMax !== undefined) expect(String(obtenu.reponse).length, msg).toBeLessThanOrEqual(s.attendu.longueurMax);
        if (s.attendu.erreurContient !== undefined) expect(String(obtenu.erreur ?? ''), msg).toContain(s.attendu.erreurContient);
        expect(obtenu.appels, msg).toEqual(s.attendu.appels);
        if (s.attendu.arguments) expect(obtenu.arguments, msg).toEqual(s.attendu.arguments);
        for (const [i, fragment] of s.attendu.entreeContient ?? []) expect(obtenu.entrees[i], msg).toContain(fragment);
        for (const [i, fragment] of s.attendu.entreeNeContientPas ?? []) expect(obtenu.entrees[i], msg).not.toContain(fragment);
        if (s.attendu.etapes !== undefined) expect(obtenu.etapes, msg).toBe(s.attendu.etapes);
        expect(obtenu.systeme).toMatch(/<DONNEE_[0-9a-f]{12}>/);
      }
      expect(extras.tardifs).toEqual(['Réponse complète.']);
      expect(extras.partielle1).toBe('Bon');
      expect(extras.partielle2).toBe('a"bé');
      expect(extras.partielle3).toBeNull();
      expect(extras.journal).toBeGreaterThan(0);
      expect(extras.journal).toBeLessThanOrEqual(200);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 240_000);
});
