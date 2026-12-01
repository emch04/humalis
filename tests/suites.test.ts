import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgrammeC, verifierPourC, bibliothequesC } from '../src/cibles/c/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme, lancer, erreursDe } from './methodes-roles/aide.js';

// Les suites paresseuses (groupe A, validé par le responsable le 1er décembre 2026) : « rend suite de nombres », « produire n »,
// « pour chaque n dans pairs(1000000) », « lignes du fichier "gros.csv" ».

const PAIRS = [
  'fonction pairs avec maximum (nombre) rend suite de nombres :',
  '>pour chaque n de 0 a maximum :',
  '>>si reste de n par 2 est egal a 0 :',
  '>>>produire n',
  '',
];

describe('les suites paresseuses', () => {
  it('une suite produite à la demande : arrêtée tôt, elle ne calcule pas le reste', () => {
    const source = programme(
      'fonction compter_jusqua avec maximum (nombre) rend suite de nombres :',
      '>pour chaque n de 1 a maximum :',
      '>>produire n',
      '',
      'programme :',
      '>variable vus = 0',
      '>pour chaque n dans compter_jusqua(100000000) :',
      '>>si n est superieur a 3 :',
      '>>>arreter',
      '>>changer vus par vus + 1',
      '>>afficher n',
      '>afficher "vus : {vus}"',
    );
    const r = lancer(source);
    expect(r.sortie).toBe('1\n2\n3\nvus : 3\n');
  }, 20_000);

  it('les valeurs, dans l’ordre, jusqu’au bout', () => {
    expect(lancer(programme(...PAIRS, 'programme :', '>pour chaque n dans pairs(6) :', '>>afficher n')).sortie).toBe('0\n2\n4\n6\n');
  });

  it('« passer au suivant » dans une boucle sur une suite', () => {
    expect(lancer(programme(...PAIRS, 'programme :', '>pour chaque n dans pairs(8) :', '>>si n est egal a 4 :', '>>>passer au suivant', '>>afficher n')).sortie).toBe('0\n2\n6\n8\n');
  });

  it('une suite qui en lit une autre', () => {
    const source = programme(...PAIRS, 'fonction carres_pairs avec maximum (nombre) rend suite de nombres :', '>pour chaque n dans pairs(maximum) :', '>>produire n * n', '', 'programme :', '>pour chaque c dans carres_pairs(4) :', '>>afficher c');
    expect(lancer(source).sortie).toBe('0\n4\n16\n');
  });

  it('les lignes d’un fichier, une à une', () => {
    const source = programme('programme :', '>ecrire "" dans le fichier "gros.csv"', '>ajouter "un" au fichier "gros.csv"', '>ajouter "deux" au fichier "gros.csv"', '>ajouter "trois" au fichier "gros.csv"', '>pour chaque ligne dans lignes du fichier "gros.csv" :', '>>si ligne est egal a "trois" :', '>>>arreter', '>>afficher ligne');
    expect(lancer(source).sortie).toBe('un\ndeux\n');
  });

  it('une suite rangée dans une variable, puis parcourue', () => {
    expect(lancer(programme(...PAIRS, 'programme :', '>variable s = pairs(4)', '>pour chaque n dans s :', '>>afficher n')).sortie).toBe('0\n2\n4\n');
  });
});

describe('les suites — les refus', () => {
  it('« produire » hors d’une fonction qui rend une suite', () => {
    expect(erreursDe(programme('fonction f avec n (nombre) rend nombre :', '>produire n', '>rendre n', '', 'programme :', '>afficher f(1)'))[0]).toContain('« produire » s’écrit dans une fonction qui « rend suite de … »');
  });

  it('une fonction qui rend une suite ne « rend » pas de valeur', () => {
    expect(erreursDe(programme('fonction f avec n (nombre) rend suite de nombres :', '>produire n', '>rendre n', '', 'programme :', '>afficher 1'))[0]).toContain('une fonction qui rend une suite');
  });

  it('une valeur produite du mauvais type', () => {
    expect(erreursDe(programme('fonction f avec n (nombre) rend suite de nombres :', '>produire "x"', '', 'programme :', '>afficher 1'))[0]).toContain('produit un texte');
  });
});

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;

