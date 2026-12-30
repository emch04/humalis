/**
 * Pages dessinées : les paragraphes, titres, listes et tableaux d'un texte mis en forme prennent la police, la taille,
 * l'interligne et la couleur du CSS, comme sur le site ; le bloc de code garde son bord (« border »).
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

const SOURCE = (dessinee: boolean) => `${dessinee ? 'utiliser style "./e.css"\n\n' : ''}page "accueil"${dessinee ? ' en pleine fenetre dessinee pour 1440 par 900' : ''} :
    titre "Accueil"
    variable reponse = "Voici"
    texte reponse avec mise en forme${dessinee ? ' et style "reponse"' : ''}
`;
const CSS = '.reponse{font-size:20px;line-height:30px;color:#334455}.reponse pre{padding:10px;border:2px solid #ff0000;border-radius:4px}';
const produire = (generer: unknown, dessinee = true): Map<string, string> => {
  const { application, diagnostics } = compiler(SOURCE(dessinee));
  expect(diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return new Map([...(generer as (a: unknown, o: unknown) => { fichiers: Map<string, unknown> })(application, { nom: 'Essai', source: 'a.humalis', fichiersStyle: new Map([['./e.css', CSS]]) }).fichiers].map(([c, t]) => [c, String(t)]));
};
const lire = (f: Map<string, string>, fin: RegExp) => [...f].find(([c]) => fin.test(c))?.[1] ?? '';

/** Le Swift d'un projet, écrit dans un dossier : ses chemins. */
const ecrireSwift = (d: string, f: Map<string, string>) => [...f].filter(([c]) => /\/(Humalis|Pages)\/\w+\.swift$/.test(c)).map(([c, t]) => { const x = join(d, c); mkdirSync(dirname(x), { recursive: true }); writeFileSync(x, t); return x; });
// Le compilateur lance ses macros (@State, @Observable) dans son propre bac à sable, qui ne s'ouvre pas dans celui des essais.
const swiftc = (d: string, args: string[]) => spawnSync('swiftc', ['-swift-version', '6', '-disable-sandbox', '-module-cache-path', join(d, 'cache'), ...args], { encoding: 'utf8', timeout: 300_000 });
const erreurs = (r: { stderr: string }) => r.stderr.split('\n').filter((l) => l.includes('error:')).slice(0, 8).join('\n');

