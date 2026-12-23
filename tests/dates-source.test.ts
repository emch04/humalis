import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { genererProjetApple } from '../src/cibles/apple/projet.js';
import { genererProjetAndroid } from '../src/cibles/android/projet.js';
import { genererProjetWindows } from '../src/cibles/windows/projet.js';
import { evaluerGeneraliste } from '../src/cibles/web/generaliste.js';
import { DATES_CS, DATES_KOTLIN, DATES_SWIFT } from '../src/cibles/commun/dates.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { erreurs, programme } from './analyse/aide.js';

/**
 * Un champ « date » d'une source se compare comme une date, partout où il se lit : « est un texte ; « est inférieur à »
 * compare des nombres » sortait dans un filtre, une liste, une fiche au fond d'une autre, un calcul.
 */
const SOURCE = (...page: string[]) => programme(
  'source "suivi" :', '>adresse "https://api.exemple.org"', '>donnee poste :', '>>nom : texte', '>>horsLigneDepuis : date', '>>vu_le : date', '>>marche : boitier', '>donnee boitier :', '>>le_jour : date', '>>ouvertures : liste de date',
  '>route "postes" :', '>>lire une liste de poste', '>route "unique" :', '>>lire poste', '',
  'page "accueil" :', '>variable postes = []', '>variable un_seul = rien', '>variable instant = maintenant', '>variable libre = "abc"', '>titre "Essai"',
  '>quand la page se charge :', '>>envoyer requete vers "postes" de la source "suivi" dans postes', '>>envoyer requete vers "unique" de la source "suivi" dans un_seul', ...page,
);
const si = (test: string) => [`>pour chaque p dans postes :`, `>>si ${test} :`, '>>>texte "Oui"'];

describe('comparer deux dates d’une source : l’analyse', () => {
  const ACCEPTES: [string, string[]][] = [
    ['deux champs', si('p.horsLigneDepuis est inferieur a p.vu_le')],
    ['un champ et maintenant', si('p.vu_le est superieur a maintenant')],
    ['un champ et une variable', si('instant est superieur a p.vu_le')],
    ['une fiche au fond d’une autre', si('p.marche.le_jour est superieur a p.marche.le_jour')],
    ['une liste de dates', ['>pour chaque p dans postes :', '>>pour chaque o dans p.marche.ouvertures :', '>>>si o est superieur a o :', '>>>>texte "Oui"']],
    ['un filtre', ['>pour chaque p dans postes dont horsLigneDepuis est inferieur a vu_le :', '>>texte "{p.nom}"']],
    ['un calcul', ['>calcul vu = un_seul.vu_le', '>calcul coupe = un_seul.horsLigneDepuis', '>si vu est superieur a coupe :', '>>texte "Oui"']],
    ['la négation', si('p.vu_le n\'est pas superieur a p.horsLigneDepuis')],
  ];
  for (const [nom, page] of ACCEPTES) it(`${nom} : accepté`, () => expect(erreurs(SOURCE(...page))).toEqual([]));

  it('une date et un nombre, ou deux textes : refusés, avec la ligne', () => {
    expect(erreurs(SOURCE(...si('p.vu_le est superieur a 3')))[0]).toMatch(/est une date.*aussi une date/);
    expect(erreurs(SOURCE(...si('3 est inferieur a p.vu_le')))[0]).toMatch(/est une date.*aussi une date/);
    expect(erreurs(SOURCE(...si('p.nom est superieur a libre')))[0]).toContain('compare des nombres');
  });
});

/** a, b, puis l'ordre : -1, 0, 1, ou rien quand l'un des deux n'est pas une date (aucune comparaison n'est vraie). */
const CAS: [unknown, unknown, number | null][] = [
  ['2026-12-17T10:00:00Z', '2026-12-17T11:30:00+02:00', 1],
  ['2026-12-17T10:00:00Z', '2026-12-17T11:30:00+0200', 1],
  ['2026-12-17T10:00:00.000Z', '2026-12-17T10:00:00Z', 0],
  ['2026-12-17T10:00Z', '2026-12-17T10:00:00.5Z', -1],
  ['2026-12-17T10:00:00.123456Z', '2026-12-17T10:00:00.123Z', 0],
  ['2026-12-17', '2026-12-18', -1],
  ['2026-12-17', '2026-12-17T00:00:00', 0],
  ['2026-12-17 08:00:00', '2026-12-17', 1],
  ['2026-12-17T08:00:00-05:00', '2026-12-17T12:59:59Z', 1],
  ['1969-07-20T20:17:40Z', '1970-01-01T00:00:00Z', -1],
  ['abc', '2026-12-17', null], ['2026-12-17', '', null], [null, '2026-12-17', null],
  ['2026-13-40', '2026-12-17', null], ['2026-12-17T25:00:00Z', '2026-12-17', null], ['2026-12-17<script>', '2026-12-17', null], ['12026-12-17', '2026-12-17', null],
];
const ATTENDU = CAS.map(([, , o]) => (o === null ? 'rien' : String(o)));
const lit = (v: unknown, rien: string) => (v === null ? rien : JSON.stringify(v));

