import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift, jouerSwift } from './aide-serveur-natif.js';

// Sur iPhone, iPad et Mac, une page couverte par une autre garde son état et suspend ses réactions ; devant de nouveau, elle reprend.

const PONT = `import SwiftUI

struct PontTemoin: View {
    let demande: Double
    let vus: Double
    var body: some View {
        Text(verbatim: "témoin")
            .onChange(of: demande) { Partage.commun.recues += 1 }
            .onChange(of: vus) { Partage.commun.dernier = vus }
    }
}
`;
const SOURCE = [
  'utiliser composant "PontTemoin" sur apple "./natif/PontTemoin.swift"', '',
  ...['demande', 'recues', 'charges', 'tours', 'fois', 'dernier', 'depart'].map((n) => `variable ${n} = 0 avec partagee`), '',
  'page "accueil" :', '    titre "Accueil"', '    lien "P" vers "p"', '',
  'page "p" :', '    titre "P"', '    variable vus = 0',
  '    quand la page se charge :', '        changer charges par charges + 1', '        toutes les 1 seconde :', '            changer depart par depart + 1',
  '    toutes les 1 seconde :', '        changer tours par tours + 1', '        changer vus par vus + 1',
  '    apres 1 seconde :', '        changer fois par fois + 1',
  '    PontTemoin avec demande demande et vus vus', '    lien "Q" vers "q"', '',
  'page "q" :', '    titre "Q"', '    lien "P" vers "p"', '',
].join('\n');

const produire = () => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const r = genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersNatifs: new Map([['./natif/PontTemoin.swift', PONT]]) } as never);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return r.fichiers as Map<string, unknown>;
};

const PROGRAMME = `import SwiftUI
import AppKit

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let fenetre = NSWindow(contentRect: .init(x: -4000, y: 0, width: 800, height: 600), styleMask: [.titled], backing: .buffered, defer: false)
fenetre.contentView = NSHostingView(rootView: RacineHumalis())
fenetre.orderFrontRegardless()
Task { @MainActor in
    let p = Partage.commun, r = Routeur.commun
    func attendre(_ s: Double) async { try? await Task.sleep(for: .seconds(s)) }
    @MainActor func dire(_ quand: String) { print("§" + quand + " : charges \\(Int(p.charges)), demandes \\(Int(p.recues)), minuterie \\(p.tours > 0 ? "oui" : "non")\\(p.tours > 4 ? " en double" : ""), une fois \\(Int(p.fois))"); (p.charges, p.recues, p.tours, p.fois) = (0, 0, 0, 0) }
    /// Ce qui doit arriver est attendu ; ce qui ne doit pas arriver a le temps de se montrer.
    @MainActor func jusqua(_ vrai: @MainActor () -> Bool) async { for _ in 0..<600 where !vrai() { await attendre(0.05) } }
    @MainActor func demander() async { p.demande += 1; await jusqua { p.recues >= 1 }; await attendre(0.5) }
    await attendre(1)
    r.aller(.p); await jusqua { p.charges >= 1 && p.fois >= 1 }; await demander(); dire("P devant")
    let avant = p.dernier
    r.aller(.q); await attendre(1.2); (p.tours, p.fois) = (0, 0); p.demande += 1; await attendre(1.6); p.demande += 1; await attendre(0.8); dire("Q par-dessus")
    r.aller(.p); await jusqua { p.charges >= 1 && p.fois >= 1 }; await demander(); p.tours = 0; await attendre(3.3); dire("P encore")
    r.revenir(); await attendre(1.2); (p.tours, p.fois) = (0, 0); p.demande += 1; await attendre(1.6); dire("retour à Q")
    p.dernier = 0
    r.revenir(); await jusqua { p.charges >= 1 && p.recues >= 1 && p.tours >= 1 && p.dernier > 0 }; await attendre(2.4); dire("retour à P")
    print("§état gardé : " + (p.dernier > avant ? "oui" : "non, \\(p.dernier) après \\(avant)"))
    await demander(); p.tours = 0; dire("P réagit de nouveau")
    p.depart = 0; await attendre(3.3); print("§minuterie du chargement : " + (p.depart >= 1 && p.depart <= 4 ? "une seule" : "\\(Int(p.depart)) en 3 s")); (p.tours, p.fois) = (0, 0)
    r.revenir(); await attendre(1.2); (p.tours, p.fois) = (0, 0); p.demande += 1; await attendre(1.6); dire("P quittée")
    exit(0)
}
app.run()
`;

