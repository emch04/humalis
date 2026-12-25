import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

/**
 * Un lien venu d'une autre application ouvre une page de celle-ci. Vers un onglet, il choisit l'onglet ; vers une page réservée, la
 * page garde sa porte ; un lien piégé (autre schéma, chemin qui remonte, morceaux en trop) n'ouvre rien.
 */
const SOURCE = [
  'liens profonds "carnet"', '', "onglets de l'application :", '    onglet "Accueil" vers "accueil" avec icone "maison" sur ios et android', '    onglet "Messages" vers "messages" avec icone "message" sur ios et android', '',
  'page "accueil" :', '    titre "Accueil"', '', 'page "messages" :', '    titre "Messages"', '', 'page "message" avec parametre id :', '    titre "Message {id}"', '', 'page "aide" :', '    titre "Aide"', '',
].join('\n');
const PROGRAMME = `import Foundation
@MainActor func jouer() {
    let r = Routeur.commun
    func dire(_ quoi: String) { print("§\\(quoi) : onglet \\(r.onglet), pile \\(r.chemin.map { "\\($0)" })"); r.choisirOnglet(0) }
    r.entrerDansLesOnglets()
    r.ouvrirLien(URL(string: "carnet://messages")!); dire("vers un onglet")
    r.ouvrirLien(URL(string: "carnet://aide")!); dire("vers une page")
    r.choisirOnglet(1); r.ouvrirLien(URL(string: "carnet://accueil")!); dire("vers le premier onglet")
    r.aller(.messages); dire("lien de l'application")
    func retour(_ quoi: String) { print("§\\(quoi) : onglet \\(r.onglet), retour vers \\(r.ongletDuRetour.map(String.init) ?? "rien")") }
    retour("revenu au premier onglet")
    r.choisirOnglet(1); r.choisirOnglet(1); retour("un onglet touché deux fois")
    r.revenirDOnglet(0); retour("après le balayage")
    for piege in ["autre://messages", "https://exemple.fr/messages", "carnet://messages/../aide", "carnet://messages/x/y", "carnet://%2e%2e/aide", "carnet://aide%00"] { r.ouvrirLien(URL(string: piege)!); dire(piege) }
}
MainActor.assumeIsolated { jouer() }
exit(0)
`;

describe('les liens profonds et la barre d’onglets, sur iPhone', () => {
  it.skipIf(!avecSwift)('le vrai Routeur, avec de vraies adresses (exécuté)', () => {
    const { application, diagnostics } = compiler(SOURCE);
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-liens-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis' }).fichiers as Map<string, unknown>) {
        if (!nom.endsWith('.swift')) continue;
        const f = join(d, `${sources.length}-${basename(nom)}`);
        writeFileSync(f, String(texte).replace(/^@main\n/m, ''));
        sources.push(f);
      }
      writeFileSync(join(d, 'main.swift'), PROGRAMME);
      mkdirSync(join(d, 'cache'));
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), ...sources, join(d, 'main.swift')], { encoding: 'utf8', timeout: 400_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const r = spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HOME: d, CFFIXED_USER_HOME: d } });
      const rien = 'onglet 0, pile []';
      expect(r.stdout.split('\n').filter((l) => l.startsWith('§')).map((l) => l.slice(1))).toEqual([
        'vers un onglet : onglet 1, pile []', 'vers une page : onglet 0, pile ["aide"]', `vers le premier onglet : ${rien}`, "lien de l'application : onglet 1, pile []",
        // L'historique des onglets : le balayage depuis le bord gauche ramène à celui d'avant ; au départ, il n'y a rien.
        'revenu au premier onglet : onglet 0, retour vers 1', 'un onglet touché deux fois : onglet 1, retour vers 0', 'après le balayage : onglet 0, retour vers rien',
        `autre://messages : ${rien}`, `https://exemple.fr/messages : ${rien}`, `carnet://messages/../aide : ${rien}`, `carnet://messages/x/y : ${rien}`, `carnet://%2e%2e/aide : ${rien}`, `carnet://aide%00 : ${rien}`,
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 520_000);
});
