import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';

/**
 * Défaut 81 : l'icône d'un champ posée en fond (« background: transparent url("/images/courrier.svg") 0 50% / 22px 22px
 * no-repeat; padding-left: 38px ») fait 22 px, à gauche, sur le site. Le dessin iPhone la dessinait sur toute la boîte,
 * au milieu, par-dessus le texte : la taille et la place d'un fond SVG n'étaient pas suivies. Une règle plus loin qui ne
 * change que l'image (« background-image ») garde la taille et la place données avant, comme dans un navigateur.
 */
const carre = (couleur: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" fill="${couleur}"/></svg>`;
const MEDIAS = new Map<string, unknown>([
  ['./images/courrier.svg', { genre: 'image', dossier: true, contenu: Buffer.from(carre('#ff0000')).toString('base64') }],
  ['./images/cadenas.svg', { genre: 'image', dossier: true, contenu: Buffer.from(carre('#0000ff')).toString('base64') }],
]);
const CSS = [
  'body { margin: 0; } .humalis-page { padding: 0; margin: 0; max-width: none; }',
  '.connexion { display: grid; gap: 10px; padding: 0 20px; }',
  '.connexion .humalis-champ input { width: 100%; height: 50px; padding-left: 38px; border: 0; background: transparent url("/images/courrier.svg") 0 50% / 22px 22px no-repeat; }',
  '.connexion input.secret { background-image: url("/images/cadenas.svg"); }',
].join('\n');
const SOURCE = programme('utiliser dossier "./images"', 'utiliser style "./page.css"', '', 'page "accueil" dessinee pour 390 par 800 :',
  '>bloc avec style "connexion" :', '>>champ email "Adresse" avec indice "Adresse"', '>>champ mot de passe "Secret" avec style "secret" et indice "Secret"');

describe('le fond SVG d’un champ dessiné garde sa taille et sa place', () => {
  const c = compiler(SOURCE);
  const { fichiers } = genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./page.css', CSS]]), medias: MEDIAS as never });
  const dessin = String(fichiers.get('Essai/Humalis/Dessin.swift'));
  const styles = [...dessin.matchAll(/static let s\d+ = StyleHumalis\.lire\(#"(.*?)"#\)/g)].map((m) => JSON.parse(m[1]!) as Record<string, any>);

  // Vu dans une vraie application Mac seulement : un logo qui change de place dans une boîte « overflow: hidden » (un menu qui se
  // replie) restait coupé au morceau visible d'avant. Une petite fenêtre d'essai ne le montre pas ; la règle est gardée ici.
  it('l’icône se redessine quand son élément change de place', () => {
    expect(dessin).toMatch(/IconeTraceeHumalis\(icone: icone\)\.frame\(.*\)\.position\(.*\)\.id\(\[s\.to, s\.ri, s\.bo, s\.le\]\)/);
  });
  it('la taille et la place sont écrites avec l’icône, aussi après « background-image »', () => {
    expect(c.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const avecIcone = styles.filter((s) => s.fi !== undefined);
    // Deux champs, chacun en clair et en sombre (son texte devient blanc).
    expect(avecIcone.map((s) => [s.fi, s.c?.[0]]).sort()).toEqual([[0, 0], [0, 1], [1, 0], [1, 1]]);
    for (const s of avecIcone) expect(s.fip).toMatchObject({ w: { p: 22 }, h: { p: 22 }, x: { p: 0 }, y: { c: 50 } });
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('affichée sur Mac : un carré de 22 points à gauche, centré en hauteur', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-fond-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        const chemin = join(d, nom);
        mkdirSync(dirname(chemin), { recursive: true });
        writeFileSync(chemin, contenu);
        sources.push(chemin);
      }
      // L'image de la fenêtre : où sont les points rouges (le courrier) et bleus (le cadenas).
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let fenetre = NSWindow(contentRect: CGRect(x: 0, y: 0, width: 390, height: 800), styleMask: [.borderless], backing: .buffered, defer: false)
    let vue = NSHostingView(rootView: PageAccueil().frame(width: 390, height: 800))
    fenetre.contentView = vue
    fenetre.orderFront(nil)
    RunLoop.main.run(until: Date().addingTimeInterval(1.5))
    let image = vue.bitmapImageRepForCachingDisplay(in: vue.bounds)!
    vue.cacheDisplay(in: vue.bounds, to: image)
    let k = CGFloat(image.pixelsWide) / vue.bounds.width
    for (nom, teinte) in [("rouge", 0), ("bleu", 2)] {
        var x0 = Int.max, x1 = -1, y0 = Int.max, y1 = -1
        for y in 0..<image.pixelsHigh { for x in 0..<image.pixelsWide {
            guard let c = image.colorAt(x: x, y: y)?.usingColorSpace(.sRGB) else { continue }
            let v = [c.redComponent, c.greenComponent, c.blueComponent]
            if v[teinte] > 0.8 && v.enumerated().allSatisfy({ $0.offset == teinte || $0.element < 0.3 }) { x0 = min(x0, x); x1 = max(x1, x); y0 = min(y0, y); y1 = max(y1, y) }
        } }
        print(nom, Int(CGFloat(x0) / k), Int(CGFloat(x1 - x0 + 1) / k), Int(CGFloat(y0) / k), Int(CGFloat(y1 - y0 + 1) / k))
    }
}
`);
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'programme')], { encoding: 'utf8', timeout: 600_000 });
      expect(r.status, r.stderr.split('\n').filter((l) => /error|ld:|Undefined|duplicate/.test(l)).slice(0, 8).join('\n')).toBe(0);
      // Les SVG du CSS sont lus dans l'application : ils sont dans IconesDessinees, rien à copier.
      const sortie = spawnSync(join(d, 'programme'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      for (const nom of ['rouge', 'bleu']) {
        const m = new RegExp(`^${nom} (-?\\d+) (-?\\d+) (-?\\d+) (-?\\d+)$`, 'm').exec(sortie);
        expect(m, sortie).not.toBeNull();
        const [x, largeur, , hauteur] = m!.slice(1).map(Number);
        // Le champ commence à 20 points (marge du bloc) : l'icône y est collée, 22 points sur 22, pas au milieu (195).
        expect(x, sortie).toBeGreaterThanOrEqual(18);
        expect(x, sortie).toBeLessThanOrEqual(22);
        expect(largeur, sortie).toBeGreaterThanOrEqual(20);
        expect(largeur, sortie).toBeLessThanOrEqual(24);
        expect(hauteur, sortie).toBeLessThanOrEqual(24);
      }
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 700_000);
});
