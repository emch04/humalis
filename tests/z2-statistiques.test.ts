import { describe, it, expect } from 'vitest';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { genererProgrammeGodot } from '../src/cibles/godot/gdscript.js';
import { programme } from './analyse/aide.js';

// Zone 2 (Z2.7) — Statistiques avancées :
// variance de, ecart type echantillon de, quantile q de, correlation de … et …,
// covariance de … et …, regression lineaire de … et …, test de student de … et ….
// Essais comparés à NumPy et SciPy, cohérence avec « ecart type de » et la zone 3,
// unités de mesure (§ 6.7) et parité caractère pour caractère sur les 6 cibles.

const pythonBin = process.env.HUMALIS_PYTHON || 'python3';
const compilateurC = process.env.CC || 'cc';
const ccPresent = spawnSync(compilateurC, ['--version'], { encoding: 'utf8' }).status === 0;
const swiftcPresent = spawnSync('swiftc', ['--version'], { encoding: 'utf8' }).status === 0;
const surMac = process.platform === 'darwin';
const dotnetBin = process.env.HUMALIS_DOTNET || 'dotnet';
const dotnetPresent = spawnSync(dotnetBin, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)) ?? false;
const godotBin = process.env.HUMALIS_GODOT;
const godotPresent = !!godotBin && existsSync(godotBin);
const numpyScipyPresent = spawnSync(pythonBin, ['-c', 'import numpy, scipy.stats'], { encoding: 'utf8' }).status === 0;

function kotlinDuCacheGradle(): { compilateur: string; stdlib: string; json: string } | undefined {
  const racineGradle = join(process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle'), 'caches', 'modules-2', 'files-2.1');
  const trouver = (groupe: string, artefact: string, motif: RegExp): string | undefined => {
    const dossier = join(racineGradle, groupe, artefact);
    if (!existsSync(dossier)) return undefined;
    for (const version of readdirSync(dossier).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).reverse()) {
      for (const empreinte of readdirSync(join(dossier, version))) {
        const jar = readdirSync(join(dossier, version, empreinte)).find((nom) => motif.test(nom));
        if (jar) return join(dossier, version, empreinte, jar);
      }
    }
    return undefined;
  };
  const compilateur = trouver('org.jetbrains.kotlin', 'kotlin-compiler-embeddable', /^kotlin-compiler-embeddable-[\d.]+\.jar$/);
  const version = compilateur?.match(/kotlin-compiler-embeddable-([\d.]+)\.jar$/)?.[1];
  if (!compilateur || !version) return undefined;
  const meme = (artefact: string) => {
    const dossier = join(racineGradle, 'org.jetbrains.kotlin', artefact, version);
    if (!existsSync(dossier)) return undefined;
    for (const empreinte of readdirSync(dossier)) {
      const jar = join(dossier, empreinte, `${artefact}-${version}.jar`);
      if (existsSync(jar)) return jar;
    }
    return undefined;
  };
  const autres = [
    meme('kotlin-stdlib'), meme('kotlin-script-runtime'), meme('kotlin-reflect'), meme('kotlin-daemon-embeddable'),
    trouver('org.jetbrains.intellij.deps', 'trove4j', /\.jar$/),
    trouver('org.jetbrains.kotlinx', 'kotlinx-coroutines-core-jvm', /\.jar$/),
    trouver('org.jetbrains', 'annotations', /^annotations-13\.0\.jar$/),
  ];
  const json = trouver('org.json', 'json', /^json-.*\.jar$/);
  if (autres.some((jar) => !jar) || !json || spawnSync('java', ['-version']).status !== 0) return undefined;
  return { compilateur: [compilateur, ...autres].join(delimiter), stdlib: autres[0]!, json };
}
const kotlinCache = kotlinDuCacheGradle();

const asanDisponible = ccPresent && (() => {
  const d = mkdtempSync(join(tmpdir(), 'humalis-z27-asan-'));
  try {
    writeFileSync(join(d, 't.c'), 'int main(void) { return 0; }\n');
    return spawnSync(compilateurC, ['-fsanitize=address,undefined', '-o', join(d, 't'), join(d, 't.c')], { encoding: 'utf8' }).status === 0;
  } finally {
    rmSync(d, { recursive: true, force: true });
  }
})();