describe('Apple', () => {
  it('la page dessinée donne au texte le style de ses paragraphes et au bloc de code son bord', () => {
    const f = produire(genererProjetApple);
    expect(lire(f, /CodeDessine\.swift$/)).toMatch(/environment\(\\\.allureDuTexteHumalis, allureDuTexte\)/);
    // Plus aucune taille du système pour les titres d'une page dessinée : 1,35, 1,2 et 1,1 fois le texte, comme le site.
    expect(lire(f, /CodeDessine\.swift$/)).toContain('[1.35, 1.2, 1.1]');
  });

  it.skipIf(!avecSwift)('Mac : un paragraphe, un titre et un bloc de code ont les hauteurs du navigateur', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-mef-css-'));
    try {
      const f = produire(genererProjetApple), page = lire(f, /PageAccueil\.swift$/);
      const styles = /TexteMisEnFormeDessineHumalis\(texte: [^\n]*?, (pre: [^\n]*?)\)\.foregroundStyle/.exec(page)![1]!;
      writeFileSync(join(d, 'main.swift'), `import SwiftUI
import AppKit
MainActor.assumeIsolated {
    NSApplication.shared.setActivationPolicy(.prohibited)
    func hauteur(_ texte: String, p: StyleHumalis? = nil) -> CGFloat {
        let v = NSHostingView(rootView: TexteMisEnFormeDessineHumalis(texte: texte, ${styles.replace(/, p: .*$/, '')}, p: p).environment(\\.echelleHumalis, 1).frame(width: 600))
        v.layoutSubtreeIfNeeded()
        return v.fittingSize.height
    }
    let vue = TexteMisEnFormeDessineHumalis(texte: "", ${styles})
    // Le style d'un paragraphe, quand la page le donne : 10 px sur des lignes de 14 px.
    let styleP = StyleHumalis.lire(#"{"t":10,"lp":14,"c":[1,0,0,1]}"#)
    print("avecP", hauteur("Un mot", p: styleP))
    print("tailleP", TexteMisEnFormeDessineHumalis(texte: "", ${styles.replace(/, p: .*$/, '')}, p: styleP).allureDuTexte.taille)
    print("paragraphe", hauteur("Un mot"))
    print("titre", hauteur("## Un titre"))
    print("liste", hauteur("- un point"))
    print("code", hauteur("${'```'}\\nx\\n${'```'}"))
    print("bords", vue.allure.bords.map { $0?.epaisseur ?? 0 })
}
`);
      const c = swiftc(d, [...ecrireSwift(d, f), join(d, 'main.swift'), '-o', join(d, 'p')]);
      expect(c.status, erreurs(c)).toBe(0);
      const sortie = spawnSync(join(d, 'p'), { encoding: 'utf8', timeout: 60_000 }).stdout;
      const valeur = (nom: string) => Number(new RegExp(`^${nom} ([\\d.]+)$`, 'm').exec(sortie)?.[1]);
      // « line-height: 30px » : une ligne de 30 points ; un titre de niveau 2 : 1,2 × 20 px, sur une ligne de 1,3 fois sa taille.
      expect(Math.abs(valeur('paragraphe') - 30), sortie).toBeLessThanOrEqual(1);
      expect(Math.abs(valeur('liste') - 30), sortie).toBeLessThanOrEqual(1);
      expect(Math.abs(valeur('titre') - 31.2), sortie).toBeLessThanOrEqual(1);
      // Le bloc : 2 px de bord et 10 px d'espace de chaque côté, une ligne de 30 px.
      expect(Math.abs(valeur('code') - 54), sortie).toBeLessThanOrEqual(1);
      expect(sortie).toContain('bords [2.0, 2.0, 2.0, 2.0]');
      expect(Math.abs(valeur('avecP') - 14), sortie).toBeLessThanOrEqual(1);
      expect(valeur('tailleP'), sortie).toBe(10);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);

  it.skipIf(!avecSwift)('une page ordinaire se compile toujours, sans le dessin', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-mef-ordinaire-'));
    try {
      const c = swiftc(d, ['-typecheck', ...ecrireSwift(d, produire(genererProjetApple, false))]);
      expect(c.status, erreurs(c)).toBe(0);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 400_000);
});

describe('Android', () => {
  it('les titres suivent la taille du texte, plus celle de Material ; le bloc de code a son bord', () => {
    const forme = lire(produire(genererProjetAndroid), /MiseEnForme\.kt$/), dessine = lire(produire(genererProjetAndroid), /CodeDessine\.kt$/);
    expect(forme).not.toMatch(/typography\.(headlineSmall|titleLarge)/);
    expect(forme).toContain('base.copy(fontSize = taille * k, fontWeight = FontWeight.SemiBold, lineHeight = taille * (k * 1.3f))');
    expect(forme).toContain('.bordsDuCode(allure.bords, ');
    expect(dessine).toMatch(/AllureDuCode\.Trait\(\(pre\.bords\[i\] \* x\.z \/ d\)\.dp, pre\.bordsC\[i\]\)/);
  });
  it.skipIf(manqueCompose())('le Kotlin produit se compile, page dessinée et page ordinaire', () => {
    expect(compilerCompose(new Map(produire(genererProjetAndroid)))).toEqual([]);
    expect(compilerCompose(new Map(produire(genererProjetAndroid, false)))).toEqual([]);
  }, 600_000);
});

describe('Windows', () => {
  // La construction en C# : « bash tmp-lot/construire.sh », qui doit finir par « construction 0 ».
  it('les titres suivent la taille de la vue, le texte prend la graisse et la ligne du CSS, le bloc de code son bord', () => {
    const forme = lire(produire(genererProjetWindows), /MiseEnForme\.cs$/), dessine = lire(produire(genererProjetWindows), /CodeDessine\.cs$/);
    expect(forme).not.toMatch(/FontSize = b\.Nombre == 1 \? 22/);
    expect(forme).toContain('new PropertyPath(TextElement.FontSizeProperty), Converter = new FoisLaTaille(fois)');
    expect(forme).toContain('BorderThickness = a.Bord, BorderBrush = a.CouleurDuBord');
    expect(dessine).toContain('var p = l.Length > 5 ? l[5] : null;');
    expect(dessine).toContain('Ligne(code), texte);');
  });
});
