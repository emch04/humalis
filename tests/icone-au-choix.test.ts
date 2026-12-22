/**
 * Défaut 92 : « bouton icone ("soleil" si theme est sombre sinon "lune") avec nom "Thème" et description (…) ». Le même
 * bouton change d'icône et de nom lu ; il n'est jamais remplacé, si bien que le focus du clavier et le lecteur d'écran
 * gardent leur place. Les icônes de chaque branche sont écrites par leur nom : vérifiées et embarquées.
 */
import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme } from './analyse/aide.js';

const erreurs = (source: string) => compiler(source).diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`);
const tout = (fichiers: Map<string, unknown>) => [...fichiers.values()].filter((v): v is string => typeof v === 'string').join('\n');

const LECTEUR = programme(
  'theme :',
  '>mode automatique',
  '',
  'page "lecteur" :',
  '>variable lecture = vrai',
  '>titre "Épisode 12"',
  '>bouton icone ("pause" si lecture sinon "lecture_media") avec nom "Lecture" et description ("Mettre en pause" si lecture sinon "Lire")',
  '>quand l\'utilisateur clique sur "Lecture" :',
  '>>changer lecture par non lecture',
  '>bouton icone ("soleil" si theme est sombre sinon "lune") avec nom "Thème" et description ("Passer en clair" si theme est sombre sinon "Passer en sombre")',
  '>quand l\'utilisateur clique sur "Thème" :',
  '>>basculer theme',
  '>bouton "Micro" avec icone ("micro_coupe" si lecture sinon "micro")',
);

const application = () => {
  const r = compiler(LECTEUR);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => `${d.ligne} : ${d.message}`)).toEqual([]);
  return r.application!;
};

describe('une icône au choix : ce que dit verifier', () => {
  it('accepte le choix, et vérifie chaque icône écrite', () => {
    expect(erreurs(LECTEUR)).toEqual([]);
    const page = (ligne: string) => erreurs(programme('page "p" :', '>variable ouvert = faux', '>variable ic = "lune"', '>titre "P"', `>${ligne}`));
    expect(page('bouton icone ("solei" si ouvert sinon "lune") avec nom "Thème"')[0]).toMatch(/^5 : l'icône « solei » n'existe pas\. Peut-être « soleil » \?/);
    expect(page('bouton icone ic avec nom "Thème"')[0]).toMatch(/^5 : une icône s’écrit par son nom, pour que le compilateur la vérifie et l’embarque\. Pour la changer, écrivez un choix : bouton icone \("soleil" si theme est sombre sinon "lune"\)/);
    expect(page('bouton icone (ic si ouvert sinon "lune") avec nom "Thème"')[0]).toMatch(/^5 : une icône s’écrit par son nom/);
    expect(page('bouton icone ("soleil" si ouvert sinon "lune")')[0]).toMatch(/^5 : un bouton qui n'a qu'une icône a besoin d'un nom/);
  });
});

describe('une icône au choix : le même bouton sur chaque cible', () => {
  it('le site : une zone suivie dans le bouton, les deux icônes embarquées, la bonne au départ', () => {
    const fichiers = genererProjetMoteur(application(), { nom: 'essai', source: 'a.humalis' });
    const code = tout(fichiers);
    expect(code).toMatch(/zone\(r\[\d+\], \(\) => \[\(\(lecture_?\.v\) \? icone\('pause', 'humalis-icone humalis-icone-seule'\) : icone\('play', 'humalis-icone humalis-icone-seule'\)\)\]\)/);
    expect(code).toMatch(/themeSombre\(\)\)? \? icone\('sun', 'humalis-icone humalis-icone-seule'\) : icone\('moon', 'humalis-icone humalis-icone-seule'\)/);
    // Le HTML de départ : l'icône « pause » (la lecture est en cours), dans le bouton, avec son nom lu.
    const html = [...fichiers].find(([c]) => c.endsWith('index.html'))![1] as string;
    expect(html).toMatch(/<button[^>]*aria-label="Mettre en pause"[^>]*><!--\[\d+--><svg[^>]*>.*?<\/svg><!--\]-->/s);
  });

  it('le site statique : le choix dans le script qui redessine, la bonne icône dans le HTML', () => {
    const fichiers = genererProjetStatique(application(), { nom: 'essai', source: 'a.humalis' });
    const code = tout(fichiers);
    expect(code).toMatch(/\(lecture\)\) \? icone\('pause', 'humalis-icone humalis-icone-seule'\) : icone\('play', 'humalis-icone humalis-icone-seule'\)|lecture\) \? icone\('pause', 'humalis-icone humalis-icone-seule'\) : icone\('play', 'humalis-icone humalis-icone-seule'\)/);
    expect(code).toContain('"pause":');
    expect(code).toContain('"play":');
    expect(code).toContain('"sun":');
    expect(code).toContain('"moon":');
  });

  it('Apple : une seule vue Button, dont l’image choisit son symbole', () => {
    const { fichiers } = genererProjetApple(application(), { nom: 'Essai', source: 'a.humalis' });
    const page = [...fichiers].find(([c]) => c.endsWith('PageLecteur.swift'))![1] as string;
    expect(page).toMatch(/\? "pause\.fill" : "play\.fill"|\? "pause" : "play"/);
    expect(page).toMatch(/\? "sun\.max" : "moon"/);
  });

  it('Android : une seule icône, dont le dessin suit le choix', () => {
    const { fichiers } = genererProjetAndroid(application(), { nom: 'Essai', source: 'a.humalis' });
    const code = tout(fichiers);
    expect(code).toMatch(/Icon\(\(if \(vrai\(lecture\)\) Icones\.pause else Icones\.lectureMedia\), texte\(\(if \(vrai\(lecture\)\) "Mettre en pause" else "Lire"\)\)/);
    expect(code).toMatch(/Icon\(\(if \(Apparence\.sombre\(\)\) Icones\.soleil else Icones\.lune\)/);
  });

  it('Windows : un seul bouton, dont l’icône est redessinée selon le choix', () => {
    const { fichiers } = genererProjetWindows(application(), { nom: 'Essai', source: 'a.humalis' });
    expect(tout(fichiers)).toMatch(/\? "pause" : "lecture_media"/);
  });

  it.skipIf(process.platform !== 'darwin' || spawnSync('swiftc', ['--version']).status !== 0)('Apple : toute l’application se compile sans avertissement', { timeout: 600_000 }, () => {
    const { fichiers } = genererProjetApple(application(), { nom: 'Essai', source: 'a.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-icone-choix-'));
    try {
      const sources: string[] = [];
      for (const [nom, contenu] of fichiers) {
        if (!nom.endsWith('.swift') || typeof contenu !== 'string' || /EssaiApp\.swift$/.test(nom)) continue;
        mkdirSync(dirname(join(dossier, nom)), { recursive: true });
        writeFileSync(join(dossier, nom), contenu);
        sources.push(join(dossier, nom));
      }
      writeFileSync(join(dossier, 'main.swift'), 'import SwiftUI\nimport AppKit\nMainActor.assumeIsolated {\n    let v = NSHostingView(rootView: PageLecteur())\n    print(v.fittingSize.width > 0)\n}\n');
      const r = spawnSync('swiftc', ['-swift-version', '6', '-module-cache-path', join(dossier, 'cache'), ...sources, join(dossier, 'main.swift'), '-o', join(dossier, 'programme')], { encoding: 'utf8', timeout: 580_000 });
      expect(r.stderr.split('\n').filter((l) => /(error|warning):/.test(l)).slice(0, 6)).toEqual([]);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
