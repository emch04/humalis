import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compiler } from '../src/compilateur.js';
import { decalerDate, formaterDate, formaterDateLongue, joursEntre } from '../src/cibles/format.js';
import { bibliothequesC, genererProgrammeC } from '../src/cibles/c/projet.js';
import { genererProjetMoteur } from '../src/cibles/moteur/projet.js';
import { appliquerGeneralisteDuServeur, evaluerGeneraliste, generalisteTs } from '../src/cibles/web/generaliste.js';
import { departDuChamp } from '../src/cibles/commun/liens-et-champs.js';
import { DATES_CS, DATES_KOTLIN, DATES_SWIFT } from '../src/cibles/commun/dates.js';
import { decalerDateHumalis } from '../src/cibles/serveur/valeurs-serveur.js';
import { outilsJvm } from './aide-kotlin-jvm.js';
import { lancer, programme } from './methodes-roles/aide.js';

/**
 * « 2026-12-10T23:00:00.000Z » est le 11 décembre à Paris. Les dates gardaient les dix premiers caractères : le jour de
 * Londres, faux chaque nuit, alors que « heure de » donnait 00:00. Un jour seul (« 2026-12-10 ») ne se décale jamais.
 */
const FUSEAUX = ['Europe/Paris', 'America/New_York', 'Asia/Tokyo', 'UTC'];
/** Ce qui est écrit, puis le jour attendu à Paris, New York, Tokyo et Londres. */
const CAS: [string, string, string, string, string][] = [
  ['2026-12-10T23:00:00.000Z', '2026-12-11', '2026-12-10', '2026-12-11', '2026-12-10'],
  ['2026-12-11T03:00:00Z', '2026-12-11', '2026-12-10', '2026-12-11', '2026-12-11'],
  ['2026-07-10T22:30:00Z', '2026-07-11', '2026-07-10', '2026-07-11', '2026-07-10'],
  ['2026-12-31T23:30:00+00:00', '2027-01-01', '2026-12-31', '2027-01-01', '2026-12-31'],
  ['2026-12-11T00:30:00+0100', '2026-12-11', '2026-12-10', '2026-12-11', '2026-12-10'],
  ['2028-02-28T23:59Z', '2028-02-29', '2028-02-28', '2028-02-29', '2028-02-28'],
  // Un jour seul, ou une heure sans fuseau : le jour écrit, partout.
  ['2026-12-10', '2026-12-10', '2026-12-10', '2026-12-10', '2026-12-10'],
  ['2026-12-10T23:30:00', '2026-12-10', '2026-12-10', '2026-12-10', '2026-12-10'],
  ['2026-12-10 23:30', '2026-12-10', '2026-12-10', '2026-12-10', '2026-12-10'],
];
const attendu = (i: number) => CAS.map((c) => c[i + 1]!);

const TZ = process.env.TZ;
const dansLeFuseau = <T,>(zone: string, faire: () => T): T => { process.env.TZ = zone; return faire(); };
afterEach(() => { if (TZ === undefined) delete process.env.TZ; else process.env.TZ = TZ; });