const SOURCE_PARITE = programme(
  'programme :',
  '>variable xs = [1, 2, 3, 4, 5]',
  '>variable ys = [2,1, 3,9, 6,2, 7,8, 10,1]',
  '>variable zs = [10, 2, 8, 4, 6, 12, 14, 1]',
  '>afficher "VAR1={en json de (variance de xs)}"',
  '>afficher "VAR2={en json de (variance de ys)}"',
  '>afficher "VAR_UN={en json de (variance de [42])}"',
  '>afficher "STD_ECH1={en json de (ecart type echantillon de xs)}"',
  '>afficher "STD_ECH2={en json de (ecart type echantillon de ys)}"',
  '>afficher "Q0={en json de (quantile 0 de zs)}"',
  '>afficher "Q25={en json de (quantile 0,25 de zs)}"',
  '>afficher "Q50={en json de (quantile 0,5 de zs)}"',
  '>afficher "Q75={en json de (quantile 0,75 de zs)}"',
  '>afficher "Q95={en json de (quantile 0,95 de xs)}"',
  '>afficher "Q100={en json de (quantile 1 de zs)}"',
  '>afficher "COV1={en json de (covariance de xs et ys)}"',
  '>afficher "CORR1={en json de (correlation de xs et ys)}"',
  '>afficher "CORR_NEG={en json de (correlation de [1, 2, 3, 4] et [8, 6, 4, 2])}"',
  '>variable reg1 = regression lineaire de xs et ys',
  '>afficher "REG1={en json de reg1}"',
  '>variable reg_exact = regression lineaire de [0, 1, 2, 3] et [5, 7, 9, 11]',
  '>afficher "REG_EX={en json de reg_exact}"',
  '>variable st1 = test de student de [12, 14, 15, 13] et [10, 11, 9, 12]',
  '>afficher "ST1={en json de st1}"',
  '>variable st2 = test de student de [1, 2, 3, 4, 5, 6] et [1, 2, 3, 4, 5, 6]',
  '>afficher "ST2={en json de st2}"',
  '>variable st3 = test de student de [10, 12, 11, 13, 14, 12, 15] et [20, 22, 19, 21, 23, 18, 24, 25]',
  '>afficher "ST3={en json de st3}"',
  // Erreurs en français
  '>essayer :',
  '>>afficher variance de []',
  '>si erreur :',
  '>>afficher "ERR_VAR_VIDE={raison}"',
  '>essayer :',
  '>>afficher ecart type echantillon de [5]',
  '>si erreur :',
  '>>afficher "ERR_STD_UN={raison}"',
  '>essayer :',
  '>>afficher quantile 1,5 de xs',
  '>si erreur :',
  '>>afficher "ERR_Q_BORNE={raison}"',
  '>essayer :',
  '>>afficher quantile 0,5 de []',
  '>si erreur :',
  '>>afficher "ERR_Q_VIDE={raison}"',
  '>essayer :',
  '>>afficher correlation de [1, 2, 3] et [1, 2]',
  '>si erreur :',
  '>>afficher "ERR_CORR_DIM={raison}"',
  '>essayer :',
  '>>afficher correlation de [5, 5, 5] et [1, 2, 3]',
  '>si erreur :',
  '>>afficher "ERR_CORR_CONST={raison}"',
  '>essayer :',
  '>>afficher covariance de [1] et [2]',
  '>si erreur :',
  '>>afficher "ERR_COV_UN={raison}"',
  '>essayer :',
  '>>afficher regression lineaire de [3, 3, 3] et [1, 2, 3]',
  '>si erreur :',
  '>>afficher "ERR_REG_CONST={raison}"',
  '>essayer :',
  '>>afficher test de student de [1] et [2, 3]',
  '>si erreur :',
  '>>afficher "ERR_ST_UN={raison}"',
  '>essayer :',
  '>>afficher test de student de [5, 5, 5] et [5, 5, 5]',
  '>si erreur :',
  '>>afficher "ERR_ST_CONST={raison}"',
);

function executerNode(source: string): string {
  const res = compiler(source);
  expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
  const fichiers = genererProgramme(res.application!, { nom: 'z27', source: 'z27.humalis' });
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-z27-node-'));
  try {
    for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, chemin), contenu);
    return execFileSync(process.execPath, [join(dossier, 'programme.mjs')], { encoding: 'utf8', timeout: 30_000 }).trim();
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function normaliserSortie(sortie: string): string {
  return sortie.split('\n').map((ligne) => {
    const i = ligne.indexOf('=');
    if (i < 0) return ligne;
    const cle = ligne.slice(0, i);
    const val = ligne.slice(i + 1);
    if (cle.startsWith('ERR_')) return ligne;
    try {
      return `${cle}=${JSON.stringify(JSON.parse(val))}`;
    } catch {
      return ligne;
    }
  }).join('\n');
}

function parserSortie(sortie: string): Record<string, string> {
  const map: Record<string, string> = {};
  for (const ligne of sortie.split('\n')) {
    const i = ligne.indexOf('=');
    if (i > 0) map[ligne.slice(0, i)] = ligne.slice(i + 1);
  }
  return map;
}

