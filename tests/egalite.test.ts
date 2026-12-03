import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgrammeC, verifierPourC, bibliothequesC } from '../src/cibles/c/projet.js';
import { genererProjetStatique } from '../src/cibles/statique/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetWeb } from '../src/cibles/web/projet.js';
import { egalHumalis } from '../src/cibles/serveur/valeurs-serveur.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { programme, lancer } from './methodes-roles/aide.js';

const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;

const SORTIE_EGALITE = [
  'vrai', 'faux', 'faux', 'vrai', 'faux',
  'vrai',
  'vrai', 'faux', 'vrai',
  'vrai', 'faux', 'faux', 'faux',
  'vrai', 'faux', 'faux',
  'vrai', 'faux',
  'vrai', 'vrai',
  'selon ok',
  '',
].join('\n');

const APP_EGALITE = programme(
  'type point :',
  '>x : nombre',
  '>y : nombre',
  '',
  'fonction meme_liste avec gauche (liste de nombres) et droite (liste de nombres) rend booleen :',
  '>rendre gauche est egal a droite',
  '',
  'fonction meme_matrice avec gauche (liste de liste de nombres) et droite (liste de liste de nombres) rend booleen :',
  '>rendre gauche est egal a droite',
  '',
  'fonction meme_point avec gauche (point) et droite (point) rend booleen :',
  '>rendre gauche est egal a droite',
  '',
  'page "egalite" :',
  '>variable l1 = [1, 2]',
  '>variable l2 = [1, 2]',
  '>variable p1 = point avec x 3 et y 4',
  '>variable p2 = point avec x 3 et y 4',
  '>calcul ok_l = l1 est egal a l2',
  '>calcul diff_l = l1 est different de [2, 1]',
  '>calcul ok_p = p1 est egal a p2',
  '>texte "{ok_l} {diff_l} {ok_p}"',
);

