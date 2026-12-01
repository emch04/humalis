import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC, verifierPourC, bibliothequesC } from '../src/cibles/c/projet.js';
import { genererProjetWeb, verifierPourLeWeb } from '../src/cibles/web/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme, lancer, erreursDe } from './methodes-roles/aide.js';

const EST_PREMIER = [
  'fonction est_premier avec n (nombre) rend booleen :',
  '>si n est inferieur a 2 :',
  '>>rendre faux',
  '>variable d = 2',
  '>tant que d * d est inferieur ou egal a n :',
  '>>si reste de n par d est egal a 0 :',
  '>>>rendre faux',
  '>>changer d par d + 1',
  '>rendre vrai',
  '',
];

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;

function lancerC(source: string): { code: number | null; sortie: string; erreur: string } {
  const r = compiler(source);
  expect(r.diagnostics.filter((d) => d.gravite === 'erreur').map((d) => d.message)).toEqual([]);
  expect(verifierPourC(r.application!, 'parallele.humalis')).toEqual([]);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-parallele-c-'));
  try {
    for (const [chemin, contenu] of genererProgrammeC(r.application!, { nom: 'parallele', source: 'parallele.humalis' })) {
      writeFileSync(join(dossier, chemin), contenu);
    }
    const liens = bibliothequesC(r.application!).map((b) => `-l${b}`);
    const cc = spawnSync(compilateurC, ['-O1', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_COMPTER', '-o', 'programme', 'programme.c', 'humalis.c', ...liens], { cwd: dossier, encoding: 'utf8' });
    expect(cc.stderr).toBe('');
    expect(cc.status).toBe(0);
    const fini = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8' });
    expect(fini.stderr).not.toContain('objets non libérés');
    return { code: fini.status, sortie: fini.stdout, erreur: fini.stderr };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

describe('le calcul sur plusieurs cœurs (« en parallele »)', () => {
  it('Node : même résultat et même ordre qu’en séquentiel pour petite et grande liste (worker_threads)', () => {
    const source = programme(
      ...EST_PREMIER,
      'programme :',
      '>variable petit = [1, 2, 3, 4, 5]',
      '>afficher transformer petit avec (n donne n * n) en parallele',
      '>variable grand = []',
      '>pour chaque i de 1 a 1500 :',
      '>>ajouter i a grand',
      '>variable carres_seq = transformer grand avec (n donne n * n)',
      '>variable carres_par = transformer grand avec (n donne n * n) en parallele',
      '>variable meme_carres = en json de carres_par est egal a en json de carres_seq',
      '>afficher meme_carres',
      '>variable premiers_seq = filtrer grand avec est_premier',
      '>variable premiers_par = filtrer grand avec est_premier en parallele',
      '>variable meme_premiers = en json de premiers_par est egal a en json de premiers_seq',
      '>afficher meme_premiers',
      '>afficher nombre de premiers_par',
      '>variable decalage = 10',
      '>variable decales = transformer grand avec (n donne n + decalage) en parallele',
      '>afficher element 1 de decales',
      '>afficher element 1500 de decales',
    );
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const mjs = genererProgramme(r.application!, { nom: 'parallele', source: 'parallele.humalis' }).get('programme.mjs')!;
    expect(mjs).toContain('node:worker_threads');
    expect(mjs).toContain('transformerParalleleHumalis');
    expect(mjs).toContain('filtrerParalleleHumalis');
    expect(lancer(source).sortie).toBe('[ 1, 4, 9, 16, 25 ]\nvrai\nvrai\n239\n11\n1510\n');
  }, 30_000);

  it.skipIf(!ccPresent)('C : même résultat et même ordre que Node avec pthread (et exemples/parallele.humalis)', () => {
    const source = readFileSync(new URL('../exemples/parallele.humalis', import.meta.url), 'utf8');
    const r = compiler(source);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(r.application!, { nom: 'parallele', source: 'parallele.humalis' });
    expect(fichiers.get('programme.c')).toContain('h_transformer_parallele(');
    expect(fichiers.get('programme.c')).toContain('h_filtrer_parallele(');
    const parNode = lancer(source);
    const parC = lancerC(source);
    expect(parC.code).toBe(0);
    expect(parC.sortie).toBe(parNode.sortie);
  }, 30_000);
});

describe('« en parallele » — les refus du compilateur', () => {
  it('refuse une fonction qui change une variable partagée', () => {
    const source = programme(
      'variable compteur = 0 avec partagee',
      '',
      'fonction compter avec n (nombre) rend nombre :',
      '>changer compteur par compteur + 1',
      '>rendre n * 2',
      '',
      'page "accueil" :',
      '>variable nombres = [1, 2, 3]',
      '>bouton "Calculer"',
      '>quand l\'utilisateur clique sur "Calculer" :',
      '>>variable res = transformer nombres avec compter en parallele',
      '>>afficher "{nombre de res}"',
    );
    const errs = erreursDe(source);
    expect(errs.some((m) => m.includes('en parallele') && m.includes('variable partagée'))).toBe(true);
  });

  it('refuse une fonction qui affiche', () => {
    const source = programme(
      'fonction bruyante avec n (nombre) rend nombre :',
      '>afficher n',
      '>rendre n * 2',
      '',
      'programme :',
      '>lancer tache bruyante(1) dans t',
      '>attendre t',
      '>variable res = transformer [1, 2, 3] avec bruyante en parallele',
      '>afficher res',
    );
    const errs = erreursDe(source);
    expect(errs.some((m) => m.includes('en parallele') && m.includes('affiche'))).toBe(true);
  });

  it('refuse une fonction qui envoie dans un canal ou une requête', () => {
    const sourceCanal = programme(
      'fonction emettre avec n (nombre) rend nombre :',
      '>variable m = canal',
      '>envoyer n dans m',
      '>rendre n',
      '',
      'programme :',
      '>variable res = transformer [1, 2] avec emettre en parallele',
      '>afficher res',
    );
    const errsCanal = erreursDe(sourceCanal);
    expect(errsCanal.some((m) => m.includes('en parallele') && m.includes('envoie'))).toBe(true);

    const sourceRequete = programme(
      'fonction appeler avec n (nombre) rend nombre :',
      '>variable rep = rien',
      '>envoyer requete vers "https://exemple.test/calcul" dans rep',
      '>rendre n',
      '',
      'programme :',
      '>variable res = transformer [1, 2] avec appeler en parallele',
      '>afficher res',
    );
    const errsRequete = erreursDe(sourceRequete);
    expect(errsRequete.some((m) => m.includes('en parallele') && m.includes('envoie'))).toBe(true);
  });

  it('refuse une fonction qui attend', () => {
    const source = programme(
      'fonction lente avec n (nombre) rend nombre :',
      '>attendre 1 milliseconde',
      '>rendre n * 2',
      '',
      'programme :',
      '>variable res = transformer [1, 2] avec lente en parallele',
      '>afficher res',
    );
    const errs = erreursDe(source);
    expect(errs.some((m) => m.includes('en parallele') && m.includes('attend'))).toBe(true);
  });

  it('refuse aussi quand une fonction impure est appelée indirectement (ou depuis une fonction anonyme)', () => {
    const source = programme(
      'fonction bruyante avec n (nombre) rend nombre :',
      '>afficher n',
      '>rendre n',
      '',
      'programme :',
      '>lancer tache bruyante(1) dans t',
      '>attendre t',
      '>variable res = transformer [1, 2] avec (n donne bruyante(n)) en parallele',
      '>afficher res',
    );
    const errs = erreursDe(source);
    expect(errs.some((m) => m.includes('en parallele') && m.includes('affiche'))).toBe(true);
  });
});

describe('« en parallele » sur web, Swift, Kotlin et C#', () => {
  const appParallele = programme(
    ...EST_PREMIER,
    'page "calcul" :',
    '>variable total = 0',
    '>titre "Calcul parallèle"',
    '>texte "{total}"',
    '>bouton "Lancer"',
    '>quand l\'utilisateur clique sur "Lancer" :',
    '>>variable nombres = []',
    '>>pour chaque i de 1 a 200 :',
    '>>>ajouter i a nombres',
    '>>variable carres = transformer nombres avec (n donne n * n) en parallele',
    '>>variable grands = filtrer nombres avec est_premier en parallele',
    '>>changer total par nombre de grands + element 1 de carres',
  );

  it('Web : exécute en séquentiel avec un avertissement du compilateur', () => {
    const r = compiler(appParallele);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const diags = verifierPourLeWeb(r.application!);
    expect(diags.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const avertissements = diags.filter((d) => d.gravite === 'avertissement');
    expect(avertissements.length).toBeGreaterThan(0);
    expect(avertissements[0]!.message).toContain('en parallele');
    expect(avertissements[0]!.message).toContain('séquentiel');
    const fichiers = genererProjetWeb(r.application!, { nom: 'calcul', adresse: 'http://localhost', source: 'calcul.humalis' });
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('/Calcul.tsx'))?.[1] ?? '';
    expect(page).toContain('transformerHumalis(');
    expect(page).toContain('filtrerHumalis(');
  });

  it('Swift : utilise DispatchQueue.concurrentPerform', () => {
    const r = compiler(appParallele);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetApple(r.application!, { nom: 'Calcul', source: 'calcul.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const valeurs = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.swift'))?.[1] ?? '';
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('/CalculPage.swift') || k.endsWith('/PageCalcul.swift'))?.[1] ?? '';
    expect(valeurs).toContain('DispatchQueue.concurrentPerform');
    expect(valeurs).toContain('func transformerEnParalleleHumalis');
    expect(valeurs).toContain('func filtrerEnParalleleHumalis');
    expect(page).toContain('transformerEnParalleleHumalis(');
    expect(page).toContain('filtrerEnParalleleHumalis(');
  });

  it.skipIf(!swiftcPresent)('Swift : compile en Swift 6 et garde exactement le même ordre', () => {
    const r = compiler(appParallele);
    const { fichiers } = genererProjetApple(r.application!, { nom: 'Calcul', source: 'calcul.humalis' });
    const valeurs = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.swift'))?.[1] ?? '';
    const fonctions = [...fichiers.entries()].find(([k]) => k.endsWith('/Fonctions.swift'))?.[1] ?? '';
    const debut = valeurs.indexOf('// ─── Le calcul en parallèle');
    const fin = valeurs.indexOf('// ─── Fin du calcul en parallèle');
    expect(debut).toBeGreaterThan(-1);
    expect(fin).toBeGreaterThan(debut);
    const extrait = valeurs.slice(debut, fin);
    const corpsFonctions = fonctions.replace(/^import SwiftUI\s*$/m, '');
    const mainSwift = `import Foundation
func resteHumalis(_ a: Double, _ b: Double) -> Double { b == 0 ? 0 : a.truncatingRemainder(dividingBy: b) }
func resteHumalisEssai(_ a: Double, _ b: Double) throws -> Double { b == 0 ? 0 : a.truncatingRemainder(dividingBy: b) }
${extrait}
${corpsFonctions}
let nombres = (1...200).map(Double.init)
let carres = try transformerEnParalleleHumalis(nombres) { n in n * n }
let premiers = try filtrerEnParalleleHumalis(nombres) { n in try estPremier(n: n) }
print("\\(Int(carres.first!)),\\(Int(carres.last!)),\\(premiers.count),\\(Int(premiers.first!)),\\(Int(premiers.last!))")
`;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-par-swift-'));
    try {
      const fichier = join(dossier, 'main.swift');
      const binaire = join(dossier, 'essai');
      writeFileSync(fichier, mainSwift);
      const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', fichier, '-o', binaire], { encoding: 'utf8' });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const exec = spawnSync(binaire, [], { encoding: 'utf8' });
      expect(exec.status).toBe(0);
      expect(exec.stdout.trim()).toBe('1,40000,46,2,199');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('Kotlin : utilise parallelStream()', () => {
    const r = compiler(appParallele);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetAndroid(r.application!, { nom: 'Calcul', source: 'calcul.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const biblio = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.kt'))?.[1] ?? '';
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('/PageCalcul.kt'))?.[1] ?? '';
    expect(biblio).toContain('parallelStream()');
    expect(page).toContain('transformerEnParalleleHumalis(');
    expect(page).toContain('filtrerEnParalleleHumalis(');
  });

  it('C# : utilise Parallel.For', () => {
    const r = compiler(appParallele);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetWindows(r.application!, { nom: 'Calcul', source: 'calcul.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const valeurs = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.cs'))?.[1] ?? '';
    const page = [...fichiers.entries()].find(([k]) => k.startsWith('Pages/') && k.endsWith('.cs'))?.[1] ?? '';
    expect(valeurs).toContain('Parallel.For(');
    expect(page).toContain('V.TransformerEnParallele(');
    expect(page).toContain('V.FiltrerEnParallele(');
  });
});