describe('Z2.7 — grammaire, typage, unités de mesure et cohérence zone 3', () => {
  it('compile les 7 phrases (avec et sans accents) et suit les unités de mesure (§ 6.7)', () => {
    const source = programme(
      'programme :',
      '>variable distances = [10 metres, 20 metres, 30 metres]',
      '>variable durees = [2 secondes, 4 secondes, 6 secondes]',
      '>variable v = variance de distances',
      '>variable s = écart type échantillon de distances',
      '>variable q = quantile 0,5 de distances',
      '>variable c = corrélation de distances et durees',
      '>variable cv = covariance de distances et durees',
      '>variable d = régression linéaire de durees et distances',
      '>variable st = test de student de distances et [15 metres, 25 metres, 35 metres]',
      '>afficher "{v} | {s} | {q} | {c} | {cv} | {d.pente} | {d.ordonnee} | {d.r2} | {st.t} | {st.p}"',
    );
    const sortie = executerNode(source);
    // variance en m², écart-type et quantile en m, pente en m/s, ordonnée en m, corrélation sans unité.
    expect(sortie).toContain('m²');
    expect(sortie).toContain('m/s');
  });

  it('est cohérent avec « ecart type de » et « statistiques de » (zone 3)', () => {
    const source = programme(
      'type mesure :',
      '>valeur : nombre',
      'programme :',
      '>variable xs = [10, 2, 8, 4, 6, 12, 14, 1]',
      '>variable lignes (liste de mesure) = [fiche avec valeur 10, fiche avec valeur 2, fiche avec valeur 8, fiche avec valeur 4, fiche avec valeur 6, fiche avec valeur 12, fiche avec valeur 14, fiche avec valeur 1]',
      '>variable t = en tableau de lignes',
      '>variable stats = en liste de (statistiques de t)',
      '>variable s1 = element 1 de stats',
      '>afficher "ECART_CARRE={en json de ((ecart type de xs) * (ecart type de xs))}"',
      '>afficher "VAR={en json de (variance de xs)}"',
      '>afficher "Z3_Q25={en json de s1.premier_quartile}"',
      '>afficher "Z2_Q25={en json de (quantile 0,25 de xs)}"',
      '>afficher "Z3_MED={en json de s1.mediane}"',
      '>afficher "Z2_MED={en json de (quantile 0,5 de xs)}"',
      '>afficher "Z3_Q75={en json de s1.troisieme_quartile}"',
      '>afficher "Z2_Q75={en json de (quantile 0,75 de xs)}"',
    );
    const val = parserSortie(executerNode(source));
    expect(Math.abs(Number(val.VAR) - Number(val.ECART_CARRE))).toBeLessThan(1e-11);
    expect(Number(val.Z2_Q25)).toBeCloseTo(Number(val.Z3_Q25), 11);
    expect(Number(val.Z2_MED)).toBeCloseTo(Number(val.Z3_MED), 11);
    expect(Number(val.Z2_Q75)).toBeCloseTo(Number(val.Z3_Q75), 11);
  });

  it('refuse les mauvais types à la compilation avec la ligne', () => {
    const cas = [
      programme('programme :', '>afficher variance de ["a", "b"]'),
      programme('programme :', '>afficher ecart type echantillon de ["a", "b"]'),
      programme('programme :', '>afficher quantile "moitie" de [1, 2, 3]'),
      programme('programme :', '>afficher correlation de ["a", "b"] et [1, 2]'),
      programme('programme :', '>afficher covariance de [1, 2] et ["x", "y"]'),
      programme('programme :', '>afficher regression lineaire de ["a", "b"] et [1, 2]'),
      programme('programme :', '>afficher test de student de [1, 2] et ["x", "y"]'),
    ];
    for (const src of cas) {
      const res = compiler(src);
      const erreurs = res.diagnostics.filter((d) => d.gravite === 'erreur');
      expect(erreurs.length, src).toBeGreaterThan(0);
      expect(erreurs[0]!.ligne).toBe(2);
    }
  });
});

