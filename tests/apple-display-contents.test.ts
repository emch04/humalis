/** « display: contents » sur Apple : la boîte s'efface, ses enfants se rangent dans celle d'au-dessus, chacun à sa place (« order », grille). */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { avecSwift } from './aide-serveur-natif.js';

const SOURCE = `utiliser style "./c.css"

page "accueil" en pleine fenetre dessinee pour 1440 par 900 :
    bloc avec style "vue" :
        bloc avec style "suite" :
            bouton "Retour" avec style "retour"
            titre "Le titre"
        bloc avec style "carte" :
            bouton "Envoyer" avec style "envoyer"
            bloc avec style "outils" :
                bouton "Joindre" avec style "joindre"
                bouton "Micro" avec style "micro"
            bouton "Saisie" avec style "saisie"
        bloc avec style "grille" :
            bloc avec style "paire" :
                bouton "Un" avec style "case"
                bouton "Deux" avec style "case"
            bouton "Trois" avec style "case"
`;
const CSS = `.humalis-page { padding:0; max-width:none; }
.vue { display:flex; flex-direction:column; gap:10px; }
.vue button { margin:0; padding:0; border:0; height:40px; font-size:14px; line-height:20px; }
h1 { margin:0; font-size:20px; line-height:30px; height:30px; }
.retour { width:100px; }
.carte { display:flex; gap:6px; padding:8px; }
.envoyer { order:4; width:50px; }
.joindre { order:1; width:60px; }
.micro { order:3; width:44px; }
.saisie { order:2; flex:1; }
.grille { display:grid; grid-template-columns:1fr 1fr 1fr; gap:9px; }
.suite, .outils, .paire { display:contents; }
`;
/** Les places que Chromium donne à la même page, à 720 pixels de large. */
const CHROMIUM: Record<string, number[]> = {
  bouton_retour: [0, 0, 100, 40], titre_le_titre: [0, 50, 720, 30],
  bouton_envoyer: [662, 98, 50, 40], bouton_joindre: [8, 98, 60, 40], bouton_micro: [612, 98, 44, 40], bouton_saisie: [74, 98, 532, 40],
  bouton_un: [0, 156, 234, 40], bouton_deux: [243, 156, 234, 40], bouton_trois: [486, 156, 234, 40],
};
const PROGRAMME = `import SwiftUI
import AppKit
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let fenetre = NSWindow(contentRect: .init(x: -4000, y: 0, width: 720, height: 844), styleMask: [.borderless], backing: .buffered, defer: false)
fenetre.contentView = NSHostingView(rootView: RacineHumalis().frame(width: 720, height: 844))
fenetre.orderFrontRegardless()
Task { @MainActor in try? await Task.sleep(for: .seconds(2)); exit(0) }
app.run()
`;

const { application } = compiler(SOURCE);
const produire = (css: string) => genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./c.css', css]]) } as never).fichiers as Map<string, unknown>;

describe('Apple, page dessinée : « display: contents »', () => {
  it('seuls les blocs qui peuvent s’effacer changent d’écriture', () => {
    const page = (css: string) => String([...produire(css)].find(([n]) => n.endsWith('PageAccueil.swift'))![1]);
    expect(page(CSS).match(/BoiteEffaceeHumalis\(/g)!.length).toBeGreaterThanOrEqual(3);
    expect(page(CSS.replace(/^.*contents.*$/m, ''))).not.toContain('BoiteEffaceeHumalis');
  });

  it.skipIf(!avecSwift)('les places sont celles d’un navigateur (exécuté)', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-contents-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of produire(CSS)) {
        if (!nom.endsWith('.swift') || typeof texte !== 'string') continue;
        const f = join(d, `${sources.length}-${basename(nom)}`);
        // Chaque élément dit sa place : le relevé que l'application sait déjà écrire.
        writeFileSync(f, texte.replace(/^@main\n/m, '').replace(nom.endsWith('PageAccueil.swift') ? /\.accessibilityIdentifier\((".*?")\)/g : /(?!)/g, '.modifier(CadreEssaiHumalis(id: $1))'));
        sources.push(f);
      }
      writeFileSync(join(d, 'main.swift'), PROGRAMME);
      mkdirSync(join(d, 'cache'));
      const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), '-o', join(d, 'essai'), ...sources, join(d, 'main.swift')], { encoding: 'utf8', timeout: 400_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => /error:/.test(l)).slice(0, 8).join('\n')).toBe(0);
      const r = spawnSync(join(d, 'essai'), [], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_ESSAI_CADRES: '1' } });
      const lues = Object.fromEntries(r.stdout.split('\n').filter((l) => l.startsWith('CADRE ')).map((l) => { const [, id, ...n] = l.split(' '); return [id!, n.map((x) => Math.round(Number(x) * 10) / 10)]; }));
      expect(lues).toEqual(CHROMIUM);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 480_000);
});
