/**
 * Accessibilité des pages dessinées : niveaux hiérarchiques 1 à 6 des titres (h1–h6) sur Apple, Android et Windows,
 * et repères de navigation distincts pour les régions menu (<nav>), entete (<header>), pied (<footer>). Une <section> sans nom n'en est pas un, comme dans un navigateur.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { compiler } from '../src/compilateur.js';
import { compilerCompose, manqueCompose } from './aide-compose.js';
import { avecSwift } from './aide-serveur-natif.js';

const SOURCE = `utiliser style "./e.css"

entete :
    menu :
        lien "Accueil" vers "inventaire"

pied :
    texte "Mentions"

page "inventaire" en pleine fenetre dessinee pour 1440 par 900 :
    titre "Titre principal"
    section :
        soustitre "Sous-niveau deux"
        soustitre "Sous-niveau trois" avec niveau 3
        soustitre "Sous-niveau quatre" avec niveau 4
        soustitre "Sous-niveau cinq" avec niveau 5
        soustitre "Sous-niveau six" avec niveau 6
        titre "Second titre"
        menu :
            lien "Retour" vers "inventaire"
        bloc :
            texte "Paragraphe dans un bloc ordinaire"
`;

const SOURCE_SIMPLE = `utiliser style "./e.css"

page "simple" dessinee pour 800 par 600 :
    bloc :
        texte "Bonjour"
`;

function compilerSource(source: string) {
  const { application, diagnostics } = compiler(source);
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return application!;
}

const options = { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', 'body{margin:0}']]) };
const lire = (fichiers: ReadonlyMap<string, unknown>, fin: RegExp): string =>
  String([...fichiers].find(([c]) => fin.test(c))?.[1] ?? '');

describe('Numéro 60 : niveaux de titres h1–h6 et repères des régions', () => {
  it('Apple : expose .h1 à .h6 sur les titres et des repères distincts sur menu, entete et pied, sans toucher un bloc simple', () => {
    const fichiers = genererProjetApple(compilerSource(SOURCE), options).fichiers;
    const page = lire(fichiers, /PageInventaire\.swift$/);
    const entete = lire(fichiers, /EnteteSite\.swift$/);
    const pied = lire(fichiers, /PiedSite\.swift$/);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(page).toContain(`.accessibilityHeading(.h${n})`);
    }
    expect(entete).toContain('RegionHumalis(genre: .entete)');
    expect(page).toContain('RegionHumalis(genre: .menu)');
    expect(page).not.toContain('genre: .section');
    expect(pied).toContain('RegionHumalis(genre: .pied)');

    const simple = lire(genererProjetApple(compilerSource(SOURCE_SIMPLE), options).fichiers, /PageSimple\.swift$/);
    expect(simple).not.toContain('RegionHumalis');
    expect(simple).not.toContain('accessibilityHeading');
  });

  it.skipIf(!avecSwift)('Apple exécuté (swiftc) : le projet avec titres h1–h6 et régions se compile et s’instancie dans NSHostingView', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-titres-regions-'));
    try {
      const fichiers = genererProjetApple(compilerSource(SOURCE), options).fichiers;
      const sources = [...fichiers]
        .filter(([c]) => /\/(Humalis|Pages|Composants)\/\w+\.swift$/.test(c))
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
    let vue = NSHostingView(rootView: PageInventaire().frame(width: 1024, height: 768))
    vue.layoutSubtreeIfNeeded()
    print("taille:\\(Int(vue.fittingSize.width))x\\(Int(vue.fittingSize.height))")
}
`,
      );
      const c = spawnSync('swiftc', ['-swift-version', '6', '-disable-sandbox', '-module-cache-path', join(d, 'cache'), ...sources, join(d, 'main.swift'), '-o', join(d, 'p')], { encoding: 'utf8', timeout: 300_000 });
      expect(c.status, c.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 10).join('\n')).toBe(0);
      const sortie = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      expect(sortie).toContain('taille:1024x768');
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }, 400_000);

  it('Android : expose les niveaux 1 à 6 sur titreDessin et les repères distincts sur regionDessin', () => {
    const fichiers = genererProjetAndroid(compilerSource(SOURCE), options as never).fichiers;
    const page = lire(fichiers, /PageInventaire\.kt$/);
    const entete = lire(fichiers, /EnteteSite\.kt$/);
    const pied = lire(fichiers, /PiedSite\.kt$/);
    const dessin = lire(fichiers, /\/Dessin\.kt$/);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(page).toContain(`.titreDessin(${n})`);
    }
    expect(entete).toContain('.regionHumalis("entete")');
    expect(page).toContain('.regionDessin("menu")');
    expect(page).not.toContain('"section"');
    expect(pied).toContain('.regionHumalis("pied")');
    expect(dessin).toContain('fun Modifier.titreDessin(niveau: Int = 1)');
    expect(dessin).toContain('fun Modifier.regionDessin(genre: String)');

    const simple = lire(genererProjetAndroid(compilerSource(SOURCE_SIMPLE), options as never).fichiers, /PageSimple\.kt$/);
    expect(simple).not.toContain('regionDessin');
    expect(simple).not.toContain('titreDessin');
  });

  it.skipIf(manqueCompose() !== null)('Android : le Kotlin produit avec titres h1–h6 et régions se compile contre Compose', () => {
    expect(compilerCompose(genererProjetAndroid(compilerSource(SOURCE), options as never).fichiers)).toEqual([]);
  }, 240_000);

  it('Windows : expose les niveaux 1 à 6 et les repères UIAutomation distincts pour menu, entete et pied', () => {
    const fichiers = genererProjetWindows(compilerSource(SOURCE), options).fichiers;
    const page = lire(fichiers, /PageInventaire\.cs$/);
    const entete = lire(fichiers, /Composants\/Entete\.cs$/);
    const pied = lire(fichiers, /Composants\/Pied\.cs$/);
    const ui = lire(fichiers, /Humalis\/Interface\.cs$/);
    const dessin = lire(fichiers, /Humalis\/Dessin\.cs$/);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(page).toContain(`titre: ${n}`);
    }
    expect(entete).toContain('UI.Region(');
    expect(entete).toContain('"entete"');
    expect(page).toContain('Dessin.Region(');
    expect(page).toContain('"menu"');
    expect(page).not.toContain('"section"');
    expect(pied).toContain('UI.Region(');
    expect(pied).toContain('"pied"');
    expect(ui).toContain('GetLocalizedControlTypeCore');
    expect(ui).toContain('GenreRegionProperty');
    expect(dessin).toContain('UI.GetGenreRegion(Owner) is not null');

    const simple = lire(genererProjetWindows(compilerSource(SOURCE_SIMPLE), options).fichiers, /PageSimple\.cs$/);
    expect(simple).not.toContain('Dessin.Region');
    expect(simple).not.toContain('UI.Region');
  });
});
