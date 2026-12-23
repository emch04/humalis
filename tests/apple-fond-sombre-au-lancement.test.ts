/** Au lancement en sombre, le fond de la page est sombre comme son contenu : il est choisi avant que la page connaisse sa taille et son thème. */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

const SOURCE = 'utiliser style "./c.css"\n\npage "accueil" en pleine fenetre dessinee pour 1440 par 900 :\n    titre "Bonjour"\n';
const CSS = ':root { --page:#ffffff; }\n@media (prefers-color-scheme:dark) { :root { --page:#000000; } }\nbody { background:var(--page); }';
const PROGRAMME = `import SwiftUI
import AppKit
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let fenetre = NSWindow(contentRect: .init(x: -4000, y: 0, width: 720, height: 600), styleMask: [.borderless], backing: .buffered, defer: false)
fenetre.appearance = NSAppearance(named: .darkAqua)
fenetre.contentView = NSHostingView(rootView: PageAccueil().frame(width: 720, height: 600))
fenetre.orderFrontRegardless()
Task { @MainActor in try? await Task.sleep(for: .seconds(1)); exit(0) }
app.run()
`;

it.skipIf(!avecSwift)('le dernier fond peint est le sombre', () => {
  const { fichiers } = genererProjetApple(compiler(SOURCE).application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./c.css', CSS]]) } as never);
  const d = mkdtempSync(join(tmpdir(), 'fond-'));
  try {
    const sources: string[] = [];
    for (const [nom, texte] of fichiers as Map<string, unknown>) {
      if (!nom.endsWith('.swift') || typeof texte !== 'string') continue;
      mkdirSync(join(d, 's'), { recursive: true });
      const f = join(d, 's', basename(nom));
      // La page de l'iPhone, jouée sur le Mac : elle seule passe son fond.
      const page = nom.endsWith('PageAccueil.swift') ? texte.replace('#if os(macOS)\n    PageDessineeHumalis', '#if false\n    PageDessineeHumalis').replace(/(fond: [^\n]*)\) \{/, '$1, titre: "Essai") {') : texte;
      writeFileSync(f, page.replace(/^@main\n/m, '').replaceAll('BoiteHumalis(fond) {', 'BoiteHumalis({ print("FOND", fond.fo?.first?.c?.first ?? -1); fflush(stdout); return fond }()) {'));
      sources.push(f);
    }
    writeFileSync(join(d, 'main.swift'), PROGRAMME);
    const c = spawnSync('swiftc', ['-swift-version', '6', '-Onone', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), ...sources, join(d, 'main.swift')], { encoding: 'utf8', timeout: 300_000 });
    expect(c.status, c.stderr.slice(-2000)).toBe(0);
    const lus = spawnSync(join(d, 'essai'), { encoding: 'utf8', timeout: 30_000 }).stdout.split('\n').filter((l) => l.startsWith('FOND'));
    expect(lus.at(-1)).toBe('FOND 0.0');
  } finally { rmSync(d, { recursive: true, force: true }); }
}, 400_000);