describe('comparer deux dates d’une source : le même ordre partout', () => {
  it('JavaScript', () => {
    expect(CAS.map(([a, b]) => { const o = evaluerGeneraliste('comparerDates', [a, b]) as number; return Number.isNaN(o) ? 'rien' : String(o); })).toEqual(ATTENDU);
  });

  const options = { nom: 'Essai', source: 'a.humalis' } as never;
  it('chaque cible écrit cette comparaison', () => {
    const c = compiler(SOURCE(...si('p.horsLigneDepuis est inferieur a p.vu_le'), '>pour chaque q dans postes dont horsLigneDepuis est inferieur a vu_le :', '>>texte "{q.nom}"'));
    const a = c.application! as never;
    const tout = (f: Map<string, unknown>) => [...f.values()].filter((v) => typeof v === 'string').join('\n');
    expect(tout(genererProjetMoteur(a, { ...(options as object), adresse: 'https://s.exemple.org' } as never) as never)).toMatch(/comparerDatesHumalis\(p(\.v)?\.horslignedepuis, p(\.v)?\.vuLe\) < 0/i);
    expect(tout(genererProjetApple(a, options).fichiers)).toMatch(/comparerDatesHumalis\([^\n]+\) < 0/);
    expect(tout(genererProjetAndroid(a, options).fichiers)).toMatch(/plusPetitHumalis\((?:valeurOuVide\(null\) \{ )?comparerDatesHumalis\([^\n]+\)(?: \})?, 0\.0\)/);
    expect(tout(genererProjetWindows(a, options).fichiers)).toMatch(/V\.PlusPetit\((?:V\.OuVide\(\(\) => )?V\.ComparerDates\([^\n]+\), 0d\)/);
  });

  const commun = (dossier: string) => ({ cwd: dossier, encoding: 'utf8' as const, timeout: 180_000 });
  const dans = (nom: string, faire: (dossier: string) => string) => {
    const dossier = mkdtempSync(join(tmpdir(), `humalis-dates-${nom}-`));
    try { expect(faire(dossier).trim().split(/\r?\n/)).toEqual(ATTENDU); } finally { rmSync(dossier, { recursive: true, force: true }); }
  };

  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('Swift', () => dans('swift', (dossier) => {
    writeFileSync(join(dossier, 'main.swift'), `import Foundation\n${DATES_SWIFT}\nlet cas: [(String?, String?)] = [${CAS.map(([a, b]) => `(${lit(a, 'nil')}, ${lit(b, 'nil')})`).join(', ')}]\nfor (a, b) in cas { let o = comparerDatesHumalis(a, b); print(o.isNaN ? "rien" : String(Int(o))) }\n`);
    const c = spawnSync('swiftc', ['-module-cache-path', join(dossier, 'cache'), 'main.swift', '-o', 'essai'], commun(dossier));
    expect(c.status, c.stderr).toBe(0);
    return spawnSync(join(dossier, 'essai'), commun(dossier)).stdout;
  }), 240_000);

  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin', () => dans('kotlin', (dossier) => {
    if ('raison' in jvm) return '';
    writeFileSync(join(dossier, 'Essai.kt'), `${DATES_KOTLIN}\nfun main() {\n    val cas = listOf<Pair<Any?, Any?>>(${CAS.map(([a, b]) => `${lit(a, 'null')} to ${lit(b, 'null')}`).join(', ')})\n    for ((a, b) in cas) { val o = comparerDatesHumalis(a, b); println(if (o.isNaN()) "rien" else o.toInt().toString()) }\n}\n`);
    const c = spawnSync(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Essai.kt'], commun(dossier));
    expect(c.status, c.stderr).toBe(0);
    return spawnSync(jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), 'EssaiKt'], commun(dossier)).stdout;
  }), 240_000);

  const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
  it.skipIf(!spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)))('C#', () => dans('cs', (dossier) => {
    writeFileSync(join(dossier, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
    writeFileSync(join(dossier, 'Program.cs'), `using System;\nusing System.Globalization;\nforeach (var (a, b) in new (object?, object?)[] { ${CAS.map(([a, b]) => `(${lit(a, 'null')}, ${lit(b, 'null')})`).join(', ')} }) { var o = D.ComparerDates(a, b); Console.WriteLine(double.IsNaN(o) ? "rien" : ((int)o).ToString()); }\npublic static class D {\n${DATES_CS}\n}\n`);
    const r = spawnSync(DOTNET, ['run', '-v', 'q', '-p:UseSharedCompilation=false'], { ...commun(dossier), env: { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' } });
    expect(r.status, r.stdout + r.stderr).toBe(0);
    return r.stdout;
  }), 240_000);
});
