import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { compiler } from '../src/compilateur.js';
import { programme } from './analyse/aide.js';
import { avecSwift } from './aide-serveur-natif.js';

const projet = (...lignes: string[]) => {
  const c = compiler(programme(...lignes));
  expect(c.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  return genererProjetApple(c.application!, { nom: 'Essai', source: 'a.humalis' } as never).fichiers;
};
const swift = (f: Map<string, unknown>, dossier: RegExp) => [...f].filter(([n]) => dossier.test(n)).map(([, c]) => String(c)).join('\n');

describe('iPhone, iPad, Mac : l’étiquette d’un choix', () => {
  it('une étiquette dont le type n’est pas connu devient un texte, dans une liste comme dans un choix', () => {
    const pages = swift(projet(
      'page "accueil" :', '>variable fiche = rien', '>titre "A"', '>si fiche n\'est pas rien :',
      '>>liste deroulante "Rang" parmi [fiche.rang valeur "1", "Deux" valeur "2"]', '>>choix "Taille" parmi [fiche.rang valeur "g", "Petite" valeur "p"]',
      'page "dessin" dessinee pour 390 par 844 :', '>variable fiche = rien', '>titre "B"', '>si fiche n\'est pas rien :', '>>liste deroulante "Rang" parmi [fiche.rang valeur "1", "Deux" valeur "2"]',
    ), /\/Pages\//);
    const etiquettes = [...pages.matchAll(/etiquettes: (\[.*?\](?:\.map \{ texteDe\(\$0\) \})?), choisi/g)].map((m) => m[1]!);
    expect(etiquettes.length).toBeGreaterThanOrEqual(3);
    for (const e of etiquettes) expect(e).toMatch(/\.map \{ texteDe\(\$0\) \}$/);
  });
  it('des textes connus restent tels quels', () => {
    expect(swift(projet('page "a" :', '>titre "A"', '>choix "Taille" parmi ["Grande" valeur "g", "Petite" valeur "p"]'), /\/Pages\//)).toContain('etiquettes: ["Grande", "Petite"], choisi');
  });
});

describe('iPhone, iPad, Mac : la langue choisie', () => {
  const page = (...plus: string[]) => projet('langues : francais, anglais', '', 'page "a" dessinee pour 390 par 844 :', '>titre "Accueil" en anglais "Home"', '>selecteur de langue', ...plus);
  const VILLES = '>liste deroulante "Ville" en anglais "City" parmi ["Lyon" en anglais "Lyons" valeur "l", "Nice" en anglais "Nice" valeur "n"]';
  it('une liste dessinée dit « Choisissez… » dans la langue de la personne, et garde l’indice écrit', () => {
    expect(swift(page(VILLES), /\/Pages\//)).toMatch(/indice: t\(\["fr": "Choisissez…", "en": "[^"]+"\]\)\)/);
    expect(swift(page(`${VILLES} avec indice "Où ?" en anglais "Where?"`), /\/Pages\//)).toContain('indice: t(["fr": "Où ?", "en": "Where?"]))');
    expect(swift(projet('page "a" dessinee pour 390 par 844 :', '>titre "A"', '>liste deroulante "Ville" parmi ["Lyon", "Nice"]'), /\/Pages\//)).toContain('indice: "Choisissez…")');
  });
  it.skipIf(!avecSwift)('un message de la bibliothèque suit la langue : la vue qui le lit est prévenue', () => {
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-langue-swift-'));
    try {
      writeFileSync(join(dossier, 'Langues.swift'), swift(page(VILLES), /\/Humalis\/Langues\.swift$/));
      writeFileSync(join(dossier, 'main.swift'), `import SwiftUI
enum Configuration { static let langues: [(code: String, nom: String)] = [("fr", "Français"), ("en", "English")]; static var langueEnvoyee: String { UserDefaults.standard.string(forKey: "humalis:langue") ?? "fr" } }
Langues.commun.changer("fr")
let versions = ["fr": "Choisissez…", "en": "Choose…"]
nonisolated(unsafe) var prevenue = 0
let avant = withObservationTracking { messageHumalis(versions) } onChange: { prevenue += 1 }
Langues.commun.changer("en")
print(avant, prevenue, messageHumalis(versions))
let ailleurs = await Task.detached { messageHumalis(versions) }.value
print(ailleurs)
`);
      const c = spawnSync('swiftc', ['-swift-version', '5', '-module-cache-path', join(dossier, 'cache'), '-o', 'essai', 'Langues.swift', 'main.swift'], { cwd: dossier, encoding: 'utf8' });
      expect(c.stderr.split('\n').filter((l) => l.includes('error:'))).toEqual([]);
      const r = spawnSync(join(dossier, 'essai'), [], { encoding: 'utf8', env: { ...process.env, CFFIXED_USER_HOME: dossier } });
      expect(r.stdout.trim().split('\n')).toEqual(['Choisissez… 1 Choose…', 'Choose…']);
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  }, 120_000);
});
