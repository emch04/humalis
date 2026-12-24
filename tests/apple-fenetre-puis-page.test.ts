import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { DESSIN_SWIFT } from '../src/cibles/apple/dessin.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';

// Une fenêtre d'une page dessinée, sur iPhone : un lien la ferme d'abord, puis ouvre sa page. Avant, elle restait figée le temps de la préparer.
const SOURCE = 'utiliser style "./e.css"\n\npage "accueil" dessinee pour 390 par 844 :\n    bouton "Pages"\n    quand l\'utilisateur clique sur "Pages" :\n        montrer "Pages"\n    fenetre "Pages" avec style "panneau" :\n        lien "Projets" vers "projets"\n\npage "projets" dessinee pour 390 par 844 :\n    titre "Projets"\n';
const produire = (generer: unknown, css = '.panneau { background:#ffffff; }') => {
  const { application, diagnostics } = compiler(SOURCE);
  expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', identifiant: 'fr.essai', fichiersStyle: new Map([['./e.css', css]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const swift = process.platform === 'darwin' && spawnSync('xcrun', ['--show-sdk-path']).status === 0;

describe('une page ouverte depuis une fenêtre', () => {
  it('« aller » et « allerAuMenu » laissent partir la fenêtre d\'abord, sur iPhone et iPad seulement', () => {
    const routes = [...produire(genererProjetApple)].find(([c]) => c.endsWith('Humalis/Routes.swift'))![1];
    for (const suite of ['aller(route, ancre: ancre)', 'allerAuMenu(route)']) expect(routes).toContain(`#if os(iOS)\n    if FenetresOuvertesHumalis.fermerPuis({ self.${suite} }) { return }\n    #endif`);
  });
  it('une application sans page dessinée n\'en parle pas', () => {
    const { application } = compiler('page "accueil" :\n    titre "Accueil"\n');
    expect([...genererProjetApple(application!, { nom: 'e', source: 'e.humalis' }).fichiers.values()].join('\n')).not.toContain('FenetresOuvertesHumalis');
  });
  it.skipIf(!swift)('l\'ordre est tenu : la fenêtre se ferme, son départ ouvre la page, une seule fois ; sans fenêtre, tout de suite ; un départ jamais dit ne retient rien', () => {
    const debut = DESSIN_SWIFT.indexOf('@MainActor enum FenetresOuvertesHumalis'), regle = DESSIN_SWIFT.slice(debut, DESSIN_SWIFT.indexOf('\n}\n', debut) + 3);
    const d = mkdtempSync(join(tmpdir(), 'humalis-fenetres-'));
    try {
      writeFileSync(join(d, 'main.swift'), `import Foundation\n${regle}
@MainActor func essai() async {
    var suivi: [String] = []
    print("sans fenêtre", FenetresOuvertesHumalis.fermerPuis { suivi.append("trop tôt") }, suivi)
    let a = UUID(), b = UUID()
    FenetresOuvertesHumalis.ouverte(a) { suivi.append("ferme a") }
    print("avec", FenetresOuvertesHumalis.fermerPuis { suivi.append("page") }, suivi)
    FenetresOuvertesHumalis.partie(a); FenetresOuvertesHumalis.partie(a)
    try? await Task.sleep(for: .milliseconds(500)); print("partie", suivi)
    suivi = []; FenetresOuvertesHumalis.ouverte(a) {}; FenetresOuvertesHumalis.ouverte(b) {}
    _ = FenetresOuvertesHumalis.fermerPuis { suivi.append("page") }; FenetresOuvertesHumalis.partie(a); print("une reste", suivi); FenetresOuvertesHumalis.partie(b); print("deux parties", suivi); try? await Task.sleep(for: .milliseconds(120)); print("deux images après", suivi)
    suivi = []; FenetresOuvertesHumalis.ouverte(a) {}; _ = FenetresOuvertesHumalis.fermerPuis { suivi.append("page") }
    try? await Task.sleep(for: .milliseconds(600)); print("muette", suivi, FenetresOuvertesHumalis.fermerPuis {})
}
await essai()
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-o', join(d, 'essai'), join(d, 'main.swift')], { encoding: 'utf8', timeout: 120_000 });
      expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
      expect(spawnSync(join(d, 'essai'), { encoding: 'utf8', timeout: 20_000 }).stdout.trim().split('\n')).toEqual([
        'sans fenêtre false []', 'avec true ["ferme a"]', 'partie ["ferme a", "page"]', 'une reste []', 'deux parties []', 'deux images après ["page"]', 'muette ["page"] false',
      ]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 150_000);
  it.skipIf(!swift)('le Swift produit se vérifie pour iPhone', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-fenetre-page-'));
    try {
      const sources: string[] = [];
      for (const [nom, texte] of produire(genererProjetApple)) {
        if (!/\/(Humalis|Pages)\/\w+\.swift$/.test(nom)) continue;
        const f = join(d, nom); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, texte); sources.push(f);
      }
      const r = spawnSync('xcrun', ['-sdk', 'iphoneos', 'swiftc', '-typecheck', '-swift-version', '6', '-target', 'arm64-apple-ios17.0', '-module-cache-path', join(d, 'cache'), ...sources], { encoding: 'utf8', timeout: 280_000 });
      expect(r.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 300_000);
});

describe('« @supports (-apple-visual-effect: …) »', () => {
  const code = (generer: unknown, regle: string) => [...produire(generer, `.panneau { color:#010203; }\n${regle}`)].filter(([c]) => /\.(swift|kt)$/.test(c)).map(([, t]) => t).join('\n');
  const dit = (generer: unknown, regle: string) => { const vu = code(generer, regle); expect([code(generer, ''), code(generer, '.panneau { color:rgb(1 2 250); }')]).toContain(vu); return vu !== code(generer, ''); };
  const oui = '@supports (-apple-visual-effect:-apple-system-glass-material) { .panneau { color:rgb(1 2 250); } }', non = oui.replace('@supports', '@supports not');
  it('vaut sur Apple, pas sur Android ; « not », l\'inverse', () => {
    expect([dit(genererProjetApple, oui), dit(genererProjetAndroid, oui), dit(genererProjetApple, non), dit(genererProjetAndroid, non)]).toEqual([true, false, false, true]);
  });
  it('tient aussi avec « @media » autour ou dedans', () => {
    const autour = `@media (max-width:700px) { ${oui} }`, dedans = '@supports (-apple-visual-effect:-apple-system-glass-material) { @media (max-width:700px) { .panneau { color:rgb(1 2 250); } } }';
    const seul = '@media (max-width:700px) { .panneau { color:rgb(1 2 250); } }';
    for (const g of [genererProjetApple, genererProjetAndroid]) for (const r of [autour, dedans]) expect(code(g, r) === code(g, seul)).toBe(g === genererProjetApple);
  });
});
