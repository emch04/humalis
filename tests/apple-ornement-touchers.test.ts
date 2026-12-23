/**
 * Le rond d'un bouton (« ::before ») qui dépasse de sa boîte répond au doigt, comme dans un navigateur. SwiftUI limitait le toucher à la
 * boîte du bouton : le haut du rond était sourd sur iPhone. Joué dans une vraie fenêtre Mac, avec de vrais clics.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

const SOURCE = `utiliser style "./e.css"

page "accueil" dessinee pour 390 par 500 :
    variable dit = "rien"
    texte dit
    bloc avec style "barre" :
        bouton "Curie" avec nom "rond"
        quand l'utilisateur clique sur "rond" :
            changer dit par "touché"
`;
const css = (plus = '') => `.barre { position:absolute; left:20px; right:20px; top:300px; height:60px; background:#eeeeee; }
.barre button { position:relative; width:100%; height:60px; border:0; margin:0; background:none; }
.barre button::before { content:""; position:absolute; left:50%; top:-40px; width:50px; height:50px; margin-left:-25px; border-radius:50%; background:#111111; }
${plus}`;
const produire = (feuille: string) => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetApple(application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', feuille]]) }).fichiers;
};

/** Clique dans la fenêtre à chacun de ces points (mesurés depuis le haut), et dit lesquels ont touché le bouton. */
function cliquer(feuille: string, points: [number, number][]): boolean[] {
  const d = mkdtempSync(join(tmpdir(), 'humalis-rond-'));
  try {
    const sources: string[] = [];
    for (const [nom, texte] of produire(feuille)) {
      if (!/\/(Humalis|Pages)\/\w+\.swift$/.test(nom)) continue;
      const f = join(d, nom);
      mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, nom.endsWith('/PageAccueil.swift') ? String(texte).replace('dit = "touché"', 'print("touche"); dit = "touché"') : String(texte));
      sources.push(f);
    }
    writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
setvbuf(stdout, nil, _IONBF, 0)
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let w = NSWindow(contentRect: .init(x: -4000, y: 0, width: 390, height: 500), styleMask: [.borderless], backing: .buffered, defer: false)
w.contentView = NSHostingView(rootView: PageAccueil()); w.orderFrontRegardless()
let points: [(Double, Double)] = [${points.map(([x, y]) => `(${x}, ${y})`).join(', ')}]
for (i, p) in points.enumerated() {
    DispatchQueue.main.asyncAfter(deadline: .now() + 2 + Double(i)) {
        print("point \\(i)")
        for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            w.sendEvent(NSEvent.mouseEvent(with: type, location: NSPoint(x: p.0, y: 500 - p.1), modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: w.windowNumber, context: nil, eventNumber: i, clickCount: 1, pressure: 1)!)
        }
    }
}
DispatchQueue.main.asyncAfter(deadline: .now() + 2.8 + Double(points.count)) { exit(0) }
app.run()
`);
    const r = spawnSync('swiftc', ['-swift-version', '6', '-Onone', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 300_000 });
    expect(r.status, r.stderr.split('\n').filter((l) => l.includes('error:')).join('\n')).toBe(0);
    const lu = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
    return lu.split(/point \d+\n/).slice(1).map((l) => l.includes('touche'));
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
}

describe.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Apple, page dessinée : le rond qui dépasse du bouton', () => {
  // Le bouton : de 300 à 360 ; le rond : de 260 à 310, au milieu.
  it('son haut répond, la page à côté de lui non', () => {
    expect(cliquer(css(), [[195, 330], [195, 270], [195, 285], [100, 270], [195, 230]])).toEqual([true, true, true, false, false]);
  }, 400_000);

  it('« .barre button::after { inset:0 } » sans fond : toute la barre positionnée répond, la page à côté non', () => {
    // « position:relative », comme presque toutes les cartes : la page la pousse à sa place par une marge.
    const carte = `.barre { position:relative; margin:280px 20px 0; height:100px; background:#eeeeee; }
.barre button { width:60px; height:30px; border:0; margin:0; background:none; }
.barre button::after { content:""; position:absolute; inset:0; }`;
    // Sur le mot, en bas à droite de la barre, puis dehors.
    expect(cliquer(carte, [[40, 340], [350, 390], [195, 360], [195, 460], [195, 280]])).toEqual([true, true, true, false, false]);
  }, 400_000);

  it('« pointer-events: none » : il laisse passer le toucher', () => {
    expect(cliquer(css('.barre button::before { pointer-events:none; }'), [[195, 330], [195, 270]])).toEqual([true, false]);
  }, 400_000);
});