describe('le jour d’un instant est celui de l’appareil', () => {
  for (const [i, zone] of FUSEAUX.entries()) {
    it(`pages et programmes, à ${zone}`, () => dansLeFuseau(zone, () => {
      expect(CAS.map(([v]) => decalerDate(v, 0, 'jours'))).toEqual(attendu(i));
      // Écrit dans la page à la construction : un jour seul, jamais celui d'un instant (la machine qui construit est ailleurs).
      expect(CAS.map(([v]) => departDuChamp(v, 'date'))).toEqual([...Array(6).fill(''), '2026-12-10', '2026-12-10', '2026-12-10']);
      expect(CAS.map(([v]) => formaterDate(v))).toEqual(attendu(i).map((j) => formaterDate(j)));
      expect(CAS.map(([v]) => formaterDateLongue(v, 'en'))).toEqual(attendu(i).map((j) => formaterDateLongue(j, 'en')));
      expect(CAS.map(([v]) => joursEntre('2026-12-01', v))).toEqual(attendu(i).map((j) => joursEntre('2026-12-01', j)));
      expect(CAS.map(([v]) => ['annee', 'mois', 'jourDuMois'].map((o) => evaluerGeneraliste(o as never, [v])))).toEqual(attendu(i).map((j) => j.split('-').map(Number)));
      expect(CAS.map(([v]) => evaluerGeneraliste('jourDeLaSemaine', [v]))).toEqual(attendu(i).map((j) => evaluerGeneraliste('jourDeLaSemaine', [j])));
    }));
    it(`serveur, à ${zone} : le temps universel, comme son « aujourd’hui »`, () => dansLeFuseau(zone, () => {
      const ecrits = CAS.map(([v]) => v.slice(0, 10));
      expect(CAS.map(([v]) => decalerDateHumalis(v, 0, 'jours'))).toEqual(ecrits);
      expect(CAS.map(([v]) => ['annee', 'mois', 'jourDuMois'].map((o) => appliquerGeneralisteDuServeur(o as never, [v])))).toEqual(ecrits.map((j) => j.split('-').map(Number)));
      expect(generalisteTs()).toMatch(/function jourLocalHumalis\(valeur\?: any\): any \{\n  return String\(valeur\)\.slice\(0, 10\);/);
    }));
  }
  it('un texte qui n’est pas une date reste tel quel', () => {
    for (const v of ['bientôt', '2026-13-40T10:00:00Z<b>', 'x2026-12-10T23:00:00Z']) expect(formaterDate(v)).toBe(v);
  });
  it('le site produit porte la correction', () => {
    const c = compiler(programme('page "accueil" :', '>variable recu = "2026-12-10T23:00:00Z"', '>titre "Essai"', '>texte "{recu en date longue}"', '>champ date "Jour" avec valeur recu'));
    const fichiers = genererProjetMoteur(c.application! as never, { nom: 'Essai', source: 'a.humalis', adresse: 'https://s.exemple.org' } as never);
    expect(fichiers.get('src/humalis/outils.js')).toContain('jourLocal');
    expect(fichiers.get('src/couches/accueil.js')).toMatch(/jourLocal\(/);
  });

  // ─── Les autres langues : le même programme, lancé dans chaque fuseau ───
  const dansUnDossier = (nom: string, preparer: (dossier: string) => [string, string[]]) => {
    const dossier = mkdtempSync(join(tmpdir(), `humalis-jour-${nom}-`));
    try {
      const [commande, args] = preparer(dossier);
      for (const [i, zone] of FUSEAUX.entries()) {
        const r = spawnSync(commande, args, { cwd: dossier, encoding: 'utf8', timeout: 60_000, env: { ...process.env, TZ: zone } });
        expect(r.stdout.trim().split(/\r?\n/), `${zone} ${r.stderr}`).toEqual(attendu(i));
      }
    } finally { rmSync(dossier, { recursive: true, force: true }); }
  };
  const construire = (commande: string, args: string[], cwd: string, env: NodeJS.ProcessEnv = process.env) => {
    const r = spawnSync(commande, args, { cwd, encoding: 'utf8', timeout: 180_000, env });
    expect(r.status, r.stdout + r.stderr).toBe(0);
  };
  const valeurs = CAS.map(([v]) => JSON.stringify(v)).join(', ');

  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('Swift', () => dansUnDossier('swift', (d) => {
    writeFileSync(join(d, 'main.swift'), `import Foundation\n${DATES_SWIFT}\nfor v in [${valeurs}] { print(jourLocalHumalis(v)) }\n`);
    construire('swiftc', ['-module-cache-path', join(d, 'cache'), 'main.swift', '-o', 'essai'], d);
    return [join(d, 'essai'), []];
  }), 240_000);
  it.skipIf(spawnSync('swiftc', ['--version']).status !== 0)('Swift : une longue liste se lit d’un trait', () => {
    const d = mkdtempSync(join(tmpdir(), 'humalis-jour-vite-'));
    try {
      // 20 000 dates : 8 secondes avec une expression régulière et un calendrier par date, un dixième de seconde sans.
      writeFileSync(join(d, 'main.swift'), `import Foundation\n${DATES_SWIFT}\nlet debut = DispatchTime.now().uptimeNanoseconds\nfor i in 0..<20_000 { precondition(jourLocalHumalis("2026-12-10T10:\\(10 + i % 50):00.000Z").count == 10) }\nprint((DispatchTime.now().uptimeNanoseconds - debut) / 1_000_000)\n`);
      construire('swiftc', ['-module-cache-path', join(d, 'cache'), '-Onone', 'main.swift', '-o', 'essai'], d);
      expect(Number(spawnSync(join(d, 'essai'), { encoding: 'utf8' }).stdout)).toBeLessThan(2_000);
    } finally { rmSync(d, { recursive: true, force: true }); }
  }, 240_000);
  const jvm = outilsJvm();
  it.skipIf('raison' in jvm)('Kotlin', () => dansUnDossier('kotlin', (d) => {
    if ('raison' in jvm) return ['true', []];
    writeFileSync(join(d, 'Essai.kt'), `${DATES_KOTLIN}\nfun main() { for (v in listOf(${valeurs})) println(jourLocalHumalis(v)) }\n`);
    construire(jvm.commande, [...jvm.options, '-cp', jvm.dependances.join(delimiter), '-d', 'essai.jar', 'Essai.kt'], d);
    return [jvm.java, ['-cp', ['essai.jar', ...jvm.dependances].join(delimiter), 'EssaiKt']];
  }), 240_000);
  const DOTNET = process.env.HUMALIS_DOTNET ?? 'dotnet';
  it.skipIf(!spawnSync(DOTNET, ['--list-sdks'], { encoding: 'utf8' }).stdout?.split('\n').some((l) => /^10\./.test(l)))('C#', () => dansUnDossier('cs', (d) => {
    writeFileSync(join(d, 'Essai.csproj'), '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net10.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup></Project>');
    writeFileSync(join(d, 'Program.cs'), `using System;\nforeach (var v in new[] { ${valeurs} }) Console.WriteLine(D.JourLocal(v));\npublic static class D {\n${DATES_CS}\n}\n`);
    construire(DOTNET, ['build', '-v', 'q', '-o', 'sortie', '-p:UseSharedCompilation=false'], d, { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1' });
    return [DOTNET, [join('sortie', 'Essai.dll')]];
  }), 240_000);

  const PROGRAMME = programme('programme :', `>variable instants = [${valeurs}]`, '>pour chaque v dans instants :', '>>afficher v plus 0 jours');
  const DETAILS = programme('programme :', `>variable instants = [${valeurs}]`, '>pour chaque v dans instants :', '>>afficher annee de v', '>>afficher jour du mois de v', '>>afficher jour de la semaine de v', '>>afficher jours entre "2026-12-01" et v');
  it('un programme lancé avec Node', () => {
    for (const [i, zone] of FUSEAUX.entries()) expect(lancer(PROGRAMME, { ...process.env, TZ: zone }).sortie.trim().split('\n')).toEqual(attendu(i));
  });
  const cc = process.env.CC || 'cc';
  it.skipIf(spawnSync(cc, ['--version']).status !== 0)('un programme en C, comme avec Node', () => {
    for (const source of [PROGRAMME, DETAILS]) {
      const application = compiler(source).application!;
      const dossier = mkdtempSync(join(tmpdir(), 'humalis-jour-c-'));
      try {
        for (const [chemin, contenu] of genererProgrammeC(application, { nom: 'b', source: 'b.humalis' })) { mkdirSync(dirname(join(dossier, chemin)), { recursive: true }); writeFileSync(join(dossier, chemin), contenu); }
        const maths = spawnSync('sh', ['-c', 'ls maths/*.c 2>/dev/null'], { cwd: dossier, encoding: 'utf8' }).stdout.split('\n').filter(Boolean);
        construire(cc, ['-O1', '-std=c11', '-ffp-contract=off', '-pthread', '-Wall', '-Wextra', '-Werror', '-DH_COMPTER', '-o', 'programme', 'programme.c', 'humalis.c', ...maths, ...bibliothequesC(application).map((b) => `-l${b}`), '-lm'], dossier);
        for (const zone of FUSEAUX) {
          const r = spawnSync(join(dossier, 'programme'), [], { cwd: dossier, encoding: 'utf8', env: { ...process.env, TZ: zone } });
          expect(r.stderr).not.toContain('objets non libérés');
          expect(r.stdout, zone).toBe(lancer(source, { ...process.env, TZ: zone }).sortie);
        }
      } finally { rmSync(dossier, { recursive: true, force: true }); }
    }
  }, 240_000);
});
