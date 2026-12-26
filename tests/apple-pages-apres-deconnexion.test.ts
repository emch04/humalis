import { spawnSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift } from './aide-serveur-natif.js';

/**
 * Deux comptes sur le même appareil, l'application produite lancée en entier. A lit une page réservée, la couvre d'une page ouverte à
 * tous, et s'y déconnecte. B se connecte et revient en arrière, pendant que le serveur ne répond plus : B ne voit rien d'A.
 */
const TEMOIN = `import SwiftUI

struct TemoinPage: View {
    let vu: String
    var body: some View { Text(verbatim: "témoin").onAppear { Partage.commun.journal += "[" + vu + "]" }.onChange(of: vu) { Partage.commun.journal += "[" + vu + "]" } }
}
`;
const PROGRAMME = (base: string) => `import SwiftUI
import AppKit

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let fenetre = NSWindow(contentRect: .init(x: -4000, y: 0, width: 800, height: 600), styleMask: [.titled], backing: .buffered, defer: false)
Task { @MainActor in
    let p = Partage.commun, r = Routeur.commun
    func attendre(_ s: Double) async { try? await Task.sleep(for: .seconds(s)) }
    @MainActor func jusqua(_ vrai: @MainActor () -> Bool) async { for _ in 0..<200 where !vrai() { await attendre(0.05) } }
    func compte(_ x: String) -> ValeurHumalis { .fiche(["data": .fiche(["token": .texte("jeton-" + x), "refreshToken": .texte("suite-" + x)])]) }
    await Session.commun.ouvrirSession(compte("a"))
    fenetre.contentView = NSHostingView(rootView: RacineHumalis())
    fenetre.orderFrontRegardless()
    await jusqua { p.journal.contains("secret") }
    print("§A : " + (p.journal.contains("[secret de a]") ? "voit son secret" : p.journal))
    r.aller(.aide); await attendre(1)
    await Session.commun.seDeconnecter(); await attendre(0.5)
    _ = try? await URLSession.shared.data(from: URL(string: "${base}/panne")!)
    p.journal = ""
    await Session.commun.ouvrirSession(compte("b")); await attendre(0.5)
    r.revenir(); await attendre(2)
    print("§B : " + (p.journal.contains("de a") ? "voit le secret d'A" : "ne voit rien d'A"))
    // Personne n'est connecté : la page de départ, réservée, reste vivante sous la connexion. Un lien y ramène.
    await Session.commun.seDeconnecter(); await attendre(1)
    r.allerAuMenu(.accueilHumalis); await attendre(1.5)
    print("§Rappelée à l'accueil sans compte : " + (r.chemin.last == .connexion ? "la connexion" : "une page vide"))
    exit(0)
}
app.run()
`;

const COFFRE = `enum Coffre {
    nonisolated(unsafe) private static var garde: [String: Data] = [:]
    static func lire(_ cle: String) -> Data? { garde[cle] }
    @discardableResult static func ecrire(_ cle: String, _ donnees: Data) -> Bool { garde[cle] = donnees; return true }
    static func effacer(_ cle: String) { garde.removeValue(forKey: cle) }
}
`;
const sansTrousseau = (texte: string) => texte.replace(/^enum Coffre \{[\s\S]*?^\}\n/m, () => COFFRE);

describe('la page d’un compte ne revient pas devant un autre, sur iPhone, iPad et Mac', () => {
  it.skipIf(!avecSwift)('déconnexion depuis une page ouverte à tous (exécuté)', async () => {
    let panne = false;
    const api = createServer((req, res) => {
      req.resume().on('end', () => {
        const compte = /^Bearer jeton-(\w)/.exec(req.headers.authorization ?? '')?.[1];
        const repondre = (statut: number, d: unknown) => { res.writeHead(statut, { 'content-type': 'application/json' }); res.end(JSON.stringify(d)); };
        if (req.url === '/panne') { panne = true; return repondre(200, {}); }
        if (req.url === '/auth/me') return compte ? repondre(200, { data: { id: compte } }) : repondre(401, {});
        if (req.url!.startsWith('/auth/')) return repondre(200, {});
        return panne ? repondre(503, {}) : compte ? repondre(200, { data: `secret de ${compte}` }) : repondre(401, {});
      });
    });
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    const d = mkdtempSync(join(tmpdir(), 'humalis-deux-comptes-'));
    try {
      const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
      const { application, diagnostics } = compiler(programme('utiliser composant "TemoinPage" sur apple "./natif/TemoinPage.swift"', '', 'source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '', 'variable journal = "" avec partagee', '',
        'page "accueil" reservee a connecte sinon vers "connexion" :', '>titre "A"', '>variable secret = ""', '>quand la page se charge :', '>>envoyer requete vers "secret" de la source "api" dans secret', '>TemoinPage avec vu secret', '',
        'page "aide" :', '>titre "Aide"', '', 'page "connexion" :', '>titre "Connexion"'));
      expect(diagnostics.filter((x) => x.gravite === 'erreur').map((x) => `${x.ligne} ${x.message}`)).toEqual([]);
      const r = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersNatifs: new Map([['./natif/TemoinPage.swift', TEMOIN]]) } as never);
      const sources: string[] = [];
      for (const [nom, texte] of r.fichiers as Map<string, unknown>) {
        if (!nom.endsWith('.swift') || typeof texte !== 'string') continue;
        const f = join(d, `${sources.length}-${basename(nom)}`);
        // Le trousseau du Mac n'est pas touché : le coffre de l'essai est en mémoire.
        writeFileSync(f, sansTrousseau(texte.replace(/^@main\n/m, '')));
        sources.push(f);
      }
      if (!sources.some((f) => f.endsWith('TemoinPage.swift'))) { writeFileSync(join(d, 'TemoinPage.swift'), TEMOIN); sources.push(join(d, 'TemoinPage.swift')); }
      expect(sources.map((f) => readFileSync(f, 'utf8')).join('\n')).not.toMatch(/SecItem(Add|Update)\(/);
      writeFileSync(join(d, 'main.swift'), PROGRAMME(base));
      mkdirSync(join(d, 'cache'));
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), ...sources, join(d, 'main.swift')], { encoding: 'utf8', timeout: 400_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = await new Promise<string>((ok, rate) => {
        const p = spawn(join(d, 'essai'), [], { env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } });
        let s = ''; p.stdout.on('data', (m) => { s += m; }); p.on('error', rate); p.on('close', () => ok(s)); setTimeout(() => p.kill(), 60_000).unref();
      });
      expect(sortie.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))).toEqual(['A : voit son secret', "B : ne voit rien d'A", "Rappelée à l'accueil sans compte : la connexion"]);
    } finally { rmSync(d, { recursive: true, force: true }); api.closeAllConnections(); api.close(); }
  }, 520_000);
});
