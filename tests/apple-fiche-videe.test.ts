import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

/**
 * Une fiche partagée se vide pendant que l'écran la montre encore : SwiftUI redessine le composant avant que la page ne le retire.
 * Ce qu'il lit alors (une heure, une date, un nombre, une position, une fonction qui refuse) ne ferme jamais l'application.
 * Fenêtre ouverte pour de vrai, comme une valeur fausse qui reste à l'écran.
 */
const source = (dessinee: boolean) => `${dessinee ? 'utiliser style "./p.css"\n\n' : ''}variable resume = rien avec partagee

fonction demi avec n (nombre) :
    si n est plus petit que 1 :
        refuser "trop petit : {n}"
    rendre n / 2

composant "Carte" :
    texte "Heure {heure de resume.instant}" avec nom "heure"
    texte "Annee {annee de resume.instant}"
    texte "Jour {jour de la semaine de resume.instant}"
    texte "Nombre {en nombre de resume.taille}"
    texte "Demi {demi(en nombre de resume.taille)}"
    texte "Lettre {caractere 2 de resume.nom}"
    texte "Reste {reste de 7 par nombre de resume.notes}"
    texte "Note {element 2 de resume.notes}"

page "accueil"${dessinee ? ' en pleine fenetre dessinee pour 1000 par 700' : ''} :
    titre "Accueil"
    quand la page se charge :
        changer resume par (fiche avec instant "2026-12-23T08:00:00.000Z" et taille "4" et nom "abc" et notes [5, 6])
    si resume est rien :
        texte "Rien à montrer"
    sinon :
        Carte
`;
const PEUT = process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0;

describe('une fiche vidée pendant qu’elle est affichée, sur Apple', () => {
  const projet = (dessinee: boolean) => {
    const { application, diagnostics } = compiler(source(dessinee));
    expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
    return genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./p.css', '.x { color:red; }']]) }).fichiers;
  };

  it('aucune valeur de la page ne s’écrit avec « try! », et aucun outil n’arrête l’application', () => {
    for (const [nom, contenu] of projet(false)) {
      if (/(Pages|Composants)\//.test(nom)) expect(String(contenu), nom).not.toMatch(/try!|fatalError/);
      // Un seul arrêt reste : un type que la bibliothèque ne connaît pas.
      if (nom.endsWith('Humalis/Valeurs.swift')) expect(String(contenu).match(/fatalError\(/g)).toHaveLength(1);
    }
  });

  it.skipIf(!PEUT).each([['ordinaire', false], ['dessinée', true]] as const)('page %s : la fiche est vidée, puis fausse, et l’application continue', (_, dessinee) => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-videe-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of projet(dessinee)) {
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
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 1000, height: 700), styleMask: [.titled], backing: .buffered, defer: false)
    fenetre.contentView = NSHostingView(rootView: PageAccueil())
    fenetre.orderFront(nil)
    @MainActor func attendre() { RunLoop.main.run(until: Date().addingTimeInterval(0.5)); fenetre.contentView!.layoutSubtreeIfNeeded() }
    attendre()
    print("montree", Partage.commun.resume != nil)
    let pleine = Partage.commun.resume!
    for tour in 1...3 {
        Partage.commun.resume = nil; attendre(); print("vide", tour)
        Partage.commun.resume = pleine; attendre()
    }
    Partage.commun.resume = .fiche(["instant": .texte("bientôt"), "taille": .texte("beaucoup"), "nom": .texte(""), "notes": .liste([])]); attendre(); print("fausse")
    print("heure", heureLocaleHumalis("").isEmpty, heureLocaleHumalis("2026-12-23T08:00:00.000Z").count)
    print("fin")
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const lu = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000, env: { ...process.env, CFFIXED_USER_HOME: d, HOME: d } });
      expect(lu.stdout.trim().split('\n'), lu.stderr.slice(-1500)).toEqual(['montree true', 'vide 1', 'vide 2', 'vide 3', 'fausse', 'heure true 5', 'fin']);
      // Le développeur le sait : le journal dit quelle valeur ne se lit pas.
      expect(lu.stderr).toContain('« bientôt » n’en est pas un');
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 700_000);
});
