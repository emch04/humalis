import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Le même message redemandé pendant qu'il est à l'écran (trois appuis sur « Envoyer » d'un formulaire incomplet) ne
 * s'empile pas sur iPhone, iPad et Mac non plus : il reste seul, son délai repart de zéro, il tressaille (sauf si la
 * personne demande moins d'animations) et VoiceOver l'annonce de nouveau. La pile est jouée pour de vrai (Swift, Mac).
 */
const SOURCE = programme('page "accueil" dessinee pour 390 par 800 :', '>titre "Porte"');

describe('un message répété ne s’empile pas sur Apple', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis' });

  it('la pile ordinaire et celle des pages dessinées font tressaillir le message répété', () => {
    const tout = [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');
    expect(tout.match(/SecousseMessageHumalis\(repetitions: (?:message|m)\.repetitions\)/g)).toHaveLength(2);
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('joué sur Mac : un seul message, le délai repart, une autre demande s’ajoute', () => {
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const d = mkdtempSync(join(tmpdir(), 'humalis-messages-repetes-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, contenu);
        sources.push(chemin);
      }
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let m = Messages.commun
    let texte = "Le champ « Adresse e-mail » est obligatoire."
    @MainActor func etat(_ nom: String) { print(nom, m.liste.count, m.liste.map { String($0.repetitions) }.joined(separator: ",")) }
    m.afficher(texte, .erreur, duree: 400)
    etat("un")
    m.afficher(texte, .erreur, duree: 400)
    m.afficher(texte, .erreur, duree: 400)
    etat("trois")
    // Le premier délai (400 ms) est passé, mais le message a été redemandé : il reste.
    RunLoop.main.run(until: Date().addingTimeInterval(0.25))
    m.afficher(texte, .erreur, duree: 400)
    RunLoop.main.run(until: Date().addingTimeInterval(0.25))
    etat("apres-premier-delai")
    RunLoop.main.run(until: Date().addingTimeInterval(0.35))
    etat("apres-dernier-delai")
    m.afficher(texte, .erreur, persistant: true)
    m.afficher(texte, .avertissement, persistant: true)
    m.afficher("Mot de passe manquant", .erreur, persistant: true)
    etat("autres")
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 390, height: 300), styleMask: [.titled], backing: .buffered, defer: false)
    fenetre.contentView = NSHostingView(rootView: VStack { PileMessagesHumalis(); PileMessagesDessineeHumalis() }.frame(width: 390, height: 300))
    fenetre.orderFront(nil)
    m.afficher(texte, .erreur, persistant: true)
    RunLoop.main.run(until: Date().addingTimeInterval(0.6))
    etat("dessine")
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000, env: { ...process.env, CFFIXED_USER_HOME: d } }).stdout;
      expect(sortie).toMatch(/^un 1 0$/m);
      expect(sortie).toMatch(/^trois 1 2$/m);
      expect(sortie).toMatch(/^apres-premier-delai 1 3$/m);
      expect(sortie).toMatch(/^apres-dernier-delai 0 $/m);
      expect(sortie).toMatch(/^autres 3 0,0,0$/m);
      expect(sortie).toMatch(/^dessine 3 1,0,0$/m);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
