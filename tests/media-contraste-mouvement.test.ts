/**
 * Numéro 61 : requêtes @media (prefers-contrast: more), @media (forced-colors: active), @media (prefers-reduced-motion: reduce),
 * couleurs système CSS (Canvas, CanvasText, Highlight…), services d'accessibilité réels sur Apple, Android et Windows,
 * et adaptation de PeintreDessin au thème Contraste élevé de Windows (SystemParameters.HighContrast).
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { remplacerCouleursSystemeCss } from '../src/cibles/commun/couleurs-css.js';
import { conditionMedia } from '../src/cibles/commun/css-exact.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift } from './aide-serveur-natif.js';

const CSS = `
body {
  background: #f4f4f6;
  color: #222225;
}
.carte-essai {
  border: 2px solid #888888;
  background: #eaecef;
}
@media (prefers-color-scheme: dark) {
  body {
    background: #141416;
    color: #ededf0;
  }
}
@media (prefers-contrast: more) {
  body {
    background: #ffffff;
    color: #000000;
  }
}
@media (forced-colors: active) {
  .carte-essai {
    border-color: CanvasText;
    background: Canvas;
    color: Highlight;
  }
}
@media (prefers-reduced-motion: reduce) {
  .carte-essai {
    border-color: #1a7f37;
  }
}
@media print {
  .carte-essai {
    display: none;
  }
}
`;

const SOURCE = `utiliser style "./e.css"

theme :
    mode automatique

page "inventaire" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Accessibilité visuelle"
    bloc avec style "carte-essai" :
        texte "Contenu contrasté"
`;

const SOURCE_SANS_MEDIA = `utiliser style "./simple.css"

page "simple" dessinee pour 800 par 600 :
    bloc :
        texte "Sans requête spéciale"
`;

function compilerSource(source: string) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return application!;
}

const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS], ['./simple.css', 'body { background: #fafafa; }']]) };
const lire = (fichiers: ReadonlyMap<string, unknown>, fin: RegExp): string =>
  String([...fichiers].find(([c]) => fin.test(c))?.[1] ?? '');

describe('Numéro 61 : requêtes @media de contraste, couleurs forcées, mouvement réduit et HighContrast Windows', () => {
  it('conditionMedia : lit prefers-contrast, forced-colors et prefers-reduced-motion et « @media print »', () => {
    expect(conditionMedia('@media (prefers-contrast: more)')).toEqual({ contraste: true });
    expect(conditionMedia('@media (prefers-contrast: no-preference)')).toEqual({ contraste: false });
    expect(conditionMedia('@media (forced-colors: active)')).toEqual({ couleursForcees: true });
    expect(conditionMedia('@media (forced-colors: none)')).toEqual({ couleursForcees: false });
    expect(conditionMedia('@media (prefers-reduced-motion: reduce)')).toEqual({ mouvementReduit: true });
    expect(conditionMedia('@media (prefers-reduced-motion: no-preference)')).toEqual({ mouvementReduit: false });
    expect(conditionMedia('@media (prefers-color-scheme: dark) and (prefers-contrast: more)')).toEqual({ sombre: true, contraste: true });
    expect(conditionMedia('@media print')).toMatchObject({ impression: true });
  });

  it('Coût nul : une page dont le CSS du projet ne cite pas ces requêtes ne multiplie pas ses variantes', () => {
    const simpleApple = lire(genererProjetApple(compilerSource(SOURCE_SANS_MEDIA), options).fichiers, /Humalis\/Dessin\.swift$/);
    expect(simpleApple).toContain('static let contraste = false');
    expect(simpleApple).toContain('static let couleursForcees = false');
    expect(simpleApple).toContain('static let mouvementReduit = false');
  });

  it.skipIf(!avecSwift)('Apple exécuté (swiftc) : résout et bascule réellement entre repos, contraste accru, couleurs forcées et mouvement réduit', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-media-contraste-'));
    try {
      const produit = genererProjetApple(compilerSource(SOURCE), options);
      expect([...produit.fichiers.keys()].some((c) => c.endsWith('DESSIN-SUR-APPLE.md'))).toBe(false);
      const dessin = lire(produit.fichiers, /Humalis\/Dessin\.swift$/);
      expect(dessin).toContain('@Environment(\\.colorSchemeContrast)');
      expect(dessin).toContain('@Environment(\\.accessibilityReduceMotion)');
      expect(dessin).toContain('static let contraste = true');
      expect(dessin).toContain('static let couleursForcees = true');
      expect(dessin).toContain('static let mouvementReduit = true');

      const sources = [...produit.fichiers]
        .filter(([c]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(c))
        .map(([c, t]) => {
          const x = join(d, c);
          mkdirSync(dirname(x), { recursive: true });
          writeFileSync(x, String(t));
          return x;
        });
      writeFileSync(
        join(d, 'main.swift'),
        `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    let taille = CGSize(width: 1440, height: 900)
    let iRepos = VarianteDessinHumalis.indexPour(taille, false, contraste: false, couleursForcees: false, mouvementReduit: false)
    let iContraste = VarianteDessinHumalis.indexPour(taille, false, contraste: true, couleursForcees: false, mouvementReduit: false)
    let iForceClair = VarianteDessinHumalis.indexPour(taille, false, contraste: false, couleursForcees: true, mouvementReduit: false)
    let iForceSombre = VarianteDessinHumalis.indexPour(taille, true, contraste: false, couleursForcees: true, mouvementReduit: false)
    let iMouvement = VarianteDessinHumalis.indexPour(taille, false, contraste: false, couleursForcees: false, mouvementReduit: true)
    print("indices:\\(iRepos),\\(iContraste),\\(iForceClair),\\(iForceSombre),\\(iMouvement)")
    let vue = NSHostingView(rootView: PageInventaire().frame(width: 1024, height: 768))
    vue.layoutSubtreeIfNeeded()
    print("vue:\\(Int(vue.fittingSize.width))")
}
`,
      );
      const c = spawnSync('swiftc', ['-swift-version', '6', '-disable-sandbox', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 10).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      const m = /indices:(\d+),(\d+),(\d+),(\d+),(\d+)/.exec(sortie);
      expect(m).not.toBeNull();
      const indices = m!.slice(1).map(Number);
      expect(new Set(indices).size).toBe(5);
      expect(sortie).toContain('vue:1024');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);

  it.skipIf(manqueCompose() !== null)('Android (compilerCompose) : lit le contraste et la réduction d’animations du système et se compile contre Compose', () => {
    const produit = genererProjetAndroid(compilerSource(SOURCE), options as never);
    expect([...produit.fichiers.keys()].some((c) => c.endsWith('DESSIN-SUR-ANDROID.md'))).toBe(false);
    const styles = lire(produit.fichiers, /StylesDessines\.kt$/);
    const dessin = lire(produit.fichiers, /\/Dessin\.kt$/);
    expect(styles).toContain('const val contraste = true');
    expect(styles).toContain('const val couleursForcees = true');
    expect(styles).toContain('const val mouvementReduit = true');
    expect(dessin).toContain('UiModeManager');
    expect(dessin).toContain('areAnimatorsEnabled');
    expect(compilerCompose(produit.fichiers)).toEqual([]);
  }, 240_000);

  it('Windows : suit SystemParameters.HighContrast et ClientAreaAnimation, résout CanvasText et adapte PeintreDessin aux SystemColors', () => {
    const produit = genererProjetWindows(compilerSource(SOURCE), options);
    expect([...produit.fichiers.keys()].some((c) => c.endsWith('DESSIN-SUR-WINDOWS.md'))).toBe(false);
    const app = lire(produit.fichiers, /App\.cs$/);
    const dessin = lire(produit.fichiers, /Humalis\/Dessin\.cs$/);
    const peintre = lire(produit.fichiers, /Humalis\/PeindreDessin\.cs$/);
    expect(app).toContain('Dessin.Contraste = true;');
    expect(app).toContain('Dessin.CouleursForcees = true;');
    expect(app).toContain('Dessin.MouvementReduit = true;');
    expect(dessin).toContain('SystemParameters.HighContrast');
    expect(dessin).toContain('SystemParameters.StaticPropertyChanged');
    expect(peintre).toContain('SystemParameters.HighContrast');
    expect(peintre).toContain('SystemColors.WindowColor');
    expect(peintre).toContain('SystemColors.WindowTextColor');
    expect(peintre).toContain('SystemColors.HighlightColor');
  });
});

describe('les couleurs du système ne se confondent pas avec un mot', () => {
  it('un texte, une adresse et une place de grille gardent « Menu » et « canvas »', () => {
    expect(remplacerCouleursSystemeCss('url("canvas.png") Canvas', false).texte).toBe('url("canvas.png") #ffffff');
    const { application } = compiler('utiliser style "./e.css"\n\npage "a" dessinee pour 800 par 600 :\n    titre "A"\n    bloc avec style "x" :\n        texte "B"\n');
    const css = '.x{display:grid;grid-template-areas:"menu"}.x::before{content:"Menu"}.x p{grid-area:menu;background:Highlight}';
    const f = [...genererProjetWindows(application!, { nom: 'E', source: 'a.humalis', fichiersStyle: new Map([['./e.css', css]]) }).fichiers.values()].map(String).join('\n');
    expect(f).toMatch(/ct\W+:\W+Menu/);
  });
});