describe('égalité par valeur (listes, dictionnaires, fiches)', () => {
  const exemple = readFileSync(new URL('../exemples/egalite.humalis', import.meta.url), 'utf8');

  it('Programme (Node) : compare listes, listes imbriquées, dictionnaires et fiches par contenu', () => {
    const r = lancer(exemple);
    expect(r.code).toBe(0);
    expect(r.sortie).toBe(SORTIE_EGALITE);
  }, 20_000);

  it.skipIf(!ccPresent)('C : compare listes, listes imbriquées, dictionnaires et fiches exactement comme Node', () => {
    const r = compiler(exemple);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    expect(verifierPourC(r.application!, 'egalite.humalis')).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-egalite-c-'));
    try {
      for (const [chemin, contenu] of genererProgrammeC(r.application!, { nom: 'egalite', source: 'egalite.humalis' })) {
        writeFileSync(join(dossier, chemin), contenu);
      }
      const liens = bibliothequesC(r.application!).map((b) => `-l${b}`);
      const cc = spawnSync(compilateurC, ['-O1', '-std=c11', '-pthread', '-Wall', '-Wextra', '-DH_COMPTER', '-o', 'programme', 'programme.c', 'humalis.c', ...liens], { cwd: dossier, encoding: 'utf8' });
      expect(cc.stderr).toBe('');
      expect(cc.status).toBe(0);
      const fini = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8' });
      expect(fini.status).toBe(0);
      expect(fini.stderr).not.toContain('objets non libérés');
      expect(fini.stdout).toBe(SORTIE_EGALITE);
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 30_000);

  it('Statique : compare par contenu à la compilation (HTML initial) et dans le script', () => {
    const r = compiler(APP_EGALITE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetStatique(r.application!, { nom: 'egalite', adresse: 'http://localhost', source: 'egalite.humalis' });
    const html = [...fichiers.entries()].find(([k]) => k.endsWith('.html'))?.[1] ?? '';
    const js = [...fichiers.entries()].filter(([k]) => k.endsWith('.js')).map(([, v]) => v).join('\n');
    expect(html).toContain('vrai vrai vrai');
    expect(js).toContain('egauxHumalis(');
    expect(js).toContain('function egauxHumalis(');
  });

  it('Moteur : compare par contenu dans le script et fournit egauxHumalis', () => {
    const r = compiler(APP_EGALITE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetMoteur(r.application!, { nom: 'egalite', adresse: 'http://localhost', source: 'egalite.humalis' });
    const tout = [...fichiers.values()].join('\n');
    expect(tout).toContain('egauxHumalis(');
    expect(tout).toContain('function egauxHumalis(');
  });

  it('Web (React/TS) : importe et emploie egauxHumalis pour listes et fiches', () => {
    const r = compiler(APP_EGALITE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetWeb(r.application!, { nom: 'egalite', adresse: 'http://localhost', source: 'egalite.humalis' });
    const page = [...fichiers.entries()].find(([k]) => k.endsWith('/Egalite.tsx'))?.[1] ?? '';
    const fonctions = [...fichiers.entries()].find(([k]) => k.endsWith('/fonctions.ts'))?.[1] ?? '';
    const outils = [...fichiers.entries()].find(([k]) => k.endsWith('/outils.ts'))?.[1] ?? '';
    expect(page).toContain('egauxHumalis(');
    expect(fonctions).toContain('egauxHumalis(');
    expect(outils).toContain('export function egauxHumalis(');
  });

  it('Serveur : egalHumalis compare listes, dictionnaires et fiches par contenu sans toucher aux octets', () => {
    expect(egalHumalis([1, 2], [1, 2])).toBe(true);
    expect(egalHumalis([1, 2], [2, 1])).toBe(false);
    expect(egalHumalis([[1, 2], [3]], [[1, 2], [3]])).toBe(true);
    expect(egalHumalis([[1, 2], [3]], [[1, 2], [4]])).toBe(false);
    expect(egalHumalis({ a: 1, b: [2, 3] }, { b: [2, 3], a: 1 })).toBe(true);
    expect(egalHumalis({ a: 1, b: [2, 3] }, { a: 1 })).toBe(false);
    expect(egalHumalis(42, '42')).toBe(true);
    // Ne pas toucher aux octets (Uint8Array).
    expect(egalHumalis(new Uint8Array([1, 2]), new Uint8Array([1, 2]))).toBe(false);
  });

  it.skipIf(!swiftcPresent)('Swift : compile et compare listes, listes imbriquées, dictionnaires et fiches par valeur', () => {
    const r = compiler(APP_EGALITE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetApple(r.application!, { nom: 'Egalite', source: 'egalite.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fonctions = [...fichiers.entries()].find(([k]) => k.endsWith('/Fonctions.swift'))?.[1] ?? '';
    const donnees = [...fichiers.entries()].find(([k]) => k.endsWith('/Donnees.swift'))?.[1] ?? '';
    const valeurs = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.swift'))?.[1] ?? '';
    const debutVal = valeurs.indexOf('protocol AffichableHumalis');
    const finVal = valeurs.indexOf('// ─── Listes et nombres');
    const nomStructPoint = donnees.match(/struct\s+(\w+)\s*:\s*FicheHumalis/)?.[1] ?? 'Fiche1';
    // ValeurHumalis connaît aussi les décimaux exacts et les octets : leur partie de la bibliothèque vient avec.
    const debutDec = valeurs.indexOf('// ─── Décimaux exacts et octets');
    const finDec = valeurs.indexOf('// ───', debutDec + 10);
    const mainSwift = `import Foundation
func formaterNombre(_ v: Double) -> String { String(v) }
func formaterNombre(_ v: Int) -> String { String(v) }
enum ErreurHumalis: Error { case refus(String) }
${valeurs.slice(debutVal, finVal)}
${valeurs.slice(debutDec, finDec === -1 ? undefined : finDec)}
${donnees.replace(/^import Foundation\s*$/m, '')}
${fonctions.replace(/^import SwiftUI\s*$/m, '').replace(/@MainActor /g, '')}
let ok1 = memeListe(gauche: [1, 2], droite: [1, 2])
let ok2 = !memeListe(gauche: [1, 2], droite: [2, 1])
let ok3 = memeMatrice(gauche: [[1, 2], [3, 4]], droite: [[1, 2], [3, 4]])
let ok4 = !memeMatrice(gauche: [[1, 2], [3, 4]], droite: [[1, 2], [3, 5]])
let ok5 = memePoint(gauche: ${nomStructPoint}(x: 3, y: 4), droite: ${nomStructPoint}(x: 3, y: 4))
let ok6 = !memePoint(gauche: ${nomStructPoint}(x: 3, y: 4), droite: ${nomStructPoint}(x: 3, y: 5))
let d1 = ValeurHumalis.fiche(["a": .nombre(1), "b": .liste([.nombre(10), .nombre(20)])])
let d2 = ValeurHumalis.fiche(["b": .liste([.nombre(10), .nombre(20)]), "a": .nombre(1)])
let ok7 = (d1 == d2)
let ok8 = (ValeurHumalis([1.0, 2.0]) == ValeurHumalis.liste([.nombre(1), .nombre(2)]))
let ok9 = (ValeurHumalis([] as [Double]) != ValeurHumalis.texte("bonjour"))
print([ok1, ok2, ok3, ok4, ok5, ok6, ok7, ok8, ok9].map { $0 ? "1" : "0" }.joined(separator: ","))
`;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-egalite-swift-'));
    try {
      const fichier = join(dossier, 'main.swift');
      const binaire = join(dossier, 'essai');
      writeFileSync(fichier, mainSwift);
      const comp = spawnSync('swiftc', ['-swift-version', '6', '-O', fichier, '-o', binaire], { encoding: 'utf8' });
      expect(comp.stderr).toBe('');
      expect(comp.status).toBe(0);
      const exec = spawnSync(binaire, [], { encoding: 'utf8' });
      expect(exec.status).toBe(0);
      expect(exec.stdout.trim()).toBe('1,1,1,1,1,1,1,1,1');
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 60_000);

  it('Kotlin : egal() compare récursivement les List et les Map par contenu', () => {
    const r = compiler(APP_EGALITE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetAndroid(r.application!, { nom: 'Egalite', source: 'egalite.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const valeurs = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.kt'))?.[1] ?? '';
    expect(valeurs).toContain('a is List<*> && b is List<*>');
    expect(valeurs).toContain('a is Map<*, *> && b is Map<*, *>');
  });

  it('C# : V.Egal() compare récursivement les Liste et les Fiche par contenu (pas par référence)', () => {
    const r = compiler(APP_EGALITE);
    expect(r.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProjetWindows(r.application!, { nom: 'Egalite', source: 'egalite.humalis' });
    expect(diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const valeurs = [...fichiers.entries()].find(([k]) => k.endsWith('/Valeurs.cs'))?.[1] ?? '';
    expect(valeurs).toContain('a is Liste la && b is Liste lb');
    expect(valeurs).toContain('a is Fiche fa && b is Fiche fb');
  });
});
