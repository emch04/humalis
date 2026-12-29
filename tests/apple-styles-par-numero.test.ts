import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contenuBinaire, octetsAEcrire } from '../src/cibles/binaire.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { TABLE_DES_STYLES_SWIFT } from '../src/cibles/apple/styles-par-numero.js';
import { fichierDesStyles, FICHIER_DES_STYLES, SEUIL_DES_STYLES } from '../src/cibles/commun/styles-par-numero.js';
import { compiler } from '../src/compilateur.js';

/**
 * Une constante Swift par style : une vraie application de trente mille styles portait treize mégaoctets de programme rien que pour
 * les nommer, deux fois (une par processeur). Au-delà d'un seuil, les styles se lisent par leur numéro dans un fichier compressé.
 */
const produire = (n: number) => {
  const css = `${Array.from({ length: n }, (_, i) => `.c${i}{padding:${i + 1}px;color:#111111}`).join('')}${[1300, 1200, 1100, 1000, 900, 800].map((l) => `@media (max-width:${l}px){.c0{margin:${l}px}}`).join('')}@media (max-width:700px){.c0{padding:99px}}@media (prefers-color-scheme:dark){.c1{color:#eeeeee}}`;
  const { application } = compiler(`page "accueil" en pleine fenetre dessinee pour 1280 par 820 :\n${Array.from({ length: n }, (_, i) => `    texte "T${i}" avec style "c${i}"\n`).join('')}`);
  const { fichiers } = genererProjetApple({ ...application!, css: [...application!.css, css] }, { nom: 'Essai', source: 'a.humalis' } as never);
  return { fichiers, dessin: String(fichiers.get('Essai/Humalis/Dessin.swift')), page: String(fichiers.get('Essai/Pages/PageAccueil.swift')), table: fichiers.get(`Essai/Ressources/${FICHIER_DES_STYLES}`) };
};
const lireAvecSwift = (table: string, demandes: string[]) => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-styles-'));
  try {
    writeFileSync(join(d, FICHIER_DES_STYLES), octetsAEcrire(table) as Uint8Array);
    writeFileSync(join(d, 'main.swift'), `import Foundation
struct StyleHumalis: Sendable { var texte = "vide"; static func lire(_ json: String) -> StyleHumalis { StyleHumalis(texte: json) } }
@MainActor final class VarianteDessinHumalis { static let commune = VarianteDessinHumalis(); var index = 0; var tour = 0 }
${TABLE_DES_STYLES_SWIFT}
MainActor.assumeIsolated {
${demandes.map((x) => `    ${x}`).join('\n')}
}
`);
    const c = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(d, 'mc'), 'main.swift', '-o', 'essai'], { cwd: d, encoding: 'utf8', timeout: 100_000 });
    expect(c.status, c.stderr).toBe(0);
    return spawnSync('./essai', { cwd: d, encoding: 'utf8', timeout: 20_000 }).stdout.trim().split('\n');
  } finally { rmSync(d, { recursive: true, force: true }); }
};

describe('Apple : les styles lus par leur numéro', () => {
  it('une petite application garde ses constantes, lisibles ; une grande n’en écrit plus une par style', () => {
    const petite = produire(3);
    expect(petite.dessin).toMatch(/static let s0 = StyleHumalis\.lire/);
    expect(petite.table).toBeUndefined();
    const grande = produire(SEUIL_DES_STYLES + 100);
    expect(grande.dessin).not.toMatch(/static (?:let|var) [sv]\d+\b/);
    expect(grande.page).toMatch(/StylesDessines\.v\(\d+\)/);
    for (const [chemin, code] of grande.fichiers) if (chemin.endsWith('.swift')) expect(String(code), chemin).not.toMatch(/StylesDessines\.[sv]\d/);
    expect(octetsAEcrire(String(grande.table)).length).toBeLessThan(20_000);
    expect(String(grande.fichiers.get('Essai.xcodeproj/project.pbxproj'))).toContain('PBXFileSystemSynchronizedRootGroup');
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('chaque numéro redonne son style, et chaque choix celui de la largeur et du mode', () => {
    const { page, table, dessin } = produire(SEUIL_DES_STYLES + 100);
    const lu1 = (t: string) => `StylesDessines.${new RegExp(`StylesDessines\\.([sv]\\(\\d+\\))[^\\n]*"${t}"`).exec(page)![1]}`;
    const derniere = SEUIL_DES_STYLES + 99;
    expect(dessin).toContain('static let sombre = true');
    const lu = lireAvecSwift(String(table), [
      `print(${lu1(`T${derniere}`)}.texte)`,
      `print(${lu1('T300')}.texte)`,
      'let v = VarianteDessinHumalis.commune',
      `for i in 0..<6 { v.index = i; print(i, ${lu1('T0')}.texte.contains("99"), ${lu1('T1')}.texte.contains("0.933")) }`,
      'print(StylesDessines.s(999_999).texte, StylesDessines.s(-1).texte)',
    ]);
    expect(JSON.parse(lu[0]!).pa[0]).toBe(derniere + 1);
    expect(JSON.parse(lu[1]!).pa[0]).toBe(301);
    const suite = lu.slice(2, 8).map((l) => l.split(' '));
    // Clair et sombre se suivent : seul le second a l'encre claire ; la marge de la petite fenêtre ne vaut que dans sa plage.
    expect(suite.map((l) => l[2])).toEqual(['false', 'true', 'false', 'true', 'false', 'true']);
    expect(suite[0]![1]).toBe('true');
    expect(suite.at(-1)![1]).toBe('false');
    expect(lu[8]).toBe('vide vide');
  }, 120_000);

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('un jeu donne à chaque variante son style ou son choix', () => {
    const css = { table: ['a', 'b', 'c'].map((json, i) => ({ nom: `s${i}`, json })), choixNommes: [{ nom: 'v0', themes: [{ debuts: [0, 2], styles: ['s1', 's2'] }] }] };
    expect(lireAvecSwift(contenuBinaire(fichierDesStyles(css, [['s2', 's0'], ['s0', 'v0']])), [
      'print(StylesDessines.j(0, 0).texte, StylesDessines.j(0, 1).texte, StylesDessines.j(1, 0).texte, StylesDessines.j(1, 1).texte)',
      'VarianteDessinHumalis.commune.index = 3',
      'print(StylesDessines.j(1, 1).texte, StylesDessines.j(1, 9).texte, StylesDessines.j(9, 0).texte)',
    ])).toEqual(['c a a b', 'c vide vide']);
  }, 120_000);
});
