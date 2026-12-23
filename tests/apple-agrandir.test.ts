import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * ⌘ +, ⌘ − et ⌘ 0 sur Mac : toute application s'agrandit et rétrécit sans rien écrire. Une page dessinée grandit comme dans un
 * navigateur (ses tailles, ses lettres, et ses @media qui voient moins de place) ; une page ordinaire aussi. Fenêtre ouverte pour de vrai.
 */
const page = (dessinee: boolean) => programme(...(dessinee ? ['utiliser style "./page.css"', ''] : []), `page "accueil"${dessinee ? ' en pleine fenetre dessinee pour 1000 par 700' : ''} :`, '>titre "Bonjour"',
  '>bloc avec style "carte" :', '>>texte "Une phrase assez longue pour montrer que les lettres grandissent avec le reste."', '>bouton "Valider" avec style "bouton"', '>champ "Nom"', '>image "photo.jpg" avec description "Une photo" et zoom');
const CSS = '.carte { width:300px; height:120px; padding:16px; background:#e2e8f0; }\n@media (max-width:700px) { .carte { width:200px; } }\n.bouton { padding:10px 20px; background:#dc2626; color:white; border-radius:8px; }';
const projet = (dessinee: boolean) => genererProjetApple(compiler(page(dessinee)).application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]) }).fichiers;
const PEUT = process.platform === 'darwin' && spawnSync('swiftc', ['--version']).status === 0;

describe('agrandir et rétrécir une application Mac', () => {
  it('les trois gestes sont au menu de toute application Mac, dessinée ou non', () => {
    for (const d of [true, false]) expect(String(projet(d).get('Essai/EssaiApp.swift'))).toMatch(/#if os\(macOS\)\n\s+\.commands \{ CommandesAgrandirHumalis\(\) \}\n\s+#endif/);
    // Sans menu à montrer, l'iPhone ne reçoit pas de « .commands » : vide, il n'est lu qu'à partir d'iOS 27.
    expect(String(projet(false).get('Essai/EssaiApp.swift')).match(/\.commands \{/g)).toHaveLength(1);
    expect(String(projet(false).get('Essai/EssaiApp.swift'))).toContain('.modifier(AgrandirVueHumalis())');
    expect(String(projet(true).get('Essai/EssaiApp.swift'))).not.toContain('AgrandirVueHumalis');
  });

  it.skipIf(!PEUT).each([['dessinée', true], ['ordinaire', false]] as const)('page %s : la touche agrandit pour de vrai, puis revient', (nomPage, dessinee) => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-agrandir-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of projet(dessinee)) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        if (nom.endsWith('Dessin.swift')) {
          // Un texte seul dans sa boîte, posé plus étroit d'un cheveu ou d'un mot que ce qu'il demande : il est coupé.
          const mesure = contenu.replace('            places.insert(i)\n', '            places.insert(i)\n            if x.z != 1, r.places.count == 1 { let v = subviews[i].sizeThatFits(.unspecified).width; if v > rect.width + 0.01, v < rect.width + 12 { print("COUPE", x.z, rect.width, v) } }\n');
          expect(mesure).not.toBe(contenu);
          const chemin = join(d, nom);
          mkdirSync(dirname(chemin), { recursive: true });
          writeFileSync(chemin, mesure);
          sources.push(chemin);
          continue;
        }
        const ecrit = nom.endsWith('PageAccueil.swift')
          ? contenu.replace(/(\.accessibilityIdentifier\("(texte_une_phrase|bouton_valider)[^"]*"\))/g, '$1.background(GeometryReader { g in let c = g.frame(in: .global); Color.clear.onChange(of: c, initial: true) { mesures["$2"] = c } })')
          : contenu;
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, ecrit);
        sources.push(chemin);
      }
      writeFileSync(join(d, 'Mesures.swift'), 'import Foundation\n@MainActor var mesures: [String: CGRect] = [:]\n');
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    UserDefaults.standard.removeObject(forKey: "humalis.zoom")
    NSApplication.shared.setActivationPolicy(.prohibited)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 1000, height: 700), styleMask: [.titled], backing: .buffered, defer: false)
    fenetre.contentView = NSHostingView(rootView: PageAccueil()${dessinee ? '' : '.modifier(AgrandirVueHumalis())'})
    fenetre.orderFront(nil)
    @MainActor func attendre() { RunLoop.main.run(until: Date().addingTimeInterval(0.7)) }
    @MainActor func touche(_ t: String, _ plus: NSEvent.ModifierFlags = []) {
        let e = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: NSEvent.ModifierFlags.command.union(plus), timestamp: 0, windowNumber: fenetre.windowNumber, context: nil, characters: t, charactersIgnoringModifiers: t, isARepeat: false, keyCode: 0)!
        NSApp.sendEvent(e)
    }
    @MainActor func dire(_ nom: String) {
        attendre()
        for (cle, c) in mesures.sorted(by: { $0.key < $1.key }) { print(nom, cle, Int(c.width), Int(c.height)) }
        let v = fenetre.contentView!
        if let image = v.bitmapImageRepForCachingDisplay(in: v.bounds) { v.cacheDisplay(in: v.bounds, to: image); try? image.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: "${d}/\\(nom).png")) }
        print(nom, "facteur", Int(AgrandissementHumalis.commun.facteur * 100), 0)
    }
    dire("avant")
    touche("="); touche("+", .shift); touche("="); dire("grand")
    print("garde", "valeur", Int(UserDefaults.standard.double(forKey: "humalis.zoom") * 100), 0)
    for _ in 0..<4 { touche("-") }
    dire("petit")
    touche("0"); dire("reel")
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'Mesures.swift'), join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000, env: { ...process.env, CFFIXED_USER_HOME: d, HOME: d } }).stdout;
      if (process.env.HUMALIS_ESSAI_PHOTOS) { console.log(sortie); for (const n of ['avant', 'grand', 'petit', 'reel']) copyFileSync(join(d, `${n}.png`), join(process.env.HUMALIS_ESSAI_PHOTOS, `${nomPage}-${n}.png`)); }
      const lu = (nom: string, id: string) => (new RegExp(`^${nom} ${id} (\\d+) (\\d+)$`, 'm').exec(sortie) ?? []).slice(1).map(Number) as [number, number];
      expect([lu('avant', 'facteur')[0], lu('grand', 'facteur')[0], lu('petit', 'facteur')[0], lu('reel', 'facteur')[0]]).toEqual([100, 150, 90, 100]);
      expect(lu('garde', 'valeur')[0]).toBe(150);
      const bouton = (nom: string) => lu(nom, 'bouton_valider');
      // Le bouton grandit dans la même proportion, à l'arrondi des lettres près, puis retrouve sa taille.
      // (La police du système resserre un peu ses lettres en grandissant.)
      expect(Math.abs(bouton('grand')[0] / bouton('avant')[0] - 1.5)).toBeLessThan(0.08);
      expect(Math.abs(bouton('grand')[1] / bouton('avant')[1] - 1.5)).toBeLessThan(0.08);
      expect(bouton('petit')[0]).toBeLessThan(bouton('avant')[0]);
      expect(bouton('reel')).toEqual(bouton('avant'));
      // À 90 %, « Valider » tient sur sa ligne : chaque texte du bouton garde la largeur qu'il demande.
      if (dessinee) expect(sortie).not.toMatch(/^COUPE/m);
      // À 150 %, la fenêtre de 1000 n'offre plus que 667 pixels à la page : son @media (max-width:700px) s'applique (200 × 1,5, sans les marges).
      if (dessinee) expect(lu('grand', 'texte_une_phrase')[0]).toBeLessThanOrEqual(300);
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