describe.skipIf(!numpyScipyPresent)('Z2.7 — justesse comparée à NumPy et SciPy (Node)', () => {
  it('résultats identiques à numpy (var, std ddof=1, quantile, cov, corrcoef) et scipy.stats (linregress, ttest_ind)', () => {
    const val = parserSortie(executerNode(SOURCE_PARITE));
    const scriptPy = `
import json, sys, numpy as np
from scipy import stats

val = json.loads(sys.stdin.read())
def j(k): return json.loads(val[k])

xs = np.array([1., 2., 3., 4., 5.])
ys = np.array([2.1, 3.9, 6.2, 7.8, 10.1])
zs = np.array([10., 2., 8., 4., 6., 12., 14., 1.])

assert abs(j("VAR1") - np.var(xs, ddof=0)) < 1e-11
assert abs(j("VAR2") - np.var(ys, ddof=0)) < 1e-11
assert j("VAR_UN") == 0
assert abs(j("STD_ECH1") - np.std(xs, ddof=1)) < 1e-11
assert abs(j("STD_ECH2") - np.std(ys, ddof=1)) < 1e-11
assert abs(j("Q0") - np.quantile(zs, 0.0)) < 1e-12
assert abs(j("Q25") - np.quantile(zs, 0.25)) < 1e-12
assert abs(j("Q50") - np.quantile(zs, 0.5)) < 1e-12
assert abs(j("Q75") - np.quantile(zs, 0.75)) < 1e-12
assert abs(j("Q95") - np.quantile(xs, 0.95)) < 1e-12
assert abs(j("Q100") - np.quantile(zs, 1.0)) < 1e-12
assert abs(j("COV1") - np.cov(xs, ys, ddof=1)[0, 1]) < 1e-11
assert abs(j("CORR1") - np.corrcoef(xs, ys)[0, 1]) < 1e-11
assert abs(j("CORR_NEG") - (-1.0)) < 1e-12

r1 = stats.linregress(xs, ys)
got1 = j("REG1")
assert abs(got1["pente"] - r1.slope) < 1e-11
assert abs(got1["ordonnee"] - r1.intercept) < 1e-11
assert abs(got1["r2"] - r1.rvalue ** 2) < 1e-11

got_ex = j("REG_EX")
assert got_ex["pente"] == 2 and got_ex["ordonnee"] == 5 and got_ex["r2"] == 1

for cle, a, b in [
    ("ST1", [12, 14, 15, 13], [10, 11, 9, 12]),
    ("ST2", [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6]),
    ("ST3", [10, 12, 11, 13, 14, 12, 15], [20, 22, 19, 21, 23, 18, 24, 25]),
]:
    res = stats.ttest_ind(a, b, equal_var=True)
    got = j(cle)
    assert abs(got["t"] - res.statistic) < 1e-10, (cle, got["t"], res.statistic)
    assert abs(got["p"] - res.pvalue) < 1e-10, (cle, got["p"], res.pvalue)

print("STATS_OK")
`;
    const py = spawnSync(pythonBin, ['-c', scriptPy], { input: JSON.stringify(val), encoding: 'utf8' });
    expect(py.stderr).toBe('');
    expect(py.status).toBe(0);
    expect(py.stdout.trim()).toBe('STATS_OK');

    expect(val.ERR_VAR_VIDE).toBe('« variance de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.');
    expect(val.ERR_STD_UN).toBe('« ecart type echantillon de » se calcule sur une liste qui a au moins deux nombres ; celle-ci en a 1.');
    expect(val.ERR_Q_BORNE).toContain('entre 0 et 1');
    expect(val.ERR_Q_VIDE).toBe('« quantile … de » se calcule sur une liste qui a au moins un nombre ; celle-ci est vide.');
    expect(val.ERR_CORR_DIM).toBe('« correlation de … et … » : les deux listes ont autant de nombres ; ici 3 et 2.');
    expect(val.ERR_CORR_CONST).toBe('« correlation de … et … » : une des listes est constante (sa variance est 0).');
    expect(val.ERR_COV_UN).toBe('« covariance de … et … » se calcule sur des listes d\'au moins deux nombres ; ici 1.');
    expect(val.ERR_REG_CONST).toBe('« regression lineaire de … et … » : tous les x sont identiques (impossible de tracer une droite).');
    expect(val.ERR_ST_UN).toBe('« test de student de … et … » se calcule sur deux listes d\'au moins deux nombres ; ici 1 et 2.');
    expect(val.ERR_ST_CONST).toBe('« test de student de … et … » : les deux listes sont constantes (variance nulle).');
  });
});

