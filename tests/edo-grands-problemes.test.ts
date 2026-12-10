import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProgramme } from '../src/cibles/programme/projet.js';
import { genererProgrammeC } from '../src/cibles/c/projet.js';

interface Point { t: number; y: number[] }
interface Reference {
  methode: 'RK45' | 'Radau';
  pasSortie: number;
  pasSciPy: number;
  points: Point[];
  exacte?: number[][];
}
const { cas } = JSON.parse(readFileSync(
  new URL('./donnees/edo-grands-problemes.json', import.meta.url), 'utf8',
)) as { cas: Record<string, Reference> };
const cc = process.env.CC || 'cc';
const ccDisponible = spawnSync(cc, ['--version'], { timeout: 5000 }).status === 0;
const delai = 8_000;

function brusselator(n: number): string {
  const m = n / 2;
  return `    variable dy = []
    pour chaque i de 1 a ${m} :
        variable k = 2 * i - 1
        variable ku = k + 1
        variable u = element k de y
        variable v = element ku de y
        variable ug = 1
        variable vg = 3
        variable ud = 1
        variable vd = 3
        si i est superieur a 1 :
            changer ug par element (k - 2) de y
            changer vg par element (ku - 2) de y
        si i est inferieur a ${m} :
            changer ud par element (k + 2) de y
            changer vd par element (ku + 2) de y
        variable uv = u * u * v
        ajouter (1 - 4 * u + uv + ${decimal(0.02 * (m + 1) ** 2)} * (ug - 2 * u + ud)) a dy
        ajouter (3 * u - uv + ${decimal(0.01 * (m + 1) ** 2)} * (vg - 2 * v + vd)) a dy
    rendre dy`;
}

const derives: Record<string, string> = {
  robertson: `    variable a1 = element 1 de y
    variable b = element 2 de y
    variable c = element 3 de y
    variable ba = 0,04 * a1 - 10000 * b * c
    variable bc = 30000000 * b * b
    rendre [-ba, ba - bc, bc]`,
  'van-der-pol': `    variable x = element 1 de y
    variable v = element 2 de y
    rendre [v, 1000 * (1 - x * x) * v - x]`,
  lorenz: `    variable x = element 1 de y
    variable v = element 2 de y
    variable z = element 3 de y
    rendre [10 * (v - x), x * (28 - z) - v, x * v - (8 / 3) * z]`,
  'brusselator-100': brusselator(100),
  'brusselator-500': brusselator(500),
  'oscillateurs-200': `    variable dy = []
    pour chaque i de 1 a 100 :
        variable k = 2 * i - 1
        variable kg = k - 2
        variable kd = k + 2
        si i est egal a 1 :
            changer kg par 199
        si i est egal a 100 :
            changer kd par 1
        variable x = element k de y
        variable gauche = element kg de y
        variable droite = element kd de y
        ajouter (element (k + 1) de y) a dy
        ajouter (-x + 0,4 * (gauche - 2 * x + droite)) a dy
    rendre dy`,
  lineaire: `    rendre [-2 * (element 1 de y), -0,5 * (element 2 de y)]`,
};

function decimal(x: number): string {
  return String(x).replace('.', ',');
}

function source(nom: string, ref: Reference, raide: boolean): string {
  const y0 = ref.points[0]!.y.map(decimal).join(', ');
  return `fonction derivee avec t (nombre) et y (liste de nombres) rend liste de nombres :
${derives[nom]}
programme :
    variable trajet = resoudre equation differentielle derivee depuis [${y0}] de 0 a ${decimal(ref.points.at(-1)!.t)} avec pas ${decimal(ref.pasSortie)}${raide ? ' methode raide' : ''}
    afficher en json de trajet
`;
}

function instrumenter(code: string, cible: 'Node' | 'C'): string {
  // Le compteur existant inclut les rejets. L'instrumentation compte aussi les pas acceptés
  // au moment d'avancer t. Ces mesures restent dans les exécutables temporaires de l'essai.
  const node = cible === 'Node';
  const retour = 'return trajectoire;';
  expect(code.match(/t \+= h;/g)?.length).toBe(2);
  expect(code.split(retour)).toHaveLength(2);
  return code
    .replace(node ? 'const compteur = { pas: 0 };' : 'size_t pas_total = 0;',
      node ? 'edoAcceptesHumalis = 0; const compteur = { pas: 0 };' : 'h_edo_acceptes = 0; size_t pas_total = 0;')
    .replaceAll('t += h;', node ? 'edoAcceptesHumalis++; t += h;' : 'h_edo_acceptes++; t += h;')
    .replace(retour, node
      ? 'console.error(JSON.stringify([compteur.pas, edoAcceptesHumalis])); return trajectoire;'
      : 'fprintf(stderr, "[%zu,%zu]\\n", pas_total, h_edo_acceptes); return trajectoire;')
    .replace(node ? 'function luFactoriserEdoHumalis' : 'static bool h_edo_lu_fact',
      node ? 'let edoAcceptesHumalis = 0; function luFactoriserEdoHumalis' : 'static size_t h_edo_acceptes; static bool h_edo_lu_fact');
}