describe('une page couverte par une autre, sur iPhone, iPad et Mac', () => {
  it.skipIf(!avecSwift)('P, puis Q, puis P : une seule réagit ; le retour reprend, sans rejouer (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-page-couverte-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of produire()) {
        if (!nom.endsWith('.swift') || typeof texte !== 'string') continue;
        const f = join(d, `${sources.length}-${basename(nom)}`);
        writeFileSync(f, texte.replace(/^@main\n/m, ''));
        sources.push(f);
      }
      if (!sources.some((f) => f.endsWith('PontTemoin.swift'))) { writeFileSync(join(d, 'PontTemoin.swift'), PONT); sources.push(join(d, 'PontTemoin.swift')); }
      writeFileSync(join(d, 'main.swift'), PROGRAMME);
      mkdirSync(join(d, 'cache'));
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), ...sources, join(d, 'main.swift')], { encoding: 'utf8', timeout: 400_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const r = spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 90_000 });
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))).toEqual([
        'P devant : charges 1, demandes 1, minuterie oui, une fois 1',
        'Q par-dessus : charges 0, demandes 0, minuterie non, une fois 0',
        'P encore : charges 1, demandes 1, minuterie oui, une fois 1',
        'retour à Q : charges 0, demandes 0, minuterie non, une fois 0',
        'retour à P : charges 1, demandes 1, minuterie oui, une fois 0',
        'état gardé : oui',
        'P réagit de nouveau : charges 0, demandes 1, minuterie non, une fois 0',
        'minuterie du chargement : une seule',
        'P quittée : charges 0, demandes 0, minuterie non, une fois 0',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 520_000);

  it.skipIf(!avecSwift)('une réponse reçue peu à peu attend son retour, dans l’ordre ; une écoute en direct ne relit qu’une fois (exécuté)', async () => {
    const suites: (() => void)[] = [];
    const api = createServer((req, res) => {
      const direct = req.url!.endsWith('/direct');
      req.resume().on('end', () => {
        if (req.url === '/encore') { for (const suite of suites) suite(); res.writeHead(200).end('ok'); return; }
        if (!direct && !req.url!.startsWith('/discuter')) { res.writeHead(401).end(); return; }
        res.writeHead(200, { 'content-type': direct ? 'text/event-stream' : 'application/x-ndjson' });
        const dire = (t: string) => res.write(direct ? 'data: change\n\n' : `${JSON.stringify({ text: t })}\n`);
        // Le début tout de suite ; la suite quand l'essai la demande, la page déjà couverte.
        if (direct) res.write(': la\n\n'); else dire('a');
        suites.push(() => { for (const t of ['b', 'c', 'd'].slice(0, direct ? 3 : 2)) dire(t); if (!direct) res.end(); });
      });
    });
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    try {
      const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
      const { application } = compiler(programme('source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', '>donnee question :', '>>message : texte', '>donnee evenement :', '>>text : texte', '>route "discuter" :', '>>creer question et rend une suite de evenement',
        'page "accueil" :', '>variable recu = ""', '>titre "A"', '>bouton "Aller"', ">quand l'utilisateur clique sur \"Aller\" :", '>>envoyer requete vers "discuter" de la source "api" avec message = "a" et recevoir chaque e :', '>>>changer recu par e.text'));
      expect(await jouerSwift(application!, `
struct Evenement: Codable { var text: String? }
nonisolated(unsafe) var cachee = false
var recu = "", relus = 0
let place = PlaceDePageHumalis(cachee: { cachee }), suites = ReponsesOuvertesHumalis(), directs = ConnexionsDirect()
func attendre(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
Task { _ = await Serveur.commun.recevoir("/discuter", comme: Evenement.self, envoi: ["message": .texte("a")], source: Sources.api, page: suites.a(place)) { recu += $0.text ?? "" } }
directs.ecouter("/notes", place: place) { relus += 1 }
func jusqua(_ vrai: () -> Bool) async { for _ in 0..<600 where !vrai() { await attendre(50) } }
await jusqua { recu == "a" }
await attendre(500)
cachee = true
_ = try? await URLSession.shared.data(from: URL(string: "${base}/encore")!)
await attendre(2500)
print("§couverte : \\(recu) \\(relus > 0 ? "relue" : "pas relue")")
relus = 0
cachee = false
place.reveiller()
await jusqua { recu == "abc" && relus >= 1 }
await attendre(1300)
print("§retour : \\(recu) \\(relus)")
directs.annuler()`)).toEqual(['couverte : a pas relue', 'retour : abc 1']);
    } finally { api.closeAllConnections(); api.close(); }
  }, 300_000);

  it.skipIf(!avecSwift)('écoute en direct : des changements rapprochés font une seule lecture, et le retour de la page ne relit pas deux fois (exécuté)', async () => {
    const flux: { write: (t: string) => unknown }[] = [];
    const api = createServer((req, res) => {
      req.resume();
      // Trois changements d'un coup.
      if (req.url === '/encore') { for (const f of flux) for (let i = 0; i < 3; i++) f.write('data: change\n\n'); res.writeHead(200).end('ok'); return; }
      if (!req.url!.endsWith('/direct')) { res.writeHead(401).end(); return; }
      res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write(': la\n\n'); flux.push(res);
    });
    await new Promise<void>((pret) => api.listen(0, '127.0.0.1', pret));
    try {
      const base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
      const { application } = compiler(programme('source "api" :', `>adresse "${base}"`, '>session astratra', '>essais 0', 'page "accueil" :', '>titre "A"'));
      expect(await jouerSwift(application!, `
nonisolated(unsafe) var cachee = false
var relus = 0
let place = PlaceDePageHumalis(cachee: { cachee }), directs = ConnexionsDirect()
func attendre(_ ms: Int) async { try? await Task.sleep(for: .milliseconds(ms)) }
func annoncer() async { _ = try? await URLSession.shared.data(from: URL(string: "${base}/encore")!); await attendre(60) }
directs.ecouter("/notes", place: place) { relus += 1 }
await attendre(800)
await annoncer()
await attendre(3200)
print("§devant : \\(relus)")
relus = 0; cachee = true
await annoncer()
cachee = false; place.reveiller()
await attendre(3200)
print("§revenue aussitôt : \\(relus)")
relus = 0; cachee = true
await annoncer(); await attendre(1500); await annoncer()
cachee = false; place.reveiller()
await attendre(3200)
print("§revenue pendant une annonce : \\(relus)")
await annoncer(); await attendre(3200)
print("§puis une autre : \\(relus)")
directs.annuler()`)).toEqual(['devant : 1', 'revenue aussitôt : 1', 'revenue pendant une annonce : 1', 'puis une autre : 2']);
    } finally { api.closeAllConnections(); api.close(); }
  }, 300_000);
});