describe('Z2.7 — parité exacte caractère pour caractère sur toutes les cibles', () => {
  it.skipIf(!ccPresent)('cible C (-std=c11 -Wall -Wextra -pedantic, ASan/UBSan, H_COMPTER) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(SOURCE_PARITE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProgrammeC(res.application!, { nom: 'z27c', source: 'z27c.humalis' });
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z27-c-'));
    try {
      for (const [chemin, contenu] of fichiers) {
        const cible = join(dossier, chemin);
        mkdirSync(join(cible, '..'), { recursive: true });
        writeFileSync(cible, contenu);
      }
      const srcsMaths = [...fichiers.keys()].filter((f) => f.startsWith('maths/') && f.endsWith('.c')).sort();
      const sanitizers = asanDisponible ? ['-fsanitize=address,undefined', '-fno-omit-frame-pointer'] : [];
      const args = ['-O1', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-pedantic', '-DH_COMPTER', ...sanitizers, '-o', 'prog', 'programme.c', 'humalis.c', ...srcsMaths, '-lm'];
      const cc = spawnSync(compilateurC, args, { cwd: dossier, encoding: 'utf8' });
      expect(cc.stderr).toBe('');
      expect(cc.status).toBe(0);
      const exec = spawnSync(join(dossier, 'prog'), [], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, ASAN_OPTIONS: 'detect_leaks=0' } });
      expect(exec.status, exec.stderr).toBe(0);
      expect(exec.stderr).not.toContain('objets non libérés');
      expect(exec.stderr).not.toMatch(/AddressSanitizer|runtime error/);
      expect(normaliserSortie(exec.stdout.trim())).toBe(normaliserSortie(ref));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);

  it.skipIf(!swiftcPresent || !surMac)('cible Apple (Swift 6) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(programme('page "accueil" :', '>titre "Z27"', '>calcul v = variance de [1, 2, 3]', '>texte "{v}"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetApple(res.application!, { nom: 'Z27Swift', source: 'z27.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z27-swift-'));
    try {
      for (const [chemin, contenu] of fichiers) {
        if (/\/Humalis\/(Valeurs|Formats)\.swift$/.test(chemin)) writeFileSync(join(dossier, chemin.split('/').pop()!), contenu);
      }
      const mainSwift = `import Foundation
func j(_ d: Double) -> String { d == d.rounded() && abs(d) < 1e15 ? String(Int64(d)) : String(d) }
let xs: [Double] = [1, 2, 3, 4, 5]
let ys: [Double] = [2.1, 3.9, 6.2, 7.8, 10.1]
let zs: [Double] = [10, 2, 8, 4, 6, 12, 14, 1]
print("VAR1=" + j(varianceHumalis(xs)))
print("VAR2=" + j(varianceHumalis(ys)))
print("VAR_UN=" + j(varianceHumalis([42])))
print("STD_ECH1=" + j(ecartTypeEchantillonHumalis(xs)))
print("STD_ECH2=" + j(ecartTypeEchantillonHumalis(ys)))
print("Q0=" + j(quantileListeHumalis(0, zs)))
print("Q25=" + j(quantileListeHumalis(0.25, zs)))
print("Q50=" + j(quantileListeHumalis(0.5, zs)))
print("Q75=" + j(quantileListeHumalis(0.75, zs)))
print("Q95=" + j(quantileListeHumalis(0.95, xs)))
print("Q100=" + j(quantileListeHumalis(1, zs)))
print("COV1=" + j(covarianceHumalis(xs, ys)))
print("CORR1=" + j(correlationHumalis(xs, ys)))
print("CORR_NEG=" + j(correlationHumalis([1, 2, 3, 4], [8, 6, 4, 2])))
let reg1 = regressionLineaireHumalis(xs, ys)
print("REG1={\\"ordonnee\\":\\(j(reg1.ordonnee)),\\"pente\\":\\(j(reg1.pente)),\\"r2\\":\\(j(reg1.r2))}")
let regEx = regressionLineaireHumalis([0, 1, 2, 3], [5, 7, 9, 11])
print("REG_EX={\\"ordonnee\\":\\(j(regEx.ordonnee)),\\"pente\\":\\(j(regEx.pente)),\\"r2\\":\\(j(regEx.r2))}")
let st1 = testStudentHumalis([12, 14, 15, 13], [10, 11, 9, 12])
print("ST1={\\"p\\":\\(j(st1.p)),\\"t\\":\\(j(st1.t))}")
let st2 = testStudentHumalis([1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6])
print("ST2={\\"p\\":\\(j(st2.p)),\\"t\\":\\(j(st2.t))}")
let st3 = testStudentHumalis([10, 12, 11, 13, 14, 12, 15], [20, 22, 19, 21, 23, 18, 24, 25])
print("ST3={\\"p\\":\\(j(st3.p)),\\"t\\":\\(j(st3.t))}")
func err(_ cle: String, _ f: () throws -> Void) {
    do { try f(); print("\\(cle)=AUCUNE") } catch ErreurHumalis.refus(let m) { print("\\(cle)=\\(m)") } catch { print("\\(cle)=\\(error)") }
}
err("ERR_VAR_VIDE") { _ = try varianceHumalisEssai([]) }
err("ERR_STD_UN") { _ = try ecartTypeEchantillonHumalisEssai([5]) }
err("ERR_Q_BORNE") { _ = try quantileListeHumalisEssai(1.5, xs) }
err("ERR_Q_VIDE") { _ = try quantileListeHumalisEssai(0.5, []) }
err("ERR_CORR_DIM") { _ = try correlationHumalisEssai([1, 2, 3], [1, 2]) }
err("ERR_CORR_CONST") { _ = try correlationHumalisEssai([5, 5, 5], [1, 2, 3]) }
err("ERR_COV_UN") { _ = try covarianceHumalisEssai([1], [2]) }
err("ERR_REG_CONST") { _ = try regressionLineaireHumalisEssai([3, 3, 3], [1, 2, 3]) }
err("ERR_ST_UN") { _ = try testStudentHumalisEssai([1], [2, 3]) }
err("ERR_ST_CONST") { _ = try testStudentHumalisEssai([5, 5, 5], [5, 5, 5]) }
`;
      writeFileSync(join(dossier, 'main.swift'), mainSwift);
      const sw = spawnSync('swiftc', ['-swift-version', '6', '-O', 'Valeurs.swift', 'Formats.swift', 'main.swift', '-o', 'essai'], { cwd: dossier, encoding: 'utf8', timeout: 120_000 });
      expect(sw.stderr).toBe('');
      expect(sw.status).toBe(0);
      const exec = spawnSync(join(dossier, 'essai'), [], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      expect(normaliserSortie(exec.stdout.trim())).toBe(normaliserSortie(ref));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!kotlinCache)('cible Android (Kotlin compilé et exécuté sur JVM) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(programme('page "accueil" :', '>titre "Z27"', '>calcul v = variance de [1, 2, 3]', '>texte "{v}"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetAndroid(res.application!, { nom: 'Z27Kt', source: 'z27.humalis' }).fichiers;
    const lire = (fin: string) => [...fichiers.entries()].find(([k]) => k.endsWith(fin))![1];
    const paquet = lire('/Valeurs.kt').match(/^package (.+)$/m)![1]!;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z27-kt-'));
    try {
      for (const nom of ['Valeurs.kt', 'Formats.kt']) writeFileSync(join(dossier, nom), lire(`/${nom}`));
      const mainKt = `package ${paquet}
fun main() {
    val xs = listOf(1.0, 2.0, 3.0, 4.0, 5.0)
    val ys = listOf(2.1, 3.9, 6.2, 7.8, 10.1)
    val zs = listOf(10.0, 2.0, 8.0, 4.0, 6.0, 12.0, 14.0, 1.0)
    println("VAR1=" + enJsonHumalis(varianceHumalis(xs)))
    println("VAR2=" + enJsonHumalis(varianceHumalis(ys)))
    println("VAR_UN=" + enJsonHumalis(varianceHumalis(listOf(42.0))))
    println("STD_ECH1=" + enJsonHumalis(ecartTypeEchantillonHumalis(xs)))
    println("STD_ECH2=" + enJsonHumalis(ecartTypeEchantillonHumalis(ys)))
    println("Q0=" + enJsonHumalis(quantileListeHumalis(0.0, zs)))
    println("Q25=" + enJsonHumalis(quantileListeHumalis(0.25, zs)))
    println("Q50=" + enJsonHumalis(quantileListeHumalis(0.5, zs)))
    println("Q75=" + enJsonHumalis(quantileListeHumalis(0.75, zs)))
    println("Q95=" + enJsonHumalis(quantileListeHumalis(0.95, xs)))
    println("Q100=" + enJsonHumalis(quantileListeHumalis(1.0, zs)))
    println("COV1=" + enJsonHumalis(covarianceHumalis(xs, ys)))
    println("CORR1=" + enJsonHumalis(correlationHumalis(xs, ys)))
    println("CORR_NEG=" + enJsonHumalis(correlationHumalis(listOf(1.0, 2.0, 3.0, 4.0), listOf(8.0, 6.0, 4.0, 2.0))))
    println("REG1=" + enJsonHumalis(regressionLineaireHumalis(xs, ys)))
    println("REG_EX=" + enJsonHumalis(regressionLineaireHumalis(listOf(0.0, 1.0, 2.0, 3.0), listOf(5.0, 7.0, 9.0, 11.0))))
    println("ST1=" + enJsonHumalis(testStudentHumalis(listOf(12.0, 14.0, 15.0, 13.0), listOf(10.0, 11.0, 9.0, 12.0))))
    println("ST2=" + enJsonHumalis(testStudentHumalis(listOf(1.0, 2.0, 3.0, 4.0, 5.0, 6.0), listOf(1.0, 2.0, 3.0, 4.0, 5.0, 6.0))))
    println("ST3=" + enJsonHumalis(testStudentHumalis(listOf(10.0, 12.0, 11.0, 13.0, 14.0, 12.0, 15.0), listOf(20.0, 22.0, 19.0, 21.0, 23.0, 18.0, 24.0, 25.0))))
    fun err(cle: String, bloc: () -> Unit) {
        try { bloc(); println("\$cle=AUCUNE") } catch (e: Exception) { println("\$cle=" + (e.message ?: e.toString())) }
    }
    err("ERR_VAR_VIDE") { varianceHumalis(emptyList<Double>()) }
    err("ERR_STD_UN") { ecartTypeEchantillonHumalis(listOf(5.0)) }
    err("ERR_Q_BORNE") { quantileListeHumalis(1.5, xs) }
    err("ERR_Q_VIDE") { quantileListeHumalis(0.5, emptyList<Double>()) }
    err("ERR_CORR_DIM") { correlationHumalis(listOf(1.0, 2.0, 3.0), listOf(1.0, 2.0)) }
    err("ERR_CORR_CONST") { correlationHumalis(listOf(5.0, 5.0, 5.0), listOf(1.0, 2.0, 3.0)) }
    err("ERR_COV_UN") { covarianceHumalis(listOf(1.0), listOf(2.0)) }
    err("ERR_REG_CONST") { regressionLineaireHumalis(listOf(3.0, 3.0, 3.0), listOf(1.0, 2.0, 3.0)) }
    err("ERR_ST_UN") { testStudentHumalis(listOf(1.0), listOf(2.0, 3.0)) }
    err("ERR_ST_CONST") { testStudentHumalis(listOf(5.0, 5.0, 5.0), listOf(5.0, 5.0, 5.0)) }
}
`;
      writeFileSync(join(dossier, 'Essai.kt'), mainKt);
      const cpComp = [kotlinCache!.stdlib, kotlinCache!.json].join(delimiter);
      const comp = spawnSync('java', ['-cp', kotlinCache!.compilateur, 'org.jetbrains.kotlin.cli.jvm.K2JVMCompiler', '-no-stdlib', '-no-reflect', '-cp', cpComp, '-d', 'essai.jar', 'Valeurs.kt', 'Formats.kt', 'Essai.kt'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env: { ...process.env, TMPDIR: dossier } });
      expect(comp.status, comp.stderr).toBe(0);
      const exec = spawnSync('java', ['-cp', [join(dossier, 'essai.jar'), kotlinCache!.stdlib, kotlinCache!.json].join(delimiter), `${paquet}.EssaiKt`], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      expect(normaliserSortie(exec.stdout.trim())).toBe(normaliserSortie(ref));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!dotnetPresent)('cible Windows (C# compilé et exécuté avec dotnet) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(programme('page "accueil" :', '>titre "Z27"', '>calcul v = variance de [1, 2, 3]', '>texte "{v}"'));
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const fichiers = genererProjetWindows(res.application!, { nom: 'Z27Cs', source: 'z27.humalis' }).fichiers;
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z27-cs-'));
    try {
      writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
      writeFileSync(join(dossier, 'Valeurs.cs'), fichiers.get('Humalis/Valeurs.cs')!);
      writeFileSync(join(dossier, 'Langues.cs'), 'namespace Humalis;\npublic static class Langues { public static System.Globalization.CultureInfo Culture => V.Fr; public static string Actuelle => "fr"; }\n');
      const mainCs = `using System;
using Humalis;
static Liste L(params object?[] xs) => new(xs);
var xs = L(1.0, 2.0, 3.0, 4.0, 5.0);
var ys = L(2.1, 3.9, 6.2, 7.8, 10.1);
var zs = L(10.0, 2.0, 8.0, 4.0, 6.0, 12.0, 14.0, 1.0);
Console.WriteLine("VAR1=" + V.EcrireJson(V.Variance(xs)));
Console.WriteLine("VAR2=" + V.EcrireJson(V.Variance(ys)));
Console.WriteLine("VAR_UN=" + V.EcrireJson(V.Variance(L(42.0))));
Console.WriteLine("STD_ECH1=" + V.EcrireJson(V.EcartTypeEchantillon(xs)));
Console.WriteLine("STD_ECH2=" + V.EcrireJson(V.EcartTypeEchantillon(ys)));
Console.WriteLine("Q0=" + V.EcrireJson(V.Quantile(0.0, zs)));
Console.WriteLine("Q25=" + V.EcrireJson(V.Quantile(0.25, zs)));
Console.WriteLine("Q50=" + V.EcrireJson(V.Quantile(0.5, zs)));
Console.WriteLine("Q75=" + V.EcrireJson(V.Quantile(0.75, zs)));
Console.WriteLine("Q95=" + V.EcrireJson(V.Quantile(0.95, xs)));
Console.WriteLine("Q100=" + V.EcrireJson(V.Quantile(1.0, zs)));
Console.WriteLine("COV1=" + V.EcrireJson(V.Covariance(xs, ys)));
Console.WriteLine("CORR1=" + V.EcrireJson(V.Correlation(xs, ys)));
Console.WriteLine("CORR_NEG=" + V.EcrireJson(V.Correlation(L(1.0, 2.0, 3.0, 4.0), L(8.0, 6.0, 4.0, 2.0))));
Console.WriteLine("REG1=" + V.EcrireJson(V.RegressionLineaire(xs, ys)));
Console.WriteLine("REG_EX=" + V.EcrireJson(V.RegressionLineaire(L(0.0, 1.0, 2.0, 3.0), L(5.0, 7.0, 9.0, 11.0))));
Console.WriteLine("ST1=" + V.EcrireJson(V.TestStudent(L(12.0, 14.0, 15.0, 13.0), L(10.0, 11.0, 9.0, 12.0))));
Console.WriteLine("ST2=" + V.EcrireJson(V.TestStudent(L(1.0, 2.0, 3.0, 4.0, 5.0, 6.0), L(1.0, 2.0, 3.0, 4.0, 5.0, 6.0))));
Console.WriteLine("ST3=" + V.EcrireJson(V.TestStudent(L(10.0, 12.0, 11.0, 13.0, 14.0, 12.0, 15.0), L(20.0, 22.0, 19.0, 21.0, 23.0, 18.0, 24.0, 25.0))));
static void Err(string cle, Action bloc) { try { bloc(); Console.WriteLine(cle + "=AUCUNE"); } catch (Exception e) { Console.WriteLine(cle + "=" + e.Message); } }
Err("ERR_VAR_VIDE", () => V.Variance(L()));
Err("ERR_STD_UN", () => V.EcartTypeEchantillon(L(5.0)));
Err("ERR_Q_BORNE", () => V.Quantile(1.5, xs));
Err("ERR_Q_VIDE", () => V.Quantile(0.5, L()));
Err("ERR_CORR_DIM", () => V.Correlation(L(1.0, 2.0, 3.0), L(1.0, 2.0)));
Err("ERR_CORR_CONST", () => V.Correlation(L(5.0, 5.0, 5.0), L(1.0, 2.0, 3.0)));
Err("ERR_COV_UN", () => V.Covariance(L(1.0), L(2.0)));
Err("ERR_REG_CONST", () => V.RegressionLineaire(L(3.0, 3.0, 3.0), L(1.0, 2.0, 3.0)));
Err("ERR_ST_UN", () => V.TestStudent(L(1.0), L(2.0, 3.0)));
Err("ERR_ST_CONST", () => V.TestStudent(L(5.0, 5.0, 5.0), L(5.0, 5.0, 5.0)));
`;
      writeFileSync(join(dossier, 'Program.cs'), mainCs);
      const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' };
      const build = spawnSync(dotnetBin, ['build', '-c', 'Release', '-v', 'm', '-o', 'sortie'], { cwd: dossier, encoding: 'utf8', timeout: 180_000, env });
      expect(build.status, build.stdout + build.stderr).toBe(0);
      const exec = spawnSync(dotnetBin, [join(dossier, 'sortie', 'Essai.dll')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env });
      expect(exec.stderr).toBe('');
      expect(exec.status).toBe(0);
      expect(normaliserSortie(exec.stdout.trim())).toBe(normaliserSortie(ref));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 180_000);

  it.skipIf(!godotPresent)('cible Godot (GDScript sans écran) : sortie identique à Node', () => {
    const ref = executerNode(SOURCE_PARITE);
    const res = compiler(SOURCE_PARITE);
    expect(res.diagnostics.filter((d) => d.gravite === 'erreur')).toEqual([]);
    const { fichiers, diagnostics } = genererProgrammeGodot(res.application!, { nom: 'z27gd', source: 'z27gd.humalis' });
    expect(diagnostics).toEqual([]);
    const dossier = mkdtempSync(join(tmpdir(), 'humalis-z27-godot-'));
    try {
      mkdirSync(join(dossier, 'projet'), { recursive: true });
      for (const [chemin, contenu] of fichiers) writeFileSync(join(dossier, 'projet', chemin), contenu);
      const exec = spawnSync(godotBin!, ['--headless', '--path', join(dossier, 'projet')], { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, HUMALIS_DOSSIER: dossier } });
      expect(exec.status, exec.stderr).toBe(0);
      const sortie = exec.stdout.replace(/^Godot Engine v[^\n]*\n\n?/, '').trim();
      expect(normaliserSortie(sortie)).toBe(normaliserSortie(ref));
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  }, 120_000);
});