function executer(cible: 'Node' | 'C', texte: string) {
  const resultat = compiler(texte);
  expect(resultat.diagnostics.filter(d => d.gravite === 'erreur')).toEqual([]);
  const options = { nom: 'edogrands', source: 'edogrands.humalis' };
  const fichiers = cible === 'Node'
    ? genererProgramme(resultat.application!, options)
    : genererProgrammeC(resultat.application!, options);
  const dossier = mkdtempSync(join(tmpdir(), 'humalis-edo-grands-'));
  try {
    let instrumentation = 0;
    for (const [nom, code] of fichiers) {
      const chemin = join(dossier, nom);
      mkdirSync(dirname(chemin), { recursive: true });
      const solution = code.includes(cible === 'Node' ? 'function luFactoriserEdoHumalis' : 'static bool h_edo_lu_fact');
      if (solution) instrumentation++;
      writeFileSync(chemin, solution ? instrumenter(code, cible) : code);
    }
    expect(instrumentation).toBe(1);
    const executable = join(dossier, 'essai');
    if (cible === 'C') {
      const maths = [...fichiers.keys()].filter(f => f.startsWith('maths/') && f.endsWith('.c'));
      const compilation = spawnSync(cc, [
        '-O2', '-std=c11', '-ffp-contract=off', '-Wall', '-Wextra', '-pedantic', '-o', executable,
        'programme.c', 'humalis.c', ...maths, '-lm',
      ], { cwd: dossier, encoding: 'utf8', timeout: 60_000 });
      expect(compilation.error).toBeUndefined();
      expect(compilation.status, compilation.stderr).toBe(0);
    }
    const debut = performance.now();
    const execution = spawnSync(cible === 'Node' ? process.execPath : executable,
      cible === 'Node' ? [join(dossier, 'programme.mjs')] : [], {
        cwd: dossier, encoding: 'utf8', timeout: delai, killSignal: 'SIGKILL',
      });
    const duree = performance.now() - debut;
    expect(execution.error, `délai maximal de ${delai} ms pour ${cible}`).toBeUndefined();
    expect(execution.status, execution.stderr).toBe(0);
    expect(duree).toBeLessThan(delai);
    return {
      points: JSON.parse(execution.stdout) as Point[],
      pas: JSON.parse(execution.stderr) as [tentatives: number, acceptes: number],
      duree,
    };
  } finally {
    rmSync(dossier, { recursive: true, force: true });
  }
}

function erreurRelative(obtenu: number[], attendu: number[]): number {
  expect(obtenu).toHaveLength(attendu.length);
  expect(obtenu.every(Number.isFinite)).toBe(true);
  return Math.hypot(...obtenu.map((v, i) => v - attendu[i]!)) / Math.hypot(...attendu);
}

// Seuils globaux sur la trajectoire, distincts des tolérances locales d'intégration.
const problemes = [
  { nom: 'robertson', raide: true, erreurMax: 3e-6, tentativesMax: 8000 },
  { nom: 'van-der-pol', raide: true, erreurMax: 3e-5, tentativesMax: 35000 },
  { nom: 'lorenz', raide: false, erreurMax: 2e-7, tentativesMax: 2000 },
  { nom: 'brusselator-100', raide: true, erreurMax: 2e-6, tentativesMax: 1000 },
  { nom: 'brusselator-500', raide: true, erreurMax: 2e-6, tentativesMax: 1000 },
  { nom: 'oscillateurs-200', raide: false, erreurMax: 2e-7, tentativesMax: 2000 },
  { nom: 'lineaire', raide: false, erreurMax: 2e-8, tentativesMax: 300 },
  { nom: 'lineaire', raide: true, erreurMax: 3e-6, tentativesMax: 2000 },
];

for (const cible of ['Node', 'C'] as const) {
  describe.skipIf(cible === 'C' && !ccDisponible)(`Grands problèmes EDO — ${cible}`, () => {
    for (const { nom, raide, erreurMax, tentativesMax } of problemes) {
      it(`${nom} (${raide ? 'SDIRK3(2)' : 'RK45'})`, () => {
        const ref = cas[nom]!;
        const { points, pas: [tentatives, acceptes], duree } = executer(cible, source(nom, ref, raide));
        expect(points.map(pt => pt.t)).toEqual(ref.points.map(pt => pt.t));
        const erreur = Math.max(...points.map((pt, i) => erreurRelative(pt.y, ref.points[i]!.y)));
        console.info(`${cible} ${nom} ${raide ? 'SDIRK' : 'RK45'} : erreur ${erreur.toExponential(3)}, ${acceptes}/${tentatives} pas, ${duree.toFixed(0)} ms (SciPy ${ref.methode} : ${ref.pasSciPy} pas)`);
        expect(erreur).toBeLessThan(erreurMax);
        expect(acceptes).toBeGreaterThanOrEqual(ref.points.length - 1);
        expect(tentatives).toBeGreaterThanOrEqual(acceptes);
        expect(tentatives).toBeLessThan(tentativesMax);
        if (ref.exacte) {
          expect(Math.max(...points.map((pt, i) => erreurRelative(pt.y, ref.exacte![i]!)))).toBeLessThan(erreurMax);
        }
      }, 90_000);
    }
  });
}