/** Compile et exécute un programme Humalis sur la cible C, avec comptage des objets (-DH_COMPTER). */
function lancerC(source: string): { code: number | null; sortie: string; erreur: string; dureeMs: number } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  expect(verifierPourC(r.application!, 'suites.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-suites-c-'));
  try {
    for (const [chemin, contenu] of genererProgrammeC(r.application!, { nom: 'suites', source: 'suites.humalis' })) {
      writeFileSync(join(dossier, chemin), contenu);
    }
    const liens = bibliothequesC(r.application!).map((b) => `-l${b}`);
    const cc = spawnSync(compilateurC, ['-O1', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_COMPTER', '-o', 'programme', 'programme.c', 'humalis.c', ...liens], { cwd: dossier, encoding: 'utf8' });
    expect(cc.stderr).toBe('');
    expect(cc.status).toBe(0);
    const debut = performance.now();
    const fini = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8' });
    const dureeMs = performance.now() - debut;
    expect(fini.stderr).not.toContain('objets non libérés');
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr, dureeMs };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe.skipIf(!ccPresent)('les suites paresseuses sur la cible C', () => {
  it('une suite d’un million arrêtée tôt : sortie identique à Node et exécution rapide', () => {
    const source = programme(
      'fonction compter_jusqua avec maximum (nombre) rend suite de nombres :',
      '>pour chaque n de 1 a maximum :',
      '>>produire n',
      '',
      'programme :',
      '>variable vus = 0',
      '>pour chaque n dans compter_jusqua(100000000) :',
      '>>si n est superieur a 3 :',
      '>>>arreter',
      '>>changer vus par vus + 1',
      '>>afficher n',
      '>afficher "vus : {vus}"',
    );
    const parNode = lancer(source);
    const parC = lancerC(source);
    expect(parC.code).toBe(0);
    expect(parC.sortie).toBe(parNode.sortie);
    expect(parC.dureeMs).toBeLessThan(2000);
  }, 30_000);

  it('les valeurs, dans l’ordre, jusqu’au bout', () => {
    const source = programme(...PAIRS, 'programme :', '>pour chaque n dans pairs(6) :', '>>afficher n');
    expect(lancerC(source).sortie).toBe(lancer(source).sortie);
  }, 30_000);

  it('« passer au suivant » dans une boucle sur une suite', () => {
    const source = programme(...PAIRS, 'programme :', '>pour chaque n dans pairs(8) :', '>>si n est egal a 4 :', '>>>passer au suivant', '>>afficher n');
    expect(lancerC(source).sortie).toBe(lancer(source).sortie);
  }, 30_000);

  it('une suite qui en lit une autre', () => {
    const source = programme(...PAIRS, 'fonction carres_pairs avec maximum (nombre) rend suite de nombres :', '>pour chaque n dans pairs(maximum) :', '>>produire n * n', '', 'programme :', '>pour chaque c dans carres_pairs(4) :', '>>afficher c');
    expect(lancerC(source).sortie).toBe(lancer(source).sortie);
  }, 30_000);

  it('les lignes d’un fichier, une à une, avec arrêt tôt et fichier absent', () => {
    const source = programme(
      'programme :',
      '>ecrire "" dans le fichier "gros.csv"',
      '>ajouter "un" au fichier "gros.csv"',
      '>ajouter "deux" au fichier "gros.csv"',
      '>ajouter "trois" au fichier "gros.csv"',
      '>pour chaque ligne dans lignes du fichier "gros.csv" :',
      '>>si ligne est egal a "trois" :',
      '>>>arreter',
      '>>afficher ligne',
      '>essayer :',
      '>>pour chaque ligne dans lignes du fichier "absent.csv" :',
      '>>>afficher ligne',
      '>si erreur :',
      '>>afficher raison',
    );
    expect(lancerC(source).sortie).toBe(lancer(source).sortie);
  }, 30_000);

  it('une suite rangée dans une variable, puis parcourue', () => {
    const source = programme(...PAIRS, 'programme :', '>variable s = pairs(4)', '>pour chaque n dans s :', '>>afficher n');
    expect(lancerC(source).sortie).toBe(lancer(source).sortie);
  }, 30_000);

  it('vitesse : parcourir 300 000 valeurs jusqu’au bout prend moins de 0,3 s', () => {
    const source = programme(
      'fonction compter avec maximum (nombre) rend suite de nombres :',
      '>pour chaque n de 1 a maximum :',
      '>>produire n',
      '',
      'programme :',
      '>variable total = 0',
      '>pour chaque n dans compter(300000) :',
      '>>changer total par total + n',
      '>afficher total',
    );
    const parNode = lancer(source);
    const parC = lancerC(source);
    expect(parC.code).toBe(0);
    expect(parC.sortie).toBe(parNode.sortie);
    expect(parC.dureeMs).toBeLessThan(300);
  }, 30_000);

  it('paresse visible et erreurs à leur place : une suite avec affichage n’affiche rien d’avance, et une erreur en avance reste à son rang', () => {
    const source = programme(
      'fonction bruyante avec maximum (nombre) rend suite de nombres :',
      '>pour chaque n de 1 a maximum :',
      '>>afficher "calcul {n}"',
      '>>produire n',
      '',
      'fonction fragile avec maximum (nombre) rend suite de nombres :',
      '>pour chaque n de 1 a maximum :',
      '>>si n est egal a 5 :',
      '>>>refuser "stop à 5"',
      '>>produire n',
      '',
      'programme :',
      '>pour chaque n dans bruyante(100) :',
      '>>afficher "lu {n}"',
      '>>si n est egal a 3 :',
      '>>>arreter',
      '>pour chaque n dans fragile(100) :',
      '>>afficher "court {n}"',
      '>>si n est egal a 3 :',
      '>>>arreter',
      '>essayer :',
      '>>pour chaque n dans fragile(100) :',
      '>>>afficher "long {n}"',
      '>si erreur :',
      '>>afficher "err : {raison}"',
    );
    const parNode = lancer(source);
    const parC = lancerC(source);
    expect(parC.code).toBe(0);
    expect(parC.sortie).toBe(parNode.sortie);
    expect(parC.sortie).not.toContain('calcul 4');
    expect(parC.sortie).toContain('long 4\nerr : stop à 5\n');
  }, 30_000);
});

describe('les suites paresseuses sur iPhone/Mac (Swift), Android (Kotlin) et Windows (C#)', () => {
  const appSource = readFileSync(new URL('../exemples/applications/suites-app.humalis', import.meta.url), 'utf8');

  it('Swift : produit une Sequence paresseuse (SuiteHumalis) sans refus ni avertissement', () => {
    const r = compiler(appSource);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetApple(r.application!, { nom: 'SuitesApp', source: 'suites-app.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fonctions = [...fichiers.entries()].find(([k]) => k.endsWith('/Fonctions.swift'))?.[1] ?? '';
    const biblio = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.swift'))?.[1] ?? '';
    expect(biblio).toContain('struct SuiteHumalis<Element>: Sequence');
    expect(fonctions).toContain('-> SuiteHumalis<Double>');
    expect(fonctions).toContain('SuiteHumalis(lotMax: 512) { produireHumalis in');
    expect(fonctions).toContain('try produireHumalis(');
  });

  it.skipIf(!swiftcPresent)('Swift : la suite d’un million arrêtée tôt compile avec swiftc et reste rapide', () => {
    const r = compiler(appSource);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'SuitesApp', source: 'suites-app.humalis' });
    const fonctions = [...fichiers.entries()].find(([k]) => k.endsWith('/Fonctions.swift'))?.[1] ?? '';
    const biblio = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.swift'))?.[1] ?? '';
    // On extrait SuiteHumalis, tousLesEntiers, resteHumalis et les fonctions dans un petit binaire Swift autonome.
    const debutSuite = biblio.indexOf('// ─── Les suites paresseuses');
    const finSuite = biblio.indexOf('// ─── Fin des suites paresseuses');
    expect(debutSuite).toBeGreaterThan(-1);
    expect(finSuite).toBeGreaterThan(debutSuite);
    const extraitSuite = biblio.slice(debutSuite, finSuite);
    const corpsFonctions = fonctions.replace(/^import SwiftUI\s*$/m, '');
    const mainSwift = `import Foundation
func tousLesEntiers(_ debut: Double, _ fin: Double) -> StrideThrough<Double> {
    stride(from: floor(debut), through: floor(fin), by: 1)
}
func resteHumalisEssai(_ a: Double, _ b: Double) throws -> Double {
    b == 0 ? 0 : a.truncatingRemainder(dividingBy: b)
}
${extraitSuite}
${corpsFonctions}
var vus: [Int] = []
for n in pairs(maximum_: 1_000_000) {
    if n > 10 { break }
    vus.append(Int(n))
}
print(vus.map(String.init).joined(separator: ","))
`;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-suites-swift-'));
    try {
      const fichier = join(dossier, 'main.swift');
      const binaire = join(dossier, 'essai');
      writeFileSync(fichier, mainSwift);
      const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', fichier, '-o', binaire], { encoding: 'utf8' });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const debut = performance.now();
      const exec = spawnSync(binaire, [], { encoding: 'utf8' });
      const dureeMs = performance.now() - debut;
      expect(exec.status).toBe(0);
      expect(exec.stdout.trim()).toBe('0,2,4,6,8,10');
      expect(dureeMs).toBeLessThan(2000);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it.skipIf(!swiftcPresent)('Swift : vitesse sur 300 000 valeurs (< 0,3 s) et pas-à-pas strict si la suite a un effet visible', () => {
    const sourceAvecEffet = programme(
      ...PAIRS,
      'fonction bruyante avec maximum (nombre) rend suite de nombres :',
      '>pour chaque n de 1 a maximum :',
      '>>noter n',
      '>>produire n',
      '',
      'page "essai" :',
      '>variable total = 0',
      '>texte "{total}"',
      '>bouton "Go"',
      '>quand l\'utilisateur clique sur "Go" :',
      '>>pour chaque n dans pairs(10) :',
      '>>>changer total par total + n',
      '>>pour chaque n dans bruyante(10) :',
      '>>>si n est egal a 3 :',
      '>>>>arreter',
      '>>>changer total par total + n',
    );
    const r = compiler(sourceAvecEffet);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'SuitesVit', source: 'suites-vit.humalis' });
    const fonctions = [...fichiers.entries()].find(([k]) => k.endsWith('/Fonctions.swift'))?.[1] ?? '';
    const biblio = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.swift'))?.[1] ?? '';
    const debutSuite = biblio.indexOf('// ─── Les suites paresseuses');
    const finSuite = biblio.indexOf('// ─── Fin des suites paresseuses');
    const extraitSuite = biblio.slice(debutSuite, finSuite);
    const corpsFonctions = fonctions.replace(/^import SwiftUI\s*$/m, '');
    const mainSwift = `import Foundation
enum HumalisNotes {
    nonisolated(unsafe) static var vus: [Int] = []
    static func noter(_ lieu: String, _ valeurs: [(String, Any?, Bool)]) {
        if let n = valeurs.first?.1 as? Double { vus.append(Int(n)) }
    }
}
func tousLesEntiers(_ debut: Double, _ fin: Double) -> StrideThrough<Double> {
    stride(from: floor(debut), through: floor(fin), by: 1)
}
func resteHumalisEssai(_ a: Double, _ b: Double) throws -> Double {
    b == 0 ? 0 : a.truncatingRemainder(dividingBy: b)
}
${extraitSuite}
${corpsFonctions}
let t0 = CFAbsoluteTimeGetCurrent()
var somme = 0.0
var compte = 0
for n in pairs(maximum_: 600_000) {
    somme += n
    compte += 1
}
let dureeMs = (CFAbsoluteTimeGetCurrent() - t0) * 1000.0
var lus: [Int] = []
for n in bruyante(maximum_: 100) {
    lus.append(Int(n))
    if n == 3 { break }
}
print("\\(compte)|\\(Int64(somme))|\\(Int(dureeMs.rounded()))|\\(HumalisNotes.vus.map(String.init).joined(separator: ","))|\\(lus.map(String.init).joined(separator: ","))")
`;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-suites-swift-vit-'));
    try {
      const fichier = join(dossier, 'main.swift');
      const binaire = join(dossier, 'essai');
      writeFileSync(fichier, mainSwift);
      const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', fichier, '-o', binaire], { encoding: 'utf8' });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const exec = spawnSync(binaire, [], { encoding: 'utf8' });
      expect(exec.status).toBe(0);
      const [compte, somme, dureeMs, notes, lus] = exec.stdout.trim().split('|');
      expect(compte).toBe('300001');
      expect(somme).toBe('90000300000');
      expect(Number(dureeMs)).toBeLessThan(300);
      // La suite avec effet visible n'a pas calculé la 4e valeur avant le break.
      expect(notes).toBe('1,2,3');
      expect(lus).toBe('1,2,3');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('Kotlin : produit sequence { yield(…) } et parcourt la suite sans la matérialiser', () => {
    const r = compiler(appSource);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetAndroid(r.application!, { nom: 'SuitesApp', source: 'suites-app.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fonctions = [...fichiers.entries()].find(([k]) => k.endsWith('/Fonctions.kt'))?.[1] ?? '';
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('/PageSuites.kt'))?.[1] ?? '';
    expect(fonctions).toContain('Sequence<Any?> = sequence {');
    expect(fonctions).toContain('yield(');
    expect(page).toContain('suite(pairs(');
    expect(page).not.toContain('liste(pairs(');
  });

  it('C# : produit IEnumerable avec yield return et parcourt la suite sans la matérialiser', () => {
    const r = compiler(appSource);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetWindows(r.application!, { nom: 'SuitesApp', source: 'suites-app.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fonctions = [...fichiers.entries()].find(([k]) => k.endsWith('/Fonctions.cs'))?.[1] ?? '';
    const page = [...fichiers.entries()].find(([k]) => k.startsWith('Pages/') && k.endsWith('.cs'))?.[1] ?? '';
    expect(fonctions).toContain('IEnumerable<object?> Pairs(');
    expect(fonctions).toContain('yield return ');
    expect(page).toContain('V.Suite(Fonctions.Pairs(');
    expect(page).not.toContain('V.L(Fonctions.Pairs(');
  });

  it('C# : chaque fichier .cs produit qui emploie IEnumerable, Parallel ou List a ses using', () => {
    const r = compiler(appSource);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetWindows(r.application!, { nom: 'SuitesApp', source: 'suites-app.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const manquants: string[] = [];
    for (const [chemin, contenu] of fichiers) {
      if (!chemin.endsWith('.cs')) continue;
      // Ignore les commentaires et les chaînes lors de la détection simple des types non qualifiés.
      const sansCommentaires = contenu.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
      const aUsing = (ns: string) => new RegExp(`^\\s*using\\s+${ns.replace(/\./g, '\\.')}\\s*;`, 'm').test(sansCommentaires);
      if (/(?<![.\w])(?:IEnumerable|List|Dictionary)\s*</.test(sansCommentaires) && !aUsing('System.Collections.Generic')) {
        manquants.push(`${chemin} : manque « using System.Collections.Generic; »`);
      }
      if (/(?<![.\w])Parallel\./.test(sansCommentaires) && !aUsing('System.Threading.Tasks')) {
        manquants.push(`${chemin} : manque « using System.Threading.Tasks; »`);
      }
      if (/(?<![.\w])(?:Task\b|Task<)/.test(sansCommentaires) && !aUsing('System.Threading.Tasks')) {
        manquants.push(`${chemin} : manque « using System.Threading.Tasks; »`);
      }
    }
    expect(manquants).toEqual([]);
  });
});
